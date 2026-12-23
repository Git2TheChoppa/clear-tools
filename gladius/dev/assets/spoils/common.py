# Puts the kit's building blocks on the path: forms, parts, sculpt and tint under their own names, its build.py and look.py as kitbuild and kitlook (this folder has
# files of the same names). The kit's list of items stays empty, so that nothing of its helmets and weapons is loaded; chest.py, lion.py and hoard.py fill it.
import os, sys, types, importlib.util
HERE = os.path.dirname(os.path.abspath(__file__)); KIT = os.path.abspath(os.path.join(HERE, '..', 'kit'))
for d in (os.path.abspath(os.path.join(HERE, '..', 'gladiator')), os.path.abspath(os.path.join(HERE, '..')), KIT, HERE):
    if d in sys.path: sys.path.remove(d)
    sys.path.insert(0, d)
import numpy as np
from forms import *
import forms, parts, sculpt, tint, bake, pack
from parts import Part, ITEMS, item
if 'kit' not in sys.modules: m = types.ModuleType('kit'); m.ITEMS, m.Part = ITEMS, Part; sys.modules['kit'] = m
def _load(name, file): s = importlib.util.spec_from_file_location(name, os.path.join(KIT, file)); m = importlib.util.module_from_spec(s); sys.modules[name] = m; s.loader.exec_module(m); return m
def kitbuild(): return sys.modules.get('kitbuild') or _load('kitbuild', 'build.py')
def kitlook(): return sys.modules.get('kitlook') or _load('kitlook', 'look.py')

# ---------------------------------------------------------------- masks of the game: what the vertex colour of a part says
NONE, CLOTH, WOOD, HOARD = (0, 0, 0, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0)

# ---------------------------------------------------------------- shapes this chest needs on top of the kit's
class Prof:
    """A section line with rounded corners: pts = [(out, up[, radius]), ...]. Called with lengths along the line it gives the points; key = the lengths of its corners (the middle of each rounding), the rows of the game mesh."""
    def __init__(s, pts, n=9):
        p = np.array([q[:2] for q in pts], float); out, mark = [p[0]], [0]
        for i in range(1, len(p) - 1):
            r = pts[i][2] if len(pts[i]) > 2 else 0; a, b = p[i - 1] - p[i], p[i + 1] - p[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; an = np.arccos(np.clip(a @ b, -1, 1)); t = min(r / np.tan(an / 2), .48 * la, .48 * lb) if r > 0 and an < np.pi - 1e-3 else 0
            if t <= 0: out.append(p[i]); mark.append(len(out) - 1); continue
            r = t * np.tan(an / 2); c = p[i] + nrm(a + b) * r / np.sin(an / 2); u, w = p[i] + a * t - c, p[i] + b * t - c; th = np.arccos(np.clip(u @ w / r / r, -1, 1)); k = np.linspace(0, 1, n); out += [c + (u * np.sin((1 - q) * th) + w * np.sin(q * th)) / np.sin(th) for q in k]; mark.append(len(out) - 1 - n // 2)
        out.append(p[-1]); mark.append(len(out) - 1); s.q = np.array(out); s.k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.q, axis=0), axis=1))]; s.key = s.k[mark]; s.len = s.k[-1]
    def __call__(s, t): return np.stack([np.interp(t, s.k, s.q[:, 0]), np.interp(t, s.k, s.q[:, 1])], -1)
class Box:
    """A quarter of a rounded rectangle, half sizes X, Z, corner radius c: from the middle of the front (x = 0) along x < 0 round the corner to the middle of the side (z = 0). l = metres along it, d = offset outwards; far inside the corner turns sharp."""
    def __init__(s, X, Z, c): s.X, s.Z, s.c = X, Z, c; s.l1 = X - c; s.l2 = s.l1 + c * np.pi / 2; s.L = s.l2 + Z - c
    def keys(s, mid=False, front=(), side=()): return np.r_[0, list(front), s.l1, [(s.l1 + s.l2) / 2] if mid else [], s.l2, [s.l2 + q for q in side], s.L]
    def __call__(s, l, d):
        l, d = np.broadcast_arrays(np.asarray(l, float), np.asarray(d, float)); c = np.maximum(s.c + d, 0); xe, ze = s.X + d - c, s.Z + d - c; a = np.clip((l - s.l1) / (s.l2 - s.l1), 0, 1) * np.pi / 2
        return np.stack([-np.where(l <= s.l1, l / s.l1 * xe, xe + c * np.sin(a)), np.where(l <= s.l2, ze + c * np.cos(a), ze * (s.L - l) / (s.L - s.l2))], -1)
