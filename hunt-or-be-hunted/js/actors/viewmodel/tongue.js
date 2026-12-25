// The tongue: a good foot and a half of it, rough as a doormat. It keeps both nostrils clean, and in winter it finds out about cars.
import * as THREE from 'three';
import { clamp, damp, lerp, noise2, smooth } from '../../core/math.js';
import { Model, TONGUE } from './kit.js';

const { sin, cos, abs, max, min, hypot, sqrt, tan, PI } = Math;
const AROUND = 16, ALONG = 26, LENGTH = 0.42, WIPE = 1.6, STROKE = 0.9, SNAP = 0.6;      // points per ring, rings, metres, seconds
const along = (j) => 1 - (1 - j / ALONG) ** 1.7;                                          // rings crowd together near the tip, where it is round
const SLACK = [[1, 0.36, 0.09], [2, 0.7, 0.08]];              // the two middle points when it is stuck: which one, how far along, how much it sags
const MOUTH = [0, -0.535, -0.94], INV = new THREE.Matrix4(), V = new THREE.Vector3();

export function createTongue(G, root, material, slim) {
  const m = new Model(1).ink([1, 1, 1], 0.3, 0, TONGUE); m.sheet(AROUND, ALONG, (u, v) => [-cos(u * 2 * PI), sin(u * 2 * PI), -v], { loopU: true, uv: (u, v) => [u * 0.17, along(v * ALONG) * LENGTH],
    tint: (u, v) => { const top = smooth(-0.3, 0.3, sin(u * 2 * PI)), k = (0.3 + 0.7 * smooth(0, 0.45, v)) * (1 - 0.35 * top * Math.exp(-((cos(u * 2 * PI) * 3.4) ** 2))) * (0.8 + 0.2 * abs(sin(u * 2 * PI))); return [lerp(0.47, 0.37, top) * k, lerp(0.205, 0.225, top) * k, lerp(0.185, 0.21, top) * k]; } });
  const g = m.geometry(), pos = g.attributes.position, nor = g.attributes.normal, mesh = new THREE.Mesh(g, material), r = G.rng; for (const a of [pos, nor]) a.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false; root.add(mesh);
  // the curve it follows: four Bezier points in head space, from the mouth to the tip
  const K = [0, 1, 2, 3].map(() => new THREE.Vector3()), anchor = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), row = AROUND + 1;
  let mode = '', t = 0, side = 1, icy = false, pull = 0, pullTo = 0, pulledAt = -9, clock = 0, stroke = 0, next = r.range(18, 40), across = 0;
  const put = (i, x, y, z) => K[i].set(x * slim.k, y * slim.k + slim.y, z), go = (what) => { mode = what; t = 0; };

  /** Lay the rings along the curve. out: how much of it has left the mouth. stretch: 1 = relaxed, more = longer and thinner. press: how much the tip is squashed flat against something. */
  function lay(out, stretch, press = 0) {
    const P = pos.array, thin = 1 / sqrt(max(0.7, stretch));
    for (let j = 0, o = 0; j <= ALONG; j++) {
      const v = along(j), s = v * out, q = 1 - s, a = q * q * q, b = 3 * q * q * s, c = 3 * q * s * s, d = s * s * s; C.set(0, 0, 0).addScaledVector(K[0], a).addScaledVector(K[1], b).addScaledVector(K[2], c).addScaledVector(K[3], d);
      T.set(0, 0, 0).addScaledVector(K[0], -q * q).addScaledVector(K[1], q * q - 2 * q * s).addScaledVector(K[2], 2 * q * s - s * s).addScaledVector(K[3], s * s).normalize(); S.set(-1, 0, 0).addScaledVector(T, T.x).normalize(); N.crossVectors(T, S);
      const round = sqrt(max(0, 1 - max(0, 1 - (1 - v) / 0.11) ** 2)), w = lerp(0.034, 0.046, sin(PI * min(1, v * 1.15))) * thin * round * (1 + press * smooth(0.6, 0.85, v)) * slim.k, h = lerp(0.021, 0.012, v) * thin * round;
      for (let i = 0; i <= AROUND; i++) { const e = (i % AROUND) / AROUND * 2 * PI, x = cos(e), y = sin(e), up = y * h + x * x * w * 0.22 * (1 - press) - (y > 0 ? 0.6 : -0.3) * y * y * h * Math.exp(-x * x * 14); P[o++] = C.x + S.x * x * w + N.x * up; P[o++] = C.y + S.y * x * w + N.y * up; P[o++] = C.z + S.z * x * w + N.z * up; }
    }
    const Q = nor.array; for (let j = 0; j <= ALONG; j++) for (let i = 0; i <= AROUND; i++) {
      const n = (j * row + i) * 3, l = (j * row + (i ? i - 1 : AROUND - 1)) * 3, m2 = (j * row + (i < AROUND ? i + 1 : 1)) * 3, a = (max(0, j - 1) * row + i) * 3, b = (min(ALONG, j + 1) * row + i) * 3, ux = P[m2] - P[l], uy = P[m2 + 1] - P[l + 1], uz = P[m2 + 2] - P[l + 2], vx = P[b] - P[a], vy = P[b + 1] - P[a + 1], vz = P[b + 2] - P[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, d = hypot(x, y, z); if (d < 1e-9) { x = T.x; y = T.y; z = T.z; d = 1; } Q[n] = x / d; Q[n + 1] = y / d; Q[n + 2] = z / d;
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  /** The world is drawn with a wider lens than your own head, so a point on a car door changes depth on its way between the two. */
  const lens = () => tan(G.vm.camera.fov * PI / 360) / tan(G.camera.fov * PI / 360);

  return {
    /** Once across the nose, nostril to nostril. */
    wipe() { if (mode) return; side = r.sign(); next = r.range(25, 70); go('wipe'); },
    /** One long stroke up whatever is in front of you. */
    lick() { if (mode === 'stuck') return; icy = false; side = r.sign(); go('stroke'); },
    /** It was colder than you thought. */
    stick() { if (mode !== 'stroke') go('stroke'); icy = true; }, tug(k) { pullTo = k; pulledAt = clock; }, get pull() { return pull; },
    /** Loose again, with a snap. */
    free() { icy = false; if (mode) go('snap'); }, soon(s) { next = min(next, s); }, get out() { return mode !== ''; }, get across() { return mode === 'wipe' ? across : 0; }, get stroke() { return mode === 'stroke' ? stroke : 0; },
    /** idle: nothing better to do. */
    update(dt, idle) {
      clock += dt; pull = damp(pull, mode === 'stuck' && clock - pulledAt < 0.45 ? pullTo : 0, 9, dt); if (!mode && idle && (next -= dt) < 0) this.wipe(); if (!mode) { mesh.visible = false; return; } mesh.visible = true; t += dt; put(0, ...MOUTH);
      if (mode === 'wipe') {
        const k = t / WIPE, out = smooth(0, 0.24, k) * (1 - smooth(0.74, 1, k)); across = side * lerp(-1, 1, smooth(0.16, 0.84, k)); if (k >= 1) { mode = ''; mesh.visible = false; return; } const x = across * 0.1;
        put(1, x * 0.25, -0.47, -1.2); put(2, x * 1.2, -0.2, -1.13); put(3, x, -0.29 - 2.2 * x * x, -0.79 + 0.025 * sin(k * 11)); lay(max(0.02, out), 1, 0.15);
      } else if (mode === 'stroke') {
        const k = t / STROKE, out = smooth(0, 0.24, k) * (1 - smooth(0.78, 1, k)), s = smooth(0.14, 0.76, k); if (k >= 1) { mode = ''; mesh.visible = false; return; } const x = side * lerp(-0.045, 0.05, s); stroke = out * (s * 2 - 1);
        put(1, -x * 0.6, -0.57, -1.1); put(2, x * 0.4 - side * 0.03, lerp(-0.62, -0.3, s), -1.3); put(3, x * 1.5, lerp(-0.47, 0.03, s), -1.25 - 0.07 * sin(PI * s)); lay(max(0.02, out), 1, 0.3);
        if (icy && k > 0.5) { anchor.copy(K[3]).applyMatrix4(root.matrix); anchor.z *= lens(); anchor.applyMatrix4(G.camera.matrixWorld); go('stuck'); }
      } else if (mode === 'stuck') {
        if (G.salt && !G.salt.stuck) { this.free(); return; }
        V.copy(anchor).applyMatrix4(INV.copy(G.camera.matrixWorld).invert()); V.z = min(-1.12, V.z / lens()); V.x = clamp(V.x, -0.75, 0.75); V.y = clamp(V.y, V.z * 0.2, 0.4); K[3].copy(V).applyMatrix4(INV.copy(root.matrix).invert()); const taut = 0.25 + 0.75 * pull, a = K[0], b = K[3], q = pull * 0.006;
        for (const [i, f, sag] of SLACK) { K[i].lerpVectors(a, b, f); K[i].y -= sag * (1 - taut); K[i].x += noise2(clock * 34, i) * q; K[i].y += noise2(clock * 31, i + 5) * q; } lay(1, a.distanceTo(b) / LENGTH, 0.35);
      } else {
        const k = t / SNAP; if (k >= 1) { mode = ''; mesh.visible = false; return; } K[3].lerp(V.set(side * 0.13 * sin(k * 19), -0.1 - 0.2 * k, -1), 1 - Math.exp(-dt * 13)); K[2].lerp(V.set(-side * 0.05, -0.16, -1.24), 1 - Math.exp(-dt * 16)); K[1].lerp(V.set(0, -0.5, -1.15), 1 - Math.exp(-dt * 16)); lay(max(0.02, 1 - smooth(0.35, 1, k)), 1.1);      // flops about, then slurps back in
      }
    },
  };
}
