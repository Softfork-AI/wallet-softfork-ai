import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInContext } from "node:vm";
import { ComputeBudgetProgram, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { base58 } from "../src/bytes.ts";
import { signedTransaction, transactionMessage } from "../src/ledger.ts";
import { functionSource } from "./page-source.ts";
import { REFUSED, ROUTE, SOLANA_GENESIS, approveTestRequest, source, walletConnectWindow, walletWindow, wcKeypair, wcSession, wcSolana } from "./window.ts";

test("Solana swap handoff preserves exact amounts and uses only local marks and known destinations", () => {
  const context = walletWindow({});
  const explorer = "https://explorer.solana.com";
  context.text = "Swap 0.01 SOL for at least 0.594718 USDC on Jupiter Swap";
  runInContext('current.session = {kind: "sign"}; showSummary(text)', context);
  const links = runInContext("summary.children[0].children.flatMap(row => row.children[1].children.filter(link => link.href))", context);
  assert.deepEqual(Array.from(links, (link: any) => [link.children[1], link.href]), [
    ["0.01 SOL", explorer], ["0.594718 USDC or more", `${explorer}/address/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`],
    ["Jupiter Swap", "https://jup.ag/"], ["Solana", explorer],
  ]);
  for (const link of links) {
    assert.equal(link.rel, "noopener noreferrer");
    const icon = link.children[0].src;
    if (!icon.startsWith("data:image/")) assert.ok(readFileSync(new URL("../site" + icon, import.meta.url)).length > 0);
  }
  for (const text of [context.text + " via someone else", context.text.replace("0.01", "0..01"), context.text.replace("SOL", "Unknown"),
    context.text.replace("Jupiter Swap", "https://example.com/"), context.text.replace("Jupiter Swap", "constructor")]) {
    context.text = text;
    runInContext("showSummary(text)", context);
    assert.equal(runInContext("summary.textContent", context), text);
    assert.equal(runInContext("summary.children.length", context), 0);
  }
});

test("a Phantom account other than the one selected in Phantom signs through the Wallet Standard", async () => {
  const context = walletWindow({});
  const selected = new PublicKey(new Uint8Array(32).fill(2)).toBase58();
  const calls: string[] = [];
  const unsigned = new Transaction({ feePayer: wcKeypair.publicKey, recentBlockhash: bs58.encode(new Uint8Array(32).fill(99)) })
    .add(SystemProgram.transfer({ fromPubkey: wcKeypair.publicKey, toPubkey: new PublicKey(selected), lamports: 1000 })).serialize({ requireAllSignatures: false });
  context.transactionMessage = transactionMessage;
  context.window.phantom = { solana: { isPhantom: true, isConnected: true, publicKey: selected,
    request: async () => { calls.push("phantom direct"); throw new Error("the selected account must not sign"); } } };
  context.standardPhantom = { name: "Phantom", features: {
    "standard:connect": { connect: async () => ({ accounts: [{ address: selected }, { address: wcSolana }] }) },
    "solana:signTransaction": { signTransaction: async ({ account }: { account: { address: string } }) => { calls.push(`standard ${account.address}`); return [{ signedTransaction: new Uint8Array([1, 2, 3]) }]; } },
  } };
  context.request = { kind: "sign", walletId: "phantom", expectedAddress: wcSolana, message: "unused", messageBase64: unsigned.toString("base64") };
  runInContext("current.session = request; discoverWallets = async () => [{ name: 'Phantom', solana: standardPhantom }]; postResult = async (result) => { globalThis.result = result; };", context);
  await runInContext("signWithPhantom()", context);
  assert.deepEqual(calls, [`standard ${wcSolana}`]);
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), { ok: true, publicKey: wcSolana, signedTransaction: "AQID", walletId: "phantom" });
});

const SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const PUBLICNODE_RPC = "https://solana-rpc.publicnode.com";

