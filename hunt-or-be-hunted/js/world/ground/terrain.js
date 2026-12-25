// The shape of the land: one instanced draw of square grid patches that double in size with distance. Every vertex slides onto the
// next coarser grid before its patch changes size, so there are no cracks and nothing pops.
import * as THREE from 'three';
import { WORLD } from '../layout.js';
import { GLSL_HEIGHT } from './maps.js';

const { half, res: N, cell } = WORLD, SPAN = half * 2;

/** Vertex shader pieces for any material that wants to stand on the patches. */
export const GLSL_PATCH = /* glsl */`
attribute vec4 iPatch; uniform vec3 uEye; uniform vec2 uMorph[12];
${GLSL_HEIGHT}
vec3 patchVertex(){
  vec2 g = position.xz, xz = iPatch.xy + g * iPatch.z, m = uMorph[int(iPatch.w)];
  xz -= fract(g * 0.5) * 2.0 * iPatch.z * clamp((length(vec3(xz - uEye.xz, uEye.y)) - m.x) * m.y, 0.0, 1.0);
  xz = min(xz, vec2(${half.toFixed(1)})); return vec3(xz.x, iPatch.z < 1.5 ? groundCR(xz) : groundLin(xz), xz.y);
}`;

function gridGeometry(n) {
  const w = n + 1, pos = new Float32Array(w * w * 3), idx = new Uint16Array(n * n * 6); let q = 0;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { pos[(j * w + i) * 3] = i; pos[(j * w + i) * 3 + 2] = j; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b; }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

/** Chooses its patches afresh for every camera that draws it. three calls update(camera) of an LOD at the start of each render, which is exactly the hook this needs. */
export class PatchField extends THREE.LOD {
  /** @param o {n cells per patch side, fine metres per cell up close, reach metres the finest patches cover, layer} */
  constructor(terrain, material, o) {
    super(); this.terrain = terrain; this.layers.set(o.layer || 0); this.eye = { value: new THREE.Vector3() }; this.morph = { value: Array.from({ length: 12 }, () => new THREE.Vector2(1e6, 1)) };
    this.mesh = new THREE.Mesh(undefined, material); this.mesh.frustumCulled = false; this.mesh.layers.set(o.layer || 0); this.add(this.mesh); this.frustum = new THREE.Frustum(); this.box = new THREE.Box3(); this.proj = new THREE.Matrix4(); this.configure(o);
  }
  configure({ n, fine, reach }) {
    this.n = n; this.mesh.geometry?.dispose(); const geo = gridGeometry(n); this.mesh.geometry = geo; this.max = 1100; this.count = 0; this.slots = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iPatch', this.slots); geo.instanceCount = 0;
    // A patch splits when any part of it is within the reach of the finer level. Morphing starts beyond the farthest a finer neighbour can sit.
    this.rings = []; for (let l = 0, size = n * fine; ; l++, size *= 2) { const start = l ? this.rings[l - 1].end + size * 1.42 : reach * 0.85; const end = l ? Math.max(start / 0.76, this.rings[l - 1].end * 1.9) : reach; const last = size >= SPAN || end > 1500; this.rings.push({ size, end }); this.morph.value[l].set(last ? 1e6 : start, last ? 1 : 1 / (end - start)); if (size >= SPAN) break; }
    // lowest and highest ground in every patch of every level, for culling
    const H = this.terrain.heights; this.rings.forEach((L, l) => {
      const w = (L.w = Math.ceil(SPAN / L.size)), b = (L.bounds = new Float32Array(w * w * 2)); const P = this.rings[l - 1];
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { let lo = 1e9, hi = -1e9;
        if (!P) { const s = L.size / cell; for (let z = Math.floor(j * s); z <= Math.min(N - 1, Math.ceil((j + 1) * s)); z++) for (let x = Math.floor(i * s); x <= Math.min(N - 1, Math.ceil((i + 1) * s)); x++) { const h = H[z * N + x]; if (h < lo) lo = h; if (h > hi) hi = h; } lo -= 0.4; hi += 0.4; }
        else for (let z = j * 2; z < Math.min(P.w, j * 2 + 2); z++) for (let x = i * 2; x < Math.min(P.w, i * 2 + 2); x++) { const o = (z * P.w + x) * 2; if (P.bounds[o] < lo) lo = P.bounds[o]; if (P.bounds[o + 1] > hi) hi = P.bounds[o + 1]; }
        b[(j * w + i) * 2] = lo; b[(j * w + i) * 2 + 1] = hi; } });
  }
  update(camera) {
    const e = camera.matrixWorld.elements; this.eye.value.set(e[12], Math.max(0, e[13] - Math.max(0, this.terrain.heightAt(e[12], e[14]))), e[14]);
    this.frustum.setFromProjectionMatrix(this.proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.count = 0; this.visit(this.rings.length - 1, 0, 0); this.mesh.geometry.instanceCount = this.count; this.mesh.visible = this.count > 0; this.slots.needsUpdate = true;
  }
  visit(l, i, j) {
    const L = this.rings[l]; if (i >= L.w || j >= L.w) return; const s = L.size, x0 = i * s - half, z0 = j * s - half, o = (j * L.w + i) * 2, E = this.eye.value, B = this.box;
    B.min.set(x0, L.bounds[o], z0); B.max.set(Math.min(half, x0 + s), L.bounds[o + 1], Math.min(half, z0 + s)); const pl = this.frustum.planes; for (let k = 0; k < 4; k++) { const n = pl[k].normal, d = n.x * (n.x > 0 ? B.max.x : B.min.x) + n.y * (n.y > 0 ? B.max.y : B.min.y) + n.z * (n.z > 0 ? B.max.z : B.min.z) + pl[k].constant; if (d < 0) return; }
    if (l > 0) { const dx = Math.max(x0 - E.x, 0, E.x - x0 - s), dz = Math.max(z0 - E.z, 0, E.z - z0 - s), r = this.rings[l - 1].end; if (dx * dx + dz * dz + E.y * E.y < r * r) { const a = E.x > x0 + s / 2 ? 1 : 0, b = E.z > z0 + s / 2 ? 1 : 0; for (let k = 0; k < 4; k++) this.visit(l - 1, i * 2 + ((k & 1) ^ a), j * 2 + ((k >> 1) ^ b)); return; } }   // nearest quarter first
    if (this.count < this.max) { const S = this.slots.array, q = this.count++ * 4; S[q] = x0; S[q + 1] = z0; S[q + 2] = s / this.n; S[q + 3] = l; }
  }
  dispose() { this.mesh.geometry.dispose(); this.removeFromParent(); }
}
