import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { hex } from "../src/bytes.ts";
import { paths as ledgerPaths } from "../src/ledger.ts";
import { account, bitcoinAccount, grouplessAccount, memoryStorage, metamaskBitcoinWindow, nativeBitcoinAddress, walletWindow, wcEvm, wcSolana, windowBeforeInjection, xverseWindow } from "./window.ts";

test("Add Accounts uses the selected MetaMask even when another wallet can sign", async () => {
  const context = walletWindow({}, "", memoryStorage(), true);
  context.setTimeout = () => 1;
  const address = "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B";
  const text = "Confirm receiving addresses\n\nRequest 0123456789abcdef";
  const calls: { method: string; params?: string[] }[] = [];
  context.TextEncoder = TextEncoder;
  context.hex = hex;
  context.request = { kind: "confirm", text, requiredWallet: { id: "metamask", name: "MetaMask" },
    signers: [{ chain: "evm", address: address.toLowerCase() }, { chain: "solana", address: account.address }] };
  context.wallets = [{ name: "MetaMask", evm: { request: async (call: (typeof calls)[number]) => {
    calls.push(call);
    if (call.method === "eth_accounts") return [address];
    if (call.method === "personal_sign") return "0xsignature";
    throw new Error(`Unexpected MetaMask request ${call.method}`);
  } }, solana: { accounts: [], features: {
    "standard:connect": { connect: () => assert.fail("MetaMask's EVM confirmation must not open its Solana connection") },
    "solana:signMessage": { signMessage: () => assert.fail("MetaMask must not sign on Solana here") },
  } } }, { name: "Phantom", solana: { accounts: [account], features: {
    "solana:signMessage": { signMessage: () => assert.fail("Phantom was not selected") },
  } } }];
  const back = { hidden: true };
  const querySelector = context.document.querySelector;
  context.document.querySelector = (selector: string) => selector === "#return-to-softfork" ? back : querySelector(selector);
  runInContext("current.session = request; discoverWallets = async () => wallets; postResult = async (result) => { globalThis.result = result; };", context);
  const pending = runInContext("confirmWithSignature()", context);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(calls.map(({ method }) => method), ["eth_accounts"], "reading the addresses does not prompt or sign");
  assert.equal(runInContext("picker.hidden", context), true);
  assert.equal(runInContext("connectButton.textContent", context), "Sign with MetaMask");
  runInContext("connectButton.click()", context);
  await pending;
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1])), { method: "personal_sign", params: [`0x${Buffer.from(text).toString("hex")}`, address] });
  assert.equal(context.result.address, address.toLowerCase());
  assert.equal(context.result.walletId, "metamask");
  assert.equal(runInContext("card.dataset.state", context), "done");
  assert.match(runInContext("status.textContent", context), /Signature received/);
  assert.equal(back.hidden, false);
});

test("MetaMask can retry the same confirmation and never falls back to Phantom", async () => {
  const context = walletWindow({});
  const address = "0x1111111111111111111111111111111111111111";
  let exposed = "0x2222222222222222222222222222222222222222";
  const calls: string[] = [];
  context.TextEncoder = TextEncoder;
  context.hex = hex;
  context.request = { kind: "confirm", text: "Confirm receiving addresses\n\nRequest 0123456789abcdef", requiredWallet: { id: "metamask", name: "MetaMask" },
    signers: [{ chain: "evm", address }] };
  context.wallets = [{ name: "MetaMask", evm: { request: async ({ method }: { method: string }) => {
    calls.push(method);
    return method === "personal_sign" ? "0xsignature" : [exposed];
  } } }, { name: "Phantom", evm: { request: () => assert.fail("Confirmation must not call an unselected wallet") } }];
  runInContext("current.session = request; discoverWallets = async () => wallets; setState = (_state, text) => { globalThis.hint = text; }; postResult = async (result) => { globalThis.result = result; };", context);
  const pending = runInContext("confirmWithSignature()", context);
  await new Promise<void>((resolve) => setImmediate(resolve));
  runInContext("connectButton.click()", context);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["eth_accounts", "wallet_requestPermissions", "eth_accounts"]);
  assert.equal(runInContext("globalThis.result", context), undefined);
  assert.match(context.hint, /open that account in MetaMask, then try again/);
  assert.equal(runInContext("connectButton.hidden", context), false);
  exposed = address;
  runInContext("connectButton.click()", context);
  await pending;
  assert.deepEqual(calls, ["eth_accounts", "wallet_requestPermissions", "eth_accounts", "wallet_requestPermissions", "eth_accounts", "personal_sign"]);
  assert.equal(context.result.address, address);
});

