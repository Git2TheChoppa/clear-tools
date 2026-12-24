# What Saturnalia gives away: the felt cap of the freed, a crown of holly and a sword of ice. They are baked into a small atlas of their own (see build.py, only=...), so that the
# textures of the big kit stay exactly as they are; the game puts both atlases on one picture when it starts.
import numpy as np
from parts import *
from helmets import tie
from weapons import QB, HX, HZ, turned, wrap_grip, oval, info, cracks, _shard, knapped
from tint import MATS, mix as tint_mix
MATS.update({'felt': dict(base='#93391d', cav='#431508', edge='#c0703e', rough=.94, rcav=.98, metal=0, var=.13), 'thread': dict(base='#e6d3ac', cav='#a07a4a', edge='#fff2d6', rough=.86, rcav=.95, metal=0, var=.06), 'wool': dict(base='#dccdb0', cav='#8f7752', edge='#f7efdc', rough=.95, rcav=.98, metal=0, var=.09),
    'holly': dict(base='#28602f', cav='#0b2210', edge='#63a058', rough=.27, rcav=.60, metal=0, var=.20), 'hollyvein': dict(base='#7fae5a', cav='#2c5226', edge='#b4d68a', rough=.34, rcav=.60, metal=0, var=.08), 'berry': dict(base='#d8141c', cav='#5c0508', edge='#ff7a68', rough=.16, rcav=.45, metal=0, var=.06), 'calyx': dict(base='#2a1210', cav='#120605', edge='#4a2a22', rough=.6, rcav=.9, metal=0, var=.05),
    'ice': dict(base='#63b6e8', cav='#2374b0', edge='#dcf5ff', rough=.13, rcav=.24, metal=0, var=.10), 'deep ice': dict(base='#125598', cav='#08305c', edge='#86d0f4', rough=.13, rcav=.24, metal=0, var=.16), 'frost': dict(base='#eef9ff', cav='#b2d6ea', edge='#ffffff', rough=.72, rcav=.8, metal=0, var=.05), 'icelight': dict(base='#ffffff', cav='#e4f8ff', edge='#ffffff', rough=.3, rcav=.4, metal=0, var=.03),
    'silver': dict(base='#cfd6df', cav='#3c434f', edge='#ffffff', rough=.24, rcav=.62, metal=1, var=.05), 'white leather': dict(base='#e9e2d4', cav='#8d8069', edge='#fffdf6', rough=.60, rcav=.88, metal=0, var=.07)})
fold_az = lambda az: np.pi - np.abs(np.mod(np.asarray(az, float), TAU) - np.pi)

