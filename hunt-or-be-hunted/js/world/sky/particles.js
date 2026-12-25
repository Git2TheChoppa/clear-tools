// Everything that falls, floats or glows in the air. Each kind lives in a box that travels with the camera and wraps around it; the
// vertex shaders do all the moving, so the CPU only sets a few uniforms. One draw call per kind, and none for kinds that are not out.
import * as THREE from 'three';
import { RNG, clamp, lerp, smooth } from '../../core/math.js';
import { WORLD } from '../layout.js';
import { globalUniforms, GLSL_GLOBALS, GLSL_FOG } from '../../render/globals.js';

const AIR =
  GLSL_GLOBALS +
  GLSL_FOG +
  /* glsl */ `
uniform sampler2D tLand; // ground height, birch wood, water depth, damp meadow
uniform vec4 uAt; // middle of the box, how much of it to fill 0..1
uniform vec4 uMove; // camera velocity, pixels per radian
uniform float uLit; // does the sun reach the place where the camera stands
attribute vec4 aSeed;
vec4 land(vec2 p) { return textureLod(tLand, (p + ${(WORLD.half + WORLD.cell / 2).toFixed(1)}) / ${(WORLD.res * WORLD.cell).toFixed(1)}, 0.0); }
vec3 wrap(vec3 p, vec3 b) { return mod(p - uAt.xyz + b * 0.5, b) - b * 0.5 + uAt.xyz; }
float rim(vec3 p, vec3 b) {
  vec2 e = abs(p.xz - uAt.xz) / b.xz;
  return smoothstep(0.5, 0.36, max(e.x, e.y));
}
vec3 lit(vec3 rd, float forward) {
  return (uSkyAmb.rgb * uSkyAmb.w * 0.6 + uGndAmb.rgb * uGndAmb.w * 0.4) * 0.318 +
    uSunCol.rgb * uSunCol.w * mix(0.3, 1.0, uLit) * (0.10 + forward * pow(max(dot(rd, uSunDir.xyz), 0.0), 8.0));
}
`;
const FALL_V =
  AIR +
  /* glsl */ `
uniform vec4 uBox; // size, seconds of motion blur
uniform vec4 uVel; // mean velocity, swirl
uniform vec4 uGrain; // radius (m), opacity, 0 rain .. 1 snow, smallest radius in pixels
varying vec4 vC;
varying vec3 vP;
void main() {
  float r1 = fract(aSeed.w * 17.31), r2 = fract(aSeed.w * 71.7), t = uClock.x;
  vec3 vel = uVel.xyz * vec3(1.0, 0.8 + 0.4 * r1, 1.0), p = aSeed.xyz * uBox.xyz + vel * t;
  p.xz += uVel.w * vec2(sin(t * (0.9 + r1) + r2 * 40.0), cos(t * (0.7 + r2) + r1 * 40.0));
  p = wrap(p, uBox.xyz);
  vec4 l = land(p.xz);
  vec3 rel = (vel - uMove.xyz) * uBox.w;
  vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(p - rel, 1.0);
  float z = max(-a.z, 0.05), rad = uGrain.x * (0.55 + 0.9 * r2 + uGrain.z * 1.6 * pow(r2, 9.0)), w = max(rad, uGrain.w * z / uMove.w),
        hl = 0.5 * length(b.xy - a.xy);
  vec2 dir = hl > 1e-5 ? (b.xy - a.xy) / (2.0 * hl) : vec2(0.0, 1.0);
  vec3 q = mix(a.xyz, b.xyz, position.y * 0.5 + 0.5);
  q.xy += dir * w * position.y + vec2(-dir.y, dir.x) * w * position.x;
  vP = vec3(position.x, position.y * (hl / w + 1.0), hl / w);
  vec3 rd = normalize(p - cameraPosition), c = mix(uFogCol.rgb * 1.1 + lit(rd, 0.5) * 0.45, lit(rd, 0.25) * 1.55, uGrain.z);
  float alpha =
    uGrain.y * mix(rad / w, min(1.0, 1.35 * rad / w), uGrain.z) * rim(p, uBox.xyz) * smoothstep(0.25, mix(3.0, 1.2, uGrain.z), z);
  alpha *= step(aSeed.w, uAt.w) * step(l.x + max(l.z, 0.0), p.y);
  vC = vec4(applyFog(c, p), alpha);
  gl_Position = alpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(q, 1.0);
}`;
const FALL_F = /* glsl */ `
varying vec4 vC;
varying vec3 vP;
void main() {
  float d = length(vec2(vP.x, max(abs(vP.y) - vP.z, 0.0)));
  float a = vC.a * smoothstep(1.0, 0.25, d);
  gl_FragColor = vec4(vC.rgb * a, a);
}`;
// a drop hitting the ground: a few frames of a tiny crown, somewhere new every time
const SPLASH_V =
  AIR +
  /* glsl */ `
varying vec4 vC;
varying vec3 vP;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float t = uClock.x / 0.26 + aSeed.w, n = mod(floor(t), 997.0), f = fract(t), r = 13.0 * sqrt(h1(aSeed.xy + n)),
        a = 6.2832 * h1(aSeed.yz + n * 1.7);
  vec3 p = uAt.xyz + vec3(cos(a) * r, 0.0, sin(a) * r);
  vec4 l = land(p.xz);
  p.y = l.x + max(l.z, 0.0) + 0.012;
  float s = (0.030 + 0.035 * aSeed.x) * (0.45 + 0.75 * f), wide = l.z > 0.02 ? 2.2 : 1.35;
  vec4 v = viewMatrix * vec4(p, 1.0);
  v.xy += vec2(position.x * wide, position.y + 0.8) * s;
  vP = vec3(position.xy, f);
  vec3 rd = normalize(p - cameraPosition);
  vC = vec4(applyFog(uFogCol.rgb * 0.9 + lit(rd, 0.6) * 0.7, p), step(aSeed.y, uAt.w) * 0.75 * (1.0 - f) * smoothstep(13.0, 8.0, r));
  gl_Position = vC.a < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
}`;
const SPLASH_F = /* glsl */ `
varying vec4 vC;
varying vec3 vP;
void main() {
  float t = vP.z, y = vP.y * 0.5 + 0.5, a = 0.0;
  vec2 p = vec2(vP.x, y);
  for (int i = 0; i < 4; i++) {
    float k = float(i), s = k * 0.5 - 0.75 + 0.2 * sin(k * 7.0 + vC.a * 90.0), h = 0.55 + 0.35 * sin(k * 4.1 + 1.0);
    vec2 q = vec2(s * (0.35 + 0.65 * t), h * 4.0 * t * (1.0 - t) * 0.8 + 0.06);
    a += smoothstep(0.09, 0.02, length((p - q) * vec2(1.0, 0.8)));
  }
  float ring = abs(length(vec2(p.x, (y - 0.06) * 3.4)) - 0.25 - 0.6 * t);
  a = a * 0.8 + smoothstep(0.10, 0.0, ring) * 0.55;
  a *= vC.a;
  gl_FragColor = vec4(vC.rgb * a, a);
}`;
const LEAF_V =
  AIR +
  /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
