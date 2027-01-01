// Hands a wallet's answer to Softfork, and keeps the ones it did not take, so a sent transaction is never lost.
import { current } from "./current.js";
import { errorMessage } from "./errors.js";
import { byId, connectButton, setState } from "./page.js";
export const BASE = "/api/wallet";
const savedResults = byId("saved-results");
const savedResultList = byId("saved-result-list");
const RESULT_STORAGE_PREFIX = "softfork.walletResult.";
const RECOVERY_STORAGE_PREFIX = "softfork.walletRecovery.";
const RESULT_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
function savedResultKey(deliveryToken) { return RESULT_STORAGE_PREFIX + deliveryToken; }
// The transaction a saved answer names: an EVM hash, or the main transaction ID the Alephium wallet sent.
function savedTransaction(result) {
    if (/^0x[0-9a-fA-F]{64}$/.test(result?.txHash))
        return result.txHash;
    if (result?.ok === true && /^[0-9a-fA-F]{64}$/.test(result?.txId))
        return result.txId;
}
function retireSavedResult(deliveryToken, result, reason) {
    try {
        const sent = savedTransaction(result);
        if (sent) {
            localStorage.setItem(RECOVERY_STORAGE_PREFIX + sent, JSON.stringify({ txHash: sent, reason }));
        }
        localStorage.removeItem(savedResultKey(deliveryToken));
    }
    catch (_) { }
}
function savedResultEntries() {
    const entries = [];
    let keys;
    try {
        keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    }
    catch (_) {
        return entries;
    }
    for (const key of keys) {
        if (!key?.startsWith(RESULT_STORAGE_PREFIX) && !key?.startsWith(RECOVERY_STORAGE_PREFIX))
            continue;
        let saved;
        try {
            saved = JSON.parse(localStorage.getItem(key));
        }
        catch (_) { }
        if (key.startsWith(RECOVERY_STORAGE_PREFIX)) {
            if (/^(0x)?[0-9a-fA-F]{64}$/.test(saved?.txHash))
                entries.push({ recoveryKey: key, info: `Transaction ${saved.txHash}. ${saved.reason || "Check confirmation in Softfork."}` });
            continue;
        }
        const deliveryToken = key.slice(RESULT_STORAGE_PREFIX.length);
        // Older copies have no age or account route; keep their hash for manual recovery but retire delivery authority.
        if (!/^[0-9a-f]{64}$/.test(deliveryToken) || !/^[0-9a-f]{32}$/.test(saved?.route) || !saved?.result || typeof saved.result.ok !== "boolean"
            || !Number.isFinite(saved.savedAt) || saved.savedAt <= 0 || saved.savedAt > Date.now() + 60_000
            || Date.now() - saved.savedAt > RESULT_MAX_AGE) {
            const result = saved?.result || saved;
            const sent = savedTransaction(result);
            const reason = sent && sent === result.txId
                ? "This saved answer is old or unreadable. Check your wallet's activity, or enter this ID in Activity to record it."
                : "This saved delivery is old or unreadable. Check wallet activity or enter the transaction hash in Softfork. The pending transaction in Softfork is unchanged.";
            retireSavedResult(deliveryToken, result, reason);
            entries.push({ recoveryKey: sent ? RECOVERY_STORAGE_PREFIX + sent : undefined, info: sent ? `Transaction ${sent}. ${reason}` : reason });
            continue;
        }
        entries.push({ deliveryToken, ...saved });
    }
    return entries;
}
export function renderSavedResults() {
    savedResultList.replaceChildren();
    for (const entry of savedResultEntries()) {
        if (entry.deliveryToken && entry.deliveryToken === current.resultToken)
            continue;
        const row = document.createElement("div");
        row.className = "saved-result";
        const message = document.createElement("p");
        message.role = "status";
        const sent = entry.info ? undefined : savedTransaction(entry.result);
        message.textContent = entry.info || (sent ? `Transaction ${sent}. ` : "") + "Send this saved result without asking the wallet to submit again.";
        row.append(message);
        if (entry.deliveryToken) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "primary";
            button.textContent = "Send saved result";
            button.onclick = async () => {
                button.disabled = true;
                try {
                    message.textContent = await postResult(entry.result, { token: entry.deliveryToken, route: entry.route, saved: true, recovery: true })
                        || "Wallet result saved. Return to Softfork to check confirmation.";
                    button.hidden = true;
                }
                catch (error) {
                    if (error.deliveryRetired && sent) {
                        renderSavedResults();
                        return;
                    }
                    message.textContent = errorMessage(error);
                    button.hidden = error.deliveryRetired === true;
                }
                finally {
                    button.disabled = false;
                }
            };
            row.append(button);
        }
        else if (entry.recoveryKey) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "primary";
            button.textContent = "Dismiss note";
            button.onclick = () => {
                try {
                    localStorage.removeItem(entry.recoveryKey);
                    renderSavedResults();
                }
                catch (_) {
                    message.textContent = entry.info + " This browser could not dismiss the note. Try again.";
                }
            };
            row.append(button);
        }
        savedResultList.append(row);
    }
    savedResults.hidden = savedResultList.children.length === 0;
}
function offerResultDelivery(result) {
    connectButton.textContent = "Send result to Softfork again";
    connectButton.hidden = false;
    connectButton.onclick = async () => {
        connectButton.hidden = true;
        try {
            const message = await postResult(result);
            setState("done", message || "Wallet result saved. Return to Softfork to check confirmation.");
        }
        catch (error) {
            setState("error", errorMessage(error));
        }
    };
}
// The EVM wallet or the Alephium signing page sends directly. A missing result does not prove the transaction was
// unsent, so their answer is kept here until Softfork saved it. A saved result keeps its account's
// route, so it reaches that account whoever is signed in later. Comes back with the signed action to post
// (a Release), a message to show, or nothing.
export async function postResult(result, delivery = { token: current.resultToken, route: current.route, saved: ["submitEvmTransaction", "submitAlephium"].includes(current.session?.kind), recovery: false }) {
    let saved = delivery.recovery;
    if (delivery.saved && !delivery.recovery) {
        try {
            const key = savedResultKey(delivery.token);
            const previous = JSON.parse(localStorage.getItem(key) || "null");
            localStorage.setItem(key, JSON.stringify({ savedAt: previous?.savedAt || Date.now(), route: delivery.route, result }));
            saved = true;
        }
        catch (_) { }
    }
    const attempted = result.submissionAttempted === true || (!delivery.recovery && current.sendAttempted);
    try {
        const response = await fetch(`${BASE}/result`, {
            method: "POST", cache: "no-store", redirect: "error",
            // Let the small EVM hash reach the journal even if the wallet tab closes during delivery.
            keepalive: Boolean(result.txHash),
            headers: { "Authorization": `Bearer ${delivery.token}`, "Content-Type": "application/json", "X-Softfork-Route": delivery.route },
            body: JSON.stringify(result),
        }).catch(() => {
            const sent = delivery.saved ? savedTransaction(result) : undefined;
            throw new Error(sent
                ? `Transaction ${sent}. Softfork's acknowledgment was not received. Return to Softfork. Check wallet activity before retrying.`
                : "Softfork's acknowledgment was not received. It may already have accepted the wallet result. Return to Softfork. Check wallet activity before retrying.");
        });
        if (!response.ok) {
            const text = await response.text();
            let detail;
            try {
                detail = JSON.parse(text);
            }
            catch (_) { }
            if (!delivery.saved) {
                // Rust did not release the signed action it checked: say why, in its words.
                if (response.status === 409 && typeof detail?.refused === "string")
                    throw new Error(detail.refused);
                throw new Error(response.status === 410 ? "This wallet request is no longer available. Start it again in Softfork."
                    : "Softfork could not receive this wallet result. Start the request again in Softfork.");
            }
            // Only an explicit result decision retires a saved result.
            const sent = savedTransaction(result);
            const alephiumSent = sent !== undefined && sent === result.txId;
            if ([400, 401, 410].includes(response.status) && ["invalid", "unavailable"].includes(detail?.walletResult)) {
                // The Alephium wallet already sent it: never ask for the request again.
                const reason = alephiumSent ? `${response.status === 410 ? "Softfork stopped waiting for" : "Softfork did not take"} this answer; enter this ID in Activity to record it.`
                    : response.status === 410 ? (sent
                        ? "Softfork no longer holds this request. Check wallet activity using this transaction hash."
                        : "Softfork no longer holds this request. Check wallet activity before preparing another transaction.")
                        : "This saved result can no longer be delivered. Check wallet activity or enter its transaction hash in Softfork.";
                retireSavedResult(delivery.token, result, reason);
                throw Object.assign(new Error((sent ? `Transaction ${sent}. ` : "") + reason), { deliveryRetired: true });
            }
            if (sent)
                throw new Error(`The wallet submitted ${sent}, but Softfork did not accept the result (${response.status}). Check wallet activity before retrying.`);
            if (attempted)
                throw new Error(`Softfork did not accept the submission result (${response.status}). Check wallet activity before retrying.`);
            throw new Error(`Softfork did not accept the result (${response.status} ${text}). Start again in the app.`);
        }
        if (!delivery.saved && response.status === 200) {
            const answer = await response.json().catch(() => null);
            if (answer?.release)
                return answer.release;
        }
        let message;
        if (delivery.saved && response.status === 200) {
            const outcome = await response.json();
            if (!["received", "final"].includes(outcome.walletResult))
                throw new Error("Softfork returned an unreadable delivery acknowledgment. Send this saved result again.");
            message = outcome.walletResult === "final" ? "This request already has a final outcome. Return to Softfork to view it."
                : "Wallet result already saved. Return to Softfork to check confirmation.";
        }
        if (delivery.saved) {
            if (!delivery.recovery)
                connectButton.hidden = true;
            try {
                localStorage.removeItem(savedResultKey(delivery.token));
            }
            catch (_) { }
        }
        return message;
    }
    catch (error) {
        error.resultDeliveryFailed = true;
        if (delivery.saved && !delivery.recovery && !error.deliveryRetired) {
            if (!saved)
                error.message += " Keep this tab open: this browser could not save the result for later delivery.";
            offerResultDelivery(result);
        }
        throw error;
    }
}
