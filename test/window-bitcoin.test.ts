import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { functionSource } from "./page-source.ts";
import { REFUSED, ROUTE, approveTestRequest, bitcoinAccount, metamaskBitcoinWindow, nativeBitcoinAddress, source, walletWindow, xverseWindow } from "./window.ts";

function approveBitcoinSend(context: ReturnType<typeof walletWindow>, changed: Record<string, unknown> = {}) {
  const { walletId, expectedAddress, publicKey, keyType } = context.request;
  const recipient = walletId === "xverse" ? nativeBitcoinAddress : bitcoinAccount.address;
  context.request = { kind: "sendBitcoin", walletId, expectedAddress, publicKey, keyType, recipient, amountSats: "1500", ...changed };
  approveTestRequest(context, "bitcoin");
  return { walletId, address: expectedAddress, publicKey, keyType, recipient };
}

test("wallet-led Bitcoin sends pass only the approved recipient and amount and deliver the wallet's ID", async () => {
  for (const { context, calls } of [xverseWindow(), metamaskBitcoinWindow()]) {
    const { recipient, ...account } = approveBitcoinSend(context);
    await runInContext("run()", context);
    assert.deepEqual(calls, [
      ...(account.walletId === "xverse" ? [{ method: "wallet_getAccount", params: null }, { method: "wallet_getNetwork", params: null }] : []),
      { method: "sendTransfer", params: { recipients: [{ address: recipient, amount: 1500 }] } },
    ]);
    assert.deepEqual(JSON.parse(JSON.stringify(context.result)), {
      ok: true, ...account, networkId: "mainnet", txId: "ab".repeat(32),
    });
  }
});

test("wallet-led Bitcoin refuses a different account, network or invalid amount before submission", async () => {
  const xverse = xverseWindow();
  xverse.state.network = "Testnet";
  const metamask = metamaskBitcoinWindow();
  metamask.wallet.accounts[0].address = "bc1q" + "q".repeat(38);
  const invalid = xverseWindow();
  for (const [fixture, changes] of [[xverse, {}], [metamask, {}], [invalid, { amountSats: "2100000000000001" }]] as const) {
    approveBitcoinSend(fixture.context, changes);
    await runInContext("runAndReport()", fixture.context);
    assert.equal(fixture.context.result.ok, false);
    assert.equal(fixture.context.result.submissionAttempted, false);
    assert.equal(fixture.calls.some((call) => (call as { method: string }).method === "sendTransfer"), false);
  }
});

test("wallet-led Bitcoin preserves a known ID when the wallet changes or delivery fails", async () => {
  const { context, calls, listeners, state } = xverseWindow();
  approveBitcoinSend(context);
  state.duringSend = () => listeners.get("accountChange")?.();
  runInContext(`setState = (state, text) => { if (state === "error") globalThis.errorText = text; };
    postResult = async (result) => { globalThis.result = result; throw new Error("lost acknowledgment"); };`, context);
  await runInContext("runAndReport()", context);
  assert.equal(context.result.txId, "ab".repeat(32));
  assert.match(context.errorText, new RegExp(context.result.txId));
  assert.equal(calls.filter(({ method }) => method === "sendTransfer").length, 1);
  assert.equal(listeners.size, 0);
});

test("a wallet-led Bitcoin error after dispatch leaves the submission outcome unknown", async () => {
  const { context, state } = xverseWindow();
  approveBitcoinSend(context);
  state.duringSend = () => { throw Object.assign(new Error("Popup closed"), { code: -32000 }); };
  await runInContext("runAndReport()", context);
  assert.equal(context.result.ok, false);
  assert.equal(context.result.submissionAttempted, true);
  assert.equal(context.result.walletRejected, undefined);
  assert.match(context.result.error, /check its activity/i);
});

test("MetaMask uses the maintained payment connection without treating its address bytes as a public key", async () => {
  const { context, wallet, calls } = metamaskBitcoinWindow();
  const result = await runInContext("bitcoinAccounts(bitcoinStandardWallet)", context);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [{ address: nativeBitcoinAddress, keyType: "p2wpkh", networkId: "mainnet" }]);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { purposes: ["payment"] });
  wallet.accounts[0].address = nativeBitcoinAddress.replace("bc1", "tb1");
  await assert.rejects(runInContext("bitcoinAccounts(bitcoinStandardWallet)", context), /mainnet Native SegWit/);
});

const MEMPOOL = "https://mempool.space/api/tx";
const BLOCKSTREAM = "https://blockstream.info/api/tx";
const SIGNED_HEX = "0200000000010100";
const BITCOIN_TXID = "ab".repeat(32);
type Service = "takes" | "refuses" | "unreachable" | "hangs";

/** A Resend with the real transport: Softfork answers `answer` with the release, and mempool.space
 * and Blockstream answer as `services` says. */
