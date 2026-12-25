// The weather director. A whole day is planned from the run's seed, and every value is a pure function of the clock (plus gusts and
// lightning), so jumping in time is always safe. Writes G.env and the cloud state that the sky draws.
import { RNG, clamp, lerp, smooth } from '../../core/math.js';

const STEP = 0.05,
  N = 24 / STEP + 1,
  OLD_SNOW = [0, 0.94, 0.46, 0],
  HAZE = [2.7, 1.6, 2.3, 4.6],
  AURORA = [0.9, 1, 0.25, 0];
const hump = (t, a, b, up, down) => smooth(a, a + up, t) * smooth(b, b - down, t);
/** Spell = {a, b hours, rain|snow peak, wind, storm}. Everything else is the fair weather around it. `mist` ends at hour `lift`. */
const DAYS = [
  [ // autumn. The first one is always the first day of a new game.
    (r) => ({ mist: 1, lift: 9.6, mack: 0.85, dusk: 0.35, cirrus: 0.35, cumulus: 0.42, wind: 0.24, spells: [{ a: 14.2 + r.range(-0.3, 0.3), len: 1.9, rain: 0.75, wind: 0.25 }] }),
    () => ({ mist: 0.75, lift: 8.8, mack: 0.15, dusk: 0.2, cirrus: 0.6, cumulus: 0.2, wind: 0.34, spells: [] }),
    () => ({ mist: 1, lift: 11.2, mack: 0.3, dusk: 0.9, cirrus: 0.3, cumulus: 0.35, wind: 0.14, spells: [{ a: 8.8, len: 2.4, rain: 0.35, wind: 0.05 }] }),
    (r) => ({ mist: 0.55, lift: 8.6, mack: 0.4, dusk: 0.5, cirrus: 0.3, cumulus: 0.6, wind: 0.5, spells: [{ a: r.range(10.4, 11.2), len: 1.4, rain: 0.8, wind: 0.35 }, { a: r.range(14.8, 15.4), len: 1.5, rain: 0.65, wind: 0.3 }] })],
  [ // winter
    (r) => ({ mist: 0.4, lift: 10, mack: 0.4, dusk: 0.25, cirrus: 0.35, cumulus: 0.3, wind: 0.2, spells: [{ a: r.range(11.2, 12.2), len: 3, snow: 1, wind: 0.75 }] }),
    (r) => ({ mist: 0.5, lift: 10.5, mack: 0.1, dusk: 0.5, cirrus: 0.5, cumulus: 0.12, wind: 0.12, spells: [{ a: r.range(14.2, 15), len: 1.7, snow: 0.45, wind: 0.1 }] }),
    () => ({ mist: 0.35, lift: 10, mack: 0, dusk: 0.7, cirrus: 0.3, cumulus: 0.3, wind: 0.16, spells: [{ a: 6, len: 5.6, snow: 0.55, wind: 0.12 }] })],
  [ // spring
    (r) => ({ mist: 0.7, lift: 8.8, mack: 0.5, dusk: 0.3, cirrus: 0.3, cumulus: 0.5, wind: 0.3, spells: [{ a: r.range(9.4, 10.2), len: 1.5, rain: 0.55, wind: 0.2 }, { a: r.range(14.9, 15.5), len: 1.9, rain: 0.8, wind: 0.25 }] }),
    (r) => ({ mist: 0.9, lift: 10.4, mack: 0.1, dusk: 0.6, cirrus: 0.25, cumulus: 0.42, wind: 0.2, spells: [{ a: 4, len: 4.8, rain: 0.35, wind: 0.05 }, { a: r.range(14.6, 15.4), len: 1.8, rain: 0.7, wind: 0.2 }] }),
    (r) => ({ mist: 0.5, lift: 8.2, mack: 0.5, dusk: 0.4, cirrus: 0.35, cumulus: 0.58, wind: 0.5, spells: [{ a: r.range(15.6, 16.2), len: 1.5, rain: 0.75, wind: 0.3 }] })],
  [ // summer: heat, haze, and one good thunderstorm
    (r) => ({ mist: 0.5, lift: 8, mack: 0.35, dusk: 0.6, cirrus: 0.35, cumulus: 0.34, wind: 0.13, tower: 1, spells: [{ a: r.range(16.6, 17.2), len: 2.5, rain: 1, wind: 0.7, storm: 1 }] }),
    (r) => ({ mist: 0.35, lift: 7.4, mack: 0.1, dusk: 0.8, cirrus: 0.55, cumulus: 0.25, wind: 0.1, tower: 0.8, spells: [{ a: r.range(17.8, 18.3), len: 2.1, rain: 0.9, wind: 0.6, storm: 1 }] })],
];

