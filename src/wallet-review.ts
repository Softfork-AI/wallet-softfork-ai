// The lines of a review, made from the bytes about to be signed as wallet-check.wasm reads them, and
// from this page's own names. Nothing here comes from Softfork's server or its app.
import { readAlephium, type AlephiumRequest } from "./alephium.ts";
import { readBitcoin, type BitcoinRequest } from "./bitcoin.ts";
import { base58, fromBase58, fromBase64, fromHex, hex } from "./bytes.ts";
import { callOf, type CheckedCall, type CheckedFacts, type TradingKeyAction, polymarketMarket, readAnyCall, readMessage, readSolana, readTradingKeyAction } from "./wallet-check.ts";
import { keccak_256 } from "./trading-key-crypto.ts";
import type { EvmTransaction, SolanaMessage, TypedRequest, WalletAction } from "./types.d.ts";
import TOKENS, { ALEPHIUM_CONTRACTS, CALLED, CONTRACTS, marketName } from "./wallet-tokens.ts";

/** `network` is where a line of a plan on several is. `whole` says the lines name every amount that comes of
 * the action, as they cannot for a transfer. `asks` says what the wallet is asked, for the line of a plan that
 * counts the times it asks. */
export type Line = [label: string, text: string, address?: string, network?: string];
export type Review = { title: string; whole?: boolean; asks?: string; lines: Line[] };
type Chain = number | string;

const NETWORKS: Record<Chain, [name: string, coin: string]> = { 1: ["Ethereum", "ETH"], 56: ["BNB Chain", "BNB"], 8453: ["Base", "ETH"], solana: ["Solana", "SOL"] };
const VENUES: Record<string, string> = { kyberswap: "KyberSwap", uniswap: "Uniswap v3", uniswap_v4: "Uniswap v4", pancakeswap: "PancakeSwap v3", pancakeswap_infinity: "PancakeSwap Infinity", aerodrome: "Aero" };
// Contracts that pass a permission on: an exchange here is allowed through its Permit2.
const PERMIT2 = ["0x000000000022d473030f116ddee9f6b43ac78ba3", "0x31c2f6fcff4f8759b3bd5bf0e1084a055615c768"];
// KyberSwap's address for the network's own coin, and the one the liquidity venues use.
const COINS = ["0x" + "ee".repeat(20), "0x" + "0".repeat(40)];

export function units(atomic: bigint | string, decimals: number) {
  const digits = BigInt(atomic).toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals).replace(/\B(?=(\d{3})+$)/g, ",");
  const part = digits.slice(digits.length - decimals).replace(/0+$/, "");
  return part ? `${whole}.${part}` : whole;
}

// Six figures are enough beside "or more" and "at most", rounded so that both stay true.
function short(atomic: bigint | string, decimals: number, up?: boolean) {
  const drop = 10n ** BigInt(Math.max(Math.min(String(atomic).length - 6, decimals - 2), 0));
  return units((BigInt(atomic) + (up ? drop - 1n : 0n)) / drop * drop, decimals);
}

function token(chainId: Chain, address: string): [symbol: string, decimals: number, venue?: string, asset?: string] {
  if (COINS.includes(address)) return [NETWORKS[chainId][1], 18];
  const listed = TOKENS[chainId]?.[address];
  if (!listed) throw new Error("This transaction uses a token this page does not know. Nothing was sent.");
  return listed;
}

// Base adds a small fee for its data on Ethereum, which the transaction does not name.
const feeText = (chainId: Chain, wei: bigint) => `At most ${short(wei, 18, true)} ${NETWORKS[chainId][1]}${chainId === 8453 ? ", and Base's data fee" : ""}`;

/** The most wei a transaction's gas can cost. */
export const feeOf = ({ gasLimit, gasPrice, maxFeePerGas }: EvmTransaction) => BigInt(gasLimit) * BigInt((gasPrice ?? maxFeePerGas)!);

// The prices between which a position earns: each tick is 0.01 % of the first token's price in the second.
function rangeText([lower, upper]: number[], chainId: Chain, tokens: string[]) {
  // The ends of every pool, but for how far apart its ticks are.
  if (lower <= -887_200 && upper >= 887_200) return "Every price";
  const [[first, places], [second, others]] = tokens.map((address) => token(chainId, address));
  const [low, high] = [lower, upper].map((tick) => 1.0001 ** tick * 10 ** (places - others));
  const shown = (price: number) => price.toLocaleString("en-US", { maximumSignificantDigits: 5 });
  return low >= 1 ? `${shown(low)} to ${shown(high)} ${second} per ${first}` : `${shown(1 / high)} to ${shown(1 / low)} ${first} per ${second}`;
}

// An amount of something this page does not know, which need not even be a token.
const counted = (amount: string) => `${BigInt(amount) >> 255n ? "Any amount, without limit" : `${units(amount, 0)} units`}\nOf this contract, which this page does not know as a token`;

// The networks a bridge joins, by the numbers its messages give them.
const BRIDGED: Record<string, Chain> = { 2: 1, 4: 56 };
const ALL = String(2n ** 256n - 1n);

