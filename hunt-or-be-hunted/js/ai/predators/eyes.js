// Two small lights that look back at you. In the dark they are the first thing you see of a wolf, and for a while the only thing.
import * as THREE from 'three';
import { clamp, smooth } from '../../core/math.js';
import { GLSL_FOG, GLSL_GLOBALS, globalUniforms } from '../../render/globals.js';

const MOST = 8;                                   // animals at once
const SPLAY = { wolf: 0.042, bear: 0.068 };       // metres from the middle of the face to an eye
const COLOR = { wolf: [0.75, 1, 0.42], bear: [1, 0.5, 0.2] };

export function createEyes(G) {
  let n = 0, dark = 0; const at = new THREE.BufferAttribute(new Float32Array(MOST * 6), 3), tint = new THREE.BufferAttribute(new Float32Array(MOST * 6), 3), g = new THREE.BufferGeometry(), brow = new THREE.Vector3(), nose = new THREE.Vector3();
  at.usage = tint.usage = THREE.DynamicDrawUsage; g.setAttribute('position', at); g.setAttribute('color', tint);
  const size = { value: 500 }, dots = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...globalUniforms(G), uSize: size }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    // pulled 12 cm toward you so that they sit on the face, never smaller than a pixel and a half so that they carry between the trees
    vertexShader: `${GLSL_GLOBALS + GLSL_FOG} attribute vec3 color; uniform float uSize; varying vec3 vC;
      void main() { vec3 p = position + normalize(cameraPosition - position) * 0.12; vec4 v = viewMatrix * vec4(p, 1.0); float s = 0.04 * uSize / -v.z; vC = color * min(1.0, 0.35 + s * 0.16) * (1.0 - valleyFog(p, cameraPosition).a); gl_PointSize = max(s, 2.4); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, core = smoothstep(0.62, 0.1, r), halo = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (core * 1.5 + halo * halo * 0.35), 1.0); }',
  }));
  dots.frustumCulled = false; dots.visible = false; dots.name = 'eyes'; G.scene.add(dots); dots.onBeforeRender = () => { if (G.replay?.stage) g.setDrawRange(0, 0); };       // nobody poses for them in a replay

  /** Call with every animal that has just been posed. */
  function shine(a) {
    if (dark < 0.02 || n > MOST * 2 - 2 || a.state === 'tumble' || a.state === 'reel' || !a.model.headWorld || !a.model.mouthWorld) return;
    if (a.blink === undefined || G.time > a.blink + 0.13) a.blink = G.time + 1.2 + ((a.id * 7.3 + G.time * 3.1) % 4.5); if (G.time > a.blink) return;
    a.model.headWorld(brow); a.model.mouthWorld(nose); nose.sub(brow); const l = nose.length() || 1, c = G.camera.position, dx = c.x - brow.x, dz = c.z - brow.z, d = Math.hypot(dx, dz), h = Math.hypot(nose.x, nose.z) || 1, fx = nose.x / h, fz = nose.z / h;
    const facing = smooth(0.35, 0.8, (dx * fx + dz * fz) / (d || 1)), k = dark * facing * smooth(90, 45, d) * smooth(1.5, 3, d); if (k < 0.02) return;
    const along = (a.kind === 'bear' ? 0.41 : 0.3), w = (SPLAY[a.kind] || 0.05) * (a.scale || 1), rgb = COLOR[a.kind] || COLOR.wolf; brow.addScaledVector(nose, along + 0.02 / l);
    for (let q = -1; q <= 1; q += 2) { at.setXYZ(n, brow.x - fz * w * q, brow.y, brow.z + fx * w * q); tint.setXYZ(n++, rgb[0] * k, rgb[1] * k, rgb[2] * k); }
    g.setDrawRange(0, n); dots.visible = at.needsUpdate = tint.needsUpdate = true;
  }
  return {
    shine,
    /** Before anybody is posed: everyone shuts their eyes. */
    begin() { n = 0; dots.visible = false; dark = clamp(smooth(7, -5, G.sky?.elevation ?? 20)); size.value = (G.renderer.domElement.height * 0.5) / Math.tan((G.camera.fov * Math.PI) / 360); },
  };
}
