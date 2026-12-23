# The gladiator's gear, moulded over figure(): each part is built twice by the same code (hi = dense sculpt for baking, lo = game mesh). Everything is made for the
# right side (x < 0); the game mirrors it. Relief: see wrap.Relief (height, holes, second material for trims and studs).
import numpy as np, wrap as w
from wrap import nrm, sstep, bump, Field, shell, Mesh, join, Relief, heights, surf, grid_faces
TAU = 2 * np.pi
class Kit:
    def __init__(s, fig): import figure; s.fig = fig; s.GI = figure.GI; s.v = fig['v']; s.skin = w.Skin(s.v, fig['f']); s.F = {}; s.J = lambda n: fig['bind'][s.GI[n]][:3, 3]; s.B = lambda n: fig['bind'][s.GI[n]][:3, :3]
    def field(s, k):
        if k not in s.F:
            J, B = s.J, s.B
            s.F[k] = {'torso': lambda: Field(s.skin, (0, .86, 0), (0, 1.56, 0), (0, 0, 1), 0, 1, 120, 128, .45), 'shin': lambda: Field(s.skin, J('knR') + [0, .02, 0], J('ftR'), (0, 0, 1), -.12, 1.0, 90, 72, .2),
                      'fore': lambda: Field(s.skin, J('elR'), J('hR'), -B('elR')[:, 0], -.05, 1.02, 70, 64, .16), 'upper': lambda: Field(s.skin, J('shR'), J('elR'), -B('shR')[:, 0], .05, 1.05, 70, 64, .2)}[k]()
        return s.F[k]
def Ty(y): return (y - .86) / .70  # height -> parameter of the torso field
# ---- relief helpers: U, W in 0..1 across the plate
def border(U, W, eu, ew, h, ends=True): e = np.maximum(sstep(eu, eu * .35, U), sstep(1 - eu, 1 - eu * .35, U)); return h * (np.maximum(e, np.maximum(sstep(ew, ew * .35, W), sstep(1 - ew, 1 - ew * .35, W))) if ends else e)
def dome(d, h): return h * np.sqrt(np.clip(1 - d ** 2, 0, 1))
def studs(U, X, pts, ru, rx, h):  # X may be a repeating coordinate
    o = 0 * U
    for cu, cx in pts: o = np.maximum(o, dome(np.hypot((U - cu) / ru, (X - cx) / rx), h))
    return o
def rays(ang, d, n, d0, d1, h, sharp=.7): return h * np.clip(np.cos(ang * n), 0, 1) ** sharp * sstep(d0, d0 + .07, d) * sstep(d1, d0 + (d1 - d0) * .5, d)
def sun(r, d, ang, n=8, k=1.):  # boss, ring, tapering rays: the arena's own sign, used all over the armour
    r.add(dome(d / .30, .0055 * k), 1); r.add(.0022 * k * bump(d, .37, .035), 1); r.add(rays(ang, d, n, .42, .86, .0034 * k), 1); return r

def greave(k, hi, high=True):
    fd = k.field('shin'); q = (170, 140) if hi else (10, 13); a = 1.95
    def off(U, W): c = np.abs(W - .5) * 2; return .0055 + .004 * (1 - c ** 2) + .010 * bump(U, .10, .09) * (1 - c ** 2)
    def emb(U, W):
        x = (W - .5) * 2; r = Relief(U)
        if not hi: r.add(.005 * bump(x, 0, .22) * sstep(.16, .3, U)); return r
        r.add(.0062 * np.maximum(0, 1 - np.abs(x) / .30) * sstep(.19, .32, U) * sstep(1.0, .85, U)); r.add(border(U, W, .035, .055, .0036), 1); r.add(.003 * bump(U, .215, .011), 1); r.add(.0018 * bump(U, .245, .006), 1)
        d = np.hypot((U - .105) / .088, x / .50); sun(r, d, np.arctan2(x / .5, -(U - .105) / .088), 8, .9)
        for sg in (-1, 1):  # a vine up both sides
            r.add(.0022 * bump(x, .58 * sg + .11 * np.sin(U * 26 + .6) * sg, .032) * sstep(.28, .34, U) * sstep(.95, .88, U), 1)
            for j in range(7): cu, cx = .34 + j * .083, .58 * sg - .05 * sg * (1 if j % 2 else -1); r.top(dome(np.hypot((U - cu) / .020, (x - cx) / .085), .0030), 1)
        return r
    return shell(fd, -.10 if high else .17, .90, -a, a, *q, off, emb, smooth=2.0)
