// One animal on stage: decides what the body does this frame, hangs antlers and loot on it, and swaps detail with distance.
import * as THREE from 'three';
import { RNG, clamp, damp, lerp, noise2, smooth, wrapPi } from '../../core/math.js';
import { furGeometry } from '../../render/fur.js';
import { antlerMaterial, buildAntler, snagPoints } from '../antlers.js';
import { buildLoot } from '../loot.js';
import { FX } from './coat.js';
import { Rig } from './rig.js';
import { TIMING, knows, perform } from './acts.js';

/** Coat variants: [tint, white 0..1, mud 0..1, singed 0..1]. */
const COATS = { white: [[1, 1, 1], 1, 0, 0], black: [[0.4, 0.42, 0.46], 0, 0, 0], pale: [[1.75, 1.7, 1.62], 0, 0, 0], singed: [[0.8, 0.74, 0.7], 0, 0.15, 0.85], muddy: [[0.92, 0.9, 0.86], 0, 1, 0] };
const BARREL = ['hips', 'loin', 'chest'];
const REACH = 40;            // metres within which feet are planted on the real ground
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), REST = {};
let serial = 0;

export class Animal {
  constructor(G, S, kind, o, home) {
    const K = S.K, scale = o.scale ?? 1; Object.assign(this, { G, S, K, kind, home, self: !!o.self, group: new THREE.Group(), dist: 1e9, shown: true, near: true, indoors: false, lod: -1, seed: o.seed ?? ++serial }); this.group.scale.setScalar(scale); this.height = S.meta.top * scale; this.length = S.meta.length * scale;
    const rig = (this.rig = new Rig(G, S.layout)), r = new RNG(this.seed * 131 + 7); this.rng = r;
    this.body = this.mesh(S.lods[0], S.mats.skin); this.fur = this.mesh(null, S.mats.fur); this.fur.castShadow = false; this.fur.visible = false; this.shells = [null, null];
    const head = new THREE.Object3D(), back = new THREE.Object3D(), [aL, aR] = [new THREE.Object3D(), new THREE.Object3D()], h = S.layout.rest, hi = S.layout.at.head * 3, at = S.meta.antler; head.add(aL, aR); if (at) { aL.position.set(-at[0] - h[hi], at[1] - h[hi + 1], at[2] - h[hi + 2]); aR.position.set(at[0] - h[hi], at[1] - h[hi + 1], at[2] - h[hi + 2]); aL.rotation.copy(aR.rotation.set(K.rack || 0, 0, 0)); }
    this.group.add(head, back); this.sockets = { head, antlerL: aL, antlerR: aR, back }; this.loot = [];
    const tone = (o.alpha ? 0.74 : 0.9) + 0.2 * r.next(), warm = 0.96 + 0.08 * r.next(), c = COATS[o.coat] || [[1, 1, 1], 0, 0, 0], fx = rig.fx; fx.fill(0); fx.set([c[0][0] * tone * warm, c[0][1] * tone, c[0][2] * tone / warm, c[1], -9, 0, c[2], 0, 1, o.alpha ? 1.25 : 1, 0, c[3], r.next(), 0]);
    this.a = { seenFrom: 0, t: 0, T: r.range(0, 60), rig, st: REST, action: 'idle', kind, family: K.family, g: K.g, rnd: r.next(), alert: 0, yaw: 0, pitch: 0, stroke: 0, proud: K.proud, supple: K.supple, earL: 0, earR: 0, blink: 0, lookX: 0, lookY: 0, side: 1, water: 0, surface: -9, ground: 0, meta: { ...S.meta, ...K.body } };
    this.soft = { bellX: 0, bellZ: 0, tailZ: 0, breath: 0 }; this.vel = { bx: 0, bz: 0 }; this.head0 = new THREE.Vector3(); this.pant = 0; this.wetLine = -9; this.damp = 0; this.nose = 0; this.blinkT = r.range(0.5, 4); this.flickT = r.range(0.3, 3); this.flick = [0, 0]; this.gazeT = this.gx = this.gy = this.breathT = this.puffT = this.dripT = 0;
    this.setAntlers(o.antlers); G.scene.add(this.group); this.update(0, REST);
  }
  mesh(geometry, material) { const m = new THREE.SkinnedMesh(geometry || this.S.lods[0], material); m.bindMode = THREE.DetachedBindMode; m.bind(this.rig.skeleton, IDENTITY); m.boundingSphere = this.S.sphere; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; }

