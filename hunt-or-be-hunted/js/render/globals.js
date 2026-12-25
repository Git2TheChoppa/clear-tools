// Shares G.u (vec4 Float32Arrays) with every built-in three material, and replaces three's fog with one valley-wide
// aerial-perspective function: height falloff + ground mist + warm in-scatter toward the sun.
// Custom ShaderMaterials: spread `...globalUniforms(G)` into uniforms, then use the same `#include <fog_*>` chunks with fog:true,
// or call `applyFog(rgb, worldPos)` yourself after including GLSL_GLOBALS + GLSL_FOG.
import * as THREE from 'three';

export const GLSL_GLOBALS = /* glsl */`
uniform vec4 uClock, uWind, uSunDir, uSunCol, uSkyAmb, uGndAmb, uFogCol, uFogSun, uFogH, uWeather, uSeason, uPlayerP, uLampP, uLampD, uLampQ, uLampE;
`;
export const GLSL_FOG = /* glsl */`
#ifndef HOBH_FOG
#define HOBH_FOG
// returns fog amount in w and fog colour in rgb for a world position
vec4 valleyFog(vec3 wp, vec3 cam) {
  vec3 d = wp - cam; float L = length(d); vec3 rd = d / max(L, 1e-4);
  float k = uFogH.x, y0 = uFogH.y;
  float a = exp(-k * max(cam.y - y0, -4.0)); float dy = rd.y * k;
  float integ = abs(dy) > 1e-4 ? a * (1.0 - exp(-clamp(L * dy, -40.0, 40.0))) / dy : a * L;
  float od = uFogCol.w * integ;
  // low mist hugging the ground, denser over the water
  float mk = 0.42, ma = exp(-mk * max(cam.y, 0.0)), md = rd.y * mk;
  od += uFogH.w * 0.020 * (abs(md) > 1e-4 ? ma * (1.0 - exp(-clamp(L * md, -40.0, 40.0))) / md : ma * L);
  float f = (1.0 - exp(-od)) * uFogH.z;
  float s = pow(max(dot(rd, uSunDir.xyz), 0.0), uFogSun.w);
  vec3 col = uFogCol.rgb + uFogSun.rgb * s;
  return vec4(col, clamp(f, 0.0, 1.0));
}
// What a headlamp or a camera flash adds to something already lit: its own colour is guessed from how bright it is in the light of the night.
float lampOn(vec4 p, vec4 d, vec3 wp) { vec3 v = wp - p.xyz; float r2 = dot(v, v) + 0.5; return p.w * smoothstep(d.w, mix(d.w, 1.0, 0.75), dot(v, d.xyz) * inversesqrt(r2)) / r2; }
vec3 lampLit(vec3 c, vec3 wp) {
  if (uLampP.w <= 0.0) return c;
  float e = lampOn(uLampP, uLampD, wp); if (uLampQ.w > 0.0) e += lampOn(uLampQ, uLampE, wp);
  vec3 under = (mix(uGndAmb.rgb * uGndAmb.w, uSkyAmb.rgb * uSkyAmb.w, 0.6) + uSunCol.rgb * uSunCol.w * 0.3) * 0.31831;
  return c + min(c / max(under, vec3(1e-4)), vec3(1.0)) * vec3(1.0, 0.9, 0.7) * e;
}
vec3 applyFog(vec3 c, vec3 wp) { vec4 f = valleyFog(wp, cameraPosition); return mix(lampLit(c, wp), f.rgb, f.a); }
#endif
`;
/** Noise, wind, snow and lighting helpers so grass, trees, props and fur all agree with each other. Needs GLSL_GLOBALS first. */
export const GLSL_SHARED = /* glsl */`
#ifndef HOBH_SHARED
#define HOBH_SHARED
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float vfbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6,1.2,-1.2,1.6) * p + 7.3; a *= 0.5; } return s; }
// Horizontal sway in metres for the tip of something flexible (multiply by a 0..1 height-squared mask and a stiffness).
vec2 windSway(vec3 wp){ float t = uClock.x, s = uWind.z; vec2 d = uWind.xy; float ph = dot(wp.xz, d) * 0.085 - t * 1.25; float g = (0.55 + 0.45 * sin(ph)) * (0.65 + 0.35 * sin(ph * 0.31 + wp.x * 0.017)); float fl = sin(t * 5.1 + wp.x * 1.7 + wp.z * 1.3) * 0.6 + sin(t * 7.7 + wp.z * 2.3) * 0.4; return (d * (g * (0.55 + 1.1 * uWind.w)) + vec2(-d.y, d.x) * fl * 0.16) * s; }
// 0..1 snow on a surface with world normal N. uWeather.x is cover.
float snowOn(vec3 N, vec3 wp){ float n = vnoise(wp.xz * 0.9) * 0.5 + vnoise(wp.xz * 5.0) * 0.25; return smoothstep(0.0, 0.35, uWeather.x * 1.35 - (1.0 - clamp(N.y, 0.0, 1.0)) * 1.25 - n * 0.35 * (1.0 - uWeather.x)); }
// Irradiance/PI from sky + ground for a world normal: multiply by albedo. Matches three's HemisphereLight.
vec3 ambientLit(vec3 N){ return mix(uGndAmb.rgb * uGndAmb.w, uSkyAmb.rgb * uSkyAmb.w, 0.5 * N.y + 0.5) * 0.31831; }
// Direct sun/PI for a world normal and a 0..1 shadow term. Matches three's DirectionalLight.
vec3 sunLit(vec3 N, float shadow){ return uSunCol.rgb * uSunCol.w * max(dot(N, uSunDir.xyz), 0.0) * shadow * 0.31831; }
#endif
`;
/** Uniform references for ShaderMaterial. Shared by reference: never replace, only mutate. */
export const globalUniforms = (G) => { const o = {}; for (const k in G.u) o[k] = G.u[k]; return o; };

export function installGlobals(G) {
  const C = THREE.ShaderChunk;
  for (const id in THREE.ShaderLib) { const u = THREE.ShaderLib[id].uniforms; if (u && u.fogColor) for (const k in G.u) u[k] = G.u[k]; }
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWP;\n#endif';
  C.fog_vertex = /* glsl */`#ifdef USE_FOG
    vec4 fogWP = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      fogWP = batchingMatrix * fogWP;
    #endif
    #ifdef USE_INSTANCING
      fogWP = instanceMatrix * fogWP;
    #endif
    vFogWP = (modelMatrix * fogWP).xyz;
  #endif`;
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor;\n varying vec3 vFogWP;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n' + GLSL_GLOBALS + GLSL_FOG + '\n#endif';
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogWP);\n#endif';
}
