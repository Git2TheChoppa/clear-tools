// Hears every sound of the game without a sound card: renders it through the real mix (compressor and ceiling included) and prints how loud it is, how much of it a phone's little speaker can carry, and whether it clicks, clips or is missing.
// node sound-check.js [--only name,name] [--wav dir]      GLADIUS=<page> tests another page
const H = require('./harness.js'), fs = require('fs'), path = require('path'), A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const only = opt('only', ''), wav = opt('wav', '');
(async () => {
  const G = await H.open({ q: 1, w: 390, h: 760, touch: true, dsf: 1, quiet: true, seed: 3 }); await G.page.addInitScript(() => { const si = window.setInterval; window.__beat = []; window.setInterval = (f, ms, ...a) => { if (ms === 30) window.__beat.push(f); return si(f, ms, ...a); }; }); await G.boot();
  const r = await G.ev(async ({ only, wav }) => {
    const g = window.__G, Snd = g.Sound, SR = 48000, GAP = 4.2, P = (d) => ({ x: 0, y: 1, z: -d }), near = P(6), cosOf = (style, x) => Object.assign({ style }, x);
    const list = {
      // what your own hands do
      'swing l1': () => Snd.S.swing(near, 1, 'l1'), 'swing l3': () => Snd.S.swing(near, 1, 'l3'), 'swing maul': () => Snd.S.swing(near, 1, 'l1', cosOf('st_maul')), 'swing twin': () => Snd.S.swing(near, 1, 'l3', cosOf('st_twin')), 'swing heavy': () => Snd.S.heavySwing(near, 1),
      'hit l1': () => Snd.S.hit(near, 0.8, 'l1'), 'hit l3': () => Snd.S.hit(near, 1.2, 'l3'), 'hit charge': () => Snd.S.hit(near, 1.2, 'l1', 16), 'hit maul': () => Snd.S.hit(near, 1.2, 'l1', 0, 0, cosOf('st_maul')), 'hit heavy': () => Snd.S.heavyHit(near, 1), 'hit heavy max': () => Snd.S.heavyHit(near, 2, 'heavy', 16),
      'clang oak': () => Snd.S.clang(near, false, false, 1), 'clang bronze': () => Snd.S.clang(near, false, true, 1), 'parry': () => Snd.S.clang(near, true), 'bash': () => Snd.S.bash(near), 'split': () => Snd.S.split(near), 'wallOf': () => Snd.S.wallOf(near), 'trade': () => Snd.S.trade(near), 'quake': () => Snd.S.quake(near, 1), 'glint': () => Snd.S.glint(near),
      'KO': () => Snd.S.boom(near, 1), 'KO big': () => Snd.S.boom(near, 1.3), 'demo': () => Snd.S.demo(near), 'burst': () => Snd.S.burst(near), 'wall': () => Snd.S.wall(near), 'slam': () => Snd.S.slam(near), 'heart': () => Snd.S.heart(1), 'bassDrop': () => Snd.S.bassDrop(),
      'step walk': () => Snd.S.step(near, 1, 0), 'step run': () => Snd.S.step(near, 1, 1), 'jump': () => Snd.S.jump(near), 'land': () => Snd.S.land(near), 'dodge': () => Snd.S.dodge(near), 'whoosh': () => Snd.S.whoosh(near), 'supersonic': () => Snd.S.supersonic(near), 'pad small': () => Snd.S.pad(near, false), 'pad big': () => Snd.S.pad(near, true), 'alarm': () => Snd.S.alarm(near),
      'charge': () => { const o = {}; Snd.S.chargeStart(near, o); }, 'blessing': () => Snd.S.blessing(near), 'blessingSpawn': () => Snd.S.blessingSpawn(),
      // menus and rewards
      'ui click': () => Snd.S.ui('click'), 'ui back': () => Snd.S.ui('back'), 'ui equip': () => Snd.S.ui('equip'), 'ui hover': () => Snd.S.ui('hover'), 'chat': () => Snd.S.chat(), 'count 3': () => Snd.S.count(3), 'count go': () => Snd.S.count(0), 'fanfare win': () => Snd.S.fanfare(true), 'fanfare loss': () => Snd.S.fanfare(false), 'levelUp': () => Snd.S.levelUp(), 'rankUp': () => Snd.S.rankUp(), 'xpTick': () => Snd.S.xpTick(),
      'rattle': () => Snd.S.rattle(0.6, 2), 'coin': () => Snd.S.coin(1), 'chest': () => Snd.S.chest(3), 'reveal 1': () => Snd.S.reveal(1), 'reveal 5': () => Snd.S.reveal(5), 'drumroll': () => Snd.S.drumroll(1.5),
      'cheer .4': () => Snd.cheer(0.4), 'cheer 1': () => Snd.cheer(1), 'cheer 1.6': () => Snd.cheer(1.6), 'ooh': () => Snd.ooh(),
      // beds: they play until the next one starts
      'crowd low': () => Snd.crowd(0.1), 'crowd full': () => Snd.crowd(1), 'boost': () => { Snd.crowd(0); Snd.boost(true, 14); }, 'quiet': () => Snd.boost(false, 0), 'music menu': () => bed('menu', 0), 'music match 0': () => bed('match', 0), 'music match 1': () => bed('match', 1), 'music match 2': () => bed('match', 2),
    };
    const names = Object.keys(list).filter((n) => !only || only.split(',').some((o) => n.startsWith(o))), N = names.length, LEN = Math.ceil((1 + N * GAP + 1) * SR); let at = 0, mode = null;
    const bed = (m, i) => { mode = m; Snd.music(m, i); Snd.setIntensity(i); };
    const real = OfflineAudioContext, ctx = new real(2, LEN, SR); Object.defineProperties(ctx, { state: { get: () => 'running' }, currentTime: { get: () => at }, resume: { value: () => Promise.resolve() }, suspend: { value: () => Promise.resolve() } });
    window.AudioContext = window.webkitAudioContext = function () { return ctx; };
    Object.assign(Snd.vol, { master: 0.8, music: 0.4, sfx: 0.9 }); let clock = performance.now(); performance.now = () => clock; Snd.init(); Snd.L.pos.set(0, 1, 0); Snd.L.right.set(1, 0, 0); const bad = [], cg = Snd.kit.crowd.gain; cg.cancelScheduledValues(0); cg.setValueAtTime(0, 0); // (the noise of the stands only where it is the thing to hear)
    for (let i = 0; i < N; i++) { at = 1 + i * GAP; clock += 100; cg.setValueAtTime(/^(cheer|ooh|crowd)/.test(names[i]) ? 0.81 : 0, at); if (!mode && /^music/.test(names[i])) mode = 1; try { list[names[i]](); } catch (e) { bad.push(names[i] + ': ' + e.message); } if (mode) for (const e = at + GAP; at < e - 0.03; at += 0.03) for (const f of window.__beat) f(); }
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1);
    // K-weighting (ITU-R BS.1770, 48 kHz) and a phone's speaker: nothing below 300 Hz (4th order)
    const biq = (x, c) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    const hp = (f, q) => { const w = 2 * Math.PI * f / SR, a = Math.sin(w) / 2 / q, c = Math.cos(w), n = 1 + a; return [(1 + c) / 2 / n, -(1 + c) / n, (1 + c) / 2 / n, -2 * c / n, (1 - a) / n]; };
    const K = (x) => biq(biq(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]), db = (v) => (v > 1e-7 ? 20 * Math.log10(v) : -140);
    const loud = (a, b) => { const W = Math.round(0.4 * SR), H = Math.round(0.05 * SR); let best = 0; for (let s = 0; s + W <= a.length; s += H) { let e = 0; for (let i = s; i < s + W; i++) e += a[i] * a[i] + b[i] * b[i]; best = Math.max(best, e / W); } return best > 0 ? -0.691 + 10 * Math.log10(best) : -140; };
    const out = [], wavs = {};
    for (let i = 0; i < N; i++) {
      const s = Math.round((1 + i * GAP) * SR), n = Math.round(GAP * SR), l = L.slice(s, s + n), r = R.slice(s, s + n); let pk = 0, dc = 0, first = -1, last = 0, jump = 0; const pre = Math.max(Math.abs(L[s - 1] || 0), 1e-5);
      for (let k = 0; k < n; k++) { const v = Math.max(Math.abs(l[k]), Math.abs(r[k])); if (v > pk) pk = v; dc += l[k]; if (v > 0.002) { if (first < 0) first = k; last = k; } }
      // a click: the wave jumps from silence in one sample (the first 5 samples of the sound)
      if (first >= 0) for (let k = Math.max(1, first - 2); k < first + 5; k++) jump = Math.max(jump, Math.abs(l[k] - l[k - 1]));
      const f = loud(K(l), K(r)), P1 = hp(300, 0.541), P2 = hp(300, 1.307), ph = (x) => biq(biq(K(x), P1), P2), m = loud(ph(l), ph(r));
      let c = 0, e = 0; { const M = 8192, o = Math.max(0, first), re = new Float64Array(M), im = new Float64Array(M); for (let k = 0; k < M; k++) re[k] = (l[o + k] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * Math.min(k + M / 2, M) / M)); for (let a = 1, b = 0; a < M; a++) { let t = M >> 1; for (; b & t; t >>= 1) b ^= t; b ^= t; if (a < b) { const q = re[a]; re[a] = re[b]; re[b] = q; } } for (let z = 2; z <= M; z <<= 1) for (let a = 0; a < M; a += z) for (let k = 0; k < z / 2; k++) { const w = -2 * Math.PI * k / z, cr = Math.cos(w), ci = Math.sin(w), p = a + k, q = p + z / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } for (let k = 1; k < M / 2; k++) { const v = re[k] * re[k] + im[k] * im[k]; e += v; c += v * k * SR / M; } }
      out.push({ name: names[i], peak: +db(pk).toFixed(1), loud: +f.toFixed(1), phone: +m.toFixed(1), lost: +(f - m).toFixed(1), hz: e ? Math.round(c / e) : 0, ms: first < 0 ? 0 : Math.round((last - first) / SR * 1000), late: first < 0 ? -1 : Math.round(first / SR * 1000), click: +(jump / Math.max(pre, 0.002)).toFixed(0) > 20 && jump > 0.03 ? +jump.toFixed(2) : 0, dc: +(dc / n).toFixed(4) });
      if (wav) { const pcm = new Int16Array(n * 2); for (let k = 0; k < n; k++) { pcm[2 * k] = Math.max(-1, Math.min(1, l[k])) * 32767; pcm[2 * k + 1] = Math.max(-1, Math.min(1, r[k])) * 32767; } const u = new Uint8Array(pcm.buffer); let t = ''; for (let k = 0; k < u.length; k += 32768) t += String.fromCharCode.apply(null, u.subarray(k, k + 32768)); wavs[names[i]] = btoa(t); }
    }
    return { out, bad, wavs, missing: Object.keys(Snd.S).filter((k) => !Object.values(list).some((f) => String(f).includes('Snd.S.' + k + '(')) && !/^charge/.test(k)) };
  }, { only, wav });
  console.log('sound'.padEnd(16) + 'peak dB   loud  on a phone  lost   Hz    ms  late');
  for (const o of r.out) console.log(o.name.padEnd(16) + [o.peak.toFixed(1).padStart(7), o.loud.toFixed(1).padStart(7), o.phone.toFixed(1).padStart(9), o.lost.toFixed(1).padStart(8), String(o.hz).padStart(6), String(o.ms).padStart(6), String(o.late).padStart(5)].join('') + (o.click ? '  CLICK ' + o.click : '') + (Math.abs(o.dc) > 0.004 ? '  DC ' + o.dc : '') + (o.peak > -0.2 ? '  CLIPS' : '') + (o.ms === 0 && o.name !== 'quiet' ? '  SILENT' : ''));
  if (r.missing.length) console.log('not in this list:', r.missing.join(', ')); const err = r.bad.concat(G.errors); console.log(err.length ? 'FAIL ' + err.join(' | ') : 'SOUND OK, ' + r.out.length + ' sounds');
  if (wav) { fs.mkdirSync(wav, { recursive: true }); for (const [n, b] of Object.entries(r.wavs)) { const d = Buffer.from(b, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); fs.writeFileSync(path.join(wav, n.replace(/[^a-z0-9.]+/gi, '_') + '.wav'), Buffer.concat([h, d])); } }
  await G.close(); process.exit(err.length ? 1 : 0);
})();