  // ---------- what hangs on it ----------
  /** spec: {size, points, seed, velvet 0..1, left, right} or null */
  setAntlers(spec) {
    if (!this.S.meta.antler) return; const key = spec?.size ? [spec.size, spec.points, spec.seed, spec.velvet || 0, spec.left !== false, spec.right !== false].join() : ''; if (key === this.rackKey) return; this.rackKey = key; this.spec = key ? { ...spec } : null;
    this.rack?.geometry.dispose(); this.rack?.removeFromParent(); this.rack = null; if (this.far) { this.far.dispose(); this.far = null; } this.lod = -1; if (this.lootIds) this.setLoot(this.lootIds, true); if (!key) return;
    const m = (this.rack = new THREE.Mesh(this.antlers(1), antlerMaterial(this.G, this.spec))); m.castShadow = m.receiveShadow = true; this.sockets.head.add(m);
  }
  /** Both antlers as one geometry in the head's frame. */
  antlers(detail) { const s = this.spec, list = []; for (const [side, k, sock] of [[-1, 'left', 'antlerL'], [1, 'right', 'antlerR']]) { if (s[k] === false) continue; const o = this.sockets[sock], g = buildAntler({ size: s.size, points: s.points, seed: s.seed, velvet: s.velvet || 0, side, detail }); o.updateMatrix(); g.applyMatrix4(o.matrix); list.push(g); } return merge(list, ['position', 'normal', 'uv', 'color', 'aAnt']); }
  /** Trophies snagged on the tines, shared between both sides. Their geometry belongs to the loot kit. */
  setLoot(ids, force) {
    const key = (ids || []).join(); if (!force && key === this.lootKey) return; this.lootKey = key; this.lootIds = ids; for (const l of this.loot) l.o.removeFromParent(); this.loot.length = 0; if (!ids?.length || !this.spec) return;
    const horns = [[-1, 'left', 'antlerL'], [1, 'right', 'antlerR']].filter(([, k]) => this.spec[k] !== false).map(([side, , sock]) => ({ sock, spots: snagPoints({ size: this.spec.size, points: this.spec.points, seed: this.spec.seed, side }), n: 0 })); if (!horns.length) return;
    ids.forEach((id, i) => {
      const h = horns[i % horns.length], S = h.spots; if (!S.length) return; const o = buildLoot(id, { detail: 0 }), on = o.userData.mount; let j = min(S.length - 1, h.n++ & 1); if (on === 'cap') for (let k = 0; k < S.length; k++) if (S[k].dir[1] > S[j].dir[1]) j = k;
      const [p] = S.splice(j, 1); o.position.fromArray(p.along(on === 'cap' ? 1 : on ? 0.35 : 0.08)); if (on === 'perch') o.position.y += p.r; if (on === 'cap') o.quaternion.setFromUnitVectors(UP, V.fromArray(p.dir)); this.sockets[h.sock].add(o); this.loot.push({ o, fixed: on === 'cap', swing: o.userData.swing ?? 1, twist: PI + (i % 3 - 1) * 0.35, x: 0, z: 0, vx: 0, vz: 0 });
    });
  }

