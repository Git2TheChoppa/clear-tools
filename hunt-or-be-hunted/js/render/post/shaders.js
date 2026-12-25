// GLSL for the post chain. Everything up to toneMap() works on linear HDR light, everything after it on the displayed picture.

/** Halve (or quarter) the picture. rgb = light worth blooming, a = 1 where something stands in front of the sky. */
export const DOWN_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec4 uTexel;
uniform vec4 uKnee; // exposure, brightness that starts to bloom, does the eye adapt, the sky's share in that
uniform sampler2D tPupil;
varying vec2 vUv;
// One undefined pixel (a division by zero in some material) would spread over half the picture. Every comparison with it is false.
vec4 s(vec2 o) {
  vec4 c = texture2D(tSrc, vUv + o * uTexel.xy * uTexel.w);
  return c.r + c.g + c.b >= 0.0 ? min(c, vec4(160.0)) : vec4(0.0);
}
#ifdef FIRST
// only light well above paper white blooms; weighting by brightness keeps single sparkling pixels from strobing
vec4 pick(vec4 c, float k, inout float ws) {
  if (uKnee.z > 0.0) c.rgb *= exp2(texture2D(tPupil, vec2(0.5)).r * mix(uKnee.w, 1.0, clamp(c.a, 0.0, 1.0)));
  float m = max(c.r, max(c.g, c.b)) * uKnee.x, w = k / (1.0 + m);
  ws += w;
  float e = max(m - uKnee.y, 0.0);
  return vec4(c.rgb * (e / (e + 1.4)), c.a) * vec4(vec3(w), k);
}
void main() {
  float ws = 0.0;
  vec4 c = pick(s(vec2(-1.0, -1.0)), 1.0, ws) + pick(s(vec2(1.0, -1.0)), 1.0, ws) + pick(s(vec2(-1.0, 1.0)), 1.0, ws) +
    pick(s(vec2(1.0, 1.0)), 1.0, ws) + pick(s(vec2(0.0)), 1.0, ws);
  gl_FragColor = vec4(c.rgb / ws, clamp(c.a / 5.0, 0.0, 1.0));
}
#else
void main() {
  gl_FragColor = (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.19 + s(vec2(0.0)) * 0.24;
}
#endif
`;

/** How bright the land is around here: r = mean log2 brightness times coverage, g = coverage. The sky does not count. */
export const METER_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec4 uTexel;
varying vec2 vUv;
void main() {
  vec2 s = vec2(0.0);
#ifdef FIRST
  for (int i = 0; i < 16; i++) {
    vec4 c = texture2D(tSrc, vUv + (vec2(i & 3, i >> 2) - 1.5) * uTexel.xy * uTexel.w);
    float a = clamp(c.a, 0.0, 1.0), l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (l >= 0.0) s += vec2(clamp(log2(l + 1e-5), -14.0, 6.0) * a, a);
  }
  gl_FragColor = vec4(s / 16.0, 0.0, 1.0);
#else
  for (int i = 0; i < 4; i++) s += texture2D(tSrc, vUv + (vec2(i & 1, i >> 1) - 0.5) * uTexel.xy * uTexel.w).rg;
  gl_FragColor = vec4(s / 4.0, 0.0, 1.0);
#endif
}`;

/** How many stops the eye opens for the view as a whole. Glides from the last picture's answer: slowly into the dark, quickly back into the light. */
export const PUPIL_FRAG = /* glsl */ `
uniform sampler2D tSrc, tOld;
uniform vec4 uEye, uPace; // the brightness aimed at in stops, the most stops, how far it goes | share of the way toward dark and toward light
varying vec2 vUv;
void main() {
  vec2 s = vec2(0.0);
  for (int j = 0; j < 6; j++)
    for (int i = 0; i < 8; i++) {
      vec2 p = (vec2(i, j) + 0.5) / vec2(8.0, 6.0);
      s += texture2D(tSrc, p).rg * (1.0 - 0.6 * abs(p.x * 2.0 - 1.0)); // what you look at counts most
    }
  float want = max(uEye.x - s.r / max(s.g, 0.01), 0.0) * smoothstep(0.5, 4.0, s.g), old = texture2D(tOld, vec2(0.5)).r;
  want = uEye.y > 0.0 ? uEye.y * (1.0 - exp(-want * uEye.z / uEye.y)) : 0.0;
  gl_FragColor = vec4(old >= 0.0 ? mix(old, want, want > old ? uPace.x : uPace.y) : want, 0.0, 0.0, 1.0);
}`;

/** Tent-filtered upsample of the smaller level, folded into the current one. */
export const UP_FRAG = /* glsl */ `
uniform sampler2D tSrc, tBase;
uniform vec4 uTexel;
varying vec2 vUv;
void main() {
  vec2 t = uTexel.xy;
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += (texture2D(tSrc, vUv + vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, t.y)).rgb +
         texture2D(tSrc, vUv - vec2(0.0, t.y)).rgb) *
    2.0;
  c += texture2D(tSrc, vUv + t).rgb + texture2D(tSrc, vUv - t).rgb + texture2D(tSrc, vUv + vec2(t.x, -t.y)).rgb +
    texture2D(tSrc, vUv + vec2(-t.x, t.y)).rgb;
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, c / 16.0, uTexel.z), 1.0);
}`;

/** Shafts of light: how much open sky lies between a pixel and the sun. Run twice, the second time with short steps to smooth the first. */
export const RAYS_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec4 uSun, uStep;
varying vec2 vUv;
float open(vec2 uv) {
#ifdef FIRST
  vec2 d = (uv - uSun.xy) * vec2(uSun.w, 1.0);
  vec2 b = step(abs(uv - 0.5), vec2(0.5));
  return (1.0 - texture2D(tSrc, uv).a) * exp(-dot(d, d) * 9.0) * b.x * b.y;
#else
  return texture2D(tSrc, uv).r;
#endif
}
void main() {
  vec2 d = uSun.xy - vUv;
  float l = length(d * vec2(uSun.w, 1.0));
  d *= min(1.0, 0.85 / max(l, 1e-4)) * uStep.x;
  vec2 uv = vUv + d * uStep.y * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float s = 0.0, w = 1.0, ws = 0.0;
  for (int i = 0; i < 10; i++) {
    s += open(uv) * w;
    ws += w;
    w *= uStep.z;
    uv += d;
  }
  gl_FragColor = vec4(s / ws, 0.0, 0.0, 1.0);
}`;

/** Filmic curve: AgX-style channel mixing (keeps blaze orange orange as it gets bright) around a contrasty power sigmoid with deep darks. */
const GLSL_TONEMAP = /* glsl */ `
vec3 toneMap(vec3 c, float sat) {
  c = mat3(0.54481, 0.14042, 0.08882, 0.37380, 0.75411, 0.17886, 0.08138, 0.10540, 0.73232) * max(c, vec3(0.0));
  vec3 toe = c * 0.34 * exp(c * -45.0); // keeps detail in deep forest shade, black stays black
  c = pow(c, vec3(1.36));
  c = min(c / (pow(c, vec3(0.93)) * 1.26922 + 0.46173), vec3(1.0)) + toe;
  c = pow(c, vec3(0.4545));
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, sat);
  c = pow(max(mat3(1.12710, -0.14133, -0.14133, -0.11061, 1.15782, -0.11061, -0.01649, -0.01649, 1.25194) * c, vec3(0.0)), vec3(2.2));
  return clamp(mat3(1.66050, -0.12460, -0.01820, -0.58760, 1.13290, -0.10060, -0.07280, -0.00830, 1.11870) * c, 0.0, 1.0);
}`;

export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tHdr, tBloom, tRays, tEye, tPupil;
uniform vec4 uRes; // width, height, 1/width, 1/height
uniform vec4 uCam; // exposure, bloom, vignette, sharpen
uniform vec4 uTime; // seconds, motion 0..1, grain, heartbeat 0..1
uniform vec4 uFx1; // hurt, lowHp, sniff, speed
uniform vec4 uFx2; // focus, underwater, drunk, trippy
uniform vec4 uFx3; // flash, desat, wet, mooseVision
uniform vec4 uFade; // rgb, amount
uniform vec4 uShade; // shadow tint rgb, contrast
uniform vec4 uLight; // highlight tint rgb, saturation
uniform vec4 uRay; // shaft colour, on/off
uniform vec4 uSunAt; // the sun on screen, z = how dark-adapted the eye is
uniform vec4 uEye; // the brightness the land is brought toward in stops, does the eye adapt, the sky's share in that
uniform vec4 uCorner; // dark corners: the most stops they get on top, how far they go
varying vec2 vUv;
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// land = how much of this pixel stands in front of the sky
vec3 tap(vec2 uv, out float land) {
  vec4 c = texture2D(tHdr, uv);
  land = clamp(c.a, 0.0, 1.0);
  return c.r + c.g + c.b >= 0.0 ? min(c.rgb, vec3(6e4)) : vec3(0.0);
}
vec3 tap(vec2 uv) {
  float land;
  return tap(uv, land);
}
vec3 squash(vec3 c) {
  c *= uCam.x;
  return c / (1.0 + max(c.r, max(c.g, c.b)));
}
vec3 unsquash(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004) / uCam.x; }
${GLSL_TONEMAP}
#ifdef FXAA
vec3 picture(vec2 uv, out float edge, out float land) {
  vec2 t = uRes.zw;
  vec4 a4;
  vec3 m = squash(tap(uv)), nwC = squash(tap(uv + vec2(-0.5, -0.5) * t, a4.x)), neC = squash(tap(uv + vec2(0.5, -0.5) * t, a4.y)),
       swC = squash(tap(uv + vec2(-0.5, 0.5) * t, a4.z)), seC = squash(tap(uv + vec2(0.5, 0.5) * t, a4.w));
  land = dot(a4, vec4(0.25));
  float lm = dot(m, LUM), nw = dot(nwC, LUM), ne = dot(neC, LUM) + 0.0026, sw = dot(swC, LUM), se = dot(seC, LUM),
        hi = max(max(nw, ne), max(sw, se)), lo = min(min(nw, ne), min(sw, se));
  edge = max(hi, lm) - min(lo, lm);
  if (edge < max(0.03, hi * 0.11)) return unsquash(m);
  vec2 d = normalize(vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se)) + 1e-6),
       e = clamp(d / (min(abs(d.x), abs(d.y)) * 8.0 + 1e-5), -2.0, 2.0);
  vec3 a = squash(tap(uv - d * t * 0.5)) + squash(tap(uv + d * t * 0.5)),
       b = (squash(tap(uv - e * t * 2.0)) + squash(tap(uv + e * t * 2.0)) + a) * 0.25;
  float lb = dot(b, LUM);
  return unsquash(lb < lo || lb > hi ? a * 0.5 : b);
}
#else
// light sharpening on compressed brightness, held back where contrast is already high so branches do not ring
vec3 picture(vec2 uv, out float edge, out float land) {
  vec2 t = uRes.zw;
  vec3 c = tap(uv, land);
  float m = dot(squash(c), LUM), n = dot(squash(tap(uv + vec2(0.0, t.y))), LUM), s = dot(squash(tap(uv - vec2(0.0, t.y))), LUM),
        e = dot(squash(tap(uv + vec2(t.x, 0.0))), LUM), w = dot(squash(tap(uv - vec2(t.x, 0.0))), LUM);
  float hi = max(m, max(max(n, s), max(e, w))), lo = min(m, min(min(n, s), min(e, w)));
  edge = hi - lo;
  float k = uCam.w * (1.0 - smoothstep(0.08, 0.45, edge));
  float g = clamp(m + (4.0 * m - n - s - e - w) * k, lo * 0.94, min(hi * 1.06, 0.985));
  return c * clamp((g / max(1.0 - g, 0.015)) / max(m / max(1.0 - m, 0.015), 1e-5), 0.5, 1.8);
}
#endif
// Water on the eyes: beads and running drops, each a small lens showing the world upside down. xy = where to look instead, z = coverage.
vec3 drops(vec2 uv, float asp, float n, float many, float t) {
  vec2 cell = vec2(n * asp, n * 0.8), g = uv * cell;
  float col = hash(vec2(floor(g.x), n));
  g.y += t * (0.5 + col) + 0.3 * sin(t * (2.0 + col) + col * 20.0);
  vec2 id = floor(g), f = g - id;
  float r2 = hash(id + n + 31.7);
  if (hash(id + n) > many) return vec3(uv, 0.0);
  float rad = 0.12 + 0.24 * r2 * r2;
  vec2 c = mix(vec2(rad), vec2(1.0 - rad), vec2(hash(id + n * 2.0), hash(id + n * 3.0))), d = (f - c) / rad;
  d.x *= 1.0 + 0.18 * sin(d.y * 2.0 + r2 * 30.0);
  if (t > 0.0) d.x *= 1.15 + 0.35 * d.y;
  float l = dot(d, d);
  return l > 1.0 ? vec3(uv, 0.0) : vec3(uv - (f - c) / cell - d * vec2(0.10, 0.17), 1.0 - l * l);
}
void main() {
  vec2 uv = vUv, p = uv - 0.5;
  float asp = uRes.x * uRes.w, t = uTime.x, mo = uTime.y;
  vec2 q = p * vec2(clamp(asp, 0.8, 1.9) / 1.6, 1.0) * 2.0;
  float e = length(q * vec2(1.0, 0.92)), rim = smoothstep(0.5, 1.5, e);
  float drop = 0.0;
  float hurt = uFx1.x, low = uFx1.y, sniff = uFx1.z, speed = uFx1.w, focus = uFx2.x, under = uFx2.y, drunk = uFx2.z, trip = uFx2.w;
  // --- where to look ---
  if (under > 0.004)
    uv += under * mo *
      (sin(vUv.yx * vec2(8.0, 6.0) + t * vec2(1.25, 0.95)) * 0.0045 + sin(vUv.yx * vec2(23.0, 17.0) - t * vec2(1.9, 2.3)) * 0.0016);
  if (trip > 0.004) {
    float b = sin(t * 0.8) * 0.5 + 0.5, a = trip * mo * 0.07 * sin(t * 0.55 + e * 2.6);
    vec2 z = p * vec2(asp, 1.0);
    z = mat2(cos(a), -sin(a), sin(a), cos(a)) * z * (1.0 - trip * mo * (0.035 * b + 0.03 * sin(e * 5.0 - t * 1.5) * e));
    uv = z / vec2(asp, 1.0) + 0.5 + trip * mo * sin(vUv.yx * vec2(5.0, 7.0) + t * vec2(0.9, 0.7)) * 0.006;
  }
  if (drunk > 0.004) uv += drunk * mo * vec2(sin(t * 0.7) * 0.012 + sin(t * 1.7 + p.y * 4.0) * 0.004, sin(t * 0.9 + 1.0) * 0.008);
  if (uFx3.z > 0.004) {
    float w = uFx3.z;
    vec3 d = drops(uv, asp, 5.0, 0.55 * w, t * 0.8 * mo);
    if (d.z == 0.0) d = drops(uv + 0.37, asp, 10.0, 0.50 * w, 0.0) - vec3(0.37, 0.37, 0.0);
    if (d.z == 0.0) d = drops(uv + 0.71, asp, 21.0, 0.6 * w, 0.0) - vec3(0.71, 0.71, 0.0);
    uv = d.xy;
    drop = d.z;
  }
  uv = clamp(1.0 - abs(1.0 - abs(uv)), uRes.zw, 1.0 - uRes.zw); // mirrored at the borders
  // --- gather ---
  float edge, land;
  vec3 c = picture(uv, edge, land);
  float blur = (speed * 0.085 + focus * 0.03 + hurt * 0.07 * mo) * rim;
  if (blur > 0.0008) {
    float j = ign(gl_FragCoord.xy + 5.588 * floor(mod(t * 60.0, 64.0)));
    vec3 s = c;
    vec2 d = p * blur;
    for (int i = 1; i < 7; i++) s += tap(uv - d * (float(i) - j) / 6.0);
    c = s / 7.0;
    vec2 ca = p * 0.007 * (speed + hurt) * rim;
    c.r = mix(c.r, tap(uv + ca - d * 0.4).r, 0.7);
    c.b = mix(c.b, tap(uv - ca - d * 0.4).b, 0.7);
  }
  vec2 two = drunk * vec2(0.017 + 0.006 * cos(t * 0.6 * mo), 0.007 * sin(t * 0.83 * mo)); // two of everything, neither quite sharp
  if (drunk > 0.004) {
    vec2 s = uRes.zw * 1.2;
    c = mix(c, 0.25 * (tap(uv + two + s) + tap(uv + two - s) + tap(uv - two + s) + tap(uv - two - s)), min(1.0, drunk * 1.8));
  }
  float open = 0.0;
  if (uEye.y > 0.0) {
    vec2 m = texture2D(tEye, uv).rg;
    open = texture2D(tPupil, vec2(0.5)).r;
    float want = max(uEye.x - open - m.r / max(m.g, 0.02), 0.0) * uCorner.y, corner = uCorner.x * (1.0 - exp(-want / max(uCorner.x, 0.01)));
    c *= exp2(mix(open * uEye.z, open + corner * smoothstep(0.0, 0.08, m.g), land));
  }
  vec3 glow = 0.5 * (texture2D(tBloom, uv + two).rgb + texture2D(tBloom, uv - two).rgb);
  c += glow * uCam.y * (1.0 + 2.0 * drunk + 1.5 * trip);
  // shafts show against dark woods, hardly against the sky
  if (uRay.w > 0.0) {
    vec2 z = (uv - uSunAt.xy) * vec2(asp, 1.0);
    c += uRay.rgb * exp2(open * 0.5) * texture2D(tRays, uv).r * exp(-dot(z, z) * 3.4) * mix(0.25, 1.0, land) /
      (1.0 + 2.2 * uCam.x * dot(c, LUM));
  }
  if (drop > 0.0) c = c * (0.35 + 0.65 * smoothstep(0.0, 0.55, drop)) + glow * 0.25;
  if (under > 0.004) {
    float a = (p.x * asp) / (1.35 - p.y), sh = noise(vec2(a * 7.0 + t * 0.10, t * 0.13)) * noise(vec2(a * 17.0 - t * 0.17, t * 0.21 + 4.0));
    c = mix(c, (c * vec3(0.84, 0.90, 0.62) + vec3(0.075, 0.085, 0.035) * sh * smoothstep(-0.55, 0.55, p.y)) * (1.0 + 0.8 * p.y), under);
  }
  // --- exposure and film ---
  float vig = 1.0 / (1.0 + (uCam.z + focus * 0.35 + speed * 0.30 + under * 0.4) * e * e * 0.5);
  c *= uCam.x * vig * vig;
  c *= 1.0 + 6.0 * uFx3.x * uFx3.x;
  // rods see no colour, only a blue-grey
  if (uSunAt.z > 0.0) {
    float m = dot(c, vec3(0.10, 0.55, 0.35));
    c = mix(c, m * vec3(0.60, 0.92, 1.50), uSunAt.z * 0.62 / (1.0 + 9.0 * m));
  }
  c = toneMap(c, uLight.w);
  float y = dot(c, LUM);
  // moose have no red cone: orange and red fall to a dull dark yellow, blues stay
  if (uFx3.w > 0.004) {
    vec3 m = clamp(mat3(0.1523, 0.1145, -0.0039, 1.0526, 0.7863, -0.0481, -0.2049, 0.0992, 1.0520) * c, 0.0, 1.0);
    m = mix(vec3(dot(m, LUM)), m, 0.86);
    c = mix(c, m, uFx3.w);
  }
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(0.41667)) - 0.055, step(vec3(0.0031308), c));
  float l = dot(c, LUM);
  // --- grade ---
  c += (uShade.rgb * (1.0 - l) + uLight.rgb * l) * l * (1.0 - l) * 4.0;
  c = mix(c, c * c * (3.0 - 2.0 * c), uShade.w);
  if (trip > 0.004) {
    float a = trip * 0.95 * sin(t * 0.7 * mo - e * 2.4 + 1.3 * sin(q.x * 1.6 + t * 0.31 * mo) + 1.1 * sin(q.y * 2.1 - t * 0.23 * mo));
    vec3 k = vec3(0.57735);
    c = c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a));
    c = mix(vec3(l), c, 1.0 + 0.35 * trip);
  }
  float grey = max(uFx3.y, low * 0.72);
  c = mix(c, vec3(l) * vec3(1.0, 0.985, 0.97), grey);
  if (sniff > 0.004) {
    float v = l * (0.48 + 0.42 * l) + edge * 0.55 * (1.0 - l);
    v *= mix(1.0, 0.42, smoothstep(0.3, 1.45, e));
    c = mix(c, vec3(v) * vec3(1.09, 0.95, 0.77) + vec3(0.014, 0.008, 0.002), sniff * 0.95);
  }
  float beat = low * (0.45 + 0.55 * uTime.w), ring = smoothstep(1.25 - 0.55 * beat, 1.75, e);
  c = mix(c, vec3(0.13, 0.0, 0.0), ring * 0.85 * low);
  if (hurt > 0.004) {
    float n = noise(q * 3.1 + 7.0) * 0.5 + noise(q * 7.7) * 0.25;
    float a = smoothstep(1.30 - 0.75 * hurt, 2.15 - 0.75 * hurt, e + n * 0.6 - 0.2);
    c = mix(c, mix(vec3(0.40, 0.014, 0.01), vec3(0.05, 0.0, 0.0), smoothstep(0.35, 1.0, a)), a * min(1.0, hurt * 1.7) * 0.94);
    c.gb *= 1.0 - 0.12 * hurt;
  }
  c = mix(c, vec3(1.0, 0.995, 0.97), clamp(uFx3.x * 1.25, 0.0, 1.0) * (1.0 - 0.25 * smoothstep(0.4, 1.6, e)));
  c = mix(c, uFade.rgb, uFade.w);
  // --- grain, and a dither that hides 8-bit steps in the sky ---
  vec2 gp = gl_FragCoord.xy + floor(mod(t * 24.0, 61.0)) * vec2(17.0, 31.0);
  float g = hash(gp) + hash(gp + 91.7) - 1.0;
  c += g * uTime.z * (0.35 + 0.65 * (1.0 - abs(2.0 * l - 0.7))) * (1.0 - uFade.w);
  c += (ign(gp) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;