function plan(seed, year, season) {
  const r = new RNG((seed ^ Math.imul(year * 4 + season + 1, 0x9e3779b1)) >>> 0),
    list = DAYS[season],
    P = list[year === 1 ? 0 : r.int(0, list.length - 1)](r);
  P.season = season;
  P.seed = r.next();
  P.windDir = 0.9 + r.range(-0.7, 0.7);
  P.phase = r.range(0, 60);
  P.wetCurve = new Float32Array(N);
  P.snowCurve = new Float32Array(N);
  P.bowCurve = new Float32Array(N);
  let wet = season === 1 ? 0 : 0.3,
    snow = OLD_SNOW[season],
    bow = 0;
  for (let i = 0; i < N; i++) {
    const t = i * STEP,
      p = precipitation(P, t),
      sun = hump(t, 7, 19, 3, 3);
    wet = clamp(wet + (p.rain * 3.2 * (1 - wet) - (0.16 + 0.4 * sun) * wet) * STEP);
    if (season === 1) snow = clamp(snow + p.snow * 0.1 * STEP * 4);
    else if (season === 2) snow = Math.max(0.05, snow - (0.012 + 0.03 * sun + 0.05 * p.rain) * STEP * 1.6);
    bow = Math.max(p.rain > 0.3 ? 1 : 0, bow - STEP / 2);
    P.wetCurve[i] = wet;
    P.snowCurve[i] = snow;
    P.bowCurve[i] = bow * smooth(0.35, 0.05, p.rain);
  }
  return P;
}
const at = (curve, t) => {
  const x = clamp(t / STEP, 0, N - 1.001),
    i = x | 0;
  return lerp(curve[i], curve[i + 1], x - i);
};
const now = { rain: 0, snow: 0, wind: 0, storm: 0, veil: 0, stormVeil: 0 };
function precipitation(P, t) {
  now.rain = now.snow = now.wind = now.storm = now.veil = now.stormVeil = 0;
  for (const s of P.spells) {
    const e = hump(t, s.a, s.a + s.len, 0.45, 0.5),
      v = hump(t, s.a - 1.1, s.a + s.len + 0.75, 1.1, 0.95);
    now.rain = Math.max(now.rain, (s.rain || 0) * e);
    now.snow = Math.max(now.snow, (s.snow || 0) * e);
    now.wind += (s.wind || 0) * v;
    now.storm = Math.max(now.storm, (s.storm || 0) * e);
    now.veil = Math.max(now.veil, v);
    now.stormVeil = Math.max(now.stormVeil, (s.storm || 0) * v);
  }
  return now;
}

