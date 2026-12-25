// Unlockable bulls: watches the record book and announces each new one when it is earned, but not in the first minute and a half of a new player's life.
import { BULLS } from '../content/bulls.js';
export const BULL = Object.fromEntries(BULLS.map((b) => [b.id, b]));
export function createBulls(G) {
  const E = G.events, S = G.save, late = []; const got = () => (S.data.bulls ??= { local: 1 });
  const check = () => { for (const b of BULLS) if (!got()[b.id] && b.need(S.data.records)) { got()[b.id] = Date.now(); S.flush(); E.emit('unlock', { bull: b }); const d = G.director?.day, wait = d && !(S.data.records.gen > 1) && G.run?.year === 1 && !d.season ? Math.max(0, 95 - d.t) : 0, say = () => G.toast(`New bull: ${b.name}. Start a new bloodline to be him`, { hold: 5, kind: 'unlock' }); if (G.state !== 'play') late.push(say); else if (wait) G.director.later(wait, say); else say(); } };
  // records that nobody else keeps
  E.on('launch:end', (r) => { if (r.by !== G.player) return; S.record('air', r.airT || 0); check(); }); E.on('combo', ({ n }) => S.record('combo', n)); E.on('combo:end', check); E.on('hunter:down', () => { if (G.run) S.record('hunters', G.run.stats.hunters); }); E.on('family:born', () => { S.record('calves', G.run.calves.length); check(); }); E.on('territory:claim', check); E.on('mounted', check); E.on('daily:done', check); E.on('challenge:beaten', check);
  E.on('day:start', () => late.splice(0).forEach((say, i) => G.director.later(7 + i * 6, say))); // earned while a paper or a menu was up
  return { /** [{...bull, unlocked}] */ list: () => BULLS.map((b) => ({ ...b, unlocked: !!got()[b.id] })), check };
}
