# Building blocks of the kit: curved sheets, rims, sweeps, turned parts, and ornaments drawn with strokes of changing width.
# Everything is built twice from the same description: hi = dense sculpt (only used for the bake), lo = the light mesh of the game.
import os, sys; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [p for p in (HERE, os.path.join(HERE, '..'), os.path.join(HERE, '..', 'gladiator')) if p not in sys.path]
import numpy as np, bpy
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from wrap import nrm, sstep, bump
TAU = 2 * np.pi
MX, MZ, MY = np.diag([-1., 1, 1, 1]), np.diag([1., 1, -1, 1]), np.diag([1., -1, 1, 1]); ID = np.eye(4)
HALF, QUARTER = [ID, MX], [ID, MX, MZ, MX @ MZ]  # copies of a part that share one piece of texture

def T(x=0, y=0, z=0): M = np.eye(4); M[:3, 3] = (x, y, z); return M
def Rot(axis, a, p=(0, 0, 0)):  # turn by a (radians) round an axis through p
    x, y, z = nrm(np.asarray(axis, float)); c, s = np.cos(a), np.sin(a); C = 1 - c; R = np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]); M = np.eye(4); M[:3, :3] = R; p = np.asarray(p, float); M[:3, 3] = p - R @ p; return M
def lerp(a, b, t): return a + (b - a) * t
def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return lerp(b, a, h) + k * h * (1 - h)
def smin(a, b, k): return -smax(-np.asarray(a), -np.asarray(b), k)
def spline(pts, closed=False):  # smooth curve through points, parameter 0..1 by arc length
    p = np.asarray(pts, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t /= t[-1]; c = CubicSpline(t, p, bc_type='periodic' if closed else 'natural'); return c
def curve(xs, ys): return PchipInterpolator(xs, ys)  # monotone between the control points: no overshoot

# ---------------------------------------------------------------- shapes
class Shape:
    """v: n x 3, f: m x 4 (last index -1 = triangle), uv: metres in the chart of the part, h: n x 4 = relief height 0..1, painted black, second material, extra (glow or paint)."""
    def __init__(s, v, f, uv, h=None): s.twin = None; s.v = np.asarray(v, float).reshape(-1, 3); s.f = np.asarray(f, int).reshape(-1, 4); s.uv = np.asarray(uv, float).reshape(-1, 2); s.h = np.tile([.3, 0, 0, 0], (len(s.v), 1)).astype(float) if h is None else np.asarray(h, float).reshape(-1, 4)
    def flip(s): q = s.f[:, 3] >= 0; f = s.f.copy(); f[q] = f[q][:, ::-1]; f[~q, :3] = f[~q, :3][:, ::-1]; s.f = f; return s
    def moved(s, M): M = np.asarray(M, float); r = Shape(s.v @ M[:3, :3].T + M[:3, 3], s.f, s.uv, s.h); r.twin = None if s.twin is None else s.twin @ M[:3, :3].T + M[:3, 3]; return r.flip() if np.linalg.det(M[:3, :3]) < 0 else r
    def tris(s): q = s.f[:, 3] >= 0; return np.concatenate([s.f[:, :3], s.f[q][:, [0, 2, 3]]])
def with_back(m, P2): m.twin = np.asarray(P2, float).reshape(-1, 3); return m  # the back of a thin thing: same points, other places, same piece of texture
def lens(base, th, r, uv, out, ishi, closed='tblr', lo=-.004, hi=.010):
    """A thin thing seen from both sides (leaf, feather, ribbon): front and back stand off the middle surface `base` by th + relief and meet in the borders named in `closed`, so no edge gapes."""
    N = frame(base); N = N * _side(N, base, out); i, j = base.shape[:2]; k = np.ones((i, j)); a, b = np.linspace(0, 1, i)[:, None], np.linspace(0, 1, j)[None]; e = lambda q: np.sqrt(np.clip(1 - np.clip(1 - q / .07, 0, 1) ** 2, 0, 1)) if ishi else (q > 1e-9) * 1.
    for c, q in (('t', a), ('b', 1 - a), ('l', b), ('r', 1 - b)): k = k * (e(q) if c in closed else 1)
    d = (np.maximum(np.broadcast_to(th, (i, j)) + r.e, 1e-5) * k)[..., None] * N; m = Shape(base + d, grid_faces(i, j), uv, r.heights(lo, hi)); c = np.cross(base[1:, :-1] - base[:-1, :-1], base[:-1, 1:] - base[:-1, :-1]); m = m if (c * N[:-1, :-1]).sum() > 0 else m.flip(); m.twin = (base - d).reshape(-1, 3); return m if ishi else tips(m, j)
def hug(m, Pc):  # cuts the quads of a grid along the diagonal that comes closer to the true surface; Pc = its points in the middle of the quads, for the first rows
    f = m.f[:Pc.shape[0] * Pc.shape[1]]; v = m.v; c = Pc.reshape(-1, 3); k = np.linalg.norm((v[f[:, 0]] + v[f[:, 2]]) / 2 - c, axis=1) < np.linalg.norm((v[f[:, 1]] + v[f[:, 3]]) / 2 - c, axis=1); e = -np.ones((len(f), 1), int); k = k[:, None]
    m.f = np.concatenate([np.c_[np.where(k, f[:, [0, 1, 2]], f[:, [0, 1, 3]]), e], np.c_[np.where(k, f[:, [0, 2, 3]], f[:, [1, 2, 3]]), e], m.f[len(f):]]); return m
def tips(m, nc, ids=None):  # cuts the quads in the corners of a grid through the corner itself: where thin borders meet, the outermost triangle would else lie flat in the middle plane
    f = m.f.copy(); add = []; n = len(m.v)
    for k in (0, nc - 1, n - nc, n - 1) if ids is None else ids:
        for i in np.where((f == k).any(1) & (f[:, 3] >= 0))[0]: q = np.roll(f[i], -int(np.where(f[i] == k)[0][0])); f[i] = [q[0], q[1], q[2], -1]; add.append([q[0], q[2], q[3], -1])
    m.f = np.concatenate([f, np.array(add, f.dtype)]) if add else f; return m
def both(m):  # front and back together (for the sculpt)
    b = Shape(m.twin, m.f, m.uv, m.h).flip(); return Shape(np.concatenate([m.v, b.v]), np.concatenate([m.f, np.where(b.f >= 0, b.f + len(m.v), -1)]), np.concatenate([m.uv, b.uv]), np.concatenate([m.h, b.h]))
def join(ms, gap=.006):  # one part out of several pieces; their charts lie side by side
    V, F, U, H, n, x = [], [], [], [], 0, 0.
    for m in ms: u = m.uv - m.uv.min(0) + [x, 0]; x = u[:, 0].max() + gap; V.append(m.v); F.append(np.where(m.f >= 0, m.f + n, -1)); U.append(u); H.append(m.h); n += len(m.v)
    r = Shape(np.concatenate(V), np.concatenate(F), np.concatenate(U), np.concatenate(H)); r.twin = None if ms[0].twin is None else np.concatenate([m.twin for m in ms]); return r
def copies(m, Ms):  # the same piece several times, all on the same chart
    qs = [m.moved(M) for M in Ms]; n = np.r_[0, np.cumsum([len(q.v) for q in qs])]; return Shape(np.concatenate([q.v for q in qs]), np.concatenate([np.where(q.f >= 0, q.f + k, -1) for q, k in zip(qs, n)]), np.concatenate([q.uv for q in qs]), np.concatenate([q.h for q in qs]))
def grid_faces(nr, nc): i = np.arange(nr * nc).reshape(nr, nc); return np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)  # normal = d/drow x d/dcol

