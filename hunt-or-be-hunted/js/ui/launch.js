// The number. Stays away while the launched person is close enough to see his face, then counts metres in the sky above him, and gets stamped when he lands.
import * as THREE from 'three';
import { clamp, damp } from '../core/math.js';
import { el, text, sty, cls, play, reduced } from './dom.js';
import { wornMask } from './textures.js';
import { metres, landing, counter } from './words.js';

const FAR = 6, SOON = 1.6, HOLD = 2.8; // it shows once he is this many metres away or this many seconds have passed, and stays this long after the landing
const REACH = 1.15, BULK = 2.2; // half a person with his arms up, and half a bull with his legs everywhere, metres

export function createLaunch(G) {
  const num = counter(), big = el('div.metres', num.node, el('span.unit', 'm')), who = el('div.who'), high = el('div.high'), stamp = el('div.stamp', 'Perfect'), gain = el('b.gain'), notes = el('div.notes', gain), box = el('div.launch', who, el('div.numrow', big, stamp), high, notes), tape = el('div.tape');
  const P = G.player, E = G.events, v = new THREE.Vector3(); let burst = [], main = null, born = 0, shown = false, hot = false, x = 0, y = 0, top = 0, tall = 0, wide = 0, under = false, hold = 0, extra = [], sum = 0; stamp.style.maskImage = stamp.style.webkitMaskImage = wornMask();

  const reset = () => { burst = []; main = null; hold = sum = 0; extra = []; shown = hot = under = false; cls(box, 'on', false); };
  const note = (s, bright) => { if (extra.includes(s)) return; extra.push(s); const n = el('span' + (bright ? '.hot' : ''), s); notes.insertBefore(n, gain); play(n, [{ opacity: 0, transform: 'translateY(.6em) scale(1.15)' }, { opacity: 1, transform: 'none' }], 260); };
  const strike = () => { cls(box, 'perfect', true); play(stamp, [{ opacity: 0, transform: 'rotate(-14deg) scale(2.6)' }, { opacity: 1, transform: 'rotate(-7deg) scale(.94)', offset: 0.7 }, { opacity: 1, transform: 'rotate(-7deg) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.5,0,.9,.6)' }); };
  const perfect = () => { if (hot) return; hot = true; if (shown) strike(); };
  /** Older results stay on a strip of tape at the side until the last one is down, so a five-man combo reads like a scoreboard. */
  const toTape = (r) => { const n = el('div', el('b', metres(r.dist)), el('span', r.name)); tape.append(n); play(n, [{ opacity: 0, transform: 'translateX(-1em)' }, { opacity: 1, transform: 'none' }], 300); while (tape.children.length > 4) tape.firstChild.remove(); };
  const untape = () => { for (const n of [...tape.children]) { const a = play(n, [{ opacity: 1 }, { opacity: 0 }], 300); if (a) a.onfinish = () => n.remove(); else n.remove(); } };

  E.on('launch:start', (r) => {
    if (r.by !== P) return; if (main && (main.done || hold > 0)) { if (burst.length < 2) toTape(main); reset(); }
    if (!burst.length) { for (const n of notes.querySelectorAll('span')) n.remove(); born = G.real; } burst.push(r); main ??= r; if (r.perfect) perfect();
  });
  E.on('player:toss', ({ recs }) => { if (recs.some((r) => burst.includes(r))) perfect(); }); E.on('bowling', ({ rec }) => { if (burst.includes(rec)) note(rec.bowled > 1 ? `Bowled over ${rec.bowled}` : 'Bowled one over', true); });
  E.on('record', ({ d, r }) => { if (burst.includes(r) && d > 8) note('Personal best', true); }); E.on('challenge:beaten', ({ challenge }) => note(`Beat ${challenge.name}: ${metres(challenge.dist)}`, true)); E.on('combo', ({ n }) => { if (main) note(`${n} in a row`); }); E.on('xp', ({ n }) => { if (main) sum += n; });
  /** You can be the one who flies. The number is just as large. */
  E.on('fight:floor', ({ metres }) => { reset(); for (const n of notes.querySelectorAll('span')) n.remove(); burst = [(main = { name: 'You', dist: metres, maxH: 2.1, landing: 'ground', done: true, t: 9, airT: 1, actor: {}, body: null })]; born = G.real; });
  E.on('day:start', () => { reset(); tape.textContent = ''; }); E.on('day:end', reset);

  function show() {
    shown = true; for (const k of ['landed', 'perfect']) cls(box, k, false); text(high, ''); text(who, main.name); num.set(main.dist.toFixed(1)); cls(box, 'on', true); top = box.offsetTop; tall = box.offsetHeight; wide = box.offsetWidth; x = y = 0;
    play(big, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 240); if (hot) strike();
  }
  /** Everyone is down: stamp the number, say where it ended, keep it up long enough to be filmed. */
  function land() {
    if (!shown) show(); const where = main.landing && main.landing !== 'ground' ? landing(main.landing) : ''; hold = G.real; cls(box, 'landed', true); num.set(main.dist.toFixed(1)); text(high, where ? `${where}. ${main.maxH.toFixed(1)} m up` : `${main.maxH.toFixed(1)} m up`);
    play(big, [{ transform: 'scale(1.36)' }, { transform: 'scale(.95)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.3,0,.4,1)' }); for (const r of burst) if (r !== main) toTape(r); E.emit('ui', { what: 'land', d: main.dist });
  }
  return {
    node: box, tape,
    get busy() { return !!main; },
    update(rdt, live) {
      if (!main) return; if (!live) { cls(box, 'on', false); return; } let tx = 0, ty = 0;
      if (hold) { if (G.real - hold > HOLD) { reset(); untape(); return; } text(gain, sum > 0 ? '+' + Math.round(sum) : ''); num.set(main.dist.toFixed(1)); }
      else {
        for (const r of burst) if (r !== main && r.dist > main.dist + 1.5 && (r.kind !== 'body' || r.dist > main.dist + 6)) main = r; const b = main.body?.com, d = b ? v.set(b.x, b.y, b.z).distanceTo(G.camera.position) : FAR; if (!shown && (d >= FAR || G.real - born > SOON)) show();
        // the sky is his: if he gets up to where the number hangs, it goes underneath him
        if (b && v.project(G.camera).z < 1) { const sx = v.x * 0.5 * G.width, sy = (0.5 - v.y * 0.5) * G.height, r = (((main.actor?.kind === 'bull' ? BULK : REACH) / d) * G.height * 0.5) / Math.tan((G.camera.fov * Math.PI) / 360); under = Math.abs(sx) < wide / 2 + r && sy - r < top + tall * (under ? 1.3 : 1) && sy + r + tall < G.height * (G.width > G.height ? 0.72 : 0.56); ty = under ? Math.max(0, sy + r + tall * 0.12 - top) : 0; if (G.input.device !== 'touch' && G.width > G.height) tx = clamp(sx, -G.width * 0.13, G.width * 0.13); }
        if (shown) { text(who, main.name); num.set(main.dist.toFixed(1)); } if (burst.every((r) => r.done) || (main.landing && burst.every((r) => r.landing || r.done) && main.t > main.airT + 1.6 && (main.body?.speed ?? 0) < 0.6)) land();
      }
      cls(box, 'on', shown); cls(box, 'aside', !!G.hud.fight?.face); x = damp(x, tx, hold ? 5 : 3, rdt); y = damp(y, ty, hold ? 5 : 8, rdt); sty(box, 'transform', `translate(calc(-50% + ${x.toFixed(1)}px),${y.toFixed(1)}px)`); if (!reduced()) sty(num.node, '--lean', hold ? '0deg' : `${clamp(-(main.body?.speed || 0) * 0.35, -7, 0).toFixed(1)}deg`);
    },
  };
}
