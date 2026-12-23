# Swords, pole arms and shields. Weapons: origin in the middle of the grip, +Y to the tip, blade width along X. Shields: origin in the middle of the front, which looks along +Z.
import numpy as np
from parts import *
from tint import mix as tint_mix
QB, HX, HZ, TWO = [ID, MX, MZ, MX @ MZ], [ID, MX], [ID, MZ], [ID, Rot((0, 1, 0), np.pi)]
SPIN = [Rot((0, 0, 1), k * np.pi / 2) for k in range(4)]  # four quarters round the axis of a round shield

# ---------------------------------------------------------------- building blocks
def blade(L, y0, w, T, emb=None, lu=(0, .3, .6, .82, .92, 1), lw=(0, 1), n=(560, 70), sec=lambda q: (1 - q) ** .92, lip=.0):
    """A quarter of a two-edged blade: x from the ridge in the middle to the edge w(t), relief along z; the edge and the mirror planes stay closed."""
    def fn(hi):
        t, q = axis(hi, n[0], lu), axis(hi, n[1], lw); Tt, Q = mesh2(t, q); W = np.maximum(w(Tt), 0); r = Relief(Tt); X, Y = Q * W, y0 + Tt * L
        if hi and emb: emb(r, Tt, Q, X, Y, W)
        z0 = T(Tt) * np.clip((1 - Tt) / .22, 0, 1) ** .75 * sec(Q); z = np.maximum(z0 + r.e * (1 - Q ** 6) * np.clip((1 - Tt) / .05, 0, 1), np.minimum(z0, .0010)) * (W > 1e-6); z[:, -1] = 0; m = Shape(np.stack([X, Y, z], -1), grid_faces(*Q.shape), np.stack([X, Y], -1), r.heights(-.003, .005)); return m.flip()
    return fn
def turned(prof, emb=None, lo=3, lt=None, sx=1., sz=1., n=(180, 90), a1=np.pi / 2, smooth=True, uvr=None):  # a quarter (or half) of a turned part, profile from top to bottom
    return lambda hi: lathe(prof, hi, n=n, lo=(len(prof), lo), lt=lt, a0=0, a1=a1, emb=emb, sx=sx, sz=sz, smooth=smooth, uvr=uvr)
def wood_grip(y0=-.056, y1=.058, r0=.0165, mat='wood', name='grip', **kw):  # turned wood with four grooves for the fingers
    def emb(r, t, a, R):
        y = lerp(y1, y0, t)
        for c in (-.036, -.012, .012, .036): r.add(-.0024 * line(y - c, .0036)); r.add(.0010 * (line(y - c - .0058, .0014) + line(y - c + .0058, .0014)))
        r.add(.00030 * np.sin(a * 9 + 1.5 * np.sin(y * 60)) + .00022 * np.sin(a * 23 + 2 * np.sin(y * 37)))
    return Part(name, turned([(r0 * .98, y1), (r0 * 1.02, (y0 + y1) / 2), (r0 * .98, y0)], emb, lo=2, lt=(0, .5, 1)), mat, inst=QB, scale=.95, cage=.004, **kw)
def wrap_grip(y0=-.056, y1=.058, r0=.0165, mat='leather', name='grip', pitch=.0155, trim=None, lo=4, **kw):  # a strap wound round the grip (two turns side by side, so that half the grip is enough)
    def emb(r, t, a, R):
        y = lerp(y1, y0, t); u = y / pitch + a / TAU * 2; f = u - np.floor(u); r.add(.0024 * (sstep(0, .10, f) * (1 - .55 * f)) - .0010); r.add(-.0006 * line(f - .30, .035)); r.add(-.0006 * line(f - .82, .035))
        if trim: r.add(.0016 * line(f - .04, .06), 1)
    return Part(name, turned([(r0 * .97, y1), (r0 * 1.03, (y0 + y1) / 2), (r0 * .97, y0)], emb, lo=lo, lt=(0, .5, 1), a1=np.pi), mat, trim, inst=TWO, scale=.95, cage=.004, **kw)
def wrap_pole(y0, y1, r, rs, mat='leather', name='grip', pitch=.0170, **kw):  # the same strap round a pole, its ends run down to the wood
    def emb(R_, t, a, R): y = lerp(y1, y0, t); u = y / pitch + a / TAU * 2; f = u - np.floor(u); e = np.clip(np.minimum(y1 - y, y - y0) / .004, 0, 1); R_.add((.0024 * (sstep(0, .10, f) * (1 - .55 * f)) - .0010 - .0006 * line(f - .30, .035) - .0006 * line(f - .82, .035)) * e)
    return Part(name, turned([(rs - .0005, y1), (r, y1 - .0040), (r, y0 + .0040), (rs - .0005, y0)], emb, lo=3, lt='pts', a1=np.pi, smooth=False, n=(200, 90)), mat, inst=TWO, scale=.95, cage=.004, ang=70, **kw)
def ball_pommel(y, r, mat, trim=None, emb=None, sx=1., sz=1., scale=1.):  # a ball with a small button below it
    k = r / .024; p = [(.0150, -.0500), (.0192, -.0545), (.0165, -.0600), (.0235 * k, y + .0095 * k), (.0245 * k, y - .0010 * k), (.0195 * k, y - .0140 * k), (.0085 * k, y - .0225 * k), (.0080 * k, y - .0270 * k), (.0001, y - .0300 * k)]
    return Part('pommel', turned(p, emb, lo=3, lt=(0, .20, .42, .60, .80, 1), sx=sx, sz=sz, n=(200, 90)), mat, trim, inst=QB, scale=scale, cage=.005)
def scratches(X, Y, seed=1, amp=.00022): return amp * Lumps(seed, .045)(np.stack([X * 1.6, Y * .35, 0 * X], -1))  # the soft waves that a hammer and a grindstone leave
def info(y0, y1, x1=0., **kw): return dict(base=[0, round(y0, 4), 0], tip=[round(x1, 4), round(y1, 4), 0], len=round(float(np.hypot(y1 - y0, x1)), 4), **kw)

# ---------------------------------------------------------------- swords
def _iron():
    w = curve([0, .10, .45, .74, .80, .90, 1], [.0350, .0342, .0296, .0338, .0318, .0190, 0]); y0, L = .078, .557
    def emb(r, t, q, X, Y, W): f = sstep(.70, .60, t) * sstep(-.01, .02, t); r.add(-.0028 * np.sqrt(np.clip(1 - ((X - .0108) / .0058) ** 2, 0, 1)) * f); r.add(-.0009 * line(W - X - .0068, .0011) * sstep(1., .93, t)); r.tint(sstep(.0064, .0056, W - X)); r.add(scratches(X, Y))
    guard = [(.0060, .0880), (.0310, .0868), (.0410, .0805), (.0420, .0680), (.0370, .0590), (.0200, .0530), (.0150, .0505)]
    def e_g(r, t, a, R): r.add(.0022 * line(t - .43, .030)); r.add(-.0012 * line(t - .36, .014)); r.add(-.0012 * line(t - .50, .014)); r.add(.0014 * line(t - .04, .05))
    def e_p(r, t, a, R): r.add(.0020 * line(t - .56, .026)); r.add(-.0010 * line(t - .51, .013)); r.add(-.0010 * line(t - .61, .013))
    item('s_iron', [Part('blade', blade(L, y0, w, lambda t: .0066 * (1 - .30 * t), emb), 'steel', 'edge', inst=QB, glow=1, cage=.004, scale=1.5), Part('guard', turned(guard, e_g, lo=3, lt=(0, .22, .42, .66, 1), sx=1.12, sz=.70), 'bronze', inst=QB, cage=.005, scale=1.2), wood_grip(), ball_pommel(-.0800, .0250, 'bronze', emb=e_p, scale=1.2)], **info(.085, .635))
