// the lens of the last blow in every place of the arena: node last-blow.js <page> <w> <h> <touch 0|1> [champ 0|1] [only: comma list of numbers] [prefix for pictures]
const H = require('./harness.js'), { execFileSync } = require('child_process'), [page, w, h, touch, champ, only, pre] = process.argv.slice(2);
(async () => {
  const G = await H.open({ file: page, q: pre ? 1 : 0, w: +w, h: +h, touch: touch === '1', dsf: 1, quiet: true, seed: 5, feast: 'none', stubFonts: !pre, save: { level: 20, own: { c_red: 0, a_duelist: 0 }, equip: { armor: 'a_duelist', cape: 'c_red' }, stats: { matches: 9, wins: 4 }, tut: { asked: 1, done: 1 }, games: { duel: 9 } } }); await G.boot(); await G.match('duel', 'play');
  await G.ev((champ) => { const g = window.__G, M = g.Match, me = M.me, v = M.glads.find((x) => x !== me), T = THREE, A = new T.Vector3(); if (v.brain) v.brain.update = () => {}; if (champ) { const c = g.Cam.cine; g.Cam.cine = (a, b, at, o) => c(a, b, at, Object.assign({}, o, { lim: 225 })); }
    window.__rest = () => { for (const x of [me, v]) { x.inp.mx = x.inp.mz = 0; x.inp.atk = x.inp.jump = x.inp.boost = x.inp.block = false; } };
    // places: the angle on the oval, how the pair stands to the wall
    const L = []; for (const a of [0.35, 1.2, 2.0, 2.9, 4.1, 5.3]) for (const k of ['back', 'side', 'face']) L.push([a, k]); L.push([0, 'mid']); window.__L = L;
    window.__go = (i) => { const [a, k] = L[i], R = 2.0, ax = 32 - R, bz = 23 - R; let x = Math.cos(a) * ax, z = Math.sin(a) * bz; const nx = -Math.cos(a) / ax, nz = -Math.sin(a) / bz, l = Math.hypot(nx, nz) || 1, ix = nx / l, iz = nz / l; if (k === 'mid') { x = 0; z = 4; } const d = k === 'back' || k === 'mid' ? [ix, iz] : k === 'side' ? [-iz, ix] : [-ix, -iz]; if (k === 'face') { x += ix * 1.9; z += iz * 1.9; } window.__at = [x, z, d]; };
    window.__hold = () => { const [x, z, d] = window.__at; window.__rest(); g.Sim.place(me, x, z, Math.atan2(d[0], d[1])); g.Sim.place(v, x + d[0] * 1.9, z + d[1] * 1.9, Math.atan2(-d[0], -d[1])); me.hp = me.hpMax; v.hp = 1; v.invT = 0; me.fury = 60; M.lockT = v; M.score[0] = M.score[1] = 0; };
    window.__look = () => { const c = g.camera; c.updateMatrixWorld(); const pr = (p, y) => { A.set(p.x, p.y + y, p.z); const d = A.distanceTo(c.position); A.project(c); return [A.z < 1 ? A.x : 9, A.y, d]; }; return { on: M.final.on, W: pr(me.pos, 1.1), B: v.rig.koPos ? pr(v.rig.koPos, 0) : null, r: Math.hypot(c.position.x - me.pos.x, c.position.z - me.pos.z) }; };
  }, champ === '1');
  const n = await G.ev(() => window.__L.length), sum = {}; let bad = 0;
  for (let i = 0; i < n; i++) { if (only && !only.split(',').includes(String(i))) continue;
    for (let q = 0; q < 200; q++) { if (await G.ev(() => { const M = window.__G.Match, ok = M.phase === 'play' && M.glads.every((x) => x.alive) && !M.final.on; window.__ok = ok ? (window.__ok || 0) + 1 : 0; return window.__ok > 3; })) break; await G.step(0.1, 'none'); }
    const name = await G.ev((i) => { window.__go(i); return window.__L[i].join(' '); }, i); for (let q = 0; q < 20; q++) { await G.ev(() => window.__hold()); await G.step(1 / 60, 'none'); }
    await G.ev(() => { window.__hold(); window.__G.Sim.startAtk(window.__G.Match.me, 'heavy', 1); }); let on = false; for (let q = 0; q < 90 && !on; q++) { await G.step(1 / 60, 'none'); on = await G.ev(() => window.__G.Match.final.on); }
    if (!on) { console.log(i, name, 'no last blow'); continue; }
    const S = [], L = []; for (let q = 0; q < 130; q++) { const s = await G.ev(() => window.__look()); if (!s.on) break; if (q > 6) S.push(s); const draw = pre && q % 12 === 8; await G.step(1 / 60, draw ? 'last' : 'none'); if (draw && L.length < 9) { const f = `${pre}-${String(i).padStart(2, '0')}-${L.length}.png`; await G.shot(f); L.push(f); } }
    const out = (p, lim) => !p || Math.abs(p[0]) > lim || Math.abs(p[1]) > 0.86, pc = (f) => Math.round(100 * S.filter(f).length / Math.max(1, S.length)), near = Math.min(...S.map((s) => s.r)), r = { W: pc((s) => out(s.W, 0.98)), B: pc((s) => out(s.B, 0.98)), cape: pc((s) => s.r < 2.7), hid: pc((s) => s.B && s.W[2] < s.B[2] && Math.abs(s.W[0] - s.B[0]) * innerHalf(+w, +h) < 0.28 && Math.abs(s.W[1] - s.B[1]) < 0.3) };
    const ok = r.W < 25 && r.B < 25 && r.cape < 5 && r.hid < 66; if (!ok) bad++; console.log(String(i).padStart(2), name.padEnd(10), ok ? 'good' : 'BAD ', `winner out ${r.W}%  body out ${r.B}%  lens in his cape ${r.cape}%  body behind him ${r.hid}%  nearest ${near.toFixed(1)} m, frames ${S.length}`);
    if (pre && L.length) execFileSync(process.env.PYTHON || 'python3', [__dirname + '/sheet.py', `${pre}-${String(i).padStart(2, '0')}-film.png`, String(L.length), '270', ...L]);
  }
  console.log(`${w}x${h}${champ === '1' ? ' champion' : ''}: ${bad} bad, errors ${G.errors.length} ${G.errors[0] || ''}`); await G.close();
  function innerHalf(w, h) { return w / h; }
})().catch((e) => { console.log('FAILED', e.stack.slice(0, 600)); process.exit(1); });
