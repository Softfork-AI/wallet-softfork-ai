import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInContext } from "node:vm";
import bs58 from "bs58";
import { ROUTE, STATE, alephiumTransfer, approvalFrame, approveTestRequest, bitcoinAccount, cookieJar, evmAddress, evmTransaction, memoryStorage, nativeBitcoinAddress, walletWindow } from "./window.ts";

/** The wallet window for a reviewed request whose action Rust sends as `walletAction`. */
function approvalWindow(cookies: ReturnType<typeof cookieJar>, walletAction: unknown) {
  const context = walletWindow({}, "", memoryStorage(), false, cookies);
  Object.assign(context, { crypto, TextEncoder });
  context.request = { kind: "submitEvmTransaction", walletId: "metamask", walletActionId: "b".repeat(64), walletAction };
  runInContext(`current.session = request; current.route = "${ROUTE}";`, context);
  return context;
}

test("an approval is taken once, and only the reviewed action matches it", async () => {
  const cookies = cookieJar();
  const handle = "a".repeat(32);
  const walletAction = { kind: "solana", actionRef: { conversationId: "chat" }, data: { to: "0x1", value: "0x0" } };
  const data = { handle, actionId: "b".repeat(64), walletId: "metamask", walletAction };
  const frame = approvalFrame(cookies);
  await frame.slid(data);
  assert.equal(frame.answers.at(-1)!.handle, handle);
  assert.ok(!cookies.cookie.includes("0x1"), "the action crosses only as its digest");

  // Rust's copy of the action, its keys in another order, is the approved one.
  const sent = { data: { value: "0x0", to: "0x1" }, actionRef: { conversationId: "chat" }, kind: "solana" };
  const approval = await runInContext(`takeWalletApproval("${handle}")`, approvalWindow(cookies, sent));
  assert.deepEqual(JSON.parse(JSON.stringify(approval)), { actionId: data.actionId, walletId: "metamask", walletAction: sent, handle });
  await assert.rejects(runInContext(`takeWalletApproval("${handle}")`, approvalWindow(cookies, sent)), /approval expired or is unavailable/, "taken once");

  await approvalFrame(cookies).slid(data);
  const changed = await runInContext(`takeWalletApproval("${handle}")`, approvalWindow(cookies, { ...walletAction, data: { to: "0x2", value: "0x0" } }));
  assert.equal(changed.walletAction, null, "another action does not match the approval");

  const intent = { kind: "evm", operation: "checked_call", call: { operation: "token_approve" } };
  await approvalFrame(cookies).slid({ ...data, intent });
  const terms = await runInContext(`takeWalletApproval("${handle}")`, approvalWindow(cookies, sent));
  assert.deepEqual(JSON.parse(JSON.stringify(terms.intent)), intent, "the terms the review showed reach the window");
});

