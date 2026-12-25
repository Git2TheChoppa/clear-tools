// What you see of yourself: a long furry nose, your own antlers, your breath, and the junk you have picked up along the way.
// Everything hangs in G.vm.scene in camera space (eyes at the origin looking down -Z). The head is driven by springs, so it has weight:
// it lags behind quick turns, overshoots, and gets thrown about by impacts.
//   viewmodel/skin.js   materials      viewmodel/dangle.js  junk on the tines, pendulums
//   viewmodel/puffs.js  breath, mud    viewmodel/face.js    whiskers, mouthfuls, visitors on the nose
//   viewmodel/tongue.js for nostrils and car doors
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, noise2, wrapPi, TAU } from '../core/math.js';
import { furGeometry } from '../render/fur.js';
import { unpackAll, makeSkeleton, skin } from './meshpack.js';
import { buildAntler } from './antlers.js';
import { LOOT_IDS, lootModel } from './loot.js';
import { rigUniforms, snoutMaterial, coatMaterial, rackMaterial } from './viewmodel/skin.js';
import { createDangle } from './viewmodel/dangle.js';
import { createPuffs, STEAM, DROP, MUD, SNOW, LEAF, BUBBLE } from './viewmodel/puffs.js';
import { createFace } from './viewmodel/face.js';
import { createTongue } from './viewmodel/tongue.js';
import { lootMaterial } from './viewmodel/kit.js';
import pack from './viewmodel/snout.js';

const { sin, abs, min, max, PI } = Math;

// Where one antler sits, for the right side; the left mirrors it. Metres and radians, k = scale.
const POSE = {
  rest: { x: 0.42, y: 0.15, z: -0.28, rx: -0.25, ry: -1.05, rz: 0.3, k: 0.8 },       // walking: palms in the top corners
  low: { x: 0.4, y: 0.16, z: -0.26, rx: -0.33, ry: -0.77, rz: 0.42, k: 0.85 },        // head down: tines close in on the target
  up: { x: 0.4, y: 0.1, z: -0.36, rx: -0.45, ry: -1.0, rz: 0.35, k: 0.85 },           // looking up into your own palms
  nub: { x: 0.215, y: 0.2, z: -0.17, rx: 0, ry: -1.1, rz: -1.27, k: 1.2 },             // spring: two velvet knobs peeking in from above
  young: { x: 0.33, y: 0.155, z: -0.27, rx: -0.25, ry: -1.0, rz: 0.22, k: 0.85 },     // a small rack, held a little closer
};
const mix = (out, a, b, t) => { for (const i in a) out[i] = lerp(a[i], b[i], t); return out; };

/** A damped spring that can be kicked. hz = how fast it swings, damping 1 = no overshoot. */
class Spring {
  constructor(hz, damping) { this.w = hz * TAU; this.d = damping; this.x = 0; this.v = 0; this.to = 0; }
  step(h) { this.v += (this.w * this.w * (this.to - this.x) - 2 * this.d * this.w * this.v) * h; this.x += this.v * h; }
}

