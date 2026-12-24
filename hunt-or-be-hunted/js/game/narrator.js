// Listens to the game and decides what the documentary voice says, and when it keeps quiet. First version; the content owner extends it.
import { N } from '../content/lines.js';
export function createNarrator(G) {
  const E = G.events, used = {}; let quiet = 0; const S = { cool: 9 };
  /** Say one unused line from a list if we have not spoken for `cool` seconds (force skips that). */
  S.say = (key, { force = false, delay = 0, hold } = {}) => { const list = N[key]; if (!list?.length || (!force && G.real < quiet)) return false; const left = list.filter((l) => !used[l]), pool = left.length ? left : list, t = G.rng.pick(pool); used[t] = 1; quiet = G.real + S.cool + delay; G.narrate(t, { delay, hold }); return true; };
  E.on('launch:end', (r) => { if (r.by !== G.player || !G.director.day || G.director.hold) return; const k = r.landing === 'tree' ? 'tree' : r.landing === 'water' ? 'water' : r.landing === 'roof' ? 'roof' : r.dist > 45 ? 'far' : 'launch'; S.say(k); });
  E.on('player:bonk', ({ it }) => { if (it?.kind === 'tree') S.say('tree_bonk'); }); E.on('player:hurt', () => S.say('hurt')); E.on('family:join', () => S.say('courtWin', { force: true, delay: 1 })); E.on('court:lose', () => S.say('courtLose', { force: true })); E.on('fight:win', () => S.say('fightWin', { force: true, delay: 1.2 })); E.on('fight:lose', () => S.say('fightLose', { force: true, delay: 1 })); E.on('fight:challenge', () => S.say('rival', { force: true })); E.on('family:born', () => S.say('calf', { force: true, delay: 1.5 })); E.on('family:lost', () => S.say('calfLost', { force: true })); E.on('day:dusk', () => S.say('dusk', { force: true })); E.on('mounted', () => S.say('mounted', { force: true, delay: 2 })); E.on('eat', ({ kind }) => { if (N[kind]) S.say(kind); });
  return S;
}
