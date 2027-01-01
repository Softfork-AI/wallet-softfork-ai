import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { functionSource } from "./page-source.ts";
import { ROUTE, STATE, account, approveTestRequest, bitcoinAccount, evmAddress, evmWindow, linkedWindow, memoryStorage, source, walletWindow, wcSolana } from "./window.ts";

test("the wallet window keeps EVM dispatch ambiguous if Softfork misses the result", async () => {
  const {context} = evmWindow();
  context.fetch = async () => { throw new Error("connection closed"); };
  runInContext("current.sendAttempted = true;", context);
  // Restore the real transport, which the normal test fixture replaces.
  const realPostResult = functionSource(source, "postResult");
  runInContext(realPostResult, context);
  await assert.rejects(runInContext("postResult({ok:false,error:'unknown',submissionAttempted:true})", context), /Check wallet activity/);
});

test("lost acknowledgment after accepting a signed result never claims it was unsent or signs again", async () => {
  const hash = `0x${"ab".repeat(32)}`;
  const results = {
    sign: { ok: true, publicKey: "solana-owner", signedTransaction: "signed-bytes" },
    submitAlephium: { ok: true, address: account.address, txId: "ab".repeat(32), signature: "signature", submissionAttempted: true },
    signBitcoin: { ok: true, address: bitcoinAccount.address, signedPsbt: "signed-psbt" },
    signTyped: { ok: true, address: "0x1111111111111111111111111111111111111111", signature: "signature", chainId: 1 },
    submitEvmTransaction: { ok: true, txHash: hash, submissionAttempted: true },
  };
  for (const [kind, payload] of Object.entries(results)) {
    const storage = memoryStorage(), context = walletWindow({}, "", storage);
    const accepted: unknown[] = [];
    context.kind = kind; context.payload = payload; context.walletCalls = 0;
    context.fetch = async (url: string, options: { body: string }) => {
      assert.equal(url, "/api/wallet/result");
      accepted.push(JSON.parse(options.body)); // The server accepted the result before its acknowledgment was lost.
      throw new Error("connection closed before HTTP acknowledgment");
    };
    runInContext("current.session = {kind}; current.resultToken = 'b'.repeat(64); setState = (state, message) => { globalThis.message = message; }; run = async () => { walletCalls += 1; await postResult(payload); };", context);
    await runInContext("runAndReport()", context);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(context.walletCalls, 1, kind);
    assert.deepEqual(accepted, [payload], "a lost acknowledgment must not trigger another signing request or error-result post");
    assert.match(context.message, /acknowledgment was not received/i, kind);
    assert.match(context.message, /Return to Softfork.*check wallet activity before retrying/i, kind);
    assert.doesNotMatch(context.message, /nothing was sent|did not receive|before your signature reached|Prepare the action again/i, kind);
    if (kind === "submitEvmTransaction" || kind === "submitAlephium") {
      assert.ok(context.message.includes(kind === "submitEvmTransaction" ? hash : "ab".repeat(32)), kind);
      assert.deepEqual(JSON.parse(storage.getItem(`softfork.walletResult.${"b".repeat(64)}`)!).result, payload);
    } else {
      assert.equal(storage.length, 0);
      assert.equal(runInContext("connectButton.hidden", context), true);
    }
  }
});

test("the wallet window HTTP errors after EVM dispatch ask for recovery and retain the safe pre-send retry message", async () => {
  for (const status of [410, 500]) {
    const {context} = evmWindow();
    context.fetch = async () => ({ok:false,status,text:async()=>"unavailable"});
    const realPostResult = functionSource(source, "postResult");
    runInContext(realPostResult, context);
    runInContext("current.sendAttempted = true;", context);
    await assert.rejects(runInContext("postResult({ok:false,error:'unknown',submissionAttempted:true})", context), (error: Error) => {
      assert.match(error.message, /Check wallet activity/);
      assert.doesNotMatch(error.message, /Start again|nothing was sent/);
      return true;
    });
    runInContext("current.sendAttempted = false;", context);
    await assert.rejects(runInContext("postResult({ok:false,error:'preflight',submissionAttempted:false})", context), /Start again in the app/);
  }
});

