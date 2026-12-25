// Trail camera: whenever you launch someone well, a camera strapped to a nearby tree catches it. These are the shareable pictures.
import * as THREE from 'three';
import { clamp, fwdX, fwdZ, hash2 } from '../core/math.js';
import { createViewfinder } from './viewfinder.js';
export function createTrailcam(G) {
  const cam = new THREE.PerspectiveCamera(52, 1.5, 0.1, 1500), P = G.player; let job = null, self = null, count = 0, lastShot = -99, tryAt = 0; const view = createViewfinder(G);
  const T = { photos: [], best: null, enabled: true, last: null };
  /** Third-person stand-in for you. Hidden except inside photos and the mounted/title scenes. */
  T.selfModel = () => { if (!self) { self = G.creatures.spawn('bull', { scale: P.scale, antlers: P.antlers, coat: G.run?.coat, self: true }); self.setVisible(false); } return self; };
  T.refreshSelf = () => { if (self) { self.dispose(); self = null; } };
  /** Try a ring of places around the two of you. A good one sees both, faces first, with the man against the sky. */
  function pickSpot(rec) {
    const b = rec.body.com, hx = P.pos.x, hz = P.pos.z, hy = P.pos.y + 1.7, dx = b.x - hx, dz = b.z - hz, gap = Math.hypot(dx, b.y - hy, dz), dir = Math.atan2(rec.body.vel.x, rec.body.vel.z), mx = (hx + b.x) / 2, mz = (hz + b.z) / 2; let best = null;
    for (let i = 0; i < 30; i++) {
      const side = i % 2 ? -1 : 1, turn = 0.35 + 1.75 * ((i * 0.618) % 1), far = gap * 0.75 + 5 + 3.4 * ((i * 0.383) % 1), a = dir + side * turn, x = mx + Math.sin(a) * far, z = mz + Math.cos(a) * far; if (Math.hypot(x, z) > 452 || G.terrain.waterDepthAt(x, z) > 1.4) continue;
      const g = Math.max(G.terrain.heightAt(x, z), G.terrain.waterHeightAt?.(x, z) ?? -99), y = g + 0.85 + 0.75 * ((i * 0.271) % 1); let s = 0.25;
      s += view.clear(x, y, z, b.x, b.y, b.z, 0.9, 0.5) ? 0.8 - 0.4 * Math.min(2, view.leaves(x, y, z, b.x, b.y, b.z)) : -0.5; s += view.clear(x, y, z, hx, hy, hz, 1.4, 0.35) ? 0.45 - 0.25 * Math.min(2, view.leaves(x, y, z, hx, hy, hz)) : -0.4; if (G.colliders.query(x, z, 0.8).length) s -= 0.6; if (Math.abs(G.terrain.lakeSD(x, z)) < 3.2) s -= 0.4; // reeds
      if (s > 0.7) { if (view.open(x, y, z, b.x, b.y, b.z)) s += 0.3; s += 0.16 * view.sun(x, z, mx, mz) + (turn > 0.5 && turn < 1.4 ? 0.16 : 0); } if (!best || s > best.s) best = { x, y, z, s }; if (s > 1.9) break;
    }
    return best;
  }
  function shoot(rec) {
    const spot = pickSpot(rec), b = rec.body.com; if (!spot || (spot.s < 1.15 && (rec.t < 0.75 || T.photos.length))) return null; G.humans.update?.(0); const m = T.selfModel(); m.setAntlers?.(P.antlers); m.setLoot?.(G.progression.loot); const yaw = P.charging ? P.chargeYaw : P.yaw; m.setVisible(true); m.group.position.set(P.pos.x - fwdX(yaw) * 0.9, P.pos.y, P.pos.z - fwdZ(yaw) * 0.9); m.group.rotation.y = yaw; for (let i = 0; i < 3; i++) m.update(0.05, { speed: 11, action: rec.kind === 'kick' ? 'kick' : 'toss', t: 0.3, headPitch: 0.45 });
    cam.position.set(spot.x, spot.y, spot.z); const a = new THREE.Vector3(P.pos.x, P.pos.y + 1.5, P.pos.z).sub(cam.position), c = new THREE.Vector3(b.x, b.y, b.z).sub(cam.position), near = Math.min(a.length(), c.length()); a.normalize(); c.normalize(); const mid = a.clone().add(c).add(cam.position); cam.lookAt(mid);
    // both of them, with room for legs
    cam.updateMatrixWorld(); cam.worldToLocal(a.add(cam.position)); cam.worldToLocal(c.add(cam.position)); const wide = Math.max(Math.abs(a.x / a.z), Math.abs(c.x / c.z)) + (rec.actor.kind === 'bull' ? 3 : 1.7) / near, tall = Math.max(Math.abs(a.y / a.z), Math.abs(c.y / c.z)) + (rec.actor.kind === 'bull' ? 2.4 : 1.45) / near; cam.fov = clamp(Math.atan(Math.max(wide / 1.5, tall)) * 114.6, 26, 74); cam.updateProjectionMatrix(); cam.rotation.z += (hash2(count, 7) - 0.5) * 0.09; cam.updateMatrixWorld();
    let raw; const ir = G.env.night > 0.55; G.lamps?.flash(cam, (ir ? 1.5 : 0.55) * near * near / G.post.exposure); try { raw = G.post.snapshot(cam, 960, 640); } catch (e) { console.warn('trailcam', e); m.setVisible(false); return; } finally { G.lamps?.done(); } m.setVisible(false);
    count++; const photo = { canvas: develop(raw, spot), rec, name: rec.name, dist: 0, year: G.run.year, season: G.run.season, tod: G.env.tod, score: spot.s + (rec.perfect ? 0.4 : 0) }; T.photos.push(photo); T.last = photo; lastShot = G.real; if (T.photos.length > 14) T.photos.splice(T.photos.indexOf(T.photos.slice().sort((p, q) => p.score + p.dist / 20 - q.score - q.dist / 20)[0]), 1); G.events.emit('photo', photo); return photo;
  }
  /** Give a raw render the trail-camera look: harsh, slightly wrong colour (infra-red at night), info strip. */
  function develop(src, spot) {
    const w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const ir = G.env.night > 0.55; x.filter = ir ? 'grayscale(1) contrast(1.12) brightness(1.12)' : 'contrast(1.1) saturate(0.86) brightness(1.04)'; x.drawImage(src, 0, 0); x.filter = 'none'; const m = document.createElement('canvas'); m.width = 24; m.height = 16; const mx = m.getContext('2d', { willReadFrequently: true }); mx.drawImage(c, 0, 0, 24, 16); let lum = 0; { const q = mx.getImageData(0, 0, 24, 16).data; for (let i = 0; i < q.length; i += 4) lum += q[i] * 0.3 + q[i + 1] * 0.55 + q[i + 2] * 0.15; lum /= 384; } const gain = clamp((ir ? 58 : 92) / Math.max(lum, 8), 1, ir ? 2.2 : 1.9); if (gain > 1.04) { x.filter = `brightness(${gain.toFixed(2)})`; x.drawImage(c, 0, 0); x.filter = 'none'; }
    const v = x.createRadialGradient(w / 2, h * 0.46, h * 0.3, w / 2, h / 2, w * 0.66); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, ir ? 'rgba(0,0,0,.6)' : 'rgba(0,0,0,.36)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * (ir ? 30 : 13); d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(im, 0, 0);
    const H = Math.round(h * 0.062), hh = Math.floor(G.env.tod), mm = String(Math.floor((G.env.tod % 1) * 60)).padStart(2, '0'), mo = ['10', '01', '04', '07'][G.run.season], dd = String(4 + ((G.run.year * 7 + G.frame) % 22)).padStart(2, '0'), temp = [4, -15, 9, 23][G.env.season] - Math.round((G.env.tod - 12) * 0.35); x.fillStyle = '#0b0b0b'; x.fillRect(0, h - H, w, H); x.fillStyle = '#f2f2f2'; x.font = `600 ${Math.round(H * 0.56)}px ui-monospace, Menlo, Consolas, monospace`; x.textBaseline = 'middle'; const y = h - H / 2 + 1; x.textAlign = 'left'; x.fillText(`TRAILCAM ${String(1 + (Math.abs(Math.round(spot.x + spot.z)) % 24)).padStart(2, '0')}`, H * 0.5, y); x.textAlign = 'center'; x.fillText(`${mo}/${dd}  ${((hh + 11) % 12) + 1}:${mm} ${hh < 12 ? 'AM' : 'PM'}`, w / 2, y); x.textAlign = 'right'; x.fillText(`${temp}°C  ${ir ? '●' : '◐'}`, w - H * 0.5, y); return c;
  }
  G.events.on('launch:start', (r) => { if (!T.enabled || r.by !== P || job || G.noRender) return; if (r.power < 0.45 && !r.perfect) return; if (G.real - lastShot < 7 && !r.perfect && r.actor?.kind !== 'bull') return; job = r; tryAt = 0; });
  G.events.on('rally:home', ({ rec: r, n }) => { if (n < 2 || !T.enabled || job || G.noRender || G.real - lastShot < 4) return; job = r; tryAt = 0; });
  G.events.on('launch:end', (r) => { const p = T.photos.find((q) => q.rec === r); if (p) { p.dist = r.dist; p.landing = r.landing; } });
  /** Wait until the feet are well off the ground, but not until the two of you are too far apart for one picture. */
  T.update = () => {
    if (!job) return; const r = job, b = r.body; if (r.done || !b) { job = null; return; } if (r.t < 0.14) return; const up = b.com.y - Math.max(G.terrain.heightAt(b.com.x, b.com.z), 0);
    if (r.t > tryAt && (up > 2.7 || b.vel.y < 1 || Math.hypot(b.com.x - P.pos.x, b.com.z - P.pos.z) > 7.5)) { tryAt = r.t + 0.1; if (shoot(r) || r.t > 0.95) job = null; } // a bad view now may be a good one in a moment
  };
  T.pickBest = () => (T.best = T.photos.slice().sort((a, b) => b.score + b.dist / 18 - a.score - a.dist / 18)[0] || null);
  T.reset = () => { T.photos.length = 0; T.best = T.last = null; job = null; };
  T.snap = shoot; return T;
}