/** What a call to a lender, a staking contract, Curve, Pendle, Sky or a bridge does. */
function useReview({ does, contract, token: paid, amount, other, minimum, number, words }: Extract<CheckedCall, { operation: "use" }>, chainId: Chain, from: string): Review {
  const network = NETWORKS[chainId][0], venue = CONTRACTS[chainId][contract] ?? CALLED[contract];
  const name = (address: string) => token(chainId, address)[0];
  const sum = (atomic: string, address: string) => `${units(atomic, token(chainId, address)[1])} ${name(address)}`;
  const least = (atomic: string, address: string): Line => ["You receive", `${short(atomic, token(chainId, address)[1])} ${name(address)} or more`];
  const own: Line = ["Paid to", "Your own account", from], held: Line = ["Belongs to", "Your own account", from], through: Line = ["Through", `${venue} on ${network}`];
  const reads = (title: string, whole: boolean, ...lines: Line[]): Review => ({ title, ...(whole && { whole }), asks: `to ${title[0].toLowerCase()}${title.slice(1)}`, lines: [...lines, through] });
  // Compound keeps one balance of what it lends: below nothing, it is a loan.
  const compound = venue === "Compound III" && name(paid) === "USDC";
  const shares = (whose: string) => `${name(paid)}, for ${whose}\nThe transaction counts the shares, so Softfork works out the amount`;
  switch (does) {
    case "supply": return amount === ALL ? reads(`Repay all your ${name(paid)} to ${venue}`, false, ["You send", `All the ${name(paid)} you owe there`], ["Repays", "Your own loan", from])
      : reads(`${compound ? "Repay or supply" : "Supply"} ${sum(amount, paid)} to ${venue}`, true, ["You send", compound ? `${sum(amount, paid)}\nIt repays a loan you have there first` : sum(amount, paid)], held);
    case "withdraw": return reads(`${compound ? "Withdraw or borrow" : "Withdraw"} ${amount === ALL ? `all your ${name(paid)}` : sum(amount, paid)} from ${venue}`, amount !== ALL,
      ["You receive", amount === ALL ? `All the ${name(paid)} you have there` : compound ? `${sum(amount, paid)}\nWhat you have not supplied is borrowed` : sum(amount, paid)], own);
    case "withdraw_shares": return reads(`Withdraw ${name(paid)} from ${venue}`, false, ["You receive", shares("shares of yours")], own);
    case "borrow": return reads(`Borrow ${sum(amount, paid)} from ${venue}`, true, ["You receive", sum(amount, paid)], ["You owe", `${sum(amount, paid)}, and interest`], own);
    case "repay": return reads(`Repay ${amount === ALL ? `all your ${name(paid)}` : sum(amount, paid)} to ${venue}`, amount !== ALL, ["You send", amount === ALL ? `All the ${name(paid)} you owe there` : sum(amount, paid)], ["Repays", "Your own loan", from]);
    case "repay_up_to": return reads(`Repay all your ${name(paid)} to ${venue}`, true, ["You send", `${sum(amount, paid)} at most\nWhat the loan does not need comes back`], ["Repays", "Your own loan", from]);
    case "repay_shares": return reads(`Repay ${name(paid)} to ${venue}`, false, ["You send", shares("shares of your loan")], ["Repays", "Your own loan", from]);
    case "collateral_on": case "collateral_off": return reads(`${does === "collateral_on" ? "Let" : "Stop letting"} your ${name(paid)} on ${venue} back a loan`, true,
      ["Your collateral", `The ${name(paid)} you supplied can ${does === "collateral_on" ? "now" : "no longer"} be sold to repay your loan`]);
    case "pledge": return reads(`Supply ${sum(amount, paid)} to ${venue} as collateral`, true, ["You send", sum(amount, paid)], ["For loans of", name(other)], held);
    case "release": return reads(`Withdraw ${sum(amount, paid)} of collateral from ${venue}`, true, ["You receive", sum(amount, paid)], ["For loans of", name(other)], own);
    case "convert": return reads(COINS.includes(paid) ? `Stake ${sum(amount, paid)} with ${venue}` : `Change ${sum(amount, paid)} into ${name(other)}`, false, ["You send", sum(amount, paid)], ["You receive", `${name(other)}, at ${venue}'s own rate`], own);
    case "request": return reads(`Unstake ${sum(amount, paid)} from ${venue}`, false, ["You send", sum(amount, paid)], ["You receive", `${name(other)} later, which you then claim`], ["Claimed by", "Your own account", from]);
    case "claim": return reads(`Claim your ${name(other)} from ${venue}`, false, ["You receive", `The ${name(other)} of your request #${number}`], own);
    case "swap": return reads(`Swap ${sum(amount, paid)} for ${name(other)}`, true, ["You send", sum(amount, paid)], least(minimum, other), own);
    case "add_three": case "remove_three": {
      const [first, second, third, last] = words.slice(2, 6).map((word) => BigInt(`0x${word}`).toString()), pool = (atomic: string) => `${short(atomic, 18)} of the pool's own token`;
      const coins = ["DAI", "USDC", "USDT"].map((symbol) => Object.keys(TOKENS[chainId]).find((address) => name(address) === symbol)!);
      return does === "add_three" ? reads(`Add to ${venue}`, true, ...[first, second, third].flatMap((atomic, at): Line[] => atomic === "0" ? [] : [["You send", sum(atomic, coins[at])]]), ["You receive", `${pool(last)} or more`], own)
        : reads(`Withdraw from ${venue}`, true, ["You send", pool(first)], ...[second, third, last].map((atomic, at) => least(atomic, coins[at])), own);
    }
    case "bridge": case "claim_bridged": case "bridge_to_alephium": break;
  }
  if (does === "bridge") {
    const there = chainId === 1 ? 56 : 1;
    return reads(`Bridge ${sum(amount, paid)} to ${NETWORKS[there][0]}`, true, ["You send", sum(amount, paid)], ["You receive", `${units(amount, 18)} ${token(there, other)[0]} on ${NETWORKS[there][0]}\nOnce you claim it there`],
      ["Paid to", `The same account on ${NETWORKS[there][0]}`, from], ...(number === "0" ? [] : [["Bridge fee", `${units(number, 18)} ${NETWORKS[chainId][1]}`] satisfies Line]));
  }
  if (does === "bridge_to_alephium") return reads(`Bridge ${sum(amount, paid)} to Alephium`, true, ["You send", sum(amount, paid)], ["Paid to", "This address on Alephium", alephiumAddress(words)]);
  // A bridge counts in eight decimals at most, and Alephium's own coin has no address.
  const [symbol, decimals] = other === `0x${"ff".padStart(40, "0")}` && BigInt(paid) === 0n ? ["ALPH", 18] : token(BRIDGED[Number(other)], paid);
  const origin = BRIDGED[Number(other)];
  return reads(`Claim ${units(amount, Math.min(decimals, 8))} ${symbol} from ${venue}`, true, ["You receive", `${units(amount, Math.min(decimals, 8))} ${symbol}${origin && origin !== chainId ? `, bridged from ${NETWORKS[origin][0]}` : ""}`], own);
}

