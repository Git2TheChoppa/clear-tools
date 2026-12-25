// Noise volumes and cloud sheets for the sky, painted once on the GPU at load.
import * as THREE from 'three';
import { RNG } from '../../core/math.js';
import { FullPass } from '../../render/post/pass.js';

const HASH = /* glsl */ `
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return v;
}
vec3 h3(ivec3 i, int per, int seed) {
  ivec3 q = ((i % per) + per) % per;
  return vec3(pcg(uvec3(q + seed * 101))) / 4294967295.0;
}
float perlin(vec3 x, int per, int seed) {
  vec3 i = floor(x), f = x - i;
  ivec3 I = ivec3(i);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 fo = vec3(o), g = h3(I + o, per, seed) * 2.0 - 1.0, w = mix(1.0 - u, u, fo);
    r += dot(g, f - fo) * w.x * w.y * w.z;
  }
  return r;
}
// 1 at a cell centre, 0 far from any
float worley(vec3 x, int per, int seed) {
  vec3 i = floor(x), f = x - i;
  ivec3 I = ivec3(i);
  float d = 1.0;
  for (int a = -1; a < 2; a++)
    for (int b = -1; b < 2; b++)
      for (int c = -1; c < 2; c++) {
        ivec3 o = ivec3(a, b, c);
        vec3 q = vec3(o) + h3(I + o, per, seed) - f;
        d = min(d, dot(q, q));
      }
  return 1.0 - sqrt(d);
}
`;
const VOLUME = /* glsl */ `
uniform float uZ;
varying vec2 vUv;
${HASH}
void main() {
  vec3 p = vec3(vUv, uZ);
#ifdef DETAIL
  float a = worley(p * 2.0, 2, 5), b = worley(p * 4.0, 4, 6), c = worley(p * 8.0, 8, 7);
  gl_FragColor = vec4(a * 0.6 + b * 0.28 + c * 0.12, b * 0.65 + c * 0.35, perlin(p * 4.0, 4, 8) * 0.7 + 0.5, 1.0);
#else
  float pf = 0.0, am = 0.62;
  int per = 4;
  for (int o = 0; o < 4; o++) {
    pf += am * perlin(p * float(per), per, o);
    am *= 0.52;
    per *= 2;
  }
  pf = clamp(pf * 0.95 + 0.5, 0.0, 1.0);
  float w1 = worley(p * 4.0, 4, 11), w2 = worley(p * 8.0, 8, 12), w3 = worley(p * 16.0, 16, 13);
  float wf = clamp(w1 * 0.60 + w2 * 0.27 + w3 * 0.13, 0.0, 1.0);
  gl_FragColor = vec4(clamp((pf - (wf - 1.0)) / (2.0 - wf), 0.0, 1.0), w2 * 0.7 + w3 * 0.3, w3, pf);
#endif
}`;
// tWhite holds independent white noise in every mip level, so level l read at p is value noise on a (256 >> l) grid that tiles over 0..1.
const VALUE = /* glsl */ `
uniform sampler2D tWhite;
varying vec2 vUv;
vec4 vn(vec2 p, int l) {
  float n = float(256 >> l);
  vec2 x = p * n - 0.5, i = floor(x), f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(tWhite, (i + f + 0.5) / n, float(l));
}
vec4 fbm(vec2 p, int l, int oct) {
  vec4 s = vec4(0.0);
  float a = 0.5, n = 0.0;
  for (int i = 0; i < oct; i++) {
    s += a * vn(p + float(i) * 0.137, l - i);
    n += a;
    a *= 0.55;
  }
  return s / n - 0.5;
}
`;
// Ice fibres: noise smeared along a gently curling flow.
const FIBRES =
  VALUE +
  /* glsl */ `
void main() {
  vec2 s = vUv;
  float c = 0.0, w = 0.0;
  for (int i = 0; i < 24; i++) {
    vec4 v = vn(s, 6) - 0.5;
    s += normalize(vec2(1.0, 0.0) + v.xy * 2.1 + v.wz * 0.5) * 0.0062;
    float a = 1.0 - float(i) / 24.0;
    c += a * ((vn(s * vec2(1.0, 2.0), 3).x - 0.5) * 0.55 + (vn(s * vec2(1.0, 3.0), 2).y - 0.5) * 0.6);
    w += a;
  }
  gl_FragColor = vec4(clamp(c / w * 2.6 + 0.5, 0.0, 1.0));
}`;
// R mackerel cloudlets, G cirrus, B soft fbm, A broad veil. Continuous fields; the sky shader decides where to cut them.
const SHEETS =
  VALUE +
  /* glsl */ `
uniform sampler2D tFibres;
/** Puffs of very different size that melt into their neighbours along the row. N: how many fit in the tile. */
float puffs(vec2 p, vec2 N, vec2 shift) {
  vec2 q = p * N, c = floor(q), f = q - c;
  float sum = 0.0;
  for (int a = -1; a < 2; a++)
    for (int b = -1; b < 2; b++) {
      vec2 o = vec2(a, b);
      vec4 h = texelFetch(tWhite, ivec2(mod(c + o, N) + shift), 0);
      vec2 d = (o + 0.5 + (h.xy - 0.5) * vec2(1.0, 0.8) - f) * vec2(0.62, 1.12);
      sum += h.w * h.w * 1.3 * exp(-(3.6 + 4.5 * h.z) * dot(d, d));
    }
  return 1.0 - exp(-sum * 1.25);
}
void main() {
  vec2 p = vUv;
  vec4 w = fbm(p, 6, 4);
  // cloudlets in wandering rows, two sizes. The value falls from the middle of each one to the gap between them, so a cut-off shrinks them evenly.
  vec2 e = p + w.xy * 0.085 + fbm(p, 4, 2).xy * 0.022 + fbm(p + 0.2, 2, 2).xy * 0.012, r = fbm(p + 0.6, 2, 3).xy * 0.010;
  float ac = puffs(e + r, vec2(70.0, 58.0), vec2(0.0)) * 0.56 + puffs(e + r * 1.6, vec2(168.0, 140.0), vec2(80.0, 31.0)) * 0.30 +
    fbm(p, 3, 5).x * 0.50 + fbm(p + 0.4, 1, 2).x * 0.18;
  float br = fbm(p + 0.3, 6, 5).y + 0.5;
  gl_FragColor = vec4(clamp(ac, 0.0, 1.0), clamp((texture2D(tFibres, p).r + fbm(p, 3, 3).w * 0.35) * smoothstep(0.2, 0.75, br), 0.0, 1.0),
    clamp(fbm(p + 0.7, 5, 5).z * 1.25 + 0.5, 0.0, 1.0), clamp(fbm(p + 0.5, 6, 5).w * 1.25 + 0.5, 0.0, 1.0));
}`;

