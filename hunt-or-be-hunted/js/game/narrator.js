// The documentary voice. Hears everything and says little: picks the most specific line for the moment, never repeats itself until it has to,
// waits for people to finish, stays out of fights and dances, and remembers what happened to Gary. The words live in content/lines.js.
// It also keeps the diary of the day (day.stats.events) that the newspaper is written from, and gives nameless hunters a personality.
import { N, FACTS, HUNTER_POOLS } from '../content/lines.js';
import { FAMILY, HUNTERS, cast, inSentence, kin, person, isShe } from '../content/hunters.js';
import { VOICEMAIL, REDIAL, CUT_OFF } from '../content/banter.js';
import { LOOT } from '../content/loot.js';
import { landingKind } from '../content/landings.js';
import { PLACES } from '../world/layout.js';
import { RNG, clamp, lerp, dist2 } from '../core/math.js';

const SEASON = ['autumn', 'winter', 'spring', 'summer'], GAP = 10, DEBUT = 16, REST = 4, AGAIN = 600;      // seconds. GAP: from one remark to the next in normal play. DEBUT: the same on the first day ever, when there is enough to take in. REST: how much longer the ones wait that could also go unsaid. AGAIN: no sentence is heard twice within this time
const BEST = 3;                                                          // the best lines of every pool come first in lines.js, and somebody who is new hears those
const LINES = { ...N, fact: FACTS };                                   // N[season] and N.wallow get reordered below; these stay as written
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], NOUN = Object.fromEntries(LOOT.map((l) => [l.id, l.noun]));
const holdOf = (t) => clamp(1.7 + t.length * 0.055, 3, 7), tenths = (x) => x.toFixed(1), whole = (x) => String(Math.round(x));
/** In HUNTER_POOLS "he" is the hunter. Some of them are not a he. */
const SHE = { he: 'she', him: 'her', his: 'her', himself: 'herself', man: 'woman', He: 'She', His: 'Her' }; const toShe = (t) => t.replace(/\b(he|him|his|himself|man|He|His)\b/g, (w) => SHE[w]);