/** The Alephium account a bridge pays: one of an account in groups, or a newer one with the group it is paid in. */
function alephiumAddress(words: string[]) {
  const length = Number(BigInt(`0x${words[4]}`)), bytes = fromHex(words[6] + words[7]).slice(0, length);
  if (length === 33 && bytes[0] === 0) return base58(bytes);
  if (length === 40 && bytes[0] === 4) return `${base58(bytes.slice(0, 39))}:${bytes[39]}`;
  throw new Error("This bridge pays an Alephium account this page cannot name. Nothing was sent.");
}

function callReview(call: CheckedCall, chainId: Chain, from: string): Review {
  if (call.operation === "use") return useReview(call, chainId, from);
  const network = NETWORKS[chainId][0];
  const { operation } = call;
  const venue = VENUES["protocol" in call ? call.protocol : (operation === "uniswap_swap" ? "uniswap" : "kyberswap")];
  const name = (address: string) => token(chainId, address)[0];
  const sum = (atomic: string, address: string) => `${units(atomic, token(chainId, address)[1])} ${name(address)}`;
  const least = (atomic: string, address: string) => `${short(atomic, token(chainId, address)[1])} ${name(address)}`;
  const own: Line = ["Paid to", "Your own account", from];
  const through: Line = ["Through", `${venue} on ${network}`];
  if (operation === "kyberswap_swap" || operation === "uniswap_swap") {
    const given = sum(call.amount, call.input);
    return { title: `Swap ${given} for ${name(call.output)}`, whole: true, asks: "to swap",
      lines: [["You send", given], ["You receive", `${least(call.minimum, call.output)} or more`], own, through] };
  }
  if (operation === "transfer") {
    const known = COINS.includes(call.token) || TOKENS[chainId][call.token], paid: Line[] = [["Paid to", "This address", call.to], ["Network", network]];
    // Without the token's decimals this page can only count, so the app says the amount too.
    if (!known) return { title: "Send a token", asks: "to send it", lines: [["Token sent", counted(call.amount), call.token], ...paid] };
    return { title: `Send ${sum(call.amount, call.token)}`, asks: "to send", lines: [["You send", sum(call.amount, call.token)], ...paid] };
  }
  if (operation === "token_approve") {
    const { input, spender } = call, known = PERMIT2.includes(spender) ? "Permit2" : CONTRACTS[chainId][spender], whom = known ?? "a contract";
    const permission: Line[] = [["Permission for", known ?? "This contract", spender], ["Network", network]];
    const listed = TOKENS[chainId][input];
    if (call.amount === "0") return { title: `Take back ${whom}'s permission for ${listed?.[0] ?? "a token"}`, asks: `Revoke ${listed?.[0] ?? "token"} access for ${whom}`,
      lines: [listed ? ["New permission", `None: 0 ${listed[0]}`] : ["New permission", "None, for this token", input], ...permission] };
    if (!listed) return { title: `Allow ${whom} to use a token`, lines: [["Token allowed", counted(call.amount), input], ...permission] };
    return { title: `Allow ${whom} to use ${sum(call.amount, input)}`, whole: true, asks: `Approve exactly ${sum(call.amount, input)} for ${whom}`,
      lines: [["You allow", sum(call.amount, input)], ...permission] };
  }
  if (operation === "kyberswap_approve" || operation === "liquidity_approve" || operation === "liquidity_leave") {
    const address = "input" in call ? call.input : call.token, spender = "spender" in call ? call.spender : undefined;
    const permit2 = spender !== undefined && PERMIT2.includes(spender);
    // Taking liquidity out in one step does not name the contract it lets hold it: the app says which.
    const permission: Line[] = spender ? [["Permission for", permit2 ? `Permit2, which ${venue} uses` : venue, spender]] : [];
    const whom = permit2 ? "Permit2" : venue;
    const hour = operation === "liquidity_leave" ? ", for at most an hour" : "";
    // What the permission was before is not in the call, so that stays with what the app says.
    if (call.amount === "0") return { title: `Take back ${venue}'s permission for ${name(address)}`, asks: `Revoke ${name(address)} access for ${whom}`,
      lines: [["New permission", `None: 0 ${name(address)}`], ...permission, through] };
    return { title: `Allow ${venue} to use ${sum(call.amount, address)}`, whole: true, asks: `Approve exactly ${sum(call.amount, address)} for ${whom}${hour}`,
      lines: [["You allow", sum(call.amount, address) + hour], ...permission, through] };
  }
  if (operation === "liquidity_add") {
    return { title: `Add ${call.tokens.map(name).join(" and ")} on ${venue}`, whole: true, asks: "to add them",
      lines: [...call.most.map((most, index): Line => ["You send", `${sum(most, call.tokens[index])} at most`]),
        ...call.bounds.map((bound, index): Line => ["Pool takes", `${sum(bound, call.tokens[index])} at ${call.protocol.includes("_") ? "most" : "least"}`]),
        ["Price range", rangeText(call.ticks, chainId, call.tokens)], ["Belongs to", "Your own account", from], through] };
  }
  if (operation === "liquidity_claim") return { title: `Claim your ${venue} rewards`, asks: "to claim", lines: [own, through] };
  const does = { liquidity_withdraw: "Withdraw from", liquidity_collect: "Collect the fees of", liquidity_stake: "Stake", liquidity_unstake: "Unstake",
    liquidity_harvest: "Collect the rewards of", liquidity_approve_position: "Let the farm hold" }[call.operation];
  const title = `${does} position #${call.position}`;
  // Paid straight to the signer, the call names neither of the position's tokens, so the app does.
  const pair = call.tokens ?? (COINS.includes(call.swept) ? undefined : [COINS[0], call.swept]);
  const bound = operation !== "liquidity_withdraw" ? "" : call.least.every((least) => least === "0") ? ", with no least amount" : `\nAt least ${call.least.join(" and ")} of their smallest units`;
  const paid: Line[] = !pair ? [["You receive", `The position's own two tokens${bound}`]]
    : pair.map((address, index): Line => ["You receive", `${least(call.least[index], address)} or more`]);
  return { title, asks: title,
    lines: [["Action", title], ...(operation === "liquidity_approve_position" ? [] : operation === "liquidity_stake" ? [["Held by", `${venue}'s farm, for your account`] satisfies Line]
      : operation === "liquidity_unstake" || call.protocol === "aerodrome" && operation === "liquidity_harvest" ? [own] : [...paid, own]), through] };
}

