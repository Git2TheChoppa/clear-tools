// Everything lower than a tree: ferns, berries, thickets, reeds, flowers, mushrooms, fallen logs, stumps, root plates and granite.
// Each builder makes one plant at a level of detail (0 near, 1 far). M.ex on a leaf card is the point at which a hungry moose has eaten it.
import { RNG, TAU, clamp, lerp, noise2 } from '../../core/math.js';
import { V, KIND } from './mesher.js';
import { BARK } from './bark.js';

const { add, norm, dir, mix, cross } = V, GOLD = 2.39996, scale = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
/** Upright card standing at p, leaning outward along az by `lean` radians. */
function stand(M, tile, p, az, w, h, lean, kind, o = {}) {
  const up = [Math.cos(az) * Math.sin(lean), Math.cos(lean), Math.sin(az) * Math.sin(lean)];
  M.card(tile, p, scale(up, h), [-Math.sin(az) * w * 0.5, 0, Math.cos(az) * w * 0.5], norm([Math.cos(az) * 0.5, 0.9, Math.sin(az) * 0.5]), kind, {
    ao0: 0.35, ao1: 1, bw1: 0.5, fl: 0.35, ...o,
  });
}
/** A few upright cards crossing at one spot: the cheap version of any small bush. */
function cross3(M, r, tile, w, h, kind, n = 3, o = {}) {
  for (let i = 0; i < n; i++) {
    M.hue = r.next();
    M.phase = r.next();
    stand(M, tile, [r.gauss() * 0.05, -0.04, r.gauss() * 0.05], (i / n) * Math.PI + r.range(-0.2, 0.2), w, h * r.range(0.9, 1.08), r.range(-0.12, 0.12), kind, {
      flip: r.next() < 0.5, ...o,
    });
  }
}
const eat = (M, r) => {
  M.ex = r.range(0.04, 1);
};

