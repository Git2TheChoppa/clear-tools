// Thumbs. Left half: a stick that appears where you put your thumb. Right half: drag to look, with the buttons under the other thumb.
// Every hold button also steers while you drag on it, so you can aim a charge with the finger that is holding it.
import { clamp } from '../core/math.js';
import { el, text, sty, cls } from './dom.js';
import { icon } from './icons.js';
import { hoofPad } from './steps.js';

const REACH = 54, LOOK = 0.0052;
export function createTouch(G) {
  const I = G.input; const base = el('div.stick', el('i'), el('b')), left = el('div.half.left', base), right = el('div.half.right'); const node = el('div.thumbs', left, right); const btns = {};
  const look = (e, m) => { const dx = clamp(e.clientX - m.x, -90, 90), dy = clamp(e.clientY - m.y, -90, 90); m.x = e.clientX; m.y = e.clientY; I.addLook(dx * LOOK * I.sens, dy * LOOK * 0.8 * I.sens * (I.invertY ? -1 : 1)); };
  const grab = (n, e) => { try { n.setPointerCapture(e.pointerId); } catch { /* already gone */ } };

  // ---- stick ----
  const st = { id: null, x: 0, y: 0, fast: false }; const knob = base.lastChild;
  const stick = (e) => {
    let dx = e.clientX - st.x, dy = e.clientY - st.y; const d = Math.hypot(dx, dy) || 1; if (d > REACH * 1.25) { const k = (d - REACH * 1.25) / d; st.x += dx * k; st.y += dy * k; dx = e.clientX - st.x; dy = e.clientY - st.y; sty(base, 'transform', `translate(${st.x}px,${st.y}px)`); }
    const m = Math.min(1, d / REACH), ux = dx / d, uy = dy / d; I.setMove(ux * m, -uy * m); sty(knob, 'transform', `translate(${(ux * m * REACH).toFixed(1)}px,${(uy * m * REACH).toFixed(1)}px)`); const fast = st.fast ? m > 0.8 : d > REACH * 1.02; if (fast !== st.fast) { st.fast = fast; if (fast) I.press('sprint', 'stick'); else I.release('sprint', 'stick'); cls(base, 'fast', fast); }
  };
  const letGo = () => { if (st.id === null) return; st.id = null; st.fast = false; I.setMove(0, 0); I.release('sprint', 'stick'); cls(base, 'live', false); cls(base, 'fast', false); sty(knob, 'transform', 'none'); if (!base._c?.fixed) sty(base, 'transform', 'none'); };
  left.addEventListener('pointerdown', (e) => { if (st.id !== null) return; I.device = 'touch'; st.id = e.pointerId; grab(left, e); if (base._c?.fixed) { const r = base.getBoundingClientRect(); st.x = r.left; st.y = r.top; } else { st.x = e.clientX; st.y = e.clientY; sty(base, 'transform', `translate(${st.x}px,${st.y}px)`); } cls(base, 'live', true); stick(e); });
  left.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) stick(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) left.addEventListener(k, (e) => { if (e.pointerId === st.id) letGo(); });

  // ---- look ----
  const eye = { id: null, x: 0, y: 0 };
  right.addEventListener('pointerdown', (e) => { if (mode === 'fighting') { I.device = 'touch'; I.tap('jump'); return; } if (eye.id !== null) return; I.device = 'touch'; eye.id = e.pointerId; eye.x = e.clientX; eye.y = e.clientY; grab(right, e); }); right.addEventListener('pointermove', (e) => { if (e.pointerId === eye.id) look(e, eye); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) right.addEventListener(k, (e) => { if (e.pointerId === eye.id) eye.id = null; });

  // ---- buttons ----
  /** mode: hold (press while touched), tap, toggle */
  function button(id, action, glyph, label, mode = 'hold') {
    const cap = el('span', label), n = el('button.tb.' + id, { type: 'button', 'aria-label': label, tabindex: '-1' }, icon(glyph), cap), m = { id: null, x: 0, y: 0 }; btns[id] = { n, cap, action };
    /** Letting go is a decision. A finger that the phone takes away for reasons of its own is not: a wind-up is dropped, not fired. */
    const end = (e) => { if (e && e.pointerId !== m.id) return; if (m.id === null) return; m.id = null; cls(n, 'held', false); if (e?.type === 'pointercancel' && action === 'attack' && G.player.winding) { G.player.winding = false; G.player.windup = 0; } if (mode === 'hold') I.release(action, 'touch'); };
    n.addEventListener('pointerdown', (e) => { if (m.id !== null) return; e.preventDefault(); I.device = 'touch'; m.id = e.pointerId; m.x = e.clientX; m.y = e.clientY; grab(n, e); cls(n, 'held', true); if (mode === 'toggle') { if (I.down(action)) I.release(action, 'touch'); else I.press(action, 'touch'); } else if (mode === 'tap') I.tap(action); else I.press(action, 'touch'); });
    n.addEventListener('pointermove', (e) => { if (e.pointerId !== m.id || mode !== 'hold') return; if (fighting()) { if (id === 'charge') { const r = btns.dodge.n.getBoundingClientRect(), on = e.clientX > r.left - 6 && e.clientX < r.right - 4 && e.clientY > r.top - 40 && e.clientY < r.bottom + 40; if (on && !m.over) I.tap('jump'); m.over = on; } } else look(e, m); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) n.addEventListener(k, end); node.append(n); return n;
  }
  button('charge', 'attack', 'rack', 'Charge'); button('sniff', 'sniff', 'nose', 'Sniff'); button('kick', 'kick', 'kick', 'Kick', 'tap'); button('sneak', 'sneak', 'sneak', 'Sneak', 'toggle'); button('bellow', 'bellow', 'bellow', 'Bellow', 'tap'); button('use', 'use', 'hoof', 'Eat'); button('menu', 'pause', 'pause', 'Pause', 'tap'); button('chart', 'map', 'map', 'Map', 'tap'); button('snap', 'photo', 'camera', 'Selfie', 'tap'); button('dodge', 'jump', 'hoof', 'Dodge', 'tap');
  const circle = (host) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), c = document.createElementNS(NS, 'circle'); s.setAttribute('viewBox', '0 0 72 72'); s.setAttribute('class', 'ring'); for (const [k, v] of [['cx', 36], ['cy', 36], ['r', 33], ['pathLength', 100]]) c.setAttribute(k, v); s.append(c); host.append(s); return c; }, ring = circle(btns.use.n), wind = circle(btns.charge.n);

  // ---- the dance: two hoof pads ----
  const pads = el('div.pads'), feet = []; for (const s of [-1, 1]) { const f = hoofPad(s, 'button.pad', { type: 'button', 'aria-label': s < 0 ? 'Left hoof' : 'Right hoof', tabindex: '-1' }, icon('hoof'), el('span', s < 0 ? 'Left' : 'Right')), n = f.node; feet.push(f); let id = null; n.addEventListener('pointerdown', (e) => { e.preventDefault(); I.device = 'touch'; id = e.pointerId; grab(n, e); I.setMove(s, 0); cls(n, 'held', true); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) n.addEventListener(k, (e) => { if (e.pointerId !== id) return; id = null; cls(n, 'held', false); if (Math.sign(I.vmove.x) === s) I.setMove(0, 0); }); pads.append(n); } node.append(pads);

  // The page itself must never scroll, zoom or open a callout while you play.
  for (const k of ['gesturestart', 'dblclick', 'contextmenu']) node.addEventListener(k, (e) => e.preventDefault()); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll,input') && e.cancelable) e.preventDefault(); }, { passive: false });
  // An iPhone answers a tap that is followed by a hold with its text magnifier, whatever the style sheet says, and the magnifier takes the finger away from the game. Only refusing the touch itself prevents that. The pointer events used above arrive all the same.
  const refuse = (e) => { if (e.cancelable && (node.contains(e.target) || (G.state === 'play' && !e.target.closest?.('.scroll,input,button,a')))) e.preventDefault(); }; for (const k of ['touchstart', 'touchend']) document.addEventListener(k, refuse, { passive: false, capture: true });
  let mode = '', teach = ''; const fighting = () => mode === 'fighting';
  return {
    node, btns, /** Pulse the button a hint is about. */ teach(action) { teach = action || ''; },
    update(on) {
      const touch = I.device === 'touch'; cls(node, 'on', on && touch); if (!on || !touch) { if (st.id !== null) letGo(); return; }
      const H = G.hud, P = G.player, m = H.court ? 'dancing' : H.fight ? 'fighting' : ''; if (m !== mode) { cls(node, 'dancing', m === 'dancing'); cls(node, 'fighting', m === 'fighting'); if (m === 'dancing' || mode === 'dancing') letGo(); for (const f of feet) f.reset(); mode = m; for (const k of ['charge', 'dodge']) for (const c of ['big', 'dim']) cls(btns[k].n, c, false); }
      if (m === 'fighting') { const c = H.fight.cue; cls(btns.dodge.n, 'big', c === 'dodge'); cls(btns.charge.n, 'dim', c === 'dodge'); cls(btns.charge.n, 'big', !!c && c !== 'dodge'); cls(btns.dodge.n, 'dim', !!c && c !== 'dodge'); sty(wind, 'stroke-dashoffset', (100 - 100 * clamp(H.fight.ring)).toFixed(0)); } const p = H.prompt; cls(btns.use.n, 'on', !!p); if (p) { text(btns.use.cap, p.label); sty(ring, 'stroke-dashoffset', (100 - 100 * clamp(p.progress || 0)).toFixed(0)); } if (m === 'dancing') for (const f of feet) f.show(H.court); const toss = P.charging && !H.fight, cue = H.rally?.cue || H.ask?.cue, fetch = !m && H.fetch; text(btns.charge.cap, toss ? 'Toss' : cue === 'now' ? 'Tap' : cue === 'hold' ? 'Hold' : cue === 'go' ? 'Let go!' : 'Charge'); cls(btns.charge.n, 'now', toss || cue === 'now'); cls(btns.charge.n, 'ripe', !!cue); text(btns.bellow.cap, fetch ? 'Fetch' : 'Bellow'); cls(btns.bellow.n, 'ripe', !!fetch); cls(btns.bellow.n, 'new', !!fetch?.fresh); cls(btns.sneak.n, 'held', I.down('sneak')); cls(btns.snap.n, 'on', !!G.selfie?.phone); for (const k in btns) cls(btns[k].n, 'teach', teach === btns[k].action);
    },
  };
}
