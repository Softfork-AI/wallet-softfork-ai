// Posts what a wallet signed to the venue it is for, at fixed addresses, once Softfork has saved it.
import { setState } from "./page.ts";
import type { Release } from "./results.ts";

// Polymarket names the places it takes no new orders from, and Softfork asks before the wallet does.
// Selling out of a position is left to Polymarket's own answer.
export async function requirePolymarketOpen() {
  const answer = await fetch("https://polymarket.com/api/geoblock", { cache: "no-store", signal: AbortSignal.timeout(10_000) })
    .then((response) => response.json()).catch(() => null);
  if (typeof answer?.blocked !== "boolean") throw new Error("Could not check whether Polymarket takes orders from where you are. Nothing was signed; try again.");
  if (answer.blocked) throw new Error("Polymarket does not take new orders from where you are. Nothing was signed.");
}

// Each venue's fixed addresses, tried in order: Bitcoin goes to mempool.space, and to Blockstream
// when mempool.space cannot be reached or does not take it. A text/plain post needs no preflight.
// Solana goes to its public RPC, and to PublicNode's when that one refuses (Solana blocks websites
// from it) or cannot be reached. Both take the signed transaction inside a sendTransaction call,
// whose preflight simulates it first, so one that would fail is refused before it reaches the network.
type Venue = { name: string; what: string; type: string; services: { name: string; url: string }[]; wrap?: (signed: string) => string };
const VENUES: Record<string, Venue> = {
  hyperliquid: { name: "Hyperliquid", what: "action", type: "application/json", services: [{ name: "Hyperliquid", url: "https://api.hyperliquid.xyz/exchange" }] },
  mayan: { name: "Mayan", what: "action", type: "application/json", services: [{ name: "Mayan", url: "https://explorer-api.mayan.finance/v3/submit/hc-withdraw" }] },
  polymarket: { name: "Polymarket", what: "order", type: "application/json", services: [{ name: "Polymarket", url: "https://clob.polymarket.com/order" }] },
  bitcoin: { name: "the Bitcoin network", what: "transfer", type: "text/plain", services: [
    { name: "mempool.space", url: "https://mempool.space/api/tx" }, { name: "Blockstream", url: "https://blockstream.info/api/tx" }] },
  solana: { name: "Solana", what: "transaction", type: "application/json", services: [
    { name: "Solana", url: "https://api.mainnet-beta.solana.com" }, { name: "PublicNode", url: "https://solana-rpc.publicnode.com" }],
    wrap: (signed) => JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [signed, { encoding: "base64", preflightCommitment: "confirmed" }] }) },
};

// Rust answers a signature with the signed action or transaction once it has checked and saved it,
// and this window posts it as is (a Solana transaction inside its call) to the venue's fixed
// addresses. The answer is shown here only: Softfork learns whether it landed from its own reads.
// `complete` adds what a venue asks of the sender and Softfork never sees (polymarket.ts).
export async function postRelease(release: Release | undefined, complete?: (body: string) => Promise<{ body: string; headers: Record<string, string> }>) {
  const venue = Object.hasOwn(VENUES, String(release?.venue)) && typeof release!.body === "string" ? VENUES[release!.venue] : null;
  if (!release || !venue) {
    setState("error", "Softfork did not hand this window the signed action. Return to Softfork to see why.");
    return;
  }
  setState("waiting", `Sending to ${venue.name}…`);
  const wrapped = venue.wrap ? venue.wrap(release.body) : release.body;
  const { body, headers } = complete ? await complete(wrapped) : { body: wrapped, headers: undefined };
  let refusal = "";
  for (const service of venue.services) {
    let response;
    try {
      // A service that has not answered in 10 s counts as unreachable, so the next one is tried.
      response = await fetch(service.url, { method: "POST", cache: "no-store", headers: { "Content-Type": venue.type, ...headers }, body, signal: AbortSignal.timeout(10_000) });
    } catch (_) { continue; }
    const words = venueRefusal(response, await response.text().catch(() => ""));
    if (!words) {
      setState("done", `Sent to ${venue.name}. Return to Softfork; it checks that it landed.`);
      return;
    }
    refusal = `${service.name} answered: "${words}".`;
  }
  const unreached = `Could not reach ${venue.services.map((service) => service.name).join(" or ")}.`;
  setState("error", `${refusal || unreached} Return to Softfork; it checks whether the ${venue.what} landed.`);
}

// The venue's own words when it answers with an error: Hyperliquid says {"status":"err","response":…},
// Mayan's relayer an error status with a message, mempool.space and Blockstream an error status with
// plain text, Solana's RPC a JSON-RPC error with a message, and Polymarket an `error`, or an
// `errorMsg` beside "success":false. Empty when it took the action.
export function venueRefusal(response: Response, text: string) {
  let reply;
  try { reply = JSON.parse(text); } catch (_) {}
  const rpcError = reply?.jsonrpc === "2.0" ? reply.error : undefined;
  if (response.ok && reply?.status !== "err" && reply?.success !== false && !rpcError) return "";
  const words = reply?.status === "err" ? reply.response : rpcError?.message ?? reply?.message ?? reply?.msg ?? (reply?.errorMsg || reply?.error) ?? text;
  return (typeof words === "string" && words.trim() ? words : `error ${response.status}`).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
}
