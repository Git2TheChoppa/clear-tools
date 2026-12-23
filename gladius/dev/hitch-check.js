// Shaders that are first compiled in the middle of a fight make a phone stutter: which programs appear after the loading screen, and when?
// node hitch-check.js [mode,mode…] [--q 1] [--sec 14] [--why 1: name the settings that differ]
const H = require('./harness.js');
(async () => {
  const a = process.argv.slice(2), o = { q: 1, sec: 14, why: 0 }, modes = a[0] && !a[0].startsWith('--') ? a.shift().split(',') : ['standard']; while (a.length) o[a.shift().slice(2)] = +a.shift();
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
