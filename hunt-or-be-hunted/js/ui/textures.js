// Materials for things you could knock on: stained boards, cast bronze, polished brass, newsprint. All painted on canvases at run time.
import { RNG, clamp } from '../core/math.js';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const tiles = {};
/** Greyscale static, w x h pixels. Stretched over a surface it turns into mottling, grain or brushing depending on its proportions. */
function noise(w, h, seed = 1) {
  const key = `${w}x${h}:${seed}`; if (tiles[key]) return tiles[key]; const c = canvas(w, h), x = c.getContext('2d'), im = x.createImageData(c.width, c.height), r = new RNG(seed * 7919 + w * 31 + h);
  for (let i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = 128 + (r.next() + r.next() - 1) * 127; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); return (tiles[key] = c);
}
function smear(x, w, h, nw, nh, seed, alpha, mode = 'overlay') { x.save(); x.globalAlpha = alpha; x.globalCompositeOperation = mode; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(noise(Math.max(2, Math.round(nw)), Math.max(2, Math.round(nh)), seed), 0, 0, w, h); x.restore(); }

/** A sawn, stained board with grain that flows around its knots. */
export function wood(w, h, { seed = 1, base = '#6a4227', dark = '30,16,8', light = '205,150,96', knots = 2, scale = 1 } = {}) {
  const c = canvas(w, h), x = c.getContext('2d'), r = new RNG(seed); x.fillStyle = base; x.fillRect(0, 0, c.width, c.height);
  smear(x, w, h, 3, 9, seed, 0.5, 'soft-light'); smear(x, w, h, 5, h / (9 * scale), seed + 1, 0.45, 'soft-light');
  const ks = [...Array(knots)].map(() => ({ x: r.range(0.08, 0.92) * w, y: r.range(0.12, 0.88) * h, r: r.range(7, 15) * scale })); const step = 5.5 * scale, ph = r.range(0, 9);
  for (let y0 = -step * 3; y0 < h + step * 3; y0 += step * r.range(0.5, 1.4)) {
    x.beginPath(); for (let i = 0; i <= 48; i++) { const px = (i / 48) * w; let y = y0 + Math.sin(px * 0.0035 / scale + ph + y0 * 0.011) * 7 * scale + Math.sin(px * 0.011 / scale + y0 * 0.07) * 1.6 * scale; for (const k of ks) { const dx = (px - k.x) / (k.r * 4.2), dy = y0 - k.y; y += Math.sign(dy || 1) * k.r * 1.7 * Math.exp(-dx * dx) * Math.exp(-Math.abs(dy) / (k.r * 3)); } if (i) x.lineTo(px, y); else x.moveTo(px, y); }
    const lit = r.chance(0.3); x.strokeStyle = `rgba(${lit ? light : dark},${lit ? r.range(0.05, 0.16) : r.range(0.12, 0.4)})`; x.lineWidth = r.range(0.6, 2.1) * scale; x.stroke();
  }
  for (const k of ks) for (let i = 5; i > 0; i--) { x.beginPath(); x.ellipse(k.x, k.y, k.r * 1.5 * (i / 5), k.r * 0.85 * (i / 5), 0, 0, 7); x.fillStyle = `rgba(${dark},${i === 1 ? 0.6 : 0.17})`; x.fill(); }
  smear(x, w, h, w / 60, h / 1.2, seed + 2, 0.3, 'overlay'); smear(x, w, h, w / 2.2, h / 2.2, seed + 3, 0.12, 'overlay'); return c;
}
/** Cast or polished metal. tone: bronze | brass | gold */
const METAL = { bronze: ['#8a5a34', '#4c2f1b', '#c58d57', '#6d4427'], brass: ['#b98f45', '#7c5b25', '#e9cd83', '#94702f'], gold: ['#d3a23c', '#8e6418', '#ffe9a6', '#b88424'] };
export function metal(w, h, { seed = 1, tone = 'brass' } = {}) {
  const c = canvas(w, h), x = c.getContext('2d'), [a, b, hi, d] = METAL[tone]; const g = x.createLinearGradient(0, 0, w * 0.55, h); g.addColorStop(0, a); g.addColorStop(0.24, hi); g.addColorStop(0.38, a); g.addColorStop(0.68, b); g.addColorStop(0.84, d); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(0, 0, w, h);
  if (tone === 'bronze') { smear(x, w, h, w / 26, h / 26, seed, 0.5, 'soft-light'); smear(x, w, h, w / 5, h / 5, seed + 1, 0.3, 'soft-light'); smear(x, w, h, w / 1.6, h / 1.6, seed + 2, 0.2, 'overlay'); }
  else { smear(x, w, h, 5, h / 1.3, seed, 0.2, 'soft-light'); smear(x, w, h, w / 40, h / 1.1, seed + 1, 0.22, 'overlay'); smear(x, w, h, 4, 4, seed + 2, 0.35, 'soft-light'); }
  return c;
}
/** Newsprint or map paper: mottled, fibrous, darker toward the edges. */
export function paper(w, h, { seed = 1, base = '#e9e0ca', edge = 'rgba(120,88,44,.28)', fibres = 1 } = {}) {
  const c = canvas(w, h), x = c.getContext('2d'), r = new RNG(seed); x.fillStyle = base; x.fillRect(0, 0, w, h); smear(x, w, h, 5, 6, seed, 0.3, 'soft-light'); smear(x, w, h, w / 46, h / 46, seed + 1, 0.22, 'soft-light'); smear(x, w, h, w / 3, h / 3, seed + 2, 0.16, 'soft-light'); smear(x, w, h, w, h, seed + 3, 0.1, 'overlay');
  x.lineWidth = Math.max(0.6, w / 1700); for (let i = 0; i < (w * h * fibres) / 2600; i++) { const X = r.next() * w, Y = r.next() * h, a = r.next() * 6.28, l = r.range(3, 13) * (w / 1200); x.strokeStyle = r.chance(0.5) ? 'rgba(90,66,36,.11)' : 'rgba(255,252,240,.2)'; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * l, Y + Math.sin(a) * l, X + Math.cos(a + 0.7) * l * 1.6, Y + Math.sin(a + 0.7) * l * 1.6); x.stroke(); }
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.56); g.addColorStop(0, 'rgba(120,88,44,0)'); g.addColorStop(1, edge); x.fillStyle = g; x.fillRect(0, 0, w, h); return c;
}

