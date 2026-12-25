// The lion in the real renderer, alone or among gladiators: node beastshot.js out.png [options] spec spec ... [/ [options] spec spec ... ]
// Every "/" starts another picture (same page, so a dozen costs one start); all of them land on one sheet, --cols wide. Options stay in force for the pictures that follow.
// options: --yaw --pitch (deg, where the camera stands) --dist m --y m (height looked at) --x --z (shift) --fov deg --gap m --preset id --at x,z (place in the arena) --strip n,from,to (each spec n times at evenly spread times, a film strip)
//          before the first picture only: --w --h px, --q n, --cols n, --hud 1 (leave the page's own signs on)
// spec: a lion      act[@time][,key=value...]   act: idle walk stalk trot gallop roar crouch leap land swipe bite hurt stun die; keys: kind(champion) yaw speed low side lod look x z y(height above the sand)
//       a gladiator man[:pose][@time][,key=value...]   keys as in rigshot.js (armor helmet sword style team skin yaw x z)
const H = require('./harness.js'), fs = require('fs');
(async () => {
  const a = process.argv.slice(2), out = a.shift(), base = { yaw: 60, pitch: 6, dist: 0, y: 0.72, x: 0, z: 0, w: 760, h: 520, gap: 1.9, fov: 24, q: 1, preset: '', strip: '', at: '-8,9', cols: 2, hud: 0 }, shots = [{ o: { ...base }, specs: [] }]; let s = shots[0];
  while (a.length) { const x = a.shift(); if (x === '/') { s = { o: { ...s.o }, specs: [] }; shots.push(s); } else if (x.startsWith('--')) s.o[x.slice(2)] = isNaN(+a[0]) ? a.shift() : +a.shift(); else s.specs.push(x); }
  const o0 = shots[0].o, G = await (await H.open({ q: o0.q, w: o0.w, h: o0.h, dsf: 1, quiet: true })).boot(); G.page.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text().slice(0, 600))); await G.ui('title');
  if (!o0.hud) await G.ev(() => { const g = window.__G, st = document.createElement('style'); st.textContent = 'body>*:not(canvas):not(#gl):not(script){opacity:0!important} canvas{opacity:1!important}'; document.head.append(st); for (let e = g.renderer.domElement; e && e !== document.body; e = e.parentElement) e.style.setProperty('opacity', '1', 'important'); });
  const pics = []; let last = '';
  for (const { o, specs } of shots) {
    if (!o.dist) o.dist = 1.5 / Math.tan(o.fov * Math.PI / 360) * Math.max(1, 1.45 * o.h / o.w);
    if (o.preset && o.preset !== last) { last = o.preset; await G.js(`__G.Arena.setPreset(${JSON.stringify(o.preset)})`); }
    await G.ev(({ o, specs }) => {
      const g = window.__G, T = THREE, [ax, az] = String(o.at).split(',').map(Number), p0 = new T.Vector3(ax, 0, az), yaw = o.yaw * Math.PI / 180; for (const r of window.__beasts || []) { r.removeFrom(g.scene); r.dispose(); }
      g.UI.display.root.visible = false; const fw = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), all = (window.__beasts = []);
      const [n, from, to] = o.strip ? String(o.strip).split(',').map(Number) : [1, 0, 0], SP = { walk: 1.15, stalk: 0.95, trot: 3, gallop: 10 };
      for (let c = 0; c < n; c++) specs.forEach((s, i) => {
        const [pp, ...kv] = s.split(','), k = Object.fromEntries(kv.map((x) => x.split('='))), [pose, tm] = pp.split('@'), P = pose.split(':'), t = n > 1 ? from + (to - from) * c / (n - 1) : tm != null ? +tm : 1.6, off = n > 1 ? (c - (n - 1) / 2) * o.gap : (i - (specs.length - 1) / 2) * o.gap, ry = (+(k.yaw || 0)) * Math.PI / 180, at = p0.clone().addScaledVector(right, off); at.x += +(k.x || 0); at.z += +(k.z || 0);
        if (P[0] === 'man') {
          const cos = {}; for (const m of ['armor', 'helmet', 'sword', 'cape', 'emblem', 'style', 'spear', 'maul']) if (k[m]) cos[m] = (/^._/.test(k[m]) ? '' : { style: 'st_', armor: 'a_', helmet: 'h_', sword: 's_', cape: 'c_', emblem: 'e_' }[m]) + k[m];
          const r = new g.Rig.Rig({ team: +(k.team || 0), cos, skin: g.Rig.SKIN[+(k.skin || 0)], name: k.name || 'm' + i }), S = { vel: new T.Vector3(), ground: true, pose: null, st: 'idle', stT: 1, pos: new T.Vector3(), alive: true }; r.addTo(g.scene); r.setRole('show'); r.root.position.copy(at); r.root.rotation.y = ry; const q = P[1] || 'idle'; if (q === 'atk') { S.st = 'atk'; const d = { wind: 1, act: 1, rec: 1 }; S.atk = { kind: P[2], def: d, t: P[3] === 'w' ? 0.999 : 1.999 }; } else if (q === 'block' || q === 'charge') { S.st = q; S.charge = 1; } else if (q === 'run') S.vel.set(Math.sin(ry) * 8, 0, Math.cos(ry) * 8); else if (q !== 'idle') S.pose = q;
          for (let u = 0; u < t; u += 1 / 60) r.animate(1 / 60, S); all.push(r); return;
        }
        const L = new g.Beast.Lion(k.kind || 'lion'), v = +(k.speed || SP[P[0]] || 0), act = g.Beast.ACT[P[0]] ? P[0] : null, pre = act ? 1.5 : Math.max(t, 0) + 2; L.addTo(g.scene); L.low = +(k.low || (P[0] === 'stalk' ? 1 : 0)); L.look.y = +(k.look || 0); L.root.rotation.y = ry; L.t = 3; if (k.lod) { L.setLod(+k.lod); L.keepLod = true; }
        const run = (d) => { L.root.position.x += Math.sin(ry) * v * d; L.root.position.z += Math.cos(ry) * v * d; L.animate(d); }, end = act ? pre + t : pre; L.root.position.copy(at); L.root.position.x -= Math.sin(ry) * v * end; L.root.position.z -= Math.cos(ry) * v * end; const leap = act === 'leap';
        for (let u = 0; u < pre - 1e-6; u += 1 / 60) run(1 / 60); if (act) { L.play(act, +(k.side || 1)); for (let u = 0; u < t - 1e-6; u += 1 / 60) { L.root.position.y = leap ? 1.05 * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.08) / 0.60)))) : 0; run(1 / 60); } } if (k.y) { L.root.position.y = +k.y; L.animate(1e-4); } all.push(L);
      });
      g.Cam.update = () => { const c = g.camera, e = o.pitch * Math.PI / 180; c.position.copy(p0).addScaledVector(fw, o.dist * Math.cos(e)); c.position.y = o.y + o.dist * Math.sin(e); c.position.x += o.x; c.position.z += o.z; c.fov = o.fov; c.updateProjectionMatrix(); c.lookAt(p0.x + o.x, o.y, p0.z + o.z); };
    }, { o, specs });
    await G.step(0.1); await G.ev(() => { window.__G.UI.display.root.visible = false; }); await G.step(0.05); pics.push(await G.page.screenshot({ type: 'png' }));
  }
  if (pics.length === 1) fs.writeFileSync(out, pics[0]); // else: tiled by the page itself, so that no other tool is needed
  else { const b = await G.ev(async ({ p, w, h, cols }) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w * cols; c.height = h * Math.ceil(p.length / cols); for (let i = 0; i < p.length; i++) { const im = new Image(); im.src = 'data:image/png;base64,' + p[i]; await im.decode(); x.drawImage(im, i % cols * w, Math.floor(i / cols) * h, w, h); } return c.toDataURL('image/png').split(',')[1]; }, { p: pics.map((q) => q.toString('base64')), w: o0.w, h: o0.h, cols: Math.min(o0.cols, pics.length) }); fs.writeFileSync(out, Buffer.from(b, 'base64')); }
  G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('BEASTSHOT FAILED', e); process.exit(1); });
