// The Ledger that holds the account a request names.
import { connect as connectLedger, findPath, LEDGER_VENDOR_ID, withApp } from "../ledger.js";
import { current } from "./current.js";
import { connectOnClick, setState, walletNote } from "./page.js";
// The browser remembers a Ledger this page was allowed once; otherwise a click must ask for it.
async function ledgerPermitted() {
    if (!navigator.hid)
        throw new Error("This browser has no WebHID, which a Ledger needs. Open this link in Chrome, Edge or Brave.");
    if ((await navigator.hid.getDevices()).some((device) => device.vendorId === LEDGER_VENDOR_ID))
        return;
    await connectOnClick("Ledger", () => connectLedger(navigator.hid, true));
}
// Opens the chain's app on the Ledger and finds the path of the account the request names,
// then shows the note on what the device will display.
export async function ledgerAccount(app, chain, note) {
    await ledgerPermitted();
    const ledger = await withApp(navigator.hid, app, (text) => setState("waiting", text));
    setState("waiting", "Finding the account on the Ledger…");
    const path = await findPath(ledger, chain, current.session.expectedAddress);
    if (!path)
        throw new Error("This account is not among the first accounts of the Ledger's common derivation paths. Connect the Ledger that holds it.");
    walletNote.textContent = note;
    walletNote.hidden = false;
    setState("waiting", "Confirm on your Ledger…");
    return { ledger, path };
}