def moulding(prof, box, hi, emb=None, n=(60, 620), out=None, side=False, to=None):
    """A section line drawn along a quarter of a box. emb(r, s, l, P): relief, s = metres along the section, l = along the box. The game mesh ends in the corner; with side=True it is the rest, which wears the texture of the front mirrored in the
    corner; to: the place of the front whose texture comes to lie in the middle of the side (a rosette, the middle of a leaf), so that the mirror line in the middle does not cut an ornament to pieces."""
    lc = (box.l1 + box.l2) / 2; t, l = axis(hi, n[0], prof.key), axis(hi, n[1], box.keys(True)) if hi else np.array([lc, box.L] if side else [0, lc]); S, L = mesh2(t, l); q = prof(t); d, y = np.broadcast_to(q[:, :1], S.shape), np.broadcast_to(q[:, 1:], S.shape); xz = box(L, d)
    if not hi: xz = xz + ((L == lc) * .17 * np.maximum(box.c + d, 0))[..., None] * np.array([-.7071, .7071])  # one sharp edge instead of a round one, half way between the round and the true corner
    P = np.stack([xz[..., 0], y, xz[..., 1]], -1); r = Relief(S)
    if hi and emb: emb(r, S, L, P)
    P[np.abs(L) < 1e-9, 0] = 0; P[np.abs(L - box.L) < 1e-9, 2] = 0; return sheet(P, r, np.stack([lc - (L - lc) * (1 if to is None else (lc - to) / (box.L - lc)) if side else L, S], -1), np.array([0, y.mean(), 0]) if out is None else out, ishi=hi, snapz=True)
def framed(name, fn, *a, inst, **k):  # the two parts of such a moulding: fn(hi, side) -> Shape
    kw = {q: v for q, v in k.items() if q in ('mask', 'ang', 'slim')}; return [Part(name, lambda hi: fn(hi, False), *a, inst=inst, **k), Part(name + '2', lambda hi: fn(hi, True), *a, inst=inst, void=1, wears=name, **dict(dict(slim=1e-6), **kw))]
def onto(p, n, up=(0, 1, 0)): return parts.place(p, n, up)  # matrix that stands a turned part (axis +Y) on a surface at p with the normal n; its +Z shows along `up`
def coarse(m, n, uv=.1):
    """A dense open shape brought down to n triangles by meshoptimizer (../simplify.mjs). Only the form counts and a little the texture, so the outline stays round where it matters. Rows that shrink to a point become one point."""
    import subprocess, json; _, k, i = np.unique(m.v.round(6), axis=0, return_index=True, return_inverse=True); i = i.ravel(); c = np.bincount(i); V = m.v[k]; U = np.stack([np.bincount(i, m.uv[:, q]) / c for q in (0, 1)], 1); t = i[m.tris()]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; E = float(np.ptp(V, 0).max())
    q = dict(pos=V.ravel().round(7).tolist(), attr=np.c_[0 * V, U * uv / E / .2].ravel().round(7).tolist(), jobs=[dict(idx=t.ravel().tolist(), target=n, err=1., open=True)]); f = np.array(json.loads(subprocess.run(['node', os.path.join(KIT, '..', 'simplify.mjs')], input=json.dumps(q), capture_output=True, text=True, check=True).stdout)[0], int).reshape(-1, 3)
    k, i = np.unique(f, return_inverse=True); return Shape(V[k], np.c_[i.reshape(-1, 3), -np.ones(len(f), int)], U[k])
