// Things that slide in, get looked at, and get put away: loot tags, trail-cam prints, the caption that introduces each hunter, respect earned.
import { el, text, cls, play } from './dom.js';
import { icon, lootIcon } from './icons.js';
import { ITEM } from '../game/progression.js';

export function createKeepsakes(G) {
  const tags = el('div.tags'), prints = el('div.prints'), third = el('div.third', el('b'), el('span')), ticks = el('div.ticks'); const E = G.events;
  const bye = (n, frames, ms) => { const a = play(n, frames, { duration: ms, easing: 'cubic-bezier(.6,0,.9,.4)' }); if (a) a.onfinish = () => n.remove(); else n.remove(); };

  // ---- loot: a manila tag on a string ----
  const waiting = []; let tagT = 0, tag = null;
  E.on('loot', ({ item, lost }) => { const it = typeof item === 'string' ? ITEM[item] : item; if (it) waiting.push({ it, lost: typeof lost === 'string' ? ITEM[lost] : lost }); if (waiting.length > 3) waiting.shift(); });
  function showTag({ it, lost }) {
    tag = el(`div.tag.${it.rarity}`, el('div.card', el('span.pic', icon(lootIcon(it.id))), el('div', el('em', 'Stuck to your antlers'), el('b', it.name), el('p', it.desc), el('p.fx', it.effect), lost ? el('p.lost', `${lost.name} fell off`) : null))); tags.append(tag); tagT = 5; const s = G.input.device === 'touch' && G.width > G.height ? -1 : 1; tags.dataset.s = s;
    play(tag, [{ transform: `translateX(${120 * s}%) rotate(${14 * s}deg)`, opacity: 1 }, { transform: `translateX(${-3 * s}%) rotate(${-5 * s}deg)`, offset: 0.55, opacity: 1 }, { transform: 'rotate(2.5deg)', offset: 0.78, opacity: 1 }, { transform: 'rotate(-1.5deg)', opacity: 1 }], { duration: 780, easing: 'ease-out' });
  }
  // ---- photo: slides out of the camera, then under the pile ----
  let shot = null, shotT = 0, film = null, filmT = 0; E.on('photo', (p) => { if (G.director.hold) return; film = p; filmT = 6; });
  /** The print comes out once he has landed, so it does not compete with the flight. */
  function develop(p) { if (shot) shot.n.remove(); const cv = document.createElement('canvas'); cv.width = 360; cv.height = 240; cv.getContext('2d').drawImage(p.canvas, 0, 0, 360, 240); const n = el('figure.print', cv, el('figcaption', p.name)); prints.append(n); shot = { n, p }; shotT = 3.6; play(n, [{ transform: 'translateY(130%) rotate(9deg)', opacity: 1 }, { transform: 'rotate(-3.5deg)', opacity: 1 }], 520); }
  // ---- "Two-Beer Terry. It has never been two" ----
  const met = new Set(); let thirdT = 0, gap = 0, look = 0; E.on('day:start', () => { met.clear(); thirdT = 0; cls(third, 'on', false); waiting.length = 0; tag?.remove(); tag = null; shot?.n.remove(); shot = film = null; });
  function meet() { for (const a of G.actors) { if (a.kind !== 'hunter' || !a.alive || a.launchedAt || a.hidden || met.has(a) || !a.def) continue; const dx = a.pos.x - G.player.pos.x, dz = a.pos.z - G.player.pos.z, d = Math.hypot(dx, dz); if (d > 42 || Math.abs(G.hud.angleTo(a.pos.x, a.pos.z)) > 0.32) continue; if (d > 9 && G.sight(G.player.eye, { x: a.pos.x, y: a.pos.y + 1.4, z: a.pos.z }) < 0.35) continue; met.add(a); if (a.def.generic && gap > 0) return; text(third.firstChild, a.name); text(third.lastChild, a.def.title); thirdT = 3.6; gap = 7; cls(third, 'on', true); return; } }
  // ---- +12 Perfect toss ----
  const free = []; let busy = []; E.on('xp', ({ n, label }) => { if (G.director.hold || !(n >= 1)) return; const same = busy.find((t) => t.label === label && G.real - t.at < 0.8); if (same) { same.sum += n; same.at = G.real; text(same.num, '+' + Math.round(same.sum)); return; } let t = free.pop(); if (!t) { t = { num: el('b'), lab: el('span') }; t.n = el('div', t.num, t.lab); } t.sum = n; t.label = label; t.at = G.real; text(t.num, '+' + Math.round(n)); text(t.lab, label || ''); ticks.append(t.n); busy.push(t); if (busy.length > 5) { const o = busy.shift(); o.n.remove(); free.push(o); } play(t.n, [{ opacity: 0, transform: 'translateX(-.8em)' }, { opacity: 1, transform: 'none' }], 200); });
  return {
    nodes: [tags, prints, third, ticks],
    get tagged() { return !!tag; }, get naming() { return thirdT > 0; },
    /** Reasons to wait. away: the telephone or, on a phone, the number has the spot where tags and prints go. mute: no introductions now. later: no new tag yet. reading: a smell is being read near the crosshair. */
    update(rdt, on, { away, mute, later, reading }) {
      gap -= rdt; if (tag && on && !away && (tagT -= rdt) <= 0) { const n = tag; tag = null; bye(n, [{ transform: 'rotate(-1.5deg)', opacity: 1 }, { transform: `translateX(${120 * tags.dataset.s}%) rotate(8deg)`, opacity: 1 }], 420); } if (!tag && waiting.length && on && !away && !later) showTag(waiting.shift());
      if (film && ((filmT -= rdt) <= 0 || film.rec?.done || film.dist) && on && !away) { develop(film); film = null; }
      if (shot && (shotT -= rdt) <= 0) { const n = shot.n; shot = null; bye(n, [{ transform: 'rotate(-3.5deg)', opacity: 1 }, { transform: 'translate(20%,140%) rotate(6deg)', opacity: 1 }], 420); } if (shot?.p.dist) text(shot.n.lastChild, `${shot.p.name}, ${shot.p.dist.toFixed(1)} m`);
      if (thirdT > 0 && (thirdT -= rdt) <= 0) cls(third, 'on', false); if (on && !mute && !G.director.hold && thirdT <= 0 && gap <= 3 && (look -= rdt) <= 0) { look = 0.3; meet(); }
      while (busy.length && G.real - busy[0].at > 1.9) { const o = busy.shift(); const a = play(o.n, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-.8em)' }], 260); const end = () => { if (busy.includes(o)) return; o.n.remove(); a?.cancel(); free.push(o); }; if (a) a.onfinish = end; else end(); }
      for (const n of [tags, prints]) cls(n, 'off', !on || away); cls(ticks, 'off', !on || reading); cls(third, 'off', !on);
    },
  };
}
