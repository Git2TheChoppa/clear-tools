// Headlamps after dark, and the flash of the trail camera. The two nearest lamps light what they point at: every material already ends in
// applyFog() (render/globals.js), and that is where the light is added, so nothing has to be compiled again when somebody switches one on.
// The beam in the air belongs to ai/hunters/gear.js. A lamp stays on while its owner is flying. It is the best part.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ } from '../core/math.js';

const MAX = 14, REACH = 90, POWER = 20;
const VERT = /* glsl */`
attribute vec2 aGlare; varying float vK; uniform float uPx;
void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); v.xyz *= 1.0 - 0.25 / max(length(v.xyz), 0.5); gl_Position = projectionMatrix * v; vK = aGlare.x; gl_PointSize = clamp(uPx * (0.16 + 0.75 * aGlare.x) / max(-v.z, 0.3), 2.0, uPx * 0.32) * step(0.001, aGlare.x + aGlare.y); }`;
const FRAG = /* glsl */`
varying float vK;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); if (r > 1.0) discard; float core = exp(-r * r * 90.0), halo = exp(-r * 5.0) * (1.0 - r), streak = exp(-abs(q.y) * 38.0) * (1.0 - abs(q.x)) * 0.35; gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * (core * (0.5 + 2.6 * vK) + (halo * 0.5 + streak) * vK), 1.0); }`;

export function createLamps(G) {
  const U = G.u, at = new THREE.Vector3(), aim = new THREE.Vector3(), pos = new Float32Array(MAX * 3), glare = new Float32Array(MAX * 2), geo = new THREE.BufferGeometry(); let level = 0, spare = null;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aGlare', new THREE.BufferAttribute(glare, 2).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uPx: { value: 700 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), dots = new THREE.Points(geo, mat); dots.frustumCulled = false; dots.renderOrder = 6; dots.name = 'lamps'; dots.visible = false; G.scene.add(dots);
  const put = (p, d, x, y, z, w, dx, dy, dz, cos) => { const a = U[p].value, b = U[d].value; a[0] = x; a[1] = y; a[2] = z; a[3] = w; b[0] = dx; b[1] = dy; b[2] = dz; b[3] = cos; };
  /** Where this one's lamp is and where it points. On the ground or in the air it goes where the head goes. */
  function read(a) {
    if (a.body && a.model?.headWorld && a.model.mouthWorld) { a.model.headWorld(at); a.model.mouthWorld(aim).sub(at).normalize(); return; }
    const y = a.yaw + (a.gaze || 0); at.set(a.pos.x + fwdX(y) * 0.14, a.pos.y + (a.eyeH || 1.6) + 0.1, a.pos.z + fwdZ(y) * 0.14); aim.set(fwdX(y), -0.13, fwdZ(y)); if (!a.unaware && a.sight > 0.05) aim.set(G.player.eye.x - at.x, G.player.eye.y - 0.5 - at.y, G.player.eye.z - at.z); aim.normalize();
  }
  const wears = (a) => !a.retired && !a.removed && !a.hidden && a.kind === 'hunter' && a.model && (a.alive || a.body) && !a.type?.dark;
  const L = {
    /** Once per drawn frame, after everybody has moved. */
    update(dt) {
      level = damp(level, clamp((G.env.night - 0.35) * 2.2), 2, dt || 0.016); const eye = G.camera.position; if (level < 0.02) { if (dots.visible) { dots.visible = false; L.off(); } return; }
      const near = (G.ai?.hunters.list || []).filter((a) => wears(a) && Math.hypot(a.pos.x - eye.x, a.pos.z - eye.z) < 160).sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0)).slice(0, MAX); let n = 0, lit = 0; dots.visible = near.length > 0; L.off();
      for (const a of near) {
        read(a); const dx = eye.x - at.x, dy = eye.y - at.y, dz = eye.z - at.z, d = Math.hypot(dx, dy, dz) || 1, face = Math.max(0, (aim.x * dx + aim.y * dy + aim.z * dz) / d);
        pos[n * 3] = at.x; pos[n * 3 + 1] = at.y; pos[n * 3 + 2] = at.z; glare[n * 2] = Math.pow(face, 5) * level; glare[n * 2 + 1] = face > 0.1 ? level : 0; n++;
        if (lit < 2 && d < REACH) { put(lit ? 'uLampQ' : 'uLampP', lit ? 'uLampE' : 'uLampD', at.x, at.y, at.z, POWER * level, aim.x, aim.y, aim.z, 0.86); lit++; }
      }
      geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.aGlare.needsUpdate = true; mat.uniforms.uPx.value = G.renderer.domElement.height;
    },
    off() { U.uLampP.value[3] = U.uLampQ.value[3] = 0; },
    /** The trail camera fires. Call done() after the picture. */
    flash(cam, power = 60) { spare = [U.uLampP.value.slice(), U.uLampD.value.slice()]; cam.getWorldDirection(aim); put('uLampP', 'uLampD', cam.position.x, cam.position.y, cam.position.z, power, aim.x, aim.y, aim.z, 0.2); },
    done() { if (spare) { U.uLampP.value.set(spare[0]); U.uLampD.value.set(spare[1]); spare = null; } },
  };
  return L;
}
