// Bark, wood and granite, painted by a shader into the layers of one tiling array texture. RGB = square root of albedo, A = height.
import * as THREE from 'three';
import { aside } from './paint.js';

export const BARK = { spruce: 0, pine: 1, birch: 2, aspen: 3, dead: 4, char: 5, grey: 6, wood: 7, granite: 8 };
/** Width in metres of one tile round the trunk; it is twice as tall. */
export const BARK_TILE = [0.34, 0.46, 0.46, 0.5, 0.42, 0.42, 0.34, 0.4];
/** Average colour of each layer, for trees too far away to texture. */
export const BARK_MEAN = [
  [0.133, 0.112, 0.093],
  [0.2, 0.135, 0.1],
  [0.52, 0.48, 0.42],
  [0.31, 0.3, 0.24],
  [0.27, 0.25, 0.23],
  [0.022, 0.02, 0.019],
  [0.13, 0.11, 0.09],
  [0.46, 0.31, 0.17],
];
/** Plates per tile (round, up), how irregular they are, how much they wander. */
const CELLS = [
  [13, 17, 1, 1.1],
  [5, 4, 0.9, 0.7],
  [3, 4, 1, 0.5],
  [3, 4, 1, 0.5],
  [7, 2, 1, 0.9],
  [8, 11, 0.5, 0.9],
  [8, 4, 0.95, 1.6],
  [5, 1, 1, 0.8],
  [2, 3, 1, 1.2],
];

