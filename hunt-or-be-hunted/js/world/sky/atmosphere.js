// Physically based clear sky, computed on the CPU in small slices: Rayleigh + Mie + ozone, single scattering plus an isotropic
// multiple-scattering term (after Hillaire 2020). Results live in a little half-float table that the dome shader reads, and the
// same numbers feed the sun, ambient and fog colours, so light and sky always agree. Lengths in km, radiance in units of the
// sun's irradiance outside the atmosphere.
import * as THREE from 'three';

const RG = 6360,
  RT = 6460,
  H = Math.sqrt(RT * RT - RG * RG),
  EYE = 0.35;
const RAY = [5.802e-3, 13.558e-3, 33.1e-3],
  MIE = [3.2e-3, 4.1e-3, 5.4e-3],
  OZO = [0.65e-3, 1.881e-3, 0.085e-3],
  HR = 8,
  HM = 1.2,
  MIE_ABS = 0.09;
const TW = 64,
  TH = 20,
  MW = 20,
  MH = 8,
  STEPS = 18;
const LW = 32,
  LH = 48; // sky table: azimuth from the sun 0..180 deg, elevation 0..90 deg (squared spacing)
const G_MIE = 0.78;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Elevation (rad) at the centre of table row j. */
const rowEl = (j) => {
  const t = (j + 0.5) / LH;
  return t * t * Math.PI * 0.5;
};
/** Cornette-Shanks phase, normalised over the sphere. */
const phaseMie = (c, g = G_MIE) => {
  const k = (3 / (8 * Math.PI)) * ((1 - g * g) / (2 + g * g));
  return (k * (1 + c * c)) / Math.pow(1 + g * g - 2 * g * c, 1.5);
};
const phaseRay = (c) => 0.0596831 * (1 + c * c);