void main() {
  float r1 = fract(aSeed.w * 17.31), r2 = fract(aSeed.w * 71.7), r3 = fract(aSeed.w * 311.7), t = uClock.x, H = 13.0,
        fall = fract(aSeed.y + t * (0.050 + 0.035 * r1)), loose = smoothstep(0.0, 0.04, 1.0 - fall);
  vec3 p = vec3(aSeed.x * 36.0, 0.0, aSeed.z * 36.0);
  p.xz += uWind.xy * uWind.z * t * (0.9 + 0.8 * r2);
  p = wrap(p, vec3(36.0, 1e4, 36.0));
  p.xz += loose * vec2(sin(t * (1.1 + r1) + r2 * 30.0), cos(t * (0.8 + r3) + r1 * 30.0)) * (0.5 + 0.7 * r3) +
    uWind.xy * uWind.w * 1.5 * sin(t * 0.7 + r2 * 9.0);
  vec4 l = land(p.xz);
  float keep = step(aSeed.w, uAt.w * smoothstep(0.10, 0.45, l.y));
  p.y = l.x + max(l.z, 0.0) + 0.015 + (1.0 - fall) * H * (0.55 + 0.45 * r3);
  float a = t * (1.6 + 3.0 * r2) * loose + r1 * 40.0, b = sin(t * (2.0 + 2.0 * r1) + r3 * 20.0) * 1.1 * loose;
  vec3 ax = normalize(vec3(r1 - 0.5, 0.6, r2 - 0.5)), X = normalize(cross(ax, vec3(0.3, 0.1, 1.0))), Y = cross(ax, X);
  vec3 u = X * cos(a) + Y * sin(a), v = normalize(cross(u, ax) + u * 0.2 * b + ax * b), n = normalize(cross(u, v));
  float s = 0.021 + 0.013 * r3;
  vec3 w = p + (u * position.x + v * position.y * 1.35) * s;
  vec3 rd = normalize(w - cameraPosition);
  if (dot(n, rd) > 0.0) n = -n;
  float d = dot(n, uSunDir.xyz);
  vec3 alb = mix(vec3(0.42, 0.23, 0.025), vec3(0.36, 0.11, 0.015), r3 * r3),
       light = mix(uGndAmb.rgb * uGndAmb.w, uSkyAmb.rgb * uSkyAmb.w, n.y * 0.5 + 0.5) +
    uSunCol.rgb * uSunCol.w * mix(0.08, 1.0, uLit) * (max(d, 0.0) + 0.75 * max(-d, 0.0));
  vC = applyFog(alb * light * 0.318, w);
  vQ = position.xy;
  gl_Position = keep < 0.5 || distance(w, cameraPosition) < 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const LEAF_F = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
void main() {
  float y = vQ.y * 0.5 + 0.5, w = 0.95 * sqrt(max(y * (1.0 - y), 0.0)) * (1.55 - 0.9 * y);
  if (abs(vQ.x) > w * 1.25) discard;
  gl_FragColor = vec4(vC * (0.82 + 0.25 * smoothstep(0.0, 0.12, abs(vQ.x))), 1.0);
}`;
// kinds: 0 pollen and dust, 1 midges, 2 silt under water, 3 fireflies
const MOTE_V =
  AIR +
  /* glsl */ `
uniform vec4 uBox;
uniform vec4 uGrain; // radius (m), brightness, kind, smallest size in pixels
varying vec4 vC;
void main() {
  float r1 = fract(aSeed.w * 17.31), r2 = fract(aSeed.w * 71.7), t = uClock.x, k = uGrain.z;
  vec3 p = aSeed.xyz * uBox.xyz, rd;
  vec3 c;
  float a = 1.0;
  if (k < 0.5) {
    p += vec3(uWind.x, 0.0, uWind.y) * (0.12 + uWind.z * 0.6) * t +
      vec3(sin(t * 0.31 + r1 * 40.0), sin(t * 0.23 + r2 * 40.0) - t * 0.02, cos(t * 0.27 + r2 * 20.0)) * 0.5;
    p = wrap(p, uBox.xyz);
  } else if (k < 1.5) {
    vec3 home = floor(p / 4.0) * 4.0 + 2.0;
    p = home + (p - home) * 0.55 +
      vec3(sin(t * 3.1 + r1 * 40.0) + sin(t * 7.3 + r2 * 30.0) * 0.5, 0.6 * sin(t * 4.3 + r2 * 50.0),
        cos(t * 2.7 + r1 * 60.0) + cos(t * 6.1 + r2 * 10.0) * 0.5) *
        (0.25 + 0.35 * r2);
    p = wrap(p, uBox.xyz);
  } else if (k < 2.5) {
    p += vec3(sin(t * 0.2 + r1 * 30.0) * 0.6, -t * 0.03, cos(t * 0.17 + r2 * 30.0) * 0.6);
    p = wrap(p, uBox.xyz);
  } else {
    p = wrap(p +
        vec3(sin(t * 0.21 + r1 * 50.0) + 0.4 * sin(t * 0.9 + r2 * 9.0), 0.0, cos(t * 0.17 + r2 * 50.0) + 0.4 * cos(t * 0.8 + r1 * 9.0)) *
          1.6,
      vec3(uBox.x, 1e4, uBox.z));
  }
  vec4 l = land(p.xz);
  if (k > 2.5) {
    p.y = l.x + max(l.z, 0.0) + 0.35 + 2.1 * aSeed.y * aSeed.y + 0.25 * sin(t * 0.8 + r1 * 30.0);
    a *= smoothstep(0.25, 0.6, l.w);
  } else if (k < 1.5)
    a *= step(l.x + max(l.z, 0.0) + 0.1, p.y);
  else
    a *= step(l.x + 0.05, p.y) * step(p.y, l.x + max(l.z, 0.0) - 0.05);
  rd = normalize(p - cameraPosition);
  vec4 v = viewMatrix * vec4(p, 1.0);
  float z = max(-v.z, 0.05), px = 2.0 * uGrain.x * (0.6 + 0.8 * r2) * uMove.w / z, s = max(px, uGrain.w);
  a *= step(aSeed.w, uAt.w) * rim(p, uBox.xyz) * smoothstep(0.2, 0.8, z) * clamp(px / s, 0.12, 1.0);
  if (k < 0.5) {
    vec3 q = p - uSunDir.xyz * dot(p, uSunDir.xyz);
    float beam = smoothstep(0.1, 0.7, sin(q.x * 1.3 + sin(q.z * 0.7) * 2.0) * sin(q.z * 1.1 + q.y * 1.7) + 0.3);
    c = lit(rd, 1.4) * vec3(1.0, 0.95, 0.82) * (0.25 + 0.9 * beam);
    a *= smoothstep(0.28, 0.02, rd.y); // against the open sky they would look like dirt on the lens
  } else if (k < 1.5)
    c = lit(rd, 1.1) * vec3(0.55, 0.5, 0.42);
  else if (k < 2.5)
    c = uFogCol.rgb * 1.5 + uSunCol.rgb * uSunCol.w * 0.05;
  else {
    float T = 3.2 + 4.0 * r1, f = fract(t / T + r2),
          on = smoothstep(0.0, 0.05, f) * smoothstep(0.26, 0.07, f) + 0.5 * smoothstep(0.30, 0.33, f) * smoothstep(0.44, 0.34, f);
    c = vec3(0.42, 1.0, 0.09) * on;
    a *= step(0.01, on);
  }
  vC = vec4(k > 2.5 ? c : applyFog(c, p), 1.0) * a * uGrain.y;
  if (k > 2.5) vC.a = 0.0;
  gl_PointSize = s;
  gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
}`;
const MOTE_F = /* glsl */ `
varying vec4 vC;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  gl_FragColor = vC * (exp(-r * 5.0) - 0.0067) * smoothstep(1.0, 0.8, r);
}`;
// breath of the lake at dawn: soft upright cards that stay where they are and slowly boil
const WISP_V =
  AIR +
  /* glsl */ `
