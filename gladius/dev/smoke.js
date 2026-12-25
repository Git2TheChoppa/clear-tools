// smoke.js [--file path] [--only duel,harpastum*] — boots, then plays every playlist to its results screen (and back to the menu) on virtual time, in parallel pages. The modes a feast changes are played once more while it runs (those with a star). Fails on any page error.
const H = require('./harness.js'), file = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : undefined, only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
(async () => {
  let bad = 0; const probe = await (await H.open({ file, quiet: true })).boot(), modes = await probe.ev(() => Object.keys(window.__G.Prog.MODES)); await probe.close();
  const one = async ([mode, feast]) => {
    const t0 = Date.now(), G = await (await H.open({ file, q: 0, w: 480, h: 270, quiet: true, seed: 11, feast })).boot(), out = []; if (feast) await G.ev(() => { window.__G.Feast.rolling = true; });
    try {
      await G.match(mode, 'play'); const a = await G.play(8, 'fight', 'none'); out.push('score ' + a.score, 'dmg ' + a.me.stats.dmg);
      if (mode === 'training') await G.ev(() => window.__G.Match.forfeit()); else await G.ev(() => { const M = window.__G.Match; if (!M.noClock) { if (M.score[0] === M.score[1]) M.score[0]++; M.clock = 0.1; } else M.forfeit(); });
      if (mode === 'duel') { // (no horn ends a duel: the leader has to strike once more)
        for (let i = 0; i < 40 && !(await G.ev(() => window.__G.Match.lastFall)); i++) await G.play(0.2, 'idle', 'none'); if (!(await G.ev(() => window.__G.Match.lastFall))) throw new Error('0:00 did not begin a last fall');
        await G.ev(() => { const S = window.__G.Sim, M = window.__G.Match, a = M.glads.find((g) => g.team === (M.score[0] > M.score[1] ? 0 : 1)), v = M.glads.find((g) => g !== a); S.ko(v, a, 'hit'); });
      }
      await G.uiUntil('results', 40); await G.ev(() => window.__G.Match.rematch()); await G.until(['count', 'play'], 20); await G.play(1, 'fight', 'none'); await G.ev(() => window.__G.Match.toMenu()); await G.step(1); out.push('ui ' + (await G.ev(() => window.__G.UI.cur)));
    } catch (e) { out.push('FAILED ' + String(e).slice(0, 200)); bad++; }
    const n = G.errors.length; bad += n; console.log((n || /FAILED/.test(out.join()) ? 'FAIL ' : 'PASS ') + (mode + (feast ? '*' : '')).padEnd(12), out.join(' · '), '·', ((Date.now() - t0) / 1000).toFixed(1) + ' s'); if (n) G.report(); await G.close();
  };
  const rows = modes.map((m) => [m]).concat(['spectacle', 'harpastum', 'gauntlet'].map((m) => [m, 'saturnalia'])).filter(([m, f]) => !only || only.includes(m + (f ? '*' : ''))); for (let i = 0; i < rows.length; i += 3) await Promise.all(rows.slice(i, i + 3).map(one));
  console.log(bad ? 'SMOKE FAILED' : 'SMOKE OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('SMOKE FAILED', e); process.exit(1); });
