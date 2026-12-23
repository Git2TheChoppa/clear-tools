# The treasure: the coin the game throws (item `coin`) and the heap in the chest (parts of item `base`).
# The heap is a height field on which coins are laid down one by one, each on what already lies there. It repeats after half a turn (x, z) -> (-x, -z), so half of it needs texture.
import numpy as np
from common import *
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import ConvexHull
import paint as Pt, chest
CR, CT = .0210, .0040  # radius and thickness of the coin
C2 = Rot((0, 1, 0), np.pi)  # half a turn

# ---------------------------------------------------------------- the two faces, drawn on the unit disc: x to the right, y up; height 0..1
N_ = 640; _g = (np.arange(N_) + .5) / N_ * 2 - 1; FX, FY = np.meshgrid(_g, -_g)
def blob(pts, r):  # a swelling with this outline: rises over the distance r from its border
    from skimage.draw import polygon2mask; c = spline(np.asarray(list(pts) + [pts[0]], float), True)(np.linspace(0, 1, 500)); m = polygon2mask((N_, N_), np.stack([(1 - c[:, 1]) / 2 * N_, (c[:, 0] + 1) / 2 * N_], 1)); d = distance_transform_edt(m) * 2 / N_; return np.sqrt(np.clip(1 - (1 - np.minimum(d / r, 1)) ** 2, 0, 1)), m
def dent(x, y, rx, ry=None, a=0.): dx, dy = FX - x, FY - y; c, s = np.cos(a), np.sin(a); return np.exp(-((dx * c + dy * s) / rx) ** 2 - ((-dx * s + dy * c) / (ry or rx)) ** 2)
def ink(*f): k = Ink(); [q(k) for q in f]; return k.at(FX, FY)[0]
def rim_of(h):  # the field, the ring of pearls and the raised edge round it
    r, a = np.hypot(FX, FY), np.arctan2(FX, FY); q, _ = rep(a, TAU / 42); p = dome(np.hypot(q * .835, r - .835) / .050); h = np.maximum(h * sstep(.79, .76, r), .62 * p); return np.maximum(h, .80 * sstep(.905, .925, r) * sstep(1.0, .975, r))
def face_head():
    H, m = blob([(-.20, -.70), (.02, -.735), (.20, -.69), (.125, -.50), (.150, -.405), (.270, -.395), (.360, -.360), (.385, -.285), (.345, -.225), (.395, -.180), (.370, -.140), (.405, -.095), (.370, -.040), (.430, -.030), (.505, .010), (.480, .070), (.410, .190), (.385, .270), (.400, .370), (.350, .490), (.190, .600), (-.050, .640), (-.290, .570), (-.460, .390), (-.510, .150), (-.460, -.070), (-.350, -.230), (-.280, -.420), (-.260, -.580)], .34); h = m * (.20 + .50 * gaussian_filter(H, 5))
    h -= .17 * dent(.285, .165, .085, .052, -.10); h += .15 * ink(lambda k: k.stroke([(.400, .235), (.31, .262), (.185, .235), (.13, .19)], np.array([.030, .040, .034, .010]))) * m  # socket, brow
    h += .20 * dome(np.hypot((FX - .275) / .066, (FY - .150) / .038)); h -= .16 * dent(.300, .150, .017); h += .12 * ink(lambda k: k.stroke([(.362, .150), (.285, .205), (.180, .140)], .018))  # the eye: a lid over a ball with a hole for its pupil
    h += .12 * dent(.19, -.02, .12, .10); h -= .13 * dent(.305, -.045, .045, .10, .55); h += .11 * dent(.415, .015, .055, .035); h -= .15 * dent(.395, -.018, .020, .016)  # cheek, side of the nose, nostril
    h -= .20 * ink(lambda k: k.stroke([(.375, -.140), (.31, -.147), (.245, -.170)], np.array([.018, .016, .008]))); h -= .10 * dent(.30, -.235, .07, .022, .1); h += .06 * dent(.31, -.310, .06)  # mouth, chin
    h -= .16 * dent(-.02, -.42, .22, .045, -.42) * m; h += .10 * ink(lambda k: k.stroke([(.02, -.44), (-.06, -.60), (-.09, -.70)], .035)) * m  # jaw line, neck
    ear = ink(lambda k: k.stroke([(-.085, -.055), (-.055, .010), (-.070, .085), (-.125, .100), (-.160, .055), (-.135, -.010)], .024)); h = np.maximum(h - .10 * dent(-.10, .02, .05, .07), (h + .02) * (1 - (ear > 0)) + (ear > 0) * (.62 + .20 * ear))
    hair, hm = blob([(.360, .420), (.290, .350), (.140, .330), (.050, .235), (.015, .100), (-.040, .115), (-.160, .120), (-.195, -.020), (-.220, -.140), (-.335, -.290), (-.500, -.080), (-.540, .150), (-.480, .410), (-.300, .590), (-.040, .665), (.200, .625), (.350, .520)], .16); k = Ink()
    for p, w_ in (([(-.130, .520), (.060, .470), (.215, .415), (.345, .385)], .040), ([(-.060, .600), (.130, .565), (.280, .500), (.390, .440)], .036), ([(-.300, .330), (-.130, .260), (-.020, .180), (.020, .075)], .036), ([(-.330, .210), (-.220, .160), (-.185, .060), (-.200, -.060)], .034), ([(-.430, .200), (-.370, .060), (-.330, -.080), (-.260, -.190)], .040), ([(-.500, .100), (-.470, -.050), (-.440, -.160), (-.350, -.290)], .038), ([(-.420, .450), (-.260, .400), (-.080, .330), (.100, .345)], .034)): k.stroke(p, np.array([.5, 1., .9, .15]) * w_, .9, .35)  # a few strands: over the brow, at the temple, in the neck
    h = np.where(hm & m, .42 + .16 * hair, h); h = np.where(hm, h + .22 * k.at(FX, FY)[0], h)
    w = Ink(); p = spline([(-.480, .030), (-.420, .210), (-.275, .385), (-.050, .480), (.180, .490)])  # the wreath: five pairs of large leaves with clear gaps, pointing forwards; its ribbon in the neck
    for i, u in enumerate((.02, .25, .48, .71, .93)): a, d = p(u), p(u, 1); t = np.arctan2(d[1], d[0]); [w.leaf(*(a + .018 * s * np.array([-np.sin(t), np.cos(t)])), t + s * .50, .235, .058, 1. if s < 0 else .90, .50, -s * .30) for s in (1, -1)]
    lv = w.at(FX, FY)[0]; near = gaussian_filter((lv > .02).astype(float), 7); h = np.where(lv > .02, .64 + .36 * lv, h - .20 * np.clip(near * 2, 0, 1) * hm)
    rb = ink(lambda k: k.stroke([(-.490, .010), (-.590, -.110), (-.570, -.250), (-.650, -.360)], np.array([.030, .046, .040, .016]), .9, .3), lambda k: k.stroke([(-.480, .000), (-.510, -.180), (-.450, -.320), (-.500, -.460)], np.array([.030, .042, .038, .016]), .9, .3), lambda k: k.dot(-.490, .010, .058)); return rim_of(np.maximum(h, .55 * rb))
