// Hangs the junk on the antlers and keeps it swinging. Every item is a weight on a string, simulated in the real world: when you run, turn
// or hit a tree the hook moves and the weight follows late. All items share one skinned mesh, so the whole collection is one draw call.
import * as THREE from 'three';
import { clamp, damp, lerp, noise2, smooth, wrapPi, TAU } from '../../core/math.js';
import { lootModel, lightChain } from '../loot.js';
import { snagPoints } from '../antlers.js';
import { Model, lootMaterial, bulbOn, screenOn } from './kit.js';
import { createBird } from './bird.js';

const { sin, cos, abs, max, min, hypot } = Math, G9 = 9.81, IDENTITY = new THREE.Matrix4();
/** size: how big it looks up here (a real tyre would hide half the forest). weight: how much your neck notices. air: how much the wind grabs it. turn: how much further than towards you its front points, to the middle of the picture. floats: rises under water. */
const FIT = {
  cap: { size: 0.8, weight: 0.3, air: 0.7 }, lights: { size: 1, weight: 0.3, air: 0 }, chair: { size: 0.36, weight: 0.8, air: 0.6 }, pan: { size: 0.56, weight: 1, air: 0.12 }, net: { size: 0.5, weight: 0.4, air: 1.2 }, cowbell: { size: 0.95, weight: 0.5, air: 0.15 },
  tire: { size: 0.38, weight: 1.4, air: 0.12 }, cone: { size: 0.44, weight: 0.8, air: 0 }, nest: { size: 0.62, weight: 0.4, air: 0, turn: 0.28 }, phone: { size: 1, weight: 0.3, air: 0.25 }, ring: { size: 0.36, weight: 0.4, air: 1, turn: 0.35, floats: true }, cooler: { size: 0.42, weight: 1.3, air: 0.15, floats: true },
  hammock: { size: 0.4, weight: 0.6, air: 0.9 }, sign: { size: 0.44, weight: 1, air: 0.3 }, disco: { size: 0.62, weight: 0.8, air: 0.12 }, trap: { size: 0.5, weight: 1.1, air: 0.12 }, wreath: { size: 0.52, weight: 0.4, air: 0.6 }, pants: { size: 0.4, weight: 0.5, air: 1.2 },
};
const FLOOR = 0.34;                 // nothing swings closer to your eyes than this
const DROPS = [0, 0.06, 0.12, 0.18, 0.25];   // metres of twine an item may hang on to clear the palm in front of it
const CELL = 0.08, NX = 13, NY = 18, YMIN = -0.44, NEAR = new Float32Array(4 * NX * NY), FAR = new Float32Array(4 * NX * NY);
const PLAN = 0.04, NP = 36, UNDER = new Float32Array(2 * NP * NP);

const V = new THREE.Vector3(), A = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4(), LOW = new THREE.Matrix4(), INV = new THREE.Matrix4(), Q = new THREE.Quaternion(), QC = new THREE.Quaternion(), EUL = new THREE.Euler();

