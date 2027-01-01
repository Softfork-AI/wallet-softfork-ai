// The extension signs the reviewed Alephium transactions. This window submits them directly.
import { readAlephium, verifyAlephiumSignature } from "../alephium.js";
import { checkSessionExpiry, current } from "./current.js";
import { connectButton, connectOnClick, setState, showLines, walletNote } from "./page.js";
import { postResult } from "./results.js";
import { requestWalletSigning, settleOrNull, waitForAlephiumWallet } from "./wallets.js";
const ALEPHIUM_OPTIONS = { networkId: "mainnet" };
const SUBMIT_ALEPHIUM = { url: "https://node.mainnet.alephium.org/transactions/submit" };
function checkedAlephiumAccount(wallet, account, keyType) {
    if (wallet.connectedNetworkId !== "mainnet")
        throw new Error("Alephium must be connected to mainnet.");
    if (!account || !["default", "gl-secp256k1"].includes(account.keyType)
        || (keyType !== undefined && account.keyType !== keyType)
        || (account.keyType === "default" && (!Number.isInteger(account.group) || account.group < 0 || account.group > 3))
        || typeof account.address !== "string" || !/^(02|03)[0-9a-fA-F]{64}$/.test(account.publicKey || "")) {
        throw new Error("Choose a legacy or groupless secp256k1 account in Alephium.");
    }
    return account;
}
export async function alephiumAccounts(wallet, keyType = "gl-secp256k1") {
    walletNote.textContent = "Choose an Alephium mainnet account. Groupless accounts can use group 0 dapps; legacy accounts must be in the dapp's group.";
    walletNote.hidden = false;
    const account = checkedAlephiumAccount(wallet, await wallet.enable({ ...ALEPHIUM_OPTIONS, keyType, onDisconnected: () => { } }), keyType);
    return [{ address: account.address, publicKey: account.publicKey, keyType: account.keyType, networkId: "mainnet" }];
}
// The extension only signs while this tab has focus. After a popup it can take another click.
async function waitForAlephiumFocus() {
    if (document.hasFocus())
        return;
    setState("waiting", "Continue in this tab to request the next Alephium signature.");
    await new Promise((resolve) => {
        connectButton.textContent = "Continue";
        connectButton.hidden = false;
        connectButton.onclick = () => {
            connectButton.onclick = null;
            connectButton.hidden = true;
            resolve();
        };
    });
}
// Collect and verify every signature before sending even the first funding transfer.
// The extension's combined sign-and-send method cannot handle groupless accounts.
export async function submitAlephium() {
    const session = current.session;
    const wallet = await waitForAlephiumWallet();
    const { expectedAddress, publicKey, keyType, walletId } = session;
    if (!wallet || walletId !== wallet.id)
        throw new Error("Alephium was not found or cannot sign the reviewed transaction. Check that the extension is installed and up to date.");
    const { transactions } = await readAlephium(session);
    let disconnected = false;
    const options = { ...ALEPHIUM_OPTIONS, keyType, onDisconnected: () => { disconnected = true; } };
    const connected = typeof wallet.enableIfConnected === "function" ? await settleOrNull(wallet.enableIfConnected(options), 1500) : null;
    const account = checkedAlephiumAccount(wallet, connected || await connectOnClick(wallet.name, () => wallet.enable(options)), keyType);
    const matches = (selected) => !disconnected && selected.address === expectedAddress
        && selected.publicKey.toLowerCase() === publicKey.toLowerCase() && selected.keyType === keyType;
    if (!matches(account))
        throw new Error("Alephium is using a different account. Select the account this action was prepared for and try again.");
    const checkAccount = async () => {
        const selected = checkedAlephiumAccount(wallet, await wallet.getSelectedAccount(), keyType);
        if (session !== current.session || !matches(selected))
            throw new Error("Alephium changed accounts or the request closed.");
        checkSessionExpiry();
    };
    const signed = [];
    for (const { unsignedTx, txId, fromGroup, toGroup } of transactions) {
        const step = signed.length + 1, total = transactions.length;
        showLines([["Transaction ID", txId], ["Network", "Alephium"]], "Alephium");
        await waitForAlephiumFocus();
        await checkAccount();
        if (!document.hasFocus())
            throw new Error("Keep this tab active to sign in Alephium. Nothing was sent.");
        const label = total === 1 ? "" : `${step === total ? "Final transaction" : "Funding transfer"} ${step} of ${total}. `;
        setState("waiting", `${label}Compare this ID with the one in Alephium’s “Sign Raw TX” prompt before signing.`);
        const result = await requestWalletSigning(wallet, { chain: "alephium", method: "signUnsignedTx",
            args: [{ signerAddress: expectedAddress, signerKeyType: keyType, unsignedTx }] });
        const signature = result?.signature;
        if (result?.unsignedTx !== unsignedTx || result.txId !== txId || result.fromGroup !== fromGroup || result.toGroup !== toGroup
            || result.fundingTxs != null || typeof signature !== "string" || !/^[0-9a-f]{128}$/i.test(signature)
            || !verifyAlephiumSignature(txId, publicKey, signature)) {
            throw new Error("Alephium did not sign the reviewed transaction. Nothing was sent.");
        }
        signed.push({ unsignedTx, txId, fromGroup, toGroup, signature });
    }
    // A missing response may mean the transaction is already out. Never retry automatically.
    for (const [i, { unsignedTx, signature, txId, fromGroup, toGroup }] of signed.entries()) {
        try {
            await checkAccount();
            setState("waiting", `Sending to Alephium (${i + 1} of ${signed.length})…`);
            current.sendAttempted = true;
            const response = await fetch(SUBMIT_ALEPHIUM.url, {
                method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10_000),
                headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unsignedTx, signature }),
            });
            const receipt = response.ok && await response.json();
            if (receipt?.txId !== txId || receipt.fromGroup !== fromGroup || receipt.toGroup !== toGroup) {
                throw new Error("Alephium did not confirm this submission.");
            }
        }
        catch (error) {
            if (!current.sendAttempted)
                throw error;
            showLines(signed.slice(0, i + 1).map(({ txId }, index) => [index < i ? `Funding ${index + 1}` : "Check status", txId]), "Alephium");
            if (!i)
                throw new Error(`Alephium may have received this transaction. Check the ID before retrying. Expected ID ${txId}.`);
            throw new Error(`Alephium accepted funding and fees may apply. Check these transaction IDs before retrying. Last funding ID ${signed[i - 1].txId}.`);
        }
    }
    const main = signed.pop();
    const message = await postResult({ ok: true, address: expectedAddress, publicKey, keyType,
        networkId: "mainnet", ...main, fundingTxs: signed, submissionAttempted: true, walletId });
    setState("done", message || "Sent to Alephium. Return to Softfork to check the result.");
}
