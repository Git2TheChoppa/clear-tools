// What lies beyond the map: forested foothills, higher hills behind them, and granite peaks with snow in the gullies, all the way round.
// One polar mesh whose rows follow the crest lines, its fine relief baked into a texture, and a few thousand one-triangle spruces on the nearer ridges.
import * as THREE from 'three';
import { RNG, clamp, lerp, smooth, noise2, fbm2 } from '../../core/math.js';
import { globalUniforms, GLSL_GLOBALS, GLSL_SHARED, GLSL_FOG } from '../../render/globals.js';
import { GLSL_PALETTE } from '../palette.js';
import { noiseTexture } from '../../render/noisetex.js';
import { GLSL_HEIGHT } from './maps.js';
import { createPass } from './pass.js';

const TAU = Math.PI * 2, HMAX = 1000;
/** Row plan per ridge: how far from the last dip to the crest (0..1). */
const ROWS = [[0, 0.22, 0.45, 0.66, 0.83, 0.94, 1], [0, 0.4, 0.65, 0.84, 0.95, 1], [0, 0.3, 0.5, 0.66, 0.79, 0.89, 0.96, 1]];
/** Valleys that lead out of the map: the river in and out, the road both ways. */
const GAPS = [[345, -520, 0.55], [-335, 520, 0.6], [520, 30, 0.45], [-520, 250, 0.45]].map(([x, z, k]) => [Math.atan2(z, x), k]);

const FAR_GLSL = /* glsl */`
uniform highp sampler2D tRows; uniform vec2 uRows;
float fh(vec2 p){ uvec2 q = uvec2(ivec2(p) + 20000) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; return float(n >> 8) / 16777215.0; }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(fh(i), fh(i + vec2(1,0)), u.x), mix(fh(i + vec2(0,1)), fh(i + vec2(1,1)), u.x), u.y); }
float soft(vec2 p, int o){ float a = 0.5, s = 0.0; for (int i = 0; i < o; i++) { s += a * fn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.1; a *= 0.5; } return s; }
float sharp(vec2 p){ float a = 0.55, s = 0.0, w = 1.0; for (int i = 0; i < 6; i++) { float n = 1.0 - abs(fn(p) * 2.0 - 1.0); n = pow(n, 1.5) * w; w = clamp(n * 1.5, 0.0, 1.0); s += a * n; p = mat2(1.62, 1.18, -1.18, 1.62) * p + 3.7; a *= 0.48; } return s; }
// radius, height of the land in general, how alpine it is, share of the map's own edge height
vec4 plan(float u, float v){ float x = u * uRows.x, y = v * (uRows.y - 1.0); ivec2 i = ivec2(floor(x), min(floor(y), uRows.y - 2.0)); vec2 f = vec2(fract(x), y - float(i.y)); int W = int(uRows.x), a = i.x % W, b = (i.x + 1) % W; return mix(mix(texelFetch(tRows, ivec2(a, i.y), 0), texelFetch(tRows, ivec2(b, i.y), 0), f.x), mix(texelFetch(tRows, ivec2(a, i.y + 1), 0), texelFetch(tRows, ivec2(b, i.y + 1), 0), f.x), f.y); }
float rise(vec2 p, vec4 k){ vec2 q = p + 150.0 * (vec2(soft(p / 460.0, 3), soft(p / 460.0 + 9.0, 3)) - 0.44); float hill = 0.66 + 0.70 * (soft(q / 330.0, 4) - 0.12), peak = 0.50 + 0.80 * sharp(q / 1150.0); float h = k.y * mix(hill, peak, k.z) + (soft(q / 70.0, 3) - 0.44) * mix(16.0, 30.0, k.z); return mix(h, groundLin(clamp(p, vec2(-518.0), vec2(518.0))) - 0.6, k.w); }
vec2 polar(float u, float r){ float a = u * 6.2831853; return vec2(cos(a), sin(a)) * r; }
`;
/** Height of texel i, row j, packed into two bytes. */
const HEIGHT_FRAG = /* glsl */`varying vec2 vUv; ${GLSL_HEIGHT}${FAR_GLSL} uniform vec2 uSize; void main(){ vec2 i = floor(gl_FragCoord.xy) / vec2(uSize.x, uSize.y - 1.0); vec4 k = plan(i.x, i.y); float h = clamp(rise(polar(i.x, k.x), k) / ${HMAX.toFixed(1)}, 0.0, 0.99999) * 255.0; gl_FragColor = vec4(floor(h) / 255.0, fract(h), 0.0, 1.0); }`;
/** From those heights: normal xz, hollowness (snow gathers there, light does not), fine texture. */
const RELIEF_FRAG = /* glsl */`varying vec2 vUv; ${FAR_GLSL.replace(/float rise[^]*?\n/, '')} uniform sampler2D tPack; uniform vec2 uSize;
vec3 at(ivec2 i, out vec4 k){ ivec2 S = ivec2(uSize); vec2 uv = vec2(i) / vec2(uSize.x, uSize.y - 1.0); k = plan(fract(uv.x + 1.0), clamp(uv.y, 0.0, 1.0)); vec2 p = polar(uv.x, k.x), h = texelFetch(tPack, ivec2((i.x + S.x) % S.x, clamp(i.y, 0, S.y - 1)), 0).rg; return vec3(p.x, (h.r + h.g / 255.0) * ${HMAX.toFixed(1)}, p.y); }
void main(){ ivec2 i = ivec2(gl_FragCoord.xy); vec4 k, j; vec3 c = at(i, k), l = at(i - ivec2(1, 0), j), r = at(i + ivec2(1, 0), j), d = at(i - ivec2(0, 1), j), u = at(i + ivec2(0, 1), j), l2 = at(i - ivec2(4, 0), j), r2 = at(i + ivec2(4, 0), j);
  vec3 n = normalize(cross(u - d, r - l)); n *= sign(n.y); float bowl = clamp(0.5 + (l2.y + r2.y - 2.0 * c.y) / length(r2 - l2) * 0.9, 0.0, 1.0); gl_FragColor = vec4(n.xz * 0.5 + 0.5, bowl, soft(c.xz / mix(9.0, 26.0, k.z), 4)); }`;

