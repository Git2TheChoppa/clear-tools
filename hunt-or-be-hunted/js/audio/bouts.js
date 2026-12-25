// Two bulls, heard. Which noise belongs to which moment of a fight, what has to be quiet for it, and what the band plays meanwhile.
// The test for all of it: with your eyes shut you know where he is, when to step aside, and when it is your turn.
// The cows live here as well. They have the same hooves and better manners.
import { clamp, lerp } from './dsp.js';
import { fight, notes, stare } from './music/tunes.js';

const rnd = (a = 0, b = 1) => a + (b - a) * Math.random(), smooth = (k) => { const x = clamp(k); return x * x * (3 - 2 * x); };

// ---------- what is cooked, in which order ----------
/** Asked for as soon as a bull is near. With the first three a fight can be followed, the rest comes behind them in the order in which it is needed. */
const NEAR = ['dig', 'point', 'wham', 'gasp', 'plough', 'pass', 'gore', 'cork', 'bawl', 'clack', 'grind', 'j_cowbell', 'drone@31', 'shed', 'thin@86', 'heart'];
/** What only one of them needs. */
const HIS = { 4: ['tinks', 'thudHard'], 6: ['frog'], 7: ['thudSnow'] };
/** And what a cow needs, before she has made up her mind to give you anything. */
const HERS = ['pock', 'fall', 'droop', 'hoofhit', 'plough', 'wham', 'pins', 'calf'];

// ---------- what the band plays ----------
/** The war drums by themselves (level 0, and 1 when somebody is down to his last point), or with everybody else (2). */
const WAR = { ...fight, layers: fight.layers.map((l) => (l.drum ? l : { ...l, at: 2 })) };
/** The step on which that tune comes down: hunt, or be hun-TED. A bull on his way arrives on it. */
const TED = 11, STEP = 60 / fight.bpm / fight.steps;
/** Your turn. One banjo asks what everybody knows the answer to, and then it waits, clearing its throat now and then. */
const rest = (n) => Array(n).fill('.').join(' '), TURN = { bpm: 160, steps: 4, len: 96, layers: [{ inst: 'banjo', at: 0, g: 1.5, pan: 0, wet: 0.3, seq: notes(`G4! - - - D4 - D4 - /E4! - - - D4! - - - ${rest(20)} D4, - - - ${rest(16)} B3, - D4, - ${rest(36)}`) }] };
/** Two bits. Only somebody who has just hit a bull gets to hear them, and every time a little higher. */
const BITS = [66, 67], HIGHER = [0, 2, 4, 5, 7];
/** A man on his way back and forth climbs this ladder, one rung for every time you give him back. Hers is always a fourth below yours, so yours sounds like the last word. She never lets you have it. */
const RUNGS = [0, 2, 4, 7, 9, 12, 14, 16, 19], rung = (n, mine) => RUNGS[clamp(n - 1, 0, RUNGS.length - 1)] - (mine ? 0 : 5);

