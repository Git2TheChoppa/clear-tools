// Sculpts the small animals of the valley into js/world/wildlife/zoo.js.   node tools/bake-wildlife.mjs [--only=loon,fox] [--out=file.js]
// Bodies are blended distance fields (tools/sdf.mjs); wings, whiskery bits and insects are built blade by blade below. Every species has two
// levels of detail. Rest pose: facing -Z, +X on the right, feet or waterline at y = 0. Vertex colour is linear albedo with occlusion baked in,
// extra = [gloss, keep (tints leave it alone), underside brightness, thinness (sunlight glows through)].
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Sculpt, packMesh } from './sdf.mjs';

const { sin, cos, max, min, abs, hypot, PI } = Math;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), opt = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), dim = (a, k) => a.map((v) => v * k);
/** Weights sliding from bone a to bone b as `v` goes from lo to hi. */
const slide = (a, b, lo, hi, v) => { const t = smooth(lo, hi, v); return { [a]: 1 - t, [b]: t }; };
let seed = 1; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

// ---------- hand-built parts ----------
/** Triangles that skip the distance field: feathers, membranes, whole insects. */
class Kit {
  constructor(bones) { this.names = bones.map((b) => b.name); this.pos = []; this.nor = []; this.rgb = []; this.extra = []; this.si = []; this.sw = []; this.idx = []; }
  get n() { return this.pos.length / 3; }
  v(p, n, rgb, extra, bones) { const w = typeof bones === 'string' ? [[bones, 1]] : Object.entries(bones).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4); this.pos.push(...p); const l = hypot(...n) || 1; this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.rgb.push(...rgb.map((c) => clamp(c))); this.extra.push(...extra.map((c) => clamp(c))); const s = w.reduce((q, e) => q + e[1], 0); for (let i = 0; i < 4; i++) { const id = i < w.length ? this.names.indexOf(w[i][0]) : 0; if (id < 0) throw new Error('no bone ' + w[i][0]); this.si.push(id); this.sw.push(i < w.length ? w[i][1] / s : 0); } return this.n - 1; }
  /** Wound so that the side the normals point to is the front. */
  tri(a, b, c) { const P = this.pos, N = this.nor, e = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), f = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; let d = 0; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) d += n[k] * N[i * 3 + k]; if (d < 0) this.idx.push(a, c, b); else this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Rows of vertices -> a sheet. */
  sheet(rows) { for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < rows[r].length; c++) this.quad(rows[r][c], rows[r + 1][c], rows[r + 1][c + 1], rows[r][c + 1]); }
  /** Everything added since vertex `from`, again on the other side. */
  mirror(from, fromIdx) { const n = this.n, flip = (i) => { const m = this.names[i], f = m.endsWith('R') ? m.slice(0, -1) + 'L' : m; return max(0, this.names.indexOf(f)); }; for (let i = from; i < n; i++) { this.pos.push(-this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]); this.nor.push(-this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]); this.rgb.push(...this.rgb.slice(i * 3, i * 3 + 3)); this.extra.push(...this.extra.slice(i * 4, i * 4 + 4)); this.sw.push(...this.sw.slice(i * 4, i * 4 + 4)); for (let k = 0; k < 4; k++) this.si.push(flip(this.si[i * 4 + k])); } const e = this.idx.length; for (let i = fromIdx; i < e; i += 3) this.idx.push(this.idx[i] - from + n, this.idx[i + 2] - from + n, this.idx[i + 1] - from + n); }
  mesh() { return { n: this.n, idx: Uint32Array.from(this.idx), pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), rgb: Float32Array.from(this.rgb), extra: Float32Array.from(this.extra), si: Uint8Array.from(this.si), sw: Float32Array.from(this.sw) }; }
}
const join = (...ms) => { const o = { n: 0, idx: [], pos: [], nor: [], rgb: [], extra: [], si: [], sw: [] }; for (const m of ms.filter(Boolean)) { for (const i of m.idx) o.idx.push(i + o.n); for (const k of ['pos', 'nor', 'rgb', 'extra', 'si', 'sw']) for (const v of m[k]) o[k].push(v); o.n += m.n; } return { n: o.n, idx: Uint32Array.from(o.idx), pos: Float32Array.from(o.pos), nor: Float32Array.from(o.nor), rgb: Float32Array.from(o.rgb), extra: Float32Array.from(o.extra), si: Uint8Array.from(o.si), sw: Float32Array.from(o.sw) }; };

/**
 * A pair of wings, spread flat, hung on bones armR / handR (and armL / handL). at = shoulder, arm and hand = lengths, chord = width at the elbow.
 * point 0 = round tip with long middle feathers, 1 = falcon-sharp. slot = how far the outer feathers stand apart. Colours: feather, cover, tip.
 */
function wings(k, o, fine) {
  const v0 = k.n, i0 = k.idx.length, [sx, sy, sz] = o.at, { arm, hand, chord } = o, under = o.under ?? 0, X = (a, b = 0) => [0, a, under, b];
  const blade = (x, z, ang, len, w, y, col, tip, bone, square) => {
    const dx = cos(ang), dz = sin(ang), rows = fine ? square ? [[0, 0.8], [0.5, 1], [0.93, 0.95], [1, 0.55]] : [[0, 0.7], [0.45, 1], [0.84, 0.86], [1, 0.22]] : [[0, 0.8], [0.7, 1], [1, 0.3]], out = [];
    for (const [t, q] of rows) { const l = t * len, h = (w * q) / 2, c = mix(col, tip, smooth(0.72, 0.95, t) * o.tipped); const px = x + dx * l, pz = z + dz * l, py = y - t * t * len * 0.04; out.push([[1, h], [-1, h]].map(([s, e]) => k.v([sx + px + s * e * dz, sy + py + s * e * 0.12, sz + pz - s * e * dx], [s * 0.18 * dz, 1, -s * 0.18 * dx], dim(c, s > 0 ? 1.06 : 0.86), X(0, 0.75), bone))); }
    k.sheet(out);
  };
  const n1 = fine ? o.primaries ?? 10 : 4, n2 = fine ? o.secondaries ?? 10 : 3;
  for (let i = 0; i < n1; i++) {
    const t = i / (n1 - 1), ang = lerp(1.42, o.sweep ?? 0.12, t ** 0.85), len = hand * lerp(lerp(0.62, 0.95, sin(min(1, t * 1.15) * PI * 0.62)), lerp(0.5, 1, t ** 1.2), o.point), w = (hand * lerp(0.2, 0.16, t) * (fine ? 1 : 2.6)) * (1 - 0.45 * (o.slot ?? 0) * smooth(0.45, 0.8, t));
    blade(arm + hand * 0.34 * t, chord * lerp(0.05, -0.12, t), ang, len, w, 0.002 - i * 0.0006, dim(o.feather, rnd(0.88, 1.1)), o.tip ?? o.feather, 'handR');
  }
  for (let i = 0; i < n2; i++) { const t = i / (n2 - 1), x = arm * lerp(0.08, 1.02, t), speculum = o.speculum && t > 0.3 && t < 0.95; blade(x, chord * 0.02, lerp(1.62, 1.46, t), chord * lerp(0.8, 0.92, t), (arm / n2) * 1.75, 0.004 + rnd(0, 0.001), speculum ? o.speculum : dim(o.feather, rnd(0.88, 1.1)), speculum ? [0.6, 0.6, 0.6] : o.tip ?? o.feather, 'armR', true); }
  // The front of the wing: arm, wrist and the small feathers that cover the roots of the long ones.
  const cols = fine ? 7 : 4, rows = fine ? [[-0.2, -0.004, 0], [-0.16, 0.012, 0.6], [0.06, 0.016, 1], [0.34, 0.01, 1]] : [[-0.18, 0.004, 0.5], [0.34, 0.01, 1]], sheet = rows.map(() => []);
  for (let c = 0; c < cols; c++) { const t = c / (cols - 1), x = t * (arm + hand * 0.42), taper = lerp(1, 0.42, smooth(0.45, 1, t)), bow = -chord * 0.16 * sin(clamp(x / arm) * PI * 0.62) * (o.bow ?? 1); rows.forEach(([z, y, up], r) => sheet[r].push(k.v([sx + x, sy + y * taper * (chord / 0.2), sz + bow + z * chord * taper], [0, up ? 1 : 0.3, up ? 0.12 * (r - 1.5) : -1], dim(mix(o.cover, o.cover2 ?? o.cover, smooth(0.1, 0.34, z)), rnd(0.92, 1.08)), X(0, 0.25), slide('armR', 'handR', arm * 0.86, arm * 1.14, x)))); }
  k.sheet(sheet); k.mirror(v0, i0);
}
/** Tail feathers in a fan around bone `tail`. wedge > 0: long in the middle, < 0: forked. */
function fan(k, { at, len, width, n = 9, spread = 0.5, wedge = 0, col, tip = col, tipped = 0, tilt = 0, under = 0 }, fine) {
  const m = fine ? n : 3; for (let i = 0; i < m; i++) { const t = m > 1 ? (i / (m - 1)) * 2 - 1 : 0, a = t * spread, l = len * (1 - abs(t) * wedge), w = (width / m) * (fine ? 1.7 : 1.5), dx = sin(a), dz = cos(a), rows = []; for (const [q, e] of fine ? [[0, 0.7], [0.6, 1], [0.92, 0.9], [1, 0.4]] : [[0, 0.8], [1, 0.9]]) { const c = mix(dim(col, rnd(0.9, 1.1)), tip, tipped * smooth(0.8, 0.95, q)), x = at[0] + t * width * 0.18 + dx * l * q, z = at[2] + dz * l * q, y = at[1] + tilt * l * q - abs(t) * len * 0.07 * q; rows.push([1, -1].map((s) => k.v([x + (s * e * w * dz) / 2, y, z - (s * e * w * dx) / 2], [t * 0.2, 1, 0], dim(c, s > 0 ? 1.05 : 0.9), [0, 0, under, 0.6], 'tail'))); } k.sheet(rows); }
}

