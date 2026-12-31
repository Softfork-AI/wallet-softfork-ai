import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { functionSource } from "./page-source.ts";
import { APP, ROUTE, STATE, approvalFrame, approveTestRequest, cookieJar, evmTransaction, evmWindow, linkedWindow, memoryStorage, record, source, walletWindow, wcSolana } from "./window.ts";

test("a request token is saved under a fresh state and the app's host is asked which account is signed in", async () => {
  const storage = memoryStorage();
  const token = "a".repeat(64);
  const context = walletWindow({}, token, storage);
  let replaced = "";
  context.location.replace = (url: string) => { replaced = url; };
  context.fetch = () => assert.fail("nothing is claimed before the link step");
  await runInContext("load()", context);
  assert.equal(replaced, `${APP}/api/wallet/link?state=${STATE}`);
  const saved = JSON.parse(storage.getItem(`softfork.walletLink.${STATE}`)!);
  assert.equal(saved.token, token);
  assert.ok(Date.now() - saved.at < 1000);
});

test("the wallet window claims with the linked route only for a state it saved under a minute ago", async () => {
  const token = "a".repeat(64);
  const storage = memoryStorage();
  storage.setItem(`softfork.walletLink.${"bb".repeat(16)}`, JSON.stringify({ token: "c".repeat(64), at: Date.now() - 61_000 }));
  const context = linkedWindow(token, storage);
  const claims: unknown[] = [];
  context.fetch = async (url: string, options: RequestInit) => {
    claims.push([url, { ...options.headers }]);
    return { ok: true, json: async () => ({ kind: "discover", resultToken: "f".repeat(64) }) };
  };
  runInContext("runAndReport = () => {};", context);
  await runInContext("load()", context);
  assert.deepEqual(claims, [["/api/wallet/session", { "X-Softfork-Request": token, "X-Softfork-Route": ROUTE }]]);
  assert.equal(runInContext("current.route", context), ROUTE);
  assert.equal(storage.length, 0, "the state is taken once, and an abandoned one goes too");

  for (const [fragment, entry, message] of [
    [`link.${STATE}.${ROUTE}`, null, /expired/],
    [`link.${STATE}.${ROUTE}`, { token, at: Date.now() - 60_000 }, /expired/],
    [`link.${"bb".repeat(16)}.${ROUTE}`, { token, at: Date.now() }, /expired/],
    [`link.${STATE}.${ROUTE.toUpperCase()}`, { token, at: Date.now() }, /invalid/],
    ["unlinked", { token, at: Date.now() }, /Sign in to Softfork in this browser/],
  ] as const) {
    const storage = memoryStorage();
    if (entry) storage.setItem(`softfork.walletLink.${STATE}`, JSON.stringify(entry));
    const refused = walletWindow({}, fragment, storage);
    refused.fetch = () => assert.fail("a route the wallet window did not ask for is never used");
    await assert.rejects(runInContext("load()", refused), message);
    assert.equal(runInContext("current.route", refused), undefined);
  }
});