test("missing Phantom reports the consumed session immediately and asks for a fresh request", async () => {
  for (const kind of ["sign", "disconnect"]) {
    const token = "a".repeat(64);
    const storage = memoryStorage();
    const context = linkedWindow(token, storage);
    context.request = { kind, walletId: "phantom", resultToken: "b".repeat(64) };
    if (kind === "sign") {
      Object.assign(context.request, { expectedAddress: wcSolana, message: "1", messageBase64: "AA==", send: false });
      approveTestRequest(context, "solana");
      storage.setItem(`softfork.walletLink.${STATE}`, JSON.stringify({ token, approvalHandle: context.approval.handle, at: Date.now() }));
    }
    const posted: unknown[] = [];
    context.fetch = async (url: string, options?: { body?: string }) => {
      if (url === "/api/wallet/session") return { ok: true, json: async () => context.request };
      assert.equal(url, "/api/wallet/result");
      posted.push(JSON.parse(options!.body!));
      return { ok: true, status: 204 };
    };
    await runInContext("load()", context);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(posted.length, 1);
    assert.deepEqual(posted[0], { ok: false, error: "Phantom was not found in this browser profile. Set a browser profile with Phantom as your default, then start the request again in Softfork." });
  }
});

test("adding accounts without a wallet reports the consumed request and asks for a new request", async () => {
  const context = linkedWindow("a".repeat(64));
  const posted: unknown[] = [];
  context.fetch = async (url: string, options?: { body?: string }) => {
    if (url === "/api/wallet/session") return { ok: true, json: async () => ({ kind: "addAccounts", resultToken: "b".repeat(64) }) };
    assert.equal(url, "/api/wallet/result");
    posted.push(JSON.parse(options!.body!));
    return { ok: true, status: 204 };
  };
  runInContext("discoverWallets = async () => [];", context);
  await runInContext("load()", context);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(posted, [{ ok: false, error: "No wallet was found in this browser profile. Install a supported wallet or set a browser profile with your wallet as your default, then start the request again in Softfork." }]);
});

test("late EVM results can be delivered after restart without calling the wallet again", async () => {
  const context = walletWindow({});
  const txHash = `0x${"ab".repeat(32)}`;
  context.payload = { ok: true, txHash, address: "0x1111111111111111111111111111111111111111", chainId: 1, submissionAttempted: true };
  const posts: unknown[] = [];
  let available = false;
  context.fetch = async (_url: string, options: { body: string; keepalive: boolean }) => {
    assert.equal(options.keepalive, true);
    posts.push(JSON.parse(options.body));
    if (!available) throw new Error("App closed");
    return { ok: true, status: 204 };
  };
  runInContext("current.session = { kind: 'submitEvmTransaction' }; current.plan = 'd'.repeat(32); current.resultToken = 'b'.repeat(64); current.sendAttempted = true; run = () => postResult(payload);", context);
  await runInContext("runAndReport()", context);
  assert.equal(runInContext("current.plan", context), "d".repeat(32), "a retry can continue the plan");
  assert.equal(posts.length, 1, "delivery failure must not overwrite the original hash with a second error result");
  assert.equal(runInContext("connectButton.textContent", context), "Send result to Softfork again");
  available = true;
  await runInContext("connectButton.onclick()", context);
  assert.deepEqual(posts, [context.payload, context.payload]);
});

test("a failed wallet request claim leaves the wallet unopened", async () => {
  for (const [status, message] of [[400, "The wallet request ID is missing."], [409, "This wallet request expired."], [409, "Disk sync failed"]] as const) {
    const token = "a".repeat(64);
    const context = linkedWindow(token);
    const calls: string[] = [];
    context.fetch = async (url: string, options: RequestInit) => {
      calls.push(url);
      assert.deepEqual({ ...options.headers }, { "X-Softfork-Request": token, "X-Softfork-Route": ROUTE });
      return { ok: false, status, text: async () => message };
    };
    context.openWallet = () => assert.fail("a failed claim must leave the wallet closed");
    runInContext("runAndReport = openWallet;", context);
    await assert.rejects(runInContext("load()", context), { message });
    assert.deepEqual(calls, ["/api/wallet/session"]);
  }
});

