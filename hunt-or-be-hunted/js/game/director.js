// The day. Who is out there, what is happening, what you are trying to do, and how angry everybody is.
import { clamp, lerp, dist2, yawTo, fwdX, fwdZ } from '../core/math.js';
import { PULLOFFS, STANDS, TERRITORIES, PLACES, LAKE } from '../world/layout.js';
import { HUNTERS, EXTRA_NAMES, GARY_ARC, FAMILY, person } from '../content/hunters.js';
import { RIVALS, COW_NAMES, CALF_NAMES } from '../content/names.js';
import { GENES, MUTATIONS } from '../content/genes.js';
import { N } from '../content/lines.js';
import { LOOT } from '../content/loot.js';
import { NOISES } from '../content/noises.js';
import { TOMORROW, ARRIVING } from '../content/tomorrow.js';
import { createViewfinder } from './viewfinder.js';

/** [start hour, end hour, length in seconds] for autumn, winter, spring, summer */
export const DAYS = [[7.3, 21.0, 400], [8.0, 19.5, 270], [6.0, 21.0, 270], [5.6, 22.2, 320]], FIRST = [8.4, 21.0, 400];   // hours from and to, seconds. The very first morning starts as the sun clears the ridge
/** Who comes, by season and year. a+b arrive together. In autumn the last one is the boss. */
const LISTS = [
  [['gary', 'rookie', 'rookie+rookie', 'terry', 'caller', 'dale'], ['gary', 'tracker', 'rookie+rookie', 'chad', 'kyles', 'caller', 'deb'], ['gary', 'terry', 'rookie+rookie', 'dale', 'tracker', 'kyles', 'rookie', 'deb'], ['gary+rookie', 'chad', 'caller', 'tracker', 'dale', 'kyles', 'rookie+rookie', 'terry', 'deb']],
  [['tracker', 'terry', 'rookie+rookie', 'gary'], ['tracker', 'terry', 'rookie+rookie', 'dale', 'gary'], ['tracker', 'terry', 'gary+rookie', 'dale', 'rookie+rookie']],
  [['poacher', 'gary', 'ranger'], ['poacher', 'rookie+rookie', 'ranger', 'poacher'], ['poacher', 'ranger', 'tracker', 'rookie+rookie', 'poacher']],
  [['camper+camper', 'camper', 'chad', 'camper+camper', 'ranger'], ['camper+camper', 'camper+camper', 'chad', 'ranger', 'gary+camper'], ['camper+camper+camper', 'camper+camper', 'chad', 'ranger+ranger', 'dale']],
];
/** How a bowling league stands: [row, column] for the second pin on. */
const PINS = [[1, -0.5], [1, 0.5], [2, -1], [2, 0], [2, 1], [3, -1.5], [3, -0.5], [3, 0.5], [3, 1.5]];
/** Relatives have the face and the trousers of the original. Jacket, hat and beard are their own. */
const LOOKS = {
  'No-Beer Terry': { jacket: 0x3d5063, hat: 'cap', hatColor: 0xd8d2c2, beard: 'none' }, 'Three-Beer Terry': { jacket: 0x6a4a2e, hat: 'boonie', hatColor: 0x6a5a3e, beard: 'grey' }, 'Half-Beer Terry': { jacket: 0x5b5348, hat: 'none', beard: 'stubble' },
  'Little Dale': { jacket: 0x2f4058, hat: 'backcap', hatColor: 0x2f4058, beard: 'stubble' }, 'Dale Senior': { jacket: 0x4a4a35, plaid: false, hat: 'boonie', hatColor: 0x4a4a35, beard: 'grey' }, 'Medium Dale': { jacket: 0x2f4a3a, hat: 'beanie', hatColor: 0xc98a2f },
  'Cousin Rick': { jacket: 0x3f4a3a, hat: 'cap', hatColor: 0x7a2f22, beard: 'stubble' }, 'Nephew Rick': { jacket: 0x39414f, hat: 'beanie', hatColor: 0xb5432f, beard: 'none', hair: 0x4a2f1c }, 'Grandpa Rick': { jacket: 0x7a2f22, plaid: true, hat: 'cap', hatColor: 0x5b4a33 },
  'Not Pete': { jacket: 0x8a8478, hat: 'cap', hatColor: 0xd8d2c2, beard: 'moustache', beardColor: 0x16100c },
  'New Pam': { jacket: 0x55613c, hat: 'cap', hatColor: 0x55613c, hair: 0xa87a3e }, 'Night Pam': { jacket: 0x2f3b4a, hat: 'beanie', hatColor: 0x232427 }, 'Officer Pamela': { jacket: 0x4b3d2b, hatColor: 0x2b2a2a, shades: true },
};
/** They are found on the campground. */
const CAMPS = ['camper', 'influencer'];
const pickList = (s, y) => { const L = LISTS[s]; return L[Math.min(y - 1, L.length - 1)]; };
/** The first autumn of every bull after your first one: they have heard about you. */
const ANOTHER = [['gary', 'tracker', 'rookie+rookie', 'terry', 'caller', 'rookie', 'dale'], ['gary', 'rookie', 'chad', 'rookie+rookie', 'tracker', 'caller', 'dale'], ['gary', 'terry', 'rookie+rookie', 'kyles', 'tracker', 'deb']];

