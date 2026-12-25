// You. Movement, gait, camera, charge, senses. First person: the camera sits between the eyes of a bull moose.
import * as THREE from 'three';
import { clamp, lerp, damp, dampAngle, smooth, wrapPi, noise2, fwdX, fwdZ, TAU } from '../core/math.js';

const EYE = 2.18, GRAV = 13.5;
export const KNEE = 0.95; // logs, stumps and stones up to here he just steps over
export function createPlayer(G) {
  const P = {
    kind: 'player', faction: 'moose', name: 'Bartholomoose', pos: new THREE.Vector3(-122, 0, -88), vel: new THREE.Vector3(), yaw: 0, pitch: 0, eye: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, -1),
    radius: 0.72, height: 2.3, alive: true, scale: 1,
    hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, mass: 380, rack: 92, musk: 10, senses: 1,
    speed: 0, gait: 0, grounded: true, vy: 0, swim: 0, underwater: 0, diving: false, breath: 1,
    windup: 0, winding: false, charging: false, chargeT: 0, chargeDur: 0, chargeYaw: 0, chargePower: 0, chargeSpeed: 0, chargeHits: 0, swipeT: 0, swipeSide: 1, kickT: 0, bellowT: 0, stun: 0, pressAt: -9,
    still: 0, eating: 0, eatLow: 0.6, lick: 0, sneaking: false, galloping: false, sniff: 0, cover: 0, visibility: 0.5, noise: 0, lit: 1,
    antlers: { size: 0.8, points: 8, seed: 7, velvet: 0, left: true, right: true }, effects: {}, locked: null, hideRig: false, god: false, lastHurt: -99, hurtDir: null,
    /** Set by the calendar/progression each time something changes. All multiplicative unless named +. */
    mods: null,
  };
  const cam = G.camera; let shakeA = 0, shakeT = 0, shakeD = 1, bobY = 0, eyeY = EYE, roll = 0, fov = 78, kickP = 0, kickY = 0, track = null, zoom = 0, fallV = 0, landDip = 0, asked = false, over = false;
  const q = new THREE.Euler(0, 0, 0, 'YXZ');

  let alarm = -99, heard = -99; G.events.on('bullet:fire', ({ by }) => { if (by === P) return; if (G.time - heard > 15) alarm = G.time; heard = G.time; }); // the first and the latest shot of this encounter

  /** Nobody stands with his nose against a rock. He goes round it, on the side where less of it is in the way, and stays on that side until he is past. */
  let side = 0, slide = 0, touched = -9; const skirt = ({ it, nx, nz }, dt) => {
    const into = -(P.vel.x * nx + P.vel.z * nz); if (into < 0.4 || (it.shape === 'box' && it.kind !== 'rock' && it.kind !== 'log')) return;
    const off = G.time - touched; touched = G.time; if (off > 0.6) side = (it.x - P.pos.x) * P.vel.z < (it.z - P.pos.z) * P.vel.x ? 1 : -1; slide = damp(off > 0.1 ? 0 : slide, Math.min(3, into), 9, dt); const s = slide * side * dt; P.pos.x -= nz * s; P.pos.z += nx * s;
  };
  G.events.on('input:drop', () => { P.winding = asked = false; P.windup = 0; });
  /** The two motion sliders in the settings, turned down further where the device asks for less motion. */
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), motion = (slider) => G.save.data.settings[slider] * (calm?.matches ? 0.3 : 1);
  P.addShake = (a, d = 0.4) => { a *= motion('shakes'); if (a > shakeA * (1 - shakeT / shakeD)) { shakeA = a; shakeD = d; shakeT = 0; } };
  P.recoil = (p, y = 0) => { const k = motion('shakes'); kickP += p * k; kickY += y * k; };
  /** Follow somebody through the air with your eyes until shortly after he is down, then look level again. Looking around yourself ends it. */
  P.trackBody = (body) => { if (G.fight?.phase) return; track = body && { body, t: 9, own: 0, frame: 0, level: track ? track.level : clamp(P.pitch, -0.12, 0.08) }; };
  P.teleport = (x, z, yaw = P.yaw) => { P.pos.set(x, G.terrain.heightAt(x, z), z); P.vel.set(0, 0, 0); P.vy = 0; P.yaw = yaw; P.pitch = 0; P.charging = P.winding = false; P.windup = 0; eyeY = EYE * P.scale; P._sync(0); };
  P.heal = (n) => { P.hp = Math.min(P.maxHp, P.hp + n); };
  P.hurt = (dmg, { from, by, kind = 'bullet' } = {}) => {
    if (!P.alive || P.god || P.locked?.immune) return 0; dmg *= P.mods?.armor ?? 1; const before = P.hp, shot = kind === 'bullet' || kind === 'arrow';
    if (!G.save.data.records.days) dmg = Math.min(dmg * 0.55, Math.max(3, before * 0.3)); // nobody should end up on a wall before he has lived through one day: the closer he gets to it, the less each hit takes
    if (shot && G.time - P.lastHurt < 1.2) dmg *= 0.5;                          // two at once
    if (dmg >= before && (before > 34 || G.time - alarm < 7)) dmg = Math.max(0, before - 6); // the first "killing" blow only nearly kills you, and nothing does until you have had 7 s to do something about the shooting
    P.hp = Math.max(0, P.hp - dmg); P.lastHurt = G.time; P.hurtDir = from ? Math.atan2(-(from.x - P.pos.x), -(from.z - P.pos.z)) : null; const s = clamp(dmg / 34, 0.35, 1.5);
    P.addShake(0.8 * s, 0.45); P.recoil(-0.05 * s, (P.hurtDir === null ? 0 : Math.sin(wrapPi(P.hurtDir - P.yaw))) * 0.09 * s); G.post.fx.hurt = Math.min(1, G.post.fx.hurt + 0.55 * s); G.hitstop(45);
    G.events.emit('player:hurt', { dmg, from, by, kind, dir: P.hurtDir }); if (P.hp <= 0) { P.alive = false; P.charging = P.winding = false; G.events.emit('player:death', { by, kind }); } return dmg;
  };
  /** held = by holding and letting go, not by a click at a gallop */
  P.startCharge = (power, held = false) => {
    const L = P.locked; if ((L && !L.soft) || P.stun > 0 || P.swim > 0.5) return; const m = P.mods, run = G.combat.runUp(power); P.charging = true; P.chargeT = 0; P.chargePower = power = run.power; P.chargeSpeed = lerp(11, 15.8, power) * m.chargeSpeed; P.chargeDur = L ? (run.far || 5) / P.chargeSpeed + 0.15 : Math.max(lerp(1.15, 2.7, power) * m.chargeTime, run.far / P.chargeSpeed); P.chargeYaw = P.yaw; P.chargeHits = 0; P.windup = 0; P.winding = false; if (!L) P.stamina -= 16 * m.stamina; P.recoil(0.05); G.events.emit('player:charge:start', { power, held });
  };
  P.endCharge = (why = 'done') => { if (!P.charging) return; P.charging = false; P.chargeCool = 0.35; G.events.emit('player:charge:end', { why, hits: P.chargeHits }); };
  /** Stop dead against something solid. */
  P.bonk = (strength = 1) => { P.endCharge('bonk'); P.vel.multiplyScalar(-0.25); P.stun = Math.max(P.stun, 0.55 * strength); P.addShake(1.1 * strength, 0.5); P.recoil(-0.16 * strength); G.hitstop(80); };

  P.update = (dt) => {
    const I = G.input, T = G.terrain, m = P.mods, L = P.locked; const live = P.alive && !L?.input && G.state === 'play';
    // --- look ---
    const lookK = (P.charging ? 0.6 : P.winding ? 0.85 : 1) * (1 - 0.35 * P.sniff) * (G.fight?.gaze?.slower() ?? 1);
    if (P.alive && !L?.look && G.state === 'play') { P.yaw = wrapPi(P.yaw - I.look.x * lookK); P.pitch = clamp(P.pitch - I.look.y * lookK, -1.3, 1.25); }
    const drunk = P.effects.drunk > 0 ? Math.min(1, P.effects.drunk / 4) : 0; if (drunk) { P.yaw += (noise2(G.time * 0.6, 3) * 0.55) * dt * drunk; roll += noise2(G.time * 0.5, 9) * 0.02 * drunk; }
    for (const k in P.effects) if ((P.effects[k] -= dt) <= 0) delete P.effects[k];
    // --- intent ---
    let mx = live ? I.move.x : 0, my = live ? I.move.y : 0; if (P.stun > 0) { P.stun -= dt; mx *= 0.15; my *= 0.15; }
    P.sneaking = live && I.down('sneak') && P.swim < 0.5; const want = Math.hypot(mx, my); const tired = P.stamina < 3; if (tired) P.exhausted = true; if (P.stamina > 25) P.exhausted = false;
    P.galloping = live && (!L?.soft || L.run) && I.down('sprint') && my > 0.3 && !P.sneaking && !P.exhausted && P.swim < 0.5;
    const slow = P.effects.slow > 0 ? 0.55 : 1;
    // --- charge / attack ---
    P.swipeT = Math.max(0, P.swipeT - dt); P.kickT = Math.max(0, P.kickT - dt); P.bellowT = Math.max(0, P.bellowT - dt); P.chargeCool = Math.max(0, (P.chargeCool || 0) - dt);
    // A press while he cannot act yet waits for as long as the button stays down
    if (live && I.pressed('attack') && G.family?.take()) { P.pressAt = -9; asked = false; } else if (live && I.pressed('attack')) { P.pressAt = G.real; asked = true; } else if (live && L?.soft && I.down('attack')) asked = true; else if (!live || (!I.down('attack') && G.real - P.pressAt > 0.2)) asked = false;
    if (live && P.stun <= 0 && P.swim < 0.5) {
      if (asked && !P.charging && !P.winding && P.chargeCool <= 0) { asked = false; if (!L?.soft && !G.family?.busy() && P.speed > 8.2 && P.stamina > 12) P.startCharge(0.72); else { P.winding = true; P.windup = 0.001; } }
      if (P.winding) {
        if (I.down('attack') && !L?.fires?.()) { const w0 = P.windup; P.windup = Math.min(1, P.windup + ((L?.soft ? dt / Math.max(0.05, G.rate || 1) : dt) / 0.8) * m.windup); if (w0 < 0.5 && P.windup >= 0.5) G.events.emit('player:paw'); if (w0 < 1 && P.windup >= 1) G.events.emit('player:ready'); }
        else if (G.family?.keeps()) { P.winding = false; P.windup = 0; }
        else if (L?.soft) { if (!L.keeps()) { P.ring = P.windup; P.startCharge(Math.max(0.45, smooth(0.1, 1, P.ring)), true); } }
        else { const w = P.windup; P.winding = false; P.windup = 0; if ((w < 0.2 && !G.combat.eager()) || P.stamina <= 8) { if (P.swipeT <= 0) { P.swipeT = 0.5; P.swipeSide *= -1; P.recoil(0.02, 0.05 * P.swipeSide); G.events.emit('player:swipe', { side: P.swipeSide }); } } else P.startCharge(smooth(0.1, 1, w), w >= 0.2); }
      }
      if (I.pressed('kick') && P.kickT <= 0 && !P.charging) { P.kickT = 0.85; P.recoil(-0.14); P.addShake(0.35, 0.25); G.events.emit('player:kick'); }
      if (I.pressed('bellow') && P.bellowT <= 0 && G.family?.call()) P.bellowT = 1; else if (I.pressed('bellow') && P.bellowT <= 0) { P.bellowT = 3.2; G.events.emit('player:bellow'); }
      if (I.pressed('jump') && G.fight?.hop?.(mx)) { /* a step aside: game/fight.js moves him */ } else if (I.pressed('jump') && P.grounded && !P.charging) { P.vy = 5.4; P.grounded = false; P.stamina -= 6; G.events.emit('player:jump'); }
      if (P.charging && my < -0.5) P.endCharge('cancel');
    } else if (!live) { P.winding = false; P.windup = 0; }
    P.eating = damp(P.eating, P.eatingNow ? P.eatLow : live || P.locked ? P.lick : 0, 6, dt); P.lick = 0;
    P.sniff = damp(P.sniff, live && I.down('sniff') && !P.charging ? 1 : 0, 7, dt);
    // --- horizontal motion ---
    const depth = T.waterDepthAt(P.pos.x, P.pos.z), wl = T.waterHeightAt(P.pos.x, P.pos.z); const wade = smooth(0.4, 1.4, depth); P.swim = damp(P.swim, depth > 1.75 ? 1 : 0, 6, dt);
    let top = P.galloping ? 10.6 * m.speed : P.sneaking ? 1.5 : 5.0 * lerp(1, m.speed, 0.5); if (P.winding) top = Math.min(top, 1.6); if (P.sniff > 0.3) top = Math.min(top, 2.6); if (P.swim > 0.5) top = 3.3 * m.swim; else top *= 1 - 0.45 * wade; top *= slow; if (P.exhausted) top = Math.min(top, 4.2);
    const fx = fwdX(P.yaw), fz = fwdZ(P.yaw), rx = -fz, rz = fx; let tx = 0, tz = 0;
    if (P.charging) {
      P.chargeT += dt; const steer = (1.5 + 0.6 * (1 - P.chargePower)) * m.steer; const pull = G.combat.pull(P.yaw); if (pull.lead) P.yaw = wrapPi(P.yaw + pull.off * Math.min(1, dt * 2.5)); P.chargeYaw += clamp(wrapPi(P.yaw + pull.off - P.chargeYaw), -steer * dt, steer * dt); const k = Math.min(1, P.chargeT / 0.22), s = P.chargeSpeed * k * (1 - 0.5 * wade) * slow; tx = fwdX(P.chargeYaw) * s; tz = fwdZ(P.chargeYaw) * s; if (!L) P.stamina -= 11 * m.stamina * dt;
      if (P.chargeT > P.chargeDur || P.swim > 0.5) P.endCharge();
    } else { const sx = mx * 0.68, sy = my < 0 ? my * (L?.soft ? 0.6 : 0.5) : my * (L?.near ?? 1); tx = (fx * sy + rx * sx) * top; tz = (fz * sy + rz * sx) * top; }
    const acc = P.charging ? 9 : !P.grounded ? 1.2 : want > 0.05 ? 5.2 : 7.5; P.vel.x = damp(P.vel.x, tx, acc, dt); P.vel.z = damp(P.vel.z, tz, acc, dt);
    if (P.swim > 0.3) { const f = T.flowAt(P.pos.x, P.pos.z); P.pos.x += f.x * dt * 0.6; P.pos.z += f.z * dt * 0.6; }
    if (!L?.move) {
      const n = T.normalAt(P.pos.x, P.pos.z, T._n); const up = -(P.vel.x * n.x + P.vel.z * n.z); const grade = clamp(up * 0.09, -0.15, 0.6); const steep = n.y < 0.62 ? 1 : 0;
      P.pos.x += P.vel.x * (1 - Math.max(0, grade)) * dt; P.pos.z += P.vel.z * (1 - Math.max(0, grade)) * dt; if (steep) { P.pos.x += n.x * 6 * dt; P.pos.z += n.z * 6 * dt; }
      const low = G.combat.hurdle(); if (low && !over && P.grounded) { P.vy = 1.2 + 0.12 * P.speed; P.grounded = false; } over = low;
      const hit = G.colliders.resolve(P.pos, P.radius, { feet: P.pos.y + (low ? KNEE : 0) }); if (hit) { G.combat.playerBump(hit, dt); if (!P.charging && !L) skirt(hit, dt); }
      const rad = Math.hypot(P.pos.x, P.pos.z), R = 455; if (rad > R) { P.pos.x *= R / rad; P.pos.z *= R / rad; }
    }
    P.speed = Math.hypot(P.vel.x, P.vel.z);
    // --- vertical ---
    const g = T.heightAt(P.pos.x, P.pos.z); const floatY = wl > -1e8 ? wl - 1.72 * P.scale : -1e9;
    if (P.swim > 0.4 && !P.diving && live && I.down('sneak') && P.breath > 0.15 && depth > 2.4) P.diving = true;
    if (P.diving) {
      P.breath -= dt / (26 * m.breath); const dv = my * Math.sin(P.pitch) * 2.8 - (I.down('sneak') ? 0.6 : -1.6) + (I.down('jump') ? 2.4 : 0); P.vy = damp(P.vy, dv, 3, dt); P.pos.y = Math.max(g, P.pos.y + P.vy * dt); if (P.breath <= 0 || !live || (P.pos.y >= floatY - 0.05 && !I.down('sneak'))) { P.diving = false; P.vy = 0; G.events.emit('player:surface'); } P.grounded = false;
    } else {
      P.breath = Math.min(1, P.breath + dt / 5); const floor = Math.max(g, P.swim > 0.3 ? floatY : -1e9);
      if (P.grounded) { if (P.pos.y - floor > 0.9 && P.swim < 0.3) { P.grounded = false; P.vy = 0; } else { P.pos.y = floor > P.pos.y ? damp(P.pos.y, floor, 22, dt) : damp(P.pos.y, floor, 16, dt); if (P.swim < 0.3 && P.pos.y < g) P.pos.y = g; } }
      else { P.vy -= GRAV * dt; P.pos.y += P.vy * dt; if (P.pos.y <= floor) { fallV = -P.vy; P.pos.y = floor; P.grounded = true; P.vy = 0; landDip = clamp(fallV * 0.03, 0, 0.35); if (fallV > 3) { G.events.emit('player:land', { v: fallV }); P.addShake(fallV * 0.05, 0.3); } } }
    }
    P.underwater = P.diving && P.pos.y + EYE * P.scale < (wl > -1e8 ? wl : -1e9) - 0.05 ? 1 : 0; G.post.fx.underwater = damp(G.post.fx.underwater, P.underwater, 14, dt);
    // --- stamina, regen ---
    if (P.galloping && P.speed > 6) P.stamina -= 9.5 * m.stamina * dt; else if (!P.charging && !P.winding) P.stamina += (P.speed < 0.5 ? 24 : 15) * m.regen * dt; P.stamina = clamp(P.stamina, 0, P.maxStamina);
    if (P.alive && G.time - P.lastHurt > 7 && P.hp < P.maxHp * 0.45) P.hp = Math.min(P.maxHp * 0.45, P.hp + 3.2 * dt);
    // --- gait and footfalls ---
    const running = P.charging || P.speed > 7.5, stride = running ? 4.6 : P.speed > 3.2 ? 3.0 : 1.9; if (P.grounded && P.swim < 0.5) { const p0 = P.gait; P.gait += (P.speed * dt) / stride; const beats = running ? [0, 0.16, 0.3] : P.speed > 3.2 ? [0, 0.5] : [0, 0.25, 0.5, 0.75]; for (const b of beats) if (Math.floor(P.gait - b) !== Math.floor(p0 - b) && P.speed > 0.5) step(b, running); }
    // --- being noticed ---
    P.still = P.speed < 0.25 && Math.abs(I.look.x) < 0.02 && P.windup === 0 ? P.still + dt : 0; P.cover = damp(P.cover, G.veg.coverAt(P.pos.x, P.pos.z), 4, dt);
    let vis = P.charging ? 1.6 : P.speed > 7 ? 1.25 : P.speed > 3 ? 0.85 : P.speed > 0.4 ? (P.sneaking ? 0.18 : 0.55) : lerp(0.5, m.treeform ? 0.02 : 0.14, smooth(0.4, 1.8, P.still)); vis *= 1 - 0.72 * P.cover; if (P.swim > 0.5) vis *= 0.45; if (P.underwater) vis = 0; vis *= lerp(1, 0.42, G.env.night) * (1 - 0.35 * G.env.mist) * m.stealth; P.visibility = vis;
    P.noise = (P.charging ? 1 : P.speed > 7 ? 0.85 : P.speed > 3 ? 0.45 : P.speed > 0.4 ? (P.sneaking ? 0.08 : 0.2) : 0) * m.quiet;
    P._sync(dt);
  };
  function step(beat, running) { const T = G.terrain, side = beat < 0.2 || beat === 0.5 ? 1 : -1; const s = T.surfaceAt(P.pos.x, P.pos.z, G.env.snowCover); const loud = P.noise; G.events.emit('player:step', { x: P.pos.x + -fwdZ(P.yaw) * 0.28 * side, z: P.pos.z + fwdX(P.yaw) * 0.28 * side, surface: s, loud, running, yaw: P.charging ? P.chargeYaw : P.yaw }); if (P.charging) P.addShake(0.16, 0.16); }

  /** One frame of watching a body fly. The number hangs in the upper third, so he belongs a little below the middle. */
  function follow(r) {
    const b = track.body, x = b.com.x - P.pos.x, y = b.com.y - P.eye.y, z = b.com.z - P.pos.z, d = Math.hypot(x, z), k = 1 - Math.exp(-6.5 * r), I = G.input.look; track.t = !b.airborne && b.age > 0.3 ? Math.min(track.t, 0.9) - r : track.t - r; track.own = Math.max(0, track.own + Math.abs(I.x) + Math.abs(I.y) - 0.3 * r);
    if (track.own > 0.4) track = null;
    else if (track.t > 0) { if (d > 1.2) P.yaw = wrapPi(P.yaw + clamp(wrapPi(Math.atan2(-x, -z) - P.yaw) * k, -3.6 * r, 3.6 * r)); const want = clamp(Math.atan2(y, d) + Math.atan(0.16 * Math.tan(cam.fov * 0.00873)), -0.35, 0.95); P.pitch += clamp((want - P.pitch) * k, -2.8 * r, 2.8 * r); zoom = calm?.matches ? 0 : damp(zoom, 78 - clamp(Math.atan((b.span || 15) / d) * 114.6, b.span ? 22 : 44, 78), b.span ? 5 : 2.6, r); }
    else { P.pitch = damp(P.pitch, track.level, 4, r); if (Math.abs(P.pitch - track.level) < 0.01) track = null; }
  }
  /** Place the camera from the body. Runs even when the sim is paused so menus over gameplay look alive. */
  let drawn = -1;
  P._sync = (dt) => {
    const sway = motion('bob'), L = P.locked, real = drawn !== G.frame ? Math.min(0.1, G.rdt || 0.016) : 0, Z = G.fight?.gaze; drawn = G.frame; if (real) Z?.tick(real); const sp = Math.min(1, P.speed / 11), ph = P.gait * TAU;
    const low = P.charging ? 1 : Math.max(smooth(0, 1, P.windup), Z?.guard || 0); const target = (EYE - 0.62 * low - (P.sneaking ? 0.28 : 0) - (P.eating || 0) * 1.15) * P.scale; eyeY = damp(eyeY, target, P.charging ? 12 : 9, dt || 0.016); landDip = damp(landDip, 0, 7, dt || 0.016);
    const running = P.charging || P.speed > 7.5, amp = (running ? 0.115 : 0.05) * Math.min(1, P.speed / 4) * sway * (P.grounded ? 1 : 0.15); bobY = damp(bobY, Math.sin(running ? ph : ph * 2) * amp, 26, dt || 0.016); const swim = P.swim > 0.4 ? Math.sin(G.time * 1.7) * 0.06 : 0;
    P.fwd.set(fwdX(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), fwdZ(P.yaw) * Math.cos(P.pitch));
    P.eye.set(P.pos.x, P.pos.y + eyeY + bobY + swim - landDip, P.pos.z);
    shakeT += real; const sk = shakeT < shakeD ? shakeA * (1 - shakeT / shakeD) ** 2 : 0, t = G.real * 31;
    kickP = damp(kickP, 0, 9, real); kickY = damp(kickY, 0, 9, real);
    if (track && !L && track.frame !== G.frame) { track.frame = G.frame; follow(G.rdt || 0.016); }
    const strafe = (P.vel.x * -fwdZ(P.yaw) + P.vel.z * fwdX(P.yaw)) / 10; roll = damp(roll, clamp(-strafe * 0.05 - G.input.look.x * 0.35 * sp, -0.09, 0.09) * sway + (P.antlers.left !== P.antlers.right && P.antlers.size > 0.2 ? (P.antlers.left ? 0.075 : -0.075) : 0), 6, dt || 0.016);
    const slump = P.alive ? 0 : 1;
    q.set(P.pitch + kickP + (running ? Math.cos(ph) * 0.016 * sway * sp : 0) + noise2(t, 1) * sk * 0.055 - slump * 0.35, P.yaw + kickY + noise2(t, 7) * sk * 0.05, roll + noise2(t, 13) * sk * 0.06 + slump * 0.5);
    cam.position.copy(P.eye); cam.quaternion.setFromEuler(q); if (!P.alive) cam.position.y = Math.max(G.terrain.heightAt(P.pos.x, P.pos.z) + 0.5, cam.position.y - 1.3);
    const lens = Z?.zoom() ?? null; if (!(track?.t > 0)) zoom = damp(zoom, 0, 4, real); const wantFov = lens !== null ? lens + (P.charging ? 8 * lerp(0.35, 1, sway) : -P.windup * 4) : 78 + (P.charging ? 17 : P.galloping && P.speed > 7 ? 8 : 0) * lerp(0.35, 1, sway) - P.windup * 7 - P.sniff * 5 - zoom + (L?.fov || 0); fov = damp(fov, wantFov, lens !== null ? Z.snap : P.charging ? 9 : 6, real); const portrait = cam.aspect < 0.8 ? 1.12 : 1; if (Math.abs(cam.fov - fov * portrait) > 0.01) { cam.fov = fov * portrait; cam.updateProjectionMatrix(); }
    if (!L?.camera) Z?.frame(cam); L?.camera?.(cam, dt); cam.updateMatrixWorld();
    const pp = G.u.uPlayerP.value; pp[0] = P.pos.x; pp[1] = P.pos.y; pp[2] = P.pos.z; pp[3] = P.speed; const fx = G.post.fx; fx.hurt = damp(fx.hurt, 0, 2.2, dt); fx.sniff = P.sniff; fx.speed = damp(fx.speed, P.charging ? 1 : P.speed > 8 ? 0.4 : 0, 6, dt); fx.lowHp = smooth(0.42, 0.1, P.hp / P.maxHp) * (P.alive ? 1 : 0); fx.drunk = damp(fx.drunk, P.effects.drunk > 0 ? 1 : 0, 2, dt); fx.trippy = damp(fx.trippy, P.effects.trippy > 0 ? 1 : 0, 1.2, dt); fx.flash = damp(fx.flash, 0, 1.6, dt); fx.focus = damp(fx.focus, Math.max(P.windup, Z?.dark || 0), 8, real);
  };
  return P;
}