def sword(x, y):  # along +y, hilt below; -> height
    w = np.where(y < .42, .118 - .020 * np.sin(np.pi * np.clip((y + .27) / .69, 0, 1)), .118 * np.clip((.74 - y) / .32, 0, 1) ** .8); bl = (np.abs(x) < w) & (y > -.27) & (y < .74); h = bl * (.44 + .46 * (1 - np.abs(x) / np.maximum(w, 1e-4)))
    k = Ink(); k.stroke([(-.185, -.290), (.185, -.290)], np.array([.044, .066, .070, .066, .044]), 1.).stroke([(0, -.34), (0, -.55)], np.array([.060, .070, .060]), .80).dot(0, -.640, .100, 1.); q = k.at(x, y)[0]; [q.__iadd__(-.34 * np.exp(-((y + v) / .014) ** 2) * (np.abs(x) < .08) * (q > .2)) for v in (.405, .485)]; return np.maximum(h, q)
def face_swords():
    a = np.radians(43); r = lambda s: (FX * np.cos(a) - s * FY * np.sin(a), s * FX * np.sin(a) + FY * np.cos(a)); A, B = (sword(q[0], q[1] + .03) for q in (r(1), r(-1))); near = gaussian_filter((A > .02).astype(float), 6); h = np.where(A > .02, .14 + .86 * A, B * .88 * (1 - .9 * np.clip(near * 2.2 - .2, 0, 1)))
    d, an = np.hypot(FX, FY - .520), np.arctan2(FX, FY - .520); st = np.clip(1 - d / (.075 + .115 * np.abs(1 - 2 * ((an / TAU * 6) % 1)) ** 1.4), 0, 1); return rim_of(np.maximum(h, np.minimum(1.9 * st, 1) * (d < .2)))  # one star above
FACES = None
def faces():
    global FACES
    if FACES is None: FACES = [gaussian_filter(f(), 1.2) for f in (face_head, face_swords)]
    return FACES
def pick(F, u, v): return map_coordinates(F, [((1 - np.asarray(v)) / 2 * N_ - .5).ravel(), ((np.asarray(u) + 1) / 2 * N_ - .5).ravel()], order=1, mode='nearest').reshape(np.shape(u))
def face_at(k, u, v): return pick(faces()[k], u, v)
# ---------------------------------------------------------------- the coin as an item
def disc(k):
    def fn(hi):
        t, a = axis(hi, 150, (0, 1)), axis(hi, 380, 21, 0, TAU); Tt, A = mesh2(t, a); q = np.maximum(Tt, 1e-4); u, v = q * np.sin(A), q * np.cos(A); r = Relief(Tt)
        if hi: r.add(.00180 * face_at(k, u, v) - .0016 + .0010 * (1 - Tt ** 2))  # struck, so a little bulged: a flat disc would mirror one colour all over
        x = u if k == 0 else -u; P = np.stack([x * CR, 0 * u + (CT / 2 if k == 0 else -CT / 2), -v * CR], -1); P[:, -1] = P[:, 0]; P[0] *= [0, 1, 0]; return sheet(P, r, np.stack([u, v], -1) * CR, ('d', 0, 1 if k == 0 else -1, 0), ishi=hi)  # the head looks up when the coin lies, both faces upright when it stands
    return fn
def coin_edge(hi, a1=TAU / 4):
    y, a = axis(hi, 24, 2, -CT / 2, CT / 2), axis(hi, 200, 6, 0, a1); Y, A = mesh2(y, a); r = Relief(Y)
    if hi: r.add(-.00050 * np.abs(np.sin(A * 40)) ** .7 * sstep(.0020, .0013, np.abs(Y)))
    return sheet(np.stack([CR * np.sin(A), Y, CR * np.cos(A)], -1), r, np.stack([A * CR, Y], -1), ishi=hi)
