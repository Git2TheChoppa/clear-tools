# The strongbox itself: item `base` (planks, plinth, rim, straps, corners, rings, lining) and item `lid` (barrel vault, bands, medallion, padded inside).
# Metres, +Y up, front to +Z, modelled closed and in place. Every part is a function fn(hi) -> Shape (see ../kit/parts.py); the right half (x < 0) is drawn, copies share its texture.
import numpy as np
from common import *
import paint as Pt
Z3 = np.array([0, 0, 1.])
JOIN = .385                                  # height of the join between base and lid
RIM, LRIM = Box(.424, .246, .013), Box(.430, .250, .013)  # outside of the bronze bands: base, lid
HINGE = (.3862, -.2560)                      # y, z of the hinge axis
SLOPE, YW = .090, .118                       # the walls lean outwards
WALL = Box(.385, .214, .003); lean = lambda y: SLOPE * (np.asarray(y) - YW)
XS, HS = .222, .0365                         # middle and half width of the straps
Y0, Y1 = .117, .343                          # the planks of the walls, hidden behind plinth and rim at both ends
YP = np.linspace(Y0, Y1, 4)
VZ, VY, VB = .2370, .1940, .4185             # the vault: half depth, height, where it springs
th_ = np.linspace(0, np.pi / 2, 2001); _s = np.r_[0, np.cumsum(np.hypot(np.diff(VZ * np.cos(th_)), np.diff(VY * np.sin(th_))))]; ARC = _s[-1]
def vault(s, off=0.):  # point (z, y) and outward normal of the vault, s = metres along it from the front spring line to the crest
    s, off = np.broadcast_arrays(np.asarray(s, float), np.asarray(off, float)); t = np.interp(s, _s, th_); n = nrm(np.stack([np.cos(t) / VZ, np.sin(t) / VY], -1)); return np.stack([VZ * np.cos(t), VB + VY * np.sin(t)], -1) + n * off[..., None], n
def vault_s(z, y): return np.interp(np.arctan2((np.asarray(y) - VB) / VY, np.maximum(np.abs(z), 1e-9) / VZ), th_, _s)
NPL = 4; SP = np.linspace(0, ARC, NPL + 1)
FRONT = Pt.Boards(3, YP, {0: [(.152, .006, .0060)], 1: [(-.146, -.010, .0070)]}); SIDE = Pt.Boards(8, YP); PANEL = Pt.Boards(5, YP); VAULT = Pt.Boards(12, SP, {1: [(-.120, .008, .0068)], 2: [(.13, -.010, .0060)]}); VSIDE = Pt.Boards(14, SP); LUN = Pt.Boards(17, np.linspace(VB - .01, VB + VY + .01, 4)); PLIN = Pt.Boards(21, [-.2, .2])

# ---------------------------------------------------------------- wood
JUT = (.0012, -.0008, .0010, -.0006)  # no two planks lie quite level
def section(y, gap=.0085, bev=.0048, r=.0026, flat=0.):  # section line over planks between the heights y: out, up. flat: how far the edge of a stave stands off the round
    q = [(-gap, y[0])]
    for k, (a, b) in enumerate(zip(y[:-1], y[1:])): q += [(JUT[k % 4] + flat, a + bev, r), (JUT[k % 4] + flat, b - bev, r), (-gap, b)]
    return Prof(q, 7)
def scars(r, x, y, seed, n, box):  # nicks and dents: short strokes, most of them slanting across the grain
    g = np.random.default_rng(seed)
    for _ in range(n): cx, cy, a, l, w, d = g.uniform(*box[:2]), g.uniform(*box[2:]), g.normal(0, .5), g.uniform(.006, .026), g.uniform(.0007, .0016), g.uniform(.0004, .0011); u, v = (x - cx) * np.cos(a) + (y - cy) * np.sin(a), -(x - cx) * np.sin(a) + (y - cy) * np.cos(a); r.add(-d * np.exp(-(v / w) ** 2) * np.clip(1 - (u / l) ** 2, 0, 1))
def torn(r, g, x, places):  # splinters torn out of the edges of planks: long, along the grain, running out to a point at both ends. places: (plank, side, x, half length, how far into the plank)
    e, up = g['e'], g['v'] > 0
    for k, side, c, l, w in places: u = (x - c) / l; u = np.where(u < 0, u / .62, u); q = w * np.clip(1 - np.abs(u) ** 1.25, 0, 1) * (1 + .22 * Pt._N[1](x / .0065 + c * 77, k + .5)); m = (g['k'] == k) & (up == (side > 0)); t = np.clip(1 - e / np.maximum(q, 1e-5), 0, 1); r.add(-.0036 * t ** .8 * m); r.add(-.00035 * np.abs(np.sin(e / .00062 + 3 * u)) * (t > 0) * m)
def timber(r, B, x, y, seed, places=()):  # relief of planks: grain, edges rubbed round by hands
    g = B(x, y); e, k = g['e'], g['k']; n = Pt._N[k.flat[0] % 4]; r.add(Pt.grain(g)); wob = Pt._N[1](x / .034 + k * 9.1 + seed, np.sign(g['v']) * 2 + k); w = .0058 + .0034 * np.clip(wob, -1, 1.6); r.add(-.0014 * sstep(w, .0015, e) * sstep(0, .0020, e)); torn(r, g, x, places); r.add(.00045 * Pt._N[3](x / .075 + seed, y / .030)); return g
def wood_paint(B, at, stain=None):
    def fn(D, mat): x, y = at(D['pos']); g = B(x, y); return Pt.oak(g, D, stain(D['pos']) if stain else 0.)
    return fn
def near(v, *c): return np.max([sstep(.026, .004, np.abs(np.abs(v) - a) - b) for a, b in c], 0)  # dirt that gathers beside metal: c = (middle, half width) of the fittings
def wall_panel(x0, x1, B, seed, front=True, scar=4, places=()):  # the game mesh is one plain board: the gaps lie in the texture, where they stay dark. Real grooves have edges that look into the sky and shine
    pr = section(YP)
    def fn(hi):
        if hi: s, x = axis(hi, 330, pr.key), axis(hi, int((x1 - x0) / .0010), 2, x0, x1); S, X = mesh2(s, x); q = pr(s); y = np.broadcast_to(q[:, 1:], S.shape); d = q[:, :1]
        else: S, X = mesh2(np.array([0, pr.len]), np.array([x0, x1])); y, d = np.where(S > 0, Y1, Y0), 0.
        w = (WALL.Z if front else WALL.X) + lean(y) + d; P = np.stack([X, y, w] if front else [-w, y, X], -1); r = Relief(S)
        if hi: timber(r, B, X, y, seed, places); scars(r, X, y, seed, scar, (x0, x1, Y0 + .01, Y1 - .01))
        return sheet(P, r, np.stack([X, y - Y0], -1), np.array([0, .2, 0]) * [0, 1, 0] + (P * [1, 0, 0] if front else P * [0, 0, 1]), ishi=hi)
    return fn
