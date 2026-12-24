// The trail cam also shoots film. Remembers the last moments of you and whoever stands near, then re-stages a launch
// from a good spot in the bushes: run-up, impact in slow motion, the flight, the landing. Loops on the front page and can be saved as a video.
import { clamp, lerp, damp, smooth, wrapPi, noise2, fwdX, fwdZ } from '../core/math.js';

const RATE = 1 / 40, BEFORE = 1.3, LONGEST = 7, KEEP = 3;
const mixAngle = (a, b, k) => a + wrapPi(b - a) * k;

export function createReplay(G) {
  const P = G.player, E = G.events;
  const R = { clips: [], stage: null };
  const past = []; let acc = 0, live = null;

  // ---------- remembering ----------
  const me = () => ({ t: G.time, x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.charging ? P.chargeYaw : P.yaw, speed: P.speed, low: P.charging ? 1 : P.windup, action: P.charging ? 'charge' : P.speed > 7 ? 'run' : P.speed > 0.4 ? 'walk' : 'idle' });
  const them = () => { const m = new Map(); for (const a of G.actors) if (a.kind === 'hunter' && a.alive && !a.launchedAt && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 26) { const s = a.model?.last || {}; m.set(a, { t: G.time, x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw || 0, speed: a.speed || 0, action: s.action || 'idle' }); } return m; };
  const track = (r) => ({ rec: r, name: r.name, spec: r.actor.model?.spec || null, pre: past.map((q) => q.them.get(r.actor)).filter(Boolean), at: G.time, times: [], poses: [], ended: false });
  E.on('launch:start', (r) => {
    if (r.by !== P || G.noRender || r.actor.kind !== 'hunter') return;
    if (live && G.time - live.at < 2.5) { if (live.tracks.length < 3) live.tracks.push(track(r)); return; }
    if (live) return; const e = G.env;
    live = { rec: r, at: G.time, tod: e.tod, season: G.run.season, year: G.run.year, moose: G.run.name, antlers: { ...P.antlers }, loot: G.progression.loot.slice(), mine: past.map((q) => q.me), tracks: [track(r)] };
  });
  /** Called after every simulation step. */
  R.record = (dt) => {
    if (G.noRender || (acc += dt) < RATE) return; acc %= RATE; const m = me();
    past.push({ me: m, them: them() }); while (past.length && G.time - past[0].me.t > BEFORE) past.shift();
    if (!live) return; live.mine.push(m);
    for (const k of live.tracks) { const b = k.rec.body; if (k.ended || !b?.p || b.n !== 15) continue; k.times.push(G.time); k.poses.push(Float32Array.from(b.p)); if (k.rec.done) k.ended = true; }
    const age = G.time - live.at; if ((live.rec.done && (live.over ??= G.time) + 0.7 < G.time) || age > LONGEST) finish();
  };
  function finish() {
    const c = live, r = c.rec; live = null; c.tracks = c.tracks.filter((k) => k.poses.length > 8); if (!c.tracks.length || c.tracks[0].rec !== r) return;
    c.name = r.name; c.dist = r.dist; c.perfect = r.perfect; c.landing = r.landing; c.bowled = r.bowled; c.land = c.at + (r.airT || 1.2); c.end = c.mine[c.mine.length - 1].t; c.start = c.mine[0].t;
    c.score = r.dist / 30 + (r.perfect ? 0.4 : 0) + (r.bowled || 0) * 0.5 + (r.landing && r.landing !== 'ground' ? 0.55 : 0); if (r.dist < 6) return;
    R.clips.push(c); R.clips.sort((a, b) => b.score - a.score); R.clips.length = Math.min(R.clips.length, KEEP); E.emit('clip', { clip: c });
  }
  R.reset = () => { R.clips.length = 0; past.length = 0; live = null; };
  /** The clip that belongs to a trail-cam photo, else the best of the day. */
  R.forPhoto = (photo) => R.clips.find((c) => c.rec === photo?.rec) || R.clips[0] || null;

  // ---------- finding a bush with a view ----------
  /** Branches in the way: trees whose crown the line of sight passes through. */
  const leaves = (x, y, z, vx, vy, vz, d) => { let n = 0; for (let q = 1.2; q < d - 1; q += 2.4) { const k = q / d, px = x + vx * k, py = y + vy * k, pz = z + vz * k; for (const it of G.colliders.query(px, pz, 1.9)) if (it.kind === 'tree' && py > it.y + 0.7 && py < it.y + it.h) { n += q < 6 ? 2 : 1; break; } } return Math.min(3, n); };
  function scout(c) {
    const main = c.tracks[0], n = main.poses.length, a = c.mine.find((q) => q.t >= c.at) || c.mine[c.mine.length - 1], at = (i) => { const p = main.poses[Math.min(n - 1, i)]; return [p[6], p[7], p[8]]; };
    const land = Math.max(4, main.times.findIndex((t) => t >= c.land)), marks = [[a.x, a.y + 1.5, a.z], at(0), at(land >> 2), at(land >> 1), at((land * 3) >> 2), at(land)]; const [ex, , ez] = marks[5], dx = ex - a.x, dz = ez - a.z, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len; let best = null;
    for (let i = 0; i < 46; i++) {
      const side = i % 2 ? 1 : -1, along = 0.12 + 0.62 * ((i * 0.618) % 1), off = 6.5 + 9 * ((i * 0.383) % 1) + len * 0.1; const x = a.x + ux * len * along - uz * side * off, z = a.z + uz * len * along + ux * side * off; if (Math.hypot(x, z) > 452) continue;
      const g = Math.max(G.terrain.heightAt(x, z), G.terrain.waterHeightAt(x, z), -1e3), y = g + 1.1 + 1.6 * ((i * 0.271) % 1); let s = 0;
      marks.forEach(([mx, my, mz], j) => { const vx = mx - x, vy = my - y, vz = mz - z, d = Math.hypot(vx, vy, vz) || 1; const clear = G.colliders.raycast(x, y, z, vx / d, vy / d, vz / d, d - 0.5) ? 0 : G.terrain.raycast(x, y, z, vx / d, vy / d, vz / d, d - 0.6) >= 0 ? 0 : 1; s += clear * (j < 2 ? 1.6 : 1) - (d < 4 ? 0.8 : 0) - leaves(x, y, z, vx, vy, vz, d) * (j < 2 ? 0.8 : 0.5); });
      if (G.colliders.query(x, z, 0.9).length) s -= 3; s -= off * 0.012; if (!best || s > best.s) best = { x, y, z, s };
    }
    return best;
  }

  // ---------- staging it again ----------
  const sample = (list, t) => { let i = list.length - 1; while (i > 0 && list[i - 1].t > t) i--; const b = list[i], a = list[Math.max(0, i - 1)], k = b === a ? 0 : clamp((t - a.t) / Math.max(1e-4, b.t - a.t)); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: mixAngle(a.yaw, b.yaw, k), speed: lerp(a.speed, b.speed, k), low: lerp(a.low || 0, b.low || 0, k), action: b.action }; };
  /** Film speed: normal run-up, very slow impact, brisk flight. */
  const speedAt = (s, t) => { const i = t - s.clip.at; if (i < -0.16) return 1; if (i < 0.24) return 0.2; if (i < 0.6) return lerp(0.2, 0.95, (i - 0.24) / 0.36); const l = t - s.clip.land; return l > -0.12 && l < 0.2 ? 0.45 : 1; };
  /** Start showing a clip on the main canvas. Everything else in the scene is hidden meanwhile. frame = a 2D canvas that receives every finished picture. */
  R.begin = (clip, { frame = null, record = false, loop = true } = {}) => {
    R.end(); if (!clip) return null; const spot = scout(clip); if (!spot) return null;
    const s = (R.stage = { clip, spot, t: clip.start, loop, frame, look: null, fov: 40, hidden: [], people: [], tod: G.env.tod, season: G.env.season, vm: G.vm.visible, rounds: 0, dt: 0, film: null });
    for (const a of G.actors) if (a.model?.group?.visible) { a.model.setVisible?.(false); s.hidden.push(a.model); }
    s.moose = G.trailcam.selfModel(); s.moose.setAntlers?.(clip.antlers); s.moose.setLoot?.(clip.loot); s.moose.setVisible(true);
    for (const k of clip.tracks) { const m = G.humans.spawn({ ...(k.spec || {}), }); const p0 = k.pre[k.pre.length - 1] || { x: k.poses[0][6], y: 0, z: k.poses[0][8], yaw: 0 }; m.group.position.set(p0.x, p0.y, p0.z); m.group.rotation.y = p0.yaw; s.people.push({ k, m, body: null }); }
    G.vm.visible = false; G.env.tod = clip.tod; if (record && frame) film(s); return s;
  };
  function makeBody(q) { const b = q.m.ragdoll({ vel: { x: 0, y: 0, z: 0 } }); if (b) { G.physics.remove(b); q.body = b; } }
  function pose(s, dt) {
    const c = s.clip, t = s.t, m = sample(c.mine, t), i = t - c.at; const g = s.moose.group; g.position.set(m.x - fwdX(m.yaw) * 0.9, m.y, m.z - fwdZ(m.yaw) * 0.9); g.rotation.y = m.yaw; s.moose.update(dt, { speed: m.speed, action: i > -0.05 && i < 0.7 ? 'toss' : m.action, t: Math.max(0, i), headPitch: i > 0 ? 0.45 * smooth(0, 0.18, i) * smooth(1.6, 0.6, i) : -0.5 * m.low });
    for (const q of s.people) {
      const { k, m: h } = q; if (t < k.at || !k.poses.length) { if (q.body) continue; const p = k.pre.length ? sample(k.pre, t) : null; if (p) { h.group.position.set(p.x, p.y, p.z); h.group.rotation.y = p.yaw; h.update(dt, { speed: p.speed, action: p.action, t, mood: 1 }); } continue; }
      if (!q.body) makeBody(q); if (!q.body) continue; let j = 0; while (j < k.times.length - 1 && k.times[j + 1] < t) j++; const a = k.poses[j], b = k.poses[Math.min(j + 1, k.poses.length - 1)], f = clamp((t - k.times[j]) / RATE), p = q.body.p; let x = 0, y = 0, z = 0; for (let n = 0; n < 45; n++) { p[n] = lerp(a[n], b[n], f); q.body.o[n] = p[n]; } for (let n = 0; n < 15; n++) { x += p[n * 3] / 15; y += p[n * 3 + 1] / 15; z += p[n * 3 + 2] / 15; } q.body.com.x = x; q.body.com.y = y; q.body.com.z = z; h.update(dt, {});
    }
  }
  function aim(s, rdt) {
    const cam = G.camera, c = s.clip, o = s.spot, i = s.t - c.at, first = s.people[0], a = s.moose.group.position; let x, y, z; if (i > 0 && first.body) { const b = first.body.com, k = smooth(0, 0.35, i); x = lerp((a.x + b.x) / 2, b.x, k); y = lerp(a.y + 1.4, b.y, k); z = lerp((a.z + b.z) / 2, b.z, k); } else { const p = c.tracks[0].pre, q = p.length ? p[p.length - 1] : c.tracks[0].poses.length ? { x: c.tracks[0].poses[0][6], y: a.y, z: c.tracks[0].poses[0][8] } : a, k = 0.62; x = lerp(a.x, q.x, k); y = a.y + 1.35; z = lerp(a.z, q.z, k); }
    if (!s.look) s.look = { x, y, z }; const r = i > 0 && i < 0.6 ? 9 : 6.5; s.look.x = damp(s.look.x, x, r, rdt); s.look.y = damp(s.look.y, y, r, rdt); s.look.z = damp(s.look.z, z, r, rdt); const d = Math.hypot(s.look.x - o.x, s.look.y - o.y, s.look.z - o.z); let want = clamp(Math.atan((s.t > c.land + 0.3 ? 1.9 : i > 0.5 ? 2.5 : 3.3) / d) * 114.6, 9, 62); if (i < 0) { const q = first.m.group.position, u = Math.atan2(a.x - o.x, a.z - o.z), v = Math.atan2(q.x - o.x, q.z - o.z); want = clamp(Math.max(want, (Math.abs(wrapPi(u - v)) * 57.3 + 14) / Math.max(1, cam.aspect) + 6), 20, 66); } s.fov = damp(s.fov, want, 3.2, rdt);
    const t = G.real; cam.position.set(o.x + noise2(t * 0.7, 5) * 0.03, o.y + noise2(t * 0.8, 8) * 0.03, o.z); cam.lookAt(s.look.x, s.look.y, s.look.z); cam.rotation.z += 0.018 + noise2(t * 0.6, 2) * 0.008; if (Math.abs(cam.fov - s.fov) > 0.01) { cam.fov = s.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  /** Advance and pose. Returns the simulated seconds that passed, for wind and water. */
  R.update = (rdt) => {
    const s = R.stage; if (!s) return 0; const step = Math.min(rdt, 0.05); s.dt = step * speedAt(s, s.t); s.t += s.dt;
    if (s.t > s.clip.end + 0.15) { s.rounds++; if (s.film?.done === false) s.film.stop(); if (!s.loop) { E.emit('clip:end', { clip: s.clip }); R.end(); return 0; } s.t = s.clip.start; s.look = null; for (const q of s.people) if (q.body) { const p0 = q.k.pre[0]; q.m.standUp?.(); q.body = null; if (p0) { q.m.group.position.set(p0.x, p0.y, p0.z); q.m.group.rotation.y = p0.yaw; } } }
    pose(s, s.dt); aim(s, step); return s.dt;
  };

  // ---------- pictures out ----------
  /** Call right after the frame was drawn. Copies it into the clip canvas with the caption strip. */
  R.capture = () => {
    const s = R.stage; if (!s?.frame) return; const c = s.frame, x = c.getContext('2d'), src = G.renderer.domElement, W = c.width, H = c.height, k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.imageSmoothingQuality = 'medium'; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, W, H); caption(x, W, H, s);
  };
  const far = (s) => { const f = s.people[0], a = s.clip.rec; if (s.t < s.clip.at || !f?.body) return 0; return Math.min(s.clip.dist, Math.hypot(f.body.com.x - a.x, f.body.com.z - a.z)); };
  function caption(x, W, H, s) {
    const bar = Math.round(H * 0.066), f = '"National Park", "Trebuchet MS", system-ui, sans-serif'; x.save(); x.fillStyle = '#0c0d0b'; x.fillRect(0, H - bar, W, bar); x.fillStyle = '#efe9d9'; x.textBaseline = 'middle'; x.font = `600 ${Math.round(bar * 0.54)}px ${f}`; const y = H - bar / 2 + 1; x.textAlign = 'left'; x.fillText(`${s.clip.moose} v. ${s.clip.name}`, bar * 0.6, y); x.textAlign = 'right'; x.fillText('Hunt or be Hunted', W - bar * 0.6, y);
    const d = far(s); if (s.t > s.clip.at) { const big = Math.round(H * 0.15), landed = s.t > s.clip.land, n = (landed ? s.clip.dist : d).toFixed(1); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = `800 ${big}px ${f}`; x.lineJoin = 'round'; x.lineWidth = big * 0.1; x.strokeStyle = 'rgba(12,13,11,.72)'; const by = H - bar - big * 0.32; x.strokeText(n + ' m', bar * 0.6, by); x.fillStyle = landed ? '#ff6a13' : '#fbf6e8'; x.fillText(n + ' m', bar * 0.6, by); }
    x.restore();
  }
  /** Record one round of the loop. s.clip.video resolves to {blob, ext} or null. */
  function film(s) {
    const make = s.frame.captureStream && globalThis.MediaRecorder; const type = make && ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)); if (!type) { s.clip.video = Promise.resolve(null); return; }
    s.clip.video = new Promise((done) => {
      try {
        const st = s.frame.captureStream(30), sound = G.audio.tape?.(); if (sound) for (const t of sound.getAudioTracks()) st.addTrack(t); const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 6e6 }), bits = [];
        s.film = { done: false, stop() { s.film.done = true; if (rec.state !== 'inactive') rec.stop(); } }; rec.ondataavailable = (e) => { if (e.data?.size) bits.push(e.data); }; rec.onerror = () => done(null); rec.onstop = () => done(bits.length && s.rounds ? { blob: new Blob(bits, { type: type.split(';')[0] }), ext: type.includes('mp4') ? 'mp4' : 'webm' } : null); rec.start(500);
      } catch { done(null); }
    });
  }
  R.end = () => { const s = R.stage; if (!s) return; R.stage = null; s.film?.done === false && s.film.stop(); for (const q of s.people) q.m.dispose(); s.moose.setVisible(false); for (const m of s.hidden) m.setVisible?.(true); G.vm.visible = s.vm; G.env.tod = s.tod; };
  return R;
}
