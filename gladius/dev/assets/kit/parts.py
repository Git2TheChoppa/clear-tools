# What an item is made of, and the building blocks that several helmets share. ITEMS[id] -> dict(parts=[Part ...], info={...}).
# Every part is a function fn(hi) -> Shape. Mirrored and repeated copies (inst) share one piece of texture.
import numpy as np
from forms import *
AZ = np.radians
ITEMS = {}
class Part:
    """mat, trim, xmat: materials (bake.MATS / tint.py) of the base, of the second and of the third mask. scale: texture density. cage: how far the relief may stand off the game mesh.
    team: takes the team colour (number, or a function of the points), glow: blade. ang: edges sharper than this (degrees) stay hard, the others are left to the normal map; slim: how far the game mesh may leave its grid to save triangles; alone: other parts throw no shade on it (2: nor do its own copies, for locks of hair that share one chart but lie differently); rays: the bake rays turn smoothly round edges up to this angle, at sharper ones (thin leaves, locks, blades) each side looks straight ahead.
    inst: rigid copies; kin: functions like fn whose shapes differ but share the chart of fn (the bake looks at fn only)."""
    def __init__(s, name, fn, mat, trim=None, xmat=None, scale=1., cage=.010, inst=HALF, team=0, glow=0, ang=120, kin=(), **kw): s.name, s.fn, s.mat, s.trim, s.xmat, s.scale, s.cage, s.inst, s.team, s.glow, s.ang, s.kin = name, fn, mat, trim, xmat, scale, cage, inst, team, glow, ang, list(kin); s.kw = kw
def item(id, parts, **info): ITEMS[id] = dict(parts=parts, info=info)
item('_void', [Part('void', lambda hi: Shape([[0, 0, 0], [.012, 0, 0], [.012, .012, 0], [0, .012, 0]], [[0, 1, 2, 3]], [[0, 0], [.012, 0], [.012, .012], [0, .012]]), 'void', inst=[ID])])
def _hide(hi):  # one strip of quilted leather for the inside of all helmets: u along the edge (its ends are mirror lines), v = depth into the helmet, where it gets dark
    u, v = axis(hi, 240, 2, 0, .060), axis(hi, 180, 2, 0, .045); V, U = mesh2(v, u); r = Relief(U)
    if hi: q = (U / .015) % 1 - .5; e = V - .0105; r.add(.0028 * np.sqrt(np.clip(1 - (2 * q) ** 2, 0, 1)) * sstep(0, .0030, e)); r.add(.0016 * sstep(.0006, -.0008, e)); s = (U / .0050) % 1 - .5; r.add(-.0012 * sstep(1.2, .7, np.hypot(s * .0050 / .0015, (V - .0066) / .0008))); r.add(.0014 * line(V - .0012, .0020))
    return sheet(np.stack([U, -V, 0 * U], -1), r, np.stack([U, -V], -1), ('d', 0, 0, 1), ishi=hi)
def _hidden(D, get): c, r, m = get('leather'); g = np.clip(-D['pos'][:, 1] / .045, 0, 1); return c * (.80 * (1 - g) ** 1.7 + .035)[:, None], np.clip(r + .15 + .2 * g, 0, 1), m
item('_lining', [Part('lining', _hide, 'leather', scale=.9, inst=[ID], paint=_hidden, cage=.006)])
def hide_uv(nr, nc, v0=0., v1=1.): i, j = np.meshgrid(np.arange(nr), np.arange(nc), indexing='ij'); return np.stack([.0015 + .057 * (j % 2), -(.0015 + .042 * (v0 + (v1 - v0) * i / max(nr - 1, 1)))], -1).reshape(-1, 2)  # every column of a dark lining shows the strip once, to and fro
def inside(name, rings, lw=9, a0=0., a1=np.pi, inst=HALF, v=(0, 1)):  # lining: a few rings of points P(az), from the edge inwards, joined to a surface that looks inwards; all linings share one strip of texture
    def fn(hi): az = axis(0, 0, lw, a0, a1); P = np.stack([r(az) for r in rings]); f = grid_faces(*P.shape[:2]); q = P.reshape(-1, 3); c = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 3]] - q[f[:, 0]]) + np.cross(q[f[:, 3]] - q[f[:, 2]], q[f[:, 1]] - q[f[:, 2]]); g = np.cross(P[:-1, 1:] - P[:-1, :-1], P[1:, :-1] - P[:-1, :-1]).reshape(-1, 3); m = Shape(q, f, hide_uv(*P.shape[:2], *v)); return m if (c * g).sum() > 0 else m.flip()  # rings run from the edge inwards: the side that is seen from below
    return Part(name, fn, 'void', inst=inst, void=2, ang=150)
