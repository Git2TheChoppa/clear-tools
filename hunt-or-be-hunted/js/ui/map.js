// The valley on paper: surveyed on foot, inked by hand, folded wrong. The drawing is made once; only borders, you and the neighbours change.
import { RNG, clamp, smooth } from '../core/math.js';
import { TERRITORIES, PLACES, PULLOFFS, STANDS, WALLOWS } from '../world/layout.js';
import { riverIn, riverOut, road } from '../world/heightfield.js';
import { canvas, paper } from './textures.js';
import { SIGN, SERIF, fontsReady } from './logo.js';
import { icon } from './icons.js';
import { el, sty } from './dom.js';
import { page, printed } from './parts.js';

const S = 1440, SPAN = 1010, K = S / SPAN, INK = '#33261a', px = (v) => (v + SPAN / 2) * K; // metres -> map pixels
const line = (x, pts) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(px(p[0]), px(p[1])) : x.moveTo(px(p[0]), px(p[1])))); };
/** Where each name sits, in metres from the middle of its land: clear of the places drawn there and of whoever lives in the centre. */
const NAME_AT = { 0: [-6, -34], 1: [0, -40], 2: [-14, -46], 3: [0, -44], 4: [4, 50], 5: [4, 56], 6: [4, -40], 7: [0, 14] }, nameAt = (t) => [t.x + (NAME_AT[t.id]?.[0] || 0), t.z + (NAME_AT[t.id]?.[1] || 0)];
/** Level lines through a height grid (marching squares, 4 m squares). */
function contours(x, T, level, ox = 0) {
  const { heights: H, N } = T, st = 2, k = (T.cell || 2) * K, at = (i) => px(i * (T.cell || 2) - (T.half || 520)) + ox; x.beginPath();
  for (let j = 0; j < N - st; j += st) for (let i = 0; i < N - st; i += st) {
    const a = H[j * N + i] - level, b = H[j * N + i + st] - level, c = H[(j + st) * N + i + st] - level, d = H[(j + st) * N + i] - level; const q = (a > 0) + (b > 0) + (c > 0) + (d > 0); if (q === 0 || q === 4) continue;
    const X = at(i), Y = at(j), w = st * k, e = []; if (a > 0 !== b > 0) e.push([X + (w * a) / (a - b), Y]); if (b > 0 !== c > 0) e.push([X + w, Y + (w * b) / (b - c)]); if (c > 0 !== d > 0) e.push([X + (w * d) / (d - c), Y + w]); if (d > 0 !== a > 0) e.push([X, Y + (w * a) / (a - d)]);
    for (let m = 0; m + 1 < e.length; m += 2) { x.moveTo(e[m][0], e[m][1]); x.lineTo(e[m + 1][0], e[m + 1][1]); }
  }
  x.stroke();
}
const SPOT = {
  house: 'M-10 9V-1L0-10 10-1V9ZM-2.500 9V3h5v6Z', tent: 'M-12 9 0-10 12 9ZM0-2-4 9h8Z', tower: 'M-6-10h12v7h-4l3 13h-3L0 2l-2 8h-3l3-13h-4Z', mill: 'M-12 9V0l6-5v5l6-5v5l6-5h3V9Z', rock: 'M-12 8-8-3-1-8 7-5l5 13Z', apple: 'M0-6c6-5 11 0 9 7C8 6 4 10 0 8c-4 2-8-2-9-7-2-7 3-12 9-7ZM1-7c0-3 1-5 4-6-1 4-2 6-4 6Z', dock: 'M-3-10h6v18h-6ZM-6-4h12v2.500H-6ZM-6 3h12v2.500H-6Z', bridge: 'M-12-4h24v2.500h-24ZM-12 2h24v2.500h-24ZM-8-8h2.500V8H-8ZM5.500-8H8V8H5.500Z', fire: 'M0-11c5 5 7 8 7 12a7 7 0 0 1-14 0c0-3 1-5 3-7 0 2 1 3 2 3 2-2 2-5 2-8Z',
};
const MARK = { cabin: 'house', camp: 'tent', dock: 'dock', bridge: 'bridge', orchard: 'apple', tower: 'tower', sawmill: 'mill', burncamp: 'fire', throne: 'rock' };

