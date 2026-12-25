// Small DOM kit for the interface: build elements, write only what changed, and drive every screen by mouse, touch, keys or gamepad.

/** Typewriter quotes into printer's quotes, and a number keeps its unit on the same line. */
export const curl = (s) => (typeof s !== 'string' ? s : s.replace(/(\d) (m|kg|km\/h)\b/g, '$1\u00a0$2').replace(/(^|[\s(\u201c])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(^|[\s(\u201c])'/g, '$1\u2018').replace(/'/g, '\u2019'));
/** el('button.big.main', {onclick, title}, 'Play', otherNode). Strings become text nodes, never markup. */
export function el(spec, ...kids) {
  const [tag, ...cls] = spec.split('.'); const n = document.createElement(tag || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const k of kids.flat()) {
    if (k === null || k === undefined || k === false) continue;
    if (typeof k !== 'object' || k instanceof Node) { n.append(curl(k)); continue; }
    for (const p in k) { const v = k[p]; if (p.startsWith('on')) n.addEventListener(p.slice(2), v); else if (typeof v === 'string' || typeof v === 'number') n.setAttribute(p, v); else if (v === true) n.setAttribute(p, ''); }
  }
  return n;
}
/** Cached writers. Reading them back never touches layout. */
export function text(n, s) { if (n._t !== s) { n._t = s; n.textContent = curl(s); } }
export function cls(n, name, on) { const m = (n._c ??= {}); on = !!on; if (m[name] !== on) { m[name] = on; n.classList.toggle(name, on); } }
export function sty(n, prop, v) { const m = (n._s ??= {}); if (m[prop] !== v) { m[prop] = v; n.style.setProperty(prop, v); } }

const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
/** True when the player asked their system for less motion. */
export const reduced = () => calm.matches;
/** Fire-and-forget keyframes on transform/opacity. With reduced motion only the last frame's opacity story is kept. */
export function play(n, frames, o) {
  if (!n.animate) return null; const opt = typeof o === 'number' ? { duration: o } : o;
  if (calm.matches) frames = frames.map((f) => (f.opacity === undefined ? { opacity: 1 } : { opacity: f.opacity, offset: f.offset }));
  const a = n.animate(frames, { easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both', ...opt }); return a;
}
export const px = (v) => v.toFixed(1) + 'px';

const FOCUS = 'button:not([disabled]),input:not([disabled]),[tabindex="0"]';
/** Modal screens: a stack, with focus movement by arrows, WASD, d-pad or stick, and Esc / B to go back. */
export function createScreens(G, host) {
  const stack = [], pad = { prev: {}, t: 0, dir: '' }; const top = () => stack[stack.length - 1];
  const list = (s) => [...s.node.querySelectorAll(FOCUS)].filter((n) => n.offsetParent !== null && !n.closest('[hidden]'));
  const usingKeys = (on) => host.classList.toggle('keys', on);

  function move(dir) {
    const s = top(); if (!s) return; const all = list(s); if (!all.length) return; usingKeys(true); const cur = all.includes(document.activeElement) ? document.activeElement : null; if (!cur) { (s.first && all.includes(s.first) ? s.first : all[0]).focus(); return; }
    if (cur.type === 'range' && (dir === 'left' || dir === 'right')) { const d = +cur.step || 1; cur.value = +cur.value + (dir === 'left' ? -d : d) * 2; cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const c = cur.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2; let best = null, bs = 1e9;
    for (const n of all) {
      if (n === cur) continue; const r = n.getBoundingClientRect(); const horiz = dir === 'left' || dir === 'right'; const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y; const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy; if (along < 4) continue;
      const gap = horiz ? Math.max(0, Math.abs(dy) - (r.height + c.height) / 2) : Math.max(0, Math.abs(dx) - (r.width + c.width) / 2); const score = along + gap * 3 + Math.abs(horiz ? dy : dx) * 0.25; if (score < bs) { bs = score; best = n; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); G.events.emit('ui', { what: 'move' }); }
  }
  const act = () => { const s = top(), n = document.activeElement; if (!s) return; if (n && s.node.contains(n) && n.matches(FOCUS)) n.click(); else s.first?.click(); };

  addEventListener('keydown', (e) => {
    const s = top(); if (!s || e.metaKey || e.ctrlKey || e.altKey) return; const typing = e.target?.matches?.('input[type=text],textarea:not([readonly])');
    if (typing && e.code !== 'Escape' && e.code !== 'Enter' && e.code !== 'Tab' && e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
    if (e.code === 'Tab') { const all = list(s); if (!all.length) return; usingKeys(true); const i = all.indexOf(document.activeElement); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
    else if (s.key?.(e.code, e)) { /* the screen used it */ }
    else if (e.code === 'Escape') { if (typing) e.target.blur(); else if (!e.repeat) s.back?.(); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') move('up'); else if (e.code === 'ArrowDown' || e.code === 'KeyS') move('down'); else if (e.code === 'ArrowLeft' || e.code === 'KeyA') move('left'); else if (e.code === 'ArrowRight' || e.code === 'KeyD') move('right');
    else if (e.code === 'Enter' && typing) { e.target.blur(); s.first?.focus(); }
    else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') { if (!e.repeat) { usingKeys(true); act(); } }
    else { e.stopImmediatePropagation(); return; }
    // Keys that work a screen must not also reach the moose underneath it.
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  host.addEventListener('pointerdown', () => usingKeys(false));

  const bye = (s, soft) => { if (!soft || reduced()) { s.node.remove(); return; } s.node.classList.add('leaving'); s.node.inert = true; setTimeout(() => s.node.remove(), 260); };
  const PAD_DIR = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
  const read = () => { const g = navigator.getGamepads?.()?.[0], now = {}; if (!g) return now; g.buttons.forEach((b, i) => { if (b.pressed) now[i] = true; }); const x = g.axes[0] || 0, y = g.axes[1] || 0; if (Math.max(Math.abs(x), Math.abs(y)) > 0.6) now[Math.abs(x) > Math.abs(y) ? (x > 0 ? 15 : 14) : y > 0 ? 13 : 12] = true; return now; };
  return {
    get open() { return stack.length > 0; }, get top() { return top(); },
    /** Drop everything that is showing. soft = let the pages fade out. */
    clear(soft) { for (const s of stack.splice(0)) bye(s, soft); if (soft) document.activeElement?.blur?.(); },
    /** s = {node, first, back(), update(rdt), key(code) -> true when used, pad(button) -> true when used}. Returns a function that closes it. */
    show(s) {
      s.node.classList.add('screen'); s.was = document.activeElement; host.append(s.node); stack.push(s); pad.prev = read(); (s.first || list(s)[0])?.focus({ preventScroll: true });
      return () => { const i = stack.indexOf(s); if (i < 0) return; stack.splice(i, 1); bye(s, true); const t = top(); if (t) (t.node.contains(s.was) ? s.was : t.first)?.focus({ preventScroll: true }); else document.activeElement?.blur?.(); };
    },
    update(rdt) {
      for (const q of stack) q.update?.(rdt); const s = top(); if (!s) return; const now = read(), was = pad.prev; pad.prev = now; let dir = ''; for (const b in PAD_DIR) if (now[b]) dir = PAD_DIR[b];
      if (dir) { if (dir !== pad.dir) { pad.t = 0.34; move(dir); } else if ((pad.t -= rdt) <= 0) { pad.t = 0.12; move(dir); } } pad.dir = dir;
      for (const b in now) { if (was[b] || PAD_DIR[b]) continue; usingKeys(true); if (s.pad?.(+b)) break; if (b === '0') { act(); break; } if (b === '1' || (b === '9' && s.back)) { s.back?.(); break; } }
    },
  };
}
