// Where everything stands, and in which season. Distances are metres from the middle of each place; yaw 0 looks north.
import * as THREE from 'three';
import { Site, AUTUMN, WINTER, SPRING, SUMMER } from './site.js';
import { strung } from './camp.js';
import { PLACES, PULLOFFS, STANDS, WALLOWS, LAKE } from '../layout.js';
import { road, nearLine } from '../heightfield.js';
import { RNG, lerp, yawTo, TAU } from '../../core/math.js';

const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), CLOSED = AUTUMN | WINTER | SPRING, WARM = [1, 0.56, 0.2],
  PARTY = [[1, 0.5, 0.12], [0.9, 0.06, 0.03], [0.1, 0.5, 0.08], [0.06, 0.16, 0.8], [0.9, 0.4, 0.02]];
const RED = [0.42, 0.035, 0.022], BLUE = [0.03, 0.11, 0.27], GREEN = [0.05, 0.12, 0.06], ORANGE = [0.75, 0.13, 0.01], TEAL = [0.03, 0.2, 0.2], CREAM = [0.72, 0.68, 0.58];

/** Free room around a spot in metres: distance to the nearest trunk or boulder. */
const room = (G, x, z, r = 7) => {
  let d = r;
  for (const c of G.colliders.query(x, z, r, [])) if (!c.soft && (c.kind === 'tree' || c.kind === 'rock' || c.kind === 'log'))
    d = Math.min(d, Math.hypot(c.x - x, c.z - z) - (c.r || 1));
  return d;
};
/** The first of some places with enough room, or else the roomiest. */
function pick(G, list, need) {
  let best = list[0], most = -1; for (const p of list) { const d = room(G, p[0], p[1], need + 1); if (d >= need) return p; if (d > most) { most = d; best = p; } }
  return best;
}
/** A point beside the road. dir +1 drives west, -1 east; off = metres to the right of the driver. yaw faces oncoming traffic. */
export function verge(x, z, dir, off) {
  const l = nearLine(road, x, z), f = l.t * (road.length - 1) - l.i, a = road[l.i], b = road[l.i + 1], tx = l.tx * dir, tz = l.tz * dir;
  return [lerp(a[0], b[0], f) - tz * off, lerp(a[1], b[1], f) + tx * off, Math.atan2(tx, tz)];
}

/** Bolt something to a thing so it moves along: a mirror, a door. p = position in the parent's own space. */
function bolt(S, t, s, p, yaw, o = {}) {
  const pos = new V(...p), quat = new Q().setFromAxisAngle(UP, yaw),
    k = S.put(s, 0, 0, { col: false, how: 'light', ...o, on: t, seasons: t.seasons, bolt: { pos, quat } });
  k.h.pos.copy(pos).applyQuaternion(t.rest.quat).add(t.rest.pos); k.h.quat.copy(t.rest.quat).multiply(quat); k.rest.pos.copy(k.h.pos); k.rest.quat.copy(k.h.quat);
  k.x = k.h.pos.x; k.y = k.h.pos.y; k.z = k.h.pos.z; k.yaw = k.yaw0 = t.yaw + yaw; return k;
}
/** Sit something on top of another thing: lunch on a log. */
const onTop = (S, t, s, x, y, z, yaw = 0, o = {}) => { const k = bolt(S, t, s, [x, y, z], yaw, o); k.bolt = null; return k; };

const MIRRORS = { pickup: [0.93, 1.16, -0.62], suv: [0.9, 1.18, -0.6], van: [0.9, 1.2, -1.75] };
function vehicle(S, s, x, z, yaw, o = {}) {
  const t = S.put(s, x, z, { yaw, how: 'vehicle', kind: 'truck', name: 'Pickup truck', fx: 'metal', landing: 'truck', tilt: 1, xp: 12, ...o }), [a, b, c] = MIRRORS[s[0]];
  for (const m of [1, -1]) bolt(S, t, m > 0 ? 'mirror' : ['mirror', { left: true }], [a * m, b, c], 0, { name: 'Wing mirror', fx: 'metal', color: o.color, xp: 3 });
  return t;
}
const chair = (S, x, z, yaw, color, o = {}) => S.put('lawnChair', x, z,
  { yaw, color, how: 'light', kind: 'lawnChair', name: 'Lawn chair', loot: 'chair', fx: 'metal', landing: 'lawnChair', xp: 8, ...o });
const cooler = (S, x, z, yaw, color, o = {}) => S.put('cooler', x, z,
  { yaw, color, how: 'light', kind: 'cooler', name: 'Beer cooler', loot: 'cooler', fx: 'plastic', spill: [['can', 7], ['ice', 16], ['sausage', 4]], xp: 12, ...o });
const potty = (S, x, z, yaw, o = {}) => {
  const t = S.put('potty', x, z, { yaw, how: 'topple', kind: 'portaPotty', name: 'Porta-potty', landing: 'portaPotty', fx: 'plastic', chip: [0.02, 0.12, 0.34],
    blue: true, spill: [['roll', 4]], xp: 40, ...o });
  bolt(S, t, 'pottyDoor', [-0.44, 0.06, -0.56], 0, { door: true, ajar: -0.12, name: 'Porta-potty door', fx: 'plastic', chip: [0.02, 0.12, 0.34], xp: 3 }); return t;
};
const fire = (S, x, z, o = {}) => S.put(['fireRing', { grate: !!o.grate }], x, z,
  { how: 'fire', kicked: ['fireRing', { grate: !!o.grate, kicked: true }], kind: 'campfire', name: 'Campfire', landing: 'campfire', fx: 'ember', mass: 150,
  lamp: 'always', fire: 1, spill: [['coal', 14]], xp: 10, col: { soft: true }, ...o });
const table = (S, x, z, yaw, o = {}) => S.put('picnicTable', x, z,
  { yaw, how: 'light', kind: 'picnicTable', name: 'Picnic table', landing: 'picnicTable', spill: [['splinter', 9]], xp: 14, ...o });
/** A run of bulbs. pts are relative to x, z on the ground; the collider hangs under the lowest part so antlers find it before noses do. */
function lights(S, x, z, yaw, pts, o = {}) {
  const hang = strung({ pts, sag: o.sag, gap: o.gap }).at, a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2,
    rot = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), low = Math.min(...pts.map((p) => p[1])) - (o.sag ?? 0.28);
  return S.put(['bulbs', { pts, cols: o.cols, sag: o.sag ?? 0.28, gap: o.gap ?? 0.3 }], x, z,
    { yaw, how: 'cloth', kind: 'stringLights', name: 'String lights', loot: 'lights', takes: true, fx: 'plastic', lamp: 'night', xp: 14,
    col: { x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, hx: L * 0.92, hz: 0.3, rot, y: low - 0.7, h: 1.5, soft: true },
    glow: hang.map((p, j) => ({ x: p[0], y: p[1] - 0.07, z: p[2], color: o.cols ? o.cols[j % o.cols.length] : WARM, size: o.cols ? 0.32 : 0.55, gain: 0.25,
    light: j === hang.length >> 1 ? o.light ?? 0 : 0 })), ...o });
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
/** The first thing you ever ram: one man, one log, one sandwich. */
function garyLog(W) {
  const { x, z } = PLACES.garyLog, S = new Site(W, 'garyLog', { x, z, r: 9, worn: [11, 0.62] }), yaw = yawTo(x, z, LAKE.x, LAKE.z);
  S.frame(0, 0, yaw, () => {
    const log = S.put('bigLog', 0.25, 0.16, { yaw: 0.05, y: -0.05, how: 'light', kind: 'log', name: "Gary's lunch log", mass: 300, xp: 6, col: { soft: true },
      spill: [['splinter', 6]], tilt: 0.6 });
    onTop(S, log, 'lunchbox', 0.72, 0.545, 0.0, 0.35, { name: 'Lunchbox', kind: 'lunchbox', fx: 'metal', xp: 5 });
    onTop(S, log, 'sandwich', 1.05, 0.548, 0.0, 0, { name: 'Half a sandwich', xp: 2 });
    onTop(S, log, 'thermos', -0.62, 0.545, 0.02, 0.6, { name: 'Thermos', fx: 'metal', xp: 3 });
    S.put('newspaper', -1.3, 0.72, { rot: [1.05, 0.25, 0.04], y: 0.12, how: 'light', col: { soft: true, h: 0.4 }, kind: 'newspaper', name: 'Newspaper', fx: 'cloth',
      xp: 2 });
    S.put('backpack', 1.75, 0.62, { yaw: 2.9, rot: [-0.24, 2.9, 0], how: 'light', col: { soft: true }, color: [0.13, 0.11, 0.05], kind: 'backpack', name: 'Backpack',
      fx: 'cloth', xp: 6 });
  }); return S;
}

