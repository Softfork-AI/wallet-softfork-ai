// The one review of an action and its slide, framed by the app. It reads what is about to be signed
// itself; what it cannot read it shows as the app's word. Only a slide here leaves an approval, in a
// cookie of this host, which the wallet window takes once, as the trading key's frame does for an
// order. WebKit keeps a frame's storage and BroadcastChannel apart from the window's while the frame
// sits in the app's page, but not this host's cookies. __Host- keeps every other softfork.ai host
// from setting it, and Softfork's server never gets it. The cookie names the reviewed wallet action by its
// digest, which the window compares with the action Rust sends.
//
// One slide can also approve a plan: an action and what each step after it is held to, which this
// tab's frames keep. A later step gets its approval from a hidden frame, without a slide of its own,
// only while it keeps to that.
import { base58, fromBase64, hex } from "./bytes.ts";
import { APPROVAL, canonical, ECDSA, HANDLE, PLAN_NEXT, readRecord, TRADING_KEY_MADE, writeRecord } from "./records.ts";
import type { SolanaMessage, WalletAction } from "./types.d.ts";
import { type CheckedFacts, keepsFacts, keepsTo, limitsOf, loadWalletCheck, readSolana } from "./wallet-check.ts";
import { bitcoinReview, feeOf, type Line, messageReview, type PlanLine, planReview, readReview, readSolanaAction, REFERENCED, type Review, solanaAddress, type Step } from "./wallet-review.ts";

const app = document.querySelector<HTMLMetaElement>('meta[name="softfork-app"]')!.content;
const root = document.querySelector<HTMLElement>("#review")!;
// Rows of the app's that repeat what this page read in the transaction.
const READ = new Set(["Network", "Receive in", "To", "Contract", "Router", "New allowance",
  "Approval token", "Token contract", "Maximum allowance", "Maximum new allowance", "Pool takes at least", "Pool takes at most", "Limit price", "Price range", "Highest price", "Lowest price"]);
const FEES = ["Maximum fee", "Maximum network fee"];
// What a row names is on this network, else on the one the transaction is for.
const PLACE = /\b(?:Ethereum|BNB Chain|Base|Solana|Bitcoin|Alephium|Hyperliquid|Polygon)\b/;
// An amount of a token, or the token alone, with what the line says of it.
const ASSET = /^(?:(?:≈|up to |at most |about )?[\d,.]+ )?([^\s,]+)(?:$|,| (?:or|at|on|of|back|later|\())/i;

/** What the app says of an action or a step, beside what this page reads itself. */
type Told = { title?: string; legs?: Line[]; accounts?: Line[]; rows?: Line[] };
type AskedStep = { chain: number | "solana"; account: string; walletId: string; feeMost: string; slippageBps?: number; call: { to: string; value: string; data: string }; limits: CheckedFacts[]; told?: Told };
/** An action the app names, which its wallet or, with `signs`, its trading key signs. */
type Asked = { actionId: string; walletId: string; walletAction: WalletAction; intent?: unknown; signs?: string; desktop?: boolean; stays?: boolean };
/** A review to draw, of an action or of a plan that starts with one. */
type Approval = Asked & { review: Told & { more: Line[] }; plan?: { steps: AskedStep[] }; locked?: boolean; waiting?: string; handoff?: boolean; logo?: string; icons?: Record<string, string> };
/** A step of a plan already approved: its place among the steps, or -1 for its first action prepared again. */
type Following = Asked & { handle: string; plan: string; step: number };
/** What an approval says: the action by its digest, or the bytes of a trading key's order. */
type ApprovalRecord = { actionId: string; walletId?: string; walletAction?: string; intent?: unknown; signs?: string; nextTitle?: string };
/** What a step is held to: on Solana, one of these limits for each venue, or the same transaction again. */
type PlanStep = { chain: number | string; account: string; walletId: string; feeMost?: string; slippageBps?: number; until?: number; same?: string; limits?: CheckedFacts[] } & Partial<CheckedFacts>;
type Plan = { handle: string; until: number; steps: PlanStep[]; again?: PlanStep; used?: number };

let check: WebAssembly.Instance, slide: ReturnType<typeof makeSlide>;
let shown: { approval: Approval; steps?: PlanStep[]; again?: PlanStep; record?: ApprovalRecord; used?: boolean };
const OUT_OF_VIEW = "Bring the whole order into view";
/** What of an order has to be in plain sight, and what keeps it from that. */
const parts = new Map<Element, string | undefined>();
let inView: boolean | undefined, calm = false, settling: ReturnType<typeof setTimeout> | undefined;

const answer = (data: object) => parent.postMessage(data, app);

function valid({ actionId, walletId, walletAction, signs, tradingKey, next, plan, review }: Record<string, any>) {
  // A trading key's order has no wallet action: its own frame signs these bytes. No plan covers one,
  // and nothing else may come with it: the slide would be for the order, whatever the review shows.
  if (signs !== undefined) return [next, tradingKey, plan, walletAction].every((other) => other === undefined) && /^[0-9a-f]{64}$/.test(actionId) && /^0x[0-9a-f]{2,2000}$/.test(signs);
  if (review && (next !== undefined || tradingKey !== undefined)) return false;
  if (next !== undefined) return HANDLE.test(plan) && (next === null || HANDLE.test(next.handle) && /^[0-9a-f]{64}$/.test(next.token));
  if (tradingKey !== undefined) return /^0x[0-9a-f]{40}$/.test(tradingKey);
  if (!/^(?:[0-9a-f]{32}|[0-9a-f]{64})$/.test(actionId)) return false;
  // A plan whose steps are all still to be prepared has no action yet.
  if (review && plan && walletAction === undefined) return true;
  return typeof walletId === "string" && ["evm", "solana", "bitcoin", "alephium", "hyperliquid"].includes(walletAction?.kind);
}

async function recordOf({ actionId, walletId, walletAction, intent, signs }: Asked): Promise<ApprovalRecord> {
  if (signs !== undefined) return { actionId, signs };
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(walletAction))));
  return {
    actionId, walletId,
    walletAction: hex(digest),
    // Signing the exact action repeats it; only an operation's terms say more.
    ...(intent ? { intent } : {}),
  };
}

