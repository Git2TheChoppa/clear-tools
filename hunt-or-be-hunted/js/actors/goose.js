// A Canada goose, close enough to your face to matter. Mesh from tools/bake-goose.mjs; plumage is drawn in the shader from rest-pose position.
import * as THREE from 'three';
import pack from './goosemesh.js';
import { unpackAll, makeSkeleton, skin } from './meshpack.js';
import { noiseTexture } from '../render/noisetex.js';
import { clamp, damp, lerp, smooth, RNG } from '../core/math.js';
import { groundShade } from './shade.js';

let kit = null;
function build(G) {
  if (kit) return kit; const lods = unpackAll(pack);
  const body = new THREE.MeshStandardMaterial({ roughness: 0.78 }); body.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTexture(G) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aExtra; varying vec3 vRest; varying vec4 vX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vX = aExtra;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uNoise; varying vec3 vRest; varying vec4 vX; float gH, gRough;
      // Overlapping round-tipped feathers. x = distance in from the edge 0..1, y = height, z = random per feather
      vec3 plume(vec2 p){ float k = floor(p.y); for (int i = 0; i < 2; i++) { float j = k - 1.0 + float(i), y = p.y - j, id = floor(p.x + 0.5 * mod(j, 2.0)), x = fract(p.x + 0.5 * mod(j, 2.0)) - 0.5; float e = 1.0 - length(vec2(x / 0.56, max(0.0, y - 0.62) / 0.74)); if (e > 0.0 || i == 1) return vec3(clamp(e, 0.0, 1.0), y * 0.6 + (1.0 - x * x * 3.0) * 0.4, fract(sin(id * 12.99 + j * 78.23) * 43758.5)); } return vec3(0.0); }
      vec3 goose(){
        vec3 p = vRest; float n = texture2D(uNoise, p.zy * 3.1 + p.x).r - 0.5, fine = texture2D(uNoise, vec2(p.z * 5.0, p.y * 5.0 + p.x * 3.0)).b - 0.5; gRough = 0.82;
        float th = atan(abs(p.x), p.y - 0.4); vec3 f = plume(p.z < -0.15 ? vec2(p.x * 25.0, (0.62 - p.y) * 27.0 + p.x * p.x * 40.0) : vec2(th * 2.7, (p.z + 0.3) * 24.0)); float wing = smoothstep(0.35, 0.65, vX.w); if (wing > 0.5) f = plume(vec2((p.y - 0.3) * 24.0 + p.z * 5.0, (p.z + 0.3) * 15.0)); gH = f.y * 0.0035 * mix(0.45, 1.0, smoothstep(-0.12, 0.0, p.z)) * smoothstep(0.0, 0.03, abs(p.z + 0.15));
        float fringe = smoothstep(0.36, 0.05, f.x);
        vec3 back = mix(vec3(0.088, 0.064, 0.046) * (0.75 + 0.5 * f.z), vec3(0.31, 0.25, 0.19), fringe * 0.85), breast = mix(vec3(0.42, 0.357, 0.287), vec3(0.485, 0.416, 0.338), fringe) * (0.95 + 0.1 * f.z), white = vec3(0.74, 0.72, 0.68);
        vec3 c = mix(back, breast, smoothstep(-0.02, -0.15, p.z + n * 0.06) * smoothstep(0.56, 0.44, p.y)); c = mix(c, mix(back, breast, 0.55), smoothstep(0.42, 0.36, p.y + n * 0.05) * (1.0 - wing));
        c = mix(c, white, smoothstep(0.375, 0.335, p.y + n * 0.05) * smoothstep(-0.02, 0.09, p.z)); c = mix(c, white, smoothstep(0.17, 0.22, p.z) * smoothstep(0.47, 0.43, p.y) * (1.0 - wing)); c = mix(c, white, smoothstep(0.255, 0.275, p.z + n * 0.01) * smoothstep(0.335, 0.31, p.z) * (1.0 - wing));
        if (wing > 0.5) c = mix(c, vec3(0.03, 0.024, 0.019) * (0.8 + f.z * 0.6) + fringe * 0.06, smoothstep(0.13, 0.2, p.z)); c = mix(c, vec3(0.017), smoothstep(0.325, 0.335, p.z) * (1.0 - wing));
        // the black stocking, with its sharp hem, and the white chinstrap
        float sock = smoothstep(-0.006, 0.006, dot(p - vec3(0.0, 0.523, -0.232), normalize(vec3(0.0, 0.86, -0.5))) + n * 0.012) * step(p.z, -0.1); vec3 ink = vec3(0.0125, 0.0115, 0.0105) * (1.0 + fine * 1.2); c = mix(c, ink, sock); if (sock > 0.5) { gH = texture2D(uNoise, vec2(atan(p.x, -p.z - 0.29) * 1.5, p.y * 2.0)).b * 0.0005; gRough = 0.7; }
        float strap = length(vec2((p.z + 0.302 - (p.y - 0.89) * 0.25) / 0.0235, (p.y - 0.888) / 0.034)); c = mix(c, white * 0.92, smoothstep(1.06, 0.94, strap + n * 0.18) * step(0.84, p.y));
        float lid = length(vec3(abs(p.x), p.yz) - vec3(0.0285, 0.9225, -0.336)); c = mix(c, vec3(0.3, 0.27, 0.23), smoothstep(0.0125, 0.0105, lid) * smoothstep(0.928, 0.92, p.y)); float horn = smoothstep(0.45, 0.6, vX.z); c = mix(c, vec3(0.014, 0.0135, 0.0135), horn); gRough = mix(gRough, 0.42, horn); gH *= 1.0 - horn; return c * mix(0.45, 1.0, vX.x) * (1.0 + fine * 0.25);
      }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = goose();')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), fade = smoothstep(7.0, 2.0, length(vViewPosition)); float px = max(length(dx), length(dy)); vec2 dh = vec2(dFdx(gH), dFdy(gH)); dh *= step(length(dh), 0.3 * px); vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2) * fade; normal = normalize(abs(det) * normal - gr); }`);
  };
  // Wings: every feather is a small cambered blade. Built for the right wing, mirrored for the left.
  const wing = (outer) => {
    const P = [], N = [], C = [], I = [], rng = new RNG(outer ? 5 : 3); const blade = (x, z, ang, len, w, y, col, tip) => { const dx = Math.sin(ang), dz = Math.cos(ang), b = P.length / 3; const prof = [0.55, 0.95, 1, 0.42], at = [0, 0.4, 0.82, 1]; for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++) { const l = at[r] * len, s = (c * w * prof[r]) / 2; P.push(x + dx * l + dz * s, y - Math.abs(c) * w * 0.14 - at[r] * at[r] * len * 0.05, z + dz * l - dx * s); N.push(c * dz * 0.3, 1, -c * dx * 0.3); const k = (c ? 1.0 : 0.72) * (0.86 + rng.range(0, 0.28)), t = r === 3 || (c && r === 2) ? tip : 0; C.push(...col.map((q, i) => lerp(q * k, [0.3, 0.245, 0.19][i], t))); } for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const a = b + r * 3 + c; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } };
    const dark = [0.03, 0.024, 0.019], mid = [0.082, 0.06, 0.044];
    if (outer) { for (let i = 0; i < 10; i++) { const k = i / 9; blade(k * 0.13, 0.012 - k * 0.03, lerp(0.12, 1.42, k ** 0.9), lerp(0.27, 0.4, Math.sin(k * 2.4) * 0.8 + 0.1), 0.05, -i * 0.0012, dark, 0.05); } for (let i = 0; i < 8; i++) { const k = i / 7; blade(k * 0.12, -0.012 - k * 0.025, lerp(0.12, 1.36, k), 0.14, 0.042, 0.007, mid, 0.5); } for (let i = 0; i < 6; i++) blade(0.01 + i * 0.022, -0.03 - i * 0.005, 0.5 + i * 0.12, 0.07, 0.034, 0.013, mid, 0.55); }
    else for (const [n, z0, len, w, y, col, tip] of [[13, 0.035, 0.24, 0.05, 0, dark, 0.12], [12, 0.01, 0.15, 0.05, 0.007, mid, 0.6], [12, -0.018, 0.105, 0.045, 0.013, mid, 0.65], [12, -0.04, 0.075, 0.04, 0.018, mid, 0.6], [11, -0.058, 0.055, 0.04, 0.02, mid, 0.5]]) for (let i = 0; i < n; i++) { const k = i / (n - 1); blade(-0.02 + k * 0.34, z0 - Math.sin(k * 3.1) * 0.018, lerp(-0.12, 0.14, k) + rng.range(-0.03, 0.03), len * lerp(1.05, 0.92, k), w, y + rng.range(0, 0.002), col, tip); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  };
  const feather = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.74 });
  // The part nobody warns you about: rows of little teeth along the tongue.
  const tongue = []; const T = new THREE.CapsuleGeometry(0.0052, 0.046, 3, 8); T.rotateX(Math.PI / 2); T.scale(1, 0.55, 1); tongue.push([T, new THREE.MeshStandardMaterial({ color: 0xc4707a, roughness: 0.35 })]); const teeth = []; const cone = new THREE.ConeGeometry(0.0016, 0.0062, 5); for (let i = 0; i < 9; i++) for (const q of [-1, 1]) teeth.push(new THREE.Matrix4().compose(new THREE.Vector3(q * 0.0052, 0.0025, -0.026 + i * 0.006), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, -q * 0.5)), new THREE.Vector3(1, 1, 1)));
  return (kit = { lods, body, feather, inner: wing(false), outer: wing(true), tongue: T, tongueMat: tongue[0][1], cone, teeth, toothMat: new THREE.MeshStandardMaterial({ color: 0xe8dfc6, roughness: 0.4 }), eye: new THREE.SphereGeometry(0.0078, 14, 10), eyeMat: new THREE.MeshStandardMaterial({ color: 0x120a06, roughness: 0.04 }) });
}

