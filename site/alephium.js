//#region \0rolldown/runtime.js
var e = Object.create, t = Object.defineProperty, n = Object.getOwnPropertyDescriptor, r = Object.getOwnPropertyNames, i = Object.getPrototypeOf, a = Object.prototype.hasOwnProperty, o = (e, t) => () => (t || (e((t = { exports: {} }).exports, t), e = null), t.exports), s = (e, i, o, s) => {
	if (i && typeof i == "object" || typeof i == "function") for (var c = r(i), l = 0, u = c.length, d; l < u; l++) d = c[l], !a.call(e, d) && d !== o && t(e, d, {
		get: ((e) => i[e]).bind(null, d),
		enumerable: !(s = n(i, d)) || s.enumerable
	});
	return e;
}, c = (n, r, o) => (o = n == null ? {} : e(i(n)), s(r || !n || !n.__esModule || !a.call(n, "default") ? t(o, "default", {
	value: n,
	enumerable: !0
}) : o, n)), l = /* @__PURE__ */ c((/* @__PURE__ */ o(((e, t) => {
	t.exports = {};
})))()), u = BigInt(0), d = BigInt(1), f = BigInt(2), p = BigInt(3), m = BigInt(8), h = Object.freeze({
	a: u,
	b: BigInt(7),
	P: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
	n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
	h: d,
	Gx: BigInt("55066263022277343669578718895168534326250603453777594175500187360389116729240"),
	Gy: BigInt("32670510020758816978083085130507043184471273380659243275938904335757337482424"),
	beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee")
}), g = (e, t) => (e + t / f) / t, _ = {
	beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
	splitScalar(e) {
		let { n: t } = h, n = BigInt("0x3086d221a7d46bcde86c90e49284eb15"), r = -d * BigInt("0xe4437ed6010e88286f547fa90abfe4c3"), i = BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), a = n, o = BigInt("0x100000000000000000000000000000000"), s = g(a * e, t), c = g(-r * e, t), l = T(e - s * n - c * i, t), u = T(-s * r - c * a, t), f = l > o, p = u > o;
		if (f && (l = t - l), p && (u = t - u), l > o || u > o) throw Error("splitScalarEndo: Endomorphism failed, k=" + e);
		return {
			k1neg: f,
			k1: l,
			k2neg: p,
			k2: u
		};
	}
}, ee = 32, te = 32, ne = 33, re = 65;
function ie(e) {
	let { a: t, b: n } = h;
	return T(T(T(e * e) * e) + t * e + n);
}
var ae = h.a === u, oe = class extends Error {
	constructor(e) {
		super(e);
	}
};
function se(e) {
	if (!(e instanceof v)) throw TypeError("JacobianPoint expected");
}
var v = class e {
	constructor(e, t, n) {
		this.x = e, this.y = t, this.z = n;
	}
	static fromAffine(t) {
		if (!(t instanceof y)) throw TypeError("JacobianPoint#fromAffine: expected Point");
		return t.equals(y.ZERO) ? e.ZERO : new e(t.x, t.y, d);
	}
	static toAffineBatch(e) {
		let t = De(e.map((e) => e.z));
		return e.map((e, n) => e.toAffine(t[n]));
	}
	static normalizeZ(t) {
		return e.toAffineBatch(t).map(e.fromAffine);
	}
	equals(e) {
		se(e);
		let { x: t, y: n, z: r } = this, { x: i, y: a, z: o } = e, s = T(r * r), c = T(o * o), l = T(t * c), u = T(i * s), d = T(T(n * o) * c), f = T(T(a * r) * s);
		return l === u && d === f;
	}
	negate() {
		return new e(this.x, T(-this.y), this.z);
	}
	double() {
		let { x: t, y: n, z: r } = this, i = T(t * t), a = T(n * n), o = T(a * a), s = t + a, c = T(f * (T(s * s) - i - o)), l = T(p * i), u = T(T(l * l) - f * c), d = T(l * (c - u) - m * o), h = T(f * n * r);
		return new e(u, d, h);
	}
	add(t) {
		se(t);
		let { x: n, y: r, z: i } = this, { x: a, y: o, z: s } = t;
		if (a === u || o === u) return this;
		if (n === u || r === u) return t;
		let c = T(i * i), l = T(s * s), d = T(n * l), p = T(a * c), m = T(T(r * s) * l), h = T(T(o * i) * c), g = T(p - d), _ = T(h - m);
		if (g === u) return _ === u ? this.double() : e.ZERO;
		let ee = T(g * g), te = T(g * ee), ne = T(d * ee), re = T(_ * _ - te - f * ne), ie = T(_ * (ne - re) - m * te), ae = T(i * s * g);
		return new e(re, ie, ae);
	}
	subtract(e) {
		return this.add(e.negate());
	}
	multiplyUnsafe(t) {
		let n = e.ZERO;
		if (typeof t == "bigint" && t === u) return n;
		let r = we(t);
		if (r === d) return this;
		if (!ae) {
			let e = n, t = this;
			for (; r > u;) r & d && (e = e.add(t)), t = t.double(), r >>= d;
			return e;
		}
		let { k1neg: i, k1: a, k2neg: o, k2: s } = _.splitScalar(r), c = n, l = n, f = this;
		for (; a > u || s > u;) a & d && (c = c.add(f)), s & d && (l = l.add(f)), f = f.double(), a >>= d, s >>= d;
		return i && (c = c.negate()), o && (l = l.negate()), l = new e(T(l.x * _.beta), l.y, l.z), c.add(l);
	}
	precomputeWindow(e) {
		let t = ae ? 128 / e + 1 : 256 / e + 1, n = [], r = this, i = r;
		for (let a = 0; a < t; a++) {
			i = r, n.push(i);
			for (let t = 1; t < 2 ** (e - 1); t++) i = i.add(r), n.push(i);
			r = i.double();
		}
		return n;
	}
	wNAF(t, n) {
		!n && this.equals(e.BASE) && (n = y.BASE);
		let r = n && n._WINDOW_SIZE || 1;
		if (256 % r) throw Error("Point#wNAF: Invalid precomputation window, must be power of 2");
		let i = n && le.get(n);
		i || (i = this.precomputeWindow(r), n && r !== 1 && (i = e.normalizeZ(i), le.set(n, i)));
		let a = e.ZERO, o = e.BASE, s = 1 + (ae ? 128 / r : 256 / r), c = 2 ** (r - 1), l = BigInt(2 ** r - 1), u = 2 ** r, f = BigInt(r);
		for (let e = 0; e < s; e++) {
			let n = e * c, r = Number(t & l);
			t >>= f, r > c && (r -= u, t += d);
			let s = n, p = n + Math.abs(r) - 1, m = e % 2 != 0, h = r < 0;
			r === 0 ? o = o.add(ce(m, i[s])) : a = a.add(ce(h, i[p]));
		}
		return {
			p: a,
			f: o
		};
	}
	multiply(t, n) {
		let r = we(t), i, a;
		if (ae) {
			let { k1neg: t, k1: o, k2neg: s, k2: c } = _.splitScalar(r), { p: l, f: u } = this.wNAF(o, n), { p: d, f } = this.wNAF(c, n);
			l = ce(t, l), d = ce(s, d), d = new e(T(d.x * _.beta), d.y, d.z), i = l.add(d), a = u.add(f);
		} else {
			let { p: e, f: t } = this.wNAF(r, n);
			i = e, a = t;
		}
		return e.normalizeZ([i, a])[0];
	}
	toAffine(t) {
		let { x: n, y: r, z: i } = this, a = this.equals(e.ZERO);
		t ??= a ? m : Ee(i);
		let o = t, s = T(o * o), c = T(s * o), l = T(n * s), u = T(r * c), f = T(i * o);
		if (a) return y.ZERO;
		if (f !== d) throw Error("invZ was invalid");
		return new y(l, u);
	}
};
v.BASE = new v(h.Gx, h.Gy, d), v.ZERO = new v(u, d, u);
function ce(e, t) {
	let n = t.negate();
	return e ? n : t;
}
var le = /* @__PURE__ */ new WeakMap(), y = class e {
	constructor(e, t) {
		this.x = e, this.y = t;
	}
	_setWindowSize(e) {
		this._WINDOW_SIZE = e, le.delete(this);
	}
	hasEvenY() {
		return this.y % f === u;
	}
	static fromCompressedHex(t) {
		let n = t.length === 32, r = C(n ? t : t.subarray(1));
		if (!Ne(r)) throw Error("Point is not on curve");
		let i = Te(ie(r)), a = (i & d) === d;
		n ? a && (i = T(-i)) : (t[0] & 1) == 1 !== a && (i = T(-i));
		let o = new e(r, i);
		return o.assertValidity(), o;
	}
	static fromUncompressedHex(t) {
		let n = C(t.subarray(1, 33)), r = C(t.subarray(33, 65)), i = new e(n, r);
		return i.assertValidity(), i;
	}
	static fromHex(e) {
		let t = w(e), n = t.length, r = t[0];
		if (n === ee || n === ne && (r === 2 || r === 3)) return this.fromCompressedHex(t);
		if (n === re && r === 4) return this.fromUncompressedHex(t);
		throw Error(`Point.fromHex: received invalid point. Expected 32-${ne} compressed bytes or ${re} uncompressed bytes, not ${n}`);
	}
	static fromPrivateKey(t) {
		return e.BASE.multiply(Pe(t));
	}
	static fromSignature(t, n, r) {
		let { r: i, s: a } = Ie(n);
		if (![
			0,
			1,
			2,
			3
		].includes(r)) throw Error("Cannot recover: invalid recovery bit");
		let o = ke(w(t)), { n: s } = h, c = r === 2 || r === 3 ? i + s : i, l = Ee(c, s), u = T(-o * l, s), d = T(a * l, s), f = r & 1 ? "03" : "02", p = e.fromHex(f + S(c)), m = e.BASE.multiplyAndAddUnsafe(p, u, d);
		if (!m) throw Error("Cannot recover signature: point at infinify");
		return m.assertValidity(), m;
	}
	toRawBytes(e = !1) {
		return x(this.toHex(e));
	}
	toHex(e = !1) {
		let t = S(this.x);
		return e ? `${this.hasEvenY() ? "02" : "03"}${t}` : `04${t}${S(this.y)}`;
	}
	toHexX() {
		return this.toHex(!0).slice(2);
	}
	toRawX() {
		return this.toRawBytes(!0).slice(1);
	}
	assertValidity() {
		let { x: e, y: t } = this;
		if (!Ne(e) || !Ne(t) || T(T(t * t) - ie(e)) !== u) throw Error("Point is not on elliptic curve");
	}
	equals(e) {
		return this.x === e.x && this.y === e.y;
	}
	negate() {
		return new e(this.x, T(-this.y));
	}
	double() {
		return v.fromAffine(this).double().toAffine();
	}
	add(e) {
		return v.fromAffine(this).add(v.fromAffine(e)).toAffine();
	}
	subtract(e) {
		return this.add(e.negate());
	}
	multiply(e) {
		return v.fromAffine(this).multiply(e, this).toAffine();
	}
	multiplyAndAddUnsafe(t, n, r) {
		let i = v.fromAffine(this), a = n === u || n === d || this !== e.BASE ? i.multiplyUnsafe(n) : i.multiply(n), o = v.fromAffine(t).multiplyUnsafe(r), s = a.add(o);
		return s.equals(v.ZERO) ? void 0 : s.toAffine();
	}
};
y.BASE = new y(h.Gx, h.Gy), y.ZERO = new y(u, u);
function ue(e) {
	return Number.parseInt(e[0], 16) >= 8 ? "00" + e : e;
}
function de(e) {
	if (e.length < 2 || e[0] !== 2) throw Error(`Invalid signature integer tag: ${ve(e)}`);
	let t = e[1], n = e.subarray(2, t + 2);
	if (!t || n.length !== t) throw Error("Invalid signature integer: wrong length");
	if (n[0] === 0 && n[1] <= 127) throw Error("Invalid signature integer: trailing length");
	return {
		data: C(n),
		left: e.subarray(t + 2)
	};
}
function fe(e) {
	if (e.length < 2 || e[0] != 48) throw Error(`Invalid signature tag: ${ve(e)}`);
	if (e[1] !== e.length - 2) throw Error("Invalid signature: incorrect length");
	let { data: t, left: n } = de(e.subarray(2)), { data: r, left: i } = de(n);
	if (i.length) throw Error(`Invalid signature: left bytes after parsing: ${ve(i)}`);
	return {
		r: t,
		s: r
	};
}
var pe = class e {
	constructor(e, t) {
		this.r = e, this.s = t, this.assertValidity();
	}
	static fromCompact(t) {
		let n = me(t), r = "Signature.fromCompact";
		if (typeof t != "string" && !n) throw TypeError(`${r}: Expected string or Uint8Array`);
		let i = n ? ve(t) : t;
		if (i.length !== 128) throw Error(`${r}: Expected 64-byte hex`);
		return new e(Ce(i.slice(0, 64)), Ce(i.slice(64, 128)));
	}
	static fromDER(t) {
		let n = me(t);
		if (typeof t != "string" && !n) throw TypeError("Signature.fromDER: Expected string or Uint8Array");
		let { r, s: i } = fe(n ? t : x(t));
		return new e(r, i);
	}
	static fromHex(e) {
		return this.fromDER(e);
	}
	assertValidity() {
		let { r: e, s: t } = this;
		if (!Me(e)) throw Error("Invalid Signature: r must be 0 < r < n");
		if (!Me(t)) throw Error("Invalid Signature: s must be 0 < s < n");
	}
	hasHighS() {
		let e = h.n >> d;
		return this.s > e;
	}
	normalizeS() {
		return this.hasHighS() ? new e(this.r, T(-this.s, h.n)) : this;
	}
	toDERRawBytes() {
		return x(this.toDERHex());
	}
	toDERHex() {
		let e = ue(Se(this.s)), t = ue(Se(this.r)), n = e.length / 2, r = t.length / 2, i = Se(n), a = Se(r);
		return `30${Se(r + n + 4)}02${a}${t}02${i}${e}`;
	}
	toRawBytes() {
		return this.toDERRawBytes();
	}
	toHex() {
		return this.toDERHex();
	}
	toCompactRawBytes() {
		return x(this.toCompactHex());
	}
	toCompactHex() {
		return S(this.r) + S(this.s);
	}
};
function me(e) {
	return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array";
}
function he(e) {
	if (!me(e)) throw Error("Uint8Array expected");
}
function ge(...e) {
	if (e.every(he), e.length === 1) return e[0];
	let t = e.reduce((e, t) => e + t.length, 0), n = new Uint8Array(t);
	for (let t = 0, r = 0; t < e.length; t++) {
		let i = e[t];
		n.set(i, r), r += i.length;
	}
	return n;
}
var _e = Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function ve(e) {
	he(e);
	let t = "";
	for (let n = 0; n < e.length; n++) t += _e[e[n]];
	return t;
}
var b = {
	_0: 48,
	_9: 57,
	A: 65,
	F: 70,
	a: 97,
	f: 102
};
function ye(e) {
	if (e >= b._0 && e <= b._9) return e - b._0;
	if (e >= b.A && e <= b.F) return e - (b.A - 10);
	if (e >= b.a && e <= b.f) return e - (b.a - 10);
}
function x(e) {
	if (typeof e != "string") throw Error("hex string expected, got " + typeof e);
	let t = e.length, n = t / 2;
	if (t % 2) throw Error("hex string expected, got unpadded hex of length " + t);
	let r = new Uint8Array(n);
	for (let t = 0, i = 0; t < n; t++, i += 2) {
		let n = ye(e.charCodeAt(i)), a = ye(e.charCodeAt(i + 1));
		if (n === void 0 || a === void 0) {
			let t = e[i] + e[i + 1];
			throw Error("hex string expected, got non-hex character \"" + t + "\" at index " + i);
		}
		r[t] = n * 16 + a;
	}
	return r;
}
var be = BigInt("0x10000000000000000000000000000000000000000000000000000000000000000");
function S(e) {
	if (typeof e != "bigint") throw Error("Expected bigint");
	if (!(u <= e && e < be)) throw Error("Expected number 0 <= n < 2^256");
	return e.toString(16).padStart(64, "0");
}
function xe(e) {
	let t = x(S(e));
	if (t.length !== 32) throw Error("Error: expected 32 bytes");
	return t;
}
function Se(e) {
	let t = e.toString(16);
	return t.length & 1 ? `0${t}` : t;
}
function Ce(e) {
	if (typeof e != "string") throw TypeError("hexToNumber: expected string, got " + typeof e);
	return BigInt(`0x${e}`);
}
function C(e) {
	return Ce(ve(e));
}
function w(e) {
	return me(e) ? Uint8Array.from(e) : x(e);
}
function we(e) {
	if (typeof e == "number" && Number.isSafeInteger(e) && e > 0) return BigInt(e);
	if (typeof e == "bigint" && Me(e)) return e;
	throw TypeError("Expected valid private scalar: 0 < scalar < curve.n");
}
function T(e, t = h.P) {
	let n = e % t;
	return n >= u ? n : t + n;
}
function E(e, t) {
	let { P: n } = h, r = e;
	for (; t-- > u;) r *= r, r %= n;
	return r;
}
function Te(e) {
	let { P: t } = h, n = BigInt(6), r = BigInt(11), i = BigInt(22), a = BigInt(23), o = BigInt(44), s = BigInt(88), c = e * e * e % t, l = c * c * e % t, u = E(E(E(l, p) * l % t, p) * l % t, f) * c % t, d = E(u, r) * u % t, m = E(d, i) * d % t, g = E(m, o) * m % t, _ = E(E(E(E(E(E(g, s) * g % t, o) * m % t, p) * l % t, a) * d % t, n) * c % t, f);
	if (_ * _ % t !== e) throw Error("Cannot find square root");
	return _;
}
function Ee(e, t = h.P) {
	if (e === u || t <= u) throw Error(`invert: expected positive integers, got n=${e} mod=${t}`);
	let n = T(e, t), r = t, i = u, a = d, o = d, s = u;
	for (; n !== u;) {
		let e = r / n, t = r % n, c = i - o * e, l = a - s * e;
		r = n, n = t, i = o, a = s, o = c, s = l;
	}
	if (r !== d) throw Error("invert: does not exist");
	return T(i, t);
}
function De(e, t = h.P) {
	let n = Array(e.length), r = Ee(e.reduce((e, r, i) => r === u ? e : (n[i] = e, T(e * r, t)), d), t);
	return e.reduceRight((e, r, i) => r === u ? e : (n[i] = T(e * n[i], t), T(e * r, t)), r), n;
}
function Oe(e) {
	let t = e.length * 8 - 256, n = C(e);
	return t > 0 ? n >> BigInt(t) : n;
}
function ke(e, t = !1) {
	let n = Oe(e);
	if (t) return n;
	let { n: r } = h;
	return n >= r ? n - r : n;
}
var Ae, je;
function Me(e) {
	return u < e && e < h.n;
}
function Ne(e) {
	return u < e && e < h.P;
}
function Pe(e) {
	let t;
	if (typeof e == "bigint") t = e;
	else if (typeof e == "number" && Number.isSafeInteger(e) && e > 0) t = BigInt(e);
	else if (typeof e == "string") {
		if (e.length !== 64) throw Error("Expected 32 bytes of private key");
		t = Ce(e);
	} else if (me(e)) {
		if (e.length !== te) throw Error("Expected 32 bytes of private key");
		t = C(e);
	} else throw TypeError("Expected valid private key");
	if (!Me(t)) throw Error("Expected private key: 0 < key < n");
	return t;
}
function Fe(e) {
	return e instanceof y ? (e.assertValidity(), e) : y.fromHex(e);
}
function Ie(e) {
	if (e instanceof pe) return e.assertValidity(), e;
	try {
		return pe.fromDER(e);
	} catch {
		return pe.fromCompact(e);
	}
}
var Le = { strict: !0 };
function Re(e, t, n, r = Le) {
	let i;
	try {
		i = Ie(e), t = w(t);
	} catch {
		return !1;
	}
	let { r: a, s: o } = i;
	if (r.strict && i.hasHighS()) return !1;
	let s = ke(t), c;
	try {
		c = Fe(n);
	} catch {
		return !1;
	}
	let { n: l } = h, u = Ee(o, l), d = T(s * u, l), f = T(a * u, l), p = y.BASE.multiplyAndAddUnsafe(c, d, f);
	return p ? T(p.x, l) === a : !1;
}
function ze(e) {
	return T(C(e), h.n);
}
var Be = class e {
	constructor(e, t) {
		this.r = e, this.s = t, this.assertValidity();
	}
	static fromHex(t) {
		let n = w(t);
		if (n.length !== 64) throw TypeError(`SchnorrSignature.fromHex: expected 64 bytes, not ${n.length}`);
		let r = C(n.subarray(0, 32)), i = C(n.subarray(32, 64));
		return new e(r, i);
	}
	assertValidity() {
		let { r: e, s: t } = this;
		if (!Ne(e) || !Me(t)) throw Error("Invalid signature");
	}
	toHex() {
		return S(this.r) + S(this.s);
	}
	toRawBytes() {
		return x(this.toHex());
	}
};
function Ve(e) {
	return y.fromPrivateKey(e).toRawX();
}
var He = class {
	constructor(e, t, n = k.randomBytes()) {
		if (e == null) throw TypeError(`sign: Expected valid message, not "${e}"`);
		this.m = w(e);
		let { x: r, scalar: i } = this.getScalar(Pe(t));
		if (this.px = r, this.d = i, this.rand = w(n), this.rand.length !== 32) throw TypeError("sign: Expected 32 bytes of aux randomness");
	}
	getScalar(e) {
		let t = y.fromPrivateKey(e);
		return {
			point: t,
			scalar: t.hasEvenY() ? e : h.n - e,
			x: t.toRawX()
		};
	}
	initNonce(e, t) {
		return xe(e ^ C(t));
	}
	finalizeNonce(e) {
		let t = T(C(e), h.n);
		if (t === u) throw Error("sign: Creation of signature failed. k is zero");
		let { point: n, x: r, scalar: i } = this.getScalar(t);
		return {
			R: n,
			rx: r,
			k: i
		};
	}
	finalizeSig(e, t, n, r) {
		return new Be(e.x, T(t + n * r, h.n)).toRawBytes();
	}
	error() {
		throw Error("sign: Invalid signature produced");
	}
	async calc() {
		let { m: e, d: t, px: n, rand: r } = this, i = k.taggedHash, a = this.initNonce(t, await i(O.aux, r)), { R: o, rx: s, k: c } = this.finalizeNonce(await i(O.nonce, a, n, e)), l = ze(await i(O.challenge, s, n, e)), u = this.finalizeSig(o, c, l, t);
		return await qe(u, e, n) || this.error(), u;
	}
	calcSync() {
		let { m: e, d: t, px: n, rand: r } = this, i = k.taggedHashSync, a = this.initNonce(t, i(O.aux, r)), { R: o, rx: s, k: c } = this.finalizeNonce(i(O.nonce, a, n, e)), l = ze(i(O.challenge, s, n, e)), u = this.finalizeSig(o, c, l, t);
		return Je(u, e, n) || this.error(), u;
	}
};
async function Ue(e, t, n) {
	return new He(e, t, n).calc();
}
function We(e, t, n) {
	return new He(e, t, n).calcSync();
}
function Ge(e, t, n) {
	let r = e instanceof Be, i = r ? e : Be.fromHex(e);
	return r && i.assertValidity(), {
		...i,
		m: w(t),
		P: Fe(n)
	};
}
function Ke(e, t, n, r) {
	let i = y.BASE.multiplyAndAddUnsafe(t, Pe(n), T(-r, h.n));
	return !(!i || !i.hasEvenY() || i.x !== e);
}
async function qe(e, t, n) {
	try {
		let { r, s: i, m: a, P: o } = Ge(e, t, n);
		return Ke(r, o, i, ze(await k.taggedHash(O.challenge, xe(r), o.toRawX(), a)));
	} catch {
		return !1;
	}
}
function Je(e, t, n) {
	try {
		let { r, s: i, m: a, P: o } = Ge(e, t, n);
		return Ke(r, o, i, ze(k.taggedHashSync(O.challenge, xe(r), o.toRawX(), a)));
	} catch (e) {
		if (e instanceof oe) throw e;
		return !1;
	}
}
var Ye = {
	Signature: Be,
	getPublicKey: Ve,
	sign: Ue,
	verify: qe,
	signSync: We,
	verifySync: Je
};
y.BASE._setWindowSize(8);
var D = {
	node: l,
	web: typeof self == "object" && "crypto" in self ? self.crypto : void 0
}, O = {
	challenge: "BIP0340/challenge",
	aux: "BIP0340/aux",
	nonce: "BIP0340/nonce"
}, Xe = {}, k = {
	bytesToHex: ve,
	hexToBytes: x,
	concatBytes: ge,
	mod: T,
	invert: Ee,
	isValidPrivateKey(e) {
		try {
			return Pe(e), !0;
		} catch {
			return !1;
		}
	},
	_bigintTo32Bytes: xe,
	_normalizePrivateKey: Pe,
	hashToPrivateKey: (e) => {
		if (e = w(e), e.length < 40 || e.length > 1024) throw Error("Expected valid bytes of private key as per FIPS 186");
		return xe(T(C(e), h.n - d) + d);
	},
	randomBytes: (e = 32) => {
		if (D.web) return D.web.getRandomValues(new Uint8Array(e));
		if (D.node) {
			let { randomBytes: t } = D.node;
			return Uint8Array.from(t(e));
		}
		throw Error("The environment doesn't have randomBytes function");
	},
	randomPrivateKey: () => k.hashToPrivateKey(k.randomBytes(40)),
	precompute(e = 8, t = y.BASE) {
		let n = t === y.BASE ? t : new y(t.x, t.y);
		return n._setWindowSize(e), n.multiply(p), n;
	},
	sha256: async (...e) => {
		if (D.web) {
			let t = await D.web.subtle.digest("SHA-256", ge(...e));
			return new Uint8Array(t);
		}
		if (D.node) {
			let { createHash: t } = D.node, n = t("sha256");
			return e.forEach((e) => n.update(e)), Uint8Array.from(n.digest());
		}
		throw Error("The environment doesn't have sha256 function");
	},
	hmacSha256: async (e, ...t) => {
		if (D.web) {
			let n = await D.web.subtle.importKey("raw", e, {
				name: "HMAC",
				hash: { name: "SHA-256" }
			}, !1, ["sign"]), r = ge(...t), i = await D.web.subtle.sign("HMAC", n, r);
			return new Uint8Array(i);
		}
		if (D.node) {
			let { createHmac: n } = D.node, r = n("sha256", e);
			return t.forEach((e) => r.update(e)), Uint8Array.from(r.digest());
		}
		throw Error("The environment doesn't have hmac-sha256 function");
	},
	sha256Sync: void 0,
	hmacSha256Sync: void 0,
	taggedHash: async (e, ...t) => {
		let n = Xe[e];
		if (n === void 0) {
			let t = await k.sha256(Uint8Array.from(e, (e) => e.charCodeAt(0)));
			n = ge(t, t), Xe[e] = n;
		}
		return k.sha256(n, ...t);
	},
	taggedHashSync: (e, ...t) => {
		if (typeof Ae != "function") throw new oe("sha256Sync is undefined, you need to set it");
		let n = Xe[e];
		if (n === void 0) {
			let t = Ae(Uint8Array.from(e, (e) => e.charCodeAt(0)));
			n = ge(t, t), Xe[e] = n;
		}
		return Ae(n, ...t);
	},
	_JacobianPoint: v
};
Object.defineProperties(k, {
	sha256Sync: {
		configurable: !1,
		get() {
			return Ae;
		},
		set(e) {
			Ae ||= e;
		}
	},
	hmacSha256Sync: {
		configurable: !1,
		get() {
			return je;
		},
		set(e) {
			je ||= e;
		}
	}
});
//#endregion
//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/utils.js
function Ze(e) {
	return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array";
}
function Qe(e) {
	if (!Number.isSafeInteger(e) || e < 0) throw Error("positive integer expected, got " + e);
}
function $e(e, ...t) {
	if (!Ze(e)) throw Error("Uint8Array expected");
	if (t.length > 0 && !t.includes(e.length)) throw Error("Uint8Array expected of length " + t + ", got length=" + e.length);
}
function et(e) {
	if (typeof e != "function" || typeof e.create != "function") throw Error("Hash should be wrapped by utils.createHasher");
	Qe(e.outputLen), Qe(e.blockLen);
}
function tt(e, t = !0) {
	if (e.destroyed) throw Error("Hash instance has been destroyed");
	if (t && e.finished) throw Error("Hash#digest() has already been called");
}
function nt(e, t) {
	$e(e);
	let n = t.outputLen;
	if (e.length < n) throw Error("digestInto() expects output buffer of length at least " + n);
}
function rt(e) {
	return new Uint32Array(e.buffer, e.byteOffset, Math.floor(e.byteLength / 4));
}
function it(...e) {
	for (let t = 0; t < e.length; t++) e[t].fill(0);
}
function at(e) {
	return new DataView(e.buffer, e.byteOffset, e.byteLength);
}
function A(e, t) {
	return e << 32 - t | e >>> t;
}
var ot = new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68;
function st(e) {
	return e << 24 & 4278190080 | e << 8 & 16711680 | e >>> 8 & 65280 | e >>> 24 & 255;
}
var j = ot ? (e) => e : (e) => st(e);
function ct(e) {
	for (let t = 0; t < e.length; t++) e[t] = st(e[t]);
	return e;
}
var lt = ot ? (e) => e : ct, ut = typeof Uint8Array.from([]).toHex == "function" && typeof Uint8Array.fromHex == "function", dt = /* @__PURE__ */ Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function ft(e) {
	if ($e(e), ut) return e.toHex();
	let t = "";
	for (let n = 0; n < e.length; n++) t += dt[e[n]];
	return t;
}
function pt(e) {
	if (typeof e != "string") throw Error("string expected");
	return new Uint8Array(new TextEncoder().encode(e));
}
function M(e) {
	return typeof e == "string" && (e = pt(e)), $e(e), e;
}
var mt = class {};
function ht(e) {
	let t = (t) => e().update(M(t)).digest(), n = e();
	return t.outputLen = n.outputLen, t.blockLen = n.blockLen, t.create = () => e(), t;
}
function gt(e) {
	let t = (t, n) => e(n).update(M(t)).digest(), n = e({});
	return t.outputLen = n.outputLen, t.blockLen = n.blockLen, t.create = (t) => e(t), t;
}
//#endregion
//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/_md.js
function _t(e, t, n, r) {
	if (typeof e.setBigUint64 == "function") return e.setBigUint64(t, n, r);
	let i = BigInt(32), a = BigInt(4294967295), o = Number(n >> i & a), s = Number(n & a), c = r ? 4 : 0, l = r ? 0 : 4;
	e.setUint32(t + c, o, r), e.setUint32(t + l, s, r);
}
function vt(e, t, n) {
	return e & t ^ ~e & n;
}
function yt(e, t, n) {
	return e & t ^ e & n ^ t & n;
}
var bt = class extends mt {
	constructor(e, t, n, r) {
		super(), this.finished = !1, this.length = 0, this.pos = 0, this.destroyed = !1, this.blockLen = e, this.outputLen = t, this.padOffset = n, this.isLE = r, this.buffer = new Uint8Array(e), this.view = at(this.buffer);
	}
	update(e) {
		tt(this), e = M(e), $e(e);
		let { view: t, buffer: n, blockLen: r } = this, i = e.length;
		for (let a = 0; a < i;) {
			let o = Math.min(r - this.pos, i - a);
			if (o === r) {
				let t = at(e);
				for (; r <= i - a; a += r) this.process(t, a);
				continue;
			}
			n.set(e.subarray(a, a + o), this.pos), this.pos += o, a += o, this.pos === r && (this.process(t, 0), this.pos = 0);
		}
		return this.length += e.length, this.roundClean(), this;
	}
	digestInto(e) {
		tt(this), nt(e, this), this.finished = !0;
		let { buffer: t, view: n, blockLen: r, isLE: i } = this, { pos: a } = this;
		t[a++] = 128, it(this.buffer.subarray(a)), this.padOffset > r - a && (this.process(n, 0), a = 0);
		for (let e = a; e < r; e++) t[e] = 0;
		_t(n, r - 8, BigInt(this.length * 8), i), this.process(n, 0);
		let o = at(e), s = this.outputLen;
		if (s % 4) throw Error("_sha2: outputLen should be aligned to 32bit");
		let c = s / 4, l = this.get();
		if (c > l.length) throw Error("_sha2: outputLen bigger than state");
		for (let e = 0; e < c; e++) o.setUint32(4 * e, l[e], i);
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
}, N = /* @__PURE__ */ Uint32Array.from([
	1779033703,
	3144134277,
	1013904242,
	2773480762,
	1359893119,
	2600822924,
	528734635,
	1541459225
]), xt = /* @__PURE__ */ BigInt(2 ** 32 - 1), St = /* @__PURE__ */ BigInt(32);
function Ct(e, t = !1) {
	return t ? {
		h: Number(e & xt),
		l: Number(e >> St & xt)
	} : {
		h: Number(e >> St & xt) | 0,
		l: Number(e & xt) | 0
	};
}
var wt = (e, t, n) => e >>> n | t << 32 - n, Tt = (e, t, n) => e << 32 - n | t >>> n, Et = (e, t, n) => e << 64 - n | t >>> n - 32, Dt = (e, t, n) => e >>> n - 32 | t << 64 - n, Ot = (e, t) => t, kt = (e, t) => e;
function At(e, t, n, r) {
	let i = (t >>> 0) + (r >>> 0);
	return {
		h: e + n + (i / 2 ** 32 | 0) | 0,
		l: i | 0
	};
}
var jt = (e, t, n) => (e >>> 0) + (t >>> 0) + (n >>> 0), Mt = (e, t, n, r) => t + n + r + (e / 2 ** 32 | 0) | 0, Nt = /* @__PURE__ */ Uint32Array.from([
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
]), P = /* @__PURE__ */ new Uint32Array(64), Pt = class extends bt {
	constructor(e = 32) {
		super(64, e, 8, !1), this.A = N[0] | 0, this.B = N[1] | 0, this.C = N[2] | 0, this.D = N[3] | 0, this.E = N[4] | 0, this.F = N[5] | 0, this.G = N[6] | 0, this.H = N[7] | 0;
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
		for (let n = 0; n < 16; n++, t += 4) P[n] = e.getUint32(t, !1);
		for (let e = 16; e < 64; e++) {
			let t = P[e - 15], n = P[e - 2], r = A(t, 7) ^ A(t, 18) ^ t >>> 3, i = A(n, 17) ^ A(n, 19) ^ n >>> 10;
			P[e] = i + P[e - 7] + r + P[e - 16] | 0;
		}
		let { A: n, B: r, C: i, D: a, E: o, F: s, G: c, H: l } = this;
		for (let e = 0; e < 64; e++) {
			let t = A(o, 6) ^ A(o, 11) ^ A(o, 25), u = l + t + vt(o, s, c) + Nt[e] + P[e] | 0, d = (A(n, 2) ^ A(n, 13) ^ A(n, 22)) + yt(n, r, i) | 0;
			l = c, c = s, s = o, o = a + u | 0, a = i, i = r, r = n, n = u + d | 0;
		}
		n = n + this.A | 0, r = r + this.B | 0, i = i + this.C | 0, a = a + this.D | 0, o = o + this.E | 0, s = s + this.F | 0, c = c + this.G | 0, l = l + this.H | 0, this.set(n, r, i, a, o, s, c, l);
	}
	roundClean() {
		it(P);
	}
	destroy() {
		this.set(0, 0, 0, 0, 0, 0, 0, 0), it(this.buffer);
	}
}, Ft = /* @__PURE__ */ ht(() => new Pt()), It = class extends mt {
	constructor(e, t) {
		super(), this.finished = !1, this.destroyed = !1, et(e);
		let n = M(t);
		if (this.iHash = e.create(), typeof this.iHash.update != "function") throw Error("Expected instance of class which extends utils.Hash");
		this.blockLen = this.iHash.blockLen, this.outputLen = this.iHash.outputLen;
		let r = this.blockLen, i = new Uint8Array(r);
		i.set(n.length > r ? e.create().update(n).digest() : n);
		for (let e = 0; e < i.length; e++) i[e] ^= 54;
		this.iHash.update(i), this.oHash = e.create();
		for (let e = 0; e < i.length; e++) i[e] ^= 106;
		this.oHash.update(i), it(i);
	}
	update(e) {
		return tt(this), this.iHash.update(e), this;
	}
	digestInto(e) {
		tt(this), $e(e, this.outputLen), this.finished = !0, this.iHash.digestInto(e), this.oHash.update(e), this.oHash.digestInto(e), this.destroy();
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
}, Lt = (e, t, n) => new It(e, t).update(n).digest();
Lt.create = (e, t) => new It(e, t);
//#endregion
//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/_blake.js
var Rt = /* @__PURE__ */ Uint8Array.from([
	0,
	1,
	2,
	3,
	4,
	5,
	6,
	7,
	8,
	9,
	10,
	11,
	12,
	13,
	14,
	15,
	14,
	10,
	4,
	8,
	9,
	15,
	13,
	6,
	1,
	12,
	0,
	2,
	11,
	7,
	5,
	3,
	11,
	8,
	12,
	0,
	5,
	2,
	15,
	13,
	10,
	14,
	3,
	6,
	7,
	1,
	9,
	4,
	7,
	9,
	3,
	1,
	13,
	12,
	11,
	14,
	2,
	6,
	5,
	10,
	4,
	0,
	15,
	8,
	9,
	0,
	5,
	7,
	2,
	4,
	10,
	15,
	14,
	1,
	11,
	12,
	6,
	8,
	3,
	13,
	2,
	12,
	6,
	10,
	0,
	11,
	8,
	3,
	4,
	13,
	7,
	5,
	15,
	14,
	1,
	9,
	12,
	5,
	1,
	15,
	14,
	13,
	4,
	10,
	0,
	7,
	6,
	3,
	9,
	2,
	8,
	11,
	13,
	11,
	7,
	14,
	12,
	1,
	3,
	9,
	5,
	0,
	15,
	4,
	8,
	6,
	2,
	10,
	6,
	15,
	14,
	9,
	11,
	3,
	0,
	8,
	12,
	2,
	13,
	7,
	1,
	4,
	10,
	5,
	10,
	2,
	8,
	4,
	7,
	6,
	1,
	5,
	15,
	11,
	9,
	14,
	3,
	12,
	13,
	0,
	0,
	1,
	2,
	3,
	4,
	5,
	6,
	7,
	8,
	9,
	10,
	11,
	12,
	13,
	14,
	15,
	14,
	10,
	4,
	8,
	9,
	15,
	13,
	6,
	1,
	12,
	0,
	2,
	11,
	7,
	5,
	3,
	11,
	8,
	12,
	0,
	5,
	2,
	15,
	13,
	10,
	14,
	3,
	6,
	7,
	1,
	9,
	4,
	7,
	9,
	3,
	1,
	13,
	12,
	11,
	14,
	2,
	6,
	5,
	10,
	4,
	0,
	15,
	8,
	9,
	0,
	5,
	7,
	2,
	4,
	10,
	15,
	14,
	1,
	11,
	12,
	6,
	8,
	3,
	13,
	2,
	12,
	6,
	10,
	0,
	11,
	8,
	3,
	4,
	13,
	7,
	5,
	15,
	14,
	1,
	9
]), F = /* @__PURE__ */ Uint32Array.from([
	4089235720,
	1779033703,
	2227873595,
	3144134277,
	4271175723,
	1013904242,
	1595750129,
	2773480762,
	2917565137,
	1359893119,
	725511199,
	2600822924,
	4215389547,
	528734635,
	327033209,
	1541459225
]), I = /* @__PURE__ */ new Uint32Array(32);
function L(e, t, n, r, i, a) {
	let o = i[a], s = i[a + 1], c = I[2 * e], l = I[2 * e + 1], u = I[2 * t], d = I[2 * t + 1], f = I[2 * n], p = I[2 * n + 1], m = I[2 * r], h = I[2 * r + 1], g = jt(c, u, o);
	l = Mt(g, l, d, s), c = g | 0, {Dh: h, Dl: m} = {
		Dh: h ^ l,
		Dl: m ^ c
	}, {Dh: h, Dl: m} = {
		Dh: Ot(h, m),
		Dl: kt(h, m)
	}, {h: p, l: f} = At(p, f, h, m), {Bh: d, Bl: u} = {
		Bh: d ^ p,
		Bl: u ^ f
	}, {Bh: d, Bl: u} = {
		Bh: wt(d, u, 24),
		Bl: Tt(d, u, 24)
	}, I[2 * e] = c, I[2 * e + 1] = l, I[2 * t] = u, I[2 * t + 1] = d, I[2 * n] = f, I[2 * n + 1] = p, I[2 * r] = m, I[2 * r + 1] = h;
}
function R(e, t, n, r, i, a) {
	let o = i[a], s = i[a + 1], c = I[2 * e], l = I[2 * e + 1], u = I[2 * t], d = I[2 * t + 1], f = I[2 * n], p = I[2 * n + 1], m = I[2 * r], h = I[2 * r + 1], g = jt(c, u, o);
	l = Mt(g, l, d, s), c = g | 0, {Dh: h, Dl: m} = {
		Dh: h ^ l,
		Dl: m ^ c
	}, {Dh: h, Dl: m} = {
		Dh: wt(h, m, 16),
		Dl: Tt(h, m, 16)
	}, {h: p, l: f} = At(p, f, h, m), {Bh: d, Bl: u} = {
		Bh: d ^ p,
		Bl: u ^ f
	}, {Bh: d, Bl: u} = {
		Bh: Et(d, u, 63),
		Bl: Dt(d, u, 63)
	}, I[2 * e] = c, I[2 * e + 1] = l, I[2 * t] = u, I[2 * t + 1] = d, I[2 * n] = f, I[2 * n + 1] = p, I[2 * r] = m, I[2 * r + 1] = h;
}
function zt(e, t = {}, n, r, i) {
	if (Qe(n), e < 0 || e > n) throw Error("outputLen bigger than keyLen");
	let { key: a, salt: o, personalization: s } = t;
	if (a !== void 0 && (a.length < 1 || a.length > n)) throw Error("key length must be undefined or 1.." + n);
	if (o !== void 0 && o.length !== r) throw Error("salt must be undefined or " + r);
	if (s !== void 0 && s.length !== i) throw Error("personalization must be undefined or " + i);
}
var Bt = class extends mt {
	constructor(e, t) {
		super(), this.finished = !1, this.destroyed = !1, this.length = 0, this.pos = 0, Qe(e), Qe(t), this.blockLen = e, this.outputLen = t, this.buffer = new Uint8Array(e), this.buffer32 = rt(this.buffer);
	}
	update(e) {
		tt(this), e = M(e), $e(e);
		let { blockLen: t, buffer: n, buffer32: r } = this, i = e.length, a = e.byteOffset, o = e.buffer;
		for (let s = 0; s < i;) {
			this.pos === t && (lt(r), this.compress(r, 0, !1), lt(r), this.pos = 0);
			let c = Math.min(t - this.pos, i - s), l = a + s;
			if (c === t && !(l % 4) && s + c < i) {
				let e = new Uint32Array(o, l, Math.floor((i - s) / 4));
				lt(e);
				for (let n = 0; s + t < i; n += r.length, s += t) this.length += t, this.compress(e, n, !1);
				lt(e);
				continue;
			}
			n.set(e.subarray(s, s + c), this.pos), this.pos += c, this.length += c, s += c;
		}
		return this;
	}
	digestInto(e) {
		tt(this), nt(e, this);
		let { pos: t, buffer32: n } = this;
		this.finished = !0, it(this.buffer.subarray(t)), lt(n), this.compress(n, 0, !0), lt(n);
		let r = rt(e);
		this.get().forEach((e, t) => r[t] = j(e));
	}
	digest() {
		let { buffer: e, outputLen: t } = this;
		this.digestInto(e);
		let n = e.slice(0, t);
		return this.destroy(), n;
	}
	_cloneInto(e) {
		let { buffer: t, length: n, finished: r, destroyed: i, outputLen: a, pos: o } = this;
		return e ||= new this.constructor({ dkLen: a }), e.set(...this.get()), e.buffer.set(t), e.destroyed = i, e.finished = r, e.length = n, e.pos = o, e.outputLen = a, e;
	}
	clone() {
		return this._cloneInto();
	}
}, Vt = class extends Bt {
	constructor(e = {}) {
		let t = e.dkLen === void 0 ? 64 : e.dkLen;
		super(128, t), this.v0l = F[0] | 0, this.v0h = F[1] | 0, this.v1l = F[2] | 0, this.v1h = F[3] | 0, this.v2l = F[4] | 0, this.v2h = F[5] | 0, this.v3l = F[6] | 0, this.v3h = F[7] | 0, this.v4l = F[8] | 0, this.v4h = F[9] | 0, this.v5l = F[10] | 0, this.v5h = F[11] | 0, this.v6l = F[12] | 0, this.v6h = F[13] | 0, this.v7l = F[14] | 0, this.v7h = F[15] | 0, zt(t, e, 64, 16, 16);
		let { key: n, personalization: r, salt: i } = e, a = 0;
		if (n !== void 0 && (n = M(n), a = n.length), this.v0l ^= this.outputLen | a << 8 | 16842752, i !== void 0) {
			i = M(i);
			let e = rt(i);
			this.v4l ^= j(e[0]), this.v4h ^= j(e[1]), this.v5l ^= j(e[2]), this.v5h ^= j(e[3]);
		}
		if (r !== void 0) {
			r = M(r);
			let e = rt(r);
			this.v6l ^= j(e[0]), this.v6h ^= j(e[1]), this.v7l ^= j(e[2]), this.v7h ^= j(e[3]);
		}
		if (n !== void 0) {
			let e = new Uint8Array(this.blockLen);
			e.set(n), this.update(e);
		}
	}
	get() {
		let { v0l: e, v0h: t, v1l: n, v1h: r, v2l: i, v2h: a, v3l: o, v3h: s, v4l: c, v4h: l, v5l: u, v5h: d, v6l: f, v6h: p, v7l: m, v7h: h } = this;
		return [
			e,
			t,
			n,
			r,
			i,
			a,
			o,
			s,
			c,
			l,
			u,
			d,
			f,
			p,
			m,
			h
		];
	}
	set(e, t, n, r, i, a, o, s, c, l, u, d, f, p, m, h) {
		this.v0l = e | 0, this.v0h = t | 0, this.v1l = n | 0, this.v1h = r | 0, this.v2l = i | 0, this.v2h = a | 0, this.v3l = o | 0, this.v3h = s | 0, this.v4l = c | 0, this.v4h = l | 0, this.v5l = u | 0, this.v5h = d | 0, this.v6l = f | 0, this.v6h = p | 0, this.v7l = m | 0, this.v7h = h | 0;
	}
	compress(e, t, n) {
		this.get().forEach((e, t) => I[t] = e), I.set(F, 16);
		let { h: r, l: i } = Ct(BigInt(this.length));
		I[24] = F[8] ^ i, I[25] = F[9] ^ r, n && (I[28] = ~I[28], I[29] = ~I[29]);
		let a = 0, o = Rt;
		for (let n = 0; n < 12; n++) L(0, 4, 8, 12, e, t + 2 * o[a++]), R(0, 4, 8, 12, e, t + 2 * o[a++]), L(1, 5, 9, 13, e, t + 2 * o[a++]), R(1, 5, 9, 13, e, t + 2 * o[a++]), L(2, 6, 10, 14, e, t + 2 * o[a++]), R(2, 6, 10, 14, e, t + 2 * o[a++]), L(3, 7, 11, 15, e, t + 2 * o[a++]), R(3, 7, 11, 15, e, t + 2 * o[a++]), L(0, 5, 10, 15, e, t + 2 * o[a++]), R(0, 5, 10, 15, e, t + 2 * o[a++]), L(1, 6, 11, 12, e, t + 2 * o[a++]), R(1, 6, 11, 12, e, t + 2 * o[a++]), L(2, 7, 8, 13, e, t + 2 * o[a++]), R(2, 7, 8, 13, e, t + 2 * o[a++]), L(3, 4, 9, 14, e, t + 2 * o[a++]), R(3, 4, 9, 14, e, t + 2 * o[a++]);
		this.v0l ^= I[0] ^ I[16], this.v0h ^= I[1] ^ I[17], this.v1l ^= I[2] ^ I[18], this.v1h ^= I[3] ^ I[19], this.v2l ^= I[4] ^ I[20], this.v2h ^= I[5] ^ I[21], this.v3l ^= I[6] ^ I[22], this.v3h ^= I[7] ^ I[23], this.v4l ^= I[8] ^ I[24], this.v4h ^= I[9] ^ I[25], this.v5l ^= I[10] ^ I[26], this.v5h ^= I[11] ^ I[27], this.v6l ^= I[12] ^ I[28], this.v6h ^= I[13] ^ I[29], this.v7l ^= I[14] ^ I[30], this.v7h ^= I[15] ^ I[31], it(I);
	}
	destroy() {
		this.destroyed = !0, it(this.buffer32), this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
	}
}, Ht = /* @__PURE__ */ gt((e) => new Vt(e)), Ut = /* @__PURE__ */ o(((e, t) => {
	function n(e) {
		if (e.length >= 255) throw TypeError("Alphabet too long");
		for (var t = /* @__PURE__ */ new Uint8Array(256), n = 0; n < t.length; n++) t[n] = 255;
		for (var r = 0; r < e.length; r++) {
			var i = e.charAt(r), a = i.charCodeAt(0);
			if (t[a] !== 255) throw TypeError(i + " is ambiguous");
			t[a] = r;
		}
		var o = e.length, s = e.charAt(0), c = Math.log(o) / Math.log(256), l = Math.log(256) / Math.log(o);
		function u(t) {
			if (t instanceof Uint8Array || (ArrayBuffer.isView(t) ? t = new Uint8Array(t.buffer, t.byteOffset, t.byteLength) : Array.isArray(t) && (t = Uint8Array.from(t))), !(t instanceof Uint8Array)) throw TypeError("Expected Uint8Array");
			if (t.length === 0) return "";
			for (var n = 0, r = 0, i = 0, a = t.length; i !== a && t[i] === 0;) i++, n++;
			for (var c = (a - i) * l + 1 >>> 0, u = new Uint8Array(c); i !== a;) {
				for (var d = t[i], f = 0, p = c - 1; (d !== 0 || f < r) && p !== -1; p--, f++) d += 256 * u[p] >>> 0, u[p] = d % o >>> 0, d = d / o >>> 0;
				if (d !== 0) throw Error("Non-zero carry");
				r = f, i++;
			}
			for (var m = c - r; m !== c && u[m] === 0;) m++;
			for (var h = s.repeat(n); m < c; ++m) h += e.charAt(u[m]);
			return h;
		}
		function d(e) {
			if (typeof e != "string") throw TypeError("Expected String");
			if (e.length === 0) return /* @__PURE__ */ new Uint8Array();
			for (var n = 0, r = 0, i = 0; e[n] === s;) r++, n++;
			for (var a = (e.length - n) * c + 1 >>> 0, l = new Uint8Array(a); e[n];) {
				var u = e.charCodeAt(n);
				if (u > 255) return;
				var d = t[u];
				if (d === 255) return;
				for (var f = 0, p = a - 1; (d !== 0 || f < i) && p !== -1; p--, f++) d += o * l[p] >>> 0, l[p] = d % 256 >>> 0, d = d / 256 >>> 0;
				if (d !== 0) throw Error("Non-zero carry");
				i = f, n++;
			}
			for (var m = a - i; m !== a && l[m] === 0;) m++;
			for (var h = new Uint8Array(r + (a - m)), g = r; m !== a;) h[g++] = l[m++];
			return h;
		}
		function f(e) {
			var t = d(e);
			if (t) return t;
			throw Error("Non-base" + o + " character");
		}
		return {
			encode: u,
			decodeUnsafe: d,
			decode: f
		};
	}
	t.exports = n;
})), Wt = class extends Error {
	constructor(e, t) {
		let n = t === void 0 ? void 0 : t instanceof Error ? t.message : `${t}`;
		super(n ? `${e}, error: ${n}` : e), this.trace = t;
		let r = new.target.prototype;
		if (Object.setPrototypeOf) Object.setPrototypeOf(this, r);
		else {
			let e = this;
			e.__proto__ = r;
		}
	}
}, Gt = (0, (/* @__PURE__ */ c(Ut())).default)("123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz");
function Kt(e) {
	try {
		return Gt.decode(e);
	} catch (t) {
		throw new Wt(`Invalid base58 string ${e}`, t);
	}
}
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/utils/djb2.js
function qt(e) {
	let t = 5381;
	for (let n = 0; n < e.length; n++) t = (t << 5) + t + (e[`${n}`] & 255) | 0;
	return t;
}
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/utils/utils.js
var z = ft;
function B(e) {
	let t = [];
	for (let n = 0; n < e.length; n += 2) t.push(parseInt(e.slice(n, n + 2), 16));
	return new Uint8Array(t);
}
function Jt(e) {
	let t = e.reduce((e, t) => e + t.length, 0), n = new Uint8Array(t), r = 0;
	for (let t of e) n.set(t, r), r += t.length;
	return n;
}
function Yt(e) {
	let t = e >> 24 & 255, n = e >> 16 & 255, r = e >> 8 & 255, i = e & 255;
	return (t ^ n ^ r ^ i) & 255;
}
//#endregion
//#region node_modules/.pnpm/@noble+hashes@1.8.0/node_modules/@noble/hashes/esm/sha256.js
var Xt = Ft;
k.sha256Sync = (...e) => {
	let t = Xt.create();
	for (let n of e) t.update(n);
	return t.digest();
}, k.hmacSha256Sync = (e, ...t) => {
	let n = Lt.create(Xt, e);
	for (let e of t) n.update(e);
	return n.digest();
};
function Zt(e) {
	if (e !== "default" && e !== "bip340-schnorr" && e !== "gl-secp256k1") throw Error(`Invalid key type ${e}, only supports secp256k1 and schnorr for now`);
}
function Qt(e, t, n, r) {
	let i = r ?? "default";
	Zt(i);
	try {
		return i === "default" || i === "gl-secp256k1" ? Re(pe.fromCompact(n), B(e), B(t)) : Ye.verifySync(B(n), B(e), B(t));
	} catch {
		return !1;
	}
}
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/codec/reader.js
var $t = class {
	constructor(e) {
		this.index = 0, this.bytes = e;
	}
	getIndex() {
		return this.index;
	}
	getBytes(e, t) {
		if (e > t || e < 0) throw Error(`Invalid range [${e}, ${t})`);
		if (t > this.bytes.length) throw Error(`Index out of range, data length: ${this.bytes.length}`);
		return this.bytes.slice(e, t);
	}
	consumeByte() {
		if (this.index >= this.bytes.length) throw Error(`Index out of range: unable to consume byte at index ${this.index}, data length: ${this.bytes.length}`);
		let e = this.bytes[`${this.index}`];
		return this.index += 1, e;
	}
	consumeBytes(e) {
		let t = this.index, n = this.index + e;
		if (t > n || n > this.bytes.length) throw Error(`Index out of range: unable to consume bytes from index ${t} to ${n}, data length: ${this.bytes.length}`);
		let r = this.bytes.slice(t, n);
		return this.index = n, r;
	}
	consumeAll() {
		return this.consumeBytes(this.bytes.length - this.index);
	}
}, V = class e {
	decode(e) {
		let t = new $t(e);
		return this._decode(t);
	}
	bimap(t, n) {
		return new class extends e {
			constructor(e) {
				super(), this.codecT = e;
			}
			encode(e) {
				return this.codecT.encode(n(e));
			}
			_decode(e) {
				return t(this.codecT._decode(e));
			}
		}(this);
	}
};
function H(e, t) {
	if (!e) throw Error(t);
}
var en = class extends V {
	constructor(e) {
		super(), this.size = e;
	}
	encode(e) {
		return H(e.length === this.size, `Invalid length, expected ${this.size}, got ${e.length}`), e;
	}
	_decode(e) {
		return e.consumeBytes(this.size);
	}
}, U = class extends V {
	constructor(e) {
		super(), this.codecs = e, this.keys = Object.keys(e);
	}
	encode(e) {
		let t = [];
		for (let n of this.keys) t.push(this.codecs[n].encode(e[n]));
		return Jt(t);
	}
	_decode(e) {
		let t = {};
		for (let n of this.keys) t[n] = this.codecs[n]._decode(e);
		return t;
	}
}, tn = class extends V {
	constructor(e, t) {
		super(), this.name = e, this.codecs = t, this.kinds = Object.keys(t);
	}
	encode(e) {
		let t = this.kinds.findIndex((t) => t === e.kind);
		if (t === -1) throw Error(`Invalid ${this.name} kind ${e.kind}, expected one of ${this.kinds}`);
		let n = this.codecs[e.kind];
		return new Uint8Array([t, ...n.encode(e.value)]);
	}
	_decode(e) {
		let t = e.consumeByte();
		if (t >= 0 && t < this.kinds.length) {
			let n = this.kinds[`${t}`];
			return {
				kind: n,
				value: this.codecs[n]._decode(e)
			};
		}
		throw Error(`Invalid encoded ${this.name} kind: ${t}`);
	}
}, W = new en(32), G = new class extends V {
	encode(e) {
		return H(e >= 0 && e < 256, `Invalid byte: ${e}`), new Uint8Array([e]);
	}
	_decode(e) {
		return e.consumeByte();
	}
}(), nn = new class extends V {
	encode(e) {
		return new Uint8Array([+!!e]);
	}
	_decode(e) {
		let t = e.consumeByte();
		if (t === 1) return !0;
		if (t === 0) return !1;
		throw Error(`Invalid encoded bool value ${t}, expected 0 or 1`);
	}
}(), rn = class {
	static encode(e) {
		if (e === 0n) return new Uint8Array([0]);
		let t = e < 0n, n = t ? -e : e, r = [];
		for (; n > 0n;) r.push(Number(n & 255n)), n >>= 8n;
		if (!t && r[r.length - 1] & 128 && r.push(0), t) {
			let e = !0;
			for (let t = 0; t < r.length; t++) r[t] = ~r[t] & 255, e && (r[t] === 255 ? r[t] = 0 : (r[t] += 1, e = !1));
			(e || r.length === 0 || !(r[r.length - 1] & 128)) && r.push(255);
		}
		return new Uint8Array(r.reverse());
	}
	static decodeUnsigned(e) {
		if (e.length === 1 && e[0] === 0) return 0n;
		let t = 0n;
		for (let n of e) t = t << 8n | BigInt(n);
		return t;
	}
	static decodeSigned(e) {
		if (e.length === 1 && e[0] === 0) return 0n;
		let t = !!(e[0] & 128), n = 0n;
		for (let t of e) n = n << 8n | BigInt(t);
		if (t) {
			let t = (1n << 8n * BigInt(e.length)) - 1n;
			n = -(~n & t) - 1n;
		}
		return n;
	}
}, an = 192, on = 63, sn = 4294967232, cn = {
	type: "SingleByte",
	prefix: 0,
	negPrefix: 192
}, ln = {
	type: "TwoByte",
	prefix: 64,
	negPrefix: 128
}, un = {
	type: "FourByte",
	prefix: 128,
	negPrefix: 64
}, dn = {
	type: "MultiByte",
	prefix: 192
};
function fn(e) {
	let t = e.consumeByte();
	switch (t & an) {
		case cn.prefix: return {
			mode: cn,
			body: new Uint8Array([t])
		};
		case ln.prefix: return {
			mode: ln,
			body: new Uint8Array([t, ...e.consumeBytes(1)])
		};
		case un.prefix: return {
			mode: un,
			body: new Uint8Array([t, ...e.consumeBytes(3)])
		};
		default: {
			let n = (t & on) + 4;
			return {
				mode: dn,
				body: new Uint8Array([t, ...e.consumeBytes(n)])
			};
		}
	}
}
var K = class e {
	static encodeU32(t) {
		return H(t >= 0 && t < e.u32UpperBound, `Invalid u32 value: ${t}`), t < e.oneByteBound ? new Uint8Array([cn.prefix + t & 255]) : t < e.twoByteBound ? new Uint8Array([ln.prefix + (t >> 8) & 255, t & 255]) : t < e.fourByteBound ? new Uint8Array([
			un.prefix + (t >> 24) & 255,
			t >> 16 & 255,
			t >> 8 & 255,
			t & 255
		]) : new Uint8Array([
			dn.prefix,
			t >> 24 & 255,
			t >> 16 & 255,
			t >> 8 & 255,
			t & 255
		]);
	}
	static encodeU256(t) {
		if (H(t >= 0n && t < e.u256UpperBound, `Invalid u256 value: ${t}`), t < e.fourByteBound) return e.encodeU32(Number(t));
		{
			let e = rn.encode(t);
			e[0] === 0 && (e = e.slice(1));
			let n = e.length - 4 + dn.prefix & 255;
			return new Uint8Array([n, ...e]);
		}
	}
	static decodeInt(e, t) {
		switch (e.type) {
			case "SingleByte": return H(t.length === 1, "Length should be 2"), t[0];
			case "TwoByte": return H(t.length === 2, "Length should be 2"), (t[0] & on) << 8 | t[1] & 255;
			case "FourByte": return H(t.length === 4, "Length should be 4"), ((t[0] & on) << 24 | (t[1] & 255) << 16 | (t[2] & 255) << 8 | t[3] & 255) >>> 0;
		}
	}
	static decodeU32(t, n) {
		switch (t.type) {
			case "SingleByte":
			case "TwoByte":
			case "FourByte": return e.decodeInt(t, n);
			case "MultiByte":
				if (H(n.length >= 5, "Length should be greater than 5"), n.length === 5) return (n[1] << 24 | (n[2] & 255) << 16 | (n[3] & 255) << 8 | n[4] & 255) >>> 0;
				throw Error(`Expect 4 bytes int, but get ${n.length - 1} bytes int`);
		}
	}
	static decodeU256(t, n) {
		switch (t.type) {
			case "SingleByte":
			case "TwoByte":
			case "FourByte": return BigInt(e.decodeInt(t, n));
			case "MultiByte": return rn.decodeUnsigned(n.slice(1, n.length));
		}
	}
};
K.oneByteBound = BigInt(64), K.twoByteBound = K.oneByteBound << BigInt(8), K.fourByteBound = K.oneByteBound << BigInt(24), K.u256UpperBound = BigInt(1) << BigInt(256), K.u32UpperBound = 2 ** 32;
var pn = new class extends V {
	encode(e) {
		return K.encodeU256(e);
	}
	_decode(e) {
		let { mode: t, body: n } = fn(e);
		return K.decodeU256(t, n);
	}
}();
new class extends V {
	encode(e) {
		return K.encodeU32(e);
	}
	_decode(e) {
		let { mode: t, body: n } = fn(e);
		return K.decodeU32(t, n);
	}
}();
var q = class e {
	static encodeI32(t) {
		return H(t >= e.i32LowerBound && t < e.i32UpperBound, `Invalid i32 value: ${t}`), t >= 0 ? e.encodePositiveI32(t) : e.encodeNegativeI32(t);
	}
	static encodePositiveI32(e) {
		return e < this.oneByteBound ? new Uint8Array([cn.prefix + e & 255]) : e < this.twoByteBound ? new Uint8Array([ln.prefix + (e >> 8) & 255, e & 255]) : e < this.fourByteBound ? new Uint8Array([
			un.prefix + (e >> 24) & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		]) : new Uint8Array([
			dn.prefix,
			e >> 24 & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		]);
	}
	static encodeNegativeI32(e) {
		return e >= -this.oneByteBound ? new Uint8Array([(e ^ cn.negPrefix) & 255]) : e >= -this.twoByteBound ? new Uint8Array([(e >> 8 ^ ln.negPrefix) & 255, e & 255]) : e >= -this.fourByteBound ? new Uint8Array([
			(e >> 24 ^ un.negPrefix) & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		]) : new Uint8Array([
			dn.prefix,
			e >> 24 & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		]);
	}
	static encodeI256(t) {
		if (H(t >= e.i256LowerBound && t < e.i256UpperBound, `Invalid i256 value: ${t}`), t >= -536870912 && t < 536870912) return this.encodeI32(Number(t));
		{
			let e = rn.encode(t), n = e.length - 4 + dn.prefix & 255;
			return new Uint8Array([n, ...e]);
		}
	}
	static decodeInt(t, n) {
		return (n[0] & e.signFlag) === 0 ? e.decodePositiveInt(t, n) : e.decodeNegativeInt(t, n);
	}
	static decodePositiveInt(e, t) {
		switch (e.type) {
			case "SingleByte": return t[0];
			case "TwoByte": return H(t.length === 2, "Length should be 2"), (t[0] & on) << 8 | t[1] & 255;
			case "FourByte": return H(t.length === 4, "Length should be 4"), (t[0] & on) << 24 | (t[1] & 255) << 16 | (t[2] & 255) << 8 | t[3] & 255;
		}
	}
	static decodeNegativeInt(e, t) {
		switch (e.type) {
			case "SingleByte": return t[0] | sn;
			case "TwoByte": return H(t.length === 2, "Length should be 2"), (t[0] | sn) << 8 | t[1] & 255;
			case "FourByte": return H(t.length === 4, "Length should be 4"), (t[0] | sn) << 24 | (t[1] & 255) << 16 | (t[2] & 255) << 8 | t[3] & 255;
		}
	}
	static decodeI32(t, n) {
		switch (t.type) {
			case "SingleByte":
			case "TwoByte":
			case "FourByte": return e.decodeInt(t, n);
			case "MultiByte":
				if (n.length === 5) return n[1] << 24 | (n[2] & 255) << 16 | (n[3] & 255) << 8 | n[4] & 255;
				throw Error(`Expect 4 bytes int, but get ${n.length - 1} bytes int`);
		}
	}
	static decodeI256(t, n) {
		switch (t.type) {
			case "SingleByte":
			case "TwoByte":
			case "FourByte": return BigInt(e.decodeInt(t, n));
			case "MultiByte":
				let r = n.slice(1, n.length);
				return H(r.length <= 32, "Expect <= 32 bytes for I256"), rn.decodeSigned(r);
		}
	}
};
q.signFlag = 32, q.oneByteBound = BigInt(32), q.twoByteBound = q.oneByteBound << BigInt(8), q.fourByteBound = q.oneByteBound << BigInt(24), q.i256UpperBound = BigInt(1) << BigInt(255), q.i256LowerBound = -q.i256UpperBound, q.i32UpperBound = 2 ** 31, q.i32LowerBound = -q.i32UpperBound;
var mn = new class extends V {
	encode(e) {
		return q.encodeI256(e);
	}
	_decode(e) {
		let { mode: t, body: n } = fn(e);
		return q.decodeI256(t, n);
	}
}(), J = new class extends V {
	encode(e) {
		return q.encodeI32(e);
	}
	_decode(e) {
		let { mode: t, body: n } = fn(e);
		return q.decodeI32(t, n);
	}
}(), Y = class extends V {
	constructor(e) {
		super(), this.childCodec = e;
	}
	encode(e) {
		let t = [J.encode(e.length)];
		for (let n of e) t.push(this.childCodec.encode(n));
		return Jt(t);
	}
	_decode(e) {
		let t = J._decode(e), n = [];
		for (let r = 0; r < t; r += 1) n.push(this.childCodec._decode(e));
		return n;
	}
}, X = new class extends V {
	encode(e) {
		return new Uint8Array([
			e >> 24 & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		]);
	}
	_decode(e) {
		let t = e.consumeBytes(4);
		return (t[0] & 255) << 24 | (t[1] & 255) << 16 | (t[2] & 255) << 8 | t[3] & 255;
	}
}(), hn = class extends V {
	constructor(e) {
		super(), this.rawCodec = e;
	}
	encode(e) {
		let t = this.rawCodec.encode(e);
		return Jt([t, X.encode(qt(t))]);
	}
	_decode(e) {
		let t = e.getIndex(), n = this.rawCodec._decode(e), r = e.getIndex(), i = X._decode(e), a = qt(e.getBytes(t, r));
		if (a != i) throw Error(`Invalid checksum: expected ${a}, but got ${i}`);
		return n;
	}
}, gn = new en(33), _n = new tn("public key like", {
	SecP256K1: gn,
	SecP256R1: gn,
	ED25519: W,
	WebAuthn: gn
}), vn = new hn(_n), Z = new tn("lockup script", {
	P2PKH: W,
	P2MPKH: new U({
		publicKeyHashes: new Y(W),
		m: J
	}),
	P2SH: W,
	P2C: W,
	P2PK: new U({
		publicKeyLike: vn,
		group: G
	}),
	P2HMPK: new U({
		hash: new hn(W),
		group: G
	})
}), yn = class e extends V {
	encode(t) {
		H(t >= 0n && t < e.max, `Invalid timestamp: ${t}`);
		let n = /* @__PURE__ */ new Uint8Array(8);
		for (let e = 0; e < 8; e += 1) n[`${e}`] = Number(t >> BigInt((7 - e) * 8) & BigInt(255));
		return n;
	}
	_decode(e) {
		let t = e.consumeBytes(8);
		return BigInt(`0x${z(t)}`);
	}
};
yn.max = 1n << 64n;
var bn = new yn(), xn = new class extends V {
	encode(e) {
		return Jt([J.encode(e.length), e]);
	}
	_decode(e) {
		let t = J._decode(e);
		return e.consumeBytes(t);
	}
}(), Sn = new Y(xn);
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/codec/hash.js
function Cn(e) {
	return Ht(e, { dkLen: 32 });
}
function wn(e) {
	let t = 5381;
	return e.forEach((e) => {
		t = (t << 5) + t + (e & 255);
	}), t;
}
function Tn(e) {
	return wn(e) | 1;
}
var En = new Y(new U({
	tokenId: W,
	amount: pn
}));
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/codec/asset-output-codec.js
function Dn(e, t) {
	let n = Tn(e);
	return ((n >> 24 & 255 ^ Yt(n) ^ t & 255) & 255) << 24 | n & 16777215 | 1;
}
function On(e) {
	return Dn(e.publicKeyLike.value, e.group);
}
function kn(e) {
	return Dn(e.hash, e.group);
}
var An = class e extends U {
	static toFixedAssetOutputs(t, n) {
		return n.map((n, r) => e.toFixedAssetOutput(t, n, r));
	}
	static toFixedAssetOutput(e, t, n) {
		let r = t.amount.toString(), i = Number(t.lockTime), a = t.tokens.map((e) => ({
			id: z(e.tokenId),
			amount: e.amount.toString()
		})), o = z(t.additionalData), s = t.lockupScript.kind, c = z(Cn(Jt([e, X.encode(n)]))), l = t.lockupScript.value, u = Qo(t.lockupScript), d;
		if (s === "P2PKH") d = Tn(l);
		else if (s === "P2MPKH") d = Tn(l.publicKeyHashes[0]);
		else if (s === "P2SH") d = Tn(l);
		else if (s === "P2PK") d = On(l);
		else if (s === "P2HMPK") d = kn(l);
		else if (s === "P2C") throw Error("P2C script type not allowed for asset output");
		else throw Error(`Unexpected output script type: ${s}`);
		return {
			hint: d,
			key: c,
			attoAlphAmount: r,
			lockTime: i,
			tokens: a,
			address: u,
			message: o
		};
	}
	static fromFixedAssetOutputs(t) {
		return t.map((t) => e.fromFixedAssetOutput(t));
	}
	static fromFixedAssetOutput(e) {
		let t = BigInt(e.attoAlphAmount), n = BigInt(e.lockTime);
		return {
			amount: t,
			lockupScript: Z.decode(Fo(e.address)),
			lockTime: n,
			tokens: e.tokens.map((e) => ({
				tokenId: B(e.id),
				amount: BigInt(e.amount)
			})),
			additionalData: B(e.message)
		};
	}
}, jn = new Y(new An({
	amount: pn,
	lockupScript: Z,
	lockTime: bn,
	tokens: En,
	additionalData: xn
})), Mn = (e) => ({
	name: "CallLocal",
	code: 0,
	index: e
}), Nn = (e) => ({
	name: "CallExternal",
	code: 1,
	index: e
}), Pn = {
	name: "Return",
	code: 2
}, Fn = {
	name: "ConstTrue",
	code: 3
}, In = {
	name: "ConstFalse",
	code: 4
}, Ln = {
	name: "I256Const0",
	code: 5
}, Rn = {
	name: "I256Const1",
	code: 6
}, zn = {
	name: "I256Const2",
	code: 7
}, Bn = {
	name: "I256Const3",
	code: 8
}, Vn = {
	name: "I256Const4",
	code: 9
}, Hn = {
	name: "I256Const5",
	code: 10
}, Un = {
	name: "I256ConstN1",
	code: 11
}, Wn = {
	name: "U256Const0",
	code: 12
}, Gn = {
	name: "U256Const1",
	code: 13
}, Kn = {
	name: "U256Const2",
	code: 14
}, qn = {
	name: "U256Const3",
	code: 15
}, Jn = {
	name: "U256Const4",
	code: 16
}, Yn = {
	name: "U256Const5",
	code: 17
}, Xn = (e) => ({
	name: "I256Const",
	code: 18,
	value: e
}), Zn = (e) => ({
	name: "U256Const",
	code: 19,
	value: e
}), Qn = (e) => ({
	name: "BytesConst",
	code: 20,
	value: e
}), $n = (e) => ({
	name: "AddressConst",
	code: 21,
	value: e
}), er = (e) => ({
	name: "LoadLocal",
	code: 22,
	index: e
}), tr = (e) => ({
	name: "StoreLocal",
	code: 23,
	index: e
}), nr = {
	name: "Pop",
	code: 24
}, rr = {
	name: "BoolNot",
	code: 25
}, ir = {
	name: "BoolAnd",
	code: 26
}, ar = {
	name: "BoolOr",
	code: 27
}, or = {
	name: "BoolEq",
	code: 28
}, sr = {
	name: "BoolNeq",
	code: 29
}, cr = {
	name: "BoolToByteVec",
	code: 30
}, lr = {
	name: "I256Add",
	code: 31
}, ur = {
	name: "I256Sub",
	code: 32
}, dr = {
	name: "I256Mul",
	code: 33
}, fr = {
	name: "I256Div",
	code: 34
}, pr = {
	name: "I256Mod",
	code: 35
}, mr = {
	name: "I256Eq",
	code: 36
}, hr = {
	name: "I256Neq",
	code: 37
}, gr = {
	name: "I256Lt",
	code: 38
}, _r = {
	name: "I256Le",
	code: 39
}, vr = {
	name: "I256Gt",
	code: 40
}, yr = {
	name: "I256Ge",
	code: 41
}, br = {
	name: "U256Add",
	code: 42
}, xr = {
	name: "U256Sub",
	code: 43
}, Sr = {
	name: "U256Mul",
	code: 44
}, Cr = {
	name: "U256Div",
	code: 45
}, wr = {
	name: "U256Mod",
	code: 46
}, Tr = {
	name: "U256Eq",
	code: 47
}, Er = {
	name: "U256Neq",
	code: 48
}, Dr = {
	name: "U256Lt",
	code: 49
}, Or = {
	name: "U256Le",
	code: 50
}, kr = {
	name: "U256Gt",
	code: 51
}, Ar = {
	name: "U256Ge",
	code: 52
}, jr = {
	name: "U256ModAdd",
	code: 53
}, Mr = {
	name: "U256ModSub",
	code: 54
}, Nr = {
	name: "U256ModMul",
	code: 55
}, Pr = {
	name: "NumericBitAnd",
	code: 56
}, Fr = {
	name: "NumericBitOr",
	code: 57
}, Ir = {
	name: "NumericXor",
	code: 58
}, Lr = {
	name: "NumericSHL",
	code: 59
}, Rr = {
	name: "NumericSHR",
	code: 60
}, zr = {
	name: "I256ToU256",
	code: 61
}, Br = {
	name: "I256ToByteVec",
	code: 62
}, Vr = {
	name: "U256ToI256",
	code: 63
}, Hr = {
	name: "U256ToByteVec",
	code: 64
}, Ur = {
	name: "ByteVecEq",
	code: 65
}, Wr = {
	name: "ByteVecNeq",
	code: 66
}, Gr = {
	name: "ByteVecSize",
	code: 67
}, Kr = {
	name: "ByteVecConcat",
	code: 68
}, qr = {
	name: "AddressEq",
	code: 69
}, Jr = {
	name: "AddressNeq",
	code: 70
}, Yr = {
	name: "AddressToByteVec",
	code: 71
}, Xr = {
	name: "IsAssetAddress",
	code: 72
}, Zr = {
	name: "IsContractAddress",
	code: 73
}, Qr = (e) => ({
	name: "Jump",
	code: 74,
	offset: e
}), $r = (e) => ({
	name: "IfTrue",
	code: 75,
	offset: e
}), ei = (e) => ({
	name: "IfFalse",
	code: 76,
	offset: e
}), ti = {
	name: "Assert",
	code: 77
}, ni = {
	name: "Blake2b",
	code: 78
}, ri = {
	name: "Keccak256",
	code: 79
}, ii = {
	name: "Sha256",
	code: 80
}, ai = {
	name: "Sha3",
	code: 81
}, oi = {
	name: "VerifyTxSignature",
	code: 82
}, si = {
	name: "VerifySecP256K1",
	code: 83
}, ci = {
	name: "VerifyED25519",
	code: 84
}, li = {
	name: "NetworkId",
	code: 85
}, ui = {
	name: "BlockTimeStamp",
	code: 86
}, di = {
	name: "BlockTarget",
	code: 87
}, fi = {
	name: "TxId",
	code: 88
}, pi = {
	name: "TxInputAddressAt",
	code: 89
}, mi = {
	name: "TxInputsSize",
	code: 90
}, hi = {
	name: "VerifyAbsoluteLocktime",
	code: 91
}, gi = {
	name: "VerifyRelativeLocktime",
	code: 92
}, _i = {
	name: "Log1",
	code: 93
}, vi = {
	name: "Log2",
	code: 94
}, yi = {
	name: "Log3",
	code: 95
}, bi = {
	name: "Log4",
	code: 96
}, xi = {
	name: "Log5",
	code: 97
}, Si = {
	name: "ByteVecSlice",
	code: 98
}, Ci = {
	name: "ByteVecToAddress",
	code: 99
}, wi = {
	name: "Encode",
	code: 100
}, Ti = {
	name: "Zeros",
	code: 101
}, Ei = {
	name: "U256To1Byte",
	code: 102
}, Di = {
	name: "U256To2Byte",
	code: 103
}, Oi = {
	name: "U256To4Byte",
	code: 104
}, ki = {
	name: "U256To8Byte",
	code: 105
}, Ai = {
	name: "U256To16Byte",
	code: 106
}, ji = {
	name: "U256To32Byte",
	code: 107
}, Mi = {
	name: "U256From1Byte",
	code: 108
}, Ni = {
	name: "U256From2Byte",
	code: 109
}, Pi = {
	name: "U256From4Byte",
	code: 110
}, Fi = {
	name: "U256From8Byte",
	code: 111
}, Ii = {
	name: "U256From16Byte",
	code: 112
}, Li = {
	name: "U256From32Byte",
	code: 113
}, Ri = {
	name: "EthEcRecover",
	code: 114
}, zi = {
	name: "Log6",
	code: 115
}, Bi = {
	name: "Log7",
	code: 116
}, Vi = {
	name: "Log8",
	code: 117
}, Hi = {
	name: "Log9",
	code: 118
}, Ui = {
	name: "ContractIdToAddress",
	code: 119
}, Wi = {
	name: "LoadLocalByIndex",
	code: 120
}, Gi = {
	name: "StoreLocalByIndex",
	code: 121
}, Ki = {
	name: "Dup",
	code: 122
}, qi = {
	name: "AssertWithErrorCode",
	code: 123
}, Ji = {
	name: "Swap",
	code: 124
}, Yi = {
	name: "BlockHash",
	code: 125
}, Xi = (e) => ({
	name: "DEBUG",
	code: 126,
	stringParts: e
}), Zi = {
	name: "TxGasPrice",
	code: 127
}, Qi = {
	name: "TxGasAmount",
	code: 128
}, $i = {
	name: "TxGasFee",
	code: 129
}, ea = {
	name: "I256Exp",
	code: 130
}, ta = {
	name: "U256Exp",
	code: 131
}, na = {
	name: "U256ModExp",
	code: 132
}, ra = {
	name: "VerifyBIP340Schnorr",
	code: 133
}, ia = {
	name: "GetSegregatedSignature",
	code: 134
}, aa = {
	name: "MulModN",
	code: 135
}, oa = {
	name: "AddModN",
	code: 136
}, sa = {
	name: "U256ToString",
	code: 137
}, ca = {
	name: "I256ToString",
	code: 138
}, la = {
	name: "BoolToString",
	code: 139
}, ua = {
	name: "GroupOfAddress",
	code: 140
}, da = {
	name: "VerifySignature",
	code: 141
}, fa = {
	name: "GetSegregatedWebAuthnSignature",
	code: 142
}, pa = (e) => ({
	name: "DevInstr",
	code: 143,
	instr: e
}), ma = {
	name: "I256RoundInfinityDiv",
	code: 144
}, ha = {
	name: "U256RoundInfinityDiv",
	code: 145
}, ga = (e) => ({
	name: "LoadMutField",
	code: 160,
	index: e
}), _a = (e) => ({
	name: "StoreMutField",
	code: 161,
	index: e
}), va = {
	name: "ApproveAlph",
	code: 162
}, ya = {
	name: "ApproveToken",
	code: 163
}, ba = {
	name: "AlphRemaining",
	code: 164
}, xa = {
	name: "TokenRemaining",
	code: 165
}, Sa = {
	name: "IsPaying",
	code: 166
}, Ca = {
	name: "TransferAlph",
	code: 167
}, wa = {
	name: "TransferAlphFromSelf",
	code: 168
}, Ta = {
	name: "TransferAlphToSelf",
	code: 169
}, Ea = {
	name: "TransferToken",
	code: 170
}, Da = {
	name: "TransferTokenFromSelf",
	code: 171
}, Oa = {
	name: "TransferTokenToSelf",
	code: 172
}, ka = {
	name: "CreateContract",
	code: 173
}, Aa = {
	name: "CreateContractWithToken",
	code: 174
}, ja = {
	name: "CopyCreateContract",
	code: 175
}, Ma = {
	name: "DestroySelf",
	code: 176
}, Na = {
	name: "SelfContractId",
	code: 177
}, Pa = {
	name: "SelfAddress",
	code: 178
}, Fa = {
	name: "CallerContractId",
	code: 179
}, Ia = {
	name: "CallerAddress",
	code: 180
}, La = {
	name: "IsCalledFromTxScript",
	code: 181
}, Ra = {
	name: "CallerInitialStateHash",
	code: 182
}, za = {
	name: "CallerCodeHash",
	code: 183
}, Ba = {
	name: "ContractInitialStateHash",
	code: 184
}, Va = {
	name: "ContractCodeHash",
	code: 185
}, Ha = {
	name: "MigrateSimple",
	code: 186
}, Ua = {
	name: "MigrateWithFields",
	code: 187
}, Wa = {
	name: "CopyCreateContractWithToken",
	code: 188
}, Ga = {
	name: "BurnToken",
	code: 189
}, Ka = {
	name: "LockApprovedAssets",
	code: 190
}, qa = {
	name: "CreateSubContract",
	code: 191
}, Ja = {
	name: "CreateSubContractWithToken",
	code: 192
}, Ya = {
	name: "CopyCreateSubContract",
	code: 193
}, Xa = {
	name: "CopyCreateSubContractWithToken",
	code: 194
}, Za = {
	name: "LoadMutFieldByIndex",
	code: 195
}, Qa = {
	name: "StoreMutFieldByIndex",
	code: 196
}, $a = {
	name: "ContractExists",
	code: 197
}, eo = {
	name: "CreateContractAndTransferToken",
	code: 198
}, to = {
	name: "CopyCreateContractAndTransferToken",
	code: 199
}, no = {
	name: "CreateSubContractAndTransferToken",
	code: 200
}, ro = {
	name: "CopyCreateSubContractAndTransferToken",
	code: 201
}, io = {
	name: "NullContractAddress",
	code: 202
}, ao = {
	name: "SubContractId",
	code: 203
}, oo = {
	name: "SubContractIdOf",
	code: 204
}, so = {
	name: "ALPHTokenId",
	code: 205
}, co = (e) => ({
	name: "LoadImmField",
	code: 206,
	index: e
}), lo = {
	name: "LoadImmFieldByIndex",
	code: 207
}, uo = {
	name: "PayGasFee",
	code: 208
}, fo = {
	name: "MinimalContractDeposit",
	code: 209
}, po = (e, t) => ({
	name: "CreateMapEntry",
	code: 210,
	immFieldsNum: e,
	mutFieldsNum: t
}), mo = (e) => ({
	name: "MethodSelector",
	code: 211,
	selector: e
}), ho = (e) => ({
	name: "CallExternalBySelector",
	code: 212,
	selector: e
}), go = {
	name: "ExternalCallerContractId",
	code: 213
}, _o = {
	name: "ExternalCallerAddress",
	code: 214
}, vo = new Y(new class extends V {
	encode(e) {
		switch (e.name) {
			case "CallLocal": return new Uint8Array([0, ...G.encode(e.index)]);
			case "CallExternal": return new Uint8Array([1, ...G.encode(e.index)]);
			case "Return": return new Uint8Array([2]);
			case "ConstTrue": return new Uint8Array([3]);
			case "ConstFalse": return new Uint8Array([4]);
			case "I256Const0": return new Uint8Array([5]);
			case "I256Const1": return new Uint8Array([6]);
			case "I256Const2": return new Uint8Array([7]);
			case "I256Const3": return new Uint8Array([8]);
			case "I256Const4": return new Uint8Array([9]);
			case "I256Const5": return new Uint8Array([10]);
			case "I256ConstN1": return new Uint8Array([11]);
			case "U256Const0": return new Uint8Array([12]);
			case "U256Const1": return new Uint8Array([13]);
			case "U256Const2": return new Uint8Array([14]);
			case "U256Const3": return new Uint8Array([15]);
			case "U256Const4": return new Uint8Array([16]);
			case "U256Const5": return new Uint8Array([17]);
			case "I256Const": return new Uint8Array([18, ...mn.encode(e.value)]);
			case "U256Const": return new Uint8Array([19, ...pn.encode(e.value)]);
			case "BytesConst": return new Uint8Array([20, ...xn.encode(e.value)]);
			case "AddressConst": return new Uint8Array([21, ...Z.encode(e.value)]);
			case "LoadLocal": return new Uint8Array([22, ...G.encode(e.index)]);
			case "StoreLocal": return new Uint8Array([23, ...G.encode(e.index)]);
			case "Pop": return new Uint8Array([24]);
			case "BoolNot": return new Uint8Array([25]);
			case "BoolAnd": return new Uint8Array([26]);
			case "BoolOr": return new Uint8Array([27]);
			case "BoolEq": return new Uint8Array([28]);
			case "BoolNeq": return new Uint8Array([29]);
			case "BoolToByteVec": return new Uint8Array([30]);
			case "I256Add": return new Uint8Array([31]);
			case "I256Sub": return new Uint8Array([32]);
			case "I256Mul": return new Uint8Array([33]);
			case "I256Div": return new Uint8Array([34]);
			case "I256Mod": return new Uint8Array([35]);
			case "I256Eq": return new Uint8Array([36]);
			case "I256Neq": return new Uint8Array([37]);
			case "I256Lt": return new Uint8Array([38]);
			case "I256Le": return new Uint8Array([39]);
			case "I256Gt": return new Uint8Array([40]);
			case "I256Ge": return new Uint8Array([41]);
			case "U256Add": return new Uint8Array([42]);
			case "U256Sub": return new Uint8Array([43]);
			case "U256Mul": return new Uint8Array([44]);
			case "U256Div": return new Uint8Array([45]);
			case "U256Mod": return new Uint8Array([46]);
			case "U256Eq": return new Uint8Array([47]);
			case "U256Neq": return new Uint8Array([48]);
			case "U256Lt": return new Uint8Array([49]);
			case "U256Le": return new Uint8Array([50]);
			case "U256Gt": return new Uint8Array([51]);
			case "U256Ge": return new Uint8Array([52]);
			case "U256ModAdd": return new Uint8Array([53]);
			case "U256ModSub": return new Uint8Array([54]);
			case "U256ModMul": return new Uint8Array([55]);
			case "NumericBitAnd": return new Uint8Array([56]);
			case "NumericBitOr": return new Uint8Array([57]);
			case "NumericXor": return new Uint8Array([58]);
			case "NumericSHL": return new Uint8Array([59]);
			case "NumericSHR": return new Uint8Array([60]);
			case "I256ToU256": return new Uint8Array([61]);
			case "I256ToByteVec": return new Uint8Array([62]);
			case "U256ToI256": return new Uint8Array([63]);
			case "U256ToByteVec": return new Uint8Array([64]);
			case "ByteVecEq": return new Uint8Array([65]);
			case "ByteVecNeq": return new Uint8Array([66]);
			case "ByteVecSize": return new Uint8Array([67]);
			case "ByteVecConcat": return new Uint8Array([68]);
			case "AddressEq": return new Uint8Array([69]);
			case "AddressNeq": return new Uint8Array([70]);
			case "AddressToByteVec": return new Uint8Array([71]);
			case "IsAssetAddress": return new Uint8Array([72]);
			case "IsContractAddress": return new Uint8Array([73]);
			case "Jump": return new Uint8Array([74, ...J.encode(e.offset)]);
			case "IfTrue": return new Uint8Array([75, ...J.encode(e.offset)]);
			case "IfFalse": return new Uint8Array([76, ...J.encode(e.offset)]);
			case "Assert": return new Uint8Array([77]);
			case "Blake2b": return new Uint8Array([78]);
			case "Keccak256": return new Uint8Array([79]);
			case "Sha256": return new Uint8Array([80]);
			case "Sha3": return new Uint8Array([81]);
			case "VerifyTxSignature": return new Uint8Array([82]);
			case "VerifySecP256K1": return new Uint8Array([83]);
			case "VerifyED25519": return new Uint8Array([84]);
			case "NetworkId": return new Uint8Array([85]);
			case "BlockTimeStamp": return new Uint8Array([86]);
			case "BlockTarget": return new Uint8Array([87]);
			case "TxId": return new Uint8Array([88]);
			case "TxInputAddressAt": return new Uint8Array([89]);
			case "TxInputsSize": return new Uint8Array([90]);
			case "VerifyAbsoluteLocktime": return new Uint8Array([91]);
			case "VerifyRelativeLocktime": return new Uint8Array([92]);
			case "Log1": return new Uint8Array([93]);
			case "Log2": return new Uint8Array([94]);
			case "Log3": return new Uint8Array([95]);
			case "Log4": return new Uint8Array([96]);
			case "Log5": return new Uint8Array([97]);
			case "ByteVecSlice": return new Uint8Array([98]);
			case "ByteVecToAddress": return new Uint8Array([99]);
			case "Encode": return new Uint8Array([100]);
			case "Zeros": return new Uint8Array([101]);
			case "U256To1Byte": return new Uint8Array([102]);
			case "U256To2Byte": return new Uint8Array([103]);
			case "U256To4Byte": return new Uint8Array([104]);
			case "U256To8Byte": return new Uint8Array([105]);
			case "U256To16Byte": return new Uint8Array([106]);
			case "U256To32Byte": return new Uint8Array([107]);
			case "U256From1Byte": return new Uint8Array([108]);
			case "U256From2Byte": return new Uint8Array([109]);
			case "U256From4Byte": return new Uint8Array([110]);
			case "U256From8Byte": return new Uint8Array([111]);
			case "U256From16Byte": return new Uint8Array([112]);
			case "U256From32Byte": return new Uint8Array([113]);
			case "EthEcRecover": return new Uint8Array([114]);
			case "Log6": return new Uint8Array([115]);
			case "Log7": return new Uint8Array([116]);
			case "Log8": return new Uint8Array([117]);
			case "Log9": return new Uint8Array([118]);
			case "ContractIdToAddress": return new Uint8Array([119]);
			case "LoadLocalByIndex": return new Uint8Array([120]);
			case "StoreLocalByIndex": return new Uint8Array([121]);
			case "Dup": return new Uint8Array([122]);
			case "AssertWithErrorCode": return new Uint8Array([123]);
			case "Swap": return new Uint8Array([124]);
			case "BlockHash": return new Uint8Array([125]);
			case "DEBUG": return new Uint8Array([126, ...Sn.encode(e.stringParts)]);
			case "TxGasPrice": return new Uint8Array([127]);
			case "TxGasAmount": return new Uint8Array([128]);
			case "TxGasFee": return new Uint8Array([129]);
			case "I256Exp": return new Uint8Array([130]);
			case "U256Exp": return new Uint8Array([131]);
			case "U256ModExp": return new Uint8Array([132]);
			case "VerifyBIP340Schnorr": return new Uint8Array([133]);
			case "GetSegregatedSignature": return new Uint8Array([134]);
			case "MulModN": return new Uint8Array([135]);
			case "AddModN": return new Uint8Array([136]);
			case "U256ToString": return new Uint8Array([137]);
			case "I256ToString": return new Uint8Array([138]);
			case "BoolToString": return new Uint8Array([139]);
			case "GroupOfAddress": return new Uint8Array([140]);
			case "VerifySignature": return new Uint8Array([141]);
			case "GetSegregatedWebAuthnSignature": return new Uint8Array([142]);
			case "DevInstr": return new Uint8Array([143, ...G.encode(e.instr)]);
			case "I256RoundInfinityDiv": return new Uint8Array([144]);
			case "U256RoundInfinityDiv": return new Uint8Array([145]);
			case "LoadMutField": return new Uint8Array([160, ...G.encode(e.index)]);
			case "StoreMutField": return new Uint8Array([161, ...G.encode(e.index)]);
			case "ApproveAlph": return new Uint8Array([162]);
			case "ApproveToken": return new Uint8Array([163]);
			case "AlphRemaining": return new Uint8Array([164]);
			case "TokenRemaining": return new Uint8Array([165]);
			case "IsPaying": return new Uint8Array([166]);
			case "TransferAlph": return new Uint8Array([167]);
			case "TransferAlphFromSelf": return new Uint8Array([168]);
			case "TransferAlphToSelf": return new Uint8Array([169]);
			case "TransferToken": return new Uint8Array([170]);
			case "TransferTokenFromSelf": return new Uint8Array([171]);
			case "TransferTokenToSelf": return new Uint8Array([172]);
			case "CreateContract": return new Uint8Array([173]);
			case "CreateContractWithToken": return new Uint8Array([174]);
			case "CopyCreateContract": return new Uint8Array([175]);
			case "DestroySelf": return new Uint8Array([176]);
			case "SelfContractId": return new Uint8Array([177]);
			case "SelfAddress": return new Uint8Array([178]);
			case "CallerContractId": return new Uint8Array([179]);
			case "CallerAddress": return new Uint8Array([180]);
			case "IsCalledFromTxScript": return new Uint8Array([181]);
			case "CallerInitialStateHash": return new Uint8Array([182]);
			case "CallerCodeHash": return new Uint8Array([183]);
			case "ContractInitialStateHash": return new Uint8Array([184]);
			case "ContractCodeHash": return new Uint8Array([185]);
			case "MigrateSimple": return new Uint8Array([186]);
			case "MigrateWithFields": return new Uint8Array([187]);
			case "CopyCreateContractWithToken": return new Uint8Array([188]);
			case "BurnToken": return new Uint8Array([189]);
			case "LockApprovedAssets": return new Uint8Array([190]);
			case "CreateSubContract": return new Uint8Array([191]);
			case "CreateSubContractWithToken": return new Uint8Array([192]);
			case "CopyCreateSubContract": return new Uint8Array([193]);
			case "CopyCreateSubContractWithToken": return new Uint8Array([194]);
			case "LoadMutFieldByIndex": return new Uint8Array([195]);
			case "StoreMutFieldByIndex": return new Uint8Array([196]);
			case "ContractExists": return new Uint8Array([197]);
			case "CreateContractAndTransferToken": return new Uint8Array([198]);
			case "CopyCreateContractAndTransferToken": return new Uint8Array([199]);
			case "CreateSubContractAndTransferToken": return new Uint8Array([200]);
			case "CopyCreateSubContractAndTransferToken": return new Uint8Array([201]);
			case "NullContractAddress": return new Uint8Array([202]);
			case "SubContractId": return new Uint8Array([203]);
			case "SubContractIdOf": return new Uint8Array([204]);
			case "ALPHTokenId": return new Uint8Array([205]);
			case "LoadImmField": return new Uint8Array([206, ...G.encode(e.index)]);
			case "LoadImmFieldByIndex": return new Uint8Array([207]);
			case "PayGasFee": return new Uint8Array([208]);
			case "MinimalContractDeposit": return new Uint8Array([209]);
			case "CreateMapEntry": return new Uint8Array([
				210,
				...G.encode(e.immFieldsNum),
				...G.encode(e.mutFieldsNum)
			]);
			case "MethodSelector": return new Uint8Array([211, ...X.encode(e.selector)]);
			case "CallExternalBySelector": return new Uint8Array([212, ...X.encode(e.selector)]);
			case "ExternalCallerContractId": return new Uint8Array([213]);
			case "ExternalCallerAddress": return new Uint8Array([214]);
		}
	}
	_decode(e) {
		let t = e.consumeByte();
		switch (t) {
			case 0: return Mn(G._decode(e));
			case 1: return Nn(G._decode(e));
			case 2: return Pn;
			case 3: return Fn;
			case 4: return In;
			case 5: return Ln;
			case 6: return Rn;
			case 7: return zn;
			case 8: return Bn;
			case 9: return Vn;
			case 10: return Hn;
			case 11: return Un;
			case 12: return Wn;
			case 13: return Gn;
			case 14: return Kn;
			case 15: return qn;
			case 16: return Jn;
			case 17: return Yn;
			case 18: return Xn(mn._decode(e));
			case 19: return Zn(pn._decode(e));
			case 20: return Qn(xn._decode(e));
			case 21: return $n(Z._decode(e));
			case 22: return er(G._decode(e));
			case 23: return tr(G._decode(e));
			case 24: return nr;
			case 25: return rr;
			case 26: return ir;
			case 27: return ar;
			case 28: return or;
			case 29: return sr;
			case 30: return cr;
			case 31: return lr;
			case 32: return ur;
			case 33: return dr;
			case 34: return fr;
			case 35: return pr;
			case 36: return mr;
			case 37: return hr;
			case 38: return gr;
			case 39: return _r;
			case 40: return vr;
			case 41: return yr;
			case 42: return br;
			case 43: return xr;
			case 44: return Sr;
			case 45: return Cr;
			case 46: return wr;
			case 47: return Tr;
			case 48: return Er;
			case 49: return Dr;
			case 50: return Or;
			case 51: return kr;
			case 52: return Ar;
			case 53: return jr;
			case 54: return Mr;
			case 55: return Nr;
			case 56: return Pr;
			case 57: return Fr;
			case 58: return Ir;
			case 59: return Lr;
			case 60: return Rr;
			case 61: return zr;
			case 62: return Br;
			case 63: return Vr;
			case 64: return Hr;
			case 65: return Ur;
			case 66: return Wr;
			case 67: return Gr;
			case 68: return Kr;
			case 69: return qr;
			case 70: return Jr;
			case 71: return Yr;
			case 72: return Xr;
			case 73: return Zr;
			case 74: return Qr(J._decode(e));
			case 75: return $r(J._decode(e));
			case 76: return ei(J._decode(e));
			case 77: return ti;
			case 78: return ni;
			case 79: return ri;
			case 80: return ii;
			case 81: return ai;
			case 82: return oi;
			case 83: return si;
			case 84: return ci;
			case 85: return li;
			case 86: return ui;
			case 87: return di;
			case 88: return fi;
			case 89: return pi;
			case 90: return mi;
			case 91: return hi;
			case 92: return gi;
			case 93: return _i;
			case 94: return vi;
			case 95: return yi;
			case 96: return bi;
			case 97: return xi;
			case 98: return Si;
			case 99: return Ci;
			case 100: return wi;
			case 101: return Ti;
			case 102: return Ei;
			case 103: return Di;
			case 104: return Oi;
			case 105: return ki;
			case 106: return Ai;
			case 107: return ji;
			case 108: return Mi;
			case 109: return Ni;
			case 110: return Pi;
			case 111: return Fi;
			case 112: return Ii;
			case 113: return Li;
			case 114: return Ri;
			case 115: return zi;
			case 116: return Bi;
			case 117: return Vi;
			case 118: return Hi;
			case 119: return Ui;
			case 120: return Wi;
			case 121: return Gi;
			case 122: return Ki;
			case 123: return qi;
			case 124: return Ji;
			case 125: return Yi;
			case 126: return Xi(Sn._decode(e));
			case 127: return Zi;
			case 128: return Qi;
			case 129: return $i;
			case 130: return ea;
			case 131: return ta;
			case 132: return na;
			case 133: return ra;
			case 134: return ia;
			case 135: return aa;
			case 136: return oa;
			case 137: return sa;
			case 138: return ca;
			case 139: return la;
			case 140: return ua;
			case 141: return da;
			case 142: return fa;
			case 143: return pa(G._decode(e));
			case 144: return ma;
			case 145: return ha;
			case 160: return ga(G._decode(e));
			case 161: return _a(G._decode(e));
			case 162: return va;
			case 163: return ya;
			case 164: return ba;
			case 165: return xa;
			case 166: return Sa;
			case 167: return Ca;
			case 168: return wa;
			case 169: return Ta;
			case 170: return Ea;
			case 171: return Da;
			case 172: return Oa;
			case 173: return ka;
			case 174: return Aa;
			case 175: return ja;
			case 176: return Ma;
			case 177: return Na;
			case 178: return Pa;
			case 179: return Fa;
			case 180: return Ia;
			case 181: return La;
			case 182: return Ra;
			case 183: return za;
			case 184: return Ba;
			case 185: return Va;
			case 186: return Ha;
			case 187: return Ua;
			case 188: return Wa;
			case 189: return Ga;
			case 190: return Ka;
			case 191: return qa;
			case 192: return Ja;
			case 193: return Ya;
			case 194: return Xa;
			case 195: return Za;
			case 196: return Qa;
			case 197: return $a;
			case 198: return eo;
			case 199: return to;
			case 200: return no;
			case 201: return ro;
			case 202: return io;
			case 203: return ao;
			case 204: return oo;
			case 205: return so;
			case 206: return co(G._decode(e));
			case 207: return lo;
			case 208: return uo;
			case 209: return fo;
			case 210: return po(G._decode(e), G._decode(e));
			case 211: return mo(X._decode(e));
			case 212: return ho(X._decode(e));
			case 213: return go;
			case 214: return _o;
			default: throw Error(`Unknown instr code: ${t}`);
		}
	}
}());
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/codec/method-codec.js
function yo(e) {
	let t = !!(e & 4);
	switch (e & 3) {
		case 0: return {
			usePayToContractOnly: t,
			usePreapprovedAssets: !1,
			useContractAssets: !1
		};
		case 1: return {
			usePayToContractOnly: t,
			usePreapprovedAssets: !0,
			useContractAssets: !0
		};
		case 2: return {
			usePayToContractOnly: t,
			usePreapprovedAssets: !1,
			useContractAssets: !0
		};
		case 3: return {
			usePayToContractOnly: t,
			usePreapprovedAssets: !0,
			useContractAssets: !1
		};
		default: throw Error(`Invalid asset modifier: ${e}`);
	}
}
function bo(e) {
	return (!e.usePreapprovedAssets && !e.useContractAssets ? 0 : e.usePreapprovedAssets && e.useContractAssets ? 1 : !e.usePreapprovedAssets && e.useContractAssets ? 2 : 3) | (e.usePayToContractOnly ? 4 : 0);
}
var xo = new Y(new class extends V {
	encode(e) {
		let t = [];
		return t.push(nn.encode(e.isPublic)), t.push(new Uint8Array([bo(e)])), t.push(J.encode(e.argsLength)), t.push(J.encode(e.localsLength)), t.push(J.encode(e.returnLength)), t.push(vo.encode(e.instrs)), Jt(t);
	}
	_decode(e) {
		let t = nn._decode(e), n = yo(G._decode(e)), r = J._decode(e), i = J._decode(e), a = J._decode(e), o = vo._decode(e);
		return {
			...n,
			isPublic: t,
			argsLength: r,
			localsLength: i,
			returnLength: a,
			instrs: o
		};
	}
}()), So = new class extends V {
	encode() {
		return new Uint8Array([]);
	}
	_decode() {}
}();
function Co(e) {
	return new tn("option", {
		None: So,
		Some: e
	});
}
var wo = new class extends V {
	encode(e) {
		return xo.encode(e.methods);
	}
	_decode(e) {
		return { methods: xo._decode(e) };
	}
}(), To = Co(wo), Eo = new Y(new tn("val", {
	Bool: nn,
	I256: mn,
	U256: pn,
	ByteVec: xn,
	Address: Z
})), Do = new en(33), Oo = new tn("unlock script", {
	P2PKH: Do,
	P2MPKH: new Y(new U({
		publicKey: Do,
		index: J
	})),
	P2SH: new U({
		script: wo,
		params: Eo
	}),
	SameAsPrevious: new class extends V {
		encode() {
			return new Uint8Array([]);
		}
		_decode() {
			return "SameAsPrevious";
		}
	}(),
	PoLW: Do,
	P2PK: new class extends V {
		encode() {
			return new Uint8Array([]);
		}
		_decode() {
			return "P2PK";
		}
	}(),
	P2HMPK: new U({
		publicKeys: new Y(_n),
		publicKeyIndexes: new Y(J)
	})
});
Oo.encode({
	kind: "SameAsPrevious",
	value: "SameAsPrevious"
});
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/codec/input-codec.js
var ko = class extends U {
	static toAssetInputs(e) {
		return e.map((e) => {
			let t = e.hint, n = z(e.key), r = Oo.encode(e.unlockScript);
			return {
				outputRef: {
					hint: t,
					key: n
				},
				unlockScript: z(r)
			};
		});
	}
	static fromAssetInputs(e) {
		return e.map((e) => ({
			hint: e.outputRef.hint,
			key: B(e.outputRef.key),
			unlockScript: Oo.decode(B(e.unlockScript))
		}));
	}
}, Ao = new Y(new ko({
	hint: X,
	key: W,
	unlockScript: Oo
})), jo = class e extends U {
	encodeApiUnsignedTx(t) {
		let n = e.fromApiUnsignedTx(t);
		return this.encode(n);
	}
	decodeApiUnsignedTx(t) {
		let n = this.decode(t);
		return e.toApiUnsignedTx(n);
	}
	static txId(e) {
		return z(Cn(Mo.encode(e)));
	}
	static toApiUnsignedTx(t) {
		let n = e.txId(t), r = B(n), i = t.version, a = t.networkId, o = t.gasAmount, s = t.gasPrice.toString(), c = ko.toAssetInputs(t.inputs), l = An.toFixedAssetOutputs(r, t.fixedOutputs), u;
		return t.statefulScript.kind === "Some" && (u = z(wo.encode(t.statefulScript.value))), {
			txId: n,
			version: i,
			networkId: a,
			gasAmount: o,
			scriptOpt: u,
			gasPrice: s,
			inputs: c,
			fixedOutputs: l
		};
	}
	static fromApiUnsignedTx(e) {
		return {
			version: e.version,
			networkId: e.networkId,
			gasAmount: e.gasAmount,
			gasPrice: BigInt(e.gasPrice),
			inputs: ko.fromAssetInputs(e.inputs),
			fixedOutputs: An.fromFixedAssetOutputs(e.fixedOutputs),
			statefulScript: e.scriptOpt === void 0 ? {
				kind: "None",
				value: void 0
			} : {
				kind: "Some",
				value: wo.decode(B(e.scriptOpt))
			}
		};
	}
}, Mo = new jo({
	version: G,
	networkId: G,
	statefulScript: To,
	gasAmount: J,
	gasPrice: pn,
	inputs: Ao,
	fixedOutputs: jn
}), No = 32, Q;
(function(e) {
	e[e.P2PKH = 0] = "P2PKH", e[e.P2MPKH = 1] = "P2MPKH", e[e.P2SH = 2] = "P2SH", e[e.P2C = 3] = "P2C", e[e.P2PK = 4] = "P2PK", e[e.P2HMPK = 5] = "P2HMPK";
})(Q ||= {});
function Po(e) {
	let t = Fo(e);
	if (t.length === 0) throw Error("Address is empty");
	let n = t[0];
	if (n === Q.P2MPKH) {
		let n;
		try {
			n = Z.decode(t).value;
		} catch (t) {
			throw new Wt(`Invalid multisig address: ${e}`, t);
		}
		let r = n.publicKeyHashes.length, i = n.m;
		if (r < i || i <= 0) throw Error(`Invalid multisig address, n: ${r}, m: ${i}`);
		let a = J.encode(r).length, o = J.encode(i).length, s = a + No * r + o + 1;
		if (t.length === s) return t;
	} else if (n === Q.P2PKH || n === Q.P2SH || n === Q.P2C) {
		if (t.length === 33) return t;
	} else if (n === Q.P2PK) {
		let e = Z.decode(t).value;
		return es(e.group), t;
	} else if (n === Q.P2HMPK) {
		let e = Z.decode(t).value;
		return es(e.group), t;
	}
	throw Error(`Invalid address: ${e}`);
}
function Fo(e) {
	if (Zo(e)) {
		let t = $o(e[e.length - 1]), n = Kt(e.slice(0, e.length - 2));
		if (n.length > 0 && Io(n[0])) {
			let e = G.encode(t);
			return new Uint8Array([...n, ...e]);
		}
		throw Error(`Invalid groupless address: ${e}`);
	}
	{
		let t = Kt(e);
		if (t.length > 0 && Io(t[0])) {
			let e = Lo(t.slice(2, t.length - 4)), n = G.encode(e);
			return new Uint8Array([...t, ...n]);
		}
		return t;
	}
}
function Io(e) {
	return e === Q.P2PK || e === Q.P2HMPK;
}
function Lo(e) {
	return (e[e.length - 1] & 255) % 4;
}
function Ro(e) {
	let t = Po(e), n = t[0], r = t.slice(1);
	if (n === Q.P2PKH) return zo(r);
	if (n === Q.P2MPKH) return Bo(r);
	if (n === Q.P2SH) return Ho(r);
	if (Io(n)) return Vo(r);
	{
		let t = Uo(e);
		return t[`${t.length - 1}`];
	}
}
function zo(e) {
	return Yo(e);
}
function Bo(e) {
	return Yo(e.slice(1, 33));
}
function Vo(e) {
	return e[e.length - 1] % 4;
}
function Ho(e) {
	return Yo(e);
}
function Uo(e) {
	return Wo(e);
}
function Wo(e) {
	let t = Kt(e);
	if (t.length == 0) throw Error("Address string is empty");
	let n = t[0], r = t.slice(1);
	if (n == Q.P2C) return r;
	throw Error(`Invalid contract address type: ${n}`);
}
function Go(e, t) {
	let n = B(e), r = t === "gl-secp256k1" ? {
		kind: "SecP256K1",
		value: n
	} : t === "gl-secp256r1" ? {
		kind: "SecP256R1",
		value: n
	} : t === "gl-ed25519" ? {
		kind: "ED25519",
		value: n
	} : {
		kind: "WebAuthn",
		value: n
	}, i = vn.encode(r), a = new Uint8Array([Q.P2PK, ...i]);
	return Gt.encode(a);
}
function Ko(e, t) {
	let n = t ?? "default";
	switch (n) {
		case "default": {
			let t = Ht(B(e), { dkLen: 32 }), n = new Uint8Array([Q.P2PKH, ...t]);
			return Gt.encode(n);
		}
		case "bip340-schnorr": return qo(B(`0101000000000458144020${e}8685`));
		default: return Go(e, n);
	}
}
function qo(e) {
	let t = Ht(e, { dkLen: 32 });
	return Gt.encode(new Uint8Array([Q.P2SH, ...t]));
}
function Jo(e) {
	if (e.kind === "P2PKH") return Yo(e.value);
	if (e.kind === "P2MPKH") return Yo(e.value.publicKeyHashes[0]);
	if (e.kind === "P2SH") return Yo(e.value);
	if (e.kind === "P2PK" || e.kind === "P2HMPK") return e.value.group % 4;
	{
		let t = e.value;
		return t[`${t.length - 1}`];
	}
}
function Yo(e) {
	return Xo(qt(e) | 1);
}
function Xo(e) {
	return Yt(e) % 4;
}
function Zo(e) {
	return e.length > 2 && e[e.length - 2] === ":";
}
function Qo(e) {
	if (e.kind === "P2PK" || e.kind === "P2HMPK") {
		let t = Z.encode(e).slice(-1);
		return `${Gt.encode(Z.encode(e).slice(0, -1))}:${t}`;
	}
	return Gt.encode(Z.encode(e));
}
function $o(e) {
	return es(parseInt(e), e);
}
function es(e, t) {
	if (isNaN(e) || e < 0 || e >= 4) throw Error(`Invalid group index: ${t ?? e}`);
	return e;
}
//#endregion
//#region node_modules/.pnpm/@alephium+web3@3.0.5/node_modules/@alephium/web3/dist/_esm/transaction/utils.js
function ts(e) {
	if (e.inputs.length === 0) throw Error("Empty inputs for unsignedTx");
	let t = ns(e.inputs[0].hint), n = t;
	for (let r of e.fixedOutputs) {
		let e = Jo(r.lockupScript);
		if (e !== t) {
			n = e;
			break;
		}
	}
	return [t, n];
}
function ns(e) {
	return Yt(e) % 4;
}
//#endregion
//#region src/alephium.ts
function rs(e, t, n) {
	return Qt(e, t, n);
}
function $(e) {
	if (!e) throw Error("This page could not verify the Alephium transaction. Nothing was signed.");
}
function is(e, t) {
	return e === t || e.replace(/:[0-3]$/, "") === t;
}
function as(e, t) {
	$(typeof e == "string" && e.length <= 262144 && /^[0-9a-f]+$/.test(e));
	let n = Mo.decode(B(e));
	$(n.version === 0 && n.networkId === t && z(Mo.encode(n)) === e), $(n.inputs.length && n.inputs.length <= 256 && n.fixedOutputs.length <= 256), $(n.gasAmount >= 2e4 && n.gasAmount <= 5e6 && n.gasPrice > 0n);
	let [r, i] = ts(n), a = jo.toApiUnsignedTx(n), o = /* @__PURE__ */ new Set(), s = [];
	for (let e of n.statefulScript.value?.methods ?? []) for (let [t, n] of e.instrs.entries()) {
		let r = e.instrs[t - 1];
		if (n.name === "CallExternal" && ($(r?.name === "BytesConst" && r.value.length === 32), o.add(z(r.value))), n.name === "ApproveAlph" || n.name === "ApproveToken") {
			let i = e.instrs[t - 2], a = n.name === "ApproveAlph" ? "00".repeat(32) : i?.name === "BytesConst" && i.value.length === 32 ? z(i.value) : void 0;
			$(a && r);
			let o = r.name === "U256Const" ? r.value : /^U256Const[0-5]$/.test(r.name) ? BigInt(r.name.slice(-1)) : void 0;
			s.push({
				id: a,
				amount: o
			});
		}
	}
	return {
		...a,
		unsignedTx: e,
		fromGroup: r,
		toGroup: i,
		contracts: o,
		approvals: s
	};
}
async function os(e, t = 0) {
	let { expectedAddress: n, keyType: r, publicKey: i, call: a, params: o, unsignedTxs: s } = e;
	$((r === "default" || r === "gl-secp256k1") && /^(02|03)[a-f0-9]{64}$/i.test(i) && Ko(i, r) === n), $(Array.isArray(s) && s.length >= 1 && s.length <= (r === "default" ? 1 : 9)), $(o && (a === "transfer" || a === "executeScript"));
	let c = s.map((e) => as(e, t)), l = c.at(-1);
	$(l.gasAmount === o.gasAmount && l.gasPrice === o.gasPrice);
	let u = r === "default" ? "00" + i.toLowerCase() : "05", d = /* @__PURE__ */ new Set(), f = 0n;
	for (let e of c.slice().reverse()) {
		e !== l && $(e.scriptOpt === void 0 && e.toGroup === l.fromGroup && e.fixedOutputs.some(({ hint: e, key: t }) => d.has(e + ":" + t)));
		for (let [t, n] of e.inputs.entries()) {
			let { hint: r, key: i } = n.outputRef, a = r + ":" + i;
			$(!d.has(a) && Xo(r) === e.fromGroup), $(n.unlockScript === u || t > 0 && n.unlockScript === "03"), d.add(a);
		}
		for (let t of e.fixedOutputs) $(!t.lockTime && !t.message && [e.fromGroup, e.toGroup].includes(Ro(t.address))), (e !== l || a === "executeScript") && $(is(t.address, n));
		f += BigInt(e.gasAmount) * BigInt(e.gasPrice);
	}
	if (a === "executeScript") {
		$(l.fromGroup === 0 && l.toGroup === 0 && l.scriptOpt && l.scriptOpt === o.bytecode && l.contracts.size);
		let e = /* @__PURE__ */ new Map([["00".repeat(32), BigInt(String(o.attoAlphAmount ?? "0"))]]);
		if (Array.isArray(o.tokens)) for (let { id: t, amount: n } of o.tokens) e.set(t, (e.get(t) ?? 0n) + BigInt(n));
		for (let { id: t, amount: n } of l.approvals) {
			let r = e.get(t);
			$(r !== void 0 && r >= (n ?? 0n)), n !== void 0 && e.set(t, r - n);
		}
		return {
			transactions: c,
			fee: f,
			script: l.scriptOpt
		};
	}
	let p = l.fixedOutputs.filter((e) => !is(e.address, n));
	$(l.scriptOpt === void 0 && p.length === 1 && Array.isArray(o.destinations) && o.destinations.length === 1);
	let [m] = p, [h] = o.destinations;
	return $(is(m.address, h.address) && m.attoAlphAmount === h.attoAlphAmount && Array.isArray(h.tokens) && m.tokens.length === h.tokens.length && m.tokens.every(({ id: e, amount: t }, n) => e === h.tokens[n].id && t === h.tokens[n].amount)), {
		transactions: c,
		fee: f,
		payment: m
	};
}
//#endregion
export { os as readAlephium, rs as verifyAlephiumSignature };