// Softfork Desktop's browser has none of its cookies, so there the approval goes in the wallet
// window's link. Anyone can make a link, so this page signs it, with a key that stays in Desktop: in
// a cookie, since the Mac's web view forgets a frame's storage when the app quits.
const DESKTOP_KEY = "softfork.desktopKey";
async function sealed(record: object) {
  const key = readRecord(DESKTOP_KEY)
    ?? await crypto.subtle.exportKey("jwk", (await crypto.subtle.generateKey(ECDSA, true, ["sign"])).privateKey);
  // Written on each use: WebKit drops a script's cookie a week after it was last written.
  writeRecord(DESKTOP_KEY, key, 400 * 24 * 60 * 60);
  const terms = JSON.stringify({ ...record, at: Date.now() });
  const signature = await crypto.subtle.sign(ECDSA, await crypto.subtle.importKey("jwk", key, ECDSA, false, ["sign"]), new TextEncoder().encode(terms));
  return { terms, x: key.x, y: key.y, signature: Array.from(new Uint8Array(signature)) };
}

const leave = (handle: string, record: object) => writeRecord(APPROVAL + handle, record, 120);

const PLAN = "softfork.plan";
const PLAN_SECONDS = 30 * 60;
const AGAIN_SECONDS = 120;
// The last step used of a plan, which a tab copied from this one sees too. Below any step until one is used.
const USED = "softfork.planUsed.", UNUSED = -2;

function readPlan(): Plan | null {
  try { return JSON.parse(sessionStorage.getItem(PLAN)!); } catch { return null; }
}

// Nothing more of the plan is approved, and a wallet window that waits for its next step closes. Only
// for one slid for here: a cookie for each name the app sends would push out the ones that count.
function endPlan(handle?: string) {
  const own = handle && readPlan()?.handle === handle;
  if (!own && (!handle || readRecord(USED + handle) === null)) return;
  if (own) sessionStorage.removeItem(PLAN);
  writeRecord(USED + handle, null, 0);
  writeRecord(PLAN_NEXT + handle, { ended: true }, 120);
}

const wordsOf = (limits: CheckedFacts) => Number.isInteger(limits?.kind) && limits.facts?.length === 8 && limits.facts.every((word) => /^[0-9a-f]{64}$/.test(word));

