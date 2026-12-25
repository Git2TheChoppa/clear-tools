// A bull in the air. Gives a moose model what a person's model has: ragdoll({vel, onContact}) -> a flying body, so that G.combat.launch, the distance
// card, the trail camera, bowling and everybody who watches flights treat him like anybody else you send home.
// He is thrown by physics, but how he turns and how he comes down is staged: every bull has one way of flying, and it always ends the way it should.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, smooth, wrapPi, yawTo } from '../../core/math.js';

const G9 = 9.81, HALF = 0.42, LOW = 0.45, HIGH = 1.98, FORE = -1.35, AFT = 1.05, MID = (LOW + HIGH) / 2, H = 1 / 120;    // the box that lands, in metres of a moose of scale 1
const CORNERS = []; for (const y of [LOW, HIGH]) for (const z of [FORE, AFT]) for (const x of [-HALF, HALF]) CORNERS.push(new THREE.Vector3(x, y - MID, z));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), QS = new THREE.Quaternion();

/** roll: turns about his long axis, flip: head over heels, nose: how far he tips onto his face, end: how he comes to rest, slide: how the ground holds him,
 *  bounce: how fast he leaves the ground again, air and lie: what he looks like on the way and afterwards. */
export const FLIGHTS = {
  1: { roll: 0.5, end: 'back', bounce: 2.6, air: 'hide', lie: 'hiding' },
  2: { roll: 0, nose: 0.62, end: 'nose', bounce: 1.4, air: 'mirror', lie: 'plough' },
  3: { roll: 0.5, end: 'back', bounce: 0, air: 'leaf', lie: 'flat' },
  4: { roll: 0, end: 'feet', bounce: 0, air: 'statue', lie: 'statue' },
  5: { roll: 0.5, flip: 1, end: 'back', bounce: 2.8, air: 'tumble', lie: 'flat' },
  6: { roll: 0.5, end: 'back', bounce: 2, air: 'paddle', lie: 'flat' },
  7: { roll: 0, end: 'sit', bounce: 0, air: 'puff', lie: 'puff' },
};

