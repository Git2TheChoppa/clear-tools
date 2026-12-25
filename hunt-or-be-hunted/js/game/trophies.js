// Badges: watches the days go by and pins one on him whenever something worth bragging about happens. Names and wording are in content/trophies.js.
// A badge is saved the moment it is earned, but announced only when there is room to read it: one at a time, and never during a fight, a dance or a flight.
import { TROPHIES } from '../content/trophies.js';
import { HUNTERS } from '../content/hunters.js';
import { VOICEMAIL } from '../content/banter.js';
import { PLACES, WALLOWS, TERRITORIES } from '../world/layout.js';
import { dist2 } from '../core/math.js';

const BY = Object.fromEntries(TROPHIES.map((t) => [t.id, t])), REGULARS = Object.keys(HUNTERS).filter((id) => !HUNTERS[id].generic), GOODBYE = new Set(VOICEMAIL.map((v) => v[v.length - 1]));
/** Landing (see content/landings.js) -> badge. */
const LANDED = { portaPotty: 'potty', outhouse: 'potty', tree: 'tree', roof: 'roof', archeryTarget: 'target', barbecue: 'grill', picnicTable: 'table', clothesLine: 'laundry', hammock: 'hammock', scarecrow: 'scarecrow', plywoodCow: 'doris', infoBoard: 'board', campgroundSign: 'board' };
const PERSON = { dale: 'dale', kyles: 'kyles', deb: 'deb', ranger: 'pam' }, REGULAR = { caller: 'walt', terry: 'terry' };
/** Badges for doing something this many times, over as many lives as it takes. */
const MANY = { perfect: 20, trample: 5, sneak: 5, lake: 5, walt: 3, terry: 3, clear: 3, deflect: 3, near: 40, wolf: 5, bonk: 25 }, SMELLED = 10, LAND = 3;
const NEAR = 5, IRONRACK = 4, GAP = 12, RUSH = 8, BEAT = 1.8, HEAD = 0.3;        // metres; whose hill it is; seconds between two banners, the same when more are waiting, and between the deed and its banner; seconds a badge may jump ahead per xp

