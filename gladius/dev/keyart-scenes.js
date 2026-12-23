// scenes for keyart.js
const film = (n, dt = 0.034) => Array.from({ length: n }, () => [dt, '']);
module.exports = {
  duel: { mode: 'duel', preset: 'dusk', cam: [2.25, 0.9, 2.45, 0.1, 1.2, 0, 41, -5], beats: [
    [0.9, "const f = foes[0]; look(me, 'murmillo iron wolf red gladius iron', 1); look(f, 'thraex muscle sun none gladius bronze', 1); put(me, -0.95, 0.15, Math.PI / 2); put(f, 0.95, -0.15, -Math.PI / 2); f.inp.block = true;"],
    [0.13, "act(me, 'l3', 0);"], ...film(4, 0.022)] },
  standard: { mode: 'standard', preset: 'noon', cam: [14.7, 0.62, 1.7, 14.05, 1.15, -4, 38, 3], beats: [
    [0.3, "look(me, 'murmillo muscle eagle red gladius iron', 1); look(mates[0], 'hoplite duelist laurel none spear iron', 2); look(mates[1], 'lion iron wolf wolf maul iron', 0); away(...foes); put(me, 14, -11, 0); put(mates[0], 12.8, -11.9, 0); put(mates[1], 15.3, -12.1, 0);"],
    ...Array.from({ length: 16 }, () => [0.055, "for (const g of [me, ...mates]) { go(g, 0, 9.5); g.inp.boost = true; g.fury = 90; g.yaw = 0; }"])] },
  doubles: { mode: 'doubles', preset: 'dusk', cam: [0.35, 0.72, 3.8, 0.07, 1.22, 0, 38, 3], beats: [
    [0.9, "look(me, 'centurion ember scorpion team gladius golden', 1); look(mates[0], 'hoplite muscle laurel none spear iron', 3); away(...foes); put(me, -0.36, 0.3, -0.5); put(mates[0], 0.5, -0.1, 0.75);"],
    ...Array.from({ length: 4 }, () => [0.034, "for (const g of [me, mates[0]]) { if (g.st !== 'charge') G.Sim.setSt(g, 'charge'); g.charge = 1; g.holding = true; }"])] },
  harpastum: { mode: 'harpastum', preset: 'noon', cam: [0.4, 0.5, 7.4, 0.05, 1.6, 0, 40, -6], beats: [
    [0.5, "look(me, 'secutor duelist bolt red maul iron', 1); away(...foes, ...mates); put(me, -4.3, 0.9, Math.PI / 2); G.Harpastum.put(1.12, 1.95, 0);"],
    ...Array.from({ length: 11 }, () => [0.05, "G.Harpastum.put(1.12, 1.95, 0); if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true; go(me, 7, 0, 1.6); me.yaw = Math.PI / 2; me.fury = 90; me.inp.boost = true;"])] },
  gauntlet: { mode: 'gauntlet', preset: 'night', cam: [20.9, 0.62, 0.7, 30, 2.7, 0, 46, 3], beats: [
    [0.9, "look(me, 'none duelist skull red gladius ember', 1); put(me, 24, 0, Math.PI / 2); foes.forEach((f, i) => put(f, 27.4 + (i > 1 ? 0.9 : 0), [-1.5, 1.35, 0][i % 3], -Math.PI / 2)); G.Arena.openGate(0, 9); G.Arena.openGate(1, 9);"],
    ...Array.from({ length: 3 }, () => [0.05, "foes.forEach((f, i) => put(f, 27.4 + (i > 1 ? 0.9 : 0), [-1.5, 1.35, 0][i % 3], -Math.PI / 2)); if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true;"])] },
  spectacle: { mode: 'spectacle', preset: 'night', cam: [2.5, 0.7, 3.9, 0.3, 1.45, 0, 46, -6], beats: [
    [0.7, "look(me, 'sol aurea sun gold maul golden', 1); const f = foes[0]; look(f, 'murmillo iron skull none gladius iron', 2); away(...mates, foes[1], foes[2]); put(me, -0.8, 0, Math.PI / 2); put(f, 0.7, 0, -Math.PI / 2); f.hp = 5;"],
    [0.2, "act(me, 'heavy', 1);"], ...film(5, 0.04)] },
  training: { mode: 'training', preset: 'noon', cam: [1.9, 0.85, 2.7, 0.15, 1.2, 0, 42, -3], beats: [
    [0.8, "look(me, 'none novice plain none twin iron', 1); put(me, -0.8, 0.2, Math.PI / 2); foes.forEach((f, i) => put(f, 0.7 + i * 1.3, -0.2 - i * 1.1, -Math.PI / 2));"],
    [0.1, "act(me, 'l2', 0);"], ...film(2, 0.03)] },
  // the loading screen, upright and wide
  load_p: { w: 720, h: 1280, mode: 'gauntlet', preset: 'night', cam: [20.2, 0.5, 0.35, 30, 3.75, 0, 62, 2], beats: [
    [0.9, "look(me, 'none duelist skull red gladius ember', 1); put(me, 23.6, 0, Math.PI / 2); foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-1.5, 1.35, 0][i % 3], -Math.PI / 2)); G.Arena.openGate(0, 9); G.Arena.openGate(1, 9);"],
    ...Array.from({ length: 3 }, () => [0.05, "foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-1.5, 1.35, 0][i % 3], -Math.PI / 2)); if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true;"])] },
  load_l: { w: 1440, h: 720, mode: 'gauntlet', preset: 'night', cam: [20.0, 0.6, 0.5, 30, 2.75, 0.2, 40, 2], beats: [
    [0.9, "look(me, 'none duelist skull red gladius ember', 1); put(me, 23.4, 0, Math.PI / 2); foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-2.3, 2.1, 0][i % 3], -Math.PI / 2)); G.Arena.openGate(0, 9); G.Arena.openGate(1, 9);"],
    ...Array.from({ length: 3 }, () => [0.05, "foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-2.3, 2.1, 0][i % 3], -Math.PI / 2)); if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true;"])] },
};