let sheet = null;
/** Everything that never moves. */
function survey(T) {
  if (sheet) return sheet; const g = canvas(S, S), x = g.getContext('2d'), r = new RNG(77), H = T.heights, N = T.N, half = 260;
  // relief: light from the north-west, water washed in
  const re = canvas(half, half), rx = re.getContext('2d'), im = rx.createImageData(half, half); for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) { const I = Math.min(N - 3, i * 2 + 1), J = Math.min(N - 3, j * 2 + 1), s = (H[J * N + Math.max(0, I - 2)] - H[J * N + I + 2] + H[Math.max(0, J - 2) * N + I] - H[(J + 2) * N + I]) / 8, q = (j * half + i) * 4; im.data[q] = 92; im.data[q + 1] = 66; im.data[q + 2] = 38; im.data[q + 3] = clamp(s * 0.62 + 0.02) * 150; } rx.putImageData(im, 0, 0);
  x.imageSmoothingQuality = 'high'; const o = px(-(T.half || 520)); x.drawImage(re, o, o, 1040 * K, 1040 * K);
  const n = 720, wa = canvas(n, n), wx = wa.getContext('2d'), wi = wx.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = T.heightAt(((i + 0.5) / n - 0.5) * SPAN, ((j + 0.5) / n - 0.5) * SPAN), q = (j * n + i) * 4; const a = smooth(0.05, -0.12, h); if (!a) continue; const deep = clamp(-h / 5); wi.data[q] = 158 - deep * 40; wi.data[q + 1] = 182 - deep * 36; wi.data[q + 2] = 182 - deep * 26; wi.data[q + 3] = a * 232; } wx.putImageData(wi, 0, 0); x.drawImage(wa, 0, 0, S, S);
  // contour lines, every fifth one heavier
  for (let l = 5; l < 150; l += 5) { x.strokeStyle = l % 25 ? 'rgba(134,84,40,.26)' : 'rgba(134,84,40,.52)'; x.lineWidth = l % 25 ? 1 : 1.7; contours(x, T, l); }
  x.strokeStyle = 'rgba(52,84,98,.5)'; x.lineWidth = 1; for (const l of [-0.7, -1.7, -3.2]) contours(x, T, l); x.strokeStyle = 'rgba(38,58,66,.9)'; x.lineWidth = 2.4; contours(x, T, 0.02);
  // creek and road
  x.lineCap = x.lineJoin = 'round'; for (const [pts, w] of [[riverIn, 6.4], [riverOut, 7]]) { line(x, pts); x.strokeStyle = 'rgba(38,58,66,.85)'; x.lineWidth = w + 3; x.stroke(); x.strokeStyle = '#9db6b6'; x.lineWidth = w; x.stroke(); }
  line(x, road); x.strokeStyle = INK; x.lineWidth = 8.5; x.stroke(); x.strokeStyle = '#efe5cc'; x.lineWidth = 5; x.stroke(); x.setLineDash([9, 8]); x.strokeStyle = 'rgba(51,38,26,.55)'; x.lineWidth = 1.2; x.stroke(); x.setLineDash([]);
  // one small tree for every dozen real ones, back row first
  const names = TERRITORIES.map(nameAt), keep = [...Object.values(PLACES).map((p) => [p.x, p.z, Math.max(17, p.r)])], step = 10.5, near = (X, Z) => keep.some(([a, b, d]) => (X - a) ** 2 + (Z - b) ** 2 < d * d) || names.some(([a, b]) => Math.abs(X - a) < 62 && Math.abs(Z - b - 4) < 17);
  for (let z = -480; z < 480; z += step) for (let a = -480; a < 480; a += step) {
    const X = a + r.range(-4, 4), Z = z + r.range(-3, 3); if (X * X + Z * Z > 478 * 478 || T.forestAt(X, Z) < r.range(0.28, 0.62) || T.heightAt(X, Z) < 0.25 || near(X, Z) || T.roadAt?.(X, Z) > 0.2) continue; const u = px(X), v = px(Z), leafy = T.decidAt(X, Z) > r.range(0.35, 0.65), burnt = T.burnAt?.(X, Z) > 0.4, s = r.range(0.85, 1.15); x.lineWidth = 1.05; x.strokeStyle = 'rgba(43,38,24,.86)';
    if (burnt) { x.beginPath(); x.moveTo(u, v); x.lineTo(u, v - 11 * s); x.moveTo(u, v - 5 * s); x.lineTo(u + 3.4, v - 8 * s); x.moveTo(u, v - 7 * s); x.lineTo(u - 3, v - 9.5 * s); x.stroke(); }
    else if (leafy) { x.fillStyle = r.chance(0.5) ? '#e3cc92' : '#dcc083'; x.beginPath(); x.arc(u, v - 6.5 * s, 4.9 * s, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(u, v - 2 * s); x.lineTo(u, v + 1.5); x.stroke(); x.beginPath(); x.arc(u + 0.4, v - 6.2 * s, 2.9 * s, -0.5, 1.6); x.stroke(); }
    else { x.fillStyle = r.chance(0.5) ? '#b7c0a0' : '#adb797'; x.beginPath(); x.moveTo(u, v - 15 * s); x.lineTo(u + 4.7 * s, v); x.lineTo(u - 4.7 * s, v); x.closePath(); x.fill(); x.stroke(); x.beginPath(); x.moveTo(u + 0.6, v - 11 * s); x.lineTo(u + 2.7 * s, v - 1); x.moveTo(u + 0.3, v - 6 * s); x.lineTo(u + 1 * s, v - 1); x.stroke(); }
  }
  // reeds where it is wet
  for (let i = 0; i < 900; i++) { const X = r.range(-460, 460), Z = r.range(-460, 460), h = T.heightAt(X, Z); if (X * X + Z * Z > 460 * 460 || !(T.wetAt(X, Z) > 0.55) || h < 0 || T.forestAt(X, Z) > 0.4 || near(X, Z)) continue; const u = px(X), v = px(Z); x.strokeStyle = 'rgba(60,72,44,.75)'; x.lineWidth = 1.1; x.beginPath(); for (const d of [-3, 0, 3]) { x.moveTo(u + d * 0.4, v); x.lineTo(u + d, v - 6 + Math.abs(d) * 0.5); } x.moveTo(u - 6, v + 1.5); x.lineTo(u + 6, v + 1.5); x.stroke(); }
  // borders: a row of dots wherever the owner changes
  const Q = T.territories; if (Q) { x.fillStyle = 'rgba(51,38,26,.72)'; for (let j = 3; j < N - 3; j += 3) for (let i = 3; i < N - 3; i += 3) { const X = i * 2 - 520, Z = j * 2 - 520; if (X * X + Z * Z > 452 * 452 || T.heightAt(X, Z) < 0) continue; const t = Q[j * N + i]; if (t !== Q[j * N + i + 3] || t !== Q[(j + 3) * N + i]) { x.beginPath(); x.arc(px(X + 1.5), px(Z + 1.5), 1.9, 0, 7); x.fill(); } } }
  for (const id in MARK) { const p = PLACES[id], glyph = MARK[id]; if (!p) continue; const u = px(p.x), v = px(p.z); x.save(); x.translate(u, v); x.scale(1.5, 1.5); const path = new Path2D(SPOT[glyph]); x.strokeStyle = '#efe5cc'; x.lineWidth = 7; x.lineJoin = 'round'; x.stroke(path); x.fillStyle = INK; x.fill(path, 'evenodd'); x.restore(); }
  for (const w of WALLOWS) { x.strokeStyle = 'rgba(96,62,30,.9)'; x.lineWidth = 1.6; for (const q of [9, 5.5, 2]) { x.beginPath(); x.ellipse(px(w.x), px(w.z), q, q * 0.55, 0, 0, 7); x.stroke(); } }
  x.strokeStyle = INK; x.lineWidth = 2; for (const s of STANDS) { const u = px(s.x), v = px(s.z); x.beginPath(); x.moveTo(u - 5, v - 5); x.lineTo(u + 5, v + 5); x.moveTo(u + 5, v - 5); x.lineTo(u - 5, v + 5); x.stroke(); }
  for (const p of PULLOFFS) { const u = px(p.x), v = px(p.z) - 13; x.fillStyle = INK; x.beginPath(); x.roundRect ? x.roundRect(u - 9, v - 9, 18, 18, 4) : x.rect(u - 9, v - 9, 18, 18); x.fill(); x.fillStyle = '#efe5cc'; x.font = `800 15px ${SIGN}`; x.fillText('P', u, v + 5.5); }
  // the drawing gives out at the edge of anybody's interest
  x.globalCompositeOperation = 'destination-in'; const f = x.createRadialGradient(S / 2, S / 2, 450 * K, S / 2, S / 2, 503 * K); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = f; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'source-over';
  const out = canvas(S, S), c = out.getContext('2d'); c.drawImage(paper(S, S, { seed: 14, base: '#eee4cc', edge: 'rgba(120,86,40,.34)' }), 0, 0); c.globalCompositeOperation = 'multiply'; c.drawImage(g, 0, 0); c.globalCompositeOperation = 'source-over'; furniture(c); return (sheet = out);
}
/** Title, north arrow, scale. The corners of a round valley on square paper. */
function furniture(c) {
  c.fillStyle = INK; c.textAlign = 'left'; c.font = `800 46px ${SIGN}`; c.fillText('Loon', 44, 82); c.fillText('Lake', 44, 128); c.font = `italic 400 24px ${SERIF}`; c.fillText('Paced out on foot.', 46, 164); c.fillText('Four of them.', 46, 192);
  const X = S - 118, Y = 122; for (let i = 0; i < 4; i++) { c.save(); c.translate(X, Y); c.rotate((i * Math.PI) / 2); const l = i ? 46 : 66; c.beginPath(); c.moveTo(0, -l); c.lineTo(10, -10); c.lineTo(0, 0); c.closePath(); c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.beginPath(); c.moveTo(0, -l); c.lineTo(-10, -10); c.lineTo(0, 0); c.closePath(); c.stroke(); c.restore(); } c.textAlign = 'center'; c.font = `800 34px ${SIGN}`; c.fillText('N', X, Y - 74);
  const w = 100 * K; c.lineWidth = 2; for (let i = 0; i < 2; i++) { c.beginPath(); c.rect(46 + w * i, S - 72, w, 9); if (i) c.stroke(); else { c.fill(); c.stroke(); } } c.font = `italic 400 22px ${SERIF}`; c.textAlign = 'left'; c.fillText('200 m. Four seconds, if he means it', 46, S - 38);
  for (const at of [S / 3, (S * 2) / 3]) for (const v of [0, 1]) { const g = v ? c.createLinearGradient(at, 0, at + 30, 0) : c.createLinearGradient(0, at, 0, at + 30); g.addColorStop(0, 'rgba(90,62,26,.2)'); g.addColorStop(1, 'rgba(90,62,26,0)'); c.fillStyle = g; if (v) c.fillRect(at, 0, 30, S); else c.fillRect(0, at, S, 30); c.fillStyle = 'rgba(255,252,238,.5)'; if (v) c.fillRect(at - 2, 0, 2.500, S); else c.fillRect(0, at - 2, S, 2.500); }
}

