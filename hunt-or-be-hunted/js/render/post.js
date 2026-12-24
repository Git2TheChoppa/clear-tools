// Placeholder post chain: straight render, then the first-person rig on top. The sky/post owner replaces this file.
import * as THREE from 'three';
export function create(G) {
  G.renderer.toneMapping = THREE.ACESFilmicToneMapping; G.renderer.toneMappingExposure = 1;
  const api = {
    /** Screen effects other modules drive. All 0..1 unless noted. */
    fx: { hurt: 0, sniff: 0, speed: 0, underwater: 0, drunk: 0, trippy: 0, flash: 0, fade: 0, fadeColor: [0, 0, 0], desat: 0, lowHp: 0, mooseVision: 0, focus: 0, wet: 0 },
    exposure: 1,
    /** Draw a frame. Defaults to the game world; the trophy room passes its own scene and camera. */
    render({ scene = G.scene, camera = G.camera, vm = G.vm.visible, overlay = true } = {}) { const r = G.renderer; r.toneMappingExposure = api.exposure; r.setRenderTarget(null); r.autoClear = true; r.render(scene, camera); r.autoClear = false; if (vm) { r.clearDepth(); r.render(G.vm.scene, G.vm.camera); } if (overlay) r.render(G.overlay, camera); r.autoClear = true; },
    /** Render the world (no HUD, no first-person rig) from any camera into a 2D canvas. Used for trail-cam photos and the mounted scene. */
    snapshot(camera, w = 960, h = 640, scene = G.scene) {
      const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace; const r = G.renderer; const a = camera.aspect; camera.aspect = w / h; camera.updateProjectionMatrix();
      r.setRenderTarget(rt); r.clear(); r.render(scene, camera); const px = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px); r.setRenderTarget(null); rt.dispose(); camera.aspect = a; camera.updateProjectionMatrix();
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); return c;
    },
    update() {},
  };
  return api;
}
