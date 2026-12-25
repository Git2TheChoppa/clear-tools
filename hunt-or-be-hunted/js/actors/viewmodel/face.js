// Details on the nose: whiskers with drops on them, a mouthful of leaves, and whoever decides to land there.
import * as THREE from 'three';
import { RNG, clamp, damp, lerp, noise2, smooth } from '../../core/math.js';
import { skin } from '../meshpack.js';
import { Model, lootMaterial, CLOTH, FEATHER, VINYL } from './kit.js';

const { sin, cos, abs, max, min, hypot, PI } = Math;

// ---- whiskers ----
const HAIR_V = /* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  attribute vec4 aAlong, aShape; uniform vec4 uBlow, uSize; varying vec4 vK; varying vec2 vQ; varying vec3 vP;
  void main() {
    float t = aAlong.w; vec3 transformed = position + vec3(sin(uBlow.w * 31.0 + aShape.w * 40.0) * 0.006, sin(uBlow.w * 23.0 + aShape.w * 70.0) * 0.004, 0.03) * uBlow.z * t * t;
    #include <skinbase_vertex>
    #include <skinning_vertex>
    vec4 p = viewMatrix * modelMatrix * vec4(transformed, 1.0); vK = vec4(t, 1.0, aShape.z, aShape.w); vQ = aShape.xy;
    if (aShape.z > 0.5) { float s = uSize.y * (0.0014 + 0.0016 * aShape.w); p.xy += aShape.xy * s * vec2(1.0, 1.25); p.y -= s * 0.6; p.z += 0.002; vK.y = step(0.05, uSize.y); }
    else { float px = -p.z * uSize.x, w = max(aShape.y, px * 0.6); p.xyz += normalize(cross(aAlong.xyz, p.xyz)) * aShape.x * w; vK.y = aShape.y / w; }
    vP = p.xyz; gl_Position = projectionMatrix * p;
  }`;
const HAIR_F = /* glsl */`
  uniform vec4 uSunDir, uSunCol, uSkyAmb, uGndAmb; uniform mat3 uEnvRot; varying vec4 vK; varying vec2 vQ; varying vec3 vP;
  void main() {
    vec3 sky = uSkyAmb.rgb * uSkyAmb.w * 0.31831, gnd = uGndAmb.rgb * uGndAmb.w * 0.31831, sun = uSunCol.rgb * uSunCol.w; float ahead = max(dot(uEnvRot * normalize(vP), uSunDir.xyz), 0.0);
    if (vK.z > 0.5) { float r = length(vQ), a = smoothstep(1.0, 0.8, r) * 0.9 * vK.y; if (a < 0.01) discard; vec3 c = mix(sky * 1.25, gnd * 0.6, smoothstep(-0.8, 0.5, vQ.y)) + sun * (0.6 * smoothstep(0.32, 0.0, length(vQ - vec2(-0.3, 0.4))) + 0.3 * pow(ahead, 5.0)); gl_FragColor = vec4(c * a, a); return; }
    float a = vK.y * smoothstep(1.0, 0.75, vK.x) * 0.95; vec3 c = mix(vec3(0.03, 0.024, 0.02), vec3(0.36, 0.31, 0.25), smoothstep(0.1, 0.8, vK.x)) * (sky * 0.7 + gnd * 0.4 + sun * 0.16) + sun * vec3(0.5, 0.42, 0.32) * pow(ahead, 6.0) * vK.x * 0.5; gl_FragColor = vec4(c * a, a);
  }`;
