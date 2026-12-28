// Solana transactions, signed by Phantom, another browser wallet, a Ledger or a wallet app.
import { base58, fromBase64, toBase64 } from "../bytes.js";
import { signedTransaction, SOLANA_APP, transactionMessage } from "../ledger.js";
import { current } from "./current.js";
import { ledgerAccount } from "./ledger.js";
import { card, connectOnClick, setState, walletNote } from "./page.js";
import { postResult } from "./results.js";
import { postRelease } from "./venues.js";
import { isWalletConnect, WALLETCONNECT_CHAINS, walletConnectAccount, walletConnectFor, walletConnectModule, walletConnectName, walletConnectSign } from "./walletconnect.js";
import { discoverWallets, requestWalletSigning, settleOrNull, walletId } from "./wallets.js";
export async function solanaAccounts(wallet) {
    const { accounts } = await wallet.features["standard:connect"].connect();
    return (accounts || []).filter((account) => !current.session.scan || (account.chains ?? wallet.chains)?.includes("solana:mainnet"))
        .map((account) => account.address).filter((address) => typeof address === "string");
}
// Ledger signs the staged message with the key at whichever common path holds the account.
// The device shows most protocol transactions as a hash; Softfork's review stands beside it.
async function signWithLedger() {
    const { ledger, path } = await ledgerAccount(SOLANA_APP, "solana", "The Ledger clear-signs a plain transfer and shows anything else as a hash, which needs Blind signing on in the Solana app's settings. A hash cannot be read on the device, so compare the action in Softfork before you confirm.");
    const unsigned = fromBase64(current.session.messageBase64);
    const signature = await requestWalletSigning(ledger, {
        chain: "solana", method: "solanaSign", args: [path, transactionMessage(unsigned)],
    });
    await ledger.device.close().catch(() => { });
    return { publicKey: current.session.expectedAddress, signedTransaction: toBase64(signedTransaction(unsigned, signature)), walletId: "ledger" };
}
// The wallet returns the signed transaction, or only its signature, which goes into the staged
// bytes' slot. Either way Softfork checks the bytes and the signature before this window posts them.
function walletConnectSigned(unsigned, reply) {
    if (typeof reply?.transaction === "string")
        return reply.transaction;
    let signature;
    try {
        signature = walletConnectModule.bs58.decode(String(reply?.signature));
    }
    catch (_) { }
    if (signature?.length !== 64)
        throw new Error("The wallet returned an invalid signature.");
    return toBase64(signedTransaction(unsigned, signature));
}
async function signWithWalletConnect() {
    const connection = await walletConnectFor(WALLETCONNECT_CHAINS.solana, "solana_signTransaction");
    // Softfork asks a wallet to send only after saving its row. A session paired before the wallet
    // could be asked to send never approved it, so that wallet signs instead, with no new QR code.
    if (current.session.send && walletConnectAccount(connection.wcSession, [connection.chainId], "solana_signAndSendTransaction", current.session.expectedAddress)) {
        current.sendAttempted = true;
        const reply = await walletConnectSign(connection, "solana", {
            method: "solana_signAndSendTransaction", params: { transaction: current.session.messageBase64 },
        });
        let signature;
        try {
            signature = walletConnectModule.bs58.decode(String(reply?.signature));
        }
        catch (_) { }
        if (signature?.length !== 64)
            throw new Error("The wallet did not report the signature of the transaction it sent. Return to Softfork; it checks whether it landed.");
        return { publicKey: current.session.expectedAddress, signature: base58(signature), walletId: connection.walletId, submissionAttempted: true, sentBy: walletConnectName(connection.wcSession.peer?.metadata) };
    }
    const reply = await walletConnectSign(connection, "solana", {
        method: "solana_signTransaction", params: { transaction: current.session.messageBase64, pubkey: current.session.expectedAddress },
    });
    return { publicKey: current.session.expectedAddress, signedTransaction: walletConnectSigned(fromBase64(current.session.messageBase64), reply), walletId: connection.walletId };
}
// Signing goes to the wallet that holds the account. Phantom keeps its proven direct path;
// any other Solana wallet signs through the Wallet Standard with the raw bytes.
async function signWithStandard(walletIdWanted) {
    const wallets = await discoverWallets();
    const item = wallets.find((candidate) => candidate.solana && walletId(candidate) === walletIdWanted);
    if (!item)
        throw new Error("The wallet that holds this account was not found in this browser.");
    let { accounts } = (await settleOrNull(item.solana.features["standard:connect"].connect({ silent: true }), 1500)) || { accounts: [] };
    if (!accounts || !accounts.length) {
        ({ accounts } = await connectOnClick(item.name, () => item.solana.features["standard:connect"].connect()));
    }
    const account = (accounts || []).find((candidate) => candidate.address === current.session.expectedAddress);
    if (!account)
        throw new Error(`${item.name} is not offering the account this action was prepared for. Select it in the wallet and try again.`);
    const bytes = fromBase64(current.session.messageBase64);
    const sender = current.session.send ? item.solana.features["solana:signAndSendTransaction"] : undefined;
    if (typeof sender?.signAndSendTransaction === "function") {
        current.sendAttempted = true;
        const [sent] = await requestWalletSigning(sender, {
            chain: "solana", method: "signAndSendTransaction",
            args: [{ account, chain: "solana:mainnet", transaction: bytes, options: { preflightCommitment: "confirmed" } }],
        });
        if (Object.prototype.toString.call(sent?.signature) !== "[object Uint8Array]" || sent.signature.length !== 64) {
            throw new Error(`${item.name} did not report the signature of the transaction it sent. Return to Softfork; it checks whether it landed.`);
        }
        return { publicKey: account.address, signature: base58(sent.signature), walletId: walletId(item), submissionAttempted: true, sentBy: item.name };
    }
    const [signed] = await requestWalletSigning(item.solana.features["solana:signTransaction"], {
        chain: "solana", method: "signTransaction", args: [{ transaction: bytes, account, chain: "solana:mainnet" }],
    });
    if (!signed || !signed.signedTransaction)
        throw new Error(`${item.name} returned an unsupported signed transaction.`);
    return { publicKey: account.address, signedTransaction: toBase64(new Uint8Array(signed.signedTransaction)), walletId: walletId(item) };
}
function publicKeyText(value) {
    return value && typeof value.toString === "function" ? value.toString() : "";
}
async function connectedAddress(provider) {
    if (provider.isConnected && provider.publicKey)
        return publicKeyText(provider.publicKey);
    const trusted = await settleOrNull(provider.connect({ onlyIfTrusted: true }), 1500);
    if (trusted && (trusted.publicKey || provider.publicKey))
        return publicKeyText(trusted.publicKey || provider.publicKey);
    const connected = await connectOnClick("Phantom", () => provider.connect());
    return publicKeyText(connected.publicKey || provider.publicKey);
}
export async function signWithOtherWallet() {
    setState("waiting", "Waiting for your wallet…");
    const result = current.session.walletId === "ledger" ? await signWithLedger()
        : isWalletConnect(current.session.walletId) ? await signWithWalletConnect() : await signWithStandard(current.session.walletId);
    if (result.submissionAttempted) {
        // The wallet sent it: nothing is left to post, and Softfork settles its row from its own reads,
        // so an answer it no longer waits for changes nothing.
        const { sentBy, ...sent } = result;
        await postResult({ ok: true, ...sent }).catch(() => { });
        setState("done", `Sent by ${sentBy}. Return to Softfork; it checks that it landed.`);
        return;
    }
    await postRelease(await postResult({ ok: true, ...result }));
}
export async function signWithPhantom() {
    setState("waiting", "Waiting for Phantom…");
    const provider = window.phantom && window.phantom.solana;
    if (!provider || !provider.isPhantom) {
        throw new Error("Phantom was not found in this browser profile. Set a browser profile with Phantom as your default, then start the request again in Softfork.");
    }
    if (typeof provider.on === "function") {
        provider.on("accountChanged", () => { current.accountChanged = true; });
    }
    if (current.session.kind === "disconnect") {
        await provider.disconnect();
        await postResult({ ok: true });
    }
    else {
        const publicKey = await connectedAddress(provider);
        // Phantom's own path signs with the account selected in Phantom; another of its accounts
        // signs through the Wallet Standard, which names the account.
        if (publicKey !== current.session.expectedAddress) {
            await postRelease(await postResult({ ok: true, ...await signWithStandard("phantom") }));
            return;
        }
        // Phantom queues requests per site and shows one at a time; a stale tab or a dismissed
        // dialog can hold the queue, and only the toolbar icon reveals it. While it is locked, some
        // browsers show no window of it either.
        const stalled = setTimeout(() => {
            if (card.dataset.state !== "waiting")
                return;
            walletNote.textContent = "Phantom did not open? Click its icon in the browser toolbar and unlock it: the request is waiting there. If it is not, an older Softfork tab may still hold one. Close that tab, then start again.";
            walletNote.hidden = false;
        }, 3000);
        const signed = await requestWalletSigning(provider, {
            chain: "solana", method: "request", args: [{ method: "signTransaction", params: { message: current.session.message } }],
        });
        clearTimeout(stalled);
        if (!signed || typeof signed.serialize !== "function") {
            throw new Error("Phantom returned an unsupported signed transaction.");
        }
        await postRelease(await postResult({
            ok: true,
            publicKey,
            signedTransaction: toBase64(new Uint8Array(signed.serialize())),
            walletId: "phantom",
        }));
        return;
    }
    setState("done", "Done. Return to Softfork.");
}
export function usesPhantom(walletIdWanted) {
    return !walletIdWanted || walletIdWanted === "phantom";
}
