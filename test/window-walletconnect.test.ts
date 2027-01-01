import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { ComputeBudgetProgram, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { SOLANA_GENESIS, WALLET, approveTestRequest, evmTransaction, phantomPeer, tradingKeyMessage, walletConnectWindow, walletWindow, wcEvm, wcKeypair, wcSession, wcSolana } from "./window.ts";

const SOLANA_LEGACY = "solana:4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZ";

test("WalletConnect asks for its methods on Ethereum, BNB Chain, Arbitrum, Polygon, Base and Solana mainnet", async () => {
  const { context, calls } = walletConnectWindow([], { approve: () => wcSession("new", [`eip155:1:${wcEvm}`]) });
  runInContext("current.session = { kind: 'addAccounts' }", context);
  await runInContext("addWalletConnectAccounts(['evm'], [])", context);
  assert.deepEqual(calls.init, [{ projectId: "fdfe94fe858bcd40d1640b9c8a3eb833", telemetryEnabled: false,
    metadata: { name: "Softfork", description: "Self-custodial DeFi app", url: WALLET, icons: [] } }]);
  assert.equal(JSON.stringify(runInContext("walletConnect.engine.getTVFParams()", context)), "{}", "no method, chain or contract in plain text to the relay");
  assert.deepEqual(calls.connect, [{ optionalNamespaces: {
    eip155: { chains: ["eip155:1", "eip155:56", "eip155:42161", "eip155:137", "eip155:8453"], methods: ["eth_sendTransaction", "eth_signTypedData_v4"], events: [] },
    solana: { chains: [SOLANA_GENESIS, SOLANA_LEGACY], methods: ["solana_signTransaction", "solana_signAndSendTransaction"], events: [] },
  } }], "sending only for a wallet Softfork asks to send, and no deprecated requiredNamespaces");
  assert.deepEqual(calls.qr, ["wc:topic@2?relay-protocol=irn&symKey=key"]);
  assert.equal(runInContext("walletConnectQr.src", context), "data:image/gif;base64,R0lGODlh");
  assert.equal(runInContext("walletConnectQr.hidden", context), true, "the code goes away once the wallet answers");
});

test("WalletConnect accounts are one per chain and address, from approved mainnet chains only", () => {
  const { context } = walletConnectWindow([]);
  context.wcSession = wcSession("t", [
    `eip155:1:${wcEvm}`, `eip155:56:${wcEvm.toLowerCase()}`, `eip155:42161:${wcEvm}`, "eip155:10:0x2222222222222222222222222222222222222222",
    `${SOLANA_GENESIS}:${wcSolana}`, `${SOLANA_LEGACY}:${wcSolana}`, `${SOLANA_LEGACY}:${new PublicKey(new Uint8Array(32).fill(2)).toBase58()}`,
    "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1:" + wcSolana, "eip155:1:0x123", `${SOLANA_GENESIS}:0OIl`,
  ]);
  const accounts = (chains: string[]) => JSON.parse(JSON.stringify(runInContext(`walletConnectAccounts(wcSession, ${JSON.stringify(chains)}, { id: "w", name: "W" })`, context)));
  assert.deepEqual(accounts(["solana", "evm"]).map((account: { chain: string; address: string }) => [account.chain, account.address]), [
    ["evm", wcEvm], ["solana", wcSolana], ["solana", new PublicKey(new Uint8Array(32).fill(2)).toBase58()],
  ]);
  assert.deepEqual(accounts(["evm"]).map((account: { chain: string }) => account.chain), ["evm"]);
  context.many = wcSession("t", Array.from({ length: 10 }, (_, index) => `eip155:1:0x${String(index).repeat(40)}`));
  assert.equal(runInContext("walletConnectAccounts(many, ['evm'], null).length", context), 8, "Rust takes at most eight accounts per add");
});

test("WalletConnect scans beyond one confirmation batch and reports chains the wallet omitted", async () => {
  const addresses = Array.from({ length: 10 }, (_, index) => `eip155:1:0x${String(index).repeat(40)}`);
  addresses.push(`eip155:11155111:0x${"1".repeat(40)}`, `eip155:11155111:${wcEvm}`);
  const { context, calls } = walletConnectWindow([], { approve: () => wcSession("new", addresses) });
  await runInContext("current.session = { kind: 'addAccounts', scan: true }; addWalletConnectAccounts(['evm', 'solana'], [])", context);
  assert.equal(context.result.accounts.length, 10);
  assert.deepEqual(Array.from(context.result.failedChains), ["solana"]);
  await runInContext("addWalletConnectAccounts(['evm'], [])", context);
  assert.deepEqual(Array.from(context.result.failedChains), []);
  assert.deepEqual(Object.keys((calls.connect[1] as { optionalNamespaces: object }).optionalNamespaces), ["eip155"]);
});

test("a WalletConnect wallet's id is stable per app and never names it; its name says how it connects", async () => {
  const { context } = walletConnectWindow([]);
  const id = (peer: unknown) => { context.peer = peer; return runInContext("walletConnectId(peer)", context) as Promise<string>; };
  const phantom = await id(phantomPeer);
  assert.match(phantom, /^walletconnect:[0-9a-f]{16}$/);
  assert.doesNotMatch(phantom, /phantom/i, "App.tsx must never take it for Phantom");
  assert.equal(phantom, "walletconnect:c8402c2cb81bebef", "Rust's PHANTOM_WALLETCONNECT, which is never asked to send");
  assert.equal(await id({ ...phantomPeer, name: "Phantom Wallet", description: "a new session" }), phantom, "a new session of the same app keeps its id");
  assert.notEqual(await id({ ...phantomPeer, url: "https://rainbow.me" }), phantom);
  const name = (metadata: unknown) => { context.metadata = metadata; return runInContext("walletConnectName(metadata)", context) as string; };
  assert.equal(name(phantomPeer), "Phantom via WalletConnect");
  assert.equal(name({ name: "‮MetaMask\u0000\n" }), "MetaMask via WalletConnect", "no control or direction characters");
  assert.equal(name({}), "Wallet via WalletConnect");
  for (const long of ["A wallet with a very long marketing name", "钱包".repeat(20), "🦊".repeat(30)]) {
    const shown = name({ name: long });
    assert.ok(shown.endsWith(" via WalletConnect") && new TextEncoder().encode(shown).length <= 40, shown);
  }
});

test("WalletConnect writes a signature-only reply into the staged transaction's slot and passes a full one through", async () => {
  const transaction = new Transaction({ feePayer: wcKeypair.publicKey, recentBlockhash: bs58.encode(new Uint8Array(32).fill(99)) })
    .add(SystemProgram.transfer({ fromPubkey: wcKeypair.publicKey, toPubkey: new PublicKey(new Uint8Array(32).fill(2)), lamports: 1000 }));
  const staged = Buffer.from(transaction.serialize({ requireAllSignatures: false })).toString("base64");
  transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }));
  const priced = Buffer.from(transaction.serialize({ requireAllSignatures: false })).toString("base64");
  transaction.sign(wcKeypair);
  const signed = Buffer.from(transaction.serialize()).toString("base64");
  const signature = bs58.encode(transaction.signature!);
  const legacyOnly = wcSession("legacy", [`${SOLANA_LEGACY}:${wcSolana}`]);
  for (const [reply, expected] of [[{ signature }, signed], [{ signature, transaction: "AQID" }, "AQID"]] as const) {
    const { context, calls, phantomId } = walletConnectWindow([legacyOnly], { replies: { solana_signTransaction: reply } });
    context.request = { kind: "sign", walletId: await phantomId(), expectedAddress: wcSolana, messageBase64: staged };
    runInContext("current.session = request", context);
    assert.deepEqual(JSON.parse(JSON.stringify(await runInContext("signWithWalletConnect()", context))), { publicKey: wcSolana, signedTransaction: expected, walletId: await phantomId() });
    assert.deepEqual(calls.request, [{ topic: "legacy", chainId: SOLANA_LEGACY, expiry: 300, request: { method: "solana_signTransaction", params: { transaction: priced, pubkey: wcSolana } } }]);
  }
  for (const bad of [{}, { signature: "not base58 0OIl" }, { signature: bs58.encode(new Uint8Array(63)) }]) {
    const { context, phantomId } = walletConnectWindow([legacyOnly], { replies: { solana_signTransaction: bad } });
    context.request = { kind: "sign", walletId: await phantomId(), expectedAddress: wcSolana, messageBase64: staged };
    runInContext("current.session = request", context);
    await assert.rejects(runInContext("signWithWalletConnect()", context), /invalid signature/);
  }
});

