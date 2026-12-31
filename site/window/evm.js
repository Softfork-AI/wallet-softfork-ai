// Ethereum, Base and BNB Chain transactions, which the wallet itself sends.
import { current } from "./current.js";
import { EVM_WALLET_ALLOWANCE_SHORT, evmWalletRefusal } from "./errors.js";
import { footer, setState, showSummary, title, TITLES, walletNote } from "./page.js";
import { postResult } from "./results.js";
import { requirePolymarketOpen } from "./venues.js";
import { isWalletConnect, WALLETCONNECT_CHAINS, walletConnectFor, walletConnectName, walletConnectSign } from "./walletconnect.js";
import { discoverWallets, requestWalletSigning, walletId } from "./wallets.js";
export async function evmAccounts(provider, chooseAccounts = false) {
    let method = "eth_requestAccounts";
    if (chooseAccounts) {
        // MetaMask can reuse the previous grant without opening its chooser on eth_requestAccounts.
        try {
            await provider.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
            method = "eth_accounts";
        }
        catch (error) {
            if (![4200, -32601, -32004].includes(error?.code))
                throw error;
        }
    }
    const accounts = await provider.request({ method });
    if (current.session?.scan) {
        const chainId = Number(await provider.request({ method: "eth_chainId" }));
        if (!WALLETCONNECT_CHAINS.evm.includes(`eip155:${chainId}`))
            return [];
    }
    return (Array.isArray(accounts) ? accounts : []).filter((address) => typeof address === "string");
}
// The extension that holds the account an order was prepared for.
export async function orderWallet() {
    const wallets = await discoverWallets();
    const item = wallets.find((candidate) => candidate.evm && walletId(candidate) === current.session.walletId);
    if (!item)
        throw new Error("The wallet that holds this account was not found in this browser.");
    title.textContent = `Confirm with ${item.name}`;
    const accounts = await evmAccounts(item.evm);
    const address = accounts.find((candidate) => candidate.toLowerCase() === String(current.session.expectedAddress).toLowerCase());
    if (!address)
        throw new Error(`${item.name} is not offering the account this order was prepared for. Select it in the wallet and try again.`);
    return { item, address };
}
// Networks a wallet may not know until it is asked to add them.
const ADDED_NETWORKS = {
    "0x89": { chainName: "Polygon", nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 },
        rpcUrls: ["https://polygon-bor-rpc.publicnode.com"], blockExplorerUrls: ["https://polygonscan.com"] },
    "0x2105": { chainName: "Base", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
        rpcUrls: ["https://base-rpc.publicnode.com"], blockExplorerUrls: ["https://basescan.org"] },
    "0x38": { chainName: "BNB Chain", nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
        rpcUrls: ["https://bsc-rpc.publicnode.com"], blockExplorerUrls: ["https://bscscan.com"] },
};
export function evmConfirmation({ chainId, data }) {
    const network = chainId === 1 ? "Ethereum" : ADDED_NETWORKS[`0x${chainId.toString(16)}`].chainName;
    const step = /^0x095ea7b3/i.test(data)
        ? data.endsWith("0".repeat(64)) ? "your allowance reset" : "your token approval"
        : "your transaction";
    return `Waiting for ${network} to confirm ${step}.`;
}
export async function switchNetwork(evm, chainId) {
    try {
        await evm.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    }
    catch (error) {
        if (error?.code !== 4902 || !ADDED_NETWORKS[chainId])
            throw error;
        await evm.request({ method: "wallet_addEthereumChain", params: [{ chainId, ...ADDED_NETWORKS[chainId] }] });
    }
}
export async function submitEvmTransaction(checked) {
    const transaction = current.session.transaction;
    const addressPattern = /^0x[0-9a-fA-F]{40}$/;
    const quantityPattern = /^0x[0-9a-fA-F]{1,64}$/;
    const positiveQuantity = (value) => typeof value === "string" && quantityPattern.test(value) && BigInt(value) > 0n;
    const legacyFees = transaction && Object.hasOwn(transaction, "gasPrice");
    const validFees = transaction && (legacyFees
        ? positiveQuantity(transaction.gasPrice) && !Object.hasOwn(transaction, "maxFeePerGas") && !Object.hasOwn(transaction, "maxPriorityFeePerGas")
        : positiveQuantity(transaction.maxFeePerGas) && positiveQuantity(transaction.maxPriorityFeePerGas)
            && BigInt(transaction.maxPriorityFeePerGas) <= BigInt(transaction.maxFeePerGas));
    if (!transaction || Object.keys(transaction).some((key) => !["from", "to", "data", "value", "chainId", "gasLimit", "gasPrice", "maxFeePerGas", "maxPriorityFeePerGas", "nonce"].includes(key))
        || !addressPattern.test(current.session.expectedAddress) || !addressPattern.test(transaction.to)
        || String(transaction.from).toLowerCase() !== current.session.expectedAddress.toLowerCase()
        || /^0x0{40}$/.test(transaction.to) || ![1, 56, 8453].includes(transaction.chainId)
        || typeof transaction.data !== "string" || !/^0x(?:[0-9a-fA-F]{2})*$/.test(transaction.data) || transaction.data.length > 131074
        || typeof transaction.value !== "string" || !quantityPattern.test(transaction.value)
        || !positiveQuantity(transaction.gasLimit) || !validFees
        || (Object.hasOwn(transaction, "nonce") && (typeof transaction.nonce !== "string"
            || !quantityPattern.test(transaction.nonce) || BigInt(transaction.nonce) >= 0xffffffffffffffffn))) {
        throw new Error("Softfork sent an invalid EVM transaction request.");
    }
    // Money for an account that may open nothing new would only sit there.
    if (current.session.fundsPolymarket)
        await requirePolymarketOpen();
    const approvedInput = checked && evmSigningTransaction(checked.data, checked.data.from);
    if (isWalletConnect(current.session.walletId)) {
        // The request names its chain, so the wallet cannot be on another one.
        const connection = await walletConnectFor([`eip155:${transaction.chainId}`], "eth_sendTransaction");
        await sendEvmTransaction(walletConnectName(connection.wcSession.peer?.metadata), connection.walletId, connection.address, (params) => walletConnectSign(connection, "evm", { method: "eth_sendTransaction", params }), approvedInput);
        return;
    }
    const wallets = await discoverWallets();
    const item = wallets.find((candidate) => candidate.evm && walletId(candidate) === current.session.walletId);
    if (!item)
        throw new Error("The EVM extension holding this account was not found in this browser.");
    const provider = item.evm;
    const chainHex = `0x${transaction.chainId.toString(16)}`;
    const accounts = await evmAccounts(provider);
    const address = accounts.find((candidate) => candidate.toLowerCase() === current.session.expectedAddress.toLowerCase());
    if (!address)
        throw new Error(`${item.name} is not offering the account this transaction was prepared for.`);
    if (String(await provider.request({ method: "eth_chainId" })).toLowerCase() !== chainHex) {
        await switchNetwork(provider, chainHex);
    }
    let changed = false;
    const onAccounts = () => { changed = true; };
    const onChain = () => { changed = true; };
    if (typeof provider.on === "function") {
        provider.on("accountsChanged", onAccounts);
        provider.on("chainChanged", onChain);
    }
    try {
        const reference = checked?.actionRef;
        if (reference?.approvalActionId || reference?.actionId) {
            await preflightEvmContinuation(provider, item.name, approvedInput);
        }
        const currentAccounts = await provider.request({ method: "eth_accounts" });
        const currentChain = String(await provider.request({ method: "eth_chainId" })).toLowerCase();
        if (changed || currentChain !== chainHex || !Array.isArray(currentAccounts) || !currentAccounts.some((candidate) => typeof candidate === "string" && candidate.toLowerCase() === address.toLowerCase())) {
            throw new Error("The wallet changed accounts or networks. Prepare the action again.");
        }
        await sendEvmTransaction(item.name, walletId(item), address, (params) => requestWalletSigning(provider, {
            chain: "evm", method: "request", args: [{ method: "eth_sendTransaction", params }],
        }), approvedInput);
    }
    finally {
        if (typeof provider.removeListener === "function") {
            provider.removeListener("accountsChanged", onAccounts);
            provider.removeListener("chainChanged", onChain);
        }
    }
}
async function preflightEvmContinuation(provider, walletName, transaction) {
    const { from, to, data, value } = transaction;
    setState("waiting", `Checking the transaction with ${walletName}…`);
    const simulate = () => provider.request({ method: "eth_call", params: [{ from, to, data, value }, "pending"] });
    let deadline;
    let retry;
    let stopped = false;
    const check = async () => {
        const waits = [1_000, 2_000, 4_000, 8_000];
        for (let attempt = 0;; attempt++) {
            try {
                return await simulate();
            }
            catch (error) {
                if (stopped || evmWalletRefusal(error) !== EVM_WALLET_ALLOWANCE_SHORT || waits[attempt] === undefined)
                    throw error;
                setState("waiting", `Waiting for ${walletName} to see the confirmed approval…`);
                await new Promise((resolve) => { retry = setTimeout(resolve, waits[attempt]); });
                if (stopped)
                    throw error;
            }
        }
    };
    try {
        const result = await Promise.race([
            check(),
            new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error("Wallet simulation timed out.")), 20_000); }),
        ]);
        if (typeof result !== "string" || !/^0x(?:[0-9a-f]{2})*$/i.test(result))
            throw new Error("Invalid wallet simulation result.");
    }
    catch (error) {
        const reason = evmWalletRefusal(error) || `${walletName} could not check this transaction on its network.`;
        throw new Error(`${reason} Nothing was sent. Refresh the review to try again.`);
    }
    finally {
        stopped = true;
        clearTimeout(deadline);
        clearTimeout(retry);
    }
}
function evmSigningTransaction(transaction, address) {
    const quantity = (value) => `0x${BigInt(value).toString(16)}`;
    const fees = Object.hasOwn(transaction, "gasPrice") ? { gasPrice: quantity(transaction.gasPrice) }
        : { maxFeePerGas: quantity(transaction.maxFeePerGas), maxPriorityFeePerGas: quantity(transaction.maxPriorityFeePerGas) };
    return { from: address, to: transaction.to, data: transaction.data,
        value: quantity(transaction.value), chainId: `0x${transaction.chainId.toString(16)}`, gas: quantity(transaction.gasLimit), ...fees,
        ...(Object.hasOwn(transaction, "nonce") ? { nonce: quantity(transaction.nonce) } : {}) };
}
// Both EVM paths end here: the reviewed fields, sent once, with the result saved before delivery.
async function sendEvmTransaction(walletName, signingWalletId, address, send, approvedInput) {
    const transaction = current.session.transaction;
    // A title read in the transaction itself (checkWalletCall) says it already.
    showSummary(title.textContent === TITLES[current.session.kind] ? current.session.summary : "");
    try {
        localStorage.setItem("softfork.walletResultCheck", "1");
        localStorage.removeItem("softfork.walletResultCheck");
    }
    catch (_) {
        throw new Error("This browser cannot save wallet results. Enable local site storage before submitting this transaction.");
    }
    walletNote.textContent = "Review the destination, amount, network fee and token allowance in your wallet. Confirming submits this transaction to the selected network.";
    setState("waiting", `Review the transaction in ${walletName}…`);
    footer.hidden = walletNote.hidden = false;
    let txHash;
    try {
        current.sendAttempted = true;
        txHash = await send([approvedInput ?? evmSigningTransaction(transaction, address)]);
    }
    finally {
        footer.hidden = walletNote.hidden = true;
    }
    if (typeof txHash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(txHash))
        throw new Error("The wallet did not return a valid transaction hash. Check wallet activity before retrying.");
    setState("waiting", "Sending the transaction hash to Softfork…");
    const message = await postResult({ ok: true, address: address.toLowerCase(), chainId: transaction.chainId, txHash: txHash.toLowerCase(), submissionAttempted: true, walletId: signingWalletId });
    setState("done", message || "Submitted. Return to Softfork; it checks the transaction on chain.");
}
