// Props put down while the game runs: a hunter's decoy, his camp fire, his lunch. Same rules as everything else when a moose arrives.
import * as THREE from 'three';
import { Site, shape } from './site.js';
import { solo } from './batch.js';
import { Contact } from './contact.js';

const ORANGE = [0.75, 0.13, 0.01], KINDS = {
  decoy: ['doris', { how: 'topple', thin: true, firm: 3.5, slow: 1, name: 'Plywood Doris', landing: 'plywoodCow', spill: [['splinter', 9]], xp: 15 }],
  campfire: [['fireRing', { grate: false }], { how: 'fire', kicked: ['fireRing', { grate: false, kicked: true }], name: 'Campfire', landing: 'campfire',
    fx: 'ember', mass: 150, fire: 1, power: 1, spill: [['coal', 14]], xp: 10, col: { soft: true } }],
  cooler: ['cooler', { how: 'light', name: 'Beer cooler', loot: 'cooler', fx: 'plastic', color: ORANGE, spill: [['can', 7], ['ice', 16], ['sausage', 4]], xp: 12 }],
  lawnchair: ['lawnChair', { how: 'light', kind: 'lawnChair', name: 'Lawn chair', loot: 'chair', fx: 'metal', landing: 'lawnChair', color: [0.05, 0.12, 0.06], xp: 8 }],
  backpack: ['backpack', { how: 'light', name: 'Backpack', fx: 'cloth', color: [0.12, 0.11, 0.06], xp: 6, col: { soft: true } }],
  tripod: ['tripod', { how: 'light', name: 'Tripod', fx: 'metal', xp: 6, col: { soft: true } }],
  horn: ['horn', { how: 'light', name: 'Birch-bark moose horn', xp: 5, col: { soft: true, h: 0.4 } }],
};

export function createLoose(W) {
  const G = W.G, all = new Set(), UP = new THREE.Vector3(0, 1, 0);
  /** A stand-in for the place it does not belong to. */
  const home = Object.assign(Object.create(Site.prototype), { W, G, seen: true, batch: {
    contact: { lay: (h, on, half, mid) => h.t.contact.lay(h, on, half, mid) },
    move: (h) => h.t.solo?.sync(),
    show: (h, on) => { if (h.t.solo) h.t.solo.group.visible = on; },
    light: (h, p) => h.t.solo?.light(p),
  } });

  /** place('decoy', {x, z, y?, yaw}) -> {kind, group, fallen, remove(), topple(nx, nz)}. fallen: somebody has run into it. */
  function place(kind, { x = 0, z = 0, y, yaw = 0, color } = {}) {
    const [s, o] = KINDS[kind] || KINDS.backpack, pos = new THREE.Vector3(x, y ?? G.terrain.heightAt(x, z), z);
    const h = { p: shape(s), pos, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), scale: 1, color: color || o.color || [1, 1, 1], power: o.power || 0 };
    const t = { how0: o.how, yaw0: yaw, kind, seasons: 15, ...o, h, pos, x, y: pos.y, z, yaw, site: home, rest: { pos: pos.clone(), quat: h.quat.clone() }, on: true,
      up: null, kids: [], cols: [], smashed: false, gone: false, state: 0, ...(color && { color }) };
    h.t = t; t.solo = solo(G, h); t.contact = new Contact(G, [h]);
    G.scene.add(t.solo.group); if (t.contact.mesh) G.scene.add(t.contact.mesh);
    t.contact.lay(h, true); home._prepare(t); home.solid(t, true); W.glow.wire(t); all.add(t); W.list.push(t);
    return {
      kind, thing: t, group: t.solo.group,
      topple: (nx = Math.sin(yaw), nz = Math.cos(yaw), force = 7) => W.ram.hit(t, { force, nx, nz, power: 0.4, by: 'hand' }),
      get fallen() { return !!(t.off || t.gone || t.state); },
      remove() {
        if (!all.delete(t)) return;
        const i = W.list.indexOf(t); if (i >= 0) W.list.splice(i, 1);
        W.glow.remove(t); W.ram.forget(t); home.solid(t, false); t.contact.dispose(); t.on = false;
      },
    };
  }

  /** Far away nobody needs to see a lunch box. */
  function update(c) {
    const r = 60 + G.quality.lod1;
    for (const t of all) if (!t.gone) t.solo.group.visible = t.pos.distanceToSquared(c) < r * r;
  }
  return { place, home, all, update };
}
