// The strip along the top: where you are facing, who gave themselves away, which way the wind goes, how much day is left.
import { clamp, wrapPi } from '../core/math.js';
import { el, text, sty, cls } from './dom.js';
import { icon, drawIcon } from './icons.js';
import { COLOR } from './words.js';

const LOOK = { hunter: ['cap', COLOR.bone], cow: ['cow', COLOR.rose], call: ['call', COLOR.rose], rival: ['bull', COLOR.red], calf: ['calf', COLOR.sky], danger: ['claws', COLOR.blaze], wallow: ['splash', COLOR.brass], place: ['sign', COLOR.bone2], loot: ['tag', COLOR.brass] };
const LETTER = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

export function createCompass(G) {
  const cv = el('canvas.strip', { 'aria-hidden': 'true' }), note = el('div.bearing'), wind = el('div.breeze', icon('wind')); const node = el('div.compass', cv, wind, note); const c = cv.getContext('2d'); const sprites = {};
  let W = 0, H = 0, em = 16, dpr = 1, span = 2.9, key = '';
  function size(e) { em = e; dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); span = W < 420 ? 2.5 : 3.1; key = ''; for (const k in sprites) delete sprites[k]; }
  /** Glyph with its own dark halo, drawn once. */
  function sprite(name, color, s) {
    const id = name + color + s; if (sprites[id]) return sprites[id]; const pad = 5 * dpr, n = Math.ceil(s * dpr + pad * 2), o = document.createElement('canvas'); o.width = o.height = n; const x = o.getContext('2d'); x.shadowColor = 'rgba(8,14,11,.95)'; x.shadowBlur = 3 * dpr; x.fillStyle = color; drawIcon(x, name, n / 2, n / 2, s * dpr); drawIcon(x, name, n / 2, n / 2, s * dpr); return (sprites[id] = o);
  }
  function draw(yaw, marks, left, night, t) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); const mid = W / 2, base = H - em * 0.55, perRad = W / span; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const head = wrapPi(-yaw);
    // the tape: a tick every 15 degrees, letters every 45
    for (let d = 0; d < 360; d += 15) {
      const a = wrapPi((d * Math.PI) / 180 - head), x = mid + a * perRad; if (x < 4 || x > W - 4) continue; const l = LETTER[d], fade = clamp((Math.min(x, W - x) - 6) / (W * 0.16)); c.globalAlpha = fade * (l ? 1 : 0.62);
      c.fillStyle = 'rgba(8,14,11,.5)'; c.fillRect(x - 1, base - em * (l ? 0.52 : 0.34), 3, em * (l ? 0.52 : 0.34) + 1); c.fillStyle = COLOR.bone; c.fillRect(x - 0.5, base - em * (l ? 0.52 : 0.34), 1.5, em * (l ? 0.52 : 0.34));
    }
    // the sun crosses it once a day
    c.globalAlpha = 0.4; c.fillStyle = COLOR.bone; c.fillRect(W * 0.12, base + em * 0.12, W * 0.76, 1); const sx = W * (0.12 + 0.76 * (1 - left)); c.globalAlpha = 1; c.fillStyle = COLOR.brass; c.fillRect(W * 0.12, base + em * 0.12 - 0.5, sx - W * 0.12, 2); const sun = sprite(night ? 'moon' : 'sun', COLOR.brass, em * 0.92); c.drawImage(sun, sx - sun.width / dpr / 2, base + em * 0.12 - sun.height / dpr / 2, sun.width / dpr, sun.height / dpr);
    // letters sit above the ticks, then give way to animals and people
    c.font = `700 ${em * 0.95}px "National Park", "Avenir Next", "Segoe UI", system-ui, sans-serif`; for (const d in LETTER) { const a = wrapPi((d * Math.PI) / 180 - head), x = mid + a * perRad; if (x < 8 || x > W - 8) continue; if (marks.some((m) => Math.abs(m.x - x) < em * 1.35)) continue; const main = LETTER[d].length === 1; c.globalAlpha = clamp((Math.min(x, W - x) - 6) / (W * 0.16)) * (main ? 1 : 0.7); c.lineWidth = 3.500; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,14,11,.55)'; c.strokeText(LETTER[d], x, base - em * 0.72); c.fillStyle = COLOR.bone; c.fillText(LETTER[d], x, base - em * 0.72); }
    for (const m of marks) {
      const [name, color] = m.look, s = em * (m.edge ? 1.15 : 1.42) * (m.pulse ? 1 + 0.09 * Math.sin(t * 7) : 1), y = base - em * 1.28; const im = sprite(name, color, em * 1.42), w = (im.width / dpr) * (s / (em * 1.42)); c.globalAlpha = m.fade * (m.edge ? 0.8 : 1);
      if (m.pulse && m.type !== 'hunter') { const r = (t * 0.8 + (Number(m.id) || 0) * 0.37) % 1; c.strokeStyle = color; c.lineWidth = 1.6; c.globalAlpha = m.fade * (1 - r) * 0.9; c.beginPath(); c.arc(m.x, y, em * (0.75 + r * 0.7), 0, 7); c.stroke(); c.globalAlpha = m.fade * (m.edge ? 0.8 : 1); }
      c.drawImage(im, m.x - w / 2, y - w / 2, w, w);
      if (m.edge) { const d = m.edge, x = m.x + d * em * 1.02; c.fillStyle = color; c.strokeStyle = 'rgba(8,14,11,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + d * em * 0.34, y); c.lineTo(x, y - em * 0.36); c.lineTo(x, y + em * 0.36); c.closePath(); c.stroke(); c.fill(); }
    }
    c.globalAlpha = 1;
  }
  const marks = []; let label = '', labelT = 0;
  return {
    node, size,
    /** lost = the sid of a calf in trouble: its mark goes orange, beats, and always gets a place */
    update(rdt, lost) {
      if (!W) return; const H = G.hud, yaw = G.player.yaw, half = span / 2, edge = W / 2 - em * 1.9; marks.length = 0; let best = null, joke = null;
      for (const m of H.markers) {
        const look = LOOK[m.type] || LOOK.place, off = Math.abs(m.angle) > half * (edge / (W / 2)); const x = off ? W / 2 + Math.sign(m.angle) * edge : W / 2 + (m.angle * W) / span; const cut = lost != null && m.id === lost, hot = cut || (m.type === 'hunter' && m.pulse); const id = String(m.id), noise = id[0] === 'n';
        marks.push({ id, x, edge: off ? Math.sign(m.angle) : 0, look: noise ? ['call', COLOR.bone] : hot ? [look[0], COLOR.blaze] : look, fade: m.fade ?? 1, pulse: m.pulse || cut, type: m.type, d: cut ? 0 : m.dist });
        if (noise) joke = m; else if (Math.abs(m.angle) < 0.13 && (!best || m.dist < best.dist)) best = m;
      }
      // Several things pinned to one edge share it: nearest wins.
      for (const s of [-1, 1]) { const e = marks.filter((m) => m.edge === s).sort((a, b) => a.d - b.d); for (let i = 1; i < e.length; i++) if (i < 3) e[i].x -= s * em * 1.5 * i; else marks.splice(marks.indexOf(e[i]), 1); }
      marks.sort((a, b) => b.d - a.d); const k = `${yaw.toFixed(3)}|${H.clock.left.toFixed(3)}|${marks.map((m) => m.x.toFixed(0) + m.fade.toFixed(1)).join()}`; if (k !== key || marks.some((m) => m.pulse)) { key = k; draw(yaw, marks, H.clock.left, G.env.night > 0.55, G.real); }
      const show = joke || best; if (show) { label = joke && joke !== best ? show.label : `${show.label}, ${Math.round(show.dist)} m`; labelT = 0.5; } else labelT -= rdt; text(note, label); cls(note, 'on', labelT > 0);
      const a = Math.round((H.wind.angle * 57.3) / 6) * 6; sty(wind, 'transform', `rotate(${a}deg)`); sty(wind, 'opacity', (0.35 + 0.65 * clamp(H.wind.strength * 1.4)).toFixed(1));
    },
  };
}