// ---------- species ----------
const WHITE = [0.76, 0.75, 0.72], INK = [0.014, 0.0135, 0.014], EYE = [0.012, 0.009, 0.007];
/** Bones every bird has. neck is optional; legs hang from the body. */
function birdBones(s, { body, neck, neck2, head, tail, wing, arm, leg, foot }) {
  s.bone('body', null, body); let up = 'body'; if (neck) { s.bone('neck', 'body', neck); up = 'neck'; } if (neck2) { s.bone('neck2', up, neck2); up = 'neck2'; } s.bone('head', up, head).bone('tail', 'body', tail); s.bonePair('arm', 'body', wing).bonePair('hand', 'arm', [wing[0] + arm, wing[1], wing[2]]); if (leg) s.bonePair('leg', 'body', leg); if (foot) s.bonePair('foot', 'leg', foot); return s;
}
const legWeights = (y0, y1) => (x, y) => slide(x > 0 ? 'footR' : 'footL', x > 0 ? 'legR' : 'legL', y0, y1, y);
/** Three toes forward, one back. */
const toes = (s, x, z, len, r, o = {}) => { for (const a of [-0.45, 0, 0.45]) s.cone([x, r, z], [x + sin(a) * len, r * 0.7, z - cos(a) * len], r, r * 0.6, { bone: 'footR', k: 0.004, mirror: true, group: 'leg', tag: 'leg', ...o }); s.cone([x, r, z], [x, r * 0.7, z + len * 0.7], r, r * 0.5, { bone: 'footR', k: 0.004, mirror: true, group: 'leg', tag: 'leg', ...o }); };
/** Eyes are too small for the distance field, so they are set in afterwards: little glossy spheres, lids and all. */
const eyes = (s, at, r, o = {}) => { s.eyes = { at, r, col: EYE, bone: 'head', ...o }; };
function gem(k, { at: [x, y, z], r, col, iris, bone, squash = 1 }, level) {
  const v0 = k.n, i0 = k.idx.length, seg = [4, 6, 12][level], rows = []; for (let j = 0; j <= seg / 2; j++) { const a = (j / (seg / 2)) * PI, row = []; for (let i = 0; i <= seg; i++) { const b = (i / seg) * PI * 2, n = [cos(a), sin(a) * cos(b), sin(a) * sin(b)]; row.push(k.v([x + n[0] * r * squash, y + n[1] * r, z + n[2] * r], n, iris && (iris.z ? -n[2] : n[0]) < iris.cut ? iris.col : col, [1, 1, 0, 0], bone)); } rows.push(row); } k.sheet(rows); k.mirror(v0, i0);
}

