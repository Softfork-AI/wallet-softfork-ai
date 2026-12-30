import { Address, OutScript, p2sh, p2wpkh, RawTx, Script, SigHash } from "@scure/btc-signer";
import { RawPSBTV0 } from "@scure/btc-signer/psbt.js";
import { RawOldTx } from "@scure/btc-signer/script.js";
import { equalBytes, sha256x2 } from "@scure/btc-signer/utils.js";
import { fromBase64, fromHex, hex, toBase64 } from "./bytes.ts";

export type BitcoinRequest = {
  expectedAddress: string; publicKey: string; keyType: string; recipient: string;
  amountSats: string; feeSats: string; psbt: string; inputIndexes: number[];
};

function requireMatch(condition: unknown): asserts condition {
  if (!condition) throw new Error("This page could not verify the Bitcoin transaction. Nothing was signed.");
}

function transactionId(tx: ReturnType<typeof RawOldTx.decode>) {
  return hex(sha256x2(RawOldTx.encode(tx)).reverse());
}

function checkOutput({ amount, script }: { amount: bigint; script: Uint8Array }, address: string) {
  const target = Address().decode(address);
  requireMatch(target.type !== "p2a" && equalBytes(script, OutScript.encode(target)));
  // Bitcoin Core's default dust threshold for a standard payment output.
  const spendSize = target.type === "pkh" || target.type === "sh" ? 148 : 67;
  requireMatch(amount >= BigInt(3 * (9 + script.length + spendSize)));
}

export function readBitcoin({ expectedAddress, publicKey, keyType, recipient, amountSats, feeSats, psbt, inputIndexes }: BitcoinRequest) {
  const nested = keyType === "p2sh-p2wpkh";
  requireMatch((nested || keyType === "p2wpkh") && recipient !== expectedAddress);
  const source = Address().decode(expectedAddress);
  requireMatch(source.type === (nested ? "sh" : "wpkh") && Address().encode(source) === expectedAddress);
  const script = OutScript.encode(source);
  // MetaMask only discloses its public key when it signs a native SegWit payment.
  let redeemScript;
  if (nested || publicKey !== "") {
    requireMatch(typeof publicKey === "string" && /^(02|03)[0-9a-f]{64}$/i.test(publicKey));
    const native = p2wpkh(fromHex(publicKey));
    requireMatch((nested ? p2sh(native) : native).address === expectedAddress);
    if (nested) redeemScript = native.script;
  }

  requireMatch(typeof psbt === "string" && psbt.length <= 262_144);
  const { global, inputs } = RawPSBTV0.decode(fromBase64(psbt));
  const tx = global.unsignedTx;
  requireMatch(tx && tx.version === 2 && tx.lockTime === 0 && tx.outputs.length >= 1 && tx.outputs.length <= 2);
  requireMatch(inputs.length >= 1 && inputs.length <= 16 && Array.isArray(inputIndexes) && inputIndexes.length === inputs.length);
  const spent = new Set<string>();
  let total = 0n;
  // Re-encode just the fields we expect. This also excludes extra scripts, signatures,
  // conflicting funding data and any signing permission other than SIGHASH_ALL.
  const checked = inputs.map(({ nonWitnessUtxo }, i) => {
    const { txid, index, sequence, finalScriptSig } = tx.inputs[i];
    const outpoint = hex(txid) + ":" + index;
    requireMatch(finalScriptSig.length === 0 && inputIndexes[i] === i && sequence === 0xffffffff && !spent.has(outpoint));
    spent.add(outpoint);
    requireMatch(nonWitnessUtxo && transactionId(nonWitnessUtxo) === hex(txid));
    const coin = nonWitnessUtxo.outputs[index];
    requireMatch(coin && coin.amount > 0n && equalBytes(coin.script, script));
    total += coin.amount;
    return { witnessUtxo: coin, nonWitnessUtxo, redeemScript, sighashType: SigHash.ALL };
  });
  requireMatch(total <= 2_100_000_000_000_000n);
  const canonical = RawPSBTV0.encode({ global: { unsignedTx: tx }, inputs: checked, outputs: tx.outputs.map(() => ({})) });
  requireMatch(toBase64(canonical) === psbt);

  const [payment, remainder] = tx.outputs;
  checkOutput(payment, recipient);
  if (remainder) checkOutput(remainder, expectedAddress);
  const amount = payment.amount, change = remainder?.amount ?? 0n;
  const fee = total - amount - change;
  requireMatch(amount.toString() === amountSats && fee.toString() === feeSats);
  requireMatch(fee > 0n && fee <= 100_000n && amount + fee <= 5_000_000n);

  // The witness is excluded from a SegWit txid. Wrapped inputs also push the redeem script.
  if (redeemScript) for (const input of tx.inputs) input.finalScriptSig = Script.encode([redeemScript]);
  return { amount, change, fee, txid: transactionId(tx) };
}

// Xverse can return partial signatures. MetaMask can return finalized witnesses.
// Rust checks those signatures against the original coins before it releases the transaction.
export function checkSignedPsbt(psbt: string, signedPsbt: unknown): asserts signedPsbt is string {
  const invalid = new Error("The wallet did not sign the reviewed Bitcoin transaction. Nothing was sent.");
  if (typeof signedPsbt !== "string" || signedPsbt.length > 262_144) throw invalid;
  const bytes = fromBase64(signedPsbt);
  const reviewed = RawPSBTV0.decode(fromBase64(psbt));
  const { global, inputs } = RawPSBTV0.decode(bytes);
  if (toBase64(bytes) !== signedPsbt || !reviewed.global.unsignedTx || !global.unsignedTx
    || !equalBytes(RawOldTx.encode(reviewed.global.unsignedTx), RawOldTx.encode(global.unsignedTx))) throw invalid;
  for (const [i, { partialSig, finalScriptWitness, sighashType }] of inputs.entries()) {
    if (sighashType !== undefined && sighashType !== SigHash.ALL) throw invalid;
    const script = reviewed.inputs[i].redeemScript ?? reviewed.inputs[i].witnessUtxo?.script;
    const [key, signature] = partialSig?.[0] ?? [finalScriptWitness?.[1], finalScriptWitness?.[0]];
    if (!script || key?.length !== 33 || !equalBytes(p2wpkh(key).script, script) || signature?.at(-1) !== SigHash.ALL) throw invalid;
    if (partialSig && partialSig.length !== 1) throw invalid;
    if (finalScriptWitness && (finalScriptWitness.length !== 2 || !equalBytes(finalScriptWitness[0], signature)
      || !equalBytes(finalScriptWitness[1], key))) throw invalid;
  }
}

export function checkBitcoinRelease(body: unknown, txid: string) {
  if (typeof body === "string" && body.length <= 262_144 && /^[0-9a-f]+$/.test(body) && body.length % 2 === 0) {
    const tx = RawTx.decode(fromHex(body));
    if (transactionId(tx) === txid && tx.witnesses?.every((w) => w.length === 2 && w[0].at(-1) === SigHash.ALL)) return;
  }
  throw new Error("The signed Bitcoin transaction does not match the reviewed transfer. Nothing was sent.");
}
