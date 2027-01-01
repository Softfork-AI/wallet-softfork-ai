// Both wallets sign only. Softfork verifies and saves the signature before this window broadcasts.
import { checkBitcoinRelease, checkSignedPsbt, readBitcoin } from "../bitcoin.js";
import { bitcoinReview } from "../wallet-review.js";
import { checkSessionExpiry, current } from "./current.js";
import { errorMessage } from "./errors.js";
import { connectOnClick, setState, showLines, showSummary, title, walletNote } from "./page.js";
import { postResult } from "./results.js";
import { postRelease } from "./venues.js";
import { bitcoinWallet, discoverWallets, requestWalletSigning, walletId } from "./wallets.js";
async function xverseRequest(wallet, method, params) {
    return xverseResult(await wallet.request(method, params));
}
function xverseResult(response) {
    if (response?.error)
        throw Object.assign(new Error(String(response.error.message || "Xverse rejected the request.")), { code: response.error.code });
    if (response?.jsonrpc !== "2.0" || response.result === null || typeof response?.result !== "object") {
        throw new Error("Xverse returned an unreadable response.");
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
export async function signBitcoin() {
    const session = current.session;
    const { expectedAddress, publicKey, keyType, psbt, inputIndexes, walletId: selectedWallet } = session;
    const { txid } = readBitcoin(session);
    const metamask = selectedWallet === "metamask";
    if (!metamask && selectedWallet !== "xverse")
        throw new Error("Choose MetaMask or Xverse for Bitcoin.");
    const name = metamask ? "MetaMask" : "Xverse";
    showLines(bitcoinReview(session).lines, "Bitcoin");
    const wallet = metamask ? (await discoverWallets()).find((item) => item.bitcoin && walletId(item) === selectedWallet)?.bitcoin
        : bitcoinWallet();
    if (!wallet || metamask && typeof wallet.client?.invokeMethod !== "function") {
        title.textContent = `${name} unavailable`;
        throw new Error(`This browser did not find a version of ${name} that can sign the Bitcoin transaction.`);
    }
    if (metamask && !wallet.accounts?.length)
        await connectOnClick(name, () => bitcoinAccounts(wallet));
    const provider = metamask ? wallet.features["sats-connect:"]?.provider : wallet;
    let changed = false;
    const checkAccount = async () => {
        let account;
        if (metamask)
            [account] = checkedMetaMaskBitcoinAccounts(wallet.accounts);
        else {
            const [connected, networks] = await Promise.all([
                xverseRequest(wallet, "wallet_getAccount", { addresses: ["payment"] }), xverseRequest(wallet, "wallet_getNetwork", null),
            ]);
            [account] = checkedBitcoinAccounts(connected, networks);
        }
        if (changed || session !== current.session || account.address !== expectedAddress || account.keyType !== keyType
            || !metamask && account.publicKey !== publicKey.toLowerCase()) {
            throw new Error(`Select the Bitcoin payment account you approved in ${name}, then prepare the transfer again.`);
        }
        checkSessionExpiry();
    };
    const cleanup = [];
    try {
        if (typeof provider?.addListener === "function") {
            for (const eventName of ["accountChange", "networkChange", "disconnect"]) {
                const remove = provider.addListener({ eventName, cb: () => { changed = true; } });
                if (typeof remove === "function")
                    cleanup.push(remove);
            }
        }
        await checkAccount();
        walletNote.textContent = `Check the payment and fee in ${name}. Softfork verifies the signed transaction before sending it.`;
        walletNote.hidden = false;
        setState("waiting", `Review the Bitcoin transfer in ${name}…`);
        // MetaMask's Sats Connect wrapper forces fill:true and would replace the approved inputs and fee.
        const signed = metamask ? await requestWalletSigning(wallet.client, {
            chain: "bitcoin", method: "invokeMethod", args: [{ scope: "bip122:000000000019d6689c085ae165831e93", request: {
                        method: "signPsbt", params: { psbt, account: { address: expectedAddress }, options: { fill: false, broadcast: false } },
                    } }],
        }) : xverseResult(await requestWalletSigning(wallet, {
            chain: "bitcoin", method: "request", args: ["signPsbt", { psbt, signInputs: { [expectedAddress]: inputIndexes }, broadcast: false }],
        }));
        if (signed?.txid != null)
            throw new Error(`${name} reported a broadcast. Check wallet activity before retrying.`);
        const signedPsbt = signed?.psbt;
        checkSignedPsbt(psbt, signedPsbt);
        await checkAccount();
        await releaseBitcoin({ ok: true, address: expectedAddress, publicKey, keyType, networkId: "mainnet",
            walletId: selectedWallet, signedPsbt }, txid);
    }
    finally {
        walletNote.hidden = true;
        for (const remove of cleanup)
            remove();
    }
}
async function releaseBitcoin(result, txid) {
    const release = await postResult(result);
    try {
        checkSessionExpiry();
        checkBitcoinRelease(release?.venue === "bitcoin" ? release.body : undefined, txid);
    }
    catch (error) {
        // The result was already accepted. Do not send a second answer for this request.
        setState("error", errorMessage(error));
        return;
    }
    await postRelease(release);
}
// A resend acknowledges the saved transaction without requesting another signature.
export async function postBitcoin() {
    if (!/^[0-9a-f]{64}$/.test(current.session.txid))
        throw new Error("The Bitcoin resend request is invalid.");
    showSummary(typeof current.session.summary === "string" ? current.session.summary : "");
    walletNote.textContent = `Transaction ${current.session.txid}, signed earlier in your wallet. No wallet is asked to sign again.`;
    walletNote.hidden = false;
    await releaseBitcoin({ ok: true }, current.session.txid);
}
