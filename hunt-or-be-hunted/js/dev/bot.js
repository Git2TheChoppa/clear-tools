// A mediocre human, simulated. Used for balance runs (tools/sim.mjs) and for the attract mode. Reads the world, writes virtual input.
import { wrapPi, dist2, clamp, yawTo } from '../core/math.js';
export function createBot(G) {
  const P = G.player; let hold = 0, t = 0, wander = 0, target = null, react = 0, eatT = 0; const skill = parseFloat(G.params.get('bot')) || 0.6;
  const S = { log: [] };
  const bot = (I) => {
    const dt = G.rdt; t += dt; if (G.state !== 'play' || !P.alive) { I.setMove(0, 0); return; } I.move.x = I.move.y = 0; if (P.locked) { P.locked.bot?.(I, skill); return; }
    const foes = G.actors.filter((a) => a.alive && !a.launchedAt && (a.kind === 'hunter' || a.kind === 'wolf' || a.kind === 'bear')).map((a) => ({ a, d: dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z) })).sort((p, q) => p.d - q.d); react -= dt; if (react <= 0) { react = 0.35; target = foes[0]?.d < 170 ? foes[0] : null; }
    const hurt = P.hp < P.maxHp * 0.5; let gx, gz, go = 1, sprint = false; const food = G.veg.nearestEdible(P.pos.x, P.pos.z, hurt ? 45 : 14);
    if (target?.a.alive && !(hurt && food && target.d > 45)) { gx = target.a.pos.x; gz = target.a.pos.z; target.d = dist2(gx, gz, P.pos.x, P.pos.z); sprint = target.d > 24 && P.stamina > 35; }
    else if (food && (hurt || eatT > 0 || Math.random() < 0.004)) { eatT = 2; gx = food.x; gz = food.z; } else { const l = G.director.day?.list.find((e) => e.status === 'here' && e.actor?.alive); if (l) { gx = l.actor.pos.x; gz = l.actor.pos.z; sprint = P.stamina > 60; } else { wander += (Math.random() - 0.5) * dt * 2; gx = P.pos.x + Math.sin(wander) * 30; gz = P.pos.z + Math.cos(wander) * 30; if (Math.hypot(gx, gz) > 380) wander += Math.PI; } }
    const want = yawTo(P.pos.x, P.pos.z, gx, gz), err = wrapPi(want - P.yaw); I.look.x = -clamp(err, -3.2 * dt, 3.2 * dt) * (0.7 + 0.3 * Math.random()); I.look.y = P.pitch * 0.1; I.move.y = go; if (sprint && Math.abs(err) < 0.7) I.press('sprint', 'bot'); else I.release('sprint', 'bot');
    if (target?.a.alive && !P.charging) { if (hold > 0) { hold += dt; if (hold > 0.85 && Math.abs(err) < 0.16 && target.d < 26) { I.release('attack', 'bot'); hold = 0; } else if (hold > 2.5) { I.release('attack', 'bot'); hold = 0; } } else if (target.d < 32 && Math.abs(err) < 0.5 && P.stamina > 25 && P.stun <= 0) { I.press('attack', 'bot'); hold = 0.01; } } else if (hold > 0) { I.release('attack', 'bot'); hold = 0; }
    if (G.combat.tossOpen > 0 && Math.random() < skill * 0.12) I.tap('attack');
    eatT -= dt; const c = G.interact.current; if (c && (c.eat ? (hurt || eatT > 0) && (!target || target.d > 40) : true) && !(target && target.d < 30)) { I.press('use', 'bot'); I.move.y = 0; } else I.release('use', 'bot');
  };
  bot.state = S; return bot;
}
