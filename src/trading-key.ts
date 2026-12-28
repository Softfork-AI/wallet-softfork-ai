// The Hyperliquid trading key, in a hidden frame of the wallet origin that the app embeds. The app
// sends owner addresses and action ids. The private key never leaves this frame's storage, and it
// signs only the bytes the person slid for in the review frame (wallet-approval.ts), which read them
// itself and left the approval in a cookie of this host. Softfork
// checks the signature and saves the action before it hands this frame the signed action, which
// the frame posts as is to Hyperliquid. Hyperliquid's answer goes only to the app: Softfork learns
// whether the action landed from its own reads.
import { fromHex, hex } from "./bytes.ts";
import { APPROVAL, HANDLE, readRecord, takeRecord, TRADING_KEY_MADE, writeRecord } from "./records.ts";
import { keccak_256, secp256k1 } from "./trading-key-crypto.ts";

const APP_ORIGIN = document.querySelector<HTMLMetaElement>('meta[name="softfork-app"]')!.content;
type Key = { address: string; privateKey: string; expiresAt: number };
// sessionStorage, so the key lives only as long as the app's tab.
const KEY = "softfork.tradingKey.";
// The account each key is for, whose orders alone it signs, and the "made" record without which the
// wallet window approves no key, are cookies (records.ts).
const ROUTE = "softfork.tradingKeyRoute.";
const MADE_MAX_AGE = 10 * 60_000;
// Hyperliquid's approval lasts an hour; Rust checks the real expiry at staging and submission.
const KEY_LIFETIME = 65 * 60_000;
// Softfork gives an order two minutes.
const LONGEST_ORDER = 10 * 60_000;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const NO_STORAGE = "This browser cannot keep site data for Softfork's wallet pages. Allow it, then try again in Settings › Wallets.";
const NOT_READY = "The Hyperliquid trading key expired or is not approved for this account. Check Settings › Wallets and prepare the action again.";
const EXCHANGE = "https://api.hyperliquid.xyz/exchange";

// The frame's own refusals, written for the user. Anything else carries the browser's own text.
class Refusal extends Error {}

function read(storage: Storage, name: string) {
  try { return JSON.parse(storage.getItem(name)!); } catch (_) { return null; }
}

function names(storage: Storage, prefix: string) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter((name): name is string => Boolean(name?.startsWith(prefix)));
}

function addressOf(privateKey: Uint8Array) {
  return `0x${hex(keccak_256(secp256k1.getPublicKey(privateKey, false).subarray(1)).subarray(12))}`;
}

function heldKey(owner: string): Key | null {
  const key = read(sessionStorage, KEY + owner);
  if (ADDRESS.test(key?.address) && /^[0-9a-f]{64}$/.test(key.privateKey) && key.expiresAt > Date.now()) return key;
  sessionStorage.removeItem(KEY + owner);
  return null;
}

// A key counts only for the account it was made in. Signing out anywhere in this browser drops every
// binding, so a key left in another tab reads as missing and is approved again.
function boundKey(owner: string) {
  const key = heldKey(owner);
  const route = key && readRecord(ROUTE + key.address)?.route;
  return /^[0-9a-f]{32}$/.test(route) ? { ...key!, route: route as string } : null;
}

async function newKey(owner: string) {
  const asked = await fetch(`${APP_ORIGIN}/api/wallet/route`, { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(8_000) });
  if (!asked.ok) throw new Error(`Softfork answered ${asked.status}`);
  const route = await asked.json();
  const privateKey = secp256k1.utils.randomPrivateKey();
  const address = addressOf(privateKey);
  sessionStorage.setItem(KEY + owner, JSON.stringify({ address, privateKey: hex(privateKey), expiresAt: Date.now() + KEY_LIFETIME }));
  writeRecord(ROUTE + address, { route }, KEY_LIFETIME / 1000);
  if (!boundKey(owner)) throw new Refusal(NO_STORAGE);
  writeRecord(TRADING_KEY_MADE + address, { tradingKey: address, owner, madeAt: Date.now() }, MADE_MAX_AGE / 1000);
  return { address };
}

