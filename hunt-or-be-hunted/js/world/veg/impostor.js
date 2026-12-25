// Trees too far away for geometry: photographs of our own models from eight sides, taken at load with normals so the sun can relight them.
// The same pictures, turned to face the sun, throw the shadows of every tree that is not right beside the camera.
import * as THREE from 'three';
import { GLSL_GLOBALS, GLSL_SHARED, GLSL_FOG, globalUniforms } from '../../render/globals.js';
import { GLSL_PALETTE } from '../palette.js';
import { GLSL_STORE, GLSL_PLANT_COLOUR, GLSL_LEAF_LIGHT, GLSL_DITHER, GLSL_NIGHT, quads, hillShade } from './material.js';
import { shadowOnly } from './batch.js';
import { paint } from './paint.js';
import { KIND } from './mesher.js';
import { BARK, BARK_MEAN } from './bark.js';
import { IMPOSTORS } from './trees.js';

const W = 2048, H = 512, TW = 64, TH = 128, VIEWS = 8, COLS = W / (TW * VIEWS);
/** Leaf kind and bark of each row, for the live colours. */
const LOOK = {
  spruce: [KIND.spruce, BARK.spruce], black: [KIND.black, BARK.spruce], pine: [KIND.pine, BARK.pine], birch: [KIND.birch, BARK.birch],
  aspen: [KIND.aspen, BARK.aspen], apple: [KIND.apple, BARK.grey], snag: [KIND.twig, BARK.dead], burnt: [KIND.cinder, BARK.char],
};

