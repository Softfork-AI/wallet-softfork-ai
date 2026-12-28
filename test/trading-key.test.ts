import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import { secp256k1 } from "@noble/curves/secp256k1";
import { keccak_256 } from "@noble/hashes/sha3";
import { ethers } from "ethers";

// The wallet origin's trading-key frame (src/trading-key.ts), run as the browser would run it.
import { pageSource } from "./page-source.ts";

const source = pageSource("trading-key.js", ["trading-key-crypto.js"]);
const APP = "https://app.softfork.ai";
const ROUTE = "0123456789abcdef0123456789abcdef";
const OWNER = `0x${"11".repeat(20)}`;
const ACTION = "ab".repeat(32);
// Buys 0.5 of market 5 at 121.6, resting, as Rust encodes it, and hyperliquid-python-sdk's hash of it (hyperliquid_sign.rs).
const SIGNS = "0x83a474797065a56f72646572a66f72646572739187a16105a162c3a170a53132312e36a173a3302e35a172c2a17481a56c696d697481a3746966a3477463a163d92230783132333435363738393061626364656631323334353637383930616263646566a867726f7570696e67a26e610000018bcfe5680000000000018bcfe73cc0";
const digestOf = (source: string, connectionId: string) => ethers.utils._TypedDataEncoder.hash(
  { name: "Exchange", version: "1", chainId: 1337, verifyingContract: ethers.constants.AddressZero },
  { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] }, { source, connectionId });
const HASH = "0x3b863692eda1716043f6e6d50ae2a99dde477d80731abb4d8d6eccb8dcfe5946";
const DIGEST = digestOf("a", HASH);
const EXCHANGE = "https://api.hyperliquid.xyz/exchange";
// The signed action as Rust saved it, which the frame posts without reading it.
const BODY = JSON.stringify({ action: { type: "order" }, nonce: 1, signature: { r: `0x${"01".repeat(32)}`, s: `0x${"02".repeat(32)}`, v: 27 }, expiresAfter: 2 });
const RESTING = { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 7 } }] } } };

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    get length() { return values.size; },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

/** document.cookie as a browser keeps it for the wallet host. Every record is a __Host- cookie, which
 * no other softfork.ai host can set, kept to this site; Max-Age=0 removes it. */
function cookieJar() {
  const values = new Map<string, string>();
  return {
    values,
    get cookie() { return [...values].map(([name, value]) => `${name}=${value}`).join("; "); },
    set cookie(text: string) {
      const [pair, ...attributes] = text.split("; ");
      const name = pair.slice(0, pair.indexOf("="));
      assert.ok(name.startsWith("__Host-") && ["Path=/", "Secure", "SameSite=Strict"].every((attribute) => attributes.includes(attribute))
        && !attributes.some((attribute) => attribute.startsWith("Domain")), text);
      if (attributes.includes("Max-Age=0")) values.delete(name);
      else values.set(name, pair.slice(name.length + 1));
    },
  };
}

/** A record the wallet pages keep in `cookies`, or null. */
function record(cookies: ReturnType<typeof cookieJar>, name: string) {
  const value = cookies.values.get(`__Host-${name}`);
  return value === undefined ? null : JSON.parse(decodeURIComponent(value));
}

type Sent = { url: string; method: string; headers: Record<string, string>; body?: string };
type Answers = { order?: (key: string) => unknown; submitted?: () => Response; exchange?: () => Response; route?: () => Response; timeout?: (ms: number) => AbortSignal };

/** The frame, with Softfork answering `order` with the staged action's digest and `submitted` to its
 * signature, Hyperliquid answering `exchange`, the frame's timeouts from `timeout`, and every request
 * kept. Softfork's answer is dropped, as the browser drops it, once its request's signal aborted. */
