// Small maths kit shared by every module. All angles in radians, all distances in metres.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = inv(a, b, x); return t * t * (3 - 2 * t); };
/** Framerate-independent approach: rate ~ 1/seconds. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, rate, dt) => a + wrapPi(b - a) * (1 - Math.exp(-rate * dt));
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
/** Yaw 0 looks down -Z (north). yawTo gives the yaw that faces (bx,bz) from (ax,az). */
export const yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
export const fwdX = (yaw) => -Math.sin(yaw);
export const fwdZ = (yaw) => -Math.cos(yaw);

export class RNG {
  constructor(seed = 1) { this.s = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0; }
  next() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }          // inclusive
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
  gauss() { return (this.next() + this.next() + this.next() + this.next() - 2) * 1.0; }   // ~N(0,.58)
  shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  weighted(list, w = (x) => x.w ?? 1) { let t = 0; for (const x of list) t += w(x); let r = this.next() * t; for (const x of list) { r -= w(x); if (r <= 0) return x; } return list[list.length - 1]; }
  fork(tag) { return new RNG((this.s ^ hashStr(String(tag))) >>> 0); }
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---- gradient noise (seeded, deterministic) ----
const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{ const r = new RNG(90210); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = (i / 256) * TAU; GX[i] = Math.cos(a); GY[i] = Math.sin(a); } }
/** 2D gradient noise, about -1..1 */
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (h, a, b) => GX[h] * a + GY[h] * b;
  const aa = P[P[X] + Y], ba = P[P[X + 1] + Y], ab = P[P[X] + Y + 1], bb = P[P[X + 1] + Y + 1];
  return 1.55 * lerp(lerp(g(aa, xf, yf), g(ba, xf - 1, yf), u), lerp(g(ab, xf, yf - 1), g(bb, xf - 1, yf - 1), u), v);
}
export function fbm2(x, y, oct = 4, lac = 2.03, gain = 0.5) { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; a *= gain; const nx = x * 0.8 - y * 0.6, ny = x * 0.6 + y * 0.8; x = nx * lac + 17.3; y = ny * lac - 9.1; } return s / n; }
export function ridged2(x, y, oct = 4) { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(noise2(x, y)); s += a * r * r; n += a; a *= 0.5; x = x * 2.1 + 31.7; y = y * 2.1 - 11.3; } return s / n; }
/** cheap stable hash 0..1 from two ints */
export const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
