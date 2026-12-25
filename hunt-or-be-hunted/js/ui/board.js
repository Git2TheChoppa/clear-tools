// The notice-board half of the HUD: who is coming today, what you meant to do, what just happened in the valley.
import { clamp } from '../core/math.js';
import { el, text, sty, cls, play, reduced } from './dom.js';
import { icon, iconNames, personIcon } from './icons.js';
import { metres } from './words.js';

const SVG = (d, cl) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('class', cl); p.setAttribute('d', d); s.append(p); return s; };
/** A chalk cross, drawn in two strokes. */
const cross = () => SVG('M7 8.500C15 15 25 25 33.500 32M32.500 7C25 15.500 15 24.500 6.500 33.500', 'chalk');

// ---------- the list ----------
export function createList(G) {
  const row = el('div.pins'), node = el('div.list', el('h2', 'On the list today'), row); let src = null, pins = [], openT = 0, open = false;
  const pin = (e) => { const name = el('b', e.name), sub = el('span', e.title), n = el('div.pin' + (e.boss ? '.boss' : ''), el('span.badge', icon(personIcon(e.id)), cross()), el('span.who', name, sub)); return { e, n, st: '' }; };
  function build(list) { src = list; row.textContent = ''; pins = list.map(pin); for (const p of pins) row.append(p.n); cls(node, 'many', pins.length > 8); } G.events.on('day:start', () => { openT = 0; });
  return {
    node, get open() { return open; }, /** Too many for one row on a phone, or for titles under the names. */ get many() { return pins.length > 8; },
    /** Unfold the names for a few seconds, as soon as nothing bigger is up. */
    show(list, secs = 6) { if (list !== src) build(list); openT = secs; },
    update(rdt, on, wait) {
      const list = G.director.day?.list; if (list && (list !== src || list.length !== pins.length)) build(list); const was = open; open = openT > 0 && on && !wait; if (open) openT -= rdt; else if (was && openT < 2.5) openT = 0; cls(node, 'open', open); if (open && !was && !reduced()) pins.forEach((p, i) => play(p.n, [{ opacity: 0, transform: 'translateX(1.6em)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: i * 70 })); cls(node, 'on', on && !!list);
      for (const p of pins) { const near = p.e.status === 'here' && p.e.actor?.detect > 0.5 ? 'seen' : p.e.status; if (near === p.st || (wait && near === 'launched')) continue; const fresh = p.st && near === 'launched'; p.st = near; p.n.dataset.st = near; if (fresh) { play(p.n.firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.5) rotate(-8deg)', offset: 0.35 }, { transform: 'none' }], 620); } }
    },
  };
}

// ---------- objectives ----------
export function createGoals(G) {
  const node = el('div.goals'); let src = null, rows = [];
  const say = (o) => (o.done ? '' : o.best ? (o.n > 0 ? metres(Math.min(o.n, o.need)) : '') : o.need > 1 ? `${Math.floor(o.n + 1e-6)} of ${o.need}` : '');
  function build(list) { src = list; node.textContent = ''; rows = list.map((o) => { const n = el('b'), r = el('div.goal' + (o.main ? '.main' : ''), el('span.tick', icon('check')), el('span', o.text), n); node.append(r); return { o, r, n, last: -1, t: 0, done: false }; }); }
  const poke = (r, secs) => { r.t = Math.max(r.t, secs); };
  return {
    node, /** Show everything for a while. */
    show(secs = 6) { const l = G.director.day?.objectives; if (l && l !== src) build(l); for (const r of rows) poke(r, secs); },
    update(rdt, on) {
      const l = G.director.day?.objectives; if (l && l !== src) { build(l); if (!G.director.hold) for (const r of rows) poke(r, 8); } 
      for (const r of rows) {
        const v = r.o.best ? Math.floor(r.o.n) : Math.floor(r.o.n + 1e-6); if (v !== r.last) { if (r.last >= 0) poke(r, 4.5); r.last = v; text(r.n, say(r.o)); } if (r.o.done && !r.done) { r.done = true; text(r.n, ''); poke(r, 5); cls(r.r, 'done', true); play(r.r.firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.7)', offset: 0.4 }, { transform: 'scale(1)' }], 460); }
        if (on && r.t > 0) r.t -= rdt; cls(r.r, 'on', on && r.t > 0);
      }
    },
  };
}

// ---------- news under the compass ----------
const DANGER = ['Low', 'Moderate', 'High', 'Very high', 'Extreme', 'Stay in your truck'];
/** Glyph for each kind of notice game code sends. */
const TOAST = { unlock: 'rack', bounty: 'tag', phone: 'camera', lost: 'calf' };
export function createNews(G) {
  const slot = el('div'), fear = el('b'), rope = el('i'), cut = el('div.item.cut.hot', icon('calf'), el('div', fear, el('span', 'Get there, or bellow'), el('div.rope', rope))), node = el('div.news', { role: 'status' }, slot, cut), sign = el('div.danger'), E = G.events; const queue = []; let cur = null, item = null, left = 0, level = 0, signT = 0, calf = null;
  // A fire-danger dial, except it is about you. It takes turns with the notices, since they hang in the same spot.
  { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 120 66'); const col = ['#6d8f76', '#56707f', '#c79d4a', '#d9772a', '#c23b1c']; for (let i = 0; i < 5; i++) { const a = Math.PI * (1 + i / 5), b = Math.PI * (1 + (i + 1) / 5), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), f = (t, r) => `${(60 + Math.cos(t) * r).toFixed(1)} ${(61 + Math.sin(t) * r).toFixed(1)}`; p.setAttribute('d', `M${f(a, 57)}A57 57 0 0 1 ${f(b, 57)}L${f(b, 21)}A21 21 0 0 0 ${f(a, 21)}Z`); p.setAttribute('fill', col[i]); p.setAttribute('class', 'wedge'); s.append(p); } const needle = document.createElementNS('http://www.w3.org/2000/svg', 'path'); needle.setAttribute('d', 'M57 61 60 9 63 61a3 3 0 0 1-6 0Z'); needle.setAttribute('class', 'needle'); s.append(needle); sign.append(s, el('div', el('span', 'Moose danger today'), el('b')) ); sign._needle = needle; sign._word = sign.querySelector('b'); }
  /** {icon, title, sub, tone: 'good'|'hot'|'love', badge: show the icon as an enamel pin, big: never dropped, hold, key: replaces an unseen one with the same key, ttl: seconds it is worth waiting for} */
  function add(o) { o.at = G.real + (o.delay || 0); if (o.key) { const i = queue.findIndex((q) => q.key === o.key); if (i >= 0) queue.splice(i, 1); } queue.push(o); while (queue.length > 4) queue.splice(queue.findIndex((q) => !q.big) < 0 ? 0 : queue.findIndex((q) => !q.big), 1); }
  function next(i = 0) { const o = (item = queue.splice(i, 1)[0]); cur = el('div.item' + (o.tone ? '.' + o.tone : '') + (o.badge ? '.got' : ''), o.badge ? el('i.pinface', icon(o.icon)) : o.icon ? icon(o.icon) : null, el('div', el('b', o.title), o.sub ? el('span', o.sub) : null)); left = o.hold || (o.sub ? 3.6 : 2.6); slot.replaceChildren(cur); play(cur, [{ opacity: 0, transform: 'translateY(-.7em)' }, { opacity: 1, transform: 'none' }], 320); }

  const territory = (t) => G.layout?.TERRITORIES?.[t]; const lord = (t) => G.actors.find((a) => a.kind === 'bull' && a.rival?.t === t && a.alive);
  E.on('zone', ({ t, territory: T, owned }) => { if (G.director.hold || !T) return; const r = lord(t); add({ key: 'zone', title: T.name, sub: owned ? 'Yours' : r ? `${r.name} lives here` : 'Nobody lives here', hold: 2.8, ttl: 3 }); });
  E.on('territory:claim', ({ t, territory: T, from }) => add({ big: true, icon: 'shield', tone: 'good', title: `${T.name} is yours`, sub: territory(t)?.perk || (from ? `${from} is looking for a new place` : ''), hold: 4.6, delay: G.hud.fight ? 4.5 : 0 }));
  E.on('list:clear', () => add({ big: true, icon: 'check', tone: 'good', title: 'Everyone has gone home', sub: 'Find a quiet spot and bed down, or stay out late', hold: 4.6 })); E.on('day:perfect', () => add({ big: true, icon: 'crown', tone: 'good', title: 'A perfect day', sub: 'One extra instinct, and a better class of card', hold: 4.6 }));
  E.on('boss', ({ entry }) => add({ big: true, icon: personIcon(entry.id), tone: 'hot', title: `${entry.name} is here`, sub: entry.title, hold: 4.6 })); E.on('backup', ({ n }) => add({ icon: 'p_any', tone: 'hot', title: n > 1 ? 'They called friends' : 'They called a friend' })); E.on('avenged', () => add({ big: true, icon: 'trophy', tone: 'good', title: 'Father is avenged', sub: 'He would have been proud. Or eating', hold: 4.6 }));
  E.on('family:join', ({ cow }) => add({ icon: 'heart', tone: 'love', title: `${cow.cow?.name || cow.name} is with you now`, hold: 3.4 })); E.on('family:stepson', ({ calf }) => add({ key: 'born' + calf.id, icon: 'calf', tone: 'love', title: `${calf.name} came with her`, sub: 'Not yours. Not yet', hold: 3.8, delay: 1 }));
  E.on('calf:land', ({ calf, actor }) => actor?.air?.first && add({ key: 'dad', icon: 'calf', tone: 'love', title: `${calf.name} called you Dad`, sub: 'He took it back', hold: 3.8, delay: 2.4 })); E.on('rally:over', ({ n, rec }) => n > 5 && add({ key: 'rally', icon: 'shuffle', title: `${rec?.name || 'He'} was given back ${n} times`, sub: 'Nobody kept him', hold: 3.4, delay: 1.5 })); E.on('family:born', ({ calf }) => add({ key: 'born' + calf.id, icon: 'calf', tone: 'love', title: `${calf.name} is born`, sub: calf.mother ? `Mother: ${calf.mother}` : '', hold: 3.8 })); E.on('family:danger', ({ cornered }) => cornered || add({ key: 'fam', icon: 'claws', tone: 'hot', title: 'Something is after your family' })); E.on('calf:grown', ({ calf }) => add({ icon: 'rack', title: `${calf.name} has grown up and left`, sub: 'He took nothing. He said nothing', hold: 4 }));
  E.on('wolves', () => add({ icon: 'wolf', tone: 'hot', title: 'Wolves' })); E.on('bear', () => add({ icon: 'bear', tone: 'hot', title: 'A bear, and it has seen you' })); E.on('day:dusk', () => add({ icon: 'moon', title: 'It is getting dark' })); E.on('antler:shed', ({ last }) => add({ icon: 'antler', title: last ? 'There goes the other one' : 'An antler fell off', sub: last ? 'They grow back in spring' : 'You will pull to one side for a while', hold: 4 }));
  E.on('challenge:beaten', ({ challenge }) => add({ big: true, icon: 'trophy', tone: 'good', title: `You beat ${challenge.name}`, sub: 'Send it back with your number on it', hold: 4.4 })); E.on('trophy', ({ t }) => add({ big: true, badge: true, icon: iconNames.includes(t.icon) ? t.icon : 'trophy', tone: 'good', title: t.name, sub: t.desc, hold: 4 }));
  E.on('toast', ({ text: t, hold, kind }) => { if (t && kind !== 'danger') add({ key: 'toast' + t, icon: TOAST[kind] || null, tone: kind === 'unlock' || kind === 'bounty' ? 'good' : '', title: t, hold }); });
  E.on('day:start', () => { queue.length = 0; cur?.remove(); cur = null; level = 0; signT = 0; }); E.on('day:end', () => { queue.length = 0; });
  return {
    node, sign, add, get busy() { return !!cur || !!calf || signT > 0; },
    /** A calf with something standing between it and you: it has a dozen seconds, and this row says how many are left. -> the calf or null */
    cornered(on) {
      calf = null; if (on) for (const a of G.actors) if (a.corner > 0 && a.family && !a.removed && !(calf?.peril >= a.peril)) calf = a;
      cls(node, 'fear', !!calf); if (calf) { text(fear, `${calf.name} is cut off`); sty(rope, 'transform', `scaleX(${(1 - clamp(calf.peril || 0)).toFixed(2)})`); } return calf;
    },
    /** wait: something bigger is up. A small notice is over then, a big one starts again later. family: they are busy, and only news about them gets through. */
    update(rdt, on, wait, family) {
      const go = on && !wait; cls(node, 'on', go || !!calf); if (calf) return void cls(sign, 'on', false);
      for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].big && G.real - queue[i].at > (queue[i].ttl || 8)) queue.splice(i, 1);
      if (cur) { if (go) left -= rdt; else { if (item.big && left > 1.2) queue.unshift(item); left = 0; } if (left <= 0) { const n = cur; cur = null; const a = play(n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-.5em)' }], 260); if (a) a.onfinish = () => n.remove(); else n.remove(); } } else if (queue.length && go && signT <= 0) { const i = queue.findIndex((q) => q.at <= G.real && (!family || q.tone === 'love')); if (i >= 0) next(i); }
      const h = Math.min(5, Math.floor(G.hud.alert + 0.02)); if (h !== level) { if (h > level && !G.director.hold) { signT = 4.2; text(sign._word, DANGER[h]); } level = h; } const vis = go && signT > 0 && !cur; if (vis) signT -= rdt; cls(sign, 'on', vis); if (vis) sty(sign._needle, 'transform', `rotate(${(-90 + 180 * clamp((G.hud.alert + 0.3) / 5)).toFixed(0)}deg)`);
    },
  };
}
