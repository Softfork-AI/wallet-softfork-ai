import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { keccak_256 } from "@noble/hashes/sha3";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { checkBitcoinRelease, checkSignedPsbt, readBitcoin } from "../src/bitcoin.ts";
import { hex } from "../src/bytes.ts";
import { signedTransaction, transactionMessage } from "../src/ledger.ts";
import { readWalletCall, sameWalletData } from "../src/wallet-check.ts";
import { bitcoinReview, messageReview, readReview } from "../src/wallet-review.ts";
import TOKENS from "../src/wallet-tokens.ts";
import { pageSource } from "./page-source.ts";

export const LIBRARIES = ["ledger.js", "trading-key-crypto.js", "wallet-check.js", "wallet-review.js", "wallet-tokens.js", "alephium.js", "bitcoin.js"];
export const source = pageSource("window/main.js", LIBRARIES).replace(/void load\(\)\.catch\([^\n]+\);/, "");
export const APP = "https://app.softfork.ai";
export const WALLET = "https://wallet.softfork.ai";

/** The account route the link step hands the wallet window. */
export const ROUTE = "0123456789abcdef0123456789abcdef";

/** The state the wallet window draws in these tests, whose random bytes are all 42. */
export const STATE = "2a".repeat(16);
export const account = {
  address: "1Acs5Ui7gSqXUw47Q1fSMpCGU85MJ7h6vp6nqiXxmAb9y",
  publicKey: "03499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4",
  keyType: "default", group: 0,
};
export const grouplessAccount = {
  address: "3cUs58RkjnpsoascmqqV5aHM1AYSkLpobnMmXtexDT5YxVZ2MTh6h",
  publicKey: account.publicKey, keyType: "gl-secp256k1",
};

export function memoryStorage() {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

/** document.cookie as a browser keeps it for the wallet host. Every record is a __Host- cookie, which
 * no other softfork.ai host can set, kept to this site; Max-Age=0 removes it. */
export function cookieJar() {
  const values = new Map<string, string>();
  return {
    values,
    get cookie() { return [...values].map(([name, value]) => `${name}=${value}`).join("; "); },
    set cookie(text: string) {
      const [pair, ...attributes] = text.split("; ");
      const name = pair.slice(0, pair.indexOf("="));
      assert.ok(name.startsWith("__Host-") && ["Path=/", "Secure", "SameSite=Strict"].every((attribute) => attributes.includes(attribute))
        && !attributes.some((attribute) => attribute.startsWith("Domain")), text);
      if (attributes.includes("Max-Age=0")) values.delete(name);
      else values.set(name, pair.slice(name.length + 1));
    },
  };
}

/** A record the wallet pages keep in `cookies`, or null. */
export function record(cookies: ReturnType<typeof cookieJar>, name: string) {
  const value = cookies.values.get(`__Host-${name}`);
  return value === undefined ? null : JSON.parse(decodeURIComponent(value));
}
export const walletCheck = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL("../site/wallet-check.wasm", import.meta.url))));

export function walletWindow(wallet: Record<string, unknown>, fragment = "", localStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = memoryStorage(), useRealState = false, cookies = cookieJar()) {
  const element = () => ({
    textContent: "", hidden: true, dataset: {}, className: "", children: [] as unknown[],
    onclick: undefined as (() => void) | undefined,
    focus() {},
    click() { this.onclick?.(); },
    setAttribute() {},
    addEventListener(type: string, listener: () => void) { if (type === "click") this.onclick = listener; },
    append(...children: unknown[]) { this.children.push(...children); },
    replaceChildren(...children: unknown[]) { this.children = children; this.textContent = ""; },
  });
  const elements = new Map<string, ReturnType<typeof element>>();
  const querySelector = (selector: string) => {
    if (selector === 'meta[name="softfork-app"]') return { content: APP };
    if (!elements.has(selector)) elements.set(selector, element());
    return elements.get(selector);
  };
  const context = createContext({
    window: { alephiumProviders: { alephium: wallet } }, location: { hash: `#${fragment}`, pathname: "/", origin: WALLET },
    document: { hasFocus: () => true, querySelector, createElement: element,
      get cookie() { return cookies.cookie; }, set cookie(text: string) { cookies.cookie = text; } },
    cookies,
    history: { replaceState() {} },
    setTimeout, clearTimeout, console, atob, btoa, localStorage, AbortController, AbortSignal,
    readBitcoin, bitcoinReview, checkBitcoinRelease, checkSignedPsbt,
    keccak_256, TextEncoder, loadWalletCheck: async () => walletCheck, messageReview, readReview, readWalletCall, sameWalletData, TOKENS,
    // Short stand-ins for the transactions in window-alephium.test.ts. Exercise decoding separately.
    verifyAlephiumSignature: (id: string, key: string, signature: string) =>
      key === account.publicKey && signature === (id === "ef".repeat(32) ? "12" : "cd").repeat(64),
    readAlephium: async ({ unsignedTxs, call }: typeof alephiumTransfer) => ({
      transactions: unsignedTxs.map((unsignedTx) => {
        if (unsignedTx === "0000ab") return { unsignedTx, txId: "ab".repeat(32), fromGroup: 0, toGroup: call === "transfer" ? 3 : 0 };
        if (unsignedTx === "0000cd") return { unsignedTx, txId: "ef".repeat(32), fromGroup: 2, toGroup: 0 };
        throw new Error("Invalid Alephium transaction");
      }),
    }),
    crypto: { getRandomValues: (bytes: Uint8Array) => bytes.fill(42) },
  });
  runInContext(source, context);
  if (!useRealState) runInContext("setState = () => {};", context);
  runInContext("settleOrNull = async (promise) => promise;", context);
  return context;
}

