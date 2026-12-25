// Every event in the game that ought to make a noise, and the noise it makes. Nothing in here changes the game.
import { clamp, lerp } from './dsp.js';
import { PLACES } from '../world/layout.js';
import { createBouts } from './bouts.js';

const rnd = (a = 0, b = 1) => a + (b - a) * Math.random(), chance = (p) => Math.random() < p, one = (l) => l[Math.floor(Math.random() * l.length)];
const HOOF = new Set(['forest', 'grass', 'road', 'rock', 'mud', 'sand', 'snow', 'water', 'planks']);

/** Things that break -> what they break like: [pattern, [sound, gain, delay] ...]. First match wins; after that it is down to the material. */
const SMASH = [
  [/potty|porta|toilet/i, ['potty', 1], ['splash', 0.45, 0.25]], [/outhouse/i, ['splinter', 1], ['potty', 0.5, 0.2]], [/dome|tent|tarp|awning|canopy|hammock|gazebo|clothes|volley/i, ['tent', 1], ['stick', 0.6, 0.12], ['cloth', 0.8, 0.3]], [/truck|\bcar\b|\bvan\b|\brv\b|camper|pickup|suv|atv|quad|wagon|sedan|trailer/i, ['crunch', 1.3], ['glass', 0.8, 0.06], ['metal', 0.75, 0.18]],
  [/cooler|lunchbox/i, ['boxes', 1], ['j_cooler', 2.4], ['glass', 0.35, 0.15]], [/kitchen|table/i, ['splinter', 0.9], ['metal', 0.6, 0.06], ['glass', 0.4, 0.12]], [/grill|barbecue|stove|barrel|drum|bucket|bin\b|trash|garbage|propane|dish|scope|burner/i, ['metal', 1], ['clang', 0.35, 0.05]], [/gnome|lantern|lamp|window|bottle|drone|cam\b|camera|\btv\b|phone|jar|bulb/i, ['glass', 1], ['metal', 0.3]],
  [/cone|barrier/i, ['j_cone', 3], ['boxes', 0.7]], [/tire/i, ['j_tire', 3], ['thud', 0.5]], [/scarecrow|bale|straw|wreath/i, ['rustle', 1.5], ['cloth', 1], ['stick', 0.6, 0.05]], [/sign|mailbox|rail\b|pole|bicycle|bike|ladder|scooter|board/i, ['crack', 0.6], ['metal', 0.7, 0.03]], [/chair|bench/i, ['j_chair', 2.6], ['splinter', 0.6]], [/canoe|kayak|boat|dinghy|dock/i, ['splinter', 1], ['boxes', 0.7]],
  [/flamingo|inflat|balloon|ball\b|ring\b|float/i, ['nearmiss', 0.35], ['cloth', 1]], [/doris|decoy|plywood|cow\b|target/i, ['splinter', 0.9], ['bonk', 0.4]], [/barn|shed|mill|deck|lumber|stack/i, ['timber', 0.8], ['splinter', 1, 0.05]], [/stand|platform|tower|crate/i, ['splinter', 1], ['stick', 0.7, 0.1]], [/pumpkin|melon|cake|pie\b|apple/i, ['splashSmall', 1], ['smack', 0.5]], [/horn/i, ['horn', 0.9], ['metal', 0.5]], [/bag|backpack|basket|carton|box/i, ['boxes', 0.9], ['cloth', 0.8]],
];
const STUFF = { wood: [['splinter', 0.9]], metal: [['metal', 0.9], ['clang', 0.25]], cloth: [['cloth', 1.3], ['stick', 0.5]], plastic: [['boxes', 0.9]], straw: [['rustle', 1.4]], stone: [['hitRock', 0.9], ['thudHard', 0.7]], ember: [['rustle', 1], ['hitDirt', 0.7]] };
const breaks = (what, material) => { const s = SMASH.find(([re]) => re.test(what)); return s ? s.slice(1) : STUFF[material] || STUFF.wood; };
/** Wildlife that is really there and in some mood or other -> [sound, gain, options] ... */
const WILD = {
  loon: [['wail', 1]], 'loon tremolo': [['tremolo', 1]], 'loon yodel': [['yodel', 1]], jay: [['jaySoft', 1]], 'jay whistle': [['jaySoft', 1.4, { take: 1 }]], 'jay chack': [['chack', 1]], 'jay squawk': [['jay', 0.6], ['flutter', 1, { take: 0 }]], 'jay peck': [['block', 0.3, { pitch: 1.9, ref: 2.5 }]],
  geese: [['honk', 0.5, { ref: 45, wet: 0.7, pitch: 1.1, pr: 2 }]], 'geese late': [['honk', 0.45, { ref: 45, wet: 0.7, pitch: 1.32, pr: 2 }]], raven: [['raven', 1]], 'raven laugh': [['raven', 1], ['raven', 0.9, { delay: 0.75, pitch: 1.08 }], ['ravenTok', 1, { delay: 1.5 }]], 'raven heckle': [['ravenTok', 1.1]], owl: [['owl', 1]],
  finch: [['flutter', 1, { take: 2, ref: 12 }], ['twitter', 1]], 'duck flush': [['flutter', 1.1, { take: 1, ref: 18 }], ['quack', 1, { take: 0 }]], duck: [['quack', 0.6, { take: 1 }]], beaver: [['splash', 0.8, { pitch: 1.2, ref: 26, echo: 0.5 }], ['hitWater', 1.2, { ref: 26 }]], squirrel: [['squirrel', 0.6]], 'squirrel scold': [['squirrel', 1.2]], 'squirrel cone': [['stick', 0.35, { delay: 0.5, pitch: 1.5 }]],
  frog: [['frog', 1]], 'frog jump': [['frog', 0.5, { pitch: 1.7 }]], 'frog plop': [['splashSmall', 0.3, { pitch: 1.5 }]], trout: [['splashSmall', 0.6, { pitch: 0.95 }]],
};
/** What comes out of your own body, and so goes up and down with the size of it. */
const OWN = new Set(['bellow', 'snort', 'grunt', 'breathIn', 'breathOut', 'sniff', 'snore', 'gulp', 'chew', 'slurp', 'stomp', 'paw', 'kick', 'shake']);
/** What the compass says it heard -> what you hear. */
const OVERHEARD = [
  [/^nothing|salt/i, ''], [/ducks/i, 'quack'], [/birds/i, 'flutter'], [/sneez/i, 'sneeze'], [/cough|clearing (his|her) throat/i, 'cough'], [/\bcan\b/i, 'can'], [/truck door|door/i, 'door'], [/\btwig|\blog\b|\bstep/i, 'twig'], [/\bbog\b/i, 'splashSmall'], [/snor|breathing/i, 'snore'], [/hiccup/i, 'hic'], [/megaphone|radio/i, 'static'], [/\bow\b|dropped|lost a boot|panic/i, 'ow'], [/ringtone|phone/i, 'j_phone'], [/zip|velcro|unwrapp|chips|deflat/i, 'cloth'], [/horn/i, 'horn'], [/\bcow|\bmoo\b/i, 'cowcall'], [/sniff/i, 'sniff'],
  [/whisper|shush|saying|narrat|apolog|humming|mutter|argument|arguing|chewing|throat|intro|sing|hmm|thank|asking/i, 'mumble'], [/tree|ladder|creak|belt|ground/i, 'treeCreak'], [/whistl/i, 'whistle'], [/thermos|clipboard|pen|selfie/i, 'click'], [/clap/i, 'clap'], [/ukulele/i, 'uke'], [/drone|blender|speaker/i, 'static'],
];