const keccak = (...parts: (string | Iterable<number>)[]) => keccak_256(Uint8Array.from(parts.flatMap((part) => typeof part === "string" ? [...new TextEncoder().encode(part)] : [...part])));
const DOMAIN = keccak(keccak("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak("Exchange"), keccak("1"),
  fromHex((1337).toString(16).padStart(64, "0")), new Uint8Array(32));

// The digest Hyperliquid checks for an action's bytes: "a" is its mainnet, "b" its testnet.
const digestOf = (source: string, bytes: Uint8Array) => `0x${hex(keccak([0x19, 0x01], DOMAIN, keccak(keccak("Agent(string source,bytes32 connectionId)"), keccak(source), keccak(bytes))))}`;

// The hash about to be signed is that of the bytes approved, whatever Softfork's server says.
function checkApproved({ signs, digest }: { signs: string; digest: string }, actionId: string, approval: { actionId: string; signs?: string } | null) {
  if (approval?.actionId !== actionId || approval.signs !== signs) throw new Refusal("This order is not the one you approved. Nothing was sent.");
  // An action ends with the time after which Hyperliquid refuses it.
  if (Number(BigInt(`0x${signs.slice(-16)}`)) > Date.now() + LONGEST_ORDER) throw new Refusal("This order could still be sent much later. Nothing was sent.");
  if (!["a", "b"].some((source) => digestOf(source, fromHex(signs.slice(2))) === digest)) throw new Refusal(NOT_READY);
}

// Signs the staged action `actionId` for `owner`'s key and, once Softfork took the signature, posts
// the signed action. It asks the account the key was made in, never the one signed in now, so
// a key approved for one account never signs another's orders.
async function sign(owner: string, actionId: string, handle: string) {
  const key = boundKey(owner);
  if (!key) throw new Refusal(NOT_READY);
  // A page loaded before the review moved to this host sends none.
  if (!HANDLE.test(handle)) throw new Refusal("Reload Softfork, then approve this order again. Nothing was sent.");
  const approval = takeRecord(APPROVAL + handle);
  const headers = { "Authorization": `Bearer ${actionId}`, "X-Softfork-Route": key.route };
  // Rust's checks take at most 2 s for Operation and one 15 s Hyperliquid read. Giving up on Softfork
  // after 20 s, and on Hyperliquid after 10 s more, answers the app within its 35 s wait, and an
  // answer from Softfork after that is never posted: the app may already have said nothing was sent.
  const signal = AbortSignal.timeout(20_000);
  const order = await fetch("/api/wallet/trading-key/order", { cache: "no-store", headers, signal });
  if (!order.ok) throw new Refusal("This order expired or was already signed. Prepare it again.");
  const { owner: staged, signer, digest, signs } = await order.json();
  if (staged !== owner || signer !== key.address) throw new Refusal(NOT_READY);
  checkApproved({ signs, digest }, actionId, approval);
  const signature = secp256k1.sign(fromHex(digest.slice(2)), fromHex(key.privateKey));
  const submitted = await fetch("/api/wallet/trading-key/order", {
    method: "POST", cache: "no-store", headers: { ...headers, "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ signature: `0x${hex(signature.toCompactRawBytes())}${(27 + signature.recovery).toString(16)}` }),
  });
  const answer = await submitted.json().catch(() => null);
  // Softfork refused and sent nothing: say why, in its words.
  if (!submitted.ok) throw new Refusal(typeof answer === "string" ? answer : "Softfork did not take the trading key's signature. Prepare the order again.");
  return post(answer.body);
}

async function post(body: string) {
  let response;
  try {
    response = await fetch(EXCHANGE, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(10_000) });
  } catch (_) {
    return { posted: false, said: "Could not reach Hyperliquid. Softfork is checking whether it arrived." };
  }
  return { posted: true, said: refusal(response, await response.text().catch(() => "")) };
}

// Hyperliquid's own words when it refused: {"status":"err","response":…}, an order or cancel
// status's {"error":…}, or a failed request. Null when it took the action.
function refusal(response: Response, text: string) {
  let reply;
  try { reply = JSON.parse(text); } catch (_) {}
  const words = reply?.status === "err" ? reply.response
    : reply?.response?.data?.statuses?.find?.((status: { error?: unknown } | null) => status?.error !== undefined)?.error ?? (response.ok ? null : text);
  if (words === null) return null;
  return (typeof words === "string" && words.trim() ? words : `error ${response.status}`).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
}

function forget(owner: string, address: string) {
  if (heldKey(owner)?.address !== address) return { ok: true };
  sessionStorage.removeItem(KEY + owner);
  writeRecord(ROUTE + address, null, 0);
  return { ok: true };
}

function forgetAll() {
  for (const name of names(sessionStorage, KEY)) sessionStorage.removeItem(name);
  for (const cookie of document.cookie.split("; ")) {
    if (cookie.startsWith(`__Host-${TRADING_KEY_MADE}`) || cookie.startsWith(`__Host-${ROUTE}`)) writeRecord(cookie.slice(7, cookie.indexOf("=")), null, 0);
  }
  return { ok: true };
}

function answer({ kind, owner, actionId, address, handle }: Record<"kind" | "owner" | "actionId" | "address" | "handle", string>) {
  if (kind === "forget-all") return forgetAll();
  if (!ADDRESS.test(owner)) throw new Refusal("Select an EVM account before using a Hyperliquid trading key.");
  if (kind === "key") return { address: boundKey(owner)?.address ?? null };
  if (kind === "new-key") return newKey(owner);
  if (kind === "sign" && /^[0-9a-f]{64}$/.test(actionId)) return sign(owner, actionId, handle);
  if (kind === "forget" && ADDRESS.test(address)) return forget(owner, address);
  throw new Refusal("The trading key did not understand the request.");
}

// Drops the keys whose hour is over.
for (const name of names(sessionStorage, KEY)) heldKey(name.slice(KEY.length));

addEventListener("message", async (event) => {
  if (event.source !== parent || event.origin !== APP_ORIGIN || !Number.isSafeInteger(event.data?.id)) return;
  let reply;
  try {
    reply = await answer(event.data);
  } catch (error) {
    reply = { error: error instanceof Refusal ? error.message
      // Blocked or full site storage; a timeout is a DOMException too.
      : error instanceof DOMException && error.name !== "TimeoutError" ? NO_STORAGE
      : "The trading key could not reach Softfork. Check your connection and try again." };
  }
  parent.postMessage({ ...reply, id: event.data.id }, APP_ORIGIN);
});
