// Trucks, a boxy four-wheel drive, an elderly camper van and a trailer. One body builder driven by numbers; every model faces -Z.
// Paint takes the instance colour. Lamps glow with the instance power, which is how the alarm blinks.
import { v3, curve } from './kit.js';
import { SIGN } from './signs.js';
import { clamp, lerp, smooth, noise2 } from '../../core/math.js';
const soft = (x, y) => 0.5 + 0.5 * noise2(x, y);

const { sub, cross, norm, mix } = v3;
export const PAINT = { l: 'paint', c: [1, 1, 1], tint: 1, r: 0.34, j: 0 }, RUBBER = { l: 'paint', c: [0.02, 0.02, 0.021], r: 0.88, j: 0 },
  GLASS = { l: 'paint', c: [0.10, 0.11, 0.115], r: 0.05, m: 1, j: 0 }, CHROME = { l: 'paint', c: [0.52, 0.52, 0.51], r: 0.2, m: 1, j: 0 },
  BLACK = { l: 'paint', c: [0.022, 0.022, 0.023], r: 0.55, j: 0 }, STEEL = { l: 'paint', c: [0.34, 0.34, 0.33], r: 0.42, m: 0.8, j: 0.04 };
/** Glass with a lamp behind it: dark by day, warm when the instance power is up. */
export const WINDOW = { ...GLASS, e: 0.5 };
const LENS = { l: 'paint', c: [0.5, 0.5, 0.48], r: 0.1, m: 0.85, j: 0, e: 0.5 }, AMBER = { l: 'paint', c: [0.75, 0.2, 0.01], r: 0.18, j: 0, e: 0.9 },
  RED = { l: 'paint', c: [0.42, 0.012, 0.01], r: 0.16, j: 0, e: 0.5 };

/** Flat pane with rounded corners in a rubber seal. q = corners counter-clockwise from outside: bottom left, bottom right, top right, top left. */
export function pane(k, q, { r = 0.05, out = 0.006, seal = 0.011, bulge = 0.3, mat = GLASS, sealMat = RUBBER } = {}) {
  const N = norm(cross(sub(q[1], q[0]), sub(q[3], q[0]))), C = [0, 1, 2].map((i) => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4), pts = [], size = v3.dist(q[0], q[2]);
  q.forEach((c, i) => {
    const a = q[(i + 3) % 4], b = q[(i + 1) % 4], A = mix(c, a, Math.min(0.45, r / v3.dist(a, c))), B = mix(c, b, Math.min(0.45, r / v3.dist(b, c)));
    if (k.hi) pts.push(A, [0, 1, 2].map((j) => A[j] * 0.27 + B[j] * 0.27 + c[j] * 0.46), B); else pts.push(A, B);
  });
  const lift = (p, o) => [p[0] + N[0] * o, p[1] + N[1] * o, p[2] + N[2] * o]; k.use(mat); k._begin();
  const put = (p) => {
    const d = sub(p, C), n = [N[0] + (d[0] / size) * bulge, N[1] + (d[1] / size) * bulge, N[2] + (d[2] / size) * bulge];
    return k.vert(...lift(p, out), ...n, p[0] + p[2], p[1]);
  }, c = put(C), ids = pts.map(put);
  for (let i = 0; i < ids.length; i++) k.tri(c, ids[i], ids[(i + 1) % ids.length]);
  if (seal && k.hi) { k.use(sealMat); k.tube(pts.map((p) => lift(p, out * 0.6)), seal, { closed: true, seg: 5, up: N }); }
}
const line = (k, pts, r = 0.004, mat = BLACK) => { if (!k.hi) return; k.use(mat); k.tube(pts, r, { seg: 4, cap: '' }); };

/** Tyre with lugs on a steel or alloy rim, axle along X. side = +1 when the outside faces +X. */
export function wheel(k, x, y, z, side, { R = 0.37, w = 0.23, rim = [0.5, 0.5, 0.49], style = 0 } = {}) {
  k.at([x, y, z], 0, () => {
    const n = k.n(36, 14), P = [[-0.5, 0.6], [-0.545, 0.78], [-0.47, 0.955], [-0.3, 1], [0, 1.004], [0.3, 1], [0.47, 0.955], [0.545, 0.78], [0.5, 0.6]];
    k.use(RUBBER, { c: [0.027, 0.026, 0.025], r: 0.94, g: 0.5 });
    k.grid(n, P.length - 1, (u, v) => {
      const j = Math.round(v * (P.length - 1)), i = Math.round(u * n) % n, a = u * Math.PI * 2,
        lug = k.hi && j > 1 && j < 7 && (i + (j > 4 ? 2 : j === 4 ? 1 : 0)) % 3 === 0 ? 0.017 : 0, r = P[j][1] * R - lug;
      return [P[j][0] * w * side, Math.sin(a) * r, Math.cos(a) * r];
    }, { wrap: true, flip: side > 0 });
    k.at([side * w * 0.36, 0, 0], [0, 0, (-Math.PI / 2) * side], () => {
      const q = R * 0.62; k.use({ l: 'paint', c: rim, r: 0.45, m: 0.55, g: 0.28, j: 0 });
      if (style) {
        k.lathe([[0, 0.012], [q * 0.2, 0.012], [q * 0.24, -0.02], [q * 0.8, -0.03], [q * 0.9, 0.03], [q, 0.045], [q * 1.03, 0.03]], { seg: k.n(20, 8) });
        for (let i = 0; i < (k.hi ? 5 : 0); i++) k.at([0, 0, 0], (i / 5) * Math.PI * 2, () => k.box(q * 0.52, 0.0, 0, q * 0.72, 0.03, q * 0.26, { bevel: 0.01 }));
      } else {
        k.lathe([[0, 0.035], [q * 0.22, 0.03], [q * 0.27, 0.0], [q * 0.45, -0.012], [q * 0.66, 0.012], [q * 0.8, -0.008], [q * 0.88, 0.03], [q, 0.05], [q * 1.03, 0.035]],
          { seg: k.n(24, 8) });
        if (k.hi) {
          k.use(BLACK);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * 6.283;
            k.cyl([Math.cos(a) * q * 0.66, 0.005, Math.sin(a) * q * 0.66], [Math.cos(a) * q * 0.66, 0.0145, Math.sin(a) * q * 0.66], 0.021, 0.021, { seg: 8 });
          }
          k.use(STEEL);
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * 6.283;
            k.cyl([Math.cos(a) * q * 0.36, -0.01, Math.sin(a) * q * 0.36], [Math.cos(a) * q * 0.36, 0.012, Math.sin(a) * q * 0.36], 0.009, 0.008, { seg: 6 });
          }
        }
      }
    });
  });
}
/** Door mirror on its own, so it can come off. Origin at the door, grows toward +X, or -X for o.left. */
export function mirror(k, o = {}) {
  if (o.left) return void k.at([0, 0, 0], 0, () => mirror(k), [-1, 1, 1]); k.use(BLACK);
  k.tube([[0, 0, 0], [0.07, 0.03, -0.01], [0.13, 0.07, 0]], 0.014, { seg: k.n(6, 4) }); k.rbox(0.2, 0.13, 0, 0.17, 0.22, 0.09, 0.03, { seg: k.n(2, 1) });
  pane(k, [[0.125, 0.035, 0.046], [0.275, 0.035, 0.046], [0.275, 0.225, 0.046], [0.125, 0.225, 0.046]], { r: 0.02, out: 0.002, seal: 0.004, mat: CHROME });
}

/**
 * Body shell, half at a time: a plan outline (front centre, corner, flank, corner, rear centre) swept through a height profile.
 * S: z0,z1 ends; hw half width; rf,rr corner radii; sill; top(z) beltline height; axles [front, rear]; R tyre, Ra arch radius; crease height; sh shoulder radius.
 */
