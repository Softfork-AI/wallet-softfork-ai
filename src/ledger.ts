// Ledger over WebHID, served to the wallet window beside its own scripts: the HID report
// framing, one APDU exchange at a time, and the few commands of the dashboard, the Solana app
// and the Ethereum app that Softfork needs. No dependencies, and nothing leaves the machine but
// the bytes for the device, which Softfork verified before the page saw them. Byte layouts follow
// Ledger's own clients (hw-app-solana, hw-app-eth, the device kit); the pure pieces are exported
// for test/ledger.test.ts.
import { base58, fromHex, hex } from "./bytes.ts";

/** WebHID as far as this uses it, which TypeScript does not know. */
type HIDInputReportEvent = Event & { data: DataView };
export type HIDDevice = {
  opened: boolean;
  vendorId: number;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(id: number, data: Uint8Array): Promise<void>;
  addEventListener(type: "inputreport", listener: (event: HIDInputReportEvent) => void): void;
  removeEventListener(type: "inputreport", listener: (event: HIDInputReportEvent) => void): void;
};
export type HID = {
  getDevices(): Promise<HIDDevice[]>;
  requestDevice(options: { filters: { vendorId: number }[] }): Promise<HIDDevice[]>;
};

export const LEDGER_VENDOR_ID = 0x2c97;
export const SOLANA_APP = "Solana";
export const ETHEREUM_APP = "Ethereum";
const FRAME = 64;
const CHANNEL = 0x0101;
const TAG = 0x05;
const CHUNK = 255; // the most data one APDU carries
const CLA = 0xe0;
const DASHBOARD_CLA = 0xb0;
const OK = 0x9000;
const DEVICE_TIMEOUT = 90_000; // a signature waits on a human

const STATUS_TEXT: Record<number, string> = {
  0x6985: "The request was rejected on the device.",
  0x5515: "The device is locked. Unlock it and try again.",
  0x6808: "Enable Blind signing in the Solana app's settings on the device, then try again. The device shows this transaction as a hash; Softfork's review is what it does.",
  0x6a80: "The Ethereum app refused the data. Enable Blind signing in its settings on the device, then try again.",
  0x6001: "Enable Blind signing in the Ethereum app's settings on the device, then try again.",
  0x6e00: "Another app is open on the device.",
  0x6d00: "The open app does not know this request.",
  0x6511: "No app is open on the device.",
};

export function statusText(status: number) {
  return STATUS_TEXT[status] ?? `The device answered ${status.toString(16).padStart(4, "0")}.`;
}

export class DeviceError extends Error {
  status: number;

  constructor(status: number) {
    super(statusText(status));
    this.status = status;
  }
}

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};
const ascii = (bytes: Uint8Array) => String.fromCharCode(...bytes);
const hex32 = (text: string) => {
  const clean = text.replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) throw new Error("Softfork sent an invalid hash to sign.");
  return fromHex(clean);
};

/// One command: class, instruction, two parameters, the data behind its length.
export function apdu(cla: number, ins: number, p1: number, p2: number, data: Uint8Array = new Uint8Array(0)) {
  if (data.length > CHUNK) throw new Error("The command is too long for one APDU.");
  return concat([Uint8Array.of(cla, ins, p1, p2, data.length), data]);
}

/// A BIP-32 path as the device reads it: the count, then each index big-endian, hardened by a trailing '.
export function pathBytes(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (!parts.length || parts.length > 10) throw new Error("Invalid derivation path.");
  const out = new Uint8Array(1 + parts.length * 4);
  out[0] = parts.length;
  parts.forEach((part, index) => {
    const hardened = part.endsWith("'");
    const number = Number(hardened ? part.slice(0, -1) : part);
    if (!Number.isInteger(number) || number < 0 || number > 0x7fffffff) throw new Error("Invalid derivation path.");
    const value = (hardened ? 0x80000000 : 0) + number;
    out.set([value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff], 1 + index * 4);
  });
  return out;
}

export type LedgerChain = "solana" | "evm";

/// The derivation paths wallets use for a chain's account `index`: Ledger Live's first, then
/// the other common one (Phantom's for Solana, the BIP-44 one for Ethereum).
export function paths(chain: LedgerChain, index: number) {
  return chain === "solana" ? [`44'/501'/${index}'`, `44'/501'/${index}'/0'`] : [`44'/60'/${index}'/0/0`, `44'/60'/0'/0/${index}`];
}

