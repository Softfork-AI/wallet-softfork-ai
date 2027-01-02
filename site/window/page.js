import TOKENS from "../wallet-tokens.js";
import { current } from "./current.js";
/** An element index.html has. */
export const byId = (id) => document.querySelector("#" + id);
export const APP_ORIGIN = document.querySelector('meta[name="softfork-app"]').content;
export const card = document.querySelector("main");
export const title = byId("title");
export const summary = byId("summary");
export const network = byId("network");
export const walletNote = byId("wallet-note");
export const connectButton = byId("connect");
export const status = byId("status");
export const footer = document.querySelector(".footer");
let finishing;
// Takes over from closing when there is more to do, and says whether it did (main.ts).
let goOn = () => false;
export const beforeClosing = (handler) => { goOn = handler; };
export function showSummary(text) {
    summary.replaceChildren();
    network.hidden = true;
    if (current.session?.kind === "sign" && showSolanaSwap(text))
        return;
    const transfer = /^Send (\S+) (\S+) from (\S+) to (\S+) on Alephium\.$/.exec(text);
    if (!transfer) {
        summary.textContent = text;
        return;
    }
    title.textContent = `Send ${transfer[1]} ${transfer[2]}`;
    network.hidden = false;
    showLines([["From", transfer[3]], ["To", transfer[4]]]);
}
export const EXPLORERS = {
    1: "https://etherscan.io", 56: "https://bscscan.com", 137: "https://polygonscan.com", 8453: "https://basescan.org",
};
function externalLink(href) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
}
function markedLink(label, href, mark = label) {
    const link = externalLink(href);
    if (Object.hasOwn(marks, mark)) {
        const logo = document.createElement("img");
        logo.alt = "";
        logo.src = marks[mark];
        link.append(logo);
    }
    link.append(label);
    return link;
}
// Keep the full amounts from the signing summary. Only known venues and mints get links.
function showSolanaSwap(text) {
    const swap = /^Swap (\d+(?:\.\d+)?) (\S+) for at least (\d+(?:\.\d+)?) (\S+) on (.+)$/.exec(text);
    if (!swap)
        return false;
    const [, amount, input, minimum, output, venue] = swap;
    const explorer = "https://explorer.solana.com";
    const venues = { "Jupiter Swap": "https://jup.ag/", Orca: "https://www.orca.so/", Raydium: "https://raydium.io/" };
    if (!Object.hasOwn(venues, venue))
        return false;
    const tokenUrl = (symbol) => {
        const mint = Object.keys(TOKENS.solana).find((key) => TOKENS.solana[key][0] === symbol);
        return symbol === "SOL" ? explorer : mint && `${explorer}/address/${mint}`;
    };
    const from = tokenUrl(input), to = tokenUrl(output);
    if (!from || !to)
        return false;
    const details = document.createElement("dl");
    details.className = "transfer-details account-action";
    detailRow(details, "You swap").value.append(markedLink(`${amount} ${input}`, from, input));
    detailRow(details, "You receive").value.append(markedLink(`${minimum} ${output} or more`, to, output));
    detailRow(details, "Through").value.append(markedLink(venue, venues[venue]), " on ", markedLink("Solana", explorer, "SOL"));
    summary.append(details);
    return true;
}
function copyButton(text, onFailure) {
    const copy = document.createElement("button");
    copy.className = "copy-address";
    copy.title = "Copy in full";
    copy.setAttribute("aria-label", `Copy ${text}`);
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(text);
            copy.textContent = "✓";
        }
        catch {
            onFailure?.();
            copy.textContent = "×";
        }
        setTimeout(() => { copy.textContent = ""; }, 1500);
    };
    return copy;
}
function showAddress(value, address, explorer, full = false) {
    const key = document.createElement("code");
    key.textContent = address;
    if (full)
        key.className = "expanded";
    const reveal = document.createElement("button");
    reveal.className = "show-address";
    reveal.title = address;
    reveal.setAttribute("aria-label", `Show full address ${address}`);
    reveal.textContent = `${address.slice(0, 5)}…${address.slice(-5)}`;
    reveal.onclick = () => {
        reveal.remove();
        key.className = "expanded";
    };
    const row = document.createElement("span");
    row.className = "key-address";
    row.append(key, ...(full ? [] : [reveal]));
    if (explorer) {
        // Hyperliquid names a token by its symbol and ID.
        const token = /^\w+:(0x[0-9a-f]{32})$/.exec(address);
        const link = externalLink(token ? `${explorer}/token/${token[1]}` : `${explorer}/address/${address}`);
        link.title = `View ${address} on ${explorer.replace("https://", "")}`;
        link.setAttribute("aria-label", link.title);
        row.append(link);
    }
    row.append(copyButton(address, () => reveal.click()));
    value.append(row);
}
function detailRow(details, label) {
    const row = document.createElement("div");
    const name = document.createElement("dt");
    name.textContent = label;
    const value = document.createElement("dd");
    row.append(name, value);
    details.append(row);
    return { row, name, value };
}
// Each place's own page and its explorer, where the review links too.
const PLACES = {
    Alephium: ["https://explorer.alephium.org", "https://explorer.alephium.org"],
    Bitcoin: ["https://mempool.space", "https://mempool.space"],
    Hyperliquid: ["https://hyperliquid.xyz/", "https://app.hyperliquid.xyz/explorer"],
    Polymarket: ["https://polymarket.com/", EXPLORERS[137]],
};
export const messagePlace = ({ typedData }) => typedData.primaryType.startsWith("HyperliquidTransaction:") ? "Hyperliquid" : "Polymarket";
// An amount, or the place a line ends with, as a link with its mark.
function linkedText(text, place) {
    const [home] = PLACES[place], amount = /^[\d.]+ (BTC|USDC)\b/.exec(text);
    if (amount)
        return [markedLink(amount[0], home, amount[1]), text.slice(amount[0].length)];
    return text.endsWith(place) ? [text.slice(0, -place.length), markedLink(place, home)] : [text];
}
/** What this site itself reads in a request, a label and its text a line (../wallet-review.ts), and the place it is for. */
export function showLines(lines, place, withdrawal) {
    const details = document.createElement("dl");
    const safe = lines.some(([label]) => label === "Safe hash");
    details.className = place ? "transfer-details account-action" : "transfer-details";
    for (const [label, text, address] of lines) {
        const { row, name, value } = detailRow(details, label);
        const destination = withdrawal && label === "Receive in" && /^Your wallet · (USDC|USDT) on (Ethereum|Base|BNB Chain)$/.exec(text);
        if ((label === "Trading key" || label === "Key address") && text === "Hyperliquid") {
            details.className = "transfer-details trading-key";
            value.append(markedLink(text, "https://hyperliquid.xyz/"));
            if (address)
                showAddress(value, address);
        }
        else if (withdrawal && label === "You withdraw") {
            value.append(text, " on ", markedLink("Polygon", EXPLORERS[137]));
        }
        else if (withdrawal && destination && address) {
            const explorer = EXPLORERS[withdrawal.chainId];
            name.textContent = "Your wallet";
            value.append(markedLink(destination[1], `${explorer}/token/${withdrawal.token}`), " on ", markedLink(destination[2], explorer));
            showAddress(value, address, explorer);
        }
        else if (withdrawal && label === "Through" && address) {
            name.textContent = "Bridge";
            const verified = document.createElement("span");
            verified.className = "verified";
            verified.textContent = "✓ Address verified";
            value.append(markedLink("Polymarket", "https://polymarket.com/portfolio"), " ", verified);
            showAddress(value, address, EXPLORERS[137]);
        }
        else if (/^(0x)?[0-9a-f]{64}$/.test(text)) {
            row.className = "safe-hash";
            const hash = document.createElement("code");
            hash.textContent = text;
            value.append(hash);
            // One that may be out already has a page to check. One still to be signed does not.
            if (label === "Check status" || label.startsWith("Funding "))
                value.append(externalLink(`${PLACES.Alephium[1]}/transactions/${text}`));
            value.append(copyButton(text));
        }
        else if (safe && label === "Permission for" && address) {
            value.textContent = text;
            showAddress(value, address, EXPLORERS[137]);
        }
        else if (place) {
            value.append(...(label === "Polymarket account" ? [markedLink("Yours", "https://polymarket.com/portfolio", "Polymarket"), text.slice("Yours".length)] : linkedText(text, place)));
            // A look-alike can share the short form, so who is paid stays in full.
            if (address)
                showAddress(value, address, PLACES[place][1], label === "Paid to");
        }
        else
            value.textContent = address ? `${text} ${address}` : text;
    }
    summary.replaceChildren(details);
}
export const TITLES = { confirm: "Confirm with your wallet", addAccounts: "Add accounts", discover: "Find wallets", disconnect: "Disconnect Phantom", sign: "Confirm in your wallet", signTyped: "Confirm in your wallet", submitAlephium: "Confirm in Alephium", signBitcoin: "Confirm in your wallet", postBitcoin: "Send the saved Bitcoin transaction", submitEvmTransaction: "Confirm in your wallet" };
export const picker = byId("picker");
export const pickerTitle = byId("picker-title");
export const walletGrid = byId("wallets");
export const chainsStep = byId("chains-step");
export const chainsBox = byId("chains");
export const addButton = byId("add");
export const setupButton = byId("setup-wallet");
export function setState(state, text) {
    clearTimeout(finishing);
    if (state === "done" && goOn())
        return;
    if (state !== "waiting")
        byId("approval-depth").hidden = true;
    card.dataset.state = state;
    status.textContent = text;
    if (["done", "error", "missing"].includes(state))
        showBackToSoftfork();
    else
        byId("return-to-softfork").hidden = true;
    // A window opened for one request closes once it is done. Softfork opens it without an opener,
    // and the browser still lets it close itself.
    if (state === "done")
        finishing = setTimeout(current.reviewFrame ? showReview : () => window.close(), 1500);
}
// Phantom can queue a signing request without opening a window, especially while locked.
export async function withPhantomReminder(walletId, signing) {
    if (walletId !== "phantom")
        return signing;
    const stalled = setTimeout(() => {
        if (card.dataset.state !== "waiting")
            return;
        walletNote.textContent = "Phantom didn’t open? Click its icon in your browser toolbar to review the request.";
        walletNote.hidden = false;
    }, 3000);
    try {
        return await signing;
    }
    finally {
        clearTimeout(stalled);
        walletNote.hidden = true;
    }
}
// Wallets suppress a connect prompt a page fires on load; a click must carry it. The
// button appears only when the wallet does not already trust this page.
export function connectOnClick(walletName, connect) {
    return new Promise((resolve, reject) => {
        setState("waiting", `${walletName} has not connected to this page yet. Connect, then confirm the request in ${walletName}.`);
        connectButton.textContent = `Connect ${walletName}`;
        connectButton.hidden = false;
        connectButton.onclick = () => {
            connectButton.hidden = true;
            setState("waiting", `Waiting for ${walletName}…`);
            connect().then(resolve, reject);
        };
    });
}
export function showReview() {
    document.body.dataset.view = "review";
}
export function showBackToSoftfork() {
    const back = byId("return-to-softfork");
    back.hidden = false;
    if (current.reviewFrame) {
        back.textContent = "Back to the review";
        back.onclick = showReview;
        return;
    }
    // The window Softfork opened closes; one the browser keeps open goes back to Softfork.
    back.onclick = () => {
        window.close();
        location.replace(APP_ORIGIN);
    };
}
// Local marks keep the signing window independent of the app and third-party image hosts.
const marks = {
    "SOL": "/solana.png",
    "BTC": "/bitcoin.svg",
    "Bitcoin": "/bitcoin.svg",
    "Alephium": "/alephium.png",
    "Jupiter Swap": "/jupiter.png",
    "Orca": "/orca.png",
    "Raydium": "/raydium.png",
    "Hyperliquid": "data:image/png;base64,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",
    "Polymarket": "data:image/png;base64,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",
    "Polygon": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAzMiI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iNCIgZmlsbD0iIzY3MGRlNSIvPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDYuMjg0IDYuMjkzKSBzY2FsZSgwLjgpIj48cGF0aCBkPSJNMTcuNDEgMS4yMjM2M0wxMC41OTQ5IDUuMTM3NzFWMTcuMzUzN0w2LjgzNDYgMTkuNTMzNUwzLjA1MTM1IDE3LjM1MlYxMi45OTA2TDYuODM0NiAxMC44MzAzTDkuMjY3MiAxMi4yNDFWOC43MTIzNUw2LjgxMzM5IDcuMzE5MjZMMCAxMS4yNzc1VjE5LjEwNzVMNi44MzYzNyAyMy4wNDQ1TDEzLjY0OTggMTkuMTA3NVY2Ljg5MzIxTDE3LjQzMyA0LjcxMTY1TDIxLjIxNDUgNi44OTMyMVYxMS4yMzUxTDE3LjQzMyAxMy40MzYxTDE0Ljk3OTIgMTIuMDEzVjE1LjUyNEwxNy40MSAxNi45MjU5TDI0LjI5MDYgMTMuMDExOFY1LjEzNzcxTDE3LjQxIDEuMjIzNjNaIiBmaWxsPSIjZmZmZmZmIi8+PC9nPjwvc3ZnPgo=",
    "Base": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgdmlld0JveD0iMCAwIDExMSAxMTEiPgogIDxjaXJjbGUgY3g9IjU1LjUiIGN5PSI1NS41IiByPSI1NS41IiBmaWxsPSIjZmZmIi8+CiAgPHBhdGggZD0iTTU0LjkyMSAxMTAuMDM0YzMwLjQzOCAwIDU1LjExMy0yNC42MzIgNTUuMTEzLTU1LjAxN0MxMTAuMDM0IDI0LjYzMiA4NS4zNTkgMCA1NC45MjEgMCAyNi4wNDMgMCAyLjM1MyAyMi4xNzEgMCA1MC4zOTJoNzIuODQ3djkuMjVIMGMyLjM1MyAyOC4yMiAyNi4wNDMgNTAuMzkyIDU0LjkyMSA1MC4zOTJaIiBmaWxsPSIjMDA1MmZmIi8+Cjwvc3ZnPgo=",
    "Ethereum": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgdmlld0JveD0iMCAwIDMyIDMyIj4KICA8Y2lyY2xlIGN4PSIxNiIgY3k9IjE2IiByPSIxNiIgZmlsbD0iIzYyN2VlYSIvPgogIDxwYXRoIGQ9Ik0xNiA1IDkgMTYuNSAxNiAyMFoiIGZpbGw9IiNmZmYiLz4KICA8cGF0aCBkPSJtMTYgNSA3IDExLjUtNyAzLjVaIiBmaWxsPSIjZmZmIiBvcGFjaXR5PSIuNiIvPgogIDxwYXRoIGQ9Im05IDE4IDcgNHY1WiIgZmlsbD0iI2ZmZiIvPgogIDxwYXRoIGQ9Im0yMyAxOC03IDR2NVoiIGZpbGw9IiNmZmYiIG9wYWNpdHk9Ii42Ii8+Cjwvc3ZnPgo=",
    "BNB Chain": "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iOTYiIGhlaWdodD0iOTYiIHZpZXdCb3g9IjAgMCA5NiA5NiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTIyLjg4MTQgMTQuNzA0NEw0OC4xNDI5IDBMNzMuNDA0MyAxNC43MDQ0TDY0LjExNyAyMC4xMzY2TDQ4LjE0MjkgMTAuODY0NEwzMi4xNjg3IDIwLjEzNjZMMjIuODgxNCAxNC43MDQ0Wk03My40MDQzIDMzLjI0ODhMNjQuMTE3IDI3LjgxNjZMNDguMTQyOSAzNy4wODg4TDMyLjE2ODcgMjcuODE2NkwyMi44ODE0IDMzLjI0ODhWNDQuMTEzMkwzOC44NTU1IDUzLjM4NTRWNzEuOTI5N0w0OC4xNDI5IDc3LjM2Mkw1Ny40MzAyIDcxLjkyOTdWNTMuMzg1NEw3My40MDQzIDQ0LjExMzJWMzMuMjQ4OFpNNzMuNDA0MyA2Mi42NTc2VjUxLjc5MzJMNjQuMTE3IDU3LjIyNTRWNjguMDg5OEw3My40MDQzIDYyLjY1NzZaTTc5Ljk5ODQgNjYuNDk3Nkw2NC4wMjQzIDc1Ljc2OThWODYuNjM0MUw4OS4yODU3IDcxLjkyOTdWNDIuNTIxTDc5Ljk5ODQgNDcuOTUzMlY2Ni40OTc2Wk03MC43MTExIDIzLjk3NjZMNzkuOTk4NCAyOS40MDg4VjQwLjI3MzJMODkuMjg1NyAzNC44NDFWMjMuOTc2Nkw3OS45OTg0IDE4LjU0NDRMNzAuNzExMSAyMy45NzY2Wk0zOC44NTU1IDc5LjcwMzRWOTAuNTY3OEw0OC4xNDI5IDk2TDU3LjQzMDIgOTAuNTY3OFY3OS43MDM0TDQ4LjE0MjkgODUuMTM1NkwzOC44NTU1IDc5LjcwMzRaTTIyLjg4MTQgNjIuNjU3NkwzMi4xNjg3IDY4LjA4OThWNTcuMjI1NEwyMi44ODE0IDUxLjc5MzJWNjIuNjU3NlpNMzguODU1NSAyMy45NzY2TDQ4LjE0MjkgMjkuNDA4OEw1Ny40MzAyIDIzLjk3NjZMNDguMTQyOSAxOC41NDQ0TDM4Ljg1NTUgMjMuOTc2NlpNMTYuMjg3MyAyOS40MDg4TDI1LjU3NDYgMjMuOTc2NkwxNi4yODczIDE4LjU0NDRMNyAyMy45NzY2VjM0Ljg0MUwxNi4yODczIDQwLjI3MzJWMjkuNDA4OFpNMTYuMjg3MyA0Ny45NTMyTDcgNDIuNTIxVjcxLjkyOTdMMzIuMjYxNSA4Ni42MzQxVjc1Ljc2OThMMTYuMjg3MyA2Ni40OTc2VjQ3Ljk1MzJaIiBmaWxsPSIjRjBCOTBCIi8+Cjwvc3ZnPgo=",
    "USDC": "data:image/png;base64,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",
    "USDT": "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODY4IiBoZWlnaHQ9Ijg2OCIgdmlld0JveD0iMCAwIDg2OCA4NjgiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxjaXJjbGUgY3g9IjQzNCIgY3k9IjQzNCIgcj0iNDM0IiBmaWxsPSIjMUIyNjJEIi8+CjxwYXRoIGZpbGwtcnVsZT0iZXZlbm9kZCIgY2xpcC1ydWxlPSJldmVub2RkIiBkPSJNMjM0LjU2MyAxODRINjQwLjY5N0M2NTAuMzg3IDE4NCA2NTkuMzM5IDE4OS4xNjQgNjY0LjE3MiAxOTcuNTQyTDc4Mi40OTUgNDAyLjY1N0M3ODguNjMxIDQxMy4yOTQgNzg2LjgwOCA0MjYuNzIgNzc4LjA1NiA0MzUuMzQ2TDQ1Mi4zNjggNzU2LjMyN0M0NDEuODE4IDc2Ni43MjQgNDI0Ljg0NiA3NjYuNzI0IDQxNC4yOTYgNzU2LjMyN0w4OS4wNDg0IDQzNS43OEM4MC4wOTI3IDQyNi45NTQgNzguNDE1NyA0MTMuMTM2IDg1LjAwMTMgNDAyLjQzM0wyMTEuNDggMTk2Ljg4NEMyMTYuNDA1IDE4OC44NzkgMjI1LjE0NiAxODQgMjM0LjU2MyAxODRaTTU4OC4yNTcgMjc1LjU3N1YzMzMuMTI5SDQ3Mi41NjdWMzczLjAzMkM1NTMuODIgMzc3LjI5NiA2MTQuNzgyIDM5NC44MSA2MTUuMjM0IDQxNS44MDJMNjE1LjIzMSA0NTkuNTYzQzYxNC43NzkgNDgwLjU1NiA1NTMuODIgNDk4LjA2OSA0NzIuNTY3IDUwMi4zMzNWNjAwLjI1OUgzOTUuNzQ2VjUwMi4zMzNDMzE0LjQ5MiA0OTguMDY5IDI1My41MzEgNDgwLjU1NSAyNTMuMDc4IDQ1OS41NjNMMjUzLjA4MSA0MTUuODAyQzI1My41MzMgMzk0LjgxIDMxNC40OTIgMzc3LjI5NiAzOTUuNzQ2IDM3My4wMzJWMzMzLjEyOUgyODAuMDU1VjI3NS41NzdINTg4LjI1N1pNNDM0LjE1NiA0NzIuMjY4QzUyMC44NjggNDcyLjI2OCA1OTMuMzQ1IDQ1Ny40NTkgNjExLjA4MiA0MzcuNjgzQzU5Ni4wNDEgNDIwLjkxMiA1NDEuNjM2IDQwNy43MTMgNDcyLjU2NyA0MDQuMDg5VjQ0NS44NjdDNDYwLjE4NyA0NDYuNTE2IDQ0Ny4zMzYgNDQ2Ljg1OCA0MzQuMTU2IDQ0Ni44NThDNDIwLjk3NiA0NDYuODU4IDQwOC4xMjUgNDQ2LjUxNiAzOTUuNzQ2IDQ0NS44NjdWNDA0LjA4OUMzMjYuNjc2IDQwNy43MTMgMjcyLjI3MSA0MjAuOTEyIDI1Ny4yMyA0MzcuNjgzQzI3NC45NjggNDU3LjQ1OSAzNDcuNDQ0IDQ3Mi4yNjggNDM0LjE1NiA0NzIuMjY4WiIgZmlsbD0iIzAwOTM5MyIvPgo8L3N2Zz4K",
};
