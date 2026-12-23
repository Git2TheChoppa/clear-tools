// run-check.js [--file path] [--only name,name]: what the Gauntlet promises, one promise after the other, on virtual time. Exits with 1 when one is broken.
//   save      an old save without the field, and a damaged one, both load · carry     health, purse and omens go from bout to bout, the heal is the one on the label
//   offers    three different cards, never a finished omen, pairs only with both gods, rarer with depth · bills  every bout of 200 runs has valid foes and never too many at once
//   omens     every omen, every level: taken, triggered with everything the simulation can report, and it must change something · resume  after a reload of the page the same run goes on
//   daily     one day one run, another day another · leave  walking out in the middle leaves nothing behind for the next match · again  "Run it back" is on the sand within two seconds
//   wind      the second wind once, then the end; you and the last foe fall together · free  the wooden sword · altar  prices, limits, what it changes
//   debt      who ended the last run comes back with part of the purse, once, and pays when he falls
const { openPlayer, player, real } = require('./run-play.js');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1] || true; }, only = arg('only', '') ? String(arg('only', '')).split(',') : null;
let bad = 0, G = null, n = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log((c ? 'ok    ' : 'FAIL  ') + name + (info !== '' ? '  ' + info : '')); return c; };

// ---- runs in the page: a few verbs on top of run-play's
function verbs() {
  const Z = window.__G, V = window.__V, A = Z.Gauntlet, M = Z.Match; document.getAnimations = () => [];
  const W = (window.__w = {});
  W.step = (sec) => V.step(sec * 1000, 'none');
  W.until = async (f, sec = 20) => { for (let i = 0; i < sec * 20; i++) { if (f()) return true; await V.step(50, 'none'); } return false; };
  W.home = async () => { if (M.active) M.toMenu(); Z.UI.show('title'); await W.step(0.3); };
  W.start = async (o, at) => { await W.home(); A.start(o || {}); if (at) Object.assign(A.R, at); return W.until(() => A.B && M.phase === 'play'); };
  W.clear = async () => { for (let k = 0; k < 40 && A.B && !A.B.done; k++) { for (const g of A.BODY) if (g.used && g.alive && g.foe && !g.entering && !g.thrall) { g.ironT = 0; g.hidden = false; Z.Sim.ko(g, A.P, 'hit'); } A.P.invT = 1; await W.step(0.4); } return A.B ? A.B.done : true; };
  W.reseed = (s) => { s >>>= 0; Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // one omen in a quiet corner: everything the simulation can say is said once, and what came of it is written down
  W.case = async (ids) => {
    W.reseed(4711); const F = await window.__stage({}, 4, ['guard', 'raider', 'duel'], { hp: 520 }), P = A.P, S = Z.Sim, B = Z.Bus, [a, b, c] = F, out = [], pos = (g) => g.pos.clone().setY(1.2); W.reseed(4711);
    for (const id of ids) A.take(id);
    const note = () => { const s = F.concat(P).map((g) => [Math.round(g.hp), g.fx ? ['burnT', 'chillF', 'bleedD', 'markF', 'rootT', 'stoneT', 'madT', 'blindT'].map((k) => +(g.fx[k] || 0).toFixed(1)).join('/') : Math.round(g.fury)].join(':')); out.push(s.join(' ') + ` | ${A.R.coins} ${A.R.rr} ${A.R.wind} ${Math.round(A.S.ward || 0)} ${Object.values(P.mods).filter((v) => typeof v === 'number').map((v) => +v.toFixed(3)).join(',')}`); }, rest = () => { P.hp = 96; P.fury = 50; P.invT = 0; S.setSt(P, 'idle'); P.vel.set(0, 0, 0); F.forEach((g, i) => { if (g.alive) { S.place(g, [-2.3, 0.2, 2.6][i], 5 - [3.4, 2.4, 3.8][i], 0); g.hp = Math.max(g.hp, 420); g.invT = 0; g.chainN = 0; } }); S.place(P, 0, 5, Math.PI); P.invT = 0; };
    A.B.members.length = 0; P.hp = 96; A.cue('start'); note();
    for (const [k, pw] of [['l1', 0], ['l2', 0], ['l3', 0], ['heavy', 1]]) { rest(); S.startAtk(P, k, pw); await W.step(0.7); note(); }
    rest(); P.vel.z = -16; S.damage(a, P, 20, 'hit', false); note(); rest(); P.hp = 40; S.damage(b, P, 20, 'hit', false); note(); b.yaw = Math.PI; for (let i = 0; i < 9; i++) S.damage(b, P, 12, 'hit', false); b.yaw = 0; await W.step(0.3); note();
    rest(); S.startDodge(P, 1, 0); await W.step(0.6); note(); rest(); B.emit('whiff', { a, v: P, pos: pos(P) }); S.damage(a, P, 20, 'hit', false); note();
    for (const e of ['parry', 'block', 'shieldWall']) { rest(); P.hp = 80; B.emit(e, { a: c, v: P, pos: pos(P) }); S.damage(c, P, 20, 'hit', false); await W.step(0.5); note(); }
    rest(); P.blockPT = S.time - 0.2; P.blockRelT = S.time - 0.02; S.startAtk(P, 'l1'); await W.step(0.8); note(); rest(); B.emit('riposte', { a: P, v: a, pos: pos(a), heavy: true }); await W.step(0.5); note(); rest(); B.emit('slam', { g: P, n: 2, v: 20 }); await W.step(0.9); note(); rest(); B.emit('chargeMax', { g: P }); await W.step(0.4); note();
    rest(); S.damage(P, a, 22, 'hit', false); await W.step(0.4); note(); rest(); P.hp = 60; S.damage(P, b, 22, 'hit', false); await W.step(0.6); note();
    rest(); S.damage(b, P, 15, 'splat', false); B.emit('splat', { g: b, by: P, v: 15, n: pos(b).set(1, 0, 0) }); await W.step(0.6); note(); rest(); B.emit('demoHit', { a: P, v: c, pos: pos(c) }); await W.step(0.6); note();
    rest(); P.boosting = true; P.ss = true; for (let i = 0; i < 30; i++) { P.vel.set(0, 0, i % 30 < 15 ? -17 : 17); P.ss = P.boosting = true; await W.step(1 / 60); } P.boosting = P.ss = false; await W.step(0.4); note();
    rest(); a.hp = 60; S.damage(a, P, 10, 'hit', false); await W.step(0.2); note(); for (const g of F) if (g.alive) { rest(); g.hp = 1; g.invT = 0; P.hp = 70; S.damage(g, P, 30, 'hit', true); await W.step(1.1); note(); if (g === a) { P.hp = 60; await W.step(5.2); note(); } }
    A.B.left = 0; const c0 = A.R.coins, up = A.V; for (const g of A.BODY) if (g.used && g.alive && g.foe && !g.thrall) S.ko(g, P, 'hit'); P.hp = 60; A.B.left = 0; await W.step(2.4); out.push(`end ${A.R.hp} ${A.R.coins - c0} ${up ? 1 : 0}`);
    let nan = 0; for (const g of [P, ...F]) if (!Number.isFinite(g.hp + g.fury + g.pos.x + g.pos.y + g.pos.z + g.vel.x + g.vel.y + g.vel.z)) nan++; return { out, nan };
  };
}
const boot = async (o) => { if (G) await G.close(); G = await openPlayer(Object.assign({ file: arg('file', undefined), seed: 11 }, o)); await G.ev(verbs); };
const err = () => G.errors.concat(G.logs.filter(real));

const T = {
  async save() {
    await boot({ save: { name: 'Old', lvl: 9, xp: 120, stats: { ko: 5 } } }); let r = await G.ev(() => { const g = window.__G.Gauntlet.sv(); return { b: g.best, c: g.coins, run: g.run, lvl: window.__G.Prog.S.lvl, name: window.__G.Prog.S.name }; });
    ok('an old save without the field loads, everything else in it is untouched', r.b === 0 && r.c === 0 && r.run === null && r.lvl === 9 && r.name === 'Old' && !err().length, JSON.stringify(r));
    await boot({ save: { gaunt: { coins: 'x', best: -4, up: { vit: 99, foo: 2, t_dia: 1 }, open: [1], deeds: { bout: null, par: 3 }, daily: { a: 1, 20000: 7 }, debt: { n: 7, k: 'raider', c: 4 }, run: { v: 1, seed: 5, bout: 3, hp: 'NaN', om: { bolt: 9, ghost: 1 }, order: ['bolt', 'ghost', 'bolt'], st: 'nonsense', coins: null } } } });
    r = await G.ev(async () => { const A = window.__G.Gauntlet, g = A.sv(), o = { coins: g.coins, best: g.best, vit: g.up.vit, foo: g.up.foo, dia: g.up.t_dia, day: g.daily[20000], run: g.run && [g.run.hp, g.run.st, g.run.order.join(), g.run.om.bolt, g.run.coins].join('/') }; o.plays = await window.__w.start({ resume: true }); return o; });
    ok('a damaged one is repaired field by field and the run in it still plays', r.coins === 0 && r.best === 0 && r.vit === 3 && r.foo === undefined && r.dia === 1 && r.day === 7 && r.run === '1/bout/bolt/3/0' && r.plays && !err().length, JSON.stringify(r) + (err()[0] || ''));
  },
  async carry() {
    await boot(); const r = await G.ev(async () => {
      const A = window.__G.Gauntlet, M = window.__G.Match, w = window.__w, o = []; await w.start({}); const P = A.P; o.push(P.hp, P.hpMax); P.hp = 64; A.B.took = 30; const c0 = A.R.coins; await w.clear(); await w.until(() => A.V && A.V.n === 'omen'); o.push(A.R.hp, A.R.bout, A.R.coins - c0, A.L.offer.length); const id = A.L.offer[0].id; await w.step(0.5); A.pickOmen(0); await w.until(() => A.B && A.B.n === 2 && !A.V); o.push(Math.round(P.hp), A.R.om[id], P.mods ? 1 : 0, A.R.order.length, window.__G.Prog.S.gaunt.run.bout, window.__G.Prog.S.gaunt.run.hp);
      const m0 = P.mods.dealt; A.take('iron'); const m1 = P.mods.dealt; A.take('iron'); const m2 = P.mods.dealt; A.take('iron'); const m3 = P.mods.dealt, four = A.take('iron'); return { o, m: [m0, m1, m2, m3], four, lv: A.R.om.iron };
    });
    const [hp, mx, h2, b2, coins, cards, hpB, l1, mods, ord, sb, sh] = r.o; ok('health carries over with the 20% heal', hp === 150 && mx === 150 && h2 === 94 && hpB === 94, `64 -> ${h2} -> ${hpB}`); ok('three cards, a purse, bout 2, and the run is in the save', cards === 3 && coins > 0 && b2 === 2 && sb === 2 && sh === 94 && ord === 1 && l1 === 1 && mods === 1, JSON.stringify(r.o));
    ok('an omen stacks to level III and no further', r.m[1] > r.m[0] && Math.abs(r.m[1] - 1.25) < 1e-6 && Math.abs(r.m[2] - 1.5) < 1e-6 && Math.abs(r.m[3] - 1.75) < 1e-6 && r.four === false && r.lv === 3, r.m.join(' '));
  },
  async offers() {
    await boot(); const r = await G.ev(async () => {
      const A = window.__G.Gauntlet, w = window.__w; await w.start({}); const R = A.R, bad = [], rar = {}; let duo = 0, god = {}, lvl = 0, stat = 0; for (const u of A.ALTAR) if (u.god) A.sv().up[u.id] = 1; for (const o of A.OMS) if (o.un) A.sv().open[o.id] = 1;
      const deck = A.OMS.filter((o) => !o.duo).map((o) => o.id);
      for (let i = 0; i < 1500; i++) { R.seed = i * 7919 + 1; const n = [1, 3, 7, 14][i % 4]; R.om = {}; R.order = []; R.pity = 0; R.min = 0; for (let k = 1; k < n; k++) { const id = deck[(i * 31 + k * 17) % deck.length]; if (R.om[id]) { R.om[id] = Math.min(A.OM[id].max, R.om[id] + 1); } else { R.om[id] = 1; R.order.push(id); } }
        const L = A.offer(n, 0), ids = L.map((o) => o.id); if (L.length !== 3) bad.push('short ' + n); if (new Set(ids).size !== L.length) bad.push('twice ' + ids); if (L.filter((o) => o.stat).length > 1) bad.push('two number cards'); for (const o of L) { if ((R.om[o.id] || 0) >= o.max) bad.push('finished ' + o.id); if (o.duo) { duo++; if (!o.duo.every((g) => R.order.some((x) => A.OM[x].god === g))) bad.push('pair ' + o.id); } if (o.need && !R.om[o.id] && !o.need.some((x) => R.om[x])) bad.push('useless ' + o.id); if (R.om[o.id]) lvl++; if (o.stat) stat++; god[o.god] = 1; rar[n] = rar[n] || [0, 0, 0, 0]; rar[n][o.r]++; } }
      const s0 = JSON.stringify(A.offer(5, 0).map((o) => o.id)), s1 = JSON.stringify(A.offer(5, 0).map((o) => o.id)), s2 = JSON.stringify(A.offer(5, 1).map((o) => o.id)); return { bad: bad.slice(0, 5), n: bad.length, rar, duo, gods: Object.keys(god).length, lvl, stat, same: s0 === s1, other: s0 !== s2, count: A.OMS.length, duos: A.OMS.filter((o) => o.duo).length, stats: A.OMS.filter((o) => o.stat).length };
    });
    const mean = (a) => a.reduce((s, x, i) => s + x * i, 0) / a.reduce((s, x) => s + x, 0); ok('1500 offers without a fault', r.n === 0, r.bad.join('; ')); ok('rarer with depth', mean(r.rar[1]) < mean(r.rar[7]) && mean(r.rar[7]) < mean(r.rar[14]), [1, 3, 7, 14].map((k) => `bout ${k} ${r.rar[k].map((x) => Math.round(100 * x / r.rar[k].reduce((a, b) => a + b, 0)) + '%').join('/')}`).join(' · '));
    ok('all gods speak, pairs come up, levels come up, a reroll differs, the seed decides', r.gods === 11 && r.duo > 20 && r.lvl > 100 && r.same && r.other, `${r.count} omens, ${r.duos} of two gods, ${r.stats} number cards; pairs ${r.duo}, levels ${r.lvl}`);
  },
  async bills() {
    await boot(); const r = await G.ev(async () => {
      const A = window.__G.Gauntlet, w = window.__w; await w.start({}); const R = A.R, bad = [], kinds = {}; let most = 0;
      for (let i = 0; i < 200; i++) { R.seed = (i * 104729 + 3) >>> 0; for (let n = 1; n <= 45; n++) { const k = A.beat(n), L = k === 'f' ? A.gates(n) : [A.bill(n)]; if (k === 'f' && (L[0].t === L[1].t || !L[0].pay || !L[1].pay || L[0].pay === L[1].pay)) bad.push(`gates ${n} ${L[0].t}/${L[1].t} ${L[0].pay}/${L[1].pay}`); for (const b of L) { if ((n % 5 === 0) !== !!b.boss) bad.push('champion at ' + n); if (!b.t || !b.waves.length) bad.push('empty ' + n); let sum = 0; for (const W of b.waves) { sum += W.length; most = Math.max(most, W.length); if (!W.length || W.length > 5) bad.push(`wave of ${W.length} at ${n} ${b.t}`); for (const q of W) if (!A.KIND[q.k]) bad.push('kind ' + q.k); } kinds[b.boss || b.elite || b.id || 'brawl'] = (kinds[b.boss || b.elite || b.id || 'brawl'] || 0) + 1; if (JSON.stringify(b) !== JSON.stringify(k === 'f' ? A.gates(n)[L.indexOf(b)] : A.bill(n))) bad.push('not repeatable ' + n); } } }
      return { bad: bad.slice(0, 6), n: bad.length, kinds, most };
    }); ok('9000 bouts of 200 runs', r.n === 0 && r.most <= 5, r.bad.join('; ') + ' ' + Object.entries(r.kinds).map(([k, v]) => k + ' ' + v).join(' '));
  },
  async omens() {
    await boot(); const list = await G.ev(() => window.__G.Gauntlet.OMS.map((o) => ({ id: o.id, max: o.max, duo: o.duo, need: o.need }))), pal = { jup: 'bolt', nep: 'cold', vul: 'ember', mar: 'rend', min: 'owl', dia: 'mark', mer: 'heels', plu: 'tithe', bac: 'vine', apo: 'lance', for: 'gold' }, base = {}, dead = [], flat = [], nan = [], errs = [], run = (ids) => G.ev((q) => window.__w.case(q), ids);
    const a = await run([]), b = await run([]); ok('the stage itself repeats exactly', JSON.stringify(a.out) === JSON.stringify(b.out), a.out.length + ' marks'); base[''] = JSON.stringify(b.out);
    for (const o of list) {
      const mates = o.duo ? o.duo.map((g) => pal[g]) : o.need ? [o.need[0]] : [], key = mates.join(); if (!base[key]) base[key] = JSON.stringify((await run(mates)).out);
      let prev = base[key]; for (const l of o.max > 1 ? [1, o.max] : [1]) { const r = await run(mates.concat(Array(l).fill(o.id))), s = JSON.stringify(r.out); if (r.nan) nan.push(o.id + l); if (s === prev) (l === 1 ? dead : flat).push(o.id + l); prev = s; if (err().length) { errs.push(o.id + l + ' ' + err()[0].slice(0, 160)); G.errors.length = G.logs.length = 0; } }
    }
    ok(`all ${list.length} omens can be taken and triggered without an error`, !errs.length && !nan.length, errs.slice(0, 4).join(' · ') + nan.join()); ok('every one of them changes something', !dead.length, dead.join(' ')); ok('and more of it at the last level', !flat.length, flat.join(' '));
  },
  async resume() {
    await boot(); const one = () => { const A = window.__G.Gauntlet, R = A.R, sig = (b) => b.t + ':' + b.waves.map((w) => w.map((q) => q.k).join('+')).join('|'); return { seed: R.seed, bout: R.bout, hp: R.hp, coins: R.coins, om: R.order.map((id) => id + R.om[id]).join(), rr: R.rr, wind: R.wind, st: R.st, offer: A.L.offer ? A.L.offer.map((o) => o.id).join() : '', next: [1, 2, 3].map((k) => sig(A.bill(R.bout + k))).join(' / ') }; };
    await G.ev(async () => { const A = window.__G.Gauntlet, w = window.__w; await w.start({}); for (let n = 1; n <= 3; n++) { await w.clear(); await w.until(() => A.V && A.V.n === 'omen'); await w.step(0.5); if (n < 3) { A.pickOmen(n % 3); await w.until(() => A.B && A.B.n === n + 1 && !A.V); A.P.hp = 90 - n * 11; } } A.reroll(); await w.step(0.3); });
    const s0 = await G.ev(one); await G.ev(() => window.__G.Match.toMenu()); await G.step(0.5, 'none'); await G.boot(); await G.ev(player); await G.ev(verbs); // the tab was closed and opened again
    const card = await G.ev(async () => { window.__G.UI.show('play'); await window.__w.step(0.3); const c = document.querySelector('#modes .gmode'); return c ? c.textContent.replace(/\s+/g, ' ') : ''; }); await G.ev(async () => { const c = document.querySelector('#modes .gmode .gchip[data-g=main]'); c.click(); await window.__w.until(() => window.__G.Gauntlet.V); await window.__w.step(0.2); });
    const s1 = await G.ev(one); ok('after a reload the same run goes on: seed, bout, health, purse, omens, the same three cards, the same bouts ahead', JSON.stringify(s0) === JSON.stringify(s1), JSON.stringify(s0) === JSON.stringify(s1) ? `bout ${s1.bout}, ${s1.om}, cards ${s1.offer}` : JSON.stringify(s0) + '\n      ' + JSON.stringify(s1)); ok('the playlist card offers it', /Continue/.test(card) && /bout IV/.test(card), card.slice(0, 110));
    const p = await G.ev(async () => { const A = window.__G.Gauntlet, w = window.__w; A.pickOmen(0); await w.until(() => A.B && !A.V || A.V && A.V.n === 'fork'); if (A.V) { await w.step(0.5); A.pickGate(1); await w.until(() => A.B); } const b = { n: A.B.n, t: A.B.bill.t, hp: A.R.hp }; A.P.hp = 7; A.B.took = 60; await w.step(1); window.__G.Match.toMenu(); await w.step(0.5); A.start({ resume: true }); await w.until(() => A.B); return [b, { n: A.B.n, t: A.B.bill.t, hp: Math.round(A.P.hp) }]; });
    ok('walking out in a bout: it starts again as it began', p[0].n === p[1].n && p[0].t === p[1].t && p[0].hp === p[1].hp, JSON.stringify(p)); ok('no page error', !err().length, err()[0] || '');
  },
  async daily() {
    await boot(); const r = await G.ev(async () => {
      const Z = window.__G, A = Z.Gauntlet, w = window.__w, sig = () => { const R = A.R; return [R.seed, R.rule, [1, 2, 3, 4, 5, 6, 7, 8, 10, 15].map((n) => (A.beat(n) === 'f' ? A.gates(n) : [A.bill(n)]).map((b) => b.t + (b.pay || '') + b.waves.map((x) => x.map((q) => q.k)).join()).join('~')).join('#'), A.offer(1, 0).map((o) => o.id).join(), A.offer(4, 1).map((o) => o.id).join()].join(' ¦ '); };
      Object.assign(A.sv().up, { vit: 3, roll: 2, wind: 1, first: 1 }); await w.start({ daily: true }); const a = sig(), hp = A.P.hpMax, rr = A.R.rr; await w.home(); w.reseed(99); await w.start({ daily: true }); const b = sig(); await w.home(); const t0 = Z.Meta.today, rules = {}; for (let d = 1; d < 200; d++) { const q = A.ruleOf(t0() + d); rules[q.id] = q.t; } Z.Meta.today = () => t0() + 1; await w.start({ daily: true }); const c = sig();
      await w.clear(); await w.until(() => A.V); const best = Object.assign({}, A.sv().daily); await w.home(); Z.Meta.today = t0; return { same: a === b, diff: a !== c, hp, rr, rules, best, day: t0() };
    }); ok('one day, one run: bouts, gates and cards', r.same); ok('another day, another run', r.diff); ok('the altar is closed in it', r.hp === 150 && r.rr === 1, `${r.hp} health, ${r.rr} reroll`); ok('the best depth is kept per day', r.best[r.day + 1] === 1 && r.best[r.day] === undefined, JSON.stringify(r.best)); ok('eight rules of the day, each a line of text', Object.keys(r.rules).length === 8 && Object.values(r.rules).every((t) => t && t.length < 90), Object.keys(r.rules).join(' ')); ok('no page error', !err().length, err()[0] || '');
  },
  async leave() {
    await boot(); const look = () => { const Z = window.__G, M = Z.Match, S = Z.Sim; return { g: Z.TUNE ? Z.TUNE.G : 0, res: S.respawns, view: !!M.view, mods: M.glads.filter((g) => g.mods).length, foes: M.glads.filter((g) => g.foe).length, hp: M.glads.map((g) => g.hp + '/' + g.hpMax).join(), cls: [...document.getElementById('hud').classList].filter((c) => /^g/.test(c)).join() + document.body.className.replace(/touch|portrait|landscape|q\d|\s/g, ''), hud: document.getElementById('gHud') ? document.getElementById('gHud').hidden : true, keep: !!document.getElementById('btnKeep'), n: M.glads.length, live: !!Z.Gauntlet.L }; };
    const r = await G.ev(async (src) => {
      const Z = window.__G, A = Z.Gauntlet, M = Z.Match, w = window.__w, look = (0, eval)('(' + src + ')'), kids = () => Z.scene.children.length; await w.start({}); await w.clear(); await w.home(); M.start('duel'); await w.until(() => M.phase === 'play'); const clean = look(); await w.home(); const k0 = kids();
      const out = []; for (const [n, wait, om] of [[8, 2.5, ['iron', 'sandals', 'wine', 'wall']], [5, 0.7, ['quick']], [10, 3, ['skin', 'aegis']], [15, 4, ['maenad', 'thrall', 'paean']], [4, 1, ['bolt']]]) for (let s = 0; s < 3; s++) { await w.start({}, { bout: n, seed: s * 77 + n, gate: s % 2, coins: 9 }).catch(() => {}); if (!A.B && A.V) { A.pickGate(s % 2); await w.until(() => A.B); } for (const id of om) A.take(id); await w.step(wait); if (s === 2 && A.B) { await w.clear(); await w.until(() => A.V, 6); } M.toMenu(); await w.step(0.4); M.start('duel'); await w.until(() => M.phase === 'play'); out.push(look()); await w.home(); }
      return { clean, out, k0, k1: kids(), bodies: A.BODY.length };
    }, look.toString()); const c = JSON.stringify(r.clean), odd = r.out.filter((x) => JSON.stringify(x) !== c); ok('a duel after a run left in the middle is the duel it always was (15 ways out)', !odd.length, odd.length ? JSON.stringify(odd[0]) + ' vs ' + c : c); ok('no body and no mesh stays in the scene', r.k0 === r.k1 && r.bodies === 0, `${r.k0} -> ${r.k1}, bodies ${r.bodies}`); ok('no page error', !err().length, err()[0] || '');
  },
  async again() {
    await boot(); const r = await G.ev(async () => {
      const Z = window.__G, A = Z.Gauntlet, M = Z.Match, V = window.__V, w = window.__w; await w.start({}); A.R.wind = 0; A.R.coins = 11; const c0 = A.sv().coins; Z.Sim.damage(A.P, A.BODY.find((g) => g.used), 999, 'hit', false); A.P.invT = 0; if (A.P.alive) Z.Sim.damage(A.P, null, 999, 'hit', false); const t0 = V.now; await w.until(() => Z.UI.cur === 'results'); const toRes = (V.now - t0) / 1000, sum = document.getElementById('gSum').textContent.replace(/\s+/g, ' ').slice(0, 160), c1 = A.sv().coins, run = A.sv().run, shown = getComputedStyle(document.querySelector('#scr-results .res')).display; await w.step(1); const t1 = V.now; document.getElementById('gAgain').click(); await w.until(() => A.B && M.phase === 'play'); const s = (V.now - t1) / 1000; await w.step(0.2); const free = (() => { const P = A.P; return !Z.Sim.frozen && Z.Sim.play && !M.view && P.alive; })(); const o = { toRes, sum, c: c1 - c0, run: !!run, shown, s, bout: A.R.bout, coins: A.R.coins, om: A.R.order.length, hp: A.P.hp, free }; await w.home(); Z.UI.show('play'); return o;
    }); ok('the end: epitaph within 5 s, the purse banked, the run closed', r.toRes < 5 && r.c >= 11 && !r.run && /VICIT/.test(r.sum) && r.shown === 'none', `${r.toRes.toFixed(1)} s, +${r.c} · ${r.sum}`); ok('"Run it back": a new run on the sand within two seconds', r.s <= 2 && r.free && r.bout === 1 && r.coins === 0 && r.om === 0 && r.hp === 150, r.s.toFixed(2) + ' s'); ok('no page error', !err().length, err()[0] || '');
  },
  async wind() {
    await boot(); const r = await G.ev(async () => {
      const Z = window.__G, A = Z.Gauntlet, w = window.__w; await w.start({}); const P = A.P; await w.step(2); P.invT = 0; P.iframeT = 0; Z.Sim.damage(P, null, 999, 'hit', false); const a = [P.alive, P.hp, A.R.wind, P.fury]; await w.step(0.3); const inv = P.invT; await w.step(2.5); P.invT = 0; P.iframeT = 0; Z.Sim.damage(P, null, 999, 'hit', false); const b = [P.alive, A.R.wind]; await w.until(() => Z.UI.cur === 'results'); const one = A.END.R.bout; // and with everybody falling at once
      await w.start({}, { wind: 0 }); await w.until(() => A.BODY.some((g) => g.used && !g.entering)); for (const g of A.BODY) if (g.used) { g.entering = null; } A.B.bill.waves.length = A.B.w + 1; A.P.invT = 0; for (const g of A.BODY) if (g.used) Z.Sim.ko(g, A.P, 'hit'); Z.Sim.ko(A.P, null, 'hit'); const got = await w.until(() => Z.UI.cur === 'results', 12); return { a, inv, b, one, got, ui: Z.UI.cur };
    }); ok('the second wind: up once with half the health and full fury, safe for a moment, then no more', r.a[0] && r.a[1] === 75 && r.a[2] === 0 && r.a[3] === 100 && r.inv > 0 && !r.b[0] && r.one === 1, JSON.stringify(r)); ok('you and the last foe fall in the same breath: the run ends, nothing hangs', r.got, r.ui); ok('no page error', !err().length, err()[0] || '');
  },
  async free() {
    await boot(); const r = await G.ev(async () => {
      const Z = window.__G, A = Z.Gauntlet, w = window.__w; await w.start({}, { bout: 15, coins: 100, seed: 4 }); await w.until(() => A.B); await w.step(3.5); await w.clear(); const v = await w.until(() => A.V && A.V.n === 'fork', 12), st = A.R.st; await w.step(0.5); const c0 = A.sv().coins, cr = A.R.coins; A.pickGate(0); const got = await w.until(() => Z.UI.cur === 'results' || Z.UI.cur === 'reveal', 20); const sum = document.getElementById('gSum').textContent.replace(/\s+/g, ' ').slice(0, 120), o = { v, st, got, c: A.sv().coins - c0, cr, clears: A.sv().clears, sum, free: A.END && A.END.L.free };
      await w.start({}, { bout: 15, seed: 5 }); await w.until(() => A.B); await w.step(3.5); await w.clear(); await w.until(() => A.V && A.V.n === 'fork', 12); await w.step(0.5); A.pickGate(1); await w.until(() => A.V && A.V.n === 'omen', 6); await w.step(0.5); A.pickOmen(0); await w.until(() => A.B && A.B.n === 16, 8); o.on = A.B ? A.B.n : 0; return o;
    }); ok('after the fifteenth: the wooden sword, half as much again, in the books', r.v && r.st === 'free' && r.got && r.free && r.clears === 1 && r.c === r.cr + Math.round(r.cr * 0.5) && /RVDEM/.test(r.sum), JSON.stringify(r)); ok('or stay: bout sixteen', r.on === 16); ok('no page error', !err().length, err()[0] || '');
  },
  async debt() {
    await boot(); const r = await G.ev(async () => {
      const Z = window.__G, A = Z.Gauntlet, w = window.__w, die = async () => { const g = A.BODY.find((q) => q.used); A.R.wind = 0; g.entering = null; A.P.invT = A.P.iframeT = 0; Z.Sim.damage(A.P, g, 999, 'hit', false); await w.until(() => Z.UI.cur === 'results'); }, find = () => { for (let n = 2; n < 9; n++) for (const b of A.beat(n) === 'f' ? A.gates(n) : [A.bill(n)]) for (const x of b.waves) for (const q of x) if (q.debt) return { n, k: q.k, name: q.n, c: q.debt }; return null; };
      await w.start({}, { bout: 2 }); await die(); const d1 = Object.assign({}, A.sv().debt), text = document.getElementById('gSum').textContent.replace(/\s+/g, ' '); await w.start({}); const f1 = find(); await w.home(); await w.start({}, { bout: f1.n, seed: A.R.seed }); if (!A.B && A.V) { A.pickGate(0); await w.until(() => A.B); } await w.step(3);
      const v = A.BODY.find((g) => g.used && g.debt), had = v && v.name, c0 = A.R.coins; v.entering = null; Z.Sim.glads.includes(v) || Z.Sim.glads.push(v); v.hp = 1; Z.Sim.damage(v, A.P, 50, 'hit', false); await w.step(0.8); const got = A.R.coins - c0, left = A.sv().debt, f2 = find(); await w.home(); await w.start({ daily: true }); const day = A.R.debt; return { d1, f1, had, got, left, f2, day, text: /keeps .* of yours/.test(text) && text.includes('Felled by ' + d1.n) };
    }); ok('the man who ended the run has a name and your coins, and he is in the next one', r.d1.n && r.d1.c === 7 && r.f1 && r.f1.name === r.d1.n && r.f1.k === r.d1.k && r.had === r.d1.n && r.text, JSON.stringify(r)); ok('he pays once and is gone; the daily has no debts', r.got >= 7 && r.left === null && r.f2 === null && r.day === null, `+${r.got}`); ok('no page error', !err().length, err()[0] || '');
  },
  async altar() {
    await boot(); const r = await G.ev(async () => {
      const A = window.__G.Gauntlet, g = A.sv(), w = window.__w, o = []; const no = A.buy('t_dia'); g.coins = 9999; let steps = 0; for (const u of A.ALTAR) for (let i = 0; i < 5; i++) if (A.buy(u.id)) steps++; const spent = 9999 - g.coins, want = A.ALTAR.reduce((s, u) => s + u.cost.reduce((a, b) => a + b, 0), 0); await w.start({}); await w.until(() => A.V); o.push(A.V && A.V.n, A.P.hpMax, A.R.rr, A.R.wind, g.up.t_bac); A.openAltar('play'); const n = document.querySelectorAll('#gaB .ga-i').length; return { no, steps, spent, want, o, n };
    }); ok('no credit; every step once; the prices on the label', r.no === false && r.spent === r.want && r.steps >= 12, `${r.steps} steps, ${r.spent} sesterces`); ok('it changes the next run: health, rerolls, winds, an early sign', r.o[0] === 'omen' && r.o[1] === 195 && r.o[2] === 3 && r.o[3] === 2, JSON.stringify(r.o)); ok('no page error', !err().length, err()[0] || '');
  },
};
(async () => {
  const t0 = Date.now(); for (const k of Object.keys(T)) { if (only && !only.includes(k)) continue; console.log('— ' + k); try { await T[k](); } catch (e) { ok(k + ' did not finish', false, String((e && e.stack) || e).slice(0, 400)); } }
  if (G) await G.close(); console.log(bad ? `RUN CHECK FAILED: ${bad} of ${n}` : `RUN CHECK OK (${n} checks, ${((Date.now() - t0) / 1000).toFixed(0)} s)`); process.exit(bad ? 1 : 0);
})();
