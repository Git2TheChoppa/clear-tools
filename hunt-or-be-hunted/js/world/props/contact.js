// The valley's light knows no ambient occlusion, so things in the open would seem to float, most of all on snow. Every place therefore lays a dark
// cloth over its ground, thin as paper, shaped by how much sky the things on it take away (kit.js measures that while it models them).
import * as THREE from 'three';
import { globalUniforms, GLSL_GLOBALS, GLSL_FOG } from '../../render/globals.js';

/** Metres at which it has faded out: a uniform, props.js sets it. */
export const reach = { value: 90 };
let material = null;
const cloth = (G) => (material ??= new THREE.ShaderMaterial({
  uniforms: { ...globalUniforms(G), uReach: reach },
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: /* glsl */`${GLSL_GLOBALS}${GLSL_FOG} attribute float aShade; uniform float uReach; varying float vA;
  void main() {
    vec3 p = (modelMatrix * vec4(position, 1.0)).xyz, e = cameraPosition - p; float d = length(e);
    const vec3 Y = vec3(0.21, 0.72, 0.07); float sky = dot(uSkyAmb.rgb, Y) * uSkyAmb.w, sun = dot(uSunCol.rgb, Y) * uSunCol.w * max(uSunDir.y, 0.0);
    // it takes away skylight only, but where hardly any sky is left there is no sun either
    vA = aShade * mix(sky / max(sky + sun, 1e-4), 1.0, smoothstep(0.35, 0.8, aShade)) * (1.0 - smoothstep(uReach * 0.55, uReach, d)) * (1.0 - valleyFog(p, cameraPosition).a);
    p += e * min(0.1, (0.025 + 0.0012 * d) / max(e.y, 0.2)); // towards the eye, just far enough to win against the ground it lies on
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`,
  fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, vA); }',
}));
const U = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), C = new THREE.Vector3(), AXES = [U, V, W];

export class Contact {
  /** handles: what a batch draws. Everything among them that stands on the ground gets its patch. */
  constructor(G, handles) {
    this.T = G.terrain; this.every = G.quality.tier === 'low' ? 2 : 1;
    const list = handles.filter((h) => h.p.made.shade && Math.abs(h.pos.y - this.T.heightAt(h.pos.x, h.pos.z)) < 0.35); let nv = 0, ni = 0;
    for (const h of list) { const [n, m] = this.size(h); nv += n * m; ni += (n - 1) * (m - 1) * 6; }
    const g = new THREE.BufferGeometry(), idx = new Uint32Array(ni); this.pos = new THREE.BufferAttribute(new Float32Array(nv * 3), 3);
    this.dark = new THREE.BufferAttribute(new Uint8Array(nv), 1, true); g.setAttribute('position', this.pos); g.setAttribute('aShade', this.dark);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    nv = ni = 0;
    for (const h of list) {
      const [n, m] = this.size(h); h.patch = nv;
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) {
        const a = nv + j * n + i; idx[ni++] = a; idx[ni++] = a + n; idx[ni++] = a + 1; idx[ni++] = a + 1; idx[ni++] = a + n; idx[ni++] = a + n + 1;
      }
      nv += n * m;
    }
    this.mesh = nv ? new THREE.Mesh(g, cloth(G)) : null;
    if (this.mesh) { this.mesh.name = 'prop contact'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = -21; }
  }
  /** Points across and along a patch: all that were measured, or every second one where that is too many. */
  size({ p: { made: { shade: s } } }) { return [s.n, s.m].map((v) => Math.ceil((v - 1) / this.every) + 1); }
  /** Lay (or take away) the patch of one thing. half and mid: its box, needed only once it lies on another side than the one it was made for. */
  lay(h, on, half, mid) {
    if (h.patch === undefined || (!on && !h.laid)) return; h.laid = on;
    const s = h.p.made.shade, [n, m] = this.size(h), o = h.patch, D = this.dark.array, P = this.pos.array;
    this.dark.needsUpdate = true; this.dark.addUpdateRange(o, n * m); if (!on) { D.fill(0, o, o + n * m); return; }
    // the box axis that points up is not part of the footprint; the other two carry the pattern
    U.set(1, 0, 0).applyQuaternion(h.quat); V.set(0, 1, 0).applyQuaternion(h.quat); W.set(0, 0, 1).applyQuaternion(h.quat); C.set(s.cx, 0, s.cz);
    let u = U, w = W, su = h.scale, sw = h.scale;
    if (half && Math.abs(V.y) < 0.7) {
      C.copy(mid).divideScalar(h.scale); if (Math.abs(U.y) > Math.abs(W.y)) { u = V; su = half.y / s.bx; } else { w = V; sw = half.y / s.bz; }
    }
    C.applyQuaternion(h.quat).multiplyScalar(h.scale).add(h.pos);
    // afloat, or on top of something
    if (half && C.y - this.T.heightAt(C.x, C.z) > Math.max(half.x, half.y, half.z) + 0.35) { h.laid = false; D.fill(0, o, o + n * m); return; }
    for (const q of AXES) { q.y = 0; const l = q.length(); if (l > 0.01) q.divideScalar(l); }
    for (let j = 0, k = o; j < m; j++) for (let i = 0; i < n; i++, k++) {
      const I = Math.min(i * this.every, s.n - 1), J = Math.min(j * this.every, s.m - 1), x = (s.x0 + I * s.s) * su, z = (s.z0 + J * s.s) * sw,
        X = C.x + u.x * x + w.x * z, Z = C.z + u.z * x + w.z * z;
      P[k * 3] = X; P[k * 3 + 1] = this.T.heightAt(X, Z); P[k * 3 + 2] = Z; D[k] = s.a[J * s.n + I];
    }
    this.pos.needsUpdate = true; this.pos.addUpdateRange(o * 3, n * m * 3);
  }
  dispose() { this.mesh?.geometry.dispose(); this.mesh?.removeFromParent(); }
}
