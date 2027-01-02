import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import { type AccountMeta, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import bs58 from "bs58";
import { bitcoinTransfer } from "./bitcoin.ts";
import { pageSource } from "./page-source.ts";
import { hyperliquidMessage, OWNER, POLYMARKET_ALLOWS, POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS, POLYMARKET_CONDITION, POLYMARKET_MARKET, POLYMARKET_PAYS, POLYMARKET_SHARES, polymarketCall, polymarketCalls, polymarketOrder,
  polymarketSafe, tradingKeyMessage } from "./window.ts";
import * as walletCheck from "../src/wallet-check.ts";
import * as walletReview from "../src/wallet-review.ts";
import TOKENS from "../src/wallet-tokens.ts";
import type { TypedData } from "../src/types.d.ts";

const APP = "https://app.softfork.ai";
const { readReview } = walletReview;
const check = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL("../site/wallet-check.wasm", import.meta.url))));
const FROM = "0x742d35cc6634c0532925a3b844bc454e4438f44e";
const USDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const { base } = JSON.parse(readFileSync(new URL("./fixtures/kyberswap_builds.json", import.meta.url), "utf8"));
const swap = { from: FROM, to: base.data.routerAddress as string, data: base.data.data as string, value: "0x0", chainId: 8453 as const, gasLimit: "0x30d40", maxFeePerGas: "0x989680", maxPriorityFeePerGas: "0xf4240" };
const UNUSED = /This message is not one Softfork uses. Nothing was signed/;
const evm = (data: typeof swap) => ({ walletAction: { kind: "evm" as const, data } });
// Buys 0.5 of market 5 at 121.6 (hyperliquid_sign.rs).
const SIGNS = "0x83a474797065a56f72646572a66f72646572739187a16105a162c3a170a53132312e36a173a3302e35a172c2a17481a56c696d697481a3746966a3477463a163d92230783132333435363738393061626364656631323334353637383930616263646566a867726f7570696e67a26e610000018bcfe5680000000000018bcfe73cc0";

test("the review reads a swap, its approval and an order in the bytes, and refuses bytes it does not know", async () => {
  assert.deepEqual(await readReview(check, evm(swap)), { title: "Swap 100 USDC for ETH", whole: true, lines: [
    ["You send", "100 USDC"], ["You receive", "0.0658637 ETH or more"], ["Paid to", "Your own account", FROM],
    ["Through", "KyberSwap on Base"], ["Network fee", "At most 0.000002 ETH, and Base's data fee"]] });
  const approve = { ...swap, to: USDC, data: `0x095ea7b3${"0".repeat(24)}${swap.to.slice(2).toLowerCase()}${(100_000_000).toString(16).padStart(64, "0")}` };
  assert.deepEqual((await readReview(check, evm(approve)))?.lines.slice(0, 2), [["You allow", "100 USDC"], ["Permission for", "KyberSwap", swap.to.toLowerCase()]]);
  const revoked = await readReview(check, evm({ ...approve, data: `${approve.data.slice(0, 74)}${"0".repeat(64)}` }));
  assert.deepEqual([revoked?.whole, revoked?.lines.slice(0, 2)], [undefined, [["New permission", "None: 0 USDC"], ["Permission for", "KyberSwap", swap.to.toLowerCase()]]], "the app still says what it was");
  const word = (value: string) => value.replace("0x", "").padStart(64, "0");
  const onBnb = { ...swap, chainId: 56 } as unknown as typeof swap, permit2 = "0x31c2f6fcff4f8759b3bd5bf0e1084a055615c768", farm = "0x556b9306565093c855aea9ae92a594704c2cd59e";
  assert.deepEqual((await readReview(check, evm({ ...onBnb, to: "0x55d398326f99059ff775485246999027b3197955", data: `0x095ea7b3${word(permit2)}${word("0xde0b6b3a7640000")}` })))?.lines[1],
    ["Permission for", "Permit2, which PancakeSwap Infinity uses", permit2]);
  assert.deepEqual((await readReview(check, evm({ ...onBnb, to: "0x46a15b0b27311cedf172ab29e4f4766fbe7f4364", data: `0x42842e0e${word(FROM)}${word(farm)}${word("7b")}` })))?.lines.slice(0, 2),
    [["Action", "Stake position #123"], ["Held by", "PancakeSwap v3's farm, for your account"]]);
  assert.deepEqual(await readReview(check, { signs: SIGNS }), { title: "Buy 0.5 SOL", lines: [["Order", "Buy 0.5 SOL"], ["Market", "SOL perpetual, Hyperliquid market 5"], ["Price", "121.6 USDC or less each"]] });
  const at = (market: string, side = "c3") => SIGNS.replace("a16105a162c3", `a161${market}a162${side}`);
  const sale = at("cd27ac", "c2").replace(Buffer.from("Gtc").toString("hex"), Buffer.from("Ioc").toString("hex"));
  assert.deepEqual((await readReview(check, { signs: sale }))?.lines.slice(0, 2), [["Order", "Sell 0.5 USOL"], ["Market", "USOL token, for USDC, Hyperliquid market 10156"]]);
  assert.deepEqual(await Promise.all([at("cc9f"), sale.replace("cd27ac", "cd277b")].map(async (signs) => (await readReview(check, { signs }))?.lines[1][1])),
    ["HYPE perpetual, Hyperliquid market 159", "HYPE token, for USDC, Hyperliquid market 10107"], "one name for two things");
  assert.deepEqual(await readReview(check, { signs: at("cd270f") }), { title: "Buy 0.5", lines: [["Order", "Buy 0.5 of the coin below"], ["Market", "Hyperliquid market 9999, which this page does not know by name"], ["Price", "121.6 USDC or less each"]] });
  await assert.rejects(readReview(check, { signs: at("ce000186a0") }), /Nothing was sent/, "a market somebody else runs");
  await assert.rejects(readReview(check, evm({ ...swap, to: `0x${"22".repeat(20)}`, data: "0x12345678" })), /could not read this transaction\. Nothing was sent/);
  await assert.rejects(readReview(check, evm({ ...swap, data: swap.data.split(FROM.slice(2)).join("1".repeat(40)) })), /Nothing was sent/, "paid to somebody else");
  const unknown = `0x${"33".repeat(20)}`;
  await assert.rejects(readReview(check, evm({ ...swap, data: swap.data.split(USDC.slice(2)).join(unknown.slice(2)) })), /does not know/, "a token it cannot name");
});

test("the review reads who a transfer pays, and a Uniswap swap that pays its own signer", async () => {
  const { owner, cases } = JSON.parse(readFileSync(new URL("./fixtures/evm-calls.json", import.meta.url), "utf8"));
  const built = (name: string) => evm({ ...swap, ...cases.find((made: { name: string }) => made.name === name).call });
  const line = async (action: ReturnType<typeof evm>) => (await readReview(check, action))?.lines.slice(0, 2);
  const to = `0x${"22".repeat(20)}`;
  assert.deepEqual(await line(built("ETH transfer")), [["You send", "0.5 ETH"], ["Paid to", "This address", to]]);
  const paid = built("USDC transfer");
  assert.deepEqual(await line(paid), [["You send", "1.5 USDC"], ["Paid to", "This address", to]]);
  const unlisted = await readReview(check, evm({ ...paid.walletAction.data, to: `0x${"33".repeat(20)}` }));
  assert.deepEqual([unlisted?.whole, unlisted?.lines[0]], [undefined, ["Token sent", "1,500,000 units\nOf this contract, which this page does not know as a token", `0x${"33".repeat(20)}`]]);
  const any = evm({ ...paid.walletAction.data, to: `0x${"33".repeat(20)}`, data: `0x095ea7b3${"22".repeat(20).padStart(64, "0")}${"f".repeat(64)}` });
  assert.deepEqual((await readReview(check, any))?.lines[0], ["Token allowed", "Any amount, without limit\nOf this contract, which this page does not know as a token", `0x${"33".repeat(20)}`]);
  await assert.rejects(readReview(check, evm({ ...paid.walletAction.data, chainId: 137 as 8453 })), /could not read/, "a network this page does not know");

  const sold = built("Uniswap ETH swap"), { data } = sold.walletAction;
  assert.deepEqual(await line(sold), [["You send", "0.5 ETH"], ["You receive", "1,228.39 USDC or more"]]);
  const words = data.data.slice(10).match(/.{64}/g)!;
  const other = (at: number, value: string) => evm({ ...data, data: data.data.slice(0, 10) + words.map((word, index) => index === at ? value.padStart(64, "0") : word).join("") });
  assert.equal(words[3], owner.slice(2).padStart(64, "0"));
  for (const [what, action] of [["paid to somebody else", other(3, "22".repeat(20))], ["for nothing", other(6, "")], ["a price that stops it early", other(7, "1")],
    ["more ether than it swaps", evm({ ...data, value: "0xffffffffffffffff" })]] as const) await assert.rejects(readReview(check, action), /Nothing was sent/, what);
});

test("the review says what every lending, staking, pool and bridge call does, and refuses one that names anybody else", async () => {
  const { owner, cases } = JSON.parse(readFileSync(new URL("./fixtures/evm-calls.json", import.meta.url), "utf8")) as { owner: string; cases: { name: string; call: typeof swap }[] };
  const expected = JSON.parse(readFileSync(new URL("./fixtures/evm-reviews.json", import.meta.url), "utf8"));
  const drawn: Record<string, string[]> = {}, signer = owner.slice(2).toLowerCase(), other = "9".repeat(40);
  let named = 0;
  for (const { name, call } of cases) {
    if (walletCheck.readWalletCall(check, call)?.operation !== "use") continue;
    const { title, whole, lines } = (await readReview(check, evm({ ...swap, ...call })))!;
    drawn[name] = [`${title}${whole ? "" : ", and what Softfork adds"}`, ...lines.slice(0, -1).map(([label, text]) => `${label}: ${text}`)];
    const refused = (change: object, what: string) => assert.throws(() => walletCheck.readWalletCall(check, { ...call, ...change }), /does not allow/, `${name}: ${what}`);
    refused({ data: `${call.data}00` }, "bytes after its words");
    // Only a bridge takes coins beside its token: its message fee, which the review shows.
    if (BigInt(call.value) === 0n && !title.startsWith("Bridge ")) refused({ value: "0x1" }, "coins it has no use for");
    for (let at = call.data.toLowerCase().indexOf(signer); at >= 0; at = call.data.toLowerCase().indexOf(signer, at + 1)) {
      named += 1;
      refused({ data: call.data.slice(0, at) + other + call.data.slice(at + 40) }, "somebody else's account");
    }
  }
  assert.deepEqual(drawn, expected);
  assert.ok(named > 40);
});

