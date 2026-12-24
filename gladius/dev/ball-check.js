// ball-check.js — the rules of Harpastum and the replay recorder, asserted in the running page (virtual time, nothing drawn).
//   node ball-check.js [minutes]        minutes = simulated play for the bounds test, default 30
//   node ball-check.js bots n sBlue sOrange human      bot-match table; human = bot | idle | chase | novice, skills 0..1 or "mm" for matchmaking
//   node ball-check.js rules | bounds minutes      one part of it
//   node ball-check.js view n w h      what a phone shows of the gate when you strike at it, and how calm the picture is: n matches, default 6 390 844
//   --file path                         another page than gladius/index.html
const H = require('./harness.js'), args = process.argv.slice(2), fi = args.indexOf('--file'), file = fi >= 0 ? args.splice(fi, 2)[1] : undefined;
const out = []; let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; out.push(pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  · ' + info : '')); };

// in the page: a scripted human (chases the ball and strikes it towards the far gate) and a frame runner
function inject() {
  const G = window.__G, In = G.Input, M = G.Match, V = window.__V, orig = { move: In.move, down: In.down, pressed: In.pressed }, mv = { x: 0, y: 0 }, T = (window.__T = { mode: 'chase', drv: { x: 0, y: 0, down: {}, pressed: {}, prev: {} }, f: 0 });
  T.on = () => { In.move = () => { mv.x = T.drv.x; mv.y = T.drv.y; return mv; }; In.down = (n) => !!T.drv.down[n]; In.pressed = (n) => !!T.drv.pressed[n]; };
  T.off = () => Object.assign(In, orig);
  // two people with the habits of a thumb: they see the ball late, steer in rough steps and strike in a rhythm (good: a little quicker, walks round the ball more often and holds a heavy blow now and then)
  const P = { thumb: { lag: 13, slop: 0.16, round: 0.5, read: 0.2, hv: 0.1 }, good: { lag: 9, slop: 0.09, round: 0.95, read: 0.45, hv: 0.35 } }, gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15; let buf = [], aimT, ang, mash, circ, circT, hv, till, run;
  T.reset = () => { buf = []; aimT = ang = mash = circT = hv = till = T.f = 0; circ = run = false; };
  T.thumb = (me, b, d) => {
    const K = P[T.mode], s = buf[Math.max(0, buf.length - 1 - K.lag)], sx = s[0] + s[3] * K.read, sz = s[2] + s[4] * K.read, qx = sx - me.pos.x, qz = sz - me.pos.z, q = Math.hypot(qx, qz) || 1;
    let gx = 30 - sx, gz = -sz * 0.8; const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl; const beh = (qx * gx + qz * gz) / q;
    if (T.f >= aimT) {
      aimT = T.f + 8; const n = gauss() * K.slop; if (T.f > circT) { circ = Math.random() < K.round; circT = T.f + 90; } let ux = qx / q, uz = qz / q;
      if (q < 6.5 && beh < 0.35 && circ) { const sd = qx * gz - qz * gx > 0 ? 1 : -1, tx = sx - gx * 2.6 + gz * sd * 2.4 - me.pos.x, tz = sz - gz * 2.6 - gx * sd * 2.4 - me.pos.z, l = Math.hypot(tx, tz) || 1; ux = tx / l; uz = tz / l; } else if (q < 3.6 && beh > 0.1) { ux = ux * 0.35 + gx; uz = uz * 0.35 + gz; }
      ang = Math.atan2(ux, uz) + n;
    }
    T.go(Math.sin(ang), Math.cos(ang)); d.boost = run = q > 9 && me.fury > (run ? 5 : 30);
    if (hv) { d.atk = T.f < hv; if (!d.atk) hv = 0; } else if (q < 3.3 && (beh > 0 || !circ) && s[1] < 3.6 && T.f > mash) { mash = T.f + 20 + Math.round(Math.random() * 10); d.atk = true; till = T.f + 4; if (Math.random() < K.hv) hv = T.f + 26; } if (T.f < till) d.atk = true;
  };
  T.go = (ux, uz) => { const fx = Math.sin(G.Cam.yaw), fz = Math.cos(G.Cam.yaw); T.drv.y = ux * fx + uz * fz; T.drv.x = ux * -fz + uz * fx; };
  T.think = () => {
    const me = M.me, d = {}, b = G.Harpastum.ball, f = T.f++; T.drv.x = T.drv.y = 0; if (P[T.mode]) { buf.push([b.x, b.y, b.z, b.vx, b.vz]); if (buf.length > 20) buf.shift(); }
    if (me && me.alive && (M.phase === 'play' || M.phase === 'ot')) {
      const qx = b.x + b.vx * 0.2 - me.pos.x, qz = b.z + b.vz * 0.2 - me.pos.z, q = Math.hypot(qx, qz) || 1;
      if (T.mode === 'run') { T.go(1, 0); d.boost = true; } else if (P[T.mode]) T.thumb(me, b, d); else if (T.mode === 'novice') { T.go(qx / q, qz / q); d.boost = q > 12 && me.fury > 25; d.atk = q < 3.6 && f % 26 < 4; }
      else if (T.mode === 'chase') {
        const bx = b.x + b.vx * 0.2, bz = b.z + b.vz * 0.2; let dx = 30 - bx, dz = -bz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const beh = (qx * dx + qz * dz) / q; let tx = bx - dx * 0.6, tz = bz - dz * 0.6;
        if (beh < 0.45 && q < 7) { const s = qx * dz - qz * dx > 0 ? 1 : -1; tx = bx - dx * 2.4 + dz * s * 2.6; tz = bz - dz * 2.4 - dx * s * 2.6; } // go round it first
        const ux = tx - me.pos.x, uz = tz - me.pos.z, u = Math.hypot(ux, uz) || 1; T.go(ux / u, uz / u); d.boost = q > 9 && me.fury > 15; d.atk = q < 3.1 && beh > 0.35 && b.y < 3 && f % 22 < 4;
      }
    }
    for (const k of ['atk', 'jump', 'block', 'boost']) T.drv.pressed[k] = d[k] && !T.drv.prev[k]; T.drv.prev = d; T.drv.down = d;
  };
  T.run = async (sec, src) => { const u = src ? new Function('G', 'M', 'h', 'return (' + src + ')') : null; T.on(); let i = 0; try { for (; i < sec * 60; i++) { T.think(); await V.step(1000 / 60, 'none'); if (u && u(G, M, G.Harpastum)) break; } } finally { T.off(); } return i / 60; };
  // put everybody out of the way and shoot at a gate from (x, z)
  T.shot = (team, x, z) => { const h = G.Harpastum, e = team ? -1 : 1; for (const g of M.glads) G.Sim.place(g, -e * 12, -14 + g.id * 5, 0); const s = M.glads.find((g) => g.team === team); h.put(x, z); G.Sim.place(s, x - e * 1.9, z, e * Math.PI / 2); h.shoot(s, 'heavy', 30, 0.5); return s.id; };
}
const start = async (o) => { const G = await H.open(Object.assign({ file, q: 0, w: 640, h: 360, quiet: true, seed: 5, save: { games: { harpastum: 9, standard: 9, duel: 9, doubles: 9 } } }, o)); if (o && o.calm) await G.page.emulateMedia({ reducedMotion: 'reduce' }); await G.boot(); await G.ev(inject); G.run = (sec, src) => G.ev(([a, b]) => window.__T.run(a, b), [sec, src || null]); G.mode = (m) => G.ev((m) => { window.__T.mode = m; }, m); return G; };
const errs = async (G, what) => { const e = await G.ev(() => window.__V.errors ? window.__V.errors.length : 0); const p = G.errors ? G.errors.length : 0; ok('no page errors: ' + what, !e && !p, G.errors && p ? String(G.errors[0]).slice(0, 200) : ''); };

async function rules() {
  let G = await start(); await G.match('harpastum', 'play'); const word = await G.ev(() => window.__G.HUD.E.ann.textContent.trim()); ok('the word at the kick-off', /^(play)+$/i.test(word), word.slice(0, 40)); ok('the quality tier in use is known', (await G.ev(() => window.__G.Game.quality)) === 0); await G.mode('idle');
  // ---- a goal counts once, belongs to the shooter, and is shown again
  await G.ev(() => window.__T.shot(0, 14, 2)); await G.run(4, "M.phase === 'goal'");
  let s = await G.ev(() => { const M = window.__G.Match; return { score: M.score.slice(), g: M.me.stats.goal, p: M.phase, pts: M.me.stats.score }; }); ok('a goal counts once', s.score.join() === '1,0' && s.g === 1 && s.p === 'goal', JSON.stringify(s));
  const snap = () => G.ev(() => { const G = window.__G, M = G.Match; return JSON.stringify(M.glads.map((g) => [g.rig.root.position.toArray(), g.rig.root.rotation.toArray().slice(0, 3), g.rig.root.visible, (g.rig.bones || []).map((b) => b.rotation.toArray().slice(0, 3))]).concat([M.lockOn, !!M.lockT, G.Harpastum.ball.x])); });
  s = await G.ev(() => { const G = window.__G, R = G.Replay, me = G.Match.me, v = me.pos.clone().set(9, 9, 9), p = R.at(R.now, me, v); return p ? Math.hypot(p.x - me.pos.x, p.z - me.pos.z) : 99; }); ok('the recorder knows where somebody stood', s < 1.5, s.toFixed(2) + ' m off');
  await G.run(4, 'M.t > 1.5'); let a, n = 0; do { a = await snap(); await G.run(1 / 60); } while (!(await G.ev(() => window.__G.Replay.on)) && n++ < 60); ok('the replay starts', n < 60);
  await G.ev(() => { window.__E = window.__G.Replay.stop; }); await G.run(0.6); const mid = await snap(); ok('the replay moves the bodies', mid !== a, 'HUD hidden ' + (await G.ev(() => document.body.classList.contains('replaying'))));
  // stop it the way pause does, but without the kick-off that follows, to compare the parked pose
  s = await G.ev(() => { const G = window.__G, R = G.Replay, sc = G.Match.score.join(); R.stop(true); return { on: R.on, view: !!G.Match.view, cls: document.body.classList.contains('replaying'), sc }; }); const b = await snap(); ok('a stopped replay puts everything back exactly', a === b && !s.on && !s.view && !s.cls && s.sc === '1,0');
  await G.run(4, "M.phase === 'count'"); ok('play restarts even if the replay was cut off', (await G.ev(() => window.__G.Match.phase)) === 'count'); await G.run(4, "M.phase === 'play'");
  // ---- tap skips
  await G.ev(() => window.__T.shot(1, -14, -2)); await G.run(4, "M.phase === 'goal'"); await G.run(4, 'G.Replay.on'); await G.run(0.6); await G.ev(() => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); await G.run(0.05);
  s = await G.ev(() => { const G = window.__G, M = G.Match; return { on: G.Replay.on, ph: M.phase, sc: M.score.join(), b: G.Harpastum.ball.x, up: M.glads.every((g) => Math.abs(g.rig.root.rotation.x) < 0.01 && Math.abs(g.rig.root.rotation.z) < 0.01) }; }); ok('a tap skips the replay and play goes on', !s.on && s.ph === 'count' && s.sc === '1,1' && s.b === 0 && s.up, JSON.stringify(s));
  // ---- so does a key
  await G.run(4, "M.phase === 'play'"); await G.ev(() => window.__T.shot(0, 14, 1)); await G.run(4, "M.phase === 'goal'"); await G.run(4, 'G.Replay.on'); await G.run(0.6); await G.ev(async () => { const k = (t) => dispatchEvent(new KeyboardEvent(t, { code: 'Space', bubbles: true })); k('keydown'); for (let i = 0; i < 3; i++) await window.__V.step(1000 / 60, 'none'); k('keyup'); }); // (without the scripted input, which would hide the key)
  s = await G.ev(() => ({ on: window.__G.Replay.on, ph: window.__G.Match.phase })); ok('a key skips it, too', !s.on && s.ph === 'count', JSON.stringify(s));
  // ---- the tab goes to the background in the middle of a replay
  await G.run(4, "M.phase === 'play'"); await G.ev(() => window.__T.shot(1, -14, 1)); await G.run(4, "M.phase === 'goal'"); await G.run(4, 'G.Replay.on'); await G.run(0.5); await G.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await G.run(0.2); s = await G.ev(() => ({ on: window.__G.Replay.on, p: window.__G.Match.paused })); await G.ev(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); window.__G.Match.resume(); }); await G.run(8, "M.phase === 'play'"); ok('a hidden tab during a replay pauses, and play goes on afterwards', !s.on && s.p && (await G.ev(() => window.__G.Match.phase)) === 'play', JSON.stringify(s));
  // ---- pause in the middle of a replay
  await G.run(4, "M.phase === 'play'"); await G.ev(() => window.__T.shot(0, 14, -2)); await G.run(4, "M.phase === 'goal'"); await G.run(4, 'G.Replay.on'); await G.run(0.5); await G.ev(() => window.__G.Match.pause()); s = await G.ev(() => ({ on: window.__G.Replay.on, p: window.__G.Match.paused, c: document.body.classList.contains('replaying') })); await G.ev(() => window.__G.Match.resume()); await G.run(8, "M.phase === 'play'"); ok('pausing ends the replay, resuming goes on', !s.on && s.p && !s.c && (await G.ev(() => window.__G.Match.phase)) === 'play');
  // ---- who boosted has his fury trail in the replay, too, and it is gone afterwards
  await G.run(4, "M.phase === 'play'"); await G.ev(() => { const G = window.__G, me = G.Match.me; me.cos = Object.assign({}, me.cos, { trail: 't_gold' }); me.fury = 100; G.Harpastum.put(0, 16); G.Sim.place(me, -10, -3, Math.PI / 2); }); await G.mode('run'); await G.run(0.6); await G.mode('idle'); await G.ev(() => window.__T.shot(0, 14, -1)); await G.run(4, "M.phase === 'goal'"); await G.run(4, 'G.Replay.on'); await G.run(0.45);
  const band = () => G.ev(() => window.__G.FX.meshes()[2].visible), b0 = await band(); await G.run(8, '!G.Replay.on'); await G.run(0.2); ok('a runner has his fury trail in the replay', b0 && !(await band())); await G.run(4, "M.phase === 'play'");
  // ---- fists do not score
  s = await G.ev(() => { const G = window.__G, M = G.Match, v = M.glads.find((g) => g.team === 1), sc = M.score.join(); G.Sim.ko(v, M.me, 'heavy'); return { sc, alive: v.alive, id: v.id }; }); await G.run(0.3); const sc2 = await G.ev(() => ({ sc: window.__G.Match.score.join(), ko: window.__G.Match.me.stats.ko })); ok('a KO does not score', !s.alive && s.sc === sc2.sc && sc2.ko >= 1, JSON.stringify(sc2)); await G.run(6, `M.glads.find((g) => g.id === ${s.id}).alive`); ok('the fallen comes back', await G.ev((id) => window.__G.Match.glads.find((g) => g.id === id).alive, s.id)); // (only he: the others go on fighting)
  // ---- leave in the middle of a replay, then start again
  await G.ev(() => window.__T.shot(0, 14, 2)); await G.run(4, "M.phase === 'goal'"); await G.run(4, 'G.Replay.on'); await G.run(0.4); await G.ev(() => window.__G.Match.toMenu()); await G.run(1); s = await G.ev(() => { const G = window.__G; return { on: G.Replay.on, view: !!G.Match.view, cls: document.body.classList.contains('replaying'), left: G.scene.children.filter((o) => o.name === 'harpastum').length, mouth: G.Arena.goalMouth }; }); ok('leaving during a replay is clean', !s.on && !s.view && !s.cls && !s.left && !s.mouth, JSON.stringify(s));
  // ---- level at 0:00: golden goal, and it ends the match
  await G.match('harpastum', 'play'); s = await G.ev(() => { const g = window.__G.scene.children.find((o) => o.name === 'harpastum'); return { n: g ? g.children.length : 0, mouth: window.__G.Arena.goalMouth }; }); ok('the second match has its field, gates and ball, too', s.n >= 7 && s.mouth, JSON.stringify(s)); await G.ev(() => { window.__G.Match.clock = 0.2; }); await G.run(12, "M.phase === 'ot'"); s = await G.ev(() => { const M = window.__G.Match; return { ph: M.phase, ot: M.ot, r: window.__G.Sim.respawns }; }); ok('level at full time goes to overtime, respawns on', s.ph === 'ot' && s.ot && s.r, JSON.stringify(s));
  await G.ev(() => window.__T.shot(1, -14, 0)); await G.run(4, "M.phase === 'goal'"); await G.run(12, "M.phase === 'end' || M.phase === 'celebrate' || M.phase === 'done'"); s = await G.ev(() => { const M = window.__G.Match; return { ph: M.phase, w: M.winner, sc: M.score.join() }; }); ok('the golden goal ends it', s.w === 1 && s.sc === '0,1', JSON.stringify(s));
  await G.run(30, "M.phase === 'done'"); await G.run(3); ok('results table shows the goals', await G.ev(() => /Goals/.test(document.querySelector('#resBoard').textContent)));
  // ---- rematch: same opponents, everything fresh, and nothing piles up on the GPU
  const names = await G.ev(() => window.__G.Match.glads.map((g) => g.name).join()); await G.ev(() => window.__G.Match.rematch()); await G.run(12, "M.phase === 'play'"); s = await G.ev(() => { const M = window.__G.Match; return { n: M.glads.map((g) => g.name).join(), sc: M.score.join(), m: M.mode, i: window.__G.renderer.info.memory }; }); ok('a rematch keeps the opponents and starts at nil', s.n === names && s.sc === '0,0' && s.m === 'harpastum'); const mem = [];
  for (let i = 0; i < 4; i++) { await G.match('harpastum', 'play'); await G.ev(() => window.__V.step(1000 / 60, 'all')); mem.push(await G.ev(() => { const i = window.__G.renderer.info.memory, K = window.__G.Rig, fit = [K.BODY, K.KIT].reduce((n, p) => n + (p && p.cache ? [...p.cache.values()].filter((e) => e.g._listeners && e.g._listeners.dispose && e.g._listeners.dispose.length).length : 0), 0); /* only what was really sent to the GPU */ return [i.geometries - fit, i.textures]; })); /* without the outfits: they are a shared store of forty at most */ } ok('nothing of ours piles up on the GPU', mem[3][0] <= mem[1][0] + 4 && mem[3][1] - mem[0][1] <= 27, JSON.stringify(mem)); /* (every rig leaves its small bone texture behind, in all modes: about 8 a match) */ await errs(G, 'rules'); await G.close();
  // ---- the last ball is played out; a goal in it counts
  G = await start({ seed: 9 }); await G.ev(() => { const S = window.__G.Prog.S; S.meta.daily.list = ['shot', 'goal', 'save'].map((k) => ({ k, t: k, n: 3, p: 0, xp: 100 })); }); await G.match('harpastum', 'play'); await G.mode('idle'); await G.ev(() => { window.__T.shot(0, 2, 1); window.__G.Match.clock = 0.25; }); await G.run(6, "M.phase !== 'play'"); s = await G.ev(() => ({ ph: window.__G.Match.phase, sc: window.__G.Match.score.join() })); await G.run(12, "M.phase === 'end' || M.phase === 'celebrate'"); ok('a shot in the air at 0:00 still counts and decides', s.ph === 'goal' && s.sc === '1,0' && (await G.ev(() => window.__G.Match.winner)) === 0, JSON.stringify(s));
  await G.run(30, "M.phase === 'done'"); await G.run(1); s = await G.ev(() => { const m = window.__G.Prog.S.meta; return { life: m.life.goal, day: m.daily.list.map((c) => c.k + c.p).join(), rec: m.rec.goal && m.rec.goal.v, kmh: m.rec.kmh && m.rec.kmh.v }; }); ok('a goal moves the contract, the lifetime feat and the records', s.life === 1 && /goal1/.test(s.day) && s.rec === 1 && s.kmh > 40 && s.kmh < 140, JSON.stringify(s)); await errs(G, 'last ball'); await G.close();
  // ---- replays switched off
  G = await start({ seed: 9, settings: { replays: false } }); await G.match('harpastum', 'play'); await G.mode('idle'); await G.ev(() => window.__T.shot(0, 14, 2)); await G.run(4, "M.phase === 'goal'"); const t = await G.run(6, "G.Replay.on || M.phase === 'count'"); ok('the setting turns replays off', !(await G.ev(() => window.__G.Replay.on)) && t < 4, 'restart after ' + t.toFixed(1) + ' s'); await G.close();
  // ---- reduced motion: no replays at all
  G = await start({ seed: 9, calm: true }); await G.match('harpastum', 'play'); await G.mode('idle'); await G.ev(() => window.__T.shot(0, 14, 2)); await G.run(4, "M.phase === 'goal'"); await G.run(6, "G.Replay.on || M.phase === 'count'"); s = await G.ev(() => ({ on: window.__G.Replay.on, en: window.__G.Replay.enabled, ph: window.__G.Match.phase })); ok('reduced motion skips replays by itself', !s.on && !s.en && s.ph === 'count', JSON.stringify(s)); await G.close();
  // ---- a save from before this mode
  G = await start({ fresh: true, seed: 9 }); await G.ev(() => { const K = 'gladius.save.v3', o = JSON.parse(localStorage.getItem(K) || '{}'); o.mmr = { duel: 700, doubles: 400, standard: 500 }; o.games = { duel: 12, doubles: 3, standard: 4 }; o.best = { duel: 720, doubles: 410, standard: 520 }; localStorage.setItem(K, JSON.stringify(o)); window.__G.Prog.load(); }); s = await G.ev(() => { const S = window.__G.Prog.S; return { m: S.mmr, g: S.games.harpastum, sk: window.__G.Prog.skillFor('harpastum') }; }); ok('an old save loads with a fresh rank for the mode', s.m.duel === 700 && s.m.harpastum === 250 && s.g === 0 && isFinite(s.sk), JSON.stringify(s)); await G.close();
}

