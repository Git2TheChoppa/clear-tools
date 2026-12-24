// ?dev&scene=free&season=0&tod=7&pos=-122,-88&yaw=2.2&pitch=0&hidevm  -> a still world with no director, for looking at things.
// Named helpers are exposed on G.devtools for tools/shot.mjs --eval.
export function setup(G) {
  const p = G.params, P = G.player, num = (k, d) => (p.has(k) ? parseFloat(p.get(k)) : d); const run = G.flow.freshRun({ name: 'Enormoose' }); run.season = num('season', 0); run.year = num('year', 1); G.flow.begin(run);
  const [x, z] = (p.get('pos') || '-122,-88').split(',').map(Number); P.god = !p.has('mortal'); G.env.season = run.season; G.env.tod = num('tod', 8); P.antlers.size = num('rack', 0.95); P.antlers.points = num('points', 12); G.progression.syncAntlers(); G.events.emit('season', { season: run.season, year: run.year, instant: true }); P.teleport(x, z, num('yaw', 2.2)); P.pitch = num('pitch', 0); G.state = 'play'; G.vm.visible = !p.has('hidevm'); G.director.day = null; G.input.enabled = true;
  if (p.has('eye')) { const y = num('eye', 2); const s = P._sync; P._sync = (dt) => { s(dt); G.camera.position.y = G.terrain.heightAt(P.pos.x, P.pos.z) + y; G.camera.updateMatrixWorld(); }; }
  G.devtools = { hunter: (id = 'rookie', d = 8, side = 0, o = {}) => { const f = P.fwd, X = P.pos.x + f.x * d - f.z * side, Z = P.pos.z + f.z * d + f.x * side; return G.ai.hunters.spawn(G.content.HUNTERS[id], { x: X, z: Z, yaw: P.yaw + Math.PI, ...o }); }, front: (d, side = 0) => ({ x: P.pos.x + P.fwd.x * d - P.fwd.z * side, z: P.pos.z + P.fwd.z * d + P.fwd.x * side }) };
}