class Relief:
    """Relief of a plate in metres (e), painted black (k), second material (m), extra (x). Every call adds one feature."""
    def __init__(s, U): s.e, s.k, s.m, s.x = (np.zeros(np.shape(U)) for _ in range(4))
    def add(s, h, trim=0): s.e = s.e + h; return s._t(h, trim)
    def top(s, h, trim=0): s.e = np.maximum(s.e, h); return s._t(h, trim)
    def over(s, base, h, trim=0):  # a feature that sits on its own flat ground: h > 0 replaces what is below it
        m = h > 1e-6; s.e = np.where(m, base + h, s.e); return s._t(h, trim)
    def _t(s, h, trim):
        if trim: s.m = np.maximum(s.m, np.clip(np.abs(h) / (np.abs(h).max() + 1e-9) * 2.4, 0, 1) * trim)
        return s
    def hole(s, mask, depth=.004): s.e = s.e - depth * mask; s.k = np.maximum(s.k, np.clip(mask * 1.15 - .08, 0, 1)); return s
    def tint(s, mask): s.m = np.maximum(s.m, np.clip(mask, 0, 1)); return s
    def clear(s, mask): s.m = s.m * (1 - np.clip(mask, 0, 1)); return s
    def paint(s, mask): s.x = np.maximum(s.x, np.clip(mask, 0, 1)); return s
    def heights(s, lo=-.004, hi=.010): return np.stack([np.clip((s.e - lo) / (hi - lo), 0, 1), s.k, s.m, s.x], -1)