/// An APDU as the 64-byte reports the device takes: channel, tag, report index, and in the
/// first report the total length; the rest is zero padding.
export function frames(bytes: Uint8Array) {
  const out: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (let index = 0; offset < bytes.length || index === 0; index += 1) {
    const frame = new Uint8Array(FRAME);
    frame.set([CHANNEL >> 8, CHANNEL & 0xff, TAG, index >> 8, index & 0xff]);
    let head = 5;
    if (index === 0) {
      frame.set([bytes.length >> 8, bytes.length & 0xff], 5);
      head = 7;
    }
    const take = Math.min(FRAME - head, bytes.length - offset);
    frame.set(bytes.subarray(offset, offset + take), head);
    offset += take;
    out.push(frame);
  }
  return out;
}

/// Reassembles the device's reports into one response: the data and the two status bytes.
export class Reader {
  index = 0;
  expected = 0;
  received = 0;
  chunks: Uint8Array[] = [];

  feed(frame: Uint8Array) {
    if (frame.length < 7 || ((frame[0] << 8) | frame[1]) !== CHANNEL || frame[2] !== TAG) throw new Error("The device sent an unexpected report.");
    if (((frame[3] << 8) | frame[4]) !== this.index) throw new Error("The device sent reports out of order.");
    let head = 5;
    if (this.index === 0) {
      this.expected = (frame[5] << 8) | frame[6];
      head = 7;
    }
    const take = Math.min(frame.length - head, this.expected - this.received);
    this.chunks.push(frame.subarray(head, head + take));
    this.received += take;
    this.index += 1;
    if (this.received < this.expected) return null;
    const whole = concat(this.chunks);
    if (whole.length < 2) throw new Error("The device sent an empty response.");
    return { data: whole.subarray(0, whole.length - 2), status: (whole[whole.length - 2] << 8) | whole[whole.length - 1] };
  }
}

/// The staged transaction has one blank signature slot; the device signs its message, and the
/// signed transaction is the staged bytes with the slot filled.
export function transactionMessage(unsigned: Uint8Array) {
  if (unsigned[0] !== 1 || unsigned.length < 66) throw new Error("The staged transaction is not a single-signer transaction.");
  return unsigned.subarray(65);
}

export function signedTransaction(unsigned: Uint8Array, signature: Uint8Array) {
  if (signature.length !== 64) throw new Error("The device returned an invalid signature.");
  const out = Uint8Array.from(unsigned);
  out.set(signature, 1);
  return out;
}

export class Ledger {
  device: HIDDevice;
  queue: Promise<unknown> = Promise.resolve();

  /// Reports go out one APDU at a time.
  constructor(device: HIDDevice) {
    this.device = device;
  }

  async open() {
    if (!this.device.opened) await this.device.open();
  }