def wear(P, seed, size=.03): return forms.Lumps(seed, size)(P)
def thin(P, n, first=(), ends=True):  # the n points of a line that keep its shape best; first: points that stay in any case
    P = np.asarray(P, float); k = sorted({*first, *((0, len(P) - 1) if ends else ())})
    while len(k) < n:
        best = (-1, None)
        for a, b in zip(k[:-1], k[1:]):
            if b - a < 2: continue
            e = P[b] - P[a]; t = np.clip(((P[a + 1:b] - P[a]) @ e) / max(e @ e, 1e-18), 0, 1); d = np.linalg.norm(P[a + 1:b] - P[a] - t[:, None] * e, axis=1); j = int(d.argmax()); best = max(best, (float(d[j]), a + 1 + j))
        if best[1] is None: break
        k = sorted(k + [best[1]])
    return k
def tight(P, U, sides, n, w=None, keep=()):
    """The game mesh of a dense net of points P (its chart: U): the border is given by hand, the points inside are taken one after the other where the mesh is still farthest from the form, and joined in the chart (constrained Delaunay), so that no
    outline is lost and no texture folds over. sides: runs of point numbers that together go once round the border; n: triangles; w: weight of every point; keep: points that are taken first. -> numbers of the points, triangles"""
    from mathutils.geometry import delaunay_2d_cdt; from mathutils import Vector; b = [q for s_ in sides for q in s_[:-1]]; P, U = np.asarray(P, float), np.asarray(U, float); w = np.ones(len(P)) if w is None else np.asarray(w, float); poly = U[b]; x, y = U.T; inside = np.zeros(len(U), bool); at = [*b, *keep]
    for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
        with np.errstate(divide='ignore', invalid='ignore'): inside ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    cand = np.nonzero(inside)[0]; m = len(b)
    def net():
        v, _, f, ov, *_ = delaunay_2d_cdt([Vector(U[i].tolist()) for i in at], [(i, (i + 1) % m) for i in range(m)], [], 1, 1e-9); o = [q[0] for q in ov]; f = np.array([[o[i] for i in t] for t in f if len(t) == 3]); return f
    while True:
        f = net()
        if len(f) >= n: break
        q = np.asarray(at)[f]; a, e1, e2 = U[q[:, 0]], U[q[:, 1]] - U[q[:, 0]], U[q[:, 2]] - U[q[:, 0]]; D = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]; D = np.where(np.abs(D) < 1e-15, 1e-15, D); d = U[cand][:, None] - a; u = (d[..., 0] * e2[:, 1] - d[..., 1] * e2[:, 0]) / D; v = (e1[:, 0] * d[..., 1] - e1[:, 1] * d[..., 0]) / D; ins = np.minimum(np.minimum(u, v), 1 - u - v); j = ins.argmax(1); r = np.arange(len(cand)); u, v = u[r, j][:, None], v[r, j][:, None]
        s_ = P[q[j, 0]] * (1 - u - v) + P[q[j, 1]] * u + P[q[j, 2]] * v; er = np.linalg.norm(P[cand] - s_, axis=1) * w[cand] * (ins[r, j] > -1e-6); left = (n - len(f)) // 2; got = 0
        for t in np.argsort(-np.array([er[j == k].max() if (j == k).any() else 0 for k in range(len(f))]))[:max(1, min(left, 1 + left // 6))]:
            k = np.nonzero(j == t)[0]
            if len(k) and er[k].max() > 0: i = int(cand[k[er[k].argmax()]]); (at.append(i), got := got + 1) if i not in at else None
        if not got: break
    at = np.asarray(at); return at, f
def net_shape(P, U, at, f): used, t = np.unique(f, return_inverse=True); i = at[used]; return Shape(P[i], np.c_[t.reshape(-1, 3), -np.ones(len(f), int)], U[i])
GLOW = (.22, .50, .78, 1.)  # how strongly facets take the light of the reward (mask a): the game adds that light flat, so only facets that take different shares of it still look cut when it is bright
class Cut:
    """A cut stone, table up, its edge at y = 0. rows: facets ([directions], distance of their foot from the middle, height there, steepness in degrees) round the unit circle; size = (half width x, height, half width z). fan: the table shows the star of
    the facets below it. Every facet has a tone of its own (light and dark side by side), a share of the glow and, where it meets the next one, a bright edge. M: place of the first copy."""
    def __init__(s, top, rows, size, seed, fan=8, tones=None):
        from scipy.spatial import HalfspaceIntersection; g = np.random.default_rng(seed); H = [(0, 1, 0, -top), (0, -1, 0, 0)]; s.fan, s.size = fan, np.array(size, float)
        for az, d, y0, sl in rows:
            for a in np.radians(az): n = np.array([np.sin(a) * np.sin(np.radians(sl)), np.cos(np.radians(sl)), np.cos(a) * np.sin(np.radians(sl))]); H.append((*n, -n @ np.array([d * np.sin(a), y0, d * np.cos(a)])))
        H = np.array(H); V = HalfspaceIntersection(H, np.array([0, top * .5, 0])).intersections; s.poly, s.n, s.d = [], [], []
        for i, h in enumerate(H):
            if i == 1: continue
            v = V[np.abs(V @ h[:3] + h[3]) < 1e-7]; v = v[np.unique(v.round(6), axis=0, return_index=True)[1]]
            if len(v) < 3: continue
            c = v.mean(0); e = nrm(np.cross(h[:3], [.31, .2, .93])); f = np.cross(h[:3], e); v = v[np.argsort(-np.arctan2((v - c) @ f, (v - c) @ e))][::-1] * s.size; n = nrm(np.cross(v[1] - v[0], v[2] - v[0])); s.poly.append(v if n @ (h[:3] / s.size) > 0 else v[::-1]); s.n.append(nrm(h[:3] / s.size)); s.d.append(s.n[-1] @ v[0])
        s.n, s.d = np.array(s.n), np.array(s.d); az = np.arctan2(s.n[:, 0], s.n[:, 2]); k = np.arange(len(s.n)); s.tone = np.clip(.5 + .34 * np.where(k % 2, 1, -1) + .16 * np.cos(az - 2.6) + g.uniform(-.14, .14, len(k)), .04, 1); s.level = np.clip(np.floor(s.tone * 4).astype(int), 0, 3); s.level[0], s.tone[0] = 2, .62
    def shape(s, M=ID):
        V, F, k = [], [], 0
        for i, p in enumerate(s.poly):
            if i == 0 and s.fan: m = len(p); p = np.r_[p, [p.mean(0)]]; F += [[j, (j + 1) % m, m] for j in range(m)]
            else: F += [[0, j, j + 1] for j in range(1, len(p) - 1)]
            F[-(len(p) - (1 if i == 0 and s.fan else 2)):] = [[q + k for q in f] for f in F[-(len(p) - (1 if i == 0 and s.fan else 2)):]]; V.append(p); k += len(p)
        V = np.concatenate(V); return Shape(V, np.c_[np.array(F), -np.ones(len(F), int)], np.stack([V[:, 0], -V[:, 2]], -1)).moved(M)
    def look(s, P, M):  # -> facet, tone, share of the glow, distance to the next facet
        q = (P - M[:3, 3]) @ np.linalg.inv(M[:3, :3]).T; k = np.linalg.norm(M[:3, 0]); q = q / 1.; o = s.d - q @ s.n.T; i = o.argmin(1); p = np.sort(o, 1); e = p[:, 1] - p[:, 0]; w = (np.floor(np.arctan2(q[:, 0] / s.size[0], q[:, 2] / s.size[2]) / TAU * s.fan * 1. + 100.) % 2) if s.fan else 0 * o[:, 0]; t, l = s.tone[i], s.level[i]
        if s.fan: t, l = np.where(i == 0, np.where(w > 0, .86, .30), t), np.where(i == 0, np.where(w > 0, 3, 1), l)
        return i, t, l, e
    def mask(s, M=ID): return lambda c: np.outer(np.array(GLOW)[s.look(c, M)[2].astype(int)], (0, 0, 0, 1.))
    def paint(s, M=ID, edge=.0005):
        def fn(D, mat): i, t, l, e = s.look(D['pos'], M); v = .40 + .53 * t ** 1.15 + .05 * D['fine']; v = v + (1. - v) * .75 * np.clip(1.6 - e / edge, 0, 1); q = np.clip(D['pos'], -9, 9); low = np.clip(1 - np.abs((q - M[:3, 3]) @ M[:3, 1]) / (s.size[1] * .16), 0, 1); v = np.clip(v * (1 - .55 * low), 0, 1); return np.repeat(v[:, None], 3, 1) * np.array([.985, .99, 1.]), np.full(len(v), .10), np.zeros(len(v))
        return fn
