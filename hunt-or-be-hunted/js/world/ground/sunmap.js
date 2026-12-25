// Where direct sunlight (or moonlight) gets to, valley-wide. The sky's shadow map only covers the area around the camera and knows nothing of hills,
// so this one marches from every 2 m of ground toward the light and writes down
//   r  height the shadow of the hills reaches here, metres     g  light left after the tree crowns, 0..1, at ground level     b  softness of the hill shadow's edge, metres
//   a  light the drifting clouds let through, 0..1
// It is redrawn in slices as the sun moves, and the result glides from one drawing to the next.
import * as THREE from 'three';
import { GLSL_HEIGHT, MAP_UV } from './maps.js';
import { createPass } from './pass.js';

const SLICES = 8, MARCH = /* glsl */`varying vec2 vUv; uniform sampler2D tCanopy; uniform vec4 uSun; uniform float uLeaf; ${MAP_UV}${GLSL_HEIGHT}
void main(){
  vec2 p = vUv * 1042.0 - 521.0; float h = groundLin(p), top = uSun.w + dot(p, uSun.xy) * uSun.z, soft = 14.0, open = 1.0, t = 4.0;
  for (int i = 0; i < STEPS; i++) {
    vec2 q = p + uSun.xy * t; float up = t * uSun.z; if (up > 170.0 || max(abs(q.x), abs(q.y)) > 519.0) break; float g = hTexel(ivec2((q + 521.0) * 0.5)), cut = g - up; if (cut > top) { top = cut; soft = 0.5 + t * 0.04; }
    vec4 c = texture2D(tCanopy, MAP_UV(q)); float crown = g + c.b * 32.0, y = h + 0.4 + up; open *= 1.0 - smoothstep(0.0, 2.2, crown - y) * smoothstep(g + 0.8, g + 2.6, y) * clamp(c.r * 0.55 + c.g * 0.48 * uLeaf, 0.0, 0.8); t += max(2.0, t * 0.06);
  }
  gl_FragColor = vec4(top - 0.25, open, soft, 1.0);
}`;
const blendFrag = (clouds) => `varying vec2 vUv; uniform sampler2D tA, tB; uniform float uK; ${clouds?.glsl || 'float cloudLight(vec2 p){ return 1.0; }'}
void main(){ gl_FragColor = vec4(mix(texture2D(tA, vUv), texture2D(tB, vUv), uK).rgb, cloudLight(vUv * 1042.0 - 521.0)); }`;

/** How much of its summer shade a birch crown keeps in autumn, winter, spring, summer. */
export const LEAF = [0.8, 0.28, 0.6, 1];
/** Even in the shadow of a hill some of the low sun's glow arrives from the bright sky around it. */
const GLOW = 0.20;
/** GLSL: sunReach = x past the hills, y past the hills and the trees (for things on the ground), at a world position.
 *  sunDisc(x) = share of that light which is the sun itself: the glow left in a hill's shadow must not flash in water. */
export const GLSL_SUNMAP = /* glsl */`
uniform sampler2D tSun;
vec2 sunReach(vec3 wp){ vec4 s = texture2D(tSun, MAP_UV(wp.xz)); float hill = mix(${GLOW.toFixed(2)}, 1.0, smoothstep(-s.b, s.b, wp.y - s.r)) * s.a; return vec2(hill, hill * s.g); }
float sunDisc(float hill){ return max(0.0, 1.0 - ${GLOW.toFixed(2)} / hill) / ${(1 - GLOW).toFixed(2)}; }`;