export function createFoley(G, A, bank, V, band, talk, amb) {
  const E = G.events, P = () => G.player, F = {}; let live = () => !!A.ctx && !A.asleep;
  const on = (type, fn) => E.on(type, (e) => { if (live()) fn(e || {}); });
  let stage = null; F.through = (bus) => { stage = bus; };      // another way out for everything that has a place: the replay film borrows these sounds
  const me = (F.me = (name, gain = 1, o) => V.play(name, { flat: true, bus: 'body', gain, ...o, pitch: (o?.pitch || 1) * (OWN.has(name) || name.startsWith('hoof_') ? F.heft() : 1) })), at = (name, x, y, z, gain = 1, o) => V.play(name, { x, y, z, gain, bus: stage, ...o }), ground = (x, z) => Math.max(G.terrain.heightAt(x, z), 0), low = (x, z, name, gain, o) => at(name, x, ground(x, z) + 0.4, z, gain, o);
  const from = (a, name, gain = 1, o) => (a?.pos ? V.play(name, { track: a.pos, up: 1.3 * (a.scale || 1), gain, ...o }) : null);
  const side = (x, z) => { const e = A.ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; return clamp(((dx * e.rx + dz * e.rz) / d) * 0.5, -0.5, 0.5); };
  const surface = (x, z) => { for (const p of [PLACES.dock, PLACES.bridge]) if (Math.abs(x - p.x) < 3.2 && Math.abs(z - p.z) < 9 && G.terrain.waterDepthAt(x, z) > 0) return 'planks'; const s = G.terrain.surfaceAt(x, z, G.env.snowCover); return HOOF.has(s) ? s : 'forest'; };
  /** A big moose sounds lower than a small one. Somebody who shrank in the wash has not been told that this goes for him too. */
  F.heft = () => Math.pow(0.93 / clamp(P()?.scale || 0.93, 0.55, 1.4), 0.85);
  /** Run fn after some seconds of game time, slow motion included. */
  const later = []; const after = (t, fn) => { later.push({ t, fn }); };

  // ---------- your own four feet ----------
  let foot = 1, jingle = 0, walked = 0;
  on('player:step', ({ x, z, surface: s, running }) => {
    const p = P(), v = p.speed || 0, k = p.sneaking ? 0.16 : clamp(0.36 + v * 0.031, 0.28, 0.82); foot = -foot; if (surface(x, z) === 'planks') s = 'planks'; me(`hoof_${HOOF.has(s) ? s : 'forest'}`, k * (running ? 1 : 0.85), { pan: foot * 0.17, pitch: rnd(0.97, 1.03) * (running ? 0.96 : 1.03), wet: 0.08 });
    if (p.charging && foot > 0) me('stomp', 0.26 + 0.16 * (p.chargePower || 0)); junk(k * (running ? 1.4 : 1), running ? 3 : 2); walked += running ? 2 : 1; if (p.cover > 0.45 && walked % 3 < 2 && v > 0.6) me('rustle', 0.5 * p.cover * k + 0.1, { pan: rnd(-0.6, 0.6) });
    if (p.sneaking && v > 0.4 && (G.hud.alert || 0) < 0.5 && prey()) band.tiptoe();
  });
  /** Somebody close who has no idea. */
  const prey = () => G.actors.some((a) => a.kind === 'hunter' && a.alive && !a.launchedAt && a.unaware && Math.hypot(a.pos.x - P().pos.x, a.pos.z - P().pos.z) < 42);
  /** Whatever hangs on the rack, swinging. */
  function junk(k, most = 3) { const l = G.progression?.loot; if (!l?.length || k < 0.1) return; const now = A.t; if (now - jingle < 0.06) return; jingle = now; for (let i = 0, n = Math.min(most, l.length), j = Math.floor(Math.random() * l.length); i < n; i++, j++) { const id = l[j % l.length]; if (id === 'nest' ? chance(0.08) : id === 'phone' ? chance(0.04) : true) me('j_' + (id.id || id), k * rnd(0.6, 1), { pan: j % 2 ? 0.4 : -0.4, delay: 0.015 + 0.05 * Math.random(), pitch: rnd(0.94, 1.06), pr: 2.5 }); } }

  on('player:charge:start', ({ power = 0.7 }) => { me('snort', G.hud.fight ? 0.5 : 1.1); me('whoosh', 0.5, { pitch: 0.75 }); band.charge(power); A.duck('bed', 0.5, 1.2, 1.5); });
  on('player:charge:end', ({ why, hits }) => { if (!hits && why !== 'bonk' && why !== 'clash' && why !== 'court') band.missed(); if (why === 'cancel' || why === 'done') me('breathOut', 1.3); });
  on('player:paw', () => { me('paw', 1, { pan: 0.15 }); me('snort', 0.6, { delay: 0.12, pitch: 1.05 }); junk(0.5, 2); });
  on('player:ready', () => { me('snort', 1, { pitch: 0.86 }); me('stomp', 0.55, { pitch: 1.1 }); });
  on('player:swipe', ({ side: s = 1 }) => { me('whoosh', 0.85, { pan: -0.35 * s, pitch: 1.12 }); me('snort', 0.4, { pitch: 1.15 }); junk(0.9); });
  on('player:kick', () => { me('kick', 1); me('grunt', 0.5, { pitch: 1.12, delay: 0.03 }); junk(0.7); });
  on('player:bellow', () => { me('bellow', 1, { wet: 0.8, echo: 0.6, pr: 9 }); A.duck('music', 0.5, 1.4, 0.8); A.duck('bed', 0.5, 1.2, 1); junk(0.6); });
  on('player:jump', () => { me('grunt', 0.35, { pitch: 1.2 }); junk(0.5); });
  on('player:land', ({ v = 4 }) => { const p = P().pos, k = clamp(v / 9, 0.3, 1.2); me('stomp', k); me(`hoof_${surface(p.x, p.z)}`, k, { pan: -0.15 }); me(`hoof_${surface(p.x, p.z)}`, k, { pan: 0.15, delay: 0.035 }); junk(1.3, 4); if (v > 5) me('grunt', 0.4 * k); });
  on('player:surface', () => { me('surface', 1); me('breathIn', 3, { delay: 0.25 }); me('snort', 0.7, { delay: 0.05 }); });
  on('player:hurt', ({ dmg = 20, kind, dir }) => {
    const k = clamp(dmg / 30, 0.45, 1.1), pan = dir === null || dir === undefined ? 0 : clamp(-Math.sin(dir - P().yaw) * 0.6, -0.6, 0.6); if (kind === 'dart') me('dartIn', 1, { pan }); else if (kind === 'arrow') { me('arrow', 0.9, { pan }); me('hitMe', 0.7 * k, { pan }); } else if (kind === 'antler') { me('clack', 0.8 * k, { pan }); me('hoofhit', 0.8 * k, { pan }); } else if (kind === 'bite' || kind === 'wolf') { me('growl', 0.6, { pan }); me('smack', 0.8 * k, { pan }); } else if (kind === 'claw' || kind === 'bear') { me('smack', 1, { pan }); me('cloth', 1.4, { pan }); } else if (kind === 'goose' || kind === 'peck') me('smack', 0.5, { pan, pitch: 1.4 }); else me('hitMe', k, { pan });
    me('grunt', 0.55 + 0.35 * k, { pitch: rnd(1.1, 1.22), delay: 0.05 }); junk(1, 4); A.duck('bed', 0.35, 0.35, 1); A.duck('music', 0.6, 0.25, 0.6); F.sore = 5;
  });
  on('player:death', () => { me('bellow', 0.4, { pitch: 0.72, wet: 0.8, lp: 1700 }); me('stomp', 1, { delay: 0.55, pitch: 0.8 }); junk(1.4, 5); F.dead = true; });
  on('player:bonk', ({ it }) => { me('bonk', 1); junk(1.4, 5); if (it?.kind === 'tree') me('treeCreak', 0.45, { delay: 0.12 }); me('grunt', 0.5, { delay: 0.22, pitch: 0.9 }); band.bonk(); A.duck('bed', 0.3, 0.3, 1); });
  on('player:trapped', () => { me('metal', 1.1, { pitch: 1.2 }); me('j_trap', 3); me('grunt', 0.9, { delay: 0.06, pitch: 1.2 }); });
  on('eat', ({ kind }) => { me('rip', 1); for (const [t, g] of [[0.2, 0.9], [0.52, 1], [0.86, 0.8]]) me('chew', g, { delay: t, pan: rnd(-0.2, 0.2) }); if (/lily|pondweed/.test(kind)) me('splashSmall', 0.5); if (kind === 'apple' || kind === 'mushroom') me('gulp', 1, { delay: 1.15 }); });
  on('wallow', () => { me('wallow', 1); me('grunt', 0.6, { delay: 0.7, pitch: 0.85 }); me('breathOut', 2, { delay: 1.2 }); });
  on('antler:shed', ({ last }) => { me('shed', 1, { pan: last ? 0.3 : -0.3 }); me('grunt', 0.5, { delay: 0.3 }); });

  on('say', talk.say);

  // ---------- the launch ----------
  on('launch:start', (rec) => {
    if (!rec.actor?.pos || bouts.mine(rec.actor)) return; const a = rec.actor, b = rec.body?.com || a.pos, mine = rec.by === P(), k = clamp(0.55 + 0.5 * (rec.power ?? 0.6), 0.5, 1.1), pan = side(b.x, b.z); talk.launch(rec); if (a.kind === 'goose') honk(a.pos, 1); else if (a.kind === 'wolf') from(a, 'yelp', 1); else if (a.kind === 'calf') from(a, 'calfRoar', 1);
    if (rec.kind === 'body') { at('pins', b.x, b.y, b.z, 1); at('smack', b.x, b.y, b.z, 0.7); } else if (mine) {
      if (rec.kind === 'charge') { me('whump', k, { bus: 'world', pan: pan * 0.4, pitch: rnd(0.96, 1.04) * lerp(1.06, 0.94, clamp(rec.power ?? 0.6)), wet: 0.35, echo: 0.45 }); me('smack', 0.55, { bus: 'world', pan }); if (chance(0.5)) me('clack', 0.35, { pan }); } else if (rec.kind === 'kick') { me('hoofhit', 1, { bus: 'world' }); me('whump', 0.5, { bus: 'world', pitch: 1.15 }); } else { me('smack', 1, { bus: 'world', pan }); me('whump', 0.4, { bus: 'world', pitch: 1.2, pan }); }
      junk(1.2, 4); band.launch(rec); A.duck('bed', 0.25, 0.7, 1.4); A.duck('music', 0.16, 0.13, 0.4); if (rec.perfect) toss();
    } else at('smack', b.x, b.y, b.z, 1);
  });
  const toss = () => { me('ting', 1, { bus: 'world', wet: 0.8, echo: 0.5, bend: false, pr: 10 }); A.duck('music', 0.3, 0.3, 0.6); };
  on('player:toss', ({ recs }) => { if (recs?.some((r) => r.perfect && r.t > 0.02)) { toss(); me('whoosh', 0.8, { pitch: 0.8 }); band.launch({ perfect: true, again: true }); } });
  on('toss:early', () => V.play('block', { flat: true, bus: 'ui', take: 1, gain: 0.7, pitch: 0.8 }));
  on('hit', ({ target: a, hit: h, absorbed }) => { if (!a?.pos || bouts.mine(a)) return; const p = a.pos; if (absorbed) { at('bonk', p.x, p.y + 1.2, p.z, 0.7, { pitch: 0.8 }); return; } if (h?.kind === 'goose') { at('smack', p.x, p.y + 1, p.z, 0.8, { pitch: 1.3 }); return; } if (a.kind === 'bull') at('clack', p.x, p.y + 1.6, p.z, clamp((h.power || 0.5) * 1.1, 0.4, 1)); if (a.kind === 'bear' || a.kind === 'cow') at('smack', p.x, p.y + 1.2, p.z, 0.8); });
  on('cow:kick', ({ cow }) => from(cow, 'hoofhit', 1)); on('combo', ({ n }) => band.combo(n)); on('bowling', ({ target }) => { if (target?.pos) at('pins', target.pos.x, target.pos.y + 1, target.pos.z, 0.6, { pitch: 1.12 }); });

  /** What it sounds like to stop flying, by where. */
  function arrive(rec, where, sp, x, y, z) {
    const k = clamp(0.35 + sp / 16, 0.4, 1.1), s = surface(x, z), o = { wet: 0.35 };
    if (where === 'water') { at('splash', x, y, z, clamp(0.5 + sp / 22, 0.5, 1.1), o); return; } if (where === 'tree' || where === 'stuck') { at('branches', x, y, z, k, o); at('crack', x, y, z, 0.55 * k, { delay: 0.08 }); at('treeCreak', x, y, z, 0.6, { delay: 0.7 }); return; }
    if (where === 'roof') { at('clang', x, y, z, k, { ...o, echo: 0.4 }); at('thudHard', x, y, z, 0.7 * k); return; }
    if (where !== 'ground') { for (const [n, g, d = 0] of breaks(where)) at(n, x, y, z, g * k, { delay: d }); at('thud', x, y, z, 0.6 * k); return; }
    at(s === 'snow' ? 'thudSnow' : s === 'road' || s === 'rock' || s === 'planks' ? 'thudHard' : 'thud', x, y, z, k, o); if (s === 'mud' || s === 'water') at('splashSmall', x, y, z, 0.8); if (s === 'grass' || s === 'forest') at('rustle', x, y, z, 0.9 * k); at('cloth', x, y, z, 0.8 * k, { delay: 0.04 });
  }
  F.at = at; F.arrive = arrive; F.surface = surface; const landed = new WeakMap();
  on('body:contact', ({ rec, kind, speed = 5, x, y, z }) => {
    if (!rec) return; const m = landed.get(rec) || { n: 0, t: -9 }; landed.set(rec, m); if (kind === 'stuck') { if (!m.down) { m.down = true; arrive(rec, 'stuck', speed, x, y, z); talk.land(rec, 'tree'); if (rec.by === P()) band.landed(); } return; }
    if (A.t - m.t < 0.13 || m.n > 5 || speed < 1.2 || rec.t < 0.12) return; m.t = A.t; m.n++; if (!rec.landing) return arrivalOn(kind, speed, x, y, z);        // the landing itself arrives as launch:land, right after this
    const k = clamp(speed / 14, 0.12, 0.6); if (kind === 'water') at('splashSmall', x, y, z, k * 1.4); else if (kind === 'ground') { at(surface(x, z) === 'snow' ? 'thudSnow' : 'thud', x, y, z, k, { pitch: rnd(1.1, 1.3) }); at('cloth', x, y, z, k); } else arrivalOn(kind, speed * 0.7, x, y, z);
  });
  /** Bouncing off something on the way. */
  function arrivalOn(kind, sp, x, y, z) { const k = clamp(sp / 13, 0.25, 1); if (kind === 'tree') { at('branches', x, y, z, k); if (sp > 7) at('crack', x, y, z, 0.6 * k); } else if (kind === 'vehicle') { at('crunch', x, y, z, k); at('clang', x, y, z, 0.6 * k); } else if (kind === 'building') { at('thudHard', x, y, z, k); at('clang', x, y, z, 0.4 * k); } else if (kind === 'stand' || kind === 'log' || kind === 'fence') at('splinter', x, y, z, 0.7 * k); }
  on('launch:land', (rec) => { if (!rec.body?.com) return; const m = landed.get(rec) || { n: 0 }; landed.set(rec, m); if (m.down) return; m.down = true; m.t = A.t; const b = rec.body.com, where = rec.landing || 'ground', sp = Math.max(6, rec.body.speed || 8); arrive(rec, where, sp, b.x, b.y, b.z); talk.land(rec, where); if (rec.by === P()) band.landed(); A.duck('bed', 0.45, 0.9, 1.2); });
  on('launch:end', (rec) => { talk.end(rec); const m = landed.get(rec); if (!m?.down && rec.by === P()) band.landed(); landed.delete(rec); });
  on('player:hit', ({ target, rec }) => { if (!rec && target?.kind === 'bull') junk(1.2, 4); });

  // ---------- guns ----------
  /** From far off, the crack of the bullet gets here first and the bang after it. Close by it is the loudest thing there is, and for a moment the rest of the world is gone. */
  const loud = (x, y, z, near, far, gain = 1) => { const d = Math.hypot(x - A.ear.x, z - A.ear.z), lag = lerp(1, 1.9, clamp((d - 25) / 30)), close = clamp((90 - d) / 60); if (d < 80) at(near, x, y, z, gain * lerp(0.9, 1.7, close), { lag }); if (d < 45) at('whump', x, y, z, 0.9 * close, { pitch: 1.35, ref: 24, wet: 0, echo: 0 }); if (d > 45) at(far, x, y, z, gain * 1.15 * clamp((d - 30) / 60, 0.3, 1), { lag }); A.duck('bed', lerp(0.7, 0.12, close), 0.35, 1.3); A.duck('music', lerp(0.8, 0.2, close), 0.24, 0.8); };
  on('bullet:fire', (b) => { const w = b.by?.def?.weapon; tone.cut(); band.shot(); if (b.kind === 'dart') at('dart', b.ox, b.oy, b.oz, 1); else if (b.kind === 'arrow') at('crossbow', b.ox, b.oy, b.oz, 1); else if (b.kind === 'flash') at('flash', b.ox, b.oy, b.oz, 1); else if (w === 'shotgun') loud(b.ox, b.oy, b.oz, 'shotgun', 'shotgunFar'); else loud(b.ox, b.oy, b.oz, 'rifle', 'rifleFar', w === 'scoped' ? 1.1 : 1); });
  on('bullet:near', ({ b, d = 1, x, y, z }) => { if (b?.kind === 'arrow' || b?.kind === 'dart') at('arrow', x, y, z, 0.7, { ref: 4 }); else if (b?.kind !== 'flash') { at('nearmiss', x, y, z, clamp(1.15 - d / 4, 0.5, 1), { ref: 4, pr: 9.5 }); A.duck('bed', 0.4, 0.15, 0.8); } });
  on('bullet:hit', ({ b, pos, what }) => { if (what === 'player' || !pos || b?.kind === 'flash') return; const { x, y, z } = pos; if (b?.kind === 'arrow') { at('arrow', x, y, z, 0.8, { ref: 7 }); return; } if (what === 'vehicle' || what === 'metal') { at('hitMetal', x, y, z); return; } if (what !== 'ground') { at('hitWood', x, y, z); if (what === 'tree') at('stick', x, y, z, 0.5, { delay: 0.07 }); return; } const s = surface(x, z); at(s === 'water' ? 'hitWater' : s === 'rock' || s === 'road' ? 'hitRock' : 'hitDirt', x, y, z); if (s === 'rock' && chance(0.6)) at('ping', x, y, z, 0.35, { pitch: rnd(0.8, 1.1) }); });
  on('bullet:deflect', () => { me('ping', 1, { bus: 'world', wet: 0.5, echo: 0.4 }); me('clack', 0.5); junk(1, 3); A.duck('music', 0.6, 0.2, 0.5); });
  const reloaded = new WeakMap(); const reload = (h) => { if (!h?.pos || h.removed || h.launchedAt || A.t - (reloaded.get(h) || -9) < 1.2) return; reloaded.set(h, A.t); const w = h.def?.weapon; from(h, w === 'shotgun' ? 'pump' : w === 'crossbow' || w === 'dart' ? 'click' : 'cycle', 1); };
  on('hunter:shoot', ({ hunter: h }) => after(0.55, () => reload(h))); on('hunter:reload', ({ hunter: h }) => reload(h));
  /** hunter:aim is said again in every frame for as long as he aims. One click is enough. */
  const aimed = new WeakMap(); on('hunter:aim', ({ hunter: h }) => { if (!h?.pos) return; const fresh = A.t - (aimed.get(h) ?? -9) > 0.8; aimed.set(h, A.t); if (fresh) from(h, 'click', 1); });
  on('hunter:glint', ({ hunter: h, x, y, z }) => { const p = h?.pos || { x, y, z }; if (p.x === undefined) return; V.play('glint', { x: p.x, y: (p.y || 0) + 1.5, z: p.z, gain: 1, bend: false }); A.duck('bed', 0.4, 0.6, 1.5); });
  on('hunter:alert', ({ hunter: h }) => { if (h?.pos && chance(0.5)) from(h, 'fumble', 0.8); if (G.time - (F.seen || -99) > 9 && P().speed < 6 && !P().charging && h?.pos && Math.hypot(h.pos.x - P().pos.x, h.pos.z - P().pos.z) < 90) band.sting('noticed', { gain: 0.8 }); F.seen = G.time; });
  on('hunter:panic', ({ hunter: h }) => h?.pos && from(h, 'fumble', 1)); on('hunter:arrive', ({ hunter: h }) => { if (h?.pos && Math.hypot(h.pos.x - A.ear.x, h.pos.z - A.ear.z) > 45) V.play('door', { x: h.pos.x, y: 1, z: h.pos.z, gain: 0.9, wet: 0.7, ref: 26 }); });
  on('call:fake', ({ x, z, hunter }) => { low(x, z, 'cowcall', 0.85, { pitch: rnd(1.16, 1.3), up: 1 }); if (chance(0.35) && hunter) after(2.6, () => !hunter.removed && !hunter.launchedAt && from(hunter, 'cough', 0.7)); });
  on('noise', ({ x, z, hunter, label = '' }) => { const n = OVERHEARD.find(([re]) => re.test(label))?.[1] ?? 'twig', o = { ref: 26, wet: 0.7, up: 1.2, take: n === 'flutter' ? 2 : undefined }; if (!n) return; if (n === 'mumble') { if (hunter?.pos) talk.say({ who: hunter, text: one(['Is this thing on', 'No you are holding it wrong', 'Shh. Shh. I think I heard something', 'We should have gone bowling', 'Where did I put my']), kind: 'call' }); return; } if (n === 'uke') { [67, 71, 74, 71].forEach((m, i) => V.play('mandolin@' + (m === 67 ? 67 : m === 71 ? 71 : 75), { x, y: 1, z, gain: 0.3, delay: i * 0.21, ref: 26, wet: 0.7, pitch: m === 74 ? 0.944 : 1 })); return; } low(x, z, n, n === 'j_phone' ? 3 : 0.8, o); });

  // ---------- the worst eyes on you ----------
  /** A thin wire of sound from whoever is taking aim. It rises, tightens and shakes faster until he fires, and then it is simply gone. */
  const tone = { on: false, o: null, cut() { if (!this.on) return; const t = A.ctx.currentTime; this.on = false; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, 0.006); for (const o of this.o) o.stop(t + 0.08); this.hold = A.t + 0.25; }, hold: 0, kevin: 0,
    update(q) {
      if (!q) { if (this.on) { const t = A.ctx.currentTime; this.on = false; this.g.gain.setTargetAtTime(0, t, 0.07); for (const o of this.o) o.stop(t + 0.5); } return; } if (A.t < this.hold) return; const t = A.ctx.currentTime, k = clamp(q.level), f = 415 * Math.pow(2, 1.35 * k * k);
      if (!this.on) { this.on = true; const c = A.ctx, a = c.createOscillator(), b = c.createOscillator(), s = c.createOscillator(); a.type = 'triangle'; b.type = 'sawtooth'; s.type = 'sine'; this.o = [a, b, s]; this.mix = A.gain(0.22); this.depth = A.gain(0.3); this.trem = A.gain(0.7); this.bp = A.filter('bandpass', f * 2, 2); this.g = A.gain(0); this.pan = A.panner(0); a.connect(this.trem); b.connect(this.mix); this.mix.connect(this.trem); s.connect(this.depth); this.depth.connect(this.trem.gain); A.chain(this.trem, this.bp, this.g, this.pan, A.bus.ui); for (const o of this.o) o.start(); this.o.forEach((o) => o.frequency.setValueAtTime(o === s ? 5 : f, t)); }
      const [a, b, s] = this.o; a.frequency.setTargetAtTime(f, t, 0.05); b.frequency.setTargetAtTime(f * 1.006, t, 0.05); s.frequency.setTargetAtTime(5 + 17 * k * k, t, 0.05); this.bp.frequency.setTargetAtTime(f * 1.7, t, 0.05); this.g.gain.setTargetAtTime((0.025 + 0.13 * k ** 1.5) * (q.dist > 70 ? 0.8 : 1), t, 0.06); this.pan.pan?.setTargetAtTime(clamp(Math.sin(q.angle || 0) * 0.95, -0.95, 0.95), t, 0.05);
      if (P().mods?.kevin && A.t > this.kevin) { this.kevin = A.t + 0.75 - 0.55 * k; me('j_nest', 3.4, { pan: clamp(Math.sin(q.angle || 0), -0.8, 0.8), pitch: 1 + 0.3 * k, bend: false }); }
    } };

  // ---------- trees, trucks and other people's property ----------
  on('tree:ram', ({ force = 8, x, z }) => { const k = clamp(force / 13, 0.35, 1); me('ram', k, { bus: 'world' }); me('branches', 0.35 * k, { bus: 'world', delay: 0.05 }); if (x !== undefined) for (let i = 0; i < 3; i++) after(rnd(0.3, 1.2), () => low(x + rnd(-2, 2), z + rnd(-2, 2), 'stick', 0.5)); });
  on('tree:smash', ({ tree: t }) => { if (t) at('crack', t.x, 1 + ground(t.x, t.z), t.z, 0.85); }); on('tree:fall', ({ tree: t, dx = 0, dz = 0 }) => { if (!t) return; const h = t.h || 8, y = ground(t.x, t.z); at('timber', t.x + dx * h * 0.4, y + 2, t.z + dz * h * 0.4, clamp(h / 11, 0.45, 1), { pitch: clamp(1.25 - h / 40, 0.8, 1.2) }); });
  on('prop:ram', ({ it, force = 8, res }) => { const k = clamp(force / 13, 0.35, 1); if (it?.ref?.thing?.how === 'frame' && !res?.gaveWay) { low(it.x, it.z, 'treeCreak', 1.2 * k, { pitch: 0.7, up: 2 }); low(it.x, it.z, 'splinter', 0.6 * k, { up: 1 }); } if (it?.kind === 'vehicle') { me('crunch', k, { bus: 'world' }); } else if (it?.kind === 'building') me('thudHard', k, { bus: 'world' }); else if (it?.kind === 'rock') me('hoof_rock', 1, { bus: 'world' }); else me('ram', 0.7 * k, { bus: 'world' }); });
  const broken = new WeakMap(); on('prop:smash', ({ name = '', kind = '', ref, by, x, y, z }) => {        // a truck that is dented and tipped over says so twice
    if (x === undefined || (ref && A.t - (broken.get(ref) ?? -9) < 0.1)) return; if (ref) broken.set(ref, A.t); if (!by) junk(0.6, 2); const h = (y ?? ground(x, z)) + 0.5;
    if (ref?.how === 'frame') { at('treeCreak', x, h, z, 1.5, { pitch: 0.62 }); at('splinter', x, h, z, 0.8); after(1.35, () => { at('timber', x, h, z, 1.1, { pitch: 0.8 }); at('splinter', x, h, z, 1, { pitch: 0.75, delay: 0.05 }); at('metal', x, h, z, 0.5, { pitch: 0.7, delay: 0.2 }); }); return; }        // a barn needs a moment to lie down
    for (const [n, g, d = 0] of breaks(`${kind} ${name}`, ref?.fx)) at(n, x, h, z, g, { delay: d });
  });
  /** What it is made of -> what it sounds like when it comes down again. */
  const DROPPED = { wood: 'stick', metal: 'metal', plastic: 'boxes', cloth: 'cloth', straw: 'rustle', stone: 'hitRock' }, loose = new WeakMap(); let dropped = -9;
  function drop(b, v, again) {
    const t = b.ref, car = t?.how === 'vehicle', kg = 8 / b.w[0], { x, y, z } = b.com, k = clamp(v / (car ? 3.5 : 8), 0.25, 1) * (again ? 0.7 : 1), big = clamp(Math.log10(kg + 1) / 3); dropped = A.t; if (b.inWater > 0.05) { at(kg > 60 ? 'splash' : 'splashSmall', x, y, z, k * lerp(0.6, 1, big)); return; }
    if (car) { at('crunch', x, y, z, 1.2 * k, { pitch: 0.8 }); at('thudHard', x, y, z, 1.2 * k, { pitch: 0.65 }); at('metal', x, y, z, 0.7 * k, { pitch: 0.8, delay: 0.09 }); if (!again) at('glass', x, y, z, 0.6 * k, { delay: 0.05 }); return; }
    const s = surface(x, z); at(s === 'snow' ? 'thudSnow' : s === 'road' || s === 'rock' || s === 'planks' ? 'thudHard' : 'thud', x, y, z, k * lerp(0.12, 0.85, big), { pitch: lerp(1.9, 0.85, big), pr: 4 }); const n = DROPPED[t ? t.fx : 'metal']; if (n) at(n, x, y, z, k * lerp(0.35, 0.7, big), { pitch: lerp(1.55, 0.95, big) * rnd(0.94, 1.06), pr: 4 });
  }
  /** Things that were knocked away or thrown: whoever is stopped by the ground says so. Animals and people have a word of their own for it. */
  function falling(dt) {
    for (const b of G.physics?.bodies || []) {
      if (b.kind !== 'prop' || b.settled || !(b.ref?.how || (!b.onContact && 8 / b.w[0] >= 1))) continue; const v = b.vel; let m = loose.get(b); if (!m) { loose.set(b, { x: v.x, y: v.y, z: v.z, t: A.t, n: 0 }); continue; }
      const stop = Math.hypot(v.x - m.x, v.y - m.y + 9.8 * dt, v.z - m.z); m.x = v.x; m.y = v.y; m.z = v.z; if (stop > (m.n ? 2.6 : 1.8) && m.n < 5 && A.t - m.t > 0.16 && A.t - dropped > 0.04) { m.t = A.t; drop(b, stop, m.n++ > 0); }
    }
  }
  const alarms = []; on('car:alarm', ({ x, z }) => { if (alarms.length > 1) return; const a = { x, z, t: 13, h: null }; alarms.push(a); low(x, z, 'horn', 0.9, { up: 0.8 }); });
  on('thunder', ({ delay = 2 }) => V.play('thunder', { flat: true, bus: 'world', delay, pan: rnd(-0.5, 0.5), gain: clamp(1.15 - delay / 7, 0.4, 1), pitch: rnd(0.85, 1.05), wet: 0.5 }));

  // ---------- relatives, rivals, predators ----------
  on('moose:step', ({ x, z, surface: s, loud: l = 0.4, running, actor }) => { const who = actor?.kind, g = clamp(l, 0.15, 1) * (who === 'bull' ? 1 : who === 'calf' ? 0.4 : 0.6), ref = running ? 9 : 6; if (g * ref > 0.06 * Math.hypot(x - A.ear.x, z - A.ear.z)) low(x, z, `hoof_${HOOF.has(s) ? s : 'forest'}`, g, { pitch: who === 'calf' ? 1.5 : who === 'bull' ? 0.92 : 1.06, ref }); });
  on('cow:call', ({ x, z, real, actor }) => { if (real === false) return; if (actor?.pos) from(actor, 'cowcall', 1); else low(x, z, 'cowcall', 1, { up: 1.6 }); }); on('cow:snub', ({ cow }) => cow && from(cow, 'snort', 1.4, { pitch: 1.15, ref: 9 })); on('cow:hurt', ({ cow }) => cow && from(cow, 'cowcall', 1, { pitch: 1.3 }));
  on('calf:bleat', ({ x, y, z, actor }) => (actor?.pos ? from(actor, 'calf', 1.1) : at('calf', x, y, z, 1.1))); on('calf:bonk', ({ x, z }) => low(x, z, 'bonk', 0.4, { pitch: 1.6 })); on('calf:frog', ({ x, z }) => low(x, z, 'frog', 1)); on('calf:launch', ({ actor }) => actor && from(actor, 'calfRoar', 1.2));
  const bouts = createBouts(G, A, bank, V, band, talk, { on, me, at, low, from, side, surface, junk, after });      // everything about bulls
  on('wolf:howl', ({ x, z, actor }) => (actor?.pos ? from(actor, 'howl', 0.95) : low(x, z, 'howl', 0.95, { up: 1 }))); on('wolves', ({ x, z }) => [0, 1.1, 2.3].forEach((d, i) => low(x + i * 9, z - i * 6, 'howl', 0.95 - i * 0.12, { delay: d, up: 1, pitch: 1 - i * 0.05 }))); for (const [w, n, g] of [['snarl', 'growl', 1], ['lunge', 'bark', 1], ['bite', 'growl', 1.1], ['bark', 'bark', 0.8], ['yelp', 'yelp', 1]]) on('wolf:' + w, ({ x, z, actor }) => (actor?.pos ? from(actor, n, g) : low(x, z, n, g, { up: 0.7 }))); on('wolves:quit', ({ x, z }) => low(x ?? A.ear.x, z ?? A.ear.z, 'yelp', 0.8, { ref: 12, delay: 0.3 }));
  on('bear', ({ x, z }) => low(x, z, 'huff', 1.6, { ref: 20, wet: 0.6 })); for (const [w, n, g] of [['roar', 'roar', 1], ['huff', 'huff', 1.4], ['swipe', 'whoosh', 1.3], ['bonk', 'bonk', 0.9], ['rubbed', 'treeGroan', 1.4]]) on('bear:' + w, ({ x, z, actor }) => { if (actor?.pos) from(actor, n, g); else low(x, z, n, g, { up: 1.3 }); if (w === 'roar') A.duck('bed', 0.4, 1, 1.2); });
  on('bear:hurt', ({ actor, left = 1 }) => { if (left > 0) from(actor, 'grunt', 1.5, { pitch: 0.78 + 0.08 / left, ref: 10 }); }); on('bear:shrug', ({ actor, clash }) => { from(actor, 'growl', 1.3, { pitch: 0.7, ref: 9, delay: 0.15 }); if (clash) { from(actor, 'thud', 1); from(actor, 'smack', 0.9); } });
  on('predator:down', ({ actor }) => actor?.pos && from(actor, actor.kind === 'bear' ? 'huff' : 'yelp', 1.3));
  const honk = (p, angry = 0) => { V.play('honk', { track: p, up: 0.7, gain: 0.8 + 0.3 * angry, pitch: rnd(0.95, 1.05) * (1 + 0.12 * angry) }); if (angry > 0.6) V.play('honk', { track: p, up: 0.7, gain: 0.9, delay: rnd(0.22, 0.32), pitch: 1.1 }); };
  on('goose:honk', ({ x, y, z, angry = 0 }) => honk({ x, y, z }, angry)); on('goose:hiss', ({ x, y, z }) => at('hiss', x, y, z)); on('goose', ({ x, z, ally }) => { band.sting(ally ? 'goosed' : 'goose'); after(1.4, () => honk({ x, y: ground(x, z) + 1, z }, 0)); }); on('goose:steal', () => { junk(1.2, 3); me('cloth', 1); band.sting('sad'); }); on('goose:ally', () => band.sting('goosed')); on('goose:beaten', () => band.sting('fanfare')); on('goose:gone', () => band.sting('lost'));
  let lifted = -1;      // when the bird left your head. Until it is properly away it gives its place as seen from between your eyes, not on the map
  on('wild:call', ({ kind, mood = '', x, y, z, level = 1 }) => {
    if (kind === 'mosquito') { amb.swarm(level); return; } const parts = WILD[`${kind} ${mood}`] || WILD[kind]; if (!parts || !amb.heard(kind, mood)) return; const onHead = kind === 'jay' && (G.wildlife?.perched || A.t - lifted < 0.1);
    for (const [n, g, o] of parts) { const how = { gain: g, ...o, pitch: (o?.pitch || 1) * rnd(0.96, 1.04) }; if (onHead) V.play(n, { ...how, flat: true, pan: clamp(x, -0.5, 0.5) }); else V.play(n, { x, y: y ?? ground(x, z) + 1, z, lag: 1, ...how }); }
  });
  on('wild:perch', ({ on: here }) => { if (!here) lifted = A.t; me('flutter', here ? 0.7 : 0.9, { take: 0, pan: rnd(-0.4, 0.4) }); if (here) me('block', 0.2, { pitch: 1.8, delay: 0.42 }); });

  on('flash', ({ x, y, z, k = 1 }) => at('flash', x, y, z, 0.6 + 0.4 * k));
  // three darts: down, out, and a little music while she does her paperwork
  on('player:nap', ({ t = 3.6 }) => { me('breathOut', 2.4, { pitch: 0.7 }); me('stomp', 0.5, { pitch: 0.8, delay: 0.45 }); junk(0.8, 4); me('snore', 0.9, { delay: 1.1, pitch: 0.72, pan: 0 }); me('snort', 1, { delay: t - 0.35 }); A.duck('bed', 0.2, t - 0.8, 0.9); A.duck('world', 0.3, t - 0.8, 0.9); band.sting('nap'); });
  on('smell', ({ n = 1, total = 3 }) => band.whiff(n, n >= total)); let border = -99; on('zone', ({ owned }) => { if (A.t - border > 14) { border = A.t; band.border(owned); } });

  // ---------- salt ----------
  on('lick', ({ n = 1 }) => me('slurp', 1, { pitch: 1 - 0.05 * n })); on('lick:stuck', () => { me('slurp', 0.7, { pitch: 1.2 }); me('block', 0.4, { pitch: 1.5, delay: 0.42 }); after(0.7, () => me('grunt', 0.8, { pitch: 1.35 })); after(1.5, () => me('grunt', 0.7, { pitch: 1.5 })); });
  on('lick:pull', ({ k = 0 }) => { me('stretch', 0.55 + 0.5 * k, { pitch: 0.75 + 0.7 * k }); if (k > 0.6) me('grunt', 0.4, { pitch: 1.4 }); }); on('lick:free', () => { me('unstick', 1, { bus: 'world' }); me('grunt', 0.9, { delay: 0.12, pitch: 1.3 }); A.duck('bed', 0.3, 0.3, 1); });

  // ---------- romance and family ----------
  on('court:beat', ({ hit, quality, streak = 1 }) => { band.beat(hit, quality, streak); if (hit) me('hoof_grass', 0.3); }); on('court:win', () => band.answer(true)); on('court:lose', () => band.answer(false)); on('court:draw', () => band.answer(false));
  on('hearts', ({ n }) => n === 1 && band.smitten()); on('family:born', () => { band.sting('born'); after(1.2, () => me('calf', 0.9, { pan: 0.3 })); }); on('family:join', () => after(1.2, () => band.sting('join'))); on('family:danger', ({ actor }) => actor?.pos && from(actor, 'calf', 1.3, { pitch: 1.12, ref: 14 })); on('family:lost', () => band.sting('lost')); on('family:safe', () => band.sting('join'));

  // ---------- news ----------
  on('day:dusk', () => band.sting('dusk')); on('day:perfect', () => band.sting('perfect')); on('objective', () => band.sting('objective')); on('list:clear', () => after(1.4, () => band.sting('clear'))); on('boss', () => band.sting('boss')); on('backup', () => band.sting('backup')); on('territory:claim', () => after(1.6, () => band.sting('territory')));
  for (const [type, name] of [['level:up', 'level'], ['record', 'record']]) on(type, () => { if (!G.director?.hold) band.sting(name); });      // the opening scene has its own applause
  on('perk:open', () => { if (!band.telling('level')) band.sting('cards'); }); on('perk', () => band.sting('perk')); on('challenge:beaten', () => band.sting('record')); on('avenged', () => after(0.8, () => band.sting('avenged'))); on('toast', ({ kind }) => { if (kind === 'unlock') band.sting('record'); }); on('trophy', () => band.medal()); on('bounty', () => band.sting('cards'));
  on('xp', () => band.points()); on('loot', ({ item }) => { const id = item?.id; if (id) { for (let i = 0; i < 3; i++) me('j_' + id, 2.4 - 0.5 * i, { delay: 0.05 + 0.17 * i, pan: i % 2 ? 0.35 : -0.35 }); } me('cloth', 0.9); });
  on('title:slam', () => { V.play('slam', { flat: true, bus: 'ui', bend: false, pr: 10 }); A.duck('bed', 0.08, 1.6, 2.5); band.slam(); });
  on('ui', ({ what }) => { if (what === 'land') V.play('stompFoot', { flat: true, bus: 'ui', gain: 0.5, pitch: 1.3 }); else V.play('block', { flat: true, bus: 'ui', take: what === 'move' ? 0 : 1, gain: what === 'move' ? 0.22 : 0.5, pitch: what === 'move' ? 1.5 : 1.1, bend: false }); }); on('photo', () => V.play('click', { flat: true, bus: 'body', gain: 0.5 })); on('selfie', () => { for (const [d, q] of [[0, 1.35], [0.07, 1]]) V.play('click', { flat: true, bus: 'ui', gain: 0.9, delay: d, pitch: q, bend: false }); [[0.75, 1.5], [0.93, 1.8], [1.24, 2.2]].forEach(([d, q]) => V.play('block', { flat: true, bus: 'ui', take: 0, gain: 0.3, delay: d, pitch: q, bend: false })); }); on('phone', () => { me('j_phone', 2.6, { pan: 0.4 }); me('click', 0.6, { delay: 0.8 }); });

  on('mayor', () => band.sting('fanfare')); on('site', () => band.sting('objective')); on('daily', () => band.sting('grun', { at: A.ctx.currentTime + 1.2 }));      // with the card that says what is wrong today
  /** Sounds others ask for by name that are more than one recording: [sound, gain, options] ... The den is where you hang when somebody has won. */
  const CUES = {
    trap: [['metal', 1.1], ['j_trap', 3]], 'den:beer': [['can', 1], ['gulp', 1.2, { delay: 1.1 }], ['gulp', 1.1, { delay: 1.6 }], ['groan', 0.35, { delay: 2.4, pitch: 0.95 }]], 'den:sandwich': [0.3, 1, 1.7, 2.6, 3.5].map((d) => ['chew', 0.7, { delay: d, pitch: 1.35 }]), 'den:door': [['treeCreak', 0.3, { pitch: 1.7 }], ['click', 0.8, { delay: 0.05 }]],
    'den:dust': Array.from({ length: 12 }, (_, i) => ['brush', 1.3, { take: i % 2, pan: i % 2 ? 0.55 : -0.55, delay: 0.12 + 0.35 * i, pitch: 0.75 + 0.06 * (i % 3) }]),
  };
  F.cue = (name, o) => { if (A.indoors && name === 'click') amb.lights(); if (live() && name === 'den:dance') band.hum(); const c = CUES[name]; if (!c) return /^den:/.test(name); if (live()) for (const [n, g, q] of c) V.play(n, { ...(A.indoors ? { flat: true, bus: 'room' } : null), ...o, ...q, gain: g * (o?.gain ?? 1) }); return true; };

  // ---------- things that go on all the time ----------
  let breath = 0, inhale = false, effort = 0, beat = 0, lub = 0, swim = 0, bubbles = 1, sniffT = 0, wet = 0, dryT = 0, spin = 0, lastYaw = 0, patrol = 0;
  /** Some people bring something that flies. */
  const drones = new Map(); function buzz() { for (const [d, h] of drones) if (!h?.on || d.body || d.owner?.removed) { h?.stop(0.12); drones.delete(d); } for (const a of G.actors) { const d = a.drone; if (d && !d.body && !a.removed && a.alive && !drones.has(d) && Math.hypot(d.x - A.ear.x, d.z - A.ear.z) < 70) drones.set(d, V.play('quad', { track: d, loop: true, fade: 0.8, pr: 4, doppler: 1.6 })); } }
  F.update = (dt) => {
    const p = P(), real = G.rdt || dt; bouts.update(real); for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const q = later[i]; later.splice(i, 1); q.fn(); }
    for (let i = alarms.length - 1; i >= 0; i--) { const a = alarms[i]; a.t -= dt; if (!a.h?.on && a.t > 1) a.h = low(a.x, a.z, 'alarm', 0.85, { loop: true, up: 0.8, pr: 5 }); if (a.t <= 0) { a.h?.stop(0.02); if (a.h) low(a.x, a.z, 'horn', 0.5, { up: 0.8, delay: 0.05 }); alarms.splice(i, 1); } }
    if (dt > 0) falling(dt);
    if (!p || G.state !== 'play') { tone.update(null); V.bed('rumble', 0, { bus: 'body', tau: 0.08 }); if (F.dead && G.state !== 'play') F.dead = false; return; }
    // the engine warming up
    V.bed('rumble', p.winding ? 0.12 + 0.9 * p.windup ** 1.4 : 0, { bus: 'body', tau: p.winding ? 0.05 : 0.09, pitch: (0.82 + 0.5 * p.windup) * F.heft() }); V.bed('ringing', F.dead ? 1.9 : F.sore > 0 && p.hp < p.maxHp * 0.3 ? 0.5 : 0, { bus: 'ui', tau: 0.4 }); F.sore = Math.max(0, (F.sore || 0) - dt);
    // lungs: calm animals breathe every four seconds, tired ones pant in time with their feet
    const want = clamp(p.speed / 13 + (p.charging ? 0.4 : 0) + (p.exhausted ? 0.55 : 0) + 0.7 * (1 - p.stamina / (p.maxStamina || 100)), 0, 1); effort += (want - effort) * Math.min(1, dt * (want > effort ? 0.9 : 0.28));
    if (!p.underwater && p.alive) { breath += dt / lerp(2.1, 0.33, Math.sqrt(effort)); if (breath >= 1) { breath = rnd(0, 0.12); inhale = !inhale; const g = lerp(0.3, 1.35, effort); if (!p.winding || !inhale) me(inhale ? 'breathIn' : 'breathOut', inhale ? g * 0.8 : g, { pitch: lerp(0.9, 1.14, effort) }); } }
    // heart
    const hurt = p.alive ? clamp((0.42 - p.hp / p.maxHp) / 0.3) : 0, scared = Math.max(hurt, 0.55 * clamp(((G.hud.alert || 0) - 3) / 2), F.sore > 0 && p.alive ? 0.35 * Math.min(1, F.sore) : 0); if (scared > 0.05) { beat += dt * lerp(1.15, 2.3, scared); if (beat >= 1) { beat -= 1; me('heart', 0.35 + 0.75 * scared, { take: 0, bend: false }); lub = 0.3 / lerp(1.15, 2.3, scared); } else if (lub > 0 && (lub -= dt) <= 0) me('heart', 0.25 + 0.55 * scared, { take: 1, bend: false }); } else beat = 0.9;
    // water
    if (p.swim > 0.5) { wet = 1; if ((swim -= dt * (0.5 + p.speed * 0.45)) <= 0) { swim = 1; me(p.underwater ? 'gurgle' : 'stroke', p.underwater ? 0.45 : 0.9, { pan: rnd(-0.3, 0.3) }); } } else if (wet > 0) { if (p.speed < 4) dryT += dt; if (dryT > 0.9) { wet = 0; dryT = 0; me('shake', 1); junk(1.6, 5); me('grunt', 0.35, { delay: 1, pitch: 1.1 }); } } if (p.underwater && (bubbles -= dt) <= 0) { bubbles = rnd(0.8, 2.2); me('gurgle', 0.8, { pan: rnd(-0.4, 0.4) }); }
    // nose
    if (p.sniff > 0.5) { if ((sniffT -= real) <= 0) { sniffT = rnd(1.1, 1.6); me('sniff', 1); } } else sniffT = 0;
    // shaking your head makes noise when there is a kitchen on it
    const turn = Math.abs(Math.atan2(Math.sin(p.yaw - lastYaw), Math.cos(p.yaw - lastYaw))) / Math.max(dt, 0.004); lastYaw = p.yaw; spin += turn > 2.6 && dt > 0 ? dt * turn * 0.5 : -spin * Math.min(1, dt * 3); if (spin > 0.55) { spin = 0; junk(0.7, 3); }
    if ((patrol -= real) <= 0) { patrol = 0.5; buzz(); for (const a of G.actors) if (a.kind === 'bear' && a.st?.rub && !a.removed) { from(a, 'paw', 0.7, { pitch: rnd(0.62, 0.78) }); if (chance(0.4)) from(a, 'treeCreak', 0.6, { pitch: rnd(1, 1.3) }); if (chance(0.15)) from(a, 'huff', 0.8, { pitch: 0.8 }); } } A.woozy = p.alive ? clamp((p.effects?.drunk || 0) / 3) : 0;
    let worst = null; for (const q of G.hud.threats || []) if (q.aiming && q.level > 0.02 && (!worst || q.level > worst.level)) worst = q; tone.update(p.alive ? worst : null);
  };
  F.clear = () => { later.length = 0; bouts.clear(); for (const h of drones.values()) h?.stop(0.1); drones.clear(); A.woozy = 0; for (const a of alarms) a.h?.stop(0.1); alarms.length = 0; tone.update(null); F.sore = 0; F.dead = false; effort = 0; wet = 0; };
  return F;
}