test("only a pending Phantom message signature shows the toolbar reminder", async () => {
  for (const [name, chain, outcome] of [
    ["Phantom", "solana", "approve"], ["Phantom", "evm", "reject"],
    ["Phantom", "solana", "quick"], ["Solflare", "solana", "approve"],
  ] as const) {
    const { context, timers, fireTimer } = windowBeforeInjection();
    const signature = Promise.withResolvers<unknown>();
    const calls: string[] = [];
    const sign = (method: string) => { calls.push(method); return signature.promise; };
    const address = chain === "evm" ? wcEvm : wcSolana;
    context.hex = hex;
    context.request = { kind: "confirm", text: "Confirm receiving addresses\n\nRequest 0123456789abcdef", signers: [{ chain, address }] };
    context.wallets = [chain === "evm"
      ? { name, evm: { request: ({ method }: { method: string }) => method === "eth_accounts" ? [address] : sign(method) } }
      : { name, solana: { accounts: [{ address }], features: { "solana:signMessage": { signMessage: () => sign("signMessage") } } } }];
    runInContext(`current.session = request; discoverWallets = async () => wallets;
      setState = (state) => { card.dataset.state = state; }; postResult = async (result) => { globalThis.result = result; };`, context);
    const pending = runInContext("confirmWithSignature()", context);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(timers.size, 0, "no reminder before the user chooses the wallet");
    runInContext("connectButton.click()", context);
    await new Promise<void>((resolve) => setImmediate(resolve));
    const note = runInContext("walletNote", context);
    assert.equal(note.hidden, true);
    assert.equal(timers.size, name === "Phantom" ? 1 : 0);
    if (name === "Phantom" && outcome !== "quick") {
      await fireTimer(3000);
      assert.equal(note.hidden, false);
      assert.match(note.textContent, /Phantom.*toolbar/);
    }
    if (outcome === "reject") {
      signature.reject(new Error("User rejected"));
      await assert.rejects(pending, /User rejected/);
      assert.equal(context.result, undefined);
    } else {
      signature.resolve([{ signature: new Uint8Array([1, 2]) }]);
      await pending;
      assert.deepEqual({ ...context.result }, { ok: true, publicKey: address, signature: "0102", walletId: name.toLowerCase() });
    }
    assert.deepEqual(calls, [chain === "evm" ? "personal_sign" : "signMessage"]);
    assert.equal(note.hidden, true);
    assert.equal(timers.size, 0);
  }
});

test("a confirmation signs only a sentence of Softfork's own", async () => {
  for (const text of ["Confirm receiving addresses", "x".repeat(32), "evil.example wants you to sign in with your Ethereum account:\n0x1\n\nRequest 0123456789abcdef",
    "\u0001\u0000 bytes\n\nRequest 0123456789abcdef", "Confirm\n\nRequest 0123456789abcdef\nand more", undefined]) {
    const context = walletWindow({});
    context.request = { kind: "confirm", text, signers: [{ chain: "evm", address: `0x${"11".repeat(20)}` }] };
    runInContext("current.session = request; discoverWallets = async () => { throw new Error('a wallet was looked up'); };", context);
    await assert.rejects(runInContext("confirmWithSignature()", context), /not one Softfork uses/);
  }
});

