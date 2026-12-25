// Unpacks js/actors/creatures/data/*.js (written by tools/bake-creatures.mjs) into shared geometry.
import * as THREE from 'three';

/** Minimal raw DEFLATE decoder: small, synchronous, and the same in every browser. */
function inflate(src, size) {
  const out = new Uint8Array(size); let p = 0, bit = 0, cnt = 0, o = 0; const need = (n) => { while (cnt < n) { bit |= src[p++] << cnt; cnt += 8; } const v = bit & ((1 << n) - 1); bit >>>= n; cnt -= n; return v; };
  const tree = (len) => { const c = new Uint16Array(16), s = new Uint16Array(len.length), of = new Uint16Array(16); for (const l of len) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) of[i] = of[i - 1] + c[i - 1]; for (let i = 0; i < len.length; i++) if (len[i]) s[of[len[i]]++] = i; return { c, s }; };
  // 9-bit lookup first, canonical walk for the few longer codes
  const fast = (t, len) => { const f = new Uint16Array(512); let code = 0, i = 0; for (let l = 1; l < 10; l++) { for (let k = 0; k < t.c[l]; k++, i++, code++) { let r = 0; for (let b = 0; b < l; b++) r |= ((code >> b) & 1) << (l - 1 - b); for (let j = r; j < 512; j += 1 << l) f[j] = (l << 12) | t.s[i]; } code <<= 1; } t.f = f; return t; };
  const read = (t) => { while (cnt < 15 && p < src.length) { bit |= src[p++] << cnt; cnt += 8; } const q = t.f[bit & 511]; if (q) { bit >>>= q >> 12; cnt -= q >> 12; return q & 4095; } let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bit & 1; bit >>>= 1; cnt--; const c = t.c[l]; if (code - first < c) return t.s[idx + code - first]; idx += c; first = (first + c) << 1; code <<= 1; } throw new Error('bad pack'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], OR = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  for (let last = 0; !last;) {
    last = need(1); const type = need(2); let L, D;
    if (type === 0) { p -= cnt >> 3; bit = cnt = 0; const n = src[p] | (src[p + 1] << 8); p += 4; out.set(src.subarray(p, p + n), o); p += n; o += n; continue; }
    if (type === 1) { const a = new Uint8Array(288).fill(8); a.fill(9, 144, 256); a.fill(7, 256, 280); L = fast(tree(a)); D = fast(tree(new Uint8Array(30).fill(5))); }
    else { const nl = need(5) + 257, nd = need(5) + 1, nc = need(4) + 4, cl = new Uint8Array(19); for (let i = 0; i < nc; i++) cl[OR[i]] = need(3); const C = fast(tree(cl)), a = new Uint8Array(nl + nd); for (let i = 0; i < nl + nd;) { const s = read(C); if (s < 16) a[i++] = s; else { const v = s === 16 ? a[i - 1] : 0, n = s === 16 ? 3 + need(2) : s === 17 ? 3 + need(3) : 11 + need(7); a.fill(v, i, i + n); i += n; } } L = fast(tree(a.subarray(0, nl))); D = fast(tree(a.subarray(nl))); }
    for (;;) { const s = read(L); if (s < 256) out[o++] = s; else if (s === 256) break; else { const n = LB[s - 257] + need(LX[s - 257]), q = read(D); let d = DB[q]; const x = DX[q]; d += x > 8 ? need(8) + (need(x - 8) << 8) : need(x); for (let i = 0; i < n; i++, o++) out[o] = out[o - d]; } }
  }
  return out;
}

/** One LOD -> BufferGeometry: position, normal, color (linear), aExtra (occlusion, hair length, gloss, material id), aFlow (hair direction), aHair (metres across and along the hair), skinning. */
function geometry(l) {
  const s = atob(l.z), z = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) z[i] = s.charCodeAt(i);
  const raw = inflate(z, l.raw), n = l.n; let o = 0;
  const d16 = (put) => { let v = 0; for (let i = 0; i < n; i++) { v = (v + raw[o + i] + (raw[o + n + i] << 8)) & 0xffff; put(i, v); } o += n * 2; }, d8 = (A, w, k) => { let v = 0; for (let i = 0; i < n; i++) { v = (v + raw[o + i]) & 255; A[i * w + k] = v; } o += n; };
  const pos = new Float32Array(n * 3), hair = new Float32Array(n * 2), nor = new Int8Array(n * 3), flow = new Int8Array(n * 3), c8 = new Uint8Array(n * 3), rgb = new Float32Array(n * 3), ex = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let k = 0; k < 3; k++) d16((i, v) => { pos[i * 3 + k] = l.lo[k] + (v / 65535) * l.ext[k]; }); for (let k = 0; k < 2; k++) d16((i, v) => { hair[i * 2 + k] = l.ul[k] + (v / 65535) * l.ue[k]; });
  for (let k = 0; k < 3; k++) d8(nor, 3, k); for (let k = 0; k < 3; k++) d8(flow, 3, k); for (let k = 0; k < 3; k++) d8(c8, 3, k); for (let k = 0; k < 4; k++) d8(ex, 4, k); for (let k = 0; k < 4; k++) d8(si, 4, k); for (let k = 0; k < 4; k++) d8(sw, 4, k);
  for (let i = 0; i < rgb.length; i++) rgb[i] = (c8[i] / 255) ** 2; for (let i = 0; i < si.length; i++) si[i]++;                                   // bone 0 is reserved for per-animal shader data, see rig.js
  const idx = new Uint16Array(l.i); let v = 0; for (let i = 0; i < l.i; i++) { const q = raw[o + i] | (raw[o + l.i + i] << 8); v = (v + (q & 1 ? -((q + 1) >> 1) : q >> 1)) & 0xffff; idx[i] = v; }
  const g = new THREE.BufferGeometry(), A = (name, a, w, norm = false) => g.setAttribute(name, new THREE.BufferAttribute(a, w, norm)); A('position', pos, 3); A('normal', nor, 3, true); A('color', rgb, 3); A('aExtra', ex, 4, true); A('aFlow', flow, 3, true); A('aHair', hair, 2); A('skinIndex', si, 4); A('skinWeight', sw, 4, true); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
/** Triangles that actually grow hair, for the fur shells: hooves, nose and eyes do not. */
function hairy(g) { const x = g.attributes.aExtra.array, ix = g.index.array, keep = []; for (let i = 0; i < ix.length; i += 3) if (x[ix[i] * 4 + 1] + x[ix[i + 1] * 4 + 1] + x[ix[i + 2] * 4 + 1] > 15) keep.push(ix[i], ix[i + 1], ix[i + 2]); return new THREE.BufferAttribute(new Uint16Array(keep), 1); }
export function unpack(pack) { const lods = pack.lods.map(geometry); return { bones: pack.bones, meta: pack.meta, lods, hairy: lods.slice(0, 2).map(hairy) }; }