// What the steps after the first are held to, from what the app asks for: a call to compare with, or
// on Solana, where it cannot be made yet, limits, one for each venue it may use.
function planSteps({ steps }: { steps: AskedStep[] }): PlanStep[] {
  if (!Array.isArray(steps) || !steps.length) throw new Error("This plan has no steps. Nothing was approved.");
  return steps.map(({ chain, account, walletId, feeMost, call, limits, slippageBps = 0 }) => {
    const known = typeof walletId === "string" && (chain === "solana"
      ? Array.isArray(limits) && limits.length > 0 && limits.every((limit) => wordsOf(limit) && solanaAddress(limit.facts[5]) === account)
      : [1, 56, 8453].includes(chain) && /^0x[0-9a-f]{40}$/i.test(account) && /^[0-9]{1,30}$/.test(feeMost)
        // As much as Softfork's server lets anyone choose.
        && Number.isInteger(slippageBps) && slippageBps >= 0 && slippageBps <= 1_000
        && /^0x[0-9a-f]{40}$/i.test(call?.to) && /^0x[0-9a-f]{1,64}$/i.test(call.value) && /^0x(?:[0-9a-f]{2})*$/i.test(call.data));
    if (!known) throw new Error("This plan has a step this page cannot check. Nothing was approved.");
    if (chain === "solana") return { chain, account, walletId, limits };
    return { chain, account: account.toLowerCase(), walletId, feeMost, slippageBps, ...limitsOf(check, { ...call, chainId: chain, from: account }, slippageBps) };
  });
}

// A Solana transaction all but its blockhash, or nothing when it is not laid out as Softfork's are.
// Phantom signs one of its two copies and other wallets the other, so both must be the same.
function withoutBlockhash({ message, messageBase64 }: SolanaMessage) {
  const bytes = fromBase64(messageBase64), text = hex(bytes);
  if (base58(bytes) !== message || !/^01(?:00){64}0100/.test(text)) return;
  const at = 2 * (69 + 32 * bytes[68]);
  return text.slice(0, at) + text.slice(at + 64);
}

// Who signs a Solana transaction: the first of its accounts. The app's word for it is not used.
const signerOf = (data: SolanaMessage) => withoutBlockhash(data) && base58(fromBase64(data.messageBase64).subarray(69, 101));

// A Solana transaction lasts about a minute, so the app may prepare it once more after the slide: the
// same but for its blockhash, or a swap that takes no more and pays no less.
async function againOf({ walletId, walletAction }: Asked): Promise<PlanStep | undefined> {
  if (walletAction?.kind !== "solana") return;
  const { data } = walletAction, read = await readSolana(check, data);
  return { chain: "solana", account: data.expectedAddress, walletId, same: withoutBlockhash(data), limits: read?.kind === 18 ? [read] : [] };
}

function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className?: string, ...children: (Node | string)[]) {
  const made = document.createElement(tag);
  if (className) made.className = className;
  made.append(...children);
  return made;
}

// The app supplies decorative marks. The amounts, addresses and names remain the wallet's.
function mark(icon?: string) {
  if (!icon || !["data:image/", "/assets/", "/src/assets/"].some((start) => icon.startsWith(start))) return [];
  const image = new Image();
  image.alt = "";
  image.addEventListener("error", () => image.remove());
  image.src = new URL(icon, app).href;
  return [image];
}

function reviewLink(key: string, value: string | HTMLElement, title: string, icon?: string) {
  const link = element("button", "review-link", ...mark(icon), typeof value === "string" ? element("span", "", value) : value);
  link.type = "button";
  link.setAttribute("role", "link");
  link.title = title;
  const { actionId } = shown.approval;
  link.addEventListener("click", (event) => {
    if (event.isTrusted) answer({ actionId, reviewLink: key });
  });
  return link;
}

// The review is a cross-origin frame. A user-initiated copy event works without
// giving the frame permission to write to the clipboard in the background.
function copyAddress(address: string) {
  let written = false;
  function write(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/plain", address);
    event.preventDefault();
    written = true;
  }
  document.addEventListener("copy", write);
  try {
    return document.execCommand("copy") && written;
  } finally {
    document.removeEventListener("copy", write);
  }
}