/** The Solana address a word holds. */
export const solanaAddress = (word: string) => base58(fromHex(word));

// As wallet_check/solana.rs numbers them.
const SOLANA_VENUES = ["Orca", "Raydium", "Sanctum", "Kamino Lend", "Jupiter Lend", "Jito", "Jupiter Swap via Orca", "Jupiter Swap via Raydium"];

const SOLANA_TOKENS = Object.keys(TOKENS.solana).map((address) => hex(fromBase58(address)));
const UNREAD = "This page could not read this transaction. Nothing was sent.";

/** What the check reads in a Solana transaction. Phantom signs one copy of it and other wallets the other. */
export async function readSolanaAction(check: WebAssembly.Instance, data: SolanaMessage) {
  const read = base58(fromBase64(data.messageBase64)) === data.message ? await readSolana(check, data, SOLANA_TOKENS) : undefined;
  if (!read) throw new Error(UNREAD);
  return read;
}

// An action, or a step still to be prepared, from its limits: one for each venue Softfork may choose,
// which differ in nothing else but a lender's own share token.
function solanaReview(limits: CheckedFacts[], from: string, exact?: boolean): Review {
  const [{ kind, facts }] = limits;
  const listed = (word: string) => {
    const known = TOKENS.solana[solanaAddress(word)];
    // Only of what is about to be signed can the person still look the token up.
    if (!known && !exact) throw new Error("This plan uses a token this page does not know. Nothing was approved.");
    return known;
  };
  const number = (at: number) => BigInt("0x" + facts[at]), name = (word: string) => listed(word)?.[0] ?? "a token";
  // An amount, with the token's address when this page does not know it, and what is said of it.
  const sum = (label: string, at: number, word: string, note = "", rounded?: boolean): Line => {
    const known = listed(word), value = number(at);
    return known ? [label, `${(rounded ? short : units)(value, known[1])} ${known[0]}${note}`] : [label, `${units(value, 0)} units${note}\nOf a token this page does not know`, solanaAddress(word)];
  };
  const own: Line = ["Paid to", "Your own account", from], venues = limits.map((limit) => SOLANA_VENUES[Number("0x" + limit.facts[0])]);
  const same = limits.every((limit) => limit.kind === kind && limit.facts.every((word, at) => word === facts[at] || at === 0 && [18, 19].includes(kind) || at === 2 && kind === 19));
  const shares = kind === 19 ? limits.map((limit) => listed(limit.facts[2])) : [], most = exact ? "" : " at most";
  if (!same || [18, 19, 28, 30, 31].includes(kind) && venues.some((venue) => venue === undefined) || shares.some((share, at) => share?.[2] !== venues[at] || share?.[3] !== name(facts[1]))) {
    throw new Error("This plan has a step this page cannot check. Nothing was approved.");
  }
  const [venue] = venues, through: Line = ["Through", `${venues.join(" or ")} on Solana`], [input, output] = [facts[1], facts[2]].map((word) => /^0+$/.test(word) ? "" : name(word));
  const position: Line | undefined = facts[0].endsWith("0") ? ["Position", "Your own", solanaAddress(facts[7])] : undefined;
  switch (kind) {
    case 18: {
      if (number(4) === 0n) throw new Error("A step of this plan could pay you nothing. Nothing was approved.");
      return { title: venue === "Jito" ? `Stake ${input} with Jito` : `Swap ${input} for ${output}`, whole: true, asks: "to swap", lines: [sum("You send", 3, facts[1], most), sum("You receive", 4, facts[2], " or more", true), own, through] };
    }
    case 19: return { title: `Lend ${input}`, whole: true, asks: "to lend", lines: [sum("You lend", 3, facts[1], most), ["Held as", `${shares.map((share) => share![0]).join(" or ")}, in your own account`, from], through] };
    case 20: return { title: `Send ${input}`, asks: "to send", lines: [sum("You send", 3, facts[2], most), ["Paid to", "This address", solanaAddress(facts[0])], ["Network", "Solana"]] };
    case 28: return { title: `Withdraw ${output} from ${venue}`, asks: "to withdraw", lines: [sum("You return", 3, facts[1], most), ["You receive", `${output}, at ${venue}'s own rate`], own, through] };
    case 29: return loanReview();
    case 30: return { title: `Add ${input} and ${output} on ${venue}`, whole: true, asks: "to add them", lines: [sum("You send", 3, facts[1], " at most"), sum("You send", 4, facts[2], " at most"),
      ...(position ? [position] : [sum("Pool takes", 6, facts[2], " at least"), ["Held as", "The pool's own token, in your own account", from] satisfies Line]), through] };
    case 31: return { title: `Withdraw ${input} and ${output} from ${venue}`, whole: true, asks: "to withdraw them", lines: [sum("You receive", 3, facts[1], " or more", true), sum("You receive", 4, facts[2], " or more", true),
      position ?? ["You return", `${units(number(6), 6)} of the pool's own token`], own, through] };
    case 32: return { title: `Send ${output} to Hyperliquid`, whole: true, asks: "to send", lines: [sum("You send", 3, facts[2], most), sum("Arrives", 4, facts[2], " or more, on Hyperliquid"), ["Paid to", "This address on Hyperliquid", "0x" + facts[0].slice(24)],
      ["If not delivered", `It comes back to you after ${new Date(Number(number(7)) * 1_000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}, less ${sum("", 6, facts[2])[1]} at most`], ["Through", "Mayan on Solana"]] };
  }
  throw new Error(UNREAD);

  function loanReview(): Review {
    const all = number(3) === 2n ** 64n - 1n, lender = "Kamino Lend", at: Line = ["Through", `${lender} on Solana`], loan: Line = ["Backs", "Your own loan", from];
    switch (number(0)) {
      case 1n: case 2n: return { title: `Post ${input} at ${lender}`, whole: true, asks: "to post it", lines: [sum("You post", 3, facts[1], most), loan, at] };
      case 3n: return { title: `Borrow ${input} from ${lender}`, whole: true, asks: "to borrow", lines: [sum("You receive", 3, facts[1], most), ["You owe", `${sum("", 3, facts[1])[1]}, and interest`], own, at] };
      case 4n: return { title: `Repay ${input} to ${lender}`, whole: !all, asks: "to repay", lines: [all ? ["You send", `All the ${input} you owe there`] : sum("You send", 3, facts[1], most), ["Repays", "Your own loan", from], at] };
      default: return { title: `Take ${input} back from ${lender}`, asks: "to take it back", lines: [all ? ["You take back", "All your collateral"] : sum("You take back", 3, facts[2], " of your collateral"), ["You receive", `${input}, at ${lender}'s own rate`], own, at] };
    }
  }
}