FACE_SCALE, EDGE_SCALE = 1.95, 1.6
def coin_paint(D, mat):  # the relief is only a millimetre high: its tops are rubbed bright and the ground round them stays dark
    h = np.clip((D['h'] - .235) / .125, 0, 1); q = D['conv'] * 5; c, r, e = mat('coin'); w = np.clip(q * .9 + (h - .5) * .5, -1, 1)[:, None]; c = np.where(w > 0, c + (tint.S('#fff0c0') - c) * w * .6, c + (tint.S('#d9a236') - c) * -w * .55); return c, np.clip(r + .16 - .20 * np.clip(w[:, 0], 0, 1), .2, .6), e  # satin with polished tops: the faces shine from every side, the relief glints

# ---------------------------------------------------------------- the heap
HX, HZ, RS = .374, .196, .0010
def mound(x, z):  # the lie of the land below the coins: full, down to the padded roll all round and lower still in the corners, so that also its ends turn their coins to whoever stands in front
    q = 1 - (np.clip(np.abs(z) / .210, 0, 1) ** 3.3 + np.clip(np.abs(x) / .396, 0, 1) ** 5.6) ** .72; q = .5 * (q + np.sqrt(q * q + .0036)); lump = _L(np.stack([x, 0 * x, z], -1)) + _L(np.stack([-x, 0 * x, -z], -1)); return .3270 + .1250 * q + .0045 * lump * (.2 + .8 * q)
