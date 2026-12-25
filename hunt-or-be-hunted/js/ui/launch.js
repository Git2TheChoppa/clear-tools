// The number. Counts metres while somebody is in the air, follows them across the sky, and gets stamped when they land.
import * as THREE from 'three';
import { clamp, damp } from '../core/math.js';
import { el, text, sty, cls, play, reduced } from './dom.js';
import { wornMask } from './textures.js';
import { metres, landing, counter } from './words.js';

export function createLaunch(G) {
  const num = counter(), unit = el('span.unit', 'm'), big = el('div.metres', num.node, unit), who = el('div.who'), high = el('div.high'), stamp = el('div.stamp', 'Perfect'), notes = el('div.notes'), box = el('div.launch', who, el('div.numrow', big, stamp), high, notes), tape = el('div.tape');
  const P = G.player, E = G.events, v = new THREE.Vector3(); let burst = [], main = null, x = 0.5, y = 0.3, hold = 0, up = false, extra = []; stamp.style.maskImage = stamp.style.webkitMaskImage = wornMask();

  const reset = () => { burst = []; main = null; hold = 0; extra = []; cls(box, 'on', false); cls(box, 'landed', false); cls(box, 'perfect', false); };
  const note = (s, hot) => { if (extra.includes(s)) return; extra.push(s); const n = el('span' + (hot ? '.hot' : ''), s); notes.append(n); play(n, [{ opacity: 0, transform: 'translateY(.6em) scale(1.15)' }, { opacity: 1, transform: 'none' }], 260); };
  const perfect = () => { if (box._c?.perfect) return; cls(box, 'perfect', true); play(stamp, [{ opacity: 0, transform: 'rotate(-14deg) scale(2.6)' }, { opacity: 1, transform: 'rotate(-7deg) scale(.94)', offset: 0.7 }, { opacity: 1, transform: 'rotate(-7deg) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.5,0,.9,.6)' }); };
  /** Older results stay on a strip of tape at the side, so a five-man combo reads like a scoreboard. */
  const toTape = (r) => { const n = el('div', el('b', metres(r.dist)), el('span', r.name)); tape.append(n); play(n, [{ opacity: 0, transform: 'translateX(-1em)' }, { opacity: 1, transform: 'none' }], 300); n._until = G.real + 5.5; while (tape.children.length > 5) tape.firstChild.remove(); };

  E.on('launch:start', (r) => {
    if (r.by !== P) return; if (main && (main.done || hold > 0)) { if (burst.length < 2) toTape(main); reset(); }
    if (!burst.length) { notes.textContent = ''; hold = 0; up = false; x = 0.5; y = 0.3; } burst.push(r); if (!main) { main = r; cls(box, 'landed', false); cls(box, 'on', true); play(big, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 240); } if (r.perfect) perfect();
  });
  E.on('player:toss', ({ recs }) => { if (recs.some((r) => burst.includes(r))) perfect(); }); E.on('bowling', ({ rec }) => { if (burst.includes(rec)) note(rec.bowled > 1 ? `Bowled over ${rec.bowled}` : 'Bowled one over', true); });
  E.on('record', ({ d, r }) => { if (burst.includes(r) && d > 8) note('Personal best', true); }); E.on('challenge:beaten', ({ challenge }) => note(`Beat ${challenge.name}: ${metres(challenge.dist)}`, true)); E.on('combo', ({ n }) => { if (main) note(`${n} in a row`); });
  E.on('day:start', () => { reset(); tape.textContent = ''; }); E.on('day:end', reset);

  /** Everyone is down: stamp the number, say where it ended, keep it up long enough to be filmed. */
  function land() {
    const where = main.landing && main.landing !== 'ground' ? landing(main.landing) : ''; hold = G.real; cls(box, 'landed', true); num.set(main.dist.toFixed(1)); text(high, where ? `${where}. ${main.maxH.toFixed(1)} m up` : `${main.maxH.toFixed(1)} m up`);
    play(big, [{ transform: 'scale(1.36)' }, { transform: 'scale(.95)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.3,0,.4,1)' }); for (const r of burst) if (r !== main) toTape(r); E.emit('ui', { what: 'land', d: main.dist });
  }
  return {
    node: box, tape,
    get busy() { return !!main; },
    update(rdt, live) {
      for (const n of [...tape.children]) if (n._until < G.real) { n._until = Infinity; const a = play(n, [{ opacity: 1 }, { opacity: 0 }], 400); if (a) a.onfinish = () => n.remove(); else n.remove(); }
      if (!main) return; if (!live) { cls(box, 'on', false); return; } cls(box, 'on', true);
      if (!hold) {
        for (const r of burst) if (r !== main && r.dist > main.dist + 1.5 && (r.kind !== 'body' || r.dist > main.dist + 6)) main = r; text(who, main.name); num.set(main.dist.toFixed(1)); text(high, `${main.maxH.toFixed(1)} m up`);
        const b = main.body?.com; let tx = 0.5, ty = 0.26; if (b) { v.set(b.x, b.y, b.z).project(G.camera); if (v.z < 1) { const sx = v.x * 0.5 + 0.5, sy = 0.5 - v.y * 0.5; up = up ? sy < 0.44 : sy < 0.36; tx = clamp(sx, 0.3, 0.7); ty = clamp(sy + (up ? 0.17 : -0.2), 0.2, up ? 0.5 : 0.32); } } if (G.width < G.height) { tx = 0.5; ty = clamp(ty, 0.27, 0.35); } else if (G.height < 480) ty = Math.max(ty, 0.235); x = damp(x, tx, 3, rdt); y = damp(y, ty, 3, rdt);
        if (burst.every((r) => r.done) || (main.landing && burst.every((r) => r.landing || r.done) && main.t > main.airT + 1.6 && (main.body?.speed ?? 0) < 0.6)) land();
      } else {
        // rests in the middle, then steps back so it does not cover the next one coming
        const age = G.real - hold, away = age > 2.9; x = damp(x, 0.5, 5, rdt); y = damp(y, away ? 0.2 : 0.27, 4, rdt); cls(box, 'away', away); num.set(main.dist.toFixed(1)); if (age > 4.6) { cls(box, 'away', false); reset(); return; }
      }
      sty(box, 'transform', `translate(-50%,-50%) translate(${(x * G.width).toFixed(1)}px,${(y * G.height).toFixed(1)}px)`); if (reduced()) return; const s = main.body?.speed || 0; sty(num.node, '--lean', hold ? '0deg' : `${clamp(-s * 0.35, -7, 0).toFixed(1)}deg`);
    },
  };
}
