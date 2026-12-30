// What the window shows, and the button a wallet's prompt needs a click on.
import type { Line } from "../wallet-review.ts";
import { current } from "./current.ts";

/** An element index.html has. */
export const byId = <Kind extends HTMLElement = HTMLElement>(id: string) => document.querySelector<Kind>("#" + id)!;

export const APP_ORIGIN = document.querySelector<HTMLMetaElement>('meta[name="softfork-app"]')!.content;
export const card = document.querySelector("main")!;
export const title = byId("title");
export const summary = byId("summary");
export const network = byId("network");
export const walletNote = byId("wallet-note");
export const connectButton = byId<HTMLButtonElement>("connect");
export const status = byId("status");
export const footer = document.querySelector<HTMLElement>(".footer")!;
let finishing: ReturnType<typeof setTimeout> | undefined;
// Takes over from closing when there is more to do, and says whether it did (main.ts).
let goOn = () => false;
export const beforeClosing = (handler: () => boolean) => { goOn = handler; };

export function showSummary(text: string) {
  summary.replaceChildren();
  network.hidden = true;
  const transfer = /^Send (\S+) (\S+) from (\S+) to (\S+) on Alephium\.$/.exec(text);
  if (!transfer) {
    summary.textContent = text;
    return;
  }
  title.textContent = `Send ${transfer[1]} ${transfer[2]}`;
  network.hidden = false;
  showLines([["From", transfer[3]], ["To", transfer[4]]]);
}

/** What this site itself reads in a request, a label and its text a line (../wallet-review.ts). */
export function showLines(lines: Line[]) {
  const details = document.createElement("dl");
  details.className = "transfer-details";
  for (const [label, ...texts] of lines) {
    const row = document.createElement("div");
    const name = document.createElement("dt");
    name.textContent = label;
    const value = document.createElement("dd");
    value.textContent = texts.join(" ");
    row.append(name, value);
    details.append(row);
  }
  summary.replaceChildren(details);
}

export const TITLES: Record<string, string> = { confirm: "Confirm with your wallet", addAccounts: "Add accounts", discover: "Find wallets", disconnect: "Disconnect Phantom", sign: "Confirm in your wallet", signTyped: "Confirm in your wallet", submitAlephium: "Confirm in Alephium", sendBitcoin: "Confirm in your wallet", postBitcoin: "Send the saved Bitcoin transaction", submitEvmTransaction: "Confirm in your wallet" };
export const picker = byId("picker");
export const pickerTitle = byId("picker-title");
export const walletGrid = byId("wallets");
export const chainsStep = byId("chains-step");
export const chainsBox = byId("chains");
export const addButton = byId<HTMLButtonElement>("add");
export const setupButton = byId<HTMLButtonElement>("setup-wallet");

export function setState(state: string, text: string) {
  clearTimeout(finishing);
  if (state === "done" && goOn()) return;
  card.dataset.state = state;
  status.textContent = text;
  if (["done", "error", "missing"].includes(state)) showBackToSoftfork();
  else byId("return-to-softfork").hidden = true;
  // A window opened for one request closes once it is done. Softfork opens it without an opener,
  // and the browser still lets it close itself.
  if (state === "done") finishing = setTimeout(current.reviewFrame ? showReview : () => window.close(), 1500);
}

// Phantom can queue a signing request without opening a window, especially while locked.
export async function withPhantomReminder<T>(walletId: string, signing: Promise<T>) {
  if (walletId !== "phantom") return signing;
  const stalled = setTimeout(() => {
    if (card.dataset.state !== "waiting") return;
    walletNote.textContent = "Phantom didn’t open? Click its icon in your browser toolbar to review the request.";
    walletNote.hidden = false;
  }, 3000);
  try {
    return await signing;
  } finally {
    clearTimeout(stalled);
    walletNote.hidden = true;
  }
}

// Wallets suppress a connect prompt a page fires on load; a click must carry it. The
// button appears only when the wallet does not already trust this page.
export function connectOnClick(walletName: string, connect: () => Promise<any>): Promise<any> {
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