function cabin(W) {
  const { x, z } = PLACES.cabin, S = new Site(W, 'cabin', { x, z, r: 30, reflect: true, worn: [23, 0.78] });
  S.frame(3, -1, Math.PI / 2, () => { // from here on -Z is the porch side, toward the lake
    S.put('cabin', 0, 0, { how: 'fixed', name: "Gary's cabin", landing: 'roof',
      col: [{ x: 0, z: 1.2, hx: 3.95, hz: 3.35, h: 4.7 }, { x: 0, z: -3.5, hx: 4.1, hz: 1.35, h: 2.95 }], lamp: 'night',
      smoke: { x: 3.91, y: 6.35, z: 1.7, big: 1, n: 26 }, glow: [{ x: 0.72, y: 2.35, z: -2.5, color: WARM, size: 0.9, light: 9 },
      ...[[-2.2, -2.5, 0, -1, 1.9, 0.5], [2.3, -2.5, 0, -1, 1.9, 0.5], [-3.9, -0.15, -1, 0], [-3.9, 2.45, -1, 0], [3.9, -0.85, 1, 0], [0, 4.6, 0, 1]].map(
        ([a, b, ox, oz, size = 1.4, gain = 0.4]) => ({ x: a, y: 1.9, z: b, out: [ox, oz], color: WARM, size, gain }))] });
    S.put(['icicles', { L: 4.1 }], 0, -4.98, { y: 2.62, seasons: WINTER, fx: 'metal' });
    S.put('wreath', 0, -2.13, { y: 1.72, seasons: WINTER, how: 'light', col: { x: 0, z: -2.9, hx: 0.9, hz: 0.75, y: -1.7, h: 2.4, soft: true }, name: 'Holiday wreath',
      kind: 'wreath', loot: 'wreath', fx: 'straw', chip: [0.03, 0.09, 0.03], xp: 8 });
    lights(S, 0, -5.06, 0, [[-4.0, 2.66, 0], [-1.33, 2.66, 0], [1.33, 2.66, 0], [4.0, 2.66, 0]],
      { cols: PARTY, sag: 0.16, gap: 0.24, seasons: WINTER | AUTUMN, name: 'Porch lights' });
    S.put(['woodStack', { n: 15, rows: 8 }], -4.75, 1.4, { yaw: Math.PI / 2, how: 'fixed', name: 'Woodpile', kind: 'woodpile', landing: 'woodpile',
      spill: [['splinter', 10]] });
    S.put('shovel', -3.0, -5.35, { rot: [-0.18, 0.3, 0.05], seasons: WINTER, how: 'light', name: 'Snow shovel', kind: 'shovel', xp: 4 });
    for (const [a, b, s] of [[-3.35, -5.3, 1], [-2.9, -5.45, 0.72]])
      S.put('pumpkin', a, b, { scale: s, yaw: a * 3, seasons: AUTUMN, how: 'light', name: 'Pumpkin', kind: 'pumpkin', chip: [0.6, 0.2, 0.02], xp: 6 });
  });
  const truck = vehicle(S, ['pickup', { plate: 'plateA', load: 'junk', rust: 0.6, dirt: 0.55, two: [0.46, 0.42, 0.32] }], -7.2, 8.6, 0.42,
    { color: [0.12, 0.17, 0.15], quiet: true, name: "Gary's pickup", flip: "Gary's truck, relocated" });
  S.truck = truck;
  S.put('axeStump', -8.5, -6.5, { how: 'light', mass: 90, name: 'Chopping block', kind: 'stump', xp: 5 });
  S.frame(-8.5, -6.5, 0, () => {
    for (let i = 0; i < 5; i++) { const a = i * 1.35 + 0.4; S.put('splinter', Math.cos(a) * (0.6 + i * 0.13), Math.sin(a) * (0.7 + i * 0.1), { yaw: a * 2.1, far: 40 }); }
  });
  S.put('doris', -13.5, 3.2, { yaw: Math.PI / 2 - 0.2, how: 'topple', thin: true, firm: 3.5, slow: 1, kind: 'decoy', name: 'Plywood Doris', landing: 'plywoodCow',
    spill: [['splinter', 8]], xp: 15 });
  S.put('target', 9.5, -15.5, { yaw: -2.4, how: 'topple', kind: 'target', name: 'Archery target', fx: 'straw', landing: 'archeryTarget', xp: 10 });
  S.put('pit', 13, -9.5, { tilt: 1 }); S.wear(13, -9.5, 2.6, 1);
  const loo = S.put('outhouse', 13, -9.5, { yaw: Math.PI / 2 + 0.25, how: 'topple', kind: 'outhouse', name: 'Outhouse', landing: 'outhouse', slow: 0.7,
    spill: [['splinter', 16], ['roll', 2]], xp: 35 });
  bolt(S, loo, 'dish', [0.1, 2.42, 0.2], 2.4, { name: 'Satellite dish', kind: 'dish', fx: 'metal', xp: 6 });
  S.put('clothesLine', 13.2, 2.5, { yaw: Math.PI / 2, how: 'cloth', stiff: 1, kind: 'clothesLine', name: 'Clothes line', loot: 'pants',
    robbed: ['clothesLine', { robbed: true }], landing: 'clothesLine', fx: 'cloth', seasons: AUTUMN | SPRING | SUMMER, xp: 10 });
  S.put('grill', -5.6, -9.6, { yaw: 2.2, how: 'light', kind: 'grill', name: 'Barbecue', fx: 'ember', spill: [['coal', 12], ['sausage', 5]], landing: 'barbecue',
    seasons: SUMMER | SPRING, xp: 12 });
  chair(S, -9.2, -1.6, 1.75, GREEN, { seasons: AUTUMN | SPRING | SUMMER }); chair(S, -9.0, 0.1, 1.4, RED, { seasons: AUTUMN | SUMMER });
  cooler(S, -9.4, -0.75, 1.2, BLUE, { seasons: AUTUMN | SUMMER });
  S.put(['drum', { rust: true }], -11, 9.8, { how: 'light', kind: 'drum', name: 'Oil drum', fx: 'metal', xp: 6 });
  S.put('bucket', -3.4, 4.9, { how: 'light', kind: 'bucket', name: 'Bucket', fx: 'metal', xp: 3, col: { soft: true } });
  return S;
}

