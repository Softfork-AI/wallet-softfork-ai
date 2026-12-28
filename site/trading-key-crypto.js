//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/crypto.js
var e = typeof globalThis == "object" && "crypto" in globalThis ? globalThis.crypto : void 0;
//#endregion
//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/utils.js
function t(e) {
	return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array";
}
function n(e) {
	if (!Number.isSafeInteger(e) || e < 0) throw Error("positive integer expected, got " + e);
}
function r(e, ...n) {
	if (!t(e)) throw Error("Uint8Array expected");
	if (n.length > 0 && !n.includes(e.length)) throw Error("Uint8Array expected of length " + n + ", got length=" + e.length);
}
function i(e) {
	if (typeof e != "function" || typeof e.create != "function") throw Error("Hash should be wrapped by utils.createHasher");
	n(e.outputLen), n(e.blockLen);
}
function a(e, t = !0) {
	if (e.destroyed) throw Error("Hash instance has been destroyed");
	if (t && e.finished) throw Error("Hash#digest() has already been called");
}
function o(e, t) {
	r(e);
	let n = t.outputLen;
	if (e.length < n) throw Error("digestInto() expects output buffer of length at least " + n);
}
function s(e) {
	return new Uint32Array(e.buffer, e.byteOffset, Math.floor(e.byteLength / 4));
}
function c(...e) {
	for (let t = 0; t < e.length; t++) e[t].fill(0);
}
function l(e) {
	return new DataView(e.buffer, e.byteOffset, e.byteLength);
}
function u(e, t) {
	return e << 32 - t | e >>> t;
}
var d = new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68;
function f(e) {
	return e << 24 & 4278190080 | e << 8 & 16711680 | e >>> 8 & 65280 | e >>> 24 & 255;
}
function p(e) {
	for (let t = 0; t < e.length; t++) e[t] = f(e[t]);
	return e;
}
var m = d ? (e) => e : p, h = typeof Uint8Array.from([]).toHex == "function" && typeof Uint8Array.fromHex == "function", g = /* @__PURE__ */ Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function _(e) {
	if (r(e), h) return e.toHex();
	let t = "";
	for (let n = 0; n < e.length; n++) t += g[e[n]];
	return t;
}
var v = {
	_0: 48,
	_9: 57,
	A: 65,
	F: 70,
	a: 97,
	f: 102
};
function y(e) {
	if (e >= v._0 && e <= v._9) return e - v._0;
	if (e >= v.A && e <= v.F) return e - (v.A - 10);
	if (e >= v.a && e <= v.f) return e - (v.a - 10);
}
function b(e) {
	if (typeof e != "string") throw Error("hex string expected, got " + typeof e);
	if (h) return Uint8Array.fromHex(e);
	let t = e.length, n = t / 2;
	if (t % 2) throw Error("hex string expected, got unpadded hex of length " + t);
	let r = new Uint8Array(n);
	for (let t = 0, i = 0; t < n; t++, i += 2) {
		let n = y(e.charCodeAt(i)), a = y(e.charCodeAt(i + 1));
		if (n === void 0 || a === void 0) {
			let t = e[i] + e[i + 1];
			throw Error("hex string expected, got non-hex character \"" + t + "\" at index " + i);
		}
		r[t] = n * 16 + a;
	}
	return r;
}
function x(e) {
	if (typeof e != "string") throw Error("string expected");
	return new Uint8Array(new TextEncoder().encode(e));
}
function S(e) {
	return typeof e == "string" && (e = x(e)), r(e), e;
}
function C(...e) {
	let t = 0;
	for (let n = 0; n < e.length; n++) {
		let i = e[n];
		r(i), t += i.length;
	}
	let n = new Uint8Array(t);
	for (let t = 0, r = 0; t < e.length; t++) {
		let i = e[t];
		n.set(i, r), r += i.length;
	}
	return n;
}
var w = class {};
function T(e) {
	let t = (t) => e().update(S(t)).digest(), n = e();
	return t.outputLen = n.outputLen, t.blockLen = n.blockLen, t.create = () => e(), t;
}
function E(t = 32) {
	if (e && typeof e.getRandomValues == "function") return e.getRandomValues(new Uint8Array(t));
	if (e && typeof e.randomBytes == "function") return Uint8Array.from(e.randomBytes(t));
	throw Error("crypto.getRandomValues must be defined");
}
//#endregion
//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/_md.js
function D(e, t, n, r) {
	if (typeof e.setBigUint64 == "function") return e.setBigUint64(t, n, r);
	let i = BigInt(32), a = BigInt(4294967295), o = Number(n >> i & a), s = Number(n & a), c = r ? 4 : 0, l = r ? 0 : 4;
	e.setUint32(t + c, o, r), e.setUint32(t + l, s, r);
}
function O(e, t, n) {
	return e & t ^ ~e & n;
}
function k(e, t, n) {
	return e & t ^ e & n ^ t & n;
}
var A = class extends w {
	constructor(e, t, n, r) {
		super(), this.finished = !1, this.length = 0, this.pos = 0, this.destroyed = !1, this.blockLen = e, this.outputLen = t, this.padOffset = n, this.isLE = r, this.buffer = new Uint8Array(e), this.view = l(this.buffer);
	}
	update(e) {
		a(this), e = S(e), r(e);
		let { view: t, buffer: n, blockLen: i } = this, o = e.length;
		for (let r = 0; r < o;) {
			let a = Math.min(i - this.pos, o - r);
			if (a === i) {
				let t = l(e);
				for (; i <= o - r; r += i) this.process(t, r);
				continue;
			}
			n.set(e.subarray(r, r + a), this.pos), this.pos += a, r += a, this.pos === i && (this.process(t, 0), this.pos = 0);
		}
		return this.length += e.length, this.roundClean(), this;
	}
	digestInto(e) {
		a(this), o(e, this), this.finished = !0;
		let { buffer: t, view: n, blockLen: r, isLE: i } = this, { pos: s } = this;
		t[s++] = 128, c(this.buffer.subarray(s)), this.padOffset > r - s && (this.process(n, 0), s = 0);
		for (let e = s; e < r; e++) t[e] = 0;
		D(n, r - 8, BigInt(this.length * 8), i), this.process(n, 0);
		let u = l(e), d = this.outputLen;
		if (d % 4) throw Error("_sha2: outputLen should be aligned to 32bit");
		let f = d / 4, p = this.get();
		if (f > p.length) throw Error("_sha2: outputLen bigger than state");
		for (let e = 0; e < f; e++) u.setUint32(4 * e, p[e], i);
	}
	digest() {
		let { buffer: e, outputLen: t } = this;
		this.digestInto(e);
		let n = e.slice(0, t);
		return this.destroy(), n;
	}
	_cloneInto(e) {
		e ||= new this.constructor(), e.set(...this.get());
		let { blockLen: t, buffer: n, length: r, finished: i, destroyed: a, pos: o } = this;
		return e.destroyed = a, e.finished = i, e.length = r, e.pos = o, r % t && e.buffer.set(n), e;
	}
	clone() {
		return this._cloneInto();
	}
}, j = /* @__PURE__ */ Uint32Array.from([
	1779033703,
	3144134277,
	1013904242,
	2773480762,
	1359893119,
	2600822924,
	528734635,
	1541459225
]), M = /* @__PURE__ */ BigInt(2 ** 32 - 1), ee = /* @__PURE__ */ BigInt(32);
function te(e, t = !1) {
	return t ? {
		h: Number(e & M),
		l: Number(e >> ee & M)
	} : {
		h: Number(e >> ee & M) | 0,
		l: Number(e & M) | 0
	};
}
function ne(e, t = !1) {
	let n = e.length, r = new Uint32Array(n), i = new Uint32Array(n);
	for (let a = 0; a < n; a++) {
		let { h: n, l: o } = te(e[a], t);
		[r[a], i[a]] = [n, o];
	}
	return [r, i];
}
var re = (e, t, n) => e << n | t >>> 32 - n, ie = (e, t, n) => t << n | e >>> 32 - n, ae = (e, t, n) => t << n - 32 | e >>> 64 - n, oe = (e, t, n) => e << n - 32 | t >>> 64 - n, se = /* @__PURE__ */ Uint32Array.from([
	1116352408,
	1899447441,
	3049323471,
	3921009573,
	961987163,
	1508970993,
	2453635748,
	2870763221,
	3624381080,
	310598401,
	607225278,
	1426881987,
	1925078388,
	2162078206,
	2614888103,
	3248222580,
	3835390401,
	4022224774,
	264347078,
	604807628,
	770255983,
	1249150122,
	1555081692,
	1996064986,
	2554220882,
	2821834349,
	2952996808,
	3210313671,
	3336571891,
	3584528711,
	113926993,
	338241895,
	666307205,
	773529912,
	1294757372,
	1396182291,
	1695183700,
	1986661051,
	2177026350,
	2456956037,
	2730485921,
	2820302411,
	3259730800,
	3345764771,
	3516065817,
	3600352804,
	4094571909,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	1322822218,
	1537002063,
	1747873779,
	1955562222,
	2024104815,
	2227730452,
	2361852424,
	2428436474,
	2756734187,
	3204031479,
	3329325298
]), N = /* @__PURE__ */ new Uint32Array(64), ce = class extends A {
	constructor(e = 32) {
		super(64, e, 8, !1), this.A = j[0] | 0, this.B = j[1] | 0, this.C = j[2] | 0, this.D = j[3] | 0, this.E = j[4] | 0, this.F = j[5] | 0, this.G = j[6] | 0, this.H = j[7] | 0;
	}
	get() {
		let { A: e, B: t, C: n, D: r, E: i, F: a, G: o, H: s } = this;
		return [
			e,
			t,
			n,
			r,
			i,
			a,
			o,
			s
		];
	}
	set(e, t, n, r, i, a, o, s) {
		this.A = e | 0, this.B = t | 0, this.C = n | 0, this.D = r | 0, this.E = i | 0, this.F = a | 0, this.G = o | 0, this.H = s | 0;
	}
	process(e, t) {
		for (let n = 0; n < 16; n++, t += 4) N[n] = e.getUint32(t, !1);
		for (let e = 16; e < 64; e++) {
			let t = N[e - 15], n = N[e - 2], r = u(t, 7) ^ u(t, 18) ^ t >>> 3, i = u(n, 17) ^ u(n, 19) ^ n >>> 10;
			N[e] = i + N[e - 7] + r + N[e - 16] | 0;
		}
		let { A: n, B: r, C: i, D: a, E: o, F: s, G: c, H: l } = this;
		for (let e = 0; e < 64; e++) {
			let t = u(o, 6) ^ u(o, 11) ^ u(o, 25), d = l + t + O(o, s, c) + se[e] + N[e] | 0, f = (u(n, 2) ^ u(n, 13) ^ u(n, 22)) + k(n, r, i) | 0;
			l = c, c = s, s = o, o = a + d | 0, a = i, i = r, r = n, n = d + f | 0;
		}
		n = n + this.A | 0, r = r + this.B | 0, i = i + this.C | 0, a = a + this.D | 0, o = o + this.E | 0, s = s + this.F | 0, c = c + this.G | 0, l = l + this.H | 0, this.set(n, r, i, a, o, s, c, l);
	}
	roundClean() {
		c(N);
	}
	destroy() {
		this.set(0, 0, 0, 0, 0, 0, 0, 0), c(this.buffer);
	}
}, le = /* @__PURE__ */ T(() => new ce()), ue = class extends w {
	constructor(e, t) {
		super(), this.finished = !1, this.destroyed = !1, i(e);
		let n = S(t);
		if (this.iHash = e.create(), typeof this.iHash.update != "function") throw Error("Expected instance of class which extends utils.Hash");
		this.blockLen = this.iHash.blockLen, this.outputLen = this.iHash.outputLen;
		let r = this.blockLen, a = new Uint8Array(r);
		a.set(n.length > r ? e.create().update(n).digest() : n);
		for (let e = 0; e < a.length; e++) a[e] ^= 54;
		this.iHash.update(a), this.oHash = e.create();
		for (let e = 0; e < a.length; e++) a[e] ^= 106;
		this.oHash.update(a), c(a);
	}
	update(e) {
		return a(this), this.iHash.update(e), this;
	}
	digestInto(e) {
		a(this), r(e, this.outputLen), this.finished = !0, this.iHash.digestInto(e), this.oHash.update(e), this.oHash.digestInto(e), this.destroy();
	}
	digest() {
		let e = new Uint8Array(this.oHash.outputLen);
		return this.digestInto(e), e;
	}
	_cloneInto(e) {
		e ||= Object.create(Object.getPrototypeOf(this), {});
		let { oHash: t, iHash: n, finished: r, destroyed: i, blockLen: a, outputLen: o } = this;
		return e = e, e.finished = r, e.destroyed = i, e.blockLen = a, e.outputLen = o, e.oHash = t._cloneInto(e.oHash), e.iHash = n._cloneInto(e.iHash), e;
	}
	clone() {
		return this._cloneInto();
	}
	destroy() {
		this.destroyed = !0, this.oHash.destroy(), this.iHash.destroy();
	}
}, de = (e, t, n) => new ue(e, t).update(n).digest();
de.create = (e, t) => new ue(e, t);
//#endregion
//#region node_modules/.pnpm/@noble+curves@1.9.7/node_modules/@noble/curves/esm/utils.js
var fe = /* @__PURE__ */ BigInt(0), pe = /* @__PURE__ */ BigInt(1);
function P(e, t = "") {
	if (typeof e != "boolean") {
		let n = t && `"${t}"`;
		throw Error(n + "expected boolean, got type=" + typeof e);
	}
	return e;
}
function F(e, n, r = "") {
	let i = t(e), a = e?.length, o = n !== void 0;
	if (!i || o && a !== n) {
		let t = r && `"${r}" `, s = o ? ` of length ${n}` : "", c = i ? `length=${a}` : `type=${typeof e}`;
		throw Error(t + "expected Uint8Array" + s + ", got " + c);
	}
	return e;
}
function I(e) {
	let t = e.toString(16);
	return t.length & 1 ? "0" + t : t;
}
function me(e) {
	if (typeof e != "string") throw Error("hex string expected, got " + typeof e);
	return e === "" ? fe : BigInt("0x" + e);
}
function L(e) {
	return me(_(e));
}
function he(e) {
	return r(e), me(_(Uint8Array.from(e).reverse()));
}
function ge(e, t) {
	return b(e.toString(16).padStart(t * 2, "0"));
}
function _e(e, t) {
	return ge(e, t).reverse();
}
function R(e, n, r) {
	let i;
	if (typeof n == "string") try {
		i = b(n);
	} catch (t) {
		throw Error(e + " must be hex string or Uint8Array, cause: " + t);
	}
	else if (t(n)) i = Uint8Array.from(n);
	else throw Error(e + " must be hex string or Uint8Array");
	let a = i.length;
	if (typeof r == "number" && a !== r) throw Error(e + " of length " + r + " expected, got " + a);
	return i;
}
var ve = (e) => typeof e == "bigint" && fe <= e;
function ye(e, t, n) {
	return ve(e) && ve(t) && ve(n) && t <= e && e < n;
}
function be(e, t, n, r) {
	if (!ye(t, n, r)) throw Error("expected valid " + e + ": " + n + " <= n < " + r + ", got " + t);
}
function xe(e) {
	let t = 0;
	for (; e > fe; e >>= pe, t += 1);
	return t;
}
var z = (e) => (pe << BigInt(e)) - pe;
function Se(e, t, n) {
	if (typeof e != "number" || e < 2) throw Error("hashLen must be a number");
	if (typeof t != "number" || t < 2) throw Error("qByteLen must be a number");
	if (typeof n != "function") throw Error("hmacFn must be a function");
	let r = (e) => new Uint8Array(e), i = (e) => Uint8Array.of(e), a = r(e), o = r(e), s = 0, c = () => {
		a.fill(1), o.fill(0), s = 0;
	}, l = (...e) => n(o, a, ...e), u = (e = r(0)) => {
		o = l(i(0), e), a = l(), e.length !== 0 && (o = l(i(1), e), a = l());
	}, d = () => {
		if (s++ >= 1e3) throw Error("drbg: tried 1000 values");
		let e = 0, n = [];
		for (; e < t;) {
			a = l();
			let t = a.slice();
			n.push(t), e += a.length;
		}
		return C(...n);
	};
	return (e, t) => {
		c(), u(e);
		let n;
		for (; !(n = t(d()));) u();
		return c(), n;
	};
}
function Ce(e, t, n = {}) {
	if (!e || typeof e != "object") throw Error("expected valid options object");
	function r(t, n, r) {
		let i = e[t];
		if (r && i === void 0) return;
		let a = typeof i;
		if (a !== n || i === null) throw Error(`param "${t}" is invalid: expected ${n}, got ${a}`);
	}
	Object.entries(t).forEach(([e, t]) => r(e, t, !1)), Object.entries(n).forEach(([e, t]) => r(e, t, !0));
}
function we(e) {
	let t = /* @__PURE__ */ new WeakMap();
	return (n, ...r) => {
		let i = t.get(n);
		if (i !== void 0) return i;
		let a = e(n, ...r);
		return t.set(n, a), a;
	};
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@1.9.7/node_modules/@noble/curves/esm/abstract/modular.js
var B = BigInt(0), V = BigInt(1), H = /* @__PURE__ */ BigInt(2), Te = /* @__PURE__ */ BigInt(3), Ee = /* @__PURE__ */ BigInt(4), De = /* @__PURE__ */ BigInt(5), Oe = /* @__PURE__ */ BigInt(7), ke = /* @__PURE__ */ BigInt(8), Ae = /* @__PURE__ */ BigInt(9), je = /* @__PURE__ */ BigInt(16);
function U(e, t) {
	let n = e % t;
	return n >= B ? n : t + n;
}
function W(e, t, n) {
	let r = e;
	for (; t-- > B;) r *= r, r %= n;
	return r;
}
function Me(e, t) {
	if (e === B) throw Error("invert: expected non-zero number");
	if (t <= B) throw Error("invert: expected positive modulus, got " + t);
	let n = U(e, t), r = t, i = B, a = V, o = V, s = B;
	for (; n !== B;) {
		let e = r / n, t = r % n, c = i - o * e, l = a - s * e;
		r = n, n = t, i = o, a = s, o = c, s = l;
	}
	if (r !== V) throw Error("invert: does not exist");
	return U(i, t);
}
function Ne(e, t, n) {
	if (!e.eql(e.sqr(t), n)) throw Error("Cannot find square root");
}
function Pe(e, t) {
	let n = (e.ORDER + V) / Ee, r = e.pow(t, n);
	return Ne(e, r, t), r;
}
function Fe(e, t) {
	let n = (e.ORDER - De) / ke, r = e.mul(t, H), i = e.pow(r, n), a = e.mul(t, i), o = e.mul(e.mul(a, H), i), s = e.mul(a, e.sub(o, e.ONE));
	return Ne(e, s, t), s;
}
function Ie(e) {
	let t = G(e), n = Le(e), r = n(t, t.neg(t.ONE)), i = n(t, r), a = n(t, t.neg(r)), o = (e + Oe) / je;
	return (e, t) => {
		let n = e.pow(t, o), s = e.mul(n, r), c = e.mul(n, i), l = e.mul(n, a), u = e.eql(e.sqr(s), t), d = e.eql(e.sqr(c), t);
		n = e.cmov(n, s, u), s = e.cmov(l, c, d);
		let f = e.eql(e.sqr(s), t), p = e.cmov(n, s, f);
		return Ne(e, p, t), p;
	};
}
function Le(e) {
	if (e < Te) throw Error("sqrt is not defined for small field");
	let t = e - V, n = 0;
	for (; t % H === B;) t /= H, n++;
	let r = H, i = G(e);
	for (; Ue(i, r) === 1;) if (r++ > 1e3) throw Error("Cannot find square root: probably non-prime P");
	if (n === 1) return Pe;
	let a = i.pow(r, t), o = (t + V) / H;
	return function(e, r) {
		if (e.is0(r)) return r;
		if (Ue(e, r) !== 1) throw Error("Cannot find square root");
		let i = n, s = e.mul(e.ONE, a), c = e.pow(r, t), l = e.pow(r, o);
		for (; !e.eql(c, e.ONE);) {
			if (e.is0(c)) return e.ZERO;
			let t = 1, n = e.sqr(c);
			for (; !e.eql(n, e.ONE);) if (t++, n = e.sqr(n), t === i) throw Error("Cannot find square root");
			let r = V << BigInt(i - t - 1), a = e.pow(s, r);
			i = t, s = e.sqr(a), c = e.mul(c, s), l = e.mul(l, a);
		}
		return l;
	};
}
function Re(e) {
	return e % Ee === Te ? Pe : e % ke === De ? Fe : e % je === Ae ? Ie(e) : Le(e);
}
var ze = [
	"create",
	"isValid",
	"is0",
	"neg",
	"inv",
	"sqrt",
	"sqr",
	"eql",
	"add",
	"sub",
	"mul",
	"pow",
	"div",
	"addN",
	"subN",
	"mulN",
	"sqrN"
];
function Be(e) {
	return Ce(e, ze.reduce((e, t) => (e[t] = "function", e), {
		ORDER: "bigint",
		MASK: "bigint",
		BYTES: "number",
		BITS: "number"
	})), e;
}
function Ve(e, t, n) {
	if (n < B) throw Error("invalid exponent, negatives unsupported");
	if (n === B) return e.ONE;
	if (n === V) return t;
	let r = e.ONE, i = t;
	for (; n > B;) n & V && (r = e.mul(r, i)), i = e.sqr(i), n >>= V;
	return r;
}
function He(e, t, n = !1) {
	let r = Array(t.length).fill(n ? e.ZERO : void 0), i = t.reduce((t, n, i) => e.is0(n) ? t : (r[i] = t, e.mul(t, n)), e.ONE), a = e.inv(i);
	return t.reduceRight((t, n, i) => e.is0(n) ? t : (r[i] = e.mul(t, r[i]), e.mul(t, n)), a), r;
}
function Ue(e, t) {
	let n = (e.ORDER - V) / H, r = e.pow(t, n), i = e.eql(r, e.ONE), a = e.eql(r, e.ZERO), o = e.eql(r, e.neg(e.ONE));
	if (!i && !a && !o) throw Error("invalid Legendre symbol result");
	return i ? 1 : a ? 0 : -1;
}
function We(e, t) {
	t !== void 0 && n(t);
	let r = t === void 0 ? e.toString(2).length : t;
	return {
		nBitLength: r,
		nByteLength: Math.ceil(r / 8)
	};
}
function G(e, t, n = !1, r = {}) {
	if (e <= B) throw Error("invalid field: expected ORDER > 0, got " + e);
	let i, a, o = !1, s;
	if (typeof t == "object" && t) {
		if (r.sqrt || n) throw Error("cannot specify opts in two arguments");
		let e = t;
		e.BITS && (i = e.BITS), e.sqrt && (a = e.sqrt), typeof e.isLE == "boolean" && (n = e.isLE), typeof e.modFromBytes == "boolean" && (o = e.modFromBytes), s = e.allowedLengths;
	} else typeof t == "number" && (i = t), r.sqrt && (a = r.sqrt);
	let { nBitLength: c, nByteLength: l } = We(e, i);
	if (l > 2048) throw Error("invalid field: expected ORDER of <= 2048 bytes");
	let u, d = Object.freeze({
		ORDER: e,
		isLE: n,
		BITS: c,
		BYTES: l,
		MASK: z(c),
		ZERO: B,
		ONE: V,
		allowedLengths: s,
		create: (t) => U(t, e),
		isValid: (t) => {
			if (typeof t != "bigint") throw Error("invalid field element: expected bigint, got " + typeof t);
			return B <= t && t < e;
		},
		is0: (e) => e === B,
		isValidNot0: (e) => !d.is0(e) && d.isValid(e),
		isOdd: (e) => (e & V) === V,
		neg: (t) => U(-t, e),
		eql: (e, t) => e === t,
		sqr: (t) => U(t * t, e),
		add: (t, n) => U(t + n, e),
		sub: (t, n) => U(t - n, e),
		mul: (t, n) => U(t * n, e),
		pow: (e, t) => Ve(d, e, t),
		div: (t, n) => U(t * Me(n, e), e),
		sqrN: (e) => e * e,
		addN: (e, t) => e + t,
		subN: (e, t) => e - t,
		mulN: (e, t) => e * t,
		inv: (t) => Me(t, e),
		sqrt: a || ((t) => (u ||= Re(e), u(d, t))),
		toBytes: (e) => n ? _e(e, l) : ge(e, l),
		fromBytes: (t, r = !0) => {
			if (s) {
				if (!s.includes(t.length) || t.length > l) throw Error("Field.fromBytes: expected " + s + " bytes, got " + t.length);
				let e = new Uint8Array(l);
				e.set(t, n ? 0 : e.length - t.length), t = e;
			}
			if (t.length !== l) throw Error("Field.fromBytes: expected " + l + " bytes, got " + t.length);
			let i = n ? he(t) : L(t);
			if (o && (i = U(i, e)), !r && !d.isValid(i)) throw Error("invalid field element: outside of range 0..ORDER");
			return i;
		},
		invertBatch: (e) => He(d, e),
		cmov: (e, t, n) => n ? t : e
	});
	return Object.freeze(d);
}
function Ge(e) {
	if (typeof e != "bigint") throw Error("field order must be bigint");
	let t = e.toString(2).length;
	return Math.ceil(t / 8);
}
function Ke(e) {
	let t = Ge(e);
	return t + Math.ceil(t / 2);
}
function qe(e, t, n = !1) {
	let r = e.length, i = Ge(t), a = Ke(t);
	if (r < 16 || r < a || r > 1024) throw Error("expected " + a + "-1024 bytes of input, got " + r);
	let o = U(n ? he(e) : L(e), t - V) + V;
	return n ? _e(o, i) : ge(o, i);
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@1.9.7/node_modules/@noble/curves/esm/abstract/curve.js
var K = BigInt(0), q = BigInt(1);
function J(e, t) {
	let n = t.negate();
	return e ? n : t;
}
function Je(e, t) {
	let n = He(e.Fp, t.map((e) => e.Z));
	return t.map((t, r) => e.fromAffine(t.toAffine(n[r])));
}
function Ye(e, t) {
	if (!Number.isSafeInteger(e) || e <= 0 || e > t) throw Error("invalid window size, expected [1.." + t + "], got W=" + e);
}
function Xe(e, t) {
	Ye(e, t);
	let n = Math.ceil(t / e) + 1, r = 2 ** (e - 1), i = 2 ** e;
	return {
		windows: n,
		windowSize: r,
		mask: z(e),
		maxNumber: i,
		shiftBy: BigInt(e)
	};
}
function Ze(e, t, n) {
	let { windowSize: r, mask: i, maxNumber: a, shiftBy: o } = n, s = Number(e & i), c = e >> o;
	s > r && (s -= a, c += q);
	let l = t * r, u = l + Math.abs(s) - 1, d = s === 0, f = s < 0, p = t % 2 != 0;
	return {
		nextN: c,
		offset: u,
		isZero: d,
		isNeg: f,
		isNegF: p,
		offsetF: l
	};
}
function Qe(e, t) {
	if (!Array.isArray(e)) throw Error("array expected");
	e.forEach((e, n) => {
		if (!(e instanceof t)) throw Error("invalid point at index " + n);
	});
}
function $e(e, t) {
	if (!Array.isArray(e)) throw Error("array of scalars expected");
	e.forEach((e, n) => {
		if (!t.isValid(e)) throw Error("invalid scalar at index " + n);
	});
}
var et = /* @__PURE__ */ new WeakMap(), tt = /* @__PURE__ */ new WeakMap();
function nt(e) {
	return tt.get(e) || 1;
}
function rt(e) {
	if (e !== K) throw Error("invalid wNAF");
}
var it = class {
	constructor(e, t) {
		this.BASE = e.BASE, this.ZERO = e.ZERO, this.Fn = e.Fn, this.bits = t;
	}
	_unsafeLadder(e, t, n = this.ZERO) {
		let r = e;
		for (; t > K;) t & q && (n = n.add(r)), r = r.double(), t >>= q;
		return n;
	}
	precomputeWindow(e, t) {
		let { windows: n, windowSize: r } = Xe(t, this.bits), i = [], a = e, o = a;
		for (let e = 0; e < n; e++) {
			o = a, i.push(o);
			for (let e = 1; e < r; e++) o = o.add(a), i.push(o);
			a = o.double();
		}
		return i;
	}
	wNAF(e, t, n) {
		if (!this.Fn.isValid(n)) throw Error("invalid scalar");
		let r = this.ZERO, i = this.BASE, a = Xe(e, this.bits);
		for (let e = 0; e < a.windows; e++) {
			let { nextN: o, offset: s, isZero: c, isNeg: l, isNegF: u, offsetF: d } = Ze(n, e, a);
			n = o, c ? i = i.add(J(u, t[d])) : r = r.add(J(l, t[s]));
		}
		return rt(n), {
			p: r,
			f: i
		};
	}
	wNAFUnsafe(e, t, n, r = this.ZERO) {
		let i = Xe(e, this.bits);
		for (let e = 0; e < i.windows && n !== K; e++) {
			let { nextN: a, offset: o, isZero: s, isNeg: c } = Ze(n, e, i);
			if (n = a, !s) {
				let e = t[o];
				r = r.add(c ? e.negate() : e);
			}
		}
		return rt(n), r;
	}
	getPrecomputes(e, t, n) {
		let r = et.get(t);
		return r || (r = this.precomputeWindow(t, e), e !== 1 && (typeof n == "function" && (r = n(r)), et.set(t, r))), r;
	}
	cached(e, t, n) {
		let r = nt(e);
		return this.wNAF(r, this.getPrecomputes(r, e, n), t);
	}
	unsafe(e, t, n, r) {
		let i = nt(e);
		return i === 1 ? this._unsafeLadder(e, t, r) : this.wNAFUnsafe(i, this.getPrecomputes(i, e, n), t, r);
	}
	createCache(e, t) {
		Ye(t, this.bits), tt.set(e, t), et.delete(e);
	}
	hasCache(e) {
		return nt(e) !== 1;
	}
};
function at(e, t, n, r) {
	let i = t, a = e.ZERO, o = e.ZERO;
	for (; n > K || r > K;) n & q && (a = a.add(i)), r & q && (o = o.add(i)), i = i.double(), n >>= q, r >>= q;
	return {
		p1: a,
		p2: o
	};
}
function ot(e, t, n, r) {
	Qe(n, e), $e(r, t);
	let i = n.length, a = r.length;
	if (i !== a) throw Error("arrays of points and scalars must have equal length");
	let o = e.ZERO, s = xe(BigInt(i)), c = 1;
	s > 12 ? c = s - 3 : s > 4 ? c = s - 2 : s > 0 && (c = 2);
	let l = z(c), u = Array(Number(l) + 1).fill(o), d = Math.floor((t.BITS - 1) / c) * c, f = o;
	for (let e = d; e >= 0; e -= c) {
		u.fill(o);
		for (let t = 0; t < a; t++) {
			let i = r[t], a = Number(i >> BigInt(e) & l);
			u[a] = u[a].add(n[t]);
		}
		let t = o;
		for (let e = u.length - 1, n = o; e > 0; e--) n = n.add(u[e]), t = t.add(n);
		if (f = f.add(t), e !== 0) for (let e = 0; e < c; e++) f = f.double();
	}
	return f;
}
function st(e, t, n) {
	if (t) {
		if (t.ORDER !== e) throw Error("Field.ORDER must match order: Fp == p, Fn == n");
		return Be(t), t;
	}
	return G(e, { isLE: n });
}
function ct(e, t, n = {}, r) {
	if (r === void 0 && (r = e === "edwards"), !t || typeof t != "object") throw Error(`expected valid ${e} CURVE object`);
	for (let e of [
		"p",
		"n",
		"h"
	]) {
		let n = t[e];
		if (!(typeof n == "bigint" && n > K)) throw Error(`CURVE.${e} must be positive bigint`);
	}
	let i = st(t.p, n.Fp, r), a = st(t.n, n.Fn, r), o = [
		"Gx",
		"Gy",
		"a",
		e === "weierstrass" ? "b" : "d"
	];
	for (let e of o) if (!i.isValid(t[e])) throw Error(`CURVE.${e} must be valid field element of CURVE.Fp`);
	return t = Object.freeze(Object.assign({}, t)), {
		CURVE: t,
		Fp: i,
		Fn: a
	};
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@1.9.7/node_modules/@noble/curves/esm/abstract/weierstrass.js
var lt = (e, t) => (e + (e >= 0 ? t : -t) / pt) / t;
function ut(e, t, n) {
	let [[r, i], [a, o]] = t, s = lt(o * e, n), c = lt(-i * e, n), l = e - s * r - c * a, u = -s * i - c * o, d = l < X, f = u < X;
	d && (l = -l), f && (u = -u);
	let p = z(Math.ceil(xe(n) / 2)) + Z;
	if (l < X || l >= p || u < X || u >= p) throw Error("splitScalar (endomorphism): failed, k=" + e);
	return {
		k1neg: d,
		k1: l,
		k2neg: f,
		k2: u
	};
}
function dt(e) {
	if (![
		"compact",
		"recovered",
		"der"
	].includes(e)) throw Error("Signature format must be \"compact\", \"recovered\", or \"der\"");
	return e;
}
function ft(e, t) {
	let n = {};
	for (let r of Object.keys(t)) n[r] = e[r] === void 0 ? t[r] : e[r];
	return P(n.lowS, "lowS"), P(n.prehash, "prehash"), n.format !== void 0 && dt(n.format), n;
}
var Y = {
	Err: class extends Error {
		constructor(e = "") {
			super(e);
		}
	},
	_tlv: {
		encode: (e, t) => {
			let { Err: n } = Y;
			if (e < 0 || e > 256) throw new n("tlv.encode: wrong tag");
			if (t.length & 1) throw new n("tlv.encode: unpadded data");
			let r = t.length / 2, i = I(r);
			if (i.length / 2 & 128) throw new n("tlv.encode: long form length too big");
			let a = r > 127 ? I(i.length / 2 | 128) : "";
			return I(e) + a + i + t;
		},
		decode(e, t) {
			let { Err: n } = Y, r = 0;
			if (e < 0 || e > 256) throw new n("tlv.encode: wrong tag");
			if (t.length < 2 || t[r++] !== e) throw new n("tlv.decode: wrong tlv");
			let i = t[r++], a = !!(i & 128), o = 0;
			if (!a) o = i;
			else {
				let e = i & 127;
				if (!e) throw new n("tlv.decode(long): indefinite length not supported");
				if (e > 4) throw new n("tlv.decode(long): byte length is too big");
				let a = t.subarray(r, r + e);
				if (a.length !== e) throw new n("tlv.decode: length bytes not complete");
				if (a[0] === 0) throw new n("tlv.decode(long): zero leftmost byte");
				for (let e of a) o = o << 8 | e;
				if (r += e, o < 128) throw new n("tlv.decode(long): not minimal encoding");
			}
			let s = t.subarray(r, r + o);
			if (s.length !== o) throw new n("tlv.decode: wrong value length");
			return {
				v: s,
				l: t.subarray(r + o)
			};
		}
	},
	_int: {
		encode(e) {
			let { Err: t } = Y;
			if (e < X) throw new t("integer: negative integers are not allowed");
			let n = I(e);
			if (Number.parseInt(n[0], 16) & 8 && (n = "00" + n), n.length & 1) throw new t("unexpected DER parsing assertion: unpadded hex");
			return n;
		},
		decode(e) {
			let { Err: t } = Y;
			if (e[0] & 128) throw new t("invalid signature integer: negative");
			if (e[0] === 0 && !(e[1] & 128)) throw new t("invalid signature integer: unnecessary leading zero");
			return L(e);
		}
	},
	toSig(e) {
		let { Err: t, _int: n, _tlv: r } = Y, i = R("signature", e), { v: a, l: o } = r.decode(48, i);
		if (o.length) throw new t("invalid signature: left bytes after parsing");
		let { v: s, l: c } = r.decode(2, a), { v: l, l: u } = r.decode(2, c);
		if (u.length) throw new t("invalid signature: left bytes after parsing");
		return {
			r: n.decode(s),
			s: n.decode(l)
		};
	},
	hexFromSig(e) {
		let { _tlv: t, _int: n } = Y, r = t.encode(2, n.encode(e.r)) + t.encode(2, n.encode(e.s));
		return t.encode(48, r);
	}
}, X = BigInt(0), Z = BigInt(1), pt = BigInt(2), mt = BigInt(3), ht = BigInt(4);
function Q(e, t) {
	let { BYTES: n } = e, r;
	if (typeof t == "bigint") r = t;
	else {
		let i = R("private key", t);
		try {
			r = e.fromBytes(i);
		} catch {
			throw Error(`invalid private key: expected ui8a of size ${n}, got ${typeof t}`);
		}
	}
	if (!e.isValidNot0(r)) throw Error("invalid private key: out of range [1..N-1]");
	return r;
}
function gt(e, t = {}) {
	let n = ct("weierstrass", e, t), { Fp: r, Fn: i } = n, a = n.CURVE, { h: o, n: s } = a;
	Ce(t, {}, {
		allowInfinityPoint: "boolean",
		clearCofactor: "function",
		isTorsionFree: "function",
		fromBytes: "function",
		toBytes: "function",
		endo: "object",
		wrapPrivateKey: "boolean"
	});
	let { endo: c } = t;
	if (c && (!r.is0(a.a) || typeof c.beta != "bigint" || !Array.isArray(c.basises))) throw Error("invalid endo: expected \"beta\": bigint and \"basises\": array");
	let l = vt(r, i);
	function u() {
		if (!r.isOdd) throw Error("compression is not supported: Field does not have .isOdd()");
	}
	function d(e, t, n) {
		let { x: i, y: a } = t.toAffine(), o = r.toBytes(i);
		return P(n, "isCompressed"), n ? (u(), C(_t(!r.isOdd(a)), o)) : C(Uint8Array.of(4), o, r.toBytes(a));
	}
	function f(e) {
		F(e, void 0, "Point");
		let { publicKey: t, publicKeyUncompressed: n } = l, i = e.length, a = e[0], o = e.subarray(1);
		if (i === t && (a === 2 || a === 3)) {
			let e = r.fromBytes(o);
			if (!r.isValid(e)) throw Error("bad point: is not on curve, wrong x");
			let t = h(e), n;
			try {
				n = r.sqrt(t);
			} catch (e) {
				let t = e instanceof Error ? ": " + e.message : "";
				throw Error("bad point: is not on curve, sqrt error" + t);
			}
			u();
			let i = r.isOdd(n);
			return (a & 1) == 1 !== i && (n = r.neg(n)), {
				x: e,
				y: n
			};
		}
		if (i === n && a === 4) {
			let e = r.BYTES, t = r.fromBytes(o.subarray(0, e)), n = r.fromBytes(o.subarray(e, e * 2));
			if (!g(t, n)) throw Error("bad point: is not on curve");
			return {
				x: t,
				y: n
			};
		}
		throw Error(`bad point: got length ${i}, expected compressed=${t} or uncompressed=${n}`);
	}
	let p = t.toBytes || d, m = t.fromBytes || f;
	function h(e) {
		let t = r.sqr(e), n = r.mul(t, e);
		return r.add(r.add(n, r.mul(e, a.a)), a.b);
	}
	function g(e, t) {
		let n = r.sqr(t), i = h(e);
		return r.eql(n, i);
	}
	if (!g(a.Gx, a.Gy)) throw Error("bad curve params: generator point");
	let v = r.mul(r.pow(a.a, mt), ht), y = r.mul(r.sqr(a.b), BigInt(27));
	if (r.is0(r.add(v, y))) throw Error("bad curve params: a or b");
	function b(e, t, n = !1) {
		if (!r.isValid(t) || n && r.is0(t)) throw Error(`bad point coordinate ${e}`);
		return t;
	}
	function x(e) {
		if (!(e instanceof D)) throw Error("ProjectivePoint expected");
	}
	function S(e) {
		if (!c || !c.basises) throw Error("no endo");
		return ut(e, c.basises, i.ORDER);
	}
	let w = we((e, t) => {
		let { X: n, Y: i, Z: a } = e;
		if (r.eql(a, r.ONE)) return {
			x: n,
			y: i
		};
		let o = e.is0();
		t ??= o ? r.ONE : r.inv(a);
		let s = r.mul(n, t), c = r.mul(i, t), l = r.mul(a, t);
		if (o) return {
			x: r.ZERO,
			y: r.ZERO
		};
		if (!r.eql(l, r.ONE)) throw Error("invZ was invalid");
		return {
			x: s,
			y: c
		};
	}), T = we((e) => {
		if (e.is0()) {
			if (t.allowInfinityPoint && !r.is0(e.Y)) return;
			throw Error("bad point: ZERO");
		}
		let { x: n, y: i } = e.toAffine();
		if (!r.isValid(n) || !r.isValid(i)) throw Error("bad point: x or y not field elements");
		if (!g(n, i)) throw Error("bad point: equation left != right");
		if (!e.isTorsionFree()) throw Error("bad point: not in prime-order subgroup");
		return !0;
	});
	function E(e, t, n, i, a) {
		return n = new D(r.mul(n.X, e), n.Y, n.Z), t = J(i, t), n = J(a, n), t.add(n);
	}
	class D {
		constructor(e, t, n) {
			this.X = b("x", e), this.Y = b("y", t, !0), this.Z = b("z", n), Object.freeze(this);
		}
		static CURVE() {
			return a;
		}
		static fromAffine(e) {
			let { x: t, y: n } = e || {};
			if (!e || !r.isValid(t) || !r.isValid(n)) throw Error("invalid affine point");
			if (e instanceof D) throw Error("projective point not allowed");
			return r.is0(t) && r.is0(n) ? D.ZERO : new D(t, n, r.ONE);
		}
		static fromBytes(e) {
			let t = D.fromAffine(m(F(e, void 0, "point")));
			return t.assertValidity(), t;
		}
		static fromHex(e) {
			return D.fromBytes(R("pointHex", e));
		}
		get x() {
			return this.toAffine().x;
		}
		get y() {
			return this.toAffine().y;
		}
		precompute(e = 8, t = !0) {
			return k.createCache(this, e), t || this.multiply(mt), this;
		}
		assertValidity() {
			T(this);
		}
		hasEvenY() {
			let { y: e } = this.toAffine();
			if (!r.isOdd) throw Error("Field doesn't support isOdd");
			return !r.isOdd(e);
		}
		equals(e) {
			x(e);
			let { X: t, Y: n, Z: i } = this, { X: a, Y: o, Z: s } = e, c = r.eql(r.mul(t, s), r.mul(a, i)), l = r.eql(r.mul(n, s), r.mul(o, i));
			return c && l;
		}
		negate() {
			return new D(this.X, r.neg(this.Y), this.Z);
		}
		double() {
			let { a: e, b: t } = a, n = r.mul(t, mt), { X: i, Y: o, Z: s } = this, c = r.ZERO, l = r.ZERO, u = r.ZERO, d = r.mul(i, i), f = r.mul(o, o), p = r.mul(s, s), m = r.mul(i, o);
			return m = r.add(m, m), u = r.mul(i, s), u = r.add(u, u), c = r.mul(e, u), l = r.mul(n, p), l = r.add(c, l), c = r.sub(f, l), l = r.add(f, l), l = r.mul(c, l), c = r.mul(m, c), u = r.mul(n, u), p = r.mul(e, p), m = r.sub(d, p), m = r.mul(e, m), m = r.add(m, u), u = r.add(d, d), d = r.add(u, d), d = r.add(d, p), d = r.mul(d, m), l = r.add(l, d), p = r.mul(o, s), p = r.add(p, p), d = r.mul(p, m), c = r.sub(c, d), u = r.mul(p, f), u = r.add(u, u), u = r.add(u, u), new D(c, l, u);
		}
		add(e) {
			x(e);
			let { X: t, Y: n, Z: i } = this, { X: o, Y: s, Z: c } = e, l = r.ZERO, u = r.ZERO, d = r.ZERO, f = a.a, p = r.mul(a.b, mt), m = r.mul(t, o), h = r.mul(n, s), g = r.mul(i, c), _ = r.add(t, n), v = r.add(o, s);
			_ = r.mul(_, v), v = r.add(m, h), _ = r.sub(_, v), v = r.add(t, i);
			let y = r.add(o, c);
			return v = r.mul(v, y), y = r.add(m, g), v = r.sub(v, y), y = r.add(n, i), l = r.add(s, c), y = r.mul(y, l), l = r.add(h, g), y = r.sub(y, l), d = r.mul(f, v), l = r.mul(p, g), d = r.add(l, d), l = r.sub(h, d), d = r.add(h, d), u = r.mul(l, d), h = r.add(m, m), h = r.add(h, m), g = r.mul(f, g), v = r.mul(p, v), h = r.add(h, g), g = r.sub(m, g), g = r.mul(f, g), v = r.add(v, g), m = r.mul(h, v), u = r.add(u, m), m = r.mul(y, v), l = r.mul(_, l), l = r.sub(l, m), m = r.mul(_, h), d = r.mul(y, d), d = r.add(d, m), new D(l, u, d);
		}
		subtract(e) {
			return this.add(e.negate());
		}
		is0() {
			return this.equals(D.ZERO);
		}
		multiply(e) {
			let { endo: n } = t;
			if (!i.isValidNot0(e)) throw Error("invalid scalar: out of range");
			let r, a, o = (e) => k.cached(this, e, (e) => Je(D, e));
			if (n) {
				let { k1neg: t, k1: i, k2neg: s, k2: c } = S(e), { p: l, f: u } = o(i), { p: d, f } = o(c);
				a = u.add(f), r = E(n.beta, l, d, t, s);
			} else {
				let { p: t, f: n } = o(e);
				r = t, a = n;
			}
			return Je(D, [r, a])[0];
		}
		multiplyUnsafe(e) {
			let { endo: n } = t, r = this;
			if (!i.isValid(e)) throw Error("invalid scalar: out of range");
			if (e === X || r.is0()) return D.ZERO;
			if (e === Z) return r;
			if (k.hasCache(this)) return this.multiply(e);
			if (n) {
				let { k1neg: t, k1: i, k2neg: a, k2: o } = S(e), { p1: s, p2: c } = at(D, r, i, o);
				return E(n.beta, s, c, t, a);
			}
			return k.unsafe(r, e);
		}
		multiplyAndAddUnsafe(e, t, n) {
			let r = this.multiplyUnsafe(t).add(e.multiplyUnsafe(n));
			return r.is0() ? void 0 : r;
		}
		toAffine(e) {
			return w(this, e);
		}
		isTorsionFree() {
			let { isTorsionFree: e } = t;
			return o === Z ? !0 : e ? e(D, this) : k.unsafe(this, s).is0();
		}
		clearCofactor() {
			let { clearCofactor: e } = t;
			return o === Z ? this : e ? e(D, this) : this.multiplyUnsafe(o);
		}
		isSmallOrder() {
			return this.multiplyUnsafe(o).is0();
		}
		toBytes(e = !0) {
			return P(e, "isCompressed"), this.assertValidity(), p(D, this, e);
		}
		toHex(e = !0) {
			return _(this.toBytes(e));
		}
		toString() {
			return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
		}
		get px() {
			return this.X;
		}
		get py() {
			return this.X;
		}
		get pz() {
			return this.Z;
		}
		toRawBytes(e = !0) {
			return this.toBytes(e);
		}
		_setWindowSize(e) {
			this.precompute(e);
		}
		static normalizeZ(e) {
			return Je(D, e);
		}
		static msm(e, t) {
			return ot(D, i, e, t);
		}
		static fromPrivateKey(e) {
			return D.BASE.multiply(Q(i, e));
		}
	}
	D.BASE = new D(a.Gx, a.Gy, r.ONE), D.ZERO = new D(r.ZERO, r.ONE, r.ZERO), D.Fp = r, D.Fn = i;
	let O = i.BITS, k = new it(D, t.endo ? Math.ceil(O / 2) : O);
	return D.BASE.precompute(8), D;
}
function _t(e) {
	return Uint8Array.of(e ? 2 : 3);
}
function vt(e, t) {
	return {
		secretKey: t.BYTES,
		publicKey: 1 + e.BYTES,
		publicKeyUncompressed: 1 + 2 * e.BYTES,
		publicKeyHasPrefix: !0,
		signature: 2 * t.BYTES
	};
}
function yt(e, t = {}) {
	let { Fn: n } = e, r = t.randomBytes || E, i = Object.assign(vt(e.Fp, n), { seed: Ke(n.ORDER) });
	function a(e) {
		try {
			return !!Q(n, e);
		} catch {
			return !1;
		}
	}
	function o(t, n) {
		let { publicKey: r, publicKeyUncompressed: a } = i;
		try {
			let i = t.length;
			return n === !0 && i !== r || n === !1 && i !== a ? !1 : !!e.fromBytes(t);
		} catch {
			return !1;
		}
	}
	function s(e = r(i.seed)) {
		return qe(F(e, i.seed, "seed"), n.ORDER);
	}
	function c(t, r = !0) {
		return e.BASE.multiply(Q(n, t)).toBytes(r);
	}
	function l(e) {
		let t = s(e);
		return {
			secretKey: t,
			publicKey: c(t)
		};
	}
	function u(t) {
		if (typeof t == "bigint") return !1;
		if (t instanceof e) return !0;
		let { secretKey: r, publicKey: a, publicKeyUncompressed: o } = i;
		if (n.allowedLengths || r === a) return;
		let s = R("key", t).length;
		return s === a || s === o;
	}
	function d(t, r, i = !0) {
		if (u(t) === !0) throw Error("first arg must be private key");
		if (u(r) === !1) throw Error("second arg must be public key");
		let a = Q(n, t);
		return e.fromHex(r).multiply(a).toBytes(i);
	}
	return Object.freeze({
		getPublicKey: c,
		getSharedSecret: d,
		keygen: l,
		Point: e,
		utils: {
			isValidSecretKey: a,
			isValidPublicKey: o,
			randomSecretKey: s,
			isValidPrivateKey: a,
			randomPrivateKey: s,
			normPrivateKeyToScalar: (e) => Q(n, e),
			precompute(t = 8, n = e.BASE) {
				return n.precompute(t, !1);
			}
		},
		lengths: i
	});
}
function bt(e, n, r = {}) {
	i(n), Ce(r, {}, {
		hmac: "function",
		lowS: "boolean",
		randomBytes: "function",
		bits2int: "function",
		bits2int_modN: "function"
	});
	let a = r.randomBytes || E, o = r.hmac || ((e, ...t) => de(n, e, C(...t))), { Fp: s, Fn: c } = e, { ORDER: l, BITS: u } = c, { keygen: d, getPublicKey: f, getSharedSecret: p, utils: m, lengths: h } = yt(e, r), g = {
		prehash: !1,
		lowS: typeof r.lowS == "boolean" && r.lowS,
		format: void 0,
		extraEntropy: !1
	}, v = "compact";
	function y(e) {
		return e > l >> Z;
	}
	function x(e, t) {
		if (!c.isValidNot0(t)) throw Error(`invalid signature ${e}: out of range 1..Point.Fn.ORDER`);
		return t;
	}
	function S(e, t) {
		dt(t);
		let n = h.signature;
		return F(e, t === "compact" ? n : t === "recovered" ? n + 1 : void 0, `${t} signature`);
	}
	class w {
		constructor(e, t, n) {
			this.r = x("r", e), this.s = x("s", t), n != null && (this.recovery = n), Object.freeze(this);
		}
		static fromBytes(e, t = v) {
			S(e, t);
			let n;
			if (t === "der") {
				let { r: t, s: n } = Y.toSig(F(e));
				return new w(t, n);
			}
			t === "recovered" && (n = e[0], t = "compact", e = e.subarray(1));
			let r = c.BYTES, i = e.subarray(0, r), a = e.subarray(r, r * 2);
			return new w(c.fromBytes(i), c.fromBytes(a), n);
		}
		static fromHex(e, t) {
			return this.fromBytes(b(e), t);
		}
		addRecoveryBit(e) {
			return new w(this.r, this.s, e);
		}
		recoverPublicKey(t) {
			let n = s.ORDER, { r, s: i, recovery: a } = this;
			if (a == null || ![
				0,
				1,
				2,
				3
			].includes(a)) throw Error("recovery id invalid");
			if (l * pt < n && a > 1) throw Error("recovery id is ambiguous for h>1 curve");
			let o = a === 2 || a === 3 ? r + l : r;
			if (!s.isValid(o)) throw Error("recovery id 2 or 3 invalid");
			let u = s.toBytes(o), d = e.fromBytes(C(_t(!(a & 1)), u)), f = c.inv(o), p = D(R("msgHash", t)), m = c.create(-p * f), h = c.create(i * f), g = e.BASE.multiplyUnsafe(m).add(d.multiplyUnsafe(h));
			if (g.is0()) throw Error("point at infinify");
			return g.assertValidity(), g;
		}
		hasHighS() {
			return y(this.s);
		}
		toBytes(e = v) {
			if (dt(e), e === "der") return b(Y.hexFromSig(this));
			let t = c.toBytes(this.r), n = c.toBytes(this.s);
			if (e === "recovered") {
				if (this.recovery == null) throw Error("recovery bit must be present");
				return C(Uint8Array.of(this.recovery), t, n);
			}
			return C(t, n);
		}
		toHex(e) {
			return _(this.toBytes(e));
		}
		assertValidity() {}
		static fromCompact(e) {
			return w.fromBytes(R("sig", e), "compact");
		}
		static fromDER(e) {
			return w.fromBytes(R("sig", e), "der");
		}
		normalizeS() {
			return this.hasHighS() ? new w(this.r, c.neg(this.s), this.recovery) : this;
		}
		toDERRawBytes() {
			return this.toBytes("der");
		}
		toDERHex() {
			return _(this.toBytes("der"));
		}
		toCompactRawBytes() {
			return this.toBytes("compact");
		}
		toCompactHex() {
			return _(this.toBytes("compact"));
		}
	}
	let T = r.bits2int || function(e) {
		if (e.length > 8192) throw Error("input is too large");
		let t = L(e), n = e.length * 8 - u;
		return n > 0 ? t >> BigInt(n) : t;
	}, D = r.bits2int_modN || function(e) {
		return c.create(T(e));
	}, O = z(u);
	function k(e) {
		return be("num < 2^" + u, e, X, O), c.toBytes(e);
	}
	function A(e, t) {
		return F(e, void 0, "message"), t ? F(n(e), void 0, "prehashed message") : e;
	}
	function j(t, n, r) {
		if (["recovered", "canonical"].some((e) => e in r)) throw Error("sign() legacy options not supported");
		let { lowS: i, prehash: o, extraEntropy: s } = ft(r, g);
		t = A(t, o);
		let l = D(t), u = Q(c, n), d = [k(u), k(l)];
		if (s != null && s !== !1) {
			let e = s === !0 ? a(h.secretKey) : s;
			d.push(R("extraEntropy", e));
		}
		let f = C(...d), p = l;
		function m(t) {
			let n = T(t);
			if (!c.isValidNot0(n)) return;
			let r = c.inv(n), a = e.BASE.multiply(n).toAffine(), o = c.create(a.x);
			if (o === X) return;
			let s = c.create(r * c.create(p + o * u));
			if (s === X) return;
			let l = (a.x === o ? 0 : 2) | Number(a.y & Z), d = s;
			return i && y(s) && (d = c.neg(s), l ^= 1), new w(o, d, l);
		}
		return {
			seed: f,
			k2sig: m
		};
	}
	function M(e, t, r = {}) {
		e = R("message", e);
		let { seed: i, k2sig: a } = j(e, t, r);
		return Se(n.outputLen, c.BYTES, o)(i, a);
	}
	function ee(e) {
		let n, r = typeof e == "string" || t(e), i = !r && typeof e == "object" && !!e && typeof e.r == "bigint" && typeof e.s == "bigint";
		if (!r && !i) throw Error("invalid signature, expected Uint8Array, hex string or Signature instance");
		if (i) n = new w(e.r, e.s);
		else if (r) {
			try {
				n = w.fromBytes(R("sig", e), "der");
			} catch (e) {
				if (!(e instanceof Y.Err)) throw e;
			}
			if (!n) try {
				n = w.fromBytes(R("sig", e), "compact");
			} catch {
				return !1;
			}
		}
		return n || !1;
	}
	function te(t, n, r, i = {}) {
		let { lowS: a, prehash: o, format: s } = ft(i, g);
		if (r = R("publicKey", r), n = A(R("message", n), o), "strict" in i) throw Error("options.strict was renamed to lowS");
		let l = s === void 0 ? ee(t) : w.fromBytes(R("sig", t), s);
		if (l === !1) return !1;
		try {
			let t = e.fromBytes(r);
			if (a && l.hasHighS()) return !1;
			let { r: i, s: o } = l, s = D(n), u = c.inv(o), d = c.create(s * u), f = c.create(i * u), p = e.BASE.multiplyUnsafe(d).add(t.multiplyUnsafe(f));
			return !p.is0() && c.create(p.x) === i;
		} catch {
			return !1;
		}
	}
	function ne(e, t, n = {}) {
		let { prehash: r } = ft(n, g);
		return t = A(t, r), w.fromBytes(e, "recovered").recoverPublicKey(t).toBytes();
	}
	return Object.freeze({
		keygen: d,
		getPublicKey: f,
		getSharedSecret: p,
		utils: m,
		lengths: h,
		Point: e,
		sign: M,
		verify: te,
		recoverPublicKey: ne,
		Signature: w,
		hash: n
	});
}
function xt(e) {
	let t = {
		a: e.a,
		b: e.b,
		p: e.Fp.ORDER,
		n: e.n,
		h: e.h,
		Gx: e.Gx,
		Gy: e.Gy
	}, n = e.Fp, r = e.allowedPrivateKeyLengths ? Array.from(new Set(e.allowedPrivateKeyLengths.map((e) => Math.ceil(e / 2)))) : void 0;
	return {
		CURVE: t,
		curveOpts: {
			Fp: n,
			Fn: G(t.n, {
				BITS: e.nBitLength,
				allowedLengths: r,
				modFromBytes: e.wrapPrivateKey
			}),
			allowInfinityPoint: e.allowInfinityPoint,
			endo: e.endo,
			isTorsionFree: e.isTorsionFree,
			clearCofactor: e.clearCofactor,
			fromBytes: e.fromBytes,
			toBytes: e.toBytes
		}
	};
}
function St(e) {
	let { CURVE: t, curveOpts: n } = xt(e), r = {
		hmac: e.hmac,
		randomBytes: e.randomBytes,
		lowS: e.lowS,
		bits2int: e.bits2int,
		bits2int_modN: e.bits2int_modN
	};
	return {
		CURVE: t,
		curveOpts: n,
		hash: e.hash,
		ecdsaOpts: r
	};
}
function Ct(e, t) {
	let n = t.Point;
	return Object.assign({}, t, {
		ProjectivePoint: n,
		CURVE: Object.assign({}, e, We(n.Fn.ORDER, n.Fn.BITS))
	});
}
function wt(e) {
	let { CURVE: t, curveOpts: n, hash: r, ecdsaOpts: i } = St(e);
	return Ct(e, bt(gt(t, n), r, i));
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@1.9.7/node_modules/@noble/curves/esm/_shortw_utils.js
function Tt(e, t) {
	let n = (t) => wt({
		...e,
		hash: t
	});
	return {
		...n(t),
		create: n
	};
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@1.9.7/node_modules/@noble/curves/esm/secp256k1.js
var Et = {
	p: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
	n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
	h: BigInt(1),
	a: BigInt(0),
	b: BigInt(7),
	Gx: BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),
	Gy: BigInt("0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8")
}, Dt = {
	beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
	basises: [[BigInt("0x3086d221a7d46bcde86c90e49284eb15"), -BigInt("0xe4437ed6010e88286f547fa90abfe4c3")], [BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), BigInt("0x3086d221a7d46bcde86c90e49284eb15")]]
}, Ot = /* @__PURE__ */ BigInt(2);
function kt(e) {
	let t = Et.p, n = BigInt(3), r = BigInt(6), i = BigInt(11), a = BigInt(22), o = BigInt(23), s = BigInt(44), c = BigInt(88), l = e * e * e % t, u = l * l * e % t, d = W(W(W(u, n, t) * u % t, n, t) * u % t, Ot, t) * l % t, f = W(d, i, t) * d % t, p = W(f, a, t) * f % t, m = W(p, s, t) * p % t, h = W(W(W(W(W(W(m, c, t) * m % t, s, t) * p % t, n, t) * u % t, o, t) * f % t, r, t) * l % t, Ot, t);
	if (!At.eql(At.sqr(h), e)) throw Error("Cannot find square root");
	return h;
}
var At = G(Et.p, { sqrt: kt }), jt = Tt({
	...Et,
	Fp: At,
	lowS: !0,
	endo: Dt
}, le), Mt = BigInt(0), $ = BigInt(1), Nt = BigInt(2), Pt = BigInt(7), Ft = BigInt(256), It = BigInt(113), Lt = [], Rt = [], zt = [];
for (let e = 0, t = $, n = 1, r = 0; e < 24; e++) {
	[n, r] = [r, (2 * n + 3 * r) % 5], Lt.push(2 * (5 * r + n)), Rt.push((e + 1) * (e + 2) / 2 % 64);
	let i = Mt;
	for (let e = 0; e < 7; e++) t = (t << $ ^ (t >> Pt) * It) % Ft, t & Nt && (i ^= $ << ($ << /* @__PURE__ */ BigInt(e)) - $);
	zt.push(i);
}
var Bt = ne(zt, !0), Vt = Bt[0], Ht = Bt[1], Ut = (e, t, n) => n > 32 ? ae(e, t, n) : re(e, t, n), Wt = (e, t, n) => n > 32 ? oe(e, t, n) : ie(e, t, n);
function Gt(e, t = 24) {
	let n = /* @__PURE__ */ new Uint32Array(10);
	for (let r = 24 - t; r < 24; r++) {
		for (let t = 0; t < 10; t++) n[t] = e[t] ^ e[t + 10] ^ e[t + 20] ^ e[t + 30] ^ e[t + 40];
		for (let t = 0; t < 10; t += 2) {
			let r = (t + 8) % 10, i = (t + 2) % 10, a = n[i], o = n[i + 1], s = Ut(a, o, 1) ^ n[r], c = Wt(a, o, 1) ^ n[r + 1];
			for (let n = 0; n < 50; n += 10) e[t + n] ^= s, e[t + n + 1] ^= c;
		}
		let t = e[2], i = e[3];
		for (let n = 0; n < 24; n++) {
			let r = Rt[n], a = Ut(t, i, r), o = Wt(t, i, r), s = Lt[n];
			t = e[s], i = e[s + 1], e[s] = a, e[s + 1] = o;
		}
		for (let t = 0; t < 50; t += 10) {
			for (let r = 0; r < 10; r++) n[r] = e[t + r];
			for (let r = 0; r < 10; r++) e[t + r] ^= ~n[(r + 2) % 10] & n[(r + 4) % 10];
		}
		e[0] ^= Vt[r], e[1] ^= Ht[r];
	}
	c(n);
}
var Kt = class e extends w {
	constructor(e, t, r, i = !1, a = 24) {
		if (super(), this.pos = 0, this.posOut = 0, this.finished = !1, this.destroyed = !1, this.enableXOF = !1, this.blockLen = e, this.suffix = t, this.outputLen = r, this.enableXOF = i, this.rounds = a, n(r), !(0 < e && e < 200)) throw Error("only keccak-f1600 function is supported");
		this.state = /* @__PURE__ */ new Uint8Array(200), this.state32 = s(this.state);
	}
	clone() {
		return this._cloneInto();
	}
	keccak() {
		m(this.state32), Gt(this.state32, this.rounds), m(this.state32), this.posOut = 0, this.pos = 0;
	}
	update(e) {
		a(this), e = S(e), r(e);
		let { blockLen: t, state: n } = this, i = e.length;
		for (let r = 0; r < i;) {
			let a = Math.min(t - this.pos, i - r);
			for (let t = 0; t < a; t++) n[this.pos++] ^= e[r++];
			this.pos === t && this.keccak();
		}
		return this;
	}
	finish() {
		if (this.finished) return;
		this.finished = !0;
		let { state: e, suffix: t, pos: n, blockLen: r } = this;
		e[n] ^= t, t & 128 && n === r - 1 && this.keccak(), e[r - 1] ^= 128, this.keccak();
	}
	writeInto(e) {
		a(this, !1), r(e), this.finish();
		let t = this.state, { blockLen: n } = this;
		for (let r = 0, i = e.length; r < i;) {
			this.posOut >= n && this.keccak();
			let a = Math.min(n - this.posOut, i - r);
			e.set(t.subarray(this.posOut, this.posOut + a), r), this.posOut += a, r += a;
		}
		return e;
	}
	xofInto(e) {
		if (!this.enableXOF) throw Error("XOF is not possible for this instance");
		return this.writeInto(e);
	}
	xof(e) {
		return n(e), this.xofInto(new Uint8Array(e));
	}
	digestInto(e) {
		if (o(e, this), this.finished) throw Error("digest() was already called");
		return this.writeInto(e), this.destroy(), e;
	}
	digest() {
		return this.digestInto(new Uint8Array(this.outputLen));
	}
	destroy() {
		this.destroyed = !0, c(this.state);
	}
	_cloneInto(t) {
		let { blockLen: n, suffix: r, outputLen: i, rounds: a, enableXOF: o } = this;
		return t ||= new e(n, r, i, o, a), t.state32.set(this.state32), t.pos = this.pos, t.posOut = this.posOut, t.finished = this.finished, t.rounds = a, t.suffix = r, t.outputLen = i, t.enableXOF = o, t.destroyed = this.destroyed, t;
	}
}, qt = /* @__PURE__ */ ((e, t, n) => T(() => new Kt(t, e, n)))(1, 136, 32);
//#endregion
export { qt as keccak_256, jt as secp256k1 };
