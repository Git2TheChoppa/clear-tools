// Things people drop, throw, wear and leave lying about. Small merged meshes with painted vertices, one shared material, and physics boxes.
import * as THREE from 'three';
import { clamp, damp, dist2, fwdX, fwdZ, yawTo, TAU } from '../../core/math.js';

const MAX_LOOSE = 16, LIFE = 26;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
/** parts: [geometry, colour, x, y, z, rx, ry, rz, scale]. -> one geometry with vertex colours. */
function weld(parts) {
  const pos = [], nor = [], col = []; for (const [g0, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; g.applyMatrix4(M.compose(V.set(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), S.setScalar(s))); C.setHex(color); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) col.push(C.r, C.g, C.b); g.dispose(); if (g !== g0) g0.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return out;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (a, b, h, n = 10, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);

/** name -> [half size for physics x,y,z, kg, how to build it] */
const SHAPES = {
  can: [0.034, 0.06, 0.034, 0.2, () => [[tube(0.033, 0.033, 0.105, 12), 0xc8ccd0], [tube(0.0335, 0.0335, 0.07, 12, true), 0x9c1f1a], [tube(0.026, 0.026, 0.112, 10), 0xaeb3b8]]],
  hat: [0.13, 0.07, 0.15, 0.4, (c) => [[new THREE.SphereGeometry(0.115, 12, 6, 0, TAU, 0, Math.PI / 2), c, 0, -0.03, 0.02], [tube(0.118, 0.118, 0.025, 14), c, 0, -0.035, 0.02], [box(0.17, 0.012, 0.11), c, 0, -0.038, -0.13, 0.12]]],
  rifle: [0.05, 0.08, 0.55, 3, () => [[box(0.045, 0.1, 0.34), 0x4a2f1b, 0, -0.02, 0.38, 0.1], [box(0.04, 0.06, 0.4), 0x4a2f1b, 0, 0, 0.04], [tube(0.011, 0.012, 0.66, 8), 0x1b1c1e, 0, 0.03, -0.32, Math.PI / 2], [box(0.03, 0.045, 0.2), 0x232528, 0, 0.045, 0.1], [tube(0.02, 0.02, 0.24, 8), 0x16171a, 0, 0.09, 0.05, Math.PI / 2]]],
  sandwich: [0.07, 0.035, 0.07, 0.3, () => [[box(0.13, 0.022, 0.12), 0xc99a5b, 0, 0.022, 0], [box(0.135, 0.01, 0.125), 0x4f8a2f, 0, 0.007, 0, 0, 0.2], [box(0.128, 0.012, 0.118), 0xc4695e, 0, -0.004, 0], [box(0.13, 0.022, 0.12), 0xbf8f50, 0, -0.021, 0]]],
  phone: [0.04, 0.012, 0.075, 0.2, () => [[box(0.072, 0.009, 0.148), 0x0c0d10], [box(0.064, 0.002, 0.136), 0x5b86b8, 0, 0.0055, 0]]],
  clipboard: [0.11, 0.012, 0.15, 0.4, () => [[box(0.22, 0.008, 0.3), 0x6b4a2c], [box(0.2, 0.004, 0.27), 0xf0ece0, 0, 0.006, 0.01], [box(0.07, 0.014, 0.03), 0xb8bcc0, 0, 0.01, -0.135]]],
};
const drone = () => [[box(0.16, 0.05, 0.22), 0x15171a], [new THREE.SphereGeometry(0.035, 8, 6), 0x050607, 0, -0.035, -0.1], ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [[box(0.24, 0.014, 0.022), 0x24272b, x * 0.14, 0.02, z * 0.13, 0, -x * z * 0.72], [tube(0.105, 0.105, 0.004, 14), 0x6d7378, x * 0.23, 0.045, z * 0.2]]))];
const jaw = (n = 7) => [[new THREE.TorusGeometry(0.27, 0.014, 5, 16, Math.PI), 0x3a322c], ...Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI; return [new THREE.ConeGeometry(0.014, 0.06, 4), 0x57504a, Math.cos(a) * 0.255, Math.sin(a) * 0.255, 0, 0, 0, a + Math.PI / 2]; })];

