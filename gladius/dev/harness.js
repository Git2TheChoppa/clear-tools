// Headless test harness for Gladius (dev only: the game itself is just ../index.html).
//
// The page runs on VIRTUAL time: requestAnimationFrame, setTimeout, performance.now and Math.random are replaced before the game loads, so the
// real frame loop is stepped by hand, deterministically, and only the frames worth looking at are drawn (software WebGL needs about a second a frame).
//
//   const G = await require('./harness.js').open({ q: 1, w: 390, h: 760, touch: true });
//   await G.step(2.5);              // 2.5 game seconds through the real main loop, drawing only the last frame
//   await G.match('standard', 'play'); await G.play(6); await G.shot('/tmp/x.png'); await G.close();
//
// Needs playwright (PLAYWRIGHT env var or a resolvable module) and three.js r158 (THREE_MIN env var, or it is fetched once from npm into ~/.cache).
const fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');
function pw() { for (const p of [process.env.PLAYWRIGHT, 'playwright', '/opt/node-tools/node_modules/playwright'].filter(Boolean)) { try { return require(p); } catch (e) { /* next */ } } throw new Error('playwright not found: set PLAYWRIGHT'); }
function threeMin() {
  if (process.env.THREE_MIN) return process.env.THREE_MIN;
  const dir = path.join(os.homedir(), '.cache', 'gladius-dev'), f = path.join(dir, 'three.min.js');
  if (!fs.existsSync(f)) {
    fs.mkdirSync(dir, { recursive: true });
    execSync(`curl -sS -o three.tgz https://registry.npmjs.org/three/-/three-0.158.0.tgz && tar -xzf three.tgz package/build/three.min.js && mv package/build/three.min.js . && rm -r three.tgz package`, { cwd: dir, stdio: 'inherit' });
  }
  return f;
}
const GAME = process.env.GLADIUS || path.resolve(__dirname, '../index.html');

// ---- runs in the page before any of its scripts
function virtualTime(o) {
  const V = (window.__V = { now: 0, raf: [], timers: new Map(), id: 1, real: { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), st: setTimeout.bind(window) }, seen: new WeakMap(), draw: true, frames: 0, prof: {} });
  let s = o.seed >>> 0; if (o.seed) Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  if (o.wall) return; // real time
  window.requestAnimationFrame = (f) => { const id = V.id++; V.raf.push([id, f]); return id; };
  window.cancelAnimationFrame = (id) => { V.raf = V.raf.filter((r) => r[0] !== id); };
  const add = (f, ms, a, every) => { const id = V.id++; V.timers.set(id, { at: V.now + Math.max(every ? 1 : 0, +ms || 0), f, a, every: every ? Math.max(1, +ms || 1) : 0 }); return id; };
  window.setTimeout = (f, ms, ...a) => add(f, ms, a, false); window.setInterval = (f, ms, ...a) => add(f, ms, a, true);
  window.clearTimeout = window.clearInterval = (id) => { V.timers.delete(id); };
  Object.defineProperty(performance, 'now', { value: () => V.now, configurable: true });
  const due = () => { for (;;) { let k = null, b = null; for (const [id, t] of V.timers) if (t.at <= V.now && (!b || t.at < b.at)) { b = t; k = id; } if (!b) return; if (b.every) b.at += b.every; else V.timers.delete(k); if (typeof b.f === 'function') b.f(...b.a); } };
  // CSS animations and transitions follow virtual time too: they are paused when first seen and their clock is set by hand
  const anims = () => { let l; try { l = document.getAnimations(); } catch (e) { return; } for (const a of l) { let t0 = V.seen.get(a); if (t0 == null) { V.seen.set(a, (t0 = V.now)); try { a.pause(); } catch (e) { continue; } } try { const tm = a.effect && a.effect.getComputedTiming(), end = tm ? tm.endTime : Infinity, t = V.now - t0; if (t >= end) a.finish(); else a.currentTime = t; } catch (e) { /* detached */ } } };
  const hook = () => { // the game's renderer: draw nothing on skipped frames, but keep world matrices current and the black-frame probe happy
    const G = window.__G, R = G && G.renderer; if (!R || R.__hooked) return; R.__hooked = true; const gl = R.getContext(), rr = R.render.bind(R), rp = gl.readPixels.bind(gl);
    if (G.Shots) { const tk = G.Shots.tick; G.Shots.tick = () => { const d = V.draw; V.draw = true; try { tk(); } finally { V.draw = d; } }; } // item pictures are always really drawn
    if (G.Post && G.Post.rehearse) { const rh = G.Post.rehearse; G.Post.rehearse = () => { const d = V.draw; V.draw = true; try { rh(); } finally { V.draw = d; } }; } // and so is the frame that builds every shader
    R.render = (sc, cam) => { if (V.draw) return rr(sc, cam); if (sc === G.scene) { sc.updateMatrixWorld(); cam.updateMatrixWorld(); } };
    gl.readPixels = (...a) => { if (V.draw) return rp(...a); if (a[6]) a[6].fill(128); };
    const A = G.Arena, sp = A && A.setPreset; if (sp) A.setPreset = (...a) => { const d = V.draw; V.draw = true; try { return sp(...a); } finally { V.draw = d; } };   // light maps and reflections are baked on a preset change: never skip those
  };
  const F = 1000 / (o.fps || 60); // (fps: 30 is a phone in its low power mode, 120 a fast screen)
  V.step = async (ms, draw) => { // draw: 'last' (default) | 'all' | 'none'
    const n = Math.max(1, Math.round(ms / F));
    for (let i = 0; i < n; i++) {
      V.now += F; hook(); V.draw = draw === 'all' || (draw !== 'none' && i === n - 1); due();
      const q = V.raf; V.raf = []; for (const r of q) { r[1](V.now); } V.frames++;
      await null; if (i % 4 === 3 || i === n - 1) anims();
    }
    V.draw = true;
  };
}