const FRAG = /* glsl */ `
uniform float uLayer; uniform vec4 uCell; varying vec2 vUv;
float h1(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
vec2 h2(vec2 p){ return vec2(h1(p + 3.1), h1(p + 71.7)); }
float pn(vec2 p, vec2 per) {
  vec2 i = floor(p), f = p - i; f = f*f*(3.0-2.0*f); vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y);
}
float fb(vec2 uv, vec2 per) {
  float s = 0.0, a = 0.533;
  for (int i = 0; i < 4; i++) { s += a * pn(uv * per, per); per *= 2.0; a *= 0.5; }
  return s;
}
// x distance to the nearest border, y random per plate, zw offset from its centre
vec4 cells(vec2 p, vec2 per, float jit) {
  vec2 i = floor(p), f = p - i; float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0), off = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), q = f - g - 0.5 - (h2(c) - 0.5) * jit; float d = dot(q, q);
    if (d < d1) { d2 = d1; d1 = d; id = c; off = q; }
    else d2 = min(d2, d);
  }
  return vec4(sqrt(d2) - sqrt(d1), h1(id + 9.0), off);
}
// The same with joints of even width in metres, whichever way they run; those across the trunk are thinner. size = metres per plate, x in metres.
// lap: plates like shingles, with a joint only where the one above hangs over.
vec4 plates(vec2 p, vec2 per, float jit, vec2 size, bool lap) {
  vec2 i = floor(p), f = p - i, id = vec2(0.0), at = vec2(0.0); float d1 = 9.0, e = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), q = (g + 0.5 + (h2(c) - 0.5) * jit - f) * size; float d = dot(q, q);
    if (d < d1) { d1 = d; id = c; at = q; }
  }
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = vec2(float(x), float(y)), q = (g + 0.5 + (h2(mod(i + g, per)) - 0.5) * jit - f) * size, n = q - at; float l = length(n);
    if (l > 1e-4) e = min(e, dot(0.5 * (q + at), n / l) * (lap ? mix(9.0, 1.0, smoothstep(-0.25, 0.7, n.y / l)) : mix(1.0, 2.6, abs(n.y) / l)));
  }
  return vec4(e, h1(id + 9.0), -at);
}
// thin horizontal lens marks
float dash(vec2 uv, vec2 per, float len, float thick, float keep) {
  vec2 p = uv * per, i = floor(p); float m = 0.0;
  for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(float(x), 0.0), k = mod(c, per), r = h2(k);
    vec2 q = p - c - vec2(0.5 + (r.x - 0.5) * 0.6, 0.25 + r.y * 0.5);
    float L = len * (0.25 + h1(k + 5.0)), e = 1.0 - min(1.0, abs(q.x) / L);
    m = max(m, step(h1(k + 17.0), keep) * smoothstep(1.0, 0.4, abs(q.y) / (thick * sqrt(e) + 1e-3)) * (0.45 + 0.55 * r.x));
  }
  return m;
}
void main(){
  vec2 uv = vUv, per = uCell.xy;
  float n = fb(uv, vec2(4.0, 6.0)), fine = fb(uv + 0.37, vec2(28.0, 44.0)), warp = fb(uv + 0.71, vec2(3.0, 4.0)) - 0.5,
    blot = fb(uv + 0.13, vec2(5.0, 9.0));
  vec2 w = vec2(warp, n - 0.5) * uCell.w;
  vec4 k = cells(uv * per + w, per, uCell.z), k2 = cells(uv * per * 2.0 + w * 2.0 + 0.5, per * 2.0, 0.95);
  float g = pn(vec2(uv.x * 40.0 + warp * 6.0, uv.y * 5.0), vec2(40.0, 5.0)),
    g2 = pn(vec2(uv.x * 90.0 + warp * 14.0, uv.y * 7.0), vec2(90.0, 7.0));
  vec3 c; float h, crack = smoothstep(0.0, 0.16, k.x + (fine - 0.5) * 0.12);
  if (uLayer < 0.5) { // spruce: small thin scales, ragged, one over the other, each in the shade of the one above
    vec2 rag = w * 1.6 + vec2((fine - 0.5) * 0.9 + (g2 - 0.5) * 0.35, (fine - 0.5) * 0.9 + (g - 0.5) * 0.5), per2 = vec2(23.0, 37.0);
    vec4 a = plates(uv * per + rag, per, uCell.z, vec2(0.0262, 0.04), true), b = plates(uv * per2 + rag * 1.7, per2, 1.0, vec2(0.0148, 0.0184), true);
    float lip = smoothstep(-0.001, 0.0065, a.x), flake = smoothstep(-0.0005, 0.0035, b.x);
    h = 0.3 + 0.26 * lip + 0.12 * flake + 0.1 * a.y - a.w * 4.5 + 0.2 * fine;
    c = mix(vec3(0.118, 0.092, 0.075), vec3(0.182, 0.156, 0.134), a.y * 0.4 + b.y * 0.35 + n * 0.3) * mix(0.6, 1.0, lip) * mix(0.8, 1.0, flake) * (0.56 + 0.92 * fine);
    c = mix(c, vec3(0.165, 0.095, 0.064) * (0.6 + 0.8 * fine), step(0.86, a.y) * 0.6);
    c = mix(c, vec3(0.2, 0.215, 0.17) * (0.55 + 0.9 * fine), smoothstep(0.55, 0.75, blot + (fine - 0.5) * 0.4) * 0.45);
  } else if (uLayer < 1.5) { // pine: long upright plates that flake off in thin shelves, with soft red-brown furrows between them
    vec2 q = uv * per + w + vec2((fine - 0.5) * 0.24 + (g - 0.5) * 0.14, (g - 0.5) * 0.3), per2 = vec2(9.0, 13.0);
    vec4 a = plates(q, per, uCell.z, vec2(0.092, 0.23), false), b = plates(uv * per2 + w * 1.9 + (fine - 0.5) * 0.5, per2, 1.0, vec2(0.051, 0.071), false);
    float up = smoothstep(-0.001, 0.011, a.x), flake = smoothstep(0.0, 0.005, b.x) * (0.45 + 0.55 * b.y), edge = smoothstep(0.022, 0.008, a.x);
    h = up * (0.42 + 0.2 * a.y + 0.2 * flake) + 0.1 * fine + 0.08 * g2;
    c = mix(vec3(0.29, 0.168, 0.112), vec3(0.235, 0.195, 0.168), smoothstep(0.32, 0.68, n * 0.55 + a.y * 0.45));
    c *= (0.76 + 0.34 * flake) * (0.62 + 0.62 * fine) * (0.86 + 0.28 * g2); c = mix(c, vec3(0.34, 0.185, 0.11), (0.55 * edge + 0.3 * step(0.72, b.y)) * (0.5 + 0.5 * fine));
    c = mix(vec3(0.105, 0.062, 0.043) * (0.6 + 0.7 * fine), c, up);
  } else if (uLayer < 2.5) { // paper birch: white, lens marks, curls showing tan, black scars
    float band = pn(vec2(uv.x * 2.0, uv.y * 26.0), vec2(2.0, 26.0)) * 0.6
      + pn(vec2(uv.x * 4.0, uv.y * 60.0), vec2(4.0, 60.0)) * 0.4;
    c = mix(vec3(0.6, 0.545, 0.47), vec3(0.8, 0.765, 0.7), smoothstep(0.25, 0.7, band)) * (0.84 + 0.28 * fine);
    h = 0.6 + 0.08 * band;
    float y = uv.y * 5.0 + warp * 0.9, edge = fract(y), id = mod(floor(y), 5.0),
      open = smoothstep(0.5, 0.64, pn(vec2(uv.x * 4.0 + id * 1.7, id + 0.5), vec2(4.0, 5.0))),
      peel = open * smoothstep(0.0, 0.02, edge) * smoothstep(0.2 + 0.14 * fine, 0.1, edge),
      lip = open * smoothstep(0.03, 0.0, abs(edge - 0.985) - 0.005);
    c = mix(c, mix(vec3(0.46, 0.28, 0.16), vec3(0.62, 0.44, 0.3), band), peel * 0.85);
    c = mix(c, vec3(0.13, 0.085, 0.06), lip * 0.6); h += lip * 0.35 - peel * 0.2;
    float ln = max(dash(uv, vec2(5.0, 34.0), 0.42, 0.17, 0.42), dash(uv + vec2(0.13, 0.017), vec2(3.0, 21.0), 0.45, 0.13, 0.35));
    c = mix(c, vec3(0.05, 0.038, 0.032), ln * 0.92); h -= ln * 0.18; vec2 q = k.zw * vec2(1.0, 1.7);
    q.y += abs(q.x) * (0.4 + k.y * 0.6);
    float big = 0.75 + fract(k.y * 37.0) * 0.9,
      scar = smoothstep(0.24, 0.12, length(q * vec2(0.62, 1.7)) * big + (fine - 0.5) * 0.3) * step(0.76, k.y);
    c = mix(c, vec3(0.022, 0.018, 0.016), scar * 0.95); h -= scar * 0.16;
  } else if (uLayer < 3.5) { // aspen: smooth, pale olive grey, eyes
    c = mix(vec3(0.27, 0.27, 0.2), vec3(0.45, 0.44, 0.36),
      smoothstep(0.2, 0.8, n * 0.7 + pn(vec2(uv.x * 4.0, uv.y * 40.0), vec2(4.0, 40.0)) * 0.4)) * (0.8 + 0.36 * fine);
    h = 0.6 + fine * 0.06; vec2 q = k.zw * vec2(1.0, 1.5); q.y += abs(q.x) * (k.y - 0.4) * 1.2;
    float r = length(q * vec2(0.8, 1.9)) + (fine - 0.5) * 0.14, eye = smoothstep(0.2, 0.1, r) * step(0.55, k.y);
    c = mix(c, vec3(0.03, 0.028, 0.024), eye); c *= 1.0 - 0.3 * smoothstep(0.34, 0.2, r) * step(0.55, k.y); h -= eye * 0.25;
    c = mix(c, vec3(0.09, 0.085, 0.066), dash(uv, vec2(6.0, 30.0), 0.3, 0.14, 0.2) * 0.7);
  } else if (uLayer < 4.5) { // weathered dead wood: silver, checked along the grain
    float s = mix(1.0, smoothstep(0.0, 0.05 + 0.08 * n, k.x + (fine - 0.5) * 0.05), smoothstep(0.12, 0.32, abs(k.z))),
      s2 = mix(1.0, smoothstep(0.0, 0.05, k2.x + step(0.55, k2.y)), smoothstep(0.12, 0.32, abs(k2.z)));
    h = 0.3 + 0.25 * g + 0.15 * g2; h *= s * mix(0.7, 1.0, s2);
    c = mix(vec3(0.19, 0.165, 0.14), vec3(0.4, 0.385, 0.365), g * 0.6 + g2 * 0.4);
    c = mix(c, vec3(0.26, 0.18, 0.12), smoothstep(0.55, 0.8, blot) * 0.45); c *= mix(0.36, 1.0, s) * mix(0.66, 1.0, s2);
  } else if (uLayer < 5.5) { // charred: shiny black blocks, pale ash in the cracks
    h = crack * (0.55 + 0.35 * k.y) + fine * 0.2;
    c = mix(vec3(0.05, 0.045, 0.042), mix(vec3(0.01, 0.0085, 0.008), vec3(0.03, 0.028, 0.027), k.y * fine * 2.0), crack);
    c = mix(c, vec3(0.12, 0.11, 0.1), smoothstep(0.55, 0.8, n) * (0.35 + 0.4 * g));
    c = mix(c, vec3(0.14, 0.075, 0.042), smoothstep(0.7, 0.82, blot) * 0.8);
  } else if (uLayer < 6.5) { // willow, apple: grey-brown interlaced ridges
    float r = smoothstep(-0.06, 0.3, k.x + (fine - 0.5) * 0.34) * mix(0.72, 1.0, smoothstep(0.0, 0.16, k2.x));
    h = r * 0.55 + fine * 0.3 + 0.12 * k2.y;
    c = mix(vec3(0.07, 0.055, 0.045), mix(vec3(0.14, 0.12, 0.1), vec3(0.22, 0.195, 0.17), k2.y), r) * (0.6 + 0.8 * fine);
    c = mix(c, vec3(0.2, 0.225, 0.15), smoothstep(0.58, 0.72, blot) * 0.45 * r);
  } else if (uLayer > 7.5) { // granite: pale feldspar, grey quartz, black mica, a few hairline cracks
    vec4 a = cells(uv * vec2(46.0, 92.0) + w * 3.0, vec2(46.0, 92.0), 1.0),
      b = cells(uv * vec2(78.0, 156.0), vec2(78.0, 156.0), 1.0);
    float pit = smoothstep(0.62, 0.8, fb(uv + 0.5, vec2(14.0, 28.0))),
      crk = smoothstep(0.0, 0.035, k.x + (fine - 0.5) * 0.05 + step(0.45, k.y));
    c = a.y < 0.34 ? vec3(0.33, 0.315, 0.29) : a.y < 0.6 ? vec3(0.27, 0.225, 0.2) : a.y < 0.86 ? vec3(0.185, 0.185, 0.185)
      : vec3(0.4, 0.39, 0.37);
    c = mix(c, vec3(0.045, 0.043, 0.04), smoothstep(0.76, 0.8, b.y) * 0.85);
    c *= (0.72 + 0.5 * n) * (0.75 + 0.45 * fine) * mix(0.5, 1.0, crk) * (1.0 - 0.35 * pit);
    h = 0.35 + 0.35 * n + 0.2 * fine + 0.06 * a.y - 0.25 * pit - 0.35 * (1.0 - crk);
  } else { // fresh split wood
    h = 0.35 + 0.35 * g + 0.25 * g2 - 0.2 * (1.0 - smoothstep(0.0, 0.05, k.x));
    c = mix(vec3(0.33, 0.19, 0.09), vec3(0.62, 0.45, 0.27), g * 0.55 + g2 * 0.45) * (0.8 + 0.35 * fine);
  }
  gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(h, 0.0, 1.0));
}`;

export function buildBark(G, scale = 1) {
  const r = G.renderer, N = CELLS.length, rt = new THREE.WebGLArrayRenderTarget(Math.round(256 * scale), Math.round(512 * scale), N, { depthBuffer: false }),
    t = rt.texture;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = Math.min(8, G.quality.aniso);
  t.generateMipmaps = false;
  const mat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAG,
      uniforms: { uLayer: { value: 0 }, uCell: { value: new THREE.Vector4() } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    }),
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  aside(r, (eye) => {
    for (let i = 0; i < N; i++) {
      mat.uniforms.uLayer.value = i;
      mat.uniforms.uCell.value.set(...CELLS[i]);
      t.generateMipmaps = i === N - 1;
      r.setRenderTarget(rt, i);
      r.render(mesh, eye);
    }
  });
  mesh.geometry.dispose();
  mat.dispose();
  return {
    tex: t,
    dispose() {
      rt.dispose();
    },
  };
}
