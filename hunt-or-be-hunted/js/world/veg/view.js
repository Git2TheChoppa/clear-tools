// What a camera can see, tested against upright things (trees, bushes, patches of grass). Every list in this folder is rebuilt from here,
// just before the camera that needs it renders, so photographs and replays from other cameras are as complete as the game view.
import * as THREE from 'three';

export class View {
  constructor() {
    this.x = this.y = this.z = 1e9;
    this.P = new Float32Array(16);
    this.q = new THREE.Quaternion();
    this.last = { x: 1e9, y: 0, z: 0, q: new THREE.Quaternion(), zoom: 0 };
    this.m = new THREE.Matrix4();
    this.f = new THREE.Frustum();
    this.r = new THREE.Matrix4();
  }
  /** Look through this camera. True if it sees noticeably more or less than at the last call that returned true. */
  look(cam, force) {
    const e = cam.matrixWorld.elements, l = this.last, zoom = cam.projectionMatrix.elements[5] + cam.projectionMatrix.elements[0];
    this.x = e[12];
    this.y = e[13];
    this.z = e[14];
    this.fx = -e[8];
    this.fz = -e[10];
    this.q.setFromRotationMatrix(this.r.extractRotation(cam.matrixWorld));
    if (!force && Math.hypot(this.x - l.x, this.y - l.y, this.z - l.z) < 0.45 && Math.abs(this.q.dot(l.q)) > 0.99992 && l.zoom === zoom) return false;
    l.x = this.x;
    l.y = this.y;
    l.z = this.z;
    l.q.copy(this.q);
    l.zoom = zoom;
    this.f.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let i = 0; i < 4; i++) {
      const p = this.f.planes[i];
      this.P[i * 4] = p.normal.x;
      this.P[i * 4 + 1] = p.normal.y;
      this.P[i * 4 + 2] = p.normal.z;
      this.P[i * 4 + 3] = p.constant;
    }
    return true;
  }
  /** Could an upright capsule of radius r, standing at (x, y, z) and h tall, be in the picture? r should include some slack for the camera turning before the next rebuild. */
  sees(x, y, z, h, r) {
    const P = this.P;
    for (let i = 0; i < 16; i += 4) {
      const d = P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3];
      if ((P[i + 1] > 0 ? d + P[i + 1] * h : d) < -r) return false;
    }
    return true;
  }
}
