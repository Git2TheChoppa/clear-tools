// Where to put a camera so that the picture is of something: no trunk, hill or branch in the way, sky behind it, the sun not in the lens.
// Used by the trail cameras (trailcam.js) and by the replay (replay.js).
import { clamp } from '../core/math.js';

/** Where the branches begin and how far they reach, both as a share of the height of the tree. */
const CROWN = { spruce: [0.05, 0.18], pine: [0.45, 0.17], birch: [0.3, 0.18], aspen: [0.42, 0.14], apple: [0.25, 0.5] };
/** Bushes and saplings: height and how far they reach, in metres. They are food, not trees, and nothing bumps into them. */
const BUSH = { willow: [2.4, 1.1], aspen: [3.6, 0.8] };

export function createViewfinder(G) {
  const near = [];
  const V = {
    /** How many crowns and bushes stand between two points. The one you stand in counts twice. */
    leaves(ax, ay, az, bx, by, bz) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let n = 0; near.length = 0; G.colliders.query((ax + bx) / 2, (az + bz) / 2, Math.sqrt(l2) / 2 + 4, near);
      for (const it of near) {
        const c = it.kind === 'tree' && CROWN[it.ref?.kind]; if (!c || it.h < 1.5) continue; const u = clamp(((it.x - ax) * dx + (it.z - az) * dz) / l2), k = (ay + (by - ay) * u - it.y) / it.h; if (k > 1 || k < c[0]) continue;
        const f = (k - c[0]) / (1 - c[0]), r = c[1] * Math.max(it.h, 7) * (it.ref.kind === 'spruce' ? 1.15 - f : Math.sqrt(Math.sin(Math.min(1, f + 0.12) * Math.PI))) + (u < 0.12 ? 0.9 : 0.25); if (Math.hypot(ax + dx * u - it.x, az + dz * u - it.z) < r) n += u < 0.12 ? 2 : 1;
      }
      for (const e of G.veg.edibles) {
        const b = BUSH[e.kind]; if (!b) continue; const u = clamp(((e.x - ax) * dx + (e.z - az) * dz) / l2); if (Math.hypot(ax + dx * u - e.x, az + dz * u - e.z) < b[1] && ay + (by - ay) * u < e.y + b[0] * (e.thing?.sy || 1)) n += u < 0.12 ? 2 : 1;
      }
      return n;
    },
    /** Nothing solid between the two, and no ground. thick = how wide a gap it takes. */
    clear(ax, ay, az, bx, by, bz, gap = 0.6, thick = 0) { const x = bx - ax, y = by - ay, z = bz - az, d = Math.hypot(x, y, z) || 1; return !G.colliders.raycast(ax, ay, az, x / d, y / d, z / d, d - gap, { r: thick }) && !(G.terrain.raycast(ax, ay, az, x / d, y / d, z / d, d - gap) >= 0); },
    /** Is there sky or at least open air behind the second point, seen from the first? */
    open(ax, ay, az, bx, by, bz, far = 90) { const x = bx - ax, y = by - ay, z = bz - az, d = Math.hypot(x, y, z) || 1, ex = bx + (x / d) * 14, ey = by + (y / d) * 14, ez = bz + (z / d) * 14; return !(G.terrain.raycast(bx, by, bz, x / d, y / d, z / d, far) >= 0) && V.leaves(bx, by, bz, ex, ey, ez) === 0; },
    /** -1 looking straight into the sun, 1 with the sun behind you, near 0 when there is none to speak of. */
    sun(ax, az, bx, bz) { const s = G.u.uSunDir.value, x = bx - ax, z = bz - az, d = Math.hypot(x, z) || 1, h = Math.hypot(s[0], s[2]) || 1; return -((x * s[0] + z * s[2]) / (d * h)) * s[3] * (1 - Math.min(1, Math.max(0, s[1]))); },
  };
  return V;
}