  // ---------- every step ----------
  /** st: {speed m/s, turn rad/s, action, t, headYaw, headPitch (+ up), alert 0..1, push -1..1, side, k} */
  update(dt, st = REST) {
    const { a, rig, G } = this; dt = clamp(dt || 0, 0, 0.3); a.T += dt; a.st = st; const speed = Math.abs(st.speed || 0), act = knows(st.action) ? st.action : 'go', how = TIMING[act] || REST; rig.place(this.group, dt, !this.self && !this.indoors);
    let root = this.group; while (root.parent) root = root.parent; this.indoors = root !== G.scene; if (rig.fresh || this.indoors) this.stage(G.camera.position, G.quality, this.mirror); this.near = this.dist < REACH && !this.indoors;
    if (act === 'lock') { const c = G.camera.position; a.seenFrom = damp(a.seenFrom, wrapPi(Math.atan2(rig.gx - c.x, rig.gz - c.z) - rig.gyaw), 5, dt); }
    const again = how.len && act === a.action && st.t !== undefined && st.t < this.lastT - 0.25 && st.t < 0.2, change = act !== a.action || again, beat = how.beat && this.lastK - (st.k ?? 1) > 0.4; if (change) { a.t = st.t > 0 && st.t < (how.len ?? 1e9) ? st.t : 0; a.side = this.rng.sign(); } else a.t += dt; if (act === 'call') a.t %= how.len; a.action = act; this.lastT = st.t; this.lastK = st.k ?? 1; a.stroke += dt * (1.05 + 0.12 * rig.v) * 2 * PI / Math.sqrt(this.K.legLen);
    this.senses(dt, st, speed); const gallop = how.gallop && speed > 2.5; rig.walk(dt, speed, st.turn || 0, this.near, gallop); perform(rig.want, a);
    if (rig.fresh) { rig.fade = rig.fadeLegs = 0; rig.out.v.set(rig.want.v); rig.walk(0, speed, st.turn || 0, this.near, gallop); } else { if (change || beat) rig.cut(how.in ?? 0.3); rig.blend(dt); }
    rig.terrain(dt, this.near); rig.solve(dt, rig.out, this.soft); this.hangings(dt); if (this.near && dt > 0 && this.dist < 24 && this.shown && G.fx) this.traces(dt);
  }

  /** Where it looks, listens, how wet it is, what it breathes. */
  senses(dt, st, speed) {
    const { a, rig, G, rng, soft, K } = this, snap = rig.fresh, go = (x, y, r) => (snap ? y : damp(x, y, r, dt)); a.alert = go(a.alert, clamp(st.alert || 0), 5); a.yaw = go(a.yaw, clamp(st.headYaw || 0, -1.35, 1.35), 9); a.pitch = go(a.pitch, clamp(st.headPitch || 0, -0.9, 0.9), 9);
    if ((this.blinkT -= dt) < 0) { if (this.blinkT < -0.16) this.blinkT = rng.chance(0.2) ? 0.12 : rng.range(1.8, 6.5); a.blink = sin(clamp(-this.blinkT / 0.16) * PI); } else a.blink = 0;
    if ((this.flickT -= dt) < 0) { this.flickT = rng.range(0.6, 5) * (1 - 0.6 * a.alert); this.flick[rng.int(0, 1)] = 1; } const f = this.flick; f[0] = max(0, f[0] - dt * 4.5); f[1] = max(0, f[1] - dt * 4.5); a.earL = 0.55 * noise2(a.T * 0.31 + a.rnd * 9, 3) + 0.85 * sin(f[0] * PI * 3) * f[0]; a.earR = 0.55 * noise2(a.T * 0.27, 17 + a.rnd * 9) + 0.85 * sin(f[1] * PI * 3) * f[1];
    if ((this.gazeT -= dt) < 0) { this.gazeT = rng.range(0.4, 2.6); this.gx = rng.range(-0.16, 0.16); this.gy = rng.range(-0.1, 0.1); } a.lookX = go(a.lookX, this.gx + a.yaw * 0.12, 28); a.lookY = go(a.lookY, this.gy, 28);
    this.pant = clamp(this.pant + (speed / rig.sc > 5 ? 0.12 : -0.05) * dt); const rate = lerp(1.35, 7.5, this.pant) / Math.sqrt(K.legLen); this.breathT += dt * rate; soft.breath = sin(this.breathT) * lerp(0.011, 0.026, this.pant);
    // water: how deep it stands, how wet that leaves it
    const T = G.terrain, x = rig.gx, z = rig.gz, level = !this.indoors && this.dist < 90 ? T.waterHeightAt(x, z) : -99, depth = level - T.heightAt(x, z); a.surface = depth > 0.02 ? (level - rig.gy) / rig.sc : -9; a.water = max(0, depth) / rig.sc; rig.wade = clamp(a.water * 0.9 + 0.28 * G.env.snowCover);
    if (this.near && (a.action === 'graze' || a.action === 'sniff')) { const fz = rig.L.fore - 0.42 * K.g, wx = rig.worldX(0, 0, fz), wz = rig.worldZ(0, 0, fz), h = T.heightAt(wx, wz), wl = T.waterHeightAt(wx, wz); a.ground = clamp((h - rig.gy) / rig.sc, -0.6, 0.6); a.water = max(0, wl - h) / rig.sc; if (a.water > 0.02) a.surface = (wl - rig.gy) / rig.sc; } else a.ground = 0;
    const fx = rig.fx, u = G.u, rain = u ? u.uWeather.value : null, mark = a.action === 'swim' ? a.meta.float - 0.02 : a.surface; this.wetLine = max(this.wetLine > -1 ? this.wetLine - 0.012 * dt : -9, mark > 0 ? mark + 0.05 : -9); this.damp = clamp(max(this.damp - 0.012 * dt, rain ? rain[2] * 0.75 : 0, a.action === 'swim' ? 0.55 : 0)); if (a.action === 'shake') this.damp = max(0, this.damp - 0.5 * dt);
    this.nose = a.action === 'graze' && a.water > 0.22 * K.g && rig.out.down > 0.8 ? 1 : max(0, this.nose - dt * 0.045); fx[FX.wetLine] = this.wetLine; fx[FX.wet] = this.damp; fx[FX.snow] = rain && a.action !== 'swim' ? clamp(rain[0] * 0.75 * u.uSeason.value[1] + rain[3] * 0.5) * (1 - this.damp * 0.5) : 0; fx[FX.nose] = this.nose;
  }