# ---------------------------------------------------------------- pileus: soft felt, its tip leans over to the left; the edge is rolled up and shows the undyed wool inside. Not its own mirror image, so it is kept whole
def _pileus():
    ax = spline([(0, 1.690, .050), (.000, 1.736, .050), (.004, 1.782, .046), (.016, 1.824, .039), (.038, 1.853, .031), (.064, 1.861, .025)]); rad = curve([0, .10, .26, .42, .57, .70, .81, .90, .96, 1.], [1., 1.035, 1.03, .93, .77, .60, .43, .28, .165, 0.]); kx, kz = .0985, .1085
    low = azc([0, 45, 90, 135, 180], [1.7075, 1.6990, 1.6830, 1.6650, 1.6570]); rim = lambda az: low(fold_az(az))
    def pos(s, az, off=0.):  # s = 0 at the edge .. 1 at the tip
        s, az = np.broadcast_arrays(np.asarray(s, float), np.asarray(az, float)); c, d = ax(s), nrm(ax(s, 1)); X = nrm(np.array([1., 0, 0]) - d * d[..., :1]); Z = nrm(np.array([0, 0, 1.]) - d * d[..., 2:]); b = az - 1.5 * np.pi  # b = 0 on the side to which the tip leans
        soft = 1 + (.030 * np.sin(2 * az + .8) + .022 * np.sin(3 * az + 2.1)) * np.clip(s * 3, 0, 1) - .16 * np.exp(-((s - .63) / .085) ** 2) * np.exp(-(np.sin(b / 2) / .42) ** 2) + .05 * np.exp(-((s - .48) / .08) ** 2) * np.exp(-(np.sin(b / 2) / .50) ** 2)  # soft hollows, and the fold where it bends over
        r = (rad(s) * soft)[..., None]; P = c - X * (np.sin(az) * kx)[..., None] * r + Z * (np.cos(az) * kz)[..., None] * r; P[..., 1] += (rim(az) - 1.690) * np.clip(1 - s, 0, 1) ** 2; o = nrm(P - c + 1e-9); return P + o * np.asarray(off, float)[..., None] if np.ndim(off) else P + o * off
    def cap(hi):
        s = axis(hi, 300, (0, .12, .26, .40, .52, .63, .74, .85, .94, 1.)); a = axis(hi, 420, 19, 0, TAU); U, A = mesh2(s, a); P = pos(U, A); r = Relief(U); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]; far = (L[-1] - L)[:, None]; th = (A - np.pi) * .52; uv = np.stack([far * np.sin(th), far * np.cos(th)], -1)
        if hi:
            Q = np.stack([np.sin(A) * .1, U * .22, np.cos(A) * .1], -1); g = np.clip(U * 8, 0, 1) * np.clip((1 - U) * 9, 0, 1); r.add((.0011 * Lumps(31, .046)(Q) + .00050 * Lumps(32, .0125)(Q)) * g); r.add(.00034 * Lumps(33, .0034)(Q))
            for k, w in ((np.pi * .5, 1), (np.pi * 1.5, 1), (0., 1), (np.pi, 1)):  # four gores, sewn together: a groove with stitches of pale thread across it
                d = np.angle(np.exp(1j * (A - k))) * .1 * np.maximum(rad(U), .05); r.add(-.0017 * line(d, .0016) * g); r.add(.0011 * (line(d - .0052, .0036) + line(d + .0052, .0036)) * g); q, _ = rep(U * L[-1], .0125); r.add(.0017 * dome(np.hypot(d / .0056, q / .0021)) * (U > .03) * (U < .90), 1)
        return sheet(P, r, uv, (0, 1.72, .045), ishi=hi)
    def e_roll(r, t, a, s): Q = np.stack([np.cos(a) * .012, np.sin(a) * .012, s], -1); r.add(.0013 * Lumps(34, .0160)(Q) + .00065 * Lumps(35, .0060)(Q)); r.add(-.0011 * line(np.angle(np.exp(1j * (a - 1.2))), .22))
    edge = lambda t: pos(.004, np.pi - .03 + (TAU + .06) * t, .0030) - [0, .0030, 0]
    roll = lambda hi: sweep(edge, lambda t: .0162, hi, n=(700, 60), lo=(23, 7), up=(0, 1, 0), squash=.92, emb=e_roll)
    skull = lambda az: np.stack([-.0540 * np.sin(az), 1.712 + 0 * az, .050 + .066 * np.cos(az)], -1); top = lambda az: np.stack([-.0030 * np.sin(az), 1.748 + 0 * az, .050 + .0030 * np.cos(az)], -1); lip = lambda az: pos(0 * az, az, -.0020) - [0, .0085, 0]
    def under(hi): m = inside('dark', (lip, skull, top), lw=17, a0=0., a1=TAU, inst=[ID]).fn(hi); q = m.v[m.f[:, :4]]; return m if np.cross(q[:, 1] - q[:, 0], q[:, 3] - q[:, 0])[:, 1].mean() < 0 else m.flip()  # (what is seen from below)
    item('h_pileus', [Part('cap', cap, 'felt', 'thread', inst=[ID], cage=.010, scale=1.15), Part('roll', roll, 'wool', inst=[ID], cage=.007, scale=.80), Part('dark', under, 'void', inst=[ID], void=2, ang=150)], open=1, hair=1, whole=1)
_pileus()

