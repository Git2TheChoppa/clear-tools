// Everything low that stays where it is: boulders, logs, stumps, root plates and the plants a moose can eat. Also draws the ground cover (cover.js).
import * as THREE from 'three';
import { RNG, TAU, smooth, noise2 } from '../../core/math.js';
import { PLACES, TERRITORIES } from '../layout.js';
import { Batches, BAND, ALWAYS, band, pack } from './batch.js';
import { eachCell, gridOf, FOOT } from './forest.js';
import { openness } from './planting.js';

const STRIDE = 16;
/** How much of each food there is in autumn, winter, spring, summer. */
const FOOD = {
  willow: { n: 230, r: 1.1, year: [1, 0.75, 1, 1] },
  aspen: { n: 120, r: 0.9, year: [0.9, 0.85, 1, 1] },
  birch: { n: 100, r: 0.9, year: [0.9, 0.7, 1, 1] },
  lichen: { n: 80, r: 0.8, year: [0.8, 1, 0.8, 0.7] },
  fireweed: { n: 100, r: 0.8, year: [0.6, 0, 0.7, 1] },
  lily: { n: 110, r: 0.9, year: [0.7, 0, 0.6, 1] },
  pondweed: { n: 50, r: 0.8, year: [0.7, 0, 0.8, 1] },
  berry: { n: 110, r: 0.8, year: [0.9, 0, 0, 1] },
  mushroom: { n: 70, r: 0.5, year: [1, 0, 0.3, 0.6] },
  apple: { n: 34, r: 0.9, year: [1, 0.25, 0, 0] },
};
/** Plant model behind each food, if it has another name. */
const LOOKS = { birch: 'shrub' };