function resendWindow(answer: "release" | "refuse", services: { mempool?: Service; blockstream?: Service } = {}) {
  const context = walletWindow({});
  context.request = { kind: "postBitcoin", txid: BITCOIN_TXID, summary: "Send 0.0005 BTC on Bitcoin mainnet to bc1q…" };
  context.states = [];
  const posts: { url: string; body: string; headers?: Record<string, string> }[] = [];
  const release = { venue: "bitcoin", body: SIGNED_HEX };
  context.fetch = async (url: string, options: { body: string; headers?: Record<string, string>; signal?: AbortSignal }) => {
    posts.push({ url, body: options.body, headers: options.headers });
    if (url === "/api/wallet/result") {
      return answer === "release"
        ? { ok: true, status: 200, json: async () => ({ release }) }
        : { ok: false, status: 409, text: async () => JSON.stringify({ refused: REFUSED }) };
    }
    const service = (url === MEMPOOL ? services.mempool : url === BLOCKSTREAM ? services.blockstream : undefined) ?? "takes";
    if (service === "unreachable") throw new TypeError("Failed to fetch");
    if (service === "hangs") return new Promise((_, reject) => options.signal?.addEventListener("abort", () => reject(options.signal!.reason)));
    return service === "takes" ? { ok: true, status: 200, text: async () => BITCOIN_TXID }
      : { ok: false, status: 400, text: async () => `${url === MEMPOOL ? "mempool" : "blockstream"} says bad-txns-inputs-missingorspent` };
  };
  runInContext(functionSource(source, "postResult"), context);
  runInContext(`current.session = request; current.resultToken = "b".repeat(64); current.route = "${ROUTE}"; setState = (state, text) => { states.push([state, text]); };`, context);
  return { context, posts, run: () => runInContext("run()", context) as Promise<void> };
}

test("a Resend posts exactly the transaction Rust released, as text/plain to mempool.space, only after Rust answered", async () => {
  const { context, posts, run } = resendWindow("release");
  await run();
  assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", MEMPOOL], "Rust answers first, and is never told what mempool.space said");
  assert.deepEqual(JSON.parse(posts[0].body), { ok: true }, "it only acknowledges");
  assert.deepEqual(JSON.parse(JSON.stringify(posts[1])), { url: MEMPOOL, body: SIGNED_HEX, headers: { "Content-Type": "text/plain" } });
  assert.deepEqual([...context.states.at(-1)], ["done", "Sent to the Bitcoin network. Return to Softfork; it checks that it landed."]);
});

test("a refusal from Rust or a malformed request posts no Bitcoin transaction anywhere", async () => {
  const refused = resendWindow("refuse");
  await assert.rejects(refused.run(), (error: Error) => error.message === REFUSED);
  assert.deepEqual(refused.posts.map(({ url }) => url), ["/api/wallet/result"]);
  assert.ok(!refused.context.states.some(([state]: [string]) => state === "done"));
  const { context, posts, run } = resendWindow("release");
  context.request.txid = "AB".repeat(32);
  await assert.rejects(run(), /resend request is invalid/);
  assert.deepEqual(posts, [], "a malformed Resend acknowledges nothing");
});

test("the window falls back to Blockstream when mempool.space is unreachable, does not answer in 10 seconds or refuses, and tells only the user what they said", async () => {
  const fallback = "Return to Softfork; it checks whether the transfer landed.";
  const cases: [{ mempool?: Service; blockstream?: Service }, string[], [string, string]][] = [
    [{ mempool: "unreachable" }, [MEMPOOL, BLOCKSTREAM], ["done", "Sent to the Bitcoin network. Return to Softfork; it checks that it landed."]],
    [{ mempool: "hangs" }, [MEMPOOL, BLOCKSTREAM], ["done", "Sent to the Bitcoin network. Return to Softfork; it checks that it landed."]],
    [{ mempool: "refuses" }, [MEMPOOL, BLOCKSTREAM], ["done", "Sent to the Bitcoin network. Return to Softfork; it checks that it landed."]],
    [{ mempool: "refuses", blockstream: "refuses" }, [MEMPOOL, BLOCKSTREAM], ["error", `Blockstream answered: "blockstream says bad-txns-inputs-missingorspent". ${fallback}`]],
    [{ mempool: "refuses", blockstream: "unreachable" }, [MEMPOOL, BLOCKSTREAM], ["error", `mempool.space answered: "mempool says bad-txns-inputs-missingorspent". ${fallback}`]],
    [{ mempool: "unreachable", blockstream: "unreachable" }, [MEMPOOL, BLOCKSTREAM], ["error", `Could not reach mempool.space or Blockstream. ${fallback}`]],
  ];
  for (const [services, urls, state] of cases) {
    const { context, posts, run } = resendWindow("release", services);
    // Each post's time limit, cut to 1 ms so a service that never answers gives up at once. AbortSignal's own
    // timer would not keep Node 22 running until then.
    const limits: number[] = [];
    context.AbortSignal = { timeout: (ms: number) => {
      const limit = new AbortController();
      setTimeout(() => limit.abort(new DOMException("The post took too long.", "TimeoutError")), 1);
      limits.push(ms);
      return limit.signal;
    } };
    await run();
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", ...urls], JSON.stringify(services));
    assert.deepEqual(limits, urls.map(() => 10_000), "every post gives up after 10 seconds");
    assert.ok(posts.slice(1).every(({ body, headers }) => body === SIGNED_HEX && headers?.["Content-Type"] === "text/plain"));
    assert.deepEqual([...context.states.at(-1)], state, JSON.stringify(services));
  }
});