test("a wallet gets one bounded price without changing the reviewed swap", () => {
  const context = walletWindow({});
  context.transactionMessage = transactionMessage;
  const price = runInContext("pricedTransaction", context);
  const swaps = JSON.parse(readFileSync(new URL("./fixtures/swap_shapes.json", import.meta.url), "utf8"));
  for (const swap of swaps) {
    const bytes = bs58.decode(swap.transaction);
    const before = Transaction.from(bytes), priced = price(bytes), after = Transaction.from(priced);
    assert.deepEqual(after.instructions, [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }), ...before.instructions]);
    assert.deepEqual(after.feePayer, before.feePayer);
    assert.equal(after.recentBlockhash, before.recentBlockhash);
    assert.equal(bs58.encode(bytes), swap.transaction);
    assert.equal(price(priced), priced);
  }
});

/** What Rust releases: its own copy of the checked transaction, which the window posts as is. */
const SOLANA_RELEASED = Buffer.from("the signed transaction Rust checked and saved").toString("base64");

const SENT_TO_SOLANA = "Sent to Solana. Return to Softfork; it checks that it landed.";
type SolanaPath = "phantom" | "phantom other account" | "wallet standard" | "ledger" | "walletconnect";
type RpcAnswer = { ok: boolean; status: number; body: string } | "unreachable";

/** What a wallet that sent the transaction reports: its signature. */
const SENT = new Uint8Array(64).fill(7);

/** Whether Softfork lets the wallet send (`asked`), whether the wallet or its WalletConnect session
 * offers sending (`offered`), and what it throws when asked to send. */
type Sending = { asked: boolean; offered: boolean; throws?: unknown };

/** A Solana signing window with the real transport: the wallet on `path` signs a transfer from
 * `wcSolana`, or sends it as `sending` says, Softfork answers `answer`, and Solana's RPC and
 * PublicNode's answer as `rpc` says, each taking the transaction unless told otherwise. */