// The only contract the check lets USDC leave Hyperliquid to (message.rs).
const MAYAN = "0xe087f468efaece33b6b9b15c9448b8268bc3efe4";

function orderReview(action: TradingKeyAction): Review {
  const name = marketName(Number(action.market));
  const market: Line = ["Market", name ? `${name} ${Number(action.market) < 10_000 ? "perpetual" : "token, for USDC"}, Hyperliquid market ${action.market}` : `Hyperliquid market ${action.market}, which this page does not know by name`];
  if (action.operation === "hyperliquid_cancel") return { title: "Cancel an order", lines: [market, ["Order", `#${action.order}`]] };
  if (action.operation === "hyperliquid_leverage") return { title: `Set leverage to ${action.leverage}×`, lines: [market, ["Leverage", `${action.leverage}×`]] };
  const { side, price, closes } = action, size = `${action.size} ${name ?? "of the coin below"}`;
  return { title: `${side === "buy" ? "Buy" : "Sell"} ${name ? size : action.size}`, lines: [["Order", `${side === "buy" ? "Buy" : "Sell"} ${size}${closes ? ", only to close what you hold" : ""}`], market,
    ["Price", `${price} USDC or ${side === "buy" ? "less" : "more"} each`]] };
}

// Polymarket's contracts on Polygon make each account at an address that follows from its owner's, so this
// page works out which are a wallet's own and has to take nobody's word for it.
const ACCOUNTS = "00000000000fb5c9adea0298d729a0cb3823cc07", OLDEST_ACCOUNTS = "aacfeea03eb1561c4e67d661e40682bd20e3541b";
// The code an account is made with, up to its owner: today's, and that of accounts made before 29 June 2026.
const CODES = [
  "6100923d8160233d39737a18edfe055488a3128f01f563e5b479d92ffc3a60195155f3363d3d373d3d363d602036600436635c60da1b60e01b36527fa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50545afa5036515af43d6000803e604d573d6000fd5b3d6000f3",
  "61007d3d8160233d397358ca52ebe0dadfdf531cde7062e76746de4db1eb60095155f3363d3d373d3d363d7f360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc545af43d6000803e6038573d6000fd5b3d6000f3",
];
const OLDEST_CODE_HASH = "2bce2127ff07fb632d16c8347c4ebf501f4841168bed00d9e6ef715ddb6fcecf";