export function create(G) {
  const E = G.events, P = G.player, D = G.director, S = G.save; const pins = new WeakMap(); let day = { flew: {}, born: {}, no: {} }, queue = [], wait = 0, frame = -1, lap = 0;
  /** Counts that outlive the bull. Everything about today is in `day`. */
  const life = () => (S.data.feats ??= {}), up = (o, k, n = 1) => (o[k] = (o[k] || 0) + n), mark = (k, id) => { const o = (life()[k] ??= {}); o[id] = 1; return Object.keys(o).length; }, size = (k) => Object.keys(life()[k] || {}).length;
  const win = (id) => { if (S.data.trophies?.[id] || !BY[id]) return; (S.data.trophies ??= {})[id] = Date.now(); S.flush(); queue.push({ t: BY[id], due: id === 'first' ? -1e9 : G.real - BY[id].xp * HEAD }); queue.sort((a, b) => a.due - b.due); wait = Math.max(wait, BEAT); };
  const count = (id, k = 1) => { if (up(life(), id, k) >= MANY[id]) win(id); };
  const on = (type, fn) => E.on(type, (e) => fn(e || {})), once = (type, id) => E.on(type, () => win(id)), mine = (r) => r?.by === P && r.actor?.kind === 'hunter';

  // ---------- throwing people ----------
  on('launch:start', (r) => {
    if (!mine(r)) return; up(day, 'thrown'); win('first');
    if (r.kind === 'kick') win('kick'); else if (r.kind === 'trample') count('trample'); else if (r.kind === 'bullet') win('own'); else if (r.kind !== 'body' && (P.antlers.size < 0.15 || (!P.antlers.left && !P.antlers.right))) win('bald');
    if (r.sneaky && !D.hold) count('sneak'); if (P.effects.drunk > 0) win('drunk'); if (up(day.flew, r.name) > 2) win('again');
  });
  const landed = (r) => { if (!mine(r) || !r.landing) return; if (LANDED[r.landing]) win(LANDED[r.landing]); if (r.landing !== 'ground' && mark('landed', r.landing) >= 10) win('tour'); if (r.airT >= 4) win('air'); };
  on('launch:land', landed); on('launch:end', (r) => { landed(r); if (r.by === P && r.actor.kind === 'goose' && r.dist >= 60) win('gooseair'); if (!mine(r)) return; if (r.landing === 'water') count('lake'); if (r.dist >= 50) win('d50'); if (r.dist >= 100) win('d100'); if (r.dist >= 200) win('d200'); if (r.body && r.y - r.body.com.y >= 10) win('down'); });
  on('player:toss', ({ recs }) => { if (!recs?.length) return; count('perfect', recs.length); if (up(day, 'toss', recs.length) >= 8) win('perfect4'); });
  on('bowling', ({ rec, target, hit }) => { if (!mine(rec) || hit?.absorb || target?.kind !== 'hunter') return; const n = (pins.get(rec) || 0) + 1; pins.set(rec, n); win('bowl'); if (n >= 2) win('bowl2'); }); on('combo', ({ n }) => { if (n >= 3) win('combo3'); if (n >= 5) win('combo5'); });
  on('hunter:down', ({ hunter: h, hit }) => {
    // the daily hunt brings eight Garys at once, and the later years bring everybody's relatives. Neither counts as the man himself
    if (hit?.by !== P) return; const id = h.def?.id, seen = G.run?.roster || {}, himself = h.name === HUNTERS[id]?.name; if (PERSON[id] && (himself || id === 'kyles')) win(PERSON[id]); if (REGULAR[id] && himself) count(REGULAR[id]);
    if (seen.gary?.launched >= 5 && !G.run.daily) win('gary'); if (REGULARS.every((q) => seen[q]?.launched)) win('all');
  });
  on('say', ({ who, text }) => { if (who?.def?.id === 'gary' && GOODBYE.has(text)) win('phone'); });
  on('list:clear', () => count('clear')); once('avenged', 'avenged'); once('challenge:beaten', 'dare'); on('bullet:deflect', () => count('deflect')); on('bullet:near', () => count('near'));

  // ---------- being a moose ----------
  on('smell', ({ actor: a, n, total, kind }) => { if (kind === 'human' && n >= total && mark('nose', a.name) >= SMELLED) win('nose'); if (kind === 'fake') win('fake'); });
  on('eat', ({ kind, amount = 1 }) => { if (kind === 'mushroom') win('mushroom'); if (up(day, 'eaten', amount) >= 40) win('eat'); });
  on('prop:smash', ({ name, by }) => { if (by) return; if (up(day, 'smashed') >= 20) win('camp'); if (name !== 'Suspicious gnome') return; win('gnome'); if (mark('gnome', G.env.season) >= 4) win('gnome4'); });
  on('tree:smash', () => { if (up(day, 'trees') >= 10) win('timber'); }); on('player:bonk', () => { count('bonk'); if (up(day, 'bonks') >= 10) win('bonk10'); });
  on('player:bellow', () => { if (dist2(P.pos.x, P.pos.z, PLACES.throne.x, PLACES.throne.z) < PLACES.throne.r + 1) win('throne'); }); on('wallow', ({ w }) => { if (w && mark('mud', w.id) >= WALLOWS.length) win('spa'); });
  on('wild:perch', (e) => { if (e.on) win('bird'); }); on('loot', () => { if (G.progression.loot.length >= 7) win('junk'); }); once('car:alarm', 'alarm'); once('lick:stuck', 'stuck'); once('player:nap', 'nap'); once('player:trapped', 'trap'); once('bear:rubbed', 'rub'); on('wild:mock', ({ actor: a }) => { if (a?.kind === 'hunter') win('raven'); });

  // ---------- company ----------
  on('family:join', ({ cow }) => { if (day.no[cow?.name]) win('cow'); if (G.run?.cows.length >= 4) win('herd'); }); on('family:born', ({ calf }) => { win('calf'); if (up(day.born, calf?.mother) > 1) win('twins'); }); once('calf:launch', 'proud'); once('calf:grown', 'grown');
  const refused = ({ cow }) => { if (!cow) return; day.no[cow.name] = 1; if (mark('refused', cow.name) >= 3) win('snub'); }; on('you:flew', ({ by }) => refused({ cow: by })); on('court:lose', refused); on('rally:over', ({ n }) => { if (n >= 10) win('rally'); }); on('court:start', () => { day.slips = 0; }); on('court:beat', ({ hit }) => { if (!hit) up(day, 'slips'); }); on('court:win', () => { if (!day.slips) win('dance'); });
  on('fight:win', ({ rival }) => { if (rival?.rival?.t === IRONRACK) win('iron'); }); on('territory:claim', () => { if (G.run.owned.length >= LAND) win('rival'); if (G.run.owned.length >= TERRITORIES.length) win('lord'); }); on('fight:lose', ({ fled }) => { if (P.alive && !fled) win('second'); }); once('fight:truce', 'truce');
  on('predator:down', ({ actor }) => (actor?.kind === 'wolf' ? count('wolf') : win(actor?.kind))); once('goose:beaten', 'goose'); once('goose:gone', 'robbed'); once('goose:ally', 'ally');

  // ---------- time and fame ----------
  const price = () => { if (G.wanted?.bounty().dollars >= 10000) win('price'); };
  on('day:start', () => { day = { flew: {}, born: {}, no: {} }; if (G.run.gen > 1) win('heir'); if (G.run.gen > 3) win('gen4'); price(); });
  on('day:end', ({ day: d }) => { if (!d || G.flow?.quit) return; if (!d.season && !d.stats.hitsTaken) win('clean'); if (!day.thrown) win('peace'); if (d.season === 1) win('winter'); if (d.season === 3) win('year'); if (G.run.daily) win('daily'); }); on('daily:done', ({ streak }) => { if (streak >= 3) win('streak'); });
  on('mounted', ({ killer }) => { if (killer) win('mount'); }); on('bounty', price); on('photo', () => { if (up(life(), 'photos') >= 10) win('photo'); }); on('phone', ({ chad }) => { if (chad) win('chad'); });
  on('selfie', ({ have, total }) => { win('selfie'); if (have >= total) win('album'); }); once('site', 'site');

  /** A hunter close by who takes him for a tree. Same rule as theirs, see isTree in ai/hunters/moves.js. */
  function pose(dt) {
    let close = false; if (P.alive && !P.locked && !D.hold && P.still > 1.1 && P.visibility < 0.12) for (const a of G.actors) if (a.kind === 'hunter' && a.alive && !a.launchedAt && dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z) < NEAR) { close = true; break; }
    if (!close) return void (day.tree = 0); if (up(day, 'tree', dt) > 2) win('still'); if (up(life(), 'tree', dt) >= 60) win('method');
  }
  const room = () => P.alive && !P.locked && !D.hold && !D.day?.over && (D.day?.t ?? 9) > 6 && G.combat.launches.every((r) => r.done || r.t > 2.2);
  function announce() { const { t } = queue.shift(); wait = queue.length ? RUSH : GAP; if (!G.run?.daily) G.progression.addXP(t.xp, t.name); E.emit('trophy', { t }); }   // a daily hunt is scored on respect, so old hands and newcomers get the same there

  /** [so far, needed] for the ones that take a while. */
  const PROGRESS = { ...Object.fromEntries(Object.entries(MANY).map(([id, n]) => [id, () => [life()[id] || 0, n]])), nose: () => [size('nose'), SMELLED], rival: () => [G.run?.owned?.length || 0, LAND], tour: () => [size('landed'), 10], method: () => [Math.floor(life().tree || 0), 60], spa: () => [size('mud'), WALLOWS.length], snub: () => [size('refused'), 3], rally: () => [Math.min(10, G.save.data.seen.rally?.best || 0), 10], photo: () => [life().photos || 0, 10], gary: () => [(!G.run?.daily && G.run?.roster?.gary?.launched) || 0, 5], all: () => [REGULARS.filter((id) => G.run?.roster?.[id]?.launched).length, REGULARS.length], lord: () => [G.run?.owned?.length || 0, TERRITORIES.length], album: () => [G.selfie?.have || 0, G.selfie?.total || 28] };
  const T = {
    /** [{id, name, desc, icon, hidden, hint, xp, got, when, progress: [n, of] | null}] */
    get list() { return TROPHIES.map((t) => { const when = S.data.trophies?.[t.id] || null, progress = when ? null : PROGRESS[t.id]?.() || null; return { ...t, desc: progress?.[0] ? `${t.desc}. ${progress[0]} so far` : t.desc, got: !!when, when, progress }; }); },
    update() {
      if (G.frame === frame || G.state !== 'play') return; frame = G.frame; const dt = G.dt;
      if (P.underwater) { if (up(day, 'under', dt) >= 20) win('dive'); } else day.under = 0;
      if ((lap += dt) >= 0.25) { pose(lap); lap = 0; }
      wait -= G.rdt; if (queue.length && wait <= 0 && room()) announce();
    },
  };
  G.until(() => { T.update(); return false; }); return T;
}
