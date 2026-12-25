// Whispering Walt. Somewhere out there a lady moose is lonely. She is made of plywood. Walt is in the bush behind her, doing the voice.
import { dist2, yawTo, fwdX, fwdZ, wrapPi } from '../../../core/math.js';
import { N } from '../../../content/lines.js';
import { hold, scan } from '../moves.js';
import { alarm } from '../hunt.js';

const EVERY = 14, COURT = 15;                            // seconds between calls; how close to her you have to come
/** A thick bush to hide in and, in front of it, a stage for the decoy that can be seen from around. */
function stage(H, x, z) {
  const { G } = H, R = G.rng; let best = null, bs = -1e9; for (let i = 0; i < 26; i++) {
    const p = H.nav.spot(x + R.range(-22, 22), z + R.range(-22, 22), 3, 4), y = R.range(0, 6.283), d = R.range(12, 18), q = { x: p.x + fwdX(y) * d, z: p.z + fwdZ(y) * d }; if (H.nav.solid(q.x, q.z, 1.2) || G.terrain.waterDepthAt(q.x, q.z) > 0 || G.terrain.slopeAt(q.x, q.z) > 0.6) continue;
    const see = G.sight({ x: p.x, y: G.terrain.heightAt(p.x, p.z) + 1.1, z: p.z }, { x: q.x, y: G.terrain.heightAt(q.x, q.z) + 1.5, z: q.z }); const s = G.veg.coverAt(p.x, p.z) - G.veg.coverAt(q.x, q.z) * 0.8 + see * 2; if (s > bs) { bs = s; best = { hide: p, cow: q, yaw: y }; }
  } return best;
}
function lady(a, hide, at, yaw) { const { H } = a; H.unplace(a.cow?.prop); a.pos.set(hide.x, H.G.terrain.heightAt(hide.x, hide.z), hide.z); a.yaw = a.head = a.post = yaw; a.cow = { x: at.x, z: at.z, up: true, prop: H.place('decoy', { x: at.x, z: at.z, yaw: yaw + Math.PI / 2 }) }; if (a.meet) a.meet.at = a.cow; }
/** Has somebody run into her? The finished prop knows by itself. */
const floored = (c, P) => (c.prop && 'fallen' in c.prop ? c.prop.fallen : dist2(P.pos.x, P.pos.z, c.x, c.z) < 1.25 && P.speed > 4);
/** Open for business near x, z. */
function pitch(a, x, z) { const s = stage(a.H, x, z); if (s) lady(a, s.hide, s.cow, s.yaw); return !!s; }
export const type = {
  nerve: 0.6, hidden: true, aloof: true, busy: true, range: [6, 60], react: { freeze: 4, cower: 3, run: 2 }, snap: 1,
  setup(a, o) {
    a.alone = true; a.scent = { kind: 'cow', truth: 'fake', reveal: 2, lines: a.def.scent }; a.eyeH = 1.05; a.focus = 0.5; if (!pitch(a, o.x, o.z)) lady(a, a.pos, { x: o.x + fwdX(a.yaw) * 14, z: o.z + fwdZ(a.yaw) * 14 }, a.yaw);
    const { G } = a.H; a.meet = G.interact.add({ at: a.cow, r: 3.4, label: 'Introduce yourself', hold: 1, can: () => a.cow.up && a.alive, done: () => { a.met = true; G.narrate(G.rng.pick(N.fakecow || ['She is plywood.'])); } });
  },
  gone(a) { a.H.G.interact.remove(a.meet); },
  /** Doris goes over if you run into her. He takes it badly. */
  tick(a) { const P = a.H.G.player, c = a.cow; if (!c.up || !floored(c, P)) return; c.up = false; if (!a.alive || a.retired) return; a.type.aloof = false; if (a.unaware) a.alarm(true); a.go('stagger'); },
  *stagger(a) { a.act = 'freeze'; a.look = { x: a.cow.x, y: a.pos.y + 0.6, z: a.cow.z }; a.H.speech.line(a, 'decoy', 'alert'); yield* hold(1); a.act = 'cower'; yield* hold(2.2); a.act = null; },
  *calm(a) {
    const { H } = a, { G } = H, P = G.player; let c = a.cow; a.act = 'kneel'; a.face = a.post; let next = 1.5, wary = 0, felt = 0, bored = 0;
    for (;;) {
      const dt = yield, near = dist2(P.pos.x, P.pos.z, c.x, c.z); a.detect = 0;
      // Nobody has come by for ages. Pack her up and try somewhere closer.
      if ((bored = a.dist > 110 && !H.engaged() ? bored + dt : 0) > 20) { bored = 0; const p = G.director.around(60, 95, 0.4); if (pitch(a, p.x, p.z)) { c = a.cow; a.face = a.post; next = 2; } continue; }
      if ((next -= dt) <= 0 && near > 9) { next = EVERY - 3; a.act = 'call'; H.speech.line(a, 'idle', 'call', { secs: 3 }); G.events.emit('call:fake', { x: c.x, z: c.z, hunter: a }); yield* hold(3, () => near < 9); a.act = 'kneel'; continue; }
      // Something large is behind him.
      const behind = a.dist < 5 && Math.abs(wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw)) > 1.3; felt = behind && !P.charging ? felt + dt : Math.max(0, felt - dt); if (felt > 1.6) { a.act = 'freeze'; H.speech.line(a, 'behind', 'whisper', { prio: 60 }); yield* hold(1.9); a.type.aloof = false; a.alarm(); return; }
      if (near < COURT && P.alive && !H.engaged() && G.sight({ x: a.pos.x, y: a.pos.y + 1.1, z: a.pos.z }, P.eye) > 0.2) { if (!wary) H.speech.line(a, 'peek', 'whisper'); wary += dt; } else wary = Math.max(0, wary - dt * 0.5);
      if (wary > (a.met ? 0.2 : 1.7)) { a.type.aloof = false; a.alarm(); return; }
    }
  },
  /** He opens from where he kneels; only when the lady is gone or you are on top of him does he behave like everybody else. */
  *alarm(a) {
    const { H } = a, P = H.G.player; a.face = 'player'; for (let i = 0; i < 3 && a.cow.up && a.dist > 7;) { if (a.sight < 0.22) { yield* scan(a, 1, () => a.sight > 0.24); if (a.detect < 0.3) i++; continue; } const r = yield* H.guns.shot(a); if (r === 'fired') { i++; yield* H.guns.reload(a); } else yield* hold(0.4); }
    a.eyeH = 1.62; yield* alarm(a);
  },
};
