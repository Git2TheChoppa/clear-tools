// A launch as a video for somebody else's phone: you watch it once while it is being shot, then it is yours.
// Tall by default, because that is how it will be watched. The words on it have to do the work without sound.
import { SETUP, ABOUT, UNAWARE, AWARE, SIGNOFF, ROLLING, DEAF } from '../content/reel.js';
import { landingAt } from '../content/landings.js';
import { shareText } from '../content/press.js';
import { clamp, lerp, smooth } from '../core/math.js';
import { canvas } from './textures.js';
import { curl, el, play, sty, text } from './dom.js';
import { btn } from './parts.js';
import { drawLogo, fontsReady, GAME, SIGN, SERIF, RATIO } from './logo.js';
import { save, copy, dare, slug } from './share.js';
import { COLOR, metres } from './words.js';

const DARK = 'rgba(9,12,9,.86)', used = {};
/** The next one of a list that has not been on a video yet. */
const pick = (key, list) => { const n = (used[key] = ((used[key] ?? -1) + 1) % list.length); return list[n]; };
/** What goes on this video, decided once so that a second take says the same. */
function script(c) {
  if (c.script) return c.script; const own = ABOUT[c.id], line = own && (used[c.id] ?? -1) < own.length - 1 ? pick(c.id, own) : c.rec.sneaky ? pick('un', UNAWARE) : pick('aw', AWARE); const at = c.landing && c.landing !== 'ground' && c.landing !== 'water' ? landingAt(c.landing) : c.landing === 'water' ? 'into the lake' : '';
  return (c.script = { about: line.replace('{n}', c.name), where: at || '', off: pick('off', SIGNOFF) });
}
/** Balanced lines, centred, with a dark edge so they can be read over snow and sky. y is the first baseline. fit: one line, smaller if need be. Returns the last baseline. */
function letters(x, words, cx, y, size, { font = SIGN, weight = 800, fill = '#fff', wide = 600, edge = 0.15, lead = 1.1, style = 'normal', fit = false, k = 1 } = {}) {
  if (!words || k <= 0.01) return y; words = curl(words); const set = (px) => { x.font = `${style} ${weight} ${px}px ${font}`; return x.measureText(words).width; }; let full = set(size); if (fit && full > wide) full = set((size *= wide / full)); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; const n = fit ? 1 : Math.ceil(full / wide), rows = []; let row = '';
  for (const w of words.split(' ')) { const t = row ? row + ' ' + w : w; if (row && rows.length < n - 1 && x.measureText(t).width > full / n + size * 0.9) { rows.push(row); row = w; } else row = t; } rows.push(row);
  const was = x.globalAlpha; x.globalAlpha = was * k; rows.forEach((r, i) => { const b = y + i * size * lead; if (edge) { x.lineWidth = size * edge; x.strokeStyle = DARK; x.strokeText(r, cx, b); } x.fillStyle = fill; x.fillText(r, cx, b); }); x.globalAlpha = was; return y + (rows.length - 1) * size * lead;
}
/** The result, like on the evening news: names on the left, points on the right. */
function board(x, rows, cx, y, size, wide, k) {
  if (k <= 0.01) return; x.font = `600 ${size}px ${SIGN}`; const gap = size * 1.1, need = Math.max(...rows.map(([a, b]) => x.measureText(a).width + gap + x.measureText(b).width)), z = Math.min(1, wide / need), w = Math.max(need * z, Math.min(wide, size * 8)); x.font = `600 ${size * z}px ${SIGN}`; x.textBaseline = 'alphabetic'; const was = x.globalAlpha; x.globalAlpha = was * k;
  rows.forEach(([a, b], i) => { const by = y + i * size * 1.28; x.fillStyle = i ? COLOR.bone2 : COLOR.bone; x.textAlign = 'left'; x.fillText(a, cx - w / 2, by); x.textAlign = 'right'; x.fillText(b, cx + w / 2, by); }); x.globalAlpha = was;
}
const rise = (t, from, secs = 0.22) => smooth(0, 1, (t - from) / secs);

/** Writes on one frame. s is the replay stage: which shot, how long it has been on (since), how far he has flown (far).
    On a tall picture the top tenth, the bottom quarter and the right edge stay empty: phones put their own buttons there. */
