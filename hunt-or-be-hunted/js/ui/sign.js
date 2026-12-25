// The park sign in the title scene: routed boards bolted to two posts, standing in the lake next to the bull. Somebody has shot at it.
import * as THREE from 'three';
import { RNG, yawTo } from '../core/math.js';
import { LAKE } from '../world/layout.js';
import { drawLogo, fontsReady, RATIO } from './logo.js';
import { canvas, wood, bolt } from './textures.js';

const W = 5.2, PLANKS = 4, MARGIN = 0.4, H = (W - MARGIN * 2) * RATIO + MARGIN * 2, PX = 290; // metres, texture pixels per metre

/** Letters only, for a touch of glow: the sun is behind the sign and the name of the game should still read. */
function glow() { const k = PX * 0.6, c = canvas(W * k, H * k), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#f7e9c4'; drawLogo(x, MARGIN * k, MARGIN * k, (W - MARGIN * 2) * k); return c; }
/** The face: stained planks, letters routed out and painted cream, the paint giving up in places. */
function face() {
  const w = Math.round(W * PX), h = Math.round(H * PX), c = canvas(w, h), x = c.getContext('2d'), r = new RNG(12), ph = h / PLANKS;
  for (let i = 0; i < PLANKS; i++) { x.drawImage(wood(w, ph, { seed: 31 + i * 7, base: ['#5a3a23', '#533420', '#5e3d25', '#4f311d'][i], dark: '22,11,5', light: '188,136,88', knots: 2 + (i % 2), scale: 1.7 }), 0, i * ph); }
  for (let i = 0; i <= PLANKS; i++) { const y = i * ph, g = x.createLinearGradient(0, y - 12, 0, y + 12); g.addColorStop(0, 'rgba(10,5,2,0)'); g.addColorStop(0.45, 'rgba(10,5,2,.75)'); g.addColorStop(0.55, 'rgba(10,5,2,.75)'); g.addColorStop(1, 'rgba(10,5,2,0)'); x.fillStyle = g; x.fillRect(0, y - 12, w, 24); }
  const m = MARGIN * PX, lw = w - m * 2, mask = canvas(w, h), k = mask.getContext('2d'); k.fillStyle = '#fff'; drawLogo(k, m, m, lw);
  const tint = (col) => { const t = canvas(w, h), q = t.getContext('2d'); q.drawImage(mask, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, w, h); return t; };
  // routed: a lit lip on the lower right, paint in the groove, shade under the upper edge
  x.globalAlpha = 0.55; x.drawImage(tint('#e8b98a'), 3.5, 5); x.globalAlpha = 1; const paint = tint('#f3e8c8'), p = paint.getContext('2d'); p.globalCompositeOperation = 'source-atop'; p.shadowColor = 'rgba(28,12,4,.95)'; p.shadowBlur = 9; p.shadowOffsetX = 6; p.shadowOffsetY = 9;
  { const hole = canvas(w, h), q = hole.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-out'; q.drawImage(mask, 0, 0); p.drawImage(hole, 0, 0); } p.shadowColor = 'transparent';
  p.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 520; i++) { const y = r.next() * h, X = r.next() * w, l = r.range(8, 90); p.globalAlpha = r.range(0.1, 0.55); p.fillStyle = '#000'; p.fillRect(X, y, l, r.range(0.7, 2.2)); } p.globalAlpha = 1; x.drawImage(paint, 0, 0);
  // rain runs, green creeping up from the lake side, sun-bleached top edge
  for (let i = 0; i < 26; i++) { const X = r.next() * w, y = r.next() * h * 0.7, l = r.range(60, 260), g = x.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(18,10,5,.2)'); g.addColorStop(1, 'rgba(18,10,5,0)'); x.fillStyle = g; x.fillRect(X, y, r.range(3, 11), l); }
  for (let i = 0; i < 150; i++) { const X = r.next() * w, y = h - r.next() ** 2.6 * h * 0.3, s = r.range(4, 24); x.fillStyle = `rgba(${r.range(70, 104) | 0},${r.range(96, 122) | 0},58,${r.range(0.05, 0.2)})`; x.beginPath(); x.ellipse(X, y, s * 1.6, s * 0.6, 0, 0, 7); x.fill(); }
  for (const X of [0.115, 0.885]) for (let i = 0; i < PLANKS; i++) bolt(x, X * w, (i + 0.5) * ph, 11, true);
  // three holes, one grouping. It was not a good one
  for (const [X, Y, s] of [[0.905, 0.17, 1], [0.862, 0.245, 0.9], [0.945, 0.36, 1.05]]) { const a = X * w, b = Y * h; for (let i = 0; i < 13; i++) { const t = r.range(0, 6.28), l = r.range(9, 21) * s; x.strokeStyle = `rgba(222,178,126,${r.range(0.4, 0.9)})`; x.lineWidth = r.range(1.5, 4); x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l * 0.7); x.stroke(); } x.fillStyle = '#050302'; x.beginPath(); x.arc(a, b, 7 * s, 0, 7); x.fill(); }
  return c;
}
/** Log: vertical grain, black where the water has been. */
function log() { const c = canvas(256, 1024), x = c.getContext('2d'); x.translate(0, 1024); x.rotate(-Math.PI / 2); x.drawImage(wood(1024, 256, { seed: 4, base: '#6b4a30', dark: '24,13,7', knots: 5, scale: 1.4 }), 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); const g = x.createLinearGradient(0, 560, 0, 1024); g.addColorStop(0, 'rgba(12,8,5,0)'); g.addColorStop(0.45, 'rgba(12,10,6,.82)'); g.addColorStop(1, 'rgba(10,12,8,.9)'); x.fillStyle = g; x.fillRect(0, 0, 256, 1024); return c; }
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** Which way along the shore, seen from the middle of the lake. Most of this bank is cattails taller than the camera; here the view stays clear for its whole slow swing. */
const CLEARING = -2.46;
/** Narrower than this (width over height), the sign goes over the bull instead of beside him. */
const TALL = 1;
/** Move the bull, and with him the camera, to where you can see them. */
function scout(G) {
  const F = G.flow, T = G.terrain, m = F.titleMoose; if (!m) return; const a = T.shore(CLEARING, -5.5), b = T.shore(CLEARING, 2);
  m.group.position.set(a.x, T.heightAt(a.x, a.z), a.z); m.group.rotation.y = yawTo(a.x, a.z, LAKE.x + 60, LAKE.z - 60); F.titleSpot = { x: a.x, z: a.z, cx: b.x, cz: b.z };
}

/** -> {place(), dispose()}. Stands itself where the title camera has room: right of the bull on wide screens, over him on tall ones. */
export async function createSign(G) {
  scout(G); await fontsReady(900); const group = new THREE.Group(), r = new RNG(3), map = tex(face()), shine = tex(glow()), bark = tex(log()); const front = new THREE.MeshStandardMaterial({ map, roughness: 0.86, emissive: 0xffffff, emissiveMap: shine, emissiveIntensity: 0.5 }), edge = new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.95 }), trunk = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95 }); const ph = H / PLANKS, geos = [];
  for (let i = 0; i < PLANKS; i++) {
    const g = new THREE.BoxGeometry(W + r.range(-0.05, 0.06), ph - 0.014, 0.1), uv = g.attributes.uv; for (let v = 16; v < 20; v++) uv.setY(v, 1 - (i + 1 - uv.getY(v)) / PLANKS); // +Z face shows its own strip of the lettering
    const m = new THREE.Mesh(g, [edge, edge, edge, edge, front, edge]); m.position.set(r.range(-0.015, 0.015), H - (i + 0.5) * ph, r.range(-0.012, 0.012)); m.rotation.z = r.range(-0.0025, 0.0025); group.add(m); geos.push(g);
  }
  { const g = new THREE.BoxGeometry(W - 0.12, H - 0.08, 0.05), m = new THREE.Mesh(g, edge); m.position.set(0, H / 2, -0.07); group.add(m); geos.push(g); } // battens, so no daylight shows between the planks
  const post = new THREE.CylinderGeometry(0.135, 0.17, 1, 14); geos.push(post); const posts = [-1, 1].map((s) => { const m = new THREE.Mesh(post, trunk); m.position.x = s * (W / 2 - 0.62); m.rotation.y = s; group.add(m); return m; }); group.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.layers.enable(1); } });
  G.scene.add(group);
  function place() {
    const s = G.flow.titleSpot; if (!s) return; const a = Math.atan2(s.cz - LAKE.z, s.cx - LAKE.x) - 0.5, ux = -Math.cos(a), uz = -Math.sin(a), aspect = G.width / G.height, tall = aspect < TALL; // u points from the camera's average seat to the bull
    let k, right, back, foot; if (tall) { back = 0.7; const wide = 0.9326 * (9.5 + back) * aspect; k = Math.min((wide * 0.92) / W, 0.7); right = 0; foot = 5.66 - H * k; } else { back = 1.3; const wide = 0.849 * (9.5 + back) * aspect; k = Math.min(1.16, (wide * 0.44) / W); right = wide * 0.22 + 1.75; foot = 1.34; }
    group.scale.setScalar(k); group.position.set(s.x + ux * back - uz * right, foot, s.z + uz * back + ux * right); group.rotation.set(0, Math.atan2(-ux, -uz) + (tall ? 0 : -0.1), 0.008);
    const deep = foot + 1.9; for (const m of posts) { const top = H + 0.24, len = (deep + top * k) / k; m.scale.y = len; m.position.y = top - len / 2; m.position.z = -0.05 - 0.15; } group.updateMatrixWorld(true);
  }
  place(); const off = G.events.on('resize', place);
  fontsReady(15000).then(() => { if (group.parent) { const c = face(); map.image = c; map.needsUpdate = true; shine.image = glow(); shine.needsUpdate = true; } });
  /** On a tall screen the game's own title camera leaves the bull at the edge; aim between his feet and the sign instead. */
  const aim = () => { if (G.width / G.height >= TALL) return; const s = G.flow.titleSpot, c = G.camera; c.lookAt(s.x, c.position.y, s.z); if (c.fov !== 50) { c.fov = 50; c.updateProjectionMatrix(); } c.updateMatrixWorld(); };
  return { group, place, aim, dispose() { if (typeof off === 'function') off(); else G.events.off?.('resize', place); G.scene.remove(group); for (const g of geos) g.dispose(); for (const m of [front, edge, trunk]) m.dispose(); for (const t of [map, shine, bark]) t.dispose(); } };
}
