// What every moose that is not you shares: a heavy body that turns with a radius, goes round trees, wades, swims, and tells its model what it is doing.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, wrapPi, yawTo } from '../../core/math.js';

const RAY = { r: 0.5, skip: (it) => it.kind === 'tree' && it.r < 0.08 };     // saplings do not stop a moose
const TURNS = [0.4, 0.85, 1.35, 2.0];                                         // detours to try, in radians, either side
let count = 0;
export const SLEEP = 330;                                                     // metres from the camera at which a model is switched off

export function makeBody(G, kind, def, x, z, { scale = 1, radius = 0.9, draft = 1.42, agility = 2.4, antlers = null, coat = null } = {}) {
  const a = {
    no: ++count, kind, def, name: def.name, faction: 'moose', alive: true, launchable: false, massK: 4, radius, scale, agility, draft: draft * scale, scentY: 1.3 * scale, known: 0,
    pos: new THREE.Vector3(x, G.terrain.heightAt(x, z), z), yaw: G.rng.range(-Math.PI, Math.PI), speed: 0, turn: 0,
    state: '', t: 0, dur: 0,                                                  // what the brain is doing, for how long already, and how long it meant to
    act: 'idle', look: null, alert: 0, push: 0, nod: 0, tilt: 0, rock: 0,     // what the model should show. act 'go' picks walk or run from the speed; rock lifts the whole front end while antlers are locked
    headYaw: 0, headPitch: 0, roll: 0, dip: 0, swimming: false, lift: 0, bump: null, kx: 0, kz: 0,
    avoid: 0, side: G.rng.sign(), probeT: 0, stuck: 0, detour: 0, detourT: 0, stride: 0, idle: 0, lag: 0, far: 0, shown: true,
    show: { speed: 0, turn: 0, action: 'idle', t: 0, headYaw: 0, headPitch: 0, alert: 0, push: 0 },
  };
  a.model = G.creatures.spawn(kind, { scale, antlers, coat });
  a.dispose = () => a.model.dispose();
  /** Change state. secs = how long the brain intends to stay. */
  a.set = (state, secs = 0) => { a.state = state; a.t = 0; a.dur = secs; a.beat = 0; };
  a.model.group.position.copy(a.pos);
  return a;
}

/** How far a heading is clear, up to L metres: trunks, walls, water deeper than `wade`, cliffs, the edge of the world. */
function clear(G, a, yaw, L, wade) {
  const T = G.terrain, p = a.pos, fx = fwdX(yaw), fz = fwdZ(yaw); RAY.r = a.radius * 0.62;
  const hit = G.colliders.raycast(p.x, p.y + 1, p.z, fx, 0, fz, L, RAY); let d = hit ? hit.t : L;
  const here = T.waterDepthAt(p.x, p.z);
  for (let s = L / 2; s <= L && s < d + 0.01; s += L / 2) {
    const x = p.x + fx * s, z = p.z + fz * s, w = T.waterDepthAt(x, z);
    if ((w > wade && w > here) || x * x + z * z > 449 * 449 || T.heightAt(x, z) - p.y > s * 1.05) { d = Math.min(d, s * 0.5); break; }
  }
  return d;
}

/** Turn toward a heading at up to `rate` rad/s. */
export function turnTo(a, yaw, rate, dt) { a.turn = damp(a.turn, clamp(wrapPi(yaw - a.yaw) * 4.5, -rate, rate), 11, dt); a.yaw = wrapPi(a.yaw + a.turn * dt); }

const CALM = {};
/**
 * Go toward (x, z). Returns the distance left. o: {wade: depth it will enter, arrive: slow down at the end, accel, turn: rad/s, near: stop within}
 * Looks for a way round about seven times a second.
 */
export function travel(G, a, dt, x, z, speed, o = CALM) {
  const p = a.pos, d = Math.hypot(x - p.x, z - p.z), want = yawTo(p.x, p.z, x, z), near = o.near ?? 0.8;
  if (d < near) { stand(G, a, dt); return d; }
  if ((a.detourT -= dt) <= 0) a.detour = 0;
  if ((a.probeT -= dt) <= 0) {
    a.probeT = 0.13 + G.rng.next() * 0.05; a.avoid = 0; const L = Math.min(clamp(speed * 0.85, 2.4, 7.5), d), wade = o.wade ?? 0.8, h = want + a.detour;
    if (a.far < 190 && clear(G, a, h, L, wade) < L) {
      let best = -1; for (const k of TURNS) { for (const s of [a.side, -a.side]) { const f = clear(G, a, h + k * s, L, wade) / L - k * 0.16; if (f > best) { best = f; a.avoid = k * s; } } if (best > 0.98 - k * 0.16) break; }
      a.side = Math.sign(a.avoid) || a.side;
    }
  }
  const head = want + a.detour + a.avoid, off = Math.abs(wrapPi(head - a.yaw));
  turnTo(a, head, o.turn ?? a.agility / (1 + Math.abs(a.speed) * 0.07), dt);
  let v = speed * (off > 1.4 ? 0.22 : off > 0.7 ? 0.6 : 1); if (o.arrive !== false) v = Math.min(v, 0.5 + (d - near) * 1.1); if (a.swimming) v = Math.min(v, o.swim ?? 3);
  a.speed += clamp(v - a.speed, -10 * dt, (o.accel ?? 4) * dt); a.act = 'go';
  const x0 = p.x, z0 = p.z; step(G, a, dt);
  // walking on the spot against something: take a detour
  if (speed > 1 && a.speed > 0.6) { a.stuck = Math.max(0, a.stuck + (Math.hypot(p.x - x0, p.z - z0) < a.speed * dt * 0.35 ? dt : -dt)); if (a.stuck > 0.6) { a.stuck = 0; a.side *= -1; a.detour = a.side * G.rng.range(1.0, 1.9); a.detourT = 0.9; a.probeT = 0; } }
  return d;
}

