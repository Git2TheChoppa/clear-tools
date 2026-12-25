// What your nose has to say, pinned to where the smell comes from. Reads itself out one line at a time.
import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { el, text, sty, cls } from './dom.js';
import { icon } from './icons.js';

const KIND = { human: ['Human', 'nose'], cow: ['Cow', 'cow'], rival: ['Rival bull', 'bull'], predator: ['Predator', 'claws'], fake: ['Not a moose', 'p_kyles'], family: ['Family', 'heart'] };
const SPEED = 46; // letters per second

export function createScents(G) {
  const node = el('div.scents'), pool = [], live = new Map(), v = new THREE.Vector3(); let em = 16, top = 0.2, low = 0.7, right = 1, reading = false;
  const make = () => { const ic = el('span.kind'), head = el('b'), dist = el('span.far'), read = el('div.read'), who = el('div.whois'), n = el('div.scent', el('div.head', ic, head, dist), read, who); node.append(n); return { n, ic, head, dist, read, who, rows: [], id: null, s: 0, kind: '' }; };
  const take = (e) => { const L = pool.pop() || make(); L.id = e.id; L.s = 0; L.typed = null; L.kind = ''; L.done = 0; L.foc = 0; cls(L.n, 'gone', false); return L; };
  const give = (L) => { live.delete(L.id); cls(L.n, 'gone', true); for (const r of L.rows) text(r, ''); text(L.who, ''); pool.push(L); };
  function write(L, e, rdt) {
    // Lines you had already read stay; new ones type themselves.
    if (L.typed === null) L.typed = e.lines.slice(0, e.focus && e.lines.length ? e.lines.length - 1 : e.lines.length).reduce((a, s) => a + s.length, 0); const all = e.lines.reduce((a, s) => a + s.length, 0); L.typed = Math.min(all, L.typed + rdt * SPEED); let left = Math.floor(L.typed);
    while (L.rows.length < e.lines.length) { const r = el('p'); L.rows.push(r); L.read.append(r); } for (let i = 0; i < L.rows.length; i++) { const s = e.lines[i] || ''; text(L.rows[i], s.length <= left ? s : s.slice(0, left)); left = Math.max(0, left - s.length); }
    const known = e.lines.length >= e.total && L.typed >= all, a = e.actor, title = a?.def?.title || a?.rival?.title || ''; if (known) { text(L.head, e.name || KIND[e.kind]?.[0]); text(L.who, title); } else { text(L.head, KIND[e.kind]?.[0] || 'Something'); text(L.who, ''); }
  }
  return {
    node, get reading() { return reading; },
    /** The part of the screen that is free for labels: below the notices, above the captions, left of the thumb buttons. */
    size(e, t, l, r) { em = e; top = t; low = l; right = r; },
    update(rdt, on) {
      const list = on ? G.hud.scents : []; reading = false; if (!list.length && !live.size) return; const W = G.width, H = G.height, placed = []; let shown = 0;
      // the one being read is laid out first; the rest keep clear of it
      for (const e of G.senses.focus && list.includes(G.senses.focus) ? [G.senses.focus, ...list.filter((q) => q !== G.senses.focus)] : list.slice().sort((a, b) => b.focus - a.focus)) {
        v.set(e.x, e.y + 0.9, e.z).project(G.camera); const sx = (v.x * 0.5 + 0.5) * W, sy = (0.5 - v.y * 0.5) * H, vis = v.z < 1 && v.z > -1 && sx > -40 && sx < W + 40 && shown < 6; let L = live.get(e.id); if (!vis) { if (L) L.s -= rdt * 6; continue; } if (!L) { L = take(e); live.set(e.id, L); } shown++;
        L.on = true; L.foc = clamp(L.foc + rdt * (e.focus ? 6 : -3)); const talk = L.foc > 0.02; if (e.focus && e.lines.length) reading = true; cls(L.n, 'open', e.focus); if (L.kind !== e.kind) { L.kind = e.kind; L.ic.replaceChildren(icon(KIND[e.kind]?.[1] || 'nose')); L.n.dataset.kind = e.kind; } text(L.dist, Math.round(e.dist) + ' m'); if (talk || e.lines.length) write(L, e, rdt);
        // keep the whole label on screen, and off the labels that matter more
        let rows = 1; for (const s of e.lines) rows += Math.ceil(s.length / 28); const wide = em * (talk ? 17 : 6), tall = em * (talk ? 2.4 + 1.7 * rows : 2); let x = clamp(sx + em * 1.1, em * 1.2, W * right - wide - em), y = clamp(sy - tall * 0.5, H * top, Math.max(H * top, H * low - tall)); let near = false; for (const q of placed) { if (x > q.x - em * 5 && x < q.x + q.w && y > q.y - em * 1.7 && y < q.y + q.h) { if (q.f) near = true; else y = q.y + em * 1.9; } } placed.push({ x, y, w: talk ? wide : em * 5, h: talk ? tall : em * 1.8, f: e.focus }); L.s = clamp(L.s + rdt * 6); if (y > H * (low + 0.1)) L.s = 0;
        sty(L.n, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`); sty(L.n, 'opacity', (L.s * (e.focus ? 1 : near ? 0 : 0.45 + 0.5 * e.strength)).toFixed(2));
      }
      for (const L of [...live.values()]) { if (!L.on) L.s -= rdt * 5; L.on = false; if (L.s <= 0) give(L); else if (!list.length) sty(L.n, 'opacity', L.s.toFixed(2)); }
    },
  };
}
