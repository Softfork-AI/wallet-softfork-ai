import { secp256k1 } from "@noble/curves/secp256k1";
import { p2sh, p2wpkh, RawTx, SigHash, Transaction } from "@scure/btc-signer";
import type { BitcoinRequest } from "../src/bitcoin.ts";
import { hex, toBase64 } from "../src/bytes.ts";

// The test accounts in window.ts are the two payment addresses for key 1.
export function bitcoinTransfer(nested = true) {
  const key = new Uint8Array(32);
  key[31] = 1;
  const publicKey = secp256k1.getPublicKey(key);
  const native = p2wpkh(publicKey);
  const source = nested ? p2sh(native) : native;
  const recipient = p2wpkh(secp256k1.getPublicKey(new Uint8Array(32).fill(2)));
  const coin = { amount: 100_000n, script: source.script };
  const funding = new Transaction();
  funding.addInput({ txid: "ab".repeat(32), index: 0, witnessUtxo: { amount: 201_000n, script: native.script } });
  funding.addOutput(coin);
  funding.addOutput(coin);
  funding.sign(key);
  funding.finalize();
  const tx = new Transaction();
  for (const index of [0, 1]) {
    tx.addInput({ txid: funding.id, index, sighashType: SigHash.ALL,
      witnessUtxo: coin, nonWitnessUtxo: RawTx.decode(funding.toBytes(true)), ...(nested && { redeemScript: native.script }) });
  }
  tx.addOutput({ amount: 150_000n, script: recipient.script });
  tx.addOutput({ amount: 49_500n, script: source.script });
  const data: BitcoinRequest = {
    expectedAddress: source.address, publicKey: hex(publicKey), keyType: nested ? "p2sh-p2wpkh" : "p2wpkh",
    recipient: recipient.address, amountSats: "150000", feeSats: "500", inputIndexes: [0, 1], psbt: toBase64(tx.toPSBT()),
  };
  tx.sign(key);
  const partial = toBase64(tx.toPSBT());
  tx.finalize();
  return { data, signedPsbt: nested ? partial : toBase64(tx.toPSBT()), txid: tx.id, signedHex: tx.hex };
}