test("a bridge to Alephium names the account it pays there, in the form that account is written", async () => {
  const bridge = "0x579a3bde631c3d8068cbfe3dc45b0f14ec18dd43", eth = 2n * 10n ** 17n;
  const account = (address: string, group?: number) => [...bs58.decode(address), ...(group === undefined ? [] : [group])];
  const send = (bytes: number[], target = 255n) => evm({ ...swap, chainId: 1 as 8453, to: bridge, value: `0x${eth.toString(16)}`,
    data: `0x24820ef8${[target, 128n, 0n, 7n, BigInt(bytes.length)].map(word).join("")}${Buffer.from(bytes).toString("hex").padEnd(128, "0")}` });
  const old = bs58.encode([0, ...Array(32).fill(7)]), groupless = bs58.encode([4, 0, ...Array(37).fill(9)]);
  assert.deepEqual((await readReview(check, send(account(old))))?.lines.slice(0, 2), [["You send", "0.2 ETH"], ["Paid to", "This address on Alephium", old]]);
  assert.deepEqual((await readReview(check, send(account(groupless, 0))))?.lines[1], ["Paid to", "This address on Alephium", `${groupless}:0`]);
  await assert.rejects(readReview(check, send([3, ...Array(32).fill(7)])), /cannot name/);
  await assert.rejects(readReview(check, send(account(old), 2n)), /does not allow/, "another network");
  // The message a bridge signs, after one signature: a claim pays only the account it names.
  const claim = (paid: string) => {
    const message = `010000000001${"00".repeat(66 + 53)}01${word(150_000_000n)}${word(0n)}00ff0014${paid.slice(2)}${word(0n)}`;
    return evm({ ...swap, chainId: 1 as 8453, to: bridge, data: `0xc6878519${word(32n)}${word(BigInt(message.length / 2))}${message.padEnd(Math.ceil(message.length / 64) * 64, "0")}` });
  };
  assert.deepEqual((await readReview(check, claim(FROM)))?.lines[0], ["You receive", "1.5 ALPH"]);
  await assert.rejects(readReview(check, claim(USDC)), /does not allow/);
});

test("a position's withdrawal names every token the contract must pay, and the least of each", async () => {
  const word = (value: string | number) => value.toString(16).replace("0x", "").padStart(64, "0"), max = "f".repeat(32);
  const manager = "0x03a520b32c04bf3beef7beb72e919cf822ed34f1";
  const calls = (...all: string[]) => {
    const tails = all.map((call) => word(call.length / 2) + call.padEnd(Math.ceil(call.length / 64) * 64, "0"));
    let at = all.length * 32;
    const heads = tails.map((tail) => { const head = word(at); at += tail.length / 2; return head; });
    return evm({ ...swap, to: manager, data: `0xac9650d8${word(32)}${word(all.length)}${heads.join("")}${tails.join("")}` });
  };
  const decrease = (coin: number, other: number) => `0c49ccbe${[123, 5_000, coin, other, 9_999_999_999].map(word).join("")}`;
  const collect = (to: string) => `fc6f7865${word(123)}${word(to)}${word(max)}${word(max)}`;
  const unwrap = (least: number) => `49404b7c${word(least)}${word(FROM)}`, sweep = (token: string, least: number) => `df2ab5bb${word(token)}${word(least)}${word(FROM)}`;
  const lines = async (action: ReturnType<typeof evm>) => (await readReview(check, action))?.lines.filter(([label]) => label === "You receive");
  assert.deepEqual(await lines(calls(decrease(7, 8), collect("0x0"), unwrap(2e15), sweep(USDC, 5_000_000))),
    [["You receive", "0.002 ETH or more"], ["You receive", "5 USDC or more"]], "what the contract itself must pay, not what the pool gives it");
  assert.deepEqual(await lines(calls(collect("0x0"), unwrap(0), sweep(USDC, 1_000_000))), [["You receive", "0 ETH or more"], ["You receive", "1 USDC or more"]]);
  assert.deepEqual(await lines(calls(decrease(7, 8), collect(FROM))), [["You receive", "The position's own two tokens\nAt least 7 and 8 of their smallest units"]]);
  assert.deepEqual(await lines(calls(decrease(0, 0), collect(FROM))), [["You receive", "The position's own two tokens, with no least amount"]]);
  await assert.rejects(readReview(check, calls(decrease(7, 8), collect("0x0"), unwrap(2e15), sweep(`0x${"33".repeat(20)}`, 1))), /does not know/, "a token that need not be the position's");
  await assert.rejects(readReview(check, calls(decrease(7, 8), collect("0x0"), unwrap(2e15))), /Nothing was sent/, "the other token left in the contract");
});

test("the review reads the messages Hyperliquid takes", async () => {
  const review = (typedData: TypedData, expectedAddress = OWNER) => readReview(check, { walletAction: { kind: "hyperliquid", data: { typedData, expectedAddress } } });
  const unit = `0x${"44".repeat(20)}`;
  const send = hyperliquidMessage("SendAsset", "string hyperliquidChain,string destination,string sourceDex,string destinationDex,string token,string amount,string fromSubAccount,uint64 nonce",
    { destination: unit, sourceDex: "spot", destinationDex: "spot", token: "USOL:0x49b67c39f5566535de22b29b0e51e685", amount: "0.17", fromSubAccount: "" });
  assert.deepEqual((await review(send))?.lines, [["You send", "0.17 of Hyperliquid's token", "USOL:0x49b67c39f5566535de22b29b0e51e685"], ["Paid to", "This address on Hyperliquid", unit]]);
  const move = (toPerp: boolean) => hyperliquidMessage("UsdClassTransfer", "string hyperliquidChain,string amount,bool toPerp,uint64 nonce", { amount: "10", toPerp });
  assert.deepEqual(await Promise.all([move(true), move(false)].map(async (typed) => (await review(typed))?.lines[1][1])), ["Your own perps balance on Hyperliquid", "Your own spot balance on Hyperliquid"]);
  assert.deepEqual((await review(tradingKeyMessage(unit)))?.lines, [
    ["Key address", "Hyperliquid", unit], ["Access", "Trade for up to 1 hour without another wallet prompt."],
  ]);
  assert.deepEqual((await review(tradingKeyMessage("0x" + "00".repeat(20))))?.lines, [
    ["Trading key", "Hyperliquid"], ["Access", "Revoke trading access."],
  ]);
  await assert.rejects(review({ ...send, message: { ...send.message, note: "x" } }), UNUSED, "a field nobody shows");
  for (const toPerp of ["0", 0, []]) await assert.rejects(review({ ...move(true), message: { ...move(true).message, toPerp } }), UNUSED, "a wallet would sign it as false");
  const out = { token: "USDC", amount: "100", sourceDex: "spot", destinationRecipient: "0xe087f468efaece33b6b9b15c9448b8268bc3efe4", addressEncoding: "hex", destinationChainId: 3, gasLimit: 400_000, data: `0x${"11".repeat(255)}` };
  const leave = (change: object) => review(hyperliquidMessage("SendToEvmWithData", "string hyperliquidChain,string token,string amount,string sourceDex,string destinationRecipient,string addressEncoding,uint32 destinationChainId,uint64 gasLimit,bytes data,uint64 nonce", { ...out, ...change }));
  assert.deepEqual((await leave({}))?.lines.slice(1), [["From", "Your spot balance on Hyperliquid"], ["Paid to", "Mayan's contract, which passes it on as Softfork says", out.destinationRecipient]]);
  assert.deepEqual((await leave({ sourceDex: "" }))?.lines[1], ["From", "Your perps balance on Hyperliquid"]);
  for (const change of [{ destinationRecipient: unit }, { destinationChainId: 0 }, { data: "0x" }, { gasLimit: 1_000_001 }]) await assert.rejects(leave(change), UNUSED);
});

test("the review names the market of a Polymarket order from Polymarket itself, and refuses what Softfork does not build", async (t) => {
  const review = (typedData: TypedData, expectedAddress = OWNER) => readReview(check, { walletAction: { kind: "hyperliquid", data: { typedData, expectedAddress } } });
  let listed: Record<string, object[]> = {};
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.ok(url.startsWith("https://gamma-api.polymarket.com/markets?"));
    asked.push(url.split("?")[1]);
    return Response.json(listed[asked.at(-1)!] ?? []);
  });
  const market = (change: object = {}) => { listed = { [`clob_token_ids=${POLYMARKET_SHARES}`]: [{ ...POLYMARKET_MARKET, ...change }] }; };
  const account = ["Polymarket account", "Yours\nIt belongs to the wallet you sign with"];
  market();
  assert.deepEqual(await review(polymarketOrder()), { title: "Buy “Yes” on Polymarket", whole: true, lines: [["Market", "Will it rain?"], ["You pay", "3.3 pUSD"], ["You receive", "5 “Yes” shares or more"], ["Highest price", "66¢ a share"], account] });
  const sale = { side: 1, makerAmount: "3000000", takerAmount: "1000000" };
  for (const [exchange, version] of [["0xE111180000d2663C0091e4f400237545B87B996B", "2"], ["0xe2222d279d744050d28e00520010520000310F59", "2"]]) for (const around of [true, false]) {
    assert.deepEqual((await review(polymarketOrder(sale, around, exchange, version)))?.lines.slice(1, 4), [["You pay", "3 “Yes” shares"], ["You receive", "1 pUSD or more\nBefore Polymarket's fee"], ["Lowest price", "33.3333¢ a share"]]);
  }
  assert.equal((await review(polymarketOrder({ makerAmount: "2000000", takerAmount: "3000000" })))?.lines[3][1], "66.6667¢ a share", "the highest price is never told lower than it is");
  // A name cannot pass for another with letters nobody sees, or run onto a line of its own.
  market({ question: "Will it\nrain?\u202e", outcomes: '["No", "Y\u200bes"]' });
  assert.deepEqual((await review(polymarketOrder()))?.lines.slice(0, 3).map(([, text]) => text), ["Will it rain?", "3.3 pUSD", "5 “Yes” shares or more"]);

  const elsewhere = /Polymarket's own page of this market could not be read/;
  for (const change of [{ positionIds: ["7", "8"] }, { positionIds: null, clobTokenIds: "" }, { outcomes: '["No"]' }, { outcomes: '["No", " "]' }, { question: undefined }]) { market(change); await assert.rejects(review(polymarketOrder()), elsewhere, JSON.stringify(change)); }
  listed = { [`clob_token_ids=${POLYMARKET_SHARES}`]: [POLYMARKET_MARKET, POLYMARKET_MARKET] };
  await assert.rejects(review(polymarketOrder()), elsewhere, "two markets");
  listed = {};
  await assert.rejects(review(polymarketOrder()), /Polymarket does not know the market/);
  market();
  const someone = `0x${"99".repeat(20)}`, one = `0x${"0".repeat(63)}1`;
  for (const change of [{ builder: one }, { metadata: one }, { signer: someone }, { signatureType: 2 }, { signatureType: 0 }, { side: 2 }, { side: "0" }, { makerAmount: 3300000 }, { makerAmount: "3.3" }, { makerAmount: "-1" },
    { tokenId: "0x7" }, { tokenId: "9".repeat(79) }, { note: "x" }]) await assert.rejects(review(polymarketOrder(change)), UNUSED, JSON.stringify(change));
  await assert.rejects(review(polymarketOrder({ takerAmount: "0" })), /gives or gets nothing/);
  // Wallets and their accounts as orders filled on Polygon show them: today's kind and the oldest. The last is the kind between.
  for (const [owner, maker] of [["0x39fe4cb40d16d9911a03e07d619461a7fff22a18", "0x8Cb392acAF053E14380B3A83BB99E96f2c99c81e"], ["0x97267c0662674a37f1298210c7248b98f5a3edd5", "0x9D736920E486176E7df7A76fa218F1EBD853216B"],
    ["0xacbc733f4c84c3cbe14a19ecc8b47aab87604158", "0xdeb4062A13D12223F7539DfE92Fb8483eBAc5097"], [OWNER, "0x5e2093ec873AD8ABC0c10a177B8d7568F4c79855"]]) {
    const order = polymarketOrder({ maker, signer: owner }, false);
    assert.deepEqual((await review(order, owner))?.lines.at(-1), account);
    await assert.rejects(review(order, `0x${"33".repeat(20)}`), /Polymarket account that is not this wallet's/);
  }
  await assert.rejects(review(polymarketOrder({ makerAmount: "0" })), /gives or gets nothing/);
  await assert.rejects(review(polymarketOrder({}, true, someone)), UNUSED, "another exchange");
  await assert.rejects(review(polymarketOrder({}, true, undefined, "2")), UNUSED, "another version");
  const order = polymarketOrder();
  await assert.rejects(review({ ...order, message: { ...order.message, verifyingContract: someone } }), UNUSED, "good for another account");
  await assert.rejects(review({ ...order, types: { ...order.types, Order: order.types.Order.slice(1) } }), UNUSED, "a wallet would sign less than it shows");

  asked.length = 0;
  listed = { [`condition_ids=${POLYMARKET_CONDITION}&closed=true`]: [POLYMARKET_MARKET] };
  const collected = { title: "Collect from Polymarket", lines: [["Market", "Will it rain?"], ["You collect", "What your shares in this market are worth now that it is settled"], account] };
  const redeem = (outcome: number, condition = POLYMARKET_CONDITION) => polymarketCall("0x12121212006e4CD160D18e3f00711DA5c3372600", "d217a3cc", condition, outcome, 7);
  for (const calls of [[POLYMARKET_COLLECTS], [POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS], [redeem(1)], [redeem(0), redeem(1)]]) assert.deepEqual(await review(polymarketCalls(calls)), collected);
  assert.deepEqual(asked.slice(0, 2), [`condition_ids=${POLYMARKET_CONDITION}`, `condition_ids=${POLYMARKET_CONDITION}&closed=true`]);
  assert.deepEqual((await review(polymarketCalls([POLYMARKET_ALLOWS, POLYMARKET_ALLOWS_SHARES])))?.lines, [["You allow", "Polymarket's own contracts to move the dollars and shares in this account when you trade or collect"], account]);
  const other = `0x${"cd".repeat(32)}`, [dollar, shares] = [POLYMARKET_ALLOWS.target, POLYMARKET_ALLOWS_SHARES.target], all = "f".repeat(64);
  for (const calls of [[], [polymarketCall(dollar, "095ea7b3", someone, all)], [polymarketCall(shares, "a22cb465", someone, 1)], [polymarketCall(shares, "a22cb465", POLYMARKET_COLLECTS.target, 0)], [polymarketCall(dollar, "095ea7b3", POLYMARKET_COLLECTS.target, all)],
    [polymarketCall(someone, "095ea7b3", "0xE111180000d2663C0091e4f400237545B87B996B", all)], [polymarketCall(shares, "a9059cbb", someone, 5)], [polymarketCall(shares, "f242432a", someone, someone, 1, 1, 160, 0)],
    [POLYMARKET_PAYS, POLYMARKET_PAYS], [POLYMARKET_ALLOWS, POLYMARKET_PAYS], [POLYMARKET_PAYS, POLYMARKET_ALLOWS], [POLYMARKET_COLLECTS, POLYMARKET_PAYS], [POLYMARKET_COLLECTS, POLYMARKET_ALLOWS],
    [redeem(1), redeem(1, other)], [redeem(2)], [{ ...POLYMARKET_ALLOWS, value: "1" }], [{ ...POLYMARKET_PAYS, data: `${POLYMARKET_PAYS.data}00` }]]) await assert.rejects(review(polymarketCalls(calls)), UNUSED, JSON.stringify(calls));
  for (const change of [{ wallet: someone }, { deadline: String(Math.floor(Date.now() / 1000) + 7_200) }]) await assert.rejects(review(polymarketCalls([POLYMARKET_PAYS], change)), UNUSED, JSON.stringify(change));
});

