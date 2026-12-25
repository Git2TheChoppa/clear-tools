// Smooth hand-overs. When something new starts driving a body part, remember how far that is from where the part was and let the difference
// fade out. The new motion plays at full speed from its first frame, so nothing ever pops and nothing ever waits.
import * as THREE from 'three';
const ONE = new THREE.Quaternion(), tq = new THREE.Quaternion();
const left = (t) => (t >= 1 ? 0 : 1 - t * t * (3 - 2 * t));

/** For a position and a rotation. */
export class Fade {
  constructor() { this.dp = new THREE.Vector3(); this.dq = new THREE.Quaternion(); this.t = 1; this.secs = 0.3; this.k = 0; }
  /** The part was at (p, q) and its new driver wants (np, nq). */
  start(p, q, np, nq, secs) { this.dp.copy(p).sub(np); this.dq.copy(nq).invert().premultiply(q); if (this.dq.w < 0) this.dq.set(-this.dq.x, -this.dq.y, -this.dq.z, -this.dq.w); this.t = 0; this.secs = secs; this.k = 1; }
  stop() { this.t = 1; this.k = 0; }
  step(dt) { if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.secs); this.k = left(this.t); } }
  apply(p, q) { if (!this.k) return; p.addScaledVector(this.dp, this.k); this.turn(q); }
  turn(q) { if (this.k) q.premultiply(tq.copy(ONE).slerp(this.dq, this.k)); }
}
/** For a set of plain numbers on an object. */
export class FadeNumbers {
  constructor(keys) { this.keys = keys; this.was = new Float32Array(keys.length); this.d = new Float32Array(keys.length); this.t = 1; this.secs = 0.3; this.k = 0; }
  start(c, secs) { this.keys.forEach((k, i) => { this.d[i] = this.was[i] - c[k]; }); this.t = 0; this.secs = secs; this.k = 1; }
  stop() { this.t = 1; this.k = 0; }
  step(dt) { if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.secs); this.k = left(this.t); } }
  apply(c) { const K = this.keys; for (let i = 0; i < K.length; i++) { if (this.k) c[K[i]] += this.d[i] * this.k; this.was[i] = c[K[i]]; } }
}