const GLSL_IMP = /* glsl */ `
uniform vec4 uImp[${IMPOSTORS}];
vec2 impUV(float v, float k, vec2 q) {
  return (vec2(mod(v, ${COLS}.0) * ${VIEWS}.0 + mod(k + 16.0, ${VIEWS}.0), floor(v / ${COLS}.0)) + q)
    * vec2(${TW / W}, ${TH / H});
}
`;
export class Impostors {
  /** lib = grown trees (see trees.js); tex = the same textures the near material uses; bare = see bake(). */
  constructor(G, lib, tex, bare) {
    this.G = G;
    this.res = G.quality.tier === 'low' ? 0.5 : 1;
    this.tA = { value: null };
    this.tB = { value: null };
    this.rows = [];
    for (const t of lib) if (!this.rows[t.imp]) this.rows[t.imp] = t;
    this.size = Array.from({ length: IMPOSTORS }, (_, i) => {
      const t = this.rows[i];
      return new THREE.Vector4(t.wide, t.tall, ...LOOK[t.species]);
    });
    // ---- the photo studio: one instance per (tree, view), each laid into its own frame ----
    const n = this.rows.length * VIEWS, shot = new Float32Array(n * 4), max = Math.max(...this.rows.map((t) => t.lod[1].n));
    this.rows.forEach((t, v) => {
      for (let k = 0; k < VIEWS; k++) shot.set([t.lod[1].off, t.lod[1].n, v, k], (v * VIEWS + k) * 4);
    });
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(quads(max));
    g.setDrawRange(0, max * 6);
    g.setAttribute('iShot', new THREE.InstancedBufferAttribute(shot, 4));
    g.instanceCount = n;
    this.studio = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        toneMapped: false,
        blending: THREE.NoBlending,
        uniforms: {
          uStore: tex.store,
          uLeafA: tex.leafA,
          uLeafB: tex.leafB,
          uBark: tex.bark,
          uBarkMean: { value: BARK_MEAN.map((c) => new THREE.Vector3(...c)) },
          uImp: { value: this.size },
          uBare: { value: 0 },
        },
        vertexShader: /* glsl */ `in vec4 iShot; out vec4 vTex; out vec3 vN; flat out float vKind; ${GLSL_IMP}${GLSL_STORE}
      void main() {
        gl_Position = vec4(2.0);
        if (float(gl_VertexID >> 2) >= iShot.y) return;
        vec4 a, b; corner(iShot.x, a, b); float f = iShot.w * ${((Math.PI * 2) / VIEWS).toFixed(6)};
        vec3 c = vec3(sin(f), 0.0, cos(f)), r = vec3(cos(f), 0.0, -sin(f)), n = octN(un12(b.x)); vec4 I = uImp[int(iShot.z)];
        vN = vec3(dot(n, r), n.y, dot(n, c)); vKind = b.w;
        vTex = vec4(un12(a.w) * (b.w < 7.5 ? vec2(8.0, 32.0) : vec2(1.0)), un8(b.y).xy);
        vec2 q = clamp(vec2(dot(a.xyz, r) / I.x * 0.5 + 0.5, a.y / I.y), 0.0, 1.0);
        gl_Position = vec4(impUV(iShot.z, iShot.w, q) * 2.0 - 1.0, -dot(a.xyz, c) / 12.0, 1.0);
      }`,
        fragmentShader: /* glsl */ `precision mediump sampler2DArray; uniform sampler2D uLeafA, uLeafB; uniform sampler2DArray uBark; uniform vec3 uBarkMean[8];
uniform float uBare; in vec4 vTex; in vec3 vN; flat in float vKind; layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
      void main(){ float lum, mask, rnd = vTex.w, pad = 0.0, ao = vTex.z, thin = 1.0; vec3 n = normalize(vN);
        if (vKind > 15.5) {
          vec4 t = texture(uLeafA, vTex.xy, -1.5); t.rgb /= max(t.a, 0.02);
          if (t.a < 0.4) discard;
          thin = uBare > 0.5 && t.g > 0.4 && vKind > 18.5 && vKind < 21.5 ? 0.24 : 1.0; vec4 nb = texture(uLeafB, vTex.xy, -1.0);
          lum = t.r; mask = t.g; rnd = mix(t.b, rnd, 0.4); pad = nb.a; ao *= mix(0.7, 1.0, smoothstep(0.1, 0.62, t.r));
        }
        else {
          vec3 c = texture(uBark, vec3(vTex.xy, min(floor(vKind + 0.5), 7.0))).rgb;
          lum = clamp(dot(c * c, vec3(0.33)) / max(dot(uBarkMean[int(min(vKind, 7.0) + 0.5)], vec3(0.33)), 0.01) * 0.5, 0.0, 1.0);
          mask = 0.0; rnd = 0.0;
          if (vKind > 8.5) { lum = 0.6; mask = 1.0; rnd = 1.0; }
          if (dot(n, vec3(0.0, 0.0, 1.0)) < 0.0) n = -n;
          pad = smoothstep(0.5, 0.9, n.y);
        }
        if (thin < 1.0) { lum = 0.45; mask = pad = 0.0; }
        oA = vec4(lum, mask, rnd, 1.0) * thin; oB = vec4(n.xy * 0.5 + 0.5, ao, pad) * thin;
      }`,
      }),
    );
    this.studio.frustumCulled = false;
    this.bake(bare);
    // ---- the crowd ----
    const hills = hillShade(), shared = { uImp: { value: this.size }, tA: this.tA, tB: this.tB, uVegCam: tex.uVegCam };
    this.far = new THREE.Vector4();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...globalUniforms(G),
        ...shared,
        ...hills.uniforms,
        uFar: { value: this.far },
        uBarkMean: { value: BARK_MEAN.map((c) => new THREE.Vector3(...c)) },
      },
      side: THREE.DoubleSide,
      alphaToCoverage: G.quality.msaa > 0,
      toneMapped: false,
      vertexShader: /* glsl */ `${GLSL_GLOBALS}${GLSL_SHARED}${GLSL_PALETTE}${GLSL_PLANT_COLOUR}${GLSL_IMP} uniform vec4 uVegCam, uFar;
${GLSL_NIGHT} uniform vec3 uBarkMean[8]; attribute vec4 iA, iB, iC, iD; varying vec4 vColA, vColB, vColW, vWP; varying vec2 vQ;
flat varying vec2 vSun; flat varying vec3 vR, vC, vView;
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vec2 to = uVegCam.xz - iA.xz; float dist = length(to);
        if (iC.x < 0.5 || dist < uFar.x || dist > uFar.w) return;
        vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); vec4 I = uImp[int(iB.w + 0.5)]; float seed = fract(iB.z);
        vC = normalize(vec3(to.x, 0.0, to.y)); vR = vec3(vC.z, 0.0, -vC.x);
        vView = vec3(iB.w, (atan(vC.x, vC.z) - iA.w) / ${((Math.PI * 2) / VIEWS).toFixed(6)},
          min(smoothstep(uFar.x, uFar.y, dist), 1.0 - smoothstep(uFar.z, uFar.w, dist)));
        float y = q.y * I.y * iB.y; vec3 wp = iA.xyz + vR * (q.x - 0.5) * 2.0 * I.x * iB.x + vec3(0.0, y, 0.0);
        vec2 g = windSway(vec3(iA.x, 0.0, iA.z)); wp.xz += g * pow(y * 0.0625, 1.6) * 0.32; vQ = q; vWP = vec4(wp, y);
        vec4 pr; vec3 a, b, w, x; plantColour(I.z, seed, iA.xz, a, b, w, x, pr); a = nightEye(a); b = nightEye(b);
        float tone = mix(0.78, 1.2, fract(seed * 7.7)); vColA = vec4(a * tone, pr.x); vColB = vec4(b * tone, pr.y);
        vColW = vec4(uBarkMean[int(I.w + 0.5)], pr.w);
        vSun = iD.yz; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`,
      fragmentShader: /* glsl */ `${GLSL_GLOBALS}${GLSL_SHARED}${GLSL_FOG}${GLSL_LEAF_LIGHT}${GLSL_DITHER}${GLSL_IMP} uniform sampler2D tA, tB;
varying vec4 vColA, vColB, vColW, vWP; varying vec2 vQ; flat varying vec2 vSun; flat varying vec3 vR, vC, vView; ${hills.glsl}
      void main() {
        float k = floor(vView.y + 0.5 + (ign(gl_FragCoord.xy + 17.0) - 0.5) * 0.2);
        vec2 uv = impUV(vView.x, k, clamp(vQ, 0.012, 0.988));
        vec2 px = vQ * vec2(${TW * this.res}.0, ${TH * this.res}.0), dx = dFdx(px), dy = dFdy(px);
        float mip = clamp(0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-4)), 0.0, 4.0);
        vec4 a = textureLod(tA, uv, mip), n = textureLod(tB, uv, max(mip - 1.0, 0.0));
        // shrunk pictures lose the thin trunk first and round off the crown: keep the one, fray the other
        float bark = 1.0 - smoothstep(0.1, 0.45, a.g / max(a.a, 0.03)), al = a.a * (1.0 + mip * mix(0.3, 1.2, bark)), snow = uWeather.x;
        al += (grit(uv * vec2(textureSize(tA, 0)), mip) - 0.5) * 0.45 * min(mip * 0.6, 1.0) * (1.0 - bark) * step(0.05, a.a);
#ifdef ALPHA_TO_COVERAGE
        al = max(smoothstep(0.38, 0.38 + fwidth(al), al), al * uSeason.y); if (al <= 0.02) discard;
#else
        if (al < 0.4 && al * uSeason.y <= grit(uv * vec2(textureSize(tA, 0)), mip)) discard; al = 1.0;
#endif
        float ia = 1.0 / max(a.a, 0.03); a.rgb *= ia;
        if (a.g > 0.5 && fract(a.b * 5.3) * 0.998 + 0.001 > vView.z) discard;
        n *= ia; n.b = leafAO(n.b); vec2 nx = n.rg * 2.0 - 1.0;
        vec3 N = normalize(vR * nx.x + vec3(0.0, nx.y, 0.0) + vC * sqrt(max(0.05, 1.0 - dot(nx, nx))));
        float leaf = smoothstep(0.2, 0.8, a.g),
          pad = smoothstep(0.5 - 0.35 * snow, 0.9 - 0.4 * snow, n.a) * smoothstep(0.1, 0.7, snow) * mix(1.0, vColW.a, leaf);
        vec3 col = mix(vColW.rgb, mix(vColA.rgb, vColB.rgb, a.b), leaf) * a.r * 2.0 * mix(1.0, 0.55, step(a.a, 0.34)),
          thr = col * vec3(1.65, 1.5, 1.12) * vColA.a * leaf * (1.0 - pad);
        col = mix(col, vec3(0.8, 0.84, 0.9), pad); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), pad * 0.5));
        float y = vWP.w, hill = hillLight(vWP.xyz), sun = hill * mix(0.14, 1.0, smoothstep(vSun.x - 3.5, vSun.x + 2.5, y)),
          amb = n.b * (1.0 - 0.26 * vSun.y * smoothstep(11.0, 0.0, y));
        vec3 V = normalize(cameraPosition - vWP.xyz), S = uSunCol.rgb * uSunCol.w * hill;
        vec3 o = leafLight(col, thr, mix(0.15, vColB.a, leaf), n.b, N, V, uSunDir.xyz, uSunCol.rgb * uSunCol.w * sun, S)
          + (col + thr * 0.3) * mix(ambientLit(N), leafSky(ambientLit(N) * 3.14159, hill) * 0.31831, leaf) * amb;
        gl_FragColor = vec4(applyFog(o, vWP.xyz), al);
      }`,
    });
    this.ghost = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaTest: 0.4 });
    // ---- their shadows ---- a card square to the sun: exact for the trunk, close enough for the crown
    this.shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, alphaTest: 0.4 });
    this.shadow.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, globalUniforms(G));
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${GLSL_GLOBALS}${GLSL_IMP} attribute vec4 iA, iB; varying vec2 vUvI;`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); vec4 I = uImp[int(iB.w + 0.5)];
vec3 L = uSunDir.xyz, R = normalize(vec3(L.z, 0.0, -L.x) + vec3(1e-5, 0.0, 0.0)), U = cross(L, R);
float c = max(U.y, 0.0), wide = I.x * iB.x, tall = I.y * iB.y;
        float k = floor((atan(L.x, L.z) - iA.w) / ${((Math.PI * 2) / VIEWS).toFixed(6)} + 0.5);
        vUvI = impUV(iB.w, k, clamp(q, 0.012, 0.988));
        vec3 transformed = iA.xyz + R * (q.x - 0.5) * 2.0 * wide + U * (q.y * (tall * c + wide * 0.7 * L.y)) - L * wide * 0.3;`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tA; varying vec2 vUvI;')
        .replace('#include <map_fragment>', 'diffuseColor.a = texture2D(tA, vUvI).a * 1.15;');
    };
    this.shadow.customProgramCacheKey = () => 'vegSun';
  }
  /** Take the pictures (again). bare = broadleaf trees without their leaves. */
  bake(bare) {
    const r = this.G.renderer, w = W * this.res, h = H * this.res;
    this.bare = bare;
    this.studio.material.uniforms.uBare.value = bare ? 1 : 0;
    this.pictures?.forEach((p) => p.dispose());
    this.pictures = paint(
      r,
      {
        w,
        h,
        samples: 4,
        out: [
          [w, h],
          [w / 2, h / 2],
        ],
      },
      (eye) => r.render(this.studio, eye),
    );
    this.tA.value = this.pictures[0].texture;
    this.tB.value = this.pictures[1].texture;
  }
  _cards(data, stride, names) {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(quads(1));
    g.setDrawRange(0, 6);
    names.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
    return g;
  }
  /** One card for every tree in the valley. The shader drops those near enough for geometry. */
  crowd(data, count) {
    const g = this._cards(data, 16, ['iA', 'iB', 'iC', 'iD']);
    g.instanceCount = count;
    const m = new THREE.Mesh(g, this.material);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.layers.enable(1);
    m.renderOrder = 3;
    m.onBeforeRender = (r, s, cam) => {
      const main = cam.layers.isEnabled(0), v = main ? this.near : 9;
      if (this.far.x !== v) {
        this.far.x = v;
        this.far.y = main ? this.nearEnd : 13;
      }
      this.material.uniformsNeedUpdate = true;
    };
    return m;
  }
  /** Sun-facing cards for a list of `max` trees, 8 floats each. */
  casters(max) {
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 8), 8, 1).setUsage(THREE.DynamicDrawUsage),
      m = shadowOnly(new THREE.Mesh(this._cards(data, 8, ['iA', 'iB']), this.ghost), this.shadow);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.data = data;
    m.max = max;
    return m;
  }
  setRange(near, nearEnd, far, farEnd) {
    this.near = near;
    this.nearEnd = nearEnd;
    this.far.set(near, nearEnd, far, farEnd);
  }
  dispose() {
    this.pictures.forEach((p) => p.dispose());
    this.studio.geometry.dispose();
    this.studio.material.dispose();
    this.material.dispose();
    this.shadow.dispose();
    this.ghost.dispose();
  }
}