test("transfer handoff separates full addresses and keeps other approval summaries intact", () => {
  const context = walletWindow({});
  for (const symbol of ["ALPH", "USDTeth"]) {
    context.text = `Send 10 ${symbol} from ${grouplessAccount.address}:0 to ${account.address} on Alephium.`;
    runInContext("showSummary(text)", context);
    assert.equal(runInContext("title.textContent", context), `Send 10 ${symbol}`);
    assert.equal(runInContext("network.hidden", context), false);
    const rows = runInContext("summary.children[0].children.map(row => row.children.map(node => node.textContent))", context);
    assert.deepEqual(JSON.parse(JSON.stringify(rows)), [["From", `${grouplessAccount.address}:0`], ["To", account.address]]);
  }
  for (const text of [
    "Swap 1 ALPH for USDTeth on PowFi.",
    `1 of 2: Send 10 ALPH from ${account.address} to ${grouplessAccount.address} on Alephium. Internal funding stays in your own Alephium account.`,
    "<img src=x onerror=alert(1)>",
  ]) {
    context.text = text;
    runInContext("showSummary(text)", context);
    assert.equal(runInContext("summary.textContent", context), text);
    assert.equal(runInContext("summary.children.length", context), 0);
    assert.equal(runInContext("network.hidden", context), true);
  }
});

test("Bitcoin discovery merges MetaMask chains and keeps Xverse without advertising deprecated Phantom Bitcoin", async () => {
  const { context, fireTimer } = windowBeforeInjection();
  const { wallet } = metamaskBitcoinWindow();
  context.window.XverseProviders = { BitcoinProvider: { request: () => {} } };
  context.window.phantom = { bitcoin: { requestAccounts: () => {} } };
  const discovered = runInContext("current.session = {}; discoverWallets()", context);
  context.window.dispatchEvent({ type: "wallet-standard:register-wallet", detail: (registry: { register: (...wallets: unknown[]) => void }) => registry.register(
    { name: "MetaMask", chains: ["solana:mainnet"], features: { "standard:connect": {} } }, wallet,
  ) });
  context.window.dispatchEvent({ type: "eip6963:announceProvider", detail: { info: { name: "MetaMask", rdns: "io.metamask" }, provider: { request: () => {} } } });
  await fireTimer(500);
  context.wallets = await discovered;
  assert.deepEqual(JSON.parse(JSON.stringify(runInContext("catalogue(wallets)", context))), [
    { id: "metamask", name: "MetaMask", chains: ["solana", "evm", "bitcoin"] },
    { id: "xverse", name: "Xverse", chains: ["bitcoin"] },
    { id: "walletconnect", name: "WalletConnect", chains: ["solana", "evm"] },
  ]);
});

test("a wallet has one id whichever registries announce it, so Phantom is Phantom with or without its Ethereum provider", async () => {
  for (const ethereum of [true, false]) {
    const { context, fireTimer } = windowBeforeInjection();
    const discovered = runInContext("current.session = {}; discoverWallets()", context);
    context.window.dispatchEvent({ type: "wallet-standard:register-wallet", detail: (registry: { register: (...wallets: unknown[]) => void }) => registry.register(
      { name: "Phantom", chains: ["solana:mainnet"], features: { "standard:connect": {} } },
    ) });
    if (ethereum) context.window.dispatchEvent({ type: "eip6963:announceProvider", detail: { info: { name: "Phantom", rdns: "app.phantom" }, provider: { request: () => {} } } });
    await fireTimer(500);
    context.wallets = await discovered;
    assert.deepEqual(JSON.parse(JSON.stringify(runInContext("catalogue(wallets)", context)))[0],
      { id: "phantom", name: "Phantom", chains: ethereum ? ["solana", "evm"] : ["solana"] });
    assert.equal(runInContext("usesPhantom('phantom')", context), true);
  }
});

