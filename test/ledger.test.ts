import assert from "node:assert/strict";
import test from "node:test";
import { Keypair, PublicKey } from "@solana/web3.js";
import { base58, hex } from "../src/bytes.ts";
import { apdu, findPath, frames, Ledger, pathBytes, paths, Reader, signedTransaction, statusText, transactionMessage, withApp } from "../src/ledger.ts";

/// A WebHID device that records every report and answers each APDU from `replies`, in order.
function fakeDevice(replies: Uint8Array[]) {
  const sent: Uint8Array[] = [];
  const listeners = new Set<(event: { data: DataView }) => void>();
  let pending = new Reader();
  const device = {
    vendorId: 0x2c97,
    opened: false,
    sent,
    apdus: [] as Uint8Array[],
    async open() { device.opened = true; },
    async close() { device.opened = false; },
    addEventListener(_: string, listener: (event: { data: DataView }) => void) { listeners.add(listener); },
    removeEventListener(_: string, listener: (event: { data: DataView }) => void) { listeners.delete(listener); },
    async sendReport(id: number, frame: Uint8Array) {
      assert.equal(id, 0);
      assert.equal(frame.length, 64);
      sent.push(frame);
      const whole = pending.feed(frame);
      if (!whole) return;
      pending = new Reader();
      device.apdus.push(Uint8Array.from([...whole.data, whole.status >> 8, whole.status & 0xff]));
      const reply = replies.shift();
      assert(reply, "the device was asked more than the test expects");
      queueMicrotask(() => { for (const frame of frames(reply)) for (const listener of listeners) listener({ data: new DataView(frame.buffer) }); });
    },
  };
  return device;
}
const ok = (data: Uint8Array | number[] = []) => Uint8Array.from([...data, 0x90, 0x00]);
const status = (code: number) => Uint8Array.from([code >> 8, code & 0xff]);

test("paths and APDUs are laid out as Ledger's own clients lay them out", () => {
  assert.equal(hex(pathBytes("44'/501'/0'/0'")), "048000002c800001f58000000080000000");
  assert.equal(hex(pathBytes("44'/60'/0'/0/0")), "058000002c8000003c800000000000000000000000");
  assert.throws(() => pathBytes("44'/x'"), /derivation path/);
  assert.equal(hex(apdu(0xe0, 0x05, 0, 0, pathBytes("44'/501'/0'"))), "e0050000" + "0d" + "038000002c800001f580000000");
  assert.deepEqual(paths("solana", 0), ["44'/501'/0'", "44'/501'/0'/0'"]);
  assert.deepEqual(paths("evm", 2), ["44'/60'/2'/0/0", "44'/60'/0'/0/2"]);
  const key = Keypair.generate().publicKey;
  assert.equal(base58(key.toBytes()), key.toBase58());
  assert.equal(base58(new Uint8Array(32)), PublicKey.default.toBase58());
  assert.match(statusText(0x6808), /Blind signing/);
  assert.equal(statusText(0x1234), "The device answered 1234.");
});

test("an APDU is framed into 64-byte reports and the reports read back into one response", () => {
  const bytes = Uint8Array.from({ length: 70 }, (_, index) => index + 1);
  const out = frames(bytes);
  assert.equal(out.length, 2);
  assert.equal(hex(out[0].subarray(0, 7)), "01010500000046", "channel, tag, index 0, length 70");
  assert.equal(hex(out[0].subarray(7, 64)), hex(bytes.subarray(0, 57)));
  assert.equal(hex(out[1].subarray(0, 5)), "0101050001");
  assert.equal(hex(out[1].subarray(5, 18)), hex(bytes.subarray(57)));
  assert.equal(hex(out[1].subarray(18)), "00".repeat(46), "zero padding");
  assert.equal(frames(new Uint8Array(0)).length, 1, "an empty payload is one report");
  const reader = new Reader();
  const response = Uint8Array.from({ length: 150 }, (_, index) => 255 - (index % 256));
  const reports = frames(ok(response));
  assert.equal(reports.length, 3);
  assert.equal(reader.feed(reports[0]), null);
  assert.equal(reader.feed(reports[1]), null);
  const whole = reader.feed(reports[2])!;
  assert.equal(hex(whole.data), hex(response));
  assert.equal(whole.status, 0x9000);
  assert.throws(() => new Reader().feed(reports[1]), /out of order/);
  assert.throws(() => new Reader().feed(Uint8Array.from([0, 1, 5, 0, 0, 0, 2, 0x90, 0])), /unexpected report/);
});