export function createWeather(G) {
  const env = G.env,
    W = {
      cover: 0,
      flat: 0,
      tower: 0,
      base: 1300,
      top: 2600,
      density: 0.03,
      cirrus: 0,
      mackerel: 0,
      haze: 3,
      lid: 0,
      bow: 0,
      storm: 0,
      gloom: 0,
      parting: 0,
      flash: 0,
      bolt: 0,
      strike: 0,
      near: 0,
      az: 0,
      aurora: 0,
      seed: 0.3,
      age: 0,
      gust: 0
    };
  let P = null,
    planned = -1,
    sown = -1,
    next = 4,
    pulses = 0,
    gap = 0;
  const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  W.update = (dt, night) => {
    const season = clamp(env.season | 0, 0, 3),
      year = G.run?.year || 1,
      seed = (G.run?.seed || 20) >>> 0,
      day = year * 4 + season;
    if (day !== planned || seed !== sown) {
      planned = day;
      sown = seed;
      P = plan(seed, year, season);
      W.seed = P.seed;
    }
    const t = ((env.tod % 24) + 24) % 24,
      p = precipitation(P, t),
      s = G.time;
    if (!env.lockWeather) {
      env.rain = p.rain * (0.88 + 0.12 * Math.sin(s * 0.7));
      env.snowfall = season === 1 ? Math.max(p.snow, 0.05 * smooth(17, 15, t)) : p.snow;
      env.wet = at(P.wetCurve, t);
      env.snowCover = at(P.snowCurve, t);
      env.mist = clamp(
        P.mist * hump(t, 3.2, P.lift, 2.2, P.lift - 7) +
          0.28 * hump(t, 18.6, 24.5, 2.4, 1) * (season === 1 ? 0.5 : 1) +
          0.18 * hump(t, -1, 4.4, 0.5, 1) +
          p.rain * 0.12 +
          p.snow * 0.15
      );
      env.windDir = P.windDir + 0.35 * Math.sin(t * 0.5 + P.phase);
      env.windStrength = clamp((P.wind + p.wind) * lerp(1, 0.6, night) * (1 - 0.6 * env.mist));
    }
    // G.env.force = {rain: 0.9, ...} overrides single values of the plan for as long as it is set
    const f = env.force;
    if (f) {
      for (const k in f) env[k] = f[k];
      if (f.rain && f.wet === undefined) env.wet = Math.max(env.wet, f.rain * 0.8);
    }
    // clouds follow the plan, but anything falling from the sky must come out of something
    const wet = Math.max(env.rain, env.snowfall),
      need = smooth(0.02, 0.4, wet),
      veil = env.lockWeather ? need : Math.max(p.veil, need),
      warm = hump(t, 7.6, 20.5, 3.4, 4);
    W.storm = p.storm;
    W.tower = Math.max((P.tower || 0) * hump(t, 11, 21, 4, 2.5) * 0.8, p.stormVeil);
    W.cover = Math.max(P.cumulus * lerp(0.12, 1, warm), 0.98 * veil);
    W.flat = clamp(veil * (1 - 0.55 * p.stormVeil) + (season === 1 ? 0.25 : 0.05));
    W.base = lerp(1350, season === 1 ? 700 : 900, veil);
    W.top = W.base + lerp(lerp(1150, 1500, veil), 3600, W.tower);
    W.density = lerp(0.032, 0.02, W.flat);
    W.lid = smooth(0.35, 1, veil) * lerp(0.8, 1, smooth(0.1, 0.8, wet));
    W.parting = env.lockWeather ? 0 : at(P.bowCurve, t);
    W.lid *= 1 - 0.7 * W.parting;
    W.flat *= 1 - 0.6 * W.parting;
    W.cover = lerp(W.cover, 0.86, W.parting);
    W.gloom = p.stormVeil * W.lid;
    W.mackerel = P.mack * hump(t, 3, 11.5, 1.5, 3.5) + P.dusk * hump(t, 15.8, 23, 2.4, 2);
    W.cirrus = P.cirrus * lerp(0.6, 1, hump(t, 5, 22, 3, 3));
    W.haze = HAZE[season];
    W.bow = W.parting * smooth(1, 0.4, W.lid);
    W.aurora = AURORA[season] * smooth(0.55, 1, night) * (1 - W.lid);
    const g = Math.sin(s * 0.31 + P.phase) * 0.45 + Math.sin(s * 0.83 + 1.7) * 0.3 + Math.sin(s * 1.9 + Math.sin(s * 0.4) * 2) * 0.16;
    W.gust = clamp((0.42 + 0.6 * g) * (0.35 + env.windStrength));
    W.age += dt;
    // lightning: a stroke is a few quick pulses, then a wait; the clap follows at the speed of sound
    W.flash = Math.max(0, W.flash - dt * 7);
    W.bolt = Math.max(0, W.bolt - dt * 3.2);
    if (W.storm < 0.25 || dt <= 0) {
      pulses = 0;
      return;
    }
    if ((next -= dt) <= 0) {
      next = lerp(11, 4.5, W.storm) * (0.5 + Math.random());
      pulses = 2 + ((Math.random() * 3) | 0);
      gap = 0;
      const near = Math.random();
      W.near = near;
      W.strike++;
      W.az = G.camera.rotation.y + Math.PI + (Math.random() - 0.5) * 3;
      W.bolt = near > 0.35 ? 1 : 0;
      G.events.emit('thunder', { delay: lerp(0.5, 5.5, 1 - near) });
    }
    if (pulses > 0 && (gap -= dt) <= 0) {
      pulses--;
      gap = 0.05 + Math.random() * 0.12;
      W.flash = Math.max(W.flash, (0.45 + 0.55 * Math.random()) * lerp(0.4, 1, W.near) * (calm?.matches ? 0.25 : 1));
    }
  };
  /** How much of the sky today's plan closes at hour t: rain and snow, and the cloud before and after them, 0..1. */
  W.closed = (t) => precipitation(P, t).veil;
  return W;
}
