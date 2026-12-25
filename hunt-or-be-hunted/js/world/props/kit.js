// Geometry kit for props: boards, logs, tubes, turned and extruded shapes, cloth, all written into one vertex stream for the shared material.
// Metres, +Y up, models face -Z. Vertex layout: position, normal, uv (repeats of the layer), color (square-root albedo + occlusion),
// aMat (texture layer, roughness, metalness, 0..0.5 square root of lamp emission | 0.5..1 wind flex), aFx (instance tint, shelter from weather, grime, translucency).
import * as THREE from 'three';
import { RNG, clamp, noise2 } from '../../core/math.js';
import { L, TILE } from './surface.js';

const TAU = Math.PI * 2, IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const grow = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const v3 = { sub, cross, dot, norm, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) };
/** Hanging curve from a to b that dips `sag` metres in the middle. */
export const catenary = (a, b, sag, n = 12) => {
  const o = []; for (let i = 0; i <= n; i++) { const t = i / n, p = v3.mix(a, b, t); p[1] -= sag * 4 * t * (1 - t); o.push(p); } return o;
};
/** Smooth curve through points. */
export const curve = (pts, n = 6, closed = false) => {
  const o = [], N = pts.length, at = (i) => (closed ? pts[(i + N) % N] : pts[clamp(i, 0, N - 1)]);
  for (let i = 0; i < (closed ? N : N - 1); i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    o.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  if (!closed) o.push(pts[N - 1].slice()); return o;
};

export class Kit {
  /** hi = close-up detail. Builders check it and leave out what cannot be seen from afar. */
  constructor(hi = true, seed = 1) {
    this.hi = hi; this.r = new RNG(seed); this.nv = this.ni = 0; const n = 4096;
    this.P = new Float32Array(n * 3); this.N = new Int16Array(n * 4); this.U = new Float32Array(n * 2); this.C = new Uint8Array(n * 4); this.M = new Uint8Array(n * 4);
    this.F = new Uint8Array(n * 4); this.I = new Uint32Array(n * 6);
    this.t = IDENT; this.nm = IDENT; this.neg = false; this.jit = 0.1; this.use({ l: 'paint', c: [0.5, 0.5, 0.5] });
  }
  /** Twin kit for the see-through layer (nets, stickers, sprigs), standing in the frame that is current when you ask for it. */
  get cut() { const c = (this._cut ??= new Kit(this.hi, 9)); c.t = this.t; c.nm = this.nm; c.neg = this.neg; return c; }
  /** Pick a count by detail level. */
  n(near, far) { return this.hi ? near : far; }
  /**
   * Current surface. l layer name, c linear albedo, r roughness, m metalness, e lamp 0..1, flex 0..1 how much the wind moves it,
   * tint 1 = takes the instance colour, in 1 = under a roof (no snow or rain), g grime 0..1, tr translucency, s uv scale, j colour jitter per piece.
   */
  use(mat, over) {
    const m = over ? { ...mat, ...over } : mat; this.m = m; this.layer = L[m.l]; if (this.layer === undefined) throw new Error('no layer ' + m.l);
    const T = TILE[this.layer] || [1, 1], s = m.s ?? 1; this.su = s / T[0]; this.sv = s / T[1]; this.jit = m.j ?? 0.1;
    this._mat = [this.layer, clamp(m.r ?? 0.85) * 255, clamp(m.m ?? 0) * 255, m.flex ? 129 + clamp(m.flex) * 126 : Math.sqrt(clamp(m.e ?? 0)) * 127];
    this._fx = [clamp(m.tint ?? 0) * 255, clamp(m.in ?? 0) * 255, clamp(m.g ?? 0) * 255, clamp(m.tr ?? 0) * 255]; this._begin(); return this;
  }
  _begin() {
    const k = 1 + (this.r.next() - 0.5) * 2 * this.jit, c = this.m.c;
    this._c = [Math.sqrt(clamp(c[0] * k)) * 255, Math.sqrt(clamp(c[1] * k)) * 255, Math.sqrt(clamp(c[2] * k)) * 255]; this.ou = this.r.next(); this.ov = this.r.next();
  }

  /** Run fn in a child frame. rot = yaw, or [pitch, yaw, roll]; scale = number or [x, y, z] (negative mirrors). */
  at(pos, rot, fn, scale) {
    const keep = [this.t, this.nm, this.neg], [rx, ry, rz] = typeof rot === 'number' ? [0, rot, 0] : rot || [0, 0, 0];
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const m = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, sy * cx, -sx, cy * cx];
    if (scale !== undefined) { const s = typeof scale === 'number' ? [scale, scale, scale] : scale; for (let i = 0; i < 9; i++) m[i] *= s[(i / 3) | 0]; }
    const a = this.t, o = new Array(12);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * m[c * 3] + a[3 + r] * m[c * 3 + 1] + a[6 + r] * m[c * 3 + 2];
    for (let r = 0; r < 3; r++) o[9 + r] = a[r] * pos[0] + a[3 + r] * pos[1] + a[6 + r] * pos[2] + a[9 + r];
    this._set(o); fn(this); [this.t, this.nm, this.neg] = keep; return this;
  }
  _set(o) {
    this.t = o; const X = [o[0], o[1], o[2]], Y = [o[3], o[4], o[5]], Z = [o[6], o[7], o[8]], a = cross(Y, Z), b = cross(Z, X), c = cross(X, Y), d = dot(X, a);
    this.neg = d < 0; const s = d < 0 ? -1 : 1; this.nm = [...a, ...b, ...c].map((v) => v * s);
  }
  /** Build once as is and once mirrored left to right. */
  mirror(fn) { fn(1); return this.at([0, 0, 0], 0, () => fn(-1), [-1, 1, 1]); }

  // --- raw stream ---
  vert(x, y, z, nx, ny, nz, u, v, ao = 1) {
    const i = this.nv++;
    if (i * 3 + 3 > this.P.length) {
      const n = i * 2; this.P = grow(this.P, n * 3); this.N = grow(this.N, n * 4); this.U = grow(this.U, n * 2); this.C = grow(this.C, n * 4);
      this.M = grow(this.M, n * 4); this.F = grow(this.F, n * 4);
    }
    const t = this.t, m = this.nm; let X = m[0] * nx + m[3] * ny + m[6] * nz, Y = m[1] * nx + m[4] * ny + m[7] * nz, Z = m[2] * nx + m[5] * ny + m[8] * nz;
    const l = 32767 / (Math.hypot(X, Y, Z) || 1); const a = i * 3, b = i * 4, d = i * 2, c = this._c, q = this._mat, f = this._fx;
    this.P[a] = t[0] * x + t[3] * y + t[6] * z + t[9]; this.P[a + 1] = t[1] * x + t[4] * y + t[7] * z + t[10]; this.P[a + 2] = t[2] * x + t[5] * y + t[8] * z + t[11];
    this.N[b] = X * l; this.N[b + 1] = Y * l; this.N[b + 2] = Z * l; this.U[d] = u; this.U[d + 1] = v; this.C[b] = c[0]; this.C[b + 1] = c[1]; this.C[b + 2] = c[2];
    this.C[b + 3] = ao * 255; this.M[b] = q[0]; this.M[b + 1] = q[1]; this.M[b + 2] = q[2]; this.M[b + 3] = q[3]; this.F[b] = f[0]; this.F[b + 1] = f[1];
    this.F[b + 2] = f[2]; this.F[b + 3] = f[3]; return i;
  }
  tri(a, b, c) {
    const i = this.ni; if (i + 6 > this.I.length) this.I = grow(this.I, i * 2); this.I[i] = a; this.I[i + 1] = this.neg ? c : b; this.I[i + 2] = this.neg ? b : c;
    this.ni += 3;
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Lay uv in metres on the current layer. */
  uv(u, v) { return [u * this.su + this.ou, v * this.sv + this.ov]; }
  _swap(mat, fn) {
    const keep = [this.m, this.layer, this.su, this.sv, this._mat, this._fx, this._c, this.ou, this.ov, this.jit]; this.use({ ...this.m, ...mat }); fn();
    [this.m, this.layer, this.su, this.sv, this._mat, this._fx, this._c, this.ou, this.ov, this.jit] = keep;
  }

  // --- shapes ---
  /** Box centred on (x,y,z). bevel softens the edges; grain 'x'|'y'|'z' (default the longest side); ends: sawn end grain on the two short faces; skip: string of faces to leave out, e.g. '-y'. */
  box(x, y, z, w, h, d, { bevel = 0, grain, ends = false, skip = '', rot } = {}) {
    if (rot) return this.at([x, y, z], rot, () => this.box(0, 0, 0, w, h, d, { bevel, grain, ends, skip }));
    this._begin();
    const H = [w / 2, h / 2, d / 2], P = [x, y, z], g = grain ? 'xyz'.indexOf(grain) : w >= h && w >= d ? 0 : h >= d ? 1 : 2,
      b = this.hi ? Math.min(bevel, H[0] * 0.95, H[1] * 0.95, H[2] * 0.95) : 0, id = {};
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const name = (s < 0 ? '-' : '+') + 'xyz'[ax]; if (skip.includes(name)) continue;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, vA = a1 === g ? a1 : a2, uA = vA === a1 ? a2 : a1, isEnd = ends && ax === g; const n = [0, 0, 0]; n[ax] = s;
      const f = [];
      const put = () => {
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p = [0, 0, 0]; p[ax] = P[ax] + s * H[ax]; p[a1] = P[a1] + i * (H[a1] - b); p[a2] = P[a2] + j * (H[a2] - b);
          const U = isEnd ? [0.5 + (this.ou - 0.5) * 0.7 + (p[uA] - P[uA]) * 1.6, 0.5 + (this.ov - 0.5) * 0.7 + (p[vA] - P[vA]) * 1.6] : this.uv(p[uA] - P[uA],
            p[vA] - P[vA]);
          f.push(this.vert(p[0], p[1], p[2], n[0], n[1], n[2], U[0], U[1]));
        }
        if (s > 0) this.quad(f[0], f[1], f[2], f[3]); else this.quad(f[0], f[3], f[2], f[1]);
      };
      if (isEnd) this._swap({ l: 'end' }, put); else put(); id[name] = f;
    }
    if (b > 0) { // strips between neighbouring faces, then the eight corner triangles
      const V = (ax, s, sx, sy, sz) => {
        const S = [sx, sy, sz], a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, i = S[a1], j = S[a2], f = id[(s < 0 ? '-' : '+') + 'xyz'[ax]];
        return f[i < 0 ? (j < 0 ? 0 : 3) : j < 0 ? 1 : 2];
      };
      for (let c = 0; c < 3; c++) {
        const a = (c + 1) % 3, e = (c + 2) % 3;
        for (const sa of [-1, 1]) for (const se of [-1, 1]) {
          const S0 = [0, 0, 0], S1 = [0, 0, 0]; S0[c] = -1; S1[c] = 1; S0[a] = S1[a] = sa; S0[e] = S1[e] = se;
          const q = [V(a, sa, ...S0), V(e, se, ...S0), V(e, se, ...S1), V(a, sa, ...S1)];
          if (sa * se > 0) this.quad(q[0], q[1], q[2], q[3]); else this.quad(q[0], q[3], q[2], q[1]);
        }
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const q = [V(0, sx, sx, sy, sz), V(1, sy, sx, sy, sz), V(2, sz, sx, sy, sz)]; if (sx * sy * sz > 0) this.tri(q[0], q[1], q[2]); else this.tri(q[0], q[2], q[1]);
      }
    }
    return this;
  }
  /** Squared timber from a to b, w wide and h high. roll turns it about its own length. */
  beam(a, b, w, h, o = {}) {
    const d = sub(b, a), len = Math.hypot(...d), yaw = Math.atan2(-d[0], -d[2]), pitch = Math.asin(clamp(d[1] / (len || 1), -1, 1));
    return this.at(v3.mix(a, b, 0.5), [pitch, yaw, 0], () => this.at([0, 0, 0], [0, 0, o.roll || 0],
      () => this.box(0, 0, 0, w, h, len, { grain: 'z', ...o, rot: undefined })));
  }
  /** Rounded box (cushions, coolers, moulded plastic). rad = corner radius, seg = steps per corner. */
  rbox(x, y, z, w, h, d, rad, { seg = this.n(3, 1), puff = 0 } = {}) {
    this._begin(); const H = [w / 2, h / 2, d / 2]; rad = Math.min(rad, H[0], H[1], H[2]); const K = seg * 2 + 2;
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, base = this.nv;
      for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { // each half of the side carries its own corner arc
        const ang = (k) => (k <= seg ? -(1 - k / seg) : (k - seg - 1) / seg) * (Math.PI / 4), sg = (k) => (k <= seg ? -1 : 1), ti = Math.tan(ang(i)),
          tj = Math.tan(ang(j));
        const n = [0, 0, 0]; n[ax] = s; n[a1] = ti; n[a2] = tj;
        const N = norm(n), p = [x, y, z], puffK = puff ? 1 + puff * (1 - Math.abs(i / (K - 1) - 0.5) * 2) * (1 - Math.abs(j / (K - 1) - 0.5) * 2) : 1;
        p[ax] += (s * (H[ax] - rad) + N[ax] * rad) * puffK; p[a1] += sg(i) * (H[a1] - rad) + N[a1] * rad; p[a2] += sg(j) * (H[a2] - rad) + N[a2] * rad;
        const U = this.uv(p[a1], p[a2]); this.vert(p[0], p[1], p[2], N[0], N[1], N[2], U[0], U[1]); }
      for (let j = 0; j < K - 1; j++) for (let i = 0; i < K - 1; i++) {
        const a = base + j * K + i; if (s > 0) this.quad(a, a + 1, a + K + 1, a + K); else this.quad(a, a + K, a + K + 1, a + 1);
      } }
    return this;
  }
  /** Tube along points. r = number, or f(0..1). seg sides; cap 'flat' | 'end' (sawn wood) | 'round' | ''; squash [a,b] scales the cross-section. */
  tube(pts, r, { seg = this.n(8, 5), cap = 'flat', closed = false, squash, up = [0, 1, 0], ao } = {}) {
    this._begin(); const n = pts.length, R = typeof r === 'function' ? r : () => r; let len = 0, X = null;
    const rings = [], circ = R(0.5) * TAU, reps = Math.max(1, Math.round(circ * this.su)) || 1, su = circ * this.su < 0.6 ? circ * this.su : reps;
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], T = norm(sub(b, a));
      if (!X) { const u = Math.abs(dot(T, up)) > 0.95 ? [1, 0, 0] : up; X = norm(cross(u, T)); } else X = norm(sub(X, T.map((v) => v * dot(X, T))));
      const Y = cross(T, X); if (i) len += v3.dist(pts[i], pts[i - 1]);
      const k = R(n > 1 ? i / (n - 1) : 0), base = this.nv, p = pts[i];
      for (let j = 0; j <= seg; j++) {
        const an = (j / seg) * TAU, c = Math.cos(an), s = Math.sin(an), ca = squash ? c * squash[0] : c, sa = squash ? s * squash[1] : s, nx = squash ? c / squash[0] : c,
          ny = squash ? s / squash[1] : s;
        this.vert(p[0] + (X[0] * ca + Y[0] * sa) * k, p[1] + (X[1] * ca + Y[1] * sa) * k, p[2] + (X[2] * ca + Y[2] * sa) * k, X[0] * nx + Y[0] * ny,
          X[1] * nx + Y[1] * ny, X[2] * nx + Y[2] * ny, (j / seg) * su + this.ou, len * this.sv + this.ov, ao ? ao(i / (n - 1), an) : 1);
      }
      rings.push([base, T, X, Y, k, p]);
    }
    for (let i = 0; i < n - (closed ? 0 : 1); i++) {
      const a = rings[i][0], b = rings[(i + 1) % n][0]; for (let j = 0; j < seg; j++) this.quad(a + j, a + j + 1, b + j + 1, b + j);
    }
    if (!closed && cap) for (const e of [0, n - 1]) { const [, T, Xe, Y, k, p] = rings[e], s = e ? 1 : -1; if (k < 1e-4) continue;
      const disc = () => {
        const N = T.map((v) => v * s), end = cap === 'end', dome = cap === 'round' ? k * 0.6 : 0,
          uv = (a, q) => (end ? [0.5 + Math.cos(a) * 0.5 * q, 0.5 + Math.sin(a) * 0.5 * q] : this.uv(Math.cos(a) * k * q, Math.sin(a) * k * q));
        const c = this.vert(p[0] + N[0] * dome, p[1] + N[1] * dome, p[2] + N[2] * dome, ...N, ...uv(0, 0)); const b = this.nv;
        for (let j = 0; j <= seg; j++) {
          const an = (j / seg) * TAU, ca = Math.cos(an) * (squash?.[0] ?? 1), sa = Math.sin(an) * (squash?.[1] ?? 1),
            d = [Xe[0] * ca + Y[0] * sa, Xe[1] * ca + Y[1] * sa, Xe[2] * ca + Y[2] * sa];
          this.vert(p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k, N[0] + (dome ? d[0] : 0), N[1] + (dome ? d[1] : 0), N[2] + (dome ? d[2] : 0), ...uv(an, 1));
        }
        for (let j = 0; j < seg; j++) if (s > 0) this.tri(c, b + j, b + j + 1); else this.tri(c, b + j + 1, b + j);
      };
      if (cap === 'end') this._swap({ l: 'end' }, disc); else disc(); }
    return this;
  }
  /** Straight round bar. */
  cyl(a, b, r0, r1 = r0, o = {}) { return this.tube([a, b], (t) => r0 + (r1 - r0) * t, { seg: this.n(12, 6), ...o }); }
  /** Turned shape: profile [[radius, height], ...] from bottom to top, spun about +Y at pos. Corners sharper than ~38 degrees stay crisp. */
  lathe(prof, { seg = this.n(18, 8), at = [0, 0, 0], rot, arc = TAU } = {}) {
    if (rot) return this.at(at, rot, () => this.lathe(prof, { seg, arc })); this._begin(); const dirs = [];
    for (let i = 0; i < prof.length - 1; i++) {
      const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; dirs.push([dy / l, -dr / l]);
    }
    let len = 0;
    for (let i = 0; i < prof.length - 1; i++) {
      const d = dirs[i], mix = (e) => (e && e[0] * d[0] + e[1] * d[1] > 0.79 ? [e[0] + d[0], e[1] + d[1]] : d), n0 = mix(dirs[i - 1]), n1 = mix(dirs[i + 1]),
        sl = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]), base = this.nv, rr = Math.max(prof[i][0], prof[i + 1][0]);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * arc, c = Math.cos(a), s = Math.sin(a), u = a * rr * this.su + this.ou;
        this.vert(at[0] + c * prof[i][0], at[1] + prof[i][1], at[2] - s * prof[i][0], n0[0] * c, n0[1], -n0[0] * s, u, len * this.sv + this.ov);
        this.vert(at[0] + c * prof[i + 1][0], at[1] + prof[i + 1][1], at[2] - s * prof[i + 1][0], n1[0] * c, n1[1], -n1[0] * s, u, (len + sl) * this.sv + this.ov);
      }
      len += sl;
      for (let j = 0; j < seg; j++) { const a = base + j * 2; if (prof[i][0] > 1e-5) this.tri(a, a + 2, a + 3); if (prof[i + 1][0] > 1e-5) this.tri(a, a + 3, a + 1); }
    }
    return this;
  }
  /** Ellipsoid. */
  ball(x, y, z, r, { seg = this.n(14, 8), rings = this.n(9, 5), from = 0, to = Math.PI, rot } = {}) {
    if (rot) return this.at([x, y, z], rot, () => this.ball(0, 0, 0, r, { seg, rings, from, to })); this._begin();
    const [a, b, c] = typeof r === 'number' ? [r, r, r] : r, base = this.nv;
    for (let i = 0; i <= rings; i++) {
      const p = from + ((to - from) * i) / rings, sp = Math.sin(p), cp = Math.cos(p);
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * TAU, nx = sp * Math.cos(t), nz = -sp * Math.sin(t);
        this.vert(x + a * nx, y + b * cp, z + c * nz, nx / a, cp / b, nz / c, t * a * this.su + this.ou, p * b * this.sv + this.ov);
      }
    }
    const W = seg + 1;
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const q = base + i * W + j; if (i || from > 0) this.tri(q, q + W + 1, q + 1); if (i < rings - 1 || to < Math.PI) this.tri(q, q + W, q + W + 1);
    }
    return this;
  }
  /** Surface patch: fn(u, v) -> [x,y,z], normals worked out from the grid. two = thickness of a second, inner skin (0 = one side only). uv in metres comes from edge lengths. */
  grid(nu, nv, fn, { two = 0, flip = false, wrap = false, uvScale = [1, 1], ao, inner, uv } = {}) {
    this._begin(); const W = nu + 1, Q = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) Q.push(fn(i / nu, j / nv)); const at = (i, j) => Q[j * W + i];
    const ul = new Float32Array(W), vl = new Float32Array(nv + 1); const mj = nv >> 1, mi = nu >> 1;
    for (let i = 1; i <= nu; i++) ul[i] = ul[i - 1] + v3.dist(at(i, mj), at(i - 1, mj));
    for (let j = 1; j <= nv; j++) vl[j] = vl[j - 1] + v3.dist(at(mi, j), at(mi, j - 1));
    const NN = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = at(wrap && i === nu ? 1 : Math.min(nu, i + 1), j), b = at(wrap && i === 0 ? nu - 1 : Math.max(0, i - 1), j), c = at(i, Math.min(nv, j + 1)),
        d = at(i, Math.max(0, j - 1));
      let n = cross(sub(a, b), sub(c, d));
      if (Math.hypot(...n) < 1e-9) {
        const j2 = clamp(j + (j < nv / 2 ? 1 : -1), 0, nv); n = cross(sub(at(Math.min(nu, i + 1), j2), at(Math.max(0, i - 1), j2)), sub(c, d));
      }
      n = norm(n); NN.push(flip ? n.map((q) => -q) : n);
    }
    for (let side = 0; side < (two || inner ? 2 : 1); side++) {
      const base = this.nv, s = side ? -1 : 1, run = () => {
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const p = at(i, j), n = NN[j * W + i], k = side ? two : 0;
          this.vert(p[0] - n[0] * k, p[1] - n[1] * k, p[2] - n[2] * k, n[0] * s, n[1] * s, n[2] * s,
            ...(uv ? uv(i / nu, j / nv) : [ul[i] * this.su * uvScale[0] + this.ou, vl[j] * this.sv * uvScale[1] + this.ov]), ao ? ao(i / nu, j / nv, side) : 1);
        }
      };
      if (side && inner) this._swap(inner, run); else run();
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * W + i; if ((side === 1) !== flip) this.quad(a, a + W, a + W + 1, a + 1); else this.quad(a, a + 1, a + W + 1, a + W);
      }
    }
    return this;
  }
  /** A grid wearing a picture from the sign layers: quilts, flags. */
  drape([l, x, y, w, h], nu, nv, fn, o) {
    this._swap({ l, c: this.m.c, j: 0 }, () => this.grid(nu, nv, fn, { ...o, uv: (u, v) => [(x + 1 + u * (w - 2)) / 512, 1 - (y + 1 + (1 - v) * (h - 2)) / 512] }));
    return this;
  }
  /** Striped cloth: the same patch cut into n bands along u (or v), each in its own material so the edges stay sharp. */
  bands(n, axis, nu, nv, fn, mats, o) {
    for (let i = 0; i < n; i++) {
      this.use(mats[i % mats.length]); const f = (t) => (i + t) / n; this.grid(nu, nv, axis === 'u' ? (u, v) => fn(f(u), v) : (u, v) => fn(u, f(v)), o);
    }
    return this;
  }
  /** Flat outline [[x,y],...] (counter-clockwise) pushed out to depth d along Z, centred. bevel rounds the rim. */
  extrude(poly, d, { holes = [], bevel = 0, uv, faces = 'fbs' } = {}) {
    this._begin(); if (THREE.ShapeUtils.area(poly.map(([x, y]) => new THREE.Vector2(x, y))) < 0) poly = poly.slice().reverse();
    const inset = (P, k) => P.map((p, i) => {
      const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length], e1 = norm([p[0] - a[0], p[1] - a[1], 0]), e2 = norm([b[0] - p[0], b[1] - p[1], 0]);
      let n = [-(e1[1] + e2[1]), e1[0] + e2[0]]; const l = Math.hypot(...n) || 1, c = Math.max(0.35, Math.sqrt((1 + e1[0] * e2[0] + e1[1] * e2[1]) / 2));
      return [p[0] + (n[0] / l) * (k / c), p[1] + (n[1] / l) * (k / c)];
    });
    const b = this.hi ? bevel : 0, cap = b ? inset(poly, b) : poly, V = cap.map(([x, y]) => new THREE.Vector2(x, y)),
      Hs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y))), T = THREE.ShapeUtils.triangulateShape(V, Hs), all = [...cap, ...holes.flat()];
    const UV = uv || ((x, y) => this.uv(x, y));
    for (const s of [1, -1]) {
      if (!faces.includes(s > 0 ? 'b' : 'f')) continue; const base = this.nv; for (const [x, y] of all) this.vert(x, y, (s * d) / 2, 0, 0, s, ...UV(x, y, s));
      for (const [p, q, r] of T) if (s > 0) this.tri(base + p, base + q, base + r); else this.tri(base + p, base + r, base + q);
    }
    if (faces.includes('s'))
      for (const [P, dir] of [[poly, 1], ...holes.map((h) => [h, THREE.ShapeUtils.area(h.map(([x, y]) => new THREE.Vector2(x, y))) > 0 ? -1 : 1])]) {
      const rows = b && P === poly ? [[-d / 2, cap, -0.7], [-d / 2 + b, P, 0], [d / 2 - b, P, 0], [d / 2, cap, 0.7]] : [[-d / 2, P, 0], [d / 2, P, 0]]; let run = 0;
      const m = P.length;
      const en = P.map((p, i) => { const q = P[(i + 1) % m]; return norm([(q[1] - p[1]) * dir, -(q[0] - p[0]) * dir, 0]); });
      for (let i = 0; i < m; i++) {
        const q = P[(i + 1) % m], n = en[i], pn = en[(i - 1 + m) % m], nn = en[(i + 1) % m], n0 = dot(n, pn) > 0.72 ? norm([n[0] + pn[0], n[1] + pn[1], 0]) : n,
          n1 = dot(n, nn) > 0.72 ? norm([n[0] + nn[0], n[1] + nn[1], 0]) : n, l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), base = this.nv;
        for (const [z, C, nz] of rows) {
          const A = C[i], B = C[(i + 1) % m]; this.vert(A[0], A[1], z, n0[0], n0[1], nz, z * this.su + this.ou, run * this.sv + this.ov);
          this.vert(B[0], B[1], z, n1[0], n1[1], nz, z * this.su + this.ou, (run + l) * this.sv + this.ov);
        }
        run += l;
        for (let r = 0; r < rows.length - 1; r++) { const a = base + r * 2; if (dir > 0) this.quad(a, a + 1, a + 3, a + 2); else this.quad(a, a + 2, a + 3, a + 1); }
      }
    }
    return this;
  }
  /** Any polygon mesh. pts [[x,y,z]], faces [[i,j,k,...]] counter-clockwise from outside. Edges sharper than `crease` degrees stay hard. uv(p, faceNormal) in metres. */
  poly(pts, faces, { crease = 38, uv } = {}) {
    this._begin();
    const cosC = Math.cos((crease * Math.PI) / 180), key = pts.map((p) => `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)}`),
      by = new Map(), fn = faces.map((f) => {
      let n = [0, 0, 0];
      for (let i = 0; i < f.length; i++) {
        const a = pts[f[i]], b = pts[f[(i + 1) % f.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
      }
      return [n, norm(n)];
    });
    faces.forEach((f, i) => f.forEach((v) => { let l = by.get(key[v]); if (!l) by.set(key[v], (l = [])); l.push(i); })); const seen = new Map();
    faces.forEach((f, fi) => {
      const N = fn[fi][1]; if (!(Math.hypot(...fn[fi][0]) > 1e-10)) return;
      const ids = f.map((v) => {
        let n = [0, 0, 0]; for (const j of by.get(key[v])) if (dot(fn[j][1], N) > cosC) for (let k = 0; k < 3; k++) n[k] += fn[j][0][k]; n = norm(n);
        const p = pts[v], a = Math.abs(N[0]) > Math.abs(N[1]) ? (Math.abs(N[0]) > Math.abs(N[2]) ? 0 : 2) : Math.abs(N[1]) > Math.abs(N[2]) ? 1 : 2,
          U = uv ? uv(p, N) : a === 0 ? [p[2], p[1]] : a === 1 ? [p[0], p[2]] : [p[0], p[1]],
          h = `${key[v]}|${n.map((q) => Math.round(q * 200))}|${uv ? U.map((q) => Math.round(q * 1000)) : a}`;
        let id = seen.get(h); if (id === undefined) { const W = this.uv(U[0], U[1]); seen.set(h, (id = this.vert(p[0], p[1], p[2], n[0], n[1], n[2], W[0], W[1]))); }
        return id;
      });
      for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0], ids[i], ids[i + 1]);
    });
    return this;
  }
  /** Boulder: a lumpy, slightly faceted ball. */
  rock(x, y, z, r, seed = 1, lump = 0.16) {
    const [a, b, c] = typeof r === 'number' ? [r, r, r] : r, n = this.n(4, 2), pts = [], faces = []; let id = 0;
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const base = id;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const q = [0, 0, 0]; q[ax] = s; q[(ax + 1) % 3] = Math.tan(((i / n) * 2 - 1) * 0.785); q[(ax + 2) % 3] = Math.tan(((j / n) * 2 - 1) * 0.785);
        const d = norm(q), e = 1 + lump * (noise2(d[0] * 1.7 + seed * 7.1 + d[2],
          d[1] * 1.7 + seed * 3.3 - d[2]) + 0.45 * noise2(d[0] * 4.1 - seed, d[1] * 3.7 + d[2] * 3.9)), f = Math.max(-0.72, d[1]);
        pts.push([x + d[0] * a * e, y + f * b * e, z + d[2] * c * e]); id++;
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const q = base + j * (n + 1) + i; faces.push(s > 0 ? [q, q + 1, q + n + 2, q + n + 1] : [q, q + n + 1, q + n + 2, q + 1]);
      }
    }
    return this.poly(pts, faces, { crease: 46 });
  }
  /** Flat picture from the sign layers on a quad (or any outline) facing +Z in the current frame. rect from signs.js: [layer, x, y, w, h] in 512ths. */
  picture(rect, w, h, { outline, two = false } = {}) {
    const [l, x, y, rw, rh] = rect, pts = outline || [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], e = 0.75;
    const map = (px, py) => [(x + e + (px / w + 0.5) * (rw - 2 * e)) / 512, 1 - (y + e + (0.5 - py / h) * (rh - 2 * e)) / 512];
    this._swap({ l, c: this.m.c, j: 0 }, () => {
      for (const s of two ? [1, -1] : [1]) {
        const base = this.nv; for (const [px, py] of pts) this.vert(px, py, 0, 0, 0, s, ...map(px, py));
        for (let i = 1; i < pts.length - 1; i++) if (s > 0) this.tri(base, base + i, base + i + 1); else this.tri(base, base + i + 1, base + i);
      }
    });
    return this;
  }

  // --- finishing ---
  /** Recolour vertices from index `from` on (up to `to`): fn(x, y, z, nx, ny, nz, set) with set = {c:[r,g,b] linear, g grime, ao, tint, e lamp, all 0..1}. */
  paint(from, fn, to = this.nv) {
    const o = { c: [0, 0, 0], g: 0, ao: 1, tint: 0, e: 0 };
    for (let i = from; i < to; i++) {
      const b = i * 4, a = i * 3; for (let k = 0; k < 3; k++) o.c[k] = (this.C[b + k] / 255) ** 2; o.g = this.F[b + 2] / 255; o.ao = this.C[b + 3] / 255;
      o.tint = this.F[b] / 255; const still = this.M[b + 3] < 128; o.e = still ? (this.M[b + 3] / 127) ** 2 : 0;
      fn(this.P[a], this.P[a + 1], this.P[a + 2], this.N[b] / 32767, this.N[b + 1] / 32767, this.N[b + 2] / 32767, o);
      for (let k = 0; k < 3; k++) this.C[b + k] = Math.sqrt(clamp(o.c[k])) * 255; this.F[b + 2] = clamp(o.g) * 255; this.C[b + 3] = clamp(o.ao) * 255;
      this.F[b] = clamp(o.tint) * 255; if (still) this.M[b + 3] = Math.round(Math.sqrt(clamp(o.e)) * 127);
    }
    return this;
  }
  /** Push vertices around from index `from` on: fn(p) edits [x, y, z] in place. For lean, sag and rot. */
  warp(from, fn) {
    const p = [0, 0, 0];
    for (let i = from * 3; i < this.nv * 3; i += 3) {
      p[0] = this.P[i]; p[1] = this.P[i + 1]; p[2] = this.P[i + 2]; fn(p); this.P[i] = p[0]; this.P[i + 1] = p[1]; this.P[i + 2] = p[2];
    }
    return this;
  }
  /** Occlusion from a coarse voxel copy of the shape itself (and the ground under it), written into the vertices, a thousand or so at a time. */
  *bake({ cell, ground = true, k = 0.9, reach = 5 } = {}) {
    const { P, N, C, I, nv, ni } = this; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) { const v = P[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    const ext = hi.map((h, a) => h - lo[a]); cell ??= clamp(Math.max(...ext) / 40, 0.03, 0.3);
    while ((ext[0] / cell + 3) * (ext[1] / cell + 3) * (ext[2] / cell + 3) > 600000) cell *= 1.25;
    const nx = Math.ceil(ext[0] / cell) + 2, ny = Math.ceil(ext[1] / cell) + 2, nz = Math.ceil(ext[2] / cell) + 2, ox = lo[0] - cell, oy = lo[1] - cell,
      oz = lo[2] - cell, occ = new Uint8Array(nx * ny * nz), ic = 1 / cell;
    for (let t = 0; t < ni; t += 3) {
      if (t % 6000 === 5997) yield;
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a],
        wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2], n = Math.min(60, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz)) * ic * 1.3));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n;
        occ[(((P[a] + ux * u + wx * v - ox) * ic) | 0) + nx * ((((P[a + 1] + uy * u + wy * v - oy) * ic) | 0) + ny * (((P[a + 2] + uz * u + wz * v - oz) * ic) | 0))] = 1;
      }
    }
    yield; const D = DIRS, gy = ground ? 0.0 : -1e9;
    for (let i = 0; i < nv; i++) {
      if (i % 700 === 699) yield;
      const a = i * 3, b = i * 4, qx = N[b] / 32767, qy = N[b + 1] / 32767, qz = N[b + 2] / 32767, px = P[a] + qx * cell * 1.05, py = P[a + 1] + qy * cell * 1.05,
        pz = P[a + 2] + qz * cell * 1.05;
      let o = 0, w = 0;
      for (let d = 0; d < D.length; d += 3) {
        const dt = D[d] * qx + D[d + 1] * qy + D[d + 2] * qz; if (dt < 0.12) continue; w += dt;
        for (let s = 1; s <= reach; s++) {
          const l = (s + (s > 2 ? (s - 2) * 0.6 : 0)) * cell, y = py + D[d + 1] * l; if (y < gy) { o += dt * 0.75 * (1 - (s - 1) / (reach + 2)); break; }
          const X = ((px + D[d] * l - ox) * ic) | 0, Y = ((y - oy) * ic) | 0, Z = ((pz + D[d + 2] * l - oz) * ic) | 0;
          if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) { if (ground && D[d + 1] < 0) continue; break; }
          if (occ[X + nx * (Y + ny * Z)]) { o += dt * (1 - (s - 1) / (reach + 1)); break; }
        }
      }
      C[b + 3] = C[b + 3] * (1 - k * Math.min(1, (o / (w || 1)) * 1.15));
    }
    if (!this.hi && ground && lo[1] < 0.3) this.shade = shade({ lo, hi, ext, cell, ic, nx, ny, nz, ox, oy, oz, occ });
  }
  get tris() { return this.ni / 3; }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.nv; g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(this.M.slice(0, n * 4), 4, true)); g.setAttribute('aFx', new THREE.BufferAttribute(this.F.slice(0, n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(this.I.slice(0, this.ni), 1)); g.computeBoundingBox(); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    // the tip of a bow has no direction of its own, and a normal of length zero is a white hole in the picture: such points face away from the middle
    const N = g.attributes.normal.array, P = this.P, m = g.boundingSphere.center;
    for (let i = 0; i < n; i++) if (Math.abs(N[i * 4]) + Math.abs(N[i * 4 + 1]) + Math.abs(N[i * 4 + 2]) < 600)
      norm([P[i * 3] - m.x, P[i * 3 + 1] - m.y, P[i * 3 + 2] - m.z]).forEach((v, a) => { N[i * 4 + a] = v * 32767; });
    return g;
  }
}
/**
 * How much of the sky the ground around a thing loses to it: n x m samples s metres apart (0..255), centred on its footprint (centre cx, cz, half sizes bx, bz).
 * Null when it would hardly show.
 */