test("a Safe can only redeem one market, approving only the matching share operator", async (t) => {
  const review = (typedData: TypedData, expectedAddress = OWNER) => readReview(check, { walletAction: { kind: "hyperliquid", data: { typedData, expectedAddress } } });
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, `https://gamma-api.polymarket.com/markets?condition_ids=${POLYMARKET_CONDITION}`);
    return Response.json([POLYMARKET_MARKET]);
  });
  const router = "0x12121212006e4cd160d18e3f00711da5c3372600", shares = "0x006f54f7f9a22e0000cc2ab60031000000ae9fef";
  const allow = polymarketCall(shares, "a22cb465", router, 1);
  const redeem = (side: number, market = POLYMARKET_CONDITION, amount = 7) => polymarketCall(router, "d217a3cc", market, side, amount);
  const claim = POLYMARKET_COLLECTS, approval = POLYMARKET_ALLOWS_SHARES;
  for (const calls of [[claim], [approval, claim], [redeem(1)], [redeem(0), redeem(1)], [allow, redeem(0)], [allow, redeem(0), redeem(1)]]) {
    const result = await review(polymarketSafe(calls));
    assert.equal(result?.title, "Collect from Polymarket");
    assert.deepEqual(result?.lines[0], ["Market", "Will it rain?"]);
    assert.deepEqual(result?.lines.at(-1), ["Safe signature", "Valid until this Safe uses nonce 4. No time limit."]);
    assert.equal(result?.lines.find(([label]) => label === "Permission for")?.[2], calls[0] === approval ? claim.target.toLowerCase() : calls[0] === allow ? router : undefined);
  }
  const other = "0x" + "ab".repeat(31) + "00";
  for (const calls of [[], [approval], [allow], [POLYMARKET_ALLOWS], [POLYMARKET_ALLOWS, claim], [allow, claim], [approval, redeem(0)],
    [approval, { ...claim, target: "0xada2005600dec949baf300f4c6120000bdb6eaab" }], [approval, approval, claim], [claim, approval],
    [claim, claim], [claim, POLYMARKET_PAYS], [POLYMARKET_PAYS, claim], [approval, { ...claim, value: "1" }],
    [redeem(0), redeem(1, other)], [redeem(0), redeem(0)], [allow, redeem(1), redeem(1)], [redeem(2)], [redeem(0, other, 0)],
    [redeem(1, other.slice(0, -1) + "1")], [allow, redeem(1), redeem(0), redeem(1)]]) await assert.rejects(review(polymarketSafe(calls)), UNUSED);

  const safe = polymarketSafe([approval, claim]), { domain, message, types } = safe;
  await assert.rejects(review(safe, claim.target), /not this wallet/);
  await assert.rejects(review({ ...safe, domain: { ...domain, verifyingContract: polymarketCalls([claim]).message.wallet } }), /not this wallet/);
  for (const change of [{ domain: { ...domain, chainId: 1 } }, { domain: { ...domain, version: "1" } }, { primaryType: "Batch" },
    { types: { ...types, SafeTx: types.SafeTx.slice(0, -1) } }, { types: { ...types, EIP712Domain: types.EIP712Domain.toReversed() } }]) {
    await assert.rejects(review({ ...safe, ...change }), UNUSED);
  }
  const { data } = message;
  const changed = (at: number) => data.slice(0, at) + (data[at] === "0" ? "1" : "0") + data.slice(at + 1);
  for (const change of [{ value: "1" }, { to: router }, { operation: "0" }, { operation: 1 }, { nonce: "-1" }, { deadline: "1" }, { safeTxGas: "1" },
    { gasPrice: "1" }, { gasToken: OWNER }, { baseGas: "1" }, { refundReceiver: OWNER },
    // Selector, ABI offset and size, nested delegatecall and nested size, padding and trailing data.
    ...[changed(2), changed(73), changed(137), changed(139), changed(307), changed(data.length - 1), data + "00", data.slice(0, -2)].map((data) => ({ data }))]) {
    await assert.rejects(review({ ...safe, message: { ...message, ...change } }), UNUSED);
  }
});

test("Polymarket withdrawals must pay the bridge address issued for this account, signer, chain and token", async (t) => {
  const calls = polymarketCalls([POLYMARKET_PAYS], { deadline: String(Math.floor(Date.now() / 1000) + 300) });
  const bridge = `0x${"33".repeat(20)}`;
  const base = { chainId: 8453, token: USDC };
  const review = (route = base, typedData: TypedData = calls, expectedAddress = OWNER) => readReview(check, {
    walletAction: { kind: "hyperliquid", data: { typedData, expectedAddress, polymarketWithdrawal: route } },
  });
  const queried: unknown[] = [];
  let response = () => Response.json({ address: { evm: bridge } }, { status: 201 });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://bridge.polymarket.com/withdraw");
    assert.deepEqual([init.method, init.credentials, init.redirect, init.referrerPolicy, init.cache],
      ["POST", "omit", "error", "no-referrer", "no-store"]);
    queried.push(JSON.parse(String(init.body)));
    return response();
  });
  for (const [chainId, network, token, symbol] of [
    [1, "Ethereum", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", "USDC"],
    [1, "Ethereum", "0xdac17f958d2ee523a2206206994597c13d831ec7", "USDT"],
    [56, "BNB Chain", "0x55d398326f99059ff775485246999027b3197955", "USDT"],
    [56, "BNB Chain", "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", "USDC"],
    [8453, "Base", USDC, "USDC"],
  ] as const) {
    assert.deepEqual(await review({ chainId, token }), { title: "Withdraw 5 pUSD from Polymarket", lines: [
      ["You withdraw", "5 pUSD"], ["Receive in", `Your wallet · ${symbol} on ${network}`, OWNER],
      ["Through", "Polymarket’s bridge · Address verified", bridge],
    ] });
    assert.deepEqual(queried.pop(), { address: calls.message.wallet.toLowerCase(), recipientAddr: OWNER, toChainId: String(chainId), toTokenAddress: token });
  }
  const refused = /Could not verify the withdrawal address/;
  const safe = polymarketSafe([POLYMARKET_PAYS]);
  const withdrawal = await review(base, safe);
  assert.equal(withdrawal?.title, "Withdraw 5 pUSD from Polymarket");
  assert.deepEqual(withdrawal?.lines.at(-1), ["Safe signature", "Valid until this Safe uses nonce 4. No time limit."]);
  assert.deepEqual(queried.pop(), { address: safe.domain.verifyingContract.toLowerCase(), recipientAddr: OWNER, toChainId: "8453", toTokenAddress: USDC });
  await assert.rejects(review(base, safe, bridge), /not this wallet/);
  await assert.rejects(review(base, { ...safe, message: { ...safe.message, operation: "1" } }), UNUSED);
  for (const route of [{ ...base, chainId: 1 }, { ...base, chainId: 137 }, { ...base, token: "0x4200000000000000000000000000000000000006" },
    { ...base, recipientAddr: bridge }]) await assert.rejects(review(route), refused);
  await assert.rejects(review(base, calls, bridge), /not this wallet/);
  await assert.rejects(review(base, polymarketCalls([POLYMARKET_PAYS], { deadline: "1" })), refused);
  for (const data of [POLYMARKET_PAYS.data.replace("a9059cbb0", "a9059cbb1"), POLYMARKET_PAYS.data.replace("33".repeat(20), "00".repeat(20)),
    POLYMARKET_PAYS.data.slice(0, -64) + "0".repeat(64)]) {
    await assert.rejects(review(base, polymarketCalls([{ ...POLYMARKET_PAYS, data }], { deadline: calls.message.deadline })), UNUSED);
  }
  assert.deepEqual(queried, []);
  for (response of [() => Response.json({ address: { evm: OWNER } }), () => Response.json({ address: {} }),
    () => Response.json({ address: { evm: bridge } }, { status: 503 }), () => new Response("wrong format"),
    () => { throw new TypeError("network unavailable"); }]) {
    await assert.rejects(review(), refused);
    await assert.rejects(review(base, safe), refused);
  }
});

