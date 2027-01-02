import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInContext } from "node:vm";
import { functionSource } from "./page-source.ts";
import { OWNER, REFUSED, ROUTE, approvalFrame, approveTestRequest, cookieJar, hyperliquidMessage, memoryStorage, record, source, tradingKeyMessage, walletConnectWindow, walletWindow, wcEvm, wcSession } from "./window.ts";

const AGENT = "0x00000000000000000000000000000000000000a9";

/** A wallet window with a "made" record from the trading-key frame, as `new-key` writes it. */
function tradingKeyWindow(made: Record<string, unknown> | null) {
  const cookies = cookieJar();
  if (made) cookies.values.set(`__Host-softfork.tradingKeyMade.${AGENT}`, encodeURIComponent(JSON.stringify(made)));
  const context = walletWindow({}, "", memoryStorage(), false, cookies);
  runInContext(`current.route = '${ROUTE}';`, context);
  return { context, cookies };
}

test("trading-key approval uses the selected extension and its current network", async () => {
  const address = "0xab5801a7d398351b8be11c439e05c5b3259aec9b";
  const { context, cookies } = tradingKeyWindow({ tradingKey: AGENT, owner: address, madeAt: Date.now() - 60_000 });
  const signature = `0x${"22".repeat(65)}`;
  const methods: string[] = [];
  const typedData = tradingKeyMessage(AGENT);
  context.request = { kind: "signTyped", walletId: "metamask", expectedAddress: address, typedData, summary: "Approve a trading key" };
  context.wallets = [
    { id: "phantom", name: "Phantom", evm: { request: () => assert.fail("Phantom was not selected") } },
    { id: "metamask", name: "MetaMask", evm: { request: async ({ method, params }: { method: string; params: string[] }) => {
      methods.push(method);
      if (method === "eth_requestAccounts") return [address];
      if (method === "eth_chainId") return "0x1";
      if (method === "eth_signTypedData_v4") {
        assert.equal(params[0], address);
        assert.deepEqual(JSON.parse(params[1]), { ...typedData, domain: { ...typedData.domain, chainId: 1 } });
        return signature;
      }
      assert.fail(`Unexpected wallet request ${method}`);
    } } },
  ];
  // Rust answers with the approveAgent request it built, which the window posts to Hyperliquid.
  context.release = { venue: "hyperliquid", body: `{"action":{"agentAddress":"${AGENT}","type":"approveAgent"},"nonce":1,"signature":{"r":"0x1","s":"0x2","v":27}}` };
  const posted: [string, string][] = [];
  context.fetch = async (url: string, options: { body: string }) => {
    posted.push([url, options.body]);
    return { ok: true, status: 200, text: async () => '{"status":"ok","response":{"type":"default"}}' };
  };
  runInContext("current.session = request; discoverWallets = async () => wallets; walletId = (item) => item.id; postResult = async (result) => { globalThis.result = result; return release; };", context);
  await runInContext("signTyped()", context);
  const link = runInContext("summary.children[0].children[0].children[1].children[0]", context);
  assert.equal(link.href, "https://hyperliquid.xyz/");
  assert.equal(link.target, "_blank");
  assert.equal(link.rel, "noopener noreferrer");
  assert.match(link.children[0].src, /^data:image\/png;base64,/);
  assert.equal(link.children[1], "Hyperliquid");
  assert.match(runInContext("walletNote.textContent", context), /agent address.*matches the key address/);
  assert.deepEqual(methods, ["eth_requestAccounts", "eth_chainId", "eth_signTypedData_v4"]);
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), { ok: true, address, signature, chainId: 1, walletId: "metamask" });
  assert.deepEqual(posted, [["https://api.hyperliquid.xyz/exchange", context.release.body]], "the approval goes to Hyperliquid's exchange as Rust built it");
  assert.equal(record(cookies, `softfork.tradingKeyMade.${AGENT}`), null, "a record approves once");
});

