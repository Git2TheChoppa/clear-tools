// Two conversations moose have: with their antlers (tale of the tape, shoving match) and with their hooves (the dance).
import { clamp, damp, lerp, smooth } from '../core/math.js';
import { GENE } from '../game/progression.js';
import { el, text, sty, cls, play } from './dom.js';
import { icon, drawIcon, antlerPath } from './icons.js';
import { COLOR, kilos, keycap } from './words.js';

const NS = 'http://www.w3.org/2000/svg';
/** What to do about him right now: [word, small print, control]. open and coming belong to the free fight before antlers lock. While there is nothing to do, the lesson has the place. */
const SAY = { shove: ['Shove', '', 'attack'], brace: ['Brace', 'Let the stick go'], held: ['Braced', 'Hold it'], open: ['He is open', '', 'attack'], coming: ['Here he comes', 'Step aside, or meet him head on'] };
/** Front view of a rack, sized by its real spread. rack in cm. */
function rackPlate(o) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-120 -96 240 112'); s.setAttribute('class', 'plate'); const k = clamp(o.rack / 170, 0.24, 1.15), g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `scale(${k.toFixed(2)})`); const d = antlerPath({ size: o.rack / 120, points: o.points || 6 + (o.rack / 200) * 16, seed: o.seed || 5 }, 100);
  for (const m of [1, -1]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('transform', `translate(${m * 9} 0) scale(${m} 1)`); g.append(p); } const skull = document.createElementNS(NS, 'path'); skull.setAttribute('d', 'M-15-4C-9-11 9-11 15-4 14 4 11 9 0 12-11 9-14 4-15-4Z'); g.append(skull); s.append(g); return s;
}
function side(cl) { const pic = el('div.pic'), name = el('b'), title = el('i'); return { n: el('div.' + cl, pic, name, title), pic, name, title, key: '' }; }

