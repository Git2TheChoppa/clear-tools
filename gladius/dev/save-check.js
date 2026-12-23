// Does the career survive? Browser storage, no storage at all, two windows, and a host page with a private store for its viewers (window.claude.use), which is played here by a stand-in.
//   node save-check.js [--only name,name] [--list]
const { open } = require('./harness.js');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1] || true; };
let bad = 0, done = 0; const ok = (c, t, x) => { done++; if (!c) bad++; console.log((c ? 'ok    ' : 'FAIL  ') + t + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x))); };
const V3 = { duel: 300, doubles: 300, standard: 300, harpastum: 300 };
const career = (o) => Object.assign({ v: 3, name: 'Vera', level: 9, xp: 120, own: {}, mmr: V3, stats: { matches: 21, wins: 12 }, settings: { quality: 0, dynRes: false, shake: 0.35, vol: { master: 0, music: 0, sfx: 0 } } }, o);
const doc = (o, touch = true) => ({ v: 3, raw: JSON.stringify(career(o)), touch });

// the stand-in: answers after `wait` ms; `mode` of a write: ok | unavailable (twice, then ok) | quota
function hostScript(o) {
  const H = (window.__H = { doc: o.doc || null, writes: [], saves: [], fails: 0, mode: o.mode || 'ok', subs: [], paths: [] }), kept = sessionStorageGet('__host'); if (kept && o.keep) H.doc = JSON.parse(kept);
  function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  const freeze = (x) => { if (x && typeof x === 'object') { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
  const snap = (d, m) => freeze({ id: 'career', exists: !!d, data: () => (d ? freeze(JSON.parse(JSON.stringify(d))) : undefined), metadata: Object.assign({ fromCache: false, hasPendingWrites: false }, m) });
  const later = (f, ms) => setTimeout(f, ms);
  H.tell = (d) => { H.doc = d; for (const f of H.subs) f(snap(d)); }; // another device has written
  const ref = {
    onSnapshot(next) { H.subs.push(next); if (o.cached) later(() => next(snap(o.cached, { fromCache: true })), 20); else if (o.cachedNone) later(() => next(snap(null, { fromCache: true })), 20); later(() => next(snap(H.doc)), o.wait || 200); return () => {}; },
    set(d) {
      if (H.busy) H.overlap = true; H.busy = true; const e = (c) => new Promise((k, no) => later(() => { H.busy = false; no({ code: c, message: c }); }, 60));
      if (H.mode === 'unavailable' && H.fails++ < 2) return e('unavailable'); if (H.mode === 'quota') { H.fails++; return e('quota_exceeded'); }
      for (const f of H.subs) f(snap(d, { hasPendingWrites: true }));
      return new Promise((k) => later(() => { H.busy = false; H.doc = JSON.parse(JSON.stringify(d)); H.writes.push(H.doc); try { sessionStorage.setItem('__host', JSON.stringify(H.doc)); } catch (err) { /* none */ } for (const f of H.subs) f(snap(H.doc)); k(); }, 120));
    },
  };
  const parts = {
    db: { doc(p) { H.paths.push(p); if (p.split('/').length % 2) throw new TypeError('odd path'); return ref; } }, user: { id: () => Promise.resolve(o.nobody ? null : 'u_test') },
    downloads: { save: (r) => { H.saves.push({ name: r.filename, size: r.data && r.data.size }); return H.dl ? Promise.reject({ code: H.dl, message: '' }) : Promise.resolve({ status: 'saved' }); } },
  };
  window.claude = Object.freeze({ use: (n) => (o.never ? new Promise(() => {}) : new Promise((k) => later(() => k(o.none ? null : parts[n] || null), o.use || 60))) });
}
const base = { q: 0, w: 320, h: 568, touch: true, dsf: 1, quiet: true };
async function start(o, host, before) { const G = await open(Object.assign({}, base, o)); if (host) await G.page.addInitScript(hostScript, host); if (before) await G.page.addInitScript(before); await G.boot(); return G; }
const me = (G) => G.ev(() => { const S = window.__G.Prog.S; return { level: S.level, xp: S.xp, name: S.name, matches: S.stats.matches, epoch: S.epoch, at: S.at, shake: window.__G.Game.settings.shake }; });
const host = (G) => G.ev(() => { const H = window.__H; return { n: H.writes.length, last: H.writes.length ? JSON.parse(H.writes[H.writes.length - 1].raw) : null, overlap: !!H.overlap, fails: H.fails, paths: H.paths, on: window.__G.Vault.on, note: window.__G.Vault.note() }; });
const end = async (G, t) => { ok(!G.errors.length, t + ': no page errors', G.errors.slice(0, 2)); await G.close(); };
const earn = (G, xp = 400) => G.ev((n) => { const P = window.__G.Prog; P.addXp(n); P.S.stats.matches++; P.save(); }, xp);

const T = {
  async browser() { // the ordinary case: a browser of one's own
    const G = await start({ save: career({}) }); ok((await me(G)).level === 9, 'a stored career is read'); await earn(G); const a = await me(G); await G.page.reload({ waitUntil: 'load' }); await G.boot(); const b = await me(G);
    ok(b.level === a.level && b.xp === a.xp && a.at > 0, 'it is there again after a reload', [a, b]); ok(/this browser/.test(await G.ev(() => window.__G.Vault.note())), 'the note says where it is kept'); await end(G, 'browser');
  },
  async refused() { // storage refused altogether: the game reloads itself for another quality
    const no = () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); };
    const G = await start({ fresh: true }, null, no); await G.ev(() => { const P = window.__G.Prog; P.S.level = 7; P.S.stats.matches = 5; P.S.settings.quality = 0; P.save(); }); await G.ev(() => location.reload()).catch(() => {}); await G.page.waitForLoadState('load'); await G.boot();
    const b = await me(G); ok(b.level === 7 && b.matches === 5, 'without any storage the career survives the game\'s own reload', b); ok(/until you close/.test(await G.ev(() => window.__G.Vault.note())), 'and the note says how long it lasts'); await end(G, 'refused');
  },
  async full() { // storage that works at first and refuses later
    const G = await start({ save: career({}) }); await G.ev(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await earn(G);
    ok(/until you close/.test(await G.ev(() => window.__G.Vault.note())), 'storage that fills up is admitted in the note'); await end(G, 'full');
  },
  async newcomer() { // a host that knows nobody
    const G = await start({ fresh: true }, { wait: 700 }), a = await host(G); ok((await me(G)).level === 1 && a.on, 'an empty host lets a newcomer in'); ok(a.n === 0, 'nothing is written before anything happened', a.n); ok(a.paths[0] === 'data/users/u_test/career', 'the career lies in the player\'s own part of the store', a.paths);
    await G.ev(() => { window.__G.Prog.S.settings.quality = 0; }); for (let i = 0; i < 6; i++) { await earn(G, 60); await G.step(0.1, 'none'); } await G.step(3, 'none'); const b = await host(G);
    ok(b.n === 1 && b.last.stats.matches === 6, 'six changes in a row make one write, with the last state', [b.n, b.last && b.last.stats.matches]); ok(/account/.test(b.note), 'the note says it is saved to the account'); await G.step(20, 'none'); ok((await host(G)).n === b.n, 'and nothing is written without a change'); await end(G, 'newcomer');
  },
  async returning() { // the app was closed: nothing here, everything there
    const G = await start({ fresh: true }, { doc: doc({ level: 14, xp: 33 }), wait: 900 }), a = await me(G), h = await host(G); ok(a.level === 14 && a.xp === 33 && a.name === 'Vera', 'the game opens with the career the host kept', a); ok(a.shake === 0.35, 'and with the settings of this kind of device', a.shake);
    ok(h.n === 0, 'without writing anything', h.n); await earn(G); await G.step(3, 'none'); const b = await host(G); ok(b.n === 1 && b.last.stats.matches === 22, 'what is won is written there', b.n); await end(G, 'returning');
  },
  async desk() { const G = await start({ fresh: true, settings: {} }, { doc: doc({ level: 14 }, false), wait: 200 }), a = await me(G); ok(a.level === 14 && a.shake !== 0.35, 'settings made on a computer do not come to the phone', a); await end(G, 'desk'); },
  async slow() { // the answer comes when the game is already open
    const G = await start({ fresh: true }, { doc: doc({ level: 14 }), wait: 14000 }); ok((await me(G)).level === 1, 'a host that takes too long does not keep the game closed'); await G.ev(() => window.__G.Prog.save()); await G.step(2, 'none'); ok((await host(G)).n === 0, 'and nothing is written until it has answered');
    let told = false; for (let i = 0; i < 26 && !told; i++) { await G.step(0.5, 'none'); told = await G.ev(() => /Career found/.test((document.querySelector('.mt-toast') || {}).textContent || '')); } const a = await me(G); ok(a.level === 14, 'the career is taken over when it arrives', a); ok(told, 'and the game says so'); ok((await host(G)).last === null || (await host(G)).last.level === 14, 'the newcomer never overwrites it'); await end(G, 'slow');
  },
  async cached() { // only an old copy at hand, then the real answer
    const G = await start({ fresh: true }, { cached: doc({ level: 11 }), doc: doc({ level: 15 }), wait: 9000 }); ok((await me(G)).level === 11, 'without an answer in time the copy at hand is used', await me(G)); await G.step(9, 'none'); ok((await me(G)).level === 15, 'and replaced by the answer'); await end(G, 'cached');
    const K = await start({ save: career({ level: 9 }) }, { cachedNone: true, doc: doc({ level: 15 }), wait: 4000 }); await K.ev(() => window.__G.Prog.save()); await K.step(2, 'none'); ok((await host(K)).n === 0, '"nothing found" from a cache is no answer'); await K.step(4, 'none'); ok((await me(K)).level === 15, 'the answer behind it is'); await end(K, 'cachedNone');
  },
  async absent() { // no store in this view, nobody signed in, no answer at all
    for (const [t, o] of [['none', { none: true }], ['nobody', { nobody: true }], ['never', { never: true }]]) { const G = await start({ save: career({}) }, o); await earn(G); await G.step(3, 'none'); const a = await me(G), n = await G.ev(() => window.__G.Vault.note()); ok(a.matches === 22, `host "${t}": the game goes on by itself`, a); ok(t === 'never' ? /Looking/.test(n) : /this browser/.test(n), `host "${t}": the note is right`, n); await end(G, t); }
  },
  async order() { // which of two careers wins
    const a = await start({ save: career({ level: 12, at: 5 }) }, { doc: doc({ level: 9, at: 99 }) }); await a.step(3, 'none'); let h = await host(a); ok((await me(a)).level === 12 && h.n === 1 && h.last.level === 12, 'the career further on here goes to the host', h.n); await a.step(30, 'none'); ok((await host(a)).n === 1, 'once'); await end(a, 'here');
    const b = await start({ save: career({ level: 9, at: 99 }) }, { doc: doc({ level: 12, at: 5 }) }); await b.step(3, 'none'); h = await host(b); ok((await me(b)).level === 12, 'the career further on there comes here'); await b.step(30, 'none'); const n1 = (await host(b)).n; ok(n1 <= 1, 'without a game of ping-pong', n1); await end(b, 'there');
    const c = await start({ save: career({ at: 7 }) }, { doc: doc({ at: 7 }) }); await c.step(10, 'none'); ok((await host(c)).n <= 1 && (await me(c)).level === 9, 'two equal careers leave each other alone'); await end(c, 'equal');
    const d = await start({ save: career({ level: 3, epoch: 2 }) }, { doc: doc({ level: 30 }) }); await d.step(3, 'none'); h = await host(d); ok((await me(d)).level === 3 && h.last && h.last.level === 3, 'a career begun anew beats the old one, however high it was', h.last && h.last.level); await end(d, 'epoch');
  },
  async reset() {
    const G = await start({ save: career({ level: 20 }) }, { doc: doc({ level: 20 }) }); await G.step(2, 'none'); await G.ev(() => window.__G.Prog.reset()); await G.step(3, 'none'); const h = await host(G); ok(h.last && h.last.level === 1 && h.last.epoch === 1, 'a reset reaches the host', h.last && [h.last.level, h.last.epoch]); ok((await me(G)).level === 1, 'and the old career does not come back');
    const code = await G.ev(() => window.__G.Prog.exportCode()); await earn(G, 900); await G.ev((c) => window.__G.Prog.importCode(c), code); await G.step(3, 'none'); const k = await host(G); ok(k.last.level === 1 && k.last.epoch === 2, 'a loaded code replaces the career there too', [k.last.level, k.last.epoch]); await end(G, 'reset');
  },
  async fight() { // another device writes while a fight is on
    const G = await start({ save: career({ tut: { asked: true } }) }, { doc: doc({}) }); await G.step(1, 'none'); await G.match('duel', 'play'); await G.ev((d) => window.__H.tell(d), doc({ level: 16 })); await G.step(1, 'none'); ok((await me(G)).level === 9 && (await G.ev(() => window.__G.Match.active)), 'a fight goes on undisturbed');
    await G.ev(() => window.__G.Match.toMenu()); await G.step(1, 'none'); ok((await me(G)).level === 16, 'the newer career is taken over in the menu', await me(G)); await end(G, 'fight');
  },
  async errors() {
    const G = await start({ save: career({}) }, { doc: doc({}), mode: 'unavailable' }); await G.step(1, 'none'); await earn(G); await G.step(30, 'none'); let h = await host(G); ok(h.n >= 1 && h.last.stats.matches === 22 && !h.overlap, 'a store that is busy is tried again', h); await end(G, 'unavailable');
    const Q = await start({ save: career({}) }, { doc: doc({}), mode: 'quota' }); await Q.step(1, 'none'); await earn(Q); await Q.step(40, 'none'); h = await host(Q); ok(h.fails === 1 && !h.on && /this browser/.test(h.note), 'a full store is not hammered, and the note goes back to the browser', h); await end(Q, 'quota');
  },
  async windows() { // two windows of the game in one browser
    const G = await start({ save: career({}) }), P = await G.page.context().newPage(); await P.goto('about:blank');
    const other = JSON.stringify(career({ level: 13, stats: { matches: 40 } })); await G.ev((raw) => { localStorage.setItem('gladius.save.v3', raw); dispatchEvent(new StorageEvent('storage', { key: 'gladius.save.v3', newValue: raw })); }, other); await G.step(0.5, 'none'); ok((await me(G)).level === 13, 'the older window takes over what the newer one has won', await me(G));
    const old = JSON.stringify(career({ level: 2, stats: { matches: 1 } })); await G.ev((raw) => { localStorage.setItem('gladius.save.v3', raw); dispatchEvent(new StorageEvent('storage', { key: 'gladius.save.v3', newValue: raw })); }, old); await G.step(0.5, 'none'); const s = await G.ev(() => JSON.parse(localStorage.getItem('gladius.save.v3')).level); ok(s === 13 && (await me(G)).level === 13, 'an old window cannot push the career back', s);
    const far = JSON.stringify(career({ level: 16, stats: { matches: 55 } })); await G.ui('armory'); await G.ev((raw) => { localStorage.setItem('gladius.save.v3', raw); dispatchEvent(new StorageEvent('storage', { key: 'gladius.save.v3', newValue: raw })); window.__G.Prog.save(); dispatchEvent(new Event('pagehide')); }, far); await G.step(0.3, 'none');
    ok((await G.ev(() => JSON.parse(localStorage.getItem('gladius.save.v3')).level)) === 16, 'an old window that is closed in the armory leaves the newer career alone'); await G.ui('title'); await G.step(0.3, 'none'); ok((await me(G)).level === 16, 'and takes it over on the title', await me(G)); await G.ev((raw) => { const S = window.__G.Prog.S; S.level = 13; S.stats.matches = 40; localStorage.setItem('gladius.save.v3', raw); dispatchEvent(new StorageEvent('storage', { key: 'gladius.save.v3', newValue: raw })); }, other); await G.step(0.3, 'none');
    await G.ev((raw) => { localStorage.setItem('gladius.save.v3', raw); }, other.replace('"level":13', '"level":14')); await G.ev(() => window.__G.Prog.save()); ok((await G.ev(() => JSON.parse(localStorage.getItem('gladius.save.v3')).level)) === 14, 'a window in which nothing happened writes nothing'); await end(G, 'windows');
  },
  async picture() { // a photo through the host
    const G = await start({ save: career({ tut: { asked: true } }), q: 0 }, { doc: doc({}) }); await G.match('duel', 'play'); await G.play(1, 'idle'); await G.ev(() => window.__G.Match.pause()); await G.step(0.3); await G.ev(() => window.__G.Photo.open()); await G.step(1); await G.ev(() => document.querySelector('#phShut').click());
    for (let i = 0; i < 40 && (await G.ev(() => document.querySelector('#phCard').hidden)); i++) { await G.page.waitForTimeout(100); await G.step(0.05); }
    ok(await G.ev(() => !document.querySelector('#phDown').hidden && document.querySelector('#phShare').hidden), 'the picture has a Save button'); await G.ev(() => document.querySelector('#phDown').click()); await G.step(0.2); const s = await G.ev(() => window.__H.saves); ok(s.length === 1 && s[0].name === 'gladius.jpg' && s[0].size > 8000, 'which hands the file to the host', s); ok(/Saved/.test(await G.ev(() => document.querySelector('#phSave').textContent)), 'and says so');
    await G.ev(() => { window.__H.dl = 'host_unavailable'; document.querySelector('#phDown').click(); }); await G.step(0.2); ok(await G.ev(() => document.querySelector('#phDown').hidden && /Hold the picture/.test(document.querySelector('#phSave').textContent)), 'a host that cannot save leaves the long press'); await end(G, 'picture');
  },
};
(async () => {
  if (arg('list')) { console.log(Object.keys(T).join('\n')); return; }
  const only = String(arg('only', '')).split(',').filter(Boolean);
  for (const k of Object.keys(T)) if (!only.length || only.includes(k)) { console.log('- ' + k); try { await T[k](); } catch (e) { ok(false, k + ' ran to its end', String(e && e.stack).slice(0, 500)); } }
  console.log(bad ? `SAVE CHECK: ${bad} of ${done} failed` : `SAVE CHECK OK, ${done} checks`); process.exit(bad ? 1 : 0);
})();