function dock(W) {
  const { x, z } = PLACES.dock, S = new Site(W, 'dock', { x, z, r: 26, reflect: true, worn: [9, 0.6] });
  const d = S.put('dock', 0, -5.4, { abs: 0, how: 'fixed', name: 'Dock', landing: 'dock', // these only stop swimmers
    col: [{ z: -6.2, hx: 0.9, hz: 6.9, y: -2, h: 2.2, kind: 'furniture' }, { z: -14.2, hx: 2.25, hz: 1.2, y: -2, h: 2.2, kind: 'furniture' }] });
  S.deck(d, [[-0.95, -13.05, 0.95, 0.75], [-2.3, -15.42, 2.3, -12.98]], () => 0.66);
  const boat = (s, x0, z0, yaw, o) => {
    S.put(s, x0, z0, { abs: -0.09, yaw, how: 'float', seasons: SUMMER | AUTUMN, fx: 'wood', spill: [['splinter', 8]], xp: 14, ...o });
  };
  boat('canoe', 2.35, -15.6, 0.16, { color: RED, kind: 'canoe', name: 'Canoe', landing: 'canoe' });
  boat('rowboat', -2.25, -13.2, -0.1, { kind: 'rowingBoat', name: 'Rowing boat', landing: 'rowingBoat', seasons: SUMMER });
  S.put('duck', 4.9, -11.2, { abs: -0.05, yaw: 0.8, how: 'float', kind: 'duckFloatie', name: 'Duck floatie', loot: 'ring', fx: 'plastic', chip: [0.8, 0.6, 0.04],
    seasons: SUMMER, xp: 12 });
  S.put('canoe', 5.6, 0.8, { rot: [0, 1.15, Math.PI], y: 0.44, color: RED, how: 'light', kind: 'canoe', name: 'Canoe', landing: 'canoe', seasons: WINTER | SPRING,
    spill: [['splinter', 8]], xp: 14 });
  S.put('rowboat', -5.8, 0.4, { rot: [0, -0.9, Math.PI], y: 0.56, how: 'light', kind: 'rowingBoat', name: 'Rowing boat', landing: 'rowingBoat', seasons: CLOSED,
    spill: [['splinter', 8]], xp: 14 });
  S.put(['sign', { pic: 'loon', w: 0.95, h: 0.62, y: 1.5, shape: 'rect', post: 'wood' }], 2.6, 1.6,
    { yaw: Math.PI + 0.25, how: 'light', kind: 'sign', name: 'Loon Lake sign', xp: 6 });
  const p = S.put(['post', { H: 1.5 }], -1.5, -3.6, { how: 'light', name: 'Post', xp: 3 });
  onTop(S, p, 'lifeRing', 0.03, 1.12, 0.08, Math.PI, { name: 'Life ring', fx: 'plastic', xp: 4 });
  chair(S, 1.0, -19.9, 0.35, BLUE, { abs: 0.67, seasons: SUMMER | AUTUMN }); cooler(S, 1.7, -19.4, 0.2, RED, { abs: 0.67, seasons: SUMMER });
  S.put('bucket', 0.25, -20.2, { abs: 0.67, how: 'light', kind: 'bucket', name: 'Bait bucket', fx: 'metal', xp: 3, seasons: SUMMER | AUTUMN }); return S;
}

function bridge(W) {
  const { x, z } = PLACES.bridge, S = new Site(W, 'bridge', { x, z, r: 24 }), yaw = 1.478,
    b = S.put('bridge', -1, 0, { yaw, abs: 1.62, how: 'fixed', name: 'Two-Plank Bridge',
    col: [-1.75, 1.75].map((x) => ({ x, hx: 0.08, hz: 14.3, y: -1.3, h: 2.3, kind: 'fence' })) });
  S.deck(b, [[-1.75, -14.5, 1.75, 14.5]], (_, lz) => -0.16 * Math.cos((lz / 14.5) * Math.PI * 0.5) ** 2 - 0.05);
  const [sx, sz, sy] = verge(x + 20, z, 1, 3.6);
  S.put(['sign', { pic: 'bridge', w: 1.05, h: 0.7, y: 1.55, shape: 'rect', post: 'wood' }], sx - x, sz - z,
    { yaw: sy, how: 'light', kind: 'sign', name: 'Bridge sign', xp: 6 });
  return S;
}

function orchard(W) {
  const G = W.G, { x, z, r } = PLACES.orchard, S = new Site(W, 'orchard', { x, z, r: r + 12 }), R = new RNG(77),
    spot = pick(G, [[-14, -8], [-16, 4], [-13, -14], [14, -13], [-19, -3], [16, 8], [0, -20], [-20, 9]].map(([a, b]) => [x + a, z + b]), 6.2), bx = spot[0] - x,
    bz = spot[1] - z, by = yawTo(bx, bz, 0, 0);
  S.frame(bx, bz, by, () => {
    const barn = S.put('barn', 0, 0, { how: 'frame', kind: 'barn', name: 'The old barn', landing: 'roof', eave: 2.9,
      col: { x: 0, z: 0, hx: 3.5, hz: 4.3, h: 4.6, kind: 'building' }, xp: 40 });
    for (const [a, b, w, y] of [[-5.1, -3.2, 0.3, 0], [-5.0, -2.2, 0.1, 0], [-5.05, -2.7, 0.25, 0.46], [5.4, -5.2, 1.4, 0], [2.6, -6.4, 0.6, 0]])
      S.put('bale', a, b, { yaw: w, y, how: 'light', kind: 'bale', name: 'Hay bale', landing: 'hayBale', fx: 'straw', xp: 6 });
    barn.leaning = S.put(['ladder', { H: 3.6 }], -3.75, 1.2, { rot: [0.3, -Math.PI / 2, 0], how: 'light', name: 'Ladder', kind: 'ladder', xp: 5,
      col: { hx: 0.25, hz: 0.3, h: 2 } });
    S.put(['drum', { rust: true }], 4.3, -3.4, { how: 'light', kind: 'drum', name: 'Rain barrel', fx: 'metal', xp: 6 });
  });
  // what is left of the fence
  const n = 34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, d = r - 1.5 + R.range(-0.2, 0.2), px = Math.cos(a) * d, pz = Math.sin(a) * d;
    if (R.chance(0.36) || Math.hypot(px - bx, pz - bz) < 7.5 || G.terrain.roadAt(x + px, z + pz) > 0.05 || room(G, x + px, z + pz, 2) < 0.9) continue;
    S.put(['railFence', { L: 2.9, seed: 1 + (i % 3) }], px, pz, { yaw: -a + Math.PI / 2, tilt: 0.5, how: 'light', kind: 'fence', name: 'Rail fence',
      spill: [['splinter', 5]], xp: 5, col: { kind: 'fence' } });
  }
  const crow = pick(G, [[6, 6], [7, -2], [2, 9], [-2, 5]].map(([a, b]) => [x + a, z + b]), 2.4);
  S.put('scarecrow', crow[0] - x, crow[1] - z, { yaw: yawTo(crow[0], crow[1], x + 40, z + 60), how: 'light', kind: 'scarecrow', name: 'Scarecrow', landing: 'scarecrow',
    fx: 'straw', xp: 12 });
  const pile = pick(G, [[2, -6], [-4, -3], [4, 14], [10, -8]].map(([a, b]) => [x + a, z + b]), 1.8);
  for (const [a, b, w, y, full] of [[0, 0, 0.2, 0, 1], [0.62, 0.1, -0.1, 0, 1], [0.3, 0.05, 0.1, 0.34, 1], [1.4, 0.7, 0.9, 0, 0]])
    S.put(['crate', { full: !!full }], pile[0] - x + a, pile[1] - z + b,
    { yaw: w, y, seasons: AUTUMN, how: 'light', kind: 'appleCrate', name: 'Apple crate', spill: [['splinter', 5]], xp: 8 });
  const [ex, ez, ey] = verge(x - 28, z + 90, -1, 4.2);
  S.put(['sign', { pic: 'eggs', w: 0.8, h: 0.55, y: 1.05, shape: 'rect', post: 'wood' }], ex - x, ez - z,
    { yaw: ey, how: 'light', kind: 'sign', name: 'Egg stand sign', far: 160, xp: 6 });
  return S;
}

