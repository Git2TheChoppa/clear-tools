// Fills G.hud with plain data every step. The UI only reads it. Shape: see docs/CONTRACT.md section 6.
import { clamp, wrapPi, yawTo, smooth } from '../core/math.js';
import { TERRITORIES } from '../world/layout.js';
export function createHud(G) {
  const H = G.hud, P = G.player, E = G.events; let calls = [], zoneT = 0, last = null; Object.assign(H, { prompt: null, threats: [], scents: [], markers: [], launch: null, toss: 0, fight: null, court: null, combo: 0, alert: 0, clock: { tod: 7, season: 0, year: 1, left: 1 }, zone: { name: '', owned: true, t: 0 }, wind: { angle: 0, strength: 0 }, still: 0 });
  /** Angle of a world point from the view centre, + to the right. */
  const angle = (x, z) => -wrapPi(yawTo(P.pos.x, P.pos.z, x, z) - P.yaw); H.angleTo = angle;
  const know = (a, s) => { if (a) a.known = Math.max(a.known || 0, G.time + s); };
  E.on('cow:call', (e) => calls.push({ id: 'c' + G.frame, x: e.x, z: e.z, until: G.time + 40, actor: e.actor })); E.on('call:fake', (e) => calls.push({ id: 'c' + G.frame, x: e.x, z: e.z, until: G.time + 24, actor: e.hunter })); E.on('noise', (e) => calls.push({ id: 'n' + G.frame, x: e.x, z: e.z, until: G.time + 9, actor: e.hunter, type: 'hunter', label: e.label })); E.on('hunter:arrive', (e) => { if (!['sniper', 'costume', 'caller'].includes(e.hunter.def?.type)) know(e.hunter, 7); }); E.on('hunter:alert', (e) => know(e.hunter, 12)); E.on('hunter:shoot', (e) => know(e.hunter, 14)); E.on('fight:challenge', (e) => know(e.rival, 60)); E.on('wolves', () => { for (const a of G.actors) if (a.kind === 'wolf') know(a, 20); }); E.on('bear', () => { for (const a of G.actors) if (a.kind === 'bear') know(a, 25); }); E.on('family:danger', (e) => know(e.actor, 12)); E.on('day:start', () => { calls = []; H.launch = null; last = null; });
  E.on('launch:start', (r) => { if (r.by === P) last = r; });
  const TYPE = { hunter: 'hunter', cow: 'cow', bull: 'rival', calf: 'calf', wolf: 'danger', bear: 'danger' };
  H.update = null; return {
    update(dt) {
      const t = G.time; H.threats.length = 0; H.markers.length = 0; const radar = P.mods.radar;
      for (const a of G.actors) {
        if (!a.alive || a.launchedAt) continue; const d = Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z), an = angle(a.pos.x, a.pos.z); const foe = a.kind === 'hunter' || a.kind === 'wolf' || a.kind === 'bear';
        if (foe && ((a.aiming || 0) > 0.02 || (a.detect || 0) > 0.06)) H.threats.push({ id: a.sid ??= ++G.senses.ids, name: a.name, angle: an, dist: d, level: clamp(a.aiming || 0), aiming: (a.aiming || 0) > 0.02, detect: clamp(a.detect || 0), kind: a.kind });
        const type = a.family ? 'calf' : TYPE[a.kind]; const known = (a.known || 0) > t || a.family || (foe && a.detect > 0.5) || (radar && a.kind === 'hunter' && (a.speed || 0) > 0.3) || (!a.hidden && d < 34 && Math.abs(an) < 0.7); if (type && known) H.markers.push({ id: a.sid ??= ++G.senses.ids, type, x: a.pos.x, z: a.pos.z, angle: an, dist: d, label: a.name, pulse: a.kind === 'hunter' && a.detect > 0.5, fade: clamp(((a.known || t + 9) - t) / 2 + (a.family || d < 34 ? 1 : 0)) });
      }
      calls = calls.filter((c) => c.until > t && !(c.actor && (c.actor.removed || c.actor.follow || !c.actor.alive))); for (const c of calls) { const x = c.x, z = c.z, d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d < 16) { c.until = Math.min(c.until, t + 2); } H.markers.push({ id: c.id, type: c.type || 'call', x, z, angle: angle(x, z), dist: d, label: c.label || 'Cow call', pulse: true, fade: clamp((c.until - t) / 2) }); }
      H.scents = G.senses.list; if (last) { const done = last.done; if (done && !last.endReal) last.endReal = G.real; H.launch = { name: last.name, dist: last.dist, height: last.maxH, perfect: last.perfect, done, landing: last.landing, record: !!last.record, t: last.t, bowled: last.bowled }; if (done && G.real - last.endReal > 3.4) { last = null; H.launch = null; } }
      H.toss = G.combat.tossOpen || 0; H.combo = G.combat.combo; H.alert = G.director.heat; const d = G.director.day; if (d) { H.clock.tod = G.env.tod; H.clock.season = d.season; H.clock.year = d.year; H.clock.left = 1 - clamp(d.t / d.len); }
      if ((zoneT -= dt) <= 0) { zoneT = 0.5; const z = G.terrain.territoryAt(P.pos.x, P.pos.z), T = TERRITORIES[z]; if (T && z !== H.zone.t) { H.zone.t = z; H.zone.name = T.name; E.emit('zone', { t: z, territory: T, owned: !!G.run?.owned.includes(z) }); } H.zone.owned = !!G.run?.owned.includes(z); }
      const w = G.u.uWind.value; H.wind.angle = -wrapPi(Math.atan2(-w[0], -w[1]) - P.yaw); H.wind.strength = w[2]; H.still = smooth(0.4, 1.8, P.still) * clamp(P.cover * 1.6);
    },
  };
}
