# Free forms (beast heads): solids as signed distances, seen from an axis curve. The surface is found along rays, so the dense sculpt and the light game mesh are the
# same grid of rays and share one chart, like every other part of the kit.
import numpy as np
from forms import nrm, sstep, lerp, spline
def ball(P, c, r): return np.linalg.norm(P - np.asarray(c), axis=-1) - r
def egg(P, c, r, R=None):  # ellipsoid; R: 3 x 3, its own axes as rows
    q = P - np.asarray(c); q = q @ np.asarray(R).T if R is not None else q; r = np.asarray(r, float); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / r ** 2, axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def cone(P, a, b, ra, rb):  # round cone from a to b
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((P - a) @ d) / max(d @ d, 1e-12), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def chain(P, pts, k=.004):  # points (x, y, z, r) joined smoothly
    o = None
    for a, b in zip(pts[:-1], pts[1:]): d = cone(P, a[:3], b[:3], a[3], b[3]); o = d if o is None else np.minimum(o, d) if k <= 0 else add(o, d, k)
    return o
def add(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h)  # smooth union
def cut(a, b, k): return -add(-a, b, k)  # a without b
def basis(z, up=(0, 1, 0)): z = nrm(np.asarray(z, float)); x = nrm(np.cross(up, z)); return np.stack([x, np.cross(z, x), z])  # rows: right, up, forward
def march(f, O, D, r1, r0=0., n=40, eps=5e-5):  # outermost point of the solid f on the rays O + D * r, coming in from r1; r0 where nothing is met
    r = np.array(np.broadcast_to(r1, O.shape[:-1]), float); live = np.ones(r.shape, bool)
    for _ in range(n):
        d = f((O + D * r[..., None])[live]); q = r[live] - d * .92; r[live] = q; w = np.nonzero(live); done = (np.abs(d) < eps) | (q < r0); live[tuple(a[done] for a in w)] = False
        if not live.any(): break
    return np.maximum(r, r0)
class Beast:
    """f: solid (symmetric in x). axis: control points (y, z) of the axis in the middle plane. For t along the axis and an angle a (0 = up / back side of the axis, pi = below)
    pos(t, a) is the surface point; tilt(t) leans the rays forward along the axis (pi / 2 at the very tip), so that the front closes."""
    def __init__(s, f, axis, tilt=None, far=.2): s.f, s.c, s.tilt, s.far = f, spline(axis), tilt or (lambda t: 0 * t), far
    def pos(s, t, a):
        t, a = np.broadcast_arrays(np.asarray(t, float), np.asarray(a, float)); q = s.c(t); O = np.stack([0 * t, q[..., 0], q[..., 1]], -1); d = s.c(t, 1); d = nrm(np.stack([0 * t, d[..., 0], d[..., 1]], -1)); N = np.stack([0 * t, d[..., 2], -d[..., 1]], -1); X = np.array([-1., 0, 0]); b = s.tilt(t)[..., None]
        R = N * np.cos(a)[..., None] + X * np.sin(a)[..., None]; D = nrm(R * np.cos(b) + d * np.sin(b)); D[np.abs(np.sin(a)) < 1e-9, 0] = 0; return O + D * march(s.f, O, D, s.far, 1e-4)[..., None]