function frame({
  order = (key) => ({ owner: OWNER, signer: key, digest: DIGEST, signs: SIGNS }),
  submitted = () => Response.json({ venue: "hyperliquid", body: BODY }),
  exchange = () => Response.json(RESTING),
  route = () => Response.json(ROUTE),
  timeout = (ms) => AbortSignal.timeout(ms),
}: Answers = {}) {
  const sessionStorage = memoryStorage();
  const cookies = cookieJar();
  const parent = { replies: [] as unknown[], postMessage(reply: unknown, origin: string) { assert.equal(origin, APP); this.replies.push(reply); } };
  const sent: Sent[] = [];
  let listener: (event: unknown) => Promise<void> = async () => {};
  const context = createContext({
    secp256k1, keccak_256, TextEncoder, sessionStorage, parent, console, DOMException,
    AbortSignal: { timeout },
    document: { querySelector: () => ({ content: APP }), get cookie() { return cookies.cookie; }, set cookie(text: string) { cookies.cookie = text; } },
    addEventListener: (_: string, handler: typeof listener) => { listener = handler; },
    fetch: async (url: string, options: { method?: string; headers: Record<string, string>; body?: string; signal?: AbortSignal; credentials?: string }) => {
      if (url === `${APP}/api/wallet/route` && options.credentials === "include") return route();
      sent.push({ url, method: options.method ?? "GET", headers: { ...options.headers }, body: options.body });
      if (url === EXCHANGE) return exchange();
      const key = JSON.parse(sessionStorage.getItem(`softfork.tradingKey.${OWNER}`) ?? "{}").address;
      const answer = options.method === "POST" ? submitted() : { ok: true, status: 200, json: async () => order(key) };
      options.signal?.throwIfAborted();
      return answer;
    },
  });
  runInContext(source, context);
  let ids = 0;
  const ask = async (data: Record<string, unknown>, event: { source?: unknown; origin?: string } = {}) => {
    const id = ++ids;
    const before = parent.replies.length;
    await listener({ source: parent, origin: APP, ...event, data: { ...data, id } });
    // A plain copy: the frame's objects come from its own realm.
    return parent.replies.length > before ? JSON.parse(JSON.stringify(parent.replies.at(-1))) as Record<string, unknown> : undefined;
  };
  return { ask, sessionStorage, cookies, parent, sent };
}

const HANDLE = "cd".repeat(16);
/** What the app asks for once the person slid for the order: the review's frame on this host left its
 * approval of those bytes (wallet-approval.ts). */
function slid(cookies: ReturnType<typeof cookieJar>, approval: object = { actionId: ACTION, signs: SIGNS }) {
  cookies.values.set(`__Host-softfork.walletApproval.${HANDLE}`, encodeURIComponent(JSON.stringify(approval)));
  return { kind: "sign", owner: OWNER, actionId: ACTION, handle: HANDLE };
}

test("the frame answers only the app's page, in that page's window", async () => {
  const { ask, parent } = frame();
  assert.equal(await ask({ kind: "new-key", owner: OWNER }, { origin: "https://evil.example" }), undefined);
  assert.equal(await ask({ kind: "new-key", owner: OWNER }, { source: {} }), undefined);
  assert.equal(parent.replies.length, 0);
  assert.deepEqual(await ask({ kind: "key", owner: "not an address" }), { id: 3, error: "Select an EVM account before using a Hyperliquid trading key." });
  assert.deepEqual(await ask({ kind: "steal", owner: OWNER }), { id: 4, error: "The trading key did not understand the request." });
});

test("a new key stays in this tab's frame, with only public facts for the wallet window", async () => {
  const { ask, sessionStorage, cookies } = frame();
  const reply = await ask({ kind: "new-key", owner: OWNER });
  const address = reply!.address as string;
  assert.deepEqual(Object.keys(reply!).sort(), ["address", "id"]);
  const key = JSON.parse(sessionStorage.getItem(`softfork.tradingKey.${OWNER}`)!);
  assert.equal(key.address, address);
  assert.equal(ethers.utils.computeAddress(`0x${key.privateKey}`).toLowerCase(), address);
  assert.ok(key.expiresAt > Date.now() + 64 * 60_000);
  assert.deepEqual([...cookies.values.keys()], [`__Host-softfork.tradingKeyRoute.${address}`, `__Host-softfork.tradingKeyMade.${address}`]);
  assert.deepEqual(record(cookies, `softfork.tradingKeyRoute.${address}`), { route: ROUTE }, "bound to the account signed in here");
  const { madeAt, ...made } = record(cookies, `softfork.tradingKeyMade.${address}`);
  assert.deepEqual([made, typeof madeAt], [{ tradingKey: address, owner: OWNER }, "number"]);
  assert.deepEqual(await ask({ kind: "key", owner: OWNER }), { id: 2, address }, "the app sees the address, not the account");
  // Signing out in another tab drops the binding: this tab's key reads as missing, so it is approved again.
  cookies.values.delete(`__Host-softfork.tradingKeyRoute.${address}`);
  assert.deepEqual(await ask({ kind: "key", owner: OWNER }), { id: 3, address: null });
  sessionStorage.setItem(`softfork.tradingKey.${OWNER}`, JSON.stringify({ ...key, expiresAt: Date.now() - 1 }));
  assert.deepEqual(await ask({ kind: "key", owner: OWNER }), { id: 4, address: null }, "an expired key is dropped");
  assert.equal(sessionStorage.length, 0);
});