function shell(k, S) {
  const plan = []; const { z0, z1, hw, rf, rr } = S;
  const arc = (cx, cz, r, a0, a1, n) => { for (let i = 1; i < n; i++) { const a = lerp(a0, a1, i / n); plan.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  const nf = k.n(5, 2), nc = k.n(6, 3); for (let i = 0; i <= nf; i++) plan.push([((hw - rf) * i) / nf, z0]); arc(hw - rf, z0 + rf, rf, -Math.PI / 2, 0, nc);
  const zs = new Set([z0 + rf, z1 - rr]);
  for (const a of S.axles) {
    const n = k.n(14, 6); for (let i = 0; i <= n; i++) zs.add(+(a - Math.cos((i / n) * Math.PI) * S.Ra * 1.001).toFixed(4)); zs.add(a - S.Ra - 0.05);
    zs.add(a + S.Ra + 0.05);
  }
  for (let z = z0 + rf + 0.2; z < z1 - rr - 0.1; z += k.n(0.26, 0.8)) if (S.axles.every((a) => Math.abs(z - a) > S.Ra + 0.09)) zs.add(z);
  for (const z of [...zs].filter((z) => z >= z0 + rf - 1e-6 && z <= z1 - rr + 1e-6).sort((a, b) => a - b)) plan.push([hw, z]);
  arc(hw - rr, z1 - rr, rr, 0, Math.PI / 2, nc); for (let i = nf; i >= 0; i--) plan.push([((hw - rr) * i) / nf, z1]);
  const arch = (x, z) => {
    let y = S.sill;
    if (x > hw - 0.08) for (const a of S.axles) { const d = Math.abs(z - a) / S.Ra; if (d < 1) y = Math.max(y, S.R + S.Ra * Math.pow(1 - Math.pow(d, 2.5), 1 / 2.5)); }
    return y;
  };
  const rows = k.hi ? [S.sill, S.sill + 0.05, S.sill + 0.16, S.sill + 0.3, S.crease - 0.02, S.crease + 0.012, 'b', 's0', 's1', 's2', 's3'] : [S.sill, S.sill + 0.16,
    S.crease, 's0', 's2', 's3'];
  const sh = S.sh ?? 0.055, nr = rows.length;
  const pt = (i, j) => {
    const [px, pz] = plan[i], yt = S.top(pz), yb = arch(px, pz); let nx = 0, nz = 0;
    {
      const a = plan[Math.max(0, i - 1)], b = plan[Math.min(plan.length - 1, i + 1)]; nx = b[1] - a[1]; nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l;
      nz /= l;
    }
    const q = rows[j]; let y, d;
    if (typeof q === 'string') {
      if (q === 'b') { y = lerp(S.crease, yt - sh, 0.6); d = 0.008 + 0.012 * 0.6; } else {
        const a = (+q[1] / 3) * (Math.PI / 2); y = yt - sh + Math.sin(a) * sh; d = 0.02 + (1 - Math.cos(a)) * sh;
      }
    } else {
      y = q;
      d = q < S.sill + 0.01 ? 0.05 : q < S.sill + 0.06 ? 0.018 : q < S.crease - 0.01 ? 0.012 * Math.abs((q - (S.sill + S.crease) / 2) / (S.crease - S.sill)) :
        q > S.crease ? 0.008 : -0.004;
    }
    const lo = yb + (yb > S.sill + 0.001 ? j * 0.0035 : 0); if (y < lo) { y = lo; d = Math.min(d, 0.004); }
    if (yb > S.sill + 0.001 && y - yb < 0.06) d -= 0.016 * (1 - (y - yb) / 0.06); return [px - nx * d, y, pz - nz * d];
  };
  k.use(PAINT, { ...S.paint }); const nu = plan.length - 1; k.grid(nu, nr - 1, (u, v) => pt(Math.round(u * nu), Math.round(v * (nr - 1))), { flip: true });
  // wheel wells: dark liners with a rolled lip
  for (const a of S.axles) {
    k.use({ l: 'ground', c: [0.03, 0.027, 0.024], r: 0.97, in: 1, j: 0 });
    k.grid(k.n(12, 6), 1, (u, v) => {
      const t = lerp(-0.12, Math.PI + 0.12, u); return [hw - 0.012 - v * 0.36, S.R + Math.sin(t) * S.Ra * 1.0, a - Math.cos(t) * S.Ra];
    }, { flip: false });
    k.box(hw - 0.4, S.R + S.Ra * 0.35, a, 0.06, S.Ra * 1.5, S.Ra * 2.1, {});
  }
  return { plan, pt, arch, edge: (z) => hw - 0.02 - sh };
}
/** Cab or cabin on top of the shell. A: {z0,z1 at the beltline, y0, w0, tz0,tz1 at the roof, y1, w1, r corner radius}. Returns side(z-fraction, height-fraction). */
function house(k, A, over) {
  const loop = (z0, z1, w, r, n) => {
    const o = [], a = (cx, cz, q) => {
      for (let i = 0; i <= n; i++) { const t = q * Math.PI / 2 + (i / n) * Math.PI / 2; o.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); }
    };
    o.push([0, z0]); a(w - r, z0 + r, -1); o.push([w, (z0 + z1) / 2]); a(w - r, z1 - r, 0); o.push([0, z1]); return o;
  }, n = k.n(4, 2), B = loop(A.z0, A.z1, A.w0, A.r, n), T = loop(A.tz0, A.tz1, A.w1, A.r * 0.9, n), sh = A.sh ?? 0.05, H = A.y1 - A.y0;
  const rows = k.hi ? [0, 0.33, 0.66, 1, 's1', 's2', 's3'] : [0, 1, 's2', 's3'];
  const L = (i, t) => {
    const e = t + 0.05 * Math.sin(t * Math.PI); return [lerp(B[i][0], T[i][0], lerp(t, e, B[i][0] / A.w0)), A.y0 + (H - sh) * t, lerp(B[i][1], T[i][1], t)];
  };
  k.use(PAINT, over);
  k.grid(B.length - 1, rows.length - 1, (u, v) => {
    const i = Math.round(u * (B.length - 1)), q = rows[Math.round(v * (rows.length - 1))]; if (typeof q === 'number') return L(i, q);
    const p = L(i, 1), a = (+q[1] / 3) * (Math.PI / 2), cz = (A.tz0 + A.tz1) / 2, k1 = (1 - Math.cos(a)) * sh;
    return [p[0] * (1 - k1 / A.w1), p[1] + Math.sin(a) * sh, p[2] + (cz - p[2]) * (k1 / ((A.tz1 - A.tz0) / 2))];
  }, { flip: true });
  A.rim = B.map((_, i) => { const p = L(i, 1); return [p[0] * (1 - sh / A.w1), p[1] + sh, p[2] + ((A.tz0 + A.tz1) / 2 - p[2]) * (sh / ((A.tz1 - A.tz0) / 2))]; });
  return { side: (f, t) => {
    const z = lerp(lerp(A.z0, A.tz0, t), lerp(A.z1, A.tz1, t), f), e = t + 0.05 * Math.sin(t * Math.PI); return [lerp(A.w0, A.w1, e) + 0.002, A.y0 + (H - sh) * t, z];
  }, front: (x, t, back) => [x, A.y0 + (H - sh) * t, (back ? lerp(A.z1, A.tz1, t) : lerp(A.z0, A.tz0, t))] };
}
/** Roof skin: every point of the cab's top edge runs straight in to the centre line. */
const roofCap = (k, A, crown, over = {}) => {
  const { rim } = A, n = rim.length - 1, m = k.n(4, 2); k.use(PAINT, over);
  k.grid(n, m, (u, v) => {
    const p = rim[Math.round(u * n)], e = Math.min(1, (p[2] - rim[0][2]) / 0.3, (rim[n][2] - p[2]) / 0.3);
    return [p[0] * (1 - v), p[1] + crown * (1 - (1 - v) ** 2) * e, p[2]];
  }, { flip: true });
};
const bothSides = (k, fn) => k.mirror(() => fn());

/** Mud thrown up from the wheels, dust on the lee side, a few chips of rust. */
function* weather(k, from, S, dirt, rust, seed = 1) {
  const age = (x, y, z, nx, ny, nz, o) => {
    const n = soft(x * 3.1 + seed, y * 2.7 + z * 2.3), low = smooth(S.R * 2.9, S.sill - 0.05, y); let m = low * (0.55 + 0.5 * n);
    for (const a of S.axles) { const d = Math.hypot((z - a - 0.18) * 0.8, y - S.R); m = Math.max(m, smooth(S.Ra + 0.55, S.Ra, d) * (0.5 + 0.5 * n)); }
    o.g = Math.max(o.g, m * dirt, ny > 0.6 ? 0.22 * dirt : 0, nz > 0.7 ? 0.42 * dirt * (0.6 + 0.6 * n) : 0);
    if (rust && o.c[0] > 0.8) {
      const e = Math.max(smooth(S.sill + 0.16, S.sill, y), ...S.axles.map((a) => smooth(0.1, 0.02, Math.abs(Math.hypot(z - a, y - S.R) - S.Ra)))),
        t = clamp(e * 1.4 + soft(x * 7 + 3, z * 5 + y * 6) - 1.05) * rust;
      if (t > 0) for (let i = 0; i < 3; i++) o.c[i] = lerp(o.c[i], [0.42, 0.2, 0.11][i], t);
    }
  };
  for (const end = k.nv; from < end; from += 2000) { k.paint(from, age, Math.min(end, from + 2000)); yield; }
}
function plate(k, name, x, y, z, back, yaw = 0) {
  k.at([x, y, z], back ? [0, yaw, 0] : [0, Math.PI + yaw, 0], () => {
    k.use({ l: 'paint', c: [0.5, 0.5, 0.5], r: 0.45, m: 0.2, g: 0.35, j: 0 }); k.picture(SIGN[name], 0.3, 0.15);
  });
}
const lamp = (k, x, y, z, w, h, mat, back, chrome = true) => {
  const d = back ? 1 : -1; k.use(chrome ? CHROME : BLACK); k.box(x, y, z, w + 0.03, h + 0.03, 0.03, { bevel: 0.008 });
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * d * w) / 2, y + (b * h) / 2, z + d * 0.017]);
  pane(k, q, { r: 0.018, seal: 0, out: 0.002, bulge: 0.8, mat });
};
/** Cut-out sticker facing +Z in the current frame, on the see-through layer. */
export const sticker = (k, name, x, y, z, w, rot = 0, c = [0.5, 0.5, 0.5]) => {
  if (!k.hi) return; const [, , , pw, ph] = SIGN[name]; const q = k.cut;
  q.at([x, y, z], rot, () => { q.use({ l: 'cut', c, r: 0.6, j: 0 }); q.picture(SIGN[name], w, (w * ph) / pw); });
};