const LAND_FRAG = GLSL_GLOBALS + GLSL_SHARED + GLSL_FOG + GLSL_PALETTE + /* glsl */`
uniform sampler2D tRelief, tNoise; varying vec2 vMap; varying vec3 vWp; varying float vAlpine;
void main(){
  vec4 r = texture2D(tRelief, vMap); vec2 q = r.rg * 2.0 - 1.0; vec3 N = normalize(vec3(q.x, sqrt(max(0.02, 1.0 - dot(q, q))), q.y)); float alt = vWp.y, bowl = r.b * 2.0 - 1.0, steep = 1.0 - N.y; vec4 n = texture2D(tNoise, vWp.xz * 0.0021), m = texture2D(tNoise, vWp.xz * 0.013);
  float trees = smoothstep(340.0, 220.0, alt + (n.r - 0.5) * 190.0 + steep * 170.0 - bowl * 50.0) * smoothstep(0.62, 0.42, steep + (m.r - 0.5) * 0.25), gold = smoothstep(0.50, 0.66, n.r * 0.6 + m.r * 0.5) * smoothstep(230.0, 60.0, alt);
  vec3 wood = mix(palSpruce(), mix(palBirch(), palBirchAlt(), m.a * 0.5) * 0.55, gold * 0.85) * (0.45 + 1.0 * r.a), rock = vec3(0.215, 0.205, 0.195) * (0.55 + 0.75 * r.a) * mix(0.8, 1.15, m.r), heath = palGrassBase() * 0.9; vec3 c = mix(mix(rock, heath, smoothstep(0.34, 0.12, steep) * smoothstep(520.0, 300.0, alt)), wood, trees);
  float line = 700.0 * uSeason.w + 470.0 * uSeason.x + 300.0 * uSeason.z - 200.0 * uWeather.x, snow = smoothstep(-40.0, 90.0, alt - line + bowl * 210.0 - N.z * 60.0 + (m.r - 0.5) * 120.0) * smoothstep(0.72, 0.40, steep - bowl * 0.12); snow = max(snow, uWeather.x * smoothstep(0.75, 0.45, steep)) * mix(1.0, 0.55, trees); c = mix(c, vec3(0.80, 0.83, 0.88), snow);
  float ao = clamp(0.80 - bowl * 0.45, 0.25, 1.0); vec3 col = c * (ambientLit(N) * ao + sunLit(N, smoothstep(-0.05, 0.25, 0.4 - bowl))); gl_FragColor = vec4(applyFog(col, vWp), 1.0);
}`;
const LAND_VERT = 'attribute vec2 uv2; attribute float alpine; varying vec2 vMap; varying vec3 vWp; varying float vAlpine; void main(){ vMap = uv2; vWp = position; vAlpine = alpine; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
const TREE_VERT = /* glsl */`attribute vec4 iTree; attribute vec2 iKind; varying vec3 vWp, vN; varying float vH, vGold, vShade;
void main(){ vec2 f = -normalize(iTree.xz); vec3 side = vec3(-f.y, 0.0, f.x); vWp = iTree.xyz + side * position.x * iTree.w * 0.21 + vec3(0.0, position.y * iTree.w - 1.5, 0.0); vH = position.y; vGold = iKind.y; vShade = iKind.x; vN = normalize(vec3(f.x, 0.75, f.y) + side * position.x * 0.9); gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0); }`;
const TREE_FRAG = GLSL_GLOBALS + GLSL_SHARED + GLSL_FOG + GLSL_PALETTE + /* glsl */`varying vec3 vWp, vN; varying float vH, vGold, vShade;
void main(){ vec3 c = mix(palSpruce(), palBirch() * 0.7, vGold) * vShade; c = mix(c, vec3(0.80, 0.83, 0.88), uWeather.x * 0.45 * smoothstep(0.2, 0.9, vH)); vec3 N = normalize(vN); vec3 col = c * (ambientLit(N) + sunLit(N, 1.0)) * mix(0.35, 1.15, vH); gl_FragColor = vec4(applyFog(col, vWp), 1.0); }`;