test("saved EVM results survive closed tabs and retry exact delivery without another wallet or session request", async () => {
  for (const payload of [
    { ok: true, txHash: `0x${"ab".repeat(32)}`, address: evmAddress, chainId: 1, submissionAttempted: true },
    { ok: false, error: "Wallet response was lost", submissionAttempted: true, walletRejected: false },
  ]) {
    const storage = memoryStorage();
    const first = walletWindow({}, "a".repeat(64), storage);
    first.payload = payload;
    first.fetch = async () => { throw new Error("App is closed"); };
    runInContext(`current.session = {kind:'submitEvmTransaction'}; current.resultToken = 'b'.repeat(64); current.route = '${ROUTE}'; current.sendAttempted = true; run = () => postResult(payload);`, first);
    await runInContext("runAndReport()", first);
    assert.deepEqual(JSON.parse(storage.getItem(`softfork.walletResult.${"b".repeat(64)}`)!).result, payload);
    assert.equal(JSON.parse(storage.getItem(`softfork.walletResult.${"b".repeat(64)}`)!).route, ROUTE, "it goes to its own account later");

    const restored = walletWindow({}, "", storage);
    const posts: unknown[] = [];
    restored.fetch = async (url: string, options: { headers: Record<string, string>; body: string }) => {
      assert.equal(url, "/api/wallet/result", "recovery must never claim another request or ask the wallet to submit");
      assert.deepEqual({ ...options.headers }, { Authorization: `Bearer ${"b".repeat(64)}`, "Content-Type": "application/json", "X-Softfork-Route": ROUTE });
      posts.push(JSON.parse(options.body));
      return {ok: true, status: 204};
    };
    runInContext("runAndReport = () => { throw new Error('must not open wallet'); };", restored);
    await runInContext("load()", restored);
    assert.equal(runInContext("savedResultList.children[0].children[1].textContent", restored), "Send saved result");
    assert.equal(posts.length, 0, "the restored result waits for the user's delivery click");
    await runInContext("savedResultList.children[0].children[1].onclick()", restored);
    assert.deepEqual(posts, [payload]);
    assert.equal(storage.length, 0, "successful delivery removes the saved result");
  }
});

test("saved EVM results use separate keys and local-storage failure blocks wallet submission", async () => {
  const storage = memoryStorage();
  const context = walletWindow({}, "", storage);
  context.fetch = async () => { throw new Error("App is closed"); };
  runInContext("current.session = {kind:'submitEvmTransaction'}; current.sendAttempted = true;", context);
  for (const token of ["a", "b"]) {
    runInContext(`current.resultToken = '${token}'.repeat(64);`, context);
    await assert.rejects(runInContext("postResult({ok:false,error:'unknown',submissionAttempted:true})", context));
  }
  assert.equal(storage.length, 2, "a later result cannot overwrite an earlier undelivered result");
  const {context: blocked, calls} = evmWindow();
  blocked.localStorage = {setItem: () => { throw new Error("disabled storage"); }};
  await assert.rejects(runInContext("submitEvmTransaction()", blocked), /Enable local site storage/);
  assert.equal(calls.some(call => call.method === "eth_sendTransaction"), false);
});

test("consumed EVM results clear the saved response and retry control without implying chain success", async () => {
  for (const outcome of ["received", "final"]) {
    const storage = memoryStorage();
    const token = "b".repeat(64);
    storage.setItem(`softfork.walletResult.${token}`, JSON.stringify({savedAt: Date.now(), route: ROUTE, result: {ok: false, error: "late wallet rejection", submissionAttempted: true, walletRejected: true}}));
    const context = walletWindow({}, "", storage);
    context.fetch = async (url: string) => {
      assert.equal(url, "/api/wallet/result");
      return {ok: true, status: 200, json: async () => ({walletResult: outcome})};
    };
    runInContext("setState = (state, text) => {globalThis.shown = {state,text};}; runAndReport = () => {throw new Error('no wallet request');};", context);
    await runInContext("load()", context);
    await runInContext("savedResultList.children[0].children[1].onclick()", context);
    const message = runInContext("savedResultList.children[0].children[0].textContent", context);
    assert.match(message, outcome === "final" ? /already has a final outcome/ : /already saved.*check confirmation/);
    assert.doesNotMatch(message, /confirmed|transaction succeeded/);
    assert.equal(runInContext("savedResultList.children[0].children[1].hidden", context), true);
    assert.equal(storage.length, 0);
  }
});