function addressCode(address: string, compact: boolean, key?: string) {
  const full = element("code", compact ? "one-line" : "", address);
  const link = key ? reviewLink(key, full, "View on the block explorer") : undefined;
  link?.setAttribute("aria-label", `View ${address} on the block explorer`);
  const copy = element("button", "copy-address");
  copy.type = "button";
  function status(message = "") {
    copy.title = message || "Copy in full";
    copy.setAttribute("aria-label", message || `Copy ${address}`);
    copy.textContent = message ? (message === "Copied" ? "✓" : "×") : "";
  }
  status();
  copy.addEventListener("click", async (event) => {
    if (!event.isTrusted) return;
    try {
      if (!copyAddress(address)) await navigator.clipboard.writeText(address);
      status("Copied");
    } catch {
      status("Copy failed");
    }
    setTimeout(() => status(), 1500);
  });
  const row = element("span", "address", copy, link ?? full);
  if (compact) {
    const short = element("button", "show-address", `${address.slice(0, 5)}…${address.slice(-5)}`);
    short.type = "button";
    short.title = address;
    short.setAttribute("aria-label", `Show full address ${address}`);
    // The short form reveals the address. The explorer arrow stays a separate target.
    function showFull() {
      short.remove();
      if (link) link.prepend(full);
      else row.append(full);
    }
    const fit = new ResizeObserver(() => {
      showFull();
      if (full.scrollWidth > full.clientWidth) {
        full.remove();
        copy.after(short);
      }
    });
    fit.observe(row);
    short.addEventListener("click", () => {
      fit.disconnect();
      full.className = "";
      showFull();
    });
  }
  return row;
}

function lines(rows: PlanLine[], own?: boolean) {
  const { icons, logo, walletId } = shown.approval;
  const known = (name: string) => icons !== undefined && Object.hasOwn(icons, name);
  // The link's name for an address, unless the app does not know the network it is on.
  const keyOf = (address: string, place?: string) => !icons || place && !known(place) ? undefined : place ? `${address} on ${place}` : address;
  function display(label: string, value: string, place?: string): HTMLElement {
    if (!icons) return element("span", "", value);
    if (known("fees") && ["Total fees", "Network fee", ...FEES].includes(label) && !value.includes(" on ")) return reviewLink("fees", value, "View network gas prices", icons.fees);
    // Softfork Desktop's app before 2027 names a venue and its network as one.
    if (known(value)) return reviewLink(value, value, `View ${value}`, icons[value]);
    // Keep a route as it is written, including the pool Jupiter uses and any alternative venues.
    const parts = value.split(/ (via|or|on|→|·) /), names = parts.filter((_, index) => index % 2 === 0);
    if (parts.length > 1 && names.some(known)) {
      return element("span", "route", ...names.map((name, index): HTMLElement =>
        element("span", "", ...(index ? [element("i", "", parts[index * 2 - 1]), " "] : []), display("", name, place))));
    }
    const asset = ASSET.exec(value)?.[1] ?? "", token = place ? `${asset} on ${place}` : asset;
    if (known(token)) return reviewLink(token, value, `View ${asset}`, icons[token]);
    return element("span", "value", ...(value === "Your own account" && walletId ? mark(logo) : []), value);
  }
  return element("dl", "lines", ...rows.map((row) => {
    if (!Array.isArray(row)) {
      if (!own) throw new Error("Invalid review detail.");
      const prompts = row.prompts.map(({ title, spender }) =>
        element("li", "", title, ...(spender ? [addressCode(spender, true, keyOf(spender, row.place))] : [])));
      return element("div", "prompts", element("dt", "", `${prompts.length} wallet prompts`),
        element("dd", "", element("ol", "", ...prompts)));
    }
    const [label, text, address] = row;
    const [said, ...notes] = text.split("\n"), place = PLACE.exec(`${label} ${text}`)?.[0] ?? row[3];
    // Another's address can share its short form with a look-alike, so who is paid, a bridge too, and an unknown spender stay in full.
    const full = ["Paid to", "To", "Recipient", "Through"].includes(label) ? !/^(?:Your own|The same) /.test(said) : label === "Permission for" && said === "This contract";
    const value = said || (address && full ? "This address" : "");
    return element("div", /^Step \d+$/.test(label) ? "step" : "", element("dt", "", label),
      element("dd", "", ...(value ? [display(row[3] ? "" : label, value, place)] : []), ...notes.map((note) => element("small", "", known(note) ? reviewLink(note, note, `View ${note}`, icons![note]) : note)),
        ...(address ? [addressCode(address, !full, keyOf(address, place))] : [])));
  }));
}