/** Outline of a hand-cut board: straight-ish edges that wander by a pixel or two, corners knocked off. */
function cut(x, w, h, inset, corner, seed, wander) {
  const r = new RNG(seed), a = inset, b = w - inset, t = inset, m = h - inset; const j = () => r.range(-wander, wander), n = 7; x.beginPath(); x.moveTo(a + corner, t);
  for (let i = 1; i <= n; i++) x.lineTo(a + corner + ((b - a - corner * 2) * i) / n, t + (i < n ? j() : 0)); x.quadraticCurveTo(b, t, b, t + corner);
  for (let i = 1; i <= n; i++) x.lineTo(b + (i < n ? j() : 0), t + corner + ((m - t - corner * 2) * i) / n); x.quadraticCurveTo(b, m, b - corner, m);
  for (let i = 1; i <= n; i++) x.lineTo(b - corner - ((b - a - corner * 2) * i) / n, m + (i < n ? j() : 0)); x.quadraticCurveTo(a, m, a, m - corner);
  for (let i = 1; i <= n; i++) x.lineTo(a + (i < n ? j() : 0), m - corner - ((m - t - corner * 2) * i) / n); x.quadraticCurveTo(a, t, a + corner, t); x.closePath();
}
/**
 * A finished plate: material, cut outline, lit edges, fixing bolts. w, h in CSS pixels, k = pixel density.
 * kind: pine | stained | bronze | brass | gold
 */
