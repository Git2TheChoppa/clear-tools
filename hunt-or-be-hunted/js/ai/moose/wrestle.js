// Antler wrestling as plain numbers: no camera, no models. game/fight.js plays it for a person; bots and balance tests can play it by the thousand.
import { clamp, damp, lerp, smooth } from '../../core/math.js';

/** Shoving power. 1 = a first-autumn bull. Weight matters most, then antlers, then launch instincts. */
export const might = (mass, rack, launch = 1) => Math.pow(mass / 380, 0.6) * Math.pow(rack / 117, 0.3) * Math.pow(launch, 0.35);

/**
 * rng: core/math RNG. level 1..10. ratio = your might / his. edge = head start from the free fight, -1..1.
 * habit: {soft, sorry, double, feint 0..1, lean, twist, yields} from habits.js.
 * step(dt, {push, brace, lean -1..1, shove}, on) advances it; on(name, value) hears
 *   tell again feint surge lean settle block open shove whiff slip rally end
 */
export function createWrestle({ rng, level = 1, ratio = 1, habit = {}, edge = 0, stamina = 1 }) {
  const by = (easy, hard) => lerp(easy, hard, clamp((level - 1) / 6));
  const TELL = habit.lean ? 1.3 : by(0.95, 0.56), GAP = by(3.3, 2.3), LOSS = by(0.17, 0.33) * (habit.soft ?? 1) / Math.sqrt(ratio), TWIST = by(1.15, 2.1) * (habit.twist ?? 1), OPEN = by(0.7, 0.46), RESIST = by(0.05, 0.062), GAIN = 0.25 * Math.pow(ratio, 0.6);
  const W = {
    push: clamp(edge, -0.4, 0.5), balance: 0, surge: 0, opening: 0, twist: 0, stamina: clamp(stamina), time: 0,
    braced: false, end: 0, tellT: -1, openT: -1, win: habit.yields ?? 1,
  };
  let bv = 0, imp = 0, twistTo = rng.sign() * 0.5, twistT = 0.8, braceT = 0, cool = 0, buffer = 0, slipT = 0, again = 0, rallied = false;
  let next = GAP * 0.62, tell = null, lean = 0, open = 0, openIn = -1, own = by(4.2, 9) * rng.range(0.8, 1.3);

  W.step = (dt, inp, on = () => {}) => {
    if (W.end || dt <= 0) return;
    W.time += dt; cool -= dt; buffer -= dt; slipT -= dt;
    const puffed = smooth(9, 24, W.time);                       // he runs out of breath before you do
    const mud = 1 + 2.4 * smooth(6, 18, W.time) + 0.4 * Math.max(0, W.time - 16);   // the ground gets churned up: every shove slides further, so it always ends
    const brace = !!inp.brace || !inp.push, pushing = !brace && slipT <= 0;
    braceT = brace ? braceT + dt : 0; W.braced = braceT > 0.07;

    // --- staying upright: he twists, you lean against it; pushing hard makes you top-heavy ---
    if ((twistT -= dt) <= 0) { twistT = rng.range(1.0, 2.1) * (habit.lean ? 1.7 : 1); twistTo = (rng.chance(0.72) ? -Math.sign(twistTo || 1) : Math.sign(twistTo || 1)) * rng.range(0.4, 1); }
    W.twist = damp(W.twist, twistTo, 3.4, dt);
    bv += (W.twist * TWIST * (1 - 0.35 * puffed) + W.balance * (pushing ? 1.2 : 0.2) + clamp(inp.lean || 0, -1, 1) * 3.6) * dt; bv *= Math.exp(-2.7 * dt);
    W.balance += bv * dt;
    if (Math.abs(W.balance) >= 1) { const s = Math.sign(W.balance); W.balance = 0.4 * s; bv = -0.5 * s; slipT = 0.45; imp -= by(0.09, 0.17); on('slip', s); }

    // --- ground gained and lost ---
    const footing = 1 - 0.72 * Math.pow(clamp(Math.abs(W.balance) / 0.95), 1.5), legs = lerp(0.42, 1, smooth(0, 0.28, W.stamina));
    if (pushing) { W.push += (0.12 * ratio * footing * legs - RESIST * (1 - 0.6 * puffed)) * mud * dt; W.stamina = clamp(W.stamina - 0.052 * dt); }
    else { W.push -= 0.03 * (1 - 0.6 * puffed) * mud * dt; W.stamina = clamp(W.stamina + 0.1 * dt); }

    // --- his surges: a tell, then a shove you must be braced for. Block it and he overbalances ---
    if (tell) {
      tell.t += dt; W.tellT = tell.t; const k = tell.t / tell.dur;
      if (tell.fake) { W.surge = k < 0.7 ? k * 0.9 : Math.max(0, 0.63 * (1 - (k - 0.7) / 0.3)); if (k >= 1) { tell = null; W.tellT = -1; next = by(1.1, 0.55); on('feint'); } }
      else { W.surge = clamp(k); if (k >= 1) land(on); }
    } else if (lean > 0) {                                      // some do not shove. They settle on you, slowly, and then need a breather
      lean -= dt; W.surge = 1; const got = (W.braced ? 0.015 : 0.6 * LOSS) * mud * dt; W.push -= got; if (lean <= 0) { openIn = 0.1; next = GAP; on('settle'); }
    } else {
      W.surge = damp(W.surge, 0, 9, dt);
      if (open <= 0 && openIn < 0 && (next -= dt) <= 0) begin(TELL * rng.range(0.92, 1.1), rng.chance(habit.feint || 0), on);
    }

    // --- openings: after a block, or now and then because he is a moose on wet grass ---
    if (openIn >= 0 && (openIn -= dt) < 0) { open = OPEN; W.openT = 0; on('open'); }
    if (open > 0) { open -= dt; W.openT += dt; W.opening = clamp(open / OPEN); if (open <= 0) W.openT = -1; } else W.opening = 0;
    if (!tell && lean <= 0 && open <= 0 && openIn < 0 && (own -= dt) <= 0) { own = by(5, 10) * rng.range(0.8, 1.3); openIn = 0; }

    // --- your shove, with a little forgiveness for clicking early ---
    if (inp.shove && cool <= 0) { cool = 0.42; buffer = 0.14; if (open <= 0) { W.missed = true; } }
    if (buffer > 0 && open > 0) { buffer = -1; W.missed = false; open = 0; W.opening = 0; W.openT = -1; next = Math.max(next, 0.9); imp += GAIN * (0.9 + 0.2 * W.stamina); W.stamina = clamp(W.stamina - 0.05); on('shove', GAIN); }
    else if (W.missed && buffer <= 0) { W.missed = false; imp -= 0.018; bv += 0.55 * (Math.sign(W.balance) || rng.sign()); W.stamina = clamp(W.stamina - 0.03); on('whiff'); }

    const d = imp * (1 - Math.exp(-9 * dt)); imp -= d; W.push = clamp(W.push + d * mud, -1, 1);
    if (!rallied && W.push > W.win * 0.62) { rallied = true; next = Math.min(next, 0.25); on('rally'); }
    if (W.push >= W.win || W.push <= -1) { W.end = W.push > 0 ? 1 : -1; W.opening = W.surge = 0; W.tellT = W.openT = -1; on('end', W.end); }
  };

  function begin(dur, fake, on) { tell = { t: 0, dur, fake }; W.tellT = 0; on('tell', dur); }
  function land(on) {
    tell = null; W.tellT = -1; next = GAP * rng.range(0.8, 1.2);
    if (habit.lean) { lean = 1.5; return on('lean'); }
    if (W.braced) { imp -= 0.022; openIn = 0.1; on('block'); }
    else { const s = rng.sign(); imp -= LOSS * (rallied ? 1.1 : 1); bv += s * by(0.9, 1.7); W.stamina = clamp(W.stamina - 0.05); if (again) openIn = 0.25; on('surge', LOSS); }          // a second one in a row always takes him too far
    if (habit.double && !again) { again = 1; openIn = -1; begin(TELL * 0.72, false, on); on('again'); } else again = 0;
  }
  return W;
}

