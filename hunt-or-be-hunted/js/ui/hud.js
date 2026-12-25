// The heads-up display. Quiet until something happens. Reads G.hud, G.player and events; never writes to the game.
import { clamp, damp } from '../core/math.js';
import { HINTS } from '../content/tips.js';
import { el, text, sty, cls, play, reduced } from './dom.js';
import { icon } from './icons.js';
import { logo } from './logo.js';
import { SEASON, HINT_KEY, keycap } from './words.js';
import { createCompass } from './compass.js';
import { createReticle } from './reticle.js';
import { createLaunch } from './launch.js';
import { createScents } from './scents.js';
import { createList, createGoals, createNews } from './board.js';
import { createKeepsakes } from './keepsakes.js';
import { createDuel } from './duel.js';
import { createFeed } from './feed.js';

const NS = 'http://www.w3.org/2000/svg', GRAB = { mouse: 'Click to look around' };
function ringSvg(r, cl) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('class', cl); const c = [0, 1].map((i) => { const e = document.createElementNS(NS, 'circle'); for (const [k, v] of [['cx', 24], ['cy', 24], ['r', r], ['pathLength', 100], ['class', i ? 'fill' : 'rail']]) e.setAttribute(k, v); s.append(e); return e; }); return [s, c[1]]; }