// the page is served under a web address that never leaves the machine: opened from disk (file://), Chromium gives a heavy page an EMPTY localStorage on about one load in three, and every test of the career becomes a lottery
// the heights of a phone whose browser has bars that come and go: there 100vh (and lvh) is always the window without them, 100svh the one with them, and only dvh follows; here all four are the same. vh: [without, with], in px
const barred = (html, [big, small]) => html.split('\n').map((l) => (l.length > 2e4 && l.includes('base64') ? l : l.replace(/(?<![\w.#-])(\d*\.?\d+)([ls]?)vh\b/g, (m, n, k) => `calc(${n} * ${(k === 's' ? small : big) / 100}px)`))).join('\n');
const HOME = 'https://localhost/'; // (…/blank: an empty page of the same origin, to put something into the storage before the game sees it)

async function open(o = {}) {
  o = Object.assign({ q: 0, w: 1280, h: 720, touch: false, dsf: 0, seed: 7, save: null, file: GAME, gl: process.env.GLADIUS_GL || 'swiftshader', wall: false, fps: 60, settings: {}, fresh: false, stubFonts: true, quiet: false, feast: process.env.GLADIUS_FEAST || 'none' }, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)));
  const { chromium } = pw(), exe = fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
  const glArgs = o.gl === 'llvmpipe' ? ['--use-gl=angle', '--use-angle=gl-egl'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ executablePath: exe, env: Object.assign({}, process.env, o.gl === 'llvmpipe' ? { LIBGL_ALWAYS_SOFTWARE: '1', EGL_PLATFORM: 'surfaceless' } : {}), args: [...glArgs, '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'] });
  const ctx = await browser.newContext(Object.assign({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.dsf || (o.touch ? 2 : 1) }, o.reduced ? { reducedMotion: 'reduce' } : {}, o.touch ? { hasTouch: true, isMobile: true } : {}));
  const page = await ctx.newPage(), errors = [], logs = [];
  page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warning') logs.push(t + ': ' + m.text().slice(0, 400)); if (t === 'error' && /Shader Error|WebGLProgram/.test(m.text())) errors.push('shader: ' + m.text().replace(/\s+/g, ' ').slice(0, 900)); }); // (a shader that does not compile throws nothing: what it draws is simply gone)
  page.on('pageerror', (e) => errors.push(String((e && e.stack) || e).slice(0, 1200)));
  page.on('dialog', (d) => d.accept());
  const three = threeMin();
  await page.route('**/three@0.158.0/build/three.min.js', (r) => r.fulfill({ path: three, contentType: 'application/javascript' }));
  const game = o.vh ? { body: barred(fs.readFileSync(path.resolve(o.file), 'utf8'), o.vh) } : { path: path.resolve(o.file) };
  await page.route(HOME + '**', (r) => r.fulfill(r.request().url().split('?')[0] === HOME ? Object.assign({ contentType: 'text/html; charset=utf-8' }, game) : { body: '<!doctype html><title>blank</title>', contentType: 'text/html' }));
  if (o.stubFonts) { await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' })); await page.route('**/fonts.gstatic.com/**', (r) => r.fulfill({ body: '', contentType: 'font/woff2' })); }
  await page.addInitScript(virtualTime, { seed: o.seed, wall: o.wall, fps: o.fps });
  const save = Object.assign({}, o.save || {}); save.settings = Object.assign({ quality: o.q, dynRes: false, vol: { master: 0, music: 0, sfx: 0 } }, (o.save && o.save.settings) || {}, o.settings);
  if (!o.fresh) await page.addInitScript((sv) => { try { if (!localStorage.getItem('__seeded')) { localStorage.setItem('gladius.save.v3', JSON.stringify(sv)); localStorage.setItem('__seeded', '1'); } } catch (e) { /* storage refused */ } }, save);
  const G = {
    page, browser, errors, logs, o, ev: (f, a) => page.evaluate(f, a), js: (src) => page.evaluate(`(async () => (${src}))()`),
    async step(sec, draw = 'last') { if (o.wall) return page.waitForTimeout(sec * 1000); await page.evaluate(([ms, d]) => window.__V.step(ms, d), [sec * 1000, draw]); },
    async boot() {
      const t0 = Date.now(); await page.goto(HOME + (o.feast ? '?feast=' + o.feast : ''), { waitUntil: 'load', timeout: 120000 });
      const ready = () => page.evaluate(() => { const l = document.getElementById('loading'); return !l || l.classList.contains('gone') || (l.classList.contains('err') ? 'ERR ' + l.textContent : false); });
      for (let i = 0; i < 400; i++) { const r = await ready(); if (r === true) break; if (typeof r === 'string') throw new Error('boot failed: ' + r); if (o.wall) await page.waitForTimeout(100); else await page.evaluate(() => window.__V.step(50, 'none')); }
      if (!o.wall) await G.step(0.7, 'none'); if (!o.quiet) console.log('boot ms', Date.now() - t0); return G;
    },
    // start a mode and run until Match.phase is one of `phase`; the tutorial offer (first match of a fresh save) is declined
    // 'venatio' is the lion's bout of the Gauntlet, 'venatio1' the first meeting with him (out of the dark), 'venatio2' two of them; opt goes into the run that waits there ({ hp: 150, om: { bolt: 1 }, order: ['bolt'] })
    async match(mode, phase = 'play', opt) {
      await page.evaluate(([m, op]) => {
        const g = window.__G, T = g.Prog.S, v = /^venatio(\d?)$/.exec(m); T.tut = Object.assign(T.tut || {}, { asked: true }); if (!v) { g.Match.start(m, op); return; }
        if (g.Match.active) g.Match.toMenu(); const s = g.Gauntlet.sv(), n = v[1] === '2' ? 18 : 3, first = v[1] === '1'; s.runs = Math.max(s.runs, 2); s.told.hp = 1; s.told.lion = first ? 0 : 1;
        T.gaunt = Object.assign({}, s, { run: Object.assign({ v: 1, seed: 5, bout: n, st: 'bout', hp: 150, fury: 40, ko: 4, om: {}, order: [], rr: 1, vet: 1, b0: 9, lion: first ? 0 : n }, op) }); g.Gauntlet.start({ resume: true });
      }, [mode, opt]); return phase ? G.until(phase) : null;
    },
    async until(phase, max = 90) { const want = [].concat(phase); for (let t = 0; t < max; t += 0.25) { const p = await page.evaluate(() => window.__G.Match.phase); if (want.includes(p)) { await G.step(1 / 60); return p; } await G.step(0.25, 'none'); } throw new Error('phase never reached: ' + want + ' (now ' + (await page.evaluate(() => window.__G.Match.phase)) + ')'); },
    async uiUntil(name, max = 60) { for (let t = 0; t < max; t += 0.25) { if ((await page.evaluate(() => window.__G.UI.cur)) === name) { await G.step(1 / 60); return; } await G.step(0.25, 'none'); } throw new Error('screen never reached: ' + name); },
    // play `sec` seconds through the real input path with a scripted policy: fight | chase | idle | ace (dodges, slams, parries)
    async play(sec, policy = 'fight', draw = 'last') {
      return page.evaluate(async ([sec, policy, draw]) => {
        const G = window.__G, In = G.Input, M = G.Match, V = window.__V, drv = { x: 0, y: 0, down: {}, pressed: {}, prev: {} }, orig = { move: In.move, down: In.down, pressed: In.pressed }, mv = { x: 0, y: 0 };
        In.move = () => { mv.x = drv.x; mv.y = drv.y; return mv; }; In.down = (n) => !!drv.down[n]; In.pressed = (n) => !!drv.pressed[n];
        let f = 0; const N = Math.round(sec * 60);
        try {
          for (; f < N; f++) {
            const me = M.me, d = {}; drv.x = drv.y = 0;
            if (policy !== 'idle' && me && me.alive) {
              let e = null, bd = 1e9; for (const g of M.glads) if (g.team !== me.team && g.alive) { const q = Math.hypot(g.pos.x - me.pos.x, g.pos.z - me.pos.z); if (q < bd) { bd = q; e = g; } }
              if (e) {
                const dx = e.pos.x - me.pos.x, dz = e.pos.z - me.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, fx = Math.sin(G.Cam.yaw), fz = Math.cos(G.Cam.yaw), s = f % 150;
                drv.y = ux * fx + uz * fz; drv.x = ux * -fz + uz * fx; d.boost = l > 5;
                if (policy !== 'chase') { d.atk = l < 3.2 && ((s % 24) < 4 || (s > 96 && s < 126)); d.block = l < 4 && s >= 66 && s < 84; d.jump = (s >= 40 && s < 44) || (s >= 48 && s < 52); }
              }
            }
            for (const k of ['atk', 'jump', 'block', 'boost']) drv.pressed[k] = d[k] && !drv.prev[k]; drv.prev = d; drv.down = d;
            await V.step(1000 / 60, draw === 'all' || (draw === 'last' && f === N - 1) ? 'all' : 'none');
          }
        } finally { Object.assign(In, orig); }
        return G.dev ? G.dev.state() : { phase: M.phase, ui: G.UI.cur, score: M.score.slice(), clock: +M.clock.toFixed(1), me: M.me && { hp: Math.round(M.me.hp), fury: Math.round(M.me.fury), st: M.me.st, alive: M.me.alive, x: +M.me.pos.x.toFixed(1), y: +M.me.pos.y.toFixed(1), z: +M.me.pos.z.toFixed(1), stats: Object.assign({}, M.me.stats) } };
      }, [sec, policy, draw]);
    },
    async ui(name) { await page.evaluate((n) => window.__G.UI.show(n), name); await G.step(0.6); },
    async shot(file, opt) { await page.screenshot(Object.assign({ path: file }, opt || {})); if (!o.quiet) console.log('shot', file); return file; },
    // draw calls and triangles of one full frame, and the average JS milliseconds per frame (without GPU submission) over `n` frames
    async cost(n = 120) {
      return page.evaluate(async (n) => {
        const G = window.__G, R = G.renderer, V = window.__V; R.info.autoReset = false; R.info.reset(); await V.step(17, 'all'); const r = Object.assign({}, R.info.render); R.info.autoReset = true;
        const t0 = V.real.now(); await V.step((n * 1000) / 60, 'none'); const js = (V.real.now() - t0) / n;
        return { calls: r.calls, tris: r.triangles, points: r.points, programs: R.info.programs.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures, jsMsPerFrame: +js.toFixed(2) };
      }, n);
    },
    report() { console.log('page errors:', errors.length); for (const e of errors.slice(0, 6)) console.log('  ' + e.split('\n').slice(0, 4).join('\n    ')); const l = [...new Set(logs)]; console.log('console warnings/errors:', l.length); for (const x of l.slice(0, 8)) console.log('  ' + x); return errors.length; },
    async close() { const n = errors.length; await browser.close(); return n; },
  };
  return G;
}
module.exports = { open, GAME, HOME, threeMin, pw };
