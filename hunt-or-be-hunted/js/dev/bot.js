// A mediocre human, simulated. Used for balance runs (tools/sim.mjs). Reads the world, writes virtual input.
// It wants things in a sensible order: do not die, launch people, meet a cow, win a fight, eat, go to bed.
import { RNG, wrapPi, dist2, clamp, yawTo } from '../core/math.js';

export function createBot(G) {
  const P = G.player, skill = parseFloat(G.params.get('bot')) || 0.6;
  const S = { goal: 'wander', time: {} };
  let hold = 0, wander = 0, think = 0, goal = null, giveUp = 0, eatFor = 0, rest = 0, retreat = 0;
  const cooldown = new Map();                       // actors it is bored of, until when
  const luck = new RNG(parseInt(G.params.get('seed')) || 7);
  let foe = null, sore = 0; G.events.on('player:hurt', ({ by }) => { if (by?.kind === 'hunter' && luck.next() < 0.3 + 0.7 * skill) { foe = by; sore = G.time + 10; think = 0; } });      // whoever shot last gets a visit
  const near = (a) => dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z);
  const bored = (a) => (cooldown.get(a) || 0) > G.time;

  function choose() {
    const hurt = P.hp < P.maxHp * 0.5, live = G.actors.filter((a) => a.alive && !a.launchedAt && !bored(a));
    const by = (test) => live.filter(test).map((a) => ({ a, d: near(a) })).sort((p, q) => p.d - q.d)[0];
    const wild = by((a) => a.kind === 'wolf' || a.kind === 'bear' || (a.kind === 'goose' && !a.ally && a.state !== 'leave' && a.state !== 'land')); if (wild && wild.d < 32) return { id: 'predator', a: wild.a };
    const angry = by((a) => a.kind === 'bull' && (a.fighting || G.hud.fight)); if (angry && angry.d < 60) return { id: 'fight', a: angry.a };
    if (foe?.alive && G.time < sore && !bored(foe) && near(foe) < 60) return { id: 'hunt', a: foe };
    const man = by((a) => a.kind === 'hunter'); const food = G.veg.nearestEdible(P.pos.x, P.pos.z, hurt ? 45 : 14);
    if (hurt && food && !(man && man.d < 45)) return { id: 'eat', x: food.x, z: food.z };
    if (man && man.d < 75) return { id: 'hunt', a: man.a };
    if (G.director.canBed() && !(man && man.d < 90)) return { id: 'bed' };
    const cow = by((a) => a.kind === 'cow' && !a.family && !a.hidden); if (cow && cow.d < 230 && G.run.cows.length < 3 && P.hp > 45) return { id: 'court', a: cow.a };
    const wants = G.director.day?.objectives.some((o) => o.id === 'claim' && !o.done);
    if (wants && P.hp > P.maxHp * 0.8) { const bull = by((a) => a.kind === 'bull' && !a.family && (a.rival?.level || 1) <= 1 + G.progression.level / 2); if (bull && bull.d < 330) return { id: 'fight', a: bull.a }; }
    if (man && man.d < 190) return { id: 'hunt', a: man.a };
    if (food && eatFor > 0) return { id: 'eat', x: food.x, z: food.z };
    const listed = G.director.day?.list.find((e) => e.status === 'here' && e.actor?.alive && !bored(e.actor)); if (listed) return { id: 'hunt', a: listed.actor };
    return { id: 'wander' };
  }

  const bot = (I) => {
    const dt = G.rdt; I.move.x = I.move.y = 0;
    if (G.state !== 'play' || !P.alive) { I.setMove(0, 0); return; }
    if (G.ai.goose?.actor?.state === 'latch' && luck.next() < skill * dt * 2) { hold = 0; I.release('attack', 'bot'); I.tap('attack'); return; }
    if (G.rally?.bot(I, skill)) { hold = 0; return; }
    if (G.hud.ask) { hold = 0; if (!I.down('attack')) { if (luck.next() < dt * (0.6 + 2 * skill)) I.press('attack', 'bot'); } else if (P.windup > 0.3 + 0.65 * skill) I.release('attack', 'bot'); return; }
    if (G.hud.fetch && P.bellowT <= 0 && luck.next() < dt * (0.3 + skill)) I.tap('bellow');
    if (G.fight?.phase) { hold = 0; G.fight.bot(I, skill); return; }
    if (P.locked) { I.release('attack', 'bot'); hold = 0; P.locked.bot?.(I, skill); return; }
    if ((think -= dt) <= 0) {
      think = 0.35; const g = choose(); if (g.a !== goal?.a || g.id !== goal?.id) giveUp = g.id === 'hunt' ? 70 : g.id === 'court' ? 45 : 60; goal = g; if (luck.next() < 0.02) eatFor = 9;
      S.goal = g.id;
    }
    S.time[S.goal] = (S.time[S.goal] || 0) + dt; eatFor -= dt;
    if (goal.a && (giveUp -= dt) <= 0) { cooldown.set(goal.a, G.time + 40); think = 0; }

    // ---- where to, and how fast ----
    let gx, gz, go = 1, sprint = false, sneak = false, attack = false, d = 99;
    if (goal.a) { gx = goal.a.pos.x; gz = goal.a.pos.z; d = near(goal.a); }
    if (goal.id === 'hunt' || goal.id === 'predator') { attack = true; sprint = d > 26 && P.stamina > 35; const aim = goal.a.aiming || 0; if (aim > 0.35 && d > 18) { const side = Math.sin(G.time * 1.7) > 0 ? 1 : -1, l = Math.hypot(gx - P.pos.x, gz - P.pos.z) || 1, k = skill * 14; const nx = -(gz - P.pos.z) / l, nz = (gx - P.pos.x) / l; gx += nx * side * k; gz += nz * side * k; sprint = P.stamina > 10; } }
    if (goal.id === 'hunt' && goal.a.perched) { if (d < 6 && retreat <= 0 && luck.next() < (0.1 + 0.4 * skill) * dt) retreat = 1.8; if ((retreat -= dt) > 0) { gx = 2 * P.pos.x - gx; gz = 2 * P.pos.z - gz; attack = false; } }      // a run-up
    if (goal.id === 'fight') { attack = d < 34; sprint = d > 60 && P.stamina > 45; if (d < 26 && !G.hud.fight && P.bellowT <= 0) I.tap('bellow'); }
    else if (goal.id === 'court') { if (d < 5) go = 0; sprint = d > 14 && P.stamina > 30; }
    else if (goal.id === 'eat') { gx = goal.x; gz = goal.z; if (dist2(gx, gz, P.pos.x, P.pos.z) < 2.2) go = 0; }
    else if (goal.id === 'bed') { go = 0; }
    if (gx === undefined) { if ((rest -= dt) < -14) rest = 3; if (rest > 0) go = 0; wander += (luck.next() - 0.5) * dt * 2; gx = P.pos.x + Math.sin(wander) * 30; gz = P.pos.z + Math.cos(wander) * 30; if (Math.hypot(gx, gz) > 380) wander += Math.PI; }

    // ---- hands ----
    const want = yawTo(P.pos.x, P.pos.z, gx, gz), err = wrapPi(want - P.yaw), rate = (1.8 + 2.2 * skill) * dt;
    I.look.x = -clamp(err, -rate, rate) * (0.7 + 0.3 * luck.next()); I.look.y = P.pitch * 0.1; I.move.y = Math.abs(err) > 1.9 ? 0.2 : go;
    if (sprint && Math.abs(err) < 0.7) I.press('sprint', 'bot'); else I.release('sprint', 'bot');
    if (sneak) I.press('sneak', 'bot'); else I.release('sneak', 'bot');
    if (attack && !P.charging && P.stun <= 0) {
      const behind = Math.abs(err) > 2.0 && d < 4; if (behind && P.kickT <= 0 && luck.next() < skill * 0.2) I.tap('kick');
      if (hold > 0) { hold += dt; const lined = hold > 0.85 && Math.abs(err) < 0.16 && d < 26; if (lined || hold > 2.5) { I.release('attack', 'bot'); hold = 0; } }
      else if (d < 32 && Math.abs(err) < 0.5 && P.stamina > 25) { I.press('attack', 'bot'); hold = 0.01; }
    } else if (hold > 0) { I.release('attack', 'bot'); hold = 0; }
    if (G.combat.tossOpen > 0 && luck.next() < skill * 0.12) I.tap('attack');
    const c = G.interact.current, danger = goal.id === 'hunt' && d < 40;
    if (c && !danger && (!c.eat || goal.id === 'eat' || (eatFor > 0 && goal.id !== 'court'))) { I.press('use', 'bot'); I.move.y = 0; } else I.release('use', 'bot');
  };
  bot.state = S; return bot;
}