/** Decide where everything goes. Returns a list of {plant, x, y, z, yaw, sx, sy, seed, tilt, dir, food?, id?}. */
function placeThings(G, plants, planted) {
  const T = G.terrain, r = new RNG(271828), out = [], { crowd, trees } = planted;
  const put = (id, x, z, s, o = {}) => {
    const t = {
      id, plant: plants[id], x, z, y: (o.y ?? T.heightAt(x, z)) - (o.sink || 0), yaw: o.yaw ?? r.range(0, TAU), sx: s * (o.fat || 1), sy: s * (o.tall || 1),
      seed: r.next(), tilt: o.tilt || 0, dir: o.dir || 0, h: plants[id].h * s, amount: 1, shown: 1,
    };
    out.push(t);
    return t;
  };
  const spot = (R = 505) => {
      const d = Math.sqrt(r.next()) * R, a = r.next() * TAU;
      return [Math.cos(a) * d, Math.sin(a) * d];
    },
    dry = (x, z) => T.waterDepthAt(x, z) <= 0 && T.roadAt(x, z) < 0.03;
  /** The lowest ground under a stone of radius R. Set on the height of its middle, a stone on a slope hangs in the air on one side. */
  const low = (x, z, R) => Math.min(T.heightAt(x, z), T.heightAt(x + R, z), T.heightAt(x - R, z), T.heightAt(x, z + R), T.heightAt(x, z - R));
  const block = (t, rad, h, kind, ref) => {
    t.col = G.colliders.addCylinder({ x: t.x, z: t.z, r: rad, h, y: t.y, kind, ref });
    crowd.add(t.x, t.z, rad);
  };

  // ---- granite ----
  {
    const p = PLACES.throne, yaw = 2.63, t = put('throne', p.x, p.z, 1.75, { yaw, sink: 0.3 });
    t.col = G.colliders.addBox({ x: p.x - Math.cos(yaw) * 0.3, z: p.z + Math.sin(yaw) * 0.3, hx: 2.9, hz: 2, rot: yaw, h: 2.4, y: t.y, kind: 'rock' });
    crowd.add(p.x, p.z, 4);
    for (let i = 0; i < 7; i++) {
      const a = r.range(0, TAU), d = r.range(3.8, 7.5), s = r.range(0.35, 0.9), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (T.heightAt(x, z) < 0.1) continue;
      const q = put(r.pick(['rockA', 'rockB', 'rockC']), x, z, s, { sink: s * 0.25 });
      if (s > 0.55) block(q, q.plant.r * s, q.h, 'rock');
    }
  }
  for (let i = 0, n = 0; i < 9000 && n < 640; i++) {
    const [x, z] = spot();
    if (T.roadAt(x, z) > 0.03 || T.waterDepthAt(x, z) > 0.7) continue;
    const rock = T.rockAt(x, z), sd = T.lakeSD(x, z), terr = T.territoryAt(x, z), field = noise2(x * 0.021 + 70, z * 0.021),
      shore = smooth(9, 1, Math.abs(sd)) * smooth(-0.1, 0.4, noise2(x * 0.03, z * 0.03 + 9));
    const w = 0.035 + 0.55 * rock + 0.5 * shore + (terr === 4 ? 0.2 : 0) + smooth(0.25, 0.6, field) * 0.3 - (terr === 6 ? 0.03 : 0);
    if (r.next() > w) continue;
    let s = 0.32 * Math.pow(1 - r.next() * 0.985, -0.42);
    if (r.next() < 0.05) s = r.range(1.3, 2.3);
    s = Math.min(s, 2.4);
    const id = r.pick(['rockA', 'rockB', 'rockC']), R = plants[id].r * s;
    if (openness(x, z) < 1 + R || crowd.hits(x, z, R)) continue;
    const t = put(id, x, z, s, { y: low(x, z, R * 0.7), sink: s * r.range(0.12, 0.4) });
    n++;
    if (R > 0.42) block(t, R * 0.92, t.h * 0.9, 'rock');
    else crowd.add(x, z, R * 0.7);
    if (r.next() < 0.55) {
      const a = r.range(0, TAU), q = s * 0.45, X = x + Math.cos(a) * (R + q * 0.8), Z = z + Math.sin(a) * (R + q * 0.8);
      if (q > 0.14 && T.roadAt(X, Z) < 0.03) put(r.pick(['rockA', 'rockB', 'rockC']), X, Z, q, { y: low(X, Z, q * 0.7), sink: q * 0.3 });
    }
  }
  // ---- fallen trunks ---- they lie on the ground between their two ends
  const logs = (want, accept) => {
    for (let i = 0, n = 0; i < 9000 && n < want; i++) {
      const [x, z] = spot(480), id = accept(x, z);
      if (!id || !dry(x, z)) continue;
      const p = plants[id], s = r.range(0.8, 1.25), yaw = r.range(0, TAU), L = (p.len || 4) * s * 0.5, c = Math.cos(yaw), q = -Math.sin(yaw), ax = x - c * L,
        az = z - q * L, bx = x + c * L, bz = z + q * L;
      if (openness(x, z) < L + 1 || !dry(ax, az) || !dry(bx, bz)) continue;
      let hit = false;
      for (const k of [-0.8, -0.4, 0, 0.4, 0.8])
        if (crowd.hits(x + c * L * k, z + q * L * k, 0.1)) {
          hit = true;
          break;
        }
      if (hit) continue;
      const ha = T.heightAt(ax, az), hb = T.heightAt(bx, bz), hm = T.heightAt(x, z), fall = Math.atan2(ha - hb, 2 * L);
      if (Math.abs(fall) > 0.32 || Math.abs(hm - (ha + hb) / 2) > 0.4) continue;
      const t = put(id, x, z, s, { yaw, y: Math.max((ha + hb) / 2, hm - 0.12), dir: Math.atan2(c, q), tilt: fall, sink: 0.03 });
      n++;
      for (const k of [-0.75, -0.25, 0.25, 0.75]) crowd.add(x + c * L * k, z + q * L * k, 0.5);
      if (p.r * s > 0.2) solid(G, t);
    }
  };
  logs(330, (x, z) => {
    const f = T.forestAt(x, z), terr = T.territoryAt(x, z);
    if (r.next() > f * 1.1 + (terr === 5 ? 0.25 : 0)) return null;
    if (terr === 5) return 'logChar';
    const u = r.next();
    return T.decidAt(x, z) > 0.55 ? (u < 0.6 ? 'logBirch' : 'logGrey') : u < 0.62 ? 'logSpruce' : 'logGrey';
  });
  logs(26, (x, z) => {
    const s = T.lakeSD(x, z);
    return s > 0.8 && s < 5 ? 'logGrey' : null;
  });
  for (let i = 0, n = 0; i < 4000 && n < 46; i++) {
    const [x, z] = spot(470);
    if (T.forestAt(x, z) < 0.35 || !dry(x, z) || openness(x, z) < 7 || T.territoryAt(x, z) === 5) continue;
    const yaw = r.range(0, TAU);
    if ([0, 1.5, 3, 4.5].some((k) => crowd.hits(x + Math.cos(yaw) * k, z - Math.sin(yaw) * k, 0.8))) continue;
    const s = r.range(0.8, 1.15), c = Math.cos(yaw), q = -Math.sin(yaw), fall = Math.atan2(T.heightAt(x, z) - T.heightAt(x + c * 5, z + q * 5), 5);
    if (Math.abs(fall) > 0.25) continue;
    const t = put('rootPlate', x, z, s, { yaw, tilt: fall, dir: Math.atan2(c, q) });
    n++;
    block(t, 0.8 * s, 1.9 * s, 'log');
    for (const k of [1.5, 3, 4.5]) crowd.add(x + c * k, z + q * k, 0.6);
    G.colliders.addBox({ x: x + c * 2.6 * s, z: z + q * 2.6 * s, hx: 2.6 * s, hz: 0.28, rot: yaw, h: 0.8, y: t.y - fall * 2.6, kind: 'log' });
  }
  for (let i = 0, n = 0; i < 6000 && n < 230; i++) {
    const [x, z] = spot(485), f = T.forestAt(x, z), saw = smooth(110, 30, Math.hypot(x - PLACES.sawmill.x, z - PLACES.sawmill.z));
    if (r.next() > f * 0.7 + saw || !dry(x, z) || openness(x, z) < 0.5 || crowd.hits(x, z, 0.5)) continue;
    const s = r.range(0.7, 1.35), t = put(r.next() < 0.25 + saw ? 'stumpCut' : T.territoryAt(x, z) === 5 ? 'stumpChar' : 'stumpOld', x, z, s, { tall: r.range(0.7, 1.2) });
    n++;
    if (s > 0.95) block(t, t.plant.r * s, t.h * 0.8, 'log');
    else crowd.add(x, z, 0.4);
  }

  // ---- food ----
  const food = (kind, x, z, s = 1, y) => {
    const f = FOOD[kind], t = put(LOOKS[kind] || kind, x, z, s, { y });
    t.food = kind;
    crowd.add(x, z, Math.min(0.7, f.r * s * 0.6));
    return t;
  };
  const sow = (kind, want, tries, ok, group = 1, spread = 3, size = [0.85, 1.2]) => {
    for (let i = 0, n = 0; i < tries && n < want; i++) {
      const [x, z] = spot(452);
      if (r.next() > ok(x, z)) continue;
      for (let g = 0; g < group && n < want; g++) {
        const X = g ? x + r.gauss() * spread : x, Z = g ? z + r.gauss() * spread : z;
        if (ok(X, Z) <= 0 || T.roadAt(X, Z) > 0.02 || openness(X, Z, 0.8) < 0 || crowd.hits(X, Z, 0.5)) continue;
        const s = r.range(...size), w = T.waterDepthAt(X, Z) > 0;
        food(kind, X, Z, s, w ? T.waterHeightAt(X, Z) + 0.012 : undefined);
        n++;
      }
    }
  };
  const land = (x, z) => T.waterDepthAt(x, z) <= 0 && T.slopeAt(x, z) < 0.8, bank = (x, z) => (land(x, z) ? smooth(0.25, 0.7, T.wetAt(x, z)) : 0),
    still = (x, z, a, b) => {
      const d = T.waterDepthAt(x, z);
      if (d < a || d > b) return 0;
      const f = T.flowAt(x, z);
      return Math.hypot(f.x, f.z) > 1 ? 0 : 1;
    };
  sow(
    'willow',
    FOOD.willow.n,
    30000,
    (x, z) => bank(x, z) * (openness(x, z) < 3 ? 0 : 1) * smooth(-0.35, 0.2, noise2(x * 0.02, z * 0.02 + 50)),
    4,
    3.2,
    [0.7, 1.15],
  );
  sow('birch', FOOD.birch.n, 9000, (x, z) => (land(x, z) ? [0.08, 0.05, 0.12, 0.05, 0.5, 0.15, 0.8, 0.05][T.territoryAt(x, z)] : 0), 3, 2.6, [1.0, 1.35]);
  sow(
    'fireweed',
    FOOD.fireweed.n,
    9000,
    (x, z) => (land(x, z) ? [0.06, 0.12, 0.02, 0, 0.08, 0.9, 0, 0][T.territoryAt(x, z)] * smooth(0.5, 0.2, T.forestAt(x, z)) : 0),
    4,
    2,
    [0.85, 1.2],
  );
  sow('lily', FOOD.lily.n, 30000, (x, z) => still(x, z, 0.35, 1.7) * smooth(-0.2, 0.3, noise2(x * 0.025 + 8, z * 0.025)), 5, 2.4, [0.9, 1.35]);
  sow('pondweed', FOOD.pondweed.n, 30000, (x, z) => still(x, z, 0.5, 1.6), 3, 2, [0.9, 1.3]);
  sow(
    'berry',
    FOOD.berry.n,
    9000,
    (x, z) => (land(x, z) ? [0.2, 0.02, 0.15, 0.25, 0.7, 0.1, 0.4, 0.9][T.territoryAt(x, z)] * smooth(0.6, 0.25, T.grassAt(x, z)) : 0),
    3,
    1.8,
    [1.4, 1.8],
  );
  sow('mushroom', FOOD.mushroom.n, 9000, (x, z) => (land(x, z) ? smooth(0.35, 0.7, T.forestAt(x, z)) : 0), 2, 2, [0.85, 1.4]);
  sow(
    'lichen',
    FOOD.lichen.n,
    9000,
    (x, z) => (land(x, z) ? smooth(0.3, 0.7, T.forestAt(x, z)) * (1 - T.decidAt(x, z)) * (T.territoryAt(x, z) === 5 ? 0 : 1) : 0),
    1,
    0,
    [0.85, 1.25],
  );
  const by = (k) => trees.filter((t) => t.kind === k && t.r > 0.06), poplar = by('aspen');
  for (let i = 0; i < 700 && i < FOOD.aspen.n * 6; i++) {
    if (out.filter((t) => t.food === 'aspen').length >= FOOD.aspen.n) break;
    const t = poplar[Math.floor(r.next() * poplar.length)], a = r.range(0, TAU), d = r.range(1.6, 5), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    if (land(x, z) && Math.hypot(x, z) < 452 && openness(x, z) > 0 && T.roadAt(x, z) < 0.02 && !crowd.hits(x, z, 0.4)) food('aspen', x, z, r.range(0.8, 1.2));
  }
  for (const t of by('apple'))
    for (let i = 0; i < 2; i++) {
      const a = r.range(0, TAU), d = r.range(1.1, 2.6);
      food('apple', t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, r.range(0.9, 1.25));
    }
  // ---- what the fire left standing ----
  const fire = TERRITORIES[5];
  for (let i = 0, n = 0; i < 3000 && n < 150; i++) {
    const x = fire.x + r.gauss() * 85, z = fire.z + r.gauss() * 85, s = r.range(0.55, 1.45);
    if (T.territoryAt(x, z) !== 5 || !dry(x, z) || openness(x, z) < 0.5 || crowd.hits(x, z, 0.5)) continue;
    const t = put('stumpChar', x, z, s, { tall: r.range(0.6, 1.7) });
    n++;
    if (s > 0.95) block(t, t.plant.r * s, t.h * 0.8, 'log');
    else crowd.add(x, z, 0.4);
  }
  return out;
}
const solid = (G, t) => {
  const p = t.plant;
  t.col = G.colliders.addBox({
    x: t.x,
    z: t.z,
    hx: p.len * t.sx * 0.475,
    hz: p.r * t.sx + 0.05,
    rot: t.yaw,
    h: p.r * t.sx * 1.9,
    y: t.y,
    kind: 'log',
    ref: { onRam: (e) => rotten(G, t, e) },
  });
};
/** A soft old log bursts when something heavy runs into it. */
function rotten(G, t, { force }) {
  if ((t.id !== 'logGrey' && t.id !== 'logBirch') || force < 6.5 || !t.shown) return null;
  t.shown = 0;
  t.burst = true;
  G.colliders.remove(t.col);
  G.fx?.burst({
    x: t.x, y: t.y + 0.3, z: t.z, n: 26, kind: 'chip', color: [0.4, 0.3, 0.2], size: 0.16, speed: 5, up: 1.2, gravity: -9, life: 1.4, ground: true, jitter: 1.6,
  });
  G.fx?.burst({
    x: t.x, y: t.y + 0.3, z: t.z, n: 8, kind: 'puff', color: [0.4, 0.32, 0.22], alpha: 0.45, size: 0.8, grow: 1.4, speed: 2, life: 1.1, jitter: 1.4,
  });
  return { gaveWay: true };
}

