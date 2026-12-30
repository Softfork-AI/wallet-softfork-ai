// The wallets this browser has, whichever way they announce themselves, and the one place that asks them to sign.
import { checkSessionExpiry, current } from "./current.js";
/** The window chooses the wallet method and passes these arguments through directly. */
export function requestWalletSigning(wallet, input) {
    checkSessionExpiry();
    return wallet[input.method](...input.args);
}
export function bitcoinWallet() {
    const wallet = window.XverseProviders?.BitcoinProvider;
    return wallet && typeof wallet.request === "function" ? wallet : null;
}
function alephiumWallet() {
    const wallet = window.alephiumProviders && window.alephiumProviders.alephium;
    return wallet && wallet.id === "alephium" && wallet.name === "Alephium"
        && typeof wallet.enable === "function" && typeof wallet.getSelectedAccount === "function"
        && typeof wallet.signUnsignedTx === "function" ? wallet : null;
}
export function waitForAlephiumWallet() {
    const wallet = alephiumWallet();
    if (wallet)
        return Promise.resolve(wallet);
    return new Promise((resolve) => {
        const event = "alephiumProviders/alephium#initialized";
        const finish = (wallet) => {
            clearTimeout(timeout);
            window.removeEventListener(event, initialized);
            resolve(wallet);
        };
        const initialized = () => {
            const wallet = alephiumWallet();
            if (wallet)
                finish(wallet);
        };
        window.addEventListener(event, initialized);
        const timeout = setTimeout(() => finish(null), 5000);
        initialized();
    });
}
// A wallet in several registries is one tile with all its chains.
// Only a request with Alephium switched on waits up to 5 s for its extension to load; any
// other takes it only if it is already there, so it is not held up by a missing extension.
export async function discoverWallets() {
    const alephiumReady = chainAdded("alephium") && walletAdded({ name: "Alephium" }) ? waitForAlephiumWallet() : null;
    const standard = [];
    const evm = [];
    const registry = { register: (...wallets) => { standard.push(...wallets); return () => { }; } };
    const onRegister = (event) => { try {
        event.detail(registry);
    }
    catch (_) { } };
    const onAnnounce = (event) => { const { detail } = event; if (detail && detail.provider)
        evm.push(detail); };
    window.addEventListener("wallet-standard:register-wallet", onRegister);
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: registry }));
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    await new Promise((resolve) => setTimeout(resolve, 500));
    window.removeEventListener("wallet-standard:register-wallet", onRegister);
    window.removeEventListener("eip6963:announceProvider", onAnnounce);
    const byName = new Map();
    const entry = (name, icon) => {
        const key = name.toLowerCase();
        if (!byName.has(key))
            byName.set(key, { name, icon, solana: null, evm: null, alephium: null, bitcoin: null });
        return byName.get(key);
    };
    for (const wallet of standard) {
        if (!wallet || !wallet.name || !wallet.features)
            continue;
        if (wallet.features["standard:connect"] && (wallet.chains || []).some((chain) => String(chain).startsWith("solana:"))) {
            entry(String(wallet.name), wallet.icon).solana = wallet;
        }
        if (String(wallet.name).toLowerCase() === "metamask" && wallet.chains?.includes("bitcoin:mainnet")
            && typeof wallet.features["bitcoin:connect"]?.connect === "function"
            && typeof wallet.client?.invokeMethod === "function") {
            entry(String(wallet.name), wallet.icon).bitcoin = wallet;
        }
    }
    for (const announced of evm) {
        const info = announced.info || {};
        entry(String(info.name || "EVM wallet"), info.icon).evm = announced.provider;
    }
    const alephium = alephiumReady ? await alephiumReady : alephiumWallet();
    if (alephium)
        entry(alephium.name, alephium.icon).alephium = alephium;
    const bitcoin = bitcoinWallet();
    if (bitcoin)
        entry("Xverse", null).bitcoin = bitcoin;
    // A Ledger is not an extension: it is offered wherever the browser can reach one over WebHID.
    if (navigator.hid)
        byName.set("ledger", { name: "Ledger", icon: "/ledger.png", solana: "ledger", evm: "ledger", ledger: true });
    // WalletConnect needs nothing in the browser: a wallet app scans a QR code.
    byName.set("walletconnect", { name: "WalletConnect", icon: null, solana: "walletconnect", evm: "walletconnect", walletConnect: true });
    return [...byName.values()];
}
// One id per wallet, whichever registries announced it: the name its tile is merged by, as
// Softfork stores it. An id from the EVM registry's rdns made Phantom "app.phantom" or "phantom"
// by its Ethereum setting.
export function walletId(item) {
    return item.name.trim().toLowerCase();
}
// The wallet connector a wallet belongs to, by its id, as Softfork maps it.
export function walletConnector(item) {
    const id = walletId(item);
    if (["metamask", "phantom", "ledger", "xverse", "walletconnect"].includes(id))
        return id;
    return id === "alephium" ? "alephium_wallet" : "other_wallets";
}
export const WALLET_CONNECTOR_NAMES = {
    metamask: "MetaMask", phantom: "Phantom", walletconnect: "WalletConnect", ledger: "Ledger", xverse: "Xverse",
    alephium_wallet: "Alephium Extension Wallet", other_wallets: "Other browser wallets",
};
// The chain connector of each account chain, and its name.
const CHAIN_CONNECTORS = { solana: "solana", evm: "ethereum", alephium: "alephium", bitcoin: "bitcoin" };
export const CHAIN_NAMES = { solana: "Solana", evm: "Ethereum", alephium: "Alephium", bitcoin: "Bitcoin" };
export const chainAdded = (chain) => Array.isArray(current.session.chains) && current.session.chains.includes(CHAIN_CONNECTORS[chain]);
export const walletAdded = (wallet) => Array.isArray(current.session.wallets) && current.session.wallets.includes(walletConnector(wallet));
export const walletChains = (wallet) => Object.keys(CHAIN_NAMES).filter((chain) => wallet[chain]);
export const needsSetup = (wallet) => !walletAdded(wallet) || !walletChains(wallet).some(chainAdded);
// Every wallet the page saw, for Softfork's Settings: no connection, nothing approved.
export function catalogue(wallets) {
    return wallets.map((item) => ({
        id: walletId(item),
        name: item.name,
        icon: typeof item.icon === "string" && item.icon.startsWith("data:image/") ? item.icon : undefined,
        chains: walletChains(item),
    }));
}
export function validSharedAddress(chain, address) {
    return (chain === "evm" ? /^0x[0-9a-fA-F]{40}$/ : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/).test(address);
}
// Ledger's first Ethereum paths overlap, and WalletConnect lists an address once per network.
export function uniqueSharedAccounts(accounts) {
    const unique = [];
    for (const account of accounts) {
        if (unique.some((other) => account.chain === other.chain && sameAddress(account.address, other.address)))
            continue;
        unique.push(account);
        if (current.session?.scan && unique.length > 32)
            throw new Error("Share up to 32 accounts at a time in your wallet, then scan again.");
    }
    return unique;
}
export const sameAddress = (one, other) => one.startsWith("0x") ? one.toLowerCase() === other.toLowerCase() : one === other;
// A silent connect on an origin the wallet does not trust may hang instead of failing;
// give it a moment, then fall back to the button either way.
export function settleOrNull(promise, milliseconds) {
    return Promise.race([
        promise.catch(() => null),
        new Promise((resolve) => setTimeout(() => resolve(null), milliseconds)),
    ]);
}