test("the frame signs only for its key, for the account it was made in, posts exactly what Softfork answered, and the key never leaves", async () => {
  const { ask, sessionStorage, cookies, parent, sent } = frame();
  const unbound = (await ask({ kind: "new-key", owner: OWNER }))!.address as string;
  cookies.values.delete(`__Host-softfork.tradingKeyRoute.${unbound}`);
  assert.match(String((await ask(slid(cookies)))!.error), /not approved for this account/, "no account, no signature");
  assert.equal(sent.length, 0);
  const address = (await ask({ kind: "new-key", owner: OWNER }))!.address as string;
  assert.deepEqual(await ask(slid(cookies)), { id: 4, posted: true, said: null });
  const [read, signed, posted] = sent;
  assert.deepEqual(read, { url: "/api/wallet/trading-key/order", method: "GET", headers: { Authorization: `Bearer ${ACTION}`, "X-Softfork-Route": ROUTE }, body: undefined });
  assert.deepEqual({ ...signed, body: undefined }, { ...read, method: "POST", headers: { ...read.headers, "Content-Type": "application/json" } });
  const { signature } = JSON.parse(signed.body!);
  assert.equal(ethers.utils.recoverAddress(DIGEST, signature).toLowerCase(), address);
  assert.deepEqual(posted, { url: EXCHANGE, method: "POST", headers: { "Content-Type": "application/json" }, body: BODY }, "Softfork's body as is, once it answered");
  assert.equal(sent.length, 3, "Hyperliquid's answer goes to the app, never back to Softfork");

  const privateKey = JSON.parse(sessionStorage.getItem(`softfork.tradingKey.${OWNER}`)!).privateKey;
  for (const leaving of [...sent.map((request) => JSON.stringify(request)), ...parent.replies.map((reply) => JSON.stringify(reply)), cookies.cookie]) {
    assert.ok(!leaving.toLowerCase().includes(privateKey), "the private key is in nothing that leaves the frame");
  }
});

test("the frame signs the bytes slid for, on mainnet and testnet, once, and nothing else Softfork's server hands it", async () => {
  const late = SIGNS.slice(0, -16) + (Date.now() + 3_600_000).toString(16).padStart(16, "0");
  const other = SIGNS.replace(Buffer.from("0.5").toString("hex"), Buffer.from("9.5").toString("hex"));
  const cases: [string, string, string, object, RegExp | null][] = [
    ["the order approved", "a", SIGNS, { actionId: ACTION, signs: SIGNS }, null],
    ["the order approved, on testnet", "b", SIGNS, { actionId: ACTION, signs: SIGNS }, null],
    ["a larger order", "a", other, { actionId: ACTION, signs: SIGNS }, /not the one you approved/],
    ["an order that stays good for longer", "a", late, { actionId: ACTION, signs: late }, /could still be sent much later/],
    ["an approval of another action", "a", SIGNS, { actionId: "ba".repeat(32), signs: SIGNS }, /not the one you approved/],
    ["an approval of a wallet's action", "a", SIGNS, { actionId: ACTION, walletId: "metamask", walletAction: "00" }, /not the one you approved/],
    ["a digest of something else", "a", SIGNS, { actionId: ACTION, signs: SIGNS }, /expired or is not approved/],
  ];
  for (const [change, source, signs, approval, refusal] of cases) {
    const digest = digestOf(source, change === "a digest of something else" ? ethers.constants.HashZero : ethers.utils.keccak256(signs));
    const { ask, cookies, sent } = frame({ order: (key) => ({ owner: OWNER, signer: key, digest, signs }) });
    const address = (await ask({ kind: "new-key", owner: OWNER }))!.address as string;
    const asked = slid(cookies, approval);
    const reply = await ask(asked);
    if (refusal) assert.match(String(reply!.error), refusal, change);
    else assert.equal(ethers.utils.recoverAddress(digest, JSON.parse(sent[1].body!).signature).toLowerCase(), address, change);
    assert.equal(sent.length, refusal ? 1 : 3, change);
    assert.match(String((await ask(asked))!.error), /not the one you approved/, "one slide, one signature");
  }
  const { ask, sent } = frame();
  await ask({ kind: "new-key", owner: OWNER });
  assert.match(String((await ask({ kind: "sign", owner: OWNER, actionId: ACTION }))!.error), /Reload Softfork/, "a page from before the slide moved here");
  assert.equal(sent.length, 0);
});

