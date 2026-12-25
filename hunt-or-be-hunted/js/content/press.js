// Everything that is printed: the front page after each day, the plaque under your head, the obituary, the words to share.
// This file reads the day, decides what the story is and fills in the names. The words are in paper.js, the facts come from the narrator's
// diary (day.stats.events). The same day always prints the same page. What earlier editions said is kept in run.memo.paper, so nothing is printed twice.
import { RNG, hashStr, lerp } from '../core/math.js';
import { TERRITORIES } from '../world/layout.js';
import { HUNTERS, FAMILY, inSentence, isShe, kin } from './hunters.js';
import { LOOT } from './loot.js';
import { FACTS } from './lines.js';
import { landingKind, landingAt, landingThe } from './landings.js';
import * as W from './paper.js';

// ---------- numbers, times and names in newspaper style ----------
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'], SEASON = ['Autumn', 'Winter', 'Spring', 'Summer'];
const HUNTER_ID = Object.fromEntries(Object.values(HUNTERS).flatMap((h) => [h, ...(FAMILY[h.id] || [])].map((q) => [q.name, h.id])));
const num = (n) => NUM[Math.round(n)] || String(Math.round(n)), cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s), nth = (n) => NTH[n] || n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'), a = (noun) => noun && (/^[aeiou]/i.test(noun) ? 'an ' : 'a ') + noun;
/** A count that goes in front of a plural. One of something is another sentence. */
const plural = (n) => (n > 1 ? num(n) : undefined);
const clock = (h) => { const q = Math.round(h * 2) / 2, n = Math.floor(q) % 12; return q % 1 ? 'half past ' + (n ? NUM[n] : 'twelve') : q === 12 ? 'noon' : n ? NUM[n] : 'midnight'; };
const NOUN = Object.fromEntries(LOOT.map((l) => [l.id, l.noun])), SHORT = { 'Two-Beer Terry': 'Terry', 'Chad Buckmaster': 'Chad', 'Whispering Walt': 'Walt', 'Big Dale': 'Dale', 'Officer Pam': 'Pam', 'Uncle Rick': 'Rick', 'Slippery Pete': 'Pete' }, NAMED = { deb: 90, kyles: 80, chad: 78, ranger: 78, dale: 76, caller: 72, terry: 70, tracker: 68, poacher: 68 };
const list = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]), PAIR = /^The .*s$/;
/** Everybody who was on the list, by name: the daily hunt brings people who are only here for a day. */
let people = {};
/** Pronouns and verb endings. The Kyles are two men. */
function grammar(who, id = HUNTER_ID[who]) { const v = PAIR.test(who) ? { he: 'they', him: 'them', his: 'their', s: '', es: '', ies: 'y', is: 'are', has: 'have', was: 'were', does: 'do' } : { ...(isShe(people[who] || { name: who, id }) ? { he: 'she', him: 'her', his: 'her', man: 'woman' } : { he: 'he', him: 'him', his: 'his', man: 'man' }), s: 's', es: 'es', ies: 'ies', is: 'is', has: 'has', was: 'was', does: 'does' }; return { ...v, He: cap(v.he), His: cap(v.his), Man: cap(v.man) }; }

