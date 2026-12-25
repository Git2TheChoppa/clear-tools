// The few pictures the loot needs, painted at load time: the face of the road sign, the phone's lock screen, the patch on the cap,
// the graphic on the cooler.
import * as THREE from 'three';

const W = 1024, H = 512;
/** Picture rectangles in texture space: [u0, v0, u1, v1]. */
export const RECT = { sign: [0, 0, 0.5, 1], phone: [0.5, 0, 0.75, 1], patch: [0.75, 0.75, 1, 1], cooler: [0.75, 0.5, 1, 0.75] };
export const inRect = (r, u, v) => [r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v];

/** A bull moose in profile, facing left, in a 200 x 200 box. */
export function mooseSilhouette(x) {
  const go = (p) => { x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) { const q = p[i]; if (q.length === 2) x.lineTo(q[0], q[1]); else x.quadraticCurveTo(q[0], q[1], q[2], q[3]); } x.closePath(); x.fill(); };
  go([[70, 56], [62, 52, 56, 57], [44, 66, 33, 79], [26, 86, 29, 93], [33, 100, 42, 96], [52, 90, 59, 89], [61, 98, 63, 110], [68, 100, 71, 92], [77, 98, 81, 108], [84, 118, 80, 134], [74, 150, 73, 164], [68, 176, 62, 186], [74, 187], [80, 174, 82, 164], [88, 146, 97, 126], [99, 142, 99, 160], [100, 176, 97, 187], [109, 187], [110, 172, 109, 158], [112, 138, 115, 122], [130, 120, 143, 114], [138, 128, 143, 142], [140, 160, 133, 187], [144, 187], [150, 164, 153, 144], [153, 134, 160, 122], [164, 134, 172, 146], [174, 164, 170, 187], [181, 187], [187, 166, 185, 142], [180, 128, 181, 108], [184, 92, 178, 82], [172, 72, 158, 72], [136, 73, 124, 66], [112, 54, 98, 55], [84, 60, 70, 56]]);
  go([[68, 58], [62, 50, 60, 43], [50, 42, 40, 36], [50, 36, 57, 34], [48, 28, 42, 17], [52, 25, 61, 28], [58, 18, 60, 6], [66, 18, 71, 25], [74, 16, 82, 6], [82, 18, 83, 27], [92, 20, 101, 17], [95, 26, 93, 34], [100, 36, 107, 37], [96, 44, 84, 47], [76, 50, 74, 58]]);
  go([[74, 60], [82, 50, 93, 50], [88, 59, 78, 64]]);
}

function paint() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // road sign, corner up: the canvas square is the plate turned by 45 degrees, so the drawing is turned back
  x.save(); x.beginPath(); x.rect(0, 0, 512, 512); x.clip(); x.fillStyle = '#e8b400'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#141210'; x.lineWidth = 13; x.beginPath(); x.roundRect(25, 25, 462, 462, 34); x.stroke();
  x.translate(256, 256); x.rotate(-Math.PI / 4); x.scale(1.92, 1.92); x.translate(-106, -100); x.fillStyle = '#141210'; mooseSilhouette(x); x.restore();
  x.save(); x.globalAlpha = 0.5; for (let i = 0; i < 70; i++) { x.strokeStyle = R() < 0.6 ? 'rgba(120,84,30,.35)' : 'rgba(255,240,190,.35)'; x.lineWidth = 0.6 + R() * 1.6; x.beginPath(); const a = R() * 512, b = R() * 512; x.moveTo(a, b); x.lineTo(a + (R() - 0.5) * 90, b + (R() - 0.5) * 90); x.stroke(); } x.restore();
  // lock screen
  x.save(); x.translate(512, 0); const g = x.createLinearGradient(0, 0, 60, 512); g.addColorStop(0, '#20406e'); g.addColorStop(0.5, '#4c5f97'); g.addColorStop(1, '#d08a5a'); x.fillStyle = g; x.fillRect(0, 0, 256, 512); x.fillStyle = '#172340'; x.beginPath(); x.moveTo(0, 400); for (let i = 0; i <= 8; i++) x.lineTo(i * 32, 360 + ((i * 37) % 60)); x.lineTo(256, 512); x.lineTo(0, 512); x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '200 66px sans-serif'; x.fillText('7:42', 128, 104); x.font = '15px sans-serif'; x.fillText('3%', 226, 26); x.fillStyle = '#ff4a3a'; x.fillRect(190, 15, 4, 11); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.strokeRect(188, 13, 20, 14);
  [['Mom', '41 missed calls'], ['Mom', 'is that a moose'], ['Weather', 'Clear. Good visibility.']].forEach(([a, b], i) => { const y = 150 + i * 76; x.fillStyle = 'rgba(255,255,255,.86)'; x.beginPath(); x.roundRect(14, y, 228, 64, 14); x.fill(); x.fillStyle = i < 2 ? '#3aa655' : '#3a7bd0'; x.beginPath(); x.roundRect(24, y + 14, 36, 36, 9); x.fill(); x.fillStyle = '#16181c'; x.textAlign = 'left'; x.font = '600 18px sans-serif'; x.fillText(a, 70, y + 27); x.font = '15px sans-serif'; x.fillText(b, 70, y + 48); });
  x.strokeStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 17; i++) { let a = R() * 6.28, px = 196, py = 402; x.lineWidth = 0.7 + R() * 1.3; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 0.7; const d = 16 + R() * 46; px += Math.cos(a) * d; py += Math.sin(a) * d; x.lineTo(px, py); } x.stroke(); } for (let r = 14; r < 60; r += 15) { x.lineWidth = 0.8; x.beginPath(); for (let k = 0; k < 9; k++) x.lineTo(196 + Math.cos(k * 0.785) * r * (0.8 + R() * 0.4), 402 + Math.sin(k * 0.785) * r * (0.8 + R() * 0.4)); x.stroke(); } x.restore();
  // cap patch: an antler over a lake
  x.save(); x.translate(768, 0); x.fillStyle = '#e9e2cf'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#3b2a1a'; x.lineWidth = 7; x.strokeRect(9, 9, 238, 110); x.setLineDash([7, 5]); x.lineWidth = 2; x.strokeRect(18, 18, 220, 92); x.setLineDash([]); x.fillStyle = '#3b2a1a'; x.save(); x.translate(80, 14); x.scale(0.5, 0.5); mooseSilhouette(x); x.restore(); x.restore();
  // cooler graphic: a fish over three waves
  x.save(); x.translate(768, 128); x.fillStyle = '#b9372a'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#efe9dd'; x.fillRect(0, 34, 256, 8); x.fillRect(0, 92, 256, 8); x.beginPath(); x.ellipse(120, 67, 44, 15, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(158, 67); x.lineTo(188, 52); x.lineTo(182, 67); x.lineTo(188, 82); x.fill(); x.fillStyle = '#b9372a'; x.beginPath(); x.arc(92, 63, 3.4, 0, 7); x.fill(); x.restore(); return c;
}
let tex = null;
export function atlasTexture() { if (tex) return tex; tex = new THREE.CanvasTexture(paint()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex; }