export function createBouts(G, A, bank, V, band, talk, { on, me, at, low, from, side, surface, junk, after }) {
  const B = {}, P = () => G.player, rival = () => G.fight?.rival || null;
  let turns = 0, clashes = 0, lofts = 0, froze = false, fresh = false, step = 0, foot = 0, heart = 0, owed = 1, strain = 0, wind = 0, gust = 0, string = 0, hum = 0, wool = 0, scout = 0, hush = 0, still = 0, frog = -9, whistle = 0, slide = 1;
  let furrow = null, cry = null, gone = null, word = null, kid = null, brakes = null, lips = null, lady = null;      // what goes on for a while: his nose in the ground, his voice in the air, his shadow over your ears, his last sentence. A calf in the air, your own four feet, what the man between two moose is saying, and which of them carries further than usual
  /** The bull you are fighting. Whatever is done to him is heard here and nowhere else. */
  B.mine = (a) => !!a && a === rival();
  /** Heavy bulls are lower in everything they do. */
  const deep = (a) => clamp(Math.pow(430 / (a?.rival?.mass || 430), 0.4), 0.8, 1.18), hoof = () => `hoof_${surface(P().pos.x, P().pos.z)}`, key = () => HIGHER[Math.min(HIGHER.length, Math.max(1, turns)) - 1];
  /** Blows do not bend with slow motion. A crack that bends is a yawn. */
  const blow = (name, gain = 1, o) => me(name, gain, { bend: false, ...o }), quiet = (music, bed, secs, back = 0.6) => { A.duck('music', music, secs, back); A.duck('bed', bed, secs, back * 2); };
  const ask = (prio, a) => { for (const n of [...NEAR, ...(HIS[a?.rival?.t] || [])]) bank.want(n, prio); }, askHers = (prio) => { for (const n of HERS) bank.want(n, prio); };
  /** He gets to finish his sentence. Nobody plays a note before that, and nobody waits for ever. */
  const hear = (a, min, max, then) => { if (!a) return; word = { a, min, max, then, t: 0, gap: 0, heard: false }; band.mum = true; }, voice = (a) => V.pool.find((v) => v.on && !v.name && v.track === a.pos);
  /** Whoever is in the air and in the middle of a word stops there. */
  const shut = (b, fade = 0.03) => { lips?.stop(fade); lips = null; for (const v of V.pool) if (b?.com && v.on && !v.name && v.track === b.com) V.release(v, fade); };

  // ---------- somebody loses a point ----------
  const crack = (take, x, y, z, gain = 1) => (x === undefined ? blow('point', gain, { take }) : at('point', x, y, z, gain, { take, bus: 'body', bend: false }));
  on('fight:hit', ({ n = 1, left = 1, late, self, x, y, z }) => {
    const last = left <= 0; quiet(0, last ? 0 : 0.2, last ? 1.6 : 0.5, last ? 1.5 : 0.7); junk(1, 3); if (late) { owed = n; blow('thudHard', 1, { pitch: 0.62, lp: 1500 }); blow(hoof(), 0.5, { pitch: 0.6, lp: 1200 }); return; }      // like hitting a church. It has not reached him yet
    crack(last ? 2 : n > 1 ? 1 : 0, x, y, z, self ? 0.6 : last ? 1.2 : n > 1 ? 1 : 1.15); if (!last && band.deck?.tune === TURN) BITS.forEach((m, i) => band.note('banjo', m + key(), { gain: 1.1, delay: 0.32 + 0.26 * i, wet: 0.3 }));
  });
  on('fight:tines', ({ x, y, z }) => { crack(owed > 1 ? 1 : 0, x, y, z); at('tinks', x, y, z, 1.5, { delay: 0.22, bend: false }); quiet(0, 0.1, 1.4); });
  on('fight:gore', () => { blow('gore', 1, { pan: rnd(-0.3, 0.3) }); me('grunt', 0.8, { delay: 0.09, pitch: 1.22, bend: false }); junk(1.4, 4); quiet(0.1, 0.2, 0.45); });

  // ---------- the last one ----------
  on('fight:throw', ({ rival: a, rec, x, z }) => {
    talk.hush(a, 0.02); A.duck('world', 0.12, 0.5, 1); quiet(0, 0, 1.4, 1.5); blow('wham', 1, { pan: side(x, z) * 0.4 }); junk(1.4, 5); const b = rec?.body?.com; cry?.stop(0.05); cry = b ? V.play('bawl', { track: b, bus: 'voice', delay: 0.24, doppler: 2.6, pitch: deep(a), bend: false }) : null;
  });
  on('fight:land', ({ rival: a, rec }) => {
    cry?.stop(0.03); cry = null; const p = rec?.body?.com || a?.pos; if (!p) return; at('taiko', p.x, p.y, p.z, 1, { take: 0, ref: 18, wet: 0.7, echo: 0.4, bus: 'world', pr: 10 }); at('whump', p.x, p.y, p.z, 0.75, { pitch: 0.8, ref: 14, bus: 'world', pr: 10 }); if (!rec) { low(p.x, p.z, 'thud', 1.1, { pitch: 0.75 }); low(p.x, p.z, 'branches', 0.3, { delay: 0.05 }); } hear(a, 1.6, 4.6, () => band.sting('fanfare'));
  });

  // ---------- antler to antler ----------
  on('fight:clash', ({ first, x, y, z }) => { const k = first ? 1 : 0.85; clashes++; at('clack', x, y, z, 0.75 * k, { take: 1, bend: false, bus: 'body' }); at('clack', x, y, z, 0.55 * k, { take: 3, delay: 0.016, bend: false, bus: 'body' }); blow('whump', 0.4 * k, { pitch: 0.9 }); junk(k, 4); quiet(0.1, 0.25, 0.3); });
  on('fight:gasp', ({ rival: a }) => { from(a, 'gasp', 1, { pitch: Math.sqrt(deep(a)), bend: false, bus: 'voice', up: 1.6 }); A.duck('music', 0.3, 0.38, 0.25); A.duck('world', 0.5, 0.34, 0.2); });
  on('fight:heave', ({ k = 0.5, good }) => { blow('grunt', 0.2 + 0.35 * k, { pitch: 1.12 - 0.12 * k }); blow('paw', 0.25 + 0.35 * k, { pan: -0.12, pitch: 1.1 }); blow(hoof(), 0.15 + 0.3 * k, { pan: 0.15, delay: 0.05 }); blow(hoof(), 0.15 + 0.25 * k, { pan: -0.15, delay: 0.13 }); if (good && k > 0.45) { blow('clack', 0.15 + 0.2 * k, { pitch: 0.8, delay: 0.02 }); blow('stomp', 0.15 + 0.25 * k, { delay: 0.02 }); junk(k, 3); } });
  on('fight:push', () => { me('clack', 0.35, { pitch: 1.18 }); me('whoosh', 0.4, { pitch: 1.1 }); });
  on('fight:stumble', () => { me('paw', 0.55, { pitch: 1.25, pan: -0.2 }); me('paw', 0.42, { pitch: 1.5, pan: 0.2, delay: 0.1 }); me('grunt', 0.4, { pitch: 1.5, delay: 0.12 }); });

  // ---------- he digs, he comes ----------
  /** One drum for every stroke, up a fifth by the last one. The full stop is the quiet behind it: after that he is on his way. */
  on('rival:paw', ({ x, z, actor: a, k = 1, last }) => { low(x, z, 'dig', last ? 1.1 : 0.85, { pitch: deep(a) * 2 ** ((7 * k) / 12), ref: 14, sec: last ? 0.2 : 0, bend: false }); if (B.mine(a)) A.duck('bed', last ? 0.1 : 0.35, last ? 0.4 : 0.5, 0.6); });
  on('rival:charge', () => { fresh = true; });
  on('rival:crash', ({ x, y, z, tree }) => { at(tree ? 'ram' : 'splinter', x, y, z, 0.9); at('crack', x, y, z, 0.6, { delay: 0.05 }); });
  on('fight:hop', ({ side: s = 1 }) => { me('cloth', 1, { pan: 0.3 * s }); me('whoosh', 0.25, { pitch: 1.25, pan: 0.4 * s }); });      // the two hooves are the landing
  on('fight:dodge', ({ rival: a, hair }) => { const s = -(a?.passSide || 1); gone = { h: blow('pass', hair ? 1 : 0.85, { pan: 0.85 * s, pitch: Math.sqrt(deep(a)) }), t: 0, s }; if (hair) { blow('ting', 0.55, { pitch: 1.335, delay: 0.1, wet: 0.6 }); A.duck('bed', 0.3, 0.5, 1); } });
  on('fight:stuck', ({ rival: a }) => { furrow = { a, h: from(a, 'plough', 1, { up: 0.3, ref: 8 }) }; });
  on('fight:open', () => { turns++; });
  on('fight:unstick', ({ rival: a }) => { from(a, 'cork', 0.75, { take: 0, up: 0.5 }); from(a, 'snort', 0.8, { delay: 0.3, pitch: 1.1 * deep(a) }); });

  // ---------- what they have to say ----------
  on('rival:bellow', ({ actor: a, x, y, z, crack: young }) => { const take = young ? 0 : Math.random() < 0.5 ? 1 : 3, g = take === 1 ? 0.48 : 0.8, o = { take, pitch: young ? 1.16 : 0.93 * deep(a) * rnd(0.97, 1.03), ref: 15 }; if (a?.pos) from(a, 'bellow', g, o); else at('bellow', x, y, z, g, o); });      // only the young one's voice breaks
  for (const [what, name, gain, pitch] of [['grunt', 'grunt', 0.6, 0.95], ['snort', 'snort', 0.8, 0.93], ['yelp', 'grunt', 0.8, 1.35]]) on('rival:' + what, ({ actor: a, x, y, z }) => { if (A.t - frog < 0.3) return; const o = { pitch: pitch * deep(a) * (a?.state === 'stuck' ? 1.05 + 0.1 * (a.tug || 0) : 1), ref: 9 }; if (a?.pos) from(a, name, gain, o); else at(name, x, y, z, gain, o); });
  on('rival:croak', ({ x, y, z }) => { frog = A.t; at('frog', x, y, z, 1.9, { take: 1, ref: 12, pr: 9, pitch: 0.92, bend: false }); }); on('say', ({ who, kind }) => { if (kind === 'frog') talk.hush(who); });       // that was the frog, not him. He does not even snort
  on('rival:thud', ({ x, y, z }) => at('thud', x, y, z, 0.7, { pitch: 0.85 }));

  // ---------- before and after ----------
  on('fight:challenge', ({ rival: a }) => { ask(0, a); turns = clashes = 0; A.duck('bed', 0.25, 2.2, 3); }); on('fight:start', ({ how }) => { if (how === 'again') turns = clashes = 0; });
  on('fight:racks', () => me('j_cowbell', 1.8, { take: 1, pitch: 0.9, pan: 0.1 })); on('fight:antler', ({ x, y, z }) => at('shed', x, y, z, 1, { ref: 9 }));
  on('fight:tap', () => me('clack', 0.32, { pitch: 1.4, wet: 0.1, echo: 0 })); on('fight:slip', ({ x, y, z }) => at('cork', x, y, z, 1, { take: 1 }));

  // ---------- your turn to fly ----------
  on('fight:thrown', () => { blow('whump', 0.55, { pitch: 0.88 }); me('whoosh', 0.7, { pitch: 0.62, delay: 0.07 }); me('grunt', 0.5, { pitch: 1.3, delay: 0.16 }); gust = 1; quiet(0, 0, 1, 1.5); });
  on('fight:floor', () => { gust = 0; me('thud', 0.65, { pitch: 0.78 }); me('stomp', 0.45, { pitch: 0.75 }); me('huff', 1.4, { delay: 0.05, pitch: 0.75 }); junk(1.6, 5); quiet(0, 0.1, 2.2, 1.5); [0.4, 0.62, 0.82, 1].forEach((delay, i) => me(hoof(), 0.28 + 0.12 * i, { delay, pitch: 0.82, pan: i & 1 ? 0.12 : -0.12 })); });      // and here he comes, to look at you
  on('fight:lose', ({ rival: a, fled }) => { if (!fled) hear(a, 2.5, 6, () => band.sting('whoops')); });
  on('fight:sat', () => { blow('thudSnow', 1.1, { pitch: 0.6, lp: 650 }); wool = 3; quiet(0, 0.12, 3, 0.5); });
  on('fight:up', () => { word = null; wool = Math.min(wool, 0.05); me('grunt', 0.4, { pitch: 1.05 }); me('stomp', 0.3, { delay: 0.12 }); });
  on('fight:truce', ({ rival: a }) => { from(a, 'snort', 1.1, { pitch: 0.9 * deep(a), ref: 14 }); me('snort', 0.9, { delay: 0.45 }); A.duck('bed', 0.3, 1, 1); after(1.2, () => band.truce()); });       // both of you, one after the other. Then the music changes sides
  on('fight:over', () => { furrow?.h?.stop(0.1); cry?.stop(0.2); furrow = cry = gone = null; gust = wool = 0; });

  // ---------- hind hooves ----------
  /** One of them wants something. What she says next has to be understood at any distance. */
  const listen = (a, secs) => { if (a?.pos) lady = { a, t: secs }; };
  on('cow:errand', ({ cow: a }) => { askHers(0); from(a, 'snort', 1.2, { pitch: 1.15, ref: 14 }); }); on('cow:offer', ({ cow: a }) => { askHers(-1); listen(a, 4); quiet(0.25, 0.4, 2.1); });
  on('family:fetch', ({ cow: a }) => { askHers(-1); me('bellow', 0.6, { take: 0, pitch: 1.3, sec: 0.35 }); listen(a, 3); }); on('cow:gaveup', ({ cow: a }) => from(a, 'huff', 1.4, { pitch: 1.1, ref: 9 }));
  on('cow:kick', ({ target: h, gift }) => { if (gift && h?.pos) at('whump', h.pos.x, h.pos.y + 1, h.pos.z, 0.6, { pitch: 1.2, bend: false }); });
  on('rally:serve', ({ cow, again }) => { if (!again) { lofts = 0; froze = false; } listen(cow, 5); }); on('rally:over', ({ cow }) => { listen(cow, 5); while (lofts > 1) { lofts--; band.landed(); } lofts = 0; });       // the band counts everybody who is in the air. He was only ever one
  /** Over the net. The band comes in when you give him back, and somebody joins it every time. The third one in the family plays off the wall. */
  on('rally:touch', ({ rec, who, n = 1, x, y, z }) => {
    const mine = who === P(), hers = who?.kind === 'cow', b = rec?.body; shut(b); if (mine) { band.launch(rec); lofts++; if (band.deck) band.deck.level = Math.min(4.2, 1.7 + 0.3 * n); } const o = { bend: false, bus: 'body', pitch: 2 ** ((rung(n, mine) + (band.deck?.k || 0)) / 12) };
    if (b?.com) V.play('oof', { track: b.com, bus: 'voice', pr: 9, delay: 0.03, gain: 0.6, bend: false, pitch: talk.shift(rec.actor) * (1.1 + 0.03 * Math.min(n, 8)) }); if (!mine && !hers) return at('bonk', x, y, z, 0.8, { pitch: 1.5, bend: false });
    if (mine) { blow('pock', 1, { ...o, take: 0 }); blow('smack', 0.4); junk(1, 3); A.duck('music', 0.4, 0.15, 0.4); } else { at('pock', x, y, z, 1, { ...o, take: 1, ref: 20 }); at('hoofhit', x, y, z, 0.6, { ref: 16, bend: false }); }
  });
  on('rally:home', ({ rec, n = 1 }) => { if (!rec?.actor) return; quiet(0.16, 0.12, 0.35, 0.8); blow('wham', 0.8, { pitch: 1.12 * 2 ** (Math.min(n, 5) / 24) }); blow('smack', 0.6); junk(1.4, 5); talk.launch(rec); });
  on('rally:drop', ({ rec }) => { shut(rec?.body); if (band.name === 'breakdown') band.deck.wilt(0.5); quiet(0.3, 0.4, 0.9); blow('droop', 1); me('grunt', 0.35, { delay: 0.15, pitch: 1.3 }); });
  /** To talk.js he is somebody on his way down, who has better things to do than talk. He has been up there for a while now. */
  on('say', ({ who, text, kind }) => { const r = G.rally?.rec; if (r && text && who === r.actor && kind !== 'scream') talk.record(who, String(text), (buffer) => { if (!buffer || G.rally.rec !== r) return; shut(r.body); lips = V.play(null, { buffer, track: r.body.com, up: 0.2, bus: 'voice', pr: 9, ref: 16, gain: G.rally.still ? 0.95 : 0.56, wet: 0.3, echo: 0.2, bend: false }); }); });

  // ---------- the calf ----------
  on('family:stepson', () => { [79, 83, 86].forEach((m, i) => band.note('box', m, { gain: 0.6, delay: 0.17 * i, wet: 0.6 })); A.duck('music', 0.3, 3, 1.5); });
  on('calf:throw', ({ actor: a, rec }) => { kid = a && rec?.body?.com ? { a, b: rec.body, y: rec.body.com.y } : null; blow('whump', 0.4, { pitch: 1.4 }); me('whoosh', 0.8, { pitch: 1.25 }); });      // he says the rest himself
  on('calf:land', ({ x, z, wet }) => { kid = null; if (wet) low(x, z, 'splash', 0.6, { pitch: 1.2 }); else { low(x, z, 'thud', 0.7, { pitch: 1.4, ref: 14 }); low(x, z, 'rustle', 0.7); } }); on('calf:strike', ({ hunter: h }) => h?.pos && at('pins', h.pos.x, h.pos.y + 1, h.pos.z, 1.1, { ref: 14 }));

  // ---------- arriving at a cow ----------
  on('you:flew', ({ far = 14 }) => { blow('hoofhit', 1.1); blow('whump', 0.6, { pitch: 1.05 }); me('whoosh', 0.7, { pitch: 0.7, delay: 0.06 }); me('grunt', 0.55, { pitch: 1.35, delay: 0.14 }); junk(1.4, 5); gust = 1; quiet(0, 0.1, 2 + 0.05 * far, 2); });
  on('you:floor', ({ by, feet }) => {
    gust = 0; if (feet) { me('stomp', 0.6); for (const pan of [-0.2, 0.2]) me(hoof(), 0.7, { pan, delay: 0.02 + 0.05 * (pan > 0) }); me('plough', 0.5, { pitch: 1.5, sec: 0.25 }); return; } me('thud', 0.6, { pitch: 0.86 }); me('stomp', 0.4, { pitch: 0.85 }); me('huff', 1.3, { delay: 0.05, pitch: 0.85 }); junk(1.6, 5);
    quiet(0, 0.15, 2.4, 2); [0.3, 0.55, 0.78].forEach((delay, i) => me(hoof(), 0.2 + 0.1 * i, { delay, pitch: 1.06, pan: i & 1 ? 0.12 : -0.12 })); hear(by, 1.4, 5, () => {});       // sky. Hooves. A face
  });
  on('you:up', () => me('grunt', 0.35, { pitch: 1.1 })); on('you:skid', ({ secs = 0.8 }) => { brakes = { h: me('plough', 0.9, { pitch: 1.6 }), t: 0, secs }; me('snort', 0.6, { pitch: 1.3 }); A.duck('music', 0.2, secs + 1, 1); });

  /** What the band plays at this moment, and how loud. Nothing means that nobody plays, and that it is meant. band.js asks in every frame of a fight, and says what is on. */
  band.score = (deck) => {
    const f = G.fight, a = rival(), s = a?.state; if (!a || f.phase === 'stare') return a && { tune: stare, level: 0, gain: 1.3, from: 14 };
    if (f.phase === 'lock') { const g = f.clash.ground; return { tune: WAR, level: 2, gain: 0.6 + 0.3 * Math.abs(g), from: clashes & 1 ? 0 : 32, k: clamp(Math.round(2.4 * g), -2, 3), speed: 1.06 + 0.14 * Math.abs(g) }; } if (f.phase !== 'fight') return null;
    if (a.open()) return still < 0.25 ? null : { tune: TURN, level: 0, gain: 1, k: key() };
    if (s === 'charge' || s === 'stroll') { const anew = fresh, left = TED - (anew || deck?.tune !== WAR ? 0 : deck.pos()); fresh = false; return { tune: WAR, level: 2, gain: lerp(0.4, 0.8, smooth(1 - (a.eta - 0.1) / 1.1)), anew, speed: ((a.eta > 5 || left < 0.2 ? 1.2 : clamp((left * STEP) / Math.max(0.05, a.eta), 0.5, 2.4)) * Math.max(0.02, G.rate || 1)) / A.bend }; }
    if (s === 'back' || s === 'face' || s === 'wait' || s === 'wheel') return { tune: WAR, level: Math.min(f.hud.you.left, f.hud.them.left) < 2 ? 1 : 0, gain: 0.42, from: 16 * (a.no & 3) }; return null;       // while he digs, his hoof is the drum
  };

  B.update = (real) => {
    const f = G.fight, a = rival(), play = G.state === 'play', phase = play && a ? f.phase : null, lock = phase === 'lock', done = phase === 'done';
    if ((scout -= real) <= 0) { scout = 0.5; const close = (b) => !b.removed && Math.hypot(b.pos.x - A.ear.x, b.pos.z - A.ear.z) < 60; if (play && !a) for (const b of G.ai?.moose?.rivals || []) if (close(b)) ask(0.2, b); if (play && G.rally && G.ai?.moose?.cows?.some(close)) askHers(1); }
    // his hooves: one drum each, louder and closer together the nearer he is
    const heavy = a?.state === 'stroll', coming = phase === 'fight' && (heavy || a.state === 'charge') && !a.passed, near = coming ? clamp(1 - a.eta / (heavy ? 2.6 : 1.1)) : 0;
    if (!coming) step = 0; else if ((step -= G.dt || 0) <= 0) { step = heavy ? lerp(0.5, 0.3, near) : lerp(0.2, 0.085, near); foot ^= 1; V.play('dig', { track: a.pos, up: 0.3, ref: 40, gain: lerp(heavy ? 0.4 : 0.26, 0.75, near * near), pitch: deep(a) * (foot ? 0.84 : 0.95), sec: 0.13, wet: 0.15, pr: 7 }); }
    if (!coming || G.timeScale > 0.1) heart = 0.2; else if ((heart -= real) <= 0) { heart = 1.05; [0, 1].forEach((take) => { blow('heart', 1.1 - 0.25 * take, { take, delay: 0.27 * take }); blow('dig', 0.8 - 0.25 * take, { pitch: 0.62 + 0.08 * take, lp: 900, sec: 0.2, delay: 0.27 * take }); }); }       // time stands still for you. Your heart has not been told
    // his nose in the ground, until it stops
    if (furrow) { const b = furrow.a, stuck = b === a && b.state === 'stuck'; if (stuck && b.speed > 0.05) furrow.h?.set({ pitch: 0.72 + 0.4 * clamp(b.speed / 9) }); else { furrow.h?.stop(0.04); furrow = null; if (stuck) low(b.pos.x, b.pos.z, 'thud', 0.65, { pitch: 0.8, ref: 9 }); } }
    still = phase === 'fight' && a.open() && !furrow ? still + real : 0;      // the dust settles, one breath, and then the banjo
    if (gone) { gone.t += real; gone.h?.set({ panTo: gone.s * lerp(0.85, -0.75, smooth((gone.t - 0.08) / 0.55)) }); if (gone.t > 0.8) gone = null; }
    // whoever is in the air between you whistles: up, over, and down to the note he is about to be hit on. That is when to tap. The first time he stops just above it, and waits
    const R = G.rally, leg = play ? R?.leg : null, pass = leg === 'pass', c = pass || leg === 'away' ? R.rec?.body?.com : kid?.b?.com; if (kid?.a.removed) kid = null; whistle += ((!c ? 0 : pass ? (R.still ? 0.4 : lerp(0.15, 0.55, clamp(1 - R.eta / 1.3))) : 0.16) - whistle) * Math.min(1, real * (c ? 14 : 40));
    if (c) { const y0 = pass ? P().eye.y : leg ? R.cow.pos.y + 1.4 : kid.y, up = R?.still ? 1 + 0.3 * Math.sin(R.still * 34) : clamp(3.2 * (c.y - y0), -3, 22), n = leg ? rung(R.n + (pass ? 1 : 0), pass) : 0; if (R?.still && !froze) { froze = true; shut(R.rec.body, 0.06); } slide = 2 ** ((n + up + (band.deck?.k || 0)) / 12); } if (c || whistle > 0.004) V.bed('fall', whistle < 0.01 ? 0 : whistle, { bus: 'world', tau: 0.02, pitch: slide / A.bend, pan: c ? side(c.x, c.z) * 0.6 : 0 });
    if (brakes) { const k = (brakes.t += real) / brakes.secs; if (k < 1) brakes.h?.set({ pitch: lerp(1.6, 0.8, k) }); else { brakes.h?.stop(0.06); brakes = null; me('stomp', 0.35); me('huff', 1, { delay: 0.25 }); } }
    // the push: louder the clearer it gets who is winning, and out of the way while he breathes
    const g = lock ? f.clash.ground : 0, air = lock && f.clash.gasp > 0; strain += ((air ? 0.25 : lock ? 0.5 + 0.55 * Math.abs(g) : 0) - strain) * Math.min(1, real * (air ? 24 : 9)); V.bed('grind', strain, { bus: 'world', tau: 0.05, pitch: 0.9 + 0.14 * g + (lock ? 0.12 * f.clash.load : 0) });
    // his last moment on his feet: wind and one string, which tightens while you wind up. In the air it is only wind, and it is yours
    const dread = done ? f.dread : 0; wind += ((gust ? 3.4 : done ? 1.5 : 0) - wind) * Math.min(1, real * (gust ? 9 : 1.6)); V.bed('windOpen', wind, { bus: 'body', tau: 0.08, pitch: gust ? 1.5 : 1 }); string += ((done && f.t > 0.5 ? 1 + 0.8 * dread : 0) - string) * Math.min(1, real * (done ? 2.2 : 14)); hum += ((phase === 'stare' ? 1 : 0) - hum) * Math.min(1, real * 2);
    if (string > 0.004 || hum > 0.004) A.tune(); V.bed('thin@86', 1.9 * string, { bus: 'stings', tau: 0.06, pitch: 1 + 0.06 * dread }); V.bed('drone@31', hum, { bus: 'stings', tau: 0.1 }); if ((hush -= real) <= 0) { hush = 0.4; if (done) A.duck('bed', 0.06, 0.5, 2); else if (phase === 'fight' && a.open()) A.duck('bed', 0.35, 0.5, 1.5); }
    if (lady) { const v = voice(lady.a); if (v) v.ref = Math.max(v.ref, 18); if ((lady.t -= real) <= 0 && !v) lady = null; }
    // under a bull
    if (wool > 0) { wool -= real; for (const v of V.pool) if (v.on) v.cut = wool > 0 ? Math.min(v.cut, 520) : 20000; }
    if (word) { const w = word, v = voice(w.a); w.t += real; if (v) { v.ref = Math.max(v.ref, 20); w.heard = true; w.gap = 0; } else w.gap += real; if (w.a.removed || w.t > w.max || (w.t > w.min && w.heard && w.gap > 0.3)) { word = null; band.mum = false; w.then(); } } band.mum = done || !!word;
  };
  B.clear = () => { furrow?.h?.stop(0.05); cry?.stop(0.05); brakes?.h?.stop(0.05); furrow = cry = gone = word = kid = brakes = lips = lady = null; gust = wool = lofts = 0; band.mum = false; };
  return B;
}
