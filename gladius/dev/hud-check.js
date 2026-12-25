// hud-check.js [--file path] [--shots dir] [--only 390x844] [--stage slain] [--fonts dir] — fills the HUD with the longest content it can get (14-letter names, three-digit numbers,
// overtime, every line at once) at several screen sizes and measures it. It fails when two visible parts overlap, when something runs off the screen or under a notch,
// when a text is cut short, or when a text is too faint for bright sand. Then it opens a lesson and the training yard and looks at their cards. New elements inside #hud or #wui are picked up by themselves.
// Without --fonts (a folder with fonts.css and its .woff2 files) the page falls back to a system face, which is about a third wider than the real one: the worst case.
const H = require('./harness.js'), fs = require('fs'), arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined);
const SIZES = [ // name, touch, safe areas [top, right, bottom, left], HUD size
  { n: '360x640', touch: true }, { n: '390x844', touch: true, safe: [47, 0, 34, 0] }, { n: '844x390', touch: true, safe: [0, 47, 21, 47] }, { n: '667x375', touch: true }, { n: '390x844', touch: true, hs: 1.3, lefty: true, tag: 'big, left-handed' }, { n: '768x1024', touch: true },
  { n: '1280x720', touch: false }, { n: '1280x720', touch: false, hs: 1.3, tag: 'HUD 130 %' }, { n: '1920x1080', touch: false },
];