/** A wallet window back from the link step for `token`, which it saved under its state a moment ago. */
export function linkedWindow(token: string, storage = memoryStorage()) {
  storage.setItem(`softfork.walletLink.${STATE}`, JSON.stringify({ token, at: Date.now() }));
  return walletWindow({}, `link.${STATE}.${ROUTE}`, storage);
}

export function approveTestRequest(context: ReturnType<typeof walletWindow>, kind: string, actionRef: Record<string, string> = { conversationId: "chat" }) {
  const actionId = "b".repeat(64), handle = "a".repeat(32);
  const request = { ...context.request };
  const data = kind === "evm" ? request.transaction : Object.fromEntries(Object.entries(request)
    .filter(([key]) => !["kind", "walletId", "summary", "resultToken"].includes(key)));
  const walletAction = { kind, actionRef, data };
  context.approval = { handle, actionId, walletId: request.walletId, walletAction };
  context.request = { kind: request.kind, walletId: request.walletId, summary: request.summary,
    resultToken: request.resultToken, walletActionId: actionId, walletAction: structuredClone(walletAction) };
  runInContext("current.session = request; current.approvalHandle = approval.handle; takeWalletApproval = async () => approval;", context);
}

export function windowBeforeInjection() {
  const context = walletWindow({});
  const listeners = new Map<string, Set<(event: { type: string; detail?: unknown }) => void>>();
  const timers = new Map<number, { callback: () => unknown; milliseconds: number }>();
  let timerId = 0;
  context.window.alephiumProviders = {};
  context.window.addEventListener = (event: string, listener: (event: { type: string; detail?: unknown }) => void) => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(listener);
  };
  context.window.removeEventListener = (event: string, listener: (event: { type: string; detail?: unknown }) => void) => listeners.get(event)?.delete(listener);
  context.window.dispatchEvent = (event: { type: string; detail?: unknown }) => {
    for (const listener of listeners.get(event.type) ?? []) listener(event);
  };
  context.setTimeout = (callback: () => unknown, milliseconds: number) => {
    timers.set(++timerId, { callback, milliseconds });
    return timerId;
  };
  context.clearTimeout = (id: number) => timers.delete(id);
  context.Event = class { type: string; constructor(type: string) { this.type = type; } };
  context.CustomEvent = class { type: string; detail: unknown; constructor(type: string, options: { detail?: unknown }) { this.type = type; this.detail = options.detail; } };
  context.navigator = {};
  const fireTimer = async (milliseconds: number) => {
    const timer = [...timers].find(([, value]) => value.milliseconds === milliseconds);
    assert.ok(timer, `a ${milliseconds}ms timer is scheduled`);
    timers.delete(timer[0]);
    await timer[1].callback();
  };
  return { context, listeners, timers, fireTimer };
}
export const bitcoinAccount = {
  address: "3JvL6Ymt8MVWiCNHC7oWU6nLeHNJKLZGLN",
  publicKey: "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  purpose: "payment", addressType: "p2sh",
};
export const nativeBitcoinAddress = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4";