test("adding accounts shows every detected wallet and hands setup back without connecting", async () => {
  const context = walletWindow({});
  runInContext(`current.session = { kind: "addAccounts", wallets: ["phantom", "walletconnect"], chains: ["solana", "ethereum"] };
    discoverWallets = async () => [
      { name: "Phantom", solana: {} }, { name: "Xverse", bitcoin: {} }, { name: "Solflare", solana: {} },
      { name: "Ledger", ledger: true, solana: {} }, { name: "WalletConnect", walletConnect: true, solana: {} },
    ];
    postResult = async (result) => { globalThis.result = result; };
    solanaAccounts = () => { throw new Error("Must not connect during setup"); };`, context);
  const add = runInContext("addAccounts()", context);
  await Promise.resolve();
  const tiles = runInContext(`walletGrid.children.map((tile) => tile.children.filter((child) => child.textContent).map((child) => child.textContent))`, context);
  assert.deepEqual(JSON.parse(JSON.stringify(tiles)), [
    ["Phantom", "Solana"], ["Xverse", "Bitcoin", "Setup needed"], ["Solflare", "Solana", "Setup needed"],
    ["Ledger", "Solana", "Connect by USB · Setup needed"], ["WalletConnect", "Solana", "Scan a QR code"],
  ]);
  runInContext(`walletGrid.children[2].click();`, context);
  assert.equal(runInContext("walletNote.textContent", context), "Enable Other browser wallets to use Solflare.");
  assert.equal(runInContext("addButton.hidden", context), true);
  assert.equal(runInContext("setupButton.hidden", context), false);
  assert.equal(context.result, undefined, "selecting a wallet does not send anything");
  runInContext(`setupButton.click();`, context);
  await add;
  const result = runInContext("result", context);
  assert.equal(result.setupWallet, "solflare");
  assert.equal(result.wallets[0].id, "solflare", "the selected wallet is first back in Softfork");
  assert.equal(result.accounts, undefined);
});

test("a MetaMask rescan asks which EVM accounts to share only on click and respects cancellation", async () => {
  const context = walletWindow({});
  const calls: { method: string; params?: unknown }[] = [];
  const second = "0x" + "1".repeat(40);
  let cancel = false;
  context.provider = { request: async (call: { method: string; params?: unknown }) => {
    calls.push(structuredClone(call));
    if (call.method === "wallet_requestPermissions") {
      if (cancel) throw Object.assign(new Error("Cancelled"), { code: 4001 });
      return [{ parentCapability: "eth_accounts" }];
    }
    if (call.method === "eth_chainId") return "0x1";
    return call.method === "eth_accounts" ? [wcEvm, second] : [wcEvm];
  } };
  context.document.createTextNode = (text: string) => text;
  runInContext(`current.session = { kind: "addAccounts", scan: true, wallet: "metamask", wallets: ["metamask"], chains: ["ethereum"] };
    discoverWallets = async () => [{ name: "MetaMask", evm: provider }];
    chainsBox.querySelectorAll = () => [{ value: "evm" }];
    postResult = async (result) => { globalThis.result = result; };`, context);
  const scan = async () => {
    const pending = runInContext("runAndReport()", context);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, 0);
    runInContext("addButton.click()", context);
    await pending;
  };
  await scan();
  const permission = { method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] };
  assert.deepEqual(calls, [permission, { method: "eth_accounts" }, { method: "eth_chainId" }]);
  assert.deepEqual(Array.from(context.result.accounts, (row: { address: string }) => row.address), [wcEvm, second]);
  cancel = true;
  calls.length = 0;
  await scan();
  assert.deepEqual(calls, [permission]);
  assert.equal(context.result.ok, false);
  assert.match(context.result.error, /rejected in the wallet/);
});

