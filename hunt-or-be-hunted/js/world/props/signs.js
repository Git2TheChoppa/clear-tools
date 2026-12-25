// Everything on props that is printed, painted or lettered: road signs, notices, plates, a newspaper, the plywood cow, and one see-through layer
// (nets, stickers, sprigs) where alpha is coverage. Drawn once with a 2D canvas into layers of the prop texture array.
import { RNG } from '../../core/math.js';
export const SIGN_LAYERS = ['signA', 'signB', 'signC', 'cut'];
/** Where each picture lives: [layer, x, y, w, h] in 512ths. */
export const SIGN = {
  moose: ['signA', 0, 0, 256, 256], speed: ['signA', 256, 0, 128, 160], works: ['signA', 384, 0, 128, 128], fire: ['signA', 384, 128, 128, 96],
    bridge: ['signA', 256, 160, 128, 96], board: ['signA', 0, 256, 256, 192], camp: ['signA', 256, 256, 256, 96], closed: ['signA', 256, 352, 160, 80],
    loon: ['signA', 416, 352, 96, 80], lookout: ['signA', 0, 448, 256, 64], gary: ['signA', 256, 432, 128, 80], arrows: ['signA', 384, 432, 128, 80],
    pay: ['signA', 384, 224, 128, 32],
  paper: ['signB', 0, 0, 224, 320], plateA: ['signB', 224, 0, 128, 64], plateB: ['signB', 352, 0, 128, 64], plateC: ['signB', 224, 64, 128, 64],
    potty: ['signB', 352, 64, 96, 64], latch: ['signB', 448, 64, 64, 64], target: ['signB', 224, 128, 160, 160], bear: ['signB', 384, 128, 96, 96],
    can: ['signB', 224, 288, 128, 80], topo: ['signB', 0, 320, 192, 192], quilt: ['signB', 192, 368, 144, 144], books: ['signB', 336, 368, 176, 144],
    eggs: ['signB', 384, 224, 128, 72], cards: ['signB', 352, 296, 80, 72], face: ['signB', 432, 296, 80, 72],
  doris: ['signC', 0, 0, 512, 400], tv: ['signC', 0, 400, 128, 112], photo: ['signC', 128, 400, 128, 112], rug: ['signC', 256, 400, 256, 112],
    trap: ['signC', 200, 286, 132, 92],
  net: ['cut', 0, 0, 256, 256], sprig: ['cut', 256, 0, 128, 128], leaves: ['cut', 384, 0, 128, 128], antlers: ['cut', 256, 128, 64, 64], fish: ['cut', 320, 128, 64, 64],
    family: ['cut', 384, 128, 128, 64], pine: ['cut', 256, 192, 64, 64], paw: ['cut', 320, 192, 64, 64], camo: ['cut', 0, 256, 256, 256],
    fringe: ['cut', 256, 256, 256, 64], web: ['cut', 384, 192, 64, 64], feather: ['cut', 448, 192, 64, 64], needles: ['cut', 256, 320, 128, 192],
    fern: ['cut', 384, 320, 128, 192],
};
const F = 'Arial, Helvetica, sans-serif';

/** A bull moose in profile, walking left, drawn into a 200 x 180 box. */
export function mooseShape(c) {
  const S = (pts, tension = 0.5) => {
    c.beginPath(); const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]; if (!i) c.moveTo(p1[0], p1[1]); const k = tension / 3;
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
    }
    c.closePath(); c.fill();
  };
  S([[10, 88], [13, 78], [24, 68], [36, 57], [45, 50], [56, 49], [70, 54], [84, 47], [97, 42], [112, 47], [134, 55], [156, 57], [170, 63], [176, 74], [174, 88],
    // head, neck, hump, back, belly
    [164, 100], [146, 102], [122, 107], [98, 106], [82, 110], [72, 104], [62, 92], [50, 88], [42, 90], [30, 97], [18, 99], [11, 95]]);
  S([[40, 88], [46, 104], [50, 112], [53, 102], [54, 88]]);                                                                                    // bell
  S([[74, 100], [80, 122], [77, 140], [76, 162], [73, 174], [83, 174], [85, 162], [87, 140], [92, 122], [94, 104]]);
  S([[86, 100], [68, 122], [60, 142], [50, 160], [44, 170], [54, 172], [60, 162], [70, 144], [82, 126], [98, 108]]);     // forelegs
  S([[150, 96], [158, 116], [168, 132], [167, 150], [172, 164], [169, 174], [180, 174], [181, 162], [176, 148], [178, 130], [174, 110], [176, 84]]);
  S([[140, 98], [146, 118], [144, 134], [134, 152], [130, 168], [126, 174], [137, 174], [141, 166], [146, 150], [156, 134], [160, 112], [166, 96]]);     // hind legs
  S([[172, 66], [181, 73], [180, 82], [174, 78]]); S([[58, 50], [68, 38], [76, 38], [72, 47], [64, 54]]);                                        // tail, ear
  S([[48, 52], [47, 44], [38, 41], [27, 43], [20, 38], [31, 37], [24, 28], [36, 33], [44, 36], [42, 26], [32, 17], [45, 21], [41, 7], [53, 17], [54, 2], [63, 14],
    [69, 1], [74, 15], [84, 6], [84, 19], [96, 14], [90, 26], [80, 35], [66, 38], [56, 44], [54, 52]], 0.32);      // the reason hunters bother
}
const speckle = (c, r, x, y, w, h, n, col, a, b) => {
  c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const s = r.range(a, b); c.globalAlpha = r.range(0.15, 0.7); c.beginPath();
    c.ellipse(x + r.next() * w, y + r.next() * h, s, s * r.range(0.4, 1), r.range(0, 3), 0, 7); c.fill();
  }
  c.globalAlpha = 1;
};
/** Weather for a painted panel: grime from the edges, runs, chips. */
const age = (c, r, x, y, w, h, k = 1) => {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = 0; i < 26 * k; i++) {
    const X = x + r.next() * w, L = r.range(0.15, 0.8) * h, g = c.createLinearGradient(0, y, 0, y + L); g.addColorStop(0, 'rgba(60,44,28,.22)');
    g.addColorStop(1, 'rgba(60,44,28,0)'); c.fillStyle = g; c.fillRect(X, y, r.range(1, 5), L);
  }
  speckle(c, r, x, y, w, h, 40 * k, '#5c4026', 0.4, 1.8); speckle(c, r, x, y, w, h, 24 * k, '#fff6e0', 0.4, 1.3);
  const e = c.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, x + w / 2, y + h / 2, Math.hypot(w, h) * 0.56); e.addColorStop(0, 'rgba(50,40,26,0)');
  e.addColorStop(1, 'rgba(50,40,26,.32)'); c.fillStyle = e; c.fillRect(x, y, w, h); c.restore();
};
const hole = (c, x, y, s) => {
  const g = c.createRadialGradient(x, y, s * 0.6, x, y, s * 2.6); g.addColorStop(0, '#8b8a86'); g.addColorStop(0.35, '#7a4a28'); g.addColorStop(1, 'rgba(122,74,40,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, s * 2.6, 0, 7); c.fill(); c.fillStyle = 'rgba(110,60,28,.5)'; c.fillRect(x - s * 0.5, y, s, s * 6); c.fillStyle = '#c9c7c0';
  c.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, q = s * (i % 2 ? 1.7 : 1.25); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill();
  c.fillStyle = '#0b0a09'; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
};
const wood = (c, r, x, y, w, h, base = '#6b4a2c') => {
  c.fillStyle = base; c.fillRect(x, y, w, h);
  for (let i = 0; i < h * 1.6; i++) {
    const Y = y + r.next() * h; c.strokeStyle = r.chance(0.5) ? 'rgba(30,18,8,.16)' : 'rgba(220,180,130,.10)'; c.lineWidth = r.range(0.4, 1.6); c.beginPath();
    c.moveTo(x, Y); c.bezierCurveTo(x + w * 0.3, Y + r.range(-3, 3), x + w * 0.6, Y + r.range(-3, 3), x + w, Y + r.range(-2, 2)); c.stroke();
  }
};
const text = (c, s, x, y, size, col, { font = F, weight = 'bold', align = 'center', max, wob, r } = {}) => {
  c.fillStyle = col; c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; if (!wob) return c.fillText(s, x, y, max);
  let X = x - c.measureText(s).width / 2; c.textAlign = 'left';
  for (const ch of s) {
    c.save(); c.translate(X, y + r.range(-wob, wob)); c.rotate(r.range(-0.05, 0.05) * wob); c.fillText(ch, 0, 0); c.restore(); X += c.measureText(ch).width;
  }
};
const box = (c, n) => { const [, x, y, w, h] = SIGN[n]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); return [w, h]; };

