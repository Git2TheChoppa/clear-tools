// Helpers for tools/bake-creatures.mjs (Node only, never loaded by the game): lofted bodies, limb skinning, noise, a hair-direction solver,
// LOD reduction, eyeballs with lids, and the packer that js/actors/creatures/pack.js unpacks.
import { writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { MeshoptSimplifier as Simplifier } from 'meshoptimizer';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ---------- noise ----------
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return ((h >>> 0) / 4294967296) * 2 - 1; };
/** Smooth value noise, -1..1. */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), q = (t) => t * t * t * (t * (t * 6 - 15) + 10), u = q(x - i), v = q(y - j), w = q(z - k);
  const e = (a, b, t) => a + (b - a) * t, r = (J, K) => e(h3(i, J, K), h3(i + 1, J, K), u);
  return e(e(r(j, k), r(j + 1, k), v), e(r(j, k + 1), r(j + 1, k + 1), v), w);
}
export const fbm = (x, y, z, oct = 3) => { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 - 3.7; z = z * 2.03 + 1.9; } return s / n; };

// ---------- curves and lofts ----------
/** Monotone cubic through (xs, ys): no overshoot, so silhouettes stay where they were drawn. */
export function curve(xs, ys) {
  const n = xs.length, h = [], d = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = d[i - 1] * d[i] <= 0 ? 0 : (a + b) / (a / d[i - 1] + b / d[i]); }
  return (x) => { if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1]; let i = 0; while (x > xs[i + 1]) i++; const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t; return ys[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h[i] * (t3 - 2 * t2 + t) + ys[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h[i] * (t3 - t2); };
}
/** A straight-axis frame: local (u along dir, v along up, w sideways) <-> model space. */
export function frame(o, dir, up = [0, 1, 0]) {
  const a = norm(dir), s = norm(cross(a, up)), b = cross(s, a);
  return { o, a, b, s, at: (u, v = 0, w = 0) => [o[0] + a[0] * u + b[0] * v + s[0] * w, o[1] + a[1] * u + b[1] * v + s[1] * w, o[2] + a[2] * u + b[2] * v + s[2] * w], dir: (u, v = 0, w = 0) => [a[0] * u + b[0] * v + s[0] * w, a[1] * u + b[1] * v + s[1] * w, a[2] * u + b[2] * v + s[2] * w], to: (x, y, z) => { const p = [x - o[0], y - o[1], z - o[2]]; return [dot(p, a), dot(p, b), dot(p, s)]; } };
}
/**
 * Sweep a cross-section along a frame. Stations: [u, centre, up, down, halfWidth, expTop = 2, expBottom = 2]. The section is a superellipse
 * whose upper and lower halves differ, so a hump can be sharp above and a chest round below. This is what sets every silhouette.
 */