export function createNarrator(G) {
  const E = G.events, P = G.player, D = G.director, pr = G.progression, S = { cool: GAP, last: null };
  let R = new RNG(7), queue = [], free = 0, ends = 0, own = 0, guest = 0, busy = 0, still = 0, talk = 0, heard = 0, chat = 0, mine = false, frame = -1, tick = 0, call = null, was = {};
  let today = { not: {}, launches: 0, eats: 0, sky: {}, flew: {}, back: [] }; const spoken = {};

  // ---------- memory. Saved with the run, handed from father to calf ----------
  const memo = () => (G.run ? (G.run.memo ??= {}) : (S.lost ??= {})), book = (k) => (memo()[k] ??= {});
  /** True the first time in this bloodline, false for ever after. */
  const first = (k) => { const b = book('did'); if (b[k]) return false; b[k] = 1; return true; };
  /** Same question, but it only counts once the remark offered with `once: k` has really been made. Something more urgent may get in first. */
  const unsaid = (k) => !book('did')[k] && !queue.some((q) => q.once === k);
  /** True at most once per `secs`, forgotten overnight. */
  const every = (k, secs) => { if (G.real < (today.not[k] ?? -1)) return false; today.not[k] = G.real + secs; return true; };

  // ---------- choosing words ----------
  /** Put values into {braces}, small counts as words. null when one is missing: then the line cannot be used. */
  function fill(t, vars) { let ok = true; const s = t.replace(/\{(\w+)\}/g, (_, k) => { const v = vars?.[k]; if (v === undefined || v === null || v === '') ok = false; return COUNT[v] && typeof v === 'number' ? COUNT[v] : v; }); return ok ? inSentence(s).replace(/\b(1|one) metres/g, '$1 metre').replace(/(^|[.?] )([a-z])/g, (_, a, b) => a + b.toUpperCase()) : null; }
  /** An unused line. When a pool runs dry it starts again, but not with the one said last, and nothing at all is said if every line is still too fresh. */
  function pick(key, vars) {
    const list = LINES[key]; if (!list?.length) return null; const said = (book('said')[key] ??= []), fits = list.map((_, i) => i).filter((i) => fill(list[i], vars) && !(G.real - spoken[list[i]] < AGAIN)); if (!fits.length) return null;
    let left = fits.filter((i) => !said.includes(i)); if (!left.length) { const last = said[said.length - 1]; said.length = 0; left = fits.length > 1 ? fits.filter((i) => i !== last) : fits; } const i = R.pick(today.debut ? left.slice(0, BEST) : left); said.push(i); spoken[list[i]] = G.real; return fill(list[i], vars);
  }
  const fresh = (key) => { const said = memo().said?.[key]; return !!LINES[key]?.length && (!said || said.length < LINES[key].length); };
  /** Other modules read the first line of a few pools. Put an unused one there. */
  const lead = (key, from = key) => { const t = pick(from) || R.pick(LINES[from]); N[key] = [t, ...LINES[key].filter((q) => q !== t)]; };
  /** How far gone he is: 0 composed, 1 frayed, 2 unwell. Grows with every launch and every year. A night's sleep helps, a little. */
  S.strain = () => clamp([0, 0.1, 0.2, 0.35][Math.min(3, (G.run?.year || 1) - 1)] + today.launches * 0.09, 0, 2);
  const mood = (key) => { const v = S.strain() + R.range(-0.3, 0.3); return v > 1.35 && LINES[key + '_gone'] ? key + '_gone' : v > 0.65 && LINES[key + '_frayed'] ? key + '_frayed' : key; };

  // ---------- speaking ----------
  /**
   * Put a remark in line. prio: 2 chatter, 5 a launch, 7 something special, 9 must be heard. delay and ttl (how long it stays relevant) in seconds.
   * planned: allowed during fights and dances, and right after another remark. tag: a newer remark with the same tag replaces an older one. once: see unsaid().
   */
  function offer(key, { prio = 5, delay = 0, ttl = 4, vars, planned = false, hold, ready, tag = key, she = false, once } = {}) {
    if (!LINES[key]?.length) return false; const at = G.real - still + delay; queue = queue.filter((q) => q.tag !== tag); queue.push({ key, prio, at, until: at + ttl, vars, planned, hold, ready, tag, she, once });
    if (queue.length > 6) queue.sort((a, b) => b.prio - a.prio).length = 6; return true;
  }
  const maybe = (p, key, o) => R.chance(p) && offer(key, o);
  /** For other modules. force jumps the queue, but the sentence before it is allowed to finish. */
  S.say = (key, { force = false, delay = 0, hold, vars, planned = force } = {}) => offer(key, { prio: force ? 9 : 5, delay, hold, vars, planned, ttl: force ? 9 : 4 });
  function speak(q) {
    let t = pick(q.key, q.vars); if (q.once) book('did')[q.once] = 1; if (!t) return; if (q.she && HUNTER_POOLS.has(q.key)) t = toShe(t); const hold = q.hold || holdOf(t), now = G.real;
    mine = true; G.narrate(t, { hold }); mine = false; ends = own = now + hold; free = Math.max(ends + 1.5, now + S.cool); chat = now + R.range(21, 32); S.last = { key: q.key, text: t, at: now };
  }
  function flush(now) {
    let best = null, due = 1e9; for (const q of queue) if (q.prio > 7 && q.at > now) due = Math.min(due, q.at);
    for (const q of queue) {
      if (now < q.at || now > q.until || (now < talk && q.prio < 9) || (q.ready && !q.ready())) continue;
      if (q.planned ? now < (now + 2.8 < guest ? own : ends) + 0.3 : now < busy || now < (q.prio < 5 ? free + REST : free)) continue;
      if (q.prio < 8 && due - now < 2) continue;                 // small talk does not get in just before the thing everybody is waiting for
      if (!best || q.prio > best.prio) best = q;
    }
    queue = queue.filter((q) => q !== best && now <= q.until); if (best) speak(best);
  }
  /** Cards, the map, somebody's phone: the world stood still for a while, so whatever was about to be said still is. Times noted down while it does are short by `still`. */
  function resume(now) {
    const then = now - still; for (const q of queue) { q.at += still; q.until += still; } if (guest > then) guest += still; if (own > then) own += still; if (ends > then) { ends += still; free = Math.max(free, ends + 1.5); } still = 0;
  }
  // somebody else is talking: the cold open, the goose, a hunter in mid-air
  E.on('narrate', ({ text, hold, delay = 0 }) => { if (mine || !text) return; guest = G.real - still + delay; ends = guest + (hold || holdOf(text)); free = Math.max(free, ends + 3); chat = Math.max(chat, ends + 14); });
  E.on('say', ({ who, text, kind, secs }) => { const d = who?.pos ? dist2(who.pos.x, who.pos.z, P.pos.x, P.pos.z) : 0, end = G.real + Math.min(3.5, secs || 0.7 + String(text).length * 0.05); if (d < 75) heard = Math.max(heard, end); if (d < (kind === 'scream' ? 90 : 34)) talk = Math.max(talk, end); });

  // ---------- small helpers for the moments below ----------
  const live = () => G.run && D.day && !D.hold && P.alive && G.state === 'play', on = (type, fn) => E.on(type, (e) => { if (live()) fn(e || {}); });
  const near = (a, r) => !!a?.pos && dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z) < r, father = () => (G.run.gen > 1 ? G.run.father : null), family = (kind, r) => G.actors.some((a) => a.kind === kind && a.family && near(a, r));
  const dropped = new WeakMap(); E.on('body:contact', ({ rec, kind }) => { if (rec && !rec.landing && (kind === 'building' || kind === 'vehicle')) dropped.set(rec, kind); });
  /** Where a launch ended: ground water tree roof vehicle potty tent, or thing for any other prop. */
  S.landing = (r) => (r.landing === 'roof' && dropped.get(r) === 'vehicle' ? 'vehicle' : landingKind(r.landing || 'ground'));
  /** The twist of today's daily hunt, and whether this is somebody it has dressed up: then nothing fits that was written for the original. */
  const twist = () => D.day?.twist?.id, disguised = (a) => { const h = HUNTERS[a?.def?.id]; return !!h && !!D.day?.twist?.cast?.[h.id] && a.name !== h.name && !/Kyle/.test(a.name); };
  /** Nameless hunters get a job, a smell and a worry of their own, unless that was done already. Help that is called in gets a name to go with the uniform. */
  function dress(h) {
    const e = h?.entry, family = FAMILY[e?.id]; if (!e || e.def || !h.def || h.def.persona) return;
    if (e.extra && family && !kin(e)) { const k = R.pick(family.filter((q) => !G.ai.hunters.list.some((a) => a.name === q.name))) || family[0]; h.name = e.name = k.name; e.title = k.title; }
    if (!e.persona && !kin(e)) return; h.def = person(e); if (h.scent) h.scent = { ...h.scent, lines: h.def.scent };
  }

  /** People knocked over by somebody in the air. rec.bowled also counts Dale, who did not notice. */
  const pins = new WeakMap(), bowled = (r) => pins.get(r) || 0; E.on('bowling', ({ rec, target, hit }) => { if (hit?.absorb || target?.kind !== 'hunter') return; pins.set(rec, bowled(rec) + 1); today.bowled = target.name; });

  // ---------- the diary, for the paper ----------
  const log = (k, data) => { const L = D.day?.stats?.events; if (L && L.length < 140) L.push({ t: Math.round(D.day.t), k, ...data }); }; const diary = (type, k, data) => E.on(type, (e) => { const v = data(e || {}); if (v) log(k, v); });
  diary('launch:end', 'launch', (r) => r.by === P && r.actor?.kind === 'hunter' && { id: disguised(r.actor) ? 'guest' : r.actor.def?.id, persona: r.actor.def?.persona, who: r.name, m: +r.dist.toFixed(1), h: +r.maxH.toFixed(1), air: +(r.airT || 0).toFixed(1), land: S.landing(r), on: landingKind(r.landing) === r.landing ? undefined : r.landing, how: r.kind, perfect: !!r.perfect, bowled: bowled(r), combo: r.combo || 0, sneaky: !!r.sneaky });
  diary('launch:end', 'goose', (r) => r.by === P && r.actor?.kind === 'goose' && { m: +r.dist.toFixed(1) }); diary('goose:steal', 'robbed', ({ item }) => ({ what: item?.noun || item?.name || NOUN[item] })); diary('record', 'record', ({ d, r }) => ({ m: +d.toFixed(1), who: r?.name })); diary('avenged', 'avenged', ({ hunter: h }) => ({ who: h?.name }));
  diary('player:hurt', 'hurt', ({ by, kind, dmg }) => dmg >= 4 && { who: by?.name, id: by?.def?.id || by?.kind, how: kind }); diary('bullet:deflect', 'deflect', ({ b }) => ({ who: b?.by?.name })); diary('backup', 'backup', ({ n }) => ({ n })); diary('boss', 'boss', ({ hunter: h }) => ({ who: h?.name, id: h?.def?.id })); diary('predator:down', 'predator', ({ actor }) => ({ what: actor?.kind }));
  diary('fight:win', 'rival', ({ rival: a }) => ({ who: a?.name, zone: a?.rival?.t, won: true })); diary('fight:lose', 'rival', ({ rival: a, fled }) => ({ who: a?.name, zone: a?.rival?.t, won: false, fled: !!fled })); diary('territory:claim', 'land', ({ t, from }) => ({ zone: t, who: from })); diary('fight:truce', 'truce', ({ hunter: h }) => ({ who: h?.name }));
  diary('family:join', 'cow', ({ cow }) => ({ who: (cow?.cow || cow)?.name })); diary('court:lose', 'snub', ({ cow }) => ({ who: (cow?.cow || cow?.def || cow)?.name })); diary('court:draw', 'cutin', ({ by }) => ({ who: by?.name })); diary('family:born', 'calf', ({ calf, cow }) => ({ who: calf?.name, mother: cow?.name })); diary('calf:launch', 'prodigy', ({ calf, hunter: h }) => ({ who: calf?.name, hit: h?.name })); diary('family:lost', 'lost', ({ calf }) => calf && { who: calf.name });
  diary('prop:smash', 'smash', ({ name, by }) => !by && { what: name || 'something' }); diary('loot', 'loot', ({ item }) => ({ id: item?.id, what: item?.noun })); diary('car:alarm', 'alarm', () => ({})); diary('wild:mock', 'mock', ({ actor: a }) => a?.kind === 'hunter' && { who: a.name }); diary('bear:rubbed', 'rub', () => ({}));
  diary('lick', 'lick', ({ n, thing }) => ({ n, what: thing?.name })); diary('lick:stuck', 'stuck', () => ({})); diary('selfie', 'selfie', (p) => ({ what: p.title, name: p.name, fans: p.fans, likes: p.likes, with: p.who }));
  /** What the paper cannot work out from single events: the weather, what he ate, what he was wearing at bedtime. */
  E.on('day:end', () => { queue = []; hangUp('late'); const st = D.day?.stats; if (!st) return; st.kg = Math.max(0, P.mass - (st.kg0 ?? P.mass)); st.wearing = pr.loot.slice(); const [sky, n] = Object.entries(today.sky).sort((a, b) => b[1] - a[1])[0] || [, 0]; st.sky = today.storm ? 'storm' : n > 100 ? sky : undefined; });

  // ---------- a new day ----------
  E.on('day:start', ({ season: s, year: y, list, coldOpen }) => {
    const run = G.run, m = memo(), key = SEASON[s], later = key + Math.min(y, s ? 3 : 4); R = new RNG((run.seed ^ Math.imul(run.stats.days * 7 + run.gen * 131 + 5, 0x9e3779b1)) >>> 0);
    // What was said and printed goes on from one run to the next, daily hunts included: a second first day is not the first one again. In a daily hunt everybody meets the same people.
    const last = G.save.data.told; if (last && last !== m) { m.said = last.said; if (last.paper) m.paper = { ...last.paper, no: '', now: { ...last.paper.now, gen: m.paper?.now?.gen || 0 } }; if (!run.stats.days) { m.phone ??= last.phone; if (!run.daily) m.cast ??= last.cast; } } G.save.data.told = m;
    queue = []; call = null; was = {}; free = G.real + 5; ends = own = G.real; guest = busy = still = talk = heard = 0; chat = G.real + 26; today = { not: {}, launches: 0, eats: 0, sky: {}, flew: {}, back: [], debut: coldOpen }; S.cool = coldOpen ? DEBUT : GAP; cast(list, run, R.fork('cast'), (m.cast ??= {})); if (!coldOpen) lead(key, y > 1 && LINES[later] ? later : key); lead('wallow');
    if (run.daily) return; const early = { planned: true, delay: 9.5, ttl: 14, prio: 8, tag: 'opening' };       // the twist of the day has its own opening
    if (run.gen > 1 && m.heir !== run.gen) { m.heir = run.gen; offer('heir', { ...early, vars: { gen: run.gen, moose: run.name } }); } else if (run.gen === 1 && y === 1 && s === 0) offer('bull_' + run.bull, early); else if (m.grown) offer('calf_grown', early); m.grown = false;
  });
  E.on('calf:grown', () => { memo().grown = true; });

  // ---------- people arriving ----------
  E.on('hunter:arrive', ({ hunter: h, returning: back }) => {
    dress(h); const times = disguised(h) ? 0 : h.def.generic || kin(h) ? book('flown')[h.name] : back; if (times && !near(h, 75)) today.back.push({ h, times }); if (!live() || h.entry?.extra) return; const id = h.def.id, o = { tag: 'arrive', prio: 6, delay: 1.2, ttl: 9, vars: { who: h.name } }, met = 'met ' + id;
    if (disguised(h)) { const title = h.entry?.title, k = 'read ' + title; if (title && unsaid(k)) maybe(0.6, 'arrive_guest', { ...o, once: k, vars: { who: h.name, title } }); return; }
    const foe = G.run.killer, relative = kin(h); if (foe?.id === id && (h.name === foe.name || !(h.def.generic || FAMILY[id])) && !G.run.avenged) offer('avenge_arrive', { ...o, prio: 9 });
    else if (id === 'gary' && back) { const g = memo().gary || {}, how = 'gary_after_' + (g.how === 'ground' && g.m > 38 ? 'far' : g.how); offer(fresh(how) && R.chance(0.6) ? how : 'gary_back' + Math.min(7, back), { ...o, prio: 7, vars: { n: back + 1, m: whole(g.m), double: whole(g.m * 2) } }); }
    else if (relative) { if (unsaid('met ' + h.name) || R.chance(0.3)) offer('arrive_kin', { ...o, once: 'met ' + h.name, vars: { who: h.name, elder: HUNTERS[id].name }, she: isShe(h) }); }
    else if (unsaid(met) || R.chance(0.3)) offer('arrive_' + id + (id === 'poacher' && !D.day.season ? '_legal' : ''), { ...o, once: met, vars: { who: h.name, spring: D.day.season ? 'spring' : null } });
  });
  /** They have had time to think about what to say to him. The director lets them say it on arrival, but most arrive too far away to be heard: those keep it until they are closer. The first time it is about their own life. */
  function greet({ h, times }) {
    const { id, persona, barks } = h.def, all = HUNTERS[id].barks.back, own = times < 2 && barks.back !== all, key = 'back ' + (own ? persona : id); LINES[key] ??= own ? barks.back : all; const t = pick(key); if (t) G.say(h, t, { kind: 'talk' }); talk = heard;
  }
  on('boss', ({ hunter: h }) => offer(LINES['boss_' + h?.def?.id] && !disguised(h) ? 'boss_' + h.def.id : 'boss', { tag: 'arrive', prio: 8, delay: 1.4, ttl: 10 })); on('hunter:leave', () => maybe(0.5, 'leave', { prio: 3 }));
  on('backup', () => every('backup', 60) && offer('backup', { prio: 6, delay: 1.5, ttl: 8, vars: { who: G.ai.hunters.list.filter((a) => a.entry?.extra).pop()?.name } }));

  // ---------- the main event ----------
  /** Everything worth saying about one launch, as [pool, weight, vars]. The more specific, the heavier. */
  function remarks(r, d, where) {
    const def = r.actor.def || {}, id = def.id, n = G.run.roster[id]?.launched || 1, best = today.best || 0, L = [], add = (key, w, vars) => { if (LINES[key]) L.push([key, w * (fresh(key) ? 1 : 0.3), vars]); };
    if (best > 25 && d > 32 && d > best + 0.3) add('record', 130, { m: tenths(d), old: tenths(best), oldwho: today.bestWho }); else if (best > 34 && d <= best && d > best - 2.5) add('almost', 60, { short: tenths(Math.max(0.1, best - d)) });
    if (d >= 200) add('m200', 175); else if (d >= 100) add('m100', 160); else if (d >= 75) add('m75', 120); else if (d >= 50) add('m50', 80); else if (d > 33) add(mood('far'), 26); else if (d < 6.5 && where === 'ground') add('short', 45); if (r.maxH > 9.5) add('high', 34);
    if (r.landing === 'outhouse') add('on_outhouse', 200); else if (where === 'potty') add('potty', 200); else { if (LINES['on_' + r.landing]) add('on_' + r.landing, 125); if (where === 'tent' || where === 'vehicle') add(where, 80); else if (where === 'roof') add('roof', 85); else if (where === 'water') { add('water', 42); if (today.water > 2) add('water_n', 34, { n: today.water }); } else if (where === 'tree') { add('tree', 55); if (today.tree > 2) add('tree_n', 40, { n: today.tree }); } }
    if (r.kind === 'kick') add('kick', 60); else if (r.kind === 'swipe') add('swipe', 40); else if (r.kind === 'trample') add('trample', 60); else if (r.kind === 'bullet') add('ownbullet', 150);
    if (bowled(r)) add('bowl', 95, { target: today.bowled }); if (r.combo > 1) add('combo' + Math.min(5, r.combo), 22 + r.combo * 16, { n: r.combo }); if (r.perfect) add('perfect', 26); const k = today.flew[r.name]; if (k > 1) add('again', 75, { k, two: k === 2 ? 'Twice' : null, many: k > 2 ? k : null }); if (r.sneaky) add('sneaky', 30); if (P.effects.drunk > 0) add('drunk', 70); if (family('calf', 22)) add('calf_saw', 34);
    const at = r.actor.pos, dent = where === 'ground' && memo().dents?.find((q) => dist2(q.x, q.z, at.x, at.z) < 3.5 && q.who !== r.name); if (dent) add('samespot', 80, { prev: dent.who });
    const tw = twist(); if (tw) add('up_' + tw, 90, { who: r.name }); if (tw === 'league' && (bowled(r) > 2 || r.combo > 3)) add('strike', 400);
    if (id === 'gary') { if (n > 1 && tw !== 'gary') add('gary' + Math.min(7, n), 95, { n }); } else if (!disguised(r.actor)) { add('down_' + id, def.generic ? 16 : 62, { closed: D.day.season ? 'closed' : null }); if (kin(r.actor)) add('down_kin', 75, { m: whole(d), who: r.name, elder: HUNTERS[id].name }); } if (today.launches === 1 && G.run.stats.days) add('firstToday', 60); add(mood('launch'), 24); return L;
  }
  const told = new WeakSet();
  function comment(r) {
    if (r.by !== P || r.actor?.kind !== 'hunter' || told.has(r) || !live()) return; told.add(r); today.launches++; today.flew[r.name] = (today.flew[r.name] || 0) + 1; const where = S.landing(r), d = Math.max(r.flight || 0, r.dist || 0); if (where === 'water' || where === 'tree') today[where] = (today[where] || 0) + 1;
    const list = remarks(r, d, where), top = Math.max(...list.map((q) => q[1])); if (today.launches > 4 && top < 40 && R.chance(0.35)) return;      // silence is also a remark
    const [key, , vars] = R.weighted(list, (q) => q[1] ** 1.6); offer(key, { prio: 5 + clamp(top / 60, 0.3, 2.5), delay: where === 'tree' ? 0.3 : 0.5, ttl: 6, vars, tag: 'launch', she: isShe(r.actor), ready: landed });
  }
  const landed = () => G.combat.launches.every((q) => q.done || q.landing || q.by !== P);
  E.on('launch:start', (r) => { if (r.by === P && r.actor?.kind === 'hunter') { today.best = G.save.data.records.launch || 0; today.bestWho = G.save.data.records.launchName || 'Somebody'; } }); E.on('launch:land', comment);
  E.on('launch:end', (r) => { comment(r); if (r.by !== P || r.actor?.kind !== 'hunter' || !G.run) return; const p = r.actor.pos, F = book('flown'); F[r.name] = (F[r.name] || 0) + 1; const L = (memo().dents ??= []); L.push({ x: Math.round(p.x), z: Math.round(p.z), who: r.name, m: Math.round(r.dist), day: G.run.stats.days }); if (L.length > 14) L.shift(); if (r.actor.def?.id === 'gary') memo().gary = { how: S.landing(r), m: Math.round(r.dist) }; });
  on('avenged', ({ hunter: h }) => offer('avenged', { prio: 10, delay: 2.4, ttl: 12, planned: true, tag: 'launch', vars: { who: h?.name } })); on('challenge:beaten', ({ challenge: c }) => offer('challenge', { prio: 9, delay: 1, ttl: 10, vars: { who: c?.name, m: tenths(c?.dist || 0) } }));
  on('list:clear', () => offer('clear', { prio: 8, delay: 5.5, ttl: 12, vars: { n: D.day.list.length } })); on('day:perfect', () => offer('perfectday', { prio: 9, delay: 7, ttl: 14 }));

  // ---------- being shot at, and other people's problems ----------
  on('player:hurt', ({ dmg, by, kind }) => {
    if (dmg < 4 || !P.alive || G.hud.fight || by?.kind === 'goose') return; const low = P.hp < P.maxHp * 0.3, who = disguised(by) ? '' : 'hurt_' + (by?.def?.id || by?.kind), o = { tag: 'hurt', delay: 0.7, ttl: 3.5 }; today.low ||= low;
    if (P.hp <= 8 && every('nearly', 60)) offer('neardeath', { ...o, prio: 8, ttl: 6 }); else if (low && every('low', 45)) offer('lowhp', { ...o, prio: 7 }); else if (kind !== 'antler') maybe(0.6, pr.loot.includes('nest') && R.chance(0.35) ? 'hurt_kevin' : LINES[who] && R.chance(0.6) ? who : mood('hurt'), { ...o, prio: 4 });
  });
  on('bullet:near', () => every('near miss', 30) && maybe(0.6, 'nearmiss', { prio: 3, delay: 0.4, ttl: 2.5 })); on('bullet:deflect', () => offer(P.mods.deflect && P.charging ? 'deflect' : pr.loot.includes('pan') ? 'deflect_pan' : pr.loot.includes('chair') ? 'deflect_chair' : 'deflect', { prio: 7, delay: 0.5 }));
  on('hunter:alert', ({ hunter: h }) => near(h, 70) && every('alert', 50) && maybe(0.45, 'alert', { prio: 3, ttl: 2.5 })); on('hunter:lost', ({ hunter: h }) => near(h, 80) && every('lost', 60) && maybe(0.6, 'lost', { prio: 3, delay: 0.6 })); on('hunter:reload', ({ hunter: h }) => near(h, 34) && every('reload', 50) && maybe(0.6, 'reload', { prio: 4, ttl: 2 })); on('hunter:panic', ({ hunter: h }) => near(h, 45) && every('panic', 45) && maybe(0.6, 'panic', { prio: 4, she: isShe(h) }));
  on('player:bonk', ({ it }) => { const k = it?.kind, n = D.day.stats.bonks, o = { prio: 5, delay: 0.6, ttl: 3 }; if (!first('bonk') && !every('bonk', 25)) return; if (k && k !== 'tree') offer(k === 'vehicle' || k === 'rock' ? 'bonk_' + k : 'bonk_building', o); else offer(father() && first('bonk of ' + G.run.gen) ? 'bonk_heir' : n > 3 && R.chance(0.5) ? 'bonk_n' : 'tree_bonk', { ...o, vars: { father: father(), n } }); });
  on('player:trapped', () => offer('trapped', { prio: 7, delay: 0.6 })); on('wolves', () => offer('wolves', { prio: 8, delay: 1, ttl: 6 })); on('wolves:quit', () => offer('wolves_quit', { prio: 6, delay: 1.2, ttl: 7 })); on('bear', () => offer('bear', { prio: 8, delay: 1, ttl: 6 })); on('predator:down', ({ actor: a }) => (a?.kind === 'bear' || every('wolf', 20)) && offer(a?.kind === 'bear' ? 'bear_down' : 'wolf_down', { prio: 7, delay: 0.9, ttl: 5 }));

  // ---------- love, land and family ----------
  on('cow:call', ({ real }) => real && every('cow', 90) && offer('cow', { prio: 5, delay: 1.4, ttl: 8 }));
  on('you:flew', () => (unsaid('flown') || every('flown', 40)) && offer(unsaid('flown') ? 'flown_first' : 'flown', { prio: 9, planned: true, delay: 0.3, ttl: 1.2, once: 'flown' })); on('rally:over', ({ n, need }) => n > 2 && !need && every('rally', 70) && offer('rally', { prio: 7, delay: 1.2, ttl: 5 }));
  on('family:stepson', () => offer('stepson', { prio: 9, planned: true, delay: 5.6, ttl: 6, tag: 'born' })); on('calf:flew', () => every('calf up', 80) && offer('calf_up', { prio: 9, planned: true, delay: 3.7, ttl: 5 }));
  on('smell', ({ n, total, kind }) => { if (kind === 'fake') { if (every('fake', 60)) offer('fakecow', { prio: 7, delay: 0.5, ttl: 6 }); } else if (kind === 'human' && n === total && (unsaid('sniffed') || (every('sniff', 80) && R.chance(0.35)))) offer('sniff', { prio: 4, delay: 1, once: 'sniffed' }); });
  on('court:start', () => offer('court_start', { prio: 9, planned: true, ttl: 2.5 })); on('court:draw', () => offer('court_draw', { prio: 8, delay: 0.6 })); on('court:lose', () => offer('courtLose', { prio: 9, planned: true, delay: 1.4, ttl: 8 })); on('family:join', ({ love = 0.6, how }) => offer(how === 'rally' ? 'rally_won' : love > 0.88 ? 'courtGreat' : love < 0.5 ? 'courtBarely' : 'courtWin', { prio: 9, planned: true, delay: 1.6, ttl: 8 }));
  let lostTo = null; const about = (a, tail, other) => { const k = `rival${a?.rival?.t}${tail}`; return fresh(k) ? k : other; };
  on('fight:win', ({ rival: a }) => offer(about(a, '_won', 'fightWin'), { prio: 9, planned: true, delay: 4.4, ttl: 10 })); on('fight:over', ({ rival: a }) => { if (lostTo === a) offer(about(a, '_lost', 'fightLose'), { prio: 9, planned: true, delay: 0.8, ttl: 8 }); lostTo = null; }); on('fight:lose', ({ rival: a, fled }) => { lostTo = fled ? null : a; }); on('fight:start', () => { lostTo = null; });
  on('fight:truce', () => offer('truce', { prio: 9, planned: true, delay: 2.4, ttl: 5 })); on('rival:crash', () => every('crash', 25) && offer('rival_crash', { prio: 7, planned: true, delay: 0.7, ttl: 3 })); on('territory:claim', ({ t }) => { const n = G.run.owned.length; if (n !== 4 && (n !== 2 || G.run.gen > 1)) offer(n < 8 ? 'claim' + t : G.run.mayor ? 'claimAll' : '', { prio: 8, delay: 9, ttl: 12 }); });      // game/mayor.js speaks at two and at four
  on('family:born', () => { const two = G.real - (today.born ?? -9) < 4; today.born = G.real; offer(two ? 'twins' : 'calf', { prio: 9, planned: true, delay: 1.6, ttl: 9, tag: 'born' }); }); on('family:lost', () => offer('calfLost', { prio: 9, planned: true, delay: 1.2, ttl: 9 })); on('family:danger', () => every('danger', 25) && offer('calfDanger', { prio: 8, ttl: 3 }));
  on('calf:launch', ({ calf }) => offer('calf_launch', { prio: 9, delay: 1.6, ttl: 7, tag: 'launch', vars: { calf: calf?.name } })); on('calf:frog', ({ actor: a }) => near(a, 25) && every('frog', 90) && offer('calf_frog', { prio: 3, delay: 0.6 })); on('calf:bonk', ({ actor: a }) => near(a, 25) && every('calf bonk', 60) && offer('calf_bonk', { prio: 4, delay: 0.6 }));

  // ---------- eating, washing, breaking things ----------
  on('eat', ({ kind }) => { const n = ++today.eats; if (n % 10 === 0) offer('eatmuch', { prio: 4, vars: { n } }); else if (unsaid('ate ' + kind) || (every('eat', 70) && R.chance(0.12))) offer(kind, { prio: 4, delay: 0.6, once: 'ate ' + kind }); if (today.low && P.hp > P.maxHp * 0.75) { today.low = false; offer('healed', { prio: 5, delay: 0.6, ttl: 6 }); } });
  E.on('wallow', () => lead('wallow')); on('player:surface', () => every('surface', 60) && maybe(0.6, 'surface', { prio: 3, delay: 0.5 })); on('player:bellow', () => (unsaid('bellow') || (every('bellow', 60) && R.chance(0.25))) && offer('bellow', { prio: 3, delay: 1.6, once: 'bellow' })); on('tree:smash', () => (unsaid('timber') || (every('timber', 60) && R.chance(0.3))) && offer('tree_smash', { prio: 3, delay: 0.6, once: 'timber' }));
  on('prop:smash', ({ name = '', by }) => { if (by) return;
    const n = D.day.stats.smashed, o = { prio: 4, delay: 0.7, ttl: 3.5, tag: 'smash' }; if (/potty|toilet|outhouse/i.test(name)) offer('smash_potty', { ...o, prio: 7 }); else if (/decoy|plywood|doris/i.test(name)) offer('decoySmash', { ...o, prio: 7 }); else if (n > 9 && n % 10 === 0) offer('smash_much', { ...o, prio: 6, vars: { n } });
    else if (/tent/i.test(name) && every('tent', 40)) offer('smash_tent', { ...o, prio: 5 }); else if (n === 1 || (every('smash', 35) && R.chance(0.5))) offer(mood('smash'), o);
  });
  on('car:alarm', () => every('alarm', 60) && offer('alarm', { prio: 6, delay: 1.6, ttl: 6 })); E.on('perk', () => maybe(0.4, 'perk', { prio: 5, delay: 1, ttl: 8 })); on('antler:shed', ({ last }) => offer(last ? 'shed_last' : 'shed', { prio: 9, delay: 1, ttl: 8 })); on('bounty', ({ bounty: b }) => offer('bounty', { prio: 5, delay: 5.5, ttl: 8, vars: { money: b?.money, extra: b?.extra } }));
  on('loot', ({ item, lost }) => { const full = lost && R.chance(0.4); offer(full ? 'loot_full' : 'loot_' + item?.id, { prio: 5.2, delay: 1.4, ttl: 14, tag: 'loot', ready: landed, vars: { n: pr.loot.length, season: SEASON[D.day.season] } }); });

  // ---------- everything small and alive ----------
  /** Who calls, and how -> what there is to say about it. The first time is always worth a remark, after that once a day at most. */
  const WILD = { 'geese late': 'geese', 'loon wail': 'loon', 'loon yodel': 'loon', 'loon tremolo': 'loon_alarm', 'owl hoot': 'owl', 'duck flush': 'ducks', 'duck worry': 'brood', 'beaver slap': 'beaver', 'frog jump': 'frog', 'squirrel scold': 'squirrel', 'squirrel cone': 'cone', 'mosquito hum': 'mosquito', 'finch burst': 'finches', 'trout jump': 'trout' };
  on('wild:call', ({ kind, mood, level = 1, x, z }) => {
    const key = WILD[`${kind} ${mood}`], k = 'heard ' + key; if (!key || level < 0.3 || G.real < (today.wild || 0) || D.quiet < 3 || dist2(x, z, P.pos.x, P.pos.z) > 100) return;
    const debut = unsaid(k); if (!debut && !(R.chance(0.2) && every(k, 1e4))) return; today.wild = G.real + 30; offer(key, { prio: debut ? 5 : 3, delay: 0.8, ttl: 7, tag: 'wild', once: k, ready: () => D.quiet > 3 });
  });
  let bird = false; on('wild:perch', ({ on: sits }) => { bird = !!sits; if (bird && every('perch', 200)) offer('perch', { prio: 4, delay: 1.4, ttl: 8, ready: () => bird }); });
  on('wild:mock', ({ actor: a }) => a?.kind === 'hunter' && every('raven', 90) && (unsaid('mocked') || R.chance(0.6)) && offer('raven', { prio: 5, delay: 0.9, ttl: 12, once: 'mocked', vars: { who: a.name }, she: isShe(a), ready: () => !!a.body })); on('bear:rubbed', () => offer('bear_rub', { prio: 8, delay: 1.4, ttl: 9 }));

  // ---------- where and when ----------
  on('zone', ({ t }) => unsaid('zone ' + t) && (t || G.run.stats.days) && offer('zone' + t, { prio: 3, delay: 1, ttl: 9, tag: 'place', once: 'zone ' + t })); on('thunder', ({ delay = 1 }) => (today.storm = true) && every('thunder', 1e4) && offer('thunder', { prio: 4, delay: delay + 0.8, ttl: 6 }));
  const left = () => D.day.list.filter((e) => e.status !== 'launched');
  on('day:dusk', () => { const o = { prio: 7, delay: 0.5, ttl: 12 }, out = left(), n = out.length; if (G.env.tod < 12) offer('dawn', o); else if (!n || out[0].id === 'kyles' || R.chance(0.5)) offer('dusk', o); else offer(n > 1 ? 'dusk_left' : 'dusk_one', { ...o, vars: { n }, she: isShe(out[0]), ready: () => left().length === n }); });
  /** Things nobody sends an event for. Four times a second. */
  function look(now) {
    const e = G.env, d = D.day, hour = lerp(d.h0, d.h1, d.t / d.len), calm = !G.hud.threats.length && d.t > 20, began = (k, v) => { const r = v && !was[k]; was[k] = v; return r; }; const once = (k, p, prio = 3) => every(k, 1e4) && maybe(p, k, { prio, ttl: 20 });
    for (const k in PLACES) { const p = PLACES[k]; if (LINES['place_' + k] && dist2(p.x, p.z, P.pos.x, P.pos.z) < Math.max(16, p.r) && unsaid('place ' + k)) offer('place_' + k, { prio: 4, delay: 0.5, ttl: 9, tag: 'place', once: 'place ' + k }); }
    if (began('swimming', P.swim > 0.6) && (unsaid('swam') || (every('swim', 90) && R.chance(0.5)))) offer('swim', { prio: 3, delay: 2, ttl: 6, ready: () => P.swim > 0.5, once: 'swam' }); if (began('diving', !!P.underwater) && (unsaid('dived') || (every('dive', 60) && R.chance(0.5)))) offer('dive', { prio: 3, delay: 1, ttl: 6, once: 'dived' }); if (began('tired', P.exhausted) && every('tired', 90)) maybe(0.5, 'tired', { prio: 3 });
    const sky = e.rain > 0.3 ? 'rain' : e.snowfall > 0.3 ? 'snow' : e.mist > 0.72 ? 'fog' : ''; if (sky) { today.sky[sky] = (today.sky[sky] || 0) + 1; if (calm) once(sky, 0.8); }
    if (calm) { if (e.night > 0.7) once('night', 0.8); else if (d.h1 - hour < 3.4) once('golden', 0.5, 2); else if (hour > 12.1 && hour < 13.2) once('noon', 0.35, 2); }
    if (G.hud.still > 0.8) { const h = G.ai.hunters.list.find((a) => a.alive && !a.launchedAt && a.detect < 0.5 && near(a, 20)); if (h && near(h, 7.5)) { if (every('treepass', 45)) offer('treepass', { prio: 6 }); } else if (h && every('still', 70)) offer('still', { prio: 5, delay: 0.6 }); }
    if (today.back.length && !call && !P.locked && !P.charging && now > heard + 0.4) { const i = today.back.findIndex(({ h }) => h.alive && !h.launchedAt && near(h, 46)); if (i >= 0) greet(today.back.splice(i, 1)[0]); }
    if (calm && !queue.length && !call && now > chat && now > talk + 1.5 && D.calm > 5 && !P.charging && !P.winding && !(G.hud.prompt?.progress > 0)) chatter(d);
  }
  /** Something to fill the silence with. Prefers things that really happened. */
  function chatter(d) {
    const run = G.run, st = d.stats, dent = memo().dents?.find((q) => dist2(q.x, q.z, P.pos.x, P.pos.z) < 9), L = [[mood('quiet'), 10], ['quiet_' + SEASON[d.season], 7], ['fact', 8]], add = (k, w, vars) => fresh(k) && L.push([k, w, vars]);
    if (d.twist) add('day_' + d.twist.id, 26); if (run.daily) add('daily', 5); if (d.t < 70 && G.env.tod < 11) add('morning', 6, { water: d.season === 1 ? null : 'water', web: d.season === 1 || d.season === 2 ? null : 'web' }); if (pr.loot.length) add('quiet_loot', 5, { item: NOUN[R.pick(pr.loot)] }); if (family('calf', 30)) { add('quiet_calf', 5); add('calf_play', 6); } if (family('cow', 30)) add('family_walk', 6); if (dent) add('quiet_landing', 40, { who: dent.who, m: dent.day === run.stats.days ? dent.m : null });
    if (run.roster.gary && !G.ai.hunters.list.some((h) => h.def?.id === 'gary')) add('quiet_gary', 4); if (run.stats.best > 30) add('quiet_record', 4, { m: whole(run.stats.best), who: run.stats.bestName }); if (run.killer && !run.avenged) add('quiet_killer', 8, { who: run.killer.name }); if (father()) add('quiet_heir', 5, { father: father() }); if (run.owned.length > 7) add('claimAll', 14);
    if (!st.hunters && d.t / d.len > 0.45) add('quiet_none', 14); if (st.hunters > 2) add('quiet_count', 6, { n: st.hunters }); if (st.shots > 4 && !st.hitsTaken) add('quiet_shots', 12, { n: st.shots }); const [key, , vars] = R.weighted(L, (q) => q[1]); offer(key, { prio: 2, vars, ttl: 3 });
  }

  // ---------- Gary's phone ----------
  const INTO = { ground: 'hill', water: 'lake', tree: 'tree', roof: 'roof', vehicle: 'truck', potty: 'toilet', tent: 'tent' }, hangUp = (why) => { if (call) book('phone').cut = why; call = null; };
  /**
   * Once a visit, while he thinks he is alone, Gary leaves his wife a message. If something comes between them, usually a moose, he picks it up at the same sentence next time.
   * Sentences follow each other just closely enough that he does not mutter in between.
   */
  function voicemail(now) {
    const m = book('phone'); m.n ??= 0; m.i ??= 0;
    if (call) {
      const h = call.h; if (h.launchedAt) return hangUp('thrown'); if (h.detect > 0.4 || P.locked) return hangUp('seen'); if (h.removed || !h.alive || !near(h, 60)) return hangUp('late'); if (now < call.at) return;
      const t = call.sorry || VOICEMAIL[m.n][m.i++]; call.sorry = null; G.say(h, t, { kind: 'talk' }); call.at = now + 0.72 + t.length * 0.052; free = Math.max(free, call.at);
      if (m.i >= VOICEMAIL[m.n].length) { m.i = 0; m.n = m.n + 1 < VOICEMAIL.length ? m.n + 1 : REDIAL; call = null; } return;
    }
    if (today.called || now < talk + 1 || now < ends) return; const h = G.ai.hunters.list.find((a) => a.name === 'Gary' && a.alive && !a.launchedAt && a.detect < 0.12 && near(a, 40) && !near(a, 9)); if (!h) return; today.called = true;
    if (G.run.roster.gary?.launched) m.n ||= m.i ? 0 : 1; else if (m.n) return; const sorry = m.i ? CUT_OFF[m.cut || 'late'].map((t) => fill(t, { what: INTO[memo().gary?.how] })).filter(Boolean) : []; call = { h, sorry: sorry[(m.cuts = (m.cuts || 0) + 1) % sorry.length], at: now + 0.4 };
  }

  // ---------- the end ----------
  E.on('player:death', () => { queue = []; hangUp('seen'); });            // nobody talks over this
  E.on('mounted', ({ entry, killer }) => {
    queue = []; call = null; const run = G.run; if (!run) return; const key = 'mounted_' + killer?.id, wild = /wolves|bear|luck/i.test(entry?.by || ''); offer(killer && LINES[key] && R.chance(0.7) ? key : wild ? 'mounted_wild' : 'mounted', { prio: 9, planned: true, delay: 2.4, ttl: 20, vars: { who: killer?.name, calf: run.daily ? '' : run.calves[0]?.name, snow: run.season === 1 ? 'snow' : '' } });
    if (run.daily || (!run.calves.length && !run.cows.some((c) => c.pregnant))) offer('end', { prio: 8, planned: true, delay: 9.5, ttl: 30 });
  });

  /** Runs once per frame, however often it is called. */
  S.update = () => {
    if (G.frame === frame) return; frame = G.frame; if (G.state === 'modal') { still += G.rdt; return; } const now = G.real, mounted = G.state === 'mounted'; if (!mounted && !live()) return; if (still) resume(now); if (P.locked) busy = now + 1;
    if (!mounted && now > tick) { tick = now + 0.25; look(now); voicemail(now); } if (queue.length) flush(now);
  };
  G.until(() => { S.update(); return false; }); return S;
}