def axis(hi, n, lo, a=0., b=1.):  # positions along one side of a sheet: the lines of the game mesh, plus a dense filling for the sculpt
    q = np.linspace(a, b, lo) if np.isscalar(lo) else np.asarray(lo, float)
    if not hi: return q
    n = max(int(n * float(hi)), 3); d = np.linspace(q[0], q[-1], n); step = (q[-1] - q[0]) / (n - 1); near = np.abs(d[:, None] - q[None]).min(1) < .4 * abs(step); return np.sort(np.concatenate([d[~near], q]))
def mesh2(u, w): return np.meshgrid(u, w, indexing='ij')
def frame(P):  # unit normals of a grid of points (rows x cols), also where a row shrinks to a point
    du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); n = np.cross(du, dv); l = np.linalg.norm(n, axis=-1); bad = l < 1e-14 * max(1, l.max() * 1e8)
    n = n / np.maximum(l, 1e-20)[..., None]
    for r, o in ((0, 1), (-1, -2)):
        if bad[r].any(): m = nrm(n[o].mean(0)); n[r][bad[r]] = m
        if bad[:, r].any(): m = nrm(n[:, o].mean(0)); n[:, r][bad[:, r]] = m
    return n
def arcuv(P):  # flat chart of a grid: lengths along its middle row and column
    i, j = P.shape[0] // 2, P.shape[1] // 2; a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]; b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0))]; return np.stack(np.meshgrid(-a, b, indexing='ij')[::-1], -1)
def triangulate(m):  # quads are cut along the diagonal that bends less; empty triangles go
    v, f = m.v, m.f; q = f[:, 3] >= 0; Q = f[q]; a, b, c, d = (v[Q[:, i]] for i in range(4)); nn = lambda p, r, s: nrm(np.cross(r - p, s - p)); d1 = (nn(a, b, c) * nn(a, c, d)).sum(1); d2 = (nn(a, b, d) * nn(b, c, d)).sum(1); same = np.abs(d1 - d2) < 1e-6; short = np.linalg.norm(a - c, axis=1) <= np.linalg.norm(b - d, axis=1) + 1e-9; k = np.where(same, short, d1 > d2)
    t = np.concatenate([np.where(k[:, None], Q[:, [0, 1, 2]], Q[:, [0, 1, 3]]), np.where(k[:, None], Q[:, [0, 2, 3]], Q[:, [1, 2, 3]]), f[~q][:, :3]]); ar = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1); return t[ar > 2e-9]
