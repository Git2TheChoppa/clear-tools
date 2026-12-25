// The sky dome: air, sun, moon, Milky Way, aurora, ice cloud, mackerel sheets and the baked low clouds, in one draw.
// Writes alpha = how much stands in front of open sky, which is what the light shafts in post are made from.
import * as THREE from 'three';
import { globalUniforms, GLSL_GLOBALS } from '../../render/globals.js';
import { GLSL_ATMO } from './atmosphere.js';
import { GLSL_SKYMAP } from './clouds.js';

export function createDome(G, A, noise, clouds, night) {
  const v = () => ({ value: new THREE.Vector4() }),
    own = {
      tAtmo: { value: A.tex },
      tSheet: { value: noise.sheets },
      tCloudA: { value: null },
      tCloudB: { value: null },
      tAurora: { value: night.aurora }
    };
  const VECTORS =
    'uSun uMoon uMoonUp uMoonCol uDisc uGain uNight uTwilight uGalaxy uGalCore uIce uMack uHighAmb uHighPos uLitA uLitB uLowAmb uShift uClear uDeck uFlash uVeil';
  for (const k of VECTORS.split(' ')) own[k] = v();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 20),
    new THREE.ShaderMaterial({
      uniforms: { ...globalUniforms(G), ...own },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      blending: THREE.NoBlending,
      vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 900.0, 1.0);
  gl_Position = p.xyww;
}`,
      fragmentShader:
        GLSL_GLOBALS +
        /* glsl */ `