C2 = Rot((0, 1, 0), np.pi)
def back_floor(hi): x, z = .400, .230; return Shape([[-x, .076, -z], [x, .076, -z], [x, .076, z], [-x, .076, z]], [[0, 1, 2, 3]], np.zeros((4, 2)))
PBOX = Box(.418, .247, .012); PMID = (PBOX.l1 + PBOX.l2) / 2; PN = round(PMID / .0245)  # a whole number of tongues up to the corner
def e_plinth(r, s, l, P):  # a bronze bead over a row of carved tongues
    b = sstep(.0125, .0115, np.abs(s - .0175)); r.tint(b); q, _ = rep(l, PMID / PN * 2 / 3); r.add(.0014 * dome(np.hypot(q / .0062, (s - .0170) / .0068)) * b, 0); g = PLIN(l, s - .055); r.add(Pt.grain(g) * .7 * (1 - b)); a, _ = rep(l, PMID / PN); v = np.maximum(np.maximum(.0480 - s, 0), np.maximum(s - .0725, 0))
    d = np.hypot(a, v) / .0112; r.add((.0040 * dome(d) - .0016 * sstep(.96, 1.10, d)) * sstep(.0365, .0385, s) * sstep(.0870, .0850, s)); r.add(-.0007 * line(d - .70, .07) * (d < 1)); r.add(-.0022 * sstep(.7, 1.5, Pt._N[2](l / .030, 7.7)) * line(s - .0930, .0040))
PSIDE = PMID - round((PBOX.L - PMID) / (PMID / PN)) * PMID / PN  # so does the side end between two tongues
PLINTH = Prof([(-.034, .1300), (-.0215, .1290, .003), (-.0150, .1215, .004), (-.0215, .1145, .003), (-.0190, .1085, .002), (-.0030, .0995, .012), (.0010, .0955, .002), (.0010, .0745, .0035), (-.0300, .0720)])

# ---------------------------------------------------------------- bronze bands round base and lid
KX = .1300  # half width of the lock case, see below: the ornament keeps away from it
def leaf_row(x, y, H, seed=0):  # laurel along a stem: pairs of pointed leaves, one pair every 1.05 H; height 0..1
    p = 1.05 * H; k = Ink(); [k.leaf(-.44 * p, sg * .02 * H, sg * .52, 1.08 * p, .150 * H, 1., .45, sg * -.30) for sg in (1, -1)]; q, _ = rep(x, p); h = np.zeros_like(q)
    for o in (-1, 0, 1): h = np.maximum(h, k.at(q + o * p, y)[0])
    return np.maximum(h, .62 * dome(np.abs(y) / (.045 * H)))
def rosette(x, y, R):  # a flower of eight petals, radius R; height 0..1
    d, a = np.hypot(x, y) / R, np.arctan2(y, x); pet = np.abs(((a / TAU * 8) % 1) - .5) * 2; w = np.sin(np.pi * np.clip((d - .22) / .78, 0, 1)) ** .6; return np.maximum(np.sqrt(np.clip(1 - (pet / np.maximum(w, .02)) ** 2, 0, 1)) * (d > .22) * (d < 1) * (.75 + .25 * d), 1.15 * dome(d / .24))
PALM = Ink()  # half a palmette: its middle leaf stands on the edge of the corner, the others fan out to both sides. Drawn 1 high
for a_, l_, w_ in ((0, .86, .105), (.52, .80, .098), (1.02, .68, .088), (1.52, .50, .072)): PALM.leaf(.055 * np.sin(a_), .10 + .055 * np.cos(a_), np.pi / 2 - a_, l_, w_, 1., .62, -.16 * (a_ > 0))
PALM.dot(0, .085, .105, 1.)
def band_relief(r, l, v, H, box, wave, P):  # v = metres from the lower edge of a band H high, l = along the box
    lc = (box.l1 + box.l2) / 2; m = (H / 2 - np.abs(v - H / 2)); r.add(.0018 * line(m - .0048, .0021)); r.add(-.0012 * line(m - .0088, .0011)); sq = sstep(.0250, .0240, np.abs(l - XS)); cq = sstep(.0275, .0265, np.abs(l - lc)); free = (1 - sq) * (1 - cq) * sstep(.0080, .0095, m) * sstep(XS + .0245, XS + .0255, l)
    h = wave_band(l - .0070, v - H / 2, H * .56) if wave else leaf_row(l, v - H / 2, H * .60); r.add(.0024 * h * free); r.tint(sstep(.10, .30, h) * free); r.add(-.0007 * (1 - np.clip(h * 3, 0, 1)) * free)
    d = np.hypot(l - (KX + XS - .0250) / 2, v - H / 2); r.add(dome(d / .0058, .0040)); r.tint(sstep(.0060, .0054, d)); r.add(.0012 * line(d - .0088, .0011))  # beside the lock case the field stays calm: one rivet
    f = sstep(.0066, .0076, m) * sq; r.add(.0016 * sstep(.0245, .0225, np.abs(l - XS)) * sstep(.0030, .0050, m)); h = rosette(l - XS, v - H / 2, H * .36); r.add(.0030 * h * f); r.tint(sstep(.08, .25, h) * f)
    c = np.abs(l - lc); q = H - .0150; h = np.maximum(line(c - .0235, .0022), line(c - .0195, .0012) * .5); r.add(.0018 * h * sstep(.0040, .0060, m)); f = sstep(.0205, .0190, c) * sstep(.0060, .0075, m); h = PALM.at(c / q, (v - .0072) / q)[0]; r.add(.0032 * h * f); r.tint(sstep(.08, .25, h) * f); r.add(-.0008 * (1 - np.clip(h * 3, 0, 1)) * f); r.k = np.maximum(r.k, .45 * f * (1 - np.clip(h * 3, 0, 1)) * sstep(.0110, .0185, c) * sstep(.0150, .0085, m))
    for x_, y_, w_, d_ in ((.0035, .92, .0042, .0022), (-.0050, .30, .0034, .0016), (.0190, .97, .0030, .0016), (-.0150, .04, .0036, .0018)): r.add(-d_ * np.exp(-((l - lc - x_) / w_) ** 2 - ((v - y_ * H) / (w_ * .8)) ** 2))  # dents: a corner gets the knocks
    r.add(.00012 * wear(P, 5, .030))
BAND = Prof([(-.0220, .3345), (-.0015, .3350, .002), (0, .3380, .002), (0, .3822, .002), (-.0028, .3850, .002), (-.0330, .3850)])
def e_band(r, s, l, P): H = .0470; v = s - BAND.key[1]; on = sstep(-.001, .001, v) * sstep(H + .001, H - .001, v); q = Relief(s); band_relief(q, l, np.clip(v, 0, H), H, RIM, True, P); r.e, r.m = r.e + q.e * on, np.maximum(r.m, q.m * on); t = s - BAND.key[4]; f = t > 0; q, _ = rep(l, .0125); r.add((.0014 * line(t - .0050, .0014) + .0014 * line(t - .0225, .0014)) * f); r.add(.0026 * dome(np.hypot(q, t - .0138) / .0046) * f); r.tint((np.hypot(q, t - .0138) < .0050) * f * 1.)  # beads on the upper side
def rim_paint(D, mat): c, r, e = Pt.bronze()(D, mat); return c, np.where(D['pos'][:, 1] > .3835, np.maximum(r, .66), r), e  # the upper side mirrors the dark sky when the lid is open: matt enough to catch the low sun as well
LBAND = Prof([(-.0370, .3850), (-.0024, .3850, .002), (0, .3876, .002), (0, .4180, .002), (-.0030, .4215, .003), (-.0350, .4235)])
def e_lband(r, s, l, P): H = LBAND.key[4] - LBAND.key[1]; v = s - LBAND.key[1]; on = sstep(-.001, .001, v) * sstep(H + .001, H - .001, v); q = Relief(s); band_relief(q, l, np.clip(v, 0, H), H, LRIM, False, P); r.e, r.m = r.e + q.e * on, np.maximum(r.m, q.m * on); t = LBAND.key[1] - s; f = t > 0; q, _ = rep(l, .0125); r.add((.0014 * line(t - .0050, .0014) + .0014 * line(t - .0245, .0014)) * f); r.add(.0026 * dome(np.hypot(q, t - .0148) / .0046) * f); r.tint((np.hypot(q, t - .0148) < .0050) * f * 1.)  # the edge that is seen when the lid is open

