// The records the wallet window and the frames of this host inside the app's page leave each other, as
// cookies of this host: WebKit keeps those frames' storage and BroadcastChannel apart from the
// window's, but not this host's cookies. __Host- keeps every other softfork.ai host from setting one,
// and Softfork's server never gets them: the Worker drops them from every request it passes on.

/** The number a slide gives its approval, and a plan. */
export const HANDLE = /^[0-9a-f]{32}$/;

/** What was approved, by its handle. The one who takes it removes it. */
export const APPROVAL = "softfork.walletApproval.";
/** The request a plan's open wallet window takes next, by the plan's handle. */
export const PLAN_NEXT = "softfork.planNext.";
/** That this browser made a trading key, by its address. */
export const TRADING_KEY_MADE = "softfork.tradingKeyMade.";

export function readRecord(name: string) {
  const prefix = `__Host-${name}=`;
  const cookie = document.cookie.split("; ").find((item) => item.startsWith(prefix));
  try { return JSON.parse(decodeURIComponent(cookie!.slice(prefix.length))); } catch { return null; }
}

export function writeRecord(name: string, value: unknown, seconds: number) {
  document.cookie = `__Host-${name}=${encodeURIComponent(JSON.stringify(value))}; Max-Age=${seconds}; Path=/; Secure; SameSite=Strict`;
}

export function takeRecord(name: string) {
  const value = readRecord(name);
  writeRecord(name, null, 0);
  return value;
}

/** JSON with every object's keys in order, so both sides of an approval digest the same text. */
export const canonical = (value: unknown) => JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item);

/** How Softfork Desktop signs an approval it hands over in a link. */
export const ECDSA = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };
