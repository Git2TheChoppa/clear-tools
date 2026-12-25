// The standing and falling trees: which level of detail each one gets, what throws shadows, how they whip about and come down.
import * as THREE from 'three';
import { clamp, RNG } from '../../core/math.js';
import { seasonal } from '../palette.js';
import { Batches, ALWAYS, FELLED } from './batch.js';
import { STRIDE } from './planting.js';

const CELL = 32, HALF = 544, W = (HALF * 2) / CELL, CLOSE = 17; // trees nearer than CLOSE metres throw the shadow of their real branches
const SOFT = { birch: 1, aspen: 1, apple: 1 }, BARE = { snag: 1, burnt: 1 }, SKIRT = { sapSpruce: 1, sapPine: 1, spruceYoung: 1 };
/** Metres within which trees, stones and logs darken the ground they stand on. */
export const FOOT = 22;
/** Grid cells touched by a square around (x, z): fn(cell). */
export function eachCell(cells, x, z, r, fn) {
  const i0 = Math.max(0, Math.floor((x - r + HALF) / CELL)), i1 = Math.min(W - 1, Math.floor((x + r + HALF) / CELL)),
    j0 = Math.max(0, Math.floor((z - r + HALF) / CELL)), j1 = Math.min(W - 1, Math.floor((z + r + HALF) / CELL));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const c = cells[j * W + i];
      if (c) fn(c);
    }
}
/** Sorts things with x, y, z, h into 32 m cells that know their own extent. */
export function gridOf(list) {
  const cells = new Array(W * W).fill(null);
  for (const t of list) {
    const i = Math.floor((t.x + HALF) / CELL), j = Math.floor((t.z + HALF) / CELL),
      c = (cells[j * W + i] ||= { x: (i + 0.5) * CELL - HALF, z: (j + 0.5) * CELL - HALF, y0: 1e9, y1: -1e9, r: 27, list: [] });
    c.list.push(t);
    c.y0 = Math.min(c.y0, t.y);
    c.y1 = Math.max(c.y1, t.y + t.h);
    t.cell = c;
  }
  return cells;
}

export class Forest {
  constructor(G, lib, plants, planted) {
    this.G = G;
    this.lib = lib;
    this.trees = planted.trees;
    this.data = planted.data;
    this.stumpModels = { birch: plants.splinterBirch, burnt: plants.splinterChar, other: plants.splinter };
    this.group = new THREE.Group();
    G.scene.add(this.group);
    this.dirty = true;
    this.due = [];
    this.stumps = new Map();
    this.down = new Set();
    this.rng = new RNG(7);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.cells = gridOf(this.trees);
    this.lit = { x: 1e9, z: 0, L: new Float32Array(3) };
  }
  /** (Re)build everything that depends on the quality tier or on new materials. */
  equip(mats, impostors) {
    this.mats = mats;
    this.imp = impostors;
    const Q = this.G.quality, low = Q.tier === 'low';
    this.main?.dispose();
    this.near?.dispose();
    for (const m of [this.cards, this.crowd]) {
      m?.geometry.dispose();
      m?.removeFromParent();
    }
    this.crowd = impostors.crowd(this.buffer, this.trees.length);
    this.group.add(this.crowd);
    // detail bands in metres: start and end of each cross-fade
    const a = low ? 0 : Q.lod0 * 0.36, b = Q.lod0, c = Q.lod1;
    this.band = [a, a + 3, b, b + 5, c, c + 12];
    this.still = null;
    this.blend(false);
    const sizes = [...this.lib.flatMap((t) => t.lod.map((l) => l.n)), ...Object.values(this.stumpModels).flatMap((p) => p.lod.map((l) => l.n))],
      many = Math.ceil(Math.PI * (c + 12) ** 2 * 0.02);
    this.main = new Batches(sizes, mats.main, { cap: (n) => (n > 900 ? 100 : n > 220 ? 460 : many), order: 1 });
    this.group.add(this.main.group);
    // shadows: real branches close by, one card per tree further off. The low tier has no cards, only trunks.
    const caster = (t) => (low ? t.trunk : t.lod[1]).n;
    this.near = new Batches(this.lib.map(caster), mats.main, { cap: () => (low ? 700 : 110), depth: mats.depth });
    this.group.add(this.near.group);
    this.cards = low ? null : impostors.casters(1800);
    if (this.cards) this.group.add(this.cards);
    this.dirty = this.shadeDirty = true;
  }
  /** Sets where one level of detail takes over from the next. While you move they blend over a few metres; in a photograph the pattern of that would show. */
  blend(still) {
    if (still === this.still) return;
    this.still = still;
    const R = this.mats.uniforms.uLodR.value, { far } = this.G.quality, [a0, a1, b0, b1, c0, c1] = this.band.map((v, i, B) => (still ? (B[i & 6] + B[i | 1]) / 2 + (i & 1) * 0.01 : v));
    R[0].set(0, 0, a0, a1);
    R[1].set(this.band[0] ? a0 : 0, this.band[0] ? a1 : 0, b0, b1);
    R[2].set(b0, b1, c0, c1);
    R[FELLED].set(b0, b1, far * 0.6, far * 0.7);
    R[7].set(0, 0, CLOSE, CLOSE + 3);
    this.imp.setRange(c0, c1, far * 0.9, far);
  }
  /** Rebuild the draw lists for what this view can see. */
  fit(view) {
    const { band, lib, data, main } = this, { x, z } = view, D = band[5] + 1, low = band[0] === 0;
    main.clear();
    this.dirty = false;
    eachCell(this.cells, x, z, D, (c) => {
      if (!view.sees(c.x, c.y0, c.z, c.y1 - c.y0, c.r)) return;
      for (const t of c.list) {
        const o = t.id * STRIDE, d = Math.hypot(t.x - x, t.z - z);
        if (d > D || !view.sees(t.x, t.y, t.z, t.h, (t.fallen ? t.h : 4.5) + d * 0.02)) continue;
        const L = lib[t.model].lod;
        if (!low && d < band[1] + 0.5) main.push(L[0], 0, data, o);
        if ((low || d > band[0] - 0.5) && d < band[3] + 0.5) main.push(L[1], 1, data, o);
        if (d > band[2] - 0.5 && !t.fallen) main.push(L[2], 2, data, o);
      }
    });
    for (const t of this.down) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d > band[2] - 0.5 && d < this.G.quality.far * 0.7 && view.sees(t.x, t.y, t.z, t.h, t.h)) main.push(lib[t.model].lod[2], FELLED, data, t.id * STRIDE);
    }
    for (const s of this.stumps.values()) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < band[4]) main.push(s.plant.lod[d < 25 ? 0 : 1], ALWAYS, s.data, 0);
    }
    main.flush();
  }
  /** Choose what throws shadows around the camera. */
  shade(cam) {
    const G = this.G, Q = G.quality, S = G.u.uSunDir.value, l = this.lit, e = cam.matrixWorld.elements, fl = Math.hypot(e[8], e[10]) || 1, R = Q.shadowR,
      ex = e[12], ez = e[14], x = ex - (e[8] / fl) * R * 0.62, z = ez - (e[10] / fl) * R * 0.62;
    if (!this.shadeDirty && Math.hypot(x - l.x, z - l.z) < 2.5 && S[0] * l.L[0] + S[1] * l.L[1] + S[2] * l.L[2] > 0.9998) return;
    l.x = x;
    l.z = z;
    l.L[0] = S[0];
    l.L[1] = S[1];
    l.L[2] = S[2];
    this.shadeDirty = false;
    const { data, lib, near, cards } = this, k = 1 / Math.max(0.12, Math.hypot(S[0], S[2])), sx = S[0] * k, sz = S[2] * k,
      reach = Math.min(70, 20 / Math.max(0.12, S[1] * k)), A = cards?.data.array, R2 = (R + 5) ** 2;
    near.clear();
    let n = 0;
    eachCell(this.cells, x, z, R + reach, (c) => {
      for (const t of c.list) {
        let dx = t.x - x, dz = t.z - z;
        const u = clamp(dx * sx + dz * sz, 0, reach);
        dx -= sx * u;
        dz -= sz * u;
        if (dx * dx + dz * dz > R2) continue;
        const o = t.id * STRIDE, d = Math.hypot(t.x - ex, t.z - ez);
        if (!cards) {
          near.push(lib[t.model].trunk, ALWAYS, data, o);
          continue;
        }
        if (t.fallen) {
          if (d < 45) near.push(lib[t.model].lod[1], ALWAYS, data, o);
          continue;
        }
        if (d < CLOSE + 3.5) near.push(lib[t.model].lod[1], 7, data, o);
        if (d > CLOSE - 0.5 && n < cards.max) {
          for (let q = 0; q < 8; q++) A[n * 8 + q] = data[o + q];
          n++;
        }
      }
    });
    near.flush();
    if (!cards) return;
    cards.live = n;
    cards.visible = n > 0;
    if (n) {
      cards.data.clearUpdateRanges();
      cards.data.addUpdateRange(0, n * 8);
      cards.data.needsUpdate = true;
    }
  }
  /** What trunks, and the boughs of young conifers, take from the sky above their feet (see js/actors/shade.js). */
  ground(ball, view) {
    eachCell(this.cells, view.x, view.z, FOOT, (c) => {
      if (!view.sees(c.x, c.y0, c.z, c.y1 - c.y0, c.r)) return;
      for (const t of c.list) {
        if (t.fallen || Math.hypot(t.x - view.x, t.z - view.z) > FOOT || !view.sees(t.x, t.y, t.z, 1, 2.5)) continue;
        const { id, R } = this.lib[t.model], r = SKIRT[id] ? R * 0.55 * t.sx : t.r * 1.1;
        ball(t.x, this.G.terrain.heightAt(t.x, t.z) + r * 1.4, t.z, r);
      }
    });
  }
  /** Items a..b of the static data changed. */
  touch(a, b) {
    this.buffer.addUpdateRange(a * STRIDE, (b - a) * STRIDE);
    this.buffer.needsUpdate = true;
    this.dirty = true;
  }
  _at(delay, fn) {
    this.due.push({ at: this.G.time + delay, fn });
  }
  update() {
    const now = this.G.time;
    for (let i = this.due.length - 1; i >= 0; i--)
      if (this.due[i].at <= now || this.due[i].at > now + 30) {
        const { fn } = this.due.splice(i, 1)[0];
        fn();
      }
  }

  // ---------- coming down ----------
  topple(t, dx, dz, force = 1) {
    if (!t?.standing) return;
    const G = this.G, T = G.terrain, o = t.id * STRIDE, D = this.data, l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    t.standing = false;
    t.fallen = true;
    this.down.add(t);
    if (t.col) G.colliders.remove(t.col);
    let rise = -0.35;
    for (const k of [0.25, 0.5, 0.75, 0.95]) {
      const d = t.h * k;
      rise = Math.max(rise, Math.atan2(T.heightAt(t.x + dx * d, t.z + dz * d) - t.y - 0.3, d));
    }
    const hinge = t.r > 0.05 ? clamp(0.32 + t.r * 1.6, 0.4, 0.85) : 0.04, end = clamp(Math.PI / 2 - rise + hinge / t.h, 0.9, 2.0),
      time = clamp((Math.sqrt((2 * t.h) / 29.4) * 2.2) / (0.75 + 0.35 * clamp(force, 0, 3)), 0.32, 3.2);
    D[o + 8] = 0;
    D[o + 9] = Math.atan2(dx, dz);
    D[o + 10] = G.time;
    D[o + 11] = Math.floor(time * 32) * 4 + end;
    D[o + 15] = Math.floor(t.h * 8) + hinge;
    t.cell.r = Math.max(t.cell.r, 27 + t.h);
    if (t.r > 0.05) {
      const s = t.r * 1.04, plant = this.stumpModels[t.kind] || this.stumpModels.other;
      this.stumps.set(t.id, {
        x: t.x, z: t.z, plant, data: new Float32Array([t.x, t.y, t.z, D[o + 3], s, hinge * 2.7, 64.5, 0, 0, 0, 0, 0, 0, D[o + 13], D[o + 14], 0]),
      });
    }
    this.touch(t.id, t.id + 1);
    this.shadeDirty = true;
    G.events.emit('tree:fall', { tree: t, dx, dz });
    this._chips(t, dx, dz);
    this._at(time, () => {
      if (t.fallen) this._crash(t, dx, dz, end);
    });
  }
  _chips(t, dx, dz) {
    const fx = this.G.fx, k = clamp(t.r / 0.12, 0.3, 1.5), c = BARE[t.kind] && t.kind === 'burnt' ? [0.05, 0.045, 0.04] : [0.62, 0.45, 0.27];
    fx?.burst({
      x: t.x - dx * t.r, y: t.y + 0.5, z: t.z - dz * t.r, n: 12 * k, kind: 'chip', color: c, size: 0.09, speed: 3.6, up: 1.1, vx: dx * 2, vz: dz * 2,
      gravity: -9, life: 0.9, ground: true,
    });
    this._litter(t, 0.7, 8 * k);
  }
  /** Whatever the crown lets go of: leaves, needles or its load of snow. at = share of the height. */
  _litter(t, at, n, x = t.x, z = t.z, y = t.y + t.h * at) {
    const G = this.G, fx = G.fx;
    if (!fx) return;
    const snow = G.u.uWeather.value[0], j = Math.min(3.4, t.h * 0.22);
    if (snow > 0.35) {
      fx.burst({
        x, y, z, n: n * 0.8, kind: 'puff', color: [0.93, 0.95, 0.98], alpha: 0.5, size: 0.8, grow: 0.7, speed: 0.6, gravity: -3.2, life: 1.6, jitter: j,
      });
      fx.burst({ x, y, z, n: n * 1.4, kind: 'flake', color: [0.97, 0.98, 1], size: 0.07, speed: 1, gravity: -3.5, life: 2, jitter: j });
    }
    if (BARE[t.kind])
      return void fx.burst({
        x, y, z, n: n * 0.4, kind: 'chip', color: t.kind === 'burnt' ? [0.04, 0.037, 0.034] : [0.32, 0.27, 0.22], size: 0.1, speed: 1.2, gravity: -8, life: 1.6,
        ground: true, jitter: j,
      });
    if (SOFT[t.kind]) {
      if (G.env.season !== 1)
        fx.burst({
          x,
          y,
          z,
          n: n * 1.5,
          kind: 'leaf',
          color: seasonal(G, 'birch').map((c) => Math.min(1, c * 1.5)),
          vary: 0.5,
          size: 0.1,
          speed: 1.3,
          up: 0.4,
          gravity: -1.1,
          drag: 1.6,
          life: 4.5,
          flutter: true,
          ground: true,
          jitter: j,
        });
    } else
      fx.burst({
        x, y, z, n: n * 1.3, kind: 'needle', color: [0.13, 0.16, 0.07], vary: 0.5, size: 0.07, speed: 0.9, up: 0.3, gravity: -2.6, drag: 1.4, life: 2.6,
        flutter: true, ground: true, jitter: j,
      });
  }
  _crash(t, dx, dz, end) {
    const G = this.G, T = G.terrain, P = G.player?.pos, big = clamp(t.h / 14, 0.15, 1.3), n = big > 0.5 ? 4 : 2;
    for (let i = 1; i <= n; i++) {
      const d = ((t.h * i * 0.92) / n) * Math.sin(Math.min(end, 1.57)), x = t.x + dx * d, z = t.z + dz * d, y = T.heightAt(x, z) + 0.4;
      this._litter(t, 0, 9 * big, x, z, y + 0.6);
      G.fx?.burst({
        x, y, z, n: 5 * big, kind: 'puff', color: G.u.uWeather.value[0] > 0.4 ? [0.94, 0.96, 1] : [0.4, 0.34, 0.24], alpha: 0.38, size: 0.8 * big + 0.3,
        grow: 1.5, speed: 2, up: 0.6, life: 1.2, jitter: 0.8,
      });
    }
    if (P) {
      const d = Math.hypot(P.x - t.x, P.z - t.z);
      if (d < 45) G.shake(0.75 * big * (1 - d / 45), 0.45);
    }
    this._at(1.6, () => {
      this.shadeDirty = true;
    });
  }
  shake(t, amount = 1) {
    if (!t?.standing) return;
    const G = this.G, o = t.id * STRIDE, D = this.data, k = clamp(amount, 0.05, 1.6) * clamp(0.2 / Math.max(t.r, 0.08), 0.45, 1.5), a = this.rng.range(0, 6.283);
    this._litter(t, 0.62, 14 * k);
    if (k > 0.5) this._at(0.35, () => this._litter(t, 0.45, 9 * k));
    if (D[o + 11] === 0 && D[o + 10] !== 0) return; // leaning snags creak but stay put
    D[o + 9] = a;
    D[o + 10] = G.time;
    D[o + 11] = -k;
    this.touch(t.id, t.id + 1);
    this._at(3, () => {
      if (t.standing && D[o + 11] < 0 && G.time - D[o + 10] > 2.9) {
        D[o + 9] = D[o + 10] = D[o + 11] = 0;
        this.touch(t.id, t.id + 1);
      }
    });
  }
  /** Stand fallen trees up again (a new year, a new life). which(t) picks them. */
  restore(which = () => true) {
    let any = false;
    for (const t of this.trees)
      if (t.fallen && which(t)) {
        const o = t.id * STRIDE;
        t.fallen = false;
        t.standing = any = true;
        this.data.fill(0, o + 9, o + 12);
        this.data[o + 15] = 0;
        this.data[o + 8] = 1;
        this.stumps.delete(t.id);
        this.down.delete(t);
        t.col = this.G.colliders.addCylinder({ x: t.x, z: t.z, r: t.r, h: t.h, y: t.y, kind: 'tree', ref: t, soft: t.r < 0.07 });
        this.touch(t.id, t.id + 1);
      }
    if (any) this.shadeDirty = true;
  }
}
