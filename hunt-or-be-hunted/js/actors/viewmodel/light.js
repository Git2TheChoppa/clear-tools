// Reflections and stray light for everything in the first-person rig, and for loot wherever it is drawn.
/** Expects uNoise to be declared before it. uEnvRot turns the renderer's world space into the real world (identity outside the rig). */
export const RIG_GLSL = /* glsl */`
  uniform mat3 uEnvRot; uniform vec4 uCoat, uGlow, uDisco;
  #ifdef RIG_BULBS
    uniform vec4 uBulb[9], uBulbCol[9];
  #endif
  #ifndef USE_FOG
    uniform vec4 uClock, uSunCol, uSkyAmb, uGndAmb, uFogCol;
  #endif
  // What a shiny surface mirrors in a world direction: ground, a treeline, haze, sky.
  vec3 rigEnv(vec3 d, float rough) {
    float s = 0.05 + rough * 0.75; vec3 sky = uSkyAmb.rgb * (uSkyAmb.w * 0.31831), gnd = uGndAmb.rgb * (uGndAmb.w * 0.31831);
    float top = 0.07 + 0.2 * texture2D(uNoise, vec2(atan(d.z, d.x) * 0.55, 0.3)).r; vec3 c = mix(uFogCol.rgb, sky * 1.15, smoothstep(0.0, 0.55, d.y)); c = mix(gnd, c, smoothstep(-s, s, d.y - 0.03));
    return mix(c, gnd * 0.55, smoothstep(top + s, top - s * 0.4, d.y) * smoothstep(-0.2 - s, 0.02, d.y) * (1.0 - rough) * 0.8);
  }
  // Light the sky dome cannot give: bounce between snout and antlers (uGlow.w), the glow of string lights, dots from the mirror ball
  // (of sunlight, and of the string lights if you wear both), and with RIG_BULBS pools of colour round a few of the bulbs and the phone.
  // uBulb: where in the view, uBulbCol: strength, first w = any lit.
  vec3 rigLight(vec3 p, vec3 n) {
    vec3 c = (uSkyAmb.rgb * uSkyAmb.w * 0.2 + uSunCol.rgb * uSunCol.w * 0.045) * uGlow.w + uGlow.rgb * (0.55 + 0.45 * n.y);
    if (uDisco.w > 0.0) {      // rows of dots, fewer towards the poles so that they all have the same size
      vec3 d = normalize(p - uDisco.xyz); float lat = asin(clamp(d.y, -0.999, 0.999)) * 8.0, row = floor(lat), n1 = max(3.0, floor(50.0 * cos((row + 0.5) / 8.0))), lon = (atan(d.z, d.x) + uClock.x * 0.14) * n1 / 6.2832; vec2 f = vec2(fract(lon), lat - row) - 0.5;
      float h = fract(sin(dot(vec2(mod(floor(lon), n1), row), vec2(12.9898, 78.233))) * 43758.5453); vec3 hue = 0.5 + 0.5 * cos(6.283 * (h + vec3(0.0, 0.33, 0.67)));
      c += (uSunCol.rgb * mix(vec3(1.0), hue, 0.3) * uDisco.w + hue * (uGlow.r + uGlow.g + uGlow.b) * 14.0) * smoothstep(0.3, 0.2, length(f)) * step(0.3, h) * smoothstep(0.0, 0.6, -dot(n, d));
    }
    #ifdef RIG_BULBS
      if (uBulbCol[0].w > 0.0) for (int i = 0; i < 9; i++) { vec3 d = uBulb[i].xyz - p; float q = dot(d, d); c += uBulbCol[i].rgb * max(0.12, dot(n, d) * inversesqrt(q + 1e-6)) / (q + 0.0018); }
    #endif
    return c;
  }
`;
