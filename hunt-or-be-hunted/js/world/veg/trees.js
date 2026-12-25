// Grows the trees. Each species function builds one individual at one level of detail (0 = arm's length, 1 = across a glade, 2 = across a valley)
// from the same seed, so all three share one silhouette.
import { RNG, TAU, clamp, lerp, smooth } from '../../core/math.js';
import { V, KIND } from './mesher.js';
import { BARK } from './bark.js';

const { add, norm, dir } = V, GOLD = 2.39996;

/** Points along a limb that starts at p, sags by `droop` radians and then lifts its tip by `lift`. */
function limb(r, p, az, el, L, n, { droop = 0, lift = 0, wob = 0 } = {}) {
  const out = [p];
  let a = az, q = p;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    a += r.range(-wob, wob);
    q = add(q, dir(a, el - droop * t + lift * t * t), L / n);
    out.push(q);
  }
  return out;
}
const at = (pts, t) => {
  const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, f | 0);
  return V.mix(pts[i], pts[i + 1], f - i);
};

/** Main stem from below the ground to the top. Returns fn(y) -> centre point, so limbs can attach. */
function stem(
  M,
  r,
  { H, rad, kind, lod, x = 0, z = 0, leanX = 0, leanZ = 0, bow = 0.012, top = 0.012, flare = 0.55, taper = 0.9, cut = 1, jag = false, moss = 0.35 },
) {
  const a = r.range(0, TAU), b = r.range(0, TAU), w = H * bow;
  const pos = (y) => {
    const t = Math.max(0, y) / H;
    return [
      x + leanX * t * H * (0.6 + 0.4 * t) + Math.cos(a) * Math.sin(t * 3.4) * w + Math.cos(b) * Math.sin(t * 7.3) * w * 0.35,
      y,
      z + leanZ * t * H * (0.6 + 0.4 * t) + Math.sin(a) * Math.sin(t * 3.4) * w + Math.sin(b) * Math.sin(t * 7.3) * w * 0.35,
    ];
  };
  const radius = (y) => rad * Math.pow(Math.max(0, 1 - Math.max(0, y) / H), taper) + top;
  const lowTop = H * cut * (lod || cut < 1 ? 1 : 0.46), ys = lod === 0 ? [-0.6, 0, 0.12, 0.3, 0.6, 1.1, 2, 3.4] : lod === 1 ? [-0.6, 0.05, 0.4, 1.4] : [-0.6];
  const rows = lod === 0 ? 4 : lod === 1 ? 4 : 2, y1 = ys[ys.length - 1];
  const list = ys.filter((y) => y < lowTop - 0.3);
  const from = list[list.length - 1];
  for (let i = 1; i <= rows; i++) list.push(lerp(from, lowTop, i / rows));
  const sides = [16, 8, 5][lod], jags = jag ? Array.from({ length: sides }, () => r.range(-0.25, 0.75) * (0.3 + rad)) : null;
  M.ex = moss;
  let ring = M.tube(list.map(pos), list.map(radius), sides, kind, { flare: rad > 0.05 ? flare : 0, ao: list.map((y) => 1 - 0.32 * Math.exp(-Math.max(y, 0) * 0.35) - 0.36 * Math.exp(-Math.max(y, 0) * 4)), jag: lod || cut < 1 ? jags : null });
  if (lod === 0 && cut >= 1) {
    const up = [0.45, 0.6, 0.76, 0.9, 0.995].map((t) => t * H);
    ring = M.tube(up.map(pos), up.map(radius), 8, kind, { v0: up[0] });
  }
  M.ex = 0;
  return { pos, radius, ring, y1 };
}
/** Bare snapped-off branches on the shaded part of a trunk, some with old man's beard. */
function deadTwigs(M, r, st, y0, y1, n, lod, { len = 1, kind = BARK.grey, beard = 0.3 } = {}) {
  for (let i = 0; i < n; i++) {
    const y = lerp(y0, y1, Math.pow((i + r.next()) / n, 0.8)), az = r.range(0, TAU), L = len * r.range(0.35, 1.1),
      p = add(st.pos(y), dir(az, 0), st.radius(y) * 0.8), pts = limb(r, p, az, r.range(-0.25, 0.2), L, 2, { droop: r.range(0, 0.5), wob: 0.2 });
    M.phase = r.next();
    M.tube(pts, [0.013 * len, 0.009, 0.004], 3, kind, { ao0: 0.5, bw1: 0.2 });
    if (!lod) {
      M.hue = r.next();
      M.card(
        'twig',
        at(pts, 0.35),
        V.mix([0, 0, 0], add(pts[2], pts[0], -1), 0.9),
        V.mix([0, 0, 0], norm([-Math.sin(az), r.range(-0.5, 0.5), Math.cos(az)]), L * 0.3),
        [0, 1, 0],
        KIND.twig,
        { ao0: 0.5, bw1: 0.3 },
      );
      if (r.next() < beard) hangBeard(M, r, at(pts, r.range(0.4, 0.9)), r.range(0.16, 0.38), az);
    }
  }
}
function hangBeard(M, r, p, L, az) {
  M.hue = r.next();
  M.card('lichen', add(p, [0, 0.02, 0]), [0, -L, 0], [Math.cos(az) * L * 0.2, 0, Math.sin(az) * L * 0.2], [Math.sin(az), 0.2, -Math.cos(az)], KIND.beard, {
    hang: true, ao0: 0.7, bw0: 0.2, bw1: 0.8, fl: 0.3,
  });
}