def az_len(P): d = np.linalg.norm(np.diff(P, axis=1), axis=-1); return np.concatenate([0 * d[:, :1], np.cumsum(d, 1)], 1)  # length along the rows
def dn_len(P): d = np.linalg.norm(np.diff(P, axis=0), axis=-1); return np.concatenate([0 * d[:1], np.cumsum(d, 0)], 0)  # length down the columns

def azc(deg, val):  # a smooth function of the azimuth from 0 (front) to 180 degrees that runs over the middle of the back without a kink
    d, v = list(deg), list(val); return curve(AZ(d + [360 - d[-2]]), v + [v[-2]])
class Region:
    """A flat area given by a yes/no function; d(x, y) = distance to its border, negative inside. For openings, borders and cut-outs of any outline."""
    def __init__(s, fn, x0, x1, y0, y1, res=.0003, soft=1.):
        from scipy.ndimage import distance_transform_edt as edt
        s.b, s.res = (x0, y0), res; X, Y = np.meshgrid(np.arange(x0, x1, res), np.arange(y0, y1, res), indexing='ij'); m = fn(X, Y) > 0; s.f = gaussian_filter((edt(~m) - edt(m)) * res, soft)
    def d(s, x, y): from scipy.ndimage import map_coordinates; x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); return map_coordinates(s.f, [(x.ravel() - s.b[0]) / s.res, (y.ravel() - s.b[1]) / s.res], order=1, mode='nearest').reshape(x.shape)
class Loft:
    """A whole head shape in rings. t = 0..1: the cap, from the crown (radius 0) to the widest ring; t = 1..2: from there down to the lower edge low(az).
    rows: (y, side, front, back radius) from the widest ring down. cap: [(share of the radius, y)] from the crown down, or the height of the crown for a round one. keel(y): ridge down the front."""
    def __init__(s, rows, cap, low, zc=.046, keel=None, kw=.5):
        r = np.asarray(rows, float); o = np.argsort(r[:, 0]); s.y0, s.zc, s.low, s.keel, s.kw = r[0, 0], zc, low, keel, kw; s.rad = [curve(r[o, 0], r[o, k]) for k in (1, 2, 3)]; s.cap = spline(cap) if not np.isscalar(cap) else (lambda t, H=cap - r[0, 0]: np.stack([np.sin(np.asarray(t) * np.pi / 2), s.y0 + H * np.cos(np.asarray(t) * np.pi / 2)], -1))
    def pos(s, t, az, off=0.):
        t, az, off = np.broadcast_arrays(np.asarray(t, float), np.asarray(az, float), np.asarray(off, float)); q = s.cap(np.clip(t, 0, 1)); k, yc = np.maximum(q[..., 0], 0), q[..., 1]; y = np.where(t <= 1, yc, s.y0 + (s.low(az) - s.y0) * (t - 1)); yy = np.minimum(y, s.y0); c, sn = np.cos(az), np.sin(az); R = np.where(c > 0, s.rad[1](yy), s.rad[2](yy)); up = off * np.sqrt(np.clip(1 - k * k, 0, 1)) * (t < 1)
        z = s.zc + (R * k + off * np.minimum(k * 1.2, 1)) * c + (s.keel(y) * np.maximum(0, 1 - np.abs(az) / s.kw) if s.keel else 0); return np.stack([-(s.rad[0](yy) * k + off * np.minimum(k * 1.2, 1)) * sn, y + up, z], -1)
def reach(hi, lu, t0, t1, d0=0., d1=0.):  # rows of a sheet from t0 to t1; the sculpt goes on by d0 / d1, so that rays at a border shared with the next sheet still hit something (not the light sculpt of the occlusion pass: there both would shade each other)
    q = np.linspace(t0, t1, lu) if np.isscalar(lu) else np.asarray(lu, float); return np.r_[[q[0] - d0] * (d0 > 0), q, [q[-1] + d1] * (d1 > 0)] if hi == 1 else q