test("a trading key is approved only if this browser's or Softfork Desktop's frame made it for this account in the last ten minutes", async () => {
  const owner = "0xab5801a7d398351b8be11c439e05c5b3259aec9b";
  const approval = (...key: Parameters<typeof tradingKeyMessage>) => ({ kind: "signTyped", walletId: "ledger", expectedAddress: owner, summary: "Approve a trading key", typedData: tradingKeyMessage(...key) });
  const fresh = { tradingKey: AGENT, owner, madeAt: Date.now() };
  const refused = /not made on this device for this account/;
  for (const made of [null, { ...fresh, tradingKey: owner }, { ...fresh, owner: "0x1111111111111111111111111111111111111111" }, { ...fresh, madeAt: Date.now() - 10 * 60_000 }, { ...fresh, madeAt: Date.now() + 60_000 }]) {
    const { context } = tradingKeyWindow(made);
    context.request = approval(AGENT);
    // The check comes before every wallet path: Ledger, WalletConnect and extensions alike.
    runInContext("current.session = request; ledgerAccount = async () => { throw new Error('the wallet must not be asked'); };", context);
    await assert.rejects(runInContext("signTyped()", context), refused);
  }
  for (const name of ["softfork-web", `softfork-web valid_until ${Date.now() + 86_400_000}`]) {
    const { context } = tradingKeyWindow(fresh);
    context.request = approval(AGENT, name);
    runInContext("current.session = request;", context);
    await assert.rejects(runInContext("signTyped()", context), /not one Softfork uses/, "a key without an end lasts months");
  }
  // Softfork Desktop's window has the record, and the frame there signs it into the browser's link.
  const { cookies } = tradingKeyWindow(fresh);
  const desktop = approvalFrame(cookies);
  for (const [tradingKey, outcome] of [[AGENT, /asked the wallet/], [`0x${"77".repeat(20)}`, refused]] as const) {
    await desktop.deliver({ handle: "a".repeat(32), desktop: true, tradingKey });
    const { context } = tradingKeyWindow(null);
    Object.assign(context, { request: approval(AGENT), link: desktop.answers.at(-1)!.link, crypto, TextEncoder });
    runInContext("current.session = request; current.linkedApproval = link; ledgerAccount = async () => { throw new Error('asked the wallet'); }; ETHEREUM_APP = {};", context);
    const signing: Promise<unknown> = runInContext("signTyped()", context);
    signing.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.match(JSON.stringify(runInContext("summary.children", context)), new RegExp(`Key address.*Hyperliquid.*${AGENT}.*1 hour without another wallet prompt`), "says what the wallet would sign before it asks whose approval this is");
    runInContext("connectButton.onclick()", context);
    await assert.rejects(signing, outcome);
  }
  // Revoking names the zero address and needs no record.
  const { context } = tradingKeyWindow(null);
  context.request = approval("0x0000000000000000000000000000000000000000");
  context.ETHEREUM_APP = {};
  runInContext("current.session = request; ledgerAccount = async () => { throw new Error('asked the wallet'); };", context);
  await assert.rejects(runInContext("signTyped()", context), /asked the wallet/);

  // A token's own message is never put to a wallet, whichever review it hides behind.
  const { types, ...known } = TRANSFER, action = known.primaryType;
  const refusedMessages: [string, object][] = [
    ["a permit", { ...TRANSFER, primaryType: "Permit", types: { ...types, Permit: [{ name: "spender", type: "address" }] }, domain: { name: "USD Coin", version: "2", chainId: 1 }, message: { spender: AGENT } }],
    ["a permit that calls itself Hyperliquid's", { ...TRANSFER, primaryType: "Permit", types: { ...types, Permit: [{ name: "spender", type: "address" }] }, message: { spender: AGENT } }],
    ["a type in a list, which a wallet may read as its text", { ...TRANSFER, primaryType: ["HyperliquidTransaction:ApproveAgent"] }],
    ["a domain the wallet signs less of", { ...TRANSFER, types: { ...types, EIP712Domain: types.EIP712Domain.slice(0, 1) } }],
    ["another action of Hyperliquid's", { ...TRANSFER, primaryType: "HyperliquidTransaction:Withdraw", types: { ...types, "HyperliquidTransaction:Withdraw": types[action] } }],
    ["a field that is signed but not shown", { ...TRANSFER, types: { ...types, [action]: [...types[action], { name: "note", type: "string" }] }, message: { ...TRANSFER.message, note: "x" } }],
    ["a field that is shown but not signed", { ...TRANSFER, message: { ...TRANSFER.message, note: "x" } }],
  ];
  for (const [what, typedData] of refusedMessages) {
    context.request = { ...context.request, typedData };
    runInContext("current.session = request;", context);
    await assert.rejects(runInContext("signTyped()", context), /not one Softfork uses/, what);
  }
});