/** Drapes a strip of the atlas from a limb, following its curve. */
function curtain(M, tile, pts, h, n, kind, o) {
  for (let i = 0; i < pts.length - 1; i++) M.drape(tile, pts[i], pts[i + 1], i / (pts.length - 1), (i + 1) / (pts.length - 1), h, n, kind, o);
}

/** Spruce: tight whorls of flat sprays that fold down either side of the branch, with skirts hanging below. */
export function spruce(
  M,
  r,
  lod,
  {
    H = 16,
    R = 2.5,
    y0 = 0.9,
    rad = 0.17,
    kind = KIND.spruce,
    gap = 0.44,
    droop = 0.55,
    steep = 0.78,
    skirt = 0.42,
    bare = 0,
    ragged = 0.14,
    club = 0,
    beard = 0.2,
    pow = 0.82,
  },
) {
  const st = stem(M, r, { H, rad, kind: BARK.spruce, lod, bow: 0.006 }), prof = (t) => R * Math.pow(1 - t, pow) * lerp(0.62, 1, smooth(0, 0.14, t)) + 0.1;
  if (lod === 2) {
    // cones of overlapping panels
    const n = clamp(Math.round((H - y0) / 1.25), 5, 13), dy = (H - y0) / n;
    for (let i = 0; i < n; i++) {
      const t = i / n, y = lerp(y0, H, t), w = prof(t), k = t > 0.7 ? 4 : 5, a0 = r.range(0, TAU);
      for (let j = 0; j < k; j++) {
        const a = a0 + (j / k) * TAU + r.range(-0.25, 0.25), o = dir(a, 0), rr = w * r.range(0.72, 1.2), yy = y + r.range(-0.3, 0.3) * dy,
          top = add(st.pos(yy + dy * 1.25), o, rr * 0.1), bot = add(st.pos(yy - dy * 0.35), o, rr);
        M.hue = r.next();
        M.phase = r.next();
        M.ao = lerp(0.66, 1, t);
        M.card('spruceMass', top, add(bot, top, -1), [-o[2] * rr * 0.72, 0, o[0] * rr * 0.72], norm([o[0], 0.5, o[2]]), kind, {
          hang: true, ao0: 0.4, ao1: 1, bw1: 0.4, flip: r.next() < 0.5,
        });
      }
    }
    M.ao = 1;
    for (const a of [0.4, 1.97])
      M.card('spruceB', st.pos(H - H * 0.1), [0, H * 0.115, 0], [Math.cos(a) * H * 0.032, 0, Math.sin(a) * H * 0.032], [Math.sin(a), 0.4, -Math.cos(a)], kind, {
        lie: true, ao0: 0.8,
      });
    return;
  }
  const g = gap * (lod ? 1.95 : 1), fat = lod ? 1.42 : 1;
  let y = y0, spin = r.range(0, TAU);
  while (y < H - 0.28) {
    const t = (y - y0) / (H - y0), n = lod ? 5 : t > 0.86 ? 4 : 5;
    spin += GOLD * 0.7;
    const w0 = prof(t);
    for (let i = 0; i < (w0 > 0.5 ? 2 : 0); i++) {
      // foliage close to the trunk, so it does not show as a pole
      const az = spin + i * 2.6 + r.range(-0.5, 0.5), o = dir(az, 0), h = w0 * r.range(0.5, 0.75) + 0.2,
        c = add(st.pos(y + h * 0.5), o, w0 * r.range(0.16, 0.36));
      M.hue = r.next();
      M.phase = r.next();
      M.ao = lerp(0.42, 0.75, t);
      M.card('spruceMass', c, [o[0] * h * 0.2, -h, o[2] * h * 0.2], [-o[2] * h * 0.95, 0, o[0] * h * 0.95], norm([o[0], 0.4, o[2]]), kind, {
        hang: true, ao0: 0.8, ao1: 1, bw0: 0.05, bw1: 0.2, flip: r.next() < 0.5,
      });
    }
    for (let i = 0; i < n; i++) {
      const az = spin + (i / n) * TAU + r.range(-0.3, 0.3), yy = y + r.range(-0.5, 0.5) * g;
      if (yy > H - 0.2 || r.next() < bare * (1 - t)) continue;
      let L = prof(clamp(t + (yy - y) / (H - y0))) * r.range(1 - ragged * 1.6, 1 + ragged * 0.6);
      if (club && t > 0.8) L *= 1 + club * Math.sin(((t - 0.8) / 0.2) * 3.1);
      const el = lerp(-0.1, steep, Math.pow(t, 1.35)) + r.range(-0.1, 0.1), p = add(st.pos(yy), dir(az, 0), st.radius(yy) * 0.7),
        segs = lod ? 2 : L > 1.5 ? 4 : L > 0.7 ? 3 : 2, d = droop * (1 - t * 0.7) * clamp(L / 1.6, 0.4, 1.1),
        pts = limb(r, p, az, el, L, segs, { droop: d * 1.5, lift: d * 1.35, wob: 0.09 });
      M.hue = r.next();
      M.phase = r.next();
      M.ao = lerp(0.66, 1, Math.pow(t, 0.7));
      const out = dir(az, 0.35), split = lod === 0 && L > 0.85, w = Math.max(0.16, L * lerp(split ? 0.27 : 0.36, 0.3, t)) * fat * r.range(0.9, 1.12),
        flip = r.next() < 0.5, o = { ao0: 0.32, ao1: 1, bw1: 0.55 };
      M.spray(r.next() < 0.62 ? 'spruceA' : 'spruceB', pts, w, lerp(0.5, 0.28, t) + r.range(-0.16, 0.16), out, kind, { ...o, flip });
      if (split)
        for (const s of [-1, 1]) {
          const u = r.range(0.24, 0.5), L2 = L * (1.02 - u) * r.range(0.72, 0.95), a2 = az + s * r.range(0.5, 0.8);
          M.hue = r.next();
          const q = limb(r, at(pts, u), a2, el - d * 0.7 + r.range(-0.2, 0.12), L2, 2, { droop: d * 1.1, lift: d, wob: 0.12 });
          M.spray(r.next() < 0.5 ? 'spruceA' : 'spruceB', q, L2 * 0.33, r.range(0.15, 0.6), dir(a2, 0.35), kind, { ...o, ao0: 0.5, bw0: 0.12, flip: !flip });
        }
      if (L > 0.75)
        curtain(M, 'spruceHang', pts, L * skirt * r.range(0.8, 1.15) * (lod ? 1.15 : 1), [-Math.sin(az), 0.25, Math.cos(az)], kind, {
          ao0: 0.3, ao1: 0.95, bw1: 0.6, out,
        });
    }
    y += g * lerp(1.12, 0.62, t) * r.range(0.85, 1.15);
  }
  M.ao = 1;
  for (let i = 0; i < (lod ? 2 : 3); i++) {
    const a = i * 1.05 + 0.3, h = Math.min(1.1, H * 0.09);
    M.phase = 0.5;
    M.card('spruceB', st.pos(H - h * 0.75), [0, h * 1.25, 0], [Math.cos(a) * h * 0.3, 0, Math.sin(a) * h * 0.3], [Math.sin(a), 0.4, -Math.cos(a)], kind, {
      lie: true, ao0: 0.8,
    });
  }
  if (y0 > 1.6) deadTwigs(M, r, st, 1.3, y0 + 1.5, lod ? 5 : 20, lod, { len: R * 0.42, beard });
}