test("only unsupported MetaMask permissions fall back to an ordinary connection", async () => {
  const fallback = ["wallet_requestPermissions", "eth_requestAccounts", "eth_chainId"];
  for (const [name, scan, code, expected] of [
    ["MetaMask", true, 4200, fallback],
    ["MetaMask", true, -32601, fallback],
    ["MetaMask", true, -32004, fallback],
    ["MetaMask", true, -32603, ["wallet_requestPermissions"]],
    ["MetaMask", false, 0, ["eth_requestAccounts"]],
    ["Phantom", true, 0, ["eth_requestAccounts", "eth_chainId"]],
  ] as const) {
    const context = walletWindow({});
    const methods: string[] = [];
    context.item = { name, evm: { request: async ({ method }: { method: string }) => {
      methods.push(method);
      if (method === "wallet_requestPermissions") throw Object.assign(new Error("Provider error"), { code });
      return method === "eth_chainId" ? "0x1" : [wcEvm];
    } } };
    context.request = { kind: "addAccounts", scan };
    await runInContext(`current.session = request;
      discoverWallets = async () => [item];
      pick = async () => ({ item, chains: ["evm"] });
      postResult = async (result) => { globalThis.result = result; };
      runAndReport();`, context);
    assert.equal(context.result.ok, code !== -32603);
    assert.deepEqual(methods, expected);
  }
});

test("scanning keeps shared mainnet accounts across a failed network and returns one address per chain", async () => {
  const { context, wallet } = metamaskBitcoinWindow();
  wallet.accounts.push({ ...wallet.accounts[0], address: "tb1q" + "a".repeat(38), chains: ["bitcoin:testnet"] });
  const icon = "data:image/png;base64,QQ==";
  context.item = {
    name: "MetaMask", icon, bitcoin: wallet,
    solana: { features: { "standard:connect": { connect: async () => ({ accounts: [
      { address: wcSolana, chains: ["solana:devnet"] },
    ] }) } } },
    evm: { request: async ({ method }: { method: string }) => method === "eth_chainId" ? "0x1" : [wcEvm, wcEvm.toLowerCase()] },
  };
  runInContext(`current.session = { kind: "addAccounts", scan: true };
    discoverWallets = async () => [item];
    pick = async () => ({ item, chains: ["solana", "evm", "bitcoin"] });
    setState = (state, text) => { globalThis.outcome = { state, text }; };`, context);
  await runInContext("runAndReport()", context);
  assert.equal(runInContext("addButton.textContent", context), "Scan accounts");
  assert.match(context.outcome.text, /Return to Softfork to review/);
  const signer = { id: "metamask", name: "MetaMask" };
  assert.deepEqual(JSON.parse(JSON.stringify(context.result)), {
    ok: true, failedChains: ["solana"], wallets: [{ ...signer, icon, chains: ["solana", "evm", "bitcoin"] }],
    accounts: [
      { chain: "evm", address: wcEvm, wallet: signer },
      { chain: "bitcoin", address: nativeBitcoinAddress, keyType: "p2wpkh", networkId: "mainnet", wallet: signer },
    ],
  });
  context.item.solana.features["standard:connect"].connect = async () => ({ accounts: [{ address: wcSolana, chains: ["solana:mainnet"] }] });
  context.item.evm.request = async () => { throw new Error("No access"); };
  await runInContext("runAndReport()", context);
  assert.deepEqual(Array.from(context.result.failedChains), ["evm"]);
  assert.deepEqual(Array.from(context.result.accounts, (row: { address: string }) => row.address), [wcSolana, nativeBitcoinAddress]);
  await runInContext("current.session.scan = false; runAndReport()", context);
  assert.equal(context.result.ok, false, "legacy add cannot silently confirm a partial result");
});

