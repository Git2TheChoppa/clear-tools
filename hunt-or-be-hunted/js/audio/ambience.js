// The place you are standing in, as sound: what the wind goes through, how near the water is, who is calling, and who has just stopped calling.
import { clamp } from './dsp.js';
import { nearLine, riverIn, riverOut, road, lakeSD } from '../world/heightfield.js';
import { PLACES, LAKE } from '../world/layout.js';

const rnd = (a = 0, b = 1) => a + (b - a) * Math.random(), chance = (p) => Math.random() < p;
/** An hour of the day fading in from a to b and out from c to d. d may run past midnight. */
const hours = (h, a, b, c, d) => { if (h < a) h += 24; return h <= b ? clamp((h - a) / (b - a)) : h <= c ? 1 : clamp((d - h) / (d - c)); };
const AUTUMN = 0, WINTER = 1, SPRING = 2, SUMMER = 3;

export function createAmbience(G, A, bank, V) {
  const at = { forest: 0.5, decid: 0.3, wet: 0, lake: 99, lakePan: 0, lakeFar: 200, creek: 999, creekPan: 0, camp: 999, campPan: 0, fall: 0 }, spot = {}, later = [];
  let look = 0, roll = 0, scared = 0, gust = 0.3, tick = 0, tock = 0, flock = null, lamp = true; const buzz = { wait: 9, t: 0, len: 0, side: 1, high: 1, cloud: 0, until: 0 }, real = {};   // real = when an animal of flesh and feathers was last heard
  const after = (t, fn) => later.push({ t, fn }), pan = (x, z) => { const e = A.ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : clamp((dx * e.rx + dz * e.rz) / d, -1, 1) * 0.85; };

  /** Four times a second: what is around the ears? */
  function survey() {
    const { x, z } = A.ear, T = G.terrain; let f = 0, d = 0; for (const [i, j] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) { f += T.forestAt(x + i, z + j) / 5; d += T.decidAt(x + i, z + j) / 5; } at.forest = f; at.decid = d; at.wet = T.wetAt(x, z);
    const s = lakeSD(x, z), gx = lakeSD(x + 5, z) - s, gz = lakeSD(x, z + 5) - s, l = Math.hypot(gx, gz) || 1, k = s > 0 ? -1 : 1; at.lake = s; at.lakePan = Math.abs(s) < 4 ? at.lakePan * 0.8 : pan(x + (gx / l) * k * 20, z + (gz / l) * k * 20); at.lakeFar = Math.max(0, s);
    nearLine(riverIn, x, z, spot); at.creek = spot.d; let i = spot.i, line = riverIn; at.fall = clamp((riverIn[Math.max(0, i - 4)][2] - riverIn[Math.min(riverIn.length - 1, i + 4)][2]) / 1.2, 0.25, 1); nearLine(riverOut, x, z, spot); if (spot.d < at.creek - 6) { at.creek = spot.d; i = spot.i; line = riverOut; at.fall = 0.2; } at.creekPan = pan(line[i][0], line[i][1]);
    at.camp = Math.hypot(PLACES.camp.x - x, PLACES.camp.z - z); at.campPan = pan(PLACES.camp.x, PLACES.camp.z); const e = G.env; A.space.forest = f; A.space.snow = e.snowCover || 0; A.space.fog = clamp(e.mist || 0);
  }

  // ---------- where a call comes from ----------
  const ground = (x, z) => Math.max(0, G.terrain.heightAt(x, z));
  const around = (min, max, up = 5) => { const a = rnd(0, 6.283), d = rnd(min, max), x = A.ear.x + Math.cos(a) * d, z = A.ear.z + Math.sin(a) * d; return { x, y: ground(x, z) + rnd(0.5, 1) * up, z }; };
  /** Somewhere out on the water, not on top of you. */
  const lake = (min = 45) => { let p = null; for (let i = 0; i < 8; i++) { const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * 0.85; p = { x: LAKE.x + Math.cos(a) * LAKE.a * r, y: 0.4, z: LAKE.z + Math.sin(a) * LAKE.b * r }; if (Math.hypot(p.x - A.ear.x, p.z - A.ear.z) > min) break; } return p; };
  const shore = () => { const p = G.terrain.shore?.(rnd(0, 6.283), 1); return p ? { x: p.x, y: 0.2, z: p.z } : lake(8); };
  const cry = (name, p, o) => V.play(name, { ...p, lag: 1, bus: 'bed', ...o, gain: 0.5 * (o?.gain ?? 1) });      // the bus is turned up for the wind and the water; whoever calls is loud enough

  /** Who calls, how often per minute, and from where. s = season, h = hour, g = gust. The last entry names the animal: while one is really about, its stand-in keeps quiet. */
  const WHO = [
    ['wail', (s, h) => (s === WINTER || at.lakeFar > 420 ? 0 : 0.3 + 1.5 * hours(h, 3.5, 5, 8.3, 10) + 1.3 * hours(h, 17.5, 19, 23, 26)), () => { cry('wail', lake()); if (chance(0.5)) after(rnd(3.6, 5.2), () => cry('wail', lake(), { gain: 0.8, pitch: chance(0.5) ? 0.89 : 1.06 })); }, 'loon'],
    ['tremolo', (s, h) => (s === WINTER || at.lakeFar > 420 ? 0 : 0.12 + 0.4 * hours(h, 18, 20, 26, 29)), () => cry('tremolo', lake()), 'loon'], ['yodel', (s, h) => (s === SPRING && at.lakeFar < 400 ? 0.5 * hours(h, 4, 5, 9, 12) + 0.15 : 0), () => cry('yodel', lake(70)), 'loon'],
    ['whitethroat', (s, h) => (s === SPRING || s === SUMMER ? (0.3 + 2.6 * hours(h, 3.8, 4.8, 8.5, 10.5)) * (0.4 + 0.6 * at.forest) * hours(h, 3.8, 4.8, 19, 20.5) : 0), () => cry('whitethroat', around(18, 60, 9))], ['thrush', (s, h) => (s === SUMMER || s === SPRING ? at.forest * (3 * hours(h, 18, 19.5, 21.3, 22) + 1.6 * hours(h, 3.8, 4.6, 6.5, 8)) : 0), () => cry('thrush', around(25, 70, 7))],
    ['robin', (s, h) => (s === SPRING || s === SUMMER ? 3.5 * hours(h, 3.8, 4.8, 7.5, 9.5) + 0.8 * hours(h, 17, 18.5, 20, 21.5) : 0), () => cry('robin', around(20, 60, 9))], ['chickadee', (s, h) => 0.9 * at.forest * hours(h, 6, 7, 17, 19) * (s === SUMMER ? 0.5 : 1), () => cry('chickadee', around(7, 24, 5))], ['feebee', (s, h) => (s === SPRING ? 1.3 : s === WINTER ? 0.35 : 0) * hours(h, 5, 6, 14, 18), () => cry('feebee', around(15, 45, 8))],
    ['jay', (s, h) => (s === AUTUMN ? 0.8 : s === WINTER ? 0.4 : 0.15) * hours(h, 6.5, 7.5, 17, 18.5), () => cry('jay', around(20, 55, 9)), 'jay'], ['raven', (s, h) => (s === WINTER ? 0.8 : 0.6) * hours(h, 6, 7, 17.5, 19), () => cry(chance(0.7) ? 'raven' : 'ravenTok', around(40, 130, 25)), 'raven'],
    ['drum', (s, h) => (s === SPRING ? 1.3 : s === WINTER ? 0.3 : 0.15) * hours(h, 5.5, 6.5, 12, 17), () => cry('drum', around(30, 90, 9))], ['squirrel', (s, h) => (s === WINTER ? 0.15 : 0.7) * at.forest * hours(h, 7, 8, 17, 18.5), () => cry('squirrel', around(6, 18, 6)), 'squirrel'],
    ['owl', (s, h) => (s === SUMMER ? 0.3 : 0.7) * hours(h, 18.5, 20.5, 28, 30), () => cry('owl', around(40, 120, 10)), 'owl'], ['geese', (s, h) => ((s === AUTUMN && !flock) ? 0.4 : s === SPRING && !flock ? 0.3 : 0) * hours(h, 6, 7, 18, 20), fly, 'geese'],
    ['frog', (s, h) => (s === SUMMER || s === SPRING ? hours(h, 17.5, 20, 27, 30) * 2.4 * clamp(1.4 - at.lakeFar / 90) : 0), () => { const p = shore(); cry('frog', p); if (chance(0.6)) after(rnd(0.5, 0.9), () => cry('frog', p)); }, 'frog'], ['bullfrog', (s, h) => (s === SUMMER ? hours(h, 18.5, 20.5, 27, 29.5) * 1.6 * clamp(1.6 - at.lakeFar / 110) : 0), () => cry('bullfrog', shore())],
    ['icePew', (s, h) => (s === WINTER ? clamp(1.5 - at.lakeFar / 160) * (0.5 + 1.1 * hours(h, 17, 19, 30, 32)) : 0), () => { const p = lake(20); cry('icePew', p); if (chance(0.4)) after(rnd(0.7, 1.4), () => cry('icePew', lake(20), { gain: 0.6 })); }], ['iceGroan', (s) => (s === WINTER ? clamp(1.4 - at.lakeFar / 120) * 0.5 : 0), () => cry('iceGroan', lake(15))],
    ['treeGroan', (s, h, g) => at.forest * (0.25 + 2.2 * g * g) * (s === WINTER ? 1.6 : 0.8), () => cry('treeGroan', around(5, 17, 4))], ['chainsaw', (s, h) => (s === WINTER ? 0 : 0.22 * hours(h, 9, 9.5, 16, 17.5)), () => cry('chainsaw', { x: PLACES.sawmill.x + 120, y: 20, z: PLACES.sawmill.z - 160 }, { ref: 95 })],
    ['truck', (s, h) => 0.3 * hours(h, 6, 7, 20, 23), () => { nearLine(road, A.ear.x, A.ear.z, spot); if (spot.d > 230 || spot.d < 25) return; const p = road[spot.i]; cry('truck', { x: p[0], y: ground(p[0], p[1]) + 1, z: p[1] }); }],
  ];
  /** A skein of geese going over, complaining the whole way. */
  function fly() { const a = rnd(0, 6.283), s = 15, p = { x: A.ear.x - Math.cos(a) * 75, y: A.ear.y + 55, z: A.ear.z - Math.sin(a) * 75, vx: Math.cos(a) * s, vz: Math.sin(a) * s }; const h = cry('geese', null, { track: p }); if (h) flock = { p, h }; }

  // ---------- the valley has opinions ----------
  const spook = (sec) => { scared = Math.max(scared, sec); };
  G.events.on('bullet:fire', (b) => { if (b.kind === 'bullet') { spook(9); if (at.lakeFar < 260 && G.env.season !== WINTER && chance(0.22)) after(rnd(1.6, 2.8), () => cry('tremolo', lake(), { gain: 0.7 })); } });
  G.events.on('player:bellow', () => { spook(5); if (at.lakeFar < 260 && G.env.season !== WINTER && chance(0.35)) after(rnd(2.6, 3.4), () => cry('wail', lake(), { gain: 0.9 })); });
  /** The loon saw that. */
  G.events.on('launch:land', (rec) => { if (rec.by !== G.player) return; if (rec.landing === 'water' && G.env.season !== WINTER) after(rnd(1.9, 2.6), () => cry('tremolo', lake(20))); else if (rec.dist > 32 && !(A.t - real.raven < 40) && chance(0.5)) after(rnd(1.4, 2.2), () => cry(chance(0.5) ? 'raven' : 'ravenTok', around(25, 60, 14))); });
  G.events.on('player:bonk', () => { if (G.env.night < 0.5 && chance(0.5)) after(rnd(1, 1.6), () => cry(G.env.season === WINTER || chance(0.5) ? 'ravenTok' : 'squirrel', around(9, 22, 8), { gain: 1.2 })); });

  /** The first thing anybody hears: one loon, across the water, in no hurry. */
  const hello = (wait) => after(wait, () => { cry('wail', lake(50), { take: 0, gain: 1.1, jit: 0 }); after(4.3, () => cry('wail', lake(50), { take: 2, gain: 0.7 })); after(13, () => cry('tremolo', lake(50), { gain: 0.85 })); });

  const U = { at };
  /** A real animal has opened its mouth. False if it should be left silent, because somebody just said the same thing. */
  U.heard = (kind, mood) => { const t = A.t, key = `${kind} ${mood}`, same = t - (real[key] ?? -99) < (kind === 'loon' ? 1.6 : 0.12); real[kind] = t; if (!same) real[key] = t; return !same; };
  /** The cloud of mosquitoes round your head is this thick, for the next few seconds. */
  U.swarm = (k) => { buzz.cloud = k; buzz.until = A.t + 3; };
  /** Somebody has found the light switch. The television is on the same one. */
  U.lights = () => { lamp = !lamp; };
  U.scene = (state) => { later.length = 0; scared = 0; lamp = true; if (state === 'title') hello(1.6); else if (state === 'ambient' && G.env.season !== WINTER) hello(7); };
  U.update = (rdt, dt) => {
    const e = G.env, s = e.season || 0, h = e.tod || 0, w = G.u.uWind.value; if ((look -= rdt) <= 0) { look = 0.25; survey(); }
    for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= rdt) <= 0) { const q = later[i]; later.splice(i, 1); q.fn(); }
    // indoors there is a fire, a television, and a clock with nothing to do
    if (A.indoors) { V.bed('fire', 1, { bus: 'room', tau: 0.8 }); V.bed('tv', lamp ? 0.75 : 0, { bus: 'room', pan: 0.4, tau: lamp ? 0.3 : 0.02 }); if ((tick -= rdt) <= 0) { tick = 1; tock ^= 1; V.play('block', { flat: true, bus: 'room', take: tock, gain: 0.045, pitch: 2.1, pan: -0.55, bend: false }); } return; } tick = 1.5;
    const under = G.player?.underwater && G.state === 'play', wind = w[2], open = 1 - at.forest; gust += (clamp(w[3]) - gust) * Math.min(1, rdt * 2.2); const g = gust, leaves = [1, 0.07, 0.45, 0.8][s];
    V.bed('windPine', at.forest * (1 - 0.75 * at.decid) * (0.22 + 1.05 * g), { pitch: 0.84 + 0.36 * g, tau: 0.35 }); V.bed('windLeaf', clamp(at.forest * 1.3) * at.decid * leaves * (0.1 + 1.15 * g ** 1.2), { pitch: 0.9 + 0.16 * g, tau: 0.3 }); V.bed('windOpen', (0.25 + 0.75 * open) * (0.12 + 0.95 * g ** 1.3) * (0.6 + 0.8 * wind) * (1 + clamp((A.ear.y - 25) / 40)), { pitch: 0.85 + 0.3 * g, tau: 0.4 });
    const shoreK = clamp(1 - Math.abs(at.lake) / 36) ** 1.4; V.bed('lap', shoreK * (0.55 + 0.6 * wind) * (s === WINTER ? 0.3 : 1), { pan: at.lakePan * 0.8, tau: 0.4 }); V.bed('creek', at.creek > 75 ? 0 : (at.fall * (s === WINTER ? 0.4 : s === SPRING ? 1.3 : 1)) / (1 + (at.creek / 8) ** 1.7), { pan: at.creekPan, lp: 9000 / (1 + at.creek / 22), tau: 0.4 });
    V.bed('rain', clamp(e.rain) * (0.6 + 0.28 * g), { pitch: 1 - 0.1 * at.forest, lp: 13000 - 6500 * at.forest, tau: 0.5 }); V.bed('hush', e.snowCover || 0, { tau: 1 });
    const warm = 1 - clamp(e.rain * 1.4); V.bed('crickets', [0.6, 0, 0.1, 1][s] * hours(h, 18.3, 20.3, 27.5, 30) * (0.35 + 0.65 * open) * warm, { tau: 1.2 }); V.bed('peepers', (s === SPRING ? 0.65 * hours(h, 17.8, 19.8, 27.5, 30) : 0) * clamp(Math.max(1.35 - at.lakeFar / 130, at.wet * 1.2)), { pan: at.lakePan * 0.4, lp: 12000 / (1 + at.lakeFar / 90), tau: 1.2 });
    // people on holiday, through trees
    if (s === SUMMER && at.camp < 330) { const near = 30 / Math.max(30, at.camp), lp = 11000 / (1 + (at.camp / 55) ** 1.5), awake = 1 - 0.65 * hours(h, 22, 23.5, 29, 30.5), calm = 1 - 0.8 * clamp((G.hud.alert || 0) / 4) * near; V.bed('murmur', near * awake * calm, { pan: at.campPan * 0.8, lp, tau: 0.7 }); V.bed('radio', near * awake * 0.9, { pan: at.campPan, lp: lp * 1.2, tau: 0.5 }); V.bed('fire', at.camp < 60 ? clamp(9 / Math.max(9, at.camp)) ** 1.5 * hours(h, 17, 19, 25, 28) : 0, { pan: at.campPan, tau: 0.4 }); }
    mosquito(s, h, e, rdt, under);
    if (flock) { flock.p.x += flock.p.vx * rdt; flock.p.z += flock.p.vz * rdt; if (!flock.h.on) flock = null; }
    // who is calling
    scared = Math.max(0, scared - rdt); if (under || (roll -= rdt) > 0 || (G.state !== 'play' && G.state !== 'title')) return; roll = 0.4; const nerve = (scared > 0 ? 0.06 : 1) * (1 - 0.8 * clamp((G.hud.alert || 0) / 5)) * (1 - 0.7 * clamp(e.rain)); for (const [, rate, call, animal] of WHO) if (chance((rate(s, h, g) * nerve * (A.t - (real[animal] ?? -999) < 80 ? 0.1 : 1) * 0.4) / 60)) { call(); break; }
  };
  /** Summer, wet ground, and you have stopped moving. It lands at the exact moment you cannot hear it any more. */
  function mosquito(s, h, e, rdt, under) {
    const like = s === SUMMER && !under && (at.wet > 0.35 || (at.lake > 0 && at.lake < 22)) && (G.player?.speed || 0) < 3.6 && e.rain < 0.3 && G.state === 'play'; const cloud = under || A.t > buzz.until ? 0 : buzz.cloud; if (buzz.t <= 0) { V.bed('mosquito', 0.22 * cloud, { pan: 0.5 * Math.sin(A.t * 1.3), pitch: 0.97 + 0.03 * Math.sin(A.t * 2.9), tau: cloud ? 0.4 : 0.02 }); if (like && (buzz.wait -= rdt * (1 + 2 * cloud) * (G.player.speed < 0.3 ? 2 : 1)) <= 0) { buzz.len = buzz.t = rnd(4, 9); buzz.side = chance(0.5) ? 1 : -1; buzz.high = rnd(0.94, 1.12); buzz.wait = rnd(11, 34); } return; }
    buzz.t = like ? buzz.t - rdt : Math.min(buzz.t - rdt, 0.4); const u = 1 - buzz.t / buzz.len, q = u * buzz.len, close = 0.3 + 0.7 * Math.sin(Math.min(1, u * 1.15) * 2.2) ** 2; V.bed('mosquito', close * Math.min(1, q * 1.5), { pan: clamp(buzz.side * (0.75 * Math.cos(q * 0.9) + 0.25 * Math.sin(q * 2.7)), -1, 1), pitch: buzz.high * (1 + 0.05 * Math.sin(q * 3.1) + 0.06 * close), tau: 0.03 });
  }
  U.clear = () => { later.length = 0; buzz.t = 0; flock = null; };
  return U;
}
