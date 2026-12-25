// What does a rival's trick cost? One hand fights round after round against each of the twelve, the score put back to 3:3 at every count (Flamma: to the match point, where he refuses): without the trick (off),
// with it and doing nothing about it (on), and doing what the line at the count says (answer). Nothing is drawn or heard; the fight itself is untouched.
//
//   node trick-duel.js [--foes crixus,verus] [--hand person|good|brawler] [--sk 0.55 (whom the ladder sends: 0.1 … 0.95)] [--n 80 (rounds in one go)] [--reps 3] [--seed 1] [--ways off,on,answer] [--out rounds.jsonl]
//   GLADIUS=<other page> node trick-duel.js …      the same on another copy of the page
//
// The bar (fight round): whoever does nothing about a trick loses at most five points of a hundred DUELS by it, whoever answers wins some back. The last table turns rounds into duels (first to five; the trick runs from
// three rounds on, or from two behind). Eighty rounds are off by six points either way: decide on 300 or more. What the hand cannot feel: Hermes' weapons are drawn (compare many short goes: --n 10 --reps 30), fury matters
// little to it (Tigris), and with sand in its eyes it simply does nothing for a moment (Scylax).
const H = require('./harness.js'), fs = require('fs'), MMR = (s) => Math.max(0, Math.round((s - 0.1) / 0.85 * 2200)), ALL = ['flamma', 'spiculus', 'crixus', 'priscus', 'verus', 'tetraites', 'carpophorus', 'hermes', 'tigris', 'ursus', 'achillia', 'scylax'];