function fern(M, r, lod) {
  if (lod) {
    cross3(M, r, 'fernSide', 1.4, 0.8, KIND.fern, 3);
    return;
  }
  const n = 13;
  for (let i = 0; i < n; i++) {
    const az = i * GOLD + r.range(-0.2, 0.2), L = r.range(0.62, 0.98), el = r.range(0.85, 1.4), p = dir(az, 0).map((q) => q * 0.03);
    M.hue = r.next();
    M.phase = r.next();
    const d = dir(az, el);
    M.card('fern', p, scale(d, L), [-Math.sin(az) * L * 0.185, r.range(-0.05, 0.05), Math.cos(az) * L * 0.185], [0, 1, 0], KIND.fern, {
      lie: true, segs: 5, bend: -r.range(0.85, 1.6), ao0: 0.3, ao1: 1, bw1: 0.55, fl: 0.3,
    });
  }
}
function berryBush(M, r, lod) {
  if (lod) {
    cross3(M, r, 'berry', 0.95, 0.42, KIND.berry, 3);
    return;
  }
  for (let i = 0; i < 14; i++) {
    // every other sprig leans far over, so the bush is closed when you look down on it
    const a = i * GOLD, flat = i % 2, d = Math.sqrt(i / 14) * (flat ? 0.2 : 0.36);
    M.hue = r.next();
    M.phase = r.next();
    eat(M, r);
    stand(
      M,
      'berry',
      [Math.cos(a) * d, flat ? 0.05 : -0.03, Math.sin(a) * d],
      a + r.range(-0.7, 0.7),
      r.range(0.42, 0.62),
      r.range(0.28, 0.42),
      flat ? r.range(0.8, 1.25) : r.range(0.05, 0.45),
      KIND.berry,
      { flip: r.next() < 0.5, ao0: 0.4, bw1: 0.25 },
    );
  }
  M.ex = 0;
}
function shrub(M, r, lod) {
  if (lod) {
    cross3(M, r, 'shrub', 1.25, 0.95, KIND.shrub, 3);
    return;
  }
  for (let i = 0; i < 12; i++) {
    const a = i * GOLD, d = Math.sqrt(i / 12) * 0.34;
    M.hue = r.next();
    M.phase = r.next();
    eat(M, r);
    stand(
      M,
      'shrub',
      [Math.cos(a) * d, -0.04, Math.sin(a) * d],
      a + r.range(-0.6, 0.6),
      r.range(0.62, 0.9),
      r.range(0.6, 0.98),
      r.range(0.05, 0.5),
      KIND.shrub,
      { flip: r.next() < 0.5, ao0: 0.3, bw1: 0.4 },
    );
  }
  M.ex = 0;
}
function bunchberry(M, r, lod) {
  const n = lod ? 4 : 9;
  for (let i = 0; i < n; i++) {
    const a = i * GOLD, d = Math.sqrt((i + 0.3) / n) * 0.36, s = r.range(0.085, 0.13) * (lod ? 1.5 : 1), y = r.range(0.05, 0.1), t = r.range(0, TAU);
    M.hue = r.next();
    M.card(
      'bunch',
      [Math.cos(a) * d - Math.cos(t) * s, y, Math.sin(a) * d - Math.sin(t) * s],
      [Math.cos(t) * s * 2, r.gauss() * 0.02, Math.sin(t) * s * 2],
      [-Math.sin(t) * s, r.gauss() * 0.02, Math.cos(t) * s],
      [0, 1, 0],
      KIND.bunch,
      { ao0: 0.9, bw1: 0 },
    );
  }
}
function tussock(M, r, lod) {
  if (lod) {
    cross3(M, r, 'sedge', 1.05, 0.72, KIND.reed, 3);
    return;
  }
  for (let i = 0; i < 9; i++) {
    const a = i * GOLD;
    M.hue = r.next();
    M.phase = r.next();
    stand(M, 'sedge', [Math.cos(a) * 0.07, -0.04, Math.sin(a) * 0.07], a, r.range(0.75, 1.0), r.range(0.55, 0.8), r.range(0.05, 0.62), KIND.reed, {
      flip: r.next() < 0.5, segs: 2, bend: -r.range(0, 0.5), ao0: 0.25, bw1: 0.55,
    });
  }
}
function cattails(M, r, lod) {
  const n = lod ? 3 : 9;
  for (let i = 0; i < n; i++) {
    const a = i * GOLD, d = lod ? 0.12 : Math.sqrt(i / n) * 0.5, h = r.range(1.45, 2.05);
    M.hue = r.next();
    M.phase = r.next();
    stand(M, 'cattail', [Math.cos(a) * d, -0.55, Math.sin(a) * d], a + r.range(-0.5, 0.5), h * (lod ? 0.75 : 0.5), h + 0.5, r.range(-0.03, 0.12), KIND.reed, {
      flip: r.next() < 0.5, segs: lod ? 1 : 2, bend: r.range(-0.15, 0.15), ao0: 0.35, bw1: 0.75,
    });
  }
}
function fireweed(M, r, lod) {
  const n = lod ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const a = i * GOLD, d = Math.sqrt(i / n) * 0.42, h = r.range(0.85, 1.45), p = [Math.cos(a) * d, -0.03, Math.sin(a) * d], az = r.range(0, TAU);
    eat(M, r);
    for (let k = 0; k < (lod ? 1 : 2); k++) {
      M.hue = r.next();
      M.phase = i / n;
      stand(M, 'fireweed', p, az + k * 1.57, h * 0.42, h, r.range(-0.06, 0.12), KIND.fireweed, { flip: r.next() < 0.5, ao0: 0.45, bw1: 0.8 });
    }
  }
  M.ex = 0;
}
/** Head-high clump of wands, bare and grey in winter. */
function willow(M, r, lod) {
  if (lod === 2) {
    cross3(M, r, 'leafy', 2.9, 2.35, KIND.willow, 3);
    return;
  }
  const n = lod ? 12 : 22;
  for (let i = 0; i < n; i++) {
    const az = i * GOLD + r.range(-0.3, 0.3), h = r.range(1.5, 2.5), el = r.range(0.95, 1.42),
      p = [Math.cos(az) * r.range(0.02, 0.3), -0.12, Math.sin(az) * r.range(0.02, 0.3)], pts = [p];
    let e = el;
    for (let k = 0; k < 4; k++) {
      pts.push(add(pts[k], dir(az, e), h / 4));
      e -= r.range(0, 0.17);
    }
    M.phase = r.next();
    M.tube(
      (lod ? [0, 2, 4] : [0, 1, 3, 4]).map((k) => pts[k]),
      lod ? [0.016, 0.011, 0.004] : [0.017, 0.013, 0.007, 0.003],
      3,
      BARK.grey,
      { ao0: 0.45, ao1: 1, bw1: 0.75 },
    );
    const m = lod ? 5 : 10;
    for (let k = 0; k < m; k++) {
      const t = lerp(0.16, 1, (k + r.next() * 0.5) / m), q = Math.min(3, Math.floor(t * 4)), c = mix(pts[q], pts[q + 1], t * 4 - q),
        a2 = az + (k % 2 ? 1 : -1) * r.range(0.35, 1.3), L = lerp(0.8, 0.5, t) * (lod ? 1.45 : 1) * r.range(0.8, 1.15), d = dir(a2, r.range(0.35, 1.0));
      M.hue = r.next();
      eat(M, r);
      M.card(
        'willow',
        c,
        scale(d, L),
        [-Math.sin(a2) * L * 0.2, r.range(-0.07, 0.07), Math.cos(a2) * L * 0.2],
        norm([Math.cos(a2) * 0.6, 0.8, Math.sin(a2) * 0.6]),
        KIND.willow,
        { lie: true, segs: lod ? 1 : 2, bend: -r.range(0.2, 0.8), ao0: lerp(0.4, 0.9, t), ao1: lerp(0.6, 1, t), bw0: t * 0.6, bw1: 0.3 + t * 0.6, fl: 0.6 },
      );
    }
  }
  M.ex = 0;
}
/** Suckers coming up around old aspens: straight switches with big leaves. */
function shoots(M, r, lod) {
  const n = lod ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const az = i * GOLD, d = Math.sqrt(i / n) * 0.5, h = r.range(1.1, 1.95), p = [Math.cos(az) * d, -0.1, Math.sin(az) * d],
      q = add(p, dir(az, r.range(1.3, 1.5)), h);
    M.phase = r.next();
    M.tube([p, mix(p, q, 0.5), q], [0.011, 0.008, 0.003], 3, BARK.aspen, { ao0: 0.5, bw1: 0.8 });
    const m = lod ? 3 : 7;
    for (let k = 0; k < m; k++) {
      const t = lerp(0.2, 0.98, k / (m - 1)), a = k * GOLD + i, s = lerp(0.52, 0.34, t) * (lod ? 1.5 : 1) * r.range(0.8, 1.2), v = dir(a, lerp(-0.1, 0.7, t));
      M.hue = r.next();
      eat(M, r);
      M.card(
        'aspen',
        mix(p, q, t),
        scale(v, s),
        [-Math.sin(a) * s * 0.5, r.range(-0.08, 0.08), Math.cos(a) * s * 0.5],
        norm([v[0] * 0.6, 0.85, v[2] * 0.6]),
        KIND.aspen,
        { hang: true, ao0: lerp(0.5, 0.95, t), bw0: t * 0.6, bw1: 0.3 + t * 0.6, fl: 0.7 },
      );
    }
  }
  M.ex = 0;
}
function lilies(M, r, lod) {
  for (let i = 0; i < (lod ? 2 : 4); i++) {
    const a = i * GOLD, d = i ? r.range(0.5, 0.95) : 0, s = r.range(0.45, 0.62) * (lod ? 1.25 : 1), t = r.range(0, TAU);
    M.hue = r.next();
    eat(M, r);
    M.card(
      'lily',
      [Math.cos(a) * d - Math.cos(t) * s, 0.012 + i * 0.004, Math.sin(a) * d - Math.sin(t) * s],
      [Math.cos(t) * s * 2, 0, Math.sin(t) * s * 2],
      [-Math.sin(t) * s, 0, Math.cos(t) * s],
      [0, 1, 0],
      KIND.lily,
      { ao0: 1, bw1: 0 },
    );
  }
  if (!lod)
    for (let i = 0; i < 2; i++) {
      const p = [r.range(-0.7, 0.7), 0.05, r.range(-0.7, 0.7)], s = 0.085;
      eat(M, r);
      for (let k = 0; k < 3; k++) {
        const t = (k / 3) * Math.PI;
        M.card(
          'flower',
          [p[0] - Math.cos(t) * s, p[1] + (k ? 0.02 : 0), p[2] - Math.sin(t) * s],
          [Math.cos(t) * s * 2, k ? 0.03 * (k - 1.5) : 0, Math.sin(t) * s * 2],
          [-Math.sin(t) * s, k ? 0.05 : 0, Math.cos(t) * s],
          [0, 1, 0],
          KIND.flower,
          {},
        );
      }
    }
  M.ex = 0;
}
function pondweed(M, r, lod) {
  for (let i = 0; i < (lod ? 2 : 6); i++) {
    const a = i * GOLD;
    M.hue = r.next();
    M.phase = r.next();
    eat(M, r);
    stand(M, 'pondweed', [Math.cos(a) * 0.3, -0.75, Math.sin(a) * 0.3], a, 0.75, 0.85, r.range(-0.2, 0.3), KIND.pondweed, { bw1: 0.35, fl: 0.2 });
  }
  M.ex = 0;
}
function mushrooms(M, r, lod) {
  const n = lod ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const a = i * GOLD, d = i ? r.range(0.08, 0.3) : 0, s = r.range(0.035, 0.075) * (i ? 1 : 1.25), h = s * r.range(1.3, 2),
      p = [Math.cos(a) * d, 0, Math.sin(a) * d], q = add(p, [r.gauss() * 0.015, h, r.gauss() * 0.015]);
    M.ex = r.range(0.05, 1);
    M.hue = 0.9;
    M.tube([add(p, [0, -0.05, 0]), mix(p, q, 0.5), q], [s * 0.36, s * 0.28, s * 0.3], lod ? 4 : 7, KIND.paint, { ao0: 0.4, ao1: 0.7 });
    M.hue = i % 3 === 2 ? 0.7 : 0.5;
    M.ball(q, s, lod ? 1 : 3, KIND.paint, { squash: 0.62, below: 0.25 });
  }
  M.hue = 0.5;
  M.ex = 0;
}
/** Dead spruce pole hung with old man's beard. What there is to eat in February. */
function lichenPole(M, r, lod) {
  const h = 2.6,
    p = [
      [0, -0.3, 0],
      [0.04, 0.9, 0.02],
      [0.1, 1.8, -0.03],
      [0.12, h, 0.02],
    ];
  M.ex = 0.4;
  M.tube(p, [0.055, 0.045, 0.03, 0.01], lod ? 4 : 8, BARK.dead, { flare: 0.4, ao0: 0.5 });
  const n = lod ? 7 : 16;
  for (let i = 0; i < n; i++) {
    const y = lerp(0.6, 2.4, i / n), az = i * GOLD, L = r.range(0.35, 0.8), a = mix(p[1], p[2], (y - 0.9) / 0.9),
      b = add([a[0], y, a[2]], dir(az, r.range(-0.2, 0.3)), L);
    M.ex = 0;
    M.phase = r.next();
    if (!lod) M.tube([[a[0], y, a[2]], b], [0.011, 0.004], 3, BARK.dead, { bw1: 0.15 });
    for (let k = 0; k < (lod ? 1 : 2); k++) {
      const q = mix([a[0], y, a[2]], b, r.range(0.35, 0.95)), s = r.range(0.25, 0.5) * (lod ? 1.5 : 1), t = az + r.range(-0.6, 0.6);
      eat(M, r);
      M.hue = r.next();
      M.card('lichen', add(q, [0, 0.02, 0]), [0, -s, 0], [Math.cos(t) * s * 0.24, 0, Math.sin(t) * s * 0.24], [Math.sin(t), 0.25, -Math.cos(t)], KIND.beard, {
        hang: true, ao0: 0.8, bw0: 0.15, bw1: 0.7, fl: 0.3,
      });
    }
  }
  M.ex = 0;
}
function windfalls(M, r, lod) {
  const n = lod ? 8 : 17;
  for (let i = 0; i < n; i++) {
    const a = i * GOLD, d = Math.sqrt(i / n) * 0.75 * r.range(0.8, 1.2), s = r.range(0.031, 0.041);
    M.hue = r.range(0.03, 0.34);
    M.ex = r.range(0.04, 1);
    M.ball([Math.cos(a) * d, s * 0.7, Math.sin(a) * d], s, lod ? 1 : 2, KIND.paint, { squash: 0.9, ao: 0.85 });
  }
  M.ex = 0;
}
/** Knee-high spruce, a few years old. */
function seedling(M, r, lod) {
  if (lod) {
    for (let i = 0; i < 3; i++) {
      const a = i * 1.05 + 0.2;
      M.hue = r.next();
      M.card(
        i % 2 ? 'spruceA' : 'spruceB',
        [0, -0.06, 0],
        [0, 1.1, 0],
        [Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36],
        [Math.sin(a) * 0.6, 0.7, -Math.cos(a) * 0.6],
        KIND.spruce,
        { lie: true, ao0: 0.55 },
      );
    }
    return;
  }
  M.tube(
    [
      [0, -0.1, 0],
      [0.01, 0.5, 0],
      [0, 0.98, 0.01],
    ],
    [0.013, 0.009, 0.003],
    4,
    BARK.spruce,
    { ao0: 0.5, bw1: 0.2 },
  );
  for (let k = 0; k < 6; k++) {
    const t = k / 6, y = 0.1 + t * 0.78, n = k > 4 ? 4 : 5;
    for (let i = 0; i < n; i++) {
      const az = k * 1.9 + (i / n) * TAU + r.range(-0.3, 0.3), L = lerp(0.46, 0.13, t) * r.range(0.8, 1.15), d = dir(az, lerp(0.12, 0.8, t)), p = [0, y, 0];
      M.hue = r.next();
      M.phase = r.next();
      M.ao = lerp(0.6, 1, t);
      M.spray(r.next() < 0.6 ? 'spruceA' : 'spruceB', [p, add(add(p, d, L * 0.55), [0, -0.02, 0]), add(p, d, L)], L * 0.36, 0.35, dir(az, 0.4), KIND.spruce, {
        ao0: 0.5, bw1: 0.3, flip: r.next() < 0.5,
      });
    }
  }
  M.ao = 1;
  for (const a of [0.3, 1.9])
    M.card('spruceB', [0, 0.78, 0], [0, 0.3, 0], [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], [Math.sin(a), 0.4, -Math.cos(a)], KIND.spruce, {
      lie: true, ao0: 0.8,
    });
}
/** Twigs and small dead branches lying about. */
function litter(M, r) {
  for (let i = 0; i < 3; i++) {
    const a = r.range(0, TAU), s = r.range(0.25, 0.55), p = [r.gauss() * 0.5, 0.025 + i * 0.008, r.gauss() * 0.5];
    M.hue = r.next();
    M.card(
      'twig',
      p,
      [Math.cos(a) * s * 2, r.range(0, 0.06), Math.sin(a) * s * 2],
      [-Math.sin(a) * s, r.range(-0.03, 0.05), Math.cos(a) * s],
      [0, 1, 0],
      KIND.twig,
      { ao0: 0.6, bw1: 0 },
    );
  }
  const a = r.range(0, TAU), L = r.range(0.7, 1.5), p = [r.gauss() * 0.3, 0.02, r.gauss() * 0.3];
  M.ex = 0.4;
  M.tube(
    [p, add(p, [Math.cos(a) * L * 0.5, 0.05, Math.sin(a) * L * 0.5]), add(p, [Math.cos(a + 0.15) * L, 0.02, Math.sin(a + 0.15) * L])],
    [0.024, 0.02, 0.008],
    4,
    BARK.dead,
    { ao0: 0.6, ao1: 0.6 },
  );
  M.ex = 0;
}