test("fresh requests on every chain take priority over malformed, old and undeliverable saved results", async () => {
  for (const kind of ["discover", "sign", "submitAlephium", "signBitcoin", "signTyped", "submitEvmTransaction"]) {
    const storage = memoryStorage();
    const hash = `0x${"ab".repeat(32)}`;
    storage.setItem(`softfork.walletResult.${"b".repeat(64)}`, JSON.stringify({savedAt: Date.now(), route: ROUTE, result: {ok: true, txHash: hash, submissionAttempted: true}}));
    storage.setItem(`softfork.walletResult.${"c".repeat(64)}`, "not json");
    storage.setItem(`softfork.walletResult.${"d".repeat(64)}`, JSON.stringify({savedAt: 1, route: ROUTE, result: {ok: true, txHash: hash}}));
    storage.setItem(`softfork.walletResult.${"e".repeat(64)}`, JSON.stringify({ok: true, txHash: hash}));
    const context = linkedWindow("a".repeat(64), storage);
    const calls: string[] = [];
    context.fetch = async (url: string, options: RequestInit) => {
      calls.push(url);
      if (url === "/api/wallet/session") {
        assert.deepEqual({ ...options.headers }, { "X-Softfork-Request": "a".repeat(64), "X-Softfork-Route": ROUTE });
        return {ok: true, json: async () => ({kind, resultToken: "f".repeat(64)})};
      }
      return {ok: false, status: 500, text: async () => "storage unavailable"};
    };
    runInContext("runAndReport = () => {globalThis.started = current.session.kind;};", context);
    await runInContext("load()", context);
    assert.equal(context.started, kind);
    assert.deepEqual(calls, ["/api/wallet/session"]);
    await runInContext("savedResultList.children[0].children[1].onclick()", context);
    assert.equal(runInContext("current.session.kind", context), kind);
    assert.equal(runInContext("current.resultToken", context), "f".repeat(64));
    assert.equal(storage.getItem(`softfork.walletResult.${"c".repeat(64)}`), null);
    assert.ok(storage.getItem(`softfork.walletRecovery.${hash}`), "expired and legacy delivery credentials leave a usable hash");
    assert.ok(storage.getItem(`softfork.walletResult.${"b".repeat(64)}`), "5xx keeps the optional saved result");
  }
});

test("saved delivery retires only an explicit invalid or unavailable result and preserves its hash", async () => {
  for (const [status, body, retired] of [[400, '{"walletResult":"invalid"}', true], [401, '{"walletResult":"unavailable"}', true],
    [410, '{"walletResult":"unavailable"}', true], [401, "Sign in again", false], [403, "Forbidden", false], [500, "unavailable", false]] as const) {
    const storage = memoryStorage();
    const result = {ok: true, txHash: `0x${"ab".repeat(32)}`, submissionAttempted: true};
    const token = "b".repeat(64);
    storage.setItem(`softfork.walletResult.${token}`, JSON.stringify({savedAt: Date.now(), route: ROUTE, result}));
    const context = walletWindow({}, "", storage);
    context.fetch = async () => ({ok: false, status, text: async () => body});
    await runInContext("load()", context);
    await runInContext("savedResultList.children[0].children[1].onclick()", context);
    assert.equal(storage.getItem(`softfork.walletResult.${token}`) === null, retired);
    assert.equal(runInContext("savedResultList.children[0].children[1].textContent", context), retired ? "Dismiss note" : "Send saved result");
    if (retired) {
      assert.ok(storage.getItem(`softfork.walletRecovery.${result.txHash}`));
      if (status === 410) {
        assert.match(runInContext("savedResultList.children[0].children[0].textContent", context), /Softfork no longer holds this request/);
        assert.doesNotMatch(runInContext("savedResultList.children[0].children[0].textContent", context), /pending transaction/);
      }
    }
  }
});

