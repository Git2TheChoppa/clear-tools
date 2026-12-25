// Which way of fighting wins, and at which rank? Scripted hands fight whole duels through the real controls (stick, Strike, Block, Jump, Boost), with a person's reaction time; nothing is drawn or heard, the fight is untouched.
//
//   node hands.js                                                 six hands at Diamond, Grand Champion and Imperator, two duels each: a minute or two
//   node hands.js --hands novice --ranks bronze,silver,gold --n 8 [--games 0] [--ease 0.05]
//   node hands.js --hands good,parry --ranks 0.6,0.95 --n 6 --seed 40 --list 1 [--foe verus] [--arm st_spear] [--out runs.jsonl]
//   GLADIUS=<other page> node hands.js …                          the same duels on another copy of the page (the same seeds: the same men, looks and arenas)
//
// --hands   the six that count:  person  looks for a quarter of a second, guards four blows in ten, cuts one to three times, now and then a heavy blow
//                                good    uses everything: guard until the blow has fallen, dodge, heavy blows, the dodge-strike, the opening after a blow that missed; and strikes with what the other has not felt for a while
//                                mash    only the light blow, as fast as a thumb taps
//                                parry   waits until his arm goes back, taps Block, answers
//                                turtle  behind the shield, cuts back when a blow has landed on it
//                                heavy   only the heavy blow
//           and, one trick each: eyes (parry with the 0.3 s most people need, instead of 0.2) brawler flip runcut pass slam bash circle novice idle
// --ranks   names (bronze silver gold platinum diamond champion grand imperator) or skills (0.1 … 0.95). The foes are those of that rank, without the softening after defeats (--ease x puts some on)
// --why 1   what lands, and in what state it meets the other man, hand by hand; how often the shields held
// --n       duels for each hand at each rank      --seed  the first seed      --mode  duel (default) or a team mode      --games  ranked duels fought before (under five the foe holds back when he is ahead)
//
// The bars (fight round): from Diamond up the six lie between 44 and 64 % of the rounds, "good" at the top of them, "parry" not under 45; a duel's median is under 170 s; at least 97 of 100 end with a blow.
// Six duels of one hand are some fifty rounds, and those are still off by seven percent either way: decide on 200 rounds or more.
const H = require('./harness.js'), fs = require('fs');
const RANKS = { bronze: 0.16, silver: 0.27, gold: 0.39, platinum: 0.505, diamond: 0.6, champion: 0.74, grand: 0.85, imperator: 0.95 }, MMR = (s) => Math.max(0, Math.round((s - 0.1) / 0.85 * 2200));