/** three's own light loop, and the line this adds to it. */
const LIGHT = 'getDirectionalLightInfo( directionalLight, directLight );', HILL = LIGHT + ' hillNow = hillLight( vFogWP ); directLight.color *= hillNow;', HEMI = 'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )';
/** Put every lit material that uses fog in the same hill shadow as the ground, so trees, animals and people go dark together with it. Call before those materials compile. */
function shareHillShade(handle) {
  const C = THREE.ShaderChunk; if (C.lights_fragment_begin.includes(HILL)) return;
  C.lights_pars_begin = `#ifdef USE_FOG\nuniform sampler2D tHillShade; float hillLight( vec3 wp ) { vec4 s = texture2D( tHillShade, ( wp.xz + 521.0 ) / 1042.0 ); return mix( ${GLOW.toFixed(2)}, 1.0, smoothstep( -s.b, s.b, wp.y - s.r ) ) * s.a; }
float hillNow = 1.0;
// Shade has a light side and a dark one: the sky round the sun is the brightest part of it, and whatever stands in the sun near by throws some of it back.
vec3 shadeLight( vec3 sky, vec3 n ) {
  n = ( vec4( n, 0.0 ) * viewMatrix ).xyz; float side = dot( n.xz, uSunDir.xz ) / max( length( uSunDir.xz ), 0.05 ) * uSunDir.w;
  return sky * ( 1.0 + 0.35 * side ) + uSunCol.rgb * uSunCol.w * uSunDir.w * hillNow * 0.06 * ( 1.0 + 0.6 * side - 0.4 * n.y );
}
#endif\n` + C.lights_pars_begin;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(LIGHT, `${LIGHT}\n#ifdef USE_FOG\n${HILL.slice(LIGHT.length)}\n#endif`)
    .replace(`irradiance += ${HEMI};`, `#ifdef USE_FOG\nirradiance += shadeLight( ${HEMI}, geometryNormal );\n#else\nirradiance += ${HEMI};\n#endif`);
  for (const id in THREE.ShaderLib) { const u = THREE.ShaderLib[id].uniforms; if (u?.fogColor) u.tHillShade = { value: handle }; }
}
/** three's light loop with `expr` in place of the hill shadow, for the ground's own material. */
export const lightLoop = (expr) => THREE.ShaderChunk.lights_fragment_begin.replace('hillLight( vFogWP )', expr);

export function createSunMap(G, maps, horizon, size) {
  const pass = createPass(G.renderer), make = () => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  let a = make(), b = make(), next = make(); const out = make(), sun = new THREE.Vector4(), dir = new THREE.Vector3(0, -1, 0), leaf = { value: 1 }, drawn = new THREE.Vector3(0, -1, 0), now = new THREE.Vector3();
  const march = pass.material(MARCH, { ...maps.uniforms, uSun: { value: sun }, uLeaf: leaf }, { defines: { STEPS: size > 300 ? 72 : 56 } }), clouds = G.sky?.clouds?.shade, blend = pass.material(blendFrag(clouds), { tA: { value: null }, tB: { value: null }, uK: { value: 1 }, ...clouds?.uniforms }); let slice = -1, k = 1, frame = 0, dirty = true;
  if (clouds) clouds.used = true;
  // Built-in materials clone their uniforms, which render textures do not survive. A plain object that points at the same GPU texture does.
  const handle = {}, share = () => { const props = G.renderer.properties; props.get(handle).__webglTexture = props.get(out.texture).__webglTexture; }; G.events.on('context:restored', () => { dirty = 'all'; });
  const aim = (v) => { const w = G.u.uSeason.value; leaf.value = w[0] * LEAF[0] + w[1] * LEAF[1] + w[2] * LEAF[2] + w[3] * LEAF[3]; const l = Math.hypot(v.x, v.z) || 1e-4, tan = Math.max(0.01, v.y / l); sun.set(v.x / l, v.z / l, tan, horizon.lightCut(Math.atan2(v.z, v.x), tan)); dir.copy(v); };
  const strip = (rt, i, n) => { rt.scissorTest = n > 1; const h = size / n; rt.scissor.set(0, Math.round(i * h), size, Math.round((i + 1) * h) - Math.round(i * h)); pass.draw(march, rt); };
  const mix = (x) => { k = x; blend.uniforms.tA.value = a.texture; blend.uniforms.tB.value = b.texture; blend.uniforms.uK.value = x * x * (3 - 2 * x); pass.draw(blend, out); };
  aim(now.copy(G.env.sunDir).normalize()); mix(1); share(); shareHillShade(handle);
  return {
    texture: out.texture,
    update(dt) {
      now.copy(G.env.sunDir); if (now.lengthSq() < 0.5) return; now.normalize(); share();
      if (now.dot(drawn) < 0.9990 || dirty === 'all') { aim(now); strip(b, 0, 1); drawn.copy(now); slice = -1; dirty = false; mix(1); return; }   // a jump in time: redraw at once
      if (k < 1) { mix(Math.min(1, k + dt / 0.7)); return; }
      if (clouds && ++frame % 3 === 0) mix(k);   // the shadows of the clouds drift less than a metre in three frames, and their edges are thirty metres wide
      if (slice < 0) { if (!dirty && now.dot(drawn) > 0.999998) return; aim(now); slice = 0; dirty = false; }
      strip(next, slice, SLICES); if (++slice === SLICES) { slice = -1; drawn.copy(dir); const old = a; a = b; b = next; next = old; k = 0; mix(0); }
    },
    /** Trees changed. `all` redraws right away. */
    invalidate(all) { dirty = all ? 'all' : dirty || true; },
    dispose() { for (const t of [a, b, next, out]) t.dispose(); march.dispose(); blend.dispose(); pass.dispose(); },
  };
}