# ---------------------------------------------------------------- straps, studs, corners
MOTIF = Ink().dot(0, 0, .0044)  # a small star of leaves between two studs
for a_, l_, w_ in ((0, .0205, .0050), (np.pi, .0205, .0050), (.98, .0160, .0040), (np.pi - .98, .0160, .0040), (np.pi + .98, .0160, .0040), (-.98, .0160, .0040)): MOTIF.leaf(.0050 * np.cos(a_), .0050 * np.sin(a_), a_, l_, w_, .95, .4)
MOTIF.dot(0, .0105, .0020, .8).dot(0, -.0105, .0020, .8)
def strap_relief(r, x, s, mids, holes, P):  # x across, s along, holes = places of the studs, mids = places of the ornament
    e = HS - np.abs(x); r.add(.0016 * line(e - .0042, .0020)); r.add(-.0012 * line(e - .0088, .0011)); free = sstep(.0090, .0105, e)
    for c in holes: d = np.hypot(x, s - c); free = free * sstep(.0245, .0265, d); r.add(.0014 * line(d - .0232, .0016))
    h = np.max([MOTIF.at(x, s - c)[0] for c in mids], 0); r.add(.0030 * h * free); r.tint(sstep(.10, .30, h) * free); r.add(-.0006 * (1 - np.clip(h * 3, 0, 1)) * free); r.add(.00016 * wear(P, 7, .030)); [r.add(dome(np.hypot(x, s - c) / .0170, .0070)) for c in holes]  # a flat stud under every real one: the back of the chest has only these
STUD_Y = (.1525, .2300, .3075); STUD_S = (.0480, .1240, .2000, .2760)
sc = lambda y: np.asarray(y) - Y0
TH = .0068
_SS = Prof([(-.0020, -HS - .0008), (TH, -HS + .0007, .0026), (TH, HS - .0007, .0026), (-.0020, HS + .0008)], 9)  # across a strap: height over the wood, place
def strap(hi):
    c, y = axis(hi, 96, _SS.key), axis(hi, 260, 2, Y0, Y1); C, Y = mesh2(c, y); q = _SS(c); x = np.broadcast_to(q[:, 1:], C.shape); P = np.stack([-XS + x, Y, WALL.Z + lean(Y) + q[:, :1]], -1); r = Relief(C)
    if hi: strap_relief(r, x, sc(Y), sc(np.array([.19125, .26875])), sc(STUD_Y), P)
    return sheet(P, r, np.stack([C, Y], -1), P * [0, 1, 0] + [-XS, 0, 0], ishi=hi)
FRONT_N, BACK_N = 13, 6  # points of an arch over a quarter of the vault: in front, where its outline is seen, and behind
def vstrap(hi, n=FRONT_N, x0=-XS):
    c, s = axis(hi, 96, _SS.key), axis(hi, 420, n, 0, ARC); C, S = mesh2(c, s); q = _SS(c); x = np.broadcast_to(q[:, 1:], C.shape); zy, n = vault(S, q[:, :1]); P = np.stack([x0 + x, zy[..., 1], zy[..., 0]], -1); r = Relief(C)
    if hi: strap_relief(r, x, S, (.0100, .0860, .1620, .2380, ARC), STUD_S, P)
    P[:, -1, 2] = 0; return sheet(P, r, np.stack([C, S], -1), np.stack([0 * C + x0, 0 * C + VB, 0 * C], -1), ishi=hi, snapz=True)
def bald(p):  # light for the flat studs that lie in the dark below the real ones
    y = np.where(p[:, 1] < JOIN, sc(p[:, 1]), vault_s(p[:, 2], p[:, 1])); return .92 * np.max([sstep(.0192, .0172, np.hypot(p[:, 0] + XS, y - c)) * (p[:, 1] < JOIN) for c in sc(STUD_Y)] + [sstep(.0192, .0172, np.hypot(p[:, 0] + XS, y - c)) * (p[:, 1] > JOIN) for c in STUD_S], 0)
def turn(prof, hi, sides=10, lt='pts', emb=None, n=(70, 130), smooth=True, a1=TAU):  # a turned part round +Y whose chart is a disc
    m = lathe(prof, hi, n=n, lo=(len(prof), sides), lt=lt, emb=emb, a0=0, a1=a1, smooth=smooth, uvr=1.); a, s = -m.uv[:, 0], -m.uv[:, 1] + prof[0][0]; m.uv = np.stack([s * np.sin(a), s * np.cos(a)], -1); return m
def stud(hi):
    def emb(r, t, a, R): r.add(.00025 * wear(np.stack([R * np.cos(a), R * np.sin(a), 0 * R], -1), 4, .016)); r.add(-.0010 * line(t - .80, .030))
    return turn([(.0001, .0150), (.0085, .0132), (.0150, .0078), (.0176, .0022), (.0196, .0016), (.0200, -.0010)], hi, 10, (0, .48, .98), emb)
def wall_at(x, y): return onto((x, y, WALL.Z + lean(y)), (0, -SLOPE, 1.))
def vault_at(x, s, back=False): zy, n = vault(s); return onto((x, zy[1], -zy[0] if back else zy[0]), (0, n[1], -n[0] if back else n[0]), (0, n[0], -n[1]) if not back else (0, n[0], n[1]))
def lift(M, h): return M @ T(0, h, 0)
DIAG = np.array([[0, 0, -1., -(WALL.X - WALL.Z)], [0, 1, 0, 0], [-1, 0, 0, -(WALL.X - WALL.Z)], [0, 0, 0, 1]])  # mirror in the upright plane through the corner
def corner_width(y): u = np.abs(2 * (y - Y0) / (Y1 - Y0) - 1); return .0365 + .0455 * sstep(.22, .98, u) - .0050 * np.exp(-((u - .30) / .12) ** 2)
def corner(hi):
    """One face of a corner fitting; the mirror image in the corner's own plane is the other one. l runs from the edge of the corner towards the middle of the wall."""
    c, th = .0110, .0062; a = c * np.pi / 4; q, y = axis(hi, 110, (0, 1, 2, 3), 0, 3), axis(hi, 300, Y0 + (Y1 - Y0) * np.array([0, .13, .28, .50, .72, .87, 1])); Q, Y = mesh2(q, y); w = corner_width(Y); ed = Prof([(0, 0), (.0054, 0, .0030), (.0060, -.0085)], 9); k = np.clip(Q - 2, 0, 1) * ed.len; l = np.where(Q <= 1, Q * a, np.where(Q <= 2, a + (Q - 1) * (w - .0054 - a), w - .0054 + ed(k)[..., 0])); dn = np.where(Q > 2, ed(k)[..., 1], 0)
    X, Z = WALL.X + lean(Y) + th, WALL.Z + lean(Y) + th; an = np.pi / 4 - np.clip(l, 0, a) / c; st = np.maximum(l - a, 0); P = np.stack([-(X - c + c * np.sin(an)) + st, Y, Z - c + c * np.cos(an) + dn], -1); r = Relief(Q)
    if hi:
        v = np.minimum(Y - Y0 - .012, Y1 - .008 - Y); e = w - l; r.add(.0016 * line(e - .0056, .0021)); r.add(-.0011 * line(e - .0098, .0011)); free = sstep(.0100, .0118, e); h = LEAF.at(l, v)[0]; r.add(.0032 * h * free); r.tint(sstep(.10, .30, h) * free); r.add(-.0007 * (1 - np.clip(h * 3, 0, 1)) * free); r.add(.00016 * wear(P, 9, .030))
        for x_, y_ in ((.0640, .0130),): d = np.hypot(l - x_, v - y_) / .0062; r.add(dome(d, .0044)); r.tint(sstep(1, .9, d))
    return sheet(P, r, np.stack([l, Y], -1), P * [0, 1, 0] + [-(WALL.X - .1), 0, WALL.Z - .1], ishi=hi)
