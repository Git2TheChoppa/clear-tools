// smoke.js [--file path] — boots, then plays every playlist to its results screen (and back to the menu) on virtual time, in parallel pages. Fails on any page error.
const H = require('./harness.js'), file = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : undefined;
(async () => {
  let bad = 0; const probe = await (await H.open({ file, quiet: true })).boot(), modes = await probe.ev(() => Object.keys(window.__G.Prog.MODES)); await probe.close();
  const one = async (mode) => {
    const t0 = Date.now(), G = await (await H.open({ file, q: 0, w: 480, h: 270, quiet: true, seed: 11 })).boot(), out = [];
    try {
      await G.match(mode, 'play'); const a = await G.play(8, 'fight', 'none'); out.push('score ' + a.score, 'dmg ' + a.me.stats.dmg);
      if (mode === 'training') await G.ev(() => window.__G.Match.forfeit()); else await G.ev(() => { const M = window.__G.Match; if (!M.noClock) { if (M.score[0] === M.score[1]) M.score[0]++; M.clock = 0.1; } else M.forfeit(); });
      await G.uiUntil('results', 40); await G.ev(() => window.__G.Match.rematch()); await G.until(['count', 'play'], 20); await G.play(1, 'fight', 'none'); await G.ev(() => window.__G.Match.toMenu()); await G.step(1); out.push('ui ' + (await G.ev(() => window.__G.UI.cur)));
    } catch (e) { out.push('FAILED ' + String(e).slice(0, 200)); bad++; }
    const n = G.errors.length; bad += n; console.log((n || /FAILED/.test(out.join()) ? 'FAIL ' : 'PASS ') + mode.padEnd(11), out.join(' · '), '·', ((Date.now() - t0) / 1000).toFixed(1) + ' s'); if (n) G.report(); await G.close();
  };
  for (let i = 0; i < modes.length; i += 3) await Promise.all(modes.slice(i, i + 3).map(one));
  console.log(bad ? 'SMOKE FAILED' : 'SMOKE OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('SMOKE FAILED', e); process.exit(1); });
