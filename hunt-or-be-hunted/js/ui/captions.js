// Subtitles. The narrator gets the lower third in a book face; everyone else gets one line underneath with their name on it.
// They take turns: he lets people finish, whatever has been read makes room, and he says nothing while somebody is in the air.
// Nobody is printed over the face of somebody who is just taking off, or over the title.
import { clamp } from '../core/math.js';
import { el, text, sty, cls, play } from './dom.js';
import { icon } from './icons.js';

const PATIENCE = 2.5; // seconds he waits for somebody to finish talking
const CLOSE = 6, TITLE = 2.7; // metres to the one in the air, and seconds of title, during which a line waits
export function createCaptions(G) {
  const voice = el('p.narrator', { 'aria-live': 'polite' }), talk = el('div.talk'), node = el('div.captions', voice, talk); const E = G.events, S = () => G.save.data.settings; let queue = [], now = null, line = null, hush = 0, aloft = null, title = 0;
  const enough = () => { now = null; cls(voice, 'on', false); };

  E.on('narrate', ({ text: t, hold, delay = 0 }) => { if (!t) return; queue.push({ t, delay, hold: hold || clamp(1.7 + t.length * 0.055, 3, 7) }); if (queue.length > 3) queue.shift(); });
  E.on('day:start', () => { talk.replaceChildren(); line = null; hush = 0; }); for (const e of ['day:end', 'title:slam']) E.on(e, () => { queue = []; enough(); }); E.on('title:slam', () => { title = TITLE; });
  E.on('launch:start', (r) => { if (r.by !== G.player) return; aloft = r; hush = 4; if (now?.t0 > 1) enough(); }); E.on('launch:end', ({ by }) => { if (by === G.player) hush = 0.6; });
  E.on('say', ({ who, text: t, kind }) => {
    if (!t || !S().subtitles) return; const p = who?.pos, d = p ? Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z) : 0, scream = kind === 'scream'; if (d > (scream ? 160 : 75)) return;
    const left = el('i.side.l', icon('chevron')), right = el('i.side.r', icon('chevron')), n = el('p.line' + (scream ? '.scream' : ''), left, el('b', who?.name || 'Somebody'), el('span', t), right); if (now?.t0 > now?.hold * 0.65) enough(); talk.replaceChildren(n); const l = line = { n, who, d, left, right, from: G.real, until: G.real + clamp(1.3 + t.length * 0.055, 2.1, 5.5) }; sty(n, '--far', (1 - 0.35 * clamp((d - 12) / 50)).toFixed(2));
    play(n, scream ? [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.7 }, { opacity: 1, transform: 'none' }] : [{ opacity: 0, transform: 'translateY(.5em)' }, { opacity: 1, transform: 'none' }], scream ? 240 : 180); side(l);
  });
  function drop() { const { n } = line, a = play(n, [{ opacity: 1 }, { opacity: 0 }], 300); line = null; if (a) a.onfinish = () => n.remove(); else n.remove(); }
  /** An arrow on the side the voice comes from when the speaker is out of view. */
  function side(l) { const p = l.who?.pos, a = p && l.d > 4 && !l.who.removed && G.hud.angleTo ? G.hud.angleTo(p.x, p.z) : 0; cls(l.left, 'on', a < -0.62); cls(l.right, 'on', a > 0.62); }
  return {
    node, get narrating() { return !!now; },
    update(rdt) {
      const modal = G.state === 'modal', on = S().subtitles; cls(node, 'hide', modal); if (modal) return; const H = G.hud, f = H.fight?.phase, bout = !!f && f !== 'won' && f !== 'lost', hands = G.input.device === 'touch';
      // at the top while the lower third belongs to the one key that matters; with thumbs that word is at the top, so the lines stay low
      cls(node, 'up', !!H.court || (bout && !hands)); cls(node, 'bout', bout); cls(node, 'lift', !hands && !H.court && !f && !!(H.rally?.cue || H.ask?.cue)); if (f === 'fight' || f === 'lock' || f === 'done') { hush = Math.max(hush, 0.3); if (now?.t0 > 1) enough(); } cls(node, 'wall', G.state === 'mounted');
      hush -= rdt; for (const q of queue) q.delay -= rdt; const i = hush > 0 ? -1 : queue.findIndex((q) => q.delay <= (line ? -PATIENCE : 0));
      if (now && (now.t0 += rdt) > now.hold) enough(); if (i >= 0 && (!now || now.t0 > 1.4)) { if (line && G.real - line.from > 2) drop(); const q = queue.splice(i, 1)[0]; now = { ...q, t0: 0 }; if (on) { text(voice, q.t); cls(voice, 'on', true); } }
      title -= rdt; const b = aloft?.body?.com, late = title > 0 || (!!b && aloft.t < 1.2 && Math.hypot(b.x - G.player.pos.x, b.z - G.player.pos.z) < CLOSE); cls(talk, 'late', late);
      if (line) { if (late) line.until += rdt; if (G.real > line.until || line.who?.removed) drop(); else side(line); }
    },
  };
}
