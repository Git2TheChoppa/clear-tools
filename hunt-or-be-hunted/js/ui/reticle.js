// Everything around the centre of the screen: the wind-up, when to click for a toss, who sees you, who is about to shoot, where that hurt came from.
import { clamp, lerp, smooth, wrapPi, fwdX, fwdZ } from '../core/math.js';
import { el } from './dom.js';
import { drawIcon } from './icons.js';
import { COLOR } from './words.js';

const mix = (a, b, k) => { const p = (h, i) => parseInt(h.slice(i, i + 2), 16); return `rgb(${[1, 3, 5].map((i) => Math.round(lerp(p(a, i), p(b, i), k))).join()})`; };
const HEAT = Array.from({ length: 21 }, (_, i) => mix(COLOR.bone, COLOR.blaze, smooth(0.15, 0.85, i / 20)));

export function createReticle(G) {
  const cv = el('canvas.look', { 'aria-hidden': 'true' }), c = cv.getContext('2d'), P = G.player; let S = 0, em = 16, dpr = 1, dirty = false;
  const hurts = []; let shut = 0, wound = 0, tossT = 0, aim = 1, ready = 0, struck = -9; const shown = new Map();
  G.events.on('player:hurt', ({ dir }) => { hurts.push({ dir, t: 0 }); if (hurts.length > 4) hurts.shift(); }); G.events.on('player:ready', () => { ready = 1; }); G.events.on('player:toss', () => { tossT = 1; }); G.events.on('launch:start', ({ by }) => { if (by === P) { struck = G.real; shut = aim = 0; } }); G.events.on('day:start', () => { hurts.length = 0; shown.clear(); });

  const arc = (r, a0, a1, w, color) => { c.beginPath(); c.arc(0, 0, r, a0, a1); c.lineWidth = w; c.strokeStyle = color; c.stroke(); };
  /** A stroke with a dark edge, so it reads on snow and on spruce. */
  const line = (r, a0, a1, w, color, al = 1) => { c.globalAlpha = al * 0.55; arc(r, a0, a1, w + em * 0.16, '#0a100d'); c.globalAlpha = al; arc(r, a0, a1, w, color); };

  /** Real seconds until your antlers reach whoever is in front of a charge, or 9. */
  function contactIn() {
    if (!P.charging) return 9; const fx = fwdX(P.chargeYaw), fz = fwdZ(P.chargeYaw), wide = 0.95 * (P.mods?.reach || 1); let best = 9; for (const a of G.actors) { if (!a.alive || a.launchedAt || a.intangible || !a.launchable) continue; const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, along = dx * fx + dz * fz, R = a.radius || 0.4; if (along < 0 || along > 18 || Math.abs(dz * fx - dx * fz) > wide + R + along * 0.05) continue; best = Math.min(best, (along - 1.9 - R) / Math.max(6, P.speed)); } return Math.max(0, best) / Math.max(0.05, G.timeScale);
  }
  function brackets(k, charging, hit) {
    // two palms closing around the crosshair as you lower your head
    const r = em * lerp(3.7, 2.5, charging ? 1 : smooth(0, 1, k)), col = charging || k >= 1 ? COLOR.blaze : COLOR.bone, half = 0.86, w = em * (0.2 + 0.1 * (charging ? 1 : k)) * (1 + ready * 0.8);
    for (const s of [0, Math.PI]) { c.save(); c.rotate(s); line(r, -half, half, em * 0.12, COLOR.bone, 0.4 * shut); if (k > 0.01) { if (s) line(r, -half, 2 * half * k - half, w, col, shut); else line(r, half - 2 * half * k, half, w, col, shut); } c.fillStyle = col; c.globalAlpha = shut * (0.35 + 0.65 * k); for (const a of [-0.55, 0, 0.55]) { c.save(); c.rotate(a); c.beginPath(); c.moveTo(r + w * 0.4, -em * 0.17); c.lineTo(r + em * (0.55 + 0.3 * k), 0); c.lineTo(r + w * 0.4, em * 0.17); c.closePath(); c.fill(); c.restore(); } c.restore(); }
    if (hit < 0.95) { const now = hit < 0.27, rr = r + em * 7.5 * hit; line(rr, 0, 6.2832, em * (now ? 0.34 : 0.14), now ? COLOR.blaze : COLOR.bone, now ? 1 : smooth(0.95, 0.6, hit)); }
  }
  function threat(t, s, R, time) {
    const a = t.angle - Math.PI / 2, on = t.aiming, k = on ? t.level : t.detect; const hot = on && k > 0.78, len = (on ? 0.3 : 0.17) + 0.16 * clamp(12 / Math.max(6, t.dist)), beat = hot ? 0.5 + 0.5 * Math.sin(time * 26) : 0; const r = R + (hot ? em * 0.35 * beat : 0), w = em * (on ? 0.34 + 0.34 * k : 0.2);
    line(r, a - len, a + len, w * 0.55, COLOR.bone, s * 0.32); if (k > 0.02) line(r, a - len * k, a + len * k, w, on ? (hot && beat > 0.6 ? '#fff4e2' : HEAT[Math.round(k * 20)]) : k >= 0.99 ? COLOR.brass : COLOR.bone, s * (on ? 1 : 0.85));
    // glyph just outside: an eye while they look, a scope once they aim, claws for anything with claws
    const ri = r + em * (1.35 + 0.2 * beat), x = Math.cos(a) * ri, y = Math.sin(a) * ri, size = em * (on ? 1.55 + 0.5 * k : 1.35), name = !on ? 'eye' : t.kind === 'hunter' ? 'shot' : 'claws'; c.globalAlpha = s * 0.9; c.fillStyle = 'rgba(8,14,11,.72)'; for (const [ox, oy] of [[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1.4]]) drawIcon(c, name, x + ox, y + oy, size); c.fillStyle = on ? HEAT[Math.round(Math.max(0.5, k) * 20)] : k >= 0.99 ? COLOR.brass : COLOR.bone; drawIcon(c, name, x, y, size);
    if (hot) { const q = r - em * 0.9; c.globalAlpha = s; c.fillStyle = COLOR.blaze; c.beginPath(); c.moveTo(Math.cos(a) * (q + em * 0.5), Math.sin(a) * (q + em * 0.5)); c.lineTo(Math.cos(a - 0.09) * (q - em * 0.2), Math.sin(a - 0.09) * (q - em * 0.2)); c.lineTo(Math.cos(a + 0.09) * (q - em * 0.2), Math.sin(a + 0.09) * (q - em * 0.2)); c.closePath(); c.fill(); }
  }
  return {
    node: cv,
    size(e, short) { em = e; S = Math.min(short * 0.94, e * 23.4); dpr = Math.min(2, window.devicePixelRatio || 1); cv.style.width = cv.style.height = S + 'px'; cv.width = cv.height = Math.round(S * dpr); },
    update(rdt, live) {
      const H = G.hud, k = P.windup, t = G.real; ready = Math.max(0, ready - rdt * 3); tossT = Math.max(0, tossT - rdt * 2.6); const clear = G.real - struck > 1, act = live && clear && !P.locked && (P.charging || P.winding); shut = clamp(shut + rdt * (act ? 9 : -5)); if (act) wound = P.charging ? 1 : k; for (const h of hurts) h.t += rdt; while (hurts.length && hurts[0].t > 1.3) hurts.shift();
      for (const th of H.threats) if (!shown.has(th.id)) shown.set(th.id, { s: 0, a: th.angle, th, l: 0 }); for (const [id, v] of shown) { const th = H.threats.find((q) => q.id === id); v.s = clamp(v.s + rdt * (th && live ? 7 : -4)); if (th) { v.th = { ...v.th, ...th }; v.a += wrapPi(th.angle - v.a) * Math.min(1, rdt * 18); } if (v.s <= 0 && !th) shown.delete(id); }
      aim = clamp(aim + rdt * (live && !act && clear && !P.locked && !H.fight && !H.court && G.input.device !== 'touch' ? 4 : -6)); const busy = shut > 0 || shown.size || hurts.length || aim > 0 || tossT > 0 || H.toss > 0; if (!busy) { if (dirty) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); dirty = false; } return; }
      dirty = true; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, S, S); c.translate(S / 2, S / 2); c.lineCap = 'round'; const R = S / 2 - em * 2.9;
      if (aim > 0) { c.globalAlpha = aim * 0.5; c.fillStyle = '#0a100d'; c.beginPath(); c.arc(0, 0, em * 0.2, 0, 7); c.fill(); c.globalAlpha = aim * 0.9; c.fillStyle = COLOR.bone; c.beginPath(); c.arc(0, 0, em * 0.115, 0, 7); c.fill(); }
      if (shut > 0) brackets(wound, P.charging, contactIn());
      if (H.toss > 0) line(em * lerp(4.2, 8.4, H.toss), 0, 6.2832, em * 0.34, COLOR.blaze); // closes around him, not over his face
      if (tossT > 0) { const q = 1 - tossT; line(em * lerp(4.2, 9, q ** 0.6), 0, 6.2832, em * 0.3 * tossT, COLOR.brass, tossT); }
      c.lineCap = 'butt'; for (const v of shown.values()) threat({ ...v.th, angle: v.a }, v.s, R, t);
      // where that came from: a gouge in the ring, sharp end pointing at you
      for (const h of hurts) { const q = h.t / 1.3, r = R * (0.9 + 0.08 * q); c.save(); c.rotate(-wrapPi(h.dir - P.yaw)); c.globalAlpha = (1 - q) ** 1.3; c.fillStyle = COLOR.blaze; c.strokeStyle = 'rgba(10,16,13,.6)'; c.lineWidth = em * 0.18; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42); c.quadraticCurveTo(em * 0.9, -r + em * 1.5, 0, -r + em * 2.7); c.quadraticCurveTo(-em * 0.9, -r + em * 1.5, -Math.sin(0.42) * r, -Math.cos(0.42) * r); c.closePath(); c.stroke(); c.fill(); c.restore(); }
      c.globalAlpha = 1;
    },
  };
}