export function ink(x, W, H, s) {
  const c = s.clip, w = script(c), tall = H > W, u = Math.min(W, H) / 720, cx = W / 2, Y = (a, b) => H * (tall ? a : b), t = s.since; x.save();
  if (s.shot.card) {
    const k = rise(t, 0, 0.35), n = clamp((t - 0.25) / 0.5), lw = tall ? W * 0.6 : H * 0.6, lx = tall ? (W - lw) / 2 : W * 0.11, ly = tall ? H * 0.17 : (H - lw * RATIO) / 2, nx = tall ? cx : W * 0.71, wide = tall ? W * 0.8 : W * 0.44; x.fillStyle = `rgba(7,12,9,${(0.74 * k).toFixed(3)})`; x.fillRect(0, 0, W, H); x.globalAlpha = k; x.fillStyle = COLOR.bone; drawLogo(x, lx, ly, lw);
    letters(x, `${(c.dist * smooth(0, 1, n)).toFixed(1)} m`, nx, Y(0.535, 0.44), 160 * u, { fill: COLOR.blaze, edge: 0, wide, fit: true }); letters(x, w.where, nx, Y(0.568, 0.51), 34 * u, { font: SERIF, style: 'italic', weight: 400, fill: COLOR.bone2, edge: 0, wide, fit: true, k: rise(t, 0.7) });
    board(x, [[c.moose, String(c.wins || 1)], [c.name, '0']], nx, Y(0.625, 0.61), 40 * u, wide, rise(t, 0.8)); letters(x, w.off, nx, Y(0.725, 0.805), 52 * u, { fill: COLOR.bone, edge: 0, wide, k: rise(t, 1.05) });
  } else if (s.shot.cam === 'eyes') {
    const y = letters(x, SETUP, cx, Y(0.17, 0.165), 58 * u, { wide: W * 0.86, fit: true }); letters(x, w.about, cx, y + 54 * u, 36 * u, { weight: 600, wide: W * 0.78, k: rise(t, 0.35) });
    const said = c.words.filter((q) => q.t <= s.t && s.t - q.t < 2.4).pop(); if (said && s.t < c.at) letters(x, `“${said.text}”`, cx, Y(0.72, 0.88), 34 * u, { font: SERIF, weight: 500, wide: W * 0.76, edge: 0.2 });
  } else {
    if (s.t > c.at) { const down = s.t - c.land, pop = down > 0 ? 1 + 0.28 * Math.exp(-down * 9) : lerp(0.6, 1, rise(s.t, c.at, 0.06)); letters(x, `${s.far.toFixed(1)} m`, cx, Y(0.665, 0.855), 132 * u * pop, { fill: down > 0 ? COLOR.blaze : '#fff', edge: 0.11 }); if (down > 0) letters(x, w.where, cx, Y(0.698, 0.905), 34 * u, { font: SERIF, style: 'italic', weight: 500, edge: 0.2, k: rise(down, 0, 0.12) }); }
    if (c.line) letters(x, c.line.text, cx, Y(0.74, w.where && s.t > c.land ? 0.96 : 0.92), 31 * u, { font: SERIF, weight: 500, wide: W * 0.76, edge: 0.2, lead: 1.2, k: rise(s.t, c.at + 0.45, 0.2) });
    if (c.perfect && s.t > c.at) letters(x, 'Perfect', cx, Y(0.56, 0.68), 40 * u, { fill: COLOR.blaze, k: rise(s.t, c.at + 0.1, 0.05) });
  }
  if (!s.shot.card) letters(x, GAME, cx, Y(0.112, 0.075), 25 * u, { weight: 700, fill: 'rgba(255,255,255,.92)', edge: 0.2 }); if (s.flash > 0) { x.globalAlpha = s.flash * 0.85; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); } x.restore();
}