_iron()
def _bronze():
    w = curve([0, .05, .30, .62, .78, .90, 1], [.0315, .0300, .0262, .0385, .0345, .0195, 0]); y0, L = .078, .557  # a leaf: broad in the last third
    def emb(r, t, q, X, Y, W): r.add(.0026 * np.sqrt(np.clip(1 - (X / .0066) ** 2, 0, 1)) * sstep(1., .84, t)); r.add(-.0010 * line(X - .0106, .0014) * sstep(.86, .74, t)); r.add(-.0009 * line(W - X - .0068, .0012) * sstep(1., .93, t)); r.tint(sstep(.0064, .0056, W - X)); r.add(scratches(X, Y, 3))
    guard = [(.0060, .0900), (.0240, .0885), (.0330, .0840), (.0350, .0750), (.0270, .0665), (.0200, .0560), (.0150, .0505)]
    def e_g(r, t, a, R): q, _ = rep(a * .040, .0126); r.add(.0024 * dome(np.hypot(q, (t - .38) * .068) / .0046)); r.add(.0018 * line(t - .22, .022)); r.add(.0018 * line(t - .54, .022)); r.add(.0016 * line(t - .84, .03))
    def disc(hi):  # flat round pommel with a star
        def e(r, t, a, R): d = R / .0270; r.add(dome(d / .26, .0036)); r.add(.0026 * np.clip(np.cos(a * 8), 0, 1) ** .7 * sstep(.30, .38, d) * sstep(.86, .44, d)); r.add(.0022 * line(d - .93, .06))
        return lathe([(.0001, .0105), (.0160, .0098), (.0262, .0074), (.0280, .0)], hi, n=(110, 130), lt=(0, .62, .9, 1), lo=(4, 4), a0=0, a1=np.pi, emb=e).moved(place((0, -.0830, 0), (0, 0, 1), (0, 1, 0)))
    neck = turned([(.0150, -.0500), (.0190, -.0545), (.0175, -.0580), (.0110, -.0650)], lo=2, lt='pts', n=(40, 60))
    item('s_bronze', [Part('blade', blade(L, y0, w, lambda t: .0052 * (1 - .25 * t), emb), 'bronze', 'gold', inst=QB, glow=1, cage=.005, scale=1.5), Part('guard', turned(guard, e_g, lo=3, lt=(0, .20, .38, .62, 1), sx=1.38, sz=.74), 'bronze', inst=QB, cage=.008, scale=1.2), wrap_grip(), Part('neck', neck, 'bronze', inst=QB, scale=.7, cage=.004), Part('pommel', disc, 'bronze', inst=QB, cage=.005, scale=1.1)], **info(.085, .635))
_bronze()
def _spatha():
    w = curve([0, .04, .50, .86, .93, 1], [.0290, .0285, .0258, .0232, .0150, 0]); y0, L = .070, .807
    def emb(r, t, q, X, Y, W): f = sstep(.84, .78, t); r.add(-.0026 * np.sqrt(np.clip(1 - (X / .0092) ** 2, 0, 1)) * f); r.add(-.0008 * line(W - X - .0056, .0010) * sstep(1., .94, t)); r.tint(sstep(.0052, .0044, W - X)); r.add(scratches(X, Y, 5))
    bar = lambda hi: sweep(lambda t: np.array([-.0900 * t, .0680 + .0110 * t * t, 0]), lambda t: .0116 + .0056 * np.exp(-((t - .93) / .055) ** 2) + .0044 * np.exp(-(t / .16) ** 2), hi, n=(150, 60), lo=((0, .16, .82, .93), 3), up=(0, 0, 1), a0=np.pi, a1=TAU, cap=(0, 1), squash=1.04, emb=lambda r, t, a, s: (r.add(.0014 * line(s - .0170, .0020)), r.add(-.0008 * line(s - .0215, .0014)), r.add(.0012 * line(s - .0720, .0018))))
    def e_p(r, t, a, R): r.add(.0020 * line(t - .47, .035)); r.add(-.0012 * line(t - .38, .018)); r.add(-.0012 * line(t - .56, .018)); r.add(.0014 * line(t - .10, .03))
    pom = [(.0150, -.0500), (.0190, -.0545), (.0180, -.0590), (.0310, -.0680), (.0345, -.0780), (.0270, -.0890), (.0100, -.0945), (.0001, -.0955)]
    item('s_spatha', [Part('blade', blade(L, y0, w, lambda t: .0058 * (1 - .30 * t), emb, lu=(0, .4, .8, .92, 1), n=(700, 60)), 'steel', 'edge', inst=QB, glow=1, cage=.004, scale=1.4), Part('bar', bar, 'dark iron', inst=QB, cage=.009, scale=1.1), wrap_grip(y1=.0670, mat='darkleather', trim='steel', pitch=.0130), Part('pommel', turned(pom, e_p, lo=3, lt=(0, .10, .22, .46, .66, .86, 1), sx=1.20, sz=.72), 'dark iron', inst=QB, cage=.005, scale=1.1)], **info(.075, .875))
_spatha()
def _falx():
    y0 = .066; c = spline([(0, 0), (-.0060, .150), (.0060, .300), (.0480, .430), (.1250, .520), (.2050, .575)]); W = curve([0, .12, .45, .66, .84, 1], [.0290, .0300, .0370, .0350, .0220, .0008]); L = .62; T_ = lambda t: .0056 * (1 - .50 * t)  # nearly straight, then a hook: it cuts with the inner side
    lt = (0, .22, .42, .56, .68, .79, .90, 1)
    def line_(t): p = c(t); d = nrm(c(t, 1)); return p + [0, y0], np.stack([d[:, 1], -d[:, 0]], -1)
    def fn(hi):  # one side: from the thick back (-) to the inner cutting edge (+)
        t, q = axis(hi, 640, lt), axis(hi, 110, (-1, -.66, 1)); Tt, Q = mesh2(t, q); p, n_ = line_(t); w = W(Tt); X, Y = p[:, None, 0] + n_[:, None, 0] * Q * w, p[:, None, 1] + n_[:, None, 1] * Q * w; r = Relief(Tt); e, s = (1 - Q) * w, (Q + 1) * w
        if hi: r.add(-.0022 * np.sqrt(np.clip(1 - ((s - .0205) / .0062) ** 2, 0, 1)) * sstep(.80, .66, Tt) * sstep(.02, .06, Tt)); r.add(-.0010 * line(e - .0132, .0013) * sstep(1., .90, Tt)); r.tint(sstep(.0128, .0112, e)); r.add(scratches(Q * w, Tt * L, 6)); r.add(.00012 * Lumps(6, .022)(np.stack([X, Y, 0 * X], -1)))
        z0 = np.interp(Q, [-1, -.66, 1], [.0040, .0056, 0]) / .0056 * T_(Tt); z = np.maximum(z0 + r.e * (1 - np.abs(Q) ** 8), np.minimum(z0, .0010)); z[:, -1] = 0; z[-1] *= .1; m = Shape(np.stack([X, Y, z], -1), grid_faces(*Q.shape), np.stack([Q * w, Tt * L], -1), r.heights(-.003, .005)); return m.flip()
    def spine(hi): t, q = axis(hi, 260, lt), axis(hi, 12, 2, 0, 1); Tt, Q = mesh2(t, q); p, n_ = line_(t); p = p - n_ * W(t)[:, None]; zt = .0040 / .0056 * T_(t); zt[-1] *= .1; P = np.stack([p[:, None, 0] + 0 * Q, p[:, None, 1] + 0 * Q, zt[:, None] * Q], -1); return sheet(P, None, np.stack([Q * .004, Tt * L], -1), P + np.stack([n_[:, None, 0] + 0 * Q, n_[:, None, 1] + 0 * Q, 0 * Q], -1), ishi=hi)
    guard = [(.0060, .0850), (.0270, .0838), (.0300, .0780), (.0270, .0700), (.0200, .0560), (.0150, .0505)]
    def e_g(r, t, a, R): r.add(.0018 * line(t - .32, .028)); r.add(.0016 * line(t - .62, .028)); r.add(-.0010 * line(t - .47, .05)); r.add(.00020 * Lumps(3, .012)(np.stack([R * np.cos(a), t * .03, R * np.sin(a)], -1)))
    def e_p(r, t, a, R): r.add(.0016 * line(t - .30, .03)); r.add(.00020 * Lumps(3, .012)(np.stack([R * np.cos(a), t * .03, R * np.sin(a)], -1)))
    pom = [(.0150, -.0500), (.0190, -.0545), (.0190, -.0620), (.0290, -.0780), (.0270, -.0890), (.0100, -.0955), (.0001, -.0960)]
    item('s_falx', [Part('blade', fn, 'iron', 'steel', inst=HZ, glow=1, cage=.005, scale=1.25), Part('spine', spine, 'iron', inst=HZ, glow=1, scale=.5, cage=.005), Part('guard', turned(guard, e_g, lo=3, lt=(0, .24, .44, .74, 1), sx=1.22, sz=.78), 'iron', inst=QB, cage=.005, scale=1.1), wood_grip(mat='wood'), Part('pommel', turned(pom, e_p, lo=3, lt=(0, .10, .24, .54, .74, 1), sx=1.10, sz=.84), 'iron', inst=QB, cage=.005, scale=1.1)], **info(.077, .641, .205))