_L = Lumps(41, .085)
class Field:
    """Heights over the inside of the chest (x, z) and all coins that make them: every coin is laid on what already lies there, together with its copy half a turn further."""
    def __init__(s, seed=6, n=230):
        g = np.random.default_rng(seed); s.nx, s.nz = int(round(HX / RS)), int(round(HZ / RS)); s.x, s.z = (np.arange(-s.nx, s.nx) + .5) * RS, (np.arange(-s.nz, s.nz) + .5) * RS; X, Z = np.meshgrid(s.x, s.z, indexing='ij'); s.H, s.I = mound(X, Z), np.full(X.shape, -1); s.coins = []  # I: which coin lies on top
        for i in range(n):  # the first ones lie flat and fill the gaps
            c = np.array([(i % 9 + .5 + g.uniform(-.4, .4)) / 9 * -HX, ((i * 7 % 144) // 9 + .5 + g.uniform(-.4, .4)) / 16 * 2 * HZ - HZ]) if i < 144 else g.uniform([-HX, -HZ], [HX, HZ])
            if np.hypot(*c) > CR + .001: s.lay(c, g.uniform(0, TAU), np.radians(g.uniform(0, 7)), g.uniform(0, TAU), int(g.random() < .45), g.random(), g.random() < .03, CR)
        for j, z in enumerate(np.arange(.186, .010, -.0205)):  # over them rows like roof tiles, from the foot of the heap up to its top: they turn their faces to the viewer, at the ends still more, where the ground falls away sideways, and differ little in height
            for x in np.arange(-HX + .010 + .018 * (j % 2), HX, .0360):
                c = np.array([x + g.uniform(-.010, .010), z + g.uniform(-.0085, .0085)]); up, e = g.random() < .24, float(sstep(.16, .30, abs(x)))
                if np.hypot(*c) > CR + .001: s.lay(c, np.radians(g.normal(0, 70 - 45 * e)), np.radians((g.uniform(14, 26) if up else g.uniform(-3, 10)) + 13 * e), g.uniform(0, TAU), int(g.random() < .45), g.random(), z < .10 and g.random() < .05, CR)
        for i in range(90):  # and one more wherever the ground still shows
            d = distance_transform_edt(s.I < 0) * RS; d[:, s.nz:] *= s.z[s.nz:] < .188; k = np.unravel_index(int(d[:, s.nz:].argmax()), (2 * s.nx, s.nz)); c = np.array([s.x[k[0]], s.z[k[1] + s.nz]])
            if d[k[0], k[1] + s.nz] < .0040: break
            s.lay(c, np.radians(g.normal(0, 40)), np.radians(g.uniform(2, 14)), g.uniform(0, TAU), int(g.random() < .45), g.random(), False, CR)
        s.filled = i; e = np.zeros(s.I.shape, bool)
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)): e |= (np.roll(s.I, sh, ax) != s.I) & (np.roll(s.H, sh, ax) > s.H + .0011)
        d, k = distance_transform_edt(~e, return_indices=True); s.under = np.exp(-(d * RS / .0019) ** 2) * (s.I[tuple(k)] == s.I)  # the narrow dark line on a coin along the edge of the one that lies on it
    def rest(s, c, R):  # the plane on which a disc comes to lie: the facet of the hull of what is below it that carries its middle -> slope x, slope z, height
        i0, j0 = int((c[0] - s.x[0]) / RS), int((c[1] - s.z[0]) / RS); w = int(R / RS); i, j = np.meshgrid(np.arange(max(i0 - w, 0), min(i0 + w, 2 * s.nx - 1), 3), np.arange(max(j0 - w, 0), min(j0 + w, 2 * s.nz - 1), 3), indexing='ij'); p = np.stack([s.x[i] - c[0], s.z[j] - c[1], s.H[i, j]], -1).reshape(-1, 3); p = p[np.hypot(p[:, 0], p[:, 1]) < R * .97]
        try: e = ConvexHull(p * [1, 1, 1]).equations
        except Exception: return 0., 0., float(p[:, 2].max())
        e = e[e[:, 2] > 1e-3]; h = -e[:, 3] / e[:, 2]; k = np.argmin(h); q = .55; A = np.c_[p[:, :2], np.ones(len(p))]; f = np.linalg.lstsq(A, p[:, 2], rcond=None)[0]; return lerp(-e[k, 0] / e[k, 2], f[0], q), lerp(-e[k, 1] / e[k, 2], f[1], q), min(h[k], f[2] + .0022)  # it sinks in between them: the mean slope counts as well, and it stays near the mean height
    def lay(s, c, phi, tilt, spin, side, tone, silver, R):
        a, b, h = s.rest(c, R); k = np.hypot(a, b); a, b = (a * min(1, .9 / k), b * min(1, .9 / k)) if k > 1e-9 else (a, b); n = nrm(np.array([-a, 1., -b])); d = np.array([np.sin(phi), 0, np.cos(phi)]); ax = nrm(np.cross(n, d)); n = n * np.cos(tilt) + np.cross(ax, n) * np.sin(tilt); w = np.array([np.sin(spin), 0, np.cos(spin)]); u = nrm(np.cross(n, np.cross(w, n))); Q, o = np.stack([np.cross(n, u), n, u]), np.array([c[0], h + R * abs(np.sin(tilt)) * .5, c[1]])
        m = int(1.25 * R / RS) + 2; i0, j0 = int((c[0] - s.x[0]) / RS), int((c[1] - s.z[0]) / RS); i, j = np.arange(max(i0 - m, 0), min(i0 + m, 2 * s.nx)), np.arange(max(j0 - m, 0), min(j0 + m, 2 * s.nz)); X, Z = np.meshgrid(s.x[i], s.z[j], indexing='ij'); q = o + n * CT; dx, dz = X - q[0], Z - q[2]; dy = -(n[0] * dx + n[2] * dz) / n[1]; r = np.hypot(dx * Q[0, 0] + dy * Q[0, 1] + dz * Q[0, 2], dx * Q[2, 0] + dy * Q[2, 1] + dz * Q[2, 2]) / R; h = np.where(r <= 1, q[1] + dy, -9)
        k = len(s.coins)
        for K, g, q in ((np.ix_(i, j), h, k), (np.ix_(2 * s.nx - 1 - i[::-1], 2 * s.nz - 1 - j[::-1]), h[::-1, ::-1], k + 1)): s.I[K] = np.where(g > s.H[K], q, s.I[K]); s.H[K] = np.maximum(s.H[K], g)
        M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = Q[0], Q[1], Q[2], o + n * CT / 2; s.coins += [(M, side, tone, silver), (C2 @ M, side, tone, silver)]
    def at(s, A, x, z): return map_coordinates(A, [(np.asarray(x) - s.x[0]).ravel() / RS, (np.asarray(z) - s.z[0]).ravel() / RS], order=1, mode='nearest').reshape(np.shape(x))
_F = None
def field():
    global _F
    if _F is None: _F = Field(); _F.low = np.minimum(gaussian_filter(_F.H, .0085 / RS, mode='nearest'), .3695 + 1.5 * np.minimum((HX - np.abs(_F.x))[:, None], (HZ - np.abs(_F.z))[None])); _F.deep = np.minimum(gaussian_filter(_F.H, .0050 / RS, mode='nearest') - .0060, _F.H - .0030); _F.u = np.cumsum(np.hypot(1, np.gradient(gaussian_filter(_F.H, .02 / RS, mode='nearest').mean(1)) / RS) * RS); _F.u -= np.interp(0, _F.x, _F.u); _F.v = np.r_[0, np.cumsum(np.hypot(1, np.diff(gaussian_filter(_F.H, .02 / RS, mode='nearest').mean(0)) / RS) * RS)]; _F.loose = loose_places()
    return _F
GX, GZ = np.array([-HX, -.348, -.304, -.240, -.164, -.082, 0]), np.array([-HZ, -.173, -.122, -.062, 0, .062, .122, .173, HZ])  # the net of the game mesh over half of the heap
def ground(x, z):  # height of the game mesh: what lies on it must not dive into it by chance
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); q = np.where(x > 0, -1., 1.); x, z = np.clip(x * q, -HX, 0), np.clip(z * q, -HZ, HZ); X, Z = np.meshgrid(GX, GZ, indexing='ij'); h = _F.at(_F.low, X, Z); u, v = np.interp(x, GX, np.arange(len(GX))), np.interp(z, GZ, np.arange(len(GZ))); i, j = np.minimum(u.astype(int), len(GX) - 2), np.minimum(v.astype(int), len(GZ) - 2); u, v = u - i, v - j; a, b, c, d = h[i, j], h[i + 1, j], h[i + 1, j + 1], h[i, j + 1]; return np.maximum((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v, a + (c - a) * np.minimum(u, v) + np.where(u > v, (b - a) * (u - v), (d - a) * (v - u)))
RELIEF = None
def coin_top(k, u, v):  # the faces in the heap: a coin has some forty texels there, so only its rim and the large shapes count
    global RELIEF
    if RELIEF is None: r = np.hypot(FX, FY); RELIEF = [np.maximum(gaussian_filter(F * (r < .76), 8) * 1.25 * sstep(.79, .72, r), 1.0 * sstep(.80, .86, r) * sstep(1.02, .97, r)) for F in faces()]
    return pick(RELIEF[k], u, v)
def bodies(hi, over=.030):  # the coins that can be seen, as real discs; over: also those whose middle lies this far beyond the middle of the chest
    F = field(); V, T_, H, k = [], [], [], 0; t = np.r_[np.linspace(0, 1, max(int(34 * hi), 7)), 1., 1., 0.]; a = np.linspace(0, TAU, max(int(84 * hi), 20)); Tt, A = mesh2(np.arange(len(t)), a); q = t[Tt.astype(int)]; u, v = q * np.sin(A), q * np.cos(A); f = grid_faces(*Tt.shape); wall = np.array([0.] * (len(t) - 3) + [.0004, CT, CT])[:, None] + 0 * A
    top = np.bincount(F.I[F.I >= 0], minlength=len(F.coins))
    for i, (M, side, tone, silver) in enumerate(F.coins):
        o = M[:3, 3]
        if o[0] > over or top[i] < 10: continue
        h = coin_top(side, u, v) * (wall == 0); y = CT / 2 + (.0019 * h - .0010) * (wall == 0) - wall; P = np.stack([u * CR * (1 + .02 * (wall > 0)), y, -v * CR], -1).reshape(-1, 3) @ M[:3, :3].T + o; V.append(P); T_.append(f + k); H.append(np.stack([np.where(wall > 0, .55, .25 + .65 * h).ravel(), .80 * F.at(F.under, P[:, 0], P[:, 2]) * (F.at(F.H, P[:, 0], P[:, 2]) < P[:, 1] + .0016) * (wall == 0).ravel(), np.full(h.size, tone), np.full(h.size, float(silver))], -1)); k += len(P)
    return Shape(np.concatenate(V), np.concatenate(T_), np.zeros((k, 2)), np.concatenate(H)), len(H)
def join(ms): n = np.r_[0, np.cumsum([len(q.v) for q in ms])]; return Shape(np.concatenate([q.v for q in ms]), np.concatenate([np.where(q.f >= 0, q.f + k, -1) for q, k in zip(ms, n)]), np.concatenate([q.uv for q in ms]), np.concatenate([q.h if q.h is not None else np.zeros((len(q.v), 4)) for q in ms]))
def heap(hi):
    F = field(); x, z = axis(hi, 200, GX), axis(hi, 210, GZ); X, Z = mesh2(x, z); P = np.stack([X, F.at(F.deep, X, Z) if hi else F.at(F.low, X, Z), Z], -1); H = np.stack([0 * X + .05, 0 * X + .8, 0 * X + .4, 0 * X], -1).reshape(-1, 4); m = Shape(P, grid_faces(*X.shape), np.stack([np.interp(X, F.x, F.u), -np.interp(Z, F.z, F.v)], -1), H if hi else None); m = m if (np.cross(m.v[m.f[0, 1]] - m.v[m.f[0, 0]], m.v[m.f[0, 3]] - m.v[m.f[0, 0]])[1] > 0) else m.flip()
    if not hi: return m
    b, _ = bodies(hi) if hi != .5 else bodies(.4, 0)  # for the shadows both halves lie side by side: a coin that came with both would cover itself
    n = np.cross(b.v[b.f[0, 1]] - b.v[b.f[0, 0]], b.v[b.f[0, 2]] - b.v[b.f[0, 0]]); i = len(b.f) // 2; g = np.cross(b.v[b.f[i, 1]] - b.v[b.f[i, 0]], b.v[b.f[i, 2]] - b.v[b.f[i, 0]]); b = b if g[1] > 0 else b.flip(); ms = [m, b]
    if hi == .5: ms += [bare_coin(True).moved(M if M[0, 3] < 0 else C2 @ M) for M, _ in F.loose]  # the free coins shade the heap: those of the right half lie on its copy
    return join(ms)
VIEWS = nrm(np.array([[np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)] for a in np.radians((-35, 0, 35)) for e in np.radians((5, 20, 50))]))  # from where the open chest is seen; behind it stands the lid
def seen(n): return (VIEWS @ n).max() > .28
def settle(x, z, lean, look, spin, dig, pts):
    """Puts a thing down on the heap: lean = angle between its axis and the vertical, look = where the axis points to (0 = the viewer), spin = turn about it, dig = how deep its lowest point goes into the heap; pts: points of it that must not go deeper."""
    t, p, s_ = np.radians((lean, look, spin)); M = np.eye(4); M[:3, :3] = Rot((0, 1, 0), p)[:3, :3] @ Rot((1, 0, 0), t)[:3, :3] @ Rot((0, 1, 0), s_)[:3, :3]; q = np.asarray(pts, float) @ M[:3, :3].T; M[:3, 3] = [x, float((ground(q[:, 0] + x, q[:, 2] + z) - q[:, 1]).max()) - dig, z]; return M
