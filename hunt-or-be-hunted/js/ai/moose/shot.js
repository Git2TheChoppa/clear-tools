// Borrowing the camera for a staged moment: blends from your normal view to a composed one, and back.
import * as THREE from 'three';
import { clamp, damp, smooth, noise2 } from '../../core/math.js';

export function createShot(G) {
  const P = G.player, m = new THREE.Matrix4(), q = new THREE.Quaternion(), wob = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0);
  /** Set pos, look and roll every step; k is how far the blend has got. */
  const S = { pos: new THREE.Vector3(), look: new THREE.Vector3(), roll: 0, k: 0, shake: 0 };
  S.tick = (dt, to = 1, secs = 0.35) => { S.k = clamp(S.k + (to > S.k ? dt : -dt) / secs); S.shake = damp(S.shake, 0, 7, dt); };
  S.jolt = (a) => { S.shake = Math.max(S.shake, a * G.save.data.settings.shakes); };
  S.camera = (cam) => {
    const k = smooth(0, 1, S.k); if (k <= 0) return; const t = G.real * 29, j = S.shake * 0.06;
    m.lookAt(S.pos, S.look, UP); q.setFromRotationMatrix(m).multiply(wob.setFromEuler(e.set(noise2(t, 3) * j, noise2(t, 8) * j, S.roll + noise2(t, 14) * j)));
    cam.position.lerp(S.pos, k); cam.quaternion.slerp(q, k);
  };
  /** Hand the view back over `secs`. You can already move while it returns. */
  S.leave = (secs = 0.5) => { const L = { type: 'after', immune: true, camera: S.camera, update(dt) { S.tick(dt, 0, secs); if (S.k <= 0 && P.locked === L) P.locked = null; } }; P.locked = L; };
  return S;
}
