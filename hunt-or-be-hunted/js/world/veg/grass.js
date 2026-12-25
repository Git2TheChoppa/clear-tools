// Meadow grass around the camera. Rings of square patches: single curved blades with painted tufts between them nearby, fewer and wider ones further
// out, tufts alone to the edge, and beyond it sparse clumps that keep the distance from looking mown. The graphics card grows every blade from a hash of
// its place on the map, so nothing is stored and nothing is computed here per blade; the only work is choosing which patches are in view. Each blade is
// lit once per corner, which keeps thick grass cheap.
import * as THREE from 'three';
import { GLSL_GLOBALS, GLSL_SHARED, GLSL_FOG, globalUniforms } from '../../render/globals.js';
import { GLSL_PALETTE } from '../palette.js';
import { GLSL_LEAF_LIGHT, GLSL_LEAF_TEX, quads, hillShade } from './material.js';
import { GLSL_LAND, landMaps } from './land.js';
import { tileUV } from './atlas.js';

const FLOATS = 6, v4 = (a) => `vec4(${a.map((x) => x.toFixed(6)).join(', ')})`;
const vertexShader = (hills) => /* glsl */ `
${GLSL_GLOBALS}${GLSL_SHARED}${GLSL_FOG}${GLSL_PALETTE}${GLSL_LEAF_LIGHT}${GLSL_LAND}
attribute vec4 iP; attribute vec2 iQ;        // x, z, size, ring | height the shade of the trees reaches, how closed the canopy is
${hills.glsl}
uniform vec4 uRing[4], uBand[4], uLain[6]; uniform float uReach; // blades per side, segments, tufts per side, width | fade in from, to, fade out from, to
varying vec4 vC, vF; varying vec3 vT;        // lit colour, amount of random tone | fog | uv, 1 = painted tuft
// Shadow of the trees, looked up once per corner of a blade.
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform highp ${THREE.ShaderChunk.shadowmap_pars_fragment.includes('sampler2DShadow') ? 'sampler2DShadow' : 'sampler2D'} directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
float tap(highp sampler2DShadow m, vec3 c){ return textureLod(m, c, 0.0); }
float tap(highp sampler2D m, vec3 c) {
  return step(c.z, dot(textureLod(m, c.xy, 0.0), vec4(1.0, 1.0 / 256.0, 1.0 / 65536.0, 1.0 / 16777216.0) * (255.0 / 256.0)));
}
float treeShade(vec3 wp, float beyond) {
  vec4 q = directionalShadowMatrix[0] * vec4(wp, 1.0); vec3 c = q.xyz / q.w; vec2 e = min(c.xy, 1.0 - c.xy);
  float k = smoothstep(0.0, 0.07, min(e.x, e.y)) * step(c.z, 1.0);
  return k <= 0.0 ? beyond : mix(beyond, tap(directionalShadowMap[0], c - vec3(0.0, 0.0, 0.0006)), k);
}
#else
float treeShade(vec3 wp, float beyond){ return beyond; }
#endif
vec3 rnd(ivec2 c, uint k) {
  uvec3 v = uvec3(uvec2(c + 65536), k) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}
void main(){
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vF = vec4(0.0); vT = vec3(0.0);
  int ring = int(iP.w + 0.5); vec4 K = uRing[ring], B = uBand[ring];
  int quad = gl_VertexID >> 2, corner = gl_VertexID & 3, side = int(K.x), segs = int(K.y), blades = side * side * segs;
  bool tuft = quad >= blades; int per = tuft ? int(K.z) : side, id = tuft ? quad - blades : quad / segs;
  if (id >= per * per) return;
  float cell = iP.z / float(per); ivec2 c = ivec2(id % per, id / per), wc = ivec2(floor(iP.xy / cell + 0.5)) + c;
  vec3 r = rnd(wc, tuft ? 7u : 3u), q = rnd(wc, tuft ? 19u : 11u);
  vec2 root = iP.xy + (vec2(c) + 0.5 + (r.xy - 0.5) * 1.35) * cell;
  float dist = distance(root, cameraPosition.xz), band = smoothstep(B.x, B.y, dist) * (1.0 - smoothstep(B.z, B.w, dist));
  if (band <= 0.0) return;
  float g = gndMap(root).b; if (g < 0.03) return; float lush = vnoise(root * 0.21 + 3.1), clump = vnoise(root * 1.15), snow = uWeather.x;
  // how many stand here, how tall they are. Blades shrink away one by one instead of popping.
  float want = smoothstep(0.03, 0.55, g) * mix(0.62, 1.2, clump) * band * (1.0 - 0.5 * snow) * (1.0 - (0.8 * snow + 0.4 * uSeason.x) * iQ.y),
    grow = smoothstep(r.z * 0.86, r.z * 0.86 + 0.14, want);
  if (grow <= 0.0) return;
  float H = mix(0.17, 0.62, g * g) * mix(0.55, 1.4, lush) * mix(0.7, 1.2, clump) * mix(0.62, 1.25, q.x)
    * dot(uSeason, vec4(1.0, 0.8, 0.62, 1.05)) * (1.0 - 0.62 * snow) * grow, far = smoothstep(0.3, 0.92, dist / uReach);
  float y0 = ring > 1 ? gndLin(root) : gndY(root); vec2 off = root - uPlayerP.xz;
  float dp = max(length(off), 0.05), push = smoothstep(1.45, 0.35, dp) * step(abs(uPlayerP.y - y0), 1.2); H *= 1.0 - 0.45 * push;
  for (int i = 0; i < 6; i++) { vec4 l = uLain[i]; if (l.w > 0.0) H *= 1.0 - 0.88 * l.w * smoothstep(1.0, 0.55, distance(root, l.xy) / l.z + 0.3 * (r.x - 0.5)); }
  vec2 sway = windSway(vec3(root.x, 0.0, root.y));
  float gust = clamp(dot(sway, uWind.xy) * 1.1, 0.0, 1.0), yaw = q.y * 6.2832, up = float(corner >> 1),
    s = float(corner & 1) * 2.0 - 1.0;
  vec2 dir = vec2(cos(yaw), sin(yaw)), right = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0]) + vec2(1e-5, 0.0));
  float t = tuft ? up : (float(quad % segs) + up) / float(segs);
  vec2 lean = dir * (tuft ? 0.12 : mix(0.12, 0.85, q.z * q.z)) * (1.0 + 0.35 * uSeason.x + 0.25 * snow) * H + sway * H * 0.8
    + off / dp * push * H * 1.1;
  if (tuft) lean += normalize(root - cameraPosition.xz) * H * 0.22 * (1.0 - far);
  float bow = min(dot(lean, lean) / (H * H + 1e-5), 1.0); lean *= mix(1.0, 0.85, bow); float top = H * sqrt(1.0 - 0.72 * bow);
  vec3 tip = vec3(lean.x, top, lean.y), mid = vec3(lean.x * 0.22, top * 0.62, lean.y * 0.22),
    p = tuft ? tip * t : mid * 2.0 * t * (1.0 - t) + tip * t * t, along = normalize(tuft ? tip : mid * (1.0 - 2.0 * t) + tip * t);
  vec2 across = tuft ? normalize(mix(dir * sign(dot(dir, right) + 1e-4), right, 0.55))
    : normalize(mix(vec2(-dir.y, dir.x) * sign(dot(vec2(-dir.y, dir.x), right) + 1e-4), right, 0.35));
  vec3 sv = vec3(across.x, 0.0, across.y); float w;
  if (tuft) {
    float seed = step(q.z, uSeason.x * 0.42 + uSeason.w * 0.2 + uSeason.y * 0.2);
    w = mix(0.24, 0.4, q.x) * K.w * mix(0.7, 1.0, g) * grow * (1.0 - 0.58 * snow); p *= 1.12; // under snow only the tips look out, or they would lie there like dashes
    vec4 R = seed > 0.5 ? ${v4(tileUV('grassSeed'))} : r.x < 0.55 ? ${v4(tileUV('grassA'))} : ${v4(tileUV('grassB'))};
    vT = vec3(mix(R.x, R.z, q.y < 0.5 ? s * 0.5 + 0.5 : 0.5 - s * 0.5), mix(R.y, R.w, mix(t, 0.42 + 0.58 * t, snow)), 1.0);
  }
  else w = (mix(0.0022, 0.0048, r.x) + dist * 0.0006) * K.w * (1.0 - t * t) * grow;
  vec3 wp = vec3(root.x, y0 - 0.03, root.y) + p + sv * s * w, V = normalize(cameraPosition - wp), N = normalize(cross(along, sv));
  if (dot(N, V) < 0.0) N = -N;
  N = normalize(mix(normalize(N + sv * s * 0.45), vec3(0.0, 1.0, 0.0), mix(0.42, 1.0, far)));
  // ---- colour ---- the same tint the ground takes on where the grass ends
  // some blades are still green, most have bleached
  float hue = tuft ? 0.5 : r.y; vec3 a = grassTint(root, mix(mix(t * 0.95, 0.6 + 0.4 * t, snow), 0.55, far));
  a = mix(a, palGrassTip() * vec3(1.05, 0.98, 0.9), (1.0 - far) * 0.5 * step(0.72, hue) * t);
  a = mix(a, vec3(0.105, 0.12, 0.032) * (0.5 + 0.9 * t),
    (1.0 - far) * uSeason.x * 0.7 * smoothstep(0.32, 0.12, hue + clump * 0.2));
  a = mix(a, dot(a, vec3(0.34, 0.5, 0.16)) * vec3(1.14, 1.0, 0.68), (0.42 * uSeason.x + 0.3 * uSeason.y) * (1.0 - 0.6 * far));
  a *= mix(1.0, mix(0.7, 1.26, r.z), 1.0 - far) * (1.0 + 0.3 * (gust - 0.35) * t); a = mix(a, a * 0.75, uWeather.y * 0.6);
  float gold = uSeason.x * iQ.y; a = mix(a, vec3(0.45, 0.31, 0.09) * (0.75 + 0.45 * t), gold * 0.68); // from the leaves above and below
  a = mix(mix(a, vec3(0.36, 0.3, 0.21) * (0.75 + 0.5 * r.z), snow * 0.8), vec3(0.8, 0.84, 0.9), snow * mix(0.25, 0.7 * t, step(0.35, q.x)));
  float ao = mix(mix(0.34, 0.56, 1.0 - g) + 0.25 * gold, 1.0, smoothstep(0.0, 0.7, t)), hill = hillLight(wp),
    sun = hill * treeShade(wp, mix(0.14, 1.0, smoothstep(iQ.x - 3.0, iQ.x + 1.5, wp.y)));
  ao = mix(ao, 0.92, max(far, snow * 0.85));
  vec3 S = uSunCol.rgb * uSunCol.w, thr = a * vec3(1.32, 1.3, 0.85) * mix(0.55, 0.15, far) * (1.0 - snow * 0.5);
  float gloss = pow(clamp(dot(reflect(-uSunDir.xyz, N), V), 0.0, 1.0), 6.0) * (1.0 - far);
  vC.rgb = leafLight(a, thr, mix(0.4, 0.1, far), ao, N, V, uSunDir.xyz, S * sun, S * hill)
    + (a + thr * 0.3) * ambientLit(N) * ao * (1.0 - 0.5 * iQ.y) + S * sun * gloss * 0.022 * ao;
  vC.rgb = lampLit(vC.rgb, wp); vC.a = 1.0 - far; vF = valleyFog(wp, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uLeafA; uniform vec2 uLeafSize; varying vec4 vC, vF; varying vec3 vT;
${GLSL_LEAF_TEX}
void main() {
  vec3 c = vC.rgb; float al = 1.0;
  if (vT.z > 0.5) {
    float mip; vec4 g, t = leafTex(vT.xy, 0.24, mip, g); al = t.a;
    c *= mix(1.0, t.r * 2.0 * mix(0.75, 1.3, t.b), mix(0.35, 1.0, vC.a));
  }
#ifdef ALPHA_TO_COVERAGE
  al = smoothstep(0.4, 0.4 + max(fwidth(al), 0.02), al); if (al <= 0.0) discard;
#else
  if (al < 0.4) discard; al = 1.0;
#endif
  gl_FragColor = vec4(mix(c, vF.rgb, vF.a), al); }`;

