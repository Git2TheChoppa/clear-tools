// The goose. Lands, stares, walks at you, takes something off your antlers and leaves with it. Launching it helps, briefly.
// Beat it on three different days and it changes sides.
import * as THREE from 'three';
import { spawnGoose } from '../actors/goose.js';
import { buildLoot } from '../actors/loot.js';
import { LOOT } from '../content/loot.js';
import { GOOSE as W } from '../content/goose.js';
import { clamp, damp, dampAngle, dist2, fwdX, fwdZ, lerp, noise2, wrapPi, yawTo } from '../core/math.js';

const HOP = 1.12, FLEE = 8.4, KEEP = 21;                      // KEEP = seconds it runs around with your things before flying off for good
export function create(G) {
  const E = G.events, P = G.player, pr = G.progression; const v = new THREE.Vector3(), q = new THREE.Vector3(); let g = null; const api = { get actor() { return g; } };
  const said = {}, pick = (a) => { const left = a.filter((t) => !(G.real - said[t] < 600)), t = G.rng.pick(left.length ? left : a); said[t] = G.real; return t; }, tell = (k, item, o) => G.narrate(pick(W[k]).replace('{item}', item?.noun || item?.name || ''), o); const diary = () => (G.run.goose ??= { met: 0, wins: 0, robbed: 0, ally: false });
  const ground = (x, z) => Math.max(G.terrain.heightAt(x, z), G.terrain.waterHeightAt(x, z) - 0.1); const flatTo = (a) => dist2(g.pos.x, g.pos.z, a.pos.x, a.pos.z); const go = (s, t = 0) => { g.state = s; g.t = 0; g.wait = t; g.aiming = 0; };
  const honk = (angry = 0) => { g.honk = 1; E.emit('goose:honk', { x: g.pos.x, y: g.pos.y + 0.8, z: g.pos.z, angry }); };
  const fluff = (n, at = g.pos, h = 0.6) => { G.fx.burst({ x: at.x, y: at.y + h, z: at.z, n, kind: 'feather', color: [0.42, 0.35, 0.28], size: 0.16, speed: 2.2, up: 0.9, life: 2.4, gravity: -0.7, drag: 1.6, flutter: true, vary: 0.6 }); G.fx.burst({ x: at.x, y: at.y + h, z: at.z, n: n * 0.5, kind: 'puff', color: [0.8, 0.77, 0.72], size: 0.2, speed: 1.4, life: 0.7, alpha: 0.4 }); };

  /** Bring it in. It comes over the trees and lands where you can see it. */
  api.arrive = () => {
    if (g || !G.run) return null; const d = diary(), a = P.yaw + G.rng.range(-0.5, 0.5), far = d.ally ? 8 : 11; let x = P.pos.x + fwdX(a) * far, z = P.pos.z + fwdZ(a) * far; const spot = G.director.clearSpot(x, z, 16, 5); x = spot.x; z = spot.z; const model = spawnGoose(G), from = a + G.rng.range(-0.7, 0.7);
    g = { kind: 'goose', name: W.name, faction: 'goose', alive: true, launchable: true, massK: 0.42, radius: 0.34, scentY: 0.6, pos: new THREE.Vector3(x + fwdX(from) * 46, ground(x, z) + 17, z + fwdZ(from) * 46), yaw: 0, speed: 14, vy: 0, mad: clamp(d.met * 0.2, 0, 0.8), hits: 0, item: null, scent: { kind: d.ally ? 'family' : 'predator', lines: W.scent }, def: { xp: 40 }, model, spot: { x, z }, ally: d.ally, family: d.ally, rest: 14 };
    model.ragdoll = tumble; g.onHit = onHit; g.update = update; g.dispose = () => { model.dispose(); if (g?.body) G.physics.remove(g.body); g = null; }; go('land'); g.known = G.time + 14; honk(); E.emit('goose', { x, z, ally: d.ally, met: d.met }); tell(d.ally ? 'allyBack' : d.met ? 'again' : 'meet', null, { delay: 1.6, hold: 4.6 }); d.met++; return G.addActor(g);
  };
  const onHit = (h) => { if (g.ally || ['leave', 'dive'].includes(g.state) && h.by !== P) return { absorb: true }; fluff(26); honk(1); return { launch: true }; };
  /** Thrown goose: a tumbling box with a lot of air resistance. */
  function tumble({ vel, spin, onContact }) { const b = G.physics.add(G.physics.box({ x: g.pos.x, y: g.pos.y + 0.25, z: g.pos.z, yaw: g.yaw, hx: 0.14, hy: 0.14, hz: 0.27, mass: 6, drag: 0.42, bounce: 0.42, friction: 0.5, buoy: 2, onContact })); b.setVelocity(vel.x, vel.y, vel.z, spin.x, spin.y, spin.z); g.body = b; go('thrown'); return b; }
  E.on('launch:start', (r) => {
    if (!g || r.actor !== g) return; g.hits++; g.mad = 1; g.launched = r; const it = g.item; if (it) { g.item = null; g.model.hold(null); pr.addLoot(it.id); pr.addXP(40, 'Goose justice'); g.justice = true; } tell(it ? 'back' : g.hits > 1 ? 'leave' : 'hit', it, { delay: 1.5 });
  });

  // ---------- choosing who to ruin ----------
  const human = (r, test) => { let best = null, bd = r; for (const a of G.actors) if (a.kind === 'hunter' && a.alive && !a.launchedAt && !a.intangible && a.pos.y - G.terrain.heightAt(a.pos.x, a.pos.z) < 2 && (!test || test(a))) { const d = flatTo(a); if (d < bd) { bd = d; best = a; } } return best; };
  const face = (a, k, dt) => { g.yaw = dampAngle(g.yaw, yawTo(g.pos.x, g.pos.z, a.pos.x, a.pos.z), k, dt); };
  const head = (a) => (a === P ? v.copy(P.eye).addScaledVector(P.fwd, 0.35) : v.set(a.pos.x, a.pos.y + 1.5, a.pos.z));
  function strikeMan(a) { const dx = a.pos.x - g.pos.x, dz = a.pos.z - g.pos.z, l = Math.hypot(dx, dz) || 1; fluff(20, a.pos, 1.5); honk(1); G.combat.hit(a, { kind: 'goose', power: g.ally ? 0.42 : 0.24, dirX: dx / l, dirZ: dz / l, by: g.ally ? P : g }); E.emit('goose:hit', { hunter: a, ally: g.ally }); if (!g.ally || G.rng.chance(0.4)) tell(g.ally ? 'allyHit' : 'bystander', null, { delay: 1.2 }); }
  function rob() {
    const d = diary(), have = pr.loot.slice(); d.robbed++; const id = have.length ? have[have.length - 1] : null, it = id && LOOT.find((l) => l.id === id); if (!it) { tell('nothing'); return go('strut'); }
    pr.loot.splice(pr.loot.indexOf(id), 1); pr.recompute(); G.viewmodel.setLoot(pr.loot); g.item = it; const o = buildLoot(id, { detail: 0 }); const box = new THREE.Box3().setFromObject(o), s = 0.24 / Math.max(0.05, box.getSize(q).length()); o.scale.multiplyScalar(s * 1.6); g.model.hold(o); E.emit('goose:steal', { item: it }); tell('steal', it); go('flee');
  }

  // ---------- moving ----------
  function walk(speed, dt) { g.speed = damp(g.speed, speed, 6, dt); g.pos.x += fwdX(g.yaw) * g.speed * dt; g.pos.z += fwdZ(g.yaw) * g.speed * dt; G.colliders.resolve(g.pos, 0.3); const y = ground(g.pos.x, g.pos.z); g.pos.y = damp(g.pos.y, y, 18, dt); }
  function flyTo(x, y, z, speed, turn, dt) { g.yaw = dampAngle(g.yaw, yawTo(g.pos.x, g.pos.z, x, z), turn, dt); g.speed = damp(g.speed, speed, 3, dt); const d = Math.hypot(x - g.pos.x, z - g.pos.z); g.pos.x += fwdX(g.yaw) * g.speed * dt; g.pos.z += fwdZ(g.yaw) * g.speed * dt; const climb = clamp((y - g.pos.y) / Math.max(0.3, d / Math.max(g.speed, 1)), -9, 7); g.vy = damp(g.vy, climb, 6, dt); g.pos.y = Math.max(ground(g.pos.x, g.pos.z), g.pos.y + g.vy * dt); return d; }
  /** Away from you, off the water, in annoying zigzags. */
  function escape(dt) { const away = yawTo(P.pos.x, P.pos.z, g.pos.x, g.pos.z), wob = noise2(G.time * 0.9, 5) * 1.5; let best = away + wob, bs = -9; for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const a = away + wob + o, x = g.pos.x + fwdX(a) * 9, z = g.pos.z + fwdZ(a) * 9; const s = -Math.abs(o) * 0.5 - (G.terrain.waterDepthAt(x, z) > 0.3 ? 3 : 0) - (Math.hypot(x, z) > 430 ? 5 : 0) - (G.colliders.query(x, z, 0.6).length ? 1 : 0); if (s > bs) { bs = s; best = a; } } g.yaw = dampAngle(g.yaw, best, 4.2, dt); }

  /** A head-on charge does not work on a goose that is looking at you: it hops over, comments, and goes for your face. */
  function sidestep() {
    if (g.ally || P.speed < 7.5 || (g.state !== 'stare' && g.state !== 'come')) return false; const s = P.speed, dx = g.pos.x - P.pos.x, dz = g.pos.z - P.pos.z, ux = P.vel.x / s, uz = P.vel.z / s, along = dx * ux + dz * uz, side = dx * -uz + dz * ux; if (along < 0 || along > 2.4 + s * 0.24 || Math.abs(side) > 2.4) return false;
    if (!G.rng.chance([1, 0.75, 0.5, 0.3][Math.min(3, g.hops || 0)])) { g.hops = 9; return false; } g.hops = (g.hops || 0) + 1; const d = side >= 0 ? 1 : -1; g.hopX = -uz * d * 5.6; g.hopZ = ux * d * 5.6; g.vy = 6.4; g.intangible = true; honk(1); fluff(9); go('hop'); return true;
  }

  // ---------- thinking ----------
  const act = {
    land(dt) { const d = flyTo(g.spot.x, ground(g.spot.x, g.spot.z), g.spot.z, clamp(flatTo({ pos: g.spot }) * 0.9, 4, 15), 5, dt); if (d < 1.4 || g.t > 6) { g.pos.y = ground(g.pos.x, g.pos.z); fluff(8); go(g.ally ? 'heel' : 'stare', 2.4); } return ['fly', 13]; },
    stare(dt) { face(P, 5, dt); walk(0, dt); if (g.t > g.wait) { honk(0.5); go('come'); } return ['stand']; },
    come(dt) {
      const man = human(8.5); if (man && flatTo(man) < flatTo(P)) { g.prey = man; go('cock', 0.6); return ['hiss']; } const d = flatTo(P); face(P, 4, dt); const run = d > 17 || g.mad > 0.85; walk(d > 3.4 ? (run ? 7.4 : lerp(1.5, 2.6, g.mad)) : 0, dt); if (g.t % 2.6 < dt) (g.t > 1 ? E.emit('goose:hiss', { x: g.pos.x, y: g.pos.y + 0.6, z: g.pos.z }) : 0); if (d > 70) return go('leave'), ['run'];
      if (d < 7 && (g.t > 1.2 || d < 4.5)) { g.prey = P; go('cock', lerp(1.05, 0.7, g.mad)); } return [run && d > 5 ? 'run' : 'hiss'];
    },
    hop(dt) { g.vy -= 15 * dt; g.pos.x += g.hopX * dt; g.pos.z += g.hopZ * dt; const y = ground(g.pos.x, g.pos.z); g.pos.y = Math.max(y, g.pos.y + g.vy * dt); face(P, 9, dt); if (g.t > 0.5) g.intangible = false; if (g.pos.y <= y && g.vy < 0) { g.intangible = false; g.speed = 0; g.prey = P; go('cock', 0.55); } return ['fly', 0]; },
    cock(dt) { const a = g.prey; if (!a || a.removed || a.launchedAt || !a.alive) return go(g.ally ? 'heel' : 'come'), ['hiss']; face(a, 9, dt); walk(0, dt); g.aiming = a === P ? clamp(g.t / g.wait, 0.05, 1) : 0; if (g.t > g.wait) { honk(1); g.speed = 9; g.vy = 3.4; go('dive'); } return ['cock']; },
    dive(dt) {
      const a = g.prey; if (!a || a.removed || a.launchedAt || !a.alive) return go(g.ally ? 'heel' : 'come'), ['fly']; const t = head(a); const tx = t.x, ty = t.y - 0.35, tz = t.z; flyTo(tx, ty, tz, 14.5, a === P ? 5.5 : 9, dt); g.aiming = a === P ? 1 : 0; const near = Math.hypot(tx - g.pos.x, ty - g.pos.y, tz - g.pos.z);
      if (a !== P) { if (flatTo(a) < 0.9 || (g.t > 1.6 && flatTo(a) < 2.5)) { strikeMan(a); g.vy = 4; go(g.ally ? 'heel' : 'come'); g.rest = G.rng.range(13, 20); } else if (g.t > 3) go(g.ally ? 'heel' : 'come'); return ['fly', 12]; }
      if (near < 1.15 && !P.locked && P.alive) { go('latch', 1.15); P.hurt(6 + 3 * g.mad, { from: g.pos, by: g, kind: 'peck' }); fluff(18, P.eye, 0); } else if (g.t > 1.15) { g.prey = null; go('miss', 1.5); } return ['fly', 14];
    },
    // wings in your eyes. Any swipe gets it off (combat treats it as a very close target)
    latch(dt) { const w = Math.sin(g.t * 23), k = 1.2, sx = 0.1 * Math.sin(g.t * 9); g.pos.set(P.eye.x + P.fwd.x * k - P.fwd.z * sx, P.eye.y + P.fwd.y * k - 0.92 + 0.03 * w, P.eye.z + P.fwd.z * k + P.fwd.x * sx); g.yaw = P.yaw + Math.PI + 0.25 * Math.sin(g.t * 7); g.speed = 0; if ((g.peck = (g.peck || 0) - dt) <= 0) { g.peck = 0.17; P.recoil(-0.035, (Math.random() - 0.5) * 0.09); P.addShake(0.35, 0.16); fluff(3, P.eye, -0.2); } if (g.t > g.wait || !P.alive) { P.alive ? rob() : go('leave'); g.speed = 6; g.vy = 1; } return ['latch']; },
    miss(dt) { walk(damp(g.speed, 0, 3, dt), dt); return g.t > g.wait ? (go('come'), ['stand']) : ['hiss']; },
    flee(dt) { const d = flatTo(P); g.known = G.time + 2; if (g.t > KEEP || d > 120) { tell('gone', g.item); E.emit('goose:gone', { item: g.item }); go('leave'); return ['run']; } const taunt = d > 15 && g.t % 6 > 4.7; if (taunt) { face(P, 9, dt); walk(0, dt); if (!g.jeer) { g.jeer = true; honk(0.6); } return ['stand']; } g.jeer = false; escape(dt); walk(FLEE * (d < 9 ? HOP : 0.86), dt); return ['run']; },
    strut(dt) { face(P, 3, dt); walk(0, dt); if (g.t > 2.2) go('leave'); return ['stand']; },
    thrown() { const b = g.body, up = v.set(0, 1, 0); b.pose(g.model.group); up.applyQuaternion(g.model.group.quaternion); g.pos.set(b.com.x, b.com.y - 0.3, b.com.z); g.model.group.position.set(b.com.x - up.x * 0.47, b.com.y - up.y * 0.47, b.com.z - up.z * 0.47); if ((g.trail = (g.trail || 0) - G.dt) <= 0) { g.trail = 0.07; fluff(1, b.com, 0); } if (g.launched?.done) { G.physics.remove(b); g.body = null; g.launchedAt = 0; g.yaw = yawTo(g.pos.x, g.pos.z, P.pos.x, P.pos.z); g.pos.y = ground(g.pos.x, g.pos.z); go('collect', 1.7); } return ['tumble']; },
    collect(dt) { walk(0, dt); face(P, 2, dt); if (g.t > g.wait) { honk(1); if (g.hits > 1 || g.justice) { win(); go('leave'); } else go('come'); } return ['hiss']; },
    leave(dt) { const a = g.exit ??= yawTo(P.pos.x, P.pos.z, g.pos.x, g.pos.z) + G.rng.range(-0.5, 0.5); flyTo(g.pos.x + fwdX(a) * 30, g.pos.y + 14, g.pos.z + fwdZ(a) * 30, 15, 3, dt); if (g.t > 1 && g.t < 1 + dt) honk(); if (g.t > 7) G.removeActor(g); return ['fly', 14]; },
    // on your side
    heel(dt) { const d = flatTo(P); if ((g.rest -= dt) < 0) { const man = human(46, (h) => h.detect > 0.35 || h.aiming > 0 || flatTo(h) < 22); if (man) { g.prey = man; honk(1); g.speed = 8; g.vy = 6; go('dive'); return ['fly', 12]; } g.rest = 3; } if (d > 26) { const a = P.yaw + 0.5; flyTo(P.pos.x + fwdX(a) * 6, P.pos.y + 3.5, P.pos.z + fwdZ(a) * 6, 15 + d * 0.2, 4, dt); return ['fly', 12]; } const air = g.pos.y - ground(g.pos.x, g.pos.z) > 0.5; if (air) { flyTo(g.pos.x + fwdX(g.yaw) * 6, ground(g.pos.x, g.pos.z), g.pos.z + fwdZ(g.yaw) * 6, 6, 2, dt); return ['fly', 8]; } if (d > 5.5) { face(P, 4, dt); walk(d > 11 ? 7.6 : 3, dt); return [g.speed > 4 ? 'run' : 'walk']; } walk(0, dt); return ['stand']; },
  };
  /** You held your ground. Three of these and it changes sides. */
  function win() { const d = diary(); d.wins++; pr.addXP(60, 'Outlasted the goose'); E.emit('goose:beaten', { wins: d.wins }); if (d.wins >= 3 && !d.ally) { d.ally = true; G.toast('The goose is on your side now', { hold: 5, kind: 'unlock' }); tell('ally', null, { delay: 2.5, hold: 5 }); E.emit('goose:ally'); } }

  function update(dt) {
    g.t += dt; sidestep(); const me = g, fly = act[g.state](dt); if (g !== me) return; const [action] = fly || ['stand'], m = g.model; if (g.state !== 'thrown') { m.group.position.copy(g.pos); m.group.rotation.set(0, g.yaw, 0); if (action === 'fly') { m.group.rotation.x = clamp(g.vy * 0.05, -0.5, 0.5); } }
    g.honk = Math.max(0, (g.honk || 0) - dt * 3.2); const e = yawTo(g.pos.x, g.pos.z, P.pos.x, P.pos.z); m.update(dt, { action, speed: action === 'fly' ? 0 : g.speed, mad: g.mad, honk: g.honk, look: { yaw: clamp(wrapPi(e - g.yaw), -1.5, 1.5) + (g.state === 'stare' ? 0.75 * Math.sign(Math.sin(g.t * 1.6)) : 0), pitch: g.state === 'stare' || g.state === 'come' ? 0.25 : 0 } });
  }
  return api;
}
