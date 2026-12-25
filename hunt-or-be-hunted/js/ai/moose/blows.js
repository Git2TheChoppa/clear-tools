// What every blow in a bull fight does to the clock, to your view and to your antlers. All of it in one table, because blows are read against each other:
// what you do to him stops the world for longer than what he does to you, and slow motion belongs to four moments only.
//   stop: freeze in ms   slow: [speed, for how many s, s until time runs normally again]   back: view knocked back, m   pitch: + is up, rad   lens: degrees wider
//   secs: until the view has settled   shake: [how much, s]   rack: how hard your own antlers ring
const D = Math.PI / 180;
export const BLOWS = {
  tap: { stop: 40, back: 0.02, pitch: -0.5 * D, lens: -1, secs: 0.2, shake: [0.08, 0.12], rack: 0.4 },
  hit: { stop: 110, back: 0.07, pitch: -1.5 * D, lens: -6, secs: 0.35, shake: [0.15, 0.15], rack: 0.8 },
  double: { stop: 140, back: 0.09, pitch: -2 * D, lens: -8, secs: 0.4, shake: [0.2, 0.15], rack: 1 },
  last: { stop: 160, slow: [0.25, 0.35, 0.45], back: 0.09, pitch: -2 * D, lens: -8, secs: 0.45, shake: [0.2, 0.15], rack: 1 },
  clash: { stop: 160, slow: [0.15, 0.24, 0.25], back: 0.06, pitch: -1 * D, lens: -6, secs: 0.4, shake: [0.25, 0.18], rack: 1 },
  again: { stop: 100, back: 0.05, pitch: -1 * D, lens: -4, secs: 0.3, shake: [0.15, 0.15], rack: 0.8 },       // the second clash of a fight and every one after that
  heave: { stop: 40, back: -0.3, lens: -6, secs: 0.3, rack: 0.6 },
  won: { stop: 120, back: -0.2, lens: -6, secs: 0.4, shake: [0.2, 0.15], rack: 1 },
  gore: { stop: 70, pitch: 9 * D, lens: 6, secs: 0.45, shake: [0.3, 0.2], rack: 0.7 },
  throw: { stop: 200, slow: [0.12, 0.45, 0.5], pitch: -3 * D, lens: -8, secs: 0.35, shake: [0.2, 0.2], rack: 1 },
  thrown: { stop: 120, shake: [0.2, 0.2], secs: 0.3, rack: 1 },
  crash: { stop: 50, shake: [0.25, 0.25], secs: 0.3 },                                                       // his nose, in the ground
};
/** Give a blow. again = it has happened in this fight before: 60 % of the freeze. */
export function blow(G, gaze, name, { again = false, k = 1 } = {}) {
  const b = BLOWS[name]; if (b.stop) G.hitstop(Math.max(40, b.stop * (again ? 0.6 : 1))); if (b.slow) G.slowmo(...b.slow); if (b.shake) G.shake(b.shake[0] * k, b.shake[1]); gaze.jolt(b); if (b.rack) G.viewmodel?.impact?.(b.rack * k);
}