async function solanaReleasingWindow(path: SolanaPath, answer: "release" | "refuse", rpc: { solana?: RpcAnswer; publicnode?: RpcAnswer } = {},
  sending: Sending = { asked: false, offered: false }) {
  const transaction = new Transaction({ feePayer: wcKeypair.publicKey, recentBlockhash: bs58.encode(new Uint8Array(32).fill(99)) })
    .add(SystemProgram.transfer({ fromPubkey: wcKeypair.publicKey, toPubkey: new PublicKey(new Uint8Array(32).fill(2)), lamports: 1000 }));
  const unsigned = transaction.serialize({ requireAllSignatures: false });
  // A wallet that signs gets an explicit price instead of adding its own after review. A Ledger adds none.
  if (path !== "ledger" && !(sending.asked && sending.offered)) {
    transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }));
  }
  const priced = transaction.serialize({ requireAllSignatures: false });
  transaction.sign(wcKeypair);
  const signed = Buffer.from(transaction.serialize()).toString("base64");
  const signature = Uint8Array.from(transaction.signature!);
  const walletConnect = path === "walletconnect"
    ? walletConnectWindow([wcSession("right", [`${SOLANA_GENESIS}:${wcSolana}`], { solanaMethods: sending.offered ? ["solana_signTransaction", "solana_signAndSendTransaction"] : undefined })],
      { replies: { solana_signTransaction: { signature: bs58.encode(signature) }, solana_signAndSendTransaction: sending.throws ?? { signature: bs58.encode(SENT) } } }) : null;
  const context = walletConnect?.context ?? walletWindow({});
  const walletId = walletConnect ? await walletConnect.phantomId() : path === "ledger" ? "ledger" : path === "wallet standard" ? "solflare" : "phantom";
  context.request = { kind: "sign", walletId, expectedAddress: wcSolana, message: bs58.encode(unsigned), messageBase64: Buffer.from(unsigned).toString("base64"), summary: "Send 0.000001 SOL", send: sending.asked };
  const signTransaction = async ({ account, chain, transaction: bytes }: { account: { address: string }; chain: string; transaction: Uint8Array }) => {
    assert.equal(account.address, wcSolana);
    assert.equal(chain, "solana:mainnet");
    assert.notEqual(walletId, "solflare", "Solflare must not get a transaction it can reprice");
    assert.deepEqual(Buffer.from(bytes), priced);
    return [{ signedTransaction: transaction.serialize() }];
  };
  const sent: unknown[] = [];
  const signAndSendTransaction = async (input: { account: { address: string }; chain: string; transaction: Uint8Array; options: unknown }) => {
    sent.push({ account: input.account.address, chain: input.chain, transaction: Buffer.from(input.transaction).toString("base64"), options: input.options });
    if (sending.throws) throw sending.throws;
    return [{ signature: SENT }];
  };
  const standard = (name: string) => ({ name, solana: { features: {
    "standard:connect": { connect: async () => ({ accounts: [{ address: new PublicKey(new Uint8Array(32).fill(3)).toBase58() }, { address: wcSolana }] }) },
    "solana:signTransaction": { signTransaction },
    ...(sending.offered ? { "solana:signAndSendTransaction": { signAndSendTransaction } } : {}),
  } } });
  context.wallets = [standard(path === "wallet standard" ? "Solflare" : "Phantom")];
  context.window.solflare = { isSolflare: true, publicKey: wcKeypair.publicKey,
    request: async (call: unknown) => {
      assert.equal(walletId, "solflare");
      assert.deepEqual(JSON.parse(JSON.stringify(call)), {
        method: "signTransaction", params: { message: bs58.encode(transaction.serializeMessage()) },
      });
      return { publicKey: wcSolana, signature: bs58.encode(signature) };
    } };
  const selected = path === "phantom" ? wcSolana : new PublicKey(new Uint8Array(32).fill(3)).toBase58();
  context.window.phantom = { solana: { isPhantom: true, isConnected: true, publicKey: selected, request: async ({ method, params }: { method: string; params: { message: string } }) => {
    assert.equal(method, "signTransaction", "Phantom only signs");
    assert.equal(params.message, bs58.encode(priced));
    return { serialize: () => transaction.serialize() };
  } } };
  context.SOLANA_APP = {};
  context.base58 = base58;
  context.signedTransaction = signedTransaction;
  context.transactionMessage = transactionMessage;
  context.ledgerSign = async function (this: { solanaSign: unknown }, path: string, message: Uint8Array) {
    assert.equal(this.solanaSign, context.ledgerSign);
    assert.equal(path, "m/44'/501'/0'/0'");
    assert.deepEqual(Uint8Array.from(message), Uint8Array.from(transaction.serializeMessage()));
    return signature;
  };
  context.states = [];
  const posts: { url: string; body: string; headers?: Record<string, string> }[] = [];
  context.fetch = async (url: string, options: { body: string; headers?: Record<string, string> }) => {
    posts.push({ url, body: options.body, headers: options.headers });
    if (url === "/api/wallet/result") {
      // A wallet that sent leaves Rust nothing to release.
      if (JSON.parse(options.body).signature) return { ok: true, status: 204, text: async () => "", json: async () => null };
      return answer === "release"
        ? { ok: true, status: 200, json: async () => ({ release: { venue: "solana", body: SOLANA_RELEASED } }) }
        : { ok: false, status: 409, text: async () => JSON.stringify({ refused: REFUSED }) };
    }
    const reply = (url === SOLANA_RPC ? rpc.solana : url === PUBLICNODE_RPC ? rpc.publicnode : undefined) ?? { ok: true, status: 200, body: '{"jsonrpc":"2.0","result":"signature","id":1}' };
    if (reply === "unreachable") throw new TypeError("Failed to fetch");
    return { ok: reply.ok, status: reply.status, text: async () => reply.body };
  };
  // The real transport, which the WalletConnect fixture replaces.
  runInContext(functionSource(source, "postResult"), context);
  runInContext(`current.session = request; current.resultToken = "b".repeat(64); current.route = "${ROUTE}"; discoverWallets = async () => wallets;
    setState = (state, text) => { states.push([state, text]); };
    ledgerAccount = async () => ({ ledger: { solanaSign: ledgerSign, device: { close: async () => {} } }, path: "m/44'/501'/0'/0'" });`, context);
  approveTestRequest(context, "solana");
  return { context, posts, signed, sent, unsigned: Buffer.from(unsigned).toString("base64"), walletId, wcCalls: walletConnect?.calls,
    run: () => runInContext("run()", context) as Promise<void>, runAndReport: () => runInContext("runAndReport()", context) as Promise<void> };
}

