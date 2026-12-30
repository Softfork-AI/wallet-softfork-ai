//#region node_modules/.pnpm/@noble+hashes@2.4.0/node_modules/@noble/hashes/_u64.js
var e = (e) => e / 2 ** 32 | 0, t = (e) => e >>> 0;
function n(n, r, i, a) {
	let o = e(i), s = t(i);
	n.setUint32(r, a ? s : o, a), n.setUint32(r + 4, a ? o : s, a);
}
//#endregion
//#region node_modules/.pnpm/@noble+hashes@2.4.0/node_modules/@noble/hashes/utils.js
function r(e) {
	return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in e && e.BYTES_PER_ELEMENT === 1;
}
var i = (e) => e ? `"${e}" ` : "";
function a(e, t = "") {
	if (typeof e != "number") throw TypeError(i(t) + "expected number, got " + typeof e);
	if (!Number.isSafeInteger(e) || e < 0) throw RangeError(i(t) + "expected integer >= 0, got " + e);
	return e;
}
function o(e, t, n = "") {
	if (r(e) && (t === void 0 || e.length === t)) return e;
	t !== void 0 && a(t, "length");
	let o = r(e), s = t === void 0 ? "" : ` of length ${t}`, c = o ? `length=${e.length}` : `type=${typeof e}`, l = i(n) + "expected Uint8Array" + s + ", got " + c;
	throw o ? RangeError(l) : TypeError(l);
}
function s(e) {
	if (typeof e != "function" || typeof e.create != "function") throw TypeError("expected hash wrapped by utils.createHasher");
	if (a(e.outputLen), a(e.blockLen), e.outputLen < 1 || e.blockLen < 1) throw Error("hash blockLen / outputLen must be >= 1");
}
var c = (e, t) => {
	if (typeof e != "object" || !e || Array.isArray(e)) throw TypeError((t === "object" ? "" : `"${t}" `) + "expected object, got type=" + typeof e);
}, l = (e, t) => {
	c(e, t);
	let n = Object.getPrototypeOf(e);
	if (n !== Object.prototype && n !== null) throw TypeError(`"${t}" expected plain object`);
	if (Object.hasOwn(e, "__proto__")) throw TypeError(`"${t}.__proto__" is not allowed`);
};
function u(e, t = !0) {
	if (e.destroyed) throw Error("hash was destroyed");
	if (t && e.finished) throw Error("digest() was already called");
}
function d(e, t) {
	o(e, void 0, "output");
	let n = t.outputLen;
	if (!(e.length >= n)) throw RangeError("\"output\" expected length >= " + n);
}
function f(...e) {
	for (let t = 0; t < e.length; t++) e[t].fill(0);
}
function p(e) {
	return new DataView(e.buffer, e.byteOffset, e.byteLength);
}
function m(e, t) {
	return e << 32 - t | e >>> t;
}
function h(e, t) {
	return e << t | e >>> 32 - t >>> 0;
}
var g = typeof Uint8Array.from([]).toHex == "function" && typeof Uint8Array.fromHex == "function", ee = /* @__PURE__ */ Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function _(e) {
	if (o(e), g) return e.toHex();
	let t = "";
	for (let n = 0; n < e.length; n++) t += ee[e[n]];
	return t;
}
function v(e) {
	return e >= 48 && e <= 57 ? e - 48 : e >= 65 && e <= 70 ? e - 55 : e >= 97 && e <= 102 ? e - 87 : void 0;
}
function te(e) {
	if (typeof e != "string") throw TypeError("hex string expected, got " + typeof e);
	if (g) try {
		return Uint8Array.fromHex(e);
	} catch (e) {
		throw e instanceof SyntaxError ? RangeError(e.message) : e;
	}
	let t = e.length, n = t / 2;
	if (t % 2) throw RangeError("hex string expected, got unpadded hex of length " + t);
	let r = new Uint8Array(n);
	for (let t = 0, i = 0; t < n; t++, i += 2) {
		let n = v(e.charCodeAt(i)), a = v(e.charCodeAt(i + 1));
		if (n === void 0 || a === void 0) {
			let t = e[i] + e[i + 1];
			throw RangeError("hex string expected, got non-hex character \"" + t + "\" at index " + i);
		}
		r[t] = n * 16 + a;
	}
	return r;
}
function ne(...e) {
	let t = 0;
	for (let n = 0; n < e.length; n++) {
		let r = e[n];
		o(r), t += r.length;
	}
	let n = new Uint8Array(t);
	for (let t = 0, r = 0; t < e.length; t++) {
		let i = e[t];
		n.set(i, r), r += i.length;
	}
	return n;
}
function y(e, t, n = "opts") {
	return l(e, "defaults"), t !== void 0 && l(t, n), Object.assign(Object.create(null), e, t);
}
function b(e, t = {}) {
	if (typeof e != "function") throw TypeError("\"hashCons\" expected function, got type=" + typeof e);
	t = y({}, t, "info");
	let n = (t, n) => e(n).update(t).digest(), r = e(void 0);
	return n.outputLen = r.outputLen, n.blockLen = r.blockLen, n.canXOF = r.canXOF, n.create = (t) => e(t), Object.assign(n, t), Object.freeze(n);
}
function re(e = 32) {
	a(e, "bytesLength");
	let t = typeof globalThis == "object" ? globalThis.crypto : null;
	if (typeof t?.getRandomValues != "function") throw Error("crypto.getRandomValues must be defined");
	if (e > 65536) throw RangeError(`"bytesLength" expected <= 65536, got ${e}`);
	return t.getRandomValues(new Uint8Array(e));
}
var ie = (e) => ({ oid: Uint8Array.from([
	6,
	9,
	96,
	134,
	72,
	1,
	101,
	3,
	4,
	2,
	e
]) });
//#endregion
//#region node_modules/.pnpm/@noble+hashes@2.4.0/node_modules/@noble/hashes/_md.js
function ae(e, t, n) {
	return e & t ^ ~e & n;
}
function x(e, t, n) {
	return e & t ^ e & n ^ t & n;
}
var oe = class {
	blockLen;
	outputLen;
	canXOF = !1;
	padOffset;
	isLE;
	buffer;
	view;
	finished = !1;
	length = 0;
	pos = 0;
	destroyed = !1;
	constructor(e, t, n, r) {
		this.blockLen = e, this.outputLen = t, this.padOffset = n, this.isLE = r, this.buffer = new Uint8Array(e), this.view = p(this.buffer);
	}
	update(e) {
		u(this), o(e);
		let { view: t, buffer: n, blockLen: r } = this, i = e.length, a = !1;
		for (let o = 0; o < i;) {
			let s = Math.min(r - this.pos, i - o);
			if (s === r) {
				let t = p(e);
				for (; r <= i - o; o += r) this.process(t, o);
				a = !0;
				continue;
			}
			n.set(o === 0 && s === i ? e : e.subarray(o, o + s), this.pos), this.pos += s, o += s, this.pos === r && (this.process(t, 0), this.pos = 0, a = !0);
		}
		return this.length += e.length, a && this.roundClean(), this;
	}
	digestInto(e) {
		u(this), d(e, this), this.finished = !0;
		let { buffer: t, view: r, blockLen: i, isLE: a } = this, { pos: o } = this;
		t[o++] = 128, t.fill(0, o), this.padOffset > i - o && (this.process(r, 0), t.fill(0)), n(r, i - 8, this.length * 8, a), this.process(r, 0), this.roundClean();
		let s = e === t ? r : p(e), c = this.outputLen, l = c / 4, f = this.get();
		if (c % 4 || l > f.length) throw Error("invalid outputLen");
		for (let e = 0; e < l; e++) s.setUint32(4 * e, f[e], a);
	}
	digest() {
		let { buffer: e, outputLen: t } = this;
		this.digestInto(e);
		let n = e.slice(0, t);
		return this.destroy(), n;
	}
	_cloneIntoMeta(e) {
		let { buffer: t, length: n, finished: r, destroyed: i, pos: a } = this;
		return e.destroyed = i, e.finished = r, e.length = n, e.pos = a, a && e.buffer.set(t), e;
	}
	clone() {
		return this._cloneInto();
	}
}, se = /* @__PURE__ */ Uint32Array.from([
	1779033703,
	3144134277,
	1013904242,
	2773480762,
	1359893119,
	2600822924,
	528734635,
	1541459225
]), ce = /* @__PURE__ */ Uint32Array.from([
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
]), S = /* @__PURE__ */ new Uint32Array(64), le = class extends oe {
	A = 0;
	B = 0;
	C = 0;
	D = 0;
	E = 0;
	F = 0;
	G = 0;
	H = 0;
	constructor(e, t) {
		super(64, e, 8, !1), this.A = t[0] | 0, this.B = t[1] | 0, this.C = t[2] | 0, this.D = t[3] | 0, this.E = t[4] | 0, this.F = t[5] | 0, this.G = t[6] | 0, this.H = t[7] | 0;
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
	_cloneInto(e) {
		return (e ||= new this.constructor()).set(...this.get()), this._cloneIntoMeta(e);
	}
	process(e, t) {
		for (let n = 0; n < 16; n++, t += 4) S[n] = e.getUint32(t, !1);
		for (let e = 16; e < 64; e++) {
			let t = S[e - 15], n = S[e - 2], r = m(t, 7) ^ m(t, 18) ^ t >>> 3, i = m(n, 17) ^ m(n, 19) ^ n >>> 10;
			S[e] = i + S[e - 7] + r + S[e - 16] | 0;
		}
		let { A: n, B: r, C: i, D: a, E: o, F: s, G: c, H: l } = this;
		for (let e = 0; e < 64; e++) {
			let t = m(o, 6) ^ m(o, 11) ^ m(o, 25), u = l + t + ae(o, s, c) + ce[e] + S[e] | 0, d = (m(n, 2) ^ m(n, 13) ^ m(n, 22)) + x(n, r, i) | 0;
			l = c, c = s, s = o, o = a + u | 0, a = i, i = r, r = n, n = u + d | 0;
		}
		n = n + this.A | 0, r = r + this.B | 0, i = i + this.C | 0, a = a + this.D | 0, o = o + this.E | 0, s = s + this.F | 0, c = c + this.G | 0, l = l + this.H | 0, this.set(n, r, i, a, o, s, c, l);
	}
	roundClean() {
		f(S);
	}
	destroy() {
		this.destroyed = !0, this.set(0, 0, 0, 0, 0, 0, 0, 0), f(this.buffer);
	}
}, C = class extends le {
	constructor() {
		super(32, se);
	}
}, ue = /* @__PURE__ */ b(() => new C(), /* @__PURE__ */ ie(1));
//#endregion
//#region node_modules/.pnpm/@noble+curves@2.4.0/node_modules/@noble/curves/utils.js
function de(e, t, n = () => {}) {
	if (!Array.isArray(e)) throw TypeError(`"${t}" expected array, got type=${typeof e}`);
	for (let r = 0; r < e.length; r++) n(e[r], `${t}[${r}]`);
	return e;
}
var w = (e, t, n) => o(e, t, n), fe = a;
function pe(e, t = "") {
	if (typeof e != "string") {
		let n = t && `"${t}" `;
		throw TypeError(n + "expected string, got type=" + typeof e);
	}
	return e;
}
function me(e, t = "object") {
	if (typeof e != "object" || !e || Array.isArray(e)) throw TypeError(t === "object" ? "expected valid options object" : `"${t}" expected object, got type=${typeof e}`);
	return e;
}
function he(e, t) {
	if (typeof e != "function") throw TypeError(`"${t}" is invalid: expected function, got ${typeof e}`);
	return e;
}
var ge = _, T = (...e) => ne(...e), _e = (e) => te(e), ve = r, ye = (e) => re(e), be = /* @__PURE__ */ BigInt(0), xe = /* @__PURE__ */ BigInt(1), Se = (e) => e ? `"${e}" ` : "";
function Ce(e, t = "") {
	if (typeof e != "boolean") throw TypeError(Se(t) + "expected boolean, got type=" + typeof e);
	return e;
}
function we(e) {
	if (typeof e == "bigint") {
		if (!Pe(e)) throw RangeError("positive bigint expected, got " + e);
	} else fe(e);
	return e;
}
function Te(e, t = "") {
	if (typeof e != "number") {
		let n = t && `"${t}" `;
		throw TypeError(n + "expected number, got type=" + typeof e);
	}
	if (!Number.isSafeInteger(e)) {
		let n = t && `"${t}" `;
		throw RangeError(n + "expected safe integer, got " + e);
	}
}
function Ee(e) {
	let t = we(e).toString(16);
	return t.length & 1 ? "0" + t : t;
}
function De(e) {
	if (typeof e != "string") throw TypeError("hex string expected, got " + typeof e);
	return e === "" ? be : BigInt("0x" + e);
}
function Oe(e) {
	return De(_(e));
}
function ke(e) {
	return De(_(Me(o(e)).reverse()));
}
function Ae(e, t) {
	if (a(t), t === 0) throw Error("zero output length is invalid");
	e = we(e);
	let n = t * 2, r = e.toString(16);
	if (r.length > n) throw RangeError("number is too large");
	return te(r.padStart(n, "0"));
}
function je(e, t) {
	return Ae(e, t).reverse();
}
function Me(e) {
	return Uint8Array.from(w(e));
}
function Ne(e) {
	if (typeof e != "string") throw TypeError("ascii string expected, got " + typeof e);
	return Uint8Array.from(e, (t, n) => {
		let r = t.charCodeAt(0);
		if (t.length !== 1 || r > 127) throw RangeError(`string contains non-ASCII character "${e[n]}" with code ${r} at position ${n}`);
		return r;
	});
}
function Pe(e) {
	return typeof e == "bigint" && be <= e;
}
function Fe(e, t, n) {
	return Pe(e) && Pe(t) && Pe(n) && t <= e && e < n;
}
function Ie(e, t, n, r) {
	if (!Fe(t, n, r)) throw RangeError("expected valid " + e + ": " + n + " <= n < " + r + ", got " + t);
}
function Le(e) {
	if (e < be) throw Error("expected non-negative bigint, got " + e);
	return e === be ? 0 : e.toString(2).length;
}
var Re = (e) => (Te(e, "n"), (xe << BigInt(e)) - xe);
function ze(e, t, n) {
	if (a(e, "hashLen"), a(t, "qByteLen"), typeof n != "function") throw TypeError("hmacFn must be a function");
	let r = (e) => new Uint8Array(e), i = Uint8Array.of(), o = Uint8Array.of(0), s = Uint8Array.of(1), c = r(e), l = r(e), u = 0, d = () => {
		c.fill(1), l.fill(0), u = 0;
	}, f = (...e) => n(l, T(c, ...e)), p = (e = i) => {
		l = f(o, e), c = f(), e.length !== 0 && (l = f(s, e), c = f());
	}, m = () => {
		if (u++ >= 1e3) throw Error("drbg: tried max amount of iterations");
		let e = 0, n = [];
		for (; e < t;) {
			c = f();
			let t = c.slice();
			n.push(t), e += c.length;
		}
		return T(...n);
	};
	return (e, t) => {
		d(), p(e);
		let n;
		for (; (n = t(m())) === void 0;) p();
		return d(), n;
	};
}
function Be(e, t = {}, n = {}, r = "object") {
	me(e, r), me(t, "fields"), me(n, "optFields");
	function i(t, n, i) {
		let a = r === "object" ? `param "${String(t)}"` : `"${r}.${String(t)}"`, o = e[t];
		if (!Object.hasOwn(e, t) && (i ? o !== void 0 : n !== "function")) throw TypeError(`${a} is invalid: expected own property`);
		if (i && o === void 0) return;
		let s = typeof o;
		if (s !== n || o === null) throw TypeError(`${a} is invalid: expected ${n}, got ${s}`);
	}
	let a = (e, t) => Object.entries(e).forEach(([e, n]) => i(e, n, t));
	a(t, !1), a(n, !0);
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@2.4.0/node_modules/@noble/curves/abstract/modular.js
var E = /* @__PURE__ */ BigInt(0), D = /* @__PURE__ */ BigInt(1), Ve = /* @__PURE__ */ BigInt(2), He = /* @__PURE__ */ BigInt(3), Ue = /* @__PURE__ */ BigInt(4), We = /* @__PURE__ */ BigInt(5), Ge = /* @__PURE__ */ BigInt(7), Ke = /* @__PURE__ */ BigInt(8), qe = /* @__PURE__ */ BigInt(9), Je = /* @__PURE__ */ BigInt(15), Ye = /* @__PURE__ */ BigInt(16), Xe = /* @__PURE__ */ BigInt("0x10000000000000000");
function O(e, t) {
	if (t <= E) throw Error("mod: expected positive modulus, got " + t);
	let n = e % t;
	return n >= E ? n : t + n;
}
function Ze(e, t, n) {
	if (n <= D) throw Error("pow: expected modulus > 1, got " + n);
	if (typeof t != "bigint") throw TypeError("invalid exponent: expected bigint, got " + typeof t);
	if (t < E) throw Error("invalid exponent, negatives unsupported");
	if (t === E) return D;
	if (t === D) return e;
	let r = e % n;
	if (r < E && (r += n), t < Xe) {
		let e = D;
		for (; t > E;) t & D && (e = e * r % n), r = r * r % n, t >>= D;
		return e;
	}
	let i = [];
	for (; t > E;) i.push(Number(t & Je)), t >>= Ue;
	let a = Array(16);
	a[0] = D, a[1] = r;
	for (let e = 2; e < 16; e++) a[e] = a[e - 1] * r % n;
	let o = a[i[i.length - 1]];
	for (let e = i.length - 2; e >= 0; e--) {
		o = o * o % n, o = o * o % n, o = o * o % n, o = o * o % n;
		let t = i[e];
		t !== 0 && (o = o * a[t] % n);
	}
	return o;
}
function k(e, t, n) {
	if (n <= D) throw Error("pow2: expected modulus > 1, got " + n);
	if (t < E) throw Error("pow2: expected non-negative exponent, got " + t);
	let r = e;
	for (; t-- > E;) r *= r, r %= n;
	return r;
}
function Qe(e, t) {
	if (e === E) throw Error("invert: expected non-zero number");
	if (t <= D) throw Error("invert: expected modulus > 1, got " + t);
	let n = O(e, t), r = t, i = E, a = D;
	for (; n !== E;) {
		let e = r / n, t = r - n * e, o = i - a * e;
		r = n, n = t, i = a, a = o;
	}
	if (r !== D) throw Error("invert: does not exist");
	return O(i, t);
}
function $e(e, t) {
	if (t <= D) throw Error("invertCt: expected prime modulus > 1, got " + t);
	let n = O(e, t);
	if (n === E) throw Error("invertCt: expected non-zero number");
	let r = Ze(n, t - Ve, t);
	if (O(n * r, t) !== D) throw Error("invertCt: does not exist");
	return r;
}
function et(e, t, n) {
	let r = e;
	if (!r.eql(r.sqr(t), n)) throw Error("Cannot find square root");
}
function tt(e, t) {
	if ((e & D) === E) throw Error(t + ": expected odd modulus, got " + e);
}
function nt(e, t) {
	let n = e, r = (n.ORDER + D) / Ue, i = n.pow(t, r);
	return et(n, i, t), i;
}
function rt(e, t) {
	let n = e, r = (n.ORDER - We) / Ke, i = n.mul(t, Ve), a = n.pow(i, r), o = n.mul(t, a), s = n.mul(n.mul(o, Ve), a), c = n.mul(o, n.sub(s, n.ONE));
	return et(n, c, t), c;
}
function it(e) {
	let t = mt(e), n = at(e), r = n(t, t.neg(t.ONE)), i = n(t, r), a = n(t, t.neg(r)), o = (e + Ge) / Ye;
	return ((e, t) => {
		let n = e, s = n.pow(t, o), c = n.mul(s, r), l = n.mul(s, i), u = n.mul(s, a), d = n.eql(n.sqr(c), t), f = n.eql(n.sqr(l), t);
		s = n.cmov(s, c, d), c = n.cmov(u, l, f);
		let p = n.eql(n.sqr(c), t), m = n.cmov(s, c, p);
		return et(n, m, t), m;
	});
}
function at(e) {
	if (e < He) throw Error("sqrt is not defined for small field");
	tt(e, "tonelliShanks");
	let t = e - D, n = 0;
	for (; t % Ve === E;) t /= Ve, n++;
	let r = Ve, i = mt(e);
	for (; ut(i, r) === 1;) if (r++ > 1e3) throw Error("Cannot find square root: probably non-prime P");
	if (n === 1) return nt;
	let a = i.pow(r, t), o = (t + D) / Ve;
	return function(e, r) {
		let i = e;
		if (i.is0(r)) return r;
		if (ut(i, r) !== 1) throw Error("Cannot find square root");
		let s = n, c = i.mul(i.ONE, a), l = i.pow(r, t), u = i.pow(r, o);
		for (; !i.eql(l, i.ONE);) {
			if (i.is0(l)) throw Error("Cannot find square root: probably non-prime P");
			let e = 1, t = i.sqr(l);
			for (; !i.eql(t, i.ONE);) if (e++, t = i.sqr(t), e === s) throw Error("Cannot find square root");
			let n = D << BigInt(s - e - 1), r = i.pow(c, n);
			s = e, c = i.sqr(r), l = i.mul(l, c), u = i.mul(u, r);
		}
		return u;
	};
}
function ot(e) {
	return tt(e, "Fp.sqrt"), e % Ue === He ? nt : e % Ke === We ? rt : e % Ye === qe ? it(e) : at(e);
}
var st = [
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
function ct(e) {
	if (me(e, "field"), typeof e.ORDER != "bigint") throw TypeError("param \"ORDER\" is invalid: expected bigint, got " + typeof e.ORDER);
	Te(e.BYTES, "BYTES"), Te(e.BITS, "BITS");
	for (let t of st) he(e[t], "field." + t);
	if (e.BYTES < 1 || e.BITS < 1) throw Error("invalid field: expected BYTES/BITS > 0");
	if (e.ORDER <= D) throw Error("invalid field: expected ORDER > 1, got " + e.ORDER);
	return e;
}
function lt(e, t, n = !1) {
	ct(e), de(t, "nums"), Ce(n, "passZero");
	let r = e, i = Array(t.length).fill(n ? r.ZERO : void 0), a = t.reduce((e, t, n) => r.is0(t) ? e : (i[n] = e, r.mul(e, t)), r.ONE), o = r.inv(a);
	return t.reduceRight((e, t, n) => r.is0(t) ? e : (i[n] = r.mul(e, i[n]), r.mul(e, t)), o), i;
}
function ut(e, t) {
	ct(e);
	let n = e;
	tt(n.ORDER, "FpLegendre");
	let r = (n.ORDER - D) / Ve, i = n.pow(t, r), a = n.eql(i, n.ONE), o = n.eql(i, n.ZERO), s = n.eql(i, n.neg(n.ONE));
	if (!a && !o && !s) throw Error("invalid Legendre symbol result");
	return a ? 1 : o ? 0 : -1;
}
function dt(e, t) {
	if (t !== void 0 && fe(t), e <= E) throw Error("invalid n length: expected positive n, got " + e);
	if (t !== void 0 && t < 1) throw Error("invalid n length: expected positive bit length, got " + t);
	let n = Le(e);
	if (t !== void 0 && t < n) throw Error(`invalid n length: expected nBitLength (${t}) >= bitLen(n) (${n})`);
	let r = t === void 0 ? n : t;
	return {
		nBitLength: r,
		nByteLength: Math.ceil(r / 8)
	};
}
var ft = /* @__PURE__ */ new WeakMap(), pt = class {
	ORDER;
	BITS;
	BYTES;
	isLE;
	ZERO = E;
	ONE = D;
	_lengths;
	_mod;
	constructor(e, t = {}) {
		if (e <= D) throw Error("invalid field: expected ORDER > 1, got " + e);
		let n;
		this.isLE = !1, typeof t == "object" && t && (typeof t.BITS == "number" && (n = t.BITS), typeof t.sqrt == "function" && Object.defineProperty(this, "sqrt", {
			value: t.sqrt,
			enumerable: !0
		}), typeof t.isLE == "boolean" && (this.isLE = t.isLE), t.allowedLengths && (this._lengths = Object.freeze(t.allowedLengths.slice())), typeof t.modFromBytes == "boolean" && (this._mod = t.modFromBytes));
		let { nBitLength: r, nByteLength: i } = dt(e, n);
		if (i > 2048) throw Error("invalid field: expected ORDER of <= 2048 bytes");
		this.ORDER = e, this.BITS = r, this.BYTES = i, Object.freeze(this);
	}
	create(e) {
		return O(e, this.ORDER);
	}
	isValid(e) {
		if (typeof e != "bigint") throw TypeError("invalid field element: expected bigint, got " + typeof e);
		return E <= e && e < this.ORDER;
	}
	is0(e) {
		return e === E;
	}
	isValidNot0(e) {
		return !this.is0(e) && this.isValid(e);
	}
	isOdd(e) {
		return (e & D) === D;
	}
	neg(e) {
		return O(-e, this.ORDER);
	}
	eql(e, t) {
		return e === t;
	}
	sqr(e) {
		return O(e * e, this.ORDER);
	}
	add(e, t) {
		return O(e + t, this.ORDER);
	}
	sub(e, t) {
		return O(e - t, this.ORDER);
	}
	mul(e, t) {
		return O(e * t, this.ORDER);
	}
	pow(e, t) {
		return Ze(e, t, this.ORDER);
	}
	div(e, t) {
		return O(e * Qe(t, this.ORDER), this.ORDER);
	}
	sqrN(e) {
		return e * e;
	}
	addN(e, t) {
		return e + t;
	}
	subN(e, t) {
		return e - t;
	}
	mulN(e, t) {
		return e * t;
	}
	inv(e) {
		return Qe(e, this.ORDER);
	}
	sqrt(e) {
		let t = ft.get(this);
		return t || ft.set(this, t = ot(this.ORDER)), t(this, e);
	}
	toBytes(e) {
		return this.isLE ? je(e, this.BYTES) : Ae(e, this.BYTES);
	}
	fromBytes(e, t = !1) {
		w(e);
		let { _lengths: n, BYTES: r, isLE: i, ORDER: a, _mod: o } = this;
		if (n) {
			if (e.length < 1 || !n.includes(e.length) || e.length > r) throw Error("Field.fromBytes: expected " + n + " bytes, got " + e.length);
			let t = new Uint8Array(r);
			t.set(e, i ? 0 : t.length - e.length), e = t;
		}
		if (e.length !== r) throw Error("Field.fromBytes: expected " + r + " bytes, got " + e.length);
		let s = i ? ke(e) : Oe(e);
		if (o && (s = O(s, a)), !t && !this.isValid(s)) throw Error("invalid field element: outside of range 0..ORDER");
		return s;
	}
	invertBatch(e) {
		return lt(this, e, !0);
	}
	cmov(e, t, n) {
		return Ce(n, "condition"), n ? t : e;
	}
};
function mt(e, t = {}) {
	return Object.freeze(pt.prototype), new pt(e, t);
}
function ht(e) {
	if (typeof e != "bigint") throw Error("field order must be bigint");
	if (e <= D) throw Error("field order must be greater than 1");
	let t = Le(e - D);
	return Math.ceil(t / 8);
}
function gt(e) {
	let t = ht(e);
	return t + Math.ceil(t / 2);
}
function _t(e, t, n = !1) {
	w(e);
	let r = e.length, i = ht(t), a = Math.max(gt(t), 16);
	if (r < a || r > 1024) throw Error("expected " + a + "-1024 bytes of input, got " + r);
	let o = O(n ? ke(e) : Oe(e), t - D) + D;
	return n ? je(o, i) : Ae(o, i);
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@2.4.0/node_modules/@noble/curves/abstract/curve.js
var vt = /* @__PURE__ */ BigInt(0), yt = /* @__PURE__ */ BigInt(1), bt = /* @__PURE__ */ BigInt(4), xt = 16, St = 128, Ct = 5, wt = 2 ** 31;
function Tt(e) {
	let t = e;
	if (typeof t != "function") throw TypeError("\"Point\" expected constructor, got type=" + typeof e);
	he(t.fromAffine, "Point.fromAffine"), he(t.fromBytes, "Point.fromBytes"), he(t.fromHex, "Point.fromHex"), me(t.BASE, "Point.BASE"), me(t.ZERO, "Point.ZERO"), ct(t.Fp), ct(t.Fn);
}
function Et(e, t) {
	Tt(e), At(t, e);
	let n = lt(e.Fp, t.map((e) => e.Z));
	return t.map((t, r) => e.fromAffine(t.toAffine(n[r])));
}
function Dt(e, t, n = 1) {
	if (!Number.isSafeInteger(e) || e < n || e > t) throw Error("invalid window size, expected [" + n + ".." + t + "], got W=" + e);
}
function Ot(e, t) {
	let n = e * (4 * t + 128);
	if (n > wt) throw Error("invalid window size: table would need ~" + Math.ceil(n / 2 ** 20) + " MiB, max " + wt / 2 ** 20 + " MiB");
}
function kt(e, t) {
	if (e !== void 0) {
		he(e, "randomBytes");
		try {
			let n = e(t);
			if (!ve(n) || n.length !== t) return;
		} catch {
			return;
		}
		return e;
	}
}
function At(e, t) {
	de(e, "points"), e.forEach((e, n) => {
		if (!(e instanceof t)) throw Error("invalid point at index " + n);
	});
}
function jt(e, t, n) {
	if (!Array.isArray(e)) throw Error("array of scalars expected");
	e.forEach((e, r) => {
		if (!(n === void 0 ? t.isValid(e) : Pe(e) && e < n)) throw Error("invalid scalar at index " + r);
	});
}
var Mt = /* @__PURE__ */ new WeakMap();
function Nt(e) {
	return Mt.get(e) || 1;
}
function Pt(e, t) {
	let n = e.double(), r = [e];
	for (let e = 1; e < t; e++) r.push(r[e - 1].add(n));
	return r;
}
function Ft(e, t) {
	let n = 2 ** t, r = n / 2, i = BigInt(n - 1), a = [];
	for (; e > vt;) {
		let t = 0;
		e & yt && (t = Number(e & i), t >= r && (t -= n), e -= BigInt(t)), a.push(t), e >>= yt;
	}
	return a;
}
function It(e, t, n) {
	let r = 2 ** t, i = r / 2, a = BigInt(r - 1), o = BigInt(t), s = [];
	for (let t = 0; t < n; t++) {
		let t = Number(e & a);
		e >>= o, t > i && (t -= r, e += yt), s.push(t);
	}
	if (e !== vt) throw Error("invalid wnaf");
	return s;
}
function Lt(e, t, n) {
	let r = 0;
	for (let e of n) r = Math.max(r, e.length);
	let i = e;
	for (let e = r - 1; e >= 0; e--) {
		e !== r - 1 && (i = i.double());
		for (let r = 0; r < n.length; r++) {
			let a = n[r][e];
			if (a) {
				let e = t[r][Math.abs(a) - 1 >> 1];
				i = i.add(a < 0 ? e.negate() : e);
			}
		}
	}
	return i;
}
var Rt = class {
	Point;
	BASE;
	ZERO;
	randomBytes;
	wnafPrecomputes = /* @__PURE__ */ new WeakMap();
	baseCanBeBlinded;
	bits;
	constructor(e, t) {
		Tt(e), this.randomBytes = kt(t, xt), this.Point = e, this.BASE = e.BASE, this.ZERO = e.ZERO, this.bits = e.Fn.BITS;
	}
	buildWnafTable(e, t, n) {
		let r = Math.ceil(n / t) + 1, i = 2 ** (t - 1), a = [], o = e;
		for (let e = 0; e < r; e++) {
			let e = o;
			for (let t = 0; t < i; t++) a.push(e), e = e.add(o);
			o = a[a.length - 1].double();
		}
		return {
			W: t,
			bits: n,
			windows: r,
			comp: a
		};
	}
	wnafCachedCT(e, t) {
		let { W: n, windows: r, comp: i } = e, a = 2 ** (n - 1), o = It(t, n, r), s = this.ZERO, c = this.BASE;
		for (let e = 0; e < r; e++) {
			let t = o[e], n = e * a, r = Math.abs(t) - 1, l = i[n];
			for (let e = 1; e < a; e++) l = e === r ? i[n + e] : l;
			let u = l.negate();
			t === 0 ? c = c.add(i[n]) : s = s.add(t < 0 ? u : l);
		}
		return {
			p: s,
			f: c
		};
	}
	getWnafPrecomputes(e, t, n, r) {
		let i = this.wnafPrecomputes.get(t), a = i?.find((t) => t.W === e && t.bits === n);
		return a || (a = this.buildWnafTable(t, e, n), typeof r == "function" && (a = {
			...a,
			comp: r(a.comp)
		}), i || (i = [], this.wnafPrecomputes.set(t, i)), i.push(a)), a;
	}
	assertPoint(e) {
		if (!(e instanceof this.Point)) throw TypeError("\"point\" expected Point instance, got type=" + typeof e);
	}
	validateMulInput(e, t) {
		if (this.assertPoint(e), !Fe(t, yt, this.Point.Fn.ORDER)) throw Error("invalid scalar");
	}
	runCT(e, t, n, r) {
		let i = Nt(e);
		return i === 1 ? this.fixedWindowCT(e, t, n) : this.wnafCachedCT(this.getWnafPrecomputes(i, e, n, r), t);
	}
	mulCT(e, t, n) {
		return this.validateMulInput(e, t), this.runCT(e, t, this.bits, n);
	}
	mulCTBlinded(e, t, n) {
		if (this.validateMulInput(e, t), this.randomBytes === void 0) throw Error("randomBytes is required for scalar blinding");
		let r = this.Point.Fn.BITS + St, i = this.randomBytes(xt);
		if (!ve(i) || i.length !== xt) throw Error("randomBytes returned invalid byte array");
		i[0] = i[0] & 63 | 128;
		let a = t + Oe(i) * this.Point.Fn.ORDER;
		return this.runCT(e, a, r, n);
	}
	fixedWindowCT(e, t, n) {
		let r = Ct, i = Re(r), a = Array(32);
		a[0] = this.ZERO;
		for (let t = 1; t < 32; t++) a[t] = a[t - 1].add(e);
		let o = Math.ceil(n / r), s = this.ZERO;
		for (let e = o - 1; e >= 0; e--) {
			if (e !== o - 1) for (let e = 0; e < r; e++) s = s.double();
			let n = Number(t >> BigInt(e * r) & i), c = a[0];
			for (let e = 1; e < 32; e++) c = e === n ? a[e] : c;
			s = s.add(c);
		}
		return {
			p: s,
			f: s
		};
	}
	shouldBlind(e, t) {
		return this.randomBytes === void 0 ? !1 : t === yt || e === this.BASE && (this.baseCanBeBlinded === void 0 && (this.baseCanBeBlinded = this.mulUnsafe(this.BASE, this.Point.Fn.ORDER).is0()), this.baseCanBeBlinded);
	}
	mulSecret(e, t, n, r) {
		return this.shouldBlind(e, n) ? this.mulCTBlinded(e, t, r) : this.mulCT(e, t, r);
	}
	mulUnsafe(e, t, n) {
		if (this.assertPoint(e), !Pe(t)) throw Error("invalid scalar");
		let r = Nt(e);
		if (r === 1 || t >= this.Point.Fn.ORDER) return zt(this.Point, [e], [t], !0);
		let i = this.getWnafPrecomputes(r, e, this.bits, n);
		return this.wnafCachedCT(i, t).p;
	}
	setWindowSize(e, t) {
		this.assertPoint(e), Dt(t, this.bits), Ot((Math.ceil((this.bits + St) / t) + 1) * 2 ** (t - 1), this.Point.Fp.BYTES), Mt.set(e, t), this.wnafPrecomputes.delete(e);
	}
	hasWindowSize(e) {
		return Nt(e) !== 1;
	}
};
function zt(e, t, n, r = !1) {
	if (Tt(e), At(t, e), Ce(r, "allowOversized"), jt(n, e.Fn, r ? e.Fn.ORDER ** bt : void 0), t.length !== n.length) throw Error("arrays of points and scalars must have equal length");
	let i = t.map((e) => Pt(e, 4)), a = n.map((e) => Ft(e, 4));
	return Lt(e.ZERO, i, a);
}
function Bt(e, t, n) {
	if (t) {
		if (t.ORDER !== e) throw Error("Field.ORDER must match order: Fp == p, Fn == n");
		return ct(t), t;
	}
	return mt(e, { isLE: n });
}
function Vt(e, t, n = {}, r) {
	if (e !== "weierstrass" && e !== "edwards") throw Error("expected curve type \"weierstrass\" or \"edwards\"");
	if (r === void 0 && (r = e === "edwards"), !t || typeof t != "object") throw Error(`expected valid ${e} CURVE object`);
	Be(n);
	for (let e of [
		"p",
		"n",
		"h"
	]) {
		let n = t[e];
		if (!(Pe(n) && n !== vt)) throw Error(`CURVE.${e} must be positive bigint`);
	}
	let i = Bt(t.p, n.Fp, r), a = Bt(t.n, n.Fn, r), o = [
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
function Ht(e, t) {
	return function(n) {
		let r = e(n);
		return {
			secretKey: r,
			publicKey: t(r)
		};
	};
}
//#endregion
//#region node_modules/.pnpm/@noble+hashes@2.4.0/node_modules/@noble/hashes/hmac.js
var Ut = class {
	oHash;
	iHash;
	blockLen;
	outputLen;
	canXOF = !1;
	finished = !1;
	destroyed = !1;
	constructor(e, t) {
		if (s(e), o(t, void 0, "key"), this.iHash = e.create(), typeof this.iHash.update != "function") throw Error("expected Hash instance");
		this.blockLen = this.iHash.blockLen, this.outputLen = this.iHash.outputLen;
		let n = this.blockLen, r = new Uint8Array(n);
		r.set(t.length > n ? e.create().update(t).digest() : t);
		for (let e = 0; e < r.length; e++) r[e] ^= 54;
		this.iHash.update(r), this.oHash = e.create();
		for (let e = 0; e < r.length; e++) r[e] ^= 106;
		this.oHash.update(r), f(r);
	}
	update(e) {
		return u(this), this.iHash.update(e), this;
	}
	digestInto(e) {
		u(this), d(e, this), this.finished = !0;
		let t = e.subarray(0, this.outputLen);
		this.iHash.digestInto(t), this.oHash.update(t), this.oHash.digestInto(t), this.destroy();
	}
	digest() {
		let e = new Uint8Array(this.oHash.outputLen);
		return this.digestInto(e), e;
	}
	_cloneInto(e) {
		e ||= Object.create(Object.getPrototypeOf(this), {});
		let { oHash: t, iHash: n, finished: r, destroyed: i, blockLen: a, outputLen: o, canXOF: s } = this;
		return e = e, e.finished = r, e.destroyed = i, e.blockLen = a, e.outputLen = o, e.canXOF = s, e.oHash = t._cloneInto(e.oHash), e.iHash = n._cloneInto(e.iHash), e;
	}
	clone() {
		return this._cloneInto();
	}
	destroy() {
		this.destroyed = !0, this.oHash.destroy(), this.iHash.destroy();
	}
}, Wt = /* @__PURE__ */ (() => {
	let e = ((e, t, n) => new Ut(e, t).update(n).digest());
	return e.create = (e, t) => new Ut(e, t), e;
})(), Gt = /* @__PURE__ */ BigInt(0), A = {
	Err: class extends Error {
		constructor(e = "") {
			super(e);
		}
	},
	_tlv: {
		encode: (e, t) => {
			let { Err: n } = A;
			if (Te(e, "tag"), e < 0 || e > 255) throw new n("tlv.encode: wrong tag");
			if (pe(t, "data"), t.length & 1) throw new n("tlv.encode: unpadded data");
			let r = t.length / 2, i = Ee(r);
			if (i.length / 2 & 128) throw new n("tlv.encode: long form length too big");
			let a = r > 127 ? Ee(i.length / 2 | 128) : "";
			return Ee(e) + a + i + t;
		},
		decode(e, t) {
			let { Err: n } = A;
			t = w(t, void 0, "DER data");
			let r = 0;
			if (e < 0 || e > 255) throw new n("tlv.decode: wrong tag");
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
			let { Err: t } = A;
			if (we(e), e < Gt) throw new t("integer: negative integers are not allowed");
			let n = Ee(e);
			if (Number.parseInt(n[0], 16) & 8 && (n = "00" + n), n.length & 1) throw new t("unexpected DER parsing assertion: unpadded hex");
			return n;
		},
		decode(e) {
			let { Err: t } = A;
			if (e.length < 1) throw new t("invalid signature integer: empty");
			if (e[0] & 128) throw new t("invalid signature integer: negative");
			if (e.length > 1 && e[0] === 0 && !(e[1] & 128)) throw new t("invalid signature integer: unnecessary leading zero");
			return Oe(e);
		}
	},
	toSig(e, t) {
		let { Err: n, _int: r, _tlv: i } = A;
		if (t !== void 0 && (Te(t, "maxScalarBytes"), t < 1)) throw new n("invalid signature: maxScalarBytes must be positive");
		let a = w(e, void 0, "signature"), { v: o, l: s } = i.decode(48, a);
		if (s.length) throw new n("invalid signature: left bytes after parsing");
		let { v: c, l } = i.decode(2, o), { v: u, l: d } = i.decode(2, l);
		if (d.length) throw new n("invalid signature: left bytes after parsing");
		if (t !== void 0 && (c.length > t || u.length > t)) throw new n("invalid signature: integer too large");
		return {
			r: r.decode(c),
			s: r.decode(u)
		};
	},
	hexFromSig(e) {
		let { _tlv: t, _int: n } = A;
		Be(e, {
			r: "bigint",
			s: "bigint"
		}, {}, "sig");
		let r = t.encode(2, n.encode(e.r)) + t.encode(2, n.encode(e.s));
		return t.encode(48, r);
	}
}, Kt = (Object.freeze(A._tlv), Object.freeze(A._int), Object.freeze(A)), qt = (e, t) => (e + (e >= 0 ? t : -t) / Qt) / t;
function Jt(e, t, n) {
	Ie("scalar", e, j, n);
	let [[r, i], [a, o]] = t, s = qt(o * e, n), c = qt(-i * e, n), l = e - s * r - c * a, u = -s * i - c * o, d = l < j, f = u < j;
	d && (l = -l), f && (u = -u);
	let p = Re(Math.ceil(Le(n) / 2)) + Zt;
	if (l < j || l >= p || u < j || u >= p) throw Error("splitScalar (endomorphism): failed for k");
	return {
		k1neg: d,
		k1: l,
		k2neg: f,
		k2: u
	};
}
function Yt(e) {
	if (![
		"compact",
		"recovered",
		"der"
	].includes(e)) throw Error("Signature format must be \"compact\", \"recovered\", or \"der\"");
	return e;
}
function Xt(e, t) {
	Be(e);
	let n = {};
	for (let r of Object.keys(t)) n[r] = e[r] === void 0 ? t[r] : e[r];
	return Ce(n.lowS, "lowS"), Ce(n.prehash, "prehash"), n.format !== void 0 && Yt(n.format), n;
}
var j = /* @__PURE__ */ BigInt(0), Zt = /* @__PURE__ */ BigInt(1), Qt = /* @__PURE__ */ BigInt(2), $t = /* @__PURE__ */ BigInt(3), en = /* @__PURE__ */ BigInt(4);
function tn(e, t = {}) {
	let n = Vt("weierstrass", e, t), r = n.Fp, i = n.Fn, a = n.CURVE, { h: o, n: s } = a;
	Be(t, {}, {
		allowInfinityPoint: "boolean",
		clearCofactor: "function",
		isTorsionFree: "function",
		fromBytes: "function",
		toBytes: "function",
		endo: "object",
		randomBytes: "function"
	});
	let { endo: c, allowInfinityPoint: l, clearCofactor: u, isTorsionFree: d, fromBytes: f, toBytes: p } = t, m = t.randomBytes === void 0 ? ye : t.randomBytes;
	if (c && (!r.is0(a.a) || typeof c.beta != "bigint" || !Array.isArray(c.basises))) throw Error("invalid endo: expected \"beta\": bigint and \"basises\": array");
	let h = c ? {
		beta: c.beta,
		basises: c.basises.map((e) => [...e])
	} : void 0, g = rn(r, i);
	function ee() {
		if (!r.isOdd) throw Error("compression is not supported: Field does not have .isOdd()");
	}
	function _(e, t, n) {
		if (t.is0()) {
			if (!l) throw Error("bad point: ZERO");
			return Uint8Array.of(0);
		}
		let { x: i, y: a } = t.toAffine(), o = r.toBytes(i);
		return Ce(n, "isCompressed"), n ? (ee(), T(nn(!r.isOdd(a)), o)) : T(Uint8Array.of(4), o, r.toBytes(a));
	}
	function v(e) {
		w(e, void 0, "Point");
		let { publicKey: t, publicKeyUncompressed: n } = g, i = e.length, a = e[0], o = e.subarray(1);
		if (l && i === 1 && a === 0) return {
			x: r.ZERO,
			y: r.ZERO
		};
		if (i === t && (a === 2 || a === 3)) {
			let e = r.fromBytes(o);
			if (!r.isValid(e)) throw Error("bad point: is not on curve, wrong x");
			let t = re(e), n;
			try {
				n = r.sqrt(t);
			} catch (e) {
				let t = e instanceof Error ? ": " + e.message : "";
				throw Error("bad point: is not on curve, sqrt error" + t);
			}
			ee();
			let i = r.isOdd(n);
			return (a & 1) == 1 !== i && (n = r.neg(n)), {
				x: e,
				y: n
			};
		}
		if (i === n && a === 4) {
			let e = r.BYTES, t = r.fromBytes(o.subarray(0, e)), n = r.fromBytes(o.subarray(e, e * 2));
			if (!ie(t, n)) throw Error("bad point: is not on curve");
			return {
				x: t,
				y: n
			};
		}
		throw Error(`bad point: got length ${i}, expected compressed=${t} or uncompressed=${n}`);
	}
	let te = p === void 0 ? _ : p, ne = f === void 0 ? v : f, y = r.mul(a.b, $t), b = r.is0(a.a) ? (e) => r.ZERO : (e) => r.mul(a.a, e);
	function re(e) {
		let t = r.sqr(e), n = r.mul(t, e);
		return r.add(r.add(n, r.mul(e, a.a)), a.b);
	}
	function ie(e, t) {
		let n = r.sqr(t), i = re(e);
		return r.eql(n, i);
	}
	if (!ie(a.Gx, a.Gy)) throw Error("bad curve params: generator point");
	let ae = r.mul(r.pow(a.a, $t), en), x = r.mul(r.sqr(a.b), BigInt(27));
	if (r.is0(r.add(ae, x))) throw Error("bad curve params: a or b");
	function oe(e, t, n = !1) {
		if (!r.isValid(t) || n && r.is0(t)) throw Error(`bad point coordinate ${e}`);
		return typeof t == "object" && t ? r.create(t) : t;
	}
	function se(e) {
		if (!(e instanceof C)) throw Error("Weierstrass Point expected");
	}
	function ce(e) {
		if (!h || !h.basises) throw Error("no endo");
		return Jt(e, h.basises, i.ORDER);
	}
	function S(e, t, n, a) {
		if (!i.isValid(a)) throw RangeError("invalid scalar: out of range");
		if (h) {
			let { k1neg: i, k1: o, k2neg: s, k2: c } = ce(a), l = new C(r.mul(n.X, h.beta), n.Y, n.Z);
			e.push(i ? n.negate() : n, s ? l.negate() : l), t.push(o, c);
		} else e.push(n), t.push(a);
	}
	let le = /* @__PURE__ */ new WeakSet();
	class C {
		static BASE = new C(a.Gx, a.Gy, r.ONE);
		static ZERO = new C(r.ZERO, r.ONE, r.ZERO);
		static Fp = r;
		static Fn = i;
		X;
		Y;
		Z;
		constructor(e, t, n) {
			this.X = oe("x", e), this.Y = oe("y", t, !0), this.Z = oe("z", n), Object.freeze(this);
		}
		static CURVE() {
			return a;
		}
		static fromAffine(e) {
			let { x: t, y: n } = e || {};
			if (!e || !r.isValid(t) || !r.isValid(n)) throw Error("invalid affine point");
			if (e instanceof C) throw Error("projective point not allowed");
			return r.is0(t) && r.is0(n) ? C.ZERO : new C(t, n, r.ONE);
		}
		static fromBytes(e) {
			let t = C.fromAffine(ne(w(e, void 0, "point")));
			return t.assertValidity(), t;
		}
		static fromHex(e) {
			return C.fromBytes(_e(e));
		}
		get x() {
			return this.toAffine().x;
		}
		get y() {
			return this.toAffine().y;
		}
		precompute(e = 6, t = !0) {
			return de.setWindowSize(this, e), t || this.multiply($t), this;
		}
		assertValidity() {
			let e = this;
			if (e.is0()) {
				if (l && r.is0(e.X) && r.eql(e.Y, r.ONE) && r.is0(e.Z)) return;
				throw Error("bad point: ZERO");
			}
			if (le.has(e)) return;
			let { x: t, y: n } = e.toAffine();
			if (!r.isValid(t) || !r.isValid(n)) throw Error("bad point: x or y not field elements");
			if (!ie(t, n)) throw Error("bad point: equation left != right");
			if (!e.isTorsionFree()) throw Error("bad point: not in prime-order subgroup");
			le.add(e);
		}
		hasEvenY() {
			let { y: e } = this.toAffine();
			if (!r.isOdd) throw Error("Field doesn't support isOdd");
			return !r.isOdd(e);
		}
		equals(e) {
			se(e);
			let { X: t, Y: n, Z: i } = this, { X: a, Y: o, Z: s } = e, c = r.eql(r.mul(t, s), r.mul(a, i)), l = r.eql(r.mul(n, s), r.mul(o, i));
			return c && l;
		}
		negate() {
			return new C(this.X, r.neg(this.Y), this.Z);
		}
		double() {
			let { X: e, Y: t, Z: n } = this, i = r.ZERO, a = r.ZERO, o = r.ZERO, s = r.mul(e, e), c = r.mul(t, t), l = r.mul(n, n), u = r.mul(e, t);
			return u = r.add(u, u), o = r.mul(e, n), o = r.add(o, o), i = b(o), a = r.mul(y, l), a = r.add(i, a), i = r.sub(c, a), a = r.add(c, a), a = r.mul(i, a), i = r.mul(u, i), o = r.mul(y, o), l = b(l), u = r.sub(s, l), u = b(u), u = r.add(u, o), o = r.add(s, s), s = r.add(o, s), s = r.add(s, l), s = r.mul(s, u), a = r.add(a, s), l = r.mul(t, n), l = r.add(l, l), s = r.mul(l, u), i = r.sub(i, s), o = r.mul(l, c), o = r.add(o, o), o = r.add(o, o), new C(i, a, o);
		}
		add(e) {
			se(e);
			let { X: t, Y: n, Z: i } = this, { X: a, Y: o, Z: s } = e, c = r.ZERO, l = r.ZERO, u = r.ZERO, d = r.mul(t, a), f = r.mul(n, o), p = r.mul(i, s), m = r.add(t, n), h = r.add(a, o);
			m = r.mul(m, h), h = r.add(d, f), m = r.sub(m, h), h = r.add(t, i);
			let g = r.add(a, s);
			return h = r.mul(h, g), g = r.add(d, p), h = r.sub(h, g), g = r.add(n, i), c = r.add(o, s), g = r.mul(g, c), c = r.add(f, p), g = r.sub(g, c), u = b(h), c = r.mul(y, p), u = r.add(c, u), c = r.sub(f, u), u = r.add(f, u), l = r.mul(c, u), f = r.add(d, d), f = r.add(f, d), p = b(p), h = r.mul(y, h), f = r.add(f, p), p = r.sub(d, p), p = b(p), h = r.add(h, p), d = r.mul(f, h), l = r.add(l, d), d = r.mul(g, h), c = r.mul(m, c), c = r.sub(c, d), d = r.mul(m, f), u = r.mul(g, u), u = r.add(u, d), new C(c, l, u);
		}
		subtract(e) {
			return se(e), this.add(e.negate());
		}
		is0() {
			return this.equals(C.ZERO);
		}
		multiply(e) {
			if (!i.isValidNot0(e)) throw RangeError("invalid scalar: out of range");
			let { p: t, f: n } = de.mulSecret(this, e, o, ue);
			return ue([t, n])[0];
		}
		multiplyUnsafe(e) {
			let t = this, n = e;
			if (!i.isValid(n)) throw RangeError("invalid scalar: out of range");
			if (n === j || t.is0()) return C.ZERO;
			if (n === Zt) return t;
			if (de.hasWindowSize(this)) return de.mulUnsafe(t, n, ue);
			let r = [], a = [];
			return S(r, a, t, n), zt(C, r, a);
		}
		mulAddUnsafe(e, t, n) {
			se(t);
			let r = [], i = [];
			return S(r, i, this, e), S(r, i, t, n), zt(C, r, i);
		}
		toAffine(e) {
			let t = this, n = e;
			if (n != null && !r.isValid(n)) throw RangeError("\"invertedZ\" expected valid field element");
			let { X: i, Y: a, Z: o } = t;
			if (r.eql(o, r.ONE)) return {
				x: i,
				y: a
			};
			let s = t.is0();
			n ??= s ? r.ONE : r.inv(o);
			let c = r.mul(i, n), l = r.mul(a, n), u = r.mul(o, n);
			if (s) return {
				x: r.ZERO,
				y: r.ZERO
			};
			if (!r.eql(u, r.ONE)) throw Error("invZ was invalid");
			return {
				x: c,
				y: l
			};
		}
		isTorsionFree() {
			return o === Zt ? !0 : d ? d(C, this) : de.mulUnsafe(this, s).is0();
		}
		clearCofactor() {
			return o === Zt ? this : u ? u(C, this) : this.multiplyUnsafe(o);
		}
		isSmallOrder() {
			return o === Zt ? this.is0() : this.clearCofactor().is0();
		}
		toBytes(e = !0) {
			return Ce(e, "isCompressed"), this.assertValidity(), te(C, this, e);
		}
		toHex(e = !0) {
			return ge(this.toBytes(e));
		}
		toString() {
			return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
		}
	}
	let ue = (e) => Et(C, e), de = new Rt(C, m);
	return de.bits >= 6 && C.BASE.precompute(6), Object.freeze(C.prototype), Object.freeze(C), C;
}
function nn(e) {
	return Uint8Array.of(e ? 2 : 3);
}
function rn(e, t) {
	return {
		secretKey: t.BYTES,
		publicKey: 1 + e.BYTES,
		publicKeyUncompressed: 1 + 2 * e.BYTES,
		publicKeyHasPrefix: !0,
		signature: 2 * t.BYTES
	};
}
function an(e, t = {}) {
	Tt(e);
	let { Fn: n } = e, r = t.randomBytes === void 0 ? ye : t.randomBytes, i = Object.assign(rn(e.Fp, n), { seed: Math.max(gt(n.ORDER), 16) });
	function a(e) {
		try {
			let t = n.fromBytes(e);
			return n.isValidNot0(t);
		} catch {
			return !1;
		}
	}
	function o(t, n) {
		let { publicKey: r, publicKeyUncompressed: a } = i;
		try {
			let i = t.length;
			return n === !0 && i !== r || n === !1 && i !== a ? !1 : !e.fromBytes(t).is0();
		} catch {
			return !1;
		}
	}
	function s(e) {
		return e = e === void 0 ? r(i.seed) : e, _t(w(e, i.seed, "seed"), n.ORDER);
	}
	function c(t, r = !0) {
		return e.BASE.multiply(n.fromBytes(t)).toBytes(r);
	}
	function l(e) {
		let { secretKey: t, publicKey: r, publicKeyUncompressed: a } = i, o = n._lengths;
		if (!ve(e)) return;
		let s = w(e, void 0, "key").length, c = s === r || s === a, l = s === t || !!o?.includes(s);
		if (!(c && l)) return c;
	}
	function u(t, r, i = !0) {
		if (l(t) === !0) throw Error("first arg must be private key");
		if (l(r) === !1) throw Error("second arg must be public key");
		let a = n.fromBytes(t), o = e.fromBytes(r);
		if (o.is0()) throw Error("invalid public key: point at infinity");
		return o.multiply(a).toBytes(i);
	}
	let d = {
		isValidSecretKey: a,
		isValidPublicKey: o,
		randomSecretKey: s
	}, f = Ht(s, c);
	return Object.freeze(d), Object.freeze(i), Object.freeze({
		getPublicKey: c,
		getSharedSecret: u,
		keygen: f,
		Point: e,
		utils: d,
		lengths: i
	});
}
function on(e, t, n = {}) {
	Tt(e);
	let r = t;
	s(r), Be(n, {}, {
		hmac: "function",
		lowS: "boolean",
		randomBytes: "function",
		bits2int: "function",
		bits2int_modN: "function"
	});
	let i = Object.assign({}, n), a = i.randomBytes === void 0 ? ye : i.randomBytes, o = i.hmac === void 0 ? (e, t) => Wt(r, e, t) : i.hmac, { Fp: c, Fn: l } = e, { ORDER: u, BITS: d } = l, f = gt(u), p = kt(a, f), { keygen: m, getPublicKey: h, getSharedSecret: g, utils: ee, lengths: _ } = an(e, i), v = {
		prehash: !0,
		lowS: typeof i.lowS != "boolean" || i.lowS,
		format: "compact",
		extraEntropy: !1
	}, te = u * Qt + Zt < c.ORDER;
	function ne(e) {
		return e > u >> Zt;
	}
	function y(e, t) {
		if (!l.isValidNot0(t)) throw Error(`invalid signature ${e}: out of range 1..Point.Fn.ORDER`);
		return t;
	}
	function b() {
		if (!c.isOdd) throw Error("Field doesn't support isOdd");
	}
	function re(e, t, n) {
		return b(), (e === n ? 0 : 2) | Number(c.isOdd(t));
	}
	function ie() {
		if (te) throw Error("\"recovered\" sig type is not supported for cofactor >2 curves");
	}
	function ae(e, t) {
		Yt(t);
		let n = _.signature;
		return w(e, t === "compact" ? n : t === "recovered" ? n + 1 : void 0);
	}
	class x {
		r;
		s;
		recovery;
		constructor(e, t, n) {
			if (this.r = y("r", e), this.s = y("s", t), n != null) {
				if (ie(), ![
					0,
					1,
					2,
					3
				].includes(n)) throw Error("invalid recovery id");
				this.recovery = n;
			}
			Object.freeze(this);
		}
		static fromBytes(e, t = v.format) {
			ae(e, t);
			let n;
			if (t === "der") {
				if (e.length > 2 * l.BYTES + 16) throw new Kt.Err("invalid signature: DER signature too long");
				let { r: t, s: n } = Kt.toSig(w(e), l.BYTES + 1);
				return new x(t, n);
			}
			t === "recovered" && (n = e[0], t = "compact", e = e.subarray(1));
			let r = _.signature / 2, i = e.subarray(0, r), a = e.subarray(r, r * 2);
			return new x(l.fromBytes(i), l.fromBytes(a), n);
		}
		static fromHex(e, t) {
			return this.fromBytes(_e(e), t);
		}
		assertRecovery() {
			let { recovery: e } = this;
			if (e == null) throw Error("invalid recovery id: must be present");
			return e;
		}
		addRecoveryBit(e) {
			return new x(this.r, this.s, e);
		}
		recoverPublicKey(t) {
			let { r: n, s: r } = this, i = this.assertRecovery(), a = i === 2 || i === 3 ? n + u : n;
			if (!c.isValid(a)) throw Error("invalid recovery id: sig.r+curve.n != R.x");
			let o = c.toBytes(a), s = e.fromBytes(T(nn(!(i & 1)), o)), d = l.inv(a), f = se(w(t, void 0, "msgHash")), p = l.create(-f * d), m = l.create(r * d), h = e.BASE.mulAddUnsafe(p, s, m);
			if (h.is0()) throw Error("invalid recovery: point at infinify");
			return h.assertValidity(), h;
		}
		hasHighS() {
			return ne(this.s);
		}
		toBytes(e = v.format) {
			if (Yt(e), e === "der") return _e(Kt.hexFromSig(this));
			let { r: t, s: n } = this, r = l.toBytes(t), i = l.toBytes(n);
			return e === "recovered" ? (ie(), T(Uint8Array.of(this.assertRecovery()), r, i)) : T(r, i);
		}
		toHex(e) {
			return ge(this.toBytes(e));
		}
	}
	Object.freeze(x.prototype), Object.freeze(x);
	let oe = i.bits2int === void 0 ? function(e) {
		if (e.length > 8192) throw Error("input is too large");
		let t = Oe(e), n = e.length * 8 - d;
		return n > 0 ? t >> BigInt(n) : t;
	} : i.bits2int, se = i.bits2int_modN === void 0 ? function(e) {
		return l.create(oe(e));
	} : i.bits2int_modN, ce = Re(d);
	function S(e) {
		return Ie("num < 2^" + d, e, j, ce), l.toBytes(e);
	}
	function le(e, t) {
		return w(e, void 0, "message"), t ? w(r(e), void 0, "prehashed message") : e;
	}
	function C(t, n, r) {
		let { lowS: i, prehash: o, extraEntropy: s } = Xt(r, v);
		t = le(t, o);
		let c = se(t), d = l.fromBytes(n);
		if (!l.isValidNot0(d)) throw Error("invalid private key");
		let m = [S(d), S(c)];
		if (s != null && s !== !1) {
			let e = s === !0 ? a(_.secretKey) : s;
			m.push(w(e, void 0, "extraEntropy"));
		}
		let h = T(...m), g = c;
		function ee(t) {
			let n = oe(t);
			if (!l.isValidNot0(n)) return;
			let r = e.BASE.multiply(n).toAffine(), a = l.create(r.x);
			if (a === j) return;
			let o;
			if (p !== void 0) {
				let e = Oe(_t(p(f), u)), t = l.inv(l.mul(e, n)), r = l.mul(e, g), i = l.mul(e, d);
				o = l.create(t * l.create(r + i * a));
			} else {
				let e = $e(n, u);
				o = l.create(e * l.create(g + a * d));
			}
			if (o === j) return;
			let s = re(r.x, r.y, a), c = o;
			return i && ne(o) && (c = l.neg(o), s ^= 1), new x(a, c, te ? void 0 : s);
		}
		return {
			seed: h,
			k2sig: ee
		};
	}
	function ue(e, t, n = {}) {
		let { seed: i, k2sig: a } = C(e, t, n);
		return ze(r.outputLen, l.BYTES, o)(i, a).toBytes(n.format);
	}
	function de(t, n, r, i = {}) {
		let { lowS: a, prehash: o, format: s } = Xt(i, v);
		if (r = w(r, void 0, "publicKey"), n = le(n, o), !ve(t)) {
			let e = t instanceof x ? ", use sig.toBytes()" : "";
			throw Error("verify expects Uint8Array signature" + e);
		}
		ae(t, s);
		try {
			let i = x.fromBytes(t, s), o = e.fromBytes(r);
			if (o.is0() || a && i.hasHighS()) return !1;
			let { r: c, s: u } = i, d = se(n), f = l.inv(u), p = l.create(d * f), m = l.create(c * f), h = e.BASE.mulAddUnsafe(p, o, m);
			if (h.is0()) return !1;
			let g = h.toAffine();
			return !(l.create(g.x) !== c || s === "recovered" && i.recovery !== re(g.x, g.y, c));
		} catch {
			return !1;
		}
	}
	function fe(e, t, n = {}) {
		let { prehash: r } = Xt(n, v);
		return t = le(t, r), x.fromBytes(e, "recovered").recoverPublicKey(t).toBytes();
	}
	return Object.freeze({
		keygen: m,
		getPublicKey: h,
		getSharedSecret: g,
		utils: ee,
		lengths: _,
		Point: e,
		sign: ue,
		verify: de,
		recoverPublicKey: fe,
		Signature: x,
		hash: r
	});
}
//#endregion
//#region node_modules/.pnpm/@noble+curves@2.4.0/node_modules/@noble/curves/secp256k1.js
var sn = {
	p: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
	n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
	h: BigInt(1),
	a: BigInt(0),
	b: BigInt(7),
	Gx: BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),
	Gy: BigInt("0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8")
}, cn = {
	beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
	basises: [[BigInt("0x3086d221a7d46bcde86c90e49284eb15"), -BigInt("0xe4437ed6010e88286f547fa90abfe4c3")], [BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), BigInt("0x3086d221a7d46bcde86c90e49284eb15")]]
}, ln = /* @__PURE__ */ BigInt(0), un = /* @__PURE__ */ BigInt(2);
function dn(e) {
	let t = sn.p, n = BigInt(3), r = BigInt(6), i = BigInt(11), a = BigInt(22), o = BigInt(23), s = BigInt(44), c = BigInt(88), l = e * e * e % t, u = l * l * e % t, d = k(k(k(u, n, t) * u % t, n, t) * u % t, un, t) * l % t, f = k(d, i, t) * d % t, p = k(f, a, t) * f % t, m = k(p, s, t) * p % t, h = k(k(k(k(k(k(m, c, t) * m % t, s, t) * p % t, n, t) * u % t, o, t) * f % t, r, t) * l % t, un, t);
	if (!fn.eql(fn.sqr(h), e)) throw Error("Cannot find square root");
	return h;
}
var fn = /* @__PURE__ */ mt(sn.p, { sqrt: dn }), pn = /* @__PURE__ */ tn(sn, {
	Fp: fn,
	endo: cn
}), mn = /* @__PURE__ */ on(pn, ue), hn = Object.create(null);
function gn(e, ...t) {
	let n = hn[e];
	if (n === void 0) {
		let t = ue(Ne(e));
		n = T(t, t), hn[e] = n;
	}
	return ue(T(n, ...t));
}
var _n = (e) => e.toBytes(!0).slice(1), vn = ({ x: e }) => fn.toBytes(e), yn = (e) => !fn.isOdd(e);
function bn(e) {
	let { Fn: t, BASE: n } = pn, r = t.fromBytes(w(e, 32, "secretKey")), i = n.multiply(r).toAffine();
	return {
		scalar: yn(i.y) ? r : t.neg(r),
		bytes: vn(i)
	};
}
function xn(e) {
	let t = fn;
	if (!t.isValidNot0(e)) throw Error("invalid x: Fail if x ≥ p");
	let n = t.sqr(e), r = t.add(t.mulN(n, e), BigInt(7)), i = t.sqrt(r);
	yn(i) || (i = t.neg(i));
	let a = pn.fromAffine({
		x: e,
		y: i
	});
	return a.assertValidity(), a;
}
var Sn = Oe;
function Cn(...e) {
	return pn.Fn.create(Sn(gn("BIP0340/challenge", ...e)));
}
function wn(e) {
	return bn(e).bytes;
}
function Tn(e, t, n = re(32)) {
	let { Fn: r, BASE: i } = pn, a = Me(w(e, void 0, "message")), { bytes: o, scalar: s } = bn(t), c = w(n, 32, "auxRand"), l = gn("BIP0340/nonce", r.toBytes(s ^ Sn(gn("BIP0340/aux", c))), o, a), u = r.create(Sn(l));
	if (u === ln) throw Error("sign failed: k is zero");
	let d = i.multiply(u).toAffine(), f = yn(d.y) ? u : r.neg(u), p = vn(d), m = Cn(p, o, a), h = /* @__PURE__ */ new Uint8Array(64);
	if (h.set(p, 0), h.set(r.toBytes(r.create(f + m * s)), 32), !En(h, a, o)) throw Error("sign: Invalid signature produced");
	return h;
}
function En(e, t, n) {
	let { Fp: r, Fn: i, BASE: a } = pn, o = w(e, 64, "signature"), s = w(t, void 0, "message"), c = w(n, 32, "publicKey");
	try {
		let e = xn(Sn(c)), t = o.subarray(0, 32), n = Sn(t);
		if (!r.isValidNot0(n)) return !1;
		let l = Sn(o.subarray(32, 64));
		if (!i.isValidNot0(l)) return !1;
		let u = Cn(t, _n(e), s), d = a.mulAddUnsafe(l, e, i.neg(u)), { x: f, y: p } = d.toAffine();
		return !(d.is0() || !yn(p) || !r.eql(f, n));
	} catch {
		return !1;
	}
}
var Dn = /* @__PURE__ */ (() => {
	let e = (e) => (e = e === void 0 ? re(48) : e, _t(w(e, 48, "seed"), sn.n));
	return Object.freeze({
		keygen: Ht(e, wn),
		getPublicKey: wn,
		sign: Tn,
		verify: En,
		Point: pn,
		utils: Object.freeze({
			randomSecretKey: e,
			taggedHash: gn,
			lift_x: xn,
			pointToBytes: _n
		}),
		lengths: Object.freeze({
			secretKey: 32,
			publicKey: 32,
			publicKeyHasPrefix: !1,
			signature: 64,
			seed: 48
		})
	});
})(), On = /* @__PURE__ */ Uint8Array.from([
	7,
	4,
	13,
	1,
	10,
	6,
	15,
	3,
	12,
	0,
	9,
	5,
	2,
	14,
	11,
	8
]), kn = /* @__PURE__ */ Uint8Array.from(Array(16).fill(0).map((e, t) => t)), An = /* @__PURE__ */ kn.map((e) => (9 * e + 5) % 16), jn = /* @__PURE__ */ (() => {
	let e = [[kn], [An]];
	for (let t = 0; t < 4; t++) for (let n of e) n.push(n[t].map((e) => On[e]));
	return e;
})(), Mn = jn[0], Nn = jn[1], Pn = /* @__PURE__ */ [
	[
		11,
		14,
		15,
		12,
		5,
		8,
		7,
		9,
		11,
		13,
		14,
		15,
		6,
		7,
		9,
		8
	],
	[
		12,
		13,
		11,
		15,
		6,
		9,
		9,
		7,
		12,
		15,
		11,
		13,
		7,
		8,
		7,
		7
	],
	[
		13,
		15,
		14,
		11,
		7,
		7,
		6,
		8,
		13,
		14,
		13,
		12,
		5,
		5,
		6,
		9
	],
	[
		14,
		11,
		12,
		14,
		8,
		6,
		5,
		5,
		15,
		12,
		15,
		14,
		9,
		9,
		8,
		6
	],
	[
		15,
		12,
		13,
		13,
		9,
		5,
		8,
		6,
		14,
		11,
		12,
		11,
		8,
		6,
		5,
		5
	]
].map((e) => Uint8Array.from(e)), Fn = /* @__PURE__ */ Mn.map((e, t) => e.map((e) => Pn[t][e])), In = /* @__PURE__ */ Nn.map((e, t) => e.map((e) => Pn[t][e])), Ln = /* @__PURE__ */ Uint32Array.from([
	0,
	1518500249,
	1859775393,
	2400959708,
	2840853838
]), Rn = /* @__PURE__ */ Uint32Array.from([
	1352829926,
	1548603684,
	1836072691,
	2053994217,
	0
]);
function zn(e, t, n, r) {
	return e === 0 ? t ^ n ^ r : e === 1 ? t & n | ~t & r : e === 2 ? (t | ~n) ^ r : e === 3 ? t & r | n & ~r : t ^ (n | ~r);
}
var Bn = /* @__PURE__ */ new Uint32Array(16), Vn = class extends oe {
	h0 = 1732584193;
	h1 = -271733879;
	h2 = -1732584194;
	h3 = 271733878;
	h4 = -1009589776;
	constructor() {
		super(64, 20, 8, !0);
	}
	get() {
		let { h0: e, h1: t, h2: n, h3: r, h4: i } = this;
		return [
			e,
			t,
			n,
			r,
			i
		];
	}
	set(e, t, n, r, i) {
		this.h0 = e | 0, this.h1 = t | 0, this.h2 = n | 0, this.h3 = r | 0, this.h4 = i | 0;
	}
	_cloneInto(e) {
		return (e ||= new this.constructor()).set(...this.get()), this._cloneIntoMeta(e);
	}
	process(e, t) {
		for (let n = 0; n < 16; n++, t += 4) Bn[n] = e.getUint32(t, !0);
		let n = this.h0 | 0, r = n, i = this.h1 | 0, a = i, o = this.h2 | 0, s = o, c = this.h3 | 0, l = c, u = this.h4 | 0, d = u;
		for (let e = 0; e < 5; e++) {
			let t = 4 - e, f = Ln[e], p = Rn[e], m = Mn[e], g = Nn[e], ee = Fn[e], _ = In[e];
			for (let t = 0; t < 16; t++) {
				let r = h(n + zn(e, i, o, c) + Bn[m[t]] + f, ee[t]) + u | 0;
				n = u, u = c, c = h(o, 10) | 0, o = i, i = r;
			}
			for (let e = 0; e < 16; e++) {
				let n = h(r + zn(t, a, s, l) + Bn[g[e]] + p, _[e]) + d | 0;
				r = d, d = l, l = h(s, 10) | 0, s = a, a = n;
			}
		}
		this.set(this.h1 + o + l | 0, this.h2 + c + d | 0, this.h3 + u + r | 0, this.h4 + n + a | 0, this.h0 + i + s | 0);
	}
	roundClean() {
		f(Bn);
	}
	destroy() {
		this.destroyed = !0, f(this.buffer), this.set(0, 0, 0, 0, 0);
	}
}, Hn = /* @__PURE__ */ b(() => new Vn()), Un = (e) => Object.freeze(e());
function Wn(e) {
	return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in e && e.BYTES_PER_ELEMENT === 1;
}
function M(e) {
	if (!Wn(e)) throw TypeError("Uint8Array expected");
}
function Gn(e, t) {
	return Array.isArray(t) ? t.length === 0 ? !0 : e ? t.every((e) => typeof e == "string") : t.every((e) => Number.isSafeInteger(e)) : !1;
}
function Kn(e) {
	if (typeof e != "function") throw TypeError("function expected");
	return !0;
}
function qn(e, t) {
	if (typeof t != "string") throw TypeError(`${e}: string expected`);
	return !0;
}
function Jn(e, t = "number") {
	if (typeof e != "number") throw TypeError(`${t}: expected number, got ${typeof e}`);
	if (!Number.isSafeInteger(e)) throw RangeError(`${t}: expected safe integer, got ${e}`);
}
function Yn(e, t) {
	if (!Gn(!1, t)) throw TypeError(`${e}: array of numbers expected`);
}
function Xn(...e) {
	let t = (e) => e, n = (e, t) => (n) => e(t(n));
	return {
		encode: e.map((e) => e.encode).reduceRight(n, t),
		decode: e.map((e) => e.decode).reduce(n, t)
	};
}
function Zn(e) {
	return Kn(e), {
		encode: (e) => e,
		decode: (t) => e(t)
	};
}
var Qn = /* @__PURE__ */ (() => {
	let e = [];
	for (let t = 0; t < 40; t++) e.push(2 ** t);
	return e;
})();
function $n(e, t = e.length) {
	let n = Array(t);
	for (let r = 0; r < t; r++) n[r] = e[r];
	return n;
}
var er = /* @__PURE__ */ (() => {
	try {
		let e = new TextDecoder();
		return e.decode(Uint8Array.of(65, 48, 43, 127)) === "A0+" ? e : void 0;
	} catch {
		return;
	}
})(), tr = 8192;
function nr(e) {
	let t = e.length;
	if (er !== void 0 && t >= 12) return er.decode(e);
	if (t <= tr) return String.fromCharCode.apply(null, e);
	let n = "";
	for (let r = 0; r < t; r += tr) n += String.fromCharCode.apply(null, e.subarray(r, r + tr));
	return n;
}
function rr(e) {
	if (Jn(e), e <= 0 || e > 8) throw RangeError("radix2: bits should be in (0..8]");
	let t = Qn[e] - 1;
	return {
		encode: (n) => {
			M(n);
			let r = n.length, i = new Uint8Array(Math.ceil(r * 8 / e)), a = 0, o = 0, s = 0;
			for (let c = 0; c < r;) for (c + 2 < r ? (a = a << 24 | n[c] << 16 | n[c + 1] << 8 | n[c + 2], o += 24, c += 3) : (a = (a << 8 | n[c]) & 65535, o += 8, c++); o -= e, i[s++] = a >> o & t, !(o < e););
			return o > 0 && (i[s] = a << e - o & t), i;
		},
		decode: (t) => {
			let n = t.length, r = new Uint8Array(Math.floor(n * e / 8)), i = 0, a = 0, o = 0;
			for (let s = 0; s < n; s++) for (i = (i << e | t[s]) & 65535, a += e; a >= 8; a -= 8) r[o++] = i >> a - 8 & 255;
			if (i = i << 8 - a & 255, a >= e) throw Error("Excess padding");
			if (i > 0) throw Error(`Non-zero padding: ${i}`);
			return r;
		}
	};
}
function ir(e, t) {
	let n = e.length;
	if (n > 128) throw Error("alphabet: max 128 letters");
	let r = new Uint8Array(n), i = (/* @__PURE__ */ new Int8Array(128)).fill(-1);
	for (let t = 0; t < n; t++) {
		let n = e.charCodeAt(t);
		if (e.codePointAt(t) !== n || n > 127) throw Error("alphabet: single-char ASCII letters only");
		r[t] = n, i[n] = t;
	}
	if (t !== void 0) for (let e of Object.keys(t)) {
		let n = e.charCodeAt(0), r = i[t[e].charCodeAt(0)];
		if (e.length !== 1 || n > 127 || r === void 0 || r === -1) throw Error(`alphabet: invalid alias ${e}`);
		i[n] = r;
	}
	return {
		encode: (e) => {
			let t = new Uint8Array(e.length);
			for (let n = 0; n < e.length; n++) {
				let i = e[n], a = r[i];
				if (a === void 0) throw Error(`alphabet.encode: invalid digit ${i}`);
				t[n] = a;
			}
			return nr(t);
		},
		decode: (t) => {
			qn("decode", t);
			let n = t.length, r = new Uint8Array(n);
			for (let a = 0; a < n; a++) {
				let n = t.charCodeAt(a), o = n < 128 ? i[n] : -1;
				if (o === -1) throw Error(`Unknown letter "${t[a]}". Allowed: ${e}`);
				r[a] = o;
			}
			return r;
		}
	};
}
function ar(e) {
	return Kn(e), function(...t) {
		try {
			return e.apply(null, t);
		} catch {}
	};
}
function or(e, t) {
	if (Jn(e), e <= 0) throw RangeError(`checksum length must be positive: ${e}`);
	Kn(t);
	let n = t;
	return {
		encode(t) {
			M(t);
			let r = n(t).slice(0, e), i = new Uint8Array(t.length + e);
			return i.set(t), i.set(r, t.length), i;
		},
		decode(t) {
			M(t);
			let r = t.slice(0, -e), i = t.slice(-e), a = n(r).slice(0, e);
			for (let t = 0; t < e; t++) if (a[t] !== i[t]) throw Error("Invalid checksum");
			return r;
		}
	};
}
var sr = 656356768, cr = 65536, lr = 2048, ur = 4096, dr = (e, t) => ({
	encode: (n) => {
		M(n);
		let r = n.length;
		if (r === 0) return /* @__PURE__ */ new Uint8Array();
		if (r >= cr) throw Error("invalid length");
		let i = 0;
		for (; i < r - 1 && n[i] === 0;) i++;
		let a = Math.ceil(r / 2), o = new Uint16Array(a), s = r & 1;
		s && (o[0] = n[0]);
		for (let e = s, t = s; e < r; e += 2, t++) o[t] = n[e] << 8 | n[e + 1];
		let c = [], l = 0;
		for (; l < a;) {
			let e = 0;
			for (let n = l; n < a; n++) {
				let r = e * 65536 + o[n], i = Math.floor(r / t);
				e = r - i * t, o[n] = i, i === 0 && n === l && l++;
			}
			c.push(e);
		}
		let u = c.length - 1, d = u * 5;
		for (let t = c[u]; d++, !(t < e); t = Math.floor(t / e));
		let f = new Uint8Array(i + d), p = f.length - 1;
		for (let t = 0; t < u; t++) {
			let n = c[t];
			for (let t = 0; t < 5; t++) f[p--] = n % e, n = Math.floor(n / e);
		}
		for (let t = c[u]; p >= i; t = Math.floor(t / e)) f[p--] = t % e;
		return f;
	},
	decode: (t) => {
		M(t);
		let n = t.length;
		if (n === 0) return /* @__PURE__ */ new Uint8Array();
		if (n >= cr) throw Error("invalid length");
		let r = 0;
		for (; r < n - 1 && t[r] === 0;) r++;
		let i = new Uint16Array(Math.ceil(n * 6 / 16) + 1), a = 0, o = 0, s = n % 5 || 5;
		for (; o < n;) {
			let n = 0, r = 1;
			for (let i = o + s; o < i; o++) {
				let i = t[o];
				if (i >= e) throw Error(`invalid integer: ${i}`);
				n = n * e + i, r *= e;
			}
			s = 5;
			let c = n;
			for (let e = 0; e < a; e++) {
				let t = i[e] * r + c;
				c = Math.floor(t / 65536), i[e] = t - c * 65536;
			}
			for (; c > 0; c = Math.floor(c / 65536)) i[a++] = c % 65536;
		}
		let c = a === 0 ? 1 : a * 2 - (i[a - 1] < 256), l = new Uint8Array(r + c), u = l.length - 1;
		for (let e = 0; e < a; e++) {
			let t = i[e];
			l[u--] = t & 255, u >= r && (l[u--] = t >> 8);
		}
		return l;
	}
}), fr = (e, t) => {
	let n = ir(t);
	return {
		encode(t) {
			if (M(t), t.length > lr) throw Error("invalid length");
			return n.encode(e.encode(t));
		},
		decode(t) {
			if (qn("baseN.decode", t), t.length > ur) throw Error("invalid length");
			return e.decode(n.decode(t));
		}
	};
}, pr = /* @__PURE__ */ dr(58, sr), mr = (e) => fr(pr, e), hr = /* @__PURE__ */ Un(() => mr("123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz")), gr = (e) => {
	Kn(e);
	let t = e;
	return Xn(or(4, (e) => t(t(e))), hr);
}, _r = /* @__PURE__ */ ir("qpzry9x8gf2tvdw0s3jn54khce6mua7l"), vr = /^[\x21-\x60\x7b-\x7e]+$/;
function yr(e, t) {
	for (let n = 0; n < t.length; n++) {
		let r = t.charCodeAt(n);
		if (r < 33 || r > 126) throw Error(`${e}: printable ASCII expected`);
	}
}
function br(e) {
	let t = e.length, n = new Uint8Array(t);
	for (let r = 0; r < t; r++) {
		let t = e[r];
		if (t < 0 || t >= 32) throw Error(`alphabet.encode: invalid digit ${t}`);
		n[r] = t;
	}
	return n;
}
var xr = [
	996825010,
	642813549,
	513874426,
	1027748829,
	705979059
];
function Sr(e) {
	let t = e >> 25, n = (e & 33554431) << 5;
	for (let e = 0; e < xr.length; e++) (t >> e & 1) == 1 && (n ^= xr[e]);
	return n;
}
function Cr(e, t, n = 1) {
	let r = e.length, i = 1;
	for (let t = 0; t < r; t++) {
		let n = e.charCodeAt(t);
		if (n < 33 || n > 126) throw Error(`Invalid prefix (${e})`);
		i = Sr(i) ^ n >> 5;
	}
	i = Sr(i);
	for (let t = 0; t < r; t++) i = Sr(i) ^ e.charCodeAt(t) & 31;
	for (let e of t) i = Sr(i) ^ e;
	for (let e = 0; e < 6; e++) i = Sr(i);
	i ^= n;
	let a = /* @__PURE__ */ new Uint8Array(6);
	for (let e = 0; e < 6; e++) a[e] = i >>> 5 * (5 - e) & 31;
	return _r.encode(a);
}
function wr(e) {
	let t = e === "bech32" ? 1 : 734539939, n = rr(5), r = (e) => {
		M(e);
		let t = e.length, n = Array(Math.ceil(t * 8 / 5)), r = 0, i = 0, a = 0;
		for (let o = 0; o < t; o++) for (r = r << 8 | e[o], i += 8; i >= 5; i -= 5) n[a++] = r >> i - 5 & 31;
		return i > 0 && (n[a] = r << 5 - i & 31), n;
	}, i = (e) => {
		Yn("radix2.decode", e);
		let t = e.length, r = new Uint8Array(t);
		for (let n = 0; n < t; n++) {
			let t = e[n];
			if (t < 0 || t >= 32) throw Error(`convertRadix2: invalid word=${t}`);
			r[n] = t;
		}
		return n.decode(r);
	}, a = ar(i);
	function o(e, n, r = 90) {
		qn("bech32.encode prefix", e), r !== !1 && Jn(r, "limit"), Wn(n) && (n = $n(n)), Yn("bech32.encode", n);
		let i = e.length;
		if (i === 0) throw TypeError(`Invalid prefix length ${i}`);
		let a = i + 7 + n.length;
		if (r !== !1 && a > r) throw TypeError(`Length ${a} exceeds limit ${r}`);
		yr("bech32.encode prefix", e);
		let o = e.toLowerCase(), s = Cr(o, n, t);
		return `${o}1${_r.encode(br(n))}${s}`;
	}
	function s(e, n = 90) {
		qn("bech32.decode input", e), n !== !1 && Jn(n, "limit");
		let r = e.length;
		if (r < 8 || n !== !1 && r > n) throw TypeError(`invalid string length ${r}, expected (8..${n})`);
		let i = e.toLowerCase();
		if (e !== i && !vr.test(e)) throw yr("bech32.decode input", e), Error("mixed-case string not allowed");
		let a = i.lastIndexOf("1");
		if (a === 0 || a === -1) throw Error("invalid separator \"1\"");
		let o = i.slice(0, a), s = i.slice(a + 1);
		if (s.length < 6) throw Error("invalid data length");
		let c = _r.decode(s), l = $n(c, c.length - 6), u = Cr(o, l, t);
		if (!s.endsWith(u)) throw Error(`Invalid checksum in ${e}`);
		return {
			prefix: o,
			words: l
		};
	}
	let c = ar(s);
	function l(e, t = 90) {
		let { prefix: n, words: r } = s(e, t);
		return {
			prefix: n,
			words: r,
			bytes: i(r)
		};
	}
	function u(e, t) {
		return o(e, r(t));
	}
	return {
		encode: o,
		decode: s,
		encodeFromBytes: u,
		decodeToBytes: l,
		decodeUnsafe: c,
		fromWords: i,
		fromWordsUnsafe: a,
		toWords: r
	};
}
var Tr = /* @__PURE__ */ Un(() => wr("bech32")), Er = /* @__PURE__ */ Un(() => wr("bech32m")), Dr = typeof "".isWellFormed == "function" ? (e) => e.isWellFormed() : (e) => {
	try {
		return encodeURI(e) !== null;
	} catch {
		return !1;
	}
}, Or = (e) => /* @__PURE__ */ TypeError(`invalid utf8 at byte ${e}`), kr = /* @__PURE__ */ Un(() => ({
	encode(e) {
		M(e);
		let t = "";
		for (let n = 0; n < e.length;) {
			let r = e[n++];
			if (r < 128) {
				t += String.fromCharCode(r);
				continue;
			}
			if (r < 194 || n >= e.length) throw Or(n - 1);
			let i = e[n++];
			if ((i & 192) != 128) throw Or(n - 1);
			let a = (r & 31) << 6 | i & 63;
			if (r >= 224) {
				if (n >= e.length) throw Or(n - 1);
				let t = e[n++];
				if ((t & 192) != 128 || r === 224 && i < 160 || r === 237 && i >= 160) throw Or(n - 1);
				if (a = (r & 15) << 12 | (i & 63) << 6 | t & 63, r >= 240) {
					if (n >= e.length) throw Or(n - 1);
					let o = e[n++];
					if (r > 244 || (o & 192) != 128 || r === 240 && i < 144 || r === 244 && i >= 144) throw Or(n - 1);
					a = (r & 7) << 18 | (i & 63) << 12 | (t & 63) << 6 | o & 63;
				}
			}
			a < 65536 ? t += String.fromCharCode(a) : (a -= 65536, t += String.fromCharCode((a >> 10) + 55296, (a & 1023) + 56320));
		}
		return t;
	},
	decode(e) {
		if (qn("utf8", e), !Dr(e)) throw TypeError("utf8 expected well-formed string");
		let t = new Uint8Array(e.length * 3), n = 0;
		for (let r = 0; r < e.length; r++) {
			let i = e.charCodeAt(r);
			if (i < 128) {
				t[n++] = i;
				continue;
			}
			if (i >= 55296 && i <= 57343) {
				let t = e.charCodeAt(++r);
				i = 65536 + (i - 55296 << 10) + t - 56320;
			}
			i >= 65536 ? (t[n++] = i >> 18 | 240, t[n++] = i >> 12 & 63 | 128) : i >= 2048 ? t[n++] = i >> 12 | 224 : t[n++] = i >> 6 | 192, i >= 2048 && (t[n++] = i >> 6 & 63 | 128), t[n++] = i & 63 | 128;
		}
		return t.subarray(0, n);
	}
})), Ar = /* @__PURE__ */ Un(() => {
	let e, t, n = {
		encode(e) {
			return M(e), (t ||= new TextDecoder("utf-8", {
				ignoreBOM: !0,
				fatal: !0
			})).decode(e);
		},
		decode(t) {
			if (qn("utf8", t), !Dr(t)) throw TypeError("utf8 expected well-formed string");
			return (e ||= new TextEncoder()).encode(t);
		}
	};
	return {
		encode: typeof TextDecoder == "function" ? n.encode : kr.encode,
		decode: typeof TextEncoder == "function" ? n.decode : kr.decode
	};
}), jr = /* @__PURE__ */ Un(() => Xn(rr(4), ir("0123456789abcdef", {
	A: "a",
	B: "b",
	C: "c",
	D: "d",
	E: "e",
	F: "f"
}), Zn((e) => {
	if (qn("hex", e), e.length % 2 != 0) throw TypeError(`hex.decode: odd-length string (${e.length})`);
	return e;
}))), Mr = typeof Uint8Array.from([]).toHex == "function" && typeof Uint8Array.fromHex == "function", Nr = {
	encode(e) {
		return M(e), e.toHex();
	},
	decode(e) {
		return qn("hex", e), Uint8Array.fromHex(e);
	}
}, Pr = /* @__PURE__ */ Un(() => Mr ? Nr : jr), Fr = /* @__PURE__ */ Uint8Array.of(), Ir = /* @__PURE__ */ Uint8Array.of(0), Lr = /* @__PURE__ */ new Set([
	"__proto__",
	"constructor",
	"prototype"
]), Rr = (e, t) => {
	if (typeof e != "string") throw Error(`${t} should be string, got ${typeof e}`);
	if (e.includes("..")) throw TypeError(`${t} ${e} cannot contain path parent ..`);
	if (e.includes("/")) throw TypeError(`${t} ${e} cannot contain path separator /`);
	if (Lr.has(e)) throw Error(`${t} ${e} is reserved`);
};
function zr(e, t) {
	if (e.length !== t.length) return !1;
	for (let n = 0; n < e.length; n++) if (e[n] !== t[n]) return !1;
	return !0;
}
function Br(e) {
	if (e.length === 1) {
		let t = e[0];
		return (e, n = 0) => {
			let r = e.indexOf(t, n);
			return r === -1 ? void 0 : r;
		};
	}
	let t = new Uint32Array(e.length);
	for (let n = 1, r = 0; n < e.length; n++) {
		for (; r && e[n] !== e[r];) r = t[r - 1];
		e[n] === e[r] && (t[n] = ++r);
	}
	return (n, r = 0) => {
		for (let i = r, a = 0; i < n.length; i++) {
			for (; a && n[i] !== e[a];) a = t[a - 1];
			if (n[i] === e[a] && ++a === e.length) return i - e.length + 1;
		}
	};
}
var Vr = (e, t, n = 0) => Br(e)(t, n);
function Hr(e, t) {
	let n = N(e), r = N(t);
	return n || r ? n && r && zr(e, t) : e === t;
}
function N(e) {
	return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in e && e.BYTES_PER_ELEMENT === 1;
}
function Ur(...e) {
	let t = 0;
	for (let n = 0; n < e.length; n++) {
		let r = e[n];
		if (!N(r)) throw Error("Uint8Array expected");
		t += r.length;
	}
	let n = new Uint8Array(t);
	for (let t = 0, r = 0; t < e.length; t++) {
		let i = e[t];
		n.set(i, r), r += i.length;
	}
	return n;
}
var Wr = (e) => new DataView(e.buffer, e.byteOffset, e.byteLength), Gr = /* @__PURE__ */ BigInt(0), Kr = /* @__PURE__ */ BigInt(1), qr = /* @__PURE__ */ BigInt(2), Jr = /* @__PURE__ */ BigInt(8), Yr = /* @__PURE__ */ BigInt(10), Xr = /* @__PURE__ */ BigInt(255);
function Zr(e) {
	return Object.prototype.toString.call(e) === "[object Object]";
}
function P(e) {
	return Number.isSafeInteger(e);
}
var Qr = (e, t) => Object.prototype.hasOwnProperty.call(e, t), $r = /* @__PURE__ */ Object.freeze({
	equalBytes: zr,
	isBytes: N,
	isCoder: R,
	checkBounds: oi,
	concatBytes: Ur,
	createView: Wr,
	isPlainObject: Zr
}), ei = (e) => {
	if (e !== null && typeof e != "string" && !R(e) && !N(e) && !P(e)) throw TypeError(`lengthCoder: expected null | number | Uint8Array | CoderType, got ${e} (${typeof e})`);
	if (typeof e == "number" && e < 0) throw Error(`lengthCoder: wrong length=${e}`);
	if (N(e) && !e.length) throw Error("lengthCoder: empty terminator");
	return {
		encodeStream(t, n) {
			if (e === null) return;
			if (R(e)) return e.encodeStream(t, n);
			let r;
			if (typeof e == "number" ? r = e : typeof e == "string" && (r = ti.resolve(t.stack, e)), typeof r == "bigint" && (r = Number(r)), !P(r) || r < 0 || r !== n) throw t.err(`Wrong length: ${r} len=${e} exp=${n} (${typeof n})`);
		},
		decodeStream(t) {
			let n;
			if (R(e) ? n = e.decodeStream(t) : typeof e == "number" ? n = e : typeof e == "string" && (n = ti.resolve(t.stack, e)), typeof n == "bigint") n = Number(n);
			else if (typeof n != "number") throw t.err(`Wrong length: ${n}`);
			if (!P(n) || n < 0) throw t.err(`Wrong length: ${n}`);
			return n;
		}
	};
}, F = /* @__PURE__ */ Object.freeze({
	BITS: 32,
	FULL_MASK: -1 >>> 0,
	len: (e) => {
		if (!P(e) || e < 0) throw Error(`wrong len=${e}`);
		return Math.ceil(e / 32);
	},
	create: (e) => new Uint32Array(F.len(e)),
	clean: (e) => e.fill(0),
	debug: (e) => Array.from(e).map((e) => (e >>> 0).toString(2).padStart(32, "0")),
	checkLen: (e, t) => {
		if (F.len(t) !== e.length) throw Error(`wrong length=${e.length}. Expected: ${F.len(t)}`);
	},
	chunkLen: (e, t, n) => {
		if (!P(e) || e < 0) throw Error(`wrong bsLen=${e}`);
		if (!P(t) || t < 0) throw Error(`wrong pos=${t}`);
		if (!P(n) || n < 0) throw Error(`wrong len=${n}`);
		if (t > e - n) throw Error(`wrong range=${t}/${n} of ${e}`);
	},
	set: (e, t, n, r = !0) => !P(t) || t < 0 || t >= e.length || !r && (e[t] & n) !== 0 ? !1 : (e[t] |= n, !0),
	pos: (e, t) => ({
		chunk: Math.floor((e + t) / 32),
		mask: 1 << 32 - (e + t) % 32 - 1
	}),
	indices: (e, t, n = !1) => {
		F.checkLen(e, t);
		let { FULL_MASK: r, BITS: i } = F, a = i - t % i, o = a ? r >>> a << a : r, s = [];
		for (let t = 0; t < e.length; t++) {
			let r = e[t];
			if (n && (r = ~r), t === e.length - 1 && (r &= o), r !== 0) for (let e = 0; e < i; e++) {
				let n = 1 << i - e - 1;
				r & n && s.push(t * i + e);
			}
		}
		return s;
	},
	range: (e) => {
		let t = [], n;
		for (let r of e) n === void 0 || r !== n.pos + n.length ? t.push(n = {
			pos: r,
			length: 1
		}) : n.length += 1;
		return t;
	},
	rangeDebug: (e, t, n = !1) => `[${F.range(F.indices(e, t, n)).map((e) => `(${e.pos}/${e.length})`).join(", ")}]`,
	setRange: (e, t, n, r, i = !0) => {
		if (F.chunkLen(t, n, r), r === 0) return !0;
		let { FULL_MASK: a, BITS: o } = F, s = n % o ? Math.floor(n / o) : void 0, c = n + r, l = c % o ? Math.floor(c / o) : void 0, u = (t, n) => t >= 0 && t < e.length && (e[t] & n) === 0;
		if (!i) {
			if (s !== void 0 && s === l) {
				if (!u(s, a >>> o - r << o - r - n)) return !1;
			} else {
				if (s !== void 0 && !u(s, a >>> n % o)) return !1;
				let e = s === void 0 ? n / o : s + 1, t = l === void 0 ? c / o : l;
				for (let n = e; n < t; n++) if (!u(n, a)) return !1;
				if (l !== void 0 && s !== l && !u(l, a << o - c % o)) return !1;
			}
		}
		if (s !== void 0 && s === l) return F.set(e, s, a >>> o - r << o - r - n, i);
		if (s !== void 0 && !F.set(e, s, a >>> n % o, i)) return !1;
		let d = s === void 0 ? n / o : s + 1, f = l === void 0 ? c / o : l;
		for (let t = d; t < f; t++) if (!F.set(e, t, a, i)) return !1;
		return !(l !== void 0 && s !== l && !F.set(e, l, a << o - c % o, i));
	}
}), ti = /* @__PURE__ */ Object.freeze({
	pushObj: (e, t, n) => {
		e.push({ obj: t }), n(), e.pop();
	},
	path: (e) => {
		let t = [];
		for (let n of e) n.field !== void 0 && t.push(n.field === "" ? "\"\"" : `${n.field}`);
		return t.join("/");
	},
	err: (e, t, n) => {
		let r = `${e}(${ti.path(t)}): ${typeof n == "string" ? n : n.message}`, i = n instanceof TypeError ? TypeError(r) : n instanceof RangeError ? RangeError(r) : Error(r);
		if (n instanceof Error && n.stack) {
			let e = `${n.name}: ${n.message}`, t = `${i.name}: ${i.message}`;
			i.stack = n.stack.startsWith(e) ? `${t}${n.stack.slice(e.length)}` : n.stack;
		}
		return i;
	},
	resolve: (e, t) => {
		let n = t.split("/"), r = e.map((e) => e.obj), i = 0;
		for (; i < n.length && n[i] === ".."; i++) r.pop();
		let a = r.pop();
		for (; i < n.length; i++) {
			if (!a || a[n[i]] === void 0) return;
			a = a[n[i]];
		}
		return a;
	}
}), ni = class e {
	pos = 0;
	data;
	opts;
	stack;
	parent;
	parentOffset;
	bitBuf = 0;
	bitPos = 0;
	bs;
	view;
	constructor(e, t = {}, n = [], r = void 0, i = 0) {
		if (!N(e)) throw TypeError(`Reader: expected Uint8Array, got ${typeof e}`);
		if (!Zr(t)) throw TypeError(`ReaderOpts: expected plain object, got ${t}`);
		if (t.allowUnreadBytes !== void 0 && typeof t.allowUnreadBytes != "boolean") throw TypeError(`ReaderOpts.allowUnreadBytes: expected boolean, got ${typeof t.allowUnreadBytes}`);
		if (t.allowMultipleReads !== void 0 && typeof t.allowMultipleReads != "boolean") throw TypeError(`ReaderOpts.allowMultipleReads: expected boolean, got ${typeof t.allowMultipleReads}`);
		this.data = e, this.opts = t, this.stack = n, this.parent = r, this.parentOffset = i, this.view = Wr(e);
	}
	_enablePointers() {
		if (this.parent) return this.parent._enablePointers();
		this.bs || (this.bs = F.create(this.data.length), F.setRange(this.bs, this.data.length, 0, this.pos, this.opts.allowMultipleReads));
	}
	markBytesBS(e, t) {
		return this.parent ? this.parent.markBytesBS(this.parentOffset + e, t) : !t || !this.bs || F.setRange(this.bs, this.data.length, e, t, !1);
	}
	markBytes(e) {
		let t = this.pos, n = this.markBytesBS(t, e);
		if (!this.opts.allowMultipleReads && !n) throw this.err(`multiple read pos=${t} len=${e}`);
		return this.pos += e, n;
	}
	pushObj(e, t) {
		return ti.pushObj(this.stack, e, t);
	}
	enterField(e) {
		let t = this.stack[this.stack.length - 1];
		if (t === void 0 || t.field !== void 0) throw this.err(`enterField: invalid stack state, field=${e}`);
		t.field = e;
	}
	exitField() {
		this.stack[this.stack.length - 1].field = void 0;
	}
	readView(e, t) {
		if (!P(e) || e < 0) throw this.err(`readView: wrong length=${e}`);
		if (this.pos + e > this.data.length) throw this.err("readView: Unexpected end of buffer");
		let n = t(this.view, this.pos);
		return this.markBytes(e), n;
	}
	absBytes(e) {
		if (!P(e) || e < 0 || e > this.data.length) throw Error("Unexpected end of buffer");
		return this.data.subarray(e);
	}
	finish() {
		if (!this.opts.allowUnreadBytes) {
			if (this.bitPos) throw this.err(`${this.bitPos} bits left after unpack: ${Pr.encode(this.data.subarray(this.pos))}`);
			if (this.bs && !this.parent) {
				let e = F.indices(this.bs, this.data.length, !0);
				if (e.length) {
					let t = F.range(e).map(({ pos: e, length: t }) => `(${e}/${t})[${Pr.encode(this.data.subarray(e, e + t))}]`).join(", ");
					throw this.err(`unread byte ranges: ${t} (total=${this.data.length})`);
				}
				return;
			}
			if (!this.isEnd()) throw this.err(`${this.leftBytes} bytes ${this.bitPos} bits left after unpack: ${Pr.encode(this.data.subarray(this.pos))}`);
		}
	}
	err(e) {
		return ti.err("Reader", this.stack, e);
	}
	offsetReader(t) {
		if (!P(t) || t < 0 || t > this.data.length) throw this.err("offsetReader: Unexpected end of buffer");
		return new e(this.absBytes(t), this.opts, this.stack, this, t);
	}
	bytes(e, t = !1) {
		if (this.bitPos) throw this.err("readBytes: bitPos not empty");
		if (!P(e) || e < 0) throw this.err(`readBytes: wrong length=${e}`);
		if (this.pos + e > this.data.length) throw this.err("readBytes: Unexpected end of buffer");
		let n = this.data.subarray(this.pos, this.pos + e);
		return t || this.markBytes(e), n;
	}
	byte(e = !1) {
		if (this.bitPos) throw this.err("readByte: bitPos not empty");
		if (this.pos + 1 > this.data.length) throw this.err("readByte: Unexpected end of buffer");
		let t = this.data[this.pos];
		return e || this.markBytes(1), t;
	}
	get leftBytes() {
		return this.data.length - this.pos;
	}
	get totalBytes() {
		return this.data.length;
	}
	isEnd() {
		return this.pos >= this.data.length && !this.bitPos;
	}
	progress() {
		return this.pos * 8 - this.bitPos;
	}
	bits(e) {
		if (!P(e) || e < 0) throw this.err(`BitReader: wrong length=${e}`);
		if (e > 32) throw this.err("BitReader: cannot read more than 32 bits in single call");
		let t = 0;
		for (; e;) {
			this.bitPos ||= (this.bitBuf = this.byte(), 8);
			let n = Math.min(e, this.bitPos);
			this.bitPos -= n, t = t << n | this.bitBuf >> this.bitPos & 2 ** n - 1, this.bitBuf &= 2 ** this.bitPos - 1, e -= n;
		}
		return t >>> 0;
	}
	find(e, t = this.pos) {
		if (!N(e)) throw this.err(`find: needle is not bytes! ${e}`);
		if (this.bitPos) throw this.err("find: bitPos not empty");
		if (!e.length) throw this.err("find: needle is empty");
		if (!P(t) || t < 0) throw this.err(`find: wrong pos=${t}`);
		return Vr(e, this.data, t);
	}
}, ri = class {
	pos = 0;
	stack;
	buffers = [];
	chunks = [];
	chunk;
	chunkView;
	chunkPos = 0;
	run;
	nextChunkSize = 0;
	ptrs = [];
	bitBuf = 0;
	bitPos = 0;
	finished = !1;
	constructor(e = []) {
		this.stack = e;
	}
	carve(e) {
		if (this.chunk === void 0 || this.chunk.length - this.chunkPos < e) {
			let t = Math.max(e, this.nextChunkSize, 64);
			this.nextChunkSize = Math.min(t * 8, 4096), this.chunk = new Uint8Array(t), this.chunkView = void 0, this.chunkPos = 0, this.run = void 0, this.chunks.push(this.chunk);
		}
		let t = this.chunkPos;
		return this.run === void 0 ? (this.run = {
			chunk: this.chunk,
			start: t,
			end: t + e
		}, this.buffers.push(this.run)) : this.run.end += e, this.chunkPos = t + e, this.pos += e, t;
	}
	pushObj(e, t) {
		return ti.pushObj(this.stack, e, t);
	}
	enterField(e) {
		let t = this.stack[this.stack.length - 1];
		if (t === void 0 || t.field !== void 0) throw this.err(`enterField: invalid stack state, field=${e}`);
		t.field = e;
	}
	exitField() {
		this.stack[this.stack.length - 1].field = void 0;
	}
	writeView(e, t) {
		if (this.finished) throw this.err("buffer: finished");
		if (!P(e) || e < 0 || e > 8) throw Error(`wrong writeView length=${e}`);
		if (this.bitPos) throw this.err("writeBytes: ends with non-empty bit buffer");
		let n = this.carve(e);
		this.chunkView === void 0 && (this.chunkView = Wr(this.chunk)), t(this.chunkView, n);
	}
	err(e) {
		return ti.err("Writer", this.stack, e);
	}
	bytes(e) {
		if (this.finished) throw this.err("buffer: finished");
		if (this.bitPos) throw this.err("writeBytes: ends with non-empty bit buffer");
		if (!N(e)) throw this.err(`writeBytes: expected Uint8Array, got ${typeof e}`);
		this.buffers.push(e), this.run = void 0, this.pos += e.length;
	}
	byte(e) {
		if (this.finished) throw this.err("buffer: finished");
		if (this.bitPos) throw this.err("writeByte: ends with non-empty bit buffer");
		if (!P(e) || e < 0 || e > 255) throw this.err(`writeByte: wrong value=${e}`);
		let t = this.carve(1);
		this.chunk[t] = e;
	}
	finish(e = !0) {
		if (this.finished) throw this.err("buffer: finished");
		if (this.bitPos) throw this.err("buffer: ends with non-empty bit buffer");
		let t = this.buffers, n = 0;
		for (let e = 0; e < t.length; e++) {
			let r = t[e];
			n += N(r) ? r.length : r.end - r.start;
		}
		for (let e = 0; e < this.ptrs.length; e++) n += this.ptrs[e].buffer.length;
		let r = new Uint8Array(n), i = 0;
		for (let e = 0; e < t.length; e++) {
			let n = t[e];
			N(n) ? (r.set(n, i), i += n.length) : (r.set(n.chunk.subarray(n.start, n.end), i), i += n.end - n.start);
		}
		for (let e = 0; e < this.ptrs.length; e++) r.set(this.ptrs[e].buffer, i), i += this.ptrs[e].buffer.length;
		for (let e = this.pos, t = 0; t < this.ptrs.length; t++) {
			let n = this.ptrs[t];
			r.set(n.ptr.encode(e), n.pos), e += n.buffer.length;
		}
		if (e) {
			for (let e of this.chunks) e.fill(0);
			this.chunks = [], this.chunk = void 0, this.chunkView = void 0, this.chunkPos = 0, this.run = void 0, this.buffers = [];
			for (let e of this.ptrs) e.buffer.fill(0);
			this.ptrs = [], this.finished = !0, this.bitBuf = 0;
		}
		return r;
	}
	bits(e, t) {
		if (this.finished) throw this.err("buffer: finished");
		if (!P(t) || t < 0) throw this.err(`writeBits: wrong length=${t}`);
		if (t > 32) throw this.err("writeBits: cannot write more than 32 bits in single call");
		if (!P(e) || e < 0) throw this.err(`writeBits: wrong value=${e}`);
		if (e >= 2 ** t) throw this.err(`writeBits: value (${e}) >= 2**bits (${t})`);
		for (; t;) {
			let n = Math.min(t, 8 - this.bitPos);
			if (this.bitBuf = this.bitBuf << n | e >> t - n, this.bitPos += n, t -= n, e &= 2 ** t - 1, this.bitPos === 8) {
				this.bitPos = 0;
				let e = this.carve(1);
				this.chunk[e] = this.bitBuf;
			}
		}
	}
}, ii = (e) => Uint8Array.from(e).reverse();
function ai(e, t, n, r) {
	if (!e.length) return;
	let i = t ? ii(e) : e, a = () => {
		throw r("bigint: non-minimal encoding");
	};
	if (!n) {
		i[0] === 0 && a();
		return;
	}
	i[0] === 0 && (i.length === 1 || !(i[1] & 128)) && a(), i.length > 1 && i[0] === 255 && i[1] & 128 && a();
}
function oi(e, t, n) {
	if (n) {
		if (t <= Gr) throw Error(`checkBounds: signed bits must be positive, got ${t}`);
		let n = qr ** (t - Kr);
		if (e < -n || e >= n) throw Error(`value out of signed bounds. Expected ${-n} <= ${e} < ${n}`);
	} else {
		let n = qr ** t;
		if (Gr > e || e >= n) throw Error(`value out of unsigned bounds. Expected 0 <= ${e} < ${n}`);
	}
}
function si(e) {
	let t = e;
	return {
		encodeStream: t.encodeStream,
		decodeStream: t.decodeStream,
		size: t.size,
		encode: (e) => {
			let n = new ri();
			return t.encodeStream(n, e), n.finish();
		},
		decode: (e, n = {}) => {
			if (!N(e)) throw TypeError(`decode: expected Uint8Array, got ${typeof e}`);
			let r = new ni(e, n), i = t.decodeStream(r);
			return r.finish(), i;
		}
	};
}
function I(e, t) {
	if (!R(e)) throw TypeError(`validate: invalid inner value ${e}`);
	if (typeof t != "function") throw TypeError("validate: fn should be function");
	return si({
		size: e.size,
		encodeStream: (n, r) => {
			let i;
			try {
				i = t(r);
			} catch (e) {
				throw n.err(e);
			}
			e.encodeStream(n, i);
		},
		decodeStream: (n) => {
			let r = e.decodeStream(n);
			try {
				return t(r);
			} catch (e) {
				throw n.err(e);
			}
		}
	});
}
var L = (e) => {
	let t = e;
	if (!Zr(t)) throw TypeError(`wrap: invalid inner value ${t}`);
	if (typeof t.encodeStream != "function") throw TypeError("wrap: encodeStream should be function");
	if (typeof t.decodeStream != "function") throw TypeError("wrap: decodeStream should be function");
	if (t.size !== void 0 && (!P(t.size) || t.size < 0)) throw TypeError(`wrap: invalid size ${t.size}`);
	if (t.validate !== void 0 && typeof t.validate != "function") throw TypeError("wrap: validate should be function");
	let n = si(t);
	return t.validate === void 0 ? n : I(n, t.validate);
}, ci = (e) => Zr(e) && typeof e.decode == "function" && typeof e.encode == "function";
function R(e) {
	return Zr(e) && ci(e) && typeof e.encodeStream == "function" && typeof e.decodeStream == "function" && (e.size === void 0 || P(e.size) && e.size >= 0);
}
function li() {
	return {
		encode: (e) => {
			if (!Array.isArray(e)) throw Error("array expected");
			let t = {}, n = /* @__PURE__ */ new Set();
			for (let r of e) {
				if (!Array.isArray(r) || r.length !== 2) throw Error("array of two elements expected");
				let e = r[0], i = r[1];
				if (Rr(e, "dict: key"), n.has(e)) throw Error(`key(${e}) appears twice in struct`);
				n.add(e), t[e] = i;
			}
			return t;
		},
		decode: (e) => {
			if (!Zr(e)) throw Error(`expected plain object, got ${e}`);
			for (let t in e) Rr(t, "dict: key");
			return Object.entries(e);
		}
	};
}
var ui = /* @__PURE__ */ Object.freeze({
	encode: (e) => {
		if (typeof e != "bigint") throw Error(`expected bigint, got ${typeof e}`);
		if (e > BigInt(2 ** 53 - 1)) throw Error(`element bigger than MAX_SAFE_INTEGER=${e}`);
		if (e < BigInt(-(2 ** 53 - 1))) throw Error(`element smaller than MIN_SAFE_INTEGER=${e}`);
		return Number(e);
	},
	decode: (e) => {
		if (!P(e)) throw Error("element is not a safe integer");
		return BigInt(e);
	}
});
function di(e) {
	if (!Zr(e)) throw Error("plain object expected");
	return {
		encode: (t) => {
			if (!P(t) || !(t in e)) throw Error(`wrong value ${t}`);
			return e[t];
		},
		decode: (t) => {
			if (typeof t != "string") throw Error(`wrong value ${typeof t}`);
			let n = e[t];
			if (!Qr(e, t) || !P(n)) throw Error(`wrong value ${t}`);
			return n;
		}
	};
}
function fi(e, t = !1) {
	if (!P(e) || e < 0) throw Error(`decimal/precision: wrong value ${e}`);
	if (typeof t != "boolean") throw Error(`decimal/round: expected boolean, got ${typeof t}`);
	let n = Yr ** BigInt(e);
	return {
		encode: (t) => {
			if (typeof t != "bigint") throw Error(`expected bigint, got ${typeof t}`);
			let n = (t < Gr ? -t : t).toString(10), r = n.length - e;
			r < 0 && (n = n.padStart(n.length - r, "0"), r = 0);
			let i = n.length - 1;
			for (; i >= r && n[i] === "0"; i--);
			let a = n.slice(0, r), o = n.slice(r, i + 1);
			return a ||= "0", t < Gr && (a = "-" + a), o ? `${a}.${o}` : a;
		},
		decode: (r) => {
			if (typeof r != "string") throw Error(`expected string, got ${typeof r}`);
			let i = !1;
			if (r.startsWith("-") && (i = !0, r = r.slice(1)), !/^(0|[1-9]\d*)(\.\d+)?$/.test(r)) throw Error(`wrong string value=${r}`);
			let a = r.indexOf(".");
			a = a === -1 ? r.length : a;
			let o = r.slice(0, a), s = r.slice(a + 1).replace(/0+$/, ""), c = BigInt(o) * n;
			if (!t && s.length > e) throw Error(`fractional part cannot be represented with this precision (num=${r}, prec=${e})`);
			let l = Math.min(s.length, e), u = c + BigInt(s.slice(0, l)) * Yr ** BigInt(e - l);
			if (i && u === Gr) throw Error("negative zero is not allowed");
			return i ? -u : u;
		}
	};
}
function pi(e) {
	if (!Array.isArray(e)) throw Error(`expected array, got ${typeof e}`);
	for (let t of e) if (!ci(t)) throw Error(`wrong base coder ${t}`);
	return {
		encode: (t) => {
			for (let n of e) {
				let e;
				try {
					e = n.encode(t);
				} catch {
					continue;
				}
				if (e !== void 0) return e;
			}
			throw Error(`match/encode: cannot find match in ${t}`);
		},
		decode: (t) => {
			for (let n of e) {
				let e;
				try {
					e = n.decode(t);
				} catch {
					continue;
				}
				if (e !== void 0) return e;
			}
			throw Error(`match/decode: cannot find match in ${t}`);
		}
	};
}
var mi = (e) => {
	if (!ci(e)) throw Error("BaseCoder expected");
	return {
		encode: (t) => e.decode(t),
		decode: (t) => e.encode(t)
	};
}, hi = /* @__PURE__ */ Object.freeze({
	dict: li,
	numberBigint: ui,
	tsEnum: di,
	decimal: fi,
	match: pi,
	reverse: mi
}), gi = (e, t = !1, n = !1, r = !0, i = !1) => {
	if (!P(e) || e <= 0) throw Error(`bigint/size: wrong value ${e}`);
	if (typeof t != "boolean") throw Error(`bigint/le: expected boolean, got ${typeof t}`);
	if (typeof n != "boolean") throw Error(`bigint/signed: expected boolean, got ${typeof n}`);
	if (typeof r != "boolean") throw Error(`bigint/sized: expected boolean, got ${typeof r}`);
	if (typeof i != "boolean") throw Error(`bigint/minimal: expected boolean, got ${typeof i}`);
	let a = BigInt(e), o = qr ** (Jr * a - Kr);
	return L({
		size: r ? e : void 0,
		encodeStream: (i, a) => {
			let s = a === Gr;
			n && a < 0 && (a |= o);
			let c = new Uint8Array(e);
			for (let t = e - 1; t >= 0; t--) c[t] = Number(a & Xr), a >>= Jr;
			if (!r) {
				let e = 0;
				if (n) {
					for (; e < c.length - 1; e++) {
						let t = c[e + 1];
						if ((c[e] !== 0 || t & 128) && !(c[e] === 255 && t & 128)) break;
					}
					c = s ? c.subarray(c.length) : c.subarray(e);
				} else {
					for (; e < c.length && c[e] === 0; e++);
					c = c.subarray(e);
				}
			}
			i.bytes(t ? c.reverse() : c);
		},
		decodeStream: (a) => {
			let s = a.bytes(r ? e : Math.min(e, a.leftBytes));
			!r && i && ai(s, t, n, (e) => a.err(e));
			let c = Gr;
			if (t) for (let e = s.length - 1; e >= 0; e--) c = c << Jr | BigInt(s[e]);
			else for (let e = 0; e < s.length; e++) c = c << Jr | BigInt(s[e]);
			let l = r || !s.length ? o : qr ** (Jr * BigInt(s.length) - Kr);
			return n && c & l && (c = (c ^ l) - l), c;
		},
		validate: (e) => {
			if (typeof e != "bigint") throw Error(`bigint: invalid value: ${e}`);
			return oi(e, Jr * a, !!n), e;
		}
	});
}, _i = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ gi(8, !0)), vi = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ gi(8, !0, !0)), yi = (e, t) => L({
	size: e,
	encodeStream: (n, r) => n.writeView(e, (e, n) => t.write(e, n, r)),
	decodeStream: (n) => n.readView(e, t.read),
	validate: (e) => {
		if (typeof e != "number") throw TypeError(`viewCoder: expected number, got ${typeof e}`);
		return t.validate && t.validate(e), e;
	}
}), bi = (e, t, n) => {
	let r = e * 8, i = 2 ** (r - 1), a = (e) => {
		if (!P(e)) throw TypeError(`sintView: value is not safe integer: ${e}`);
		if (e < -i || e >= i) throw RangeError(`sintView: value out of bounds. Expected ${-i} <= ${e} < ${i}`);
	}, o = 2 ** r;
	return yi(e, {
		write: n.write,
		read: n.read,
		validate: t ? a : (e) => {
			if (!P(e)) throw TypeError(`uintView: value is not safe integer: ${e}`);
			if (0 > e || e >= o) throw RangeError(`uintView: value out of bounds. Expected 0 <= ${e} < ${o}`);
		}
	});
}, z = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ bi(4, !1, {
	read: (e, t) => e.getUint32(t, !0),
	write: (e, t, n) => e.setUint32(t, n, !0)
})), xi = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ bi(4, !1, {
	read: (e, t) => e.getUint32(t, !1),
	write: (e, t, n) => e.setUint32(t, n, !1)
})), Si = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ bi(4, !0, {
	read: (e, t) => e.getInt32(t, !0),
	write: (e, t, n) => e.setInt32(t, n, !0)
})), Ci = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ bi(2, !1, {
	read: (e, t) => e.getUint16(t, !0),
	write: (e, t, n) => e.setUint16(t, n, !0)
})), wi = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ bi(1, !1, {
	read: (e, t) => e.getUint8(t),
	write: (e, t, n) => e.setUint8(t, n)
})), B = (e, t = !1) => {
	if (typeof t != "boolean") throw TypeError(`bytes/le: expected boolean, got ${typeof t}`);
	let n = ei(e), r = N(e), i = r ? Uint8Array.from(e) : void 0, a = i && i.length ? Br(i) : void 0;
	return L({
		size: typeof e == "number" ? e : void 0,
		encodeStream: (e, a) => {
			r || n.encodeStream(e, a.length), e.bytes(t ? ii(a) : a), i && e.bytes(i);
		},
		decodeStream: (r) => {
			let a;
			if (i) {
				let e = r.find(i);
				if (e === void 0) throw r.err("bytes: cannot find terminator");
				a = r.bytes(e - r.pos), r.bytes(i.length);
			} else a = r.bytes(e === null ? r.leftBytes : n.decodeStream(r));
			return t ? ii(a) : a;
		},
		validate: (e) => {
			if (!N(e)) throw TypeError(`bytes: invalid value ${e}`);
			if (a) {
				let n = t ? ii(e) : e;
				if (a(n) !== void 0) throw Error("bytes: value contains terminator");
			}
			return e;
		}
	});
};
function Ti(e, t) {
	if (!R(t)) throw TypeError(`prefix: invalid inner value ${t}`);
	return Di(B(e), mi(t));
}
var Ei = (e, t = !1) => I(Di(B(e, t), Ar), (e) => {
	if (typeof e != "string") throw Error(`expected string, got ${typeof e}`);
	return e;
});
function Di(e, t) {
	if (!R(e)) throw TypeError(`apply: invalid inner value ${e}`);
	if (!ci(t)) throw TypeError(`apply: invalid base value ${t}`);
	return L({
		size: e.size,
		encodeStream: (n, r) => {
			let i;
			try {
				i = t.decode(r);
			} catch (e) {
				throw n.err("" + e);
			}
			return e.encodeStream(n, i);
		},
		decodeStream: (n) => {
			let r = e.decodeStream(n);
			try {
				return t.encode(r);
			} catch (e) {
				throw n.err("" + e);
			}
		}
	});
}
var Oi = (e, t = !1) => {
	if (!N(e)) throw TypeError(`flag/flagValue: expected Uint8Array, got ${typeof e}`);
	if (e.length === 0) throw Error("flag/flagValue: empty marker");
	if (typeof t != "boolean") throw TypeError(`flag/xor: expected boolean, got ${typeof t}`);
	let n = Uint8Array.from(e);
	return L({
		size: void 0,
		encodeStream: (e, r) => {
			!!r !== t && e.bytes(n);
		},
		decodeStream: (e) => {
			let r = e.leftBytes >= n.length;
			return r && (r = zr(e.bytes(n.length, !0), n), r && e.bytes(n.length)), r !== t;
		},
		validate: (e) => {
			if (e !== void 0 && typeof e != "boolean") throw Error(`flag: expected boolean value or undefined, got ${typeof e}`);
			return e;
		}
	});
};
function ki(e, t, n) {
	let r = typeof t == "object" && !!t && !N(t), i = typeof n == "object" && !!n && !N(n), a = typeof t == "number" && typeof n == "number" && Number.isNaN(t) && Number.isNaN(n);
	if ((!r || !i) && !Hr(t, n) && !a) throw e.err(`default: invalid value ${t} !== ${n}`);
}
function Ai(e, t, n) {
	if (typeof e != "string" && !R(e)) throw TypeError(`flagged: wrong path=${e}`);
	if (!R(t)) throw TypeError(`flagged: invalid inner value ${t}`);
	let r = n !== void 0;
	return L({
		encodeStream: (i, a) => {
			if (typeof e == "string") ti.resolve(i.stack, e) ? t.encodeStream(i, a) : r && t.encodeStream(i, n);
			else {
				let o = a !== void 0;
				e.encodeStream(i, o), o ? t.encodeStream(i, a) : r && t.encodeStream(i, n);
			}
		},
		decodeStream: (i) => {
			let a = !1;
			if (a = typeof e == "string" ? !!ti.resolve(i.stack, e) : e.decodeStream(i), a) return t.decodeStream(i);
			r && ki(i, t.decodeStream(i), n);
		}
	});
}
function ji(e, t, n = !0) {
	if (!R(e)) throw TypeError(`magic: invalid inner value ${e}`);
	if (typeof n != "boolean") throw TypeError(`magic: expected boolean, got ${typeof n}`);
	return L({
		size: e.size,
		encodeStream: (n, r) => e.encodeStream(n, t),
		decodeStream: (r) => {
			let i = e.decodeStream(r), a = typeof i == "object" && !!i && !N(i), o = typeof t == "object" && !!t && !N(t);
			if (n && (!a || !o) && !Hr(i, t)) throw r.err(`magic: invalid value: ${i} !== ${t}`);
		},
		validate: (e) => {
			if (e !== void 0) throw Error(`magic: wrong value=${typeof e}`);
			return e;
		}
	});
}
function Mi(e) {
	let t = 0;
	for (let n of e) {
		if (n.size === void 0) return;
		if (!P(n.size)) throw Error(`sizeof: wrong element size=${n.size}`);
		t += n.size;
	}
	return t;
}
function V(e) {
	if (!Zr(e)) throw TypeError(`struct: expected plain object, got ${e}`);
	let t = [];
	for (let n in e) {
		if (Rr(n, "struct: field"), !R(e[n])) throw TypeError(`struct: field ${n} is not CoderType`);
		t.push(e[n]);
	}
	return L({
		size: Mi(t),
		encodeStream: (t, n) => {
			let r = t;
			r.pushObj(n, () => {
				for (let i in e) r.enterField(i), e[i].encodeStream(t, n[i]), r.exitField();
			});
		},
		decodeStream: (t) => {
			let n = {}, r = t;
			return r.pushObj(n, () => {
				for (let i in e) r.enterField(i), n[i] = e[i].decodeStream(t), r.exitField();
			}), n;
		},
		validate: (e) => {
			if (typeof e != "object" || !e) throw Error(`struct: invalid value ${e}`);
			return e;
		}
	});
}
function H(e, t) {
	if (!R(t)) throw TypeError(`array: invalid inner value ${t}`);
	let n = N(e) ? Uint8Array.from(e) : void 0, r = ei(typeof e == "string" ? `../${e}` : n || e);
	if (e === null && t.size === 0) throw Error("array: null length cannot use zero-size inner");
	if ((R(e) || typeof e == "string") && t.size === 0) throw Error("array: dynamic length cannot use zero-size inner");
	return L({
		size: typeof e == "number" && t.size !== void 0 ? e * t.size : void 0,
		encodeStream: (e, i) => {
			let a = e;
			a.pushObj(i, () => {
				n || r.encodeStream(e, i.length);
				for (let r = 0; r < i.length; r++) {
					a.enterField(r);
					let o = i[r], s = a.pos;
					if (t.encodeStream(e, o), n && n.length <= a.pos - s) {
						let e = a.finish(!1).subarray(s, a.pos);
						if (zr(e.subarray(0, n.length), n)) throw a.err(`array: inner element encoding same as separator. elm=${o} data=${e}`);
					}
					a.exitField();
				}
			}), n && e.bytes(n);
		},
		decodeStream: (i) => {
			let a = [], o = i;
			return o.pushObj(a, () => {
				if (e === null) for (let e = 0; !i.isEnd(); e++) {
					o.enterField(e);
					let n = o.progress();
					if (a.push(t.decodeStream(i)), o.progress() === n) throw i.err("array: inner decoder did not consume input");
					if (o.exitField(), t.size && i.leftBytes < t.size) break;
				}
				else if (n) for (let e = 0;; e++) {
					if (zr(i.bytes(n.length, !0), n)) {
						i.bytes(n.length);
						break;
					}
					o.enterField(e);
					let r = o.progress();
					if (a.push(t.decodeStream(i)), o.progress() === r) throw i.err("array: inner decoder did not consume input");
					o.exitField();
				}
				else {
					o.enterField("arrayLen");
					let e = r.decodeStream(i);
					if (o.exitField(), t.size && e * t.size > i.leftBytes) throw i.err(`array: length=${e} elements of size=${t.size} exceed ${i.leftBytes} bytes left`);
					for (let n = 0; n < e; n++) o.enterField(n), a.push(t.decodeStream(i)), o.exitField();
				}
			}), a;
		},
		validate: (e) => {
			if (!Array.isArray(e)) throw Error(`array: invalid value ${e}`);
			return e;
		}
	});
}
//#endregion
//#region node_modules/.pnpm/@scure+btc-signer@2.4.1/node_modules/@scure/btc-signer/utils.js
function Ni(e, t, n = () => {}) {
	if (!Array.isArray(e)) throw TypeError(`"${t}" expected array, got type=${typeof e}`);
	for (let r = 0; r < e.length; r++) n(e[r], `${t}[${r}]`);
	return e;
}
function Pi(e, t = "") {
	if (typeof e != "string") {
		let n = t && `"${t}" `;
		throw TypeError(n + "expected string, got type=" + typeof e);
	}
	return e;
}
function Fi(e, t = {}, n = {}, r = "object") {
	return Be(e, t, n);
}
var Ii = mn.Point, U = $r.isBytes, Li = $r.concatBytes, W = $r.equalBytes, Ri = ue, zi = (e) => Hn(Ri(e)), Bi = (...e) => Ri(Ri(Li(...e))), G = /* @__PURE__ */ Object.freeze({
	ecdsa: 0,
	schnorr: 1
});
function Vi(e, t) {
	let n = e.length;
	if (t === G.ecdsa) {
		if (n === 32) throw RangeError("Expected non-Schnorr key");
		return Ii.fromBytes(e), e;
	}
	if (t === G.schnorr) {
		if (n !== 32) throw RangeError("Expected 32-byte Schnorr key");
		return Dn.utils.lift_x(Oe(e)), e;
	}
	throw TypeError("Unknown key type");
}
var Hi = /* @__PURE__ */ Object.freeze({
	bech32: "bc",
	pubKeyHash: 0,
	scriptHash: 5,
	wif: 128
});
function Ui(e, t) {
	if (!U(e) || !U(t)) throw TypeError(`cmp: wrong type a=${typeof e} b=${typeof t}`);
	let n = Math.min(e.length, t.length);
	for (let r = 0; r < n; r++) if (e[r] != t[r]) return Math.sign(e[r] - t[r]);
	return Math.sign(e.length - t.length);
}
function Wi(e) {
	let t = Object.create(null);
	for (let n in e) {
		if (t[e[n]] !== void 0) throw Error("duplicate key");
		t[e[n]] = n;
	}
	return t;
}
//#endregion
//#region node_modules/.pnpm/@scure+btc-signer@2.4.1/node_modules/@scure/btc-signer/script.js
var Gi = /* @__PURE__ */ BigInt(0), Ki = /* @__PURE__ */ BigInt(1), qi = /* @__PURE__ */ BigInt(2), Ji = /* @__PURE__ */ BigInt(8), Yi = /* @__PURE__ */ BigInt(255), Xi = /* @__PURE__ */ BigInt(252), K = /* @__PURE__ */ Object.freeze({
	OP_0: 0,
	PUSHDATA1: 76,
	PUSHDATA2: 77,
	PUSHDATA4: 78,
	"1NEGATE": 79,
	RESERVED: 80,
	OP_1: 81,
	OP_2: 82,
	OP_3: 83,
	OP_4: 84,
	OP_5: 85,
	OP_6: 86,
	OP_7: 87,
	OP_8: 88,
	OP_9: 89,
	OP_10: 90,
	OP_11: 91,
	OP_12: 92,
	OP_13: 93,
	OP_14: 94,
	OP_15: 95,
	OP_16: 96,
	NOP: 97,
	VER: 98,
	IF: 99,
	NOTIF: 100,
	VERIF: 101,
	VERNOTIF: 102,
	ELSE: 103,
	ENDIF: 104,
	VERIFY: 105,
	RETURN: 106,
	TOALTSTACK: 107,
	FROMALTSTACK: 108,
	"2DROP": 109,
	"2DUP": 110,
	"3DUP": 111,
	"2OVER": 112,
	"2ROT": 113,
	"2SWAP": 114,
	IFDUP: 115,
	DEPTH: 116,
	DROP: 117,
	DUP: 118,
	NIP: 119,
	OVER: 120,
	PICK: 121,
	ROLL: 122,
	ROT: 123,
	SWAP: 124,
	TUCK: 125,
	CAT: 126,
	SUBSTR: 127,
	LEFT: 128,
	RIGHT: 129,
	SIZE: 130,
	INVERT: 131,
	AND: 132,
	OR: 133,
	XOR: 134,
	EQUAL: 135,
	EQUALVERIFY: 136,
	RESERVED1: 137,
	RESERVED2: 138,
	"1ADD": 139,
	"1SUB": 140,
	"2MUL": 141,
	"2DIV": 142,
	NEGATE: 143,
	ABS: 144,
	NOT: 145,
	"0NOTEQUAL": 146,
	ADD: 147,
	SUB: 148,
	MUL: 149,
	DIV: 150,
	MOD: 151,
	LSHIFT: 152,
	RSHIFT: 153,
	BOOLAND: 154,
	BOOLOR: 155,
	NUMEQUAL: 156,
	NUMEQUALVERIFY: 157,
	NUMNOTEQUAL: 158,
	LESSTHAN: 159,
	GREATERTHAN: 160,
	LESSTHANOREQUAL: 161,
	GREATERTHANOREQUAL: 162,
	MIN: 163,
	MAX: 164,
	WITHIN: 165,
	RIPEMD160: 166,
	SHA1: 167,
	SHA256: 168,
	HASH160: 169,
	HASH256: 170,
	CODESEPARATOR: 171,
	CHECKSIG: 172,
	CHECKSIGVERIFY: 173,
	CHECKMULTISIG: 174,
	CHECKMULTISIGVERIFY: 175,
	NOP1: 176,
	CHECKLOCKTIMEVERIFY: 177,
	CHECKSEQUENCEVERIFY: 178,
	NOP4: 179,
	NOP5: 180,
	NOP6: 181,
	NOP7: 182,
	NOP8: 183,
	NOP9: 184,
	NOP10: 185,
	CHECKSIGADD: 186,
	INVALID: 255
}), Zi = /* @__PURE__ */ Object.freeze(Wi(K));
function Qi(e = 6, t = !1) {
	return L({
		encodeStream: (e, t) => {
			if (t === Gi) return;
			let n = t < 0, r = BigInt(t), i = [];
			for (let e = n ? -r : r; e; e >>= Ji) i.push(Number(e & Yi));
			i[i.length - 1] >= 128 ? i.push(n ? 128 : 0) : n && (i[i.length - 1] |= 128), e.bytes(new Uint8Array(i));
		},
		decodeStream: (n) => {
			let r = n.leftBytes;
			if (r > e) throw Error(`ScriptNum: number (${r}) bigger than limit=${e}`);
			if (r === 0) return Gi;
			let i = n.bytes(r);
			if (t && !(i[r - 1] & 127) && (r <= 1 || !(i[r - 2] & 128))) throw Error("Non-minimally encoded ScriptNum");
			let a = Gi;
			for (let e = 0; e < r; ++e) a |= BigInt(i[e]) << Ji * BigInt(e);
			return i[r - 1] >= 128 && (a &= qi ** BigInt(r * 8) - Ki >> Ki, a = -a), a;
		}
	});
}
function $i(e, t = 4, n = !0) {
	if (typeof e == "number") return e;
	if (U(e)) try {
		let r = Qi(t, n).decode(e);
		return r > 2 ** 53 - 1 || r < -(2 ** 53 - 1) ? void 0 : Number(r);
	} catch {
		return;
	}
}
var ea = (e, t) => {
	if (K.OP_0 < e && e <= K.PUSHDATA4) {
		if (e < K.PUSHDATA1) return e;
		if (e === K.PUSHDATA1) return t(1);
		if (e === K.PUSHDATA2) return t(2);
		if (e === K.PUSHDATA4) return t(4);
		throw Error("Should be not possible");
	}
}, ta = /* @__PURE__ */ Object.freeze(L({
	encodeStream: (e, t) => {
		Ni(t, "value");
		for (let n of t) {
			if (typeof n == "string") {
				let t = K[n];
				if (typeof t != "number") throw Error(`Unknown opcode=${n}`);
				e.byte(t);
				continue;
			}
			if (typeof n == "number") {
				if (n === 0) {
					e.byte(0);
					continue;
				}
				if (n === -1) {
					e.byte(K["1NEGATE"]);
					continue;
				}
				if (1 <= n && n <= 16) {
					e.byte(K.OP_1 - 1 + n);
					continue;
				}
			}
			typeof n == "number" && (n = Qi().encode(BigInt(n))), w(n, void 0, "value");
			let t = n.length;
			t < K.PUSHDATA1 ? e.byte(t) : t <= 255 ? (e.byte(K.PUSHDATA1), e.byte(t)) : t <= 65535 ? (e.byte(K.PUSHDATA2), e.bytes(Ci.encode(t))) : (e.byte(K.PUSHDATA4), e.bytes(z.encode(t))), e.bytes(n);
		}
	},
	decodeStream: (e) => {
		let t = [];
		for (; !e.isEnd();) {
			let n = e.byte(), r = ea(n, (t) => t === 1 ? wi.decodeStream(e) : t === 2 ? Ci.decodeStream(e) : z.decodeStream(e));
			if (r !== void 0) t.push(e.bytes(r));
			else if (n === 0) t.push(0);
			else if (K.OP_1 <= n && n <= K.OP_16) t.push(n - (K.OP_1 - 1));
			else {
				let e = Zi[n];
				if (e === void 0) throw Error(`Unknown opcode=${n.toString(16)}`);
				t.push(e);
			}
		}
		return t;
	}
})), na = /* @__PURE__ */ (() => {
	let e = {
		253: [
			253,
			2,
			BigInt(253),
			BigInt(65535)
		],
		254: [
			254,
			4,
			BigInt(65536),
			BigInt(4294967295)
		],
		255: [
			255,
			8,
			BigInt(4294967296),
			BigInt("0xffffffffffffffff")
		]
	}, t = Object.values(e);
	return Object.freeze(L({
		encodeStream: (e, n) => {
			if (typeof n == "number" && (n = BigInt(n)), Gi <= n && n <= Xi) return e.byte(Number(n));
			for (let [r, i, a, o] of t) if (!(a > n || n > o)) {
				e.byte(r);
				for (let t = 0; t < i; t++) e.byte(Number(n >> Ji * BigInt(t) & Yi));
				return;
			}
			throw e.err(`VarInt too big: ${n}`);
		},
		decodeStream: (t) => {
			let n = t.byte();
			if (n <= 252) return BigInt(n);
			let [r, i, a] = e[n], o = Gi;
			for (let e = 0; e < i; e++) o |= BigInt(t.byte()) << Ji * BigInt(e);
			if (o < a) throw t.err(`Wrong CompactSize(${8 * i})`);
			return o;
		}
	}));
})(), q = /* @__PURE__ */ Object.freeze(Di(na, hi.numberBigint)), ra = /* @__PURE__ */ Object.freeze(B(na)), ia = ra, aa = /* @__PURE__ */ Object.freeze(H(q, ra)), oa = aa, sa = (e) => H(na, e), ca = /* @__PURE__ */ Object.freeze(V({
	txid: B(32, !0),
	index: z,
	finalScriptSig: ra,
	sequence: z
})), la = /* @__PURE__ */ Object.freeze(V({
	amount: _i,
	script: ra
})), ua = /* @__PURE__ */ V({
	version: Si,
	segwitFlag: Oi(new Uint8Array([0, 1])),
	inputs: sa(ca),
	outputs: sa(la),
	witnesses: Ai("segwitFlag", H("inputs/length", aa)),
	lockTime: z
});
function da(e) {
	if (e.segwitFlag && e.witnesses && e.witnesses.every((e) => !e.length)) throw Error("Segwit flag with only empty witness fields");
	return e;
}
var fa = /* @__PURE__ */ Object.freeze(I(ua, da)), pa = /* @__PURE__ */ Object.freeze(V({
	version: Si,
	inputs: sa(ca),
	outputs: sa(la),
	lockTime: z
})), ma = /* @__PURE__ */ BigInt(0), ha = /* @__PURE__ */ BigInt(1), ga = /* @__PURE__ */ I(B(null), (e) => Vi(e, G.ecdsa)), J = /* @__PURE__ */ I(B(33), (e) => Vi(e, G.ecdsa)), _a = /* @__PURE__ */ I(B(32), (e) => Vi(e, G.schnorr)), va = /* @__PURE__ */ I(B(null), (e) => {
	if (e.length !== 64 && e.length !== 65) throw Error("Schnorr signature should be 64 or 65 bytes long");
	return e;
}), ya = oa, ba = /* @__PURE__ */ V({
	fingerprint: xi,
	path: H(null, z)
}), xa = /* @__PURE__ */ V({
	hashes: H(q, B(32)),
	der: ba
}), Sa = /* @__PURE__ */ I(V({
	version: xi,
	depth: wi,
	parentFingerprint: xi,
	childNumber: xi,
	chainCode: B(32),
	publicKey: J
}), (e) => {
	if (e.depth === 0 && e.parentFingerprint !== 0) throw Error("GlobalXPUB: depth=0 requires parentFingerprint=0");
	if (e.depth === 0 && e.childNumber !== 0) throw Error("GlobalXPUB: depth=0 requires childNumber=0");
	return e;
}), Ca = /* @__PURE__ */ V({
	pubKey: _a,
	leafHash: B(32)
}), wa = /* @__PURE__ */ V({
	version: wi,
	internalKey: B(32),
	merklePath: H(null, B(32))
}), Ta = /* @__PURE__ */ Object.freeze(I(wa, (e) => {
	if (e.merklePath.length > 128) throw Error("TaprootControlBlock: merklePath should be of length 0..128 (inclusive)");
	return e;
})), Ea = /* @__PURE__ */ I(H(null, V({
	depth: wi,
	version: wi,
	script: ia
})), (e) => {
	if (e.length < 1) throw Error("tapTree: expected at least one tuple");
	let t = Array(e[0].depth).fill(0), n = e[0].depth;
	for (let r = 1; r < e.length; r++) {
		let { depth: i } = e[r];
		i > n && (n = i);
		let a = t.length - 1;
		for (; a >= 0 && t[a] === 1;) a--;
		if (a < 0) throw Error("tapTree: tuples must be in DFS order");
		let o = t.slice(0, a);
		if (o.push(1), i < o.length) throw Error("tapTree: tuples must be in DFS order");
		for (; o.length < i;) o.push(0);
		t = o;
	}
	let r = ma;
	for (let t = 0; t < e.length; t++) r += ha << BigInt(n - e[t].depth);
	if (r !== ha << BigInt(n)) throw Error("tapTree: tuples must describe a complete binary tree");
	return e;
}), Y = /* @__PURE__ */ B(null), Da = /* @__PURE__ */ (() => {
	let e = V({
		identifier: B(q),
		subtype: q,
		data: Y
	});
	return I(Y, (t) => {
		try {
			e.decode(t);
		} catch (e) {
			let t = e instanceof Error ? e.message : String(e);
			throw Error(`Proprietary key: expected BIP174 identifier and subtype, got ${t}`);
		}
		return t;
	});
})(), Oa = /* @__PURE__ */ B(20), ka = /* @__PURE__ */ B(32), Aa = /* @__PURE__ */ B(64), ja = /* @__PURE__ */ B(66), Ma = /* @__PURE__ */ H(null, J), Na = /* @__PURE__ */ Di(Y, {
	decode: (e) => {
		let t = e;
		return ne(J.encode(t.participantPubkey), J.encode(t.aggregatePubkey), t.leafHash === void 0 ? Fr : ka.encode(t.leafHash));
	},
	encode: (e) => {
		let t = e;
		if (t.length !== 66 && t.length !== 98) throw Error(`MuSig2 key: expected 66 or 98 bytes, got ${t.length}`);
		let n = {
			participantPubkey: J.decode(t.subarray(0, 33)),
			aggregatePubkey: J.decode(t.subarray(33, 66))
		};
		return t.length === 98 && (n.leafHash = ka.decode(t.subarray(66))), n;
	}
}), Pa = /* @__PURE__ */ V({
	scanKey: J,
	spendKey: J
}), Fa = /* @__PURE__ */ V({
	name: B(wi),
	proof: Y
}), X = (e, t, n, r, i, a) => /* @__PURE__ */ Object.freeze([
	e,
	t && typeof t == "object" ? Object.freeze(t) : t,
	n && typeof n == "object" ? Object.freeze(n) : n,
	Object.freeze([...r]),
	Object.freeze([...i]),
	a
]), Ia = /* @__PURE__ */ Object.freeze({
	unsignedTx: X(0, !1, pa, [0], [0], !1),
	xpub: X(1, Sa, ba, [], [0, 2], !1),
	txVersion: X(2, !1, z, [2], [2], !1),
	fallbackLocktime: X(3, !1, z, [], [2], !1),
	inputCount: X(4, !1, q, [2], [2], !1),
	outputCount: X(5, !1, q, [2], [2], !1),
	txModifiable: X(6, !1, wi, [], [2], !1),
	spEcdhShare: X(7, J, J, [], [2], !1),
	spDleq: X(8, J, Aa, [], [2], !1),
	genericSignedMessage: X(9, !1, Y, [], [0, 2], !1),
	version: X(251, !1, z, [], [0, 2], !1),
	proprietary: X(252, Da, Y, [], [0, 2], !1)
}), La = /* @__PURE__ */ Object.freeze({
	nonWitnessUtxo: X(0, !1, fa, [], [0, 2], !1),
	witnessUtxo: X(1, !1, la, [], [0, 2], !1),
	partialSig: X(2, ga, Y, [], [0, 2], !1),
	sighashType: X(3, !1, z, [], [0, 2], !1),
	redeemScript: X(4, !1, Y, [], [0, 2], !1),
	witnessScript: X(5, !1, Y, [], [0, 2], !1),
	bip32Derivation: X(6, ga, ba, [], [0, 2], !1),
	finalScriptSig: X(7, !1, Y, [], [0, 2], !1),
	finalScriptWitness: X(8, !1, ya, [], [0, 2], !1),
	porCommitment: X(9, !1, Y, [], [0, 2], !1),
	ripemd160: X(10, Oa, Y, [], [0, 2], !1),
	sha256: X(11, ka, Y, [], [0, 2], !1),
	hash160: X(12, Oa, Y, [], [0, 2], !1),
	hash256: X(13, ka, Y, [], [0, 2], !1),
	txid: X(14, !1, B(32, !0), [2], [2], !0),
	index: X(15, !1, z, [2], [2], !0),
	sequence: X(16, !1, z, [], [2], !0),
	requiredTimeLocktime: X(17, !1, z, [], [2], !1),
	requiredHeightLocktime: X(18, !1, z, [], [2], !1),
	tapKeySig: X(19, !1, va, [], [0, 2], !1),
	tapScriptSig: X(20, Ca, va, [], [0, 2], !1),
	tapLeafScript: X(21, Ta, Y, [], [0, 2], !1),
	tapBip32Derivation: X(22, _a, xa, [], [0, 2], !1),
	tapInternalKey: X(23, !1, _a, [], [0, 2], !1),
	tapMerkleRoot: X(24, !1, ka, [], [0, 2], !1),
	p2cKeyTweak: X(25, J, ka, [], [0, 2], !1),
	musig2ParticipantPubkeys: X(26, J, Ma, [], [0, 2], !1),
	musig2PubNonce: X(27, Na, ja, [], [0, 2], !1),
	musig2PartialSig: X(28, Na, ka, [], [0, 2], !1),
	spEcdhShare: X(29, J, J, [], [2], !1),
	spDleq: X(30, J, Aa, [], [2], !1),
	spSpendBip32Derivation: X(31, J, ba, [], [2], !1),
	spTweak: X(32, !1, ka, [], [2], !1),
	proprietary: X(252, Da, Y, [], [0, 2], !1)
}), Ra = /* @__PURE__ */ Object.freeze({
	redeemScript: X(0, !1, Y, [], [0, 2], !1),
	witnessScript: X(1, !1, Y, [], [0, 2], !1),
	bip32Derivation: X(2, ga, ba, [], [0, 2], !1),
	amount: X(3, !1, vi, [2], [2], !0),
	script: X(4, !1, Y, [2], [2], !0),
	tapInternalKey: X(5, !1, _a, [], [0, 2], !1),
	tapTree: X(6, !1, Ea, [], [0, 2], !1),
	tapBip32Derivation: X(7, _a, xa, [], [0, 2], !1),
	musig2ParticipantPubkeys: X(8, J, Ma, [], [0, 2], !1),
	spV0Info: X(9, !1, Pa, [], [2], !1),
	spV0Label: X(10, !1, z, [], [2], !1),
	dnssecProof: X(53, !1, Fa, [], [0, 2], !1),
	proprietary: X(252, Da, Y, [], [0, 2], !1)
}), za = /* @__PURE__ */ H(Ir, V({
	key: Ti(q, V({
		type: q,
		key: B(null)
	})),
	value: B(q)
}));
function Ba(e) {
	let [t, n, r, i, a, o] = e;
	return {
		type: t,
		kc: n,
		vc: r,
		reqInc: i,
		allowInc: a,
		silentIgnore: o
	};
}
var Va = /* @__PURE__ */ V({
	type: q,
	key: B(null)
});
function Ha(e) {
	let t = {};
	for (let n in e) {
		let [r, i, a] = e[n];
		t[r] = [
			n,
			i,
			a
		];
	}
	return L({
		encodeStream: (t, n) => {
			let r = n, i = [], a = {}, o = (e, t) => {
				let n = t, r = Pr.encode(Va.encode(e));
				if (a[r]) throw Error(`PSBT: duplicate key=${r}`);
				a[r] = !0, i.push({
					key: e,
					value: n
				});
			};
			for (let t in e) {
				let n = r[t];
				if (n === void 0) continue;
				let [i, a, s] = e[t];
				if (!a) o({
					type: i,
					key: Fr
				}, s.encode(n));
				else {
					let e = n.map(([e, t]) => [a.encode(e), s.encode(t)]);
					e.sort((e, t) => Ui(e[0], t[0]));
					for (let [t, n] of e) o({
						key: t,
						type: i
					}, n);
				}
			}
			if (r.unknown) {
				r.unknown.sort((e, t) => Ui(e[0].key, t[0].key));
				for (let [e, t] of r.unknown) o(e, t);
			}
			za.encodeStream(t, i);
		},
		decodeStream: (e) => {
			let n = za.decodeStream(e), r = {}, i = {}, a = {};
			for (let e of n) {
				let n = Pr.encode(Va.encode(e.key));
				if (a[n]) throw Error(`PSBT: duplicate key=${n}`);
				a[n] = !0;
				let o = "unknown", s = e.key.key, c = e.value;
				if (t[e.key.type]) {
					let [n, a, l] = t[e.key.type];
					if (o = n, !a && s.length) throw Error(`PSBT: Non-empty key for ${o} (key=${Pr.encode(s)} value=${Pr.encode(c)}`);
					if (s = a ? a.decode(s) : void 0, c = l.decode(c), !a) {
						if (r[o]) throw Error(`PSBT: Same keys: ${o} (key=${s} value=${c})`);
						r[o] = c, i[o] = !0;
						continue;
					}
				} else s = {
					type: e.key.type,
					key: e.key.key
				};
				if (i[o]) throw Error(`PSBT: Key type with empty key and no key=${o} val=${c}`);
				r[o] || (r[o] = []), r[o].push([s, c]);
			}
			return r;
		}
	});
}
var Ua = /* @__PURE__ */ Object.freeze(I(Ha(La), (e) => {
	if (e.finalScriptWitness && !e.finalScriptWitness.length) throw Error("validateInput: empty finalScriptWitness");
	if (e.partialSig && !e.partialSig.length) throw Error("Empty partialSig");
	if (e.partialSig) for (let [t] of e.partialSig) Vi(t, G.ecdsa);
	if (e.bip32Derivation) for (let [t] of e.bip32Derivation) Vi(t, G.ecdsa);
	if (e.requiredTimeLocktime !== void 0 && e.requiredTimeLocktime < 5e8) throw Error(`validateInput: wrong timeLocktime=${e.requiredTimeLocktime}`);
	if (e.requiredHeightLocktime !== void 0 && (e.requiredHeightLocktime <= 0 || e.requiredHeightLocktime >= 5e8)) throw Error(`validateInput: wrong heighLocktime=${e.requiredHeightLocktime}`);
	if (e.tapLeafScript) for (let [t, n] of e.tapLeafScript) {
		if ((t.version & 254) !== n[n.length - 1]) throw Error("validateInput: tapLeafScript version mimatch");
		if (n[n.length - 1] & 1) throw Error("validateInput: tapLeafScript version has parity bit!");
	}
	return e;
})), Wa = /* @__PURE__ */ Object.freeze(I(Ha(Ra), (e) => {
	if (e.amount !== void 0 && e.amount < ma) throw Error(`validateOutput: wrong amount=${e.amount}`);
	if (e.bip32Derivation) for (let [t] of e.bip32Derivation) Vi(t, G.ecdsa);
	return e;
})), Ga = /* @__PURE__ */ I(Ha(Ia), (e) => {
	if ((e.version || 0) === 0) {
		if (!e.unsignedTx) throw Error("PSBTv0: missing unsignedTx");
		for (let t of e.unsignedTx.inputs) if (t.finalScriptSig && t.finalScriptSig.length) throw Error("PSBTv0: input scriptSig found in unsignedTx");
	}
	for (let [t, n] of e.xpub || []) if (t.depth !== n.path.length) throw Error(`PSBT_GLOBAL_XPUB: xpub depth=${t.depth} must match derivation path length=${n.path.length}`);
	return e;
}), Ka = /* @__PURE__ */ Object.freeze(V({
	magic: ji(Ei(new Uint8Array([255])), "psbt"),
	global: Ga,
	inputs: H("global/unsignedTx/inputs/length", Ua),
	outputs: H(null, Wa)
}));
function qa(e, t, n) {
	let r = n;
	for (let n in r) {
		if (n === "unknown" || !t[n]) continue;
		let { allowInc: r } = Ba(t[n]);
		if (!r.includes(e)) throw Error(`PSBTv${e}: field ${n} is not allowed`);
	}
	for (let n in t) {
		let { reqInc: i } = Ba(t[n]);
		if (i.includes(e) && r[n] === void 0) throw Error(`PSBTv${e}: missing required field ${n}`);
	}
}
function Ja(e) {
	let t = e && e.global && e.global.version || 0;
	qa(t, Ia, e.global);
	for (let n of e.inputs) qa(t, La, n);
	for (let n of e.outputs) qa(t, Ra, n);
	let n = t ? e.global.inputCount : e.global.unsignedTx.inputs.length;
	if (e.inputs.length !== n) throw Error(`Wrong number of input maps=${e.inputs.length}, expected=${n}`);
	let r = t ? e.global.outputCount : e.global.unsignedTx.outputs.length;
	if (e.outputs.length < r) throw Error("Not outputs inputs");
	if (t === 0 && n === 0 && Object.keys(e.outputs[0] || {}).length === 0 && (r > 0 && e.outputs.length === r + 1 || r === 0 && e.outputs.length === 2 && Object.keys(e.outputs[1]).length === 0)) return e;
	let i = e.outputs.slice(r);
	if (i.length > 1 || i.length && (t !== 0 || Object.keys(i[0]).length)) throw Error(`Unexpected outputs left in tx=${i}`);
	return e;
}
var Ya = /* @__PURE__ */ Object.freeze(I(Ka, Ja)), Xa = /* @__PURE__ */ Uint8Array.from([78, 115]), Za = {
	encode(e) {
		if (e.length === 2 && e[0] === 1 && U(e[1]) && W(e[1], Xa)) return {
			type: "p2a",
			script: ta.encode(e)
		};
	},
	decode: (e) => {
		if (e.type === "p2a") return [1, Uint8Array.from(Xa)];
	}
};
function Z(e, t) {
	try {
		return Vi(e, t), !0;
	} catch {
		return !1;
	}
}
var Qa = [
	Za,
	{
		encode(e) {
			if (e.length === 2 && U(e[0]) && Z(e[0], G.ecdsa) && e[1] === "CHECKSIG") return {
				type: "pk",
				pubkey: e[0]
			};
		},
		decode: (e) => {
			if (e.type === "pk") return [e.pubkey, "CHECKSIG"];
		}
	},
	{
		encode(e) {
			if (e.length === 5 && e[0] === "DUP" && e[1] === "HASH160" && U(e[2]) && e[2].length === 20 && e[3] === "EQUALVERIFY" && e[4] === "CHECKSIG") return {
				type: "pkh",
				hash: e[2]
			};
		},
		decode: (e) => e.type === "pkh" ? [
			"DUP",
			"HASH160",
			e.hash,
			"EQUALVERIFY",
			"CHECKSIG"
		] : void 0
	},
	{
		encode(e) {
			if (e.length === 3 && e[0] === "HASH160" && U(e[1]) && e[2] === "EQUAL" && e[1].length === 20) return {
				type: "sh",
				hash: e[1]
			};
		},
		decode: (e) => e.type === "sh" ? [
			"HASH160",
			e.hash,
			"EQUAL"
		] : void 0
	},
	{
		encode(e) {
			if (e.length === 2 && e[0] === 0 && U(e[1]) && e[1].length === 32) return {
				type: "wsh",
				hash: e[1]
			};
		},
		decode: (e) => e.type === "wsh" ? [0, e.hash] : void 0
	},
	{
		encode(e) {
			if (e.length === 2 && e[0] === 0 && U(e[1]) && e[1].length === 20) return {
				type: "wpkh",
				hash: e[1]
			};
		},
		decode: (e) => e.type === "wpkh" ? [0, e.hash] : void 0
	},
	{
		encode(e) {
			let t = e.length - 1;
			if (e[t] !== "CHECKMULTISIG") return;
			let n = e[0], r = e[t - 1];
			if (typeof n != "number" || typeof r != "number") return;
			let i = e.slice(1, -2);
			if (r === i.length) {
				for (let e of i) if (!U(e) || !Z(e, G.ecdsa)) return;
				if (!(!Number.isSafeInteger(n) || n < 1 || n > r)) return {
					type: "ms",
					m: n,
					pubkeys: i
				};
			}
		},
		decode: (e) => e.type === "ms" ? [
			e.m,
			...e.pubkeys,
			e.pubkeys.length,
			"CHECKMULTISIG"
		] : void 0
	},
	{
		encode(e) {
			if (e.length === 2 && e[0] === 1 && U(e[1]) && e[1].length === 32 && Z(e[1], G.schnorr)) return {
				type: "tr",
				pubkey: e[1]
			};
		},
		decode: (e) => e.type === "tr" ? [1, e.pubkey] : void 0
	},
	{
		encode(e) {
			let t = e.length - 1;
			if (e[t] !== "CHECKSIG") return;
			let n = [];
			for (let r = 0; r < t; r++) {
				let i = e[r];
				if (r & 1) {
					if (i !== "CHECKSIGVERIFY" || r === t - 1) return;
					continue;
				}
				if (!U(i) || !Z(i, G.schnorr)) return;
				n.push(i);
			}
			if (!(!n.length || n.length > 999)) return {
				type: "tr_ns",
				pubkeys: n
			};
		},
		decode: (e) => {
			if (e.type !== "tr_ns") return;
			let t = [];
			for (let n = 0; n < e.pubkeys.length - 1; n++) t.push(e.pubkeys[n], "CHECKSIGVERIFY");
			return t.push(e.pubkeys[e.pubkeys.length - 1], "CHECKSIG"), t;
		}
	},
	{
		encode(e) {
			let t = e.length - 1;
			if (e[t] !== "NUMEQUAL" || e[1] !== "CHECKSIG") return;
			let n = [], r = $i(e[t - 1]);
			if (typeof r == "number") {
				for (let r = 0; r < t - 1; r++) {
					let t = e[r];
					if (r & 1) {
						if (t !== (r === 1 ? "CHECKSIG" : "CHECKSIGADD")) return;
						continue;
					}
					if (!U(t) || !Z(t, G.schnorr)) return;
					n.push(t);
				}
				if (!(!Number.isSafeInteger(r) || r < 1 || r > n.length || n.length > 999)) return {
					type: "tr_ms",
					pubkeys: n,
					m: r
				};
			}
		},
		decode: (e) => {
			if (e.type !== "tr_ms") return;
			let t = [e.pubkeys[0], "CHECKSIG"];
			for (let n = 1; n < e.pubkeys.length; n++) t.push(e.pubkeys[n], "CHECKSIGADD");
			return t.push(e.m, "NUMEQUAL"), t;
		}
	},
	{
		encode(e) {
			return {
				type: "unknown",
				script: ta.encode(e)
			};
		},
		decode: (e) => e.type === "unknown" ? ta.decode(e.script) : void 0
	}
], $a = /* @__PURE__ */ Di(ta, hi.match(Qa)), eo = /* @__PURE__ */ Object.freeze(I($a, (e) => {
	if (e.type === "pk" && !Z(e.pubkey, G.ecdsa)) throw Error("OutScript/pk: wrong key");
	if ((e.type === "pkh" || e.type === "sh" || e.type === "wpkh") && (!U(e.hash) || e.hash.length !== 20)) throw Error(`OutScript/${e.type}: wrong hash`);
	if (e.type === "wsh" && (!U(e.hash) || e.hash.length !== 32)) throw Error("OutScript/wsh: wrong hash");
	if (e.type === "tr" && (!U(e.pubkey) || !Z(e.pubkey, G.schnorr))) throw Error("OutScript/tr: wrong taproot public key");
	if ((e.type === "ms" || e.type === "tr_ns" || e.type === "tr_ms") && !Array.isArray(e.pubkeys)) throw Error("OutScript/multisig: wrong pubkeys array");
	if (e.type === "ms") {
		let t = e.pubkeys.length;
		for (let t of e.pubkeys) if (!Z(t, G.ecdsa)) throw Error("OutScript/multisig: wrong pubkey");
		if (a(e.m, "m"), e.m <= 0 || t > 16 || e.m > t) throw Error("OutScript/multisig: invalid params");
	}
	if (e.type === "tr_ns" || e.type === "tr_ms") {
		if (e.pubkeys.length > 999) throw Error(`OutScript/${e.type}: invalid params`);
		for (let t of e.pubkeys) if (!Z(t, G.schnorr)) throw Error(`OutScript/${e.type}: wrong pubkey`);
	}
	if (e.type === "tr_ms") {
		let t = e.pubkeys.length;
		if (a(e.m, "m"), e.m <= 0 || e.m > t) throw Error("OutScript/tr_ms: invalid params");
	}
	return e;
})), to = /* @__PURE__ */ Object.freeze(L({
	encodeStream: (e, t) => eo.encodeStream(e, t),
	decodeStream: (e) => {
		let t = e.bytes(e.leftBytes), n = eo.decode(t);
		if (n && (n.type === "p2a" || n.type === "wpkh" || n.type === "wsh" || n.type === "tr") && !W(t, eo.encode(n))) throw Error("OutScript: non-canonical witness program");
		return n;
	}
}));
function no(e, t) {
	if (!W(e.hash, Ri(t))) throw Error("checkScript: wsh wrong witnessScript hash");
	let n = eo.decode(t);
	if (n.type === "tr" || n.type === "tr_ns" || n.type === "tr_ms") throw Error(`checkScript: P2${n.type} cannot be wrapped in P2SH`);
	if (n.type === "wpkh" || n.type === "wsh" || n.type === "sh") throw Error(`checkScript: P2${n.type} cannot be wrapped in P2WSH`);
}
function ro(e, t, n) {
	let r = !1, i;
	if (e) {
		let a = to.decode(e);
		if (a.type === "tr_ns" || a.type === "tr_ms" || a.type === "ms" || a.type == "pk") throw Error(`checkScript: non-wrapped ${a.type}`);
		if (t) {
			if (a.type !== "sh") throw Error("checkScript: redeemScript without P2SH");
			if (!W(a.hash, zi(t))) throw Error("checkScript: sh wrong redeemScript hash");
			if (i = to.decode(t), i?.type === "tr" || i?.type === "tr_ns" || i?.type === "tr_ms") throw Error(`checkScript: P2${i.type} cannot be wrapped in P2SH`);
			if (i?.type === "sh") throw Error("checkScript: P2SH cannot be wrapped in P2SH");
		}
		a.type === "wsh" && (r = !0, n && no(a, n));
	}
	if (t && (i === void 0 && (i = to.decode(t)), i?.type === "wsh" && (r = !0, n && no(i, n))), n && !r) throw Error("checkScript: witnessScript without P2WSH");
}
var io = (e, t, n) => {
	if (n) return;
	let r = ta.decode(e);
	if (r.some((e) => U(e) && e.length === 1 && (1 <= e[0] && e[0] <= 16 || e[0] === 129)) || !W(e, ta.encode(r))) throw Error(`${t === "redeemScript" ? "P2SH" : "P2WSH"}: non-canonical ${t}`);
}, ao = (e, t = Hi, n = !1) => {
	Fi(e, {}, {}, "child");
	let r = e, i = r.script;
	if (!U(i)) throw Error(`Wrong script: ${typeof r.script}, expected Uint8Array`);
	if (i.length > 520) throw Error(`P2SH: redeemScript exceeds 520-byte push limit: len=${i.length}`);
	io(i, "redeemScript", n);
	let a = zi(i), o = {
		type: "sh",
		hash: a
	}, s = eo.encode(o), c = fo(t).encode(o);
	return ro(s, i, r.witnessScript), r.witnessScript ? {
		type: "sh",
		redeemScript: i,
		script: s,
		address: c,
		hash: a,
		witnessScript: r.witnessScript
	} : {
		type: "sh",
		redeemScript: i,
		script: s,
		address: c,
		hash: a
	};
}, oo = (e, t = Hi) => {
	if (!Z(e, G.ecdsa)) throw Error("P2WPKH: invalid publicKey");
	if (e.length === 65) throw Error("P2WPKH: uncompressed public key");
	let n = zi(e);
	return {
		type: "wpkh",
		script: eo.encode({
			type: "wpkh",
			hash: n
		}),
		address: fo(t).encode({
			type: "wpkh",
			hash: n
		}),
		hash: n
	};
}, so = /* @__PURE__ */ gr(Ri);
function co(e, t) {
	if (t.length < 2 || t.length > 40) throw Error("Witness: invalid length");
	if (e > 16) throw Error("Witness: invalid version");
	if (e === 0 && t.length !== 20 && t.length !== 32) throw Error("Witness: invalid length for version");
}
function lo(e, t, n = Hi) {
	co(e, t);
	let r = e === 0 ? Tr : Er;
	return r.encode(n.bech32, [e].concat(r.toWords(t)));
}
function uo(e, t) {
	return so.encode(Li(Uint8Array.from(t), e));
}
function fo(e = Hi) {
	return Fi(e, {}, {}, "network"), {
		encode(t) {
			Fi(t, {}, {}, "from");
			let { type: n } = t;
			if (Pi(n, "from.type"), n === "wpkh" || n === "wsh") return lo(0, t.hash, e);
			if (n === "tr") return lo(1, t.pubkey, e);
			if (n === "p2a") return lo(1, Xa, e);
			if (n === "pkh") return uo(t.hash, [e.pubKeyHash]);
			if (n === "sh") return uo(t.hash, [e.scriptHash]);
			throw Error(`Unknown address type=${n}`);
		},
		decode(t) {
			if (Pi(t, "address"), t.length < 14 || t.length > 74) throw Error("Invalid address length");
			if (e.bech32 && t.toLowerCase().startsWith(`${e.bech32}1`)) {
				let n;
				try {
					if (n = Tr.decode(t), n.words[0] !== 0) throw Error(`bech32: wrong version=${n.words[0]}`);
				} catch {
					if (n = Er.decode(t), n.words[0] === 0) throw Error(`bech32m: wrong version=${n.words[0]}`);
				}
				if (n.prefix !== e.bech32) throw Error(`wrong bech32 prefix=${n.prefix}`);
				let [r, ...i] = n.words, a = Tr.fromWords(i);
				if (co(r, a), r === 0 && a.length === 32) return {
					type: "wsh",
					hash: a
				};
				if (r === 0 && a.length === 20) return {
					type: "wpkh",
					hash: a
				};
				if (r === 1 && a.length === 32) return {
					type: "tr",
					pubkey: a
				};
				if (r === 1 && W(a, Xa)) return {
					type: "p2a",
					script: ta.encode([1, a])
				};
				throw Error("Unknown witness program");
			}
			let n = so.decode(t);
			if (n.length !== 21) throw Error("Invalid base58 address");
			if (n[0] === e.pubKeyHash) return {
				type: "pkh",
				hash: n.slice(1)
			};
			if (n[0] === e.scriptHash) return {
				type: "sh",
				hash: n.slice(1)
			};
			throw Error(`Invalid address prefix=${n[0]}`);
		}
	};
}
var Q = /* @__PURE__ */ Object.freeze({
	DEFAULT: 0,
	ALL: 1,
	NONE: 2,
	SINGLE: 3,
	ANYONECANPAY: 128
}), po = /* @__PURE__ */ Object.freeze({
	DEFAULT: Q.DEFAULT,
	ALL: Q.ALL,
	NONE: Q.NONE,
	SINGLE: Q.SINGLE,
	ALL_ANYONECANPAY: Q.ALL | Q.ANYONECANPAY,
	NONE_ANYONECANPAY: Q.NONE | Q.ANYONECANPAY,
	SINGLE_ANYONECANPAY: Q.SINGLE | Q.ANYONECANPAY
}), mo = (e) => Array.from(e, (e) => e.toString(16).padStart(2, "0")).join(""), ho = (e) => Uint8Array.from(e.match(/../g) ?? [], (e) => parseInt(e, 16)), go = (e) => btoa(Array.from(e, (e) => String.fromCharCode(e)).join("")), _o = (e) => Uint8Array.from(atob(e), (e) => e.charCodeAt(0));
//#endregion
//#region src/bitcoin.ts
function $(e) {
	if (!e) throw Error("This page could not verify the Bitcoin transaction. Nothing was signed.");
}
function vo(e) {
	return mo(Bi(pa.encode(e)).reverse());
}
function yo({ amount: e, script: t }, n) {
	let r = fo().decode(n);
	$(r.type !== "p2a" && W(t, eo.encode(r)));
	let i = r.type === "pkh" || r.type === "sh" ? 148 : 67;
	$(e >= BigInt(3 * (9 + t.length + i)));
}
function bo({ expectedAddress: e, publicKey: t, keyType: n, recipient: r, amountSats: i, feeSats: a, psbt: o, inputIndexes: s }) {
	let c = n === "p2sh-p2wpkh";
	$((c || n === "p2wpkh") && r !== e);
	let l = fo().decode(e);
	$(l.type === (c ? "sh" : "wpkh") && fo().encode(l) === e);
	let u = eo.encode(l), d;
	if (c || t !== "") {
		$(typeof t == "string" && /^(02|03)[0-9a-f]{64}$/i.test(t));
		let n = oo(ho(t));
		$((c ? ao(n) : n).address === e), c && (d = n.script);
	}
	$(typeof o == "string" && o.length <= 262144);
	let { global: f, inputs: p } = Ya.decode(_o(o)), m = f.unsignedTx;
	$(m && m.version === 2 && m.lockTime === 0 && m.outputs.length >= 1 && m.outputs.length <= 2), $(p.length >= 1 && p.length <= 16 && Array.isArray(s) && s.length === p.length);
	let h = /* @__PURE__ */ new Set(), g = 0n, ee = p.map(({ nonWitnessUtxo: e }, t) => {
		let { txid: n, index: r, sequence: i, finalScriptSig: a } = m.inputs[t], o = mo(n) + ":" + r;
		$(a.length === 0 && s[t] === t && i === 4294967295 && !h.has(o)), h.add(o), $(e && vo(e) === mo(n));
		let c = e.outputs[r];
		return $(c && c.amount > 0n && W(c.script, u)), g += c.amount, {
			witnessUtxo: c,
			nonWitnessUtxo: e,
			redeemScript: d,
			sighashType: po.ALL
		};
	});
	$(g <= 2100000000000000n), $(go(Ya.encode({
		global: { unsignedTx: m },
		inputs: ee,
		outputs: m.outputs.map(() => ({}))
	})) === o);
	let [_, v] = m.outputs;
	yo(_, r), v && yo(v, e);
	let te = _.amount, ne = v?.amount ?? 0n, y = g - te - ne;
	if ($(te.toString() === i && y.toString() === a), $(y > 0n && y <= 100000n && te + y <= 5000000n), d) for (let e of m.inputs) e.finalScriptSig = ta.encode([d]);
	return {
		amount: te,
		change: ne,
		fee: y,
		txid: vo(m)
	};
}
function xo(e, t) {
	let n = /* @__PURE__ */ Error("The wallet did not sign the reviewed Bitcoin transaction. Nothing was sent.");
	if (typeof t != "string" || t.length > 262144) throw n;
	let r = _o(t), i = Ya.decode(_o(e)), { global: a, inputs: o } = Ya.decode(r);
	if (go(r) !== t || !i.global.unsignedTx || !a.unsignedTx || !W(pa.encode(i.global.unsignedTx), pa.encode(a.unsignedTx))) throw n;
	for (let [e, { partialSig: t, finalScriptWitness: r, sighashType: a }] of o.entries()) {
		if (a !== void 0 && a !== po.ALL) throw n;
		let o = i.inputs[e].redeemScript ?? i.inputs[e].witnessUtxo?.script, [s, c] = t?.[0] ?? [r?.[1], r?.[0]];
		if (!o || s?.length !== 33 || !W(oo(s).script, o) || c?.at(-1) !== po.ALL || t && t.length !== 1 || r && (r.length !== 2 || !W(r[0], c) || !W(r[1], s))) throw n;
	}
}
function So(e, t) {
	if (typeof e == "string" && e.length <= 262144 && /^[0-9a-f]+$/.test(e) && e.length % 2 == 0) {
		let n = fa.decode(ho(e));
		if (vo(n) === t && n.witnesses?.every((e) => e.length === 2 && e[0].at(-1) === po.ALL)) return;
	}
	throw Error("The signed Bitcoin transaction does not match the reviewed transfer. Nothing was sent.");
}
//#endregion
export { So as checkBitcoinRelease, xo as checkSignedPsbt, bo as readBitcoin };
