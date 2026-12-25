// Painting our own textures off screen, without disturbing whatever the game's renderer was doing.
import * as THREE from 'three';

const EYE = new THREE.Camera();
/** Runs fn(camera) with the renderer set for off-screen work (transparent black background, no tone mapping), then puts everything back. */
export function aside(r, fn) {
  const target = r.getRenderTarget(), colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.autoClear, tone = r.toneMapping,
    shadows = r.shadowMap.needsUpdate;
  r.autoClear = true;
  r.toneMapping = THREE.NoToneMapping;
  r.setClearColor(0x000000, 0);
  try {
    return fn(EYE);
  } finally {
    r.setRenderTarget(target);
    r.setClearColor(colour, alpha);
    r.autoClear = auto;
    r.toneMapping = tone;
    r.shadowMap.needsUpdate = shadows;
  }
}

/** Renders draw(camera) at w x h and returns one mipmapped picture per entry of `out` (its size), one for each colour output of the shader.
 *  The target it is drawn in has depth and several samples per pixel, which takes many times the memory of the result, so it is thrown away at once. */
export function paint(r, { w, h, samples = 0, out = [[w, h]], anisotropy = 1 }, draw) {
  return aside(r, (eye) => {
    const easel = new THREE.WebGLRenderTarget(w, h, { samples, count: out.length });
    r.setRenderTarget(easel);
    draw(eye);
    const copy = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { tEasel: { value: null } },
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform sampler2D tEasel; varying vec2 vUv; void main(){ gl_FragColor = textureLod(tEasel, vUv, 0.0); }',
      }),
    );
    copy.frustumCulled = false;
    const pictures = out.map(([W, H], i) => {
      const t = new THREE.WebGLRenderTarget(W, H, {
        depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy,
      });
      copy.material.uniforms.tEasel.value = easel.textures[i];
      r.setRenderTarget(t);
      r.render(copy, eye);
      return t;
    });
    easel.dispose();
    copy.geometry.dispose();
    copy.material.dispose();
    return pictures;
  });
}