/** Fallen trunk along +X, half sunk into the moss, with snapped branches. */
const log = (L, rad, bark, moss, branches) => (M, r, lod) => {
  const n = lod ? 3 : 9, pts = [], rr = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([lerp(-L / 2, L / 2, t), rad * 0.62 + Math.sin(t * 5 + 1) * rad * 0.16, Math.sin(t * 3.7) * rad * 0.35]);
    rr.push(rad * lerp(1, 0.7, t) * (1 + (lod ? 0 : r.range(-0.05, 0.05))));
  }
  M.ex = moss;
  const sides = lod ? 6 : 14, jag = Array.from({ length: sides }, () => r.range(-0.08, 0.3));
  const e = M.tube(pts, rr, sides, bark, { ao0: 0.85, ao1: 0.85, jag });
  M.cap(e, [1, 0, 0], BARK.wood, -0.06);
  const s = M.tube([pts[0], add(pts[0], [-0.05, 0, 0])], [rr[0], rr[0] * 0.94], sides, bark, { ao0: 0.85, ao1: 0.8 });
  M.cap(s, [-1, 0, 0], BARK.wood, 0);
  for (let i = 0; i < (lod ? 0 : branches); i++) {
    const t = r.range(0.15, 0.95), a = r.range(-0.4, 3.5), p = add(mix(pts[0], pts[n], t), [0, Math.sin(a) * rad * 0.7, Math.cos(a) * rad * 0.7]),
      q = add(p, [r.range(0.1, 0.5), Math.sin(a) * r.range(0.2, 0.8), Math.cos(a) * r.range(0.2, 0.8)]);
    M.ex = moss * 0.4;
    M.tube([p, mix(p, q, 0.5), q], [0.035, 0.027, 0.014], 5, bark === BARK.birch ? BARK.grey : bark, { ao0: 0.6 });
  }
  M.ex = 0;
};
/** Stump. cut = flat saw cut, otherwise broken off with teeth about `tooth` tall round a sunken, torn middle. core = wood inside. */
const stump =
  (h, rad, bark, cut, tooth = rad, core = BARK.wood) =>
  (M, r, lod) => {
    const sides = lod ? 7 : 20, k = r.range(0, TAU),
      jag = cut
        ? null
        : Array.from(
            { length: sides },
            (_, i) =>
              tooth * (0.75 * Math.sin((i / sides) * TAU + k) + 0.35 * Math.sin((i / sides) * TAU * 3 + k * 2) + (i % 2 ? r.range(-0.55, 0) : r.range(0, 0.7))),
          );
    M.ex = cut ? 0.65 : 0.3;
    const ys = lod ? [-0.4, 0, h] : [-0.4, 0, h * 0.25, h * 0.55, h];
    const ring = M.tube(
      ys.map((y) => [0, y, 0]),
      ys.map((y) => rad * (1 - 0.12 * Math.max(0, y / h))),
      sides,
      bark,
      { flare: 0.7, ao0: 0.45, jag },
    );
    M.ex = 0;
    if (cut) return M.cap(ring, [0, 1, 0], BARK.wood);
    const inner = ring.map((p) => [p[0] * 0.7, lerp(p[1], h, 0.55) - tooth * r.range(0.25, 0.75), p[2] * 0.7]);
    inner[sides] = inner[0];
    for (let i = 0; i < sides; i++) {
      const o = [ring[i][0], 0.7 * rad, ring[i][2]].map((v) => v / rad), n = norm([-o[0] * 0.6, 0.8, -o[2] * 0.6]);
      M.quad(
        inner[i + 1],
        inner[i],
        ring[i + 1],
        ring[i],
        n,
        n,
        n,
        n,
        [(i + 1) / sides / 4, 0, i / sides / 4, 0, (i + 1) / sides / 4, 0.008, i / sides / 4, 0.008],
        core,
        [0.5, 0.5, 0.95, 0.95],
      );
    }
    M.ao = 0.62;
    M.cap(inner, [0, 1, 0], core, -tooth * 0.4);
    M.ao = 1;
    if (!lod)
      for (let i = 0; i < 7; i++) {
        const a = r.range(0, TAU), d = rad * r.range(0.35, 0.85), w = rad * r.range(0.06, 0.16), t = a + 1.57 + r.range(-0.4, 0.4),
          p = [Math.cos(a) * d, h - tooth * 0.6, Math.sin(a) * d], q = add(p, [r.gauss() * 0.04, tooth * r.range(0.9, 2), r.gauss() * 0.04]),
          s = [Math.cos(t) * w, 0, Math.sin(t) * w], n = [-Math.sin(t), 0.3, Math.cos(t)];
        M.quad(
          add(p, s, -1),
          add(p, s),
          add(q, s, -0.12),
          add(q, s, 0.12),
          n,
          n,
          n,
          n,
          [0, 0, w / 1.6, 0, w * 0.27, 0.02, w * 0.36, 0.02],
          core,
          [0.55, 0.55, 1, 1],
        );
      }
  };