  exchange(bytes: Uint8Array, timeout = DEVICE_TIMEOUT) {
    const run = () => this.sendAndReceive(bytes, timeout);
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {});
    return result;
  }

  sendAndReceive(bytes: Uint8Array, timeout: number) {
    return new Promise<{ data: Uint8Array; status: number }>((resolve, reject) => {
      const reader = new Reader();
      const done = () => {
        clearTimeout(timer);
        this.device.removeEventListener("inputreport", onReport);
      };
      const timer = setTimeout(() => {
        done();
        reject(new Error("The device did not answer in time."));
      }, timeout);
      const onReport = (event: HIDInputReportEvent) => {
        try {
          const whole = reader.feed(new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength));
          if (whole) {
            done();
            resolve(whole);
          }
        } catch (error) {
          done();
          reject(error);
        }
      };
      this.device.addEventListener("inputreport", onReport);
      (async () => {
        for (const frame of frames(bytes)) await this.device.sendReport(0, frame);
      })().catch((error) => {
        done();
        reject(error);
      });
    });
  }

  async command(cla: number, ins: number, p1: number, p2: number, data?: Uint8Array) {
    const { data: out, status } = await this.exchange(apdu(cla, ins, p1, p2, data));
    if (status !== OK) throw new DeviceError(status);
    return out;
  }

  /// Payloads over one APDU go in 255-byte chunks: "more follows", then "continues" on the rest.
  async chunked(ins: number, p1: number, payload: Uint8Array) {
    let p2 = 0;
    for (let offset = 0; ; offset += CHUNK) {
      const last = payload.length - offset <= CHUNK;
      const out = await this.command(CLA, ins, p1, last ? p2 : p2 | 0x02, payload.subarray(offset, offset + CHUNK));
      if (last) return out;
      p2 |= 0x01;
    }
  }

  /// What is open: "BOLOS" is the dashboard, otherwise the app's name, with its version.
  async app() {
    const data = await this.command(DASHBOARD_CLA, 0x01, 0, 0);
    const nameLength = data[1];
    const versionLength = data[2 + nameLength];
    if (data[0] !== 1 || data.length < 3 + nameLength + versionLength) throw new Error("The device described its app in an unknown format.");
    return { name: ascii(data.subarray(2, 2 + nameLength)), version: ascii(data.subarray(3 + nameLength, 3 + nameLength + versionLength)) };
  }

  // The Solana app.
  async solanaAddress(path: string) {
    const data = await this.command(CLA, 0x05, 0, 0, pathBytes(path));
    if (data.length !== 32) throw new Error("The device returned an invalid Solana address.");
    return base58(data);
  }

  /// The 64-byte signature of a transaction message by the key at `path`; the user confirms on the device.
  async solanaSign(path: string, message: Uint8Array) {
    const signature = await this.chunked(0x06, 0x01, concat([Uint8Array.of(1), pathBytes(path), message]));
    if (signature.length !== 64) throw new Error("The device returned an invalid signature.");
    return signature;
  }

  // The Ethereum app.
  async ethereumAddress(path: string) {
    const data = await this.command(CLA, 0x02, 0, 0, pathBytes(path));
    const keyLength = data[0];
    const addressLength = data[1 + keyLength];
    const address = ascii(data.subarray(2 + keyLength, 2 + keyLength + addressLength));
    if (!/^[0-9a-fA-F]{40}$/.test(address)) throw new Error("The device returned an invalid Ethereum address.");
    return `0x${address}`;
  }

  /// An EIP-712 signature from the domain separator and the message hash, as 0x + r, s, v (27 or 28).
  async ethereumSignHashes(path: string, domainSeparator: string, messageHash: string) {
    const data = await this.command(CLA, 0x0c, 0, 0, concat([pathBytes(path), hex32(domainSeparator), hex32(messageHash)]));
    if (data.length !== 65) throw new Error("The device returned an invalid signature.");
    const v = data[0] < 27 ? data[0] + 27 : data[0];
    return `0x${hex(data.subarray(1, 65))}${v.toString(16).padStart(2, "0")}`;
  }
}

/// The path among the common ones for the first `indices` accounts whose address is `wanted`.
export async function findPath(ledger: Ledger, chain: LedgerChain, wanted: string, indices = 5) {
  const address = (path: string) => (chain === "solana" ? ledger.solanaAddress(path) : ledger.ethereumAddress(path));
  const same = (found: string) => (chain === "solana" ? found === wanted : found.toLowerCase() === wanted.toLowerCase());
  for (let index = 0; index < indices; index += 1) {
    for (const path of paths(chain, index)) if (same(await address(path))) return path;
  }
  return null;
}

/// The Ledger the browser lets this page use, opened; `request` asks for one (needs a click).
export async function connect(hid: HID, request = false) {
  let devices = (await hid.getDevices()).filter((device) => device.vendorId === LEDGER_VENDOR_ID);
  if (!devices.length && request) devices = await hid.requestDevice({ filters: [{ vendorId: LEDGER_VENDOR_ID }] });
  if (!devices.length) return null;
  const ledger = new Ledger(devices[0]);
  await ledger.open();
  return ledger;
}

/// A connection with `app` open on the device. The user opens it on the device; switching apps
/// reconnects the USB device, so each look is a fresh connection.
export async function withApp(hid: HID, app: string, report: (text: string) => void, timeout = DEVICE_TIMEOUT) {
  const started = Date.now();
  let shown = "";
  const say = (text: string) => {
    if (text !== shown) {
      shown = text;
      report(text);
    }
  };
  while (Date.now() - started < timeout) {
    const ledger = await connect(hid).catch(() => null);
    if (!ledger) {
      say("Connect your Ledger over USB and unlock it…");
    } else {
      try {
        const { name } = await ledger.app();
        if (name === app) return ledger;
        say(name === "BOLOS" ? `Open the ${app} app on your Ledger…` : `Quit ${name} on your Ledger and open ${app}…`);
      } catch (error) {
        say(error instanceof DeviceError && error.status === 0x5515 ? "Unlock your Ledger…" : `Open the ${app} app on your Ledger…`);
      }
      await ledger.device.close().catch(() => {});
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`The ${app} app was not opened on the Ledger in time.`);
}
