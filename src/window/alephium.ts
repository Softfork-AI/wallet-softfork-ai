// Alephium transactions, which its wallet builds, signs and sends from the request.
import { current } from "./current.ts";
import { connectOnClick, setState, showSummary, walletNote } from "./page.ts";
import { postResult } from "./results.ts";
import { type Extension, requestWalletSigning, settleOrNull, waitForAlephiumWallet } from "./wallets.ts";

const ALEPHIUM_OPTIONS = { networkId: "mainnet" };

type AlephiumAccount = { address: string; publicKey: string; keyType: string; group?: number };

function checkedAlephiumAccount(wallet: Extension, account: AlephiumAccount, keyType?: string) {
  if (wallet.connectedNetworkId !== "mainnet") throw new Error("Alephium must be connected to mainnet.");
  if (!account || !["default", "gl-secp256k1"].includes(account.keyType)
    || (keyType !== undefined && account.keyType !== keyType)
    || (account.keyType === "default" && (!Number.isInteger(account.group) || account.group! < 0 || account.group! > 3))
    || typeof account.address !== "string" || !/^(02|03)[0-9a-fA-F]{64}$/.test(account.publicKey || "")) {
    throw new Error("Choose a legacy or groupless secp256k1 account in Alephium.");
  }
  return account;
}

export async function alephiumAccounts(wallet: Extension, keyType = "gl-secp256k1") {
  walletNote.textContent = "Choose an Alephium mainnet account. Groupless accounts can use group 0 dapps; legacy accounts must be in the dapp's group.";
  walletNote.hidden = false;
  const account = checkedAlephiumAccount(wallet, await wallet.enable({ ...ALEPHIUM_OPTIONS, keyType, onDisconnected: () => {} }), keyType);
  return [{ address: account.address, publicKey: account.publicKey, keyType: account.keyType, networkId: "mainnet" }];
}

// The Alephium wallet builds, signs and sends Rust's request itself; this page passes on only
// what it returns, which Rust checks.
export async function submitAlephium() {
  const wallet = await waitForAlephiumWallet();
  if (!wallet || current.session.walletId !== wallet.id) throw new Error("Alephium was not found in this browser profile.");
  const params = current.session.params;
  if (!["default", "gl-secp256k1"].includes(current.session.keyType) || !["executeScript", "transfer"].includes(current.session.call)
    || !params || typeof params !== "object") {
    throw new Error("The Alephium request is invalid.");
  }
  showSummary(typeof current.session.summary === "string" ? current.session.summary : "");
  let disconnected = false;
  const options = { ...ALEPHIUM_OPTIONS, keyType: current.session.keyType, onDisconnected: () => { disconnected = true; } };
  const connected = typeof wallet.enableIfConnected === "function" ? await settleOrNull(wallet.enableIfConnected(options), 1500) : null;
  const account = checkedAlephiumAccount(wallet, connected || await connectOnClick(wallet.name, () => wallet.enable(options)), current.session.keyType);
  const matchesPreparedAccount = (selected: AlephiumAccount) => !disconnected && selected.address === current.session.expectedAddress
    && selected.publicKey.toLowerCase() === String(current.session.publicKey).toLowerCase() && selected.keyType === current.session.keyType;
  if (!matchesPreparedAccount(account)) throw new Error("Alephium is using a different account. Select the account this action was prepared for and try again.");
  setState("waiting", "Review the transaction in Alephium…");
  const signer = { signerAddress: account.address, signerKeyType: account.keyType };
  const gas = { gasAmount: params.gasAmount, gasPrice: params.gasPrice };
  current.sendAttempted = true;
  const sent = await requestWalletSigning(wallet, current.session.call === "executeScript"
    ? { chain: "alephium", method: "signAndSubmitExecuteScriptTx",
        args: [{ ...signer, bytecode: params.bytecode, attoAlphAmount: params.attoAlphAmount, tokens: params.tokens, group: 0, ...gas }] }
    : { chain: "alephium", method: "signAndSubmitTransferTx", args: [{ ...signer, destinations: params.destinations, ...gas }] });
  let changed = false;
  try { changed = !matchesPreparedAccount(checkedAlephiumAccount(wallet, await wallet.getSelectedAccount(), current.session.keyType)); } catch (_) { changed = true; }
  // A script's result names its group once; a transfer its two.
  const leg = (tx: any) => ({ unsignedTx: tx?.unsignedTx, txId: tx?.txId, signature: tx?.signature,
    fromGroup: tx?.fromGroup ?? tx?.groupIndex, toGroup: tx?.toGroup ?? tx?.groupIndex });
  const message = await postResult({ ok: true, address: account.address, publicKey: account.publicKey, keyType: account.keyType,
    networkId: "mainnet", ...leg(sent), fundingTxs: Array.isArray(sent?.fundingTxs) ? sent.fundingTxs.map(leg) : [],
    submissionAttempted: true, walletId: wallet.id });
  setState("done", message || (changed ? "Sent by Alephium, which changed accounts meanwhile. Return to Softfork; it checks what your wallet sent."
    : "Sent by Alephium. Return to Softfork; it checks what your wallet sent."));
}