/** Tall pine: bare plated trunk, then long limbs carrying flat plates of needle tufts. */
export function pine(M, r, lod, { H = 21, y0 = 11, rad = 0.25, R = 3.6, limbs = 34, flat = 0.75, tuft = 1.15, crooked = 0.1, stubs = 12, crown = 0.72 }) {
  const st = stem(M, r, { H, rad, kind: BARK.pine, lod, bow: 0.008 + crooked * 0.03, flare: 0.4, taper: 0.78 });
  const n = [limbs, Math.round(limbs * 0.72), Math.round(limbs * 0.5)][lod];
  let az = r.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const t = clamp((i + r.range(-0.3, 0.3)) / n), y = lerp(y0, H - 0.5, Math.pow(t, crown)), pr = Math.sin(clamp(t * 0.86 + 0.2) * Math.PI) ** 0.7;
    az += GOLD + r.range(-0.5, 0.5);
    const L = R * lerp(0.5, 1, pr) * r.range(0.68, 1.12), el = lerp(0.05, 0.75, t * t) + r.range(-0.1, 0.16),
      pts = limb(r, add(st.pos(y), dir(az, 0), st.radius(y) * 0.6), az, el, L, lod === 0 ? 4 : lod === 1 ? 3 : 1, {
        droop: 0.35, lift: 0.55, wob: 0.14 + crooked,
      });
    M.phase = r.next();
    M.hue = r.next();
    M.ao = lerp(0.72, 1, t);
    const r0 = 0.02 + L * 0.0135;
    if (lod < 2)
      M.tube(
        pts,
        pts.map((_, k) => lerp(r0, 0.009, k / (pts.length - 1))),
        lod ? 3 : 5,
        BARK.pine,
        { ao0: 0.45, bw1: 0.35 },
      );
    else M.tube(pts, [r0 * 1.3, 0.02], 3, BARK.pine, { ao0: 0.5 });
    const k = lod === 0 ? Math.round(3 + L * 1.7) : lod === 1 ? 4 : 2, s0 = tuft * [1, 1.34, 2.3][lod];
    for (let j = 0; j < k; j++) {
      const u = k === 1 ? 1 : lerp(lod === 2 ? 0.55 : 0.34, 1.02, j / (k - 1)), sd = j % 2 ? 1 : -1,
        off = (1.05 - u) * L * 0.5 * r.range(0.4, 1.1) * sd * (lod === 2 ? 0.5 : 1), q = at(pts, u), side = [-Math.sin(az), 0, Math.cos(az)],
        c = add(add(q, side, off), [0, r.range(-0.05, 0.12), 0]), s = s0 * r.range(0.78, 1.12), a2 = az + Math.atan2(off, L * 0.4) * 0.8 + r.range(-0.3, 0.3),
        out = dir(a2, flat);
      M.hue = r.next();
      if (lod === 0 && Math.abs(off) > 0.18) M.tube([q, V.mix(q, c, 0.6), c], [0.011, 0.008, 0.005], 3, BARK.pine, { ao0: 0.5, bw0: 0.3, bw1: 0.5 });
      const b = add(c, out, -s * 0.3), al = V.mix([0, 0, 0], out, s), sv = [-Math.sin(a2) * s * 0.5, 0, Math.cos(a2) * s * 0.5],
        tile = lod === 2 ? 'pineMass' : r.next() < 0.5 ? 'pineA' : 'pineB', nn = norm([out[0] * 0.5, 1, out[2] * 0.5]),
        o = { ao0: 0.42, ao1: 1, bw0: 0.35, bw1: 0.75, fl: 0.2 };
      M.card(tile, b, al, sv, nn, KIND.pine, o);
      if (lod < 2 || j === 0) {
        const up = V.cross(norm(sv), out);
        M.card(tile, b, al, V.mix([0, 0, 0], up, s * 0.5), nn, KIND.pine, { ...o, flip: true });
      }
      if (lod === 0) {
        const d2 = dir(a2 + sd * 0.7, flat * 0.4);
        M.card(
          'pineA',
          add(c, d2, -s * 0.25),
          V.mix([0, 0, 0], d2, s * 0.92),
          [-Math.sin(a2 + sd * 0.7) * s * 0.44, 0.1 * s, Math.cos(a2 + sd * 0.7) * s * 0.44],
          nn,
          KIND.pine,
          o,
        );
      }
    }
  }
  M.ao = 1;
  deadTwigs(M, r, st, y0 * 0.45, y0 * 1.02, [stubs, Math.round(stubs * 0.4), 0][lod], lod, { len: 0.8, beard: 0.1 });
}

