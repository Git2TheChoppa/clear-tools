// End-to-end checks through the real input path: fingers, keys, a mouse, a gamepad (dev only).
//
//   node gladius/dev/e2e.js [part,part…] [--shots dir] [--verbose]        without a part: all of them, one after the other. `--list` names them.
//
// Every part opens its own browsers, so several can run side by side in separate processes. Prints PASS / FAIL lines with a piece of evidence and one summary line per
// part; exit code 1 on any failure or page error. State is read through window.__G, but things are only *done* through it to shorten waits (run the clock down, leave a
// rival one health): everything else is a tap, a key or a pad button, and every button that is pressed is first checked like a thumb would: is it there, is it large
// enough, is it clear of the notch, and does the press really land on it.
const { open } = require('./harness.js');
const ARG = process.argv.slice(2), flag = (k) => { const i = ARG.indexOf('--' + k); return i < 0 ? null : ARG[i + 1] && !ARG[i + 1].startsWith('--') ? ARG[i + 1] : true; };
const SHOTS = flag('shots') || process.env.E2E_SHOTS || '', VERBOSE = !!flag('verbose');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NOTCH = { portrait: [47, 0, 34, 0], landscape: [0, 47, 21, 47], none: [0, 0, 0, 0] }; // what an iPhone keeps for itself: top, right, bottom, left
const noise = (l) => /AudioContext encountered|The AudioContext was not allowed|Failed to load resource|GPU stall|GL Driver Message|WebGL: too many|swiftshader/i.test(l); // the headless machine has no sound card and no GPU

