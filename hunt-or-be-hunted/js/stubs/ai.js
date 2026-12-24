// Simple stand-in brains so the game runs before (or without) the real AI modules. Same API as ai/hunters.js, ai/moose.js, ai/predators.js.
import * as THREE from 'three';
import { sightLine } from '../core/colliders.js';
import { clamp, dist2, yawTo, dampAngle, fwdX, fwdZ, wrapPi } from '../core/math.js';

export function hunters(G) {
  const list = [];
  const api = {
    list,
    /** Put a hunter in the world. def from content/hunters.js. opts: {x,z,yaw,squad,activity,unaware,injuries,returning} -> actor */
    spawn(def, o = {}) {
      const a = { kind: 'hunter', def, name: o.name || def.name, faction: 'human', launchable: true, alive: true, radius: 0.38, pos: new THREE.Vector3(o.x, G.terrain.heightAt(o.x, o.z), o.z), yaw: o.yaw ?? 0, hp: def.hp || 1, massK: def.massK || 1, unaware: true, detect: 0, state: o.activity ? 'busy' : 'walk', t: 0, aim: 0, goal: null, squad: o.squad ?? 0, scent: { kind: 'human', lines: def.scent } };
      a.model = G.humans.spawn({ ...def.outfit, scale: def.scale, armed: def.weapon !== 'none', weapon: def.weapon, injuries: o.injuries, seed: list.length + 1 }); a.model.group.position.copy(a.pos);
      a.onHit = (h) => { a.hp--; if (a.hp > 0 && h.kind !== 'body') { a.state = 'walk'; a.detect = 1; return { absorb: true }; } a.alive = false; a.state = 'launched'; G.events.emit('hunter:down', { hunter: a, hit: h }); G.say(a, G.rng.pick(def.barks.launched), { kind: 'scream' }); return { launch: true }; };
      a.dispose = () => { a.model.dispose(); const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };
      a.update = (dt) => {
        a.t += dt; const P = G.player, m = a.model; if (!a.alive) { m.update(dt, {}); if (a.body?.settled && (a.rest = (a.rest || 0) + dt) > 6) G.removeActor(a); return; }
        const d = dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z), ang = Math.abs(wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw)); const see = d < 95 && ang < 1.1 ? sightLine(G, a.pos.x, a.pos.y + 1.65, a.pos.z, P.eye.x, P.eye.y - 0.4, P.eye.z) * P.visibility * clamp(1.6 - d / 70, 0.1, 1.5) : 0, hear = P.noise > 0.3 && d < 26 * P.noise ? 0.8 : 0; const was = a.detect; a.detect = clamp(a.detect + (see + hear > 0.04 ? (see + hear) * 0.9 : -0.12) * dt); a.unaware = a.detect < 0.5; if (was < 0.5 && a.detect >= 0.5 && def.barks.alert.length) { G.events.emit('hunter:alert', { hunter: a }); G.say(a, G.rng.pick(def.barks.alert)); }
        let speed = 0, action = 'idle'; if (a.detect > 0.5 && def.weapon !== 'none') { a.yaw = dampAngle(a.yaw, yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z), 5, dt); if (see > 0.03) { a.aim += dt * (0.35 + def.skill * 0.5); action = 'aim'; } else { a.aim = Math.max(0, a.aim - dt * 0.4); speed = 1.7; action = 'walk'; } if (a.aim >= 1) { a.aim = -0.7; const from = m.muzzle(new THREE.Vector3()), to = new THREE.Vector3(P.pos.x + P.vel.x * d / 230, P.pos.y + 1.5, P.pos.z + P.vel.z * d / 230).sub(from).normalize(); G.combat.fire({ from, dir: to, dmg: def.dmg, by: a, spread: 0.012 + (1 - def.skill) * 0.035 + P.speed * 0.0016 }); G.events.emit('hunter:shoot', { hunter: a }); if (G.rng.chance(0.4) && def.barks.shoot.length) G.say(a, G.rng.pick(def.barks.shoot)); } }
        else if (a.state === 'walk' && a.goal) { const gd = dist2(a.pos.x, a.pos.z, a.goal.x, a.goal.z); if (gd > 4) { a.yaw = dampAngle(a.yaw, yawTo(a.pos.x, a.pos.z, a.goal.x, a.goal.z), 3, dt); speed = 1.6; action = 'walk'; } }
        a.pos.x += fwdX(a.yaw) * speed * dt; a.pos.z += fwdZ(a.yaw) * speed * dt; G.colliders.resolve(a.pos, a.radius); a.pos.y = G.terrain.heightAt(a.pos.x, a.pos.z); a.aiming = a.aim > 0 && a.detect > 0.5 ? a.aim : 0; m.group.position.copy(a.pos); m.group.rotation.y = a.yaw; m.update(dt, { speed, action, t: a.t }); m.group.updateMatrixWorld();
      };
      list.push(a); return G.addActor(a);
    },
    /** Tell a hunter roughly where the moose is. */
    hint(a, x, z) { a.goal = { x, z }; }, update() {}, clear() { for (const a of list.slice()) G.removeActor(a); },
  };
  return api;
}
export function moose(G) {
  const make = (kind, o) => { const a = { kind, name: o.name, def: o, faction: 'moose', alive: true, radius: kind === 'calf' ? 0.45 : 0.9, pos: new THREE.Vector3(o.x, G.terrain.heightAt(o.x, o.z), o.z), yaw: o.yaw ?? Math.random() * 6, state: 'graze', t: 0, scent: { kind: kind === 'bull' ? 'rival' : 'cow', lines: o.scent || ['Pondweed.', 'Confidence.'] } }; a.model = G.creatures.spawn(kind, { scale: o.scale, antlers: o.antlers, coat: o.coat }); a.dispose = () => a.model.dispose(); a.update = (dt) => { a.t += dt; let sp = 0; if (a.follow) { const d = dist2(a.pos.x, a.pos.z, G.player.pos.x, G.player.pos.z); if (d > 7) { a.yaw = dampAngle(a.yaw, yawTo(a.pos.x, a.pos.z, G.player.pos.x, G.player.pos.z), 3, dt); sp = Math.min(9, d * 0.6); } } a.pos.x += fwdX(a.yaw) * sp * dt; a.pos.z += fwdZ(a.yaw) * sp * dt; G.colliders.resolve(a.pos, a.radius); a.pos.y = Math.max(G.terrain.heightAt(a.pos.x, a.pos.z), -1.5); a.model.group.position.copy(a.pos); a.model.group.rotation.y = a.yaw; a.model.update(dt, { speed: sp, action: sp ? 'walk' : a.state, t: a.t }); }; return G.addActor(a); };
  return {
    spawnRival(def, x, z) { const a = make('bull', { ...def, x, z, scale: 0.85 + def.mass / 2600, antlers: { size: def.size, points: def.points, seed: def.t } }); a.rival = def; a.onHit = () => { a.hp = (a.hp ?? def.level + 1) - 1; if (a.hp <= 0) { a.alive = false; G.events.emit('fight:win', { rival: a }); G.removeActor(a); } return { absorb: a.hp > 0, launch: false }; }; return a; },
    spawnCow(def, x, z) { const a = make('cow', { ...def, x, z }); a.cow = def; G.interact.add((a.inter = { at: a.pos, r: 4, label: 'Introduce yourself', hold: 1, can: () => !a.follow, done: () => { a.follow = true; G.events.emit('family:join', { cow: a }); } })); return a; },
    spawnCalf(def, x, z) { const a = make('calf', { ...def, x, z }); a.calf = def; a.follow = true; return a; },
    update() {}, clear() { for (const a of G.actors.slice()) if (['bull', 'cow', 'calf'].includes(a.kind)) G.removeActor(a); },
  };
}
export function predators(G) { return { spawnWolves(n, x, z, target) { return []; }, spawnBear(x, z, target) { return null; }, update() {}, clear() {} }; }
/** The goose: arrive() brings it in once. */
export function goose(G) { return { actor: null, arrive() { return null; } }; }
export function audio(G) { return { play() {}, music() {}, update() {}, resume() {}, setVolumes() {} }; }
/** Ambient animals with no gameplay weight: loons, ducks, jays, squirrels, dragonflies, distant geese. */
export function wildlife(G) { return { update() {} }; }
/** Trophies: things worth bragging about. list [{id,name,desc,hidden,got,when}]; emits 'trophy' {t}. */
export function trophies(G) { return { list: [], update() {} }; }
