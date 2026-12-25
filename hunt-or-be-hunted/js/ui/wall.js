// Two walls: the enamel badges you have earned, and everybody in the family who has been mounted.
import { RNG, hashStr } from '../core/math.js';
import { plaque } from '../content/press.js';
import { ROMAN } from '../content/names.js';
import { el, cls } from './dom.js';
import { icon, lootIcon, antlerPath, iconNames } from './icons.js';
import { page } from './parts.js';
import { metres, SEASON } from './words.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, at, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };

/** A walnut shield with that very bull's antlers on it, the way he wore them: junk included. */
export function shield(entry) {
  const a = entry.antlers || { size: 0.6, points: 8, seed: 3 }, k = Math.min(1.25, 0.42 + (a.size || 0.5) * 0.55), d = antlerPath({ size: a.size, points: a.points, seed: a.seed }, 92), r = new RNG(hashStr(entry.name || 'x')); const horn = ['#cbb58e', '#c2a677', '#d3bf9b'][r.int(0, 2)];
  const s = svg('svg', { viewBox: '0 0 300 270', class: 'shield', 'aria-hidden': 'true' }); const id = 'g' + Math.random().toString(36).slice(2, 8); const g = svg('linearGradient', { id, x1: 0, y1: 0, x2: 0.7, y2: 1 }, svg('stop', { offset: 0, 'stop-color': '#7d4c2b' }), svg('stop', { offset: 0.5, 'stop-color': '#5a331b' }), svg('stop', { offset: 1, 'stop-color': '#3d2010' })); s.append(svg('defs', {}, g));
  const outline = 'M150 78C176 78 196 90 214 86 222 128 219 190 150 252 81 190 78 128 86 86 104 90 124 78 150 78Z'; s.append(svg('path', { d: outline, fill: 'rgba(0,0,0,.5)', transform: 'translate(6 10)' }), svg('path', { d: outline, fill: `url(#${id})`, stroke: '#2a150a', 'stroke-width': 3 }), svg('path', { d: outline, fill: 'none', stroke: 'rgba(255,214,160,.28)', 'stroke-width': 2, transform: 'translate(150 160) scale(.9) translate(-150 -159)' }));
  for (const m of [1, -1]) { if ((m > 0 ? a.right : a.left) === false) continue; const t = `translate(${150 + m * 13} 118) scale(${m * k} ${k})`; s.append(svg('path', { d, transform: `translate(4 7) ${t}`, fill: 'rgba(0,0,0,.42)' }), svg('path', { d, transform: t, fill: horn }), svg('path', { d, transform: t, fill: 'none', stroke: '#7a5f3b', 'stroke-width': 1.6 })); }
  s.append(svg('path', { d: 'M124 112C134 100 166 100 176 112 178 126 170 136 166 150 162 172 158 186 150 186 142 186 138 172 134 150 130 136 122 126 124 112Z', fill: '#e2d3b2', stroke: '#8d744f', 'stroke-width': 2 }), svg('path', { d: 'M136 132c5-3 9 0 9 5s-6 7-9 4ZM164 132c-5-3-9 0-9 5s6 7 9 4ZM146 170c1-5 3-7 4-7s3 2 4 7c-2 4-6 4-8 0Z', fill: '#4a3722' })); return s;
}
const roman = (n) => (n > 1 ? ' ' + (ROMAN[n] || n) : '');
/** Hall of ancestors. */
export function hall(kit, list, left) {
  const items = list.map((e) => { let lines; try { lines = plaque(e).filter((l) => l && l !== e.name); } catch { lines = []; } return el('li.mount', shield(e), el('div.brass', el('b', e.name + (e.name.includes(' I') ? '' : roman(e.gen))), lines.slice(0, 3).map((l) => el('span', l))), el('p.wore', (e.loot || []).slice(0, 7).map((id) => icon(lootIcon(id))), el('span', [e.bounty, `${SEASON[e.season] || 'Autumn'}, year ${e.year}`].filter(Boolean).join('. ')))); });
  const empty = el('div.nobody', el('div.gap'), el('p', 'Nobody yet.'), el('p', 'When a hunter gets you, this is where he puts you. There is a hook ready'));
  return page(kit, { title: 'Hall of ancestors', cl: 'hall', wide: true, body: items.length ? el('ul.mounts', items) : empty, left });
}

/** The trophies module may be a stub, a list or a function; take what is there. */
function badges(G) { const T = G.trophies, got = G.save.data.trophies || {}; let l = typeof T?.list === 'function' ? T.list() : T?.list || []; if (!Array.isArray(l)) l = Object.values(l); return l.map((t) => ({ ...t, got: t.got ?? t.done ?? t.unlocked ?? t.has ?? !!got[t.id] })); }
export function trophies(kit, left) {
  const { G } = kit, all = badges(G).sort((a, b) => b.got - a.got || (b.when || 0) - (a.when || 0)), R = G.save.data.records, have = all.filter((t) => t.got).length; const glyph = (t) => (iconNames.includes(t.icon) ? t.icon : iconNames.includes(t.id) ? t.id : 'trophy');
  const line = (l, v) => el('div', el('dt', l), el('dd', v)); const book = el('dl.book', line('Longest launch', R.launch ? `${metres(R.launch)}${R.launchName ? ', ' + R.launchName : ''}` : 'None yet'), line('Most hunters in one bloodline', String(R.hunters || 0)), line('Best combo', String(R.combo || 0)), line('Longest flight', (R.air || 0).toFixed(1) + ' s'), line('Territories at once', String(R.territories || 0)), line('Generations', String(R.gen || 0)), R.streak ? line('Daily hunts in a row', String(R.streak)) : null, line('Most respect', String(Math.round(R.respect || 0))));
  const grid = el('ul.pinboard', all.map((t) => { const n = el('li', el('span.pinface', icon(glyph(t))), el('div', el('b', t.got || !t.hidden ? t.name : 'Not yet'), el('p', t.got || !t.hidden ? t.desc || t.how || '' : t.hint || 'You will know when it happens'))); cls(n, 'got', t.got); return n; }));
  return page(kit, { title: 'Trophies', cl: 'badges', wide: true, body: [all.length ? el('p.tally', `${have} of ${all.length} badges`) : null, all.length ? grid : null, el('h3', 'The record book'), book].filter(Boolean), left });
}
