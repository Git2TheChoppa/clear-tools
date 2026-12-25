// Light, sky and weather. Owns the sun/moon light, the hemisphere light, their twins for the first-person rig, and fills G.u.
// update() is pure bookkeeping (it also runs in headless simulations); prepare(camera) does the per-frame drawing work and is called
// by post just before the world is rendered.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';
import { createAtmosphere } from './sky/atmosphere.js';
import { SUN, sunAt, moonAt } from './sky/orbit.js';
import { createNoise } from './sky/noise.js';
import { createClouds } from './sky/clouds.js';
import { createDome } from './sky/dome.js';
import { createNight } from './sky/night.js';
import { createWeather } from './sky/weather.js';
import { createParticles } from './sky/particles.js';
import { createProbe } from './sky/probe.js';
import { installShadows, resizeShadow, fitShadow, boxShadow } from './sky/shadows.js';

const DEG = Math.PI / 180;
/** Camera gain for a sun elevation in degrees: eyes adapt, so twilight is far brighter on screen than it is in physics. */
const GAIN = [[-18, 420], [-9, 380], [-6, 290], [-4, 190], [-2, 84], [0, 28], [2, 13.5], [5, 7.8], [8, 6.1], [15, 4.9], [30, 4.2], [60, 3.9]];
const ramp = (t, x) => {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++)
    if (x < t[i][0]) {
      const a = t[i - 1],
        b = t[i],
        k = (x - a[0]) / (b[0] - a[0]);
      return a[1] * Math.pow(b[1] / a[1], k);
    }
  return t[t.length - 1][1];
};
const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722,
  put = (v, r, g, b, w) => {
    v.x = r;
    v.y = g;
    v.z = b;
    if (w !== undefined) v.w = w;
  };
// colours of light, linear
const MOON = [0.54, 0.73, 1.0],
  TWILIGHT = [0.42, 0.98, 1.22],
  OVERCAST = [0.94, 1, 1.07],
  SLATE = [0.6, 0.72, 0.8],
  STARLIGHT = [0.092, 0.15, 0.262],
  GREENLIGHT = [0.006, 0.05, 0.022],
  FLASH = [0.75, 0.82, 1],
  NIGHT_AIR = [0.016, 0.027, 0.052],
  LAKE = [0.046, 0.05, 0.02];
/** What the ground throws back up in each season, and under snow. */
const BOUNCE = [[0.13, 0.11, 0.06], [0.1, 0.1, 0.08], [0.1, 0.11, 0.05], [0.09, 0.11, 0.045]], SNOW = [0.7, 0.72, 0.76];
const HORIZON = [90 * DEG, 135 * DEG, 180 * DEG];
/** A screen shows neither sun nor sky as bright as they are, so the land gets more light from both than the sky as drawn would give it by day. */
const LAND = { sun: 1.25, sky: 1.55 };
/** How bright a closed cloud cover looks for the light it lets through. */
const CEILING = 0.46;