const keccak = (bytes: string) => hex(keccak_256(fromHex(bytes)));
const madeAt = (factory: string, salt: string, codeHash: string) => "0x" + keccak(`ff${factory}${salt}${codeHash}`).slice(24);

// Whether `account` is one Polymarket makes for `owner`.
function ownsPolymarket(owner: string, account: string, primaryType: string) {
  const word = owner.toLowerCase().slice(2).padStart(64, "0"), terms = ACCOUNTS.padStart(64, "0") + word;
  const safe = madeAt(OLDEST_ACCOUNTS, keccak(word), OLDEST_CODE_HASH);
  if (primaryType === "SafeTx") return account === safe;
  return primaryType === "Order" && account === safe || CODES.some((code) => madeAt(ACCOUNTS, keccak(terms), keccak(code + terms)) === account);
}

// The signed transfer names only the bridge. Ask the bridge directly for the route to this
// signer, both when displaying the slide and again in the signing window.
async function withdrawalReview(request: TypedRequest, account: string, to: string, amount: string): Promise<Review> {
  const { expectedAddress, polymarketWithdrawal: destination, typedData } = request;
  const refused = new Error("Could not verify the withdrawal address with Polymarket. Nothing was signed.");
  if (!destination || Object.keys(destination).length !== 2) throw refused;
  const { chainId, token } = destination;
  if (![1, 56, 8453].includes(chainId) || typeof token !== "string" || !/^0x[0-9a-f]{40}$/.test(token)) throw refused;
  const symbol = TOKENS[chainId][token]?.[0];
  if (symbol !== "USDC" && symbol !== "USDT") throw refused;
  const recipient = expectedAddress.toLowerCase();
  const deadline = typedData.primaryType === "SafeTx" ? Infinity : Number(typedData.message.deadline) * 1000;
  if (Date.now() >= deadline || [account, recipient, token].includes(to)) throw refused;
  const body = { address: account, toChainId: String(chainId), toTokenAddress: token, recipientAddr: recipient };
  const address = await fetch("https://bridge.polymarket.com/withdraw", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10_000),
  }).then(async (reply) => reply.ok ? (await reply.json())?.address?.evm : undefined).catch(() => undefined);
  if (typeof address !== "string" || address.toLowerCase() !== to || Date.now() >= deadline) throw refused;

  const value = `${units(amount, 6)} pUSD`;
  return { title: `Withdraw ${value} from Polymarket`, lines: [
    ["You withdraw", value], ["Receive in", `Your wallet · ${symbol} on ${NETWORKS[chainId][0]}`, recipient],
    ["Through", "Polymarket’s bridge · Address verified", to],
  ] };
}

