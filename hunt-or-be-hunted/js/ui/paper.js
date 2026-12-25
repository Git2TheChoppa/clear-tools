// Prints the front page. Real type set on one canvas, so a saved picture is exactly what the player saw. Two plates: black, and blaze orange.
import { RNG, clamp, smooth } from '../core/math.js';
import { canvas, paper as sheet } from './textures.js';
import { SIGN, SERIF, GAME } from './logo.js';

export const W = 1200, H = 1500; const M = 50, IN = W - M * 2, BLACK = '"Manufacturing Consent","UnifrakturCook","Old English Text MT","Goudy Text MT",Georgia,serif', HEAD = '"Noto Serif Display","Bodoni 72","Playfair Display",Didot,"Times New Roman",Georgia,serif';
const INK = '#1b1713', head = (size) => `800 extra-condensed ${size}px ${HEAD}`, body = (size, style = '400') => `${style} ${size}px ${SERIF}`, sign = (size, w = 800) => `${w} ${size}px ${SIGN}`;
/** Trail-cam pictures carry a data strip along the bottom. The paper crops it. */
export const STRIP = 0.0625;

// ---------- pictures ----------
const cover = (sw, sh, w, h) => { const k = Math.max(w / sw, h / sh); return [(sw - w / k) / 2, (sh - h / k) / 2, w / k, h / k]; };
/** Newspaper reproduction of a colour picture: levels, a 45 degree dot screen, and everything orange on its own plate. */
export function halftone(src, w, h, { pitch = 4.3, dots = 1, into = null, ground = null } = {}) {
  const c = into || canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }), [sx, sy, sw, sh] = cover(src.width, src.height * (1 - STRIP), w, h); x.imageSmoothingQuality = 'high'; x.globalCompositeOperation = 'copy'; x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); x.globalCompositeOperation = 'source-over';
  const im = x.getImageData(0, 0, w, h), d = im.data, hist = new Uint32Array(256); for (let i = 0; i < d.length; i += 16) hist[(d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8]++; const n = d.length / 16; let lo = 0, hi = 255, s = 0; while (lo < 100 && (s += hist[lo]) < n * 0.015) lo++; s = 0; while (hi > 150 && (s += hist[hi]) < n * 0.02) hi--;
  let mean = 0; for (let i = 0; i < 256; i++) mean += hist[i] * clamp((i - lo) / (hi - lo)); const gamma = clamp(Math.log(0.56) / Math.log(clamp(mean / n, 0.05, 0.95)), 0.42, 1.1); // print it bright enough for bad paper
  const f = 4.4429 / pitch, soft = 0.34; const [pr, pg, pb] = ground || [0, 0, 0];
  for (let y = 0, i = 0; y < h; y++) for (let X = 0; X < w; X++, i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], tone = clamp(((r * 77 + g * 151 + b * 28) / 256 - lo) / (hi - lo)), L = Math.pow(tone, gamma); const u = (X + y) * f, v = (X - y) * f, cell = 0.5 + 0.25 * (Math.cos(u) + Math.cos(v));
    const spot = clamp((r - Math.max(g * 1.32, b * 1.7) - 18) / 60) * clamp((r - 70) / 60), dark = 1 - L, ink = clamp(dots ? smooth(cell - soft, cell + soft, dark * 1.02) : dark) * 0.95, k = ink * (1 - spot * 0.72);
    if (ground) { const q = spot * 0.92, or = pr + (244 - pr) * q, og = pg + (84 - pg) * q, ob = pb + (18 - pb) * q; d[i] = or + (30 - or) * k; d[i + 1] = og + (25 - og) * k; d[i + 2] = ob + (21 - ob) * k; d[i + 3] = 255; }
    else { const a = k + spot * 0.92 * (1 - k); if (a < 0.004) { d[i + 3] = 0; continue; } const m = k / a; d[i] = 244 + (27 - 244) * m; d[i + 1] = 84 + (23 - 84) * m; d[i + 2] = 18 + (19 - 18) * m; d[i + 3] = a * 255; }
  }
  x.putImageData(im, 0, 0); return c;
}