export function createHorizon(G, maps, { segs, trees, relief }) {
  const pass = createPass(G.renderer), group = new THREE.Group();
  // ---- plan: where each ridge runs and how high it is ----
  const plan = []; ROWS.forEach((r, i) => r.forEach((t) => { if (i && t === 0) return; plan.push([i, t]); })); const rows = plan.length, data = new Float32Array(segs * rows * 4), wave = (a, f, s) => fbm2(Math.cos(a) * f + s, Math.sin(a) * f - s, 4);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * TAU, c = Math.cos(a), s = Math.sin(a), edge = 517 / Math.max(Math.abs(c), Math.abs(s)); let gap = 0; for (const [ga, k] of GAPS) { let d = Math.abs(a - ga) % TAU; if (d > Math.PI) d = TAU - d; gap = Math.max(gap, k * (1 - smooth(0.05, 0.42, d))); }
    const crest = [Math.max(edge + 130, 880 + 200 * wave(a, 1.7, 3)), 1480 + 330 * wave(a, 1.5, 11), 2380 + 300 * wave(a, 1.3, 23)], top = [205 * (1 + 0.55 * wave(a, 2.6, 31)) * (1 - gap), 350 * (1 + 0.5 * wave(a, 2.2, 41)) * (1 - gap * 0.55), 690 * (1 + 0.42 * wave(a, 2.4, 53))], dip = [0, 95, 190];
    plan.forEach(([k, t], j) => { const r0 = k ? crest[k - 1] : edge, h0 = k ? top[k - 1] : 60, o = (j * segs + i) * 4; const sag = k ? Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t) : 0; data[o] = lerp(r0, crest[k], t); data[o + 1] = k ? lerp(lerp(h0, dip[k], smooth(0, 0.3, t)), top[k], smooth(0.12, 1.02, t)) - sag * 10 : lerp(h0, top[0], smooth(0, 1, t)); data[o + 2] = clamp(k === 2 ? smooth(0.1, 0.5, t) : k === 1 ? 0.35 * t : 0.1 * t); data[o + 3] = k ? 0 : 1 - smooth(0, 0.75, t); });
  }
  const tRows = new THREE.DataTexture(data, segs, rows, THREE.RGBAFormat, THREE.FloatType); tRows.needsUpdate = true; const base = { tHeight: { value: maps.height }, tRows: { value: tRows }, uRows: { value: new THREE.Vector2(segs, rows) } };
  // ---- heights for the mesh, read back once ----
  const ht = new THREE.WebGLRenderTarget(segs, rows, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), hm = pass.material(HEIGHT_FRAG, { ...base, uSize: { value: new THREE.Vector2(segs, rows) } }), px = new Uint8Array(segs * rows * 4); pass.draw(hm, ht); G.renderer.readRenderTargetPixels(ht, 0, 0, segs, rows, px); ht.dispose(); hm.dispose();
  const radius = (i, j) => data[(j * segs + (i % segs)) * 4], height = (i, j) => { const o = (j * segs + (i % segs)) * 4; return ((px[o] + px[o + 1] / 255) / 255) * HMAX; };
  // ---- relief ---- painted again if the graphics context was lost
  const RH = (rows - 1) * 7 + 1, size = hm.uniforms.uSize, rt = new THREE.WebGLRenderTarget(relief, RH, { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  const carve = () => { const pack = new THREE.WebGLRenderTarget(relief, RH, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), rm = pass.material(RELIEF_FRAG, { ...base, uSize: size, tPack: { value: pack.texture } }); size.value.set(relief, RH); pass.draw(hm, pack); pass.draw(rm, rt); hm.dispose(); rm.dispose(); pack.dispose(); tRows.dispose(); }; carve(); G.events.on('context:restored', carve);
  // ---- mesh ---- one row more than the plan: an apron that hangs from the inner edge into the ground, because the straight pieces of that edge bridge the river gaps and one could see beneath them
  const w = segs + 1, all = w * (rows + 1), pos = new Float32Array(all * 3), uv = new Float32Array(all * 2), alp = new Float32Array(all), idx = new Uint32Array(segs * rows * 6); let q = 0;
  for (let l = 0; l <= rows; l++) for (let i = 0; i < w; i++) { const j = l % rows, k = l * w + i, a = (i / segs) * TAU, r = radius(i, j); pos[k * 3] = Math.cos(a) * r; pos[k * 3 + 1] = l < rows ? height(i, j) : -12; pos[k * 3 + 2] = Math.sin(a) * r; uv[k * 2] = i / segs; uv[k * 2 + 1] = j / (rows - 1); alp[k] = data[(j * segs + (i % segs)) * 4 + 2]; }
  for (let l = 0; l < rows; l++) for (let i = 0; i < segs; i++) { const a = ((l + rows) % (rows + 1)) * w + i, b = a + 1, c = l * w + i, d = c + 1; idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = c; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv2', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('alpine', new THREE.BufferAttribute(alp, 1)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const land = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...globalUniforms(G), tRelief: { value: rt.texture }, tNoise: { value: noiseTexture(G) } }, vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, side: THREE.DoubleSide, toneMapped: false })); land.frustumCulled = false; land.renderOrder = 40; group.add(land);
  // ---- trees: thick on the first slope, a toothed line along the second crest ----
  const R = new RNG('far trees'), tree = new Float32Array(trees * 4), kind = new Float32Array(trees * 2), c1 = ROWS[0].length - 1, c2 = c1 + ROWS[1].length - 1; let n = 0;
  for (let tries = 0; n < trees && tries < trees * 4; tries++) {
    const far = R.next() < 0.3, i = R.next() * segs, i0 = Math.floor(i), fi = i - i0, v = far ? c2 - Math.pow(R.next(), 2) * 0.7 : R.next() < 0.3 ? c1 - R.next() * 0.25 : 1 + Math.sqrt(R.next()) * (c1 - 1), j0 = Math.min(rows - 2, Math.floor(v)), fj = v - j0, mixAt = (f) => lerp(lerp(f(i0, j0), f(i0 + 1, j0), fi), lerp(f(i0, j0 + 1), f(i0 + 1, j0 + 1), fi), fj);
    const a = (i / segs) * TAU, r = mixAt(radius), y = mixAt(height), x = Math.cos(a) * r, z = Math.sin(a) * r, clump = noise2(x * 0.012, z * 0.012); if (clump < -0.25 || y > 330 || Math.max(Math.abs(x), Math.abs(z)) < 524) continue;
    tree[n * 4] = x; tree[n * 4 + 1] = y; tree[n * 4 + 2] = z; tree[n * 4 + 3] = R.range(10, 21) * (far ? 1.15 : 1); kind[n * 2] = R.range(0.6, 1.3); kind[n * 2 + 1] = y < 170 && noise2(x * 0.006 + 40, z * 0.006) + R.range(-0.15, 0.15) > 0.18 ? 1 : 0; n++;
  }
  const tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 0, 1, 0]), 3)); tg.setAttribute('iTree', new THREE.InstancedBufferAttribute(tree, 4)); tg.setAttribute('iKind', new THREE.InstancedBufferAttribute(kind, 2)); tg.instanceCount = n;
  const wood = new THREE.Mesh(tg, new THREE.ShaderMaterial({ uniforms: globalUniforms(G), vertexShader: TREE_VERT, fragmentShader: TREE_FRAG, side: THREE.DoubleSide, toneMapped: false })); wood.frustumCulled = false; wood.renderOrder = 39; group.add(wood);
  for (const m of [land, wood]) m.layers.enable(1); group.name = 'horizon'; G.scene.add(group);
  return {
    group,
    /** How high above the valley centre the far hills cut off light arriving from azimuth `a` (atan2(z, x)) at slope tan(elevation). */
    lightCut(a, tan) { const i = ((Math.round((a / TAU) * segs) % segs) + segs) % segs; let c = -1e4; for (let j = 2; j < rows; j++) c = Math.max(c, height(i, j) - radius(i, j) * tan); return c; },
    /** Elevation angle of the far skyline seen from the middle of the map. */
    skyline(a) { const i = ((Math.round((a / TAU) * segs) % segs) + segs) % segs; let e = 0; for (let j = 1; j < rows; j++) e = Math.max(e, Math.atan2(height(i, j) - 2, radius(i, j))); return e; },
    dispose() { group.removeFromParent(); geo.dispose(); tg.dispose(); land.material.dispose(); wood.material.dispose(); rt.dispose(); },
  };
}