export function createDuel(G) {
  const you = side('you'), him = side('him'), vs = el('div.vs', el('b', 'v.')), rows = el('dl'), ways = el('p.ways'), poster = el('div.poster', el('div.sheet', you.n, el('div.tale', vs, rows), him.n, ways)); const cv = el('canvas', { 'aria-hidden': 'true' }), c = cv.getContext('2d'), call = el('div.call'), verdict = el('div.verdict'), match = el('div.match', verdict, call, cv);
  const heart = el('div.warm', el('span.shell', icon('heart')), el('span.hot', icon('heart'))), her = el('div.her', heart, el('div', el('b'), el('span'))), cv2 = el('canvas', { 'aria-hidden': 'true' }), d = cv2.getContext('2d'), cue = el('div.cue'), dance = el('div.dance', her, cv2, cue); const node = el('div.duel', poster, match, dance);
  let em = 16, dpr = 1, W = 0, H = 0, W2 = 0, H2 = 0, push = 0, bal = 0, warm = 0, called = '', was = '', pops = [], cued = '', asked = '', lesson = ''; const judged = new WeakSet();
  const fit = (cv, w, h) => { cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); };

  function tape(f) {
    const key = f.name + f.you.mass + f.them.mass; if (you.key === key) return; you.key = key; you.pic.replaceChildren(rackPlate({ rack: f.you.rack, points: G.player.antlers.points, seed: G.player.antlers.seed })); him.pic.replaceChildren(rackPlate({ rack: f.them.rack, points: f.them.points, seed: (f.name || '').length * 7 + 3 }));
    text(you.name, G.run?.name || 'You'); text(you.title, `Level ${G.progression.level}`); text(him.name, f.name); text(him.title, f.title || `Level ${f.level}`);
    const list = f.tape?.length ? f.tape : [['Weight', kilos(f.you.mass), kilos(f.them.mass)], ['Rack', Math.round(f.you.rack) + ' cm', Math.round(f.them.rack) + ' cm']];
    rows.replaceChildren(...list.flatMap(([what, mine, his]) => { const a = parseFloat(mine), b = parseFloat(his), more = Number.isFinite(a) && Number.isFinite(b); return [el('dd' + (more && a > b ? '.up' : ''), el('span', String(mine))), el('dt', what), el('dd' + (more && b > a ? '.up' : ''), el('span', String(his)))]; }));
  }
  /** The poster is also the question: how to say yes, how to say no. */
  function answers(dev) { if (dev === asked) return; asked = dev; ways.replaceChildren(...(dev === 'touch' ? [] : [keycap('attack', dev)]), 'Charge or ', ...(dev === 'touch' ? [] : [keycap('bellow', dev)]), 'bellow to accept, or walk away'); }
  /** Ground gained on the rope and, once antlers are locked, a spirit level for your feet. */
  function drawMatch(f, t) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); const mid = W / 2, y = em * 1.7, half = W / 2 - em * 1.6, x = mid + push * half, th = em * 0.62; c.lineCap = 'round';
    const bar = (a, b, w, col, al = 1) => { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); };
    bar(mid - half, mid + half, th + em * 0.3, '#0a100d', 0.6); bar(mid - half, mid + half, th, COLOR.bone2, 0.35); if (Math.abs(x - mid) > 1) bar(mid, x, th, push > 0 ? COLOR.bone : COLOR.blaze); c.globalAlpha = 0.9; c.fillStyle = '#0a100d'; c.fillRect(mid - 1, y - em * 0.75, 2, em * 1.5);
    const kick = f.surge > 0.2 ? Math.sin(t * 40) * em * 0.12 * f.surge : 0; c.globalAlpha = 1; for (const [ox, oy, col] of [[0, em * 0.08, 'rgba(8,14,11,.8)'], [0, 0, push < -0.35 ? COLOR.blaze : COLOR.bone]]) { c.fillStyle = col; drawIcon(c, 'rack', x + kick + ox, y - em * 0.15 + oy, em * 3.1); }
    c.font = `600 ${em * 0.95}px "National Park", "Segoe UI", system-ui, sans-serif`; c.textBaseline = 'top'; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,14,11,.6)'; c.fillStyle = COLOR.bone; for (const [al, tx, s] of [['left', mid - half, 'You'], ['right', mid + half, f.name || 'Him']]) { c.textAlign = al; c.strokeText(s, tx, y + em * 0.75); c.fillText(s, tx, y + em * 0.75); }
    if (f.phase === 'charge') return;
    // the bubble: keep it in the middle
    const by = H - em * 1.35, bw = Math.min(half * 0.62, em * 8.5), danger = smooth(0.45, 0.9, Math.abs(bal)); c.lineCap = 'round'; const curve = (k) => by + k * k * em * 0.8; const tube = (a, b, w, col, al) => { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = 0; i <= 24; i++) { const k = lerp(a, b, i / 24); c[i ? 'lineTo' : 'moveTo'](mid + k * bw, curve(k)); } c.stroke(); };
    tube(-1, 1, em * 1.25, '#0a100d', 0.6); tube(-1, 1, em * 0.95, COLOR.slate, 0.3); for (const s of [-1, 1]) tube(s * 0.72, s, em * 0.95, COLOR.blaze, 0.35 + 0.65 * (Math.sign(bal) === s ? danger : 0)); c.globalAlpha = 0.9; c.fillStyle = COLOR.bone; for (const s of [-0.17, 0.17]) c.fillRect(mid + s * bw - 1, curve(s) - em * 0.55, 2, em * 1.1);
    c.globalAlpha = 1; c.beginPath(); c.ellipse(mid + bal * bw, curve(bal), em * 0.66, em * 0.4, bal * 0.3, 0, 7); c.lineWidth = em * 0.16; c.strokeStyle = 'rgba(8,14,11,.75)'; c.stroke(); c.fillStyle = '#fffaf0'; c.fill(); c.beginPath(); c.ellipse(mid + bal * bw - em * 0.18, curve(bal) - em * 0.12, em * 0.2, em * 0.08, -0.3, 0, 7); c.fillStyle = 'rgba(255,255,255,.8)'; c.fill();
  }
  function fight(f, rdt) {
    cls(poster, 'on', !!f && f.phase === 'stare'); if (f?.phase === 'stare') { tape(f); answers(G.input.device); } const free = f?.phase === 'charge', lock = !!f && (free || f.phase === 'lock' || f.phase === 'won' || f.phase === 'lost'); cls(match, 'on', lock); cls(match, 'loose', free); cls(match, 'over', lock && !free && f.phase !== 'lock'); if (!f) { was = ''; you.key = ''; return; }
    if (f.phase !== was) { if (f.phase === 'lock') { push = f.push || 0; bal = 0; called = ''; } if (f.phase === 'won' || f.phase === 'lost') { text(verdict, f.phase === 'won' ? 'He gives up' : 'You give up'); play(verdict, [{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'scale(1)' }], 260); } else text(verdict, ''); was = f.phase; } if (!lock) return;
    push = damp(push, clamp(f.push || 0, -1, 1), 12, rdt); bal = damp(bal, clamp(f.balance || 0, -1, 1), 16, rdt); drawMatch(f, G.real);
    const dev = G.input.device, want = free ? (f.opening > 0 ? 'open' : f.surge > 0.15 ? 'coming' : '') : f.phase !== 'lock' ? '' : f.opening > 0 ? 'shove' : f.surge > 0.12 ? (f.braced ? 'held' : 'brace') : '', now = want || (f.phase === 'lock' ? lesson : '');
    if (now !== called || call._dev !== dev) {
      const [head, sub, key] = SAY[want] || ['', now]; called = now; call._dev = dev; call.className = 'call ' + (want || (now && 'lesson')); call.replaceChildren(...[key && keycap(key, dev), (head || sub) && el('div', head ? el('b', head) : null, sub ? el('span', want === 'brace' && dev === 'mouse' ? 'Let go of W' : sub) : null)].filter(Boolean)); if (want) play(call, [{ transform: 'scale(1.35)', opacity: 0.2 }, { transform: 'scale(1)', opacity: 1 }], 150);
    } if (want) sty(call, '--k', (want === 'shove' || want === 'open' ? f.opening : f.surge).toFixed(2));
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
    size(e, w) { em = e; dpr = Math.min(2, window.devicePixelRatio || 1); W = Math.min(w * 0.92, em * 32); H = em * 6.4; W2 = Math.min(w * 0.96, em * 40); H2 = em * 4.8; fit(cv, W, H); fit(cv2, W2, H2); },
    update(rdt, on) { fight(on ? G.hud.fight : null, rdt); court(on ? G.hud.court : null, rdt); },
  };
}