_falx()
def _golden():
    w = curve([0, .06, .42, .74, .80, .90, 1], [.0350, .0345, .0305, .0350, .0328, .0195, 0]); y0, L = .080, .585
    vine = Ink(); vine.stroke([(0, .004), (0, .398)], .0013, 1., 0, n=30)
    for y in np.linspace(.030, .372, 13): vine.leaf(.0010, y - .014, 1.12, .0285, .0056, 1., .4, .12)
    def emb(r, t, q, X, Y, W): y = Y - y0; f = sstep(.70, .69, t); r.add(-.0018 * sstep(.0178, .0160, X) * f); r.add(.0028 * vine.at(X, y)[0] * f); r.add(.0011 * line(X - .0182, .0012) * f); s = np.hypot(X, y - .437) / .0130; an = np.arctan2(X, y - .437); r.add(dome(s / .5, .0026)); r.add(.0022 * np.clip(np.cos(an * 8), 0, 1) ** .6 * sstep(.6, .7, s) * sstep(1.5, .8, s)); r.add(-.0008 * line(W - X - .0058, .0011) * sstep(1., .93, t)); r.add(scratches(X, Y, 9, .00008))
    def wing(hi):  # the guard: two spread wings
        u, v = axis(hi, 150, (0, .30, .62, 1)), axis(hi, 110, 4, 0, 1); U, V = mesh2(u, v); top = .0960 + .0240 * U ** 1.5; bot = .0560 + .0060 * U + .0420 * U ** 2.2; Y = lerp(top, bot, V); X = -.0740 * U - .0030 * np.sin(np.pi * V) * U; r = Relief(U)
        if hi:
            for i in range(5): k = .14 + i * .19; r.add(.0024 * np.sqrt(np.clip(1 - ((V - k) / .105) ** 2, 0, 1)) * sstep(.20, .30, U)); r.add(-.0006 * line(V - k, .016) * sstep(.25, .4, U))
            r.add(.0024 * scales((V - .5) * .040, -U * .062, .0100) * sstep(.34, .28, U))
        z = .0135 * np.sqrt(np.clip(1 - (2 * V - 1) ** 2 * .98, 0, 1)) * (1 - .50 * U); k = np.minimum(np.minimum(V, 1 - V) * 12, 1) * np.minimum((1 - U) * 12, 1); z = np.maximum(z + r.e * k, 0) * (U < .999); z[:, 0] = z[:, -1] = 0; m = sheet(np.stack([X, Y, z], -1), None, np.stack([X, Y], -1), ('d', 0, 0, 1), ishi=hi); return Shape(m.v, m.f, m.uv, r.heights())
    def e_gr(r, t, a, R):
        for k in (.10, .29, .48, .67, .86): r.add(.0028 * line(t - k, .022), 1)
        r.add(.0008 * np.abs(np.cos(a * 6)))
    def e_c(r, t, a, R): r.add(.0012 * np.abs(np.cos(a * 6)) * sstep(.2, .4, t) * sstep(.9, .7, t))
    def e_p(r, t, a, R): r.add(.0026 * np.clip(np.cos(a * 6), 0, 1) ** .6 * sstep(.24, .34, t) * sstep(.74, .57, t)); r.add(.0018 * line(t - .16, .022)); r.add(.0018 * line(t - .78, .02)); r.tint(sstep(.81, .83, t)); r.add(.0010 * dome((1 - t) / .16))
    collar_ = [(.0070, .0660), (.0180, .0645), (.0225, .0605), (.0215, .0540), (.0150, .0505)]; pom = [(.0150, -.0500), (.0195, -.0545), (.0180, -.0590), (.0280, -.0690), (.0310, -.0795), (.0240, -.0905), (.0170, -.0950), (.0135, -.1010), (.0001, -.1050)]
    item('s_golden', [Part('blade', blade(L, y0, w, lambda t: .0068 * (1 - .28 * t), emb), 'gold', inst=QB, glow=1, cage=.004, scale=1.7), Part('wing', wing, 'gold', inst=QB, cage=.007, scale=1.3), Part('collar', turned(collar_, e_c, lo=2, lt='pts', n=(50, 70)), 'gold', inst=QB, scale=.9, cage=.004), Part('grip', turned([(.0162, .058), (.0172, 0), (.0162, -.056)], e_gr, lo=2, lt=(0, .5, 1)), 'ivory', 'gold', inst=QB, scale=1.1, cage=.004), Part('pommel', turned(pom, e_p, lo=3, lt=(0, .18, .40, .57, .78, 1)), 'gold', 'ruby', inst=QB, cage=.005, scale=1.1)], **info(.085, .665))
_golden()
def _shard(id, y0, L, w, T, seed, emb_, mat, trim, xmat, rest, inf, chip=.0034):  # rough blades with a broken outline; the other side is the mirror image
    rows = np.array([0, .10, .21, .33, .44, .55, .66, .76, .85, .93, 1.]); r_ = np.random.default_rng(seed); jl, jr = (r_.uniform(-1, 1, len(rows)) for _ in range(2)); jl[1::2] = np.abs(jl[1::2]); jr[::2] = np.abs(jr[::2]); jl[0] = jr[0] = jl[-1] = jr[-1] = 0
    def fn(hi):
        t, q = axis(hi, 820, rows), axis(hi, 220, (-1, -.12, 1)); Tt, Q = mesh2(t, q); wl, wr = (np.maximum(w(t) + chip * np.interp(t, rows, j) * (1 - t) ** .3, 0) for j in (jl, jr))
        if hi: N = Lumps(seed + 5, .016); e_ = np.stack([0 * t, t * L, 0 * t], -1); g = np.minimum(1, t * 12) * np.minimum(1, (1 - t) * 10); wl = np.maximum(wl - .0014 * np.abs(N(e_)) * g, 0); wr = np.maximum(wr - .0014 * np.abs(N(e_ + [.3, 0, 0])) * g, 0)
        X = np.where(Q < 0, Q * wl[:, None], Q * wr[:, None]); Y = y0 + Tt * L; a = np.where(Q < -.12, (-.12 - Q) / .88, (Q + .12) / 1.12); r = Relief(Tt); e = np.where(Q < -.12, (Q + 1) * wl[:, None], (1 - Q) * wr[:, None])  # a = 0 on the ridge, 1 at the edge; e = metres from the edge
        if hi: emb_(r, Tt, Q, X, Y, a, e)
        z0 = T(Tt) * np.clip((1 - Tt) / .16, 0, 1) ** .7 * (1 - a) ** .85; z = np.maximum(z0 + r.e * (1 - a ** 8) * np.clip((1 - Tt) / .05, 0, 1), np.minimum(z0, .0010)); z[:, 0] = z[:, -1] = 0; z[-1] = 0; m = Shape(np.stack([X, Y, z], -1), grid_faces(*Q.shape), np.stack([X, Y], -1), r.heights(-.004, .004)); return m.flip()
    item(id, [Part('blade', fn, mat, trim, xmat, inst=HZ, glow=1, cage=.005, ang=60, scale=1.3)] + rest, **inf)