// The rows of the app's that say more than this page read.
function toldRows({ legs = [], accounts = [], rows = [] }: Told, read?: Review, chainId?: number | string): Line[] {
  if (!read) return [...legs, ...accounts, ...rows];
  const spender = read.lines.some(([label]) => label === "Permission for") ? ["Spender", "Permission for"] : [];
  // The transaction does not name Base's data fee, so there the app's total stays.
  const fee = !chainId || Number(chainId) === 8453, least = read.whole || read.lines.some(([, text]) => text.endsWith(" or more"));
  const bitcoin = chainId === "bitcoin" ? ["From", "Recipient", "Network fee", "Inputs", "Change"] : [];
  const known = (label: string) => READ.has(label) || bitcoin.includes(label) || spender.includes(label) || !fee && FEES.includes(label) || least && label.startsWith("Minimum ");
  // This page read the address, but the name the person saved it under only the app knows. An Alephium
  // script does not say who is paid, and not every transaction says through what.
  const reads = (...labels: string[]) => read.lines.some(([own, said]) => labels.includes(own) && said !== REFERENCED);
  const named = accounts.filter(([label, text, address]) => label === "To" ? text && address || !reads("Paid to")
    : ["Through", "Via"].includes(label) && !reads("Through", "Contract"));
  // What a transfer sets off elsewhere, as a swap to another network does, only the app knows.
  const further = read.whole ? [] : legs.filter(([label, amount]) => !read.lines.some(([own, text]) => own === label || text === amount));
  return [...named, ...[...further, ...rows].filter(([label, text]) => !known(label) && !read.lines.some(([own, said]) => own === label && said === text))];
}

function draw(read: { lines: PlanLine[]; shown?: { read?: Review }[] } | undefined, told: Line[], more: Line[]) {
  // The Bitcoin payment is decoded here. Its separate payout and refund terms come from the quote.
  const bitcoinSwap = shown.approval.walletAction?.kind === "bitcoin" && told.some(([label]) => label === "Arrives at");
  root.classList.toggle("bitcoin-swap", bitcoinSwap);
  root.classList.toggle("order", shown.approval.signs !== undefined);
  // Only fold the current position for a single, decoded action with no debt.
  // Changes to collateral rules and unfamiliar rows stay in the main review.
  const single = read && (!read.shown || read.shown.length === 1 && read.shown[0].read);
  const supply = single && shown.approval.walletAction?.kind === "evm"
    && told.some(([label, value]) => label === "Health" && value === "No debt")
    && told.find(([label, , address]) => label.endsWith(" supplied") && !address);
  const summary = element("summary", "", supply ? "Projected supply" : "Details from Softfork");
  if (supply) {
    const position = ([label, value, address]: Line) => {
      if (address) return false;
      if (label === "Health") return value === "No debt";
      if (label === "Collateral") return value === "None" || /^[\d$]/.test(value) || value.endsWith(" can't back a loan here");
      return label === "Market" || label === "Borrowing power" || label === supply[0];
    };
    more = [...told.filter(position), ...more];
    told = told.filter((line) => !position(line));
    summary.append(element("span", "", supply[1]));
  }
  const details = element("details", "", summary, ...(supply ? [element("p", "told", "Details from Softfork")] : []), lines(more));
  details.open = Boolean(root.querySelector("details")?.open);
  root.replaceChildren(
    ...(read ? [lines(read.lines, true), ...(read.shown?.some((step) => !step.read) ? [] : [element("p", "read", read.shown ? "✓ Rechecked before each signature" : "✓ Read from what you are about to sign")])] : []),
    ...(read ? [] : [element("p", "unread", "This page could not read this transaction. What follows is what Softfork says it does.")]),
    ...(read && told.length ? [element("p", "told", "Worked out by Softfork")] : []),
    ...(told.length ? [lines(told)] : []), ...(more.length ? [details] : []), slide.element);
  root.hidden = false;
}

