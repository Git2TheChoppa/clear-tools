// Two conversations moose have: with their antlers (whose are still on, and which of two buttons is the one right now) and with their hooves (the dance).
import { clamp, damp } from '../core/math.js';
import { GENE } from '../game/progression.js';
import { el, text, sty, cls, play } from './dom.js';
import { icon } from './icons.js';
import { keycap } from './words.js';
import { hoofPad } from './steps.js';

const NS = 'http://www.w3.org/2000/svg', svg = (tag, o, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in o) n.setAttribute(k, o[k]); n.append(...kids); return n; };
/** What the picture asks for: the button, and one word for it. */
const SIGN = { ready: ['attack', 'Hold'], dodge: ['jump', 'Dodge'], open: ['attack', 'Hold'], finish: ['attack', 'Hold'], lean: ['attack', 'Hold'], gasp: ['attack', 'Let go!'], again: ['attack', 'Again'], now: ['attack', 'Tap'], keep: ['attack', 'Hold'] }, FULL = 0.9;

/** One antler with n points, its root at the bottom left. Points break off from the outside in, and leave a stump. */
function antler(n, left) {
  const Q = [[25, 57], [50, 43], [80, 41], [111, 23]], at = (u) => { const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [0, 1].map((i) => k.reduce((s, w, j) => s + w * Q[j][i], 0)); }, w = Math.min(21, 88 / n), tines = [], stumps = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, [x, y] = at(u), turn = -14 + 62 * u, L = 29 + 9 * Math.sin(Math.PI * u) + (i & 1 ? 3 : 0), put = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)})`, r = (a, b) => `${(a * w).toFixed(1)} ${(b * L).toFixed(1)}`;
    stumps.push(svg('path', { class: 'stump', transform: put, d: `M${r(-0.5, 0.25)}L${r(-0.42, -0.12)} ${r(-0.16, -0.03)} ${r(0.06, -0.2)} ${r(0.24, -0.06)} ${r(0.42, -0.14)} ${r(0.5, 0.25)}Z` })); tines.push(svg('path', { class: 'tine', d: `M${r(-0.5, 0.25)}C${r(-0.42, -0.35)} ${r(-0.3, -0.75)} ${r(0.06, -1)}C${r(0.16, -0.7)} ${r(0.42, -0.35)} ${r(0.5, 0.25)}Z` })); tines[i] = svg('g', { transform: put }, tines[i]);
  }
  const palm = svg('path', { class: 'palm', d: 'M1 70C10 66 18 62 25 57 50 43 80 41 111 23 121 34 115 56 92 67 66 79 34 79 3 79-1 76-2 72 1 70Z' }), node = svg('svg', { viewBox: '-6 -22 146 106', class: 'antler', 'aria-hidden': 'true' }, ...stumps, palm, ...tines); let now = n;
  const show = (k) => { for (let i = 0; i < n; i++) tines[i].style.display = i < k ? '' : 'none'; now = k; }; show(left);
  return { node, n, get left() { return now; }, show,
    /** The next ones fall off. */
    lose(k) { for (let i = now - 1, j = 0; i >= k; i--, j++) { const g = tines[i], a = play(g.firstChild, [{ transform: 'none', opacity: 1 }, { transform: `translate(${10 + 8 * j}px, -12px) rotate(50deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${26 + 14 * j}px, 78px) rotate(${190 + 60 * j}deg)`, opacity: 0 }], { duration: 760, delay: j * 90, easing: 'cubic-bezier(.3,.1,.7,.9)' }); if (a) a.onfinish = () => { a.cancel(); g.style.display = 'none'; }; else g.style.display = 'none'; } now = k; },
  };
}

export function createDuel(G) {
  const mine = el('div.corner.you'), his = el('div.corner.him'), racks = el('div.racks', mine, el('i', 'v.'), his), name = el('b'), title = el('i'), card = el('div.lower', name, title), blink = el('div.blink');
  const fill = svg('circle', { cx: 50, cy: 50, r: 44, pathLength: 100, class: 'fill' }), ring = svg('svg', { viewBox: '0 0 100 100', class: 'ring' }, svg('circle', { cx: 50, cy: 50, r: 44, class: 'rail' }), fill, svg('path', { class: 'notch', d: 'M50 1V13', transform: 'rotate(324 50 50)' })), key = el('span.hkey'), word = el('b'), sign = el('div.sign', el('div.cap', ring, key), word);
  const heart = el('div.warm', el('span.shell', icon('heart')), el('span.hot', icon('heart'))), her = el('div.her', heart, el('div', el('b'), el('span'))), caps = [-1, 1].map(() => el('span.hkey')), feet = [-1, 1].map((s, i) => hoofPad(s, 'div.pad', {}, icon('hoof'), caps[i])), steps = el('div.steps', ...feet.map((f) => f.node)), dance = el('div.dance', her, steps); const node = el('div.duel', racks, card, sign, dance, blink);
  let warm = 0, dev0 = '', you = null, him = null, who = '', shown = '', said = '';

  /** Whose antlers are still on. */
  function tally(side, was, has, label) {
    if (!was || was.n !== has.max || has.left > was.left) { was = antler(has.max, has.left); side.replaceChildren(was.node, el('span', label)); }
    else if (has.left < was.left) { was.lose(has.left); play(was.node, [{ transform: 'none' }, { transform: 'translateX(-.35em) rotate(-3deg)' }, { transform: 'translateX(.3em) rotate(2deg)' }, { transform: 'translateX(-.15em)' }, { transform: 'none' }], 320); } return was;
  }
  /** Returns what the one sign should say. */
  function fight(f) {
    const on = !!f, open = on && f.show && f.phase !== 'won' && f.phase !== 'lost'; cls(racks, 'on', open); cls(card, 'on', on && f.card); if (!on) { who = ''; you = him = null; return null; }
    if (who !== f.name) { who = f.name; you = him = null; text(name, f.name); text(title, f.title); } you = tally(mine, you, f.you, 'You'); him = tally(his, him, f.them, f.name); if (f.blink) wink(); const c = f.cue; if (!c) return null; const full = f.ring >= FULL;
    return { c, say: (c === 'open' || c === 'finish') && full ? 'Let go!' : SIGN[c][1], k: c === 'again' ? clamp(f.again / 8) : f.ring, bare: c === 'dodge', full: full && c !== 'again', x: 0 };
  }
  const wink = () => play(blink, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 220);
  /** The button, one word, and how far along you are. x: which side of the picture it belongs to. */
  function signal(q) {
    cls(sign, 'on', !!q); if (!q) { shown = said = ''; return; } const dev = G.input.device, act = q.act || SIGN[q.c][0], id = act + dev + (q.x || 0); if (id !== shown) { shown = id; key.replaceChildren(keycap(act, dev) || ''); sty(sign, 'left', q.x ? `${50 + 27 * q.x}%` : '50%'); }
    if (q.say + q.c !== said) { said = q.say + q.c; text(word, q.say); cls(sign, 'hot', q.say === 'Dodge' || q.say === 'Let go!' || q.say === 'Tap'); play(sign, [{ transform: 'translateX(-50%) scale(1.5)', opacity: 0.2 }, { transform: 'translateX(-50%) scale(.96)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], 150); }
    cls(sign, 'bare', !!q.bare); cls(sign, 'full', !!q.full); cls(sign, 'word', !!q.word); cls(sign, 'low', !!q.low); cls(key, 'down', G.input.down(act)); sty(fill, 'stroke-dashoffset', (100 - 100 * clamp(q.k || 0)).toFixed(0));
  }
  /** Somebody is on his way down (game/rally.js). */
  const rally = (q) => (q?.cue ? (q.cue === 'now' ? { c: 'now', say: 'Tap', k: 1, bare: true, low: true } : { c: 'keep', say: 'Hold', k: q.ring, full: q.ring >= 0.5, low: true }) : null);
  const ask = (q) => (q?.cue ? { c: 'keep', say: q.cue === 'go' ? 'Let go!' : 'Hold', k: q.ring, full: q.cue === 'go', low: true } : null);
  function court(q, rdt) {
    cls(dance, 'on', !!q); if (!q) { warm = 0; for (const f of feet) f.reset(); return null; } const g = GENE[q.gene]; text(her.lastChild.firstChild, q.name || ''); text(her.lastChild.lastChild, g ? `${g.name}. ${g.desc}` : ''); warm = damp(warm, clamp(q.interest || 0), 7, rdt); sty(heart, '--warm', warm.toFixed(3)); const beat = q.bpm ? 1 + 0.12 * Math.max(0, Math.cos((q.time * q.bpm * Math.PI) / 30)) ** 6 : 1; sty(heart, 'transform', `scale(${beat.toFixed(2)})`);
    const dev = G.input.device; if (dev !== dev0) { dev0 = dev; caps.forEach((c, i) => c.replaceChildren(dev === 'mouse' ? el('span.key', i ? 'D' : 'A') : icon('chevron'))); } for (const f of feet) f.show(q);
    if (q.cue === null || q.phase === 'won' || q.phase === 'lost') return null; if (q.cue === 0) return { c: 'keep', act: 'side', say: 'Wait', word: true, low: true }; return (q.first || q.ring < 0) && dev !== 'touch' ? { c: 'keep', act: 'side', say: q.cue < 0 ? 'Left' : 'Right', x: q.cue, word: true } : null;
  }
  return {
    node, teach() {}, size() {},
    update(rdt, on) { const H = G.hud, f = fight(on ? H.fight : null), c = court(on ? H.court : null, rdt); if (H.blink) { H.blink = false; wink(); } signal(f || c || (on && !H.fight && !H.court ? rally(H.rally) || ask(H.ask) : null)); },
  };
}
