// Finds the person's accounts in the wallets they choose.
import { connect as connectLedger, ETHEREUM_APP, paths as ledgerPaths, SOLANA_APP, withApp } from "../ledger.js";
import { alephiumAccounts } from "./alephium.js";
import { bitcoinAccounts } from "./bitcoin.js";
import { current } from "./current.js";
import { evmAccounts } from "./evm.js";
import { addButton, chainsBox, chainsStep, picker, setState, setupButton, summary, title, walletGrid, walletNote } from "./page.js";
import { postResult } from "./results.js";
import { solanaAccounts } from "./solana.js";
import { connectWalletConnect, isWalletConnect, WALLETCONNECT_NAMESPACES, walletConnectAccounts, walletConnectClient, walletConnectId, walletConnectName } from "./walletconnect.js";
import { catalogue, CHAIN_NAMES, chainAdded, discoverWallets, needsSetup, uniqueSharedAccounts, validSharedAddress, WALLET_CONNECTOR_NAMES, walletAdded, walletChains, walletConnector, walletId } from "./wallets.js";
export async function discover() {
    const wallets = await discoverWallets();
    await postResult({ ok: true, wallets: catalogue(wallets) });
    const extensions = wallets.filter((wallet) => !wallet.ledger && !wallet.walletConnect);
    summary.textContent = extensions.map((item) => item.name).join(" · ");
    setState("done", extensions.length ? `Found ${extensions.length === 1 ? "one wallet extension" : `${extensions.length} wallet extensions`}. Return to Softfork.` : "No compatible wallet extensions found. Return to Softfork for other connection options.");
}
function accountTypePicker(selected, onChange) {
    const choices = { "gl-secp256k1": "Groupless", default: "Legacy" };
    const wrapper = document.createElement("div");
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "account-type-trigger";
    trigger.setAttribute("popovertarget", "alephium-account-types");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-controls", "alephium-account-types");
    trigger.setAttribute("aria-expanded", "false");
    const list = document.createElement("div");
    list.id = "alephium-account-types";
    list.className = "account-type-options";
    list.setAttribute("popover", "auto");
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Alephium account type");
    const options = () => [...list.children];
    function showChoice(value) {
        trigger.textContent = choices[value];
        trigger.setAttribute("aria-label", `Alephium account type, ${choices[value]}`);
        for (const option of options())
            option.setAttribute("aria-selected", String(option.dataset.keyType === value));
    }
    for (const [value, label] of Object.entries(choices)) {
        const option = document.createElement("button");
        option.type = "button";
        option.tabIndex = -1;
        option.className = "account-type-option";
        option.dataset.keyType = value;
        option.setAttribute("role", "option");
        const check = document.createElement("span");
        check.textContent = "✓";
        check.setAttribute("aria-hidden", "true");
        option.append(label, check);
        option.onclick = () => { showChoice(value); onChange(value); list.hidePopover(); trigger.focus(); };
        list.append(option);
    }
    trigger.onkeydown = (event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp")
            return;
        event.preventDefault();
        list.showPopover();
    };
    list.onkeydown = (event) => {
        const all = options();
        const index = all.indexOf(document.activeElement);
        if (event.key === "Escape" || event.key === "Tab") {
            if (event.key === "Escape")
                event.preventDefault();
            list.hidePopover();
            trigger.focus();
            return;
        }
        const next = event.key === "Home" ? all[0] : event.key === "End" ? all.at(-1)
            : event.key === "ArrowDown" ? all[Math.min(index + 1, all.length - 1)]
                : event.key === "ArrowUp" ? all[Math.max(index - 1, 0)] : null;
        if (next) {
            event.preventDefault();
            next.focus();
        }
    };
    list.ontoggle = (event) => {
        const open = event.newState === "open";
        trigger.setAttribute("aria-expanded", String(open));
        if (!open)
            return;
        const rect = trigger.getBoundingClientRect();
        list.style.maxHeight = "";
        const below = Math.max(0, innerHeight - rect.bottom - 14);
        const above = Math.max(0, rect.top - 14);
        const opensAbove = list.offsetHeight > below && above > below;
        list.style.maxHeight = `${opensAbove ? above : below}px`;
        list.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - list.offsetWidth - 8))}px`;
        list.style.top = `${opensAbove ? rect.top - list.offsetHeight - 6 : rect.bottom + 6}px`;
        list.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
    };
    showChoice(selected);
    wrapper.append(trigger, list);
    return wrapper;
}
export function pick(wallets, known) {
    return new Promise((resolve) => {
        let selected = null;
        let alephiumKeyType = "gl-secp256k1";
        const showChains = (item) => {
            chainsBox.replaceChildren();
            const offered = walletChains(item);
            const enabled = walletAdded(item) ? offered.filter(chainAdded) : [];
            const skipped = offered.filter((chain) => !chainAdded(chain)).map((chain) => CHAIN_NAMES[chain]).join(" and ");
            walletNote.textContent = !walletAdded(item) ? `Enable ${WALLET_CONNECTOR_NAMES[walletConnector(item)]} to use ${item.name}.`
                : skipped ? `Enable ${skipped} in Softfork to add those accounts.` : "";
            if (current.session.scan && enabled.includes("evm") && walletId(item) === "metamask") {
                walletNote.textContent += " Choose which Ethereum, Base and BNB Chain accounts to share in MetaMask.";
            }
            if (current.session.scan && enabled.includes("bitcoin")) {
                walletNote.textContent += " Bitcoin covers only the payment addresses your wallet shares.";
            }
            walletNote.hidden = !walletNote.textContent;
            for (const chain of enabled) {
                const label = document.createElement("label");
                const box = document.createElement("input");
                box.type = "checkbox";
                box.value = chain;
                box.checked = true;
                const name = chain === "evm" ? (current.session.scan ? "Ethereum, Base + BNB Chain" : "EVM") : CHAIN_NAMES[chain];
                const mainnet = !current.session.scan && (chain === "alephium" || chain === "bitcoin");
                label.append(box, document.createTextNode(mainnet ? `${name} · mainnet` : name));
                chainsBox.append(label);
                if (chain === "alephium") {
                    chainsBox.append(accountTypePicker(alephiumKeyType, (value) => { alephiumKeyType = value; }));
                }
            }
            chainsStep.hidden = chainsBox.hidden = addButton.hidden = !enabled.length;
            setupButton.hidden = Boolean(enabled.length);
        };
        walletGrid.replaceChildren();
        for (const item of wallets) {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.setAttribute("aria-pressed", "false");
            const icon = item.walletConnect ? "/walletconnect.svg" : item.icon;
            if (typeof icon === "string" && (icon.startsWith("data:image/") || icon.startsWith("/"))) {
                const image = document.createElement("img");
                image.src = icon;
                image.alt = "";
                tile.append(image);
            }
            const name = document.createElement("span");
            name.textContent = item.name;
            const chains = document.createElement("small");
            chains.textContent = walletChains(item).map((chain) => chain === "evm" ? "EVM" : CHAIN_NAMES[chain]).join(" · ");
            tile.append(name, chains);
            const setup = needsSetup(item);
            const added = known.includes(walletId(item));
            const method = item.walletConnect ? "Scan a QR code" : item.ledger ? "Connect by USB" : "";
            if (setup || added || method) {
                const label = document.createElement("small");
                label.className = added && !setup ? "added" : "";
                label.textContent = [method, setup ? "Setup needed" : added ? "Added" : ""].filter(Boolean).join(" · ");
                tile.append(label);
            }
            tile.addEventListener("click", () => {
                for (const other of walletGrid.children)
                    other.setAttribute("aria-pressed", "false");
                tile.setAttribute("aria-pressed", "true");
                selected = item;
                showChains(item);
            });
            walletGrid.append(tile);
        }
        const preset = wallets.findIndex((item) => walletId(item) === current.session.wallet || (item.walletConnect && isWalletConnect(current.session.wallet)));
        if (preset >= 0 || wallets.length === 1)
            walletGrid.children[Math.max(preset, 0)].click();
        addButton.onclick = () => {
            const chosen = [...chainsBox.querySelectorAll("input:checked")].map((box) => box.value);
            if (selected && !needsSetup(selected) && chosen.length)
                resolve({ item: selected, chains: chosen, alephiumKeyType });
        };
        setupButton.onclick = () => {
            if (selected && needsSetup(selected))
                resolve({ item: selected, setup: true });
        };
    });
}
export async function addAccounts() {
    setState("picking", "");
    if (current.session.scan) {
        title.textContent = addButton.textContent = "Scan accounts";
        chainsStep.textContent = "Scan mainnet accounts on";
        summary.textContent = "Only accounts your wallet shares will appear. Review them in Softfork before saving.";
    }
    const found = await discoverWallets();
    if (!found.length) {
        throw new Error("No wallet was found in this browser profile. Install a supported wallet or set a browser profile with your wallet as your default, then start the request again in Softfork.");
    }
    picker.hidden = false;
    const { item, chains, alephiumKeyType, setup } = await pick(found, Array.isArray(current.session.known) ? current.session.known.map(String) : []);
    picker.hidden = true;
    if (setup) {
        await postResult({ ok: true, setupWallet: walletId(item), wallets: catalogue([item, ...found.filter((wallet) => wallet !== item)]) });
        setState("done", `Continue setting up ${item.name} in Softfork.`);
        return;
    }
    // Settings still learns of every wallet the page saw.
    if (item.ledger) {
        await addLedgerAccounts(chains, found);
        return;
    }
    if (item.walletConnect) {
        await addWalletConnectAccounts(chains, found);
        return;
    }
    setState("waiting", `Approve in ${item.name}…`);
    const { accounts, failedChains } = await readChains(chains, async (chain) => {
        if (chain === "alephium")
            return alephiumAccounts(item.alephium, alephiumKeyType);
        if (chain === "bitcoin")
            return bitcoinAccounts(item.bitcoin, current.session.scan);
        const addresses = chain === "solana" ? await solanaAccounts(item.solana)
            : await evmAccounts(item.evm, current.session.scan && walletId(item) === "metamask");
        return addresses.filter((address) => !current.session.scan || validSharedAddress(chain, address)).map((address) => ({ address }));
    });
    if (!accounts.length)
        throw new Error(`${item.name} did not return an account.`);
    // The catalogue carries the icon once, even when a scan returns dozens of accounts.
    const icon = !current.session.scan && typeof item.icon === "string" && item.icon.startsWith("data:image/") ? item.icon : undefined;
    const wallet = { id: walletId(item), name: item.name, icon };
    await finishAdd(accounts.map((account) => ({ ...account, wallet })), found, failedChains);
}
// Wallet prompts run in sequence. A failed network must not discard a successful scan on another.
async function readChains(chains, read) {
    const accounts = [], failedChains = [];
    for (const chain of chains) {
        try {
            const shared = await read(chain);
            if (!shared.length)
                failedChains.push(chain);
            for (const account of shared)
                accounts.push({ chain, ...account });
        }
        catch (error) {
            if (!current.session.scan || chains.length === 1)
                throw error;
            failedChains.push(chain);
        }
    }
    if (current.session.scan && !accounts.length) {
        throw new Error(`No accounts shared on ${chains.map((chain) => CHAIN_NAMES[chain]).join(", ")}. Switch to a supported mainnet in your wallet, then rescan. Check which accounts you’ve shared.`);
    }
    return { accounts: current.session.scan ? uniqueSharedAccounts(accounts) : accounts, failedChains };
}
async function finishAdd(added, wallets, failedChains = []) {
    await postResult({ ok: true, accounts: added, wallets: catalogue(wallets), ...(current.session.scan ? { failedChains } : {}) });
    if (current.session.scan) {
        summary.textContent = `${added.length} ${added.length === 1 ? "account" : "accounts"} shared by ${added[0].wallet.name}.`;
        setState("done", "Return to Softfork to review which accounts to add.");
        return;
    }
    summary.textContent = added.map((account) => `${({ solana: "Solana", evm: "EVM", alephium: "Alephium", bitcoin: "Bitcoin" })[account.chain]} · ${account.address.slice(0, 5)}…${account.address.slice(-4)}`).join(" · ");
    setState("done", "Addresses found. Return to Softfork to confirm them.");
}
// Ledger: the browser asks which device (it needs the click that got here), the user opens
// each chain's app on it, and the first accounts of the common derivation paths are offered.
async function addLedgerAccounts(chains, wallets) {
    setState("waiting", "Choose your Ledger in the browser's prompt…");
    if (!(await connectLedger(navigator.hid, true)))
        throw new Error("No Ledger was chosen in the browser's prompt.");
    const { accounts: found, failedChains } = await readChains(chains, async (chain) => {
        const ledger = await withApp(navigator.hid, chain === "solana" ? SOLANA_APP : ETHEREUM_APP, (text) => setState("waiting", text));
        setState("waiting", `Reading ${chain === "solana" ? "Solana" : "Ethereum"} accounts from the Ledger…`);
        const addresses = [];
        try {
            for (let index = 0; index < 2; index += 1) {
                for (const path of ledgerPaths(chain, index)) {
                    addresses.push({ path, address: chain === "solana" ? await ledger.solanaAddress(path) : await ledger.ethereumAddress(path) });
                }
            }
            return addresses;
        }
        finally {
            await ledger.device.close().catch(() => { });
        }
    });
    setState("picking", "");
    picker.hidden = false;
    walletGrid.replaceChildren();
    chainsStep.textContent = "Accounts on the Ledger: Ledger Live's path first, then the other common one";
    chainsBox.replaceChildren();
    chainsBox.classList.add("accounts");
    for (const [index, account] of found.entries()) {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.value = String(index);
        box.checked = account.path === ledgerPaths(account.chain, 0)[0];
        const path = document.createElement("small");
        path.textContent = ` ${account.chain === "solana" ? "Solana" : "EVM"} · ${account.path}`;
        label.append(box, document.createTextNode(`${account.address.slice(0, 6)}…${account.address.slice(-4)}`), path);
        chainsBox.append(label);
    }
    addButton.textContent = current.session.scan ? "Share selected" : "Add selected";
    const chosen = await new Promise((resolve) => {
        addButton.onclick = () => {
            const picked = [...chainsBox.querySelectorAll("input:checked")].map((box) => found[Number(box.value)]);
            if (picked.length)
                resolve(picked);
        };
    });
    picker.hidden = true;
    const added = chosen.map((account) => ({ chain: account.chain, address: account.address, wallet: { id: "ledger", name: "Ledger" } }));
    await finishAdd(added, wallets, failedChains);
}
async function addWalletConnectAccounts(chains, wallets) {
    const client = await walletConnectClient();
    const namespaces = { ...WALLETCONNECT_NAMESPACES };
    if (current.session.scan && !chains.includes("solana"))
        delete namespaces.solana;
    if (current.session.scan && !chains.includes("evm"))
        delete namespaces.eip155;
    const wcSession = await connectWalletConnect(client, "Scan this code with your wallet app, then approve the connection there.", namespaces);
    const metadata = wcSession.peer?.metadata;
    const added = walletConnectAccounts(wcSession, chains, { id: await walletConnectId(metadata), name: walletConnectName(metadata) });
    if (!added.length)
        throw new Error(current.session.scan ? "Switch to a supported mainnet in your wallet, then rescan."
            : `${walletConnectName(metadata)} did not share an account on the chosen chains.`);
    await finishAdd(added, wallets, chains.filter((chain) => !added.some((account) => account.chain === chain)));
}