def wraps(k, hi, seg='shin', t0=.10, t1=.93, turns=11):
    q = (170, 96) if hi else (9, 14)
    def emb(U, W): r = Relief(U); s_ = np.abs(np.sin((U * turns + W) * np.pi)); return r.add(.0034 * s_ ** .55 - .001 + .0007 * np.sin((U * turns + W) * TAU * 3.5) * s_ if hi else .0028 + 0 * U)
    return shell(k.field(seg), t0, t1, 0, TAU, *q, .0035, emb, smooth=1.0)
def bracer(k, hi, t0=.40, t1=.93):
    def emb(U, W):
        r = Relief(U)
        if hi: x = (W * 10) % 1; r.add(border(U, W, .09, .02, .003, False), 1); r.add(.0018 * bump(U, .24, .018) + .0018 * bump(U, .76, .018)); r.add(studs(U, x, [(.5, .5)], .085, .19, .0036), 1); r.add(-.0012 * bump(np.abs(x - .5), .5, .03))
        return r
    return shell(k.field('fore'), t0, t1, 0, TAU, *((100, 180) if hi else (6, 13)), .005, emb, smooth=1.5)
def armilla(k, hi): return shell(k.field('upper'), .55, .69, 0, TAU, 40 if hi else 3, 180 if hi else 14, .005, lambda U, W: Relief(U).add(dome((U - .5) * 1.9, .0065) + (.0016 * np.sin(W * TAU * 26 + U * 9) * sstep(.05, .2, U) * sstep(.95, .8, U) if hi else 0)), smooth=1.0)
def lames(fd, t0, t1, n, hi, off=.006, flare=.0085, cols=13):  # overlapping plates, each one tucked under the one above, riveted, with a bright lip
    out = []; h = (t1 - t0) / n
    for i in range(n):
        def e(U, W):
            r = Relief(U)
            if hi: x = (W * 7 + .5) % 1; r.add(.0026 * sstep(.84, .93, U) * sstep(1.0, .97, U), 1); r.add(studs(U, x, [(.66, .5)], .12, .05, .003), 1); r.add(-.0008 * bump(U, .80, .02)); r.add(.0007 * np.sin(W * TAU * 7) * sstep(.2, .5, U))
            return r
        a = t0 + h * i; out.append(shell(fd, a, a + h * 1.22, 0, TAU, 26 if hi else 2, 130 if hi else cols, lambda U, W: off + flare * U ** 1.4, e, smooth=2.0))
    return out
def manica(k, hi): return join(lames(k.field('upper'), .34, 1.0, 5, hi)), join(lames(k.field('fore'), .10, .92, 6, hi, .0055, .007))
def polar(c, X, Y, N, R, hi, prof, emb, q=((90, 180), (6, 16)), back=.012, uvk=1.):
    """A round plate: centre c, in-plane axes X, Y, facing N; prof(d, ang) = dome height, emb(r, d, ang) adds relief."""
    nt, na = q[0] if hi else q[1]; D, W = np.meshgrid(np.linspace(0, 1, nt), np.linspace(0, 1, na + 1), indexing='ij'); a = W * TAU; r = Relief(D)
    if hi: emb(r, D, a)
    z = prof(D, a) + r.e; P = c + (np.sin(a) * D * R)[..., None] * X + (np.cos(a) * D * R)[..., None] * Y + z[..., None] * N; P = np.concatenate([P, P[-1:] - N * back]); uv = np.stack([np.sin(a) * D * R, np.cos(a) * D * R], -1); uv = np.concatenate([uv, uv[-1:] * (1 + back / R * .7)]); H = heights(r); H = np.concatenate([H, H[-1:]])
    m = Mesh(P, grid_faces(nt + 1, na + 1, False), uv, H); return m.flip() if np.cross(X, Y) @ N > 0 else m
