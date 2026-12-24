// Unpacks meshes baked by tools/sdf.mjs into THREE geometry and skeletons.
import * as THREE from 'three';
const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
/** One LOD -> BufferGeometry with position, normal, color (linear rgb), aExtra (4 x 0..1, x = baked occlusion), skinIndex, skinWeight. */
export function unpackGeometry(l) {
  const g = new THREE.BufferGeometry(), q = new Uint16Array(bytes(l.p).buffer), p = new Float32Array(q.length), c = bytes(l.C), rgb = new Float32Array(c.length); for (let i = 0; i < q.length; i++) p[i] = l.lo[i % 3] + (q[i] / 65535) * l.ext[i % 3]; for (let i = 0; i < c.length; i++) rgb[i] = (c[i] / 255) ** 2;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(l.N).buffer), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); g.setAttribute('aExtra', new THREE.BufferAttribute(bytes(l.X), 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(bytes(l.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(bytes(l.sw), 4, true)); const ib = bytes(l.i).buffer; g.setIndex(new THREE.BufferAttribute(l.n < 65536 ? new Uint16Array(ib) : new Uint32Array(ib), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export const unpackAll = (pack) => pack.lods.map(unpackGeometry);
/** Fresh bones for one instance: {root, list, by:{name: Bone}, skeleton}. Bones carry rest = parent-relative rest position and world = model-space rest position. */
export function makeSkeleton(pack) {
  const list = [], by = {}; for (const b of pack.bones) { const o = new THREE.Bone(); o.name = b.name; const p = b.parent && by[b.parent]; o.world = new THREE.Vector3(...b.pos); o.position.copy(o.world); if (p) { o.position.sub(p.world); p.add(o); } o.rest = o.position.clone(); list.push(o); by[b.name] = o; }
  const root = list[0]; for (const o of list) o.updateMatrix(); const inv = list.map((o) => new THREE.Matrix4().makeTranslation(-o.world.x, -o.world.y, -o.world.z)); return { root, list, by, skeleton: new THREE.Skeleton(list, inv) };
}
/** SkinnedMesh sharing geometry and material, bound to a skeleton from makeSkeleton(). */
export function skin(geometry, material, sk) { const m = new THREE.SkinnedMesh(geometry, material); m.bind(sk.skeleton, new THREE.Matrix4()); m.frustumCulled = false; return m; }