// ---------- type ----------
const rule = (x, X, Y, w, t = 1.6) => x.fillRect(X, Y, w, t);
/** Greedy line breaking. room(i) is the width of line i. */
function wrap(x, text, room) { const at = typeof room === 'number' ? () => room : room, out = []; let line = ''; for (const word of String(text ?? '').split(/\s+/).filter(Boolean)) { const next = line ? line + ' ' + word : word; if (line && x.measureText(next).width > at(out.length)) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; }
/** One line, justified unless that would tear holes in it. */
function setLine(x, s, X, Y, w, just = true) { const words = s.split(' '); if (just && words.length > 2) { const space = x.measureText(' ').width, gap = (w - words.reduce((t, q) => t + x.measureText(q).width, 0)) / (words.length - 1); if (gap < space * 2.5) { let at = X; for (const q of words) { x.fillText(q, at, Y); at += x.measureText(q).width + gap; } return; } } x.fillText(s, X, Y); }
/** A block of ragged text, or of evenly centred text. -> y after it. max = how many lines may be used. */
/** The headline face has hairlines that drop out when it is set small. There it gets a little more ink, or an F reads as an I. */
function inked(x, s, X, Y) { x.fillText(s, X, Y); x.lineWidth = 1.2; x.lineJoin = 'round'; x.strokeStyle = x.fillStyle; x.strokeText(s, X, Y); }
function block(x, text, X, Y, w, font, lh, { align = 'left', max = 99 } = {}) { x.font = font; x.textAlign = align; const at = align === 'center' ? X + w / 2 : X, ls = wrap(x, text, align === 'center' ? even(x, text, w) : w).slice(0, max); const put = font.endsWith(HEAD) ? inked : (c, l, a, b) => c.fillText(l, a, b); ls.forEach((l, i) => put(x, l, at, Y + lh * (i + 0.76))); x.textAlign = 'left'; return Y + lh * ls.length; }
const tall = (x, text, w, font, lh) => { x.font = font; return wrap(x, text, w).length * lh; };
/** The narrowest measure that needs no more lines, so that centred text does not end on one lonely word. */
function even(x, text, w) { const n = wrap(x, text, w).length; let lo = w / n, hi = w; if (n > 1) while (hi - lo > 6) { const m = (lo + hi) / 2; if (wrap(x, text, m).length > n) lo = m; else hi = m; } return hi; }
/** Break a headline into the 1 to 3 lines that let it be set largest. Fewer lines win unless they cost a lot of size; ties go to the most even break. */
function fit(x, text, w, h) {
  const words = String(text).split(/\s+/), size = 100; x.font = head(size); const len = (a, b) => x.measureText(words.slice(a, b).join(' ')).width, n = words.length, best = [];
  const offer = (cuts) => { const k = cuts.length, ls = cuts.map((c, i) => [c, cuts[i + 1] ?? n]), wide = Math.max(...ls.map(([a, b]) => len(a, b))), s = Math.min((w / wide) * size, h / (k * 0.93), 168); if (!best[k] || s > best[k].size + 0.5 || (s > best[k].size - 0.5 && wide < best[k].wide)) best[k] = { size: s, wide, lines: ls.map(([a, b]) => words.slice(a, b).join(' ')) }; };
  offer([0]); for (let i = 1; i < n; i++) { offer([0, i]); for (let j = i + 1; j < n; j++) offer([0, i, j]); } return best.filter(Boolean).reduce((a, b) => (b.size > a.size * 1.16 ? b : a));
}
/** Lead story: drop cap, justified columns, set as large as the copy allows without leaving a line or two stranded in the second column. "Continued" if it will not fit at all. -> where the text stops: {box, y} */
function story(x, paras, boxes) {
  const w = boxes[0].w, list = paras.filter(Boolean).map(String); if (!list.length) return { box: 0, y: boxes[0].y }; const cap = /^[A-Za-z]/.test(list[0]) ? list[0][0].toUpperCase() : '';
  const compose = (size) => {
    const lh = size * 1.195, lines = []; let capW = 0; if (cap) { x.font = head(lh * 3.35); capW = x.measureText(cap).width + 9; } x.font = body(size);
    list.forEach((p, i) => { const off = (k) => (i ? (k ? 0 : 20) : cap && k < 3 ? capW : 0), ls = wrap(x, i || !cap ? p : p.slice(1), (k) => w - off(k)); ls.forEach((s, k) => lines.push({ s, off: off(k), end: k === ls.length - 1 })); }); return { size, lh, lines, fits: boxes.map((b) => Math.floor((b.h + 3) / lh)) };
  };
  let set = null; for (let s = 27; s > 21; s -= 0.5) { const c = compose(s), over = c.lines.length - c.fits[0]; if (over > c.fits[1]) continue; set ??= c; if (over <= 0 || (over > 3 && !c.lines[c.fits[0]].end)) { set = c; break; } } const cut = !set; set ??= compose(22.5);
  const { size, lh, lines, fits } = set; if (cut) lines.length = fits[0] + fits[1] - 1; x.font = body(size);
  let i = 0, stop = { box: 0, y: boxes[0].y }; boxes.forEach((b, bi) => { for (let k = 0; k < fits[bi] && i < lines.length; k++, i++) { const l = lines[i]; setLine(x, l.s, b.x + l.off, b.y + lh * (k + 0.78), w - l.off, !l.end); stop = { box: bi, y: b.y + lh * (k + 1) }; } });
  if (cap) { x.font = head(lh * 3.35); x.fillText(cap, boxes[0].x - 2, boxes[0].y + lh * 2.8); } if (cut) { x.font = body(size - 2, 'italic 400'); x.textAlign = 'right'; x.fillText('Continued in a tree, page 4', boxes[stop.box].x + w, stop.y + lh * 0.78); x.textAlign = 'left'; stop.y += lh; } return stop;
}

// ---------- the page ----------
let stock = null; const newsprint = () => (stock ??= sheet(W, H, { seed: 5, base: '#efe6d3', edge: 'rgba(122,88,42,.24)' }));
/** Typewriter quotes into printer's quotes. */
const curl = (s) => (typeof s !== 'string' ? s : s.replace(/(^|[\s(\u201c])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(^|[\s(\u201c])'/g, '$1\u2018').replace(/'/g, '\u2019'));
const typeset = (v) => (Array.isArray(v) ? v.map(typeset) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, typeset(q)])) : curl(v));
/**
 * page: what frontPage() returned. o = {photo: canvas | null, drawing: engraving to use when there is no photo, reward, next, special: a line over the headline, black: in mourning}
 * -> {canvas, photo: {x, y, w, h}} (the picture box, in canvas pixels)
 */
