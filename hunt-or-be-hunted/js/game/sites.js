// The valley remembers. Your longest throws get a wooden park sign where the man came down, from the next day on, for every life after.
import * as THREE from 'three';
import { SITES as W } from '../content/sites.js';
import { RNG, hashStr, dist2, yawTo } from '../core/math.js';

const KEEP = 7, MIN = 38, FONT = '"National Park", "Trebuchet MS", sans-serif', WHEN = ['autumn', 'winter', 'spring', 'summer'];
export function createSites(G) {
  const E = G.events, live = []; let wood = null, told = false; const list = () => (G.save.data.sites ??= []);
  E.on('launch:end', (r) => {
    if (r.by !== G.player || r.actor.kind !== 'hunter' || r.dist < MIN || !r.body || G.run?.daily) return; const L = list(), x = +r.body.com.x.toFixed(1), z = +r.body.com.z.toFixed(1); if (Math.hypot(x, z) > 445 || G.terrain.waterDepthAt(x, z) > 1.6) return;
    const near = L.find((s) => dist2(s.x, s.z, x, z) < 14); if (near && near.dist >= r.dist) return; if (near) L.splice(L.indexOf(near), 1); L.push({ x, z, name: r.name, dist: +r.dist.toFixed(1), landing: r.landing, moose: G.run.name, season: G.run.season, year: G.run.year, fresh: true }); L.sort((a, b) => b.dist - a.dist); L.length = Math.min(L.length, KEEP); G.save.flush();
  });

  /** Routed letters, yellow paint, brown boards. */
  function board(s) {
    const c = document.createElement('canvas'), w = (c.width = 768), h = (c.height = 512), x = c.getContext('2d'), R = new RNG(hashStr(s.name + s.dist)); const fill = (t) => t.replace('{name}', s.name).replace('{moose}', s.moose).replace('{dist}', s.dist.toFixed(1) + ' m');
    for (let i = 0; i < 4; i++) { const k = R.range(0.88, 1.1); x.fillStyle = `rgb(${74 * k},${45 * k},${28 * k})`; x.fillRect(0, i * 128, w, 128); for (let g = 0; g < 60; g++) { const y = i * 128 + R.range(0, 128); x.strokeStyle = R.chance(0.6) ? `rgba(24,12,6,${R.range(0.05, 0.22)})` : `rgba(180,130,90,${R.range(0.03, 0.1)})`; x.lineWidth = R.range(0.6, 2.6); x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + R.range(-7, 7), w * 0.7, y + R.range(-7, 7), w, y + R.range(-4, 4)); x.stroke(); } x.fillStyle = 'rgba(10,5,3,.75)'; x.fillRect(0, i * 128 - 2, w, 4); }
    const line = (text, y, size, weight = 700, max = w - 90) => { let z = size; do { x.font = `${weight} ${z}px ${FONT}`; z *= 0.96; } while (x.measureText(text).width > max && z > 14); x.fillStyle = 'rgba(12,6,3,.85)'; x.fillText(text, w / 2 - 2, y - 3); x.fillStyle = 'rgba(190,150,100,.35)'; x.fillText(text, w / 2 + 2, y + 3); x.fillStyle = '#e9b949'; x.fillText(text, w / 2, y); }; x.textAlign = 'center'; x.textBaseline = 'middle';
    line(R.pick(W.head), 70, 66, 800); x.fillStyle = '#e9b949'; x.fillRect(w / 2 - 150, 118, 300, 5); line(fill(R.pick(W.body)), 178, 60); line(s.dist.toFixed(1) + ' m', 284, 132, 800); line(`Thrown by ${s.moose}, ${WHEN[s.season]}, year ${s.year}`, 384, 40, 600); line(fill(R.pick(W[s.landing === 'tree' ? 'tree' : s.landing === 'water' ? 'water' : 'small'])), 446, 38, 500);
    x.strokeStyle = 'rgba(233,185,73,.8)'; x.lineWidth = 5; x.strokeRect(20, 20, w - 40, h - 40); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function raise(s) {
    const g = new THREE.Group(), y = G.terrain.heightAt(s.x, s.z), wet = Math.max(0, G.terrain.waterDepthAt(s.x, s.z)); wood ??= new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.92 }); const face = new THREE.MeshStandardMaterial({ map: board(s), roughness: 0.86 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.17, 0.075), [wood, wood, wood, wood, wood, face]); b.position.set(0, 1.42 + wet, 0); b.castShadow = b.receiveShadow = true; g.add(b); for (const k of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.5 + wet, 0.13), wood); p.position.set(k, 0.78 + wet / 2, 0.1); p.castShadow = true; g.add(p); } const roof = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.07, 0.34), wood); roof.position.set(0, 2.1 + wet, 0.03); roof.castShadow = true; g.add(roof);
    // stand it beside the dent, facing where the walkers come from
    const a = yawTo(s.x, s.z, 0, -40), px = s.x + Math.cos(a) * 1.6, pz = s.z - Math.sin(a) * 1.6; g.position.set(px, G.terrain.heightAt(px, pz) - 0.12, pz); g.rotation.y = a; G.scene.add(g); live.push({ s, g, face, y });
  }
  const clear = () => { for (const { g, face } of live) { G.scene.remove(g); g.traverse((o) => o.geometry?.dispose()); face.map.dispose(); face.dispose(); } live.length = 0; };
  E.on('day:start', () => { clear(); told = false; if (G.noRender) return; for (const s of list()) { try { raise(s); } catch (e) { console.warn('sign', e); } } });
  /** Say something the first time you walk up to a new one. */
  const update = () => { if (told || G.frame % 20) return; const p = G.player.pos; for (const { s } of live) if (s.fresh && dist2(s.x, s.z, p.x, p.z) < 9 && G.director.quiet > 4) { told = true; s.fresh = false; G.save.flush(); G.narrate(G.rng.pick(W.first)); G.progression.addXP(15, 'Sightseeing'); E.emit('site', { site: s }); } };
  return { get list() { return list(); }, update, clear };
}