const ZOO = {
  loon: () => {
    const s = birdBones(new Sculpt(), { body: [0, 0.03, 0.05], neck: [0, 0.05, -0.19], neck2: [0, 0.16, -0.265], head: [0, 0.25, -0.285], tail: [0, 0.02, 0.28], wing: [0.085, 0.075, -0.12], arm: 0.27, leg: [0.06, -0.03, 0.24] });
    s.ball([0, -0.005, 0.03], [0.125, 0.112, 0.32], { bone: 'body', k: 0.06 }).ball([0, 0.0, -0.18], [0.096, 0.098, 0.13], { bone: 'body', k: 0.08 }).cone([0, 0.0, 0.26], [0, 0.012, 0.4], 0.052, 0.016, { bone: 'tail', k: 0.05, oval: { axis: [0, 1, 0], k: 0.55 } });
    s.tube([[0, 0.02, -0.2, 0.07], [0, 0.1, -0.262, 0.05], [0, 0.18, -0.282, 0.041], [0, 0.246, -0.3, 0.039]], { bones: ['body', 'neck', 'neck2', 'head'], k: 0.05 });
    s.ball([0, 0.262, -0.322], [0.0365, 0.041, 0.064], { bone: 'head', k: 0.02, rot: [0.06, 0, 0] }).cone([0, 0.259, -0.372], [0, 0.254, -0.468], 0.0165, 0.0025, { bone: 'head', k: 0.012, tag: 'bill', oval: { axis: [1, 0, 0], k: 0.62 } });
    eyes(s, [0.0295, 0.274, -0.348], 0.0082, { iris: { cut: 0.8, col: [0.45, 0.02, 0.01] } }); s.cone([0.055, -0.05, 0.28], [0.075, -0.07, 0.4], 0.016, 0.03, { bone: 'legR', mirror: true, group: 'leg', tag: 'leg', k: 0.01, oval: { axis: [0, 1, 0], k: 0.35 } });
    return { s, res: 0.0105, tris: [950, 170], kit(k, fine) { wings(k, { at: [0.085, 0.075, -0.12], arm: 0.27, hand: 0.33, chord: 0.115, point: 1, slot: 0, sweep: 0.1, primaries: 9, secondaries: 9, tipped: 0, under: 0.85, feather: [0.02, 0.019, 0.02], cover: [0.022, 0.022, 0.024] }, fine); },
      paint: (v) => { const t = v.tags, top = smooth(0.012, 0.045, v.y + v.ny * 0.03); let c = mix(WHITE, INK, top); if (v.z < -0.16) c = mix(WHITE, INK, smooth(0.068, 0.092, v.y + (v.z + 0.2) * 0.4)); c = mix(c, [0.012, 0.02, 0.017], smooth(0.19, 0.21, v.y)); let gl = 0.15 * smooth(0.19, 0.21, v.y); if (t.bill > 0.5) { c = [0.02, 0.021, 0.024]; gl = 0.7; } if (t.leg > 0.5) c = [0.05, 0.05, 0.055]; return { rgb: c, gl }; } };
  },
  duck: () => {
    const s = birdBones(new Sculpt(), { body: [0, 0.05, 0.03], neck: [0, 0.075, -0.13], head: [0, 0.165, -0.165], tail: [0, 0.075, 0.18], wing: [0.062, 0.1, -0.075], arm: 0.17, leg: [0.04, -0.01, 0.06], foot: [0.045, -0.055, 0.07] });
    s.ball([0, 0.035, 0.015], [0.085, 0.076, 0.185], { bone: 'body', k: 0.04 }).ball([0, 0.035, -0.115], [0.07, 0.07, 0.075], { bone: 'body', k: 0.05 }).cone([0, 0.055, 0.15], [0, 0.092, 0.262], 0.045, 0.012, { bone: 'tail', k: 0.05, oval: { axis: [0, 1, 0], k: 0.5 } });
    s.cone([0.052, 0.078, -0.06], [0.03, 0.09, 0.17], 0.042, 0.012, { bone: 'body', k: 0.014, mirror: true, tag: 'wing', oval: { axis: [1, 0.6, 0], k: 0.55 } });
    s.tube([[0, 0.06, -0.135, 0.05], [0, 0.115, -0.158, 0.032], [0, 0.165, -0.168, 0.029]], { bones: ['body', 'neck', 'head'], k: 0.035 }).ball([0, 0.186, -0.182], [0.0285, 0.033, 0.041], { bone: 'head', k: 0.018 });
    s.cone([0, 0.18, -0.213], [0, 0.171, -0.264], 0.0125, 0.0105, { bone: 'head', k: 0.012, tag: 'bill', oval: { axis: [0, 1, 0.15], k: 0.5 } }); eyes(s, [0.0238, 0.1945, -0.1945], 0.0056);
    s.cone([0.042, -0.012, 0.06], [0.045, -0.055, 0.07], 0.007, 0.006, { bone: legWeights(-0.052, -0.044), mirror: true, group: 'leg', tag: 'leg', k: 0.004 }).cone([0.045, -0.058, 0.075], [0.047, -0.062, 0.02], 0.008, 0.022, { bone: 'footR', mirror: true, group: 'leg', tag: 'leg', k: 0.004, oval: { axis: [0, 1, 0], k: 0.25 } });
    return { s, res: 0.0078, tris: [820, 160], kit(k, fine) { wings(k, { at: [0.062, 0.1, -0.075], arm: 0.17, hand: 0.24, chord: 0.105, point: 0.9, slot: 0, sweep: 0.12, primaries: 9, secondaries: 8, tipped: 0.4, tip: [0.3, 0.28, 0.25], under: 0.75, speculum: [0.03, 0.035, 0.2], feather: [0.12, 0.1, 0.082], cover: [0.2, 0.18, 0.155] }, fine); },
      paint: (v) => { const t = v.tags, side = abs(v.x); let c = mix([0.44, 0.43, 0.41], [0.2, 0.165, 0.13], smooth(0.06, 0.1, v.y)), gl = 0; c = mix(c, [0.105, 0.042, 0.02], smooth(-0.075, -0.1, v.z) * smooth(0.13, 0.1, v.y)); if (t.wing > 0.4) c = mix([0.3, 0.27, 0.23], [0.155, 0.125, 0.098], smooth(-0.02, 0.1, v.z)); c = mix(c, INK, smooth(0.135, 0.155, v.z) * smooth(0.21, 0.19, v.z)); c = mix(c, [0.62, 0.6, 0.56], smooth(0.195, 0.21, v.z)); c = mix(c, WHITE, smooth(0.112, 0.118, v.y) * smooth(-0.09, -0.1, v.z)); const hd = smooth(0.124, 0.13, v.y) * smooth(-0.09, -0.11, v.z); c = mix(c, [0.008, 0.075, 0.035], hd); gl = 0.45 * hd; if (t.bill > 0.45) { c = [0.42, 0.34, 0.05]; gl = 0.4; } if (t.leg > 0.5) c = [0.6, 0.16, 0.02]; return { rgb: c, gl, keep: t.bill > 0.45 || t.leg > 0.5 ? 1 : 0, side }; } };
  },
  goose: () => {
    const s = birdBones(new Sculpt(), { body: [0, 0, 0.03], neck: [0, 0.02, -0.2], neck2: [0, 0.035, -0.36], head: [0, 0.045, -0.52], tail: [0, 0.01, 0.27], wing: [0.085, 0.06, -0.1], arm: 0.33 });
    s.ball([0, 0, 0.0], [0.115, 0.108, 0.27], { bone: 'body', k: 0.06 }).ball([0, -0.005, -0.15], [0.092, 0.092, 0.12], { bone: 'body', k: 0.08 }).cone([0, 0.012, 0.2], [0, 0.02, 0.38], 0.06, 0.018, { bone: 'tail', k: 0.05, oval: { axis: [0, 1, 0], k: 0.42 } });
    s.tube([[0, 0.012, -0.22, 0.062], [0, 0.03, -0.32, 0.036], [0, 0.04, -0.44, 0.029], [0, 0.048, -0.54, 0.028]], { bones: ['body', 'neck', 'neck2', 'head'], k: 0.05 }).ball([0, 0.054, -0.565], [0.0285, 0.031, 0.05], { bone: 'head', k: 0.018 }).cone([0, 0.05, -0.605], [0, 0.043, -0.662], 0.016, 0.008, { bone: 'head', k: 0.012, tag: 'bill', oval: { axis: [0, 1, 0], k: 0.7 } }); eyes(s, [0.0245, 0.062, -0.578], 0.0055);
    return { s, res: 0.0112, tris: [650, 150], kit(k, fine) { wings(k, { at: [0.085, 0.06, -0.1], arm: 0.33, hand: 0.42, chord: 0.21, point: 0.45, slot: 0.55, sweep: 0.1, primaries: 10, secondaries: 10, tipped: 0.3, tip: [0.12, 0.1, 0.08], under: 0.34, feather: [0.034, 0.028, 0.022], cover: [0.15, 0.112, 0.083], cover2: [0.1, 0.075, 0.056] }, fine); fan(k, { at: [0, 0.022, 0.31], len: 0.12, width: 0.15, n: 7, spread: 0.45, col: [0.016, 0.014, 0.013] }, fine); },
      paint: (v) => { const t = v.tags; let c = mix([0.42, 0.36, 0.29], [0.115, 0.084, 0.06], smooth(-0.03, 0.045, v.y)); c = mix(c, [0.46, 0.4, 0.33], smooth(-0.14, -0.2, v.z) * smooth(0.05, 0.0, v.y)); c = mix(c, WHITE, smooth(0.13, 0.18, v.z) * smooth(0.02, -0.02, v.y)); c = mix(c, WHITE, smooth(0.225, 0.24, v.z) * smooth(0.3, 0.285, v.z)); c = mix(c, INK, smooth(-0.262, -0.275, v.z)); const chin = hypot((v.z + 0.548) / 0.022, (v.y - 0.04) / 0.026); c = mix(c, WHITE, smooth(1.05, 0.9, chin)); return { rgb: c, gl: t.bill > 0.5 ? 0.5 : 0 }; } };
  },
  raven: () => {
    const s = birdBones(new Sculpt(), { body: [0, 0.2, 0.03], neck: [0, 0.255, -0.09], head: [0, 0.315, -0.135], tail: [0, 0.165, 0.15], wing: [0.06, 0.245, -0.055], arm: 0.24, leg: [0.036, 0.135, 0.03], foot: [0.04, 0.012, 0.0] });
    s.ball([0, 0.2, 0.0], [0.074, 0.078, 0.15], { rot: [0.42, 0, 0], bone: 'body', k: 0.05 }).ball([0, 0.232, -0.075], [0.066, 0.07, 0.08], { bone: 'body', k: 0.05 }).cone([0, 0.18, 0.1], [0, 0.145, 0.2], 0.045, 0.02, { bone: 'tail', k: 0.05, oval: { axis: [0, 1, 0.3], k: 0.5 } });
    s.cone([0.052, 0.235, -0.05], [0.026, 0.142, 0.225], 0.044, 0.014, { bone: 'body', k: 0.012, mirror: true, tag: 'wing', oval: { axis: [1, 0.4, 0], k: 0.5 } });
    s.tube([[0, 0.245, -0.085, 0.056], [0, 0.285, -0.118, 0.047], [0, 0.318, -0.14, 0.04]], { bones: ['body', 'neck', 'head'], k: 0.04 }).ball([0, 0.328, -0.153], [0.034, 0.036, 0.045], { bone: 'head', k: 0.02 }).ball([0, 0.285, -0.148], [0.026, 0.03, 0.026], { bone: 'neck', k: 0.02 });
    s.tube([[0, 0.327, -0.185, 0.0155], [0, 0.325, -0.218, 0.0135], [0, 0.315, -0.248, 0.004]], { bone: 'head', k: 0.01, tag: 'bill', oval: { axis: [1, 0, 0], k: 0.62 } }); eyes(s, [0.0265, 0.336, -0.172], 0.0056);
    s.cone([0.034, 0.16, 0.025], [0.04, 0.085, 0.015], 0.026, 0.009, { bone: 'legR', mirror: true, group: 'leg', k: 0.02 }).cone([0.04, 0.085, 0.015], [0.04, 0.012, 0.0], 0.0065, 0.0055, { bone: legWeights(0.012, 0.03), mirror: true, group: 'leg', tag: 'leg', k: 0.006 }); toes(s, 0.04, 0.0, 0.045, 0.0055); s.link('leg', 0.02);
    return { s, res: 0.0082, tris: [950, 170], kit(k, fine) { wings(k, { at: [0.06, 0.245, -0.055], arm: 0.24, hand: 0.37, chord: 0.19, point: 0.2, slot: 0.9, sweep: 0.14, primaries: 10, secondaries: 9, tipped: 0, feather: [0.013, 0.013, 0.016], cover: [0.014, 0.014, 0.018] }, fine); fan(k, { at: [0, 0.158, 0.15], len: 0.2, width: 0.17, n: 9, spread: 0.3, wedge: 0.3, col: [0.013, 0.013, 0.016], tilt: -0.3 }, fine); },
      paint: (v) => { const t = v.tags; let c = [0.0135, 0.0135, 0.017], gl = 0.42; if (t.bill > 0.5) { c = [0.018, 0.018, 0.02]; gl = 0.6; } if (t.leg > 0.5) { c = [0.02, 0.019, 0.019]; gl = 0.3; } return { rgb: c, gl }; } };
  },
  jay: () => {
    const s = birdBones(new Sculpt(), { body: [0, 0.078, 0.012], neck: [0, 0.108, -0.03], head: [0, 0.124, -0.045], tail: [0, 0.066, 0.055], wing: [0.031, 0.098, -0.018], arm: 0.085, leg: [0.014, 0.046, 0.008], foot: [0.016, 0.006, -0.002] });
    s.ball([0, 0.078, 0.0], [0.0375, 0.0375, 0.058], { rot: [0.5, 0, 0], bone: 'body', k: 0.02 }).ball([0, 0.082, -0.021], [0.0345, 0.035, 0.034], { bone: 'body', k: 0.02 }).cone([0, 0.066, 0.045], [0, 0.056, 0.085], 0.019, 0.0085, { bone: 'tail', k: 0.02, oval: { axis: [0, 1, 0.25], k: 0.6 } });
    s.cone([0.0265, 0.094, -0.014], [0.0135, 0.059, 0.078], 0.0205, 0.006, { bone: 'body', k: 0.0045, mirror: true, tag: 'wing', oval: { axis: [1, 0.35, 0], k: 0.48 } });
    s.ball([0, 0.1055, -0.034], [0.0305, 0.03, 0.03], { bone: slideHead, k: 0.018 }).ball([0, 0.1285, -0.0475], [0.0268, 0.0255, 0.0285], { bone: 'head', k: 0.014 }).ball([0, 0.1215, -0.0625], [0.0165, 0.0135, 0.0165], { bone: 'head', k: 0.01 });
    s.cone([0, 0.1225, -0.074], [0, 0.1195, -0.0945], 0.0062, 0.0014, { bone: 'head', k: 0.0035, tag: 'bill', oval: { axis: [1, 0, 0], k: 0.72 } }); eyes(s, [0.0212, 0.1312, -0.0592], 0.0041);
    s.cone([0.0135, 0.055, 0.004], [0.0155, 0.036, 0.004], 0.0115, 0.0036, { bone: 'legR', mirror: true, group: 'leg', k: 0.008 }).cone([0.0155, 0.036, 0.004], [0.016, 0.006, -0.002], 0.0023, 0.002, { bone: legWeights(0.007, 0.013), mirror: true, group: 'leg', tag: 'leg', k: 0.002 }); toes(s, 0.016, -0.002, 0.0165, 0.0019); s.link('leg', 0.008); s.bone('perch', null, [0, -0.007, 0]);
    const slate = [0.098, 0.102, 0.114], pale = [0.4, 0.39, 0.37];
    return { s, res: 0.0021, tris: [2850, 560, 130], detail: (x, y, z, t) => (t.bill || t.leg ? 0 : 0.0004 * sin(z * 900 + y * 500) * sin(y * 1100 + x * 700)), kit(k, fine) { wings(k, { at: [0.031, 0.098, -0.018], arm: 0.085, hand: 0.125, chord: 0.085, point: 0.12, slot: 0.35, sweep: 0.2, primaries: 10, secondaries: 9, tipped: 0.7, tip: [0.45, 0.44, 0.42], under: 0.3, feather: slate, cover: [0.12, 0.124, 0.134] }, fine); fan(k, { at: [0, 0.062, 0.062], len: 0.128, width: 0.044, n: 9, spread: 0.1, wedge: 0.14, col: slate, tip: [0.5, 0.49, 0.47], tipped: 0.85, tilt: -0.16 }, fine); twig(k, fine); },
      paint: (v) => {
        const t = v.tags; let c = mix([0.43, 0.42, 0.395], [0.135, 0.139, 0.15], smooth(-0.5, 0.35, v.ny + (v.z + 0.01) * 6 + (v.y - 0.08) * 6)), gl = 0, keep = 0; if (t.wing > 0.5) c = mix([0.12, 0.124, 0.135], slate, smooth(0.0, 0.05, v.z));
        const hx = abs(v.x), hz = v.z + 0.0475, hy = v.y - 0.1285; const head = smooth(0.098, 0.108, v.y - (v.z + 0.03) * 0.5); const cap = smooth(-0.004, 0.004, hz + (hx - 0.012) * 0.25 - 0.002 + max(0, -hy) * 0.8) * smooth(-0.017, -0.009, hy + hz * 0.25);
        c = mix(c, mix(WHITE, [0.034, 0.036, 0.041], cap), head); const line = smooth(0.0034, 0.0012, abs(hy - 0.002 - hz * 0.12)) * smooth(-0.013, -0.008, hz); c = mix(c, [0.04, 0.041, 0.046], line * head * 0.8); if (v.z < -0.0762 - max(0, Math.hypot(v.x, v.y - 0.1218) - 0.0046) * 1.4) { c = [0.016, 0.015, 0.016]; gl = 0.6; } if (t.leg > 0.5) { c = [0.03, 0.028, 0.028]; gl = 0.35; } return { rgb: c, gl, keep };
      } };
  },
  owl: () => {
    const s = birdBones(new Sculpt(), { body: [0, 0.3, 0.02], head: [0, 0.49, -0.005], tail: [0, 0.15, 0.09], wing: [0.1, 0.42, 0.0], arm: 0.32, leg: [0.045, 0.12, -0.01], foot: [0.045, 0.02, -0.02] });
    s.ball([0, 0.28, 0.01], [0.115, 0.2, 0.11], { rot: [-0.12, 0, 0], bone: 'body', k: 0.06 }).ball([0, 0.4, -0.01], [0.11, 0.1, 0.1], { bone: 'body', k: 0.08 }).cone([0.085, 0.4, 0.015], [0.035, 0.12, 0.085], 0.065, 0.018, { bone: 'body', k: 0.02, mirror: true, tag: 'wing', oval: { axis: [1, 0, -0.3], k: 0.5 } }).cone([0, 0.19, 0.06], [0, 0.06, 0.125], 0.055, 0.03, { bone: 'tail', k: 0.05, oval: { axis: [0, 0.4, 1], k: 0.45 } });
    s.ball([0, 0.525, 0.0], [0.13, 0.118, 0.112], { bone: 'head', k: 0.05 }).ball([0.045, 0.52, -0.066], [0.066, 0.078, 0.044], { bone: 'head', k: 0.012, mirror: true, groupMirror: false }).cone([0, 0.53, -0.112], [0, 0.488, -0.13], 0.012, 0.006, { bone: 'head', k: 0.008, tag: 'bill' }); eyes(s, [0.044, 0.53, -0.106], 0.0135, { iris: { z: true, cut: 0.86, col: [0.8, 0.5, 0.02] } });
    s.cone([0.045, 0.14, -0.015], [0.045, 0.03, -0.02], 0.045, 0.028, { bone: legWeights(0.02, 0.06), mirror: true, group: 'leg', k: 0.03 }).ball([0.045, 0.02, -0.035], [0.034, 0.02, 0.05], { bone: 'footR', mirror: true, group: 'leg', k: 0.02 }); s.link('leg', 0.04);
    s.cone([0, -0.02, -0.03], [0, -0.03, 0.42], 0.034, 0.045, { bone: 'perch', group: 'perch', tag: 'perch', k: 0.01 }); s.link('perch', 0.0); s.bone('perch', null, [0, -0.03, 0.4]);
    return { s, res: 0.0135, tris: [1200, 200], kit(k, fine) { wings(k, { at: [0.1, 0.42, 0.0], arm: 0.32, hand: 0.42, chord: 0.28, point: 0.05, slot: 0.7, sweep: 0.16, primaries: 10, secondaries: 10, tipped: 0.2, tip: [0.09, 0.08, 0.07], under: 0.42, feather: [0.13, 0.115, 0.098], cover: [0.17, 0.155, 0.135] }, fine); fan(k, { at: [0, 0.13, 0.1], len: 0.17, width: 0.15, n: 7, spread: 0.2, wedge: 0.12, col: [0.13, 0.115, 0.1], tilt: -1.9 }, fine); },
      paint: (v) => { const t = v.tags; let c = mix([0.21, 0.195, 0.175], [0.145, 0.13, 0.114], smooth(-0.3, 0.6, v.nz)), gl = 0, keep = 0; if (t.bill > 0.4) { c = [0.5, 0.36, 0.08]; gl = 0.4; } if (t.perch > 0.5) { c = v.z < -0.045 ? [0.3, 0.21, 0.13] : [0.085, 0.07, 0.058]; keep = 1; } return { rgb: c, gl, keep }; } };
  },
  // ---------- on four feet ----------
  hare: () => {
    const s = quad({ hips: [0, 0.18, 0.1], chest: [0, 0.165, -0.06], neck: [0, 0.185, -0.12], head: [0, 0.215, -0.15], tail: [0, 0.17, 0.2], fem: [0.045, 0.165, 0.12], tib: [0.055, 0.075, 0.055], met: [0.055, 0.045, 0.155], hum: [0.034, 0.13, -0.085], rad: [0.034, 0.075, -0.075] }); s.bonePair('ear', 'head', [0.012, 0.255, -0.142]);
    const spine = (x, y, z) => slide('chest', 'hips', -0.05, 0.08, z);
    s.ball([0, 0.16, 0.02], [0.062, 0.066, 0.155], { bone: spine, k: 0.05 }).ball([0, 0.168, 0.105], [0.068, 0.074, 0.088], { bone: 'hips', k: 0.05 }).ball([0, 0.152, -0.09], [0.05, 0.056, 0.062], { bone: 'chest', k: 0.05 }).cone([0, 0.165, -0.115], [0, 0.205, -0.15], 0.042, 0.034, { bone: slideTo('neck', 'head', 1, 0.17, 0.21), k: 0.04 });
    s.ball([0, 0.224, -0.17], [0.0325, 0.035, 0.046], { bone: 'head', k: 0.02 }).ball([0, 0.211, -0.205], [0.0205, 0.0205, 0.026], { bone: 'head', k: 0.018 }); eyes(s, [0.0272, 0.2335, -0.1785], 0.0084, { iris: { cut: 0.55, col: [0.16, 0.08, 0.03] } });
    s.tube([[0.013, 0.25, -0.143, 0.011], [0.02, 0.295, -0.133, 0.0165], [0.026, 0.337, -0.122, 0.014], [0.029, 0.362, -0.116, 0.004]], { bone: 'earR', k: 0.01, mirror: true, group: 'ear', tag: 'ear', oval: { axis: [0.25, 0, 1], k: 0.36 } }); s.link('ear', 0.012);
    s.ball([0.05, 0.135, 0.105], [0.034, 0.062, 0.066], { bone: 'femR', k: 0.03, mirror: true, group: 'leg' }).cone([0.055, 0.085, 0.07], [0.055, 0.045, 0.15], 0.022, 0.013, { bone: 'tibR', k: 0.02, mirror: true, group: 'leg' }).cone([0.055, 0.03, 0.155], [0.056, 0.013, 0.035], 0.0165, 0.0145, { bone: 'metR', k: 0.012, mirror: true, group: 'leg', tag: 'foot', oval: { axis: [0, 1, 0], k: 0.8 } });
    s.cone([0.032, 0.135, -0.09], [0.034, 0.075, -0.078], 0.024, 0.0135, { bone: 'humR', k: 0.02, mirror: true, group: 'arm' }).cone([0.034, 0.075, -0.078], [0.034, 0.014, -0.095], 0.0125, 0.0115, { bone: 'radR', k: 0.01, mirror: true, group: 'arm', tag: 'foot' }).ball([0.034, 0.0125, -0.105], [0.0125, 0.0115, 0.02], { bone: 'radR', k: 0.01, mirror: true, group: 'arm', tag: 'foot' }); s.link('leg', 0.035).link('arm', 0.03); s.ball([0, 0.182, 0.202], [0.026, 0.026, 0.028], { bone: 'tail', k: 0.012, tag: 'tail' });
    return { s, res: 0.0064, tris: [1100, 180], paint: (v) => { const t = v.tags; const out = abs(v.nx); let c = mix([0.62, 0.58, 0.51], [0.175, 0.115, 0.068], max(smooth(0.1, 0.135, v.y + v.ny * 0.03), smooth(0.35, 0.8, out) * smooth(0.02, 0.06, v.y))), gl = 0, keep = 0; if (t.foot > 0.5) c = mix([0.42, 0.33, 0.24], c, 0.35); if (t.tail > 0.5) c = v.y > 0.19 ? [0.07, 0.05, 0.035] : WHITE; if (t.ear > 0.5) { c = v.nz < -0.1 ? [0.36, 0.23, 0.17] : [0.17, 0.115, 0.07]; if (v.y > 0.338) { c = INK; keep = 1; } } if (v.z < -0.222) c = [0.14, 0.08, 0.06]; return { rgb: c, gl, keep, thin: t.ear > 0.5 ? 0.8 : 0 }; } };
  },
  squirrel: () => {
    const s = quad({ hips: [0, 0.052, 0.045], chest: [0, 0.05, -0.03], neck: [0, 0.056, -0.055], head: [0, 0.066, -0.07], tail: [0, 0.055, 0.075], tail2: [0, 0.062, 0.13], tail3: [0, 0.07, 0.185], fem: [0.018, 0.048, 0.05], tib: [0.024, 0.025, 0.03], met: [0.024, 0.016, 0.06], hum: [0.015, 0.042, -0.038], rad: [0.018, 0.022, -0.03] }); const spine = (x, y, z) => slide('chest', 'hips', -0.025, 0.04, z);
    s.ball([0, 0.05, 0.005], [0.0235, 0.0245, 0.066], { bone: spine, k: 0.02 }).ball([0, 0.051, 0.045], [0.027, 0.0275, 0.036], { bone: 'hips', k: 0.02 }).cone([0, 0.052, -0.045], [0, 0.063, -0.07], 0.0185, 0.0155, { bone: slideTo('neck', 'head', 2, -0.05, -0.066), k: 0.018 });
    s.ball([0, 0.068, -0.08], [0.0155, 0.0158, 0.021], { bone: 'head', k: 0.01 }).ball([0, 0.0625, -0.098], [0.009, 0.0085, 0.0105], { bone: 'head', k: 0.008 }); eyes(s, [0.0128, 0.0726, -0.0868], 0.0039); s.cone([0.01, 0.08, -0.072], [0.0135, 0.0905, -0.068], 0.0062, 0.0025, { bone: 'head', k: 0.004, mirror: true, groupMirror: false, tag: 'ear', oval: { axis: [0, 0, 1], k: 0.5 } });
    s.tube([[0, 0.056, 0.07, 0.009], [0, 0.06, 0.105, 0.0175], [0, 0.064, 0.15, 0.0235], [0, 0.068, 0.195, 0.021], [0, 0.071, 0.232, 0.006]], { bones: ['tail', 'tail', 'tail2', 'tail3', 'tail3'], k: 0.01, group: 'tail', tag: 'tail', oval: { axis: [0, 1, 0], k: 0.62 } }); s.link('tail', 0.012);
    s.ball([0.02, 0.042, 0.045], [0.014, 0.022, 0.026], { bone: 'femR', k: 0.012, mirror: true, group: 'leg' }).cone([0.024, 0.028, 0.032], [0.024, 0.016, 0.06], 0.0082, 0.0052, { bone: 'tibR', k: 0.008, mirror: true, group: 'leg' }).cone([0.024, 0.0115, 0.062], [0.025, 0.005, 0.02], 0.0058, 0.0052, { bone: 'metR', k: 0.005, mirror: true, group: 'leg' });
    s.cone([0.015, 0.044, -0.04], [0.018, 0.022, -0.03], 0.0098, 0.0055, { bone: 'humR', k: 0.01, mirror: true, group: 'arm' }).cone([0.018, 0.022, -0.03], [0.018, 0.0055, -0.043], 0.005, 0.0042, { bone: 'radR', k: 0.004, mirror: true, group: 'arm' }); s.link('leg', 0.012).link('arm', 0.01);
    return { s, res: 0.0029, tris: [1100, 180], paint: (v) => { const t = v.tags, red = [0.15, 0.056, 0.024], cream = [0.68, 0.64, 0.56]; let c = mix(cream, red, smooth(0.032, 0.045, v.y + v.ny * 0.008)), gl = 0; const line = smooth(0.0045, 0.002, abs(v.y - 0.041)) * smooth(0.6, 0.2, abs(v.ny)) * smooth(-0.035, -0.02, v.z) * smooth(0.05, 0.03, v.z); c = mix(c, INK, line * 0.8); if (v.y < 0.03) c = mix(c, red, 0.7); if (t.tail > 0.5) c = mix([0.19, 0.072, 0.027], [0.06, 0.026, 0.013], smooth(0.008, 0.0175, abs(v.x))); const ring = hypot(v.y - 0.0725, v.z + 0.086); if (v.y > 0.06 && v.z < -0.07) c = mix(c, cream, smooth(0.0085, 0.0065, ring) * 0.9); if (v.z < -0.075 && v.y < 0.063) c = cream; return { rgb: c, gl, thin: t.tail > 0.5 ? 0.5 : 0 }; } };
  },
  fox: () => {
    const s = quad({ hips: [0, 0.36, 0.19], chest: [0, 0.355, -0.1], neck: [0, 0.395, -0.21], head: [0, 0.465, -0.285], tail: [0, 0.36, 0.28], tail2: [0, 0.335, 0.42], tail3: [0, 0.31, 0.56], fem: [0.045, 0.34, 0.2], tib: [0.05, 0.21, 0.16], met: [0.05, 0.12, 0.24], hum: [0.042, 0.3, -0.14], rad: [0.045, 0.19, -0.12] }); s.bonePair('ear', 'head', [0.032, 0.52, -0.28]); const spine = (x, y, z) => slide('chest', 'hips', -0.08, 0.14, z);
    s.ball([0, 0.345, 0.02], [0.074, 0.083, 0.25], { bone: spine, k: 0.06 }).ball([0, 0.33, -0.12], [0.07, 0.092, 0.11], { bone: 'chest', k: 0.06 }).ball([0, 0.35, 0.19], [0.068, 0.08, 0.095], { bone: 'hips', k: 0.06 }).cone([0, 0.365, -0.17], [0, 0.45, -0.275], 0.07, 0.05, { bone: slideTo('neck', 'head', 2, -0.23, -0.28), k: 0.05 });
    s.ball([0, 0.475, -0.315], [0.052, 0.046, 0.062], { bone: 'head', k: 0.025 }).ball([0.03, 0.458, -0.305], [0.034, 0.03, 0.04], { bone: 'head', k: 0.02, mirror: true, groupMirror: false }).cone([0, 0.46, -0.35], [0, 0.443, -0.435], 0.026, 0.0115, { bone: 'head', k: 0.022 }).ball([0, 0.447, -0.448], [0.0095, 0.0085, 0.009], { bone: 'head', k: 0.003, tag: 'nose' }); eyes(s, [0.0285, 0.4865, -0.3605], 0.0078, { iris: { cut: 0.9, col: [0.3, 0.13, 0.02] } });
    s.cone([0.033, 0.508, -0.283], [0.046, 0.592, -0.272], 0.0275, 0.004, { bone: 'earR', k: 0.012, mirror: true, group: 'ear', tag: 'ear', oval: { axis: [0, 0, 1], k: 0.42 } }); s.link('ear', 0.015);
    s.tube([[0, 0.355, 0.265, 0.022], [0, 0.348, 0.34, 0.04], [0, 0.334, 0.44, 0.058], [0, 0.318, 0.54, 0.056], [0, 0.304, 0.62, 0.034], [0, 0.297, 0.67, 0.006]], { bones: ['tail', 'tail', 'tail2', 'tail3', 'tail3', 'tail3'], k: 0.03, group: 'tail', tag: 'tail' }); s.link('tail', 0.03);
    s.cone([0.043, 0.345, 0.2], [0.05, 0.215, 0.165], 0.056, 0.027, { bone: 'femR', k: 0.04, mirror: true, group: 'leg' }).cone([0.05, 0.21, 0.165], [0.05, 0.125, 0.238], 0.026, 0.0155, { bone: 'tibR', k: 0.02, mirror: true, group: 'leg' }).cone([0.05, 0.12, 0.238], [0.05, 0.022, 0.215], 0.0145, 0.0135, { bone: 'metR', k: 0.012, mirror: true, group: 'leg' }).ball([0.05, 0.014, 0.2], [0.0175, 0.014, 0.027], { bone: 'metR', k: 0.01, mirror: true, group: 'leg' });
    s.cone([0.042, 0.31, -0.135], [0.045, 0.19, -0.12], 0.04, 0.02, { bone: 'humR', k: 0.03, mirror: true, group: 'arm' }).cone([0.045, 0.19, -0.12], [0.045, 0.022, -0.135], 0.0175, 0.0135, { bone: 'radR', k: 0.012, mirror: true, group: 'arm' }).ball([0.045, 0.014, -0.15], [0.017, 0.014, 0.026], { bone: 'radR', k: 0.01, mirror: true, group: 'arm' }); s.link('leg', 0.05).link('arm', 0.045);
    return { s, res: 0.0115, tris: [1650, 260], paint: (v) => { const t = v.tags, red = [0.4, 0.135, 0.034], black = [0.02, 0.016, 0.014]; let c = mix(red, [0.3, 0.095, 0.03], smooth(0.2, 0.9, v.ny)), gl = 0; const low = smooth(0.235, 0.16, v.y + (v.z > 0 ? -0.02 : 0.0)); c = mix(c, WHITE, smooth(0.31, 0.27, v.y) * smooth(-0.1, 0.0, -abs(v.x) + 0.045) * (1 - low)); c = mix(c, black, low); if (v.z < -0.15 && v.y > 0.24) c = mix(c, WHITE, smooth(0.0, -0.45, v.ny + (v.z + 0.28) * 1.2 + (v.y - 0.4) * 1.5)); if (v.z < -0.3) { c = mix(c, WHITE, smooth(0.466, 0.455, v.y + (v.z + 0.36) * 0.12)); c = mix(c, black, 0.8 * smooth(0.006, 0.002, abs(v.y - 0.468 - (v.z + 0.38) * 0.25)) * smooth(-0.36, -0.37, v.z) * smooth(-0.425, -0.41, v.z)); } if (t.tail > 0.5) { c = mix(mix(red, [0.16, 0.085, 0.05], smooth(-0.3, 0.7, v.ny) * 0.6), WHITE, smooth(0.585, 0.605, v.z)); } if (t.ear > 0.5) c = v.nz > 0.1 ? black : [0.55, 0.42, 0.33]; if (v.z < -0.441) { c = INK; gl = 0.7; } return { rgb: c, gl, keep: gl > 0.5 ? 1 : 0, thin: t.ear > 0.5 ? 0.6 : 0 }; } };
  },
  beaver: () => {
    const s = new Sculpt(); s.bone('body', null, [0, 0, 0.1]).bone('head', 'body', [0, 0.02, -0.22]).bone('tail', 'body', [0, 0.0, 0.33]).bone('tail2', 'tail', [0, 0.0, 0.46]).bone('branch', 'head', [0, 0.035, -0.4]);
    s.ball([0, -0.03, 0.08], [0.135, 0.115, 0.3], { bone: 'body', k: 0.06 }).ball([0, -0.01, -0.13], [0.1, 0.092, 0.14], { bone: 'body', k: 0.07 }).ball([0, 0.028, -0.285], [0.066, 0.06, 0.092], { bone: 'head', k: 0.05 }).ball([0, 0.018, -0.36], [0.041, 0.037, 0.04], { bone: 'head', k: 0.03 }).ball([0.05, 0.075, -0.245], [0.013, 0.016, 0.009], { bone: 'head', k: 0.008, mirror: true, tag: 'ear' }).ball([0, 0.033, -0.398], [0.016, 0.011, 0.008], { bone: 'head', k: 0.006, tag: 'nose' }); eyes(s, [0.0465, 0.058, -0.312], 0.0085);
    s.cone([0, -0.01, 0.32], [0, 0, 0.4], 0.05, 0.05, { bone: 'tail', k: 0.04, oval: { axis: [0, 1, 0], k: 0.4 } }).ball([0, 0.0, 0.49], [0.076, 0.0125, 0.135], { bone: 'tail2', k: 0.02, tag: 'tail' });
    return { s, res: 0.0125, tris: [650, 140], kit(k, fine) { branch(k, fine); }, paint: (v) => { const t = v.tags; let c = mix([0.12, 0.07, 0.038], [0.075, 0.038, 0.018], smooth(-0.2, 0.7, v.ny)), gl = 0.28; if (t.tail > 0.5) { const w = abs(sin(v.x * 260) * sin(v.z * 200)); c = mix([0.03, 0.027, 0.026], [0.055, 0.05, 0.047], w); gl = 0.4; } if (t.nose > 0.5 || t.ear > 0.5) c = [0.03, 0.02, 0.016]; return { rgb: c, gl }; } };
  },
  frog: () => {
    const s = new Sculpt(); s.bone('body', null, [0, 0.03, 0.02]).bone('head', 'body', [0, 0.036, -0.01]).bonePair('fem', 'body', [0.014, 0.022, 0.038]).bonePair('tib', 'fem', [0.042, 0.02, 0.004]).bonePair('met', 'tib', [0.034, 0.008, 0.044]).bonePair('hum', 'body', [0.02, 0.022, -0.012]);
    s.ball([0, 0.029, 0.012], [0.0245, 0.0205, 0.036], { rot: [0.35, 0, 0], bone: 'body', k: 0.012 }).ball([0, 0.036, -0.026], [0.0225, 0.0145, 0.022], { rot: [0.12, 0, 0], bone: 'head', k: 0.014 }).ball([0.0125, 0.049, -0.025], [0.007, 0.0065, 0.007], { bone: 'head', k: 0.004, mirror: true, groupMirror: false }); eyes(s, [0.0155, 0.0505, -0.0275], 0.0056, { iris: { cut: 0.75, col: [0.5, 0.34, 0.03] } });
    s.cone([0.016, 0.022, 0.038], [0.042, 0.02, 0.004], 0.0115, 0.0068, { bone: 'femR', k: 0.006, mirror: true, group: 'leg' }).cone([0.042, 0.016, 0.004], [0.033, 0.009, 0.044], 0.007, 0.004, { bone: 'tibR', k: 0.003, mirror: true, group: 'leg' }).cone([0.033, 0.005, 0.044], [0.046, 0.0035, 0.004], 0.0036, 0.0058, { bone: 'metR', k: 0.002, mirror: true, group: 'leg', oval: { axis: [0, 1, 0], k: 0.4 } }).cone([0.018, 0.024, -0.012], [0.03, 0.004, -0.026], 0.0068, 0.0038, { bone: 'humR', k: 0.005, mirror: true, group: 'arm' }); s.link('leg', 0.008).link('arm', 0.006);
    return { s, res: 0.0034, tris: [520, 110], paint: (v) => { const t = v.tags; let c = mix([0.55, 0.52, 0.34], [0.085, 0.14, 0.028], smooth(-0.35, 0.15, v.ny)), gl = 0.5; const spot = sin(v.x * 330 + 1) * sin(v.z * 260 + v.x * 90); if (v.ny > 0) c = mix(c, [0.022, 0.03, 0.01], smooth(0.35, 0.55, spot)); return { rgb: c, gl }; } };
  },
  trout: () => {
    const s = new Sculpt(); s.bone('body', null, [0, 0, -0.05]).bone('mid', 'body', [0, 0, 0.03]).bone('tail', 'mid', [0, 0, 0.12]); const w = (x, y, z) => (z < 0.03 ? slide('body', 'mid', -0.04, 0.05, z) : slide('mid', 'tail', 0.06, 0.15, z));
    s.tube([[0, 0, -0.185, 0.008], [0, 0.002, -0.15, 0.028], [0, 0.003, -0.06, 0.044], [0, 0.0, 0.04, 0.037], [0, 0, 0.13, 0.017], [0, 0, 0.165, 0.0145]], { bone: w, k: 0.01, oval: { axis: [1, 0, 0], k: 0.62 } }); eyes(s, [0.0145, 0.009, -0.152], 0.0052, { bone: 'body', iris: { cut: 0.82, col: [0.5, 0.42, 0.15] } });
    const fin = (k, pts, col, bone) => { const e = pts.map((p) => k.v(p, [1, 0, 0.1], col, [0.3, 0, 0, 0.7], bone)); for (let i = 1; i + 1 < e.length; i++) k.tri(e[0], e[i], e[i + 1]); };
    return { s, res: 0.0085, tris: [260, 90], kit(k) { const olive = [0.09, 0.08, 0.03], red = [0.5, 0.12, 0.03]; fin(k, [[0, 0, 0.15], [0, 0.052, 0.215], [0, 0.012, 0.2], [0, -0.012, 0.2], [0, -0.052, 0.215]], olive, 'tail'); fin(k, [[0, 0.038, -0.02], [0, 0.075, 0.015], [0, 0.036, 0.045]], olive, 'mid'); fin(k, [[0, -0.02, 0.08], [0, -0.052, 0.115], [0, -0.014, 0.115]], red, 'mid'); const v0 = k.n, i0 = k.idx.length; fin(k, [[0.018, -0.022, -0.1], [0.05, -0.04, -0.055], [0.02, -0.028, -0.065]], red, 'body'); k.mirror(v0, i0); },
      paint: (v) => { const t = v.tags; let c = mix([0.6, 0.2, 0.05], [0.065, 0.075, 0.03], smooth(-0.35, 0.25, v.ny)); c = mix(c, [0.34, 0.33, 0.2], smooth(0.75, 0.95, sin(v.z * 210) * sin(v.y * 330 + v.z * 60) + 0.35) * smooth(-0.3, 0, v.ny)); let gl = 0.75; return { rgb: c, gl }; } };
  },
  bat: () => {
    const s = new Sculpt(); s.bone('body', null, [0, 0, 0]).bonePair('arm', 'body', [0.014, 0.006, -0.02]).bonePair('hand', 'arm', [0.1, 0.006, -0.025]);
    s.ball([0, 0, 0.005], [0.02, 0.018, 0.042], { bone: 'body', k: 0.01 }).ball([0, 0.005, -0.046], [0.0135, 0.0135, 0.0165], { bone: 'body', k: 0.01 }).cone([0.007, 0.014, -0.044], [0.012, 0.03, -0.043], 0.006, 0.0015, { bone: 'body', k: 0.004, mirror: true, tag: 'ear' });
    return { s, res: 0.0052, tris: [200, 60], kit(k, fine) {
      const v0 = k.n, i0 = k.idx.length, col = [0.045, 0.032, 0.025], X = [0.1, 0, 0, 1], n = [0, 1, 0]; const lead = [[0.014, -0.02], [0.055, -0.045], [0.1, -0.028], [0.15, -0.018], [0.2, 0.012]], trail = [[0.012, 0.045], [0.05, 0.032], [0.085, 0.062], [0.135, 0.045], [0.2, 0.014]]; const bone = (x) => (x < 0.09 ? 'armR' : x > 0.11 ? 'handR' : { armR: 0.5, handR: 0.5 });
      const rows = [lead.map(([x, z]) => k.v([x, 0.007, z], n, dim(col, 1.3), X, bone(x))), ...(fine ? [lead.map(([x, z], i) => { const [a, b] = trail[i]; return k.v([(x + a) / 2, 0.012, (z + b) / 2], n, col, X, bone((x + a) / 2)); })] : []), trail.map(([x, z]) => k.v([x, 0.004, z], n, dim(col, 0.8), X, bone(x)))]; k.sheet(rows); k.mirror(v0, i0);
    }, paint: (v) => ({ rgb: v.tags.ear > 0.5 ? [0.03, 0.022, 0.018] : [0.1, 0.066, 0.042] }) };
  },
  // ---------- small enough to build by hand ----------
  finch: () => {
    const bones = [{ name: 'body', parent: null, pos: [0, 0, 0] }, { name: 'armL', parent: 'body', pos: [-0.018, 0.012, -0.02] }, { name: 'armR', parent: 'body', pos: [0.018, 0.012, -0.02] }, { name: 'tail', parent: 'body', pos: [0, 0.004, 0.05] }];
    return { bones, build(k, fine) {
      const ring = fine ? 6 : 4, prof = [[-0.092, 0.001, 0.003], [-0.078, 0.013, 0.01], [-0.058, 0.0165, 0.008], [-0.03, 0.021, 0], [0.01, 0.023, -0.002], [0.05, 0.009, 0.003]], rows = prof.map(([z, r, y], j) => Array.from({ length: ring + 1 }, (_, i) => { const a = (i / ring) * PI * 2, x = sin(a) * r, h = cos(a) * r; return k.v([x, y + h, z], [sin(a), cos(a), j < 2 ? -0.6 : 0.1], j === 0 ? [0.03, 0.028, 0.025] : mix([0.5, 0.42, 0.32], [0.16, 0.11, 0.07], smooth(-0.4, 0.5, cos(a))), [0, 0, 0, 0], 'body'); })); k.sheet(rows);
      const t = [k.v([0, 0.004, 0.045], [0, 1, 0], [0.09, 0.075, 0.06], [0, 0, 0.4, 0.6], 'tail'), k.v([0.016, 0.003, 0.098], [0, 1, 0], [0.09, 0.075, 0.06], [0, 0, 0.4, 0.6], 'tail'), k.v([-0.016, 0.003, 0.098], [0, 1, 0], [0.09, 0.075, 0.06], [0, 0, 0.4, 0.6], 'tail')]; k.tri(t[0], t[1], t[2]);
      const v0 = k.n, i0 = k.idx.length, X = [0, 0, 0.45, 0.7], c = [0.085, 0.07, 0.055]; const L = [[0.012, -0.03], [0.055, -0.042], [0.1, -0.026], [0.135, 0.012]], T = [[0.012, 0.03], [0.05, 0.034], [0.09, 0.036], [0.137, 0.016]]; k.sheet([L.map(([x, z]) => k.v([x, 0.013, z], [0, 1, 0], dim(c, 1.4), X, 'armR')), T.map(([x, z], i) => k.v([x, 0.01, z], [0, 1, 0], i === 1 || i === 2 ? [0.2, 0.17, 0.13] : c, X, 'armR'))]); k.mirror(v0, i0);
    } };
  },
  butterfly: () => {
    const bones = [{ name: 'body', parent: null, pos: [0, 0, 0] }, { name: 'armL', parent: 'body', pos: [-0.002, 0.002, 0] }, { name: 'armR', parent: 'body', pos: [0.002, 0.002, 0] }];
    return { bones, build(k, fine) {
      for (const [a, b, r] of [[-0.018, 0.022, 0.0026]]) { const e = [[-1, 0], [0, 1], [1, 0], [0, -1]].map(([x, y]) => [k.v([x * r, y * r, a], [x, y, -0.5], INK, [0, 1, 0, 0], 'body'), k.v([x * r * 0.5, y * r * 0.5, b], [x, y, 0.5], INK, [0, 1, 0, 0], 'body')]); for (let i = 0; i < 4; i++) { const p = e[i], q = e[(i + 1) % 4]; k.quad(p[0], q[0], q[1], p[1]); } }
      // Fore wing and hind wing as fans; pattern is drawn from rest position in the shader.
      const v0 = k.n, i0 = k.idx.length, X = [0, 0, 0, 1], col = [0.72, 0.52, 0.06], P = (l) => l.map(([x, z]) => k.v([x, 0.002, z], [0, 1, 0], col, X, 'armR')); const fanOut = (l) => { const e = P(l); for (let i = 1; i + 1 < e.length; i++) k.tri(e[0], e[i], e[i + 1]); };
      fanOut(fine ? [[0.002, -0.004], [0.014, -0.024], [0.036, -0.037], [0.043, -0.032], [0.042, -0.02], [0.034, -0.004], [0.02, 0.004]] : [[0.002, -0.004], [0.036, -0.037], [0.043, -0.03], [0.02, 0.004]]); fanOut(fine ? [[0.002, -0.002], [0.03, -0.002], [0.034, 0.012], [0.028, 0.026], [0.024, 0.028], [0.022, 0.041], [0.018, 0.042], [0.016, 0.028], [0.006, 0.02]] : [[0.002, -0.002], [0.03, 0.0], [0.03, 0.022], [0.018, 0.04], [0.006, 0.02]]); k.mirror(v0, i0);
    } };
  },
  dragonfly: () => {
    const bones = [{ name: 'body', parent: null, pos: [0, 0, 0] }, { name: 'armL', parent: 'body', pos: [-0.003, 0.003, -0.012] }, { name: 'armR', parent: 'body', pos: [0.003, 0.003, -0.012] }, { name: 'handL', parent: 'body', pos: [-0.003, 0.003, -0.004] }, { name: 'handR', parent: 'body', pos: [0.003, 0.003, -0.004] }];
    return { bones, build(k) {
      const c1 = [0.05, 0.16, 0.05], c2 = [0.03, 0.12, 0.3]; const prof = [[-0.024, 0.001, c1], [-0.021, 0.0052, [0.09, 0.07, 0.03]], [-0.015, 0.0035, c1], [-0.006, 0.0055, c1], [0.004, 0.003, c2], [0.05, 0.0018, c2], [0.054, 0.0005, c2]], rows = prof.map(([z, r, c]) => Array.from({ length: 5 }, (_, i) => { const a = (i / 4) * PI * 2; return k.v([sin(a) * r, cos(a) * r, z], [sin(a), cos(a), 0], c, [0.5, 1, 0, 0], 'body'); })); k.sheet(rows);
      const v0 = k.n, i0 = k.idx.length, W = (z, bone, sweep) => { const X = [1, 0, 0, 1], g = [0.5, 0.52, 0.5], a = [k.v([0.003, 0.003, z], [0, 1, 0], g, X, bone), k.v([0.028, 0.003, z - 0.004 + sweep], [0, 1, 0], g, X, bone), k.v([0.05, 0.003, z + sweep * 1.6], [0, 1, 0], [0.05, 0.04, 0.03], X, bone), k.v([0.047, 0.003, z + 0.008 + sweep * 1.6], [0, 1, 0], g, X, bone), k.v([0.022, 0.003, z + 0.009 + sweep], [0, 1, 0], g, X, bone)]; for (let i = 1; i < 4; i++) k.tri(a[0], a[i], a[i + 1]); }; W(-0.012, 'armR', -0.004); W(-0.004, 'handR', 0.004); k.mirror(v0, i0);
    } };
  },
};
function slideHead(x, y, z) { return slide('neck', 'head', 0.1, 0.118, y - z * 0.2); }
/** Weights between two bones along axis k. */
function slideTo(a, b, k, lo, hi) { return (x, y, z) => slide(a, b, ...(lo < hi ? [lo, hi] : [-lo, -hi]), (lo < hi ? 1 : -1) * [x, y, z][k]); }
/** Bones of anything with four legs. */
function quad(p) { const s = new Sculpt(); s.bone('hips', null, p.hips).bone('chest', 'hips', p.chest).bone('neck', 'chest', p.neck).bone('head', 'neck', p.head).bone('tail', 'hips', p.tail); if (p.tail2) s.bone('tail2', 'tail', p.tail2).bone('tail3', 'tail2', p.tail3); return s.bonePair('fem', 'hips', p.fem).bonePair('tib', 'fem', p.tib).bonePair('met', 'tib', p.met).bonePair('hum', 'chest', p.hum).bonePair('rad', 'hum', p.rad); }
/** What the beaver is taking home: a poplar branch, held across the teeth, leaves trailing. */
/** A dead twig to sit on. It comes with the bird. */
function twig(k, fine) {
  const n = fine ? 7 : 4, rows = []; for (const [z, r, x, y] of [[-0.085, 0.0035, 0.004, 0.003], [-0.03, 0.0062, 0, 0], [0.05, 0.0072, 0.002, -0.001], [0.14, 0.0088, -0.003, -0.004], [0.27, 0.012, 0, -0.012]]) { const row = []; for (let i = 0; i <= n; i++) { const a = (i / n) * PI * 2; row.push(k.v([x + sin(a) * r, y - 0.007 + cos(a) * r, z], [sin(a), cos(a), 0], dim(z < -0.08 ? [0.3, 0.2, 0.12] : [0.1, 0.084, 0.07], rnd(0.75, 1.15)), [0, 1, 0, 0], 'perch')); } rows.push(row); } k.sheet(rows);
}
function branch(k, fine) {
  const bark = [0.2, 0.17, 0.12], leaf = [0.09, 0.17, 0.03], X = [0, 1, 0, 0], stick = (a, b, r0, r1) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), u = [-d[2] / l, 0, d[0] / l], rows = [[a, r0], [b, r1]].map(([p, r]) => Array.from({ length: 5 }, (_, i) => { const t = (i / 4) * PI * 2, n = [u[0] * cos(t), sin(t), u[2] * cos(t)]; return k.v([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, bark, X, 'branch'); })); k.sheet(rows); };
  stick([-0.2, 0.0, -0.36], [0.5, 0.02, -0.12], 0.012, 0.007); stick([0.18, 0.012, -0.24], [0.42, 0.05, 0.06], 0.007, 0.004); stick([0.3, 0.016, -0.19], [0.66, 0.045, 0.1], 0.006, 0.003);
  for (let i = 0; i < (fine ? 26 : 9); i++) { const t = rnd(0.15, 1), w = i % 3, a = w ? (w === 1 ? [0.18, 0.012, -0.24] : [0.3, 0.016, -0.19]) : [0.1, 0.01, -0.26], b = w ? (w === 1 ? [0.46, 0.05, 0.1] : [0.7, 0.045, 0.14]) : [0.52, 0.02, -0.1], p = [0, 1, 2].map((q) => lerp(a[q], b[q], t)), r = rnd(0.026, 0.04) * (fine ? 1 : 1.7), g = rnd(0, 6.28), tilt = rnd(-0.5, 0.5), dx = cos(g), dz = sin(g), c = dim(leaf, rnd(0.7, 1.4)); const e = [[0, 0], [0.9, 0.6], [1.9, 0], [0.9, -0.6]].map(([u, v]) => k.v([p[0] + (dx * u - dz * v) * r, p[1] + u * r * tilt * 0.5 + 0.004, p[2] + (dz * u + dx * v) * r], [dx * -tilt, 1, dz * -tilt], c, [0.2, 1, 0, 0.9], 'branch')); k.tri(e[0], e[1], e[2]); k.tri(e[0], e[2], e[3]); }
}

