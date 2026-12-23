// What a frame costs: draw calls and triangles as the renderer counts them, and the milliseconds the game's own script takes (dev only).
//
//   node cost.js [--modes standard,harpastum,run] [--q 0,1,2] [--w 390 --h 844] [--sec 12]
//
// The script time is measured on frames that draw nothing (the software renderer's own time says nothing about a phone); compare it between builds, not between machines.
const { open } = require('./harness.js'); const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const modes = arg('modes', 'standard,harpastum,run').split(','), qs = arg('q', '0,1,2').split(',').map(Number), w = +arg('w', 390), h = +arg('h', 844), sec = +arg('sec', 12);
(async () => {
  let bad = 0; const row = (a) => console.log(a.map((s, i) => String(s)[i < 2 ? 'padEnd' : 'padStart'](i < 2 ? 11 : 13)).join(''));
  console.log(`${w}x${h}, ${sec} s of play`); row(['mode', 'quality', 'calls mean', 'calls max', 'tris mean k', 'tris max k', 'script ms', 'script p95', 'errors']);
  for (const q of qs) for (const m of modes) {
    const G = await open({ q, w, h, touch: w < 1000, dsf: 1, quiet: true, seed: 11, save: { level: 20, stats: { matches: 20 } } }); await G.boot();
    if (m === 'run') { await G.ev(() => window.__G.Gauntlet.start({})); await G.step(6, 'none'); } else { await G.match(m, 'play'); await G.step(3, 'none'); }
    const r = await G.ev(async (sec) => {
      const V = window.__V, g = window.__G, R = g.renderer, I = R.info, ms = [], calls = [], tris = []; I.autoReset = false; const now = V.real.now;
      for (let i = 0; i < sec * 60; i++) { const t0 = now(); await V.step(1000 / 60, 'none'); ms.push(now() - t0); if (g.Match.paused) g.Match.resume(true); if (g.Match.me) g.Match.me.hp = g.Match.me.hpMax; if (i % 90 === 45) { I.reset(); await V.step(1000 / 60, 'last'); calls.push(I.render.calls); tris.push(I.render.triangles); } }
      ms.sort((a, b) => a - b); const avg = (l) => l.reduce((s, x) => s + x, 0) / l.length; return { c: avg(calls), cm: Math.max(...calls), t: avg(tris) / 1000, tm: Math.max(...tris) / 1000, ms: avg(ms), p: ms[Math.floor(ms.length * 0.95)] };
    }, sec);
    row([m, 'q' + q, r.c.toFixed(0), r.cm, r.t.toFixed(0), r.tm.toFixed(0), r.ms.toFixed(1), r.p.toFixed(1), G.errors.length]); bad += G.errors.length; await G.close();
  }
  process.exit(bad ? 1 : 0);
})();
