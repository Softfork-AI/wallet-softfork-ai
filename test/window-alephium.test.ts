import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { ROUTE, account, alephiumTransfer, approveTestRequest, grouplessAccount, memoryStorage, walletWindow, windowBeforeInjection } from "./window.ts";

const sentTransfer = { fromGroup: 0, toGroup: 3, unsignedTx: "0000ab", txId: "ab".repeat(32), signature: "cd".repeat(64), gasAmount: 20000, gasPrice: "100000000000" };

/** An Alephium extension that records what it is asked to send and answers with `sent`. */
function alephiumSender(sent: unknown, selected: () => unknown = () => account) {
  const calls: Record<string, unknown>[] = [];
  const record = (method: string) => async (params: Record<string, unknown>) => { calls.push({ method, ...JSON.parse(JSON.stringify(params)) }); return sent; };
  return { calls, wallet: {
    id: "alephium", name: "Alephium", connectedNetworkId: "mainnet", enable: async () => selected(),
    enableIfConnected: async () => selected(), getSelectedAccount: async () => selected(),
    signAndSubmitTransferTx: record("transfer"), signAndSubmitExecuteScriptTx: record("executeScript"),
    signUnsignedTx: () => { throw new Error("Never sign bytes for Softfork to send"); },
  } };
}

test("the wallet window waits for late Alephium injection before sending and cleans up the waiter", async () => {
  const { context, listeners, timers } = windowBeforeInjection();
  context.request = alephiumTransfer;
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  const sending = runInContext("submitAlephium()", context);
  assert.equal(context.result, undefined);
  assert.equal(timers.size, 1);
  const { calls, wallet } = alephiumSender(sentTransfer);
  context.window.alephiumProviders.alephium = wallet;
  context.window.dispatchEvent({ type: "alephiumProviders/alephium#initialized" });
  await sending;
  assert.deepEqual(calls, [{ method: "transfer", signerAddress: account.address, signerKeyType: "default",
    destinations: alephiumTransfer.params.destinations, gasAmount: 20000, gasPrice: "100000000000" }]);
  assert.equal(runInContext("result.txId", context), "ab".repeat(32));
  assert.equal(timers.size, 0);
  assert.equal(listeners.get("alephiumProviders/alephium#initialized")?.size, 0);
});

test("absent or invalid Alephium providers time out without sending or leaving listeners", async () => {
  const sends = { signAndSubmitTransferTx: () => { sent = true; }, signAndSubmitExecuteScriptTx: () => { sent = true; } };
  let sent = false;
  for (const wallet of [undefined, { id: "wrong", name: "Alephium" }, { id: "alephium", name: "Wrong wallet" }, { id: "alephium", name: "Alephium", enable: "not a function" },
    { id: "alephium", name: "Alephium", signAndSubmitTransferTx: undefined }, { id: "alephium", name: "Alephium", signAndSubmitExecuteScriptTx: undefined }]) {
    const { context, listeners, timers, fireTimer } = windowBeforeInjection();
    const sending = runInContext("current.session = { walletId: 'alephium' }; submitAlephium()", context);
    if (wallet) context.window.alephiumProviders.alephium = { enable: async () => account, ...sends, ...wallet };
    context.window.dispatchEvent({ type: "alephiumProviders/alephium#initialized" });
    const rejected = assert.rejects(sending, /Alephium was not found/);
    await fireTimer(5000);
    await rejected;
    assert.equal(sent, false);
    assert.equal(context.result, undefined);
    assert.equal(timers.size, 0);
    assert.equal(listeners.get("alephiumProviders/alephium#initialized")?.size, 0);
  }
  const context = walletWindow({ id: "alephium", name: "Alephium", enable: () => {}, ...sends });
  await assert.rejects(runInContext("current.session = { walletId: 'wrong' }; submitAlephium()", context), /Alephium was not found/);
  assert.equal(sent, false);
});

