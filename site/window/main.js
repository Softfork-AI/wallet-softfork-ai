// The wallet window, the only Softfork page that talks to wallets. It runs on an origin of its own, whose
// wallet permissions and storage the app cannot reach. It opens one request, holds it to what the person
// approved in the review (approval.ts), and only then asks their wallet.
import { hex } from "../bytes.js";
import { HANDLE, PLAN_NEXT, readRecord, takeRecord } from "../records.js";
import { addAccounts, discover } from "./accounts.js";
import { submitAlephium } from "./alephium.js";
import { bindWalletApproval } from "./approval.js";
import { postBitcoin, signBitcoin } from "./bitcoin.js";
import { confirmWithSignature } from "./confirm.js";
import { checkSessionExpiry, current, SIGNING_KINDS } from "./current.js";
import { errorMessage, rejectedInWallet } from "./errors.js";
import { evmConfirmation, submitEvmTransaction } from "./evm.js";
import { APP_ORIGIN, beforeClosing, byId, card, connectButton, footer, setState, showBackToSoftfork, showReview, showSummary, title, TITLES, walletNote } from "./page.js";
import { BASE, postResult, renderSavedResults } from "./results.js";
import { signWithOtherWallet, signWithPhantom, usesPhantom } from "./solana.js";
import { signTyped } from "./typed-messages.js";
import { closeWalletConnect } from "./walletconnect.js";
// One request at a time: every part of this page works on the same `current`, also after a wait.
let busy = false, waiting;
let openedHash = location.hash;
// Links in the same tab can change just the fragment, leaving the old review interactive.
function followLink() {
    if (location.hash === openedHash || document.body.hidden)
        return;
    if (busy || card.dataset.state === "waiting" && document.body.dataset.view !== "review") {
        // Keep an outstanding wallet prompt or plan on its original request until it settles.
        history.replaceState(null, "", location.pathname + openedHash);
        return;
    }
    document.body.hidden = true;
    current.reviewFrame?.remove();
    location.reload();
}
window.onhashchange = window.onpopstate = followLink;
window.onpageshow = ({ persisted }) => {
    if (persisted && document.body.hidden)
        location.reload();
};
// The next request of the plan and its approval come from the app's hidden frame, in a cookie of this
// host (wallet-approval.ts): the browser would not let the app open another window without a click.
function waitForNextStep(text) {
    const name = PLAN_NEXT + current.plan, started = Date.now();
    const evm = current.session?.kind === "submitEvmTransaction";
    current.plan = undefined;
    footer.hidden = true;
    if (!evm)
        title.textContent = "Your plan";
    setState("waiting", text);
    walletNote.textContent = "Nothing to do yet. Your wallet asks for the next step here, usually within a minute.";
    walletNote.hidden = false;
    const look = () => {
        const next = !busy && readRecord(name) && takeRecord(name);
        if (HANDLE.test(next?.handle) && TOKEN.test(next.token))
            openRequest(next);
        else if (next || Date.now() - started > 30 * 60_000) {
            walletNote.hidden = true;
            if (evm)
                setState("missing", "This sequence stopped. Check the transaction in Softfork before continuing.");
            else
                setState("done", "Return to Softfork.");
        }
        else {
            // A late wallet reply can outlast the short-lived handoff. Keep listening if the user stays.
            // Going back closes this window, so it is offered well after a step usually confirms.
            if (Date.now() - started >= 120_000 && byId("return-to-softfork").hidden) {
                walletNote.textContent = "This is taking longer than usual. Keep waiting here, or open the next step from Softfork.";
                showBackToSoftfork();
            }
            waiting = setTimeout(look, 1_000);
        }
    };
    look();
}
async function run() {
    checkSessionExpiry();
    const { kind, walletAction, walletId } = current.session;
    const checked = current.approvalHandle || walletAction || Object.hasOwn(SIGNING_KINDS, kind) ? await bindWalletApproval() : undefined;
    if (kind === "confirm")
        return confirmWithSignature();
    if (kind === "addAccounts")
        return addAccounts();
    if (kind === "discover")
        return discover();
    if (kind === "signTyped")
        return signTyped();
    if (kind === "submitAlephium")
        return submitAlephium();
    if (kind === "signBitcoin")
        return signBitcoin();
    if (kind === "postBitcoin")
        return postBitcoin();
    if (kind === "submitEvmTransaction")
        return submitEvmTransaction(checked);
    if (kind === "sign" && !usesPhantom(walletId))
        return signWithOtherWallet();
    if (kind === "sign" || kind === "disconnect")
        return signWithPhantom();
    throw new Error("Softfork sent an unknown wallet request.");
}
/** What a failure says about sending, for the requests whose wallet sends by itself. */
function sending(error) {
    const { kind, send, walletAction } = current.session;
    const solanaSends = kind === "sign" && (send === true || walletAction?.kind === "solana" && walletAction.data?.send === true);
    if (!solanaSends && kind !== "submitEvmTransaction" && kind !== "submitAlephium")
        return {};
    return { submissionAttempted: current.sendAttempted, walletRejected: rejectedInWallet(error) };
}
function checkResult() {
    return current.reviewFrame ? "check the result in the review." : "return to Softfork to check the result.";
}
// A wallet keeps its prompt open after Softfork stopped waiting for it, and a late answer still ends as any.
function whenTimedOut() {
    if (card.dataset.state !== "waiting")
        return;
    title.textContent = "This request timed out";
    walletNote.hidden = connectButton.hidden = true;
    setState("missing", `Reject it in your wallet if it still asks. If you already approved it, ${checkResult()}`);
}
function runAndReport() {
    const { expiresAt } = current.session;
    const timeout = expiresAt === undefined ? undefined : setTimeout(whenTimedOut, expiresAt - Date.now());
    return run().catch(async (error) => {
        const message = errorMessage(error);
        // A retry sends the saved hash, so the same window can still take the next request.
        if (!error?.resultDeliveryFailed || error.deliveryRetired || current.session.kind !== "submitEvmTransaction")
            current.plan = undefined;
        if (!error?.resultDeliveryFailed) {
            try {
                const delivered = await postResult({ ok: false, error: message, ...sending(error) });
                if (delivered) {
                    setState("done", delivered);
                    return;
                }
            }
            catch (_) { }
        }
        setState("error", message);
    }).finally(() => { clearTimeout(timeout); return closeWalletConnect(); });
}
const TOKEN = /^[0-9a-f]{64}$/;
const LINK_PREFIX = "softfork.walletLink.";
// The number of an assistant's request.
const REVIEWED = /^[0-9a-f]{16}$/;
const LINK_MAX_AGE = 60_000;
// This page has no login. Before it claims a request it asks Softfork's own host, where the
// session cookie is, which account this browser is signed in to. That host sends the window back
// with the account's route and the state saved here, so no other page can hand it a route.
function startLink(asked) {
    const state = hex(crypto.getRandomValues(new Uint8Array(16)));
    try {
        localStorage.setItem(LINK_PREFIX + state, JSON.stringify({ ...asked, at: Date.now() }));
    }
    catch (_) {
        throw new Error("This browser cannot keep site data for Softfork's wallet page. Allow it, then start the request again in Softfork.");
    }
    location.replace(`${APP_ORIGIN}/api/wallet/link?state=${state}`);
}
// What was saved under the returned state less than a minute ago, taken once: a wallet request's
// token, a plan or an assistant's request. Entries left by abandoned requests go too.
function finishLink(fragment) {
    const link = /^link\.([0-9a-f]{32})\.([0-9a-f]{32})$/.exec(fragment);
    if (!link && fragment !== "unlinked")
        throw new Error("This wallet request link is invalid.");
    let saved, asked;
    try {
        const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key) => Boolean(key?.startsWith(LINK_PREFIX)));
        for (const key of keys) {
            let entry;
            try {
                entry = JSON.parse(localStorage.getItem(key));
            }
            catch (_) { }
            if (key === LINK_PREFIX + link?.[1])
                saved = entry;
            if (entry?.request && !(asked?.at > entry.at))
                asked = entry;
            if (key === LINK_PREFIX + link?.[1] || !(Date.now() - entry?.at < LINK_MAX_AGE))
                localStorage.removeItem(key);
        }
    }
    catch (_) { }
    if (!link) {
        // Signing in does not work in a frame, so Softfork itself opens the request and asks for it.
        if (REVIEWED.test(asked?.request) && Date.now() - asked.at < LINK_MAX_AGE) {
            location.replace(`${APP_ORIGIN}/review/${asked.request}`);
            return {};
        }
        throw new Error("Sign in to Softfork in this browser, then start the request again.");
    }
    const age = Date.now() - saved?.at;
    if (!(age >= 0 && age < LINK_MAX_AGE) || !(REVIEWED.test(saved?.request) || HANDLE.test(saved?.plan) || TOKEN.test(saved?.token))) {
        throw new Error("This wallet request link expired. Start the request again in Softfork.");
    }
    // An assistant's request keeps its address, so a reload opens it again.
    history.replaceState(null, "", location.pathname + (saved.request ? `#request.${saved.request}${saved.desktop ?? ""}` : ""));
    openedHash = location.hash;
    current.route = link[2];
    current.approvalHandle = saved.approvalHandle;
    if (current.approvalHandle !== undefined && !HANDLE.test(current.approvalHandle)) {
        throw new Error("The browser approval is invalid. Approve the action again.");
    }
    current.linkedApproval = saved.approval && JSON.parse(decodeURIComponent(atob(saved.approval.replace(/-/g, "+").replace(/_/g, "/"))));
    return saved;
}
function openReview(request, desktop) {
    current.reviewFrame = document.createElement("iframe");
    current.reviewFrame.id = "review";
    current.reviewFrame.title = "Review in Softfork";
    current.reviewFrame.allow = "clipboard-write";
    current.reviewFrame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");
    current.reviewFrame.src = `${APP_ORIGIN}/review/${request}${desktop ? "#desktop" : ""}`;
    window.addEventListener("message", takeReviewed);
    document.body.append(current.reviewFrame);
    showReview();
}
// The wallet request Rust made of what the person approved in the frame. It is checked against that
// approval and signed here as for any review. The frame shows again after.
function takeReviewed({ origin, source, data }) {
    if (location.hash !== openedHash || origin !== APP_ORIGIN || source !== current.reviewFrame.contentWindow)
        return;
    // The sandboxed review can request a return, but cannot supply a URL.
    if (data === "back-to-claude" || data === "back-to-codex" || data === "close-review") {
        if (busy || document.body.dataset.view !== "review")
            return;
        if (data === "close-review")
            window.close();
        else
            location.href = data === "back-to-codex" ? "codex://launch" : "claude://code/main-window";
        return;
    }
    if (busy || !HANDLE.test(data?.handle) || !TOKEN.test(data.token)
        || document.body.dataset.view === "wallet" && card.dataset.state === "waiting")
        return;
    document.body.dataset.view = "wallet";
    openRequest(data);
}
// Another request in the same window, with nothing left of the one before.
function openRequest({ handle, token }) {
    clearTimeout(waiting);
    current.session = current.resultToken = undefined;
    current.plan = current.linkedApproval = undefined;
    current.accountChanged = current.sendAttempted = false;
    current.approvalHandle = handle;
    title.textContent = "Loading request…";
    delete title.dataset.wallet;
    showSummary("");
    footer.hidden = true;
    for (const id of ["wallet-note", "connect", "picker", "walletconnect-qr", "approval-progress", "approval-receipt", "approval-depth"])
        byId(id).hidden = true;
    setState("waiting", "Opening your wallet…");
    void claim(token).catch(showLoadError);
}
async function load() {
    renderSavedResults();
    const fragment = location.hash.slice(1);
    if (!fragment) {
        title.textContent = "Wallet results";
        setState("missing", "Start a wallet request in Softfork, or send a saved result below. Saved results do not authorize another transaction.");
        return;
    }
    const offer = /^([0-9a-f]{64})(?:\.([0-9a-f]{32})?(?:\.([\w-]+))?)?$/.exec(fragment);
    if (offer) {
        // The Worker serves that path only to a link opened by another app, so no website brings an approval.
        if (offer[3] && location.pathname !== "/desktop")
            throw new Error("Start this request again in Softfork Desktop.");
        startLink({ token: offer[1], approvalHandle: offer[2], approval: offer[3] });
        return;
    }
    // With whether its chat is in Claude's own app, which this window can then bring back.
    const asked = /^request\.(.+?)(\.desktop)?$/.exec(fragment);
    if (asked && REVIEWED.test(asked[1])) {
        startLink({ request: asked[1], desktop: asked[2] });
        return;
    }
    // Opened by a plan's slide, before Softfork prepared its first step.
    if (/^plan\.[0-9a-f]{32}$/.test(fragment)) {
        startLink({ plan: fragment.slice(5) });
        return;
    }
    const { request, desktop, token, plan: slid } = finishLink(fragment);
    if (request)
        openReview(request, desktop);
    else if (slid) {
        current.plan = slid;
        waitForNextStep("Softfork is preparing the first step.");
    }
    else if (token)
        await claim(token);
}
async function claim(token) {
    busy = true;
    try {
        await openSession(token);
        await runAndReport();
    }
    finally {
        busy = false;
    }
}
async function openSession(token) {
    const response = await fetch(`${BASE}/session`, {
        cache: "no-store", redirect: "error",
        headers: { "X-Softfork-Request": token, "X-Softfork-Route": current.route },
    }).catch(() => {
        throw new Error("Softfork is not running, so this request cannot continue. Start it and prepare the action again.");
    });
    if (!response.ok)
        throw new Error(await response.text() || "This wallet request expired or was already opened. Start again in Softfork.");
    current.session = await response.json();
    current.resultToken = current.session.resultToken;
    renderSavedResults();
    if (!/^[0-9a-f]{64}$/.test(current.resultToken))
        throw new Error("Softfork returned an invalid wallet session.");
    if (!TITLES[current.session.kind])
        throw new Error("Softfork sent an unsupported wallet request.");
    title.textContent = TITLES[current.session.kind];
    footer.hidden = !["sign", "signTyped", "submitAlephium", "signBitcoin"].includes(current.session.kind);
    showSummary(current.session.kind === "sign" && typeof current.session.summary === "string" ? current.session.summary : "");
    setState("waiting", current.session.kind === "disconnect" ? "Disconnecting Phantom…" : current.session.kind === "addAccounts" || current.session.kind === "discover" ? "Looking for wallets…"
        : current.session.kind === "postBitcoin" ? "Sending the saved transaction…" : "Opening your wallet…");
}
function showLoadError(error) {
    title.textContent = "Wallet request unavailable";
    const message = errorMessage(error);
    setState("error", message === "This wallet request was already opened or expired."
        ? `Finish in the original wallet window if it is still open. If you already signed, ${checkResult()}`
        : message);
}
// A plan goes on with its next step in this same window.
beforeClosing(() => {
    if (!current.plan)
        return false;
    const { kind, transaction } = current.session;
    waitForNextStep(kind === "submitEvmTransaction" ? evmConfirmation(transaction)
        : kind === "sign" ? "Waiting for Solana to confirm your transaction."
            : kind === "signBitcoin" ? "Waiting for Bitcoin to confirm your transfer."
                : "Waiting for Softfork to verify this step.");
    return true;
});
void load().catch(showLoadError);
