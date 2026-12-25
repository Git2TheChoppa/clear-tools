// How to play, as a plate from a field guide: the animal, numbered, and what each part does.
import { el, reduced, play } from './dom.js';
import { icon } from './icons.js';
import { page } from './parts.js';
import { keycap } from './words.js';
import { portrait, engrave } from './studio.js';

/** [part, words, actions, where on the animal in metres (x right, y up, nose toward -z)] */
const PARTS = [
  ['Antlers', 'Hold to lower them, let go to charge. Tap again as you hit and he goes twice as far', ['attack'], [-0.85, 2.42, -1.2]],
  ['Nose', 'Hold to smell who is out there, what they had for lunch and why they are sad', ['sniff'], [0, 1.5, -2.1]],
  ['Mouth', 'Hold to eat. Eating heals. The other button is for shouting', ['use', 'bellow'], [0, 1.2, -1.62]],
  ['Front legs', 'Gallop, sneak, jump', ['sprint', 'sneak', 'jump'], [0.2, 0.55, -0.72]],
  ['Back legs', 'Kick whatever is behind you. It will not have expected it', ['kick'], [0.2, 0.5, 0.85]],
  ['The whole animal', 'Stop moving among trees and nobody can tell you from one', [], [0, 1.75, 0.35]],
];
let shot = null;
export function howto(kit, left) {
  const { G } = kit, dev = G.input.device; const pic = el('div.engraving'); const list = el('ol', PARTS.map(([part, words, keys]) => el('li', el('div', el('b', part), el('p', words)), el('span.keys-for', keys.map((k) => keycap(k, dev)).filter(Boolean)))));
  const sheet = el('div.guide', el('div.figure', pic, el('p.fig', el('i', 'Alces alces.'), ' Adult male. Do not approach')), el('div.legend', el('h3', 'Get them before they get you'), list));
  const p = page(kit, { title: 'How to play', cl: 'howto', wide: true, body: sheet, left }); play(sheet, [{ opacity: 0, transform: 'translateY(2em) rotate(1.4deg)' }, { opacity: 1, transform: 'none' }], 360);
  const show = () => { if (!shot) return; pic.replaceChildren(shot.canvas); shot.marks.forEach(([u, v], i) => { const n = el('span.mark', String(i + 1)); n.style.left = u * 100 + '%'; n.style.top = v * 100 + '%'; pic.append(n); }); };
  // the photograph costs a moment, so the page opens first
  if (shot) show(); else setTimeout(() => { try { const q = portrait(G, { scale: 1, antlers: { size: 1.2, points: 18, seed: 11 } }, { w: 1200, h: 960, yaw: Math.PI / 2 - 0.42, y: 1.28, zoom: 1.14, x: -0.5 }); shot = { canvas: engrave(q.canvas), marks: PARTS.map((s) => q.at(...s[3])) }; } catch (e) { console.warn('[plate]', e); pic.append(icon('moose')); return; } show(); if (!reduced()) play(pic, [{ opacity: 0 }, { opacity: 1 }], 300); }, 60);
  return p;
}
