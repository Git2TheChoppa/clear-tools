// node tools/map-preview.mjs out.png  -> shaded top-down map of the valley
import { writePNG } from './png.mjs'; import { buildHeightfield } from '../js/world/heightfield.js'; import { PLACES, WALLOWS, STANDS, PULLOFFS, TERRITORIES } from '../js/world/layout.js';
const t0 = performance.now(), hf = buildHeightfield(); console.log('build ms', (performance.now() - t0) | 0);
const S = 1040, out = new Uint8Array(S * S * 3); let lo = 1e9, hi = -1e9;
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i - 520, z = j - 520, h = hf.heightAt(x, z), n = hf.normalAt(x, z, {}); lo = Math.min(lo, h); hi = Math.max(hi, h);
  const f = hf.forestAt(x, z), d = hf.decidAt(x, z), g = hf.grassAt(x, z), r = hf.rockAt(x, z), w = hf.wetAt(x, z), rd = hf.roadAt(x, z), b = hf.burnAt(x, z), s = hf.sandAt(x, z);
  let c = [150, 140, 100]; const mix = (a, t) => { c = c.map((v, k) => v + (a[k] - v) * t); }; mix([120, 150, 70], g); mix([200, 190, 150], s); mix(d > .5 ? [200, 160, 50] : [40, 80, 50], f * .85); mix([110, 60, 90], b * .35); mix([130, 130, 135], r); mix([80, 70, 55], w * .4); mix([190, 170, 140], rd);
  const wh = hf.waterHeightAt(x, z); if (wh > -1e9 && wh > h) mix([30, 70, 110], Math.min(1, .55 + (wh - h) * .08));
  const sh = Math.max(.25, n.x * -.5 + n.y * .75 + n.z * -.4) * 1.15; let col = c.map((v) => v * sh); if (Math.floor(h / 5) !== Math.floor(hf.heightAt(x + 1, z) / 5)) col = col.map((v) => v * .8);
  if (hf.territoryAt(x, z) !== hf.territoryAt(x + 2, z) || hf.territoryAt(x, z) !== hf.territoryAt(x, z + 2)) col = [255, 90, 0];
  for (let k = 0; k < 3; k++) out[(j * S + i) * 3 + k] = Math.max(0, Math.min(255, col[k])); }
const dot = (x, z, r, c) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= r * r) { const i = Math.round(x + 520 + a), j = Math.round(z + 520 + b); if (i >= 0 && j >= 0 && i < S && j < S) for (let k = 0; k < 3; k++) out[(j * S + i) * 3 + k] = c[k]; } };
for (const p of Object.values(PLACES)) dot(p.x, p.z, 5, [255, 255, 255]); for (const p of WALLOWS) dot(p.x, p.z, 4, [90, 50, 20]); for (const p of STANDS) dot(p.x, p.z, 4, [255, 60, 60]); for (const p of PULLOFFS) dot(p.x, p.z, 4, [60, 160, 255]); for (const t of TERRITORIES) dot(t.x, t.z, 3, [255, 255, 0]);
writePNG(process.argv[2] || 'map.png', S, S, out); console.log('height range', lo.toFixed(1), hi.toFixed(1));
for (const [k, p] of Object.entries(PLACES)) console.log(k.padEnd(9), 'h', hf.heightAt(p.x, p.z).toFixed(2), 'depth', hf.waterDepthAt(p.x, p.z).toFixed(2), 'slope', hf.slopeAt(p.x, p.z).toFixed(2), 'lakeSD', hf.lakeSD(p.x, p.z).toFixed(1));
