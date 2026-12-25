// Things with too many legs: butterflies over the meadow, dragonflies on patrol, and in the bog, in summer, all of the mosquitoes.
import * as THREE from 'three';
import { TAU, clamp, damp, dampAngle } from '../../core/math.js';
import { globalUniforms, GLSL_GLOBALS } from '../../render/globals.js';
import { TERRITORIES } from '../layout.js';

const { sin, cos, atan2, max, hypot } = Math;

export function butterflies(W) {
  const { rng, T } = W, all = []; let wait = 0;
  function arrive() { const s = W.place({ min: 4, max: 15, cone: 0.9, tries: 4, ok: (x, z) => T.grassAt(x, z) > 0.4 && T.waterDepthAt(x, z) <= 0 && T.forestAt(x, z) < 0.6 }); if (!s) return; const a = W.take('butterfly'); if (!a) return; Object.assign(a, { x: s.x, z: s.z, y: T.heightAt(s.x, s.z) + rng.range(0.6, 1.6), yaw: rng.range(0, 6), scale: rng.range(1.5, 2.1), ph: rng.range(0, 9), gx: s.x, gz: s.z, gy: 1, think: 0, rest: 0, v: 1 }); if (rng.chance(0.45)) a.tint = [0, 0, 0, 1]; all.push(a); }
  return {
    all, update(dt) {
      const n = W.season === 3 && W.day > 0.5 && W.G.env.rain < 0.1 ? Math.round(9 * W.many) : 0; if (all.length < n && (wait -= dt) < 0) { wait = 0.25; arrive(); }
      for (let i = all.length - 1; i >= 0; i--) {
        const a = all[i], d = W.away(a); if (a.dist > 22 || (!n && !a.seen)) { W.give(a); all.splice(i, 1); continue; } a.rest -= dt;
        if (a.rest > 0 && d > 2.2) { a.y = damp(a.y, T.heightAt(a.x, a.z) + a.down, 3, dt); a.roll = a.pitch = 0; const k = (sin(W.t * 1.6 + a.ph) * 0.5 + 0.5) ** 2 * 1.35; a.turn(a.kind.b.armR, 0, 0, k); a.turn(a.kind.b.armL, 0, 0, -k); continue; }
        if ((a.think -= dt) < 0) { a.think = rng.range(0.25, 0.9); const g = rng.range(0, TAU), r = rng.range(0.6, 3); a.gx = a.x + cos(g) * r; a.gz = a.z + sin(g) * r; a.gy = rng.range(0.8, 2.3); if (d < 2.6) { a.gx = a.x + (a.x - W.you.x); a.gz = a.z + (a.z - W.you.z); a.gy = 2.6; } else if (rng.chance(0.06)) { a.rest = rng.range(2, 6); a.down = 0.35 + 0.6 * T.grassAt(a.x, a.z); } }
        a.yaw = dampAngle(a.yaw, atan2(a.x - a.gx, a.z - a.gz), 4, dt); const flap = sin(W.t * 34 + a.ph), up = max(0, -cos(W.t * 34 + a.ph)); a.x -= sin(a.yaw) * a.v * dt; a.z -= cos(a.yaw) * a.v * dt; a.y = damp(a.y, T.heightAt(a.x, a.z) + a.gy, 1.3, dt) + (up - 0.32) * 1.1 * dt; a.roll = sin(W.t * 5 + a.ph) * 0.3; a.pitch = 0.25; const k = 0.35 + flap * 0.95; a.turn(a.kind.b.armR, 0, 0, k); a.turn(a.kind.b.armL, 0, 0, -k);
      }
    },
    scare() {}, clear() { for (const a of all) W.give(a); all.length = 0; },
  };
}