/** What each {word} stands for. c is the day, seen from the person the line is about (c.f, his flight). undefined: the line cannot be used. */
const WORD = {
  who: (c) => c.f?.who, m: (c) => (c.f?.m >= 1.5 ? Math.round(c.f.m) : undefined), less: (c) => (c.f?.m > 4 ? Math.round(c.f.m) - 2 : undefined), rest: (c) => (c.f?.m > 14 ? Math.round(c.f.m) - 9 : undefined), air: (c) => (c.f?.air >= 1.5 ? num(c.f.air) : undefined), time: (c) => (c.f?.at === undefined ? undefined : clock(c.f.at)), job: (c) => { const l = c.f && (W.JOB[c.f.persona] || W.JOB[c.f.id] || W.JOB.rookie); return l && l[hashStr(c.f.who) % l.length]; },
  M: (c) => c.name, n: (c) => plural(c.n), N: (c) => cap(plural(c.n)), combo: (c) => num(c.f?.combo || 0), C: (c) => cap(num(c.f?.combo || 0)), two: (c) => c.two, three: (c) => c.three, elder: (c) => c.elder, his2: (c) => (c.two ? grammar(c.two).his : undefined), all: (c) => (c.names.length > 1 && c.names.length < 7 ? list(c.names) : undefined), first: (c) => c.first, last: (c) => (c.last !== c.first ? c.last : undefined), hit: (c) => c.hit, mate1: (c) => c.mates?.[0], mate2: (c) => c.mates?.[1],
  gth: (c) => nth(c.garyN), garys: (c) => num(c.garys), pins: (c) => num(c.f?.bowled || 0), Fell: (c) => cap(num((c.f?.bowled || 0) + 1)), gcost: (c) => (c.f?.m > 1 ? '$' + (412 / c.f.m).toFixed(2) : undefined), rival: (c) => c.rival, land: (c) => c.place, ownedw: (c) => plural(c.owned), cow: (c) => c.cow, snub: (c) => c.snub, calf: (c) => c.calf, calves: (c) => plural(c.calves), mother: (c) => c.mother, prodigy: (c) => c.prodigy, pro_hit: (c) => c.proHit, goosem: (c) => c.gooseM, robbed: (c) => c.robbed,
  smashed: (c) => plural(c.smashed), Smashed: (c) => cap(plural(c.smashed)), shots: (c) => plural(c.shots), Shots: (c) => cap(plural(c.shots)), hits: (c) => plural(c.hits), Hits: (c) => cap(plural(c.hits)), bonks: (c) => plural(c.bonks), kg: (c) => c.kg, father: (c) => c.father, avenged: (c) => c.avenged, loot: (c) => a(c.loot), total: (c) => c.total, permits: (c) => plural(c.permits), sum: (c) => c.sum || undefined,
  esc: (c) => c.esc, he3: (c) => (c.esc ? grammar(c.esc).he : undefined), his3: (c) => (c.esc ? grammar(c.esc).his : undefined), escn: (c) => plural(c.escn), Escn: (c) => cap(plural(c.escn)), pic: (c) => c.pic?.name, picm: (c) => (c.pic?.dist >= 1.5 ? Math.round(c.pic.dist) : undefined), PicHe: (c) => (c.pic ? grammar(c.pic.name).He : undefined), picHis: (c) => (c.pic ? grammar(c.pic.name).his : undefined), headline: (c) => c.headline, total_n: (c) => c.n, total_flights: (c) => c.flights.length, m1: (c) => (c.f?.m1 ? Math.round(c.f.m1) : undefined), total_shots: (c) => c.shots, total_smashed: (c) => c.smashed, total_bonks: (c) => c.bonks, total_plants: (c) => c.plants, total_permits: (c) => c.permits, total_esc: (c) => c.escn, fact: (c) => c.R.pick(FACTS),
  onthing: (c) => landingAt(c.on), thing: (c) => landingThe(c.on), phone: (c) => c.phone?.name, fans: (c) => c.phone?.fans?.toLocaleString('en-US'), likes: (c) => c.phone?.likes?.toLocaleString('en-US'),
};
for (const k of ['he', 'him', 'his', 'man', 's', 'es', 'ies', 'is', 'has', 'was', 'does', 'He', 'His', 'Man']) WORD[k] = (c) => (c.f ? grammar(c.f.who, c.f.id)[k] : undefined);

/** Put the words into a line. null if one of them is missing today. later: he has been introduced, so his short name will do. */
function fill(text, c, later = false) {
  let ok = true, met = later; const s = text.replace(/\{(\w+)\}/g, (_, k) => { let v = WORD[k] ? WORD[k](c) : c[k]; if (v === undefined || v === null) ok = false; if (k === 'who') { if (met) v = SHORT[v] || v; met = true; } return v; });
  return ok ? cap(inSentence(s)) : null;
}
/** A line is a string, or [condition, string]. */
const textOf = (x) => (typeof x === 'string' ? x : x[1]), fits = (x, c) => typeof x === 'string' || !!x[0](c);

