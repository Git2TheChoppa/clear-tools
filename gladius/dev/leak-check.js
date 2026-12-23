// does anything pile up from match to match? node leak-check.js [mode] [n]  prints geometries, textures and programs after each match, then what was made and never freed
const H = require('./harness.js');
(async () => {
  const mode = process.argv[2] || 'duel', n = +process.argv[3] || 6, G = await (await H.open({ q: 1, w: 390, h: 760, touch: true, dsf: 1, quiet: true })).boot();
  await G.ev(() => {
    const T = window.THREE, live = (window.__live = new Map()); // textures and geometries alive, with the stack that made them
    const R = window.__G.renderer, up = T.BufferGeometry.prototype, seen = new WeakSet();
    const od = T.EventDispatcher.prototype.addEventListener;
    T.EventDispatcher.prototype.addEventListener = function (t, f) { if (t === 'dispose' && (this.isTexture || this.isBufferGeometry) && !seen.has(this)) { seen.add(this); live.set(this, { m: window.__match || 0, w: this.isTexture ? 'tex ' + (this.name || (this.image && (this.image.width + 'x' + this.image.height)) || '?') + (this.isDataTexture ? ' data' : this.isCanvasTexture ? ' canvas' : '') : 'geo ' + (this.type || '') + ' ' + ((this.attributes.position || {}).count || 0) }); od.call(this, 'dispose', () => live.delete(this)); } return od.call(this, t, f); };
  });
  for (let i = 1; i <= n; i++) {
    await G.ev((i) => { window.__match = i; }, i); await G.match(mode, 'play'); await G.step(1); await G.step(0.5, 'all');
    console.log('match', i, JSON.stringify(await G.ev(() => { const m = window.__G.renderer.info.memory; return [m.geometries, m.textures, window.__G.renderer.info.programs.length]; })));
  }
  console.log(JSON.stringify(await G.ev((n) => { const c = {}; for (const [, v] of window.__live) if (v.m && v.m < n) { const k = 'match ' + v.m + ': ' + v.w; c[k] = (c[k] || 0) + 1; } return c; }, n), null, 1));
  G.report(); await G.close();
})().catch((e) => { console.error(e); process.exit(1); });