export function dragonflies(W) {
  const { rng, T } = W, all = []; let wait = 0;
  function arrive() { const s = W.place({ min: 4, max: 14, cone: 0.9, tries: 4, ok: (x, z) => T.waterDepthAt(x, z) > 0 || T.wetAt(x, z) > 0.45 }); if (!s) return; const a = W.take('dragonfly'); if (!a) return; Object.assign(a, { x: s.x, z: s.z, y: W.floor(s.x, s.z) + 0.8, yaw: rng.range(0, 6), scale: rng.range(1.5, 1.9), gx: s.x, gz: s.z, gy: 0.8, think: 0, ph: rng.range(0, 9) }); all.push(a); }
  return {
    all, update(dt) {
      const n = W.season === 3 && W.day > 0.5 ? Math.round(6 * W.many) : 0; if (all.length < n && (wait -= dt) < 0) { wait = 0.3; arrive(); }
      for (let i = all.length - 1; i >= 0; i--) {
        const a = all[i]; if (a.dist > 24 || (!n && !a.seen)) { W.give(a); all.splice(i, 1); continue; }
        if ((a.think -= dt) < 0) { a.think = rng.range(0.35, 1.7); const g = rng.range(0, TAU), r = rng.range(0.8, 5), x = a.x + cos(g) * r, z = a.z + sin(g) * r; if (T.waterDepthAt(x, z) > 0 || T.wetAt(x, z) > 0.3) { a.gx = x; a.gz = z; } a.gy = rng.range(0.35, 1.7); }
        const x0 = a.x, z0 = a.z; a.x = damp(a.x, a.gx, 5, dt); a.z = damp(a.z, a.gz, 5, dt); a.y = damp(a.y, W.floor(a.x, a.z) + a.gy, 4, dt) + sin(W.t * 9 + a.ph) * 0.002; const v = hypot(a.x - x0, a.z - z0) / (dt || 1); if (v > 0.5) a.yaw = dampAngle(a.yaw, atan2(x0 - a.x, z0 - a.z), 12, dt); a.pitch = -clamp(v * 0.05, 0, 0.4);
        const f = sin(W.t * 95 + a.ph) * 0.45, b = a.kind.b; a.turn(b.armR, 0, 0, f); a.turn(b.armL, 0, 0, -f); a.turn(b.handR, 0, 0, -f); a.turn(b.handL, 0, 0, f);
      }
    },
    scare() {}, clear() { for (const a of all) W.give(a); all.length = 0; },
  };
}

/** A private weather system round your head. One call of little dots, moved entirely by the vertex shader. */
export function mosquitoes(W) {
  const { G, T } = W, N = 90, g = new THREE.BufferGeometry(), seeds = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) seeds[i] = W.rng.next(); g.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const U = { uSwarm: { value: 0 }, uHead: { value: new THREE.Vector3() }, uPx: { value: 1 } }, mat = new THREE.ShaderMaterial({
    uniforms: { ...globalUniforms(G), ...U }, transparent: true, depthWrite: false,
    vertexShader: GLSL_GLOBALS + `uniform float uSwarm, uPx; uniform vec3 uHead; varying float vA; void main() { vec3 s = position; float t = uClock.x; vec3 f = 0.7 + s.yzx * 2.3; vec3 o = sin(t * f * 1.9 + s * 40.0) * 0.6 + sin(t * f.zxy * 4.7 + s.zxy * 70.0) * 0.28 + sin(t * 13.0 * f + s * 90.0) * 0.05; float r = 0.45 + 0.9 * s.x; vec3 p = uHead + vec3(o.x, o.y * 0.7, o.z) * r * 1.5; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = max(0.2, -mv.z); vA = step(s.z, uSwarm) * smoothstep(0.24, 0.42, d) * 0.9; gl_PointSize = vA > 0.0 ? clamp(uPx * 0.0125 / d, 2.5, 22.0) : 0.0; }`,
    fragmentShader: 'varying float vA; void main() { vec2 q = gl_PointCoord - 0.5; float a = vA * (smoothstep(0.24, 0.1, length(q * vec2(1.6, 1.0))) + 0.35 * smoothstep(0.5, 0.1, length(q * vec2(0.9, 2.4)))); if (a < 0.02) discard; gl_FragColor = vec4(vec3(0.02, 0.018, 0.015), a); }',
  });
  const dots = new THREE.Points(g, mat); dots.frustumCulled = false; dots.name = 'mosquitoes'; G.scene.add(dots); const face = new THREE.Vector3(); let hum = 0; return {
    get level() { return U.uSwarm.value; },
    update(dt) {
      const here = W.season === 3 && W.G.env.rain < 0.2 && G.state === 'play' ? clamp((TERRITORIES[T.territoryAt(W.eye.x, W.eye.z)]?.key === 'bog' ? 0.85 : 0) + clamp(T.wetAt(W.eye.x, W.eye.z) - 0.35) * 0.9 * max(0.35, W.dusk)) : 0, run = clamp(1.4 - W.you.speed / 8, 0.1, 1); U.uSwarm.value = damp(U.uSwarm.value, here * run, 0.8, dt); dots.visible = U.uSwarm.value > 0.02;
      if (!dots.visible) return; const at = G.camera.getWorldDirection(face).multiplyScalar(0.75).add(G.camera.position); U.uHead.value.lerp(at, 1 - Math.exp(-6 * dt)); if (U.uHead.value.distanceToSquared(at) > 9) U.uHead.value.copy(at); U.uPx.value = G.renderer.domElement.height * 0.9; if ((hum -= dt) < 0) { hum = 2.5; W.call('mosquito', W.eye, 'hum', U.uSwarm.value); }
    },
    scare() {}, clear() { U.uSwarm.value = 0; },
  };
}