def _obsidian():
    y0, L = .076, .649; w = curve([0, .05, .25, .60, .82, .92, 1], [.0300, .0370, .0360, .0400, .0320, .0190, 0]); r_ = np.random.default_rng(12)
    vein = Ink(); main = [(.004, -.02)] + [(.0085 * (-1) ** i * r_.uniform(.4, 1.), y) for i, y in enumerate(np.linspace(.045, .600, 11))]; vein.stroke(main, [.0042, .0038, .0034, .0030, .0024, .0010], 1., 0, n=90)
    for i, (x, y) in enumerate(main[1:-1]):  # branches run to the edges
        for s in ((1, -1) if i % 3 == 1 else ((-1) ** i,)): l = r_.uniform(.034, .050); vein.stroke([(x, y), (x + s * l * .36, y + l * .34), (x + s * l * .56, y + l * .92), (x + s * l * .95, y + l * 1.25)], [.0026, .0021, .0014, .0003], 1., 0, n=26)
    def emb(r, t, q, X, Y, a, e):  # shell-shaped flakes struck from both edges, veins of light in the glass
        W = np.maximum(w(t), 1e-4); D = np.zeros_like(X)
        for s in (-1, 1):
            m = np.where(q < -.12, -1, 1) == s; g = np.random.default_rng(31 + s)
            for y in np.arange(.016, L - .01, .0390): yk = y0 + y + g.uniform(-.007, .007) + (.018 if s > 0 else 0); h, ry, c = g.uniform(.0026, .0042), g.uniform(.022, .030), g.uniform(.42, .62); d = np.hypot((e / W - c) / g.uniform(.58, .74), (Y - yk) / ry); D = np.maximum(D, m * h * np.clip(1 - d ** 2, 0, 1) + m * (d < 1) * .00016 * np.cos(d * 16))
            for y in np.arange(.004, L - .02, .0135): yk = y0 + y + g.uniform(-.003, .003); h, ry = g.uniform(.0008, .0016), g.uniform(.0062, .0094); d = np.hypot((e - .0030) / g.uniform(.0060, .0085), (Y - yk) / ry); D = np.maximum(D, m * (h + .0006) * np.clip(1 - d ** 2, 0, 1))
        h, d = vein.at(X, Y - y0); r.add(-D * (1 - .7 * sstep(2.2, 1., d))); r.add(-.0012 * sstep(1.5, .3, d)); r.tint(sstep(3.6, 1.1, d)); r.paint(sstep(1.05, .75, d))
    def e_g(r, t, a, R): r.add(.0030 * np.abs(np.cos(a * 2.5)) ** 1.5 * sstep(.05, .3, t) * sstep(1, .7, t)); r.add(.0014 * line(t - .92, .03))
    claw = lambda hi: sweep(lambda t: np.array([-.0220 - .0500 * t, .0740 + .0100 * np.sin(np.pi * t) + .0380 * t ** 2.2, 0]), lambda t: .0135 * (1 - t) ** .8 + .0004, hi, n=(130, 50), lo=((0, .35, .7, 1), 4), up=(0, 0, 1), squash=.8, emb=lambda r, t, a, s: r.add(-.0014 * np.abs(np.sin(s / .011 * np.pi)) ** 6))
    gem = lambda hi: turned([(.0001, .0), (.0090, -.0040), (.0135, -.0130), (.0090, -.0240), (.0001, -.0300)], lo=2, smooth=False, lt='pts', n=(60, 40))(hi).moved(T(0, -.0660, 0))
    ring = turned([(.0150, -.0500), (.0205, -.0550), (.0215, -.0640), (.0165, -.0720), (.0125, -.0740)], lambda r, t, a, R: r.add(.0022 * np.abs(np.cos(a * 3)) * sstep(0, .3, t) * sstep(1, .7, t)), lo=2, lt='pts', n=(80, 60))
    _shard('s_obsidian', y0, L, w, lambda t: .0090 * (1 - .45 * t), 5, emb, 'glass', 'dusk', 'violet', [Part('claw', claw, 'dark iron', inst=HX, cage=.004), Part('guard', turned([(.0100, .0880), (.0255, .0840), (.0275, .0730), (.0205, .0570), (.0150, .0505)], e_g, lo=3, lt=(0, .3, .6, .88, 1), sx=1.1, sz=.80), 'dark iron', inst=QB, cage=.005, scale=1.1), wrap_grip(mat='darkleather', name='grip', trim='dusk', pitch=.0165), Part('ring', ring, 'dark iron', inst=QB, cage=.004, scale=.8), Part('gem', gem, 'violet', inst=QB, glow=1, cage=.003, scale=.8, ang=20)], info(.085, .725))
_obsidian()
def _ember():
    y0, L = .072, .613; w = curve([0, .05, .40, .74, .84, .93, 1], [.0360, .0385, .0350, .0385, .0330, .0190, 0])
    def emb(r, t, q, X, Y, a, e):  # a crust of dark iron over a glowing core: plates with a net of hot cracks between them
        P = np.stack([X, Y, 0 * X], -1); wob = .0050 * Lumps(9, .034)(P); b, i = cracks(X + wob, Y + wob * .8, 23, (-.055, .055, y0 - .03, y0 + L + .03), 64); g = np.clip(.5 + .5 * Lumps(12, .11)(P), 0, 1); wide = .0009 + .0017 * g; r.add(.0020 * np.sqrt(np.clip(b / .0090, 0, 1)) + (hash1(i, 2) - .5) * .0016 - .0026); r.add(.00030 * Lumps(6, .014)(P)); r.add(-.0014 * sstep(wide * 1.6, 0, b)); hot = sstep(wide * 1.5, wide * .6, b); r.paint(hot); r.tint(sstep(wide * 4.2, wide * 1.2, b) * .85)
        lip = sstep(.0052, .0014, e + .0010 * Lumps(15, .02)(P)) * sstep(.05, .12, t); r.paint(lip); r.tint(sstep(.0105, .0045, e) * sstep(.05, .12, t) * .8)
    def e_g(r, t, a, R): r.add(.00040 * Lumps(3, .012)(np.stack([R * np.cos(a), t * .03, R * np.sin(a)], -1))); r.add(-.0016 * line(t - .30, .02)); r.add(-.0016 * line(t - .58, .02))
    guard = [(.0100, .0860), (.0300, .0845), (.0345, .0790), (.0340, .0690), (.0280, .0600), (.0200, .0540), (.0150, .0505)]; pom = [(.0150, -.0500), (.0200, -.0550), (.0290, -.0680), (.0300, -.0820), (.0220, -.0930), (.0001, -.0960)]
    def e_p(r, t, a, R): r.add(.00040 * Lumps(3, .012)(np.stack([R * np.cos(a), t * .04, R * np.sin(a)], -1))); d = np.hypot((t - .52) * .060, a * .030) / .0110; r.add(line(d - 1.15, .14, .0022)); r.paint(sstep(1.0, .8, d)); r.add(-.0010 * sstep(1, .8, d))
    _shard('s_ember', y0, L, w, lambda t: .0094 * (1 - .40 * t), 8, emb, 'scorched', 'hot iron', 'lava', [Part('guard', turned(guard, e_g, lo=3, lt=(0, .22, .42, .68, 1), sx=1.35, sz=.74), 'dark iron', inst=QB, cage=.005, scale=1.1), wrap_grip(mat='darkleather', trim=None), Part('pommel', turned(pom, e_p, lo=3, lt=(0, .14, .42, .66, .86, 1), sz=.85), 'dark iron', None, 'lava', inst=QB, cage=.005, scale=1.1)], info(.080, .685), chip=.0026)
_ember()

# ---------------------------------------------------------------- pole arms
def shaft(ys, r=.0145, mat='ash', name='shaft', **kw):  # a round pole in equal pieces that share one chart: ys = lower ends, all of the same length
    L = ys[1] - ys[0]; a = lambda y: (lambda hi: lathe([(r, y + L), (r, y)], hi, n=(260, 60), lt=(0, 1), lo=(2, 3), a0=0, a1=np.pi, smooth=False, emb=lambda R_, t, a, R: R_.add(.00035 * np.sin(a * 5 + 1.2 * np.sin(t * 9)) + .00025 * np.sin(a * 13 + 2 * np.sin(t * 14)))).moved(T(0, 0, 0)))
    return Part(name, a(ys[0]), mat, inst=[T(0, y - ys[0], 0) @ M for y in ys[:-1] for M in (ID, MX)], scale=.55, cage=.007, alone=1, **kw)
def band(y, h, r, mat='bronze', name='band', lo=3, emb=None, **kw):  # a ferrule round a pole
    return Part(name, turned([(r * .80, y + h / 2), (r, y + h * .40), (r, y - h * .40), (r * .80, y - h / 2)], emb or (lambda R_, t, a, R: (R_.add(.0016 * line(t - .16, .05)), R_.add(.0016 * line(t - .84, .05)), R_.add(-.0008 * line(t - .5, .05)))), lo=lo, lt=(0, .14, .86, 1), smooth=False, n=(80, 80)), mat, inst=QB, cage=.004, **kw)
def cloth_wrap(y0, y1, r, rs, **kw): return wrap_pole(y0, y1, r, rs, 'cloth', 'wrap', pitch=.0210, team=1, **kw)
def tails(y, r=.017, L=.135, s=0.):  # two loose ends of the wrapping
    f = lambda t: np.array([-(r - .0035 + .013 * np.sin(np.pi * min(t * 1.4, 1)) + .018 * t + .005 * (np.sin(t * 8 + s) - np.sin(s))), y - L * t, .002 + .020 * t + .006 * (np.sin(t * 6 + s) - np.sin(s))]); return Part('tails', lambda hi: ribbon(f, lambda t: np.array([.35, 0, 1.]), hi, half=.0120, lt=5), 'cloth', team=1, inst=TWO, scale=.9, cage=.007)