FREE = (  # free coins: x, z, lean, look, spin, face up (0 head), dig in mm. Hardly any of them dives into the heap, whose flat faces would cut it along a straight line: first those down at the padded roll, then what has run out of the goblet, the slope, and in groups the ridge that stands out against the lid
    (-.254, .1640, 38, -6, 15, 0, 1.2), (.028, .1640, 42, 8, -20, 1, 1.5), (.182, .1620, 44, -10, 10, 0, 1.5), (.306, .1500, 40, 16, 30, 1, 1.2),
    (-.336, .1250, 40, -24, 80, 0, 1.2), (-.290, .1310, 30, -8, 200, 1, 1.0), (-.300, .0880, 28, -30, 15, 0, 1.2), (-.346, .0600, 44, -22, 185, 1, 2.5),
    (.141, .1270, 38, 14, 0, 0, 1.2), (.262, .1180, 38, -14, 185, 1, 1.2), (-.018, .1260, 40, -24, 20, 0, 1.2), (.322, .0700, 42, 25, 200, 1, 1.5), (.196, .0640, 38, -20, 12, 0, 2.5),
    (-.054, -.0340, 52, -16, 350, 0, 5), (-.022, -.0180, 34, 12, 185, 1, 1.5), (.226, -.0300, 54, 14, 8, 0, 5), (.260, -.0120, 36, -14, 190, 1, 1.5), (-.270, -.0060, 46, 14, 180, 1, 3))
