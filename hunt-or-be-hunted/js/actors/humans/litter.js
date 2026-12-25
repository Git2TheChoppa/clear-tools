// What people let go of when they are launched: guns, hats, sandwiches. Each thing is a tumbling box that wears the same piece the person wore,
// in the same colours, and stays where it lands until nobody is looking.
import * as THREE from 'three';
import { BONES, BONE } from './rig.js';
import { Bones, doll } from './bones.js';
import { deepGrass } from './ragdoll.js';

const V = THREE.Vector3, MOST = 12, X = new V(), Y = new V(), Z = new V(), M = new THREE.Matrix4(), tv = new V();
/** Reads position and rotation of a box body without allocating. */
function readBox(b, p, q) {
  X.set(0, 0, 0); Z.set(0, 0, 0); for (let i = 0; i < 8; i++) { tv.fromArray(b.p, i * 3); X.addScaledVector(tv, i & 1 ? 1 : -1); Z.addScaledVector(tv, i & 2 ? 1 : -1); }
  X.normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); p.set(b.com.x, b.com.y, b.com.z);
}
export function createLitter(G, kit) {
  const list = [], gone = [];
  // People let go of things while the renderer is walking through the scene, so nothing may leave it before the next update.
  const drop = (it) => { const i = list.indexOf(it); if (i < 0) return; list.splice(i, 1); it.mesh.visible = false; gone.push(it); };
  const takeOut = () => { for (const it of gone) { G.scene.remove(it.mesh); kit.giveBack(it.held); it.bones.dispose(); } gone.length = 0; };
  return {
    list,
    /** owner: whose it was. bone: the bone its pieces hang on. half: size of the box, centre: where the box sits in the piece. p, q: where it is now, in the world. */
    add(owner, { parts, bone, half, centre = [0, 0, 0], colours, scale = 1, mass = 2, drag = 0.1 }, p, q, vel, spin) {
      while (list.length >= MOST) drop(list[0]); const bones = new Bones(); bones.boneMatrices.set(colours); const r = BONES[BONE[bone]].pos; for (let i = 0; i < BONES.length; i++) { const o = i * 16, m = bones.boneMatrices; m.fill(0, o, o + 16); m[o] = m[o + 5] = m[o + 10] = m[o + 15] = 1; m[o + 12] = -centre[0] - r[0]; m[o + 13] = -centre[1] - r[1]; m[o + 14] = -centre[2] - r[2]; }
      const held = kit.borrow(parts, 0), mesh = doll(kit, bones, held.geo, 0.8); mesh.boundingSphere.center.set(0, 0, 0); mesh.scale.setScalar(scale); G.scene.add(mesh);
      const [hx, hy, hz] = half.map((v) => v * scale), body = G.physics.box({ x: 0, y: -hy, z: 0, yaw: 0, hx, hy, hz, mass, drag }), at = tv.set(...centre).multiplyScalar(scale).applyQuaternion(q).add(p); const c = new V();
      for (let i = 0; i < 8; i++) { c.fromArray(body.p, i * 3).applyQuaternion(q).add(at); c.toArray(body.p, i * 3); c.toArray(body.o, i * 3); } body.setVelocity(vel.x, vel.y, vel.z, spin.x, spin.y, spin.z);
      const it = { owner, mesh, bones, held, body, parts, half: [hx, hy, hz], hat: parts[0].startsWith('hat_'), lod: 0, alone: 0 }; list.push(it); readBox(body, mesh.position, mesh.quaternion); return it;
    },
    /** Gather up what somebody dropped, at once. */
    clear(owner) { for (const it of list.slice()) if (it.owner === owner) drop(it); },
    /** Nobody's any more: goes when you look away. */
    orphan(owner) { for (const it of list) if (it.owner === owner) it.owner = null; },
    /** What keeps the light from the ground, see actors/shade.js: a few balls along the longest side. */
    ground(ball) {
      for (const { mesh, half } of list) { const long = Math.max(...half), k = half.indexOf(long), r = (half[0] + half[1] + half[2] - long) / 2, n = Math.min(4, Math.ceil(long / r / 2)); for (let i = 0; i < n; i++) { tv.set(0, 0, 0).setComponent(k, n > 1 ? ((i / (n - 1)) * 2 - 1) * (long - r) : 0).applyQuaternion(mesh.quaternion).add(mesh.position); ball(tv.x, tv.y, tv.z, r * 1.2); } }
    },
    update(dt) {
      if (gone.length) takeOut(); const c = G.camera.position; for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i], b = it.body; if (!b.settled) { b.update(dt); const p = it.mesh.position; readBox(b, p, it.mesh.quaternion); if (it.hat) p.y = Math.max(p.y, G.terrain.heightAt(p.x, p.z) + deepGrass(G, p.x, p.z) * 0.9); } const d = it.mesh.position.distanceTo(c), lod = d < 9 ? 0 : d < 30 ? 1 : 2; if (lod !== it.lod) { it.lod = lod; kit.giveBack(it.held); it.held = kit.borrow(it.parts, lod); it.mesh.geometry = it.held.geo; } it.mesh.castShadow = d < kit.shadowR;
        if (it.owner) continue; const e = G.camera.matrixWorld.elements, ahead = -((it.mesh.position.x - c.x) * e[8] + (it.mesh.position.y - c.y) * e[9] + (it.mesh.position.z - c.z) * e[10]); it.alone = ahead < 0 || d > 45 ? it.alone + dt : 0; if (it.alone > 1.5) drop(it);
      }
    },
  };
}
/** Box round a hat, relative to the hat bone. */
export const HAT_BOX = { half: [0.105, 0.06, 0.13], centre: [0, 0.04, -0.02] };
