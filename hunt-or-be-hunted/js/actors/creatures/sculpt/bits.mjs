// Small hand-built surfaces that a distance field is too blurry for: eyeballs with lids and lashes, ears, claws, teeth.
// Each returns a plain mesh (see patch() in kit.mjs) that is joined to every LOD after reduction.
import { add, cross, norm, dot, mix, step, clamp, patch, curve } from './kit.mjs';

/** What aExtra.w means to the shaders. */
export const MAT = { coat: 0, horn: 0.2, skin: 0.4, mouth: 0.6, cloth: 0.8, eye: 1 };
const grid = (nu, nv, f) => { const v = [], t = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) v.push(f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; t.push([a, c, b], [b, c, d]); } return { v, t }; };
/** Flip triangles that disagree with their vertex normals, so callers never think about winding. */
const face = (g) => { for (const t of g.t) { const [a, b, c] = t.map((i) => g.v[i]), n = cross(add(b.p, a.p, -1), add(c.p, a.p, -1)); if (dot(n, add(add(a.n, b.n), c.n)) < 0) t.reverse(); } return g; };
const merge = (list) => { const o = { v: [], t: [] }; for (const g of list) { const k = o.v.length; o.v.push(...g.v); o.t.push(...g.t.map((t) => t.map((i) => i + k))); } return o; };
export const toMesh = (list, names) => { const g = merge(list.map(face)); return patch(g.v, g.t, names); };

/**
 * Eyeball plus two lids. c centre, out = outward axis, nose = direction toward the nose, r radius, side 'L' | 'R'. The lids are one patch each: a wet rim on
 * the ball that spreads out and sinks under the skin around the socket. Bones: eye<side>, lid<side> (upper lid), head.
 */
export function eye({ c, out, nose, r, side, detail = 2, fur = [0.05, 0.035, 0.025], rim = [0.014, 0.01, 0.009], open = [0.46, 0.3], corner = 1.02, lash = 0, sink = 1.24 }) {
  const a = norm(out), h = norm(add(nose, a, -dot(nose, a))), v = norm(cross(h, a)), up = v[1] < 0 ? v.map((x) => -x) : v, E = 'eye' + side, L = 'lid' + side, seg = [8, 12, 20][detail], rings = [4, 6, 9][detail], list = [];
  const at = (al, be, R) => { const ca = Math.cos(al), d = add(add(a.map((x) => x * ca * Math.cos(be)), h, Math.sin(al) * Math.cos(be)), up, Math.sin(be)); return { p: add(c, d, R * r), d }; };
  // ball: colour carries where on the iris we are (red = along the horizontal, green = vertical)
  list.push(grid(seg, rings, (i, j) => { const th = j * 1.75, ph = i * 6.2832, x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th), d = add(add(a.map((q) => q * z), h, x), up, y); return { p: add(c, d, r), n: d, rgb: [x * 0.5 + 0.5, y * 0.5 + 0.5, z > 0 ? 1 : 0], extra: [1, 0, 1, MAT.eye], w: { [E]: 1 } }; }));
  if (detail === 0) return list;
  const N = [0, 8, 12][detail], M = [0, 3, 6][detail], prof = curve([0, 0.12, 0.3, 0.6, 1], [1.03, 1.1, 1.15, 1.19, sink]);
  for (const s of [1, -1]) list.push(grid(N, M, (i, j) => {
    const al = mix(-corner, corner, i), q = Math.pow(Math.max(0, 1 - (al / corner) ** 2), 0.75), be0 = s * open[s > 0 ? 0 : 1] * q * (s > 0 ? 1 + 0.12 * Math.sin(al * 1.3) : 1), t = j * j * 0.35 + j * 0.65, al1 = al * mix(1, 1.32, t), be = mix(be0, s * 1.36 * Math.sqrt(Math.max(0, 1 - (al / corner / 1.18) ** 2)) , t), o = at(al1, be, prof(j)), o2 = at(al1, be + s * 0.02, prof(Math.min(1, j + 0.05)) + 0.005);
    const roll = 1 - step(0, 0.16, j), n = norm(add(o.d, up, -s * roll * 1.2)), k = step(0.1, 0.45, j); return { p: o.p, n, rgb: rim.map((x, m) => mix(x, fur[m], k)), extra: [mix(0.55, 0.95, k), 0.03 + 0.05 * k, mix(0.75, 0.05, k), k > 0.5 ? MAT.coat : MAT.skin], flow: norm(add(o2.p, o.p, -1)), uv: [i * r * 3, j * r * 1.6], w: s > 0 ? { [L]: 1 - step(0.1, 0.95, j), head: step(0.1, 0.95, j) } : { head: 1 } };
  }));
  if (lash && detail === 2) for (let i = 0; i < 11; i++) { const al = mix(-0.8, 0.8, i / 10), q = Math.pow(1 - (al / corner) ** 2, 0.75), b = at(al, open[0] * q * (1 + 0.12 * Math.sin(al * 1.3)), 1.09), dir = norm(add(add(b.d, up, 0.15), h, al * 0.5)), tip = add(add(b.p, dir, lash * (1 - 0.3 * Math.abs(al))), up, -lash * 0.12), wv = h.map((x) => x * 0.0011); const V = (p) => ({ p, n: up, rgb: rim, extra: [0.8, 0, 0.1, MAT.skin], w: { [L]: 1 } }); list.push({ v: [V(add(b.p, wv, -1)), V(add(b.p, wv)), V(add(add(b.p, dir, lash * 0.55), wv, 0.7)), V(tip)], t: [[0, 1, 2], [0, 2, 3]] }); }
  return list;
}

