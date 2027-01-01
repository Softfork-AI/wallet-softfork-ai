import assert from "node:assert/strict";
import test from "node:test";
import { runInContext } from "node:vm";
import { addressFromPublicKey, binToHex, codec, hexToBinUnsafe, type node, publicKeyFromPrivateKey, sign } from "@alephium/web3";
import { readReview } from "../src/wallet-review.ts";
import { ALEPHIUM_CONTRACTS } from "../src/wallet-tokens.ts";
import { readAlephium, verifyAlephiumSignature } from "../src/alephium.ts";
import { account, approveTestRequest, grouplessAccount, walletWindow } from "./window.ts";

// Synthetic mainnet-format transactions with dummy input references. The SDK derives each
// output's real key and hint from the bytes, so subsequent funding links are meaningful.
const encode = (tx: node.UnsignedTx) => binToHex(codec.unsignedTxCodec.encodeApiUnsignedTx(tx));
const decoded = (unsigned: string) => codec.unsignedTxCodec.decodeApiUnsignedTx(hexToBinUnsafe(unsigned));
const gas = { gasAmount: 20_000, gasPrice: "100000000000" };
const base = { txId: "", version: 0, networkId: 0, ...gas };
const output = { hint: 0, key: "", address: grouplessAccount.address + ":0", attoAlphAmount: "1000000000000000000", tokens: [], lockTime: 0, message: "" };
const token = { id: "ab".repeat(32), amount: "17" };
const payment = { address: grouplessAccount.address + ":2", attoAlphAmount: "25000000000000000", tokens: [token] };
const transfer = { ...base, inputs: [{ outputRef: { hint: 257, key: "01".repeat(32) }, unlockScript: "00" + account.publicKey }],
  fixedOutputs: [{ ...output, ...payment }] };
const request = { expectedAddress: account.address, publicKey: account.publicKey, keyType: account.keyType, call: "transfer",
  params: { destinations: [payment], ...gas }, unsignedTxs: [encode(transfer)] };

test("an Alephium transfer reveals the exact group-qualified destination, token quantities, ALPH and fee", async () => {
  const { payment: paid, transactions: [tx], fee } = await readAlephium(request);
  assert.ok(paid);
  assert.deepEqual({ address: paid.address, attoAlphAmount: paid.attoAlphAmount, tokens: paid.tokens }, payment);
  assert.deepEqual([tx.fromGroup, tx.toGroup, fee], [0, 2, 2_000_000_000_000_000n]);
  assert.equal(tx.txId, "1155bb8d8820aecfd60498b34c34b44ab717ec37613ade2b70ba58395412809e");
});

test("the independent review shows only the amounts and fees read from the transaction", async () => {
  const check = {} as WebAssembly.Instance;
  const sent = await readReview(check, { walletAction: { kind: "alephium", data: request } });
  assert.deepEqual(sent?.lines, [
    ["You send", "17 atomic units", token.id], ["Included ALPH", "0.025 ALPH"],
    ["Paid to", "This address", payment.address], ["Network", "Alephium"], ["Network fee", "0.002 ALPH"],
  ]);
  const reviewed = await readReview(check, { walletAction: { kind: "alephium", data: execute } });
  assert.equal(reviewed?.whole, false);
  assert.deepEqual(reviewed?.lines.find(([label]) => label === "Contract"), ["Contract", "Referenced by the script", contract]);
  assert.ok(reviewed?.lines.some(([label, value]) => label === "Wallet approvals" && value.startsWith("2 in order")));
  assert.deepEqual(reviewed?.lines.at(-1), ["Network fee", "0.004 ALPH"]);

  const powfi = Object.keys(ALEPHIUM_CONTRACTS).find((id) => ALEPHIUM_CONTRACTS[id] === "PowFi")!;
  const known = bytecode.replace(contract, powfi);
  const named = await readReview(check, { walletAction: { kind: "alephium", data: { ...execute, params: { ...execute.params, bytecode: known },
    unsignedTxs: [encode(funding), encode({ ...script, scriptOpt: known })] } } });
  assert.deepEqual(named?.lines.find(([label]) => label === "Contract"), ["Contract", "PowFi\nReferenced by the script", powfi]);
});