function drawPlan({ walletAction, plan, review }: Approval, later: PlanStep[], solana?: CheckedFacts, message?: Review) {
  const steps: Step[] = [...later], told: Told[] = plan!.steps.map((step) => step.told ?? {});
  if (walletAction) {
    const { kind, data } = walletAction;
    steps.unshift((kind === "evm" ? { exact: true, chain: data.chainId, account: data.from.toLowerCase(), feeMost: feeOf(data), ...limitsOf(check, data, 0) }
      : { chain: kind, ...(kind === "solana" && { account: signerOf(data), ...(solana && { limits: [solana], exact: true }) }), ...(message && { message: { ...message, asks: "to sign it" } }) }) as Step);
    told.unshift(review);
  }
  const read = planReview(steps);
  // Carry the next prompt's decoded title into the first window. The next call is checked again there.
  const first = read.shown[0];
  if (walletAction?.kind === "evm" && shown.record && first.index === 1 && first.prompts.length === 2) {
    shown.record.nextTitle = first.read?.title;
  }
  const more = review.more.map((line): Line => walletAction?.kind === "evm" && FEES.includes(line[0])
    ? ["Step 1 fee cap", line[1]] : line);
  // Equal Solana fee estimates belong to every step, not just the first one.
  const fee = told[0]?.rows?.find(([name]) => name === "Fees")?.[1];
  const sharedFee = fee && steps.length > 1 && steps.every((step, index) => step.chain === "solana"
    && told[index].rows?.some(([name, value]) => name === "Fees" && value === fee));
  const details = read.shown.flatMap(({ index, step, label, place, read: own }) => {
    const rows = toldRows(told[index], own, own && (step.feeMost !== undefined || step.chain === "bitcoin") ? step.chain : undefined);
    if (!own?.asks && !rows.length) throw new Error("This plan has a step nobody described. Nothing was approved.");
    const rest = sharedFee ? rows.filter(([name, value]) => name !== "Fees" || value !== fee) : rows;
    const title = read.shown.length > 1 && own?.title || !own && told[index].title;
    return (rest.length && title ? [[label, title] satisfies Line, ...rest] : rest).map(([name, text, address]): Line => [name, text, address, place]);
  });
  if (sharedFee) details.unshift(["Fees per step", fee]);
  draw(read, details, more);
}

// No wallet asks again after an order, so its slide waits until the lines it signs and the slide
// itself have been in plain sight together for a moment: the page around this frame could cut them
// off, cover them or change them under the pointer. Only Chromium tells what is covered (README).
function settle() {
  clearTimeout(settling);
  calm = shown.approval.signs === undefined;
  if (inView && !calm) settling = setTimeout(() => { calm = true; unlock(); }, 600);
  unlock();
}

function unlock() {
  const { locked, waiting, logo, handoff } = shown.approval;
  slide.element.hidden = Boolean(handoff && waiting && locked);
  slide.show(locked === true || !calm, waiting, logo, calm || inView !== false ? undefined : [...parts.values()].find(Boolean));
}

// Only for an order: while a frame asks this, Chromium drops clicks for a moment after the frame moved.
const sight = new IntersectionObserver((entries) => {
  for (const { target, intersectionRatio, isVisible } of entries as (IntersectionObserverEntry & { isVisible?: boolean })[]) {
    // A scaled screen can cut up to a pixel off the slide.
    if (parts.has(target)) parts.set(target, intersectionRatio < 0.97 ? OUT_OF_VIEW : isVisible === false ? "Something is covering the order" : undefined);
  }
  if (shown.used || !parts.size) return;
  inView = ![...parts.values()].some(Boolean);
  slide.lock();
  settle();
}, { threshold: [0, 0.5, 0.97, 1], trackVisibility: true, delay: 100 } as IntersectionObserverInit);

// The slide moves with the pointer and counts at the end of its track, or with Enter or Space on its
// knob. A click does nothing, and neither does an event a script made.
function makeSlide(onSlide: () => void) {
  const label = element("span", "slide-label");
  const knob = element("button", "slide-knob");
  const track = element("div", "slide", label, knob);
  knob.type = "button";
  let start: number | undefined, resting: ReturnType<typeof setTimeout> | undefined, locked = true;
  const travel = () => track.clientWidth - 52;
  const move = (x: number) => {
    knob.style.transform = `translateX(${x}px)`;
    label.style.opacity = String(1 - x / Math.max(travel(), 1));
  };
  const atEnd = (event: PointerEvent) => event.clientX - start! >= travel() * 0.9;
  const stop = () => { clearTimeout(resting); start = undefined; track.classList.remove("dragging"); move(0); };
  const done = () => { stop(); if (!locked) onSlide(); };
  knob.addEventListener("pointerdown", (event) => {
    if (locked || !event.isTrusted || !event.isPrimary || event.button !== 0 || travel() <= 0) return;
    knob.setPointerCapture(event.pointerId);
    track.classList.add("dragging");
    start = event.clientX;
  });
  knob.addEventListener("pointermove", (event) => {
    if (start === undefined || !event.isTrusted) return;
    move(Math.min(Math.max(event.clientX - start, 0), travel()));
    clearTimeout(resting);
    // Letting go outside the frame may not be heard.
    if (atEnd(event)) resting = setTimeout(done, 400);
  });
  // On letting go: only then may the app open the wallet's window on a phone.
  knob.addEventListener("pointerup", (event) => {
    if (start === undefined || !event.isTrusted) return;
    if (atEnd(event)) done(); else stop();
  });
  for (const lost of ["pointercancel", "lostpointercapture"] as const) knob.addEventListener(lost, stop);
  knob.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (event.isTrusted && !event.repeat) done();
  });
  return {
    element: track,
    lock() { locked = true; stop(); },
    show(isLocked: boolean, waiting?: string, logo?: string, blocked?: string) {
      locked = knob.disabled = isLocked || Boolean(waiting);
      track.classList.toggle("locked", locked);
      track.classList.toggle("waiting", Boolean(waiting));
      const text = waiting || blocked || "Slide to approve";
      label.replaceChildren(element("span", waiting || blocked ? "" : "slide-text", text));
      knob.setAttribute("aria-label", text);
      knob.replaceChildren(logo ? Object.assign(new Image(), { src: new URL(logo, app).href, alt: "" }) : "›");
    },
  };
}

