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
  // the twists of Spectacle: the picture on its card shows what comes next
  flood: { mode: 'spectacle', twist: 'flood', preset: 'dusk', cam: [3.3, 1.15, 6.3, 2.2, 1.3, 0, 45, -4], beats: [
    [4.6, "look(me, 'murmillo muscle eagle red gladius iron', 1); const f = foes[0]; look(f, 'thraex iron skull none maul iron', 2); away(...mates, foes[1], foes[2]); put(me, 9, 0, -Math.PI / 2); put(f, 0, 0, Math.PI / 2);"],
    [0.1, "const f = foes[0]; put(f, 0.2, 0, Math.PI / 2, 1.1); f.vel.set(0, -14, 0); f.st = 'slam'; put(me, 4.4, 0.2, -Math.PI / 2, 0.4); go(me, -3.0, 0, 6.2);"], [0.1, "if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1;"],
    ...Array.from({ length: 5 }, () => [0.034, "if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true;"])] },
  mercury: { mode: 'spectacle', twist: 'mercury', preset: 'noon', cam: [1.9, 9.4, 4.7, 0.35, 8.75, 0, 46, -8], beats: [
    [0.6, "look(me, 'hoplite muscle laurel red spear iron', 1); const f = foes[0]; look(f, 'thraex iron sun gold twin iron', 2); mates.forEach((g, i) => put(g, -7 + i * 5, -6 - i * 2, 1)); put(foes[1], 5, -7, -1); put(foes[2], 1, -10, 0);"],
    [0.02, "const f = foes[0]; put(me, -1.4, 0, Math.PI / 2, 8.3); go(me, 1.2, 0, 1.4); put(f, 1.2, 0, -Math.PI / 2, 8.1); go(f, -0.4, 0, 1.0); me.inp.mx = 1; act(me, 'heavy', 1); me.yaw = Math.PI / 2;"],
    ...Array.from({ length: 12 }, () => [0.025, "me.yaw = Math.PI / 2;"])] },
  bacchanal: { mode: 'spectacle', twist: 'bacchanal', preset: 'night', cam: [0.9, 0.5, 4.1, 0.1, 1.2, 0, 50, 6], beats: [
    [0.5, "look(me, 'lion ember scorpion red twin ember', 1); const f = foes[0]; look(f, 'secutor muscle wolf gold gladius iron', 2); away(...mates, foes[1], foes[2]); put(me, -17, 0.45, Math.PI / 2); put(f, 17, -0.35, -Math.PI / 2);"],
    [0.98, "const u = G.Sim.upd; G.Sim.upd = function (x, dt) { G.Sim.bless.active = false; const d = x === me ? 1 : x === foes[0] ? -1 : 0; if (d) { Object.assign(x.inp, { mx: d, mz: 0, boost: true }); x.fury = 100; x.invT = 0; } return u.call(this, x, dt); };"], ...film(9, 0.02)] },
  sudden: { mode: 'spectacle', twist: 'sudden', preset: 'dusk', cam: [2.7, 0.8, 3.6, 0.5, 1.45, 0, 48, 5], beats: [
    [0.8, "look(me, 'none duelist skull red gladius iron', 1); const f = foes[0]; look(f, 'murmillo aurea sun gold gladius golden', 2); away(...mates, foes[1], foes[2]); put(me, -0.9, 0, Math.PI / 2); put(f, 0.85, 0, -Math.PI / 2); f.hp = 1;"],
    [0.05, "act(me, 'heavy', 1);"], ...film(14, 0.034)] },
  anvil: { mode: 'spectacle', twist: 'anvil', preset: 'noon', cam: [0.75, 0.42, 4.7, 0.95, 1.95, 0, 51, -5], beats: [
    [0.8, "look(me, 'secutor ember bolt red maul ember', 0); const f = foes[0]; look(f, 'hoplite muscle laurel none gladius iron', 2); away(...mates, foes[1], foes[2]); put(me, -1.3, 0, Math.PI / 2); put(f, 0.55, 0, -Math.PI / 2); f.hp = 150; G.Sim.bless.active = false;"],
    [0.12, "act(me, 'heavy', 1);"], ...film(18, 0.034)] },
  jupiter: { mode: 'spectacle', twist: 'jupiter', preset: 'storm', cam: [3.1, 0.5, 2.5, -0.7, 1.75, -0.4, 56, 5], beats: [
    [0.7, "look(me, 'murmillo iron bolt team gladius iron', 1); away(...mates, ...foes.slice(1)); put(me, -4, 0.2, Math.PI / 2); put(foes[0], -3.2, -2.4, 1); look(foes[0], 'thraex muscle sun red spear iron', 2);"],
    ...Array.from({ length: 8 }, () => [0.05, "go(me, 10, 0); me.inp.boost = true; me.inp.mx = 1; me.fury = 90; me.yaw = Math.PI / 2;"]),
    [0.03, "go(me, 9, 0); const x = -2.2, z = -1.7, f = foes[0]; G.Arena.lightning(x, z); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) G.FX.bolt(V(x + (i - 1.5) * 1.1 - 1, 12 + i, z - 1), V(x + i * 0.12, 0.1, z), k ? '#f2f8ff' : '#bfe0ff'); G.FX.ring(V(x, 0.12, z), '#e8f4ff', 0.5, 5.2, 0.4, 1, null, 0.25); G.FX.flash(V(x, 0.8, z), '#9fd0ff', 260, 0.6); G.FX.dust(V(x, 0.1, z), 14, 1.3); go(f, 2, -4, 9); f.ground = false; G.Sim.setSt(f, 'tumble');"], ...film(4, 0.034)] },
  giants: { mode: 'spectacle', twist: 'giants', preset: 'dusk', cam: [2.6, 0.34, 3.9, -0.15, 2.55, 0, 62, -7], beats: [
    [0.7, "look(me, 'crest muscle none none gladius iron', 1); const f = foes[0]; look(f, 'lion iron wolf wolf maul iron', 0); f.rig.root.scale.setScalar(2.3); me.rig.root.scale.setScalar(1); away(...mates, foes[1], foes[2]); put(me, 1.75, 0.9, -2.2); put(f, -1.1, -0.6, 1.1); me.inp.block = true;"],
    ...Array.from({ length: 5 }, () => [0.05, "const f = foes[0]; if (f.st !== 'charge') G.Sim.setSt(f, 'charge'); f.charge = 1; f.holding = true; me.inp.block = true;"])] },
  // (the last shall be first: whoever leads has shrunk, and they come to have a look at him)
  saturnalia: { mode: 'spectacle', twist: 'sudden', feast: 'saturnalia', preset: 'snow', cam: [0.5, 1.05, 5.0, 0.03, 0.72, 0, 44, 4], beats: [
    [0.7, "look(me, 'sol aurea sun gold gladius golden', 1); const L = foes; look(L[0], 'none novice plain none maul iron', 0); look(L[1], 'thraex duelist skull red gladius bronze', 2); look(L[2], 'murmillo iron wolf wolf gladius iron', 1); away(...mates); put(me, 0.05, 1.35, 0.15); put(L[0], -1.25, -0.35, 0.75); put(L[1], 1.35, -0.45, -0.75); put(L[2], 0.1, -1.7, 0); me.rig.root.scale.setScalar(0.72); L.forEach((f, i) => f.rig.root.scale.setScalar([1.5, 1.45, 1.55][i])); G.Sim.bless.active = false;"],
    ...Array.from({ length: 9 }, (v, i) => [0.06, `const L = foes; me.inp.block = true; put(me, 0.05, 1.35, 0.15); put(L[0], -1.25, -0.35, 0.75); put(L[1], 1.35, -0.45, -0.75); put(L[2], 0.1, -1.7, 0); me.rig.root.scale.setScalar(0.72); L.forEach((f, i) => { f.rig.root.scale.setScalar([1.5, 1.45, 1.55][i]); f.pose = i ? 'victory' : 'salute'; }); L[0].pose = null; if (L[0].st !== 'charge') G.Sim.setSt(L[0], 'charge'); L[0].charge = 1; L[0].holding = true; if (${i} === 0) for (let k = 0; k < 90; k++) G.FX.add(false, -4 + Math.random() * 8, Math.random() * 4.6, -4 + Math.random() * 7, 0.2, -0.7, 0, 4, 0.045 + Math.random() * 0.05, 0.05, '#ffffff', 0.9, 28, 0, 0, 0, 0);`])] },
  // the Emperor's Games: the golden palm, held up into the torchlight
  cup: { mode: 'duel', preset: 'night', cam: [0.62, 1.32, 2.3, 0.02, 2.52, 0, 50, 5], beats: [
    [1.6, "look(me, 'none duelist skull red gladius ember', 1); away(...foes); put(me, 0, 0, 0.12); me.pose = 'victory'; const P = G.Games.build(), b = me.rig.bones[G.Rig.J.gpR], q = new THREE.Vector3(); b.scale.setScalar(0.001); P.palm.scale.setScalar(1.05); G.scene.add(P.palm); G.FX.signs = () => { b.updateWorldMatrix(true, false); b.matrixWorld.decompose(P.palm.position, P.palm.quaternion, q); }; G.Arena.excite = 1;"],
    [0.9, "for (let i = 0; i < 26; i++) G.FX.leaf(1 / 30);"], ...Array.from({ length: 3 }, () => [0.35, "for (let i = 0; i < 12; i++) G.FX.leaf(1 / 30);"])] },
  // the loading screen, upright and wide
  load_p: { w: 720, h: 1280, mode: 'gauntlet', preset: 'night', cam: [20.2, 0.5, 0.35, 30, 3.75, 0, 62, 2], beats: [
    [0.9, "look(me, 'none duelist skull red gladius ember', 1); put(me, 23.6, 0, Math.PI / 2); foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-1.5, 1.35, 0][i % 3], -Math.PI / 2)); G.Arena.openGate(0, 9); G.Arena.openGate(1, 9);"],
    ...Array.from({ length: 3 }, () => [0.05, "foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-1.5, 1.35, 0][i % 3], -Math.PI / 2)); if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true;"])] },
  load_l: { w: 1440, h: 720, mode: 'gauntlet', preset: 'night', cam: [20.0, 0.6, 0.5, 30, 2.75, 0.2, 40, 2], beats: [
    [0.9, "look(me, 'none duelist skull red gladius ember', 1); put(me, 23.4, 0, Math.PI / 2); foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-2.3, 2.1, 0][i % 3], -Math.PI / 2)); G.Arena.openGate(0, 9); G.Arena.openGate(1, 9);"],
    ...Array.from({ length: 3 }, () => [0.05, "foes.forEach((f, i) => put(f, 27.5 + (i > 1 ? 0.9 : 0), [-2.3, 2.1, 0][i % 3], -Math.PI / 2)); if (me.st !== 'charge') G.Sim.setSt(me, 'charge'); me.charge = 1; me.holding = true;"])] },
};
