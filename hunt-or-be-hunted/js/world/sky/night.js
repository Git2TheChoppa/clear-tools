// The night sky: real bright stars at their real places plus a faint random field, and the aurora, which is painted into a small map
// of the northern sky that the dome reads.
import * as THREE from 'three';
import { RNG, clamp } from '../../core/math.js';
import { FullPass } from '../../render/post/pass.js';
import { GLSL_SKYMAP } from './clouds.js';

const D = Math.PI / 180,
  LAT = 53 * D,
  SL = Math.sin(LAT),
  CL = Math.cos(LAT);
// right ascension (h), declination (deg), magnitude, colour index (0 blue .. 2 red)
const BRIGHT = [5.919, 7.4, 0.5, 2, 5.242, -8.2, 0.13, 0, 5.419, 6.35, 1.64, 0, 5.533, -0.3, 2.2, 0, 5.604, -1.2, 1.7, 0, 5.679, -1.94, 1.8, 0, 5.796, -9.67, 2.1, 0, 5.585, 9.93, 3.3, 0, 5.59, -5.91, 2.8, 0,
  11.062, 61.75, 1.8, 1.3, 11.031, 56.38, 2.35, 0.3, 11.897, 53.69, 2.4, 0.3, 12.257, 57.03, 3.2, 0.3, 12.9, 55.96, 1.75, 0.3, 13.399, 54.93, 2.2, 0.3, 13.792, 49.31, 1.85, 0, 2.53, 89.26, 1.95, 0.8, 14.845, 74.16, 2.05, 1.5, 15.345, 71.83, 3, 0.4, 17.537, 86.59, 4.2, 0.4, 16.766, 82.04, 4.2, 1, 15.734, 77.79, 4.3, 0.4, 16.292, 75.76, 4.8, 0.6,
  0.675, 56.54, 2.2, 1.3, 0.153, 59.15, 2.25, 0.6, 0.945, 60.72, 2.4, 0, 1.43, 60.24, 2.65, 0.4, 1.907, 63.67, 3.35, 0.1, 21.31, 62.59, 2.5, 0.5, 23.656, 77.63, 3.2, 1.2, 21.478, 70.56, 3.2, 0, 20.69, 45.28, 1.25, 0.3, 20.37, 40.26, 2.2, 0.8, 20.77, 33.97, 2.45, 1.2, 19.75, 45.13, 2.85, 0.1, 19.512, 27.96, 3.05, 1.3,
  18.616, 38.78, 0.03, 0.2, 18.835, 33.36, 3.4, 0.1, 18.982, 32.69, 3.2, 0.1, 19.846, 8.87, 0.77, 0.4, 19.771, 10.61, 2.7, 1.5, 19.922, 6.41, 3.7, 1, 14.261, 19.18, -0.05, 1.4, 14.75, 27.07, 2.35, 1.1, 13.911, 18.4, 2.7, 0.8, 15.032, 40.39, 3.5, 1, 14.535, 38.31, 3, 0.4, 15.578, 26.71, 2.2, 0.2,
  16.504, 21.49, 2.75, 1, 16.688, 31.6, 2.8, 0.9, 17.251, 36.81, 3.15, 1.4, 16.715, 38.92, 3.5, 1, 17.005, 30.93, 3.9, 0.2, 10.14, 11.97, 1.35, 0.1, 11.818, 14.57, 2.15, 0.3, 10.333, 19.84, 2.25, 1.2, 11.235, 20.52, 2.55, 0.4, 9.764, 23.77, 3, 0.9, 10.278, 23.42, 3.4, 0.6, 11.237, 15.43, 3.3, 0.2,
  7.755, 28.03, 1.15, 1.2, 7.577, 31.89, 1.6, 0.2, 6.629, 16.4, 1.9, 0.2, 6.732, 25.13, 3, 1.4, 6.383, 22.51, 2.85, 1.8, 4.599, 16.51, 0.85, 1.7, 5.438, 28.61, 1.65, 0, 5.627, 21.14, 3, 0, 3.791, 24.11, 2.85, 0, 3.819, 24.05, 3.6, 0, 3.748, 24.11, 3.7, 0, 3.763, 24.37, 3.85, 0, 3.772, 23.95, 4.1, 0, 3.753, 24.47, 4.3, 0,
  5.278, 46, 0.08, 0.9, 5.992, 44.95, 1.9, 0.3, 5.995, 37.21, 2.6, 0.1, 4.95, 33.17, 2.7, 1.5, 3.405, 49.86, 1.8, 0.7, 3.136, 40.96, 2.1, 0.1, 3.902, 31.88, 2.85, 0, 3.964, 40.01, 2.9, 0, 0.14, 29.09, 2.05, 0, 1.162, 35.62, 2.05, 1.8, 2.065, 42.33, 2.15, 1.4, 23.079, 15.21, 2.5, 0.1, 23.063, 28.08, 2.4, 1.8, 0.22, 15.18, 2.8, 0, 21.736, 9.88, 2.4, 1.5,
  2.12, 23.46, 2, 1.2, 1.911, 20.81, 2.6, 0.3, 6.752, -16.72, -1.46, 0.1, 6.977, -28.97, 1.5, 0, 7.14, -26.39, 1.85, 0.8, 6.378, -17.96, 2, 0, 7.655, 5.22, 0.34, 0.6, 7.453, 8.29, 2.9, 0.1, 13.42, -11.16, 0.97, 0, 13.036, 10.96, 2.8, 1, 12.694, -1.45, 2.7, 0.5, 16.49, -26.43, 0.96, 2, 16.005, -22.62, 2.3, 0, 16.091, -19.81, 2.6, 0,
  17.582, 12.56, 2.1, 0.4, 17.173, -15.72, 2.4, 0.2, 18.403, -34.38, 1.85, 0.1, 18.921, -26.3, 2.05, 0, 18.35, -29.83, 2.7, 1.3, 19.043, -29.88, 2.6, 0.2, 18.761, -26.99, 3.15, 0, 18.466, -25.42, 2.8, 1.1, 17.943, 51.49, 2.2, 1.6, 17.507, 52.3, 2.8, 0.9, 14.073, 64.38, 3.6, 0.1, 15.415, 58.97, 3.3, 1.2, 16.4, 61.51, 2.7, 0.9, 0.727, -17.99, 2, 1.1, 3.038, 4.09, 2.5, 1.8, 22.961, -29.62, 1.16, 0.2, 12.263, -17.54, 2.6, 0.1, 9.46, -8.66, 2, 1.5];
