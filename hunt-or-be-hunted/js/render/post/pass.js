// Full-screen triangle helper shared by every post pass (and by the sky's off-screen maps).
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class FullPass {
  constructor(renderer) {
    this.r = renderer;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(g);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
  material(fragmentShader, uniforms, defines = {}) {
    return new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader,
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      toneMapped: false
    });
  }
  /** Give the driver a shader to build the way draw(mat, target) will ask for it, without waiting for it. */
  hand(mat, target) {
    this.mesh.material = mat;
    this.r.setRenderTarget(target);
    this.r.compile(this.scene, this.cam);
  }
  /** Draw `mat` over the whole of `target` (null = the canvas) without clearing it first. */
  draw(mat, target, layer) {
    const r = this.r,
      keep = r.autoClear;
    this.mesh.material = mat;
    r.setRenderTarget(target, layer);
    r.autoClear = false;
    r.render(this.scene, this.cam);
    r.autoClear = keep;
  }
}