test("discovery waits for late Alephium injection only when Alephium is switched on, and retains other wallets", async () => {
  for (const inject of [true, false]) {
    const { context, listeners, timers, fireTimer } = windowBeforeInjection();
    const discovered = runInContext("current.session = { wallets: ['alephium_wallet'], chains: ['alephium'] }; discoverWallets()", context);
    context.window.dispatchEvent({ type: "eip6963:announceProvider", detail: { info: { name: "MetaMask", rdns: "io.metamask" }, provider: { request: () => {} } } });
    const registryWindow = fireTimer(500);
    if (inject) {
      context.window.alephiumProviders.alephium = { id: "alephium", name: "Alephium", enable: () => {}, signAndSubmitTransferTx: () => {}, signAndSubmitExecuteScriptTx: () => {} };
      context.window.dispatchEvent({ type: "alephiumProviders/alephium#initialized" });
    } else {
      await fireTimer(5000);
    }
    await registryWindow;
    const wallets = await discovered;
    assert.deepEqual(Array.from(wallets, (wallet: { name: string }) => wallet.name), inject ? ["MetaMask", "Alephium", "WalletConnect"] : ["MetaMask", "WalletConnect"]);
    assert.equal(timers.size, 0);
    assert.ok([...listeners.values()].every((values) => values.size === 0));
  }
  // Without both Alephium connectors, discovery ends with the 500 ms registry window and still lists an Alephium extension already there.
  for (const request of [{ kind: "confirm" }, { kind: "discover", wallets: ["alephium_wallet"], chains: ["ethereum"] },
    { kind: "addAccounts", wallets: ["metamask"], chains: ["alephium"] }]) {
    for (const installed of [true, false]) {
      const { context, timers, fireTimer } = windowBeforeInjection();
      if (installed) context.window.alephiumProviders.alephium = { id: "alephium", name: "Alephium", enable: () => {}, signAndSubmitTransferTx: () => {}, signAndSubmitExecuteScriptTx: () => {} };
      context.request = request;
      const discovered = runInContext("current.session = request; discoverWallets()", context);
      assert.deepEqual(Array.from(timers.values(), (timer) => timer.milliseconds), [500]);
      await fireTimer(500);
      const wallets = await discovered;
      assert.deepEqual(Array.from(wallets, (wallet: { name: string }) => wallet.name), installed ? ["Alephium", "WalletConnect"] : ["WalletConnect"]);
      assert.equal(timers.size, 0);
    }
  }
});

test("discovery reports provider metadata errors instead of leaving Scan waiting", { timeout: 1000 }, async () => {
  const { context, listeners, timers, fireTimer } = windowBeforeInjection();
  context.window.alephiumProviders.alephium = { id: "alephium", name: "Alephium", enable: () => {}, signAndSubmitTransferTx: () => {}, signAndSubmitExecuteScriptTx: () => {} };
  let connections = 0;
  runInContext("current.session = { kind: 'discover' }; postResult = async (result) => { globalThis.result = result; };", context);
  const reported = runInContext("runAndReport()", context);
  context.window.dispatchEvent({ type: "wallet-standard:register-wallet", detail: (registry: { register: (...wallets: unknown[]) => void }) => registry.register({
    name: "Malformed wallet", chains: "solana:mainnet",
    features: { "standard:connect": { connect: () => { connections++; } } },
  }) });
  await fireTimer(500);
  await reported;
  assert.equal(context.result.ok, false);
  assert.match(context.result.error, /some.*not a function/);
  assert.equal(connections, 0);
  assert.equal(timers.size, 0);
  assert.ok([...listeners.values()].every((values) => values.size === 0));
});

test("the wallet window Alephium discovery defaults to groupless, offers legacy any group and requires mainnet", async () => {
  const wallet = {
    id: "alephium", name: "Alephium", connectedNetworkId: "mainnet", signAndSubmitTransferTx: () => {}, signAndSubmitExecuteScriptTx: () => {},
    enable: async (options: unknown) => {
      const request = JSON.parse(JSON.stringify(options));
      assert.equal(request.networkId, "mainnet");
      assert.equal(request.addressGroup, undefined);
      return request.keyType === "gl-secp256k1" ? grouplessAccount : { ...account, group: 3 };
    },
  };
  const context = walletWindow(wallet);
  const discovered = await runInContext("alephiumAccounts(alephiumWallet())", context);
  assert.deepEqual(JSON.parse(JSON.stringify(discovered)), [{
    address: grouplessAccount.address, publicKey: account.publicKey, keyType: "gl-secp256k1", networkId: "mainnet",
  }]);
  const legacy = await runInContext('alephiumAccounts(alephiumWallet(), "default")', context);
  assert.equal(legacy[0].keyType, "default");
  wallet.enable = async () => ({ ...account, keyType: "gl-ed25519" });
  await assert.rejects(runInContext("alephiumAccounts(alephiumWallet())", context), /secp256k1/);
  wallet.connectedNetworkId = "testnet";
  await assert.rejects(runInContext("alephiumAccounts(alephiumWallet())", context), /mainnet/);
  wallet.name = "Fake wallet";
  assert.equal(runInContext("alephiumWallet()", context), null);
});