// ---------- reading the day ----------
/** Where a flight ended: land is the general kind, on is the thing he landed on. */
const USUAL = { potty: 'portaPotty', vehicle: 'truck', tent: 'tent' }, landed = (id, on) => { const land = landingKind(id || 'ground'); return { land, on: on || (land === id ? USUAL[id] : id) }; };
/** Without a diary there is still the list of who was launched. */
const guess = (day) => (day.list || []).filter((e) => e.status === 'launched').map((e, i, l) => ({ id: e.id, persona: e.persona, who: e.name, m: e.name === day.stats.bestName ? day.stats.best : 14, air: 2, land: e.name === day.stats.bestName ? day.stats.bestLanding || 'ground' : 'ground', combo: 1, bowled: 0, t: (day.len || 300) * ((i + 1) / (l.length + 1)) }));
function read({ day, run, photo, film }) {
  people = Object.fromEntries((day.list || []).map((e) => [e.name, e]));
  const s = day.stats || {}, log = s.events || [], all = (k) => log.filter((e) => e.k === k), lastOf = (k) => all(k).pop(), ids = all('loot').map((e) => e.id), R = new RNG(hashStr([run.seed, run.gen, run.stats?.days, run.year, day.season].join(' ')));
  const flights = (all('launch').length ? all('launch') : guess(day)).map((f) => ({ ...f, ...landed(f.land, f.on), at: day.len ? lerp(day.h0 ?? 7, day.h1 ?? 19, f.t / day.len) : undefined })), far = flights.slice().sort((p, q) => q.m - p.m), names = [...new Set(far.map((f) => f.who))], away = (day.list || []).filter((e) => e.status !== 'launched' && e.name && !names.includes(e.name)), land = lastOf('land'), won = all('rival').filter((e) => e.won).pop(), born = all('calf'), rob = lastOf('robbed'), child = lastOf('prodigy'), post = lastOf('selfie'), clip = photo && film?.clip?.rec !== photo.rec ? photo : film?.clip || photo;
  const c = {
    R, day, run, name: run.name, season: day.season || 0, days: run.stats?.days || 0, total: run.stats?.hunters || 0, owned: run.owned?.length || 1, mayor: !!run.mayor, father: run.gen > 1 ? run.father : undefined, flights, far, names, best: far[0], n: names.length || s.hunters || 0, first: flights[0]?.who, last: flights[flights.length - 1]?.who, two: names[1], three: names[2], sum: Math.round(far.reduce((t, f) => t + f.m, 0)), permits: (day.list || []).length,
    cleared: !!day.cleared, perfect: !!day.perfect, record: !!far[0] && all('record').some((e) => e.who === far[0].who), avenged: lastOf('avenged')?.who, garyN: day.twist?.id === 'gary' ? 1 : run.roster?.gary?.launched || 0, twist: day.twist?.id, garys: names.filter((w) => /Gary/.test(w)).length, mocked: far.find((f) => all('mock').some((e) => e.who === f.who)), rubbed: all('rub').length > 0, rival: won?.who || land?.who, place: land && (TERRITORIES[land.zone]?.name || '').replace(/^The /, 'the '), cow: lastOf('cow')?.who, snub: lastOf('snub')?.who, calf: born[0]?.who, mother: born[0]?.mother, calves: born.length, prodigy: child?.who, proHit: child?.hit, goose: all('goose').length, gooseM: Math.round(Math.max(0, ...all('goose').map((e) => e.m))), robbed: rob?.what,
    smashed: s.smashed || 0, shots: s.shots || 0, hits: log.length ? all('hurt').filter((e) => e.how === 'bullet').length : Math.min(s.hitsTaken || 0, s.shots || 0), deflect: s.deflects || 0, bonks: s.bonks || 0, plants: Math.round(s.eaten || 0), kg: Math.round(s.kg || 0), predators: all('predator').length, licks: all('lick').length, stuck: all('stuck').length > 0, selfies: all('selfie').length, phone: post, bear: all('predator').some((e) => e.what === 'bear'), alarm: all('alarm').length > 0, sky: s.sky, esc: away.length ? away[run.stats?.days % away.length || 0].name : undefined, escn: away.length, has: (id) => ids.includes(id), loot: ids.length ? NOUN[ids[ids.length - 1]] : NOUN[s.wearing?.[0]], lootNews: ids.length > 0,
    pottyNews: flights.some((f) => f.land === 'potty') || all('smash').some((e) => /potty|toilet|outhouse/i.test(e.what)), flew: (id) => flights.some((f) => f.id === id), met: (persona) => flights.some((f) => f.persona === persona) || !!run.memo?.cast?.[persona], landed: (...where) => far.find((f) => where.includes(f.land)), by: (id) => far.find((f) => f.id === id),
    pic: clip?.name ? { name: clip.name, dist: clip.dist || 0, land: far.find((f) => f.who === clip.name && Math.abs(f.m - clip.dist) < 1.5)?.land || landingKind(clip.landing || 'ground') } : null,
  };
  if (c.record && !won && land) c.rival = land.who; c.named = flights.filter((f) => NAMED[f.id]).sort((p, q) => NAMED[q.id] - NAMED[p.id])[0]; const odd = far.filter((f) => f.persona); c.character = odd.find((f) => !run.memo?.paper?.past.used.includes(hashStr('persona ' + f.persona))) || odd[0]; c.bowler = far.find((f) => f.bowled); if (c.bowler) c.hit = flights.filter((f) => f.how === 'body' && f.who !== c.bowler.who).sort((p, q) => Math.abs(p.t - c.bowler.t) - Math.abs(q.t - c.bowler.t))[0]?.who;
  // the longest run of hits: whoever was last in it, and the ones just before
  const top = flights.reduce((b, f) => (f.combo > (b?.combo || 2) ? f : b), null); if (top) { const i = flights.indexOf(top), mates = [...new Set(flights.slice(Math.max(0, i - top.combo + 1), i).map((f) => f.who))].filter((w) => w !== top.who); c.mates = mates; c.leader = { ...top, combo: mates.length + 1 }; }
  // somebody who stood up again too early
  const twice = names.map((w) => flights.filter((f) => f.who === w)).filter((l) => l.length > 1).sort((p, q) => q.length - p.length)[0]; if (twice) c.again = { ...twice[1], m1: twice[0].m, times: twice.length };
  return c;
}
/** The same day from one person's point of view. */
const focus = (c, f) => { const k = Object.create(c); k.f = f; if (f) { const o = c.names.filter((w) => w !== f.who); Object.assign(k, { id: f.id, hunts: !['camper', 'ranger'].includes(f.id), persona: f.persona, elder: kin({ id: f.id, name: f.who }) && HUNTERS[f.id].name, land: f.land, on: f.on, m: f.m, bowled: f.bowled, combo: f.combo, two: o[0], three: o[1] }); } return k; };