def loft_cap(b, hi, emb=None, lu=6, lw=9, t1=1., n=(170, 330), mean=.118, a1=np.pi, off=None):
    u, az = axis(hi, n[0], reach(hi, lu, 1e-3, t1, 0, .04)), axis(hi, n[1], lw, 0, a1); U, A = mesh2(u, az); P = b.pos(U, A, off(U, A) if off else 0.); r = Relief(U); L = dn_len(P); L = L[:, L.shape[1] // 2][:, None] + 0 * A
    if hi and emb: emb(r, U, A, P)
    return sheet(P, r, np.stack([-np.sin(A) * L, np.cos(A) * L], -1), (0, b.y0 - .02, b.zc), ishi=hi)
def loft_ring(b, hi, emb=None, lu=5, lw=11, t0=1., t1=2., a0=0., a1=np.pi, n=(200, 420), sides='b', thick=.004, off=None):
    u, az = axis(hi, n[0], reach(hi, lu, t0, t1, .04)), axis(hi, n[1], lw, a0, a1); a0 = az[0]; az = np.r_[[a0 - .02] * int(a0 > 0), az, [az[-1] + .02] * int(az[-1] < 3.14)] if hi == 1 else az  # (a ring in two charts: the sculpt goes on a little under the seam)
    U, A = mesh2(u, az); P = b.pos(U, A); r = Relief(U); s = az_len(P) + (az_len(b.pos(*mesh2(u, np.linspace(0, az[0], 120))))[:, -1:] if a0 > 0 else 0)
    if off is not None: P = b.pos(U, A, off(U, A, s, P))
    if hi and emb: emb(r, U, A, P, s)
    v = dn_len(P); return sheet(P, r, np.stack([s[len(u) // 3] + 0 * U, -v[:, len(az) // 2][:, None] + 0 * A], -1), np.stack([0 * U, P[..., 1], .046 + 0 * U], -1), t=thick, sides=sides, ishi=hi)
# ---------------------------------------------------------------- helmet building blocks (right half, x <= 0; az = 0 front, pi/2 right side, pi back)
class Bowl:
    """The skull of a helmet: an ellipsoid with its own radius to the front (rf), back (rb), side (rs) and top; rim(az) = polar angle of its lower edge."""
    def __init__(s, C, rs, rf, rb, top, rim, full=0.): s.C, s.rs, s.rf, s.rb, s.top, s.full = np.asarray(C, float), rs, rf, rb, top, full; s.rim = azc([q[0] for q in rim], np.radians([q[1] for q in rim])) if not callable(rim) else rim
    def pos(s, th, az, off=0.):
        th, az, off = np.broadcast_arrays(np.asarray(th, float), np.asarray(az, float), np.asarray(off, float)); sn, cs = np.sin(th), np.cos(th); sn = sn * (1 + s.full * np.sin(np.clip(th, 0, np.pi / 2) * 2) ** 2); c, k = np.cos(az), np.sin(az); R = np.where(c > 0, s.rf, s.rb)
        return s.C + np.stack([-(s.rs + off) * sn * k, (s.top + off) * cs, (R + off) * sn * c], -1)
    def up(s, th, az): return (s.rim(az) - th) * (s.top + np.where(np.cos(az) > 0, s.rf, s.rb)) / 2  # metres above the lower edge
def bowl(b, hi, emb=None, lu=6, lw=9, n=(170, 330), a1=np.pi, th0=1e-3, mean=.116):
    u, az = axis(hi, n[0], lu), axis(hi, n[1], lw, 0, a1); U, A = mesh2(u, az); th = th0 + (b.rim(A) - th0) * U; P = b.pos(th, A); r = Relief(U)
    if hi and emb: emb(r, th, A, P)
    return sheet(P, r, np.stack([-np.sin(A) * th * mean, np.cos(A) * th * mean], -1), b.C, ishi=hi)
def brim(b, hi, width, rise, emb=None, lw=12, lu=(0, .5, .94), camber=.006, bead=.0052, n=(60, 420), a0=0., a1=np.pi, off=-.003, dth=0., under=.55):
    """The brim in one piece: upper side, rolled edge, under side. width(az), rise(az): how far out and up the edge lies from the bowl's lower edge."""
    az = axis(hi, n[1], lw, a0, a1); A = az; I = b.pos(b.rim(A) + dth, A, off); D = np.stack([-np.sin(A) * b.rs, 0 * A, np.cos(A) * np.where(np.cos(A) > 0, b.rf, b.rb)], -1); D = nrm(D); W, R = width(A), rise(A); Up = np.array([0, 1., 0])
    f = lambda d: I + D * (W * d)[:, None] + Up * (R * d ** 1.6 + camber * np.sin(np.pi * d))[:, None]; E = f(1.); d_ = nrm(E - f(.97)); nn = nrm(np.cross(d_, np.gradient(E, axis=0))); nn = nn * np.sign(nn[:, 1:2] + 1e-9); mid = np.abs(E[:, :1]) < 1e-9; nn, d_ = (np.where(mid, nrm(a * [0, 1, 1]), a) for a in (nn, d_)); q = bead
    top = [f(x) for x in axis(hi, n[0], np.asarray(lu))]; ea = np.linspace(0, np.pi, 14 if hi else 3); edge = [E - d_ * q * .2 + d_ * q * 1.25 * np.sin(a) + nn * (q * np.cos(a)) for a in ea]; bot = [f(x) - nn * q * .55 for x in (np.linspace(.9, 0, 20) if hi else (.9, 0))]
    P = np.stack(top + edge + bot); nt = len(top); s = az_len(P); mid = s[nt // 2]; v = dn_len(P); vm = v[:, len(az) // 2]; ve = vm[nt + len(edge) - 1]; vv = np.where(vm > ve, ve + (vm - ve) * under, vm); uv = np.stack([np.broadcast_to(mid, P.shape[:2]), np.broadcast_to(-vv[:, None], P.shape[:2])], -1); r = Relief(P[..., 0]); dd = v / v[nt - 1:nt]
    r.tint(sstep(.955, .975, dd) * (np.arange(len(P))[:, None] < nt + len(edge)))
    if hi and emb: emb(r, dd, A[None] + 0 * dd, np.broadcast_to(mid, P.shape[:2]), v * (np.arange(len(P))[:, None] < nt), W)  # the way along the brim is that of its middle for every row: ornaments stay upright
    return sheet(P, r, uv, (P[nt // 2:nt // 2 + 1] + P[-1:]) / 2, ishi=hi)  # looks away from the middle line between the upper and the under side
def below_brim(b, width, rise, vis, az, y0, camber=.006, off=-.003):
    """The top edge of a visor (heights y0 at the angles az) lowered so far that it ends inside the thickness of the brim."""
    from scipy.spatial import cKDTree; A = np.linspace(0, np.pi, 400); D = nrm(np.stack([-np.sin(A) * b.rs, 0 * A, np.cos(A) * np.where(np.cos(A) > 0, b.rf, b.rb)], -1)); up = np.array([0, 1., 0]); Q = np.concatenate([b.pos(b.rim(A), A, off) + D * (width(A) * d)[:, None] + up * (rise(A) * d ** 1.6 + camber * np.sin(np.pi * d))[:, None] for d in np.linspace(0, 1, 60)]); T_, y = cKDTree(Q[:, [0, 2]]), np.asarray(y0, float)
    for _ in range(3): y = np.minimum(y0, Q[T_.query(vis.pos(az, y)[:, [0, 2]])[1], 1] - .0012)
    return y
class Mask:
    """A visor or cheek surface round the face: for a height y, the half width rx(y), front z zf(y) and the squareness of the section."""
    def __init__(s, ys, rx, zf, zc=.046, p=1., keel=0., kw=.3): o = np.argsort(ys); ys = np.asarray(ys, float)[o]; s.rx, s.zf, s.zc, s.p, s.keel, s.kw = curve(ys, np.asarray(rx, float)[o]), curve(ys, np.asarray(zf, float)[o]), zc, p, keel, kw
    def pos(s, az, y, off=0.):
        az, y = np.broadcast_arrays(np.asarray(az, float), np.asarray(y, float)); c, k = np.cos(az), np.sin(az); g = lambda q: np.sign(q) * np.abs(q) ** s.p; rz = s.zf(y) - s.zc; return np.stack([-(s.rx(y) + off) * g(k), y, s.zc + (rz + off) * np.where(c > 0, g(c), c * .8) + s.keel * np.maximum(0, 1 - np.abs(az) / s.kw)], -1)
def fin(base, top, thick, hi, emb=None, n=(110, 420), lu=4, lw=9, k=(7, 1), sides='tlr', bulge=1., jag=0., seed=1, crown=0., lc=2, nose=None, kn=1.):
    """One half (x <= 0) of a crest: base(w) and top(w) are curves in the (z, y) plane, w = 0 front, 1 back; thick(v, w) = half thickness, v = 0 at the top edge, 1 at the base. jag: ragged top edge (number or a function of w).
    crown > 0: the top is a round back that belongs to the drawing: v = 0 is then the parting in the middle, the first `crown` of v goes over the back (its height in units of the thickness: bulge).
    nose = (front, back): columns of the game mesh that go round the two ends (0: a rolled border), kn: how far an end stands out, in units of the thickness. The drawing runs on round the ends: there w < 0 or w > 1, s < 0 or s > the length, and v = metres below the outline."""
    v, w = axis(hi, n[0], lu), axis(hi, n[1], lw); V, W = mesh2(v, w); lo_w = np.linspace(0, 1, lw) if np.isscalar(lw) else np.asarray(lw, float); q = np.random.default_rng(seed).uniform(-1, 1, len(lo_w)); q[1::2] -= .6; q[::2] += .6; j = np.interp(w, lo_w, q * (jag(lo_w) if callable(jag) else jag))
    B, Tp = np.asarray(base(w)), np.asarray(top(w)); d = nrm(Tp - B); Tp = Tp + d * j[:, None]; ZY = B[None] * V[..., None] + Tp[None] * (1 - V[..., None]); th = thick(V, W); L = np.linalg.norm(Tp - B, axis=1); c = ()
    if crown: c = np.linspace(0, np.pi / 2, (24 if hi else lc) + 1)[:-1]; Ph, Wc = mesh2(c, w); t0 = thick(0 * Ph, Wc); ZY = np.concatenate([Tp[None] + d[None] * (t0 * bulge * np.cos(Ph))[..., None], ZY]); th = np.concatenate([t0 * np.sin(Ph), th]); V = np.concatenate([Ph / (np.pi / 2) * crown, crown + V * (1 - crown)]); W = np.concatenate([Wc, W])
    P = np.stack([-th, ZY[..., 1], ZY[..., 0]], -1); P[0, :, 0] = 0 if crown else P[0, :, 0]; i0, iv = 0, V[:, :1]
    vm = V * L[None]; S = np.zeros_like(V)
    for end, m in enumerate(nose or ()):
        if not m: continue
        e, w0, w1 = ((0, 0., 1e-3), (-1, 1., 1 - 1e-3))[end]; a = axis(hi, 100, m + 1, 0, np.pi / 2)[1:]; o = [nrm(np.asarray(g(w0)) - np.asarray(g(w1))) for g in (top, base)]; D = nrm(lerp(o[0], o[1], iv)); te = th[:, e][:, None]; C = ZY[:, e][:, None] + D[:, None] * (te * kn * np.sin(a))[..., None]; C = np.stack([-te * np.cos(a), C[..., 1], C[..., 0]], -1); C[:, -1, 0] = 0; one = np.ones(len(a))
        t0 = te[len(c)]; up = np.arange(len(te))[:, None] < len(c); g_ = np.arcsin(np.clip(te * np.cos(a) / np.where(up, t0, np.maximum(te, 1e-6)), 0, 1)) / (np.pi / 2); H = t0 * bulge * bool(crown); hh = np.where(up, H * np.cos(iv / max(crown, 1e-6) * np.pi / 2), -(iv - crown) / (1 - crown) * L[e]); dl = H * np.cos(g_ * np.pi / 2) - hh  # hair on the ends stands upright: s = where it stands (straight lines, also over the round top), dl = metres below its tip
        q_ = [(C, P), (np.clip(dl / (L[e] + H), 0, 1), V), (0 * iv + w0 + (2 * end - 1) * a, W), (dl, vm), ((g_ - 1) * (1 - 2 * end), S)]; P, V, W, vm, S = (np.concatenate([x[:, ::-1], y] if end == 0 else [y, x], 1) for x, y in q_); i0 = len(a) if end == 0 else i0
    r = Relief(V); s = az_len(P)[len(c)]; i1 = i0 + len(w) - 1; s = (s - s[i0])[None] + 0 * V; s = np.where(np.abs(S) > 0, np.where(S < 0, S * abs(s[0, 0]), s[0, i1] + S * (s[0, -1] - s[0, i1])), s); s[:, i0], s[:, i1] = 0, s[0, i1]
    if hi and emb: emb(r, V, W, s, vm)
    if hi and crown and nose: n = (W < 0) | (W > 1); e0 = np.where(W < .5, r.e[:1, i0:i0 + 1], r.e[:1, i1:i1 + 1]); r.e = np.where(n, lerp(e0, r.e, sstep(.05, .45, iv / crown)), r.e)  # all lines of an end meet in one point at the top
    dn = dn_len(P); sides = ''.join(x for x in sides if not (x == 't' and crown) and not (nose and (x == 'l' and nose[0] or x == 'r' and nose[1]))); return sheet(P, r, np.stack([np.broadcast_to(az_len(P)[len(P) // 2], V.shape), -dn / np.maximum(dn[-1:], 1e-6) * dn[-1].max()], -1), ('d', -1, 0, 0), sides=sides, k=k, ishi=hi, half=True, bulge=bulge if not crown else .7)
def hash1(i, seed=0): x = np.sin((np.asarray(i, float) + 1.7 * seed + .3) * 127.1) * 43758.5453; return x - np.floor(x)
def strands(s, v, seed=3, p=.0150, amp=.0042, warp=.0035, tip=.22, sweep=.060, fan=0.):  # combed horsehair in locks: s along the crest, v = 0 at the tips .. 1 at the root; the tips are swept back by `sweep`, which grows from nothing over the first `fan` metres: at the front end the locks stand straight
    N = Lumps(seed, .11); q = np.stack([s, 0 * s, v * .12], -1); s = s - sweep * (1 - v) ** 2.4 * (sstep(-.004, fan, s) if fan else 1) + warp * N(q) * (1.2 - v); out = np.zeros(np.shape(s))
    for lay, (off, hgt, tp) in enumerate(((0., 1., tip), (.5, .72, tip * .45), (.27, .5, 0.))):  # three layers: the longer locks lie below
        u = s / p + off; i = np.floor(u); f = (u - i - .5) * 2; a = hash1(i, seed + lay * 7); e = tp * (.25 + .9 * hash1(i, seed + 3 + lay)); wd = 1.04 * sstep(e - .02, e + .20, v) ** .6 if tp else 1.; body = np.sqrt(np.clip(1 - (f / np.maximum(wd, 1e-3)) ** 2, 0, 1)); sub = .80 + .20 * np.cos((f * 1.5 + .25 * a) * TAU); out = np.maximum(out, hgt * (.70 + .30 * a) * body * sub)
    return amp * (out - .55) * lerp(.55, 1, sstep(0, .22, v)) - .3 * amp * np.exp(-(v / .022) ** 2)  # shallower towards the parting along the middle, where the locks of both sides meet
def horsehair(r, V, W, s, v, seed=3, fan=.17, root=.003, **kw):  # a crest of hair: combed locks along its sides and over its back, upright layered locks at its ends
    n = (W < 0) | (W > 1); r.add(np.where(n, brush(s, v, seed), strands(s, V, seed, fan=fan, **kw))); r.add(-root * sstep(.90, 1, V))
def brush(s, d, seed=3, p=.0085, amp=.0046):  # the end of a crest seen from the front: upright locks in three layers with pointed tips of uneven height; d = metres below the outline
    out = np.zeros(np.shape(s))
    for lay, (off, hgt, t0, t1) in enumerate(((0., 1., .022, .046), (.45, .78, .008, .022), (.2, .56, -.006, .006))):
        u = s / p + off; i = np.floor(u); f = (u - i - .5) * 2; tip = lerp(t0, t1, hash1(i, seed + 5 * lay)); f = f + .35 * (hash1(i, seed + 9) - .5) * np.clip((d - tip) / .03, 0, 1.5); wd = 1.05 * sstep(-.001, .024, d - tip) ** .55; body = np.sqrt(np.clip(1 - (f / np.maximum(wd, 1e-3)) ** 2, 0, 1)) * (d > tip); out = np.maximum(out, hgt * body * (.84 + .16 * np.cos(f * 1.5 * TAU)))
    return amp * (out - .55)
def over_bowl(b, a0, a1, off=0.):  # curve in the (z, y) plane that follows a bowl in the middle plane: polar angle a0 (front, > 0) over the crown to a1 (back, given < 0)
    def f(w): a = np.radians(lerp(a0, a1, np.asarray(w, float))); p = b.pos(np.abs(a), np.where(a > 0, 0, np.pi), off); return np.stack([p[..., 2], p[..., 1]], -1)
    return f


def over_loft(b, t0, t1, off=0.):  # the same for a loft: ring parameter t0 (front, > 0) over the crown to t1 (back, given < 0)
    def f(w): t = lerp(t0, t1, np.asarray(w, float)); p = b.pos(np.abs(t), np.where(t > 0, 0, np.pi), off); return np.stack([p[..., 2], p[..., 1]], -1)
    return f
def cheek(mask, front, rear, y0, y1, hi, emb=None, lu=7, lw=4, n=(200, 130), t=.0042):
    """A hinged cheek guard on a Mask surface between the heights y0 (top, also as a function of the azimuth) and y1 (tip): front(u), rear(u) = its two edges as azimuths."""
    u, w = axis(hi, n[0], lu), axis(hi, n[1], lw); U, W = mesh2(u, w); a0, a1 = front(U), rear(U); A = lerp(a0, a1, W); y0 = y0(A) if callable(y0) else y0; y = lerp(y0, y1, U); P = mask.pos(A, y); r = Relief(U); s = az_len(P); wd = s[:, -1:]
    x = s - wd / 2; e = np.minimum(np.minimum(s, wd - s), np.minimum(U, 1 - U) * abs(y0 - y1) * 1.05)
    if hi and emb: emb(r, U, W, x, y, e, P)
    k = np.linalg.norm(np.diff(P[:, len(w) // 2], axis=0), axis=-1); v = np.r_[0, np.cumsum(k)][:, None] + 0 * A; return sheet(P, r, np.stack([x, -v], -1), np.stack([0 * U, y, .046 + 0 * U], -1), t=t, sides='tblr', ishi=hi)
def lining(name, fn, off=.0045, inst=HALF, pin='tblr', v=(.55, .10)):  # the inner side of an open plate: its game mesh turned round and moved inwards, dark leather (v: depth of its colour at the top and at the bottom); pin: the rolled borders, where it stays joined to the end of the roll
    def g(hi):
        m = fn(False); t = triangulate(m); cn, _ = normals(m.v, t, 179); N = np.zeros_like(m.v); N[t.ravel()] = cn.reshape(-1, 3); k = int(np.sort(m.f[0])[2]); w = np.full((len(m.v) // k, k), float(off))
        for c in pin: w[dict(t=np.s_[0], b=np.s_[-1], l=np.s_[:, 0], r=np.s_[:, -1])[c]] = 0
        return Shape(m.v - N * w.reshape(-1, 1), m.f, hide_uv(len(m.v) // k, k, *v), m.h).flip()
    return Part(name, g, 'void', inst=inst, void=2, ang=150)
def hem(plates):  # the line where the rolled lower edges of plates end, as a ring for the dark lining to start from: plates = [(shape, azimuths of its columns), ...] from the front to the back
    X, Y = [], []
    for fn, az in plates: m = fn(False); row = m.v.reshape(-1, int(np.sort(m.f[0])[2]), 3)[-1][:len(az)]; k = az > (X[-1][-1] + .01 if X else -1); X.append(az[k]); Y.append(row[k])
    X, Y = np.concatenate(X), np.concatenate(Y); return X, lambda az: np.stack([np.interp(az, X, Y[:, i]) for i in range(3)], -1)
def inner(name, b, lo_az, lw=9, depth=.05, inst=HALF):  # the dark inside of an open helmet behind its lower edge: lo_az(az, d) = point d metres inside / above the edge
    return inside(name, (lambda az: lo_az(az, 0.), lambda az: lo_az(az, depth)), lw=lw, inst=inst)
def collar(b, hi, prof, a0, a1, emb=None, lw=7, lu=None, n=(150, 330), t=.004, sides='bl', fade=.25):
    """A neck guard under the bowl's lower edge: prof = [(out, down), ...] in metres; near a0 it closes up to the bowl (fade in radians)."""
    q = np.asarray(prof, float); k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; L = k[-1]; u, az = axis(hi, n[0], k / L if lu is None else lu), axis(hi, n[1], lw, a0, a1); U, A = mesh2(u, az); f = sstep(a0 - .05, a0 + fade, A) * .75 + .25; o, d = np.interp(U, k / L, q[:, 0]) * f, np.interp(U, k / L, q[:, 1]); I = b.pos(b.rim(A) - .03, A); D = nrm(np.stack([-np.sin(A) * b.rs, 0 * A, np.cos(A) * b.rb], -1)); P = I + D * o[..., None] - np.array([0, 1., 0]) * d[..., None]; r = Relief(U); s = az_len(P)
    if hi and emb: emb(r, U * L, A, s, L)
    return sheet(P, r, np.stack([s[len(u) // 2] + 0 * U, -U * L], -1), np.stack([0 * U, P[..., 1] + .02, .046 + 0 * U], -1), t=t, sides=sides, ishi=hi)
def feather(spine, side, wd, hi, lt=6, thick=.0035, bow=.10, seed=1, n=(220, 60), quill=.08, tipk=.80, barb=.0065, notch=1, split=()):
    """A flat feather along spine(t); side(t) = its flat direction; the back lies on the same chart (twin). split = [(side -1 / 1, t, depth, length), ...]: places where the barbs have parted, cut out of its outline."""
    t, q = axis(hi, n[0], lt), axis(hi, n[1], 3, -1, 1); S = np.asarray([spine(x) for x in t], float); d = nrm(np.gradient(S, t, axis=0)); X = np.asarray([side(x) for x in t], float); X = nrm(X - d * (X * d).sum(1, keepdims=True)); N = np.cross(d, X); prof = lambda t: np.clip(sstep(quill * .3, quill + .22, t), 0, 1) * np.sqrt(np.clip(1 - np.maximum(0, (t - tipk) / (1 - tipk)) ** 2, 0, 1)) * (.86 + .14 * np.sin(np.clip(t, 0, 1) * np.pi)); w = np.maximum(wd * prof(t), .0022 * (t < .97) + 1e-4)
    Tt, Q = mesh2(t, q); L = np.linalg.norm(np.diff(S, axis=0), axis=1).sum(); r = Relief(Tt); w2 = np.tile(w[:, None], (1, len(q)))
    for sd, t0, dp, ln in split: w2 = w2 * (1 - dp * np.interp(t, [t0 - ln * .22, t0, t0 + ln], [0, 1, 0])[:, None] * (Q * sd > 0))
    y = Q * w2
    if hi:
        a = np.abs(Q); r.add(.0016 * np.sqrt(np.clip(1 - (y / np.maximum(.0030 * (1 - .7 * Tt), 1e-4)) ** 2, 0, 1))); ph = (Tt * L * .82 - np.abs(y) * .75) / barb; r.add(.00026 * np.cos(ph * TAU) * sstep(.0022, .0045, np.abs(y))); g = Tt * L * .82 - np.abs(y) * .75; rr = hash1(np.floor(g / .021) + (Q > 0) * 50, seed); fr = g / .021 - np.floor(g / .021); r.add(-.0016 * (rr > .45) * np.exp(-((fr - .5) / .11) ** 2) * sstep(.30, .85, a) * notch)
    base = S[:, None] + X[:, None] * y[..., None] + N[:, None] * (-bow * (Q ** 2) * w2)[..., None]; th = thick * np.sqrt(np.clip(1 - Q ** 2, 0, 1)) * sstep(1.05, .8, Tt)
    return lens(base, th, r, np.stack([y, Tt * L], -1), base - N[:, None] * .1, hi)
def place(p, y, z):  # matrix that puts a shape at p with its +Y along y and its +Z as close as possible to z
    y = nrm(np.asarray(y, float)); z = np.asarray(z, float); z = nrm(z - y * (z @ y)); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = np.cross(y, z), y, z, p; return M
def rigid(name, shape, Ms, mat, mirror=True, **kw):  # one small shape many times: Ms = places of the right half; the first one carries the texture
    A = [np.asarray(M, float) for M in Ms]; i0 = np.linalg.inv(A[0]); inst = [M @ i0 for M in A]; inst[0] = ID; inst += [MX @ M for M in inst] if mirror else []; return Part(name, lambda hi: shape(hi).moved(A[0]), mat, inst=inst, **kw)
def leaf(L, wd, hi, lt=(0, .15, .42, .72, 1), fold=.0030, bend=.10, thick=.0012, rib=.0014, n=(90, 60)):
    """A pointed leaf in its own frame: grows along +Y, looks along +Z, folded along the middle rib; the back shares the chart (twin)."""
    t, q = axis(hi, n[0], lt), axis(hi, n[1], 2, -1, 1); Tt, Q = mesh2(t, q); w = wd * (np.sin(np.pi * np.clip(Tt, 0, 1) ** .80) ** .80 * (1 - .22 * Tt) + .10 * (1 - Tt)); y = Q * w; r = Relief(Tt)
    if hi: ph = (Tt * L - np.abs(y) * .9) / .0084; r.add(rib * np.exp(-(y / .0011) ** 2) * sstep(1, .8, Tt)); r.add(.00022 * np.cos(ph * TAU) * sstep(.0012, .0030, np.abs(y)) * sstep(1, .7, np.abs(Q))); r.add(.0006 * sstep(.80, .94, np.abs(Q)))
    base = np.stack([y, Tt * L, -fold * 1.6 * (np.sqrt(Q ** 2 + .05) - .5) * (w / wd) + bend * L * (Tt - .35) ** 2 * np.sign(Tt - .35)], -1); return lens(base, thick, r, np.stack([y, Tt * L], -1), ('d', 0, 0, 1), hi)
def ribbon(path, wide, hi, half=.0110, lt=7, thick=.0012, n=(160, 40), notch=.45):
    """A cloth band along path(t); wide(t) = its flat direction. The end is cut like a swallow tail; the back shares the chart. The sculpt keeps close to the few rows of the game mesh, so that the bake finds it everywhere."""
    def flat(X, d): return nrm(X - d * (X * d).sum(1, keepdims=True))
    def bone(t): S = np.asarray([path(x) for x in t], float); return S, flat(np.asarray([wide(x) for x in t], float), nrm(np.gradient(S, t, axis=0)))
    t, q = axis(hi, n[0], lt), axis(hi, n[1], 3, -1, 1); S, X = bone(t); L = np.linalg.norm(np.diff(S, axis=0), axis=1).sum()
    if hi: tl = axis(False, n[0], lt); k = len(t) // len(tl); soft = lambda a: gaussian_filter1d(np.pad(np.stack([np.interp(t, tl, c) for c in a.T], -1), ((k, k), (0, 0)), 'reflect', reflect_type='odd'), .28 * k, axis=0)[k:-k]; S, X = (lerp(a, soft(b), .7) for a, b in zip((S, X), bone(tl)))
    d = nrm(np.gradient(S, t, axis=0)); X = flat(X, d); N = np.cross(d, X); Tt, Q = mesh2(t, q); h = half * (.62 + .38 * sstep(0, .25, Tt)); e = 1 - notch * half / L * (1 - np.abs(Q)) * 2; r = Relief(Tt); T2 = Tt * lerp(1, e, sstep(.75, 1, Tt))
    c = np.stack([np.interp(T2, t, S[:, k]) for k in range(3)], -1); Xq, Nq = (np.stack([np.interp(T2, t, A[:, k]) for k in range(3)], -1) for A in (X, N))
    if hi: r.add(.0007 * np.cos(Q * 2.2 * np.pi + .6 * np.sin(Tt * 9)) * (1 - .5 * Tt)); r.add(.0007 * sstep(.80, .90, np.abs(Q)))
    base = c + Xq * (Q * h)[..., None]; return lens(base, thick, r, np.stack([Q * h, T2 * L], -1), base - Nq * .1, hi)
