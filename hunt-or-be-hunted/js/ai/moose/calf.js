// The point of the whole exercise. Wobbly, nosy, wants to be you. Whims are short and rare enough to stay funny.
import { clamp, damp, fwdX, fwdZ, lerp, dist2, noise2, yawTo } from '../../core/math.js';
import { GENES, MUTATIONS } from '../../content/genes.js';
import { CALF } from '../../content/moose.js';
import { makeBody, travel, stand, step, turnTo, show, pace, elbow, dist, heading } from './body.js';
import { CALVES } from './lines.js';

const WHITE = [1, 1, 1], MONARCH = [0.95, 0.5, 0.08];

export function makeCalf(G, K, { herd }, def, x, z) {
  const P = G.player, E = G.events, R = () => G.rng, age = def.age || 0, gene = MUTATIONS.find((g) => def.genes?.includes(g.id)) || GENES.find((g) => def.genes?.includes(g.id) && g.scale);
  const a = makeBody(G, 'calf', def, x, z, { scale: (def.scale || 0.75) * (gene?.scale || 1), radius: 0.45 + age * 0.06, agility: 3.6, draft: 0.9, coat: gene?.coat || null });
  Object.assign(a, { calf: def, follow: true, family: true, intangible: true, peril: 0, corner: 0, dared: 0, cried: 0, age, whimT: R().range(6, 14), buttT: R().range(4, 8), chat: R().range(12, 40), cryT: 0, goal: { x, z }, target: null, fly: null, scent: { kind: 'family', lines: def.scent || ['Milk.', 'Mud. Fresh mud.', 'Yours. No question.'] } });
  a.say = (lines, o) => K.speak(a, lines, { far: 40, ...o });
  a.bleat = () => E.emit('calf:bleat', { x: a.pos.x, y: a.pos.y + 1, z: a.pos.z, actor: a });
  a.cheer = (lines = CALVES.again) => { if (a.state === 'herd') a.set('hop', 1.1); a.say(lines, { force: true }); a.bleat(); };
  /** Back against nothing, knees together, calling for you. Louder as it goes on. */
  a.cower = (from, dt) => {
    a.act = 'idle'; a.alert = 1; a.look = from.pos; a.nod = 0.25; a.tilt = (0.05 + 0.09 * a.peril) * Math.sin(a.t * 23); const y = heading(a, from); turnTo(a, y, 4, dt); a.speed = damp(a.speed, a.fearD < 5 ? -1.1 : 0, 5, dt); step(G, a, dt);
    if ((a.cryT -= dt) < 0) { a.cryT = lerp(2.3, 1.1, a.peril); a.bleat(); }
  };
  const back = () => { a.look = null; a.nod = a.tilt = 0; a.fly = null; a.set('herd'); a.whimT = R().range(14, 30); };
  const hop = (dt, rate = 9) => { a.act = 'toss'; a.nod = 0.35 * Math.sin(a.t * rate); a.tilt = 0.18 * Math.sin(a.t * rate * 0.5); };

  const busy = () => !!G.fight?.phase || !!G.court?.cow;

  // ---------- whims ----------
  const water = () => { for (let i = 0; i < 10; i++) { const y = i * 0.63, r = 5 + (i % 3) * 3, X = a.pos.x + fwdX(y) * r, Z = a.pos.z + fwdZ(y) * r, w = G.terrain.waterDepthAt(X, Z); if (w > 0.05 && w < 0.7) return { x: X, z: Z }; } return null; };
  const pick = () => {
    const s = G.env.season, L = [{ id: 'zoom', w: age < 3 ? 3 : 1 }, { id: 'nuzzle', w: herd.still > 2 ? 6 : 1 }]; if (G.env.night < 0.3 && (s !== 1 || G.env.snowfall > 0.1)) L.push({ id: 'butterfly', w: 3 });
    const pond = water(); if (pond && s !== 1) L.push({ id: 'frog', w: 4, at: pond }); const m = G.veg.nearestEdible?.(a.pos.x, a.pos.z, 11); if (m) L.push({ id: 'mushroom', w: m.kind === 'mushroom' ? 6 : 1.5, at: m });
    const tree = G.colliders.query(a.pos.x, a.pos.z, 9).find((i) => i.kind === 'tree' && !i.soft && i.r > 0.08); if (tree) L.push({ id: 'stump', w: 2.5, at: tree }); if (G.hud.still > 0.6) L.push({ id: 'shrub', w: 9 });
    const w = R().weighted(L); if (w.at) { a.goal.x = w.at.x; a.goal.z = w.at.z; } a.tree = w.id === 'stump' ? w.at : null; a.said = false; a.set(w.id, { zoom: R().range(3.6, 5), butterfly: R().range(5, 8), nuzzle: 6, shrub: 5 }[w.id] || 9);
  };
  const vroom = () => { if (G.time > herd.vroom) { herd.vroom = G.time + 45; once(CALVES.charge); } };
  const once = (lines) => { if (!a.said) { a.said = true; a.say(lines); } };
  const S = {
    /** Four new legs and nobody has explained the order. */
    newborn(dt) { if (a.t < 2.4) a.act = 'lie'; else { a.act = 'idle'; a.tilt = 0.16 * Math.sin(a.t * 7) * clamp((5 - a.t) / 2.6); a.look = P.eye; if (a.t > 3) once(CALVES.born); } stand(G, a, dt); if (a.t > 5.4) back(); },
    /** Laps. At full speed. For no reason. */
    zoom(dt) { const y = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) + a.side * 0.7; const r = 7.5 + Math.sin(a.t * 2) * 2; once(CALVES.zoom); travel(G, a, dt, P.pos.x + fwdX(y) * r, P.pos.z + fwdZ(y) * r, 9.2, { accel: 14, turn: 6, arrive: false }); a.tilt = -a.side * 0.12; if (a.t > a.dur) { a.set('skid', 0.9); K.dust(a.pos.x, a.pos.z, 7, 0.5); } },
    skid(dt) { a.act = 'hit'; a.speed = damp(a.speed, 0, 4, dt); step(G, a, dt); if (a.t > a.dur) back(); },
    hop(dt) { hop(dt); stand(G, a, dt); if (a.t > a.dur) back(); },
    /** In winter it is a snowflake, and the calf gets to eat it. */
    butterfly(dt) {
      const snow = G.env.season === 1, f = (a.fly ??= { x: a.pos.x + fwdX(a.yaw) * 2, z: a.pos.z + fwdZ(a.yaw) * 2, t: 0 }), n = a.t * 0.7; f.x += (noise2(n, a.no) * 3.4) * dt; f.z += (noise2(n, 40 + a.no) * 3.4) * dt; f.y = a.pos.y + 1.25 + 0.3 * Math.sin(a.t * 3);
      if ((f.t -= dt) < 0) { f.t = 0.07; if (a.far < 35) G.fx.burst({ x: f.x, y: f.y + 0.06 * Math.sin(a.t * 40), z: f.z, n: 1, kind: snow ? 'flake' : 'leaf', color: snow ? WHITE : MONARCH, size: 0.1, speed: 0.05, life: 0.14, gravity: 0 }); }
      a.look = f; if (a.t > 1) once(snow ? CALVES.snow : CALVES.butterfly); const d = travel(G, a, dt, f.x, f.z, 3.6, { turn: 5, near: 0.7, accel: 9 }); if (d < 1.4 && a.t % 1.6 < 0.4) hop(dt, 14); if (a.t > a.dur || dist(a, P) > 26) back();
    },
    /** It was looking at him. He was looking at it. */
    frog(dt) {
      if (!a.beat) { if (travel(G, a, dt, a.goal.x, a.goal.z, 2, { near: 1.5, wade: 0.5 }) < 1.8) { a.beat = 1; a.t = 0; } else if (a.t > a.dur) back(); return; }
      a.act = a.beat < 2 ? 'sniff' : 'toss'; a.look = a.goal; a.nod = a.beat < 2 ? -0.5 : 0.4; stand(G, a, dt, yawTo(a.pos.x, a.pos.z, a.goal.x, a.goal.z), 3);
      if (a.beat === 1 && a.t > 2.3) { a.beat = 2; G.fx.splash?.(a.goal.x, Math.max(0, G.terrain.waterHeightAt(a.goal.x, a.goal.z)), a.goal.z, 0.35); E.emit('calf:frog', { x: a.goal.x, z: a.goal.z, actor: a }); a.speed = -4.5; once(CALVES.frog); } if (a.t > 3.6) back();
    },
    mushroom(dt) { if (!a.beat) { if (travel(G, a, dt, a.goal.x, a.goal.z, 2, { near: 1.1 * a.scale }) < 1.4) { a.beat = 1; a.t = 0; } else if (a.t > a.dur) back(); return; } a.act = a.t < 1.8 ? 'sniff' : 'graze'; stand(G, a, dt); if (a.t > 1.2) once(CALVES.mushroom); if (a.t > 3.4) back(); },
    /** Walks round to where you can see him, right beside your nose, and looks up. */
    nuzzle(dt) { a.goal.x = P.pos.x + fwdX(P.yaw) * 1.95 - fwdZ(P.yaw) * 1.05 * a.side; a.goal.z = P.pos.z + fwdZ(P.yaw) * 1.95 + fwdX(P.yaw) * 1.05 * a.side; if (P.speed > 2 || P.winding || a.t > a.dur + 4) return back(); const d = dist2(a.pos.x, a.pos.z, a.goal.x, a.goal.z); a.look = P.eye; if (d > 0.45 && !a.beat) return void travel(G, a, dt, a.goal.x, a.goal.z, 2, { near: 0.25, turn: 4 }); a.beat = 1; a.act = a.t % 3 > 2 ? 'sniff' : 'idle'; stand(G, a, dt, heading(a, P), 3); once(CALF); if (a.t > a.dur) back(); },
    /** Runs at a tree. The tree wins. He disagrees. */
    stump(dt) {
      const t = a.tree; if (!t || a.t > a.dur) return back(); const d = dist2(a.pos.x, a.pos.z, t.x, t.z) - t.r;
      if (!a.beat) { a.act = 'paw'; a.nod = -0.3; stand(G, a, dt, yawTo(a.pos.x, a.pos.z, t.x, t.z), 4); if (a.t > 1.1) { a.beat = 1; a.speed = 4; } return; }
      if (a.beat === 1) { turnTo(a, yawTo(a.pos.x, a.pos.z, t.x, t.z), 5, dt); a.act = 'charge'; a.nod = -0.35; a.speed = damp(a.speed, 6.5, 5, dt); step(G, a, dt); if (d < 1.05 * a.scale + 0.25) { a.beat = 2; a.t = 0; a.speed = -2.2; if (a.far < 60) G.veg.shake?.(t.ref, 0.35); K.dust(a.pos.x, a.pos.z, 5, 0.5); K.stars(a); E.emit('calf:bonk', { x: t.x, z: t.z, actor: a }); } return; }
      a.act = a.t < 1 ? 'hit' : 'shake'; a.speed = damp(a.speed, 0, 5, dt); a.turn = 0; step(G, a, dt); if (a.t > 0.9) once(CALVES.stump); if (a.t > 2.4) back();
    },
    shrub(dt) { a.act = 'idle'; a.speed = 0; stand(G, a, dt); if (a.t > 0.8) once(CALVES.shrub); if (a.t > a.dur || G.hud.still < 0.2) back(); },

    // ---------- being you ----------
    mimic(dt) { a.act = 'paw'; a.nod = -0.35; a.alert = 0.8; stand(G, a, dt, P.yaw, 4); if (a.t > (a.beat || 0) * 0.45) { a.beat = (a.beat || 0) + 1; K.dust(a.pos.x + fwdX(a.yaw) * 0.6, a.pos.z + fwdZ(a.yaw) * 0.6, 3, 0.3, 1.2); } if (P.charging) { a.goal.y = P.chargeYaw; a.set('toy', 0.9 + 0.12 * age); vroom(); } else if (!P.winding) back(); },
    /** A very small charge. */
    toy(dt) { turnTo(a, a.goal.y, 4, dt); a.act = 'charge'; a.nod = -0.35; a.speed = damp(a.speed, 7 + age * 0.5, 6, dt); step(G, a, dt); if (a.t > a.dur || a.bump) { if (a.bump) K.stars(a); back(); a.whimT = Math.max(a.whimT, 6); } },
    /** A less small one, with somebody at the end of it. */
    butt(dt) {
      const h = a.target; if (!h || h.removed || !h.alive || h.launchedAt || a.t > 5) { a.target = null; return back(); } const d = dist(a, h); a.look = h.pos; a.nod = d < 5 ? -0.4 : 0; travel(G, a, dt, h.pos.x, h.pos.z, 9.4, { accel: 12, turn: 5, arrive: false, near: 0.2, wade: 1 }); if (d < 6) a.act = 'charge';
      if (d > 1.15 + 0.55 * a.scale) return; const y = heading(a, h), rec = G.combat.hit(h, { kind: 'charge', power: 0.04 * age, up: 1.36, dirX: fwdX(y), dirZ: fwdZ(y), by: a }); a.target = null; a.speed = 1; K.dust(h.pos.x, h.pos.z, 9); a.set('proud', 3.4);
      if (a.far < 45) { G.hitstop(60); G.slowmo(0.35, 0.35, 0.5); } if (rec?.body) { P.trackBody?.(rec.body, 1); E.emit('calf:launch', { calf: def, actor: a, hunter: h, rec }); G.progression.addXP(20, `${def.name} launched ${h.name}`); } K.later(0.8, () => a.say(CALVES.proud, { force: true, far: 80 }), a);
    },
    proud(dt) { if (a.t < 1.6) hop(dt, 11); else { a.act = 'idle'; a.nod = 0.3; } a.look = P.eye; stand(G, a, dt, heading(a, P), 5); if (a.t > a.dur) back(); },

    // ---------- leaving ----------
    /** Dusk, last autumn at home. Comes over, looks at you, nods, goes. */
    goodbye(dt) {
      a.alert = 0.6; a.look = P.eye; if (!a.beat) { const y = P.yaw + 0.35 * a.side; a.goal.x = P.pos.x + fwdX(y) * 5.2; a.goal.z = P.pos.z + fwdZ(y) * 5.2; if (travel(G, a, dt, a.goal.x, a.goal.z, 3, { near: 0.9 }) < 1.2 || a.t > 9) { a.beat = 1; a.t = 0; } return; }
      a.act = 'idle'; stand(G, a, dt, heading(a, P), 2.5); if (a.t > 1.2) once(CALVES.goodbye); a.nod = a.t > 3.6 && a.t < 4.8 ? -0.5 * Math.sin((a.t - 3.6) * 2.618) : 0; if (a.t > 5.4) { a.follow = false; a.leave(P.pos, 2.2); }
    },
    leave(dt) { a.look = a.t < 1 ? P.eye : null; travel(G, a, dt, a.goal.x, a.goal.z, a.dur, { accel: 6, turn: 3, wade: 1.5, arrive: false }); const d = dist(a, P); if (d > 170 || a.t > 45 || (d > 45 && G.sight({ x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z }, P.eye) < 0.05)) a.gone = true; },
  };
  /** Off into the trees, away from a point. */
  a.leave = (from, speed = 9) => { const y = yawTo(from.x, from.z, a.pos.x, a.pos.z); a.goal.x = a.pos.x + fwdX(y) * 300; a.goal.z = a.pos.z + fwdZ(y) * 300; a.set('leave', speed); };
  a.farewell = () => { if (a.follow) { a.said = false; a.set('goodbye'); } };

  /** Somebody within reach who has it coming. Only from the second birthday. */
  function victim() { if (age < 2 || (a.buttT > 0) || P.locked) return null; let best = null, bd = 17; for (const h of G.actors) if (h.kind === 'hunter' && h.alive && !h.launchedAt && h.launchable) { const d = dist(a, h); if (d < bd && dist(h, P) < 28 && Math.abs(h.pos.y - a.pos.y) < 2.2) { bd = d; best = h; } } return best; }
  a.onHit = () => ({ launch: false });
  a.update = (dt0) => {
    a.busy = a.follow || a.state === 'leave'; const dt = pace(G, a, dt0); if (!dt) return; a.t += dt; a.buttT -= dt; a.whimT -= dt; a.chat -= dt;
    const leaving = a.state === 'leave' || a.state === 'goodbye'; const afraid = !leaving && (a.fear || herd.scare > 0); if (afraid && a.state !== 'herd' && a.state !== 'butt') back();
    if (a.state === 'herd') {
      herd.steer(a, dt); const d = dist(a, P);
      if (!afraid && !a.bolt && d < 30) {
        const h = a.buttT <= 0 && victim(); if (h) { a.buttT = age > 3 ? 13 : 20; a.target = h; a.set('butt', 5); a.said = false; a.bleat(); }
        else if (P.winding && P.windup > 0.35 && d < 13 && !P.locked) { a.said = false; a.set('mimic', 4); } else if (P.charging && d < 13 && G.rng.chance(dt * 3)) { a.said = false; a.goal.y = P.chargeYaw; a.set('toy', 0.8); }
        else if (a.whimT <= 0 && !a.moving && !P.locked && !busy()) pick();
      }
      if (age === 0 && a.speed > 1) a.tilt = 0.05 * Math.sin(a.t * 6.5);
      if (a.chat <= 0) { a.chat = R().range(28, 70); if (!P.locked && !herd.alarm && a.say(CALF, { far: 16 })) a.bleat(); }
    } else (S[a.state] || back)(dt);
    K.hooves(a, dt, 0.15); elbow(G, a, 0.85); show(G, a, dt);
  };
  if (age === 0 && (G.director?.day?.t || 0) > 8) { a.set('newborn'); a.look = P.eye; } else { a.set('herd'); }
  return a;
}