// ---------- choosing ----------
const PEOPLE = ['Norm', 'Bev', 'Pettibone', 'Tobias', 'Pell', 'Strand', 'Crumb', 'Linda', 'Colin'], DAY = new Set(['cleared', 'perfect', 'many', 'few', 'none', 'debut', 'season', 'heir', 'mayor']), KEEP = 260;
/** What earlier editions said. Asking for the same day again does not count as another edition. */
function archive(run) {
  const no = `${run.gen}.${run.stats?.days}.${run.season}`, m = (run.memo ??= {}); let A = m.paper; if (!A) A = m.paper = { no, past: { used: [], leads: [], parts: {}, gen: 0 }, now: null };
  if (A.no !== no) { const p = A.past, n = A.now; if (n) A.past = { used: p.used.concat(n.used).slice(-KEEP), leads: [n.lead, ...p.leads].slice(0, 5), parts: { ...p.parts, ...n.parts }, gen: n.gen }; A.no = no; }
  A.now = { used: [], lead: '', parts: {}, gen: run.gen }; return A;
}
/** Hands out lines: ones that make sense today, that were not printed before, and that do not quote the same witness twice on one page. */
function editor(c, A) {
  const seen = new Set(A.past.used), quoted = new Set(), note = (h) => { seen.add(h); A.now.used.push(h); };
  const pick = (lines, k = c, { max = 999, later = false } = {}) => {
    const ok = []; for (const x of lines) { if (!fits(x, k)) continue; const s = fill(textOf(x), k, later); if (s && s.length <= max) ok.push([hashStr(textOf(x)), s]); } if (!ok.length) return '';
    let left = ok.filter(([h]) => !seen.has(h)); if (!left.length) left = ok; const other = left.filter(([, s]) => !PEOPLE.some((p) => quoted.has(p) && s.includes(p))); if (other.length) left = other;
    const [h, s] = c.R.pick(left); note(h); for (const p of PEOPLE) if (s.includes(p)) quoted.add(p); return s;
  };
  return { pick, note, seen, several(lines, n, k, o) { const out = []; for (let i = 0; i < n * 2 && out.length < n; i++) { const s = pick(lines, k, o); if (s && !out.includes(s)) out.push(s); } return out; } };
}
/** Everything that happened, best story first. What led the last few papers has to be better to lead again. */
function rank(c, A) {
  const out = []; c.debut = c.days <= 1 && !c.father && !c.run.daily; c.heir = !!c.father && A.past.gen !== c.run.gen; c.gary = c.flew('gary');
  for (const s of W.STORIES) { const f = s.who ? s.who(c) : c.best; if (s.who && !f) continue; const k = focus(c, f), n = s.score(k); if (!(n > 0)) continue; const ago = A.past.leads.indexOf(s.id); out.push({ s, k, one: !!s.who || s.id === 'far', score: n + c.R.range(-11, 11) - (ago < 0 ? 0 : [48, 30, 18, 9, 5][ago]) }); } return out.sort((p, q) => q.score - p.score);
}

