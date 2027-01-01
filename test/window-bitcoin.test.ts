import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { bitcoinTransfer } from "./bitcoin.ts";
import { functionSource } from "./page-source.ts";
import { REFUSED, ROUTE, approveTestRequest, bitcoinAccount, metamaskBitcoinWindow, nativeBitcoinAddress, source, walletWindow, xverseWindow } from "./window.ts";

type SigningWindow = ReturnType<typeof xverseWindow> | ReturnType<typeof metamaskBitcoinWindow>;

function approveBitcoin(fixture: SigningWindow, changes: Record<string, unknown> = {}) {
  const { context, state } = fixture;
  const { walletId, publicKey, keyType } = context.request;
  const transfer = bitcoinTransfer(keyType === "p2sh-p2wpkh");
  context.request = { kind: "signBitcoin", walletId, ...transfer.data, publicKey, ...changes };
  state.signed.psbt = transfer.signedPsbt;
  approveTestRequest(context, "bitcoin");
  return transfer;
}

test("Xverse and MetaMask sign the exact reviewed inputs and only Rust's verified transaction is broadcast", async () => {
  const nativeXverse = xverseWindow();
  nativeXverse.context.request.keyType = "p2wpkh";
  nativeXverse.state.addresses = [{ ...bitcoinAccount, address: nativeBitcoinAddress, addressType: "p2wpkh" }];
  for (const fixture of [xverseWindow(), nativeXverse, metamaskBitcoinWindow()]) {
    const { context, calls } = fixture;
    const { walletId, publicKey } = context.request;
    const { data: { expectedAddress: address, keyType, psbt }, signedPsbt, signedHex } = approveBitcoin(fixture);
    const { posts, run } = bitcoinTransport("release", {}, context, { venue: "bitcoin", body: signedHex });
    await run();
    const account = [{ method: "wallet_getAccount", params: { addresses: ["payment"] } }, { method: "wallet_getNetwork", params: null }];
    assert.deepEqual(calls, walletId === "xverse" ? [
      ...account, { method: "signPsbt", params: { psbt, signInputs: { [address]: [0, 1] }, broadcast: false } }, ...account,
    ] : [{
      scope: "bip122:000000000019d6689c085ae165831e93", request: { method: "signPsbt",
        params: { psbt, account: { address }, options: { fill: false, broadcast: false } } },
    }]);
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", MEMPOOL]);
    assert.deepEqual(JSON.parse(posts[0].body), { ok: true, walletId, address, publicKey, keyType, networkId: "mainnet", signedPsbt });
    assert.equal(posts[1].body, signedHex);
    assert.equal(context.states.at(-1)[0], "done");
  }
});

test("Bitcoin refuses a changed account, network, fee or input selection before signing", async () => {
  const xverse = xverseWindow();
  xverse.state.network = "Testnet";
  const metamask = metamaskBitcoinWindow();
  metamask.wallet.accounts[0].address = "bc1q" + "q".repeat(38);
  for (const [fixture, changes] of [[xverse, {}], [metamask, {}], [xverseWindow(), { feeSats: "1" }],
    [metamaskBitcoinWindow(), { inputIndexes: [1] }], [xverseWindow(), { amountSats: "150001" }]] as const) {
    approveBitcoin(fixture, changes);
    await runInContext("runAndReport()", fixture.context);
    assert.equal(fixture.context.result.ok, false);
    assert.ok(fixture.calls.every((call) => (call as { method: string }).method?.startsWith("wallet_get")));
  }
});

test("an unavailable Bitcoin wallet shows the account once and no signing instructions or fallback payment", async () => {
  const xverse = xverseWindow(), metamask = metamaskBitcoinWindow();
  delete xverse.context.window.XverseProviders;
  const { wallet, calls } = metamask;
  Reflect.deleteProperty(wallet, "client");
  Object.assign(wallet.features, { "sats-connect:": { provider: { request: (method: string) => calls.push(method) } } });
  for (const [fixture, name] of [[xverse, "Xverse"], [metamask, "MetaMask"]] as const) {
    const { context } = fixture;
    const { data } = approveBitcoin(fixture);
    await runInContext("runAndReport()", context);
    assert.equal(context.result.ok, false);
    assert.match(context.result.error, new RegExp(`version of ${name}`));
    assert.equal(runInContext("title.textContent", context), `${name} unavailable`);
    assert.equal(runInContext("walletNote.hidden", context), true);
    const details = JSON.stringify(runInContext("summary.children", context));
    const links = (row: number) => runInContext(`summary.children[0].children[${row}].children[1].children`, context);
    assert.deepEqual([links(0)[0].children[0].src, links(0)[0].children[1], links(0)[0].href], ["/bitcoin.svg", "0.0015 BTC", "https://mempool.space"]);
    const [payee, payeePage] = links(1)[1].children, [sender, short, senderPage] = links(3)[1].children;
    assert.deepEqual([payee.textContent, payee.className, payeePage.href], [data.recipient, "expanded", `https://mempool.space/address/${data.recipient}`], "who is paid stays in full");
    assert.deepEqual([sender.textContent, short.textContent, senderPage.href], [data.expectedAddress, `${data.expectedAddress.slice(0, 5)}…${data.expectedAddress.slice(-5)}`, `https://mempool.space/address/${data.expectedAddress}`]);
    assert.ok(details.includes(data.recipient));
    assert.deepEqual(fixture.calls, []);
  }
});

