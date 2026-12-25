// The room after. You are on the wall above the fireplace; the man who got you lives here. Built when needed, thrown away afterwards.
import * as THREE from 'three';
import { Batch, proto, solo } from './batch.js';
import * as den from './den.js';
import * as gear from './gear.js';
import { bulbs, cooler, lawnChair } from './camp.js';
import { crate } from './buildings.js';
import { mooseShape } from './signs.js';

import { buildAntler, antlerMaterial, snagPoints } from '../../actors/antlers.js';
import { buildLoot } from '../../actors/loot.js';
import * as rig from '../../actors/humans/rig.js';
import * as cast from '../../content/hunters.js';
import { clamp, damp, dampAngle, lerp, noise2, smooth, yawTo, RNG } from '../../core/math.js';

const { X, Z, H, door: DOOR } = den.DEN, LIB = { ...den, ...gear, bulbs, cooler, lawnChair, crate }, V3 = THREE.Vector3;
const HONEY = [0.34, 0.185, 0.082], DARKWOOD = [0.13, 0.072, 0.036], OAK = [0.27, 0.16, 0.08], GREYWOOD = [0.3, 0.26, 0.21];
const panelled = (wall, curtain, o) => ({ wall, trim: DARKWOOD, floor: OAK, curtain, ...o }),
  painted = (wall, trim, floor, curtain, o) => ({ wall, boards: false, trim, floor, beams: false, curtain, ...o });
