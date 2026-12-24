// Unlockable bulls: watches the record book and announces each new one the moment it is earned.
import { BULLS } from '../content/bulls.js';
export const BULL = Object.fromEntries(BULLS.map((b) => [b.id, b]));
export function createBulls(G) {
  const E = G.events, S = G.save; const got = () => (S.data.bulls ??= { local: 1 });
  const check = () => { for (const b of BULLS) if (!got()[b.id] && b.need(S.data.records)) { got()[b.id] = Date.now(); S.flush(); E.emit('unlock', { bull: b }); G.toast(`New bull: ${b.name}. Start a new bloodline to be him`, { hold: 5, kind: 'unlock' }); } };
  // records that nobody else keeps
  E.on('launch:end', (r) => { if (r.by !== G.player) return; S.record('air', r.airT || 0); check(); }); E.on('combo', ({ n }) => S.record('combo', n)); E.on('combo:end', check); E.on('hunter:down', () => { if (G.run) S.record('hunters', G.run.stats.hunters); }); E.on('family:born', () => { S.record('calves', G.run.calves.length); check(); }); E.on('territory:claim', check); E.on('mounted', check);
  return { /** [{...bull, unlocked}] */ list: () => BULLS.map((b) => ({ ...b, unlocked: !!got()[b.id] })), check };
}