function tower(W) {
  const { x, z } = PLACES.tower, S = new Site(W, 'tower', { x, z, r: 22, reflect: true }), leg = (a, b) => ({ x: a, z: b, r: 0.32, h: 14, kind: 'building' });
  S.put('tower', 0, 0, { yaw: 2.6, how: 'fixed', name: 'Fire lookout', landing: 'fireLookout', lamp: 'night',
    col: [leg(-2.6, -2.6), leg(2.6, -2.6), leg(2.6, 2.6), leg(-2.6, 2.6)], glow: [{ x: 0, y: 17.6, z: 0, color: WARM, size: 2.6, gain: 0.6 }] });
  S.put('bench', -5.4, 5.2, { yaw: 2.4, how: 'light', name: 'Bench', kind: 'bench', mass: 80, xp: 6 });
  S.put(['woodStack', { n: 9, rows: 5 }], 5.4, -4.4, { yaw: 0.6, how: 'fixed', name: 'Woodpile', kind: 'woodpile' });
  S.put(['drum', { rust: false }], 5.0, 3.0, { color: GREEN, how: 'light', kind: 'drum', name: 'Water drum', fx: 'metal', xp: 6 });
  S.put(['sign', { pic: 'fire', w: 1.1, h: 0.8, y: 1.6, shape: 'rect', post: 'wood' }], 7.5, 8.2,
    { yaw: 2.3, how: 'light', kind: 'sign', name: 'Fire danger sign', xp: 6 });
  return S;
}

function lookout(W) {
  const { x, z } = PLACES.lookout, S = new Site(W, 'lookout', { x, z, r: 18 }); S.frame(4.4, 4.4, Math.PI / 4, () => { // +Z falls away toward the lake
    for (const [a, w] of [[-5.9, 0.22], [-2.8, 0.08], [0.35, 0], [3.5, -0.12]])
      S.put(['guardRail', { L: 3 }], a, 1.7 - a * a * 0.03, { yaw: Math.PI + w, tilt: 0.9, how: 'light', kind: 'guardRail', name: 'Guard rail', landing: 'guardRail',
      fx: 'metal', xp: 10, col: { kind: 'fence' } });
    S.put('coinScope', 0.9, 0.4, { yaw: Math.PI, how: 'topple', firm: 7, kind: 'coinScope', name: 'Coin-operated binoculars', fx: 'metal', xp: 15 });
    S.put('bench', -2.4, -1.2, { yaw: Math.PI, how: 'light', name: 'Bench', kind: 'bench', mass: 80, xp: 6 });
    S.put(['sign', { pic: 'lookout', w: 1.25, h: 0.8, y: 1.3, shape: 'rect', post: 'wood', posts: [-0.45, 0.45] }], 4.4, -1.8,
      { yaw: 0.5, how: 'light', kind: 'sign', name: 'Lookout sign', xp: 6 });
    S.put('cairn', -5.6, -2.2, { how: 'light', name: 'Cairn', kind: 'cairn', fx: 'stone', mass: 60, xp: 8 });
  }); return S;
}

function sawmill(W) {
  const { x, z } = PLACES.sawmill, S = new Site(W, 'sawmill', { x, z, r: 36, worn: [30, 0.6] }); const posts = [];
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) posts.push({ x: lerp(-8.5, 8.5, i / 5), z: s * 4.4, r: 0.16, h: 3.6, kind: 'building' });
  S.put('millShed', -4, -4, { yaw: 0.04, how: 'fixed', name: 'Mill shed', kind: 'shed', landing: 'roof',
    col: [...posts, { x: 0, z: 0, hx: 8.8, hz: 4.8, y: 3.7, h: 0.7, kind: 'building' }] });
  S.put('burner', 14.8, 10.2, { yaw: 0.8, how: 'fixed', name: 'Sawdust burner', kind: 'burner', landing: 'sawdustBurner',
    col: [{ r: 3.7, h: 3 }, { r: 2.6, y: 3, h: 4.4 }] });
  S.put('conveyor', 5.8, -1.8, { yaw: -2.498, how: 'fixed', name: 'Conveyor', kind: 'conveyor',
    col: [{ z: -5.5, hx: 0.5, hz: 5.6, y: 1.9, h: 2.2, kind: 'building' }, { z: -1.4, hx: 0.5, hz: 1.7, h: 1.6, kind: 'building' }] });
  S.put(['heap', { R: 3.6, H: 2.3 }], -9.4, 5.6, { how: 'none', name: 'Sawdust' });
  S.put(['heap', { R: 2.2, H: 1.2, seed: 2 }], 7.4, 7.6, { how: 'none', name: 'Sawdust' });
  S.put(['logDeck', { n: 8, rows: 3, L: 5 }], -14.6, 12.4, { yaw: 0.25, how: 'fixed', name: 'Log deck', kind: 'logDeck', landing: 'logDeck' });
  S.put('lumber', 9.8, -10.6, { yaw: 1.2, how: 'fixed', name: 'Lumber stack', kind: 'lumber', landing: 'lumberStack' });
  S.put('lumber', 7.4, -13.2, { yaw: 1.32, scale: 0.94, how: 'fixed', name: 'Lumber stack', kind: 'lumber', landing: 'lumberStack' });
  for (const [a, b, c, rust] of [[-14.4, -3.1, RED, 0], [-14.9, -3.7, null, 1], [-14.1, -3.9, BLUE, 0], [6.6, 2.0, null, 1]])
    S.put(['drum', { rust: !!rust }], a, b, { color: c || undefined, yaw: a, how: 'light', kind: 'drum', name: 'Oil drum', fx: 'metal', xp: 6 });
  S.put(['drum', { rust: true }], 9.2, 1.4, { rot: [Math.PI / 2, 0.7, 0], y: 0.28, how: 'light', kind: 'drum', name: 'Oil drum', fx: 'metal', xp: 6 });
  const [gx, gz, gy] = verge(x - 4, 38, 1, -5.4);
  S.put(['sign', { pic: 'closed', w: 1.0, h: 0.7, y: 1.4, shape: 'rect', post: 'wood' }], gx - x, gz - z,
    { yaw: gy, how: 'light', kind: 'sign', name: 'Closed sign', xp: 6 });
  for (const a of [-3.2, 1.2]) S.put('barrier', gx - x + 4 + a, gz - z + 2.6, { yaw: 0.1, how: 'light', kind: 'barrier', name: 'Barrier', fx: 'metal', xp: 6 }); return S;
}

function burncamp(W) {
  const { x, z } = PLACES.burncamp, S = new Site(W, 'burncamp', { x, z, r: 18, worn: [10, 0.7] });
  S.put('burntTent', -2.4, 1.4, { yaw: 0.6, how: 'light', kind: 'tent', name: 'What was a tent', fx: 'ember', mass: 6, xp: 8 });
  S.put(['fireRing', { cold: true }], 1.6, 3.8, { how: 'fire', kicked: ['fireRing', { cold: true, kicked: true }], kind: 'campfire', name: 'Fire ring', fx: 'stone',
    mass: 150, col: { soft: true }, xp: 4 });
  S.put(['sign', { pic: 'fire', w: 1.1, h: 0.8, y: 1.55, shape: 'rect', post: 'wood' }], -6.8, 8.2,
    { yaw: 2.6, how: 'light', kind: 'sign', name: 'Fire danger sign', xp: 8 });
  S.put(['drum', { rust: true }], 4.4, 0.6, { how: 'light', kind: 'drum', name: 'Oil drum', fx: 'metal', xp: 6 });
  chair(S, 3.4, 5.0, 0.9, [0.03, 0.03, 0.032], { name: 'Fireproof chair' });
  S.put(['sitLog', { L: 1.8 }], 0.2, 5.9, { yaw: 0.15, how: 'light', name: 'Log seat', kind: 'log', xp: 4, col: { soft: true } });
  cooler(S, 4.2, 4.2, 1.9, [0.05, 0.05, 0.055], { seasons: SUMMER | AUTUMN, name: 'Singed cooler' }); return S;
}