/** Birch and aspen: one or more pale stems, rising limbs whose ends droop, leaf sprays hung all over them. */
export function broadleaf(
  M,
  r,
  lod,
  {
    H = 14,
    rad = 0.13,
    stems = 1,
    y0 = 0.32,
    R = 2.9,
    limbs = 32,
    cards = 520,
    size = 1.0,
    bark = BARK.birch,
    kind = KIND.birch,
    tiles = ['birchA', 'birchB'],
    mass = 'birchMass',
    el0 = 0.85,
    droop = 0.9,
    spread = 0.13,
    high = 0.62,
  },
) {
  for (let s = 0; s < stems; s++) {
    const f = stems > 1 ? s / stems : 0, a = f * TAU + r.range(-0.5, 0.5), sc = s ? r.range(0.72, 0.95) : 1, h = H * sc, off = stems > 1 ? 0.16 + rad * 0.8 : 0,
      lean = stems > 1 ? spread : spread * 0.25;
    const st = stem(M, r, {
      H: h, rad: rad * sc, kind: bark, lod, x: Math.cos(a) * off, z: Math.sin(a) * off, leanX: Math.cos(a) * lean, leanZ: Math.sin(a) * lean, bow: 0.014,
      flare: 0.4, taper: 0.85, moss: 0.25,
    });
    const m = Math.round((limbs * [1, 0.62, 0.3][lod]) / Math.sqrt(stems)), tips = [];
    let az = r.range(0, TAU);
    for (let i = 0; i < m; i++) {
      const t = (i + r.range(0, 0.7)) / m, y = h * lerp(y0, 0.97, Math.pow(t, 0.85));
      az += GOLD + r.range(-0.4, 0.4);
      const pr = Math.pow(Math.sin(clamp(lerp(0.2, 0.98, t)) * Math.PI), 0.62), L = R * sc * lerp(0.42, 1, pr) * r.range(0.75, 1.15),
        pts = limb(r, add(st.pos(y), dir(az, 0), st.radius(y) * 0.5), az, el0 + t * 0.25 + r.range(-0.15, 0.15), L, [4, 3, 1][lod], {
          droop: droop * r.range(0.7, 1.2), wob: 0.16,
        }),
        r0 = 0.012 + st.radius(y) * 0.34;
      M.phase = r.next();
      M.tube(
        pts,
        pts.map((_, k) => lerp(r0, 0.006, k / (pts.length - 1))),
        [5, 3, 3][lod],
        lod === 0 && r0 < 0.03 ? BARK.grey : bark,
        { ao0: 0.6, bw1: 0.35 },
      );
      tips.push([pts, L, az, M.phase, t]);
      if (!lod)
        for (let k = 0; k < 2; k++) {
          const u = r.range(0.35, 0.75), p = at(pts, u),
            q = limb(r, p, az + r.sign() * r.range(0.5, 1), 0.35, L * r.range(0.35, 0.55), 2, { droop: 0.8, wob: 0.2 });
          M.tube(q, [0.009, 0.006, 0.003], 3, BARK.grey, { ao0: 0.7, bw0: 0.25, bw1: 0.5 });
          tips.push([q, L * 0.5, az, M.phase, t]);
        }
    }
    const nC = Math.round((cards * [1, 0.5, 0.19][lod] * sc) / Math.pow(stems, 0.72)), cy = h * lerp(y0, 1, 0.48), ry = h * (1 - y0) * 0.55, top = st.pos(cy);
    for (let i = 0; i < nC; i++) {
      const [pts, , az0, ph, t] = tips[i % tips.length], u = Math.pow(r.next(), 0.6), s2 = size * [1, 1.38, 2.0][lod] * r.range(0.75, 1.15),
        c = add(at(pts, u), [r.gauss() * 0.42, r.range(-0.15, 0.2) + s2 * 0.18, r.gauss() * 0.42]);
      if (i % 9 === 0) {
        const q = st.pos(h * r.range(0.9, 0.995));
        c[0] = q[0] + r.gauss() * 0.3;
        c[1] = q[1] + s2 * 0.2;
        c[2] = q[2] + r.gauss() * 0.3;
      }
      const a2 = az0 + r.range(-1.2, 1.2), tilt = r.range(-0.5, 0.95), dn = norm([Math.cos(a2) * tilt, -1, Math.sin(a2) * tilt]), a3 = r.range(0, TAU),
        sv = V.cross(dn, [Math.cos(a3), 0, Math.sin(a3)]), side = V.mix([0, 0, 0], norm(sv), s2 * 0.5), nx = (c[0] - top[0]) / R, ny = (c[1] - cy) / ry,
        nz = (c[2] - top[2]) / R, nn = norm([nx * 1.1, ny * 0.75 + 0.4, nz * 1.1]), depth = clamp(Math.hypot(nx * 0.95, ny, nz * 0.95));
      M.hue = r.next();
      M.phase = ph;
      M.ao = lerp(0.42, 1, smooth(0.15, 0.95, depth)) * lerp(0.78, 1, clamp(t + 0.3));
      const tile = lod && r.next() < [0, 0.3, 0.6][lod] ? mass : r.pick(tiles);
      M.card(tile, c, V.mix([0, 0, 0], dn, s2), side, nn, kind, {
        hang: tile !== mass, flip: r.next() < 0.5, ao0: 0.85, ao1: 1, bw0: 0.35, bw1: 0.8, fl: 0.7, segs: lod === 0 && s2 > 1 ? 2 : 1, bend: r.range(-0.5, 0.5),
      });
      if (lod === 0 && i % 5 === 0)
        M.card(
          r.pick(tiles),
          c,
          V.mix([0, 0, 0], norm([Math.cos(a2), 0.15, Math.sin(a2)]), s2 * 0.9),
          [-Math.sin(a2) * s2 * 0.45, 0, Math.cos(a2) * s2 * 0.45],
          nn,
          kind,
          { hang: true, ao0: 0.8, bw0: 0.3, bw1: 0.8, fl: 0.7 },
        );
    }
    M.ao = 1;
    if (high && !lod) deadTwigs(M, r, st, h * 0.12, h * (y0 + 0.04), 5, 0, { len: 0.5, beard: 0 });
  }
}