/** Regular-cab pickup. o: {plate, load: 'junk'|'wood'|'tarp', rust, dirt, rack, two (second colour)} */
export function* pickup(k, o = {}) {
  const S = { z0: -2.52, z1: 2.5, hw: 0.955, rf: 0.11, rr: 0.05, sill: 0.5, R: 0.385, Ra: 0.47, axles: [-1.62, 1.52], crease: 0.9,
    top: (z) => (z < -0.98 ? lerp(1.09, 1.155, smooth(-2.5, -1, z)) : 1.165) }, from = k.nv;
  const A = { z0: -0.98, z1: 0.62, y0: 1.13, w0: 0.89, tz0: -0.36, tz1: 0.5, y1: 1.83, w1: 0.74, r: 0.1, sh: 0.055 }; let cab;
  bothSides(k, () => { shell(k, S); cab = house(k, A); roofCap(k, A, 0.02); }); yield;
  const top = (x, z) => S.top(z) + 0.028 * (1 - (x / 0.88) ** 2) * smooth(-2.5, -2.2, z); // hood
  k.use(PAINT);
  k.grid(k.n(12, 4), k.n(9, 3), (u, v) => {
    const z = lerp(-2.445, -0.9, v), x = (u * 2 - 1) * (0.88 - 0.075 * smooth(-2.36, -2.45, z));
    return [x, top(x, z) + (k.hi && Math.abs(Math.abs(x) - 0.33) < 0.08 ? 0.012 : 0), z];
  }, { flip: true });
  if (k.hi) {
    for (const s of [-1, 1])
      line(k, [[s * 0.76, top(0.76, -2.4) + 0.002, -2.42], [s * 0.755, top(0.755, -1.7) + 0.002, -1.7], [s * 0.74, top(0.74, -1.02) + 0.002, -1.02]], 0.005);
    line(k, [[-0.76, 1.155, -2.42], [0, 1.12, -2.45], [0.76, 1.155, -2.42]].map(([x, , z]) => [x, top(x, z) + 0.001, z]), 0.005);
  }
  // glass
  pane(k, [cab.front(0.80, 0.06), cab.front(-0.80, 0.06), cab.front(-0.665, 0.93), cab.front(0.665, 0.93)], { r: 0.07, bulge: 0.5 });
  pane(k, [cab.front(-0.62, 0.14, 1), cab.front(0.62, 0.14, 1), cab.front(0.56, 0.88, 1), cab.front(-0.56, 0.88, 1)], { r: 0.06 });
  bothSides(k, () => {
    pane(k, [cab.side(0.93, 0.07), cab.side(0.225, 0.07), cab.side(0.12, 0.92), cab.side(0.93, 0.92)], { r: 0.05 });
    pane(k, [cab.side(0.2, 0.07), cab.side(0.06, 0.07), cab.side(0.09, 0.8), cab.side(0.1, 0.9)], { r: 0.015 });
  });
  yield;
  // doors, handles, trim
  bothSides(k, () => {
    const X = 0.957;
    line(k, [[X - 0.005, 1.1, -0.9], [X, 0.92, -0.92], [X - 0.008, 0.6, -0.9], [X - 0.03, 0.535, -0.8], [X - 0.03, 0.53, 0.45], [X - 0.008, 0.62, 0.53], [X, 0.92, 0.545],
      [X - 0.008, 1.11, 0.545]], 0.0055);
    line(k, [[X - 0.005, 1.12, 0.7], [X, 0.9, 0.7], [X - 0.03, 0.52, 0.7]], 0.007);
    if (k.hi) {
      k.use(BLACK); k.box(X, 1.02, 0.4, 0.02, 0.05, 0.16, { bevel: 0.008 }); k.use(CHROME); k.box(X + 0.012, 1.022, 0.4, 0.014, 0.02, 0.12, { bevel: 0.005 });
      k.use(CHROME, { r: 0.35 }); k.box(X + 0.002, 0.725, -0.2, 0.012, 0.03, 1.3, { bevel: 0.004 }); k.box(X + 0.002, 0.725, 0.85, 0.012, 0.03, 0.26, { bevel: 0.004 });
      k.use(PAINT); k.cyl([X - 0.006, 0.98, 1.0], [X + 0.004, 0.98, 1.0], 0.07, 0.07, { seg: 14 });
    }
  });
  yield;
  // bed: floor, inner walls, wheel boxes, tailgate
  k.use({ l: 'rust', c: [0.42, 0.42, 0.42], r: 0.9, g: 0.35, j: 0 }); k.box(0, 0.72, 1.57, 1.62, 0.04, 1.8, { skip: '-y' }); k.use(PAINT, { g: 0.3 });
  bothSides(k, () => {
    k.box(0.795, 0.93, 1.57, 0.03, 0.46, 1.78, { skip: '-y' }); k.box(0.84, 1.162, 1.57, 0.12, 0.016, 1.8, {}); k.box(0.7, 0.84, 1.52, 0.2, 0.22, 0.85, { bevel: 0.03 });
  });
  k.box(0, 0.93, 0.69, 1.62, 0.46, 0.03, {}); k.box(0, 0.93, 2.43, 1.6, 0.46, 0.03, {}); k.box(0, 1.162, 2.455, 1.6, 0.018, 0.09, {});
  if (k.hi) {
    line(k, [[-0.8, 1.15, 2.502], [-0.8, 0.62, 2.504], [0.8, 0.62, 2.504], [0.8, 1.15, 2.502]], 0.006); k.use(BLACK);
    k.box(0, 1.07, 2.5, 0.2, 0.055, 0.02, { bevel: 0.01 });
  }
  // face: grille, lamps, bumper
  const g = o.face ?? 0; k.use(BLACK); k.box(0, 0.93, -2.5, 1.72, 0.24, 0.06, { bevel: 0.012 }); k.use(CHROME, { r: 0.3, g: 0.2 });
  k.box(0, 1.056, -2.52, 1.76, 0.03, 0.06, { bevel: 0.01 }); k.box(0, 0.806, -2.52, 1.76, 0.03, 0.06, { bevel: 0.01 });
  for (let i = 0; i < (k.hi ? (g ? 3 : 6) : 1); i++) k.box(0, 0.93 + (g ? (i - 1) * 0.065 : (i - 2.5) * 0.036), -2.534, 1.06, g ? 0.022 : 0.01, 0.016, {});
  if (g) for (let i = -4; i <= 4; i++) k.box(i * 0.12, 0.93, -2.53, 0.012, 0.2, 0.014, {});
  bothSides(k, () => {
    lamp(k, 0.7, 0.955, -2.535, 0.24, 0.15, LENS); lamp(k, 0.7, 0.845, -2.535, 0.24, 0.045, AMBER); lamp(k, 0.87, 0.93, 2.5, 0.12, 0.34, RED, true, false);
    lamp(k, 0.87, 0.84, 2.503, 0.1, 0.07, LENS, true, false);
  });
  k.use(o.rust ? { l: 'paint', c: [0.4, 0.38, 0.35], r: 0.45, m: 0.7, g: 0.3, j: 0 } : CHROME, { g: 0.3 });
  k.rbox(0, 0.62, -2.6, 1.98, 0.21, 0.13, 0.05, { seg: k.n(2, 1) }); k.rbox(0, 0.6, 2.58, 1.9, 0.18, 0.13, 0.04, { seg: k.n(2, 1) }); k.use(BLACK);
  k.box(0, 0.42, -2.5, 1.5, 0.18, 0.05, { bevel: 0.02 }); plate(k, o.plate || 'plateA', 0, 0.6, 2.652, true); plate(k, o.plate || 'plateA', 0, 0.63, -2.672, false);
  yield; under(k, S, o); yield;
  if (k.hi) {
    k.use(BLACK); for (const s of [-0.35, 0.35]) k.tube([[s, 1.16, -0.985], [s + 0.12, 1.2, -0.955], [s + 0.42, 1.225, -0.93]], 0.007, { seg: 4 }); k.use(STEEL);
    k.tube([[0.83, 1.15, -1.1], [0.86, 1.6, -1.02], [0.88, 1.95, -0.95]], 0.003, { seg: 4 });
  }
  if (o.rack) {
    k.use(BLACK); for (const x of [-0.62, 0.62]) k.tube([[x * 1.25, 1.16, 0.72], [x * 1.12, 1.9, 0.74], [x * 1.12, 1.92, 0.76]], 0.026, { seg: k.n(8, 5) });
    k.tube([[-0.7, 1.9, 0.75], [0.7, 1.9, 0.75]], 0.028, { seg: k.n(8, 5) });
    for (const x of [-0.45, -0.15, 0.15, 0.45]) {
      k.use(BLACK); k.cyl([x, 1.97, 0.78], [x, 1.97, 0.70], 0.07, 0.08, { seg: k.n(12, 6) }); k.use(LENS);
      k.cyl([x, 1.97, 0.698], [x, 1.97, 0.692], 0.068, 0.068, { seg: k.n(12, 6) });
    }
  }
  load(k, o.load); yield;
  if (o.two) k.paint(from, (x, y, z, nx, ny, nz, c) => { if (c.c[0] > 0.95 && y > 0.62 && y < 0.905 && Math.abs(nx) > 0.6) { c.c = o.two.slice(); c.tint = 0; } });
  yield* weather(k, from, S, o.dirt ?? 0.7, o.rust ?? 0, o.seed);
  if (o.stickers !== false) {
    k.at([0, 0, 0], 0, () => {
      const zf = (y) => lerp(0.62, 0.5, (y - 1.13) / 0.645) + 0.012;
      for (const [n, x, y, w, r] of [['antlers', -0.42, 1.36, 0.17, 0.06], ['pine', 0.44, 1.33, 0.13, -0.08], ['fish', 0.2, 1.3, 0.15, 0.05]])
        sticker(k, n, x, y, zf(y), w, [-0.17, 0, r]);
    });
    sticker(k, 'family', -0.55, 0.74, 2.512, 0.28);
  }
  return { S, mirrors: [[0.93, 1.16, -0.62, 1], [-0.93, 1.16, -0.62, -1]], box: [0.97, 0.95, 2.6], mass: 1900 };
}
/** What you only get to see once it is lying on its side: pan, rails, drive shaft, exhaust, years of road. */
function under(k, S, o = {}) {
  const [front, rear] = S.axles, y = S.sill, IN = { in: 1, j: 0 }, z0 = S.z0 + 0.25, z1 = S.z1 - 0.25, L = z1 - z0, mid = (z0 + z1) / 2;
  k.use({ l: 'ground', c: [0.12, 0.1, 0.078], r: 0.97, ...IN }); k.box(0, y - 0.02, mid, k.hi ? 1.42 : 1.1, k.hi ? 0.05 : 0.2, L, { skip: '+y' });
  k.use({ l: 'rust', c: [0.2, 0.19, 0.18], r: 0.92, ...IN });
  for (const a of S.axles) k.cyl([-S.hw + 0.15, S.R, a], [S.hw - 0.15, S.R, a], 0.045, 0.045, { seg: k.n(8, 5) });
  if (k.hi) {
    for (const s of [-1, 1]) {
      k.box(s * 0.46, y - 0.1, mid, 0.07, 0.13, L, { skip: '+y' });
      k.tube([[s * 0.6, y - 0.05, rear - 0.55], [s * 0.6, S.R + 0.07, rear], [s * 0.6, y - 0.04, rear + 0.55]], 0.026, { seg: 5 });
    }
    for (const z of [front + 0.55, mid, rear - 0.45, z1 - 0.12]) k.box(0, y - 0.09, z, 0.86, 0.08, 0.07, { skip: '+y' });
    k.ball(0.06, S.R, rear, [0.15, 0.14, 0.17], { seg: 10, rings: 7 }); k.cyl([0.02, y - 0.07, front + 0.95], [0.06, S.R + 0.02, rear - 0.12], 0.036, 0.036, { seg: 7 });
    k.use(BLACK, { c: [0.05, 0.045, 0.04], r: 0.8, ...IN }); k.rbox(0, y - 0.1, front + 0.1, 0.5, 0.24, 0.62, 0.05);
    k.rbox(0.01, y - 0.09, front + 0.68, 0.3, 0.2, 0.62, 0.06); k.use({ l: 'galv', c: [0.24, 0.23, 0.21], r: 0.7, m: 0.3, ...IN });
    k.rbox(-0.72, y - 0.09, mid + 0.05, 0.36, 0.2, 0.9, 0.05);
    k.use({ l: 'rust', c: [0.4, 0.4, 0.4], r: 0.9, ...IN });
    k.tube([[0.24, y - 0.1, front + 0.4], [0.3, y - 0.11, mid - 0.3], [0.32, y - 0.11, rear - 0.75]], 0.027, { seg: 6 });
    k.cyl([0.32, y - 0.11, rear - 0.98], [0.32, y - 0.11, rear - 0.42], 0.08, 0.08, { seg: 10 });
    k.tube([[0.32, y - 0.1, rear - 0.42], [0.5, y - 0.02, rear], [0.52, y - 0.1, S.z1 + 0.02]], 0.027, { seg: 6 });
    for (const s of [-1, 1]) { k.use(RUBBER, { g: 0.7 }); k.box(s * (S.hw - 0.14), 0.36, rear + S.Ra + 0.07, 0.24, 0.34, 0.012, {}); }
  }
  for (const a of S.axles) for (const s of [-1, 1]) wheel(k, s * (S.hw - 0.115), S.R, a, s, { R: S.R, rim: o.rim || [0.42, 0.42, 0.4], style: o.wheels || 0 });
}
function load(k, what) {
  const y = 0.745, r = k.r; if (!what) return;
  if (what === 'wood') {
    for (let i = 0; i < (k.hi ? 26 : 9); i++) {
      const row = i % 9, lay = Math.floor(i / 9); k.use({ l: 'bark', c: [0.17, 0.13, 0.09], r: 0.95 });
      const x = -0.62 + row * 0.15 + r.range(-0.02, 0.02), Y = y + 0.075 + lay * 0.135;
      k.tube([[x, Y, 0.95 + r.range(-0.05, 0.1)], [x + r.range(-0.03, 0.03), Y + r.range(-0.01, 0.02), 1.9 + r.range(-0.15, 0.2)]], r.range(0.06, 0.08),
        { seg: k.n(8, 5), cap: 'end' });
    }
  }
  else if (what === 'tarp') {
    k.use({ l: 'nylon', c: [0.05, 0.13, 0.22], r: 0.6, g: 0.3 });
    k.grid(k.n(14, 5), k.n(14, 5), (u, v) => {
      const x = (u * 2 - 1) * 0.78, z = 0.8 + v * 1.5, e = Math.min(1, Math.min(1 - Math.abs(u * 2 - 1), 1 - Math.abs(v * 2 - 1)) * 5);
      return [x, y + 0.03 + e * (0.3 + 0.13 * soft(x * 2.4 + 4, z * 2.1) + 0.05 * soft(x * 7, z * 6)), z];
    }, { flip: true });
    k.use({ l: 'rope', c: [0.4, 0.3, 0.1] });
    for (const z of [1.1, 1.65, 2.1])
      k.tube(curve([[-0.79, 1.12, z], [-0.5, y + 0.42, z + 0.03], [0.1, y + 0.47, z], [0.55, y + 0.4, z - 0.03], [0.79, 1.12, z]], k.n(3, 1)), 0.008, { seg: 4 });
  }
  else {
    k.use({ l: 'paint', c: [0.35, 0.35, 0.34], r: 0.4, m: 0.7, g: 0.25 }); k.box(0, y + 0.27, 0.93, 1.5, 0.3, 0.4, { bevel: 0.015 });
    k.box(0, y + 0.44, 0.93, 1.54, 0.05, 0.44, { bevel: 0.015 }); k.use(PAINT, { tint: 0, c: [0.5, 0.02, 0.015], r: 0.5 });
    k.rbox(-0.5, y + 0.24, 1.75, 0.18, 0.46, 0.34, 0.04, { seg: k.n(2, 1) });
    k.at([0.42, y + 0.13, 1.8], [Math.PI / 2, 0, 0], () => wheel(k, 0, 0, 0, 1, { R: 0.36, w: 0.22 }), 1); k.use({ l: 'canvas', c: [0.2, 0.19, 0.12] });
    k.rbox(0.0, y + 0.13, 2.1, 0.5, 0.26, 0.3, 0.11, { puff: 0.12 });
  }
}