const WHO = { hunter: 'p_any', cow: 'cow', call: 'call', rival: 'bull', calf: 'calf', danger: 'claws', loot: 'tag' };
/** Wash the land that is yours. */
function claim(G, c) {
  const T = G.terrain, own = G.run?.owned || [0], N = T.N, Q = T.territories, x = c.getContext('2d');
  if (Q) { const n = 260, m = canvas(n, n), mx = m.getContext('2d'), im = mx.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (own.includes(Q[j * 2 * N + i * 2]) && (i * 4 - 520) ** 2 + (j * 4 - 520) ** 2 < 452 ** 2) { const q = (j * n + i) * 4; im.data[q] = 86; im.data[q + 1] = 118; im.data[q + 2] = 60; im.data[q + 3] = 74; } mx.putImageData(im, 0, 0); x.save(); x.globalCompositeOperation = 'multiply'; const o = px(-520); x.drawImage(m, o, o, 1040 * K, 1040 * K); x.restore(); }
}
/** Names and faces are ordinary page text over the drawing, so they stay readable at any size. */
function labels(G) {
  const own = G.run?.owned || [0], at = (n, x, z) => { sty(n, 'left', (clamp(px(x) / S, 0.03, 0.97) * 100).toFixed(2) + '%'); sty(n, 'top', (clamp(px(z) / S, 0.03, 0.97) * 100).toFixed(2) + '%'); return n; };
  const lands = TERRITORIES.map((t) => at(el('span.land' + (own.includes(t.id) ? '.mine' : ''), icon(own.includes(t.id) ? 'hoof' : 'rack'), t.name), ...nameAt(t))), spots = Object.keys(MARK).map((id) => at(el('span.spot', PLACES[id].name.charAt(0).toUpperCase() + PLACES[id].name.slice(1)), PLACES[id].x, PLACES[id].z));
  const folk = (G.hud?.markers || []).filter((m) => WHO[m.type]).map((m) => at(el(`span.folk.${m.type}`, el('i', icon(WHO[m.type])), m.label && m.type !== 'call' ? el('span', m.label) : null), m.x, m.z)); const P = G.player, you = at(el('span.youhere', el('i'), el('span', 'You')), P.pos.x, P.pos.z); you.firstChild.style.transform = `rotate(${(-P.yaw).toFixed(3)}rad)`; return [...spots, ...lands, ...folk, you];
}
/** Names take turns: you, the lands, the neighbours, the buildings. Each looks for room around its point, clear of faces, drawings and the names before it. A land has to be somewhere; the others can do without. */
function settle(leaf) {
  const W = leaf.clientWidth, k = W / S; if (!W) return; const all = (q) => [...leaf.querySelectorAll(q)], at = (n) => [(parseFloat(n.style.left) * W) / 100, (parseFloat(n.style.top) * W) / 100], round = (u, v, r) => [u - r, v - r, u + r, v + r], faceR = (n) => parseFloat(getComputedStyle(n).fontSize) * 1.2, folk = all('.folk'), you = leaf.querySelector('.youhere');
  const taken = [[0, 0, 270 * k, 205 * k], [W - 190 * k, 0, W, 200 * k], ...Object.keys(MARK).map((id) => round(px(PLACES[id].x) * k, px(PLACES[id].z) * k, 18 * k)), ...[...folk, you].map((n) => round(...at(n), faceR(n)))];
  const put = (n, [u, v], tries, must) => {
    const w = n.offsetWidth, h = n.offsetHeight; if (!w) return; let best = null, low = Infinity;
    for (const [dx, dy] of tries(w, h)) {
      const l = u + dx - w / 2, t = v + dy - h / 2, r = l + w, b = t + h; let c = Math.max(0, 4 - l, r - W + 4) * 40; for (const q of taken) { const a = Math.min(r, q[2]) - Math.max(l, q[0]) + 3, e = Math.min(b, q[3]) - Math.max(t, q[1]) + 1; if (a > 0 && e > 0) c += a * e; }
      if (c < low) { low = c; best = [l, t, r, b]; } if (!c) break;
    }
    const shown = must || !low; sty(n, 'visibility', shown ? 'visible' : 'hidden'); if (!shown) return; taken.push(best); sty(n, 'transform', `translate(${(best[0] - u).toFixed(1)}px, ${(best[1] - v).toFixed(1)}px)`);
  };
  const beside = (r) => (w, h) => [[0, r + 1 + h / 2], [0, -r - 1 - h / 2], [r + 3 + w / 2, 0], [-r - 3 - w / 2, 0]], spread = [0, 0.18, -0.18, 0.36, -0.36, 0.54, -0.54], near = (w, h) => spread.flatMap((a) => [0, 1, -1, 2, -2, 3, -3].map((b) => [a * w, b * h * 0.6])).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  put(you.lastChild, at(you), (w, h) => beside(faceR(you))(w, h).sort((p, q) => Math.abs(q[0]) - Math.abs(p[0])), true); for (const n of all('.land')) put(n, at(n), near, true); for (const n of folk) if (n.children[1]) put(n.children[1], at(n), beside(faceR(n))); for (const n of all('.spot')) put(n, at(n), beside(18 * k));
}