/** Old apple tree: short crooked trunk, wide low crown, fruit in autumn. */
export function apple(M, r, lod, { H = 5.2, rad = 0.19, R = 2.7 }) {
  const st = stem(M, r, { H: H * 0.5, rad, kind: BARK.grey, lod: Math.min(lod, 1), bow: 0.05, flare: 0.3, taper: 0.35, top: 0.02, leanX: 0.12, moss: 0.7 }),
    tips = [], n = [9, 7, 5][lod];
  for (let i = 0; i < n; i++) {
    const az = (i / n) * TAU + r.range(-0.3, 0.3), L = R * r.range(0.75, 1.1),
      pts = limb(r, add(st.pos(H * r.range(0.27, 0.42)), [0, 0, 0]), az, r.range(0.55, 1.05), L, [4, 3, 2][lod], { droop: 0.95, wob: 0.35 });
    M.phase = r.next();
    M.tube(
      pts,
      pts.map((_, k) => lerp(rad * 0.42, 0.014, k / (pts.length - 1))),
      [7, 4, 3][lod],
      BARK.grey,
      { ao0: 0.6, bw1: 0.2 },
    );
    tips.push(pts);
    if (lod < 2)
      for (let k = 0; k < 3; k++) {
        const q = limb(r, at(pts, r.range(0.35, 0.8)), az + r.sign() * r.range(0.6, 1.3), r.range(0.1, 0.9), L * 0.45, 2, { droop: 0.6, wob: 0.4 });
        M.tube(q, [0.026, 0.016, 0.006], 3, BARK.grey, { bw0: 0.15, bw1: 0.35 });
        tips.push(q);
      }
  }
  const nC = [330, 150, 34][lod];
  for (let i = 0; i < nC; i++) {
    const pts = tips[i % tips.length], s = 0.78 * [1, 1.45, 2.7][lod] * r.range(0.75, 1.15),
      c = add(at(pts, Math.pow(r.next(), 0.55)), [r.gauss() * 0.35, r.gauss() * 0.3 + 0.2, r.gauss() * 0.35]),
      d = norm([r.gauss(), -0.7 + r.gauss() * 0.7, r.gauss()]), a = r.range(0, TAU), nx = c[0] / R, ny = (c[1] - H * 0.62) / (H * 0.4), nz = c[2] / R,
      dep = clamp(Math.hypot(nx, ny, nz));
    M.hue = r.next();
    M.phase = r.next();
    M.ao = lerp(0.45, 1, dep);
    M.card(
      lod === 2 ? 'leafy' : 'apple',
      c,
      V.mix([0, 0, 0], d, s),
      V.mix([0, 0, 0], norm(V.cross(d, [Math.cos(a), 0.3, Math.sin(a)])), s * 0.5),
      norm([nx, ny * 0.8 + 0.5, nz]),
      KIND.apple,
      { hang: lod < 2, ao0: 0.8, bw0: 0.25, bw1: 0.5, fl: 0.5 },
    );
  }
  M.ao = 1;
  for (let i = 0; i < [46, 26, 0][lod]; i++) {
    const p = add(at(tips[i % tips.length], r.range(0.5, 1)), [r.gauss() * 0.2, -0.12, r.gauss() * 0.2]);
    M.hue = r.range(0.05, 0.3);
    M.ex = 0.9;
    M.ball(p, r.range(0.032, 0.042), lod ? 1 : 2, KIND.paint, { squash: 0.9, bw: 0.4 });
  }
  M.ex = 0;
}