export function xverseWindow() {
  const context = walletWindow({});
  const calls: { method: string; params: unknown }[] = [];
  const listeners = new Map<string, () => void>();
  const state = { addresses: [bitcoinAccount], network: "Mainnet",
    signed: { psbt: "" }, duringSign: () => {} };
  context.window.XverseProviders = { BitcoinProvider: {
    request: async (method: string, params: unknown) => {
      calls.push({ method, params: JSON.parse(JSON.stringify(params)) });
      if (method === "signPsbt") state.duringSign();
      const result = method === "wallet_getNetwork" ? { bitcoin: { name: state.network } }
        : method === "signPsbt" ? state.signed : { addresses: state.addresses };
      return { jsonrpc: "2.0", id: "test", result };
    },
    addListener: ({ eventName, cb }: { eventName: string; cb: () => void }) => {
      listeners.set(eventName, cb);
      return () => listeners.delete(eventName);
    },
  } };
  context.request = { kind: "signBitcoin", walletId: "xverse", expectedAddress: bitcoinAccount.address, publicKey: bitcoinAccount.publicKey, keyType: "p2sh-p2wpkh" };
  runInContext("current.session = request; postResult = async (result) => { globalThis.result = result; };", context);
  return { context, calls, listeners, state };
}

export function metamaskBitcoinWindow() {
  const context = walletWindow({});
  const calls: unknown[] = [];
  const state = { signed: { psbt: "", txid: null }, duringSign: () => {} };
  const wallet = {
    name: "MetaMask", chains: ["bitcoin:mainnet", "bitcoin:testnet"],
    accounts: [{ address: nativeBitcoinAddress, publicKey: new TextEncoder().encode(nativeBitcoinAddress),
      chains: ["bitcoin:mainnet"], features: ["bitcoin:signTransaction"] }],
    features: {
      "bitcoin:connect": { connect: async (params: unknown) => { calls.push(params); return { accounts: wallet.accounts }; } },
    },
    client: {
      invokeMethod: async (input: unknown) => {
        calls.push(structuredClone(input));
        state.duringSign();
        return state.signed;
      },
    },
  };
  context.bitcoinStandardWallet = wallet;
  context.request = { kind: "signBitcoin", walletId: "metamask", expectedAddress: nativeBitcoinAddress, publicKey: "", keyType: "p2wpkh" };
  runInContext("current.session = request; discoverWallets = async () => [{ name: 'MetaMask', bitcoin: bitcoinStandardWallet }]; postResult = async (result) => { globalThis.result = result; };", context);
  return { context, wallet, calls, state };
}

/** Sending 1 ALPH from `account`: Rust's transfer request with the main transaction's gas pinned. */
export const alephiumTransfer = {
  kind: "submitAlephium", expectedAddress: account.address, publicKey: account.publicKey, keyType: "default", walletId: "alephium",
  call: "transfer", summary: "Send 1 ALPH", unsignedTxs: ["0000ab"],
  params: { destinations: [{ address: grouplessAccount.address, attoAlphAmount: "1000000000000000000", tokens: [] }], gasAmount: 20000, gasPrice: "100000000000" },
};
export const evmAddress = "0x1111111111111111111111111111111111111111";
export const evmTransaction = { from: evmAddress, to: "0x2222222222222222222222222222222222222222", data: `0xa9059cbb${"22".repeat(20).padStart(64, "0")}${"5".padStart(64, "0")}`, value: "0x00", chainId: 56, gasLimit: "0x0186a0", gasPrice: "0x3b9aca00" };

