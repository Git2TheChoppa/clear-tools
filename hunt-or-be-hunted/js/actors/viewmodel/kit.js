// A little modelling kit for the junk on your antlers. A Model collects tubes, sheets, lathes and plates into one geometry; one shared
// material then draws everything, picking cloth, rust, vinyl, mirror and so on from a per-vertex pattern number.
import * as THREE from 'three';
import { G } from '../../core/context.js';
import { noiseTexture } from '../../render/noisetex.js';
import { RIG_GLSL } from './light.js';
import { atlasTexture } from './atlas.js';

const { sin, cos, hypot, max, min, abs, PI } = Math;
/** Surface patterns. uv is in metres for all of them except ATLAS and SCREEN, where it points into the picture atlas. */
export const PLAIN = 0, CLOTH = 1, DENIM = 2, IRON = 3, ATLAS = 4, NET = 5, ROPE = 6, RUBBER = 7, STRAW = 8, FEATHER = 9, MIRROR = 10, VINYL = 11, WEB = 12, MESH = 13, PAINT = 14, SCREEN = 15, BULB = 16, LEATHER = 17, WOOD = 18, NEEDLE = 19, TONGUE = 20;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Model {
  /** q: 1 first person, 0 seen from across a clearing. */
  constructor(q) { this.q = q; this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.bone = []; this.idx = []; this.n = 0; this.space(new THREE.Matrix4()); this.bones = [[0, 0, 0, -1]]; this.b = null; this.v3 = new THREE.Vector3(); this.ink([0.5, 0.5, 0.5]); }
  space(M) { this.M = M; this.N = new THREE.Matrix3().getNormalMatrix(M); this.mirrored = M.determinant() < 0; }
  /** Choose the finer or the coarser number for the current level of detail. */
  lod(fine, coarse) { return this.q ? fine : coarse; }
  /** Set the paint: linear albedo, roughness, metalness, pattern, and glow (emission, or a phase for BULB). */
  ink(c, r = 0.7, m = 0, p = PLAIN, g = 0) { this.c = c; this.m = [r, m, p, g]; return this; }
  /** Run fn with an extra transform: move p, turn r (radians, XYZ), scale s. aim = unit vector that -Y is swung to before r applies. */
  at({ p = [0, 0, 0], r = [0, 0, 0], s = 1, aim }, fn) { const M = this.M, k = typeof s === 'number' ? [s, s, s] : s, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)); if (aim) q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...aim))); this.space(M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(...k)))); fn(this); this.space(M); return this; }
  /** Add a hinge. Returns its index. pivot in model space, parent = index of the bone it hangs from. */
  joint(pivot, parent = 0) { this.bones.push([...pivot, parent]); return this.bones.length - 1; }
  /** Everything built inside fn follows a bone, or slides from one to another: weight(x,y,z) -> 0..1 towards b. */
  on(a, fn, b = a, weight = null) { const o = this.b; this.b = [a, b, weight]; fn(this); this.b = o; return this; }
  vert(p, n, u, v, c = this.c, k = 1) {
    const q = this.v3.set(p[0], p[1], p[2]).applyMatrix4(this.M), x = q.x, y = q.y, z = q.z; this.pos.push(x, y, z); q.set(n[0], n[1], n[2]).applyNormalMatrix(this.N); this.nor.push(q.x, q.y, q.z); this.uv.push(u, v); this.col.push(c[0] * k, c[1] * k, c[2] * k); this.mat.push(...this.m);
    const b = this.b; if (b) { const w = b[2] ? min(1, max(0, b[2](x, y, z))) : 0; this.bone.push(b[0], b[1], w); } else this.bone.push(0, 0, 0); return this.n++;
  }
  /** Parametric sheet. f(u,v) -> point, u and v in 0..1. o: loopU/loopV welded seams, flip, uv(u,v), tint(u,v) -> colour, shade(u,v) -> brightness, hard: one normal per quad. */
  sheet(nu, nv, f, o = {}) {
    nu = max(1, Math.round(nu)); nv = max(1, Math.round(nv)); const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(o.loopU && i === nu ? 0 : i / nu, o.loopV && j === nv ? 0 : j / nv)); const at = (i, j) => P[j * (nu + 1) + i], sg = o.flip ? -1 : 1;
    const uv = o.uv || ((u, v) => [u, v]), put = (i, j, n) => { const u = i / nu, v = j / nv, t = uv(u, v); return this.vert(at(i, j), n, t[0], t[1], o.tint ? o.tint(u, v) : this.c, o.shade ? o.shade(u, v) : 1); };
    if (o.hard) { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), n = unit(cross(sub(c, a), sub(d, b))).map((q) => q * sg), k = [put(i, j, n), put(i + 1, j, n), put(i + 1, j + 1, n), put(i, j + 1, n)]; this.quad(k[0], k[1], k[2], k[3], o.flip); } return this; }
    const w = (i, m, loop) => (loop ? (i + m) % m : min(m, max(0, i))), first = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { let a = sub(at(w(i + 1, nu, o.loopU), j), at(w(i - 1, nu, o.loopU), j)), b = sub(at(i, w(j + 1, nv, o.loopV)), at(i, w(j - 1, nv, o.loopV))); if (hypot(...a) < 1e-7) { const e = j < nv / 2 ? 1 : -1; a = sub(at(w(i + 1, nu, o.loopU), j + e), at(w(i - 1, nu, o.loopU), j + e)); } let n = cross(a, b); if (hypot(...n) < 1e-14) n = [0, 1, 0]; n = unit(n); put(i, j, n.map((q) => q * sg)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i; this.quad(a, a + 1, a + nu + 2, a + nu + 1, o.flip); } return this;
  }
  tri(a, b, c, flip) { if (!!flip !== this.mirrored) this.idx.push(a, c, b); else this.idx.push(a, b, c); }
  quad(a, b, c, d, flip) { this.tri(a, b, c, flip); this.tri(a, c, d, flip); }
  /** Round bar through points [[x,y,z,(radius)],...]. o: r, seg, steps per span, loop, caps, oval [across, up], uv scale, sharp = no smoothing between points. */
  tube(pts, o = {}) {
    const seg = o.seg ?? this.lod(8, 5), steps = o.sharp ? 1 : o.steps ?? this.lod(4, 2), loop = !!o.loop, R0 = o.r ?? 0.01, C = [], m = pts.length, g = (i) => pts[loop ? (i + m) % m : min(m - 1, max(0, i))], rad = (p) => p[3] ?? R0;
    const spans = loop ? m : m - 1; for (let i = 0; i < spans; i++) for (let s = 0; s < steps; s++) { const t = s / steps, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), q = []; for (let k = 0; k < 4; k++) { const A = k < 3 ? a[k] : rad(a), B = k < 3 ? b[k] : rad(b), E = k < 3 ? c[k] : rad(c), D = k < 3 ? d[k] : rad(d); q.push(o.sharp ? B : 0.5 * (2 * B + (E - A) * t + (2 * A - 5 * B + 4 * E - D) * t * t + (3 * B - A - 3 * E + D) * t * t * t)); } C.push(q); } if (!loop) C.push([...pts[m - 1].slice(0, 3), rad(pts[m - 1])]);
    const n = C.length, T = C.map((_, i) => unit(sub(C[loop ? (i + 1) % n : min(n - 1, i + 1)], C[loop ? (i - 1 + n) % n : max(0, i - 1)]))); let up = abs(T[0][1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; if (o.up) up = o.up; const F = []; let len = 0; for (let i = 0; i < n; i++) { const d = up[0] * T[i][0] + up[1] * T[i][1] + up[2] * T[i][2]; up = unit([up[0] - d * T[i][0], up[1] - d * T[i][1], up[2] - d * T[i][2]]); if (i) len += hypot(...sub(C[i], C[i - 1])); F.push([up, cross(T[i], up), len]); }
    if (loop) { const a = F[0], b = up, c = cross(T[0], a[0]), tw = Math.atan2(b[0] * c[0] + b[1] * c[1] + b[2] * c[2], b[0] * a[0][0] + b[1] * a[0][1] + b[2] * a[0][2]); for (let i = 0; i < n; i++) { const k = (-tw * i) / n, s = sin(k), e = cos(k), [u, w] = F[i]; F[i][0] = u.map((q, j) => q * e + w[j] * s); F[i][1] = w.map((q, j) => q * e - u[j] * s); } len += hypot(...sub(C[0], C[n - 1])); }
    const [ow, oh] = o.oval || [1, 1], k = o.uv ?? 1, N = loop ? n : n - 1; const pt = (u, v) => { const i = Math.round(v * N) % n, a = u * 2 * PI, r = C[i][3], [U, W] = F[i], c = cos(a) * r * oh, s = sin(a) * r * ow; return [C[i][0] + U[0] * c + W[0] * s, C[i][1] + U[1] * c + W[1] * s, C[i][2] + U[2] * c + W[2] * s]; };
    this.sheet(seg, N, pt, { loopU: true, loopV: loop, uv: (u, v) => [u * 2 * PI * R0 * k, v * len * k], ...o.sheet, flip: !!o.inside }); if (o.caps !== false && !loop) for (const e of [0, 1]) this.fan(Array.from({ length: seg }, (_, i) => pt(i / seg, e)), T[e ? n - 1 : 0].map((q) => (e ? q : -q)), !e); return this;
  }
  /** Flat cap over a ring of points. */
  fan(ring, normal, flip) { const c = ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length, a[2] + p[2] / ring.length], [0, 0, 0]), o = this.vert(c, normal, 0, 0), k = ring.map((p) => this.vert(p, normal, hypot(...sub(p, c)), 0)); for (let i = 0; i < k.length; i++) { const a = k[i], b = k[(i + 1) % k.length]; this.tri(o, a, b, flip); } return this; }
  /** Turned on a lathe round +Y. profile [[radius, y],...] from bottom outside upwards; corners sharper than ~35 degrees stay crisp. warp(angle, r, y) -> [r, y] dents it. */
  lathe(profile, o = {}) {
    const seg = o.seg ?? this.lod(28, 12); let run = [profile[0]], len = 0; const flush = () => { if (run.length < 2) return; const L = [len]; for (let i = 1; i < run.length; i++) L.push((len += hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]))); const r = run; this.sheet(seg, r.length - 1, (u, v) => { const p = r[Math.round(v * (r.length - 1))], a = u * 2 * PI, q = o.warp ? o.warp(a, p[0], p[1]) : p; return [cos(a) * q[0], q[1], sin(a) * q[0]]; }, { loopU: true, flip: !o.inside, uv: (u, v) => [u * 2 * PI * (o.uvR ?? 0.1), L[Math.round(v * (r.length - 1))]], shade: o.shade && ((u, v) => o.shade(r[Math.round(v * (r.length - 1))])), tint: o.tint && ((u, v) => o.tint(u, r[Math.round(v * (r.length - 1))])) }); };
    for (let i = 1; i < profile.length; i++) { run.push(profile[i]); const a = profile[i - 1], b = profile[i], c = profile[i + 1]; if (c) { const x = [b[0] - a[0], b[1] - a[1]], y = [c[0] - b[0], c[1] - b[1]], d = (x[0] * y[0] + x[1] * y[1]) / (hypot(...x) * hypot(...y) || 1); if (d < 0.82) { flush(); run = [b]; } } } flush(); return this;
  }
  /** Box with rounded edges (plain when it is tiny and far away). */
  box(w, h, d, b = 0.004, o = {}) {
    const H = [w / 2, h / 2, d / 2]; b = min(b, ...H);
    if (!this.q && !o.uv && max(w, h, d) < 0.06) { for (const ax of [0, 1, 2]) for (const s of [-1, 1]) { const i1 = (ax + 1) % 3, i2 = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = s; const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const p = [0, 0, 0]; p[ax] = s * H[ax]; p[i1] = x * H[i1]; p[i2] = y * H[i2]; return this.vert(p, n, p[i1], p[i2]); }); this.quad(...k, s < 0); } return this; }
    const st = (k) => [-H[k], -H[k] + b, H[k] - b, H[k]]; const A = [0, 1, 2]; for (const ax of A) for (const s of [-1, 1]) { const i1 = (ax + 1) % 3, i2 = (ax + 2) % 3, S = st(i1), Q = st(i2), first = this.n; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const p = [0, 0, 0]; p[ax] = s * H[ax]; p[i1] = S[i]; p[i2] = Q[j]; const q = p.map((x, k) => max(-H[k] + b, min(H[k] - b, x))), n = unit(sub(p, q)); const e = [p[i1], p[i2]]; this.vert(q.map((x, k) => x + n[k] * b), n, ...(o.uv ? o.uv(ax, s, e[0] / (2 * H[i1]) + 0.5, e[1] / (2 * H[i2]) + 0.5) : e)); } for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = first + j * 4 + i; this.quad(a, a + 1, a + 5, a + 4, s < 0); } } return this;
  }
  ball(r, o = {}) { const [a, b, c] = typeof r === 'number' ? [r, r, r] : r, n = o.seg ?? this.lod(14, 7); return this.sheet(n, max(3, n >> 1), (u, v) => { const t = u * 2 * PI, p = PI * v; return [sin(p) * cos(t) * a, -cos(p) * b, sin(p) * sin(t) * c]; }, { loopU: true, flip: true, uv: (u, v) => [u * 2 * PI * a, v * PI * b], ...o }); }
  /** Flat plate cut from a 2D outline (counter-clockwise), centred on z = 0. bend(x, y) -> z. uv(x, y). back = ink for the reverse side. */
  plate(outline, thick = 0.002, o = {}) {
    const P = outline.map(([x, y]) => new THREE.Vector2(x, y)), tri = THREE.ShapeUtils.triangulateShape(P, (o.holes || []).map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)))), all = [...outline, ...(o.holes || []).flat()], z = o.bend || (() => 0), e = 0.002, uv = o.uv || ((x, y) => [x, y]);
    const nrm = (x, y, s) => unit([-(z(x + e, y) - z(x, y)) / e * s, -(z(x, y + e) - z(x, y)) / e * s, s]); for (const s of [1, -1]) { const ink = [this.c, this.m]; if (s < 0 && o.back) this.ink(...o.back); const first = this.n; for (const [x, y] of all) this.vert([x, y, z(x, y) + (s * thick) / 2], nrm(x, y, s), ...uv(x, y)); for (const [a, b, c] of tri) this.tri(first + a, first + b, first + c, s < 0); [this.c, this.m] = ink; }
    const ink = [this.c, this.m]; if (o.rim) this.ink(...o.rim); for (const L of [outline, ...(o.holes || [])]) for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], n = unit([b[1] - a[1], a[0] - b[0], 0]), k = [[a, 1], [a, -1], [b, -1], [b, 1]].map(([p, s]) => this.vert([p[0], p[1], z(p[0], p[1]) + (s * thick) / 2], n, 0, 0)); this.quad(...k); } [this.c, this.m] = ink; return this;
  }
  /** Copy in an unpacked mesh from tools/sdf.mjs. parts: skeleton bone index -> joint index here. */
  baked(g, parts, ink) { const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, x = g.attributes.aExtra, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, first = this.n; for (let i = 0; i < p.count; i++) { const [r, m, pat, gl] = ink([x.getX(i), x.getY(i), x.getZ(i), x.getW(i)]); this.m = [r, m, pat, gl]; const a = parts[si.getX(i)] ?? 0, b = sw.getY(i) > 0 ? parts[si.getY(i)] ?? 0 : a; this.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], p.getX(i), p.getY(i) + p.getZ(i), [c.getX(i), c.getY(i), c.getZ(i)]); const k = this.bone.length; this.bone[k - 3] = a; this.bone[k - 2] = b; this.bone[k - 1] = sw.getY(i) / max(1e-3, sw.getX(i) + sw.getY(i)); } const I = g.index.array; for (let i = 0; i < I.length; i += 3) this.tri(first + I[i], first + I[i + 1], first + I[i + 2]); return this; }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n, a = (name, src, k) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(src), k)); a('position', this.pos, 3); a('normal', this.nor, 3); a('uv', this.uv, 2); a('color', this.col, 3); a('aMat', this.mat, 4);
    const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = this.bone[i * 3]; si[i * 4 + 1] = this.bone[i * 3 + 1]; const w = Math.round(this.bone[i * 3 + 2] * 255); sw[i * 4] = 255 - w; sw[i * 4 + 1] = w; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** Relief height in metres and the look of every pattern. */
