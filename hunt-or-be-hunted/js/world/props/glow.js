// Everything that shines or smokes: a small pool of real lights that follow the nearest lamps, soft halos for the rest, camp fires, chimney smoke.
import * as THREE from 'three';
import { globalUniforms, GLSL_GLOBALS, GLSL_FOG } from '../../render/globals.js';
import { noiseTexture } from '../../render/noisetex.js';
import { clamp, damp, smooth } from '../../core/math.js';

const HALOS = 120, TONGUES = 6, FIRES = 14, PUFFS = 420;
const inst = (attrs, max, y0 = -0.5) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, y0, 0, 0.5, y0, 0, 0.5, y0 + 1, 0, -0.5, y0 + 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const n of attrs) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
  return g;
};
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** The real lights. How many there are is written into every lit shader, so they exist before the first one is compiled, and stay as many
 *  when the quality tier changes while somebody is playing: another number would mean compiling the whole valley again. */
let lamps = null;
export function lampPool(G) {
  if (!lamps) { lamps = []; for (let i = ({ low: 0, medium: 1 })[G.quality.tier] ?? 3; i > 0; i--) { const lamp = new THREE.PointLight(0xffb066, 0, 16, 2); lamp.layers.enable(1); G.scene.add(lamp); lamps.push({ lamp, e: null, k: 0 }); } }
  return lamps;
}