test("a WalletConnect request goes to a live session of the account's wallet that holds the address on that chain", async () => {
  const other = { name: "Rainbow", url: "https://rainbow.me", description: "", icons: [] };
  const sessions = [
    wcSession("expired", [`${SOLANA_GENESIS}:${wcSolana}`], { expiry: 1 }),
    wcSession("other wallet", [`${SOLANA_GENESIS}:${wcSolana}`], { peer: other }),
    wcSession("no signing", [`${SOLANA_GENESIS}:${wcSolana}`], { solanaMethods: [] }),
    wcSession("other address", [`${SOLANA_GENESIS}:${new PublicKey(new Uint8Array(32).fill(2)).toBase58()}`]),
    wcSession("right", [`eip155:42161:${wcEvm}`, `${SOLANA_GENESIS}:${wcSolana}`]),
  ];
  const { context, phantomId } = walletConnectWindow(sessions);
  context.request = { walletId: await phantomId(), expectedAddress: wcSolana };
  runInContext("current.session = request", context);
  const found = await runInContext("walletConnectFor(WALLETCONNECT_CHAINS.solana, 'solana_signTransaction')", context);
  assert.deepEqual([found.wcSession.topic, found.chainId, found.address], ["right", SOLANA_GENESIS, wcSolana]);
  context.request.expectedAddress = wcEvm.toLowerCase();
  const evm = await runInContext("walletConnectFor(['eip155:42161'], 'eth_signTypedData_v4')", context);
  assert.deepEqual([evm.wcSession.topic, evm.chainId, evm.address], ["right", "eip155:42161", wcEvm], "EVM matches in any case and keeps the wallet's spelling");
});

