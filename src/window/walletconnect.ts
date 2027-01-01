// WalletConnect: a wallet app, usually on a phone, signs over WalletConnect's relay.
import { hex } from "../bytes.ts";
import { current } from "./current.ts";
import { byId, setState } from "./page.ts";
import { type Extension, requestWalletSigning, sameAddress, type SharedAccount, uniqueSharedAccounts, validSharedAddress, type WalletConnectCall, type WalletSigningInput } from "./wallets.ts";

// WalletConnect: a wallet app, usually on a phone, signs over WalletConnect's relay. The SDK is
// a bundle served beside this page and loaded only when WalletConnect is used.
export const WALLETCONNECT_CHAINS = {
  evm: ["eip155:1", "eip155:56", "eip155:42161", "eip155:137", "eip155:8453"],
  // Mainnet's genesis id, then the older id some wallets still use.
  solana: ["solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", "solana:4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZ"],
};

export const WALLETCONNECT_NAMESPACES = {
  eip155: { chains: WALLETCONNECT_CHAINS.evm, methods: ["eth_sendTransaction", "eth_signTypedData_v4"], events: [] },
  solana: { chains: WALLETCONNECT_CHAINS.solana, methods: ["solana_signTransaction", "solana_signAndSendTransaction"], events: [] },
};

const walletConnectQr = byId<HTMLImageElement>("walletconnect-qr");
export let walletConnectModule: typeof import("../walletconnect.ts");
let walletConnect: Extension;
/** A wallet app as it describes itself, and what it approved. */
type Metadata = { name?: string; url?: string };
type WalletConnectSession = { topic: string; expiry: number; peer?: { metadata?: Metadata }; namespaces?: Record<string, { accounts?: string[]; methods?: string[] }> };
type Connection = { client: Extension; wcSession: WalletConnectSession; walletId: string; chainId: string; address: string };
export const isWalletConnect = (id: unknown): id is string => typeof id === "string" && id.startsWith("walletconnect:");

function loadWalletConnect() {
  return import("../walletconnect.ts");
}

export async function walletConnectClient() {
  walletConnectModule ??= await loadWalletConnect();
  walletConnect ??= await walletConnectModule.SignClient.init({
    projectId: "fdfe94fe858bcd40d1640b9c8a3eb833",
    metadata: { name: "Softfork", description: "Self-custodial DeFi app", url: location.origin, icons: [] },
    telemetryEnabled: false,
  });
  // Otherwise each request tells the relay, in plain text, its method, chain and contract.
  walletConnect.engine.getTVFParams = () => ({});
  return walletConnect;
}

// Once this tab's request is over it lets go of the relay and the store: an idle client still
// rewrites its whole session list when one expires, which would undo a newer tab's sessions.
export async function closeWalletConnect() {
  if (!walletConnect) return;
  walletConnect.core.heartbeat.stop();
  await walletConnect.core.relayer.transportClose().catch(() => {});
  walletConnect = undefined;
}

// One id per wallet app, kept when a session expires and is made again, that never contains
// its name: a hash of the URL in its metadata.
export async function walletConnectId(metadata?: Metadata) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(metadata?.url || metadata?.name || "")));
  return `walletconnect:${hex(new Uint8Array(digest).subarray(0, 8))}`;
}

// The wallet names itself, so the name always says how it connects; it fits Rust's 40 bytes
// and has no control or direction characters that could hide the suffix.
export function walletConnectName(metadata?: Metadata) {
  let name = String(metadata?.name || "").replace(/[\p{Cc}\p{Cf}]/gu, "").trim() || "Wallet";
  while (new TextEncoder().encode(name).length > 22) name = Array.from(name).slice(0, -1).join("").trim();
  return `${name} via WalletConnect`;
}