varying vec4 vC;
varying vec3 vP;
void main() {
  vec3 p = aSeed.xyz;
  vec2 to = cameraPosition.xz - p.xz;
  float d = length(to);
  vec2 r = vec2(to.y, -to.x) / max(d, 0.1);
  float w = 11.0 + 12.0 * fract(aSeed.w * 7.7), h = 2.2 + 3.4 * fract(aSeed.w * 13.3);
  p.xz += uWind.xy * mod(uClock.x * (0.25 + uWind.z), 24.0) + r * position.x * w;
  p.y = 0.05 + (position.y * 0.5 + 0.5) * h;
  float life = fract(aSeed.w * 5.0 + uClock.x * (0.25 + uWind.z) / 24.0);
  vec3 rd = normalize(p - cameraPosition);
  vP = vec3(position.xy, aSeed.w * 97.0);
  vC = vec4(uFogCol.rgb * 1.12 + uFogSun.rgb * pow(max(dot(rd, uSunDir.xyz), 0.0), uFogSun.w * 0.6) * 0.9 + uSunCol.rgb * uSunCol.w * 0.018,
    uAt.w * smoothstep(5.0, 26.0, d) * smoothstep(330.0, 180.0, d) * smoothstep(0.0, 0.2, life) * smoothstep(1.0, 0.8, life));
  gl_Position = vC.a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const WISP_F =
  GLSL_GLOBALS +
  /* glsl */ `
uniform sampler2D tSheet;
varying vec4 vC;
varying vec3 vP;
void main() {
  vec2 q = vP.xy;
  float y = q.y * 0.5 + 0.5, n = texture2D(tSheet, vec2(q.x * 0.11 + vP.z, y * 0.05 - uClock.x * 0.0022)).b,
        m = texture2D(tSheet, vec2(q.x * 0.29 - vP.z, y * 0.14 - uClock.x * 0.0055 + 0.3)).b;
  float a = vC.a * smoothstep(1.0, 0.25, abs(q.x)) * smoothstep(0.0, 0.18, y) * smoothstep(1.0, 0.15, y + (n - 0.5) * 0.9) *
    smoothstep(0.34, 0.72, n * 0.6 + m * 0.4);
  gl_FragColor = vec4(vC.rgb * a, a);
}`;
const BOW_V =
  GLSL_GLOBALS +
  /* glsl */ `
varying vec2 vP;
varying float vK;
void main() {
  vec3 A = -uSunDir.xyz, U = normalize(cross(vec3(0.0, 1.0, 0.0), A)), V = cross(A, U);
  vec3 d = A * cos(position.y) + (U * cos(position.x) + V * sin(position.x)) * sin(position.y);
  vP = position.xy;
  vK = smoothstep(-0.01, 0.12, d.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + d * 420.0, 1.0);
}`;
const BOW_F =
  GLSL_GLOBALS +
  /* glsl */ `
uniform vec4 uAt;
varying vec2 vP;
varying float vK;
// x: 0 violet inside .. 1 red outside. The sun is half a degree wide, so neighbouring colours run into each other
vec3 band(float x) {
  vec3 k = (vec3(x) - vec3(0.80, 0.55, 0.27)) / vec3(0.21, 0.20, 0.19);
  float v = (x - 0.03) / 0.12;
  return exp(-k * k) + vec3(0.32, 0.0, 0.42) * exp(-v * v);
}
void main() {
  float a = degrees(vP.y);
  vec3 c = band((a - 40.3) / 2.3) + band((53.6 - a) / 3.2) * 0.30 + vec3(0.07) * smoothstep(36.0, 40.6, a) * step(a, 40.6);
  c *= smoothstep(36.0, 37.5, a) * smoothstep(55.5, 54.0, a) * (0.75 + 0.25 * sin(vP.x * 3.0 + 1.0));
  gl_FragColor = vec4(c * uAt.w * vK * uSunCol.rgb * uSunCol.w * 0.085, 0.0);
}`;
const BOLT_V = /* glsl */ `
uniform vec4 uMove;
attribute vec4 aEnd;
attribute vec2 aSide;
varying vec4 vX;
void main() {
  vec4 a = viewMatrix * vec4(position, 1.0), b = viewMatrix * vec4(aEnd.xyz, 1.0), v = mix(a, b, aSide.x);
  vec2 d = b.xy - a.xy;
  float l = max(length(d), 1e-4), w = (0.9 + 0.9 * aEnd.w) * max(1.0, uMove.w / 700.0) * -v.z / uMove.w, e = aSide.x * 2.0 - 1.0;
  d /= l;
  v.xy += (vec2(-d.y, d.x) * aSide.y + d * e) * w;
  vX = vec4(aSide.y, e * (0.5 * l + w) / w, 0.5 * l / w, aEnd.w * smoothstep(760.0, 520.0, position.y));
  gl_Position = projectionMatrix * v;
}`;
const BOLT_F = /* glsl */ `
varying vec4 vX;
uniform vec4 uAt;
void main() {
  vec2 p = vec2(vX.x, max(abs(vX.y) - vX.z, 0.0));
  gl_FragColor = vec4(vec3(0.72, 0.80, 1.0) * uAt.w * vX.w * vX.w * 26.0 * (exp(-dot(p, p) * 5.0) - 0.0067), 0.0);
}`;

export function createParticles(G, noise) {
  const T = G.terrain,
    N = WORLD.res,
    half = THREE.DataUtils.toHalfFloat,
    d = new Uint16Array(N * N * 4),
    rng = new RNG(1337),
    rnd = () => rng.next();
  for (let k = 0; k < N * N; k++) {
    const o = k * 4,
      h = T.heights[k],
      i = k % N,
      j = (k / N) | 0,
      w = h < 0 ? 0 : i && j ? T.waterHeightAt(i * WORLD.cell - WORLD.half, j * WORLD.cell - WORLD.half) : -1;
    d[o] = half(h);
    d[o + 1] = half((T.mapA[o] * T.mapA[o + 1]) / 65025);
    d[o + 2] = half(w > h ? w - h : -1);
    d[o + 3] = half((T.mapB[o] * 0.7 + T.mapA[o + 2] * 0.5) / 255);
  }
  const tLand = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tLand.minFilter = tLand.magFilter = THREE.LinearFilter;
  tLand.needsUpdate = true;
  const uMove = { value: new THREE.Vector4() },
    uLit = { value: 1 },
    group = new THREE.Group();
  group.matrixAutoUpdate = false;
  G.scene.add(group);
  const quad = [
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    new THREE.Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1)
  ];
  /** One kind of particle. `points` draws dots, otherwise instanced quads. */
  function kind(max, vertexShader, fragmentShader, uniforms, { points = false, solid = false, order = 950, seeds = null } = {}) {
    const s = new Float32Array(max * 4);
    for (let i = 0; i < s.length; i++) s[i] = seeds ? seeds[i] : rnd();
    let g;
    if (points) {
      g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
    } else {
      g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', quad[0]);
      g.setIndex(quad[1]);
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
    }
    const u = { ...globalUniforms(G), tLand: { value: tLand }, uMove, uLit, uAt: { value: new THREE.Vector4() }, ...uniforms },
      m = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: u,
        fog: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        ...(solid ? {} : { transparent: true, premultipliedAlpha: true, depthWrite: false })
      });
    const o = new (points ? THREE.Points : THREE.Mesh)(g, m);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.renderOrder = order;
    o.visible = false;
    group.add(o);
    /** Show a fraction of them (and set how thickly the box is filled). */
    return {
      o,
      u,
      show(k) {
        o.visible = k > 0.004;
        if (!o.visible) return false;
        u.uAt.value.w = 1;
        const n = Math.ceil(max * clamp(k * share));
        if (points) g.setDrawRange(0, n);
        else g.instanceCount = n;
        return true;
      }
    };
  }
  const v4 = (...a) => ({ value: new THREE.Vector4(...a) });
  let share = 1;
  const cap = 1.4;
  const fall = kind(Math.round(14000 * cap), FALL_V, FALL_F, { uBox: v4(), uVel: v4(), uGrain: v4() }),
    splash = kind(Math.round(420 * cap), SPLASH_V, SPLASH_F, {}),
    leaves = kind(Math.round(1100 * cap), LEAF_V, LEAF_F, {}, { solid: true, order: 0 }),
    motes = kind(Math.round(900 * cap), MOTE_V, MOTE_F, { uBox: v4(), uGrain: v4() }, { points: true }),
    flies = kind(
      Math.round(150 * cap),
      MOTE_V,
      MOTE_F,
      { uBox: v4(56, 1, 56, 0), uGrain: v4(0.05, 26, 3, 4) },
      { points: true, order: 951 }
    );
  const over = [];
  for (let i = 0; i < 4000 && over.length < 44 * 4; i++) {
    const x = rng.range(-150, 170),
      z = rng.range(-90, 130);
    if (T.waterDepthAt(x, z) > 0.25) over.push(x, 0, z, rnd());
  }
  const wisps = kind(over.length / 4, WISP_V, WISP_F, { tSheet: { value: noise.sheets } }, { seeds: over, order: 949 });
  // ---- rainbow and lightning: plain geometry in front of the hills ----
  const extra = (g, vertexShader, fragmentShader, how) => {
    const u = { ...globalUniforms(G), uAt: v4(), uMove },
      o = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          vertexShader,
          fragmentShader,
          uniforms: u,
          transparent: true,
          premultipliedAlpha: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          toneMapped: false,
          side: THREE.DoubleSide,
          ...how
        })
      );
    o.frustumCulled = false;
    o.renderOrder = 948;
    o.visible = false;
    group.add(o);
    return { o, u, g };
  };
  const ring = [],
    ri = [];
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    ring.push(a, 36 * (Math.PI / 180), 0, a, 55.5 * (Math.PI / 180), 0);
    if (i < 90) ri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
  bg.setIndex(ri);
  const bow = extra(bg, BOW_V, BOW_F);
  bow.o.layers.enable(1); // it stands in the lake as well
  const SEG = 90,
    lg = new THREE.BufferGeometry(),
    lp = new THREE.BufferAttribute(new Float32Array(SEG * 12), 3),
    le = new THREE.BufferAttribute(new Float32Array(SEG * 16), 4),
    ls = new Float32Array(SEG * 8),
    li = [];
  for (let i = 0; i < SEG; i++) {
    ls.set([0, -1, 0, 1, 1, 1, 1, -1], i * 8);
    li.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  lg.setAttribute('position', lp);
  lg.setAttribute('aEnd', le);
  lg.setAttribute('aSide', new THREE.BufferAttribute(ls, 2));
  lg.setIndex(li);
  // the joints of a bolt overlap, so it is blended by keeping the brighter of two instead of adding them
  const bolt = extra(lg, BOLT_V, BOLT_F, {
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor
  });
  let struck = 0;
  /** A new forked path from the cloud down to the hills, `dist` metres off in direction (dx, dz). */
  function strike(dx, dz, dist, top) {
    let n = 0;
    const seg = (a, b, w) => {
      if (n >= SEG) return;
      for (let k = 0; k < 4; k++) {
        lp.setXYZ(n * 4 + k, ...a);
        le.setXYZW(n * 4 + k, ...b, w);
      }
      n++;
    };
    const c = G.camera.position;
    const walk = (p, y1, steps, w, drift) => {
      for (let i = 0; i < steps; i++) {
        const k = (p[1] - y1) / (steps - i),
          q = [
            p[0] + (Math.random() - 0.5) * k * 1.5 + drift[0] * k,
            p[1] - k * (0.6 + 0.8 * Math.random()),
            p[2] + (Math.random() - 0.5) * k * 1.5 + drift[1] * k
          ];
        seg(p, q, w * (1 - 0.35 * (i / steps)));
        if (w > 0.8 && Math.random() < 0.2)
          walk(q, q[1] - (q[1] - y1) * (0.3 + 0.4 * Math.random()), 7, 0.5, [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6]);
        p = q;
      }
    };
    walk([c.x + dx * dist, top, c.z + dz * dist], 40, 24, 1.15, [0, 0]);
    lp.needsUpdate = le.needsUpdate = true;
    lg.setDrawRange(0, n * 6);
  }

  const vel = new THREE.Vector3(),
    last = new THREE.Vector3(1e9, 0, 0),
    f = new THREE.Vector3();
  let when = 0;
  const box = (P, x, y, z, ahead, camera) => {
    P.u.uBox?.value.set(x, y, z, P.u.uBox.value.w);
    const a = P.u.uAt.value;
    a.x = camera.position.x + f.x * x * ahead;
    a.y = camera.position.y + (P === fall ? y * 0.12 : 0);
    a.z = camera.position.z + f.z * x * ahead;
  };
  /** Point everything at the camera about to be drawn. */
  function aim(camera, height) {
    camera.getWorldDirection(f);
    f.y = 0;
    f.normalize();
    uMove.value.w = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    if (fall.o.visible) {
      const b = fall.u.uBox.value;
      box(fall, b.x, b.y, b.z, 0.36, camera);
    }
    if (splash.o.visible) box(splash, 14, 0, 14, 0.5, camera);
    if (leaves.o.visible) box(leaves, 36, 13, 36, 0.34, camera);
    if (motes.o.visible) {
      const b = motes.u.uBox.value;
      box(motes, b.x, b.y, b.z, 0.35, camera);
    }
    if (flies.o.visible) box(flies, 56, 1, 56, 0.3, camera);
  }
  function update(W, S) {
    const env = G.env,
      season = env.season | 0,
      night = env.night,
      cam = G.camera.position,
      t = G.time,
      dt = t - when;
    when = t;
    share = clamp(G.quality.particles, 0, cap) / cap;
    if (dt > 0 && dt < 0.2 && last.distanceToSquared(cam) < 25) {
      const k = 1 - Math.exp(-10 * dt);
      vel.x += ((cam.x - last.x) / dt - vel.x) * k;
      vel.y += ((cam.y - last.y) / dt - vel.y) * k;
      vel.z += ((cam.z - last.z) / dt - vel.z) * k;
    } else vel.set(0, 0, 0);
    last.copy(cam);
    uMove.value.x = vel.x;
    uMove.value.y = vel.y * 0.4;
    uMove.value.z = vel.z;
    uLit.value = S.lit;
    const rain = env.rain,
      snow = env.snowfall,
      wx = Math.cos(env.windDir),
      wz = Math.sin(env.windDir),
      ws = env.windStrength * (0.7 + 0.6 * W.gust),
      under = G.player?.underwater > 0.5;
    fall.show(under ? 0 : snow > rain ? smooth(0, 0.9, snow) : smooth(0, 0.8, rain) * 0.5);
    if (snow > rain) {
      fall.u.uBox.value.set(26, 14, 26, 0.014);
      fall.u.uVel.value.set(wx * (0.4 + 9 * ws), -(1.25 + 1.5 * ws), wz * (0.4 + 9 * ws), 0.6 + 0.6 * ws);
      fall.u.uGrain.value.set(0.0105, 0.9, 1, 0.9);
    } else {
      fall.u.uBox.value.set(25, 15, 25, 0.034);
      fall.u.uVel.value.set(wx * 5.5 * ws, -10.5, wz * 5.5 * ws, 0);
      fall.u.uGrain.value.set(0.0022, 0.62, 0, 0.55);
    }
    splash.show(under ? 0 : smooth(0.05, 0.7, rain));
    leaves.show(season === 0 && !under ? clamp(0.35 + 0.9 * env.windStrength) * (1 - 0.5 * rain) : 0);
    const day = 1 - night,
      dry = 1 - clamp((rain + snow) * 3);
    if (under) {
      motes.show(0.8);
      motes.u.uBox.value.set(9, 6, 9, 0);
      motes.u.uGrain.value.set(0.006, 0.9, 2, 2);
    } else if (season === 3 && S.dirSun.y < 0.55) {
      motes.show(0.55 * day * dry);
      motes.u.uBox.value.set(24, 7, 24, 0);
      motes.u.uGrain.value.set(0.006, 1.6, 1, 2);
    } else {
      motes.show((season === 1 ? 0 : season === 2 ? 0.75 : 0.45) * day * dry * (1 - W.lid));
      motes.u.uBox.value.set(17, 8, 17, 0);
      motes.u.uGrain.value.set(0.0036, 1.8, 0, 1.8);
    }
    flies.show(season === 3 && !under ? smooth(0.12, 0.5, night) * dry : 0);
    wisps.show(smooth(0.25, 0.8, env.mist) * dry);
    wisps.u.uAt.value.w = 0.55 * smooth(0.25, 0.9, env.mist);
    const el = S.elevation;
    bow.o.visible = W.bow > 0.02 && el > 0.5 && el < 41;
    bow.u.uAt.value.w = W.bow;
    bolt.o.visible = W.bolt > 0.02;
    bolt.u.uAt.value.w = W.bolt * W.bolt * (0.4 + W.flash);
    if (W.strike !== struck) {
      struck = W.strike;
      if (W.bolt > 0) strike(Math.sin(W.az), Math.cos(W.az), lerp(2300, 700, W.near), 760);
    }
  }
  return { update, aim };
}
