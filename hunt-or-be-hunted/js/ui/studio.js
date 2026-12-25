// Portraits of the game's own moose on a plain backdrop, for the bull picker and the field-guide plate. Same lamps as the valley (one sun, one sky),
// so the graphics card can reuse the shaders it already has.
import * as THREE from 'three';
import { clamp, smooth } from '../core/math.js';
import { canvas } from './textures.js';

let set = null;
function build() {
  const scene = new THREE.Scene(), sky = new THREE.HemisphereLight(0xf2efe6, 0x9b8d74, 1.9), sun = new THREE.DirectionalLight(0xfff1da, 3.1); scene.background = new THREE.Color(0.8, 0.8, 0.8); sun.position.set(-3, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const s = sun.shadow.camera; s.left = s.bottom = -4; s.right = s.top = 4; s.near = 0.5; s.far = 20; s.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sky, sun, sun.target); return (set = { scene, sky, sun, cam: new THREE.PerspectiveCamera(20, 1, 0.1, 60) });
}
/**
 * spec: {scale, coat, antlers}. yaw 0 = seen from behind, PI/2 = facing left. zoom 1 = the whole animal. x, y = where the camera looks, in metres. light: 'day', 'night' (one lamp, held up in front of him) or 'off' (an outline).
 * -> {canvas, at(x,y,z) -> [u,v]} where at() maps metres in the animal's own space (nose toward -Z) to picture fractions.
 */
export function portrait(G, spec, { w = 640, h = 440, yaw = Math.PI / 2, zoom = 1, x = -0.45, y = 1.32, light = 'day' } = {}) {
  const { scene, cam, sky, sun } = set || build(), k = spec.scale || 1, m = G.creatures.spawn('bull', { ...spec, self: true }); let pic = null;
  try {
    const parent = m.group.parent; scene.add(m.group); m.setVisible?.(true); m.group.position.set(0, 0, 0); m.group.rotation.set(0, yaw, 0); for (let i = 0; i < 8; i++) m.update(0.05, { speed: 0, action: 'idle', t: 2 + i * 0.05, headYaw: 0, headPitch: 0 }); scene.updateMatrixWorld(true);
    const wide = 3.9 / zoom, d = wide / 2 / Math.tan((cam.fov * Math.PI) / 360) / (w / h); cam.aspect = w / h; cam.position.set(x, y + 0.12, d); cam.lookAt(x, y, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const night = light === 'night', off = light === 'off'; sky.intensity = off ? 0 : night ? 1 : 1.9; sun.intensity = off ? 0 : night ? 7 : 3.1; sun.position.set(...(night ? [-5, 4, 2.6] : [-3, 6, 5])); scene.background.setScalar(night ? 0.0028 : 0.8); pic = G.post.snapshot(cam, w, h, scene); if (parent && parent !== scene) scene.remove(m.group);
  } finally { m.dispose(); scene.remove(m.group); }
  const v = new THREE.Vector3(), c = Math.cos(yaw), s = Math.sin(yaw); return { canvas: pic, at(X, Y, Z) { v.set((X * c + Z * s) * k, Y * k, (-X * s + Z * c) * k).project(cam); return [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; } };
}
/** Brightness of the backdrop, 0..1: the brightest thing along the edges, because a good rack covers any single spot. */
function backdrop(d, w, h) { let m = 0; for (let X = 0; X < w; X += 7) m = Math.max(m, d[X * 4 + 1]); for (let y = 0; y < h; y += 7) m = Math.max(m, d[y * w * 4 + 1], d[(y * w + w - 1) * 4 + 1]); return m / 255 || 1; }
/** Only the outline of whoever that is, from a portrait taken with the lights off. */
export function silhouette(src, color) {
  const w = src.width, h = src.height, c = canvas(w, h), x = c.getContext('2d'); x.drawImage(src, 0, 0); const im = x.getImageData(0, 0, w, h), d = im.data, bg = backdrop(d, w, h); for (let i = 0; i < d.length; i += 4) d[i + 3] = 255 * smooth(0.96, 0.6, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255 / bg);
  x.putImageData(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, w, h); return c;
}
/** Turn a studio shot into a steel engraving: ink lines on nothing. */
export function engrave(src, { ink = [38, 28, 18], pitch = 3.1, k = 1 } = {}) {
  const w = src.width, h = src.height, c = canvas(w, h), x = c.getContext('2d'); x.drawImage(src, 0, 0); const im = x.getImageData(0, 0, w, h), d = im.data, bg = backdrop(d, w, h), L = new Float32Array(w * h); for (let i = 0; i < L.length; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
    const i = y * w + X, l = L[i] / bg, gx = X && X < w - 1 ? L[i + 1] - L[i - 1] : 0, gy = y && y < h - 1 ? L[i + w] - L[i - w] : 0, on = smooth(0.985, 0.9, l); let a = 0;
    if (on > 0) { const tone = Math.pow(clamp(l * 1.55), 0.75), wave = Math.sin(((y + Math.sin(X * 0.02) * 6 + X * 0.22) * 6.2832) / pitch), cross = Math.sin(((y - X * 0.9) * 6.2832) / (pitch * 1.25)); a = on * Math.max(smooth(-0.35, 0.5, wave * 0.55 + (0.62 - tone) * 1.7), tone < 0.34 ? smooth(0, 0.7, cross * 0.5 + (0.34 - tone) * 3) : 0); } a = Math.max(a, clamp(Math.hypot(gx, gy) * 2.6 - 0.12)); const q = i * 4; d[q] = ink[0]; d[q + 1] = ink[1]; d[q + 2] = ink[2]; d[q + 3] = clamp(a * k) * 255;
  } x.putImageData(im, 0, 0); return c;
}