/** The lines of a message for Hyperliquid or Polymarket, which the wallet at `expectedAddress` is asked to sign. */
export async function messageReview(check: WebAssembly.Instance, request: TypedRequest): Promise<Review> {
  const { typedData, expectedAddress } = request;
  const read = readMessage(check, typedData);
  if (!read || request.polymarketWithdrawal !== undefined && read.operation !== "polymarket_withdraw") throw new Error("This message is not one Softfork uses. Nothing was signed.");
  if (read.operation === "move") return { title: `Move ${read.amount} USDC`, whole: true, lines: [["You move", `${read.amount} USDC`], ["To", `Your own ${read.toPerps ? "perps" : "spot"} balance on Hyperliquid`]] };
  if (read.operation === "pay") return { title: `Send ${read.amount} ${read.token.split(":")[0]}`, lines: [["You send", `${read.amount} of Hyperliquid's token`, read.token], ["Paid to", "This address on Hyperliquid", read.to]] };
  if (read.operation === "bridge") return { title: `Send ${read.amount} USDC from Hyperliquid`, lines: [["You send", `${read.amount} USDC`], ["From", `Your ${read.fromSpot ? "spot" : "perps"} balance on Hyperliquid`], ["Paid to", "Mayan's contract, which passes it on as Softfork says", MAYAN]] };
  if (read.operation === "trading_key") return read.key
    ? { title: "Allow a trading key", lines: [["Key address", "Hyperliquid", read.key], ["Access", "Trade for up to 1 hour without another wallet prompt."]] }
    : { title: "Remove the trading key", lines: [["Trading key", "Hyperliquid"], ["Access", "Revoke trading access."]] };
  if (!/^0x[0-9a-f]{40}$/i.test(expectedAddress) || !ownsPolymarket(expectedAddress, read.account, typedData.primaryType)) throw new Error("This is for a Polymarket account that is not this wallet's. Nothing was signed.");
  const account: Line = ["Polymarket account", "Yours\nIt belongs to the wallet you sign with"];
  if (read.operation === "polymarket_open") return { title: "Set up your Polymarket account", lines: [["You allow", "Polymarket's own contracts to move the dollars and shares in this account when you trade or collect"], account] };
  const signature: Line[] = typedData.primaryType === "SafeTx" ? [["Safe signature", `Valid until this Safe uses nonce ${typedData.message.nonce}. No time limit.`]] : [];
  if (read.operation === "polymarket_withdraw") {
    const review = await withdrawalReview(request, read.account, read.to, read.amount);
    review.lines.push(...signature);
    return review;
  }
  const { question, outcome } = await polymarketMarket(read), market: Line = ["Market", question];
  if (read.operation === "polymarket_collect") {
    const lines: Line[] = [market, ["You collect", "What your shares in this market are worth now that it is settled"], account];
    if (read.operator) lines.push(["Permission for", "Polymarket’s redemption contract\nCan move all shares of this type until revoked.", read.operator]);
    return { title: "Collect from Polymarket", lines: [...lines, ...signature] };
  }
  const { buys } = read, [gives, gets] = [BigInt(read.gives), BigInt(read.gets)];
  if (!gives || !gets) throw new Error("This order gives or gets nothing. Nothing was signed.");
  const shares = `${units(buys ? gets : gives, 6)} “${outcome}” shares`, dollars = `${units(buys ? gives : gets, 6)} pUSD`;
  // In cents a share, rounded so that "highest" and "lowest" stay true.
  const price = units(buys ? (gives * 1_000_000n + gets - 1n) / gets : gets * 1_000_000n / gives, 4);
  return { title: `${buys ? "Buy" : "Sell"} “${outcome}” on Polymarket`, whole: buys, lines: [market, ["You pay", buys ? dollars : shares], ["You receive", `${buys ? shares : dollars} or more${buys ? "" : "\nBefore Polymarket's fee"}`],
    [buys ? "Highest price" : "Lowest price", `${price}¢ a share`], account] };
}

export function bitcoinReview(data: BitcoinRequest): Review {
  const { amount, change, fee } = readBitcoin(data);
  const payment = `${units(amount, 8)} BTC`;
  const lines: Line[] = [
    ["You send", payment], ["Paid to", "This address", data.recipient],
    ["Network fee", `${units(fee, 8)} BTC (${fee} sats)`],
    ["Inputs", `${data.inputIndexes.length} from your account`, data.expectedAddress],
  ];
  if (change) lines.push(["Change", `${units(change, 8)} BTC back to the same account`]);
  lines.push(["Network", "Bitcoin"]);
  return { title: `Send ${payment}`, lines };
}

/** Said of each contract an Alephium script names, and alone of one this page does not know. */
export const REFERENCED = "Referenced by the script";

// A transfer names its exact recipient and amounts. A script names code to execute.
// The app's simulation and expected payouts stay separate from what the bytes establish.
async function alephiumReview(data: AlephiumRequest): Promise<Review> {
  const { transactions, payment, fee } = await readAlephium(data);
  const lines: Line[] = [];
  if (payment) {
    for (const { id, amount } of payment.tokens) {
      const known = TOKENS.alephium[id];
      lines.push(["You send", known ? `${units(amount, known[1])} ${known[0]}` : `${units(amount, 0)} atomic units`, id]);
    }
    lines.push([payment.tokens.length ? "Included ALPH" : "You send", `${units(payment.attoAlphAmount, 18)} ALPH`],
      ["Paid to", "This address", payment.address]);
  } else {
    lines.push(["Action", "Run an Alephium script\nThe script determines what you receive."]);
    const main = transactions.at(-1)!;
    for (const id of main.contracts) lines.push(["Contract", ALEPHIUM_CONTRACTS[id] ? `${ALEPHIUM_CONTRACTS[id]}\n${REFERENCED}` : REFERENCED, id]);
    for (const { id, amount } of main.approvals) {
      const native = id === "00".repeat(32);
      const [symbol, decimals] = native ? ["ALPH", 18] as const : TOKENS.alephium[id] ?? ["atomic units", 0] as const;
      const value = amount === undefined ? `${symbol} amount set during execution` : `${units(amount, decimals)} ${symbol}`;
      lines.push(["Script approval", value, native ? undefined : id]);
    }
  }
  if (transactions.length > 1) {
    lines.push(["Wallet preparation", `${transactions.length - 1} internal funding transfer${transactions.length === 2 ? "" : "s"} inside your own account`],
      ["Wallet approvals", `${transactions.length} in order\nNothing is submitted until you sign all transactions.`]);
  }
  lines.push(["Network", "Alephium"], ["Network fee", `${units(fee, 18)} ALPH`]);
  return { title: payment ? "Send on Alephium" : "Run an Alephium script", lines, whole: Boolean(payment) };
}