// whole matches back to back with a scripted human; the ball must stay inside, finite and alive
async function bounds(minutes) {
  const G = await start({ seed: 77, settings: { replays: false } }); const T0 = Date.now(); let left = minutes, r = { out: 0, nan: 0, still: 0, dead: 0, y: 0, goals: 0, n: 0 };
  while (left > 0) {
    await G.match('harpastum', 'play'); await G.mode(r.n % 3 === 0 ? 'chase' : r.n % 3 === 1 ? 'novice' : 'idle');
    const c = await G.ev(async (sec) => {
      const G = window.__G, M = G.Match, h = G.Harpastum, b = h.ball, V = window.__V, T = window.__T, c = { out: 0, nan: 0, still: 0, dead: 0, y: 0, goals: 0, sec: 0 }; let st = 0, lx = 0, lz = 0, dt = 0; T.on(); M.noClock = true;
      for (let i = 0; i < sec * 60; i++) {
        T.think(); await V.step(1000 / 60, 'none'); if (M.phase !== 'play') { st = dt = 0; continue; } c.sec += 1 / 60;
        if (!isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz + b.q.x + b.q.w)) c.nan++; const k = Math.hypot(b.x / 30, b.z / 21); if ((k > 1.25 && Math.abs(b.x) < 27) || Math.abs(b.x) > 33 || b.y > 25 || b.y < 1.04) c.out++; c.y = Math.max(c.y, b.y);
        if (Math.hypot(b.vx, b.vy, b.vz) < 0.4) { st += 1 / 60; c.still = Math.max(c.still, st); } else st = 0; if (Math.hypot(b.x - lx, b.z - lz) > 2.5) { lx = b.x; lz = b.z; dt = 0; } else { dt += 1 / 60; c.dead = Math.max(c.dead, dt); }
      }
      T.off(); c.goals = M.score[0] + M.score[1]; return c;
    }, Math.min(300, left * 60)); left -= 5; r.n++; for (const k of ['out', 'nan', 'goals']) r[k] += c[k]; for (const k of ['still', 'dead', 'y']) r[k] = Math.max(r[k], c[k]); await G.ev(() => window.__G.Match.toMenu());
  }
  ok(`${minutes} minutes: ball in bounds, finite, never stuck`, !r.out && !r.nan && r.dead < 8, `goals ${r.goals} · longest within 2.5 m ${r.dead.toFixed(1)} s · longest at rest ${r.still.toFixed(1)} s · highest ${r.y.toFixed(1)} m · ${((Date.now() - T0) / 1000).toFixed(0)} s`); await errs(G, 'bounds'); await G.close();
}

