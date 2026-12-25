// The valley's light knows no ambient occlusion, so whoever stands in open shade or on snow would seem to be pasted on. Everybody therefore darkens
// the ground under him. A body is taken for a few balls, and a ball takes away as much light as the part of the sky it covers, seen from the ground.
import * as THREE from 'three';
import { globalUniforms, GLSL_GLOBALS, GLSL_FOG } from '../render/globals.js';

/** Balls drawn at most, metres at which they have faded out, the shade that is too faint to be drawn, and how much deeper than in nature it is: there are gaps between the balls. */
const MOST = 192, REACH = { low: 24, medium: 40, high: 55, ultra: 75 }, FAINT = 0.02, DEEP = 2.4;
let shade = null;

/** A set of functions (ball) => void, one for everybody who may stand somewhere. ball(x, y, z, radius, floor): in the world; floor: height of what is underneath if that is not the ground. */
export function groundShade(G) {
  if (shade) return shade; const g = new THREE.InstancedBufferGeometry(), slot = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }, place = slot(4), rim = slot(4), strength = slot(1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.setAttribute('aPlace', place); g.setAttribute('aRim', rim); g.setAttribute('aStrength', strength); g.instanceCount = 0;
  const reach = { value: REACH.high }, mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...globalUniforms(G), uReach: reach }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`${GLSL_GLOBALS}${GLSL_FOG} attribute vec4 aPlace, aRim; attribute float aStrength; uniform float uReach; varying vec2 vAt; varying vec4 vK;
    void main() {
      vec2 c = position.xz * 0.5 + 0.5; vAt = position.xz * aPlace.z; vec3 p = vec3(aPlace.x + vAt.x, mix(mix(aRim.x, aRim.y, c.x), mix(aRim.z, aRim.w, c.x), c.y), aPlace.y + vAt.y), e = cameraPosition - p; float d = length(e);
      const vec3 Y = vec3(0.21, 0.72, 0.07); float sky = dot(uSkyAmb.rgb, Y) * uSkyAmb.w, sun = dot(uSunCol.rgb, Y) * uSunCol.w * max(uSunDir.y, 0.0);
      vK = vec4(aStrength, aPlace.w, sky / max(sky + sun, 1e-4), (1.0 - smoothstep(uReach * 0.55, uReach, d)) * (1.0 - valleyFog(p, cameraPosition).a));
      p += e * min(0.1, (0.025 + 0.0012 * d) / max(e.y, 0.2)); // towards the eye, just far enough to win against the ground it lies on
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
    // it takes away skylight only, but right under a sole there is no sun either
    fragmentShader: /* glsl */`varying vec2 vAt; varying vec4 vK;
    void main() { float q = vK.y * vK.y + dot(vAt, vAt), a = max(vK.x / (q * sqrt(q)) - ${FAINT}, 0.0); a = 0.8 * (1.0 - exp(-1.25 * a)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * mix(vK.z, 1.0, smoothstep(0.35, 0.75, a)) * vK.w); }`,
  }));
  mesh.name = 'ground shade'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = -21; G.scene.add(mesh); shade = new Set(); let n = 0, ex = 0, ez = 0, far = 0;
  const ball = (x, y, z, r, floor) => {
    if (n >= MOST || (x - ex) ** 2 + (z - ez) ** 2 > far) return; const T = G.terrain, y0 = floor ?? T.heightAt(x, z), h = Math.max(y - y0, r * 0.6), k = DEEP * r * r * h, s = Math.sqrt(Math.max(0, (k / FAINT) ** (2 / 3) - h * h));
    if (s < 0.04 || (floor === undefined && T.waterHeightAt(x, z) > y0 + 0.08)) return; const A = place.array, R = rim.array, o = n * 4; A[o] = x; A[o + 1] = z; A[o + 2] = s; A[o + 3] = h; strength.array[n] = k; for (let i = 0; i < 4; i++) R[o + i] = floor ?? T.heightAt(x + (i & 1 ? s : -s), z + (i & 2 ? s : -s)); n++;
  };
  const quality = () => { reach.value = REACH[G.quality.tier] || REACH.high; far = reach.value ** 2; }; quality(); G.events.on('quality', quality);
  // Anew for every picture, because a trail camera sees people whom you do not see. Mirrors leave layer 0 out, and this with it.
  const before = G.scene.onBeforeRender; G.scene.onBeforeRender = (r, s, cam, target) => {
    if (cam.layers.isEnabled(0)) { n = 0; ex = cam.matrixWorld.elements[12]; ez = cam.matrixWorld.elements[14]; for (const f of shade) f(ball); g.instanceCount = n; for (const a of [place, rim, strength]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = n > 0; } }
    before?.call(s, r, s, cam, target);
  };
  return shade;
}
