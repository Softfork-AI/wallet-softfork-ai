import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { ROUTE, account, alephiumTransfer, approveTestRequest, grouplessAccount, memoryStorage, walletWindow, windowBeforeInjection } from "./window.ts";

const sentTransfer = { fromGroup: 0, toGroup: 3, unsignedTx: "0000ab", txId: "ab".repeat(32), signature: "cd".repeat(64), gasAmount: 20000, gasPrice: "100000000000" };
const funding = { fromGroup: 2, toGroup: 0, unsignedTx: "0000cd", txId: "ef".repeat(32), signature: "12".repeat(64) };
const script = { ...sentTransfer, toGroup: 0, gasAmount: 50000 };
const scriptRequest = { ...alephiumTransfer, expectedAddress: grouplessAccount.address, keyType: "gl-secp256k1", call: "executeScript",
  unsignedTxs: [funding.unsignedTx, script.unsignedTx],
  params: { signerAddress: grouplessAccount.address, signerKeyType: "gl-secp256k1", group: 0, bytecode: "0101", attoAlphAmount: "1000", tokens: [], gasAmount: 50000, gasPrice: "100000000000" } };

/** An Alephium extension that records each signature request. */
function alephiumSender(sent: unknown, selected: () => unknown = () => account) {
  const calls: Record<string, unknown>[] = [];
  return { calls, wallet: {
    id: "alephium", name: "Alephium", connectedNetworkId: "mainnet", enable: async () => selected(),
    enableIfConnected: async () => selected(), getSelectedAccount: async () => selected(),
    signUnsignedTx: async (params: Record<string, unknown>) => {
      calls.push(JSON.parse(JSON.stringify(params)));
      const result = Array.isArray(sent) ? sent[calls.length - 1] : sent;
      if (result instanceof Error) throw result;
      return result;
    },
    signAndSubmitUnsignedTx: () => { throw new Error("Never submit through the extension"); },
  } };
}

function mockNode(context: ReturnType<typeof walletWindow>, replies: unknown[] = [sentTransfer]) {
  const postResult = context.fetch;
  context.submissions = [];
  context.fetch = async (url: string, options: RequestInit) => {
    if (url !== "https://node.mainnet.alephium.org/transactions/submit") return postResult(url, options);
    const reply = replies[context.submissions.length];
    context.submissions.push(JSON.parse(String(options.body)));
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(runInContext("current.sendAttempted", context), true);
    if (reply instanceof Error) throw reply;
    return { ok: reply !== false, json: async () => reply };
  };
}

test("the wallet window waits for late Alephium injection before sending and cleans up the waiter", async () => {
  const { context, listeners, timers } = windowBeforeInjection();
  mockNode(context);
  context.request = alephiumTransfer;
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  const sending = runInContext("submitAlephium()", context);
  assert.equal(context.result, undefined);
  assert.equal(timers.size, 1);
  const { calls, wallet } = alephiumSender(sentTransfer);
  context.window.alephiumProviders.alephium = wallet;
  context.window.dispatchEvent({ type: "alephiumProviders/alephium#initialized" });
  await sending;
  assert.deepEqual(calls, [{ signerAddress: account.address, signerKeyType: "default", unsignedTx: sentTransfer.unsignedTx }]);
  assert.equal(runInContext("result.txId", context), "ab".repeat(32));
  assert.equal(timers.size, 0);
  assert.equal(listeners.get("alephiumProviders/alephium#initialized")?.size, 0);
});