// ---------- bake ----------
const only = opt.only?.split(','), out = {}; let bytes = 0, tris0 = 0;
for (const [name, make] of Object.entries(ZOO)) {
  if (only && !only.includes(name)) continue; const t0 = Date.now(), d = make(); seed = 7; let lods;
  if (d.build) lods = [true, false].map((fine) => { const k = new Kit(d.bones); d.build(k, fine); return k.mesh(); });
  else {
    const m = d.s.mesh({ res: d.res, detail: d.detail }); m.paint((v) => { const { rgb, gl = 0, keep = 0, thin = 0 } = d.paint(v), a = lerp(0.45, 1, v.ao); return { rgb: dim(rgb, a), extra: [gl, keep, 0, thin] }; }); lods = [];
    for (let i = 0; i < d.tris.length; i++) { const k = new Kit(d.s.bones); d.kit?.(k, i < d.tris.length - 1); if (d.s.eyes) gem(k, d.s.eyes, i < d.tris.length - 1 ? (d.tris.length > 2 && !i ? 2 : 1) : 0); lods.push(join(await m.simplify(d.tris[i], { error: 0.2, normalWeight: i ? 0.15 : 0.35, colorWeight: i ? 0.6 : 0.9, extraWeight: 0.4 }), k.mesh())); }
  }
  const bones = (d.bones || d.s.bones).map((b) => ({ name: b.name, parent: b.parent, pos: b.pos.map((x) => +x.toFixed(4)) })); out[name] = { bones, lods: lods.map(packMesh) }; const size = JSON.stringify(out[name]).length; bytes += size; tris0 += lods[0].idx.length / 3; console.log(name.padEnd(10), 'tris', lods.map((l) => l.idx.length / 3).join(' / ').padEnd(20), 'verts', String(lods[0].n).padEnd(5), 'bones', String(bones.length).padEnd(3), (size / 1024).toFixed(0).padStart(4), 'KB', Date.now() - t0, 'ms');
}
const file = opt.out || path.join(root, 'js/world/wildlife/zoo.js'); writeFileSync(file, `// Generated by tools/bake-wildlife.mjs. Do not edit by hand.\nexport default ${JSON.stringify(out)};\n`); console.log('total', (bytes / 1024).toFixed(0), 'KB', tris0, 'tris at full detail ->', file);