/** The upturned foot of a blown-down tree: a disc of earth and roots, its trunk lying behind. */
function rootPlate(M, r, lod) {
  const R = 1.15, c = [0, 0.85, 0];
  M.ex = 0.5;
  const n = lod ? 9 : 18, m = lod ? 2 : 4,
    at = (i, j) => {
      const a = (i / n) * TAU, d = (j / m) * R * (0.78 + 0.22 * Math.sin(a * 3 + 1) + 0.12 * noise2(a * 2.3, 4));
      return [(1 - (j / m) ** 2) * -0.42 + noise2(a * 1.7 + j, j * 1.3) * 0.12, c[1] + Math.sin(a) * d, Math.cos(a) * d];
    };
  const nn = (p) => norm([-1, (p[1] - c[1]) * 0.7, p[2] * 0.7]);
  M.hue = 0.5;
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const a = at(i, j), b = at((i + 1) % n, j), p = at(i, j + 1), q = at((i + 1) % n, j + 1);
      M.quad(
        a,
        b,
        p,
        q,
        nn(a),
        nn(b),
        nn(p),
        nn(q),
        [i / n / 4, j / m / 20, (i + 1) / n / 4, j / m / 20, i / n / 4, (j + 1) / m / 20, (i + 1) / n / 4, (j + 1) / m / 20],
        BARK.grey,
        0.45,
      );
    }
  for (let i = 0; i < (lod ? 5 : 15); i++) {
    const a = i * GOLD, d = R * r.range(0.35, 0.8), p = [-0.25, c[1] + Math.sin(a) * d, Math.cos(a) * d], L = r.range(0.4, 1.0),
      q = add(p, [r.range(-0.35, 0.1), Math.sin(a) * L, Math.cos(a) * L]);
    if (q[1] < -0.2) continue;
    M.tube([p, add(mix(p, q, 0.5), [r.range(-0.15, 0), 0.05, 0]), q], [0.055, 0.035, 0.008], lod ? 3 : 5, BARK.grey, { ao0: 0.5, ao1: 0.9 });
  }
  const pts = [
    [-0.15, 0.85, 0],
    [1.4, 0.72, 0.03],
    [3.4, 0.5, 0.1],
    [5.6, 0.3, 0.05],
  ];
  M.ex = 0.7;
  const e = M.tube(pts, [0.3, 0.24, 0.2, 0.16], lod ? 6 : 13, BARK.spruce, { ao0: 0.6, ao1: 0.85, jag: Array.from({ length: 13 }, () => r.range(-0.1, 0.35)) });
  M.cap(e, [1, 0, 0], BARK.wood, -0.1);
  M.ex = 0;
}
/** Boulder: something between a ball and a block, lumpy, then split along a few planes, the way granite breaks. */
const rock =
  (seed, sx, sy, sz, cuts, { rough = 0.15, square = 3, at = [0, 0, 0], yaw = 0, tilt = 0 } = {}) =>
  (M, r, lod, res = [10, 4, 2]) => {
    const q = new RNG(seed),
      P = Array.from({ length: cuts }, () => {
        const n = norm([q.gauss(), q.gauss() * 0.8 + 0.25, q.gauss()]);
        return [n, q.range(0.62, 0.94)];
      }),
      o = q.range(0, 90), cy = Math.cos(yaw), sn = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt),
      turn = ([x, y, z]) => {
        const X = x * ct - y * st;
        return [X * cy + z * sn, x * st + y * ct, z * cy - X * sn];
      };
    const shape = (d) => {
      const c = (Math.abs(d[0]) ** square + Math.abs(d[1]) ** square + Math.abs(d[2]) ** square) ** (-1 / square),
        n = noise2(d[0] * 1.3 + o, d[2] * 1.3 + d[1] * 1.7) + 0.5 * noise2(d[0] * 3.1 - o, d[2] * 3.1 + d[1] * 2.7);
      let p = scale(d, c * (0.9 + rough * n));
      for (const [n, w] of P) {
        const e = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - w;
        if (e > 0) p = add(p, n, -e * 0.96);
      }
      p = scale(p, 1 + 0.035 * noise2(d[0] * 7 + o, d[2] * 7 - d[1] * 6));
      return turn([p[0] * sx, p[1] * sy, p[2] * sz]);
    };
    const N = res[lod],
      F = [
        [0, 1, 2, 1],
        [0, 1, 2, -1],
        [1, 2, 0, 1],
        [1, 2, 0, -1],
        [2, 0, 1, 1],
        [2, 0, 1, -1],
      ];
    for (const [a, b, ax, s] of F) {
      const g = [];
      for (let j = 0; j <= N; j++)
        for (let i = 0; i <= N; i++) {
          const e = [0, 0, 0];
          e[a] = Math.tan(((i / N) * 2 - 1) * 0.7854);
          e[b] = Math.tan(((j / N) * 2 - 1) * 0.7854);
          e[ax] = s;
          const d = norm(e), t1 = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t2 = cross(d, t1), h = lod ? 0.12 : 0.06, p = shape(d),
            n = norm(cross(add(shape(norm(add(d, t2, h))), p, -1), add(shape(norm(add(d, t1, h))), p, -1))), w = turn(d),
            out = n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0 ? -1 : 1;
          g.push([add(p, at), scale(n, out), clamp(0.42 + ((p[1] + at[1]) / sy + 0.35) * 0.75)]);
        }
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const Q = [g[j * (N + 1) + i], g[j * (N + 1) + i + 1], g[(j + 1) * (N + 1) + i], g[(j + 1) * (N + 1) + i + 1]];
          if (Q.every((v) => v[0][1] < -0.45 * sy)) continue;
          M.quad(
            Q[0][0],
            Q[1][0],
            Q[2][0],
            Q[3][0],
            Q[0][1],
            Q[1][1],
            Q[2][1],
            Q[3][1],
            [0, 0, 1, 0, 0, 1, 1, 1],
            KIND.rock,
            Q.map((v) => v[2]),
          );
        }
    }
  };
