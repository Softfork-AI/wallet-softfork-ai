// Polymarket: orders and account actions, signed on Polygon and posted from here.
import { fromBase64, toBase64 } from "../bytes.ts";
import { current } from "./current.ts";
import { orderWallet, switchNetwork } from "./evm.ts";
import { setState, walletNote } from "./page.ts";
import { postResult, type Release } from "./results.ts";
import { postRelease, requirePolymarketOpen, venueRefusal } from "./venues.ts";
import { isWalletConnect, walletConnectFor, walletConnectSign } from "./walletconnect.ts";
import type { TypedData } from "../types.d.ts";
import { requestWalletSigning, type MessageSigningCall, type WalletItem, walletId } from "./wallets.ts";

/** Asks the wallet for the signature of a message on Polygon. */
type Sign = (typedData: TypedData) => Promise<unknown>;
type Credentials = { address: string; apiKey: string; secret: string; passphrase: string };

const POLYMARKET = "https://clob.polymarket.com";

// A Polymarket order is signed for its exchange on Polygon, and Polymarket takes it only from someone
// signed in there, so a browser's first order asks the wallet for a sign-in message before the order.
export async function signPolymarket() {
  const order = (current.session.typedData.message.contents ?? current.session.typedData.message) as { side?: unknown };
  if (order.side === 0) await requirePolymarketOpen();
  const signer = await polygonSigner();
  const credentials = await polymarketSignIn(signer.address, signer.sign);
  const { signature, release } = await signOnPolygon(signer, "Polymarket's exchange as the contract", "Confirm the order in your wallet…");
  await postRelease(release, async (text) => {
    const placed = JSON.parse(text);
    // The wallet signs neither how long an order stands nor which one this is. All but a signature's
    // last byte, which wallets write in two ways, is as the wallet gave it.
    if (placed.orderType !== "FAK" || placed.deferExec !== false || !placed.order.signature.startsWith(signature.toLowerCase().slice(0, 130))) {
      throw new Error("Softfork handed this window another order than you signed. It was not sent.");
    }
    const body = JSON.stringify({ ...placed, owner: credentials.apiKey });
    return { body, headers: await polymarketHeaders(credentials, "POST", "/order", body) };
  });
}

// What a Polymarket account does, its owner signs for it on Polygon. Opening one gives approvals
// alone, and is refused where Polymarket takes no new orders; withdrawing and collecting are not.
export async function signPolymarketAccount(safeDigest?: string) {
  const { primaryType, message } = current.session.typedData;
  const opens = primaryType === "Batch" && (message.calls as { data: string }[]).every(({ data }) => /^0x(095ea7b3|a22cb465)/.test(data));
  if (opens) await requirePolymarketOpen();
  const signer = await polygonSigner(safeDigest);
  await postAccountAction((await signOnPolygon(signer, "your own Polymarket account as the contract", "Confirm in your wallet…")).release);
}

async function polygonSigner(safeDigest?: string): Promise<{ address: string; id: string; sign: Sign }> {
  const request = (address: string, typedData: TypedData): MessageSigningCall => safeDigest
    ? { method: "personal_sign", params: [safeDigest, address] }
    : { method: "eth_signTypedData_v4", params: [address, JSON.stringify(typedData)] };
  if (isWalletConnect(current.session.walletId)) {
    const connection = await walletConnectFor(["eip155:137"], safeDigest ? "personal_sign" : "eth_signTypedData_v4");
    const { address, walletId: id } = connection;
    return { address, id, sign: (typedData) => walletConnectSign(connection, "hyperliquid", request(address, typedData)) };
  }
  const { item, address } = await orderWallet();
  await switchToPolygon(item);
  return { address, id: walletId(item), sign: (typedData) => requestWalletSigning(item.evm, {
    chain: "hyperliquid", method: "request", args: [request(address, typedData)],
  }) };
}

async function signOnPolygon({ address, id, sign }: Awaited<ReturnType<typeof polygonSigner>>, contract: string, prompt: string) {
  walletNote.textContent = current.session.typedData.primaryType === "SafeTx"
    ? "Check the full Safe hash against your wallet before signing."
    : `What the wallet shows: Polygon as the network and ${contract}. This is a signature, not a transaction, so it costs no network fee.`;
  walletNote.hidden = false;
  setState("waiting", prompt);
  const signature = await sign(current.session.typedData);
  if (typeof signature !== "string") throw new Error("The wallet returned an unsupported signature.");
  return { signature, release: await postResult({ ok: true, address: address.toLowerCase(), signature, chainId: 137, walletId: id }) };
}

// A wallet refuses to sign for another network than the one it is on.
async function switchToPolygon({ name, evm }: WalletItem) {
  const chainId = "0x89";
  const onPolygon = async () => String(await evm.request({ method: "eth_chainId" })).toLowerCase() === chainId;
  if (await onPolygon()) return;
  setState("waiting", `Switch ${name} to Polygon…`);
  await switchNetwork(evm, chainId);
  if (!await onPolygon()) throw new Error(`Switch ${name} to Polygon, then try again. Nothing was signed.`);
}