function camp(W) {
  // the fire is the middle of everything
  const { x, z } = PLACES.camp, S = new Site(W, 'camp', { x, z, r: 30, worn: [31, 0.7] }), on = { seasons: SUMMER }, off = { seasons: CLOSED }, fx = 0, fz = 3;
  const to = (a, b) => yawTo(a, b, fx, fz), pole = (a, b, H = 2.85) => S.put(['post', { H }], a, b,
    { ...on, yaw: a, how: 'light', name: 'Light pole', kind: 'pole', xp: 4 });
  // trodden earth: the fire, the awning, tent doors, the kitchen, the ball court, the swing, the queue for the toilet, and the way in
  for (const w of [[fx, fz, 5, 0.9], [7.6, -2.2, 3.2, 0.85], [4.3, 11.8, 3, 0.85], [-8.3, 5, 3.4, 0.85], [-9.6, -9.6, 5.5, 0.75], [11, 5, 3, 0.8],
    [16.4, -7.2, 2.8, 0.95], [-3.8, -10.8, 3, 0.95]]) S.wear(...w);
  for (let i = 0; i < 9; i++) S.wear(2.6 - i * 0.3 + Math.sin(i * 1.3) * 0.5, -20 + i * 2.3, 2.4, 0.8);
  fire(S, fx, fz, on);
  S.put(['fireRing', { cold: true }], fx, fz, { ...off, how: 'fire', kicked: ['fireRing', { cold: true, kicked: true }], kind: 'campfire', name: 'Fire ring', fx: 'stone',
    mass: 150, col: { soft: true }, xp: 4 });
  for (const [a, L] of [[0.35, 1.9], [2.35, 1.7], [4.0, 1.8]])
    S.put(['sitLog', { L }], fx + Math.sin(a) * 2.15, fz + Math.cos(a) * 2.15,
    { yaw: a, how: 'light', name: 'Log seat', kind: 'log', xp: 4, col: { soft: true }, spill: [['splinter', 4]] });
  for (const [a, d, c] of [[1.3, 2.35, GREEN], [1.78, 2.5, RED], [3.2, 2.4, BLUE], [5.35, 2.6, ORANGE]]) {
    const px = fx + Math.sin(a) * d, pz = fz + Math.cos(a) * d; chair(S, px, pz, to(px, pz) + 0.12, c, on);
  }
  // a square of bulbs over the fire, a little lower than somebody's antlers
  const P = [[4.6, -1.0], [-4.7, -0.4], [-3.6, 8.2], [2.4, 9.3]]; for (const [a, b] of P) pole(a, b);
  P.forEach(([a, b], i) => {
    const [c, d] = P[(i + 1) % 4], L = Math.hypot(c - a, d - b) / 2;
    lights(S, (a + c) / 2, (b + d) / 2, Math.atan2(-(d - b), c - a), [[-L, 2.78, 0], [L, 2.78, 0]], { ...on, sag: 0.46, gap: 0.42, light: i % 2 ? 4 : 0 });
  });
  // 1: the trailer. It has been here since before the campground.
  S.frame(9.6, -3.6, to(9.6, -3.6) - Math.PI / 2 - 0.12, () => {
    S.put('trailer', 0, 0, { how: 'fixed', kind: 'trailer', name: 'Camper trailer', landing: 'camperTrailer', fx: 'metal', lamp: 'night', shut: CLOSED,
      col: { hx: 1.1, hz: 2.45, h: 2.6, kind: 'vehicle' }, xp: 10, glow: [{ x: 1.3, y: 1.65, z: -0.9, color: WARM, size: 1.4, gain: 0.5, seasons: SUMMER },
      { x: 1.3, y: 1.9, z: 0.8, color: WARM, size: 1.1, light: 6, seasons: SUMMER }] });
    S.put('awning', 0, 0, { ...on, how: 'cloth', kind: 'awning', name: 'Awning', landing: 'awning', fx: 'cloth', xp: 14,
      col: { x: 2.2, z: 0, hx: 1.05, hz: 1.7, y: 1.7, h: 0.8, soft: true } });
    chair(S, 2.6, -1.1, -1.2, TEAL, on); chair(S, 2.7, 0.7, -1.75, TEAL, on); cooler(S, 1.7, 1.45, -1.5, RED, on);
    const box = S.put('crate', 2.9, -0.2, { ...on, yaw: 0.2, how: 'light', name: 'Crate', kind: 'crate', xp: 5 });
    onTop(S, box, 'thermos', 0.05, 0.33, 0, 0, { name: 'Thermos', fx: 'metal', xp: 3 });
    lights(S, 0, 0, 0, [[3.25, 2.02, 1.9], [3.25, 2.02, -1.9]], { ...on, cols: PARTY, sag: 0.14, gap: 0.26 });
    S.put('gnome', 2.0, -2.5, { ...on, yaw: -1.4, how: 'light', col: { soft: true }, name: 'Garden gnome', kind: 'gnome', fx: 'stone', xp: 7 });
    S.put('grill', 4.0, 2.5, { ...on, yaw: 0.4, how: 'light', kind: 'grill', name: 'Barbecue', fx: 'ember', lamp: 'always', spill: [['coal', 14], ['sausage', 6]],
      landing: 'barbecue', xp: 14, smoke: { x: 0, y: 1.05, z: 0, big: 0, n: 5, a: 0.5 } });
  });
  // 2: the van, whose owners are finding themselves
  vehicle(S, ['van', { top: CREAM, dirt: 0.3 }], 13.0, 5.6, 0.28, { ...on, color: [0.36, 0.12, 0.03], name: 'Camper van', kind: 'van', landing: 'camperVan',
    flip: 'Van life, briefly' });
  S.put('clothesLine', 11.4, 11.6, { ...on, yaw: 0.75, how: 'cloth', stiff: 1, kind: 'clothesLine', name: 'Clothes line', loot: 'pants',
    robbed: ['clothesLine', { robbed: true }], landing: 'clothesLine', fx: 'cloth', xp: 10 });
  chair(S, 10.6, 4.4, 1.2, ORANGE, on); cooler(S, 10.8, 5.6, 1.4, TEAL, on);
  // 3: glamping
  S.frame(5.2, 14.8, to(5.2, 14.8), () => {
    S.put('bell', 0, 0, { ...on, how: 'cloth', kind: 'tent', name: 'Glamping tent', loot: 'disco', landing: 'glampingTent', fx: 'cloth', lamp: 'night', xp: 30,
      col: { r: 2.4, h: 2.6 }, glow: [{ x: 0, y: 1.6, z: -0.6, color: WARM, size: -3.4, gain: 0.35, light: 7 }] });
    for (const [a, b, h, c, s] of [[-2.5, -2.3, 1.95, [0.85, 0.8, 0.68], 1], [-1.6, -2.9, 2.1, [0.8, 0.34, 0.2], 0.8], [1.6, -2.9, 2.1, [0.85, 0.8, 0.68], 1.15],
      [2.5, -2.3, 1.95, [0.75, 0.55, 0.25], 0.85]]) {
      const p = S.put(['post', { H: h + 0.12 }], a, b, { ...on, scale: 0.8, y: 0, how: 'light', name: 'Lantern pole', kind: 'pole', mass: 5, xp: 2 });
      onTop(S, p, 'paperLantern', 0.03, (h + 0.12) * 0.8 + 0.02, 0.01, 0,
        { scale: s, color: c, name: 'Paper lantern', kind: 'lantern', fx: 'cloth', lamp: 'night', xp: 3, mass: 1,
        glow: [{ x: 0, y: -0.2, z: 0, color: [1, 0.6, 0.3], size: 0.7, gain: 0.45 }] });
    }
  });
  // 4: the family. Two tents, one hammock, no plan.
  S.put(['dome', { W: 1.3, D: 1.15, H: 1.42 }], -3.8, 14.4, { ...on, yaw: to(-3.8, 14.4) - 0.25, color: ORANGE, how: 'cloth', kind: 'tent', name: 'Dome tent',
    landing: 'tent', fx: 'cloth', lamp: 'night', xp: 16, glow: [{ x: 0, y: 0.8, z: 0, color: [1, 0.4, 0.1], size: -1.9, gain: 0.25 }] });
  S.put('hammock', -8.6, 13.4, { ...on, yaw: 0.6, color: [0.5, 0.06, 0.04], how: 'cloth', kind: 'hammock', name: 'Hammock', loot: 'hammock', takes: true,
    landing: 'hammock', fx: 'cloth', xp: 12 });
  S.put(['dome', { W: 1.55, D: 1.35, H: 1.6, accent: [0.5, 0.42, 0.3] }], -12.2, 9.4,
    { ...on, yaw: to(-12.2, 9.4), color: BLUE, how: 'cloth', kind: 'tent', name: 'Family tent', landing: 'tent', fx: 'cloth', lamp: 'night', xp: 16,
    glow: [{ x: 0, y: 0.9, z: 0, color: [0.4, 0.55, 0.75], size: -2.1, gain: 0.16 }] });
  S.put('kitchen', -8.6, 4.2, { ...on, yaw: to(-8.6, 4.2) + 0.4, how: 'light', kind: 'campKitchen', name: 'Camp kitchen', loot: 'pan', landing: 'campKitchen',
    fx: 'metal', lamp: 'night', spill: [['sausage', 6], ['can', 4]], xp: 18, glow: [{ x: -0.38, y: 0.96, z: 0.14, color: WARM, size: 0.6, gain: 0.4 }] });
  cooler(S, -9.7, 5.7, 0.5, BLUE, on); cooler(S, -10.4, 5.2, 0.9, ORANGE, on); const t1 = table(S, -7.4, 8.4, 0.5, on);
  onTop(S, t1, 'tableClutter', 0, 0, 0, 0, { name: 'Lunch', spill: [['can', 3]], fx: 'plastic', xp: 4 }); chair(S, -5.9, 10.6, 0.9, RED, on);
  // 5: one man, one truck, one very small tent
  S.put(['dome', { W: 0.95, D: 1.15, H: 1.1, accent: [0.2, 0.2, 0.16] }], -12.6, -0.6,
    { ...on, yaw: to(-12.6, -0.6) - 0.3, color: GREEN, how: 'cloth', kind: 'tent', name: 'One-man tent', landing: 'tent', fx: 'cloth', xp: 14 });
  vehicle(S, ['pickup', { plate: 'plateB', load: 'tarp', rust: 0.15, dirt: 0.4, rim: [0.03, 0.03, 0.03], seed: 3 }], -15.6, -5.6, 1.0,
    { ...on, color: [0.02, 0.05, 0.14], flip: 'Parked it for him' });
  chair(S, -10.6, -2.0, -1.5, GREEN, on);
  S.put('backpack', -11.2, 1.0, { ...on, yaw: 1.1, color: ORANGE, how: 'light', col: { soft: true }, kind: 'backpack', name: 'Backpack', fx: 'cloth', xp: 6 });
  // things the campground owns
  S.put('volleyNet', -9.6, -9.6, { ...on, yaw: 0.35, how: 'cloth', stiff: 1, kind: 'volleyballNet', name: 'Volleyball net', landing: 'volleyballNet', fx: 'cloth',
    xp: 14 });
  potty(S, -3.2, -12.8, Math.PI); potty(S, -4.65, -12.9, Math.PI + 0.04, on);
  for (const a of [-0.9, 0.5])
    S.put('bearBin', a, -13.2, { yaw: Math.PI, how: 'light', mass: 140, kind: 'garbageBin', name: 'Bear-proof bin', fx: 'metal', spill: [['can', 5]], xp: 12 });
  S.put('infoBoard', 3.7, -15.4, { yaw: 0.1, how: 'light', kind: 'infoBoard', name: 'Information board', landing: 'infoBoard', spill: [['splinter', 8]], xp: 10 });
  S.put(['woodStack', { n: 11, rows: 6 }], 7.2, -13.2, { yaw: 0.05, how: 'fixed', kind: 'woodpile', name: 'Firewood', landing: 'woodpile' });
  const t2 = table(S, 3.0, -8.6, 1.2, on); onTop(S, t2, 'newspaper', 0.1, 0.77, 0.3, 0.5, { name: 'Newspaper', fx: 'cloth', xp: 2 });
  S.put('stackedTables', 4.0, -9.6, { ...off, yaw: 0.2, how: 'light', kind: 'picnicTable', name: 'Picnic tables', spill: [['splinter', 14]], xp: 16 });
  S.put('stackedTables', 6.3, -9.3, { ...off, yaw: 0.05, how: 'light', kind: 'picnicTable', name: 'Picnic tables', spill: [['splinter', 14]], xp: 16 });
  S.put('tarpPile', 8.2, -7.6, { ...off, yaw: 0.35, how: 'light', kind: 'tarp', name: 'Tarp', fx: 'cloth', xp: 8 });
  S.frame(16.4, -7.2, 1.0, () => {
    S.put('swingFrame', 0, 0, { how: 'fixed', name: 'Swing frame', kind: 'swing',
      col: [[-1.9, -0.7], [1.9, -0.7], [-1.9, 0.7], [1.9, 0.7]].map(([a, b]) => ({ x: a, z: b, r: 0.12, h: 3.2 })) });
    const bare = S.put(['swing', { bare: true }], 0, 0, { y: 3.12, seasons: 0 });
    S.put('swing', 0, 0, { y: 3.12, how: 'swing', twin: bare, name: 'Tire swing', kind: 'tireSwing', loot: 'tire', fx: 'plastic', chip: [0.03, 0.03, 0.03], xp: 12,
      col: { r: 0.45, y: -2.6, h: 0.9 } });
  });
  const [gx, gz, gy] = verge(x + 14, z - 34, 1, -4.6), g = { yaw: gy };
  S.put(['sign', { pic: 'camp', w: 1.7, h: 1.05, y: 1.5, shape: 'rect', post: 'wood', posts: [-0.7, 0.7] }], gx - x, gz - z,
    { ...g, how: 'light', mass: 30, kind: 'sign', name: 'Campground sign', landing: 'campgroundSign', xp: 10 });
  S.put(['sign', { pic: 'closed', w: 0.8, h: 0.55, y: 1.1, shape: 'rect', post: 'wood' }], 4.4, -20.6,
    { ...off, yaw: 0.15, how: 'light', kind: 'sign', name: 'Closed sign', xp: 6 });
  for (const a of [0.9, 2.6]) S.put('barrier', a, -20.2, { ...off, yaw: 0.05, how: 'light', kind: 'barrier', name: 'Barrier', fx: 'metal', xp: 6 });
  chair(S, 3.4, 5.6, to(3.4, 5.6), RED, { ...off, name: 'The last lawn chair' }); return S;
}

