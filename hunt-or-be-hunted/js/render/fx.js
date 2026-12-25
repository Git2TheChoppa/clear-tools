// Particles: one instanced-quad pool for puffs, leaves, snow, splashes, sparks, splinters, hearts, stars. Plus bullet tracers.
import * as THREE from 'three';
import { globalUniforms, GLSL_GLOBALS, GLSL_FOG } from './globals.js';
import { clamp } from '../core/math.js';

const CELLS = ['puff', 'leaf', 'flake', 'drop', 'spark', 'chip', 'heart', 'star', 'feather', 'ring', 'needle', 'smoke'];
function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 3; const x = c.getContext('2d'); const at = (i, fn) => { x.save(); x.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); fn(); x.restore(); }; const R = Math.random; const rg = (r, a, b) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); a.forEach((v, i) => g.addColorStop(b[i], `rgba(255,255,255,${v})`)); return g; };
  at(0, () => { for (let i = 0; i < 26; i++) { x.save(); x.translate((R() - 0.5) * 48, (R() - 0.5) * 48); x.fillStyle = rg(32, [0.17, 0.08, 0], [0, 0.5, 1]); x.beginPath(); x.arc(0, 0, 32, 0, 7); x.fill(); x.restore(); } });
  at(1, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -46); x.bezierCurveTo(36, -30, 34, 16, 0, 40); x.bezierCurveTo(-34, 16, -36, -30, 0, -46); x.fill(); x.strokeStyle = 'rgba(150,150,150,.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -44); x.lineTo(0, 54); for (let i = -2; i < 3; i++) { x.moveTo(0, i * 13); x.lineTo(20, i * 13 - 12); x.moveTo(0, i * 13); x.lineTo(-20, i * 13 - 12); } x.stroke(); });
  at(2, () => { x.fillStyle = rg(40, [1, 0.85, 0], [0, 0.35, 1]); x.beginPath(); x.arc(0, 0, 40, 0, 7); x.fill(); });
  at(3, () => { x.fillStyle = rg(34, [0.95, 0.55, 0.15, 0], [0, 0.45, 0.8, 1]); x.beginPath(); x.ellipse(0, 0, 20, 34, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(-5, -10, 5, 0, 7); x.fill(); });
  at(4, () => { x.fillStyle = rg(60, [1, 0.6, 0], [0, 0.18, 1]); x.beginPath(); x.ellipse(0, 0, 60, 9, 0, 0, 7); x.fill(); x.beginPath(); x.arc(0, 0, 16, 0, 7); x.fill(); });
  at(5, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-40, -8); x.lineTo(34, -14); x.lineTo(44, 4); x.lineTo(-20, 13); x.fill(); x.fillStyle = 'rgba(140,140,140,.7)'; x.fillRect(-32, 0, 64, 4); });
  at(6, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 42); x.bezierCurveTo(-62, 0, -44, -48, 0, -20); x.bezierCurveTo(44, -48, 62, 0, 0, 42); x.fill(); x.fillStyle = 'rgba(255,255,255,.5)'; });
  at(7, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 19 : 46, a = -Math.PI / 2 + (i * Math.PI) / 5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  at(8, () => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0, 13, 46, 0.2, 0, 7); x.fill(); x.strokeStyle = 'rgba(160,160,160,.9)'; x.lineWidth = 2; x.beginPath(); x.moveTo(9, -44); x.lineTo(-10, 54); x.stroke(); });
  at(9, () => { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.stroke(); x.lineWidth = 12; x.strokeStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.stroke(); });
  at(10, () => { x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(-4, -44); x.quadraticCurveTo(8, 0, -2, 44); x.stroke(); });
  at(11, () => { for (let i = 0; i < 18; i++) { x.save(); x.translate((R() - 0.5) * 40, (R() - 0.5) * 40); x.fillStyle = rg(38, [0.12, 0.05, 0], [0, 0.6, 1]); x.beginPath(); x.arc(0, 0, 38, 0, 7); x.fill(); x.restore(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export function create(G) {
  const MAX = 1400, geo = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(1, 1); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aMisc = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); for (const a of [aPos, aCol, aMisc]) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPos', aPos); geo.setAttribute('aCol', aCol); geo.setAttribute('aMisc', aMisc);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...globalUniforms(G), map: { value: atlas() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: GLSL_GLOBALS + /* glsl */`
      attribute vec4 aPos, aCol, aMisc; varying vec2 vUv; varying vec4 vCol; varying vec3 vWP; varying float vLit;
      void main(){ float c = aMisc.x; vec2 cell = vec2(mod(c,4.0), floor(c/4.0)); vUv = (vec2(uv.x, 1.0-uv.y) + cell) / vec2(4.0,3.0); vUv.y = 1.0 - vUv.y; vCol = aCol; vLit = aMisc.w;
        float a = aMisc.y, s = sin(a), co = cos(a); vec2 q = mat2(co,-s,s,co) * position.xy; vec4 mv;
        if (aMisc.z > 1.5) { vec3 w = aPos.xyz + vec3(q.x, 0.0, q.y) * aPos.w; vWP = w; mv = viewMatrix * vec4(w,1.0); }
        else { float fl = aMisc.z > 0.5 ? abs(cos(a*2.7 + aPos.y*3.0))*0.85+0.15 : 1.0; q.x *= fl; mv = viewMatrix * vec4(aPos.xyz,1.0); mv.xy += q * aPos.w; vWP = aPos.xyz; }
        vCol.a *= smoothstep(0.35, 1.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: GLSL_GLOBALS + GLSL_FOG + /* glsl */`
      uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying vec3 vWP; varying float vLit;
      void main(){ vec4 t = texture2D(map, vUv); float al = t.a * vCol.a; if (al < 0.004) discard; vec3 light = uSkyAmb.rgb*uSkyAmb.w*0.31831 + uSunCol.rgb*uSunCol.w*0.31831*0.55; vec3 c = t.rgb * vCol.rgb * mix(vec3(1.0), light, vLit); c = applyFog(c, vWP); gl_FragColor = vec4(c, al);
      #include <tonemapping_fragment>
      

      #include <colorspace_fragment>
      
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 20; G.scene.add(mesh);
  const L = []; const R = Math.random;
  // tracers
  const TR = 40, tg = new THREE.BufferGeometry(), tp = new Float32Array(TR * 18), ta = new Float32Array(TR * 6); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('a', new THREE.BufferAttribute(ta, 1).setUsage(THREE.DynamicDrawUsage)); const tm = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0);}', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(vec3(1.0,0.96,0.88)*1.3, v*0.55);}' })); tm.frustumCulled = false; tm.renderOrder = 21; G.scene.add(tm); const trails = [];
  const api = {
    /** Emit n particles. o: {x,y,z, n, kind, color:[r,g,b], alpha, size, grow, life, speed, up, spread, gravity, drag, vx,vy,vz, flat, flutter, lit, spin, jitter} */
    burst(o) { const n = Math.ceil((o.n ?? 8) * G.quality.particles); for (let i = 0; i < n && L.length < MAX; i++) { const a = R() * 6.283, e = (o.spread ?? 1), sp = (o.speed ?? 2) * (0.4 + R() * 0.9), j = o.jitter ?? 0.15; const c = o.color || [1, 1, 1], v = 1 - R() * (o.vary ?? 0.25); L.push({ x: o.x + (R() - 0.5) * j, y: o.y + (R() - 0.5) * j, z: o.z + (R() - 0.5) * j, vx: (o.vx || 0) + Math.cos(a) * sp * e, vy: (o.vy || 0) + (o.up ?? 1) * sp * R(), vz: (o.vz || 0) + Math.sin(a) * sp * e, s: (o.size ?? 0.3) * (0.6 + R() * 0.8), gr: o.grow ?? 0, life: (o.life ?? 1) * (0.6 + R() * 0.8), t: 0, k: CELLS.indexOf(o.kind || 'puff'), r: c[0] * v, g: c[1] * v, b: c[2] * v, al: o.alpha ?? 1, gv: o.gravity ?? 0, dr: o.drag ?? 1.5, ang: R() * 6.283, sp: (o.spin ?? 1) * (R() - 0.5) * 4, mode: o.flat ? 2 : o.flutter ? 1 : 0, lit: o.lit ?? 1, ground: o.ground ?? false }); } },
    trail(b) { trails.push({ b, t: 0, life: 0.55, x: b.ox, y: b.oy, z: b.oz, ex: b.x, ey: b.y, ez: b.z }); if (trails.length > TR) trails.shift(); },
    update(dt) {
      const wind = G.u.uWind.value; let n = 0; const P = aPos.array, C = aCol.array, M = aMisc.array; const cam = G.camera.position;
      for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; } const d = Math.exp(-p.dr * dt), wx = wind[0] * wind[2] * 2.2, wz = wind[1] * wind[2] * 2.2, w = p.mode === 1 || p.lit && p.gv > -2 ? 1 - Math.exp(-0.9 * dt) : 0; p.vx = p.vx * d + (wx - p.vx) * w; p.vz = p.vz * d + (wz - p.vz) * w; p.vy = p.vy * d + p.gv * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.ang += p.sp * dt; p.s += p.gr * dt; if (p.ground) { const h = G.terrain.heightAt(p.x, p.z) + 0.03; if (p.y < h) { p.y = h; p.vx *= 0.6; p.vz *= 0.6; p.vy = 0; p.sp *= 0.8; } } }
      if (L.length > 1) L.sort((a, b) => ((b.x - cam.x) ** 2 + (b.y - cam.y) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.y - cam.y) ** 2 + (a.z - cam.z) ** 2));
      for (const p of L) { const f = p.t / p.life, fade = Math.min(1, f * 8) * (1 - f) ** 0.8, o = n * 4; P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s; C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; C[o + 3] = p.al * fade; M[o] = p.k; M[o + 1] = p.ang; M[o + 2] = p.mode; M[o + 3] = p.lit; n++; }
      geo.instanceCount = n; mesh.visible = n > 0; if (n) for (const a of [aPos, aCol, aMisc]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
      let v = 0; for (let i = trails.length - 1; i >= 0; i--) { const q = trails[i]; q.t += dt; if (q.b) { q.ex = q.b.x; q.ey = q.b.y; q.ez = q.b.z; if (!q.b.alive) q.b = null; } if (q.t > q.life) { trails.splice(i, 1); continue; } const dx = q.ex - q.x, dy = q.ey - q.y, dz = q.ez - q.z; const mx = (q.x + q.ex) / 2 - cam.x, my = (q.y + q.ey) / 2 - cam.y, mz = (q.z + q.ez) / 2 - cam.z; let sx = dy * mz - dz * my, sy = dz * mx - dx * mz, sz = dx * my - dy * mx; const l = Math.hypot(sx, sy, sz) || 1, w = 0.018 + q.t * 0.05; sx *= w / l; sy *= w / l; sz *= w / l; const al = 1 - q.t / q.life; const A = [q.x + sx, q.y + sy, q.z + sz], B = [q.x - sx, q.y - sy, q.z - sz], c = [q.ex + sx, q.ey + sy, q.ez + sz], D = [q.ex - sx, q.ey - sy, q.ez - sz]; tp.set([...A, ...B, ...c, ...c, ...B, ...D], v * 18); ta.set([al * 0.15, al * 0.15, al, al, al * 0.15, al], v * 6); v++; }
      tg.setDrawRange(0, v * 6); tm.visible = v > 0; if (v) { tg.attributes.position.needsUpdate = tg.attributes.a.needsUpdate = true; }
    },
    clear() { L.length = 0; trails.length = 0; },
  };
  // --- default reactions to game events ---
  const E = G.events, SURF = { grass: [0.34, 0.33, 0.18], forest: [0.25, 0.19, 0.12], road: [0.55, 0.49, 0.4], rock: [0.5, 0.48, 0.45], mud: [0.2, 0.15, 0.1], sand: [0.66, 0.58, 0.42], snow: [0.95, 0.97, 1] };
  const splash = (x, y, z, k) => { api.burst({ x, y, z, n: 22 * k, kind: 'drop', color: [0.8, 0.88, 0.95], size: 0.12, speed: 3.6 * Math.sqrt(k), up: 1.7, spread: 0.6, gravity: -9, drag: 0.4, life: 0.8, alpha: 0.85 }); api.burst({ x, y: y + 0.03, z, n: 3, kind: 'ring', color: [0.85, 0.9, 0.95], size: 0.7 * k, grow: 2.6, speed: 0, life: 1.3, flat: true, alpha: 0.5, drag: 0, jitter: 0.02 }); G.ground?.splash?.(x, z, k); };
  api.splash = splash;
  /** The three big ones by name, for the replay film as well. hoof: {x, z, surface, running}  hit: {x, y, z} at his feet  land: {kind, speed, x, y, z} */
  api.hoof = (e) => { const y = G.terrain.heightAt(e.x, e.z); if (e.surface === 'water') return splash(e.x, Math.max(0, G.terrain.waterHeightAt(e.x, e.z)), e.z, e.running ? 0.8 : 0.3); if (e.running) { api.burst({ x: e.x, y: y + 0.08, z: e.z, n: 4, kind: 'puff', color: SURF[e.surface], size: 0.55, grow: 1.1, speed: 1.2, up: 0.7, life: 0.9, alpha: e.surface === 'snow' ? 0.8 : 0.34, gravity: -0.3 }); api.burst({ x: e.x, y: y + 0.1, z: e.z, n: 4, kind: 'chip', color: SURF[e.surface], size: 0.09, speed: 3, up: 1.3, life: 0.7, gravity: -9, ground: true }); } };
  E.on('player:step', (e) => { api.hoof(e); if (e.surface !== 'water') G.ground?.mark?.(e.x, e.z, e.yaw, 'hoof'); });
  E.on('player:paw', () => { const p = G.player; api.burst({ x: p.pos.x + p.fwd.x, y: p.pos.y + 0.1, z: p.pos.z + p.fwd.z, n: 10, kind: 'puff', color: SURF[G.terrain.surfaceAt(p.pos.x, p.pos.z, G.env.snowCover)] || SURF.grass, size: 0.6, grow: 0.9, speed: 1.6, life: 1, alpha: 0.4 }); });
  const LITTER = [['leaf', [0.85, 0.52, 0.1], 0.17], ['flake', [0.95, 0.97, 1], 0.14], ['needle', [0.33, 0.42, 0.15], 0.22], ['needle', [0.36, 0.4, 0.16], 0.22]];   // what lies about, by season
  /** Dust out of a jacket, and most of what he was standing in. It leaves together with him, or the moose would run past it before anybody has seen it. */
  api.hit = ({ x, y, z, body }) => {
    const s = G.terrain.surfaceAt(x, z, G.env.snowCover), soft = s === 'grass' || s === 'forest' || s === 'snow', [kind, color, size] = LITTER[s === 'snow' ? 1 : G.env.season === 1 ? 0 : G.env.season], vx = (body?.vel.x || 0) * 0.9, vz = (body?.vel.z || 0) * 0.9; api.burst({ x, y: y + 1.25, z, vx, vz, n: 5, kind: 'puff', color: [0.5, 0.46, 0.38], size: 0.3, grow: 1.5, speed: 2.4, life: 0.6, alpha: 0.2, jitter: 0.5 }); if (s === 'water') return splash(x, Math.max(0, G.terrain.waterHeightAt(x, z)), z, 1.2);
    api.burst({ x, y: y + 0.15, z, vx, vz, n: 8, kind: 'puff', color: SURF[s] || SURF.grass, size: 0.45, grow: 1.4, speed: 2.8, up: 0.5, life: 0.9, alpha: s === 'snow' ? 0.6 : 0.3, jitter: 0.6 }); api.burst({ x, y: y + 0.25, z, vx, vz, n: 9, kind: 'chip', color: SURF[s] || SURF.grass, size: 0.08, speed: 4.5, up: 1.3, life: 1.2, gravity: -9, drag: 0.5, jitter: 0.5, ground: true });
    if (soft) api.burst({ x, y: y + 0.4, z, vx, vz, n: 36, kind, color, vary: 0.6, size, speed: 5.5, up: 1.6, spread: 0.7, life: 1.8, gravity: -3.4, drag: 1.2, spin: 4, jitter: 1.3, flutter: kind === 'leaf', ground: true });
  }; E.on('launch:start', api.hit);
  api.land = (e) => { if (e.kind === 'water') splash(e.x, Math.max(0, G.terrain.waterHeightAt(e.x, e.z)), e.z, clamp(e.speed / 5, 0.4, 2.4)); else if (e.kind === 'ground' && e.speed > 3) { const s = G.terrain.surfaceAt(e.x, e.z, G.env.snowCover); api.burst({ x: e.x, y: G.terrain.heightAt(e.x, e.z) + 0.1, z: e.z, n: e.speed, kind: 'puff', color: SURF[s] || SURF.grass, size: 0.6, grow: 1.3, speed: 1.8, life: 0.8, alpha: s === 'snow' ? 0.8 : 0.35 }); } }; E.on('body:contact', api.land);
  E.on('bullet:fire', (b) => { if (b.kind === 'flash') return; api.trail(b); api.burst({ x: b.x + b.dx * 0.3, y: b.y + b.dy * 0.3, z: b.z + b.dz * 0.3, n: 3, kind: 'spark', color: [1, 0.75, 0.35], size: 0.9, speed: 0.4, life: 0.09, lit: 0 }); api.burst({ x: b.x + b.dx * 0.5, y: b.y + b.dy * 0.5, z: b.z + b.dz * 0.5, n: 6, kind: 'smoke', color: [0.85, 0.85, 0.85], size: 0.35, grow: 0.9, speed: 0.7, vx: b.dx * 2.5, vz: b.dz * 2.5, life: 1.3, alpha: 0.5 }); });
  E.on('bullet:hit', ({ pos, what }) => { if (what === 'player') return; const wood = what === 'tree' || what === 'building'; api.burst({ ...pos, n: 8, kind: 'chip', color: wood ? [0.72, 0.52, 0.32] : [0.35, 0.28, 0.2], size: 0.1, speed: 3.4, up: 1, life: 0.8, gravity: -9, ground: true }); api.burst({ ...pos, n: 4, kind: 'puff', color: wood ? [0.7, 0.6, 0.45] : [0.45, 0.38, 0.28], size: 0.35, grow: 0.9, speed: 0.8, life: 0.7, alpha: 0.5 }); });
  E.on('bullet:deflect', ({ pos }) => api.burst({ ...pos, n: 14, kind: 'spark', color: [1, 0.85, 0.5], size: 0.2, speed: 6, life: 0.3, lit: 0, gravity: -6 }));
  E.on('hearts', (e) => api.burst({ x: e.x, y: e.y, z: e.z, n: e.n ?? 6, kind: 'heart', color: [1, 0.35, 0.45], size: 0.22, speed: 0.7, up: 1.6, spread: 0.5, life: 1.6, gravity: 0.5, lit: 0, spin: 0.3 }));
  return api;
}