LEAF = Ink()  # half an acanthus: the middle leaf stands on the edge of the corner, two more fan out, a bud climbs up the edge
LEAF.stroke([(0, -.004), (0, .030), (0, .058)], np.array([.0050, .0105, .0098, .0010]), 1., .45).stroke([(.006, -.004), (.021, .016), (.033, .042)], np.array([.0040, .0086, .0078, .0008]), .92, .45).stroke([(.010, -.006), (.034, .004), (.054, .018)], np.array([.0036, .0072, .0066, .0008]), .85, .45).stroke([(0, .060), (0, .120)], .0016, .7).leaf(.0010, .070, .95, .021, .0042, .9, .45, .2).leaf(.0010, .088, 1.05, .019, .0038, .9, .45, .2)

# ---------------------------------------------------------------- ring handles at the sides, keyhole plate, hinges
SY = .2580; side_at = lambda y, z, h=0.: lift(onto((-(WALL.X + lean(y)), y, z), (-1., -SLOPE, 0)), h)
def boss(hi):
    def emb(r, t, a, R): r.add(.0022 * np.clip(np.cos(a * 8), -.4, 1) * sstep(.30, .42, t) * sstep(.74, .62, t)); r.add(.0016 * line(t - .80, .022)); r.add(.00020 * wear(np.stack([R * np.cos(a), R * np.sin(a), 0 * R], -1), 3, .02))
    return turn([(.0001, .0135), (.0110, .0125), (.0200, .0100), (.0290, .0055), (.0330, .0045), (.0345, -.0020)], hi, 10, (0, .62, 1), emb, n=(90, 200)).moved(side_at(SY, 0))
def lug(hi): return sweep(lambda t: np.array([0, 0, lerp(-.0155, .0155, t)]), lambda t: .0088 + .0016 * np.exp(-((np.abs(t - .5) - .42) / .05) ** 2), hi, n=(60, 50), lo=(2, 5), up=(0, 1, 0), cap=(1, 1)).moved(T(*side_at(SY, 0, .0190)[:3, 3]))
RR, RT = .0440, .0074
def ring(R, rt, hi, n=(300, 60), lo=(15, 5), emb=None):  # a ring in the xy plane, a quarter turn of its tube per lo column
    a, b = axis(hi, n[0], lo[0], 0, TAU), axis(hi, n[1], lo[1], 0, TAU); A, B_ = mesh2(a, b); q = R - rt * np.cos(B_); P = np.stack([q * np.sin(A), q * np.cos(A), rt * np.sin(B_)], -1); r = Relief(A)
    if hi and emb: emb(r, A, B_, P)
    P[-1], P[:, -1] = P[0], P[:, 0]; return sheet(P, r, np.stack([A * R, B_ * rt], -1), np.stack([R * np.sin(A), R * np.cos(A), 0 * A], -1), ishi=hi)
def pull(hi):
    M = side_at(SY, 0, .0190); p = M[:3, 3]; dn = nrm(np.array([-.085, -1., 0])); F = np.eye(4); F[:3, 1], F[:3, 0], F[:3, 2] = -dn, Z3, np.cross(Z3, -dn); F[:3, 3] = p + dn * (RR - .0010)
    return ring(RR, RT, hi, emb=lambda r, a, b, P: (r.add(.0018 * line(np.abs(np.abs(a - np.pi) - .62), .055)), r.add(.0018 * line(np.abs(np.abs(a - np.pi) - .80), .055)), r.add(.00020 * wear(P, 6, .02)))).moved(F)
def knuckle(hi): return sweep(lambda t: np.array([-XS - .034 + .068 * t, HINGE[0] - .0012, HINGE[1] - .0010]), lambda t: .0088, hi, n=(90, 40), lo=(2, 4), up=(0, 1, 0), cap=(1, 1), emb=lambda r, t, a, s: r.add(-.0014 * (line(t - .333, .012) + line(t - .667, .012))))
KTOP, KLOW, KZ = .4205, .2600, .2552       # the lock case: a plate of blackened iron behind the lion, in two halves that meet in the join: its upper and lower end, its face
CASE = [Prof([(KX * np.sin(t), JOIN - (JOIN - KLOW) * np.cos(t)) for t in np.linspace(np.pi / 2, 0, 9)]), Prof([(KX, JOIN), (KX, KTOP, .0070), (0, KTOP)])]  # half outlines, from the join to the middle: on the base, on the lid
KEYHOLE = (0, JOIN - .0420)
def case(up):
    O, d1 = CASE[up], .0085 if up else .0300; b = .0026; c0 = np.array([0, JOIN]); step = 1 if up else -1
    def out_(t): e = .0004; u = nrm(O(np.minimum(t + e, O.len)) - O(np.maximum(t - e, 0))); n = np.stack([u[..., 1], -u[..., 0]], -1) * step; return n
    def fn(hi):  # rows: from the middle of the join to the outline, round its edge, down the wall
        t = axis(hi, 420, O.key); q = np.r_[np.linspace(0, 1, int(260 * hi) + 1), 1 + np.linspace(0, 1, 12)[1:], np.linspace(2, 3, int(30 * hi) + 2)[1:]] if hi else np.array([0, 1, 3.]); Q, Tt = mesh2(q, t); o, n = O(t)[None], out_(t)[None]
        if not hi: k = O.key; u = nrm(np.diff(O(k), axis=0)); u = np.stack([u[:, 1], -u[:, 0]], -1) * step; n = np.stack([u[0], *[(u[i - 1] + u[i]) / (1 + u[i - 1] @ u[i]) for i in range(1, len(u))], u[-1]])[None]
        n = np.where((t == 0)[None, :, None], [1., 0], np.where((t == O.len)[None, :, None], [0, float(step)], n)); a = np.clip(Q - 1, 0, 1) * np.pi / 2; w = np.clip(Q - 2, 0, 1); r_ = b if hi else 0.; f = np.minimum(Q, 1)[..., None]
        xy = c0 + (o - n * r_ - c0) * f + n * (r_ * np.sin(a))[..., None]; z = KZ - r_ * (1 - np.cos(a)) - (d1 - r_) * w; P = np.concatenate([xy * [-1, 1], z[..., None]], -1); U = c0 + (o - n * r_ - c0) * f + n * (r_ * np.clip(Q - 1, 0, 1) * 2 + (d1 - r_) * w)[..., None]; r = Relief(Q)
        if hi:
            x, y = xy[..., 0], xy[..., 1]; e = np.full(x.shape, 9.); L = O(np.linspace(0, O.len, 240)); m = Q <= 1; e[m] = np.min(np.hypot(x[m][:, None] - L[:, 0], y[m][:, None] - L[:, 1]), 1); e[~m] = 0
            g = sstep(.0030, .0038, e) * sstep(.0082, .0074, e); r.add(.0013 * g); r.tint(g); r.add(-.0008 * line(e - .0094, .0009))  # an inlaid band of gilt bronze
            for px, py in ([(KX - .0170, JOIN + .0185)] if up else [(.1110 * np.sin(q_), JOIN - .1080 * np.cos(q_)) for q_ in np.radians((74, 44, 14))]): d = np.hypot(x - px, y - py) / .0056; r.add(dome(d, .0040)); r.tint(sstep(1.02, .92, d)); r.add(-.0006 * line(d - 1.25, .16))  # rivets
            if not up:
                kx, ky = x - KEYHOLE[0], y - KEYHOLE[1]; d = np.hypot(kx, ky); an = np.arctan2(kx, ky); p = np.clip(np.cos(an * 12), 0, 1) ** .7 * sstep(.0168, .0190, d) * sstep(.0345, .0255, d); r.add(.0024 * p); r.tint(sstep(.10, .30, p)); r.add(.0022 * line(d - .0148, .0018)); r.tint(sstep(.0022, .0014, np.abs(d - .0148)))
                slot = np.maximum(sstep(.0062, .0054, np.hypot(kx, ky - .0020)), sstep(.0034, .0026, np.abs(kx) - .10 * np.clip(-ky, 0, 1)) * (ky < 0) * (ky > -.0110)); r.hole(slot, .0060)
            r.add((.00030 * wear(P, 12, .022) + .00014 * wear(P, 13, .006)) * (Q <= 1) * sstep(0, .004, e + (Q > 1)))  # forged, not cast
        P[np.abs(P[..., 0]) < 1e-9, 0] = 0; return sheet(P, r, U * [-1, 1], (0, JOIN, KZ - .05), ishi=hi)
    return fn
