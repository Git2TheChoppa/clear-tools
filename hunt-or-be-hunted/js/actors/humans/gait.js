// Legs. Walking and running are driven by the distance actually covered, so feet never slide; standing people keep their feet where they are
// and take a step when their body has turned or drifted too far from them. Feet follow the slope of the ground.
import * as THREE from 'three';
import { clamp, lerp, smooth, wrapPi } from '../../core/math.js';
import { BONE as B } from './rig.js';
import { Pose } from './pose.js';
import { Fade } from './blend.js';

const TAU = Math.PI * 2, SIDES = ['L', 'R'], fract = (x) => x - Math.floor(x), ANKLE = 0.085, BALL = 0.118, HEEL = 0.045, STEP = 0.27;
const bell = (u, c, w) => { const x = (u - c) / w; return Math.exp(-x * x); };

export class Feet {
  constructor(P, phase) {
    this.P = P; this.phase = phase; this.goal = P.foot; this.mode = ''; this.fade = { L: new Fade(), R: new Fade() }; this.last = { L: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, R: { p: new THREE.Vector3(), q: new THREE.Quaternion() } };
    this.at = { L: { x: 0, z: 0, yaw: 0, t: 1, fx: 0, fz: 0, fyaw: 0 }, R: { x: 0, z: 0, yaw: 0, t: 1, fx: 0, fz: 0, fyaw: 0 } }; this.low = 0; this.wet = 0;
  }
  /** Ground under a spot given in person space, relative to the origin of the person. */
  ground(a, x, z) { if (!a.terrain) return 0; const s = a.scale, w = a.terrain.heightAt(a.x + s * (x * a.cos + z * a.sin), a.z + s * (z * a.cos - x * a.sin)); return clamp((w - a.groundY) / s, -0.4, 0.4); }
  /** a: who and where, c: channels (the hips get their bob and sway here), h: how the legs are used. */
  update(dt, a, c, h) {
    const v = Math.hypot(a.vx, a.vz), own = h.legs === 'own', moving = !own && v > (this.mode === 'go' ? 0.07 : 0.14), mode = own ? 'own' : moving ? 'go' : 'stand';
    if (mode !== this.mode) { this.swap = this.mode !== ''; if (mode === 'stand') for (const s of SIDES) this.plant(a, s, this.last[s]); this.mode = mode; }
    this.low = 0; if (mode === 'go') this.walk(dt, a, c, h, v); else if (mode === 'stand') this.stand(dt, a, c); else this.pose(a, c);
    c.hy += this.low;
  }
  /** Straight from the action's own numbers. */
  pose(a, c) { for (const s of SIDES) { const k = s === 'L' ? -1 : 1, r = this.P.rest[B['foot' + s]]; this.put(s, r.x + k * c[`f${s}x`], c[`f${s}y`], r.z + c[`f${s}z`], -k * c[`f${s}Yaw`], c[`f${s}P`], c[`f${s}K`], c.hipF ? 0 : this.ground(a, r.x, r.z + c[`f${s}z`]) * (1 - c.hipF)); } }
  plant(a, s, l) { const w = this.at[s], S = a.scale; w.x = a.x + S * (l.p.x * a.cos + l.p.z * a.sin); w.z = a.z + S * (l.p.z * a.cos - l.p.x * a.sin); const f = tv.set(0, 0, -1).applyQuaternion(l.q); w.yaw = a.yaw + Math.atan2(-f.x, -f.z); w.t = 1; }
  stand(dt, a, c) {
    const L = this.at.L, R = this.at.R; let lo = 0; for (const s of SIDES) {
      const k = s === 'L' ? -1 : 1, w = this.at[s], o = s === 'L' ? R : L, r = this.P.rest[B['foot' + s]], S = a.scale, lx = r.x + k * c[`f${s}x`], lz = r.z + c[`f${s}z`], X = a.x + S * (lx * a.cos + lz * a.sin), Z = a.z + S * (lz * a.cos - lx * a.sin), Y = a.yaw - k * c[`f${s}Yaw`], off = Math.hypot(X - w.x, Z - w.z) / S, turn = Math.abs(wrapPi(Y - w.yaw));
      if (off > 1.1 || a.snap) { w.x = X; w.z = Z; w.yaw = Y; w.t = 1; } else if (w.t >= 1 && o.t >= 0.8 && (off > 0.13 || turn > 0.45 || (off > 0.035 && a.still > 0.5 && o.t >= 1))) { w.t = 0; w.fx = w.x; w.fz = w.z; w.fyaw = w.yaw; }
      let lift = 0, tip = 0; if (w.t < 1) { w.t = Math.min(1, w.t + dt / STEP); const e = smooth(0, 1, w.t), far = Math.hypot(X - w.fx, Z - w.fz) / S; w.x = lerp(w.fx, X, e); w.z = lerp(w.fz, Z, e); w.yaw = w.fyaw + wrapPi(Y - w.fyaw) * e; lift = Math.sin(w.t * Math.PI) * (0.035 + 0.1 * Math.min(0.5, far)); tip = Math.sin(w.t * Math.PI) * 0.3 * (1 - w.t); c.hx -= k * 0.02 * Math.sin(w.t * Math.PI); }
      const dx = (w.x - a.x) / S, dz = (w.z - a.z) / S, x = dx * a.cos - dz * a.sin, z = dx * a.sin + dz * a.cos, g = this.ground(a, x, z); lo = Math.min(lo, g); this.put(s, x, lift + c[`f${s}y`], z, wrapPi(w.yaw - a.yaw), tip + c[`f${s}P`], c[`f${s}K`], g);
    } this.low = lo * 0.9;
  }
  walk(dt, a, c, h, v) {
    const st = h.gait, bad = st === 'limp' || st === 'crutches', r = st === 'run' || st === 'panic' ? smooth(1.4, 2.5, v) : st === 'sneak' || bad ? 0 : smooth(2.3, 3.2, v), creep = st === 'sneak' ? 1 : 0, fat = a.heavy;
    const one = bad ? 0.3 + 0.2 * v : lerp(lerp(0.4 + 0.24 * v, 0.34 + 0.2 * v, creep), Math.min(1.65, 0.5 + 0.27 * v), r) * (1 - 0.1 * fat), S = 2 * one, duty0 = lerp(0.62, 0.36, r), ux = a.vx / v, uz = a.vz / v, back = uz > 0.3 ? 1 : 0; this.phase = fract(this.phase + (v * dt) / S); const ph = this.phase;
    for (const s of SIDES) {
      const k = s === 'L' ? -1 : 1, hurt = bad && k < 0, duty = bad ? (hurt ? 0.5 : 0.7) : duty0, f = fract(ph + (k > 0 ? 0.5 : 0)), reach = duty * S; let along, lift = 0, tip;
      if (f < duty) { const u = f / duty; along = (0.5 - u) * reach; tip = back ? 0.3 * (1 - smooth(0, 0.3, u)) : -(0.3 - 0.18 * r) * (1 - creep) * (1 - smooth(0, 0.17, u)) + (0.6 + 0.3 * r) * smooth(0.6, 1, u) * (hurt ? 0.25 : 1) + creep * 0.25 * (1 - smooth(0, 0.3, u)); }
      else { const u = (f - duty) / (1 - duty), e = u * u * (3 - 2 * u); along = (e - 0.5) * reach; lift = Math.sin(Math.PI * u) * lerp(0.045 + 0.13 * creep, 0.1, r) + 0.24 * r * bell(u, 0.38, 0.26); tip = lerp(0.6 + 0.3 * r, 0, smooth(0, 0.55, u)) * (hurt ? 0.3 : 1) - (0.3 - 0.18 * r) * (1 - creep) * smooth(0.6, 1, u) * (1 - back) + 0.5 * r * bell(u, 0.35, 0.25); }
      const base = this.P.rest[B['foot' + s]], stiff = h.stiffL && k < 0, wide = 1 - 0.28 * (1 - creep) - 0.25 * r + 0.25 * fat, swing = stiff && f >= duty ? Math.sin(((f - duty) / (1 - duty)) * Math.PI) : 0; const x = base.x * wide + ux * along + k * 0.13 * swing, z = base.z + uz * along * (stiff ? 0.7 : 1); const g = this.ground(a, x, z); this.low = Math.min(this.low, g * 0.8);
      this.put(s, x, lift + 0.02 * swing, z, -k * (0.1 + 0.12 * fat), stiff ? -0.05 : tip, 0.04, g);
    }
    const w = TAU * ph, side = Math.cos(w - 1.76), amp = 1 - 0.5 * creep, wad = 1 + 1.1 * fat;
    c.hy += lerp(-0.026 - 0.017 * Math.cos(2 * w - 0.75), -0.055 - 0.042 * Math.cos(2 * w - 2.26), r); c.hx -= 0.022 * side * wad * (1 - 0.6 * r); const yw = -0.1 * Math.cos(w) * (1 + 0.6 * r) * amp * (back ? -1 : 1), rl = -0.045 * side * wad; c.hYaw += yw; c.hRoll += rl; c.chY -= yw * 1.7; c.spR -= rl * 0.9; c.chR -= rl * 0.4; c.hdY += yw * 0.6;
    c.spP += lerp(0.03 + 0.02 * v, 0.13 + 0.012 * v, r) * (back ? -0.8 : 1); c.neP -= 0.08 * r; c.chR += 0.03 * Math.sin(w) * r;
    const sw = (lerp(0.2 + 0.12 * v, 0.8, r)) * amp * Math.cos(w); c.aRS += sw; c.aLS -= sw; if (h.R.base === 'arm' && !h.own) { c.aRB = lerp(c.aRB + 0.12 + 0.2 * Math.max(0, sw), 1.5, r); c.aRT = lerp(c.aRT, 0.1, r); } if (h.L.base === 'arm' && !h.own) { c.aLB = lerp(c.aLB + 0.12 - 0.2 * Math.min(0, sw), 1.5, r); c.aLT = lerp(c.aLT, 0.1, r); }
    if (bad) { const dip = bell(fract(ph + 0.02), 0.25, 0.16); c.hy -= 0.045 * dip; c.hRoll += 0.1 * dip; c.spR -= 0.13 * dip; c.spP += 0.09 + 0.05 * dip; if (st === 'crutches') { c.hy += 0.03 * bell(ph, 0.75, 0.15); c.spP += 0.05; } }
  }
  /** Ankle position and foot rotation for a foot standing at (x, z), pitched by tip about its ball (down) or its heel (up). */
  put(s, x, y, z, yaw, tip, knee, g) {
    const o = this.goal[s], ct = Math.cos(tip), st = Math.sin(tip), up = tip > 0 ? ANKLE * ct + BALL * st : ANKLE * ct - HEEL * st, fwd = tip > 0 ? BALL * (1 - ct) + ANKLE * st : -HEEL * (1 - ct) + ANKLE * st; const sy = Math.sin(yaw), cy = Math.cos(yaw); o.p.set(x - sy * fwd, y + g + up, z - cy * fwd); Pose.euler(tip, yaw, 0, o.q); o.toe = tip > 0 ? Math.min(0.75, tip) * (y < 0.05 ? 1 : 0.35) : 0; const k = s === 'L' ? 1 : -1, q = yaw * 0.75 + k * (knee + 0.03); o.pole.set(-Math.sin(q), 0.4, -Math.cos(q)); o.g = g;
  }
  /** Hand over from whatever drove the feet before, then hang them on the hips if the action wants that (lying, crawling). */
  finish(dt, c, cut) {
    const H = B.hips, P = this.P; for (const s of SIDES) {
      const o = this.goal[s], f = this.fade[s], l = this.last[s]; if (c.hipF > 0) { const p = P.carry(H, o.p.x, o.p.y, o.p.z, tv), q = tq.copy(P.q[H]).multiply(o.q), pole = tw.copy(o.pole).applyQuaternion(P.q[H]); o.p.lerp(p, c.hipF); o.q.slerp(q, c.hipF); o.pole.lerp(pole, c.hipF).normalize(); }
      if (cut || this.swap) f.start(l.p, l.q, o.p, o.q, cut || 0.24); f.step(dt); f.apply(o.p, o.q); l.p.copy(o.p); l.q.copy(o.q);
    } this.swap = false;
  }
}
const tv = new THREE.Vector3(), tw = new THREE.Vector3(), tq = new THREE.Quaternion();