const TINT = [
    [0.72, 0.82, 1],
    [1, 0.93, 0.8],
    [1, 0.7, 0.46]
  ],
  RA_SUN = [12.7, 20.5, 1.9, 6.7];
const eq = (ra, dec) => {
  const a = ra * 15 * D,
    d = dec * D;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
};
const POLE = eq(12.857, 27.13),
  CORE = eq(17.761, -28.94);

const AURORA = /* glsl */ `
uniform sampler2D tSheet;
uniform vec4 uA; // time, activity, seed
varying vec2 vUv;
vec4 n(float x, float y) { return texture2D(tSheet, vec2(x, y)); }
float sq(float x) { return x * x; }
void main() {
  float az = (vUv.x - 0.5) * 3.7, el = vUv.y * 1.45, t = uA.x;
  vec3 c = vec3(0.0);
  float te = tan(min(el, 1.42));
  for (int i = 0; i < 4; i++) {
    float k = float(i), x = az * 0.19 + k * 0.31 + uA.z;
    float big = n(x * 0.8 + t * 0.0021, 0.17 + k * 0.23 + t * 0.0010).a - 0.5;
    vec2 u = vec2(x * 2.3 + big * 0.9 - t * 0.0046, 0.61 + k * 0.17 + t * 0.0031);
    float fold = n(u.x, u.y).b - 0.5, fold2 = n(u.x + 0.006, u.y).b - 0.5;
    float dist = (95.0 + 88.0 * k) * (1.0 + 1.15 * big + 0.42 * fold) / max(cos(az * 0.72), 0.3), hgt = te * dist,
          slope = abs(fold2 - fold) * 9.0;
    float ray = n(x * 9.0 + fold * 1.6 + t * 0.012, 0.3 + k * 0.37 + t * 0.006).b * 0.55 +
      n(x * 31.0 + fold * 5.0 - t * 0.02, 0.7 + k * 0.11).a * 0.45;
    ray = smoothstep(0.34, 0.74, ray);
    float patchy = smoothstep(0.46, 0.76,
      n(x * 0.55 - t * 0.0017, 0.45 + k * 0.29 + t * 0.0013).a * 0.8 + n(x * 1.3 + t * 0.003, 0.2 + k * 0.41).b * 0.24 + 0.06 * uA.y);
    float g = smoothstep(92.0, 105.0, hgt) * exp(-max(hgt - 105.0, 0.0) / (16.0 + 46.0 * ray)),
          v = smoothstep(112.0, 200.0, hgt) * exp(-max(hgt - 170.0, 0.0) / (50.0 + 80.0 * ray)), p = exp(-sq((hgt - 97.0) / 5.0));
    float b = patchy * (0.22 + 0.95 * ray) * (0.6 + slope) / (1.0 + 0.25 * k);
    c += b * (g * vec3(0.13, 1.0, 0.40) + v * 0.42 * vec3(0.52, 0.20, 1.0) + p * uA.y * 0.45 * vec3(1.0, 0.25, 0.62));
  }
  c += vec3(0.05, 0.30, 0.14) * 0.16 * exp(-sq((el - 0.24) / 0.26));
  gl_FragColor = vec4(sqrt(clamp(c * 0.5 * sq(smoothstep(0.0, 0.32, min(vUv.x, 1.0 - vUv.x))), 0.0, 1.0)), 1.0);
}`;

