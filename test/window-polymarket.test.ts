import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { runInContext } from "node:vm";
import { ethers } from "ethers";
import { functionSource } from "./page-source.ts";
import { OWNER, POLYMARKET_ALLOWS, POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS, POLYMARKET_MARKET, POLYMARKET_PAYS, ROUTE, approveTestRequest, memoryStorage, polymarketCalls, polymarketOrder, source,
  polymarketSafe, walletConnectWindow, walletWindow, wcEvm, wcSession } from "./window.ts";

// The review's own look at the market, apart from what the window asks.
mock.method(globalThis, "fetch", async (url: string) => url === "https://bridge.polymarket.com/withdraw"
  ? Response.json({ address: { evm: `0x${"33".repeat(20)}` } }) : Response.json([POLYMARKET_MARKET]));

const CLOB = "https://clob.polymarket.com";
const GEOBLOCK = "https://polymarket.com/api/geoblock";
const POLYMARKET_KEY = { apiKey: "key-1", secret: "c2VjcmV0LWZvci10ZXN0cw==", passphrase: "phrase" };
type Venue = { blocked?: boolean | null; known?: boolean; order?: string; placed?: object };
const SIGNATURE = `0x${"33".repeat(64)}1b`;
// What Softfork hands back: the order with its signature, which a Polymarket account makes longer.
const PLACED = { deferExec: false, order: { salt: 7, signature: `${SIGNATURE}abcd` }, orderType: "FAK" };

/** A wallet window asked to sign a Polymarket order, whose wallet starts on `chain` and learns Polygon only when it is added. */
async function polymarketWindow(path: "extension" | "walletconnect", { blocked = false, known = false, order = '{"success":true,"status":"matched"}', placed = PLACED }: Venue = {},
  { side = 0, chain = "0x1", stays = false, storage = memoryStorage(), action = undefined as object | undefined } = {}) {
  const signature = SIGNATURE;
  const walletConnect = path === "walletconnect" ? walletConnectWindow([wcSession("right", [`eip155:137:${wcEvm}`])], {
    replies: { eth_signTypedData_v4: signature, personal_sign: signature },
    approve: () => {
      const session = wcSession("safe", [`eip155:137:${wcEvm}`]);
      session.namespaces.eip155.methods = ["personal_sign"];
      return session;
    },
  }) : null;
  const context = walletConnect?.context ?? walletWindow({}, "", storage);
  const address = path === "walletconnect" ? wcEvm.toLowerCase() : OWNER;
  const typedData = action ?? polymarketOrder({ side });
  context.request = { kind: "signTyped", walletId: walletConnect ? await walletConnect.phantomId() : "metamask", expectedAddress: address, typedData, summary: "Buy Yes", domainSeparator: "0x1", messageHash: "0x2" };
  const asked: string[] = [];
  const personal: string[][] = [];
  let added = false;
  context.wallets = [{ id: "metamask", name: "MetaMask", evm: { request: async ({ method, params }: { method: string; params: any[] }) => {
    asked.push(method === "eth_signTypedData_v4" ? JSON.parse(params[1]).primaryType : method);
    if (method === "personal_sign") personal.push([...params]);
    if (method === "eth_requestAccounts") return [OWNER];
    if (method === "eth_chainId") return chain;
    if (method === "wallet_addEthereumChain") { added = true; if (!stays) chain = params[0].chainId; }
    if (method === "wallet_switchEthereumChain") { if (!added && chain === "0x1") throw Object.assign(new Error("Unrecognized chain"), { code: 4902 }); chain = params[0].chainId; }
    return signature;
  } } }];
  context.states = [];
  Object.assign(context, { crypto: globalThis.crypto, TextEncoder });
  const calls: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
  const reply = (ok: boolean, text: string) => ({ ok, status: ok ? 200 : 400, text: async () => text, json: async () => JSON.parse(text) });
  context.fetch = async (url: string, options: { method?: string; headers?: Record<string, string>; body?: string }) => {
    calls.push({ url, method: options.method ?? "GET", headers: { ...options.headers }, body: options.body });
    if (url === GEOBLOCK) { if (blocked === null) throw new TypeError("Failed to fetch"); return reply(true, JSON.stringify({ blocked })); }
    if (url === "/api/wallet/result") return reply(true, JSON.stringify({ release: { venue: "polymarket", body: JSON.stringify(placed) } }));
    if (url === `${CLOB}/auth/derive-api-key`) return known ? reply(true, JSON.stringify(POLYMARKET_KEY)) : reply(false, '{"error":"Could not derive api key!"}');
    return reply(true, url === `${CLOB}/auth/api-key` ? JSON.stringify(POLYMARKET_KEY) : url === `${CLOB}/order` ? order : "{}");
  };
  runInContext(functionSource(source, "postResult"), context);
  runInContext(`current.session = request; current.resultToken = "b".repeat(64); current.route = "${ROUTE}"; discoverWallets = async () => wallets; walletId = (item) => item.id;
    setState = (state, text) => { states.push([state, text]); };`, context);
  approveTestRequest(context, "hyperliquid");
  return { context, calls, asked, personal, phone: walletConnect?.calls, storage, sign: () => runInContext("run()", context) as Promise<void> };
}

