// Subtitles. The narrator gets the lower third in a book face; everyone else gets a line underneath with their name on it.
import { clamp } from '../core/math.js';
import { el, text, sty, cls, play } from './dom.js';
import { icon } from './icons.js';

export function createCaptions(G) {
  const voice = el('p.narrator', { 'aria-live': 'polite' }), talk = el('div.talk'), node = el('div.captions', voice, talk); const E = G.events, S = () => G.save.data.settings; let queue = [], now = null, lines = [];

  E.on('narrate', ({ text: t, hold, delay = 0 }) => { if (!t) return; queue.push({ t, delay, hold: hold || clamp(1.7 + t.length * 0.055, 3, 7) }); if (queue.length > 3) queue.shift(); });
  E.on('day:start', () => { for (const l of lines) l.n.remove(); lines = []; }); for (const e of ['day:end', 'title:slam']) E.on(e, () => { queue = []; now = null; cls(voice, 'on', false); });
  E.on('say', ({ who, text: t, kind }) => {
    if (!t || !S().subtitles) return; const p = who?.pos, d = p ? Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z) : 0, scream = kind === 'scream'; if (d > (scream ? 160 : 75)) return;
    // one line per speaker, two at a time, screams first in the queue for the exit
    const old = lines.findIndex((l) => l.who === who && l.who); if (old >= 0) drop(lines[old], true); while (lines.length >= 2) drop(lines.find((l) => !l.scream) || lines[0], true);
    const left = el('i.side.l', icon('chevron')), right = el('i.side.r', icon('chevron')), n = el('p.line' + (scream ? '.scream' : ''), left, el('b', who?.name || 'Somebody'), el('span', t), right); talk.append(n); const l = { n, who, scream, d, left, right, until: G.real + clamp(1.3 + t.length * 0.055, 2.1, 5.5) }; lines.push(l); sty(n, '--far', (1 - 0.35 * clamp((d - 12) / 50)).toFixed(2));
    play(n, scream ? [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.7 }, { opacity: 1, transform: 'none' }] : [{ opacity: 0, transform: 'translateY(.5em)' }, { opacity: 1, transform: 'none' }], scream ? 240 : 180); side(l);
  });
  function drop(l, fast) { lines = lines.filter((q) => q !== l); if (fast) { l.n.remove(); return; } const a = play(l.n, [{ opacity: 1 }, { opacity: 0 }], 300); if (a) a.onfinish = () => l.n.remove(); else l.n.remove(); }
  /** An arrow on the side the voice comes from when the speaker is out of view. */
  function side(l) { const p = l.who?.pos, a = p && l.d > 4 && !l.who.removed && G.hud.angleTo ? G.hud.angleTo(p.x, p.z) : 0; cls(l.left, 'on', a < -0.62); cls(l.right, 'on', a > 0.62); }
  return {
    node, get narrating() { return !!now; },
    update(rdt) {
      const modal = G.state === 'modal', on = S().subtitles; cls(node, 'hide', modal); if (modal) return; cls(node, 'up', !!(G.hud.fight || G.hud.court));
      for (const q of queue) q.delay -= rdt; const i = queue.findIndex((q) => q.delay <= 0);
      if (now && (now.t0 += rdt) > now.hold) { now = null; cls(voice, 'on', false); } if (i >= 0 && (!now || now.t0 > 1.4)) { const q = queue.splice(i, 1)[0]; now = { ...q, t0: 0 }; if (on) { text(voice, q.t); cls(voice, 'on', true); } }
      for (const l of lines.slice()) { if (G.real > l.until || l.who?.removed) drop(l); else side(l); }
    },
  };
}
