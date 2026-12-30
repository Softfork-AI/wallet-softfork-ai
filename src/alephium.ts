// Decode the bytes the extension will sign. A groupless account can first move its own
// coins between groups. Every such transfer must fund a later transaction in this review.
import { addressFromPublicKey, binToHex, codec, groupFromHint, groupIndexOfTransaction, groupOfAddress, hexToBinUnsafe, utils } from "@alephium/web3";

// Legacy and groupless secp256k1 accounts use the same signature format.
export function verifyAlephiumSignature(txId: string, publicKey: string, signature: string) {
  return utils.verifySignature(txId, publicKey, signature);
}

export type AlephiumRequest = {
  expectedAddress: string; keyType: string; publicKey: string; call: string;
  params: Record<string, unknown>; unsignedTxs: string[];
};

function requireMatch(condition: unknown): asserts condition {
  if (!condition) throw new Error("This page could not verify the Alephium transaction. Nothing was signed.");
}

function matchesAddress(address: string, expected: string) {
  return address === expected || address.replace(/:[0-3]$/, "") === expected;
}

function decode(unsignedTx: string, networkId: number) {
  requireMatch(typeof unsignedTx === "string" && unsignedTx.length <= 2 * 131_072 && /^[0-9a-f]+$/.test(unsignedTx));
  const raw = codec.unsignedTxCodec.decode(hexToBinUnsafe(unsignedTx));
  // The SDK can decode a prefix. Reject trailing bytes and noncanonical encodings.
  requireMatch(raw.version === 0 && raw.networkId === networkId && binToHex(codec.unsignedTxCodec.encode(raw)) === unsignedTx);
  requireMatch(raw.inputs.length && raw.inputs.length <= 256 && raw.fixedOutputs.length <= 256);
  requireMatch(raw.gasAmount >= 20_000 && raw.gasAmount <= 5_000_000 && raw.gasPrice > 0n);
  const [fromGroup, toGroup] = groupIndexOfTransaction(raw);
  const tx = codec.UnsignedTxCodec.toApiUnsignedTx(raw);
  // Report literals in the script. A computed allowance (for example a bridge fee
  // read from a contract) cannot be read as a number without executing the script.
  const contracts = new Set<string>();
  const approvals: { id: string; amount?: bigint }[] = [];
  for (const method of raw.statefulScript.value?.methods ?? []) {
    for (const [i, instruction] of method.instrs.entries()) {
      const target = method.instrs[i - 1];
      if (instruction.name === "CallExternal") {
        requireMatch(target?.name === "BytesConst" && target.value.length === 32);
        contracts.add(binToHex(target.value));
      }
      if (instruction.name === "ApproveAlph" || instruction.name === "ApproveToken") {
        const token = method.instrs[i - 2];
        const id = instruction.name === "ApproveAlph" ? "00".repeat(32)
          : token?.name === "BytesConst" && token.value.length === 32 ? binToHex(token.value) : undefined;
        requireMatch(id && target);
        const amount = target.name === "U256Const" ? target.value
          : /^U256Const[0-5]$/.test(target.name) ? BigInt(target.name.slice(-1)) : undefined;
        approvals.push({ id, amount });
      }
    }
  }
  return { ...tx, unsignedTx, fromGroup, toGroup, contracts, approvals };
}

export async function readAlephium(data: AlephiumRequest, networkId = 0) {
  const { expectedAddress, keyType, publicKey, call, params, unsignedTxs } = data;
  requireMatch((keyType === "default" || keyType === "gl-secp256k1") && /^(02|03)[a-f0-9]{64}$/i.test(publicKey)
    && addressFromPublicKey(publicKey, keyType) === expectedAddress);
  requireMatch(Array.isArray(unsignedTxs) && unsignedTxs.length >= 1 && unsignedTxs.length <= (keyType === "default" ? 1 : 9));
  requireMatch(params && (call === "transfer" || call === "executeScript"));
  const transactions = unsignedTxs.map((unsignedTx) => decode(unsignedTx, networkId));
  const main = transactions.at(-1)!;
  requireMatch(main.gasAmount === params.gasAmount && main.gasPrice === params.gasPrice);
  const unlock = keyType === "default" ? "00" + publicKey.toLowerCase() : "05";
  const spent = new Set<string>();
  let fee = 0n;
  // Walk backwards so the inputs already seen are precisely the ones a funding leg can supply.
  for (const tx of transactions.slice().reverse()) {
    if (tx !== main) {
      requireMatch(tx.scriptOpt === undefined && tx.toGroup === main.fromGroup
        && tx.fixedOutputs.some(({ hint, key }) => spent.has(hint + ":" + key)));
    }
    for (const [i, input] of tx.inputs.entries()) {
      const { hint, key } = input.outputRef;
      const ref = hint + ":" + key;
      requireMatch(!spent.has(ref) && groupFromHint(hint) === tx.fromGroup);
      requireMatch(input.unlockScript === unlock || i > 0 && input.unlockScript === "03");
      spent.add(ref);
    }
    for (const out of tx.fixedOutputs) {
      requireMatch(!out.lockTime && !out.message && [tx.fromGroup, tx.toGroup].includes(groupOfAddress(out.address)));
      if (tx !== main || call === "executeScript") requireMatch(matchesAddress(out.address, expectedAddress));
    }
    fee += BigInt(tx.gasAmount) * BigInt(tx.gasPrice);
  }
  if (call === "executeScript") {
    requireMatch(main.fromGroup === 0 && main.toGroup === 0 && main.scriptOpt && main.scriptOpt === params.bytecode && main.contracts.size);
    const remaining = new Map([["00".repeat(32), BigInt(String(params.attoAlphAmount ?? "0"))]]);
    if (Array.isArray(params.tokens)) {
      for (const { id, amount } of params.tokens) remaining.set(id, (remaining.get(id) ?? 0n) + BigInt(amount));
    }
    for (const { id, amount } of main.approvals) {
      const available = remaining.get(id);
      requireMatch(available !== undefined && available >= (amount ?? 0n));
      if (amount !== undefined) remaining.set(id, available - amount);
    }
    return { transactions, fee, script: main.scriptOpt };
  }
  const payments = main.fixedOutputs.filter((out) => !matchesAddress(out.address, expectedAddress));
  requireMatch(main.scriptOpt === undefined && payments.length === 1 && Array.isArray(params.destinations) && params.destinations.length === 1);
  const [payment] = payments, [to] = params.destinations;
  requireMatch(matchesAddress(payment.address, to.address) && payment.attoAlphAmount === to.attoAlphAmount
    && Array.isArray(to.tokens) && payment.tokens.length === to.tokens.length
    && payment.tokens.every(({ id, amount }, i) => id === to.tokens[i].id && amount === to.tokens[i].amount));
  return { transactions, fee, payment };
}