test("an approval from Softfork Desktop counts once, and only from the Desktop this browser's person said is theirs", async (t) => {
  const handle = "a".repeat(32), token = "c".repeat(64), actionId = "b".repeat(64);
  const { transaction: message } = JSON.parse(readFileSync(new URL("./fixtures/transfer_shapes.json", import.meta.url), "utf8"))[0];
  const walletAction = { kind: "solana", actionRef: { conversationId: "chat" }, data: { message, messageBase64: Buffer.from(bs58.decode(message)).toString("base64") } };
  const approved = { actionId, walletId: "metamask", walletAction, handle };
  const desktop = cookieJar(), browser = memoryStorage();
  // The clock moves on by itself between two approvals.
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  // A new frame each time, as after a restart: only this host's cookies are still there.
  const slid = async (cookies = desktop) => {
    now += 1_000;
    const frame = approvalFrame(cookies);
    await frame.slid({ handle, desktop: true, actionId, walletId: "metamask", walletAction });
    return frame.answers.at(-1)!.link!;
  };
  /** Opens the wallet window from a link with `approval` in it. */
  const open = async (approval: object) => {
    const start = walletWindow({}, `${token}.${handle}.${Buffer.from(encodeURIComponent(JSON.stringify(approval))).toString("base64url")}`, browser);
    Object.assign(start, { Date });
    start.location.replace = () => {};
    await assert.rejects(runInContext("load()", start), /Start this request again in Softfork Desktop/, "only a link another app opened brings an approval");
    start.location.pathname = "/desktop";
    await runInContext("load()", start);
    const context = walletWindow({}, `link.${STATE}.${ROUTE}`, browser);
    Object.assign(context, { crypto, TextEncoder, Date });
    context.claimed = { kind: "submitEvmTransaction", walletId: "metamask", walletActionId: actionId, walletAction };
    runInContext("claim = async () => { current.session = claimed; };", context);
    await runInContext("load()", context);
    const taking: Promise<unknown> = runInContext(`takeWalletApproval("${handle}")`, context);
    taking.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 25));
    return { taking: taking.then((taken) => JSON.parse(JSON.stringify(taken))), asks: runInContext("connectButton.textContent", context) === "Yes, continue", yes: () => runInContext("connectButton.onclick()", context) };
  };
  const unavailable = /approval expired or is unavailable/;

  const link = await slid();
  const first = await open(link);
  assert.ok(first.asks);
  assert.equal(browser.getItem("softfork.desktop"), null, "nothing is trusted before the person says so");
  const twin = await open(link);
  first.yes();
  assert.deepEqual(await first.taking, approved);
  twin.yes();
  await assert.rejects(twin.taking, unavailable, "taken in another window while this one asked");

  const next = await open(await slid());
  assert.deepEqual([next.asks, await next.taking], [false, approved], "asked once");
  await assert.rejects((await open(link)).taking, unavailable, "a link works once");
  const { terms, ...signed } = await slid() as { terms: string };
  await assert.rejects((await open({ ...signed, terms: terms.replace("metamask", "ledger") })).taking, unavailable, "changed after it was signed");
  const late = await slid();
  now += 121_000;
  await assert.rejects((await open(late)).taking, unavailable, "too old");
  const forged = await open(await slid(cookieJar()));
  assert.ok(forged.asks, "another key asks the person again");
});

test("a moved signing payload or a missing approval cannot reach a wallet on any chain", async () => {
  const requests = [
    ["evm", { kind: "submitEvmTransaction", transaction: evmTransaction }, "gasLimit", "0x77777"],
    ["solana", { kind: "sign", expectedAddress: "account", message: "1", messageBase64: "AA==", send: false }, "message", "2"],
    ["bitcoin", { kind: "signBitcoin", expectedAddress: nativeBitcoinAddress, publicKey: "", keyType: "p2wpkh",
      recipient: bitcoinAccount.address, amountSats: "1500", feeSats: "141", psbt: "cHNidP8=", inputIndexes: [0] }, "psbt", "AAAA"],
    ["alephium", alephiumTransfer, "params", { ...alephiumTransfer.params, gasAmount: 50_000 }],
    ["alephium", alephiumTransfer, "unsignedTxs", ["0000cd", ...alephiumTransfer.unsignedTxs]],
    ["hyperliquid", { kind: "signTyped", expectedAddress: evmAddress,
      typedData: { primaryType: "HyperliquidTransaction:UsdClassTransfer", message: { amount: "10" } },
      domainSeparator: "0x1", messageHash: "0x2" }, "typedData", { message: { amount: "100" } }],
  ] as const;
  for (const [kind, request, field, changed] of requests) {
    const context = walletWindow({});
    context.request = { walletId: "metamask", ...request };
    runInContext("current.session = request; discoverWallets = () => { throw new Error('called a wallet'); };", context);
    await assert.rejects(runInContext("run()", context), /approval/, kind);
    approveTestRequest(context, kind);
    context.request.walletAction.data[field] = changed;
    await assert.rejects(runInContext("run()", context), /approval/, kind);
  }
});