test("the wallet window Alephium asks the wallet to send Rust's request and passes on everything it sent", async () => {
  let selected = account;
  const { calls, wallet } = alephiumSender(sentTransfer, () => selected);
  const context = walletWindow(wallet);
  context.request = alephiumTransfer;
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  await runInContext("submitAlephium()", context);
  assert.deepEqual(calls.map((call) => call.method), ["transfer"]);
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), { ok: true, address: account.address, publicKey: account.publicKey, keyType: "default",
    networkId: "mainnet", unsignedTx: "0000ab", txId: "ab".repeat(32), signature: "cd".repeat(64), fromGroup: 0, toGroup: 3, fundingTxs: [],
    submissionAttempted: true, walletId: "alephium" });
  // Another selected account is refused before the wallet is asked.
  selected = { ...account, address: "different address" };
  context.result = undefined;
  await assert.rejects(runInContext("submitAlephium()", context), /different account/);
  assert.equal(calls.length, 1);
  assert.equal(context.result, undefined);
  wallet.connectedNetworkId = "testnet";
  await assert.rejects(runInContext("submitAlephium()", context), /mainnet/);
  assert.equal(calls.length, 1);
});

test("a groupless PowFi or bridge script is sent in group 0 with Rust's pins, and every funding transfer is passed on", async () => {
  const script = { fundingTxs: [{ fromGroup: 2, toGroup: 0, unsignedTx: "0000cd", txId: "ef".repeat(32), signature: "12".repeat(64), gasAmount: 20000, gasPrice: "100000000000" }],
    groupIndex: 0, unsignedTx: "0000ab", txId: "ab".repeat(32), signature: "cd".repeat(64), gasAmount: 50000, gasPrice: "100000000000", simulationResult: {} };
  const { calls, wallet } = alephiumSender(script, () => grouplessAccount);
  const context = walletWindow(wallet);
  context.request = { ...alephiumTransfer, expectedAddress: grouplessAccount.address, keyType: "gl-secp256k1", call: "executeScript",
    params: { signerAddress: grouplessAccount.address, signerKeyType: "gl-secp256k1", group: 0, bytecode: "0101", attoAlphAmount: "1000", tokens: [], gasAmount: 50000, gasPrice: "100000000000" } };
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  await runInContext("submitAlephium()", context);
  assert.deepEqual(calls, [{ method: "executeScript", signerAddress: grouplessAccount.address, signerKeyType: "gl-secp256k1",
    bytecode: "0101", attoAlphAmount: "1000", tokens: [], group: 0, gasAmount: 50000, gasPrice: "100000000000" }]);
  const result = JSON.parse(JSON.stringify(context.result));
  assert.deepEqual([result.fromGroup, result.toGroup], [0, 0]);
  assert.deepEqual(result.fundingTxs, [{ unsignedTx: "0000cd", txId: "ef".repeat(32), signature: "12".repeat(64), fromGroup: 2, toGroup: 0 }]);
});

test("an Alephium rejection reports that the wallet was asked, and an answer Softfork stopped waiting for names its transaction", async () => {
  const { wallet } = alephiumSender(sentTransfer);
  wallet.signAndSubmitTransferTx = async () => { throw Object.assign(new Error("User rejected"), { code: 4001 }); };
  const context = walletWindow(wallet);
  context.request = alephiumTransfer;
  approveTestRequest(context, "alephium");
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  await runInContext("runAndReport()", context);
  assert.deepEqual([context.result.ok, context.result.submissionAttempted, context.result.walletRejected], [false, true, true]);

  for (const status of [410, 400]) {
    const sending = walletWindow(alephiumSender(sentTransfer).wallet);
    sending.request = alephiumTransfer;
    sending.fetch = async () => ({ ok: false, status, text: async () => '{"walletResult":"unavailable"}' });
    runInContext("current.session = request; current.resultToken = 'b'.repeat(64);", sending);
    await assert.rejects(runInContext("submitAlephium()", sending), (error: Error) => {
      assert.match(error.message, new RegExp(`^Transaction ${"ab".repeat(32)}\\. Softfork (stopped waiting for|did not take) this answer; enter this ID in Activity to record it\\.$`));
      assert.doesNotMatch(error.message, /Start (it|the request) again/);
      return true;
    });
  }
});