/** Plays like a person of the given skill 0..1: late, distracted, sometimes wrong. Returns the same object every call. */
export function createWrestler(rng, skill) {
  const o = { push: true, brace: false, lean: 0, shove: false }; let saw = false, will = false, react = 0, sawOpen = false, willShove = false, reactOpen = 0, leanT = 0;
  return (W, dt) => {
    o.shove = false; o.push = true;
    if (W.tellT >= 0) { if (!saw) { saw = true; will = rng.chance(0.28 + 0.7 * skill); react = lerp(0.62, 0.24, skill) * rng.range(0.85, 1.25); } if (will && W.tellT > react) o.push = false; } else if (saw && W.surge >= 1) o.push = !will; else saw = false;
    if (W.openT >= 0) { if (!sawOpen) { sawOpen = true; willShove = rng.chance(0.4 + 0.58 * skill); reactOpen = lerp(0.5, 0.2, skill) * rng.range(0.8, 1.25); } if (willShove && W.openT > reactOpen) { o.shove = true; willShove = false; } } else sawOpen = false;
    if ((leanT -= dt) <= 0) { leanT = lerp(0.3, 0.07, skill); const b = W.balance; o.lean = Math.abs(b) > lerp(0.42, 0.1, skill) && rng.chance(0.55 + 0.45 * skill) ? -Math.sign(b) : 0; }
    return o;
  };
}