const AWAY = 1000;
/** From here on, of whatever is drawn AWAY to the left only a soft shadow shows, in its proper place. Canvas filters blur as well, but not on an iPhone. */
const soft = (x, colour, px) => { x.shadowColor = colour; x.shadowBlur = px * 2; x.shadowOffsetX = AWAY; };
const WHITE = [0.7, 0.69, 0.65], BEIGE = [0.42, 0.38, 0.31], LEATHER = [0.13, 0.08, 0.04];
/** Who decorated, by id or, for the weekend hunters, by personality. Everybody not listed gets the panelling that came with the house. */
const STYLE = {
  house: { shell: panelled(HONEY, [0.18, 0.03, 0.022]), sofa: { c: [0.13, 0.115, 0.05], quilt: true, sag: 0.8 }, pillows: [[0.3, 0.05, 0.03], [0.32, 0.22, 0.08]],
    lamp: [1, 0.62, 0.3], trophies: 5, fish: true, mess: true },
  gary: { doris: true },
  terry: { tree: true, shell: { wall: GREYWOOD, wl: 'plank', trim: GREYWOOD, floor: GREYWOOD, rough: true, beam: [0.2, 0.15, 0.1] }, chairs: true, old: true, trophies: 0,
    fish: false, cans: 3, string: true, lamp: [1, 0.6, 0.26] },
  chad: { hat: true, shell: painted([0.23, 0.23, 0.24], [0.05, 0.05, 0.052], [0.16, 0.13, 0.1]), sofa: { c: [0.02, 0.02, 0.022], l: 'paint', r: 0.38, sag: 0.1 },
    pillows: [[0.5, 0.5, 0.5]], rings: true, trophies: 1, cup: true, fish: false, cans: 1, lamp: [1, 0.86, 0.7], rug: { c: [0.045, 0.045, 0.05], w: 2.6, d: 1.8 } },
  deb: { shell: painted([0.58, 0.57, 0.52], WHITE, [0.36, 0.25, 0.15], [0.6, 0.58, 0.52]), sofa: { c: [0.5, 0.46, 0.38], sag: 0 },
    pillows: [[0.55, 0.52, 0.45], [0.55, 0.52, 0.45]], tidy: true, trophies: 7, fish: false, lamp: [1, 0.76, 0.5], rug: { c: [0.42, 0.44, 0.42], w: 2.7, d: 1.9 } },
  dale: { hat: true, shell: panelled([0.24, 0.12, 0.055], [0.05, 0.08, 0.04]), sofa: { c: [0.15, 0.028, 0.02], quilt: true, sag: 1 }, trophies: 9, cooler: true,
    cans: 1 },
  caller: { shell: panelled([0.19, 0.17, 0.09], [0.12, 0.1, 0.05]), sofa: { c: [0.1, 0.105, 0.06], quilt: true, sag: 0.9 }, horns: true, trophies: 2 },
  kyles: { hat: true, shell: painted([0.32, 0.31, 0.28], [0.4, 0.38, 0.34], [0.24, 0.16, 0.09], [0.03, 0.05, 0.12]), sofa: { c: [0.035, 0.05, 0.11], sag: 1 }, cans: 4,
    cones: true, twin: true, trophies: 1, cup: true, fish: false },
  ranger: { shell: painted([0.2, 0.24, 0.17], DARKWOOD, OAK, [0.09, 0.12, 0.06], { beams: true }), sofa: { c: [0.16, 0.12, 0.06], sag: 0.2 }, tidy: true, maps: true,
    cones: true, trophies: 2, cup: true, fish: false },
  tracker: { shell: panelled([0.22, 0.13, 0.065], [0.14, 0.1, 0.05], { floor: [0.2, 0.12, 0.06] }), sofa: { c: LEATHER, quilt: true, sag: 1 }, maps: true, trophies: 1,
    old: true },
  poacher: { shell: painted([0.2, 0.185, 0.14], [0.12, 0.09, 0.06], [0.15, 0.1, 0.06], [0.12, 0.09, 0.045]), sofa: { c: [0.12, 0.09, 0.06], sag: 1 }, old: true,
    trophies: 0, traps: true, lamp: [1, 0.7, 0.36] },
  accountant: { shell: painted([0.3, 0.33, 0.35], WHITE, [0.27, 0.2, 0.13], [0.13, 0.15, 0.18]), sofa: { c: [0.15, 0.165, 0.185], sag: 0.1 },
    pillows: [[0.32, 0.34, 0.36], [0.32, 0.34, 0.36]], tidy: true, trophies: 1, fish: false, rug: { c: [0.17, 0.19, 0.21] } },
  dentist: { shell: painted([0.56, 0.62, 0.59], WHITE, [0.36, 0.26, 0.16], [0.26, 0.42, 0.38]), sofa: { c: [0.46, 0.48, 0.45], sag: 0.1 },
    pillows: [[0.2, 0.4, 0.36], [0.2, 0.4, 0.36]], tidy: true, trophies: 3, cup: true, lamp: [1, 0.82, 0.62], rug: { c: [0.3, 0.42, 0.39] } },
  hold: { shell: panelled([0.27, 0.17, 0.09], [0.05, 0.07, 0.14]), sofa: { c: [0.055, 0.075, 0.14], quilt: true, sag: 1 }, trophies: 0 },
  dad: { shell: panelled(HONEY, [0.05, 0.09, 0.05]), sofa: { c: [0.07, 0.1, 0.05], quilt: true, sag: 0.8 }, trophies: 3, cooler: true },
  groom: { hat: true, string: true, sofa: { c: LEATHER, sag: 1 }, cans: 3, cooler: true, trophies: 2, cup: true },
  hr: { shell: painted([0.4, 0.48, 0.53], WHITE, [0.34, 0.24, 0.14], [0.52, 0.5, 0.44]), sofa: { c: [0.2, 0.26, 0.3], sag: 0.1 },
    pillows: [[0.62, 0.3, 0.04], [0.6, 0.45, 0.08]], tidy: true, trophies: 4, cup: true, fish: false, rug: { c: [0.44, 0.42, 0.36] } },
  teacher: { shell: panelled([0.25, 0.16, 0.085], [0.13, 0.11, 0.05]), sofa: { c: [0.19, 0.13, 0.06], quilt: true, sag: 0.9 }, maps: true, old: true, trophies: 0 },
  gear: { shell: panelled([0.15, 0.16, 0.1], [0.07, 0.085, 0.045]), sofa: { c: [0.09, 0.1, 0.055], sag: 0.3 }, horns: true, cooler: true, maps: true, trophies: 6,
    cup: true },
  adjuster: { shell: painted(BEIGE, BEIGE, [0.36, 0.31, 0.24], BEIGE), sofa: { c: BEIGE, sag: 0 }, pillows: [BEIGE, BEIGE], tidy: true, trophies: 0, fish: false,
    rug: { c: BEIGE } },
  grandmother: { shell: painted([0.44, 0.38, 0.45], WHITE, OAK, [0.45, 0.2, 0.24]), sofa: { c: [0.34, 0.16, 0.18], quilt: true, sag: 0.5 },
    pillows: [[0.42, 0.34, 0.5], [0.55, 0.5, 0.42]], tidy: true, old: true, trophies: 10, fish: false },
  agent: { shell: painted([0.64, 0.63, 0.6], WHITE, [0.42, 0.32, 0.21], [0.62, 0.61, 0.57]), sofa: { c: [0.58, 0.56, 0.52], sag: 0 },
    pillows: [[0.42, 0.06, 0.16], [0.42, 0.06, 0.16]], tidy: true, trophies: 3, cup: true, fish: false, lamp: [1, 0.8, 0.58], rug: { c: [0.5, 0.48, 0.45] } },
  bookclub: { shell: painted([0.11, 0.19, 0.175], DARKWOOD, OAK, [0.4, 0.26, 0.05]), sofa: { c: [0.4, 0.25, 0.05], sag: 0.6 },
    pillows: [[0.07, 0.16, 0.15], [0.42, 0.13, 0.06]], tidy: true, old: true, trophies: 1, fish: false },
};
STYLE.son = STYLE.dad; STYLE.bestman = STYLE.groom; // same address
/** Against a wall or on the floor: takes shade, casts none worth drawing. */
const FLAT = new Set(['shell', 'frame', 'rug', 'fishPlaque', 'pyramid', 'bulbs']);
const SOFA = [0.42, -4.05], TURN = 0.16, TABLE = [0.2, -3.0], LAMP = [1.86, -4.55], SCREEN = [-2.62, -3.15], EYE = [0, 2.3, -0.4], TILT = -0.46, STOOL = [0.32, -1.72],
  STEP = 0.28, SIT = 0.12, STAND = 0.62, PALM = rig.handPoint?.(0.07, 0.03, 0) || [0.5, 0.9, 0], M = new THREE.Matrix4(), UP = new V3(0, 1, 0), hand = new V3(),
  aim = new V3(), lay = new V3(), turn = new THREE.Quaternion(), flat90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.1, Math.PI / 2, 'YXZ')),
  SIDE = [1.66, -3.42], ROUND = [1.5, -2.35], GAP = [2.45, -4.45], SWITCH = [DOOR - 0.5, -Z + 0.62];

