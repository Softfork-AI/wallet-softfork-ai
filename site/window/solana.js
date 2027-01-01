// Solana transactions, signed by Phantom, another browser wallet, a Ledger or a wallet app.
import { base58, fromBase58, fromBase64, toBase64 } from "../bytes.js";
import { signedTransaction, SOLANA_APP, transactionMessage } from "../ledger.js";
import { current } from "./current.js";
import { ledgerAccount } from "./ledger.js";
import { connectOnClick, setState, withPhantomReminder } from "./page.js";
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
    const transaction = pricedTransaction(fromBase64(current.session.messageBase64));
    const reply = await walletConnectSign(connection, "solana", {
        method: "solana_signTransaction", params: { transaction: toBase64(transaction), pubkey: current.session.expectedAddress },
    });
    return { publicKey: current.session.expectedAddress, signedTransaction: walletConnectSigned(transaction, reply), walletId: connection.walletId };
}
// A wallet adds its own price to a transaction without one, and it can be above the reviewed cap.
// Offer 10,000 micro-lamports per unit (at most 14,000 lamports). Rust still checks the fee and
// every signed instruction.
function pricedTransaction(unsigned) {
    const message = transactionMessage(unsigned);
    // Reviewed legacy messages have one signer and single-byte key and instruction counts.
    const keys = message[3], keysEnd = 4 + 32 * keys;
    const countAt = keysEnd + 32; // skip the blockhash
    if (message[0] !== 1 || message[1] !== 0 || !message[countAt])
        return unsigned;
    const program = fromBase58("ComputeBudget111111111111111111111111111111");
    const price = new Uint8Array(12);
    price.set([keys, 0, 9, 3]); // program index, no accounts, data length, SetComputeUnitPrice
    new DataView(price.buffer).setBigUint64(4, 10000n, true);
    if (unsigned.length + program.length + price.length > 1232)
        return unsigned;
    for (let at = 4; at < keysEnd; at += 32) {
        if (program.every((byte, i) => byte === message[at + i]))
            return unsigned;
    }
    // Append a read-only key so all original account indices and privileges stay the same.
    return Uint8Array.from([
        ...unsigned.subarray(0, 65), message[0], message[1], message[2] + 1, keys + 1,
        ...message.subarray(4, keysEnd), ...program, ...message.subarray(keysEnd, countAt),
        message[countAt] + 1, ...price, ...message.subarray(countAt + 1),
    ]);
}
// Solflare's Wallet Standard method returns a whole transaction and can replace the price.
// Its signTransaction request signs the fixed transaction message and returns only a signature.
async function signWithSolflare(unsigned, address) {
    const provider = window.solflare;
    if (!provider?.isSolflare || typeof provider.request !== "function" || publicKeyText(provider.publicKey) !== address) {
        throw new Error("Select the reviewed account in the Solflare extension and try again.");
    }
    const transaction = pricedTransaction(unsigned);
    const reply = await requestWalletSigning(provider, {
        chain: "solana", method: "request", args: [{ method: "signTransaction", params: { message: base58(transactionMessage(transaction)) } }],
    });
    if (reply?.publicKey !== address)
        throw new Error("Solflare returned a different account. Nothing was sent.");
    if (typeof reply.signature !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(reply.signature)) {
        throw new Error("Solflare did not return a transaction signature. Nothing was sent.");
    }
    return { publicKey: address, signedTransaction: toBase64(signedTransaction(transaction, fromBase58(reply.signature))), walletId: "solflare" };
}
// Connect through the Wallet Standard and check the requested account before signing.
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
    if (walletIdWanted === "solflare")
        return signWithSolflare(bytes, account.address);
    const [signed] = await requestWalletSigning(item.solana.features["solana:signTransaction"], {
        chain: "solana", method: "signTransaction", args: [{ transaction: pricedTransaction(bytes), account, chain: "solana:mainnet" }],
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
        const signed = await withPhantomReminder("phantom", requestWalletSigning(provider, {
            chain: "solana", method: "request", args: [{ method: "signTransaction", params: { message: base58(pricedTransaction(fromBase64(current.session.messageBase64))) } }],
        }));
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
