# Clay: a solid is a list of strokes (signed distances in metres), each with the box in which it can change anything. The same list is asked on a grid for the
# rough mesh and at points to press a fine mesh onto the surface. Everything is symmetric in x: strokes are given for the side x > 0.
import numpy as np
F = np.float32
def nrm(a): a = np.asarray(a, float); return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def curve(rows, m):  # monotone cubic through the rows, m + 1 samples evenly spread by length of the first three columns
    from scipy.interpolate import PchipInterpolator, CubicSpline
    r = np.asarray(rows, float); d = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(r[:, :3], axis=0), axis=1), 1e-6))]; t = np.linspace(0, d[-1], m + 1)
    c = CubicSpline(d, r[:, :3], bc_type='natural')(t) if len(r) > 2 else np.stack([np.interp(t, d, r[:, i]) for i in range(3)], 1)
    return np.c_[c, PchipInterpolator(d, r[:, 3:])(t)] if r.shape[1] > 3 else c

# ---------------------------------------------------------------- strokes: objects with a box (lo, hi) and distance(x, y, z)
class Egg:  # ellipsoid; R: its own axes as rows
    def __init__(s, c, r, R=None):
        s.c, s.r, s.R = np.asarray(c, F), np.asarray(r, F), None if R is None else np.asarray(R, F); e = np.asarray(r, float) if R is None else np.sqrt(((np.asarray(R, float).T * np.asarray(r, float)) ** 2).sum(1)); s.lo, s.hi = s.c - e, s.c + e
    def __call__(s, x, y, z):
        x, y, z = x - s.c[0], y - s.c[1], z - s.c[2]
        if s.R is not None: R = s.R; x, y, z = R[0, 0] * x + R[0, 1] * y + R[0, 2] * z, R[1, 0] * x + R[1, 1] * y + R[1, 2] * z, R[2, 0] * x + R[2, 1] * y + R[2, 2] * z
        a, b, c = s.r; X, Y, Z = x / a, y / b, z / c; k0 = np.sqrt(X * X + Y * Y + Z * Z); X, Y, Z = X / a, Y / b, Z / c; k1 = np.sqrt(X * X + Y * Y + Z * Z); return k0 * (k0 - 1) / np.maximum(k1, F(1e-6))
def muscle(a, b, w, t, n=(1, 0, 0), over=1.): a, b = np.asarray(a, float), np.asarray(b, float); d = nrm(b - a); n = np.asarray(n, float); n = nrm(n - d * (n @ d)); return Egg((a + b) / 2, (np.linalg.norm(b - a) / 2 * over, w, t), np.stack([d, np.cross(n, d), n]))  # a spindle from a to b, w wide, t thick along n
def close(C, x, y, z):  # the segments of a path that can be the nearest one to any of these points
    if not x.size: return ()
    lo, hi = np.array([x.min(), y.min(), z.min()]), np.array([x.max(), y.max(), z.max()]); c = (lo + hi) / 2; r = float(np.linalg.norm(hi - lo)) / 2; d = np.linalg.norm(C[:, :3] - c, axis=1); l = np.linalg.norm(np.diff(C[:, :3], axis=0), axis=1); return np.nonzero(np.minimum(d[:-1], d[1:]) - l / 2 <= d.min() + 2 * r + 1e-6)[0]