test("the Solana app is asked for the address and a chunked signature", async () => {
  const key = Keypair.generate();
  const message = Uint8Array.from({ length: 600 }, (_, index) => index % 251);
  const signature = Uint8Array.from({ length: 64 }, (_, index) => 64 - index);
  const device = fakeDevice([ok([1, 6, 0x53, 0x6f, 0x6c, 0x61, 0x6e, 0x61, 5, 0x31, 0x2e, 0x39, 0x2e, 0x30]), ok(key.publicKey.toBytes()), ok(), ok(), ok(signature)]);
  const ledger = new Ledger(device as never);
  await ledger.open();
  assert.deepEqual(await ledger.app(), { name: "Solana", version: "1.9.0" });
  assert.equal(hex(device.apdus[0]), "b001000000", "get app and version from the dashboard class");
  assert.equal(await ledger.solanaAddress("44'/501'/0'/0'"), key.publicKey.toBase58());
  assert.equal(hex(device.apdus[1].subarray(0, 5)), "e005000011");
  assert.equal(hex(await ledger.solanaSign("44'/501'/0'/0'", message)), hex(signature));
  const [first, second, third] = device.apdus.slice(2);
  // 1 signer, the 17-byte path and 600 bytes of message: 255 "more follows", 255 "continues, more follows", 108 "continues".
  assert.equal(hex(first.subarray(0, 5)), "e0060102ff");
  assert.equal(hex(first.subarray(5, 23)), "01" + hex(pathBytes("44'/501'/0'/0'")));
  assert.equal(hex(second.subarray(0, 5)), "e0060103ff");
  assert.equal(hex(third.subarray(0, 5)), "e00601016c");
  assert.equal(hex(Uint8Array.from([...first.subarray(23, 260), ...second.subarray(5, 260), ...third.subarray(5, 113)])), hex(message));
  const refused = new Ledger(fakeDevice([status(0x6808)]) as never);
  await assert.rejects(refused.solanaSign("44'/501'/0'", message.subarray(0, 10)), /Blind signing/);
});

test("the Ethereum app is asked for the address and a signature over the two EIP-712 hashes", async () => {
  const address = "9aB5f7202c4983a6f0ca9d8f0526fcd9d2be9e1d";
  const addressBytes = Uint8Array.from(address, (character) => character.charCodeAt(0));
  const publicKey = Uint8Array.from({ length: 65 }, (_, index) => index);
  const r = Uint8Array.from({ length: 32 }, () => 0xab);
  const s = Uint8Array.from({ length: 32 }, () => 0xcd);
  const device = fakeDevice([ok([65, ...publicKey, 40, ...addressBytes]), ok([1, ...r, ...s]), ok([28, ...r, ...s])]);
  const ledger = new Ledger(device as never);
  assert.equal(await ledger.ethereumAddress("44'/60'/0'/0/0"), `0x${address}`);
  assert.equal(hex(device.apdus[0].subarray(0, 5)), "e002000015");
  const domain = "0x" + "11".repeat(32);
  const message = "22".repeat(32);
  assert.equal(await ledger.ethereumSignHashes("44'/60'/0'/0/0", domain, message), `0x${hex(r)}${hex(s)}1c`, "v 1 is reported as 28");
  assert.equal(hex(device.apdus[1]), "e00c000055" + hex(pathBytes("44'/60'/0'/0/0")) + "11".repeat(32) + "22".repeat(32));
  assert.equal(await ledger.ethereumSignHashes("44'/60'/0'/0/0", domain, message), `0x${hex(r)}${hex(s)}1c`);
  await assert.rejects(ledger.ethereumSignHashes("44'/60'/0'/0/0", "0x12", message), /invalid hash/);
});

test("a staged single-signer transaction is signed by filling its one slot", () => {
  const message = Uint8Array.from({ length: 120 }, (_, index) => index);
  const unsigned = Uint8Array.from([1, ...new Uint8Array(64), ...message]);
  assert.equal(hex(transactionMessage(unsigned)), hex(message));
  const signature = Uint8Array.from({ length: 64 }, () => 7);
  const signed = signedTransaction(unsigned, signature);
  assert.equal(hex(signed), "01" + "07".repeat(64) + hex(message));
  assert.throws(() => transactionMessage(Uint8Array.from([2, ...new Uint8Array(128), 1])), /single-signer/);
  assert.throws(() => signedTransaction(unsigned, signature.subarray(1)), /invalid signature/);
});

test("the account's path is found among the common ones and the right app is waited for", async () => {
  const keys = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
  const device = fakeDevice(keys.map((key) => ok(key.publicKey.toBytes())));
  const ledger = new Ledger(device as never);
  assert.equal(await findPath(ledger, "solana", keys[2].publicKey.toBase58()), "44'/501'/1'", "the third path tried");
  const none = new Ledger(fakeDevice(Array.from({ length: 10 }, () => ok(new Uint8Array(32)))) as never);
  assert.equal(await findPath(none, "solana", keys[0].publicKey.toBase58()), null);
  // Dashboard first, then the Ethereum app, then Solana: each look is a fresh connection.
  const looks = [fakeDevice([ok([1, 5, 0x42, 0x4f, 0x4c, 0x4f, 0x53, 1, 0x31])]), fakeDevice([ok([1, 8, ...Uint8Array.from("Ethereum", (c) => c.charCodeAt(0)), 1, 0x31])]), fakeDevice([ok([1, 6, ...Uint8Array.from("Solana", (c) => c.charCodeAt(0)), 1, 0x31]), ok([1, 6, ...Uint8Array.from("Solana", (c) => c.charCodeAt(0)), 1, 0x31])])];
  const hid = { getDevices: async () => [looks.length > 1 ? looks.shift()! : looks[0]], requestDevice: async () => [] };
  const reports: string[] = [];
  const connected = await withApp(hid as never, "Solana", (text: string) => reports.push(text), 10_000);
  assert.equal((await connected.app()).name, "Solana");
  assert.deepEqual(reports, ["Open the Solana app on your Ledger…", "Quit Ethereum on your Ledger and open Solana…"]);
});
