// One bear. It smells you, stands up for a better look, bluffs, and then stops bluffing. Every attack starts with a long look on its face.
// Head-on it shrugs you off. From the side, after a miss, after a bluff or while it is showing off, it does not. Three of those and it leaves,
// and it would like you to know that it was going anyway.
import * as THREE from 'three';
import { clamp, lerp, smooth, wrapPi, yawTo, dist2, fwdX, fwdZ } from '../../core/math.js';
import { PLACES } from '../../world/layout.js';

const NOSE = ['Bear.', 'Hot dog buns. Forty of them.', 'A cooler. The whole cooler.', 'Has never once been told to leave.'];
/** Caught doing any of these, it can be hit from every side. */
const OPEN = new Set(['look', 'stop', 'skid', 'tired', 'dazed', 'wheel', 'eat', 'scratch', 'walk', 'flee', 'think']);
const FOOD = /cooler|picnic|grill|barbecue|bbq|garbage|trash|dumpster|food|lunch/i;
const CHARGE = 12.6;                              // m/s
const FLANK = 1.05;                               // this far off its nose counts as the side
const RUN_UP = 13;                                // metres it needs in front of it before it will charge
const GUARD = 3;                                  // stubborn people get through with their third head-on ram
const SIZE = 1.24;
const REAR = 0.68;                                // share of the first swipe it spends standing up...
const TALL = [0.9, 0.4, 0.2];                     // ...if it does that at all, which it learns not to
const ARM = 3.5;                                  // metres from you, chest to rump, at which it plants itself to swipe: past the end of your nose, so you see the paw go up