export function create(G) {
  const root = new THREE.Group(), U = rigUniforms(G), Q = G.quality, rng = G.rng; root.name = 'viewmodel'; G.vm.scene.add(root);

  // ---- snout ----
  const [near, far, pelt, peltLight] = unpackAll(pack), bones = makeSkeleton(pack), hide = skin(near, snoutMaterial(G, U), bones), fur = skin(furGeometry(pelt, 12), coatMaterial(G, U, 12), bones), B = bones.by; root.add(bones.root, hide, fur); hide.renderOrder = 1; fur.renderOrder = 2;

  // ---- antlers: both in one mesh, one bone each ----
  const rackBones = [-1, 1].map((side) => { const b = new THREE.Bone(); b.side = side; root.add(b); return b; }), rackSkin = { skeleton: new THREE.Skeleton(rackBones, [new THREE.Matrix4(), new THREE.Matrix4()]) };
  const rack = skin(new THREE.BufferGeometry(), rackMaterial(G, U), rackSkin); rack.renderOrder = 0; root.add(rack); let spec = { size: 0, left: true, right: true };
  const small = () => smooth(0.75, 0.4, spec.size);
  const sidesOf = (a) => [-1, 1].filter((side) => a.size > 0 && (side < 0 ? a.left : a.right) !== false), grown = (a, side) => [side, buildAntler({ ...a, side, detail: Q.tier === 'low' ? 1 : 2 })];
  let growing = null;            // a small growth step, spread over three frames so that a mouthful of willow never stutters
  function growRack(parts = sidesOf(spec).map((side) => grown(spec, side))) {
    growing = null; mix(calmly, POSE.rest, POSE.young, small()); const nub = smooth(0.25, 0.2, spec.size); mix(calmly, calmly, POSE.nub, nub); calmly.k *= 1 - 0.2 * nub * smooth(0.06, 0.12, spec.size);
    rack.geometry.dispose(); rack.visible = parts.length > 0; if (rack.visible) rack.geometry = joinPair(parts);
  }
  function growSlowly() {
    if (growing.sides.length) growing.parts.push(grown(growing.to, growing.sides.pop())); else { const { to, parts } = growing; spec = to; growRack(parts); hangJunk(); }
  }

  /** 0 on normal screens .. 1 on a phone held upright, where the head has to fit a much narrower picture. */
  const narrow = () => smooth(1.4, 0.46, G.vm.camera.aspect), slim = { k: 1, y: 0 };

  // ---- springs ----
  const S = { rx: new Spring(2.1, 0.5), ry: new Spring(1.7, 0.42), rz: new Spring(1.5, 0.38), x: new Spring(2.0, 0.55), y: new Spring(2.3, 0.5), z: new Spring(2.6, 0.42) }, flare = new Spring(4, 0.45), twitch = new Spring(7, 0.3), lift = new Spring(2.6, 0.6), springs = [...Object.values(S), flare, twitch, lift];
  const calmly = { ...POSE.rest }, p = { ...POSE.rest }, eul = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), W = new THREE.Vector3();
  let yaw = 0, pitch = 0, turn = 0, nod = 0, t = 0, low = 0, chew = 0, roar = 0, nextTwitch = 3, breathAt = 0, aspect = 0, hitAt = -9, puffT = 0, dripT = 0, wasOut = false, shedSnow = 0;
  const kick = (o) => { for (const i in o) S[i].v += o[i]; };

  // ---- junk, particles, face ----
  const calm = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }, junk = createDangle(G, U, G.vm.scene, root, rack, rackBones, (side, M, low) => { seat(side, low ? mix(p, calmly, POSE.low, 1 - 0.7 * small()) : calmly, 0, calm.p, calm.q, calm.s); return M.compose(calm.p, calm.q, calm.s); }, kick);
  const puffs = createPuffs(G, U, G.vm.scene), face = createFace(G, U, G.vm.scene, pack, near, bones, B, (k) => { twitch.v += 34 * k * rng.sign(); flare.v += 14 * k; kick({ rz: 0.5 * rng.sign() }); }); root.add(face.whiskers);
  const tongue = createTongue(G, root, lootMaterial(U), slim); let bird = false;
  let worn = []; const junkDetail = () => (Q.tier === 'low' ? 0 : 1), hangJunk = () => junk.set(worn, spec, junkDetail());
  // Trophies are modelled ahead of time, one by one while the browser is idle, so that the first of its kind does not cost a frame when it lands.
  const whenIdle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 800)), toMake = [...LOOT_IDS], makeOne = () => { if (toMake.length) { lootModel(toMake.pop(), junkDetail()); whenIdle(makeOne); } }; whenIdle(makeOne);

  function moveHead(dt, P) {
    const set = G.save?.data?.settings?.bob ?? 1, go = min(1, P.speed / 5), run = P.charging || P.speed > 7.5, ph = P.gait * TAU, locked = P.locked?.type === 'lock', inv = dt > 0 ? 1 / dt : 0;
    turn = damp(turn, clamp(wrapPi(P.yaw - yaw) * inv, -7, 7), 16, dt); nod = damp(nod, clamp((P.pitch - pitch) * inv, -5, 5), 16, dt); yaw = P.yaw; pitch = P.pitch;
    low = damp(low, P.charging || locked ? 1 : smooth(0, 1, P.windup), P.charging ? 14 : P.winding || locked ? 10 : 6, dt); const tense = P.winding ? smooth(0.45, 1, P.windup) : P.charging ? 0.55 : locked ? 0.45 : 0, shiver = tense * 0.006, breathe = sin(breathAt * TAU), odd = spec.left === spec.right || spec.size < 0.2 ? 0 : spec.left ? 1 : -1;
    S.rx.to = nod * -0.035 + breathe * 0.006 + sin(ph * (run ? 1 : 2) + 0.8) * 0.02 * go * set - low * 0.1 + P.sniff * 0.05 + lift.x * 0.19 + (P.exhausted ? -0.05 + breathe * 0.02 : 0) - (P.alive === false ? 0.35 : 0);
    S.ry.to = turn * -0.045 + sin(ph) * 0.012 * go * set; S.rz.to = turn * 0.03 + sin(ph + 0.6) * 0.014 * go * set + odd * (0.05 + 0.02 * sin(t * 1.7));
    S.x.to = turn * 0.012 + sin(ph) * 0.007 * go * set; S.y.to = nod * 0.01 + breathe * 0.0022 - abs(sin(ph * (run ? 0.5 : 1))) * 0.012 * go * set - low * 0.035 + P.sniff * 0.012; S.z.to = 0.09 * tongue.pull; S.rx.to += 0.13 * tongue.pull + 0.11 * tongue.stroke; S.rz.to += 0.025 * tongue.across;
    if (P.swipeT > 0) { const k = 1 - P.swipeT / 0.5, a = sin(min(1, k * 1.5) * PI * 2) * (1 - k); S.ry.to += P.swipeSide * a * 0.5; S.rz.to -= P.swipeSide * a * 0.35; S.x.to -= P.swipeSide * a * 0.1; }
    if (P.stun > 0) { const k = min(1, P.stun); S.rz.to += sin(t * 11) * 0.09 * k; S.ry.to += sin(t * 8.3 + 1) * 0.08 * k; S.rx.to += sin(t * 9.7 + 2) * 0.05 * k; }
    const n = max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) for (const s of springs) s.step(h);
    root.position.set(S.x.x + noise2(t * 21, 3) * shiver, S.y.x + noise2(t * 23, 9) * shiver, S.z.x); root.rotation.set(S.rx.x + noise2(t * 19, 5) * shiver * 1.4, S.ry.x, S.rz.x + noise2(t * 17, 1) * shiver * 1.6, 'YXZ'); return tense;
  }
  /** Put one antler where a pose says: spread out a bit on wide screens, small and close together on tall ones. */
  function seat(side, o, q, pos, quat, scale) {
    const wide = max(0, G.vm.camera.aspect / 1.778 - 1), n = narrow(); pos.set(side * o.x * (1 + wide * 0.55) * (1 - 0.56 * n), o.y + 0.05 * n, o.z);
    eul.set(o.rx + noise2(t * 27, side) * q, -side * (o.ry + noise2(t * 25, side + 4) * q), side * o.rz, 'YXZ'); quat.setFromEuler(eul); scale.setScalar(o.k * (1 - 0.42 * n));
  }
  function moveRack(P, tense) {
    const up = smooth(0.15, 1.05, P.pitch) * (1 - low), down = smooth(-0.1, -0.9, P.pitch) * (1 - low); mix(p, calmly, POSE.low, low * (1 - 0.7 * small())); if (up > 0) mix(p, p, POSE.up, up); p.y += down * 0.12;
    for (const b of rackBones) { seat(b.side, p, tense * 0.012, b.position, b.quaternion, b.scale); b.updateMatrix(); } root.updateMatrix();
  }
  function moveFace(dt, P) {
    const hard = P.exhausted ? 1.6 : 1, rate = (P.charging ? 1.6 : 0.24 + 0.09 * P.speed) * hard * (P.sniff > 0.4 ? 5 : 1); if (!P.underwater) breathAt += dt * rate;
    if ((nextTwitch -= dt) < 0) { nextTwitch = rng.range(2, 7); twitch.v += 14 * rng.sign(); } chew = max(0, chew - dt); roar = max(0, roar - dt);
    const inhale = sin(breathAt * TAU), c = min(1, chew * 2), cy = t * 11.5, open = min(1, roar), graze = P.eating || 0; flare.to = 0.25 * inhale + P.sniff * (0.55 + 0.45 * inhale) + low * 0.8 + open * 1.2; lift.to = roar > 0.4 ? 1 : 0;
    B.nose.rotation.set(-0.05 * low - 0.14 * open + P.sniff * 0.05 * sin(t * 13) - graze * 0.08, twitch.x * 0.05 + c * sin(cy) * 0.045 - tongue.across * 0.05, twitch.x * 0.07 + c * sin(cy + 0.5) * 0.05 + P.sniff * 0.05 * sin(t * 17)); B.nose.position.y = B.nose.rest.y + c * 0.006 * sin(cy * 2) + P.sniff * 0.008;
    B.lip.rotation.set(-0.3 * open + graze * 0.12, c * sin(cy + 0.4) * 0.12, 0); B.lip.position.z = B.lip.rest.z - 0.035 * tongue.pull; for (const [b, s] of nostrils) { const f = clamp(flare.x, -0.4, 1.6); b.scale.setScalar(1 + 0.16 * f); b.position.x = b.rest.x + s * 0.007 * f; }
  }
  const nostrils = [[B.nostrilL, -1], [B.nostrilR, 1]];

  // ---- weather on the coat ----
  /** Rain and lakes soak it, snow settles and melts, mud dries and then flakes off. All 0..1. */
  const coat = { wet: 0, snow: 0, mud: 0, dry: 0 };
  function weather(dt, P) {
    const e = G.env, dip = P.swim > 0.5 || P.underwater;
    coat.wet = dip ? damp(coat.wet, 1, 3, dt) : e.rain > 0.02 ? damp(coat.wet, max(coat.wet, min(1, e.rain * 1.2)), 0.15, dt) : max(0, coat.wet - dt / 50);
    if (dip) { coat.snow = damp(coat.snow, 0, 4, dt); coat.mud = damp(coat.mud, 0, 1.2, dt); } else if (e.snowfall > 0.02 && P.speed < 7) coat.snow = damp(coat.snow, max(coat.snow, 0.22 + e.snowfall * 0.42), 0.05, dt);
    else if (coat.snow > 0) { coat.snow = max(0, coat.snow - dt * (P.speed > 7 ? 0.12 : 0.025)); coat.wet = max(coat.wet, min(0.35, coat.snow * 2)); }
    if (coat.mud > 0) { coat.dry = min(1, coat.dry + (dt / 40) * (1 - coat.wet)); const flake = dt * (coat.dry > 0.75 ? 0.012 : 0); if (flake && rng.chance(dt * 1.2)) at(rng.range(-0.1, 0.1), -0.26, -0.7, (x, y, z) => puffs.emit(MUD, P, x, y, z, rng.range(-0.3, 0.3), 0.2, 0.1, { size: 0.006, life: 0.8 })); coat.mud = max(0, coat.mud - flake - dt * e.rain * 0.05); }
    U.uCoat.value.set(coat.wet, coat.snow, coat.mud, coat.dry);
  }

  // ---- breath and flying bits ----
  /** Run fn with a point of the face as it is right now in the view. */
  const at = (x, y, z, fn) => { V.set(x * slim.k, y * slim.k + slim.y, z).applyMatrix4(root.matrix); fn(V.x, V.y, V.z); };
  /** Steam out of both nostrils. */
  function blow(P, n, speed, alpha, life) {
    for (const [, s] of nostrils) for (let i = 0; i < n; i++) at(s * 0.13, -0.36, -0.93, (x, y, z) => { const v = speed * (n > 1 ? lerp(0.35, 1, (i + rng.next()) / n) : 1); puffs.emit(STEAM, P, x, y, z, s * v * rng.range(0.55, 0.95), -v * rng.range(0.02, 0.28), -v * rng.range(0.35, 0.7), { size: rng.range(0.024, 0.045), life, alpha, carry: 0.9 }); });
  }
  /** How well you can see your own breath, 0..1. */
  function chill(P) { const e = G.env, s = Math.round(e.season) % 4, dark = max(smooth(9.5, 6, e.tod), smooth(18.5, 21.5, e.tod)); return clamp([0.18 + 0.75 * dark, 0.95, 0.1 + 0.7 * dark, 0.22 * dark][s] + (P.exhausted ? 0.35 : 0) + (P.charging || P.speed > 8 ? 0.15 : 0)); }
  const snows = () => { const n = Math.ceil(coat.snow * 16); for (let i = 0; i < n; i++) { const s = rng.sign(); puffs.emit(SNOW, G.player, s * rng.range(0.25, 0.6), rng.range(0.15, 0.5), -rng.range(0.5, 0.9), s * rng.range(-0.4, 0.5), rng.range(-0.3, 0.9), rng.range(-0.6, 0.3), { size: rng.range(0.008, 0.03), life: 1.1 }); } coat.snow *= 0.35; };
  function air(dt, P) {
    const out = sin(breathAt * TAU) < -0.25, cold = chill(P);
    if (P.underwater) { if ((puffT -= dt) < 0) { puffT = rng.chance(0.7) ? rng.range(0.03, 0.09) : rng.range(0.5, 1.4); for (const [, s] of nostrils) at(s * 0.12, -0.36, -0.93, (x, y, z) => puffs.emit(BUBBLE, P, x, y, z, s * rng.range(0, 0.25), 0.3, rng.range(-0.5, 0), { size: rng.range(0.004, 0.014), life: 1.3, carry: 0.6 })); } }
    else if (roar > 0.5) { if ((puffT -= dt) < 0) { puffT = 0.04; const s = rng.sign(); at(s * rng.range(0.06, 0.15), -0.47, -1.02, (x, y, z) => puffs.emit(STEAM, P, x, y, z, s * rng.range(0, 0.9), rng.range(0.5, 1.5), -rng.range(1.2, 2.6), { size: 0.05, life: 1.7, alpha: 0.16 + 0.26 * cold })); } }
    else if (out && cold > 0.12 && P.swim < 0.5) { if (!wasOut) puffT = 0; if ((puffT -= dt) < 0) { puffT = P.speed > 6 || P.exhausted ? 0.07 : 0.16; blow(P, 1, P.exhausted ? 1.5 : 0.85, 0.24 * cold, 1.6); } } wasOut = out;
    if (coat.wet > 0.45 && !P.underwater && (dripT -= dt) < 0) { dripT = rng.range(0.1, 0.55) / coat.wet; if (rng.chance(0.55)) at(rng.range(-0.09, 0.09), -0.5, -0.94, (x, y, z) => puffs.emit(DROP, P, x, y, z, 0, 0, 0, { size: 0.0035, life: 0.7 })); else if (junk.anywhere(W)) puffs.emit(DROP, P, W.x, W.y - 0.02, W.z, 0, 0, 0, { size: 0.004, life: 0.8 }); }
    if (shedSnow > 0) { shedSnow = 0; snows(); }
  }
  /** Standing about with nothing in your mouth and nobody on your nose. */
  const idle = (P) => P.speed < 1.2 && !P.winding && !P.charging && !P.locked && P.sniff < 0.1 && P.swim < 0.3 && !(P.stun > 0) && P.alive !== false && chew <= 0 && roar <= 0 && !bird;
  /** Lumps of something thrown up from below, or shaken down from above. */
  function fling(kind, P, n, size, fromAbove, life = 1.1) { for (let i = 0; i < n; i++) { const s = rng.sign(), x = s * rng.range(0.12, 0.7); if (fromAbove) puffs.emit(kind, P, x, rng.range(0.35, 0.75), -rng.range(0.7, 1.4), rng.range(-0.6, 0.6), rng.range(-1, 0.4), rng.range(-0.3, 0.5), { size: size * rng.range(0.6, 1.3), life, carry: 0.6 }); else puffs.emit(kind, P, x * 0.8, -0.62, -rng.range(0.7, 1.1), -s * rng.range(-0.8, 0.5), rng.range(1.6, 4.2), rng.range(-0.4, 0.8), { size: size * rng.range(0.4, 1.4), life }); } }

  function applyQuality() {
    const lowEnd = Q.tier === 'low'; hide.geometry = lowEnd ? far : near; fur.visible = Q.fur > 0; if (Q.fur) { fur.geometry.dispose(); fur.geometry = furGeometry(Q.fur > 9 ? pelt : peltLight, Q.fur); fur.material.fur.uShells.value = Q.fur; } face.whiskers.visible = !lowEnd; puffs.limit(Q.particles); growRack(); hangJunk();
  }
  G.events.on('quality', applyQuality); applyQuality();

  const api = {
    root, coat,
    /** {size, points, seed, velvet, left, right}. Cheap when nothing changed. */
    setAntlers(s) {
      if (!s) return; const n = { size: s.size || 0, points: s.points | 0, seed: s.seed ?? 1, velvet: s.velvet || 0, left: s.left !== false, right: s.right !== false }; const now = growing?.to || spec; let same = true; for (const k in n) if (n[k] !== now[k]) same = false; if (same) return;
      if (n.size && spec.size && abs(n.size - spec.size) < 0.12 && n.left === spec.left && n.right === spec.right) { growing = { to: n, sides: sidesOf(n), parts: [] }; return; } spec = n; growRack(); hangJunk();
    },
    /** Ids of the items worn, oldest first. New ones fly in and land with a jolt, lost ones drop off. */
    setLoot(ids) { worn = (ids || []).slice(); hangJunk(); },
    /** You hit something with your head, 0..1. */
    impact(strength = 1) { const s = rng.sign(); hitAt = t; kick({ rx: 4.2 * strength, z: 1.6 * strength, y: 0.6 * strength, rz: s * 1.5 * strength, ry: s * 0.8 * strength }); junk.jolt(strength); face.scare(); if (coat.snow > 0.12) shedSnow = 1; },
    snort(power = 1) { flare.v += 16 * power; kick({ rx: -0.5 * power, y: -0.1 * power }); face.scare(); if (!G.player.underwater) blow(G.player, Math.round(3 + 4 * power), 3.4 * power, 0.26 + 0.2 * chill(G.player), 1.25); },
    bite() { chew = 1.7; kick({ rx: -0.7, y: -0.16 }); face.eat(1.7, 'willow'); },
    bellow() { roar = 1.8; face.scare(); },
    /** Tongue out: one long stroke up whatever is in front of you, or with 'nose' a wipe across your own nostrils. If 'lick:stuck' follows a stroke, it stays there until 'lick:free'. */
    lick(what) { if (what === 'nose') tongue.wipe(); else tongue.lick(); face.scare(); return true; },
    splatter(kind, amount = 1) {
      const P = G.player; if (kind === 'mud') { coat.dry = lerp(coat.dry, 0, min(1, amount)); coat.mud = min(1, coat.mud + amount * 0.75); fling(MUD, P, Math.round(4 + 12 * amount), 0.022, false); } else if (kind === 'snow') { coat.snow = min(1, coat.snow + amount * 0.3); fling(SNOW, P, Math.round(4 + 12 * amount), 0.03, false); }
      else if (kind === 'leaf') fling(LEAF, P, Math.round(3 + 9 * amount), 0.026, true, 2.6); else if (kind === 'water') { coat.wet = min(1, coat.wet + amount * 0.5); fling(DROP, P, Math.round(4 + 14 * amount), 0.006, false, 0.9); }
    },
    /** Have whoever is in season come and sit on your nose now (mosquito, birch leaf, butterfly). They also come by themselves. */
    visit() { face.invite(G.player); },
    update(dt, P) {
      const show = !P.hideRig; root.visible = show; junk.show(show); if (!show) { puffs.mesh.visible = false; junk.rest(); return; } if (abs(G.vm.camera.aspect - aspect) > 0.02) { aspect = G.vm.camera.aspect; slim.k = 1 - 0.3 * narrow(); slim.y = (slim.k - 1) * 0.35; bones.root.scale.set(slim.k, slim.k, 1); bones.root.position.y = slim.y + slim.k * bones.root.rest.y; junk.refit(); }
      if (growing) growSlowly(); dt = min(dt, 0.1); t += dt; U.uEnvRot.value.setFromMatrix4(G.camera.matrixWorld); const tense = moveHead(dt, P); moveRack(P, tense); moveFace(dt, P); weather(dt, P); junk.update(dt, P); air(dt, P); root.updateMatrixWorld(true); face.update(dt, P, coat.wet); tongue.update(dt, idle(P)); puffs.update(dt);
      const w = U.uBlow.value, sp = P.speed / 12; w.set(0, sp * 0.25, 0.75 * sp + 0.08 + 0.1 * G.env.windStrength, t);
    },
  };

  // ---- the rest of the body ----
  const on = (name, fn) => G.events.on(name, (e) => { if (!G.player.hideRig) fn(e || {}); }), alone = () => t - hitAt > 0.15;      // alone: this knock has not been felt already
  on('player:bellow', () => api.bellow()); on('player:paw', () => { api.snort(0.45); kick({ y: -0.3, rx: -0.4 }); }); on('player:ready', () => api.snort(0.75)); on('player:charge:start', ({ power = 0.7 }) => { api.snort(0.6 + 0.5 * power); kick({ rx: -0.6 }); });
  on('player:kick', () => { kick({ rx: -2.4, y: -0.45, z: -0.6 }); junk.jolt(0.5); }); on('player:jump', () => kick({ y: -0.35, rx: 0.5 })); on('player:land', ({ v = 4 }) => { kick({ y: -0.13 * v, rx: -0.3 * v }); junk.jolt(min(1, v * 0.09)); });
  on('player:hurt', ({ dir, dmg = 20 }) => { const k = clamp(dmg / 30, 0.4, 1.3), s = dir === null || dir === undefined ? 0 : sin(wrapPi(dir - G.player.yaw)); kick({ rx: 1.6 * k, ry: -s * 2.6 * k, rz: s * 2.8 * k, z: 0.7 * k }); flare.v += 12 * k; junk.jolt(0.6 * k); face.scare(); });
  on('player:surface', () => { coat.wet = 1; api.snort(1); fling(DROP, G.player, 16, 0.006, false, 0.9); fling(DROP, G.player, 14, 0.006, true, 0.9); kick({ rx: 1.4, rz: 1.6 }); }); on('eat', ({ kind }) => { face.eat(1.7, kind); if (rng.chance(0.4)) tongue.soon(2.1); });
  on('lick:stuck', () => tongue.stick()); on('lick:pull', ({ k = 0 }) => tongue.tug(k)); on('lick:free', () => { tongue.free(); chew = 1.6; kick({ rx: 3.2, z: 1.5, rz: 1.8 * rng.sign() }); junk.jolt(0.7); for (let i = 0; i < 7; i++) at(rng.range(-0.05, 0.05), -0.42, -1.1, (x, y, z) => puffs.emit(DROP, G.player, x, y, z, rng.range(-0.8, 0.8), rng.range(0.4, 1.8), rng.range(-0.6, 0.6), { size: 0.005, life: 0.7 })); });
  for (const name of ['day:end', 'player:death']) G.events.on(name, () => tongue.free()); G.events.on('wild:perch', ({ on: here }) => { bird = here; });
  const rammed = (speed, green) => { const k = clamp(speed / 12); if (alone() && k > 0.12) api.impact(max(0.3, k)); if (green && k > 0.25) { const s = Math.round(G.env.season) % 4; if (s === 1) fling(SNOW, G.player, 14, 0.028, true, 1.4); else if (s !== 2) fling(LEAF, G.player, 9, 0.026, true, 2.6); } }; on('tree:ram', ({ force = 8 }) => rammed(force, true)); on('tree:smash', () => rammed(7, true)); on('prop:ram', ({ force = 8 }) => rammed(force, false));
  on('player:step', ({ surface, running }) => { if (!running) return; const P = G.player; if (surface === 'mud' && rng.chance(0.55)) { fling(MUD, P, 2, 0.014, false, 0.8); coat.mud = min(0.7, coat.mud + 0.015); coat.dry *= 0.97; } else if (surface === 'water' || surface === 'shallow') { fling(DROP, P, 3, 0.006, false, 0.7); coat.wet = min(1, coat.wet + 0.04); } else if (surface === 'snow' && rng.chance(0.6)) fling(SNOW, P, 2, 0.012, false, 0.8); });
  on('season', () => { coat.snow = coat.mud = coat.dry = 0; });
  return api;
}

/** Merge a left and a right antler into one geometry whose skin index says which side it belongs to. */
function joinPair(parts) {
  const g = new THREE.BufferGeometry(); let nv = 0, ni = 0; for (const [, a] of parts) { nv += a.attributes.position.count; ni += a.index.count; }
  for (const name in parts[0][1].attributes) { const k = parts[0][1].attributes[name].itemSize, out = new Float32Array(nv * k); let o = 0; for (const [, a] of parts) { out.set(a.attributes[name].array, o); o += a.attributes[name].array.length; } g.setAttribute(name, new THREE.BufferAttribute(out, k)); }
  const si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni); let v = 0, i = 0;
  for (const [side, a] of parts) { const n = a.attributes.position.count, src = a.index.array; for (let j = 0; j < n; j++) { si[(v + j) * 4] = side > 0 ? 1 : 0; sw[(v + j) * 4] = 255; } for (let j = 0; j < src.length; j++) idx[i++] = src[j] + v; v += n; a.dispose(); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