// A session's accounts on the chosen chains, one per chain and address: it lists an EVM
// address once per approved network, and Solana under either chain id.
export function walletConnectAccounts(wcSession: WalletConnectSession, chains: string[], wallet: { id: string; name: string }) {
  const added: (SharedAccount & { wallet: { id: string; name: string } })[] = [];
  for (const caip10 of Object.values(wcSession.namespaces || {}).flatMap((namespace) => namespace.accounts || [])) {
    const [namespace, reference, address = ""] = String(caip10).split(":");
    const chainId = `${namespace}:${reference}`;
    const chain = WALLETCONNECT_CHAINS.evm.includes(chainId) ? "evm" : WALLETCONNECT_CHAINS.solana.includes(chainId) ? "solana" : null;
    if (!chain || !chains.includes(chain) || !validSharedAddress(chain, address)) continue;
    added.push({ chain, address, wallet });
  }
  const unique = uniqueSharedAccounts(added);
  return current.session?.scan ? unique : unique.slice(0, 8);
}

// Where a live session can call `method` for `address`: the first of `chainIds` it approved,
// and the address as the wallet spells it.
export function walletConnectAccount(wcSession: WalletConnectSession, chainIds: string[], method: string, address: string) {
  if (!(wcSession.expiry * 1000 > Date.now())) return null;
  for (const chainId of chainIds) {
    for (const namespace of Object.values(wcSession.namespaces || {})) {
      if (!namespace.methods?.includes(method)) continue;
      const found = (namespace.accounts || []).map(String).find((account) => account.startsWith(`${chainId}:`) && sameAddress(account.slice(chainId.length + 1), address));
      if (found) return { chainId, address: found.slice(chainId.length + 1) };
    }
  }
  return null;
}

// A new session from a QR code the wallet app scans, once the wallet approves it.
export async function connectWalletConnect(client: Extension, text: string, optionalNamespaces: object = WALLETCONNECT_NAMESPACES): Promise<WalletConnectSession> {
  setState("waiting", "Starting WalletConnect…");
  const { uri, approval } = await client.connect({ optionalNamespaces });
  const qr = walletConnectModule.qrcode(0, "M");
  qr.addData(uri, "Byte");
  qr.make();
  walletConnectQr.src = qr.createDataURL(4);
  walletConnectQr.hidden = false;
  setState("waiting", text);
  try {
    return await approval();
  } finally {
    walletConnectQr.hidden = true;
  }
}

// A live session of the account's wallet that can call `method` for the expected address; else
// a new one from the QR code, which goes on only if the wallet approved that exact address.
export async function walletConnectFor(chainIds: string[], method: string): Promise<Connection> {
  const client = await walletConnectClient();
  for (const wcSession of client.session.getAll()) {
    const account = walletConnectAccount(wcSession, chainIds, method, current.session.expectedAddress);
    if (account && await walletConnectId(wcSession.peer?.metadata) === current.session.walletId) return { client, wcSession, walletId: current.session.walletId, ...account };
  }
  // Only a legacy Safe exit needs personal_sign, and only on Polygon.
  const scope = method === "personal_sign" ? { eip155: { chains: chainIds, methods: [method], events: [] } } : undefined;
  const wcSession = await connectWalletConnect(client, "This account's wallet is not connected. Scan this code with the wallet app that holds it, then approve the connection.", scope);
  // Only the wallet chosen in Softfork signs: another app holding the address is refused before it is asked.
  if (await walletConnectId(wcSession.peer?.metadata) !== current.session.walletId) {
    throw new Error(`${walletConnectName(wcSession.peer?.metadata)} is not the wallet chosen to sign this action. Scan the code with the chosen wallet app, or pick this one under Sign with in Softfork.`);
  }
  const account = walletConnectAccount(wcSession, chainIds, method, current.session.expectedAddress);
  if (!account) throw new Error(`${walletConnectName(wcSession.peer?.metadata)} did not approve the account this action was prepared for on this network.`);
  return { client, wcSession, walletId: current.session.walletId, ...account };
}

export function walletConnectSign({ client, wcSession, chainId }: Connection, chain: WalletSigningInput["chain"], request: WalletConnectCall) {
  setState("waiting", `Confirm in ${walletConnectName(wcSession.peer?.metadata)}…`);
  // WalletConnect's shortest expiry; Softfork itself waits 90 seconds.
  return requestWalletSigning(client, {
    chain, method: "request", args: [{ topic: wcSession.topic, chainId, request, expiry: 300 }],
  } as WalletSigningInput);
}