/** The Throne: a broad seat of granite, a slab leaning behind it, and what has come off them. */
const throne = (M, r, lod) => {
  const res = [9, 5, 3];
  for (const piece of [
    rock(31, 1.7, 0.62, 1.2, 6, { rough: 0.1, square: 4, at: [0.1, 0.25, 0], tilt: 0.04 }),
    rock(58, 0.5, 1.2, 1.05, 6, { rough: 0.12, square: 4.5, at: [-1.2, 0.85, -0.05], tilt: 0.2, yaw: 0.08 }),
    rock(77, 0.75, 0.42, 0.5, 5, { at: [0.75, 0.12, 1.25], yaw: 0.6 }),
    rock(83, 0.6, 0.3, 0.45, 5, { at: [1.95, 0.02, -0.3], yaw: -0.4 }),
  ])
    piece(M, r, lod, res);
};
const cobbles = (M, r, lod) => {
  for (let i = 0; i < (lod ? 3 : 6); i++) {
    const a = i * GOLD, d = Math.sqrt(i / 6) * 0.6, s = r.range(0.06, 0.17), n0 = M.n;
    rock(40 + i, s, s * 0.62, s * r.range(0.7, 1.1), 2, { rough: 0.22, square: 2.4 })(M, r, 1, [2, 2]);
    const D = M.data;
    for (let k = n0 * 32; k < M.n * 32; k += 8) {
      D[k] += Math.cos(a) * d;
      D[k + 1] += s * 0.15;
      D[k + 2] += Math.sin(a) * d;
    }
  }
};