test("an assistant's request is reviewed in the app's frame, and only what was approved there is signed", async () => {
  const asked = "9f3c2a1b4d5e6f70";
  const storage = memoryStorage();
  const start = walletWindow({}, `request.${asked}`, storage);
  const went: string[] = [];
  start.location.replace = (url: string) => { went.push(url); };
  await runInContext("load()", start);
  assert.deepEqual(went, [`${APP}/api/wallet/link?state=${STATE}`]);

  const context = walletWindow({}, `link.${STATE}.${ROUTE}`, storage, true);
  const elements = new Map<string, unknown>();
  const { querySelector } = context.document;
  context.document.querySelector = (selector: string) => elements.get(selector) ?? elements.set(selector, querySelector(selector)).get(selector);
  const frames: { src: string }[] = [], answers: unknown[] = [], claims: string[] = [], signed: unknown[] = [];
  const app = { postMessage: (data: unknown, origin: string) => answers.push([structuredClone(data), origin]) };
  context.document.body = { dataset: {}, append: (frame: { src: string }) => frames.push(Object.assign(frame, { contentWindow: app })) };
  let receive: (event: unknown) => void = () => assert.fail("nothing listens yet");
  context.window.addEventListener = (_: string, listener: typeof receive) => { receive = listener; };
  context.window.close = () => assert.fail("the window stays for the next step");
  const finish: (() => void)[] = [];
  context.setTimeout = (run: () => void) => finish.push(run);
  const view = () => context.document.body.dataset.view;
  // Long enough for the digests, which Node makes off this thread.
  const settled = () => new Promise((resolve) => setTimeout(resolve, 25));

  const data = { expectedAddress: "wallet", message: "1", messageBase64: "AA==", send: true };
  const walletAction = (message = data.message) => ({ kind: "solana", actionRef: { conversationId: "chat" }, data: { ...data, message, messageBase64: message === "1" ? "AA==" : "AQ==" } });
  const actionId = "b".repeat(64), handle = "a".repeat(32), token = "c".repeat(64);
  // What the review page leaves once the person slides on it, inside the app's own page here.
  const cookies = context.cookies as ReturnType<typeof cookieJar>;
  const slide = (action: object) => approvalFrame(cookies).slid({ handle, actionId, walletId: "phantom", walletAction: action });
  let sent = walletAction();
  Object.assign(context, { crypto, TextEncoder });
  context.fetch = async (_: string, { headers }: { headers: Record<string, string> }) => {
    claims.push(headers["X-Softfork-Request"]);
    return { ok: true, json: async () => ({ kind: "sign", walletId: "phantom", resultToken: "f".repeat(64), walletActionId: actionId, walletAction: sent }) };
  };
  context.signed = signed;
  runInContext(`renderSavedResults = () => {};
    runAndReport = () => bindWalletApproval().then(({ data }) => { signed.push(data.message); setState("done", "Signed."); }, (error) => setState("error", error.message));`, context);
  const from = (event: unknown, source: unknown = app, origin = APP) => { receive({ origin, source, data: event }); return settled(); };

  await runInContext("load()", context);
  assert.deepEqual([frames.map(({ src }) => src), view()], [[`${APP}/review/${asked}`], "review"]);
  assert.deepEqual([claims, answers], [[], []], "opening the link asks no wallet");

  await from("back-to-claude", {});
  await from("back-to-claude", app, "https://evil.example");
  assert.notEqual(context.location.href, "claude://code/main-window");
  await from("back-to-claude");
  assert.equal(context.location.href, "claude://code/main-window");
  await from({ handle, token }, {});
  await from({ handle, token }, app, "https://evil.example");
  await from({ handle, token: "short" });
  assert.deepEqual([claims, view()], [[], "review"], "only the frame's own requests count");

  await from({ handle, token });
  assert.deepEqual(signed, [], "nothing is signed without an approval");
  assert.match(runInContext("status.textContent", context), /approval expired or is unavailable/);
  finish.at(-1)?.();
  await slide(walletAction());
  await from({ handle, token });
  assert.deepEqual([signed, view()], [["1"], "wallet"]);
  finish.at(-1)!();
  assert.equal(view(), "review", "the review shows again, for what comes next");
  await from({ handle, token });
  assert.deepEqual(signed, ["1"], "an approval is used once");

  sent = walletAction("2");
  await slide(walletAction());
  await from({ handle, token });
  assert.deepEqual(signed, ["1"], "a request that differs from its approval is not signed");
  assert.equal(runInContext("status.textContent", context), "The wallet request differs from your Softfork approval.");
  await slide(sent);
  await from({ handle, token });
  assert.deepEqual(signed, ["1", "2"], "the window signs again once that is approved");
});

test("a request is taken only once the one before it has ended, whatever the window shows", async () => {
  const context = walletWindow({}, "", memoryStorage(), true, cookieJar()), claims: string[] = [], app = {};
  const settled = () => new Promise((resolve) => setTimeout(resolve, 25));
  context.document.body = { dataset: {} };
  context.fetch = async (_: string, { headers }: { headers: Record<string, string> }) => {
    claims.push(headers["X-Softfork-Request"]);
    return { ok: true, json: async () => ({ kind: "sign", walletId: "phantom", resultToken: "f".repeat(64) }) };
  };
  runInContext(`let end; renderSavedResults = () => {}; run = () => new Promise((resolve) => { end = resolve; });`, context);
  runInContext("(frame) => { current.reviewFrame = frame; }", context)({ contentWindow: app });
  const ask = async (digit: string) => {
    context.document.body.dataset.view = "review";
    runInContext("takeReviewed", context)({ origin: APP, source: app, data: { handle: "a".repeat(32), token: digit.repeat(64) } });
    await settled();
  };
  await ask("1");
  await ask("2");
  assert.deepEqual(claims, ["1".repeat(64)], "the wallet may still be asked for the first");
  runInContext("end()", context);
  await settled();
  await ask("2");
  assert.deepEqual(claims, ["1".repeat(64), "2".repeat(64)]);
});

