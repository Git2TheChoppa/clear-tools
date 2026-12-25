// Things that give way without breaking into boxes. Cage: a coarse lattice of points around a tent or a clothes line that falls, drapes over the
// moose and drags the real mesh along. rack(): a timber frame folding sideways. dent(): sheet metal. All of them edit the mesh of a solo().
import { clamp, smooth, noise2 } from '../../core/math.js';

const arrays = (m) => {
  const a = m.geometry.attributes;
  return { P: a.position, N: a.normal, I: m.source.index.array, n: m.source.attributes.position.count, rest: m.source.attributes.position.array,
    restN: m.source.attributes.normal.array };
};
let acc = new Float32Array(0);
/** Smooth normals again from the triangles; `only` (0..1 per vertex) limits it to the part that moved. */
function relight({ P, N, I, n }, only) {
  const p = P.array, o = N.array; if (acc.length < n * 3) acc = new Float32Array(n * 3); else acc.fill(0, 0, n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (only && !only[I[t]] && !only[I[t + 1]] && !only[I[t + 2]]) continue;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2],
      x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    acc[a] += x; acc[a + 1] += y; acc[a + 2] += z; acc[b] += x; acc[b + 1] += y; acc[b + 2] += z; acc[c] += x; acc[c + 1] += y; acc[c + 2] += z;
  }
  for (let i = 0; i < n; i++) {
    if (only && !only[i]) continue; const k = i * 3, q = i * 4, l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]); if (l < 1e-9) continue; const s = 32767 / l;
    o[q] = acc[k] * s; o[q + 1] = acc[k + 1] * s; o[q + 2] = acc[k + 2] * s;
  }
  P.needsUpdate = N.needsUpdate = true;
}