const SHAPES = { tall: [9, 16], wide: [16, 9] };
/** The text that goes with it, with a way to answer it where the page has an address of its own. */
function words(G, c) { let t; try { t = shareText('launch', { run: G.run, rec: c.rec }); } catch { t = `${c.name}, ${metres(c.dist)}\n${GAME}`; } const link = dare(G, c.dist, c.moose); return t + (link ? '\n' + link : ''); }
/** Open the cutting room over whatever is on screen. after() runs when it closes. */
export function reel(kit, clip = kit.G.replay.clips[0], after) {
  if (!clip) return null;
  const { G } = kit, able = G.replay.canFilm?.(), base = G.quality.tier === 'high' || G.quality.tier === 'ultra' ? 1080 : 720, all = G.replay.clips.includes(clip) ? G.replay.clips.slice(0, 5) : [clip]; let shape = 'tall', got = null, gone = false, take = 0, stage = null, url = '';
  const glass = el('div.lens'), bar = el('i'), note = el('p.sub', { 'aria-live': 'polite' }), keep = btn('Save video', () => got && save(kit, got.blob, `${slug(clip.name)}-${Math.round(clip.dist)}m.${got.ext}`, keep, `${clip.name}, ${clip.dist.toFixed(1)} m`), { main: true, glyph: 'save' });
  const takes = all.map((c) => el('button', { type: 'button', role: 'radio', onclick: () => { if (c !== clip) { clip = c; roll(); } } }, el('span', c.name), ' ', el('b', metres(c.dist)))), pickers = Object.keys(SHAPES).map((id) => el('button', { type: 'button', role: 'radio', onclick: () => { if (shape !== id) { shape = id; roll(); } } }, id === 'tall' ? 'Tall' : 'Wide')), again = btn('Once more', () => roll(), { glyph: 'play' }), done = btn('Done', () => leave());
  const node = el('div.viewer.cutting', el('div.scroll', el('div.reel', glass, el('div.film-bar', bar))), el('footer', note, all.length > 1 ? el('div.tiers.takes', { role: 'radiogroup', 'aria-label': 'Which launch' }, takes) : null, el('div.tiers', { role: 'radiogroup', 'aria-label': 'Shape of the video' }, pickers), keep, btn('Copy text', (e) => copy(kit, words(G, clip), e.currentTarget), { glyph: 'copy' }), again, done));
  const close = kit.screens.show({ node, first: done, back: () => leave(), update: () => { if (stage && G.replay.stage === stage) { const cuts = stage.shots, n = cuts.indexOf(stage.shot), q = stage.shot, k = q.card ? stage.card / q.card : clamp((stage.t - q.from) / (q.to - q.from)); sty(bar, 'transform', `scaleX(${((stage.rounds ? cuts.length : n + k) / cuts.length).toFixed(3)})`); } } });
  const drop = () => { if (url) URL.revokeObjectURL(url); url = ''; };
  function leave() { if (gone) return; gone = true; take++; G.replay.end(); drop(); close(); after?.(); }
  async function roll() {
    const me = ++take; G.replay.end(); drop(); got = null; pickers.forEach((b, i) => b.setAttribute('aria-checked', String(Object.keys(SHAPES)[i] === shape))); takes.forEach((b, i) => b.setAttribute('aria-checked', String(all[i] === clip))); keep.disabled = true; keep.hidden = !able; again.hidden = true; text(note, able ? ROLLING : DEAF); await fontsReady(700); if (gone || me !== take) return;
    const [a, b] = SHAPES[shape], w = Math.round((base * a) / Math.min(a, b)), h = Math.round((base * b) / Math.min(a, b)), cv = canvas(w, h); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${clip.name} leaves`); glass.replaceChildren(cv); sty(node, '--shape', a / b); stage = G.replay.begin(clip, { frame: cv, record: able, loop: !able, reel: true, size: [w, h], ink }); if (!stage) { text(note, 'The film jammed'); return; }
    const film = await stage.video; if (gone || me !== take) return; again.hidden = false; if (!film) { if (able) text(note, 'The film jammed. Once more'); return; } got = film; url = URL.createObjectURL(film.blob); const v = el('video', { src: url, loop: true, autoplay: true, playsinline: true, 'aria-label': `${clip.name}, ${clip.dist.toFixed(1)} metres` }); v.muted = true; v.addEventListener('playing', () => { if (me === take) glass.replaceChildren(v); }, { once: true }); v.play?.().catch(() => {});
    text(note, ''); keep.disabled = false; keep.focus({ preventScroll: true }); play(keep, [{ transform: 'scale(.92)' }, { transform: 'scale(1.05)', offset: 0.6 }, { transform: 'none' }], 320);
  }
  roll(); return leave;
}