export function createNight(G, noise) {
  const pass = new FullPass(G.renderer),
    rt = new THREE.WebGLRenderTarget(G.quality.tier === 'low' ? 384 : 768, G.quality.tier === 'low' ? 96 : 192, { depthBuffer: false });
  const mat = pass.material(AURORA, { tSheet: { value: noise.sheets }, uA: { value: new THREE.Vector4() } });
  // stars
  const rng = new RNG(90210),
    pos = [],
    col = [],
    mag = [];
  const add = (p, m, k) => {
    pos.push(...p);
    const i = Math.min(1, k | 0),
      f = k - i,
      a = TINT[i],
      b = TINT[i + 1];
    col.push(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    mag.push(m);
  };
  for (let i = 0; i < BRIGHT.length; i += 4) add(eq(BRIGHT[i], BRIGHT[i + 1]), BRIGHT[i + 2], BRIGHT[i + 3]);
  while (mag.length < 3400) {
    const z = rng.range(-1, 1),
      a = rng.range(0, 6.2832),
      s = Math.sqrt(1 - z * z),
      p = [s * Math.cos(a), s * Math.sin(a), z],
      b = p[0] * POLE[0] + p[1] * POLE[1] + p[2] * POLE[2];
    if (rng.next() > 0.45 + 0.55 * Math.exp(-b * b * 14)) continue;
    add(p, 3.3 + 3.1 * Math.pow(rng.next(), 0.42), Math.pow(rng.next(), 1.6) * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aMag', new THREE.Float32BufferAttribute(mag, 1));
  const su = {
    uTurn: { value: new THREE.Matrix3() },
    uP: { value: new THREE.Vector4() },
    uSlide: { value: new THREE.Vector4() },
    tCloud: { value: null }
  };
  const stars = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: su,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      vertexShader:
        GLSL_SKYMAP +
        /* glsl */ `
uniform mat3 uTurn;
uniform vec4 uP; // time, brightness, pixels, mist
uniform vec4 uSlide; // cloud drift, pixels of the lake's mirror per pixel on screen, clouds there
uniform sampler2D tCloud;
attribute float aMag;
attribute vec3 color;
varying vec3 vC;
void main() {
  vec3 d = uTurn * position;
  float y = d.y;
  vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + d * 900.0, 1.0);
  gl_Position = y < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p.xy, p.w * 0.99999, p.w);
  float h = fract(sin(dot(position.xy, vec2(127.1, 311.7))) * 43758.5), air = exp(-0.13 / (y + 0.05)),
        tw = 1.0 + (0.45 - 0.35 * y) * sin(uP.x * (5.0 + 9.0 * h) + h * 40.0) * sin(uP.x * (3.1 + 5.0 * h));
  float f = pow(10.0, -0.4 * (aMag - 2.0));
  f = pow(f, 0.78) * air * tw * uP.y * exp(-uP.w / (y + 0.04));
  if (uSlide.w > 0.0) {
    float a = textureLod(tCloud, skyUV(normalize(vec3(d.x + uSlide.x * y, y, d.z + uSlide.y * y))), 0.0).a;
    f *= (1.0 - a) * (1.0 - a);
  }
  float s = uP.z * (1.7 + 1.5 * clamp((2.8 - aMag) * 0.4, 0.0, 1.9)) * (cameraPosition.y < 0.0 ? uSlide.z : 1.0), share = min(s, 1.0);
  gl_PointSize = max(s, 1.0);
  vC = color * f * share * share;
}`,
      fragmentShader: /* glsl */ `
varying vec3 vC;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  gl_FragColor = vec4(vC * exp(-r * 2.6) * smoothstep(1.0, 0.6, r) * 3.4, 0.0);
}`
    })
  );
  stars.frustumCulled = false;
  stars.renderOrder = 901;
  stars.layers.enable(1);
  stars.visible = false;
  G.scene.add(stars);

  const m = su.uTurn.value,
    N = { aurora: rt.texture, stars, su, pole: new THREE.Vector3(), core: new THREE.Vector3() };
  /** Turn the heavens for a season and hour. */
  N.turn = (season, tod, noon) => {
    const a = (RA_SUN[season] + tod - noon) * 15 * D,
      c = Math.cos(a),
      s = Math.sin(a);
    m.set(-s, c, 0, CL * c, CL * s, SL, SL * c, SL * s, -CL);
    N.pole.fromArray(POLE).applyMatrix3(m);
    N.core.fromArray(CORE).applyMatrix3(m);
  };
  N.paint = (t, activity, seed) => {
    mat.uniforms.uA.value.set(t, clamp(activity), seed, 0);
    pass.draw(mat, rt);
  };
  return N;
}
