// Every plant, log and boulder is a list of quads kept in one float texture. The vertex shader looks its corners up by gl_VertexID, so any mix of
// species and detail levels can share one instanced draw call. Two texels per corner:
//   0  x y z  uv(12+12 bits)
//   1  normal(octahedral 12+12)  ao,hue,extra(8+8+8)  branch sway,flutter,phase(8+8+8)  kind
import * as THREE from 'three';
import { clamp, lerp, TAU } from '../../core/math.js';
import { tileUV } from './atlas.js';
import { BARK_TILE } from './bark.js';

const STORE_W = 1024;
/** What the fragment shader should do with a quad: 0-7 bark layers (see bark.js), then these. Foliage kinds pick their colours in material.js. */
export const KIND = {
  rock: 8, paint: 9, spruce: 16, black: 17, pine: 18, birch: 19, aspen: 20, apple: 21, fern: 22, willow: 23, berry: 24, shrub: 25, reed: 26, fireweed: 27,
  lily: 28, flower: 29, twig: 30, beard: 31, bunch: 32, pondweed: 33, grass: 34, cinder: 35,
};

const p12 = (a, b) => Math.round(clamp(a) * 4095) * 4096 + Math.round(clamp(b) * 4095),
  p8 = (a, b, c) => Math.round(clamp(a) * 255) * 65536 + Math.round(clamp(b) * 255) * 256 + Math.round(clamp(c) * 255);
const oct = (x, y, z) => {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s, v = z / s;
  if (y < 0) {
    const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1);
    u = a;
    v = b;
  }
  return p12(u * 0.5 + 0.5, v * 0.5 + 0.5);
};
export const V = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  dir: (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
};
const { add, cross, norm } = V;