/** Standing dead tree with a snapped top. kind = grey wood or charcoal. */
export function snag(M, r, lod, { H = 10, rad = 0.17, lean = 0.03, kind = BARK.dead, arms = 12, cut = 0.82, twigCards = 8 }) {
  const a = r.range(0, TAU),
    st = stem(M, r, {
      H, rad, kind, lod: lod === 2 ? 2 : lod, leanX: Math.cos(a) * lean, leanZ: Math.sin(a) * lean, bow: 0.012, cut, jag: true, flare: 0.5, taper: 0.7,
      moss: kind === BARK.char ? 0 : 0.4,
    });
  if (lod < 2) M.cap(st.ring, [0, 1, 0], kind === BARK.char ? BARK.char : BARK.wood, -0.25);
  for (let i = 0; i < [arms, Math.round(arms * 0.7), 4][lod]; i++) {
    const y = H * lerp(0.22, cut * 0.96, (i + r.next()) / arms / [1, 0.7, 4 / arms][lod]), az = i * GOLD + r.range(-0.4, 0.4),
      L = r.range(0.3, 1.7) * lerp(1, 0.5, y / H),
      pts = limb(r, add(st.pos(y), dir(az, 0), st.radius(y) * 0.6), az, r.range(-0.25, 0.4), L, lod ? 1 : 5, { droop: r.range(-0.15, 0.5), wob: 0.3 }),
      r0 = 0.012 + rad * 0.07 * Math.min(1.4, L + 0.3);
    M.phase = r.next();
    M.tube(
      pts,
      pts.map((_, k) => lerp(r0, r0 * 0.35 + 0.002, k / (pts.length - 1)) * (lod ? 1 : r.range(0.85, 1.12))),
      lod ? 3 : 5,
      kind,
      { ao0: 0.7, bw1: 0.12 },
    );
    if (i < twigCards && lod < 2 && L > 0.6) {
      M.hue = r.next();
      M.card(
        'snag',
        at(pts, 0.4),
        V.mix([0, 0, 0], dir(az, 0.3), L * 0.9),
        [-Math.sin(az) * L * 0.42, 0.1, Math.cos(az) * L * 0.42],
        [0, 1, 0],
        kind === BARK.char ? KIND.cinder : KIND.twig,
        { ao0: 0.8, bw1: 0.3 },
      );
      if (!lod && kind === BARK.dead && r.next() < 0.5) hangBeard(M, r, at(pts, 0.7), 0.4, az);
    }
  }
}

/** Knee- to head-high young conifer and broadleaf. */
function sapConifer(M, r, lod, { H = 2.1, R = 0.62, kind = KIND.spruce }) {
  spruce(M, r, lod, { H, R, y0: 0.12, rad: 0.032, kind, gap: 0.24, droop: 0.35, steep: 0.85, skirt: 0.22, ragged: 0.2 });
}
function sapBroad(M, r, lod, { H = 2.6, kind = KIND.birch, tiles = ['birchB', 'birchA'], bark = BARK.grey }) {
  for (let s = 0; s < 3; s++) {
    const az = s * 2.1 + r.range(-0.4, 0.4), h = H * r.range(0.65, 1),
      pts = limb(r, [Math.cos(az) * 0.1, -0.2, Math.sin(az) * 0.1], az, 1.36, h, lod ? 2 : 5, { droop: 0.2, wob: 0.1 });
    M.phase = r.next();
    M.tube(
      pts,
      pts.map((_, k) => lerp(0.02, 0.005, k / (pts.length - 1))),
      lod ? 3 : 5,
      bark,
      { ao0: 0.6, bw1: 0.6 },
    );
    const n = [15, 7, 2][lod];
    for (let i = 0; i < n; i++) {
      const u = lerp(0.22, 1.02, i / (n - 1 || 1)), c = at(pts, u), a = i * GOLD + r.next(), sz = lerp(0.75, 0.42, u) * [1, 1.5, 2.6][lod] * r.range(0.8, 1.15),
        d = dir(a, lerp(0.15, 0.9, u));
      M.hue = r.next();
      M.card(
        r.pick(tiles),
        c,
        V.mix([0, 0, 0], d, sz),
        [-Math.sin(a) * sz * 0.5, r.range(-0.12, 0.12), Math.cos(a) * sz * 0.5],
        norm([d[0] * 0.7, 0.8, d[2] * 0.7]),
        kind,
        { hang: true, ao0: lerp(0.5, 0.9, u), bw0: u * 0.5, bw1: 0.4 + u * 0.6, fl: 0.7, segs: lod ? 1 : 2, bend: -0.6 },
      );
    }
  }
}