test("a Polymarket order is signed on Polygon after one sign-in, and posted as released with that key's proof", async () => {
  const first = await polymarketWindow("extension");
  await first.sign();
  assert.deepEqual(first.asked.filter((method) => method !== "eth_chainId"),
    ["eth_requestAccounts", "wallet_switchEthereumChain", "wallet_addEthereumChain", "ClobAuth", "TypedDataSign"]);
  assert.deepEqual(first.calls.map(({ method, url }) => `${method} ${url}`),
    [`GET ${GEOBLOCK}`, `GET ${CLOB}/auth/derive-api-key`, `POST ${CLOB}/auth/api-key`, "POST /api/wallet/result", `POST ${CLOB}/order`]);
  const told = JSON.parse(first.calls[3].body!);
  assert.deepEqual([told.ok, told.address, told.chainId], [true, OWNER, 137]);
  assert.ok(!first.calls[3].body!.includes(POLYMARKET_KEY.secret) && !first.calls[3].body!.includes(POLYMARKET_KEY.apiKey), "Softfork never sees the Polymarket key");
  const { body, headers } = first.calls[4];
  assert.deepEqual(JSON.parse(body!), { ...PLACED, owner: POLYMARKET_KEY.apiKey });
  const proof = createHmac("sha256", Buffer.from(POLYMARKET_KEY.secret, "base64")).update(`${headers.POLY_TIMESTAMP}POST/order${body}`).digest("base64").replace(/\+/g, "-").replace(/\//g, "_");
  assert.deepEqual([headers.POLY_ADDRESS, headers.POLY_API_KEY, headers.POLY_PASSPHRASE, headers.POLY_SIGNATURE], [OWNER, POLYMARKET_KEY.apiKey, POLYMARKET_KEY.passphrase, proof]);
  assert.deepEqual([...first.context.states.at(-1)], ["done", "Sent to Polymarket. Return to Softfork; it checks that it landed."]);

  const second = await polymarketWindow("extension", {}, { chain: "0x89", storage: first.storage });
  await second.sign();
  assert.deepEqual(second.asked.filter((method) => method !== "eth_chainId"), ["eth_requestAccounts", "TypedDataSign"], "the saved key spares the second sign-in");

  const phone = await polymarketWindow("walletconnect", { known: true });
  await phone.sign();
  assert.deepEqual(phone.calls.map(({ url }) => url), [GEOBLOCK, `${CLOB}/auth/derive-api-key`, "/api/wallet/result", `${CLOB}/order`], "someone with a key gets that one");
});

test("only the order just signed is posted, and never one that stays open", async () => {
  for (const placed of [{ ...PLACED, orderType: "GTC" }, { ...PLACED, deferExec: true }, { ...PLACED, order: { ...PLACED.order, signature: `0x${"44".repeat(65)}` } }]) {
    const { calls, sign } = await polymarketWindow("extension", { known: true, placed });
    await assert.rejects(sign(), /another order than you signed/);
    assert.ok(!calls.some(({ url }) => url === `${CLOB}/order`));
  }
});

test("Polymarket's block stops a buy before the wallet is asked, and nothing is sent from another network", async () => {
  for (const [blocked, words] of [[true, /does not take new orders from where you are/], [null, /Could not check whether Polymarket takes orders/]] as const) {
    const { sign, asked, calls } = await polymarketWindow("extension", { blocked });
    await assert.rejects(sign(), words);
    assert.deepEqual([asked, calls.map(({ url }) => url)], [[], [GEOBLOCK]]);
  }
  // Money for the account is held to the same answer, before its wallet is asked.
  const fund = await polymarketWindow("extension", { blocked: true });
  fund.context.request = { kind: "submitEvmTransaction", walletId: "metamask", expectedAddress: OWNER, summary: "Send 5 USDC", fundsPolymarket: true,
    transaction: { from: OWNER, to: `0x${"a0".repeat(20)}`, data: "0x", value: "0x0", chainId: 1, gasLimit: "0x5208", gasPrice: "0x1" } };
  runInContext("current.session = request;", fund.context);
  await assert.rejects(runInContext("submitEvmTransaction()", fund.context) as Promise<void>, /does not take new orders from where you are/);
  assert.deepEqual([fund.asked, fund.calls.map(({ url }) => url)], [[], [GEOBLOCK]]);
  const sell = await polymarketWindow("extension", { blocked: true }, { side: 1 });
  await sell.sign();
  assert.ok(!sell.calls.some(({ url }) => url === GEOBLOCK), "leaving a position is Polymarket's own decision");
  const stuck = await polymarketWindow("extension", {}, { stays: true });
  await assert.rejects(stuck.sign(), /Switch MetaMask to Polygon, then try again/);
  assert.deepEqual(stuck.calls.map(({ url }) => url), [GEOBLOCK]);
  const refused = await polymarketWindow("extension", { order: '{"success":false,"errorMsg":"not enough balance / allowance"}' });
  await refused.sign();
  assert.deepEqual([...refused.context.states.at(-1)], ["error", 'Polymarket answered: "not enough balance / allowance". Return to Softfork; it checks whether the order landed.']);
});

const RELAYER = "https://relayer-v2.polymarket.com";

/** A wallet window asked to sign what a Polymarket account does, whose relayer answers `submits` in turn. */
async function accountWindow(calls: Parameters<typeof polymarketCalls>[0], requests: number, { blocked = false, submits = [] as string[], deployed = [true] as (boolean | string)[],
  safe = false, path = "extension" as "extension" | "walletconnect" } = {}) {
  const action = safe ? polymarketSafe(calls) : polymarketCalls(calls, { deadline: String(Math.floor(Date.now() / 1000) + 300) });
  const wallet = action.domain.verifyingContract;
  const made = await polymarketWindow(path, { blocked }, { chain: "0x89", action });
  const { context } = made;
  if (calls.includes(POLYMARKET_PAYS)) {
    const route = { chainId: 8453, token: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913" };
    context.request.walletAction.data.polymarketWithdrawal = route;
    context.approval.walletAction.data.polymarketWithdrawal = { ...route };
  }
  const polymarket = context.fetch;
  const body = JSON.stringify({ wallet, requests: Array.from({ length: requests }, (_, index) => ({ headers: { POLY_BUILDER_SIGNATURE: `proof-${index}` }, body: `{"request":${index}}` })) });
  const sent: { url: string; proof?: string; body?: string }[] = [];
  context.setTimeout = (run: () => void) => { run(); return 0; };
  context.fetch = async (url: string, options: any = {}) => {
    const reply = (ok: boolean, text: string) => ({ ok, status: ok ? 200 : 400, text: async () => text, json: async () => JSON.parse(text) });
    if (url === "/api/wallet/result") return reply(true, JSON.stringify({ release: { venue: "polymarket_account", body } }));
    if (!url.startsWith(RELAYER)) return polymarket(url, options);
    sent.push({ url: url.slice(RELAYER.length), proof: options.headers?.POLY_BUILDER_SIGNATURE, body: options.body });
    if (url.startsWith(`${RELAYER}/deployed`)) {
      const made = deployed.length > 1 ? deployed.shift() : deployed[0];
      return reply(true, typeof made === "string" ? made : JSON.stringify({ deployed: made }));
    }
    const refusal = submits.shift();
    return refusal ? reply(false, JSON.stringify({ error: refusal })) : reply(true, '{"transactionID":"t","state":"STATE_NEW"}');
  };
  return { ...made, wallet, sent };
}

test("what a Polymarket account does is signed on Polygon and posted as released, a new account before its calls", async () => {
  const opened = await accountWindow([POLYMARKET_ALLOWS], 2, { deployed: ["<html>502</html>", false, true], submits: ["", "wallet busy: has an active action", ""] });
  await opened.sign();
  assert.deepEqual(opened.asked.filter((method) => method !== "eth_chainId"), ["eth_requestAccounts", "Batch"], "no sign-in to Polymarket");
  assert.deepEqual(opened.calls.map(({ url }) => url), [GEOBLOCK]);
  const deployed = { url: `/deployed?address=${opened.wallet}&type=WALLET`, proof: undefined, body: undefined };
  const [create, batch] = [0, 1].map((index) => ({ url: "/submit", proof: `proof-${index}`, body: `{"request":${index}}` }));
  assert.deepEqual(opened.sent, [create, deployed, deployed, deployed, batch, batch], "an answer it cannot read is asked for again");
  assert.deepEqual([...opened.context.states.at(-1)], ["done", "Sent to Polymarket. Return to Softfork; it checks that it landed."]);

  for (const calls of [[POLYMARKET_PAYS], [POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS]]) {
    const out = await accountWindow(calls, 1, { blocked: true });
    await out.sign();
    assert.deepEqual([out.calls, out.sent.length], [[], 1], "taking money out is not held to Polymarket's block");
  }
});

test("withdrawal links use the checked networks and copy preserves full addresses and Safe hashes", async () => {
  for (const safe of [false, true]) {
    const { context, sign, personal } = await accountWindow([POLYMARKET_PAYS], 1, { safe });
    const copies: string[] = [];
    context.navigator = { clipboard: { writeText: async (text: string) => copies.push(text) } };
    await sign();
    const rows = runInContext("summary.children[0].children", context);
    const links: string[] = [];
    async function check(node: any) {
      if (node.href) {
        assert.equal(node.target, "_blank");
        assert.equal(node.rel, "noopener noreferrer");
        links.push(node.href);
      }
      if (node.className === "copy-address") await node.onclick();
      for (const child of node.children ?? []) await check(child);
    }
    for (const row of rows) await check(row);
    const bridge = `0x${"33".repeat(20)}`;
    assert.deepEqual(links, [
      "https://polygonscan.com", "https://basescan.org/token/0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
      "https://basescan.org", `https://basescan.org/address/${OWNER}`,
      "https://polymarket.com/portfolio", `https://polygonscan.com/address/${bridge}`,
    ]);
    assert.deepEqual(copies, safe ? [OWNER, bridge, personal[0][0]] : [OWNER, bridge]);
    if (safe) assert.equal(rows.at(-1).children[1].children[0].textContent, personal[0][0]);
  }
});

test("legacy Safe exits sign only the checked Polygon digest and submit once without a deploy or order sign-in", async () => {
  for (const calls of [[POLYMARKET_PAYS], [POLYMARKET_COLLECTS], [POLYMARKET_ALLOWS_SHARES, POLYMARKET_COLLECTS]]) {
    const { domain, types, message } = polymarketSafe(calls);
    const digest = ethers.utils._TypedDataEncoder.hash(domain, { SafeTx: types.SafeTx }, message);
    for (const path of ["extension", "walletconnect"] as const) {
      const out = await accountWindow(calls, 1, { blocked: true, safe: true, path });
      await out.sign();
      if (out.phone) {
        assert.deepEqual(out.phone.connect, [{ optionalNamespaces: { eip155: { chains: ["eip155:137"], methods: ["personal_sign"], events: [] } } }]);
        assert.deepEqual(out.phone.request, [{ topic: "safe", chainId: "eip155:137", expiry: 300, request: { method: "personal_sign", params: [digest, wcEvm] } }]);
      } else {
        assert.deepEqual(out.asked.filter((method) => method !== "eth_chainId"), ["eth_requestAccounts", "personal_sign"]);
        assert.deepEqual(out.personal, [[digest, OWNER]]);
      }
      assert.deepEqual(out.calls, []);
      assert.deepEqual(out.sent, [{ url: "/submit", proof: "proof-0", body: '{"request":0}' }]);
      assert.equal(out.context.states.at(-1)[0], "done");
    }
  }
  const wrong = await accountWindow([POLYMARKET_PAYS], 1, { safe: true });
  wrong.context.request.walletAction.data.typedData.message.nonce = "5";
  await assert.rejects(wrong.sign(), /differs from your Softfork approval/);
  assert.deepEqual([wrong.asked, wrong.sent], [[], []]);
  const permission = await accountWindow([POLYMARKET_ALLOWS], 1, { safe: true });
  await assert.rejects(permission.sign(), /not one Softfork uses/);
  assert.deepEqual([permission.asked, permission.sent], [[], []]);
});

test("an account is not opened where Polymarket is blocked, and a refusal is shown and not sent again", async () => {
  const blocked = await accountWindow([POLYMARKET_ALLOWS], 2, { blocked: true });
  await assert.rejects(blocked.sign(), /does not take new orders from where you are/);
  assert.deepEqual([blocked.asked, blocked.sent], [[], []]);
  for (const [requests, submits] of [[1, ["invalid signature"]], [2, ["invalid signature"]]] as const) {
    const refused = await accountWindow([POLYMARKET_PAYS], requests, { submits: [...submits], deployed: [false] });
    await refused.sign();
    assert.equal(refused.sent.filter(({ url }) => url === "/submit").length, 1, "nothing follows an account that was not made");
    assert.deepEqual([...refused.context.states.at(-1)], ["error", 'Polymarket answered: "invalid signature". Return to Softfork; it checks whether the action landed.']);
  }
});

test("a withdrawal cannot change its approved destination or take a route from the signing session", async () => {
  for (const change of ["chain", "token", "session", "missing"]) {
    const { context, sign, asked, sent } = await accountWindow([POLYMARKET_PAYS], 1);
    const data = context.request.walletAction.data;
    if (change === "chain") data.polymarketWithdrawal.chainId = 1;
    if (change === "token") data.polymarketWithdrawal.token = `0x${"44".repeat(20)}`;
    if (change === "session") context.request.polymarketWithdrawal = { chainId: 56 };
    if (change === "missing") {
      delete data.polymarketWithdrawal;
      delete context.approval.walletAction.data.polymarketWithdrawal;
    }
    await assert.rejects(sign(), /differs from your Softfork approval|Could not verify the withdrawal address/);
    assert.deepEqual([asked, sent], [[], []], change);
  }
});