test("the bytes must pay the approved address, group and amounts without extra recipients or locked outputs", async () => {
  const [paid] = transfer.fixedOutputs;
  for (const change of [{ address: grouplessAccount.address + ":1" }, { address: account.address }, { attoAlphAmount: "1" },
    { tokens: [] }, { tokens: [{ ...token, amount: "18" }] }, { tokens: [{ ...token, id: "cd".repeat(32) }] },
    { lockTime: 1000 }, { message: "01" }]) {
    await assert.rejects(readAlephium({ ...request, unsignedTxs: [encode({ ...transfer, fixedOutputs: [{ ...paid, ...change }] })] }));
  }
  await assert.rejects(readAlephium({ ...request, unsignedTxs: [encode({ ...transfer, fixedOutputs: [paid, paid] })] }));
});

test("wrong network, signer, gas, duplicate inputs and altered encodings stop the review", async () => {
  const [bytes] = request.unsignedTxs;
  for (const unsignedTxs of [[], [bytes, bytes], [bytes + "00"], [bytes.slice(0, -1)], ["zz"]]) {
    await assert.rejects(readAlephium({ ...request, unsignedTxs }));
  }
  await assert.rejects(readAlephium({ ...request, expectedAddress: grouplessAccount.address }));
  const [input] = transfer.inputs;
  for (const change of [{ version: 1 }, { networkId: 1 }, { gasAmount: 20_001 }, { gasPrice: "100000000001" },
    { inputs: [{ ...input, unlockScript: "05" }] }, { inputs: [input, { ...input, unlockScript: "03" }] }]) {
    await assert.rejects(readAlephium({ ...request, unsignedTxs: [encode({ ...transfer, ...change })] }));
  }
});

// Group 2 funds group 0. The script calls method zero on a synthetic contract there.
const funding = { ...base, inputs: [{ outputRef: { hint: 769, key: "02".repeat(32) }, unlockScript: "05" }], fixedOutputs: [output] };
const contract = "cd".repeat(31) + "00";
const bytecode = "010100000000050c0c144020" + contract + "010002";
function spend(tx: node.UnsignedTx) {
  const [outputRef] = decoded(encode(tx)).fixedOutputs;
  return { outputRef, unlockScript: "05" };
}
const script = { ...base, scriptOpt: bytecode, inputs: [spend(funding)], fixedOutputs: [{ ...output, attoAlphAmount: "998000000000000000" }] };
const execute = { expectedAddress: grouplessAccount.address, publicKey: grouplessAccount.publicKey, keyType: grouplessAccount.keyType,
  call: "executeScript", params: { bytecode, ...gas }, unsignedTxs: [encode(funding), encode(script)] };

test("the groupless script consumes its own funding output and includes both fees", async () => {
  const result = await readAlephium(execute);
  assert.equal(result.script, bytecode);
  assert.deepEqual([...result.transactions[1].contracts], [contract]);
  assert.deepEqual(result.transactions.map((tx) => [tx.fromGroup, tx.toGroup]), [[2, 0], [0, 0]]);
  assert.equal(result.fee, 4_000_000_000_000_000n);
  await assert.rejects(readAlephium({ ...execute, params: { ...execute.params, bytecode: "0101000000000102" } }));
  await assert.rejects(readAlephium({ ...execute, unsignedTxs: [encode(funding), encode({ ...script, scriptOpt: "0101000000000102" })] }));
  await assert.rejects(readAlephium({ ...execute, unsignedTxs: [encode(funding), encode({ ...script, fixedOutputs: [{ ...output, address: account.address }] })] }));
});

