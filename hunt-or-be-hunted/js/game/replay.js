// The trail cam also shoots film. Remembers the last moments of you and whoever stands near, then stages a launch again.
// On the front page: one shot from a good spot in the bushes, round and round. As a video to send (reel): first through your own eyes,
// then the same hit from the bushes, then the score.
import { Quaternion, Euler, Vector3 } from 'three';
import { clamp, lerp, damp, smooth, wrapPi, noise2, fwdX, fwdZ } from '../core/math.js';
import { SUN } from '../world/sky/orbit.js';
import { createViewfinder } from './viewfinder.js';

const RATE = 1 / 40, BEFORE = 2.3, LONGEST = 7, KEEP = 6, EXTRAS = 3;      // seconds between memories, how far back they go, the longest flight worth filming, clips kept per day, bystanders with a part
const mixAngle = (a, b, k) => a + wrapPi(b - a) * k, QA = new Quaternion(), QB = new Quaternion(), TURN = new Euler(0, 0, 0, 'YXZ');
/** What your own head was doing. The first kind is blended from one memory to the next, the second taken as it was. */
const BODY = ['speed', 'pitch', 'windup', 'sniff', 'swim', 'swipeT'], STATE = ['charging', 'winding', 'exhausted', 'swipeSide'];

/** Films are shot by daylight, even when the real thing happened at dusk. Nobody sends a dark one. */
const daylight = (tod, season) => clamp(tod, SUN[season].rise + 2, SUN[season].set - 3);