// ---------------------------------------------------------------- helpers that live in the page (window.__E)
function inPage() {
  if (window.__E) return; const E = (window.__E = {}), CS = (e) => getComputedStyle(e);
  E.safe = () => { const c = CS(document.documentElement); return ['--sat', '--sar', '--sab', '--sal'].map((k) => parseFloat(c.getPropertyValue(k)) || 0); };
  E.shown = (e) => { if (e.matches && e.matches('input[type=checkbox]')) e = e.closest('label') || e; if (e.checkVisibility && !e.checkVisibility()) return false; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let p = e; p && p !== document.documentElement; p = p.parentElement) { const c = CS(p); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < 0.05) return false; } return true; };
  // the part of a box that its scrolling or clipping ancestors leave visible
  E.clip = (e, r0) => { const r = r0 || e.getBoundingClientRect(), b = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const c = CS(p); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); if (c.overflowX !== 'visible') { b.l = Math.max(b.l, q.left); b.r = Math.min(b.r, q.right); } if (c.overflowY !== 'visible') { b.t = Math.max(b.t, q.top); b.b = Math.min(b.b, q.bottom); } } b.l = Math.max(b.l, 0); b.t = Math.max(b.t, 0); b.r = Math.min(b.r, innerWidth); b.b = Math.min(b.b, innerHeight); b.w = Math.max(0, b.r - b.l); b.h = Math.max(0, b.b - b.t); return b; };
  const label = (e) => (e.getAttribute('aria-label') || e.textContent || e.id || e.className || e.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 40);
  E.find = (sel, re) => Array.from(document.querySelectorAll(sel)).filter(E.shown).filter((e) => !re || new RegExp(re, 'i').test(label(e) + ' ' + e.textContent));
  const who = (e) => (e ? (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '')) : 'nothing');
  // one button, seen the way a finger meets it. A switch is pressed on its whole row (the label), so the row is what has to be large
  E.box = (sel, re, i = 0) => {
    const e = E.find(sel, re)[i]; if (!e) return null; const lab = e.matches('input[type=checkbox]') ? e.closest('label') || e : e, r = lab.getBoundingClientRect(), v = E.clip(lab), x = (v.l + v.r) / 2, y = (v.t + v.b) / 2, h = v.w > 0 && v.h > 0 ? document.elementFromPoint(x, y) : null, s = E.safe();
    return { x, y, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, vis: Math.round((100 * v.w * v.h) / (r.width * r.height)), hit: !!h && (h === lab || lab.contains(h) || h.contains(lab)), by: who(h), text: label(e), off: !!e.disabled,
      safe: v.l >= s[3] - 0.5 && v.r <= innerWidth - s[1] + 0.5 && v.t >= s[0] - 0.5 && v.b <= innerHeight - s[2] + 0.5, at: [r.left, r.top, r.right, r.bottom].map(Math.round) };
  };
  // brings an element of a long list into view (the scroll itself by finger is tested on its own)
  E.reveal = (sel, re, i = 0) => { let e = E.find(sel, re)[i]; if (e && e.matches('input[type=checkbox]')) e = e.closest('label') || e; if (e) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return !!e; };
  // every visible run of text as a rectangle, minus what scrolls or is cut away
  E.texts = (root) => {
    const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), rg = document.createRange(); let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim(), p = n.parentElement; if (!t || !p || /^(STYLE|SCRIPT|OPTION|TITLE)$/.test(p.tagName) || !E.shown(p)) continue; rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) { if (r.width < 2 || r.height < 4) continue; const c = E.clip(p, r), own = CS(p), q = p.getBoundingClientRect(); if (own.overflowX !== 'visible') { c.l = Math.max(c.l, q.left); c.r = Math.min(c.r, q.right); c.w = Math.max(0, c.r - c.l); } if (c.w < 2 || c.h < 4) continue; out.push({ e: p, t: t.slice(0, 32), l: c.l, t0: c.t, r: c.r, b: c.b, full: r.width * r.height, vis: c.w * c.h, x0: r.left, x1: r.right }); }
    }
    return out;
  };
  // what is wrong with a screen: text on text, text cut off without dots, buttons a thumb cannot hit
  E.audit = (sel, o = {}) => {
    const root = document.querySelector(sel); if (!root) return ['no ' + sel]; const bad = [], T = E.texts(root), W = innerWidth, s = E.safe(), min = o.min || 44;
    const layer = (e) => { for (let p = e; p && p !== root; p = p.parentElement) { const z = CS(p); if (z.position !== 'static' && z.zIndex !== 'auto' && +z.zIndex > 0) return p; } return null; };
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j]; if (a.e === b.e) continue; const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t0, b.t0); if (w < 3 || h < 3) continue;
      const k = (w * (h - 2)) / Math.min((a.r - a.l) * (a.b - a.t0), (b.r - b.l) * (b.b - b.t0)); if (k < 0.18 || layer(a.e) !== layer(b.e)) continue; bad.push(`text "${a.t}" lies on "${b.t}"`);
    }
    for (const a of T) { if (a.x0 < -1 || a.x1 > W + 1) { let sc = false; for (let p = a.e; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(CS(p).overflowX)) sc = true; if (!sc) bad.push(`text "${a.t}" runs off the screen`); } }
    for (const e of root.querySelectorAll('*')) { // cut without dots
      if (!e.childNodes.length || !Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.nodeValue.trim()) || !E.shown(e)) continue; const c = CS(e); if (c.overflowX === 'visible' || /auto|scroll/.test(c.overflowX)) continue; if (e.scrollWidth > e.clientWidth + 1 && c.textOverflow !== 'ellipsis' && e.clientWidth > 0) bad.push(`"${label(e)}" is cut (${e.scrollWidth} in ${e.clientWidth} px)`);
    }
    // a list a finger cannot move: a box inside it keeps the swipe for itself (overscroll-behavior), or something on the way forbids that direction (touch-action)
    if (document.body.classList.contains('touch')) for (const S of [root, ...root.querySelectorAll('*')]) { const c = CS(S); if (c.overflowX === 'visible' || !E.shown(S)) continue;
      for (const [ax, room, ov] of [['x', S.scrollWidth - S.clientWidth, c.overflowX], ['y', S.scrollHeight - S.clientHeight, c.overflowY]]) { if (room < 8 || !/auto|scroll/.test(ov)) continue; let stop = null, area = 0; const all = S.clientWidth * S.clientHeight;
        for (const n of S.querySelectorAll('*')) { if (n.matches('input,select') || !E.shown(n)) continue; const k = CS(n), ta = k.touchAction, sc = k.overflowX !== 'visible' && k.overflowX !== 'clip', own = ax === 'x' ? n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(k.overflowX) : n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(k.overflowY); if (own) continue; // (a box that scrolls itself may keep it)
          const no = !/auto|manipulation/.test(ta) && !ta.includes('pan-' + ax), keep = sc && (ax === 'x' ? k.overscrollBehaviorX : k.overscrollBehaviorY) !== 'auto'; if (!no && !keep) continue; const v = E.clip(n); area += v.w * v.h; if (!stop) stop = label(n) + (no ? ` (touch-action ${ta})` : ' (overscroll-behavior)'); }
        if (stop && area > all * 0.15) bad.push(`a swipe that starts on "${stop}" does not scroll ${who(S)} ${ax === 'x' ? 'sideways' : 'up or down'}`); } }
    if (o.buttons !== false) for (const e of root.querySelectorAll(o.sel || 'button, select, input, summary')) {
      if (!E.shown(e) || e.tabIndex < 0 && !o.all || e.disabled) continue; const lab = e.matches('input[type=checkbox]') ? e.closest('label') || e : e, r = lab.getBoundingClientRect(), v = E.clip(lab); if (v.w * v.h < r.width * r.height * 0.6) continue; // scrolled away
      const small = [Math.round(r.width), Math.round(r.height)]; if (r.height < min - 0.5 && !e.matches('input[type=range]') || r.width < min - 0.5) bad.push(`"${label(e)}" is only ${small.join('×')} px`);
      const h = document.elementFromPoint((v.l + v.r) / 2, (v.t + v.b) / 2); if (!(h && (h === lab || lab.contains(h) || h.contains(lab)))) bad.push(`"${label(e)}" is covered by ${who(h)}`);
      if (v.l < s[3] - 0.5 || v.r > W - s[1] + 0.5) bad.push(`"${label(e)}" reaches into the notch`);
    }
    return Array.from(new Set(bad));
  };
  // the match HUD as a list of what is there, without what comes and goes by itself (banners, tips, labels on the fighters)
  E.hud = () => {
    const h = document.getElementById('hud'), skip = /^(annon|hintson|boardon|slainon|on|screen)$/, see = (q) => { const e = document.querySelector(q); return !!e && E.shown(e); };
    return { hud: Array.from(h.classList).filter((c) => !skip.test(c)).sort().join(' '), body: Array.from(document.body.classList).filter((c) => !/^(portrait|landscape|touch|lefty)$/.test(c)).sort().join(' '),
      parts: ['#vitals', '#scorebug', '#sb0', '#sb1', '#sbA0', '#sbA1', '#sbClock', '#rounds', '#fury', '#favor', '#objective', '#radar', '.gt', '.gb', '.gom', '.gcine', '#ludus .ld-wrap', '#ludus .ld-yard', '#ludus .ld-offer', '.hb-arrow', '#rp', '#btnKeep', '#gPause'].filter(see).join(' '), slot: Array.from(document.querySelectorAll('#hudSlot > *')).filter(E.shown).map((e) => e.className || e.id).join(' ') };
  };
  // everything a match can leave behind in the page, as plain values. Taken on the title before the first match and after every way out: the two must be the same
  E.world = () => {
    const G = window.__G, M = G.Match, S = G.Sim, H = E.hud(); return { hud: H.hud.replace(/\bldc\b/, '').trim() /* (a layout mark the next match sets anew) */, body: H.body, parts: H.parts, slot: H.slot, rules: JSON.stringify([TUNE, ATK, STYLES]), match: `active ${!!M.active} paused ${!!M.paused} attract ${!!M.attract} view ${!!M.view} rules ${Object.keys(M.rules || {}).length} slow ${M.slowT > 0} final ${!!(M.final && (M.final.on || M.final.wait))}`,
      sim: `frozen ${!!S.frozen} play ${!!S.play} respawns ${!!S.respawns} bless ${!!S.blessOn} rules ${!!S.rules} glads ${S.glads.length} mods ${S.glads.filter((g) => g.mods).length} big ${S.glads.filter((g) => Math.abs(g.rig.root.scale.x - 1) > 0.01).length}`,
      extra: `mutator ${G.Mutators.cur ? G.Mutators.cur.id : '-'} decree ${!!G.Decree.on}/${!!G.Decree.enabled} replay ${!!G.Replay.on} run ${!!G.Gauntlet.L} lesson ${!!G.Tutorial.active}`, cam: `${G.Cam.mode} cine ${!!G.Cam.cine}`, arena: `${G.Arena.preset} mouth ${!!G.Arena.goalMouth}`, props: G.scene.children.filter((o) => o.visible && o.name).map((o) => o.name).join(' '),
      touch: String(document.getElementById('touch').hidden), pause: Array.from(document.querySelectorAll('#scr-pause .btn')).filter((b) => !b.hidden).map((b) => b.textContent.trim()).join(' · ') };
  };
  // what grows when something is made for every match and never thrown away
  E.stock = () => { const G = window.__G, m = G.renderer.info.memory; return { objects: G.scene.children.length, geometries: m.geometries, textures: m.textures, programs: G.renderer.info.programs.length, 'HUD nodes': document.querySelectorAll('#hud *').length, nodes: document.querySelectorAll('body *').length - document.querySelectorAll('.screen.menu *').length, timers: window.__V.timers.size }; };
  // is the running match in good order? numbers that are none, bodies outside the sand, a HUD that says something else than the simulation
  E.sane = () => {
    const G = window.__G, M = G.Match, bad = [], me = M.me, txt = (s) => { const e = document.querySelector(s); return e && E.shown(e) ? e.textContent.trim() : null; };
    for (const g of G.Sim.glads) { if (![g.pos.x, g.pos.y, g.pos.z, g.vel.x, g.vel.y, g.vel.z, g.hp, g.fury, g.yaw].every(Number.isFinite)) bad.push(g.name + ' has a number that is none'); else if (Math.hypot(g.pos.x / (ARENA.A + 1.5), g.pos.z / (ARENA.B + 1.5)) > 1 && !g.entering) bad.push(`${g.name} stands outside the sand (${g.pos.x.toFixed(1)}, ${g.pos.z.toFixed(1)})`); if (g.pos.y < -0.3 || g.pos.y > 30) bad.push(`${g.name} is at height ${g.pos.y.toFixed(1)}`); }
    if (!me) bad.push('no player'); else { const h = txt('#hpText'); if (h != null && Math.abs(+h - Math.ceil(Math.max(0, me.hp))) > 2) bad.push(`the bar says ${h}, the gladiator has ${me.hp.toFixed(0)}`); }
    for (const t of [0, 1]) { const x = txt('#sb' + t); if (x != null && M.score && +x !== (M.score[t] | 0)) bad.push(`score ${t} shows ${x}, is ${M.score[t]}`); }
    const c = txt('#sbClock'); if (c && /:/.test(c) && !M.noClock) { const [a, b] = c.split(':'); if (Math.abs(+a * 60 + +b - M.clock) > 2) bad.push(`the clock shows ${c}, is ${M.clock.toFixed(1)}`); }
    return bad;
  };
  E.at = () => { const G = window.__G, M = G.Match; return { ui: G.UI.cur, phase: M.phase, active: !!M.active, paused: !!M.paused, mode: M.mode, view: !!M.view, clock: M.clock, score: M.score ? M.score.slice() : null, attract: !!M.attract, dev: G.Input.device }; };
  E.me = () => { const m = window.__G.Match.me; return m && { x: m.pos.x, y: m.pos.y, z: m.pos.z, sp: Math.hypot(m.vel.x, m.vel.z), st: m.st, hp: m.hp, fury: m.fury, alive: m.alive, charge: m.charge || 0, boost: !!m.boosting, inp: { mx: m.inp.mx, mz: m.inp.mz, atk: !!m.inp.atk, block: !!m.inp.block, jump: !!m.inp.jump, boost: !!m.inp.boost }, atk: m.atk ? m.atk.kind : '', yaw: window.__G.Cam.yaw }; };
  // a fresh rival fight for the control checks: nobody hits back, nobody dies
  E.calm = (on) => { const G = window.__G, M = G.Match; for (const g of M.glads) if (g !== M.me) { if (on) { g.__br = g.brain; g.brain = null; for (const k in g.inp) if (typeof g.inp[k] === 'boolean') g.inp[k] = false; else if (typeof g.inp[k] === 'number') g.inp[k] = 0; } else if (g.__br) { g.brain = g.__br; g.__br = null; } } };
  E.log = []; const G = window.__G; if (G && G.Bus) for (const k of ['swing', 'hit', 'block', 'parry', 'jump', 'dodge', 'slam', 'ko', 'respawn', 'pad']) G.Bus.on(k, (e) => { E.log.push({ k, me: (e.g || e.a || e.by || e.v) === G.Match.me, kind: e.kind || '', dbl: !!e.double }); if (E.log.length > 200) E.log.shift(); });
}