/** An element as far as wallet-approval.js uses one. */
class Element {
  children: (Element | string)[] = [];
  listeners = new Map<string, (event: object) => void>();
  attributes = new Map<string, string>();
  classes = new Set<string>();
  classList = { add: (name: string) => this.classes.add(name), remove: (name: string) => this.classes.delete(name), toggle: (name: string, on: boolean) => { if (on) this.classes.add(name); else this.classes.delete(name); } };
  style = {}; hidden = true; open = false; disabled = false; clientWidth = 252; offsetHeight = 90;
  tag: string; className = "";
  constructor(tag: string) { this.tag = tag; }
  append(...children: (Element | string)[]) { this.children.push(...children); }
  replaceChildren(...children: (Element | string)[]) { this.children = children; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  setPointerCapture() {}
  addEventListener(type: string, listener: (event: object) => void) { this.listeners.set(type, listener); }
  find(matches: (element: Element) => boolean): Element | null {
    for (const child of this.children) {
      if (typeof child === "string") continue;
      const found = matches(child) ? child : child.find(matches);
      if (found) return found;
    }
    return null;
  }
  querySelector(tag: string) { return this.find((element) => element.tag === tag); }
  get text(): string { return this.children.map((child) => typeof child === "string" ? child : child.text).filter(Boolean).join(" "); }
}

/** What the frames of one tab share: its session storage, and the wallet host's cookies with every other tab. */
const newTab = (cookies = new Map<string, string>(), storage = new Map<string, string>()) => ({ cookies, storage });

/** The review page (wallet-approval.ts) framed by the app, or by the app's page in the wallet window. */
function reviewPage({ inWalletWindow = false, tab = newTab() } = {}) {
  const imported = { ...walletCheck, loadWalletCheck: async () => check, ...walletReview };
  const source = pageSource("wallet-approval.js", ["trading-key-crypto.js", "wallet-check.js", "wallet-review.js"]);
  const answers: Record<string, unknown>[] = [], cookies: string[] = [], later: [() => void, number][] = [];
  const parent = { postMessage: (data: Record<string, unknown>, origin: string) => { assert.equal(origin, APP); answers.push(structuredClone(data)); } };
  const root = new Element("main");
  let listener: (event: object) => Promise<void> = async () => {}, look: (entries: object[]) => void = () => {}, watched: object[] = [], ended = false;
  runInContext(source, createContext({
    ...imported, parent, top: inWalletWindow ? {} : parent, crypto, TextEncoder, URL, Date, atob,
    sessionStorage: { getItem: (name: string) => tab.storage.get(name) ?? null, setItem: (name: string, value: string) => { tab.storage.set(name, value); }, removeItem: (name: string) => { tab.storage.delete(name); } },
    window: { addEventListener: (_: string, handler: typeof listener) => { listener = handler; } },
    setTimeout: (run: () => void, wait: number) => { later.push([run, wait]); return run; },
    clearTimeout: (run: () => void) => { const index = later.findIndex(([waiting]) => waiting === run); if (index >= 0) later.splice(index, 1); },
    ResizeObserver: class { observe() {} }, IntersectionObserver: class {
      constructor(seen: typeof look) { look = seen; }
      observe(part: object) { watched = ended ? [part] : [...watched, part]; ended = false; }
      disconnect() { ended = true; }
    }, Image: class extends Element { constructor() { super("img"); } },
    document: { querySelector: (selector: string) => selector === "#review" ? root : { content: APP }, createElement: (tag: string) => new Element(tag),
      get cookie() { return [...tab.cookies].map(([name, value]) => `${name}=${value}`).join("; "); },
      set cookie(text: string) { cookies.push(text); const [name, value] = text.split("; ")[0].split("="); if (text.includes("Max-Age=0;")) tab.cookies.delete(name); else tab.cookies.set(name, value); } },
  }));
  const deliver = (data: object, { origin = APP, source = parent as object } = {}) => listener({ origin, source, data });
  const knob = () => root.find((node) => node.className === "slide-knob")!;
  const slide = (isTrusted = true, to = 200, heard = true) => {
    for (const [type, clientX] of [["pointerdown", 0], ["pointermove", to], ["pointerup", to]] as const) if (heard || type !== "pointerup") knob().listeners.get(type)!({ isTrusted, isPrimary: true, button: 0, pointerId: 1, clientX });
  };
  const approved = () => answers.filter((answer) => "approved" in answer || "handle" in answer);
  /** What the browser tells of an order's lines and its slide, or of one of them: how much is inside the window, and whether anything covers it. */
  const seen = (isVisible: boolean | undefined = true, intersectionRatio = 1, only?: 0 | 1) => look((only === undefined ? watched : [watched[only]]).map((target) => ({ target, isVisible, intersectionRatio })));
  const wait = () => { const [run] = later.pop()!; run(); };
  return { answers, cookies, later, root, deliver, knob, slide, approved, seen, wait };
}

/** What an approval's cookie holds. */
const left = (cookie: string) => JSON.parse(decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";"))));
const actionId = "b".repeat(64);
const review = { legs: [["You send", "7 USDC"]], accounts: [["Account", "Main"]], rows: [["Price impact", "0.1%"], ["Network", "Base"]], more: [] };
const shown = { actionId, walletId: "metamask", walletAction: { kind: "evm", actionRef: { conversationId: "chat" }, data: swap }, locked: false, review };

test("the slide uses the exact Bitcoin payment, change and fee, leaving the swap payout to Softfork", async () => {
  const { data } = bitcoinTransfer(false);
  const walletAction = { kind: "bitcoin", data: { ...data, publicKey: "" } };
  const page = reviewPage();
  const review = { legs: [["You send", "0.0015 BTC"], ["You receive at least", "120 USDC"]], more: [],
    rows: [["From", data.expectedAddress], ["Recipient", data.recipient], ["Network fee", "estimate"], ["Inputs", "2 confirmed"], ["Change", "estimate"]] };
  await page.deliver({ ...shown, walletAction, review });
  assert.ok(page.root.text.startsWith(`You send 0.0015 BTC Paid to This address ${data.recipient} Network fee 0.000005 BTC (500 sats) Inputs 2 from your account ${data.expectedAddress} Change 0.000495 BTC back to the same account Network Bitcoin ✓ Read from what you are about to sign Worked out by Softfork You receive at least 120 USDC`));
  assert.doesNotMatch(page.root.text, /estimate|confirmed/);
  const swap = reviewPage();
  await swap.deliver({ ...shown, walletAction, review: { ...review, rows: [
    ["Arrives at", "Your own Ethereum account"], ["If the swap fails", "Refunded to this wallet, less 1900 sats"],
  ] } });
  assert.ok(swap.root.classes.has("bitcoin-swap"));
  assert.match(swap.root.text, /You receive at least 120 USDC Arrives at Your own Ethereum account If the swap fails .*1900 sats Slide/);
  assert.ok(!page.root.classes.has("bitcoin-swap"));
  page.slide();
  assert.equal(page.approved().length, 1);

  const changed = reviewPage();
  await changed.deliver({ ...shown, walletAction: { ...walletAction, data: { ...data, feeSats: "1" } } });
  assert.match(changed.root.text, /could not verify the Bitcoin transaction/);
  assert.equal(changed.knob(), null);
});

test("the review shows what it read, marks the rest as the app's word, and only a person's slide leaves the approval of it", async () => {
  const { answers, approved, cookies, deliver, knob, later, root, slide } = reviewPage({ inWalletWindow: true });
  assert.deepEqual(answers, [{ ready: true }]);
  await deliver(shown, { origin: "https://evil.example" });
  await deliver(shown, { source: {} });
  assert.equal(root.hidden, true, "only the page that frames it is heard");

  await deliver(shown);
  assert.match(root.text, /You send 100 USDC .*Paid to Your own account 0x742d.*Read from what you are about to sign Worked out by Softfork Price impact 0\.1%/);
  assert.doesNotMatch(root.text, /7 USDC|Network Base/, "the app's version of what it read is not shown");
  assert.equal(knob().attributes.get("aria-label"), "Slide to approve");
  slide(false);
  slide(true, 179);
  knob().listeners.get("keydown")!({ key: "Enter", isTrusted: false, preventDefault() {} });
  assert.deepEqual([approved(), cookies, later.length], [[], [], 0], "neither a script nor most of a slide approves");

  slide(true, 180);
  const [[send, wait]] = later;
  assert.equal(wait, 1_500, "in the wallet window the logo turns first");
  assert.equal(knob().disabled, true, "one slide, one approval");
  send();
  const [{ approved: handle }] = approved() as [{ approved: string }];
  assert.match(handle, /^[0-9a-f]{32}$/);
  assert.equal(cookies.length, 1);
  const record = left(cookies[0]);
  assert.deepEqual({ ...record, walletAction: record.walletAction.length }, { actionId, walletId: "metamask", walletAction: 64 }, "the action crosses only as its digest");
  assert.equal(cookies[0], `__Host-softfork.walletApproval.${handle}=${encodeURIComponent(JSON.stringify(record))}; Max-Age=120; Path=/; Secure; SameSite=Strict`);
});

test("the review of an order leaves its bytes, a locked one leaves nothing, and what cannot be read is only the app's word", async () => {
  const order = reviewPage();
  await order.deliver({ actionId, signs: SIGNS, locked: false, review });
  assert.match(order.root.text, /Order Buy 0\.5 .*Price 121\.6 USDC or less each.*Worked out by Softfork You send 7 USDC/);
  order.seen();
  order.wait();
  order.slide();
  assert.equal(order.later.length, 0, "the app may open the wallet window only at once");
  assert.deepEqual(left(order.cookies[0]), { actionId, signs: SIGNS });
  assert.equal(order.approved()[0].actionId, actionId);

  // Letting go outside the frame, which it may not hear: resting at the end approves too.
  const unheard = reviewPage();
  await unheard.deliver({ actionId, signs: SIGNS, locked: false, review });
  unheard.seen();
  unheard.wait();
  unheard.slide(true, 180, false);
  assert.equal(unheard.approved().length, 0);
  unheard.later.pop()![0]();
  assert.equal(unheard.approved().length, 1);

  const locked = reviewPage();
  await locked.deliver({ ...shown, locked: true });
  locked.slide();
  assert.deepEqual([locked.later, locked.approved()], [[], []]);

  const unread = reviewPage();
  await unread.deliver({ ...shown, walletAction: { kind: "alephium", data: {} } });
  assert.match(unread.root.text, /could not verify the Alephium transaction/);
  assert.equal(unread.knob(), null);
  assert.doesNotMatch(unread.root.text, /Read from|Worked out/);

  const refused = reviewPage();
  await refused.deliver({ ...shown, walletAction: { kind: "evm", data: { ...swap, value: "0x1" } } });
  assert.match(refused.root.text, /Nothing was sent/);
  assert.equal(refused.root.querySelector("button"), null, "nothing to slide");
});