/** What grows here. imp = row in the impostor atlas, r/H are the trunk radius and height at scale 1. */
const TREES = [
  { id: 'spruceOpen', species: 'spruce', imp: 0, H: 16, r: 0.17, R: 2.7, make: (M, r, l) => spruce(M, r, l, { H: 16, R: 2.7, y0: 0.7, rad: 0.17 }) },
  {
    id: 'spruceTall',
    species: 'spruce',
    imp: 1,
    H: 20,
    r: 0.21,
    R: 2.5,
    make: (M, r, l) => spruce(M, r, l, { H: 20, R: 2.5, y0: 5.2, rad: 0.21, gap: 0.5, bare: 0.25, ragged: 0.2, beard: 0.4 }),
  },
  {
    id: 'spruceYoung',
    species: 'spruce',
    imp: 2,
    H: 7,
    r: 0.085,
    R: 1.5,
    make: (M, r, l) => spruce(M, r, l, { H: 7, R: 1.5, y0: 0.25, rad: 0.085, gap: 0.33, skirt: 0.34 }),
  },
  {
    id: 'blackA',
    species: 'black',
    imp: 3,
    H: 12,
    r: 0.1,
    R: 0.95,
    make: (M, r, l) =>
      spruce(M, r, l, {
        H: 12, R: 0.95, y0: 2.3, rad: 0.1, kind: KIND.black, gap: 0.42, droop: 0.95, steep: 0.35, bare: 0.4, ragged: 0.34, club: 0.95, beard: 0.6, pow: 0.42,
        skirt: 0.55,
      }),
  },
  {
    id: 'blackB',
    species: 'black',
    imp: 4,
    H: 9,
    r: 0.08,
    R: 0.8,
    make: (M, r, l) =>
      spruce(M, r, l, {
        H: 9, R: 0.8, y0: 0.8, rad: 0.08, kind: KIND.black, gap: 0.36, droop: 1.05, steep: 0.3, bare: 0.3, ragged: 0.4, club: 1.2, beard: 0.5, pow: 0.5,
        skirt: 0.55,
      }),
  },
  { id: 'pineRed', species: 'pine', imp: 5, H: 22, r: 0.26, R: 3.3, make: (M, r, l) => pine(M, r, l, { H: 22, y0: 12, rad: 0.26, R: 3.3 }) },
  {
    id: 'pineWhite',
    species: 'pine',
    imp: 6,
    H: 24,
    r: 0.31,
    R: 4.4,
    make: (M, r, l) => pine(M, r, l, { H: 24, y0: 9.5, rad: 0.31, R: 4.4, limbs: 38, flat: 0.45, tuft: 1.25, crown: 0.85 }),
  },
  {
    id: 'pineJack',
    species: 'pine',
    imp: 7,
    H: 14,
    r: 0.16,
    R: 2.5,
    make: (M, r, l) => pine(M, r, l, { H: 14, y0: 5, rad: 0.16, R: 2.5, limbs: 34, flat: 0.6, tuft: 1.0, crooked: 0.22, stubs: 16, crown: 0.9 }),
  },
  { id: 'birchA', species: 'birch', imp: 8, H: 15, r: 0.14, R: 3, make: (M, r, l) => broadleaf(M, r, l, { H: 15, rad: 0.14, R: 3 }) },
  {
    id: 'birchClump',
    species: 'birch',
    imp: 9,
    H: 13.5,
    r: 0.13,
    R: 2.5,
    make: (M, r, l) => broadleaf(M, r, l, { H: 13.5, rad: 0.12, stems: 3, R: 2.4, spread: 0.17, limbs: 32, cards: 540 }),
  },
  {
    id: 'birchYoung',
    species: 'birch',
    imp: 10,
    H: 8,
    r: 0.06,
    R: 1.35,
    make: (M, r, l) => broadleaf(M, r, l, { H: 8, rad: 0.06, R: 1.35, y0: 0.26, limbs: 20, cards: 250, size: 0.82, bark: BARK.birch }),
  },
  {
    id: 'aspenA',
    species: 'aspen',
    imp: 11,
    H: 17,
    r: 0.15,
    R: 2.2,
    make: (M, r, l) =>
      broadleaf(M, r, l, {
        H: 17, rad: 0.15, R: 2.2, y0: 0.48, bark: BARK.aspen, kind: KIND.aspen, tiles: ['aspen'], mass: 'leafy', droop: 0.5, el0: 0.7, spread: 0.05, cards: 420,
      }),
  },
  {
    id: 'aspenB',
    species: 'aspen',
    imp: 12,
    H: 12,
    r: 0.1,
    R: 1.7,
    make: (M, r, l) =>
      broadleaf(M, r, l, {
        H: 12, rad: 0.1, R: 1.7, y0: 0.4, bark: BARK.aspen, kind: KIND.aspen, tiles: ['aspen'], mass: 'leafy', droop: 0.5, el0: 0.75, spread: 0.08, cards: 320,
        size: 0.9,
      }),
  },
  { id: 'apple', species: 'apple', imp: 13, H: 5.2, r: 0.19, R: 2.9, make: (M, r, l) => apple(M, r, l, {}) },
  { id: 'snagA', species: 'snag', imp: 14, H: 11, r: 0.17, R: 1.4, make: (M, r, l) => snag(M, r, l, {}) },
  {
    id: 'snagB',
    species: 'snag',
    imp: 14,
    H: 7,
    r: 0.21,
    R: 1,
    make: (M, r, l) => snag(M, r, l, { H: 8, rad: 0.21, arms: 7, cut: 0.72, lean: 0.06, twigCards: 3 }),
  },
  {
    id: 'burntA',
    species: 'burnt',
    imp: 15,
    H: 12,
    r: 0.15,
    R: 1.2,
    make: (M, r, l) => snag(M, r, l, { H: 13, rad: 0.15, kind: BARK.char, arms: 15, cut: 0.88, twigCards: 5 }),
  },
  {
    id: 'burntB',
    species: 'burnt',
    imp: 15,
    H: 9,
    r: 0.17,
    R: 1.4,
    make: (M, r, l) => snag(M, r, l, { H: 11, rad: 0.17, kind: BARK.char, arms: 9, cut: 0.72, lean: 0.2, twigCards: 3 }),
  },
  { id: 'sapSpruce', species: 'spruce', imp: 2, H: 2.1, r: 0.03, R: 0.62, sap: true, make: (M, r, l) => sapConifer(M, r, l, {}) },
  { id: 'sapPine', species: 'pine', imp: 2, H: 2.4, r: 0.035, R: 0.6, sap: true, make: (M, r, l) => sapConifer(M, r, l, { H: 2.4, R: 0.6, kind: KIND.black }) },
  { id: 'sapBirch', species: 'birch', imp: 10, H: 2.6, r: 0.025, R: 0.7, sap: true, make: (M, r, l) => sapBroad(M, r, l, {}) },
  {
    id: 'sapAspen',
    species: 'aspen',
    imp: 10,
    H: 2.9,
    r: 0.025,
    R: 0.7,
    sap: true,
    make: (M, r, l) => sapBroad(M, r, l, { H: 2.9, kind: KIND.aspen, tiles: ['aspen'], bark: BARK.aspen }),
  },
];
export const TREE = Object.fromEntries(TREES.map((t, i) => [t.id, i]));
/** How many of them have their picture taken for the distance: one row each, see `imp` above. */
export const IMPOSTORS = 16;

