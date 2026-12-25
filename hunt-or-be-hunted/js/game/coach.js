// Teaches one thing at a time, only when it matters, and only until you have done it. Keys live in content/tips.js.
export function createCoach(G) {
  const E = G.events, P = G.player, seen = () => (G.save.data.seen.did ??= {}); let cur = null, left = 0, gap = 0;
  const did = (k) => { const s = seen(); s[k] = (s[k] || 0) + 1; if (cur === k) { cur = null; left = Math.min(left, 0); G.ui.hint?.(null); gap = 1.5; } }; const known = (k, n = 1) => (seen()[k] || 0) >= n;
  /** Fights and dances have their own instructions on the screen. */
  const duel = () => !!(G.hud.fight || G.hud.court);
  /** Offer a hint. Ignored if you already know it, or if another one is up. */
  const tip = (k, secs = 6, n = 1) => { if (cur || gap > 0 || known(k, n) || G.director.hold || P.locked || duel() || !G.director.day) return false; cur = k; left = secs; const s = seen(); s['shown ' + k] = (s['shown ' + k] || 0) + 1; if (s['shown ' + k] > 4) { cur = null; return false; } G.ui.hint?.(k); return true; };
  E.on('player:charge:start', () => did('charge')); E.on('player:toss', () => did('toss')); E.on('player:kick', () => did('kick')); E.on('player:bellow', () => did('bellow')); E.on('eat', () => did('eat')); E.on('smell', () => did('sniff')); const first = (k, secs, n) => { const s = seen(), key = 'shown ' + k; if ((s[key] || 0) >= n) return; s[key] = (s[key] || 0) + 1; cur = k; left = secs; G.ui.hint?.(k); }; E.on('fight:lock', () => first('lock', 5, 3)); E.on('court:start', () => first('dance', 4, 3)); E.on('toss:early', () => tip('toss', 4, 3));
  let sprintT = 0, sneakT = 0, t = 0;
  return {
    did, tip,
    update(dt) {
      gap -= dt; if (cur && ((left -= dt) <= 0 || (duel() && cur !== 'lock' && cur !== 'dance'))) { cur = null; gap = 5; G.ui.hint?.(null); } if (P.galloping && P.speed > 6 && (sprintT += dt) > 1.2) { sprintT = -1e9; did('sprint'); } if (P.sneaking && P.speed > 0.4 && (sneakT += dt) > 1) { sneakT = -1e9; did('sneak'); } if (G.hud.still > 0.8 && G.hud.threats.length) did('tree');
      if ((t -= dt) > 0 || G.director.hold) return; t = 0.4; const th = G.hud.threats, D = G.director.day; if (!D) return;
      if (th.some((a) => (a.kind === 'wolf' || a.kind === 'hunter') && a.dist < 5 && Math.abs(a.angle) > 1.9)) tip('kick', 5, 2);
      else if (!known('charge') && D.t > 5) tip('charge', 9);
      else if (P.hp < P.maxHp * 0.55 && !th.length && G.veg.nearestEdible(P.pos.x, P.pos.z, 9)) tip('eat', 6, 2);
      else if (th.some((a) => a.aiming && a.dist > 25) && P.cover > 0.35) tip('tree', 5);
      else if (th.length && !th.some((a) => a.aiming) && th.every((a) => a.detect < 0.5 && a.dist < 40)) tip('sneak', 5);
      else if (G.combat.last && !known('toss') && known('charge', 2) && th.some((a) => a.dist < 20)) tip('toss', 5);
      else if (!th.length && D.t > 25 && !known('sniff')) tip('sniff', 6);
      else if (!th.length && P.speed > 3 && P.stamina > 70 && !known('sprint')) tip('sprint', 5);
      else if (D.t / D.len > 0.82 && G.director.canBed()) tip('home', 7, 3);
    },
  };
}