function shade({ lo, hi, ext, cell, ic, nx, ny, nz, ox, oy, oz, occ }) {
  const [w, h, d] = ext, rim = clamp(h * 0.4, 0.1, 1.1), s = Math.max((Math.max(w, d) + 2 * rim) / 12, 0.08), n = Math.ceil((w + 2 * rim) / s) + 1,
    m = Math.ceil((d + 2 * rim) / s) + 1, x0 = -((n - 1) * s) / 2, z0 = -((m - 1) * s) / 2, cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, a = new Uint8Array(n * m),
    far = Math.hypot(w, h, d) + rim * 2;
  let most = 0;
  if (Math.max(w, d) < 0.24) return null;
  const tall = new Uint8Array(nx * nz);
  for (let Z = 0; Z < nz; Z++) for (let Y = Math.max(0, Math.ceil((0.1 - oy) * ic)); Y < ny; Y++) for (let X = 0; X < nx; X++) if (occ[X + nx * (Y + ny * Z)])
    tall[X + nx * Z] = 1; // ashes and rugs hide nothing
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const px = cx + x0 + i * s, pz = cz + z0 + j * s; let o = 0, all = 0;
    for (const [x, y, z] of SKY) {
      all += y;
      for (let l = cell * 0.5; l < far; l += cell) {
        const Y = 0.03 + y * l; if (Y > hi[1]) break; const X = ((px + x * l - ox) * ic) | 0, Z = ((pz + z * l - oz) * ic) | 0;
        if (X < 0 || Z < 0 || X >= nx || Z >= nz || Y < oy) continue; if (occ[X + nx * ((((Y - oy) * ic) | 0) + ny * Z)] && tall[X + nx * Z]) { o += y; break; }
      }
    }
    const edge = Math.min(i, n - 1 - i, j, m - 1 - j) * s, v = (o / all) * 0.92 * clamp(edge / (rim * 0.8)); a[j * n + i] = Math.round(v * 255); most = Math.max(most, v);
  }
  return most > 0.2 ? { n, m, s, x0, z0, cx, cz, bx: w / 2, bz: d / 2, a } : null;
}
/** Eighteen ways up. */
const SKY = [0.18, 0.5, 0.85].flatMap((y, j) => [...Array([8, 7, 3][j])].map((_, i, l) => {
  const a = ((i + j * 0.4) / l.length) * TAU, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r];
}));
/** Twenty-six directions, enough for soft contact shade. */
const DIRS = (() => {
  const o = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) o.push(...norm([x, y, z]));
  return new Float32Array(o);
})();
