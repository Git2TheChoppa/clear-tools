// Two conversations moose have: with their antlers (whose are still on, and which of two buttons is the one right now) and with their hooves (the dance).
import { clamp, damp, smooth } from '../core/math.js';
import { GENE } from '../game/progression.js';
import { el, text, sty, cls, play } from './dom.js';
import { icon, drawIcon } from './icons.js';
import { COLOR, keycap } from './words.js';

const NS = 'http://www.w3.org/2000/svg', svg = (tag, o, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in o) n.setAttribute(k, o[k]); n.append(...kids); return n; };
/** What the picture asks for: the button, and one word for it. */
const SIGN = { ready: ['attack', 'Hold'], dodge: ['jump', 'Dodge'], open: ['attack', 'Hold'], finish: ['attack', 'Hold'], lean: ['attack', 'Hold'], gasp: ['attack', 'Let go!'], again: ['attack', 'Again'] }, FULL = 0.9;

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
  const heart = el('div.warm', el('span.shell', icon('heart')), el('span.hot', icon('heart'))), her = el('div.her', heart, el('div', el('b'), el('span'))), cv2 = el('canvas', { 'aria-hidden': 'true' }), d = cv2.getContext('2d'), cue = el('div.cue'), dance = el('div.dance', her, cv2, cue); const node = el('div.duel', racks, card, sign, dance, blink);
  let em = 16, dpr = 1, W2 = 0, H2 = 0, warm = 0, pops = [], cued = '', lesson = '', you = null, him = null, who = '', shown = '', said = ''; const judged = new WeakSet();
  const fit = (cv, w, h) => { cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); };

  /** Whose antlers are still on. */
  function tally(side, was, has, label) {
    if (!was || was.n !== has.max || has.left > was.left) { was = antler(has.max, has.left); side.replaceChildren(was.node, el('span', label)); }
    else if (has.left < was.left) { was.lose(has.left); play(was.node, [{ transform: 'none' }, { transform: 'translateX(-.35em) rotate(-3deg)' }, { transform: 'translateX(.3em) rotate(2deg)' }, { transform: 'translateX(-.15em)' }, { transform: 'none' }], 320); } return was;
  }
  function fight(f) {
    const on = !!f, open = on && f.show && f.phase !== 'won' && f.phase !== 'lost'; cls(racks, 'on', open); cls(card, 'on', on && f.card); const c = on ? f.cue : null; cls(sign, 'on', !!c); if (!on) { shown = said = who = ''; you = him = null; return; }
    if (who !== f.name) { who = f.name; you = him = null; text(name, f.name); text(title, f.title); } you = tally(mine, you, f.you, 'You'); him = tally(his, him, f.them, f.name); if (f.blink) play(blink, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 220); if (!c) { shown = said = ''; return; }
    const dev = G.input.device, [act, w] = SIGN[c], full = f.ring >= FULL, say = (c === 'open' || c === 'finish') && full ? 'Let go!' : w, id = act + dev; if (id !== shown) { shown = id; key.replaceChildren(keycap(act, dev)); }
    if (say + c !== said) { said = say + c; text(word, say); cls(sign, 'hot', say === 'Dodge' || say === 'Let go!'); play(sign, [{ transform: 'translateX(-50%) scale(1.5)', opacity: 0.2 }, { transform: 'translateX(-50%) scale(.96)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], 150); }
    const k = c === 'again' ? clamp(f.again / 8) : f.ring; cls(sign, 'bare', c === 'dodge'); cls(sign, 'full', full && c !== 'again'); cls(key, 'down', G.input.down(act)); sty(fill, 'stroke-dashoffset', (100 - 100 * clamp(k)).toFixed(0));
  }
  function court(q, rdt) {
    cls(dance, 'on', !!q); if (!q) { pops = []; cued = ''; return; } const g = GENE[q.gene]; text(her.lastChild.firstChild, q.name || ''); text(her.lastChild.lastChild, g ? `${g.name}. ${g.desc}` : ''); warm = damp(warm, clamp(q.interest || 0), 7, rdt); sty(heart, '--warm', warm.toFixed(3)); if (q.phase === 'intro' && !q.beats?.length) warm = q.interest || 0; const beat = q.bpm ? 1 + 0.12 * Math.max(0, Math.cos((q.time * q.bpm * Math.PI) / 30)) ** 6 : 1; sty(heart, 'transform', `scale(${beat.toFixed(2)})`);
    const word = q.phase === 'intro' ? 'She is waiting' : q.phase === 'won' ? 'She likes that' : q.phase === 'lost' ? 'She has left the conversation' : lesson; if (word !== cued) { cued = word; text(cue, word); }
    d.setTransform(dpr, 0, 0, dpr, 0, 0); d.clearRect(0, 0, W2, H2); const mid = W2 / 2, y = H2 * 0.5, gap = em * 2.6, lane = mid - gap - em * 1.2, lead = 2.1, t = q.time || 0;
    for (const s of [-1, 1]) for (const [w, col, al] of [[0.34, '10,16,13', 0.7], [0.12, '240,231,212', 0.75]]) { const gr = d.createLinearGradient(mid + s * gap, 0, mid + s * (gap + lane), 0); gr.addColorStop(0, `rgba(${col},${al})`); gr.addColorStop(1, `rgba(${col},0)`); d.fillStyle = gr; d.fillRect(s < 0 ? mid - gap - lane : mid + gap, y - (em * w) / 2, lane, em * w); }
    for (const s of [-1, 1]) { const hit = pops.find((p) => p.side === s && G.real - p.at < 0.3), k = hit ? 1 - (G.real - hit.at) / 0.3 : 0; d.globalAlpha = 1; d.lineWidth = em * (0.16 + 0.16 * k); d.strokeStyle = k ? (hit.ok ? COLOR.rose : COLOR.bone2) : COLOR.bone; d.beginPath(); d.arc(mid + s * gap, y, em * (1.55 + 0.45 * k * (hit?.ok ? 1 : -0.4)), 0, 7); d.stroke(); d.fillStyle = 'rgba(10,16,13,.6)'; d.fill(); d.stroke(); d.fillStyle = COLOR.bone; d.globalAlpha = 0.5 + 0.5 * k; if (G.input.device === 'mouse') { d.font = `800 ${em * 1.7}px "National Park", "Segoe UI", system-ui, sans-serif`; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText(s < 0 ? 'A' : 'D', mid + s * gap, y + em * 0.1); } else drawIcon(d, 'chevron', mid + s * gap, y, em * 1.3 * s); }
    for (const b of q.beats || []) {
      const dt = b.t - t; if (dt > lead || dt < -0.5) continue; if (b.state && !judged.has(b)) { judged.add(b); pops.push({ side: b.side, ok: b.state === 'hit', at: G.real }); if (pops.length > 6) pops.shift(); } if (b.state === 'hit') continue;
      const x = mid + b.side * (gap + Math.max(-0.12, dt / lead) * lane), near = smooth(0.5, 0, Math.abs(dt)), miss = b.state === 'miss' || dt < -0.12; d.globalAlpha = miss ? clamp(1 + dt * 2.4) * 0.5 : smooth(lead, lead * 0.72, dt); d.fillStyle = miss ? COLOR.slate : COLOR.rose; const yy = miss ? y + (-dt - 0.1) * em * 5 : y; for (const [k, col] of [[1.18, 'rgba(10,16,13,.55)'], [1, d.fillStyle]]) { d.fillStyle = col; drawIcon(d, 'hoof', x, yy, em * (2.1 + 0.5 * near) * k); }
    } d.globalAlpha = 1;
  }
  return {
    node, teach(s) { lesson = s; },
    /** w = room between the thumbs */
    size(e, w) { em = e; dpr = Math.min(2, window.devicePixelRatio || 1); W2 = Math.min(w * 0.96, em * 40); H2 = em * 4.8; fit(cv2, W2, H2); },
    update(rdt, on) { fight(on ? G.hud.fight : null); court(on ? G.hud.court : null, rdt); },
  };
}
