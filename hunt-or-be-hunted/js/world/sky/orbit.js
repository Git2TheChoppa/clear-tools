// Where the sun and moon are. Real spherical astronomy for a valley at 53 degrees north, stretched to the game's day lengths.
import { clamp } from '../../core/math.js';

const D = Math.PI / 180,
  LAT = 53 * D,
  SL = Math.sin(LAT),
  CL = Math.cos(LAT);
/** Sunrise and sunset hour, solar declination, for autumn, winter, spring, summer. */
export const SUN = [
  { rise: 5.88, set: 19.2, dec: -5, linger: 4.6 },
  { rise: 7.3, set: 17.0, dec: -16, linger: 2 },
  { rise: 5.2, set: 19.8, dec: 11, linger: 5.5 },
  { rise: 4.5, set: 21.3, dec: 22, linger: 6 }
];

/** Unit vector (x east, y up, z south) for an hour angle and declination in radians. */
function place(h, dec, out) {
  const cd = Math.cos(dec),
    sd = Math.sin(dec),
    ch = Math.cos(h);
  out.x = -cd * Math.sin(h);
  out.y = SL * sd + CL * cd * ch;
  out.z = SL * cd * ch - CL * sd;
  return out;
}
/** Low sun lingers: squeezes 5..30 degrees of elevation by up to `k` degrees so golden hour lasts. */
const linger = (el, k) => {
  const d = el / D;
  if (d <= 3) return el;
  return (d - k * Math.exp(-(((d - 18) / 9) ** 2)) * clamp((d - 3) / 6)) * D;
};

/** Hour angle of the sun for a clock hour, so that it crosses the horizon exactly at the tabled times. */
function hourAngle(season, tod) {
  const s = SUN[season],
    dec = s.dec * D,
    h0 = Math.acos(clamp(-Math.tan(LAT) * Math.tan(dec), -1, 1)),
    noon = (s.rise + s.set) / 2,
    half = (s.set - s.rise) / 2;
  let t = tod - noon;
  if (t > 12) t -= 24;
  if (t < -12) t += 24;
  const a = Math.abs(t);
  return Math.sign(t) * (a <= half ? (h0 * a) / half : h0 + ((Math.PI - h0) * (a - half)) / (12 - half));
}
/** Direction toward the sun into `out` (any {x,y,z}). Returns its elevation in radians. */
export function sunAt(season, tod, out) {
  place(hourAngle(season, tod), SUN[season].dec * D, out);
  const el0 = Math.asin(clamp(out.y, -1, 1)),
    el = linger(el0, SUN[season].linger),
    k = Math.cos(el) / Math.max(1e-6, Math.cos(el0));
  out.x *= k;
  out.z *= k;
  out.y = Math.sin(el);
  return el;
}
/** Moon: trails the sun by `phase` of a full circle (0 new, 0.25 first quarter, 0.5 full) and rides opposite the seasons. */
export function moonAt(season, tod, phase, out) {
  const a = phase * Math.PI * 2;
  place(hourAngle(season, tod) - a, SUN[season].dec * D * Math.cos(a) + 4 * D * Math.sin(a), out);
  return Math.asin(clamp(out.y, -1, 1));
}