export function createReplay(G) {
  const P = G.player, E = G.events;
  const R = { clips: [], stage: null };
  const past = [], said = [], view = createViewfinder(G); let acc = 0, live = null, last = null;

  // ---------- remembering ----------
  const me = () => { const c = G.camera, p = c.position, q = c.quaternion, m = { t: G.time, x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.charging ? P.chargeYaw : P.yaw, low: P.charging ? 1 : P.windup, action: P.charging ? 'charge' : P.speed > 7 ? 'run' : P.speed > 0.4 ? 'walk' : 'idle', look: P.yaw, gait: P.gait, ex: p.x, ey: p.y, ez: p.z, q: [q.x, q.y, q.z, q.w], fov: c.fov / (c.aspect < 0.8 ? 1.12 : 1) }; for (const k of BODY) m[k] = P[k] || 0; for (const k of STATE) m[k] = P[k]; return m; };
  const them = () => { const m = new Map(); for (const a of G.actors) if (a.kind === 'hunter' && a.alive && !a.launchedAt && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 30) { const s = a.model?.last || {}; m.set(a, { t: G.time, x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw || 0, speed: a.speed || 0, action: s.action || 'idle', aimYaw: s.aimYaw || 0, aimPitch: s.aimPitch || 0, mood: s.mood ?? 1 }); } return m; };
  /** Somebody in the picture. rec, at, poses: once they have left the ground. */
  const part = (a) => ({ actor: a, rec: null, name: a.name, spec: a.model?.spec || null, pre: past.map((q) => q.them.get(a)).filter(Boolean), at: Infinity, times: [], poses: [], ended: false });
  function leaves(c, r) { let k = c.cast.find((q) => q.actor === r.actor); if (!k) { if (c.cast.filter((q) => q.rec).length >= 3) return; c.cast.push((k = part(r.actor))); } k.rec = r; k.at = G.time; if (!k.pre.length) unmask(c, k); }
  /** The Kyles are nobody until they leave their moose suit, so what is remembered of the moments before is the suit. */
  function unmask(c, k) { k.inside = true; if (c.suit) return; const seen = past.map((q) => [...q.them].find(([a, p]) => a.model?.suit && Math.hypot(p.x - k.rec.x, p.z - k.rec.z) < 4)?.[1]).filter(Boolean); if (seen.length) c.suit = seen; }
  E.on('launch:start', (r) => {
    if (r.by !== P || G.noRender || r.actor.kind !== 'hunter') return;
    if (live) { if (G.time - live.at < 2.5) leaves(live, r); return; } const e = G.env;
    live = { rec: r, at: G.time, tod: e.tod, season: G.run.season, year: G.run.year, moose: G.run.name, antlers: { ...P.antlers }, loot: G.progression.loot.slice(), mine: past.map((q) => q.me), cast: [], words: said.filter((w) => G.time - w.t < BEFORE && w.who === r.actor), line: null }; leaves(live, r);
    const d = (a) => Math.hypot(a.pos.x - r.x, a.pos.z - r.z); for (const a of [...them().keys()].filter((q) => q !== r.actor).sort((a, b) => d(a) - d(b)).slice(0, EXTRAS)) live.cast.push(part(a));
  });
  E.on('say', ({ who, text, kind }) => { if (who?.kind !== 'hunter' || !text || kind === 'scream') return; said.push({ t: G.time, who, text }); if (said.length > 9) said.shift(); });
  /** What the narrator had to say about it goes under the picture. */
  E.on('narrate', ({ text, delay = 0 }) => { const c = live || (last && G.time - last.end < 4 ? last : null); if (c && text && !c.line && G.time - c.at < 9) c.line = { text, t: G.time + delay }; });
  /** Called after every simulation step. */
  R.record = (dt) => {
    if (G.noRender || (acc += dt) < RATE) return; acc %= RATE; const m = me(), now = them();
    past.push({ me: m, them: now }); while (past.length && G.time - past[0].me.t > BEFORE) past.shift();
    if (!live) return; live.mine.push(m);
    for (const k of live.cast) { if (!k.rec) { const s = now.get(k.actor); if (s) k.pre.push(s); continue; } const b = k.rec.body; if (k.ended || !b?.p || b.n !== 15) continue; k.times.push(G.time); k.poses.push(Float32Array.from(b.p)); if (k.rec.done) k.ended = true; }
    const age = G.time - live.at; if ((live.rec.done && (live.over ??= G.time) + 0.7 < G.time) || age > LONGEST) finish();
  };
  function finish() {
    const c = live, r = c.rec; live = null; c.cast = c.cast.filter((k) => (k.rec ? k.poses.length > 8 : k.pre.length > 2)); if (c.cast[0]?.rec !== r) return;
    c.name = r.name; c.id = r.actor.def?.id || ''; c.dist = r.dist; c.perfect = r.perfect; c.landing = r.landing; c.bowled = r.bowled; c.land = c.at + (r.airT || 1.2); c.end = c.mine[c.mine.length - 1].t; c.start = c.mine[0].t; last = c;
    const vs = (G.run.versus ??= {}); c.score = r.dist / 30 + (r.perfect ? 0.4 : 0) + (r.bowled || 0) * 0.5 + (r.landing && r.landing !== 'ground' ? 0.55 : 0); c.wins = vs[c.name] = (vs[c.name] || 0) + 1; if (r.dist < 6) return;
    R.clips.push(c); R.clips.sort((a, b) => b.score - a.score); R.clips.length = Math.min(R.clips.length, KEEP); E.emit('clip', { clip: c });
  }
  R.reset = () => { R.clips.length = 0; past.length = said.length = 0; live = last = null; };
  /** The clip that belongs to a trail-cam photo, else the best of the day. */
  R.forPhoto = (photo) => R.clips.find((c) => c.rec === photo?.rec) || R.clips[0] || null;

  // ---------- finding a bush with a view ----------
  function scout(c) {
    if (c.spot) return c.spot; const main = c.cast[0], n = main.poses.length, a = c.mine.find((q) => q.t >= c.at) || c.mine[c.mine.length - 1], at = (i) => { const p = main.poses[Math.min(n - 1, i)]; return [p[6], p[7], p[8]]; };
    const land = Math.max(4, main.times.findIndex((t) => t >= c.land)), marks = [[a.x, a.y + 1.5, a.z], at(0), at(land >> 2), at(land >> 1), at((land * 3) >> 2), at(land)]; const [ex, , ez] = marks[5], dx = ex - a.x, dz = ez - a.z, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len; let best = null;
    for (let i = 0; i < 46; i++) {
      const side = i % 2 ? 1 : -1, along = 0.12 + 0.62 * ((i * 0.618) % 1), off = 6.5 + 9 * ((i * 0.383) % 1) + len * 0.1; const x = a.x + ux * len * along - uz * side * off, z = a.z + uz * len * along + ux * side * off; if (Math.hypot(x, z) > 452) continue;
      const g = Math.max(G.terrain.heightAt(x, z), G.terrain.waterHeightAt(x, z), -1e3), y = g + 1.1 + 1.6 * ((i * 0.271) % 1); let s = 0;
      marks.forEach(([mx, my, mz], j) => { const vx = mx - x, vy = my - y, vz = mz - z, d = Math.hypot(vx, vy, vz) || 1; const clear = G.colliders.raycast(x, y, z, vx / d, vy / d, vz / d, d - 0.5) ? 0 : G.terrain.raycast(x, y, z, vx / d, vy / d, vz / d, d - 0.6) >= 0 ? 0 : 1; s += clear * (j < 2 ? 1.6 : 1) - (d < 4 ? 0.8 : 0) - Math.min(3, view.leaves(x, y, z, mx, my, mz)) * (j < 2 ? 0.8 : 0.5); });
      if (G.colliders.query(x, z, 0.9).length) s -= 3; s -= off * 0.012; if (!best || s > best.s) best = { x, y, z, s };
    }
    return (c.spot = best);
  }

  // ---------- staging it again ----------
  /** Where a list of memories stands at time t: the two around it and how far along. */
  const around = (list, t) => { let i = list.length - 1; while (i > 0 && list[i - 1].t > t) i--; const b = list[i], a = list[Math.max(0, i - 1)]; return [a, b, b === a ? 0 : clamp((t - a.t) / Math.max(1e-4, b.t - a.t))]; };
  const sample = (list, t) => { const [a, b, k] = around(list, t); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: mixAngle(a.yaw, b.yaw, k), speed: lerp(a.speed, b.speed, k), low: lerp(a.low || 0, b.low || 0, k), action: b.action, aimYaw: b.aimYaw, aimPitch: b.aimPitch, mood: b.mood }; };
  /** You saw it yourself, unless you did it with your hind legs. */
  /** Where the one who is about to leave stood, or the suit he stood in. */
  const before = (c) => (c.cast[0].pre.length ? c.cast[0].pre : c.suit || []);
  const seen = (c) => { const m = c.mine.find((q) => q.t >= c.at - 0.15), him = before(c).at(-1); return !!(m && him) && c.rec.kind !== 'kick' && c.at - c.start > 0.8 && Math.abs(wrapPi(Math.atan2(-(him.x - m.x), -(him.z - m.z)) - m.look)) < 0.9; };
  /** The cut. Each shot is a stretch of the past seen by one camera; the card at the end lasts real seconds and lets the picture run on. */
  function edit(c, reel) {
    if (!reel) return [{ cam: 'bush', from: Math.max(c.start, c.at - 1.3), to: c.end + 0.15 }]; const own = seen(c), shots = own ? [{ cam: 'eyes', from: Math.max(c.start, c.at - 2.1), to: c.at + 0.42 }] : [];
    shots.push({ cam: 'bush', from: Math.max(c.start, c.at - (own ? 0.24 : 1.3)), to: Math.min(c.end + 0.15, c.land + 1.1), flash: own }, { cam: 'bush', card: 2.3 }); return shots;
  }
  /** Film speed. Through your eyes: brakes just before he is reached and nearly stops on the hit. From the bushes: normal run-up, very slow impact, brisk flight. */
  const speedAt = (s, t) => {
    const i = t - s.clip.at; if (s.shot.card) return 0.3; if (s.shot.cam === 'eyes') return i < -0.3 ? 1 : i < -0.02 ? 0.42 : i < 0.12 ? 0.11 : lerp(0.11, 0.7, clamp((i - 0.12) / 0.3));
    if (i < -0.16) return 1; if (i < 0.24) return 0.2; if (i < 0.6) return lerp(0.2, 0.95, (i - 0.24) / 0.36); const l = t - s.clip.land; return l > -0.12 && l < 0.2 ? 0.45 : 1;
  };
  const place = (m, p) => { m.group.position.set(p.x, p.y, p.z); m.group.rotation.y = p.yaw; };
  const start = (k) => k.pre[0] || { x: k.poses[0][6], y: G.terrain.heightAt(k.poses[0][6], k.poses[0][8]), z: k.poses[0][8], yaw: 0 };
  function dress(q) { if (q.m) { q.m.sweep?.(); q.m.dispose(); } q.m = G.humans.spawn({ ...(q.k.spec || {}) }); q.body = null; place(q.m, start(q.k)); if (q.k.inside) q.m.setVisible(false); }
  /** Start showing a clip on the main canvas. Everything else in the scene is hidden meanwhile.
      frame: a 2D canvas that receives every finished picture, ink(x, W, H, stage) writes on it. reel: the full cut. size: [w, h] to draw in while it runs, instead of the window's own. */
  R.begin = (clip, { frame = null, record = false, loop = true, reel = false, size = null, ink = null } = {}) => {
    R.end(); if (!clip) return null; const spot = scout(clip); if (!spot) return null; const shots = edit(clip, reel), fx = G.post.fx;
    const s = (R.stage = { clip, spot, shots, shot: shots[0], t: shots[0].from, was: 0, loop, frame, ink, reel, look: null, fov: 40, real: 0, since: 0, hit: 0, card: 0, flash: 0, stride: 0, far: 0, hidden: [], people: [], tod: G.env.tod, vm: G.vm.visible, rounds: 0, dt: 0, film: null, ghost: null, own: null, suit: null, tall: 1 });
    for (const a of G.actors) if (a.model?.group?.visible) { a.model.setVisible?.(false); s.hidden.push(a.model); } for (const k in fx) if (typeof fx[k] === 'number') fx[k] = 0;
    if (size) { G.quality.film = { w: size[0], h: size[1] }; G.quality.resize(); if (size[1] > size[0]) { const v = G.vm.camera; s.lens = v.fov; v.fov = 86; v.updateProjectionMatrix(); } }          // on a tall picture the antlers would be out of frame
    s.moose = G.trailcam.selfModel(); s.moose.setAntlers?.(clip.antlers); s.moose.setLoot?.(clip.loot); if (reel) { G.viewmodel.setAntlers?.(clip.antlers); G.viewmodel.setLoot?.(clip.loot); s.own = Object.assign(Object.create(P), { locked: null, alive: true, hideRig: false, stun: 0, eating: 0, underwater: false, vel: new Vector3() }); }
    for (const k of clip.cast) { const q = { k, m: null, body: null }; dress(q); s.people.push(q); } if (clip.suit) { s.suit = G.creatures.spawn('costume', {}); s.tall = s.suit.group.scale.y; } G.env.tod = daylight(clip.tod, G.env.season | 0); if (G.sky) G.sky.fine = G.sky.jump = true; cut(s, shots[0]); if (record && frame) film(s); return s;
  };
  /** For whoever plays along: 'eyes' and 'bush' (a shot begins), 'hit', 'land', 'card', 'end'. Only for the full cut. */
  const tell = (s, phase) => { if (s.reel) E.emit('reel', { phase, stage: s, clip: s.clip }); };
  function cut(s, shot) {
    s.shot = shot; tell(s, shot.card ? 'card' : shot.cam); const eyes = shot.cam === 'eyes'; s.moose.setVisible(!eyes); G.vm.visible = eyes; s.ghost = eyes ? s.own : null; s.card = s.since = 0; if (shot.card) return; s.flash = shot.flash ? 1 : 0; G.fx.clear?.();
    s.t = shot.from; s.was = shot.from - 1e-3; s.look = null; s.hit = 0; s.stride = 0; for (const q of s.people) if (q.body && q.k.at > s.t) dress(q);
    if (eyes) for (let i = 0; i < 24; i++) { through(s, 0); G.viewmodel.update(0.04, s.ghost); }        // your head was already moving
  }
  function next(s) {
    const n = s.shots.indexOf(s.shot) + 1; if (n < s.shots.length) return cut(s, s.shots[n]); s.rounds++; if (s.film?.done === false) s.film.stop(); E.emit('clip:end', { clip: s.clip }); if (R.stage !== s) return; if (s.loop) cut(s, s.shots[0]); else R.end();
  }
  function body(q) { const b = q.m.ragdoll({ vel: { x: 0, y: 0, z: 0 } }); if (b) { G.physics.remove(b); q.body = b; } }
  function pose(s, step) {
    const c = s.clip, t = s.t, dt = s.dt, i = t - c.at, m = sample(c.mine, t), eyes = s.shot.cam === 'eyes', passed = (q) => s.was < q && t >= q;
    if (eyes) { if (passed(c.at)) { s.hit = 1e-4; G.viewmodel.impact?.(1); } through(s, step); } else { const g = s.moose.group; g.position.set(m.x - fwdX(m.yaw) * 0.9, m.y, m.z - fwdZ(m.yaw) * 0.9); g.rotation.y = m.yaw; s.moose.update(dt, { speed: m.speed, action: i > -0.05 && i < 0.7 ? 'toss' : m.action, t: Math.max(0, i), headPitch: i > 0 ? 0.45 * smooth(0, 0.18, i) * smooth(1.6, 0.6, i) : -0.5 * m.low }); }
    if (m.speed > 6 && (s.stride += m.speed * dt) > 1.9) { s.stride = 0; G.fx.hoof?.({ x: m.x, z: m.z, surface: G.terrain.surfaceAt(m.x, m.z, G.env.snowCover), running: true }); }
    if (s.suit) { const p = sample(c.suit, Math.min(t, c.at)), g = s.suit.group; place(s.suit, p); s.suit.update(dt, { speed: p.speed, action: p.speed > 0.1 ? 'walk' : 'idle', t, headYaw: Math.sin(t * 0.7) * 0.4, alert: 1 }); g.scale.y = s.tall * (1 - 0.8 * clamp(i * 2.2) ** 2); }
    for (const q of s.people) {
      const { k, m: h } = q; if (t < k.at || !k.poses.length) { if (q.body) continue; const p = k.pre.length ? sample(k.pre, t) : null; if (p) { place(h, p); h.update(dt, { speed: p.speed, action: p.action, t, mood: p.mood, aimYaw: p.aimYaw, aimPitch: p.aimPitch, look: { x: m.x, y: m.y + 1.9, z: m.z } }); } continue; }
      if (!q.body) { body(q); if (k.inside) h.setVisible(true); } if (!q.body) continue; let j = 0; while (j < k.times.length - 1 && k.times[j + 1] < t) j++; const a = k.poses[j], b = k.poses[Math.min(j + 1, k.poses.length - 1)], f = clamp((t - k.times[j]) / RATE), p = q.body.p; let x = 0, y = 0, z = 0; for (let n = 0; n < 45; n++) { p[n] = lerp(a[n], b[n], f); q.body.o[n] = p[n]; } for (let n = 0; n < 15; n++) { x += p[n * 3] / 15; y += p[n * 3 + 1] / 15; z += p[n * 3 + 2] / 15; } q.body.com.x = x; q.body.com.y = y; q.body.com.z = z; h.update(dt, {});
      if (passed(k.at)) { G.fx.hit?.({ x, y: y - 1.1, z }); if (q === s.people[0]) tell(s, 'hit'); } if (passed(k.at + (k.rec.airT || 1.2))) { G.fx.land?.({ kind: k.rec.landing === 'water' ? 'water' : 'ground', speed: 7, x, y, z }); if (q === s.people[0]) tell(s, 'land'); }
    }
    s.was = t;
  }
  /** The camera is your own head again, with a lens that starts long, so he is big in the picture, and opens up as you arrive. */
  function through(s, step) {
    const c = s.clip, g = s.own, cam = G.camera, [a, b, k] = around(c.mine, s.t); for (const n of BODY) g[n] = lerp(a[n], b[n], k); const go = !!b.charging; if (go && !g.charging && step) G.viewmodel.snort?.(0.9); for (const n of STATE) g[n] = b[n]; g.yaw = mixAngle(a.look, b.look, k); g.gait = (a.gait + ((b.gait - a.gait + 1.5) % 1 - 0.5) * k + 1) % 1; g.vel.set(fwdX(b.yaw) * g.speed, 0, fwdZ(b.yaw) * g.speed);
    cam.position.set(lerp(a.ex, b.ex, k), lerp(a.ey, b.ey, k), lerp(a.ez, b.ez, k)); if (!s.hit) cam.quaternion.fromArray(a.q).slerp(QB.fromArray(b.q), k); else {
      s.hit += step; const u = s.hit, w = 0.9 * clamp(1 - u / 0.55) ** 2, n = u * 31; TURN.set(g.pitch + 0.12 * Math.exp(-u * 5) + noise2(n, 1) * w * 0.055, g.yaw + noise2(n, 7) * w * 0.05, noise2(n, 13) * w * 0.06); QA.setFromEuler(TURN); cam.quaternion.copy(QA);
    }
    const near = smooth(-2, -0.04, s.t - c.at), fov = cam.aspect < 0.8 ? lerp(50, 98, near) : lerp(54, 92, near); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); const fx = G.post.fx; fx.speed = damp(fx.speed || 0, go ? 1 : 0, 6, step); fx.focus = g.windup;
  }
  /** Where he is at a given moment, from the recording. */
  const whereabouts = (k, t) => { let j = 0; while (j < k.times.length - 1 && k.times[j + 1] < t) j++; const a = k.poses[j], b = k.poses[Math.min(j + 1, k.poses.length - 1)], f = clamp((t - k.times[j]) / RATE); return { x: lerp(a[6], b[6], f), y: lerp(a[7], b[7], f), z: lerp(a[8], b[8], f) }; };
  /** Degrees up and down that show `deg` side to side. */
  const upright = (deg, aspect) => (aspect >= 1.4 ? deg / aspect : Math.atan(Math.tan(deg / 114.6) / aspect) * 114.6);
  function aim(s, rdt) {
    const cam = G.camera, c = s.clip, o = s.spot, i = s.t - c.at, first = s.people[0], a = s.moose.group.position; let x, y, z; if (i > 0 && first.body) { const b = whereabouts(first.k, s.t + (s.dt / Math.max(0.001, rdt)) * 0.13), k = smooth(0, 0.35, i);       /* aims a little ahead, because it turns a little late */ x = lerp((a.x + b.x) / 2, b.x, k); y = lerp(a.y + 1.4, b.y, k); z = lerp((a.z + b.z) / 2, b.z, k); } else { const q = before(c).at(-1) || { x: c.cast[0].poses[0][6], z: c.cast[0].poses[0][8] }, gap = Math.abs(wrapPi(Math.atan2(a.x - o.x, a.z - o.z) - Math.atan2(q.x - o.x, q.z - o.z))), k = Math.max(0.62, 1 - (0.5 * Math.atan(0.65 * cam.aspect)) / Math.max(0.01, gap));      /* no room for both: he stands there, and then a moose comes in */ x = lerp(a.x, q.x, k); y = a.y + 1.35; z = lerp(a.z, q.z, k); }
    if (!s.look) s.look = { x, y, z, new: true }; const r = i > 0 && i < 0.6 ? 9 : 6.5; s.look.x = damp(s.look.x, x, r, rdt); s.look.y = damp(s.look.y, y, r, rdt); s.look.z = damp(s.look.z, z, r, rdt); const d = Math.hypot(s.look.x - o.x, s.look.y - o.y, s.look.z - o.z); let want = clamp(Math.atan((s.t > c.land + 0.3 ? 1.9 : i > 0.5 ? (cam.aspect < 0.8 ? 3.4 : 2.5) : 3.3) / d) * 114.6, 9, 62); if (i < 0) { const q = first.m.group.position, u = Math.atan2(a.x - o.x, a.z - o.z), v = Math.atan2(q.x - o.x, q.z - o.z); want = clamp(Math.max(want, upright(Math.abs(wrapPi(u - v)) * 57.3 + 14, cam.aspect) + 6), 20, 66); } s.fov = s.look.new ? want : damp(s.fov, want, 3.2, rdt); s.look.new = false;
    const t = G.real; cam.position.set(o.x + noise2(t * 0.7, 5) * 0.03, o.y + noise2(t * 0.8, 8) * 0.03, o.z); cam.lookAt(s.look.x, s.look.y, s.look.z); cam.rotation.z += 0.018 + noise2(t * 0.6, 2) * 0.008; if (Math.abs(cam.fov - s.fov) > 0.01) { cam.fov = s.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); const fx = G.post.fx; fx.speed = damp(fx.speed || 0, 0, 30, rdt); fx.focus = 0;
  }
  /** Advance and pose. Returns the simulated seconds that passed, for wind and water. */
  R.update = (rdt) => {
    const s = R.stage; if (!s) return 0; const step = Math.min(rdt, 0.1); s.real += step; s.since += step; s.flash = Math.max(0, s.flash - step * 7); s.dt = step * speedAt(s, s.t); s.t += s.dt; if (s.shot.card) { s.card += step; s.t = Math.min(s.t, s.clip.end); }
    if (s.shot.card ? s.card >= s.shot.card : s.t > s.shot.to) { next(s); if (R.stage !== s) return 0; }
    pose(s, step); if (s.shot.cam === 'bush') aim(s, step); return s.dt;
  };

  // ---------- pictures out ----------
  /** How far he has come so far. */
  const far = (s) => { const f = s.people[0], a = s.clip.rec; if (s.t < s.clip.at || !f?.body) return 0; return s.t > s.clip.land ? s.clip.dist : Math.min(s.clip.dist, Math.hypot(f.body.com.x - a.x, f.body.com.z - a.z)); };
  /** Call right after the frame was drawn. Copies it into the clip canvas and writes on it. */
  R.capture = () => {
    const s = R.stage; if (!s?.frame) return; const c = s.frame, x = (s.pen ??= c.getContext('2d')), src = G.renderer.domElement, W = c.width, H = c.height, k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.imageSmoothingQuality = 'medium'; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, W, H); s.far = far(s); (s.ink || caption)(x, W, H, s);
  };
  function caption(x, W, H, s) {
    const bar = Math.round(H * 0.066), f = '"National Park", "Trebuchet MS", system-ui, sans-serif'; x.save(); x.fillStyle = '#0c0d0b'; x.fillRect(0, H - bar, W, bar); x.fillStyle = '#efe9d9'; x.textBaseline = 'middle'; x.font = `600 ${Math.round(bar * 0.54)}px ${f}`; const y = H - bar / 2 + 1; x.textAlign = 'left'; x.fillText(`${s.clip.moose} v. ${s.clip.name}`, bar * 0.6, y); x.textAlign = 'right'; x.fillText('Hunt or be Hunted', W - bar * 0.6, y);
    if (s.t > s.clip.at) { const big = Math.round(H * 0.15), landed = s.t > s.clip.land, n = s.far.toFixed(1); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = `800 ${big}px ${f}`; x.lineJoin = 'round'; x.lineWidth = big * 0.1; x.strokeStyle = 'rgba(12,13,11,.72)'; const by = H - bar - big * 0.32; x.strokeText(n + ' m', bar * 0.6, by); x.fillStyle = landed ? '#ff6a13' : '#fbf6e8'; x.fillText(n + ' m', bar * 0.6, by); }
    x.restore();
  }
  /** True where a round of film can be taken home. */
  R.canFilm = () => !!kind();
  const kind = () => (globalThis.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) : null);
  /** Record one round. s.video resolves to {blob, ext} or null. */
  function film(s) {
    const type = kind(); if (!type) { s.video = Promise.resolve(null); return; }
    s.video = new Promise((done) => {
      try {
        const st = s.frame.captureStream(30), sound = G.audio.tape?.(); if (sound) for (const t of sound.getAudioTracks()) st.addTrack(t); const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 5.5e6 /* thirteen seconds stay under the 10 MB that chat programs take */ }), bits = [];
        s.film = { done: false, stop() { s.film.done = true; if (rec.state !== 'inactive') rec.stop(); } }; rec.ondataavailable = (e) => { if (e.data?.size) bits.push(e.data); }; rec.onerror = () => done(null); rec.onstop = () => done(bits.length && s.rounds ? { blob: new Blob(bits, { type: type.split(';')[0] }), ext: type.includes('mp4') ? 'mp4' : 'webm' } : null); rec.start(500);
      } catch { done(null); }
    });
  }
  R.end = () => {
    const s = R.stage; if (!s) return; R.stage = null; tell(s, 'end'); if (s.film?.done === false) s.film.stop(); for (const q of s.people) { q.m.sweep?.(); q.m.dispose(); } s.suit?.dispose(); s.moose.setVisible(false); for (const m of s.hidden) m.setVisible?.(true); G.vm.visible = s.vm; G.env.tod = s.tod;
    if (s.own) { G.viewmodel.setAntlers?.(P.antlers); G.viewmodel.setLoot?.(G.progression.loot); } if (s.lens) G.vm.camera.fov = s.lens; if (G.quality.film) { G.quality.film = null; G.quality.resize(); }
  };
  return R;
}
