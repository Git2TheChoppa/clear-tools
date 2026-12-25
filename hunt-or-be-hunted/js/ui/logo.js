// The lettering. HUNT and HUNTED share one width, "or be" sits between two routed lines. Same lockup on the sign, the slam and the postcard.
const NS = 'http://www.w3.org/2000/svg';
export const SIGN = '"National Park","Overpass","Avenir Next","Segoe UI",system-ui,sans-serif';
export const SERIF = 'Newsreader,"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif';
/** What the game is called wherever it is written out. */
export const GAME = 'Hunt or be Hunted';
/** height / width of the lockup */
export const RATIO = 0.632;
/** [text, size, x, baseline, advance] in a 600-wide box, measured from the sign face so no letter is stretched when it loads. */
const ROWS = [['HUNT', 224.8, -18, 160, 619.8], ['OR BE', 78, 185.4, 241.5, 229.2], ['HUNTED', 153.1, -12.2, 377, 618]];

export function logo() {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 600 380'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', GAME); s.setAttribute('class', 'logo');
  for (const [t, size, x, y, len] of ROWS) { const e = document.createElementNS(NS, 'text'); for (const [k, v] of [['x', x], ['y', y], ['font-size', size], ['textLength', len], ['lengthAdjust', 'spacingAndGlyphs']]) e.setAttribute(k, v); e.textContent = t; s.append(e); }
  for (const x of [0, 432]) { const r = document.createElementNS(NS, 'rect'); for (const [k, v] of [['x', x], ['y', 209], ['width', 168], ['height', 10], ['rx', 5]]) r.setAttribute(k, v); s.append(r); } return s;
}
/** Canvas version in the current fillStyle. Fits whatever font is really there. Returns the height used. */
export function drawLogo(c, x, y, w) {
  const k = w / 600; c.save(); c.translate(x, y); c.scale(k, k); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  for (const [t, size, left, base, len] of ROWS) { c.font = `800 ${size}px ${SIGN}`; const m = c.measureText(t).width; c.save(); c.translate(left, base); c.scale(len / m, 1); c.fillText(t, 0, 0); c.restore(); }
  for (const lx of [0, 432]) { c.beginPath(); c.roundRect ? c.roundRect(lx, 209, 168, 10, 5) : c.rect(lx, 209, 168, 10); c.fill(); } c.restore(); return w * RATIO;
}
/** Resolves when the web fonts we draw with are in, or after `ms` if they never come. */
export function fontsReady(ms = 1800) {
  if (!document.fonts?.load) return Promise.resolve(); const want = [`800 40px "National Park"`, `600 40px "National Park"`, '400 20px Newsreader', '700 20px Newsreader', 'italic 400 20px Newsreader', '40px "Manufacturing Consent"', '800 extra-condensed 40px "Noto Serif Display"'];
  return Promise.race([Promise.allSettled(want.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, ms))]);
}
