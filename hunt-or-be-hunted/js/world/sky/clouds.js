// Low clouds: ray-marched volumes baked into a map of the whole upper hemisphere, a strip per frame, so the price does not depend on
// the screen. The dome cross-fades between the last two finished maps, sliding each along with the wind.
import * as THREE from 'three';
import { FullPass } from '../../render/post/pass.js';

/** Hemisphere <-> square (octahedral, horizon on the border). */
export const GLSL_SKYMAP = /* glsl */ `
vec2 skyUV(vec3 d) {
  d.y = max(d.y, 0.0);
  vec2 p = d.xz / (abs(d.x) + d.y + abs(d.z));
  return vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5;
}
vec3 skyDir(vec2 uv) {
  vec2 e = uv * 2.0 - 1.0, p = vec2(e.x + e.y, e.x - e.y) * 0.5;
  return normalize(vec3(p.x, max(1.0 - abs(p.x) - abs(p.y), 0.0), p.y));
}
// metres along a ray of slope y until it reaches altitude h over the curved earth
float shell(float y, float h) {
  float b = 6371000.0 * y;
  return sqrt(b * b + 12742000.0 * h) - b;
}
`;
/** How much sunlight the clouds let through to a place in the valley, looked up in the same maps the sky is drawn from. */
const GLSL_SHADE =
  GLSL_SKYMAP +
  /* glsl */ `
uniform sampler2D tShadeA, tShadeB;
uniform vec4 uShadeA, uShadeB; // metres from the valley's origin to the middle of each map; .z blend old -> new, .w strength
uniform vec4 uShadeSun; // metres toward the light per metre of height, height of the clouds
float cloudLight(vec2 p) {
  float s = 0.0;
  if (uShadeA.w > 0.0)
    for (int i = 0; i < 4; i++) { // four taps for the soft edge the size of the sun gives them
      vec2 q = p + uShadeSun.xy * uShadeSun.z + (vec2(i & 1, i >> 1) - 0.5) * 26.0;
      float h = uShadeSun.z;
      s += mix(textureLod(tShadeA, skyUV(normalize(vec3(q.x + uShadeA.x, h, q.y + uShadeA.y))), 0.0).a,
        textureLod(tShadeB, skyUV(normalize(vec3(q.x + uShadeB.x, h, q.y + uShadeB.y))), 0.0).a, uShadeA.z);
    }
  return 1.0 - 0.25 * s * uShadeA.w;
}
`;
const DENSITY = /* glsl */ `
precision highp sampler3D;
uniform sampler3D tShape, tDetail;
uniform sampler2D tSheet;
uniform vec4 uCov; // cover, flatness (stratus), tower (thunderhead), extinction per metre
uniform vec4 uSlab; // base, top (m), noise drift (m) x z
uniform vec4 uSeed; // sheet offset, evolution, bake number
uniform vec4 uLight; // direction to the light, how far the cover has broken up on that side (a shower moving off)
float remap(float x, float a, float b) { return clamp((x - a) / (b - a), 0.0, 1.0); }
// Where clouds may grow: x how solid, y how tall. Read from a blurred level of the sheet, because any fine detail in a map without height
// stands in the sky as a curtain of vertical folds; the volumes below give the edges their shape.
vec2 field(vec2 p) {
  vec2 q = p + uSlab.zw;
  float big = textureLod(tSheet, q / 21000.0 + uSeed.xy, SHEET_LOD - 1.0).a, mid = textureLod(tSheet, q / 7300.0 + uSeed.yx, SHEET_LOD).b,
        n = big * 0.55 + mid * 0.45;
  float c = remap(n, 0.80 - 0.62 * uCov.x, 0.98 - 0.52 * uCov.x);
  // in fair weather they stand apart: heaps a kilometre or two wide, in loose groups, with steep sides
  float fair = smoothstep(0.75, 0.42, uCov.x), heap = 0.0;
  if (fair > 0.0) {
    heap = textureLod(tSheet, q / 96000.0 + uSeed.yx, SHEET_LOD - 3.0).r + (big - 0.5) * 0.9 + (mid - 0.5) * 0.3;
    heap = remap(heap + 0.16 * uCov.z, 1.10 - uCov.x, 1.54 - uCov.x);
    c = mix(c, smoothstep(0.0, 0.10, heap) * (0.62 + 0.38 * heap), fair);
  }
  c = mix(c, 0.45 + 0.75 * n, uCov.y * uCov.x);
  c *= 1.0 - uLight.w * smoothstep(-3500.0, 4500.0, dot(p, normalize(uLight.xz)) + (mid - 0.5) * 6000.0);
  float sheet = mix(0.10 + 0.90 * smoothstep(0.05, 0.85, c), 1.0, uCov.z * c);
  // when thunder is about they grow together, and some swell into towers
  float pile =
    (0.28 + 0.72 * smoothstep(0.0, 0.9, heap)) * mix(1.0 / (1.0 + 2.1 * uCov.z), 1.0 - 0.40 * uCov.z, smoothstep(0.46, 0.74, big));
  return vec2(c, mix(sheet, pile, fair));
}
// fine carves the billows; without it the result is a slightly larger smooth hull, good enough for shadows and for finding the edge
float density(vec3 p, bool fine) {
  float h = (p.y - uSlab.x) / (uSlab.y - uSlab.x);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec2 f = field(p.xz);
  if (f.x < 0.01) return 0.0;
  vec3 q = vec3(p.x + uSlab.z, p.y, p.z + uSlab.w);
  vec4 s = textureLod(tShape, q * vec3(1.0, 1.7, 1.0) / 4300.0 + vec3(0.0, -uSeed.z, 0.0), 0.0);
  f = field(p.xz + (s.gb - 0.5) * 700.0);
  float sh = remap(s.r, -(1.0 - (s.g * 0.65 + s.b * 0.35)), 1.0);
  float hh = h / mix(f.y, 0.5, uCov.y * (1.0 - uCov.z));
  float prof = smoothstep(0.0, 0.06, hh) * mix(sqrt(clamp(1.0 - hh * hh, 0.0, 1.0)), smoothstep(1.0, 0.5, hh), uCov.y);
  float d = remap(sh * prof, 1.0 - f.x * 0.86, 1.0 - f.x * 0.42),
        lid = 0.4 * uCov.x * uCov.x * uCov.y * smoothstep(0.1, 0.6, f.x) * smoothstep(0.0, 0.08, h) * smoothstep(0.7, 0.4, h);
  if (d <= lid || !fine) return max(d, lid); // a closed lid is never quite empty
  vec4 e = textureLod(tDetail, q / 610.0 + vec3(0.0, -uSeed.z * 5.0, 0.0), 0.0);
  float er = mix(1.0 - e.r, e.r, clamp(hh * 5.0, 0.0, 1.0));
  return max(remap(d, (1.0 - er) * 0.72 * (1.0 - 0.55 * d), 1.0), lid);
}
`;
const MARCH =
  GLSL_SKYMAP +
  DENSITY +
  /* glsl */ `
varying vec2 vUv;
float hg(float c, float g) {
  float k = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (k * sqrt(k));
}
void main() {
  vec3 d = skyDir(vUv);
  float t0 = shell(d.y, uSlab.x), t1 = min(shell(d.y, uSlab.y), t0 + 12000.0);
  gl_FragColor = vec4(0.0);
  if (t0 > 52000.0) return;
  float mu = dot(d, uLight.xyz), big = max((t1 - t0) / float(STRIDES), 60.0), small = clamp(big * 0.22, 20.0, 20.0 + t0 * 0.002);
  vec3 ph = vec3(mix(hg(mu, 0.82), hg(mu, -0.25), 0.35), mix(hg(mu, 0.45), hg(mu, -0.12), 0.4), 1.0);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed.w * 5.588, vec2(0.06711056, 0.00583715)))), t = t0 + small * j, T = 1.0,
        far = 0.0, sum = 0.0, seen = t; // everything nearer than "seen" has been looked at closely
  vec2 L = vec2(0.0);
  int inside = 0, back = int(big / small) + 1;
  for (int i = 0; i < STEPS; i++) {
    if (t > t1) break;
    vec3 p = vec3(d.x * t, d.y * t + t * t / 12742000.0, d.z * t);
    if (inside == 0) {
      if (density(p, false) > 0.0) {
        inside = back;
        t = max(t - big + small, seen);
      } else
        t += big;
      continue;
    }
    float a = density(p, true);
    if (a < 0.004) {
      inside--;
      t += small;
      seen = t;
      continue;
    }
    inside = max(inside, 5);
    float tau = 0.0, s = 42.0;
    vec3 q = p;
    for (int k = 0; k < LIGHT; k++) {
      q += uLight.xyz * s;
      tau += density(q, k < 1) * s;
      s *= GROW;
    }
    tau *= uCov.w;
    vec3 oct = ph * vec3(0.55, 0.42, 0.34) * exp(-tau * vec3(1.0, 0.32, 0.075));
    float hgt = clamp((p.y - uSlab.x) / (uSlab.y - uSlab.x), 0.0, 1.0), edge = 1.0 - exp(-a * uCov.w * 130.0);
    float lit = (oct.x + oct.y + oct.z) * mix(1.0, 0.45 + 0.55 * edge, 0.5 - 0.5 * mu),
          amb = (0.42 + 0.58 * hgt) * mix(1.0, 0.72, a * (1.0 - hgt));
    float w = T * (1.0 - exp(-a * uCov.w * small));
    L += w * vec2(lit, amb);
    far += w * t;
    sum += w;
    T -= w;
    if (T < 0.015) {
      T = 0.0;
      break;
    }
    t += small;
    seen = t;
  }
  gl_FragColor = vec4(sqrt(clamp(L * vec2(0.25, 1.0), 0.0, 1.0)), sum > 0.0 ? 1.0 - exp(-far / sum / 24000.0) : 0.0, 1.0 - T);
}`;
// The march starts at a jittered depth in every texel. The jitter pattern is made to vanish in a 3x3 average, which is taken here, once per map.
// It also enlarges a quick map softly to full size.
const SETTLE = /* glsl */ `
uniform sampler2D tRaw;
uniform float uTexel;
varying vec2 vUv;
void main() {
  vec4 s = vec4(0.0);
  float far = 0.0;
  for (int i = -1; i < 2; i++)
    for (int j = -1; j < 2; j++) {
      vec4 c = textureLod(tRaw, vUv + vec2(i, j) * uTexel, 0.0);
      s += c;
      far += c.b * c.a;
    }
  gl_FragColor = vec4(s.rg / 9.0, s.a > 0.0 ? far / s.a : 0.0, s.a / 9.0);
}`;

