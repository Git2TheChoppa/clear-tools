// Draws any mix of models with a handful of instanced draw calls: models are grouped by size, one call per group.
import * as THREE from 'three';
import { quads } from './material.js';

const FLOATS = 16;
/** Detail slots: 0-2 trees, BAND = the instance brings its own range, FELLED = trees that lie down (no pictures of those), 7 = close shadows, ALWAYS = no fading. */
export const BAND = 3, FELLED = 4, ALWAYS = 5;
/** A range of distances for slot BAND: fades in at a metres (0 = there from the start) and out at b. */
export const band = (a, b) => Math.round(a * 4) * 4096 + Math.min(4095, Math.round(b * 4));
/** An object that exists only for the shadow map: three skips instanced draws of zero, so it shows its instances to the shadow pass alone. */
export function shadowOnly(mesh, depth) {
  const g = mesh.geometry;
  mesh.castShadow = true;
  mesh.customDepthMaterial = depth;
  mesh.live = 0;
  g.instanceCount = 0;
  mesh.onBeforeShadow = () => {
    g.instanceCount = mesh.live;
  };
  mesh.onAfterShadow = () => {
    g.instanceCount = 0;
  };
  return mesh;
}

export class Batches {
  /** sizes = quad counts of all models. cap(quads) = most instances a group of that size may hold. */
  constructor(sizes, material, { cap, depth = null, layer = 0, order = 0 }) {
    const s = [...new Set(sizes)].filter(Boolean).sort((a, b) => b - a);
    this.max = [];
    for (const n of s) {
      const top = this.max[this.max.length - 1];
      if (!top || n * (n > 200 ? 1.3 : 1.7) < top) this.max.push(n);
    }
    this.max.reverse();
    this.group = new THREE.Group();
    const index = quads(s[0]);
    this.sets = this.max.map((n) => {
      const c = cap(n), data = new THREE.InstancedInterleavedBuffer(new Float32Array(c * FLOATS), FLOATS, 1).setUsage(THREE.DynamicDrawUsage),
        g = new THREE.InstancedBufferGeometry();
      g.setIndex(index);
      g.setDrawRange(0, n * 6);
      ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
      g.instanceCount = 0;
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.receiveShadow = !depth;
      m.renderOrder = order;
      if (depth) shadowOnly(m, depth);
      if (layer) m.layers.enable(layer);
      this.group.add(m);
      return { m, g, data, a: data.array, cap: c, n: 0, old: 0 };
    });
    this.pick = new Uint8Array(s[0] + 1);
    for (let n = 0, b = 0; n <= s[0]; n++) {
      while (this.max[b] < n) b++;
      this.pick[n] = b;
    }
  }
  clear() {
    for (const s of this.sets) s.n = 0;
  }
  /** model = {off, n}. src = 16 floats for one plant (see material.js), copied with the model's place in the store and its detail slot (and range, see band()) filled in. */
  push(model, slot, src, o, range) {
    const s = this.sets[this.pick[model.n]];
    if (s.n >= s.cap) return false;
    const d = s.a, q = s.n++ * FLOATS;
    for (let i = 0; i < FLOATS; i++) d[q + i] = src[o + i];
    d[q + 7] = model.off;
    d[q + 8] = model.n + slot * 16384;
    if (range !== undefined) d[q + 12] = range;
    return true;
  }
  flush() {
    for (const s of this.sets) {
      if (s.n) {
        s.data.clearUpdateRanges();
        s.data.addUpdateRange(0, s.n * FLOATS);
        s.data.needsUpdate = true;
      }
      if (s.m.castShadow) s.m.live = s.n;
      else s.g.instanceCount = s.n;
      s.m.visible = s.n > 0;
    }
  }
  get quads() {
    let q = 0;
    this.sets.forEach((s, i) => {
      q += s.n * this.max[i];
    });
    return q;
  }
  dispose() {
    for (const s of this.sets) s.g.dispose();
    this.group.removeFromParent();
  }
}
/** Packs how much of a plant is left (0..1) together with its random seed (0..1). */
export const pack = (amount, seed) => Math.round(amount * 64) + Math.min(0.998, seed);