export function createRoom(G) {
  let live = null;
  /** Lay the place out. Returns {scene, camera, ...parts that move}. */
  function build(def, who) {
    const S = { ...STYLE.house, ...(STYLE[def?.persona] || STYLE[def?.id]) }, R = new RNG(1000 + (def?.persona || def?.id || who || '').length * 77),
      scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 30), b = new Batch(G, { indoor: true }),
      flat = new Batch(G, { indoor: true, shadow: false });
    const put = (name, o, x, y, z, yaw = 0, e = {}) => (FLAT.has(name) ? flat : b).add(proto('den:' + name + JSON.stringify(o || 0), LIB[name], o || {}),
      { x, y, z, yaw, ...e }), tv = yawTo(SCREEN[0], SCREEN[1], SOFA[0], SOFA[1] + 0.5), L = { lamps: [], tv: null, screen: new V3(SCREEN[0], 1.1, SCREEN[1]) };
    put('shell', S.shell, 0, 0, 0, 0, { power: 1 }); const dr = put('innerDoor', { c: S.shell.trim }, DOOR - 0.44, 0.01, -Z + 0.02, 0);
    if (S.chairs) {
      L.seat = 0.4; put('lawnChair', null, SOFA[0] + 0.1, 0, SOFA[1] + 0.25, Math.PI + 0.1, { color: [0.05, 0.13, 0.06] });
      put('lawnChair', null, SOFA[0] + 1.15, 0, SOFA[1] + 0.35, Math.PI - 0.45, { color: [0.42, 0.035, 0.022] });
      put('cooler', null, TABLE[0] - 0.1, 0, TABLE[1] - 0.1, 0.2, { color: [0.03, 0.11, 0.27] });
    } else {
      L.seat = 0.46; put('sofa', S.sofa, SOFA[0], 0, SOFA[1], Math.PI + TURN);
      put('coffeeTable', { mess: !S.tidy && S.mess, book: S.tidy }, TABLE[0], 0, TABLE[1], S.tidy ? TURN : TURN + 0.05);
    }
    put('stool', { c: S.shell.trim }, STOOL[0], 0, STOOL[1], 0.06, { scale: STEP / 0.341 });
    for (const [i, c] of (S.chairs ? [] : S.pillows).entries())
      put('pillow', { button: !S.tidy }, SOFA[0] + (i ? 0.66 : -0.68), 0.46, SOFA[1] + 0.1 + (i ? -0.09 : 0.12), 0,
      { rot: [S.tidy ? 0.2 : 0.3, Math.PI + TURN + (i ? 0.25 : -0.3), S.tidy ? 0 : i ? 0.3 : -0.12], color: c });
    if (!S.tree) put('rug', S.rug || null, TABLE[0], 0, TABLE[1] + 0.1, S.tidy ? TURN : TURN + 0.04);
    L.tv = put('telly', { old: !!S.old, c: S.shell.boards === false ? [0.06, 0.055, 0.05] : undefined }, SCREEN[0], 0, SCREEN[1], tv, { power: 1 });
    if (S.old) put('crate', { full: false }, SCREEN[0] - 0.1, 0.32, SCREEN[1] - 0.1, tv, { scale: 1.3 });
    if (S.tree) {
      put('trunk', null, 2.55, 0, -3.35, -0.6); L.lamps.push(put('pendant', null, SOFA[0] + 0.5, H - 0.18, SOFA[1] + 0.9));
    } else L.lamps.push(put('floorLamp', null, LAMP[0], 0, LAMP[1]));
    if (S.string) for (const [a, c] of [[-1.2, -4.8], [-4.8, -3.0]])
      L.lamps.push(put('bulbs', { pts: [[-X, H - 0.22, a], [0, H - 0.3, (a + c) / 2], [X, H - 0.22, c]], sag: 0.22, gap: 0.3 }, 0, 0, 0));
    if (!S.tree) {
      const z = -4.05; put('bookshelf', { c: S.shell.boards === false ? S.shell.trim : undefined }, X - 0.2, 0, z, Math.PI / 2);
      for (let i = 0; i < S.trophies; i++)
        put('bowlingTrophy', { cup: !!S.cup || i % 3 === 2 }, X - 0.2, i < 5 ? 1.945 : 0.812, z + ((i % 5) - (i < 5 ? Math.min(4, S.trophies - 1) / 2 : 1.6)) * 0.19,
        Math.PI / 2 + R.range(-0.3, 0.3), { scale: i % 3 === 1 ? 1.5 : 1.2 });
    }
    // the wall behind the sofa: relatives, a fish, and whatever the trail camera got
    const wall = -Z + 0.045, frames = []; const hang = (o, x, y, tilt = 0) => put('frame', o, x, y, wall, 0, { rot: [0, 0, S.tidy ? 0 : tilt] });
    if (!S.tree) {
      hang({ w: 0.42, h: 0.34, pic: 'photo' }, -0.62, 1.98, 0.012); hang({ w: 0.26, h: 0.32, pic: 'face', c: [0.3, 0.2, 0.08] }, -0.62, 1.52, -0.03);
      if (S.maps) hang({ w: 0.62, h: 0.62, pic: 'topo', mat: 0.01 }, -0.02, 1.76); else if (S.fish) put('fishPlaque', null, 0.1, 1.98, wall, 0, { rot: [0, 0, 0.02] });
    }
    for (const [i, [x, y, w, h]] of [[0.86, 1.82, 0.62, 0.42], [1.42, 1.95, 0.36, 0.25], [1.42, 1.58, 0.36, 0.25], [0.12, 1.5, 0.42, 0.28]].entries())
      if (!S.maps || i < 3) frames.push({ h: hang({ w, h, c: i ? [0.02, 0.02, 0.02] : [0.4, 0.27, 0.09] }, x, y, R.range(-0.03, 0.03)), w, t: h });
    if (S.doris) put('doris', null, -1.55, 0, -Z + 0.42, Math.PI + 0.25, { scale: 0.8 });
    if (S.horns) for (let i = 0; i < 5; i++) put('horn', null, -X + 0.12, 1.3 + (i % 3) * 0.32, -3.5 - i * 0.28, 1.2 + i * 0.4, { scale: 1.3 });
    if (S.traps) for (let i = 0; i < 3; i++) put('trap', null, -X + 0.05, 1.62 - (i % 2) * 0.12, -4.1 - i * 0.48, 0, { rot: [0, 0, -Math.PI / 2] });
    if (S.cones) {
      put('cone', null, X - 0.35, 0, -2.9, 0.3);
      put('sign', { pic: 'moose', w: 0.6, h: 0.6, y: 1.5, shape: 'diamond', post: 'steel' }, -2.95, 0, -Z + 0.3, Math.PI, { rot: [-0.09, Math.PI, 0.1] });
    }
    if (S.cooler) put('cooler', null, -0.98, 0, SOFA[1] + 0.55, 2.8, { color: [0.42, 0.035, 0.022] });
    for (let i = 0; i < (S.cans || 0); i++)
      put('pyramid', null, S.tree ? 1.5 + i * 0.4 : X - 0.35 - i * 0.02, 0, S.tree ? -5.35 : -3.1 - i * 0.34 * (i > 0 ? -1 : 1), i * 0.7);
    if (S.rings) for (const [x, z] of [[-1.62, -2.15], [1.95, -2.35]]) L.lamps.push(put('ringLight', null, x, 0, z, yawTo(x, z, EYE[0], EYE[2]), { color: [1, 1, 1] }));
    if (S.rings) put('tripod', null, 0.62, 0, -1.75, yawTo(0.62, -1.75, 0, 0));
    for (const q of [b, flat]) { for (const _ of q.work()); q.build(); q.lod(new V3(...EYE), true); scene.add(q.group); }
    return { S, scene, camera, b, flat, L, door: dr, frames };
  }

  /** Real lights: lamp with a soft shadow, television, fire below you, a little moon. */
  function light(r) {
    const { S, scene } = r, c = new THREE.Color(...(S.lamp || [1, 0.62, 0.3])), at = S.tree ? [SOFA[0] + 0.5, H - 0.66, SOFA[1] + 0.9] : [LAMP[0], 1.42, LAMP[1]],
      put = (l, x, y, z, tx, ty, tz) => {
      l.position.set(x, y, z); if (l.target) { l.target.position.set(tx, ty, tz); scene.add(l.target); } scene.add(l); return l;
    };
    const key = put(new THREE.SpotLight(c, 0, 9, 1.05, 0.9, 1.6), at[0] + (S.tree ? 0 : -0.15), H - 0.12, at[2] + (S.tree ? 0 : 1.1), 0.1, 0.3, -3.2);
    key.castShadow = G.quality.tier !== 'low'; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 0.2; key.shadow.camera.far = 8; key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02; key.shadow.radius = 5;
    r.lights = { key, lamp: put(new THREE.PointLight(c, 0, 9, 1.8), ...at),
      tv: put(new THREE.SpotLight(0x86a8ff, 0, 7, 1.15, 1, 1.5), SCREEN[0] + 0.2, 1.1, SCREEN[1], SOFA[0], 0.75, SOFA[1]),
      fire: put(new THREE.SpotLight(0xff9a50, 0, 8, 1.2, 0.7, 1.4), 0, 0.5, -0.1, 0.1, 0.1, -3), amb: new THREE.HemisphereLight(0xffe0bc, 0x6b4226, 0),
      brow: put(new THREE.PointLight(0xffe6cc, 0, 2.4, 1), -0.3, 2.45, -0.72),
        up: S.tree ? null : put(new THREE.SpotLight(c, 0, 4, 0.92, 0.55, 1.2), ...at, at[0], 4, at[2] - 0.12),
        front: S.rings ? put(new THREE.PointLight(0xfff0e0, 0, 6, 2), 0.2, 1.75, -1.6) : null };
    scene.add(r.lights.amb);
  }
  /** Moonlight that comes in through the window once the lamp is off, and the dust that hangs in the lamplight. */
  function air(r) {
    const c = document.createElement('canvas'), x = ((c.width = c.height = 128), c.getContext('2d')); soft(x, '#fff', 3);
    for (const [u, v] of [[22, 16], [68, 16], [22, 66], [68, 66]]) x.fillRect(u - AWAY, v, 39, 43);
    const map = new THREE.CanvasTexture(c), g = new THREE.PlaneGeometry(1, 1), p = g.attributes.position,
      L = [[-1.95, -3.95], [-0.72, -3.95], [-2.12, -5.15], [-0.96, -5.15]];
    for (let i = 0; i < 4; i++) p.setXYZ(i, L[i ^ 2][0], 0.006, L[i ^ 2][1]);
    r.moon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color: 0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      side: THREE.DoubleSide }));
    r.moon.renderOrder = 1; r.scene.add(r.moon);
    const n = 90, R = new RNG(9), P = new Float32Array(n * 3), S = new Float32Array(n), q = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { P.set([R.range(-2.6, 2.8), R.range(0.2, 2.5), R.range(-4.9, -0.9)], i * 3); S[i] = R.next(); }
    q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('aSeed', new THREE.BufferAttribute(S, 1));
    const u = { uT: { value: 0 }, uK: { value: 1 }, uPuff: { value: 0 }, uLamp: { value: new V3(r.lights.lamp.position.x, 1.5, r.lights.lamp.position.z) },
      uTint: { value: r.lights.lamp.color } };
    r.dustU = u; const m = new THREE.Points(q, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uT, uK, uPuff; uniform vec3 uLamp; varying float vA; void main() { vec3 p = position; float s = aSeed * 6.283;
        p += vec3(sin(uT * 0.11 + s * 3.0), sin(uT * 0.17 + s * 7.0) - 0.3 * fract(uT * 0.02 + aSeed), cos(uT * 0.13 + s * 5.0)) * 0.22; float near = step(0.55, aSeed);
        p = mix(p, vec3(sin(s * 9.0) * 0.35, 2.05 + 0.3 * sin(s * 4.0) - 0.12 * uPuff, -1.0 - 0.3 * cos(s * 6.0)) + 0.08 * sin(uT * vec3(0.9, 0.7, 1.1) + s), near * step(0.01, uPuff));
        vec4 v = viewMatrix * vec4(p, 1.0); float d = distance(p, uLamp);
        vA = uK * (0.10 + 1.6 * exp(-d * d * 0.9)) * (0.5 + 0.5 * sin(uT * 0.7 + s * 11.0)) + near * uPuff * 0.55 * uK; gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(7.0 / -v.z, 1.5, 7.0); }`,
      fragmentShader: 'uniform vec3 uTint; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float k = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(uTint * k * k * vA * 0.5, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    m.frustumCulled = false; m.renderOrder = 5; r.scene.add(m);
    r.trash.push({ dispose() { map.dispose(); for (const o of [r.moon, m]) { o.geometry.dispose(); o.material.dispose(); } } });
  }
  /** You, from the inside: two antlers in the top corners, and everything that was on them. */
  function mount(r, { antlers = {}, loot = [] }) {
    const g = new THREE.Group(), geos = [], spec = { size: Math.max(0.5, antlers.size || 0.9), points: antlers.points || 10, seed: antlers.seed || 3,
      velvet: antlers.velvet || 0 }, mat = antlerMaterial(G);
    r.scene.add(g); g.position.set(...EYE); g.rotation.set(TILT + 0.08, 0, 0); let used = 0;
    for (const side of [-1, 1]) {
      if (antlers[side < 0 ? 'left' : 'right'] === false) continue;
      const geo = buildAntler({ ...spec, side, detail: 2 }), m = new THREE.Mesh(geo, mat), h = new THREE.Group(); geos.push(geo); m.receiveShadow = true; h.add(m);
      h.position.set(side * 0.42, 0.17, -0.28); h.rotation.set(-0.25, side * 1.05, side * 0.3, 'YXZ'); h.scale.setScalar(0.8); g.add(h);
      const pts = snagPoints({ ...spec, side }); h.updateMatrix(); if (r.S.hat && side < 0) party(r, g, pts.map((p) => new V3(...p.pos).applyMatrix4(h.matrix)));
      for (let i = 0; i < loot.length && i < pts.length * 2; i++) if ((i % 2 ? 1 : -1) === side && used < 6) {
        used++; const it = buildLoot(loot[i], { detail: 1 }), p = pts[(i >> 1) % pts.length]; if (!it.children.length) continue;
        it.position.set(...p.pos).applyMatrix4(h.matrix); it.scale.setScalar(BIG.has(loot[i]) ? 0.4 : 0.7); it.rotation.y = side * -0.35; g.add(it);
        r.junk.push({ it, k: i });
      }
    }
    if (r.S.string || G.env.season === 1) {
      const s = solo(G, { p: proto('den:xmas', bulbs, { pts: [[-0.62, 0.36, -0.78], [0.02, 0.4, -0.92], [0.64, 0.35, -0.8]], sag: 0.1, gap: 0.075, per: 14, R: 0.0085,
        cols: [[1, 0.5, 0.12], [0.9, 0.06, 0.03], [0.1, 0.5, 0.08], [0.06, 0.16, 0.8]] }), pos: g.position, quat: g.quaternion, scale: 1, color: [1, 1, 1], power: 0.5 },
        { indoor: true, shadow: false });
      r.scene.add(s.group); r.trash.push(s);
    }
    r.trash.push({ dispose() { for (const q of geos) q.dispose(); } }); r.head = g;
  }
  /** Somebody thought it would be funny. The tine nearest the top left corner of the picture wears it. */
  function party(r, g, tips) {
    const off = (p) => Math.hypot(p.x / -p.z + 0.62, p.y / -p.z - 0.3), at = tips.reduce((a, p) => (p.z < -0.15 && off(p) < off(a) ? p : a)),
      s = solo(G, { p: proto('den:hat', den.partyHat, {}), pos: at, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0.4, 0.42)), scale: 0.9,
      color: [1, 1, 1], power: 0 }, { indoor: true, shadow: false });
    g.add(s.group); r.trash.push(s);
  }
  /** What a trail camera sees when it has not seen much: you, your back half, your nose, nothing. */
  function snapshot(x, i, R) {
    const g = (v, a = 1) => `rgba(${v},${v},${v},${a})`, sky = x.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, g(12)); sky.addColorStop(0.55, g(46));
    sky.addColorStop(1, g(118)); x.fillStyle = sky; x.fillRect(0, 0, 384, 256);
    for (let k = 0; k < 22; k++) {
      const near = k / 22, w = 3 + near * near * 26, v = 30 + near * 60; x.fillStyle = g(v | 0); x.fillRect(R.range(0, 384) - w / 2, 0, w, 150 + near * 60);
    }
    for (let k = 0; k < 500; k++) {
      const y = R.range(150, 256); x.strokeStyle = g(R.range(60, 190) | 0, 0.5); x.beginPath(); const q = R.range(0, 384); x.moveTo(q, y);
      x.lineTo(q + R.range(-4, 4), y - R.range(4, 16)); x.stroke();
    }
    if (i % 4 !== 3) {
      x.save();
      if (i % 4 === 0) { x.translate(70, 38); x.scale(1.25, 1.25); }
      if (i % 4 === 1) { x.translate(-178, -40); x.scale(2, 2); }
      const near = i % 4 === 2; if (near) { x.translate(120 - AWAY, -230); x.scale(4.6, 4.6); soft(x, g(150), 5); }
      x.fillStyle = g(150); mooseShape(x); x.globalAlpha = 0.35; x.translate(2, -3); if (near) soft(x, g(225), 5); x.fillStyle = g(225); mooseShape(x); x.restore();
      if (i % 4 === 0) { x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 9; x.beginPath(); x.arc(112, 122, 3, 0, 7); x.fill(); x.shadowBlur = 0; }
    }
    const v = x.createRadialGradient(192, 140, 60, 192, 128, 250); v.addColorStop(0, g(0, 0)); v.addColorStop(1, g(0, 0.75)); x.fillStyle = v; x.fillRect(0, 0, 384, 256);
    x.fillStyle = '#050505'; x.fillRect(0, 236, 384, 20); x.fillStyle = '#ddd'; x.font = '600 13px monospace';
    x.fillText(['06:14  -3C  CAM 2', '06:15  -3C  CAM 2', '02:40  -7C  CAM 1', '02:41  -7C  CAM 1'][i % 4], 10, 251);
  }
  /** Trail-camera pictures of you, framed. He is proud of them. */
  function pictures(r, photos) {
    const best = (photos || []).filter((p) => p?.canvas?.width).slice(-r.frames.length).reverse(), R = new RNG(5);
    r.frames.forEach(({ h, w, t }, i) => {
      const p = best[i], c = document.createElement('canvas'), x = ((c.width = 384), (c.height = 256), c.getContext('2d'));
      if (p) {
        const s = Math.max(384 / p.canvas.width, 256 / p.canvas.height), pw = p.canvas.width * s, ph = p.canvas.height * s;
        x.drawImage(p.canvas, (384 - pw) / 2, (256 - ph) / 2, pw, ph);
      } else snapshot(x, i, R);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, t - 0.03), new THREE.MeshStandardMaterial({ map, roughness: 0.45 })); m.position.copy(h.pos);
      m.position.z += 0.011; m.quaternion.copy(h.quat); m.receiveShadow = true; r.scene.add(m);
      r.trash.push({ dispose() { map.dispose(); m.geometry.dispose(); m.material.dispose(); } });
    });
  }

  // ---------- what goes on down there ----------
  /** The palm of his right hand, read from the matrices he is drawn with. */
  function palm(a, out) {
    out.set(a.x, 1.2, a.z); a.m?.headWorld?.(out); const s = rig.BONE?.handR && a.m?.group.children[0]?.skeleton?.boneMatrices;
    return s ? out.set(...PALM).applyMatrix4(M.fromArray(s, rig.BONE.handR * 16)).applyMatrix4(a.m.group.matrixWorld) : out;
  }
  function person(r, outfit, scale, dx = 0) {
    let m = null;
    try {
      m = G.humans.spawn({ ...outfit, vest: null, hat: 'none', shades: false, facepaint: false, ghillie: false, socks: true, armed: false, scale }); r.scene.add(m.group);
      m.setArmed?.(false); m.setHat?.(false);
    } catch (e) { console.warn('[room]', e); }
    const a = { m, dx, y: 0, yaw: Math.PI + TURN, to: Math.PI + TURN, speed: 0, act: 'sit', t: 0, on: true }; seat(r, a, SIT); r.people.push(a); return a;
  }
  function* wait(s) { for (let t = 0; t < s; ) t += yield; }
  function* pose(a, act, s, yaw) { if (yaw !== undefined) a.to = yaw; does(a, act); yield* wait(s); }
  const cue = (name) => G.audio?.cue?.(name);
  /** Raising a can at somebody is waving with a can in your hand. */
  function does(a, act) {
    a.act = act; a.t = 0; a.m?.setHeld?.(act === 'toast' ? 'beer' : undefined); if (act === 'beer' || act === 'sandwich' || act === 'dance') cue('den:' + act);
  }
  function* walk(a, x, z, v = 1.05) {
    a.act = 'walk';
    for (;;) {
      const dt = yield, dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < 0.08) break; a.to = yawTo(a.x, a.z, x, z);
      a.speed = damp(a.speed, Math.min(v, d * 3 + 0.2), 6, dt); a.x += (dx / d) * Math.min(d, a.speed * dt); a.z += (dz / d) * Math.min(d, a.speed * dt);
    }
    a.speed = 0; a.act = 'idle'; a.t = 0;
  }
  const ME = (a) => yawTo(a.x, a.z, EYE[0], EYE[2]), OUT = [Math.sin(TURN), Math.cos(TURN)]; // OUT: the way the sofa faces, in x and z
  /** k metres in front of the backrest side of the sofa; the closer, the more he is on it. Feet end up on the table, in his socks. */
  const seat = (r, a, k) => {
    a.x = SOFA[0] + OUT[0] * k + OUT[1] * a.dx; a.z = SOFA[1] + OUT[1] * k - OUT[0] * a.dx; a.y = r.L.seat * clamp((STAND - k) / (STAND - SIT));
  };
  function* sitDown(r, a) {
    yield* walk(a, SOFA[0] + OUT[0] * STAND + OUT[1] * a.dx, SOFA[1] + OUT[1] * STAND - OUT[0] * a.dx); a.to = Math.PI + TURN; yield* wait(0.5); a.act = 'sit'; a.t = 0;
    for (let t = 0; t < 0.45; ) { t += yield; seat(r, a, lerp(STAND, SIT, clamp(t / 0.45))); }
  }
  function* getUp(r, a) { does(a, 'walk'); for (let t = 0; t < 0.6; ) { t += yield; a.speed = 0.8; seat(r, a, lerp(SIT, STAND, clamp(t / 0.6))); } a.speed = 0; }
  /** Up on the stool, or down from it. */
  function* climb(a, up) {
    does(a, 'walk');
    for (let t = 0; t < 0.7; ) {
      t += yield; const k = clamp(t / 0.7); a.speed = 0.7; a.z = lerp(STOOL[1] - 0.42, STOOL[1], up ? k : 1 - k); a.y = STEP * smooth(0.1, 0.75, up ? k : 1 - k);
    }
    a.speed = 0;
  }
  /** An evening. It is the same every evening. */
  function* evening(r) {
    const a = r.people[0], b = r.people[1], both = (act) => { if (b) does(b, act); }, door = (open) => {
      r.open = open; if (open) cue('den:door');
    }, lamp = (on) => { r.on = on; cue('click'); };
    yield* pose(a, 'sit', 2.4);
    for (let night = 0; ; night++) {
      both('beer'); yield* pose(a, 'toast', 3.4); both('toast'); yield* pose(a, 'beer', 3.2); both('sit'); if (night % 2) yield* pose(a, 'sandwich', 5);
      yield* pose(a, 'sit', 2.6); yield* getUp(r, a); yield* pose(a, 'point', 2.8, ME(a)); if (night % 2) yield* pose(a, 'dance', 4.5);
      yield* walk(a, ...SIDE); yield* walk(a, ...GAP); yield* walk(a, ...SWITCH); yield* pose(a, 'idle', 0.4, 0.3); lamp(0); door(1); yield* wait(0.5);
      yield* walk(a, DOOR, -Z + 0.3); a.on = false; door(0); yield* wait(5); r.laid = 0;
      door(1); yield* wait(0.5); a.on = true; lamp(1); yield* walk(a, ...SWITCH); door(0); r.duster = a; yield* walk(a, ...GAP); yield* walk(a, ...ROUND);
      yield* walk(a, STOOL[0], STOOL[1] - 0.42, 0.9); yield* pose(a, 'idle', 0.4, ME(a)); yield* climb(a, 1); yield* pose(a, 'point', 0.5, ME(a)); r.dust = 1;
      cue('den:dust'); yield* pose(a, 'point', 4.2); r.dust = 0; yield* pose(a, 'idle', 1.6, ME(a)); yield* climb(a, 0); yield* pose(a, 'point', 2.4, ME(a));
      yield* pose(a, 'idle', 0.7, 0); r.laid = 1; r.duster = null; yield* wait(0.4); yield* walk(a, ...ROUND); yield* walk(a, ...SIDE); yield* sitDown(r, a);
    }
  }

  function enter({ def, name, antlers, loot = [], photos = [] } = {}) {
    exit();
    const r = (live = Object.assign(build(def, name), { people: [], trash: [], junk: [], on: 1, k: 1, open: 0, dust: 0, dk: 0, t: 0, px: 0, py: 0, lx: 0, ly: 0 }));
    light(r); air(r); mount(r, { antlers, loot }); pictures(r, photos);
    const mate = r.S.twin ? { jacket: 0x3a4a5e } : def?.pair && cast.PERSONAS?.[def.id]?.find((p) => p.id === def.pair)?.outfit;
    person(r, def?.outfit || {}, def?.scale, mate ? -0.45 : 0); if (mate) person(r, { ...def.outfit, glasses: false, ...mate }, def?.scale, 0.45);
    const f = (r.feather = solo(G, { p: proto('den:duster', den.duster, {}), pos: new V3(0, -9, 0), quat: new THREE.Quaternion(), scale: 1, color: [1, 1, 1], power: 0 },
      { indoor: true }));
    r.scene.add(f.group); r.trash.push(f); r.story = evening(r); r.story.next();
    r.move = (e) => { r.px = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); r.py = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1); };
    addEventListener('pointermove', r.move); borrow(r); update(0); return { scene: r.scene, camera: r.camera, update };
  }
  /** The shared weather and sky uniforms belong to the valley. While this scene draws, it is dry and there is no sky. */
  function borrow(r) {
    const u = G.u, own = [[u.uWeather, [0, 0, 0, 0]], [u.uSunCol, [0, 0, 0, 0]], [u.uSkyAmb, [1, 0.72, 0.45, 0.5]], [u.uGndAmb, [0.6, 0.32, 0.16, 0.3]],
      [u.uWind, [1, 0, 0, 0]]], kept = own.map(() => new Float32Array(4));
    r.scene.onBeforeRender = () => {
      own.forEach(([w, v], i) => { kept[i].set(w.value); w.value.set(v); }); u.uSkyAmb.value[3] = 0.12 + 0.4 * r.k; u.uGndAmb.value[3] = 0.1 + 0.2 * r.k;
    };
    r.scene.onAfterRender = () => own.forEach(([w], i) => w.value.set(kept[i]));
  }

  function update(dt) {
    const r = live; if (!r) return; dt = Math.min(dt || 0, 0.1); r.t += dt; const t = r.t, { lights: l, L, b } = r; if (dt > 0) r.story.next(dt);
    // lamps, television, fire
    r.k = damp(r.k, r.on, 26, dt);
    const flick = 0.55 + 0.45 * noise2(t * 1.7, 3) + 0.35 * (noise2(Math.floor(t * 0.9) * 7.3, 1) > 0.1 ? 0.5 : -0.25), tv = r.k * clamp(flick, 0.15, 1.2),
      burn = 0.8 + 0.2 * noise2(t * 6, 9) + 0.12 * noise2(t * 15, 5);
    l.lamp.intensity = 5.5 * r.k; l.key.intensity = 20 * r.k; l.tv.intensity = 9 * tv; l.brow.intensity = 0.25 + 2.1 * r.k; if (l.up) l.up.intensity = 13 * r.k;
    l.tv.color.setHSL(0.6 + 0.04 * noise2(t * 0.6, 8), 0.55, 0.72); l.fire.intensity = (9 - 4 * r.k) * burn; l.amb.intensity = 0.13 + 0.32 * r.k;
    l.amb.color.setRGB(lerp(0.3, 1, r.k), lerp(0.42, 0.75, r.k), lerp(0.85, 0.5, r.k)); r.moon.material.color.setRGB(0.1, 0.15, 0.3).multiplyScalar(1 - r.k);
    r.dustU.uT.value = t; r.dustU.uK.value = r.k; r.dustU.uPuff.value = r.dc || 0; if (l.front) l.front.intensity = 2.2 * r.k; b.light(L.tv, tv);
    for (const h of L.lamps) b.light(h, r.k);
    // the door
    r.dk = damp(r.dk, r.open, 5, dt); r.door.quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 1.7 * r.dk); b.move(r.door);
    for (const a of r.people) {
      a.yaw = dampAngle(a.yaw, a.to, 7, dt); a.t += dt; if (!a.m) continue; const g = a.m.group; g.visible = a.on; g.position.set(a.x, a.y, a.z);
      g.rotation.set(0, a.yaw, 0); const me = a.act === 'toast' || a.act === 'point' || a.act === 'wave' || (a.act === 'idle' && r.duster === a);
      a.m.update(dt, { speed: a.speed, action: a.act === 'toast' ? 'wave' : a.act, look: me ? r.camera.position : a.y && r.duster !== a ? r.L.screen : null });
      g.updateMatrixWorld(true);
    }
    // the duster goes where his right hand goes, upright until he gets to your face, and ends up on the table
    const f = r.feather, a = r.duster; f.group.visible = !!(a || r.laid); r.dc = damp(r.dc || 0, a ? r.dust : 0, 4, dt); r.lk = r.laid ? damp(r.lk || 0, 1, 7, dt) : 0;
    if (a) {
      const w = r.dc, s = t * 8; palm(a, hand); aim.set(0.2 * Math.sin(s), EYE[1] - 0.2 + 0.05 * Math.sin(s * 2), EYE[2] - 0.5).sub(hand).normalize();
      lay.set(-0.55 * Math.sin(a.yaw), 0.8, -0.55 * Math.cos(a.yaw)).normalize(); aim.lerpVectors(lay, aim, w).normalize();
      f.group.quaternion.setFromUnitVectors(UP, aim); f.group.position.copy(hand).addScaledVector(aim, 0.17); f.group.updateMatrixWorld(true);
    } else if (r.laid) {
      f.group.position.lerp(lay.set(TABLE[0] + 0.32, 0.5, TABLE[1] + 0.16), r.lk); f.group.quaternion.slerp(turn.copy(flat90), r.lk); f.group.updateMatrixWorld(true);
    }
    for (const { it, k } of r.junk) it.rotation.z = 0.02 * Math.sin(t * 0.8 + k) + 0.06 * (r.dc || 0) * Math.sin(t * 8 + k);
    // your eyes still work
    const c = r.camera, kx = r.dc || 0; r.lx = damp(r.lx, r.px, 3, dt); r.ly = damp(r.ly, r.py, 3, dt); c.position.set(...EYE);
    c.rotation.set(TILT - 0.17 * r.ly + 0.008 * Math.sin(t * 0.43) + 0.006 * kx * Math.sin(t * 17),
      -0.42 * r.lx + 0.012 * Math.sin(t * 0.31) + 0.008 * kx * Math.sin(t * 13), 0.006 * Math.sin(t * 0.37), 'YXZ');
    const s = G.camera.aspect; if (c.aspect !== s) { c.aspect = s; c.fov = s < 1 ? 78 : 62; c.updateProjectionMatrix(); }
  }
  function exit() {
    const r = live; if (!r) return; live = null; removeEventListener('pointermove', r.move);
    for (const a of r.people) { a.m?.group.removeFromParent(); a.m?.dispose?.(); } for (const q of r.trash) q.dispose(); r.lights.key.shadow.map?.dispose();
    r.b.dispose(); r.flat.dispose();
    for (const h of [...r.b.items, ...r.flat.items]) {
      for (const g of [...h.p.made?.solid || [], ...h.p.made?.cut || []]) g?.dispose(); if (h.p.key.startsWith('den:')) h.p.made = null;
    }
    r.scene.clear();
  }
  return { enter, exit };
}
const BIG = new Set(['chair', 'tire', 'cone', 'ring', 'cooler', 'hammock', 'sign', 'net', 'pants']);