/**
 * One ear: a leaf rolled into a cup. base, dir = long axis, open = way the cup faces, len, wide = [[t, half arc length]...], roll = [[t, half angle]...],
 * back / inner / rim colours. Fur attributes let the same shell coat grow on it. bone = ear bone.
 */
export function ear({ base, dir, open, len, wide, roll, back, inner, rim, bone, detail = 2, fur = [0.16, 0.3], thick = 0.006, bend = 0.12, root = 0.03 }) {
  const d = norm(dir), n = norm(add(open, d, -dot(open, d))), c = cross(d, n), nu = [2, 5, 10][detail], nv = [3, 5, 10][detail], W = curve(wide.map((q) => q[0]), wide.map((q) => q[1])), P = curve(roll.map((q) => q[0]), roll.map((q) => q[1]));
  const layer = (inside) => grid(nu, nv, (i, j) => {
    const s = i * 2 - 1, w = Math.max(1e-4, W(j)), ph = P(j) * s, rho = w / P(j), edge = 1 - Math.abs(s), th = inside ? 0 : thick * Math.min(1, edge * 4) * Math.min(1, (1 - j) * 6), o = add(add(base, d, j * len), n, bend * len * j * j * 0.5), nr = add(c.map((x) => x * Math.sin(ph)), n, -Math.cos(ph)), p = add(add(add(o, c, rho * Math.sin(ph)), n, rho * (1 - Math.cos(ph))), nr, th);
    const e = step(0.32, 0.0, edge) * (inside ? 1 : 0.8), t = step(0, 0.25, j), col = inside ? back.map((_, k) => mix(mix(inner[k] * 0.35, inner[k], t), rim[k], e * 0.8)) : back.map((x, k) => mix(x, rim[k], Math.max(e * 0.6, step(0.8, 1, j) * 0.7)));
    return { p, n: norm(add(inside ? nr.map((x) => -x) : nr, d, 0.15)), rgb: col, extra: [inside ? mix(0.35, 0.9, t) : mix(0.75, 1, t), inside ? fur[1] * (0.35 + 0.65 * edge) * (1 - 0.5 * j) : fur[0] * (1 - 0.35 * j), 0, MAT.coat], flow: d, uv: [s * w + (inside ? 0.5 : 0), j * len], w: { [bone]: step(-0.02, 0.16, j) * 0.9 + 0.1, head: 0.9 * (1 - step(-0.02, 0.16, j)) } };
  });
  const back0 = layer(false); for (const v of back0.v) if (root && dot(add(v.p, base, -1), d) < 0.001) v.p = add(v.p, d, -root); return [back0, layer(true)];
}
/** Curved cone for claws and teeth. bend pulls the tip toward `curl`, flat widens it across the curl, a small taper leaves the tip blunt. */
export function spike({ base, dir, len, r, curl = [0, -1, 0], bend = 0.3, flat = 0.75, taper = 0.75, rgb, tip, extra, w, seg = 6, rings = 4 }) {
  const d = norm(dir), u = norm(cross(d, curl)), v = cross(u, d); return [grid(seg, rings, (i, j) => { const t = j, R = r * Math.pow(1 - t, taper) + 1e-4, a = i * 6.2832, o = add(add(base, d, len * t), curl, len * bend * t * t), n = add(u.map((x) => x * Math.cos(a) * flat), v, Math.sin(a)); return { p: add(o, n, R), n: norm(add(n, d, r / len)), rgb: rgb.map((x, k) => mix(x, tip[k], t)), extra, w }; })];
}
export { clamp };