test("Solflare cannot change the signer or return a replacement transaction", async () => {
  for (const reply of [
    { publicKey: "another account", signature: bs58.encode(SENT) },
    { publicKey: wcSolana, transaction: "replacement" },
    { publicKey: wcSolana, signature: "bad" },
  ]) {
    const { context, posts, run } = await solanaReleasingWindow("wallet standard", "release");
    context.window.solflare.request = async () => reply;
    await assert.rejects(run(), /Solflare/);
    assert.deepEqual(posts, []);
  }
});

test("every Solana wallet path posts exactly the transaction Rust released to Solana's RPC, only after Rust answered", async () => {
  for (const path of ["phantom", "phantom other account", "wallet standard", "ledger", "walletconnect"] as const) {
    const { context, posts, signed, walletId, run } = await solanaReleasingWindow(path, "release");
    await run();
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", SOLANA_RPC], `${path}: Rust gets the signed transaction first, and is never told what Solana said`);
    assert.deepEqual(JSON.parse(posts[0].body), { ok: true, publicKey: wcSolana, signedTransaction: signed, walletId }, path);
    assert.deepEqual(JSON.parse(JSON.stringify(posts[1])), { url: SOLANA_RPC, headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [SOLANA_RELEASED, { encoding: "base64", preflightCommitment: "confirmed" }],
    }) }, path);
    assert.deepEqual([...context.states.at(-1)], ["done", SENT_TO_SOLANA], path);
  }
});

test("a refusal from Rust posts no Solana transaction", async () => {
  for (const path of ["phantom", "phantom other account", "wallet standard", "ledger", "walletconnect"] as const) {
    const { context, posts, run } = await solanaReleasingWindow(path, "refuse");
    await assert.rejects(run(), (error: Error) => error.message === REFUSED, path);
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result"], `${path}: nothing is posted to Solana`);
    assert.ok(!context.states.some(([state]: [string]) => state === "done"), path);
  }
});

test("the window falls back to PublicNode when Solana's RPC refuses or is unreachable, and tells only the user what they said", async () => {
  const fallback = "Return to Softfork; it checks whether the transaction landed.";
  // Solana's public RPC answers this to every website it blocks.
  const forbidden = { ok: false, status: 403, body: '{"error":{"code":403,"message":"Access forbidden"}}' };
  const busy = { ok: false, status: 429, body: "Too many requests for a specific RPC call" };
  const simulation = { ok: true, status: 200, body: '{"jsonrpc":"2.0","error":{"code":-32002,"message":"Transaction simulation failed: Blockhash not found","data":{"err":"BlockhashNotFound"}},"id":1}' };
  const cases: [{ solana?: RpcAnswer; publicnode?: RpcAnswer }, [string, string]][] = [
    [{ solana: forbidden }, ["done", SENT_TO_SOLANA]],
    [{ solana: busy }, ["done", SENT_TO_SOLANA]],
    [{ solana: "unreachable" }, ["done", SENT_TO_SOLANA]],
    [{ solana: simulation, publicnode: simulation }, ["error", `PublicNode answered: "Transaction simulation failed: Blockhash not found". ${fallback}`]],
    [{ solana: busy, publicnode: "unreachable" }, ["error", `Solana answered: "Too many requests for a specific RPC call". ${fallback}`]],
    [{ solana: "unreachable", publicnode: "unreachable" }, ["error", `Could not reach Solana or PublicNode. ${fallback}`]],
  ];
  for (const [rpc, state] of cases) {
    const { context, posts, run } = await solanaReleasingWindow("phantom", "release", rpc);
    await run();
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", SOLANA_RPC, PUBLICNODE_RPC], `${JSON.stringify(rpc)}: Rust is never told what they said`);
    assert.equal(posts[2].body, posts[1].body, "PublicNode gets the same sendTransaction call");
    assert.deepEqual([...context.states.at(-1)], state, JSON.stringify(rpc));
  }
});

const sentBy = (name: string) => `Sent by ${name}. Return to Softfork; it checks that it landed.`;