export function create(G) {
  const Q = G.quality,
    env = G.env,
    U = G.u,
    scene = G.scene;
  scene.background = null;
  scene.fog = new THREE.FogExp2(0xffffff, 0.001);
  installShadows(G);
  const A = createAtmosphere(),
    noise = createNoise(G),
    clouds = createClouds(G, noise),
    night = createNight(G, noise),
    W = createWeather(G),
    dome = createDome(G, A, noise, clouds, night),
    du = dome.u,
    parts = createParticles(G, noise),
    probe = createProbe(G);
  const sun = new THREE.DirectionalLight(0xffffff, 3),
    hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1),
    vSun = new THREE.DirectionalLight(0xffffff, 3),
    vHemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  sun.castShadow = true;
  for (const l of [sun, hemi]) l.layers.enableAll();
  scene.add(sun, sun.target, hemi);
  G.vm.scene.add(vSun, vSun.target, vHemi);
  const S = {
    sun,
    hemi,
    vmSun: vSun,
    weather: W,
    clouds,
    probe,
    /** How far the eye has given up on colour, 0..1. */
    dim: 0,
    /** Does the sun reach the player's head, 0..1. */
    lit: 1,
    /** Sun elevation in degrees, and the true directions of sun and moon (env.sunDir is whichever is lighting the world). */
    elevation: 30,
    dirSun: new THREE.Vector3(),
    dirMoon: new THREE.Vector3(),
    /** Light shafts for post. */
    shafts: { dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color(), power: 0 },
    /** Set true after a cut to another place or time: everything that normally eases over is redrawn at once. */
    jump: true,
    /** Set true to have the next picture use a finished cloud map instead of a quick one (slow, for stills). */
    fine: false,
    /** True while the picture after such a cut is drawn. */
    fresh: true
  };

  // ---- bookkeeping ----
  const L = new THREE.Vector3();
  let sunEl = 0,
    moonEl = 0,
    eld = 0,
    useMoon = false,
    gain = 4,
    airGain = 4,
    stamp = 0,
    drawn = -1,
    elapsed = 0,
    lastTod = -9,
    lastSeason = -1,
    redraw = true;
  S.update = (dt) => {
    const season = clamp(env.season | 0, 0, 3),
      tod = ((env.tod % 24) + 24) % 24;
    if (S.jump || season !== lastSeason || Math.abs(tod - lastTod) > 0.25) {
      redraw = true;
      S.jump = false;
    }
    lastTod = tod;
    lastSeason = season;
    elapsed += dt;
    stamp++;
    sunEl = sunAt(season, tod, S.dirSun);
    moonEl = moonAt(season, tod, lerp(0.3, 0.5, W.seed), S.dirMoon);
    eld = S.elevation = sunEl / DEG;
    env.night = smooth(-3, -10, eld);
    S.dim = smooth(3, -10, eld);
    W.update(dt, env.night);
    // whichever light is up casts the shadows; it never sinks below the hills or they would cover the whole valley
    useMoon = eld < -1.2;
    L.copy(useMoon ? S.dirMoon : S.dirSun);
    const low = useMoon ? Math.sin(12 * DEG) : 0.035;
    if (L.y < low) {
      const k = Math.sqrt((1 - low * low) / Math.max(1e-6, L.x * L.x + L.z * L.z));
      L.x *= k;
      L.z *= k;
      L.y = low;
    }
    env.sunDir.copy(L);
    const wx = Math.cos(env.windDir),
      wz = Math.sin(env.windDir),
      drift = dt * (9 + 26 * env.windStrength);
    clouds.wind.x -= wx * drift;
    clouds.wind.y -= wz * drift;
    const w = U.uSeason.value,
      we = U.uWeather.value,
      wn = U.uWind.value;
    for (let i = 0; i < 4; i++) w[i] = i === season ? 1 : 0;
    we[0] = env.snowCover;
    we[1] = env.wet;
    we[2] = env.rain;
    we[3] = env.snowfall;
    wn[0] = wx;
    wn[1] = wz;
    wn[2] = env.windStrength;
    wn[3] = W.gust;
  };

  // ---- colour ----
  const t3 = [0, 0, 0],
    amb = [0, 0, 0],
    base = [0, 0, 0],
    near = [0, 0, 0],
    mid = [0, 0, 0],
    sunT = [0, 0, 0],
    hi = [0, 0, 0],
    sky = [0, 0, 0],
    gnd = [0, 0, 0],
    la = [0, 0, 0],
    fog = { col: new Float32Array(4), sun: new Float32Array(4), h: new Float32Array(4) };
  let seen = -1,
    twilight = 0,
    clear = 1,
    shade = 1,
    adapt = 1;
  const look = (el, az, out) => {
    A.sample(el, az, Math.sin(el) * Math.sin(sunEl) + Math.cos(el) * Math.cos(sunEl) * Math.cos(az), out);
    const k = twilight * (0.3 + 0.7 * smooth(0.05, 0.8, el));
    for (let i = 0; i < 3; i++) out[i] *= lerp(1, TWILIGHT[i], k);
    return out;
  };
  /** Cosine-weighted light from the whole dome, and the horizon colours the fog is fitted to. */
  function survey() {
    amb.fill(0);
    const N = 6,
      K = 8;
    for (let j = 0; j < N; j++) {
      const s0 = j / N,
        el = Math.asin(Math.sqrt(s0 + 0.5 / N));
      for (let i = 0; i < K; i++) {
        look(el, ((i + 0.5) / K) * Math.PI, t3);
        for (let k = 0; k < 3; k++) amb[k] += (t3[k] * Math.PI) / (N * K);
      }
    }
    base.fill(0);
    for (const a of HORIZON) {
      look(3 * DEG, a, t3);
      for (let k = 0; k < 3; k++) base[k] += t3[k] / 3;
    }
    look(3 * DEG, 9 * DEG, near);
    look(3 * DEG, 45 * DEG, mid);
  }
  const light = (l, c, k) => {
    const r = c[0] * k,
      g = c[1] * k,
      b = c[2] * k,
      m = Math.max(r, g, b, 1e-5);
    l.color.setRGB(r / m, g / m, b / m);
    l.intensity = m;
    return m;
  };

  /** Light, fog and exposure for the moment. */
  function paint() {
    const N = env.night,
      season = clamp(env.season | 0, 0, 3),
      lid = W.lid,
      snow = env.snowCover;
    gain = ramp(GAIN, eld);
    airGain = gain * lerp(1, 1.45, smooth(6, 28, eld));
    twilight = smooth(9, -3, eld);
    if (redraw) A.setAir(W.haze, lerp(0.12, 0.6, snow));
    if (A.step(sunEl, 4, redraw) || seen < 0) {
      seen = A.version;
      survey();
    }
    // direct light: sun by day, moon by night, nothing for a moment in between
    A.sun(sunEl, sunT);
    // paler under cloud; and at midday the eye takes sunlight for white
    const pale = lum(sunT);
    for (let k = 0; k < 3; k++) sunT[k] = lerp(sunT[k], pale, Math.max(lid * 0.85, 0.28 * smooth(6, 30, eld)));

    const moonUp = smooth(-1, 7, moonEl / DEG),
      dusk = smooth(-3.5, -8, eld),
      veiled = lerp(0.42, 1, clear) * (1 - 0.985 * lid),
      patchy = useMoon ? smooth(6, 14, moonEl / DEG) : smooth(2, 9, eld),
      open = clouds.shade.used ? lerp(veiled, 1 - 0.985 * lid, patchy) : veiled,
      high = Math.max(0, S.dirSun.y);
    const full = gain * smooth(-0.8, 2.4, eld),
      direct = useMoon
        ? light(sun, MOON, 0.95 * (0.3 + 0.7 * moonUp) * dusk * (0.3 + 0.7 * clear) * (1 - 0.75 * lid))
        : light(sun, sunT, full * open * LAND.sun);
    const sc = U.uSunCol.value,
      sd = U.uSunDir.value;
    sc[0] = sun.color.r;
    sc[1] = sun.color.g;
    sc[2] = sun.color.b;
    sc[3] = direct;
    sd[0] = L.x;
    sd[1] = L.y;
    sd[2] = L.z;
    sd[3] = (useMoon ? moonUp * dusk * 0.6 : smooth(-0.3, 0.8, eld)) * open;
    // skylight: the sky that is drawn, plus sunlit cloud, starlight, aurora, lightning, and what heavy cloud lets through
    const grey = lum(amb) * gain * lerp(1, 1.35, lid) + sunT[1] * gain * high * 0.24 * lid,
      green = W.aurora * (0.8 + 0.2 * Math.sin(G.real * 0.6)),
      stars = N * lerp(1, 0.75, lid),
      glim = Math.max(stars, 1.15 * smooth(3, -3.5, eld) * (1 - 0.25 * lid)),
      lift = gain * lerp(1.2, 2.1, smooth(18, -2, eld)),
      white = full * W.cover * (1 - lid) * (0.05 + 0.2 * high);
    for (let k = 0; k < 3; k++)
      sky[k] =
        lerp(amb[k] * lift, grey * OVERCAST[k], lid) * lerp(1, SLATE[k], W.gloom) +
        sunT[k] * white +
        STARLIGHT[k] * glim +
        GREENLIGHT[k] * green +
        FLASH[k] * W.flash * 1.6;
    const pure = lum(sky),
      more = lerp(LAND.sky * lerp(1, 1.3, lid * (1 - W.gloom)), 1, N);
    for (let k = 0; k < 3; k++) sky[k] = lerp(sky[k], pure, 0.25 * (1 - N)) * more;
    const sm = light(hemi, sky, 1),
      sa = U.uSkyAmb.value,
      ga = U.uGndAmb.value,
      bounce = high * direct * 0.75;
    sa[0] = hemi.color.r;
    sa[1] = hemi.color.g;
    sa[2] = hemi.color.b;
    sa[3] = sm;
    for (let k = 0; k < 3; k++) gnd[k] = lerp(BOUNCE[season][k], SNOW[k], snow) * (sky[k] + sc[k] * bounce);
    const gm = Math.max(gnd[0], gnd[1], gnd[2], 1e-5);
    for (let k = 0; k < 3; k++) ga[k] = gnd[k] / gm;
    ga[3] = gm;
    hemi.groundColor.setRGB(gnd[0] / sm, gnd[1] / sm, gnd[2] / sm);
    // air: one colour away from the sun, plus a lobe toward it, both fitted to the drawn horizon
    const cc = Math.cos(3 * DEG) * Math.cos(sunEl),
      se = Math.sin(3 * DEG) * S.dirSun.y,
      d9 = se + cc * Math.cos(9 * DEG),
      d45 = se + cc * Math.cos(45 * DEG);
    let e9 = 0,
      e45 = 0;
    for (let k = 0; k < 3; k++) {
      e9 += Math.max(0, near[k] - base[k]);
      e45 += Math.max(0, mid[k] - base[k]);
    }
    const ex = clamp(Math.log(Math.max(1e-6, e45) / Math.max(1e-5, e9)) / Math.log(Math.max(0.05, d45) / Math.max(0.1, d9)), 2, 24),
      pk = 1 / Math.pow(Math.max(0.1, d9), ex),
      fc = fog.col,
      fs = fog.sun,
      fh = fog.h;
    const air = Q.tier === 'low' ? 1.5 : 1; // the low tier sees less far
    for (let k = 0; k < 3; k++) {
      fc[k] =
        lerp(base[k] * airGain, grey * CEILING * OVERCAST[k], lid) * lerp(1, SLATE[k] + 0.14, W.gloom) + NIGHT_AIR[k] * stars + W.flash * 0.05;
      fs[k] = useMoon ? MOON[k] * 0.035 * moonUp * dusk * veiled : Math.max(0, near[k] - base[k]) * pk * airGain * veiled;
    }
    fs[3] = useMoon ? 6 : ex;
    const thick = (0.0026 * env.mist + Math.max(env.rain * 0.0042, env.snowfall * 0.0105, (env.fog || 0) * 0.05)) * air;
    fc[3] = (0.00055 + 0.00012 * W.haze) * air + thick;
    du.uVeil.value.x = thick;
    du.uVeil.value.y = W.gloom;
    du.uVeil.value.z = W.bow;
    fh[0] = lerp(lerp(0.008, 0.045, env.mist * (1 - lid)), 0.012, env.fog || 0);
    fh[1] = 0;
    fh[2] = 1;
    fh[3] = env.mist * 0.75;
    // the eye opens up when clouds take the light away, though never all the way, and less under a thunderstorm
    const had = lum(sunT) * full * high + lum(amb) * lift,
      has = lum(sc) * direct * high * (1 - N) + lum(sky);
    G.post.exposure =
      lerp(1.38, 1.9, N) *
      clamp(Math.pow(Math.max(had, 0.05) / Math.max(has, 0.05), 0.45), 1, 1.7) *
      lerp(1, 0.93, W.storm) *
      lerp(1, 1.28, env.snowfall) *
      (1 - 0.32 * N * snow);
    S.shafts.dir.copy(S.dirSun);
    S.shafts.color.setRGB(sc[0] * direct, sc[1] * direct, sc[2] * direct);
    S.shafts.power = useMoon
      ? 0
      : (0.25 + 0.75 * env.mist) * smooth(30, 7, eld) * smooth(-0.5, 1.5, eld) * (1 - lid) * 0.24 * (veiled / Math.max(open, 1e-3));
    clouds.castShade(L, W.base + 0.28 * (W.top - W.base), 0.78 * patchy * (1 - lid));
    paintDome(season, N, lid, grey, moonUp, dusk, high);
  }
  function paintDome(season, N, lid, grey, moonUp, dusk, high) {
    const dr = clouds.drift,
      wind = clouds.wind,
      disc = 34 * gain,
      seenMoon = smooth(-1, 1, moonEl / DEG),
      mb = lerp(0.35, 1.9, N),
      moonlit = useMoon ? 0.045 * moonUp * dusk : 0;
    put(du.uSun.value, S.dirSun.x, S.dirSun.y, S.dirSun.z, clouds.blend);
    put(du.uGain.value, airGain, lid, smooth(0.6, 1, N) * 0.085, W.aurora * 0.92);
    put(du.uTwilight.value, TWILIGHT[0], TWILIGHT[1], TWILIGHT[2], twilight);
    put(du.uNight.value, 0.011 * N, 0.02 * N, 0.045 * N, N);
    put(du.uDisc.value, sunT[0] * disc, sunT[1] * disc, sunT[2] * disc, Math.cos(0.42 * DEG));
    put(du.uMoon.value, S.dirMoon.x, S.dirMoon.y, S.dirMoon.z, 0.0125);
    put(du.uMoonCol.value, mb, mb * 0.97, mb * 0.9);
    put(du.uMoonUp.value, -0.28, 0.9, -0.32, seenMoon);
    // the higher the cloud, the longer it keeps the sun
    const hg = gain * 0.16;
    A.sun(sunEl, hi, 9);
    put(du.uIce.value, hi[0] * hg + moonlit * 0.7, hi[1] * hg + moonlit * 0.85, hi[2] * hg + moonlit, W.cirrus);
    A.sun(sunEl, hi, 5.2);
    put(du.uMack.value, hi[0] * hg * 1.15 + moonlit, hi[1] * hg * 1.15 + moonlit, hi[2] * hg * 1.15 + moonlit, W.mackerel);
    for (let k = 0; k < 3; k++) la[k] = amb[k] * gain;
    put(du.uHighAmb.value, la[0] * 0.1 + 0.008 * N, la[1] * 0.1 + 0.011 * N, la[2] * 0.1 + 0.017 * N);
    put(du.uHighPos.value, wind.x * 1.6 + W.seed * 9e4, wind.y * 1.6, wind.x * 1.15 + W.seed * 5e4, wind.y * 1.15 + 7000);
    const deck = W.base + 0.28 * (W.top - W.base),
      slide = du.uShift.value;
    put(du.uDeck.value, deck, dr.x, dr.y, 0.022);
    slide.set(
      (dr.x - clouds.old.at.x) / deck,
      (dr.y - clouds.old.at.y) / deck,
      (dr.x - clouds.cur.at.x) / deck,
      (dr.y - clouds.cur.at.y) / deck
    );
    A.sun(sunEl, hi, 1.6);
    const white = lum(hi);
    for (let k = 0; k < 3; k++) hi[k] = lerp(hi[k], white, 0.45 * smooth(4, 24, eld));
    cloudLight(clouds.old, du.uLitA.value, moonUp * dusk, lid);
    cloudLight(clouds.cur, du.uLitB.value, moonUp * dusk, lid);
    du.tCloudA.value = clouds.old.texture;
    du.tCloudB.value = night.su.tCloud.value = clouds.cur.texture;
    const fromBelow = gain * high * lerp(0.09, 0.05, lid),
      sheen = lerp(1.35, 1, lid),
      hz = 0.55 + 0.12 * W.haze + 1.2 * lid;
    put(
      du.uLowAmb.value,
      lerp(la[0] * sheen * 0.27, grey * CEILING * 0.98, lid) + sunT[0] * fromBelow + 0.013 * N,
      lerp(la[1] * sheen * 0.27, grey * CEILING, lid) + sunT[1] * fromBelow + 0.019 * N,
      lerp(la[2] * sheen * 0.27, grey * CEILING * 1.04, lid) + sunT[2] * fromBelow + 0.03 * N,
      smooth(0.5, 0.27, W.flat)
    );
    put(du.uClear.value, 0.22 * hz, 0.3 * hz, 0.44 * hz, clouds.empty ? 0 : 1);
    put(du.uFlash.value, Math.sin(W.az) * 0.95, 0.31, Math.cos(W.az) * 0.95, W.flash);
    const su = night.su;
    put(su.uSlide.value, slide.z, slide.w, Q.reflect || 1, clouds.empty ? 0 : 1);
    night.stars.visible = N > 0.02 && lid < 0.97;
    if (N > 0) {
      night.turn(season, env.tod, (SUN[season].rise + SUN[season].set) / 2);
      put(du.uGalaxy.value, night.pole.x, night.pole.y, night.pole.z);
      put(du.uGalCore.value, night.core.x, night.core.y, night.core.z);
      put(
        su.uP.value,
        G.real % 3600,
        smooth(0.15, 1, N) * 1.1,
        G.renderer.getPixelRatio() * Math.max(1, (G.height || 720) / 900),
        env.mist * 0.12 + lid * 2
      );
    }
  }
  function cloudLight(map, out, moonlight, lid) {
    const k = map.night ? 0.1 * moonlight : gain * lerp(0.34, 0.11, lid),
      c = map.night ? MOON : hi;
    put(out, c[0] * k, c[1] * k, c[2] * k);
  }

  // ---- shadows ----
  let frame = 0,
    moved = false,
    last = null;
  const rig = vSun.shadow;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.035;
  rig.bias = -0.002;
  rig.normalBias = 0.004;
  rig.radius = 2;
  Object.assign(rig.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.1, far: 6 });
  vSun.target.position.set(0, 0, -0.35);
  function applyQuality() {
    sun.shadow.radius = Q.tier === 'low' ? 1 : 2;
    resizeShadow(sun.shadow, Q.shadow);
    resizeShadow(rig, Q.vmShadow ? 1024 : 8);
    vSun.castShadow = Q.vmShadow;
  }
  G.events.on('quality', applyQuality);
  applyQuality();
  G.events.on('season', () => {
    S.jump = true;
  });
  /** Asked once per frame by post: is it time to redraw the shadow map? */
  S.shadowDue = () => {
    const due = frame++ % Q.shadowEvery === 0 || moved;
    moved = false;
    return due;
  };

  const cloudState = { cover: 0, flat: 0, tower: 0, density: 0, base: 0, top: 0, seed: 0, age: 0, parting: 0, light: null, night: 0 },
    inv = new THREE.Quaternion();
  const placed = sun.position.clone();
  let ask = 0,
    cut = 0,
    under = -1;
  /** Everything that must be right before the world is drawn from `camera` into a picture `height` pixels tall. Heavy parts run once per update. */
  S.prepare = (camera, height = 720) => {
    // a photograph leaves the shadow map somewhere else
    if (camera !== last) {
      last = camera;
      moved = true;
    }
    if (drawn !== stamp) {
      drawn = stamp;
      const c = cloudState,
        dt = Math.min(elapsed, 0.2),
        jumped = redraw || cut > 0;
      elapsed = 0;
      S.fresh = redraw;
      if (redraw) cut = 2;
      else if (cut > 0) cut--;
      c.cover = W.cover;
      c.flat = W.flat;
      c.tower = W.tower;
      c.density = W.density;
      c.base = W.base;
      c.top = W.top;
      c.seed = W.seed;
      c.age = W.age * 0.0035;
      c.parting = W.parting;
      c.light = useMoon ? S.dirMoon : S.dirSun;
      c.night = useMoon ? 1 : 0;
      const eye = G.camera.position;
      clouds.drift.set(clouds.wind.x + eye.x, clouds.wind.y + eye.z);
      clouds.bake(c, redraw, S.fine);
      S.fine = false;
      const k = jumped ? 1 : 1 - Math.exp(-dt * 0.9),
        kv = jumped ? 1 : 1 - Math.exp(-dt * 11),
        ka = jumped ? 1 : 1 - Math.exp(-dt * 0.7);
      clear += (1 - probe.cloud - clear) * k;
      shade += (probe.lit - shade) * kv;
      S.lit = shade;
      adapt += (probe.lit - adapt) * ka;
      paint();
      redraw = false;
      if (W.aurora > 0.001) night.paint(G.real, 0.6 + 0.4 * Math.sin(G.real * 0.05), W.seed);
      parts.update(W, S);
    }
    // under water the air is lake: short sight, green-brown, and no height to it
    const wl = G.terrain.waterHeightAt(camera.position.x, camera.position.z),
      fc = U.uFogCol.value,
      fs = U.uFogSun.value,
      fh = U.uFogH.value,
      sm = hemi.intensity;
    under = wl > -1e8 && camera.position.y < wl ? wl - camera.position.y : -1;
    du.uVeil.value.w = under >= 0 ? 1 : 0;
    fc.set(fog.col);
    fs.set(fog.sun);
    fh.set(fog.h);
    if (under >= 0) {
      const dim = Math.exp(-0.25 * under),
        lit = (sm * 0.55 + sun.intensity * 0.22) * dim + 0.02;
      for (let k = 0; k < 3; k++) {
        fc[k] = LAKE[k] * lit;
        fs[k] = LAKE[k] * sun.intensity * 0.9 * dim;
      }
      fs[3] = 5;
      fc[3] = 0.17;
      fh[0] = 0;
      fh[3] = 0;
    }
    scene.fog.color.setRGB(fc[0], fc[1], fc[2]);
    if (sun.position.equals(placed)) {
      fitShadow(G, sun, L, camera, Q.shadowR);
      placed.copy(sun.position);
    } else boxShadow(sun, 4); // the selfie borrows the sun as a flash: leave it where it was put
    parts.aim(camera, height);
    // the rig hangs in camera space, so bring the light to it, and dim it under trees
    inv.copy(G.camera.quaternion).invert();
    vSun.position.copy(L).applyQuaternion(inv).multiplyScalar(3).add(vSun.target.position);
    vSun.color.copy(sun.color);
    vSun.intensity = sun.intensity * lerp(0.08, 1, shade);
    vHemi.color.copy(hemi.color);
    vHemi.groundColor.copy(hemi.groundColor);
    vHemi.intensity = hemi.intensity * lerp(0.72, 1, adapt);
    vHemi.position.set(0, 1, 0).applyQuaternion(inv);
  };
  /** Called by post once the world has been drawn: look up the shade the player stands in, for the light on the rig. */
  S.sense = (camera) => {
    if (camera !== G.camera || (cut < 2 && ++ask % 6)) return;
    probe.ask(sun.shadow, camera.position, useMoon ? S.dirMoon : S.dirSun, clouds.cur.texture, night.su.uSlide.value, cut === 2);
  };
  /** The hour nearest to `tod` at which the sun stands high and today's weather lets it through; the clearest one if it never does. */
  S.fair = (tod) => {
    const { rise, set } = SUN[clamp(env.season | 0, 0, 3)],
      from = rise + 2,
      to = set - 3,
      cost = (t) => 100 * Math.max(0, W.closed(t) - 0.12) + Math.abs(t - tod);
    let best = clamp(tod, from, to);
    for (let t = from; t <= to; t += 0.1) if (cost(t) < cost(best)) best = t;
    return best;
  };
  /** Linear HDR colour of the clear sky in a direction. */
  S.colorAt = (d, out = new THREE.Color()) => {
    const el = Math.asin(clamp(d.y, 0, 1)),
      h = Math.hypot(d.x, d.z) * Math.hypot(S.dirSun.x, S.dirSun.z) || 1;
    look(el, Math.acos(clamp((d.x * S.dirSun.x + d.z * S.dirSun.z) / h, -1, 1)), t3);
    return out.setRGB(t3[0] * airGain, t3[1] * airGain, t3[2] * airGain);
  };
  S.update(0);
  return S;
}