uniform sampler2D tAtmo, tSheet, tCloudA, tCloudB, tAurora;
uniform vec4 uSun; // direction, blend old -> new cloud map
uniform vec4 uMoon; // direction, angular radius
uniform vec4 uMoonUp; // which way is up on the moon's face, 1 when it is worth drawing
uniform vec4 uMoonCol, uNight;
uniform vec4 uDisc; // colour of the sun's disc, cos of its radius
uniform vec4 uGain; // camera gain, overcast, milky way, aurora
uniform vec4 uTwilight; // tint of the high sky when the sun is down (ozone blue), amount
uniform vec4 uGalaxy, uGalCore; // pole of the Milky Way, its bright centre
uniform vec4 uIce, uMack; // light on the ice cloud / mackerel sheet, amount
uniform vec4 uHighAmb, uHighPos; // skylight on both, drift xy of each
uniform vec4 uLitA, uLitB, uLowAmb; // light on the low cloud, skylight on it, 1 for heaps and 0 for a layer
uniform vec4 uShift; // xz slide per unit slope for both maps
uniform vec4 uClear; // extinction exponents of distant cloud, low cloud present
uniform vec4 uDeck; // height of the low cloud, its drift xy, how far (rad) the edges are frayed
uniform vec4 uFlash; // direction of the lightning, strength
uniform vec4 uVeil; // how much thicker the valley's fog is than the clear air in atmoSky, thunderstorm, rainbow, camera under water
varying vec3 vDir;
${GLSL_ATMO}
${GLSL_SKYMAP}
vec3 galaxy(vec3 d) {
  float b = dot(d, uGalaxy.xyz);
  if (abs(b) > 0.5) return vec3(0.0);
  float l = atan(dot(d, cross(uGalaxy.xyz, uGalCore.xyz)), dot(d, uGalCore.xyz));
  vec4 n = textureLod(tSheet, vec2(l * 0.31830989, b * 0.8), 1.0), m = textureLod(tSheet, vec2(l * 0.95492966, b * 2.3 + 0.4), 1.0);
  b += (n.b - 0.5) * 0.10;
  float band = exp(-b * b * 42.0) * 0.55, bulge = exp(-b * b * 55.0 - l * l * 1.1) * 0.9,
        rift = smoothstep(0.50, 0.74, n.a * 0.5 + m.b * 0.5 + 0.13 * exp(-b * b * 300.0)) * exp(-b * b * 45.0);
  float g = (band + bulge) * (0.35 + 0.8 * n.b + 0.7 * (m.a - 0.4)) * (1.0 - 0.86 * rift);
  return max(g, 0.0) * mix(vec3(0.66, 0.78, 1.0), vec3(1.0, 0.86, 0.72), clamp(bulge * 1.1, 0.0, 1.0));
}
// The cloud maps are coarser than the screen. Read with straight interpolation their edges would run in steps, so this one is curved.
vec4 cloudMap(sampler2D t, vec2 uv) {
  vec2 n = vec2(textureSize(t, 0)), p = uv * n - 0.5, i = floor(p), f = p - i, g = 1.0 - f, a = g * g * g / 6.0, d = f * f * f / 6.0,
       b = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f), c = 1.0 - a - b - d, l = a + b, h = c + d, u = (i + b / l - 0.5) / n, v = (i + d / h + 1.5) / n;
  return (textureLod(t, u, 0.0) * l.x + textureLod(t, vec2(v.x, u.y), 0.0) * h.x) * l.y +
    (textureLod(t, vec2(u.x, v.y), 0.0) * l.x + textureLod(t, v, 0.0) * h.x) * h.y;
}
vec4 moonDisc(vec3 d) {
  float k = dot(d, uMoon.xyz);
  if (k < 0.995) return vec4(0.0);
  vec3 X = normalize(cross(uMoonUp.xyz, uMoon.xyz)), Y = cross(uMoon.xyz, X);
  vec2 p = vec2(-dot(d, X), dot(d, Y)) / uMoon.w;
  float r2 = dot(p, p), aa = fwidth(r2);
  if (r2 > 1.0 + aa) return vec4(0.0);
  vec3 n = X * -p.x + Y * p.y - uMoon.xyz * sqrt(max(1.0 - r2, 0.0));
  float l = smoothstep(-0.02, 0.25, dot(n, uSun.xyz)); // no limb darkening on the real one either
#define MARE(x, y, r) smoothstep(r, r * 0.45, length((p + (w - 0.5) * 0.16 - vec2(x, y)) * vec2(1.0, 1.1)))
  vec2 w = texture2D(tSheet, p * 0.11 + 0.3).ba;
  float sea = max(max(max(MARE(-0.28, 0.48, 0.36), MARE(0.30, 0.42, 0.24)), max(MARE(0.46, 0.12, 0.27), MARE(-0.62, 0.22, 0.38))),
    max(max(MARE(-0.22, -0.34, 0.27), MARE(0.80, 0.28, 0.13)), max(MARE(0.74, -0.10, 0.2), MARE(-0.60, -0.38, 0.16))));
  float tycho = smoothstep(0.28, 0.0, length(p - vec2(-0.14, -0.68)));
  float a = 0.92 - 0.50 * sea + 0.22 * tycho + (texture2D(tSheet, p * 0.35).b - 0.5) * 0.35;
  return vec4(uMoonCol.rgb * a * (l + 0.012), smoothstep(1.0 + aa, 1.0 - aa, r2));
}
void main() {
  vec3 d = normalize(vDir);
  float y = clamp(d.y, 0.0, 1.0), el = asin(y), cs = dot(d, uSun.xyz);
  vec2 h = normalize(d.xz + 1e-5), s = normalize(uSun.xz + 1e-5);
  vec3 air = atmoSky(el, acos(clamp(dot(h, s), -1.0, 1.0)), cs) * uGain.x *
    mix(vec3(1.0), uTwilight.rgb, uTwilight.w * (0.3 + 0.7 * smoothstep(0.05, 0.8, el)));
  vec3 c = air;
  if (uNight.w > 0.001) {
    c += uNight.rgb * mix(1.0, 0.45, sqrt(y));
    float thick = exp(-0.10 / (y + 0.06));
    if (uGain.z > 0.001) c += galaxy(d) * uGain.z * thick;
    if (uGain.w > 0.001 && d.z < 0.35) {
      vec3 a = texture2D(tAurora, vec2(atan(d.x, -d.z) / 3.7 + 0.5, el / 1.45)).rgb;
      c += a * a * uGain.w * smoothstep(0.35, 0.0, d.z);
    }
    float m = max(dot(d, uMoon.xyz), 0.0);
    c += uMoonCol.rgb * uMoonUp.w * (pow(m, 900.0) * 0.10 + pow(m, 60.0) * 0.012 + pow(m, 6.0) * 0.004);
    if (uMoonUp.w > 0.0) {
      vec4 q = moonDisc(d);
      c = mix(c, c * 0.4 + q.rgb * thick, q.a * uMoonUp.w);
    }
  }
  // no disc for the lake's mirror camera (it hangs below the surface): the water draws its own sun, and a handful of blazing pixels would show as a block
  float g = max(cs, 0.0);
  c += uDisc.rgb *
    ((smoothstep(uDisc.w, uDisc.w + 0.00002, cs) + 0.012 * pow(g, 6000.0)) * step(0.0, cameraPosition.y) + 0.0016 * pow(g, 700.0));
  float cover = 0.0;
  // ice cloud at 9 km: fibres in a milky veil, brightest around the sun
  if (uIce.w > 0.01) {
    vec2 p = d.xz * shell(y, 9000.0) + uHighPos.xy;
    float far = smoothstep(0.02, 0.16, y);
    vec4 a = texture2D(tSheet, p / 41000.0), b = texture2D(tSheet, p.yx / 97000.0 + 0.37);
    float k =
      clamp(a.g * 1.5 * smoothstep(0.62 - uIce.w * 0.5, 0.95 - uIce.w * 0.35, b.a) + 0.10 * smoothstep(0.45, 0.9, b.b) * uIce.w, 0.0, 1.0) *
      far * 0.60;
    float f = 0.30 + 0.30 * cs * cs + 0.8 * pow(max(cs, 0.0), 14.0);
    c = mix(c, uIce.rgb * f + uHighAmb.rgb * 0.8 + c * 0.25, k);
    cover = k * 0.35;
  }
  // mackerel sheet at 5 km: small rounded cells in drifting banks, lit from the sun's side
  if (uMack.w > 0.01) {
    vec2 p = (d.xz * shell(y, 5200.0) + uHighPos.zw) / 11000.0;
    vec4 a = texture2D(tSheet, p), m = texture2D(tSheet, p * 0.21 + 0.11), n = texture2D(tSheet, p.yx * 0.47 + 0.7);
    float b = texture2D(tSheet, p + s * 0.009).r;
    vec2 r = texture2D(tSheet, p * 5.3 + 0.4).ba - 0.5;
    float bank = clamp((m.a * 0.7 + m.b * 0.3 + (n.b - 0.5) * 0.45 - (0.86 - 0.52 * uMack.w)) * 3.4, 0.0, 1.0),
          fray = r.x * 0.6 + r.y * 0.4;
    // each cell frays at the edge and thins out in its own way, and a milky film holds them together
    float cut = 0.40 - 0.58 * bank,
          k = smoothstep(cut, cut + 0.60, a.r + (n.a - 0.5) * 0.45 + fray * 0.55) * smoothstep(0.0, 0.7, bank) +
      bank * (0.12 + 0.34 * bank) * (1.0 + 1.6 * fray);
    k = clamp(k, 0.0, 1.0) * smoothstep(0.03, 0.17, y);
    float shade = clamp(0.72 + (a.r - b) * 0.7 + fray * 0.35 - k * bank * 0.30, 0.12, 1.3),
          f = 0.55 + 0.45 * cs * cs + 1.1 * pow(max(cs, 0.0), 6.0) * (1.0 - 0.6 * k);
    c = mix(c, uMack.rgb * f * shade + uHighAmb.rgb, k * 0.78);
    cover = mix(cover, 1.0, k * 0.8);
  }
  // low cloud: two baked maps sliding with the wind while they cross-fade
  if (uClear.w > 0.0) {
    // the maps are coarse, so frayed edges and small billows are folded in here, laid out so that they look the same in every direction
    vec2 o = d.xz / (1.0 + y) + uDeck.yz / (uDeck.x * 2.0);
    vec4 n1 = texture2D(tSheet, o * 1.7), n2 = texture2D(tSheet, o * 4.7 + 0.31), n3 = texture2D(tSheet, o * 13.0 + 0.6);
    vec2 w = n1.ba - 0.5 + (n2.ba - 0.5) * 0.55 + (n3.ba - 0.5) * 0.34 * uLowAmb.w, e = d.xz + w * uDeck.w * min(1.0, y * 4.0);
    vec4 a = cloudMap(tCloudA, skyUV(normalize(vec3(e + uShift.xy * y, y).xzy))),
         b = cloudMap(tCloudB, skyUV(normalize(vec3(e + uShift.zw * y, y).xzy)));
    vec2 la = a.rg * a.rg, lb = b.rg * b.rg;
    vec3 q = mix(uLitA.rgb * la.r * 4.0 + uLowAmb.rgb * la.g, uLitB.rgb * lb.r * 4.0 + uLowAmb.rgb * lb.g, uSun.w);
    vec2 m = mix(a.ba, b.ba, uSun.w);
    // they blur every outline as well: firm it up around the heaps, light and cover together
    float firm = mix(m.y, smoothstep(0.1, 0.72, m.y + (n3.b - 0.5) * 2.4 * m.y * (1.0 - m.y)), uLowAmb.w);
    q *= firm / max(m.y, 0.01);
    m.y = firm;
    q *= 1.0 + ((n1.b - 0.5) * 0.35 + (n2.b - 0.5) * 0.45) * smoothstep(0.03, 0.2, y);
    float relief = 1.0;
    if (uGain.y > 0.01) {
      vec2 p = d.xz * shell(y, uDeck.x) + uDeck.yz;
      float roll = texture2D(tSheet, p / 17000.0 + 0.2).a, rag = texture2D(tSheet, p / 5200.0 + 0.6).b,
            bit = texture2D(tSheet, p.yx / 1900.0).b;
      // a soft bright ceiling, unless there is thunder about
      float lump = 1.5 * (roll - 0.42) + 1.1 * (rag - 0.5) + 0.5 * (bit - 0.5) * smoothstep(0.1, 0.4, y);
      relief = mix(1.0, pow(clamp(mix(0.88 + 0.4 * lump, 0.58 + lump, uVeil.y), 0.34, 1.5), 1.0 + 0.5 * uVeil.y), uGain.y * smoothstep(0.03, 0.2, y));
      relief *= 1.0 - 0.52 * uVeil.y * smoothstep(0.0, 0.42, y);
      q *= relief;
    }
    if (uVeil.z > 0.0)
      q *= mix(vec3(1.0), vec3(0.40, 0.47, 0.54),
        uVeil.z * smoothstep(0.0, 0.8, -cs)); // the back of a departing shower, against which the bow stands out
    vec3 tr = pow(vec3(max(1.0 - m.x, 0.004)), uClear.rgb);
    vec3 bolt = uFlash.w * vec3(0.75, 0.82, 1.0) * (0.15 + 1.6 * pow(max(dot(d, uFlash.xyz), 0.0), 5.0));
    q += bolt * m.y;
    c = c * (1.0 - m.y) + q * tr + air * (1.0 - tr) * m.y;
    cover = mix(cover, 1.0, m.y);
    float gap = uGain.y * uGain.y * (1.0 - m.y);
    c = mix(c, uLowAmb.rgb * 0.8 * relief + bolt, gap);
    cover = mix(cover, 1.0, gap); // a closed lid has no holes
  }
  // the shower that has just gone by still trails its rain opposite the sun: a slate curtain for the rainbow to stand against
  if (uVeil.z > 0.0) {
    float streak = textureLod(tSheet, vec2(atan(d.x, d.z) * 1.90985932, y * 0.3 + 0.2), 2.0).b;
    float k = uVeil.z * smoothstep(0.1, 0.8, -dot(h, s)) * smoothstep(0.66, 0.10, y + (streak - 0.5) * 0.5) * (0.5 + 0.6 * streak);
    c = mix(c, uLowAmb.rgb * vec3(0.50, 0.59, 0.67), k);
    cover = mix(cover, 1.0, k);
  }
  // only the mist, rain and snow in the valley: its ordinary haze is part of the air above
  vec2 k = vec2(uFogH.x, 0.42), up = y * k,
       od = exp(-k * max(cameraPosition.y - vec2(uFogH.y, 0.0), 0.0)) * (1.0 - exp(-min(up * 6000.0, 40.0))) / max(up, vec2(1e-4));
  float f = max(uVeil.w, 1.0 - exp(-od.x * uVeil.x - od.y * uFogH.w * 0.020));
  c = mix(c, uFogCol.rgb + uFogSun.rgb * pow(g, uFogSun.w), f);
  gl_FragColor = vec4(c, max(cover, f * 0.35));
}`
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 900;
  mesh.layers.enable(1);
  G.scene.add(mesh);
  return { mesh, u: own };
}