test("without a live session the QR code reconnects, and only the chosen wallet approving the exact address continues", async () => {
  for (const [approved, chosen, expected] of [
    [wcSolana, true, null],
    [new PublicKey(new Uint8Array(32).fill(2)).toBase58(), true, /did not approve the account this action was prepared for/],
    [wcSolana, false, /is not the wallet chosen to sign this action/],
  ] as const) {
    const { context, calls, phantomId } = walletConnectWindow([], { approve: () => wcSession("new", [`${SOLANA_GENESIS}:${approved}`]) });
    context.request = { walletId: chosen ? await phantomId() : "walletconnect:0123456789abcdef", expectedAddress: wcSolana };
    runInContext("current.session = request", context);
    const found = runInContext("walletConnectFor(WALLETCONNECT_CHAINS.solana, 'solana_signTransaction')", context);
    if (!expected) assert.deepEqual([(await found).wcSession.topic, (await found).walletId], ["new", await phantomId()]);
    else await assert.rejects(found, expected);
    assert.equal(calls.connect.length, 1);
  }
});

test("WalletConnect typed data is signed on Arbitrum One with the wallet's address, as the extension path sends it", async () => {
  const signature = `0x${"11".repeat(65)}`;
  const { context, calls, phantomId } = walletConnectWindow([wcSession("right", [`eip155:42161:${wcEvm}`])], { replies: { eth_signTypedData_v4: signature } });
  const typedData = tradingKeyMessage(`0x${"0".repeat(40)}`);
  context.request = { kind: "signTyped", walletId: await phantomId(), expectedAddress: wcEvm.toLowerCase(), typedData, summary: "Approve a trading key" };
  runInContext("current.session = request; discoverWallets = async () => { throw new Error('no extension is looked up'); }", context);
  await runInContext("signTyped()", context);
  assert.equal(calls.request.length, 1);
  const [sent] = calls.request;
  assert.deepEqual([sent.topic, sent.chainId, sent.expiry, sent.request.method], ["right", "eip155:42161", 300, "eth_signTypedData_v4"]);
  assert.deepEqual(sent.request.params, [wcEvm, JSON.stringify({ ...typedData, domain: { ...typedData.domain, chainId: 42161 } })]);
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), { ok: true, address: wcEvm.toLowerCase(), signature, chainId: 42161, walletId: await phantomId() });
});