const approve = { ...swap, to: USDC, data: `0x095ea7b3${"0".repeat(24)}${swap.to.slice(2).toLowerCase()}${(100_000_000).toString(16).padStart(64, "0")}` };
const word = (value: bigint | string) => (typeof value === "string" ? value.replace("0x", "") : value.toString(16)).padStart(64, "0");
const FEE = (0x30d40n * 0x989680n).toString();
const told = { title: "Supply 100 USDC", legs: [["You supply", "100 USDC"]], rows: [["Network", "Base"]] };
/** The swap after its permission, as the app asks for it. */
const later = { chain: 8453, account: FROM, walletId: "metamask", feeMost: FEE, slippageBps: 100, call: { to: swap.to, value: swap.value, data: swap.data } };
const withPlan = (steps: object[], first: object = approve) => ({ ...shown, walletAction: { kind: "evm", actionRef: { conversationId: "chat" }, data: first }, stays: true, plan: { steps } });

/** Slides for a plan in a tab, and asks for its later steps as the app's hidden frame does. */
async function slidPlan(steps: object[], tab = newTab(), more: object = {}) {
  const page = reviewPage({ tab });
  await page.deliver({ ...withPlan(steps), ...more });
  page.slide();
  if ("desktop" in more) await new Promise((sealed) => setTimeout(sealed, 50));
  const plan = page.approved().at(-1)?.approved as string;
  let asks = 0;
  const step = async (change: object = {}, data: object = swap, from = tab) => {
    const frame = reviewPage({ tab: from }), handle = String(++asks).padStart(32, "0");
    await frame.deliver({ handle, plan, step: 0, stays: true, actionId, walletId: "metamask", walletAction: { kind: "evm", actionRef: { conversationId: "chat" }, data }, ...change });
    return { answer: frame.answers.at(-1) as { handle: string; refused?: string }, cookies: frame.cookies, handle };
  };
  return { page, plan, step, tab };
}

test("a permission and its swap are one review with one slide, and the swap then keeps to what it showed", async () => {
  const { page, plan, step, tab } = await slidPlan([later, { ...later, call: { to: USDC, value: "0x0", data: approve.data } }]);
  assert.match(page.root.text, /Step 1 Swap 100 USDC for ETH .*You receive 0\.0652051 ETH or more .*2 wallet prompts Approve exactly 100 USDC for KyberSwap 0x[0-9a-f]{40} Swap 100 USDC for ETH/);
  assert.equal(left(page.cookies.find((cookie) => cookie.includes("walletApproval"))!).plan, plan, "the wallet window learns that more follows");
  assert.equal(left(page.cookies.find((cookie) => cookie.includes("walletApproval"))!).nextTitle, "Swap 100 USDC for ETH");
  const { answer, cookies, handle } = await step();
  assert.deepEqual(answer, { handle }, "approved without a slide");
  const approval = cookies.find((cookie) => cookie.includes(`walletApproval.${handle}`))!;
  assert.equal(left(approval).plan, plan, "a step is still left");
  assert.match((await step()).answer.refused!, /already approved once/);
  assert.equal(tab.storage.size, 0, "a refused step ends the plan");
  assert.deepEqual(JSON.parse(decodeURIComponent(tab.cookies.get(`__Host-softfork.planNext.${plan}`)!)), { ended: true }, "and the window that waits for it closes");
});

test("an open-wallet fallback replaces only the disabled waiting slide", async () => {
  const page = reviewPage();
  const slider = () => page.root.find((node) => node.className === "slide")!;
  await page.deliver({ ...shown, locked: true, waiting: "Waiting for MetaMask", handoff: true });
  assert.equal(slider().hidden, true);
  page.slide();
  assert.equal(page.approved().length, 0);
  await page.deliver({ ...shown, locked: true, waiting: "Waiting for MetaMask" });
  assert.equal(slider().hidden, false);
  assert.equal(page.knob().disabled, true);
  await page.deliver({ ...shown, handoff: true });
  assert.equal(slider().hidden, false);
});

test("a later step gets no approval unless it is the one slid for", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const limits = (at: number, value: bigint) => {
    const { facts } = walletCheck.limitsOf(check, swap, 0);
    return { ...later, call: { ...later.call, data: swap.data.split(facts[at]).join(word(value)) } };
  };
  const other = { ...later, call: { to: FROM, value: "0x1", data: "0x" } };
  const refusals: [string, object, RegExp, object?, object?][] = [
    ["another plan", later, /not open in this tab/, { plan: "f".repeat(32) }],
    ["a step it does not have", later, /not open in this tab/, { step: 1 }],
    ["another wallet", later, /another account or wallet/, { walletId: "rabby" }],
    ["another account", { ...other, account: `0x${"44".repeat(20)}` }, /another account or wallet/],
    ["another chain", { ...other, chain: 1 }, /another network/],
    ["another kind of account", later, /another network/, { ...solana("transfer SOL") }],
    ["more spent", limits(2, 99_999_999n), /takes more, pays less/],
    ["less received", limits(3, 10n ** 18n), /takes more, pays less/],
    ["another token", limits(1, BigInt("0x4200000000000000000000000000000000000006")), /takes more, pays less/],
    ["another action", other, /takes more, pays less/],
    ["a higher fee", { ...later, feeMost: String(BigInt(FEE) - 1n) }, /network fee is now higher/],
    ["another contract", later, /takes more, pays less/, {}, { ...swap, to: `0x${"22".repeat(20)}`, data: "0x12345678" }],
    ["a swap that pays somebody else", later, /Nothing was sent/, {}, { ...swap, data: swap.data.split(FROM.slice(2)).join("1".repeat(40)) }],
  ];
  for (const [name, asked, reason, change, data] of refusals) {
    const { step } = await slidPlan([asked]);
    const { answer, cookies } = await step(change, data);
    assert.match(answer.refused ?? "approved", reason, name);
    assert.ok(!cookies.some((cookie) => cookie.includes("walletApproval")), name);
  }

  const { step } = await slidPlan([later]);
  now += 30 * 60_000 + 1;
  assert.match((await step()).answer.refused!, /more than 30 minutes ago/);

  // Two frames ask at the same moment, and a tab copied from this one asks after it.
  const twice = await slidPlan([later]);
  const answers = await Promise.all([twice.step(), twice.step()]);
  assert.equal(answers.filter(({ answer }) => !answer.refused).length, 1);
  const copyOf = ({ cookies, storage }: ReturnType<typeof newTab>) => newTab(cookies, new Map(storage));
  const used = await slidPlan([later]), usedCopy = copyOf(used.tab);
  assert.equal((await used.step()).answer.refused, undefined);
  assert.match((await used.step({}, swap, usedCopy)).answer.refused!, /already approved once/);

  // Another slide in the tab, and a plan the app lets go of.
  const replaced = await slidPlan([later]);
  await slidPlan([later], replaced.tab);
  assert.match((await replaced.step()).answer.refused!, /not open in this tab/);
  const stopped = await slidPlan([later]), stoppedCopy = copyOf(stopped.tab);
  await reviewPage({ tab: stopped.tab }).deliver({ handle: "e".repeat(32), plan: stopped.plan, next: null });
  assert.match((await stopped.step()).answer.refused!, /not open in this tab/);
  assert.match((await stopped.step({}, swap, stoppedCopy)).answer.refused!, /no longer knows/, "nor in a frame that still sees the tab's old storage");
});

test("a used step stays used when the browser drops cookies, and the app cannot push them out", async () => {
  const { page, plan, step, tab } = await slidPlan([later, later]);
  const copy = newTab(tab.cookies, new Map(tab.storage)), used = `__Host-softfork.planUsed.${plan}`;
  assert.ok(tab.cookies.has(used), "written with the slide, before any step");
  const before = new Set(tab.cookies.keys());
  for (const next of [null, "9".repeat(64)]) await reviewPage({ tab }).deliver({ plan: "f".repeat(32), next });
  assert.deepEqual(new Set(tab.cookies.keys()), before, "a plan this tab does not have writes nothing");
  assert.equal((await step()).answer.refused, undefined);
  tab.cookies.delete(used);
  assert.match((await step({}, swap, copy)).answer.refused!, /no longer knows which steps/);
  assert.ok(page.approved().length);
});

test("without a plan no step goes on without its own slide", async () => {
  const { approved, cookies, deliver } = reviewPage();
  const { review: _review, locked: _locked, ...action } = shown;
  const handle = "a".repeat(32);
  await deliver({ handle, actionId, signs: SIGNS });
  await deliver({ handle, plan: handle, step: 0, actionId, signs: SIGNS });
  await deliver({ ...action });
  assert.deepEqual([approved(), cookies], [[], []], "a trading key signs without asking, so its order is always slid for");
  for (const kind of ["evm", "solana", "bitcoin", "alephium", "hyperliquid"]) {
    await deliver({ handle, ...action, walletAction: { kind, data: {} } });
    assert.deepEqual([approved().at(-1), cookies], [{ handle, refused: "Slide to approve this step on its own review." }, []], kind);
  }
});

type SolanaShape = { label: string; source: string; transaction: string; policy: { capability: string; protocol: string | null; inputAsset: string; outputAsset: string | null; amountAtomic: string; recipient: string | null } };
const recorded = (file: string) => JSON.parse(readFileSync(new URL(`./fixtures/${file}.json`, import.meta.url), "utf8"));
const shapes: SolanaShape[] = [...["swap_shapes", "lending_shapes", "transfer_shapes", "kamino_obligation_actions"].flatMap(recorded), { label: "mayan", ...recorded("mayan_bridge") },
  ...["orca", "raydium"].flatMap((venue) => recorded(`${venue}_liquidity`).map(({ owner, quote, transaction }: { owner: string; quote: { capability: string }; transaction: string }) =>
    ({ label: `${venue} ${quote.capability}`, source: owner, transaction })))];
const shape = (label: string) => shapes.find((built) => built.label === label)!;
/** A Solana action as Rust stages it, or with its bytes `changed`. */
function solana(label: string, changed: (bytes: Uint8Array) => void = () => {}) {
  const { source, transaction } = shape(label);
  const bytes = bs58.decode(transaction);
  changed(bytes);
  return { walletId: "phantom", walletAction: { kind: "solana" as const, data: { expectedAddress: source, message: bs58.encode(bytes), messageBase64: Buffer.from(bytes).toString("base64"), send: false } } };
}
/** Where the bytes of a value lie, from the end: the instructions follow the accounts. */
const at = (bytes: Uint8Array, value: string) => Buffer.from(bytes).lastIndexOf(Buffer.from(BigInt(value).toString(16).padStart(16, "0"), "hex").reverse());
const blockhash = (bytes: Uint8Array) => bytes.fill(9, 69 + 32 * bytes[68], 101 + 32 * bytes[68]);

/** As wallet_check/solana.rs numbers them. */
const VENUES = ["orca", "raydium", "sanctum", "kamino", "jupiter"];
const SHARES: Record<string, string> = { kamino: "kSOL", jupiter: "jlWSOL" };
const key = (address: string) => Buffer.from(bs58.decode(address)).toString("hex");
const mint = (symbol: string) => key(Object.entries(TOKENS.solana).find(([, [name]]) => name === symbol)![0]);

/** The step of that shape as the app asks for it: for at most `most`, and a swap for at least `least`. */
function solanaStep(label: string, most: bigint, least = 0n, { account = shape(label).source, recipient = shape(label).policy.recipient, venues = [shape(label).policy.protocol] as (string | null)[] } = {}) {
  const { capability, inputAsset, outputAsset } = shape(label).policy;
  return { chain: "solana", account, walletId: "phantom", told: { rows: [["Network fee", "Up to 0.000105 SOL"]] }, limits: venues.map((venue) => ({
    kind: capability === "deposit" ? 19 : capability === "transfer" ? 20 : 18,
    facts: [venue ? word(BigInt(VENUES.indexOf(venue))) : key(recipient!), mint(inputAsset), mint(capability === "deposit" ? SHARES[venue!] : outputAsset ?? inputAsset), word(most), word(least), key(account), word(0n), word(0n)],
  })) };
}

