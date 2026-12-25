// Verlet physics for everything that gets launched: ragdolls and tumbling boxes. Fixed 120 Hz substeps.
// Collides with terrain, static colliders and water. Deterministic for a given call sequence.
import { clamp } from '../core/math.js';
const H = 1 / 120, GRAV = 9.81;

export class Body {
  /** points: [{x,y,z,r,m}] world space. sticks: [[a,b,{k,min,max}]] rest length taken from the initial pose unless given. */
  constructor(G, points, sticks, opt = {}) {
    this.G = G; const n = (this.n = points.length);
    this.p = new Float64Array(n * 3); this.o = new Float64Array(n * 3); this.r = new Float32Array(n); this.w = new Float32Array(n);
    points.forEach((q, i) => { this.p[i * 3] = this.o[i * 3] = q.x; this.p[i * 3 + 1] = this.o[i * 3 + 1] = q.y; this.p[i * 3 + 2] = this.o[i * 3 + 2] = q.z; this.r[i] = q.r ?? 0.1; this.w[i] = 1 / (q.m ?? 1); });
    this.sticks = sticks.map(([a, b, o = {}]) => ({ a, b, k: o.k ?? 1, min: o.min, max: o.max, len: o.len ?? Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y, points[a].z - points[b].z) }));
    this.friction = opt.friction ?? 0.55; this.bounce = opt.bounce ?? 0.28; this.drag = opt.drag ?? 0.05; this.buoy = opt.buoy ?? 1.35; this.iter = opt.iter ?? 6;
    this.kind = opt.kind || 'ragdoll'; this.ref = opt.ref || null; this.treeStick = opt.treeStick ?? 0; this.onContact = opt.onContact || null;
    this.com = { x: 0, y: 0, z: 0 }; this.vel = { x: 0, y: 0, z: 0 }; this.speed = 0; this.age = 0; this.still = 0; this.settled = false; this.inWater = 0; this.airborne = true; this.maxY = -1e9; this.stuck = null; this.acc = 0; this._near = []; this.touchT = 0;
    this._com();
  }
  _com() { let x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, m = 0; const { p, o, w, n } = this; for (let i = 0; i < n; i++) { const q = 1 / w[i], k = i * 3; x += p[k] * q; y += p[k + 1] * q; z += p[k + 2] * q; vx += (p[k] - o[k]) * q; vy += (p[k + 1] - o[k + 1]) * q; vz += (p[k + 2] - o[k + 2]) * q; m += q; } this.com.x = x / m; this.com.y = y / m; this.com.z = z / m; this.vel.x = vx / m / H; this.vel.y = vy / m / H; this.vel.z = vz / m / H; this.speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z); if (this.com.y > this.maxY) this.maxY = this.com.y; }
  /** Set linear velocity (m/s) plus angular velocity (rad/s) about the centre of mass. */
  setVelocity(vx, vy, vz, wx = 0, wy = 0, wz = 0) { this._com(); const { p, o, com } = this; for (let i = 0; i < this.n; i++) { const k = i * 3, rx = p[k] - com.x, ry = p[k + 1] - com.y, rz = p[k + 2] - com.z; o[k] = p[k] - (vx + wy * rz - wz * ry) * H; o[k + 1] = p[k + 1] - (vy + wz * rx - wx * rz) * H; o[k + 2] = p[k + 2] - (vz + wx * ry - wy * rx) * H; } this.settled = false; this.still = 0; this.stuck = null; this._com(); }
  /** Add velocity to every point, or only near a world position (radius falloff) for spin. */
  push(vx, vy, vz, at, radius = 0.8) { const { p, o } = this; for (let i = 0; i < this.n; i++) { const k = i * 3; let f = 1; if (at) { const d = Math.hypot(p[k] - at.x, p[k + 1] - at.y, p[k + 2] - at.z); f = clamp(1.25 - d / radius, 0.12, 1); } o[k] -= vx * f * H; o[k + 1] -= vy * f * H; o[k + 2] -= vz * f * H; } this.settled = false; this.still = 0; }
  point(i, out = {}) { out.x = this.p[i * 3]; out.y = this.p[i * 3 + 1]; out.z = this.p[i * 3 + 2]; return out; }
  /** Add turning (rad/s) about the centre of mass. */
  turn(wx, wy, wz) { const { p, o, com } = this; for (let i = 0; i < this.n; i++) { const k = i * 3, rx = p[k] - com.x, ry = p[k + 1] - com.y, rz = p[k + 2] - com.z; o[k] -= (wy * rz - wz * ry) * H; o[k + 1] -= (wz * rx - wx * rz) * H; o[k + 2] -= (wx * ry - wy * rx) * H; } }
  update(dt) { if (this.settled || this.hold) return; this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= H) { this.acc -= H; this.step(); if (this.settled) break; } }
  step() {
    const { G, p, o, r, n, sticks } = this, T = G.terrain; this.age += H;
    const wl = T.waterHeightAt(this.com.x, this.com.z); let wet = 0, touch = 0;
    if ((this.age * 120 | 0) % 6 === 0) { this._near.length = 0; if (!this.ghost) G.colliders.query(this.com.x, this.com.z, 3.2, this._near); }       // ghost: passed from one moose to another, over the heads of trees
    const dr = 1 - this.drag * H;
    for (let i = 0; i < n; i++) {
      const k = i * 3; let vx = (p[k] - o[k]) * dr, vy = (p[k + 1] - o[k + 1]) * dr, vz = (p[k + 2] - o[k + 2]) * dr; let g = -GRAV * H * H;
      if (wl > -1e8 && p[k + 1] < wl + r[i]) { const s = clamp((wl + r[i] - p[k + 1]) / (2 * r[i] + 0.12)); wet += s; g += GRAV * this.buoy * s * H * H; const d = 1 - (3.4 * s) * H; vx *= d; vy *= 1 - (5.2 * s) * H; vz *= d; }
      o[k] = p[k]; o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2]; p[k] += vx; p[k + 1] += vy + g; p[k + 2] += vz;
    }
    for (let it = 0; it < this.iter; it++) for (const s of sticks) {
      const a = s.a * 3, b = s.b * 3; let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6; let L = s.len;
      if (s.min !== undefined || s.max !== undefined) { if (s.min !== undefined && d < s.min) L = s.min; else if (s.max !== undefined && d > s.max) L = s.max; else continue; }
      const wa = this.w[s.a], wb = this.w[s.b], f = ((d - L) / d) * s.k / (wa + wb); dx *= f; dy *= f; dz *= f;
      p[a] += dx * wa; p[a + 1] += dy * wa; p[a + 2] += dz * wa; p[b] -= dx * wb; p[b + 1] -= dy * wb; p[b + 2] -= dz * wb;
    }
    for (let i = 0; i < n; i++) {
      const k = i * 3, R = r[i];
      for (const it of this._near) {
        if (p[k + 1] < it.y - 0.3 || p[k + 1] > it.y + it.h || (it.soft && (!it.ref?.landing || it === this._soft || this.vel.y > -1))) continue; const dx = p[k] - it.x, dz = p[k + 2] - it.z; let nx, nz, pen;
        if (it.shape === 'cyl') { const d = Math.hypot(dx, dz) || 1e-4; pen = it.r + R - d; if (pen <= 0) continue; nx = dx / d; nz = dz / d; }
        else { const u = dx * it.c - dz * it.s, v = dx * it.s + dz * it.c, au = it.hx + R - Math.abs(u), av = it.hz + R - Math.abs(v); if (au <= 0 || av <= 0) continue; const top = it.y + it.h - p[k + 1]; if (!it.soft && top < 0.45 && top < au && top < av) { const down = this._hit(k, 0, 1, 0, top + 0.001); touch++; if (down > 2.2) this.onContact?.(it.kind, down, it, this); continue; } let ex = 0, ez = 0; if (au < av) { ex = Math.sign(u) || 1; pen = au; } else { ez = Math.sign(v) || 1; pen = av; } nx = ex * it.c + ez * it.s; nz = -ex * it.s + ez * it.c; }
        if (it.soft) { this._soft = it; this.onContact?.(it.kind, this.speed, it, this); continue; }       // a campfire, a gnome, an awning: no push, but that is where he landed
        const sp = this._hit(k, nx, 0, nz, pen);
        if (this.treeStick && it.kind === 'tree' && !this.stuck && this.age > 0.25 && p[k + 1] > it.y + 3 && it.r > 0.1 && Math.random() < this.treeStick) { this.stuck = { i, x: p[k], y: p[k + 1], z: p[k + 2], it }; this.onContact?.('stuck', sp, it, this); }
        else if (sp > 2.5) this.onContact?.(it.kind, sp, it, this);
      }
      const h = T.heightAt(p[k], p[k + 2]) + R; if (p[k + 1] < h && !this.ghost) { const nn = T.normalAt(p[k], p[k + 2], T._n); const sp = this._hit(k, nn.x, nn.y, nn.z, (h - p[k + 1]) * nn.y); touch++; if (sp > 2.2) this.onContact?.('ground', sp, null, this); }
    }
    if (this.stuck) { const k = this.stuck.i * 3; p[k] = this.stuck.x; p[k + 1] = this.stuck.y; p[k + 2] = this.stuck.z; }
    const wasWet = this.inWater; this.inWater = wet / n; if (!wasWet && this.inWater > 0.05) this.onContact?.('water', Math.abs(this.vel.y), null, this);
    this._com(); this.touchT = touch ? this.touchT + H : 0; this.airborne = !touch && this.inWater < 0.1 && !this.stuck;
    if ((touch || this.inWater > 0.2 || this.stuck) && this.speed < (this.inWater > 0.2 ? 0.7 : 0.38)) { this.still += H; if (this.still > 0.5) this.settled = true; } else this.still = Math.max(0, this.still - H * 0.5);
    if (this.age > 14) this.settled = true;
  }
  _hit(k, nx, ny, nz, pen) { const { p, o } = this; const vx = p[k] - o[k], vy = p[k + 1] - o[k + 1], vz = p[k + 2] - o[k + 2], vn = vx * nx + vy * ny + vz * nz; p[k] += nx * pen; p[k + 1] += ny * pen; p[k + 2] += nz * pen; const b = vn < 0 ? -(1 + this.bounce) * vn : 0, f = 1 - this.friction * 0.35; o[k] = p[k] - ((vx - vn * nx) * f + nx * (vn + b)); o[k + 1] = p[k + 1] - ((vy - vn * ny) * f + ny * (vn + b)); o[k + 2] = p[k + 2] - ((vz - vn * nz) * f + nz * (vn + b)); return -vn / H; }
}

