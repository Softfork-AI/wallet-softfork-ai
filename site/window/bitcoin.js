// Bitcoin transfers, which Xverse or MetaMask builds, signs and sends from the approved recipient and amount.
import { current } from "./current.js";
import { connectOnClick, setState, showSummary, walletNote } from "./page.js";
import { postResult } from "./results.js";
import { postRelease } from "./venues.js";
import { bitcoinWallet, discoverWallets, requestWalletSigning, walletId } from "./wallets.js";
async function xverseRequest(wallet, method, params) {
    return satsConnectResult(await wallet.request(method, params), "Xverse");
}
function satsConnectResult(response, walletName) {
    if (response?.error)
        throw Object.assign(new Error(String(response.error.message || `${walletName} rejected the request.`)), { code: response.error.code });
    if (response?.jsonrpc !== "2.0" || response.result === null || typeof response?.result !== "object") {
        throw new Error(`${walletName} returned an unreadable response.`);
    }
    return response.result;
}
function checkedBitcoinAccounts(value, networks, scan = false) {
    if (networks?.bitcoin?.name !== "Mainnet")
        throw new Error("Switch Xverse to Bitcoin mainnet before continuing.");
    if (!Array.isArray(value?.addresses))
        throw new Error("Xverse did not return Bitcoin accounts.");
    const accounts = value.addresses.filter((account) => account.purpose === "payment"
        && ["p2wpkh", "p2sh"].includes(account.addressType)).map((account) => {
        if (typeof account.address !== "string" || !/^(02|03)[0-9a-f]{64}$/i.test(account.publicKey)
            || (account.addressType === "p2wpkh" ? !/^bc1q[a-z0-9]{38}$/.test(account.address) : !/^3[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(account.address))) {
            throw new Error("Xverse returned an invalid Bitcoin payment account.");
        }
        return { address: account.address, publicKey: account.publicKey.toLowerCase(),
            keyType: account.addressType === "p2sh" ? "p2sh-p2wpkh" : "p2wpkh", networkId: "mainnet" };
    });
    if (!accounts.length || (!scan && (accounts.length > 8 || new Set(accounts.map((account) => account.address)).size !== accounts.length))) {
        throw new Error("Xverse must provide a Bitcoin mainnet SegWit payment account.");
    }
    return accounts;
}
export async function bitcoinAccounts(wallet, scan = false) {
    if (wallet.features?.["bitcoin:connect"]) {
        const connected = await wallet.features["bitcoin:connect"].connect({ purposes: ["payment"] });
        return checkedMetaMaskBitcoinAccounts(connected.accounts, scan);
    }
    const connected = await xverseRequest(wallet, "wallet_connect", {
        addresses: ["payment"], network: "Mainnet", message: "Connect your Bitcoin payment account to Softfork.",
    });
    const networks = await xverseRequest(wallet, "wallet_getNetwork", null);
    return checkedBitcoinAccounts(connected, networks, scan);
}
function checkedMetaMaskBitcoinAccounts(accounts, scan = false) {
    const supported = (account) => /^bc1q[a-z0-9]{38}$/.test(account.address)
        && account.chains?.includes("bitcoin:mainnet") && account.features?.includes("bitcoin:signTransaction");
    if (scan && Array.isArray(accounts))
        accounts = accounts.filter(supported);
    else if (!Array.isArray(accounts) || !accounts.length || accounts.length > 8
        || new Set(accounts.map((account) => account.address)).size !== accounts.length || !accounts.every(supported)) {
        throw new Error("Select a Bitcoin mainnet Native SegWit payment account in MetaMask.");
    }
    // MetaMask's Wallet Standard publicKey contains the address bytes, not a signing key.
    return accounts.map((account) => ({ address: account.address, keyType: "p2wpkh", networkId: "mainnet" }));
}
export async function sendBitcoin() {
    const { expectedAddress, publicKey, keyType, recipient, amountSats, walletId: selectedWallet } = current.session;
    const amount = Number(amountSats);
    const mainnetRecipient = /^(?:[13][1-9A-HJ-NP-Za-km-z]{25,34}|bc1[qp][02-9ac-hj-np-z]{10,86}|BC1[QP][02-9AC-HJ-NP-Z]{10,86})$/;
    if (typeof amountSats !== "string" || !/^[1-9][0-9]{0,15}$/.test(amountSats) || amount > 2_100_000_000_000_000
        || typeof recipient !== "string" || !mainnetRecipient.test(recipient)
        || typeof expectedAddress !== "string" || typeof publicKey !== "string"
        || !["p2wpkh", "p2sh-p2wpkh"].includes(keyType) || !["metamask", "xverse"].includes(selectedWallet)) {
        throw new Error("The Bitcoin transfer request is invalid.");
    }
    showSummary(typeof current.session.summary === "string" ? current.session.summary : "");
    walletNote.textContent = "Review the payment account, recipient, amount and fee in your wallet. Confirming sends the transaction.";
    walletNote.hidden = false;
    const walletName = selectedWallet === "metamask" ? "MetaMask" : "Xverse";
    let provider, account;
    let changed = false;
    const cleanup = [];
    try {
        if (selectedWallet === "metamask") {
            const wallets = await discoverWallets();
            const wallet = wallets.find((item) => item.bitcoin && walletId(item) === selectedWallet)?.bitcoin;
            provider = wallet?.features?.["sats-connect:"]?.provider;
            if (typeof provider?.request !== "function")
                throw new Error("This browser did not find a MetaMask version that can send Bitcoin.");
            if (!wallet.accounts?.length)
                await connectOnClick(walletName, () => bitcoinAccounts(wallet));
            [account] = checkedMetaMaskBitcoinAccounts(wallet.accounts);
        }
        else {
            provider = bitcoinWallet();
            if (!provider)
                throw new Error("Xverse was not found in this browser profile.");
            if (typeof provider.addListener === "function") {
                for (const eventName of ["accountChange", "networkChange", "disconnect"]) {
                    const remove = provider.addListener({ eventName, cb: () => { changed = true; } });
                    if (typeof remove === "function")
                        cleanup.push(remove);
                }
            }
            const [current, networks] = await Promise.all([
                xverseRequest(provider, "wallet_getAccount", null), xverseRequest(provider, "wallet_getNetwork", null),
            ]);
            [account] = checkedBitcoinAccounts(current, networks);
        }
        if (changed || account?.address !== expectedAddress || account.keyType !== keyType
            || selectedWallet === "xverse" && account.publicKey !== publicKey.toLowerCase()) {
            throw new Error(`Select the Bitcoin payment account you approved in ${walletName}, then prepare the transfer again.`);
        }
        setState("waiting", `Review the Bitcoin transfer in ${walletName}…`);
        current.sendAttempted = true;
        const sent = satsConnectResult(await requestWalletSigning(provider, {
            chain: "bitcoin", method: "request", args: ["sendTransfer", { recipients: [{ address: recipient, amount }] }],
        }), walletName);
        const txId = typeof sent.txid === "string" ? sent.txid.toLowerCase() : "";
        if (!/^[0-9a-f]{64}$/.test(txId))
            throw new Error("The wallet did not return a valid Bitcoin transaction ID.");
        try {
            await postResult({ ok: true, address: account.address, publicKey, keyType, networkId: "mainnet", walletId: selectedWallet, txId });
        }
        catch (_) {
            setState("error", `Your wallet reported transaction ${txId}. Return to Softfork and enter this ID in Activity if the transfer is still waiting.`);
            return;
        }
        setState("done", `Sent by ${walletName}. Return to Softfork to check transaction ${txId}.`);
    }
    finally {
        for (const remove of cleanup)
            remove();
    }
}
// Resend: no wallet signs again. Rust answers this window's acknowledgement with the transaction the
// wallet signed earlier, once its checks pass, and the window posts those same bytes.
export async function postBitcoin() {
    if (!/^[0-9a-f]{64}$/.test(current.session.txid))
        throw new Error("The Bitcoin resend request is invalid.");
    showSummary(typeof current.session.summary === "string" ? current.session.summary : "");
    walletNote.textContent = `Transaction ${current.session.txid}, signed earlier in your wallet. No wallet is asked to sign again.`;
    walletNote.hidden = false;
    await postRelease(await postResult({ ok: true }));
}
