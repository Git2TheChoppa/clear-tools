// Two things only the GPU knows but the lights need: is the player's head in the shade (of a tree or of a hill), and how much cloud stands
// in front of the sun. A picture two pixels wide answers both. It is read back a few times a second, some frames late, so nothing waits for it.
import * as THREE from 'three';
import { FullPass } from '../../render/post/pass.js';
import { GLSL_SKYMAP } from './clouds.js';

const FRAG =
  GLSL_SKYMAP +
  /* glsl */ `
uniform highp sampler2DShadow tShadow;
uniform sampler2D tCloud, tHill;
uniform mat4 uToMap;
uniform vec4 uEye, uSun, uSlide;
void main() {
  if (gl_FragCoord.x < 1.0) {
    float lit = 0.0, seen = 0.0;
    for (int i = 0; i < 8; i++) {
      vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2) - 0.5;
      vec4 p = uToMap * vec4(uEye.xyz + o * vec3(1.1, 0.5, 1.1), 1.0);
      p.xyz /= p.w;
      vec2 e = abs(p.xy - 0.5);
      if (max(e.x, e.y) < 0.49) {
        seen += 1.0;
        lit += texture(tShadow, p.xyz - vec3(0.0, 0.0, 0.001));
      }
    }
    vec4 h = textureLod(tHill, (uEye.xz + 521.0) / 1042.0, 0.0);
    gl_FragColor = vec4((seen > 0.0 ? lit / seen : 1.0) * smoothstep(-h.b, h.b, uEye.y - h.r) * h.a, 0.0, 0.0, step(0.5, seen));
  } else
    gl_FragColor =
      vec4(textureLod(tCloud, skyUV(normalize(vec3(uSun.xz + uSlide.xy * uSun.y, uSun.y).xzy)), 0.0).a * uSlide.w, 0.0, 0.0, 1.0);
}`;

export function createProbe(G) {
  const r = G.renderer,
    gl = r.getContext(),
    pass = new FullPass(r),
    rt = new THREE.WebGLRenderTarget(2, 1, { depthBuffer: false }),
    v4 = () => ({ value: new THREE.Vector4() }),
    px = new Uint8Array(8);
  const u = {
      tShadow: { value: null },
      tCloud: { value: null },
      tHill: { value: null },
      uToMap: { value: null },
      uEye: v4(),
      uSun: v4(),
      uSlide: v4()
    },
    mat = pass.material(FRAG, u),
    flat = new THREE.DataTexture(new Float32Array([-1e4, 1, 1, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  flat.needsUpdate = true;
  let store = null,
    fence = null;
  const read = () => {
    if (px[3] > 127) P.lit = px[0] / 255;
    P.cloud = px[4] / 255;
  };
  const P = {
    /** 1 in full sun, 0 in shade. */
    lit: 1,
    /** 0 open sky at the sun, 1 thick cloud. */
    cloud: 0,
    /** Collect the last answer if it has arrived, then ask again. `now` = after a cut: wait for the answer. */
    ask(shadow, eye, sunDir, cloudMap, slide, now) {
      if (fence) {
        if (!now && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return;
        gl.deleteSync(fence);
        fence = null;
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, store);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        read();
      }
      u.tHill.value = THREE.ShaderLib.standard.uniforms.tHillShade?.value || flat; // drawn by the ground, shared with every lit material
      u.tShadow.value = shadow.map.texture;
      u.tCloud.value = cloudMap;
      u.uToMap.value = shadow.matrix;
      u.uEye.value.set(eye.x, eye.y, eye.z, 0);
      u.uSun.value.set(sunDir.x, Math.max(sunDir.y, 0.01), sunDir.z, 0);
      u.uSlide.value.copy(slide);
      const back = r.getRenderTarget(),
        due = r.shadowMap.needsUpdate;
      r.shadowMap.needsUpdate = false;
      pass.draw(mat, rt);
      if (now) {
        gl.readPixels(0, 0, 2, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        read();
      } else {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, (store ??= gl.createBuffer()));
        gl.bufferData(gl.PIXEL_PACK_BUFFER, 8, gl.STREAM_READ);
        gl.readPixels(0, 0, 2, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      }
      r.setRenderTarget(back);
      r.shadowMap.needsUpdate = due;
    }
  };
  r.domElement.addEventListener('webglcontextlost', () => {
    fence = store = null;
  });
  return P;
}
