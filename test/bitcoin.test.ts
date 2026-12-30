import assert from "node:assert/strict";
import test from "node:test";
import { RawTx, SigHash } from "@scure/btc-signer";
import { RawPSBTV0 } from "@scure/btc-signer/psbt.js";
import { checkBitcoinRelease, checkSignedPsbt, readBitcoin } from "../src/bitcoin.ts";
import { fromBase64, fromHex, hex, toBase64 } from "../src/bytes.ts";
import { bitcoinTransfer } from "./bitcoin.ts";

const wrapped = bitcoinTransfer();
const native = bitcoinTransfer(false);

function edited(encoded: string, change: (psbt: ReturnType<typeof RawPSBTV0.decode>) => void) {
  const psbt = RawPSBTV0.decode(fromBase64(encoded));
  change(psbt);
  return toBase64(RawPSBTV0.encode(psbt));
}

test("a wrapped or native payment spends the reviewed coins, pays change and predicts the final transaction ID", () => {
  for (const { data, txid, signedPsbt, signedHex } of [wrapped, native]) {
    assert.deepEqual(readBitcoin(data), { amount: 150_000n, fee: 500n, change: 49_500n, txid });
    checkSignedPsbt(data.psbt, signedPsbt);
    checkBitcoinRelease(signedHex, txid);
  }
  assert.equal(readBitcoin({ ...native.data, publicKey: "" }).txid, native.txid, "MetaMask discloses the signing key later");
  const noChange = edited(native.data.psbt, ({ global, outputs }) => {
    global.unsignedTx!.outputs.pop();
    outputs.pop();
    global.unsignedTx!.outputs[0].amount = 199_500n;
  });
  const result = readBitcoin({ ...native.data, amountSats: "199500", psbt: noChange });
  assert.equal(result.fee, 500n);
  assert.equal(result.change, 0n);
});

test("the review binds the Bitcoin key, address, amount, fee and exact set of wallet inputs", () => {
  for (const change of [
    { expectedAddress: native.data.expectedAddress }, { publicKey: "" }, { publicKey: "03" + wrapped.data.publicKey.slice(2) },
    { keyType: "p2wpkh" }, { recipient: native.data.expectedAddress }, { amountSats: "150001" }, { feeSats: "499" },
    { inputIndexes: [1] }, { inputIndexes: [0, 0] }, { inputIndexes: [1, 0] }, { inputIndexes: [0, 1, 2] },
    { psbt: "invalid" }, { psbt: wrapped.signedPsbt }, { psbt: wrapped.data.psbt + "\n" },
  ]) assert.throws(() => readBitcoin({ ...wrapped.data, ...change }));
});

test("the PSBT must prove each previous output and authorize only this payment, its change and fee", () => {
  const { data } = wrapped;
  const reject = (change: Parameters<typeof edited>[1], terms = {}) =>
    assert.throws(() => readBitcoin({ ...data, ...terms, psbt: edited(data.psbt, change) }));
  reject(({ global }) => { global.unsignedTx!.version = 1; });
  reject(({ global }) => { global.unsignedTx!.lockTime = 50; });
  reject(({ global }) => { global.unsignedTx!.inputs[1].sequence--; });
  reject(({ global }) => { global.unsignedTx!.inputs[0].finalScriptSig = Uint8Array.of(1); });
  reject(({ global }) => { global.unsignedTx!.inputs[1].index = 0; });
  reject(({ global }) => { global.unsignedTx!.inputs[0].txid[0] ^= 1; });
  reject(({ inputs }) => { delete inputs[0].nonWitnessUtxo; });
  reject(({ inputs }) => { delete inputs[1].witnessUtxo; });
  reject(({ inputs }) => { inputs[0].nonWitnessUtxo!.outputs[0].amount++; });
  reject(({ inputs }) => { inputs[1].witnessUtxo!.amount++; }, { feeSats: "501" });
  reject(({ inputs }) => { inputs[1].witnessUtxo!.script[2] ^= 1; });
  reject(({ inputs }) => { delete inputs[0].redeemScript; });
  reject(({ inputs }) => { inputs[0].redeemScript![3] ^= 1; });
  reject(({ inputs }) => { delete inputs[0].sighashType; });
  reject(({ inputs }) => { inputs[1].sighashType = SigHash.ALL_ANYONECANPAY; });
  reject(({ global }) => { global.unsignedTx!.outputs[0].amount--; }, { feeSats: "501" });
  reject(({ global }) => { global.unsignedTx!.outputs[1].script = global.unsignedTx!.outputs[0].script; });
  reject(({ global, outputs }) => {
    global.unsignedTx!.outputs.push({ ...global.unsignedTx!.outputs[0], amount: 300n });
    outputs.push({});
  }, { feeSats: "200" });
  reject(({ global }) => { global.unsignedTx!.outputs[1].amount = 1n; }, { feeSats: "49999" });
  reject(({ global }) => { global.unsignedTx!.outputs[1].amount = 50_000n; }, { feeSats: "0" });
  reject(({ global }) => { global.unsignedTx!.outputs[0].amount = 50_000n; }, { amountSats: "50000", feeSats: "100500" });
});

test("a wallet must sign every input of this transaction and the release must match its ID", () => {
  for (const { data, txid, signedPsbt, signedHex } of [wrapped, native]) {
    const stripped = edited(signedPsbt, ({ inputs }) => {
      for (const input of inputs) {
        delete input.nonWitnessUtxo;
        delete input.witnessUtxo;
      }
    });
    checkSignedPsbt(data.psbt, stripped);
    assert.throws(() => checkSignedPsbt(data.psbt, data.psbt));
    assert.throws(() => checkSignedPsbt(data.psbt, signedPsbt + "\n"));
    assert.throws(() => checkSignedPsbt(data.psbt, edited(signedPsbt, ({ inputs }) => {
      delete inputs[1].partialSig;
      delete inputs[1].finalScriptWitness;
    })));
    assert.throws(() => checkSignedPsbt(data.psbt, edited(signedPsbt, ({ global }) => { global.unsignedTx!.outputs[1].amount--; })));
    for (const change of ["signer", "permission"]) {
      const altered = edited(signedPsbt, ({ inputs: [input] }) => {
        const [signature, publicKey] = input.finalScriptWitness ?? [input.partialSig![0][1], input.partialSig![0][0]];
        if (change === "signer") publicKey[0] ^= 1;
        else signature[signature.length - 1] = SigHash.NONE;
      });
      assert.throws(() => checkSignedPsbt(data.psbt, altered));
    }
    const wrong = RawTx.decode(fromHex(signedHex));
    wrong.outputs[0].amount--;
    assert.throws(() => checkBitcoinRelease(hex(RawTx.encode(wrong)), txid));
    assert.throws(() => checkBitcoinRelease(signedHex, "00".repeat(32)));
  }
});
