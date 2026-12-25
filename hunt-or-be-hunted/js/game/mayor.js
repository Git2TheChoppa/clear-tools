// The long game: hold all eight territories and the town elects you. Life goes on, with a title.
import { MAYOR as W } from '../content/mayor.js';
import { TERRITORIES } from '../world/layout.js';
export function createMayor(G) {
  const E = G.events, all = TERRITORIES.length; const api = {
    /** "Mayor Enormoose" once elected. */
    title: (run = G.run) => (run?.mayor ? 'Mayor ' + run.name : run?.name || ''),
    /** The special edition for the evening you take the last meadow, or null. `base` is an ordinary page to fill the gaps. */
    page(day, run, base = {}) { if (run.mayor || run.daily || run.owned.length < all) return null; run.mayor = true; G.save.record('mayor', 1); E.emit('mayor', { run }); return W.page(run, day, base); },
  };
  E.on('territory:claim', () => { const n = G.run.owned.length, say = (k) => G.narrate(G.rng.pick(W[k]), { delay: 8, hold: 6.5 }); if (n === all) { if (!G.run.mayor) say('all'); } else if (n === all / 2) say('half'); else if (n === 2 && G.run.gen === 1) say('second'); });
  E.on('hunter:arrive', ({ hunter: h }) => { if (G.run?.mayor && G.rng.chance(0.4)) G.director.later(G.rng.range(3, 8), () => h.alive && !h.removed && G.say(h, G.rng.pick(W.barks))); });
  return api;
}