// ---- in the page: the hands, and a match without pictures
function install() {
  const S = Sim, V = __V, hyp = Math.hypot, D = { x: 0, y: 0, d: {}, pr: {}, prev: {} }, mv = { x: 0, y: 0 }, nop = () => 0;
  Input.move = () => { mv.x = D.x; mv.y = D.y; return mv; }; Input.down = (n) => !!D.d[n]; Input.pressed = (n) => !!D.pr[n];
  for (const [k, x] of [['FX', FX], ['HUD', HUD], ['Sound', Sound], ['S', Sound.S]]) for (const f of Object.keys(x)) { let v; try { v = x[f]; } catch (e) { continue; } if (typeof v === 'function' && !(k === 'FX' && f === 'qn')) { try { x[f] = nop; } catch (e) { /* only to be read */ } } }
  Replay.capture = nop; // (a duel of three minutes on the last film would be long)
  Bus.on('matchStart', ({ M }) => { if (M.active) for (const g of M.glads) if (g.rig) for (const f of ['animate', 'setCharge', 'setRole']) if (typeof g.rig[f] === 'function') g.rig[f] = nop; });
  // ---- what every hand can do: steer towards a point (the stick is turned with the camera), tap a button every so many frames, find a brazier
  const go = (x, z, m = 1) => { const l = hyp(x, z) || 1, fx = Math.sin(Cam.yaw), fz = Math.cos(Cam.yaw); x *= m / l; z *= m / l; D.y = x * fx + z * fz; D.x = x * -fz + z * fx; };
  const tap = (c, b, every, hold) => { const k = c.f - (c['t' + b] || -99); if (k >= every) { c['t' + b] = c.f; D.d[b] = true; } else if (k < hold) D.d[b] = true; };
  const brazier = (me, r) => { let b = null, bd = r; for (const p of S.pads) if (p.active && !p.off) { const d = hyp(p.x - me.pos.x, p.z - me.pos.z) * (p.big ? 0.8 : 1.6); if (d < bd) { bd = d; b = p; } } return b; };
  // a hand: (c: its memory, me, e: the foe, q: what it saw of him `delay` frames ago { st, t: into the blow, w: end of the wind-up, a: end of the blow, id, d }, d: how far he is now)
  const mem = []; // the kinds of the last five blows this hand has landed (kept here, so that a page without the law of habit is fought in the same way)
  // somebody who thinks. guard, dodge: how often he answers a blow that way; heavy: how much he likes the heavy blow; wait: up to how long he looks for the next opening
  const man = (K) => Object.assign((c, me, e, q, d) => {
    const t = c.t, far = me.arm.far || 1, rnd = Math.random;
    const open = q.st === 'stagger' || q.st === 'recoil' || q.st === 'getup' || (q.st === 'atk' && q.t > q.a), threat = (q.st === 'atk' && q.t < q.a && q.id !== c.saw && q.d < 4) || (q.st === 'charge' && q.d < 4.4 && !(c.saw === 'c' && t - c.sawT < 0.8));
    if (threat) { c.saw = q.st === 'charge' ? 'c' : q.id; c.sawT = t; const r = rnd(); if (r < K.guard) { c.bl = t + 0.25 + rnd() * 0.25; c.do = null; } else if (r < K.guard + (K.dodge || 0)) { c.ro = { t, s: rnd() < 0.5 ? 1 : -1 }; c.do = null; } }
    const low = me.hp < 45 && e.hp > me.hp + 30, B = S.bless.pos, mb = hyp(me.pos.x - B.x, me.pos.z - B.z), bl = S.bless.active && mb < 24 && hyp(e.pos.x - B.x, e.pos.z - B.z) > mb - 4 && d > 5 ? { x: B.x, z: B.z } : null, p = bl || ((me.fury < 8 && d > 6) || (low && d > 5) ? brazier(me, 24) : null);
    go(p ? p.x - me.pos.x : e.pos.x - me.pos.x, p ? p.z - me.pos.z : e.pos.z - me.pos.z); D.d.boost = (d > 7 || !!bl) && me.fury > (bl ? 1 : 20) && !(t < c.bl);
    if (c.ro) { const k = t - c.ro.t, dx = (e.pos.x - me.pos.x) / d, dz = (e.pos.z - me.pos.z) / d; go(-dz * c.ro.s - dx * 0.5, dx * c.ro.s - dz * 0.5); D.d.jump = k < 0.05 || (k > 0.12 && k < 0.18); if (k > 0.45) c.ro = null; return; }
    if (K.mix && t < c.bl && q.st === 'atk' && q.id === c.saw && q.t < q.a) c.bl = Math.max(c.bl, t + 0.05); // (he may hold it back: the shield stays up until it has fallen)
    if (t < c.bl) { D.d.block = true; D.x *= 0.3; D.y *= 0.3; return; }
    if (me.st === 'tumble') { if (rnd() < 0.02) tap(c, 'jump', 20, 4); return; }
    if (c.do && c.do.k === 'hv') { const o = c.do; D.d.atk = true; if ((d < 2.75 * far && me.charge > o.p) || t - o.t > 1.5 || (me.st !== 'charge' && t - o.t > 0.45)) { D.d.atk = false; c.do = null; c.nx = t + 0.25; } return; }
    if (c.do && c.do.k === 'cut') { const o = c.do; if (d > 3.8 * far && !o.i) { c.do = null; return; } D.d.atk = (c.f - o.f) % 11 < 4; if (c.f - o.f >= 11 * o.n - 6) c.do = null; else o.i = 1; return; }
    if (d > 6) return; if (open && d < 3.4 * far && (c.op !== q.id || q.st !== 'atk')) { c.op = q.id; c.do = rnd() < K.heavy * 0.5 ? { k: 'hv', t, p: 0.1 } : { k: 'cut', i: 0, n: 3, f: c.f }; return; }
    if (d < 2.7 * far) { D.x *= 0.2; D.y *= 0.2; }
    if (t < (c.nx || 0)) { const s = (c.sd = c.sd || 1), x = D.x, y = D.y; D.x = x * 0.3 - y * s; D.y = y * 0.3 + x * s; return; }
    if (K.mix) { // (understands the law of habit: the number was grey, so something else)
      const n = (k) => mem.filter((x) => x === k).length; if (c.do && c.do.k === 'flip') { const k = t - c.do.t; go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); D.d.jump = k < 0.05 || (k > 0.12 && k < 0.18); if (k > 0.5) { c.do = null; c.nx = t + 0.2; } return; }
      if (d < 4.6 && rnd() < 0.08) { if (n('heavy') < 2 && q.st !== 'atk') { c.do = { k: 'hv', t, p: rnd() * 0.4 }; return; } if (n('dodge') < 2 && d > 2.2 && q.st !== 'block' && me.ground) { c.do = { k: 'flip', t }; return; } }
    }
    if (d < 4.6 && rnd() < K.heavy * (q.st === 'block' ? 3 : 1) * 0.1) { c.do = { k: 'hv', t, p: rnd() * 0.5 }; return; }
    if (d < 2.9 * far) { c.do = { k: 'cut', i: 0, n: 1 + ((rnd() * 3) | 0), f: c.f }; c.nx = t + 0.35 + rnd() * K.wait; c.sd = rnd() < 0.5 ? 1 : -1; }
  }, { delay: K.delay, man: true });
  // waits until his arm goes back, taps Block, answers; `delay` frames from the eye to the finger
  const waits = (delay) => Object.assign((c, me, e, q, d) => {
    const t = c.t; if (d > 5.5) { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); D.d.boost = d > 14; } else if (d < 2.6) go(me.pos.x - e.pos.x, me.pos.z - e.pos.z, 0.5);
    if (me.riposteT > S.time || (q.st === 'stagger' && q.d < 3.6)) { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); tap(c, 'atk', 11, 4); return; }
    if (((q.st === 'atk' && q.t < q.w) || (q.st === 'charge' && q.d < 3.4)) && q.d < 4.4 && q.id !== c.saw && t - (c.pb || -9) > 0.42) { c.saw = q.id; c.pb = t; } if (t - (c.pb || -9) < 0.1) D.d.block = true; if (q.st === 'atk' && q.t > q.a && d < 3.4) tap(c, 'atk', 11, 4);
  }, { delay });
  const H = {
    person: man({ delay: 15, guard: 0.4, heavy: 0.35, wait: 0.7 }), good: man({ delay: 12, guard: 0.5, dodge: 0.15, heavy: 0.3, wait: 0.5, mix: true }), brawler: man({ delay: 17, guard: 0.08, heavy: 0.25, wait: 0.35 }),
    mash: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z, d < 1.8 ? 0.2 : 1); D.d.boost = d > 6 && me.fury > 5; if (d < 3.4 * (me.arm.far || 1)) tap(c, 'atk', 10, 4); }, { delay: 0 }),
    // let go a fifth of a second after he came into reach
    heavy: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); D.d.boost = d > 8; if (c.hold) { D.d.atk = true; if ((q.d < 3 && me.charge > 0.25) || c.t - c.hold > 1.55) { D.d.atk = false; c.hold = 0; c.rel = c.f; } } else if (d < 7 && c.f - (c.rel || -99) > 30) { c.hold = c.t; D.d.atk = true; } }, { delay: 12 }),
    parry: waits(12), eyes: waits(18),
    turtle: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z, d < 2.6 ? 0.1 : 1); D.d.boost = d > 12; const open = q.st === 'recoil' || (q.st === 'atk' && q.t > q.a) || q.st === 'stagger'; if (open && d < 3.4) tap(c, 'atk', 11, 4); else if (d < 5) D.d.block = true; if (!open && c.t % 4 < 0.5 && d < 3.2) { D.d.block = false; tap(c, 'atk', 11, 4); } }, { delay: 13 }),
    // one trick each: the leap and the flip strike; a run and a cut; past him with one blow and out again; the dive; shield and boost together; round him until he has missed
    flip: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); D.d.boost = true; const k = c.t - (c.j || -9); if (k < 0.05 || (k > 0.13 && k < 0.19)) D.d.jump = true; if (k > 0.75 && d < 6.5 && me.ground) { c.j = c.t; D.d.jump = true; } }, { delay: 0 }),
    runcut: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); D.d.boost = true; if (d < 4.2) tap(c, 'atk', 12, 4); }, { delay: 0 }),
    pass: Object.assign((c, me, e, q, d) => {
      const t = c.t, dx = e.pos.x - me.pos.x, dz = e.pos.z - me.pos.z; if (t < (c.out || 0)) { go(c.ox - me.pos.x * 0.03, c.oz - me.pos.z * 0.045); D.d.boost = me.fury > 1; return; } const p = me.fury < 12 && d > 4 ? brazier(me, 20) : null; if (p) { go(p.x - me.pos.x, p.z - me.pos.z); D.d.boost = me.fury > 3; return; }
      go(dx, dz); D.d.boost = d > 2.2; const sp = hyp(me.vel.x, me.vel.z); if (d < 2.6 + sp * 0.07 && t > (c.nx || 0)) { tap(c, 'atk', 14, 4); if (!c.k) c.k = t; if (t - c.k > 0.12) { const w = sp > 5 ? [me.vel.x / sp, me.vel.z / sp] : [dx / d, dz / d], a = (Math.random() - 0.5) * 1.2; c.ox = w[0] * Math.cos(a) - w[1] * Math.sin(a); c.oz = w[0] * Math.sin(a) + w[1] * Math.cos(a); c.out = t + 0.45 + Math.random() * 0.4; c.nx = c.out; c.k = 0; } }
    }, { delay: 0 }),
    slam: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); D.d.boost = d > 7; const k = c.t - (c.j || -9); if (k < 0.3) D.d.jump = true; if (k > 0.12 && k < 0.85 && !me.ground) D.d.atk = true; if (k > 1.15 && d < 6.5 && me.ground) { c.j = c.t; D.d.jump = true; } }, { delay: 0 }),
    bash: Object.assign((c, me, e, q, d) => { go(e.pos.x - me.pos.x, e.pos.z - me.pos.z); const p = me.fury < 8 ? brazier(me, 30) : null; if (p) { go(p.x - me.pos.x, p.z - me.pos.z); return; } D.d.boost = d > 1.5; D.d.block = d < 9; if (q.st === 'stagger' && d < 3.2) { D.d.block = false; tap(c, 'atk', 11, 4); } }, { delay: 12 }),
    circle: Object.assign((c, me, e, q, d) => {
      const dx = e.pos.x - me.pos.x, dz = e.pos.z - me.pos.z, s = (c.sd = c.sd || (Math.random() < 0.5 ? 1 : -1)); if (d > 8) { go(dx, dz); D.d.boost = true; return; } const open = q.st === 'recoil' || (q.st === 'atk' && q.t > q.a) || q.st === 'getup';
      if (open || c.t < (c.in || 0)) { if (open && c.t > (c.in || 0)) c.in = c.t + 0.5; go(dx, dz); D.d.boost = d > 3; if (d < 3) tap(c, 'atk', 11, 4); return; } const k = (d - 4) * 0.6; go(-dz * s + dx * k, dx * s + dz * k); if (c.t - (c.lz || 0) > 2.5) { c.lz = c.t; c.in = c.t + 0.6; }
    }, { delay: 12 }),
    // somebody's first evening: walks up to him, taps, looks at the buttons, forgets the shield
    novice: Object.assign((c, me, e, q, d) => {
      if (!c.w || c.t > c.w) { c.w = c.t + 0.5 + Math.random() * 0.9; c.m = Math.random(); } if (c.m < 0.12) return; go(e.pos.x - me.pos.x + Math.sin(c.t) * 1.5, e.pos.z - me.pos.z + Math.cos(c.t * 1.3) * 1.5, d < 1.6 ? 0.1 : 1);
      D.d.boost = d > 9 && c.m > 0.4; if (d < 3.6 && c.m > 0.3) tap(c, 'atk', 16 + ((c.m * 14) | 0), 5); if (c.m > 0.9) D.d.atk = d < 6; if (c.m > 0.22 && c.m < 0.3) D.d.block = true; if (c.m > 0.5 && c.m < 0.54) tap(c, 'jump', 30, 5);
    }, { delay: 24 }),
    idle: Object.assign(() => {}, { delay: 0 }),
  };
  const nearest = (me) => { let e = null, bd = 1e9; for (const g of Match.glads) if (g.team !== me.team && g.alive && !g.hidden) { const q = hyp(g.pos.x - me.pos.x, g.pos.z - me.pos.z) - (g === Match.lockT ? 1.5 : 0); if (q < bd) { bd = q; e = g; } } return e; };
  function press(hand, c) { // one frame of a hand
    const M = Match, me = M.me; D.x = D.y = 0; D.d = {}; c.t = V.now / 1000; c.f++;
    if (me && me.alive && !M.view && (M.phase === 'play' || M.phase === 'ot') && !M.final.on) { const e = nearest(me); if (e) { const d = hyp(e.pos.x - me.pos.x, e.pos.z - me.pos.z) || 0.01, h = H[hand]; if (c.foe !== e) { c.foe = e; c.h = []; } const B = S.bless, wb = B.active && d > 5 ? hyp(me.pos.x - B.pos.x, me.pos.z - B.pos.z) : 99, seen = wb < 24 && !h.man && hand !== 'idle' && wb < hyp(e.pos.x - B.pos.x, e.pos.z - B.pos.z) + 2; c.h.push({ st: e.st, t: e.atk ? e.atk.t : 0, w: e.atk ? e.atk.def.wind : 0, a: e.atk ? e.atk.def.wind + e.atk.def.act : 0, id: e.atk || (e.st === 'charge' ? 'c' : null), d }); while (c.h.length > h.delay + 1) c.h.shift(); if (seen) { go(B.pos.x - me.pos.x, B.pos.z - me.pos.z); D.d.boost = me.fury > 1; } else h(c, me, e, c.h[0], d); } /* (whoever fights with one trick still has eyes in his head: a golden wreath that is no farther from him than from the other man he runs for) */ } else { c.do = null; c.bl = 0; }
    D.pr = {}; for (const b in D.d) if (D.d[b] && !D.prev[b]) D.pr[b] = true; D.prev = D.d;
  }
  // ---- the books: every round (when, how long, who, whose wreath), and how it all ended
  let R = null; const mine = (g) => !!g && g === Match.me, put = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
  Bus.on('ko', (e) => { if (R && Match.active) { R.koF = R.f; if (R.r) { R.r.end = S.time; R.r.win = e.v.team !== Match.me.team; R.r.kind = e.kind; } } });
  Bus.on('bless', (e) => { if (R && R.r) R.r.took = e.g.team === Match.me.team ? 'me' : 'foe'; });
  Bus.on('hit', (e) => { if (!R || !Match.active || !e.a) return; const k = e.kind === 'hit' ? (e.a.atk ? e.a.atk.kind : 'hit') : e.kind, w = mine(e.a) ? R.my : e.a.team === Match.me.team ? null : R.his; if (!w) return; const A = e.v.atk; if (w === R.my && k !== 'hit' && k !== 'splat') { mem.push(k); if (mem.length > 5) mem.shift(); } put(w.kinds, k); if (!e.key && e.key != null) return; put(w.met, e.v.st === 'atk' && A ? (A.t < A.def.wind ? 'drawing back' : A.t < A.def.wind + A.def.act ? 'striking' : 'after a blow') : e.v.st); w.dmg += e.dmg; if (e.edge != null) put(w.edge, e.edge > 1 ? 'fresh' : e.edge < 1 ? 'worn' : 'plain'); });
  for (const [ev, f] of [['block', 'blk'], ['guardBreak', 'brk']]) Bus.on(ev, (e) => { if (R && Match.active && e.a && e.v) (mine(e.v) ? R.my : R.his)[f]++; }); // (whose shield)
  Bus.on('swing', (e) => { if (R && Match.active && e.g.brain && e.kind === 'l1' && e.g.atk && e.g.atk.tell !== 0) R.wind.push(+e.g.atk.def.wind.toFixed(3)); }); // (tell 0: struck into a mistake or a drum roll, nobody was meant to read it)
  window.__hands = Object.keys(H);
  window.__fight = (o) => {
    const M = Match, P = Prog.S; let s = o.seed >>> 0; Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    mem.length = 0; if (M.active) M.toMenu(); for (const k in P.mmr) P.mmr[k] = o.mmr; for (const k in P.games) P.games[k] = o.games; P.stats.matches = Math.max(o.games, 0); P.ease = {}; for (const k in P.mmr) P.ease[k] = o.ease; P.streak = 0; P.meta = undefined; D.prev = {};
    if (o.arm) { P.own[o.arm] = P.own[o.arm] || 0; P.equip.style = o.arm; } if (o.foe && Meta.force) Meta.force(o.foe); M.start(o.mode);
    const c = { f: 0 }, f0 = M.glads.find((g) => g.team !== M.me.team); R = { f: 0, rounds: [], koF: -9, my: { kinds: {}, dmg: 0, edge: {}, met: {}, blk: 0, brk: 0 }, his: { kinds: {}, dmg: 0, edge: {}, met: {}, blk: 0, brk: 0 }, wind: [], over: null, live: 0 }; let t0 = null;
    const step = () => { press(o.hand, c); M.update(1 / 60); V.now += 1000 / 60; R.f++; for (const [id, t] of V.timers) if (t.at <= V.now && !t.every) { V.timers.delete(id); try { t.f(...t.a); } catch (e) { console.error(e); } } };
    while (M.active && !['end', 'celebrate', 'done'].includes(M.phase) && R.f < 60 * 900) {
      step(); const live = M.phase === 'play' || M.phase === 'ot'; if (!live) { if (M.phase === 'intro' && M.t < 2.6) M.t = 2.6; continue; } if (t0 == null) t0 = R.f; if (M.final.on || M.roundT > 0) continue; R.live++;
      if (!R.r || R.r.no !== M.round || (R.r.ot !== M.ot && R.r.end)) { R.r = { no: M.round, ot: M.ot, t: S.time, s: M.score.slice(), w: S.bless.active ? (Math.abs(S.bless.pos.x) < 4 ? 'mid' : S.bless.pos.x < 0 ? 'me' : 'foe') : '' }; R.rounds.push(R.r); }
      if ((M.lastFall || M.ot) && R.over == null) R.over = R.f;
    }
    const r = { hand: o.hand, sk: o.sk, seed: o.seed, foe: f0.name, tm: (f0.brain && f0.brain.tm) || '', skill: +f0.skill.toFixed(2), score: [M.score[M.me.team], M.score[1 - M.me.team]], win: M.winner === M.me.team, sec: +((R.f - (t0 || 0)) / 60).toFixed(1), live: +(R.live / 60).toFixed(1), end: R.f - R.koF < 3 ? 'blow' : R.f >= 60 * 900 ? 'never' : 'clock', over: R.over == null ? 0 : +((R.f - R.over) / 60).toFixed(1), ot: M.ot, last: !!M.lastFall,
      rounds: R.rounds.filter((q) => q.end).map((q) => ({ l: +(q.end - q.t).toFixed(1), w: q.win ? 1 : 0, k: q.kind, g: q.s[M.me.team] - q.s[1 - M.me.team], b: q.w, t: q.took || '' })), my: R.my, his: R.his, wind: R.wind, par: [M.me.stats.par, f0.stats.par] };
    R = null; M.toMenu(); return r;
  };
}