/** rack: the mesh of both antlers, rackBones: their two bones (.side is -1 or 1), children of root. place(side, M, low) gives an antler's position in the view when walking calmly, or (low = 1) with the head down for a charge. */
export function createDangle(G, U, scene, root, rack, rackBones, place, kick) {
  const material = lootMaterial(U), mesh = new THREE.SkinnedMesh(seedGeometry(), material), group = new THREE.Group(), bird = createBird(G), glow = U.uGlow.value, disco = U.uDisco.value, lamp = U.uBulb.value, shine = U.uBulbCol.value; mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(group, mesh);
  let items = [], spec = null, list = [], detail = 1, t = 0, settled = false, eyeYaw = 0, chain = null, wound = '', sparks = [], fresh = 4, marks = []; bind([...rackBones], [IDENTITY, IDENTITY]);

  function bind(bones, inverses) { mesh.skeleton?.dispose(); mesh.bind(new THREE.Skeleton(bones, inverses), IDENTITY); }

  // ---- choosing tines ----
  /** Every spot on the current antlers something could hang from, seen from the eyes at rest. */
  function spots() {
    const out = [], along = narrow() > 0.4 ? [-0.6, -0.3, 0.1, 0.28, 0.5, 0.66, 0.8] : [-0.6, -0.3, 0.1, 0.28, 0.5], between = [-0.45, -0.2, -0.1, 0, 0.2, 0.4], th = Math.tan(G.vm.camera.fov * Math.PI / 360), asp = G.vm.camera.aspect, see = (side, pos, m) => { V.copy(pos).applyMatrix4(m); const h = max(0.02, -V.z * th); return { x: (V.x * side) / (h * asp), y: V.y / h, h }; };
    const add = (side, at, dir, r, cost, tine = false, perch = false) => { const pos = new THREE.Vector3(...at), a = see(side, pos, M); if (a.h < 0.12) return; D.set(...dir).transformDirection(M); out.push({ ...a, low: see(side, pos, LOW), side, pos, dir: new THREE.Vector3(...dir), r, cost, tine, perch, dy: D.y, dx: D.x * side }); };
    for (const b of rackBones) {
      const side = b.side, has = spec && spec.size > 0 && (side < 0 ? spec.left : spec.right) !== false; if (!has && spec?.size > 0 && (spec.left || spec.right)) continue; place(side, M, 0); place(side, LOW, 1);
      if (has) for (const s of snagPoints({ ...spec, side })) { for (const u of along) add(side, s.along(u), s.dir, u < 0 ? 0 : s.r * (1 - 0.6 * u), 0.1 * abs(u), u >= 0); if (items.some((it) => it.mount === 'perch')) for (const u of between) add(side, s.along(u), s.dir, 0, 0.1 * abs(u), u >= 0, true); }
      // hardly any antler yet: it hangs from your ears, just above the picture
      if (!has || spec.size < 0.6) { INV.copy(M).invert(); for (const x of [0.7, 0.84, 0.97]) for (const z of [0.55, 0.7]) { V.set(side * x * z * th * asp, 1.06 * z * th, -z).applyMatrix4(INV); add(side, V.toArray(), [0, 1, 0], 0, 0.35); } }
    }
    return out;
  }
  /** Junk on a hook close to your eyes is made smaller still, or a tyre would fill a third of the picture. And whoever lives in the nest needs headroom. */
  const sized = (it, s, drop = 0) => it.want * (it.mount === 'perch' ? clamp(((0.95 - s.y) * s.h + drop) / ((it.box.max.y - SINK + (it.box.max.z - it.box.min.z) * 0.2) * it.want), 0.55, 1) : it.mount ? 1 : clamp(s.h / 0.34, 0.7, 1));
  /** Where the item would sit on screen with some twine: [x0, x1, y0, y1], x outwards. Its near side looks bigger than its far side. */
  function frame(it, s, drop) {
    const b = it.box, z = sized(it, s, drop), a = G.vm.camera.aspect, d = (b.max.z - b.min.z) * 0.2 * z, near = max(0.12, s.h - d), far = s.h + d, w = max(b.max.x - b.min.x, (b.max.z - b.min.z) * 0.7) * 0.5 * z, x = s.x * s.h * a, lo = (q) => q / (q < 0 ? near : far), hi = (q) => q / (q > 0 ? near : far);
    if (it.mount === 'cap') { const L = -b.min.y * z; return [lo(x + min(0, s.dx * L) - w * 0.5) / a, hi(x + max(0, s.dx * L) + w * 0.5) / a, lo(s.y * s.h - L * 0.2), hi(s.y * s.h + L * 0.9)]; }
    const y = s.y * s.h - drop - (it.mount === 'perch' ? SINK * z : 0); return [lo(x - w) / a, hi(x + w) / a, lo(y + b.min.y * z), hi(y + b.max.y * z)];
  }
  /** Where the antlers themselves are on screen, calm and with the head down: nearest and farthest bit of antler for a grid over the outer half of the picture. And, seen from above, how low they reach. */
  function survey() {
    const th = Math.tan(G.vm.camera.fov * Math.PI / 360), asp = G.vm.camera.aspect, p = rack.geometry.attributes.position, si = rack.geometry.attributes.skinIndex; NEAR.fill(99); FAR.fill(0); UNDER.fill(99); if (!rack.visible || !p) return;
    rackBones.forEach((b, k) => { for (const low of [0, 1]) { place(b.side, M, low); for (let i = 0; i < p.count; i += 2) if (si.getX(i) === k) { V.fromBufferAttribute(p, i).applyMatrix4(M); if (V.z > -0.05) continue; if (!low) { const u = (V.x * b.side / PLAN) | 0, w = (-V.z / PLAN) | 0; if (u >= 0 && u < NP && w < NP) { const c = (k * NP + w) * NP + u; if (V.y < UNDER[c]) UNDER[c] = V.y; } } const h = -V.z * th, x = ((V.x * b.side) / (h * asp) / CELL) | 0, y = Math.floor((V.y / h - YMIN) / CELL); if (x < 0 || x >= NX || y < 0 || y >= NY) continue; const c = ((low * 2 + k) * NY + y) * NX + x; if (h < NEAR[c]) NEAR[c] = h; if (h > FAR[c]) FAR[c] = h; } } });
  }
  /** How badly a screen rectangle at depth h - d .. h + d gets on with the antler, 0..1: hidden behind it, or poking through it. */
  function clash(f, side, low, h, d) {
    const x0 = max(0, (f[0] / CELL) | 0), x1 = min(NX - 1, (f[1] / CELL) | 0), y0 = max(0, Math.floor((f[2] - YMIN) / CELL)), y1 = min(NY - 1, Math.floor((f[3] - YMIN) / CELL)), o = (low * 2 + (side < 0 ? 0 : 1)) * NX * NY; let bad = 0, all = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = o + y * NX + x; all++; if (NEAR[c] < h - d) bad++; else if (NEAR[c] < h + d && FAR[c] > h - d) bad += 0.6; } return all ? bad / all : 1;
  }
  /** A nest needs antler running through it. Where it would float underneath, this grows from 0 to 1. */
  function adrift(it, { s, side, drop }) {
    const z = sized(it, s, drop), low = s.y * s.h - drop + (RIM * 0.5 - SINK) * z, r = 0.09 * z, x = s.x * s.h * G.vm.camera.aspect, d = s.h / Math.tan(G.vm.camera.fov * Math.PI / 360), o = (side < 0 ? 0 : 1) * NP * NP; let n = 0, all = 0;
    for (let w = max(0, ((d - r) / PLAN) | 0); w <= min(NP - 1, (d + r) / PLAN); w++) for (let u = max(0, ((x - r) / PLAN) | 0); u <= min(NP - 1, (x + r) / PLAN); u++) { all++; if (UNDER[o + w * NP + u] < low) n++; } return max(0, 1 - n / (0.34 * all));
  }
  /** How much of the nest is lost behind antler, 0..1: a few points round the side of it that faces you. */
  function veiled(it, { s, side, drop }) {
    const r = 0.08 * sized(it, s, drop), th = Math.tan(G.vm.camera.fov * Math.PI / 360), asp = G.vm.camera.aspect, o = (side < 0 ? 0 : 1) * NX * NY; let bad = 0;
    for (let i = 0; i < 10; i++) { const a = ((i >> 1) - 2) * 0.6, h = s.h - cos(a) * r * th, x = ((s.x * s.h * asp + sin(a) * r) / (h * asp) / CELL) | 0, y = Math.floor(((s.y * s.h - drop + ((i & 1 ? 0.04 : 0.012) - SINK) * r / 0.08) / h - YMIN) / CELL); if (x >= NX || y < 0 || y >= NY || NEAR[o + y * NX + x] < h - 0.004) bad++; } return bad / 10;
  }
  /** 0 on wide screens .. 1 on a phone held upright, where junk has to be smaller and may hang closer to the middle, or you would only see its edge. */
  const narrow = () => smooth(1.9, 0.46, G.vm.camera.aspect);
  const same = (a, b) => abs(a.x - b.x) + abs(a.y - b.y) < 0.12;
  /** Everything one item could hang from, where that puts it on screen, and how good that is by itself. home: the spot it has now; it would rather stay, and never crosses to the other antler. */
  function options(it, all, home) {
    const inner = lerp(0.58, 0.34, narrow()), list = [], loyal = home && all.some((s) => s.side === it.side); for (const s of all) if ((!loyal || s.side === it.side) && (!s.perch || it.mount === 'perch')) for (const drop of it.mount === 'cap' ? ONE : it.mount ? SINKS : DROPS) {
      const f = frame(it, s, drop), deep = (it.box.max.z - it.box.min.z) * 0.18 * sized(it, s), size = (f[1] - f[0]) * (f[3] - f[2]); let c = s.cost + drop * 0.9; if (home && it.side === s.side && same(home, s)) c -= 1; const off = max(0, f[1] - 1) / (f[1] - f[0]); c += off * 6 + max(0, off - 0.3) * 12 + max(0, inner - f[0]) * 8 + max(0, -0.28 - f[2]) * 4 + max(0, -0.46 - f[2]) * 16 + (it.mount ? max(0, f[3] - 0.97) * (it.mount === 'perch' ? 40 : 9) : max(0, f[3] - 1.05) * 1.5); if (it.mount === 'cap') c += max(0, 0.35 - s.dy) * 2 + (s.tine ? 0 : 3);
      list.push({ side: s.side, s, f, drop, size, deep, base: c, hidden: -1, cost: 0 });
    }
    return list;
  }
  /** The best of them, given where the others are. Whether the antler is in the way takes longest to find out, so that is done once, and only for those that can still win. */
  function choose(it, list, others) {
    for (const b of list) { let c = b.base; const f = b.f; for (const o of others) if (o && o.side === b.side) { const w = min(o.f[1], f[1]) - max(o.f[0], f[0]), h = min(o.f[3], f[3]) - max(o.f[2], f[2]); c += 0.12 + (o.s.pos === b.s.pos ? 0.3 : 0); if (w > 0 && h > 0) { const k = (w * h) / min(b.size, o.size); c += 6 * k + (abs(o.s.h - b.s.h) < o.deep + b.deep + 0.02 ? 1.6 * smooth(0.1, 0.4, k) : 0); } } b.cost = c; }
    list.sort((a, b) => a.cost - b.cost); let best = null; for (const b of list) {
      if (best && b.cost >= best.cost) break; const { s, f, side } = b; if (b.hidden < 0) b.hidden = it.mount === 'perch' ? 2 * clash(f, side, 0, s.h * 0.93, 0) + 8 * veiled(it, b) + 8 * adrift(it, b) : it.mount ? 2 * clash(f, side, 0, s.h * 0.93, 0) : 8 * clash(f, side, 0, s.h, b.deep) + clash(frame(it, s.low, b.drop), side, 1, s.low.h, b.deep); b.cost += b.hidden; if (!best || b.cost < best.cost) best = b;
    }
    return best;
  }
  /** Give every item a tine: inside the picture, out of the middle, not behind a palm, clear of its neighbours. Each one gets to reconsider twice,
   *  and if somebody still hangs badly, everything is tried again with the worst off choosing first. */
  function arrange(anew = false) {
    const all = (marks = spots()), order = items.filter((it) => !it.leaving && it.id !== 'lights').sort((a, b) => (b.mount ? 1 : 0) - (a.mount ? 1 : 0) || (b.spot ? 1 : 0) - (a.spot ? 1 : 0)), home = order.map((it) => (anew ? null : it.due?.s || it.spot)), had = order.map((it) => it.want), flying = items.some((it) => it.come > 0), crowd = (1 - 0.08 * max(0, order.length - 3)) * lerp(0.8, 1, smooth(0.3, 0.9, spec?.size || 0)), tall = 1 - 0.42 * narrow(), headroom = 1 - 0.24 * narrow(); survey();
    for (const it of order) it.want = it.fit.size * tall * (it.mount === 'cap' ? 1 : it.mount === 'perch' ? crowd * headroom : crowd);
    const ways = order.map((it, i) => options(it, all, home[i])), hang = (turns) => { const at = order.map(() => null); for (let pass = 0; pass < 3; pass++) for (const i of turns) { at[i] = null; at[i] = choose(order[i], ways[i], at); } const costs = at.map((b, i) => (b ? b.cost + (home[i] && !(b.side === order[i].side && same(home[i], b.s)) ? MOVED : 0) : 20)); return { at, costs, cost: costs.reduce((a, b) => a + b, 0) }; };
    let best = hang(order.map((_, i) => i)), last = best; for (let go = 0; go < 3 && max(...best.costs) > POOR; go++) { last = hang(order.map((_, i) => i).sort((a, b) => last.costs[b] - last.costs[a])); if (last.cost < best.cost - 0.5) best = last; } const { at } = best;
    order.forEach((it, i) => { const b = at[i]; if (!b) { it.hook = null; return; } b.want = sized(it, b.s, b.drop); if (it.live && flying) { it.want = had[i]; it.due = b; } else settle(it, b); });
  }

  /** Move an item to the tine that was chosen for it. */
  function settle(it, b) { it.due = null; it.want = b.want; it.side = b.side; it.spot = b.s; it.hook = b.s.pos; it.lift = b.s.r; it.slack = b.drop; if (!it.live) pay(it, b.drop); it.face = -b.side * (0.6 * Math.atan(b.s.x * G.vm.camera.aspect * 0.6) + (it.fit.turn || 0)); it.move = it.live ? 1 : 0; }
  /** Length of the twine. */
  function pay(it, drop) { const k = it.size || it.want; it.drop = drop; it.len = drop + max(0.05, it.reach * k); if (it.bones?.twine) it.bones.twine.scale.y = max(1e-4, drop / k); }

  // ---- one mesh for everything ----
  function rebuild() {
    for (const it of items) for (const b of it.bones || []) b.removeFromParent(); items = items.filter((it) => !(it.leaving && it.gone)); const bones = [...rackBones], inverses = [IDENTITY, IDENTITY], parts = [];
    for (const it of items) {
      if (it.id === 'lights') { it.bones = []; continue; } const e = lootModel(it.id, detail), first = bones.length; it.bones = e.bones.map((b, i) => { const o = new THREE.Bone(); o.rest = new THREE.Vector3(b[0], b[1], b[2]); if (i) { const p = e.bones[b[3]]; o.rest.set(b[0] - p[0], b[1] - p[1], b[2] - p[2]); } o.position.copy(o.rest); return o; });
      e.bones.forEach((b, i) => { (i ? it.bones[b[3]] : group).add(it.bones[i]); bones.push(it.bones[i]); inverses.push(new THREE.Matrix4().makeTranslation(-b[0], -b[1], -b[2])); }); it.joints = (e.info.joints || []).map((j) => ({ ...j, x: 0, z: 0, vx: 0, vz: 0 })); it.kevin = e.info.kevin && Object.fromEntries(Object.entries(e.info.kevin).map(([k, i]) => [k, it.bones[i]])); it.disco = e.info.disco; parts.push([e.geometry, (i) => first + i]);
      if (!it.mount) { const b = new THREE.Bone(), at = bones.length; b.scale.y = max(1e-4, it.drop / it.want); it.bones[0].add(b); it.bones.twine = b; bones.push(b); inverses.push(IDENTITY); parts.push([twine(it.want), () => at]); }
    }
    const lit = spec && items.some((it) => it.id === 'lights' && !it.leaving), way = lit ? [spec.size, spec.points, spec.seed, spec.velvet, spec.left, spec.right, detail, G.vm.camera.aspect.toFixed(1)].join() : ''; if (way !== wound) { wound = way; sparks = []; chain?.dispose(); chain = lit ? windLights() : null; } if (chain) parts.push([chain, (i) => i]);
    if (mesh.geometry) mesh.geometry.dispose(); mesh.geometry = parts.length ? merge(parts) : seedGeometry(); bind(bones, inverses);
  }
  /** A bit of baling twine, one metre long, stretched to length by its bone. */
  function twine(size) { const m = new Model(detail), r = 0.0013 / size, w = 0.007 / size; m.ink([0.36, 0.25, 0.12], 0.95); for (const s of [-1, 1]) m.tube([[0, 0, 0], [s * r * 1.5, 0.35, 0], [-s * r * 1.5, 0.6, 0], [s * w, 1, s * w * 0.5]], { r, seg: m.lod(5, 3), steps: m.lod(2, 1), caps: false }); return m.geometry(); }
  /** String lights: a few turns round each tine, a sagging swag to the next one, the plug dangling at the end. */
  function windLights() {
    const m = new Model(detail); m.bones = [[0, 0, 0, -1], [0, 0, 0, -1]]; rackBones.forEach((b, bone) => {
      const side = b.side; if ((side < 0 ? spec.left : spec.right) === false) return; place(side, M, 0); const down = new THREE.Vector3(0, -1, 0).transformDirection(INV.copy(M).invert()), path = [], tines = snagPoints({ ...spec, side }).filter((s) => { V.set(...s.pos).applyMatrix4(M); return V.z < -0.25; }); if (!tines.length) return; tines.sort((a, c) => a.pos[2] - c.pos[2]);
      const pick = tines.length > 5 ? tines.filter((_, i) => i % Math.ceil(tines.length / 5) === 0) : tines; pick.forEach((s, i) => {
        const d = new THREE.Vector3(...s.dir), a = new THREE.Vector3(0, 1, 0).cross(d).normalize(), c = d.clone().cross(a), turns = 1.6 + (i % 2) * 0.7, n = m.lod(9, 6); if (path.length) { const p = path[path.length - 1], q = s.along(0.12), l = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); for (const k of [0.2, 0.4, 0.6, 0.8]) { const g = 4 * k * (1 - k) * min(0.12, 0.03 + l * 0.32); path.push([0, 1, 2].map((j) => lerp(p[j], q[j], k) + down.getComponent(j) * (g + s.r * 0.5))); } }
        for (let k = 0; k <= n; k++) { const u = lerp(0.1, i % 2 ? 0.42 : 0.62, k / n), q = s.along(u), w = (k / n) * turns * TAU + i, r = s.r * (1 - 0.6 * u) + 0.004; path.push([0, 1, 2].map((j) => q[j] + (a.getComponent(j) * cos(w) + c.getComponent(j) * sin(w)) * r)); }
      });
      const end = path[path.length - 1]; for (const [k, j] of [[0.05, 0.012], [0.11, -0.008], [0.17, 0.006]]) path.push([end[0] + down.x * k + j, end[1] + down.y * k, end[2] + down.z * k + j]); const aim = down.toArray(), all = []; m.on(bone, () => lightChain(m, path, { every: m.lod(0.062, 0.12), seed: 3 + bone, aim: () => aim, spots: all })); for (let i = 0; i < 4; i++) { const s = all[Math.floor(((i + 0.5) / 4) * all.length)]; if (s) sparks.push({ pos: new THREE.Vector3(...s.pos), color: s.color, phase: s.phase, bone: b }); }
    }); return m.n ? m.geometry() : null;
  }

  // ---- motion ----
  function toss(it, k) { it.v.x += G.rng.range(-1, 1) * k; it.v.y += G.rng.range(0.2, 1) * k; it.v.z += G.rng.range(-1, 1) * k; it.tv += G.rng.range(-1, 1) * k * 3; }
  function begin(it) { it.p.copy(it.at); it.p.y -= it.len; it.v.set(0, 0, 0); it.last.copy(it.at); it.twist = eyeYaw + it.face; it.tv = 0; it.live = true; }
  /** One small step: gravity, air, friction at the hook, then the string pulls it back to its length. */
  function step(it, h, hx, hy, hz, ux, uy, uz, wx, wz, wet) {
    const { p, v, fit } = it, air = wet ? 4 : fit.air * 0.55, g = wet ? G9 * (fit.floats ? -0.9 : 0.4) : G9, rub = lerp(7, 0.75, it.swing); v.x += (wx - v.x) * min(1, air * h) + (ux - v.x) * min(1, rub * h); v.y += -g * h - v.y * min(1, air * h) + (uy - v.y) * min(1, rub * h); v.z += (wz - v.z) * min(1, air * h) + (uz - v.z) * min(1, rub * h); const ox = p.x, oy = p.y, oz = p.z; p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
    let dx = p.x - hx, dy = p.y - hy, dz = p.z - hz; const flat = hypot(dx, dz), L = it.len, top = -0.3 * L; if (!wet && dy > top * hypot(dx, dy, dz) / L && flat > 1e-5) { const k = 0.954 * L / flat; dx *= k; dz *= k; dy = top; } const d = hypot(dx, dy, dz) || 1e-6, k = L / d; p.set(hx + dx * k, hy + dy * k, hz + dz * k); const i = 1 / h; v.set((p.x - ox) * i, (p.y - oy) * i, (p.z - oz) * i); const s = v.length(); if (s > 26) v.multiplyScalar(26 / s);
  }

  const api = {
    mesh, group, get items() { return items; },
    /** ids of the items worn, antler spec, detail 0|1. Rebuilds only what changed. */
    set(ids, a, q) {
      const next = ids.slice(-8), sameList = next.length === list.length && next.every((id, i) => id === list[i]), grown = !spec || abs(a.size - spec.size) > 0.035 || a.points !== spec.points || a.seed !== spec.seed || a.left !== spec.left || a.right !== spec.right; if (sameList && !grown && q === detail) return; const before = new Set(list); spec = { ...a }; list = next.slice(); const swap = q !== detail; detail = q;
      if (!sameList) {
        for (const it of items) if (!it.leaving && !next.includes(it.id)) { it.leaving = 1.6; it.gone = it.id === 'lights' || !it.live; if (it.live) toss(it, 2.2); }
        const news = next.filter((id) => !before.has(id) || !items.some((it) => it.id === id && !it.leaving)); for (const id of news) { const e = lootModel(id, detail), fit = FIT[id]; if (!e || !fit) continue; items.push({ id, fit, box: e.geometry.boundingBox, mount: e.info.mount, swing: e.info.swing, reach: e.info.length, len: 0.1, drop: 0, slack: 0, due: null, move: 0, was: new THREE.Vector3(), shift: new THREE.Vector3(), p: new THREE.Vector3(), v: new THREE.Vector3(), at: new THREE.Vector3(), last: new THREE.Vector3(), from: new THREE.Vector3(), twist: 0, tv: 0, face: 0, spin: 0, live: false, come: settled && news.length === 1 ? 1 : 0, seed: items.length * 7.7 + id.length, bones: null }); }
      }
      arrange(); if (!sameList || swap || items.some((it) => it.id === 'lights')) rebuild(); settled = true;
    },
    /** The window changed shape: look for better tines, wherever things hung before. */
    refit() { arrange(true); },
    /** A hit. Everything on the antlers jumps. */
    jolt(k) { for (const it of items) if (it.live) toss(it, 1.5 * k); bird.startle(0.5 * k); },
    /** The view was cut or hidden: start again from rest. */
    rest() { for (const it of items) it.live = false; },
    /** Some point on a tine, in the view. False when there is none. */
    anywhere(out) { const it = marks[(G.rng.next() * marks.length) | 0]; if (!it) return false; out.copy(it.pos).applyMatrix4((it.side < 0 ? rackBones[0] : rackBones[1]).matrix).applyMatrix4(root.matrix); return true; },
    /** Draw it or not. The first frames are drawn even when empty, so that the shader is ready before the first trophy arrives. */
    show(on) { group.visible = on; mesh.visible = on && (fresh > 0 || items.length > 0); if (on && fresh > 0) fresh--; },
    update(dt, P) {
      t += dt; const dark = lerp(0.004, 0.026, G.env.night || 0); let gr = 0, gg = 0, gb = 0, landing = false; disco.w = 0; for (const c of shine) c.set(0, 0, 0, 0); if (items.length) {
        const cam = G.camera; QC.setFromRotationMatrix(cam.matrixWorld).invert(); eyeYaw = P.yaw; INV.copy(cam.matrixWorld).invert(); const n = max(1, Math.ceil(dt / 0.008)), h = dt / n, w = G.env.windStrength * 3, wx = sin(G.env.windDir) * w * (0.7 + 0.5 * noise2(t * 0.7, 2)), wz = cos(G.env.windDir) * w * (0.7 + 0.5 * noise2(t * 0.7, 8)), rough = clamp((P.speed - 6) / 7), wet = P.underwater > 0; for (const it of items) if (it.come > 0) landing = true;
        for (const it of items) {
          if (it.id === 'lights') { if (!it.leaving) for (let c = 0; c < 4; c++) { const k = bulbOn((c + 0.5) / 4, G.time) * 0.028; gr += k * (c === 1 ? 0.6 : 1.6); gg += k * (c === 0 ? 0.3 : 0.75); gb += k * (c === 2 ? 1.8 : 0.35); } if (chain && !it.leaving) sparks.forEach((s, i) => { V.copy(s.pos).applyMatrix4(s.bone.matrix).applyMatrix4(root.matrix); lamp[i].set(V.x, V.y, V.z, 0); const k = bulbOn(s.phase, G.time) * dark; shine[i].set(s.color[0] * k, s.color[1] * k, s.color[2] * k, 0); shine[0].w = 1; }); continue; }
          const b0 = it.bones[0], horn = it.side < 0 ? rackBones[0] : rackBones[1], k = (it.size = it.size ? damp(it.size, it.want, 6, dt) : it.want); if (!it.hook || it.gone) { b0.scale.setScalar(1e-5); continue; } b0.scale.setScalar(k);
          // where the hook is now, in the view and in the world. Whoever has to make room does so with a hop, and only once the new thing has landed
          if (it.due && !landing) settle(it, it.due); pay(it, abs(it.drop - it.slack) < 1e-3 ? it.slack : damp(it.drop, it.slack, 9, dt));
          A.copy(it.hook); A.applyMatrix4(horn.matrix).applyMatrix4(root.matrix); if (it.spot.r > 0 && !it.mount) A.y += it.lift * horn.scale.x; let hide = false; if (it.move > 0) { if (it.move === 1) it.shift.copy(it.was).sub(A); it.move = max(0, it.move - dt / 0.3); A.addScaledVector(it.shift, it.move * it.move * (3 - 2 * it.move)); A.y += min(0.09, it.shift.length() * 0.6) * sin(it.move * Math.PI); } it.was.copy(A);
          if (it.come > 0) { it.come = max(0, it.come - dt / 0.42); const e = it.come * it.come; A.x += it.side * -0.1 * e; A.y -= 0.75 * e; A.z -= 1.5 * e; if (it.come === 0) { const s = it.fit.weight; kick({ rz: it.side * -2.2 * s, y: -0.35 * s, rx: -1.1 * s, ry: it.side * -0.5 * s }); for (const o of items) if (o.live) toss(o, o === it ? 2.4 : 0.9 * s); bird.startle(0.6); } }
          if (it.leaving) { it.leaving -= dt; if (it.leaving <= 0) { it.gone = true; hide = true; } if (it.mount) A.y -= 4.9 * (1.6 - it.leaving) ** 2; }
          if (it.mount) { ride(it, b0, horn, k); it.at.copy(A); it.live = true; if (it.kevin) bird.update(dt, it.kevin, it.face, max(rough, min(1, P.stun))); if (hide) b0.scale.setScalar(1e-5); continue; }
          it.at.copy(A).applyMatrix4(cam.matrixWorld); if (!it.live) begin(it); if (it.at.distanceToSquared(it.last) > 6) { it.p.add(V.copy(it.at).sub(it.last)); it.last.copy(it.at); }
          if (dt > 0) {
            const ix = (it.at.x - it.last.x) / n, iy = (it.at.y - it.last.y) / n, iz = (it.at.z - it.last.z) / n, ux = ix / h, uy = iy / h, uz = iz / h; let x = it.last.x, y = it.last.y, z = it.last.z;
            for (let i = 0; i < n; i++) { x += ix; y += iy; z += iz; if (it.leaving) { it.v.y -= G9 * h; it.p.addScaledVector(it.v, h); } else step(it, h, x, y, z, ux, uy, uz, wet ? noise2(t, it.seed) : wx, wet ? noise2(t, it.seed + 5) : wz, wet); }
            it.last.copy(it.at); if (!it.leaving) shield(it, cam);
            // the string twists: the front lags behind when you turn, then swings back
            const want = eyeYaw + it.face, e = wrapPi(want - it.twist), sway = (it.v.x - ux) * cos(eyeYaw) - (it.v.z - uz) * sin(eyeYaw); for (let i = 0; i < n; i++) { it.tv += (e * 15 - it.tv * 1.7 + sway * 5 + noise2(t * 0.5, it.seed) * 1.2 * it.fit.air) * h; it.twist += it.tv * h; } it.twist = want + clamp(wrapPi(it.twist - want), -2.4, 2.4);
          }
          // turn the string and the twist into an orientation
          if (it.leaving) { D.set(0, -1, 0); V.copy(it.p); V.y += it.len - it.drop; } else { D.copy(it.p).sub(it.at).normalize(); V.copy(it.at).addScaledVector(D, it.drop); } V.applyMatrix4(INV); b0.position.copy(V); Y.copy(D).negate(); Z.set(sin(it.twist), 0, cos(it.twist)); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); b0.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); links(it, dt, rough); b0.quaternion.premultiply(QC); if (hide) b0.scale.setScalar(1e-5);
          if (it.id === 'phone' && screenOn(G.time)) { gr += 0.02; gg += 0.03; gb += 0.05; V.set(0, -0.2 * k, 0.05).applyQuaternion(b0.quaternion).add(b0.position); lamp[8].set(V.x, V.y, V.z, 0); shine[8].set(0.9 * dark, 1.25 * dark, 2 * dark, 0); shine[0].w = 1; } if (it.disco) { V.set(...it.disco).multiplyScalar(k).applyQuaternion(b0.quaternion).add(b0.position); const s = G.u.uSunCol.value; disco.set(V.x, V.y, V.z, 0.03 + 0.85 * s[3]); }
        }
      }
      glow.x = damp(glow.x, gr, 14, dt); glow.y = damp(glow.y, gg, 14, dt); glow.z = damp(glow.z, gb, 14, dt);
    },
  };

  /** Items that sit tight: the cone jammed over a tine, the nest wedged into the palm. */
  function ride(it, b0, horn, k) {
    if (it.mount === 'cap') { Y.copy(it.spot.dir).transformDirection(horn.matrix).transformDirection(root.matrix); b0.position.copy(A).addScaledVector(Y, 0.16 * horn.scale.x); Q.setFromUnitVectors(V.set(0, 1, 0), Y); b0.quaternion.copy(Q).multiply(QTWIST.setFromAxisAngle(V.set(0, 1, 0), 0.6 + noise2(t * 9, 4) * 0.04)); return; }
    b0.position.copy(A); b0.position.y -= SINK * k + it.drop; Q.copy(root.quaternion); b0.quaternion.setFromEuler(EUL.set(0.1 + noise2(t * 0.6, 1) * 0.02, it.face, it.side * 0.08, 'YXZ')); b0.quaternion.premultiply(Q);
  }
  /** Keep it out of the middle of the view and off your eyeballs. */
  function shield(it, cam) {
    V.copy(it.p).applyMatrix4(INV); const r = V.length(), inner = -V.z * G.vm.camera.aspect * 0.6 * 0.42, x = V.x * it.side; let hit = false; if (x < inner && V.z < 0) { V.x += it.side * (inner - x) * 0.3; hit = true; } if (r < FLOOR) { V.multiplyScalar(FLOOR / max(r, 1e-3)); hit = true; } if (hit) { it.p.copy(V.applyMatrix4(cam.matrixWorld)); it.v.multiplyScalar(0.94); }
  }
  /** Chain links, trouser legs, clappers: each part keeps trying to hang straight down and arrives late. */
  function links(it, dt, rough) {
    if (!it.joints.length) return; Q.copy(b0q(it)).invert(); V.set(0, -1, 0).applyQuaternion(Q); const tx = Math.atan2(-V.z, -V.y), tz = Math.atan2(V.x, -V.y), h = min(dt, 0.04), flap = rough * it.fit.air; let px = 0, pz = 0;
    for (const j of it.joints) { if (j.held) continue; const o = it.bones[j.bone]; if (j.spin) { j.x += (j.spin + it.tv * 0.3) * dt; o.rotation.y = j.x; continue; } if (o.parent === it.bones[0]) px = pz = 0; const give = 1 / (1 + j.k * 0.22), gx = clamp((tx - px) * give + flap * 0.3 * noise2(t * 7, it.seed + j.bone * 3), -1.1, 1.1), gz = clamp((tz - pz) * give + flap * 0.25 * noise2(t * 6, it.seed + 20 + j.bone * 3), -1, 1), damping = 3 + j.soft * 3; j.vx += ((gx - j.x) * 70 - j.vx * damping) * h; j.vz += ((gz - j.z) * 70 - j.vz * damping) * h; j.x += j.vx * h; j.z += j.vz * h; o.rotation.set(j.x, 0, j.z); px += j.x; pz += j.z; }
  }
  return api;
}
const POOR = 2.5, MOVED = 2, SINK = 0.055, RIM = 0.056, ONE = [0], SINKS = [-0.03, -0.015, 0, 0.015, 0.03], QTWIST = new THREE.Quaternion(), b0q = (it) => it.bones[0].quaternion;

/** Smallest thing that carries every attribute, so the shader is compiled before the first trophy arrives. */
function seedGeometry() { const g = new THREE.BufferGeometry(), z = (n) => new Float32Array(3 * n); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aMat', 4]]) g.setAttribute(k, new THREE.BufferAttribute(z(n), n)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(12), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(12).fill(255), 4, true)); g.setIndex([0, 1, 2]); return g; }

/** Join item geometries; each part says where its bones went. */
function merge(parts) {
  let nv = 0, ni = 0; for (const [g] of parts) { nv += g.attributes.position.count; ni += g.index.count; } const out = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aMat', 4]]) { const a = new Float32Array(nv * n); let o = 0; for (const [g] of parts) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, n)); }
  const si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni); let v = 0, i = 0; for (const [g, bone] of parts) { const s = g.attributes.skinIndex.array, w = g.attributes.skinWeight.array, src = g.index.array, n = g.attributes.position.count; for (let j = 0; j < n * 4; j++) { si[v * 4 + j] = bone(s[j]); sw[v * 4 + j] = w[j]; } for (let j = 0; j < src.length; j++) idx[i++] = src[j] + v; v += n; }
  out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