/** Joint names, index = point index. Pose is standing, facing -Z, feet at y=0, 1.78 m tall. */
export const HUMAN_JOINTS = ['head', 'chest', 'pelvis', 'lSho', 'rSho', 'lElb', 'rElb', 'lHand', 'rHand', 'lHip', 'rHip', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
export const HUMAN_REST = [[0, 1.63, 0], [0, 1.34, 0], [0, 0.98, 0], [-0.2, 1.44, 0], [0.2, 1.44, 0], [-0.31, 1.17, 0.02], [0.31, 1.17, 0.02], [-0.33, 0.92, -0.04], [0.33, 0.92, -0.04], [-0.11, 0.93, 0], [0.11, 0.93, 0], [-0.12, 0.5, -0.02], [0.12, 0.5, -0.02], [-0.12, 0.08, 0.02], [0.12, 0.08, 0.02]];
const HR = [0.13, 0.17, 0.15, 0.08, 0.08, 0.06, 0.06, 0.06, 0.06, 0.09, 0.09, 0.07, 0.07, 0.08, 0.08], HM = [4, 14, 12, 3, 3, 1.6, 1.6, 1, 1, 5, 5, 3, 3, 1.6, 1.6];
/** Build a humanoid ragdoll. `joints` = optional array of 15 world positions {x,y,z} (current animated pose). */
export function humanoid(G, { x = 0, y = 0, z = 0, yaw = 0, scale = 1, joints, ...opt } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pts = HUMAN_REST.map(([a, b, d], i) => ({ ...(joints ? joints[i] : { x: x + (a * c + d * s) * scale, y: y + b * scale, z: z + (-a * s + d * c) * scale }), r: HR[i] * scale, m: HM[i] }));
  const L = (a, b) => Math.hypot(HUMAN_REST[a][0] - HUMAN_REST[b][0], HUMAN_REST[a][1] - HUMAN_REST[b][1], HUMAN_REST[a][2] - HUMAN_REST[b][2]) * scale;
  const S = [[0, 1], [1, 2], [3, 4], [1, 3], [1, 4], [2, 3], [2, 4], [9, 10], [2, 9], [2, 10], [1, 9], [1, 10], [3, 9], [4, 10], [3, 5], [5, 7], [4, 6], [6, 8], [9, 11], [11, 13], [10, 12], [12, 14]].map(([a, b]) => [a, b, { len: L(a, b) }]);
  const lim = (a, b, f) => S.push([a, b, { min: L(a, b) * f }]);
  lim(0, 2, 0.8); lim(0, 3, 0.85); lim(0, 4, 0.85); lim(9, 13, 0.42); lim(10, 14, 0.42); lim(3, 7, 0.35); lim(4, 8, 0.35); lim(1, 11, 0.45); lim(1, 12, 0.45); lim(11, 12, 0.6); lim(13, 14, 0.5); lim(5, 1, 0.7); lim(6, 1, 0.7);
  return new Body(G, pts, S, { kind: 'human', treeStick: 0.05, ...opt });
}
/** Tumbling box prop. Reads back a transform with .pose(). */
export function boxBody(G, { x, y, z, yaw = 0, hx = 0.4, hy = 0.4, hz = 0.4, mass = 20, ...opt }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), pts = []; const r = Math.min(0.12, Math.min(hx, hy, hz) * 0.5);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const a = sx * (hx - r), d = sz * (hz - r); pts.push({ x: x + a * c + d * s, y: y + hy + sy * (hy - r), z: z - a * s + d * c, r, m: mass / 8 }); }
  const S = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) S.push([a, b]);
  const body = new Body(G, pts, S, { kind: 'prop', iter: 4, friction: 0.7, bounce: 0.2, ...opt }); body.box = { hx, hy, hz };
  /** Writes position (box centre) and quaternion onto a three.js Object3D whose origin is the box centre. */
  body.pose = (obj) => { const p = body.p, T = G.THREE, g = (i, k) => p[i * 3 + k]; const ax = [0, 0, 0], ay = [0, 0, 0], az = [0, 0, 0]; for (let k = 0; k < 3; k++) { ax[k] = g(1, k) + g(3, k) + g(5, k) + g(7, k) - g(0, k) - g(2, k) - g(4, k) - g(6, k); az[k] = g(2, k) + g(3, k) + g(6, k) + g(7, k) - g(0, k) - g(1, k) - g(4, k) - g(5, k); } const X = new T.Vector3(...ax).normalize(), Z = new T.Vector3(...az), Y = new T.Vector3().crossVectors(Z, X).normalize(); Z.crossVectors(X, Y).normalize(); obj.position.set(body.com.x, body.com.y, body.com.z); obj.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X, Y, Z)); };
  return body;
}
export function createPhysics(G) {
  const bodies = [];
  return { bodies, add(b) { bodies.push(b); return b; }, remove(b) { const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1); }, humanoid: (o) => humanoid(G, o), box: (o) => boxBody(G, o), update(dt) { for (const b of bodies.slice()) b.update(dt); } };
}