export function plate(w, h, { kind = 'pine', seed = 1, k = 1, corner = 9, bolts = 2, lip = 0, boards = 0 } = {}) {
  const W = w * k, H = h * k, c = canvas(W, H), x = c.getContext('2d'), isWood = kind === 'pine' || kind === 'stained'; const wander = isWood ? 1.1 * k : 0;
  const skin = kind === 'pine' ? wood(W, H, { seed, base: '#9a6b3d', dark: '58,30,12', light: '240,196,136', scale: k }) : kind === 'stained' ? wood(W, H, { seed, base: '#4b2f1c', dark: '16,8,3', light: '156,108,66', scale: k }) : metal(W, H, { seed, tone: kind });
  x.save(); cut(x, W, H, 2 * k, corner * k, seed, wander); x.clip(); x.drawImage(skin, 0, 0);
  for (let i = 1; i < boards; i++) { const y = (H * i) / boards; x.fillStyle = 'rgba(8,4,2,.72)'; x.fillRect(0, y - k, W, 2 * k); x.fillStyle = 'rgba(255,226,176,.16)'; x.fillRect(0, y + k, W, k); }
  // Bevel: light from the upper left, the way every sign in this valley is lit.
  x.lineJoin = 'round'; for (const [ox, oy, col] of [[1.6, 1.8, isWood ? 'rgba(255,226,176,.42)' : 'rgba(255,246,214,.7)'], [-1.8, -2.2, 'rgba(10,5,2,.62)']]) { x.save(); x.translate(ox * k, oy * k); cut(x, W, H, 2 * k, corner * k, seed, wander); x.strokeStyle = col; x.lineWidth = 3 * k; x.stroke(); x.restore(); }
  if (lip) for (const [o, col] of [[0, 'rgba(20,10,4,.55)'], [1.5, 'rgba(255,240,200,.5)']]) { x.save(); x.translate(o * 0.7 * k, o * k); cut(x, W, H, (2 + lip) * k, corner * 0.6 * k, seed, 0); x.strokeStyle = col; x.lineWidth = 1.6 * k; x.stroke(); x.restore(); }
  x.restore();
  const by = bolts === 1 ? [[W / 2, 15 * k]] : bolts === 2 ? [[17 * k, H / 2], [W - 17 * k, H / 2]] : bolts === 4 ? [[15 * k, 15 * k], [W - 15 * k, 15 * k], [15 * k, H - 15 * k], [W - 15 * k, H - 15 * k]] : [];
  for (const [X, Y] of by) bolt(x, X, Y, 4.6 * k, isWood); return c;
}
export function bolt(x, X, Y, r, iron = true) {
  x.beginPath(); x.arc(X + r * 0.18, Y + r * 0.3, r * 1.2, 0, 7); x.fillStyle = 'rgba(8,4,2,.5)'; x.fill(); const g = x.createRadialGradient(X - r * 0.35, Y - r * 0.4, r * 0.1, X, Y, r); if (iron) { g.addColorStop(0, '#b9b4a8'); g.addColorStop(0.5, '#6c6a64'); g.addColorStop(1, '#2e2c29'); } else { g.addColorStop(0, '#fff2c8'); g.addColorStop(0.5, '#b98f45'); g.addColorStop(1, '#5e4318'); }
  x.beginPath(); x.arc(X, Y, r, 0, 7); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(15,8,4,.6)'; x.lineWidth = r * 0.3; x.beginPath(); x.moveTo(X - r * 0.6, Y + r * 0.25); x.lineTo(X + r * 0.6, Y - r * 0.25); x.stroke();
}
/** Dry rubber-stamp / worn ink: alpha noise to use as a CSS mask. */
let worn = null;
export function wornMask() { if (worn) return worn; const c = canvas(220, 120), x = c.getContext('2d'), im = x.createImageData(220, 120), r = new RNG(5), soft = canvas(220, 120), s = soft.getContext('2d'); smear(s, 220, 120, 34, 18, 4, 1, 'source-over'); const d = s.getImageData(0, 0, 220, 120).data; for (let i = 0; i < d.length; i += 4) { const v = d[i] / 255 + (r.next() - 0.5) * 0.55; im.data[i + 3] = clamp((v - 0.2) * 5) * 255; } x.putImageData(im, 0, 0); return (worn = `url(${c.toDataURL()})`); }