export class Mesher {
  constructor() {
    this.data = new Float32Array(1 << 21);
    this.n = 0;
    this.ao = 1;
    this.hue = 0.5;
    this.ex = 0;
    this.phase = 0;
    this.center = null;
  }
  begin() {
    this.start = this.n;
  }
  end() {
    return { off: this.start, n: this.n - this.start };
  }
  /** One corner. */
  _v(k, p, n, u, v, ao, bw, fl, kind) {
    const d = this.data, o = (this.n * 4 + k) * 8;
    d[o] = p[0];
    d[o + 1] = p[1];
    d[o + 2] = p[2];
    d[o + 3] = p12(u, v);
    d[o + 4] = oct(n[0], n[1], n[2]);
    d[o + 5] = p8(ao * this.ao, this.hue, this.ex);
    d[o + 6] = p8(bw, fl, this.phase);
    d[o + 7] = kind;
  }
  _room() {
    if ((this.n + 1) * 32 > this.data.length) {
      const b = new Float32Array(this.data.length * 2);
      b.set(this.data);
      this.data = b;
    }
  }
  /** Corners a,b at one end and c,d at the other. uv = [ua,va, ub,vb, uc,vc, ud,vd]; ao, bw, fl may be a number or one value per corner. */
  quad(a, b, c, d, na, nb, nc, nd, uv, kind, ao = 1, bw = 0, fl = 0) {
    this._room();
    const P = [a, b, c, d], N = [na, nb, nc, nd];
    for (let k = 0; k < 4; k++) this._v(k, P[k], N[k], uv[k * 2], uv[k * 2 + 1], ao.length ? ao[k] : ao, bw.length ? bw[k] : bw, fl.length ? fl[k] : fl, kind);
    this.n++;
  }
  /** Round tube through pts with radii rr. Bark repeats `rep` times round it (0 = as often as fits), v0 = metres of bark already used. flare = root swelling. */
  tube(pts, rr, sides, kind, { rep = 0, v0 = 0, flare = 0, lobes = 5, bw0 = 0, bw1 = 0, ao0 = 1, ao1 = 1, ao = null, twist = 0, jag = null } = {}) {
    const tile = BARK_TILE[kind] || 0.5;
    if (!rep) rep = Math.max(1, Math.min(7, Math.round((TAU * rr[0]) / tile)));
    let up = Math.abs(pts[1][1] - pts[0][1]) > 0.7 * V.len(add(pts[1], pts[0], -1)) ? [1, 0, 0] : [0, 1, 0], v = v0 / (2 * tile);
    const rings = [];
    const m = pts.length;
    for (let i = 0; i < m; i++) {
      const t = norm(add(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)], -1));
      const sx = norm(cross(up, t)), sy = cross(t, sx);
      up = sy;
      if (i) v += V.len(add(pts[i], pts[i - 1], -1)) / (2 * tile);
      const ring = [], f = i / (m - 1);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * TAU + twist, c = Math.cos(a), q = Math.sin(a);
        let r = rr[i];
        if (flare) {
          const y = Math.max(0, pts[i][1]);
          r *= 1 + flare * Math.exp(-y * 3.4) * (0.35 + 0.65 * Math.max(0, Math.cos(a * lobes + twist * 3)) ** 1.5) + flare * 0.35 * Math.exp(-y * 1.1);
        }
        const n = norm([sx[0] * c + sy[0] * q, sx[1] * c + sy[1] * q, sx[2] * c + sy[2] * q]);
        let p = add(pts[i], n, r);
        if (jag && i === m - 1) p = add(p, t, jag[s % sides]);
        ring.push([p, n, ((s / sides) * rep) / 8, v / 32]);
      }
      rings.push([ring, ao ? ao[i] : lerp(ao0, ao1, f), lerp(bw0, bw1, f)]);
    }
    for (let i = 0; i < m - 1; i++)
      for (let s = 0; s < sides; s++) {
        const A = rings[i][0][s], B = rings[i][0][s + 1], C = rings[i + 1][0][s], D = rings[i + 1][0][s + 1];
        this.quad(
          A[0],
          B[0],
          C[0],
          D[0],
          A[1],
          B[1],
          C[1],
          D[1],
          [A[2], A[3], B[2], B[3], C[2], C[3], D[2], D[3]],
          kind,
          [rings[i][1], rings[i][1], rings[i + 1][1], rings[i + 1][1]],
          [rings[i][2], rings[i][2], rings[i + 1][2], rings[i + 1][2]],
        );
      }
    return rings[m - 1][0].map((q) => q[0]);
  }
  /** Closes a tube end with split wood. */
  cap(ring, n, kind = 7, depth = 0) {
    const m = ring.length - 1;
    let c = [0, 0, 0];
    for (let i = 0; i < m; i++) c = add(c, ring[i], 1 / m);
    c = add(c, n, depth);
    for (let i = 0; i < m; i += 2) {
      const a = ring[i], b = ring[i + 1], e = ring[Math.min(m, i + 2)];
      this.quad(b, a, e, c, n, n, n, n, [0.02, 0.01, 0.03, 0.012, 0.03, 0.01, 0.02, 0.02], kind, [0.8, 0.8, 0.8, 0.55]);
    }
  }
  /** Flat card: root at p, `along` = its length vector, `side` = half-width vector. The tile's root edge is its bottom (or its left if lie = true). */
  card(
    tile,
    p,
    along,
    side,
    n,
    kind,
    { ao0 = 0.6, ao1 = 1, bw0 = 0, bw1 = 0.4, fl = 0, lie = false, flip = false, segs = 1, bend = 0, bulge = 0, hang = false } = {},
  ) {
    let [u0, v0, u1, v1] = tileUV(tile);
    if (flip) {
      if (lie) [v0, v1] = [v1, v0];
      else [u0, u1] = [u1, u0];
    }
    const L = V.len(along), T0 = norm(along);
    let c = p, T = T0;
    const sn = norm(side), up = norm(cross(sn, T0));
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, nn = norm(add(n, T, bulge * (t - 0.5))), l = add(c, side, -1), r = add(c, side), s = hang ? 1 - t : t,
        uv = lie ? [lerp(u0, u1, s), v0, lerp(u0, u1, s), v1] : [u0, lerp(v0, v1, s), u1, lerp(v0, v1, s)],
        cur = [l, r, norm(add(nn, sn, -0.3)), norm(add(nn, sn, 0.3)), uv, lerp(ao0, ao1, t), lerp(bw0, bw1, t)];
      if (prev)
        this.quad(
          prev[0],
          prev[1],
          cur[0],
          cur[1],
          prev[2],
          prev[3],
          cur[2],
          cur[3],
          [...prev[4], ...cur[4]],
          kind,
          [prev[5], prev[5], cur[5], cur[5]],
          [prev[6], prev[6], cur[6], cur[6]],
          [fl * 0.4, fl * 0.4, fl, fl],
        );
      prev = cur;
      const a = bend * (t + 0.5 / segs);
      T = norm(add([T0[0] * Math.cos(a), T0[1] * Math.cos(a), T0[2] * Math.cos(a)], up, Math.sin(a)));
      c = add(c, T, L / segs);
    }
  }
  /** Spray lying along a curved branch, folded down either side of it like a roof. pts = branch points, w = half width, fold = droop of the sides (rad). */
  spray(tile, pts, w, fold, out, kind, { ao0 = 0.35, ao1 = 1, bw0 = 0, bw1 = 0.6, fl = 0.25, flip = false } = {}) {
    const [u0, v0, u1, v1] = tileUV(tile), vm = (v0 + v1) / 2, m = pts.length, R = [];
    let sPrev = null;
    for (let i = 0; i < m; i++) {
      const T = norm(add(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)], -1));
      let S = norm(cross([0, 1, 0], T));
      if (sPrev && S[0] * sPrev[0] + S[2] * sPrev[2] < 0) S = [-S[0], -S[1], -S[2]];
      sPrev = S;
      const N = cross(T, S), cf = Math.cos(fold), sf = Math.sin(fold), t = i / (m - 1),
        nn = norm([N[0] * 0.8 + out[0] * 0.55, N[1] * 0.8 + 0.1, N[2] * 0.8 + out[2] * 0.55]);
      R.push({
        c: pts[i], a: add(add(pts[i], S, w * cf), N, -w * sf), b: add(add(pts[i], S, -w * cf), N, -w * sf), n: nn, na: norm(add(nn, S, 0.55)),
        nb: norm(add(nn, S, -0.55)), u: lerp(u0, u1, t), ao: lerp(ao0, ao1, Math.min(1, t * 1.25)), bw: lerp(bw0, bw1, t * t),
      });
    }
    for (let i = 0; i < m - 1; i++) {
      const p = R[i], q = R[i + 1];
      for (const s of [0, 1]) {
        const e = s ? p.b : p.a, f = s ? q.b : q.a, ne = s ? p.nb : p.na, nf = s ? q.nb : q.na, ve = s ? v0 : v1, va = flip ? v0 + v1 - ve : ve, k = 0.9;
        this.quad(
          p.c,
          e,
          q.c,
          f,
          p.n,
          ne,
          q.n,
          nf,
          [p.u, vm, p.u, va, q.u, vm, q.u, va],
          kind,
          [p.ao, p.ao * k, q.ao, q.ao * k],
          [p.bw, p.bw, q.bw, q.bw],
          [0, fl, 0, fl],
        );
      }
    }
  }
  /** Skirt of hanging twigs below the piece a-b of a limb. ta, tb = where that piece lies along the tile. */
  drape(tile, a, b, ta, tb, h, n, kind, { ao0 = 0.3, ao1 = 1, bw1 = 0.5, fl = 0.3, out = [0, 0, 0] } = {}) {
    const [u0, v0, u1, v1] = tileUV(tile), low = (p) => [p[0] + out[0] * h * 0.12, p[1] - h, p[2] + out[2] * h * 0.12],
      nn = norm([n[0] * 0.5 + out[0] * 0.7, 0.35, n[2] * 0.5 + out[2] * 0.7]), nd = norm(add(nn, [0, -0.35, 0])), A = lerp(ao0, ao1, ta),
      B = lerp(ao0, ao1, tb), sa = bw1 * ta * ta, sb = bw1 * tb * tb;
    this.quad(
      a,
      b,
      low(a),
      low(b),
      nn,
      nn,
      nd,
      nd,
      [lerp(u0, u1, ta), v1, lerp(u0, u1, tb), v1, lerp(u0, u1, ta), v0, lerp(u0, u1, tb), v0],
      kind,
      [A, B, A * 0.75, B * 0.8],
      [sa, sb, sa + 0.12, sb + 0.15],
      [0, 0, fl, fl],
    );
  }
  /** Small ball (apple, berry, mushroom cap): 6n^2 quads. squash flattens it. */
  ball(c, r, n, kind, { squash = 1, ao = 1, bw = 0, below = 1 } = {}) {
    const F = [
      [0, 1, 2, 1],
      [0, 1, 2, -1],
      [1, 2, 0, 1],
      [1, 2, 0, -1],
      [2, 0, 1, 1],
      [2, 0, 1, -1],
    ];
    for (const [a, b, ax, s] of F)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const Q = [
            [i, j],
            [i + 1, j],
            [i, j + 1],
            [i + 1, j + 1],
          ].map(([x, y]) => {
            const p = [0, 0, 0];
            p[a] = (x / n) * 2 - 1;
            p[b] = (y / n) * 2 - 1;
            p[ax] = s;
            const d = norm(p);
            return [
              add(c, [d[0] * r, d[1] * r * (d[1] < 0 ? squash * below : squash), d[2] * r]),
              d,
              (Math.atan2(d[2], d[0]) / TAU + 0.5) * 0.99,
              d[1] * 0.5 + 0.5,
            ];
          });
          this.quad(
            Q[0][0],
            Q[1][0],
            Q[2][0],
            Q[3][0],
            Q[0][1],
            Q[1][1],
            Q[2][1],
            Q[3][1],
            Q.flatMap((q) => [q[2], q[3]]),
            kind,
            ao,
            bw,
          );
        }
  }
  texture() {
    const texels = this.n * 8, h = Math.max(1, Math.ceil(texels / STORE_W)),
      t = new THREE.DataTexture(this.data.slice(0, STORE_W * h * 4), STORE_W, h, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }
}
