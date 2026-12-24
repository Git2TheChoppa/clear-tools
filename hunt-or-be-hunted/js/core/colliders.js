// Static collision world: vertical cylinders (trunks, rocks) and yaw-rotated boxes (buildings, trucks), in an 8 m hash grid.
const C = 8, key = (i, j) => (i + 512) * 1024 + (j + 512);
export function createColliders(G) {
  const grid = new Map(), items = new Map(); let nextId = 1, stamp = 0;
  const cells = (it, fn) => { const R = it.R, a = Math.floor((it.x - R) / C), b = Math.floor((it.x + R) / C), c = Math.floor((it.z - R) / C), d = Math.floor((it.z + R) / C); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) fn(key(i, j)); };
  const add = (it) => { it.id = nextId++; it.stamp = 0; items.set(it.id, it); cells(it, (k) => { let g = grid.get(k); if (!g) grid.set(k, (g = [])); g.push(it); }); return it; };
  const api = {
    items,
    /** y defaults to the ground. `soft` colliders (saplings, bushes) do not block movement but do report hits. ref = owner object. */
    addCylinder({ x, z, r, h = 6, y, kind = 'tree', ref = null, soft = false }) { return add({ shape: 'cyl', x, z, r, R: r, y: y ?? G.terrain.heightAt(x, z), h, kind, ref, soft }); },
    addBox({ x, z, hx, hz, rot = 0, h = 3, y, kind = 'building', ref = null, soft = false }) { return add({ shape: 'box', x, z, hx, hz, rot, c: Math.cos(rot), s: Math.sin(rot), R: Math.hypot(hx, hz), y: y ?? G.terrain.heightAt(x, z), h, kind, ref, soft }); },
    remove(it) { if (typeof it === 'number') it = items.get(it); if (!it || !items.has(it.id)) return; items.delete(it.id); cells(it, (k) => { const g = grid.get(k); const i = g ? g.indexOf(it) : -1; if (i >= 0) g.splice(i, 1); }); },
    /** Move a collider (vehicles). */
    move(it, x, z, rot, y) { api.remove(it); it.x = x; it.z = z; if (rot !== undefined && it.shape === 'box') { it.rot = rot; it.c = Math.cos(rot); it.s = Math.sin(rot); } it.y = y ?? G.terrain.heightAt(x, z); items.set(it.id, it); cells(it, (k) => { let g = grid.get(k); if (!g) grid.set(k, (g = [])); g.push(it); }); },
    /** All colliders whose footprint is within r of (x,z). */
    query(x, z, r, out = []) { stamp++; const a = Math.floor((x - r) / C), b = Math.floor((x + r) / C), c = Math.floor((z - r) / C), d = Math.floor((z + r) / C); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const g = grid.get(key(i, j)); if (g) for (const it of g) if (it.stamp !== stamp) { it.stamp = stamp; if (api.dist(it, x, z) <= r) out.push(it); } } return out; },
    /** Distance from a point to the footprint edge (0 inside). */
    dist(it, x, z) { const dx = x - it.x, dz = z - it.z; if (it.shape === 'cyl') return Math.max(0, Math.hypot(dx, dz) - it.r); const u = Math.abs(dx * it.c - dz * it.s) - it.hx, v = Math.abs(dx * it.s + dz * it.c) - it.hz; return Math.hypot(Math.max(0, u), Math.max(0, v)); },
    /** Push a circle out of solids. Mutates pos {x,y,z}. Returns the hardest contact {it, nx, nz, depth} or null. */
    resolve(pos, r, { ignore, feet = pos.y } = {}) {
      let best = null; const near = api.query(pos.x, pos.z, r, api._tmp = []);
      for (const it of near) {
        if (it.soft || it.kind === ignore || feet > it.y + it.h - 0.05 || feet + 1.6 < it.y) continue;
        const dx = pos.x - it.x, dz = pos.z - it.z; let nx, nz, depth;
        if (it.shape === 'cyl') { const d = Math.hypot(dx, dz) || 1e-4; depth = r + it.r - d; if (depth <= 0) continue; nx = dx / d; nz = dz / d; }
        else {
          const u = dx * it.c - dz * it.s, v = dx * it.s + dz * it.c, cu = Math.max(-it.hx, Math.min(it.hx, u)), cv = Math.max(-it.hz, Math.min(it.hz, v)); let ex = u - cu, ez = v - cv, d = Math.hypot(ex, ez);
          if (d > 1e-5) { depth = r - d; if (depth <= 0) continue; ex /= d; ez /= d; }
          else { const pu = it.hx - Math.abs(u), pv = it.hz - Math.abs(v); if (pu < pv) { ex = Math.sign(u) || 1; ez = 0; depth = pu + r; } else { ex = 0; ez = Math.sign(v) || 1; depth = pv + r; } }
          nx = ex * it.c + ez * it.s; nz = -ex * it.s + ez * it.c;
        }
        pos.x += nx * depth; pos.z += nz * depth; if (!best || depth > best.depth) best = { it, nx, nz, depth };
      }
      return best;
    },
    /** First collider along a ray. dir must be unit length. Returns {t, it} or null. `r` fattens the ray. */
    raycast(ox, oy, oz, dx, dy, dz, max = 200, { skip, r = 0 } = {}) {
      stamp++; let best = null; const hl = Math.hypot(dx, dz); const steps = Math.ceil((max * hl) / (C * 0.5)) + 1;
      for (let s = 0; s <= steps; s++) {
        const tt = hl < 1e-5 ? 0 : (s * C * 0.5) / hl; if (best && tt > best.t + C / Math.max(hl, 0.1)) break;
        const cx = Math.floor((ox + dx * tt) / C), cz = Math.floor((oz + dz * tt) / C);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const g = grid.get(key(cx + a, cz + b)); if (!g) continue;
          for (const it of g) {
            if (it.stamp === stamp) continue; it.stamp = stamp; if (it.soft || (skip && skip(it))) continue;
            let t = -1; const px = ox - it.x, pz = oz - it.z;
            if (it.shape === 'cyl') { const A = dx * dx + dz * dz, B = px * dx + pz * dz, CC = px * px + pz * pz - (it.r + r) ** 2; if (A < 1e-8) { if (CC > 0) continue; t = 0; } else { const D = B * B - A * CC; if (D < 0) continue; t = (-B - Math.sqrt(D)) / A; if (t < 0) { if (CC < 0) t = 0; else continue; } } }
            else { const u = px * it.c - pz * it.s, v = px * it.s + pz * it.c, du = dx * it.c - dz * it.s, dv = dx * it.s + dz * it.c; let t0 = 0, t1 = max; for (const [p, d, h] of [[u, du, it.hx + r], [v, dv, it.hz + r]]) { if (Math.abs(d) < 1e-8) { if (Math.abs(p) > h) { t0 = 1; t1 = 0; } } else { let a1 = (-h - p) / d, b1 = (h - p) / d; if (a1 > b1) [a1, b1] = [b1, a1]; t0 = Math.max(t0, a1); t1 = Math.min(t1, b1); } } if (t0 > t1) continue; t = t0; }
            if (t > max || (best && t >= best.t)) continue; const y = oy + dy * t; if (y < it.y - 0.5 || y > it.y + it.h) continue;
            best = { t, it };
          }
        }
      }
      return best;
    },
  };
  return api;
}
/** 0..1: how clearly a point can be seen from another. 0 = blocked by ground, trunks count as partial cover, foliage thickens with distance. */
export function sightLine(G, ax, ay, az, bx, by, bz) {
  let dx = bx - ax, dy = by - ay, dz = bz - az; const L = Math.hypot(dx, dy, dz) || 1e-3; dx /= L; dy /= L; dz /= L;
  const T = G.terrain; const n = Math.max(2, Math.min(26, Math.ceil(L / 6))); let dens = 0;
  for (let i = 1; i < n; i++) { const t = (i / n) * L, x = ax + dx * t, z = az + dz * t, y = ay + dy * t, h = T.heightAt(x, z); if (y < h - 0.15) return 0; if (y < h + 7) dens += (T.forestAt(x, z) * (G.veg?.sightDensity ?? 1) * L) / n; }
  let v = Math.exp(-dens * 0.011);
  const hit = G.colliders.raycast(ax, ay, az, dx, dy, dz, L - 0.8, { skip: (it) => it.kind === 'tree' && it.r < 0.09 });
  if (hit) v *= hit.it.kind === 'tree' ? 0.35 : hit.it.kind === 'bush' ? 0.5 : 0.04;
  return v;
}