  /** Bell, tail and trophies swing after the head; sockets follow the skull. */
  hangings(dt) {
    const { rig, soft, vel, sockets, loot } = this; rig.pin(sockets.head, 'head'); rig.pin(sockets.back, 'chest'); let along = 0, side = 0, ay = 99; const h = min(dt, 0.04);
    if (dt > 0 && (this.near || loot.length)) { rig.carry(V, 'head', this.S.meta.forehead).applyMatrix4(this.group.matrixWorld); const k = 1 / dt, ax = clamp((V.x - this.head0.x) * k, -14, 14), az = clamp((V.z - this.head0.z) * k, -14, 14), s = sin(rig.gyaw), c = cos(rig.gyaw); ay = (V.y - this.head0.y) * k; this.head0.copy(V); side = ax * c - az * s; along = -(ax * s + az * c); }
    const swings = Math.abs(ay) < 20;       // not on the first step, nor when the caller has just moved the animal somewhere else
    if (swings) {
      for (let i = 0, n = Math.ceil(dt / h); i < n; i++) { vel.bx += (-(soft.bellX - clamp(-along * 0.075 - ay * 0.05, -0.9, 0.9)) * 60 - vel.bx * 5) * h; vel.bz += (-(soft.bellZ + clamp(side * 0.13, -0.8, 0.8)) * 60 - vel.bz * 5) * h; soft.bellX = clamp(soft.bellX + vel.bx * h, -1.1, 1.1); soft.bellZ = clamp(soft.bellZ + vel.bz * h, -1, 1); }
      soft.tailZ = damp(soft.tailZ, clamp(-rig.turn * 0.15, -0.4, 0.4), 5, dt);
    }
    if (loot.length) this.group.getWorldQuaternion(Q); for (const l of loot) {
      if (l.fixed) continue; if (swings) { const w = l.swing; l.vx += (-(l.x - clamp(-along * 0.09 - ay * 0.04, -1, 1) * w) * 45 - l.vx * 3.2) * h; l.vz += (-(l.z + clamp(side * 0.12, -1, 1) * w) * 45 - l.vz * 3.2) * h; l.x = clamp(l.x + l.vx * h, -1.3, 1.3); l.z = clamp(l.z + l.vz * h, -1.3, 1.3); }
      Q2.copy(Q).multiply(sockets.head.quaternion).multiply(l.o.parent.quaternion).invert(); l.o.quaternion.copy(Q2).multiply(QT.setFromEuler(ET.set(-l.x, rig.gyaw + l.twist, -l.z, 'YXZ')));
    }
  }

