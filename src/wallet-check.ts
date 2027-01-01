// What is about to be signed, read by the proven check in wallet-check.wasm rather than taken from
// Softfork's server. The wallet page, its trading-key frame and the app's review all read it here.

import { fromBase64, fromHex, hex } from "./bytes.ts";
import { canonical } from "./records.ts";
import type { EvmCall, TypedData } from "./types.d.ts";

/** What the check says of a call: a number for what it does, and eight words. */
export type CheckedFacts = { kind: number; facts: string[] };

const REFUSED = "This transaction does something Softfork does not allow. Nothing was sent.";

export function sameWalletData(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object" || Array.isArray(left) !== Array.isArray(right)) return false;
  const [one, other] = [left, right] as Record<string, unknown>[];
  const keys = Object.keys(one);
  return keys.length === Object.keys(other).length
    && keys.every((key) => Object.hasOwn(other, key) && sameWalletData(one[key], other[key]));
}

export function loadWalletCheck(url: string | URL = "/wallet-check.wasm") {
  return WebAssembly.instantiateStreaming(fetch(url, { signal: AbortSignal.timeout(5_000) })).then(({ instance }) => instance)
    .catch(() => { throw new Error("This page could not load its transaction check. Nothing was sent. Try again."); });
}

/** What wallet-check.wasm exports. */
type Check = {
  memory: WebAssembly.Memory;
  call_buffer(): number;
  call_capacity(): number;
  facts_buffer(): number;
  read_call(length: number, now: number): number;
  read_any_token(length: number): number;
  read_order(length: number): number;
  read_message(length: number, now: number): number;
  read_solana(length: number): number;
  keeps_to(approved: number, does: number): number;
  lower_facts(does: number, bps: number): void;
};
type Read = "read_call" | "read_any_token" | "read_order" | "read_message" | "read_solana";
const exportsOf = ({ exports }: WebAssembly.Instance) => exports as unknown as Check;

function hand({ memory, call_buffer, call_capacity }: Check, bytes: string) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(bytes) || bytes.length > 2 * call_capacity()) throw new Error(REFUSED);
  new Uint8Array(memory.buffer).set(fromHex(bytes), call_buffer());
}

const factsOf = ({ memory, facts_buffer }: Check) => hex(new Uint8Array(memory.buffer, facts_buffer(), 256)).match(/.{64}/g)!;
// The check has no clock of its own.
const now = () => Math.floor(Date.now() / 1000);

// What the check says of these bytes: a number for what they do, and up to eight words of facts.
function ask(instance: WebAssembly.Instance, read: Read, bytes: string): CheckedFacts {
  const exports = exportsOf(instance);
  hand(exports, bytes);
  const kind = exports[read](bytes.length / 2, now());
  if (kind === 1) throw new Error(REFUSED);
  return { kind, facts: factsOf(exports) };
}

// As wallet_check/liquidity.rs numbers them.
const LIQUIDITY_VENUES = ["uniswap", "uniswap_v4", "pancakeswap", "pancakeswap_infinity", "aerodrome"];
const LIQUIDITY_STEPS = ["add", "withdraw", "collect", "stake", "unstake", "harvest", "claim", "approve", "approve_position", "leave"].map((step) => "liquidity_" + step) as Extract<CheckedCall, { protocol: string }>["operation"][];

// As wallet_check/protocols.rs numbers them, from 1.
const USES = ["supply", "withdraw", "borrow", "repay", "collateral_on", "collateral_off", "withdraw_shares", "repay_shares", "pledge", "release", "convert", "request", "claim", "swap",
  "add_three", "remove_three", "bridge", "claim_bridged", "bridge_to_alephium", "repay_up_to"] as const;

const address = (word: string) => "0x" + word.slice(24);
const amount = (word: string) => BigInt("0x" + word).toString();
const ticks = (word: string) => [48, 56].map((at) => parseInt(word.slice(at, at + 8), 16) | 0);

const word = (digits: string) => digits.padStart(64, "0");

// A call as the check takes it: who calls what on which network, with how much, then its data.
function callBytes({ chainId, from, to, value, data }: EvmCall) {
  const words = [BigInt(chainId).toString(16), from.slice(2), to.slice(2), BigInt(value).toString(16)].map(word).join("");
  if (words.length !== 256) throw new Error(REFUSED);
  return words + data.slice(2);
}

