// Everything people brought into the forest: cabins, tents, trucks, toilets. Places are laid out at load, modelled nearest first while nobody is
// looking, drawn as one batch each, and knocked about by props/ram.js. props/room.js is the living room you end up in if it goes wrong.
import * as THREE from 'three';
import { propTextures, paintSigns, refreshMaterials } from './props/surface.js';
import { createGlow } from './props/glow.js';
import { createRam } from './props/ram.js';
import { layOut } from './props/places.js';
import { createLoose } from './props/loose.js';
import { reach } from './props/contact.js';
import { createRoom } from './props/room.js';
import { smooth, yawTo, wrapPi } from '../core/math.js';

export function create(G) {
  const t0 = performance.now(); propTextures(G);
  const timers = [], list = [], floats = [], blinkers = [], gnomes = [], eye = new THREE.Vector3(1e9, 0, 0), frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  const W = { G, list, decks: [], stands: [], bit: 1 << G.env.season, later(t, fn) { timers.push({ t, fn }); }, opened }; W.glow = createGlow(W); W.ram = createRam(W);
  const { glow, ram } = W, setReach = () => { reach.value = low ? 40 : 90; };
  const sites = layOut(W), queue = sites.slice(), standing = list.length; let signs = true, job = null, dusk = -1, low = G.quality.tier === 'low';
  setReach(); bridges(G, W.decks); wear(G, sites); const loose = createLoose(W);

  // ---------- modelling, a little at a time ----------
  function opened(s) {
    for (const t of s.things) { glow.wire(t); if (t.how === 'float') floats.push(t); if (t.blink) blinkers.push(t); } if (s.gnome) gnomes.push(s); s.season(W.bit);
    dusk = -1; refill();
  }
  function refill() { list.length = standing; for (const s of sites) if (s.ready) for (const t of s.things) if (t.on && t.ref) list.push(t); list.push(...loose.all); }
  const open = (s) => { if (s.ready) return; for (const _ of s.steps ??= s.work()); queue.splice(queue.indexOf(s), 1); };
  /** Have everything within r metres of a spot ready to look at now. */
  function prepare(x, z, r = 90) {
    while (signs) signs = paintSigns(); if (!ram.bits.batch) ram.makeBits(); for (const s of queue.slice()) if (Math.hypot(s.x - x, s.z - z) - s.r < r) open(s);
  }
  /** A few milliseconds of work on whatever is nearest. */
  function progress(c, ms) {
    if (signs) { signs = paintSigns(); return; } if (!ram.bits.batch) { ram.makeBits(); job = debris(); } const until = performance.now() + ms;
    do { if (job) { if (job.next().done) job = null; } else if (queue.length) nearest(c); else return; } while (performance.now() < until);
  }
  function nearest(c) {
    let best = null, bd = 1e9; for (const s of queue) { const d = Math.hypot(s.x - c.x, s.z - c.z) - s.r - (s.reflect ? 260 : 0); if (d < bd) { bd = d; best = s; } }
    if ((best.steps ??= best.work()).next().done) queue.splice(queue.indexOf(best), 1);
  }
  function* debris() { yield* ram.bits.batch.work(); ram.bits.batch.build(); G.scene.add(ram.bits.batch.group); }

  // ---------- every frame ----------
  function update(dt) {
    const cam = G.camera, c = cam.position, q = G.quality; if (!Number.isFinite(c.x + c.y + c.z)) return; cam.updateMatrixWorld();
    if (Math.hypot(c.x - eye.x, c.z - eye.z) > 100) prepare(c.x, c.z); eye.copy(c); progress(c, G.state === 'play' ? 2 : 12);
    for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) { const { fn } = timers[i]; timers.splice(i, 1); fn(); }
    lamps(); ram.update(dt); if (dt > 0) { drift(); lurk(c); }
    frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const s of sites) {
      if (!s.ready) continue;
      const d = Math.hypot(s.x - c.x, s.z - c.z) - s.r, near = d < q.shadowR,
        seen = near || (d < q.far * (s.reflect ? 0.95 : 0.6) && (s.reflect || frustum.intersectsSphere(s.ball))), b = s.batch;
      b.group.visible = s.seen = seen; if (!seen) continue; b.lod(c); if (b.contact.mesh) b.contact.mesh.visible = d < reach.value;
      if (b.meshes[0] && b.meshes[0].castShadow !== near) b.meshes[0].castShadow = near;
    }
    loose.update(c); glow.update(dt);
  }
  /** Lamps come on one after the other as it gets dark. Sixteen steps are plenty. */
  function lamps() {
    // people light their lamps when the sun touches the ridge
    const el = G.sky?.elevation, n = Math.round((el === undefined ? smooth(0.12, 0.45, G.env.night) : smooth(3.5, -2.5, el)) * 16) / 16;
    glow.dusk = n;
    if (n !== dusk) {
      dusk = n;
      for (const s of sites) if (s.ready) for (const t of s.lamps) if (t.lamp === 'night' && !t.blink && t.on && !t.gone && !t.dark)
        ram.power(t, t.shut & W.bit ? 0 : n * (t.power ?? 1));
    }
    for (const t of blinkers) { const p = t.on && !t.gone && n > 0.2 && (G.time * 1.1 + t.x * 0.37) % 1 < 0.45 ? 1 : 0; if (p !== t.h.power) ram.power(t, p); }
  }
  const tilt = new THREE.Quaternion(), e = new THREE.Euler();
  /** Boats and one duck, nodding. */
  function drift() {
    for (const t of floats) {
      if (!t.on || t.off || !t.site.seen || t.pos.distanceToSquared(eye) > 14400) continue; const T = G.time, k = t.x + t.z;
      t.pos.y = t.rest.pos.y + 0.022 * Math.sin(T * 1.3 + k); t.pos.x = t.rest.pos.x + 0.06 * Math.sin(T * 0.31 + k);
      t.h.quat.copy(t.rest.quat).multiply(tilt.setFromEuler(e.set(0.018 * Math.sin(T * 1.1 + k), 0.05 * Math.sin(T * 0.23 + k), 0.03 * Math.sin(T * 0.9 + k * 2))));
      t.site.batch.move(t.h);
    }
  }
  /** The gnome turns to face you, and may be a little closer, but only when nobody is watching him. */
  function lurk(c) {
    for (const s of gnomes) {
      const t = s.gnome; if (!t.on || t.off || !s.seen) continue; const dx = t.pos.x - c.x, dz = t.pos.z - c.z, d = Math.hypot(dx, dz); if (d > 70 || d < 2) continue;
      const look = G.player?.yaw ?? 0, off = Math.abs(wrapPi(yawTo(c.x, c.z, t.pos.x, t.pos.z) - look)); if (off < 1.15) { t.seenAt = G.time; continue; }
      if (G.time - (t.seenAt || 0) < 0.6) continue; const yaw = yawTo(t.pos.x, t.pos.z, c.x, c.z); if (Math.abs(wrapPi(yaw - t.yaw)) < 0.05 && !(t.seenAt > 0)) continue;
      if (t.seenAt > 0 && d > 7 && Math.hypot(t.pos.x - t.x, t.pos.z - t.z) < 14) {
        const x = t.pos.x - (dx / d) * 1.4, z = t.pos.z - (dz / d) * 1.4; if (G.terrain.waterDepthAt(x, z) <= 0) t.pos.set(x, G.terrain.heightAt(x, z), z);
      }
      t.seenAt = 0; t.yaw = yaw; t.h.quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); s.batch.move(t.h); s.batch.contact.lay(t.h, true); s.solid(t, false);
      s.solid(t, true);
    }
  }

  function setSeason(n) { W.bit = 1 << n; for (const s of sites) if (s.ready) s.season(W.bit); dusk = -1; refill(); }
  G.events.on('season', ({ season }) => setSeason(season));
  G.events.on('quality', (q) => {
    glow.quality(); eye.x = 1e9; for (const s of sites) s.batch.at.x = 1e9; if (low !== (q.tier === 'low')) { low = !low; setReach(); refreshMaterials(G); signs = true; }
  });
  G.events.on('context:restored', () => refreshMaterials(G, true));
  const shaken = ({ tree, x, z, force = 9 }) => {
    x ??= tree?.x; z ??= tree?.z; if (force < 7.5) return;
    for (const s of W.stands) if (Math.hypot(s.x - x, s.z - z) < 0.9) {
      const p = G.player.pos, l = Math.hypot(x - p.x, z - p.z) || 1; ram.fall(s.seat, (x - p.x) / l, (z - p.z) / l);
    }
    for (const s of sites) if (s.tree === tree && s.cam?.on && !s.cam.off) ram.hit(s.cam, { force: 6, nx: 0, nz: 1, power: 0.4, by: 'tree' });
  };
  for (const type of ['tree:ram', 'tree:smash', 'tree:fall']) G.events.on(type, shaken);
  // What the first view needs, as long as loading stays short, whatever the machine. The rest arrives between the first frames.
  const { start } = G.layout.PLACES, until = Math.max(t0 + 400, performance.now() + 80); eye.set(start.x, 0, start.z);
  for (const k of ['garyLog', 'dock', 'cabin']) {
    const s = sites.find((q) => q.key === k); s.steps = s.work(); while (performance.now() < until) if (s.steps.next().done) { queue.splice(queue.indexOf(s), 1); break; }
  }
  return { list, update, setSeason, prepare, place: loose.place, room: createRoom(G) };
}