// ---------------------------------------------------------------- one part: its counters, its browsers, its ways to press things
class Test {
  constructor(name) { this.name = name; this.n = 0; this.bad = 0; this.t0 = Date.now(); this.open_ = []; this.k = 0; }
  ok(name, pass, info = '') { this.n++; if (!pass) this.bad++; if (!pass || VERBOSE || this.loud !== false) console.log(`${pass ? 'PASS' : 'FAIL'} ${this.name}: ${name}${info !== '' && info != null ? '  · ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!pass; }
  note(...a) { console.log('     ' + this.name + ': ' + a.join(' ')); }
  // opens the game. safe: the notch to stand clear of; pad: a gamepad is plugged in ('throw': asking for it fails); boot: false leaves the page unopened
  async open(o = {}) {
    const G = await open(Object.assign({ q: 0, dsf: 1, quiet: true }, o)), P = new Player(this, G, o); this.open_.push(G);
    if (o.pad) await G.page.addInitScript((how) => { const b = () => ({ pressed: false, touched: false, value: 0 }); window.__pad = { connected: true, id: 'Test pad', index: 0, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, b) }; const f = how === 'throw' ? () => { window.__padAsked = (window.__padAsked || 0) + 1; throw new DOMException('blocked by the frame', 'SecurityError'); } : () => [window.__pad, null, null, null]; Object.defineProperty(Navigator.prototype, 'getGamepads', { value: f, configurable: true, writable: true }); }, o.pad);
    if (o.init) await G.page.addInitScript(o.init);
    if (o.boot !== false) await P.boot(); return P;
  }
  async end() { for (const G of this.open_) { const l = G.logs.filter((x) => x.startsWith('error') && !noise(x)); if (G.errors.length || l.length) this.ok('no errors in the page', false, (G.errors[0] || l[0]).split('\n').slice(0, 3).join(' | ').slice(0, 500)); try { await G.browser.close(); } catch (e) { /* already gone */ } } if (!this.crashed) { const e = this.open_.reduce((n, G) => n + G.errors.length, 0); if (!e) this.n++; }
    console.log(`---- ${this.name}: ${this.n - this.bad}/${this.n} passed${this.bad ? `, ${this.bad} FAILED` : ''}, ${((Date.now() - this.t0) / 1000).toFixed(0)} s`); }
}

class Player {
  constructor(T, G, o) { this.T = T; this.G = G; this.page = G.page; this.o = o; this.F = new Map(); this.w = G.o.w; this.h = G.o.h; }
  async boot() { await this.G.boot(); await this.ready(); }
  // after every page load: the helpers, and the notch a desktop browser does not have
  async ready() { await this.G.ev(inPage); await this.notch(this.o.safe); }
  // `how` makes the page load again (a setting that needs it, F5): wait until the game stands there once more. false: it never loaded
  async reloaded(how, wait = 15000) {
    const nav = this.page.waitForEvent('framenavigated', { timeout: wait }).then(() => true, () => false); await how(); if (!(await nav)) return false; await this.page.waitForLoadState('load'); this.c = null; this.F.clear();
    for (let i = 0; i < 400; i++) { const r = await this.ev(() => { const l = document.getElementById('loading'); return !l || l.classList.contains('gone'); }); if (r) break; await this.ev(() => window.__V.step(50, 'none')); } await this.step(0.7); await this.ready(); return true;
  }
  async notch(s) { if (!s) return; await this.G.ev((s) => { ['--sat', '--sar', '--sab', '--sal'].forEach((k, i) => document.documentElement.style.setProperty(k, s[i] + 'px')); dispatchEvent(new Event('resize')); }, s); await this.step(0.3); }
  ev(f, a) { return this.G.ev(f, a); }
  step(s, d = 'none') { return this.G.step(s, d); }
  at() { return this.ev(() => window.__E.at()); }
  me() { return this.ev(() => window.__E.me()); }
  ok(...a) { return this.T.ok(...a); }
  // lets the browser deliver what was just pressed: two real frames, on the real clock
  settle() { return this.ev(() => new Promise((r) => window.__V.real.raf(() => window.__V.real.raf(() => r())))); }
  async shot(name) { if (!SHOTS) return; await this.step(1 / 60, 'last'); await this.page.screenshot({ path: `${SHOTS}/${this.T.name}-${String(++this.T.k).padStart(2, '0')}-${name}.png` }); }
  async until(what, f, max = 30, a) { for (let t = 0; t < max; t += 0.2) { if (await this.ev(f, a)) return true; await this.step(0.2); } this.ok(what, false, 'never happened in ' + max + ' s; now ' + JSON.stringify(await this.at())); return false; }
  phase(p, max = 40) { return this.until('the match reaches ' + p, (p) => [].concat(p).includes(window.__G.Match.phase), max, p); }
  async ui(n, max = 20) { const r = await this.until('the ' + n + ' screen opens', (n) => window.__G.UI.cur === n && (n === 'hud' || !!document.querySelector(`#scr-${n}.on`)), max, n); await this.step(0.45); return r; }
  // looks a screen over: overlapping or cut text, buttons too small or covered
  async screen(name, sel, o = {}) { await this.shot(name); const b = await this.ev(([s, o]) => window.__E.audit(s, o), [sel, Object.assign({ min: this.o.touch ? 40 : 24 }, o)]), left = o.allow ? b.filter((x) => !o.allow.test(x)) : b; this.ok(name + ' looks right', !left.length, left.slice(0, 4).join(' | ')); return left; }
  // ---------- fingers
  async box(sel, o = {}) { return this.ev(([s, r, i]) => window.__E.box(s, r, i), [sel, o.re || '', o.i || 0]); }
  // checks a button and taps it. o: re (text), i (which one), min (px), name, wait (s after it)
  async tap(sel, o = {}) {
    let b = await this.box(sel, o); const nm = o.name || (b ? b.text : sel + (o.re ? ' /' + o.re + '/' : '')); if (!b) { this.ok('tap ' + nm, false, 'it is not on the screen'); return null; }
    if (b.vis < 99 || !b.safe) { await this.ev(([s, r, i]) => window.__E.reveal(s, r, i), [sel, o.re || '', o.i || 0]); b = await this.box(sel, o); }
    const min = o.min || 44, why = []; if (b.w < min - 0.5 || b.h < min - 0.5) why.push(`${b.w}×${b.h} px, wants ${min}`); if (!b.hit) why.push('covered by ' + b.by); if (!b.safe) why.push('outside the safe area ' + b.at); if (b.vis < 90) why.push(`only ${b.vis}% visible`); if (b.off) why.push('disabled');
    if (o.check !== false) this.ok('tap ' + nm, !why.length, why.length ? why.join(', ') : `${b.w}×${b.h}`);
    if (this.o.touch) await this.page.touchscreen.tap(b.x, b.y); else await this.page.mouse.click(b.x, b.y); if (o.raw) return b; /* (the page may be gone now) */ await this.settle(); await this.step(o.wait == null ? 0.5 : o.wait); return b;
  }
  async cdp() { return this.c || (this.c = await this.page.context().newCDPSession(this.page)); }
  async finger(type, id) { const c = await this.cdp(), p = this.F.get(id); await c.send('Input.dispatchTouchEvent', { type, touchPoints: [{ id, x: p.x, y: p.y, radiusX: 8, radiusY: 8, force: 1 }] }); await this.settle(); }
  async down(id, x, y) { this.F.set(id, { x, y }); await this.finger('touchStart', id); }
  async move(id, x, y, n = 3) { const p = this.F.get(id), x0 = p.x, y0 = p.y; for (let i = 1; i <= n; i++) { p.x = x0 + ((x - x0) * i) / n; p.y = y0 + ((y - y0) * i) / n; await this.finger('touchMove', id); } }
  async up(id) { await this.finger('touchEnd', id); this.F.delete(id); } // the others stay where they are
  // a swipe across a list, at reading speed; returns how far the boxes under the finger scrolled in its direction (all of them together; 0: nothing moved)
  async swipe(x, y, dx, dy) {
    await this.ev(([x, y]) => { window.__sc = []; for (let e = document.elementFromPoint(x, y); e; e = e.parentElement) window.__sc.push([e, e.scrollLeft, e.scrollTop]); }, [x, y]); await this.down(9, x, y); await this.move(9, x + dx, y + dy, 8); await this.up(9); await sleep(350);
    return this.ev((side) => Math.round(window.__sc.reduce((n, [e, l, t]) => n + (side ? e.scrollLeft - l : e.scrollTop - t), 0)), Math.abs(dx) > Math.abs(dy));
  }
  // the round buttons beside the fight: where they are, a tap on one, a finger that stays on one
  async btn(n) { const b = await this.box(`#touch [data-b=${n}]`); if (!b) this.ok('the ' + n + ' button is there', false); return b || { x: 0, y: 0 }; }
  async tapBtn(n, hold = 0.06, after = 0.1) { const b = await this.btn(n); await this.down(8, b.x, b.y); await this.step(hold); await this.up(8); await this.step(after); }
  // ---------- keys and mouse
  async key(code, hold = 0.05, after = 0.12) { await this.page.keyboard.down(code); await this.step(hold); await this.page.keyboard.up(code); await this.step(after); }
  async keysDown(...c) { for (const k of c) await this.page.keyboard.down(k); } async keysUp(...c) { for (const k of c) await this.page.keyboard.up(k); }
  focus() { return this.ev(() => { const e = document.activeElement; return e && e !== document.body ? { id: e.id, tag: e.tagName, cls: String(e.className), text: (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), go: e.dataset ? e.dataset.go || e.dataset.mode || e.dataset.id || e.dataset.t || e.dataset.g || '' : '' } : null; }); }
  // ---------- pad
  async pad(o) { await this.ev((o) => { const p = window.__pad; if (o.axes) o.axes.forEach((v, i) => { p.axes[i] = v; }); if (o.on != null) for (const i of [].concat(o.on)) p.buttons[i] = { pressed: true, touched: true, value: 1 }; if (o.off != null) for (const i of [].concat(o.off)) p.buttons[i] = { pressed: false, touched: false, value: 0 }; }, o); }
  async press(i, hold = 0.06, after = 0.15) { await this.pad({ on: i }); await this.step(hold); await this.pad({ off: i }); await this.step(after); }
  // ---------- the only places where time is bought with state
  async endMatch(win = true) { await this.ev((w) => { const M = window.__G.Match; if (M.RULES[M.mode] && M.mode === 'duel') { M.score[w ? 0 : 1] = M.target - 1; const v = w ? M.glads.find((g) => g.team === 1) : M.me; v.hp = 1; } else { M.score[w ? 0 : 1] += 3; M.clock = Math.min(M.clock, 0.2); } }, win); }
}

const PARTS = {};

// ---------------------------------------------------------------- 1, 2: a new player's first evening, with nothing but fingers
// what a control does is read from the gladiator, never from the button: `inp` is what the simulation was told
async function controlsByTouch(P, land) {
  const W = P.w, H = P.h, B = {}; await P.ev(() => { window.__E.calm(true); const M = window.__G.Match; M.lockOn = false; M.me.fury = 100; });
  const small = []; for (const n of ['atk', 'block', 'jump', 'boost', 'lock', 'taunt']) { const b = (B[n] = await P.btn(n)); if (b.w < 44 || b.h < 44 || !b.safe) small.push(`${n} ${b.w}×${b.h}${b.safe ? '' : ' outside the safe area'}`); }
  P.ok('six buttons a thumb can hit', !small.length, small.join(', ') || Object.entries(B).map(([k, b]) => k + ' ' + Math.round(b.w)).join(', '));
  const over = []; { const k = Object.entries(B); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = k[i][1], b = k[j][1], d = Math.hypot(a.x - b.x, a.y - b.y) - (a.w + b.w) / 2; if (d < 0) over.push(k[i][0] + ' and ' + k[j][0] + ' overlap by ' + Math.round(-d)); } } P.ok('no two buttons overlap', !over.length, over.join(', '));
  // one thumb runs, the other strikes; each lets go on its own
  const sx = W * 0.22, sy = H - Math.min(150, H * 0.3), m0 = await P.me(); await P.down(1, sx, sy); await P.move(1, sx + 40, sy - 34); await P.step(0.35); let m = await P.me(); const run = Math.hypot(m.x - m0.x, m.z - m0.z);
  P.ok('the stick runs', run > 0.8 && Math.hypot(m.inp.mx, m.inp.mz) > 0.7, `${run.toFixed(1)} m, tilt ${Math.hypot(m.inp.mx, m.inp.mz).toFixed(2)}`);
  await P.down(2, B.atk.x, B.atk.y); await P.step(0.05); m = await P.me(); P.ok('strike with the stick held', m.inp.atk && Math.hypot(m.inp.mx, m.inp.mz) > 0.7, m.inp);
  await P.up(2); await P.step(0.1); m = await P.me(); P.ok('letting go of Strike keeps the stick', !m.inp.atk && Math.hypot(m.inp.mx, m.inp.mz) > 0.7, m.inp);
  // the view is turned by a third finger while both thumbs are busy
  await P.step(0.6); await P.down(2, B.block.x, B.block.y); await P.step(0.1); const y0 = (await P.me()).yaw; await P.down(3, W * 0.6, H * 0.36); await P.move(3, W * 0.6 + 80, H * 0.36, 6); await P.step(0.3); m = await P.me();
  P.ok('a third finger looks around while stick and Block are held', Math.abs(m.yaw - y0) > 0.15 && m.inp.block && Math.hypot(m.inp.mx, m.inp.mz) > 0.5, `turned ${(m.yaw - y0).toFixed(2)} rad`); await P.up(3);
  await P.up(1); await P.step(0.1); m = await P.me(); P.ok('letting go of the stick keeps Block', m.inp.block && Math.hypot(m.inp.mx, m.inp.mz) < 0.05 && m.st === 'block', m.st); await P.up(2); await P.step(0.15); m = await P.me(); P.ok('Block ends with the finger', !m.inp.block && m.st !== 'block', m.st);
  // a thumb that rolls from one button onto its neighbour presses that one
  await P.down(2, B.block.x, B.block.y); await P.step(0.05); await P.move(2, B.boost.x, B.boost.y, 5); await P.step(0.1); m = await P.me(); P.ok('sliding from Block to Boost changes the button', m.inp.boost && !m.inp.block, m.inp); await P.up(2); await P.step(0.2);
  // jump, and jump again with a direction: a dodge
  const log = () => P.ev(() => window.__E.log.splice(0)); await P.step(0.4); await log(); await P.tapBtn('jump', 0.05, 0.12); m = await P.me(); P.ok('Jump leaves the ground', m.y > 0.2, m.y.toFixed(2)); await P.down(1, sx, sy); await P.move(1, sx + 46, sy, 2); await P.tapBtn('jump', 0.05, 0.1); let l = await log(); P.ok('Jump again with the stick held is a dodge', l.some((e) => e.k === 'dodge' && e.me), l.filter((e) => e.me).map((e) => e.k).join(' ')); await P.up(1); await P.step(1);
  // tap: a cut. Hold: the blade charges, the heavy blow comes when the finger lifts
  await log(); await P.tapBtn('atk', 0.05, 0.3); l = await log(); P.ok('a tap is a quick cut', l.some((e) => e.k === 'swing' && e.kind === 'l1'), l.filter((e) => e.me).map((e) => e.kind).join(' ')); await P.step(0.6);
  await P.down(2, B.atk.x, B.atk.y); await P.step(0.6); m = await P.me(); P.ok('holding Strike charges', m.st === 'charge' && m.charge > 0.3, `${m.st} ${m.charge.toFixed(2)}`); await P.shot('charge'); await P.up(2); await P.step(0.3); l = await log(); P.ok('letting go is a heavy blow', l.some((e) => e.k === 'swing' && e.kind === 'heavy'), l.filter((e) => e.me).map((e) => e.kind).join(' ')); await P.step(0.8);
  const lk = () => P.ev(() => !!window.__G.Match.lockOn), k0 = await lk(); await P.tapBtn('lock'); const k1 = await lk(); await P.down(2, B.lock.x, B.lock.y); await P.step(0.5); await P.up(2); await P.step(0.1); const k2 = await lk(); P.ok('Lock: a tap locks on, a hold lets go', !k0 && k1 && !k2, [k0, k1, k2].join(' ')); await P.tapBtn('lock');
  await P.down(2, B.boost.x, B.boost.y); await P.step(0.2); m = await P.me(); const f0 = m.fury; await P.step(0.3); m = await P.me(); P.ok('Boost burns fury', m.boost && m.fury < f0, `${f0.toFixed(0)} → ${m.fury.toFixed(0)}`); await P.up(2); await P.step(0.8);
  await P.tapBtn('taunt', 0.05, 0.2); const p = await P.ev(() => ({ st: window.__G.Match.me.st, t: window.__G.Sim.time - window.__G.Match.me.tauntT })); P.ok('Taunt salutes', p.t < 1, p.st); await P.step(1.5);
  // every finger up: nothing stays pressed
  m = await P.me(); P.ok('nothing stays pressed', !m.inp.atk && !m.inp.block && !m.inp.boost && !m.inp.jump && Math.hypot(m.inp.mx, m.inp.mz) < 0.02, m.inp); await P.ev(() => window.__E.calm(false));
}
// the last blow of a duel: the rival stands in front of the player with one health left, the player strikes
async function lastBlow(P, press) {
  await P.ev(() => { const G = window.__G, M = G.Match, me = M.me, v = M.glads.find((g) => g !== me); window.__E.calm(true); M.score[0] = M.target - 1; G.Sim.place(v, me.pos.x + Math.sin(me.yaw) * 1.7, me.pos.z + Math.cos(me.yaw) * 1.7, me.yaw + Math.PI); v.hp = 1; v.invT = 0; me.hp = me.hpMax || 150; M.lockT = v; }); await P.step(0.05);
  for (let i = 0; i < 6 && (await P.ev(() => window.__G.Match.phase)) === 'play'; i++) { await press(); await P.step(0.35); if (i === 2) await P.ev(() => { const M = window.__G.Match, me = M.me, v = M.glads.find((g) => g !== me); window.__G.Sim.place(v, me.pos.x + Math.sin(me.yaw) * 1.7, me.pos.z + Math.cos(me.yaw) * 1.7, me.yaw + Math.PI); }); }
  return P.phase(['end', 'celebrate', 'done'], 8);
}
async function firstEvening(T, o) {
  const land = o.w > o.h, P = await T.open({ w: o.w, h: o.h, touch: true, fresh: true, safe: land ? NOTCH.landscape : NOTCH.portrait });
  // ---- the title and its three quiet rooms
  await P.screen('title', '#scr-title'); P.ok('a new player starts at level 1 with nothing', await P.ev(() => { const S = window.__G.Prog.S; return S.level === 1 && !S.xp && !S.stats.matches && !S.pending.length; }));
  if (!land) { const c = await P.ev(() => { const r = document.querySelector('#scr-title .side').getBoundingClientRect(); return [r.left + r.width * 0.8, r.top + r.height * 0.4, r.width]; }), d = await P.swipe(c[0], c[1], -200, 0); P.ok('the cards under the menu can be swiped', d > 60, d + ' px'); await P.shot('title-swiped'); }
  await P.tap('#tMenu [data-go=career]'); await P.ui('career'); await P.screen('career-new', '#scr-career'); await P.tap('#scr-career [data-go=title]', { name: 'Back from Career' }); await P.ui('title');
  // ---- the playlist: a style to try, then the first duel
  await P.tap('#tMenu [data-go=play]'); await P.ui('play'); await P.screen('play', '#scr-play'); const lk = await P.box('#arms .arm.lk'); if (lk) { const st = await P.ev(() => window.__G.Prog.S.equip.style); await P.tap('#arms .arm.lk', { name: 'a locked style' }); const r = await P.ev(() => [window.__G.Prog.S.equip.style, document.querySelector('#arms p').textContent]); P.ok('a locked style says how to get it and is not worn', r[0] === st && /level|win/i.test(r[1]), r[1].slice(0, 90)); }
  { const r = await P.ev(() => { const q = document.querySelector('#modes').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height * 0.7]; }), d = await P.swipe(r[0], r[1], land ? -220 : 0, land ? 0 : -260); P.ok('the playlist scrolls under a finger', d > 80, d + ' px'); await P.shot('play-scrolled'); }
  await P.tap('#modes [data-mode=duel]', { name: 'Duel' }); await P.phase('intro'); await P.step(0.7);
  // ---- the offer of a lesson
  P.ok('the first match offers the lessons', await P.ev(() => window.__G.Tutorial.state().offer)); await P.screen('offer', '#hud', { all: true, sel: '[data-ld]' });
  if (o.lesson) {
    await P.tap('[data-ld=yes]', { name: 'Start the lessons' }); await P.until('the lesson starts', () => window.__G.Tutorial.active && window.__G.Match.phase === 'play', 12); await P.step(0.6); await P.screen('lesson', '#hud', { all: true, sel: '[data-ld]' });
    await P.tap('[data-ld=skip]', { name: 'Skip' }); P.ok('Skip goes on to the second lesson', (await P.ev(() => window.__G.Tutorial.state().i)) === 1); await P.tap('#pauseBtn', { name: 'pause' }); await P.ui('pause'); await P.screen('lesson-pause', '#scr-pause');
    await P.tap('[data-ludus=leave]', { name: 'Leave the Ludus' }); await P.ui('title'); await P.tap('#tMenu [data-go=play]'); await P.ui('play'); await P.tap('#modes [data-mode=duel]', { name: 'Duel' }); await P.phase('intro'); await P.step(0.7); P.ok('the offer is made only once', !(await P.ev(() => window.__G.Tutorial.state().offer)));
  } else { await P.tap('[data-ld=no]', { name: 'Not now' }); await P.step(0.3); P.ok('the offer goes away', !(await P.ev(() => window.__G.Tutorial.state().offer || window.__E.shown(document.querySelector('.ld-offer'))))); }
  await P.phase('play'); await P.step(1.2); await P.screen('fight', '#hud', { sel: '#pauseBtn' }); await controlsByTouch(P, land);
  // ---- pause, the settings from there, back into the same match
  const before = await P.at(); await P.tap('#pauseBtn', { name: 'pause' }); await P.ui('pause'); await P.screen('pause', '#scr-pause'); await P.step(1); P.ok('the clock stands still in the pause', Math.abs((await P.at()).clock - before.clock) < 0.6, `${before.clock.toFixed(1)} → ${(await P.at()).clock.toFixed(1)}`);
  await P.tap('#btnPauseSet'); await P.ui('settings'); await P.screen('settings-in-match', '#scr-settings'); await P.tap('#setBack', { name: 'Back from Settings' }); await P.ui('pause'); P.ok('Settings leads back to the pause', (await P.at()).ui === 'pause' && (await P.at()).active);
  await P.tap('#btnResume'); await P.step(1.6); { const a = await P.at(); P.ok('Resume goes on', a.ui === 'hud' && !a.paused && a.phase === 'play', a); }
  // ---- the last blow, the walk-off, the results
  await lastBlow(P, () => P.tapBtn('atk', 0.05, 0.05)); await P.phase('celebrate', 12); await P.step(1.2); await P.shot('celebrate'); if (await P.box('#skipBtn')) await P.tap('#skipBtn', { name: 'Skip' }); await P.until('the results open', () => ['results', 'reveal'].includes(window.__G.UI.cur), 12); await P.step(0.3);
  P.ok('the first win pays', await P.ev(() => { const S = window.__G.Prog.S; return S.stats.matches === 1 && S.stats.wins === 1 && (S.level > 1 || S.xp > 0); }), await P.ev(() => { const S = window.__G.Prog.S; return `level ${S.level}, ${S.xp} XP, ${S.pending.length} to open`; })); await P.screen('results', '#scr-results');
  // ---- spoils: they open by themselves after a moment, or by hand
  if ((await P.at()).ui === 'results' && (await P.box('#btnSpoils'))) await P.tap('#btnSpoils'); await crates(P);
  // ---- results: every button
  await P.ui('results'); await P.step(0.5); await P.shot('results-after-spoils'); await P.tap('#btnAgain', { name: 'Rematch' }); await P.phase(['intro', 'count', 'play'], 10); P.ok('Rematch starts the same mode', (await P.at()).mode === 'duel'); await P.phase('play'); await quit(P); await P.ui('results'); P.ok('a forfeit is called one', /forfeit/i.test(await P.ev(() => document.querySelector('#resTitle').textContent)));
  await P.step(3); if ((await P.at()).ui === 'reveal') await crates(P); await P.ui('results'); await P.tap('#btnNew', { name: 'New opponents' }); await P.phase('play'); await quit(P); await P.ui('results'); await P.step(3); if ((await P.at()).ui === 'reveal') await crates(P); await P.ui('results'); await P.tap('#btnMenu', { name: 'Main menu' }); await P.ui('title'); await P.screen('title-later', '#scr-title');
  P.ok('no HUD, no thumb buttons in the menu', await P.ev(() => document.getElementById('touch').hidden && !document.getElementById('hud').classList.contains('on')));
  if (await P.box('#tPend')) { await P.tap('#tPend', { name: 'pending rewards' }); await crates(P); await P.ui('title'); }
  await wardrobe(P); await P.tap('#scr-armory [data-go=title]', { name: 'Back from the Armory' }); await P.ui('title'); return P;
}
// gives up the running match through the pause menu
async function quit(P) { await P.tap('#pauseBtn', { name: 'pause' }); await P.ui('pause'); await P.tap('#btnForfeit', { name: 'Forfeit match' }); await P.until('the forfeit ends the match', () => window.__G.UI.cur !== 'pause' && window.__G.UI.cur !== 'hud', 12); await P.step(0.4); }
// opens everything that waits: the crate by a tap, then its buttons
async function crates(P) {
  await P.until('the crate comes', () => window.__G.UI.cur === 'reveal', 12); await P.step(0.4); let worn = false; for (let i = 0; i < 8 && (await P.at()).ui === 'reveal'; i++) {
    if (await P.ev(() => !document.querySelector('#rcard').classList.contains('on'))) { await P.tap('#crate', { name: 'the crate', min: 80, wait: 0.9 }); P.ok('a tap opens the crate', await P.ev(() => document.querySelector('#rcard').classList.contains('on'))); } if (!i) await P.screen('crate', '#scr-reveal');
    if (!worn && (await P.box('#btnEquip'))) { const id = await P.ev(() => document.querySelector('#rcard .ri').textContent); await P.tap('#btnEquip', { name: 'Equip ' + id }); worn = true; P.ok('Equip puts it on', await P.ev((n) => { const G = window.__G; return Object.values(G.Prog.S.equip).some((k) => G.Prog.BY[k] && n.includes(G.Prog.BY[k].name)); }, id), id); }
    if (await P.box('#btnOpenAll')) { await P.tap('#btnOpenAll', { name: 'Open all', wait: 1.4 }); await P.screen('crates-all', '#scr-reveal'); }
    const b = await P.box('#btnRevNext'); if (b && b.vis < 50) { P.ok('there is a way out of the spoils', false, `${b.text} lies at ${b.at} on a screen of ${P.w}×${P.h}`); await P.ev(() => document.querySelector('#btnRevNext').click()); await P.step(0.7); continue; } await P.tap('#btnRevNext', { name: 'Next / Continue', wait: 0.7 });
  }
}
// the armoury: one of everything, the face, and what the gladiator then wears
async function wardrobe(P) {
  await P.tap('#tMenu [data-go=armory]'); await P.ui('armory'); const eq = () => P.ev(() => Object.assign({}, window.__G.Prog.S.equip)); let first = true;
  for (const t of ['helmet', 'sword', 'style', 'armor', 'cape', 'trail']) {
    await P.tap(`#armTabs [data-t=${t}]`, { name: 'tab ' + t }); await P.step(0.4); if (first || t === 'style') await P.screen('armory-' + t, '#scr-armory'); first = false; const a = (await eq())[t], id = await P.ev((t) => { const G = window.__G, n = Array.from(document.querySelectorAll('#armGrid .item')).find((e) => !e.classList.contains('locked') && !e.classList.contains('eq')); return n ? n.dataset.id : null; }, t);
    if (!id) { P.T.note('only one ' + t + ' owned'); const lk = await P.box('#armGrid .item.locked'); if (lk) { await P.tap('#armGrid .item.locked', { name: 'a locked ' + t }); P.ok('a locked ' + t + ' is only shown', (await eq())[t] === a && /locked/i.test(await P.ev(() => document.querySelector('#armNote').textContent)), await P.ev(() => document.querySelector('#armNote').textContent.slice(0, 80))); } continue; }
    await P.tap(`#armGrid [data-id="${id}"]`, { name: t + ' ' + id }); P.ok('a tap wears the ' + t, (await eq())[t] === id && (await P.ev((id) => { const d = window.__G.display; return !d || JSON.stringify(d.cos || {}).includes(id) || JSON.stringify((d.fakeG || {}).cos || {}).includes(id); }, id)), id);
  }
  await P.tap('#armTabs [data-t=look]', { name: 'tab Face' }); await P.step(0.4); await P.screen('armory-face', '#scr-armory'); const look = () => P.ev(() => Object.assign({ helmet: window.__G.Prog.S.equip.helmet }, window.__G.Prog.S.look));
  for (const [k, v] of [['skin', 2], ['hair', 1], ['beard', 1]]) { const a = await look(), w = a[k] === v ? v - 1 : v; await P.tap(`#armGrid [data-k=${k}][data-v="${w}"]`, { name: `${k} ${w + 1}`, min: 40 }); const b = await look(); P.ok(`${k} changes`, b[k] === w && (await P.ev(([k, v]) => document.querySelector(`#armGrid [data-k=${k}][data-v="${v}"]`).getAttribute('aria-pressed') === 'true', [k, w])), `${a[k]} → ${b[k]}`); }
  if ((await look()).helmet === 'h_none') await P.tap('#armGrid [data-k=hat][data-v="1"]', { name: 'Helmet', min: 40 }); const h0 = (await look()).helmet; await P.tap('#armGrid [data-k=hat][data-v="0"]', { name: 'Bare head', min: 40 }); const h1 = (await look()).helmet; await P.shot('armory-bare'); await P.tap('#armGrid [data-k=hat][data-v="1"]', { name: 'Helmet', min: 40 }); const h2 = (await look()).helmet; P.ok('bare head and back to the same helmet', h1 === 'h_none' && h2 === h0, [h0, h1, h2].join(' → ')); await P.tap('#armGrid [data-k=hat][data-v="0"]', { name: 'Bare head', min: 40 });
}
// Settings: every control is used once and must change what it is named after. Fingers drag the sliders, tap the switches
async function settingsByTouch(P) {
  await P.tap('#tMenu [data-go=settings]'); await P.ui('settings'); await P.screen('settings', '#scr-settings'); const get = () => P.ev(() => { const g = window.__G.Game.settings; return JSON.parse(JSON.stringify(g)); }), path = (o, k) => k.split('.').reduce((a, b) => a && a[b], o);
  for (const [id, k] of [['sVm', 'vol.master'], ['sVmu', 'vol.music'], ['sVs', 'vol.sfx'], ['sSens', 'sens'], ['sBtn', 'btnScale'], ['sCam', 'camDist'], ['sShake', 'shake'], ['sHud', 'hudScale']]) {
    const a = path(await get(), k); await P.ev((id) => document.getElementById(id).scrollIntoView({ block: 'center' }), id); const r = await P.ev((id) => { const e = document.getElementById(id), q = e.getBoundingClientRect(), f = (e.value - e.min) / (e.max - e.min), h = document.elementFromPoint(q.left + 8 + (q.width - 16) * f, q.top + q.height / 2); return { x: q.left, y: q.top + q.height / 2, w: q.width, f, hit: h === e, row: e.closest('.srow').getBoundingClientRect().height }; }, id);
    const x0 = r.x + 9 + (r.w - 18) * r.f, x1 = r.x + r.w * (r.f > 0.5 ? 0.2 : 0.8); await P.down(1, x0, r.y); await P.move(1, x1, r.y, 6); await P.up(1); await P.step(0.1); const b = path(await get(), k), out = await P.ev((id) => document.getElementById(id + 'o').textContent, id); P.ok(`slider ${id} follows the finger`, b !== a && r.hit && r.row >= 40, `${k} ${a} → ${b}, shows ${out}`);
  }
  for (const [id, k] of [['sInv', 'invY'], ['sLock', 'lock'], ['sLefty', 'lefty'], ['sDyn', 'dynRes'], ['sRadar', 'radar'], ['sDmg', 'dmgNums'], ['sReplay', 'replays']]) { const on = () => P.ev((id) => document.getElementById(id).checked, id), a = await on(); await P.tap('#' + id, { name: 'switch ' + id, wait: 0.2 }); const b = await on(); P.ok(`switch ${id} turns over`, a !== b && path(await get(), k) === b, `${k} = ${path(await get(), k)}`); }
  P.ok('left-handed moves the buttons', await P.ev(() => document.body.classList.contains('lefty'))); await P.tap('#sLefty', { name: 'switch sLefty back', wait: 0.2 }); await P.shot('settings-end');
  await P.tap('#sReset', { name: 'Reset all progress' }); P.ok('Reset asks once more', await P.ev(() => /again/i.test(document.querySelector('#sReset').textContent)) && (await P.ev(() => window.__G.Prog.S.stats.matches > 0))); await P.shot('settings-reset'); await P.step(4.5); P.ok('and forgets the question', await P.ev(() => /all progress/i.test(document.querySelector('#sReset').textContent)));
  // the name, and the two that load the page again. What is set must still be there afterwards
  await P.tap('#sName', { name: 'the name field', min: 40 }); await P.page.keyboard.press('Control+A'); await P.page.keyboard.type('Maximus'); await P.page.keyboard.press('Enter'); await P.step(0.2); P.ok('a new name is taken', (await P.ev(() => window.__G.Prog.S.name)) === 'Maximus', await P.ev(() => window.__G.Prog.S.name)); await P.ev(() => document.activeElement.blur());
  const st = await P.ev(() => JSON.stringify(Object.assign({}, window.__G.Game.settings, { post: 0, autoQ: 0 }))), re = await P.reloaded(() => P.tap('#sPost', { name: 'switch sPost', raw: true })); P.ok('Bloom off loads the page again and is remembered, with everything else', re && (await P.ev(() => window.__G.Game.settings.post === false)) && (await P.ev(() => JSON.stringify(Object.assign({}, window.__G.Game.settings, { post: 0, autoQ: 0 })))) === st, await P.ev(() => JSON.stringify(window.__G.Game.settings)));
  await P.tap('#tMenu [data-go=settings]'); await P.ui('settings'); await P.tap('#setBack', { name: 'Back from Settings' }); await P.ui('title');
}
async function evening(T, w, h, lesson) { const P = await firstEvening(T, { w, h, lesson }); await settingsByTouch(P); await P.tap('#tMenu [data-go=career]'); await P.ui('career'); await P.screen('career', '#scr-career'); await P.tap('#scr-career [data-go=title]', { name: 'Back from Career' }); await P.ui('title'); }
PARTS['touch-portrait'] = (T) => evening(T, 390, 844, true);
PARTS['touch-landscape'] = (T) => evening(T, 844, 390, false);