/** -> {group, update(dt, {action, speed, look:{yaw,pitch}, mad}), hold(object|null), beak(v3), dispose()}. Actions: stand walk hiss cock run fly latch tumble. */
export function spawnGoose(G, { scale = 1.32 } = {}) {
  const K = build(G), group = new THREE.Group(), sk = makeSkeleton(pack), B = sk.by; group.scale.setScalar(scale); group.add(sk.root); group.rotation.order = 'YXZ';
  const near = skin(K.lods[0], K.body, sk), far = skin(K.lods[1], K.body, sk); near.castShadow = far.castShadow = true; near.receiveShadow = true; group.add(near, far);
  for (const q of [-1, 1]) { const e = new THREE.Mesh(K.eye, K.eyeMat); e.position.set(q * 0.0285, 0.0375, -0.036); B.head.add(e); }
  const tongue = new THREE.Mesh(K.tongue, K.tongueMat); tongue.position.set(0, 0.007, -0.05); B.jaw.add(tongue); const teeth = new THREE.InstancedMesh(K.cone, K.toothMat, K.teeth.length); K.teeth.forEach((m, i) => teeth.setMatrixAt(i, m)); tongue.add(teeth);
  const wings = [-1, 1].map((q) => { const root = new THREE.Group(), inner = new THREE.Mesh(K.inner, K.feather), wrist = new THREE.Group(), outer = new THREE.Mesh(K.outer, K.feather); root.position.set(q * 0.085, 0.095, -0.07); root.rotation.order = 'YZX'; root.scale.x = q; wrist.position.set(0.32, 0, -0.02); wrist.rotation.order = 'YZX'; inner.castShadow = outer.castShadow = true; root.add(inner, wrist); wrist.add(outer); B.body.add(root); return { q, root, wrist }; });
  const grip = new THREE.Group(); grip.position.set(0, 0.004, -0.128); B.head.add(grip); const S = { low: 0, cock: 0, spread: 0, open: 0, tuck: 0, pitch: 0, ph: 0, fl: 0, flap: 0, hy: 0, hp: 0, t: Math.random() * 9 }; const rest = B.body.position.clone(); G.scene.add(group);
  const shade = groundShade(G), under = (ball) => { const p = group.position; if (!group.visible) return; ball(p.x, p.y + 0.04, p.z, 0.075 * scale); ball(p.x, p.y + 0.36 * scale, p.z, 0.16 * scale); }; shade.add(under);
  const api = {
    group, parts: B,
    update(dt, st = {}) {
      const a = st.action || 'stand', t = (S.t += dt), sp = st.speed || 0, mad = st.mad || 0; const is = (...k) => (k.includes(a) ? 1 : 0); const d = G.camera.position.distanceTo(group.position); near.visible = d < 9; far.visible = !near.visible;
      S.low = damp(S.low, is('hiss', 'run', 'fly') ? 1 : is('walk') * 0.12 + is('latch') * 0.42, 7, dt); S.cock = damp(S.cock, is('cock'), 12, dt); S.spread = damp(S.spread, is('fly', 'latch', 'tumble') ? 1 : is('run') * 0.85 + is('cock') * 0.75 + is('hiss') * (0.25 + 0.3 * mad), 9, dt); S.open = damp(S.open, is('hiss', 'latch', 'tumble') ? 1 : is('run', 'cock') * 0.55 + (st.honk || 0), 16, dt); S.tuck = damp(S.tuck, is('fly'), 6, dt);
      const rate = is('latch') ? 34 : is('fly') ? 25 : is('run') ? 22 : is('tumble') ? 17 : 0; S.flap = damp(S.flap, rate ? (is('run') ? 0.6 : 1) : 0, 8, dt); S.fl += dt * (rate || 14); S.ph += dt * Math.max(0, sp) * (sp > 3 ? 5.2 : 9.5);
      const walk = clamp(sp / 0.6) * (1 - S.tuck), s1 = Math.sin(S.ph), amp = sp > 3 ? 0.85 : 0.5; const breath = Math.sin(t * 2.1) * 0.004;
      B.body.position.set(0, rest.y + breath + Math.abs(Math.cos(S.ph)) * 0.012 * walk + Math.sin(S.fl - 1) * 0.035 * S.tuck * S.flap - S.low * 0.03 * (1 - S.tuck), rest.z); S.pitch = damp(S.pitch, is('cock') * 0.42 + is('latch') * 0.3 - is('hiss') * 0.12 - is('run') * 0.2 + is('fly') * 0.1, 8, dt); B.body.rotation.set(S.pitch, s1 * 0.07 * walk, s1 * 0.12 * walk);
      const look = st.look || { yaw: Math.sin(t * 0.7) * 0.5, pitch: 0 }; S.hy = damp(S.hy, clamp(look.yaw || 0, -1.6, 1.6), 9, dt); S.hp = damp(S.hp, clamp(look.pitch || 0, -0.7, 0.7), 9, dt); const sway = Math.sin(t * 1.3) * 0.05 * (1 - S.low) + Math.sin(t * 9) * 0.03 * S.low * mad, stab = is('latch') ? Math.max(0, Math.sin(t * 19)) : 0, bob = Math.sin(S.ph * 2) * 0.07 * walk * (1 - S.low);
      B.neck1.rotation.set(-1.0 * S.low + 0.55 * S.cock - S.pitch * 0.6 - stab * 0.42 + bob, S.hy * 0.2, sway); B.neck2.rotation.set(-0.38 * S.low - 0.95 * S.cock - stab * 0.3, S.hy * 0.25, sway); B.neck3.rotation.set(0.3 * S.low - 0.3 * S.cock - bob, S.hy * 0.25, -sway); B.head.rotation.set(1.0 * S.low + 0.6 * S.cock - S.pitch * 0.4 + stab * 0.75 + S.hp, S.hy * 0.35, -sway); B.jaw.rotation.x = -S.open * (0.5 + 0.06 * Math.sin(t * 23)); tongue.position.z = -0.05 - S.open * 0.012; tongue.visible = S.open > 0.08; B.tail.rotation.set(-S.spread * 0.25, Math.sin(t * 11) * 0.12 * (1 - S.tuck) * clamp(mad + 0.2), 0);
      for (const [n, q] of [['L', 1], ['R', -1]]) { const p = Math.sin(S.ph + (q > 0 ? 0 : Math.PI)), lift = Math.max(0, Math.cos(S.ph + (q > 0 ? 0 : Math.PI))); B['leg' + n].rotation.x = p * amp * walk + S.tuck * 1.25 - B.body.rotation.x * 0.8; B['shin' + n].rotation.x = -lift * 0.75 * walk + S.tuck * 0.35; B['foot' + n].rotation.x = lift * 0.6 * walk - p * amp * walk * 0.7 + S.tuck * 0.9; }
      const up = Math.sin(S.fl), lag = Math.sin(S.fl - 0.9), k = smooth(0, 1, S.spread); for (const w of wings) { w.root.visible = S.spread > 0.05; const f = S.flap; w.root.scale.set(w.q * lerp(0.35, 1, k), 1, lerp(0.6, 1, k)); w.root.rotation.set(0, w.q * -lerp(1.35, 0.06 + 0.12 * lag * f, k), w.q * (lerp(0.1, 0.42, k) * (1 - f) + up * 0.95 * f + 0.12 * f)); w.wrist.rotation.set(0, -lerp(1.5, 0.28 + 0.22 * Math.max(0, lag) * f, k), lag * 0.62 * f - 0.12 * k); w.wrist.scale.setScalar(lerp(0.6, 1, k)); }
    },
    hold(o) { while (grip.children.length) grip.remove(grip.children[0]); if (o) grip.add(o); },
    beak(v) { return grip.getWorldPosition(v); },
    dispose() { shade.delete(under); G.scene.remove(group); sk.skeleton.dispose?.(); teeth.dispose(); },
  };
  return api;
}