const FIXED = 65535;
export class Cage {
  /** stiff 0 = cloth that folds up on itself, 1 = poles that keep their length and fall over. deck = height of a floor that stays put, if there
   *  is one. hit = {x, z, nx, nz, force} in world space. */
  constructor(G, t, solo, hit, { stiff = 0, cell = 0.45, seed = 1, deck = 0 } = {}) {
    this.G = G; this.t = t; this.solo = solo; this.age = 0; this.calm = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const m of solo.meshes) {
      const b = m.source.boundingBox, a = b.min.toArray(), c = b.max.toArray();
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], c[k]); }
    }
    lo[1] = Math.max(lo[1], 0);
    const D = (this.D = [0, 1, 2].map((k) => clamp(Math.round((hi[k] - lo[k]) / cell) + 1, 2, k === 1 ? 6 : 11))), [nx, ny, nz] = D, N = nx * ny * nz; this.N = N;
    this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.pin = new Uint8Array(N); this.lay = new Float32Array(N); const S = [];
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), id = (i, j, k) => i + nx * (j + ny * k), T = G.terrain;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = id(i, j, k), x = lo[0] + ((hi[0] - lo[0]) * i) / (nx - 1), y = lo[1] + ((hi[1] - lo[1]) * j) / (ny - 1), z = lo[2] + ((hi[2] - lo[2]) * k) / (nz - 1),
        X = t.pos.x + x * c + z * s, Z = t.pos.z - x * s + z * c, Y = t.pos.y + y, d = Math.hypot(X - hit.x, Z - hit.z),
        w = hit.force * 0.55 * smooth(2.4, 0.4, d) * (0.4 + 0.6 * (j / (ny - 1))) / 60;
      this.p[n * 3] = X; this.p[n * 3 + 1] = Y; this.p[n * 3 + 2] = Z; this.o[n * 3] = X - hit.nx * w; this.o[n * 3 + 1] = Y - w * 0.35;
      this.o[n * 3 + 2] = Z - hit.nz * w; const r = noise2(X * 1.9 + seed, Z * 1.9) * 0.5 + 0.5;
      this.lay[n] = (deck && Math.hypot(x, z) < 3 ? deck : 0) + 0.015 + (stiff ? 0.03 : 0.05 + 0.34 * r * r) * (j / (ny - 1)) + 0.012 * j;
      this.pin[n] = !j && d > 1.5 && r > 0.3 ? 1 : 0;
      const link = (a, lo_, hi_) => { const q = a * 3; S.push(n, a, Math.hypot(X - this.p[q], Y - this.p[q + 1], Z - this.p[q + 2]), lo_, hi_); };
      if (i) link(id(i - 1, j, k), 0.45, 1.03); if (k) link(id(i, j, k - 1), 0.45, 1.03); if (j) link(id(i, j - 1, k), stiff ? 0.97 : 0.06, 1.02);
      if (i && k) {
        link(id(i - 1, j, k - 1), 0.45, 1.05); S.push(id(i - 1, j, k), id(i, j, k - 1), Math.hypot((hi[0] - lo[0]) / (nx - 1), (hi[2] - lo[2]) / (nz - 1)), 0.45, 1.05);
      }
      if (stiff && j > 1) link(id(i, j - 2, k), 0.95, 1.02);
    }
    this.S = new Float32Array(S); this.ground = Float32Array.from({ length: N }, (_, n) => T.heightAt(this.p[n * 3], this.p[n * 3 + 2]));
    this.parts = solo.meshes.map((m) => {
      const a = arrays(m), base = new Uint16Array(a.n), f = new Float32Array(a.n * 3), size = [nx, ny, nz];
      for (let v = 0; v < a.n; v++) {
        if (a.rest[v * 3 + 1] < deck) { base[v] = FIXED; continue; } const q = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
          const u = clamp((a.rest[v * 3 + k] - lo[k]) / (hi[k] - lo[k] || 1)) * (size[k] - 1); q[k] = Math.min(size[k] - 2, Math.floor(u)); f[v * 3 + k] = u - q[k];
        }
        base[v] = id(...q);
      }
      return { ...a, base, f };
    });
    this.nx = nx; this.nxy = nx * ny; this.c = c; this.s = s; this.apply(0);
  }
  /** Returns false once everything has stopped moving. */
  step(dt) {
    const { p, o, N, S, pin, lay, ground, G } = this, P = G.player, T = G.terrain; this.age += dt; const h = Math.min(dt, 0.034) / 2; let top = 0;
    for (let sub = 0; sub < 2; sub++) {
      const g = -9.8 * h * h, dr = 0.985;
      for (let i = 0; i < N; i++) {
        if (pin[i]) continue; const k = i * 3, vx = (p[k] - o[k]) * dr, vy = (p[k + 1] - o[k + 1]) * 0.975, vz = (p[k + 2] - o[k + 2]) * dr; o[k] = p[k];
        o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2]; p[k] += vx; p[k + 1] += vy + g; p[k + 2] += vz; const v = Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
        if (v > top) top = v;
      }
      for (let it = 0; it < 3; it++) for (let s = 0; s < S.length; s += 5) {
        const a = S[s] * 3, b = S[s + 1] * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
          L = S[s + 2], lo = L * S[s + 3], hi = L * S[s + 4], w = d < lo ? lo : d > hi ? hi : 0;
        if (!w) continue; const wa = pin[S[s]] ? 0 : 1, wb = pin[S[s + 1]] ? 0 : 1; if (!(wa + wb)) continue; const f = (d - w) / d / (wa + wb); p[a] += dx * f * wa;
        p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa; p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb; p[b + 2] -= dz * f * wb;
      }
      const wet = this.wet ??= T.waterHeightAt(this.t.pos.x, this.t.pos.z) > -1e8;
      for (let i = 0; i < N; i++) {
        const k = i * 3, y = (wet ? Math.max(ground[i], -0.3) : ground[i]) + lay[i];
        if (p[k + 1] < y) { p[k + 1] = y; const f = 0.55; o[k] += (p[k] - o[k]) * f; o[k + 2] += (p[k + 2] - o[k + 2]) * f; o[k + 1] = y; }
      }
      if (P && P.speed > 0.4) for (const [f, R] of [[0.7, 0.95], [-0.7, 0.85]]) {
        const cx = P.pos.x + P.fwd.x * f, cy = P.pos.y + 1.05, cz = P.pos.z + P.fwd.z * f; if (Math.hypot(cx - this.t.pos.x, cz - this.t.pos.z) > this.t.r + 2) continue;
        for (let i = 0; i < N; i++) {
          if (pin[i]) continue; const k = i * 3, dx = p[k] - cx, dy = p[k + 1] - cy, dz = p[k + 2] - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d < R && d > 1e-4) { const q = R / d; p[k] = cx + dx * q; p[k + 1] = cy + dy * q; p[k + 2] = cz + dz * q; }
        }
      }
    }
    this.apply(smooth(0, 0.9, this.age)); this.calm = top < 0.006 ? this.calm + dt : 0; return this.age < 7 && (this.calm < 0.4 || this.age < 1);
  }
  apply(k) {
    const { p, nx, nxy, c, s } = this, t = this.t.pos;
    for (const m of this.parts) {
      const out = m.P.array, { base, f, rest } = m;
      for (let v = 0; v < m.n; v++) {
        const a = v * 3, b = base[v]; if (b === FIXED) continue; const u = f[a], w = f[a + 1], q = f[a + 2]; let x = 0, y = 0, z = 0;
        for (let e = 0; e < 8; e++) {
          const W = (e & 1 ? u : 1 - u) * (e & 2 ? w : 1 - w) * (e & 4 ? q : 1 - q); if (W === 0) continue;
          const n = (b + (e & 1) + (e & 2 ? nx : 0) + (e & 4 ? nxy : 0)) * 3; x += p[n] * W; y += p[n + 1] * W; z += p[n + 2] * W;
        }
        const X = x - t.x, Z = z - t.z; out[a] = X * c - Z * s;
        out[a + 1] = y - t.y + k * 0.05 * (0.5 + 0.5 * noise2(rest[a] * 5.3 + rest[a + 1] * 3.1, rest[a + 2] * 5.3 - rest[a + 1] * 2.3)); out[a + 2] = X * s + Z * c;
      }
      relight(m);
    }
  }
}