export function createGear(H) {
  const { G } = H, P = G.player, loose = [], traps = [], drones = new Set(), cache = new Map(); let mat, metal, beamMat, beamGeo;
  const material = () => (mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })), steel = () => (metal ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55 }));
  const shape = (key, make) => { let g = cache.get(key); if (!g) cache.set(key, (g = weld(make()))); return g; };
  const mesh = (geo, m = material()) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; G.scene.add(q); return q; };
  const drop = (i) => { const it = loose[i]; G.physics.remove(it.body); G.scene.remove(it.mesh); loose.splice(i, 1); };

  const api = {
    traps,
    /** Something small goes flying. at = {x,y,z}, v = velocity in m/s. */
    toss(kind, at, v, { color = 0x555555, spin = 9 } = {}) {
      const [hx, hy, hz, mass, make] = SHAPES[kind]; if (loose.length >= MAX_LOOSE) drop(0); const m = mesh(shape(kind + (kind === 'hat' ? color : ''), () => make(color))); const body = G.physics.add(G.physics.box({ x: at.x, y: at.y - hy, z: at.z, yaw: Math.random() * TAU, hx: Math.max(hx, 0.05), hy: Math.max(hy, 0.045), hz: Math.max(hz, 0.05), mass }));
      const r = () => (Math.random() - 0.5) * spin; body.setVelocity(v.x, v.y, v.z, r(), r(), r()); const it = { kind, mesh: m, body, t: 0 }; loose.push(it); return it;
    },
    /** Just the mesh, for pinning onto somebody. */
    model(kind) { const m = new THREE.Mesh(shape(kind, () => SHAPES[kind][4]()), material()); m.castShadow = true; return m; },
    /** Picked up again. */
    take(it) { const i = loose.indexOf(it); if (i >= 0) drop(i); },
    /** Whatever was on or in somebody parts company with them, roughly the way they are going. */
    shed(a, kind, k = 1) { const d = P.pos, l = dist2(a.pos.x, a.pos.z, d.x, d.z) || 1, x = (a.pos.x - d.x) / l, z = (a.pos.z - d.z) / l; const r = () => (Math.random() - 0.5) * 2; return api.toss(kind, { x: a.pos.x, y: a.pos.y + a.eyeH + 0.1, z: a.pos.z }, { x: x * 3 * k + r(), y: 3.4 * k + Math.random() * 1.5, z: z * 3 * k + r() }, { color: a.def.outfit.hatColor ?? 0x5b5136 }); },
    hat(a, k) { if (a.hatless || a.model.hat === false || (a.def.outfit.hat || 'none') === 'none' || a.def.outfit.hat === 'hood') return; a.hatless = true; a.model.setHat?.(false); return api.shed(a, 'hat', k); },
    /** The gun itself, thrown at you with great conviction and no aim. */
    hurl(a) { const d = Math.max(3, a.dist), t = d / 13, sx = fwdZ(a.yaw) * a.side, sz = -fwdX(a.yaw) * a.side; a.disarm(); const x = P.pos.x + sx * 2.2 - a.pos.x, z = P.pos.z + sz * 2.2 - a.pos.z; return api.toss('rifle', { x: a.pos.x + fwdX(a.yaw) * 0.5, y: a.pos.y + 1.7, z: a.pos.z + fwdZ(a.yaw) * 0.5 }, { x: x / t, y: 3.2, z: z / t }, { spin: 16 }); },

    // ---- bear traps ----
    trap(x, z, by) {
      const y = G.terrain.heightAt(x, z), n = G.terrain.normalAt(x, z), g = new THREE.Group(); g.position.set(x, y + 0.02, z); g.quaternion.setFromUnitVectors(V.set(0, 1, 0), S.set(n.x, n.y, n.z)); const base = new THREE.Mesh(shape('trap', () => [[tube(0.09, 0.09, 0.02, 12), 0x6a5a48, 0, 0.03], [box(0.6, 0.02, 0.05), 0x3a322c, 0, 0.012], [box(0.05, 0.02, 0.62), 0x3a322c, 0, 0.012]]), steel()), j = [0, 1].map((i) => { const m = new THREE.Mesh(shape('jaw', jaw), steel()); m.rotation.y = i ? Math.PI : 0; const h = new THREE.Group(); h.add(m); m.rotation.x = 0; h.rotation.y = i ? Math.PI : 0; m.rotation.y = 0; m.rotation.x = 1.45; g.add(h); return m; });
      const flag = new THREE.Mesh(shape('flag', () => [[tube(0.008, 0.01, 0.85, 5), 0xd8d2c0, 0.42, 0.42, 0], [box(0.24, 0.14, 0.006), 0xff5a12, 0.54, 0.76, 0]]), material()); for (const m of [base, flag, ...j]) { m.castShadow = true; } g.add(base, flag); G.scene.add(g); const t = { x, z, y, by, group: g, jaws: j, flag, shut: 0, sprung: false, t: 0, live: 1.2 }; traps.push(t); if (traps.length > 5) removeTrap(0); return t;
    },

    // ---- drone ----
    drone(owner) { const m = mesh(shape('drone', drone)); const d = { mesh: m, owner, t: Math.random() * 9, x: owner.pos.x, y: owner.pos.y + 3, z: owner.pos.z, vx: 0, vz: 0, body: null }; m.position.set(d.x, d.y, d.z); drones.add(d); return d; },

    // ---- headlamps ----
    beam() {
      beamGeo ??= (() => { const g = tube(0.04, 1.9, 11, 18, true); g.translate(0, -5.5, 0); g.rotateX(Math.PI / 2); return g; })();
      beamMat ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying float l; varying float e; void main(){ l = -position.z / 11.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); e = abs(dot(n, normalize(-v.xyz))); gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform float k; varying float l; varying float e; void main(){ float a = pow(1.0 - clamp(l, 0.0, 1.0), 2.4) * e * e * e * k; gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * a, 1.0); }' });
      const m = new THREE.Mesh(beamGeo, beamMat); m.frustumCulled = true; m.renderOrder = 5; return m;
    },

    update(dt) {
      for (let i = loose.length - 1; i >= 0; i--) { const it = loose[i]; it.t += dt; if (!it.body.settled || it.t < 0.2) it.body.pose(it.mesh); if (it.t > LIFE) { it.mesh.scale.multiplyScalar(Math.exp(-6 * dt)); if (it.mesh.scale.x < 0.05) drop(i); } }
      for (let i = traps.length - 1; i >= 0; i--) stepTrap(traps[i], dt, i); for (const d of drones) fly(d, dt); if (beamMat) beamMat.uniforms.k.value = 0.1 * clamp((G.env.night - 0.35) * 2.2);
    },
    clear() { while (loose.length) drop(0); while (traps.length) removeTrap(0); for (const d of drones) land(d); },
  };

  // One of each material where the loading screen finds it, so that no shader has to be built in the middle of a fight.
  const kit = new THREE.Group(); kit.visible = false; kit.add(api.model('rifle'), new THREE.Mesh(shape('jaw', jaw), steel()), api.beam()); G.scene.add(kit);

  function removeTrap(i) { const t = traps[i]; G.scene.remove(t.group); traps.splice(i, 1); }
  function snap(t) { t.sprung = true; t.t = 0; t.flag.rotation.z = 0.5; G.fx.burst({ x: t.x, y: t.y + 0.15, z: t.z, n: 8, kind: 'puff', color: [0.3, 0.25, 0.2], size: 0.25, grow: 1.5, life: 0.6, speed: 1.6, up: 0.6, spread: 1 }); }
  function stepTrap(t, dt, i) {
    t.t += dt; if (t.sprung) { if (t.shut < 1) { t.shut = Math.min(1, t.shut + dt * 14); for (const j of t.jaws) j.rotation.x = 1.45 * (1 - t.shut) + 0.06; } if (t.t > 20 && dist2(t.x, t.z, P.pos.x, P.pos.z) > 40) removeTrap(i); return; }
    if ((t.live -= dt) > 0) return;
    if (P.alive && P.grounded && !H.engaged() && dist2(t.x, t.z, P.pos.x, P.pos.z) < 0.85) { snap(t); H.trapPlayer(t); return; }
    for (const a of H.people) if (a.alive && a !== t.by && a.stage !== 'down' && !a.perched && a.dist < 70 && dist2(t.x, t.z, a.pos.x, a.pos.z) < 0.4) { snap(t); a.go('react', 'trap'); return; }
  }
  function land(d) { if (d.body) G.physics.remove(d.body); G.scene.remove(d.mesh); drones.delete(d); }
  /** Hovers over its owner's shoulder, sweeps out to film you, and falls out of the sky when nobody is holding the controls. */
  function fly(d, dt) {
    d.t += dt; const o = d.owner; if (d.body) { d.body.pose(d.mesh); if ((d.fall += dt) > 20) land(d); return; }
    if (o.removed || (o.launchedAt && o.stage !== 'down')) { if (o.removed && !o.launchedAt) return land(d); d.fall = 0; d.body = G.physics.add(G.physics.box({ x: d.x, y: d.y, z: d.z, hx: 0.24, hy: 0.05, hz: 0.22, mass: 1.2 })); d.body.setVelocity(d.vx, -0.5, d.vz, 5, 9, 3); return; }
    const film = d.at || o, up = film === o ? 2.6 : 5.2, r = film === o ? 2.4 : 5.5, a = d.t * (film === o ? 0.5 : 0.7); const c = o.body && o.launchedAt ? o.body.com : film.pos; const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, y = Math.max(c.y, G.terrain.heightAt(x, z)) + up + Math.sin(d.t * 2.1) * 0.18; const k = 1.7;
    const nx = damp(d.x, x, k, dt), nz = damp(d.z, z, k, dt); d.vx = (nx - d.x) / dt; d.vz = (nz - d.z) / dt; d.x = nx; d.z = nz; d.y = damp(d.y, y, k, dt); d.mesh.position.set(d.x, d.y, d.z); d.mesh.rotation.set(clamp(d.vz * 0.05, -0.4, 0.4), yawTo(d.x, d.z, c.x, c.z), clamp(-d.vx * 0.05, -0.4, 0.4));
  }
  return api;
}