test("WalletConnect EVM transactions keep the extension path's checks and go only to the network the review names", async () => {
  const hash = `0x${"AB".repeat(32)}`;
  const sessions = [wcSession("right", [`eip155:56:${wcEvm}`, `eip155:42161:${wcEvm}`])];
  const { context, calls, phantomId } = walletConnectWindow(sessions, { replies: { eth_sendTransaction: hash } });
  const walletId = await phantomId();
  const transaction = { ...evmTransaction, from: wcEvm.toLowerCase() };
  context.request = { kind: "submitEvmTransaction", walletId, expectedAddress: wcEvm.toLowerCase(), transaction, summary: "Bridge 1 ALPH" };
  runInContext("current.session = request", context);
  await runInContext("submitEvmTransaction()", context);
  assert.deepEqual(calls.request, [{ topic: "right", chainId: "eip155:56", expiry: 300, request: { method: "eth_sendTransaction", params: [
    { from: wcEvm, to: evmTransaction.to, data: evmTransaction.data, value: "0x0", chainId: "0x38", gas: "0x186a0", gasPrice: "0x3b9aca00" },
  ] } }]);
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), { ok: true, address: wcEvm.toLowerCase(), chainId: 56, txHash: hash.toLowerCase(), submissionAttempted: true, walletId });
  for (const mutation of [{ chainId: 42161 }, { gasLimit: "0x0" }, { arbitrary: "unverified" }]) {
    const { context, calls } = walletConnectWindow(sessions, { replies: { eth_sendTransaction: hash } });
    context.request = { kind: "submitEvmTransaction", walletId, expectedAddress: wcEvm.toLowerCase(), transaction: { ...transaction, ...mutation }, summary: "Bridge 1 ALPH" };
    runInContext("current.session = request", context);
    await assert.rejects(runInContext("submitEvmTransaction()", context), /invalid EVM transaction/);
    assert.equal(calls.init.length + calls.request.length, 0, "refused before WalletConnect is even started");
  }
});

test("a WalletConnect rejection (5000) reads like an extension's (4001), and the relay is let go once the request settles", async () => {
  for (const code of [4001, 5000]) {
    assert.equal(runInContext("errorMessage(error)", Object.assign(walletWindow({}), { error: { code, message: "User rejected." } })), "The request was rejected in the wallet.");
  }
  const { context, calls, phantomId } = walletConnectWindow([wcSession("right", [`eip155:56:${wcEvm}`])], { replies: { eth_sendTransaction: { code: 5000, message: "User rejected." } } });
  context.request = { kind: "submitEvmTransaction", walletId: await phantomId(), expectedAddress: wcEvm.toLowerCase(),
    transaction: { ...evmTransaction, from: wcEvm.toLowerCase() }, summary: "Bridge 1 ALPH" };
  approveTestRequest(context, "evm");
  await runInContext("runAndReport()", context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), { ok: false, error: "The request was rejected in the wallet.", submissionAttempted: true, walletRejected: true });
  assert.deepEqual([calls.stopped, calls.closed], [1, 1]);
});