def normals(v, t, ang):  # per corner: area and angle weighted mean of the faces round the same place that differ by less than ang
    _, w = np.unique(np.round(v / 2e-5).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); p = v[t]; e = [nrm(p[:, (i + 1) % 3] - p[:, i]) for i in range(3)]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); fu = nrm(fn); al = np.stack([np.arccos(np.clip(-(e[i] * e[i - 1]).sum(1), -1, 1)) for i in range(3)], 1) * np.linalg.norm(fn, axis=1)[:, None] ** .5
    cw = w[t].ravel(); order = np.argsort(cw, kind='stable'); st = np.r_[0, np.nonzero(np.diff(cw[order]))[0] + 1, len(cw)]; out = np.zeros((t.size, 3)); c = np.cos(np.radians(ang))
    for i, j in zip(st[:-1], st[1:]): k = order[i:j]; F = fu[k // 3]; M = (F @ F.T > c) * al.ravel()[k][None]; out[k] = M @ F
    return nrm(out).reshape(-1, 3, 3), w
def _side(N, P, out):  # +1 when the normals already look away from `out` (a point) or along it (('d', x, y, z))
    d = np.asarray(out[1:], float) if isinstance(out, tuple) and len(out) == 4 else P - np.asarray(out, float); return 1. if (N * d).sum(-1).mean() >= 0 else -1.
def sheet(P, r=None, uv=None, out=(0, 0, 0), t=0., sides='', k=(7, 1), lo=-.004, hi=.010, ishi=True, half=False, bulge=1., snapz=False):
    """A grid of points -> Shape. r: relief along the normals. out: the point the sheet looks away from, or ('d', x, y, z).
    sides: borders (t top row, b bottom row, l first column, r last column) that are rolled round to the inner face, so no edge looks like paper; t: thickness there (number or grid).
    half: the sheet is one half of a body mirrored in x = 0 (or in the plane through 0 with this normal): the roll ends in that plane. bulge: how far the roll stands out (1 = round).
    Points in the plane x = 0 stay in it (with snapz also those in z = 0): mirrored copies then close without a gap."""
    r = r or Relief(P[..., 0]); N = frame(P); s = _side(N, P, out); N = N * s; uv = arcuv(P) if uv is None else np.asarray(uv, float); H = r.heights(lo, hi); Q = P + N * r.e[..., None]; Q[np.abs(P[..., 0]) < 1e-9, 0] = 0
    if snapz: Q[np.abs(P[..., 2]) < 1e-9, 2] = 0
    if sides:
        m = k[0] if ishi else k[1]; ang = np.linspace(0, np.pi * (.5 if half else 1.12 if ishi else 1), m + 1)[1:]; ax = None  # the sculpt rolls on a little: rays at the last row of the game mesh must hit it
        if half: ax = np.array([1., 0, 0]) if half is True else np.asarray(half, float); left = np.abs(Q @ ax)
        else: left = np.array(np.broadcast_to(t, Q.shape[:2]), float); fat = float(np.max(left)); left = np.maximum(left + r.e, .3 * left) if ishi else left  # the roll of a raised border ends as deep as that of the game mesh
        def ext(Q, N, uv, H, left, last):  # adds rows after the last (or before the first) one
            e, i = (-1, -2) if last else (0, 1); D = nrm(Q[e] - Q[i]); M = N[e] if ax is None else ax * np.sign(Q[e] @ ax + 1e-12)[..., None]; mid = (np.abs(Q[e][..., 0]) < 1e-9) & (ax is None); M, D = (np.where(mid[..., None], nrm(a * [0, 1, 1] + 1e-15), a) for a in (M, D)); D = nrm(D - M * (D * M).sum(-1, keepdims=True)); L = left[e][..., None]; du = uv[e] - uv[i]; du = du / np.maximum(np.linalg.norm(du, axis=-1, keepdims=True), 1e-9); q = 1. if half is not False else .5
            R = [(Q[e] + D * (L if half is not False else np.minimum(L, fat)) * q * bulge * np.sin(a) - M * L * q * (1 - np.cos(a)), N[e], uv[e] + du * L * q * a * (.5 + .5 * bulge), H[e], L[..., 0] * (1 - q * (1 - np.cos(a)))) for a in ang]
            if not last: R = R[::-1]
            S = [np.stack(q) for q in zip(*R)]; return [np.concatenate([a, b] if last else [b, a]) for a, b in zip((Q, N, uv, H, left), S)]
        for c in sides:
            if c in 'tb': Q, N, uv, H, left = ext(Q, N, uv, H, left, c == 'b')
            else: Q, N, uv, H, left = [np.swapaxes(a, 0, 1) for a in ext(*[np.swapaxes(a, 0, 1) for a in (Q, N, uv, H, left)], c == 'r')]
    m = Shape(Q, grid_faces(*Q.shape[:2]), uv, H); return m if s > 0 else m.flip()

def sweep(path, rad, ishi, n=(200, 24), lo=(12, 6), up=(0, 0, 1), emb=None, cap=(0, 0), squash=1., a0=0., a1=TAU, wrapuv=1.):
    """A tube along path(t), radius rad(t) (in-plane radius x squash in the second direction); emb(r, t, a, s) adds relief; cap: 1 closes that end with a round tip."""
    lt = lo[0]; t = axis(ishi, n[0], lt); a = axis(ishi, n[1], lo[1] + 1, a0, a1); p = np.asarray([path(x) for x in t], float); d = nrm(np.gradient(p, t, axis=0)); X = np.zeros_like(p); x = np.cross(np.asarray(up, float), d[0]); x = nrm(x if np.linalg.norm(x) > 1e-6 else np.cross((1, 0, 0), d[0]))
    for i in range(len(t)): x = nrm(x - d[i] * (x @ d[i])); X[i] = x
    Y = np.cross(d, X); R = np.asarray([rad(q) for q in t], float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    if cap[0] or cap[1]:  # round tips
        m = 5 if ishi else 1; pre, post = [], []; e = np.linspace(np.pi / 2, 0, m + 1)[:-1]
        if cap[0]: pre = [(p[0] - d[0] * R[0] * np.sin(q), X[0], Y[0], R[0] * np.cos(q) + 1e-6, s[0] - R[0] * q, t[0]) for q in e]
        if cap[1]: post = [(p[-1] + d[-1] * R[-1] * np.sin(q), X[-1], Y[-1], R[-1] * np.cos(q) + 1e-6, s[-1] + R[-1] * q, t[-1]) for q in e[::-1]]
        al = pre + list(zip(p, X, Y, R, s, t)) + post; p, X, Y, R, s, t = (np.array(q) for q in zip(*al))
    Tt, A = mesh2(t, a); r = Relief(Tt); S = np.broadcast_to(s[:, None], Tt.shape)
    if emb: emb(r, Tt, A, S)
    P = p[:, None] + X[:, None] * (np.cos(A) * R[:, None])[..., None] + Y[:, None] * (np.sin(A) * R[:, None] * squash)[..., None]; dirs = P - p[:, None]; N = nrm(dirs); P = P + N * r.e[..., None]; uv = np.stack([A * R.max() * wrapuv, -S], -1); m = Shape(P, grid_faces(*P.shape[:2]), uv, r.heights())
    c = m.v[m.f[:, 1]] - m.v[m.f[:, 0]]; e = m.v[m.f[:, 3]] - m.v[m.f[:, 0]]; g = np.cross(c, e); ctr = np.broadcast_to(p[:, None], P.shape).reshape(-1, 3)[m.f[:, 0]]; return m if ((m.v[m.f].mean(1) - ctr) * g).sum() > 0 else m.flip()

_FLAT = {}
def unrolled(prof, tl, al, T_, A, sx, sz):
    """Texture coordinates of a turned part, laid out flat with as little stretch as possible. Every ring of its game mesh (shares tl, azimuths al) becomes an arc: half width per radian w, bend k, height v, all fitted to
    the true lengths of the edges and diagonals. Both triangles of a quad then keep the same frame, so that no line shows along the diagonal, and all texels have the same size."""
    from scipy.optimize import least_squares; td = np.linspace(0, 1, 801); g = prof(td); g[:, 0] = np.maximum(g[:, 0], 0); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))]
    r, y, sl = (np.interp(tl, td, q) for q in (g[:, 0], g[:, 1], s)); r = np.where(r < 2e-4, 0, r); n = len(tl); wx, wz = (np.broadcast_to(np.asarray(z(y[:, None]) if callable(z) else z, float).reshape(-1, 1), (n, 1)) for z in (sx, sz))
    ad = np.linspace(al[0], al[-1], 721); d = np.hypot(wx * np.cos(ad), wz * np.sin(ad)); e = np.concatenate([0 * wx, np.cumsum((d[:, 1:] + d[:, :-1]) / 2 * np.diff(ad), 1)], 1); arc = lambda a: np.stack([np.interp(a, ad, x) - x[-1] / 2 for x in e])  # per ring: length along it for a radius of 1
    def at(w, k, v, E): q = k * E; q = np.where(np.abs(q) < 1e-5, 1e-5, q); return np.stack([-w * E * np.sin(q) / q, v + w * E * (1 - np.cos(q)) / q], -1)
    key = np.r_[r, y, al, wx.ravel(), wz.ravel()].round(7).tobytes()
    if key not in _FLAT:
        P = np.stack([-np.sin(al) * r[:, None] * wx, np.broadcast_to(y[:, None], (n, len(al))), np.cos(al) * r[:, None] * wz], -1); E = arc(al); a, b = np.s_[1:], np.s_[:-1]; al_ = np.s_[:]; pairs = [((al_, a), (al_, b)), ((a, al_), (b, al_)), ((a, a), (b, b)), ((a, b), (b, a))]
        D = [np.linalg.norm(P[p] - P[q], axis=-1) for p, q in pairs]; ok = [q > 2e-5 for q in D]; un = np.mean([q[o].mean() for q, o in zip(D, ok)]); flat = lambda x: at((x[:n] * r)[:, None], x[n:2 * n, None], x[2 * n:, None] * un, E)
        def cost(x): U = flat(x); return np.concatenate([np.log(np.maximum(np.linalg.norm(U[p] - U[q], axis=-1)[o], 1e-7) / d_[o]) * np.sqrt(d_[o] / un) for (p, q), d_, o in zip(pairs, D, ok)] + [.02 * np.diff(x[n:2 * n]), .02 * (x[:n] - 1)])
        def folds(x):
            U = flat(x); c = lambda p, q: p[..., 0] * q[..., 1] - p[..., 1] * q[..., 0]; z = np.concatenate([c(U[a, b] - U[b, b], U[b, a] - U[b, b]).ravel(), c(U[b, a] - U[a, a], U[a, b] - U[a, a]).ravel()]); z = z[np.abs(z) > 1e-12]; return not ((z > 0).all() or (z < 0).all())
        i = np.arange(n); lo_, hi_ = np.maximum(i - 1, 0), np.minimum(i + 1, n - 1); k = np.clip((r[hi_] - r[lo_]) / np.maximum(sl[hi_] - sl[lo_], 1e-9), -1, 1); best = None
        for k0 in (k, k * .5, k * 0):
            q = least_squares(cost, np.r_[np.ones(n), k0, -sl / un], max_nfev=400)
            if not folds(q.x) and (best is None or q.cost < best.cost): best = q
        assert best is not None, 'this turned part cannot be laid out flat in one piece'; x = best.x; _FLAT[key] = x[:n] * r, x[n:2 * n], x[2 * n:] * un, np.exp(np.abs(cost(x)[:sum(o.sum() for o in ok)]) / np.concatenate([np.sqrt(d_[o] / un) for d_, o in zip(D, ok)])).max()
    w, k, v, _ = _FLAT[key]; q = np.interp(T_[:, 0], td, s); E = arc(A[0]); E = np.stack([np.interp(q, sl, E[:, j]) for j in range(E.shape[1])], 1); return at(*(np.interp(q, sl, x)[:, None] for x in (w, k, v)), E)
