// "Hold E" things. Modules register interactables; the nearest reachable one becomes the HUD prompt.
import { wrapPi, dist2 } from '../core/math.js';
export function createInteract(G) {
  const list = new Set(), P = G.player; let cur = null, prog = 0, lock = false;
  const I = {
    list,
    /** {x,z,r, label, hold (s, 0 = tap), can():bool, tick(dt,progress), done(), prio, action='use'} pos may be a live object via `at`; track() runs first and may move it. Returns the item. */
    add(it) { list.add(it); return it; }, remove(it) { list.delete(it); if (cur === it) cur = null; },
    get current() { return cur; }, get progress() { return prog; },
    update(dt) {
      let best = null, bs = 1e9; if (P.alive && !P.locked && !P.charging && G.state === 'play') for (const it of list) { it.track?.(); const x = it.at ? it.at.x : it.x, z = it.at ? it.at.z : it.z, d = dist2(x, z, P.pos.x, P.pos.z); if (d > it.r) continue; if (it.can && !it.can()) continue; const a = Math.abs(wrapPi(Math.atan2(-(x - P.pos.x), -(z - P.pos.z)) - P.yaw)); if (d > 1.2 && a > 1.25) continue; const s = d + a * 1.4 - (it.prio || 0) * 3; if (s < bs) { bs = s; best = it; } }
      if (best !== cur) { cur = best; prog = 0; lock = false; }
      const act = cur?.action || 'use'; if (!G.input.down(act)) { lock = false; prog = Math.max(0, prog - dt * 3); }
      if (cur && G.input.down(act) && !lock) { const h = cur.hold || 0; prog = h ? prog + dt / h : 1; cur.tick?.(dt, prog); if (prog >= 1) { const it = cur; prog = 0; lock = !it.repeat; it.done?.(); } }
      G.hud.prompt = cur ? { action: act, label: typeof cur.label === 'function' ? cur.label() : cur.label, hold: cur.hold || 0, progress: prog } : null; P.eatingNow = !!(cur?.eat && prog > 0);
    },
    clear() { list.clear(); cur = null; },
  };
  return I;
}
