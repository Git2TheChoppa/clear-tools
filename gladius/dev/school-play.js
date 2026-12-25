// Do companions make a team match easier, and what do the stands want at the end of a duel? A bot as strong as the player's mates plays his part through whole matches; nothing is drawn or heard, the fight is untouched.
// node school-play.js [--mode standard|doubles|harpastum|spectacle] [--matches 60] [--with none|mix|flamma,ursus] [--laurels 1..3] [--mmr 500] [--seed 1] [--minutes 5]
// node school-play.js --mode duel [--matches 40] [--edge 0.1]      (edge: how much better the player's bot is than its foes)
// The bar for companions: at the same --mmr no more than 3 to 4 percent of wins over "--with none". A series of 130 is still off by 4 percent either way, so look at the margin (points a match) as well, or run several seeds.
const H = require('./harness.js');
(async () => {
  const o = { mode: 'standard', matches: 60, with: 'none', laurels: 1, mmr: 500, seed: 1, minutes: 5, edge: 0 }, a = process.argv.slice(2); while (a.length) { const k = a.shift().slice(2); o[k] = a.shift(); }
  const mix = o.with === 'mix', side = mix || o.with === 'none' ? [] : String(o.with).split(','), duel = o.mode === 'duel', p = [0, 2, 6, 12][+o.laurels || 1], G = await (await H.open({ q: 0, w: 320, h: 240, dsf: 1, seed: +o.seed, quiet: true, touch: true })).boot(); // (touch: the lock-on aims the player's body, and only on a phone it goes over to a nearer foe by itself. With keys it stays on one man until he falls, and the bot in that body wins about half as often)
  await G.ev(({ mode, mmr, edge }) => {
    const S = Prog.S, nop = () => 0; S.stats.matches = 40; for (const k in S.mmr) S.mmr[k] = mmr; for (const k in S.games) S.games[k] = 10; S.games[mode] = 10;
    Bus.on('matchStart', ({ M }) => { // the player's body gets a brain; whatever reads his keys sees nothing pressed
      if (M.attract || !M.me) return; const me = M.me, mates = M.glads.filter((g) => g !== me && g.team === me.team && g.brain); me.human = false; me.skill = clamp((mates.length ? mates.reduce((s, g) => s + (g.skill0 || g.skill), 0) / mates.length : Prog.skillFor(M.mode)) + edge, 0.05, 0.97); me.brain = new AI.Brain(me);
      const real = me.inp, dummy = Object.assign({}, real); let ctl = false; Object.defineProperty(me, 'inp', { configurable: true, get() { return ctl ? dummy : real; } }); window.__ctl = (v) => { ctl = v; };
      for (const g of M.glads) if (g.rig) for (const f of ['animate', 'setCharge', 'setRole']) if (typeof g.rig[f] === 'function') g.rig[f] = nop;
    });
    const tu = Tutorial.update, dn = Input.down; Tutorial.update = (...x) => { const r = tu.apply(Tutorial, x); if (window.__ctl) window.__ctl(true); return r; }; Input.down = (k) => { if (k === 'board') { if (window.__ctl) window.__ctl(false); return false; } return dn(k); };
    for (const [k, x] of [['FX', FX], ['HUD', HUD], ['Sound', Sound], ['S', Sound.S]]) for (const f of Object.keys(x)) { let v; try { v = x[f]; } catch (e) { continue; } if (typeof v === 'function' && !(k === 'FX' && f === 'qn')) { try { x[f] = nop; } catch (e) { /* only to be read */ } } }
    window.__W = []; Bus.on('finalBlow', (F) => { if (Match.mode !== 'duel' || F.kind !== 'match') return; const w = School.wish(F.v, F.by); window.__W.push({ won: F.by === Match.me, k: w.k, mercy: w.mercy, why: w.why, s: Match.score.join(':'), foe: Match.glads.find((g) => g !== Match.me).name }); });
  }, { mode: o.mode, mmr: +o.mmr, edge: +o.edge });
  const per = [], t0 = Date.now();
  while (per.length < +o.matches && Date.now() - t0 < o.minutes * 6e4) per.push(await G.ev(({ mode, mix, side, p }) => {
    const M = Match, V = __V, ids = mix ? Meta.CAST.map((r) => r.id).sort(() => Math.random() - 0.5).slice(0, 2) : side; Prog.S.school = { r: Object.fromEntries(ids.map((id) => [id, { p, g: 0, s: 1, f: 0, m: 0, w: 0 }])), side: ids, n: 9, fav: 0 }; M.start(mode); let f = 0;
    const step = () => { M.update(1 / 60); V.now += 1000 / 60; f++; for (const [id, t] of V.timers) if (t.at <= V.now && !t.every) { V.timers.delete(id); try { t.f(...t.a); } catch (e) { console.error(e); } } }; while (M.phase !== 'play' && f < 900) step(); const f0 = f; while (M.active && !['end', 'celebrate', 'done'].includes(M.phase) && f < f0 + 25200) step();
    const r = { w: M.winner === M.me.team, a: M.score[0], b: M.score[1], t: (f - f0) / 60, men: School.MEN.map((m) => [m.r.id, m.n, m.sum, m.g.stats.ko, m.g.stats.de]) }; M.toMenu(); return r;
  }, { mode: o.mode, mix, side, p }));
  const n = per.length, av = (f) => per.reduce((s, r) => s + f(r), 0) / n, m = av((r) => r.a - r.b), sd = Math.sqrt(per.reduce((s, r) => s + (r.a - r.b - m) ** 2, 0) / Math.max(1, n - 1)), w = per.filter((r) => r.w).length, by = {};
  for (const r of per) for (const [id, ...x] of r.men) { const e = (by[id] = by[id] || [0, 0, 0, 0, 0, 0]); e[0]++; x.forEach((v, i) => { e[i + 1] += v; }); e[5] += r.a - r.b; }
  for (const id in by) { const e = by[id]; console.log(`  ${id.padEnd(12)} ${String(e[0]).padStart(4)} matches   his gift ${(e[1] / e[0]).toFixed(1)} times, ${(e[2] / e[0]).toFixed(1)} in all   ${(e[3] / e[0]).toFixed(1)} KOs, ${(e[4] / e[0]).toFixed(1)} falls a match, margin ${(e[5] / e[0]).toFixed(2)}`); }
  if (duel) { const W = await G.ev(() => window.__W); for (const x of W) console.log(`  ${x.won ? 'won ' : 'lost'} ${x.s}  ${x.foe.padEnd(12)} ${x.k.toFixed(2)} ${x.mercy ? 'Mitte ' : 'Iugula'} ${x.why}`); for (const k of [true, false]) { const L = W.filter((x) => x.won === k); console.log(`${k ? 'won' : 'lost'} by the last blow: ${L.length}, the stands ask for mercy in ${L.filter((x) => x.mercy).length}`); } }
  console.log(`${o.mode}, with ${o.with}${o.with === 'none' ? '' : ` (${o.laurels} laurel${+o.laurels > 1 ? 's' : ''})`}: ${w} of ${n} won (${(100 * w / n).toFixed(1)} %, give or take ${(100 * Math.sqrt(w / n * (1 - w / n) / n)).toFixed(1)}), ${av((r) => r.a).toFixed(1)}:${av((r) => r.b).toFixed(1)}, margin ${m.toFixed(2)} (give or take ${(sd / Math.sqrt(n)).toFixed(2)}), ${av((r) => r.t).toFixed(0)} s a match`);
  G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('SCHOOL-PLAY FAILED', e); process.exit(1); });