// ---- runs in the page
function install() {
  const G = window.__G, M = G.Match, HUD = G.HUD, V = window.__V, N = ['Maximus Varius', 'Commodus Magnus', 'Wolfgangus XIV', 'Hammurabi Maxi', 'Gwendoline Woe', 'Mummius Magnum'].map((s) => s.slice(0, 14));
  const q = (s) => document.querySelector(s), X = (window.HC = { names: N });
  const cam = () => G.Cam, fwd = (d, s) => { const y = cam().yaw, me = M.me.pos; return [me.x + Math.sin(y) * d - Math.cos(y) * s, me.z + Math.cos(y) * d + Math.sin(y) * s]; }; // d metres ahead of the player, s to the right on the screen
  const orig = { update: M.update, phase: null }, st = { clock: [599, true], me: true, fn: null }; X.st = st;
  X.freeze = () => { M.update = (dt) => { HUD.clock(...st.clock); if (st.me) HUD.vitals(M.me, true); if (st.fn) st.fn(); HUD.update(dt, M.glads, M.me, M.lockT, true); }; };
  X.thaw = () => { M.update = orig.update; };
  const foes = () => M.glads.filter((g) => g.team !== M.me.team), mates = () => M.glads.filter((g) => g.team === M.me.team && g !== M.me);
  X.reset = () => {
    document.body.classList.remove('cine'); HUD.scoreboard(false, M.glads); HUD.show(false); HUD.show(true); G.Sim.time += 9; M.phase = 'play'; st.clock = [599, true]; st.fn = null; q('#hud').classList.remove('cel'); const sk = q('#skipBtn'); if (sk) sk.hidden = true; if (window.HC.touch) q('#touch').hidden = false;
    M.glads.forEach((g, i) => { g.name = N[i % N.length]; g.hp = 104; g.fury = 100; g.alive = true; g.st = 'idle'; g.ss = false; g.riposteT = 0; g.vel.set(0, 0, 0); g.bounty = i % 2 === 1; }); const f = foes(), m = mates(), put = (g, d, s) => { if (g) { const p = fwd(d, s); g.pos.set(p[0], 0, p[1]); } };
    M.lockT = f[0]; put(f[0], 2.6, 0.4); put(f[1], 4.2, 0.9); put(f[2], -5, 1); put(m[0], 5, -1.2); put(m[1], 7, -0.2); if (m[0]) m[0].hp = 40;
    HUD.score(100, 128); HUD.sub('SUDDEN DEATH');
  };
  // everything that can stand on the screen in the same moment of a team fight
  X.busy = () => {
    const f = foes(), m = mates(); HUD.favor({ tier: 5, frac: 1, up: true, want: 'a TAUNT over a fresh KO', wantFrac: 0.8 }); HUD.objective({ text: "EMPEROR'S DECREE", sub: 'Orange holds the ring', team: 1, frac: 0.7, x: 0, z: 0, r: 5 });
    HUD.feed(f[1] || f[0], m[0] || M.me, 'demo'); HUD.feed(m[1] || f[0], f[2] || f[0], 'splat'); HUD.feed(null, m[0] || f[0], 'fall'); HUD.acc("Emperor's Blessing", 1150); HUD.acc('Meteor Slam', 100);
    HUD.blow(f[0], 188, true); HUD.blow(f[0], 200, true); HUD.blow(M.me, 188, false, true); if (f[1]) HUD.blow(f[1], 122, false); HUD.chip('From behind', true); if (m[0]) HUD.chat(m[0], 'For the cheap seats!'); HUD.chat(f[0], 'You fight like a senator'); f[0].lastHitBy = M.me;
  };
  const TIP = 'Stand in the ring with more gladiators than they have. Six seconds claims it.';
  X.stages = {
    fight() { X.busy(); HUD.tip(TIP, 9); }, banner() { X.busy(); HUD.ann('Decree claimed', 'gold', 'Orange +2', 9, 62); }, news() { X.busy(); HUD.tip(TIP, 9); HUD.ann("Mercury's Wings", 'gold', 'Lightning hunts the arena. Watch for the rings.', 9); }, feat() { X.busy(); HUD.ann("Emperor's Blessing", 'b1', N[1] + ' is gilded', 9, 50); },
    blows() { const f = foes(); HUD.blow(f[0], 188, true, false, 1.25); HUD.blow(M.me, 188, false, true, 1.25); if (f[1]) HUD.blow(f[1], 122, false, false, 0.65); HUD.chip('Held back', true); HUD.tip('He held that cut back. Keep the shield up until it falls.', 9); HUD.chat(f[0], 'I hear that swing coming.'); },
    count() { M.phase = 'count'; HUD.tip(TIP, 9); HUD.ann('2', 'count', 'The stands are with ' + N[1] + '.', 9); HUD.rounds(4, 3, 5); HUD.chat(foes()[0], 'You fight like a senator'); },
    down() { X.busy(); M.me.alive = false; HUD.slain(N[2] + ' · Supersonic demolition 188', 'Block head-on to stop a supersonic run, or jump clear of it'); HUD.respawn(4.9, 'Underdog · fast respawn'); HUD.ann('Demolished', 'red', '', 9, 75); }, card() { X.busy(); M.me.alive = false; HUD.slain(N[2] + ' · Supersonic demolition 188', 'Block head-on to stop a supersonic run, or jump clear of it'); HUD.respawn(4.9, 'Underdog · fast respawn'); },
    duel() { X.busy(); HUD.rounds(4, 3, 5); HUD.sub('ROUND 8'); HUD.tip(TIP, 9); }, title() { M.phase = 'count'; HUD.hush(1); HUD.rounds(4, 1, 5); HUD.sub('ROUND 6'); HUD.ann('Her match point', 'red', N[1] + ' needs one. You need four.', 9, 90); },
    lastfall() { X.busy(); HUD.hush(0.6); HUD.rounds(3, 1, 5); st.clock = [7, true]; HUD.sub('LAST FALL'); HUD.ann('Last fall', 'red', N[1] + ' needs one. You need three.', 9, 90); }, final() { X.busy(); document.body.classList.add('cine'); HUD.ann('Final blow', 'final', N[0] + ' beats ' + N[1], 9, 96); }, overtime() { X.busy(); HUD.ann('Overtime', 'red', 'Last team standing', 9, 90); },
    intro() { M.phase = 'intro'; HUD.intro([M.glads.filter((g) => g.team === 0), M.glads.filter((g) => g.team === 1)]); HUD.chat(foes()[0], 'You fight like a senator'); for (const s of document.querySelectorAll('.introteam')) s.style.cssText = 'animation:none;visibility:visible;opacity:1'; }, board() { X.busy(); for (const g of M.glads) Object.assign(g.stats, { score: 1280, ko: 12, as: 10, dmg: 1880, demo: 10, par: 11, de: 12 }); HUD.scoreboard(true, M.glads, M.me.id); },
    beaten() { M.phase = 'end'; HUD.ann('Victory', 'gold', '', 9, 92); }, parade() { M.phase = 'celebrate'; q('#hud').classList.add('cel'); const s = q('#skipBtn'); if (s) s.hidden = false; if (HC.touch) q('#touch').hidden = true; },
    rules() { X.busy(); HUD.mode({ score: false, left: '<b>Wave 12</b>', right: '<b>128 left</b>', rounds: false }); const s = HUD.slot; if (s) { s.innerHTML = '<div style="padding:2px 8px;background:rgba(18,11,7,.78);color:#f6ecd8;font-weight:700">Attack · 1280 points</div>'; } }, ready() { M.me.riposteT = G.Sim.time + 99; X.busy(); },
  };
  X.clean = () => { HUD.mode(null); if (HUD.slot) HUD.slot.innerHTML = ''; };

  // ---- measuring: the "atoms" of a part are its texts and its painted boxes; two parts overlap when any of their atoms do
  const OWN = '#scorebug,#rounds,#vitals,#fury,#favor,.acc,#fvWant,#feed > *,#objective,#hudSlot > *,#ann > *,#radar,#hints,#tip,#slain,.icard,#scoreboard,#pauseBtn,#skipBtn,#wui > *,.tbtn,#stickBase,#ludus > *,#ludus > * > *,#hTop > *,#hud > *', rgba = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return [0, 0, 0, 0]; const p = m[1].split(/[ ,/]+/).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), SAND = [236, 211, 164, 1];
  X.measure = () => {
    const W = innerWidth, H = innerHeight, cs = getComputedStyle(document.documentElement), S = ['--sat', '--sar', '--sab', '--sal'].map((k) => parseFloat(cs.getPropertyValue(k)) || 0), at = [], out = { overlaps: [], off: [], cut: [], faint: [], small: 99, n: 0 }, seen = new Set(), words = [];
    const name = (e) => '#' + (e.id || '') + (e.className && e.className.baseVal === undefined ? '.' + String(e.className).trim().split(/\s+/).slice(0, 3).join('.') : '');
    for (const root of ['#hud', '#wui', '#touch', '#skipBtn'].map(q)) { if (!root) continue; const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      for (let e = w.currentNode; e; e = w.nextNode()) {
        if (seen.has(e)) continue; seen.add(e); if (!e.checkVisibility || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= +getComputedStyle(n).opacity; if (o < 0.08) continue;
        const own = e.closest(OWN); if (!own || own === root) continue; const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.right < -300) continue; let cl = null; for (let k = e; k && k !== own.parentElement; k = k.parentElement) if (getComputedStyle(k).overflowX !== 'visible') { const b = k.getBoundingClientRect(); cl = cl ? { left: Math.max(cl.left, b.left), right: Math.min(cl.right, b.right), top: Math.max(cl.top, b.top), bottom: Math.min(cl.bottom, b.bottom) } : b; }
        const push = (b, kind) => { const l = cl ? Math.max(b.left, cl.left) : b.left, r = cl ? Math.min(b.right, cl.right) : b.right, t = cl ? Math.max(b.top, cl.top) : b.top, u = cl ? Math.min(b.bottom, cl.bottom) : b.bottom; if (r - l > 0.5 && u - t > 0.5) at.push({ own, e, kind, l, r, t, b: u }); };
        if (e.matches('.offarrow')) { const k = e.offsetWidth * 0.46, x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; push({ left: x - k, right: x + k, top: y - k, bottom: y + k, width: 2 * k, height: 2 * k }, 'pin'); continue; }
        const paint = rgba(c.backgroundColor)[3] > 0.06 || (c.backgroundImage !== 'none' && !e.matches('.ann,.hurtdir')) || /^(CANVAS|IMG|svg)$/i.test(e.tagName) || (parseFloat(c.borderTopWidth) + parseFloat(c.borderLeftWidth) + parseFloat(c.borderBottomWidth) > 0 && Math.max(rgba(c.borderTopColor)[3], rgba(c.borderLeftColor)[3], rgba(c.borderBottomColor)[3]) > 0.06) || e.matches('.tbtn,#stickBase');
        if (paint && !e.matches('.hurtdir')) push(r, 'box');
        for (const n of e.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) {
          const R = document.createRange(); R.selectNodeContents(n); const fs = parseFloat(c.fontSize), wd = n.nodeValue.trim(); words.push(...wd.split(/\s+/)); let any = false;
          for (const b of R.getClientRects()) { const m = (b.top + b.bottom) / 2, h = Math.min(b.height, fs) * 0.42; any = any || b.width > 0; push({ left: b.left, right: b.right, top: m - h, bottom: m + h, width: b.width, height: 2 * h }, 'text "' + wd.slice(0, 24) + '"'); }
          if (!any) continue; if (fs < out.small) { out.small = fs; out.smallAt = name(own) + ' "' + wd.slice(0, 16) + '"'; }
          for (let k = e; k && k !== own.parentElement; k = k.parentElement) { const kc = getComputedStyle(k); if (kc.overflowX !== 'visible' && k.scrollWidth > k.clientWidth + 1 && k.clientWidth) { out.cut.push(`${name(own)} "${wd.slice(0, 40)}"`); break; } }
          // what is behind the letters: painted parents over bright sand, or their own dark outline
          let bg = SAND; const st = []; for (let k = e; k && k !== document.body; k = k.parentElement) { const kc = getComputedStyle(k), a = rgba(kc.backgroundColor); if (a[3] > 0) st.push(a); if (kc.backgroundImage !== 'none') { const g = kc.backgroundImage.match(/rgba?\([^)]+\)/); if (g) st.push(rgba(g[0])); } } for (const a of st.reverse()) bg = over(a, bg);
          const col = rgba(c.webkitTextFillColor || c.color), fg = over(col, bg), l1 = lum(fg), l2 = lum(bg); let k = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); if (k < 4.5 && c.textShadow !== 'none') { const sh = rgba(c.textShadow); if (sh[3] > 0.7) { const l3 = lum(sh); k = Math.max(k, (Math.max(l1, l3) + 0.05) / (Math.min(l1, l3) + 0.05)); } } if (k < 4.5) out.faint.push(`${name(own)} "${wd.slice(0, 24)}" ${k.toFixed(1)}`);
        }
      } }
    const hit = new Map(); out.n = new Set(at.map((a) => a.own)).size; out.words = words.length;
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) { const a = at[i], b = at[j]; if (a.own === b.own || a.own.contains(b.own) || b.own.contains(a.own)) continue; const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w > 1 && h > 1) { const k = name(a.own) + ' × ' + name(b.own), v = hit.get(k); if (!v || w * h > v.a) hit.set(k, { a: w * h, s: `${k}: ${a.kind} [${[a.l, a.t, a.r, a.b].map(Math.round)}] / ${b.kind} [${[b.l, b.t, b.r, b.b].map(Math.round)}]` }); } }
    out.overlaps = [...hit.values()].sort((a, b) => b.a - a.a).map((v) => v.s);
    const lost = new Set(); for (const a of at) { const lim = a.own.matches('#wui > *') ? [0, 0, 0, 0] : S; if (a.l < lim[3] - 1.5 || a.r > W - lim[1] + 1.5 || a.t < lim[0] - 1.5 || a.b > H - lim[2] + 1.5) { const k = name(a.own); if (!lost.has(k)) { lost.add(k); out.off.push(`${k}: ${a.kind} [${[a.l, a.t, a.r, a.b].map(Math.round)}]`); } } }
    out.cut = [...new Set(out.cut)]; out.faint = [...new Set(out.faint)]; return out;
  };
}