export function createHud(G, touch) {
  const P = G.player, E = G.events, R = G.progression;
  const compass = createCompass(G), reticle = createReticle(G), launch = createLaunch(G), scents = createScents(G), list = createList(G), goals = createGoals(G), news = createNews(G), keep = createKeepsakes(G), duel = createDuel(G), feed = createFeed(G);

  // ---- body: health, wind, breath, level ----
  const bar = (k) => { const fill = el('i.fill'), ghost = el('i.ghost'); return { n: el('div.bar.' + k, ghost, fill), fill, ghost, v: 1, g: 1 }; }; const hp = bar('hp'), wind = bar('wind'), air = bar('air'); const [ring, xp] = ringSvg(21, 'ring'), lvl = el('b'), level = el('div.level', ring, lvl), kids = el('div.kids'); const vitals = el('div.vitals', level, el('div.bars', kids, hp.n, wind.n, air.n)); let calm = 0, kidN = -1, lvlN = 0;
  E.on('player:hurt', () => { play(vitals, [{ transform: 'translateX(-.5em)' }, { transform: 'translateX(.4em)' }, { transform: 'translateX(-.2em)' }, { transform: 'none' }], 300); }); E.on('level:up', () => play(level, [{ transform: 'scale(1)' }, { transform: 'scale(1.5)', offset: 0.35 }, { transform: 'scale(1)' }], 520));
  const fill = (b, v) => { b.v = v; sty(b.fill, 'transform', `scaleX(${v.toFixed(3)})`); };
  function body(rdt) {
    const h = clamp(P.hp / (P.maxHp || 1)), s = clamp(P.stamina / (P.maxStamina || 100)); if (Math.abs(h - hp.v) > 0.002) fill(hp, h); if (Math.abs(s - wind.v) > 0.004) fill(wind, s); hp.g = h > hp.g ? h : Math.max(h, hp.g - rdt * (hp.g - h > 0.02 ? 0.42 : 0.2)); sty(hp.ghost, 'transform', `scaleX(${hp.g.toFixed(2)})`); cls(hp.n, 'low', h < 0.34); cls(wind.n, 'spent', !!P.exhausted || s < 0.14);
    const b = P.diving || P.underwater || (P.breath ?? 1) < 0.98; if (b) fill(air, clamp(P.breath ?? 1)); cls(air.n, 'on', b); const busy = h < 0.995 || s < 0.97 || b || G.hud.threats.length > 0; calm = busy ? 0 : calm + rdt; cls(vitals, 'calm', calm > 3.5);
    if (R.level !== lvlN) { lvlN = R.level; text(lvl, String(lvlN)); } sty(xp, 'stroke-dashoffset', (100 - 100 * clamp(R.xp / (R.need || 1))).toFixed(0)); const n = G.run?.calves?.length || 0; if (n !== kidN) { kidN = n; kids.replaceChildren(...Array.from({ length: n > 3 ? 1 : n }, () => icon('calf')), n > 3 ? el('b', String(n)) : ''); }
  }

  // ---- prompt and hints: one stack in the lower middle ----
  const [pring, pfill] = ringSvg(21, 'ring'), pkey = el('span.pkey'), plab = el('span.plab'), prompt = el('div.prompt', el('span.hold', pring, pkey), plab); let pdev = '';
  const hkey = el('span.hkey'), htext = el('span'), hint = el('div.hint', hkey, htext), arrow = el('div.lead', icon('chevron')), ask = el('div.ask', hint, prompt); let hk = null, hopts = null, hdev = '', loose = 0, grab = false;
  // (the poster of a stare-down carries its own instructions, so 'rival' only lights up the button)
  const drawHint = () => { hdev = G.input.device; const h = grab ? GRAB : HINTS[hk], key = grab ? 'attack' : HINT_KEY[hk]; touch.teach((h && key) || ''); if (!h || (hk === 'rival' && !grab)) { cls(hint, 'on', false); return; } const cap = key ? keycap(key, hdev) : icon(hk === 'tree' ? 'tree' : 'moon'), said = cap.textContent; hkey.replaceChildren(cap); text(htext, (h[hdev] || h.mouse).replace(said ? new RegExp(`^${[...said].join('\\s*')}\\s+`) : '', '')); cls(hint, 'on', true); play(hint, [{ opacity: 0, transform: 'translateY(.6em)' }, { opacity: 1, transform: 'none' }], 260); };
  /** Browsers keep the mouse for a second after Esc, so closing a menu that way can leave you walking but unable to look. */
  const freed = (dev, rdt) => { const I = G.input; loose = dev === 'mouse' && I.everLocked && !I.locked && !I.noLock && !I.bot ? loose + rdt : 0; if (loose > 0.6 !== grab) { grab = !grab; drawHint(); } };
  /** calf = one in trouble: the arrow points there first */
  function asks(dev, rdt, calf) {
    freed(dev, rdt);
    const p = G.hud.prompt; cls(prompt, 'on', !!p && dev !== 'touch'); if (p) { if (pdev !== dev + p.action) { pdev = dev + p.action; pkey.replaceChildren(keycap(p.action, dev) || ''); } text(plab, p.label); sty(pfill, 'stroke-dashoffset', (100 - 100 * clamp(p.progress || 0)).toFixed(0)); cls(prompt, 'tap', !p.hold); cls(prompt, 'held', p.progress > 0.02); }
    if (hk && hdev !== dev) drawHint(); const at = calf ? calf.pos : hk && hopts?.at, a = at && G.hud.angleTo ? G.hud.angleTo(at.x, at.z) : 0; cls(arrow, 'on', !!at && Math.abs(a) > 0.42); if (at) cls(arrow, 'l', a < 0);
  }

  // ---- being a tree, being drunk ----
  const tree = el('div.tree', icon('tree'), el('span', 'You are a tree')); let treeV = 0;

  // ---- day card and the title slam ----
  const card = el('div.season'), slam = el('div.slam', logo()); let cardT = 0, slamT = 0, tight = false, after = null, afterT = 0; // after = a list that waits for the card to leave, on screens too small for both
  const node = el('div.hud', reticle.node, scents.node, compass.node, news.node, news.sign, goals.node, list.node, launch.tape, vitals, ...keep.nodes, ask, arrow, tree, duel.node, launch.node, feed.node, card, slam);
  const H = {
    node, list, goals, news,
    hint(kind, opts) { hk = HINTS[kind] ? kind : null; hopts = opts || null; drawHint(); },
    dayCard({ season, year, name, list: l, special }) { card.replaceChildren(el('b', special ? special.title : SEASON[season]), el('span', special ? special.text : `Year ${year}`), el('i', name || '')); cls(card, 'special', !!special); cls(card, 'on', true); cardT = 3.6; const names = l || G.director.day?.list || []; goals.show(9); if (tight) { after = names; afterT = 0.4; } else list.show(names, 7.5); },
    titleSlam() { cls(slam, 'on', true); slamT = 2.7; const o = { duration: 420, easing: 'cubic-bezier(.4,0,1,.5)' }; play(slam.firstChild, [{ opacity: 0, transform: 'scale(2.7) rotate(-5deg)' }, { opacity: 1, transform: 'scale(.97) rotate(-1.5deg)', offset: 0.72 }, { opacity: 1, transform: 'scale(1) rotate(-1.5deg)' }], o); if (!reduced()) setTimeout(() => G.shake?.(0.5, 0.35), 300); },
    /** tight = too small to show everything at once */
    size(em, w, h, t) { tight = t; const thumbs = G.input.device === 'touch'; compass.size(em); reticle.size(em, Math.min(w, h) * (h < 480 ? 0.74 : h > w ? 0.82 : 1)); scents.size(em, thumbs && h > w ? 0.32 : h < 480 ? 0.16 : 0.21, thumbs && h > w ? 0.62 : 0.72, thumbs && w > h ? 0.69 : 1); duel.size(em, thumbs && w > h ? w - 2 * Math.min(w * 0.34, 170) - 40 : w); },
    update(rdt, live) {
      const hold = G.director.hold, dev = G.input.device, on = live && !hold, duo = !!(G.hud.fight || G.hud.court); cls(node, 'on', live); cls(node, 'cold', !!hold); cls(node, 'slamming', slamT > 0); cls(node, 'duo', duo); cls(node, 'flying', launch.busy); cls(node, 'many', list.many);
      reticle.update(rdt, live); launch.update(rdt, live); const calf = news.cornered(on && !duo); if (live) asks(dev, rdt, calf); if (on) { compass.update(rdt, calf?.sid); body(rdt); } scents.update(rdt, live); list.update(rdt, on && !duo && !(tight && (feed.busy || cardT > 0))); if (after && cardT <= 0 && (afterT -= rdt) <= 0) { list.show(after, 5.5); after = null; }
      // a phone or a small window shows one thing at a time: card, names, the number, news, then what to do about it
      const wide = dev === 'touch' && G.width > G.height, number = tight && launch.busy, queued = cardT > 0 || (tight && (list.open || feed.busy || keep.naming)) || (wide && keep.tagged); news.update(rdt, on && !duo && !(tight && scents.reading), launch.busy || queued); goals.update(rdt, on && !duo && !(tight && (queued || news.busy || number || scents.reading)) && !(wide && hk)); feed.update(rdt, live && !duo); keep.update(rdt, live && !duo, { away: feed.busy || number, mute: tight && (number || news.busy || keep.tagged || cardT > 0 || list.open), later: (tight && keep.naming) || (wide && news.busy), reading: scents.reading }); cls(node, 'crowd', launch.busy || (tight && (keep.tagged || keep.naming))); duel.update(rdt, live);
      const tr = live && G.hud.still > 0.62 && !duo && hk !== 'tree'; treeV = damp(treeV, tr ? 1 : 0, tr ? 5 : 12, rdt); cls(tree, 'on', treeV > 0.3); if (cardT > 0 && (cardT -= rdt) <= 0) cls(card, 'on', false); if (slamT > 0 && (slamT -= rdt) <= 0) cls(slam, 'on', false);
    },
  };
  const clear = () => { after = null; H.hint(null); cls(card, 'on', false); cardT = slamT = 0; cls(slam, 'on', false); }; E.on('day:end', clear); E.on('day:start', clear); return H;
}