function polymarketFetch(path: string, options: RequestInit) {
  return fetch(POLYMARKET + path, { cache: "no-store", signal: AbortSignal.timeout(10_000), ...options })
    .catch(() => { throw new Error("Could not reach Polymarket. No order was sent; try again."); });
}

// The API key Polymarket gives the holder of `address`. It places no order without the wallet's own
// signature, stays in this browser's storage for the wallet page, and is never sent to Softfork.
async function polymarketSignIn(address: string, sign: Sign): Promise<Credentials> {
  const place = `softfork.polymarket.${address.toLowerCase()}`;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(place)!); } catch (_) {}
  if (saved && (await polymarketFetch("/auth/api-keys", { headers: await polymarketHeaders(saved, "GET", "/auth/api-keys") })).ok) return saved;
  walletNote.textContent = "First sign in to Polymarket. This signature moves nothing; the order comes next, as its own prompt.";
  walletNote.hidden = false;
  setState("waiting", "Sign in to Polymarket in your wallet…");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const field = (name: string, type: string) => ({ name, type });
  const signature = await sign({
    domain: { name: "ClobAuthDomain", version: "1", chainId: 137 }, primaryType: "ClobAuth",
    types: {
      EIP712Domain: [field("name", "string"), field("version", "string"), field("chainId", "uint256")],
      ClobAuth: [field("address", "address"), field("timestamp", "string"), field("nonce", "uint256"), field("message", "string")],
    },
    message: { address, timestamp, nonce: 0, message: "This message attests that I control the given wallet" },
  });
  const headers = { POLY_ADDRESS: address, POLY_SIGNATURE: signature as string, POLY_TIMESTAMP: timestamp, POLY_NONCE: "0" };
  let refusal = "";
  // Someone who signed in before has a key already; anyone else is given their first.
  for (const [method, path] of [["GET", "/auth/derive-api-key"], ["POST", "/auth/api-key"]]) {
    const response = await polymarketFetch(path, { method, headers });
    const text = await response.text().catch(() => "");
    refusal = venueRefusal(response, text);
    if (refusal) continue;
    const { apiKey, secret, passphrase } = JSON.parse(text);
    const credentials = { address, apiKey, secret, passphrase };
    try { localStorage.setItem(place, JSON.stringify(credentials)); } catch (_) {}
    return credentials;
  }
  throw new Error(`Polymarket did not accept the sign-in: "${refusal}". No order was sent.`);
}

async function polymarketHeaders({ address, apiKey, secret, passphrase }: Credentials, method: string, path: string, body = "") {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey("raw", fromBase64(secret.replaceAll("-", "+").replaceAll("_", "/")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const proof = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(timestamp + method + path + body));
  return { POLY_ADDRESS: address, POLY_API_KEY: apiKey, POLY_PASSPHRASE: passphrase, POLY_TIMESTAMP: timestamp,
    POLY_SIGNATURE: toBase64(new Uint8Array(proof)).replaceAll("+", "-").replaceAll("/", "_") };
}

const RELAYER = "https://relayer-v2.polymarket.com";
const pause = (milliseconds: number) => new Promise((resolve) => { setTimeout(resolve, milliseconds); });

// Polymarket's relayer sends what a Polymarket account's owner signed, and pays its fee. Rust hands
// over each request with headers that fit its exact body: one, or for a new account two, whose
// second waits until the account exists. The account runs a signed batch once, however often it is sent.
async function postAccountAction(release: Release | undefined) {
  let action: { wallet: string; requests: { headers: Record<string, string>; body: string }[] } | null | undefined;
  try { action = release?.venue === "polymarket_account" ? JSON.parse(release.body) : null; } catch (_) {}
  if (!action || !Array.isArray(action.requests)) {
    setState("error", "Softfork did not hand this window the signed action. Return to Softfork to see why.");
    return;
  }
  setState("waiting", "Sending to Polymarket…");
  const ask = (path: string, options?: RequestInit) => fetch(RELAYER + path, { cache: "no-store", signal: AbortSignal.timeout(10_000), ...options });
  const exists = () => ask(`/deployed?address=${action.wallet}&type=WALLET`).then((response) => response.json()).then((reply) => reply?.deployed === true).catch(() => false);
  let refusal = "", answered = true;
  try {
    for (const [index, { headers, body }] of action.requests.entries()) {
      for (let tries = 1; ; tries += 1) {
        const response = await ask("/submit", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body });
        refusal = venueRefusal(response, await response.text().catch(() => ""));
        // It takes one action for an account at a time, and may not have seen a new one yet.
        if (!refusal || tries === 5 || !/busy|in-flight|nonce/i.test(refusal)) break;
        await pause(3_000);
      }
      if (index < action.requests.length - 1) {
        setState("waiting", "Polymarket is making your account…");
        for (let tries = 1; !await exists(); tries += 1) {
          if (refusal || tries === 30) throw new Error();
          await pause(2_000);
        }
      }
    }
  } catch (_) { answered = false; }
  if (answered && !refusal) setState("done", "Sent to Polymarket. Return to Softfork; it checks that it landed.");
  else setState("error", `${refusal ? `Polymarket answered: "${refusal}".` : "Polymarket did not answer in time."} Return to Softfork; it checks whether the action landed.`);
}