(async () => {
  const file = arg('--file'), dir = arg('--shots'), fonts = arg('--fonts'), only = arg('--only'), stage = arg('--stage'); let bad = 0; if (dir) fs.mkdirSync(dir, { recursive: true });
  for (const touch of [true, false]) {
    const list = SIZES.filter((s) => s.touch === touch && (!only || s.n === only)); if (!list.length) continue; const [w0, h0] = list[0].n.split('x').map(Number);
    const G = await H.open({ file, q: 0, w: w0, h: h0, touch, quiet: true, seed: 5, stubFonts: !fonts, save: { stats: { matches: 9 }, settings: { radar: true } } });
    if (fonts) { await G.page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ path: fonts + '/fonts.css', contentType: 'text/css' })); await G.page.route('**/fonts.gstatic.com/**', (r) => { const f = fonts + '/' + r.request().url().split('/').pop(); r.fulfill(fs.existsSync(f) ? { path: f, contentType: 'font/woff2' } : { body: '', contentType: 'font/woff2' }); }); }
    await G.boot(); await G.match('standard', 'play'); await G.step(0.6, 'none'); await G.ev(install); await G.ev((t) => { HC.touch = t; HC.freeze(); }, touch);
    const fit = async (s) => {
      const [w, h] = s.n.split('x').map(Number), [a, b, c, d] = s.safe || [0, 0, 0, 0]; await G.page.setViewportSize({ width: w, height: h });
      await G.ev(([a, b, c, d, hs, lefty]) => { const r = document.documentElement.style; r.setProperty('--sat', a + 'px'); r.setProperty('--sar', b + 'px'); r.setProperty('--sab', c + 'px'); r.setProperty('--sal', d + 'px'); const S = window.__G.Game.settings; S.hudScale = hs; S.lefty = lefty; document.body.classList.toggle('lefty', !!lefty); dispatchEvent(new Event('resize')); }, [a, b, c, d, s.hs || 1, !!s.lefty]); await G.step(0.3, 'none');
    };
    const judge = (fails, n, m) => { for (const [k, l] of [['overlap', m.overlaps], ['off screen', m.off], ['cut', m.cut], ['faint', m.faint]]) for (const x of l) { const id = k + ': ' + x.replace(/ ?\[[^\]]*\]/g, ''), f = fails.find((y) => y.id === id); if (f) f.at.push(n); else fails.push({ id, s: `${k}: ${x}`, at: [n] }); } };
    const tell = (s, fails, t) => { console.log((fails.length ? 'FAIL ' : 'PASS ') + (s.n + (s.tag ? ' (' + s.tag + ')' : '')).padEnd(28), t); for (const f of fails) console.log(`     ${f.s}  (${f.at.length > 4 ? f.at.slice(0, 3).join(', ') + ' and ' + (f.at.length - 3) + ' more' : f.at.join(', ')})`); bad += fails.length; };
    for (const s of list) {
      await fit(s);
      let small = 99, sAt = '', most = 0, wordsMax = 0; const fails = [];
      for (const n of await G.ev(() => Object.keys(HC.stages))) {
        if (stage && n !== stage) continue; await G.ev((k) => { HC.clean(); HC.reset(); }, n); await G.step(0.1, 'none'); await G.ev((k) => HC.stages[k](), n); await G.step(0.7, dir ? 'last' : 'none'); const m = await G.ev(() => HC.measure()); if (m.small < small) { small = m.small; sAt = m.smallAt; } most = Math.max(most, m.n); wordsMax = Math.max(wordsMax, m.words);
        judge(fails, n, m); if (dir) await G.page.screenshot({ path: `${dir}/${s.n}${s.tag ? '-' + s.tag.replace(/\W+/g, '') : ''}-${n}.png` });
      }
      tell(s, fails, `parts at once ≤ ${most} · words ≤ ${wordsMax} · smallest text ${small.toFixed(1)} px, ${sAt}`);
    }
    await G.ev(() => { HC.clean(); HC.thaw(); });
    // the lessons and the training yard bring a card of their own: it may cover neither a button nor the head of the player, and a banner has to find another place
    for (const [n, go] of [['lesson', () => window.__G.UI.menuExtra.find((x) => x.id === 'ludus').onClick()], ['yard', () => window.__G.Match.start('training')]]) {
      if (stage && n !== stage) continue; await G.ev(go); await G.step(0.6, 'none'); await G.until('play'); await G.step(0.6, 'none');
      for (const s of list) {
        await fit(s); await G.step(1.2, 'none'); await G.ev(() => window.__G.HUD.ann('Demolition', 'gold', 'Dummy I', 1.5)); await G.step(0.3, dir ? 'last' : 'none'); const m = await G.ev(() => HC.measure()), fails = [], low = await G.ev(() => { const g = window.__G, me = g.Match.me, v = me.pos.clone(); v.y += 1.95; v.project(g.camera); const y = (-v.y * 0.5 + 0.5) * innerHeight, c = document.querySelector('#ludus .ld-card'), b = c && c.offsetParent ? c.getBoundingClientRect().bottom : 0; return b > y ? Math.round(b - y) : 0; });
        m.overlaps = m.overlaps.filter((x) => !/ld-(mark|edge|pin)|stickBase/.test(x)); /* (the pin belongs to a place on the sand, the ring of the stick is only a picture) */ judge(fails, n, m); if (low) fails.push({ s: `the card hides ${low} px of the player's head`, at: [n] }); tell(s, fails, `${n}: parts at once ≤ ${m.n} · words ≤ ${m.words}`); if (dir) await G.page.screenshot({ path: `${dir}/${s.n}${s.tag ? '-' + s.tag.replace(/\W+/g, '') : ''}-${n}.png` });
      }
    }
    // the lion's bout: held down (his bar, the hint, the word that says what to do and the button that beats), and struck out of the air while the longest hint is up
    if (!stage || stage === 'lion') {
      await G.match('venatio1'); for (let t = 0; t < 12 && !await G.ev(() => window.__G.Gauntlet.L.st === 'fight'); t += 0.25) await G.step(0.25, 'none');
      for (const s of list) for (const n of ['pinned', 'air']) {
        await fit(s); await G.ev((n) => { const g = window.__G, P = g.Gauntlet.P, l = g.Sim.glads.find((q) => q.beast), M = l.beast; M.loose(); P.hp = P.hpMax = 150; l.hp = l.hpMax; P.iframeT = P.invT = 0; g.Sim.setSt(P, 'idle'); g.Sim.place(P, 0, 0, 0); g.Sim.place(l, 0, 1.4, Math.PI); M.T = P; M.ux = 0; M.uz = -1; g.HUD.tip('He limps off to lick his wound. Strike him there and it is over.', 9); if (n === 'pinned') M.pin0(P); else { M.to('stalk'); M.wait = 9; M.pawT = 1e9; g.Bus.emit('lion', { g: l, k: 'air', v: P }); } }, n);
        await G.step(0.35, dir ? 'last' : 'none'); const m = await G.ev(() => HC.measure()), fails = []; judge(fails, n, m); tell(s, fails, `the lion, ${n}: parts at once ≤ ${m.n} · words ≤ ${m.words}`); if (dir) await G.page.screenshot({ path: `${dir}/${s.n}${s.tag ? '-' + s.tag.replace(/\W+/g, '') : ''}-lion-${n}.png` });
      }
    }
    if (G.errors.length) { bad += G.errors.length; G.report(); } await G.close();
  }
  console.log(bad ? `HUD CHECK FAILED (${bad})` : 'HUD CHECK OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('HUD CHECK FAILED', e); process.exit(1); });
