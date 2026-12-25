// A site is everything people left in one spot: what stands where in which season, what it bumps into, and one Batch to draw it all.
import * as THREE from 'three';
import { proto, make, making, Batch } from './batch.js';
import { Contact } from './contact.js';
import * as camp from './camp.js';
import * as gear from './gear.js';
import * as vehicles from './vehicles.js';
import * as buildings from './buildings.js';
import * as yard from './yard.js';

const LIB = { ...camp, ...gear, ...vehicles, ...buildings, ...yard }, UP = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(),
  E = new THREE.Euler();
/** 'name' or ['name', {options}] -> prototype. */
export const shape = (s) => {
  const [name, o = {}] = typeof s === 'string' ? [s] : s; if (!LIB[name]) throw new Error('no prop called ' + name); return proto(name + JSON.stringify(o), LIB[name], o);
};
export const AUTUMN = 1, WINTER = 2, SPRING = 4, SUMMER = 8, ALWAYS = 15;

export class Site {
  /** W = the prop world (see ../props.js). x, z = the point all positions below are measured from; r = how far the site reaches. worn = [radius, how
   *  much] of grass that feet, tyres and lawn chairs have worn down. */
  constructor(W, key, { x, z, r = 40, reflect = false, worn = null }) {
    this.W = W; this.worn = worn ? [[x, z, ...worn]] : []; this.G = W.G; this.key = key; this.x = x; this.z = z; this.r = r; this.y = this.G.terrain.heightAt(x, z);
    this.reflect = reflect; this.batch = new Batch(this.G, { reflect }); this.things = []; this.lamps = []; this.ready = false;
    this.after = []; // shapes that are needed once something has been hit
    this.f = { x, z, c: 1, s: 0, yaw: 0 };
    this.ball = new THREE.Sphere(new THREE.Vector3(x, this.y + 4, z), r + 8);
    this.batch.group.visible = false; this.G.scene.add(this.batch.group);
  }
  /** Lay things out relative to another spot: positions inside fn turn with yaw. */
  frame(x, z, yaw, fn) {
    const k = this.f, [X, Z] = this.at(x, z); this.f = { x: X, z: Z, yaw: k.yaw + yaw, c: Math.cos(k.yaw + yaw), s: Math.sin(k.yaw + yaw) }; fn(this); this.f = k;
    return this;
  }
  /** One more bare patch: radius, how much. */
  wear(x, z, r, k) { this.worn.push([...this.at(x, z), r, k]); }
  at(x, z) { const f = this.f; return [f.x + x * f.c + z * f.s, f.z - x * f.s + z * f.c]; }
  /**
   * Put something down. s = shape, x/z metres in the current frame. o:
   *  yaw, y (above ground) or abs (absolute height), rot [pitch, yaw, roll], tilt 0..1 (lean with the slope), scale, color, seasons (bit mask)
   *  how: light | cloth | topple | frame | fire | vehicle | fixed | stand | swing | trap | float | gnome | none      what happens when it is rammed, see
   *  ram.js; kicked, robbed: what it looks like afterwards
   *  kind, name, xp, loot, spill [[debris, count]], fx (wood metal cloth straw plastic stone ember), mass; for topple: thin (falls on its face or its
   *  back, never on its side), firm (push it takes), slow
   *  col: {hx, hz, h, x, z, y, kind, r} or a list of them; false = nothing to bump into
   *  lamp: 'night' | 'always', power; glow: {x, y, z, color, size, light} in the thing's own frame; on: thing it stands on (falls with it)
   */
  put(s, x, z, o = {}) {
    const p = shape(s), T = this.G.terrain, [X, Z] = this.at(x, z), yaw = this.f.yaw + (o.rot ? o.rot[1] : o.yaw || 0), Y = o.abs ?? T.heightAt(X, Z) + (o.y || 0),
      name = typeof s === 'string' ? s : s[0];
    if (o.rot) q.setFromEuler(E.set(o.rot[0], yaw, o.rot[2], 'YXZ')); else q.setFromAxisAngle(UP, yaw);
    if (o.tilt) { const N = T.normalAt(X, Z, {}); n.set(N.x * o.tilt, N.y, N.z * o.tilt).normalize(); q.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, n)); }
    const h = this.batch.add(p, { x: X, y: Y, z: Z, scale: o.scale, color: o.color, power: o.lamp === 'always' ? o.power ?? 1 : 0, far: o.far, hidden: true });
    h.quat.copy(q);
    const how = o.how || 'none', t = { how, how0: how, yaw0: yaw, name: o.name || name, kind: o.kind || name, xp: 8, seasons: ALWAYS, fx: 'wood', ...o, shape: name,
      site: this, h, pos: h.pos, x: X, y: Y, z: Z, yaw, rest: { pos: h.pos.clone(), quat: q.clone() }, on: false, up: null, kids: [], cols: [], smashed: false,
      gone: false, state: 0 };
    if (o.on) { o.on.kids.push(t); t.up = o.on; } if (o.lamp) this.lamps.push(t); this.things.push(t);
    for (const s of [o.kicked, o.robbed]) if (s) this.after.push(shape(s)); return t;
  }
  /** Let feet walk on part of a thing. rects [x0, z0, x1, z1] in its own frame, top(x, z) = height above its origin. */
  deck(t, rects, top) {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
    for (const [x0, z0, x1, z1] of rects) {
      const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ex = Math.abs(hx * c) + Math.abs(hz * s),
        ez = Math.abs(hx * s) + Math.abs(hz * c), X = t.x + mx * c + mz * s, Z = t.z - mx * s + mz * c;
      this.W.decks.push({ x0, z0, x1, z1, top, c, s, x: t.x, y: t.y, z: t.z, X, Z, ex, ez });
    }
  }
  /** Modelling and assembly, one small step at a time. */
  *work() {
    yield* this.batch.work(); this.batch.build(); yield; const c = (this.batch.contact = new Contact(this.G, this.batch.items)); if (c.mesh) this.batch.group.add(c.mesh);
    this.ready = true; for (const t of this.things) this._prepare(t); this.W.opened(this);
    for (const p of this.after) yield* making(p);
  }
  _prepare(t) {
    const made = make(t.h.p), info = made.info, bb = (made.solid[0] || made.cut[0]).boundingBox, k = t.h.scale; t.info = info; t.mass ??= info.mass ?? 20;
    t.r = made.r * k;
    t.half = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5 * k); t.mid = bb.getCenter(new THREE.Vector3()).multiplyScalar(k); // box used when it tumbles
    if (t.how === 'none' || t.col === false) return; const b = info.box || [t.half.x, t.half.y, t.half.z], list = t.col ? [t.col].flat() : [{}];
    t.solids = list.map((c) => ({ hx: b[0] * k, hz: b[2] * k, h: b[1] * 2 * k, x: 0, z: 0, y: 0, ...c }));
    t.ref = { thing: t, landing: t.landing, onRam: (e) => this.W.ram.hit(t, e) };
  }
  /** Raise or drop the colliders of one thing at its current place. */
  solid(t, on) {
    const C = this.G.colliders; for (const c of t.cols) C.remove(c); t.cols.length = 0; if (!on || !t.solids) return;
    const yaw = t.yaw, c = Math.cos(yaw), s = Math.sin(yaw), base = t.how === 'vehicle' ? 'vehicle' : t.how === 'fixed' ? 'building' : 'furniture';
    for (const a of t.solids) {
      const x = t.pos.x + a.x * c + a.z * s, z = t.pos.z - a.x * s + a.z * c, o = { x, z, h: a.h, y: t.pos.y + a.y, kind: a.kind || base, ref: t.ref, soft: !!a.soft };
      t.cols.push(a.r ? C.addCylinder({ ...o, r: a.r }) : C.addBox({ ...o, hx: a.hx, hz: a.hz, rot: yaw + (a.rot || 0) }));
    }
  }
  /** Everything back where it belongs for this time of year. */
  season(bit) {
    for (const t of this.things) {
      this.W.ram.reset(t); t.on = !!(t.seasons & bit); this.batch.show(t.h, t.on); this.batch.contact.lay(t.h, t.on); this.solid(t, t.on); this.W.glow.set(t, t.on);
    }
    for (const t of this.things) if (t.kids.length) this.W.ram.sync(t);
  }
}
