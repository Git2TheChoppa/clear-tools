// Unified input: keyboard + mouse (pointer lock, with drag-look fallback), gamepad, and virtual controls that the touch HUD drives.
// Actions: attack sniff sprint sneak jump kick use bellow map pause photo
import { clamp } from './math.js';
const KEYS = { ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'sneak', Space: 'jump', KeyF: 'kick', KeyE: 'use', KeyQ: 'bellow', KeyM: 'map', Tab: 'map', Escape: 'pause', KeyP: 'pause', KeyV: 'photo', KeyR: 'sniff', Enter: 'attack' };
export function createInput(G, canvas) {
  const held = new Set(), just = new Set(), up = new Set(), src = new Map(); const keys = new Set(), taps = new Map();
  const I = {
    move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, sens: 1, invertY: false, locked: false, device: matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse', enabled: false, vmove: { x: 0, y: 0 }, _look: { x: 0, y: 0 }, lookVel: { x: 0, y: 0 }, bot: null,
    spent: false, // a slow frame is played in several slices: a click belongs to the first
    down: (a) => held.has(a), pressed: (a) => just.has(a) && !I.spent, released: (a) => up.has(a) && !I.spent,
    /** Virtual buttons (touch HUD, bots, tests). */
    press(a, from = 'virtual') { let s = src.get(a); if (!s) src.set(a, (s = new Set())); s.add(from); if (!held.has(a)) { held.add(a); just.add(a); G.events.emit('input:' + a); } },
    release(a, from = 'virtual') { const s = src.get(a); s?.delete(from); if (held.has(a) && !(s?.size)) { held.delete(a); up.add(a); } },
    tap(a) { I.press(a, 'tap'); taps.set(a, 1); },
    setMove(x, y) { I.vmove.x = x; I.vmove.y = y; }, addLook(dx, dy) { I._look.x += dx; I._look.y += dy; },
    releaseAll() { for (const a of [...held]) { src.get(a)?.clear(); held.delete(a); up.add(a); } keys.clear(); I.vmove.x = I.vmove.y = 0; G.events.emit('input:drop'); },
    /** Ask for pointer lock. Must be called from a click. Where it is refused the plain mouse steers instead, turning further at the window's edges. */
    lock() { if (I.device === 'touch' || I.locked) return; try { const p = canvas.requestPointerLock?.(); p?.catch?.(refused); if (!canvas.requestPointerLock) refused(); } catch { refused(); } },
    unlock() { try { document.exitPointerLock?.(); } catch { /* fine */ } },
    /** Called once per frame before gameplay. */
    begin() {
      if (I.noLock && live() && cursor.in && I.device === 'mouse') { const e = (v) => (v < 0.12 ? (v - 0.12) / 0.12 : v > 0.88 ? (v - 0.88) / 0.12 : 0); I._look.x += e(cursor.x) * 2.6 * G.rdt; I._look.y += e(cursor.y) * 1.1 * G.rdt * (I.invertY ? -1 : 1); }
      I.look.x = I._look.x; I.look.y = I._look.y; I._look.x = I._look.y = 0;
      let x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      x += I.vmove.x; y += I.vmove.y; pollPad((px, py) => { x += px; y += py; });
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } I.move.x = x; I.move.y = y;
      I.bot?.(I);
    },
    /** Called once per frame after gameplay. */
    end() { just.clear(); up.clear(); for (const [a, n] of taps) if (n > 0) taps.set(a, n - 1); else { taps.delete(a); I.release(a, 'tap'); } },
  };
  const live = () => I.enabled; const cursor = { x: 0, y: 0, in: false };
  /** Browsers also refuse for a second after Esc. Only a page that never got the lock switches to the free cursor. */
  function refused() { if (!I.everLocked) I.noLock = true; }
  addEventListener('keydown', (e) => { if (e.target?.matches?.('input,textarea,select')) return; if (e.code === 'Tab' && live()) e.preventDefault(); if (e.metaKey || e.ctrlKey || e.altKey) return; if (live() && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault(); if (e.repeat) return; I.device = 'mouse'; keys.add(e.code); const a = KEYS[e.code]; if (a) I.press(a, e.code); });
  addEventListener('keyup', (e) => { keys.delete(e.code); const a = KEYS[e.code]; if (a) I.release(a, e.code); });
  addEventListener('blur', () => I.releaseAll());
  let drag = null;
  canvas.addEventListener('mousedown', (e) => { if (!live()) return; I.device = 'mouse'; const free = I.noLock; if (!I.locked) I.lock(); drag = { x: e.clientX, y: e.clientY }; if (I.locked || free) I.press(e.button === 2 ? 'sniff' : e.button === 1 ? 'kick' : 'attack', 'm' + e.button); e.preventDefault(); });
  addEventListener('mouseup', (e) => { drag = null; I.release(e.button === 2 ? 'sniff' : e.button === 1 ? 'kick' : 'attack', 'm' + e.button); });
  addEventListener('mouseout', (e) => { if (!e.relatedTarget) cursor.in = false; });
  addEventListener('mousemove', (e) => { cursor.x = e.clientX / innerWidth; cursor.y = e.clientY / innerHeight; cursor.in = true; if (!live()) return; if (I.locked) { const mx = clamp(e.movementX, -160, 160), my = clamp(e.movementY, -160, 160); I._look.x += mx * 0.0021 * I.sens; I._look.y += my * 0.0021 * I.sens * (I.invertY ? -1 : 1); } else if (I.noLock || drag) { const mx = clamp(e.movementX, -160, 160), my = clamp(e.movementY, -160, 160); I._look.x += mx * 0.004 * I.sens; I._look.y += my * 0.004 * I.sens * (I.invertY ? -1 : 1); } });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => { const was = I.locked; I.locked = document.pointerLockElement === canvas; if (I.locked) { I.everLocked = true; I.noLock = false; } if (was && !I.locked) { I.releaseAll(); G.events.emit('input:unlock'); } });
  document.addEventListener('pointerlockerror', refused);
  addEventListener('touchstart', () => { I.device = 'touch'; }, { passive: true });
  const padPrev = {}; let pads = () => navigator.getGamepads?.() || [];
  const PAD = { 7: 'attack', 6: 'sniff', 0: 'jump', 1: 'sneak', 2: 'use', 3: 'bellow', 5: 'kick', 4: 'kick', 10: 'sprint', 8: 'map', 9: 'pause', 12: 'photo' };
  function pollPad(add) { let g = null; try { for (const p of pads()) g ||= p; } catch { pads = () => []; /* a frame that may not use gamepads throws on every look */ } if (!g) return; const dz = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84); add(dz(g.axes[0] || 0), -dz(g.axes[1] || 0)); const lx = dz(g.axes[2] || 0), ly = dz(g.axes[3] || 0); if (lx || ly) I.device = 'pad'; I.look.x += lx * Math.abs(lx) * 3.3 * G.rdt * I.sens; I.look.y += ly * Math.abs(ly) * 2.2 * G.rdt * I.sens * (I.invertY ? -1 : 1); for (const b in PAD) { const on = g.buttons[b]?.pressed || g.buttons[b]?.value > 0.4; if (on && !padPrev[b]) { I.device = 'pad'; I.press(PAD[b], 'pad' + b); } else if (!on && padPrev[b]) I.release(PAD[b], 'pad' + b); padPrev[b] = on; } }
  return I;
}
