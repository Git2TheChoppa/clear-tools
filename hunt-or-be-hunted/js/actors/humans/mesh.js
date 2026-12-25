// Unpacks the baked pieces into one shared set of vertex buffers. A person is then just an index list: the pieces they wear, drawn in one call.
import * as THREE from 'three';
import DATA from './data.js';
const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
export const MORPHS = ['fem', 'fat', 'lean'], MORPH_SCALE = 0.25;
let shared = null;
/** {attrs, pieces: {name: {part: [index list per LOD]}}} built once. */
export function buffers() {
  if (shared) return shared; const names = Object.keys(DATA), N = names.reduce((a, n) => a + DATA[n].n, 0); const pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), mat = new Uint8Array(N * 4), si = new Uint8Array(N * 4), sw = new Uint8Array(N * 4), mp = MORPHS.map(() => new Int16Array(N * 4)), mn = MORPHS.map(() => new Int8Array(N * 4)), pieces = {}; let o = 0;
  for (const name of names) {
    const d = DATA[name], q = new Uint16Array(bytes(d.p).buffer), nn = new Int8Array(bytes(d.N).buffer), ao = bytes(d.a), rg = bytes(d.r), wr = bytes(d.w), par = d.x ? bytes(d.x) : null; if (d.S) { si.set(bytes(d.s), o * 4); sw.set(bytes(d.S), o * 4); } else { const one = d.s && bytes(d.s); for (let i = 0; i < d.n; i++) { si[(o + i) * 4] = one ? one[i] : d.b; sw[(o + i) * 4] = 255; } }
    for (let i = 0; i < d.n; i++) { const v = o + i; for (let k = 0; k < 3; k++) { pos[v * 3 + k] = d.lo[k] + (q[i * 3 + k] / 65535) * d.ext[k]; nor[v * 4 + k] = nn[i * 3 + k]; } mat[v * 4] = rg[i]; mat[v * 4 + 1] = ao[i]; mat[v * 4 + 2] = wr[i]; mat[v * 4 + 3] = par ? par[i] : 0; }
    MORPHS.forEach((m, j) => { const e = d.m?.[m]; if (!e) { for (let i = 0; i < d.n; i++) for (let k = 0; k < 3; k++) mn[j][(o + i) * 4 + k] = nn[i * 3 + k]; return; } const p = new Int8Array(bytes(e.p).buffer), n = new Int8Array(bytes(e.n).buffer), s = (e.s / 127 / MORPH_SCALE) * 32767; for (let i = 0; i < d.n; i++) for (let k = 0; k < 3; k++) { mp[j][(o + i) * 4 + k] = p[i * 3 + k] * s; mn[j][(o + i) * 4 + k] = n[i * 3 + k]; } });
    const parts = (pieces[name] = {}); for (const part in d.l) parts[part] = d.l[part].map((b) => { const ix = new Uint16Array(bytes(b).buffer), g = new Uint16Array(ix.length); for (let i = 0; i < ix.length; i++) g[i] = ix[i] + o; return g; }); o += d.n;
  }
  const A = (a, n, norm) => new THREE.BufferAttribute(a, n, norm), attrs = { position: A(pos, 3), normal: A(nor, 4, true), aMat: A(mat, 4), skinIndex: A(si, 4), skinWeight: A(sw, 4, true) }; MORPHS.forEach((m, j) => { attrs['m' + j] = A(mp[j], 4, true); attrs['n' + j] = A(mn[j], 4, true); }); return (shared = { attrs, pieces, count: N });
}
/** Geometry for a list of 'piece' or 'piece.part' names at one LOD. '~piece' is the same turned inside out: the lining of something one can look into. Shares every vertex buffer; only the index list is its own. */
export function assemble(list, lod) {
  const { attrs, pieces } = buffers(), src = []; let n = 0; for (const name of list) { const inside = name[0] === '~', [p, part = 'main'] = name.slice(inside).split('.'), l = pieces[p]?.[part]; if (!l) continue; const a = l[Math.min(lod, l.length - 1)]; src.push(inside ? a.map((_, i) => a[i + [0, 1, -1][i % 3]]) : a); n += a.length; } const idx = new Uint16Array(n); let o = 0; for (const a of src) { idx.set(a, o); o += a.length; }
  const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
/** Free one assembled geometry without touching the shared buffers. */
export function release(g) { for (const k in g.attributes) g.deleteAttribute(k); g.dispose(); }
