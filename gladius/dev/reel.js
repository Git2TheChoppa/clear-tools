// what the player sees, over and over: a bot plays the player's gladiator, a picture is taken every few seconds, and the reel measures how often somebody else stands in front of the lens.
// node reel.js out.png [--mode standard] [--n 20] [--every 2] [--w 390 --h 760] [--cols 7] [--preset noon] [--style gladius] [--skill 0.6] [--q 1] [--touch 1] [--save '{}']
const H = require('./harness.js'), fs = require('fs'), path = require('path');
(async () => {
  const a = process.argv.slice(2), out = a.shift(), o = { mode: 'standard', n: 20, every: 2, w: 390, h: 760, cols: 7, preset: '', style: 'gladius', skill: 0.6, q: 1, touch: 1, save: '{}', cell: 300 };
  while (a.length) { const k = a.shift().slice(2), v = a.shift(); o[k] = isNaN(+v) || v === '' ? v : +v; }
  const save = Object.assign({ v: 3, level: 20, road: 20, own: { c_red: 0, st_spear: 0, st_twin: 0, st_maul: 0, a_duelist: 0 }, equip: { armor: 'a_duelist', cape: 'c_red', style: 'st_' + o.style }, stats: { matches: 9 }, settings: o.preset ? { arena: o.preset } : {} }, JSON.parse(o.save));
  const G = await (await H.open({ q: o.q, w: o.w, h: o.h, touch: !!o.touch, dsf: 1, save, quiet: true })).boot(); await G.match(o.mode, 'play');
  await G.ev((s) => { const g = window.__G, me = g.Match.me; me.skill = s; if (g.AI && g.AI.Brain) { me.brain = new g.AI.Brain(me); me.human = false; } window.__near = { n: 0, big: 0, huge: 0, over: 0 }; }, o.skill);
  const files = [], hasAI = await G.ev(() => !!window.__G.Match.me.brain); console.log('player driven by', hasAI ? 'a bot' : 'the script');
  for (let i = 0; i < o.n; i++) {
    const parts = 8;
    for (let k = 0; k < parts; k++) {
      if (hasAI) await G.step(o.every / parts); else await G.play(o.every / parts, 'fight');
      await G.ev(() => {
        const g = window.__G, c = g.camera, me = g.Match.me, N = window.__near; if (!me.alive || !/^(play|ot)$/.test(g.Match.phase)) return; N.n++; const v = me.pos.clone(), dm = c.position.distanceTo(me.pos); let big = 0, huge = 0, over = 0; const t = Math.tan(c.fov * Math.PI / 360);
        const mp = me.pos.clone(); mp.y += 1.1; mp.project(c);
        for (const e of g.Sim.glads) { if (e === me || !e.alive || (e.rig && !e.rig.root.visible)) continue; v.copy(e.pos); v.y += 1; const d = c.position.distanceTo(v), h = 1.9 / (2 * t * d); v.project(c); if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.3) continue; if (d < dm - 0.3) { if (h > 0.5) big++; if (h > 0.8) huge++; const wx = 0.45 / (t * c.aspect * d); if (Math.abs(v.x - mp.x) < wx && Math.abs(v.y - mp.y) < h) over++; } }
        if (big) N.big++; if (huge) N.huge++; if (over) N.over++;
      });
    }
    const f = `${out}.${String(i).padStart(2, '0')}.png`; await G.page.screenshot({ path: f }); files.push(f);
  }
  console.log('of all moments in play:', JSON.stringify(await G.ev(() => { const N = window.__near, p = (x) => Math.round(1000 * x / Math.max(1, N.n)) / 10; return { moments: N.n, 'a body higher than half the screen %': p(N.big), 'higher than 80% %': p(N.huge), 'covering the player %': p(N.over) }; })));
  G.report(); await G.close();
  const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'sheet.py'), out, String(o.cols), String(o.cell), ...files], { encoding: 'utf8' }); if (r.status) console.log(r.stderr); for (const f of files) fs.unlinkSync(f);
})().catch((e) => { console.error(e); process.exit(1); });
