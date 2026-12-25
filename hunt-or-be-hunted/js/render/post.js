// The final image: world into a linear HDR target, first-person rig on top, bloom, light shafts, film curve, grade, screen effects,
// then G.overlay straight on top in display colours.
import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { FullPass } from './post/pass.js';
import { DOWN_FRAG, UP_FRAG, RAYS_FRAG, METER_FRAG, PUPIL_FRAG, COMPOSITE_FRAG } from './post/shaders.js';
import { gradeFor } from './post/grade.js';

const HALF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter },
  RAY_STEP = 0.1;
/** Dark places. First the pupil opens for the whole view, within a second or so, then every dark corner gets a little more.
 *  Both bring the land toward `key` (stops, 0 = white), by at most so many stops, that much of the way. The sky shares in the first. */
const EYE = { key: -2.1, most: 3.2, far: 0.85, corner: 1.2, cornerFar: 0.45, sky: 0.4, open: 1.4, close: 3.5 };
const FILM = { bloom: 0.1, vignette: 0.16, sharpen: 0.22, grain: 0.012 },
  PLAIN = { shade: [0, 0, 0, 0], light: [0, 0, 0, 1.15] };
const u4 = () => ({ value: new THREE.Vector4() }),
  tex = () => ({ value: null });

/** The sun on polished metal is brighter than a half-float pixel can hold, and a bump worked out on a speck one pixel wide divides by zero.
 *  Either way one bad pixel is spread into a hard square by every filter after it. So lit materials never write such a value: they stop
 *  well above white, and sooner in the small mirror picture of the lake, whose camera hangs under the water. */
function guardLight() {
  const chunk = THREE.ShaderChunk,
    line = `
gl_FragColor.rgb = gl_FragColor.r + gl_FragColor.g + gl_FragColor.b >= 0.0 ? min(gl_FragColor.rgb, vec3(cameraPosition.y < -0.5 ? 4.0 : 64.0)) : vec3(0.0);`;
  if (!chunk.opaque_fragment.endsWith(line)) chunk.opaque_fragment += line;
}