export class Grass {
  constructor(G, sun, tex) {
    this.G = G;
    this.sun = sun;
    this.group = new THREE.Group();
    G.scene.add(this.group);
    this.rings = [];
    this.tmp = new Float32Array(16);
    this.uniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      ...globalUniforms(G),
      ...landMaps(G),
      uLeafA: tex.leafA,
      uLeafSize: tex.leafSize,
      uRing: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uBand: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uReach: { value: 48 },
      uLain: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    };
    // 4 m squares that have any grass at all, so bare forest and water cost nothing
    const T = G.terrain, n = (this.n4 = 260);
    this.any = new Uint8Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let b = 0; b <= 2; b++)
          for (let a = 0; a <= 2; a++) m = Math.max(m, T.mapA[(Math.min(T.N - 1, j * 2 + b) * T.N + Math.min(T.N - 1, i * 2 + a)) * 4 + 2]);
        this.any[j * n + i] = m;
      }
  }
  /** (Re)build for the current quality tier. */
  equip() {
    const Q = this.G.quality, R = Q.grassR, low = Q.tier === 'low', k = (Q.grass / 52000 / Math.pow(R / 48, 2)) * ({ low: 0.9, medium: 0.72 }[Q.tier] ?? 1);
    for (const r of this.rings) {
      r.mesh.geometry.dispose();
      r.mesh.removeFromParent();
    }
    this.rings.length = 0;
    if (this.material?.alphaToCoverage !== Q.msaa > 0) {
      this.material?.dispose();
      const hills = hillShade();
      Object.assign(this.uniforms, hills.uniforms);
      this.material = new THREE.ShaderMaterial({
        uniforms: this.uniforms, vertexShader: vertexShader(hills), fragmentShader: FRAG, side: THREE.DoubleSide, lights: true, toneMapped: false,
        alphaToCoverage: Q.msaa > 0,
      });
    }
    this.uniforms.uReach.value = R;
    const a = R * 0.19, b = R * 0.43, per = (perM2, size) => Math.max(1, Math.round(size * Math.sqrt(perM2 * k)));
    // patch size, from, to, blades per side, segments, tufts per side, width
    const plan = [
      [1, 0, a, per(200, 1), low ? 2 : 3, per(30, 1), 1],
      [2, a, b, per(50, 2), 2, per(14, 2), 1.3],
      [4, b, R, 0, 1, per(6.5, 4), 2.1],
      [8, R, R * 2.1, 0, 1, per(0.55, 8), 4.2],
    ];
    plan.forEach(([size, r0, r1, n, segs, m, w], i) => {
      this.uniforms.uRing.value[i].set(n, segs, m, w);
      this.uniforms.uBand.value[i].set(i ? r0 * 0.86 : -2, i ? r0 : -1, r1 * (i < 2 ? 0.9 : i < 3 ? 0.8 : 0.6), r1 * (i < 2 ? 1.05 : 1.02));
      const cap = Math.ceil((Math.PI * (r1 + size) ** 2 - Math.PI * Math.max(0, r0 * 0.86 - size) ** 2) / size / size),
        data = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * FLOATS), FLOATS, 1).setUsage(THREE.DynamicDrawUsage),
        g = new THREE.InstancedBufferGeometry(), q = n * n * segs + m * m;
      g.setIndex(quads(q));
      g.setDrawRange(0, q * 6);
      g.setAttribute('iP', new THREE.InterleavedBufferAttribute(data, 4, 0));
      g.setAttribute('iQ', new THREE.InterleavedBufferAttribute(data, 2, 4));
      g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, this.material);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.rings.push({ size, r0: i ? r0 * 0.86 : 0, r1: r1 * 1.05, data, mesh, cap, quads: q, i });
    });
  }
  /** Somebody heavy lies down at (x, z). Of the six newest places the grass stands up again after `secs`. */
  press(x, z, r = 1.5, secs = 45) {
    const L = (this.lain ??= this.uniforms.uLain.value.map((at) => ({ at, left: 0 })));
    const s = L.find((q) => q.left > 0 && Math.hypot(q.at.x - x, q.at.y - z) < r * 0.45) || L.reduce((a, b) => (b.left < a.left ? b : a));
    s.at.set(x, z, r, s.left > 0 && Math.hypot(s.at.x - x, s.at.y - z) < r * 0.45 ? s.at.w : 0.35);
    s.left = secs;
  }
  rise(dt) {
    if (this.lain) for (const s of this.lain) if (s.at.w > 0 || s.left > 0) s.at.w = Math.max(0, Math.min(1, s.at.w + ((s.left -= dt) > 0 ? dt * 5 : -dt * 0.12)));
  }
  /** Choose the patches this view can see. */
  fit(view) {
    const T = this.G.terrain, tmp = this.tmp, { x, z } = view;
    for (const r of this.rings) {
      const s = r.size, R = r.r1 + s * 0.71, A = r.data.array, i0 = Math.floor((x - R) / s), i1 = Math.floor((x + R) / s), j0 = Math.floor((z - R) / s),
        j1 = Math.floor((z + R) / s), inner = Math.max(0, r.r0 - s * 0.71);
      let n = 0;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const cx = (i + 0.5) * s, cz = (j + 0.5) * s, d = Math.hypot(cx - x, cz - z);
          if (d > R || d < inner || n >= r.cap) continue;
          const u = Math.floor((cx + 520) / 4), v = Math.floor((cz + 520) / 4);
          if (u < 0 || v < 0 || u >= this.n4 || v >= this.n4 || this.any[v * this.n4 + u] < 9) continue;
          const h = T.heightAt(cx, cz);
          if (!view.sees(cx, h - 0.3, cz, 1.4, s * 0.75 + 0.35 + d * 0.02)) continue;
          tmp[0] = cx;
          tmp[1] = h;
          tmp[2] = cz;
          this.sun.sweep(tmp, 16, 0, 1);
          const o = n++ * FLOATS;
          A[o] = i * s;
          A[o + 1] = j * s;
          A[o + 2] = s;
          A[o + 3] = r.i;
          A[o + 4] = h + tmp[13];
          A[o + 5] = Math.min(1, T.forestAt(cx, cz) * 1.1);
        }
      r.mesh.geometry.instanceCount = n;
      r.mesh.visible = n > 0;
      if (n) {
        r.data.clearUpdateRanges();
        r.data.addUpdateRange(0, n * FLOATS);
        r.data.needsUpdate = true;
      }
    }
  }
  dispose() {
    this.material.dispose();
    for (const r of this.rings) r.mesh.geometry.dispose();
    this.group.removeFromParent();
  }
}