/** Vehicles where the hunters walk in from. In autumn each has a camp to match its owner. */
function pulloffs(W) {
  const G = W.G, CARS = [
    [['pickup', { plate: 'plateC', load: 'junk', rust: 0.35, dirt: 0.8, seed: 5 }], { color: [0.30, 0.045, 0.03], name: 'Muddy pickup' }],
      [['suv', { bar: true, rack: true, plate: 'plateB', dirt: 0.25, rim: [0.02, 0.02, 0.02] }], { color: [0.014, 0.015, 0.017], name: 'Very clean SUV', kind: 'suv' }],
      [['van', { top: [0.5, 0.5, 0.47], dirt: 0.8 }], { color: [0.07, 0.13, 0.10], name: 'Hunting van', kind: 'van' }],
    [['pickup', { plate: 'plateA', load: 'wood', rust: 0.25, dirt: 0.6, seed: 9, rim: [0.45, 0.45, 0.44] }], { color: [0.48, 0.46, 0.40], name: 'Work truck' }],
      [['suv', { roof: [0.52, 0.51, 0.46], plate: 'plateC', dirt: 0.5, seed: 4 }], { color: [0.10, 0.13, 0.08], name: 'Expedition SUV', kind: 'suv' }],
  ];
  return PULLOFFS.filter((p) => Math.hypot(p.x, p.z) < 450).map((p, i) => {
    const l = nearLine(road, p.x, p.z), along = [], side = Math.sign((p.x - road[l.i][0]) * -l.tz + (p.z - road[l.i][1]) * l.tx) || 1;
    for (const a of [0, 3, -3, 6, -6, 9, -9]) { const [vx, vz, vy] = verge(p.x + l.tx * a, p.z + l.tz * a, side, 4.9); along.push([vx, vz, vy]); }
    const [cx, cz, cy] = pick(G, along, 3.4), S = new Site(W, 'pulloff' + i, { x: cx, z: cz, r: 16, worn: [11, 0.75] }), [s, o] = CARS[i % CARS.length],
      flip = i % 2 ? Math.PI : 0;
    vehicle(S, s, 0, 0, cy + flip, o); S.spotAt = [cx, cz];
    S.frame(0, 0, cy, () => { // -X points away from the road
      const far = (a, b, need) => {
        const list = [];
        for (const da of [0, 1.5, 3]) for (const db of [0, 2, -2, 4, -4]) {
          const w = S.at(a - da, b + db); if (G.terrain.roadAt(w[0], w[1]) < 0.02 && G.terrain.waterDepthAt(w[0], w[1]) <= 0) list.push([w[0], w[1], a - da, b + db]);
        }
        return list.length ? pick(G, list, need) : null;
      }, A = { seasons: AUTUMN };
      const t = far(-5.6, -2.2, 2.7);
      if (t) S.put('wallTent', t[2], t[3], { ...A, yaw: -Math.PI / 2 + 0.3, tilt: 0.5, how: 'cloth', stiff: 0, kind: 'tent', name: 'Hunting tent', landing: 'wallTent',
        fx: 'cloth', lamp: 'night', xp: 22, glow: [{ x: 0, y: 1.4, z: 0, color: WARM, size: -3, gain: 0.3 }] });
      const f = far(-3.2, 3.0, 1.3);
      if (f) { fire(S, f[2], f[3], { ...A, light: 8 }); chair(S, f[2] - 0.4, f[3] + 1.75, 0.2, ORANGE, A); if (i % 2) chair(S, f[2] + 1.5, f[3] + 1.0, 1.1, GREEN, A); }
      cooler(S, -1.75, -0.9, 0.3, ORANGE, { ...A, name: 'Orange cooler' }); if (i === 0) cooler(S, -1.8, -0.1, 0.1, ORANGE, { ...A, name: 'Second orange cooler' });
      if (i === 1) S.put('tripod', -2.1, 1.7, { ...A, how: 'light', name: 'Tripod', kind: 'tripod', fx: 'metal', xp: 6, col: { soft: true } });
      S.put('backpack', -1.55, 2.0, { ...A, yaw: 1.4, color: [0.12, 0.11, 0.06], how: 'light', col: { soft: true }, kind: 'backpack', name: 'Backpack', fx: 'cloth',
        xp: 6 });
    }); return S;
  });
}