function readFacts(instance: WebAssembly.Instance, read: Read, transaction: EvmCall) {
  const { kind, facts } = ask(instance, read, callBytes(transaction));
  return kind === 0 ? undefined : { kind, facts };
}

const TOKEN_PROGRAM = "06ddf6e1d765a193d9cbe146ceeb79ac1cb485ed5f5b37913a8cf5857eff00a9";
const TOKEN_ACCOUNTS = "8c97258f4e2489f1bb3d1029148e0d830b5a1399daff1084048e7bd8dbe9f859";
const KAMINO = "04b2acb11258cce3682c418ba872ff3df91102712f15af12b6be69b3435b0008";
const KAMINO_MARKET = "667ae8d45855a9755053492c804a1e70d1005819a83a2be2769b190d0d2de112";
const DERIVED = hex(new TextEncoder().encode("ProgramDerivedAddress"));

// Which of these `seeds` gives `account`. A Solana program keeps an account at a hash of them and of the
// highest number that gives an address without a key. No one can open an account at another number's.
async function placeOf(account: string, seeds: string[], program: string) {
  for (let number = 255; number >= 0; number -= 1) {
    const places = await Promise.all(seeds.map((seed) => crypto.subtle.digest("SHA-256",
      fromHex(seed + number.toString(16).padStart(2, "0") + program + DERIVED))));
    const at = places.findIndex((place) => hex(new Uint8Array(place)) === account);
    if (at >= 0) return at;
  }
}

// Kamino lets anyone repay any loan. This is the owner's own in its main market, the first they have there.
const ownLoan = async (loan: string, owner: string) => await placeOf(loan, ["0000" + owner + KAMINO_MARKET + "00".repeat(64)], KAMINO) !== undefined;

/** What a Solana transaction does, as wallet_check/solana.rs numbers it, or nothing for one Softfork does not
 * build. It names the account it pays with: one of `tokens` takes that place when it is the signer's own for it. */
export async function readSolana(instance: WebAssembly.Instance, { messageBase64 }: { messageBase64: string }, tokens: string[] = []): Promise<CheckedFacts | undefined> {
  const { kind, facts } = ask(instance, "read_solana", hex(fromBase64(messageBase64)));
  if (kind === 0) return;
  if (kind === 29 && !await ownLoan(facts[6], facts[5])) throw new Error(REFUSED);
  if (!tokens.includes(facts[1])) facts[1] = tokens[await placeOf(facts[1], tokens.map((token) => facts[5] + TOKEN_PROGRAM + token), TOKEN_ACCOUNTS) ?? -1] ?? facts[1];
  return { kind, facts };
}

/** What the check reads in an Ethereum, Base or BNB Chain transaction. */
export type CheckedCall =
  | { operation: "kyberswap_swap"; input: string; output: string; amount: string; minimum: string }
  | { operation: "uniswap_swap"; input: string; output: string; amount: string; minimum: string }
  | { operation: "kyberswap_approve"; input: string; spender: string; amount: string }
  | { operation: "token_approve"; input: string; spender: string; amount: string }
  | { operation: "transfer"; token: string; to: string; amount: string }
  /** A lender, a staking contract, Curve, Pendle, Sky or a bridge. `words` are its facts as they are, for what has more of them. */
  | { operation: "use"; does: typeof USES[number]; contract: string; token: string; amount: string; other: string; minimum: string; number: string; words: string[] }
  | { operation: "liquidity_add"; protocol: string; tokens: string[]; most: string[]; bounds: string[]; ticks: number[] }
  | { operation: "liquidity_approve"; protocol: string; token: string; spender: string; amount: string }
  | { operation: "liquidity_leave"; protocol: string; token: string; amount: string }
  | { operation: "liquidity_claim"; protocol: string }
  /** `swept` is the token paid beside the network's coin, and the zero address when none is named. `least` is what a
   * withdrawal, a collection or a harvest must pay of the two, or the call fails. */
  | { operation: "liquidity_withdraw" | "liquidity_collect" | "liquidity_stake" | "liquidity_unstake" | "liquidity_harvest" | "liquidity_approve_position";
      protocol: string; position: string; swept: string; least: string[]; tokens?: string[] };

/** What an EVM transaction does. Nothing for a contract the check does not know. */
export function readWalletCall(instance: WebAssembly.Instance, transaction: EvmCall) {
  const read = readFacts(instance, "read_call", transaction);
  return read && callOf(read);
}