/** Short grass where people live, and bare earth where they stand about. The valley's own maps say so; ground and meadow read textures that may hold their own copy. */
function wear({ terrain: T, ground }, sites) {
  const { mapA, mapB, N, cell, half } = T, U = ground?.maps?.uniforms || {}, copies = (own, u) => {
    const d = u?.value?.image?.data; return d && d !== own && d.length === own.length ? [own, d] : [own];
  }, grass = copies(mapA, U.tMaskA), earth = copies(mapB, U.tMaskB);
  const i0 = (v) => Math.max(0, Math.ceil((v + half) / cell)), i1 = (v) => Math.min(N - 1, Math.floor((v + half) / cell));
  for (const s of sites) for (const [x, z, r, k] of s.worn) for (let j = i0(z - r); j <= i1(z + r); j++) for (let i = i0(x - r); i <= i1(x + r); i++) {
    const o = (j * N + i) * 4, f = smooth(r, r * 0.5, Math.hypot(i * cell - half - x, j * cell - half - z)), litter = Math.round(255 * f * (k - 0.6) * 2.2),
      dust = Math.round(255 * f * (k - 0.8) * 2.2), look = grass[1];
    for (const m of grass) m[o + 2] = Math.round(m[o + 2] * (1 - k * f)); if (look?.[o] < litter) look[o] = litter;
    for (const m of earth) if (m[o + 3] < dust) m[o + 3] = dust; // brown like the floor of a wood, dusty where it is worst
  }
  for (const u of [U.tMaskA, U.tMaskB]) if (u?.value) u.value.needsUpdate = true;
}

/** Decks, piers and bridges: feet stand on the planks, unless they belong to somebody swimming underneath. */
function bridges(G, decks) {
  const T = G.terrain, raw = T.heightAt;
  T.heightAt = (x, z) => {
    const h = raw(x, z);
    for (const d of decks) {
      const px = x - d.X, pz = z - d.Z; if (px > d.ex || px < -d.ex || pz > d.ez || pz < -d.ez) continue;
      const ox = x - d.x, oz = z - d.z, lx = ox * d.c - oz * d.s, lz = ox * d.s + oz * d.c; if (lx < d.x0 || lx > d.x1 || lz < d.z0 || lz > d.z1) continue;
      const y = d.y + d.top(lx, lz); if (y <= h) return h; const P = G.player?.pos;
      if (P && P.y < y - 0.9 && Math.abs(P.x - x) < 2.5 && Math.abs(P.z - z) < 2.5) return h; return y;
    }
    return h;
  };
}