test("the wallet distinguishes a token approval awaiting confirmation from a request to sign", async () => {
  const { context } = evmWindow({ chain: "0x1" });
  const pool = "0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2", usdc = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
  const word = (value: string) => value.replace(/^0x/, "").padStart(64, "0");
  context.request.transaction = { ...evmTransaction, chainId: 1, to: usdc, data: "0x095ea7b3" + word(pool) + word("f4240") };
  approveTestRequest(context, "evm");
  context.request.resultToken = "f".repeat(64);
  context.fetch = async () => ({ ok: true, json: async () => context.request });
  context.setTimeout = () => {};
  runInContext(functionSource(source, "setState"), context);
  runInContext('current.plan = "a".repeat(32); renderSavedResults = () => {};', context);
  const request = context.provider.request, prompts: string[] = [];
  context.provider.request = async (call: { method: string }) => {
    if (call.method === "eth_call" || call.method === "eth_sendTransaction") {
      assert.equal(runInContext("footer.hidden", context), call.method === "eth_call");
      prompts.push(runInContext("status.textContent", context));
    }
    return request(call);
  };
  await runInContext('claim("c".repeat(64))', context);
  assert.equal(runInContext("title.textContent", context), "Allow Aave v3 to use 1 USDC");
  assert.equal(runInContext("status.textContent", context), "Waiting for Ethereum to confirm your token approval. Keep this tab open for the next step.");
  assert.equal(runInContext("footer.hidden && walletNote.hidden", context), true);

  context.request.transaction = { ...evmTransaction, chainId: 1, to: pool, data: "0x617ba037" + [usdc, "f4240", evmTransaction.from, "0"].map(word).join("") };
  approveTestRequest(context, "evm", { approvalActionId: "approval" });
  await runInContext('claim("d".repeat(64))', context);
  assert.equal(runInContext("title.textContent", context), "Supply 1 USDC to Aave v3");
  assert.deepEqual(prompts, ["Review the transaction in MetaMask…", "Checking the transaction with MetaMask…", "Review the transaction in MetaMask…"]);
  assert.match(runInContext('evmConfirmation({chainId: 8453, data: "0x095ea7b3" + "0".repeat(128)})', context), /Base to confirm your allowance reset/);
  assert.match(runInContext('evmConfirmation({chainId: 56, data: "0x"})', context), /BNB Chain to confirm your transaction/);
});

