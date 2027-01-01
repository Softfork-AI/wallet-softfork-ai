// The messages a wallet signs instead of a transaction: Hyperliquid's here, Polymarket's in polymarket.ts.
import { fromHex, hex } from "../bytes.js";
import { ETHEREUM_APP } from "../ledger.js";
import { keccak_256 } from "../trading-key-crypto.js";
import { loadWalletCheck } from "../wallet-check.js";
import { messageReview } from "../wallet-review.js";
import { claimTradingKey } from "./approval.js";
import { current } from "./current.js";
import { orderWallet } from "./evm.js";
import { ledgerAccount } from "./ledger.js";
import { messagePlace, setState, showLines, showSummary, walletNote } from "./page.js";
import { signPolymarket, signPolymarketAccount } from "./polymarket.js";
import { postResult } from "./results.js";
import { postRelease } from "./venues.js";
import { isWalletConnect, walletConnectFor, walletConnectSign } from "./walletconnect.js";
import { requestWalletSigning, walletId } from "./wallets.js";
/** The EIP-712 hash of a flat type, as used by Hyperliquid and Safe. */
function typedHash({ types }, type, value) {
    const text = (words) => keccak_256(new TextEncoder().encode(words));
    const encoded = types[type].map(({ name, type: kind }) => {
        const field = value[name];
        if (kind === "string")
            return hex(text(field));
        if (kind === "bytes")
            return hex(keccak_256(fromHex(field.slice(2))));
        if (!/^(uint\d+|bool|address)$/.test(kind))
            throw new Error("This message cannot be signed on a Ledger.");
        return BigInt(field).toString(16).padStart(64, "0");
    });
    const words = hex(text(`${type}(${types[type].map(({ name, type: kind }) => `${kind} ${name}`).join(",")})`)) + encoded.join("");
    return hex(keccak_256(fromHex(words)));
}
// An EVM wallet signs EIP-712 typed data; it may show only a domain and a hash, so what the message
// says is told here, beside its prompt.
export async function signTyped() {
    // Nothing else is ever signed as a message: a token's own, such as a permit, would let someone spend it.
    const { lines } = await messageReview(await loadWalletCheck(), current.session);
    const data = current.session.typedData;
    let safeDigest;
    if (data.primaryType === "SafeTx") {
        // Polymarket's Safe relayer uses personal_sign over the EIP-712 digest. Compute both
        // hashes from the exact message just checked, never from hashes supplied by the app.
        const domain = typedHash(data, "EIP712Domain", data.domain), message = typedHash(data, "SafeTx", data.message);
        safeDigest = "0x" + hex(keccak_256(fromHex("1901" + domain + message)));
        lines.push(["Safe hash", safeDigest]);
    }
    await claimTradingKey(current.session.typedData);
    setState("waiting", "Waiting for your wallet…");
    showSummary(typeof current.session.summary === "string" ? current.session.summary : "");
    showLines(lines, messagePlace(current.session), current.session.polymarketWithdrawal);
    if (data.domain.name === "Polymarket CTF Exchange")
        return signPolymarket();
    if (data.domain.name === "DepositWallet" || safeDigest)
        return signPolymarketAccount(safeDigest);
    if (current.session.walletId === "ledger") {
        // The Ethereum app signs two EIP-712 hashes, made here from the message the user approved; the
        // domain's chain id stays as staged, since the device is on no chain.
        const { ledger, path } = await ledgerAccount(ETHEREUM_APP, "evm", "The Ledger shows two hashes rather than the fields, which needs Blind signing on in the Ethereum app's settings. This page made them from the message described above.");
        const signature = await requestWalletSigning(ledger, {
            chain: "hyperliquid", method: "ethereumSignHashes", args: [path, typedHash(current.session.typedData, "EIP712Domain", current.session.typedData.domain), typedHash(current.session.typedData, current.session.typedData.primaryType, current.session.typedData.message)],
        });
        await ledger.device.close().catch(() => { });
        await postRelease(await postResult({ ok: true, address: String(current.session.expectedAddress).toLowerCase(), signature, chainId: Number(current.session.typedData.domain.chainId), walletId: "ledger" }));
        return;
    }
    const { primaryType, message } = current.session.typedData;
    const tradingKeyNote = primaryType !== "HyperliquidTransaction:ApproveAgent" ? ""
        : message.agentAddress === "0x0000000000000000000000000000000000000000"
            ? "Your wallet may show ApproveAgent. A zero agent address revokes trading access."
            : "Check that the agent address in your wallet matches the trading key above.";
    if (isWalletConnect(current.session.walletId)) {
        // WalletConnect names the chain per request: Arbitrum One, as the extension path asks for.
        const connection = await walletConnectFor(["eip155:42161"], "eth_signTypedData_v4");
        const typedData = { ...current.session.typedData, domain: { ...current.session.typedData.domain, chainId: 42161 } };
        walletNote.textContent = tradingKeyNote || "What the wallet shows: Arbitrum One as the network; nothing is sent on it, this is a signature, not a transaction. Interacting with 0 is Hyperliquid's empty verifying contract. Only the message fields are authorised: read the primary type, the amount and the direction before confirming.";
        walletNote.hidden = false;
        const signature = await walletConnectSign(connection, "hyperliquid", {
            method: "eth_signTypedData_v4", params: [connection.address, JSON.stringify(typedData)],
        });
        if (typeof signature !== "string")
            throw new Error("The wallet returned an unsupported signature.");
        await postRelease(await postResult({ ok: true, address: connection.address.toLowerCase(), signature, chainId: 42161, walletId: connection.walletId }));
        return;
    }
    const { item, address } = await orderWallet();
    walletNote.textContent = tradingKeyNote || "What the wallet shows: the network is the one it is on; nothing is sent on it, this is a signature, not a transaction. "
        + "Interacting with 0 is Hyperliquid's empty verifying contract. Only the message fields are authorised: read the primary type, the amount and the direction before confirming.";
    walletNote.hidden = false;
    // Hyperliquid accepts the wallet's current chain for this signature.
    const chainId = parseInt(String(await item.evm.request({ method: "eth_chainId" })), 16);
    if (!Number.isInteger(chainId) || chainId <= 0)
        throw new Error(`${item.name} did not report its network.`);
    const typedData = { ...current.session.typedData, domain: { ...current.session.typedData.domain, chainId } };
    const signature = await requestWalletSigning(item.evm, {
        chain: "hyperliquid", method: "request",
        args: [{ method: "eth_signTypedData_v4", params: [address, JSON.stringify(typedData)] }],
    });
    if (typeof signature !== "string")
        throw new Error(`${item.name} returned an unsupported signature.`);
    await postRelease(await postResult({ ok: true, address: address.toLowerCase(), signature, chainId, walletId: walletId(item) }));
}
