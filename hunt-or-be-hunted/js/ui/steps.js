// The dance, as two hooves: a ring closes round the one that is next, and when it touches, that is the beat. On glass they are the two pads under your thumbs, elsewhere they carry the keys.
import { clamp, smooth } from '../core/math.js';
import { el, cls, sty, play } from './dom.js';

const WAY = 1.7;                                                              // beats before its time that a ring appears

/** One hoof. side: -1 left, 1 right. ...kids: what is drawn on it. tag: 'button.pad' or 'div.pad'. */
export function hoofPad(side, tag, attrs, ...kids) {
  const near = [el('i.near'), el('i.near')], node = el(tag, attrs, ...near, ...kids); let last = null, on = false;
  return { node, side,
    /** q: G.hud.court, now: seconds on the wall clock. */
    show(q) {
      const span = (WAY * 60) / (q.bpm || 84), mine = (q.beats || []).filter((b) => b.side === side), next = mine.filter((b) => !b.state && b.t - q.time < span), first = (q.beats || []).find((b) => !b.state), done = mine.filter((b) => b.state).pop(), hot = q.phase !== 'won' && q.phase !== 'lost' && !!next[0] && next[0] === first && next[0].t - q.time < 0.2;
      near.forEach((n, i) => { const b = next[i], k = b && q.phase !== 'won' && q.phase !== 'lost' ? clamp(1 - (b.t - q.time) / span) : 0; sty(n, 'opacity', (smooth(0, 0.35, k) * (i ? 0.5 : 1)).toFixed(2)); sty(n, 'transform', `scale(${(1 + 1.05 * (1 - k)).toFixed(3)})`); });
      if (hot !== on) { on = hot; cls(node, 'now', on); } if (done && done !== last) { last = done; play(node, done.state === 'hit' ? [{ transform: 'scale(1.2)', background: '#ffe2c4' }, { transform: 'scale(1)' }] : [{ transform: 'translateX(-.4em)', background: '#3b4640' }, { transform: 'translateX(.35em)', offset: 0.35 }, { transform: 'translateX(-.2em)', offset: 0.7 }, { transform: 'none' }], 260); }
    },
    reset() { last = null; on = false; cls(node, 'now', false); },
  };
}
