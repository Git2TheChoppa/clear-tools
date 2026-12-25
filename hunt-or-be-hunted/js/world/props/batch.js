// Prototypes (a shape at two levels of detail, built once, on first use) and batches (all prop instances of one place in one draw call).
import * as THREE from 'three';
import { Kit } from './kit.js';
import { propMaterial } from './surface.js';

const protos = new Map(), M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color(), E = new THREE.Euler();
const variant = (indoor, cut) => (indoor ? (cut ? 'indoor cutout' : 'indoor') : cut ? 'cutout' : '');
/**
 * Register a shape. build(kit, opt) draws it at the origin facing -Z and may return facts about itself (kept as .info). The big ones are generators
 * that pause between two parts. opt.bake = occlusion settings or false.
 */
export function proto(key, build, opt = {}) { let p = protos.get(key); if (!p) protos.set(key, (p = { key, build, opt, made: null })); return p; }
/** Modelling a truck takes a moment, so it can be done in pieces of a few milliseconds. */
export function* making(p) {
  if (p.made) return; const o = { solid: [], cut: [], info: null, r: 0.1, tris: [0, 0], shade: null };
  for (const hi of [true, false]) {
    const k = new Kit(hi, p.opt.seed || 1), built = p.build(k, p.opt), info = built?.next ? yield* built : built; if (hi) o.info = info || {}; yield;
    if (p.opt.bake !== false && k.nv) yield* k.bake(p.opt.bake);
    const i = hi ? 0 : 1; o.shade = k.shade || null; o.solid[i] = k.nv ? k.geometry() : null; o.cut[i] = k._cut?.nv ? k._cut.geometry() : null; o.tris[i] = k.tris; yield;
  }
  if (o.tris[1] > o.tris[0] * 0.85) { o.solid[1] = o.solid[0]; o.cut[1] = o.cut[0]; o.tris[1] = o.tris[0]; } // no point in a far version that saves nothing
  if (!o.cut[1]) o.cut[1] = o.cut[0]; for (const g of [o.solid[0], o.cut[0]]) if (g) o.r = Math.max(o.r, g.boundingSphere.center.length() + g.boundingSphere.radius);
  p.made ||= o;
}
export function make(p) { for (const _ of making(p)); return p.made; }