export function createBears(G, legs) {
  const P = G.player, E = G.events, list = [], found = []; let ids = 100;
  const rnd = (a, b) => G.rng.range(a, b);
  const shout = (what, a, more) => E.emit(what, { x: a.pos.x, z: a.pos.z, actor: a, ...more });

  // ---------- where everybody is ----------
  const range = (a) => dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z);
  const toYou = (a) => yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z);
  /** How far off its nose a point is. */
  const bearing = (a, x, z) => Math.abs(wrapPi(yawTo(a.pos.x, a.pos.z, x, z) - a.yaw));
  const unseen = (a) => { const d = range(a); return d > 95 || (d > 46 && Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) - P.yaw)) > 1.1); };
  /** Distance to the nearest bit of you, chest to rump. */
  function reach(a) {
    const fx = fwdX(P.yaw), fz = fwdZ(P.yaw), t = clamp(-((a.pos.x - P.pos.x) * fx + (a.pos.z - P.pos.z) * fz), 0, 1.9);
    return dist2(a.pos.x, a.pos.z, P.pos.x - fx * t, P.pos.z - fz * t);
  }
  const holdingStill = () => P.still > 1.2 && P.cover > 0.25;

  const go = (a, state) => { a.state = state; a.t = 0; a.beat = 0; if (state !== 'bluff' && state !== 'charge') a.aiming = 0; };
  /** True once, the first time a state has lasted this long. */
  const once = (a, n, t = 0) => a.beat < n && a.t >= t && (a.beat = n) > 0;
  const watch = (a) => { a.st.headYaw = clamp(wrapPi(toYou(a) - a.yaw), -1, 1); };
  const pace = (a) => (a.depth > a.float ? 'swim' : a.speed > 4.5 ? 'run' : a.speed > 0.3 ? 'walk' : 'idle');
  /** Tells get shorter with every year and every insult. */
  const patience = (a) => lerp(1, 0.86, clamp(((G.run?.year || 1) - 1) / 5)) * (1 - 0.1 * a.mad);

  // ---------- noise and dirt ----------
  function steam(a, n) {
    if (!a.shown) return; const fx = fwdX(a.yaw), fz = fwdZ(a.yaw);
    G.fx.burst({ x: a.pos.x + fx * 1.55, y: a.pos.y + 1.25, z: a.pos.z + fz * 1.55, n, kind: 'smoke', color: [0.85, 0.87, 0.9], size: 0.25, grow: 0.9, speed: 0.8, vx: fx * 2, vz: fz * 2, life: 0.9, alpha: 0.35 });
  }
  function dirt(a, n, k = 1) {
    if (!a.shown) return; const white = G.env.snowCover > 0.35, x = a.pos.x + fwdX(a.yaw) * 0.6, z = a.pos.z + fwdZ(a.yaw) * 0.6;
    G.fx.burst({ x, y: a.pos.y + 0.15, z, n, kind: 'puff', color: white ? [0.92, 0.95, 1] : [0.38, 0.31, 0.21], size: 0.7 * k, grow: 1.3, speed: 2.2 * k, up: 0.8, life: 0.9, alpha: white ? 0.7 : 0.4 });
    if (!white) G.fx.burst({ x, y: a.pos.y + 0.1, z, n, kind: 'chip', color: [0.24, 0.18, 0.11], size: 0.1, speed: 3.5 * k, up: 1.3, life: 0.8, gravity: -9, ground: true });
  }
  const huff = (a) => { shout('bear:huff', a); steam(a, 5); };
  const roar = (a) => { shout('bear:roar', a); steam(a, 8); P.addShake(0.5 * smooth(45, 4, range(a)), 0.8); };
  const thump = (a, k) => P.addShake(k * smooth(24, 3, range(a)), 0.25);
  const gallop = (a, dt) => { if ((a.hoof -= dt * a.speed) <= 0) { a.hoof = 3.4; dirt(a, 2, 0.8); thump(a, 0.22); } };

  // ---------- what it can be doing ----------
  const S = {
    /** Going somewhere, nose first: to you, or to somebody's lunch. */
    roam(a, dt) {
      const d = range(a); notice(a, d, dt); watch(a);
      if ((a.scan -= dt) <= 0) { a.scan = 1.3; a.bait = d > 24 ? bait(a) : null; if (!a.bait) { a.gx = a.quarry.pos.x + rnd(-5, 5); a.gz = a.quarry.pos.z + rnd(-5, 5); } }
      const b = a.bait, x = b ? b.x : a.gx, z = b ? b.z : a.gz, g = dist2(a.pos.x, a.pos.z, x, z);
      if (b && g < (b.man ? 2.8 : 2.2)) return go(a, b.man ? 'bat' : 'eat');
      if (!b && d < 16 && a.detect < 0.5 && holdingStill()) return go(a, 'tree');
      if (a.detect >= 0.6 && d < 27 && !a.looked) return go(a, 'look');
      if (a.detect >= 0.6 && d < 34 && a.looked) return go(a, 'warn');
      if (a.age > 85) return walkOff(a);
      const pause = Math.sin(a.age * 0.55) > 0.85 && d < 60; legs.step(a, dt, yawTo(a.pos.x, a.pos.z, x, z), pause || g < 1 ? 0 : b?.man ? 7.5 : d > 60 ? 6.5 : d > 30 ? 5.4 : 2.4, 2.6, 3); a.st.action = pause ? 'sniff' : pace(a);
    },
    /** On its hind legs: two and a half metres of curiosity. Also, briefly, badly balanced. */
    look(a, dt) {
      legs.step(a, dt, toYou(a), 0, 4, 6); a.st.action = 'stand'; watch(a); a.detect = Math.min(1, a.detect + dt * 0.4); a.looked = true; if (once(a, 1, 0.8)) huff(a);
      if (a.t > 2.4) go(a, range(a) < 40 ? 'warn' : 'roam');
    },
    /** Stiff legs, sideways, blowing. Leave now and that is the end of it. */
    warn(a, dt) {
      const d = range(a); a.detect = 1; legs.step(a, dt, toYou(a) + a.side * 1.1, a.t < 1.2 ? 1.1 : 0, 3, 4); watch(a); a.st.action = a.t > 1.1 ? 'roar' : 'walk';
      if (once(a, 1, 1.1)) { huff(a); dirt(a, 5, 0.7); thump(a, 0.25); }
      if (a.t > 2 * patience(a)) { if (d > 44) lose(a); else runUp(a, a.bluffed ? 'tell' : 'bluff'); }
    },
    /** All noise. Stops six metres short, if you are still there. */
    bluff(a, dt) {
      const d = range(a); a.bluffed = true; a.aiming = clamp(1.1 - d / 30, 0.05, 0.55); legs.step(a, dt, toYou(a), 10.4, 5, 5); a.st.action = 'charge'; gallop(a, dt);
      if (d < 6.6 || a.t > 4.5) { go(a, d < 12 ? 'stop' : 'warn'); dirt(a, 12, 1.1); huff(a); thump(a, 0.6); }
    },
    stop(a, dt) { legs.step(a, dt, toYou(a), 0, 5, 7); a.st.action = a.t < 0.35 ? 'idle' : 'roar'; watch(a); if (a.t > 1.5 * patience(a) + 0.2) decide(a); },
    /** Trots off to get some distance. For a moment that is mostly rump. */
    wheel(a, dt) {
      const d = range(a); legs.step(a, dt, d > RUN_UP + 2 ? toYou(a) : yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) + a.side * 0.5, d > RUN_UP + 2 ? 1 : 8.6, 5, 5); a.st.action = pace(a); gallop(a, dt);
      if ((d > RUN_UP && bearing(a, P.pos.x, P.pos.z) < 0.6) || a.t > 3.4) { a.side = -a.side; go(a, a.next); }
    },
    /** Head down, ears back. This one is not a bluff. */
    tell(a, dt) {
      if (once(a, 1)) roar(a); a.aiming = Math.min(1, a.t / (1.25 * patience(a))); a.st.k = a.aiming; legs.step(a, dt, toYou(a), 0, 5, 6); a.st.action = 'roar'; a.st.headPitch = -0.3;
      if (a.aiming < 1) return; const d = range(a); if (d > 50) return lose(a); go(a, d < 5.4 ? 'swipe' : 'charge'); a.line = toYou(a); if (a.state === 'charge') a.aiming = 1;
    },
    /** Steers for half a second, and from then on it is a boulder. Step aside, or stand in front of a tree. */
    charge(a, dt) {
      const d = reach(a), rolling = a.t > 0.55 || d < 7, lead = d / 13;
      if (rolling) a.line += clamp(wrapPi(toYou(a) - a.line), -0.3 * dt, 0.3 * dt); else a.line = yawTo(a.pos.x, a.pos.z, P.pos.x + P.vel.x * lead, P.pos.z + P.vel.z * lead);
      plough(a); const bump = legs.step(a, dt, a.line, CHARGE * (1 + 0.04 * a.mad), rolling ? 9 : 7, 4.5, true); a.st.action = 'charge'; gallop(a, dt); swat(a, 2, 0.9, 0.7);
      if (bump && a.vel > 6 && -(bump.nx * fwdX(a.yaw) + bump.nz * fwdZ(a.yaw)) > 0.55) return crash(a, bump.it);
      if (d < 2.6 && bearing(a, P.pos.x, P.pos.z) < 1 && once(a, 1)) maul(a, 26, 8);
      const past = a.t > 0.5 && d > 2.5 && bearing(a, P.pos.x, P.pos.z) > 1.35; if (a.t > 2.9 || past || (a.beat && a.t > 0.6)) { go(a, a.beat ? 'tired' : 'skid'); dirt(a, 10, 1.1); }
    },
    /** Went past. Its back is to you, which it is about to notice. */
    skid(a, dt) { legs.step(a, dt, a.t < 0.6 ? a.yaw : toYou(a), 0, 2, 3.2); a.st.action = a.t < 0.5 ? 'idle' : pace(a); if (a.t > 0.6) watch(a); if (a.t > 1.8) decide(a); },
    /** Up on its hind legs, where it can be knocked over, and down with one paw. Then the other one, quicker. */
    swipe(a, dt) {
      const first = a.beat < 2, T = (first ? 1 : 0.72) * patience(a), t = first ? a.t : a.t - a.mark, k = clamp(t / T); if (once(a, 1)) { huff(a); a.tall = G.rng.chance(TALL[Math.min(2, Math.floor(a.mad))]); }
      a.aiming = k; a.st.action = first && a.tall && k < REAR ? 'stand' : 'swipe'; a.st.side = first ? 1 : -1; a.st.k = first && a.tall ? lerp(0.55, 1, clamp((k - REAR) / (1 - REAR))) : k; if (first && once(a, 1.5, T * REAR)) huff(a); legs.step(a, dt, toYou(a), k < 0.7 ? clamp((reach(a) - ARM) * 3, -2.6, 1) : 4.2, k < 0.65 ? 4 : 1, 7); if (k < 1) return;
      swat(a, 3.4, 1.2, 0.55); dirt(a, 4, 0.7); shout('bear:swipe', a); if (reach(a) < ARM - 0.5 && bearing(a, P.pos.x, P.pos.z) < 1.1) maul(a, first ? 19 : 22, 5);
      if (first && reach(a) < 6) { a.beat = 2; a.mark = a.t; } else go(a, 'tired');
    },
    tired(a, dt) { legs.step(a, dt, toYou(a), a.t < 0.4 ? -0.8 : 0, 1.6, 5); a.st.action = 'idle'; a.st.headPitch = -0.35; if (a.t > 1.7 * patience(a)) decide(a); },
    /** Found a tree with its face. */
    dazed(a, dt) { legs.step(a, dt, a.yaw, 0, 1, 5); a.st.action = 'sit'; a.st.headYaw = Math.sin(a.t * 5) * 0.45 * Math.max(0, 1 - a.t / 2.4); if (a.t > 2.4) decide(a); },
    /** That one landed. On its hind legs it goes over backwards. */
    reel(a, dt) {
      const slide = Math.exp(-3.2 * a.t); a.pos.x += a.kx * slide * dt; a.pos.z += a.kz * slide * dt; a.vel = a.speed = 0; G.colliders.resolve(a.pos, 0.6); legs.ground(a); a.st.action = 'hit';
      if (a.over) topple(a, dt); if (a.t > (a.over ? 2.3 : 0.9)) { upright(a); a.intangible = false; go(a, a.hp > 0 ? 'rage' : a.after ? 'flee' : 'think'); }
    },
    /** Backs up to where it can look at you properly, and says so. */
    rage(a, dt) { legs.step(a, dt, toYou(a), range(a) < 6 ? -2.6 : 0, 6, 6); a.st.action = 'roar'; watch(a); if (once(a, 1)) roar(a); if (a.t > 1) decide(a); },
    /** Third time. Sits down. Goes through the options. */
    think(a, dt) { legs.step(a, dt, a.yaw, 0); a.st.action = 'sit'; if (a.t > 0.5) watch(a); if (a.t > 1.7) a.st.headYaw *= -0.6; if (a.t > 2.6) { a.tree = scratchingPost(a); go(a, 'flee'); } },
    /** Leaves at speed, toward a tree it suddenly remembers needing. */
    flee(a, dt) {
      const to = a.tree || PLACES.camp, g = dist2(a.pos.x, a.pos.z, to.x, to.z); plough(a); legs.step(a, dt, yawTo(a.pos.x, a.pos.z, to.x, to.z), a.t < 0.8 && !a.after ? 3 : 9.2 + 2 * a.after, 4, 4, g < 4); gallop(a, dt); swat(a, 2, 1, 0.6); a.st.action = pace(a);
      if (a.tree && g < a.tree.r + 1.5) go(a, 'scratch'); else if (a.t > 9) walkOff(a);
    },
    /** The itch was the plan all along. */
    scratch(a, dt) {
      const t = a.tree, away = yawTo(t.x, t.z, P.pos.x, P.pos.z), r = t.r + 0.55 * SIZE, k = smooth(0, 0.5, a.t); a.pos.x = lerp(a.pos.x, t.x + fwdX(away) * r, k); a.pos.z = lerp(a.pos.z, t.z + fwdZ(away) * r, k); a.yaw += wrapPi(away - a.yaw) * Math.min(1, dt * 6);
      rub(a, 7.5, a.t > 0.8); if ((a.scan -= dt) <= 0) { a.scan = 0.42; G.veg.shake?.(t.ref, 0.3); }
      if (a.t > 5.5 || (a.t > 1.5 && range(a) < 7)) { huff(a); walkOff(a); }
    },
    /** Out through the nearest campsite. Not hurrying, because it is not leaving, it is going. */
    walk(a, dt) {
      const d = range(a), c = PLACES.camp, near = dist2(a.pos.x, a.pos.z, c.x, c.z); swat(a, 2.2, 1.2, 0.5);
      if ((a.scan -= dt) <= 0) { a.scan = 1; a.line = near < 160 && near > 12 && d > 14 ? yawTo(a.pos.x, a.pos.z, c.x, c.z) : yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) + a.side * 0.4; }
      legs.step(a, dt, a.line, d < 12 ? 7 : a.t < 14 ? 2.4 : 5, 2.4, 3); a.st.action = pace(a); if (a.t > 45 || unseen(a)) G.removeActor(a);
    },
    /** Somebody's cooler. */
    eat(a, dt) {
      const b = a.bait; if (!b) return go(a, 'roam'); legs.step(a, dt, yawTo(a.pos.x, a.pos.z, b.x, b.z), clamp((dist2(a.pos.x, a.pos.z, b.x, b.z) - 1.25) * 2, 0, 1), 4, 6, true); a.st.action = 'graze'; notice(a, range(a), dt * 0.35);
      if ((a.scan -= dt) <= 0) { a.scan = 0.7; G.fx.burst({ x: b.x, y: a.pos.y + 0.4, z: b.z, n: 3, kind: 'chip', color: G.rng.pick([[0.9, 0.85, 0.7], [0.75, 0.2, 0.12], [0.85, 0.65, 0.3]]), size: 0.09, speed: 2.4, up: 1.4, life: 0.8, gravity: -9, ground: true }); }
      if (a.t > 8 || a.detect > 0.9) { a.eaten.add(b.item); a.bait = null; go(a, a.detect > 0.6 ? 'look' : 'roam'); }
    },
    /** Somebody. */
    bat(a, dt) {
      const m = a.bait?.man; if (!m?.alive || m.launchedAt || a.t > 1.6) { a.bait = null; return go(a, 'roam'); }
      if (once(a, 1)) roar(a); a.st.action = 'swipe'; a.st.k = clamp(a.t / 0.55); legs.step(a, dt, yawTo(a.pos.x, a.pos.z, m.pos.x, m.pos.z), 3.5, 7, 6);
      if (a.t > 0.55) { swat(a, 3.4, 1.3, 0.6); a.bait = null; a.detect *= 0.5; go(a, 'roam'); }
    },
    /** You are holding very still and you are brown. It has an itch. */
    tree(a, dt) {
      const x = P.pos.x + fwdX(P.yaw) * 1.5, z = P.pos.z + fwdZ(P.yaw) * 1.5, g = dist2(a.pos.x, a.pos.z, x, z);
      if ((P.speed > 0.6 || P.windup > 0 || P.kickT > 0) && range(a) < 9) { huff(a); a.detect = 1; upright(a); return go(a, 'stop'); }
      if (!a.beat) { legs.step(a, dt, yawTo(a.pos.x, a.pos.z, x, z), clamp(g * 0.7, 0.8, 2.2), 3, 4); a.st.action = range(a) < 5 ? 'sniff' : 'walk'; if (g < 0.5) { a.beat = 1; a.t = 0; } else if (a.t > 14) go(a, 'roam'); return; }
      a.yaw += wrapPi(P.yaw - a.yaw) * Math.min(1, dt * 3); const on = a.t > 1.1; rub(a, 7, on); if (on && (a.scan -= dt) <= 0) { a.scan = 0.45; P.addShake(0.22, 0.3); P.recoil(0.02, rnd(-0.02, 0.02)); }
      if (a.t > 6) { G.progression.addXP(60, 'A very good tree'); shout('bear:rubbed', a); walkOff(a); }
    },
    /** You are down. It has a sniff, and leaves you to think about it. */
    over(a, dt) { const d = range(a); legs.step(a, dt, toYou(a), d > 2.6 ? 1.8 : 0, 3, 4); a.st.action = d > 2.6 ? 'walk' : 'sniff'; a.detect = 0; },
  };

  // ---------- decisions ----------
  /** What it knows about you, 0..1. A moose that holds still in cover is furniture. */
  function notice(a, d, dt) {
    const gain = smooth(60, 12, d) * (0.12 + 0.75 * P.visibility + 0.6 * P.noise) * (holdingStill() ? 0.12 : 1);
    a.detect = clamp(a.detect + (d < 60 ? gain : -0.1) * dt); a.unaware = a.detect < 0.5;
  }
  function decide(a) {
    const d = range(a); if (!P.alive) return go(a, 'over'); a.met ??= a.age; if (d > 60 || a.age - a.met > 85) return lose(a);
    if (G.terrain.waterDepthAt(P.pos.x, P.pos.z) > a.wade) { a.dry++; return a.dry > 3 ? lose(a) : go(a, 'warn'); }
    if (P.locked) return go(a, 'warn'); if (d < 5.4) return go(a, 'swipe'); if (!a.bluffed) return runUp(a, 'bluff'); if (d > 18 && a.mad < 2 && G.rng.chance(0.3)) go(a, 'warn'); else runUp(a, 'tell');
  }
  function runUp(a, next) { a.next = next; go(a, range(a) > RUN_UP ? next : 'wheel'); }
  /** You got away from it. The second time it finds something better to do. */
  function lose(a) { a.detect = 0.2; if (a.lost++) walkOff(a); else go(a, 'roam'); }
  function walkOff(a) { Object.assign(a, { bored: true, detect: 0, scan: 0, unaware: true }); upright(a); go(a, 'walk'); }
  /** Over backwards about its own heels, a second of legs in the air, and a roll that puts it back on its feet, facing the wrong way. */
  function topple(a, dt) {
    const t = a.t, fall = 0.42, up = 1.55, heel = 0.5 * SIZE, mid = 0.75 * SIZE, thick = 0.4 * SIZE, over = 1.75;
    if (t < fall) { const u = (t / fall) ** 2, k = over * u; a.st.action = 'stand'; a.tip = k; a.lift = heel * Math.sin(k) + 0.6 * SIZE * smooth(0.25, 1, u); a.back = heel * (1 - Math.cos(k)); return; }
    if (once(a, 1)) { thump(a, 1.1); dirt(a, 16, 1.4); } a.st.k = 0.5; a.st.action = t < 1.95 ? 'tumble' : 'idle';
    if (t < up) { const v = smooth(fall, fall + 0.14, t); a.tip = lerp(over, 2.95, v); a.lift = lerp(heel + 0.6 * SIZE, mid + thick, v); a.back = lerp(heel * 1.18, 1.53 * SIZE, v); a.roll = 0.14 * Math.sin((t - fall) * 6.5) * v; return; }
    if (once(a, 2)) { a.pos.x -= fwdX(a.yaw) * 1.68 * SIZE; a.pos.z -= fwdZ(a.yaw) * 1.68 * SIZE; a.yaw = wrapPi(a.yaw + Math.PI); a.back = 0; }       // the same heap, seen as something lying on its back the other way round
    const w = smooth(up, 2.15, t), r = Math.PI * (1 - w) * a.side, go = Math.PI * thick * (w - smooth(up, 2.15, t - dt)) * a.side; a.pos.x += Math.cos(a.yaw) * go; a.pos.z -= Math.sin(a.yaw) * go;
    a.tip = -0.19 * (1 - w); a.roll = r; a.aside = mid * Math.sin(r); a.lift = lerp(thick, mid, smooth(0.5, 1, w)) - mid * Math.cos(r);
  }
  function upright(a) { a.tip = a.roll = a.lift = a.back = a.aside = 0; a.st.rub = 0; a.over = false; }
  /** Back against something, up and down. */
  function rub(a, rate, on) { a.vel = a.speed = 0; legs.ground(a); a.st.action = 'stand'; a.st.headPitch = 0.4; a.st.rub = 1; a.lift = on ? Math.sin(a.t * rate) * 0.1 : 0; a.roll = on ? Math.sin(a.t * rate * 0.5) * 0.07 : 0; }
  /** The most interesting smell nearby that is not you: food first, then people, sleepers before the rest. */
  function bait(a) {
    let best = null, least = 55;
    for (const it of G.props.list || []) {
      if (!FOOD.test(it.kind || it.name || '') || a.eaten.has(it) || it.gone || it.smashed || it.broken) continue;
      const p = it.pos || it.group?.position || it, d = dist2(p.x, p.z, a.pos.x, a.pos.z); if (d < least) { least = d; best = { x: p.x, z: p.z, item: it }; }
    }
    for (const h of G.actors) {
      if (h.kind !== 'hunter' || !h.alive || h.launchedAt || !h.launchable) continue;
      const d = dist2(h.pos.x, h.pos.z, a.pos.x, a.pos.z) * (h.unaware ? 1.3 : 1.9); if (d < least) { least = d; best = { x: h.pos.x, z: h.pos.z, man: h }; }
    }
    return best;
  }
  /** A tree about twenty metres off, somewhere you will be able to watch. */
  function scratchingPost(a) {
    let best = null, least = 1e9; found.length = 0; G.colliders.query(a.pos.x, a.pos.z, 42, found);
    for (const it of found) {
      if (it.kind !== 'tree' || !it.ref || it.r < 0.2 || it.r > 0.6) continue; const d = dist2(it.x, it.z, a.pos.x, a.pos.z), you = dist2(it.x, it.z, P.pos.x, P.pos.z); if (d < 10 || you < 12) continue;
      const s = Math.abs(d - 20) + Math.abs(you - 22) * 0.5 + Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, it.x, it.z) - P.yaw)) * 9; if (s < least) { least = s; best = it; }
    }
    return best;
  }

  // ---------- contact ----------
  function maul(a, dmg, push) {
    const k = push / (range(a) || 1), dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z; P.hurt(dmg * lerp(0.82, 1.1, clamp(((G.run?.year || 1) - 1) / 5)), { from: a.pos, by: a, kind: 'claw' });
    P.endCharge('hit'); P.vel.x += dx * k; P.vel.z += dz * k; P.stun = Math.max(P.stun, 0.3);
  }
  function crash(a, it) { if (it.ref) G.veg.shake?.(it.ref, 1); a.vel = -2.5; thump(a, 0.9); dirt(a, 6); shout('bear:bonk', a, { it }); go(a, 'dazed'); }
  /** Anybody else standing in the way goes for a flight. */
  function swat(a, r, arc, power) {
    for (const h of G.actors) {
      if (h.kind !== 'hunter' || !h.alive || h.launchedAt || !h.launchable) continue; const dx = h.pos.x - a.pos.x, dz = h.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d > r || Math.abs(h.pos.y - a.pos.y) > 1.6 || bearing(a, h.pos.x, h.pos.z) > arc) continue; G.combat.hit(h, { kind: 'swipe', power, dirX: dx / d, dirZ: dz / d, by: a }); dirt(a, 6); return;
    }
  }
  /** Saplings do not count as obstacles. */
  function plough(a) { const fx = fwdX(a.yaw), fz = fwdZ(a.yaw); found.length = 0; G.colliders.query(a.pos.x + fx * 0.9, a.pos.z + fz * 0.9, 0.7, found); for (const it of found) if (it.kind === 'tree' && it.ref && it.r <= 0.13) G.veg.topple(it.ref, fx, fz, 1); }

  /** Your hit, its opinion. */
  function struck(a, h) {
    if (a.grace > 0 || a.intangible || h.by === a || h.kind === 'trample') return { absorb: true }; const mine = h.by === P, light = h.kind === 'swipe' || h.kind === 'body';
    if (mine && h.kind === 'charge') a.guard--; const counts = !mine || a.guard <= 0 || OPEN.has(a.state) || a.st.action === 'stand' || h.kind === 'kick' || h.perfect || bearing(a, P.pos.x, P.pos.z) > FLANK; a.detect = 1; a.unaware = false; a.looked = a.bluffed = true; a.met ??= a.age;
    if (!counts) {
      huff(a); dirt(a, 6); a.grace = 0.5; if (light || a.state === 'swipe') return { absorb: true }; const clash = a.state === 'charge'; a.vel = -4; maul(a, clash ? 14 : 5, 9); shout('bear:shrug', a, { clash }); go(a, clash ? 'tired' : 'rage');
      return { absorb: true };                                   // two animals running into each other hurts one of them more
    }
    const v = 5 + 6 * h.power, beaten = a.hp <= 0; const standing = a.st.action === 'stand' && !light; upright(a); a.over = standing; a.kx = h.dirX * v; a.kz = h.dirZ * v; if (a.over) a.yaw = yawTo(0, 0, -h.dirX, -h.dirZ);
    a.guard = GUARD; a.hp -= light ? 0.5 : 1; a.mad = Math.min(3, a.mad + (light ? 0.5 : 1)); a.grace = light ? 0.5 : 1.1; dirt(a, 8); go(a, 'reel'); shout('bear:hurt', a, { left: Math.max(0, a.hp) });
    if (beaten) { a.after = Math.min(2, a.after + 1); a.tree = null; }
    if (a.hp <= 0) { a.intangible = true; a.detect = 0; if (!beaten) { if (mine) G.progression.addXP(110, 'Bear, outranked'); G.slowmo(0.25, 0.4, 0.6); E.emit('predator:down', { actor: a }); } }
    else if (mine && !light) G.progression.addXP(18, a.hp > 1 ? 'Bear, annoyed' : 'Bear, offended', { x: a.pos.x, y: a.pos.y + 1.5, z: a.pos.z });
    return { launch: false };
  }

  function spawn(x, z, target) {
    const a = { kind: 'bear', name: 'Bear', faction: 'predator', pos: new THREE.Vector3(x, G.terrain.heightAt(x, z), z), yaw: yawTo(x, z, P.pos.x, P.pos.z), radius: 0.95, launchable: true, massK: 3, unaware: true, scent: { kind: 'predator', lines: NOSE }, scentY: 1.3, scale: SIZE };
    legs.equip(a, { id: ids++, hp: 3, wade: 1.3, float: 1, len: 2.4, state: 'roam', quarry: target || P, gx: P.pos.x, gz: P.pos.z, scan: 0, mad: 0, grace: 0, beat: 0, hoof: 0, age: 0, met: null, mark: 0, line: 0, kx: 0, kz: 0, lost: 0, dry: 0, after: 0, guard: GUARD, next: '', side: G.rng.sign(), eaten: new Set(), tree: null, bait: null, over: false, tall: false, looked: false, bluffed: false, bored: false });
    a.model = G.creatures.spawn('bear', { scale: SIZE, seed: 1 });
    a.onHit = (h) => struck(a, h);
    a.update = (dt) => {
      a.t += dt; a.age += dt; a.grace -= dt; const s = a.st; s.headYaw = s.headPitch = s.k = 0; s.side = 1; if (a.quarry !== P && (a.quarry.removed || !a.quarry.alive)) a.quarry = P;
      if (!P.alive && a.met !== null && a.state !== 'over' && a.hp > 0) { upright(a); go(a, 'over'); } S[a.state](a, dt); if (a.removed) return;
      if (a.state !== 'tree' && !a.intangible) legs.clear(a, lerp(2.4, 1.45, smooth(0.5, 1.3, bearing(a, P.pos.x, P.pos.z)))); legs.pose(a, dt);
    };
    a.dispose = () => { a.model.dispose(); const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };
    list.push(a); G.addActor(a); return a;
  }
  return { spawn, list, clear() { for (const a of list.slice()) G.removeActor(a); } };
}