export function createGlow(W) {
  const G = W.G, U = { ...globalUniforms(G), uNoise: { value: noiseTexture(G) } }, group = new THREE.Group(); group.matrixAutoUpdate = false; G.scene.add(group);
  const all = [], fires = [], smokes = []; let dirtyFire = true, dirtySmoke = true, pickT = 0, time = 0;
  const layer = (geo, mat, order) => {
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; group.add(m); return m;
  };
  // --- halos: additive discs that never shrink below a few pixels, so a lit window still reads across the lake ---
  const hg = inst(['aPos', 'aCol'], HALOS), halo = layer(hg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: GLSL_GLOBALS + `attribute vec4 aPos, aCol; varying vec3 vQ, vC, vWP; void main() { vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
      float d = length(mv.xyz), w = abs(aPos.w), s = max(w, d * 0.011); vQ = vec3(position.xy * 2.0, aPos.w > 0.0 ? 1.0 : smoothstep(0.5, 1.0, d * 0.011 / w));
      vC = aCol.rgb * aCol.a * min(1.0, 0.25 + w / s); vWP = aPos.xyz; mv.xyz -= normalize(mv.xyz) * min(0.35, d * 0.2); mv.xy += position.xy * s * 2.0;
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: GLSL_GLOBALS + GLSL_FOG + `varying vec3 vQ, vC, vWP; void main() { float r = dot(vQ.xy, vQ.xy); if (r > 1.0) discard;
      float k = (exp(-r * 5.0) * 0.32 + exp(-r * 42.0) * 0.9 * vQ.z) * (1.0 - r); vec4 f = valleyFog(vWP, cameraPosition);
      gl_FragColor = vec4(vC * k * (1.0 - f.a), 1.0);` + OUT + '}' }), 12);
  // --- flames: a handful of licking tongues per fire ---
  const fg = inst(['aPos', 'aRnd'], FIRES * TONGUES, 0), flame = layer(fg,
    new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: GLSL_GLOBALS + `attribute vec4 aPos, aRnd; varying vec3 vQ, vWP; void main() { vec3 R = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
      vQ = vec3(position.x * 2.0, position.y, aRnd.x); vec3 p = aPos.xyz + R * position.x * aRnd.y * aPos.w; p.y += position.y * aRnd.z * aPos.w;
      p.xz += uWind.xy * uWind.z * (0.3 + 0.6 * uWind.w) * position.y * position.y * aRnd.z * aPos.w; vWP = p;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: GLSL_GLOBALS + GLSL_FOG + /* glsl */`uniform sampler2D uNoise; varying vec3 vQ, vWP;
      void main() { float t = uClock.x, s = vQ.z, y = vQ.y;
        float n1 = texture2D(uNoise, vec2(vQ.x * 0.16 + s, y * 0.30 - t * 0.52 + s * 3.0)).r - 0.5,
          n2 = texture2D(uNoise, vec2(vQ.x * 0.40 - s * 2.0, y * 0.72 - t * 1.05 + s)).r - 0.5;
        float tall = 0.72 + 0.28 * sin(t * (5.0 + 3.0 * s) + s * 40.0) * sin(t * 3.1 + s * 17.0), h = y / tall,
            x = vQ.x + (n1 * 2.4 + n2 * 1.1) * smoothstep(0.0, 0.8, y);
        float w = 0.50 * pow(max(1.0 - h, 0.0), 0.8) * (0.55 + 0.45 * smoothstep(0.0, 0.16, h)), body = smoothstep(1.0, 0.15, abs(x) / max(w, 0.001)) * step(h, 1.0),
            a = body * smoothstep(0.12, 0.5, n2 + 0.5 + (1.0 - h) * 0.42 - 0.2) * smoothstep(0.0, 0.05, y); if (a < 0.01) discard;
        float T = a * (1.12 - 0.62 * h); vec3 c = mix(vec3(0.85, 0.075, 0.008), vec3(1.0, 0.30, 0.035), smoothstep(0.08, 0.45, T));
          c = mix(c, vec3(1.0, 0.66, 0.22), smoothstep(0.45, 0.95, T)); vec4 f = valleyFog(vWP, cameraPosition);
          gl_FragColor = vec4(c * (0.5 + 5.5 * T * T) * a * (1.0 - f.a), a * 0.22);${OUT}}` }), 11);
  // --- smoke: every puff knows its own age from the clock, nothing to update on the processor ---
  const sg = inst(['aPos', 'aRnd'], PUFFS), smoke = layer(sg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: GLSL_GLOBALS + /* glsl */`attribute vec4 aPos, aRnd; varying vec2 vQ; varying vec3 vWP; varying vec4 vA;
      void main() { float big = aPos.w, life = mix(5.5, 17.0, big), a = fract(uClock.x / life + aRnd.x), born = floor(uClock.x / life + aRnd.x),
          k = fract(sin(born * 12.9 + aRnd.y * 78.2) * 43758.5); float rise = mix(3.4, 17.0, big) * (1.0 - pow(1.0 - a, 1.6)), drift = mix(1.6, 17.0, big) * a * a;
        vec3 p = aPos.xyz + vec3(0.0, rise, 0.0); vec2 w = uWind.xy * (0.35 + uWind.z * 1.3) * drift;
        p.xz += w + vec2(sin(a * 9.0 + k * 6.28 + uClock.x * 0.3), cos(a * 7.0 + aRnd.z * 6.28)) * a * mix(0.28, 0.8, big);
          float s = mix(mix(0.22, 1.5, sqrt(a)), mix(0.45, 6.0, pow(a, 0.8)), big) * (0.8 + 0.5 * k);
          float r = aRnd.z * 6.28 + a * (k - 0.5) * 3.0, c = cos(r), q = sin(r);
        vQ = position.xy * 2.0; vA = vec4(a, k, big, aRnd.w); vWP = p; vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += mat2(c, q, -q, c) * position.xy * s;
          vA.w *= smoothstep(0.6, 2.2, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: GLSL_GLOBALS + GLSL_FOG + /* glsl */`uniform sampler2D uNoise; varying vec2 vQ; varying vec3 vWP; varying vec4 vA;
      void main() { float r = length(vQ); if (r > 1.0) discard; vec4 n = texture2D(uNoise, vQ * 0.19 + vA.y * 7.0 + vA.x * 0.12);
        float d = smoothstep(1.0, 0.1, r) * smoothstep(0.22 + 0.34 * vA.x, 0.75, n.r + 0.35 * (1.0 - r));
        float a = d * vA.w * smoothstep(0.0, 0.07, vA.x) * pow(1.0 - vA.x, 1.25) * mix(0.34, 0.5, vA.z); if (a < 0.004) discard;
        vec3 V = normalize(vWP - cameraPosition), amb = mix(uGndAmb.rgb * uGndAmb.w, uSkyAmb.rgb * uSkyAmb.w, 0.62) * 0.31831,
            sun = uSunCol.rgb * uSunCol.w * 0.31831 * uSunDir.w; float g = pow(max(dot(V, uSunDir.xyz), 0.0), 5.0);
          vec3 c = vec3(0.74, 0.76, 0.80) * (amb * 1.25 + sun * (0.34 + 0.25 * (vQ.y * 0.5 + 0.5) + 1.5 * g)); vec4 f = valleyFog(vWP, cameraPosition);
          gl_FragColor = vec4(mix(c, f.rgb, f.a), a);${OUT}}` }), 10);

  const pool = lampPool(G);

  const api = {
    dusk: 0,
    /**
     * e: {x, y, z, color [r,g,b], size (negative: a soft cloud of light, the bright point in it shows only from afar), light (candela-ish, 0 = halo only),
     *  gate 'night' | 'always', flicker, t (owner), out [x, z] (the way a window faces: it has no halo from beside or behind)}
     */
    add(e) { e = { size: 0.5, light: 0, gate: 'night', flicker: 0, on: true, k: 0, seed: all.length * 1.7, ...e }; all.push(e); return e; },
    fire(o) {
      const f = { s: 1, on: true, ...o }; fires.push(f); dirtyFire = true;
      const e = api.add({ x: f.x, y: f.y + 0.55 * f.s, z: f.z, color: [1, 0.42, 0.12], size: 1.5 * f.s, light: 42 * f.s, reach: 20, gate: 'always', flicker: 1, t: f.t });
      f.e = e; if (f.smoke !== false) f.puffs = api.smoke({ x: f.x, y: f.y + 0.6 * f.s, z: f.z, big: 0, t: f.t, n: 13 }); return f;
    },
    smoke(o) { const s = { big: 1, n: 24, a: 1, on: true, ...o }; smokes.push(s); dirtySmoke = true; return s; },
    /** Switch every light, flame and smoke of a thing off or on again. */
    set(t, on) {
      if (!t.shines) return; for (const l of [all, fires, smokes]) for (const e of l) if (e.t === t) e.on = on && (!e.seasons || !!(e.seasons & W.bit));
      dirtyFire = dirtySmoke = true;
    },
    off(t) { api.set(t, false); },
    /** Read a thing's glow, fire and smoke notes (see Site.put) and light them where it stands. */
    wire(t) {
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw), at = (e) => ({ x: t.x + (e.x || 0) * c + (e.z || 0) * s, y: t.y + (e.y || 0),
        z: t.z - (e.x || 0) * s + (e.z || 0) * c });
      for (const g of [t.glow || []].flat()) api.add({ ...g, ...at(g), out: g.out && [g.out[0] * c + g.out[1] * s, g.out[1] * c - g.out[0] * s], t });
      if (t.fire) api.fire({ x: t.x, y: t.y + 0.1, z: t.z, s: t.fire, t });
      if (t.smoke) api.smoke({ ...t.smoke, ...at(t.smoke), t }); t.shines = !!(t.glow || t.fire || t.smoke);
    },
    remove(t) {
      for (const l of [all, fires, smokes]) for (let i = l.length - 1; i >= 0; i--) if (l[i].t === t) l.splice(i, 1); for (const p of pool) if (p.e?.t === t) p.e = null;
      dirtyFire = dirtySmoke = true;
    },
    fires, quality() { dirtySmoke = true; },
    update(dt) {
      time += dt; const cam = G.camera.position, far = Math.min(620, G.quality.far * 0.7), P = hg.attributes.aPos.array, C = hg.attributes.aCol.array; let n = 0;
      for (const e of all) {
        e.k = e.on ? (e.gate === 'night' ? api.dusk : 1) : 0;
        if (e.flicker) {
          const slow = Math.sin(time * 11 + e.seed) * Math.sin(time * 7.3 + e.seed * 2.1), fast = Math.sin(time * 23.7 + e.seed);
          e.k *= 1 - 0.32 * e.flicker * (0.5 + 0.5 * slow + 0.35 * fast);
        }
        const dx = cam.x - e.x, dz = cam.z - e.z; e.d = Math.hypot(dx, cam.y - e.y, dz);
        const seen = e.out ? smooth(0.05, 0.5, (dx * e.out[0] + dz * e.out[1]) / (e.d + 0.01)) : 1; if (e.k * seen < 0.02 || e.d > far || n >= HALOS) continue;
        const i = n++ * 4; P[i] = e.x; P[i + 1] = e.y; P[i + 2] = e.z; P[i + 3] = e.size; C[i] = e.color[0]; C[i + 1] = e.color[1]; C[i + 2] = e.color[2];
        C[i + 3] = e.k * seen * (e.gate === 'always' ? 0.35 + 0.65 * api.dusk : 1) * (e.gain ?? 1);
      }
      hg.instanceCount = n; halo.visible = n > 0;
      if (n) for (const a of [hg.attributes.aPos, hg.attributes.aCol]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
      if ((pickT -= dt) <= 0 && pool.length) {
        pickT = 0.25; const best = []; for (const e of all) if (e.light && e.k > 0.05 && e.d < 46) best.push(e);
        best.sort((a, b) => a.d / Math.sqrt(a.light) - b.d / Math.sqrt(b.light)); best.length = Math.min(best.length, pool.length);
        for (const p of pool) if (p.e && !best.includes(p.e)) p.next = null; else if (p.e) p.next = p.e; const spare = best.filter((e) => !pool.some((p) => p.e === e));
        for (const p of pool) if (p.next !== p.e || !p.e) p.next = spare.shift() || null;
      }
      for (const p of pool) {
        if (p.next !== undefined && p.next !== p.e) { p.k = damp(p.k, 0, 9, dt); if (p.k < 0.03) { p.k = 0; p.e = p.next; } } else p.k = damp(p.k, 1, 6, dt);
        const e = p.e; p.lamp.intensity = e ? p.k * e.light * e.k * clamp((52 - e.d) / 12) : 0;
        if (e) { p.lamp.position.set(e.x, e.y + 0.15, e.z); p.lamp.color.setRGB(e.color[0], e.color[1], e.color[2]); p.lamp.distance = e.reach ?? 15; }
      }
      if (dirtyFire) {
        dirtyFire = false; const A = fg.attributes.aPos.array, B = fg.attributes.aRnd.array; let i = 0;
        for (const f of fires) if (f.on && i < FIRES * TONGUES) for (let j = 0; j < TONGUES; j++) {
          const a = j * 2.4, r = j ? 0.13 * f.s : 0, q = i++ * 4; A[q] = f.x + Math.cos(a) * r; A[q + 1] = f.y; A[q + 2] = f.z + Math.sin(a) * r; A[q + 3] = f.s;
          B[q] = (f.x * 0.37 + j * 0.219) % 1; B[q + 1] = j ? 0.36 : 0.5; B[q + 2] = (j ? 0.44 + 0.07 * (j % 3) : 0.78);
        }
        fg.instanceCount = i; flame.visible = i > 0; fg.attributes.aPos.needsUpdate = fg.attributes.aRnd.needsUpdate = true;
      }
      if (dirtySmoke) {
        dirtySmoke = false; const A = sg.attributes.aPos.array, B = sg.attributes.aRnd.array, half = G.quality.particles < 0.5 ? 0.5 : 1; let i = 0;
        for (const s of smokes) if (s.on) {
          const m = Math.ceil(s.n * half);
          for (let j = 0; j < m && i < PUFFS; j++) {
            const q = i++ * 4; A[q] = s.x; A[q + 1] = s.y; A[q + 2] = s.z; A[q + 3] = s.big; B[q] = j / m; B[q + 1] = (s.x * 0.173 + j * 0.377) % 1;
            B[q + 2] = (j * 0.618) % 1; B[q + 3] = s.a / Math.sqrt(half);
          }
        }
        sg.instanceCount = i; smoke.visible = i > 0; sg.attributes.aPos.needsUpdate = sg.attributes.aRnd.needsUpdate = true;
      }
      for (const f of fires) if (f.on && f.e.d < 40 && dt > 0 && G.fx && Math.random() < dt * 1.6 * f.s)
        G.fx.burst({ x: f.x, y: f.y + 0.4 * f.s, z: f.z, n: 2, kind: 'spark', color: [5, 1.6, 0.3], size: 0.028, speed: 0.7, up: 3.2, gravity: 0.6, drag: 0.7, life: 1.6,
        lit: 0, jitter: 0.25 });
    },
  };
  return api;
}