/** Stay put (coming to a halt first), optionally turning to face a heading. */
export function stand(G, a, dt, yaw, rate = 1.5) {
  a.speed += clamp(-a.speed, -9 * dt, 9 * dt); if (yaw === undefined) a.turn = damp(a.turn, 0, 10, dt); else turnTo(a, yaw, rate, dt);
  step(G, a, dt);
}

/** Straight ahead at whatever speed it has, sliding if shoved, out of trunks and with its feet on the ground (or afloat). */
export function step(G, a, dt) {
  const p = a.pos, T = G.terrain; p.x += (fwdX(a.yaw) * a.speed + a.kx) * dt; p.z += (fwdZ(a.yaw) * a.speed + a.kz) * dt;
  if (a.kx || a.kz) { const k = Math.exp(-4.2 * dt); a.kx = Math.abs(a.kx) < 0.05 ? 0 : a.kx * k; a.kz = Math.abs(a.kz) < 0.05 ? 0 : a.kz * k; }
  a.bump = a.far < 190 && (a.speed || a.kx || a.kz) ? G.colliders.resolve(p, a.radius * 0.72) : null;
  const r2 = p.x * p.x + p.z * p.z; if (r2 > 451 * 451) { const k = 451 / Math.sqrt(r2); p.x *= k; p.z *= k; }
  ground(G, a, dt);
}
export function ground(G, a, dt) {
  const p = a.pos, T = G.terrain, g = T.heightAt(p.x, p.z), afloat = T.waterHeightAt(p.x, p.z) - a.draft; a.swimming = afloat > g; const floor = a.swimming ? afloat : g;
  p.y = Math.abs(p.y - floor) > 1.5 ? floor : Math.max(floor - 0.25, damp(p.y, floor, floor > p.y ? 26 : 16, dt));
}

/** Tell the model. Far away it is animated less often, very far it is hidden. */
export function show(G, a, dt) {
  const vis = a.far < SLEEP; if (vis !== a.shown) { a.shown = vis; a.model.setVisible?.(vis); } if (!vis || G.noRender) return;
  const s = a.show, p = a.pos, g = a.model.group; let hy = 0, hp = a.nod;
  if (a.look) { const d = Math.hypot(a.look.x - p.x, a.look.z - p.z); if (d > 0.3) { hy = clamp(wrapPi(yawTo(p.x, p.z, a.look.x, a.look.z) - a.yaw), -1.25, 1.25); if (a.look.y !== undefined) hp += clamp(Math.atan2(a.look.y - (p.y + 1.75 * a.scale), d), -0.5, 0.5); } }
  a.headYaw = damp(a.headYaw, hy, 5, dt); a.headPitch = damp(a.headPitch, hp, 6, dt);
  a.roll = damp(a.roll, a.tilt, 9, dt); a.dip = damp(a.dip, a.state === 'lock' || a.state === 'flight' ? a.rock : 0, 11, dt); g.position.copy(p); g.position.y += a.lift; g.rotation.set(a.dip, a.yaw, a.roll, 'YXZ');       // the model leans into slopes by itself
  a.lag += dt; if (a.far > 90 && (G.frame + a.no) % (a.far > 180 ? 5 : 2)) return;
  const v = Math.abs(a.speed); s.speed = v; s.turn = a.turn; s.t = a.t * (a.haste || 1); s.k = a.k; s.shut = a.shut || 0; s.peek = a.peek || 0; s.glance = a.glance || 0; s.headYaw = a.headYaw; s.headPitch = a.headPitch; s.alert = a.alert; s.push = a.push;
  s.action = a.swimming ? 'swim' : a.act !== 'go' ? a.act : v > 6 ? 'run' : v > 0.15 ? 'walk' : 'idle';
  a.model.update(a.lag, s); a.lag = 0;
}

/** Two moose cannot stand in the same place. Pushes you out of his ribs; give = how much of it he does himself. */
export function elbow(G, a, give = 0.4) {
  const P = G.player; if (a.far > 6 || P.locked?.move || Math.abs(P.pos.y - a.pos.y) > 2.2) return false; const fx = fwdX(a.yaw), fz = fwdZ(a.yaw), dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z;
  const s = clamp(dx * fx + dz * fz, -1.15 * a.scale, 1.5 * a.scale), ox = dx - fx * s, oz = dz - fz * s, d = Math.hypot(ox, oz), r = 0.48 * a.scale + 0.5; if (d >= r) return false;
  const nx = d > 1e-3 ? ox / d : -fz, nz = d > 1e-3 ? oz / d : fx, push = r - d; P.pos.x += nx * push * (1 - give); P.pos.z += nz * push * (1 - give); a.pos.x -= nx * push * give; a.pos.z -= nz * push * give; return true;
}

/** Distance to the camera, and how much time to simulate now. Actors nobody can see think a few times a second. 0 = skip this step. */
export function pace(G, a, dt) {
  const c = G.camera.position; a.far = Math.hypot(a.pos.x - c.x, a.pos.z - c.z); a.idle += dt;
  if (a.idle < (a.busy || a.far < 80 ? 0 : a.far < 170 ? 0.05 : a.far < SLEEP ? 0.14 : 0.45)) return 0;
  const d = a.idle; a.idle = 0; return d;
}

export const dist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
export const heading = (a, b) => yawTo(a.pos.x, a.pos.z, b.pos.x, b.pos.z);
/** 0 = dead ahead of a, pi = right behind it. */
export const bearing = (a, b) => Math.abs(wrapPi(heading(a, b) - a.yaw));
