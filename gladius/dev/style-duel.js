// Are the fighting styles fair? Bots of equal skill fight duels in the bare simulation (no drawing); prints KO share of the row style against the column style.
// node style-duel.js [--sec 240] [--skill 0.3,0.6,0.85] [--rounds 2]
const H = require('./harness.js');
(async () => {
  const o = { sec: 240, skill: '0.3,0.6,0.85', rounds: 1 }, a = process.argv.slice(2); while (a.length) o[a.shift().slice(2)] = a.shift();
  const G = await (await H.open({ q: 0, w: 320, h: 240, dsf: 1, quiet: true })).boot(); await G.ui('title');
  const skills = String(o.skill).split(',').map(Number), r = {};
  for (const sk of skills) r[sk] = await G.ev(({ sk, sec, rounds }) => {
    const g = window.__G, S = g.Sim, ids = Object.keys(g.STYLES), out = {}, two = S.glads.filter((x) => x.brain).slice(0, 2), Brain = two[0].brain.constructor, off = [];
    for (const h of ['FX', 'HUD', 'Sound']) void h; // events still run their listeners: this measures the rules, not the frame rate
    const bless = S.blessOn; S.blessOn = false; S.respawns = true; S.play = true; S.frozen = false;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (let n = 0; n < rounds * 2; n++) {
      const st = n % 2 ? [ids[j], ids[i]] : [ids[i], ids[j]]; // swap sides
      two.forEach((x, k) => { x.arm = g.STYLES[st[k]]; x.cos.style = st[k]; x.skill = sk; x.brain = new Brain(x); S.place(x, k ? 8 : -8, 0, k ? -Math.PI / 2 : Math.PI / 2); Object.assign(x, { hp: g.TUNE.HP, fury: g.TUNE.FURY0, alive: true, invT: 0 }); x.dmgBy.clear(); x.stats.ko = 0; x.stats.dmg = 0; x.stats.par = 0; });
      for (let t = 0; t < sec / 2; t += 1 / 60) { for (const x of two) x.brain.update(1 / 60); S.step(1 / 120); S.step(1 / 120); }
      const key = ids[i].slice(3) + ' v ' + ids[j].slice(3), e = (out[key] = out[key] || { a: 0, b: 0, da: 0, db: 0 }), A = two[n % 2 ? 1 : 0], B = two[n % 2 ? 0 : 1]; e.a += A.stats.ko; e.b += B.stats.ko; e.da += Math.round(A.stats.dmg); e.db += Math.round(B.stats.dmg);
    }
    S.blessOn = bless; return out;
  }, { sk, sec: +o.sec, rounds: +o.rounds });
  const sum = {}; for (const sk of skills) { console.log('skill ' + sk); for (const k in r[sk]) { const e = r[sk][k], n = e.a + e.b; console.log('  ' + k.padEnd(18) + ` ${e.a}:${e.b} KO  (${Math.round(100 * e.a / Math.max(1, n))} %)   damage ${e.da}:${e.db}`); const [p, q] = k.split(' v '); (sum[p] = sum[p] || [0, 0])[0] += e.a; sum[p][1] += e.b; (sum[q] = sum[q] || [0, 0])[0] += e.b; sum[q][1] += e.a; } }
  console.log('overall KO share: ' + Object.entries(sum).map(([k, [x, y]]) => `${k} ${Math.round(100 * x / (x + y))} %`).join(' · ')); G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('STYLE-DUEL FAILED', e); process.exit(1); });