def flange(up):  # it goes on over the edge: a clasp in the middle covers the place where the halves of the beads meet
    def plate(hi):  # its relief: a boss in the middle between two studs
        x, z = axis(hi, 260, (0, 1)) * .058, axis(hi, 140, (0, 1)) * .030; X, Z = mesh2(x, z); r = Relief(X); d = np.hypot(X, Z - .0150); r.add(dome(d / .0094, .0030)); r.add(.0014 * line(d - .0118, .0011)); r.add(-.0007 * line(d - .0142, .0010)); q = np.hypot(X - .0360, Z - .0150); r.add(dome(q / .0052, .0024)); r.add(-.0006 * line(q - .0066, .0010)); e = np.minimum(.058 - X, .030 - Z); r.add(.0012 * sstep(.0030, .0038, e) * sstep(.0076, .0066, e)); return sheet(np.stack([-X, 0 * X + JOIN + (.0003 if not up else -.0003), KZ - Z], -1), r, np.stack([-X, Z], -1), (0, JOIN + (-.1 if not up else .1), KZ - .015), ishi=hi)
    def fn(hi):
        if hi: a, y = plate(hi), JOIN + (.0003 if not up else -.0003); b = Shape(np.array([[-.058, y, KZ], [-KX, y, KZ], [-KX, y, KZ - .0095], [-.058, y, KZ - .0095]]), [[0, 1, 2, 3]], np.array([[-.058, 0], [-KX, 0], [-KX, .0095], [-.058, .0095]])); n = np.cross(b.v[1] - b.v[0], b.v[3] - b.v[0])[1]; b = b if (n > 0) != bool(up) else b.flip(); return Shape(np.r_[a.v, b.v], np.r_[np.asarray(a.f), np.asarray(b.f) + len(a.v)], np.r_[a.uv, b.uv], np.r_[a.h, np.zeros((4, a.h.shape[1]))])
        y = JOIN + (.0003 if not up else -.0003); x = np.array([0, .058, .058, KX, KX]); z = np.array([.0300, .0300, .0095, .0095, 0]); P = np.stack([-x, 0 * x + y, KZ - z], -1); q = np.stack([-x, z], -1); P[4, 1] = JOIN; m = Shape(np.r_[P, [[0, JOIN, KZ], [-.058, JOIN, KZ]]], [[0, 1, 6, 5], [2, 3, 4, 6]], np.r_[q, [[0, 0], [-.058, 0]]]); n = np.cross(m.v[1] - m.v[0], m.v[6] - m.v[0])[1]; return m if (n > 0) != bool(up) else m.flip()
    return fn
def iron(D, mat):  # blackened iron, greased and rubbed: a calm dark ground for the lion
    c, r, e = mat('black iron'); return c, np.clip(r + .10 * D['big'] + .05 * D['fine'], .3, .9), e

# ---------------------------------------------------------------- red cloth: a padded roll over the rim, quilted inside of the lid
def folds(l, s, seed, k=1.): return k * (.0011 * Pt._N[seed % 4](l / .021 + seed, s / .050) + .0006 * Pt._N[(seed + 1) % 4](l / .0085 + seed, s / .035))
ROLL = Prof([(-.0300, .3820), (-.0325, .3846, .002), (-.0470, .3846, .0060), (-.0535, .3740, .005), (-.0545, .3050)])
def e_roll(r, s, l, P): f = sstep(.002, .012, s); r.add(folds(l, s, 3) * f * (1 + .8 * sstep(.022, .040, s))); r.add(-.0012 * line(s - .0260, .0014)); q, _ = rep(l, .0100); r.add(.0005 * dome(np.maximum(np.abs(q) / .0036, np.abs(s - .0290) / .0011)))
def roll(hi, side): return moulding(ROLL, RIM, hi, e_roll, n=(80, 520), out=np.array([0., -5., 0.]), side=side)  # looks up and inwards
LROLL = Prof([(-.0340, .3900), (-.0360, .3853, .002), (-.0500, .3853, .0060), (-.0560, .3960, .005), (-.0575, .4080)])
def lroll(hi, side): return moulding(LROLL, LRIM, hi, lambda r, s, l, P: r.add(folds(l, s, 5) * sstep(.002, .012, s)), n=(60, 520), out=np.array([0., 5., 0.]), side=side)
IZ, IY, IB, IX = .1960, .1720, .3990, .3740
def inside(hi):  # a quarter of the padded vault: diamonds with buttons, whole ones in both mirror planes
    t, x = axis(hi, 240, 5, 0, np.pi / 2), -axis(hi, 380, 2, 0, IX); Tt, X = mesh2(t, x); z, y = IZ * np.cos(Tt), IB + IY * np.sin(Tt); P = np.stack([X, y, z], -1); r = Relief(Tt); s = Tt * .278
    if hi:
        p, q = .0935, .1092; a, b = X / p, s / q - 4; u, v = a + b, a - b; du, dv = np.abs(u - np.round(u)), np.abs(v - np.round(v)); puff = np.clip(1 - (1 - 2 * du) ** 4, 0, 1) * np.clip(1 - (1 - 2 * dv) ** 4, 0, 1); d = np.hypot((a - np.round(a * 2) / 2) * p, (b - np.round(b * 2) / 2) * q) + 9 * ((np.round(a * 2) + np.round(b * 2)) % 2 > .5); r.add(.0110 * puff - .0070); r.add(.0040 * dome(d / .0080))
    P[-1, :, 2] = 0; return sheet(P, r, np.stack([X, s], -1), P + np.stack([0 * X, np.sin(Tt), np.cos(Tt)], -1), ishi=hi, snapz=True)