# ---------------------------------------------------------------- holly: broad glossy leaves with spines, berries, and a gilded cone over each temple
def spiny(L, wd, hi, lt=(0, .22, .36, .55, .70, 1), wt=(.13, 1., .56, .92, .42, 0.), thick=.0011, curl=.16):
    t, q = axis(hi, 130, lt), axis(hi, 70, (-1, 0, 1)); Tt, Q = mesh2(t, q); lt, wt = np.array(lt), np.array(wt); w = np.interp(Tt, lt, wt); k = np.clip(np.searchsorted(lt, Tt, side='right') - 1, 0, len(lt) - 2); u = (Tt - lt[k]) / (lt[k + 1] - lt[k])
    if hi: w = np.maximum(w - .10 * np.sin(np.pi * u) * (Tt > .02), .0)
    w = w * wd; y = Q * w; r = Relief(Tt); wave = np.interp(Tt, lt, [0, 1, -.7, .9, -.6, .5])  # the points stand up, the bays between them dip
    if hi:
        r.add(.0015 * np.exp(-(y / .0012) ** 2) * sstep(1, .85, Tt), .9); d = np.abs(y); ph = (Tt * L - d * .75) / (.17 * L); r.add(.0006 * np.exp(-((ph - np.round(ph)) * .17 * L / .0010) ** 2) * sstep(.0010, .0030, d) * sstep(1, .8, np.abs(Q)), .7); r.add(.0007 * np.sqrt(np.clip(1 - (2 * (ph - np.floor(ph)) - 1) ** 2, 0, 1)) * sstep(.0010, .0040, d) * sstep(1., .75, np.abs(Q)))
    base = np.stack([y, Tt * L, -.0042 * (1 - np.abs(Q)) * (w / wd) + curl * wd * wave * Q ** 2 + .10 * L * (Tt - .3) ** 2 * np.sign(Tt - .3)], -1); return lens(base, thick, r, np.stack([y, Tt * L], -1), ('d', 0, 0, 1), hi)
def _holly():
    way = lambda az: np.array([-.0900 * np.sin(az), azc([0, 50, 95, 150, 180], [1.7180, 1.7100, 1.6970, 1.6800, 1.6730])(az), .053 + (.1050 if np.cos(az) > 0 else .1090) * np.cos(az)]); out_ = lambda az: nrm(np.array([-np.sin(az) / .0975, 1., np.cos(az) / .112]) * [1, .10, 1] * [1, 1, 1]); r = np.random.default_rng(24); Ms, Bs, Cs = [], [], []; n = 9
    for i in range(n):
        az = AZ(np.interp(i, [0, n - 1], [172, 15])); p, o = way(az), nrm(out_(az) * [1, .4, 1]); d = nrm(way(az - .02) - way(az + .02)); up = nrm(np.cross(o, d)); up = up * np.sign(up[1]); k = np.interp(i, [0, 2, n - 3, n - 1], [.72, .95, 1.05, .98])
        for j, (a, tilt, off) in enumerate(((56, 10, .0030), (-36, 24, .0020), (12, 34, .0075))):
            if j == 2 and i in (0, 7): continue  # (room for the cone)
            a = AZ(a + r.uniform(-12, 12)); s = k * r.uniform(.90, 1.10) * (1. if j < 2 else .88); y = d * np.cos(a) + up * np.sin(a); t = AZ(tilt + r.uniform(-8, 10)); y2 = y * np.cos(t) + o * np.sin(t); z2 = o * np.cos(t) - y * np.sin(t); M = place(p + o * off + d * (.007 * j), y2, z2 + up * r.uniform(-.45, .30)); M[:3, :3] *= s; Ms.append(M)
    for az, e in ((9, .0150), (66, .0170), (118, .0150)):  # three clusters of berries on each side
        p, o = way(AZ(az)), out_(AZ(az)); d = nrm(way(AZ(az) - .02) - way(AZ(az) + .02)); up = nrm(np.cross(o, d)); up = up * np.sign(up[1])
        for x, y, z in ((-.0095, -.0050, 0), (.0085, -.0062, .0010), (.0005, .0095, .0020)): Bs.append(place(p + o * (e + z) + d * x + up * y, o + d * x * 18 + up * y * 18, d))
    az = AZ(38); p, o = way(az), out_(az); d = nrm(way(az - .02) - way(az + .02)); Cs.append(place(p + o * .0150 + np.array([0, .0040, 0]), nrm(np.array([-.42, 1., .20])), o))
    def e_cone(r, t, a, R): v = t * .056; q, i = rep(v, .0088); w, _ = rep(a / TAU * 8 + .5 * (i % 2), 1.); k = np.hypot(w / .56, (q + .0010) / .0058); r.add(.0044 * np.clip(1 - k ** 2, 0, 1) ** .6 * (1 + .5 * q / .0088)); r.add(-.0010 * sstep(.8, 1.1, k))
    cone = lambda hi: lathe([(.0001, .0520), (.0068, .0470), (.0125, .0360), (.0158, .0220), (.0150, .0080), (.0085, .0005), (.0001, -.0010)], hi, n=(150, 170), lt='pts', lo=(7, 8), emb=e_cone)
    berry = lambda hi: lathe([(.0001, .0094), (.0066, .0070), (.0094, .0004), (.0066, -.0062), (.0001, -.0080)], hi, n=(50, 50), lt=(0, .30, .62, 1), lo=(4, 6), emb=lambda r, t, a, R: (r.add(-.0012 * sstep(.13, .03, t)), r.tint(sstep(.11, .06, t))))
    stem = lambda hi: sweep(lambda t: way(AZ(lerp(176, 4, t))), lambda t: lerp(.0060, .0040, t), hi, n=(220, 20), lo=(9, 3), emb=lambda r, t, a, s: r.add(.0008 * np.cos(s / .013 * TAU + 3 * a)))
    item('h_holly', [rigid('leaf', lambda hi: spiny(.0760, .0235, hi), Ms, 'holly', trim='hollyvein', scale=1.55, cage=.0060, ang=75), rigid('berry', berry, Bs, 'berry', trim='calyx', scale=1.5, cage=.0035, ang=150), rigid('cone', cone, Cs, 'gold', scale=1.3, cage=.006, ang=120), Part('stem', stem, 'bark' if 'bark' in MATS else 'leather', scale=.45, cage=.004, ang=150)] + tie(1.6720, -.0640), open=1, hair=1)