(async () => {
  const o = { hands: 'person,good,mash,parry,turtle,heavy', ranks: 'diamond,grand,imperator', n: 2, seed: 1, mode: 'duel', list: 0, why: 0, games: 20, ease: 0, minutes: 30, out: '', foe: '', arm: '' }, a = process.argv.slice(2); while (a.length) { const k = a.shift().replace(/^--/, ''), v = a.shift(); if (!(k in o)) { console.error('unknown option --' + k); process.exit(2); } o[k] = v; }
  const hands = o.hands.split(','), ranks = String(o.ranks).split(',').map((r) => { const s = r in RANKS ? RANKS[r] : +r; if (!(s > 0)) { console.error('unknown rank ' + r); process.exit(2); } return [r, s]; }), t0 = Date.now(), all = [];
  const G = await (await H.open({ q: 0, w: 320, h: 240, dsf: 1, seed: 1, quiet: true, save: { v: 3, level: 20, tut: { asked: 1, done: 1 }, stats: { matches: 40, wins: 20 } } })).boot(); await G.ev(install);
  const known = await G.ev(() => window.__hands), odd = hands.find((h) => !known.includes(h)); if (odd) { console.error(`unknown hand ${odd}; there are ${known.join(' ')}`); process.exit(2); }
  for (let i = 0; i < +o.n && Date.now() - t0 < o.minutes * 6e4; i++) for (const [rank, sk] of ranks) for (const hand of hands) {
    const r = await G.ev((q) => window.__fight(q), { hand, sk, mmr: MMR(sk), seed: +o.seed + i, mode: o.mode, games: +o.games, ease: +o.ease, foe: o.foe, arm: o.arm }); r.rank = rank; all.push(r); if (o.out) fs.appendFileSync(o.out, JSON.stringify(r) + '\n');
    if (+o.list) console.log(`${hand.padEnd(8)}${rank.padEnd(10)}${r.score.join(':')} ${r.win ? 'won ' : 'lost'} ${String(r.sec).padStart(5)} s, ends by the ${r.end}${r.over ? `, ${r.over} s past the clock${r.ot ? ', overtime' : ''}` : ''}   ${r.foe} (${r.tm || 'plain'}, ${r.skill})`);
  }
  report(all, hands, ranks, +o.why); G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('HANDS FAILED', e); process.exit(1); });