export function loft(s, F, st, o = {}) {
  const us = st.map((q) => q[0]), ch = [1, 2, 3, 4, 5, 6].map((k) => curve(us, st.map((q) => q[k] ?? 2))), u0 = us[0], u1 = us.at(-1), N = 512, T = ch.map((c) => Float64Array.from({ length: N + 1 }, (_, i) => c(u0 + ((u1 - u0) * i) / N))), sc = N / (u1 - u0);
  // signed radial gap between a point and the section at u: positive outside
  const gap = (u, v, w) => { const q = clamp((u - u0) * sc, 0, N - 1e-6), i = q | 0, f = q - i, g = (k) => T[k][i] + (T[k][i + 1] - T[k][i]) * f; const V = v - g(0), h = Math.max(1e-4, V > 0 ? g(1) : g(2)), W = Math.max(1e-4, g(3)), e = V > 0 ? g(4) : g(5), X = Math.abs(w) / W, Y = Math.abs(V) / h; const n = e === 2 ? Math.hypot(X, Y) : Math.pow(Math.pow(X, e) + Math.pow(Y, e), 1 / e); if (n < 0.02) return -Math.min(W, h); return Math.hypot(w, V) * (1 - 1 / n); };
  // walk along the axis to the nearest point of the profile, so blunt ends and steep shoulders still give true distances
  const f = (x, y, z) => {
    const px = x - F.o[0], py = y - F.o[1], pz = z - F.o[2], u = px * F.a[0] + py * F.a[1] + pz * F.a[2], v = px * F.b[0] + py * F.b[1] + pz * F.b[2], w = px * F.s[0] + py * F.s[1] + pz * F.s[2];
    const e = 0.003, t0 = clamp(u, u0, u1), d0 = gap(t0, v, w), inside = d0 < 0 && u > u0 && u < u1; let t = t0, d = d0, best = Math.hypot(u - t, Math.max(d, inside ? -1e9 : 0));
    for (let i = 0; i < 4; i++) { const a = Math.max(u0, t - e), b = Math.min(u1, t + e), sl = (gap(b, v, w) - gap(a, v, w)) / (b - a); const nt = clamp(t + ((u - t) - (inside ? d : Math.max(d, 0)) * sl) / (1 + sl * sl), u0, u1); if (Math.abs(nt - t) < 1e-5) break; const nd = gap(nt, v, w), q = Math.hypot(u - nt, inside ? nd : Math.max(nd, 0)); if (q > best + 1e-6) { t = (t + nt) / 2; d = gap(t, v, w); best = Math.min(best, Math.hypot(u - t, inside ? d : Math.max(d, 0))); } else { t = nt; d = nd; best = q; } }
    return inside ? -best : best;
  };
  let R = 0; const mid = (u0 + u1) / 2; for (const q of st) for (const [v, w] of [[q[1] + q[2], 0], [q[1] - q[3], 0], [q[1], q[4]], [q[1] + q[2] * 0.8, q[4] * 0.8], [q[1] - q[3] * 0.8, q[4] * 0.8]]) R = Math.max(R, Math.hypot(q[0] - mid, v, w)); return s.part(f, F.at(mid), R + 0.03, o);
}
/** Skin weights for a limb by height: names top to bottom, cuts = joint heights, soft = half-width of each blend. */
export const limb = (names, cuts, soft) => (x, y) => { const w = {}; let left = 1; for (let i = 0; i < cuts.length; i++) { const t = step(cuts[i] - soft[i], cuts[i] + soft[i], y); const q = left * t; if (q > 0) w[names[i]] = (w[names[i]] || 0) + q; left -= q; if (left <= 0) return w; } w[names.at(-1)] = (w[names.at(-1)] || 0) + left; return w; };
/** Skin weights sliding along a line: names[i] is fully in charge at cuts between them. axis: (x,y,z) -> number. */
export const along = (axis, names, cuts, soft) => { const f = limb(names, cuts, soft); return (x, y, z) => f(0, axis(x, y, z)); };

// ---------- coat: which way the hair lies ----------
/**
 * Give every vertex a hair direction and a pair of texture coordinates that follow it: v runs along the hair, u across it, both in metres.
 * Solves two least-squares (Poisson) problems on the surface so strands stay continuous over the whole animal. u is mirrored at the spine and
 * the belly line, and on limbs (limb(tags) true) at their front and back edges, where the surface turns from left to right facing.
 */