test("the window of a plan waits for its next step, and checks that one as any other", async (t) => {
  const plan = "d".repeat(32), handle = "a".repeat(32), actionId = "b".repeat(64), token = "c".repeat(64);
  const walletAction = (message: string) => ({ kind: "solana", actionRef: { conversationId: "chat" }, data: { expectedAddress: "wallet", message, messageBase64: message === "1" ? "AA==" : "AQ==", send: true } });
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const settled = () => new Promise((resolve) => setTimeout(resolve, 25));
  /** A window whose first request was signed under an approval of the plan. */
  const signedFirst = async (outcome = 'signed.push(data.message); setState("done", "Signed.");') => {
    const cookies = cookieJar();
    const frame = approvalFrame(cookies);
    const approve = async (action: object, goesOn: boolean) => {
      await frame.slid({ handle, actionId, walletId: "phantom", walletAction: action });
      const name = `__Host-softfork.walletApproval.${handle}`;
      if (goesOn) cookies.values.set(name, encodeURIComponent(JSON.stringify({ ...record(cookies, name.slice(7)), plan })));
    };
    const context = walletWindow({}, "", memoryStorage(), true, cookies);
    const signed: string[] = [], claims: string[] = [], looks: (() => void)[] = [];
    let closed = 0;
    context.window.close = () => { closed += 1; };
    let sent = walletAction("1");
    Object.assign(context, { crypto, TextEncoder, Date, signed, setTimeout: (run: () => void) => looks.push(run) });
    context.fetch = async (_: string, { headers }: { headers: Record<string, string> }) => {
      claims.push(headers["X-Softfork-Request"]);
      return { ok: true, json: async () => ({ kind: "sign", walletId: "phantom", resultToken: "f".repeat(64), walletActionId: actionId, walletAction: sent }) };
    };
    runInContext(`renderSavedResults = () => {}; postResult = async () => "Told Softfork.";
      run = () => bindWalletApproval().then(({ data }) => { ${outcome} });`, context);
    await approve(sent, true);
    runInContext(`openRequest({ handle: "${handle}", token: "${token}" })`, context);
    await settled();
    return { approve, claims, frame, looks, signed, closed: () => closed, look: async () => { looks.pop()!(); await settled(); },
      send: (message: string) => { sent = walletAction(message); return sent; }, status: () => runInContext("status.textContent", context) };
  };

  const open = await signedFirst();
  assert.deepEqual([open.signed, open.status(), open.closed()], [["1"], "Waiting for Solana to confirm your transaction. Keep this tab open for the next step.", 0]);
  await open.look();
  assert.equal(open.claims.length, 1, "nothing is claimed while the network confirms");
  await open.approve(open.send("2"), false);
  await open.frame.deliver({ handle: "e".repeat(32), plan, next: { handle, token: "9".repeat(64) } });
  await open.look();
  assert.deepEqual([open.signed, open.claims.at(-1), open.status()], [["1", "2"], "9".repeat(64), "Signed."], "the last step closes the window as before");
  open.looks.pop()!();
  assert.equal(open.closed(), 1);

  const changed = await signedFirst();
  await changed.approve(changed.send("2"), true);
  changed.send("3");
  await changed.frame.deliver({ handle: "e".repeat(32), plan, next: { handle, token } });
  await changed.look();
  assert.deepEqual([changed.signed, changed.status()], [["1"], "Told Softfork."], "a step that differs from its approval is not signed, and nothing waits after it");

  const rejected = await signedFirst('throw { code: 4001 };');
  assert.equal(rejected.status(), "Told Softfork.", "a rejected step ends the wait");

  const stopped = await signedFirst();
  await stopped.frame.deliver({ handle: "e".repeat(32), plan, next: null });
  await stopped.look();
  assert.equal(stopped.status(), "Return to Softfork.");

  // A slide for steps that are all still to be prepared opens the window before the first.
  const early = walletWindow({}, `plan.${plan}`, memoryStorage(), true);
  let linked = "";
  early.location.replace = (url: string) => { linked = url; };
  await runInContext("load()", early);
  assert.equal(linked, `${APP}/api/wallet/link?state=${STATE}`);
  const waits: (() => void)[] = [];
  Object.assign(early, { setTimeout: (run: () => void) => waits.push(run), fetch: () => assert.fail("there is no request yet") });
  early.location.hash = `#link.${STATE}.${ROUTE}`;
  await runInContext("load()", early);
  assert.deepEqual([runInContext("status.textContent", early), waits.length, runInContext("current.route", early)],
    ["Softfork is preparing the first step, then your wallet asks here.", 1, ROUTE]);

  const forgotten = await signedFirst();
  now += 30 * 60_000 + 1;
  await forgotten.look();
  assert.deepEqual([forgotten.status(), forgotten.claims.length], ["Return to Softfork.", 1]);
});

test("a browser that is signed out goes to Softfork's own page for an assistant's request", async () => {
  const asked = "9f3c2a1b4d5e6f70";
  for (const [entry, expected] of [
    [{ request: asked, at: Date.now() }, `${APP}/review/${asked}`],
    [{ request: "/../evil", at: Date.now() }, undefined],
    [{ request: asked, at: Date.now() - 60_000 }, undefined],
  ] as const) {
    const storage = memoryStorage();
    storage.setItem(`softfork.walletLink.${STATE}`, JSON.stringify(entry));
    const context = walletWindow({}, "unlinked", storage);
    let went: string | undefined;
    context.location.replace = (url: string) => { went = url; };
    const loaded = runInContext("load()", context);
    await (expected ? loaded : assert.rejects(loaded, /Sign in to Softfork in this browser/));
    assert.equal(went, expected);
  }
});