// whole matches on a phone: is the far gate in the picture (or pointed at) when you strike at it, does the ball stay in the picture, is the picture calm, and do the pins keep off everything you touch or read?
async function view(n, w, h) {
  const G = await start({ seed: 31, w, h, touch: Math.min(w, h) < 600, dsf: 1, settings: { replays: false }, save: { level: 5, stats: { matches: 10, wins: 5 }, tut: { asked: 1, done: 1 }, mmr: { harpastum: 250 }, games: { harpastum: 6 } } }), S = { fr: 0, ball: 0, near: 0, gate: 0, sec: 0, turn: 0, rev: 0, cnt: 0, both: 0, pin: 0, on: 0, flash: 0 }, B = [], R = [], clash = {}, T0 = Date.now();
  for (let i = 0; i < n; i++) {
    const c = await G.ev(async (mode) => {
      const G = window.__G, M = G.Match, h = G.Harpastum, b = h.ball, V = window.__V, T = window.__T, C = G.Cam, D = 180 / Math.PI, v = G.camera.position.clone(), c = { fr: 0, ball: 0, near: 0, gate: 0, sec: 0, turn: 0, rev: 0, cnt: 0, both: 0, pin: 0, on: 0, flash: 0, B: [], R: [], clash: {} }; let live = true, t = 0, last = null, y = 0, hi = 0, lo = 0, way = 0, was = 0, from = 0;
      const see = (x, y, z) => { v.set(x, y, z).project(G.camera); return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; }, gate = () => [-4, 0, 4].some((z) => see(30, 2, z)), on = (e) => !!e && e.style.display === 'block', pin = () => document.querySelector('.offarrow.gate'), box = (e) => { const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width / 2, h: r.height / 2 } : null; };
      // the pin is a disc of 19 px with a tip 27 px from its middle; buttons, the stick and other pins are discs, too, the score and the bars are boxes
      const hits = (p, q, disc, r) => { const x = Math.abs(p.x - q.x), y = Math.abs(p.y - q.y); return disc ? Math.hypot(x, y) < r + disc - 1 : Math.hypot(Math.max(0, x - q.w), Math.max(0, y - q.h)) < r - 1; };
      const look = () => { const p = box(pin()); if (!p) return; const no = (k) => { c.clash[k] = (c.clash[k] || 0) + 1; c.clash[k + ' at'] = Math.round(p.x) + ' ' + Math.round(p.y); }; c.pin++; if (p.x < 26 || p.x > innerWidth - 26 || p.y < 26 || p.y > innerHeight - 26) no('edge'); const tch = document.getElementById('touch'); if (tch && !tch.hidden) for (const e of tch.querySelectorAll('.tbtn,#stickBase')) { const q = box(e); if (q && hits(p, q, q.w, 19)) no(e.dataset.b || 'stick'); }
        for (const k of ['scorebug', 'vitals', 'fury']) { const e = document.getElementById(k), q = e && !e.hidden && box(e); if (q && hits(p, q, 0, 19)) no(k); } for (const e of document.querySelectorAll('.offarrow')) if (!e.classList.contains('gate') && on(e)) { const q = box(e); if (hits(p, q, e.offsetWidth / 2, 19)) no(e.classList.contains('ball') ? "the ball's pin" : 'a foe\'s pin'); } };
      G.Bus.on('ballTouch', (e) => { if (live && e.g === M.me && (M.phase === 'play' || M.phase === 'ot') && /^(l[123]|heavy|air|flip)$/.test(e.kind)) c.B.push({ on: h.plan().goal === 1 - M.me.team, gate: gate(), pin: on(pin()), ball: see(b.x, b.y, b.z), kick: t < 3.2 && Math.hypot(b.x, b.z) < 2, now: true }); });
      T.mode = mode; T.reset(); T.on(); M.start('harpastum');
      for (let f = 0; f < 60 * 460 && !['end', 'celebrate', 'done'].includes(M.phase); f++) {
        T.think(); if (M.phase === 'intro' && M.t > 0.7) T.drv.pressed.jump = true; await V.step(1000 / 60, 'none'); G.camera.updateMatrixWorld(); for (const x of c.B) if (x.now) { x.now = false; x.gate = x.gate || gate(); x.pin = x.pin || on(pin()); } /* (the blow falls in the middle of a frame, the pin is set at its end: what counts is the finished picture) */ const me = M.me, act = M.phase === 'play' || M.phase === 'ot'; t = act ? t + 1 / 60 : 0; if (M.phase === 'count') { c.cnt++; if (gate() && see(b.x, b.y, b.z)) c.both++; } if (!act || !me.alive) { last = null; way = 0; continue; }
        c.fr++; if (see(b.x, b.y, b.z)) c.ball++; const g = gate(); if (Math.hypot(b.x - me.pos.x, b.z - me.pos.z) < 6) { c.near++; if (g) c.gate++; } const p = on(pin()) ? 1 : 0; if (p && !was) { c.on++; from = f; } if (was && !p && f - from < 15) c.flash++; was = p; if (p && f % 4 === 0) look();
        if (last != null) { let d = (C.viewYaw - last) * D; d = ((d + 540) % 360 + 360) % 360 - 180; c.R.push(Math.abs(d) * 60); c.turn += Math.abs(d); c.sec += 1 / 60; y += d; if (way >= 0) { hi = Math.max(hi, y); if (y < hi - 8) { if (way) c.rev++; way = -1; lo = y; } } if (way <= 0) { lo = Math.min(lo, y); if (y > lo + 8) { if (way) c.rev++; way = 1; hi = y; } } } else y = hi = lo = 0; last = C.viewYaw;
      }
      T.off(); live = false; c.score = M.score.join('-'); M.toMenu(); await V.step(400, 'none'); return c;
    }, i % 2 ? 'good' : 'thumb');
    for (const k in S) S[k] += c[k]; for (const k in c.clash) clash[k] = k.endsWith(' at') ? c.clash[k] : (clash[k] || 0) + c.clash[k]; B.push(...c.B); for (const r of c.R) R.push(r);
  }
  R.sort((a, b) => a - b); const on = B.filter((b) => b.on), sh = (l, f) => l.filter(f).length + '/' + l.length, pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(1) + ' %', q = (p) => R[Math.floor(p * (R.length - 1))].toFixed(0), hidden = on.filter((b) => !b.gate && !b.pin).length, tag = `${w}x${h}, ${n} matches: `;
  console.log(`     ${tag}gate in the picture at blows on target ${sh(on, (b) => b.gate)} (kick-offs ${sh(on.filter((b) => b.kick), (b) => b.gate)}, others ${sh(on.filter((b) => !b.kick), (b) => b.gate)}), at all blows ${sh(B, (b) => b.gate)} · while the ball is within 6 m ${pc(S.gate, S.near)} · ball and gate at the count ${pc(S.both, S.cnt)} · ball in the picture ${pc(S.ball, S.fr)}, at the blow ${sh(B, (b) => b.ball)}`);
  console.log(`     view turns ${(S.turn / S.sec).toFixed(1)} deg/s on average, p90 ${q(0.9)}, p99 ${q(0.99)}, largest ${q(1)}, ${(S.rev / S.sec * 60).toFixed(1)} swings a minute · the gate's pin comes up ${(S.on / S.sec * 60).toFixed(1)} times a minute, ${S.flash} of ${S.on} for less than a quarter of a second · ${((Date.now() - T0) / 1000).toFixed(0)} s`);
  ok(tag + 'every blow on target sees the gate or its pin', on.length > 5 && !hidden, `${on.length - hidden} of ${on.length}`); ok(tag + 'two of three see the gate itself', on.filter((b) => b.gate).length >= on.length * 2 / 3, sh(on, (b) => b.gate)); ok(tag + 'the ball stays in the picture', S.ball > S.fr * 0.95, pc(S.ball, S.fr)); ok(tag + 'the pin covers no button, stick, score or other pin', S.pin > 0 && !Object.keys(clash).length, `${S.pin} looks ${JSON.stringify(clash)}`);
  await errs(G, 'view ' + w + 'x' + h); await G.close();
}

