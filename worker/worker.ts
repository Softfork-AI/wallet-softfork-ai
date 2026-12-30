import { visitorNetwork } from "./visitor.ts";

const APP = "https://app.softfork.ai";
const WALLET = "https://wallet.softfork.ai";
const api = new Map([
  ["/api/wallet/session", ["GET"]],
  ["/api/wallet/result", ["POST"]],
  ["/api/wallet/trading-key/order", ["GET", "POST"]],
]);
const scripts = (...names: string[]) => "script-src " + names.map((name) => `${WALLET}/${name}`).join(" ");
const closed = "default-src 'none'; base-uri 'none'; form-action 'none'; ";
const policies = new Map([
  ["/", closed + `${scripts("window/", "bytes.js", "records.js", "ledger.js", "trading-key-crypto.js", "wallet-check.js", "wallet-review.js", "alephium.js", "bitcoin.js", "wallet-tokens.js", "walletconnect.js")} 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self' wss://relay.walletconnect.org https://api.hyperliquid.xyz https://explorer-api.mayan.finance https://mempool.space/api/tx https://blockstream.info/api/tx https://node.mainnet.alephium.org/transactions/submit https://api.mainnet-beta.solana.com https://solana-rpc.publicnode.com https://clob.polymarket.com https://polymarket.com/api/geoblock https://relayer-v2.polymarket.com https://gamma-api.polymarket.com https://bridge.polymarket.com/withdraw; frame-src ${APP}; frame-ancestors 'none'`],
  ["/wallet-approval", closed + `${scripts("wallet-approval.js", "bytes.js", "records.js", "wallet-check.js", "trading-key-crypto.js", "wallet-review.js", "alephium.js", "bitcoin.js", "wallet-tokens.js")} 'wasm-unsafe-eval'; style-src 'self'; img-src ${APP} data:; connect-src 'self' https://gamma-api.polymarket.com https://bridge.polymarket.com/withdraw; frame-ancestors ${APP} ${WALLET}; require-trusted-types-for 'script'`],
  ["/trading-key", closed + `${scripts("trading-key.js", "bytes.js", "records.js", "trading-key-crypto.js")}; connect-src 'self' ${APP}/api/wallet/route https://api.hyperliquid.xyz; frame-ancestors ${APP}; require-trusted-types-for 'script'`],
]);

type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  WALLET_API_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
};

// The independently published assets own this origin's executable content.
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.origin !== WALLET && url.origin !== WALLET.replace("https:", "http:")) return new Response("Not found", { status: 404 });
    // A plain-http page can be swapped on the way. The origin's certificate challenge stays on http.
    if (url.protocol === "http:" && !url.pathname.startsWith("/.well-known/")) {
      url.protocol = "https:";
      return Response.redirect(url.href, 301);
    }
    const methods = api.get(url.pathname);
    const headers = {
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=()",
      // Keeps the browser on https for a year from its first visit, as the app's page does.
      "Strict-Transport-Security": "max-age=31536000",
    };
    // Approvals and Softfork Desktop's key wait in this host's cookies, which are for its own pages.
    const asked = new Request(request, { redirect: "manual" });
    asked.headers.delete("Cookie");
    // cert-manager serves HTTP-01 challenges from the ingress.
    if ((request.method === "GET" || request.method === "HEAD")
      && /^\/\.well-known\/acme-challenge\/[A-Za-z0-9_-]+$/.test(url.pathname)) {
      const response = await fetch(asked);
      if (response.status !== 200) {
        await response.body?.cancel();
        return new Response("Not found", { status: 404, headers });
      }
      return new Response(response.body, { headers: {
        ...headers, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": closed,
      } });
    }
    if (methods?.includes(request.method)) {
      // The ingress sees Cloudflare's addresses, not visitors', so each visitor is limited here. A
      // missing binding refuses every request.
      const rate = await env.WALLET_API_LIMITER?.limit({ key: visitorNetwork(request.headers.get("CF-Connecting-IP") ?? "") });
      if (!rate?.success) {
        return new Response("Too many requests. Wait a minute and try again.", { status: 429, headers: {
          ...headers, "Retry-After": "60", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": closed,
        } });
      }
      const response = await fetch(asked);
      const contentType = response.headers.get("content-type") ?? "";
      const allowedType = /^(application\/json|text\/plain)(?:;|$)/i.test(contentType);
      if (response.status >= 300 && response.status < 400 || response.status !== 204 && !allowedType) {
        await response.body?.cancel();
        return new Response("Invalid wallet API response.", { status: 502, headers });
      }
      return new Response(response.body, { status: response.status, headers: {
        ...headers, "Content-Type": contentType, "Cache-Control": "no-store", "Content-Security-Policy": closed,
      } });
    }
    // Every file has a plain name. One written with escapes could reach a page past its policy.
    if (url.pathname.startsWith("/api/") || /%|\.html$/.test(url.pathname) || request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Not found", { status: 404, headers });
    }
    // An approval given in Softfork Desktop comes in this link, which that app opens in the browser. A
    // browser says "none" only of an address that no website sent it to.
    if (url.pathname === "/desktop") {
      if (request.headers.get("Sec-Fetch-Site") !== "none") {
        return new Response("Start this request again in Softfork Desktop.", { status: 403, headers: {
          ...headers, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": closed,
        } });
      }
      url.pathname = "/";
    }
    const policy = policies.get(url.pathname);
    if (policy) url.pathname = url.pathname === "/" ? "/index.html" : url.pathname + ".html";
    const response = await env.ASSETS.fetch(new Request(url, request));
    const result = new Response(response.body, response);
    for (const [key, value] of Object.entries(headers)) result.headers.set(key, value);
    result.headers.set("Cache-Control", "no-cache");
    result.headers.set("Content-Security-Policy", policy ?? closed + "frame-ancestors 'none'");
    if (policy) {
      result.headers.set("Cross-Origin-Opener-Policy", "same-origin");
      result.headers.set("Origin-Agent-Cluster", "?1");
    }
    return result;
  },
};