// map size, coarse strides across the slab, step limit, light samples, frames per map, size of the quick map after a jump
const TIER = {
  low: [384, 12, 44, 3, 64, 384],
  medium: [640, 16, 64, 4, 80, 512],
  high: [1024, 20, 84, 5, 96, 896],
  ultra: [1024, 24, 100, 6, 96, 1024]
};
/** Growth of the steps toward the light: few or many, together they always reach about a kilometre. */
const GROW = { 3: '4.2', 4: '2.55', 5: '1.9', 6: '1.6' };
export function createClouds(G, noise) {
  const r = G.renderer,
    pass = new FullPass(r),
    v4 = () => ({ value: new THREE.Vector4() }),
    // the level of the sheet that is 64 texels wide
    SHEET_LOD = (Math.log2(noise.sheets.image.width) - 6).toFixed(1);
  const uniforms = {
      tShape: { value: noise.shape },
      tDetail: { value: noise.detail },
      tSheet: { value: noise.sheets },
      uCov: v4(),
      uSlab: v4(),
      uSeed: v4(),
      uLight: v4()
    },
    settle = pass.material(SETTLE, { tRaw: { value: null }, uTexel: { value: 0 } });
  let size = 0,
    frames = 64,
    fine = null,
    quick = null,
    raw = null,
    rough = null,
    ring = [],
    row = 0,
    count = 0;
  const C = {
    old: null,
    cur: null,
    blend: 1,
    empty: true,
    /** Metres the clouds have travelled. */
    wind: new THREE.Vector2(),
    /** Wind plus where the camera stands: what a map is centred on. */
    drift: new THREE.Vector2()
  };
  let stale = true,
    solo = true;
  const make = (n) => {
      const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false });
      t.at = new THREE.Vector2();
      t.night = 0;
      return t;
    },
    spare = () => ring.find((t) => t !== C.old && t !== C.cur);
  function fit() {
    const [n, strides, steps, light, f, sketch] = TIER[G.quality.tier];
    if (n === size) return;
    for (const t of ring) t.dispose();
    raw?.dispose();
    rough?.dispose();
    fine?.dispose();
    quick?.dispose();
    size = n;
    frames = f;
    fine = pass.material(MARCH, uniforms, { SHEET_LOD, STRIDES: strides, STEPS: steps, LIGHT: light, GROW: GROW[light] });
    quick = pass.material(MARCH, uniforms, { SHEET_LOD, STRIDES: 14, STEPS: 48, LIGHT: 3, GROW: GROW[3] });
    ring = [make(n), make(n), make(n)];
    raw = make(n);
    rough = make(sketch);
    C.old = C.cur = ring[0];
    stale = true;
  }
  G.events.on('quality', fit);
  fit();
  r.domElement.addEventListener('webglcontextrestored', () => {
    stale = true;
  });
  /**
   * For whoever maps where sunlight falls in the valley: GLSL `float cloudLight(vec2 xz)` and its uniforms. Set `used` when it is in
   * use, or the clouds dim the sun for the whole valley at once.
   */
  C.shade = {
    glsl: GLSL_SHADE,
    uniforms: { tShadeA: { value: null }, tShadeB: { value: null }, uShadeA: v4(), uShadeB: v4(), uShadeSun: v4() },
    used: false
  };
  C.castShade = (light, deck, strength) => {
    const u = C.shade.uniforms,
      w = C.wind;
    u.tShadeA.value = C.old.texture;
    u.tShadeB.value = C.cur.texture;
    u.uShadeA.value.set(w.x - C.old.at.x, w.y - C.old.at.y, C.blend, C.empty ? 0 : strength);
    u.uShadeB.value.set(w.x - C.cur.at.x, w.y - C.cur.at.y, 0, 0);
    u.uShadeSun.value.set(light.x / light.y, light.z / light.y, deck, 0);
  };
  const finish = (from, to) => {
    settle.uniforms.tRaw.value = from.texture;
    settle.uniforms.uTexel.value = 1 / from.width;
    pass.draw(settle, to);
    to.at.copy(from.at);
    to.night = from.night;
  };
  function begin(t, st) {
    t.at.copy(C.drift);
    t.night = st.night;
    uniforms.uCov.value.set(st.cover, st.flat, st.tower, st.density);
    uniforms.uSlab.value.set(st.base, st.top, C.drift.x, C.drift.y);
    uniforms.uSeed.value.set(st.seed, st.seed * 0.37 + 0.13, st.age, ++count % 64);
    uniforms.uLight.value.set(st.light.x, st.light.y, st.light.z, st.parting);
  }
  /**
   * Advance the maps by one strip. After a jump in time a small, quick map covers up until the first fine one is ready; `full` goes
   * straight to the fine one.
   */
  C.bake = (st, jump, full) => {
    C.empty = st.cover < 0.02;
    if (C.empty) {
      stale = true;
      return;
    }
    if (jump || full || stale) {
      const from = full ? raw : rough;
      begin(from, st);
      from.scissorTest = false;
      pass.draw(full ? fine : quick, from);
      C.old = C.cur = ring[0];
      finish(from, C.cur);
      solo = true;
      stale = false;
      row = 0;
      C.blend = 1;
      return;
    }
    if (row === 0) begin(raw, st);
    const n = Math.ceil(size / frames) * (solo ? 4 : 1);
    raw.scissorTest = true;
    raw.scissor.set(0, row, size, n);
    pass.draw(fine, raw);
    row += n;
    C.blend = solo ? 1 : Math.min(1, row / size);
    if (row >= size) {
      const next = spare();
      finish(raw, next);
      C.old = C.cur;
      C.cur = next;
      row = 0;
      C.blend = 0;
      solo = false;
    }
  };
  return C;
}