test("revoking a trading key explains the zero agent address before signing", async () => {
  const { context } = tradingKeyWindow(null);
  context.request = { kind: "signTyped", walletId: "metamask", expectedAddress: OWNER, typedData: tradingKeyMessage("0x" + "00".repeat(20)) };
  runInContext(`current.session = request;
    orderWallet = async () => ({ item: { evm: { request: async () => '0x1' } }, address: request.expectedAddress });
    requestWalletSigning = async () => { throw new Error('reject revoke'); };`, context);
  await assert.rejects(runInContext("signTyped()", context), /reject revoke/);
  assert.match(runInContext("walletNote.textContent", context), /zero agent address revokes trading access/);
});

const TRANSFER = hyperliquidMessage("UsdClassTransfer", "string hyperliquidChain,string amount,bool toPerp,uint64 nonce", { amount: "10", toPerp: true });

/** A wallet window whose wallet signs on `path`, posting to a Softfork that answers `answer` and a venue that answers `venueReply`. */
async function releasingWindow(path: "extension" | "ledger" | "walletconnect", answer: "release" | "refuse", release: { venue: string; body: string }, venueReply = '{"status":"ok","response":{"type":"default"}}', chainId = 42161) {
  const signature = `0x${"33".repeat(65)}`;
  const walletConnect = path === "walletconnect" ? walletConnectWindow([wcSession("right", [`eip155:42161:${wcEvm}`])], { replies: { eth_signTypedData_v4: signature } }) : null;
  const context = walletConnect?.context ?? walletWindow({});
  const address = path === "walletconnect" ? wcEvm.toLowerCase() : OWNER;
  const walletId = path === "walletconnect" ? await walletConnect!.phantomId() : path === "ledger" ? "ledger" : "metamask";
  context.request = { kind: "signTyped", walletId, expectedAddress: address, typedData: { ...structuredClone(TRANSFER), domain: { ...TRANSFER.domain, chainId } }, summary: "Move 10 USDC to perps", domainSeparator: "0x1", messageHash: "0x2" };
  context.wallets = [{ id: "metamask", name: "MetaMask", evm: { request: async ({ method }: { method: string }) =>
    method === "eth_requestAccounts" ? [OWNER] : method === "eth_chainId" ? "0xa4b1" : signature } }];
  context.ETHEREUM_APP = {};
  context.states = [];
  const posts: { url: string; body: string; headers?: Record<string, string> }[] = [];
  context.fetch = async (url: string, options: { body: string; headers?: Record<string, string> }) => {
    posts.push({ url, body: options.body, headers: options.headers });
    if (url === "/api/wallet/result") {
      return answer === "release"
        ? { ok: true, status: 200, json: async () => ({ release }) }
        : { ok: false, status: 409, text: async () => JSON.stringify({ refused: REFUSED }) };
    }
    return { ok: true, status: 200, text: async () => venueReply };
  };
  // The real transport, which the WalletConnect fixture replaces.
  runInContext(functionSource(source, "postResult"), context);
  runInContext(`current.session = request; current.resultToken = "b".repeat(64); current.route = "${ROUTE}"; discoverWallets = async () => wallets; walletId = (item) => item.id;
    setState = (state, text) => { states.push([state, text]); };
    ledgerAccount = async () => ({ ledger: { ethereumSignHashes: async () => "${signature}", device: { close: async () => {} } }, path: "m/44'/60'/0'/0/0" });`, context);
  approveTestRequest(context, "hyperliquid");
  return { context, posts, sign: () => runInContext("run()", context) as Promise<void> };
}

test("a Ledger signs hashes made here from the message the user approved, not the ones Softfork's server sends", async () => {
  const { value, domain, message } = JSON.parse(readFileSync(new URL("./fixtures/mayan_withdrawal.json", import.meta.url), "utf8"));
  const { context, sign } = await releasingWindow("ledger", "release", { venue: "hyperliquid", body: "{}" });
  const typedData = { ...hyperliquidMessage("SendToEvmWithData", "string hyperliquidChain,string token,string amount,string sourceDex,string destinationRecipient,string addressEncoding,uint32 destinationChainId,uint64 gasLimit,bytes data,uint64 nonce", {}), message: value };
  context.request = { kind: "signTyped", walletId: "ledger", expectedAddress: OWNER, typedData, summary: "Withdraw 10 USDC", domainSeparator: "11".repeat(32), messageHash: "22".repeat(32) };
  approveTestRequest(context, "hyperliquid");
  context.hashes = [];
  runInContext(`ledgerAccount = async () => ({ ledger: { ethereumSignHashes: async (path, ...sent) => { hashes.push(...sent); return "0x${"33".repeat(65)}"; }, device: { close: async () => {} } }, path: "m" });`, context);
  await sign();
  assert.deepEqual([...context.hashes].map((hash) => `0x${hash}`), [domain, message], "what Mayan's own client hashes");
});

