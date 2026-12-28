// Bytes as text and back.
export const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
export const fromHex = (text) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
export const toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
export const fromBase64 = (text) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes) {
    const digits = [];
    for (const byte of bytes) {
        let carry = byte;
        for (let index = 0; index < digits.length; index += 1) {
            carry += digits[index] << 8;
            digits[index] = carry % 58;
            carry = (carry / 58) | 0;
        }
        while (carry > 0) {
            digits.push(carry % 58);
            carry = (carry / 58) | 0;
        }
    }
    let out = "";
    for (const byte of bytes) {
        if (byte !== 0)
            break;
        out += ALPHABET[0];
    }
    for (let index = digits.length - 1; index >= 0; index -= 1)
        out += ALPHABET[digits[index]];
    return out;
}
export function fromBase58(text) {
    let number = 0n;
    for (const character of text)
        number = number * 58n + BigInt(ALPHABET.indexOf(character));
    const digits = number.toString(16), zeros = /^1*/.exec(text)[0].length;
    return fromHex("00".repeat(zeros) + (number ? digits.padStart(digits.length + digits.length % 2, "0") : ""));
}
