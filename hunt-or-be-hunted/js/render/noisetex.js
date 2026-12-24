// One small tileable noise texture shared by every shader that wants cheap detail.
// R soft fbm, G cellular (0 at cell centre, 1 at borders), B fine grain, A ridged fbm. 256x256, mipmapped, repeats.
import * as THREE from 'three';
let tex = null;
export function noiseTexture(G) {
  if (tex) return tex; const N = 256, d = new Uint8Array(N * N * 4); const rnd = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const lat = (p, s) => { const t = new Float32Array(p * p * 2); for (let y = 0; y < p; y++) for (let x = 0; x < p; x++) { const a = rnd(x, y, s) * 6.283; t[(y * p + x) * 2] = Math.cos(a); t[(y * p + x) * 2 + 1] = Math.sin(a); } return t; };
  const perlin = (L, p, u, v) => { const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, X = x % p, Y = y % p, X1 = (X + 1) % p, Y1 = (Y + 1) % p; const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); const g = (i, j, a, b) => L[(j * p + i) * 2] * a + L[(j * p + i) * 2 + 1] * b; const a = g(X, Y, fx, fy), b = g(X1, Y, fx - 1, fy), c = g(X, Y1, fx, fy - 1), e = g(X1, Y1, fx - 1, fy - 1); return (a + (b - a) * sx) + ((c + (e - c) * sx) - (a + (b - a) * sx)) * sy; };
  const F = [4, 8, 16, 32, 64].map((p, i) => [lat(p, 11 + i), p]), Rg = [6, 12, 24, 48].map((p, i) => [lat(p, 71 + i), p]), Fi = [64, 128].map((p, i) => [lat(p, 131 + i), p]); const C = 14, cx = new Float32Array(C * C), cy = new Float32Array(C * C); for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { cx[y * C + x] = rnd(x, y, 201); cy[y * C + x] = rnd(x, y, 202); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, w = 1, s = 0; for (const [L, p] of F) { a += w * perlin(L, p, (x / N) * p, (y / N) * p); s += w; w *= 0.55; } let r = 0, w2 = 1, s2 = 0; for (const [L, p] of Rg) { r += w2 * (1 - Math.abs(perlin(L, p, (x / N) * p, (y / N) * p)) * 1.9); s2 += w2; w2 *= 0.5; } let f = 0; for (const [L, p] of Fi) f += perlin(L, p, (x / N) * p, (y / N) * p);
    const u = (x / N) * C, v = (y / N) * C, X = Math.floor(u), Y = Math.floor(v); let m1 = 9, m2 = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = ((Y + j + C) % C) * C + ((X + i + C) % C), dx = X + i + cx[q] - u, dy = Y + j + cy[q] - v, e = dx * dx + dy * dy; if (e < m1) { m2 = m1; m1 = e; } else if (e < m2) m2 = e; }
    const o = (y * N + x) * 4; d[o] = 255 * Math.min(1, Math.max(0, 0.5 + (a / s) * 1.35)); d[o + 1] = 255 * Math.min(1, Math.max(0, 1 - (Math.sqrt(m2) - Math.sqrt(m1)) * 1.4)); d[o + 2] = 255 * Math.min(1, Math.max(0, 0.5 + f * 0.62)); d[o + 3] = 255 * Math.min(1, Math.max(0, (r / s2 - 0.35) * 1.5));
  }
  tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = Math.min(8, G.quality?.aniso || 4); tex.needsUpdate = true; return tex;
}