/** Boxy four-wheel drive with a spare wheel on the back door and a basket on the roof. */
export function* suv(k, o = {}) {
  const S = { z0: -2.22, z1: 2.12, hw: 0.915, rf: 0.09, rr: 0.09, sill: 0.52, R: 0.395, Ra: 0.48, axles: [-1.38, 1.32], crease: 0.95,
    top: (z) => (z < -0.92 ? lerp(1.12, 1.16, smooth(-2.2, -1, z)) : 1.17) }, from = k.nv,
    A = { z0: -0.92, z1: 2.06, y0: 1.13, w0: 0.865, tz0: -0.5, tz1: 1.98, y1: 1.9, w1: 0.775, r: 0.09, sh: 0.05 };
  let cab;
  bothSides(k, () => { shell(k, S); cab = house(k, A); roofCap(k, A, 0.018, o.roof ? { tint: 0, c: o.roof } : {}); });
  yield; k.use(PAINT);
  k.grid(k.n(10, 4), k.n(8, 3), (u, v) => {
    const z = lerp(-2.15, -0.86, v), x = (u * 2 - 1) * (0.84 - 0.06 * smooth(-2.08, -2.16, z));
    return [x, S.top(z) + (Math.abs(x) < 0.52 ? 0.034 : 0.004) * smooth(-2.18, -2.05, z), z];
  }, { flip: true });
  line(k, [[-0.72, 1.165, -0.96], [-0.7, 1.14, -2.13], [0.7, 1.14, -2.13], [0.72, 1.165, -0.96]], 0.005);
  pane(k, [cab.front(0.78, 0.08), cab.front(-0.78, 0.08), cab.front(-0.7, 0.92), cab.front(0.7, 0.92)], { r: 0.06, bulge: 0.35 });
  pane(k, [cab.front(-0.66, 0.12, 1), cab.front(0.66, 0.12, 1), cab.front(0.6, 0.9, 1), cab.front(-0.6, 0.9, 1)], { r: 0.06 });
  bothSides(k, () => {
    pane(k, [cab.side(0.345, 0.08), cab.side(0.085, 0.08), cab.side(0.03, 0.9), cab.side(0.345, 0.9)], { r: 0.045 });
    pane(k, [cab.side(0.635, 0.08), cab.side(0.375, 0.08), cab.side(0.375, 0.9), cab.side(0.635, 0.9)], { r: 0.045 });
    pane(k, [cab.side(0.95, 0.08), cab.side(0.68, 0.08), cab.side(0.68, 0.9), cab.side(0.95, 0.9)], { r: 0.045 }); const X = 0.918;
    for (const z of [-0.78, 0.13, 1.0])
      line(k, [[X - 0.01, 1.13, z], [X, 0.95, z], [X - 0.008, z === 1.0 ? 0.86 : 0.6, z], [X - 0.03, z === 1.0 ? 0.84 : 0.56, z]], 0.0055);
    line(k, [[X - 0.03, 0.56, -0.78], [X - 0.03, 0.56, 0.8]], 0.0055);
    if (k.hi) for (const z of [0.0, 0.88]) { k.use(BLACK); k.box(X + 0.006, 1.04, z, 0.03, 0.035, 0.15, { bevel: 0.01 }); } k.use(BLACK, { r: 0.75, g: 0.4 });
    for (const a of S.axles) k.tube([...Array(k.n(13, 7))].map((_, i, q) => {
      const t = (i / (q.length - 1)) * Math.PI, c = Math.cos(t), s = Math.sin(t), e = 1 / 1.25;
      return [0.925, S.R + S.Ra * 1.05 * Math.pow(s, e), a - S.Ra * 1.05 * Math.sign(c) * Math.pow(Math.abs(c), e)];
    }), 0.04, { seg: k.n(6, 4), squash: [1, 0.55] });
  });
  yield; k.use(BLACK); k.box(0, 0.94, -2.215, 1.5, 0.24, 0.05, { bevel: 0.012 });
  for (let i = 0; i < k.n(7, 1); i++) { k.use(PAINT); k.box(-0.36 + i * 0.12, 0.94, -2.235, 0.03, 0.2, 0.03, { bevel: 0.008 }); }
  bothSides(k, () => {
    k.use(BLACK); k.cyl([0.62, 0.95, -2.2], [0.62, 0.95, -2.262], 0.125, 0.12, { seg: k.n(20, 8) }); k.use(LENS);
    k.lathe([[0.108, 0], [0.09, 0.014], [0, 0.026]], { at: [0.62, 0.95, -2.262], rot: [-Math.PI / 2, 0, 0], seg: k.n(18, 8) });
    lamp(k, 0.8, 0.94, -2.21, 0.09, 0.09, AMBER, false, false); lamp(k, 0.82, 0.86, 2.118, 0.1, 0.24, RED, true, false);
  });
  k.use(BLACK, { g: 0.4 }); k.rbox(0, 0.62, -2.3, 1.84, 0.2, 0.16, 0.05, { seg: k.n(2, 1) }); k.rbox(0, 0.6, 2.2, 1.8, 0.18, 0.14, 0.04, { seg: k.n(2, 1) });
  if (o.bar) {
    k.use(BLACK, { r: 0.4 });
    bothSides(k, () => k.tube(curve([[0.0, 1.12, -2.4], [0.36, 1.12, -2.4], [0.44, 1.02, -2.4], [0.44, 0.6, -2.38]], k.n(4, 2)), 0.028, { seg: k.n(8, 5) }));
    k.tube([[-0.44, 0.86, -2.4], [0.44, 0.86, -2.4]], 0.02, { seg: k.n(8, 5) });
  }
  yield; under(k, S, { rim: o.rim || [0.05, 0.05, 0.052], wheels: 1 }); yield;
  k.at([0.1, 1.1, 2.24], [0, -Math.PI / 2, 0], () => wheel(k, 0, 0, 0, 1, { R: 0.36, w: 0.22, rim: [0.05, 0.05, 0.052], style: 1 }));
  plate(k, o.plate || 'plateB', -0.55, 0.78, 2.125, true); plate(k, o.plate || 'plateB', 0, 0.64, -2.385, false);
  if (o.rack !== false) {
    k.use(BLACK, { r: 0.5 }); const y = 2.03;
    bothSides(k, () => {
      k.tube([[0.62, y, -0.3], [0.62, y, 1.85]], 0.016, { seg: k.n(6, 4) }); k.tube([[0.62, y + 0.12, -0.3], [0.62, y + 0.12, 1.85]], 0.013, { seg: k.n(6, 4) });
      for (const z of [-0.3, 0.78, 1.85]) k.tube([[0.66, 1.88, z], [0.62, y, z], [0.62, y + 0.12, z]], 0.013, { seg: 4 });
    });
    for (let i = 0; i <= k.n(8, 2); i++) k.tube([[-0.62, y, -0.3 + (i * 2.15) / k.n(8, 2)], [0.62, y, -0.3 + (i * 2.15) / k.n(8, 2)]], 0.011, { seg: 4 });
    k.use({ l: 'canvas', c: [0.16, 0.17, 0.1], g: 0.15 }); k.rbox(-0.2, y + 0.18, 0.4, 0.72, 0.32, 1.1, 0.13, { puff: 0.1 });
    k.use({ l: 'paint', c: [0.07, 0.09, 0.06], r: 0.6, g: 0.2 }); k.rbox(0.42, y + 0.19, 1.25, 0.32, 0.34, 0.62, 0.03, { seg: k.n(2, 1) });
    k.use(PAINT, { tint: 0, c: [0.55, 0.13, 0.02], r: 0.45 });
    k.at([0.44, y + 0.13, 0.25], [Math.PI / 2, 0, 0], () => k.lathe([[0.0, -0.2], [0.09, -0.2], [0.1, -0.1], [0.1, 0.16], [0.04, 0.24], [0.0, 0.24]],
      { seg: k.n(12, 6) }));
  }
  yield; yield* weather(k, from, S, o.dirt ?? 0.9, 0, o.seed || 4); const zf = (y) => lerp(2.06, 1.98, (y - 1.13) / 0.72) + 0.013;
  for (const [n, x, y, w, r] of [['paw', -0.46, 1.34, 0.14, 0.1], ['antlers', 0.45, 1.72, 0.18, 0], ['pine', -0.5, 1.6, 0.14, -0.1]])
    sticker(k, n, x, y, zf(y), w, [-0.11, 0, r]);
  return { S, mirrors: [[0.9, 1.18, -0.6, 1], [-0.9, 1.18, -0.6, -1]], box: [0.93, 0.98, 2.25], mass: 2000 };
}

