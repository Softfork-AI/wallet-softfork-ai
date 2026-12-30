// What Softfork's app and server hand these pages. The pages check it; these types only name it.

/** An Ethereum, Base or BNB Chain transaction, as far as the check reads it. */
export type EvmCall = { from: string; to: string; data: string; value: string; chainId: number };
export type EvmTransaction = EvmCall & { gasLimit: string; gasPrice?: string; maxFeePerGas?: string; maxPriorityFeePerGas?: string };

/** Phantom signs one of the two copies and other wallets the other. */
export type SolanaMessage = { message: string; messageBase64: string; expectedAddress: string; send?: boolean };

/** An EIP-712 message. */
export type TypedData = {
  domain: { name?: string; version?: string; chainId?: number; verifyingContract?: string };
  primaryType: string;
  types: Record<string, { name: string; type: string }[]>;
  message: Record<string, unknown>;
};

export type TypedRequest = {
  typedData: TypedData;
  expectedAddress: string;
  polymarketWithdrawal?: { chainId: number; token: string };
};

export type WalletAction =
  | { kind: "evm"; data: EvmTransaction }
  | { kind: "solana"; data: SolanaMessage }
  | { kind: "hyperliquid"; data: TypedRequest }
  | { kind: "bitcoin"; data: import("./bitcoin.ts").BitcoinRequest }
  | { kind: "alephium"; data: import("./alephium.ts").AlephiumRequest };