function approve() {
  shown.used = true;
  const { approval, record, steps, again } = shown;
  const handle = crypto.randomUUID().replaceAll("-", "");
  slide.show(true, "Opening your wallet…", approval.logo);
  // One slide leaves one approval. Softfork Desktop's is its link, but for an order, which its own frame signs.
  const linked = record && approval.desktop && approval.signs === undefined;
  const send = async () => {
    // One plan a tab: any other slide ends it.
    endPlan(readPlan()?.handle);
    // Without site storage each step asks for its own slide.
    if (steps || again) try {
      sessionStorage.setItem(PLAN, JSON.stringify({ handle, until: Date.now() + PLAN_SECONDS * 1_000, steps: steps ?? [],
        again: again && { ...again, until: Date.now() + AGAIN_SECONDS * 1_000 } }));
      writeRecord(USED + handle, UNUSED, PLAN_SECONDS);
    } catch {}
    if (record && !linked) leave(handle, { ...record, ...(steps && approval.stays && { plan: handle }) });
    answer({ approved: handle, actionId: approval.actionId, ...(linked && { link: await sealed(record) }) });
  };
  // The app's own page opens the window immediately while the slide still counts as a gesture.
  if (top === parent) send(); else setTimeout(send, 1_500);
}

async function show(approval: Approval) {
  if (shown?.approval.actionId !== approval.actionId) document.scrollingElement?.scrollTo(0, 0);
  const asked: typeof shown = shown = { approval };
  slide ??= makeSlide(approve);
  clearTimeout(settling);
  slide.lock();
  sight.disconnect();
  parts.clear();
  inView = undefined;
  try {
    // Only these are read here, so no other review waits for the check.
    if (approval.plan || approval.signs !== undefined || ["evm", "solana", "hyperliquid"].includes(approval.walletAction.kind)) check ??= await loadWalletCheck();
    asked.steps = approval.plan && planSteps(approval.plan);
    asked.again = await againOf(approval);
    asked.record = approval.plan && !approval.walletAction ? undefined : await recordOf(approval);
    const { walletAction } = approval;
    if (walletAction?.kind === "alephium" && approval.plan) {
      throw new Error("This Alephium transaction needs its own review on wallet.softfork.ai.");
    }
    if (approval.plan) {
      const read = walletAction?.kind === "solana" ? await readSolanaAction(check, walletAction.data) : undefined;
      const message = walletAction?.kind === "hyperliquid" ? await messageReview(check, walletAction.data) : walletAction?.kind === "bitcoin" ? bitcoinReview(walletAction.data) : undefined;
      if (shown !== asked) return;
      drawPlan(approval, asked.steps!, read, message);
    } else {
      const read = await readReview(check, approval);
      if (shown !== asked) return;
      const chain = walletAction?.kind === "evm" ? walletAction.data.chainId : walletAction?.kind === "bitcoin" ? "bitcoin" : undefined;
      draw(read, toldRows(approval.review, read, chain), approval.review.more);
    }
    if (approval.signs !== undefined) for (const part of [root.firstElementChild!, slide.element]) {
      parts.set(part, OUT_OF_VIEW);
      sight.observe(part);
    }
    settle();
  } catch (error) {
    if (shown !== asked) return;
    root.replaceChildren(element("p", "notice", (error as Error).message));
    root.hidden = false;
  }
}

// The step a request is for: one of the plan's, or -1 for its first action prepared again.
const stepOf = (plan: Plan | null, step: number) => step === -1 ? plan?.again : Number.isInteger(step) ? plan?.steps[step] : undefined;