/** The family van: rounded nose, pop-up roof, curtains, everything a bit sun-bleached. o.lower = colour below the waist strip. */
export function* van(k, o = {}) {
  const S = { z0: -2.3, z1: 2.25, hw: 0.925, rf: 0.24, rr: 0.16, sill: 0.46, R: 0.34, Ra: 0.42, axles: [-1.4, 1.2], crease: 1.0, sh: 0.03, top: () => 1.18 }, from = k.nv,
    A = { z0: -2.24, z1: 2.2, y0: 1.16, w0: 0.892, tz0: -1.72, tz1: 2.06, y1: 1.98, w1: 0.76, r: 0.24, sh: 0.12 };
  let cab; const top = o.top || [0.72, 0.68, 0.58];
  bothSides(k, () => { shell(k, S); cab = house(k, A, { tint: 0, c: top }); roofCap(k, A, 0.05, { tint: 0, c: top }); }); yield;
  pane(k, [cab.front(0.7, 0.1), cab.front(-0.7, 0.1), cab.front(-0.6, 0.86), cab.front(0.6, 0.86)], { r: 0.12, bulge: 0.9, out: 0.02 });
  pane(k, [cab.front(-0.58, 0.14, 1), cab.front(0.58, 0.14, 1), cab.front(0.5, 0.8, 1), cab.front(-0.5, 0.8, 1)], { r: 0.1, bulge: 0.6, out: 0.012 });
  bothSides(k, () => {
    for (const [a, b, c] of [[0.1, 0.285, 0.05], [0.33, 0.56, 0], [0.6, 0.86, 0]]) {
      pane(k, [cab.side(b, 0.12), cab.side(a, 0.12), cab.side(a + c * 0.4, 0.82), cab.side(b, 0.82)], { r: 0.07 });
      if (k.hi && !c) {
        k.use({ l: 'fabric', c: [0.5, 0.2, 0.05], r: 0.9, in: 1 });
        for (const [e, f] of [[a + 0.012, a + 0.05], [b - 0.05, b - 0.012]]) k.grid(6, 1, (u, v) => {
          const p = cab.side(lerp(e, f, u), 0.16 + 0.62 * v); p[0] += 0.008 + 0.0035 * (Math.round(u * 6) % 2); return p;
        }, { flip: true });
      }
    }
    const X = 0.928; line(k, [[X - 0.02, 1.15, -1.0], [X, 0.95, -1.0], [X - 0.03, 0.5, -0.94]], 0.0055);
    for (const z of [-0.9, 0.25]) line(k, [[X - 0.02, 1.15, z], [X, 0.95, z], [X - 0.03, 0.5, z]], 0.0055);
    if (k.hi) { k.use(CHROME); k.box(X + 0.01, 1.06, -1.12, 0.02, 0.022, 0.13, { bevel: 0.006 }); k.box(X + 0.01, 1.06, -0.8, 0.02, 0.022, 0.13, { bevel: 0.006 }); }
  });
  yield; k.use({ l: 'paint', c: [0.6, 0.58, 0.52], r: 0.3, m: 0.6, j: 0 });
  bothSides(k, () => k.tube([[0.0, 1.15, -2.305], [0.68, 1.15, -2.3], [0.88, 1.15, -2.2], [0.926, 1.15, -2.02], [0.926, 1.15, 2.05], [0.86, 1.15, 2.2],
    [0.0, 1.15, 2.255]], 0.016, { seg: 5 }));
  k.use({ l: 'canvas', c: [0.5, 0.42, 0.28], tr: 0.5 }); k.box(0, 2.18, 0.35, 1.2, 0.36, 2.3, { skip: '-y' }); k.use(PAINT, { tint: 0, c: top, g: 0.12 });
  k.at([0, 2.36, 0.35], [0.045, 0, 0], () => k.rbox(0, 0.05, 0, 1.36, 0.14, 2.55, 0.06, { seg: k.n(3, 1) })); // pop-up roof
  bothSides(k, () => {
    k.use(CHROME); k.cyl([0.62, 0.86, -2.25], [0.62, 0.86, -2.325], 0.115, 0.105, { seg: k.n(20, 8) }); k.use(LENS);
    k.lathe([[0.1, 0], [0.085, 0.016], [0, 0.03]], { at: [0.62, 0.86, -2.325], rot: [-Math.PI / 2, 0, 0], seg: k.n(18, 8) });
    lamp(k, 0.62, 1.05, -2.3, 0.15, 0.05, AMBER); lamp(k, 0.76, 0.88, 2.235, 0.1, 0.24, RED, true);
  });
  k.use(BLACK); for (let i = 0; i < k.n(4, 0); i++) k.box(0, 0.72 + i * 0.035, -2.303, 0.8, 0.014, 0.012, {}); k.use(PAINT, { tint: 0, c: [0.62, 0.6, 0.55], r: 0.4 });
  k.rbox(0, 0.52, -2.36, 1.8, 0.17, 0.12, 0.05, { seg: k.n(3, 1) }); k.rbox(0, 0.52, 2.32, 1.76, 0.17, 0.12, 0.05, { seg: k.n(3, 1) });
  yield; under(k, S, { rim: [0.62, 0.6, 0.55] }); yield; plate(k, 'plateC', 0, 0.72, 2.262, true); plate(k, 'plateC', 0, 0.54, -2.425, false);
  sticker(k, 'family', -0.42, 0.98, 2.268, 0.34); sticker(k, 'fish', 0.36, 0.98, 2.268, 0.18, [0, 0, 0.05]);
  if (k.hi) { k.use(BLACK); for (const s of [-0.35, 0.3]) k.tube([[s, 1.19, -2.2], [s + 0.14, 1.26, -2.17], [s + 0.44, 1.3, -2.12]], 0.007, { seg: 4 }); }
  yield; yield* weather(k, from, S, o.dirt ?? 0.35, 0.5, 7); return { S, mirrors: [[0.9, 1.2, -1.75, 1], [-0.9, 1.2, -1.75, -1]], box: [0.95, 1.15, 2.4], mass: 1700 };
}