export function evmWindow(options: { chain?: string; currentAccounts?: string[]; hash?: unknown; switchChain?: boolean; changeOnCheck?: boolean; preflightErrors?: string[]; unknownChain?: boolean } = {}) {
  const calls: { method: string; params?: unknown[] }[] = [];
  const listeners = new Map<string, () => void>();
  let chain = options.chain ?? "0x38";
  const provider = {
    on: (event: string, callback: () => void) => listeners.set(event, callback),
    removeListener: (event: string) => listeners.delete(event),
    request: async (request: { method: string; params?: unknown[] }) => {
      calls.push(JSON.parse(JSON.stringify(request)));
      if (request.method === "eth_chainId") return chain;
      if (request.method === "wallet_addEthereumChain") { chain = String((request.params?.[0] as { chainId: string }).chainId); return null; }
      if (request.method === "wallet_switchEthereumChain") {
        if (options.unknownChain) throw Object.assign(new Error("Unrecognized chain"), { code: 4902 });
        if (options.switchChain !== false) chain = String((request.params?.[0] as { chainId: string }).chainId);
        return null;
      }
      if (request.method === "eth_accounts") {
        if (options.changeOnCheck) listeners.get("accountsChanged")?.();
        return options.currentAccounts ?? [evmAddress];
      }
      if (request.method === "eth_call") {
        const message = options.preflightErrors?.shift();
        if (message) throw Object.assign(new Error("Unexpected error"), { code: -32603, data: { originalError: { message } } });
        return "0x";
      }
      if (request.method === "eth_sendTransaction") return options.hash ?? `0x${"ab".repeat(32)}`;
      throw new Error(`Unexpected request ${request.method}`);
    },
  };
  const context = walletWindow({});
  context.provider = provider;
  context.request = { kind: "submitEvmTransaction", expectedAddress: evmAddress, transaction: evmTransaction, summary: "Bridge 1 ALPH", walletId: "metamask" };
  runInContext("current.session = request; discoverWallets = async () => [{evm:provider,id:'metamask',name:'MetaMask'}]; walletId = (item) => item.id; evmAccounts = async () => [current.session.expectedAddress]; postResult = async (result) => {globalThis.result = result;};", context);
  return { context, calls, listeners };
}

/** The approval page (wallet-approval.ts) in the app's page, sharing the wallet host's cookies.
 * review.test.ts has the slide itself and the steps of a plan; here `slid` leaves its approval. */
export function approvalFrame(cookies: ReturnType<typeof cookieJar>) {
  const script = pageSource("wallet-approval.js", LIBRARIES);
  let deliver: (message: object) => Promise<void> = async () => {};
  const answers: { handle?: string; link?: object }[] = [];
  const parent = { postMessage: (data: object, origin: string) => { assert.equal(origin, APP); answers.push(data); } };
  const context = createContext({
    parent, crypto, TextEncoder, Date, btoa, atob, ResizeObserver: class { observe() {} }, IntersectionObserver: class { observe() {} disconnect() {} },
    sessionStorage: { getItem: () => JSON.stringify({ handle: "d".repeat(32) }), removeItem() {} },
    window: { addEventListener: (_: string, listener: typeof deliver) => { deliver = listener; } },
    document: { querySelector: () => ({ content: APP }), get cookie() { return cookies.cookie; }, set cookie(text: string) { cookies.cookie = text; } },
  });
  runInContext(script, context);
  const slid = (data: object): Promise<void> => runInContext(`(async (data) => { const record = await recordOf(data); leave(data.handle, record);
    answer({ handle: data.handle, ...(data.desktop && { link: await sealed(record) }) }); })`, context)(data);
  return { deliver: (data: object) => deliver({ origin: APP, source: parent, data }), slid, answers };
}
export const SOLANA_GENESIS = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
export const wcKeypair = Keypair.fromSeed(new Uint8Array(32).fill(1));
export const wcSolana = wcKeypair.publicKey.toBase58();
export const wcEvm = "0x339608B7006E1952880439FFE996762e198A6A11";
export const phantomPeer = { name: "Phantom", url: "https://phantom.app", description: "", icons: [] };

export function wcSession(topic: string, accounts: string[], options: { peer?: typeof phantomPeer; expiry?: number; solanaMethods?: string[] } = {}) {
  const of = (prefix: string) => accounts.filter((account) => account.startsWith(prefix));
  return {
    topic, expiry: options.expiry ?? Math.floor(Date.now() / 1000) + 3600, peer: { metadata: options.peer ?? phantomPeer },
    namespaces: {
      eip155: { accounts: of("eip155:"), methods: ["eth_sendTransaction", "eth_signTypedData_v4"], events: [] },
      solana: { accounts: of("solana:"), methods: options.solanaMethods ?? ["solana_signTransaction"], events: [] },
    },
  };
}

