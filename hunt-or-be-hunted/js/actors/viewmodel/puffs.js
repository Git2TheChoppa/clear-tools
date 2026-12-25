// Small things in the air around your face: breath, snorted steam, mud, snow, leaves, drips, bubbles. One pool, one draw call.
// Particles live in world space, so they stay behind when you run and swing past when you turn.
import * as THREE from 'three';
import { clamp, noise2, smooth } from '../../core/math.js';
import { noiseTexture } from '../../render/noisetex.js';

export const STEAM = 0, DROP = 1, MUD = 2, SNOW = 3, LEAF = 4, BUBBLE = 5;
// drag 1/s, gravity m/s2, how much the wind carries it, growth m/s, spin rad/s
const NATURE = [[2.2, -0.35, 1, 0.34, 0.5], [0.3, 9.8, 0.1, 0, 0], [0.5, 9.8, 0, 0, 5], [0.9, 6.5, 0.3, 0.01, 3], [2.6, 2.1, 1, 0, 4], [3.5, -3.2, 0, 0.004, 0]];
const MAX = 72, V = new THREE.Vector3(), INV = new THREE.Matrix4();

const VERT = /* glsl */`
  attribute vec4 aPos, aLook, aWarp; varying vec2 vQ; varying vec4 vL; varying vec3 vP;
  void main() {
    vQ = position.xy * 2.0; vL = aLook; float c = cos(aLook.z), s = sin(aLook.z); vec2 q = position.xy * 2.0 * aWarp.xy; vec4 p = viewMatrix * vec4(aPos.xyz, 1.0); p.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * aPos.w; vP = p.xyz; gl_Position = projectionMatrix * p;
  }`;
const FRAG = /* glsl */`
  uniform vec4 uClock, uSunDir, uSunCol, uSkyAmb, uGndAmb, uFogCol, uTint; uniform mat3 uEnvRot; uniform sampler2D uNoise; varying vec2 vQ; varying vec4 vL; varying vec3 vP;
  void main() {
    int k = int(vL.x + 0.5); float r = length(vQ), seed = vL.w, a = 0.0; vec2 dir = vQ / max(r, 1e-3); float edge = texture2D(uNoise, dir * 0.045 + seed * 7.0).r * 0.75 + texture2D(uNoise, dir * 0.13 + seed * 3.0).r * 0.35; vec3 sky = uSkyAmb.rgb * uSkyAmb.w * 0.31831, gnd = uGndAmb.rgb * uGndAmb.w * 0.31831, sun = uSunCol.rgb * uSunCol.w, c = vec3(0.0); float ahead = max(dot(uEnvRot * normalize(vP), uSunDir.xyz), 0.0);
    if (k == 0) { float n = texture2D(uNoise, vQ * 0.17 + seed * 7.0).r * 0.62 + texture2D(uNoise, vQ * 0.41 + seed * 3.0 - uClock.x * 0.03).r * 0.38; a = smoothstep(1.0, 0.1, r) * smoothstep(0.28, 0.68, n - r * 0.12); c = sky * 0.95 + gnd * 0.2 + sun * (0.07 + 0.5 * pow(ahead, 7.0)); }
    else if (k == 1) { a = smoothstep(1.0, 0.75, r) * 0.85; c = mix(sky * 1.3, gnd * 0.7, smoothstep(-0.7, 0.6, vQ.y)) + sun * (0.5 * smoothstep(0.35, 0.0, length(vQ - vec2(-0.3, 0.4))) + 0.25 * pow(ahead, 4.0)); }
    else if (k == 2) { float n = texture2D(uNoise, vQ * 0.09 + seed * 5.0).r, rim = edge * 1.5 - 0.02; a = smoothstep(rim, rim - 0.07, r); c = vec3(0.042, 0.031, 0.021) * (0.5 + n) * (mix(gnd, sky, 0.5 + 0.5 * vQ.y) * 1.2 + sun * (0.1 + 0.22 * smoothstep(0.35, 0.0, length(vQ - vec2(-0.25, 0.3)))));  }
    else if (k == 3) { float n = texture2D(uNoise, vQ * 0.16 + seed * 5.0).r, rim = edge * 1.55; a = smoothstep(rim, rim * 0.45, r) * (0.55 + 0.6 * n); c = vec3(0.84, 0.88, 0.95) * (mix(gnd, sky, 0.7 + 0.3 * vQ.y) + sun * 0.16); }
    else if (k == 4) { float y = vQ.y * 0.5 + 0.5, w = 0.62 * sqrt(max(0.0, sin(3.1416 * pow(y, 0.8)))) * (0.75 + 0.25 * sin(y * 40.0) * 0.12); a = smoothstep(0.03, -0.02, abs(vQ.x) - w); vec3 t = mix(mix(vec3(0.5, 0.31, 0.045), vec3(0.3, 0.1, 0.03), step(0.65, fract(seed * 13.0))), vec3(0.12, 0.2, 0.035), uTint.x) * (0.7 + 0.5 * fract(seed * 29.0)); t *= 0.75 + 0.45 * texture2D(uNoise, vQ * 0.2 + seed).r - 0.35 * smoothstep(0.05, 0.0, abs(vQ.x)); c = t * (sky * 0.8 + gnd * 0.5 + sun * (0.14 + 0.35 * ahead)); }
    else { a = smoothstep(1.0, 0.9, r) * (0.12 + 0.6 * pow(r, 5.0) + 0.8 * smoothstep(0.3, 0.0, length(vQ - vec2(-0.35, 0.45)))); c = uFogCol.rgb * 1.6 + sky * 0.8; }
    a *= vL.y; if (a < 0.004) discard; gl_FragColor = vec4(c * a, a);
  }`;