def pauldron(k, hi):
    J = k.J('shR'); ax = nrm([-.86, .50, 0]); Fv = np.array([0, 0, 1.]); Sv = np.cross(ax, Fv); c = J + [.004, -.012, 0]; nt, na = (120, 220) if hi else (7, 18); th1 = 1.22; U, W = np.meshgrid(np.linspace(0, 1, nt), np.linspace(0, 1, na + 1), indexing='ij'); th, ph = U * th1 + 1e-4, W * TAU
    D = np.cos(th)[..., None] * ax + np.sin(th)[..., None] * (np.cos(ph)[..., None] * Fv + np.sin(ph)[..., None] * Sv); r = np.array([[k.skin.cast(c, d, .3) for d in q] for q in D[:, :-1]]); r = np.where(np.isnan(r), np.nanmedian(r), r); s = 6 if hi else .8; raw = np.minimum(r, np.median(r) * 1.45); r = w.gaussian_filter(raw, (s, s), mode=('nearest', 'wrap')); r = w.gaussian_filter(np.maximum(r, raw + .001), (s / 3, s / 3), mode=('nearest', 'wrap')); r = np.concatenate([r, r[:, :1]], 1); r = np.maximum(r, np.median(r) * .82); base = r + .009 + .011 * U ** 3; q = Relief(U)
    if hi:
        q.add(.0042 * sstep(.925, .955, U), 1); q.add(.0026 * bump(U, .86, .012), 1); q.add(dome(U / .20, .0065), 1); q.add(.003 * bump(U, .25, .014), 1); q.add(rays(ph, U, 12, .30, .84, .0042), 0); q.tint(np.clip(np.cos(ph * 12) * 3 - 1.6, 0, 1) * sstep(.30, .36, U) * sstep(.74, .55, U)); q.add(studs(U, (W * 18) % 1, [(.895, .5)], .018, .17, .0026), 1)
    else: q.add(dome(U / .22, .004))
    P = c + D * (base + q.e)[..., None]; P = np.concatenate([P, c + D[-1:] * (r[-1:] + .001)[..., None]]); R = .125; uv = np.stack([U * th1 * R * np.cos(ph), U * th1 * R * np.sin(ph)], -1); uv = np.concatenate([uv, uv[-1:] * 1.05]); H = heights(q); return Mesh(P, grid_faces(nt + 1, na + 1, False), uv, np.concatenate([H, H[-1:]]))
def belt(k, hi):
    fd = k.field('torso')
    def e(U, W):
        r = Relief(U)
        if hi: x = (W * 18 + .5) % 1; pl = sstep(.09, .13, x) * sstep(.91, .87, x) * sstep(.17, .21, U) * sstep(.83, .79, U); r.add(border(U, W, .11, .01, .0042, False), 1); r.add(.0032 * pl, 1); r.add(studs(U, x, [(.5, .5)], .17, .21, .0045), 1); r.add(.0014 * bump(np.hypot((U - .5) / .27, (x - .5) / .34), 1, .10), 1)
        return r
    band = shell(fd, Ty(.985), Ty(1.082), 0, TAU, 70 if hi else 4, 700 if hi else 30, .0135, e, smooth=3.0); rf = float(fd.rad(Ty(1.034), 0., 3.0)) + .0165
    return band, polar(np.array([0, 1.034, rf]), np.array([1., 0, 0]), np.array([0, 1., 0]), np.array([0, 0, 1.]), .060, hi, lambda d, a: .009 * (1 - d ** 2), lambda r, d, a: sun(r.add(.0032 * sstep(.88, .93, d)), d, a, 8, 1.), ((90, 160), (4, 16)), .014)