/** Slides for a plan of steps still to be prepared, and asks for the first as the app's hidden frame does. */
async function solanaPlanned(asked: object, sent: object) {
  const { walletAction: _action, walletId: _wallet, ...only } = shown;
  const tab = newTab(), page = reviewPage({ tab }), frame = reviewPage({ tab });
  await page.deliver({ ...only, plan: { steps: [asked] } });
  page.slide();
  await frame.deliver({ handle: "1".repeat(32), plan: page.approved().at(-1)?.approved, step: 0, stays: true, actionId, ...sent });
  return { text: page.root.text, refused: frame.answers.at(-1)!.refused as string | undefined, approved: frame.cookies.some((cookie) => cookie.includes("walletApproval")) };
}

test("the Solana review links decoded amounts, all venues, network and account without approving", async () => {
  const page = reviewPage({ inWalletWindow: true });
  const icons = { SOL: "/assets/sol.png", USDC: "/assets/usdc.png", "Jupiter Swap": "/assets/jupiter.png",
    Orca: "/assets/orca.png", Solana: "/assets/sol.png" };
  const step = solanaStep("orca SOL->USDC", 10_000_000n, 580_000n);
  step.limits[0].facts[0] = word(6n); // Jupiter Swap via Orca
  await page.deliver({ actionId, plan: { steps: [step] }, review, icons, logo: "/assets/phantom.png" });
  const links = [
    ["0.01 SOL at most", "SOL"], ["0.58 USDC or more", "USDC"],
    ["Jupiter Swap", "Jupiter Swap"], ["Orca", "Orca"], ["Solana", "Solana"], ["Up to 0.000105 SOL", "SOL"],
  ];
  assert.match(page.root.text, /Through Jupiter Swap via +Orca on +Solana .*Worked out by Softfork Network fee/);
  for (const [label, key] of links) {
    const link = page.root.find((node) => node.attributes.get("role") === "link" && node.text === label);
    assert.ok(link?.querySelector("img"), label);
    const click = link!.listeners.get("click")!;
    const before = page.answers.length;
    click({ isTrusted: false });
    assert.equal(page.answers.length, before);
    click({ isTrusted: true });
    assert.deepEqual(page.answers.at(-1), { actionId, reviewLink: key });
  }
  assert.ok(page.root.find((node) => node.attributes.get("aria-label") === `Copy ${step.account}`));
  assert.deepEqual([page.approved(), page.cookies], [[], []]);

  const action = solana("orca SOL->USDC");
  await page.deliver({ ...shown, ...action, icons: { ...icons, Orca: "https://example.com/image.png" } });
  assert.match(page.root.text, /You send 0\.001 SOL .*Through Orca on +Solana/);
  const venue = page.root.find((node) => node.attributes.get("role") === "link" && node.text === "Orca");
  assert.equal(venue?.querySelector("img"), null, "third-party marks stay out of the review");
});