test("a literal script approval is read from the instructions and cannot exceed the request", async () => {
  const approval = "01010300000008b40da20c0c144020" + contract + "010002";
  const params = { ...gas, bytecode: approval, attoAlphAmount: "1" };
  const data = { ...execute, params, unsignedTxs: [encode(funding), encode({ ...script, scriptOpt: approval })] };
  const result = await readAlephium(data);
  assert.deepEqual(result.transactions[1].approvals, [{ id: "00".repeat(32), amount: 1n }]);
  await assert.rejects(readAlephium({ ...data, params: { ...params, attoAlphAmount: "0" } }));
});

test("funding cannot pay someone else, appear out of order, duplicate a spend or go unused", async () => {
  const diverted = { ...funding, fixedOutputs: [{ ...output, address: account.address }] };
  const next = { ...funding, inputs: [spend(funding)], fixedOutputs: script.fixedOutputs };
  const final = encode({ ...script, inputs: [spend(next)], fixedOutputs: [{ ...output, attoAlphAmount: "996000000000000000" }] });
  await readAlephium({ ...execute, unsignedTxs: [encode(funding), encode(next), final] });
  for (const unsignedTxs of [
    [encode(diverted), encode({ ...script, inputs: [spend(diverted)] })],
    [encode(next), encode(funding), final],
    [encode(funding), ...execute.unsignedTxs],
    [encode(funding), final],
  ]) await assert.rejects(readAlephium({ ...execute, unsignedTxs }));
});

test("the signing window verifies every signature before sending the groupless sequence to the node", async () => {
  const key = "01".repeat(32), keyType = "gl-secp256k1", publicKey = publicKeyFromPrivateKey(key, keyType);
  const owner = { keyType, publicKey, address: addressFromPublicKey(publicKey, keyType) };
  const address = owner.address + ":0";
  const first = { ...funding, fixedOutputs: [{ ...output, address }] };
  const main = { ...script, inputs: [spend(first)], fixedOutputs: [{ ...script.fixedOutputs[0], address }] };
  const unsignedTxs = [encode(first), encode(main)];

  for (const valid of [true, false]) {
    const signed: string[] = [], submitted: string[] = [];
    const context = walletWindow({
      id: "alephium", name: "Alephium", connectedNetworkId: "mainnet",
      enable: async () => owner, enableIfConnected: async () => owner, getSelectedAccount: async () => owner,
      async signUnsignedTx({ unsignedTx }: { unsignedTx: string }) {
        signed.push(unsignedTx);
        const { txId } = decoded(unsignedTx);
        const signature = sign(valid ? txId : decoded(unsignedTxs[0]).txId, key, keyType);
        return { unsignedTx, txId, fromGroup: signed.length === 1 ? 2 : 0, toGroup: 0, signature };
      },
    });
    context.readAlephium = readAlephium;
    context.verifyAlephiumSignature = verifyAlephiumSignature;
    context.fetch = async (url: string, options: { body: string }) => {
      assert.equal(url, "https://node.mainnet.alephium.org/transactions/submit");
      assert.deepEqual(signed, unsignedTxs);
      const { unsignedTx, signature } = JSON.parse(options.body);
      const { txId } = decoded(unsignedTx);
      assert.equal(verifyAlephiumSignature(txId, publicKey, signature), true);
      submitted.push(unsignedTx);
      return { ok: true, json: async () => ({ txId, fromGroup: submitted.length === 1 ? 2 : 0, toGroup: 0 }) };
    };
    context.request = { ...execute, publicKey, expectedAddress: owner.address, unsignedTxs, walletId: "alephium", kind: "submitAlephium" };
    approveTestRequest(context, "alephium");
    await runInContext("postResult = async (result) => { globalThis.result = result; }; runAndReport()", context);
    assert.deepEqual(signed, unsignedTxs);
    assert.deepEqual(submitted, valid ? unsignedTxs : []);
    assert.equal(context.result.ok, valid);
    if (valid) {
      assert.equal(context.result.fundingTxs[0].txId, decoded(signed[0]).txId);
      assert.equal(context.result.txId, decoded(signed[1]).txId);
    } else assert.equal(context.result.submissionAttempted, false);
  }
});