// ---- in the page: a hand that sees with a person's delay, what it does about each trick, and rounds without pictures
function install() {
  const S = Sim, V = __V, hyp = Math.hypot, D = { x: 0, y: 0, d: {}, pr: {}, prev: {} }, mv = { x: 0, y: 0 }, nop = () => 0;
  Input.move = () => { mv.x = D.x; mv.y = D.y; return mv; }; Input.down = (n) => !!D.d[n]; Input.pressed = (n) => !!D.pr[n];
  for (const [k, x] of [['FX', FX], ['HUD', HUD], ['Sound', Sound], ['S', Sound.S]]) for (const f of Object.keys(x)) { let v; try { v = x[f]; } catch (e) { continue; } if (typeof v === 'function' && !(k === 'FX' && f === 'qn')) { try { x[f] = k === 'HUD' && f === 'chip' ? (q) => { if (window.__chips) window.__chips.push(q); } : nop; } catch (e) { /* only to be read */ } } }
  Replay.capture = nop; /* (a duel of many rounds on the last film would be long) */
  Bus.on('matchStart', ({ M }) => { if (M.active) for (const g of M.glads) if (g.rig) for (const f of ['animate', 'setCharge', 'setRole']) if (typeof g.rig[f] === 'function') g.rig[f] = nop; });
  // ---- what every hand can do: steer towards a point (the stick is turned with the camera), tap a button every so many frames, find a brazier
  const go = (x, z, m = 1) => { const l = hyp(x, z) || 1, fx = Math.sin(Cam.yaw), fz = Math.cos(Cam.yaw); x *= m / l; z *= m / l; D.y = x * fx + z * fz; D.x = x * -fz + z * fx; };
  const tap = (c, b, every, hold) => { const k = c.f - (c['t' + b] || -99); if (k >= every) { c['t' + b] = c.f; D.d[b] = true; } else if (k < hold) D.d[b] = true; };
  const brazier = (me, r) => { let b = null, bd = r; for (const p of S.pads) if (p.active && !p.off) { const d = hyp(p.x - me.pos.x, p.z - me.pos.z) * (p.big ? 0.8 : 1.6); if (d < bd) { bd = d; b = p; } } return b; };
  // a hand: (c: its memory, me, e: the foe, q: what it saw of him `delay` frames ago { st, t: into the blow, w: end of the wind-up, a: end of the blow, id, d }, d: how far he is now)
  // somebody who thinks. guard, dodge: how often he answers a blow that way; heavy: how much he likes the heavy blow; wait: up to how long he looks for the next opening
  const man = (K) => Object.assign((c, me, e, q, d) => {
    const t = c.t, far = me.arm.far || 1, rnd = Math.random;
    const open = q.st === 'stagger' || q.st === 'recoil' || q.st === 'getup' || (q.st === 'atk' && q.t > q.a), threat = (q.st === 'atk' && q.t < q.a && q.id !== c.saw && q.d < 4) || (q.st === 'charge' && q.d < 4.4 && !(c.saw === 'c' && t - c.sawT < 0.8));
    if (threat) { c.saw = q.st === 'charge' ? 'c' : q.id; c.sawT = t; const r = rnd(); if (r < K.guard) { c.bl = t + 0.25 + rnd() * 0.25; c.do = null; } else if (r < K.guard + (K.dodge || 0)) { c.ro = { t, s: rnd() < 0.5 ? 1 : -1 }; c.do = null; } }
    const low = me.hp < 45 && e.hp > me.hp + 30, B = S.bless.pos, mb = hyp(me.pos.x - B.x, me.pos.z - B.z), bl = S.bless.active && mb < 24 && hyp(e.pos.x - B.x, e.pos.z - B.z) > mb - 4 && d > 5 ? { x: B.x, z: B.z } : null, p = bl || ((me.fury < 8 && d > 6) || (low && d > 5) ? brazier(me, 24) : null);
    go(p ? p.x - me.pos.x : e.pos.x - me.pos.x, p ? p.z - me.pos.z : e.pos.z - me.pos.z); D.d.boost = (d > 7 || !!bl) && me.fury > (bl ? 1 : 20) && !(t < c.bl);
    if (c.ro) { const k = t - c.ro.t, dx = (e.pos.x - me.pos.x) / d, dz = (e.pos.z - me.pos.z) / d; go(-dz * c.ro.s - dx * 0.5, dx * c.ro.s - dz * 0.5); D.d.jump = k < 0.05 || (k > 0.12 && k < 0.18); if (k > 0.45) c.ro = null; return; }
    if (t < c.bl) { D.d.block = true; D.x *= 0.3; D.y *= 0.3; return; }
    if (me.st === 'tumble') { if (rnd() < 0.02) tap(c, 'jump', 20, 4); return; }
    if (c.do && c.do.k === 'hv') { const o = c.do; D.d.atk = true; if ((d < 2.75 * far && me.charge > o.p) || t - o.t > 1.5 || (me.st !== 'charge' && t - o.t > 0.45)) { D.d.atk = false; c.do = null; c.nx = t + 0.25; } return; }
    if (c.do && c.do.k === 'cut') { const o = c.do; if (d > 3.8 * far && !o.i) { c.do = null; return; } D.d.atk = (c.f - o.f) % 11 < 4; if (c.f - o.f >= 11 * o.n - 6) c.do = null; else o.i = 1; return; }
    if (d > 6) return; if (open && d < 3.4 * far && (c.op !== q.id || q.st !== 'atk')) { c.op = q.id; c.do = rnd() < K.heavy * 0.5 ? { k: 'hv', t, p: 0.1 } : { k: 'cut', i: 0, n: 3, f: c.f }; return; }
    if (d < 2.7 * far) { D.x *= 0.2; D.y *= 0.2; }
    if (t < (c.nx || 0)) { const s = (c.sd = c.sd || 1), x = D.x, y = D.y; D.x = x * 0.3 - y * s; D.y = y * 0.3 + x * s; return; }
    if (d < 4.6 && rnd() < K.heavy * (q.st === 'block' ? 3 : 1) * 0.1) { c.do = { k: 'hv', t, p: rnd() * 0.5 }; return; }
    if (d < 2.9 * far) { c.do = { k: 'cut', i: 0, n: 1 + ((rnd() * 3) | 0), f: c.f }; c.nx = t + 0.35 + rnd() * K.wait; c.sd = rnd() < 0.5 ? 1 : -1; }
  }, { delay: K.delay });
  const H = { person: man({ delay: 15, guard: 0.4, heavy: 0.35, wait: 0.7 }), good: man({ delay: 12, guard: 0.5, dodge: 0.15, heavy: 0.3, wait: 0.5 }), brawler: man({ delay: 17, guard: 0.08, heavy: 0.25, wait: 0.35 }) };
  const nearest = (me) => { let e = null, bd = 1e9; for (const g of Match.glads) if (g.team !== me.team && g.alive && !g.hidden) { const q = hyp(g.pos.x - me.pos.x, g.pos.z - me.pos.z) - (g === Match.lockT ? 1.5 : 0); if (q < bd) { bd = q; e = g; } } return e; };
  const seenAt = (c, k, t) => { if (!k) { c.k = ''; return 0; } if (c.k !== k) { c.k = k; c.kt = t; c.coin = Math.random(); } return t - c.kt; };
  function answer(c, me, e, d) {
    const K = window.Tricks || __G.Tricks, T = K && K.T; if (!T || !T.live || T.g !== e) return false; const t = c.t, m = T.mem, dx = e.pos.x - me.pos.x, dz = e.pos.z - me.pos.z, id = e.rival.id, age = id === 'tigris' ? seenAt(c, e.st === 'atk' ? 'cut' : '', t) + 0.12 : seenAt(c, id === 'carpophorus' ? ((T.act === 't_throw' && !T.did) || (m.f && !m.f.st && m.f.side > 8) ? 'throw' + T.n : '') : id === 'ursus' ? (m.till || T.act === 't_roar' ? 'rage' : T.act) : T.act + (m.dig ? 'dig' : '') + (id === 'tetraites' && T.first ? 'first' : '') + (m.f ? 'fly' : '') + (m.r ? 'roses' + m.r : ''), t); if (id === 'hermes') { c.hh = HM[e.cos.style] || null; return false; } if (!c.k || age < 0.27) return false; const s = c.coin < 0.5 ? 1 : -1;
    if (id === 'tigris') { if (e.st === 'atk' && e.atk && e.atk.t < e.atk.def.wind + e.atk.def.act && d < 3.4) { D.d.block = true; return true; } return false; }
    if (id === 'flamma' && T.act === 't_knee') { go(dx, dz, d < 1.9 ? 0 : 0.8); c.hs = D.prev.atk ? (c.hs || 0) + 1 : 0; D.d.atk = me.st === 'charge' || !!(me.atk && me.atk.kept) || (me.st === 'idle' && c.hs < 24); return true; }
    if (id === 'tetraites' && T.first) { go(dx, dz); D.d.boost = d > 3.5 && me.fury > 4; if (d < 3.1) tap(c, 'atk', 11, 4); return true; }
    if (id === 'ursus' && T.act === 't_wind') { go(dx, dz, d < 1.8 ? 0.2 : 1); D.d.boost = d > 3 && me.fury > 2; if (d < 3) tap(c, 'atk', 11, 4); return true; }
    if (id === 'crixus' && T.act === 't_stamp' && !T.did) { D.d.jump = me.ground && e.stT > 0.4 && e.stT < 0.7 && c.f % 6 < 3; go(-dx, -dz, 0.6); return true; }
    if (id === 'scylax' && T.act === 't_sand' && !T.did) { D.d.block = true; return true; }
    if (id === 'spiculus' && T.act === 't_bow' && !T.did) { go(dx, dz, d < 1.8 ? 0.2 : 1); D.d.boost = d > 6 && me.fury > 5; if (d < 3.2) tap(c, 'atk', 11, 4); return true; }
    if (id === 'priscus' && T.act === 't_wait') { if (c.coin < 0.5) { go(-dx, -dz, d < 4 ? 0.7 : 0); return true; } if (d > 3) go(dx, dz, 0.6); D.d.atk = !(me.st === 'charge' && me.charge > 0.12 && d < 3); return true; }
    if (id === 'verus' && m.dig) { const a = Math.abs(angDiff(e.yaw, Math.atan2(-dx, -dz))); const k = (d - 2.3) * 0.7; go(-dz / d * s + dx / d * k, dx / d * s + dz / d * k); if (a > 1.35 && d < 3) { go(dx, dz, 0.4); tap(c, 'atk', 11, 4); } return true; }
    if (id === 'carpophorus') { if (c.coin < 0.5) D.d.block = true; else go(-dz * s, dx * s); return true; }
    if (id === 'ursus' && (m.till || T.act === 't_roar')) { const r = hyp(me.pos.x / 33, me.pos.z / 21), w = r > 0.8 ? 1 : 0; go(-dx / d - me.pos.x / 33 * 1.6 * w - dz / d * s * w, -dz / d - me.pos.z / 21 * 1.6 * w + dx / d * s * w); D.d.boost = me.fury > 3 && d < 9; return true; }
    if (id === 'achillia' && m.r) { const x = m.x - me.pos.x, z = m.z - me.pos.z, l = hyp(x, z); go(x, z, l < 0.4 ? 0 : 1); return true; }
    return false;
  }
  const HM = { st_gladius: man({ delay: 15, guard: 0.4, heavy: 1, wait: 0.7 }), st_spear: man({ delay: 15, guard: 0.3, dodge: 0.35, heavy: 0.2, wait: 0.35 }), st_twin: man({ delay: 15, guard: 0.75, heavy: 0.2, wait: 0.8 }), st_maul: man({ delay: 15, guard: 0.1, dodge: 0.5, heavy: 0.15, wait: 0.9 }) };
  let EL = null; const dark = () => { const e = EL || (EL = document.getElementById('tkSand')); return !!e && e.classList.contains('on') && +e.style.opacity > 0.45; }; /* (sand in the eyes: a hand that sees nothing does nothing) */
  function press(hand, c) { // one frame of a hand
    const M = Match, me = M.me; D.x = D.y = 0; D.d = {}; c.t = V.now / 1000; c.f++;
    if (me && me.alive && !M.view && (M.phase === 'play' || M.phase === 'ot') && !M.final.on) { const e = nearest(me); if (e) { const d = hyp(e.pos.x - me.pos.x, e.pos.z - me.pos.z) || 0.01, h = (c.ans && c.hh) || H[hand]; if (c.foe !== e) { c.foe = e; c.h = []; } if (c.ans && answer(c, me, e, d)) { D.pr = {}; for (const b in D.d) if (D.d[b] && !D.prev[b]) D.pr[b] = true; D.prev = D.d; return; } c.h.push({ st: e.st, t: e.atk ? e.atk.t : 0, w: e.atk ? e.atk.def.wind : 0, a: e.atk ? e.atk.def.wind + e.atk.def.act : 0, id: e.atk || (e.st === 'charge' ? 'c' : null), d }); while (c.h.length > h.delay + 1) c.h.shift(); h(c, me, e, c.h[0], d); } } else { c.do = null; c.bl = 0; }
    D.pr = {}; for (const b in D.d) if (D.d[b] && !D.prev[b]) D.pr[b] = true; D.prev = D.d;
  }
  let foeOut = null, onHit = null; Bus.on('ko', (e) => { if (foeOut && Match.active) foeOut(e); }); Bus.on('hit', (e) => { if (onHit) onHit(e); });
  // rounds under a trick (on) or without it (off), the score put back to 3:3 at every count; Flamma's stands at the match point
  window.__rounds = (o) => {
    const M = Match, P = Prog.S, K = __G.Tricks; let s = o.seed >>> 0; Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    if (M.active) M.toMenu(); for (const k in P.mmr) P.mmr[k] = o.mmr; for (const k in P.games) P.games[k] = 20; P.stats.matches = 40; P.ease = {}; for (const k in P.mmr) P.ease[k] = 0; P.streak = 0; D.prev = {}; if (o.arm) { P.own[o.arm] = 0; P.equip.style = o.arm; } K.off = !o.on; if (!P.tut) P.tut = {}; P.tut.asked = true;
    const tickT = () => { V.now += 1000 / 60; for (const [id, t] of V.timers) if (t.at <= V.now && !t.every) { V.timers.delete(id); try { t.f(...t.a); } catch (e) { console.error(e); } } }; __G.Meta.ACT.rivalDuel(null, null, o.foe); for (let i = 0; i < 1800 && !(M.active && !M.attract && M.me); i++) { try { M.update(1 / 60); } catch (e) { /* (the title behind it) */ } tickT(); } const c = { f: 0 }, foe = M.glads.find((g) => g.team !== M.me.team), out = { foe: foe.name, skill: +foe.skill.toFixed(3), n: 0, win: 0, sec: 0, chips: {}, hpw: 0, live: 0, dmgMe: 0, dmgHis: 0, never: 0 }; let last = null, lv = false; const chips = window.__chips = [];
    let f = 0, r0 = 0, pf = ''; const put3 = () => { const e = M.target - 1, F = o.foe === 'flamma'; M.score[0] = F ? e : 3; M.score[1] = 3; M.clock = 120; if (F && K.T.mem) K.T.mem.spent = false; }, hit = (e) => { if (!M.active || !e.a) return; if (e.a === M.me) out.dmgMe += e.dmg; else if (e.v === M.me) out.dmgHis += e.dmg; };
    const ko0 = S.ko; S.ko = function (v, ...r) { if (o.foe !== 'flamma' || v === M.me || !v.alive) return ko0.call(this, v, ...r); if (this.refuse && this.refuse(v, r[0], r[1])) return; const q = this.refuse; this.refuse = null; M.score[0] = M.score[1] = 3; try { return ko0.call(this, v, ...r); } finally { this.refuse = q; } }; /* (at the match point the match would be over with him) */
    foeOut = (e) => { if (last !== null) return; last = e.v.team !== M.me.team ? 1 : 0; }; onHit = hit;
    while (M.active && out.n < o.n && f < 60 * 60 * o.n) {
      if (M.phase === 'intro' && M.t < 2.6) M.t = 2.6; if (M.phase === 'count' && pf !== 'count') { put3(); last = null; lv = false; } pf = M.phase;
      c.ans = o.answer; if (dark()) { D.pr = {}; D.d = {}; D.prev = {}; c.do = null; } else press(o.hand, c); M.update(1 / 60); V.now += 1000 / 60; f++; for (const [id, t] of V.timers) if (t.at <= V.now && !t.every) { V.timers.delete(id); try { t.f(...t.a); } catch (e) { console.error(e); } }
      const live = (M.phase === 'play' || M.phase === 'ot') && !(M.roundT > 0) && !M.final.on; if (live) { if (last === null) { r0++; if (K.T.live) lv = true; } }
      if (last !== null && last >= 0 && !(M.phase === 'count')) { out.n++; out.win += last; { const y = foe.cos.style, B = out.by || (out.by = {}), q = B[y] || (B[y] = [0, 0]); q[0]++; q[1] += last; } out.sec += r0 / 60; out.live += lv ? 1 : 0; out.hpw += last ? M.me.hp : 0; r0 = 0; last = -1; put3(); }
      if (last === -1 && M.phase === 'play' && !(M.roundT > 0) && M.glads.every((g) => g.alive)) last = null;
    }
    S.ko = ko0; foeOut = onHit = null; for (const x of chips) out.chips[x] = (out.chips[x] || 0) + 1; M.toMenu(); K.off = false; out.sec = +(out.sec / Math.max(1, out.n)).toFixed(1); return out;
  };
}