// a table of bot matches: the human's slot is played by a bot brain, a policy, or nobody
async function bots(n, sb, so, human) {
  const mm = sb === 'mm', G = await start({ seed: 100 + n, settings: { replays: false } }), all = [];
  for (let i = 0; i < n; i++) all.push(await G.ev(async ([sb, so, human]) => {
    const G = window.__G, M = G.Match, V = window.__V, T = window.__T, c = { ko: 0 }, B = G.Bus; let on = true; B.on('ko', () => { if (on) c.ko++; }); M.start('harpastum'); const real = M.me, Brain = M.glads.find((g) => g.brain).brain.constructor, set = (g, s) => { g.skill = s; g.brain = new Brain(g); g.hb = null; };
    if (sb >= 0) for (const g of M.glads) if (g !== real) set(g, g.team ? so : sb);
    if (human === 'bot') { real.human = false; set(real, sb >= 0 ? sb : 0.12); M.me = Object.create(real, { inp: { value: Object.assign({}, real.inp), writable: true }, target: { value: null, writable: true } }); }
    T.mode = human === 'chase' || human === 'novice' ? human : 'idle'; T.on(); for (let f = 0; f < 60 * 420 && !['golden', 'end', 'ot', 'done'].includes(M.phase); f++) { T.think(); await V.step(1000 / 60, 'none'); if (M.phase === 'intro' && M.t > 0.7) { T.drv.pressed.jump = true; await V.step(1000 / 60, 'none'); T.drv.pressed.jump = false; } }
    T.off(); on = false; const sum = (k) => M.glads.reduce((a, g) => a + (g.stats[k] || 0), 0); Object.assign(c, { s: M.score.slice(), og: sum('og'), sh: sum('shot'), sv: sum('save'), as: sum('gas') }); if (human === 'bot') { M.me = real; real.human = true; } M.toMenu(); return c;
  }, [mm ? -1 : +sb, mm ? -1 : +so, human]));
  const a = (f) => (all.reduce((t, c) => t + f(c), 0) / n).toFixed(2); console.log(`${n} matches, blue ${sb} orange ${so}, human slot: ${human} · goals ${a((c) => c.s[0] + c.s[1])} (${a((c) => c.s[0])} : ${a((c) => c.s[1])}) · own ${a((c) => c.og)} · shots ${a((c) => c.sh)} · saves ${a((c) => c.sv)} · assists ${a((c) => c.as)} · KOs ${a((c) => c.ko)} · blue wins ${all.filter((c) => c.s[0] > c.s[1]).length}, orange ${all.filter((c) => c.s[0] < c.s[1]).length}, level ${all.filter((c) => c.s[0] === c.s[1]).length} · ${all.map((c) => c.s.join('-')).join(' ')}`); await G.close();
}

(async () => {
  const [cmd, ...r] = args; if (cmd === 'bots') return bots(+r[0] || 8, r[1] || '0.5', r[2] || '0.5', r[3] || 'bot');
  if (cmd === 'rules') await rules(); else if (cmd === 'view') await view(+r[0] || 6, +r[1] || 390, +r[2] || 844); else if (cmd === 'bounds') await bounds(+r[0] || 30); else { await rules(); await view(3, 390, 844); await bounds(+cmd || 30); } console.log(bad ? `BALL CHECK FAILED (${bad})` : `BALL CHECK OK (${out.length})`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
