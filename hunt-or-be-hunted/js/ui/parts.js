// Pieces every full screen is made of.
import { el } from './dom.js';
import { icon } from './icons.js';
import { canvas, wood, paper, plate } from './textures.js';

export const btn = (label, onclick, { main = false, glyph, cl = '' } = {}) => el('button.btn' + (main ? '.main' : '') + cl, { type: 'button', onclick }, glyph ? icon(glyph) : null, el('span.lab', label));
/** A line in a list of things to do: glyph, words, optional small print. */
export const row = (glyph, label, onclick, sub) => el('button.row', { type: 'button', onclick }, icon(glyph), el('span', el('span.lab', label), sub ? el('small', sub) : null));
/** The last seven daily hunts as hoofprints, filled in for the days you were there. spelled: with the count next to it. */
export function week(G, spelled = false) { const days = G.daily.week(), n = G.daily.streak(), words = n > 1 ? `${n} days running` : `${days.filter((d) => d.on).length} of the last seven days`; return el('span.week', { role: 'img', 'aria-label': words }, days.map((d) => el('i' + (d.on ? '.on' : '') + (d.today ? '.today' : ''), icon('hoof'))), spelled ? el('span', words) : null); }
/** What this daily hunt came to, in one line. */
export function result(G, day = G.director.day) { const D = G.daily, list = day?.list || [], up = list.filter((e) => e.status === 'launched').length, best = D.done(G.run.daily); return [`You launched ${up} of ${list.length}`, best?.launched > up ? `Your best today is still ${best.launched}` : best?.tries === 1 ? 'First try' : ''].filter(Boolean).join('. '); }
/** Painted boards for the walls, a diner table and a sheet of old paper, made once, handed to the stylesheet as --wall, --table and --sheet. */
let papered = false;
export function surfaces() {
  if (papered) return; papered = true; const n = 5, bw = 168, H = 920, c = canvas(n * bw, H), x = c.getContext('2d'); x.rotate(Math.PI / 2);
  for (let i = 0; i < n; i++) x.drawImage(wood(H, bw, { seed: 60 + i, base: ['#24392f', '#22362d', '#273d32', '#23382e', '#253a30'][i], dark: '6,14,10', light: '132,170,148', knots: i % 2, scale: 1.3 }), 0, -(i + 1) * bw);
  x.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < n; i++) { const X = i * bw; x.fillStyle = 'rgba(4,10,7,.85)'; x.fillRect(X, 0, 3, H); x.fillStyle = 'rgba(160,196,174,.16)'; x.fillRect(X + 3, 0, 2, H); x.fillStyle = 'rgba(4,10,7,.28)'; x.fillRect(X + bw - 5, 0, 5, H); }
  const root = document.documentElement.style; root.setProperty('--wall', `url(${c.toDataURL('image/jpeg', 0.86)})`); const t = 6, th = 150, tw = 1100, desk = canvas(tw, t * th), d = desk.getContext('2d'); for (let i = 0; i < t; i++) { d.drawImage(wood(tw, th, { seed: 90 + i, base: ['#3c281a', '#38261a', '#41301f', '#36241a', '#3e2a1b', '#3a271b'][i], dark: '12,6,2', light: '150,108,70', knots: 1 + (i % 2), scale: 1.5 }), 0, i * th); d.fillStyle = 'rgba(6,3,1,.85)'; d.fillRect(0, i * th, tw, 3); d.fillStyle = 'rgba(255,214,160,.1)'; d.fillRect(0, i * th + 3, tw, 2); } root.setProperty('--table', `url(${desk.toDataURL('image/jpeg', 0.86)})`);
  root.setProperty('--sheet', `url(${paper(900, 1100, { seed: 8, edge: 'rgba(120,88,44,.2)' }).toDataURL('image/jpeg', 0.88)})`);
}
/** A full page with a way back, on a panelled wall. */
export function page(kit, { title, cl = '', body, first, key, pad, left, wide }) {
  surfaces(); const back = el('button.back', { type: 'button', onclick: () => leave() }, icon('back'), el('span', 'Back')), scroll = el('div.scroll', ...[body].flat()), node = el('div.page' + (cl ? '.' + cl : ''), el('header', back, el('h2', title)), scroll); if (wide) node.classList.add('roomy');
  const close = kit.screens.show({ node, first: first || back, key, pad, back: () => leave() }); let gone = false; function leave() { if (gone) return; gone = true; close(); left?.(); } return { node, leave };
}
/** Paint a plate() behind an element at its real size, now and whenever that changes. */
export function backing(n, o) {
  const cv = el('canvas.back-plate', { 'aria-hidden': 'true' }); n.prepend(cv); let W = 0, H = 0;
  const paint = () => { const w = n.offsetWidth, h = n.offsetHeight; if (!w || !h || (Math.abs(w - W) < 2 && Math.abs(h - H) < 2)) return; W = w; H = h; const k = Math.min(2, window.devicePixelRatio || 1), p = plate(w, h, { ...o, k }); cv.width = p.width; cv.height = p.height; cv.getContext('2d').drawImage(p, 0, 0); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(n); else requestAnimationFrame(paint); return n;
}
/** Show a big drawing at whatever size its canvas has on screen, properly averaged. Browsers skip pixels when they shrink a canvas by more than half. */
export function printed(cv, src) {
  let W = 0; const paint = () => { const w = cv.offsetWidth; if (!cv.isConnected) removeEventListener('resize', paint); if (!w || w === W) return; W = w; const k = Math.min(1, (w * Math.min(2, window.devicePixelRatio || 1)) / src().width), x = cv.getContext('2d'); cv.width = Math.round(src().width * k); cv.height = Math.round(src().height * k); x.imageSmoothingQuality = 'high'; x.drawImage(src(), 0, 0, cv.width, cv.height); };
  addEventListener('resize', paint); paint(); return () => { W = 0; paint(); };
}
/** Any first click: browsers only allow sound and pointer lock from inside one. */
export function wake(G) { try { G.audio.resume?.(); } catch { /* silent game, still a game */ } }