class Loft:
    """A body along a path. Rows: x, y, z, front, back, outer, inner[, exponent]. The frame lies in the plane of symmetry: for a leg that runs down 'front' is +z, for a trunk that runs
    forward it is up. caps: how far the ends bulge, in units of the end's own size."""
    def __init__(s, rows, m=36, n=2.2, caps=(.6, .6), straight=False):  # straight: the place on the path is read off the line from end to end (for a trunk: no facets where the path bends)
        r = np.asarray(rows, float); r = np.c_[r, np.full(len(r), n)] if r.shape[1] == 7 else r; q = curve(r, m); s.q = q; s.C = q[:, :3].astype(F); s.E = q[:, 3:7].astype(F); s.n = q[:, 7].astype(F); s.caps = caps
        e = q[:, 3:7].max(1); s.lo, s.hi = (q[:, :3] - e[:, None]).min(0), (q[:, :3] + e[:, None]).max(0); T = nrm(np.gradient(q[:, :3], axis=0)); s.T = T.astype(F); U = np.stack([0 * T[:, 0], T[:, 2], -T[:, 1]], 1); s.U = nrm(U).astype(F); s.line = None
        if straight: a, b = q[0, :3], q[-1, :3]; d = (b - a) / ((b - a) @ (b - a)); k = (q[:, :3] - a) @ d; s.line = a.astype(F), d.astype(F), k.astype(F)
    def near(s, x, y, z):  # nearest place on the path: segment and share
        if s.line: a, d, k = s.line; return np.interp((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2], k, np.arange(len(k))).astype(F)
        best = np.full(x.shape, F(1e9)); at = np.zeros(x.shape, F); C = s.C
        for i in close(C, x, y, z):
            a, d = C[i], C[i + 1] - C[i]; dd = float(d @ d) + 1e-12; px, py, pz = x - a[0], y - a[1], z - a[2]; t = (px * d[0] + py * d[1] + pz * d[2]) / F(dd); np.clip(t, 0, 1, out=t); px = px - t * d[0]; py = py - t * d[1]; pz = pz - t * d[2]; q = px * px + py * py + pz * pz; m = q < best; best[m] = q[m]; at[m] = i + t[m]
        return at
    def __call__(s, x, y, z):
        at = s.near(x, y, z); i = np.minimum(at.astype(np.int32), len(s.C) - 2); f = at - i; g = 1 - f; pick = lambda A: A[i] * g[..., None] + A[i + 1] * f[..., None]; C = pick(s.C); E = pick(s.E); U = pick(s.U); T = pick(s.T); n = s.n[i] * g + s.n[i + 1] * f
        qx, qy, qz = x - C[..., 0], y - C[..., 1], z - C[..., 2]; u = qx * U[..., 0] + qy * U[..., 1] + qz * U[..., 2]; w = qx * T[..., 0] + qy * T[..., 1] + qz * T[..., 2]; v = qx
        ru = np.where(u > 0, E[..., 0], E[..., 1]); rv = np.where(v > 0, E[..., 2], E[..., 3]); cap = np.where(at < .5, s.caps[0], s.caps[1]) * E.min(-1); cap = np.maximum(cap, F(1e-4))
        rho = (np.abs(u / ru) ** n + np.abs(v / rv) ** n + np.abs(w / cap) ** n) ** (1 / n); d = np.sqrt(u * u + v * v + w * w); return d * (1 - 1 / np.maximum(rho, F(1e-3)))
class Rope:  # round cones joined along points (x, y, z, r)
    def __init__(s, pts, m=0):
        p = np.asarray(pts, float); p = curve(p, m) if m else p; s.p = p.astype(F); s.lo, s.hi = (p[:, :3] - p[:, 3:]).min(0), (p[:, :3] + p[:, 3:]).max(0)
    def __call__(s, x, y, z):
        o = None
        for a, b in zip(s.p[:-1], s.p[1:]): d = b - a; dd = F(max(float(d[:3] @ d[:3]), 1e-12)); px, py, pz = x - a[0], y - a[1], z - a[2]; t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / dd, 0, 1); px, py, pz = px - t * d[0], py - t * d[1], pz - t * d[2]; q = np.sqrt(px * px + py * py + pz * pz) - (a[3] + d[3] * t); o = q if o is None else np.minimum(o, q)
        return o
class Turned:  # a stroke in a frame of its own: p = o + M @ q; M must be a rotation (times a scale)
    def __init__(s, f, o, M, k=1.):
        s.f, s.o, s.M, s.k = f, np.asarray(o, F), np.asarray(M, F), F(k); c = np.array([[f.lo[0] if i & 1 else f.hi[0], f.lo[1] if i & 2 else f.hi[1], f.lo[2] if i & 4 else f.hi[2]] for i in range(8)]) * k; w = c @ np.asarray(M).T + np.asarray(o); s.lo, s.hi = w.min(0), w.max(0)
    def __call__(s, x, y, z): x, y, z = x - s.o[0], y - s.o[1], z - s.o[2]; M = s.M; k = s.k; return s.f((M[0, 0] * x + M[1, 0] * y + M[2, 0] * z) / k, (M[0, 1] * x + M[1, 1] * y + M[2, 1] * z) / k, (M[0, 2] * x + M[1, 2] * y + M[2, 2] * z) / k) * k
class Fn:  # any function with a box
    def __init__(s, f, lo, hi): s.f, s.lo, s.hi = f, np.asarray(lo, float), np.asarray(hi, float)
    def __call__(s, x, y, z): return s.f(x, y, z)
