// Gladiators side by side in the real renderer: node rigshot.js out.png [--yaw deg] [--pitch deg] [--dist m] [--y m] [--w px] [--h px] [--gap m] [--fov deg] [--q n] [--preset id] spec spec ...
// spec: pose[@time][,key=value...]   pose: idle run block charge atk:l1:w atk:l1:s ... or any pose name; keys: armor helmet sword cape emblem style(twin spear maul) spear(w_trident) maul(w_axe) skin(0-5) team name yaw speed lod only(part+part: nothing else) bare(1: no weapons)
const H = require('./harness.js');
(async () => {
  const a = process.argv.slice(2), out = a.shift(), o = { yaw: 25, pitch: 4, dist: 0, y: 0.95, w: 0, h: 620, gap: 1.5, fov: 24, q: 1, preset: '' }, specs = [];
  while (a.length) { const x = a.shift(); if (x.startsWith('--')) o[x.slice(2)] = isNaN(+a[0]) ? a.shift() : +a.shift(); else specs.push(x); }
  if (!o.w) o.w = Math.round(o.h * 0.62 * specs.length + 40); if (!o.dist) o.dist = 1.18 / Math.tan(o.fov * Math.PI / 360);
  const G = await (await H.open({ q: o.q, w: o.w, h: o.h, dsf: 1, quiet: true })).boot();
  await G.ui('title'); if (o.preset) await G.js(`__G.Arena.setPreset(${JSON.stringify(o.preset)})`);
  await G.ev(({ o, specs }) => {
    const g = window.__G, T = THREE, p0 = new T.Vector3(-8, 0, 9), yaw = o.yaw * Math.PI / 180, st = document.createElement('style'); st.textContent = 'body>*:not(canvas):not(#gl):not(script){opacity:0!important} canvas{opacity:1!important}'; document.head.append(st);
    for (let e = g.renderer.domElement; e && e !== document.body; e = e.parentElement) e.style.setProperty('opacity', '1', 'important');
    g.UI.display.root.visible = false; const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), fw = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), rigs = [];
    specs.forEach((s, i) => {
      const [pp, ...kv] = s.split(','), k = Object.fromEntries(kv.map((x) => x.split('='))), [pose, tm] = pp.split('@'), P = pose.split(':'), cos = {}; for (const n of ['armor', 'helmet', 'sword', 'cape', 'emblem', 'style', 'spear', 'maul']) if (k[n]) cos[n] = (/^._/.test(k[n]) ? '' : { style: 'st_', armor: 'a_', helmet: 'h_', sword: 's_', cape: 'c_', emblem: 'e_' }[n]) + k[n];
      const r = new g.Rig.Rig({ team: +(k.team || 0), cos, skin: g.Rig.SKIN[+(k.skin || 0)], name: k.name || 'x' + i }), S = { vel: new T.Vector3(), ground: true, pose: null, st: 'idle', stT: 1, pos: new T.Vector3(), alive: true };
      r.addTo(g.scene); r.setRole('show'); r.root.position.copy(p0).addScaledVector(right, (i - (specs.length - 1) / 2) * o.gap); r.root.rotation.y = (+(k.yaw || 0)) * Math.PI / 180;
      if (P[0] === 'run') { const v = +(k.speed || 8); S.vel.set(Math.sin(r.root.rotation.y) * v, 0, Math.cos(r.root.rotation.y) * v); } else if (P[0] === 'atk') { S.st = 'atk'; const d = { wind: 1, act: 1, rec: 1 }; S.atk = { kind: P[1], def: d, t: P[2] === 'w' ? 0.999 : 1.999 }; } else if (P[0] === 'block' || P[0] === 'charge') { S.st = P[0]; S.charge = 1; } else if (P[0] !== 'idle') S.pose = P[0];
      if (P[0] === 'air') { S.pose = null; S.ground = false; } const t = +(tm || 1.6); for (let q = 0; q < t; q += 1 / 60) r.animate(1 / 60, S); rigs.push([r, S, k]); if (k.bare) r.kit.visible = false; if (k.only) { r.wear(r.body, 0, g.Rig.BODY, 'only' + k.only, (l) => { const out = []; for (const n of k.only.split('+')) g.Rig.BODY.take(out, n, l, 'RL', () => false); return out; }); r.kit.visible = false; } if (k.lod) { r.setLod(+k.lod); r.setLod = () => {}; }
    });
    window.__rigs = rigs; const d0 = g.UI.tick; g.Cam.update = () => { const c = g.camera, e = o.pitch * Math.PI / 180; c.position.copy(p0).addScaledVector(fw, o.dist * Math.cos(e)); c.position.y = o.y + o.dist * Math.sin(e); c.fov = o.fov; c.updateProjectionMatrix(); c.lookAt(p0.x, o.y, p0.z); };
  }, { o, specs });
  await G.step(0.1); await G.ev(() => { window.__G.UI.display.root.visible = false; }); await G.step(0.05); await G.page.screenshot({ path: out });
  console.log(JSON.stringify(await G.ev(() => window.__rigs.map(([r]) => ({ lod: r.lod, tris: r.body.geometry.index.count / 3 }))))); G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('RIGSHOT FAILED', e); process.exit(1); });