/** What the check's number and facts say, in words and amounts. */
export function callOf({ kind, facts }: CheckedFacts): CheckedCall {
  if (kind === 2 || kind === 21) return { operation: kind === 2 ? "kyberswap_swap" : "uniswap_swap", input: address(facts[0]), output: address(facts[1]), amount: amount(facts[2]), minimum: amount(facts[3]) };
  if (kind === 3 || kind === 17) return { operation: kind === 3 ? "kyberswap_approve" : "token_approve", input: address(facts[0]), spender: address(facts[1]), amount: amount(facts[2]) };
  if (kind === 22) return { operation: "transfer", token: address(facts[0]), to: address(facts[1]), amount: amount(facts[2]) };
  if (kind === 27) return { operation: "use", does: USES[Number(amount(facts[1])) - 1], contract: address(facts[0]), token: address(facts[2]), amount: amount(facts[3]), other: address(facts[4]), minimum: amount(facts[5]), number: amount(facts[6]), words: facts };
  const operation = LIQUIDITY_STEPS[kind - 4];
  const protocol = LIQUIDITY_VENUES[Number(amount(facts[0]))];
  if (!operation || !protocol) throw new Error(REFUSED);
  const terms = facts.slice(1);
  if (operation === "liquidity_add") return { operation, protocol, tokens: terms.slice(0, 2).map(address), most: terms.slice(2, 4).map(amount), bounds: terms.slice(4, 6).map(amount), ticks: ticks(terms[6]) };
  if (operation === "liquidity_approve") return { operation, protocol, token: address(terms[0]), spender: address(terms[1]), amount: amount(terms[2]) };
  if (operation === "liquidity_leave") return { operation, protocol, token: address(terms[0]), amount: amount(terms[1]) };
  if (operation === "liquidity_claim") return { operation, protocol };
  return { operation, protocol, position: amount(terms[0]), swept: address(terms[1]), least: terms.slice(2, 4).map(amount),
    ...(operation === "liquidity_withdraw" && amount(terms[6]) !== "0" && { tokens: terms.slice(5, 7).map(address) }) };
}

/** What an EVM transaction does, a permission on any token and a transfer of one included. */
export const readAnyCall = (instance: WebAssembly.Instance, transaction: EvmCall) => readFacts(instance, "read_call", transaction) ?? readFacts(instance, "read_any_token", transaction);

/** What a later step of a plan is held to: the facts the check reads in it. The least it pays is
 * `slippageBps` lower, for the price may move until then. */
export function limitsOf(instance: WebAssembly.Instance, transaction: EvmCall, slippageBps: number): CheckedFacts {
  const exports = exportsOf(instance), read = readAnyCall(instance, transaction);
  if (!read) throw new Error("This page could not read a step of this plan. Nothing was approved.");
  hand(exports, read.facts.join(""));
  exports.lower_facts(read.kind, slippageBps);
  return { kind: read.kind, facts: factsOf(exports) };
}

/** Whether what the check reads in a later step keeps to the facts it was approved with. */
export function keepsFacts(instance: WebAssembly.Instance, limits: CheckedFacts, read: CheckedFacts) {
  const exports = exportsOf(instance);
  hand(exports, [...limits.facts, ...read.facts].join(""));
  return exports.keeps_to(limits.kind, read.kind) === 1;
}

/** Whether a later step is the one approved, taking no more and paying no less. */
export function keepsTo(instance: WebAssembly.Instance, limits: CheckedFacts, transaction: EvmCall) {
  const read = readAnyCall(instance, transaction);
  return read !== undefined && keepsFacts(instance, limits, read);
}

const text = (word: string) => String.fromCharCode(...fromHex(word)).replace(/\0+$/, "");

/** What a wallet signs instead of a transaction: for Hyperliquid, `token` with Hyperliquid's own number for it, or for Polymarket. */
export type WalletMessage =
  | { operation: "move"; amount: string; toPerps: boolean }
  | { operation: "pay"; token: string; amount: string; to: string }
  | { operation: "bridge"; amount: string; fromSpot: boolean }
  | { operation: "trading_key"; key: string | undefined }
  /** An order gives at most `gives` and gets at least `gets`, in millionths of a dollar or share. `shares` is Polymarket's number for them. */
  | { operation: "polymarket_order"; buys: boolean; account: string; gives: string; gets: string; shares: string }
  | { operation: "polymarket_open"; account: string }
  | { operation: "polymarket_withdraw"; account: string; to: string; amount: string }
  | { operation: "polymarket_collect"; account: string; market: string; operator?: string };

