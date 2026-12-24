// Trail camera: whenever you launch someone well, a camera strapped to a nearby tree catches it. These are the shareable pictures.
import * as THREE from 'three';
import { clamp, fwdX, fwdZ, hash2 } from '../core/math.js';
export function createTrailcam(G) {
  const cam = new THREE.PerspectiveCamera(52, 1.5, 0.1, 1500), P = G.player; let job = null, self = null, count = 0, lastShot = -99;
  const T = { photos: [], best: null, enabled: true, last: null };
  /** Third-person stand-in for you. Hidden except inside photos and the mounted/title scenes. */
  T.selfModel = () => { if (!self) { self = G.creatures.spawn('bull', { scale: P.scale, antlers: P.antlers, coat: G.run?.coat, self: true }); self.setVisible(false); } return self; };
  T.refreshSelf = () => { if (self) { self.dispose(); self = null; } };
  function pickSpot(rec) {
    const b = rec.body.com, yaw = P.charging ? P.chargeYaw : P.yaw, hx = P.pos.x, hz = P.pos.z, hy = P.pos.y + 1.6; const dx = b.x - hx, dz = b.z - hz, l = Math.hypot(dx, dz) || 1; let best = null;
    for (let i = 0; i < 10; i++) { const side = i % 2 ? -1 : 1, fwd = 0.1 + 0.16 * Math.floor(i / 2), dist = 7.5 + (i % 5) * 1.1 + l * 0.35; const x = hx + dx * (0.5 + fwd * 0.3) + (-dz / l) * side * dist, z = hz + dz * (0.5 + fwd * 0.3) + (dx / l) * side * dist; const g = Math.max(G.terrain.heightAt(x, z), 0), y = g + 1.25 + (i % 3) * 0.45; let s = 1; for (const [tx, ty, tz] of [[hx, hy, hz], [b.x, b.y, b.z]]) { const ux = tx - x, uy = ty - y, uz = tz - z, u = Math.hypot(ux, uy, uz); if (G.colliders.raycast(x, y, z, ux / u, uy / u, uz / u, u - 0.6)) s -= 0.45; if (G.terrain.raycast(x, y, z, ux / u, uy / u, uz / u, u - 0.6) >= 0) s -= 0.6; } if (G.colliders.query(x, z, 0.8).length) s -= 0.5; if (!best || s > best.s) best = { x, y, z, s }; if (s >= 1) break; }
    return best;
  }
  function shoot(rec) {
    const spot = pickSpot(rec); if (!spot) return; const b = rec.body.com, m = T.selfModel(); m.setAntlers?.(P.antlers); m.setLoot?.(G.progression.loot); const yaw = P.charging ? P.chargeYaw : P.yaw; m.setVisible(true); m.group.position.set(P.pos.x - fwdX(yaw) * 0.9, P.pos.y, P.pos.z - fwdZ(yaw) * 0.9); m.group.rotation.y = yaw; for (let i = 0; i < 3; i++) m.update(0.05, { speed: 11, action: rec.kind === 'kick' ? 'kick' : 'toss', t: 0.3, headPitch: 0.45 });
    const cx = (P.pos.x + b.x) / 2, cy = (P.pos.y + 1.5 + b.y) / 2, cz = (P.pos.z + b.z) / 2; cam.position.set(spot.x, spot.y, spot.z); cam.lookAt(cx, cy + 0.2, cz); const a = new THREE.Vector3(P.pos.x, P.pos.y + 1.4, P.pos.z).sub(cam.position).normalize(), c = new THREE.Vector3(b.x, b.y, b.z).sub(cam.position).normalize(); cam.fov = clamp((a.angleTo(c) * 57.3) / 1.5 + 30, 40, 72); cam.updateProjectionMatrix(); cam.rotation.z += (hash2(count, 7) - 0.5) * 0.09; cam.updateMatrixWorld();
    let raw; try { raw = G.post.snapshot(cam, 960, 640); } catch (e) { console.warn('trailcam', e); m.setVisible(false); return; } m.setVisible(false);
    count++; const photo = { canvas: develop(raw, spot), rec, name: rec.name, dist: 0, year: G.run.year, season: G.run.season, tod: G.env.tod, score: spot.s + (rec.perfect ? 0.4 : 0) }; T.photos.push(photo); T.last = photo; lastShot = G.real; if (T.photos.length > 14) T.photos.splice(T.photos.indexOf(T.photos.slice().sort((p, q) => p.score + p.dist / 20 - q.score - q.dist / 20)[0]), 1); G.events.emit('photo', photo); return photo;
  }
  /** Give a raw render the trail-camera look: harsh, slightly wrong colour (infra-red at night), info strip. */
  function develop(src, spot) {
    const w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const ir = G.env.night > 0.55; x.filter = ir ? 'grayscale(1) contrast(1.35) brightness(1.9)' : 'contrast(1.1) saturate(0.86) brightness(1.04)'; x.drawImage(src, 0, 0); x.filter = 'none';
    const v = x.createRadialGradient(w / 2, h * 0.46, h * 0.3, w / 2, h / 2, w * 0.66); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, ir ? 'rgba(0,0,0,.72)' : 'rgba(0,0,0,.36)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * (ir ? 30 : 13); d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(im, 0, 0);
    const H = Math.round(h * 0.062), hh = Math.floor(G.env.tod), mm = String(Math.floor((G.env.tod % 1) * 60)).padStart(2, '0'), mo = ['10', '01', '04', '07'][G.run.season], dd = String(4 + ((G.run.year * 7 + G.frame) % 22)).padStart(2, '0'), temp = [38, 4, 46, 71][G.run.season] + Math.round((G.env.tod - 12) * -0.6); x.fillStyle = '#0b0b0b'; x.fillRect(0, h - H, w, H); x.fillStyle = '#f2f2f2'; x.font = `600 ${Math.round(H * 0.56)}px ui-monospace, Menlo, Consolas, monospace`; x.textBaseline = 'middle'; const y = h - H / 2 + 1; x.textAlign = 'left'; x.fillText(`TRAILCAM ${String(1 + (Math.abs(Math.round(spot.x + spot.z)) % 24)).padStart(2, '0')}`, H * 0.5, y); x.textAlign = 'center'; x.fillText(`${mo}/${dd}  ${((hh + 11) % 12) + 1}:${mm} ${hh < 12 ? 'AM' : 'PM'}`, w / 2, y); x.textAlign = 'right'; x.fillText(`${temp}°F  ${ir ? '●' : '◐'}`, w - H * 0.5, y); return c;
  }
  G.events.on('launch:start', (r) => { if (!T.enabled || r.by !== P || job || G.noRender) return; if (r.power < 0.45 && !r.perfect) return; if (G.real - lastShot < 7 && !r.perfect) return; job = { rec: r, at: 0.24 + Math.random() * 0.12 }; });
  G.events.on('launch:end', (r) => { const p = T.photos.find((q) => q.rec === r); if (p) { p.dist = r.dist; p.landing = r.landing; } });
  T.update = () => { if (job && (job.rec.t >= job.at || job.rec.done)) { const r = job.rec; job = null; if (!r.done) shoot(r); } };
  T.pickBest = () => (T.best = T.photos.slice().sort((a, b) => b.score + b.dist / 18 - a.score - a.dist / 18)[0] || null);
  T.reset = () => { T.photos.length = 0; T.best = T.last = null; job = null; };
  T.snap = shoot; return T;
}