test("retired hash notes survive reload until explicitly dismissed without changing other saved results", async () => {
  const storage = memoryStorage(), hash = `0x${"ab".repeat(32)}`, key = `softfork.walletRecovery.${hash}`;
  storage.setItem(key, JSON.stringify({txHash: hash, reason: "Check wallet activity."}));
  const payloadKey = `softfork.walletResult.${"b".repeat(64)}`;
  const payload = JSON.stringify({savedAt: Date.now(), route: ROUTE, result: {ok: false, error: "Unknown", submissionAttempted: true}});
  storage.setItem(payloadKey, payload);
  const context = walletWindow({}, "", storage);
  context.fetch = () => { throw new Error("Dismissing a note cannot call Softfork or a wallet"); };
  await runInContext("load()", context);
  assert.match(runInContext("savedResultList.children[0].children[0].textContent", context), new RegExp(hash));
  assert.equal(runInContext("savedResultList.children[0].children[1].textContent", context), "Dismiss note");
  const restored = walletWindow({}, "", storage);
  await runInContext("load()", restored);
  assert.ok(storage.getItem(key));
  runInContext("savedResultList.children[0].children[1].onclick()", restored);
  assert.equal(storage.getItem(key), null);
  assert.equal(storage.getItem(payloadKey), payload);
  assert.equal(runInContext("savedResultList.children.length", restored), 1);
  assert.equal(runInContext("savedResultList.children[0].children[1].textContent", restored), "Send saved result");
  storage.removeItem(payloadKey);
  runInContext("renderSavedResults()", restored);
  assert.equal(runInContext("savedResults.hidden", restored), true);
});

test("retired saved EVM results without a hash do not refer to a missing transaction hash", async () => {
  for (const submissionAttempted of [false, true]) {
    const storage = memoryStorage(), token = "b".repeat(64);
    const result = { ok: false, error: "Wallet result unavailable", submissionAttempted };
    storage.setItem(`softfork.walletResult.${token}`, JSON.stringify({ savedAt: Date.now(), route: ROUTE, result }));
    const context = walletWindow({}, "", storage);
    const requests: string[] = [];
    context.fetch = async (url: string) => {
      requests.push(url);
      return { ok: false, status: 410, text: async () => '{"walletResult":"unavailable"}' };
    };
    await runInContext("load()", context);
    await runInContext("savedResultList.children[0].children[1].onclick()", context);
    const message = runInContext("savedResultList.children[0].children[0].textContent", context);
    assert.match(message, /Softfork no longer holds this request.*Check wallet activity/);
    assert.doesNotMatch(message, /transaction hash|nothing was sent/);
    assert.equal(runInContext("savedResultList.children[0].children[1].hidden", context), true);
    assert.equal(storage.getItem(`softfork.walletResult.${token}`), null);
    assert.deepEqual(requests, ["/api/wallet/result"]);
  }
});

test("non-EVM result failures ask for a fresh request without claiming a saved result exists", async () => {
  for (const kind of ["discover", "addAccounts", "sign", "signBitcoin", "postBitcoin", "signTyped", "disconnect"]) {
    for (const [status, body] of [[403, "Forbidden"], [410, '{"walletResult":"unavailable"}'], [503, "Wallet result history is unavailable"]] as const) {
      const storage = memoryStorage(), context = walletWindow({}, "", storage);
      context.kind = kind;
      context.fetch = async () => ({ok: false, status, text: async () => body});
      runInContext("current.session = {kind}; current.resultToken = 'b'.repeat(64);", context);
      await assert.rejects(runInContext("postResult({ok:true})", context), (error: Error) => {
        assert.match(error.message, /Start (?:this wallet request|the request|it) again in Softfork/);
        assert.doesNotMatch(error.message, /saved|walletResult|history|503|410|403/);
        if (status === 410) assert.match(error.message, /no longer available/);
        return true;
      });
      assert.equal(storage.length, 0);
      assert.equal(runInContext("connectButton.hidden", context), true, "non-EVM results have no saved-delivery retry button");
    }
  }
});
