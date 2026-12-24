// The telephone. Somebody drops it, you keep it, and their followers never notice the difference. V takes a picture of you,
// with whatever you were looking at behind you. 28 different pictures fill an album; followers carry over from one bull to the next.
import * as THREE from 'three';
import { clamp, dist2, fwdX, fwdZ, wrapPi, yawTo } from '../core/math.js';
import { PLACES } from '../world/layout.js';
import { AGAIN, CAPTIONS, HANDLES, LINES, MOM, ORDER, REPLIES, SHOTS, firstName } from '../content/selfie.js';

const W = 900, H = 1000, SANS = '"National Park", system-ui, sans-serif', FADE = [1, 0.35, 0.15, 0.05];
export function createSelfie(G) {
  const P = G.player, E = G.events, R = G.rng, cam = new THREE.PerspectiveCamera(60, W / H, 0.08, 1600), v = new THREE.Vector3(), head = new THREE.Vector3(), L = new THREE.Vector3(), U = new THREE.Vector3(), X = new THREE.Vector3();
  let cool = 0, today = {}, queue = 0, told = {}; const used = new Set();
  /** The pose: nose up, body turned, metres of arm, height and side of the face in the picture, and how far off centre a guest stands (rad). */
  const POSE = { nose: 0.02, turn: 0.31, arm: 1.44, y: -0.1, x: 0.24, guest: 0.33 };
  const S = { pose: POSE, posts: [], last: null, total: Object.keys(SHOTS).length, get phone() { return G.save.data.phone || null; }, get have() { return Object.keys(G.save.data.album || {}).length; } };

  // ---------- getting one ----------
  function give(name, chad) {
    const d = G.save.data, old = d.phone; d.phone = { name: chad ? 'Chad' : firstName(name), handle: chad ? 'chad.buckmaster' : firstName(name).toLowerCase() + '.outdoors', fans: (old?.fans || (name === 'Gary' ? 14 : R.int(120, 380))) + (chad ? 2100000 : 0), chad: !!chad || !!old?.chad }; G.save.flush();
    E.emit('phone', { phone: d.phone, chad: !!chad }); G.director.later(2.6, () => { G.narrate(R.pick(chad ? LINES.chad : LINES.got), { hold: 5 }); if (!chad) { G.toast(`${d.phone.name}'s phone. Take a picture of yourself`, { kind: 'phone' }); G.coach?.tip('selfie', 8, 2); } });
  }
  E.on('launch:end', (r) => { if (r.by !== P || r.actor.kind !== 'hunter' || G.run?.daily) return; const p = S.phone; if (r.actor.def?.id === 'chad') { if (!p?.chad) give('Chad', true); } else if (!p && G.run.stats.hunters >= 3) give(r.actor.name); });
  E.on('hunter:arrive', ({ hunter: h }) => { if (h.def?.id === 'chad' && S.phone && S.have > 2 && R.chance(0.7)) G.director.later(R.range(4, 9), () => h.alive && !h.removed && G.say(h, R.pick(LINES.chadArrives))); });
  E.on('day:start', () => { today = {}; told = {}; });

  // ---------- taking one ----------
  const facing = () => (P.charging ? P.chargeYaw : P.yaw);
  /** Turn around, hold the thing at arm's length. side: which half of the picture your face takes. turn: swing the view so somebody else fits beside it. */
  function pose(m, side, st, turn = 0) {
    const yaw = facing() + turn, pitch = clamp(P.pitch * 0.85 + 0.05, -0.12, 0.42); L.set(fwdX(yaw) * Math.cos(pitch), Math.sin(pitch), fwdZ(yaw) * Math.cos(pitch)); X.set(-fwdZ(yaw), 0, fwdX(yaw)); U.crossVectors(X, L);
    const need = 3.4, back = G.colliders.raycast(P.eye.x, P.eye.y - 0.3, P.eye.z, -fwdX(yaw), 0, -fwdZ(yaw), need), fwd = back ? Math.min(2.4, need - back.t + 0.2) : 0;
    m.group.position.set(P.pos.x + fwdX(yaw) * fwd, P.pos.y, P.pos.z + fwdZ(yaw) * fwd); m.group.rotation.set(0, yaw + Math.PI - side * POSE.turn, 0); for (let i = 0; i < 14; i++) m.update(0.05, st); m.group.updateMatrixWorld(true);
    if (m.sockets?.head) m.sockets.head.getWorldPosition(head); else head.set(m.group.position.x - fwdX(yaw) * 1.35 * P.scale, P.pos.y + 1.95 * P.scale, m.group.position.z - fwdZ(yaw) * 1.35 * P.scale);
    const D = POSE.arm * P.scale, x = side * POSE.x * D * Math.tan(cam.fov / 114.6) * cam.aspect * 2, y = POSE.y * D; cam.position.copy(head).addScaledVector(L, -D).addScaledVector(X, -x * 0.5).addScaledVector(U, -y); cam.position.y = Math.max(cam.position.y, G.terrain.heightAt(cam.position.x, cam.position.z) + 0.35);
    cam.up.set(0, 1, 0); cam.lookAt(v.copy(cam.position).add(L)); cam.rotateZ(side * 0.07); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  /** Is this point in the picture, not behind a tree, and not behind your enormous face? */
  function seen(p, far) {
    const d = Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z); if (d > far || d < 2) return false; v.set(p.x, p.y, p.z).project(cam); if (v.z > 1 || Math.abs(v.x) > 0.94 || Math.abs(v.y) > 0.92) return false;
    const px = v.x, py = v.y; v.copy(head).project(cam); if (((px - v.x) / 0.36) ** 2 + ((py - v.y) / 0.46) ** 2 < 1) return false;
    const c = cam.position, ux = (p.x - c.x) / d, uy = (p.y - c.y) / d, uz = (p.z - c.z) / d; const h = G.colliders.raycast(c.x, c.y, c.z, ux, uy, uz, d - 0.7); return !(h && h.it?.kind !== 'stand') && !(G.terrain.raycast(c.x, c.y, c.z, ux, uy, uz, d - 0.7) >= 0);
  }
  const spot = (a) => (a.body && !a.removed ? a.body.com : { x: a.pos.x, y: a.pos.y + (a.kind === 'hunter' ? 1.35 : a.kind === 'goose' || a.kind === 'wolf' ? 0.6 : 1.4), z: a.pos.z }), far = (a) => (a.kind === 'hunter' ? 48 : a.kind === 'goose' ? 24 : 60);
  /** Which pictures this one makes: its own, and what it happens to be doing. */
  function roles(a) {
    if (a.hidden || !a.pos) return []; if (a.kind !== 'hunter') return a.kind === 'bull' ? ['rival'] : a.family || a.kind === 'calf' ? ['family'] : SHOTS[a.kind] ? [a.kind] : [];
    const out = SHOTS[a.def?.id] ? [a.def.id] : []; if (a.launchedAt) { const r = G.combat.launches.find((q) => q.actor === a), p = spot(a); out.push(r?.landing === 'tree' ? 'stuck' : a.body && !r?.landing && p.y - G.terrain.heightAt(p.x, p.z) > 0.9 ? 'air' : 'down'); } else if (a.aiming > 0) out.push('aimed'); else if (a.unaware) out.push('oblivious'); return out;
  }
  /** Whoever deserves to be next to you: the best thing roughly in front that you can actually see. */
  function star() {
    let best = null, bq = 0.2; for (const a of G.actors) { const ids = roles(a); if (!ids.length) continue; const p = spot(a), d = dist2(p.x, p.z, P.pos.x, P.pos.z); if (d > far(a) || d < 1) continue; const off = wrapPi(yawTo(P.pos.x, P.pos.z, p.x, p.z) - facing()); if (Math.abs(off) > 0.62) continue; const q = ids.reduce((n, id) => n + price(id), 0) - Math.abs(off) * 0.4 - d * 0.012; if (q > bq && G.sight(P.eye, p) > 0.25) { bq = q; best = off; } } return best;
  }
  function read() {
    const out = new Map(), add = (id, who) => { const o = out.get(id); if (o) o.push(who); else out.set(id, [who]); }; let people = 0;
    for (const a of G.actors) { const ids = roles(a); if (!ids.length && a.kind !== 'hunter') continue; if (a.hidden || !a.pos || !seen(spot(a), far(a))) continue; if (a.kind === 'hunter') people++; for (const id of ids) add(id, a); }
    if (people > 2) add('crowd'); const near = (k, r) => dist2(P.pos.x, P.pos.z, PLACES[k].x, PLACES[k].z) < r; if (near('camp', 46)) add('camp'); if (near('cabin', 34)) add('cabin'); if (near('tower', 24) || near('lookout', 18)) add('tower');
    const e = G.env, s = e.sunDir; if (P.swim > 0.5) add('swim'); if (P.charging || P.speed > 8.5) add('blur'); if (e.night > 0.6) add('night'); else if (s.y < 0.24 && s.y > 0.02) { v.copy(cam.position).addScaledVector(s, 900).project(cam); if (v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.1) add('golden'); }
    if (e.snowCover > 0.5) add('snow'); if (P.antlers.size < 0.15) add('bald'); if (G.progression.loot.length > 3) add('junk'); if (P.hp < P.maxHp * 0.34) add('hurt'); add('face'); return out;
  }
  const price = (id) => SHOTS[id].q * FADE[Math.min(3, today[id] || 0)];
  const worth = (m) => [...m.keys()].reduce((q, id) => q + price(id), 0);
  /** What the face does. Curled lip is the closest a moose gets to a smile. */
  const mood = (m) => ({ action: 'selfie', t: 1.2, k: m.has('hurt') ? 0 : m.has('bear') || m.has('air') || m.has('aimed') ? 1 : 0.5 });

  S.take = () => {
    if (!P.alive || cool > 0 || G.noRender) return null; if (!S.phone) { if (!told.none) { told.none = 1; G.toast('He does not have a telephone. Somebody out there does'); } return null; } cool = 3.2; if (G.combat.launches.some((r) => !r.done && r.by === P)) G.slowmo(0.15, 0.3, 0.3);
    const m = G.trailcam.selfModel(); m.setAntlers?.(P.antlers); m.setLoot?.(G.progression.loot); m.setVisible(true); let canvas, got;
    try {
      const calm = { speed: 0, action: 'selfie', t: 1.2, k: 0.5, alert: 0.7, headYaw: 0, headPitch: POSE.nose }, who = star(); let best = null;
      for (const side of [1, -1]) { const turn = who === null ? 0 : clamp(who - side * POSE.guest, -0.75, 0.75); pose(m, side, calm, turn); const q = worth(read()) - Math.abs(turn) * 0.2; if (!best || q > best.q + 0.01) best = { side, turn, q }; }
      pose(m, best.side, calm, best.turn); got = read(); pose(m, best.side, { ...calm, ...mood(got) }, best.turn);
      const Q = G.quality, rays = Q.rays; Q.rays = false; try { canvas = develop(G.post.snapshot(cam, W, H), flash(m, best.side), got); } finally { Q.rays = rays; }
    } catch (e) { console.warn('selfie', e); } m.setVisible(false); if (!canvas) return null;
    G.post.fx.flash = Math.max(G.post.fx.flash, 0.55); return publish(canvas, got);
  };
  /** The same moose on black, lit by nothing but the phone. Laid over the photo it fills in whatever the sun left dark, and touches nothing else. */
  function flash(m, side) {
    const { sun, hemi } = G.sky; if (!sun || !hemi) return null; const scene = G.scene, off = scene.children.filter((o) => o.visible && !o.isLight && o !== m.group && !o.isCamera && o !== sun.target), was = [sun.position.clone(), sun.target.position.clone(), sun.color.clone(), sun.intensity, hemi.intensity, scene.environmentIntensity, scene.background], ex = 1 / Math.max(0.02, G.post.exposure);
    for (const o of off) o.visible = false; scene.background = null; scene.environmentIntensity = 0; sun.target.position.copy(head); sun.position.copy(cam.position).addScaledVector(X, side * -0.45).addScaledVector(U, 0.55); sun.position.sub(head).setLength(30).add(head); sun.color.setRGB(1, 0.93, 0.83); sun.intensity = 21 * ex; hemi.intensity = 2.2 * ex;
    try { return G.post.snapshot(cam, W, H); } finally { for (const o of off) o.visible = true; [sun.intensity, hemi.intensity, scene.environmentIntensity, scene.background] = was.slice(3); sun.position.copy(was[0]); sun.target.position.copy(was[1]); sun.color.copy(was[2]); }
  }
  const tiny = document.createElement('canvas'); tiny.width = 90; tiny.height = 100; const tx = tiny.getContext('2d', { willReadFrequently: true }), look = (im) => { tx.drawImage(im, 0, 0, 90, 100); return tx.getImageData(0, 0, 90, 100).data; };
  /** As much flash as the face needs to look like somebody's profile picture, and no more. */
  function relight(x, src, lit, fx, fy, want) {
    if (!lit) return; const a = look(src), b = look(lit); let have = 0, add = 0, n = 0; for (let i = 0, k = 0; i < 9000; i++, k += 4) { const f = b[k] * 0.3 + b[k + 1] * 0.6 + b[k + 2] * 0.1; if (f < 14 || Math.hypot((i % 90) * 10 - fx, ((i / 90) | 0) * 10 - fy) > 250) continue; have += a[k] * 0.3 + a[k + 1] * 0.6 + a[k + 2] * 0.1; add += f; n++; }
    if (n < 60) return; have /= n; add /= n; let k = clamp(((want - have) * 255) / (add * (255 - have)), 0, 2.2); S.flash = +k.toFixed(2); const c = document.createElement('canvas'), y = c.getContext('2d'); c.width = W; c.height = H; y.drawImage(lit, 0, 0); y.globalCompositeOperation = 'destination-in'; const g = y.createRadialGradient(fx, fy, 220, fx, fy, 720); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,.25)'); y.fillStyle = g; y.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'screen'; for (; k > 0.04; k -= 1) { x.globalAlpha = Math.min(1, k); x.drawImage(c, 0, 0); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }
  function develop(src, lit, got) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; v.copy(head).project(cam); const fx = (v.x * 0.5 + 0.5) * W, fy = (0.5 - v.y * 0.5) * H;
    x.filter = 'contrast(1.06) saturate(1.12)'; x.drawImage(src, 0, 0); x.filter = 'none'; if (got.has('blur')) { x.globalAlpha = 0.24; for (let i = 1; i < 7; i++) x.drawImage(src, i * 9 - 31, Math.sin(i) * 3); x.globalAlpha = 1; sharp(src, 1, 300); }
    relight(x, src, lit, fx, fy, got.has('night') ? 118 : 100);
    /** Paint the original back in around the face: sharp in a blurred picture. */
    function sharp(im, a, r) { const k = document.createElement('canvas'); k.width = W; k.height = H; const y = k.getContext('2d'); y.drawImage(im, 0, 0); y.globalCompositeOperation = 'destination-in'; const g = y.createRadialGradient(fx, fy, r * 0.25, fx, fy, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = g; y.fillRect(0, 0, W, H); x.drawImage(k, 0, 0); }
    const g = x.createRadialGradient(W / 2, H / 2, W * 0.45, W / 2, H / 2, W * 0.85); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(0, 0, W, H); c.face = { x: fx / W, y: fy / H }; return c;
  }

  // ---------- posting it ----------
  const line = (pool) => { const fresh = pool.filter((t) => !used.has(t)), t = R.pick(fresh.length ? fresh : pool); used.add(t); return t; };
  function publish(canvas, got) {
    const d = G.save.data, ph = d.phone, album = (d.album ??= {}), ids = ORDER.filter((id) => got.has(id)), main = ids[0], who = got.get(main)?.[0], q = Math.min(4.5, worth(got)), fresh = ids.filter((id) => !album[id]), stale = (today[main] || 0) > 1; for (const id of ids) { today[id] = (today[id] || 0) + 1; album[id] = (album[id] || 0) + 1; }
    const likes = Math.max(1, Math.round(ph.fans * clamp(0.22 + 0.25 * q, 0, 0.94) * R.range(0.86, 1.08) + 14 * q)), before = ph.fans; ph.fans += Math.round(ph.fans * (0.05 + 0.2 * q) + 45 * q * (1 + q)); G.save.record('likes', likes); G.run.selfies = (G.run.selfies || 0) + 1;
    const names = HANDLES.slice(), say = (t) => { const s = t.replace(/\{n\}/g, ph.name), m = s.match(/^([\w.]+): (.+)$/); return m ? { by: m[1], text: m[2] } : { by: names.splice(R.int(0, names.length - 1), 1)[0], text: s }; }; const second = ids.find((id, i) => i > 0 && id !== 'face');
    const caption = R.pick(CAPTIONS), comments = [say(line(stale ? AGAIN : SHOTS[main].say)), say(line(second ? SHOTS[second].say : SHOTS.face.say)), R.chance(0.22) ? { by: ph.name.toLowerCase() + 's_mom', text: line(MOM) } : say(line(REPLIES))];
    const post = { canvas, ids, fresh, title: SHOTS[main].name, who: who?.name || '', caption, likes, fans: ph.fans, gained: ph.fans - before, comments, handle: ph.handle, name: ph.name, q, have: S.have, total: S.total, year: G.run.year, season: G.run.season }; S.last = post; S.posts.push(post); if (S.posts.length > 8) S.posts.splice(S.posts.indexOf(S.posts.slice(0, -1).sort((a, b) => a.q - b.q)[0]), 1);
    G.progression.addXP(Math.min(60, 2 + q * 7 + fresh.length * 8), fresh.length ? 'New picture' : 'Selfie'); G.coach?.did('selfie'); E.emit('selfie', post); G.save.flush(); remark(post, before); return post;
  }
  function remark(post, before) {
    const say = (pool, key = pool) => { if (told[key]) return; told[key] = 1; G.director.later(1.6, () => G.narrate(Array.isArray(pool) ? R.pick(pool) : pool, { hold: 5 })); }; const mark = [1000000, 100000, 10000, 1000].find((n) => before < n && post.fans >= n);
    if (post.have === post.total && post.fresh.length) say(LINES.full, 'full'); else if (mark) say(LINES.fans[mark], 'fans' + mark); else if (post.have === post.fresh.length) say(LINES.first, 'first'); else if (LINES[post.ids[0]] && R.chance(0.6)) say(LINES[post.ids[0]], post.ids[0]);
  }

  // ---------- the version people send each other ----------
  const wrap = (x, text, w) => { const out = []; let l = ''; for (const t of text.split(' ')) { const n = l ? l + ' ' + t : t; if (x.measureText(n).width > w && l) { out.push(l); l = t; } else l = n; } out.push(l); return out; };
  /** A 1080 x 1350 picture of the post: photo, likes, caption typed with a nose, comments. */
  S.card = (post) => {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1080; c.height = 1350; x.fillStyle = '#f7f5ef'; x.fillRect(0, 0, 1080, 1350); x.textBaseline = 'middle';
    const im = post.canvas, face = im.face || { x: 0.5, y: 0.6 }; x.save(); x.beginPath(); x.arc(74, 62, 38, 0, 7); x.clip(); x.drawImage(im, clamp(face.x * W - 170, 0, W - 340), clamp(face.y * H - 200, 0, H - 340), 340, 340, 36, 24, 76, 76); x.restore(); x.strokeStyle = '#f26a1b'; x.lineWidth = 5; x.beginPath(); x.arc(74, 62, 43, 0, 7); x.stroke();
    x.textAlign = 'left'; x.fillStyle = '#17191a'; x.font = `700 34px ${SANS}`; x.fillText(post.handle, 136, 47); x.fillStyle = '#6c706d'; x.font = `500 27px ${SANS}`; x.fillText(`${post.fans.toLocaleString('en-US')} followers`, 136, 84); x.textAlign = 'right'; x.fillStyle = '#17191a'; x.font = `800 40px ${SANS}`; x.fillText('Mooments', 1044, 64);
    const top = 124, ph = 880, k = 1080 / W, sh = ph / k, sy = clamp(face.y * H - sh * 0.62, 0, H - sh); x.drawImage(im, 0, sy, W, sh, 0, top, 1080, ph);
    let y = top + ph + 48; x.textAlign = 'left'; x.fillStyle = '#d6392b'; heart(x, 56, y - 1, 21); x.fillStyle = '#17191a'; x.font = `800 38px ${SANS}`; x.fillText(`${post.likes.toLocaleString('en-US')} ${post.likes === 1 ? 'like' : 'likes'}`, 96, y); y += 56;
    const row = (by, text) => { x.font = `700 31px ${SANS}`; x.fillStyle = '#17191a'; x.fillText(by, 36, y); const w = x.measureText(by + '  ').width; x.font = `500 31px ${SANS}`; const [a, ...rest] = wrap(x, text, 1008 - w); x.fillText(a, 36 + w, y); if (rest.length) { y += 40; x.fillText(rest.join(' '), 36, y); } y += 50; }; row(post.handle, post.caption); for (const q of post.comments) if (y < 1262) row(q.by, q.text);
    const mark = 'Hunt or be Hunted'; x.save(); x.font = `800 31px ${SANS}`; const mw = x.measureText(mark).width + 40; x.translate(1080 - 30 - mw / 2, 1306); x.rotate(-0.03); x.fillStyle = '#f26a1b'; x.fillRect(-mw / 2, -26, mw, 52); x.fillStyle = '#1a120c'; x.textAlign = 'center'; x.fillText(mark, 0, 2); x.restore(); return c;
  };
  function heart(x, cx, cy, r) { x.beginPath(); x.moveTo(cx, cy + r * 0.95); x.bezierCurveTo(cx - r * 1.7, cy - r * 0.1, cx - r * 1.05, cy - r * 1.25, cx, cy - r * 0.42); x.bezierCurveTo(cx + r * 1.05, cy - r * 1.25, cx + r * 1.7, cy - r * 0.1, cx, cy + r * 0.95); x.fill(); }
  /** [{id, name, hint, count}] for the album page. */
  S.album = () => Object.entries(SHOTS).map(([id, s]) => ({ id, name: s.name, hint: s.hint, count: G.save.data.album?.[id] || 0 }));
  /** The one people liked most since the day began, or null. */
  S.best = () => S.posts.slice().sort((a, b) => b.likes * b.q - a.likes * a.q)[0] || null;
  S.reset = () => { S.posts.length = 0; S.last = null; queue = 0; };
  S.update = (dt) => { cool = Math.max(0, cool - dt); if (G.state === 'play' && !P.locked && G.input.pressed('photo')) queue = 1; if (queue && !G.director.hold) { queue = 0; S.take(); } };
  return S;
}
