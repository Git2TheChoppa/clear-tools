// Stands in for THREE.Skeleton: one small float texture per person with all bone matrices, followed by that person's colours and build.
import * as THREE from 'three';
export const TW = 32, TH = 8, IDENTITY = new THREE.Matrix4();
export class Bones {
  /** onUpdate runs when the renderer is about to draw somebody, once per frame. */
  constructor(onUpdate = null) { this.bones = []; this.boneInverses = []; this.boneMatrices = new Float32Array(TW * TH * 4); this.boneTexture = null; this.onUpdate = onUpdate; this.computeBoneTexture(); }
  init() {} calculateInverses() {} pose() {}
  update() { this.onUpdate?.(); }
  computeBoneTexture() { this.boneTexture = new THREE.DataTexture(this.boneMatrices, TW, TH, THREE.RGBAFormat, THREE.FloatType); this.boneTexture.needsUpdate = true; return this; }
  dispose() { this.boneTexture?.dispose(); this.boneTexture = null; }
}
/** A mesh that wears a set of pieces and follows a Bones texture. */
export function doll(kit, bones, geometry, radius = 1.8) {
  const m = new THREE.SkinnedMesh(geometry, kit.material); m.bindMode = 'detached'; m.bind(bones, IDENTITY); m.customDepthMaterial = kit.depth; m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), radius); return m;
}