export function printPage(page, { photo = null, drawing = null, reward = '', next = null, special = '', black = false } = {}) {
  page = typeset(page); next = typeset(next); const plate = canvas(W, H), x = plate.getContext('2d'); x.fillStyle = INK; x.textBaseline = 'alphabetic'; let y = 34; const thin = black ? 6 : 1.3; if (black) { x.strokeStyle = INK; x.lineWidth = 13; x.strokeRect(24, 18, W - 48, H - 60); } // turned column rules and a frame: how a paper wears black
  // masthead
  x.textAlign = 'center'; x.font = `100px ${BLACK}`; const ms = Math.min(136, (100 * (IN - 24)) / x.measureText(page.paper || 'The Gazette').width); x.font = `${ms}px ${BLACK}`; y += ms * 0.8; x.fillText(page.paper || 'The Gazette', W / 2, y); y += ms * 0.2 + 8; rule(x, M, y, IN, 5); rule(x, M, y + 8, IN, 1.6); y += 36;
  x.font = body(22, '500'); x.textAlign = 'left'; const date = String(page.date || ''); x.fillText(date.charAt(0).toUpperCase() + date.slice(1), M + 2, y); x.textAlign = 'right'; x.fillText(page.price || '', W - M - 2, y); x.textAlign = 'center'; x.font = body(23, 'italic 400'); x.fillText(page.tagline || '', W / 2, y); y += 12; rule(x, M, y, IN, 1.6); y += 12;
  // headline and deck
  if (special) { let s = 40; x.font = body(s, 'italic 700'); const w = x.measureText(special).width; if (w > IN - 40) { s *= (IN - 40) / w; x.font = body(s, 'italic 700'); } x.fillText(special, W / 2, y + 33); y += 47; }
  const big = fit(x, page.headline || 'Quiet day', IN - 6, special ? 226 : 262), lh = big.size * 0.93; x.font = head(big.size); big.lines.forEach((l, i) => x.fillText(l, W / 2, y + big.size * 0.8 + lh * i)); y += lh * big.lines.length + big.size * 0.06 + 4;
  x.textAlign = 'left'; if (page.deck) { let s = 35; const w = IN - 40, lines = () => { x.font = body(s, 'italic 500'); return wrap(x, page.deck, w).length; }; while (lines() > 2 && s > 25) s -= 1; y = block(x, page.deck, M + 20, y, w, body(s, 'italic 500'), s * 1.15, { align: 'center', max: 3 }) + 12; }
  // picture left, small news right
  const foot = H - 46 - (reward || next ? 92 : 0), colW = 268, box = { x: M, y, w: IN - colW - 32, h: 0 }; box.h = Math.round(clamp(foot - 272 - 62 - y, 430, 530)); const by = box.y + box.h; let under = by;
  if (photo) x.drawImage(halftone(photo, box.w, box.h), box.x, box.y); else if (drawing) { const k = Math.min(box.w / drawing.width, box.h / drawing.height); x.drawImage(drawing, box.x + (box.w - drawing.width * k) / 2, box.y + box.h - drawing.height * k, drawing.width * k, drawing.height * k); }
  x.strokeStyle = INK; x.lineWidth = 1.6; x.strokeRect(box.x, box.y, box.w, box.h); under = block(x, page.caption || '', box.x, by + 8, box.w, body(24, 'italic 400'), 28, { max: 2 });
  const sx = W - M - colW, limit = by + 60; rule(x, sx - 16 - thin / 2, box.y, thin, limit - box.y); let sy = box.y + 1; const side = (page.side || []).filter((s) => s && s.title); const left = [];
  for (const s of side) { const t = tall(x, s.title, colW, head(38), 37), b = tall(x, s.body, colW, body(22), 26); if (sy + t + b + 20 > limit) { left.push(s); continue; } if (sy > box.y + 1) { rule(x, sx + colW * 0.3, sy + 6, colW * 0.4, 1.6); sy += 14; } sy = block(x, s.title, sx, sy, colW, head(38), 37) + 5; sy = block(x, s.body, sx, sy, colW, body(22), 26) + 6; }
  if (page.weather && limit - sy > 62) { rule(x, sx, sy + 8, colW, 1.6); sy = block(x, 'Weather', sx, sy + 18, colW, head(30), 30); sy = block(x, page.weather, sx, sy, colW, body(22, 'italic 400'), 26, { max: Math.max(1, Math.floor((limit - sy) / 26)) }); }
  // below the picture: the story in two columns, small ads in the third
  y = Math.max(under, limit) + 14; rule(x, M, y, IN, 1.6); y += 14; const gap = 28, cw = (IN - gap * 2) / 3, h = foot - y - 12, cols = [0, 1, 2].map((i) => ({ x: M + (cw + gap) * i, y, w: cw, h })); for (const i of [1, 2]) rule(x, cols[i].x - gap / 2 - thin / 2, y, thin, h);
  const q = page.quote?.text ? page.quote : null, qText = q ? `\u201c${q.text.replace(/^\u201c|\u201d$/g, '')}\u201d` : '', qh = q ? tall(x, qText, cw - 20, body(29, 'italic 500'), 32) + tall(x, q.by, cw, body(21, '600'), 25) + 31 : 0; const second = { ...cols[1], h: Math.max(0, h - qh) }; const stop = story(x, page.lead || [], [cols[0], second]);
  if (q) { const top = stop.box ? stop.y : cols[1].y, slack = cols[1].y + h - top; let qy = top + Math.max(0, (slack - qh) / 2); rule(x, cols[1].x, qy + 6, cw, 3); qy = block(x, qText, cols[1].x + 10, qy + 15, cw - 20, body(29, 'italic 500'), 32, { align: 'center' }); qy = block(x, q.by, cols[1].x, qy + 1, cw, body(21, '600'), 25, { align: 'center' }); if (qy + 12 < cols[1].y + h) rule(x, cols[1].x, qy + 8, cw, 1.6); }
  const c3 = cols[2], ad = page.ad?.title ? page.ad : left[0]; let bottom = c3.y + h; if (ad) { const t = tall(x, ad.title, cw - 28, sign(27), 28), b = tall(x, ad.body, cw - 28, body(21), 24), ah = t + b + 24; bottom -= ah; x.lineWidth = 3.4; x.strokeRect(c3.x + 2, bottom + 2, cw - 4, ah - 4); x.lineWidth = 1.2; x.strokeRect(c3.x + 7, bottom + 7, cw - 14, ah - 14); const yy = block(x, ad.title, c3.x + 14, bottom + 11, cw - 28, sign(27), 28, { align: 'center' }); block(x, ad.body, c3.x + 14, yy, cw - 28, body(21), 24, { align: 'center' }); bottom -= 12; }
  let cy = c3.y - 6; if (bottom - cy > 74 && page.classifieds?.length) { cy = block(x, 'Classifieds', c3.x, cy, cw, head(34), 36, { align: 'center' }) + 3; for (const s of page.classifieds) { const t = tall(x, s, cw, body(20.5), 23.5); if (cy + t + 9 > bottom) continue; rule(x, c3.x, cy + 2, cw, 1); cy = block(x, s, c3.x, cy + 6, cw, body(20.5), 23.5); } }
  // the foot: what you are worth, and what is coming
  if (reward || next) {
    const fy = foot, fh = H - 40 - fy, half = reward && next ? IN / 2 : IN; rule(x, M, fy, IN, 4); rule(x, M, fy + 7, IN, 1.4); if (reward && next) rule(x, M + half, fy + 16, 1.4, fh - 22);
    if (reward) { x.textAlign = 'left'; x.font = sign(25, 700); x.fillText('Reward', M + 4, fy + 39); let s = 38; x.font = sign(s); const w = x.measureText(reward).width; if (w > half - 26) { s *= (half - 26) / w; x.font = sign(s); } x.fillText(reward, M + 3, fy + 78); }
    if (next) { const nx = reward ? M + half + 20 : M + 4, nw = (reward ? half : IN) - 24; x.textAlign = 'left'; x.font = head(33); inked(x, next.title || 'Tomorrow', nx, fy + 40); const line = [next.text, next.arriving].filter(Boolean).join(' '); let s = 22; x.font = body(s, 'italic 400'); let ls = wrap(x, line, nw); while (ls.length > 2 && s > 17) { x.font = body(--s, 'italic 400'); ls = wrap(x, line, nw); } ls.slice(0, 2).forEach((l, i) => x.fillText(l, nx, fy + 64 + i * (s + 2))); }
  }
  rule(x, M, H - 38, IN, 1.4); x.textAlign = 'center'; x.font = body(20, 'italic 400'); x.fillText(`${GAME}. In this one, you are the moose`, W / 2, H - 15); x.textAlign = 'left';
  wear(x);
  const out = canvas(W, H), o = out.getContext('2d'); o.drawImage(newsprint(), 0, 0); o.save(); o.globalAlpha = 0.045; o.translate(W, 0); o.scale(-1, 1); o.drawImage(plate, 9, 13); o.restore(); o.globalCompositeOperation = 'multiply'; o.globalAlpha = 0.95; o.drawImage(plate, 0, 0); o.globalAlpha = 1; o.globalCompositeOperation = 'source-over'; folds(o); return { canvas: out, photo: box };
}
/** Tired plates: the ink lies thinner in patches and misses a speck here and there. */
let tired = null;
function wear(x) {
  if (!tired) { const w = 300, h = 375, c = canvas(w, h), t = c.getContext('2d'), im = t.createImageData(w, h), r = new RNG(31); for (let i = 0; i < w * h; i++) { const X = i % w, Y = (i / w) | 0, patch = Math.sin(X * 0.043 + Math.sin(Y * 0.031) * 2.4) * Math.sin(Y * 0.037 + X * 0.011); im.data[i * 4 + 3] = clamp(0.02 + patch * 0.06 + (r.next() < 0.012 ? 0.6 * r.next() : 0) + r.next() * 0.07) * 255; } t.putImageData(im, 0, 0); tired = c; }
  x.save(); x.globalCompositeOperation = 'destination-out'; x.imageSmoothingEnabled = true; x.drawImage(tired, 0, 0, W, H); x.restore();
}
/** It was folded in four and carried under an arm. */
function folds(o) {
  const line = (at, across) => { const L = across ? W : H; for (const [d, w, col] of [[-26, 26, 'rgba(70,48,20,.0)'], [0, 3, 'rgba(255,252,240,.5)'], [3, 26, 'rgba(70,48,20,.17)']]) { const a = at + d, g = across ? o.createLinearGradient(0, a, 0, a + w) : o.createLinearGradient(a, 0, a + w, 0); g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); o.fillStyle = g; if (across) o.fillRect(0, a, L, w); else o.fillRect(a, 0, w, L); } };
  line(H * 0.497, true); line(W * 0.503, false); const s = o.createLinearGradient(0, 0, W, H); s.addColorStop(0, 'rgba(255,250,232,.16)'); s.addColorStop(0.5, 'rgba(255,250,232,0)'); s.addColorStop(1, 'rgba(60,40,16,.13)'); o.fillStyle = s; o.fillRect(0, 0, W, H);
}

