// Scriptable screenshots and checks: node snap.js <outPrefix> [--q 0|1|2] [--w N] [--h N] [--touch] [--file path] [--save json] step step ...
// steps: ui:<screen>  match:<mode>[:<phase>]  until:<phase>  step:<gameSec>  play:<gameSec>[:fight|chase|idle]  ko  eval:<js>  shot:<name>  cost
//        cam:<x,y,z,tx,ty,tz[,fov]>  free camera for the next shots (cam:off gives it back)
const H = require('./harness.js');
(async () => {
  const a = process.argv.slice(2), out = a.shift(), o = { quiet: true }, steps = [];
  while (a.length) { const x = a.shift(); if (x === '--touch') o.touch = true; else if (x === '--save') o.save = JSON.parse(a.shift()); else if (x === '--file') o.file = a.shift(); else if (/^--(q|w|h|seed|dsf)$/.test(x)) o[x.slice(2)] = +a.shift(); else steps.push(x); }
  const G = await (await H.open(o)).boot(); let bad = 0;
  for (const st of steps) {
    const i = st.indexOf(':'), k = i < 0 ? st : st.slice(0, i), v = i < 0 ? '' : st.slice(i + 1), n0 = G.errors.length;
    try {
      if (k === 'ui') await G.ui(v); else if (k === 'match') { const [m, p] = v.split(':'); await G.match(m, p || 'play'); }
      else if (k === 'until') await G.until(v); else if (k === 'step') await G.step(+v); else if (k === 'play') { const [s, p] = v.split(':'); console.log('play', JSON.stringify(await G.play(+s, p || 'fight')).slice(0, 420)); }
      else if (k === 'ko') { await G.ev(() => { const M = window.__G.Match, e = M.glads.find((g) => g.team !== M.me.team && g.alive); if (e) window.__G.Sim.ko(e, M.me, 'demo'); }); await G.step(0.1); }
      else if (k === 'eval') console.log('eval →', JSON.stringify(await G.js(v))); else if (k === 'cost') console.log('cost', JSON.stringify(await G.cost()));
      else if (k === 'cam') { await G.ev((s) => { const g = window.__G, c = g.camera; if (s === 'off') { if (g.__cu) { g.Cam.update = g.__cu; g.__cu = null; } return; } if (!g.__cu) g.__cu = g.Cam.update; const n = s.split(',').map(Number); g.Cam.update = () => { if (c.view && c.view.enabled) c.clearViewOffset(); c.position.set(n[0], n[1], n[2]); c.lookAt(n[3], n[4], n[5]); if (n[6]) c.fov = n[6]; c.updateProjectionMatrix(); }; }, v); await G.step(1 / 60); }
      else if (k === 'shot') await G.page.screenshot({ path: `${out}-${v}.png` }); else console.log('unknown step', st);
    } catch (e) { bad++; console.log('STEP FAILED', st, String(e).slice(0, 400)); }
    if (G.errors.length > n0) console.log(`  -> page error during ${st}`);
  }
  G.report(); const n = await G.close(); process.exit(n || bad ? 1 : 0);
})().catch((e) => { console.error('SNAP FAILED', e); process.exit(1); });