const PATTERNS = /* glsl */`
  varying vec4 vMat; varying vec2 vLuv; varying vec3 vRP; uniform sampler2D uNoise, uAtlas;
  #ifndef USE_FOG
    uniform vec4 uWeather;
  #endif
  float relief(vec2 u, int p) {
    if (p == 1) return sin(u.x * 2300.0) * sin(u.y * 2300.0) * 0.00016 + texture2D(uNoise, u * 5.0).r * 0.0016;
    if (p == 2) return sin((u.x + u.y) * 2600.0) * 0.00012 + texture2D(uNoise, u * vec2(9.0, 3.0)).a * 0.0014;
    if (p == 3) return texture2D(uNoise, u * 9.0).r * 0.002 + texture2D(uNoise, u * 31.0).b * 0.0005;
    if (p == 6) return abs(sin(u.y * 230.0 + u.x * 260.0)) * 0.0022;
    if (p == 7) return texture2D(uNoise, u * 12.0).b * 0.0007;
    if (p == 8) return texture2D(uNoise, u * vec2(70.0, 3.0)).r * 0.0012;
    if (p == 9) return texture2D(uNoise, u * vec2(16.0, 6.0)).r * 0.003 + texture2D(uNoise, u * vec2(24.0, 7.0)).b * 0.0012;
    if (p == 11) return texture2D(uNoise, u * 1.3).r * 0.003;
    if (p == 12) return abs(sin(u.x * 1150.0)) * 0.0004 + sin(u.y * 1500.0) * 0.00012;
    if (p == 17) return -texture2D(uNoise, u * 17.0).g * 0.0005 + texture2D(uNoise, u * 6.0).r * 0.001;
    if (p == 18) return texture2D(uNoise, u * vec2(22.0, 1.6)).a * 0.0012;
    if (p == 20) return texture2D(uNoise, u * 8.0).r * 0.0016 - texture2D(uNoise, u * 33.0).g * 0.0009;
    return 0.0;
  }
  vec3 h33(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  /** Four channels of a cheap light chain chasing each other. */
  float bulbOn(float phase, float t) { return smoothstep(-0.1, 0.35, sin(6.2832 * (t * 0.42 - floor(phase * 4.0) * 0.25))); }
  float screenOn(float t) { float s = mod(t, 9.5); return smoothstep(0.0, 0.08, s) * smoothstep(3.6, 3.2, s); }
`;
const SURFACE = /* glsl */`#include <color_fragment>
  int pat = int(vMat.z + 0.5); vec2 u = vLuv, ux = dFdx(vLuv), uy = dFdy(vLuv); float px = max(length(ux), length(uy)), fine = 1.0 - smoothstep(0.0006, 0.0021, px), soak = max(uCoat.x, uWeather.y), soft = 0.0;
  vec4 big = texture2D(uNoise, vRP.xy * 2.3 + vRP.z * 1.7), mid = texture2D(uNoise, vRP.xy * 9.0 + vRP.zx * 6.0); vec3 col = diffuseColor.rgb, glow = vec3(0.0); float rough = vMat.x, metal = vMat.y;
  if (pat == 0) { col *= 0.86 + 0.28 * mid.r; rough += (mid.r - 0.5) * 0.25; }
  else if (pat == 1) { col *= (0.82 + 0.36 * big.r) * mix(1.0, 0.8 + 0.3 * sin(u.x * 2300.0) * sin(u.y * 2300.0), fine); soft = 1.0; }
  else if (pat == 2) { float w = sin((u.x + u.y) * 2600.0), wear = texture2D(uNoise, u * vec2(9.0, 3.0)).a; col *= mix(0.9, 0.62 + 0.75 * smoothstep(-0.4, 0.9, w), fine) * (0.7 + 0.6 * wear); soft = 0.7; }
  else if (pat == 3) { float r = smoothstep(0.42, 0.72, mid.r * 0.6 + big.r * 0.5 + (vMat.w - 0.5) * 0.7); vec3 iron = col * (0.7 + 0.5 * mid.b); col = mix(iron, mix(vec3(0.11, 0.042, 0.016), vec3(0.3, 0.12, 0.04), mid.a), r); metal *= 1.0 - r; rough = mix(rough + 0.15 * mid.b, 0.93, r); }
  else if (pat == 4) { vec4 t = texture2D(uAtlas, u); col = t.rgb * mix(0.8, 1.1, big.r); rough += 0.2 * mid.r; }
  else if (pat == 5) { vec2 w = u + (texture2D(uNoise, u * 6.0).rb - 0.5) * 0.03; float keep = texture2D(uNoise, w * vec2(3.4, 1.9)).r; vec2 g = abs(fract(u * 19.0) - 0.5); if (keep < 0.49 && min(g.x, g.y) > 0.05 + px * 6.0) discard; vec3 k = h33(floor(vec3(u * 7.0 + big.rg * 2.4, 1.0))); col = mix(mix(vec3(0.075, 0.09, 0.035), vec3(0.17, 0.125, 0.07), step(0.5, k.x)), vec3(0.028, 0.032, 0.02), step(0.74, k.y)) * (0.75 + 0.5 * mid.r); soft = 0.6; }
  else if (pat == 6) { float s = abs(sin(u.y * 230.0 + u.x * 260.0)); col *= mix(1.0, 0.45 + 0.7 * s, fine * 0.5 + 0.5) * (0.8 + 0.4 * mid.b); soft = 0.6; }
  else if (pat == 7) { col = mix(col, vec3(0.13, 0.11, 0.085), smoothstep(0.45, 0.85, big.r * 0.55 + mid.r * 0.5) * 0.4); }
  else if (pat == 8) { col *= 0.55 + 0.95 * texture2D(uNoise, u * vec2(70.0, 3.0)).r; }
  else if (pat == 9) { col *= (0.6 + 0.5 * texture2D(uNoise, u * vec2(16.0, 6.0)).r) * (0.7 + 0.6 * texture2D(uNoise, u * vec2(24.0, 7.0)).b); soft = 1.0; }
  else if (pat == 11) { rough += 0.12 * mid.r; col *= 0.93 + 0.14 * big.r; }
  else if (pat == 12) { col *= mix(0.85, 0.7 + 0.35 * abs(sin(u.x * 1150.0)), fine) * (0.85 + 0.25 * big.r); }
  else if (pat == 13) { vec2 q = u * 230.0; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - 0.5; float hole = smoothstep(0.33, 0.3, length(f)); if (px < 0.0022 && hole > 0.5) discard; col *= 0.8 + 0.3 * mid.r; }
  else if (pat == 14) { float chip = smoothstep(0.66, 0.7, mid.r * 0.5 + big.r * 0.3 + texture2D(uNoise, u * 23.0).b * 0.28 + vMat.w * 0.2); col = mix(col * (0.85 + 0.25 * big.r), vec3(0.16, 0.13, 0.11), chip); rough = mix(rough + 0.15 * mid.r, 0.75, chip); }
  else if (pat == 15) { vec4 t = texture2D(uAtlas, u); float on = max(screenOn(uClock.x + 4.0), 0.0); glow = t.rgb * t.rgb * (0.015 + 1.9 * on); col = vec3(0.01) + t.a * 0.0; rough = 0.06; }
  else if (pat == 16) { float on = bulbOn(vMat.w, uClock.x); glow = col * (0.1 + 7.0 * on); col = mix(col, col * 0.5 + 0.35 * on, 0.5); }
  else if (pat == 17) { col *= 0.65 + 0.6 * big.r; col = mix(col, col * 1.7, smoothstep(0.55, 0.85, mid.a) * 0.4); }
  else if (pat == 18) { float g = texture2D(uNoise, u * vec2(22.0, 1.6)).a; col *= 0.6 + 0.75 * g; }
  else if (pat == 19) { col *= 0.65 + 0.7 * mid.r; soft = 0.35; }
  else if (pat == 20) { float film = texture2D(uNoise, u * 6.0).r; col *= (0.72 + 0.45 * film) * (1.1 - 0.3 * texture2D(uNoise, u * 33.0).g); rough = mix(0.12, 0.36, smoothstep(0.35, 0.65, film)); soft = 0.2; }
  col *= 1.0 - 0.45 * soak * (1.0 - metal) * step(0.5, soft + float(pat == 6 || pat == 17 || pat == 18 || pat == 8)); rough = mix(rough, rough * 0.5, soak * 0.7);
  diffuseColor.rgb = col;`;