/** Fold a timber frame sideways along local X by angle a (0 upright, pi/2 flat). eave = height of the walls under the roof. */
export function rack(solo, a, eave) {
  const c = Math.cos(a), s = Math.sin(a), k = Math.abs(a) / 1.57;
  for (const m of solo.meshes) {
    const q = arrays(m), out = q.P.array;
    for (let v = 0; v < q.n; v++) {
      const i = v * 3, x = q.rest[i], y = q.rest[i + 1], z = q.rest[i + 2], w = Math.min(y, eave), r = Math.max(0, y - eave),
        j = 0.5 + 0.5 * noise2(x * 1.3 + 7, z * 1.1);
      out[i] = x + w * s + r * s * 0.25; out[i + 1] = Math.max(0.02, w * c + r * (1 - 0.55 * k * k) + 0.22 * k * k * j * (w / eave));
      out[i + 2] = z + 0.12 * k * k * (j - 0.5) * w;
    }
    relight(q);
  }
}

/** Push sheet metal in around a point (all in the thing's own space). */
export function dent(solo, x, y, z, dx, dz, depth, R = 0.75) {
  for (const m of solo.meshes) {
    const q = arrays(m), p = q.P.array, touched = new Uint8Array(q.n); let any = false;
    for (let v = 0; v < q.n; v++) {
      const i = v * 3, d = Math.hypot(p[i] - x, (p[i + 1] - y) * 1.15, p[i + 2] - z); if (d > R) continue;
      const n = noise2(p[i + 1] * 6 + x, p[i + 2] * 6 + p[i] * 5), w = smooth(R, 0.05, d) * depth * (1 + 0.55 * n); p[i] += dx * w; p[i + 1] += 0.18 * w * n;
      p[i + 2] += dz * w; touched[v] = 1; any = true;
    }
    if (any) relight(q, touched);
  }
}