/// The wallet window with a fake WalletConnect bundle: `sessions` are the stored ones, `approve` answers
/// a new connection, and `replies` answer requests by method.
export function walletConnectWindow(sessions: unknown[], options: { approve?: () => unknown; replies?: Record<string, unknown> } = {}) {
  const context = walletWindow({});
  context.crypto = globalThis.crypto;
  context.TextEncoder = TextEncoder;
  context.signedTransaction = signedTransaction;
  context.transactionMessage = transactionMessage;
  context.hex = hex;
  const calls = { init: [] as unknown[], connect: [] as unknown[], request: [] as { topic: string; chainId: string; expiry: number; request: { method: string; params: unknown } }[], stopped: 0, closed: 0, qr: [] as string[] };
  const client = {
    session: { getAll: () => sessions },
    connect: async (params: unknown) => {
      calls.connect.push(JSON.parse(JSON.stringify(params)));
      return { uri: "wc:topic@2?relay-protocol=irn&symKey=key", approval: async () => options.approve ? options.approve() : assert.fail("no new connection expected") };
    },
    request: async (params: (typeof calls.request)[number]) => {
      calls.request.push(JSON.parse(JSON.stringify(params)));
      const reply = options.replies?.[params.request.method];
      if (reply instanceof Error || (reply && typeof reply === "object" && "code" in reply)) throw reply;
      return reply;
    },
    core: { heartbeat: { stop: () => { calls.stopped++; } }, relayer: { transportClose: async () => { calls.closed++; } } },
    engine: {},
  };
  context.walletConnectBundle = {
    SignClient: { init: async (init: unknown) => { calls.init.push(JSON.parse(JSON.stringify(init))); return client; } },
    qrcode: () => ({ addData: (data: string) => calls.qr.push(data), make() {}, createDataURL: () => "data:image/gif;base64,R0lGODlh" }),
    bs58,
  };
  context.phantomPeer = phantomPeer;
  runInContext("loadWalletConnect = async () => walletConnectBundle; postResult = async (result) => { globalThis.result = result; };", context);
  return { context, calls, phantomId: () => runInContext("walletConnectId(phantomPeer)", context) as Promise<string> };
}
export const OWNER = "0x339608b7006e1952880439ffe996762e198a6a11";
export const REFUSED = "Softfork did not send this action. Return to Softfork to see why.";

const typeFields = (types: string) => types.split(",").map((field) => { const [type, name] = field.split(" "); return { name, type }; });
export const DOMAIN_FIELDS = typeFields("string name,string version,uint256 chainId,address verifyingContract");

/** Typed data as Softfork's server builds it for Hyperliquid (hyperliquid_sign.rs): `types` are the message's fields. */
export function hyperliquidMessage(name: string, types: string, message: Record<string, unknown>, chainId = 42161) {
  const primaryType = `HyperliquidTransaction:${name}`;
  return { domain: { name: "HyperliquidSignTransaction", version: "1", chainId, verifyingContract: `0x${"0".repeat(40)}` }, primaryType,
    types: { EIP712Domain: DOMAIN_FIELDS, [primaryType]: typeFields(types) }, message: { hyperliquidChain: "Mainnet", ...message, nonce: 1 } };
}

export const tradingKeyMessage = (agentAddress: string, agentName = `softfork-web valid_until ${Date.now() + 3_600_000}`) =>
  hyperliquidMessage("ApproveAgent", "string hyperliquidChain,address agentAddress,string agentName,uint64 nonce", { agentAddress, agentName });

const POLYMARKET_ACCOUNT = "0x5526eCCd3822a4cbFbF84C217c5E678e4b8A209A";
const ORDER_FIELDS = "uint256 salt,address maker,address signer,uint256 tokenId,uint256 makerAmount,uint256 takerAmount,uint8 side,uint8 signatureType,uint256 timestamp,bytes32 metadata,bytes32 builder";
/** The market a real order was for, as Polymarket lists it. */
export const POLYMARKET_SHARES = "484018324151602178083676824654534652767030120779187562328369324419138453505";
export const POLYMARKET_CONDITION = "0x0111eeebba4a9e8c5cdaca0b1bcb1df4720000000000000000000000000000000000".slice(0, 66);
export const POLYMARKET_MARKET = { id: "8061437", question: "Will  it rain?", conditionId: POLYMARKET_CONDITION, outcomes: '["No", "Yes"]', clobTokenIds: "[]", positionIds: ["7", POLYMARKET_SHARES] };

/** Typed data as Softfork's server builds it for a Polymarket order (polymarket/orders.rs): a real one, which an account
 * of the newer kind signs around and the owner of an older one signs as it is. */
