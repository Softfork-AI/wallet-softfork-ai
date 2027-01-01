import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonical } from "../src/records.ts";
import { keepsTo, limitsOf, readMessage, readWalletCall } from "../src/wallet-check.ts";
import { hyperliquidMessage, POLYMARKET_ALLOWS, POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS, POLYMARKET_PAYS, polymarketCalls, polymarketOrder, polymarketSafe, tradingKeyMessage } from "./window.ts";

const check = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL("../site/wallet-check.wasm", import.meta.url))));
const word = (value: bigint | number) => value.toString(16).padStart(64, "0");
const FROM = `0x${"11".repeat(20)}`, TO = `0x${"22".repeat(20)}`;
const call = (selector: string, words: (bigint | number)[], change = {}) => ({ chainId: 1, from: FROM, to: TO, value: "0x5", data: selector + words.map(word).join(""), ...change });

const CURVE = { to: "0xbebc44782c7db0a1a60cb6fe97d0b483032ff1c7", value: "0x0" };

test("a later step stays the one approved, but for a new quote that pays no less", () => {
  // By function: its words, and those it pays at least.
  const functions: [string, number[], number[]][] = [["0x3df02124", [0, 1, 1_000, 900], [3]], ["0x4515cef3", [1_000, 1_001, 1_002, 900], [3]], ["0xecb586a5", [1_000, 900, 901, 902], [1, 2, 3]]];
  for (const [selector, words, least] of functions) {
    const approved = call(selector, words, CURVE), limits = limitsOf(check, approved, 0);
    const passes = (at: number, value: number) => keepsTo(check, limits, call(selector, words.with(at, value), CURVE));
    for (const at of words.keys()) assert.deepEqual([passes(at, words[at]), passes(at, words[at] + 1), at === 0 && words[0] === 0 || passes(at, words[at] - 1)], least.includes(at) ? [true, true, false] : [true, false, at === 0 && words[0] === 0], `${selector} word ${at}`);
    for (const other of [call(selector, words), call(selector, [...words, 0], CURVE), call(selector, words, { ...CURVE, value: "0x6" }), call("0x3df02125", words, CURVE)]) assert.throws(() => assert.ok(keepsTo(check, limits, other)), selector);
  }
  assert.throws(() => limitsOf(check, call("0x12345678", [1]), 0), /could not read a step/);
});

test("the least a step pays is lowered by the slippage chosen, to the last digit of any amount", () => {
  for (let round = 0; round < 400; round += 1) {
    const amount = BigInt(`0x${Buffer.from(crypto.getRandomValues(new Uint8Array(1 + round % 32))).toString("hex")}`) + 2n, slippage = round * 5 % 1_001;
    assert.equal(limitsOf(check, call("0x3df02124", [0, 1, 7, amount], CURVE), slippage).facts[5], word(amount * BigInt(10_000 - slippage) / 10_000n), `${amount} less ${slippage}`);
  }
});

test("a leave through Permit2 ends within an hour", () => {
  const permit2 = "0x000000000022d473030f116ddee9f6b43ac78ba3", manager = "0x7c5f5a4bbd8fd63184577525326123b519429bdc";
  const leave = (minutes: number) => readWalletCall(check, call("0x87517c45", [7, BigInt(manager), 8, Math.floor(Date.now() / 1000) + 60 * minutes], { chainId: 8453, to: permit2, value: "0x0" }));
  assert.equal(leave(59)?.operation, "liquidity_leave");
  assert.throws(() => leave(61), /does not allow/);
});

test("every letter of a message counts", () => {
  const { memory, call_buffer, facts_buffer, read_message } = check.exports as unknown as { memory: WebAssembly.Memory; call_buffer(): number; facts_buffer(): number; read_message(length: number, now: number): number };
  const read = (bytes: Uint8Array) => {
    new Uint8Array(memory.buffer).set(bytes, call_buffer());
    const kind = read_message(bytes.length, Math.floor(Date.now() / 1000));
    return kind && `${kind} ${Buffer.from(memory.buffer, facts_buffer(), 256).toString("hex")}`;
  };
  const messages = {
    move: hyperliquidMessage("UsdClassTransfer", "string hyperliquidChain,string amount,bool toPerp,uint64 nonce", { amount: "10", toPerp: true }),
    pay: hyperliquidMessage("SendAsset", "string hyperliquidChain,string destination,string sourceDex,string destinationDex,string token,string amount,string fromSubAccount,uint64 nonce",
      { destination: TO, sourceDex: "spot", destinationDex: "spot", token: "USOL:0x49b67c39f5566535de22b29b0e51e685", amount: "0.17", fromSubAccount: "" }),
    bridge: hyperliquidMessage("SendToEvmWithData", "string hyperliquidChain,string token,string amount,string sourceDex,string destinationRecipient,string addressEncoding,uint32 destinationChainId,uint64 gasLimit,bytes data,uint64 nonce",
      JSON.parse(readFileSync(new URL("./fixtures/mayan_withdrawal.json", import.meta.url), "utf8")).value),
    trading_key: tradingKeyMessage(TO),
    polymarket_order: polymarketOrder(),
    polymarket_open: polymarketCalls([POLYMARKET_ALLOWS, POLYMARKET_ALLOWS_SHARES], { deadline: "1000" }),
    polymarket_withdraw: polymarketCalls([POLYMARKET_PAYS], { deadline: "1000" }),
    polymarket_collect: polymarketCalls([POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS], { deadline: "1000" }),
  };
  const safe = { polymarket_withdraw: polymarketSafe([POLYMARKET_PAYS]), polymarket_collect: polymarketSafe([POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS]) };
  for (const [operation, message] of [...Object.entries(messages), ...Object.entries(safe)]) {
    assert.equal(readMessage(check, message)?.operation, operation);
    const text = canonical(message), bytes = new TextEncoder().encode(text), approved = read(bytes);
    // The numbers that only make a message one of its kind, and Mayan's bytes, which the review says it does not read.
    const unread = (operation.startsWith("polymarket") ? ["salt\":\"", "timestamp\":\"", "nonce\":\"", "deadline\":\""] : ["chainId\":", "nonce\":", "gasLimit\":", "\"data\":\"0x"]).map((name) => text.indexOf(name) + name.length).sort((one, other) => one - other);
    for (const [at, byte] of bytes.entries()) {
      const same = read(bytes.with(at, byte === 0x31 ? 0x32 : 0x31)) === approved;
      const start = unread.findLast((start) => start > 20 && start <= at) ?? at + 1;
      assert.equal(same, /^[0-9a-f]*$/.test(text.slice(start, at + 1)) && start <= at, `${operation}: ${text.slice(at - 20, at + 1)}`);
    }
    assert.equal(read(bytes.subarray(1)), 0);
    assert.equal(read(new Uint8Array([...bytes, 0x20])), 0);
  }
});