test("the wallet window posts exactly the action Rust released, to the venue's fixed address, only after Rust answered", async () => {
  const release = { venue: "hyperliquid", body: '{"action":{"amount":"10","nonce":1,"toPerp":true,"type":"usdClassTransfer"},"nonce":1,"signature":{"r":"0x01","s":"0x02","v":27}}' };
  for (const path of ["extension", "ledger", "walletconnect"] as const) {
    const { context, posts, sign } = await releasingWindow(path, "release", release);
    await sign();
    assert.equal(posts.length, 2, path);
    assert.equal(posts[0].url, "/api/wallet/result", "Rust gets the signature first");
    assert.equal(JSON.parse(posts[0].body).ok, true);
    assert.deepEqual(JSON.parse(JSON.stringify(posts[1])), { url: "https://api.hyperliquid.xyz/exchange", body: release.body, headers: { "Content-Type": "application/json" } }, path);
    assert.deepEqual([...context.states.at(-1)], ["done", "Sent to Hyperliquid. Return to Softfork; it checks that it landed."], "the window closes only after the post");
  }
  // A transfer first signed on Polygon keeps its chain when it is retried, and is still Hyperliquid's.
  const retried = await releasingWindow("ledger", "release", release, undefined, 137);
  await retried.sign();
  assert.deepEqual(retried.posts.map(({ url }) => url), ["/api/wallet/result", "https://api.hyperliquid.xyz/exchange"]);
  const mayan = { venue: "mayan", body: '{"action":{"amount":"10.0"},"signature":"0x11"}' };
  const { posts, sign } = await releasingWindow("extension", "release", mayan, '{"orderId":"HCS_WITHDRAW_0x1"}');
  await sign();
  assert.deepEqual(posts.map(({ url, body }) => [url, body]).at(-1), ["https://explorer-api.mayan.finance/v3/submit/hc-withdraw", mayan.body]);
});

test("a refusal from Rust posts nothing to the venue, and the venue's answer goes nowhere but the window", async () => {
  const release = { venue: "hyperliquid", body: "{}" };
  for (const path of ["extension", "ledger", "walletconnect"] as const) {
    const { context, posts, sign } = await releasingWindow(path, "refuse", release);
    await assert.rejects(sign(), (error: Error) => error.message === REFUSED, path);
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result"], `${path}: nothing is posted to Hyperliquid`);
    assert.ok(!context.states.some(([state]: [string]) => state === "done"));
  }
  for (const unreachable of [false, true]) {
    const { context, posts, sign } = await releasingWindow("extension", "release", release, '{"status":"err","response":"Insufficient balance for transfer"}');
    if (unreachable) context.fetch = async (url: string, options: { body: string }) => {
      posts.push({ url, body: options.body });
      if (url === "/api/wallet/result") return { ok: true, status: 200, json: async () => ({ release }) };
      throw new TypeError("Failed to fetch");
    };
    await sign();
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", "https://api.hyperliquid.xyz/exchange"], "Rust is never told what the venue said");
    assert.deepEqual([...context.states.at(-1)], ["error", unreachable
      ? "Could not reach Hyperliquid. Return to Softfork; it checks whether the action landed."
      : 'Hyperliquid answered: "Insufficient balance for transfer". Return to Softfork; it checks whether the action landed.']);
  }
  for (const unusable of [undefined, { venue: "evil", body: "{}" }, { venue: "hyperliquid", body: {} }]) {
    const { context, posts } = await releasingWindow("extension", "release", release);
    context.unusable = unusable;
    await runInContext("postRelease(unusable)", context);
    assert.deepEqual(posts.map(({ url }) => url), [], "only Rust's release for a fixed venue is posted");
    assert.deepEqual(JSON.parse(JSON.stringify(context.states)), [["error", "Softfork did not hand this window the signed action. Return to Softfork to see why."]]);
  }
});