def _spear():
    y1, L = .905, .265; w = curve([0, .10, .34, .60, .80, 1], [.0120, .0250, .0365, .0305, .0180, 0])
    def emb(r, t, q, X, Y, W): r.add(.0042 * np.sqrt(np.clip(1 - (X / (.0090 * (1 - .75 * t))) ** 2, 0, 1)) * sstep(1.0, .8, t)); e = W - X; r.add(-.0010 * line(e - .0078, .0012) * sstep(.05, .2, t) * sstep(1., .93, t)); r.tint(sstep(.0074, .0064, e) * sstep(.03, .10, t)); r.add(scratches(X, Y, 4))
    def e_s(r, t, a, R): r.add(.0020 * line(t - .20, .024)); r.add(.0020 * line(t - .31, .024)); r.add(.0022 * line(t - .87, .035)); r.add(dome(np.hypot(a * .017, (t - .60) * .14) / .0046, .0030)); r.add(.0010 * np.clip(np.cos(a * 4), 0, 1) * sstep(.36, .42, t) * sstep(.84, .70, t))
    sock = [(.0060, .9320), (.0110, .9120), (.0145, .8800), (.0182, .8300), (.0205, .8030), (.0185, .7980), (.0138, .7970)]; butt = [(.0138, -.8020), (.0185, -.8040), (.0200, -.8090), (.0165, -.8400), (.0125, -.8900), (.0001, -.9550)]
    item('w_spear', [Part('blade', blade(L, y1, w, lambda t: .0070 * (1 - .4 * t), emb, lu=(0, .14, .34, .60, .82, 1), n=(300, 70)), 'steel', 'edge', inst=QB, glow=1, cage=.006, scale=1.6), Part('socket', turned(sock, e_s, lo=2, lt=(0, .24, .58, .88, .94, 1)), 'bronze', inst=QB, cage=.005, scale=1.2), shaft(np.linspace(-.82, .82, 5)), wrap_pole(-.085, .085, .0168, .0145), cloth_wrap(.700, .782, .0178, .0145), tails(.752), Part('butt', turned(butt, lambda r, t, a, R: (r.add(.0016 * line(t - .14, .03)), r.add(.0016 * line(t - .26, .03))), lo=2, lt=(0, .06, .42, 1)), 'bronze', inst=QB, cage=.010, scale=.8)], **info(.905, 1.17))
_spear()
def _trident():
    def prong(p, r0): c = spline(p); return lambda hi: sweep(lambda t: np.append(c(t), 0), lambda t: r0 * (1 - .34 * t), hi, n=(200, 50), lo=((0, .30, .62, 1), 4), up=(0, 0, 1), squash=.80, emb=lambda r, t, a, s: r.add(.0018 * line(t - .96, .014)))
    side = prong([(-.0040, .7760), (-.0580, .7900), (-.0960, .8350), (-.1040, .9000), (-.1020, .9720)], .0125)
    def head(hi):  # a quarter of a barbed point; it is used for all three prongs
        t, q = np.r_[0, axis(hi, 240, (0, .24, 1))], axis(hi, 80, 2, 0, 1); Tt, Q = mesh2(t, q); W = np.interp(Tt, [0, .24, 1], [.0270, .0225, 0]); X = Q * W; Y = .9600 + .1350 * Tt - .0260 * Q ** 1.5 * np.clip(1 - Tt / .24, 0, 1); r = Relief(Tt)
        if hi: r.add(-.0011 * line(W - X - .0062, .0012) * sstep(1., .92, Tt)); r.tint(sstep(.0058, .0048, W - X)); r.add(scratches(X, Y, 8))
        z0 = .0105 * (1 - .82 * Tt) * np.clip((1 - Tt) / .10, 0, 1) ** .7 * (1 - Q) ** .9; z = np.maximum(z0 + r.e * (1 - Q ** 6), np.minimum(z0, .0010)); z[:, -1] = 0; z[-1] = z[0] = 0; return Shape(np.stack([X, Y, z], -1), grid_faces(*Q.shape), np.stack([X, Y - .008 * (np.arange(len(t)) == 0)[:, None]], -1), r.heights(-.003, .005)).flip()  # the first row closes the back
    at = lambda x, y: T(x, y - .9600, 0); heads = [at(0, .9780) @ M for M in QB] + [at(s * .1020, .9350) @ M for s in (-1, 1) for M in QB]; heads = [M @ np.linalg.inv(heads[0]) for M in heads]
    def e_y(r, t, a, R): r.add(.0024 * line(t - .10, .03)); r.add(.0024 * line(t - .50, .03)); r.add(.0022 * line(t - .92, .025)); r.add(.0024 * np.clip(np.cos(a * 5), 0, 1) * sstep(.14, .20, t) * sstep(.46, .38, t))
    mid = lambda hi: sweep(lambda t: np.array([0, .800 + .200 * t, 0]), lambda t: .0118 * (1 - .30 * t), hi, n=(120, 50), lo=((0, 1), 4), up=(0, 0, 1), squash=.80, emb=lambda r, t, a, s: (r.add(.0016 * line(t - .13, .020)), r.add(.0016 * line(t - .22, .020))))
    yoke = [(.0090, .8200), (.0210, .8100), (.0310, .7880), (.0270, .7640), (.0195, .7480), (.0220, .7280), (.0195, .6900), (.0185, .6780), (.0138, .6765)]; butt = [(.0138, -.7700), (.0200, -.7720), (.0225, -.7820), (.0215, -.8050), (.0120, -.8230), (.0001, -.8280)]
    item('w_trident', [Part('head', lambda hi: head(hi).moved(at(0, .9780)), 'steel', 'edge', inst=heads, glow=1, cage=.008, ang=60, scale=1.6), Part('mid', mid, 'steel', inst=[ID], glow=1, cage=.005, ang=60, scale=.8), Part('side', side, 'steel', inst=HX, glow=1, cage=.005, ang=60, scale=.8), Part('yoke', turned(yoke, e_y, lo=3, lt=(0, .14, .32, .46, .62, 1), sz=.86), 'bronze', inst=QB, cage=.010, scale=1.1), shaft(np.linspace(-.79, .79, 5)), wrap_pole(-.085, .085, .0168, .0145), cloth_wrap(.575, .665, .0178, .0145), tails(.632, s=1.5), Part('butt', turned(butt, lo=2, lt=(0, .12, .55, 1)), 'bronze', inst=QB, cage=.010, scale=.8)], **info(.800, 1.113))
_trident()
def _maul():
    yc = .815; o8 = lambda A: lerp(np.cos(np.pi / 8) / np.cos((A + np.pi / 8) % (np.pi / 4) - np.pi / 8), 1., .22)  # eight sides, slightly rounded
    def head(hi):  # half of the head: a block along X that grows to the striking face
        t = axis(hi, 260, (0, .33, .73, .94, 1)); a = axis(hi, 260, 9, np.pi / 8, TAU + np.pi / 8); Tt, A = mesh2(t, a); R = np.interp(Tt, [0, .32, .335, .72, .735, .94, 1], [.0580, .0600, .0660, .0695, .0760, .0790, .0720]); r = Relief(Tt); X = -.1500 * Tt; f = o8(A)
        if hi:
            s = np.abs(X); r.add(.0024 * line(s - .0535, .0026), 1); r.add(.0024 * line(s - .1050, .0026), 1); b1 = sstep(.0510, .0525, s) * sstep(.1075, .1060, s); q, _ = rep(A * .070, .0550); lz = np.abs(q) / .0240 + np.abs(s - .0792) / .0215; r.add(.0036 * line(lz - 1, .11) * b1, 1); r.add(dome(np.hypot(q, s - .0792) / .0085, .0060) * b1, 1); b2 = sstep(.1085, .1100, s); r.tint(b2 * sstep(.1405, .1390, s)); q2, _ = rep(A * .076, .0299); r.add(dome(np.hypot(q2, s - .1245) / .0064, .0050), 1); r.add(.00028 * Lumps(4, .022)(np.stack([X, R * np.sin(A), R * np.cos(A)], -1)) * (1 - b2)); q3, _ = rep(A * .058, .0456, .5); r.add(.0030 * np.clip(1 - np.hypot(q3 / .0130, (s - .0250) / .0190) ** 2, 0, 1) ** .5 * (s < .046))
        P = np.stack([X, yc + R * f * np.cos(A), R * f * np.sin(A)], -1); return sheet(P, r, np.stack([A * .068, X], -1), np.stack([X, yc + 0 * X, 0 * X], -1), ishi=hi)
    def face(hi):  # the striking face
        u, a = axis(hi, 90, (0, .55, 1)), axis(hi, 200, 9, np.pi / 8, TAU + np.pi / 8); U, A = mesh2(u, a); R = .0726 * o8(A) * U; r = Relief(U)
        if hi: r.add(.0034 * line(U - .76, .05)); r.add(.0044 * np.clip(np.cos(A * 8), 0, 1) ** .7 * sstep(.26, .34, U) * sstep(.70, .40, U)); r.add(dome(U / .20, .0056)); r.add(.00030 * Lumps(5, .022)(np.stack([R * np.cos(A), R * np.sin(A), 0 * R], -1)))
        return sheet(np.stack([-.1492 - .0110 * (1 - U ** 2), yc + R * np.cos(A), R * np.sin(A)], -1), r, np.stack([U * np.sin(A), U * np.cos(A)], -1) * .070, ('d', -1, 0, 0), ishi=hi)
    top = [(.0001, .9440), (.0120, .9360), (.0200, .9160), (.0340, .8960), (.0360, .8540)]; sock = [(.0360, .7760), (.0350, .7360), (.0250, .7100), (.0205, .6880), (.0220, .6640), (.0205, .6550), (.0152, .6540)]; butt = [(.0152, -.3700), (.0230, -.3730), (.0245, -.3950), (.0150, -.4080), (.0001, -.4120)]
    item('w_maul', [Part('head', head, 'dark iron', 'bronze', inst=HX, cage=.008, ang=30, scale=1.2, glow=1), Part('face', face, 'dark iron', inst=HX, cage=.008, ang=30, scale=1.1, glow=1), Part('top', turned(top, lambda r, t, a, R: r.add(.0020 * line(t - .62, .03)), lo=2, lt=(0, .27, .60, 1)), 'bronze', inst=QB, cage=.010), Part('sock', turned(sock, lambda r, t, a, R: (r.add(.0022 * line(t - .32, .028)), r.add(.0020 * line(t - .85, .03))), lo=2, lt=(0, .31, .70, .90, 1)), 'bronze', inst=QB, cage=.005), shaft(np.linspace(-.40, .70, 4), .0160), wrap_pole(-.095, .095, .0182, .0160), wrap_pole(.235, .425, .0182, .0160, 'leather', 'grip2'), cloth_wrap(.560, .640, .0192, .0160), tails(.620, .0185, s=.6), Part('butt', turned(butt, lo=2, lt=(0, .135, .49, 1)), 'bronze', inst=QB, cage=.010, scale=.8)], **info(.735, .895, grip2=[0, .33, 0]))