def inside_end(hi):  # the half moon at the end of the padded vault
    t, k = axis(hi, 160, 5, 0, np.pi / 2), axis(hi, 110, 2, 0, 1); Tt, K = mesh2(t, k); P = np.stack([-IX + 0 * K, IB + IY * np.sin(Tt) * K, IZ * np.cos(Tt) * K], -1); r = Relief(K)
    if hi: r.add(.0060 * np.sqrt(np.clip(1 - K ** 6, 0, 1)) - .003); r.add(folds(P[..., 2], P[..., 1], 9, .8)); r.add(-.0030 * line(np.abs(np.sin(Tt * 4)), .12) * sstep(.12, .3, K))
    P[-1, :, 2] = 0; return sheet(P, r, np.stack([P[..., 2], P[..., 1]], -1), ('d', 1, 0, 0), ishi=hi, snapz=True)

# ---------------------------------------------------------------- the vault of the lid
SAG = (ARC / NPL) ** 2 / 8 / .206  # how far the edges of a flat stave stand off the round
VSEC = section(SP, gap=.0080, flat=0.)
def vault_panel(x0, x1, B, seed, scar=5, places=()):  # in the game mesh one smooth arch, like the walls
    def fn(hi):
        W = ARC / NPL; k = axis(hi, 420, VSEC.key) if hi else np.linspace(0, VSEC.len, 7), axis(hi, int((x1 - x0) / .0010), 2, x0, x1); S, X = mesh2(*k); q = VSEC(k[0]); s = np.broadcast_to(q[:, 1:], S.shape) if hi else S / VSEC.len * ARC; m = (np.floor(np.clip(s / W, 0, NPL - 1e-6)) + .5) * W; o = q[:, :1] + SAG * (.80 * ((s - m) / (W / 2)) ** 2 - .45) if hi else 0 * S + .0008; zy, n = vault(s, o); P = np.stack([X, zy[..., 1], zy[..., 0]], -1); r = Relief(S)
        if hi: timber(r, B, X, s, seed, places); scars(r, X, s, seed, scar, (x0, x1, .01, ARC - .01))
        P[-1, :, 2] = 0; return sheet(P, r, np.stack([X, s], -1), P * [1, 0, 0] + [0, VB, 0], ishi=hi, snapz=True)
    return fn
EDGE = Prof([(-.0025, -.3640), (.0068, -.3650, .0025), (.0068, -.4055, .0060), (.0005, -.4115, .003), (-.0190, -.4115, .002), (-.0215, -.4000)])
def edge(hi, n=FRONT_N):  # bronze hoop at the end of the vault: over the staves and round to the end face
    c, s = axis(hi, 120, EDGE.key), axis(hi, 420, n, 0, ARC); C, S = mesh2(c, s); q = EDGE(c); zy, n = vault(S, np.minimum(q[:, :1], 9)); P = np.stack([np.broadcast_to(q[:, 1:], C.shape), zy[..., 1], zy[..., 0]], -1); r = Relief(C)
    if hi: a, b = EDGE.key[1], EDGE.key[2]; r.add(.0016 * line(C - a - .0030, .0019)); y = C - (a + b) / 2 - .0010; h = wave_band(S - .012, y, .0225); f = sstep(.0150, .0135, np.abs(y)); r.add(.0024 * h * f); r.tint(sstep(.1, .3, h) * f); r.add(.0030 * rope(S, C - b - .0010, .0050, .0125)); r.tint(sstep(.0052, .0044, np.abs(C - b - .0010))); r.add(-.0010 * line(np.abs(y) - .0152, .0011)); r.add(.00014 * wear(P, 8, .03))
    P[:, -1, 2] = 0; return sheet(P, r, np.stack([C, S], -1), np.stack([0 * C - .385, zy[..., 1] - n[..., 1] * .012, zy[..., 0] - n[..., 0] * .012], -1) * 1., ishi=hi, snapz=True)
LX, SHELL = .3985, .60  # place of the end boards; size of the bronze shell on them, as a share of the arch
def shell(z, y):  # distance from its foot, angle, its radius there
    d, a = np.hypot(z, y - VB), np.arctan2(np.abs(y - VB), np.abs(z)); return d, a, SHELL / np.sqrt((np.cos(a) / (VZ - .004)) ** 2 + (np.sin(a) / (VY - .003)) ** 2)
def lunette(hi):  # end of the vault: three boards behind a scallop shell of bronze: nine broad flutes that end round, inside a flat raised rim
    t, k = axis(hi, 260, 5, 0, np.pi / 2), axis(hi, 240, (0, SHELL, 1.)); Tt, K = mesh2(t, k); z, y = (VZ - .004) * np.cos(Tt) * K, VB - .0010 + (VY - .003) * np.sin(Tt) * K; P = np.stack([-LX + 0 * K, y, z], -1); r = Relief(K)
    if hi:
        d, a, R = shell(z, y); f = np.abs(((a / np.pi * 9) % 1) - .5) * 2; o = np.sqrt(np.clip(1 - f ** 2, 0, 1)); sh = sstep(R + .0005, R - .0005, d); g = LUN(z, y); r.add((Pt.grain(g) - .0028 * sstep(.0040, .0010, g['e'])) * (1 - sh)); r.add(.0010 * sh)
        r.add(.0046 * sstep(R, R - .0012, d) * sstep(R - .0074, R - .0062, d)); e = R - .0110 - d * np.pi / 18 * (1 - o); r.add((.0008 + .0078 * o ** .8 * np.clip(d / R, 0, 1) ** .7) * sstep(e + .0004, e - .0030, d) * sstep(.0170, .0260, d)); r.add(dome(d / .0170, .0085)); r.add(.0016 * line(d - .0215, .0020)); r.add(.00016 * wear(P, 8, .03) * sh)
    P[-1, :, 2] = 0; return sheet(P, r, np.stack([z, y], -1), ('d', -1, 0, 0), ishi=hi, snapz=True)
def lunette_paint(w):
    def fn(D, mat): z, y = D['pos'][:, 2], D['pos'][:, 1]; d, a, R = shell(z, y); s_ = sstep(R + .0006, R - .0006, d); m, n = w(D, mat), Pt.bronze()(D, mat); c, r, e = (p + (q - p) * (s_[:, None] if np.ndim(p) == 2 else s_) for p, q in zip(m, n)); return c * (1 - .55 * line(d - R - .0025, .0030))[:, None], r, e
    return fn
