// How generous is an evening? Chests, pieces and sesterces match after match, through the game's own doors (dev only): Match.start, the figures of a typical fight, then the match's own end with every listener.
//
//   node loot-curve.js [--matches 120] [--careers 2] [--seed 5] [--out file.json]
//   node loot-curve.js --runs 8,12,16,21,25 [--save career.json] [--offer 1]     Gauntlet runs that end in these bouts, by the career that has grown in the matches (or the one in the file); offer: an offering to Fortuna before each
//
// Nothing is drawn and nothing is fought: who wins is a coin with 55 in a hundred on his side (65 at first), six matches to an evening. Two careers of 120 matches take about two minutes on a quiet machine.
const fs = require('fs'), H = require('./harness.js'), RP = require('./run-play.js'), arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const ear = (G, L) => G.page.on('console', (m) => { if (m.type() === 'error') L.push(m.text().slice(0, 200)); });
async function matches(N, K, errs) {
  const G = await (await H.open({ q: 0, w: 390, h: 760, touch: true, quiet: true, fresh: true, dsf: 1, feast: 'none' })).boot(), out = []; ear(G, errs);
  await G.ev(() => {
    const D0 = Date; let off = 0; class Day extends D0 { constructor(...a) { if (a.length) super(...a); else super(D0.now() + off); } static now() { return D0.now() + off; } } window.Date = Day; document.getAnimations = () => [];
    { const Z = window.__G, A = Z.Arena, none = () => {}; A.setPreset = (p) => { A.preset = A.asked = p; }; Z.Post.rehearse = Z.Post.render = Z.Shots.tick = Z.renderer.render = Z.HUD.update = Z.FX.update = none; Z.Shots.img = Z.Shots.chest = () => ''; Z.Photo.still = () => true; } // (nobody looks)
    let last = null; window.__G.Bus.on('matchEnd', (e) => { last = e.res; });
    window.__career = async (o) => {
      const Z = window.__G, P = Z.Prog, M = Z.Match, V = window.__V, A = Z.Gauntlet; let s = o.seed >>> 0; const R = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, ri = (a, b) => a + Math.floor(R() * (b - a + 1));
      Math.random = R; if (M.active) M.toMenu(); P.reset(); P.S.tut = { asked: true, done: true }; P.S.pending = []; const rows = [];
      for (let m = 0; m < o.n; m++) {
        if (m && m % 6 === 0) off += 864e5; const S = P.S, win = R() < (m < 10 ? 0.65 : 0.55), mode = ['duel', 'duel', 'duel', 'doubles', 'standard', 'harpastum'][ri(0, 5)], duel = mode === 'duel', own = Object.keys(Z.STYLES).filter((x) => x in S.own); S.equip.style = R() < 0.7 ? 'st_gladius' : own[ri(0, own.length - 1)]; P.setGilt();
        M.start(mode); await V.step(17, 'none'); const me = M.me, t = me.team, a = duel ? (win ? 7 : ri(2, 6)) : ri(4, 9), b = duel ? (win ? ri(1, 6) : 7) : win ? a - ri(1, 3) : a + ri(1, 3), st = me.stats;
        M.score[t] = a; M.score[1 - t] = Math.max(0, b); M.time = ri(110, 185); M.clock = 20; for (const g of M.glads) g.stats.score = g === me ? 1500 + ri(0, 800) : 900 + ri(0, 900);
        Object.assign(st, { ko: duel ? a : ri(2, 6), de: win ? ri(1, 5) : ri(4, 7), as: duel ? 0 : ri(1, 4), demo: R() < 0.4 ? 1 : 0, par: ri(1, 7), bless: ri(0, 2), dmg: ri(450, 1200), pads: ri(4, 12), splat: R() < 0.5 ? 1 : 0, slam: R() < 0.5 ? 1 : 0, dh: ri(0, 2), rip: ri(0, 2), taunts: R() < 0.3 ? 1 : 0, favorPeak: ri(1, 4), ovations: R() < 0.12 ? 1 : 0, blk: ri(2, 9) }, mode === 'harpastum' ? { goal: ri(0, 2), save: ri(0, 2), shot: ri(1, 4) } : null);
        M.phase = 'end'; M.winner = win ? t : 1 - t; M.mvpId = M.glads.filter((g) => g.team === M.winner).sort((x, y) => y.stats.score - x.stats.score)[0].id;
        if (duel) { const foe = M.glads.find((g) => g !== me); Z.School.V.res = { M, win, pick: R() < (win ? 0.7 : 0.5) ? 'spare' : 'finish', asked: true, crowd: R() < 0.65, hard: Math.abs(a - b) < 3, foe, rival: foe.rival ? Z.Meta.CAST.find((r) => r.id === foe.rival.id) : null }; }
        const n0 = S.pending.length, c0 = A.sv().coins, own0 = P.ITEMS.filter((i) => i.id in S.own).length; last = null; M.forfeit(); const L = S.pending.slice(n0).map((e) => (typeof e === 'string' ? { id: e } : e)).filter((e) => e.id !== 'candles'); P.opened(S.pending.slice());
        rows.push({ m: m + 1, mode, win, chests: L.length, fresh: P.ITEMS.filter((i) => i.id in S.own).length - own0, gilt: L.filter((e) => e.gilt).length, cash: L.filter((e) => e.id === 'coins').length, coins: A.sv().coins - c0, lv: S.level, own: Object.keys(S.own).length, gold: Object.keys(S.gilt).length, dir: L.map((e) => e.id + (e.gilt ? '*' : '') + (e.n ? ':' + e.n : '') + (e.gold ? '!' : '')).join(' ') });
        S.pending.length = 0; P.save(); await V.step(34, 'none');
      }
      M.toMenu(); return { rows, save: JSON.parse(JSON.stringify(P.S)), left: P.ITEMS.filter((i) => !(i.id in P.S.own) && !i.feast).map((i) => i.id) };
    };
  });
  for (let k = 0; k < K; k++) out.push(await G.ev((o) => window.__career(o), { n: N, seed: +arg('seed', 5) + k * 101 })); errs.push(...G.errors); await G.close(); return out;
}
function say(out, N) {
  const B = [1, 4, 11, 21, 31, 41, 51, 61, 81, 101, 121, 161, 201], f = (v, d = 2) => v.toFixed(d).padStart(8); console.log('matches  chests a match   new  gilded   coins  sesterces  wins without a chest  third in a row without  level');
  B.slice(0, -1).forEach((a, i) => { const b = Math.min(N, B[i + 1] - 1); if (a > N) return; const R = out.flatMap((c) => c.rows.slice(a - 1, b)), s = (k) => R.reduce((x, r) => x + r[k], 0) / R.length, W = R.filter((r) => r.win), dry = W.filter((r) => !r.chests).length; let w = 0, three = 0; for (const c of out) for (let q = Math.max(2, a - 1); q < b; q++) { w++; if (!c.rows[q].chests && !c.rows[q - 1].chests && !c.rows[q - 2].chests) three++; }
    console.log(`${String(a + '-' + b).padEnd(9)}${f(s('chests'))}${f(s('fresh'))}${f(s('gilt'))}${f(s('cash'))}${f(s('coins'), 1)}${(100 * dry / Math.max(1, W.length)).toFixed(0).padStart(16)} %${(100 * three / Math.max(1, w)).toFixed(0).padStart(20)} %${f(s('lv'), 0)}`); });
  const e = out.map((c) => c.rows[c.rows.length - 1]), sum = (c, k) => c.rows.reduce((x, r) => x + r[k], 0); console.log(`at the end: owned ${e.map((r) => r.own).join(' ')}, gilded ${e.map((r) => r.gold).join(' ')}, chests ${out.map((c) => sum(c, 'chests')).join(' ')}, sesterces ${out.map((c) => sum(c, 'coins')).join(' ')}\nstill to be found by the first: ${out[0].left.join(' ') || 'nothing'}`);
}
async function runs(save, depths, offer, errs) {
  Object.assign(save, { tut: { asked: true, done: true }, pending: [] }); if (save.gaunt) save.gaunt.run = null; const G = await RP.openPlayer({ q: 0, w: 390, h: 760, touch: true, save, seed: +arg('seed', 5), feast: 'none', dsf: 1 }), out = []; ear(G, errs);
  await G.ev(() => {
    window.__lite(); const Z = window.__G, V = window.__V, A = Z.Gauntlet, M = Z.Match, P = Z.Prog, S = P.S; document.getAnimations = () => []; Z.Shots.tick = Z.Post.rehearse = () => {};
    const own = () => P.ITEMS.filter((i) => i.id in S.own).length, tell = (e) => (typeof e === 'string' ? e : e.id + (e.gilt ? '*' : '') + (e.n ? ':' + e.n : '') + (e.gold ? '!' : ''));
    window.__run = async ({ depth, offer }) => {
      const r = { depth, own: own(), gold: Object.keys(S.gilt).length, coins: A.sv().coins, lv: S.level, chests: [] }; if (offer) A.buy('fort'); if (M.active) M.toMenu(); await V.step(50, 'none'); A.start({}); let seen = null, dead = false;
      for (let f = 0; f < 21600; f++) {
        await V.step(50, 'none'); const L = A.L, B = A.B, X = A.X, v = A.V; if (!L) { if (Z.UI.cur === 'results') break; continue; }
        if (M.view && v && !(v.close > 0) && v.t > 0.7) { if (v.n === 'omen') A.pickOmen(0); else if (v.n === 'fork') A.pickGate(A.R.st === 'free' ? 1 : 0); else if (v.n === 'gift') { if (X && X !== seen) { seen = X; if (X.pay) r.chests.push(X.items.flatMap((q) => q.es).map(tell).join(' ')); } const b = document.querySelector('#gcGo'); if (b && !b.hidden) b.click(); } continue; }
        if (X && X.st === 'wait') { A.unlock('heavy'); continue; } if (L.st !== 'fight' || M.phase !== 'play' || !B || B.done) continue; const F = A.BODY.filter((g) => g.used && g.alive && g.foe && !g.entering && !g.thrall);
        if (B.n >= depth) { A.R.wind = A.P.invT = 0; if (F.length && !dead) { dead = true; Z.Sim.ko(A.P, F[0], 'hit'); } continue; } for (const g of F) { g.ironT = 0; g.hidden = false; Z.Sim.ko(g, A.P, 'hit'); } A.P.invT = 1; A.P.hp = Math.max(A.P.hp, 60);
      }
      r.end = S.pending.map(tell).join(' '); r.says = (document.querySelector('.ghd span') || {}).textContent || ''; P.opened(S.pending.slice()); S.pending.length = 0; P.save(); Object.assign(r, { ko: A.END ? A.END.R.ko : -1, own1: own(), gold1: Object.keys(S.gilt).length, coins1: A.sv().coins, lv1: S.level }); M.toMenu(); await V.step(50, 'none'); return r;
    };
  });
  for (const depth of depths) { const r = await G.ev((o) => window.__run(o), { depth, offer }); out.push(r); console.log(`to bout ${String(depth).padStart(2)}: ${String(r.ko).padStart(3)} KOs, level ${r.lv} > ${r.lv1}, pieces +${r.own1 - r.own}, gilded +${r.gold1 - r.gold}, sesterces ${r.coins} > ${r.coins1} | champions: ${r.chests.map((c) => `[${c}]`).join(' ')} | at the end: ${r.end || '-'} | "${r.says}"`); }
  const C = out.flatMap((r) => r.chests); console.log(`champions' chests ${C.length}, empty ${C.filter((c) => !c).length}, with coins ${C.filter((c) => /coins/.test(c)).length}`); errs.push(...G.errors); await G.close(); return out;
}
(async () => {
  const errs = [], N = +arg('matches', 120), file = arg('save', ''), D = arg('runs', ''), out = {}; if (!file) { out.careers = await matches(N, +arg('careers', D ? 1 : 2), errs); say(out.careers, N); }
  if (D) out.runs = await runs(file ? JSON.parse(fs.readFileSync(file, 'utf8')) : out.careers[0].save, D.split(',').map(Number), +arg('offer', 0), errs);
  if (arg('out', '')) fs.writeFileSync(arg('out'), JSON.stringify(out)); console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].slice(0, 5).join('\n') : 'no errors'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