// ---- whole duels out of rounds: p without the trick, q under it
const N = 5, memo = (f) => { const m = {}; return (...a) => (a in m ? m[a] : (m[a] = f(...a))); };
const duel = (p, q) => { const f = memo((a, b, on) => { if (a >= N) return 1; if (b >= N) return 0; on = on || Math.max(a, b) >= 3 || a - b >= 2; const x = on ? q : p; return x * f(a + 1, b, on) + (1 - x) * f(a, b + 1, on); }); return f(0, 0, false); };
const flamma = (p, q) => { q = Math.min(p, q); const f = memo((a, b, up) => { if (a >= N) return 1; if (b >= N) return 0; if (a === N - 1 && !up) return q + (p - q) * f(a, b + 1, true) + (1 - p) * f(a, b + 1, false); return p * f(a + 1, b, up) + (1 - p) * f(a, b + 1, up); }); return f(0, 0, false); };

(async () => {
  const o = { foes: ALL.join(), hand: 'person', sk: 0.55, n: 80, reps: 3, seed: 1, ways: 'off,on,answer', out: '' }, a = process.argv.slice(2); while (a.length) o[a.shift().replace(/^--/, '')] = a.shift();
  const riv = {}; for (const id of ALL) riv[id] = { w: 2, l: 1, ko: 12, de: 9, met: 3, run: 1, g: 0, t: 1700000000000, last: 'W' };
  const G = await (await H.open({ q: 0, w: 320, h: 240, dsf: 1, seed: 1, quiet: true, save: { v: 3, level: 20, xp: 20000, tut: { asked: true, done: true }, stats: { matches: 40, wins: 20 }, meta: { riv } } })).boot(); await G.ev(install);
  const sum = {}, W = o.ways.split(','); for (let r = 0; r < +o.reps; r++) for (const foe of o.foes.split(',')) for (const way of W) {
    const x = await G.ev((q) => window.__rounds(q), { foe, hand: o.hand, mmr: MMR(+o.sk), n: +o.n, seed: +o.seed + r * 101, on: way !== 'off', answer: way === 'answer' }), s = ((sum[foe] = sum[foe] || {})[way] = sum[foe][way] || { n: 0, win: 0, sec: 0, a: 0, b: 0, chips: {} });
    s.n += x.n; s.win += x.win; s.sec += x.sec * x.n; s.a += x.dmgMe; s.b += x.dmgHis; for (const c in x.chips) s.chips[c] = (s.chips[c] || 0) + x.chips[c]; if (o.out) fs.appendFileSync(o.out, JSON.stringify(Object.assign({ foe, way, hand: o.hand, sk: +o.sk, r }, x)) + '\n');
    console.log(`${(foe + ' ' + way).padEnd(20)} ${s.win}/${s.n} = ${(100 * s.win / s.n).toFixed(0)} %  a round ${(s.sec / s.n).toFixed(1)} s  dealt ${(s.a / s.n).toFixed(0)} taken ${(s.b / s.n).toFixed(0)}  ${Object.entries(s.chips).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([c, n]) => c + ' ' + n).join(' · ')}`);
  }
  if (W.includes('off') && W.includes('on')) { console.log('\nduels to five won, in a hundred:   without   unanswered   answered'); for (const foe in sum) { const s = sum[foe], p = s.off.win / s.off.n, f = foe === 'flamma' ? flamma : duel, d = [duel(p, p), f(p, s.on.win / s.on.n), s.answer ? f(p, s.answer.win / s.answer.n) : null], t = (x) => (x == null ? '-' : (100 * x).toFixed(0)), cost = 100 * (d[0] - d[1]); console.log(`${foe.padEnd(34)} ${t(d[0]).padStart(6)} ${t(d[1]).padStart(11)} ${t(d[2]).padStart(11)}   ${cost > 5 ? 'costs ' + cost.toFixed(0) : 'ok'}`); } }
  console.log('errors', G.errors.slice(0, 3)); await G.close(); process.exit(G.errors.length ? 1 : 0);
})().catch((e) => { console.error('trick-duel failed', e); process.exit(1); });