// ---------------------------------------------------------------- 5: every mode is entered, played, paused, left and entered again, and nothing of it stays behind
const GROWN = { name: 'Tester', level: 12, xp: 40, tut: { asked: true, done: true }, games: { duel: 9, doubles: 9, standard: 9, harpastum: 9 }, own: { st_spear: 2, st_twin: 2, st_maul: 2, h_thraex: 2, s_spatha: 2, c_red: 2 }, gaunt: { v: 1, coins: 40, best: 4, runs: 3 } }; // somebody who has been here before: no offer, no placement ceremony
// the way in, always through the menu
async function enter(P, k) {
  if (['ludus', 'rivalDuel', 'gauntletT'].includes(k)) return P.tap(`#tMenu .mx[data-mx=${k.replace('T', '')}]`);
  await P.tap('#tMenu [data-go=play]'); await P.ui('play'); const [m, g] = k.split(':'); await P.tap(g ? `#modes [data-mode=${m}] [data-g=${g}]` : `#modes [data-mode=${m}]`, { name: 'the card ' + k, min: 40 });
}
// the pause button of whatever is on the screen: the fight, the three omens, the two gates
async function pause(P) { let s = null; for (let i = 0; i < 20 && !s; i++) { s = await P.ev(() => ['#pauseBtn', '#goX', '#gfX'].find((q) => window.__E.find(q).length)); if (!s) await P.step(0.2); } /* (a final blow hides the buttons for a second) */ if (!s) { P.ok('there is a pause button', false, JSON.stringify(await P.at())); return false; } await P.tap(s, { name: 'pause', min: 40 }); return P.ui('pause'); }
// out again: pause, give up (the lesson: leave; a run: end it), main menu
async function leave(P) {
  if ((await P.at()).ui !== 'pause' && (await P.at()).ui !== 'results') await pause(P); if ((await P.at()).ui === 'pause') { const l = await P.box('#scr-pause [data-ludus=leave]'); await P.tap(l ? '#scr-pause [data-ludus=leave]' : '#btnForfeit'); }
  await P.until('the way out leads to the results or the title', () => ['results', 'title', 'reveal'].includes(window.__G.UI.cur), 12); if ((await P.at()).ui === 'results') { await P.step(0.5); const m = (await P.box('#gMn')) ? '#gMn' : '#btnMenu'; await P.tap(m, { name: 'Main menu' }); } return P.ui('title');
}
const differs = (a, b) => Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => (k === 'rules' ? 'the rules of the fight are not what they were' : `${k}: ${a[k] || '-'} → ${b[k] || '-'}`));
async function modes(T, list, o) {
  const P = await T.open(Object.assign({ touch: true, save: GROWN }, o)), clean = await P.ev(() => window.__E.world()), seen = {};
  for (const k of list) {
    await enter(P, k); if (!(await P.phase('play'))) continue; await P.step(1); const h = (seen[k] = await P.ev(() => window.__E.hud())); T.note(k + ': ' + [h.hud, h.body, h.parts, h.slot].join(' | ')); await P.screen(k, '#hud', { sel: '#pauseBtn' });
    const a = await P.at(); await P.G.play(20, 'fight', 'none'); let b = await P.at(); const bad = await P.ev(() => window.__E.sane()); P.ok(`${k}: twenty seconds of play`, !bad.length && b.active && (a.clock === b.clock ? /training|gauntlet/.test(b.mode) : b.clock < a.clock), bad.join(', ') || `${b.phase} ${a.clock.toFixed(0)} → ${b.clock.toFixed(0)}, ${b.score.join(':')}`);
    if (b.ui !== 'hud' && b.ui !== 'omen' && b.ui !== 'fork') { T.note(k + ' ended by itself: ' + b.ui); await leave(P); continue; }
    if (await pause(P)) { await P.screen(k + '-pause', '#scr-pause'); const c0 = (await P.at()).clock; await P.step(2); b = await P.at(); P.ok(`${k}: the pause holds`, b.paused && b.clock === c0); await P.tap('#btnResume'); await P.step(1.8); b = await P.at(); P.ok(`${k}: Resume goes on`, !b.paused && b.active && b.ui !== 'pause', b); }
    await leave(P); const d = differs(clean, await P.ev(() => window.__E.world())); P.ok(`${k}: leaves nothing behind`, !d.length, d.join(' | '));
  }
  // a second time, the other way round: each mode now follows another one than before and must look as it did
  const s1 = await P.ev(() => window.__E.stock()); for (const k of list.slice().reverse()) {
    await enter(P, k); if (!(await P.phase('play'))) continue; await P.step(1); const h = await P.ev(() => window.__E.hud()), d = seen[k] ? differs(seen[k], h) : []; P.ok(`${k} once more: the same HUD`, !d.length, d.join(' | ')); await leave(P); const e = differs(clean, await P.ev(() => window.__E.world())); P.ok(`${k} once more: leaves nothing behind`, !e.length, e.join(' | '));
  }
  const s2 = await P.ev(() => window.__E.stock()), g = Object.keys(s1).filter((k) => s2[k] > s1[k] * 1.04 + 2); P.ok('a second round of matches takes no more room than the first', !g.length, Object.keys(s1).map((k) => `${k} ${s1[k]} → ${s2[k]}`).join(', '));
}
// ---- leaving in the middle of things: by the pause button where there is one, by switching to another app where there is none (the game pauses itself then)
async function away(P) { await P.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }); await P.step(0.1); await P.ev(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); return P.ui('pause'); }
const goal = (P, team) => P.ev((team) => { const G = window.__G, M = G.Match, h = G.Harpastum, e = team ? -1 : 1; for (const g of M.glads) G.Sim.place(g, -e * 12, -14 + g.id * 5, 0); const s = M.glads.find((g) => g.team === team); h.put(e * 14, 2); G.Sim.place(s, e * 14 - e * 1.9, 2, (e * Math.PI) / 2); h.shoot(s, 'heavy', 30, 0.5); }, team);
const MIDST = {
  'the countdown': ['duel', async (P) => { await P.phase('count'); await P.step(0.7); }],
  'the name cards': ['standard', async (P) => { await P.phase('intro'); await P.step(1.2); }, away],
  'a round won': ['duel', async (P) => { await P.phase('play'); await P.ev(() => { const M = window.__G.Match, v = M.glads.find((g) => g !== M.me); window.__G.Sim.ko(v, M.me, 'heavy'); }); await P.until('the final blow is shown', () => window.__G.Match.final.on, 2); await P.step(0.2); }, away],
  'a respawn': ['standard', async (P) => { await P.phase('play'); await P.step(0.5); await P.ev(() => { const M = window.__G.Match; window.__G.Sim.ko(M.me, M.glads.find((g) => g.team === 1), 'hit'); }); await P.step(1.2); P.ok('the respawn count is shown', !!(await P.box('#respawn'))); }],
  'a decree': ['standard', async (P) => { await P.phase('play'); await P.step(0.5); await P.ev(() => { window.__G.Decree.next = 0.1; }); await P.until('the decree is called', () => window.__G.Decree.on, 4); await P.step(1.5); }],
  'the call for overtime': ['doubles', async (P) => { await P.phase('play'); await P.ev(() => { window.__G.Match.clock = 0.2; }); await P.phase('otc', 5); await P.step(0.4); }],
  'overtime': ['doubles', async (P) => { await P.phase('play'); await P.ev(() => { window.__G.Match.clock = 0.2; }); await P.phase('ot', 15); await P.step(1); }],
  'a goal': ['harpastum', async (P) => { await P.phase('play'); await P.step(0.3); await goal(P, 0); await P.phase('goal', 6); await P.step(0.5); }],
  'a replay': ['harpastum', async (P) => { await P.phase('play'); await P.step(0.3); await goal(P, 0); await P.until('the replay runs', () => window.__G.Replay.on, 8); await P.step(0.7); }, away],
  'the choice of an omen': ['gauntlet:main', async (P) => { await P.until('the first bout begins', () => !!window.__G.Gauntlet.B && window.__G.Match.phase === 'play', 20); for (let i = 0; i < 20 && !(await P.ev(() => !!window.__G.Gauntlet.V)); i++) { await P.ev(() => { const A = window.__G.Gauntlet; A.P.invT = 1; for (const g of A.BODY) if (g.used && g.alive && g.foe && !g.entering) window.__G.Sim.ko(g, A.P, 'hit'); }); await P.step(0.5); } await P.ui('omen'); await P.step(0.4); }],
  'the entrance of a champion': ['gauntlet:main', async (P) => { await P.until('the champion walks in', () => window.__G.Gauntlet.L && window.__G.Gauntlet.L.st === 'scene', 20); await P.step(1.2); }, away, { bout: 5, st: 'bout' }],
  'the choice of a gate': ['gauntlet:main', async (P) => { await P.ui('fork'); await P.step(0.5); }, null, { bout: 4, st: 'fork' }],
};
async function midst(T, list) {
  const P = await T.open({ w: 844, h: 390, touch: true, safe: NOTCH.landscape, save: GROWN }), clean = await P.ev(() => window.__E.world()); await enter(P, 'duel'); await P.phase('play'); await P.step(1); const duel = await P.ev(() => window.__E.hud()); await leave(P);
  for (const k of list) {
    const [m, there, out, run] = MIDST[k]; if (run) await P.ev((r) => { const A = window.__G.Gauntlet; A.sv().run = Object.assign({ v: 1, seed: 5, daily: 0, rule: '', hp: 150, fury: 40, coins: 9, cf: 0, time: 60, ko: 6, dmg: 40, champ: 0, demo: 0, om: { bolt: 1 }, order: ['bolt'], rr: 1, wind: 1, pity: 0, gate: -1, off: 0, min: 0, free: false, first: 0, debt: null, dealt: {} }, r); }, run); else await P.ev(() => { window.__G.Gauntlet.sv().run = null; });
    await enter(P, m); await there(P); await P.shot(k.replace(/ /g, '-')); if (!(out ? await out(P) : await pause(P))) { P.ok(`out of ${k}`, false, 'no pause menu'); continue; } await P.screen(k.replace(/ /g, '-') + '-pause', '#scr-pause'); await leave(P); let d = differs(clean, await P.ev(() => window.__E.world())); P.ok(`left in the middle of ${k}: the menu is as it was`, !d.length, d.join(' | '));
    await enter(P, 'duel'); await P.phase('play'); await P.step(1); d = differs(duel, await P.ev(() => window.__E.hud())).concat(await P.ev(() => window.__E.sane())); const a = await P.at(); await P.step(1.5); const b = await P.at(); P.ok(`and the next duel is a normal duel`, !d.length && b.clock < a.clock, d.join(' | ')); await leave(P);
  }
}
PARTS['modes-leave1'] = (T) => midst(T, Object.keys(MIDST).slice(0, 7));
PARTS['modes-leave2'] = (T) => midst(T, Object.keys(MIDST).slice(7));
PARTS['modes-fight'] = (T) => modes(T, ['duel', 'spectacle', 'standard', 'training', 'doubles'], { w: 390, h: 844, safe: NOTCH.portrait });
PARTS['modes-other'] = (T) => modes(T, ['harpastum', 'gauntlet:main', 'rivalDuel', 'gauntlet:day', 'ludus'], { w: 844, h: 390, safe: NOTCH.landscape });

module.exports = { Test, Player, PARTS, inPage, NOTCH, sleep };
if (require.main === module) (async () => {
  if (flag('list')) { console.log(Object.keys(PARTS).join('\n')); return; }
  const want = ARG.filter((a, i) => !a.startsWith('--') && !['--shots'].includes(ARG[i - 1])).join(',').split(',').filter(Boolean), list = want.length ? want : Object.keys(PARTS); let bad = 0;
  for (const n of list.flatMap((n) => (PARTS[n] ? [n] : Object.keys(PARTS).filter((k) => k.startsWith(n + '-')).concat(Object.keys(PARTS).some((k) => k.startsWith(n + '-')) ? [] : [n])))) { if (!PARTS[n]) { console.log('no part called ' + n + '. There are: ' + Object.keys(PARTS).join(', ')); bad++; continue; } const T = new Test(n); try { await PARTS[n](T); } catch (e) { T.crashed = true; T.ok('runs to its end', false, String((e && e.stack) || e).split('\n').slice(0, 4).join(' | ')); } await T.end(); bad += T.bad; }
  process.exit(bad ? 1 : 0);
})();