/** Signs, cones and mailboxes along the road. */
function roadside(W) {
  const G = W.G, sites = [], group = (key, x, z, r, fn) => {
    const S = new Site(W, key, { x, z, r });
    fn(S, (px, pz, dir, off) => {
      let v = verge(px, pz, dir, off);
      for (const k of [0, 2, -2, 4, -4, 6]) { const w = verge(px + k, pz, dir, off); if (room(G, w[0], w[1], 2.4) > 1.1) { v = w; break; } }
      return [v[0] - x, v[1] - z, v[2]];
    });
    sites.push(S);
  };
  const diamond = (S, [a, b, c], pic, name, o = {}) => S.put(['sign', { pic, w: 0.76, h: 0.76, y: 2.0, shape: 'diamond', post: 'steel' }], a, b,
    { yaw: c, how: 'light', kind: 'roadSign', name, fx: 'metal', chip: [0.6, 0.42, 0.03], xp: 10, ...o }),
    plate = (S, [a, b, c], pic, name, o = {}) => S.put(['sign', { pic, w: 0.6, h: 0.75, y: 2.0, shape: 'rect', post: 'steel' }], a, b,
    { yaw: c, how: 'light', kind: 'roadSign', name, fx: 'metal', xp: 8, ...o }), M = { loot: 'sign' };
  group('road-east', 318, 34, 34, (S, v) => {
    diamond(S, v(332, 34, 1, 3.5), 'moose', 'Moose crossing sign', M); plate(S, v(300, 31, -1, 3.5), 'speed', 'Speed limit sign');
  });
  group('mailboxes', 240, 30, 24, (S, v) => {
    const [a, b, c] = v(241, 29, 1, -3.4);
    for (const [i, col, open] of [[0, [0.35, 0.36, 0.36], 0], [1, RED, 1], [2, [0.05, 0.12, 0.2], 0]])
      S.put(['mailbox', { open: !!open }], a + i * 0.62, b + i * 0.05,
      { yaw: c + Math.PI / 2 + (i - 1) * 0.12, color: col, how: 'light', kind: 'mailbox', name: 'Mailbox', fx: 'metal', xp: 6 });
  });
  group('road-cabin', 176, 90, 20, (S, v) => diamond(S, v(172, 94, -1, 3.5), 'moose', 'Moose crossing sign', M));
  group('road-camp', 76, 208, 26, (S, v) => { plate(S, v(84, 203, 1, 3.5), 'speed', 'Speed limit sign'); });
  group('works', -26, 236, 26, (S, v) => { // two men dug a hole here in 1998
    const cones = [];
    for (let i = 0; i < 6; i++) {
      const [a, b, c] = v(-14 - i * 3.1, 236, 1, 1.9 - i * 0.12 + (i === 3 ? 0.7 : 0));
      cones.push(S.put('cone', a, b, { yaw: c + i, rot: i === 3 ? [1.36, 0.6, 0] : undefined, y: i === 3 ? 0.14 : 0, how: 'light', kind: 'trafficCone',
        name: 'Traffic cone', loot: 'cone', fx: 'plastic', chip: [0.8, 0.14, 0.01], xp: 5 }));
    }
    for (const c of cones) c.row = cones; const [a, b, c] = v(-12, 236, 1, 2.9), [d, e, f] = v(-36, 236, -1, 2.4);
    S.put('barrier', a, b, { yaw: c, how: 'light', kind: 'barrier', name: 'Road-works barrier', fx: 'metal', lamp: 'night', blink: true, xp: 8 });
    S.put('barrier', d, e, { yaw: f, how: 'light', kind: 'barrier', name: 'Road-works barrier', fx: 'metal', lamp: 'night', blink: true, xp: 8 });
    diamond(S, v(2, 235, 1, 3.4), 'works', 'Road works sign'); plate(S, v(-46, 234, -1, 3.3), 'arrows', 'Arrow sign');
    S.put(['heap', { R: 1.5, H: 0.75, c: [0.3, 0.27, 0.23], seed: 3 }], v(-25, 236, 1, 3.9)[0], v(-25, 236, 1, 3.9)[1], { how: 'none', name: 'Gravel' }); });
  group('road-west', -270, 204, 28, (S, v) => {
    diamond(S, v(-262, 203, 1, 3.5), 'moose', 'Moose crossing sign', M); plate(S, v(-284, 206, -1, 3.5), 'speed', 'Speed limit sign');
  });
  return sites;
}