/** Bristles as ribbons that never get thinner than a pixel, each with a couple of places where a drop can hang. */
function whiskers(G, U, pack, body, bones) {
  const pos = [], along = [], shape = [], si = [], sw = [], idx = [], r = new RNG(5), P = body.attributes.position, I = body.attributes.skinIndex, W = body.attributes.skinWeight; let n = 0;
  for (const [x, y, z, a, b, c] of pack.meta.whiskers) {
    let near = 0, best = 1e9; for (let i = 0; i < P.count; i++) { const d = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2; if (d < best) { best = d; near = i; } } const L = r.range(0.05, 0.125), seed = r.next(), S = 6, hw = r.range(0.00028, 0.00045), droop = r.range(0.2, 0.75), back = r.range(-0.1, 0.5), at = (t) => [x + (a - 0.1 * a * t) * L * t, y + b * L * t - droop * L * t * t * 0.8, z + (c + back * t) * L * t];
    const put = (p, d, s) => { pos.push(...p); along.push(...d); shape.push(...s); for (let k = 0; k < 4; k++) { si.push(I.getComponent(near, k)); sw.push(W.getComponent(near, k)); } return n++; };
    for (let i = 0; i <= S; i++) { const t = i / S, p = at(t), q = at(t + 0.02), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = hypot(...d); for (const s of [-1, 1]) put(p, [d[0] / l, d[1] / l, d[2] / l, t], [s, hw * (1 - 0.7 * t), 0, seed]); if (i) { const k = n - 4; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
    if (r.chance(0.6)) { const t = r.chance(0.6) ? 0.97 : r.range(0.35, 0.8), p = at(t), k = n; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(p, [0, 0, 0, t], [u, v, 1, r.next() * 0.001 + seed]); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, d, m] of [['position', pos, 3], ['aAlong', along, 4], ['aShape', shape, 4], ['skinWeight', sw, 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(d), m)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(si), 4)); g.setIndex(idx); const uSize = { value: new THREE.Vector4(0.001, 0, 0, 0) }, u = { uSize, uBlow: U.uBlow, uEnvRot: U.uEnvRot }; for (const k of ['uSunDir', 'uSunCol', 'uSkyAmb', 'uGndAmb']) u[k] = G.u[k];
  const m = skin(g, new THREE.ShaderMaterial({ vertexShader: HAIR_V, fragmentShader: HAIR_F, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }), bones); m.renderOrder = 6; return { mesh: m, uSize };
}

// ---- things made with the modelling kit ----
const leafAt = (m, p, dir, up, len, wide, c) => { const [dx, dy, dz] = dir, s = [dy * up[2] - dz * up[1], dz * up[0] - dx * up[2], dx * up[1] - dy * up[0]], g = 0.8 + 0.4 * abs(noise2(p[0] * 90, p[1] * 90 + p[2] * 40)); m.ink(c.map((q) => q * g), 0.55, 0, CLOTH).sheet(2, 5, (u, v) => { const w = (u - 0.5) * wide * sin(PI * min(1, v * 0.92 + 0.06)) ** 0.8, k = abs(u - 0.5) * wide * 0.5 - v * v * len * 0.22; return [0, 1, 2].map((i) => p[i] + dir[i] * v * len + s[i] * w + up[i] * k); }, { uv: (u, v) => [u * wide, v * len], shade: (u) => (u === 0.5 ? 0.75 : 1) }); };
/** What is hanging out of your mouth: 'leafy' twigs, 'weed' dripping from the lake, or 'flower' spikes. */
function mouthful(kind) {
  const m = new Model(1), r = new RNG(kind.length * 7); for (const s of [-1, 1]) for (let k = 0; k < (kind === 'weed' ? 5 : 3); k++) {
    const y = -0.462 + r.range(-0.02, 0.025), z = -0.88 + r.range(-0.07, 0.05), out = kind === 'weed' ? r.range(0.15, 0.27) : r.range(0.13, 0.2), rise = kind === 'weed' ? r.range(-0.11, 0.01) : r.range(-0.03, 0.07), fwd = r.range(-0.08, 0.08), at = (t) => [s * (0.07 + out * t), y + rise * t * t + 0.02 * sin(t * 3), z + fwd * t]; const twig = kind === 'weed' ? [0.035, 0.06, 0.018] : [0.12, 0.065, 0.035]; m.ink(twig, 0.7).tube([0, 0.35, 0.7, 1].map((t) => [...at(t), kind === 'weed' ? 0.0022 : 0.0028 * (1 - 0.6 * t)]), { seg: 5, steps: 2 });
    for (let i = 0; i < (kind === 'flower' ? 9 : 7); i++) { const t = 0.42 + (i / 8) * 0.6, p = at(min(1, t)), e = r.range(-0.6, 0.6), up = r.sign(), d = [s * r.range(0.3, 0.9), up * r.range(0.25, 0.9), e], l = hypot(...d), dir = d.map((q) => q / l), nrm = [-dir[1] * s, dir[0] * s, 0.3], nl = hypot(...nrm); if (kind === 'flower' && i > 2) for (let j = 0; j < 3; j++) leafAt(m, p, [dir[0] * 0.5, sin(j * 2.1 + i), cos(j * 2.1 + i)], [s, 0, 0], 0.013, 0.012, [0.5, 0.06, 0.3]); else if (kind === 'weed') leafAt(m, p, [dir[0] * 0.7, -0.7, dir[2] * 0.5], [s * 0.9, 0.3, 0.2], r.range(0.05, 0.1), 0.007, [0.04, 0.075, 0.02]); else leafAt(m, p, dir, nrm.map((q) => q / nl), r.range(0.045, 0.075), r.range(0.013, 0.02), r.chance(0.3) ? [0.16, 0.24, 0.06] : [0.075, 0.15, 0.03]); }
  }
  if (kind === 'weed') m.at({ p: [0.245, -0.445, -0.9], r: [0.35, 0, -0.45], s: 1.25 }, () => { for (let i = 0; i < 14; i++) { const a = i * 2.4, t = i < 7 ? 0.5 : 1.0; leafAt(m, [0, 0, 0], [cos(a) * t, 1.1 - t * 0.55, sin(a) * t].map((q) => q * 0.8), [0, 1, 0], 0.034, 0.017, [0.72, 0.68, 0.62]); } m.ink([0.75, 0.42, 0.03], 0.6).at({ p: [0, 0.012, 0] }, () => m.ball(0.007)); });
  return m.geometry();
}
/** Alaska's unofficial state bird. Feet at the origin, facing -Z. */
function mosquito() {
  const m = new Model(1), dark = [0.055, 0.04, 0.03]; m.ink(dark, 0.6, 0, FEATHER); m.at({ p: [0, 0.0085, -0.003] }, () => m.ball([0.0019, 0.0021, 0.0028], { seg: 9 })); m.at({ p: [0, 0.0078, -0.0068] }, () => m.ball(0.0014, { seg: 8 })); m.at({ p: [0, 0.0072, 0.0052], r: [0.22, 0, 0] }, () => m.sheet(9, 8, (u, v) => { const a = u * 2 * PI, t = v * 2 - 1, w = 0.0016 * Math.sqrt(max(0, 1 - t ** 4)); return [cos(a) * w, sin(a) * w, t * 0.0068]; }, { loopU: true, tint: (u, v) => (Math.floor(v * 7.9) % 2 ? [0.3, 0.26, 0.2] : dark) }));
  m.ink(dark, 0.5).tube([[0, 0.0072, -0.0078], [0, 0.0035, -0.0112], [0, 0.0002, -0.0138]], { r: 0.00028, seg: 4, steps: 2 }); for (const s of [-1, 1]) { m.tube([[0, 0.0085, -0.0079], [s * 0.0028, 0.0095, -0.0115]], { r: 0.00022, seg: 3, steps: 1 }); for (const [a, l] of [[-0.9, 0.9], [0.1, 1], [1.05, 1.35]]) { const x = s * cos(a) * 0.0095 * l, z = sin(a) * 0.0115 * l; m.tube([[s * 0.0012, 0.0078, sin(a) * 0.0018 - 0.002], [x * 0.62, 0.0135, z * 0.55 - 0.002], [x * 0.95, 0.004, z * 0.9], [x * 1.12, 0, z * 1.1]], { r: 0.00027, seg: 3, steps: 2 }); } m.ink([0.42, 0.4, 0.36], 0.25, 0, VINYL).sheet(2, 5, (u, v) => { const w = 0.0036 * sin(PI * min(1, 0.08 + v * 0.9)) ** 0.7; return [s * (0.0008 + (u - 0.5) * w + v * 0.0052), 0.0106 + v * 0.0006, -0.0025 + v * 0.0125]; }); m.ink(dark, 0.5); } return m.geometry();
}
/** Mourning cloak: the first butterfly of the northern spring. */
function butterfly() {
  const m = new Model(1), dark = [0.03, 0.022, 0.018]; m.ink(dark, 0.8, 0, FEATHER).at({ p: [0, 0.006, 0], r: [0.1, 0, 0] }, () => m.ball([0.0021, 0.0022, 0.0105], { seg: 9 })); for (const s of [-1, 1]) {
    m.ink(dark, 0.6).tube([[0, 0.007, -0.0095], [s * 0.004, 0.012, -0.017], [s * 0.0065, 0.013, -0.021]], { r: 0.00025, seg: 3, steps: 2 }); for (const [z0, len, wide, sweep] of [[-0.005, 0.03, 0.021, -0.55], [0.003, 0.024, 0.022, 0.42]]) m.ink(dark, 0.75, 0, FEATHER).sheet(6, 6, (u, v) => { const a = (u - 0.5) * 1.35 * wide / 0.021 + sweep, R = len * v * (0.86 + 0.14 * cos((u - 0.5) * 2.4)) * (1 + 0.035 * sin(u * 22) * v); return [s * (0.0015 + cos(a) * R), 0.0075 + v * v * 0.007, z0 + sin(a) * R]; }, { tint: (u, v) => (v > 0.86 ? [0.62, 0.5, 0.24] : v > 0.74 && sin(u * 38) > 0.35 ? [0.05, 0.1, 0.38] : [0.062 + 0.03 * (1 - v), 0.021, 0.015]) }); } return m.geometry();
}
/** A birch leaf, lying there like something that has given up. */
function leaf() {
  const m = new Model(1), gold = [0.5, 0.31, 0.04], half = (v) => 0.0185 * max(0, sin(PI * min(1, v ** 0.62))) ** 0.85;
  m.ink(gold, 0.55, 0, CLOTH).sheet(14, 26, (u, v) => { const x = u * 2 - 1, w = half(v) * (1 + (abs(x) > 0.95 ? 0.13 * abs(sin(v * PI * 13)) : 0)); return [x * w, 0.0025 + 0.0035 * x * x + 0.05 * (v - 0.45) ** 3 + 0.0014 * sin(v * 11 + x * 3) + (x > 0.3 ? 0.006 * (x - 0.3) ** 2 * smooth(0.4, 0.75, v) * 4 : 0), (0.5 - v) * 0.052]; }, {
    tint: (u, v) => { const x = abs(u * 2 - 1), vein = smooth(0.9, 1, abs(cos((v - x * 0.16) * PI * 7))) * (1 - x * 0.6), mid = smooth(0.12, 0, x), n = noise2(u * 5 + 3, v * 7), brown = max(smooth(0.3, 0.55, noise2(u * 8 + 4, v * 9)), smooth(0.86, 1.05, x + n * 0.2) * 0.7), k = 0.82 + 0.3 * n + 0.3 * vein + 0.4 * mid; return gold.map((q, i) => lerp(q * k, [0.13, 0.06, 0.02][i], brown)); } });
  m.ink([0.3, 0.14, 0.035], 0.6).tube([[0, 0.002, 0.0255], [0.001, 0.0045, 0.034], [0.005, 0.01, 0.043]], { r: 0.0006, seg: 4, steps: 2 }); return m.geometry();
}

/** bones: named face bones. twitch(k): asks the nose to shake. */
const SCREEN = new THREE.Vector2();
export function createFace(G, U, scene, pack, body, skeleton, bones, twitch) {
  const hair = whiskers(G, U, pack, body, skeleton), material = lootMaterial(U), r = G.rng, prop = (g, parent) => { const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.renderOrder = 3; parent.add(m); return m; };
  const food = { leafy: null, weed: null, flower: null }, mouth = prop(mouthful('leafy'), bones.lip); food.leafy = mouth.geometry; mouth.position.set(0, 0, 0).sub(new THREE.Vector3(0, -0.47, -0.84)); let left = 0, whole = 1, fresh = 3, t = 0;
  // where feet can stand: the highest bit of hide near a point
  const perch = (x, z) => { const P = body.attributes.position; let y = -9; for (let i = 0; i < P.count; i++) if (abs(P.getX(i) - x) < 0.022 && abs(P.getZ(i) - z) < 0.022) y = max(y, P.getY(i)); return new THREE.Vector3(x, y, z).sub(new THREE.Vector3(0, -0.4, -0.74)); };
  const guests = [{ season: 3, make: mosquito, size: 1.55, spot: perch(0.034, -0.875), stay: [2.5, 6], buzz: 1 }, { season: 0, make: leaf, size: 1.15, spot: perch(-0.02, -0.68), stay: [9, 25], buzz: 0 }, { season: 2, make: butterfly, size: 1, spot: perch(-0.03, -0.85), stay: [5, 12], buzz: 0.4 }]; let guest = null, visitor = null, wait = r.range(10, 25), phase = 0, act = 'away', dwell = 0, startled = 0; const from = new THREE.Vector3(), at = new THREE.Vector3();
  function invite(P) { const s = Math.round(G.env.season) % 4, w = guests.find((q) => q.season === s); if (!w || G.env.rain > 0.2 || (s === 2 && G.env.night > 0.3) || P.swim > 0.1 || P.locked) return; guest = w; guest.g ??= guest.make(); if (!visitor) visitor = prop(guest.g, scene); visitor.geometry = guest.g; act = 'come'; phase = 0; const side = r.sign(); from.set(side * r.range(0.5, 0.9), guest.season ? r.range(0, 0.35) : 0.75, -1.25); }
  return {
    whiskers: hair.mesh, invite,
    /** A mouthful of something. kind: what was eaten. */
    eat(seconds, kind) { const f = kind === 'pondweed' || kind === 'lily' ? 'weed' : kind === 'fireweed' ? 'flower' : kind === 'lichen' || kind === 'mushroom' || kind === 'apple' ? null : 'leafy'; if (!f) { left = 0; return; } mouth.geometry = food[f] ??= mouthful(f); left = whole = seconds; },
    /** Shoo. */
    scare() { startled = 1; },
    update(dt, P, wet) {
      t += dt; const show = fresh > 0; if (show) fresh--; const cam = G.vm.camera, size = G.renderer.getDrawingBufferSize(SCREEN).y || 1080; hair.uSize.value.x = (2 * Math.tan(cam.fov * PI / 360)) / size; hair.uSize.value.y = damp(hair.uSize.value.y, smooth(0.12, 0.8, wet), 3, dt);
      // leaves work their way in, a bit with every chew
      mouth.visible = left > 0 || show; if (left > 0) { left -= dt; const k = clamp(left / whole), c = t * 11.5; mouth.scale.set(lerp(0.52, 1.05, k), 1, 1); mouth.rotation.set(sin(c) * 0.04, sin(c * 0.5) * 0.03, sin(c + 1) * 0.05); }
      if (act === 'away') { if (visitor) visitor.visible = show; if (show && !visitor) { visitor = prop(leaf(), scene); visitor.position.set(0, -0.3, -1); } if (P.speed < 1.5 && !P.winding && !P.charging && (wait -= dt) < 0) { wait = r.range(18, 55); invite(P); } startled = 0; return; }
      phase += dt; visitor.visible = true; const g = guest, rough = startled > 0 || P.speed > 4.5 || P.winding || P.charging; startled = 0; at.copy(g.spot).applyMatrix4(bones.nose.matrixWorld);
      if (act === 'come') { const T = g.season ? 2.4 : 3.2, k = min(1, phase / T), e = k * k * (3 - 2 * k), w = (1 - k) * min(1, k * 4); visitor.position.lerpVectors(from, at, e); visitor.position.x += w * (g.season ? noise2(t * 2.1, 3) * 0.3 : sin(t * 2.6) * 0.22); visitor.position.y += w * (g.season ? noise2(t * 2.4, 9) * 0.25 : abs(sin(t * 2.6)) * 0.07); visitor.rotation.set(g.season ? 0.25 * w : sin(t * 2.6) * 0.7 * w, g.season ? noise2(t * 1.1, 5) * 2 * w + 0.4 : 0.8 + phase * 0.9 * (1 - k), g.season ? 0 : cos(t * 2.6) * 0.8 * w); if (rough && k < 0.8) act = 'go'; else if (k >= 1) { act = 'sit'; dwell = r.range(...g.stay); phase = 0; } }
      else if (act === 'sit') { visitor.position.copy(at); visitor.rotation.set(bones.nose.rotation.x + (g.season === 3 ? 0.08 + 0.05 * sin(t * 1.6) : 0.12), g.season === 3 ? 0.5 + 0.15 * noise2(t * 0.5, 2) : 0.4, bones.nose.rotation.z); if (phase > dwell && g.season === 3 && dwell < 90) { dwell = 99; twitch(1); phase = 0; } if (rough || (dwell > 90 && phase > 0.16) || (dwell < 90 && phase > dwell)) { act = 'go'; phase = 0; from.copy(visitor.position); } }
      else { const k = phase; if (g.season) visitor.position.set(from.x + 0.5 * k * k + noise2(t * 4, 1) * 0.07 * k, from.y + 0.35 * k + noise2(t * 5, 7) * 0.08 * k, from.z - 0.5 * k); else visitor.position.set(from.x + 0.3 * k + 0.5 * k * k, from.y + 0.16 * k - 0.6 * k * k, from.z + (0.2 + P.speed * 0.3) * k); visitor.rotation.x += dt * (g.season ? 0 : 5); visitor.rotation.z += dt * (g.season ? 0 : 3); if (phase > 1.6 || visitor.position.z > -0.1) { act = 'away'; visitor.visible = false; } }
      const flying = act !== 'sit', flap = g.season === 0 ? 1 : g.season === 3 ? (flying ? 0.75 + 0.35 * sin(t * 300) : 1) : flying ? 0.25 + 0.75 * abs(sin(t * 21)) : 0.3 + 0.7 * smooth(-0.9, 0.3, sin(t * 1.7)); visitor.scale.set(g.size * flap, g.size * (g.season === 2 ? 2 - flap : 1), g.size);
    },
  };
}