// Why a later step may not go on with the plan's slide, or nothing. `read` is what the check reads in a Solana one.
function refusal(plan: Plan | null, { step, walletId, walletAction }: Following, read?: CheckedFacts) {
  const limits = stepOf(plan, step);
  if (!plan || !limits) return "The plan you approved is not open in this tab any more.";
  if (Date.now() > (limits.until ?? plan.until)) return `You approved this ${step === -1 ? "more than 2 minutes ago" : "plan more than 30 minutes ago"}.`;
  const used = readRecord(USED + plan.handle);
  // A browser may drop a cookie. A copied tab could then use a step again.
  if (used === null) return "This browser no longer knows which steps were already approved.";
  if (step <= Math.max(plan.used ?? UNUSED, used)) return "This step of the plan was already approved once.";
  // Prepared again, it takes the place of the one slid for, which no wallet window may have taken.
  if (step === -1 && !readRecord(APPROVAL + plan.handle)) return "It may already have gone to your wallet.";
  const { kind, data } = walletAction, solana = limits.chain === "solana";
  if (kind !== (solana ? "solana" : "evm") || kind === "evm" && data.chainId !== limits.chain) return "This step is on another network than you approved.";
  if ((kind === "solana" ? data.expectedAddress : data.from.toLowerCase()) !== limits.account || walletId !== limits.walletId) return "This step uses another account or wallet than you approved.";
  if (kind === "evm" && feeOf(data) > BigInt(limits.feeMost!)) return "The network fee is now higher than you approved.";
  if (!(kind === "solana" ? keepsSolana(limits, data, read) : keepsTo(check, limits as CheckedFacts, data))) return "This step now takes more, pays less or does something else than you approved.";
}

function keepsSolana({ same, limits }: PlanStep, data: SolanaMessage, read?: CheckedFacts) {
  const now = withoutBlockhash(data);
  return now !== undefined && (now === same || read !== undefined && limits!.some((limit) => keepsFacts(check, limit, read)));
}

async function approveStep(approval: Following) {
  const { handle, plan: id, step, desktop, stays } = approval;
  let refused, record;
  try {
    check ??= await loadWalletCheck();
    record = await recordOf(approval);
    // The same for every venue the step may use.
    const pays = stepOf(readPlan(), step)?.limits?.[0]?.facts[1];
    const solana = approval.walletAction.kind === "solana" ? await readSolana(check, approval.walletAction.data, pays ? [pays] : []) : undefined;
    // Under another plan's handle it would pass for that one's first approval, still untaken.
    if (readRecord(USED + handle) !== null) throw new Error("This step could not be checked.");
    // Nothing waits from here until the step is noted as used, so of two asks at once one is refused.
    const read = readPlan(), plan = read?.handle === id ? read : null;
    refused = refusal(plan, approval, solana);
    if (!refused) {
      writeRecord(USED + id, step, PLAN_SECONDS);
      sessionStorage.setItem(PLAN, JSON.stringify({ ...plan, used: step }));
      if (step === -1) writeRecord(APPROVAL + id, null, 0);
      if (!desktop) leave(handle, { ...record, ...(stays && step + 1 < plan!.steps.length && { plan: id }) });
    }
  } catch (error: any) {
    refused = error.name === "Error" ? error.message : "This step could not be checked.";
  }
  if (refused) endPlan(id);
  answer({ handle, ...(refused ? { refused } : desktop && { link: await sealed(record!) }) });
}

window.addEventListener("message", async (event) => {
  if (event.origin !== app || event.source !== parent || parent === window || !event.data || !valid(event.data)) return;
  const approval = event.data;
  if (approval.review) return show(approval);
  const { handle } = approval;
  // For Softfork Desktop, whose browser cannot see that a frame of this host made this key.
  if (approval.tradingKey) return answer({ handle, link: await sealed(readRecord(TRADING_KEY_MADE + approval.tradingKey)) });
  // What the plan's open wallet window does next. The app asks it for a few seconds, then offers a button.
  if (approval.next !== undefined) {
    if (!approval.next) endPlan(approval.plan);
    else if (readPlan()?.handle === approval.plan) writeRecord(PLAN_NEXT + approval.plan, approval.next, 5);
    return answer({ handle });
  }
  // A trading key asks no wallet after this, so its orders are only ever slid for here.
  if (approval.signs !== undefined || !HANDLE.test(handle)) return;
  if (approval.plan !== undefined) return approveStep(approval);
  answer({ handle, refused: "Slide to approve this step on its own review." });
});

new ResizeObserver(() => answer({ height: root.offsetHeight, scrollable: true })).observe(root);
answer({ ready: true });