  /** Breath in cold air, water running off the muzzle, rings around wading legs. */
  traces(dt) {
    const { G, a, rig, K } = this, fx = G.fx, k = rig.sc * K.g, e = G.env, cold = e.season === 1 ? 1 : e.season === 3 ? 0 : clamp(smooth(9.5, 7.5, e.tod) + smooth(18.5, 20, e.tod)) * 0.7;
    if (cold > 0 && a.action !== 'swim' && cos(this.breathT) < -0.25 && (this.puffT -= dt) < 0) { this.puffT = 0.075; this.mouthWorld(V); const s = rig.gyaw + rig.out.headYaw + rig.out.neckYaw; fx.burst({ x: V.x, y: V.y + 0.05 * k, z: V.z, n: 1, kind: 'smoke', color: [0.86, 0.88, 0.92], size: 0.11 * k, grow: 0.5 * k, speed: 0.12, vx: rig.vx - sin(s) * 0.7, vy: -0.05, vz: rig.vz - cos(s) * 0.7, up: 0.3, gravity: 0.12, drag: 1.6, life: 1.1, alpha: 0.16 * cold, jitter: 0.05 * k }); }
    if (this.nose > 0.25 && rig.out.down < 0.75 && (this.dripT -= dt) < 0) { this.dripT = 0.05 / this.nose; this.mouthWorld(V); fx.burst({ x: V.x, y: V.y - 0.02, z: V.z, n: 1, kind: 'drop', color: [0.8, 0.86, 0.92], size: 0.035, speed: 0.12, vx: rig.vx, vz: rig.vz, gravity: -9, drag: 0, life: 0.5, alpha: 0.7, jitter: 0.12 * k }); if (a.water > 0.03 && this.rng.chance(0.2)) G.ground?.splash?.(V.x, V.z, 0.05); }
    if (a.surface > 0.03 && a.action !== 'swim') for (const f of rig.feet) if (f.up !== f.was) { f.was = f.up; const T = G.terrain, top = T.waterHeightAt(f.x, f.z); if (top - T.heightAt(f.x, f.z) < 0.03) continue; const q = clamp(0.12 + rig.v * 0.1, 0, 1) * k; if (rig.v > 2.5) fx.splash(f.x, top, f.z, q); else G.ground?.splash?.(f.x, f.z, q); }
  }

  // ---------- detail with distance, once per frame ----------
  /** Your own double and studio portraits are photographed by other cameras than G.camera, always from close by. */
  stage(cam, Qy, water) {
    const g = this.group; if (!g.visible) return; const e = g.matrixWorld.elements, d = (this.dist = min(Math.hypot(e[12] - cam.x, e[13] + 1 - cam.y, e[14] - cam.z), this.self || this.indoors ? 8 : 1e9)), size = this.S.meta.top / 2 * rootScale(e), k = 1 / Math.sqrt(max(0.25, size)), D = d * k, was = this.lod, S = this.S;
    const lod = D < Qy.lod0 * (was === 0 ? 0.44 : 0.4) ? 0 : D < Qy.lod0 * (was === 1 ? 1.35 : 1.25) ? 1 : 2; if (lod !== was) { this.lod = lod; this.body.geometry = lod < 2 ? S.lods[lod] : this.distant(); if (this.rack) this.rack.visible = lod < 2; }
    const reach = min(26, Qy.lod0 * 0.55), furry = Qy.fur > 0 && D < reach && lod < 2, fx = this.rig.fx; this.fur.visible = furry; fx[FX.puff] = Qy.fur > 0 ? 0.5 * smooth(reach * 0.55, reach * 0.98, D) : 0.45;
    if (furry) { const s = this.shells[lod] || (this.shells[lod] = this.shell(lod)), n = max(3, Math.round(Qy.fur * min(1, 16200 * 3 / s.index.count) * lerp(1, 0.3, smooth(4, reach, D)))); if (s.instanceCount !== n) s.instanceCount = n; if (this.fur.geometry !== s) this.fur.geometry = s; fx[FX.shells] = n; }
    const cast = d < Qy.shadowR * 0.8; this.body.castShadow = cast; if (this.rack) this.rack.castShadow = cast; const mirror = water && d < 70; if (mirror !== this.mirror) { this.mirror = mirror; for (const m of [this.body, this.fur, this.rack]) if (m) mirror ? m.layers.enable(1) : m.layers.disable(1); }
  }
  shell(lod) { const s = furGeometry(this.S.lods[lod], 1); s.index = this.S.hairy[lod]; return s; }
  /** Farthest detail level with the antlers welded on, so a distant bull is a single draw call. */
  distant() {
    if (!this.spec) return this.S.lods[2]; if (this.far) return this.far; const a = this.antlers(0), n = a.attributes.position.count, h = this.S.layout.rest, hi = this.S.layout.at.head, k = hi * 3; a.translate(h[k], h[k + 1], h[k + 2]); const fill = (w, f, T = Uint8Array) => { const q = new T(n * w); for (let i = 0; i < n; i++) q.set(f, i * w); return q; };
    a.setAttribute('aExtra', new THREE.BufferAttribute(fill(4, [255, 0, 60, 51]), 4, true)); a.setAttribute('aFlow', new THREE.BufferAttribute(fill(3, [0, 127, 0], Int8Array), 3, true)); a.setAttribute('aHair', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); a.setAttribute('skinIndex', new THREE.BufferAttribute(fill(4, [hi, 0, 0, 0]), 4)); a.setAttribute('skinWeight', new THREE.BufferAttribute(fill(4, [255, 0, 0, 0]), 4, true));
    this.far = merge([this.S.lods[2], a], ['position', 'normal', 'color', 'aExtra', 'aFlow', 'aHair', 'skinIndex', 'skinWeight']); a.dispose(); return this.far;
  }