export class Things {
  constructor(G, plants, planted) {
    this.G = G;
    this.plants = plants;
    this.group = new THREE.Group();
    G.scene.add(this.group);
    this.list = placeThings(G, plants, planted);
    const n = this.list.length, D = (this.data = new Float32Array(n * STRIDE));
    this.edibles = [];
    this.dirty = true;
    this.list.forEach((t, i) => {
      t.o = i * STRIDE;
      if (t.food) {
        const e = { id: this.edibles.length, kind: t.food, x: t.x, z: t.z, y: Math.max(t.y, 0), r: FOOD[t.food].r * t.sx, amount: 1, max: 1, thing: t };
        this.edibles.push(e);
      }
      D.set([t.x, t.y, t.z, t.yaw, t.sx, t.sy, pack(1, t.seed), 0, 0, t.dir, t.tilt, 0, 0, -9, Math.min(1, G.terrain.forestAt(t.x, t.z) * 1.15), 0], t.o);
    });
    this.cells = gridOf(this.list);
    this.reach = 0;
    for (const t of this.list) this.reach = Math.max(this.reach, t.plant.reach[t.plant.reach.length - 1]);
  }
  equip(mats, cover) {
    const Q = this.G.quality, low = Q.tier === 'low';
    this.k = { low: 0.6, medium: 0.8, high: 1, ultra: 1.25 }[Q.tier] || 1;
    this.cover = cover;
    this.main?.dispose();
    this.near?.dispose();
    const P = Object.values(this.plants);
    this.main = new Batches(
      P.flatMap((p) => p.lod.map((l) => l.n)),
      mats.main,
      { cap: (n) => (n > 700 ? 6 : n > 200 ? 160 : n > 60 ? 420 : n > 25 ? 700 : n > 8 ? 1500 : 4200), order: 1 },
    );
    this.group.add(this.main.group);
    this.near = low
      ? null
      : new Batches(
          P.filter((p) => p.cast).map((p) => p.lod[Math.min(1, p.lod.length - 1)].n),
          mats.main,
          { cap: () => 160, depth: mats.depth },
        );
    if (this.near) this.group.add(this.near.group);
    this.dirty = this.shadeDirty = true;
  }
  /** Draw one plant from `data` at every level of detail that is due at distance d. */
  _push(p, data, o, d) {
    for (let l = 0; l < p.lod.length; l++) {
      const a = l ? p.reach[l - 1] * this.k : 0, b = p.reach[l] * this.k;
      if (d > a - 0.5 && d < b * 1.16 + 0.9) this.main.push(p.lod[l], BAND, data, o, band(a, b));
    }
  }
  fit(view) {
    const { x, z } = view, D = this.data, R = this.reach * this.k * 1.16 + 2, winter = this.G.u.uWeather.value[0] > 0.7;
    this.dirty = false;
    this.main.clear();
    eachCell(this.cells, x, z, R, (c) => {
      if (!view.sees(c.x, c.y0 - 1, c.z, c.y1 - c.y0 + 1, c.r)) return;
      for (const t of c.list) {
        const p = t.plant, d = Math.hypot(t.x - x, t.z - z);
        if (
          !t.shown ||
          d > p.reach[p.reach.length - 1] * this.k * 1.16 + 1 ||
          !view.sees(t.x, t.y - 0.6, t.z, t.h + 0.6, (p.len ? p.len * 0.6 : 1.6) * t.sx + 0.4 + d * 0.02)
        )
          continue;
        this._push(p, D, t.o, d);
      }
    });
    this.cover?.each(view, winter, (p, data, o, d) => this._push(p, data, o, d));
    this.main.flush();
  }
  shade(cam) {
    if (!this.near) return;
    const e = cam.matrixWorld.elements, x = e[12], z = e[14];
    if (!this.shadeDirty && Math.hypot(x - this.sx, z - this.sz) < 3) return;
    this.sx = x;
    this.sz = z;
    this.shadeDirty = false;
    this.near.clear();
    eachCell(this.cells, x, z, 34, (c) => {
      for (const t of c.list)
        if (t.plant.cast && t.shown && Math.hypot(t.x - x, t.z - z) < 32)
          this.near.push(t.plant.lod[Math.min(1, t.plant.lod.length - 1)], ALWAYS, this.data, t.o);
    });
    this.near.flush();
  }
  /** The same for boulders, stumps and logs. */
  ground(ball, view) {
    eachCell(this.cells, view.x, view.z, FOOT, (c) => {
      if (!view.sees(c.x, c.y0, c.z, c.y1 - c.y0, c.r)) return;
      for (const t of c.list) {
        const { r, len } = t.plant;
        if (!r || !t.shown || Math.hypot(t.x - view.x, t.z - view.z) > FOOT || !view.sees(t.x, t.y, t.z, t.h, 3)) continue;
        for (const k of len ? [-0.33, 0, 0.33] : [0]) {
          const d = k * len * t.sx || 0;
          ball(t.x + Math.cos(t.yaw) * d, t.y + r * t.sx * 0.7, t.z - Math.sin(t.yaw) * d, r * t.sx * (len ? 1.6 : 0.95));
        }
      }
    });
  }
  touch() {
    this.dirty = true;
  }