def waist(k):  # radii of the skirt: top, hip, hem
    fd = k.field('torso'); return lambda A: (fd.rad(Ty(1.0) + 0 * A, A, 3.0) + .004, np.maximum(fd.rad(.02 + 0 * A, A, 3.0), fd.rad(Ty(1.0) + 0 * A, A, 3.0) + .004) + .010)
def skirt_r(k, A, U): r0, hip = waist(k)(A); return r0 + (hip - r0) * sstep(0, .45, U) + .050 * U ** 1.5
def cloth(k, hi):
    nt, na = (110, 520) if hi else (6, 32); U, W = np.meshgrid(np.linspace(0, 1, nt), np.linspace(0, 1, na + 1), indexing='ij'); A = W * TAU; r = skirt_r(k, A, U); q = Relief(U)
    if hi: q.add(.0105 * (.5 + .5 * np.cos(A * 22 + .5 * np.sin(A * 3))) * sstep(.05, .6, U) - .004); q.add(.0012 * np.sin(A * 61 + 5 * U) * sstep(.2, .8, U)); q.tint(sstep(.885, .90, U) * sstep(.965, .95, U)); q.tint(bump(U, .855, .010))
    P = np.stack([np.sin(A) * (r + q.e), 1.0 - .30 * U + (.012 * np.sin(A * 5 + 1) * U if hi else 0), np.cos(A) * (r + q.e)], -1); return Mesh(P, grid_faces(nt, na + 1, False), np.stack([A * .19, -U * .30], -1), heights(q, -.006, .010))
STRIPS = [i for i in range(18) if abs((i + .5) / 18 * TAU - (0 if i < 9 else TAU)) > .46]
def strip(k, hi, i):
    a = (i + .5) / 18 * TAU; nr, nc = (90, 26) if hi else (4, 2); u, x = np.meshgrid(np.linspace(0, 1, nr), np.linspace(-1, 1, nc), indexing='ij'); L, wd = .235, .031; ra = skirt_r(k, a + 0 * u, u * L / .30) + .024 + .006 * u; r = Relief(u)
    if hi: r.add(.0022 * (1 - np.abs(x) ** 8) - .0010 * bump(np.abs(x), .80, .05)); r.add(studs(u, x, [(.20, 0), (.38, 0), (.56, 0), (.71, 0)], .034, .27, .0036), 1); r.add(.0034 * sstep(.795, .81, u), 1); r.add(.0026 * dome(np.hypot((u - .90) / .06, x / .46), 1) * sstep(.8, .82, u), 1); r.tint(sstep(.80, .81, u))
    cut = 1 - .10 * sstep(.9, 1, u) * np.abs(x) ** 2; d, t = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)]); return Mesh(d * (ra + r.e)[..., None] + t * (x * wd * (1 + .12 * u))[..., None] + np.array([0, 1., 0]) * (1.005 - u * L * cut)[..., None], grid_faces(nr, nc, False), np.stack([x * wd, -u * L], -1), heights(r))