// ---------- postcard ----------
/** 1200 x 675, colour, for sending to the person who said you would never beat them. */
export function printCard(photo, { dist, name, moose, place = '' }, drawLogo) {
  const w = 1200, h = 675, b = 22, c = canvas(w, h), x = c.getContext('2d'); x.fillStyle = '#f3ecdb'; x.fillRect(0, 0, w, h); const pw = w - b * 2, ph = h - b * 2, [sx, sy, sw, sh] = cover(photo.width, photo.height * (1 - STRIP), pw, ph); x.imageSmoothingQuality = 'high'; x.drawImage(photo, sx, sy, sw, sh, b, b, pw, ph);
  const g = x.createLinearGradient(0, h * 0.42, 0, h - b); g.addColorStop(0, 'rgba(10,14,11,0)'); g.addColorStop(0.55, 'rgba(10,14,11,.42)'); g.addColorStop(1, 'rgba(10,14,11,.86)'); x.fillStyle = g; x.fillRect(b, h * 0.42, pw, h * 0.58 - b);
  x.fillStyle = '#fff8e8'; x.shadowColor = 'rgba(8,12,9,.75)'; x.shadowBlur = 16; x.textBaseline = 'alphabetic'; x.font = sign(190); const big = dist < 100 ? dist.toFixed(1) : String(Math.round(dist)), nw = x.measureText(big).width; x.fillText(big, b + 30, h - b - 92); x.font = sign(92, 700); x.fillText('m', b + 46 + nw, h - b - 92);
  const line = `${name}, launched by ${moose}`; let s = 46; x.font = body(s, 'italic 500'); const lw = x.measureText(line).width; if (lw > 760) x.font = body((s *= 760 / lw), 'italic 500'); x.fillText(line, b + 38, h - b - 34); drawLogo(x, w - b - 30 - 236, h - b - 30 - 150, 236);
  if (place) { x.font = body(27, 'italic 400'); x.textAlign = 'right'; x.fillText(place, w - b - 26, b + 44); x.textAlign = 'left'; } x.shadowBlur = 0; return c;
}