/** Tree number i at one level. Every level grows from the same seed. */
function grow(M, i, level) {
  M.begin();
  TREES[i].make(M, new RNG(500 + i * 17), level);
  M.ao = 1;
  M.ex = 0;
  M.hue = 0.5;
  return M.end();
}
/** Sorts the quads of one model so that its bare wood comes first, and returns that part. */
function woodFirst(d, { off, n }) {
  const was = d.slice(off * 32, (off + n) * 32), wood = [], rest = [];
  for (let q = 0; q < n; q++) (was[q * 32 + 7] < 8 ? wood : rest).push(q);
  [...wood, ...rest].forEach((q, i) => d.set(was.subarray(q * 32, q * 32 + 32), (off + i) * 32));
  return { off, n: wood.length };
}
/** Builds every tree at the two simpler levels. Returns [{lod: [{off, n} x3], trunk, wide, tall, ...}]: trunk = the bare wood the simplest level starts with,
 *  wide and tall = the half width and height a picture of the tree needs. */
export function growTrees(M) {
  return TREES.map((t, i) => {
    const lod = [{ off: 0, n: 0 }, grow(M, i, 1), grow(M, i, 2)], { off, n } = lod[1], d = M.data;
    let wide = 0, tall = 0;
    for (let k = off * 32; k < (off + n) * 32; k += 8) {
      wide = Math.max(wide, Math.hypot(d[k], d[k + 2]));
      tall = Math.max(tall, d[k + 1]);
    }
    return { ...t, lod, trunk: woodFirst(d, lod[2]), wide: wide * 1.02, tall: tall * 1.02 };
  });
}
/** Adds the arm's-length level, two thirds of all model data. The low tier never shows it. */
export function growNear(M, lib) {
  lib.forEach((t, i) => {
    t.lod[0] = grow(M, i, 0);
  });
}