export function polymarketOrder(change: Record<string, unknown> = {}, around = true, exchange = "0xe3333700cA9d93003F00f0F71f8515005F6c00Aa", version = "3") {
  const zero = `0x${"0".repeat(64)}`, name = "DepositWallet";
  const order = { salt: "1709558868189222", maker: POLYMARKET_ACCOUNT, signer: around ? POLYMARKET_ACCOUNT : OWNER, tokenId: POLYMARKET_SHARES, makerAmount: "3300000", takerAmount: "5000000",
    side: 0, signatureType: around ? 3 : 2, timestamp: "1798025438510", metadata: zero, builder: zero, ...change };
  return { domain: { name: "Polymarket CTF Exchange", version, chainId: 137, verifyingContract: exchange }, primaryType: around ? "TypedDataSign" : "Order",
    types: { EIP712Domain: DOMAIN_FIELDS, Order: typeFields(ORDER_FIELDS), ...(around && { TypedDataSign: typeFields("Order contents,string name,string version,uint256 chainId,address verifyingContract,bytes32 salt") }) },
    message: around ? { contents: order, name, version: "1", chainId: 137, verifyingContract: POLYMARKET_ACCOUNT, salt: zero } : order as Record<string, unknown> };
}

type PolymarketCall = { target: string; value: string; data: string };
/** The same for what a Polymarket account does (polymarket/account.rs). */
export function polymarketCalls(calls: PolymarketCall[], change: Record<string, unknown> = {}) {
  return { domain: { name: "DepositWallet", version: "1", chainId: 137, verifyingContract: POLYMARKET_ACCOUNT }, primaryType: "Batch",
    types: { EIP712Domain: DOMAIN_FIELDS, Call: typeFields("address target,uint256 value,bytes data"), Batch: typeFields("address wallet,uint256 nonce,uint256 deadline,Call[] calls") },
    message: { wallet: POLYMARKET_ACCOUNT, nonce: "4", deadline: "1798094489", calls, ...change } };
}
const abiWord = (value: string | number) => (typeof value === "number" ? value.toString(16) : value.replace("0x", "").toLowerCase()).padStart(64, "0");
export const polymarketCall = (target: string, selector: string, ...words: (string | number)[]): PolymarketCall => ({ target, value: "0", data: `0x${selector}${words.map(abiWord).join("")}` });
const DOLLAR = "0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB", SHARES = "0x4D97DCd97eC945f40cF65F87097ACe5EA0476045", COLLECTOR = "0xAdA100Db00Ca00073811820692005400218FcE1f";
export const POLYMARKET_ALLOWS = polymarketCall(DOLLAR, "095ea7b3", "0xE111180000d2663C0091e4f400237545B87B996B", "f".repeat(64));
export const POLYMARKET_ALLOWS_SHARES = polymarketCall(SHARES, "a22cb465", COLLECTOR, 1);
export const POLYMARKET_PAYS = polymarketCall(DOLLAR, "a9059cbb", `0x${"33".repeat(20)}`, 5_000_000);
export const POLYMARKET_COLLECTS = polymarketCall(COLLECTOR, "01b7037c", DOLLAR, 0, POLYMARKET_CONDITION, 128, 2, 1, 2);

/** Polygon Safe derived from OWNER. Multiple calls use MultiSend's packed CALLs. */
export function polymarketSafe(calls: PolymarketCall[]) {
  const zero = "0x" + "0".repeat(40);
  const packed = calls.map(({ target, value, data }) => "00" + target.slice(2) + abiWord(value) + abiWord((data.length - 2) / 2) + data.slice(2)).join("");
  const single = calls.length === 1;
  return {
    domain: { chainId: 137, verifyingContract: "0xB576fd816d260874Ba025347EAC38436D6149275" }, primaryType: "SafeTx",
    types: { EIP712Domain: DOMAIN_FIELDS.slice(2), SafeTx: typeFields("address to,uint256 value,bytes data,uint8 operation,uint256 safeTxGas,uint256 baseGas,uint256 gasPrice,address gasToken,address refundReceiver,uint256 nonce") },
    message: {
      to: single ? calls[0].target : "0xA238CBeb142c10Ef7Ad8442C6D1f9E89e07e7761", value: single ? calls[0].value : "0",
      data: single ? calls[0].data : "0x8d80ff0a" + abiWord(32) + abiWord(packed.length / 2) + packed.padEnd(Math.ceil(packed.length / 64) * 64, "0"),
      operation: single ? "0" : "1", safeTxGas: "0", baseGas: "0", gasPrice: "0", gasToken: zero, refundReceiver: zero, nonce: "4",
    },
  };
}
