import type { BitcoinRequest } from "../bitcoin.ts";
import type { EvmTransaction, TypedRequest, WalletAction } from "../types.d.ts";

/** What Softfork's server asks. Which of these it sends depends on the `kind`, and each is checked
 * before use: these types only name them. */
export type Session = BitcoinRequest & TypedRequest & {
  kind: string; resultToken: string; expiresAt?: number; walletId: string; summary: string;
  walletAction?: WalletAction; walletActionId?: string;
  transaction: EvmTransaction & { nonce?: string }; fundsPolymarket?: boolean;
  message: string; messageBase64: string; send?: boolean;
  txid: string;
  call: string; unsignedTxs: string[]; params: Record<"bytecode" | "attoAlphAmount" | "tokens" | "destinations" | "gasAmount" | "gasPrice", unknown>;
  text: string; title?: string; signers?: { chain: string; address: string }[]; requiredWallet?: { id: string; name: string };
  scan?: boolean; chains?: string[]; wallets?: string[]; known?: string[]; wallet?: string;
};
/** An approval given in Softfork Desktop, signed by its key. */
export type LinkedApproval = { terms: string; x: string; y: string; signature: number[] };
type Current = {
  session: Session; resultToken: string; route: string; approvalHandle?: string; linkedApproval?: LinkedApproval;
  reviewFrame?: HTMLIFrameElement; plan?: string; accountChanged: boolean; sendAttempted: boolean;
};

// The request this window works on and what has become of it, in one place for all its parts.
export const current: Current = {
  /** Nothing until the request is claimed (main.ts), as the two below. */
  session: undefined!,
  /** The token this request's one answer is sent with. */
  resultToken: undefined!,
  /** The account this request is for, from the link step: every call to Softfork names it. */
  route: undefined!,
  /** Names the approval the review left for this request (../records.ts). */
  approvalHandle: undefined,
  /** An approval given in Softfork Desktop, which has none of this browser's cookies: it came in the link. */
  linkedApproval: undefined,
  /** An assistant's request: the app's page of it in a frame, whose review leaves its approval as any does. */
  reviewFrame: undefined,
  /** The plan the approval taken here goes on with: this window then stays for its next step. */
  plan: undefined,
  /** The wallet switched accounts while the request was open. */
  accountChanged: false,
  /** Set as a wallet is asked to send by itself: before that, nothing can have gone out. */
  sendAttempted: false,
};

// A review or a sequence of signature prompts may outlast the original request.
export function checkSessionExpiry() {
  const { expiresAt } = current.session;
  if (expiresAt === undefined) return;
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    throw new Error("This wallet request expired. Start again in Softfork.");
  }
}

/** The requests that ask a wallet to sign, and the kind of wallet action each must carry. */
export const SIGNING_KINDS: Record<string, WalletAction["kind"]> = {
  submitEvmTransaction: "evm", sign: "solana", signBitcoin: "bitcoin",
  submitAlephium: "alephium", signTyped: "hyperliquid",
};