MS, MK = .1470, .884; MED = vault_at(0, MS)  # the medallion lies on the front slope of the vault, clear of the lion's mane
OVAL = (.0225, .0185)  # half axes of its stone
def medal(hi):
    def emb(r, t, a, R):
        x, y = R * np.sin(a), R * np.cos(a); E = np.hypot(x / OVAL[0], y / OVAL[1]); r.add(.0024 * line(R - .0566, .0027)); r.tint(sstep(.0545, .0555, R)); r.add(.0024 * dome(np.hypot(rep(a * .0506, .0506 * TAU / 44)[0], R - .0506) / .0031)); r.tint(sstep(.0476, .0482, R) * sstep(.0540, .0530, R) * (np.hypot(rep(a * .0506, .0506 * TAU / 44)[0], R - .0506) < .0034)); h = WREATH.at(x / MK, y / MK)[0] * sstep(1.20, 1.26, E); r.add(.0044 * h * sstep(.0478, .0464, R)); r.tint(sstep(.08, .25, h)); r.add(-.0008 * (1 - np.clip(h * 3, 0, 1)) * sstep(.0478, .0464, R))
        r.add(.0036 * line(E - 1.075, .075)); r.tint(sstep(1.19, 1.15, E)); r.k = np.maximum(r.k, .8 * sstep(1.02, .98, E)); r.add(.00012 * wear(np.stack([R * np.cos(a), R * np.sin(a), 0 * R], -1), 4, .02))
    return turn([(.0150, .0070), (.0250, .0070), (.0460, .0062), (.0540, .0082), (.0594, .0076), (.0610, .0036), (.0610, -.0110)], hi, 13, (0, .10, .42, .56, .66, .72, 1), emb, n=(230, 300), a1=np.pi, smooth=False).moved(MED)
WREATH = Ink()  # half a wreath: a stem from the knot below to the gap at the top, leaves in pairs that point the way it grows
for i in range(9): a_ = np.radians(170 - i * 18.2); c_ = np.array([np.sin(a_), np.cos(a_)]); d_ = np.array([-np.cos(a_), np.sin(a_)]); [WREATH.leaf(*(c_ * .0410), np.arctan2(*(d_ * 1. + c_ * k)[::-1]), .0200, .0042, h, .45, b) for k, h, b in ((.60, 1., -.12), (-.60, .92, .12), (.0, .80, 0))]
WREATH.stroke([(np.sin(np.radians(q)) * .0410, np.cos(np.radians(q)) * .0410) for q in (176, 120, 60, 16)], .0013, .55).stroke([(0, -.0410), (.0075, -.0365), (.0110, -.0420), (.0010, -.0420)], .0017, .9).stroke([(.002, -.0425), (.0085, -.0495), (.0120, -.0530)], np.array([.0020, .0026, .0014]), .9)
_k8 = np.arange(8) * 45.; GEM = Cut(.46, [(_k8, .60, .46, 24), (_k8 + 22.5, .985, .06, 36), (np.arange(16) * 22.5 + 11.25, 1., .02, 52)], (OVAL[0], .0250, OVAL[1]), 5); GEM_AT = MED @ T(0, .0072, 0)
def gem(hi): return GEM.shape(GEM_AT)
def claws(hi):  # four claws hold it, low and broad so that they shine like the ring round them: outer wall, back and tip (the rim of the medallion lends its texture)
    V, F = [], []
    for i, a in enumerate(np.radians((0, 90, 180, 270))):
        u = nrm(np.array([np.sin(a) * OVAL[0], 0, np.cos(a) * OVAL[1]])); w = np.array([u[2], 0, -u[0]]); R = 1 / np.hypot(u[0] / OVAL[0], u[2] / OVAL[1]); p = lambda q, y, s_: u * R * q + np.array([0, y, 0]) + w * s_; V += [p(1.15, .0074, -.0036), p(1.15, .0074, .0036), p(1.02, .0110, .0031), p(1.02, .0110, -.0031), p(.77, .0137, 0)]; F += [[5 * i + k for k in f] for f in ((0, 1, 2), (0, 2, 3), (3, 2, 4), (0, 3, 4), (2, 1, 4))]
    V = np.array(V); m = Shape(V, np.c_[np.array(F), -np.ones(len(F), int)], np.array([0, .0580]) + np.stack([V[:, 0], V[:, 2]], -1) * .02); n = np.cross(m.v[1] - m.v[0], m.v[2] - m.v[0]); return (m if n @ m.v[0] > 0 else m.flip()).moved(MED)

TORN = dict(mid=((1, 1, -.128, .034, .0046), (2, -1, .108, .024, .0032), (0, 1, .070, .019, .0024)), wing=((1, -1, -.292, .026, .0040), (2, 1, -.352, .016, .0024)), end=((0, 1, .092, .028, .0040), (2, -1, -.098, .022, .0030)), vault=((1, -1, .118, .032, .0044), (0, 1, -.132, .022, .0030), (2, 1, -.096, .018, .0024)), vwing=((1, 1, -.298, .024, .0036),))
def below(p):  # how far a place lies under the lock case or the medallion. Nobody sees it there, but the copy on the back of the chest shows it: no shadow, no dirt
    x, y = np.abs(p[:, 0]), p[:, 1]; low = sstep(KX - .002, KX - .009, np.hypot(x, (y - JOIN) * KX / (JOIN - KLOW))) * (y < JOIN); up = sstep(KX - .002, KX - .009, x) * (y > JOIN) * (y < KTOP + .004); return np.maximum(np.maximum(low, up), sstep(.0590, .0530, np.hypot(x, vault_s(p[:, 2], y) - MS)) * (y > KTOP))
def fine_sides(p):  # the narrow side faces of straps, arches, corner fittings and hoops: slivers one pixel wide that would only glitter
    x, y, z = np.abs(p[:, 0]), p[:, 1], np.abs(p[:, 2]); front = y < JOIN; return (np.abs(np.abs(x - XS) - HS) < .0009) * 1. + front * (x < WALL.X + lean(y) - .012) * (x > XS + HS + .004) * (z < WALL.Z + lean(y) + .0062 - .0012) + (~front) * (x < .3648) * (x > .3632)