/** Riveted aluminium-and-paint camper with a striped awning. The door side faces +X. */
export function* trailer(k, o = {}) {
  const from = k.nv, W = 1.06, prof = (n) => {
    const P = [[-2.35, 0.62], [-2.42, 1.2], [-2.3, 1.95], [-1.9, 2.42], [-1.2, 2.56], [1.2, 2.56], [1.95, 2.42], [2.32, 2.0], [2.42, 1.3], [2.3, 0.62]];
    return curve(P.map((p) => [p[0], p[1]]), n);
  }, P = prof(k.n(4, 1)), n = P.length - 1, stripe = o.stripe || [0.06, 0.24, 0.26];
  bothSides(k, () => {
    k.use({ l: 'paint', c: [0.74, 0.72, 0.65], r: 0.36, g: 0.12, j: 0 }); k.extrude([...P], 0.004, { faces: '' });
    k.at([W, 0, 0], [0, Math.PI / 2, 0], () => k.extrude(P.map(([z, y]) => [-z, y]), 0.02, { faces: 'b' }));
    k.grid(1, n, (u, v) => { const [z, y] = P[Math.round(v * n)]; return [u * W, y, z]; }, { flip: true }); k.use(CHROME, { r: 0.35 });
    k.tube(P.map(([z, y]) => [W + 0.002, y, z]), 0.014, { seg: 5 }); if (k.hi) for (const z of [-1.5, -0.55, 0.55, 1.5]) k.box(W + 0.012, 1.6, z, 0.004, 1.9, 0.02, {});
  });
  // dirt along the lower edge; the plain model has no points close above it and would be streaked to the windows
  if (k.hi) k.paint(from, (x, y, z, nx, ny, nz, c) => { if (c.c[0] > 0.6 && y > 0.6 && y < 0.64) c.g = 0.5; });
  bothSides(k, () => {
    k.use({ l: 'paint', c: stripe, r: 0.4, g: 0.12, j: 0 });
    k.at([W + 0.013, 0, 0], [0, Math.PI / 2, 0], () => k.extrude([[-2.36, 0.98], [2.38, 0.98], [2.4, 1.22], [0.6, 1.22], [0.25, 1.34], [-0.1, 1.34], [-0.45, 1.22],
      [-2.38, 1.22]], 0.004, { faces: 'b' }));
  });
  yield; const win = (side, z, y, w, h) => pane(k, side > 0 ? [[W + 0.014, y - h / 2, z + w / 2], [W + 0.014, y - h / 2, z - w / 2], [W + 0.014, y + h / 2, z - w / 2],
    [W + 0.014, y + h / 2, z + w / 2]] : [[-W - 0.014, y - h / 2, z - w / 2], [-W - 0.014, y - h / 2, z + w / 2], [-W - 0.014, y + h / 2, z + w / 2],
    [-W - 0.014, y + h / 2, z - w / 2]], { r: 0.08, seal: 0.02, sealMat: CHROME, mat: WINDOW });
  const cloth = (side, z, y, w, h) => {
    if (!k.hi) return; k.use({ l: 'fabric', c: [0.52, 0.46, 0.33], r: 0.95, in: 1, e: 0.03 });
    for (const e of [-1, 1])
      k.grid(8, 1, (u, v) => [side * (W + 0.022 + 0.005 * (Math.round(u * 8) % 2)), y - h * 0.44 + v * h * 0.88, z + e * (w * 0.46 - u * w * 0.17)],
      { flip: side * e < 0 });
  };
  for (const [q, z, y, w, h] of [[1, 1.45, 1.78, 0.95, 0.55], [1, -1.6, 1.78, 0.7, 0.5], [-1, 0.9, 1.78, 1.1, 0.55], [-1, -1.3, 1.78, 0.8, 0.5]]) {
    win(q, z, y, w, h); cloth(q, z, y, w, h);
  }
  pane(k, [[0.6, 1.5, -2.415], [-0.6, 1.5, -2.415], [-0.55, 1.93, -2.33], [0.55, 1.93, -2.33]], { r: 0.1, out: 0.03, seal: 0.02, sealMat: CHROME });
  yield;
  // both ends: the stripe carries on round, a window at the back, a rub rail, a bumper
  const end = (sg, y) => {
    let z = 0;
    for (let i = 0; i < n; i++) {
      const [z0, y0] = P[i], [z1, y1] = P[i + 1]; if (Math.sign(z0 + z1) === sg && (y - y0) * (y - y1) <= 0 && y0 !== y1) z = lerp(z0, z1, (y - y0) / (y1 - y0));
    }
    return z;
  };
  for (const sg of [-1, 1]) {
    k.use({ l: 'paint', c: stripe, r: 0.4, g: 0.12, j: 0 });
    k.grid(1, 3, (u, v) => { const y = 0.98 + 0.24 * v; return [(u * 2 - 1) * (W + 0.01), y, end(sg, y) + sg * 0.006]; }, { flip: sg < 0 });
    if (k.hi) for (const y of [0.78, 1.36, 2.1]) { k.use(CHROME, { r: 0.35 }); k.box(0, y, end(sg, y) + sg * 0.004, 2 * W, 0.014, 0.012, {}); }
  }
  pane(k, [[-0.62, 1.48, end(1, 1.48)], [0.62, 1.48, end(1, 1.48)], [0.56, 1.94, end(1, 1.94)], [-0.56, 1.94, end(1, 1.94)]],
    { r: 0.1, out: 0.022, seal: 0.02, sealMat: CHROME, mat: WINDOW });
  if (k.hi) {
    k.use({ l: 'fabric', c: [0.52, 0.46, 0.33], r: 0.95, in: 1, e: 0.03 });
    for (const e of [-1, 1]) k.grid(8, 1, (u, v) => {
      const y = 1.53 + v * 0.36; return [e * (0.54 - 0.04 * v - u * 0.2), y, end(1, y) + 0.034 + 0.005 * (Math.round(u * 8) % 2)];
    }, { flip: e > 0 });
  }
  for (const s of [-1, 1]) { lamp(k, s * 0.92, 2.2, end(1, 2.2) + 0.01, 0.07, 0.045, AMBER, true); lamp(k, s * 0.8, 1.12, end(1, 1.12) + 0.012, 0.1, 0.1, AMBER, true); }
  k.use(STEEL, { g: 0.35 }); k.box(0, 0.58, 2.4, 1.9, 0.09, 0.06, { bevel: 0.012 });
  k.use({ l: 'paint', c: [0.7, 0.68, 0.6], r: 0.4, g: 0.15 }); k.box(W + 0.02, 1.5, -0.55, 0.035, 1.8, 0.66, { bevel: 0.012 });
  line(k, [[W + 0.04, 0.6, -0.89], [W + 0.04, 2.4, -0.89], [W + 0.04, 2.4, -0.21], [W + 0.04, 0.6, -0.21]], 0.006);
  k.at([W + 0.026, 0, -0.55], 0, () => pane(k, [[0.014, 1.75, 0.2], [0.014, 1.75, -0.2], [0.014, 2.18, -0.2], [0.014, 2.18, 0.2]],
    { r: 0.06, seal: 0.016, sealMat: CHROME, mat: WINDOW }));
  k.use(CHROME); k.box(W + 0.05, 1.45, -0.28, 0.03, 0.03, 0.1, { bevel: 0.008 }); k.use(STEEL, { g: 0.4 });
  k.box(W + 0.28, 0.32, -0.55, 0.4, 0.04, 0.62, { bevel: 0.008 }); for (const z of [-0.8, -0.3]) k.box(W + 0.28, 0.16, z, 0.36, 0.32, 0.03, {});
  yield; k.use({ l: 'ground', c: [0.05, 0.045, 0.04], r: 0.95, in: 1 }); k.box(0, 0.52, 0, 1.9, 0.2, 4.4, { skip: '+y' });
  for (const s of [-1, 1]) wheel(k, s * 0.98, 0.33, 0.35, s, { R: 0.33, w: 0.2, rim: [0.6, 0.58, 0.52] });
  bothSides(k, () => {
    k.use({ l: 'paint', c: stripe, r: 0.4, g: 0.3, j: 0 });
    k.tube([...Array(9)].map((_, i) => {
      const t = (i / 8) * Math.PI; return [W + 0.02, 0.36 + Math.sin(t) * 0.42, 0.35 - Math.cos(t) * 0.45];
    }), 0.05, { seg: k.n(6, 4), squash: [1, 0.5] });
  });
  k.use(STEEL, { g: 0.4 }); for (const s of [-1, 1]) k.beam([s * 0.5, 0.5, -2.3], [0, 0.5, -3.25], 0.06, 0.08);
  k.cyl([0, 0.02, -3.05], [0, 0.62, -3.05], 0.028, 0.028, { seg: k.n(8, 5) }); k.box(0, 0.02, -3.05, 0.18, 0.03, 0.18, {});
  k.cyl([0, 0.55, -3.2], [0, 0.55, -3.42], 0.05, 0.035, { seg: k.n(8, 5) });
  for (const x of [-0.17, 0.17]) {
    k.use({ l: 'paint', c: [0.6, 0.6, 0.57], r: 0.4, g: 0.25 });
    k.lathe([[0, 0], [0.13, 0.0], [0.15, 0.05], [0.15, 0.38], [0.1, 0.48], [0.05, 0.5], [0.05, 0.56], [0, 0.56]], { at: [x, 0.55, -2.72], seg: k.n(14, 7) });
  }
  for (const x of [-0.85, 0.85]) for (const z of [-2.1, 2.1]) {
    k.use(STEEL); k.beam([x, 0.5, z], [x, 0.03, z + (z > 0 ? 0.12 : -0.12)], 0.04, 0.04); k.use({ l: 'wood', c: [0.3, 0.24, 0.16] });
    k.box(x, 0.02, z + (z > 0 ? 0.12 : -0.12), 0.24, 0.04, 0.24, {});
  }
  for (const s of [-1, 1]) lamp(k, s * 0.8, 0.8, 2.36, 0.12, 0.12, RED, true); k.use({ l: 'paint', c: [0.66, 0.64, 0.58], r: 0.5 });
  k.rbox(0.2, 2.62, 0.4, 0.6, 0.14, 0.6, 0.04, { seg: k.n(2, 1) }); plate(k, 'plateC', 0, 0.8, 2.37, true); return { box: [1.1, 1.3, 2.45], mass: 1300 };
}
/** Awning cloth and poles for the trailer, separate so it can come down. Origin like the trailer's. */
export function awning(k) {
  const W = 1.09; const A = { l: 'canvas', c: [0.62, 0.58, 0.46], tr: 0.55, j: 0 }, B = { ...A, c: [0.09, 0.27, 0.25] };
  const at = (u, v) => [W + v * 2.1, 2.36 - v * 0.42 - 0.07 * Math.sin(v * Math.PI) - 0.02 * Math.sin(u * Math.PI * 4) * v, lerp(-1.7, 1.7, u)];
  k.bands(14, 'u', k.n(2, 1), k.n(6, 3), at, [A, B], { two: 0.006 });
  k.bands(14, 'u', k.n(4, 1), 1, (u, v) => {
    const p = at(u, 1); return [p[0] + 0.004, p[1] - v * (0.13 + 0.07 * Math.abs(Math.sin(u * Math.PI * 14))), p[2]];
  }, [A, B], { two: 0.005 });
  k.use(STEEL);
  for (const z of [-1.66, 1.66]) {
    k.cyl([W + 2.08, 0, z], [W + 2.08, 1.94, z], 0.018, 0.018, { seg: k.n(8, 5) }); k.use({ l: 'rope', c: [0.55, 0.5, 0.4] });
    k.tube([[W + 2.08, 1.92, z], [W + 3.0, 0.02, z + Math.sign(z) * 0.4]], 0.005, { seg: 4 }); k.use(STEEL);
  }
  k.cyl([W + 2.08, 1.94, -1.7], [W + 2.08, 1.94, 1.7], 0.016, 0.016, { seg: k.n(8, 5) });
}