  // ---------- food ----------
  nearestEdible(x, z, max = 3) {
    let b = null, bd = max;
    for (const e of this.edibles)
      if (e.amount > 0.05) {
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < bd) {
          bd = d;
          b = e;
        }
      }
    return b;
  }
  _show(e) {
    const t = e.thing;
    this.data[t.o + 6] = pack(e.amount, t.seed);
    t.shown = e.max > 0 ? 1 : 0;
    this.dirty = this.shadeDirty = true;
  }
  bite(e, amt = 0.34) {
    if (!e) return 0;
    const a = Math.min(e.amount, amt);
    e.amount -= a;
    if (e.amount < 0.02) e.amount = 0;
    this._show(e);
    const wood = this.G.env.season === 1,
      c =
        { berry: [0.3, 0.1, 0.05], lichen: [0.3, 0.34, 0.24], mushroom: [0.42, 0.2, 0.09], apple: [0.6, 0.4, 0.15], lily: [0.1, 0.2, 0.05] }[e.kind] ||
        (wood ? [0.25, 0.18, 0.12] : [0.24, 0.26, 0.06]);
    if (a > 0)
      this.G.fx?.burst({
        x: e.x, y: Math.max(e.y, 0) + (e.kind === 'lily' || e.kind === 'pondweed' ? 0.1 : 0.7 * e.thing.h), z: e.z, n: 7, kind: 'leaf', color: c, size: 0.06,
        speed: 1.2, up: 0.8, gravity: -2, drag: 1.5, life: 1.3, flutter: true, jitter: 0.5,
      });
    return a;
  }
  /** Everything grows back to what the season offers. */
  regrow(season) {
    for (const e of this.edibles) {
      e.max = FOOD[e.kind].year[season] ?? 1;
      e.amount = e.max;
      this._show(e);
    }
    for (const t of this.list)
      if (t.burst) {
        t.burst = false;
        t.shown = 1;
        solid(this.G, t);
      }
    this.shadeDirty = this.dirty = true;
  }
}
