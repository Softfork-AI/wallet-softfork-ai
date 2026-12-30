// Confirms a change in Softfork with a signed message instead of a password. No funds move.
import { hex } from "../bytes.js";
import { current } from "./current.js";
import { evmAccounts } from "./evm.js";
import { connectButton, picker, pickerTitle, setState, showSummary, title, TITLES, walletGrid, withPhantomReminder } from "./page.js";
import { postResult } from "./results.js";
import { discoverWallets, requestWalletSigning, settleOrNull, walletId } from "./wallets.js";
// The website confirms a change with a signature instead of a native dialog: the wallet
// shows the exact text in its own prompt, and Softfork accepts only an account it knows.
export async function confirmWithSignature() {
    // Only a sentence of Softfork's own, which ends in its request's number. A signature under a sign-in
    // to another site, or under bytes that only look like text, would be worth something there.
    const { text } = current.session;
    if (typeof text !== "string" || !/^[^\x00-\x09\x0b-\x1f\x7f]+\n\nRequest [0-9a-f]{16}$/.test(text) || text.includes(" wants you to sign in with your ")) {
        throw new Error("This message is not one Softfork uses. Nothing was signed.");
    }
    title.textContent = typeof current.session.title === "string" ? current.session.title : TITLES.confirm;
    showSummary(String(current.session.text));
    const signers = Array.isArray(current.session.signers) ? current.session.signers : [];
    const evmSigners = signers.filter((signer) => signer.chain === "evm").map((signer) => String(signer.address).toLowerCase());
    const solanaSigners = signers.filter((signer) => signer.chain === "solana").map((signer) => String(signer.address));
    const findEvm = (accounts) => Array.isArray(accounts)
        ? accounts.find((address) => typeof address === "string" && evmSigners.includes(address.toLowerCase())) : undefined;
    const findSolana = (accounts) => Array.isArray(accounts)
        ? accounts.find((account) => solanaSigners.includes(account?.address)) : undefined;
    const requiredWallet = current.session.requiredWallet;
    const wallets = (await discoverWallets()).filter((item) => !item.ledger && !item.walletConnect
        && (!requiredWallet || walletId(item) === requiredWallet.id))
        .map((item) => ({
        item,
        evm: evmSigners.length && typeof item.evm?.request === "function" ? item.evm : null,
        solana: solanaSigners.length && typeof item.solana?.features?.["solana:signMessage"]?.signMessage === "function" ? item.solana : null,
    })).filter(({ evm, solana }) => evm || solana);
    if (!wallets.length)
        throw new Error(requiredWallet
            ? `${requiredWallet.name} is unavailable for this confirmation. It needs to sign a message from an eligible Ethereum or Solana account.`
            : "Open a browser wallet that can sign messages for one of your Ethereum or Solana accounts, then try again.");
    // Read the accounts already connected to this origin before offering a signing prompt.
    const connected = (await Promise.all(wallets.map(async (wallet) => ({
        ...wallet,
        address: wallet.evm && findEvm(await settleOrNull(Promise.resolve().then(() => wallet.evm.request({ method: "eth_accounts" })), 1000)),
        account: wallet.solana && findSolana(wallet.solana.accounts),
    })))).filter(({ address, account }) => address || account);
    let choices = connected.length ? connected : wallets;
    let prompt = requiredWallet ? `Review and sign this message in ${requiredWallet.name}. No funds move.`
        : connected.length ? "Sign a message to approve this change. No funds move."
            : "Use a wallet that holds an eligible account for this confirmation. If you already confirmed an account in Softfork, use that account.";
    const message = new TextEncoder().encode(current.session.text);
    for (;;) {
        setState("picking", prompt);
        const { item, evm, solana, address: readyAddress, account: readyAccount } = await chooseConfirmationWallet(choices);
        setState("waiting", `Review and sign the message in ${item.name}…`);
        // A rescan may have shared only new addresses. Confirmation still needs an eligible signer.
        const address = readyAddress || (!readyAccount && evm ? findEvm(await evmAccounts(evm, walletId(item) === "metamask")) : null);
        if (address) {
            const signature = await withPhantomReminder(walletId(item), requestWalletSigning(evm, {
                chain: "evm", method: "request", args: [{ method: "personal_sign", params: [`0x${hex(message)}`, address] }],
            }));
            if (typeof signature !== "string")
                throw new Error(`${item.name} returned an unsupported signature.`);
            await postResult({ ok: true, address: address.toLowerCase(), signature, walletId: walletId(item) });
            finishConfirmation();
            return;
        }
        const account = readyAccount || (solana && findSolana((await solana.features["standard:connect"].connect()).accounts));
        if (account) {
            const [signed] = await withPhantomReminder(walletId(item), requestWalletSigning(solana.features["solana:signMessage"], {
                chain: "solana", method: "signMessage", args: [{ account, message }],
            }));
            await postResult({ ok: true, publicKey: account.address, signature: hex(signed.signature), walletId: walletId(item) });
            finishConfirmation();
            return;
        }
        prompt = requiredWallet
            ? `${item.name} did not share an account that can save these addresses. If you already confirmed an account in Softfork, open that account in ${item.name}, then try again.`
            : `${item.name} did not share an account that can confirm this change. Switch accounts in the wallet or use a different wallet. If you already confirmed an account in Softfork, use that account.`;
        choices = wallets;
    }
}
function finishConfirmation() {
    setState("done", "Signature received. Return to Softfork to check the change.");
}
// A click starts signing and can reconnect the selected wallet if it needs permission.
function chooseConfirmationWallet(wallets) {
    return new Promise((resolve) => {
        if (wallets.length === 1) {
            const [wallet] = wallets;
            connectButton.textContent = `Sign with ${wallet.item.name}`;
            connectButton.hidden = false;
            connectButton.onclick = () => {
                connectButton.hidden = true;
                resolve(wallet);
            };
            return;
        }
        pickerTitle.textContent = "Choose a wallet to sign";
        walletGrid.replaceChildren();
        for (const wallet of wallets) {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.textContent = wallet.item.name;
            tile.addEventListener("click", () => {
                picker.hidden = true;
                resolve(wallet);
            });
            walletGrid.append(tile);
        }
        picker.hidden = false;
    });
}
