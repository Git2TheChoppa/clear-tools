// The Kyles. One rented moose suit, two men, no plan for what happens after the unzipping.
import * as THREE from 'three';
import { yawTo, fwdX, fwdZ } from '../../../core/math.js';
import { hold, walkTo } from '../moves.js';
import { alarm } from '../hunt.js';

const REACH = 9, HALF = 0.62;                            // metres at which the suit opens; from the middle of the suit to either Kyle

/** Gives the animal model the few methods a person's model has. */
function suit(a) {
  const { H } = a, G = H.G, m = G.creatures.spawn('costume', {}), st = {}; const gun = new THREE.Vector3();
  return { suit: m, group: m.group, update(dt, s) { st.speed = Math.abs(s.speed || 0); st.action = a.folded ? 'lie' : a.act === 'graze' ? 'graze' : a.act === 'moo' ? 'call' : st.speed > 2.4 ? 'run' : st.speed > 0.1 ? 'walk' : 'idle'; st.t = a.t; st.headYaw = Math.sin(a.t * 0.7) * 0.4; st.headPitch = a.unzipped ? -0.5 : 0; st.alert = a.unaware ? 0.2 : 1; m.update(dt, st); }, muzzle: (out = gun) => out.set(a.pos.x + fwdX(a.yaw) * 1.25, a.pos.y + 1.2, a.pos.z + fwdZ(a.yaw) * 1.25), headWorld: (out) => m.headWorld(out), setVisible: (v) => m.setVisible(v), dispose: () => m.dispose() };
}
export const type = {
  nerve: 9, stoic: true, hidden: true, aloof: true, dark: true, busy: true, range: [0, 26], model: suit, react: { gasp: 1 },
  setup(a) { a.realName = a.name; const who = /(\w+)s$/.exec(a.name)?.[1] || 'Kyle'; a.who = who; if (who !== 'Kyle') a.wording = (t) => t.replace(/KY+LE/g, who.toUpperCase()).replace(/Kyle/g, who); a.name = 'Cow?'; a.scent = { kind: 'cow', truth: 'fake', reveal: 2, lines: a.def.scent }; a.radius = 0.75; a.scentY = 1.2; a.eyeH = 1.3; },
  tick(a) { if (a.name === 'Cow?' && (a.smell?.n || 0) >= 2) a.name = a.realName; if (a.barrel) a.barrel.visible = a.model.group.visible; },
  gone(a) { a.barrel?.parent?.remove(a.barrel); },
  /** Shuffle, graze unconvincingly, moo, argue about left and right. */
  *calm(a) {
    const { H } = a, G = H.G, P = G.player, R = G.rng; let moo = 2;
    for (;;) {
      a.detect = 0; const far = a.dist > 60; a.act = null; const y = yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) + R.range(-0.5, 0.5), d = Math.min(a.dist - 3, far ? 26 : 9), p = H.nav.spot(a.pos.x + fwdX(y) * d, a.pos.z + fwdZ(y) * d, 3), ready = () => a.dist < REACH && P.alive && !H.engaged() && a.sight > 0.1;
      yield* walkTo(a, p.x, p.z, far ? 2.3 : 0.95, { near: 1.5, max: 12, stop: () => { a.detect = 0; return ready() || (moo -= G.dt) < 0; } });
      if (moo < 0) { moo = R.range(5, 9); a.act = R.chance(0.5) ? 'graze' : 'moo'; const inside = a.dist < 20 && R.chance(0.45); H.speech.line(a, inside ? 'inside' : 'moo', inside ? 'whisper' : 'talk', { prio: 42 }); yield* hold(R.range(1.8, 3), ready); }
      if (ready()) { yield* unzip(a); return; }
    }
  },
  *alarm(a) { yield* alarm(a); },
  /** Two men do not fit through one flight path. */
  hit(a, h) {
    const { H } = a, G = H.G; a.alive = false; H.speech.hush(a); G.events.emit('hunter:down', { hunter: a, hit: h }); H.offDuty(a); const l = Math.hypot(h.dirX, h.dirZ) || 1; const recs = [`Front ${a.who}`, `Back ${a.who}`].map((name, i) => {
      const k = i ? -HALF : HALF, q = H.extra({ ...a.def, name, id: 'kyles', type: 'stroller', weapon: 'none', xp: 35, hp: 1, scale: i ? 0.97 : 1.02 }, { x: a.pos.x + fwdX(a.yaw) * k, z: a.pos.z + fwdZ(a.yaw) * k, yaw: a.yaw, name }); q.retired = true; q.wording = a.wording; q.settle(); q.takeDown(h); const s = (i ? -1 : 1) * 0.22;
      return G.combat.launch(q, { ...h, power: h.power * (i ? 0.86 : 1) + 0.08, dirX: h.dirX / l - (h.dirZ / l) * s, dirZ: h.dirZ / l + (h.dirX / l) * s });
    });
    G.fx.burst({ x: a.pos.x, y: a.pos.y + 1.3, z: a.pos.z, n: 26, kind: 'feather', color: [0.2, 0.13, 0.08], size: 0.12, speed: 4.5, up: 1.2, spread: 1.2, life: 2.6, drag: 1.5, gravity: 0.25, flutter: 1 }); a.folded = 0.001; a.next = 'down'; a.pair = recs; return Object.assign(recs[0], { launch: false });
  },
  /** What is left of the suit settles onto the grass. */
  *down(a) { const g = a.model.group, s = g.scale.y; while (a.folded < 1) { a.folded = Math.min(1, a.folded + (yield) * 2.2); g.scale.y = s * (1 - 0.8 * a.folded ** 2); } yield* hold(24, () => a.dist > 60); a.vanish(); },
};
function* unzip(a) {
  const { H } = a, G = H.G; a.goal = null; a.face = 'player'; H.speech.line(a, 'unzip', 'alert', { prio: 95 }); a.unzipped = true; yield* hold(0.55); a.barrel = H.gear.model('rifle'); a.model.group.add(a.barrel); a.barrel.position.set(0, 1.15, -0.75); a.name = a.realName; G.fx.burst({ x: a.pos.x + fwdX(a.yaw) * 0.8, y: a.pos.y + 1.2, z: a.pos.z + fwdZ(a.yaw) * 0.8, n: 8, kind: 'puff', color: [0.3, 0.22, 0.15], size: 0.3, speed: 1.5, life: 0.7 }); yield* hold(0.4); a.type.aloof = false; a.startled = true; a.alarm();
}
