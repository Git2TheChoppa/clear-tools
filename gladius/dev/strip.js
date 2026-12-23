// one blow as a film strip from the player's camera: node strip.js out.png --style spear [--kinds l1,l2,l3,heavy] [--w 390 --h 640] [--preset noon] [--hit 1] [--dt 0.034] [--n 7]
const H = require('./harness.js'), fs = require('fs'), path = require('path');
(async () => {
  const a = process.argv.slice(2), out = a.shift(), o = { style: 'gladius', kinds: 'l1,l2,l3,heavy', w: 390, h: 640, preset: 'noon', hit: 1, dt: 0.034, n: 7, dist: 2.9, zoom: 1, hud: 0, sword: 'iron', q: 1 };
  while (a.length) { const k = a.shift().slice(2), v = a.shift(); o[k] = isNaN(+v) ? v : +v; }
  const save = { v: 3, level: 20, road: 20, own: { c_red: 0, st_spear: 0, st_twin: 0, st_maul: 0, a_duelist: 0, ['s_' + o.sword]: 0 }, equip: { armor: 'a_duelist', cape: 'c_red', style: 'st_' + o.style, sword: 's_' + o.sword }, stats: { matches: 9 }, settings: { arena: o.preset } };
  const G = await (await H.open({ q: o.q, w: o.w, h: o.h, touch: true, dsf: 1, save, quiet: true })).boot(); await G.match('duel', 'play'); await G.step(0.4);
  const place = () => G.ev((d) => { const g = window.__G, M = g.Match, me = M.me, e = M.glads.find((x) => x.team !== me.team); for (const x of M.glads) { if (x.brain) { x.brain.update = () => {}; x.brain.q.length = 0; } Object.assign(x.inp, { mx: 0, mz: 0, boost: false, block: false, atk: false, jump: false }); } g.Sim.place(me, 0, 4, Math.PI); g.Sim.place(e, 0, 4 - d, 0); e.hp = 150; e.invT = 0; me.fury = 60; g.Cam.yaw = Math.PI; }, o.dist);
  const files = []; if (!o.hud) await G.page.addStyleTag({ content: '#hud, #touch, .tag, #hud * { visibility: hidden !important; }' }); await place(); await G.step(1.2);
  for (const k of o.kinds.split(',')) {
    await place(); await G.step(0.7);
    const wind = await G.ev((k) => { const S = window.__G.Sim, m = window.__G.Match.me; if (k === 'slam') { m.pos.y = 3; m.ground = false; m.vel.y = 1; S.startSlam ? S.startSlam(m) : S.startAtk(m, 'air', 0); return 0; } if (k === 'air') { m.pos.y = 1.4; m.ground = false; m.vel.y = 3; } S.startAtk(m, k, k === 'heavy' ? 1 : 0); return m.atk ? m.atk.def.wind : 0; }, k);
    await G.step(Math.max(0.01, wind - o.dt * 1.5), 'last');
    for (let i = 0; i < o.n; i++) { const f = `${out}.${k}.${i}.png`; await G.page.screenshot({ path: f, clip: { x: Math.round(o.w * (0.5 - 0.5 / o.zoom)), y: Math.round(o.h * (0.47 - 0.3 / o.zoom)), width: Math.round(o.w / o.zoom), height: Math.round(o.h * 0.6 / o.zoom) } }); files.push(f); await G.step(o.dt, 'all'); }
    await G.step(0.9);
  }
  G.report(); await G.close();
  const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'sheet.py'), out, String(o.n), String(Math.round(2100 / o.n)), ...files], { encoding: 'utf8' }); if (r.status) console.log(r.stderr); for (const f of files) fs.unlinkSync(f);
})().catch((e) => { console.error(e); process.exit(1); });