test("a wallet Softfork asks to send sends the staged transaction itself, tells Softfork only its signature and posts nothing", async () => {
  for (const [path, name] of [["wallet standard", "Solflare"], ["walletconnect", "Phantom via WalletConnect"]] as const) {
    const { context, posts, sent, unsigned, walletId, wcCalls, run } = await solanaReleasingWindow(path, "release", undefined, { asked: true, offered: true });
    await run();
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result"], `${path}: nothing goes to Solana's RPC from the window`);
    assert.deepEqual(JSON.parse(posts[0].body), { ok: true, publicKey: wcSolana, signature: bs58.encode(SENT), walletId, submissionAttempted: true }, path);
    assert.deepEqual([...context.states.at(-1)], ["done", sentBy(name)], path);
    if (wcCalls) {
      assert.deepEqual(wcCalls.request.map(({ request }) => request), [{ method: "solana_signAndSendTransaction", params: { transaction: unsigned } }]);
    } else {
      assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ account: wcSolana, chain: "solana:mainnet", transaction: unsigned, options: { preflightCommitment: "confirmed" } }]);
    }
  }
});

test("a wallet that cannot send, one not asked to, or a WalletConnect session that never approved sending signs, and the window posts what Rust released", async () => {
  for (const path of ["wallet standard", "walletconnect"] as const) {
    for (const sending of [{ asked: true, offered: false }, { asked: false, offered: true }]) {
      const { context, posts, signed, sent, walletId, wcCalls, run } = await solanaReleasingWindow(path, "release", undefined, sending);
      await run();
      const label = `${path} ${JSON.stringify(sending)}`;
      assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result", SOLANA_RPC], label);
      assert.deepEqual(JSON.parse(posts[0].body), { ok: true, publicKey: wcSolana, signedTransaction: signed, walletId }, label);
      assert.deepEqual([...context.states.at(-1)], ["done", SENT_TO_SOLANA], label);
      assert.deepEqual(sent, [], label);
      if (wcCalls) {
        assert.deepEqual(wcCalls.request.map(({ request }) => request.method), ["solana_signTransaction"], label);
        assert.equal(wcCalls.connect.length, 0, `${label}: an older session signs without a new QR code`);
      }
    }
  }
});

test("a wallet asked to send tells Softfork whether anything could have gone out, and whether it refused", async () => {
  for (const [path, throws, expected] of [
    ["wallet standard", { code: 4001, message: "User rejected the request." }, { error: "The request was rejected in the wallet.", submissionAttempted: true, walletRejected: true }],
    ["walletconnect", { code: 5000, message: "User rejected." }, { error: "The request was rejected in the wallet.", submissionAttempted: true, walletRejected: true }],
    ["wallet standard", { message: "Could not reach the network." }, { error: "The wallet could not complete the request.", submissionAttempted: true, walletRejected: false }],
  ] as const) {
    const { posts, runAndReport } = await solanaReleasingWindow(path, "release", undefined, { asked: true, offered: true, throws });
    await runAndReport();
    assert.deepEqual(posts.map(({ url }) => url), ["/api/wallet/result"], path);
    assert.deepEqual(JSON.parse(posts[0].body), { ok: false, ...expected }, path);
  }
  // Before the wallet was asked, nothing can have gone out.
  const { context, posts, runAndReport } = await solanaReleasingWindow("wallet standard", "release", undefined, { asked: true, offered: true });
  runInContext("discoverWallets = async () => []", context);
  await runAndReport();
  assert.deepEqual(JSON.parse(posts[0].body), { ok: false, error: "The wallet that holds this account was not found in this browser.", submissionAttempted: false, walletRejected: false });
  // A request that let no wallet send reports no attempt at all.
  const signOnly = await solanaReleasingWindow("wallet standard", "release", undefined, { asked: false, offered: true });
  runInContext("discoverWallets = async () => []", signOnly.context);
  await signOnly.runAndReport();
  assert.deepEqual(JSON.parse(signOnly.posts[0].body), { ok: false, error: "The wallet that holds this account was not found in this browser." });
});