/** The render targets it takes to develop one picture of a given size. The live view and the photo camera each keep a set. */
class Chain {
  constructor() {
    this.w = this.h = this.start = 0;
    this.samples = -1;
    this.hdr = null;
    this.mips = [];
    this.rays = [];
    this.eye = [];
    this.pupil = [];
    this.at = new THREE.Vector3(1e9, 0, 0);
  }
  free() {
    this.hdr?.dispose();
    for (const m of this.mips) {
      m.down.dispose();
      m.up?.dispose();
    }
    for (const t of [...this.rays, ...this.pupil]) t.dispose();
    for (const m of this.eye) {
      m.down.dispose();
      m.up.dispose();
    }
    this.hdr = null;
    this.w = 0;
    this.mips.length = this.rays.length = this.eye.length = this.pupil.length = 0;
    this.at.set(1e9, 0, 0);
  }
  /** start = how much smaller than the picture the first bloom level is. */
  fit(w, h, samples, start) {
    if (this.w === w && this.h === h && this.samples === samples && this.start === start) return;
    this.free();
    Object.assign(this, { w, h, samples, start });
    this.hdr = new THREE.WebGLRenderTarget(w, h, { ...HALF, depthBuffer: true, samples, resolveDepthBuffer: false });
    let a = Math.max(1, Math.ceil(w / start)),
      b = Math.max(1, Math.ceil(h / start));
    do {
      this.mips.push({ w: a, h: b, down: new THREE.WebGLRenderTarget(a, b, HALF), up: new THREE.WebGLRenderTarget(a, b, HALF) });
      a >>= 1;
      b >>= 1;
    } while (this.mips.length < 7 && Math.min(a, b) >= 6);
    a = Math.max(4, Math.ceil(w / 16));
    b = Math.max(4, Math.ceil(h / 16));
    do {
      this.eye.push({ w: a, h: b, down: new THREE.WebGLRenderTarget(a, b, HALF), up: new THREE.WebGLRenderTarget(a, b, HALF) });
      a >>= 1;
      b >>= 1;
    } while (this.eye.length < 4 && Math.min(a, b) >= 3);
    for (let i = 0; i < 2; i++) this.pupil.push(new THREE.WebGLRenderTarget(1, 1, { ...HALF, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  }
  /** The bloom level the shafts are made from: a quarter of the picture or less. */
  get small() {
    return this.mips[Math.min(this.mips.length - 1, this.start > 2 ? 0 : 1)];
  }
  rayTargets() {
    if (!this.rays.length) for (let i = 0; i < 2; i++) this.rays.push(new THREE.WebGLRenderTarget(this.small.w, this.small.h, HALF));
    return this.rays;
  }
}

export function create(G) {
  const r = G.renderer,
    Q = G.quality;
  guardLight();
  r.toneMapping = THREE.NoToneMapping;
  r.shadowMap.autoUpdate = false;
  r.setClearColor(0x000000, 0);
  const pass = new FullPass(r),
    size = new THREE.Vector2(),
    live = new Chain(),
    photo = new Chain();
  let shot = null,
    primed = false;
  const first = pass.material(DOWN_FRAG, { tSrc: tex(), tPupil: tex(), uTexel: u4(), uKnee: u4() }, { FIRST: 1 }),
    down = pass.material(DOWN_FRAG, { tSrc: tex(), uTexel: u4() }),
    up = pass.material(UP_FRAG, { tSrc: tex(), tBase: tex(), uTexel: u4() });
  const meterA = pass.material(METER_FRAG, { tSrc: tex(), uTexel: u4() }, { FIRST: 1 }),
    meterB = pass.material(METER_FRAG, { tSrc: tex(), uTexel: u4() }),
    pupil = pass.material(PUPIL_FRAG, { tSrc: tex(), tOld: tex(), uEye: u4(), uPace: u4() });
  const raysA = pass.material(RAYS_FRAG, { tSrc: tex(), uSun: u4(), uStep: u4() }, { FIRST: 1 }),
    raysB = pass.material(RAYS_FRAG, { tSrc: tex(), uSun: raysA.uniforms.uSun, uStep: u4() });
  raysA.uniforms.uStep.value.set(RAY_STEP, 1, 0.96, 0);
  raysB.uniforms.uStep.value.set(RAY_STEP * RAY_STEP, 0, 1, 0);
  const cu = { tHdr: tex(), tBloom: tex(), tRays: tex(), tEye: tex(), tPupil: tex() };
  for (const k of ['uEye', 'uCorner', 'uRes', 'uCam', 'uTime', 'uFx1', 'uFx2', 'uFx3', 'uFade', 'uShade', 'uLight', 'uRay', 'uSunAt']) cu[k] = u4();
  const sharp = pass.material(COMPOSITE_FRAG, cu),
    fxaa = pass.material(COMPOSITE_FRAG, cu, { FXAA: 1 });

  function bloom(C, exposure, see) {
    first.uniforms.uKnee.value.set(exposure, 0.95, see > 0 ? 1 : 0, EYE.sky);
    first.uniforms.tPupil.value = cu.tPupil.value;
    let src = C.hdr.texture,
      w = C.w,
      h = C.h;
    const n = C.mips.length;
    for (let i = 0; i < n; i++) {
      const m = C.mips[i],
        mat = i ? down : first;
      mat.uniforms.tSrc.value = src;
      mat.uniforms.uTexel.value.set(1 / w, 1 / h, 0, i ? 1 : C.start * 0.5);
      pass.draw(mat, m.down);
      src = m.down.texture;
      w = m.w;
      h = m.h;
    }
    for (let i = n - 2; i >= 0; i--) {
      const m = C.mips[i],
        b = C.mips[i + 1];
      up.uniforms.tSrc.value = src;
      up.uniforms.tBase.value = m.down.texture;
      up.uniforms.uTexel.value.set(1 / b.w, 1 / b.h, 0.62, 0);
      pass.draw(up, m.up);
      src = m.up.texture;
    }
    return src;
  }

  /** The land's brightness, blurred wide: what the eye gets used to in each part of the picture. And how far the pupil is open for all of it.
   *  see = how much of this works at all: hardly any at night. */
  function meter(C, exposure, see, camera, playing) {
    let src = C.hdr.texture,
      w = C.w,
      h = C.h;
    for (const m of C.eye) {
      const mat = src === C.hdr.texture ? meterA : meterB;
      mat.uniforms.tSrc.value = src;
      mat.uniforms.uTexel.value.set(1 / w, 1 / h, 0, mat === meterA ? 4 : 1);
      pass.draw(mat, m.down);
      src = m.down.texture;
      w = m.w;
      h = m.h;
    }
    const cut = !playing || G.sky?.fresh || C.at.distanceToSquared(camera.position) > 36,
      pu = pupil.uniforms;
    C.at.copy(camera.position);
    pu.tSrc.value = src;
    pu.tOld.value = C.pupil[0].texture;
    pu.uEye.value.set(EYE.key - Math.log2(exposure), EYE.most * see, EYE.far, 0);
    pu.uPace.value.set(cut ? 1 : 1 - Math.exp(-G.rdt * EYE.open), cut ? 1 : 1 - Math.exp(-G.rdt * EYE.close), 0, 0);
    pass.draw(pupil, C.pupil[1]);
    C.pupil.reverse();
    cu.tPupil.value = C.pupil[0].texture;
    for (let i = C.eye.length - 2; i >= 0; i--) {
      const m = C.eye[i],
        b = C.eye[i + 1];
      up.uniforms.tSrc.value = src;
      up.uniforms.tBase.value = m.down.texture;
      up.uniforms.uTexel.value.set(1 / b.w, 1 / b.h, 0.7, 0);
      pass.draw(up, m.up);
      src = m.up.texture;
    }
    return src;
  }

  const v = new THREE.Vector3(),
    f = new THREE.Vector3();
  /** Shafts of light, when the camera looks toward a low sun. */
  function rays(C, camera) {
    const S = G.sky?.shafts,
      at = cu.uSunAt.value;
    cu.uRay.value.set(0, 0, 0, 0);
    if (!Q.rays || !S || S.power < 0.01 || camera.getWorldDirection(f).dot(S.dir) < 0.25) return;
    v.copy(S.dir).multiplyScalar(100).add(camera.position).project(camera);
    at.x = v.x * 0.5 + 0.5;
    at.y = v.y * 0.5 + 0.5;
    const k = S.power * clamp((1.05 - Math.max(Math.abs(at.x - 0.5), Math.abs(at.y - 0.5))) / 0.5);
    if (k < 0.01) return;
    raysA.uniforms.uSun.value.set(at.x, at.y, 0, C.w / C.h);
    const t = C.rayTargets();
    raysA.uniforms.tSrc.value = C.small.down.texture;
    pass.draw(raysA, t[0]);
    raysB.uniforms.tSrc.value = t[0].texture;
    pass.draw(raysB, t[1]);
    cu.tRays.value = t[1].texture;
    cu.uRay.value.set(S.color.r * k, S.color.g * k, S.color.b * k, 1);
  }

  /** playing: the live view, with screen effects and a shadow map that may skip frames. Otherwise a still photograph. */
  function draw(C, scene, camera, vm, target, playing) {
    const world = scene === G.scene;
    if (world) G.sky?.prepare?.(camera, C.h);
    r.shadowMap.needsUpdate = !(world && playing) || (G.sky?.shadowDue?.() ?? true);
    const exposure = world ? api.exposure : 1;
    r.autoClear = true;
    r.setRenderTarget(C.hdr);
    r.render(scene, camera);
    if (world && playing) G.sky?.sense?.(camera);
    if (vm) {
      r.autoClear = false;
      r.clearDepth();
      r.shadowMap.needsUpdate = Q.vmShadow;
      r.render(G.vm.scene, G.vm.camera);
      r.autoClear = true;
    }
    r.shadowMap.needsUpdate = false;
    const see = world ? 1 - 0.85 * (G.sky?.dim ?? G.env.night) : 0;
    cu.uEye.value.set(EYE.key - Math.log2(exposure), see, EYE.sky, 0);
    cu.uCorner.value.set(EYE.corner * see, EYE.cornerFar, 0, 0);
    if (see > 0) cu.tEye.value = meter(C, exposure, see, camera, playing);
    cu.tBloom.value = bloom(C, exposure, see);
    if (world) rays(C, camera);
    else cu.uRay.value.set(0, 0, 0, 0);
    cu.tHdr.value = C.hdr.texture;
    cu.uRes.value.set(C.w, C.h, 1 / C.w, 1 / C.h);
    develop(world, exposure, playing);
    pass.draw(C.samples ? sharp : fxaa, target);
  }

  // ---- how the picture is developed ----
  const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null,
    beat = (t, at, w) => Math.exp(-(((t - at) / w) ** 2)),
    k01 = (x) => clamp(+x || 0);
  function develop(world, exposure, playing) {
    const x = api.fx,
      set = G.save.data.settings,
      g = world ? gradeFor(G) : PLAIN,
      on = playing ? 1 : 0,
      t = G.real % 3600,
      heart = (t * 1.15) % 1,
      still = calm?.matches,
      tint = x.fadeColor || PLAIN.shade;
    cu.uCam.value.set(exposure, FILM.bloom, playing ? FILM.vignette : 0.06, FILM.sharpen);
    cu.uTime.value.set(
      t,
      still ? 0 : Math.min(1, 0.25 + 0.75 * set.shakes),
      FILM.grain * on,
      still ? 0.4 : beat(heart, 0.12, 0.06) + 0.7 * beat(heart, 0.36, 0.07)
    );
    cu.uFx1.value.set(k01(x.hurt), k01(x.lowHp), k01(x.sniff), k01(x.speed)).multiplyScalar(on);
    cu.uFx2.value.set(k01(x.focus), k01(x.underwater), k01(x.drunk), k01(x.trippy)).multiplyScalar(on);
    cu.uFx3.value.set(
      k01(x.flash) * on * (still ? 0.5 : 1),
      k01(x.desat) * on,
      k01(x.wet) * on,
      Math.max(k01(x.mooseVision), set.mooseVision && world ? 1 : 0)
    );
    cu.uFade.value.set(tint[0], tint[1], tint[2], k01(x.fade) * on);
    cu.uSunAt.value.z = world ? (G.sky?.dim ?? G.env.night) : 0;
    cu.uShade.value.fromArray(g.shade);
    cu.uLight.value.fromArray(g.light);
  }

  const api = {
    /** Screen effects other modules drive. All 0..1 unless noted. */
    fx: {
      hurt: 0,
      sniff: 0,
      speed: 0,
      underwater: 0,
      drunk: 0,
      trippy: 0,
      flash: 0,
      fade: 0,
      fadeColor: [0, 0, 0],
      desat: 0,
      lowHp: 0,
      mooseVision: 0,
      focus: 0,
      wet: 0
    },
    /** Camera exposure for the outdoor world. The sky sets it for the time of day and the weather. Other scenes are shot at 1. */
    exposure: 1,
    /** Draw a frame. Defaults to the game world; the trophy room passes its own scene and camera. */
    render({ scene = G.scene, camera = G.camera, vm = G.vm.visible, overlay = true } = {}) {
      r.getDrawingBufferSize(size);
      live.fit(Math.max(8, size.x), Math.max(8, size.y), Q.msaa, Q.msaa > 2 ? 2 : 4);
      if (!primed) prime();
      draw(live, scene, camera, vm, null, true);
      if (overlay) {
        r.autoClear = false;
        r.render(G.overlay, camera);
        r.autoClear = true;
      }
    },
    /** Every shader of this chain to the graphics driver at once. The loading page (js/core/warmup.js) waits for them together with the world's. */
    hand() {
      const back = r.getRenderTarget();
      photo.fit(960, 640, Q.tier === 'low' ? 2 : 4, 4);
      for (const m of [first, down, up, meterA, meterB, pupil, sharp, ...(Q.rays ? [raysA, raysB] : [])]) pass.hand(m, photo.hdr);
      pass.hand(Q.msaa ? sharp : fxaa, null);
      r.setRenderTarget(back);
      tidy();
    },
    /** Photograph a scene (no rig, no HUD, no screen effects) from any camera into a new 2D canvas. */
    snapshot(camera, w = 960, h = 640, scene = G.scene) {
      w = Math.max(8, w | 0);
      h = Math.max(8, h | 0);
      photo.fit(w, h, Q.tier === 'low' ? 2 : 4, 4);
      if (shot?.width !== w || shot.height !== h) {
        shot?.dispose();
        shot = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
        shot.px = new Uint8Array(w * h * 4);
      }
      const aspect = camera.aspect,
        back = r.getRenderTarget();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      draw(photo, scene, camera, false, shot, false);
      r.readRenderTargetPixels(shot, 0, 0, w, h, shot.px);
      r.setRenderTarget(back);
      tidy();
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d'),
        im = x.createImageData(w, h),
        row = w * 4;
      for (let y = 0; y < h; y++) im.data.set(shot.px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      x.putImageData(im, 0, 0);
      return c;
    },
    update(rdt) {
      const x = api.fx;
      if (x.wet > 0) x.wet = Math.max(0, x.wet - rdt * 0.22);
    }
  };
  /** Three builds a separate program for drawing to a target. Do that and the photo targets while loading, not during the first launch. */
  function prime() {
    primed = true;
    photo.fit(960, 640, Q.tier === 'low' ? 2 : 4, 4);
    cu.tHdr.value = photo.hdr.texture;
    cu.tBloom.value = cu.tRays.value = cu.tEye.value = cu.tPupil.value = photo.mips[0].down.texture;
    pass.draw(sharp, photo.mips[0].up);
    tidy();
  }
  /** Phones do not keep the tray for photos ready: 25 MB, a quarter of all pictures in memory, for one photo now and then. */
  function tidy() {
    if (Q.tier !== 'low') return;
    photo.free();
    shot?.dispose();
  }
  G.events.on('player:surface', () => {
    api.fx.wet = 1;
  });
  return api;
}