/** What a message says, or nothing for one Softfork does not use. */
export function readMessage(instance: WebAssembly.Instance, typedData: TypedData): WalletMessage | undefined {
  const { kind, facts } = ask(instance, "read_message", hex(new TextEncoder().encode(canonical(typedData))));
  if (kind === 23) return { operation: "move", amount: text(facts[0]), toPerps: amount(facts[1]) === "1" };
  if (kind === 24) return { operation: "pay", token: `${text(facts[0])}:0x${facts[1].slice(32)}`, amount: text(facts[2]), to: address(facts[3]) };
  if (kind === 25) return { operation: "bridge", amount: text(facts[0]), fromSpot: amount(facts[1]) === "1" };
  if (kind === 26) return { operation: "trading_key", key: amount(facts[0]) === "0" ? undefined : address(facts[0]) };
  const account = address(facts[0]);
  if (kind === 33 || kind === 34) return { operation: "polymarket_order", buys: kind === 33, account, gives: amount(facts[1]), gets: amount(facts[2]), shares: text(facts.slice(3, 6).join("")) };
  if (kind === 35) return { operation: "polymarket_open", account };
  if (kind === 36) return { operation: "polymarket_withdraw", account, to: address(facts[1]), amount: amount(facts[2]) };
  if (kind === 37) return { operation: "polymarket_collect", account, market: "0x" + facts[1], operator: amount(facts[2]) === "0" ? undefined : address(facts[2]) };
}

/** A name as text without the marks that could hide or reorder it. */
export const plainName = (name: string) => name.replace(/(?!\s)\p{C}/gu, "").trim().split(/\s+/).join(" ");

/** The market a Polymarket message names only by number, from Polymarket itself: its own number, its
 * question, and for an order the outcome its shares are of. */
export async function polymarketMarket(read: { shares: string } | { market: string }) {
  const named = "shares" in read ? `clob_token_ids=${read.shares}` : `condition_ids=${read.market}`;
  const unread = () => { throw new Error("Polymarket's own page of this market could not be read. Nothing was signed. Try again."); };
  // It lists a settled market only when asked for those.
  for (const settled of ["", "&closed=true"]) {
    const markets: { id: string; question: string; conditionId: string; outcomes: string; clobTokenIds?: string; positionIds?: string[] | null }[] = await fetch(`https://gamma-api.polymarket.com/markets?${named}${settled}`, { signal: AbortSignal.timeout(10_000) })
      .then((response) => response.json()).catch(unread);
    if (!Array.isArray(markets) || markets.length > 1) unread();
    for (const { id, question, conditionId, outcomes, clobTokenIds, positionIds } of markets) try {
      const at = "shares" in read ? [JSON.parse(clobTokenIds || "[]"), positionIds ?? []].map((numbers) => numbers.indexOf(read.shares)).find((index) => index >= 0) : undefined;
      const outcome = at === undefined ? "" : plainName(JSON.parse(outcomes)[at]);
      if ("shares" in read ? !outcome : conditionId.toLowerCase() !== read.market) unread();
      return { id: String(id), question: plainName(question), outcome };
    } catch { unread(); }
  }
  throw new Error("Polymarket does not know the market this is for. Nothing was signed.");
}

/** `market` is Hyperliquid's own number. */
export type TradingKeyAction =
  | { operation: "hyperliquid_order"; market: string; side: "buy" | "sell"; price: string; size: string; closes: boolean }
  | { operation: "hyperliquid_cancel"; market: string; order: string }
  | { operation: "hyperliquid_leverage"; market: string; leverage: string };

/** What a Hyperliquid trading key signs the hash of. */
export function readTradingKeyAction(instance: WebAssembly.Instance, signs: string): TradingKeyAction {
  const { kind, facts } = ask(instance, "read_order", signs.slice(2));
  const market = amount(facts[0]);
  if (kind === 15) return { operation: "hyperliquid_cancel", market, order: amount(facts[1]) };
  if (kind === 16) return { operation: "hyperliquid_leverage", market, leverage: amount(facts[1]) };
  return { operation: "hyperliquid_order", market, side: amount(facts[1]) === "1" ? "buy" : "sell", price: text(facts[2]), size: text(facts[3]), closes: amount(facts[4]) === "1" };
}