def flap(k, hi, back=False):
    nr, nc = (130, 60) if hi else (7, 5); u, x = np.meshgrid(np.linspace(0, 1, nr), np.linspace(-1, 1, nc), indexing='ij'); r0 = float(k.field('torso').rad(.18, 0., 3.0)); L = .38; wd = .078; r = Relief(u)
    if hi:
        r.add(.0055 * np.sin(x * 5.5 + .8) * sstep(.05, .5, u) + .0035 * np.sin(x * 11 + 2 * u) * sstep(.2, .9, u)); r.tint(np.maximum(sstep(.86, .87, u) * sstep(.955, .945, u), sstep(.86, .885, np.abs(x)) * sstep(.955, .93, np.abs(x)) * (u < .95))); d = np.hypot((u - .58) * L / .040, x * wd / .040); an = np.arctan2(x * wd, (u - .58) * L); r.tint((d < .40) * 1.); r.tint((np.abs(d - .56) < .06) * 1.); r.tint((np.cos(an * 8) > .15 + .85 * np.clip((d - .66) / .55, 0, 1)) * (d > .66) * (d < 1.2) * 1.)
    z = r0 + .012 + .088 * sstep(0, .42, u) - .012 * u ** 2; P = np.stack([x * wd * (1 + .16 * u), 1.0 - u * L - .012 * (1 - np.abs(x)) * sstep(.8, 1, u), z + r.e - .010 * x ** 2], -1); return Mesh(P, grid_faces(nr, nc, False), np.stack([x * wd, -u * L], -1), heights(r, -.010, .010)).flip()
def harness(k, hi):
    """Leather straps over the shoulders and round the ribs, a big embossed disc on the breastbone and a smaller one between the shoulder blades. Straps: right half only."""
    from scipy.interpolate import CubicSpline as CS
    fd = k.field('torso'); cy = 1.275; th = .0060; sg = -1; wd = .024; n = 150 if hi else 22; m = 13 if hi else 3; X = np.linspace(-1, 1, m); parts = []
    def ribbon(rows, q):  # rows: n x (m + 2) x 3
        r = Relief(rows[..., 0]); x = np.broadcast_to(np.r_[-1, X, 1], (n, m + 2))
        if hi: r.e = r.e + .004 * sstep(.70, .74, np.abs(x)) * sstep(.90, .86, np.abs(x)); r.tint(studs((q[:, None] / .045 + 0 * x) % 1, x, [(.5, 0)], .11, .20, 1.))
        return Mesh(rows, grid_faces(n, m + 2, False), np.stack([np.broadcast_to(np.r_[-1.15, X, 1.15] * wd, (n, m + 2)), np.broadcast_to(q[:, None], (n, m + 2))], -1), heights(r, -.004, .008))
    def bulge(q): return (.0015 * (1 - X ** 4) + studs((q / .045) % 1 + 0 * X, X, [(.5, 0)], .11, .20, .0028) if hi else 0 * X)
    p = np.array([(.030, cy + .03, .15), (.075, 1.375, .125), (.118, 1.452, .06), (.128, 1.478, .0), (.112, 1.452, -.07), (.070, 1.385, -.125), (.020, 1.31, -.15)]) * [sg, 1, 1]; o = np.array([sg * .075, 1.31, 0]); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; c = CS(t, p); q = np.linspace(0, t[-1], n); pp, d = c(q), nrm(c(q, 1)); rr, dd = np.zeros((n, m + 2)), np.zeros((n, m + 2, 3))
    for i in range(n):
        side = nrm(np.cross(d[i], nrm(pp[i] - o)))
        for j, x in enumerate(np.r_[-1.02, X, 1.02]): v = nrm(pp[i] + side * x * wd - o); rr[i, j] = k.skin.cast(o, v, .4); dd[i, j] = v
    rr = np.where(np.isnan(rr), np.nanmean(rr), rr); rr = np.maximum(rr, w.gaussian_filter(rr, (n * .025, .4), mode='nearest')); lift = np.stack([np.r_[0, th + bulge(a), 0] for a in q]); parts.append(ribbon(o + dd * (rr + lift)[..., None], q).flip())
    p = np.array([(sg * .07, cy - .02), (sg * .55, 1.20), (sg * 1.05, 1.13), (sg * 1.55, 1.10), (sg * 2.1, 1.13), (sg * 2.6, 1.20), (sg * 3.07, 1.27)]); t = np.r_[0, np.cumsum(np.hypot(np.diff(p[:, 0]) * .17, np.diff(p[:, 1])))]; c = CS(t, p); q = np.linspace(0, t[-1], n); pp, d = c(q), c(q, 1); nn = np.stack([-d[:, 1], d[:, 0] * .17], 1); nn /= np.linalg.norm(nn, axis=1, keepdims=True); XX = np.r_[-1, X, 1]; a = pp[:, None, 0] + nn[:, None, 0] * XX * wd / .17; y = pp[:, None, 1] + nn[:, None, 1] * XX * wd; rr = np.maximum(fd.rad(Ty(y), a, 1.2), fd.rad(Ty(y), a)) + np.stack([np.r_[0, th + bulge(b), 0] for b in q]); parts.append(ribbon(fd.pos(Ty(y), a, rr), q))
    def disc(front, R, n_):
        yc = cy if front else 1.285; aa = np.linspace(-.38, .38, 5); r0 = float(np.max(fd.rad(Ty(np.full(5, yc)), (0. if front else np.pi) + aa, 2.0) * np.cos(aa))) + (.016 if front else .011); sz = 1. if front else -1.
        def emb(r, d, a): r.add(.0036 * sstep(.90, .94, d), 1); r.add(.0022 * bump(d, .82, .016), 1); r.top(studs(d, (a / TAU * 16) % 1, [(.90, .5)], .03, .22, .004), 1); r.add(rays(a, d, n_, .40, .78, .0048)); r.tint(np.clip(np.cos(a * n_) * 3 - .9, 0, 1) * sstep(.40, .46, d) * sstep(.74, .6, d)); r.add(dome(d / .30, .0065), 1); r.add(.0022 * bump(d, .345, .016), 1)
        return polar(np.array([0, yc, sz * r0]), np.array([sz, 0, 0]), np.array([0, 1., 0]), np.array([0, 0, sz]), R, hi, lambda d, a: .013 * (1 - d ** 2), emb, ((110, 200), (5, 24)), .020)
    return join(parts), disc(True, .080, 9), disc(False, .062, 7)