export function combCoat(m, flowAt, limb = () => false) {
  const n = m.n, flow = new Float32Array(n * 3), side = new Float32Array(n * 3), face = Float32Array.from({ length: n }, (_, i) => m.nor[i * 3]);
  // which way a limb faces, without the small bumps: otherwise islands of the wrong half appear along the shin
  for (let it = 0; it < 40; it++) { const sum = new Float32Array(n), k = new Uint16Array(n); for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], q = face[a] + face[b] + face[c]; sum[a] += q; sum[b] += q; sum[c] += q; k[a] += 3; k[b] += 3; k[c] += 3; } for (let i = 0; i < n; i++) if (k[i]) face[i] = sum[i] / k[i]; }
  for (let i = 0; i < n; i++) {
    const N = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]], f = flowAt(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], N, m.tags[i]); let t = add(f, N, -dot(f, N)); if (Math.hypot(...t) < 0.05) t = add([0, -1, 0.05], N, -dot([0, -1, 0.05], N)); t = norm(t);
    const s = cross(N, t), k = (limb(m.tags[i]) ? face[i] : m.pos[i * 3]) >= 0 ? 1 : -1; flow.set(t, i * 3); side.set([s[0] * k, s[1] * k, s[2] * k], i * 3);
  }
  const edges = new Map(), bu = new Float64Array(n), bv = new Float64Array(n), ix = m.idx, P = m.pos;
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], avg = (F, a, b, c) => [0, 1, 2].map((k) => (F[a * 3 + k] + F[b * 3 + k] + F[c * 3 + k]) / 3);
  for (let t = 0; t < ix.length; t += 3) {
    const V = [ix[t], ix[t + 1], ix[t + 2]], p = V.map(at), c = cross(add(p[1], p[0], -1), add(p[2], p[0], -1)), A2 = Math.hypot(...c); if (A2 < 1e-12) continue; const N = c.map((x) => x / A2), gu = avg(side, ...V), gv = avg(flow, ...V);
    for (let k = 0; k < 3; k++) {
      const i = V[k], a = V[(k + 1) % 3], b = V[(k + 2) % 3], e = add(p[(k + 2) % 3], p[(k + 1) % 3], -1), q = cross(N, e); bu[i] += 0.5 * dot(q, gu); bv[i] += 0.5 * dot(q, gv);
      const ea = add(p[(k + 1) % 3], p[k], -1), eb = add(p[(k + 2) % 3], p[k], -1), cot = clamp(dot(ea, eb) / A2, 0.02, 12) * 0.5, key = a < b ? a * n + b : b * n + a; edges.set(key, (edges.get(key) || 0) + cot);
    }
  }
  const E = edges.size, ea = new Uint32Array(E), eb = new Uint32Array(E), ew = new Float64Array(E), dg = new Float64Array(n).fill(1e-7); let q = 0; for (const [k, w] of edges) { ea[q] = Math.floor(k / n); eb[q] = k % n; ew[q] = w; dg[ea[q]] += w; dg[eb[q]] += w; q++; }
  const solve = (b) => {
    const x = new Float64Array(n), r = Float64Array.from(b), z = new Float64Array(n), p = new Float64Array(n), y = new Float64Array(n); let rz = 0, r0 = 0; for (let i = 0; i < n; i++) { z[i] = r[i] / dg[i]; p[i] = z[i]; rz += r[i] * z[i]; } r0 = rz;
    for (let it = 0; it < 1400 && rz > r0 * 1e-9; it++) { for (let i = 0; i < n; i++) y[i] = 1e-7 * p[i]; for (let k = 0; k < E; k++) { const d = ew[k] * (p[ea[k]] - p[eb[k]]); y[ea[k]] += d; y[eb[k]] -= d; } let py = 0; for (let i = 0; i < n; i++) py += p[i] * y[i]; const al = rz / py; let nz = 0; for (let i = 0; i < n; i++) { x[i] += al * p[i]; r[i] -= al * y[i]; z[i] = r[i] / dg[i]; nz += r[i] * z[i]; } const be = nz / rz; rz = nz; for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i]; }
    return x;
  };
  const u = solve(bu), v = solve(bv), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = u[i]; uv[i * 2 + 1] = v[i]; }
  m.flow = flow; m.uv = uv; return m;
}