test("Bitcoin drops late signatures after expiry, account or network changes and never falls back to sending", async () => {
  const changed = xverseWindow();
  changed.state.duringSign = () => changed.listeners.get("accountChange")?.();
  const switched = metamaskBitcoinWindow();
  switched.state.duringSign = () => { switched.wallet.accounts = []; };
  const network = xverseWindow();
  network.state.duringSign = () => { network.state.network = "Testnet"; };
  const expired = metamaskBitcoinWindow();
  expired.state.duringSign = () => { expired.context.request.expiresAt = Date.now() - 1; };
  const rejected = xverseWindow();
  rejected.state.duringSign = () => { throw Object.assign(new Error("Rejected"), { code: 4001 }); };
  for (const fixture of [changed, switched, network, expired, rejected]) {
    approveBitcoin(fixture);
    await runInContext("runAndReport()", fixture.context);
    assert.equal(fixture.context.result.ok, false);
    assert.equal(fixture.context.result.signedPsbt, undefined);
    assert.equal(fixture.calls.filter((call: any) => !call.method?.startsWith("wallet_get")).length, 1);
  }
  assert.equal(changed.listeners.size, 0);
  assert.match(expired.context.result.error, /expired/);
  assert.match(rejected.context.result.error, /rejected/);
});

test("a missing or altered signature and a mismatched release never reach a Bitcoin service", async () => {
  for (const failure of ["unsigned", "changed", "broadcast", "refused", "venue", "txid"]) {
    const fixture = xverseWindow();
    const { context } = fixture;
    const { data, signedHex } = approveBitcoin(fixture);
    if (failure === "unsigned") fixture.state.signed.psbt = data.psbt;
    if (failure === "changed") fixture.state.signed.psbt = bitcoinTransfer(false).signedPsbt;
    if (failure === "broadcast") Object.assign(fixture.state.signed, { txid: BITCOIN_TXID });
    const { posts } = bitcoinTransport(failure === "refused" ? "refuse" : "release", {}, context, {
      venue: failure === "venue" ? "solana" : "bitcoin", body: failure === "txid" ? bitcoinTransfer(false).signedHex : signedHex,
    });
    await runInContext("runAndReport()", context);
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result"], failure);
    assert.equal(JSON.parse(posts[0].body).ok, !["unsigned", "changed", "broadcast"].includes(failure));
    assert.equal(context.states.at(-1)[0], "error", failure);
  }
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
const { signedHex: SIGNED_HEX, txid: BITCOIN_TXID } = bitcoinTransfer();
type Service = "takes" | "refuses" | "unreachable" | "hangs";

/** Use the real result and release transports with simulated Softfork and Bitcoin services. */
function bitcoinTransport(answer: "release" | "refuse", services: { mempool?: Service; blockstream?: Service } = {},
  context = walletWindow({}), release = { venue: "bitcoin", body: SIGNED_HEX }) {
  context.request ??= { kind: "postBitcoin", txid: BITCOIN_TXID, summary: "Send 0.0015 BTC on Bitcoin mainnet" };
  context.states = [];
  const posts: { url: string; body: string; headers?: Record<string, string> }[] = [];
  context.fetch = async (url: string, options: { body: string; headers?: Record<string, string>; signal?: AbortSignal }) => {
    posts.push({ url, body: options.body, headers: options.headers });
    if (url === "/api/wallet/result") {
      if (!JSON.parse(options.body).ok) return { ok: true, status: 204 };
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
  const { context, posts, run } = bitcoinTransport("release");
  await run();
  assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", MEMPOOL], "Rust answers first, and is never told what mempool.space said");
  assert.deepEqual(JSON.parse(posts[0].body), { ok: true }, "it only acknowledges");
  assert.deepEqual(JSON.parse(JSON.stringify(posts[1])), { url: MEMPOOL, body: SIGNED_HEX, headers: { "Content-Type": "text/plain" } });
  assert.deepEqual([...context.states.at(-1)], ["done", "Sent to the Bitcoin network. Return to Softfork; it checks that it landed."]);
});

test("a refusal from Rust or a malformed request posts no Bitcoin transaction anywhere", async () => {
  const refused = bitcoinTransport("refuse");
  await assert.rejects(refused.run(), (error: Error) => error.message === REFUSED);
  assert.deepEqual(refused.posts.map(({ url }) => url), ["/api/wallet/result"]);
  assert.ok(!refused.context.states.some(([state]: [string]) => state === "done"));
  const { context, posts, run } = bitcoinTransport("release");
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
    const { context, posts, run } = bitcoinTransport("release", services);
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