def sandal(k, hi):
    J, R = k.J('ftR'), k.B('ftR'); X, Z = R[:, 0], R[:, 2]; fv = k.v[np.argmax(k.fig['W'], 1) == k.GI['ftR']]; q = (fv - J) @ np.stack([X, [0, 1, 0], Z], 1); z0, z1 = q[:, 2].min() - .008, q[:, 2].max() + .012; n = 60 if hi else 9; zs = np.linspace(z0, z1, n); L, Rr = [], []
    for z in zs: m = q[(np.abs(q[:, 2] - z) < .012) & (q[:, 1] < -.035)]; L.append(m[:, 0].min() - .005 if len(m) > 2 else np.nan); Rr.append(m[:, 0].max() + .005 if len(m) > 2 else np.nan)
    def fill(a): a = np.array(a); i = np.arange(n); g = ~np.isnan(a); a = np.interp(i, i[g], a[g]); return w.gaussian_filter1d(a, n * .035, mode='nearest')
    L, Rr = fill(L), fill(Rr); c = (L + Rr) / 2; hw = (Rr - L) / 2; e = np.sqrt(np.clip(1 - (np.abs((zs - (z0 + z1) / 2) / ((z1 - z0) / 2))) ** 5, .02, 1)); L, Rr = c - hw * e, c + hw * e; top, bot = -J[1] + .004, -J[1] - .012; ring = np.concatenate([np.stack([L, zs], 1), np.stack([Rr, zs], 1)[::-1]]); N = len(ring); V = [np.stack([ring[:, 0], np.full(N, y), ring[:, 1]], 1) for y in (top, bot)]; P = np.concatenate(V + [np.stack([c, np.full(n, bot), zs], 1)]); F = [(i, (i + 1) % N, N + (i + 1) % N, N + i) for i in range(N)]; b = 2 * N
    for i in range(n - 1): F += [(N + i, N + i + 1, b + i + 1, b + i), (b + i, b + i + 1, N + N - 2 - i, N + N - 1 - i)]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]; uv = np.concatenate([np.stack([s, np.zeros(N)], 1), np.stack([s, np.full(N, -.016)], 1), np.stack([np.interp(np.arange(n), np.arange(N), s), np.full(n, -.05)], 1)]); sole = Mesh(J + P @ np.stack([X, [0, 1, 0], Z]), F, uv); st = []
    for zc, tilt, wd in ((.050, .25, .011), (.088, .05, .011), (.128, -.12, .012)):
        na, nw = (90, 9) if hi else (9, 2); a = np.linspace(-1.75, 1.75, na); X2 = np.linspace(-1, 1, nw); pts = np.zeros((na, nw, 3))
        for i, aa in enumerate(a):
            for j2, x in enumerate(X2): o = J + Z * (zc + x * wd + tilt * .03 * np.cos(aa)) + np.array([0, -.052, 0]) + X * float(np.interp(zc, zs, c)); d = X * np.sin(aa) + np.array([0, 1., 0]) * np.cos(aa); r = k.skin.cast(o, d, .15); pts[i, j2] = o + d * ((r if r == r else .04) + .0042 + (.0015 * (1 - x ** 4) if hi else 0))
        pts = w.gaussian_filter1d(pts, na * .02 + .01, axis=0, mode='nearest'); st.append(Mesh(pts, grid_faces(na, nw, False), np.stack(np.broadcast_arrays(X2[None] * wd, a[:, None] * .05), -1)))
    st.append(shell(k.field('shin'), .93, .98, 0, TAU, 12 if hi else 2, 110 if hi else 11, .005, lambda U, W: Relief(U).add(dome((U - .5) * 2, .0018) if hi else 0 * U), smooth=1.0)); return sole, join(st)