// ---------- plain meshes ----------
const FIELDS = { pos: 3, nor: 3, rgb: 3, extra: 4, si: 4, sw: 4, flow: 3, uv: 2 };
/** Keep only the vertices an index list uses. */
function compact(m, ix) { const map = new Map(), idx = new Uint32Array(ix.length); ix.forEach((v, i) => { let q = map.get(v); if (q === undefined) map.set(v, (q = map.size)); idx[i] = q; }); const o = { n: map.size, idx }; for (const [k, w] of Object.entries(FIELDS)) { const A = new m[k].constructor(o.n * w); for (const [a, b] of map) for (let j = 0; j < w; j++) A[b * w + j] = m[k][a * w + j]; o[k] = A; } o.tags = []; for (const [a, b] of map) o.tags[b] = m.tags?.[a]; return o; }
/** Reduce to a triangle budget per region. regions: [{test(i) -> bool, tris}], first match wins; each is simplified while the others are locked. */
export async function reduce(m, regions, { normals = 0.55, colour = 0.35, fur = 0.15 } = {}) {
  await Simplifier.ready; Simplifier.useExperimentalFeatures = true; const n = m.n, A = new Float32Array(n * 7), reg = new Uint8Array(n);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { A[i * 7 + k] = m.nor[i * 3 + k]; A[i * 7 + 3 + k] = Math.sqrt(m.rgb[i * 3 + k]); } A[i * 7 + 6] = m.extra[i * 4 + 1]; reg[i] = Math.max(0, regions.findIndex((r) => r.test(i))); }
  let ix = m.idx; const own = (ix, r) => { let c = 0; for (let i = 0; i < ix.length; i += 3) if (reg[ix[i]] === r || reg[ix[i + 1]] === r || reg[ix[i + 2]] === r) c++; return c; };
  for (let pass = 0; pass < 2; pass++) for (let r = 0; r < regions.length; r++) { const have = own(ix, r), rest = ix.length / 3 - have; if (have <= regions[r].tris) continue; const lock = new Uint8Array(n); for (let i = 0; i < n; i++) lock[i] = reg[i] === r ? 0 : 1; ix = Simplifier.simplifyWithAttributes(ix, m.pos, 3, A, 7, [normals, normals, normals, colour, colour, colour, fur], lock, (rest + regions[r].tris) * 3, 1)[0]; }
  return compact(m, ix);
}
/** Join plain meshes (same fields). */
export function join(list) { const o = { n: 0, tags: [] }; let t = 0; for (const m of list) { o.n += m.n; t += m.idx.length; } for (const [k, w] of Object.entries(FIELDS)) { o[k] = new list[0][k].constructor(o.n * w); let q = 0; for (const m of list) { o[k].set(m[k], q); q += m.n * w; } } o.idx = new Uint32Array(t); let v = 0, q = 0; for (const m of list) { for (let i = 0; i < m.idx.length; i++) o.idx[q++] = m.idx[i] + v; for (let i = 0; i < m.n; i++) o.tags[v + i] = m.tags?.[i]; v += m.n; } return o; }
/** Build a plain mesh from vertex records {p, n, rgb, extra, w:{bone:weight}, flow, uv} and triangles. names = bone names in order. */
export function patch(verts, tris, names) {
  const n = verts.length, m = { n, idx: new Uint32Array(tris.flat()), pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), rgb: new Float32Array(n * 3), extra: new Float32Array(n * 4), si: new Uint8Array(n * 4), sw: new Float32Array(n * 4), flow: new Float32Array(n * 3), uv: new Float32Array(n * 2), tags: [] };
  verts.forEach((v, i) => { m.pos.set(v.p, i * 3); m.nor.set(norm(v.n), i * 3); m.rgb.set(v.rgb, i * 3); m.extra.set(v.extra || [1, 0, 0, 0], i * 4); m.flow.set(v.flow || [0, -1, 0], i * 3); m.uv.set(v.uv || [0, 0], i * 2); Object.entries(v.w).slice(0, 4).forEach(([b, w], k) => { const id = names.indexOf(b); if (id < 0) throw new Error('no bone ' + b); m.si[i * 4 + k] = id; m.sw[i * 4 + k] = w; }); }); return m;
}

