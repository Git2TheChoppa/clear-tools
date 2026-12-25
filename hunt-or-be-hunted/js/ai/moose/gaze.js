// Your eyes in a fight. They stay on him for as long as you let them: on a long lens while he is far away, wide open when he is on top of you, and
// round with him when he thunders past. Any firm push of the mouse or thumb away from him wins at once.
// Everything here runs on real time, once per picture, so that neither a freeze nor slow motion makes the view sticky.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, smooth, wrapPi, yawTo } from '../../core/math.js';

const DEG = Math.PI / 180, WIDE = 78, V = new THREE.Vector3();
/** The lens that makes something h metres tall fill `share` of the picture's height from d metres away. */
const lensFor = (h, share, d) => (2 * Math.atan(h / (2 * share * Math.max(0.5, d)))) / DEG;

export function createGaze(G) {
  const P = G.player, asks = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const Z = {
    a: null, mode: '',                 // who, and how: meet duel run wait pass clash face body flight
    lens: WIDE, snap: 6, on: false,    // what the camera should zoom to, and how quickly
    guard: 0, low: 0,                  // head down behind the antlers, 0..1: as it is, as it should be
    w: 0, own: 0, dark: 0, d: 9,       // how firmly the eyes hold on, how long the hand has had them, darker edges, how far away he is
  };
  let rate = 0, turn = 0, yaw0 = 0, was = 0, side = 1, t = 0, froze = 0, level = 0, body = null, after = 0;
  const kick = { back: 0, pitch: 0, roll: 0, lens: 0, k: 9 }, lean = { x: 0, y: 0, z: 0, pitch: 0, roll: 0 }, now = { x: 0, y: 0, z: 0, pitch: 0, roll: 0 };
  const calm = () => !!asks?.matches, tall = () => G.camera.aspect < 0.8, thumb = () => G.input.device === 'touch';

  const more = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a);
  /** Look at a from now on, in this manner. Asking for what is already the case changes nothing. */
  Z.see = (a, mode, o = {}) => { if (Z.a === a && Z.mode === mode && !o.again) return; if (!Z.a) { Z.w = 0; rate = 0; } Z.a = a; Z.mode = mode; Z.on = !!a; t = 0; if (mode === 'run') froze = clamp(Z.lens, 48, 60); if (mode === 'pass') { side = o.side || 1; yaw0 = P.yaw; was = 0; turn = rate; } if (mode === 'flight') { body = o.body; after = 0; level = clamp(P.pitch, -0.12, 0.08); } };
  /** Eyes free. */
  Z.free = () => { Z.a = null; Z.mode = ''; Z.on = false; Z.low = 0; body = null; Object.assign(lean, { x: 0, y: 0, z: 0, pitch: 0, roll: 0 }); };
  /** Something hit something: the view is knocked back, up or sideways for a moment. back in metres, angles in radians, lens in degrees (minus = closer), secs until it has settled. */
  Z.jolt = ({ back = 0, pitch = 0, roll = 0, lens = 0, secs = 0.3 }) => { const s = calm() ? 0.25 : 1; kick.back = more(kick.back, back * s); kick.pitch += pitch * s; kick.roll += roll * s; kick.lens = more(kick.lens, lens * s); kick.k = 3.2 / secs; };
  /** Where the head is held while antlers are locked, away from its usual place. */
  Z.lean = (o) => { Object.assign(lean, o); };
  /** Is he near the middle of the picture? */
  Z.centred = (deg = 12) => !!Z.a && Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, Z.a.pos.x, Z.a.pos.z) - P.yaw)) < deg * DEG;

  function aim(a) {
    if (Z.mode === 'flight' && body) { V.set(body.com.x, body.com.y, body.com.z); return; }
    if (Z.mode === 'face' || Z.mode === 'wait') { a.model.headWorld(V); return; }
    const s = a.scale, f = Z.mode === 'pass' || a.down ? 0 : 0.6; V.set(a.pos.x + fwdX(a.yaw) * f * s, a.pos.y + (a.down ? 0.75 : 1.45) * s, a.pos.z + fwdZ(a.yaw) * f * s);
  }
  /** What the lens should be, in degrees of picture height. */
  function lens(a, d) {
    if (calm()) return Z.mode === 'meet' ? 44 : Z.mode === 'flight' || Z.mode === 'body' ? 56 : 66; const up = tall(), s = a.scale;
    switch (Z.mode) {
      case 'meet': return clamp(lensFor(2.5 * s, up ? 0.3 : 0.44, d), 22, WIDE);
      case 'body': return clamp(lensFor((a.down ? 1.9 : 2.5) * s, up ? 0.28 : 0.42, d), 18, WIDE);
      case 'face': return clamp(lensFor(1.05 * s, up ? 0.34 : 0.5, d), 17, 60);
      case 'wait': return clamp(lensFor(1.05 * s, up ? 0.34 : 0.5, d), 40, 60);
      case 'run': return froze;
      case 'pass': return up ? WIDE : clamp(froze + 8, 56, 68);
      case 'clash': return up ? 80 : 72;
      case 'flight': return clamp(lensFor(2.6 * s, up ? 0.26 : 0.36, d), 20, 70);
      default: return clamp((2 * Math.atan(3.2 / Math.max(1, d))) / DEG, 44, WIDE);
    }
  }
  /** Once per picture, r = real seconds. Turns your head; frame() then moves the camera. */
  Z.tick = (r) => {
    if (r <= 0) return; t += r; const a = Z.a, I = G.input.look, busy = !P.alive || G.state !== 'play' || P.locked?.look;
    Z.guard = damp(Z.guard, Z.low, 6, r); for (const k of ['back', 'pitch', 'roll', 'lens']) kick[k] = damp(kick[k], 0, kick.k, r); for (const k in lean) now[k] = damp(now[k], lean[k], 9, r); Z.dark = damp(Z.dark, Z.mode === 'pass' ? 0.55 : 0, Z.mode === 'pass' ? 12 : 5, r);
    if (!a) { Z.lens = WIDE; Z.snap = 5; rate = 0; return; }
    aim(a); const dx = V.x - P.pos.x, dz = V.z - P.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz), off = wrapPi(to - P.yaw); Z.d = d;
    Z.lens = lens(a, d); Z.snap = Z.mode === 'pass' || Z.mode === 'wait' ? 7 : Z.mode === 'face' || Z.mode === 'body' ? 13 : Z.mode === 'meet' ? 3.2 : Z.mode === 'run' ? 8 : 9;
    if (busy) { rate = 0; return; }
    // the hand: pushing away from him takes the eyes with it, and they come back by themselves
    const hand = -I.x / r, away = Math.abs(hand) > 0.87 && hand * off < 0 && Math.abs(off) > 0.03; if (away && Z.mode !== 'pass') Z.own = Z.mode === 'meet' || Z.mode === 'flight' ? 9 : 0.5; Z.own = Math.max(0, Z.own - r); Z.w = Z.own > 0 ? 0 : Math.min(1, Z.w + r / 0.4);
    if (Z.mode === 'pass') {                                                        // round with him, always the way he went, never the short way back
      let b = wrapPi(to - yaw0); if (b * side < -0.5) b += side * Math.PI * 2; const speed = clamp((b - was) / r, -9, 9); was = b; const err = yaw0 + b - unwrapped(yaw0, side); if (calm()) { if (b * side > 1.9) { P.yaw = wrapPi(to); Z.blink = 1; } return; }
      turn = damp(turn, clamp(0.8 * speed + 4 * err, -4.2, 4.2), 16, r); P.yaw = wrapPi(P.yaw + turn * r); rate = turn;
    } else {
      const sharp = Z.mode === 'face' || Z.mode === 'wait' || Z.mode === 'body' || Z.mode === 'flight', free = sharp ? 0.01 : (thumb() ? 3.5 : 6) * DEG, gain = sharp ? 7 : thumb() ? 4 : 3.2, cap = sharp ? 4.4 : Z.mode === 'meet' ? 1.8 : 2.6;
      const want = Math.sign(off) * Math.min(cap, gain * Math.max(0, Math.abs(off) - free)) * Z.w * (P.winding ? 0.7 : 1); rate = damp(rate, want, sharp ? 16 : 10, r); P.yaw = wrapPi(P.yaw + clamp(rate * r, -Math.abs(off), Math.abs(off)));
    }
    const up = Math.atan2(V.y - P.eye.y, Math.max(0.8, d)); if (Z.mode === 'flight') { const want = clamp(up + Math.atan(0.16 * Math.tan(G.camera.fov * 0.00873)), -0.4, 0.95); P.pitch += clamp((want - P.pitch) * (1 - Math.exp(-7 * r)), -2.8 * r, 2.8 * r) * Z.w; }
    else { const want = clamp(up, -0.85, 0.12), gap = want - P.pitch, slack = Z.mode === 'duel' || Z.mode === 'run' ? 0.03 : 0; P.pitch += clamp(Math.sign(gap) * Math.max(0, Math.abs(gap) - slack) * (1 - Math.exp(-(Z.mode === 'face' || Z.mode === 'body' ? 8 : 4) * r)), -1.6 * r, 1.6 * r) * Math.max(Z.w, Z.mode === 'pass' ? 1 : 0); }
  };
  /** Your heading as an angle that keeps counting past half a turn, in the direction of the pass. */
  const unwrapped = (from, dir) => { let b = wrapPi(P.yaw - from); if (b * dir < -0.9) b += dir * Math.PI * 2; return from + b; };
  /** After the player has placed the camera: knocks, and the head held low against his. */
  Z.frame = (cam) => {
    const any = Math.abs(now.x) + Math.abs(now.y) + Math.abs(now.z) + Math.abs(now.pitch) + Math.abs(now.roll) + Math.abs(kick.back) + Math.abs(kick.pitch) + Math.abs(kick.roll) + Math.abs(kick.lens) > 1e-3; if (!any) return; if (Math.abs(kick.lens) > 0.02) { cam.fov += kick.lens; cam.updateProjectionMatrix(); }
    cam.position.x += fwdX(P.yaw) * (now.z - kick.back) - fwdZ(P.yaw) * now.x; cam.position.z += fwdZ(P.yaw) * (now.z - kick.back) + fwdX(P.yaw) * now.x; cam.position.y += now.y; cam.rotateX(now.pitch + kick.pitch); cam.rotateZ(now.roll + kick.roll);
  };
  /** The camera's own zoom: base lens for this moment, or null when nobody is being looked at. */
  Z.zoom = () => (Z.on ? Z.lens : null);
  /** How fast the hand turns the head: on a long lens a small movement is a big one. */
  Z.slower = () => (Z.on && Z.lens < 70 ? Math.tan((G.camera.fov * DEG) / 2) / Math.tan(39 * DEG) : 1);
  return Z;
}