# ---- pieces cut out of the body surface itself (muscle cuirass, hair, beard): clip a triangle mesh by a scalar field, push it out along smooth normals
def tris(f): return np.array([(q[0], q[i], q[i + 1]) for q in f for i in range(1, len(q) - 1)])
def clip(v, t, g, extra):  # keep g > 0; extra: per-corner attributes (tris x 3 x k) or per-vertex ones, interpolated along the cut
    v = [np.asarray(p, float) for p in v]; ex = [[np.asarray(e, float) for e in E] for E in extra]; g = [float(x) for x in g]; cut, out = {}, []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cut: a, b = k; x = g[a] / (g[a] - g[b]); cut[k] = len(v); v.append(v[a] * (1 - x) + v[b] * x); [E.append(E[a] * (1 - x) + E[b] * x) for E in ex]; g.append(0.)
        return cut[k]
    for tri in t:
        s_ = [g[i] > 0 for i in tri]; n = sum(s_)
        if n == 3: out.append(tuple(tri))
        elif n:
            poly = []
            for i in range(3):
                if s_[i]: poly.append(tri[i])
                if s_[i] != s_[(i + 1) % 3]: poly.append(mid(tri[i], tri[(i + 1) % 3]))
            out += [(poly[0], poly[i], poly[i + 1]) for i in range(1, len(poly) - 1)]
    out = np.array(out); used = np.unique(out); m = -np.ones(len(v), int); m[used] = np.arange(len(used)); return np.array(v)[used], m[out], [np.array(E)[used] for E in ex], np.array(g)[used]
def adj(t, n): import scipy.sparse as sp; i = np.concatenate([t[:, 0], t[:, 1], t[:, 2]]); j = np.concatenate([t[:, 1], t[:, 2], t[:, 0]]); A = sp.coo_matrix((np.ones(len(i)), (i, j)), (n, n)).tocsr(); return ((A + A.T) > 0).astype(float)
def smooth_attr(a, t, it):
    A = adj(t, len(a)); D = np.asarray(A.sum(1)).ravel(); a = np.asarray(a, float)
    for _ in range(it): q = A @ a; a = .5 * a + .5 * q / (D[:, None] if a.ndim > 1 else D)
    return a
