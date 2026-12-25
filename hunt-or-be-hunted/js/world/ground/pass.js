// Off-screen drawing helper: full-screen passes and small scenes into render targets, leaving the renderer the way it was found.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export function createPass(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scene.matrixWorldAutoUpdate = false;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const tri = new THREE.Mesh(g); tri.frustumCulled = false; scene.add(tri);
  const P = {
    material: (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...extra }),
    /** Run fn with the renderer set up for off-screen work, then restore target, clearing and shadow flags. */
    offscreen(fn) {
      const r = renderer, sm = r.shadowMap, keep = [r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel(), r.autoClear, sm.autoUpdate, sm.needsUpdate, r.toneMapping]; sm.autoUpdate = sm.needsUpdate = false; r.toneMapping = THREE.NoToneMapping;
      try { fn(r); } finally { r.autoClear = keep[3]; sm.autoUpdate = keep[4]; sm.needsUpdate = keep[5]; r.toneMapping = keep[6]; r.setRenderTarget(keep[0], keep[1], keep[2]); }
    },
    /** Full-screen draw of `mat` into `target` (optionally one layer of an array target). */
    draw(mat, target, layer = 0) { P.offscreen((r) => { tri.material = mat; r.autoClear = false; r.setRenderTarget(target, layer); r.render(scene, cam); }); },
    render(sc, camera, target) { P.offscreen((r) => { r.setRenderTarget(target); r.autoClear = false; r.clear(); r.render(sc, camera); }); },
    dispose() { g.dispose(); },
  };
  return P;
}
