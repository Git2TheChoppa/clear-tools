// Shaders that are first compiled in the middle of a fight make a phone stutter: which programs appear after the loading screen, and when?
// node hitch-check.js [mode,mode…] [--q 1] [--sec 14] [--why 1: name the settings that differ]
// node hitch-check.js run [--upto 4] [--seed 5]   the same for a Gauntlet run as it is played, from the first bout on and with the hands of run-play.js (skill 3): bouts, omens, gates, and the first lion on his way in.
//                                                 (A match that starts in the middle of a run builds more at its beginning than a player ever sees.) What counts is what comes after the first bout's first second
const H = require('./harness.js');
async function run(o) {
  const G = await require('./run-play.js').openPlayer({ q: o.q, seed: o.seed || 5, w: 390, h: 760, dsf: 1, touch: true }); let late = 0;
  await G.ev((upto) => {
    const Z = window.__G, V = window.__V, A = Z.Gauntlet, M = Z.Match, R = Z.renderer, log = (window.__log = []), seen = new Set(R.info.programs.map((p) => p.id)), D = window.__drive(3); let f = 0, was = ''; A.start({}); A.R.seed = 77;
    const owner = (id) => { let w = ''; Z.scene.traverse((o) => { for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) { const p = R.properties.get(m).currentProgram; if (p && p.id === id) w = [o.name || o.type, o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count + ' points' : '', m.type].join(' '); } }); return w; };
    window.__go = async (n) => { // (looked at whenever something new begins, and two and a half times a second)
      for (let i = 0; i < n; i++, f++) {
        D.think(); if (M.view && Z.UI.cur !== 'hud') D.choose(); if (!A.R || A.R.bout > upto) return true; const now = `bout ${A.R.bout} ${(A.B && (A.B.bill.elite || A.B.bill.boss)) || ''} ${A.L && A.L.st}`, draw = now !== was || f % 24 === 0; await V.step(1000 / 60, draw ? undefined : 'none'); if (!draw) continue;
        for (const p of R.info.programs) if (!seen.has(p.id)) { seen.add(p.id); log.push([f > 60, `  ${now}, ${(f / 60).toFixed(1)} s: ${p.id} ${p.name || p.type} ${owner(p.id)}`]); } if (now !== was) log.push([false, `${now} (${(f / 60).toFixed(1)} s, ${R.info.programs.length} shaders)`]); was = now;
      } return false;
    };
  }, o.upto || 4);
  for (let end = false; !end; ) { end = await G.ev(() => window.__go(60)); for (const [l, t] of await G.ev(() => window.__log.splice(0))) { console.log(t); if (l) late++; } }
  console.log(late ? `${late} compiled after the first second of the run` : 'none compiled after the first second of the run'); G.report(); await G.close();
}
(async () => {
  const a = process.argv.slice(2), o = { q: 1, sec: 14, why: 0 }, modes = a[0] && !a[0].startsWith('--') ? a.shift().split(',') : ['standard']; while (a.length) o[a.shift().slice(2)] = +a.shift();
  if (modes[0] === 'run') return run(o);
  const G = await (await H.open({ q: o.q, w: 390, h: 760, dsf: 1, touch: true, quiet: true })).boot();
  const list = () => G.ev(() => {
    const { renderer: r, scene } = window.__G, by = new Map(), say = (o, m) => [m.name || m.type, o.name || o.type, o.parent && o.parent.name].filter(Boolean).join('/');
    scene.traverse((o) => { for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) { const p = r.properties && r.properties.get(m).currentProgram; if (p && !by.has(p)) by.set(p, say(o, m)); } });
    return r.info.programs.map((p) => p.id + ' ' + (by.get(p) || p.name || p.type || '') + ' ' + p.cacheKey.replace(/[^\w,.-]+/g, ' ').slice(0, 70));
  }), seen = new Set((await list()).map((x) => parseInt(x, 10))); console.log('after loading:', seen.size); // (by number: the owner's name can change when a man leaves the scene)
  const keys = () => G.ev(() => window.__G.renderer.info.programs.map((p) => [p.id, p.cacheKey.replace(/\s+/g, ' ')])), near = async (id) => { // which settings of a late shader are new?
    const all = await keys(), me = all.find((k) => k[0] === id)[1].split(','); let best = null; for (const [i, k] of all) { if (i >= id) continue; const o = k.split(','); if (o.length !== me.length) continue; const d = me.map((v, j) => (v !== o[j] ? `${j}: ${o[j].slice(0, 40)} → ${v.slice(0, 40)}` : '')).filter(Boolean); if (!best || d.length < best[1].length) best = [i, d]; } return best ? `(like ${best[0]} but ${best[1].join('; ')})` : ''; };
  const look = async (when) => { const l = await list(), n = l.filter((x) => !seen.has(parseInt(x, 10))); n.forEach((x) => seen.add(parseInt(x, 10))); if (o.why) for (let i = 0; i < n.length; i++) n[i] += ' ' + await near(parseInt(n[i], 10)); if (n.length) console.log(`  +${n.length} ${when}: ${n.join(' | ')}`); return n.length; };
  await G.step(0.5); await look('title'); let late = 0;
  for (const m of modes) {
    console.log(m); await G.match(m, null); for (let t = 0; t < 12; t++) { await G.step(0.5); await look('intro ' + (t / 2).toFixed(1) + ' s'); if (await G.ev(() => window.__G.Match.phase === 'play')) break; }
    for (let t = 0; t < o.sec; t += 0.25) { await G.play(0.25, 'ace'); late += await look('fight ' + t.toFixed(2) + ' s'); }
    await G.ev(() => window.__G.Match.toMenu()); await G.step(0.5);
  }
  console.log(late ? `${late} compiled during a fight` : 'none compiled during a fight'); G.report(); await G.close();
})().catch((e) => { console.error(e); process.exit(1); });