_maul()
def _axe():
    yc = .735; hg = curve([0, .16, .46, .80, 1], [.0300, .0265, .0400, .1010, .1500])
    def half(hi):  # a quarter of the double axe: right blade, front side; from the eye out to the cutting edge
        u, v = axis(hi, 230, (0, .16, .34, .50, .66, .82, 1)), axis(hi, 330, (-1, -.70, -.25, .25, .70, 1)); U, V = mesh2(u, v); h_ = hg(U); edge = .1820 - .0560 * np.abs(V) ** 2.1; X = lerp(.0120, edge, U ** .92); Y = yc + V * h_ + .010 * U * V * np.abs(V); r = Relief(U); e = edge - X
        if hi:
            r.add(-.0012 * line(e - .0240, .0016)); r.tint(sstep(.0235, .0215, e)); g = (1 - np.abs(V)) * h_; r.add(.0022 * line(g - .0066, .0020) * (U > .14) * (e > .027), 0); s = np.hypot(X - .1030, Y - yc) / .0290; an = np.arctan2(Y - yc, X - .1030); r.add(dome(s / .34, .0044), 0); r.paint(sstep(1.36, 1.30, s)); r.add(.0030 * np.clip(np.cos(an * 6), 0, 1) ** .6 * sstep(.40, .50, s) * sstep(1.05, .70, s)); r.add(.0026 * line(s - 1.20, .10)); r.add(.00014 * Lumps(7, .025)(np.stack([X, Y, 0 * X], -1))); r.add(.0018 * line(X - .0330, .0022) + .0018 * line(X - .0400, .0022))
        z0 = np.interp(U, [0, .16, .80, 1], [.0170, .0110, .0058, 0]) * np.where(U < .12, 1, np.clip((1 - np.abs(V)) / .12, 0, 1) ** .5 if hi else (np.abs(V) < .999) * 1.); z = np.maximum(z0 + np.maximum(r.e, -.002) * (1 - U ** 10) * np.clip((1 - np.abs(V)) / .06, 0, 1), np.minimum(z0, .0010)); z[-1] = 0; z[:, 0] = z[:, -1] = 0
        m = sheet(np.stack([-X, Y, z], -1), None, np.stack([-X, Y], -1), ('d', 0, 0, 1), ishi=hi); m = m if hi else tips(m, len(v), (len(m.v) - len(v), len(m.v) - 1)); return Shape(m.v, m.f, m.uv, r.heights())
    eye = [(.0148, .8010), (.0205, .7990), (.0235, .7850), (.0222, .7350), (.0235, .6850), (.0205, .6710), (.0148, .6690)]; top = [(.0001, .9050), (.0065, .8740), (.0125, .8330), (.0180, .8100), (.0215, .8020), (.0190, .7960)]; butt = [(.0148, -.3870), (.0215, -.3900), (.0235, -.4120), (.0150, -.4260), (.0001, -.4300)]
    item('w_axe', [Part('blade', half, 'iron', 'steel', 'bronze', inst=QB, glow=1, cage=.012, ang=40, scale=1.5), Part('eye', turned(eye, lambda r, t, a, R: (r.add(.0020 * line(t - .16, .025)), r.add(.0020 * line(t - .84, .025))), lo=2, lt=(0, .10, .90, 1)), 'bronze', inst=QB, cage=.005, scale=.9), Part('spike', turned(top, lambda r, t, a, R: r.add(.0020 * line(t - .82, .02)), lo=2, lt=(0, .45, .90, 1)), 'bronze', inst=QB, cage=.004, scale=.9), shaft(np.linspace(-.42, .72, 4), .0155), wrap_pole(-.095, .095, .0178, .0155), wrap_pole(.225, .405, .0178, .0155, 'leather', 'grip2'), cloth_wrap(.560, .640, .0188, .0155), tails(.612, .0180, s=2.6), Part('butt', turned(butt, lo=2, lt=(0, .12, .48, 1)), 'bronze', inst=QB, cage=.010, scale=.8)], **info(.585, .885, grip2=[0, .315, 0]))
_axe()
def _sica():
    y0, L = .066, .372; c = spline([(0, y0), (.0020, y0 + .110), (.0230, y0 + .210), (.0660, y0 + .300), (.1200, y0 + .3600)]); W = curve([0, .10, .42, .62, .84, 1], [.0250, .0240, .0275, .0262, .0160, .0006])
    def fn(hi):
        t, q = axis(hi, 420, (0, .24, .44, .60, .76, .90, 1)), axis(hi, 110, (-1, -.35, 1)); Tt, Q = mesh2(t, q); p = c(t); d = nrm(c(t, 1)); w = W(Tt); X, Y = p[:, None, 0] + d[:, None, 1] * Q * w, p[:, None, 1] - d[:, None, 0] * Q * w; r = Relief(Tt); a = np.where(Q < -.35, (-.35 - Q) / .65, (Q + .35) / 1.35)
        if hi: r.add(.0016 * line(a, .10)); r.add(-.0012 * line((Q + .35) * w - .0088, .0032) * sstep(.80, .6, Tt)); r.add(-.0009 * line((1 - Q) * w - .0068, .0012) * sstep(1., .93, Tt)); r.add(scratches(Q * w, Tt * L, 8)); r.tint(sstep(.0064, .0054, (1 - Q) * w))
        z0 = .0060 * (1 - .45 * Tt) * np.clip((1 - Tt) / .14, 0, 1) ** .7 * (1 - a) ** .92; z = np.maximum(z0 + r.e * (1 - a ** 8), np.minimum(z0, .0010)); z[:, 0] = z[:, -1] = 0; z[-1] = 0; return Shape(np.stack([X, Y, z], -1), grid_faces(*Q.shape), np.stack([Q * w, Tt * L], -1), r.heights(-.003, .005)).flip()
    guard = [(.0060, .0790), (.0260, .0778), (.0310, .0725), (.0290, .0650), (.0200, .0560), (.0150, .0505)]; pom = [(.0150, -.0500), (.0190, -.0545), (.0190, -.0600), (.0265, -.0705), (.0245, -.0840), (.0130, -.0930), (.0001, -.0950)]
    item('w_sica', [Part('blade', fn, 'bronze', 'steel', inst=HZ, glow=1, cage=.005, scale=1.5), Part('guard', turned(guard, lambda r, t, a, R: (r.add(.0018 * line(t - .30, .03)), r.add(.0018 * line(t - .56, .03))), lo=3, lt=(0, .24, .44, .72, 1), sx=1.20, sz=.76), 'bronze', inst=QB, cage=.005, scale=1.2), wrap_grip(mat='leather', name='grip'), Part('pommel', turned(pom, lambda r, t, a, R: r.add(.0022 * np.abs(np.cos(a * 3)) * sstep(.22, .4, t) * sstep(1, .8, t)), lo=3, lt=(0, .10, .22, .46, .72, 1)), 'bronze', inst=QB, cage=.005, scale=1.1)], **info(.072, .426, .120))
_sica()

# ---------------------------------------------------------------- shields
def handle(name='handle', y=.070, z=-.045):  # upright bar for the fist, held by two iron straps
    bar = lambda hi: turned([(.0150, y + .004), (.0165, y * .6), (.0172, 0), (.0165, -y * .6), (.0150, -y - .004)], lambda r, t, a, R: r.add(.00030 * np.sin(a * 9) + .00025 * np.sin(a * 21)), lo=4, lt=(0, .5, 1), a1=np.pi)(hi).moved(T(0, 0, z)); return Part(name, bar, 'wood', inst=[ID, T(0, 0, z) @ Rot((0, 1, 0), np.pi) @ T(0, 0, -z)], scale=.7, cage=.004)
