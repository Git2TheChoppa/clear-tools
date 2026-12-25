// Teaches one thing at a time, only when it matters, and only until you have done it. Keys live in content/tips.js.
export function createCoach(G) {
  const E = G.events, P = G.player, seen = () => (G.save.data.seen.did ??= {}), asked = {}, AGAIN = 50; let cur = null, left = 0, gap = 0;   // the same thing is asked again after this many seconds, not sooner
  const show = (k, at = null) => { cur = k; G.ui.hint?.(k, at && { at }); };
  const did = (k) => { const s = seen(); s[k] = (s[k] || 0) + 1; if (cur === k) { show(null); gap = 1.5; } }; const known = (k, n = 1) => (seen()[k] || 0) >= n;
  /** Fights, dances and volleys have their own instructions on the screen. */
  const duel = () => !!(G.hud.fight || G.hud.court || G.hud.rally || G.hud.ask || (G.family && !G.family.free()));
  /** Nobody reads while somebody is in the air. */
  const flying = () => G.combat.launches.some((r) => !r.done);
  /** Offer a hint. Ignored if you already know it, if you have just been told, or if another one is up. */
  const tip = (k, secs = 6, n = 1) => { if (cur || gap > 0 || known(k, n) || G.director.hold || P.locked || duel() || !G.director.day || flying() || G.time - asked[k] < AGAIN) return false; asked[k] = G.time; const s = seen(); s['shown ' + k] = (s['shown ' + k] || 0) + 1; if (s['shown ' + k] > 4) return false; left = secs; show(k); return true; };
  E.on('player:charge:start', ({ held }) => { if (held) did('charge'); }); E.on('player:toss', () => did('toss')); E.on('player:kick', () => did('kick')); E.on('player:bellow', () => did('bellow')); E.on('family:fetch', () => did('fetch')); E.on('eat', () => did('eat')); E.on('smell', () => did('sniff')); const first = (k, secs, n) => { const s = seen(), key = 'shown ' + k; if ((s[key] || 0) >= n) return; s[key] = (s[key] || 0) + 1; left = secs; show(k); }; E.on('fight:lock', () => first('lock', 5, 3)); E.on('court:start', () => first('dance', 4, 3));

  // ---- the first lesson: hold, let go, somebody flies ----
  // It is the only one until that has happened, and it points at him. Whoever has started doing things gets it sooner than somebody who is still listening.
  let since = 0, idle = 0, rest = 0, who = null, again = false; const far = (a) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z);
  E.on('day:start', () => { cur = who = null; since = idle = rest = 0; again = true; }); E.on('player:charge:end', () => { rest = 0.8; });
  E.on('narrate', () => { again = true; }); // the opening puts up hints of its own, always together with a line
  E.on('launch:start', (r) => { if (r.by !== P || r.actor.kind !== 'hunter') return; if (!known('launch') && cur) show(null); did('launch'); }); E.on('title:slam', () => { gap = 14.5; }); // the title, a line, three cards and the list come first
  function lesson(dt) {
    since += dt; rest -= dt; idle = P.speed > 0.5 || Math.abs(G.input.look.x) > 0.004 ? 0 : idle + dt;
    if (!who?.alive || who.removed) who = G.actors.filter((a) => a.kind === 'hunter' && a.alive && far(a) < 100).sort((a, b) => far(a) - far(b))[0];
    const k = P.charging || rest > 0 || P.locked || duel() ? null : since > 6 || (since > 2.5 && idle < 1 && who && far(who) < 26) ? 'charge' : null; if (k === cur && !again) return; again = false; left = Infinity; show(k, k === 'charge' && who ? who.pos : null);
  }

  let walkT = 0, sprintT = 0, sneakT = 0, t = 0;
  return {
    did,
    /** For the story: does not wait for the pause between two hints. */
    tip(k, secs, n) { gap = 0; return tip(k, secs, n); },
    update(dt) {
      gap -= dt; if (cur && ((left -= dt) <= 0 || (duel() && cur !== 'dance'))) { gap = 5; show(null); } if (Math.hypot(G.input.move.x, G.input.move.y) > 0.3 && (walkT += dt) > 0.6) { walkT = -1e9; did('move'); } if (P.galloping && P.speed > 6 && (sprintT += dt) > 1.2) { sprintT = -1e9; did('sprint'); } if (P.sneaking && P.speed > 0.4 && (sneakT += dt) > 1) { sneakT = -1e9; did('sneak'); } if (G.hud.still > 0.8 && G.hud.threats.length) did('tree');
      const D = G.director.day; if (!D) return; if (!known('launch')) { if (cur !== 'dance') lesson(dt); return; }
      if ((t -= dt) > 0 || G.director.hold) return; t = 0.4; const th = G.hud.threats;
      if (G.hud.fetch?.fresh) { if (cur && cur !== 'fetch') show(null); tip('fetch', 7, 2); } if (cur === 'fetch') { if (!G.hud.fetch) show(null); return; }
      if (th.some((a) => (a.kind === 'wolf' || a.kind === 'hunter') && a.dist < 5 && Math.abs(a.angle) > 1.9)) tip('kick', 5, 2);
      else if (!known('charge') && th.some((a) => a.kind === 'hunter' && a.dist < 40)) tip('charge', 9);
      else if (th.some((a) => a.kind === 'hunter' && a.aiming && a.dist < 26)) tip('bellow', 5);
      else if (P.hp < P.maxHp * 0.55 && !th.length && G.veg.nearestEdible(P.pos.x, P.pos.z, 9)) tip('eat', 6, 2);
      else if (th.some((a) => a.aiming && a.dist > 25) && P.cover > 0.35) tip('tree', 5);
      else if (th.length && !th.some((a) => a.aiming) && th.every((a) => a.detect < 0.3 && a.dist < 27)) tip('sneak', 5);
      else if (G.combat.last && !known('toss') && known('charge', 2) && th.some((a) => a.dist < 20)) tip('toss', 5);
      else if (!known('move')) tip('move', 6);
      else if (!th.length && D.t > 25 && !known('sniff')) tip('sniff', 6);
      else if (!th.length && P.speed > 3 && P.stamina > 70 && !known('sprint')) tip('sprint', 5);
      else if (D.t / D.len > 0.82 && G.director.canBed()) tip('home', 7, 3);
    },
  };
}
