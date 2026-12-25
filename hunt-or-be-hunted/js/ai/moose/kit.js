// Small things every moose brain needs: timers that die with the day, one voice at a time, dust, steam.
import { fwdX, fwdZ } from '../../core/math.js';

const SURF = { grass: [0.34, 0.33, 0.18], forest: [0.25, 0.19, 0.12], road: [0.55, 0.49, 0.4], rock: [0.5, 0.48, 0.45], mud: [0.2, 0.15, 0.1], sand: [0.66, 0.58, 0.42], snow: [0.95, 0.97, 1] };

export function createKit(G) {
  const timers = [], said = new Map(); let floor = 0, mine = false, narrator = 0;
  // somebody else is talking: wait, unless it matters
  G.events.on('say', (e) => { if (!mine) floor = G.real + 0.7 + String(e.text).length * 0.045; });
  G.events.on('narrate', (e) => { narrator = G.real + (e.delay || 0) + Math.min(3, e.hold || 3); });

  const K = {
    /** Call fn after t game seconds, unless the day ends or `who` has left by then. */
    later(t, fn, who = null) { timers.push({ t, fn, who }); },
    tick(dt) { for (let i = timers.length - 1; i >= 0; i--) { const q = timers[i]; if ((q.t -= dt) <= 0) { timers.splice(i, 1); if (!q.who?.removed) q.fn(); } } },
    clear() { timers.length = 0; floor = narrator = 0; },
    /** One line out of a list, one you have not heard yet, or else one of those you heard longest ago. force = even if somebody is talking. Returns whether it was said. */
    speak(a, lines, { force = false, far = 70, kind = 'moose', fill } = {}) {
      if (!lines?.length || a.removed || (a.far > far && !force) || (!force && (G.real < floor || G.real < narrator))) return false;
      const fresh = lines.filter((t) => !said.has(t)); let text = G.rng.pick(fresh.length ? fresh : lines.slice().sort((p, q) => said.get(p) - said.get(q)).slice(0, Math.ceil(lines.length / 3))); said.set(text, G.real);
      if (fill) { text = text.replace(/\{(\w+)\}/g, (_, k) => fill[k] ?? ''); text = text.replace(/(^|[.!?] )([a-z])/g, (_, p, c) => p + c.toUpperCase()); }
      mine = true; G.say(a, text, { kind }); mine = false; floor = G.real + 0.8 + text.length * 0.045; return true;
    },

    dust(x, z, n = 6, size = 0.6, speed = 1.6) {
      const T = G.terrain, s = T.surfaceAt(x, z, G.env.snowCover); if (s === 'water') return G.fx.splash(x, Math.max(0, T.waterHeightAt(x, z)), z, Math.min(1.6, n / 9));
      const y = T.heightAt(x, z), color = SURF[s] || SURF.grass; G.fx.burst({ x, y: y + 0.12, z, n, kind: 'puff', color, size, grow: 1.1, speed, up: 0.7, life: 0.9, alpha: s === 'snow' ? 0.8 : 0.36, gravity: -0.3 });
      if (n > 3) G.fx.burst({ x, y: y + 0.12, z, n: n * 0.7, kind: 'chip', color, size: 0.09, speed: speed * 2, up: 1.3, life: 0.8, gravity: -9, ground: true });
    },
    /** Breath from the nose of a big animal. */
    steam(a, n = 5, k = 1) { const fx = fwdX(a.yaw + a.headYaw), fz = fwdZ(a.yaw + a.headYaw), r = 1.95 * a.scale; G.fx.burst({ x: a.pos.x + fx * r, y: a.pos.y + 1.45 * a.scale, z: a.pos.z + fz * r, n, kind: 'smoke', color: [0.88, 0.9, 0.93], size: 0.2 * k, grow: 0.8, speed: 0.5, vx: fx * 2.4 * k, vz: fz * 2.4 * k, life: 0.8, alpha: 0.42 }); },
    /** Bits of antler. */
    chips(x, y, z, n = 10) { G.fx.burst({ x, y, z, n, kind: 'chip', color: [0.78, 0.68, 0.5], size: 0.07, speed: 5, up: 1.1, life: 0.9, gravity: -9, ground: true }); G.fx.burst({ x, y, z, n: n * 0.4, kind: 'spark', color: [1, 0.86, 0.6], size: 0.3, speed: 4, life: 0.16, lit: 0 }); },
    stars(a) { G.fx.burst({ x: a.pos.x + fwdX(a.yaw) * 1.3, y: a.pos.y + 2.3 * a.scale, z: a.pos.z + fwdZ(a.yaw) * 1.3, n: 5, kind: 'star', color: [1, 0.86, 0.35], size: 0.16, speed: 1.4, up: 0.6, life: 0.9, gravity: -1, lit: 0 }); },
    /** Hoofbeats: dust, and for something this heavy a little shake you feel before you turn round. */
    hooves(a, dt, weight = 1) {
      if (a.far > 60 || a.swimming || Math.abs(a.speed) < 0.4) return; const run = a.speed > 5; if ((a.stride -= Math.abs(a.speed) * dt) > 0) return; a.stride = run ? 2.6 : 1.1;
      const s = Math.sin(a.t * 40) > 0 ? 0.3 : -0.3, x = a.pos.x - fwdZ(a.yaw) * s, z = a.pos.z + fwdX(a.yaw) * s; if (run) { K.dust(x, z, 3, 0.55, 1.5); if (weight > 0.6) G.shake(0.3 * weight * Math.max(0, 1 - a.far / 26), 0.16); }
      G.ground.mark?.(x, z, a.yaw, 'hoof'); G.events.emit('moose:step', { x, z, surface: G.terrain.surfaceAt(x, z, G.env.snowCover), loud: Math.min(1, Math.abs(a.speed) / 11) * weight, running: run, actor: a });
    },
  };
  return K;
}