test("Hyperliquid's words, or that it could not be reached, go to the app; Softfork's refusal posts nothing", async () => {
  const refused = { status: "ok", response: { type: "order", data: { statuses: [{ error: "Insufficient margin to place order." }] } } };
  for (const [exchange, reply] of [
    [() => Response.json(refused), { posted: true, said: "Insufficient margin to place order." }],
    [() => Response.json({ status: "err", response: "User or API Wallet 0x0123 does not exist." }), { posted: true, said: "User or API Wallet 0x0123 does not exist." }],
    [() => new Response("Failed to deserialize the JSON body", { status: 422 }), { posted: true, said: "Failed to deserialize the JSON body" }],
    [() => { throw new TypeError("Failed to fetch"); }, { posted: false, said: "Could not reach Hyperliquid. Softfork is checking whether it arrived." }],
  ] as const) {
    const { ask, cookies, sent } = frame({ exchange });
    await ask({ kind: "new-key", owner: OWNER });
    assert.deepEqual(await ask(slid(cookies)), { id: 2, ...reply });
    assert.equal(sent.length, 3);
  }
  for (const [submitted, error] of [
    [() => Response.json("This action's reviewed value is $60.80, above the current per-action limit of $10.00. Nothing new was submitted.", { status: 400 }),
      "This action's reviewed value is $60.80, above the current per-action limit of $10.00. Nothing new was submitted."],
    [() => Response.json("This action is no longer available. Prepare it again.", { status: 410 }), "This action is no longer available. Prepare it again."],
    [() => new Response("Bad Gateway", { status: 502 }), "Softfork did not take the trading key's signature. Prepare the order again."],
  ] as const) {
    const { ask, cookies, sent } = frame({ submitted });
    await ask({ kind: "new-key", owner: OWNER });
    assert.deepEqual(await ask(slid(cookies)), { id: 2, error }, "in Softfork's own words");
    assert.deepEqual(sent.map(({ url, method }) => `${method} ${url}`), ["GET /api/wallet/trading-key/order", "POST /api/wallet/trading-key/order"], "nothing reaches Hyperliquid");
  }
});

// Testnet's own replies to the frame's order, cancel and leverage posts, recorded by a Hyperliquid
// flow run with HYPERLIQUID_RECORD=1 in which every flow passed, so testnet took each action.
const RECORDED = new URL("./fixtures/hyperliquid_testnet_replies.json", import.meta.url);
const recorded: { name: string; reply: unknown }[] | null = existsSync(RECORDED) ? JSON.parse(readFileSync(RECORDED, "utf8")) : null;
test("testnet's recorded replies to actions it took reach the app as taken", {
  skip: recorded ? false : "No testnet replies are recorded yet: run Softfork's Hyperliquid flows with HYPERLIQUID_RECORD=1 and commit the file.",
}, async () => {
  for (const { name, reply } of recorded!) {
    const { ask, cookies } = frame({ exchange: () => Response.json(reply) });
    await ask({ kind: "new-key", owner: OWNER });
    assert.deepEqual(await ask(slid(cookies)), { id: 2, posted: true, said: null }, name);
  }
});

