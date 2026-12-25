// Words, numbers and glyphs shared by every part of the interface.
import { el } from './dom.js';
import { icon } from './icons.js';

export const SEASON = ['Autumn', 'Winter', 'Spring', 'Summer'];
export const COLOR = { bone: '#f0e7d4', bone2: '#d6c9ac', dark: '#0f1915', blaze: '#ff5a0a', rose: '#f09a86', slate: '#a9bfc9', brass: '#e2bd6b', sky: '#9fd4ec', red: '#e5543a', moss: '#9dbb9f' };
/** 34.2 m, 112 m */
export const metres = (d) => (d < 100 ? d.toFixed(1) : Math.round(d)) + ' m';
export const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const kilos = (kg) => Math.round(kg) + ' kg';

/** What a landing is called while the number is still warm. Anything unknown becomes "into a <thing>". */
const LAND = { water: 'Splashdown', tree: 'Stuck in a tree', roof: 'On a roof', ground: '' };
export const landing = (k) => LAND[k] ?? `Into a ${String(k).replace(/([A-Z])/g, ' $1').toLowerCase()}`;

/** Glyph or letter for an action on the device in the player's hands. Values with a leading # are icons. */
const KEYS = {
  mouse: { attack: '#mouseL', sniff: '#mouseR', use: 'E', kick: 'F', sneak: 'C', sprint: 'Shift', bellow: 'Q', jump: 'Space', map: 'M', pause: 'Esc', look: '#mouse', move: 'WASD', side: 'A D', photo: 'V' },
  pad: { attack: 'RT', sniff: 'LT', use: 'X', kick: 'LB', sneak: 'B', sprint: 'L3', bellow: 'Y', jump: 'A', map: 'View', pause: 'Menu', look: 'RS', move: 'LS', side: 'LS', photo: '#dpad' },
  touch: { attack: '#rack', sniff: '#nose', use: '#hoof', kick: '#kick', sneak: '#sneak', bellow: '#bellow', look: '#eye', move: '#hoof', sprint: '#hoof', side: '#hoof', photo: '#camera' },
};
/** A small keycap: letter, mouse with the right button filled, pad button or touch icon. */
export function keycap(action, device) {
  const v = (KEYS[device] || KEYS.mouse)[action]; if (!v) return null; return v[0] === '#' ? el('span.key.glyph', icon(v.slice(1))) : el('span.key' + (v.length > 2 ? '.wide' : ''), v);
}
/** Which control each hint is about. */
export const HINT_KEY = { look: 'look', move: 'move', charge: 'attack', toss: 'attack', sniff: 'sniff', sneak: 'sneak', kick: 'kick', sprint: 'sprint', bellow: 'bellow', rival: 'bellow', eat: 'use', selfie: 'photo', lock: 'attack', dance: 'side', tree: null, home: null };

/** Fixed-width digits, so a running number does not wobble. */
export function counter(cls = '') {
  const node = el('span.count' + cls), cells = []; let shown = '';
  return { node, set(s) { if (s === shown) return; shown = s; while (cells.length < s.length) { const c = el('b'); cells.push(c); node.append(c); } cells.forEach((c, i) => { const ch = s[i] ?? ''; if (c._t === ch) return; c._t = ch; c.textContent = ch; c.className = ch === '.' ? 'dot' : ch === '' ? 'none' : ''; }); } };
}
