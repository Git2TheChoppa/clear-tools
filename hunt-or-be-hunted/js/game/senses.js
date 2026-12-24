// Smell. Hold sniff and everyone with a scent shows up as a drifting plume, through trees. Look straight at one and your nose reads it out line by line.
import * as THREE from 'three';
import { clamp, smooth, wrapPi, yawTo } from '../core/math.js';
import { GLSL_GLOBALS, globalUniforms } from '../render/globals.js';

export const SCENT_COLOR = { human: [1, 0.44, 0.1], cow: [1, 0.47, 0.66], rival: [0.95, 0.2, 0.13], predator: [0.66, 0.36, 1], fake: [1, 0.78, 0.12], family: [0.42, 0.84, 1] };
const PUFFS = 11, MAXS = 14, LINE = 0.72;
export function createSenses(G) {
  const P = G.player, E = G.events, S = { list: [], focus: null, range: () => 125 * P.mods.sniff };
  const dir = new THREE.Vector3();
  /** What a nose can tell so far: a decoy smells like a cow until you have read enough of it. */
  const kindOf = (a) => (a.family ? 'family' : a.scent.truth && (a.smell?.n || 0) >= (a.scent.reveal ?? 2) ? a.scent.truth : a.scent.kind);
  S.kindOf = kindOf;
  S.update = (dt) => {
    S.list.length = 0; let best = null, bd = 0; if (P.sniff > 0.12) {
      const w = G.u.uWind.value, R = S.range();
      for (const a of G.actors) {
        if (!a.scent || !a.alive || a.launchedAt) continue; const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 0.01; const carry = -(dx * w[0] + dz * w[1]) / d; const r = R * (1 + 0.4 * carry * clamp(w[2] * 2)); if (d > r) continue;
        const y = a.pos.y + (a.scentY ?? 1.3); dir.set(dx, y - P.eye.y, dz).normalize(); const dot = dir.dot(P.fwd), sm = (a.smell ??= { n: 0, t: 0 }); const e = { id: (a.sid ??= ++S.ids), kind: kindOf(a), name: a.name, x: a.pos.x, y, z: a.pos.z, dist: d, strength: clamp(1.12 - d / r), focus: false, lines: a.scent.lines.slice(0, sm.n), total: a.scent.lines.length, actor: a }; S.list.push(e);
        const near = dot - Math.cos(0.115 + 0.9 / Math.max(4, d)); if (near > 0 && dot > bd) { bd = dot; best = e; }
      }
      if (best && P.sniff > 0.55) { best.focus = true; const a = best.actor, sm = a.smell; if (sm.n < best.total) { sm.t += dt * (0.75 + 0.6 * best.strength); if (sm.t >= (sm.n ? LINE : 0.22)) { sm.t = 0; sm.n++; best.lines = a.scent.lines.slice(0, sm.n); best.kind = kindOf(a); E.emit('smell', { actor: a, line: a.scent.lines[sm.n - 1], n: sm.n, total: best.total, kind: best.kind }); } } a.known = Math.max(a.known || 0, G.time + 16); }
    }
    S.focus = best; S.list.sort((p, q) => q.strength - p.strength);
  }; S.ids = 0;

  // ---- plumes, drawn after colour grading in G.overlay ----
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); const n = MAXS * PUFFS; const iA = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); iA.setUsage(THREE.DynamicDrawUsage); iB.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iA', iA); geo.setAttribute('iB', iB); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...globalUniforms(G) }, vertexShader: `${GLSL_GLOBALS}
    attribute vec4 iA, iB; varying vec2 vP; varying vec4 vC; varying float vS;
    void main(){ float s = iA.w, t = fract(s + uClock.x * (0.11 + 0.05 * fract(s * 7.3))); vec3 c = iA.xyz; vec2 w = uWind.xy; float d0 = distance(cameraPosition, c);
      c.xz += w * t * (3.0 + 9.0 * uWind.z) + vec2(-w.y, w.x) * sin(t * 6.0 + s * 40.0) * (0.25 + t * 0.9); c.y += t * 1.7 + sin(t * 9.0 + s * 20.0) * 0.16;
      vec4 mv = viewMatrix * vec4(c, 1.0); float r = mix(0.3, 1.25, t) * (1.0 + d0 * 0.021); float a = s * 6.283 + t * 1.4; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy; mv.xy += q * r * vec2(1.25, 0.8); gl_Position = projectionMatrix * mv; vP = position.xy; vS = s; vC = vec4(iB.rgb, iB.a * uClock.w * smoothstep(0.0, 0.14, t) * pow(1.0 - t, 1.3)); }`,
  fragmentShader: `precision highp float; varying vec2 vP; varying vec4 vC; varying float vS;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){ float r = length(vP); float w = n(vP * 1.7 + vS * 31.0) * 0.65 + n(vP * 3.9 - vS * 17.0) * 0.35; float a = smoothstep(1.0, 0.1, r + (w - 0.5) * 0.75) * (0.45 + 0.8 * w) * vC.a; if (a < 0.003) discard; gl_FragColor = vec4(vC.rgb * a, a); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; G.overlay.add(mesh);
  S.draw = () => {
    const k = P.sniff; mesh.visible = k > 0.05 && S.list.length > 0 && G.state === 'play'; if (!mesh.visible) return; let i = 0;
    for (const e of S.list.slice(0, MAXS)) { const c = SCENT_COLOR[e.kind] || SCENT_COLOR.human, a = (0.1 + 0.34 * e.strength) * (e.focus ? 1.7 : 1); for (let p = 0; p < PUFFS; p++, i++) { iA.setXYZW(i, e.x, e.y - 0.4, e.z, (e.id * 0.618 + p / PUFFS) % 1); iB.setXYZW(i, c[0], c[1], c[2], a); } } geo.instanceCount = i; iA.needsUpdate = iB.needsUpdate = true;
  };
  return S;
}
