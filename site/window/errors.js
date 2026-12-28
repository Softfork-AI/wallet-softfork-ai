// What a failure means for the person: whether anything was sent, in words they can act on.
import { current } from "./current.js";
// 4001 from an extension, 5000 from a WalletConnect wallet.
export const rejectedInWallet = (error) => error?.code === 4001 || error?.code === 5000;
export function errorMessage(error) {
    if (current.accountChanged)
        return "The wallet switched to a different account while this request was open. Prepare the action again.";
    if (current.session?.kind === "sendBitcoin" && current.sendAttempted) {
        return "The wallet did not confirm the Bitcoin send. Check its activity for a transaction ID before retrying.";
    }
    if (rejectedInWallet(error))
        return "The request was rejected in the wallet.";
    if (current.session?.kind === "submitEvmTransaction" && current.sendAttempted && error && (error.code === -32603 || error.message === "Unexpected error")) {
        const reason = evmWalletRefusal(error);
        return `${reason ? `${reason} ` : ""}The wallet could not confirm whether the transaction was submitted. Check wallet activity before retrying.`;
    }
    if (error && (error.code === -32603 || error.message === "Unexpected error")) {
        return "The wallet stopped the request before signing, usually because its account or network changed. Prepare the action again.";
    }
    if (error instanceof Error && error.message)
        return error.message.slice(0, 240);
    if (error && error.name === "NotAllowedError")
        return "The browser did not allow access to the device.";
    return "The wallet could not complete the request.";
}
export const EVM_WALLET_ALLOWANCE_SHORT = "The wallet’s network reports insufficient token allowance.";
export function evmWalletRefusal(error) {
    const messages = [error?.message, error?.data?.message, error?.data?.originalError?.message]
        .filter((message) => typeof message === "string").join(" ");
    if (/insufficient allowance|transfer amount exceeds allowance/i.test(messages)) {
        return EVM_WALLET_ALLOWANCE_SHORT;
    }
    if (/insufficient funds/i.test(messages))
        return "The wallet’s network reports insufficient funds for the transaction and its fee.";
    if (/execution reverted/i.test(messages))
        return "The contract refused the wallet’s transaction simulation.";
    return "";
}