// ---------- the front page ----------
/**
 * ctx = {day (director day with stats), run, photo ({name, dist, landing} | null), film ({clip} | null), entry (hall entry: the edition about your death)}
 * -> {paper, tagline, date, price, special, weather, headline, deck, caption, lead:[paragraphs], side:[{title, body}], quote:{text, by}, classifieds:[string], ad:{title, body}}, and nextHeadline in the edition about your death
 */
export function frontPage(ctx) {
  const run = ctx.run || { name: 'Moose', stats: {}, seed: 1 }, day = ctx.day || { stats: {}, list: [], season: run.season || 0 }, c = read({ ...ctx, day, run }), A = archive(run), E = editor(c, A), { pick } = E; if (ctx.entry) return lastPage(c, ctx.entry, E);
  const all = rank(c, A), top = all[0], { heads, decks, open, more } = top.s, k = top.k; A.now.lead = top.s.id; if (k.persona) E.note(hashStr('persona ' + k.persona));
  const headline = pick(heads, k), deck = pick(decks, k, { max: 132 }), lead = [pick(open, k), pick(more, k, { later: true }), pick(W.TAILS, k, { later: true })].filter(Boolean);
  const side = [...second(all, top, E), ...serials(c, A, k)]; for (const [title, lines] of c.R.shuffle(W.BOXES.slice())) { if (side.length > 4) break; const body = pick(lines, focus(c, c.best), { max: 190 }); if (body) side.push({ title, body }); }
  const ad = c.R.pick(W.ADS.filter(([name]) => !E.seen.has(hashStr(name)))) || c.R.pick(W.ADS); E.note(hashStr(ad[0]));
  return {
    paper: W.PAPER, tagline: pick(W.TAGLINES), date: `${SEASON[c.season]}, year ${day.year || run.year || 1}`, price: pick(W.PRICES), special: special(c), weather: pick(W.WEATHER[c.twist] || W.WEATHER[c.sky] || W.WEATHER.any[c.season]), headline, deck, lead, side, quote: quote(c, k, E, lead.concat(side.map((q) => q.body)).join(' ')),
    classifieds: E.several(W.CLASSIFIEDS, 6, focus(c, c.best), { max: 130 }), ad: { title: ad[0], body: ad[1] }, caption: caption(c, E),      // last: the reader may pick another picture, and then only this may change
  };
}
/** Something else that happened, or somebody else it happened to. */
function second(all, top, { pick }) {
  const day = DAY.has(top.s.id), q = all.find((o) => o !== top && o.score > 34 && !(DAY.has(o.s.id) && (day || o.k.f === top.k.f)) && !(o.one && o.k.f === top.k.f)); if (!q) return [];
  return [{ title: pick(q.s.heads, q.k, { max: 54 }) || pick(q.s.heads, q.k), body: pick(q.s.open, q.k, { max: 210 }) || `${pick(q.s.decks, q.k)}.` }];
}
/** One or two of the stories that run for days. News first, but not about somebody who has the front page already. */
function serials(c, A, k) {
  const R = c.R, told = (q) => A.past.parts[q.id] || 0, part = (q) => { const x = q.text[told(q)]; return Array.isArray(x) && typeof x[0] === 'string' ? x[hashStr(`${c.run.seed} ${q.id}`) % x.length] : x; }, due = W.SERIALS.filter((q) => part(q) !== undefined && q.on(c, told(q)) && fits(part(q), c)), news = due.filter((q) => q.news && q.about !== k.id), rest = due.filter((q) => !q.news).sort((p, q) => told(p) - told(q)), out = [];
  if (news.length) out.push(news.find((q) => told(q) > 0) || R.pick(news)); if (rest.length && (!news.length || R.chance(0.5))) out.push(R.chance(0.6) ? rest[0] : R.pick(rest));
  return out.map((q) => { const body = textOf(part(q)); A.now.parts[q.id] = told(q) + 1; return { title: q.title, body }; });
}
/** The person the story is about, if they have something new to say, or else somebody who saw it. page: what has been printed so far. */
function quote(c, k, { pick, note, seen }, page) {
  const single = (t) => t.replace(/"/g, '\''), fresh = (x) => !seen.has(hashStr(textOf(x))), f = k.f, said = f && (W.SAID[f.persona] || W.SAID[f.id])?.filter(fresh); if (said?.length && !c.R.chance(0.22)) { const text = pick(said, k, { max: 78 }) || pick(said, k), from = [...(W.FROM[f.id] || W.FROM.any), ...(W.FROM[f.land] || [])]; if (text && !page.includes(text)) return { text: single(text), by: `${fill('{who}', k)}, ${c.R.pick(from)}` }; }
  const ok = W.WITNESS.filter(([text, who, , test]) => (!test || test(k)) && !page.includes(who.split(',')[0].split(' ').pop()) && fill(text, k)); if (!ok.length) return null; const left = ok.filter(fresh), [text, who, what] = c.R.pick(left.length ? left : ok); note(hashStr(text)); return { text: single(fill(text, k)), by: `${who}, ${what}` };
}
const special = (c) => (c.avenged ? 'Family edition' : c.record && c.best.m >= 75 ? 'Record edition' : c.perfect ? 'Perfect day edition' : c.cleared && c.n > 5 ? 'Get-well edition' : '');
function caption(c, { pick }) { const p = c.pic; if (!p) return pick(W.CAPTIONS.none); const own = [...(W.CAPTIONS[p.land] || []), ...(p.dist > 45 ? W.CAPTIONS.far : [])]; return pick(own.length && c.R.chance(0.6) ? own : W.CAPTIONS.any, c, { max: 150 }) || pick(W.CAPTIONS.any); }

/** The edition after the last day. */
function lastPage(c, e, { pick, several }) {
  const heirs = !c.run.daily && (c.run.calves?.length || c.run.cows?.some((q) => q.pregnant)), k = Object.assign(Object.create(c), obituaryWords(e, c.run)), D = W.DEATH;
  const some = (l, n) => { const ok = l.filter(([, , test]) => !test || test(k)).map(([s, t]) => [fill(s, k), fill(t, k)]).filter(([s, t]) => s && t), out = []; while (ok.length && out.length < n) out.push(ok.splice(c.R.int(0, ok.length - 1), 1)[0]); return out; }, [text, by] = some(W.DEATH_QUOTES, 1)[0];
  return {
    paper: W.PAPER, tagline: pick(D.taglines), date: `${SEASON[e.season || 0]}, year ${e.year || 1}`, price: pick(D.prices), special: 'Black edition', weather: pick(D.weather), headline: pick(k.wild ? D.wild : D.heads, k), deck: pick(D.decks, k), caption: pick(c.pic ? D.photo : D.drawn, k), lead: [pick(D.open, k), pick(D.more, k), pick(heirs ? D.heir : D.none, k)].filter(Boolean),
    side: [{ title: 'In memory', body: obituary(e, c.run).text.slice(1, 3).join(' ') }, ...some(W.DEATH_BOXES, 3).map(([title, body]) => ({ title, body }))], quote: { text, by }, classifieds: several(D.classifieds, 5), ad: { title: W.ADS[3][0], body: W.ADS[3][1] }, nextHeadline: pick(heirs ? D.next : D.last, k),
  };
}

// ---------- brass, black borders and bragging ----------
/** Nobody shot him. flow.js calls it 'Wolves', 'A bear' or 'Bad luck'. */
const isWild = (by) => !HUNTER_ID[by] && /wolves|bear|luck/i.test(by || '');
function obituaryWords(e, run) { const heir = run?.calves?.[0]?.name; return { M: e.name, by: e.by, hunters: e.hunters || 0, best: Math.round(e.best || 0), bestName: e.bestName || undefined, years: num(e.year || 1), age: e.year > 1 ? num(e.year) + ' years' : 'one year', total: e.hunters ? num(e.hunters) : undefined, Total: e.hunters ? cap(num(e.hunters)) : undefined, wild: isWild(e.by), Attend: cap(num(Math.max(1, Math.round((e.hunters || 1) * 0.8)))), meadows: run?.owned?.length > 1 ? num(run.owned.length) + ' meadows' : 'one meadow', heirs: heir }; }
/** e = hall entry {name, gen, year, season, hunters, best, bestName, by, when}. -> [name, who did it, what he had done, a word to the guests] */
export function plaque(e) {
  const R = new RNG(hashStr([e.name, e.by, e.hunters, e.when].join(' '))), P = W.PLAQUE, k = obituaryWords(e), by = String(e.by || ''), who = HUNTER_ID[by] || (/wol/i.test(by) ? 'wolves' : /bear/i.test(by) ? 'bear' : /luck/i.test(by) || !by ? 'luck' : 'any'), get = (l) => { const ok = l.filter((x) => fits(x, e)).map((x) => brass(textOf(x), k)).filter(Boolean); return ok.length ? R.pick(ok) : ''; };
  return [e.name, get(P[who] || P.any), get(P.did), get(/wolves|bear|luck/.test(who) ? P.park : P.guests)].filter(Boolean);
}
/** Like fill(), but every word comes from one plain object. */
function brass(text, k) { let ok = true; const s = text.replace(/\{(\w+)\}/g, (_, q) => { if (k[q] === undefined || k[q] === '') ok = false; return k[q]; }); return ok ? cap(inSentence(s)) : null; }
/** -> {title, text: [paragraphs]} for the family Bible. run is optional. */
export function obituary(e, run) { const R = new RNG(hashStr(`obituary ${e.name} ${e.when}`)), k = obituaryWords(e, run), O = W.OBITUARY, get = (l) => { const ok = l.filter((x) => fits(x, k)).map((x) => brass(textOf(x), k)).filter(Boolean); return ok.length ? R.pick(ok) : ''; }; return { title: get(O.title), text: [get(O.first), get(O.second), get(O.third), get(O.last)].filter(Boolean) }; }
/** What to send to a friend. kind: 'day' | 'death' | 'launch' | 'daily'. ctx as for frontPage, plus rec (a launch or photo) or entry (hall entry). Two or three short lines, then the name of the game. */
export function shareText(kind, ctx = {}) {
  const run = ctx.run || { name: 'Moose', stats: {} }, e = ctx.entry, r = ctx.rec, day = ctx.day; let k;
  if (e) k = obituaryWords(e, run); else { const c = read({ ...ctx, run, day: day || { stats: {}, list: [], season: 0 } }), f = r ? { who: r.name || r.who, m: r.dist ?? r.m ?? 0, id: r.actor?.def?.id || HUNTER_ID[r.name || r.who], ...landed(r.landing || r.land, r.on) } : c.best; k = focus(c, f); k.headline = ctx.headline; }
  const R = new RNG(hashStr([kind, run.seed, run.stats?.days, e?.name, r?.name, Math.round(r?.dist || 0)].join(' '))), get = (l) => l.filter((x) => fits(x, k)).map((x) => (e ? brass(textOf(x), k) : fill(textOf(x), k))).filter(Boolean);
  const twist = kind === 'daily' && R.pick(get(W.SHARE.twist)), all = W.SHARE[kind] || W.SHARE.day, own = kind === 'launch' ? get(all.filter((x) => typeof x !== 'string' && x[0] !== W.hunting)) : [], lines = own.length && R.chance(0.7) ? own : get(all); return `${twist ? twist + '\nSame day for everyone. Your turn.' : lines.length ? R.pick(lines) : `${run.name} was here.`}\nHunt or be Hunted`;
}