test("absent or invalid Alephium providers time out without sending or leaving listeners", async () => {
  const sends = { getSelectedAccount: async () => account, signUnsignedTx: () => { sent = true; }, signAndSubmitUnsignedTx: () => { sent = true; },
    signAndSubmitTransferTx: () => { sent = true; }, signAndSubmitExecuteScriptTx: () => { sent = true; } };
  let sent = false;
  for (const wallet of [undefined, { id: "wrong", name: "Alephium" }, { id: "alephium", name: "Wrong wallet" }, { id: "alephium", name: "Alephium", enable: "not a function" },
    { id: "alephium", name: "Alephium", signUnsignedTx: undefined }, { id: "alephium", name: "Alephium", getSelectedAccount: undefined }]) {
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
      context.window.alephiumProviders.alephium = alephiumSender(sentTransfer).wallet;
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
      if (installed) context.window.alephiumProviders.alephium = alephiumSender(sentTransfer).wallet;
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
  context.window.alephiumProviders.alephium = alephiumSender(sentTransfer).wallet;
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
    ...alephiumSender(sentTransfer).wallet,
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

test("Alephium checks the signing account and submits exactly the reviewed bytes", async () => {
  let selected = account;
  const { calls, wallet } = alephiumSender(sentTransfer, () => selected);
  const context = walletWindow(wallet);
  mockNode(context);
  context.request = alephiumTransfer;
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  await runInContext("submitAlephium()", context);
  assert.deepEqual(calls, [{ signerAddress: account.address, signerKeyType: "default", unsignedTx: sentTransfer.unsignedTx }]);
  assert.deepEqual(context.submissions, [{ unsignedTx: sentTransfer.unsignedTx, signature: sentTransfer.signature }]);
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

function approvedScript(wallet: ReturnType<typeof alephiumSender>["wallet"], replies: unknown[] = [funding, script]) {
  const context = walletWindow(wallet);
  mockNode(context, replies);
  context.request = scriptRequest;
  approveTestRequest(context, "alephium");
  runInContext("postResult = async (result) => { globalThis.result = result; };", context);
  return context;
}

test("a groupless script signs reviewed funding transfers first, then the main transaction", async () => {
  const { calls, wallet } = alephiumSender([funding, script], () => grouplessAccount);
  const context = approvedScript(wallet);
  await runInContext("runAndReport()", context);
  assert.deepEqual(calls, scriptRequest.unsignedTxs.map((unsignedTx) =>
    ({ signerAddress: grouplessAccount.address, signerKeyType: "gl-secp256k1", unsignedTx })));
  assert.deepEqual(context.submissions, [funding, script].map(({ unsignedTx, signature }) => ({ unsignedTx, signature })));
  const result = JSON.parse(JSON.stringify(context.result));
  assert.deepEqual([result.ok, result.fromGroup, result.toGroup, result.txId, result.signature], [true, 0, 0, script.txId, script.signature]);
  assert.deepEqual(result.fundingTxs, [funding]);
});

test("a changed or undecodable main transaction blocks even the first funding prompt", async () => {
  const { calls, wallet } = alephiumSender([funding, script], () => grouplessAccount);
  let connected = false;
  wallet.enableIfConnected = async () => { connected = true; return grouplessAccount; };
  const context = approvedScript(wallet);
  context.request.unsignedTxs = [...scriptRequest.unsignedTxs].reverse();
  await assert.rejects(runInContext("run()", context), /approval/);
  context.request = { ...scriptRequest, unsignedTxs: [funding.unsignedTx, "invalid"] };
  approveTestRequest(context, "alephium");
  await assert.rejects(runInContext("run()", context), /Invalid Alephium transaction/);
  assert.equal(connected, false);
  assert.equal(calls.length, 0);
});

test("an uncertain or mismatched signature stops the sequence before the first submission", async () => {
  for (const result of [null, new Error("Unexpected error"), { ...funding, txId: script.txId }, { ...funding, unsignedTx: script.unsignedTx },
    { ...funding, fromGroup: 1 }, { ...funding, toGroup: 3 }, { ...funding, signature: undefined }, { ...funding, signature: "00" },
    { ...funding, signature: script.signature }, { ...funding, fundingTxs: [script] }]) {
    const { calls, wallet } = alephiumSender([result, script], () => grouplessAccount);
    const context = approvedScript(wallet);
    await runInContext("runAndReport()", context);
    assert.equal(calls.length, 1);
    assert.equal(context.submissions.length, 0);
    assert.deepEqual([context.result.ok, context.result.submissionAttempted, context.result.walletRejected], [false, false, false]);
  }
});

test("a refused or invalid final signature, expired request, account or network change cannot spend funding fees", async () => {
  for (const failure of ["rejected", "lost", "signature", "account", "network", "expired", "after signing"]) {
    const replies: Record<string, unknown> = {
      rejected: Object.assign(new Error("User rejected"), { code: 4001 }), lost: new Error("Lost response"),
      signature: { ...script, signature: funding.signature },
    };
    const { calls, wallet } = alephiumSender([funding, replies[failure] ?? script], () => grouplessAccount);
    const context = approvedScript(wallet);
    wallet.getSelectedAccount = async () => {
      if (calls.length && failure === "network") wallet.connectedNetworkId = "testnet";
      if (calls.length && failure === "expired") context.request.expiresAt = Date.now() - 1;
      if ((calls.length === 2 && failure === "after signing") || (calls.length && failure === "account")) return { ...grouplessAccount, address: "different address" };
      return grouplessAccount;
    };
    await runInContext("runAndReport()", context);
    assert.equal(calls.length, ["account", "network", "expired"].includes(failure) ? 1 : 2, failure);
    assert.equal(context.submissions.length, 0, failure);
    assert.deepEqual([context.result.ok, context.result.submissionAttempted, context.result.walletRejected], [false, false, failure === "rejected"], failure);
  }
});

test("a popup that still has focus pauses signing until Continue, with the next ID visible", async () => {
  const { calls, wallet } = alephiumSender([funding, script], () => grouplessAccount);
  const context = approvedScript(wallet);
  const shown: string[] = [];
  const sign = wallet.signUnsignedTx;
  wallet.signUnsignedTx = async (params) => {
    shown.push(runInContext("summary.children[0].children[0].children[1].children[0].textContent", context));
    return sign(params);
  };
  context.document.hasFocus = () => !calls.length;
  const result = runInContext("runAndReport()", context);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.equal(context.submissions.length, 0);
  assert.equal(runInContext("connectButton.hidden", context), false);
  assert.equal(runInContext("connectButton.textContent", context), "Continue");
  context.document.hasFocus = () => true;
  runInContext("connectButton.click()", context);
  await result;
  assert.deepEqual(shown, [funding.txId, script.txId]);
  assert.equal(context.result.ok, true);
});

test("a failed or inconsistent node response never retries and preserves the IDs of earlier funding transfers", async () => {
  for (const step of [0, 1]) {
    const expected = step ? script : funding;
    for (const reply of [false, null, new Error("timeout"), { ...expected, txId: "00".repeat(32) },
      { ...expected, fromGroup: 1 }, { ...expected, toGroup: 3 }]) {
      const { calls, wallet } = alephiumSender([funding, script], () => grouplessAccount);
      const context = approvedScript(wallet, step ? [funding, reply] : [reply]);
      await runInContext("runAndReport()", context);
      assert.equal(calls.length, 2);
      assert.equal(context.submissions.length, step + 1);
      assert.deepEqual([context.result.ok, context.result.submissionAttempted, context.result.walletRejected], [false, true, false]);
      assert.match(context.result.error, step ? /fees may apply/ : /may have received/);
      assert.match(context.result.error, new RegExp(funding.txId));
      const [id, page] = runInContext("summary.children[0].children.at(-1).children[1].children", context);
      assert.deepEqual([id.textContent, page.href], [expected.txId, `https://explorer.alephium.org/transactions/${expected.txId}`]);
      assert.doesNotMatch(context.result.error, /nothing was sent/i);
    }
  }
});

test("a network switch after a funding submission stops the next broadcast", async () => {
  const { wallet } = alephiumSender([funding, script], () => grouplessAccount);
  const context = approvedScript(wallet);
  wallet.getSelectedAccount = async () => {
    if (context.submissions.length) wallet.connectedNetworkId = "testnet";
    return grouplessAccount;
  };
  await runInContext("runAndReport()", context);
  assert.equal(context.submissions.length, 1);
  assert.match(context.result.error, new RegExp(`fees may apply.*${funding.txId}`));
});

test("Alephium rejection sends nothing and a late delivery after submission names its transaction", async () => {
  const { wallet } = alephiumSender(Object.assign(new Error("User rejected"), { code: 4001 }));
  const context = walletWindow(wallet);
  mockNode(context);
  context.request = alephiumTransfer;
  approveTestRequest(context, "alephium");
  runInContext("postResult = async (result) => { globalThis.result = result; };", context);
  await runInContext("runAndReport()", context);
  assert.equal(context.submissions.length, 0);
  assert.deepEqual([context.result.ok, context.result.submissionAttempted, context.result.walletRejected], [false, false, true]);

  for (const status of [410, 400]) {
    const sending = walletWindow(alephiumSender(sentTransfer).wallet);
    sending.request = alephiumTransfer;
    sending.fetch = async () => ({ ok: false, status, text: async () => '{"walletResult":"unavailable"}' });
    mockNode(sending);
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
  mockNode(first);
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