test("scanning returns 32 accounts for review and gives guidance instead of truncating or saving empty results", async () => {
  const context = walletWindow({});
  context.addresses = Array.from({ length: 32 }, (_, i) => "0x" + i.toString(16).padStart(40, "0"));
  runInContext(`current.session = { kind: "addAccounts", scan: true };
    globalThis.chainId = "0x38";
    discoverWallets = async () => [{ name: "MetaMask", evm: { request: async ({method}) => method === "eth_chainId" ? chainId : addresses } }];
    pick = async ([item]) => ({ item, chains: ["evm"] });
    postResult = async (result) => { globalThis.result = result; };`, context);
  await runInContext("runAndReport()", context);
  assert.equal(context.result.accounts.length, 32);
  context.addresses.push(wcEvm);
  await runInContext("runAndReport()", context);
  assert.equal(context.result.ok, false);
  assert.match(context.result.error, /32 accounts/);
  context.addresses = [];
  await runInContext("runAndReport()", context);
  assert.equal(context.result.ok, false);
  assert.match(context.result.error, /Check which accounts you’ve shared/);
  context.addresses = [wcEvm];
  context.chainId = "0xaa36a7";
  await runInContext("runAndReport()", context);
  assert.equal(context.result.ok, false);
  assert.match(context.result.error, /Switch to a supported mainnet in your wallet, then rescan/);
  assert.equal(context.result.accounts, undefined);
});

test("Ledger scans let the user share selected paths even if another chain failed", async () => {
  const context = walletWindow({});
  context.navigator = { hid: {} };
  context.ledgerPaths = ledgerPaths;
  context.connectLedger = async () => true;
  context.withApp = async (_hid: unknown, app: string) => {
    if (app === "Solana") throw new Error("Could not open app");
    return { ethereumAddress: async (path: string) => path === ledgerPaths("evm", 1)[0] ? wcEvm : "0x" + "1".repeat(40), device: { close: async () => {} } };
  };
  context.document.createTextNode = (text: string) => text;
  const add = runInContext(`current.session = { kind: "addAccounts", scan: true };
    const SOLANA_APP = "Solana", ETHEREUM_APP = "Ethereum";
    chainsBox.classList = { add() {} };
    chainsBox.querySelectorAll = () => [{ value: "1" }];
    postResult = async (result) => { globalThis.result = result; };
    addLedgerAccounts(["solana", "evm"], []);`, context);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(runInContext("globalThis.result", context), undefined, "scanning paths does not share them");
  assert.equal(runInContext("chainsBox.children.length", context), 2, "one choice per address regardless of path");
  assert.equal(runInContext("addButton.textContent", context), "Share selected");
  runInContext("addButton.click()", context);
  await add;
  assert.deepEqual(structuredClone(context.result.accounts), [{ chain: "evm", address: wcEvm, wallet: { id: "ledger", name: "Ledger" } }]);
  assert.deepEqual(Array.from(context.result.failedChains), ["solana"]);
});

test("Xverse requests only mainnet payment accounts and preserves the real public key", async () => {
  const { context, calls, state } = xverseWindow();
  state.addresses.push({ ...bitcoinAccount, purpose: "ordinals", addressType: "p2tr" });
  const result = await runInContext("bitcoinAccounts(bitcoinWallet())", context);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [{ address: bitcoinAccount.address, publicKey: bitcoinAccount.publicKey, keyType: "p2sh-p2wpkh", networkId: "mainnet" }]);
  assert.deepEqual(calls[0], { method: "wallet_connect", params: {
    addresses: ["payment"], network: "Mainnet", message: "Connect your Bitcoin payment account to Softfork.",
  } });
  state.network = "Testnet";
  await assert.rejects(runInContext("bitcoinAccounts(bitcoinWallet())", context), /mainnet/);
  state.network = "Mainnet";
  state.addresses = [{ ...bitcoinAccount, publicKey: "address bytes are not a key" }];
  await assert.rejects(runInContext("bitcoinAccounts(bitcoinWallet())", context), /invalid Bitcoin payment account/);
});