test("an unavailable hosted request replaces the loading title and offers a way back", () => {
  const context = walletWindow({}, "a".repeat(64), memoryStorage(), true);
  let returned = "";
  let closed = 0;
  context.location.replace = (path: string) => { returned = path; };
  context.window.close = () => { closed += 1; };
  const back = { hidden: true, onclick: () => {} };
  context.document.querySelector = () => back;
  runInContext('showLoadError(new Error("This wallet request expired."))', context);
  assert.equal(runInContext("title.textContent", context), "Wallet request unavailable");
  assert.equal(back.hidden, false);
  back.onclick();
  assert.equal(closed, 1, "the window Softfork opened closes");
  assert.equal(returned, APP, "one the browser keeps open goes back to Softfork");
});

test("an already opened wallet request points back to the original window and keeps the sign result separate", () => {
  const context = walletWindow({}, "a".repeat(64));
  runInContext("setState = (state, text) => { globalThis.outcome = { state, text }; };", context);
  runInContext('showLoadError(new Error("This wallet request was already opened or expired."))', context);
  assert.match(context.outcome.text, /Finish in the original wallet window/);
  assert.match(context.outcome.text, /return to Softfork to check the result/);
  assert.equal(context.outcome.state, "error");
});

test("a finished request closes its window although Softfork opened it without an opener", () => {
  const context = walletWindow({});
  let closed = 0;
  context.window.close = () => { closed += 1; };
  context.setTimeout = (callback: () => void) => callback();
  runInContext(functionSource(source, "setState"), context);
  runInContext("setState('waiting', 'Waiting'); setState('error', 'Failed');", context);
  assert.equal(closed, 0);
  runInContext("setState('done', 'Signed.')", context);
  assert.equal(closed, 1);
});

for (const flow of ["scan", "connect", "reject"] as const) {
  test(`wallet ${flow} reaches a terminal state in the wallet window`, async (t) => {
    const context = walletWindow({}, "", memoryStorage(), true);
    const back = context.document.createElement("button");
    const querySelector = context.document.querySelector;
    context.document.querySelector = (selector: string) => selector === "#return-to-softfork" ? back : querySelector(selector);
    const posted: unknown[] = [];
    const wallet = { name: "Phantom", solana: { features: {
      "standard:connect": { connect: async () => ({ accounts: [{ address: wcSolana }] }) },
    } } };
    let returned = "";
    context.location.replace = (url: string) => { returned = url; };
    context.window.close = () => {};
    // Keep the tab open as a browser can when the wallet window was opened independently.
    context.setTimeout = () => 1;
    context.fetch = () => assert.fail("the wallet fixture should not make a network request");
    context.recordResult = async (result: unknown) => { posted.push(structuredClone(result)); };
    context.wallet = wallet;
    context.request = { kind: flow === "scan" ? "discover" : "addAccounts" };
    if (flow === "reject") {
      context.request = { kind: "sign", walletId: "phantom", expectedAddress: wcSolana,
        message: "1", messageBase64: "AA==", send: false };
      context.window.phantom = { solana: { isPhantom: true, isConnected: true, publicKey: wcSolana,
        request: async ({ method }: { method: string }) => {
          assert.equal(method, "signTransaction");
          throw Object.assign(new Error("Rejected by the test wallet"), { code: 4001 });
        },
      } };
      approveTestRequest(context, "solana");
    }
    runInContext(`current.session = request; discoverWallets = async () => [wallet];
      pick = async () => ({ item: wallet, chains: ["solana"] }); postResult = recordResult;`, context);
    await runInContext("runAndReport()", context);
    const wallets = [{ id: "phantom", name: "Phantom", icon: undefined, chains: ["solana"] }];
    const linked = [{ chain: "solana", address: wcSolana, wallet: { id: "phantom", name: "Phantom", icon: undefined } }];
    assert.deepEqual(posted, [flow === "reject" ? { ok: false, error: "The request was rejected in the wallet." }
      : { ok: true, wallets, ...(flow === "connect" ? { accounts: linked } : {}) }]);
    assert.equal(runInContext("card.dataset.state", context), flow === "reject" ? "error" : "done");
    await t.test("offers Back to Softfork", () => {
      assert.equal(back.hidden, false);
      back.click();
      assert.equal(returned, APP);
    });
  });
}
