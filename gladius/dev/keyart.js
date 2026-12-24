// Pictures for the playlist cards and the loading screen, staged in real matches: node keyart.js <outDir> [name,name] [--w 960 --h 960 --q 2 --all 1] (--all 1: one picture per beat of the scene, to pick from)
// A scene: mode, preset, twist (of Spectacle), cam [x, y, z, look x, y, z, fov, roll], beats [[seconds, code], ...]: the code runs, then the time passes; the last frame is the picture.
// In the code: me, foes, mates (gladiators), look(g, 'helmet armor emblem cape style sword'), put(g, x, z, yaw), go(g, vx, vz), act(g, kind, charge), G = the game's modules
const H = require('./harness.js'), fs = require('fs'), path = require('path');
const SCENES = require('./keyart-scenes.js');
(async () => {
  const a = process.argv.slice(2), out = a.shift(), o = { w: 960, h: 960, q: 2, all: 0 }; let names = Object.keys(SCENES);
  while (a.length) { const x = a.shift(); if (x.startsWith('--')) o[x.slice(2)] = isNaN(+a[0]) ? a.shift() : +a.shift(); else names = x.split(','); }
  fs.mkdirSync(out, { recursive: true }); let bad = 0;
  for (const n of names) {
    const s = SCENES[n], G = await (await H.open({ q: o.q, w: s.w || o.w, h: s.h || o.h, dsf: 1, quiet: true, feast: s.feast, save: { v: 3, level: 30, road: 30, own: {}, equip: {}, stats: { matches: 30 }, settings: { arena: s.preset }, twist: s.twist || 'sudden' } })).boot();
    try {
      await G.match(s.mode, 'play'); await G.step(0.2); await G.page.addStyleTag({ content: 'body>*:not(canvas):not(#gl):not(script), .tag{ opacity:0 !important } canvas{ opacity:1 !important }' });
      await G.ev((s) => {
        const G = (window.G = window.__G), M = G.Match, me = (window.me = M.me); window.mates = M.glads.filter((g) => g.team === me.team && g !== me); window.foes = M.glads.filter((g) => g.team !== me.team); window.M = M; window.V = (x, y, z) => new THREE.Vector3(x, y, z);
        for (let e = G.renderer.domElement; e && e !== document.body; e = e.parentElement) e.style.setProperty('opacity', '1', 'important');
        if (G.Arena.preset !== s.preset) G.Arena.setPreset(s.preset); M.me.brain = M.me.brain || null; for (const g of M.glads) { if (g.brain) { g.brain.update = () => {}; g.brain.think = () => {}; if (g.brain.q) g.brain.q.length = 0; } Object.assign(g.inp, { mx: 0, mz: 0, boost: false, block: false, atk: false, jump: false }); }
        const P = { helmet: 'h_', armor: 'a_', emblem: 'e_', cape: 'c_', style: 'st_', sword: 's_' };
        window.look = (g, t, skin) => { const cos = {}; t.split(' ').forEach((v, i) => { const k = Object.keys(P)[i]; cos[k] = P[k] + v; }); Object.assign(g.cos, cos, { gilt: 0 }); if (skin != null) g.skin = G.Rig.SKIN[skin]; if (cos.style && G.STYLES[cos.style]) g.arm = G.STYLES[cos.style]; g.rig.setLook({ cos: g.cos }); };
        window.put = (g, x, z, yaw, y) => { G.Sim.place(g, x, z, yaw); if (y) { g.pos.y = y; g.ground = false; } g.invT = 0; g.hp = g.hpMax || 150; }; window.go = (g, vx, vz, vy) => { g.vel.x = vx; g.vel.z = vz; if (vy != null) g.vel.y = vy; };
        window.act = (g, kind, c) => G.Sim.startAtk(g, kind, c || 0); window.away = (...L) => { for (const g of L) { put(g, 24 + Math.random() * 2, -4 + Math.random() * 8, 0); } };
        for (const g of M.glads) if (g.rig.ring) g.rig.ring.layers.set(31); if (G.FX.signs) G.FX.signs = () => {}; const hide = () => { for (const g of M.glads) { if (g.rig.ring) g.rig.ring.layers.set(31); g.gildT = 0; } };
        G.Cam.update = () => { hide(); const c = G.camera, n = window.__cam || s.cam, z = (n[7] || 0) * Math.PI / 180; if (c.view && c.view.enabled) c.clearViewOffset(); c.position.set(n[0], n[1], n[2]); c.fov = n[6] || 40; c.updateProjectionMatrix(); c.up.set(Math.sin(z), Math.cos(z), 0); c.lookAt(n[3], n[4], n[5]); };
      }, { preset: s.preset, cam: s.cam });
      let k = 0; for (const [sec, code] of s.beats) { if (code) await G.js(`(() => { ${code} })()`); await G.step(sec, o.all ? 'last' : undefined); if (o.all) await G.page.screenshot({ path: path.join(out, `${n}-${k++}.png`) }); }
      if (!o.all) await G.page.screenshot({ path: path.join(out, n + '.png') }); console.log('shot', n, k || '');
    } catch (e) { bad++; console.log('SCENE FAILED', n, String(e).slice(0, 500)); }
    if (G.errors.length) console.log(G.errors.slice(0, 2)); if (await G.close()) bad++;
  }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('KEYART FAILED', e); process.exit(1); });