const PAGE = {
  signA(c, r) {
    {
      const [w, h] = box(c, 'moose'); c.fillStyle = '#e9b414'; c.fillRect(0, 0, w, h); c.strokeStyle = '#15130f'; c.lineWidth = 5; c.beginPath(); c.moveTo(w / 2, 12);
      c.lineTo(w - 12, h / 2); c.lineTo(w / 2, h - 12); c.lineTo(12, h / 2); c.closePath(); c.stroke(); c.save(); c.translate(w / 2 - 78, h / 2 - 74);
      c.scale(0.79, 0.79); c.fillStyle = '#12100d'; mooseShape(c); c.restore(); age(c, r, 0, 0, w, h); hole(c, 176, 150, 4.6); hole(c, 92, 176, 4.2); c.restore();
    }
    {
      const [w, h] = box(c, 'speed'); c.fillStyle = '#e4e2da'; c.fillRect(0, 0, w, h); c.strokeStyle = '#141414'; c.lineWidth = 4; c.strokeRect(7, 7, w - 14, h - 14);
      text(c, 'MAXIMUM', w / 2, 31, 20, '#141414', { max: 100 }); text(c, '50', w / 2, 88, 82, '#141414'); text(c, 'km/h', w / 2, 139, 17, '#141414');
      age(c, r, 0, 0, w, h); for (const [x, y, s] of [[30, 58, 4.8], [97, 71, 5.2], [72, 121, 4.4], [104, 128, 4.6], [21, 112, 4.2], [58, 47, 3.8]]) hole(c, x, y, s);
      c.restore();
    }
    {
      const [w, h] = box(c, 'works'); c.fillStyle = '#e8641a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#15130f'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, 6);
      c.lineTo(w - 6, h / 2); c.lineTo(w / 2, h - 6); c.lineTo(6, h / 2); c.closePath(); c.stroke(); c.fillStyle = c.strokeStyle = '#15130f'; c.lineCap = 'round';
      c.lineJoin = 'round'; c.beginPath(); c.arc(58, 40, 6, 0, 7); c.fill(); c.lineWidth = 9; c.beginPath(); c.moveTo(56, 52); c.lineTo(47, 68); c.stroke();
      c.lineWidth = 6; c.beginPath(); c.moveTo(47, 69); c.lineTo(54, 80); c.lineTo(48, 94); c.moveTo(46, 69); c.lineTo(38, 82); c.lineTo(34, 94); c.moveTo(57, 53);
      c.lineTo(66, 62); c.lineTo(74, 60); c.stroke(); c.lineWidth = 3.4; c.beginPath(); c.moveTo(62, 54); c.lineTo(82, 78); c.stroke(); c.beginPath(); c.moveTo(74, 94);
      c.quadraticCurveTo(88, 70, 102, 94); c.fill(); age(c, r, 0, 0, w, h, 0.6); c.restore();
    }
    {
      const [w, h] = box(c, 'fire'); wood(c, r, 0, 0, w, h, '#4a3423'); const cols = ['#4f8f46', '#5a86b0', '#e0c23a', '#d9822b', '#b93025'];
      cols.forEach((k, i) => {
        c.fillStyle = k; c.beginPath(); c.moveTo(64, 72); c.arc(64, 72, 46, Math.PI + (i * Math.PI) / 5, Math.PI + ((i + 1) * Math.PI) / 5); c.fill();
      });
      c.fillStyle = '#4a3423'; c.beginPath(); c.arc(64, 72, 17, Math.PI, 0); c.fill(); text(c, 'FIRE DANGER TODAY', 64, 14, 10.5, '#ece0c4');
      text(c, 'MODERATE. SEE MOOSE.', 64, 86, 8.5, '#ece0c4'); c.strokeStyle = '#f4efe2'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(64, 72); c.lineTo(64 - 13, 72 - 38);
      c.stroke(); age(c, r, 0, 0, w, h, 0.4); c.restore();
    }
    {
      const [w, h] = box(c, 'bridge'); c.fillStyle = '#ded9cb'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1815'; c.lineWidth = 3; c.strokeRect(5, 5, w - 10, h - 10);
      text(c, 'TWO-PLANK BRIDGE', 64, 22, 11, '#1a1815'); text(c, 'MAX 5 t', 64, 47, 25, '#1a1815');
      text(c, 'or 10 moose', 64, 76, 14, '#8c2c1c', { font: '"Comic Sans MS", "Segoe Print", cursive', wob: 1, r }); age(c, r, 0, 0, w, h); hole(c, 108, 60, 3.6);
      c.restore();
    }
    {
      const [w, h] = box(c, 'board'); wood(c, r, 0, 0, w, h, '#8a7350'); // cork, map, notices
      c.fillStyle = '#e6dec5'; c.fillRect(10, 10, 118, 128); c.fillStyle = '#b9cf9a'; c.fillRect(15, 15, 108, 100); c.fillStyle = '#7fb0cc'; c.beginPath();
      c.ellipse(70, 56, 29, 17, 0.2, 0, 7); c.fill(); c.strokeStyle = '#7fb0cc'; c.lineWidth = 3; c.beginPath(); c.moveTo(108, 15); c.quadraticCurveTo(100, 36, 92, 46);
      c.moveTo(48, 66); c.quadraticCurveTo(38, 88, 30, 115); c.stroke(); c.strokeStyle = '#a8804c'; c.lineWidth = 2; c.beginPath(); c.moveTo(123, 60);
      c.quadraticCurveTo(108, 60, 96, 82); c.quadraticCurveTo(80, 100, 60, 96); c.quadraticCurveTo(36, 90, 15, 98); c.stroke(); c.setLineDash([3, 3]);
      c.strokeStyle = '#8a3b22'; c.lineWidth = 1.2; c.beginPath(); c.arc(70, 56, 36, 0.4, 5.2); c.stroke(); c.setLineDash([]); c.fillStyle = '#c62d1f'; c.beginPath();
      c.arc(76, 99, 3.4, 0, 7); c.fill(); text(c, 'YOU ARE HERE', 82, 108, 6, '#c62d1f'); text(c, 'SO IS HE', 40, 40, 6, '#5a2010');
      text(c, 'WHISPERING PINES', 69, 124, 8.5, '#33402a'); text(c, 'trail map (not to scale, nor is the moose)', 69, 133, 4.6, '#33402a', { weight: 'normal' });
      const note = (x, y, W, Hh, col, rot, fn) => {
        c.save(); c.translate(x, y); c.rotate(rot); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 3; c.shadowOffsetY = 1.5; c.fillStyle = col; c.fillRect(0, 0, W, Hh);
        c.shadowColor = 'transparent'; fn(); c.fillStyle = '#b8281c'; c.beginPath(); c.arc(W / 2, 4, 2.2, 0, 7); c.fill(); c.restore();
      };
      note(140, 12, 52, 70, '#f3efe3', -0.04, () => {
        text(c, 'DO NOT', 26, 15, 9, '#1c1c1c'); text(c, 'FEED THE', 26, 25, 9, '#1c1c1c'); text(c, 'MOOSE', 26, 36, 11, '#1c1c1c'); c.save(); c.translate(9, 42);
        c.scale(0.17, 0.15); c.fillStyle = '#222'; mooseShape(c); c.restore(); c.strokeStyle = '#c62d1f'; c.lineWidth = 2; c.beginPath(); c.arc(26, 55, 12, 0, 7);
        c.moveTo(17, 47); c.lineTo(35, 63); c.stroke();
      });
      note(199, 16, 48, 56, '#f5e07a', 0.05, () => {
        text(c, 'or make eye', 24, 18, 7, '#222'); text(c, 'contact with', 24, 27, 7, '#222'); text(c, 'the moose', 24, 36, 7, '#222');
        text(c, '- mgmt', 28, 48, 6, '#222', { weight: 'normal' });
      });
      note(142, 92, 46, 60, '#f7f5ef', 0.03, () => {
        text(c, 'MISSING', 23, 12, 8.5, '#1c1c1c'); c.fillStyle = '#bdb7a8'; c.fillRect(8, 18, 30, 24); c.fillStyle = '#3d6fb5'; c.fillRect(14, 27, 18, 11);
        c.fillStyle = '#e8e8e4'; c.fillRect(14, 24, 18, 4); text(c, 'one cooler', 23, 48, 6, '#1c1c1c', { weight: 'normal' });
        text(c, 'answers to Kevin', 23, 55, 5, '#1c1c1c', { weight: 'normal' });
      });
      note(198, 84, 50, 40, '#cfe0c2', -0.05, () => {
        text(c, 'QUIET HOURS', 25, 13, 6.5, '#223'); text(c, '10 pm - 6 am', 25, 22, 6.5, '#223', { weight: 'normal' });
        text(c, 'the moose knows', 25, 31, 5.4, '#223', { weight: 'normal' });
      });
      note(200, 132, 44, 48, '#f3d9c6', 0.02, () => {
        text(c, 'THREE STARS', 22, 14, 5.8, '#331'); text(c, '\u2605\u2605\u2605\u2606\u2606', 22, 25, 9, '#a3461c');
        text(c, 'guest reviews inside', 22, 37, 4, '#331', { weight: 'normal' });
      });
      note(20, 146, 108, 36, '#e9e2cd', 0.0, () => {
        text(c, 'Campers launched this season:', 54, 13, 6.4, '#2a2a22', { weight: 'normal' }); c.strokeStyle = '#2a2a22'; c.lineWidth = 1.4;
        for (let g = 0; g < 4; g++) {
          for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(18 + g * 20 + i * 3.4, 20); c.lineTo(18 + g * 20 + i * 3.4 + 1, 31); c.stroke(); } c.beginPath();
          c.moveTo(15 + g * 20, 30); c.lineTo(32 + g * 20, 21); c.stroke();
        }
      });
      c.restore();
    }
    {
      const [w, h] = box(c, 'camp'); wood(c, r, 0, 0, w, h, '#59391f'); c.strokeStyle = 'rgba(236,220,180,.7)'; c.lineWidth = 2.5; c.strokeRect(6, 6, w - 12, h - 12);
      text(c, 'WHISPERING PINES', w / 2, 35, 23, '#efe2bd', { font: 'Georgia, serif' }); text(c, 'CAMPGROUND', w / 2, 62, 17, '#efe2bd', { font: 'Georgia, serif' });
      text(c, 'est. before the moose', w / 2, 80, 9, '#d9c89a', { font: 'Georgia, serif', weight: 'italic' }); c.restore();
    }
    {
      const [w, h] = box(c, 'closed'); c.fillStyle = '#e4dfd0'; c.fillRect(0, 0, w, h); text(c, 'CLOSED', w / 2, 24, 27, '#a52a1c');
      text(c, 'for the season', w / 2, 46, 12, '#2a2622'); text(c, 'nothing in here is edible', w / 2, 64, 9, '#2a2622', { weight: 'normal' });
      age(c, r, 0, 0, w, h, 0.8); c.restore();
    }
    {
      const [w, h] = box(c, 'loon'); c.fillStyle = '#e8e4d6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#214a72'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8);
      text(c, 'NO LIFEGUARD', 48, 25, 10, '#214a72'); text(c, 'ON DUTY', 48, 38, 10, '#214a72');
      text(c, 'one loon', 48, 58, 11, '#2a2622', { font: '"Comic Sans MS", cursive', weight: 'normal' }); age(c, r, 0, 0, w, h, 0.5); c.restore();
    }
    {
      const [w, h] = box(c, 'lookout'); c.fillStyle = '#5b5145'; c.fillRect(0, 0, w, h); c.strokeStyle = '#b9ab90'; c.lineWidth = 2; c.strokeRect(5, 5, w - 10, h - 10);
      text(c, 'WIDOWMAKER LOOKOUT', w / 2, 21, 15, '#d8ccb0', { font: 'Georgia, serif' });
      text(c, 'Named for Stan Widowmaker (1881-1954), who died in bed.', w / 2, 37, 7.6, '#d8ccb0', { weight: 'normal', font: 'Georgia, serif' });
      text(c, 'On a clear day you can see your truck.', w / 2, 49, 7.6, '#d8ccb0', { weight: 'normal', font: 'Georgia, serif' }); c.restore();
    }
    {
      const [w, h] = box(c, 'gary'); wood(c, r, 0, 0, w, h, '#7a5531'); text(c, 'GARY', w / 2, 27, 29, '#2a190b', { font: 'Georgia, serif', wob: 0.8, r });
      text(c, '& Linda', w / 2, 56, 17, '#2a190b', { font: 'Georgia, serif', wob: 0.5, r }); c.restore();
    }
    {
      const [w, h] = box(c, 'arrows'); wood(c, r, 0, 0, w, h, '#74563a'); text(c, 'LAKE  \u2191', 64, 17, 14, '#f0e6c8');
      text(c, '\u2190  SAWMILL', 64, 40, 13, '#f0e6c8'); text(c, 'HOSPITAL  \u2192', 64, 63, 13, '#f0e6c8'); c.restore();
    }
    {
      const [w, h] = box(c, 'pay'); c.fillStyle = '#2d5a3b'; c.fillRect(0, 0, w, h); text(c, 'HONESTY BOX', w / 2, 16, 14, '#efe9d6'); age(c, r, 0, 0, w, h, 0.4);
      c.restore();
    }
  },
  signB(c, r) {
    {
      const [w, h] = box(c, 'paper'); c.fillStyle = '#d8d3c4'; c.fillRect(0, 0, w, h);
      text(c, 'The Loon Lake Gazette', w / 2, 20, 18, '#1d1b18', { font: 'Georgia, "Times New Roman", serif' }); c.fillStyle = '#1d1b18'; c.fillRect(8, 33, w - 16, 1.4);
      text(c, 'late autumn edition        one dollar', w / 2, 40, 6.4, '#1d1b18', { weight: 'normal' }); c.fillRect(8, 46, w - 16, 0.8);
      text(c, 'MOOSE FINE.', w / 2, 66, 29, '#1d1b18', { font: 'Georgia, serif' }); text(c, 'HUNTER LESS SO.', w / 2, 92, 21, '#1d1b18', { font: 'Georgia, serif' });
      const g = c.createLinearGradient(0, 108, 0, 196); g.addColorStop(0, '#b4afa2'); g.addColorStop(0.6, '#7d796e'); g.addColorStop(1, '#56524a'); c.fillStyle = g;
      c.fillRect(10, 108, 124, 88); c.save(); c.translate(24, 118); c.scale(0.46, 0.42); c.fillStyle = '#23211d'; mooseShape(c); c.restore(); c.fillStyle = '#6b675d';
      for (const [x, W, y0, n] of [[142, 72, 110, 14], [10, 64, 208, 17], [80, 64, 208, 17], [150, 64, 208, 17]]) for (let i = 0; i < n; i++)
        c.fillRect(x, y0 + i * 6.2, W * (i % 7 === 6 ? 0.55 : r.range(0.94, 1)), 2.1);
      age(c, r, 0, 0, w, h, 0.4); c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); c.restore();
    }
    const plate = (n, s, bg, fg) => {
      const [w, h] = box(c, n); c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 2; c.strokeRect(3, 3, w - 6, h - 6);
      text(c, s, w / 2, 36, 33, fg, { max: 112 }); text(c, 'land of many moose', w / 2, 11, 7.5, fg); speckle(c, r, 0, 30, w, 34, 70, '#6b5334', 0.5, 2.6); c.restore();
    };
    plate('plateA', 'GRY 412', '#e3e2dc', '#1e3a6b'); plate('plateB', '2BR 044', '#dfe3da', '#295a35'); plate('plateC', 'DLE 300', '#e3e2dc', '#7a2320');
    {
      const [w, h] = box(c, 'potty'); c.fillStyle = '#e8ecef'; c.fillRect(0, 0, w, h); c.fillStyle = '#17406f';
      for (const [x, d] of [[30, 0], [66, 1]]) {
        c.beginPath(); c.arc(x, 15, 6, 0, 7); c.fill(); c.beginPath();
        if (d) { c.moveTo(x - 5, 23); c.lineTo(x + 5, 23); c.lineTo(x + 12, 45); c.lineTo(x - 12, 45); } else c.rect(x - 8, 23, 16, 20); c.fill();
        c.fillRect(x - 6, 43, 5, 15); c.fillRect(x + 1, 43, 5, 15);
      }
      c.fillRect(47, 8, 2, 50); c.restore();
    }
    {
      box(c, 'latch'); c.fillStyle = '#c9ced2'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#b3241c'; c.fillRect(8, 22, 48, 20);
      text(c, 'OCCUPIED', 32, 32, 9, '#fff', { max: 44 }); c.restore();
    }
    {
      const [w] = box(c, 'target'); c.fillStyle = '#e9e4d4'; c.fillRect(0, 0, w, w);
      for (let i = 5; i > 0; i--) { c.fillStyle = i % 2 ? '#c4372a' : '#efeadb'; c.globalAlpha = 0.85; c.beginPath(); c.arc(80, 80, i * 14, 0, 7); c.fill(); }
      c.globalAlpha = 1; c.save(); c.translate(26, 30); c.scale(0.56, 0.56); c.fillStyle = '#1b1712'; mooseShape(c); c.restore(); age(c, r, 0, 0, w, w, 0.5);
      c.fillStyle = '#17130f';
      for (let i = 0; i < 34; i++) {
        const a = r.range(0, 6.283), d = r.range(62, 104); c.beginPath(); c.arc(80 + Math.cos(a) * d, 80 + Math.sin(a) * d, r.range(1.6, 2.6), 0, 7); c.fill();
      }
      c.restore();
    }
    {
      const [w, h] = box(c, 'bear'); c.fillStyle = '#e6c22e'; c.fillRect(0, 0, w, h); c.fillStyle = '#171512'; c.beginPath(); c.arc(48, 40, 21, 0, 7);
      c.arc(30, 24, 8, 0, 7); c.arc(66, 24, 8, 0, 7); c.fill(); c.fillStyle = '#e6c22e'; c.beginPath(); c.ellipse(48, 47, 9, 7, 0, 0, 7); c.fill(); c.beginPath();
      c.arc(40, 36, 2.4, 0, 7); c.arc(56, 36, 2.4, 0, 7); c.fill(); c.fillStyle = '#171512'; c.beginPath(); c.ellipse(48, 44, 4, 2.6, 0, 0, 7); c.fill();
      text(c, 'BEAR PROOF', 48, 74, 12, '#171512'); text(c, 'moose untested', 48, 87, 8, '#171512', { weight: 'normal' }); c.restore();
    }
    {
      const [w, h] = box(c, 'can'); c.fillStyle = '#c8ccd0'; c.fillRect(0, 0, w, h); c.fillStyle = '#a32a22'; c.fillRect(0, 14, w, 52);
      text(c, 'BEER', 32, 40, 21, '#f1e7c9', { font: 'Georgia, serif' }); text(c, 'BEER', 96, 40, 21, '#f1e7c9', { font: 'Georgia, serif' }); c.fillStyle = '#e4c36a';
      c.fillRect(0, 11, w, 3); c.fillRect(0, 66, w, 3); c.restore();
    }
    {
      const [w, h] = box(c, 'topo'); c.fillStyle = '#dfe3c6'; c.fillRect(0, 0, w, h); c.fillStyle = '#9ec3d6'; c.beginPath(); c.ellipse(96, 100, 44, 27, 0.25, 0, 7);
      c.fill(); c.strokeStyle = 'rgba(140,84,40,.65)';
      for (let i = 0; i < 15; i++) {
        c.lineWidth = i % 5 ? 0.6 : 1.4;
        for (const [X, Y] of [[40, 34], [150, 150], [158, 38]]) {
          c.beginPath();
          for (let a = 0; a <= 6.4; a += 0.25) {
            const R = 6 + i * 6.4 + 5 * Math.sin(a * 3 + X) + 3 * Math.sin(a * 5 + i * 0.2); c.lineTo(X + Math.cos(a) * R, Y + Math.sin(a) * R * 0.8);
          }
          c.stroke();
        }
      }
      c.strokeStyle = 'rgba(40,60,90,.3)'; c.lineWidth = 0.6;
      for (let i = 0; i < 192; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 192); c.moveTo(0, i); c.lineTo(192, i); c.stroke(); } c.strokeStyle = '#c0281c';
      c.lineWidth = 2.4;
      for (const [X, Y] of [[62, 62], [128, 56], [120, 142], [50, 128], [84, 40]]) {
        c.beginPath(); c.moveTo(X - 5, Y - 5); c.lineTo(X + 5, Y + 5); c.moveTo(X + 5, Y - 5); c.lineTo(X - 5, Y + 5); c.stroke();
      }
      text(c, 'HE WAS HERE', 70, 74, 9, '#c0281c'); text(c, 'and here', 150, 68, 9, '#c0281c'); text(c, 'HOW', 124, 128, 11, '#c0281c'); c.restore();
    }
    {
      const [w, h] = box(c, 'quilt'); const P = ['#8c3b30', '#d9c9a3', '#3f5a6b', '#6f7a48', '#c08a3e', '#e6ddc6'];
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
        const s = 24, a = P[(x + y * 2) % 6], b = P[(x * 3 + y + 3) % 6]; c.fillStyle = a; c.fillRect(x * s, y * s, s, s); c.fillStyle = b; c.beginPath();
        c.moveTo(x * s, y * s); c.lineTo(x * s + s, y * s); c.lineTo(x * s, y * s + s); c.fill(); c.strokeStyle = 'rgba(255,255,255,.18)'; c.setLineDash([2, 2]);
        c.strokeRect(x * s + 2, y * s + 2, s - 4, s - 4); c.setLineDash([]);
      }
      c.restore();
    }
    {
      const [w, h] = box(c, 'books'); let x = 0; const P = ['#6b2a22', '#28465c', '#3e5638', '#8a6a34', '#4a3a52', '#a89a78', '#2b2b2b', '#7a4a2a', '#b0432e', '#365a5a'];
      let y = 0;
      for (let row = 0; row < 2; row++) {
        x = 0;
        while (x < w) {
          const W = r.range(6, 15); c.fillStyle = r.pick(P); c.fillRect(x, y, W, 72); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, y, 1, 72);
          c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x + 1.5, y, 1.4, 72); c.fillStyle = 'rgba(232,208,140,.75)';
          c.fillRect(x + 2.5, y + r.range(8, 16), W - 5, 1.6); c.fillRect(x + 2.5, y + r.range(50, 60), W - 5, 1.6);
          if (W > 9) {
            c.save(); c.translate(x + W / 2, y + 36); c.rotate(Math.PI / 2);
            text(c, r.pick(['MOOSE', 'ELK', 'BASS', 'TAX LAW', 'KNOTS', 'ANTLERS', 'GOLF', 'SORRY', 'MOOSE 2', 'STAIRS']), 0, 0, 6.5, 'rgba(236,216,160,.9)');
            c.restore();
          }
          x += W;
        }
        y += 72;
      }
      c.restore();
    }
    {
      const [w, h] = box(c, 'eggs'); c.fillStyle = '#e6dcc0'; c.fillRect(0, 0, w, h); const o = { font: '"Comic Sans MS", "Segoe Print", cursive', wob: 1.4, r };
      text(c, 'SLOW CHILDREN', w / 2, 22, 13, '#7a2a1e', o); text(c, 'FAST MOOSE', w / 2, 49, 17, '#1f2a1c', o); age(c, r, 0, 0, w, h, 0.7); c.restore();
    }
    {
      box(c, 'cards'); c.fillStyle = '#7d2b26'; c.fillRect(0, 0, 80, 72);
      for (const [x, s, k] of [[4, 'Q\u2665', '#b0221c'], [42, '7\u2660', '#161616']]) {
        c.fillStyle = '#efece2'; c.fillRect(x, 5, 34, 62); text(c, s, x + 17, 36, 17, k);
      }
      c.restore();
    }
    {
      box(c, 'face'); c.fillStyle = '#ece6d4'; c.fillRect(0, 0, 80, 72); c.strokeStyle = '#1e1b17'; c.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.283; c.beginPath(); c.moveTo(40 + Math.sin(a) * 27, 36 - Math.cos(a) * 27); c.lineTo(40 + Math.sin(a) * 32, 36 - Math.cos(a) * 32);
        c.stroke();
      }
      c.lineWidth = 3; c.beginPath(); c.moveTo(40, 36); c.lineTo(26, 25); c.stroke(); c.lineWidth = 2; c.beginPath(); c.moveTo(40, 36); c.lineTo(55, 18); c.stroke();
      c.restore();
    }
  },
  signC(c, r) {
    {
      const [w, h] = box(c, 'doris'); // house paint, a wide brush, and confidence
      const brush = (x, y, L, a, col, wd) => {
        c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = col; c.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          c.globalAlpha = r.range(0.12, 0.4); c.lineWidth = wd / 7; const o = (i / 8 - 0.5) * wd; c.beginPath(); c.moveTo(-L / 2 + r.range(-6, 6), o);
          c.quadraticCurveTo(0, o + r.range(-4, 4), L / 2 + r.range(-8, 8), o); c.stroke();
        }
        c.restore();
      };
      c.fillStyle = '#6b4427'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const y = r.next() * h, top = y / h;
        brush(r.next() * w, y, r.range(30, 80), r.range(-0.4, 0.4) + (top > 0.62 ? 1.5 : 0),
          r.pick(top < 0.35 ? ['#7d5232', '#8a5d3a', '#63401f'] : top > 0.62 ? ['#4b2f1b', '#5a3a22', '#3d2614'] : ['#6e4628', '#5b3a20', '#835736']), r.range(8, 16));
      }
      c.fillStyle = 'rgba(214,190,150,.5)'; c.beginPath(); c.ellipse(250, 226, 128, 17, 0.02, 0, 7); c.fill();
      for (let i = 0; i < 40; i++) brush(140 + r.next() * 220, 218 + r.next() * 18, 40, r.range(-0.1, 0.1), '#d3bb93', 8);
      // face: one eye looks at you, the other at the lake; lipstick; hopeful lashes
      const eye = (x, y, s, dx, dy) => {
        c.fillStyle = '#f3efe4'; c.beginPath(); c.ellipse(x, y, s * 1.15, s * 0.9, 0, 0, 7); c.fill(); c.strokeStyle = '#1b130c'; c.lineWidth = 2.6; c.stroke();
        c.fillStyle = '#1b130c'; c.beginPath(); c.arc(x + dx, y + dy, s * 0.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath();
        c.arc(x + dx - 2, y + dy - 2, s * 0.16, 0, 7); c.fill(); c.lineWidth = 2.4;
        for (let i = -2; i < 3; i++) { c.beginPath(); c.moveTo(x + i * s * 0.36, y - s * 0.8); c.lineTo(x + i * s * 0.62, y - s * 1.6); c.stroke(); }
      };
      eye(66, 92, 11, 3, 1); eye(92, 88, 9, -3.5, -2); c.fillStyle = '#c4433f'; c.beginPath(); c.ellipse(40, 142, 25, 8, 0.12, 0, 7); c.fill(); c.strokeStyle = '#6b1c1c';
      c.lineWidth = 2.4; c.beginPath(); c.moveTo(16, 139); c.quadraticCurveTo(40, 146, 66, 144); c.stroke(); c.fillStyle = '#e59a96'; c.globalAlpha = 0.6; c.beginPath();
      c.arc(88, 118, 11, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = '#17110b'; c.beginPath(); c.ellipse(20, 116, 5, 8, 0.4, 0, 7); c.fill();
      text(c, 'DORIS', 330, 168, 20, 'rgba(240,226,196,.85)', { font: '"Comic Sans MS", cursive', wob: 1.5, r }); speckle(c, r, 0, 0, w, h, 160, '#c9a878', 0.6, 2.2);
      for (let i = 0; i < 6; i++) hole(c, r.range(150, 420), r.range(90, 220), 3.2); c.restore();
    }
    {
      const [w, h] = box(c, 'tv'); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9cc4e6'); g.addColorStop(0.55, '#dfe9ea');
      g.addColorStop(0.56, '#4f7a3c'); g.addColorStop(1, '#2f5426'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.save(); c.translate(18, 22); c.scale(0.46, 0.46);
      c.fillStyle = '#2a1c12'; mooseShape(c); c.restore(); c.fillStyle = '#b3241c'; c.fillRect(0, 92, w, 13); text(c, 'LIVE: STILL OUT THERE', w / 2, 99, 8, '#fff');
      c.restore();
    }
    {
      const [w, h] = box(c, 'photo'); c.fillStyle = '#b9c7cd'; c.fillRect(0, 0, w, h); c.fillStyle = '#5f7a58'; c.fillRect(0, 70, w, 42);
      for (const [x, y, s, k, hc] of [[40, 58, 1, '#a8472f', '#5a3a1e'], [66, 56, 0.95, '#2f5a7a', '#b9a06a'], [90, 72, 0.66, '#c9a23a', '#7a4a22'],
        [18, 74, 0.6, '#5a7a4a', '#3a2616']]) {
        c.fillStyle = k; c.beginPath(); c.ellipse(x, y + 26 * s, 15 * s, 24 * s, 0, 0, 7); c.fill(); c.fillStyle = '#d9a684'; c.beginPath();
        c.arc(x, y - 6 * s, 9 * s, 0, 7); c.fill(); c.fillStyle = hc; c.beginPath(); c.arc(x, y - 9 * s, 9.6 * s, Math.PI, 0); c.fill();
      }
      c.restore();
    }
    {
      const [w, h] = box(c, 'rug'); c.fillStyle = '#6a2a24'; c.fillRect(0, 0, w, h);
      const band = (i, k, W) => { c.strokeStyle = k; c.lineWidth = W; c.strokeRect(i, i, w - 2 * i, h - 2 * i); }; band(4, '#1f2430', 6); band(10, '#c9b382', 3);
      band(17, '#2f4a56', 9); band(24, '#c9b382', 2); c.fillStyle = '#c9b382';
      for (let x = 14; x < w - 8; x += 12) for (const y of [17, h - 17]) {
        c.beginPath(); c.moveTo(x, y - 3.4); c.lineTo(x + 4, y); c.lineTo(x, y + 3.4); c.lineTo(x - 4, y); c.fill();
      }
      for (let i = 0; i < 3; i++) {
        const X = 60 + i * 68, Y = h / 2;
        for (const [s, k] of [[28, '#c9b382'], [22, '#2f4a56'], [15, '#b5652f'], [8, '#e0cf9f']]) {
          c.fillStyle = k; c.beginPath(); c.moveTo(X - s, Y); c.lineTo(X, Y - s * 0.9); c.lineTo(X + s, Y); c.lineTo(X, Y + s * 0.9); c.fill();
        }
      }
      c.globalAlpha = 0.16; for (let y = 0; y < h; y += 1.5) { c.fillStyle = r.chance(0.5) ? '#000' : '#fff'; c.fillRect(0, y, w, 0.7); } c.globalAlpha = 1; c.restore();
    }
    {
      const [w, h] = box(c, 'trap'); wood(c, r, 0, 0, w, h, '#c4ab77'); text(c, 'NOT', w / 2, 21, 27, '#211a13', { wob: 1.8, r });
      text(c, 'A TRAP', w / 2, 48, 29, '#211a13', { wob: 1.8, r }); text(c, 'free apple', w / 2, 75, 16, '#2a1c12', { weight: 'normal', wob: 1, r }); c.restore();
    } // painted where Doris has no belly
  },
  cut(c, r) {
    {
      const [w, h] = box(c, 'net'); c.strokeStyle = '#1c1c1c'; c.lineWidth = 3.2;
      for (let i = 0; i <= 8; i++) {
        const q = i * 32; c.beginPath(); c.moveTo(q, 0); c.lineTo(q, h); c.moveTo(0, q); c.lineTo(w, q); c.stroke(); c.fillStyle = '#2a2a2a';
        for (let j = 0; j <= 8; j++) { c.beginPath(); c.arc(q, j * 32, 3, 0, 7); c.fill(); }
      }
      c.restore();
    }
    const sprig = (n, col, fn) => { const [w, h] = box(c, n); fn(w, h, col); c.restore(); };
    sprig('sprig', ['#2f4a26', '#3c5a2c', '#28401f'], (w, h, P) => {
      c.lineCap = 'round';
      const branch = (x, y, a, L, d) => {
        const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L; c.strokeStyle = '#4a3320'; c.lineWidth = 2.4 - d * 0.6; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey);
        c.stroke();
        for (let i = 0; i < L / 1.5; i++) {
          const t = i / (L / 1.5), px = x + (ex - x) * t, py = y + (ey - y) * t;
          for (const s of [-1, 1]) {
            const na = a + s * r.range(0.6, 1.1), nl = r.range(8, 13) * (1 - t * 0.35); c.strokeStyle = r.pick(P); c.lineWidth = 1.7; c.beginPath(); c.moveTo(px, py);
            c.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); c.stroke();
          }
        }
        if (d < 1) for (const t of [0.3, 0.5, 0.7]) for (const s of [-1, 1]) branch(x + (ex - x) * t, y + (ey - y) * t, a + s * 0.75, L * (0.62 - t * 0.35), d + 1);
      };
      branch(6, h / 2, 0, w - 18, 0);
    });
    sprig('leaves', ['#5b6a34', '#6f7a3e', '#495a2c', '#84803f'], (w, h, P) => {
      for (let i = 0; i < 46; i++) {
        const x = r.range(14, w - 14), y = r.range(14, h - 14), a = r.range(0, 6.283), s = r.range(8, 15); c.save(); c.translate(x, y); c.rotate(a);
        c.fillStyle = r.pick(P); c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.62, s, 0); c.quadraticCurveTo(0, s * 0.62, -s, 0); c.fill();
        c.strokeStyle = 'rgba(30,30,10,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.stroke(); c.restore();
      }
    });
    {
      box(c, 'antlers'); c.fillStyle = '#ece8dc'; c.save(); c.translate(32, 60);
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1); c.beginPath(); c.moveTo(1, 0); c.bezierCurveTo(5, -10, 14, -14, 18, -22); c.lineTo(11, -30); c.lineTo(17, -29); c.lineTo(15, -42);
        c.lineTo(21, -33); c.lineTo(24, -47); c.lineTo(27, -32); c.lineTo(31, -40); c.bezierCurveTo(30, -24, 22, -8, 6, 0); c.fill(); c.restore();
      }
      c.restore(); c.restore();
    }
    {
      box(c, 'fish'); c.strokeStyle = c.fillStyle = '#ece8dc'; c.lineWidth = 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(16, 32); c.lineTo(50, 32);
      c.moveTo(24, 22); c.lineTo(24, 42); c.moveTo(32, 20); c.lineTo(32, 44); c.moveTo(40, 24); c.lineTo(40, 40); c.stroke(); c.beginPath(); c.moveTo(4, 32);
      c.lineTo(18, 22); c.lineTo(18, 42); c.fill(); c.beginPath(); c.moveTo(48, 32); c.lineTo(61, 20); c.lineTo(57, 32); c.lineTo(61, 44); c.fill(); c.restore();
    }
    {
      box(c, 'family'); c.strokeStyle = c.fillStyle = '#ece8dc'; c.lineWidth = 3; c.lineCap = 'round';
      for (const [x, s, flip] of [[16, 1, 0], [40, 0.9, 0], [60, 0.62, 0], [78, 0.5, 1]]) {
        const y = 58, b = y - 14 * s; c.save(); if (flip) { c.translate(x, 34); c.rotate(2.3); c.translate(-x, -46); } c.beginPath(); c.arc(x, b - 20 * s, 6 * s, 0, 7);
        c.fill(); c.beginPath(); c.moveTo(x, b - 14 * s); c.lineTo(x, b); c.lineTo(x - 5 * s, y); c.moveTo(x, b); c.lineTo(x + 5 * s, y); c.moveTo(x - 8 * s, b - 8 * s);
        c.lineTo(x + 8 * s, b - 8 * s); c.stroke(); c.restore();
      }
      c.save(); c.translate(88, 22); c.scale(0.2, 0.21); mooseShape(c); c.restore(); c.restore();
    }
    {
      box(c, 'pine'); c.fillStyle = '#ece8dc'; c.beginPath();
      for (const [x, y] of [[32, 3], [45, 24], [38, 23], [51, 41], [42, 40], [58, 56], [35, 54], [35, 62], [29, 62], [29, 54], [6, 56], [22, 40], [13, 41], [26, 23],
        [19, 24]]) c.lineTo(x, y);
      c.fill(); c.restore();
    }
    {
      box(c, 'paw'); c.fillStyle = '#ece8dc'; c.beginPath(); c.ellipse(32, 42, 14, 11, 0, 0, 7); c.fill();
      for (const [x, y] of [[13, 27], [25, 16], [39, 16], [51, 27]]) { c.beginPath(); c.ellipse(x, y, 6, 8, 0, 0, 7); c.fill(); } c.restore();
    }
    {
      const [w, h] = box(c, 'camo'); const P = ['#5b6338', '#6f6a40', '#3f4a28', '#7d7146', '#4d4a2c']; c.strokeStyle = '#33381f'; c.lineWidth = 2;
      for (let i = 0; i <= w; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
      for (let i = 0; i < 330; i++) {
        const x = r.next() * w, y = r.next() * h, s = r.range(9, 21); c.fillStyle = r.pick(P);
        for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
          c.save(); c.translate(x + ox, y + oy); c.rotate(i); c.beginPath(); c.moveTo(-s, -s * 0.3); c.bezierCurveTo(-s * 0.3, -s * 0.8, s * 0.2, s * 0.4, s, -s * 0.2);
          c.bezierCurveTo(s * 0.5, s * 0.6, -s * 0.4, s * 0.1, -s, -s * 0.3); c.fill(); c.restore();
        }
      }
      c.restore();
    }
    {
      const [w, h] = box(c, 'fringe'); c.lineCap = 'round';
      for (let x = 1; x < w; x += 3.1) {
        c.strokeStyle = r.pick(['#b8a47c', '#cbb88e', '#9c8a66']); c.lineWidth = 2.2; c.beginPath(); c.moveTo(x, 0);
        c.quadraticCurveTo(x + r.range(-3, 3), h / 2, x + r.range(-5, 5), h * r.range(0.72, 0.98)); c.stroke();
      }
      c.restore();
    }
    {
      box(c, 'feather'); c.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const a = 32 + (i - 4.5) * 2.4, b = 32 + (i - 4.5) * 5.6 + r.range(-4, 4), top = r.range(3, 24), curl = r.range(-11, 11), v = r.range(125, 215);
        for (let s = 0; s < 14; s++) {
          const q = [s, s + 1].map((n) => {
            const t = n / 14; return [a + (b - a) * t + curl * t * Math.sin(t * 5 + i), 63 + (top - 63) * t];
          }), k = v * (0.62 + 0.03 * s) | 0;
          c.strokeStyle = `rgb(${k},${k - 4},${k - 10})`; c.lineWidth = 4.8 - 0.2 * s; c.beginPath(); c.moveTo(...q[0]); c.lineTo(...q[1]); c.stroke();
        }
      }
      c.restore();
    } // a wisp of ostrich: ten loose barbs that curl at the tips; anything with an outline turns into a leaf
    {
      box(c, 'web'); c.strokeStyle = '#d8dad6'; c.lineWidth = 1.3;
      for (let a = 0; a < 7; a++) { const t = (a / 6) * 1.571; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(t) * 62, Math.sin(t) * 62); c.stroke(); }
      for (let q = 10; q < 60; q += 9) {
        c.beginPath(); for (let a = 0; a < 7; a++) { const t = (a / 6) * 1.571; c.lineTo(Math.cos(t) * q, Math.sin(t) * q); } c.stroke();
      }
      c.restore();
    }
    for (const [n, P] of [['needles', ['#33502a', '#3f6030', '#2a4422']], ['fern', ['#5a7a34', '#6b8a3c', '#486828']]]) {
      const [w, h] = box(c, n); c.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const x0 = w / 2 + (k - 3) * 9, y0 = h - 3, x1 = w / 2 + (k - 3) * 19, y1 = r.range(8, 52) + Math.abs(k - 3) * 12;
        c.strokeStyle = n === 'fern' ? P[2] : '#4a3522'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0, (y0 + y1) / 2, x1, y1); c.stroke();
        for (let t = 0.12; t < 1; t += 0.035) {
          const q = 1 - t, x = q * q * x0 + 2 * q * t * x0 + t * t * x1, y = q * q * y0 + q * t * (y0 + y1) + t * t * y1, L = 15 * (1.05 - t);
          for (const s of [-1, 1]) {
            c.strokeStyle = r.pick(P); c.lineWidth = n === 'fern' ? 3 : 1.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * L, y - L * 0.55); c.stroke();
          }
        }
      }
      c.restore();
    }
  },
};
/** Paint one layer at S x S. Row 0 is the top. */
export function drawSigns(name, S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true }); c.scale(S / 512, S / 512);
  const cut = name === 'cut'; if (!cut) { c.fillStyle = '#777'; c.fillRect(0, 0, 512, 512); } PAGE[name](c, new RNG(name));
  const d = c.getImageData(0, 0, S, S).data; if (!cut) { for (let i = 3; i < d.length; i += 4) d[i] = 128; return d; }
  // spread colour under the transparent parts, or mipmaps go dark around every leaf
  const Q = S >> 3, sm = document.createElement('canvas'); sm.width = sm.height = Q; const sc = sm.getContext('2d', { willReadFrequently: true });
  sc.drawImage(cv, 0, 0, Q, Q); const e = sc.getImageData(0, 0, Q, Q).data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 250) {
    const x = (i / 4) % S, y = Math.floor(i / 4 / S), k = ((y >> 3) * Q + (x >> 3)) * 4, a = d[i + 3] / 255, on = e[k + 3] > 8;
    for (let q = 0; q < 3; q++) d[i + q] = d[i + q] * a + (on ? e[k + q] : 90) * (1 - a);
  }
  return d;
}