test("an Alephium answer is saved before it is posted, sent again from the saved list, and noted by its ID once Softfork no longer holds it", async () => {
  const storage = memoryStorage();
  const answerKey = `softfork.walletResult.${"b".repeat(64)}`;
  const first = walletWindow(alephiumSender(sentTransfer).wallet, "", storage);
  first.request = alephiumTransfer;
  const posted: unknown[] = [];
  first.fetch = async (_url: string, options: { body: string }) => {
    posted.push(JSON.parse(options.body));
    assert.deepEqual(JSON.parse(storage.getItem(answerKey)!).result, posted[0], "saved before it is posted");
    throw new Error("App is closed");
  };
  runInContext(`current.session = request; current.resultToken = 'b'.repeat(64); current.route = '${ROUTE}';`, first);
  await assert.rejects(runInContext("submitAlephium()", first), new RegExp(`Transaction ${"ab".repeat(32)}\\. Softfork's acknowledgment was not received`));
  const saved = JSON.parse(storage.getItem(answerKey)!);
  assert.deepEqual([saved.route, saved.result.txId, posted.length], [ROUTE, "ab".repeat(32), 1]);

  // Reopened later, the window lists the answer by its transaction and sends it again as it was.
  const restored = walletWindow({}, "", storage);
  const posts: unknown[] = [];
  restored.fetch = async (url: string, options: { headers: Record<string, string>; body: string }) => {
    assert.equal(url, "/api/wallet/result", "no wallet is asked again");
    assert.equal(options.headers.Authorization, `Bearer ${"b".repeat(64)}`);
    posts.push(JSON.parse(options.body));
    return { ok: true, status: 204 };
  };
  runInContext("runAndReport = () => { throw new Error('must not open wallet'); };", restored);
  await runInContext("load()", restored);
  assert.match(runInContext("savedResultList.children[0].children[0].textContent", restored), new RegExp(`^Transaction ${"ab".repeat(32)}\\. Send this saved result`));
  await runInContext("savedResultList.children[0].children[1].onclick()", restored);
  assert.deepEqual(posts, [saved.result]);
  assert.equal(storage.length, 0, "delivered, it is no longer kept");

  // An answer Softfork no longer holds leaves a note naming the ID to enter in Activity.
  storage.setItem(`softfork.walletResult.${"c".repeat(64)}`, JSON.stringify({ savedAt: Date.now(), route: ROUTE, result: saved.result }));
  const late = walletWindow({}, "", storage);
  late.fetch = async () => ({ ok: false, status: 410, text: async () => '{"walletResult":"unavailable"}' });
  await runInContext("load()", late);
  await runInContext("savedResultList.children[0].children[1].onclick()", late);
  assert.equal(storage.getItem(`softfork.walletResult.${"c".repeat(64)}`), null);
  assert.equal(runInContext("savedResultList.children[0].children[0].textContent", late),
    `Transaction ${"ab".repeat(32)}. Softfork stopped waiting for this answer; enter this ID in Activity to record it.`);
  assert.equal(runInContext("savedResultList.children[0].children[1].textContent", late), "Dismiss note");

  // So does one too old to send, in Alephium's words.
  storage.removeItem(`softfork.walletRecovery.${"ab".repeat(32)}`);
  storage.setItem(`softfork.walletResult.${"d".repeat(64)}`, JSON.stringify({ savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000, route: ROUTE, result: saved.result }));
  const old = walletWindow({}, "", storage);
  await runInContext("load()", old);
  assert.equal(runInContext("savedResultList.children[0].children[0].textContent", old),
    `Transaction ${"ab".repeat(32)}. This saved answer is old or unreadable. Check your wallet's activity, or enter this ID in Activity to record it.`);
  assert.equal(storage.getItem(`softfork.walletResult.${"d".repeat(64)}`), null);
});