  /** What keeps the light from the ground, see actors/shade.js: four hooves and the barrel. */
  ground(ball) {
    if (!this.group.visible || this.indoors || this.a.action === 'swim') return; const { rig } = this, { T, L, sc } = rig, g = this.K.g * sc;
    for (const { ids, rest } of L.legs) { const b = ids[ids.length - 1] * 3, x = T[b], y = T[b + 1], z = T[b + 2]; ball(rig.worldX(x, y, z), rig.worldY(x, y, z) - rest[rest.length - 1][1] * 0.5 * sc, rig.worldZ(x, y, z), 0.1 * g); }
    for (const k of BARREL) { const b = L.at[k] * 3, x = T[b], y = T[b + 1] - 0.2 * this.K.g, z = T[b + 2]; ball(rig.worldX(x, y, z), rig.worldY(x, y, z), rig.worldZ(x, y, z), 0.48 * g); }
  }

  setVisible(v) { if (v && !this.shown) this.rig.fresh = true; this.shown = v; this.group.visible = v; }
  headWorld(out = new THREE.Vector3()) { this.group.updateWorldMatrix(true, false); return this.rig.carry(out, 'head', this.S.meta.forehead).applyMatrix4(this.group.matrixWorld); }
  mouthWorld(out = new THREE.Vector3()) { this.group.updateWorldMatrix(true, false); return this.rig.carry(out, 'head', this.S.meta.mouth).applyMatrix4(this.group.matrixWorld); }
  dispose() { this.home.delete(this); this.group.removeFromParent(); this.rack?.geometry.dispose(); this.far?.dispose(); for (const s of this.shells) if (s) { s.index = null; s.dispose(); } this.rig.skeleton.dispose(); }
}
const { sin, cos, max, min, PI } = Math, IDENTITY = new THREE.Matrix4(), QT = new THREE.Quaternion(), ET = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
const rootScale = (e) => Math.hypot(e[4], e[5], e[6]);
/** Join indexed geometries that share the listed attributes; the first one decides the types. */
function merge(list, names) {
  const g = new THREE.BufferGeometry(); let n = 0, t = 0; for (const q of list) { n += q.attributes.position.count; t += q.index.count; }
  for (const k of names) { const f = list[0].attributes[k]; if (!f) continue; const A = new f.array.constructor(n * f.itemSize); let o = 0; for (const q of list) { const b = q.attributes[k]; if (b) { if (b.array.constructor === A.constructor) A.set(b.array, o); else for (let i = 0; i < b.count * f.itemSize; i++) A[o + i] = A instanceof Int8Array ? Math.round(b.array[i] * 127) : b.array[i]; } o += q.attributes.position.count * f.itemSize; } g.setAttribute(k, new THREE.BufferAttribute(A, f.itemSize, f.normalized)); }
  const I = n > 65535 ? new Uint32Array(t) : new Uint16Array(t); let o = 0, v = 0; for (const q of list) { const ix = q.index.array; for (let i = 0; i < ix.length; i++) I[o + i] = ix[i] + v; o += ix.length; v += q.attributes.position.count; } g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