/** Looks to the rest of the game like the bodies in world/physics.js. */
class Flight {
  constructor(G, a, how, vel, onContact) {
    const g = a.model.group; Object.assign(this, { G, a, how, onContact, kind: 'moose', n: 8, p: new Float64Array(24), o: new Float64Array(24), r: new Float32Array(8).fill(0.18 * a.scale), age: 0, acc: 0, settled: false, airborne: true, inWater: 0, stuck: null, touches: 0, downT: 0, roll: 0, flip: 0, nose: 0, onto: null, still: 0 });
    this.com = { x: a.pos.x, y: a.pos.y + a.lift + MID * a.scale, z: a.pos.z }; this.vel = { ...vel }; this.speed = Math.hypot(vel.x, vel.y, vel.z); this.maxY = this.com.y; this.yaw = a.yaw; const h = Math.hypot(vel.x, vel.z); this.face = h > 0.5 ? Math.atan2(vel.x, vel.z) : a.yaw; this.q = g.quaternion.clone(); this.tilt = new THREE.Quaternion(); this.turned(); this.corners();
  }
  setVelocity(x, y, z) { this.vel.x = x; this.vel.y = y; this.vel.z = z; this.speed = Math.hypot(x, y, z); this.settled = false; }
  /** The second click: a bit more of everything. Only while he is still up there. */
  push(x, y, z) { if (this.touches) return; this.vel.x += x; this.vel.y += y; this.vel.z += z; this.speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z); }
  point(i, out = {}) { out.x = this.p[i * 3]; out.y = this.p[i * 3 + 1]; out.z = this.p[i * 3 + 2]; return out; }
  /** Orientation from heading, slope of the ground he lies on, and how far he has turned. */
  turned() { this.q.setFromAxisAngle(Y, this.yaw).premultiply(this.tilt); if (this.flip || this.nose) this.q.multiply(QS.setFromAxisAngle(X, this.flip - this.nose)); if (this.roll) this.q.multiply(QS.setFromAxisAngle(Z, this.roll)); }
  corners() { const s = this.a.scale, { p, o, com, vel } = this; CORNERS.forEach((c, i) => { V.copy(c).multiplyScalar(s).applyQuaternion(this.q); p[i * 3] = com.x + V.x; p[i * 3 + 1] = com.y + V.y; p[i * 3 + 2] = com.z + V.z; o[i * 3] = p[i * 3] - vel.x * H; o[i * 3 + 1] = p[i * 3 + 1] - vel.y * H; o[i * 3 + 2] = p[i * 3 + 2] - vel.z * H; }); }
  /** How far the lowest part of him is below his middle. */
  under() { let low = 0; const s = this.a.scale; for (const c of CORNERS) low = Math.min(low, V.copy(c).multiplyScalar(s).applyQuaternion(this.q).y); return -low; }
  /** What holds him here: the ground, or the top of something he is above. */
  floor() {
    const { G, com } = this; let y = G.terrain.heightAt(com.x, com.z); this.onto = null; for (const it of this.near) { if (it.soft || it.kind === 'tree') continue; const top = it.y + it.h; if (top < y || com.y < top - 0.2) continue; const dx = com.x - it.x, dz = com.z - it.z; if (it.shape === 'cyl' ? Math.hypot(dx, dz) < it.r + 0.2 : Math.abs(dx * it.c - dz * it.s) < it.hx + 0.2 && Math.abs(dx * it.s + dz * it.c) < it.hz + 0.2) { y = top; this.onto = it; } } return y;
  }
  update(dt) { if (this.settled) return; this.acc = Math.min(this.acc + dt, 0.12); while (this.acc >= H && !this.settled) { this.acc -= H; this.step(H); } this.turned(); this.corners(); }
  step(h) {
    const { G, a, vel, com, how } = this, T = G.terrain, s = a.scale; this.age += h; if (!this.near || (this.age * 120 | 0) % 6 === 0) this.near = G.colliders.query(com.x, com.z, 3.4, this.near?.fill && (this.near.length = 0, this.near) || []);
    this.yaw = wrapPi(this.yaw + wrapPi(this.face - this.yaw) * (1 - Math.exp(-9 * h)));                       // he looks at whoever did this
    if (!this.touches) {
      const wl = T.waterHeightAt(com.x, com.z), base = Math.max(this.floor(), wl > -1e8 && wl - T.heightAt(com.x, com.z) > 1 ? wl - 0.4 : -1e9), rest = (how.end === 'back' ? HIGH - MID : MID) * s, up = com.y - rest - base, left = Math.max(0.06, (vel.y + Math.sqrt(Math.max(0, vel.y * vel.y + 2 * G9 * up))) / G9);
      const go = (from, to) => from + (to - from) * Math.min(1, h / left); this.roll = go(this.roll, (how.roll || 0) * Math.PI * 2 * this.side); this.flip = go(this.flip, (how.flip || 0) * Math.PI * 2); this.nose = go(this.nose, how.nose || 0);
      vel.y -= G9 * h; com.x += vel.x * h; com.y += vel.y * h; com.z += vel.z * h; this.rim(); this.trunks(); if (vel.y < 0 && com.y - rest < base + 0.02) this.land(base, rest, wl);
    } else if (this.inWater) {                                                                                 // down, a moment of nothing, and up again
      this.downT += h; const wl = T.waterHeightAt(com.x, com.z), t = this.downT, k = Math.exp(-3.2 * h); vel.x *= k; vel.z *= k; com.x += vel.x * h; com.z += vel.z * h; com.y = damp(com.y, wl + (t < 1.1 ? -1.5 : -0.15) * s, t < 1.1 ? 5 : 3, h); if (t > 2.4) this.done();
    } else {
      this.downT += h; this.nose = damp(this.nose, 0, 16, h); if (vel.y > 0 || this.airborne) { vel.y -= G9 * h; com.y += vel.y * h; } com.x += vel.x * h; com.z += vel.z * h; this.rim(); this.trunks(); const y = this.floor() + this.rest; T.normalAt(com.x, com.z, N); if (this.onto) N.set(0, 1, 0); if (how.end !== 'feet') this.tilt.slerp(QS.setFromUnitVectors(Y, N), 1 - Math.exp(-14 * h));
      if (com.y <= y + 0.01) { if (this.airborne && this.touches === 1) { this.touches = 2; this.onContact?.('ground', -vel.y + 2.3, this.onto, this); } com.y = this.airborne ? y : damp(com.y, y, 30, h); vel.y = 0; this.airborne = false; } else if (com.y > y + 0.35) this.airborne = true; else if (!this.airborne) com.y = damp(com.y, y, 26, h);
      if (!this.airborne) { const v = Math.hypot(vel.x, vel.z), stop = (how.end === 'sit' || how.end === 'feet' ? 40 : 7.5) * h, k = v > stop ? (v - stop) / v : 0; vel.x *= k; vel.z *= k; if (v < 0.2) this.still += h; } if ((this.still > 0.1 && !this.airborne) || this.downT > 1.9) this.done();
    }
    this.speed = Math.hypot(vel.x, vel.y, vel.z); if (com.y > this.maxY) this.maxY = com.y;
  }
  /** The ground, for the first time. */
  land(base, rest, wl) {
    const { how, vel, com } = this, hit = -vel.y; this.rest = rest; this.touches = 1; this.roll = (how.roll || 0) * Math.PI * 2 * this.side; this.flip = 0; this.nose = how.nose || 0; com.y = base + rest;
    if (!this.onto && wl > -1e8 && wl - this.G.terrain.heightAt(com.x, com.z) > 1) { this.inWater = 1; this.airborne = false; vel.y = 0; this.onContact?.('water', hit, null, this); return; }
    const up = Math.min(how.bounce || 0, hit * 0.42); vel.y = up; vel.x *= up ? 0.52 : 0.6; vel.z *= up ? 0.52 : 0.6; this.airborne = up > 0.3; if (!this.airborne) { vel.y = 0; this.touches = 2; } this.onContact?.('ground', Math.max(2.5, hit), this.onto, this);
  }
  /** Not out of the valley. */
  rim() { const { com, vel } = this, d = Math.hypot(com.x, com.z); if (d < 438) return; const nx = com.x / d, nz = com.z / d, out = vel.x * nx + vel.z * nz; if (out > 0) { vel.x -= nx * out; vel.z -= nz * out; } com.x = nx * 438; com.z = nz * 438; }
  /** Young trees fall over, a thick one stops him, tents and tables are where he landed. */
  trunks() {
    const { G, com, vel, a } = this, s = a.scale; for (const it of this.near) {
      if (com.y - 0.6 * s > it.y + it.h || com.y + 0.6 * s < it.y || this.met?.has(it)) continue; const dx = com.x - it.x, dz = com.z - it.z;
      if (it.shape === 'cyl') { const d = Math.hypot(dx, dz), reach = it.r + 0.75 * s; if (d > reach) continue; if (dx * vel.x + dz * vel.z > 0 && d > it.r + 0.3) continue; }
      else if (Math.abs(dx * it.c - dz * it.s) > it.hx + 0.6 * s || Math.abs(dx * it.s + dz * it.c) > it.hz + 0.6 * s) continue;
      if (!it.soft && it.kind !== 'tree' && com.y > it.y + it.h) continue; (this.met ??= new Set()).add(it);
      if (it.kind === 'tree') { if (it.r <= 0.17 && it.ref) { const v = Math.hypot(vel.x, vel.z) || 1; G.veg.topple?.(it.ref, vel.x / v, vel.z / v, 1); vel.x *= 0.92; vel.z *= 0.92; this.onContact?.('tree', this.speed, it, this); continue; } if (it.ref) G.veg.shake?.(it.ref, 1); }
      this.onContact?.(it.kind, this.speed, it, this); if (it.soft) continue; const d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, vn = vel.x * nx + vel.z * nz; if (vn < 0) { vel.x -= 1.25 * vn * nx; vel.z -= 1.25 * vn * nz; } if (vel.y > 0) vel.y *= 0.4;
    }
  }
  done() { this.settled = true; this.airborne = false; this.vel.x = this.vel.y = this.vel.z = 0; this.speed = 0; }
}

