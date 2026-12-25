// Shadows of the sun and moon: hardware-filtered shadow maps, and the box of the world they cover.
// three reads its packed-colour shadow maps with point samples; here the depth buffer itself is sampled through a comparison sampler,
// which gives soft edges for a handful of taps. Applies to every directional light in the game. Spot lights keep three's own path.
import * as THREE from 'three';

const PCF = /* glsl */ `
#if NUM_DIR_LIGHT_SHADOWS > 0
float shadowTap(highp sampler2DShadow m, vec2 uv, vec3 p, vec2 slope) { return texture(m, vec3(uv, p.z + dot(uv - p.xy, slope))); }
float getShadow(highp sampler2DShadow m, vec2 size, float intensity, float bias, float radius, vec4 coord) {
  vec3 p = coord.xyz / coord.w;
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec2 e = abs(p.xy * 2.0 - 1.0);
  float edge = max(e.x, e.y);
  if (edge >= 1.0 || p.z >= 1.0) return 1.0;
  // tilt the comparison with the receiving surface, so wide filters neither speckle nor lift shadows off the feet that cast them
  float det = dx.x * dy.y - dx.y * dy.x;
  vec2 slope = abs(det) > 1e-12 ? vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.0);
  slope = clamp(slope, -2.0, 2.0);
  p.z += bias;
  vec2 c = p.xy * size, b = floor(c + 0.5), f = c + 0.5 - b, t = 1.0 / size;
  b = (b - 0.5) * t;
  float s;
  if (radius > 1.5) {
    vec2 w0 = 4.0 - 3.0 * f, w2 = 1.0 + 3.0 * f, o0 = ((3.0 - 2.0 * f) / w0 - 2.0) * t, o1 = ((3.0 + f) / 7.0) * t, o2 = (f / w2 + 2.0) * t;
    s = w0.x * w0.y * shadowTap(m, b + o0, p, slope) + 7.0 * w0.y * shadowTap(m, b + vec2(o1.x, o0.y), p, slope) +
      w2.x * w0.y * shadowTap(m, b + vec2(o2.x, o0.y), p, slope) + w0.x * 7.0 * shadowTap(m, b + vec2(o0.x, o1.y), p, slope) +
      49.0 * shadowTap(m, b + o1, p, slope) + w2.x * 7.0 * shadowTap(m, b + vec2(o2.x, o1.y), p, slope) +
      w0.x * w2.y * shadowTap(m, b + vec2(o0.x, o2.y), p, slope) + 7.0 * w2.y * shadowTap(m, b + vec2(o1.x, o2.y), p, slope) +
      w2.x * w2.y * shadowTap(m, b + o2, p, slope);
    s /= 144.0;
  } else {
    vec2 w0 = 3.0 - 2.0 * f, w1 = 1.0 + 2.0 * f, o0 = ((2.0 - f) / w0 - 1.0) * t, o1 = (f / w1 + 1.0) * t;
    s = (w0.x * w0.y * shadowTap(m, b + o0, p, slope) + w1.x * w0.y * shadowTap(m, b + vec2(o1.x, o0.y), p, slope) +
          w0.x * w1.y * shadowTap(m, b + vec2(o0.x, o1.y), p, slope) + w1.x * w1.y * shadowTap(m, b + o1, p, slope)) /
      16.0;
  }
  return mix(1.0, s, intensity * (1.0 - smoothstep(0.86, 1.0, edge)));
}
#endif
`;

/** Patch three once, before any lit material is compiled and before any light is made. */
export function installShadows(G) {
  const chunk = THREE.ShaderChunk,
    r = G.renderer;
  if (chunk.shadowmap_pars_fragment.includes('sampler2DShadow')) return;
  chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment
    .replace('uniform sampler2D directionalShadowMap', 'uniform highp sampler2DShadow directionalShadowMap')
    .replace('float texture2DCompare(', PCF + '\nfloat texture2DCompare(');
  // three binds `shadow.map.texture`: hand it a target whose `texture` turns out to be the depth buffer
  function build(size) {
    const depth = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const map = new THREE.WebGLRenderTarget(size.x, size.y, {
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: depth
    });
    const back = [r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel()];
    r.setRenderTarget(map);
    r.clear();
    r.setRenderTarget(...back);
    Object.defineProperty(map, 'texture', { get: () => depth });
    return map;
  }
  // Made on first use, because a missing map would leave the comparison sampler bound to an ordinary texture. Made anew after the
  // graphics context was lost, because three would restore such a disguised target wrongly.
  let life = 0;
  r.domElement.addEventListener('webglcontextrestored', () => life++);
  Object.defineProperty(Object.getPrototypeOf(new THREE.DirectionalLight().shadow), 'map', {
    configurable: true,
    get() {
      if (this.life !== life) this.made = null;
      this.life = life;
      return (this.made ??= build(this.mapSize));
    },
    set(v) {
      this.made = v;
    }
  });
}

export function resizeShadow(shadow, size) {
  if (shadow.mapSize.x === size) return;
  shadow.mapSize.set(size, size);
  shadow.made?.dispose();
  shadow.made = null;
}

const X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  C = new THREE.Vector3(),
  F = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
/** Lay the shadow box of radius R over the ground ahead of the camera, moving in whole texels so edges never crawl. L points to the light. */
export function fitShadow(G, light, L, camera, R) {
  const shadow = light.shadow,
    size = shadow.mapSize.x,
    flat = Math.sqrt(1 - L.y * L.y);
  camera.getWorldDirection(F);
  F.y = 0;
  if (F.lengthSq() < 1e-4) F.set(0, 0, -1);
  F.normalize();
  C.copy(camera.position).addScaledVector(F, R * 0.62);
  C.y = Math.max(G.terrain.heightAt(C.x, C.z), 0);
  X.crossVectors(UP, L).normalize();
  Y.crossVectors(L, X);
  // seen from a low sun the ground is a thin strip, so the box can be squeezed to it and spend its texels there
  const high = Math.min(R, R * L.y + 13 * flat),
    tx = (2 * R) / size,
    ty = (2 * high) / size,
    a = Math.round(C.dot(X) / tx) * tx,
    b = Math.round((C.dot(Y) + 5 * flat) / ty) * ty,
    c = C.dot(L);
  C.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(L, c);
  const D = R + 130,
    o = shadow.camera;
  light.target.position.copy(C);
  light.position.copy(C).addScaledVector(L, D);
  o.left = -R;
  o.right = R;
  o.top = high;
  o.bottom = -high;
  o.near = 1;
  o.far = D + R + 60;
  o.updateProjectionMatrix();
}
/** A plain box of radius R around wherever the light points. */
export function boxShadow(light, R) {
  const o = light.shadow.camera,
    d = light.position.distanceTo(light.target.position);
  o.left = o.bottom = -R;
  o.right = o.top = R;
  o.near = Math.max(0.1, d - 3 * R);
  o.far = d + 3 * R;
  o.updateProjectionMatrix();
}
