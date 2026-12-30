import assert from "node:assert/strict";
import { test } from "node:test";

type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };
type WalletEnv = { WALLET_API_LIMITER?: Limiter };
const { default: walletWorker }: { default: { fetch(request: Request, env: WalletEnv): Promise<Response> } } = await import("../worker/worker.ts");
const walletOrigin = "https://wallet.softfork.ai";

test("a plain-http visit to the wallet pages is sent to https, except the certificate challenge", async (t) => {
  const forward = t.mock.method(globalThis, "fetch", async () => new Response("token"));
  for (const path of ["/", "/trading-key", "/window/main.js", "/api/wallet/session"]) {
    const response = await walletWorker.fetch(new Request(`http://wallet.softfork.ai${path}`), {});
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("Location"), `${walletOrigin}${path}`);
  }
  assert.equal(forward.mock.callCount(), 0);
  const challenge = await walletWorker.fetch(new Request("http://wallet.softfork.ai/.well-known/acme-challenge/token"), {});
  assert.equal(challenge.status, 200);
  assert.equal(forward.mock.callCount(), 1);
});

test("the Worker answers only for the wallet's own host", async () => {
  for (const url of [walletOrigin + ".example", walletOrigin + ":444", "https://app.softfork.ai"]) {
    assert.equal((await walletWorker.fetch(new Request(url), {})).status, 404);
  }
});

test("nothing the wallet host passes on to a server carries its cookies", async (t) => {
  const forward = t.mock.method(globalThis, "fetch", async (_: Request) => new Response("token", { headers: { "Content-Type": "text/plain" } }));
  for (const path of ["/.well-known/acme-challenge/token", "/api/wallet/session"]) {
    await walletWorker.fetch(new Request(`${walletOrigin}${path}`, { headers: { "CF-Connecting-IP": "203.0.113.7", Cookie: "__Host-softfork.desktopKey=private" } }), { WALLET_API_LIMITER: { limit: async () => ({ success: true }) } });
  }
  assert.deepEqual(forward.mock.calls.map(({ arguments: [asked] }) => (asked as Request).headers.get("Cookie")), [null, null]);
});

test("each visitor's wallet API requests are limited before they reach the server", async (t) => {
  const keys: string[] = [];
  const limiter: Limiter = { limit: async ({ key }) => ({ success: keys.push(key) === 1 }) };
  const forward = t.mock.method(globalThis, "fetch", async (_: Request) => Response.json({ resultToken: "token" }));
  const session = (address: string) => new Request(`${walletOrigin}/api/wallet/session`, { headers: { "CF-Connecting-IP": address, Authorization: "Bearer token" } });
  assert.equal((await walletWorker.fetch(session("2001:db8::1"), { WALLET_API_LIMITER: limiter })).status, 200);
  const refused = await walletWorker.fetch(session("2001:db8::2"), { WALLET_API_LIMITER: limiter });
  assert.equal(refused.status, 429);
  assert.equal(refused.headers.get("Retry-After"), "60");
  assert.equal(await refused.text(), "Too many requests. Wait a minute and try again.");
  assert.deepEqual(keys, ["2001:db8:0:0::/64", "2001:db8:0:0::/64"]);
  // Without the binding nothing is forwarded.
  assert.equal((await walletWorker.fetch(session("203.0.113.7"), {})).status, 429);
  assert.equal(forward.mock.callCount(), 1);
  const asked = forward.mock.calls[0].arguments[0] as Request;
  assert.equal(asked.headers.get("Authorization"), "Bearer token");
});

test("a page's file is served with a policy under every name it has, and Desktop's link only from another app", async () => {
  const asked: string[] = [];
  const env = { ASSETS: { fetch: async (request: Request) => { asked.push(new URL(request.url).pathname); return new Response("<html>"); } } } as unknown as WalletEnv;
  const get = (path: string, headers: Record<string, string> = {}) => walletWorker.fetch(new Request(`${walletOrigin}${path}`, { headers }), env);
  for (const path of ["/index.html", "/%69ndex.html", "/index%2ehtml", "/trading-key%2ehtml"]) assert.equal((await get(path)).status, 404, path);
  for (const from of [undefined, "cross-site", "same-site", "same-origin"]) {
    assert.equal((await get("/desktop", from ? { "Sec-Fetch-Site": from } : {})).status, 403, from);
  }
  assert.deepEqual(asked, []);
  const [page, desktop, file] = [await get("/"), await get("/desktop", { "Sec-Fetch-Site": "none" }), await get("/index")];
  assert.deepEqual(asked, ["/index.html", "/index.html", "/index"]);
  assert.match(page.headers.get("Content-Security-Policy")!, /frame-ancestors 'none'/);
  assert.equal(desktop.headers.get("Content-Security-Policy"), page.headers.get("Content-Security-Policy"));
  for (const response of [page, desktop, await get("/wallet-approval"), await get("/trading-key")]) {
    assert.equal(response.headers.get("Cross-Origin-Opener-Policy"), "same-origin");
  }
  assert.equal(file.headers.get("Content-Security-Policy"), "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
});