/** Makes `a` launchable in principle. Whether he may be launched right now is the referee's decision (a.launchable). */
export function wings(G, K, a) {
  const how = FLIGHTS[a.rival?.t] || FLIGHTS[1], from = new THREE.Quaternion(), up = new THREE.Quaternion(), low = new THREE.Vector3(), show = { speed: 0, turn: 0, action: 'tumble', t: 0, k: 1, alert: 1, headYaw: 0, headPitch: 0 }, W = { body: null, t: 0, down: 0, how }; let dust = 0;
  a.model.ragdoll = ({ vel, onContact }) => { W.drop(); const b = (W.body = G.physics.add(new Flight(G, a, how, vel, onContact))); b.side = a.side || 1; b.onContact = null; b.step(H); b.onContact = onContact; W.t = W.down = dust = 0; a.lift = 0; a.set('flying', 14); return b; };
  W.drop = () => { if (W.body) { G.physics.remove(W.body); W.body = null; } };
  const ride = (b) => { const m = a.model.group; m.quaternion.copy(b.q); m.position.set(b.com.x, b.com.y, b.com.z).addScaledVector(V.copy(Y).applyQuaternion(b.q), -MID * a.scale); };
  /** In the air, and until he has stopped. Returns the body, or null when he has none. */
  W.fly = (dt) => {
    const b = W.body; if (!b) return null; W.t += dt; const c = b.com, g = G.terrain.heightAt(c.x, c.z); a.pos.set(c.x, Math.max(g, c.y - MID * a.scale), c.z); a.yaw = b.yaw; a.speed = 0; a.swimming = false; a.down = b.touches > 0;
    if (b.touches && !b.airborne && !b.inWater && b.speed > 0.8 && (dust -= dt) <= 0) { dust = 0.05; K.dust(c.x, c.z, 3 + Math.min(5, b.speed), 0.9, 1 + b.speed * 0.25); }
    if (!G.noRender && a.far < 330) { ride(b); show.t = W.t; show.action = b.touches ? how.lie : how.air; if (b.touches && !W.down) show.t = 0; if (b.touches) { W.down += dt; show.t = W.down; } a.model.update(dt, show); } else if (b.touches) W.down += dt; return b;
  };
  /** He has stopped. He keeps lying there until W.rise lifts him: remember how. */
  W.settle = () => { const b = W.body; if (!b) return; ride(b); from.copy(b.q); low.copy(a.model.group.position); a.yaw = b.yaw; a.pos.set(b.com.x, G.terrain.heightAt(b.com.x, b.com.z), b.com.z); W.wet = !!b.inWater; W.drop(); a.launchedAt = 0; a.body = null; a.down = true; };
  /** Between lying (0) and standing (1). Call after the model has been placed for standing. */
  W.rise = (k) => { if (k >= 1 || G.noRender) return; const g = a.model.group, e = smooth(0, 1, k); up.copy(g.quaternion); g.quaternion.copy(from).slerp(up, e); V.copy(g.position); g.position.copy(low).lerp(V, e); g.position.y += Math.sin(e * Math.PI) * 0.3 * a.scale; };
  return W;
}
