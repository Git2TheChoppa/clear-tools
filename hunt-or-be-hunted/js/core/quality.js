// Quality tiers and automatic resolution scaling. Modules read G.quality.* and re-read on the 'quality' event.
import { clamp } from './math.js';

export const TIERS = {
  low:    { px: 0.75, msaa: 0, shadow: 1024, shadowR: 38, shadowEvery: 2, grass: 9000,  grassR: 24, lod0: 22, lod1: 70,  far: 420, fur: 0,  reflect: 0,    bloom: true,  rays: false, vmShadow: false, particles: 0.35, aniso: 2 },
  medium: { px: 1.0,  msaa: 2, shadow: 1536, shadowR: 55, shadowEvery: 2, grass: 24000, grassR: 34, lod0: 34, lod1: 100, far: 700, fur: 7,  reflect: 0.35, bloom: true,  rays: true,  vmShadow: true,  particles: 0.7,  aniso: 4 },
  high:   { px: 1.25, msaa: 4, shadow: 2048, shadowR: 75, shadowEvery: 1, grass: 52000, grassR: 48, lod0: 48, lod1: 140, far: 1100, fur: 12, reflect: 0.5, bloom: true,  rays: true,  vmShadow: true,  particles: 1,    aniso: 8 },
  ultra:  { px: 1.75, msaa: 4, shadow: 4096, shadowR: 95, shadowEvery: 1, grass: 90000, grassR: 62, lod0: 65, lod1: 180, far: 1600, fur: 18, reflect: 0.75, bloom: true, rays: true,  vmShadow: true,  particles: 1.4,  aniso: 16 },
};
const ORDER = Object.keys(TIERS);
export function createQuality(G) {
  const Q = { tier: 'high', auto: true, scale: 1, mobile: false, ...TIERS.high };
  Q.set = (tier, auto = false, scale = 1) => { Object.assign(Q, TIERS[tier], { tier, auto, scale }); if (auto) { G.save.data.settings.found = tier; G.save.flush(); } G.events.emit('quality', Q); Q.resize(); };
  Q.detect = () => {
    const ua = navigator.userAgent || ''; Q.mobile = /Android|iPhone|iPad|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
    let gpu = ''; try { const gl = G.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch { /* fine */ }
    Q.gpu = gpu; const strong = /RTX|RX (6|7|8|9)\d{3}|Apple M\d|GTX 1[06]\d0|Radeon Pro|Arc/i.test(gpu), weak = /Intel(?!.*(Iris|Arc|Xe))|UHD|HD Graphics|SwiftShader|llvmpipe|Mali-[GT][3-6]|Adreno \(TM\) [3-5]/i.test(gpu);
    let t = Q.mobile ? (weak ? 'low' : 'medium') : strong ? 'high' : weak ? 'low' : 'medium'; const last = G.save.data.settings.found; if (TIERS[last]) t = last; /* what suited this machine the last time */ const want = G.params.get('q'); if (want && TIERS[want]) t = want; Object.assign(Q, TIERS[t], { tier: t });
  };
  Q.pixelRatio = () => Math.min(Q.px * (Q.mobile ? 1.5 : 1), Math.max(0.5, window.devicePixelRatio || 1)) * Q.scale; // phones have few CSS pixels
  /** Follows the window, or Q.film = {w, h} in real pixels while a video is being shot behind a closed page. */
  Q.resize = () => { const f = Q.film, w = f ? f.w : innerWidth || 1280, h = f ? f.h : innerHeight || 720; if (!f) { G.width = w; G.height = h; } G.renderer.setPixelRatio(f ? 1 : Q.pixelRatio()); G.renderer.setSize(w, h, false); if (G.camera) { G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); } if (G.vm) { G.vm.camera.aspect = w / h; G.vm.camera.updateProjectionMatrix(); } if (!f) G.events.emit('resize', { w, h, pr: Q.pixelRatio() }); };
  /** Time a few real frames while loading and settle on a tier before anybody sees the game. `draw` renders one typical frame. */
  Q.bench = (draw) => {
    if (!Q.auto || G.params.has('q')) return; const gl = G.renderer.getContext(), px = new Uint8Array(4), order = ['low', 'medium', 'high'], top = Q.mobile ? 1 : 2, slow = Q.mobile ? 11 : 12.5, fast = Q.mobile ? 3.2 : 4.6;
    const once = () => { const t = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }; const measure = () => { once(); const t = []; for (let i = 0; i < 5; i++) { t.push(once()); if (t[i] > 70) return t[i]; } return t.sort((a, b) => a - b)[2]; };
    for (let k = 0; k < 2; k++) { const ms = (Q.ms = measure()), i = order.indexOf(Q.tier); if (ms > slow && i > 0) Q.set(order[Math.max(0, i - (ms > slow * 2.6 ? 2 : 1))], true); else if (!k && ms < fast && i < top) Q.set(order[i + 1], true); else break; } if (Q.tier === 'low' && Q.ms > 24) { Q.scale = 0.7; Q.resize(); }
  };
  let acc = 0, busy = 0, n = 0, bad = 0, good = 0, rest = 0, tried = 0, raised = -99, pace = 16.7, full = 0, due = null;
  const scale = (k) => { Q.scale = clamp(k, 0.7, 1); Q.resize(); }, simpler = () => { const t = due; due = null; Q.set(t, true, 0.85); };
  /**
   * Feed real frame times, and how much of the last one our own code took (both in seconds). Too slow: fewer pixels at once, as many fewer as
   * it takes. If that is not enough, a simpler tier, but not in the middle of a charge: its shaders take a moment to compile. When things calm
   * down, a little sharper again, with a longer wait after every attempt that failed. A screen that shows thirty pictures a second whatever we
   * do is not slow, it is a phone saving its battery: that becomes the pace to keep.
   */
  Q.tick = (rdt, work = 0) => {
    if (!Q.auto || Q.hold || Q.film || G.params.has('q') || document.hidden || rdt > 0.25) return;
    if (due && G.state !== 'play') return simpler();
    acc += rdt; busy += work; if (++n < 12 || acc < 1.2) return;
    const ms = (acc / n) * 1000, ours = busy / acc; acc = busy = n = 0; rest -= 1.2; if (ms < pace * 0.8) pace = 16.7;
    if (ms > pace * 1.29) { bad += ms > pace * 2 ? 2 : 1; good = 0; } else if (ms < pace * 1.07) { good++; bad = 0; } else { bad = Math.max(0, bad - 1); good = 0; }
    if (bad >= 2) {
      bad = 0; if (G.real - raised < 12) rest = 45 * ++tried;
      if (Q.scale > 0.98) full = ms;
      if (Q.scale > 0.72) scale(Q.scale * Math.min(0.9, Math.sqrt((pace * 1.05) / ms)));
      else if (full && ms > full * 0.94 && ours < 0.5) { pace = ms; full = 0; scale(1); } else if (Q.tier !== 'low') { due = ORDER[ORDER.indexOf(Q.tier) - 1]; if (ms > pace * 2.6) simpler(); }
    } else if (good >= 6 && Q.scale < 1 && rest <= 0) { good = 0; raised = G.real; due = null; scale(Q.scale + 0.08); }
  };
  return Q;
}