/** One place's worth of props. add() as much as you like, then build(). */
export class Batch {
  constructor(G, { reflect = false, shadow = true, indoor = false } = {}) {
    this.G = G; this.indoor = indoor; this.items = []; this.protos = new Set(); this.group = new THREE.Group(); this.group.matrixAutoUpdate = false;
    this.reflect = reflect; this.shadow = shadow; this.built = false; this.at = new THREE.Vector3(1e9, 0, 0);
  }
  /** o: {x, y, z, yaw | rot [pitch, yaw, roll], scale, color [r,g,b], power 0..1 lamps, hidden}. The returned handle moves, hides, tints and lights the thing. */
  add(p, o = {}) {
    const h = { p, pos: new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), quat: new THREE.Quaternion(), scale: o.scale ?? 1, color: o.color || [1, 1, 1],
      power: o.power ?? 0, shown: !o.hidden, lod: -1, ids: [-1, -1], far: o.far || 0 };
    if (o.rot) h.quat.setFromEuler(E.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ')); else h.quat.setFromEuler(E.set(0, o.yaw || 0, 0)); this.items.push(h); this.protos.add(p);
    if (this.built) throw new Error('batch is closed'); return h;
  }
  /** Prototypes still to be modelled, so the caller can spread the work over frames. */
  *work() { for (const p of this.protos) yield* making(p); }
  build() {
    if (this.built) return this; this.built = true; const G = this.G; this.meshes = [null, null]; this.geo = [new Map(), new Map()];
    for (const kind of [0, 1]) {
      let nv = 0, ni = 0, n = 0; const list = [];
      for (const p of this.protos) {
        const g = kind ? make(p).cut : make(p).solid;
        if (g[0]) { list.push([p, g]); for (const q of new Set(g)) { nv += q.attributes.position.count; ni += q.index.count; } }
      }
      for (const h of this.items) if ((kind ? h.p.made.cut : h.p.made.solid)[0]) n++; if (!n) continue;
      const m = new THREE.BatchedMesh(n, nv, ni, propMaterial(G, variant(this.indoor, kind))); m.sortObjects = false; m.frustumCulled = false; m.matrixAutoUpdate = false;
      m.castShadow = this.shadow && !kind; m.receiveShadow = true;
      if (m.castShadow) { const draw = m.onBeforeShadow; m.onBeforeShadow = (...a) => { this._plain(1); draw.apply(m, a); this._plain(0); }; }
      if (this.reflect) m.layers.enable(1);
      for (const [p, g] of list) { const a = m.addGeometry(g[0]); this.geo[kind].set(p, [a, g[1] === g[0] ? a : m.addGeometry(g[1])]); } this.meshes[kind] = m;
      this.group.add(m);
    }
    for (const h of this.items) {
      for (const kind of [0, 1]) if (this.geo[kind].has(h.p)) {
        h.ids[kind] = this.meshes[kind].addInstance(this.geo[kind].get(h.p)[0]); this.meshes[kind].setColorAt(h.ids[kind], C.setRGB(...h.color));
      }
      h.r = h.p.made.r * h.scale; this.move(h); this.light(h, h.power); this._show(h, 0);
    }
    return this;
  }
  /** Push h.pos / h.quat to the graphics card. Leaves the dark place on the ground alone: a truck that only rocks keeps it. */
  move(h) {
    if (!this.built) return; M.compose(h.pos, h.quat, S.setScalar(h.scale));
    for (const k of [0, 1]) if (h.ids[k] >= 0) this.meshes[k].setMatrixAt(h.ids[k], M);
  }
  light(h, power) {
    h.power = power; if (!this.built) return;
    for (const k of [0, 1]) if (h.ids[k] >= 0) { const t = this.meshes[k]._colorsTexture; t.image.data[h.ids[k] * 4 + 3] = power; t.needsUpdate = true; }
  }
  tint(h, rgb) { h.color = rgb; if (!this.built) return; for (const k of [0, 1]) if (h.ids[k] >= 0) this.meshes[k].setColorAt(h.ids[k], C.setRGB(...rgb)); }
  show(h, on) { if (h.shown === on) return; h.shown = on; if (h.laid && !on) this.contact.lay(h, false); if (this.built) this._show(h, this._pick(h, this.at)); }
  _show(h, lod) {
    const v = h.shown && lod < 2; if (h.lod === lod && h.vis === v) return; h.lod = lod; h.vis = v;
    for (const k of [0, 1]) if (h.ids[k] >= 0) {
      const m = this.meshes[k]; m.setVisibleAt(h.ids[k], v && !(k && lod === 1 && h.r < 1)); if (v) m.setGeometryIdAt(h.ids[k], this.geo[k].get(h.p)[lod]);
    }
  }
  _pick(h, c) {
    const q = this.G.quality, d = h.pos.distanceTo(c), k = q.lod0 / 48, n = Math.min(k, k ** 1.5);
    if (d > (h.far || Math.min(h.r * 190, 900)) * Math.min(1.3, 0.35 + 0.65 * k)) return 2; const near = Math.min(h.r * 24 + 3, h.p.made.tris[0] > 6000 ? 30 : 52) * n;
    return d < (h.lod === 0 ? near * 1.1 : near) ? 0 : 1;
  }
  /** Shadows are drawn from the plain models, except right in front of us (never by the soft lamp indoors): nobody counts the spokes of a shadow. */
  _plain(lod) {
    if (this.at.x > 1e8) return; const q = this.G.quality, near = q.tier === 'low' || this.indoor ? -99 : q.lod0 / 4;
    for (const h of this.items) if (h.vis && h.lod === 0 && h.ids[0] >= 0 && h.pos.distanceTo(this.at) - h.r > near)
      this.meshes[0].setGeometryIdAt(h.ids[0], this.geo[0].get(h.p)[lod]);
  }
  /** Choose detail by distance. Cheap, but only worth it when the camera has moved a little. */
  lod(cam, force) {
    if (!this.built || (!force && this.at.distanceToSquared(cam) < 1)) return; this.at.copy(cam); for (const h of this.items) this._show(h, this._pick(h, cam));
  }
  dispose() { for (const m of this.meshes || []) m?.dispose(); this.contact?.dispose(); this.group.removeFromParent(); }
}
/**
 * One thing on its own, outside any batch, with its own editable copy of the geometry: dented trucks, collapsing tents, props put down at run time.
 * h is a handle ({p, pos, quat, scale, color, power}); sync() copies its pose to the group.
 */
export function solo(G, h, { shadow = true, indoor = false } = {}) {
  const made = make(h.p), out = { group: new THREE.Group(), meshes: [], made };
  for (const [kind, g] of [[0, made.solid[0]], [1, made.cut[0]]]) {
    if (!g) continue; const m = new THREE.BatchedMesh(1, g.attributes.position.count, g.index.count, propMaterial(G, variant(indoor, kind))); m.sortObjects = false;
    m.matrixAutoUpdate = false; m.castShadow = shadow && !kind; m.receiveShadow = true;
    m.addInstance(m.addGeometry(g)); m.setMatrixAt(0, M.identity()); m.setColorAt(0, C.setRGB(...h.color)); m._colorsTexture.image.data[3] = h.power;
    m.perObjectFrustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), made.r + 1.5); m.source = g; out.group.add(m); out.meshes.push(m);
  }
  out.sync = () => { out.group.position.copy(h.pos); out.group.quaternion.copy(h.quat); out.group.scale.setScalar(h.scale); };
  out.light = (p) => { for (const m of out.meshes) { m._colorsTexture.image.data[3] = p; m._colorsTexture.needsUpdate = true; } };
  out.dispose = () => { out.group.removeFromParent(); for (const m of out.meshes) m.dispose(); }; out.sync(); return out;
}