class Line:  # what a tool leaves when it is drawn along a path: rows x, y, z, width, depth (> 0 a furrow, < 0 a welt)
    def __init__(s, rows, m=0, sharp=2.):
        r = np.asarray(rows, float); r = curve(r, m) if m else r; s.r = r.astype(F); w = r[:, 3:4] * 2.6; s.lo, s.hi = (r[:, :3] - w).min(0), (r[:, :3] + w).max(0); s.sharp = sharp
    def __call__(s, x, y, z):
        best = np.full(x.shape, F(1e9)); dep = np.zeros(x.shape, F)
        for i in close(s.r, x, y, z): a, b = s.r[i], s.r[i + 1]; d = b - a; dd = F(max(float(d[:3] @ d[:3]), 1e-12)); px, py, pz = x - a[0], y - a[1], z - a[2]; t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / dd, 0, 1); px, py, pz = px - t * d[0], py - t * d[1], pz - t * d[2]; q = np.sqrt(px * px + py * py + pz * pz) / (a[3] + d[3] * t); m = q < best; best[m] = q[m]; dep[m] = (a[4] + d[4] * t)[m]
        return dep * np.exp(-best ** F(s.sharp))
class Dab:  # a soft push of the thumb: height h (> 0 out) over an ellipsoid of influence
    def __init__(s, c, r, h, R=None): s.c, s.r, s.h, s.R = np.asarray(c, F), np.asarray(r, F), F(h), None if R is None else np.asarray(R, F); e = np.full(3, float(np.max(r))) if R is not None else np.asarray(r, float); s.lo, s.hi = s.c - 2.2 * e, s.c + 2.2 * e
    def __call__(s, x, y, z):
        x, y, z = x - s.c[0], y - s.c[1], z - s.c[2]
        if s.R is not None: R = s.R; x, y, z = R[0, 0] * x + R[0, 1] * y + R[0, 2] * z, R[1, 0] * x + R[1, 1] * y + R[1, 2] * z, R[2, 0] * x + R[2, 1] * y + R[2, 2] * z
        return -s.h * np.exp(-((x / s.r[0]) ** 2 + (y / s.r[1]) ** 2 + (z / s.r[2]) ** 2))

def smin(a, b, k): h = np.clip(F(.5) + F(.5) * (b - a) / F(k), 0, 1); return b + (a - b) * h - F(k) * h * (1 - h)
class Sub:
    def __init__(s, clay, o, M, k): s.c, s.o, s.M, s.k = clay, np.asarray(o, float), np.asarray(M, float), float(k); q = [q for q in clay.ops if q[0] == '+']; s.lo, s.hi = s._box(np.min([q[3] for q in q], 0) * [0, 1, 1], np.max([q[4] for q in q], 0))
    def _box(s, a, b, back=False): c = np.array([[(a if i >> j & 1 else b)[j] for j in range(3)] for i in range(8)]); w = (c - s.o) @ s.M / s.k if back else c @ s.M.T * s.k + s.o; return w.min(0), w.max(0)
    def ask(s, x, y, z, lo, hi): a, b = s._box(lo, hi, True); o, M, k = s.o.astype(F), s.M.astype(F), F(s.k); x, y, z = x - o[0], y - o[1], z - o[2]; return s.c._eval((M[0, 0] * x + M[1, 0] * y + M[2, 0] * z) / k, (M[0, 1] * x + M[1, 1] * y + M[2, 1] * z) / k, (M[0, 2] * x + M[1, 2] * y + M[2, 2] * z) / k, a, b) * k