_holly()

# ---------------------------------------------------------------- icicle: a blade of clear ice that grows out of a cluster of crystals; frost on its edges, light caught in the flaws inside
def _icicle():
    y0, L = .074, .624; w = curve([0, .05, .22, .48, .72, .87, .95, 1], [.0290, .0385, .0400, .0350, .0290, .0190, .0100, 0]); g_ = np.random.default_rng(5)
    flaw = Ink()  # sheets of broken light inside: long slanting splinters, denser near the hilt
    for y in np.r_[.030, .085, .135, .200, .262, .335, .405, .480]: s = g_.choice((-1, 1)); x = g_.uniform(-.010, .010); l = g_.uniform(.040, .085); flaw.stroke([(x, y), (x + s * l * .10, y + l * .55), (x + s * l * .06, y + l)], [.0004, .0034, .0024, .0003], 1., 0, n=24).stroke([(x + s * .004, y + l * .30), (x + s * .015, y + l * .62)], [.0022, .0003], .8, 0, n=12)
    air = [(g_.uniform(-.016, .016), g_.uniform(.03, L * .80), g_.uniform(.0011, .0030)) for _ in range(34)]  # small bubbles
    cell = lambda X, Y: cracks(X * 1.9 + .0030 * np.sin(Y * 90), Y * .62, 77, (-.095, .095, y0 * .62 - .03, (y0 + L) * .62 + .03), 34)  # the flaws part the ice into long clear blocks; every block has a blue of its own
    def depth(D, get): x, yy = D['pos'][:, 0], D['pos'][:, 1]; y = np.clip((yy - y0) / L, 0, 1); k = np.clip(1 - np.abs(x) / np.maximum(w(y), .006), 0, 1); i = cell(x, yy)[1]; return tint_mix(get('ice'), get('deep ice'), np.clip(1.25 * k ** .7 - .55 + 1.30 * hash1(i, 4) + .20 * D['big'], 0, 1) * sstep(1.04, .60, y))
    def emb(r, t, q, X, Y, a, e):  # long flat faces as the drip built them up, ring after ring; the edge is broken and white with frost
        P = np.stack([X, Y, 0 * X], -1); b, i = cell(X, Y); r.add((.0016 * hash1(i, 1) - .0008) * sstep(0, .0040, b) * sstep(1., .7, a)); r.add(-.0007 * sstep(.0016, 0, b) * sstep(1., .8, a)); r.paint(.80 * sstep(.0013, .0004, b) * hash1(i, 6)); r.add(.00050 * np.cos((Y + .10 * np.abs(X) + .003 * Lumps(41, .05)(P)) / .0165 * TAU) * sstep(1., .6, a)); h, d = flaw.at(X, Y - y0); r.add(-.0010 * sstep(1.3, .4, d)); r.paint(sstep(1.25, .55, d))
        for x, y, k in air: u = np.hypot(X - x, (Y - y0 - y) * .75) / k; r.add(.0005 * dome(np.minimum(u, 1))); r.paint(.75 * sstep(1.05, .75, u) * sstep(.35, .70, u))
        n = Lumps(42, .012)(P); n2 = Lumps(43, .0035)(P); fr = sstep(.0068 + .0030 * n, .0018 + .0014 * n, e) ; low = sstep(.12, .0, t + .035 * n); k = np.maximum(fr, low); r.add(.00042 * n2 * k); r.tint(np.clip(k * (1 + .35 * n2), 0, 1))
    def spike(x, y, z, a, b, l, rad): d = nrm(np.array([np.sin(a), np.cos(a), np.sin(b)])); return lambda hi: sweep(lambda t: np.array([x, y, z]) + d * l * t, lambda t: rad * (1 - t) ** .85 * (1 - .35 * np.exp(-(t / .08) ** 2)) + .0003, hi, n=(120, 60), lo=((0, .16, .55, 1), 5), up=(0, 0, 1), emb=lambda r, t, a, s: (r.add(.0007 * np.abs(np.cos(a * 2.5))), r.tint(.8 * sstep(.22, .0, t) + sstep(.80, 1., t))))
    def e_g(r, t, a, R): r.add(.0024 * line(t - .42, .030)); r.add(-.0010 * line(t - .34, .014)); r.add(-.0010 * line(t - .50, .014)); r.add(.0018 * np.abs(np.cos(a * 4)) ** 2 * sstep(.5, .6, t) * sstep(.95, .8, t))
    def e_p(r, t, a, R): r.add(.0022 * np.abs(np.cos(a * 4)) ** 1.4 * sstep(.05, .2, t) * sstep(1, .75, t))
    guard = [(.0100, .0890), (.0285, .0870), (.0370, .0800), (.0370, .0700), (.0300, .0595), (.0205, .0535), (.0135, .0525)]
    gem = lambda hi: turned([(.0001, .0), (.0110, -.0030), (.0200, -.0120), (.0195, -.0225), (.0115, -.0330), (.0001, -.0420)], lambda r, t, a, R: (r.add(.0005 * np.cos(a * 6)), r.tint(.8 * sstep(.62, 1., t))), lo=2, smooth=False, lt='pts', n=(90, 60))(hi).moved(T(0, -.0620, 0))
    claw = turned([(.0135, -.0522), (.0205, -.0530), (.0235, -.0620), (.0225, -.0710), (.0150, -.0740)], e_p, lo=3, lt='pts', n=(80, 60))
    _shard('s_icicle', y0, L, w, lambda t: .0125 * (1 - .50 * t), 9, emb, 'ice', 'frost', 'icelight', [Part('spikes', spike(-.0185, .0760, .0040, -.40, .10, .112, .0100), 'ice', 'frost', inst=QB, glow=1, cage=.004, scale=1., ang=60, kin=[spike(-.0290, .0745, .0020, -.80, .06, .072, .0082)]), Part('guard', turned(guard, e_g, lo=4, lt=('k', (0, 1, 2, 3, 4, 5, 6)), sx=oval(1.22, .0540, .0640), sz=oval(.80, .0540, .0640)), 'silver', inst=QB, cage=.005, scale=1.1), wrap_grip(mat='white leather', name='grip', trim='silver', pitch=.0180), Part('claw', claw, 'silver', inst=QB, cage=.005, scale=.9), Part('gem', gem, 'ice', 'frost', inst=QB, glow=1, cage=.004, scale=.9, ang=50)], info(.085, .697), chip=.0026, facet=.0060, bites=(knapped(13, .010, .050, .0024), knapped(18, .010, .050, .0024)), paint=depth)
_icicle()

IDS = ['h_pileus', 'h_holly', 's_icicle']  # what build.py leaves out of the big kit