test("an address links to its own network's explorer, and is short unless it could be someone else's", async () => {
  const friend = `0x${"44".repeat(20)}`, logo = "/assets/logo.png";
  const pays = (to: string) => ({ ...swap, to: USDC, data: `0xa9059cbb${word(to)}${word(5_000_000n)}` });
  const icons = { USDC: logo, "USDC on Ethereum": logo, "ETH on Ethereum": logo, "ETH on Base": logo, Base: logo, Ethereum: logo, Wormhole: logo, fees: logo };
  const drawn = async (message: object) => { const page = reviewPage(); await page.deliver(message); return page; };
  const sent = (to: string, more: object = {}) => drawn({ ...shown, walletAction: { kind: "evm", data: pays(to) }, icons, ...more });
  // Every link, by what it shows and the key it asks the app for.
  const links = (page: ReturnType<typeof reviewPage>) => {
    const found: [string, unknown][] = [];
    page.root.find((node) => {
      if (node.attributes.get("role") !== "link") return false;
      node.listeners.get("click")!({ isTrusted: true });
      found.push([node.text, page.answers.at(-1)!.reviewLink]);
      return false;
    });
    return found;
  };
  const short = (page: ReturnType<typeof reviewPage>, address: string) =>
    page.root.find((node) => node.tag === "code" && node.text === address)!.className === "one-line";

  const other = await sent(friend);
  assert.equal(short(other, friend), false, "a look-alike can share the short form");
  assert.deepEqual(links(other).slice(0, 3), [["5 USDC", "USDC"], [friend, friend], ["Base", "Base"]]);
  const bridge = `0x${"55".repeat(20)}`;
  const bridged = await sent(friend, { review: { legs: [], accounts: [["Through", "Polymarket’s bridge · Address verified", bridge]], more: [], rows: [] } });
  assert.equal(short(bridged, bridge), false, "a bridge is paid too");

  const further = await sent(friend, { review: { legs: [["You receive", "4.9 USDC\nEthereum"]], accounts: [["Through", "Wormhole"]], more: [],
    rows: [["Arrives at", "Your own account on Ethereum", FROM], ["Route", "Base → Wormhole → Ethereum"]] } });
  assert.ok(short(further, FROM));
  assert.deepEqual(links(further).slice(4), [["Wormhole", "Wormhole"], ["4.9 USDC", "USDC on Ethereum"], ["Ethereum", "Ethereum"],
    ["Ethereum", "Ethereum"], [FROM, `${FROM} on Ethereum`], ["Base", "Base"], ["Wormhole", "Wormhole"], ["Ethereum", "Ethereum"]]);

  const plan = await drawn({ ...withPlan([{ ...later, chain: 1, call: { ...pays(friend), to: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48" } }], pays(friend)), icons });
  const keys = links(plan).map(([, key]) => key);
  for (const key of ["USDC on Ethereum", "ETH on Ethereum", "ETH on Base", `${friend} on Ethereum`, `${friend} on Base`]) assert.ok(keys.includes(key), key);
  assert.ok(!keys.includes("USDC on Base"), "the app sent no link for it");
  assert.ok(!keys.includes("fees"), "its tracker is of one network");

  assert.deepEqual(links(await sent(friend, { icons: undefined })), [], "an older app opens none of these");
});

test("the same fee on consecutive Solana steps is shown once per step, without losing a different fee", async () => {
  const { walletAction: _action, walletId: _wallet, ...only } = shown;
  const step = (amount: string) => ({ ...solanaStep("orca SOL->USDC", 10_000_000n, 580_000n), told: { rows: [["Fees", amount]] } });
  const first = "up to 0.000105 SOL";
  const draw = async (second: string) => {
    const page = reviewPage();
    await page.deliver({ ...only, review: { more: [] }, plan: { steps: [step(first), step(second)] } });
    return page.root.text;
  };
  const shared = await draw(first);
  assert.ok(shared.includes("Fees per step " + first), shared);
  assert.equal(shared.split(first).length, 2);
  const different = await draw("up to 0.00011 SOL");
  assert.ok(different.includes(first) && different.includes("up to 0.00011 SOL") && !different.includes("Fees per step"));
});

test("a Solana step still to be prepared is shown by its limits and goes on only within them", async () => {
  const from = shape("orca USDC->SOL").source, to = shape("transfer USDC").policy.recipient;
  for (const [label, most, least, lines] of [
    ["orca USDC->SOL", 3_060_000n, 26_181_818n, `You send 3.06 USDC at most You receive 0.0261818 SOL or more Paid to Your own account ${from} Through Orca on Solana`],
    ["raydium USDC->RAY", 510_000n, 252_631n, `You send 0.51 USDC at most You receive 0.252631 RAY or more Paid to Your own account ${from} Through Raydium on Solana`],
    ["orca USDC->cbBTC", 499_800n, 588n, `You send 0.4998 USDC at most You receive 0.00000588 cbBTC or more`],
    ["kamino SOL deposit", 1_020_000n, 0n, `You lend 0.00102 SOL at most Held as kSOL, in your own account ${from} Through Kamino Lend on Solana`],
    ["jupiter SOL deposit", 1_020_000n, 0n, `You lend 0.00102 SOL at most Held as jlWSOL, in your own account ${from} Through Jupiter Lend on Solana`],
    ["transfer USDC", 1_020_000n, 0n, `You send 1.02 USDC at most Paid to This address ${to}`],
  ] as const) {
    const { text, refused, approved } = await solanaPlanned(solanaStep(label, most, least), solana(label));
    assert.ok(text.includes(lines), `${label}: ${text}`);
    assert.match(text, /Worked out by Softfork Network fee Up to 0\.000105 SOL/);
    // The first shape's own minimum is lower than its price here allows.
    assert.deepEqual([refused, approved], label === "orca USDC->SOL" || label === "orca USDC->cbBTC" ? ["This step now takes more, pays less or does something else than you approved.", false] : [undefined, true], label);
  }
});

test("a Solana action is read before it is slid for, and one with a token this page does not know is not", async () => {
  const drawn = async (label: string, change?: (bytes: Uint8Array) => void) => { const page = reviewPage(); await page.deliver({ ...shown, ...solana(label, change) }); return page.root.text; };
  const from = shape("orca USDC->SOL").source, to = shape("transfer USDC").policy.recipient;
  for (const [label, lines] of [
    ["raydium USDC->RAY", `You send 0.5 USDC You receive 0.257017 RAY or more Paid to Your own account ${from} Through Raydium on Solana`],
    ["kamino SOL deposit", `You lend 0.001 SOL Held as kSOL, in your own account ${from} Through Kamino Lend on Solana`],
    ["transfer USDC", `You send 1 USDC Paid to This address ${to}`],
  ]) assert.ok((await drawn(label)).startsWith(lines), `${label}: ${await drawn(label)}`);
  const strange = await drawn("raydium USDC->RAY", (bytes) => {
    const raw = Buffer.from(bytes), ray = raw.indexOf(Buffer.from(mint("RAY"), "hex"));
    bytes.fill(7, ray, ray + 32);
  });
  assert.match(strange, /^You send 0\.5 USDC You receive 257,017 units or more Of a token this page does not know US517G5965aydkZ46HS38QLi7UQiSojurfbQfKCELFx Paid to Your own account/);
});

test("every Solana action Softfork builds is read, and any other is refused", async () => {
  const say = async (label: string) => {
    const { title, lines } = (await readReview(check, solana(label)))!;
    return [title, ...lines.map((line) => line.join(" ").replace("\n", " "))].join(" | ");
  };
  const mine = (label: string) => shape(label).source;
  const own = (label: string) => `Paid to Your own account ${mine(label)}`, position = "Position Your own 8cUK3mqqfCstmHADJadn8sjEa9pxqXTX9NZoN6JVNBQa";
  for (const [label, said] of [
    ["kamino SOL withdraw", `Withdraw SOL from Kamino Lend | You return 0.123456 kSOL | You receive SOL, at Kamino Lend's own rate | ${own("kamino SOL withdraw")} | Through Kamino Lend on Solana`],
    ["jupiter SOL withdraw", `Withdraw SOL from Jupiter Lend | You return 0.000123456 jlWSOL | You receive SOL, at Jupiter Lend's own rate | ${own("jupiter SOL withdraw")} | Through Jupiter Lend on Solana`],
    ["collateralize SOL, first time", `Post SOL at Kamino Lend | You post 0.05 SOL | Backs Your own loan ${mine("borrow")} | Through Kamino Lend on Solana`],
    ["collateralize kSOL", `Post kSOL at Kamino Lend | You post 1 kSOL | Backs Your own loan ${mine("borrow")} | Through Kamino Lend on Solana`],
    ["borrow", `Borrow USDC from Kamino Lend | You receive 1 USDC | You owe 1 USDC, and interest | ${own("borrow")} | Through Kamino Lend on Solana`],
    ["repay all", `Repay USDC to Kamino Lend | You send All the USDC you owe there | Repays Your own loan ${mine("borrow")} | Through Kamino Lend on Solana`],
    ["uncollateralize", `Take SOL back from Kamino Lend | You take back All your collateral | You receive SOL, at Kamino Lend's own rate | ${own("borrow")} | Through Kamino Lend on Solana`],
    ["take back part of the collateral", `Take SOL back from Kamino Lend | You take back 17.323648 kSOL of your collateral | You receive SOL, at Kamino Lend's own rate | ${own("take back part of the collateral")} | Through Kamino Lend on Solana`],
    ["orca add_liquidity", `Add cbBTC and USDC on Orca | You send 0.0001 cbBTC at most | You send 0.01 USDC at most | ${position} | Through Orca on Solana`],
    ["orca remove_liquidity", `Withdraw cbBTC and USDC from Orca | You receive 0.00006315 cbBTC or more | You receive 0.006315 USDC or more | ${position} | ${own("orca remove_liquidity")} | Through Orca on Solana`],
    ["raydium add_liquidity", `Add RAY and USDC on Raydium | You send 1 RAY at most | You send 2.02 USDC at most | Pool takes 1.98 USDC at least | Held as The pool's own token, in your own account ${mine("raydium add_liquidity")} | Through Raydium on Solana`],
    ["raydium remove_liquidity", `Withdraw RAY and USDC from Raydium | You receive 9.9 RAY or more | You receive 19.8 USDC or more | You return 1 of the pool's own token | ${own("raydium remove_liquidity")} | Through Raydium on Solana`],
  ]) assert.equal(await say(label), said);
  assert.match(await say("mayan"), /^Send USDC to Hyperliquid \| You send 20 USDC \| Arrives 19\.544616 USDC or more, on Hyperliquid \| Paid to This address on Hyperliquid 0x99a5f7202c4983a6f0ca9d8f0526fcd9d2be9e1d \| If not delivered It comes back to you after .+, less [\d.]+ USDC at most \| Through Mayan on Solana$/);

  const other = new PublicKey(Buffer.alloc(32, 7)), refused = /could not read this transaction/;
  for (const [label, change, reason, why] of [
    ["repay all", ({ at, keys }) => { keys(at(-1))[1].pubkey = other; }, /does something Softfork does not allow/, "anyone may repay a loan, so it has to be the signer's own"],
    ["borrow", ({ at, keys }) => { keys(at(0))[2].pubkey = other; }, refused, "tokens for somebody else"],
    ["orca add_liquidity", ({ at, keys }) => { keys(at(2))[2].pubkey = other; }, refused, "a position somebody else holds"],
    ["orca add_liquidity", ({ at, keys }) => { keys(at(-1))[0].pubkey = other; }, refused, "another pool"],
    ["raydium add_liquidity", ({ at, keys }) => { keys(at(-1))[1].pubkey = other; }, refused, "another pool"],
    ["raydium remove_liquidity", ({ at, keys }) => { keys(at(0))[2].pubkey = other; }, refused, "tokens for somebody else"],
    ["mayan", ({ at }) => { at(3).data[37] ^= 1; }, refused, "another contract at the other end"],
    ["mayan", ({ at, keys }) => { keys(at(3))[0].pubkey = other; }, refused, "an order that is refunded to somebody else"],
    ["transfer USDC", ({ transaction, at }) => { transaction.add(at(-1)); }, refused, "one transfer more"],
  ] as [string, (built: { transaction: Transaction; at: (place: number) => TransactionInstruction; keys: (step: TransactionInstruction) => AccountMeta[] }) => void, RegExp, string][]) {
    const transaction = Transaction.from(bs58.decode(shape(label).transaction));
    change({ transaction, at: (place) => transaction.instructions.at(place)!, keys: ({ keys }) => keys });
    const bytes = transaction.serialize({ requireAllSignatures: false, verifySignatures: false });
    await assert.rejects(readReview(check, { walletAction: { kind: "solana", data: { expectedAddress: shape(label).source, message: bs58.encode(bytes), messageBase64: bytes.toString("base64") } } }), reason, why);
  }
});

test("what the browser still tells of an order does not open the slide of the review after it", async (t) => {
  t.mock.method(globalThis, "fetch", () => new Promise(() => {}));
  const page = reviewPage();
  await page.deliver({ actionId, signs: SIGNS, locked: false, review });
  void page.deliver({ ...shown, walletAction: { kind: "hyperliquid", data: { typedData: polymarketOrder(), expectedAddress: OWNER } } });
  await new Promise(setImmediate);
  page.seen();
  page.slide();
  assert.deepEqual([page.approved().length, page.knob().disabled], [0, true]);
});

test("an order's slide waits until what it signs and the slide have been in plain sight together for a moment", async () => {
  const page = reviewPage(), order = { actionId, signs: SIGNS, locked: false, review };
  await page.deliver(order);
  for (const [isVisible, part, said] of [[false, 1, /Something is covering the order/], [true, 0.2, /Bring the whole order into view/], [undefined, 0.2, /Bring the whole order into view/]] as const) {
    page.seen(isVisible, part);
    page.slide();
    assert.deepEqual([page.later.length, page.approved().length, page.knob().disabled], [0, 0, true], "covered or cut off");
    assert.match(page.root.text, said);
  }
  for (const part of [0, 1] as const) {
    page.seen();
    page.seen(true, 0.5, part);
    page.slide();
    assert.deepEqual([page.later.length, page.approved().length, page.knob().disabled], [0, 0, true], "only one of the two");
  }
  page.seen();
  page.slide();
  assert.equal(page.approved().length, 0, "not at once");
  page.wait();
  // Another order in its place starts the wait again, and so does covering this one halfway through a slide.
  await page.deliver(order);
  page.slide();
  assert.deepEqual([page.later.length, page.approved().length], [0, 0]);
  page.seen();
  page.wait();
  page.seen(false);
  page.slide();
  assert.equal(page.approved().length, 0);
  // A browser that cannot tell what is covered says nothing of it, and a scaled screen cuts a sliver off.
  page.seen(undefined, 0.98);
  page.wait();
  page.slide();
  assert.equal(page.approved().length, 1);
});

test("what a transfer brings elsewhere stays with Softfork's word for it, and what it sends is not said twice", async () => {
  const review = { legs: [["You send", "1 USDC"], ["You receive at least", "0.0001 BTC"]], rows: [["Minimum received", "0.0001 BTC"], ["To", "0x1"]], more: [] };
  const page = reviewPage();
  await page.deliver({ ...shown, ...solana("transfer USDC"), review });
  assert.match(page.root.text, /^You send 1 USDC Paid to This address .* Worked out by Softfork You receive at least 0\.0001 BTC Minimum received 0\.0001 BTC Slide/);
});

test("a Solana step outside its limits gets no approval", async () => {
  const swapped = "raydium USDC->RAY", step = solanaStep(swapped, 510_000n, 252_631n), takes = /takes more, pays less/;
  const { policy } = shape(swapped), stranger = bs58.decode(shape("transfer USDC").policy.recipient!);
  const own = (bytes: Uint8Array) => {
    // The third key from the instruction's end pays: its place in the list, and there somebody else's account.
    const paying = bytes[at(bytes, policy.amountAtomic) - 1 - 1 - 3];
    bytes.set(stranger, 69 + 32 * paying);
  };
  const refusals: [string, object, object, RegExp][] = [
    ["more spent", solanaStep(swapped, 499_800n, 247_578n), solana(swapped), takes],
    ["less received", step, solana(swapped, (bytes) => { bytes[at(bytes, "257017") + 2] -= 1; }), takes],
    ["another venue", solanaStep(swapped, 510_000n, 252_631n, { venues: ["orca"] }), solana(swapped), takes],
    ["another token", solanaStep("orca USDC->cbBTC", 510_000n, 600n), solana(swapped), takes],
    ["another recipient", solanaStep("transfer USDC", 1_020_000n, 0n, { recipient: shape(swapped).source }), solana("transfer USDC"), takes],
    ["an account of somebody else", step, solana(swapped, own), takes],
    ["another action", step, solana("transfer USDC"), takes],
    ["another signer", step, { ...solana(swapped), walletId: "ledger" }, /another account or wallet/],
    ["another account", solanaStep(swapped, 510_000n, 252_631n, { account: shape("transfer USDC").policy.recipient! }), solana(swapped), /another account or wallet/],
    ["another network", step, { walletId: "phantom", walletAction: { kind: "evm", data: swap } }, /another network/],
    ["two versions of one transaction", step, { walletId: "phantom", walletAction: { kind: "solana", data: { ...solana(swapped).walletAction.data, message: solana(swapped, blockhash).walletAction.data.message } } }, takes],
  ];
  for (const [name, asked, sent, reason] of refusals) {
    const { refused, approved } = await solanaPlanned(asked, sent);
    assert.match(refused ?? "approved", reason, name);
    assert.equal(approved, false, name);
  }

  const nothing = { ...step, limits: step.limits.map(({ kind, facts }) => ({ kind, facts: facts.map((fact, index) => index === 4 ? word(0n) : fact) })) };
  const page = reviewPage(), { walletAction: _action, walletId: _wallet, ...only } = shown;
  await page.deliver({ ...only, plan: { steps: [nothing] } });
  assert.match(page.root.text, /could pay you nothing\. Nothing was approved/);
  assert.equal(page.root.querySelector("button"), null, "nothing to slide");

  // Of the venues the review names, any will do.
  const either = solanaStep("orca SOL->USDC", 1_020_000n, 105_600n, { venues: ["orca", "raydium"] });
  const { text, approved } = await solanaPlanned(either, solana("raydium SOL->USDC"));
  assert.match(text, /Through Orca or Raydium on Solana/);
  assert.equal(approved, true);
  const lender = solanaStep("kamino SOL deposit", 1_020_000n);
  assert.equal((await solanaPlanned(lender, solana("jupiter SOL deposit"))).approved, false, "a lender the review did not name");
  assert.match((await solanaPlanned(solanaStep("kamino SOL deposit", 1_020_000n, 0n, { venues: ["kamino", "jupiter"] }), solana("jupiter SOL deposit"))).text, /Held as kSOL or jlWSOL, in your own account .*Through Kamino Lend or Jupiter Lend on Solana/);
});

test("a Solana action that ran out goes on once more, the same but for its time, or a swap for no less", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const again = async (label: string, change: (bytes: Uint8Array) => void, wait = 0, times = 1) => {
    const tab = newTab(), page = reviewPage({ tab });
    await page.deliver({ ...shown, ...solana(label) });
    page.slide();
    now += wait;
    let frame = reviewPage({ tab });
    for (let time = 0; time < times; time += 1) {
      frame = reviewPage({ tab });
      await frame.deliver({ handle: "1".repeat(32), plan: page.approved().at(-1)!.approved, step: -1, stays: false, actionId, ...solana(label, change) });
    }
    const refused = frame.answers.at(-1)!.refused as string | undefined;
    assert.equal(refused === undefined, frame.cookies.some((cookie) => cookie.includes("walletApproval")));
    return refused;
  };
  const sold = "raydium SOL->USDC", { policy } = shape(sold);
  assert.equal(await again("transfer SOL", blockhash), undefined);
  assert.equal(await again("mayan", blockhash), undefined, "one whose next quote needs its own slide");
  assert.equal(await again(sold, (bytes) => { blockhash(bytes); bytes[at(bytes, "117986")] += 1; }), undefined, "a new quote that pays more");
  assert.match(await again(sold, (bytes) => { bytes[at(bytes, "117986")] -= 1; }) ?? "", /pays less/);
  assert.match(await again(sold, (bytes) => { bytes[at(bytes, policy.amountAtomic)] += 1; }) ?? "", /takes more/);
  assert.match(await again("transfer SOL", (bytes) => { bytes[at(bytes, "1000000")] -= 1; }) ?? "", /something else/, "a transfer has no quote");
  assert.match(await again("mayan", (bytes) => { bytes[bytes.length - 1] ^= 1; }) ?? "", /something else/);
  assert.match(await again("transfer SOL", blockhash, 120_001) ?? "", /more than 2 minutes ago/);
  assert.match(await again("transfer SOL", blockhash, 0, 2) ?? "", /not open in this tab|already approved once/);

  // It takes the place of the one slid for: once a wallet window has that, there is no second one.
  for (const taken of [true, false]) {
    const tab = newTab(), page = reviewPage({ tab }), frame = reviewPage({ tab });
    const approvals = () => [...tab.cookies.keys()].filter((name) => name.includes("walletApproval"));
    await page.deliver({ ...shown, ...solana("transfer SOL") });
    page.slide();
    const [first] = approvals();
    if (taken) tab.cookies.delete(first);
    await frame.deliver({ handle: "1".repeat(32), plan: page.approved().at(-1)!.approved, step: -1, stays: false, actionId, ...solana("transfer SOL", blockhash) });
    const refused = frame.answers.at(-1)!.refused as string | undefined;
    if (taken) assert.match(refused!, /may already have gone to your wallet/); else assert.equal(refused, undefined);
    assert.deepEqual(approvals(), taken ? [] : [`__Host-softfork.walletApproval.${"1".repeat(32)}`], "one slide, one approval");
  }
});

test("an approval left for a later step cannot pass for another plan's first one", async () => {
  const cookies = new Map<string, string>(), tab = newTab(cookies), page = reviewPage({ tab }), again = reviewPage({ tab });
  await page.deliver({ ...shown, ...solana("transfer SOL") });
  page.slide();
  const first = page.approved().at(-1)!.approved as string, name = `__Host-softfork.walletApproval.${first}`;
  cookies.delete(name); // The wallet window took it.
  const { answer } = await (await slidPlan([later], newTab(cookies))).step({ handle: first });
  assert.ok(answer.refused);
  assert.equal(cookies.has(name), false);
  await again.deliver({ handle: "1".repeat(32), plan: first, step: -1, stays: false, actionId, ...solana("transfer SOL", blockhash) });
  assert.match(again.answers.at(-1)!.refused as string, /may already have gone to your wallet/);
});

test("an order's slide is only ever on the order's own review", async () => {
  const next = { handle: "1".repeat(32), token: "2".repeat(64) };
  for (const more of [{ tradingKey: `0x${"11".repeat(20)}` }, { next: null }, { next }, {}]) {
    for (const plan of ["1".repeat(32), Object.assign(["1".repeat(32)], { steps: [later] }), { steps: [later] }]) {
      const page = reviewPage();
      await page.deliver({ ...withPlan([later]), signs: SIGNS, plan, ...more });
      assert.equal(page.root.querySelector("button"), null, "nothing to slide");
      assert.equal(page.root.text, "", "and nothing shown in its place");
    }
  }
});

test("in Softfork Desktop an approval is only in the wallet window's link", async () => {
  const { page, plan, tab } = await slidPlan([later], newTab(), { desktop: true });
  const frame = reviewPage({ tab });
  assert.ok((page.approved()[0] as { link?: object }).link);
  await frame.deliver({ handle: "1".repeat(32), plan, step: 0, desktop: true, actionId, walletId: "metamask", walletAction: { kind: "evm", data: swap } });
  assert.ok((frame.answers.at(-1) as { link?: object }).link);
  assert.deepEqual([...tab.cookies.keys()].filter((name) => name.includes("walletApproval")), []);
  const order = reviewPage();
  await order.deliver({ actionId, signs: SIGNS, locked: false, desktop: true, review });
  order.seen();
  order.wait();
  order.slide();
  assert.equal(order.cookies.filter((cookie) => cookie.includes("walletApproval")).length, 1, "but an order's, which Desktop's own frame signs");
  assert.equal((order.approved()[0] as { link?: object }).link, undefined);
});

test("a plan's lines are this page's own, with a permission shown beside the action it is for", async () => {
  const market = "0xa238dd80c259a72e81d7e4664a9801593f98d1c5", unlisted = `0x${"77".repeat(20)}`;
  const allow = (token: string, amount: bigint) => ({ ...swap, to: token, data: `0x095ea7b3${word(market)}${word(amount)}` });
  const supply = { ...later, told, call: { to: market, value: "0x0", data: `0x617ba037${[USDC, 100_000_000n, FROM, 0n].map(word).join("")}` } };
  const drawn = async (message: object) => { const page = reviewPage(); await page.deliver(message); return page.root.text; };

  const deposit = reviewPage();
  await deposit.deliver(withPlan([supply], allow(USDC, 100_000_000n)));
  const one = deposit.root.text;
  assert.ok(one.startsWith(`You send 100 USDC Belongs to Your own account ${FROM} Through Aave v3 on Base 2 wallet prompts`));
  const prompts = deposit.root.querySelector("ol")!;
  assert.deepEqual(prompts.children.map((item) => (item as Element).text), [
    `Approve exactly 100 USDC for Aave v3 ${market}`, "Supply 100 USDC to Aave v3",
  ]);
  assert.equal(prompts.querySelector("code")?.text, market);
  assert.ok(prompts.find((item) => item.attributes.get("aria-label") === `Copy ${market}`));
  assert.ok(deposit.root.find((item) => item.attributes.get("aria-label") === `Copy ${FROM}`));
  assert.match(one, /Total fees At most 0\.000004 ETH, and Base's data fee ✓ Rechecked before each signature/);
  assert.doesNotMatch(one, /You supply 100 USDC/, "said once");
  const linked = reviewPage();
  await linked.deliver({ ...withPlan([supply], allow(USDC, 100_000_000n)), icons: { USDC: "/assets/usdc.png", "Aave v3 on Base": "/assets/aave.png" } });
  const spender = linked.root.querySelector("ol")!.find((item) => item.attributes.get("role") === "link")!;
  assert.equal(spender.querySelector("code")?.text, market);
  assert.equal(spender.attributes.get("aria-label"), `View ${market} on the block explorer`);
  const visit = spender.listeners.get("click")!;
  visit({ isTrusted: false });
  assert.ok(linked.answers.every((message) => !message.reviewLink));
  visit({ isTrusted: true });
  assert.deepEqual(linked.answers.at(-1), { actionId, reviewLink: market });
  assert.deepEqual(linked.approved(), []);
  const rows = [["Market", "Aave v3 · Base"], ["Collateral", "0.026 USDT ($0.03)"], ["Borrowing power", "$0"],
    ["USDC supplied", "1.00 → 101.00 USDC"], ["Health", "No debt"], ["Collateral", "USDC can't back a loan here"]];
  const withPosition = withPlan([{ ...supply, told: { ...told, rows } }], allow(USDC, 100_000_000n));
  await deposit.deliver({ ...withPosition, review: { ...review, more: [["Maximum fee", "0.000002 ETH"]] } });
  const details = deposit.root.querySelector("details")!;
  assert.equal(details.open, false);
  assert.match(details.querySelector("summary")!.text, /1.00 → 101.00 USDC/);
  assert.match(details.text, /Collateral 0.026 USDT .*Borrowing power \$0 .*Health No debt .*Step 1 fee cap 0.000002 ETH/);
  assert.doesNotMatch(deposit.root.text.split("Details from Softfork")[0], /Borrowing power|No debt|Step 1 fee/);
  assert.match(deposit.root.text, /Approve exactly 100 USDC .*Supply 100 USDC .*Total fees At most/);
  rows.push(["Collateral", "Aave may enable eligible supplied assets as collateral automatically"]);
  await deposit.deliver(withPosition);
  assert.match(deposit.root.text.split("Details from Softfork")[0], /may enable eligible/);
  rows[4] = ["Health", "1.10 → 1.15"];
  await deposit.deliver(withPosition);
  assert.match(deposit.root.text.split("Details from Softfork")[0], /Health 1.10 → 1.15/);
  assert.deepEqual(deposit.approved(), []);
  assert.match(await drawn(withPlan([{ ...supply, call: { ...supply.call, data: "0x617ba0371234" } }], allow(USDC, 5n))), /does not allow/);
  assert.match(await drawn(withPlan([{ ...supply, call: { ...supply.call, to: unlisted } }], allow(USDC, 5n))), /^This page could not read a step of this plan\. Nothing was approved\./);

  // The app's word for the account of a transaction is not this page's.
  const lies = solana("transfer SOL"), signer = lies.walletAction.data.expectedAddress;
  lies.walletAction.data.expectedAddress = "the app's words";
  const elsewhere = await drawn({ ...withPlan([later]), ...lies });
  assert.match(elsewhere, new RegExp(`From ${signer}`));
  assert.doesNotMatch(elsewhere, /the app's words/);

  const unnamed = await drawn(withPlan([supply], allow(unlisted, 5n)));
  assert.match(unnamed, new RegExp(`^Step 1 Allow Aave v3 to use a token Token allowed 5 units Of this contract, which this page does not know as a token ${unlisted} Permission for Aave v3 ${market} .*Step 2 Supply 100 USDC to Aave v3 .*Asks 2 times in all`), "a permission it cannot show as an amount is a step of its own");

  // "Revoke all" has no first action: every step is still to be prepared.
  const { walletAction: _action, walletId: _wallet, ...only } = shown;
  const revoke = (token: string) => ({ ...later, call: { to: token, value: "0x0", data: allow(token, 0n).data } });
  const page = reviewPage();
  await page.deliver({ ...only, plan: { steps: [revoke(USDC), revoke(unlisted)] } });
  assert.match(page.root.text, new RegExp(`Step 1 Take back Aave v3's permission for USDC New permission None: 0 USDC Permission for Aave v3 ${market} .*Step 2 .*None, for this token ${unlisted}.*Asks 2 times in all`));
  const heading = (text: string) => page.root.find((node) => node.className === "step" && node.text.startsWith(text));
  assert.ok(heading("Step 1 Take back") && heading("Step 2 "), "each step's row is a heading");
  page.slide();
  assert.deepEqual([page.approved().length, page.cookies.filter((cookie) => cookie.includes("walletApproval"))], [1, []], "no action to approve yet");

  for (const step of [{ ...later, chain: "solana" }, { ...later, slippageBps: 1_001 }, { ...later, call: undefined }, { ...later, feeMost: undefined }]) {
    const page = reviewPage();
    await page.deliver(withPlan([step]));
    assert.match(page.root.text, /Nothing was (approved|sent)/);
    assert.equal(page.root.querySelector("button"), null, "nothing to slide");
  }
});