def loose_places(): a = np.arange(40) * TAU / 40; ring = np.stack([np.sin(a) * CR, 0 * a - CT / 2, np.cos(a) * CR], -1); return [(settle(x, z, l, p, s_, d * 1e-3, ring), side) for x, z, l, p, s_, side, d in FREE]  # -> (matrix, face up)
def bare_coin(hi): return lathe([(1e-5, CT / 2), (CR - .0003, CT / 2), (CR, CT / 2 - .0003), (CR, -CT / 2 + .0003), (CR - .0003, -CT / 2), (1e-5, -CT / 2)], hi, n=(24, 60), lo=(6, 12), lt='pts', smooth=False)
SEG = 12
def loose(hi):  # all free coins as one mesh, without the faces nobody can see; h[0] says which chart of the coin a point uses (0 head, 1 swords, 2 edge), uv is a place in that chart (see build.py)
    V, F, U, H, k = [], [], [], [], 0; a = np.arange(SEG + 1) / SEG * TAU; ring = np.stack([np.sin(a), 0 * a, np.cos(a)], 1) * CR; low = field()
    for M, side in low.loose:
        fs = []; M = M @ (np.diag([1., -1., -1., 1.]) if side else np.eye(4))  # face `side` up
        for kind in (0, 1):
            if not seen(M[:3, 1] * (1 if kind == 0 else -1)): continue
            b = a[:-1]; v = np.stack([np.sin(b), 0 * b, np.cos(b)], 1) * CR; v[:, 1] = CT / 2 if kind == 0 else -CT / 2; u = np.stack([v[:, 0] if kind == 0 else -v[:, 0], -v[:, 2]], 1); t = np.stack([np.zeros(SEG - 2, int), np.arange(1, SEG - 1), np.arange(2, SEG)], 1); fs.append((v, t if kind == 0 else t[:, ::-1], u, kind))
        for i in range(SEG):
            v = np.array([ring[i], ring[i + 1], ring[i + 1], ring[i]]) + np.array([[0, -1, 0], [0, -1, 0], [0, 1, 0], [0, 1, 0]]) * CT / 2; w = v @ M[:3, :3].T + M[:3, 3]; q0, q1 = (i % 2) * TAU / SEG * CR, ((i + 1) % 2) * TAU / SEG * CR
            if seen(M[:3, :3] @ nrm(ring[i] + ring[i + 1])) and (w[:, 1] > ground(w[:, 0], w[:, 2]) - .001).any(): fs.append((v, np.array([[0, 1, 2], [0, 2, 3]]), np.array([[q0, -CT / 2], [q1, -CT / 2], [q1, CT / 2], [q0, CT / 2]]), 2))
        for v, t, u, kind in fs: V.append(v @ M[:3, :3].T + M[:3, 3]); F.append(np.c_[t + k, -np.ones(len(t), int)]); U.append(u); h = np.zeros((len(v), 4)); h[:, 0] = kind; H.append(h); k += len(v)
    return Shape(np.concatenate(V), np.concatenate(F), np.concatenate(U), np.concatenate(H))
def gold_heap(D, mat):  # yellow and red gold, a little silver; light rims, dark between the coins
    c, r, e = mat('coin'); v = hash3(D['trim']); S_ = np.clip(D['ext'], 0, 1); up = np.clip((D['h'] - .40) * 1.9 + .35 * D['conv'], -1, 1); base = tint.S('#e9a236') + (tint.S('#ffd266') - tint.S('#e9a236')) * v[0][:, None]; base = base * (.84 + .18 * v[1])[:, None]; base = base + (tint.S('#e3dccd') - base) * S_[:, None]
    c = base + (tint.S('#ffecaa') - base) * (.75 * np.clip(up, 0, 1))[:, None]; c = c + (tint.S('#894f0e') - c) * (.72 * np.clip(-up, 0, 1))[:, None]; deep = np.clip((1 - D['ao']) * 1.7 - .38, 0, 1)[:, None]; c = c + (tint.S('#3b1e04') - c) * .88 * deep; return c, np.clip(.43 - .19 * np.clip(up, 0, 1) + .30 * deep[:, 0] + .10 * (v[2] - .5), .2, .9), e
def hash3(t): i = np.round(t * 255); return [Pt.hash01(i, k) for k in (1., 2., 3.)]

