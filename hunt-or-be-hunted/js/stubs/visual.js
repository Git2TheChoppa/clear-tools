// Minimal stand-ins for every visual module. Used as a safety net if a module fails to load, by fast simulations, and as the reference
// implementation of each module's public API. If you own a module, match these method names and semantics exactly.
import * as THREE from 'three';
import { RNG, fwdX, fwdZ, clamp, lerp, hash2 } from '../core/math.js';
import { WORLD, STANDS } from '../world/layout.js';
import { HUMAN_JOINTS, HUMAN_REST } from '../world/physics.js';

const lam = (c) => new THREE.MeshLambertMaterial({ color: c });

export const stubs = {
  /** Screen effects + final image. The stub draws nothing fancy. */
  post(G) { return { fx: { hurt: 0, sniff: 0, speed: 0, underwater: 0, drunk: 0, trippy: 0, flash: 0, fade: 0, desat: 0, lowHp: 0, mooseVision: 0, focus: 0, wet: 0 }, exposure: 1, update() {}, render({ scene = G.scene, camera = G.camera, vm = G.vm.visible, overlay = true } = {}) { const r = G.renderer; r.setRenderTarget(null); r.autoClear = true; r.render(scene, camera); r.autoClear = false; if (vm) { r.clearDepth(); r.render(G.vm.scene, G.vm.camera); } if (overlay) r.render(G.overlay, camera); r.autoClear = true; }, snapshot(cam, w = 960, h = 640) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d'); return c; } }; },
  /** env: lighting, sky, weather. Reads env.tod / env.target*, writes lights and G.u.* every frame. */
  sky(G) {
    const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -60; c.right = c.top = 60; c.far = 300; G.scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0x9fc0e8, 0x4a4030, 1.2); G.scene.add(hemi); G.scene.fog = new THREE.FogExp2(0x9fb4c4, 0.004); G.scene.background = new THREE.Color(0x9fb4c4);
    const vs = new THREE.DirectionalLight(0xffffff, 2.5), vh = new THREE.HemisphereLight(0x9fc0e8, 0x4a4030, 1.4); G.vm.scene.add(vs, vs.target, vh);
    return { sun, update(dt) { const e = G.env, a = ((e.tod - 6) / 12) * Math.PI, el = Math.sin(a); const day = clamp(el * 3 + 0.25); e.night = 1 - day; e.sunDir.set(Math.cos(a), Math.max(0.08, el * 0.7), 0.45).normalize(); sun.intensity = 0.3 + 3 * day; sun.position.copy(G.camera.position).addScaledVector(e.sunDir, 140); sun.target.position.copy(G.camera.position); vs.position.copy(e.sunDir); G.u.uSunDir.value.set([e.sunDir.x, e.sunDir.y, e.sunDir.z, day]); G.u.uFogCol.value.set([0.35 * day + 0.03, 0.46 * day + 0.04, 0.56 * day + 0.07, 0.004]); G.u.uFogSun.value.set([0.3 * day, 0.2 * day, 0.1 * day, 8]); G.scene.background.setRGB(0.35 * day + 0.03, 0.46 * day + 0.04, 0.56 * day + 0.07); hemi.intensity = 0.25 + 1.1 * day; } };
  },
  /** Ground and water meshes. */
  ground(G) {
    const n = 260, g = new THREE.PlaneGeometry(WORLD.size, WORLD.size, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3); const T = G.terrain;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, T.heightAt(x, z)); const f = T.forestAt(x, z), r = T.rockAt(x, z), rd = T.roadAt(x, z), w = T.wetAt(x, z); const c = [lerp(lerp(0.30, 0.16, f), 0.38, Math.max(r, rd)), lerp(lerp(0.32, 0.20, f), 0.36, Math.max(r, rd)), lerp(lerp(0.12, 0.09, f), 0.33, Math.max(r, rd))]; col.set(c.map((v) => v * (1 - w * 0.4)), i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = true; G.scene.add(m);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.size, WORLD.size).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x27465c, transparent: true, opacity: 0.86, shininess: 90 })); w.position.y = 0; G.scene.add(w);
    return { update() {}, setSeason() {}, /** ripple / splash at a world point */ splash(x, z, strength) {}, /** hoof print or scuff decal */ mark(x, z, yaw, kind) {} };
  },
  /** Trees, bushes, grass, rocks, edibles. */
  veg(G) {
    const T = G.terrain, r = new RNG(4242), trees = [], edibles = []; const P = [];
    const place = (x, z, big) => { const f = T.forestAt(x, z); if (!big && r.next() > f * 0.75) return; if (T.waterDepthAt(x, z) > 0) return; const dec = r.next() < T.decidAt(x, z), s = big ? 1.5 : r.range(0.7, 1.25); const t = { id: trees.length, x, z, y: T.heightAt(x, z), r: (big ? 0.34 : 0.2) * s, h: (dec ? 11 : 15) * s, kind: dec ? 'birch' : 'spruce', scale: s, standing: true }; t.col = G.colliders.addCylinder({ x, z, r: t.r, h: t.h, y: t.y, kind: 'tree', ref: t }); trees.push(t); };
    for (const s of STANDS) place(s.x, s.z, true);
    for (let i = 0; i < 9000; i++) { const x = r.range(-470, 470), z = r.range(-470, 470); if (Math.hypot(x, z) < 470) place(x, z); }
    for (let i = 0; i < 900; i++) { const x = r.range(-440, 440), z = r.range(-440, 440); if (T.waterDepthAt(x, z) > 0.8 || T.roadAt(x, z) > 0.2) continue; const wet = T.waterDepthAt(x, z) > 0.1; edibles.push({ id: i, kind: wet ? 'lily' : r.pick(['willow', 'willow', 'fireweed', 'aspen']), x, z, y: Math.max(T.heightAt(x, z), 0), r: 0.8, amount: 1, max: 1 }); }
    const im = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 1, 7).translate(0, 0.62, 0), lam(0x274a30), trees.length), tk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 1, 1, 6).translate(0, 0.5, 0), lam(0x5a4a3a), trees.length), m = new THREE.Matrix4(); im.castShadow = true;
    const c = new THREE.Color(); trees.forEach((t, i) => { m.makeScale(t.scale * (t.kind === 'birch' ? 1.2 : 1), t.h, t.scale * (t.kind === 'birch' ? 1.2 : 1)).setPosition(t.x, t.y, t.z); im.setMatrixAt(i, m); im.setColorAt(i, c.set(t.kind === 'birch' ? 0xd8a62e : 0x2d5238).multiplyScalar(r.range(0.75, 1.15))); m.makeScale(t.r, t.h * 0.5, t.r).setPosition(t.x, t.y, t.z); tk.setMatrixAt(i, m); }); im.frustumCulled = tk.frustumCulled = false; G.scene.add(im, tk);
    const em = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 0), lam(0x6f9a3a), edibles.length); edibles.forEach((e, i) => { m.makeScale(1, 0.8, 1).setPosition(e.x, e.y + 0.3, e.z); em.setMatrixAt(i, m); }); em.frustumCulled = false; G.scene.add(em);
    return {
      trees, edibles, sightDensity: 1, update() {}, setSeason() {},
      /** Knock a tree over away from (dx,dz). Removes its collider. */
      topple(t, dx, dz, force = 1) { if (!t.standing) return; t.standing = false; G.colliders.remove(t.col); m.makeScale(0, 0, 0); im.setMatrixAt(t.id, m); tk.setMatrixAt(t.id, m); im.instanceMatrix.needsUpdate = tk.instanceMatrix.needsUpdate = true; G.events.emit('tree:fall', { tree: t, dx, dz }); },
      shake(t, amount = 1) {},
      /** Nearest edible with food left. */
      nearestEdible(x, z, max = 3) { let b = null, bd = max; for (const e of edibles) if (e.amount > 0.05) { const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; b = e; } } return b; },
      /** Take a bite. Returns how much was eaten (0..amount). Visual shrinks. Regrows next season. */
      bite(e, amt = 0.34) { const a = Math.min(e.amount, amt); e.amount -= a; m.makeScale(e.amount, 0.8 * e.amount, e.amount).setPosition(e.x, e.y + 0.3, e.z); em.setMatrixAt(e.id, m); em.instanceMatrix.needsUpdate = true; return a; },
      /** 0..1 how hidden a big animal is when standing here. */
      coverAt(x, z) { return clamp(T.forestAt(x, z) * 0.8 + G.colliders.query(x, z, 3.2).length * 0.12); },
    };
  },
  /** Animal models: bull cow calf wolf bear, and costume (two men in a cheap moose suit). */
  creatures(G) {
    const size = { bull: [0.75, 1.0, 2.3, 0.95], cow: [0.62, 0.9, 2.1, 0.85], calf: [0.35, 0.5, 1.1, 0.55], wolf: [0.26, 0.36, 1.0, 0.45], bear: [0.8, 0.9, 1.9, 0.5], costume: [0.7, 0.9, 2.0, 0.85] };
    return {
      update() {},
      spawn(kind, o = {}) {
        const [w, h, l, leg] = size[kind] || size.bull, g = new THREE.Group(), mat = lam(o.color ?? (kind === 'wolf' ? 0x77736c : kind === 'bear' ? 0x4a3222 : 0x4a3626)); const add = (geo, x, y, z, m = mat) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
        add(new THREE.BoxGeometry(w, h, l), 0, leg + h / 2, 0); const head = add(new THREE.BoxGeometry(w * 0.45, h * 0.45, l * 0.42), 0, leg + h * 1.15, -l * 0.68); const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => add(new THREE.BoxGeometry(w * 0.2, leg, w * 0.2), a * w * 0.35, leg / 2, b * l * 0.38));
        const ant = new THREE.Group(); head.add(ant); g.scale.setScalar(o.scale ?? 1); G.scene.add(g);
        const model = {
          group: g, kind, height: (leg + h * 1.4) * (o.scale ?? 1), length: l * (o.scale ?? 1), sockets: { head, antlerL: head, antlerR: head, back: g },
          /** spec: {size 0..1.6, points, seed, velvet 0..1, left, right} */
          setAntlers(s) { ant.clear(); if (!s || !s.size) return; for (const sd of [-1, 1]) { if ((sd < 0 && s.left === false) || (sd > 0 && s.right === false)) continue; const q = new THREE.Mesh(new THREE.BoxGeometry(0.75 * s.size, 0.08, 0.5 * s.size), lam(0xc9ad7f)); q.position.set(sd * 0.55 * s.size, h * 0.35, 0); q.rotation.z = sd * 0.5; q.castShadow = true; ant.add(q); } },
          /** state: {speed m/s, turn rad/s, action: idle|graze|walk|run|charge|lock|kick|call|sniff|lie|swim|rear|hit, t, headPitch, headYaw, alert 0..1} */
          update(dt, st = {}) { const ph = (model.ph = (model.ph || 0) + dt * (2 + (st.speed || 0) * 1.6)); legs.forEach((q, i) => { q.rotation.x = Math.sin(ph + (i % 3 ? Math.PI : 0)) * Math.min(0.6, (st.speed || 0) * 0.14); }); head.position.y = leg + h * (st.action === 'graze' ? 0.3 : 1.15); head.rotation.y = st.headYaw || 0; head.rotation.x = -(st.headPitch || 0); },
          setVisible(v) { g.visible = v; }, headWorld(out = new THREE.Vector3()) { return head.getWorldPosition(out); }, dispose() { G.scene.remove(g); g.traverse((q) => q.geometry?.dispose()); },
        };
        model.setAntlers(o.antlers); return model;
      },
    };
  },
  /** People. */
  humans(G) {
    return {
      update() {},
      spawn(o = {}) {
        const g = new THREE.Group(), s = o.scale ?? 1, body = lam(o.jacket ?? 0x6b6a4a), vest = lam(o.vest ?? 0xff6a13), skin = lam(0xd9a27c); const add = (geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
        const torso = add(new THREE.CapsuleGeometry(0.2, 0.45, 4, 8), vest, 0, 1.18, 0), hd = add(new THREE.SphereGeometry(0.13, 10, 8), skin, 0, 1.64, 0), cap = add(new THREE.CylinderGeometry(0.13, 0.14, 0.09, 10), vest, 0, 1.75, 0); const lg = [-1, 1].map((d) => add(new THREE.CapsuleGeometry(0.085, 0.72, 3, 6), body, d * 0.11, 0.46, 0)); const gun = add(new THREE.BoxGeometry(0.05, 0.07, 1.0), lam(0x2a2622), 0.16, 1.32, -0.42);
        g.scale.setScalar(s); G.scene.add(g); let rag = null; const parts = [torso, hd, cap, ...lg, gun], rest = parts.map((q) => [q.position.clone(), q.quaternion.clone()]); const A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
        const model = {
          group: g, height: 1.8 * s, scale: s,
          /** state: {speed, action: idle|walk|run|aim|shoot|reload|eat|pee|phone|sit|call|panic|fall|crouch|wave|selfie|sleep, t, aimYaw, aimPitch, look} */
          update(dt, st = {}) { if (rag) { const P = (i, v) => v.set(rag.p[i * 3], rag.p[i * 3 + 1], rag.p[i * 3 + 2]); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1); P(1, A); P(2, B); torso.position.copy(A).add(B).multiplyScalar(0.5); torso.quaternion.setFromUnitVectors(up, A.sub(B).normalize()); P(0, hd.position); cap.position.copy(hd.position).y += 0.12; [[9, 13], [10, 14]].forEach(([a, b], i) => { P(a, A); P(b, B); lg[i].position.copy(A).add(B).multiplyScalar(0.5); lg[i].quaternion.setFromUnitVectors(up, A.sub(B).normalize()); }); gun.visible = false; return; } const ph = (model.ph = (model.ph || 0) + dt * (st.speed || 0) * 3.2); lg.forEach((q, i) => { q.rotation.x = Math.sin(ph + i * Math.PI) * Math.min(0.7, (st.speed || 0) * 0.25); }); gun.rotation.x = st.action === 'aim' || st.action === 'shoot' ? (st.aimPitch || 0) : 0.7; },
          /** World position of the gun muzzle / head. */
          muzzle(out = new THREE.Vector3()) { return out.set(0.16, 1.34, -0.95).applyMatrix4(g.matrixWorld); }, headWorld(out = new THREE.Vector3()) { return rag ? out.set(rag.p[0], rag.p[1], rag.p[2]) : out.set(0, 1.64, 0).applyMatrix4(g.matrixWorld); },
          /** Hand control to physics. vel in m/s, spin in rad/s. Returns the physics Body. */
          ragdoll({ vel, spin = { x: 0, y: 0, z: 0 }, onContact } = {}) { rag = G.physics.add(G.physics.humanoid({ x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y, scale: s, ref: model, onContact })); rag.setVelocity(vel.x, vel.y, vel.z, spin.x, spin.y, spin.z); model.body = rag; return rag; },
          /** Back on their feet at the ragdoll's resting place. */
          standUp() { if (!rag) return; const x = rag.com.x, z = rag.com.z; G.physics.remove(rag); rag = model.body = null; parts.forEach((q, i) => { q.position.copy(rest[i][0]); q.quaternion.copy(rest[i][1]); }); g.scale.setScalar(s); gun.visible = !!model.armed; g.position.set(x, G.terrain.heightAt(x, z), z); },
          armed: true, setArmed(v) { model.armed = v; gun.visible = v; }, setHat(v) { cap.visible = v; }, setInjuries(list) {}, setVisible(v) { g.visible = v; }, dispose() { if (rag) G.physics.remove(rag); G.scene.remove(g); g.traverse((q) => q.geometry?.dispose()); },
        };
        if (o.armed === false) model.setArmed(false);
        return model;
      },
    };
  },
  /** First-person rig: snout, antlers, ears, breath, things snagged on the rack. Lives in G.vm.scene in camera space (camera at origin looking down -Z). */
  viewmodel(G) {
    const fur = lam(0x4a3526), bone = lam(0xcbb088), root = new THREE.Group(); G.vm.scene.add(root); const sn = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.42, 6, 12).rotateX(Math.PI / 2), fur); sn.position.set(0, -0.36, -0.62); root.add(sn); const nose = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8), lam(0x1f1814)); nose.position.set(0, -0.345, -0.9); root.add(nose); const ant = new THREE.Group(); root.add(ant);
    const api = {
      root, setAntlers(s) { ant.clear(); if (!s?.size) return; for (const d of [-1, 1]) { if ((d < 0 && s.left === false) || (d > 0 && s.right === false)) continue; const q = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s.size, 0.03, 0.34), bone); q.position.set(d * (0.42 + 0.18 * s.size), 0.34, -0.5); q.rotation.z = d * 0.45; ant.add(q); for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.24 * s.size, 6), bone); t.position.set(d * (0.25 + i * 0.13 * s.size), 0.4 + i * 0.06 * s.size, -0.68); t.rotation.x = -0.9; ant.add(t); } } },
      setLoot(ids) {}, /** One-shot reactions. */ impact(strength = 1) { api._k = 0.12 * strength; }, snort() {}, bite() { api._b = 1; }, bellow() {}, splatter(kind, amount) {}, _k: 0, _b: 0,
      update(dt, P) { api._k *= Math.exp(-9 * dt); api._b *= Math.exp(-6 * dt); const low = Math.max(P.windup, P.charging ? 1 : 0); root.position.set(0, -0.05 * low + Math.sin(P.gait * 6.28) * 0.012 * Math.min(1, P.speed / 5), api._k); ant.rotation.x = -0.75 * low; ant.position.y = -0.22 * low; root.rotation.x = -api._b * 0.12; root.visible = !P.hideRig; },
    };
    return api;
  },
  /** Buildings, camps, vehicles, signs, tossable junk, tree stands. */
  props(G) {
    return {
      list: [], update() {}, setSeason() {},
      /** Put down a loose prop at run time. kind: decoy campfire cooler lawnchair backpack tripod horn. -> {kind, group, remove()} */
      place(kind, { x, z, y, yaw = 0 } = {}) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(kind === 'decoy' ? 0.06 : 0.5, kind === 'decoy' ? 1.7 : 0.45, kind === 'decoy' ? 2.2 : 0.4), lam(kind === 'decoy' ? 0x5a4433 : 0x9a3b2e)); m.position.y = kind === 'decoy' ? 0.9 : 0.22; g.add(m); g.position.set(x, y ?? G.terrain.heightAt(x, z), z); g.rotation.y = yaw; G.scene.add(g); return { kind, group: g, remove() { G.scene.remove(g); m.geometry.dispose(); } }; },
      /** The living room you hang in after death. enter({def, name, antlers, loot, moose, photos}) -> {scene, camera, update(rdt)}; exit() frees it. null = no room, the UI shows a plain screen. */
      room: null,
    };
  },
};