def lathe(prof, ishi, n=(160, 160), lo=(8, 6), a0=0., a1=TAU, emb=None, C=(0, 0, 0), sx=1., sz=1., lt=None, smooth=True):
    """A turned part round +Y: prof = [(radius, y), ...] from top to bottom; a = 0 looks along +Z and grows towards -X. sx, sz: oval section (numbers, or functions of y). lt: rings of the game mesh (shares of the length, 'pts' = one at every point of the profile, ('k', [...]) = at these points of it). emb(r, t, a, R) adds relief."""
    q = np.asarray(prof, float); c = spline(q) if smooth else None; k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; L = k[-1]; k = k / L; rings = lo[0] if lt is None else k if isinstance(lt, str) else k[list(lt[1])] if lt[0] == 'k' else lt; t, a = axis(ishi, n[0], rings), axis(ishi, n[1], lo[1] + 1, a0, a1); ox, oz = sx, sz
    g = c(t) if smooth else np.stack([np.interp(t, k, q[:, 0]), np.interp(t, k, q[:, 1])], 1); g[:, 0] = np.maximum(g[:, 0], 1e-6); sx, sz = (z(g[:, 1:]) if callable(z) else z for z in (sx, sz)); Tt, A = mesh2(t, a); R = np.broadcast_to(g[:, :1], Tt.shape); r = Relief(Tt)
    if emb: emb(r, Tt, A, R)
    P = np.stack([-np.sin(A) * R * sx, np.broadcast_to(g[:, 1:], Tt.shape), np.cos(A) * R * sz], -1); dg = np.gradient(g, axis=0); nn = nrm(np.stack([-dg[:, 1], dg[:, 0]], 1)); sg = 1. if (nn[:, 0] * g[:, 0]).sum() > 0 else -1.; nn = nn * sg; N = nrm(np.stack([-np.sin(A) * nn[:, None, 0] / sx, np.broadcast_to(nn[:, None, 1], Tt.shape), np.cos(A) * nn[:, None, 0] / sz], -1)); P = P + N * r.e[..., None]
    if not ishi: P[g[:, 0] < 2e-4] *= [0, 1., 0]  # the poles of the game mesh lie on the axis: halves and quarters meet there without a crack
    m = Shape(P + np.asarray(C, float), grid_faces(*P.shape[:2]), unrolled(c if smooth else lambda t: np.stack([np.interp(t, k, q[:, i]) for i in (0, 1)], -1), axis(False, n[0], rings), axis(False, n[1], lo[1] + 1, a0, a1), Tt, A, ox, oz), r.heights()); fn = np.cross(m.v[m.f[:, 1]] - m.v[m.f[:, 0]], m.v[m.f[:, 3]] - m.v[m.f[:, 0]]) + np.cross(m.v[m.f[:, 3]] - m.v[m.f[:, 2]], m.v[m.f[:, 1]] - m.v[m.f[:, 2]]); return m if (fn * N.reshape(-1, 3)[m.f[:, 0]]).sum() > 0 else m.flip()