export async function map(kit) {
  const { G } = kit, own = G.run?.owned || [0]; await fontsReady(700);
  return new Promise((resolve) => {
    const c = canvas(S, S), shown = el('canvas.valleymap', { 'aria-hidden': 'true' }), leaf = el('div.leafed', shown, labels(G)); c.getContext('2d').drawImage(survey(G.terrain), 0, 0); claim(G, c);
    const n = own.length, all = TERRITORIES.length; const say = n >= all ? 'All of it is yours. The town has opinions' : n === 1 ? 'One meadow is yours. The rest belong to somebody with antlers' : `${n} of ${all} are yours. Hold all ${all} and the town will have to do something about it`;
    const list = el('ul.lands', TERRITORIES.map((t) => { const mine = own.includes(t.id); return el('li' + (mine ? '.mine' : ''), icon(mine ? 'hoof' : 'rack'), el('div', el('b', t.name), el('span', t.id ? t.perk : 'Home'))); }));
    let gone = false; const done = () => { if (gone) return; gone = true; off(); resolve(); }; const p = page(kit, { title: 'The valley', cl: 'atlas', wide: true, body: [el('div.survey', leaf), el('div.lands-side', el('p', say), list)], left: done, key: (code) => { if (code !== 'KeyM') return false; p.leave(); return true; }, pad: (b) => { if (b !== 8) return false; p.leave(); return true; } });
    printed(shown, () => c); const sizes = new ResizeObserver(() => settle(leaf)); sizes.observe(leaf);
    // opened in the middle of the game there is no cursor to press a button with, so any click will do
    const click = (e) => { if (document.pointerLockElement) { e.preventDefault(); e.stopImmediatePropagation(); p.leave(); } }, freed = () => p.leave(); const held = !!document.pointerLockElement; if (held) { addEventListener('mousedown', click, true); G.events.on('input:unlock', freed); } const off = () => { sizes.disconnect(); removeEventListener('mousedown', click, true); G.events.off?.('input:unlock', freed); };
  });
}