test("Softfork's answer after the frame stopped waiting is never posted, and the app hears that Softfork was not reached", async () => {
  const late = new AbortController();
  const bounds: number[] = [];
  const { ask, cookies, sent } = frame({
    timeout: (ms) => { bounds.push(ms); return late.signal; },
    submitted: () => {
      late.abort(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
      return Response.json({ venue: "hyperliquid", body: BODY });
    },
  });
  await ask({ kind: "new-key", owner: OWNER });
  assert.equal((await ask(slid(cookies)))!.error, "The trading key could not reach Softfork. Check your connection and try again.");
  assert.deepEqual(sent.map(({ url, method }) => `${method} ${url}`), ["GET /api/wallet/trading-key/order", "POST /api/wallet/trading-key/order"], "nothing reaches Hyperliquid");
  assert.deepEqual(bounds, [8_000, 20_000], "one bound covers both requests to Softfork of a signature");
});

test("the frame refuses an action for another account, another key or an expired key", async () => {
  for (const order of [(key: string) => ({ owner: `0x${"22".repeat(20)}`, signer: key, digest: DIGEST, signs: SIGNS }), () => ({ owner: OWNER, signer: `0x${"33".repeat(20)}`, digest: DIGEST, signs: SIGNS }),
    (key: string) => ({ owner: OWNER, signer: key, digest: `0x${"5a".repeat(32)}`, signs: SIGNS })]) {
    const { ask, cookies, sent } = frame({ order });
    await ask({ kind: "new-key", owner: OWNER });
    assert.match(String((await ask(slid(cookies)))!.error), /expired or is not approved/);
    assert.equal(sent.length, 1, "nothing is signed or posted");
  }
  const { ask, sessionStorage, cookies, sent } = frame();
  await ask({ kind: "new-key", owner: OWNER });
  const key = JSON.parse(sessionStorage.getItem(`softfork.tradingKey.${OWNER}`)!);
  sessionStorage.setItem(`softfork.tradingKey.${OWNER}`, JSON.stringify({ ...key, expiresAt: Date.now() - 1 }));
  assert.match(String((await ask(slid(cookies)))!.error), /expired/);
  assert.equal(sent.length, 0);
  assert.match(String((await ask({ ...slid(cookies), actionId: "not an id" }))!.error), /did not understand/);
});

test("the browser's own errors reach the app as plain words", async () => {
  const { ask, sessionStorage, cookies } = frame({ order: () => { throw new TypeError("Failed to fetch"); } });
  await ask({ kind: "new-key", owner: OWNER });
  assert.equal((await ask(slid(cookies)))!.error, "The trading key could not reach Softfork. Check your connection and try again.");
  const unknown = frame({ route: () => Response.json("Sign in to Softfork first.", { status: 401 }) });
  assert.match(String((await unknown.ask({ kind: "new-key", owner: OWNER }))!.error), /could not reach Softfork/, "no key without an account to bind it to");
  assert.deepEqual([unknown.sessionStorage.length, unknown.cookies.values.size], [0, 0]);
  const blocked = () => { throw new DOMException("Failed to read the 'sessionStorage' property from 'Window': Access is denied for this document.", "SecurityError"); };
  Object.assign(sessionStorage, { key: blocked, getItem: blocked, setItem: blocked, removeItem: blocked });
  for (const kind of ["key", "new-key", "forget-all"]) {
    assert.equal((await ask({ kind, owner: OWNER }))!.error, "This browser cannot keep site data for Softfork's wallet pages. Allow it, then try again in Settings › Wallets.", kind);
  }
});

test("forget drops only the key it names, and forget-all drops every key, record and account binding", async () => {
  const { ask, sessionStorage, cookies } = frame();
  const address = (await ask({ kind: "new-key", owner: OWNER }))!.address as string;
  assert.deepEqual(await ask({ kind: "forget", owner: OWNER, address: `0x${"44".repeat(20)}` }), { id: 2, ok: true });
  assert.equal(sessionStorage.length, 1, "another address leaves the key");
  await ask({ kind: "forget", owner: OWNER, address });
  assert.equal(sessionStorage.length, 0);
  assert.equal(record(cookies, `softfork.tradingKeyRoute.${address}`), null);

  await ask({ kind: "new-key", owner: OWNER });
  cookies.values.set(`__Host-softfork.walletApproval.${"c".repeat(32)}`, "kept");
  assert.deepEqual(await ask({ kind: "forget-all" }), { id: 5, ok: true });
  assert.equal(sessionStorage.length, 0);
  assert.deepEqual([...cookies.values.keys()], [`__Host-softfork.walletApproval.${"c".repeat(32)}`]);
});