/** id -> {make, lods, reach: metres to the end of each level, h: height, cast: throws a shadow, r: collider radius} */
const PLANTS = {
  fern: { make: fern, reach: [13, 42], h: 0.85 },
  berry: { make: berryBush, reach: [12, 40], h: 0.4 },
  shrub: { make: shrub, reach: [16, 55], h: 0.95 },
  bunch: { make: bunchberry, reach: [9, 20], h: 0.1 },
  tussock: { make: tussock, reach: [14, 52], h: 0.75 },
  litter: { make: litter, reach: [24], h: 0.1 },
  seedling: { make: seedling, reach: [15, 58], h: 1 },
  cattail: { make: cattails, reach: [20, 90], h: 1.9 },
  fireweed: { make: fireweed, reach: [15, 60], h: 1.5 },
  willow: { make: willow, reach: [15, 45, 130], h: 2.4, cast: true },
  aspen: { make: shoots, reach: [20, 80], h: 1.9, cast: true },
  lily: { make: lilies, reach: [18, 95], h: 0.1 },
  pondweed: { make: pondweed, reach: [12, 40], h: 0.2 },
  mushroom: { make: mushrooms, reach: [11, 30], h: 0.2 },
  lichen: { make: lichenPole, reach: [18, 75], h: 2.6, cast: true },
  apple: { make: windfalls, reach: [14, 35], h: 0.1 },
  logSpruce: { make: log(6.8, 0.27, BARK.spruce, 0.95, 9), reach: [28, 110], h: 0.45, r: 0.27, len: 6.8, cast: true },
  logGrey: { make: log(5, 0.2, BARK.dead, 0.6, 7), reach: [26, 100], h: 0.35, r: 0.2, len: 5, cast: true },
  logBirch: { make: log(5.6, 0.16, BARK.birch, 0.5, 4), reach: [26, 100], h: 0.28, r: 0.16, len: 5.6, cast: true },
  logChar: { make: log(6, 0.2, BARK.char, 0, 6), reach: [26, 100], h: 0.35, r: 0.2, len: 6, cast: true },
  stumpCut: { make: stump(0.45, 0.24, BARK.grey, true), reach: [24, 80], h: 0.45, r: 0.26, cast: true },
  stumpChar: { make: stump(0.7, 0.24, BARK.char, false, 0.3, BARK.char), reach: [26, 90], h: 0.9, r: 0.26, cast: true },
  stumpOld: { make: stump(0.62, 0.25, BARK.dead, false, 0.2, BARK.dead), reach: [24, 80], h: 0.8, r: 0.26, cast: true },
  splinter: { make: stump(0.34, 1, BARK.spruce, false, 0.2), reach: [30, 90], h: 0.5 },
  splinterBirch: { make: stump(0.34, 1, BARK.birch, false, 0.2), reach: [30, 90], h: 0.5 },
  splinterChar: { make: stump(0.34, 1, BARK.char, false, 0.2), reach: [30, 90], h: 0.5 },
  rootPlate: { make: rootPlate, reach: [30, 110], h: 2.1, r: 1, cast: true },
  rockA: { make: rock(3, 1, 0.78, 0.86, 6), reach: [24, 70, 260], h: 1.3, r: 0.88, cast: true },
  rockB: { make: rock(11, 1.15, 0.58, 0.8, 7, { square: 3.6 }), reach: [24, 70, 260], h: 0.95, r: 0.85, cast: true },
  rockC: { make: rock(23, 0.85, 1.0, 0.8, 8), reach: [24, 70, 260], h: 1.6, r: 0.78, cast: true },
  cobbles: { make: cobbles, reach: [12, 45], h: 0.15 },
  throne: { make: throne, reach: [45, 130, 700], h: 2.1, r: 1.7, cast: true },
};
/** Builds them all: id -> {..., lod: [{off, n}, ...]} */
export function growPlants(M) {
  const out = {};
  let k = 0;
  for (const id in PLANTS) {
    const p = PLANTS[id], seed = 900 + k++ * 13;
    out[id] = {
      id,
      ...p,
      lod: p.reach.map((_, l) => {
        M.begin();
        M.ao = 1;
        M.ex = 0;
        M.hue = 0.5;
        M.phase = 0;
        p.make(M, new RNG(seed), l);
        return M.end();
      }),
    };
  }
  M.ex = 0;
  M.hue = 0.5;
  return out;
}