export function createAtmosphere() {
  const T = new Float32Array(TW * TH * 3),
    M = new Float32Array(MW * MH * 3);
  const t3 = [0, 0, 0],
    m3 = [0, 0, 0];
  let haze = 0,
    bounce = 0;
  // rayleigh+multiple in [0], mie (without its phase function) in [1]; `work` is being filled, `now` is complete
  const mk = () => new Float32Array(LW * LH * 2 * 4);
  let work = mk(),
    now = mk(),
    row = LH,
    sunEl = 0,
    ready = false;
  const half = new Uint16Array(LW * LH * 2 * 4),
    tex = new THREE.DataTexture(half, LW, LH * 2, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  const topDist = (r, mu) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT));
  const hitsGround = (r, mu) => mu < 0 && r * r * (mu * mu - 1) + RG * RG >= 0;
  /** What is left of sunlight, per colour, after coming in from space to radius r. */
  function depth(r, mu, out) {
    const d = topDist(r, mu),
      n = 28;
    let a = 0,
      b = 0,
      c = 0,
      p = 0;
    for (let i = 0; i < n; i++) {
      const q = (i + 1) / n,
        t1 = q * q * d,
        t = (p + t1) / 2,
        dt = t1 - p;
      p = t1;
      const h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG;
      a += Math.exp(-h / HR) * dt;
      b += Math.exp(-h / HM) * dt;
      c += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt;
    }
    for (let k = 0; k < 3; k++) out[k] = Math.exp(-(RAY[k] * a + MIE[k] * haze * (1 + MIE_ABS) * b + OZO[k] * c));
  }
  function buildT() {
    const o = [0, 0, 0];
    for (let j = 0; j < TH; j++) {
      const rho = (H * j) / (TH - 1),
        r = Math.sqrt(rho * rho + RG * RG),
        d0 = RT - r,
        d1 = rho + H;
      for (let i = 0; i < TW; i++) {
        const d = d0 + ((d1 - d0) * i) / (TW - 1),
          mu = d < 1e-6 ? 1 : (H * H - rho * rho - d * d) / (2 * r * d);
        depth(r, Math.max(-1, Math.min(1, mu)), o);
        T.set(o, (j * TW + i) * 3);
      }
    }
  }
  /** Sunlight reaching a point at radius r with the sun at cosine mu above its horizon. Fades over the width of the disc. */
  function sunT(r, mu, out) {
    const rho = Math.sqrt(Math.max(0, r * r - RG * RG)),
      hz = -rho / r,
      vis = clamp01((mu - hz + 0.0075) / 0.015);
    if (vis <= 0) {
      out[0] = out[1] = out[2] = 0;
      return;
    }
    const m = Math.max(mu, hz + 1e-4),
      d = topDist(r, m),
      d0 = RT - r,
      d1 = rho + H;
    const x = clamp01((d - d0) / (d1 - d0)) * (TW - 1),
      y = clamp01(rho / H) * (TH - 1),
      i = Math.min(TW - 2, x | 0),
      j = Math.min(TH - 2, y | 0),
      u = x - i,
      v = y - j,
      a = (j * TW + i) * 3,
      b = a + TW * 3;
    const s = vis * vis * (3 - 2 * vis);
    for (let k = 0; k < 3; k++)
      out[k] = s * ((T[a + k] * (1 - u) + T[a + 3 + k] * u) * (1 - v) + (T[b + k] * (1 - u) + T[b + 3 + k] * u) * v);
  }
  function msAt(h, mu, out) {
    const x = clamp01(mu * 0.5 + 0.5) * (MW - 1),
      y = clamp01(Math.sqrt(Math.max(0, h) / 100)) * (MH - 1),
      i = Math.min(MW - 2, x | 0),
      j = Math.min(MH - 2, y | 0),
      u = x - i,
      v = y - j,
      a = (j * MW + i) * 3,
      b = a + MW * 3;
    for (let k = 0; k < 3; k++) out[k] = (M[a + k] * (1 - u) + M[a + 3 + k] * u) * (1 - v) + (M[b + k] * (1 - u) + M[b + 3 + k] * u) * v;
  }
  /** Isotropic light bounced more than once, per unit scattering. */
  function buildM() {
    const N = 32,
      n = 12;
    const L = [0, 0, 0],
      F = [0, 0, 0],
      tr = [0, 0, 0];
    for (let j = 0; j < MH; j++)
      for (let i = 0; i < MW; i++) {
        const h0 = (j / (MH - 1)) ** 2 * 100 * 0.98 + 0.02,
          r = RG + h0,
          ms = (i / (MW - 1)) * 2 - 1,
          ss = Math.sqrt(1 - ms * ms);
        L[0] = L[1] = L[2] = F[0] = F[1] = F[2] = 0;
        for (let q = 0; q < N; q++) {
          // spherical Fibonacci directions
          const cy = 1 - (2 * q + 1) / N,
            sy = Math.sqrt(1 - cy * cy),
            ph = q * 2.399963,
            cx = Math.cos(ph) * sy;
          const ground = hitsGround(r, cy),
            d = ground ? -r * cy - Math.sqrt(Math.max(0, r * r * (cy * cy - 1) + RG * RG)) : topDist(r, cy);
          tr[0] = tr[1] = tr[2] = 1;
          let p = 0;
          for (let s = 0; s < n; s++) {
            const t1 = ((s + 1) / n) ** 1.6 * d,
              t = (p + t1) / 2,
              dt = t1 - p;
            p = t1;
            const R = Math.sqrt(r * r + t * t + 2 * r * cy * t),
              h = R - RG,
              rr = Math.exp(-h / HR),
              rm = Math.exp(-h / HM) * haze,
              ro = Math.max(0, 1 - Math.abs(h - 25) / 15);
            sunT(R, (r * ms + t * (cy * ms + cx * ss)) / R, t3);
            for (let k = 0; k < 3; k++) {
              const sc = RAY[k] * rr + MIE[k] * rm,
                ex = sc + MIE[k] * rm * MIE_ABS + OZO[k] * ro,
                a = Math.exp(-ex * dt),
                w = ex > 1e-9 ? (tr[k] * (1 - a)) / ex : tr[k] * dt;
              L[k] += sc * t3[k] * w * 0.0795775;
              F[k] += sc * w;
              tr[k] *= a;
            }
          }
          if (ground) {
            sunT(RG + 0.01, (r * ms + d * (cy * ms + cx * ss)) / RG, t3);
            const mu = clamp01((r * ms + d * (cy * ms + cx * ss)) / RG);
            for (let k = 0; k < 3; k++) L[k] += (tr[k] * t3[k] * mu * bounce) / Math.PI;
          }
        }
        const o = (j * MW + i) * 3;
        for (let k = 0; k < 3; k++) M[o + k] = L[k] / N / (1 - Math.min(0.97, F[k] / N));
      }
  }
  /** Radiance arriving along one view direction. az = angle from the sun around the horizon. Writes 8 floats. */
  function ray(el, az, out, o) {
    const r = RG + EYE,
      mu = Math.sin(el),
      ce = Math.cos(el),
      ms = Math.sin(sunEl),
      cs = Math.cos(sunEl),
      nu = mu * ms + ce * cs * Math.cos(az),
      d = topDist(r, mu),
      pr = phaseRay(nu);
    let r0 = 1,
      r1 = 1,
      r2 = 1,
      a0 = 0,
      a1 = 0,
      a2 = 0,
      b0 = 0,
      b1 = 0,
      b2 = 0,
      p = 0;
    for (let s = 0; s < STEPS; s++) {
      const q = (s + 1) / STEPS,
        t1 = q * q * d,
        t = (p + t1) / 2,
        dt = t1 - p;
      p = t1;
      const R = Math.sqrt(r * r + t * t + 2 * r * mu * t),
        h = R - RG;
      const rr = Math.exp(-h / HR),
        rm = Math.exp(-h / HM) * haze,
        ro = h > 10 && h < 40 ? 1 - Math.abs(h - 25) / 15 : 0;
      const mus = (r * ms + t * nu) / R;
      sunT(R, mus, t3);
      msAt(h, mus, m3);
      let sR = RAY[0] * rr,
        sM = MIE[0] * rm,
        ex = sR + sM * (1 + MIE_ABS) + OZO[0] * ro,
        a = Math.exp(-ex * dt),
        w = (r0 * (1 - a)) / ex;
      a0 += w * (sR * pr * t3[0] + (sR + sM) * m3[0]);
      b0 += w * sM * t3[0];
      r0 *= a;
      sR = RAY[1] * rr;
      sM = MIE[1] * rm;
      ex = sR + sM * (1 + MIE_ABS) + OZO[1] * ro;
      a = Math.exp(-ex * dt);
      w = (r1 * (1 - a)) / ex;
      a1 += w * (sR * pr * t3[1] + (sR + sM) * m3[1]);
      b1 += w * sM * t3[1];
      r1 *= a;
      sR = RAY[2] * rr;
      sM = MIE[2] * rm;
      ex = sR + sM * (1 + MIE_ABS) + OZO[2] * ro;
      a = Math.exp(-ex * dt);
      w = (r2 * (1 - a)) / ex;
      a2 += w * (sR * pr * t3[2] + (sR + sM) * m3[2]);
      b2 += w * sM * t3[2];
      r2 *= a;
    }
    // light scattered many times is paler than a few bounces can tell: without this a low sun paints everything one deep orange
    let x = Math.max(0, a0 - a1);
    a1 += x * 0.16;
    a2 += x * 0.24;
    x = Math.max(0, b0 - b1);
    b1 += x * 0.17;
    b2 += x * 0.17;
    const m = o + LW * LH * 4;
    out[o] = a0;
    out[o + 1] = a1;
    out[o + 2] = a2;
    out[o + 3] = 1;
    out[m] = b0;
    out[m + 1] = b1;
    out[m + 2] = b2;
    out[m + 3] = 1;
  }
  const doRow = (j) => {
    const el = rowEl(j);
    for (let i = 0; i < LW; i++) ray(el, ((i + 0.5) / LW) * Math.PI, work, (j * LW + i) * 4);
  };
  const publish = () => {
    const t = now;
    now = work;
    work = t;
    ready = true;
    for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(now[i]);
    tex.needsUpdate = true;
  };

  const A = {
    tex,
    version: 0,
    /**
     * Air quality: haze multiplies the aerosol, alb is the ground albedo (snow brightens the whole sky). Rebuilds the tables only when
     * they really change.
     */
    setAir(hz, alb) {
      if (Math.abs(hz - haze) < haze * 0.06 && Math.abs(alb - bounce) < 0.08) return false;
      haze = hz;
      bounce = alb;
      buildT();
      buildM();
      return true;
    },
    /** Advance the table toward a sun elevation (rad). Call every frame; `rows` rows are done per call, or everything at once when full. */
    step(el, rows = 4, full = false) {
      if (full || !ready) {
        sunEl = el;
        for (let j = 0; j < LH; j++) doRow(j);
        publish();
        row = LH;
        A.version++;
        return true;
      }
      if (row >= LH) {
        if (Math.abs(el - sunEl) < 0.0006) return false;
        sunEl = el;
        row = 0;
      }
      for (let n = 0; n < rows && row < LH; n++) doRow(row++);
      if (row >= LH) {
        publish();
        A.version++;
        return true;
      }
      return false;
    },
    /** Fraction of sunlight that reaches an altitude (km) for a sun elevation (rad). */
    sun(el, out, alt = EYE) {
      sunT(RG + alt, Math.sin(el), out);
      const x = Math.max(0, out[0] - out[1]);
      out[1] += x * 0.17;
      out[2] += x * 0.07;
      return out;
    },
    /** Clear-sky radiance for a view elevation and azimuth from the sun (rad). cosSun = cosine of the angle to the sun, for the forward glow. */
    sample(el, az, cosSun, out, g = G_MIE) {
      const y = Math.sqrt(clamp01(el / (Math.PI / 2))) * LH - 0.5,
        x = (Math.abs(az) / Math.PI) * LW - 0.5,
        j = Math.max(0, Math.min(LH - 2, Math.floor(y))),
        i = Math.max(0, Math.min(LW - 2, Math.floor(x))),
        v = clamp01(y - j),
        u = clamp01(x - i),
        a = (j * LW + i) * 4,
        b = a + LW * 4,
        m = LW * LH * 4,
        pm = phaseMie(cosSun, g);
      const p = (1 - u) * (1 - v),
        q = u * (1 - v),
        s = (1 - u) * v,
        t = u * v;
      for (let k = 0; k < 3; k++) {
        const i0 = a + k,
          i1 = b + k;
        out[k] =
          now[i0] * p +
          now[i0 + 4] * q +
          now[i1] * s +
          now[i1 + 4] * t +
          (now[i0 + m] * p + now[i0 + m + 4] * q + now[i1 + m] * s + now[i1 + m + 4] * t) * pm;
      }
      return out;
    }
  };
  return A;
}
/** GLSL twin of sample(): needs `uniform sampler2D tAtmo`. el and az in radians. */
export const GLSL_ATMO = /* glsl */ `
vec3 atmoSky(float el, float az, float cosSun) {
  vec2 uv = vec2(az / 3.14159265, sqrt(clamp(el / 1.5707963, 0.0, 1.0)));
  uv.x = clamp(uv.x, ${(0.5 / LW).toFixed(6)}, ${(1 - 0.5 / LW).toFixed(6)});
  uv.y = clamp(uv.y, ${(0.5 / LH).toFixed(6)}, ${(1 - 0.5 / LH).toFixed(6)}) * 0.5;
  const float g = ${G_MIE};
  float pm = ${((3 / (8 * Math.PI)) * ((1 - G_MIE * G_MIE) / (2 + G_MIE * G_MIE))).toFixed(6)} * (1.0 + cosSun * cosSun) / pow(1.0 + g * g - 2.0 * g * cosSun, 1.5);
  return texture2D(tAtmo, uv).rgb + texture2D(tAtmo, uv + vec2(0.0, 0.5)).rgb * pm;
}`;