export function createPuffs(G, U, scene) {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), attr = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; g.index = quad.index; g.attributes.position = quad.attributes.position; const aPos = attr('aPos'), aLook = attr('aLook'), aWarp = attr('aWarp'), uTint = { value: new THREE.Vector4(0, 0, 0, 0) };
  const u = { uNoise: { value: noiseTexture(G) }, uEnvRot: U.uEnvRot, uTint }; for (const k of ['uClock', 'uSunDir', 'uSunCol', 'uSkyAmb', 'uGndAmb', 'uFogCol']) u[k] = G.u[k];
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, toneMapped: false })); mesh.frustumCulled = false; mesh.renderOrder = 8; scene.add(mesh);
  const pool = Array.from({ length: MAX }, () => ({ kind: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, age: 0, life: 0, alpha: 0, rot: 0, spin: 0, seed: 0, long: 1 })); let n = 0, cap = MAX, fresh = 3;
  return {
    mesh, get alive() { return n; },
    /** How many may exist at once, 0..1 of the pool. */
    limit(k) { cap = Math.max(12, Math.round(MAX * clamp(k))); },
    /** p, v in the view (metres, metres per second relative to your head). */
    emit(kind, P, px, py, pz, vx, vy, vz, { size = 0.03, life = 1, alpha = 1, long = 1, carry = 1 } = {}) {
      if (n >= cap) return; const q = pool[n++], r = G.rng; q.kind = kind; q.p.set(px, py, pz).applyMatrix4(G.camera.matrixWorld); q.v.set(vx, vy, vz).transformDirection(G.camera.matrixWorld).multiplyScalar(Math.hypot(vx, vy, vz)); q.v.x += P.vel.x * carry; q.v.z += P.vel.z * carry; q.size = size; q.age = 0; q.life = life * r.range(0.8, 1.25); q.alpha = alpha; q.rot = r.range(0, 6.28); q.spin = r.range(-1, 1) * NATURE[kind][4]; q.seed = r.next(); q.long = long;
    },
    update(dt) {
      if (fresh > 0) fresh--; if (!n) { mesh.visible = fresh > 0; g.instanceCount = 1; return; } INV.copy(G.camera.matrixWorld).invert(); const e = G.env, w = 0.4 + e.windStrength * 2.2, wx = Math.sin(e.windDir) * w, wz = Math.cos(e.windDir) * w, t = G.time; uTint.value.x = e.season < 0.8 || e.season > 3.6 ? 0 : 1; let o = 0;
      for (let i = 0; i < n; i++) {
        const q = pool[i], N = NATURE[q.kind]; q.age += dt; const k = q.age / q.life; if (k >= 1) { pool[i] = pool[--n]; pool[n] = q; i--; continue; } const d = 1 - Math.exp(-N[0] * dt); q.v.x += (wx * N[2] - q.v.x) * d; q.v.z += (wz * N[2] - q.v.z) * d; q.v.y += -N[1] * dt - q.v.y * d; if (q.kind === LEAF) { q.v.x += noise2(t * 1.7, q.seed * 90) * 5 * dt; q.v.z += noise2(t * 1.9, q.seed * 50) * 5 * dt; } if (q.kind === BUBBLE) q.v.x += noise2(t * 5, q.seed * 70) * 4 * dt;
        q.p.addScaledVector(q.v, dt); q.size += N[3] * dt * (1 - 0.5 * k); q.rot += q.spin * dt; V.copy(q.p).applyMatrix4(INV); let a = q.alpha * (q.kind === STEAM ? smooth(0, 0.12, k) * (1 - k) ** 1.4 : smooth(1, 0.8, k)); a *= smooth(0.12, q.kind === STEAM ? 0.55 : 0.25, -V.z); const j = o++ * 4; aPos.array[j] = V.x; aPos.array[j + 1] = V.y; aPos.array[j + 2] = V.z; aPos.array[j + 3] = q.size; aLook.array[j] = q.kind; aLook.array[j + 1] = a; aLook.array[j + 3] = q.seed;
        let rot = q.rot, sx = 1, sy = 1; if (q.kind === DROP) { V.copy(q.v).transformDirection(INV); rot = Math.atan2(-V.x, V.y); sy = Math.min(3, 1 + q.v.length() * 0.35); sx = 0.75; } else if (q.kind === LEAF) sx = Math.cos(t * 3.1 + q.seed * 40) * 0.9; aLook.array[j + 2] = rot; aWarp.array[j] = sx; aWarp.array[j + 1] = sy * q.long;
      }
      mesh.visible = o > 0 || fresh > 0; g.instanceCount = Math.max(1, o); aPos.needsUpdate = aLook.needsUpdate = aWarp.needsUpdate = true;
    },
  };
}