/** Ladder stands, on the trees the forest keeps for them. */
function stands(W) {
  const G = W.G, T = G.terrain; return STANDS.map((s) => {
    let best = 0, low = 1e9; const tree = G.veg?.trees?.find((t) => t.stand === s.id || Math.hypot(t.x - s.x, t.z - s.z) < 0.6);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, fx = -Math.sin(a), fz = -Math.cos(a), y0 = T.heightAt(s.x, s.z), step = Math.abs(T.heightAt(s.x + fx * 1.5, s.z + fz * 1.5) - y0),
        want = yawTo(s.x, s.z, 0, 0), off = Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))),
        c = step * 3 + off * 0.35 + (room(G, s.x + fx * 3, s.z + fz * 3, 2) < 1.4 ? 2 : 0);
      if (c < low) { low = c; best = a; }
    }
    const S = new Site(W, 'stand' + s.id, { x: s.x, z: s.z, r: 5, worn: [4, 0.6] }), r = tree?.r || 0.34; let seat, ladder;
    S.frame(0, 0, best, () => {
      ladder = S.put('standLadder', 0, 0, { how: 'none', name: 'Tree stand ladder', fx: 'metal', y: 0.02 });
      seat = S.put('standSeat', 0, -0.72 - (r - 0.34), { y: 4.95, how: 'stand', name: 'Tree stand', kind: 'stand', fx: 'metal', xp: 25, col: false });
    });
    seat.ladder = ladder; seat.y0 = seat.y;
    const [x, z] = [seat.x, seat.z];
    W.list.push({ kind: 'stand', id: s.id, x: s.x, z: s.z, y: seat.y, pos: seat.pos, tree, seat: { x, y: seat.y, z, yaw: best }, get broken() { return !!seat.state; },
      fall: (nx, nz) => W.ram.fall(seat, nx, nz), shake: (k) => W.ram.shake(seat, k) });
    W.stands.push({ seat, x: s.x, z: s.z }); return S;
  });
}

/** Lonely things in the woods: trail cameras, traps, a blind, and somebody small who should not be there. */
function woods(W) {
  const G = W.G, R = new RNG(1861), sites = [], trees = (G.veg?.trees || []).filter((t) => t.standing !== false && t.r > 0.15 && t.r < 0.3 && t.stand === undefined);
  const near = [[-70, -150], [-40, 150], [250, 170], [-176, -80], [70, -196], [120, 300], [-250, 60], [280, -150], [-130, 246]];
  for (const [i, [x, z]] of near.entries()) {
    let t = null, d = 1e9; for (const c of trees) { const q = Math.hypot(c.x - x, c.z - z); if (q < d) { d = q; t = c; } } if (!t || d > 40) continue;
    const S = new Site(W, 'cam' + i, { x: t.x, z: t.z, r: 1 }); let yaw = R.range(0, TAU), open = -1;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, q = room(G, t.x - Math.sin(a) * 4, t.z - Math.cos(a) * 4, 4); if (q > open) { open = q; yaw = a; } }
    S.tree = t;
    S.cam = S.put(['trailCam', { r: 0.2 }], 0, 0, { yaw, y: 1.25, scale: (t.r * 0.97) / 0.2, how: 'light', kind: 'trailCam', name: 'Trail cam', fx: 'plastic',
      chip: [0.09, 0.085, 0.05], xp: 8, col: { r: t.r + 0.16, y: -0.4, h: 0.8, soft: true } });
    sites.push(S);
  }
  for (const [i, [x, z]] of [[-172, -46], [252, -118]].entries()) {
    const [a, b] = pick(G, [[x, z], [x + 4, z + 3], [x - 4, z + 5], [x + 2, z - 6]], 2), S = new Site(W, 'trap' + i, { x: a, z: b, r: 3, worn: [3, 0.92] }),
      P = i ? PLACES.cabin : PLACES.start;
    S.frame(0, 0, yawTo(a, b, P.x, P.z), () => {
      const t = S.put('trap', 0, 0, { yaw: 0.6, tilt: 1, how: 'trap', kind: 'trap', name: 'Bear trap', loot: 'trap', fx: 'metal', xp: 12,
        col: { r: 0.42, h: 0.6, y: -0.1, soft: true } });
      S.put('apple', 0, 0, { y: 0.045, how: 'light', col: false, on: t, name: 'Bait', xp: 1 });
      S.put(['sign', { pic: 'trap', w: 0.62, h: 0.43, y: 0.66, shape: 'rect', post: 'wood' }], 0.35, 0.75,
        { yaw: 0.12, how: 'light', kind: 'sign', name: 'Reassuring sign', xp: 5, mass: 7, col: { soft: true } });
    });
    sites.push(S);
  }
  {
    const w = WALLOWS[2], [a, b] = pick(G, [[w.x + 15, w.z + 9], [w.x - 14, w.z + 10], [w.x + 4, w.z + 17], [w.x + 12, w.z - 12]], 2.6),
      S = new Site(W, 'blind', { x: a, z: b, r: 8, worn: [6, 0.6] });
    S.frame(0, 0, yawTo(a, b, w.x, w.z), () => {
      S.put('blind', 0, 0, { how: 'cloth', kind: 'blind', name: 'Camo blind', loot: 'net', landing: 'camoBlind', fx: 'cloth', xp: 14 });
      S.put('horn', 1.5, -0.5, { how: 'light', kind: 'horn', name: 'Birch-bark moose horn', xp: 5, col: { soft: true, h: 0.4 } });
      S.put('tripod', 1.8, 0.4, { how: 'light', kind: 'tripod', name: 'Tripod', fx: 'metal', xp: 6, col: { soft: true } }); chair(S, -1.8, 0.5, 0.2, GREEN);
    });
    sites.push(S);
  }
  { // the gnome: one of him, somewhere else every season
    const homes = [[PLACES.throne.x + 0.2, PLACES.throne.z + 5.2], [PLACES.tower.x + 1.2, PLACES.tower.z + 0.8], [PLACES.cabin.x + 16.5, PLACES.cabin.z - 7.6],
      [PLACES.garyLog.x + 3.4, PLACES.garyLog.z + 5]];
    for (const [i, [x, z]] of homes.entries()) {
      const S = new Site(W, 'gnome' + i, { x, z, r: 9, worn: [3, 0.75] });
      S.gnome = S.put('gnome', 0, 0, { yaw: 2, seasons: 1 << i, how: 'light', col: { soft: true }, kind: 'gnome', name: 'Suspicious gnome', landing: 'gnome', fx: 'stone',
        xp: 13 });
      sites.push(S);
    } }
  return sites;
}

/** Everything, nearest places to the start first. */
export function layOut(W) {
  return [garyLog(W), cabin(W), dock(W), camp(W), bridge(W), orchard(W), tower(W), lookout(W), sawmill(W), burncamp(W), ...pulloffs(W), ...roadside(W), ...stands(W),
    ...woods(W)];
}
