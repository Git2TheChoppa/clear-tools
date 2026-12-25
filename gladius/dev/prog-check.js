// long-run check of the reward system: 400 simulated match results. Nothing may be lost, repeated or left without a reward (no win without a chest, no chest without something in it, never three matches in a row
// without one, every coin in the altar's purse), and the save must survive a round trip
const H = require('./harness.js');
(async () => {
  const G = await (await H.open({ q: 0, w: 390, h: 760, touch: true, quiet: true, fresh: true })).boot();
  const r = await G.ev(() => {
    const P = window.__G.Prog, S = P.S, else_ = (i) => i.feast || i.id.startsWith('ti_r_'), /* (the feast's gifts and the titles of the school come from elsewhere, never out of a chest) */ st = Object.keys(window.__G.STYLES), log = [], seen = {}, out = { empty: 0, dry: 0, dup: 0, gilt: 0, coins: 0, purse: 0, marks: {} }, A = window.__G.Gauntlet; let full = 0, dry = 0; const c0 = A.sv().coins;
    const zero = Object.fromEntries(['ko', 'as', 'demo', 'par', 'de', 'dmg', 'pads', 'bless', 'splat', 'slam', 'dh', 'favorPeak', 'rip', 'taunts', 'ovations', 'decree', 'specWin'].map((k) => [k, 0]));
    for (let m = 1; m <= 400; m++) {
      const own0 = Object.keys(S.own).length, own = st.filter((x) => x in S.own); S.equip.style = own[m % own.length]; P.setGilt();
      const win = m % 2 === 0, res = P.applyMatch({ mode: ['duel', 'doubles', 'standard'][m % 3], win, me: { stats: Object.assign({}, zero, { ko: 3 + m % 3, as: m % 2, demo: m % 4 === 0 ? 1 : 0, par: 2, de: 2, dmg: 300 }) }, mvp: win && m % 4 === 0, time: 180, margin: win ? 2 : -1 });
      const pend = S.pending.slice(); P.opened(pend); if (S.pending.length) log.push('still waiting at ' + m); if (win && !pend.length) out.empty++; dry = pend.length ? 0 : dry + 1; out.dry = Math.max(out.dry, dry); if (S.spare) log.push('sold for experience at ' + m);
      for (const e of pend) { const o = typeof e === 'string' ? { id: e } : e, k = o.id + (o.gilt ? '*' : ''); if (o.id === 'coins') { if (!(o.n >= 30)) log.push('a chest with nothing in it at ' + m); out.coins += o.n; continue; } if (seen[k]) out.dup++; seen[k] = 1; if (!P.BY[o.id]) log.push('unknown ' + JSON.stringify(e)); if (o.gilt) out.gilt++; if (o.mark) out.marks[o.style + o.mark] = m; }
      if (!full && Object.keys(S.own).length === P.ITEMS.filter((i) => !else_(i)).length) full = m;
      if (own0 > Object.keys(S.own).length) log.push('lost items at ' + m);
      if ([10, 25, 50, 100, 200].includes(m)) log.push(`match ${m}: level ${S.level}, ${Object.keys(S.own).length}/${P.ITEMS.filter((i) => !else_(i)).length} items, ${Object.keys(S.gilt).length} gilded`);
    }
    out.purse = A.sv().coins - c0; out.full = full; out.level = S.level; out.own = Object.keys(S.own).length; out.all = P.ITEMS.filter((i) => !else_(i)).length; out.feast = P.ITEMS.filter((i) => i.feast && i.id in S.own).map((i) => i.id); out.leak = P.ITEMS.filter((i) => i.id.startsWith('ti_r_') && i.id in S.own).map((i) => i.id); out.nohint = P.ITEMS.filter((i) => i.id.startsWith('ti_r_') && !/laurel|rivals|tricks/.test(window.__G.School.titleWay(i.id))).map((i) => i.id); out.missing = P.ITEMS.filter((i) => !else_(i) && !(i.id in S.own)).map((i) => i.id); out.gilded = Object.keys(S.gilt).length; out.mastery = Object.fromEntries(st.map((x) => [x, P.mastery(x).k]));
    const code = P.exportCode(), back = P.readCode(code); out.round = JSON.stringify(back.gilt) === JSON.stringify(S.gilt) && JSON.stringify(back.mastery) === JSON.stringify(S.mastery) && Object.keys(back.own).length === out.own; out.giltMask = S.equip.gilt; out.log = log; return out;
  });
  console.log(JSON.stringify(r, null, 1)); const n = await G.close(); console.log('page errors', n); process.exit(n || r.dup || r.empty || r.dry > 2 || !r.coins || r.coins !== r.purse || r.log.some((l) => !/^match/.test(l)) || !r.round || r.missing.length || r.leak.length || r.nohint.length || r.feast.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