/** What the shader does with bulbs and the phone screen, for whoever needs to know how much light they give. */
export const bulbOn = (phase, t) => { const s = sin(2 * PI * (t * 0.42 - Math.floor(phase * 4) * 0.25)), k = min(1, max(0, (s + 0.1) / 0.45)); return k * k * (3 - 2 * k); };
export const screenOn = (t) => { const s = (t + 4) % 9.5; return s < 3.4 ? 1 : 0; };

const mats = new Map();
/** The one material every item shares. rig: uniforms from viewmodel/skin.js for the copy drawn in first person. */
export function lootMaterial(rig = null) {
  const key = rig ? 'rig' : 'world'; if (mats.has(key)) return mats.get(key); const v = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide }), U = { uNoise: { value: noiseTexture(G) }, uAtlas: { value: atlasTexture() }, ...(rig || { uEnvRot: { value: new THREE.Matrix3() }, uCoat: v(), uGlow: v(), uDisco: v() }) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); for (const k of ['uWeather', 'uClock', 'uSunCol', 'uSkyAmb', 'uGndAmb', 'uFogCol']) if (!s.uniforms[k]) s.uniforms[k] = G.u[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aMat; varying vec4 vMat; varying vec2 vLuv; varying vec3 vRP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vMat = aMat; vLuv = uv; vRP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${PATTERNS}\n${rig ? '#define RIG_BULBS' : ''}\n${RIG_GLSL}`).replace('#include <color_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.03, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { vec3 vp = -vViewPosition, dx = dFdx(vp), dy = dFdy(vp), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), h = relief(u, pat), k = 1.0 - smoothstep(0.0009, 0.004, px); normal = normalize(abs(det) * normal - sign(det) * k * ((relief(u + ux, pat) - h) * r1 + (relief(u + uy, pat) - h) * r2)); }`)
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n irradiance += rigLight(-vViewPosition, normal);')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n radiance += rigEnv(uEnvRot * inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix), material.roughness);')
      .replace('#include <opaque_fragment>', `{ float nv = 1.0 - abs(dot(normal, normalize(vViewPosition))); outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * soft * nv * nv * 0.9 + glow; }\n #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'loot-' + key; mats.set(key, m); return m;
}
