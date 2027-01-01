// Takes the approval the review left and holds the request to it, before any wallet hears of it.
import { base58, fromBase64, hex } from "../bytes.js";
import { APPROVAL, canonical, ECDSA, HANDLE, takeRecord, TRADING_KEY_MADE } from "../records.js";
import { loadWalletCheck, readWalletCall, sameWalletData } from "../wallet-check.js";
import { readReview } from "../wallet-review.js";
import { current, SIGNING_KINDS } from "./current.js";
import { byId, connectButton, messagePlace, setState, showLines, showSummary, title, TITLES } from "./page.js";
const TRADING_KEY_MADE_MAX_AGE = 10 * 60_000;
// A trading key is approved only if the trading-key frame of this browser, or of Softfork Desktop, made
// it for this account in the last few minutes: otherwise a compromised app could have the wallet
// approve a key it holds.
export async function claimTradingKey(typedData) {
    const agent = String(typedData?.message?.agentAddress).toLowerCase();
    if (typedData?.primaryType !== "HyperliquidTransaction:ApproveAgent" || agent === "0x0000000000000000000000000000000000000000")
        return;
    const made = current.linkedApproval ? await desktopApproval(current.linkedApproval) : takeRecord(TRADING_KEY_MADE + agent);
    const age = Date.now() - made?.madeAt;
    if (made?.tradingKey !== agent || made.owner !== String(current.session.expectedAddress).toLowerCase() || !(age >= 0 && age < TRADING_KEY_MADE_MAX_AGE)) {
        throw new Error("This trading key was not made on this device for this account. Start again in Settings › Wallets.");
    }
}
// An approval in a link is signed by the Softfork Desktop it was given in (wallet-approval.ts).
// Whoever makes a link can sign it with a key of their own, so this browser's person says once that
// a key is their Desktop's, and is asked again only about another key. Each approval is newer than the
// last, so a link works once.
const DESKTOP = "softfork.desktop";
async function desktopApproval({ terms, x, y, signature }) {
    const { at, ...approval } = JSON.parse(terms);
    // Never ask the person to pair over a link that is no longer fresh.
    if (!Number.isSafeInteger(at) || Math.abs(Date.now() - at) > 120_000)
        return null;
    // The last approval taken from this Desktop, or null while its key is not known here.
    const last = () => {
        const known = JSON.parse(localStorage.getItem(DESKTOP));
        return known?.x === x && known.y === y ? known.at : null;
    };
    const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x, y }, ECDSA, false, ["verify"]);
    if (!await crypto.subtle.verify(ECDSA, key, Uint8Array.from(signature), new TextEncoder().encode(terms)))
        return null;
    if (last() === null)
        await confirmDesktop();
    // Only now: another window may have taken this same link while the person was asked.
    if (Math.abs(Date.now() - at) > 120_000 || at <= last())
        return null;
    localStorage.setItem(DESKTOP, JSON.stringify({ x, y, at }));
    return approval;
}
async function confirmDesktop() {
    const walletAction = current.session.walletAction ?? { kind: "hyperliquid", data: current.session };
    const read = await readReview(await loadWalletCheck(), { walletAction });
    title.textContent = "Did you approve this in Softfork Desktop?";
    if (read && walletAction.kind === "hyperliquid")
        showLines(read.lines, messagePlace(walletAction.data), walletAction.data.polymarketWithdrawal);
    else if (read)
        showLines(read.lines, walletAction.kind === "bitcoin" ? "Bitcoin" : walletAction.kind === "alephium" ? "Alephium" : undefined);
    else
        showSummary("This page cannot read what your wallet will be asked to sign.");
    setState("picking", "Continue only if you just approved this in the Softfork app on this computer. This browser then remembers that app. If you use Softfork in this browser instead, close this window.");
    await new Promise((resolve) => {
        connectButton.textContent = "Yes, continue";
        connectButton.hidden = false;
        connectButton.onclick = resolve;
    });
    connectButton.hidden = true;
    title.textContent = TITLES[current.session.kind];
    setState("waiting", "Opening your wallet…");
}
// The approval the review's frame left for this request (wallet-approval.ts), taken once. Its wallet
// action is the one Rust sent only if their digests match.
async function takeWalletApproval(handle) {
    const approval = current.linkedApproval ? await desktopApproval(current.linkedApproval) : takeRecord(APPROVAL + handle);
    if (!approval)
        throw new Error("The browser approval expired or is unavailable. Approve the action again.");
    const digest = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(current.session.walletAction)))));
    if (HANDLE.test(approval.plan))
        current.plan = approval.plan;
    delete approval.plan;
    approval.handle = handle;
    approval.walletAction = approval.walletAction === digest ? current.session.walletAction : null;
    return approval;
}
const SIGNING_FIELDS = {
    solana: ["expectedAddress", "message", "messageBase64", "send"],
    bitcoin: ["expectedAddress", "publicKey", "keyType", "recipient", "amountSats", "feeSats", "psbt", "inputIndexes"],
    alephium: ["expectedAddress", "publicKey", "keyType", "call", "params", "unsignedTxs"],
    hyperliquid: ["expectedAddress", "typedData", "domainSeparator", "messageHash"],
};
export async function bindWalletApproval() {
    const kind = SIGNING_KINDS[current.session.kind];
    const settings = current.session.kind === "signTyped" && current.session.typedData?.primaryType === "HyperliquidTransaction:ApproveAgent";
    if (!current.approvalHandle && !current.session.walletAction && (!kind || settings))
        return;
    const mismatch = () => new Error("The wallet request differs from your Softfork approval.");
    if (!kind || !current.approvalHandle || current.session.walletAction?.kind !== kind)
        throw mismatch();
    const approval = await takeWalletApproval(current.approvalHandle);
    if (approval?.handle !== current.approvalHandle || approval.actionId !== current.session.walletActionId
        || approval.walletId !== current.session.walletId)
        throw mismatch();
    const signingData = current.session.walletAction;
    if (!signingData.data || !sameWalletData(approval.walletAction, signingData))
        throw mismatch();
    if (signingData.kind === "evm") {
        const { data } = signingData;
        if (current.session.transaction && !sameWalletData(current.session.transaction, data)
            || current.session.expectedAddress && current.session.expectedAddress.toLowerCase() !== data.from.toLowerCase())
            throw mismatch();
        await checkWalletCall(signingData, approval.intent);
        const next = current.plan && /^0x095ea7b3/i.test(data.data) ? approval.nextTitle : title.textContent;
        byId("action-step").textContent = /^(Repay or supply|Supply|Swap|Repay|Stake|Unstake|Bridge|Withdraw|Add|Send|Change|Claim)\b/.exec(next)?.[1] ?? "Next step";
        current.session.transaction = data;
        current.session.expectedAddress = data.from;
    }
    else {
        const data = signingData.data, session = current.session;
        const fields = kind === "hyperliquid" && (Object.hasOwn(data, "polymarketWithdrawal") || Object.hasOwn(session, "polymarketWithdrawal"))
            ? [...SIGNING_FIELDS[kind], "polymarketWithdrawal"] : SIGNING_FIELDS[kind];
        if (Object.keys(data).length !== fields.length || fields.some((key) => !Object.hasOwn(data, key)
            || Object.hasOwn(session, key) && !sameWalletData(data[key], session[key])))
            throw mismatch();
        // Phantom signs one of these and every other wallet the other.
        if (signingData.kind === "solana" && base58(fromBase64(signingData.data.messageBase64)) !== signingData.data.message)
            throw mismatch();
        for (const key of fields)
            session[key] = data[key];
    }
    return signingData;
}
// Reads the transaction here, whatever Softfork's server says it does. One to a contract the check
// knows must keep to its rules, and do exactly what the approved review showed.
async function checkWalletCall(walletAction, intent) {
    const check = await loadWalletCheck();
    const call = readWalletCall(check, walletAction.data);
    if (intent?.operation === "checked_call" && !sameWalletData(call, intent.call)) {
        throw new Error("This transaction is not the one you approved. Nothing was sent.");
    }
    title.textContent = (await readReview(check, { walletAction }))?.title ?? title.textContent;
}