def _shield():
    RC, HA, H = .75, .47, .525; S_ = RC * HA; cyl = lambda s, y, off=0.: np.stack([(RC + off) * np.sin(s / RC), y + 0 * s, -RC + (RC + off) * np.cos(s / RC)], -1)
    def bend(m): v = m.v.copy(); v[:, 2], v[:, 0] = -RC + (RC + m.v[:, 2]) * np.cos(m.v[:, 0] / RC), (RC + m.v[:, 2]) * np.sin(m.v[:, 0] / RC); return Shape(v, m.f, m.uv, m.h)  # a flat thing laid on the curved board
    def corner(s, y, c=.050):  # pulls the corners of the board under the round corners of the rim
        ds, dy = np.abs(s) - (S_ - c), np.abs(y) - (H - c); m = (ds > 0) & (dy > 0); l = np.hypot(ds, dy); k = np.where(m & (l > c), c / np.maximum(l, 1e-9), 1); return np.where(m, np.sign(s) * (S_ - c + ds * k), s), np.where(m, np.sign(y) * (H - c + dy * k), y)
    fe = Ink()  # one wing: long feathers that rise round the free circle over the boss, gilded
    for i, (x0, y0, a, L, b_) in enumerate(((.112, .070, 82, .350, .26), (.130, .046, 68, .325, .27), (.140, .020, 53, .262, .25), (.146, -.008, 38, .205, .22), (.148, -.036, 23, .165, .18), (.144, -.062, 8, .140, .12))):
        a = AZ(a); d, q = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); o = np.array([x0, y0]); fe.stroke([o, o + d * L * .5 - q * b_ * L * .45, o + d * L - q * b_ * L * .10], np.array([.010, .0165, .0190, .0185, .0150, .0020]), 1., .45, n=44)
    ray = Ink(); [ray.stroke([(np.cos(AZ(a)) * .165, np.sin(AZ(a)) * .165), (np.cos(AZ(a)) * L, np.sin(AZ(a)) * L)], [w_, w_ * .75, .0006], 1., .4, n=16) for a, L, w_ in ((-90, .440, .0165), (-74, .330, .0115), (-58, .455, .0165), (-41, .330, .0115), (-24, .315, .0125))]
    def front(hi):
        s, y = axis(hi, 520, (-S_, -.3025, -.20, -.10, 0, .10, .20, .3025, S_)), axis(hi, 760, (-H, .050 - H, H - .050, H)); Sg, Y = mesh2(s, y); s2, y2 = corner(Sg, Y); P = cyl(s2, y2); r = Relief(Sg)
        if hi:
            a = np.abs(s2); free = np.hypot(a, y2 - .30); f = fe.at(a, y2)[0] * sstep(.135, .139, free); q = ray.at(a, y2)[0]; r.add(.0040 * f, 1); r.add(.0036 * q, 1); r.add(.0018 * line(free - .1420, .0024) , 1); e = np.minimum(S_ - a, H - np.abs(y2)); r.add(.0016 * line(e - .0400, .0026), 1); r.add(.0010 * line(e - .0500, .0014), 1)
            k = np.hypot(a - (S_ - .072), np.abs(y2) - (H - .072)) / .0150; r.add(dome(k / .6, .0040), 1); r.add(.0014 * line(k - 1, .12), 1)
            u, i = rep(s2, .0880, .5); r.add(-.0009 * line(np.abs(u) - .044, .0011) * (1 - np.clip(f + q, 0, 1))); r.add(.00025 * Lumps(9, .05)(P * [1, .25, 1]) + .00018 * Lumps(12, .012)(P))
        return sheet(P, r, np.stack([s2, y2], -1), np.array([0, 0, -RC]) + P * [0, 1, 0], ishi=hi, lo=-.003, hi=.006)
    def back(hi):  # half of the back: upright planks, held by battens; the hollow of the boss in the middle
        s, y = -axis(hi, 260, (0, .10, .20, .3025, S_)), axis(hi, 760, (-H, .050 - H, H - .050, H)); Sg, Y = mesh2(s, y); s2, y2 = corner(Sg, Y); P = cyl(s2, y2, -.0130); r = Relief(Sg)
        if hi: u, i = rep(s2, .0880, .5); r.add(-.0022 * line(np.abs(u) - .044, .0016)); r.add((hash1(i, 4) - .5) * .0008); r.add(.00045 * np.sin((s2 + .004 * np.sin(y2 * 9 + i)) * 900) + .00040 * np.sin((s2 + .006 * np.sin(y2 * 5 + i * 2)) * 330)); d = np.hypot(s2, y2); e = np.minimum(S_ - np.abs(s2), H - np.abs(y2)); r.paint(sstep(.0520, .0500, e)); r.add(.0016 * sstep(.0520, .0490, e)); q9, _ = rep(np.where(S_ - np.abs(s2) < H - np.abs(y2), y2, s2), .0130); r.add(-.0014 * line(e - .0440, .0010) + .0012 * dome(np.maximum(np.abs(q9) / .0044, np.abs(e - .0440) / .0014))); r.hole(sstep(.106, .101, d), .0060); r.add(.0030 * sstep(.130, .127, d) * sstep(.104, .107, d), 1); an, _ = rep(np.arctan2(y2, s2) * .1165, .1165 * TAU / 12); r.add(dome(np.hypot(an, d - .1165) / .0060, .0034), 1)
        return sheet(P, r, np.stack([s2, y2], -1), P + (P - np.array([0, 0, -RC])) * [1, 0, 1], ishi=hi)
    def batten(y0, hw=.0200, th=.0125, half_=S_ - .020):
        def fn(hi): s, k = -axis(hi, 260, (0, .15, half_ - .012, half_)), axis(hi, 40, 4, 0, 3); Sg, K = mesh2(s, k); y = y0 + np.interp(K, [0, 1, 2, 3], [-hw, -hw * .80, hw * .80, hw]); off = np.interp(K, [0, 1, 2, 3], [-.0120, -.0130 - th, -.0130 - th, -.0120]); off = lerp(off, -.0120, Sg <= -half_ + 1e-6); P = cyl(Sg, y, off); r = Relief(Sg); (r.add(.00045 * np.sin(y * 1100 + 3 * np.sin(s[:, None] * 12)) + 0 * Sg), r.add(dome(np.hypot(rep(Sg + .012, .088)[0], y - y0) / .0062, .0036), 1)) if hi else 0; return sheet(P, r, np.stack([Sg, y + (K - 1.5) * .004], -1), cyl(Sg, y0 + 0 * Sg, 0 * Sg), ishi=hi)
        return fn
    def rim(hi):  # a quarter of the bronze edging: from the middle of the top to the middle of the side
        c = .050; L1, L2, L3 = S_ - c, c * np.pi / 2, H - c; tot = L1 + L2 + L3; way = lambda l: np.where((l <= L1)[:, None], np.stack([l, H + 0 * l], -1), np.where((l <= L1 + L2)[:, None], np.stack([S_ - c + c * np.sin(np.clip((l - L1) / c, 0, np.pi / 2)), H - c + c * np.cos(np.clip((l - L1) / c, 0, np.pi / 2))], -1), np.stack([S_ + 0 * l, H - c - (l - L1 - L2)], -1))); nor = lambda l: (lambda a: np.stack([np.sin(a), np.cos(a)], -1))(np.clip((l - L1) / c, 0, np.pi / 2))
        l = axis(hi, 760, (0, .10, .20, L1, L1 + L2 / 2, L1 + L2, tot)); k = axis(hi, 40, (0, 1, 2, 3, 4), 0, 4); Lg, K = mesh2(l, k); p, n_ = way(l), nor(l); d = np.interp(K, [0, 1, 2, 3, 4], [-.0230, -.0190, .0060, .0045, -.0190]); off = np.interp(K, [0, 1, 2, 3, 4], [-.0026, .0075, .0050, -.0185, -.0108]) if not hi else PchipInterpolator([0, 1, 2, 3, 4], [-.0026, .0072, .0050, -.0180, -.0108])(K); s, y = p[:, None, 0] + n_[:, None, 0] * d, p[:, None, 1] + n_[:, None, 1] * d; P = cyl(-s, y, off); r = Relief(Lg); P[0, :, 0] = 0
        if hi: q, _ = rep(Lg - .012, .0480); r.add(dome(np.hypot(q, d + .0085) / .0062, .0040) * (K < 1.9)); r.add(-.0010 * line(d + .0175, .0012) * (K < 1.6))
        P[-1, :, 1] = 0; w = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[len(l) // 2], axis=0), axis=1))]; return sheet(P, r, np.stack([Lg, -w[None] + 0 * Lg], -1), np.stack([-(p[:, None, 0] - n_[:, None, 0] * .012) + 0 * K, p[:, None, 1] - n_[:, None, 1] * .012 + 0 * K, P[..., 2].mean(1, keepdims=True) + 0 * K], -1), ishi=hi)
    def plate(hi):  # a quarter of the square plate under the boss
        s, y = axis(hi, 170, (0, .080, .146)), axis(hi, 170, (0, .080, .150)); Sg, Y = mesh2(s, y); P = cyl(-Sg, Y, .0050); r = Relief(Sg); a, b_ = Sg, Y
        if hi: e = np.minimum(.146 - a, .150 - b_); r.add(.0026 * line(e - .0055, .0024)); r.add(-.0010 * line(e - .0115, .0014)); r.add(dome(np.hypot(a - .122, b_ - .126) / .0085, .0060)); r.add(.0030 * np.sqrt(np.clip(1 - np.hypot((a + b_ - .1960) / .024, (a - b_) / .046) ** 2, 0, 1)) * (np.hypot(a - .122, b_ - .126) > .0100)); r.add(.00030 * Lumps(4, .02)(P))
        return sheet(P, r, np.stack([-Sg, Y], -1), ('d', 0, 0, 1), t=.0050, sides='br', ishi=hi)
    def e_b(r, t, a, R):
        d = R / .125; r.add(.0030 * np.clip(np.cos(a * 8), -1, 1) * sstep(.30, .42, d) * sstep(.86, .72, d)); r.add(.0024 * line(d - .92, .025)); r.add(.0020 * line(d - .27, .022)); r.add(.0014 * line(d - .80, .016)); r.add(.00025 * Lumps(4, .02)(np.stack([R * np.cos(a), R * np.sin(a), 0 * R], -1)))
    boss = lambda hi: bend(lathe([(.0001, .0760), (.0170, .0745), (.0480, .0690), (.0800, .0560), (.1010, .0340), (.1130, .0150), (.1250, .0095), (.1260, .0040)], hi, n=(230, 200), lt=(0, .25, .537, .733, .90, 1), lo=(7, 4), a0=0, a1=np.pi / 2, emb=e_b).moved(np.array([[1., 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]])))
    foot = lambda hi: sheet(np.stack([np.stack([-.014 + 0 * axis(hi, 30, 3, 0, 1), .064 + .040 * axis(hi, 30, 3, 0, 1), np.interp(axis(hi, 30, 3, 0, 1), [0, .5, 1], [-.0560, -.0400, -.0150])], -1), np.stack([.014 + 0 * axis(hi, 30, 3, 0, 1), .064 + .040 * axis(hi, 30, 3, 0, 1), np.interp(axis(hi, 30, 3, 0, 1), [0, .5, 1], [-.0560, -.0400, -.0150])], -1)]), None, None, ('d', 0, 0, -1), t=.004, sides='tblr', ishi=hi)
    QY = [ID, MX, MY, MX @ MY]; px = (290, 430)
    item('shield', [Part('front', front, 'paint', 'gold', inst=[ID], team=1, cage=.007, slim=.0001, rect=(px[0], px[1], 4, 4), face=1), Part('back', back, 'plank', 'iron', 'darkleather', inst=HX, scale=.62, slim=.0001, cage=.008), Part('batten', batten(.290), 'plank2', 'iron', inst=[ID, MX, MY, MX @ MY], scale=.52, cage=.006), Part('rim', rim, 'bronze', inst=QY, scale=.72, cage=.006), Part('plate', plate, 'bronze', inst=QY, scale=.85, cage=.008), Part('boss', boss, 'bronze', inst=QY, scale=.95, cage=.006), handle(), Part('foot', foot, 'iron', inst=[ID, MY], scale=.8, cage=.004)], boss=.125)
_shield()
def _buckler():
    R0, zc = .260, lambda r: -r ** 2 / (2 * .46)
    Z = np.array([[1., 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]])  # +Y -> +Z
    def e_f(r, t, a, R):
        whirl = a - 5.2 * (R - .1); q = (whirl / (np.pi / 4)) % 1 - .5; w_ = .50 * sstep(.095, .135, R) * sstep(.246, .160, R); d = np.abs(q) / np.maximum(w_ * .72, 1e-3); r.add(.0040 * np.sqrt(np.clip(1 - d ** 2, 0, 1)) * (R > .10) * (R < .238), 1); r.add(-.0014 * line(q * R * .78, .0014) * (d < .8)); r.add(.0018 * line(R - .2330, .0022), 1); r.add(.0014 * line(R - .1120, .0020), 1); r.add(.00022 * Lumps(5, .03)(np.stack([R * np.cos(a), R * np.sin(a), 0 * R], -1)))
    pf = [(r_, zc(r_)) for r_ in (.0800, .1300, .1800, .2200, .2480)]; front = lambda hi: lathe(pf, hi, n=(300, 330), lt=(0, .5, 1), lo=(3, 5), a0=0, a1=np.pi / 2, emb=e_f, uvr=.165).moved(Z)
    rim = lambda hi: lathe([(.2420, zc(.242) + .0010), (.2480, zc(.248) + .0085), (.2590, zc(.259) + .0060), (.2620, zc(.262) - .0060), (.2520, zc(.252) - .0165), (.2430, zc(.243) - .0100)], hi, n=(80, 380), lt=(0, .22, .50, 1), lo=(5, 5), a0=0, a1=np.pi / 2, emb=lambda r, t, a, R: r.add(dome(np.hypot(rep(a * .252, .252 * np.pi / 2 / 6)[0], (t - .27) * .050) / .0062, .0040))).moved(Z)
    def e_k(r, t, a, R): k = sstep(0, .10, a) * sstep(np.pi / 2, np.pi / 2 - .10, a); r.add(.00035 * Lumps(3, .014)(np.stack([R * np.cos(a), R * np.sin(a), 0 * R], -1)) * k); r.add(-.0016 * line(R - .1500, .0016)); q, _ = rep(a * .150, .150 * np.pi / 2 / 15); r.add(.0014 * dome(np.maximum(np.abs(q) / .0050, np.abs(R - .1500) / .0017))); r.add(-.0014 * line(R - .2280, .0014)); q, _ = rep(a * .234, .0153); r.add(.0014 * dome(np.maximum(np.abs(q) / .0052, np.abs(R - .2340) / .0016))); r.hole(sstep(.092, .087, R), .0060); r.add(.0026 * line(R - .0960, .0040), 1)
    back = lambda hi: lathe([(r_, zc(r_) - .0110) for r_ in (.0400, .1000, .1600, .2100, .2460)], hi, n=(260, 260), lt=(0, .5, 1), lo=(3, 5), a0=0, a1=np.pi / 2, emb=e_k, uvr=.165).moved(Z).flip()
    hub = lambda hi: Shape([[0, 0, -.0095], [-.0600, 0, -.0095], [0, .0600, -.0095]], [[0, 1, 2, -1]], [[0, 0], [-.06, 0], [0, .06]])
    def e_b(r, t, a, R): d = R / .1000; r.add(.0024 * line(d - .90, .03)); r.add(.0020 * line(d - .34, .03)); r.add(.0026 * np.clip(np.cos(a * 8), 0, 1) ** .7 * sstep(.40, .48, d) * sstep(.80, .60, d)); r.add(dome(np.hypot(rep(a * .090, .090 * np.pi / 2 / 3)[0], (d - .90) * .100) / .0062, .0040))
    boss = lambda hi: lathe([(.0001, .0640), (.0160, .0625), (.0440, .0560), (.0680, .0400), (.0800, .0140), (.0980, -.0040), (.1010, -.0150)], hi, n=(220, 200), lt=(0, .30, .62, .84, 1), lo=(7, 4), a0=0, a1=np.pi / 2, emb=e_b).moved(Z)
    foot = lambda hi: sheet(np.stack([np.stack([x + 0 * axis(hi, 30, 3, 0, 1), .064 + .038 * axis(hi, 30, 3, 0, 1), np.interp(axis(hi, 30, 3, 0, 1), [0, .5, 1], [-.0560, -.0400, -.0170])], -1) for x in (-.013, .013)]), None, None, ('d', 0, 0, -1), t=.004, sides='tblr', ishi=hi)
    item('w_buckler', [Part('front', front, 'paint', 'gold', inst=SPIN, team=1, cage=.007, scale=1.), Part('rim', rim, 'bronze', inst=SPIN, scale=.8, cage=.010), Part('back', back, 'leather', 'iron', inst=SPIN, scale=.55, cage=.007), Part('hub', hub, 'void', void=1, inst=SPIN), Part('boss', boss, 'bronze', inst=SPIN, scale=.95, cage=.012), handle(), Part('foot', foot, 'iron', inst=[ID, MY], scale=.8, cage=.004)], boss=.100)
_buckler()