function report(all, hands, ranks, why) {
  const pc = (x, y) => (y ? `${Math.round(100 * x / y)} %` : '-'), sum = (l, f) => l.reduce((s, x) => s + f(x), 0), mid = (l, q = 0.5) => { l = l.slice().sort((x, y) => x - y); return l.length ? l[Math.min(l.length - 1, Math.floor(l.length * q))] : 0; };
  const cell = (l) => { const w = sum(l, (r) => r.score[0]), n = w + sum(l, (r) => r.score[1]); return `${pc(w, n).padStart(5)} ${`${w}:${n - w}`.padStart(7)} ${`${l.filter((r) => r.win).length}/${l.length}`.padStart(5)}`; };
  console.log(`\nrounds won (rounds, duels won)\n${''.padEnd(9)}${ranks.map(([r]) => String(r).padEnd(24)).join('')}all`); for (const h of hands) { const L = all.filter((r) => r.hand === h); console.log(`${h.padEnd(9)}${ranks.map(([r]) => cell(L.filter((x) => x.rank === r)).padEnd(24)).join('')}${cell(L)}`); }
  if (hands.length > 1) console.log(`${'all'.padEnd(9)}${ranks.map(([r]) => cell(all.filter((x) => x.rank === r)).padEnd(24)).join('')}${cell(all)}`);
  if (why) for (const h of hands) { // how a hand comes by what it does: in what state its blows met him, and his met the hand
    const L = all.filter((r) => r.hand === h), side = (k) => { const m = {}, n = {}; for (const r of L) { for (const x in r[k].met) m[x] = (m[x] || 0) + r[k].met[x]; for (const x in r[k].kinds) n[x] = (n[x] || 0) + r[k].kinds[x]; } const t = sum(Object.values(m), (x) => x), row = (o, f) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 7).map(([a, b]) => `${a} ${f(b)}`).join(', '); return `${(sum(L, (r) => r[k].dmg) / Math.max(1, t)).toFixed(1)} a blow (${row(n, (b) => (b / L.length).toFixed(1))}), it met him: ${row(m, (b) => pc(b, t))}`; }, per = (k, f) => (sum(L, (r) => r[k][f]) / L.length).toFixed(1);
    console.log(`${h}\n   mine: ${side('my')}\n   his:  ${side('his')}\n   my shield held ${per('my', 'blk')} times a duel and broke ${per('my', 'brk')}, his held ${per('his', 'blk')} and broke ${per('his', 'brk')}`);
  }
  console.log(`parries a duel, mine and his: ${hands.map((h) => { const L = all.filter((r) => r.hand === h); return `${h} ${(sum(L, (r) => r.par[0]) / L.length).toFixed(1)} and ${(sum(L, (r) => r.par[1]) / L.length).toFixed(1)}`; }).join(', ')}`);
  const T = all.map((r) => r.sec), rd = all.flatMap((r) => r.rounds), E = {}, over = all.filter((r) => r.over), W = all.flatMap((r) => r.wind); for (const r of all) E[r.end] = (E[r.end] || 0) + 1;
  console.log(`\n${all.length} duels: median ${mid(T).toFixed(0)} s (a tenth over ${mid(T, 0.9).toFixed(0)}, the longest ${Math.max(...T).toFixed(0)}), ${(rd.length / all.length).toFixed(1)} rounds of ${mid(rd.map((x) => x.l)).toFixed(1)} s; ended by ${Object.entries(E).map(([k, v]) => `${k} ${v} (${pc(v, all.length)})`).join(', ')}`);
  console.log(`past the clock: ${over.length} (${pc(over.length, all.length)}), median ${mid(over.map((r) => r.over)).toFixed(0)} s, the longest ${over.length ? Math.max(...over.map((r) => r.over)).toFixed(0) : 0} s; ${all.filter((r) => r.ot).length} through overtime; won by one: ${pc(all.filter((r) => Math.abs(r.score[0] - r.score[1]) === 1).length, all.length)}`);
  const gap = (g) => rd.filter((x) => g(x.g)), up2 = gap((g) => g >= 2), dn2 = gap((g) => g <= -2), w = (l) => pc(sum(l, (x) => x.w), l.length); console.log(`rounds won when two or more ahead ${w(up2)} of ${up2.length}, level ${w(gap((g) => !g))}, two or more behind ${w(dn2)} of ${dn2.length}`);
  for (const [b, n] of [['me', 'on my side'], ['mid', 'in the middle'], ['foe', 'on his side'], ['', 'none']]) { const l = rd.filter((x) => x.b === b); if (l.length) console.log(`  wreath ${n.padEnd(14)} ${String(l.length).padStart(4)} rounds, won ${w(l).padStart(5)}; I took it ${pc(l.filter((x) => x.t === 'me').length, l.length)} (won ${w(l.filter((x) => x.t === 'me'))}), he ${pc(l.filter((x) => x.t === 'foe').length, l.length)} (won ${w(l.filter((x) => x.t === 'foe'))})`); }
  const back = all.filter((r) => r.rounds.some((x) => x.g <= -2)), lead = all.filter((r) => r.rounds.some((x) => x.g >= 2)); console.log(`duels in which I was once two behind: ${back.length}, won ${back.filter((r) => r.win).length}; two ahead: ${lead.length}, lost ${lead.filter((r) => !r.win).length}`);
  for (const [k, n] of [['my', 'my'], ['his', 'his']]) { const e = {}, q = {}; for (const r of all) { for (const x in r[k].edge) e[x] = (e[x] || 0) + r[k].edge[x]; for (const x in r[k].kinds) q[x] = (q[x] || 0) + r[k].kinds[x]; } const N = Object.values(e).reduce((x, y) => x + y, 0), M = Object.values(q).reduce((x, y) => x + y, 0); console.log(`${n} blows that landed: ${Object.entries(q).sort((x, y) => y[1] - x[1]).slice(0, 7).map(([x, y]) => `${x} ${pc(y, M)}`).join(', ')}${N ? `; fresh ${pc(e.fresh || 0, N)}, worn ${pc(e.worn || 0, N)}` : ''}`); }
  const six = ['person', 'good', 'mash', 'parry', 'turtle', 'heavy'], share = (h) => { const L = all.filter((r) => r.hand === h), w = sum(L, (r) => r.score[0]); return 100 * w / Math.max(1, w + sum(L, (r) => r.score[1])); }, say = (n, ok, v) => `${n} ${ok ? 'yes' : 'NO'} (${v})`;
  if (six.every((h) => hands.includes(h))) { const s = six.map(share), at = (h) => s[six.indexOf(h)], f = (v) => v.toFixed(0) + ' %'; console.log(`the bars: ${[say('all six between 44 and 64 %', Math.min(...s) >= 43.5 && Math.max(...s) <= 64.5, `${f(Math.min(...s))} to ${f(Math.max(...s))}`), say('good at the top', at('good') >= Math.max(...s) - 0.01, f(at('good'))), say('parry not under 45 %', at('parry') >= 44.5, f(at('parry'))), say('median under 170 s', mid(T) < 170, mid(T).toFixed(0) + ' s'), say('97 of 100 end with a blow', (E.blow || 0) / all.length >= 0.97, pc(E.blow || 0, all.length))].join('; ')}`); }
  if (W.length) console.log(`his first cut is drawn back for ${mid(W, 0).toFixed(2)} s at least, ${mid(W).toFixed(2)} in the middle; held back by a quarter more: ${pc(W.filter((x) => x > 0.45).length, W.length)}`);
}