class Clay:
    def __init__(s, seam=.004): s.ops, s.seam = [], seam
    def _op(s, kind, f, k): s.ops.append((kind, f, k, np.asarray(f.lo, float) - (k + .012), np.asarray(f.hi, float) + (k + .012))); return s
    def add(s, f, k=.02): return s._op('+', f, k)
    def cut(s, f, k=.01): return s._op('-', f, k)
    def keep(s, f, k=.01): s.ops.append(('&', f, k, np.full(3, -9.), np.full(3, 9.))); return s  # only what lies inside f
    def carve(s, f): s.ops.append(('d', f, 0, np.asarray(f.lo, float), np.asarray(f.hi, float))); return s  # adds f to the distance (Line, Dab)
    def body(s, other, k=.02, o=(0, 0, 0), M=np.eye(3), scale=1.): return s.add(Sub(other, o, M, scale), k)  # another clay as one stroke of this one: p = o + M @ q * scale
    def _eval(s, x, y, z, lo=None, hi=None):
        if lo is None and x.size: lo, hi = [np.array([float(g(q)) for q in (x, y, z)]) for g in (np.min, np.max)]
        f = np.full(x.shape, F(.5)); first = True
        for kind, p, k, a, b in s.ops:
            if (lo > b).any() or (hi < a).any(): continue
            d = p.ask(x, y, z, lo, hi) if isinstance(p, Sub) else p(x, y, z)
            if kind == '+': f = d if first else (smin(f, d, k) if k > 0 else np.minimum(f, d)); first = False
            elif kind == '-': f = -smin(-f, d, k) if k > 0 else np.maximum(f, -d)
            elif kind == '&': f = -smin(-f, -d, k) if k > 0 else np.maximum(f, d)
            else: f = f + d
        return f
    def at(s, P, block=None):  # distance at points; few points are asked in larger blocks
        P = np.asarray(P, F); block = block or (.08 if len(P) > 60000 else .12 if len(P) > 8000 else .20); x = np.sqrt(P[:, 0] ** 2 + F(s.seam) ** 2); q = np.floor(np.stack([x, P[:, 1], P[:, 2]], 1) / block).astype(np.int64); key = (q[:, 0] + 512) * 4194304 + (q[:, 1] + 512) * 2048 + q[:, 2] + 512; o = np.argsort(key, kind='stable'); cuts = np.r_[0, np.nonzero(np.diff(key[o]))[0] + 1, len(o)]; out = np.zeros(len(P), F)
        for a, b in zip(cuts[:-1], cuts[1:]): j = o[a:b]; out[j] = s._eval(x[j], P[j, 1], P[j, 2])
        return out
    def normal(s, P, e=.0008):
        K = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F); g = sum(k[None] * s.at(P + k * F(e))[:, None] for k in K); return nrm(g)
    def grid(s, lo, hi, h, block=24):  # (values, axes); far blocks are filled without asking every stroke
        ax = [np.arange(a, b + h, h, dtype=F) for a, b in zip(lo, hi)]; V = np.full([len(a) for a in ax], F(.05)); X = np.sqrt(ax[0] ** 2 + F(s.seam) ** 2)
        for i in range(0, len(ax[0]), block):
            for j in range(0, len(ax[1]), block):
                for k in range(0, len(ax[2]), block):
                    x, y, z = X[i:i + block], ax[1][j:j + block], ax[2][k:k + block]; a, b = np.array([x[0], y[0], z[0]]), np.array([x[-1], y[-1], z[-1]]); c = ((a + b) / 2).astype(F); r = float(np.linalg.norm(b - a)) / 2; m = s._eval(c[:1], c[1:2], c[2:3], a, b)[0]
                    if abs(m) > r * 1.6 + .03: V[i:i + block, j:j + block, k:k + block] = np.clip(m, -.05, .05); continue
                    g = np.meshgrid(x, y, z, indexing='ij'); V[i:i + block, j:j + block, k:k + block] = s._eval(*[q.ravel() for q in g], a, b).reshape(g[0].shape)
        return V, ax
    def mesh(s, lo, hi, h, half=True):  # marching cubes; half: only x >= 0, cut clean at the middle
        from skimage.measure import marching_cubes; V, ax = s.grid(((0 if half else lo[0]), lo[1], lo[2]), hi, h)
        if half: V = np.concatenate([V[1:2], V]); o = np.array([-h, ax[1][0], ax[2][0]])
        else: o = np.array([q[0] for q in ax])
        v, f, _, _ = marching_cubes(V, 0., spacing=(h,) * 3, allow_degenerate=False); v = v + o
        if half: v, f = clip(v, f)
        return v.astype(np.float64), f.astype(np.int64)
    def press(s, v, n=3, e=.0008):  # moves points onto the surface
        for _ in range(n): d = s.at(v); v = v - s.normal(v, e) * d[:, None] * .95
        return v
def clip(v, f):  # keeps x >= 0 of a mesh; the rim lies exactly on the middle plane
    v = v.copy(); m = v[:, 0] < 0; keep = ~m[f].all(1); f = f[keep]; v[m, 0] = 0; a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; ok = (np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12) & ~((v[f][:, :, 0] == 0).all(1)); f = f[ok]; u, i = np.unique(f, return_inverse=True); return v[u], i.reshape(-1, 3)