def build():
    P = Part; Q4 = QUARTER; mt = Pt.metal; xy = lambda p: (p[:, 0], p[:, 1]); zy = lambda p: (p[:, 2], p[:, 1]); xs = lambda p: (p[:, 0], vault_s(p[:, 2], p[:, 1])); br = Pt.bronze
    st = lambda p: np.maximum(.8 * near(p[:, 0], (XS, HS)), .75 * sstep(.030, .004, np.hypot(p[:, 0], (p[:, 1] - JOIN) * KX / (JOIN - KLOW)) - KX) * (p[:, 1] < JOIN)); sv = lambda p: .8 * np.maximum(near(p[:, 0], (XS, HS)), sstep(.026, .004, .3650 - np.abs(p[:, 0])))
    med = lambda p: np.maximum(sv(p), sstep(.080, .060, np.hypot(p[:, 0], vault_s(p[:, 2], p[:, 1]) - MS)) * (1 - below(p))); stc = lambda p: st(p) * (1 - below(p)); bare = dict(shade=lambda p, ao: np.maximum(ao, .93 * below(p)))
    wood = lambda B, at, stain=None, **k: dict(paint=wood_paint(B, at, stain), gaps=lambda p: B.gap(at(p)[1]), cage=.012, **dict(dict(mask=WOOD, ang=35), **k)); shine = dict(dull=fine_sides)
    base = [P('mid', wall_panel(-.190, .190, FRONT, 1, places=TORN['mid']), 'wood', inst=[ID, C2], **wood(FRONT, xy, stc, **bare)),
        P('wing', wall_panel(-.396, -.250, PANEL, 2, places=TORN['wing']), 'wood', inst=Q4, **wood(PANEL, xy, lambda p: .8 * np.maximum(near(p[:, 0], (XS, HS)), sstep(.022, .002, .400 - np.abs(p[:, 0]) - corner_width(p[:, 1]))))),
        P('end', wall_panel(-.226, .226, SIDE, 3, front=False, places=TORN['end']), 'wood', soft=2, inst=[ID, MX], scale=.62, **wood(SIDE, zy, lambda p: .8 * np.maximum(sstep(.050, .030, np.hypot(p[:, 2], p[:, 1] - SY)), sstep(.022, .002, .230 - np.abs(p[:, 2]) - corner_width(p[:, 1]))))),
        P('floor', back_floor, 'void', void=1),
        *framed('plinth', lambda hi, side: moulding(PLINTH, PBOX, hi, e_plinth, n=(130, 800), side=side, to=PSIDE), 'wood', 'gilt', inst=Q4, paint=wood_paint(PLIN, lambda p: (np.where(np.abs(p[:, 2]) > .22, -p[:, 0], .60 + p[:, 2]), p[:, 1] - .09), lambda p: .50), scale=.80, mask=lambda c: np.outer(c[:, 1] < .1140, WOOD), slim=.0003, ang=50, cage=.010),
        *framed('band', lambda hi, side: moulding(BAND, RIM, hi, e_band, n=(100, 760), side=side, to=XS), 'aged', 'gilt', inst=Q4, paint=rim_paint, scale=.90, ang=50, cage=.010, **bare),
        P('strap', strap, 'aged', 'gilt', lift=bald, inst=Q4, paint=br(), ang=50, cage=.012, **shine),
        rigid('stud', stud, [lift(wall_at(-XS, y), TH) for y in STUD_Y], 'gilt', cage=.006, ang=75, scale=1.25, **foot(lift(wall_at(-XS, STUD_Y[0]), TH))),
        P('corner', corner, 'aged', 'gilt', inst=[M @ N for M in Q4 for N in (ID, DIAG)], paint=br(), ang=60, cage=.010, scale=1.05, **shine),
        P('boss', boss, 'aged', soft=2, inst=HALF, paint=br(shine=.8), scale=.95, cage=.008), P('lug', lug, 'aged', soft=2, inst=HALF, scale=.7, cage=.004), P('pull', pull, 'aged', inst=HALF, paint=br(shine=.8), scale=.8, cage=.005, ang=120),
        P('knuckle', knuckle, 'aged', soft=2, inst=HALF, scale=.4, cage=.004), P('case', case(0), 'black iron', 'gilt', inst=HALF, paint=iron, cage=.008, ang=60), P('flange', flange(0), 'aged', inst=HALF, paint=clasp_paint, scale=.8, cage=.004),
        *framed('roll', roll, 'lining', soft=2, inst=Q4, scale=.62, cage=.010, mask=CLOTH)]
    lid = [P('vault', vault_panel(-.190, .190, VAULT, 4, places=TORN['vault']), 'wood', inst=[ID, C2], **wood(VAULT, xs, med, **bare)),
        P('vwing', vault_panel(-.372, -.250, VSIDE, 5, places=TORN['vwing']), 'wood', inst=[ID, MX, C2, C2 @ MX], **wood(VSIDE, xs, sv)),
        P('lunette', lunette, 'wood', inst=Q4, paint=lunette_paint(wood_paint(LUN, zy)), scale=.70, mask=lambda c: np.outer(np.hypot(c[:, 2] / VZ, (c[:, 1] - VB) / VY) > SHELL, WOOD), cage=.014),
        *twin('edge', edge, 'aged', 'gilt', paint=br(), scale=.85, ang=60, cage=.010, **shine), *twin('vstrap', vstrap, 'aged', 'gilt', lift=bald, paint=br(), ang=50, cage=.014, **shine),
        rigid('stud', stud, [lift(vault_at(-XS, s), TH) for s in STUD_S] + [lift(vault_at(-XS, s, True), TH) for s in STUD_S[2:]], 'gilt', cage=.006, ang=75, scale=.5, **foot(lift(vault_at(-XS, STUD_S[0]), TH))),
        *framed('band', lambda hi, side: moulding(LBAND, LRIM, hi, e_lband, n=(100, 760), side=side, to=XS), 'aged', 'gilt', inst=Q4, paint=br(), shade=shelf, scale=.90, ang=50, cage=.010),
        P('medal', medal, 'aged', 'gilt', inst=HALF, paint=br(), scale=1.35, cage=.008, ang=60), P('gem', gem, 'stone', inst=[ID], paint=GEM.paint(GEM_AT), scale=1.3, cage=.003, mask=GEM.mask(GEM_AT), ang=4, slim=1e-7), P('claw', claws, 'gilt', inst=[ID], void=1, wears='medal', ang=130, slim=1e-7),
        P('case', case(1), 'black iron', 'gilt', inst=HALF, paint=iron, cage=.008, ang=60), P('flange', flange(1), 'aged', inst=HALF, paint=clasp_paint, scale=.8, cage=.004),
        *framed('lroll', lroll, 'lining', soft=2, inst=Q4, scale=.55, cage=.010, mask=CLOTH), P('inside', inside, 'lining', soft=2, inst=Q4, scale=.42, cage=.012, mask=CLOTH), P('insend', inside_end, 'lining', soft=2, inst=Q4, scale=.40, cage=.012, mask=CLOTH)]
    item('base', base); item('lid', lid, hinge=list(HINGE))
def twin(name, fn, *a, **k): kw = {q: v for q, v in k.items() if q in ('mask', 'ang', 'slim')}; return [Part(name, fn, *a, inst=HALF, **k), Part(name + '2', lambda hi: fn(0, BACK_N).moved(MZ), *a, inst=HALF, void=1, wears=name, **kw)]  # an arch over the vault: round in front, light behind, where the lid is hardly ever seen
def shelf(p, ao): t = np.clip((LRIM.Z - np.abs(p[:, 2])) / .036, 0, 1); return np.where(p[:, 1] > KTOP + .0012, .80 - .50 * t, np.maximum(ao, .93 * below(p)))  # the upper side of the lid's band serves front and ends: the shadow of straps and hoops would lie in the wrong places there
def foot(M): r = lambda p: np.linalg.norm(np.cross(p - M[:3, 3], M[:3, 1]), axis=1); return dict(dull=lambda p: sstep(.0160, .0180, r(p)), shade=lambda p, ao: ao * (1 - .70 * sstep(.0128, .0165, r(p))))  # the foot of a stud lies in the dark: a bright line round it would show its corners
def clasp_paint(D, mat): c, r, e = Pt.bronze()(D, mat); g, rg, eg = mat('gilt'); p = D['pos']; x, z = np.abs(p[:, 0]), KZ - p[:, 2]; q = sstep(.0032, .0036, np.minimum(.058 - x, .030 - z)) * sstep(.0072, .0068, np.minimum(.058 - x, .030 - z)); q = np.maximum(q, np.maximum(sstep(.0130, .0126, np.hypot(x, z - .0150)), sstep(.0054, .0050, np.hypot(x - .0360, z - .0150)))); return c + (g - c) * q[:, None], r + (rg - r) * q, e
def rigid(*a, **k): return parts.rigid(*a, **k)
build()
