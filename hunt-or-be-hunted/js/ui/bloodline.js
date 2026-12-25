// Who are you this time: a name and a bull. Bulls you have not earned stand in the dark and say what they want.
import { BULL_NAMES } from '../content/names.js';
import { el, cls } from './dom.js';
import { icon } from './icons.js';
import { page, btn } from './parts.js';
import { portrait, silhouette } from './studio.js';
import { SEASON } from './words.js';

let bag = [];
/** Names come out of a shuffled bag, so pressing the button never gives the same one twice in a row. */
function anyName() { if (!bag.length) bag = BULL_NAMES.map((n) => [Math.random(), n]).sort((a, b) => a[0] - b[0]).map((p) => p[1]); return bag.pop(); }
/** An editable name with a shuffle button. -> {node, value} */
export function nameField(start = anyName(), label = 'Your name') {
  const input = el('input', { type: 'text', maxlength: 26, spellcheck: 'false', autocomplete: 'off', 'aria-label': label }); input.value = start; const fit = () => { input.style.width = Math.max(6, input.value.length + 1.5) * 0.6 + 'em'; }; fit(); input.addEventListener('input', fit);
  const node = el('div.namer', el('span', label), input, el('button.shuffle', { type: 'button', 'aria-label': 'Another name', onclick: () => { input.value = anyName(); fit(); } }, icon('shuffle'))); return { node, get value() { return input.value.trim() || anyName(); } };
}

const COATS = { white: 'white', black: 'black' }, pics = {};
const RACK = { runt: { size: 0.6, points: 8, seed: 4 }, unit: { size: 1.15, points: 16, seed: 21 }, legend: { size: 1.45, points: 24, seed: 9 }, jack: { size: 1.2, points: 15, seed: 14, right: false }, legs: { size: 0.95, points: 12, seed: 6 }, regular: { size: 1.05, points: 14, seed: 11 }, showoff: { size: 1.3, points: 20, seed: 31 }, ghost: { size: 1.05, points: 14, seed: 17 }, dad: { size: 1, points: 13, seed: 8 }, local: { size: 1, points: 13, seed: 2 } };
/** One photograph per breath, so the page never stalls. */
function shoot(G, list, slots) {
  let i = 0; const next = () => { const b = list[i++]; if (!b) return; const slot = slots[b.id]; if (!slot.isConnected) return; const key = b.id + b.unlocked; try { if (!pics[key]) { const p = portrait(G, { scale: b.scale || 1, coat: COATS[b.coat] || null, antlers: { left: true, right: true, ...(RACK[b.id] || RACK.local) } }, { w: 480, h: 284, yaw: Math.PI * 0.7, zoom: 1.04, x: -0.42, y: 1.8, light: b.unlocked ? 'day' : 'off' }).canvas; pics[key] = b.unlocked ? p : silhouette(p, '#070c0a'); } slot.replaceChildren(pics[key]); } catch (e) { console.warn('[portrait]', e); slot.replaceChildren(icon('bull')); } setTimeout(next, 30); }; setTimeout(next, 80);
}
/** choose({name, bull}) is called with the final pick. ending = the run that would be left behind, if any. */
export function bloodline(kit, { name, bull = 'local', ending, choose, left }) {
  const { G } = kit, list = G.flow.bulls.list(); let picked = list.find((b) => b.id === bull && b.unlocked) ? bull : 'local'; const field = nameField(name), slots = {}, cards = {};
  const go = btn('', () => choose({ name: field.value, bull: picked }), { main: true }); const mark = () => { for (const b of list) { cls(cards[b.id], 'picked', b.id === picked); cards[b.id].setAttribute('aria-checked', String(b.id === picked)); } go.querySelector('.lab').textContent = picked === 'local' ? 'Begin' : `Begin as ${list.find((b) => b.id === picked).name}`; };
  const grid = el('div.bulls', { role: 'radiogroup', 'aria-label': 'Choose your bull' }, list.map((b) => { const n = (cards[b.id] = el('button.bull', { type: 'button', role: 'radio', onclick: () => { if (!b.unlocked) return; picked = b.id; mark(); G.events.emit('ui', { what: 'pick' }); } }, (slots[b.id] = el('span.shot', icon('bull'))), el('span.about', el('b', b.name), b.unlocked ? el('span.does', b.effect) : null, b.unlocked ? el('i', b.flavor) : el('i.how', b.how)))); cls(n, 'shut', !b.unlocked); return n; })); mark();
  const p = page(kit, { title: 'New bloodline', cl: 'plain.lineage', wide: true, body: [grid], first: go, left }); p.node.append(el('footer', field.node, el('div.go', ending ? el('p', `${ending.name}, ${SEASON[ending.season].toLowerCase()} of year ${ending.year}, will be left to fend for himself`) : null, go))); go.focus({ preventScroll: true }); shoot(G, list, slots); return p;
}