/** {shape, detail: 3D textures, sheets: tiling 2D cloud patterns} */
export function createNoise(G) {
  const r = G.renderer,
    low = G.quality.tier === 'low',
    pass = new FullPass(r);
  // random texels with an independent level per mip
  const levels = [],
    rng = new RNG(4711);
  for (let n = 256; n >= 1; n >>= 1) {
    const d = new Uint8Array(n * n * 4);
    for (let i = 0; i < d.length; i++) d[i] = rng.next() * 256;
    levels.push({ data: d, width: n, height: n });
  }
  const white = new THREE.DataTexture(levels[0].data, 256, 256);
  white.mipmaps = levels;
  white.wrapS = white.wrapT = THREE.RepeatWrapping;
  white.magFilter = THREE.LinearFilter;
  white.minFilter = THREE.LinearMipmapNearestFilter;
  white.needsUpdate = true;

  const volume = (n) => {
    const rt = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false }),
      t = rt.texture;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    return rt;
  };
  const shape = volume(low ? 48 : 64),
    detail = volume(32),
    size = low ? 512 : 1024,
    wrap = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
  const sheets = new THREE.WebGLRenderTarget(size, size, {
    ...wrap,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: Math.min(low ? 2 : 8, r.capabilities.getMaxAnisotropy())
  });

  function paintVolume(rt, defines) {
    const m = pass.material(VOLUME, { uZ: { value: 0 } }, defines);
    for (let i = 0; i < rt.depth; i++) {
      m.uniforms.uZ.value = (i + 0.5) / rt.depth;
      pass.draw(m, rt, i);
    }
    m.dispose();
  }
  function paint() {
    const back = r.getRenderTarget(),
      fibres = new THREE.WebGLRenderTarget(size / 2, size / 2, wrap),
      a = pass.material(FIBRES, { tWhite: { value: white } }),
      b = pass.material(SHEETS, { tWhite: { value: white }, tFibres: { value: fibres.texture } });
    paintVolume(shape, {});
    paintVolume(detail, { DETAIL: 1 });
    pass.draw(a, fibres);
    pass.draw(b, sheets);
    for (const used of [a, b, fibres, white]) used.dispose();
    r.setRenderTarget(back);
  }
  paint();
  // when a phone takes the graphics memory away and gives it back, it comes back empty
  r.domElement.addEventListener('webglcontextrestored', paint);
  return { shape: shape.texture, detail: detail.texture, sheets: sheets.texture };
}