export function createDirector(G) {
  const E = G.events, P = G.player, pr = G.progression, R = G.rng;
  const view = createViewfinder(G), D = { day: null, heat: 0, quiet: 0, calm: 0, events: [] }; const scrap = { hunters: 0, fights: 0, cows: 0, calves: 0, best: 0 }; const st = () => D.day?.stats || scrap; let nextEvent = 20, hintT = 0, backupT = 0, spawnT = 0, noiseT = 0;

  // ---------- helpers ----------
  const clearSpot = (x, z, tries = 30, rad = 25, ok = () => true) => { for (let i = 0; i < tries; i++) { const a = R.range(0, 6.283), r = Math.sqrt(R.next()) * rad, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (Math.hypot(X, Z) < 440 && G.terrain.waterDepthAt(X, Z) <= 0 && G.terrain.slopeAt(X, Z) < 0.7 && !G.colliders.query(X, Z, 1).length && ok(X, Z)) return { x: X, z: Z }; } return { x, z }; };
  D.clearSpot = clearSpot;
  /** Somewhere to stand: no branches in your face, and a clear view of `at`. */
  D.wakeSpot = (x, z, rad = 30, at = LAKE) => { let best = null; for (let i = 0; i < 16; i++) { const p = clearSpot(x, z, 12, rad), y = G.terrain.heightAt(p.x, p.z) + 2, d = Math.hypot(at.x - p.x, at.z - p.z) || 1, ux = (at.x - p.x) / d, uz = (at.z - p.z) / d; const s = -G.colliders.query(p.x, p.z, 4.5).length - 1.5 * view.leaves(p.x, y, p.z, p.x + ux * 24, y, p.z + uz * 24) - (view.clear(p.x, y, p.z, p.x + ux * 40, y + 1, p.z + uz * 40) ? 0 : 2); if (!best || s > best.s) best = { ...p, s }; if (s >= 0) break; } return best; };
  /** Where the day begins: by the lake at first, in summer within sight of the tents, from the second year anywhere pretty that you own. */
  D.dawn = () => {
    const run = G.run, camp = PLACES.camp, tents = run.daily ? CAMPS.includes(HUNTERS[G.daily.twist(run.daily).list[0].split('+')[0]].type) : run.season === 3, own = tents || run.daily || run.year < 2 ? [] : run.owned.filter((t) => [0, 1, 2, 4, 5, 6].includes(t)), t = own.length ? R.pick(own) : 0;
    const at = tents ? camp : LAKE, p = tents ? D.wakeSpot(camp.x - 30, camp.z - 84, 16, camp) : t ? D.wakeSpot(TERRITORIES[t].x, TERRITORIES[t].z, 34) : D.wakeSpot(-60 + (run.season % 2) * 60, -118); return { x: p.x, z: p.z, yaw: yawTo(p.x, p.z, at.x, at.z) };
  };
  /** A dry point `min..max` metres from the player, preferring directions behind them. */
  D.around = (min, max, behind = 0.4) => { for (let i = 0; i < 40; i++) { const a = P.yaw + Math.PI * (R.chance(behind) ? 1 : 0) + R.range(-1.5, 1.5), r = R.range(min, max), x = P.pos.x - Math.sin(a) * r, z = P.pos.z - Math.cos(a) * r; if (Math.hypot(x, z) < 430 && G.terrain.waterDepthAt(x, z) <= 0 && G.terrain.slopeAt(x, z) < 0.6 && (i > 26 || G.sight(P.eye, { x, y: G.terrain.heightAt(x, z) + 1.4, z }) < 0.4)) return clearSpot(x, z, 10, 6); } return clearSpot(0, -120, 30, 60); };
  const hunters = () => G.ai.hunters.list.filter((h) => h.alive);
  /** In front of you and minding their own business: in the open, as the first thing you see today, or hidden, where nobody sees them turn up. */
  D.ahead = (min = 50, max = 72, hidden = false) => { for (let i = 0; i < 40; i++) { const a = P.yaw + R.range(-0.7, 0.7) * (hidden ? 1.6 : 1), r = R.range(min, max), x = P.pos.x + fwdX(a) * r, z = P.pos.z + fwdZ(a) * r; if (Math.hypot(x, z) > 430 || G.terrain.waterDepthAt(x, z) > 0 || G.terrain.slopeAt(x, z) > 0.5 || G.colliders.query(x, z, 1.5).length) continue; const seen = G.sight(P.eye, { x, y: G.terrain.heightAt(x, z) + 1.4, z }); if (hidden ? seen < 0.2 : seen > (i > 25 ? 0.3 : 0.6)) return { x, z }; } return null; };
  /** You have your hands full: nobody turns up, nothing is announced, and the day does not end in the middle of it. */
  const busy = () => (G.family && !G.family.free()) || P.locked || P.charging || P.winding || !!G.hud.fight || !!G.hud.court || G.salt?.stuck || G.combat.launches.some((r) => !r.done && r.t < 9);

  /** Somewhere on the campground, but nobody appears out of thin air next to you: if you stand in the middle of it they come back from a walk. */
  const pitch = () => { for (let i = 0; i < 16; i++) { const p = clearSpot(PLACES.camp.x, PLACES.camp.z, 30, 34), d = dist2(p.x, p.z, P.pos.x, P.pos.z); if (d > 90 || (d > 38 && G.sight(P.eye, { x: p.x, y: G.terrain.heightAt(p.x, p.z) + 1.4, z: p.z }) < 0.4)) return p; } return D.around(75, 120, 0.7); };

  /** The longer you are around, the bigger the things they bring. What a hit costs, for everything that can hurt you. */
  D.grit = () => Math.min(2, 1 + 0.03 * (pr.level - 1) + 0.02 * ((G.run?.year || 1) - 1));

  // ---------- spawning people ----------
  /** The one who got his father. Weekend hunters and people with relatives also have to have the right name. */
  const isKiller = (def, name) => { const k = G.run.killer; return !!k && k.id === def.id && (k.name === name || !(def.generic || FAMILY[def.id])); };
  /** Everything about one visitor: a stranger's personality, a relative's own clothes, and no bullets on the day the shop was closed. */
  const card = (entry) => { let c = entry.def || person(entry); if (LOOKS[entry.name] && !entry.def) c.outfit = { ...HUNTERS[entry.id].outfit, ...LOOKS[entry.name] }; if (D.day?.twist?.armed === false && c.weapon !== 'none') c = { ...c, weapon: 'none' }; return c; };
  D.spawnHunter = (entry, at) => {
    const def = card(entry), first = !at && entry.ahead; let o = {}, spot = at || first;
    if (!spot) {
      if (def.type === 'stand') { const c = STANDS.filter((s) => { const d = dist2(s.x, s.z, P.pos.x, P.pos.z); return d > 70 && d < 300 && !hunters().some((h) => dist2(h.pos.x, h.pos.z, s.x, s.z) < 20); }).sort((a, b) => dist2(a.x, a.z, P.pos.x, P.pos.z) - dist2(b.x, b.z, P.pos.x, P.pos.z)); const s = c[Math.min(c.length - 1, R.int(0, 1))]; if (s) { spot = { x: s.x, z: s.z }; o.stand = s; } }
      else if (def.type === 'caller' || def.type === 'costume') spot = D.around(130, 210, 0.3); else if (CAMPS.includes(def.type)) spot = pitch();
      else if (def.type === 'sniper') spot = D.around(150, 210, 0.7); else { const c = PULLOFFS.map((p) => ({ p, d: dist2(p.x, p.z, P.pos.x, P.pos.z) })).filter((q) => q.d > 90 && Math.hypot(q.p.x, q.p.z) < 440).sort((a, b) => a.d - b.d); spot = c[0] && c[0].d < 190 ? clearSpot(c[0].p.x, c[0].p.z, 20, 14) : D.around(105, 150, 0.55); }
      spot ??= D.around(110, 160, 0.55);
    }
    const back = entry.def ? 0 : (def.generic ? G.run.memo?.flown?.[entry.name] : G.run.roster[entry.id]?.launched) || 0; if (entry.id === 'gary') o.injuries = GARY_ARC[Math.min(back, GARY_ARC.length - 1)];
    const h = G.ai.hunters.spawn(def, { ...o, ...spot, yaw: first ? P.yaw + R.range(-1.4, 1.4) : yawTo(spot.x, spot.z, P.pos.x, P.pos.z), name: entry.name, returning: back, activity: entry.activity, squad: entry.squad ?? 0, avenge: isKiller(def, entry.name) && !G.run.avenged });
    h.entry = entry; entry.actor = h; entry.status = 'here'; if (first) D.day.early.push(h); if (back && def.barks.back?.length) setTimeout2(2.5, () => h.alive && dist2(h.pos.x, h.pos.z, P.pos.x, P.pos.z) < 75 && G.say(h, R.pick(def.barks.back))); E.emit('hunter:arrive', { hunter: h, returning: back }); return h;
  };
  /** Not on the list: help that was called in, or somebody who got lost. */
  const stranger = (id, squad) => { const here = [...D.day.list, ...hunters()].map((q) => q.name), kin = FAMILY[id] && R.pick([...FAMILY[id].filter((q) => !here.includes(q.name)), FAMILY[id][0]].slice(0, 3)); return { id, name: kin?.name || R.pick(EXTRA_NAMES.filter((n) => !here.includes(n))), title: kin?.title, extra: true, status: 'waiting', squad }; };
  const timers = []; const setTimeout2 = (t, fn) => timers.push({ t, fn }); D.later = setTimeout2;

  // ---------- starting a day ----------
  /** The first of the day stands somewhere in front of you. Decided before anybody can touch the mouse, so that a daily hunt opens the same way for everybody. */
  const meetFirst = (e) => { const green = D.day.green; if (green || ![...CAMPS, 'stand'].includes(e.type)) e.ahead = (green && D.ahead(28, 44)) || D.ahead() || D.around(55, 90, 0); };
  D.startDay = ({ coldOpen = false } = {}) => {
    const run = G.run, s = run.season, y = run.year, tw = run.daily ? G.daily.twist(run.daily) : null, [h0, h1, len] = tw?.hours || (coldOpen ? FIRST : DAYS[s]); D.heat = 0; timers.length = 0; spawnT = 0; nextEvent = coldOpen ? 55 : 34; hintT = backupT = 0; noiseT = 12; D.calm = 0; G.combat.reset(); G.fx.clear(); P.panUsed = false; P.effects = {};
    const used = {}; const extra = clamp(y - 3, 0, s === 1 || s === 2 ? 1 : 3); const groups = (tw?.list || (s === 0 && y === 1 && G.save.data.records.days ? R.pick(ANOTHER) : pickList(s, y))).slice(); for (let i = 0; i < extra; i++) groups.splice(1, 0, R.pick(['rookie', 'tracker', 'dale', 'terry']));
    const foe = !run.daily && !run.avenged && run.killer?.id; if (foe && !groups.some((g) => g.split('+').includes(foe))) groups.splice(1, 0, foe); // whoever has his father on the wall is there every day, until that is settled
    const ids = groups.flatMap((g, i) => g.split('+').map((id, j, all) => ({ id, group: i, squad: all.length > 1 ? i + 1 : 0 })));
    const list = ids.map(({ id, group, squad }, i) => { const d = HUNTERS[id]; let name = d.name; if (d.generic) { const pool = EXTRA_NAMES.filter((n) => !used[n]); name = R.pick(pool); used[name] = 1; } const last = i === ids.length - 1 && !squad; return { id, name, type: d.type, title: d.title, status: 'waiting', boss: last && s === 0, squad, first: i === 0, at: last && s === 0 ? len * 0.62 : (len * 0.55 * group) / groups.length }; });
    D.day = { season: s, year: y, t: 0, len, h0, h1, early: [], green: !coldOpen && !G.save.data.seen.did?.launch, twist: tw, crowd: tw?.crowd || 0, list, objectives: [], over: false, calls: 0, had: {}, gooseAt: G.run.goose?.ally ? 0.03 : s === 1 ? 9 : y === 1 && s === 0 || R.chance(s === 2 ? 1 : 0.75) ? R.range(0.36, 0.62) : 9, stats: { hunters: 0, best: 0, bestName: '', bestLanding: '', perfect: 0, eaten: 0, kg0: P.mass, fights: 0, cows: 0, calves: 0, hitsTaken: 0, shots: 0, bonks: 0, smashed: 0, deflects: 0, stills: 0, bowls: 0, maxCombo: 0, events: [] } };
    const look = tw?.look ?? s; G.env.tod = h0; G.env.season = look; E.emit('season', { season: look, year: y, instant: true }); applySeason(s); if (tw) G.daily.apply(tw, D.day);
    D.day.objectives = makeObjectives(s, y); spawnRivals(); spawnFamily(); for (let i = 0; i < (tw?.cows || 0); i++) { const p = clearSpot(P.pos.x, P.pos.z, 40, 120, (x, z) => dist2(x, z, P.pos.x, P.pos.z) > 40); G.ai.moose.spawnCow(D.makeCow(), p.x, p.z); } if (!coldOpen) meetFirst(list[0]); E.emit('day:start', { season: s, year: y, list, objectives: D.day.objectives, coldOpen }); if (tw) G.daily.dress(tw, list); return D.day; // the narrator has given the strangers a life by now, the twist has the last word
  };
  function applySeason(s) {
    const a = P.antlers, run = G.run, prime = clamp(0.72 + run.year * 0.1 + run.fed * 0.25, 0.5, 1.6) * (run.genes?.includes('rack') ? 1.15 : 1);
    if (s === 0) { a.size = prime; a.velvet = 0; a.left = a.right = true; a.points = Math.round(6 + prime * 9 + Math.min(8, run.year)); if (P.mods.half) a.right = false; } else if (s === 1) { a.velvet = 0; } else if (s === 2) { a.size = 0.08; a.velvet = 1; a.left = true; a.right = !P.mods.half; } else { a.size = Math.max(a.size, clamp(0.45 + run.fed * 0.3, 0.4, 1.2)); a.velvet = 1; }
    pr.syncAntlers();
  }
  const objective = (o) => ({ done: false, n: 0, need: 1, xp: 40, ...o });
  function makeObjectives(s, y) {
    const people = D.day.list.length, far = 20 + 10 * Math.min(y, 5); const main = [objective({ id: 'list', text: 'Get them before they get you', need: people, xp: 90, main: true }), objective({ id: 'winter', text: 'Eat enough to survive the winter', need: 6, xp: 80, main: true }), objective({ id: 'regrow', text: 'Eat to regrow your antlers', need: 7, xp: 80, main: true }), objective({ id: 'list', text: 'Ruin everyone\'s vacation', need: people, xp: 90, main: true })][s];
    const pool = [objective({ id: 'far', text: `Launch somebody ${far} m`, need: far, unit: 'm', best: true }), objective({ id: 'toss', text: 'Land 2 perfect antler tosses', need: 2 }), objective({ id: 'sneak', text: 'Hit someone who never saw you coming' }), objective({ id: 'wallow', text: 'Roll in a mud wallow' }), objective({ id: 'eat', text: 'Eat 5 plants', need: 5 })]; if (D.day.list.some((e) => e.squad)) pool.push(objective({ id: 'bowl', text: 'Knock over a hunter with a hunter' }));
    if (G.run.owned.length < 8) pool.push(objective({ id: 'claim', text: 'Win a rival\'s territory', xp: 80 })); if (G.run.cows.length < 4) pool.push(objective({ id: 'cow', text: 'Find a cow who can stand you', xp: 80 })); if (s === 3) pool.push(objective({ id: 'smash', text: 'Smash 6 pieces of camping gear', need: 6 }));
    if (s === 1) pool.push(objective({ id: 'salt', text: 'Lick the salt off 2 parked cars', need: 2, xp: 60 }));
    const old = G.run.goals || [], bag = R.shuffle(pool.filter((o) => !(s === 2 && (o.id === 'toss' || o.id === 'eat')) && !(s === 1 && o.id === 'eat'))).sort((a, b) => old.includes(a.id) - old.includes(b.id));
    let two = bag.slice(0, 2); if (y === 1 && s === 0) two = [pool.find((o) => o.id === 'cow'), pool.find((o) => o.id === 'claim')];
    if (G.run.daily) { pool.push(objective({ id: 'smash', text: 'Smash 6 pieces of camping gear', need: 6 })); const want = D.day.twist?.goals || []; two = [...want.map((id) => pool.find((o) => o.id === id)).filter(Boolean), ...bag.filter((o) => !want.includes(o.id) && !['claim', 'cow', 'smash'].includes(o.id))].slice(0, 2); } return [main, ...two];
  }
  D.progress = (id, n = 1, best = false) => { if (!D.day) return; for (const o of D.day.objectives) if (o.id === id && !o.done) { o.n = o.best || best ? Math.max(o.n, n) : o.n + n; if (o.n >= o.need) { o.done = true; o.n = o.need; pr.addXP(o.xp, 'Objective'); E.emit('objective', { o }); if (D.day.objectives.every((q) => q.done)) { D.day.perfect = true; pr.picks++; pr.bonus = 1; E.emit('day:perfect'); } } } };

  // ---------- moose life ----------
  function spawnRivals() { for (const r of RIVALS) { if (!r || G.run.owned.includes(r.t)) continue; const t = TERRITORIES[r.t], p = clearSpot(t.x, t.z, 40, 34); const lv = r.level + Math.floor((G.run.year - 1) * 0.7) + (G.run.rivalBoost?.[r.t] || 0); const c = D.day.season; G.ai.moose.spawnRival({ ...r, level: lv, mass: r.mass + (lv - r.level) * 25, size: c === 2 ? 0.1 : r.size }, p.x, p.z); } }
  function spawnFamily() { const run = G.run; for (const c of run.cows) { const p = clearSpot(P.pos.x + R.range(-14, 14), P.pos.z + R.range(-14, 14), 20, 10); const a = G.ai.moose.spawnCow(c, p.x, p.z); a.follow = true; a.family = true; } for (const c of run.calves) { const p = clearSpot(P.pos.x, P.pos.z, 20, 9); const a = G.ai.moose.spawnCalf({ ...c, scale: lerp(0.75, 1.35, clamp(c.age / 4)) }, p.x, p.z); a.family = true; } }
  D.makeCow = () => { const used = [...G.run.cows, ...G.actors].map((c) => c.name), name = R.pick(COW_NAMES.filter((n) => !used.includes(n))), gene = R.pick(GENES); return { id: 'cow' + R.int(1, 1e6), name, gene: gene.id, scent: ['Pondweed.', 'Good judgement, until now.', 'Good genes: ' + gene.name + '.'] }; };
  D.makeCalf = (cow) => { const used = G.run.calves.map((c) => c.name); const mine = G.run.genes || []; const g = []; if (cow?.gene) g.push(cow.gene); if (mine.length && R.chance(0.7)) g.push(R.pick(mine)); if (R.chance(0.14)) g.push(R.pick(MUTATIONS).id); return { id: 'calf' + R.int(1, 1e6), name: R.pick(CALF_NAMES.filter((n) => !used.includes(n))), mother: cow?.name || 'Unknown', genes: [...new Set(g)].slice(0, 2), age: 0 }; };
  D.birth = () => { const run = G.run; for (const c of run.cows) if (c.pregnant) { c.pregnant = false; const n = R.chance(c.love > 0.9 ? 0.6 : 0.3) ? 2 : 1; for (let i = 0; i < n; i++) { const k = D.makeCalf(c); run.calves.push(k); const at = G.actors.find((a) => a.cow === c); const p = at ? at.pos : P.pos; const a = G.ai.moose.spawnCalf({ ...k, scale: 0.75 }, p.x + R.range(-2, 2), p.z + R.range(-2, 2)); a.family = true; st().calves++; E.emit('family:born', { calf: k, cow: c, actor: a }); } } };

  // ---------- events ----------
  /** most: times a day. A bear is an event, three bears are a queue. */
  const EV = [
    { id: 'cowcall', w: 5, most: 2, ok: () => G.run.cows.length < 4 && !G.actors.some((a) => a.kind === 'cow' && !a.follow), run() { const p = D.around(70, 120, 0.3); const a = G.ai.moose.spawnCow(D.makeCow(), p.x, p.z); E.emit('cow:call', { x: p.x, z: p.z, real: true, actor: a }); } },
    { id: 'wolves', w: 4, most: 2, ok: () => (D.day.season === 1 || G.env.night > 0.6) && !G.actors.some((a) => a.kind === 'wolf'), run() { const p = D.around(80, 130, 0.8); const t = G.actors.find((a) => a.kind === 'calf') || P; G.ai.predators.spawnWolves(2 + Math.min(4, G.run.year), p.x, p.z, t); E.emit('wolves', p); } },
    { id: 'bear', w: 3, most: 1, ok: () => (D.day.season === 2 || D.day.season === 3) && !G.actors.some((a) => a.kind === 'bear'), run() { const p = D.around(90, 150, 0.6); const t = G.actors.find((a) => a.kind === 'calf') || P; G.ai.predators.spawnBear(p.x, p.z, t); E.emit('bear', p); } },
  ], possible = () => EV.filter((e) => e.ok() && (D.day.had[e.id] || 0) < (e.most || 9));
  E.on('hunter:down', ({ hunter: h, hit }) => { const e = h.entry; if (e) { e.status = 'launched'; const r = (G.run.roster[e.id] ??= { launched: 0 }); r.launched++; if (D.day?.list.includes(e)) D.progress('list'); } st().hunters++; G.run.stats.hunters++; D.heat = Math.min(5, D.heat + (h.def.weapon === 'none' ? 0.35 : 0.8)); if (hit.by === P) { if (h.unaware || hit.sneaky) { pr.addXP(15, 'Ambush'); D.progress('sneak'); } if (isKiller(h.def, h.name) && !G.run.avenged) { G.run.avenged = true; pr.addXP(150, 'Avenged ' + G.run.killer.father); E.emit('avenged', { hunter: h }); } } if (e && D.day && D.day.list.every((q) => q.status === 'launched')) { D.day.cleared = true; pr.addXP(60, 'Valley cleared'); E.emit('list:clear'); } });
  E.on('launch:end', (r) => { if (r.by !== P || !D.day) return; const d = r.dist, st = D.day.stats; if (r.actor.entry) r.actor.entry.flight = { m: d, at: r.landing || 'ground' }; if (r.actor.kind === 'bull') { pr.addXP(40 + d * 0.6, `${r.name}, ${d.toFixed(1)} m`, r); G.save.record('bull', d, { bullName: r.name }); return; } if (r.actor.kind === 'goose') { pr.addXP(40 + d * 0.6, `Goose, ${d.toFixed(1)} m`, r); G.save.record('goose', d); return; } pr.addXP(r.actor.def?.xp ?? 20, r.name, r); pr.addXP(d * 0.6, d.toFixed(1) + ' m'); if (r.combo > 1) pr.addXP(8 * (r.combo - 1), 'Combo x' + r.combo); if (G.challenge && !G.challenge.beaten && d > G.challenge.dist) { G.challenge.beaten = true; G.save.record('dares', (G.save.data.records.dares || 0) + 1); pr.addXP(100, 'Beat ' + G.challenge.name); E.emit('challenge:beaten', { challenge: G.challenge, d }); } D.progress('far', d, true); if (r.perfect) { st.perfect++; D.progress('toss'); } if (r.bowled) { st.bowls += r.bowled; D.progress('bowl', r.bowled); pr.addXP(20 * r.bowled, 'Bowling'); } if (d > st.best) { st.best = d; st.bestName = r.name; st.bestLanding = r.landing; } if (d > G.run.stats.best) { G.run.stats.best = d; G.run.stats.bestName = r.name; } if (!D.day.twist?.easy && G.save.record('launch', d, { launchName: r.name })) E.emit('record', { d, r }); if (r.combo) st.maxCombo = Math.max(st.maxCombo, r.combo); });
  E.on('fight:win', ({ rival }) => { const t = rival.rival?.t; st().fights++; G.run.stats.fights++; pr.addXP(50 + 18 * (rival.rival?.level || 1), 'Beat ' + (rival.name || 'a rival')); if (t && !G.run.owned.includes(t)) { G.run.owned.push(t); G.save.record('territories', G.run.owned.length); pr.recompute(); D.progress('claim'); E.emit('territory:claim', { t, territory: TERRITORIES[t], from: rival.name }); } });
  E.on('family:join', ({ cow, love = 0.6 }) => { const c = cow.cow || cow; if (!G.run.cows.includes(c)) { c.love = love; c.pregnant = (D.day?.season ?? 0) === 0; G.run.cows.push(c); } cow.family = true; st().cows++; pr.addXP(60, c.name + ' joined you'); D.progress('cow'); });
  /** One cow has told another. Whoever has found out what they are for does not wait long for the second. */
  E.on('family:join', () => { const d = D.day, e = EV[0]; if (!d || G.run.cows.length !== 1 || G.run.daily) return; const call = () => { if (D.day !== d || d.over || d.had.cowcall || !e.ok()) return; if (busy() || D.hold) return D.later(5, call); d.had.cowcall = 1; e.run(); }; D.later(130, call); });
  E.on('family:lost', ({ calf, cow }) => { if (calf) G.run.calves = G.run.calves.filter((c) => c.id !== calf.id); if (cow) G.run.cows = G.run.cows.filter((c) => c.id !== cow.id); pr.recompute(); });
  E.on('eat', ({ kind, amount }) => { const run = G.run; if (!D.day) return; D.day.stats.eaten += amount; P.mass = Math.min(720, P.mass + 4.5 * amount); P.heal(16 * amount * P.mods.heal); if (kind === 'apple') P.effects.drunk = Math.min(40, (P.effects.drunk || 0) + 14); if (kind === 'mushroom') P.effects.trippy = 26; if (D.day.season >= 2) { run.fed = Math.min(1, run.fed + 0.05 * amount); P.antlers.size = Math.min(1.25, P.antlers.size + 0.075 * amount * (D.day.season === 2 ? 1 : 0.5)); P.antlers.points = Math.round(3 + P.antlers.size * 9); pr.syncAntlers(); D.progress('regrow', amount); } D.progress('winter', amount); D.progress('eat', amount); pr.addXP(5 * amount, 'Snack'); });
  E.on('wallow', () => { pr.temp.musk = { v: 18, add: {} }; pr.recompute(); D.progress('wallow'); pr.addXP(20, 'Cologne'); G.narrate(N.wallow[0]); });
  E.on('prop:smash', ({ xp = 6, name, by }) => { if (!D.day || by) return; D.day.stats.smashed++; D.progress('smash'); pr.addXP(xp, name || 'Property damage'); D.heat = Math.min(5, D.heat + 0.12); });
  E.on('player:hurt', () => { if (D.day) D.day.stats.hitsTaken++; }); E.on('bullet:fire', () => { if (D.day) D.day.stats.shots++; }); E.on('bullet:deflect', () => { if (D.day) { D.day.stats.deflects++; pr.addXP(12, 'Deflected'); } }); E.on('player:bonk', () => { if (D.day) D.day.stats.bonks++; });

  // ---------- the row of squares people paste into group chats ----------
  const LANDED = [[/tree/, '🌲'], [/water|lake|dock/, '💧'], [/potty|toilet|outhouse/, '🚽'], [/tent|dome|canopy/i, '⛺'], [/roof|cabin|building/, '🏠'], [/vehicle|truck|van|trailer|suv/i, '🚙'], [/wallow|mud/, '🟤']];
  /** One symbol per person on today's list, in the order they were listed: where they ended up, or how far they got, or black for the ones who got away. */
  D.grid = (list = D.day?.list || []) => list.map((e) => { const f = e.flight; if (!f) return e.status === 'launched' ? '🟨' : '⬛'; const l = LANDED.find(([re]) => re.test(String(f.at))); return l ? l[1] : f.m >= 60 ? '🟪' : f.m >= 40 ? '🟥' : f.m >= 20 ? '🟧' : '🟨'; }).join('');

  // ---------- junk on your rack ----------
  /** Something came off them and stayed on you. */
  D.snag = (id) => { const it = LOOT.find((l) => l.id === id); if (!it) return; pr.addLoot(id); };
  E.on('player:hit', ({ target: a, kind, rec }) => { if (a.kind !== 'hunter' || !rec || kind === 'kick' || kind === 'trample') return; const id = a.def.id; if (id === 'gary' && !pr.loot.includes('cap') && !G.run.capped) { G.run.capped = true; D.later(0.12, () => D.snag('cap')); return; } const pool = LOOT.filter((l) => l.from?.includes(id) && !pr.loot.includes(l.id)); const dry = (D.dry = (D.dry || 0) + 1); if (pool.length && R.chance(0.2 + dry * 0.13)) { D.dry = 0; const w = { common: 5, rare: 2, legendary: 0.5 }; const it = R.weighted(pool, (l) => w[l.rarity]); D.later(0.12, () => D.snag(it.id)); } });
  E.on('prop:smash', ({ loot }) => { if (loot) D.later(0.05, () => D.snag(loot)); });
  E.on('tree:ram', () => { if (G.run && !pr.loot.includes('nest') && R.chance(0.09)) D.later(0.5, () => D.snag('nest')); });

  // ---------- tick ----------
  D.update = (dt) => {
    const d = D.day; if (!d || d.over) return; if (!G.hud.fight) d.t += dt; const k = clamp(d.t / d.len); G.env.tod = lerp(d.h0, d.h1, k) % 24; for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
    // you see the first one before they see you. Somebody who has never launched anybody gets all the time he needs for it, and nobody else comes
    if (d.green && (d.t > 60 || G.save.data.seen.did?.launch)) d.green = false; d.early = d.early.filter((h) => h.alive && (d.green || (d.t < 11 && h.dist > 22))); for (const h of d.early) h.detect = 0;
    // people arrive, friends together
    spawnT -= dt; const alive = hunters(), cap = 2 + d.crowd + (d.year > 1 || k > 0.2 ? 1 : 0) + (d.season === 3 ? 4 : 0) + Math.floor(D.heat / 2.5); if (spawnT <= 0 && k < 1 && !D.hold && !busy()) { spawnT = 1; const next = d.list.find((e) => e.status === 'waiting' && d.t >= e.at); if (next && alive.length < cap && !(d.green && alive.length)) { const h = D.spawnHunter(next); spawnT = 5; if (next.squad) { bring(h, d.list.filter((e) => e.squad === next.squad && e.status === 'waiting'), d.twist?.pins); if (next.first) d.early = hunters().filter((q) => q.entry?.squad === next.squad); } if (next.boss) E.emit('boss', { hunter: h, entry: next }); } }
    pace(dt, d, k, alive);
    // they compare notes about where you are
    hintT -= dt; if (hintT <= 0) { hintT = 9; for (const h of alive) { const j = h.def.type === 'tracker' ? 10 : lerp(75, 28, D.heat / 5); G.ai.hunters.hint(h, P.pos.x + R.range(-j, j), P.pos.z + R.range(-j, j)); } }
    // backup when it gets loud, but not all day long: whoever would come has come
    if (D.heat >= 2.2 && d.season !== 1 && d.calls < (d.twist ? 2 : 1 + Math.min(4, d.year))) { backupT += dt; if (backupT > 34 - D.heat * 4 && alive.length < cap + 1 && k < 1 && !busy()) { backupT = 0; d.calls++; const n = D.heat > 3.6 ? 2 : 1; for (let i = 0; i < n; i++) D.spawnHunter(stranger(d.season === 3 ? 'ranger' : 'rookie', 9)); E.emit('backup', { n }); } }
    const seen = alive.some((h) => h.detect > 0.4); D.quiet = seen ? 0 : D.quiet + dt; D.heat = Math.max(0, D.heat - dt * (D.quiet > 8 ? 0.035 : 0.006));
    // world events
    nextEvent -= dt; if (nextEvent <= 0 && k < 1 && !D.hold && !busy()) { nextEvent = R.range(26, 46); const pool = possible(); if (pool.length) { const e = R.weighted(pool); d.had[e.id] = (d.had[e.id] || 0) + 1; e.run(); } }
    if (k > d.gooseAt && !D.hold && !P.locked && D.quiet > 5 && !G.hud.fight && !G.actors.some((a) => a.kind === 'wolf' || a.kind === 'bear')) { d.gooseAt = 9; G.ai.goose.arrive(); }
    if (d.season === 2 && !d.born && d.t > 14 && G.run.cows.some((c) => c.pregnant)) { d.born = true; D.birth(); }
    if (d.season === 1 && !d.shed && k > 0.5 && P.antlers.size > 0.3 && !G.hud.fight) shed(d);
    if (d.season === 1 && d.shed && k > 0.94 && !G.hud.fight && (P.antlers.left || P.antlers.right)) { P.antlers.left = P.antlers.right = false; pr.syncAntlers(); E.emit('antler:shed', { side: 0, last: true }); }
    if (k > 0.8 && !d.duskSaid) { d.duskSaid = true; E.emit('day:dusk'); }
    if (k >= 1 && (!busy() || d.t > d.len + 40)) D.finish();
  };
  /** Everybody who came with this one. */
  function bring(h, rest, pins) {
    rest.forEach((e, i) => { const [row, col] = (pins && PINS[i]) || [0, 0], back = row * 1.05, side = col * 1.2; if (!row) return void D.spawnHunter(e, clearSpot(h.pos.x + R.range(-3, 3), h.pos.z + R.range(-3, 3), 12, 3)); const q = D.spawnHunter(e, { x: h.pos.x - fwdX(h.yaw) * back - fwdZ(h.yaw) * side, z: h.pos.z - fwdZ(h.yaw) * back + fwdX(h.yaw) * side }); q.yaw = h.yaw; q.pin = { back, side }; });
  }
  /** Pacing. The valley never stays quiet for more than about twenty seconds: somebody sneezes, somebody arrives, something happens. */
  function pace(dt, d, k, alive) {
    D.calm += dt; noiseT -= dt; if (D.hold || P.locked) { D.calm = 0; return; } let close = 1e9, far = null; for (const h of alive) { const q = dist2(h.pos.x, h.pos.z, P.pos.x, P.pos.z); if (q < close) { close = q; far = h; } } if (close < 45) D.calm = Math.min(D.calm, 6);
    if (far && close > 50 && D.calm > 9 && noiseT <= 0) { noiseT = 13; const pool = NOISES[far.def.type], j = Math.min(14, close * 0.12); E.emit('noise', { x: far.pos.x + R.range(-j, j), z: far.pos.z + R.range(-j, j), hunter: far, label: R.pick(pool && R.chance(0.7) ? pool : NOISES.any) }); }
    if (D.calm < 19) return; D.calm = 7; const next = d.list.find((e) => e.status === 'waiting' && !e.boss), boss = d.list.find((e) => e.status === 'waiting' && e.boss);
    if (next) next.at = d.t; else if (boss && k > 0.3 && alive.every((h) => h.unaware)) boss.at = d.t; else if (nextEvent > 3 && possible().length) nextEvent = 3; else if (!alive.length && k < 0.86) D.spawnHunter(stranger(d.season === 3 ? 'camper' : 'rookie'));
  }
  for (const e of ['launch:start', 'rally:touch', 'calf:throw', 'you:flew', 'player:hurt', 'hunter:alert', 'fight:challenge', 'court:start', 'wolves', 'bear', 'goose']) E.on(e, () => { D.calm = 0; });
  /** Late winter: one antler lets go. You will be lopsided for a while. */
  function shed(d) { d.shed = true; const right = R.chance(0.5); P.antlers[right ? 'right' : 'left'] = false; pr.syncAntlers(); P.recoil(0.05, right ? 0.2 : -0.2); P.addShake(0.6, 0.4); E.emit('antler:shed', { side: right ? 1 : -1, last: false }); }
  E.on('player:bonk', () => { const d = D.day; if (d?.season === 1 && !d.shed && !G.hud.fight && d.t / d.len > 0.3 && P.antlers.size > 0.3 && R.chance(0.5)) shed(d); });
  /** What he has not finished: the reason to get up tomorrow. */
  function unfinished(run, s) {
    const out = [], due = run.cows.filter((c) => c.pregnant), left = RIVALS.filter((r) => r && !run.owned.includes(r.t)).sort((a, b) => a.level - b.level), lost = st().events?.filter((e) => e.k === 'rival' && !e.won).pop();
    if (run.killer && !run.avenged) return [`${run.killer.name} is coming back. ${run.killer.father} is still on that wall.`];
    if (s === 2 && due.length) out.push(due.length > 1 ? `${due[0].name} is expecting. So is ${due[1].name}.` : `${due[0].name} is expecting. Nobody has told her how big his ears are.`);
    if (lost) out.push(`${lost.who} won today. He is still standing there, in case anybody asks.`);
    if (left.length === 1) out.push(`${left[0].name} has the last meadow. The town is printing ballots, to be safe.`); else if (left.length < 7 && left.length) out.push(`${left[0].name} still has ${TERRITORIES[left[0].t].name}. It is one of the ${left.length} he does not own.`);
    return out;
  }
  /** A look at the next season for the paper: {season, year, title, text, arriving}. */
  D.preview = () => {
    const run = G.run, s = (run.season + 1) % 4, y = run.year + (s === 0 ? 1 : 0), T = TOMORROW[s], ids = pickList(s, y).flatMap((g) => g.split('+')), known = [...new Set(ids.filter((id) => !HUNTERS[id].generic))].sort((a, b) => (run.roster[a] ? 1 : 0) - (run.roster[b] ? 1 : 0)), names = known.slice(0, 3).map((id) => HUNTERS[id].name + (run.roster[id] ? ' (again)' : '')), rest = ids.length - names.length, own = unfinished(run, s);
    const who = names.length ? [...names, ...(rest > 0 ? [rest === 1 ? 'one more' : `${rest} more`] : [])].join('; ').replace(/; ([^;]*)$/, ' and $1').replace(/; /g, ', ') : `${ids.length} strangers`; return { season: s, year: y, title: T.title, text: own.length && ((run.killer && !run.avenged) || R.chance(0.65)) ? R.pick(own) : R.pick(T.lines), arriving: R.pick(ARRIVING).replace('{who}', who) };
  };
  D.canBed = () => D.day && !D.day.over && !D.hold && (D.day.t / D.day.len > 0.8 || D.day.cleared) && hunters().every((h) => h.detect < 0.4);
  D.finish = () => { if (D.day.over) return; D.day.over = true; E.emit('day:end', { day: D.day }); };
  D.cleanup = () => { G.ai.hunters.clear(); G.ai.moose.clear(); G.ai.predators.clear(); for (const a of G.actors.slice()) G.removeActor(a); timers.length = 0; };
  return D;
}