# ---------------------------------------------------------------- goblet, jewels, pearls
GOB = [(.0010, -.0630), (.0265, -.0620), (.0278, -.0596), (.0190, -.0560), (.0070, -.0480), (.0056, -.0420), (.0062, -.0390), (.0118, -.0350), (.0062, -.0305), (.0072, -.0262), (.0215, -.0170), (.0322, .0010), (.0340, .0190), (.0332, .0330), (.0362, .0430), (.0344, .0436), (.0312, .0330), (.0318, .0180), (.0290, -.0010), (.0120, -.0140), (1e-5, -.0150)]  # along its axis: foot, stem with a knop, bowl, flared lip, inside
_q = np.asarray(GOB); GOBT = np.r_[0, np.cumsum(np.linalg.norm(np.diff(_q, axis=0), axis=1))]; GOBT = GOBT / GOBT[-1]; GOBY = lambda t: np.interp(t, GOBT, _q[:, 1]); GOBK = [1, 3, 4, 7, 9, 10, 11, 12, 14, 18, 20]  # rows of the game mesh
def goblet(hi):  # half of it, the other half is its mirror image; +Y is its mouth
    def emb(r, t, a, R):
        y = GOBY(t); out = t < GOBT[14]; q, _ = rep(a, TAU / 18); f = np.sqrt(np.clip(1 - (q / (TAU / 36) / .92) ** 2, 0, 1)); r.add(.0022 * f * sstep(-.0230, -.0180, y) * sstep(.0060, .0010, y) * out); r.add(.0013 * (line(y - .0085, .0010) + line(y - .0225, .0010)) * out); h = wave_band(a * .0335, y - .0155, .0100); r.add(.0016 * h * out); g = (np.abs(y - .0155) < .0078) * out
        r.tint(np.maximum.reduce([g * 1., (y > .0385) * 1. * (t < GOBT[15] + .01), sstep(.0060, .0045, np.abs(y + .0350)) * out, line(y + .0606, .0030) * out])); r.add(.0010 * f * sstep(-.0560, -.0590, y) * sstep(-.0615, -.0600, y) * out); r.add(.00012 * wear(np.stack([R * np.cos(a), y, R * np.sin(a)], -1), 5, .02))
    return lathe(GOB, hi, n=(260, 230), lo=(len(GOBK), 8), lt=tuple(GOBT[GOBK]), a0=0, a1=np.pi, emb=emb, uvr=.0290, smooth=False)
def goblet_paint(D, mat): c, r, e = mat('silver'); c = c * np.array([1., .975, .93]); return c, np.clip(r - .05, .18, 1), e
GOB_AT = None
def goblet_at():  # it lies on its side, foot up on the heap, and has spilt some of its coins
    global GOB_AT
    if GOB_AT is None: field(); d = nrm(np.array([-.86, -.15, .47])); side = nrm(np.cross(d, [0, .55, .84])); M = np.eye(4); M[:3, 1], M[:3, 0], M[:3, 2] = d, side, np.cross(side, d); a = np.arange(24) * TAU / 24; q = np.concatenate([np.stack([r * np.sin(a), y + 0 * a, r * np.cos(a)], -1) for r, y in ((.0278, -.0596), (.0322, .0010), (.0362, .0430))]) @ M[:3, :3].T; x, z = -.172, .074; M[:3, 3] = [x, float(np.partition(ground(q[:, 0] + x, q[:, 2] + z) - q[:, 1], -4)[-4]) - .0010, z]; GOB_AT = M
    return GOB_AT
_k = lambda n, o=0.: (np.arange(n) + o) * 360. / n
OVALCUT = Cut(.44, [(_k(8), .985, .04, 41)], (.0225, .0230, .0180), 4); STEP = Cut(.42, [(_k(4), .78, 0, 58), (_k(4), .70, .16, 34)], (.0215, .0220, .0215), 9, fan=4)
DROP = Cut(.42, [([180, 118, -118, 62, -62], .80, .04, 40), ([28, -28], .93, .02, 42), ([180, 150, -150, 90, -90], .98, .0, 60)], (.0190, .0215, .0235), 14, fan=6)
BEST = (.088, .1430, 40, -6, 20, 1.30)  # the largest one is cut like the stone of the medallion and wears its texture
STONES = ((OVALCUT, (.300, .1000, 36, 18, 100, .90), (-.110, -.0050, 30, -14, 40, .74)), (STEP, (.226, .1500, 42, -10, 30, 1.06), (-.028, .0900, 36, 14, 8, .80)), (DROP, (-.092, .1180, 42, -20, 200, 1.12), (.150, .0900, 40, 24, 150, .72)))  # cut, then its places: x, z, lean, look, spin, size
def stones():
    x, z, l, p, s_, k = BEST; M = settle(x, z, l, p, s_, .0035 * k, np.concatenate(chest.GEM.poly[1:]) * k) @ np.diag([k, k, k, 1.]); out = [Part('stone', lambda hi: chest.GEM.shape(M), 'stone', inst=[ID], void=1, wears='lid.gem', ang=4, mask=chest.GEM.mask(M), slim=1e-7)]
    for i, (cut_, *at) in enumerate(STONES):
        Ms = [(lambda S_: settle(x, z, l, p, s_, .0035 * k, np.concatenate(cut_.poly[1:]) * k) @ S_)(np.diag([k, k, k, 1.])) for x, z, l, p, s_, k in at]; i0 = np.linalg.inv(Ms[0]); out.append(Part('stone' + str(i + 1), lambda hi, c=cut_, M=Ms[0]: c.shape(M), 'stone', inst=[M @ i0 for M in Ms], paint=cut_.paint(Ms[0], .0007), scale=.62, cage=.003, ang=4, mask=cut_.mask(Ms[0]), slim=1e-7, alone=2))
    return out