export async function readReview(check: WebAssembly.Instance, { walletAction, signs }: { walletAction?: WalletAction; signs?: string }): Promise<Review | undefined> {
  if (signs !== undefined) return orderReview(readTradingKeyAction(check, signs));
  const { kind, data } = walletAction!;
  if (kind === "hyperliquid") return messageReview(check, data);
  if (kind === "bitcoin") return bitcoinReview(data);
  if (kind === "alephium") return alephiumReview(data);
  if (kind === "solana") {
    const read = await readSolanaAction(check, data);
    return solanaReview([read], solanaAddress(read.facts[5]), true);
  }
  if (kind !== "evm") return;
  const read = NETWORKS[data.chainId] && readAnyCall(check, data);
  if (!read) throw new Error(UNREAD);
  const { title, whole, lines } = callReview(callOf(read), data.chainId, data.from);
  return { title, whole, lines: [...lines, ["Network fee", feeText(data.chainId, feeOf(data))]] };
}

/** One step of a plan: whose, on which network, what it is held to, and the most its gas may cost. A step
 * that is about to be signed is `exact`. Only Solana's has several limits, one for each venue it may use. */
export type Step = {
  chain: Chain; account: string; walletId?: string; feeMost?: string | bigint; slippageBps?: number; exact?: boolean; limits?: CheckedFacts[]; message?: Review;
} & Partial<CheckedFacts>;
type Prompt = { title: string; spender?: string };
export type PlanLine = Line | { prompts: Prompt[]; place?: string };
type Shown = { index: number; step: Step; call?: CheckedCall; read?: Review; prompts: Prompt[]; label: string; place?: string };

const protocolOf = (call: CheckedCall) => "protocol" in call ? call.protocol : undefined;
const PERMISSIONS = ["kyberswap_approve", "liquidity_approve", "liquidity_leave", "liquidity_approve_position", "token_approve"];

/** The lines of a plan, drawn from what its steps are held to (`limitsOf`). A permission shows with the
 * action it is for: the person decides once and sees each wallet prompt in order. `shown`
 * has the actions in turn with what this page reads in each, for the app to add what it does not. */
export function planReview(steps: Step[]) {
  const shown: Shown[] = [];
  for (const [index, step] of [...steps.entries()].reverse()) {
    const call = step.facts && callOf(step as CheckedFacts);
    const read = step.message ?? (step.limits ? solanaReview(step.limits, step.account, step.exact) : call && callReview(call, step.chain, step.account));
    const next = shown[0];
    if (read?.asks && call && PERMISSIONS.includes(call.operation) && next?.step.chain === step.chain && next.step.account === step.account
      && next.call && (call.operation === "token_approve" ? next.call.operation === "use" && next.call.contract === call.spender
        : !PERMISSIONS.includes(next.call.operation) && next.call.operation !== "use" && protocolOf(next.call) === protocolOf(call))) {
      next.prompts.unshift({ title: read.asks, spender: "spender" in call ? call.spender : undefined });
    } else shown.unshift({ index, step, call, read, prompts: read ? [{ title: read.title }] : [], label: "" });
  }
  const chains = [...new Set(steps.map(({ chain }) => chain))];
  const accounts = new Set(steps.map(({ account }) => account)).size;
  const lines = shown.flatMap(({ step, read, prompts }, at): PlanLine[] => {
    const { chain, account } = step, network = NETWORKS[chain]?.[0];
    const label = shown.length > 1 ? `Step ${at + 1}` : "Action";
    const place = shown[at].place = chains.length > 1 ? network : undefined;
    shown[at].label = label;
    return [
      ...(shown.length > 1 && read ? [[label, read.title] satisfies Line] : []),
      ...(read ? [] : [[label, `This page could not read this step\nSoftfork says below what it does${network ? `, on ${network}` : ""}`] satisfies Line]),
      ...(accounts > 1 && account && !read?.lines.some((line) => line.includes(account)) ? [["From", "", account] satisfies Line] : []),
      // A range that follows the price until its step is prepared (Near, in the check).
      ...(read?.lines ?? []).map(([name, text, ...rest]): Line => [name, name === "Price range" && !step.exact ? `${text}\nEach end may move up to 5% with the price before this step` : text, rest[0], place]),
      ...(prompts.length > 1 ? [{ prompts, place }] : []),
    ];
  });
  if (shown.length > 1) lines.push(["Your wallet", `Asks ${steps.length} times in all`]);
  for (const chain of chains) {
    const fees = steps.filter((step) => step.chain === chain && step.feeMost !== undefined);
    if (fees.length) lines.push(["Total fees", `${feeText(chain, fees.reduce((sum, { feeMost }) => sum + BigInt(feeMost!), 0n))}${chains.length > 1 ? ` on ${NETWORKS[chain][0]}` : ""}`]);
  }
  return { lines, shown };
}