// ---------- packing ----------
/** All LODs of one animal into an ES module: quantised, delta coded per channel, deflated, base64. */
export function writePack(file, { lods, bones, meta = {} }) {
  const out = lods.map((m) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ul = [1e9, 1e9], uh = [-1e9, -1e9]; for (let i = 0; i < m.n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); } for (let i = 0; i < m.n * 2; i++) { ul[i % 2] = Math.min(ul[i % 2], m.uv[i]); uh[i % 2] = Math.max(uh[i % 2], m.uv[i]); }
    const ext = lo.map((l, k) => hi[k] - l || 1), ue = ul.map((l, k) => uh[k] - l || 1), chans = [];
    const d16 = (get) => { const a = new Uint8Array(m.n * 2); let p = 0; for (let i = 0; i < m.n; i++) { const q = get(i), d = (q - p) & 0xffff; p = q; a[i] = d & 255; a[m.n + i] = d >> 8; } chans.push(a); }, d8 = (get) => { const a = new Uint8Array(m.n); let p = 0; for (let i = 0; i < m.n; i++) { const q = get(i) & 255; a[i] = (q - p) & 255; p = q; } chans.push(a); };
    for (let k = 0; k < 3; k++) d16((i) => Math.round(((m.pos[i * 3 + k] - lo[k]) / ext[k]) * 65535)); for (let k = 0; k < 2; k++) d16((i) => Math.round(((m.uv[i * 2 + k] - ul[k]) / ue[k]) * 65535));
    for (let k = 0; k < 3; k++) d8((i) => Math.round(clamp(m.nor[i * 3 + k], -1, 1) * 127)); for (let k = 0; k < 3; k++) d8((i) => Math.round(clamp(m.flow[i * 3 + k], -1, 1) * 127)); for (let k = 0; k < 3; k++) d8((i) => Math.round(Math.sqrt(clamp(m.rgb[i * 3 + k])) * 255)); for (let k = 0; k < 4; k++) d8((i) => Math.round(clamp(m.extra[i * 4 + k]) * 255));
    const W = new Uint8Array(m.n * 4); for (let i = 0; i < m.n; i++) { let s = 0; for (let k = 1; k < 4; k++) s += W[i * 4 + k] = Math.round(m.sw[i * 4 + k] * 255); W[i * 4] = Math.max(0, 255 - s); } for (let k = 0; k < 4; k++) d8((i) => m.si[i * 4 + k]); for (let k = 0; k < 4; k++) d8((i) => W[i * 4 + k]);
    const I = new Uint8Array(m.idx.length * 2); if (m.n > 65535) throw new Error('too many vertices'); let p = 0; m.idx.forEach((v, i) => { const d = (v - p) & 0xffff, z = d & 0x8000 ? ((0xffff - d) << 1) | 1 : d << 1; p = v; I[i] = z & 255; I[m.idx.length + i] = (z >> 8) & 255; }); chans.push(I);
    const all = Buffer.concat(chans.map((c) => Buffer.from(c))), z = deflateRawSync(all, { level: 9 }); const r5 = (a) => a.map((x) => +x.toFixed(5)); return { n: m.n, i: m.idx.length, lo: r5(lo), ext: r5(ext), ul: r5(ul), ue: r5(ue), raw: all.length, z: z.toString('base64') };
  });
  const s = `// Generated by tools/bake-creatures.mjs. Do not edit by hand.\nexport default ${JSON.stringify({ bones: bones.map((b) => ({ name: b.name, parent: b.parent, pos: b.pos.map((x) => +x.toFixed(4)) })), meta, lods: out })};\n`; writeFileSync(file, s); return s.length;
}
/** Order triangles and vertices for the GPU cache (and for deflate). */
export async function tidy(m) { const { MeshoptEncoder: E } = await import('meshoptimizer/meshopt_encoder.module.js').catch(() => import('meshoptimizer')); await E.ready; const ix = new Uint32Array(m.idx), [remap] = E.reorderMesh(ix, true, false), o = { n: m.n, idx: ix, tags: [] }; for (const [k, w] of Object.entries(FIELDS)) { const A = new m[k].constructor(m.n * w); for (let i = 0; i < m.n; i++) for (let j = 0; j < w; j++) A[remap[i] * w + j] = m[k][i * w + j]; o[k] = A; } for (let i = 0; i < m.n; i++) o.tags[remap[i]] = m.tags?.[i]; return o; }