# ---------------------------------------------------------------- ornaments
def dome(d, h=1.): return h * np.sqrt(np.clip(1 - np.asarray(d) ** 2, 0, 1))  # half-round section, d = distance / radius
def flat(d, h=1., e=.3): return h * sstep(1, 1 - e, np.asarray(d))  # flat top with a soft shoulder
def line(d, w, h=1.): return h * np.exp(-(np.asarray(d) / w) ** 2)
def rep(x, pitch, phase=0.): q = np.asarray(x) / pitch + phase; i = np.floor(q); return (q - i - .5) * pitch, i.astype(int)  # local coordinate in a repeating cell, cell number
class Ink:
    """An ornament drawn with strokes whose width changes along the way. at(x, y) -> (height 0..1, distance / radius of the winning stroke)."""
    def __init__(s): s.q = []
    def stroke(s, pts, r, h=1., rib=0., n=36, closed=False):
        p = np.asarray(pts, float); u = np.linspace(0, 1, n); c = spline(p, closed)(u) if len(p) > 2 else p[0] + (p[1] - p[0]) * u[:, None]; r = np.atleast_1d(np.asarray(r, float)); R = np.full(n, r[0]) if len(r) == 1 else np.maximum(PchipInterpolator(np.linspace(0, 1, len(r)), r)(u), 1e-5); s.q.append((c, R, h, rib)); return s
    def dot(s, x, y, r, h=1.): s.q.append((np.array([[x, y], [x + 1e-6, y]]), np.array([r, r]), h, 0.)); return s
    def leaf(s, x, y, a, L, wd, h=1., rib=.35, bend=0.):  # from (x, y) in direction a (radians, 0 = +x)
        d, q = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); o = np.array([x, y]); return s.stroke([o, o + d * L * .5 + q * bend * L * .5, o + d * L + q * bend * L * 1.2], np.array([.12, .75, 1, .9, .55, .05]) * wd, h, rib)
    def spiral(s, x, y, r0, r1, a0, turns, wd, h=1., n=60):  # from radius r0 (outside) inwards to r1; wd = (start, end) width
        u = np.linspace(0, 1, n); a = a0 + u * turns * TAU; q = r0 * (r1 / r0) ** u; s.q.append((np.stack([x + q * np.cos(a), y + q * np.sin(a)], 1), np.linspace(*wd, n), h, 0.)); return s
    def mirror(s): s.q += [(c * [-1, 1], R, h, b) for c, R, h, b in list(s.q)]; return s
    def moved(s, x=0., y=0., k=1., a=0.): ca, sa = np.cos(a), np.sin(a); s.q = [((c @ np.array([[ca, sa], [-sa, ca]])) * k + [x, y], R * k, h, b) for c, R, h, b in s.q]; return s
    def __add__(s, o): r = Ink(); r.q = s.q + o.q; return r
    def at(s, x, y, prof=dome):
        x, y = np.asarray(x, float), np.asarray(y, float); sh = x.shape; x, y = x.ravel(), y.ravel(); H, D = np.zeros(len(x)), np.full(len(x), 9.)
        for c, R, h, rib in s.q:
            m = R.max(); i = np.nonzero((x > c[:, 0].min() - m) & (x < c[:, 0].max() + m) & (y > c[:, 1].min() - m) & (y < c[:, 1].max() + m))[0]
            if not len(i): continue
            for j in np.array_split(i, max(1, len(i) // 60000)):
                a, b = c[:-1], c[1:]; e = b - a; l2 = np.maximum((e ** 2).sum(1), 1e-18); px, py = x[j, None] - a[:, 0], y[j, None] - a[:, 1]; t = np.clip((px * e[:, 0] + py * e[:, 1]) / l2, 0, 1); d = np.hypot(px - t * e[:, 0], py - t * e[:, 1]) / (R[:-1] + (R[1:] - R[:-1]) * t); d = d.min(1); v = prof(d) * h
                if rib: v = v - rib * h * np.exp(-(d / .16) ** 2) * (d < 1)
                w = v > H[j]; H[j[w]] = v[w]; D[j] = np.minimum(D[j], d)
        return H.reshape(sh), D.reshape(sh)
def wave_band(x, y, H, n_turn=1.35):  # running waves (a row of curling crests); x along the band, one wave per 1.55 H
    p = 1.55 * H; k = Ink(); k.stroke([(-.80 * p, -.40 * H), (-.42 * p, -.32 * H), (-.12 * p, .10 * H), (.10 * p, .40 * H), (.36 * p, .20 * H), (.30 * p, -.10 * H), (.10 * p, -.04 * H)], np.array([.11, .12, .13, .12, .10, .08, .055]) * H, n=60); q, _ = rep(x, p); h = np.zeros_like(q)
    for o in (-1, 0, 1): h = np.maximum(h, k.at(q + o * p, y)[0])
    return h
def rope(x, y, w, pitch): d = np.abs(y) / w; return dome(d) * (.62 + .38 * np.abs(np.sin(np.pi * (x / pitch + .55 * y / w))) ** .7) * (d < 1)
def beads(x, y, r, pitch): q, _ = rep(x, pitch); return dome(np.hypot(q, y) / r)
def scales(x, y, p, h=.62):  # overlapping round scales whose free edges point to -y, p wide, rows h * p apart; height 0..1
    x, y = np.asarray(x, float) / p, np.asarray(y, float) / p; j0 = np.floor(y / h); out = np.zeros(np.shape(x)); done = np.zeros(np.shape(x), bool)
    for dj in (2, 1, 0, -1):  # the upper rows lie on top
        j = j0 + dj; dx = x + .5 * (j % 2); dx = dx - np.floor(dx) - .5; low = j * h - np.sqrt(np.maximum(.25 - dx * dx, 0)); m = (y > low) & ~done; e = np.where(y < j * h, .5 - np.hypot(dx, y - j * h), .5 - np.abs(dx)); v = (1 - .62 * np.clip((y - low) / (h * 1.25), 0, 1)) * (.30 + .70 * sstep(0, .10, e)) - .22 * np.exp(-(dx / .07) ** 2) * sstep(.05, .2, e); out = np.where(m, v, out); done |= m
    return out
def fur(x, y, p, L, seed=1, warp=.6, layers=3):  # hair in tufts p wide and L long that point to -y; height 0..1
    w = Lumps(seed, L * 2.5)(np.stack([x, y, 0 * x], -1)); x = x + warp * p * w; out = np.zeros(np.shape(x))
    for l in range(layers): u = x / p + l / layers; i = np.floor(u); f = (u - i - .5) * 2; v = -y / L + _h(i, seed + l * 5); j = np.floor(v); g = v - j; wd = np.maximum(1.06 * (1 - g ** 2.2), .02); out = np.maximum(out, (1 - .60 * g) * (.62 + .38 * _h(i * 7.3 + j * 13.1, seed + 9 + l)) * np.sqrt(np.clip(1 - (f / wd) ** 2, 0, 1)))
    return out
def _h(i, seed=0): x = np.sin((np.asarray(i, float) + 1.7 * seed + .3) * 127.1) * 43758.5453; return x - np.floor(x)
def noise2(shape, sig, seed): r = np.random.default_rng(seed); a = gaussian_filter(r.standard_normal(shape), sig, mode='wrap'); return a / (a.std() + 1e-12)
class Lumps:
    """Smooth random numbers over space (a few sine waves in random directions): the same for the sculpt and for the game mesh."""
    def __init__(s, seed, size, n=24): r = np.random.default_rng(seed); s.k = nrm(r.standard_normal((n, 3))) * (TAU / size * r.uniform(.6, 1.6, (n, 1))); s.p = r.uniform(0, TAU, n)
    def __call__(s, P): P = np.asarray(P, float); sh = P.shape[:-1]; q = P.reshape(-1, 3); o = np.zeros(len(q)); [np.add(o, np.sin(q @ k + p), out=o) for k, p in zip(s.k, s.p)]; return (o / np.sqrt(len(s.k) / 2)).reshape(sh)
def vor(x, y, seed, box, n):  # cells: distance to the nearest and second nearest of n random points, number of the cell
    from scipy.spatial import cKDTree; r = np.random.default_rng(seed); c = np.stack([r.uniform(box[0], box[1], n), r.uniform(box[2], box[3], n)], 1); d, i = cKDTree(c).query(np.stack([np.ravel(x), np.ravel(y)], 1), 2); return d[:, 0].reshape(np.shape(x)), d[:, 1].reshape(np.shape(x)), i[:, 0].reshape(np.shape(x)), c
def cracks(x, y, seed, box, n):  # the same cells: true distance to the nearest border, number of the cell
    from scipy.spatial import cKDTree; r = np.random.default_rng(seed); c = np.stack([r.uniform(box[0], box[1], n), r.uniform(box[2], box[3], n)], 1); d, i = cKDTree(c).query(np.stack([np.ravel(x), np.ravel(y)], 1), 4); b = np.min([(d[:, k] ** 2 - d[:, 0] ** 2) / np.maximum(2 * np.linalg.norm(c[i[:, k]] - c[i[:, 0]], axis=1), 1e-9) for k in (1, 2, 3)], 0); return b.reshape(np.shape(x)), i[:, 0].reshape(np.shape(x))
