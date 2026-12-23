# Armour moulded over the body: every piece is a grid (rows along a limb, columns around it) whose radius is measured on the skin by ray casts, then
# offset and embossed. The same function gives the dense sculpt (for baking) and the coarse game mesh, so both share one parametrisation and clean UVs.
import numpy as np, bpy  # bpy first: it provides mathutils
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates
def nrm(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bump(x, c, w): return np.exp(-((x - c) / w) ** 2)
class Skin:
    def __init__(s, v, f): s.v = v; s.t = BVHTree.FromPolygons([tuple(map(float, p)) for p in v], [tuple(map(int, q)) for q in f])
    def cast(s, o, d, far=.6):  # from inside outwards: distance to the skin (nan = miss)
        r = s.t.ray_cast(Vector(o), Vector(d), far); return r[3] if r[0] is not None else np.nan
class Field:
    """Radius of the skin around an axis p0 -> p1, sampled on a fine (t, phi) grid: phi = 0 looks along `front`, grows towards `side`."""
    def __init__(s, skin, p0, p1, front, t0=0., t1=1., nt=72, nphi=96, far=.5, blur=(1.0, 1.0)):
        s.p0, s.p1 = np.asarray(p0, float), np.asarray(p1, float); s.ax = nrm(s.p1 - s.p0); f = np.asarray(front, float); s.F = nrm(f - s.ax * (f @ s.ax)); s.S = np.cross(s.ax, s.F); s.t0, s.t1, s.nt, s.nphi = t0, t1, nt, nphi
        R = np.zeros((nt, nphi))
        for i in range(nt):
            o = s.p0 + (s.p1 - s.p0) * (t0 + (t1 - t0) * i / (nt - 1))
            for k in range(nphi): a = 2 * np.pi * k / nphi; R[i, k] = skin.cast(o, s.F * np.cos(a) + s.S * np.sin(a), far)
        for i in range(nt):  # fill misses from the neighbours
            m = np.isnan(R[i]);
            if m.all(): R[i] = R[i - 1] if i else .1
            elif m.any(): R[i, m] = np.interp(np.nonzero(m)[0], np.nonzero(~m)[0], R[i, ~m], period=nphi)
        s.raw = R; s.R = gaussian_filter(R, (blur[0], blur[1]), mode=('nearest', 'wrap')) if blur else R
    def rad(s, t, phi, smooth=0):
        t, phi = np.broadcast_arrays(np.asarray(t, float), np.asarray(phi, float)); sh = t.shape; return s._rad(t.ravel(), phi.ravel(), smooth).reshape(sh)
    def _rad(s, t, phi, smooth):
        R = s.R if not smooth else gaussian_filter(s.raw, (smooth, smooth), mode=('nearest', 'wrap')); y = (np.asarray(t) - s.t0) / (s.t1 - s.t0) * (s.nt - 1); x = (np.asarray(phi) / (2 * np.pi) % 1) * s.nphi
        P = np.concatenate([R, R[:, :1]], 1); return map_coordinates(P, [np.clip(y, 0, s.nt - 1), x], order=1, mode='nearest')
    def pos(s, t, phi, r): t, phi, r = np.broadcast_arrays(t, phi, r); return s.p0 + (s.p1 - s.p0) * t[..., None] + (s.F * np.cos(phi)[..., None] + s.S * np.sin(phi)[..., None]) * r[..., None]
def grid_faces(nr, nc, wrap): return [(i * nc + k, i * nc + (k + 1) % nc, (i + 1) * nc + (k + 1) % nc, (i + 1) * nc + k) for i in range(nr - 1) for k in range(nc if wrap else nc - 1)]
class Mesh:
    """verts, quad/tri faces, one uv per vertex (metres in the part's own chart), attributes: h (0..1 emboss height for wear masks), kind"""
    def __init__(s, v, f, uv, h=None):  # h: n x 3 = relief height (0..1), hole / painted black, second material
        s.v = np.asarray(v, float).reshape(-1, 3); s.f = [tuple(int(i) for i in q) for q in f]; s.uv = np.asarray(uv, float).reshape(-1, 2); h = np.full(len(s.v), .5) if h is None else np.asarray(h, float); s.h = h.reshape(-1, 3) if h.size == 3 * len(s.v) else np.stack([h.ravel(), 0 * h.ravel(), 0 * h.ravel()], 1)
    def flip(s): s.f = [q[::-1] for q in s.f]; return s
    def moved(s, M): return Mesh((np.c_[s.v, np.ones(len(s.v))] @ np.asarray(M).T)[:, :3], s.f, s.uv, s.h)
    def mirrored(s): m = Mesh(s.v * [-1, 1, 1], s.f, s.uv, s.h); return m.flip()
class Relief:
    """Relief on a plate: e = height in metres, k = painted black (holes), m = second material (trim). Every call adds one feature."""
    def __init__(s, U): s.e, s.k, s.m = 0. * U, 0. * U, 0. * U
    def add(s, h, trim=0): s.e = s.e + h; return s._t(h, trim)
    def top(s, h, trim=0): s.e = np.maximum(s.e, h); return s._t(h, trim)
    def _t(s, h, trim):
        if trim: s.m = np.maximum(s.m, np.clip(np.abs(h) / (np.abs(h).max() + 1e-9) * 2.4, 0, 1) * trim)
        return s
    def hole(s, mask, depth=.006): s.e = s.e - depth * mask; s.k = np.maximum(s.k, np.clip(mask * 1.6 - .3, 0, 1)); return s
    def tint(s, mask): s.m = np.maximum(s.m, np.clip(mask, 0, 1)); return s
def rel(emboss, U, W):  # an emboss function may return a height field or a Relief
    r = emboss(U, W) if emboss else 0 * U
    if isinstance(r, Relief): return r
    q = Relief(U); q.e = r; return q
def surf(P, r, wrap_u=False, nsm=0):
    """Push a grid of points P (rows x cols x 3) out along its own normals by the relief r."""
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    if wrap_u: dv[:, 0] = dv[:, -1] = (P[:, 1] - P[:, -2]) / 2
    return P + nrm(np.cross(du, dv)) * r.e[..., None]
def heights(r, lo=-.004, hi=.010): return np.stack([np.clip((r.e - lo) / (hi - lo), 0, 1), r.k, r.m], -1)
def join(ms, gap=.01):  # charts side by side (they are packed later anyway)
    V, F_, U, H, n, x = [], [], [], [], 0, 0.
    for m in ms: u = m.uv - m.uv.min(0) + [x, 0]; x = u[:, 0].max() + gap; V.append(m.v); F_ += [tuple(i + n for i in q) for q in m.f]; U.append(u); H.append(m.h); n += len(m.v)
    return Mesh(np.concatenate(V), F_, np.concatenate(U), np.concatenate(H))
def shell(fd, t0, t1, a0, a1, nt, na, off, emboss=None, smooth=0, edge=.006, rows=None, closed=None, skin_smooth=0):
    """A plate over the skin between t0..t1 and angles a0..a1 (radians; a full turn is closed). off: thickness over the skin (number or f(t, a)); emboss(u, w) in metres with u, w in 0..1.
    The rim is rolled: border rows fold back to the skin so that the plate never shows a paper edge."""
    full = closed if closed is not None else abs(a1 - a0) > 2 * np.pi - 1e-3; u = np.linspace(0, 1, nt) if rows is None else np.asarray(rows, float); w = np.linspace(0, 1, na + (1 if full else 0))[:na] if full else np.linspace(0, 1, na); U, W = np.meshgrid(u, w, indexing='ij'); T, A = t0 + (t1 - t0) * U, a0 + (a1 - a0) * W
    base = fd.rad(T, A, smooth); o = off(U, W) if callable(off) else off; q_ = rel(emboss, U, W); r = base + o + q_.e; P = fd.pos(T, A, r); L = np.linalg.norm(fd.p1 - fd.p0); rm = float(r.mean())
    uv = np.stack([(A - a0) * rm, -(T - t0) * L], -1); H = heights(q_); inner = fd.pos(T, A, base + .0005)
    # rims
    def row(i, k): return inner[i] * k + P[i] * (1 - k)
    P2, uv2, H2 = [row(0, 1), P[0]] + list(P[1:]), [uv[0] + [0, edge * 1.2]] + list(uv), [H[0]] + list(H)
    P2 = [row(0, 1)] + list(P) + [row(-1, 1)]; uv2.append(uv[-1] - [0, edge * 1.2]); H2.append(H[-1]); P2, uv2, H2 = np.stack(P2), np.stack(uv2), np.stack(H2)
    if full:  # close the seam with a duplicated column for the uv
        P2 = np.concatenate([P2, P2[:, :1]], 1); uv2 = np.concatenate([uv2, uv2[:, :1] + [abs(a1 - a0) * rm, 0]], 1); H2 = np.concatenate([H2, H2[:, :1]], 1)
    else:
        IN = np.concatenate([inner[:1], inner, inner[-1:]], 0); P2 = np.concatenate([IN[:, :1], P2, IN[:, -1:]], 1); uv2 = np.concatenate([uv2[:, :1] - [edge * 1.2, 0], uv2, uv2[:, -1:] + [edge * 1.2, 0]], 1); H2 = np.concatenate([H2[:, :1], H2, H2[:, -1:]], 1)
    nr, nc = P2.shape[:2]; return Mesh(P2, grid_faces(nr, nc, False), uv2, H2)