PR, PLOOK = .0063, nrm(np.array([-.08, .55, .83]))  # half a pearl that looks at the viewer: from there its outline is round
def pearl(hi): m = chest.turn([(max(PR * np.sin(a), 1e-6), PR * np.cos(a)) for a in np.radians((0, 30, 60, 95))], hi, 8, (0, 1.), n=(40, 60)); m.v[np.hypot(m.v[:, 0], m.v[:, 2]) < 1e-5] *= [0, 1, 0]; return m.moved(Rot((0, 1, 0), np.arctan2(PLOOK[0], PLOOK[2])) @ Rot((1, 0, 0), np.arccos(PLOOK[1])))
def pearl_paint(c0):
    def fn(D, mat): q = (D['pos'] - c0) / PR; f = np.clip(q @ PLOOK, 0, 1)[:, None]; side = sstep(.62, .95, np.abs(q[:, 0]))[:, None]; glint = sstep(.93, .985, q @ nrm(np.array([-.35, .80, .48])))[:, None]; c = tint.S('#fbf2e4') + (tint.S('#ecc3b4') - tint.S('#fbf2e4')) * (1 - f) ** 1.4 * .7; c = c * (1 - .55 * side) * (1 - .35 * sstep(-.1, -.7, q[:, 1])[:, None]); return c + (1 - c) * .7 * glint, np.full(len(c), .22), np.zeros(len(c))  # white, rosy towards the outline, darker where it touches the next one
    return fn
def string():  # the string of pearls: out of the goblet, down to the padded roll, along it and back on the heap, one pearl touching the next -> places, direction of the end
    c = spline([(-.236, .104), (-.226, .142), (-.198, .184), (-.150, .204), (-.102, .203), (-.062, .190), (-.040, .170)]); u = np.linspace(0, 1, 900); P = c(u); h = np.maximum(ground(P[:, 0], np.minimum(P[:, 1], .1915)), np.interp(P[:, 1], (.180, .1925, .2000, .2120), (0, .3800, .3846, .3846))); q = np.stack([P[:, 0], gaussian_filter1d(h, 14) + PR * .80, P[:, 1]], -1); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; at = np.arange(.0, L[-1], 2 * PR * .985); return np.stack([np.interp(at, L, q[:, k]) for k in range(3)], -1)
def clasp(hi): return lathe([(1e-5, -.0085), (.0040, -.0080), (.0058, -.0030), (.0058, .0030), (.0040, .0080), (1e-5, .0085)], False, n=(4, 4), lo=(4, 6), lt=(0, .28, .72, 1), a0=0, a1=TAU, smooth=False)
def heap_parts():
    F = field(); pm = string(); i0 = T(*-pm[0]); d = nrm(pm[-1] - pm[-2]); cl = clasp(False); cl.uv = np.stack([cl.v[:, 0], cl.v[:, 1]], -1) * .12 + np.array([.030, .0]); G = goblet_at(); own = G @ MX @ np.linalg.inv(G)
    return [Part('heap', heap, 'coin', inst=[ID, C2], paint=gold_heap, scale=.78, cage=.022, mask=HOARD), Part('loose', loose, 'coin', inst=[ID], void=1, slim=1e-7, mask=HOARD, ang=40),
        Part('goblet', lambda hi: goblet(hi).moved(G), 'silver', inst=[ID, own], paint=goblet_paint, trim='gilt', scale=.80, cage=.004, ang=60, mask=HOARD, lift=.35, alone=1, slim=1e-7), *stones(),
        Part('pearl', lambda hi: pearl(hi).moved(T(*pm[0])), 'pearl', inst=[T(*p) @ i0 for p in pm], paint=pearl_paint(pm[0]), scale=1.1, cage=.0042, alone=2, slim=1e-7, mask=HOARD), Part('clasp', lambda hi: cl.moved(parts.place(pm[-1] + d * .0125, d, (0, 1, .2))), 'gilt', inst=[ID], void=1, wears='goblet', ang=60, slim=1e-7, mask=HOARD)]
def build():
    ITEMS['base']['parts'] += heap_parts(); q4 = [Rot((0, 1, 0), k * np.pi / 2) for k in range(4)]
    k = dict(cage=.0020, ang=60, slim=1e-5, mask=HOARD, paint=coin_paint, soft=.5); item('coin', [Part('head', disc(0), 'coin', inst=[ID], scale=FACE_SCALE, **k), Part('tail', disc(1), 'coin', inst=[ID], scale=FACE_SCALE, **k), Part('edge', coin_edge, 'coin', inst=q4, scale=EDGE_SCALE, cage=.0012, ang=60, slim=1e-7, mask=HOARD)])
if __name__ == '__main__':  # a quick look at the two faces, lit from the upper left
    import sys; from PIL import Image; out = []
    for F in faces(): gy, gx = np.gradient(F * 46); n = nrm(np.stack([-gx, gy, np.ones_like(gx) * 1.0], -1)); l = nrm(np.array([-.5, .6, .62])); out.append(np.clip(n @ l, 0, 1) * (np.hypot(FX, FY) < 1) * (.75 + .25 * F))
    Image.fromarray((np.concatenate(out, 1) * 255).astype(np.uint8)).save(sys.argv[1])
else: build()
