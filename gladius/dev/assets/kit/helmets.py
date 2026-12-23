# The nine helmets, modelled in place on the figure in its bind pose (x <= 0 is built, the other half is a mirrored copy).
import numpy as np
from parts import *
from tint import mix as tint_mix

# ---------------------------------------------------------------- murmillo: broad brim, pierced visor, angular crest with a full plume
def _murmillo():
    b = Bowl((0, 1.650, .046), .113, .124, .131, .117, [(0, 71), (30, 74), (62, 83), (95, 92), (130, 104), (180, 111)], full=.02)
    width = curve(AZ([0, 35, 75, 110, 145, 180]), [.074, .079, .082, .080, .086, .094]); rise = curve(AZ([0, 35, 75, 110, 145, 180]), [.004, -.006, -.022, -.028, -.028, -.022])
    vis = Mask([1.712, 1.690, 1.660, 1.640, 1.600, 1.560, 1.532, 1.512, 1.494], [.108, .109, .1115, .1120, .1090, .1020, .0985, .1040, .1190], [.170, .172, .179, .184, .190, .190, .190, .198, .216], keel=.015, kw=1.05)
    def e_bowl(r, th, A, P):
        up = b.up(th, A); s = A * .118; hgt = curve([0, .45, 1.1, np.pi], [.052, .036, .028, .027])(A)  # the brow band rises to a point over the face
        r.add(.0032 * sstep(hgt + .0045, hgt - .001, up)); r.add(line(up - hgt, .0024, .0034), 1); r.add(line(up - .0068, .0020, .0026), 1); y = up - (hgt + .0068) / 2
        r.add(.0034 * wave_band(s - .034, y, .0165) * sstep(.23, .27, A), 1); d = np.hypot(s, up - .0265) / .0195; an = np.arctan2(s, up - .0265)
        r.add(dome(d / .40, .0070), 1); r.add(.0046 * np.clip(np.cos(an * 8), 0, 1) ** .6 * sstep(.46, .56, d) * sstep(1.06, .66, d), 1); r.add(line(up - (hgt + .010), .0018, -.0010)); r.add(.00022 * Lumps(4, .016)(P))
    def e_brim(r, d, A, s, v, W):  # laurel: a stem with pairs of leaves
        m = (d < .95); q, _ = rep(s, .0245); y = v - W * .52; k = Ink()
        for o in (-1, 0, 1): k.leaf(-.0125 + o * .0245, .001, .50, .0215, .0056, 1., .45, .15).leaf(-.0125 + o * .0245, -.001, -.50, .0215, .0056, 1., .45, -.15)
        r.add(.0034 * k.at(q, y)[0] * m, 1); r.add(line(y, .0011, .0020) * m, 1); r.add(line(v - W * .24, .0018, .0022) * m, 1); r.add(line(v - W * .80, .0018, .0022) * m, 1)
    def visor(hi):
        ys = np.array([0, .14, .28, .44, .62, .80, .92, 1.]); aw = AZ([0, 11, 25, 42, 60, 84, 112]); u, az = axis(hi, 260, ys), axis(hi, 320, aw); U, A = mesh2(u, az); yt = below_brim(b, width, rise, vis, az, np.interp(az, AZ([0, 40, 80, 112]), [1.700, 1.694, 1.664, 1.642])); yb = np.interp(az, AZ([0, 30, 70, 112]), [1.492, 1.496, 1.512, 1.532]); y = yt + (yb - yt) * U; P = vis.pos(A, y); r = Relief(U); s = az_len(P); up = P[..., 1]
        if hi:
            ex, ey = s - .0465, up - 1.6410 - .20 * (s - .0465); bb = np.interp(ex, [-.036, 0, .036], [.0215, .0215, .0125]); k = np.hypot(ex / .0355, ey / bb); ring = (k - 1) * .022; r.add(line(ring - .0036, .0036, .0046) * (1 + .35 * sstep(-.004, .010, ey)), 1); inside_ = sstep(.0005, -.0015, ring); j = np.floor(ey / .0086 + .5); gx, _ = rep(ex + .5 * .0100 * (j % 2), .0100); gy = ey - j * .0086; r.add(-.0020 * inside_); r.hole(sstep(1.14, .90, np.hypot(gx, gy) / .0041) * sstep(-.0008, -.0026, ring), .0032)
            r.add(.0036 * sstep(.0064, .0050, s), 1); q, _ = rep(up, .0170); r.add(dome(np.hypot(q, s) / .0038, .0030) * (up < 1.69), 1)  # band over the ridge, with rivets
            z = np.clip(s / .108, 0, 1); top, bot = 1.6090 - .060 * z ** 1.35, 1.5330 + .016 * z ** 1.6; ins = np.minimum(np.minimum(top - up, up - bot), s - .0078); q, i = rep(s - .0100, .0130); sl = np.hypot(np.abs(q) / .0040, np.maximum(0, .0058 - ins) / .0040); on = (s > .0100) * (s < .0100 + 7 * .0130) * (ins > 0)
            r.add(-.0016 * sstep(0, .0015, ins)); r.hole(sstep(1.10, .84, sl) * on, .0034); r.add(line(ins, .0021, .0040) * (s > .006) * (s < .112), 1)
            h = np.hypot(s - .134, up - 1.612) / .0190; an = np.arctan2(s - .134, up - 1.612); r.add(dome(h / .40, .0070), 1); r.add(line((h - .86) * .0190, .0021, .0034), 1); r.add(.0030 * np.clip(np.cos(an * 7), 0, 1) * sstep(.44, .52, h) * sstep(.80, .66, h), 1); v = (1 - U) * (yt - yb); r.add(line(v - .0030, .0038, .0044), 1); r.add(line(v - .0130, .0017, .0020), 1)
        return sheet(P, r, np.stack([s[len(u) // 2] + 0 * U, y], -1), (0, 1.6, -.2), t=.004, sides='br', ishi=hi)
    def nape(hi):
        az = axis(hi, 160, 6, AZ(102), np.pi); u = axis(hi, 60, 3); U, A = mesh2(u, az); I = b.pos(b.rim(A) + .02, A, -.007); drop = np.interp(A, AZ([102, 130, 180]), [.106, .092, .072]); fl = sstep(AZ(100), AZ(135), A); P = I + np.stack([-np.sin(A) * (.012 * fl - .010 * (1 - fl)) * U ** 2, -drop * U, np.cos(A) * .030 * U ** 2], -1); r = Relief(U)
        if hi: v = U * drop; r.add(line(v - drop + .003, .0038, .0040), 1); r.add(line(v - drop + .013, .0016, .0018), 1); r.add(-.0014 * line(v - drop + .032, .0022)); r.add(-.0014 * line(v - drop + .045, .0022))
        return sheet(P, r, None, (0, 1.6, .02), t=.004, sides='b', ishi=hi)
    B, Tp = over_bowl(b, 49, -98, -.010), spline([(.180, 1.824), (.150, 1.8340), (.100, 1.8400), (.035, 1.8350), (-.035, 1.8130), (-.098, 1.7690), (-.133, 1.6990)])
    def e_fin(r, V, W, s, v): L = s[:, -1:]; fr = np.minimum(s, L - s); m = np.minimum(sstep(.0120, .0145, v), sstep(.0120, .0145, fr)); r.add(.0034 * sstep(.0118, .0095, np.minimum(v, fr)), 1); r.add(.0034 * scales(s, v, .0240) * m)
    fin_ = lambda hi: fin(B, Tp, lambda V, W: lerp(.0130, .0215, V ** .8) * (1 - .25 * sstep(.75, 1, W)), hi, e_fin, lu=(0, .20, 1), lw=8, bulge=.30, n=(90, 380))
    PB = lambda w: Tp(w) * 1. + np.stack([0 * w, 0 * w - .003], -1); PT = spline([(.198, 1.880), (.168, 1.9200), (.104, 1.9430), (.028, 1.9430), (-.058, 1.9160), (-.130, 1.8560), (-.166, 1.7780), (-.168, 1.7120)])
    def e_plume(r, V, W, s, v): r.add(strands(s, V)); r.add(-.003 * sstep(.90, 1, V))
    plume = lambda hi: fin(PB, PT, lambda V, W: lerp(.0270, .0110, sstep(.30, 1, V)) * (1 - .30 * np.abs(2 * W - 1) ** 5), hi, e_plume, lu=(0, .30, 1), lw=16, jag=.0050, seed=5, n=(120, 460), sides='blr', crown=.16)
    cols, edge = hem([(visor, AZ([0, 11, 25, 42, 60, 84, 112])), (nape, np.linspace(AZ(102), np.pi, 6))]); waist = lambda az: np.where((az < 1.96)[:, None], vis.pos(az, np.interp(az, AZ([0, 30, 70, 112]), [1.5180, 1.5210, 1.5360, 1.5540]), -.0085), np.stack([-.099 * np.sin(az), 1.548 + 0 * az, .046 + .124 * np.cos(az)], -1)); deep = lambda az: np.stack([-.062 * np.sin(az), 1.585 + 0 * az, .050 + .075 * np.cos(az)], -1)
    item('h_murmillo', [Part('bowl', lambda hi: bowl(b, hi, e_bowl, lu=6, lw=11), 'plate', 'gold'), Part('brim', lambda hi: brim(b, hi, width, rise, e_brim, lw=12), 'plate', 'gold', cage=.009), Part('visor', visor, 'plate', 'gold', scale=1.5), Part('nape', nape, 'plate', 'gold', scale=.8), Part('fin', fin_, 'plate', 'gold', scale=1.1), Part('plume', plume, 'hair', scale=.9, team=1, cage=.012), inside('dark', (edge, waist, deep), cols)], open=0, hair=0)
_murmillo()

# ---------------------------------------------------------------- secutor: a polished egg with two small sunken eyes, a low fin and a flared neck guard
def _secutor():
    low = curve(AZ([0, 40, 80, 120, 180]), [1.487, 1.489, 1.500, 1.504, 1.500]); b = Loft([(1.672, .1110, .129, .131), (1.640, .1100, .135, .129), (1.610, .1050, .141, .121), (1.580, .0970, .145, .110), (1.552, .0895, .147, .103), (1.530, .0885, .150, .110), (1.510, .1040, .162, .146), (1.486, .1400, .188, .222)], 1.786, low, keel=lambda y: .0120 * sstep(1.700, 1.655, y) * sstep(1.505, 1.55, y), kw=.75)
    line_ = [(0, 1.6640), (.022, 1.6735), (.050, 1.6870), (.088, 1.6980), (.119, 1.6920), (.1385, 1.6710), (.1435, 1.6400), (.1330, 1.6000), (.1130, 1.5620), (.1020, 1.5300), (.1050, 1.5080)]; rim = Ink().stroke([(-.022, 1.6735)] + line_, .0030, n=90); sp_ = spline(line_)(np.linspace(0, 1, 300)); top_, side_ = sp_[:np.argmax(sp_[:, 0])], sp_[np.argmax(sp_[:, 0]):]
    plate_ = Region(lambda x, y: (y < np.interp(np.abs(x), top_[:, 0], top_[:, 1], right=0)) & (x < np.interp(y, side_[::-1, 1], side_[::-1, 0], left=.105)), -.02, .20, 1.46, 1.74, .0005, 2); eye = lambda x, y: np.hypot(x - .0420, y - 1.6440)
    sunk = lambda t, A, *k: -.0065 * np.exp(-(eye(A * .1265, b.pos(t, A)[..., 1]) / .0260) ** 2)  # eye sockets, also in the game mesh
    def emb(r, t, A, P, s=None):  # the same drawing on both charts: x = way round the head, y = height
        x, y = A * .1265, P[..., 1]; d = plate_.d(x, y); r.add(.0020 * sstep(.0010, -.0010, d)); r.add(.0030 * rim.at(x, y)[0], 1); r.add(-.0014 * line(d - .0055, .0014) * (y > 1.51)); r.add(.0034 * line(d + .0100, .0055) * sstep(1.645, 1.663, y) * sstep(.112, .09, x))  # a brow under the line
        ring = eye(x, y) - .0145; r.add(.0030 * line(ring - .0026, .0022)); r.add(.0016 * line(ring - .0068, .0013), 1); r.hole(sstep(.0004, -.0010, ring), .0060)
        for i in range(3): cx, cy = .0640 + i * .0135, 1.5860 + i * .0040; u, v = (x - cx) * .42 + (y - cy) * .907, (x - cx) * .907 - (y - cy) * .42; c = np.hypot(v, np.maximum(np.abs(u) - .0115 + i * .0012, 0)) / .0026; r.add(.0016 * line((c - 1.7) * .0026, .0017)); r.hole(sstep(1.12, .84, c), .0034)  # gills
        h = np.hypot(x - .1420, y - 1.6560) / .0110; r.over(0 * r.e, dome(h, .0050) * (h < 1), 1); v = y - b.low(A); r.add(line(v - .0026, .0032, .0036) * (t > 1), 1); r.add(-.0012 * line(v - .0150, .0014) * (t > 1)); r.add(.00004 * Lumps(8, .014)(P))
    cu = lambda pts: spline(pts); base = cu([(.160, 1.688), (.143, 1.726), (.100, 1.765), (.046, 1.777), (-.012, 1.763), (-.062, 1.719), (-.082, 1.650)]); top = cu([(.180, 1.690), (.166, 1.748), (.122, 1.806), (.058, 1.8310), (-.014, 1.817), (-.082, 1.762), (-.106, 1.664)])
    def e_fin(r, V, W, s, v): L = s[:, -1:]; r.add(.0018 * sstep(.0066, .0050, v), 1); r.add(-.0010 * line(v - .0090, .0013)); r.add(-.0009 * line(v - .0180, .0012) * sstep(.04, .07, np.minimum(s, L - s)))
    fin_ = lambda hi: fin(base, top, lambda V, W: (.0024 + .0110 * V ** 1.4) * (.45 + .55 * np.sin(np.pi * np.clip(W * .94 + .03, 0, 1)) ** .6), hi, e_fin, lu=(0, .45, 1), lw=10, n=(70, 420))
    fz = AZ([0, 11, 19, 28, 41, 56, 73, 92, 113, 135, 157, 180]); face = lambda hi: loft_ring(b, hi, emb, lu=(1, 1.10, 1.17, 1.26, 1.40, 1.58, 1.76, 1.88, 2), lw=fz, off=sunk); rim0, edge = hem([(face, fz)])[1], lambda az: b.pos(1.90, az, -.012); deep = lambda az: np.stack([-.058 * np.sin(az), 1.585 + 0 * az, .050 + .075 * np.cos(az)], -1)
    item('h_secutor', [Part('cap', lambda hi: loft_cap(b, hi, emb, lu=7, lw=fz, off=sunk), 'steel', 'gold', scale=1.05, slim=.0002), Part('face', face, 'steel', 'gold', scale=1.15, cage=.012, slim=.0002), Part('fin', fin_, 'steel', 'gold', scale=1.1), inside('dark', (rim0, edge, deep), fz)], open=0, hair=0)
_secutor()

# ---------------------------------------------------------------- hoplite: full-face bronze helmet, almond eyes, long nose guard, high crest with a tail
def _hoplite():
    low = curve(AZ([0, 14, 30, 48, 68, 90, 112, 145, 180]), [1.482, 1.472, 1.480, 1.506, 1.536, 1.546, 1.536, 1.512, 1.504]); b = Loft([(1.672, .1085, .127, .131), (1.640, .1080, .135, .131), (1.610, .1045, .143, .125), (1.580, .0965, .150, .115), (1.550, .0880, .155, .108), (1.525, .0850, .159, .113), (1.505, .0870, .163, .130), (1.470, .0940, .172, .156)], 1.786, low, keel=lambda y: .010 * sstep(1.690, 1.655, y), kw=.60)
    nose = lambda y: np.interp(y, [1.5735, 1.5760, 1.582, 1.592, 1.610, 1.630, 1.655], [0, .0085, .0125, .0145, .0125, .0112, .0125]); gap = lambda y: np.interp(y, [1.465, 1.500, 1.540, 1.575, 1.600, 1.622, 1.636, 1.638], [.0072, .0076, .0092, .0150, .0190, .0180, .0165, 0])
    def opening(x, y):
        x = np.abs(x); u, v = (x - .0445) * np.cos(.24) + (y - 1.6405) * np.sin(.24), -(x - .0445) * np.sin(.24) + (y - 1.6405) * np.cos(.24); eye = np.abs(v + .0010 * (u / .032)) < .0138 * np.clip(1 - np.abs(u / .0325) ** 2.1, 0, 1) ** .85; return (eye | (x < gap(y))) & ~(x < nose(y))
    op = Region(opening, -.03, .12, 1.46, 1.70, .0003, 1.4); brow = Ink().stroke([(.003, 1.6500), (.012, 1.6600), (.034, 1.6700), (.062, 1.6680), (.088, 1.6560), (.104, 1.6440)], [.0018, .0036, .0044, .0040, .0032, .0016], n=60).spiral(.1105, 1.6520, .0115, .0022, -2.2, 1.35, (.0022, .0014)); swirl = Ink().stroke([(.020, 1.5080), (.040, 1.5180), (.060, 1.5400), (.070, 1.5660), (.0620, 1.5850)], [.0014, .0026, .0030, .0028, .0020], n=50).spiral(.0530, 1.5830, .0110, .0018, .10, 1.4, (.0024, .0013)).spiral(.0830, 1.5490, .0105, .0018, 3.3, -1.4, (.0024, .0013)).stroke([(.0630, 1.5430), (.0700, 1.5400), (.0750, 1.5430)], [.0014, .0022, .0022]).leaf(.0600, 1.5400, -.35, .021, .0052, 1., .4, -.2).leaf(.0700, 1.5650, .75, .024, .0054, 1., .4, .15).leaf(.0480, 1.5260, 2.35, .020, .0050, 1., .4, .2)
    rec = lambda U, A, s, P: -.0085 * sstep(.0010, -.0055, op.d(s, P[..., 1])) + .0035 * sstep(.0050, -.0020, s - nose(P[..., 1])) * (P[..., 1] < 1.665) * (P[..., 1] > 1.573)
    def emb(r, t, A, P, s=None):
        x, y = A * .1270 if s is None else s, P[..., 1]; r.add(.0016 * sstep(1.6835, 1.6865, y)); r.add(.0030 * line(y - 1.6810, .0026), 1)  # the skull stands proud of the face: a ridge all round
        if s is None: r.add(.0016 * line(y - 1.6900, .0014)); d = np.hypot(P[..., 0], 0); r.add(.00006 * Lumps(8, .012)(P)); return
        d = op.d(x, y); r.add(.0040 * line(d - .0034, .0026), 1); r.hole(sstep(.0002, -.0012, d), .0030); r.add(.0044 * brow.at(x, y)[0], 1); r.add(.0036 * swirl.at(x, y)[0], 1); v = y - b.low(A); r.add(.0036 * line(v - .0028, .0032) * (x > gap(np.minimum(y, 1.5)) + .002), 1); r.add(.0018 * line(v - .0110, .0014) * (A > .5)); q, _ = rep(x, .0200); r.add(dome(np.hypot(q, v - .0180) / .0030, .0024) * (A > 1.0)); r.add(.00006 * Lumps(8, .012)(P))
    w0 = lambda pts: spline(pts); base = w0([(.128, 1.7830), (.092, 1.8060), (.040, 1.8130), (-.015, 1.8010), (-.066, 1.7690), (-.104, 1.7200), (-.125, 1.6550), (-.132, 1.5900)]); mid = w0([(.142, 1.7980), (.100, 1.8260), (.040, 1.8340), (-.022, 1.8210), (-.080, 1.7850), (-.122, 1.7300), (-.144, 1.6590), (-.151, 1.5900)]); PT = w0([(.196, 1.8560), (.136, 1.8950), (.050, 1.9110), (-.038, 1.8950), (-.114, 1.8490), (-.168, 1.7730), (-.193, 1.6820), (-.192, 1.5820), (-.180, 1.4960)]); PB = w0([(.140, 1.7950), (.098, 1.8230), (.040, 1.8310), (-.021, 1.8180), (-.079, 1.7820), (-.121, 1.7270), (-.143, 1.6570), (-.151, 1.5850), (-.176, 1.5000)])
    def e_hold(r, V, W, s, v): L = s[:, -1:]; q, i = rep(s, .0170); H = v[-1:] ; r.add(.0020 * sstep(.0045, .0030, v), 1); r.add(.0020 * sstep(.0045, .0030, H - v), 1); r.add(.0026 * dome(np.maximum(np.abs(q) / .0062, np.abs(v - H * .5) / .0048), 1.) , 1); r.add(.0016 * sstep(.006, .0045, np.minimum(s, L - s)), 1)
    hold = lambda hi: fin(base, mid, lambda V, W: .0105 + .0020 * V, hi, e_hold, lu=(0, 1), lw=9, n=(50, 420), bulge=.35, sides='tblr')
    def e_hair(r, V, W, s, v): r.add(strands(s, V, 11, .0155, .0044, .0040, .20)); r.add(-.003 * sstep(.92, 1, V))
    hair = lambda hi: fin(PB, PT, lambda V, W: lerp(.0265, .0100, sstep(.25, 1, V)) * (1 - .30 * np.abs(2 * W - 1) ** 5) * sstep(1.06, .80, W), hi, e_hair, lu=(0, .32, 1), lw=17, jag=.0050, seed=8, n=(110, 520), sides='blr', crown=.16)
    stilt = lambda hi: fin(over_loft(b, .16, -.42, -.006), w0([(.074, 1.8110), (.040, 1.8180), (-.010, 1.8050), (-.040, 1.7870)]), lambda V, W: .0065 + .004 * V ** 2, hi, None, lu=2, lw=4, n=(20, 60), bulge=.4, sides='lr')
    rim0, edge = lambda az: b.pos(2., az, -.0030), lambda az: b.pos(1.93, az, -.010 - .016 * sstep(1.0, .3, az)); deep = lambda az: np.stack([-.058 * np.sin(az), 1.585 + 0 * az, .050 + .075 * np.cos(az)], -1); fw = AZ([0, 4.0, 8, 15, 24, 33, 44, 58, 75, 95, 116, 137, 158, 180])
    item('h_hoplite', [Part('cap', lambda hi: loft_cap(b, hi, emb, lu=6, lw=fw), 'bronze', 'gold', scale=.95), Part('face', lambda hi: loft_ring(b, hi, emb, lu=(1, 1.12, 1.21, 1.34, 1.50, 1.70, 1.88, 2), lw=fw, off=rec, n=(300, 520)), 'bronze', 'gold', scale=1.35, cage=.012), Part('stilt', stilt, 'bronze', 'gold', scale=.6), Part('hold', hold, 'gold', scale=1.), Part('hair', hair, 'hair', scale=.9, team=1, cage=.012), inside('dark', (rim0, edge, deep), fw)], open=0, hair=0)
_hoplite()

# ---------------------------------------------------------------- centurion: brow band, hinged cheek guards, segmented neck guard, crest from side to side
CHEEK = Mask([1.690, 1.660, 1.630, 1.600, 1.570, 1.545, 1.515], [.103, .1035, .1040, .1020, .0960, .0880, .0790], [.158, .162, .168, .177, .181, .180, .175])
def _centurion():
    b = Bowl((0, 1.655, .046), .1115, .121, .128, .115, [(0, 71), (40, 74), (72, 84), (90, 88), (106, 90), (130, 101), (180, 108)], full=.02); z0 = .038
    leafs = Ink(); [leafs.leaf(-.012 + o * .024, .0008, .46, .0215, .0056, 1., .45, .12).leaf(-.012 + o * .024, -.0008, -.46, .0215, .0056, 1., .45, -.12) for o in (-1, 0, 1)]
    def e_bowl(r, th, A, P):
        up = b.up(th, A); s = A * .118; H = curve([0, .40, .9, np.pi], [.052, .038, .031, .029])(A); r.add(.0030 * sstep(H + .0040, H - .0010, up)); r.add(line(up - H, .0024, .0034), 1); r.add(line(up - .0060, .0022, .0028), 1); q, _ = rep(s - .034, .024); m = sstep(.24, .28, A); y = up - (H + .0060) / 2; r.add(.0036 * leafs.at(-q, y)[0] * m, 1); r.add(line(y, .0012, .0018) * m, 1)
        d = np.hypot(s, up - .0280) / .0190; an = np.arctan2(s, up - .0280); r.add(dome(d / .44, .0074), 1); r.add(line((d - .60) * .0190, .0014, .0024), 1); r.add(.0040 * np.clip(np.cos(an * 6), 0, 1) ** .6 * sstep(.68, .76, d) * sstep(1.12, .80, d), 1)
        for i in range(3): r.add(.0024 * line(up - (.050 + i * .0135), .0036) * sstep(AZ(112), AZ(150), A))  # ridges over the nape
        for sg in (1,): u = P[..., 1] - 1.727; r.add(.0030 * line(np.hypot(P[..., 0] + .060, 0 * u) - 0, .0001) * 0)
        r.add(.00005 * Lumps(4, .016)(P))
    width = curve(AZ([0, 30, 55, 76]), [.036, .034, .024, .003]); rise = curve(AZ([0, 30, 55, 76]), [.002, .000, -.004, -.004])
    def e_peak(r, d, A, s, v, W): r.add(line(v - W * .55, .0018, .0022) * (d < .95), 1)
    peak = lambda hi: brim(b, hi, width, rise, e_peak, lw=7, lu=(0, .94), camber=.004, bead=.0046, n=(30, 200), a1=AZ(76))
    prof = [(-.002, .004), (.007, .030), (.0030, .0305), (.0150, .056), (.0105, .0565), (.030, .078), (.054, .088)]; pk = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(prof), axis=0).T))]
    def e_neck(r, v, A, s, L):
        q, _ = rep(s, .040)
        for i, e in enumerate((pk[1], pk[3], pk[6])): r.add(.0026 * line(v - e + .0024, .0026), 1 if i == 2 else 0); r.add(dome(np.hypot(q, v - e + .0105) / .0032, .0026), 1)
        r.tint(sstep(pk[6] - .0062, pk[6] - .0046, v))
    neck = lambda hi: collar(b, hi, prof, AZ(100), np.pi, e_neck, lw=7, n=(200, 280))
    fr = curve([0, .12, .26, .44, .58, .72, .88, 1], AZ([52, 54, 54, 38, 37, 25, 24, 36])); re = curve([0, .15, .40, .70, .9, 1], AZ([90, 93, 92, 85, 72, 52]))
    def e_cheek(r, U, W, x, y, e, P):
        r.add(.0030 * sstep(.0052, .0038, e), 1); r.add(-.0014 * line(e - .0075, .0015)); cy = 1.5930; d = np.hypot(x + .002, y - cy) / .0150; r.add(dome(d / .62, .0064), 1); r.add(line((d - .84) * .0150, .0015, .0028), 1); k = Ink()
        for i in range(4): k.stroke([(.004 + i * .004, cy - .019), (.010 + i * .0065 - .006, cy - .030 - i * .003), (.004 + i * .006 - .012, cy - .043 - i * .0035)], [.0020, .0032, .0012], n=24)
        r.add(.0030 * k.at(x, y)[0] * sstep(.005, .008, e), 1); hg = np.maximum(np.abs(x) / .0200, np.abs(y - 1.6680) / .0062); r.add(.0034 * sstep(1.1, .9, hg) * (.6 + .4 * np.cos(x * TAU / .0082)), 1)
    chk = lambda hi: cheek(CHEEK, fr, re, 1.6760, 1.5180, hi, e_cheek, lu=(0, .14, .30, .46, .60, .76, .90, 1), lw=4)
    ax = np.array([[0, 0, -1., 0], [0, 1, 0, 0], [1, 0, 0, z0], [0, 0, 0, 1]]); ph = lambda w, a: np.radians(a) * np.asarray(w, float); arc = lambda a, ox, oy: (lambda w: np.stack([(b.rs + ox) * np.sin(ph(w, a)), b.C[1] + (b.top + oy) * np.cos(ph(w, a))], -1)); quarter = [ID, MX, T(0, 0, z0) @ MZ @ T(0, 0, -z0), MX @ T(0, 0, z0) @ MZ @ T(0, 0, -z0)]
    def e_box(r, V, W, s, v): H = v[-1:]; q, _ = rep(s - .008, .016); r.add(.0024 * sstep(.0050, .0036, v), 1); r.add(dome(np.hypot(q, v - .0125) / .0042, .0034), 1); r.add(.0016 * line(v - .0200, .0014), 1)
    box = lambda hi: fin(arc(76, -.004, -.006), arc(74, .022, .024), lambda V, W: .0115 + .0025 * V, hi, e_box, lu=2, lw=7, n=(50, 240), bulge=.3, sides='tr').moved(ax)
    def e_hair(r, V, W, s, v): r.add(strands(s, V, 21, .0150, .0044, .0030, .20, -.004)); r.add(-.003 * sstep(.92, 1, V))
    hair = lambda hi: fin(arc(75, .019, .021), arc(83, .112, .116), lambda V, W: lerp(.0225, .0100, sstep(.10, 1, V)) * (1 - .25 * W ** 6), hi, e_hair, lu=(0, .35, 1), lw=11, jag=.0045, seed=4, n=(110, 330), sides='br', crown=.14, lc=1).moved(ax)
    item('h_centurion', [Part('bowl', lambda hi: bowl(b, hi, e_bowl, lu=6, lw=11), 'steel', 'gold', scale=1.05, cage=.015), Part('peak', peak, 'steel', 'gold', cage=.008), Part('neck', neck, 'steel', 'gold', cage=.008), lining('neckin', neck, pin='bl'), inside('dark', (lambda az: b.pos(b.rim(az) - .02 + .12 * sstep(AZ(98), AZ(112), az), az, -.005 - .004 * sstep(AZ(98), AZ(112), az)), lambda az: b.pos(b.rim(az) - .5, az, -.012))), Part('cheek', chk, 'steel', 'gold', scale=1.45, cage=.009), lining('cheekin', chk), Part('box', box, 'steel', 'gold', scale=1.1, inst=quarter, cage=.008), Part('hair', hair, 'hair', scale=1., team=1, inst=quarter, cage=.012)], open=1, hair=0)
_centurion()

# ---------------------------------------------------------------- gallic: tall cone with embossed bands, swept-back wings, round cheek guards
def _gallic():
    low = curve(AZ([0, 35, 62, 84, 108, 140, 180]), [1.6930, 1.6910, 1.6760, 1.6600, 1.6480, 1.6180, 1.6040]); b = Loft([(1.7000, .1120, .1225, .1290), (1.6600, .1125, .1240, .1290), (1.6000, .1110, .1240, .1270)], [(0, 1.8620), (.110, 1.8570), (.240, 1.8420), (.420, 1.8150), (.610, 1.7830), (.790, 1.7480), (.930, 1.7200), (1, 1.7000)], low)
    curl = Ink().spiral(0, .0002, .0102, .0014, .5, 1.45, (.0026, .0013)).stroke([(.0092, .0048), (.0118, -.0062), (.0182, -.0092)], [.0026, .0025, .0009], n=20)
    def emb(r, t, A, P, s=None):
        x, y = A * .118, P[..., 1]; R = np.hypot(P[..., 0], P[..., 2] - .046); v = y - b.low(A); r.add(.0032 * line(v - .0030, .0034) * (v < .012), 1); H = curve([0, .35, .8, np.pi], [1.7520, 1.7420, 1.7340, 1.7330])(A)  # the brow band rises in front
        r.add(.0032 * sstep(H + .0020, H - .0020, y) * sstep(1.6985, 1.7010, y)); r.tint(sstep(H + .0010, H - .0010, y) * sstep(1.6995, 1.7005, y)); r.add(line(y - H, .0024, .0036), 1); r.add(line(y - 1.7005, .0022, .0032), 1); q, i = rep(x, .0320); sg = np.where(i % 2, 1., -1.); r.add(.0044 * curl.at(q * sg, (y - (1.7005 + H) / 2) * sg)[0], 1)
        r.add(.0030 * sstep(1.8010, 1.7985, y) * sstep(1.7785, 1.7810, y)); r.tint(sstep(1.8015, 1.8000, y) * sstep(1.7780, 1.7795, y)); r.add(line(y - 1.8000, .0020, .0030), 1); r.add(line(y - 1.7795, .0020, .0030), 1); q, _ = rep(A * .0660, .01296); r.add(dome(np.hypot(q, y - 1.7897) / .0050, .0040), 1)
        r.tint(sstep(1.8340, 1.8355, y)); r.add(.0032 * line(y - 1.8345, .0026), 1); r.add(-.0010 * line(y - 1.8200, .0014)); r.add(.00012 * Lumps(5, .012)(P))
    knob = lambda hi: lathe([(.0001, 1.8920), (.0070, 1.8890), (.0105, 1.8820), (.0090, 1.8745), (.0065, 1.8690), (.0110, 1.8635), (.0180, 1.8560)], hi, n=(110, 60), lt=(0, .22, .46, .72, 1), lo=(5, 4), a0=0, a1=np.pi, C=(0, 0, .046))
    fr = curve([0, .15, .30, .48, .66, .84, 1], AZ([54, 56, 53, 39, 33, 27, 40])); re = curve([0, .15, .40, .70, .9, 1], AZ([92, 95, 94, 86, 72, 54]))
    def e_cheek(r, U, W, x, y, e, P):
        r.add(.0030 * sstep(.0052, .0038, e), 1); r.add(-.0014 * line(e - .0075, .0015))
        for cx, cy, R in ((-.0015, 1.6150, .0135), (-.0060, 1.5790, .0135), (-.0020, 1.5470, .0105)): d = np.hypot(x - cx, y - cy) / R; r.add(dome(d / .58, .0068), 1); r.add(line((d - .86) * R, .0017, .0030), 1)
        hg = np.maximum(np.abs(x) / .0200, np.abs(y - 1.6500) / .0062); r.add(.0034 * sstep(1.1, .9, hg) * (.6 + .4 * np.cos(x * TAU / .0082)), 1)
    chk = lambda hi: cheek(CHEEK, fr, re, 1.6600, 1.5180, hi, e_cheek, lu=(0, .16, .33, .50, .66, .84, 1), lw=4)
    bb = Bowl((0, 1.7040, .046), .1115, .1235, .1280, .1, [(0, 90), (180, 90)]); bb.pos = lambda th, az, off=0.: b.pos(1.96, az, off); bb.rim = lambda az: 0 * np.asarray(az)
    def e_neck(r, v, A, s, L): r.add(.0032 * line(v - L + .0030, .0034), 1); r.add(-.0014 * line(v - L + .0120, .0016)); r.add(.0022 * line(v - .0160, .0040)); r.add(.0022 * line(v - .0290, .0040))
    neck = lambda hi: collar(bb, hi, [(-.002, -.002), (.004, .020), (.013, .042), (.034, .060), (.052, .066)], AZ(112), np.pi, e_neck, lw=6, n=(130, 240))
    W0 = np.array([-.1160, 1.7050, .0520]); out = lambda a, c: -(.004 + .34 * np.maximum(a, 0) + .20 * np.maximum(c, 0) + .25 * np.maximum(c, 0) ** 2); at = lambda a, c, dx=0.: W0 + np.array([out(a, c) + dx, c, -a])
    def quill(i):  # feather i of the wing, from the leading edge down
        th = np.radians((63, 55, 46.5, 37.5, 27.5, 16.5, 4)[i]); L = (.262, .252, .232, .206, .176, .144, .112)[i]; ro = (-.012 + .0050 * i, .050 - .0125 * i); d = np.array([np.cos(th), np.sin(th)]); up = np.array([-np.sin(th), np.cos(th)])
        def sp_(t): q = np.array(ro) + d * L * t - up * (.055 * L * np.sin(np.pi * t) - .075 * L * t ** 3); return at(q[0], q[1], .0016 * i + .003 * t)
        return lambda hi: feather(sp_, lambda t: np.array([.10, up[1], -up[0]]), .0225 - .0010 * i, hi, lt=5, thick=.0034, seed=i, quill=.05, tipk=.70, barb=.0060)
    def shoulder(hi):  # embossed plate over the roots of the feathers
        u, w = axis(hi, 150, 5), axis(hi, 120, 5, -1, 1); U, Q = mesh2(u, w); sp_ = spline([(-.030, -.034), (-.022, .010), (.012, .052), (.060, .084), (.104, .108)]); C_, D_ = sp_(U), nrm(np.gradient(sp_(u), axis=0))[:, None]; hw = .0370 * np.sqrt(np.clip(1 - (2 * U - 1) ** 2 * .96, 0, 1)) * (1 - .30 * U); a, c = C_[..., 0] + D_[..., 1] * Q * hw, C_[..., 1] - D_[..., 0] * Q * hw; th = .0075 * np.sqrt(np.clip(1 - Q ** 2, 0, 1)) * np.sin(np.pi * np.clip(U * .96 + .02, 0, 1)) ** .5
        kb = np.minimum(np.minimum(1, (1 - np.abs(Q)) * 5), np.minimum(1, np.minimum(U, 1 - U) * 8)); P0 = W0 + np.stack([out(a, c), c, -a], -1); F = P0 + np.array([-1., 0, 0]) * (th + .0030 * kb)[..., None]; r = Relief(U)
        if hi: L = .165; x, y = U * L, Q * hw; e = np.minimum(hw - np.abs(y), .02); r.add(.0042 * scales(y, -x, .0200) * sstep(.0035, .0055, e), 0); r.add(.0024 * sstep(.0050, .0035, e))
        return with_back(sheet(F, r, np.stack([Q * hw, U * .165], -1), ('d', -1, 0, 0), ishi=hi), P0 + np.array([1., 0, 0]) * ((th * .5 + .0125) * kb)[..., None])
    boss = lambda hi: lathe([(.0001, .0100), (.0060, .0090), (.0110, .0055), (.0130, .0030), (.0160, .0042), (.0190, .0030), (.0200, -.0040)], hi, n=(70, 110), lt=(0, .30, .62, .90, 1), lo=(5, 10)).moved(T(-.1175, 1.6900, .0560) @ Rot((0, 0, 1), np.pi / 2))
    dye = lambda v, uv: sstep(.55, .86, uv[:, 1] / max(uv[:, 1].max(), 1e-6))
    item('h_gallic', [Part('cone', lambda hi: loft_cap(b, hi, emb, lu=(0, .20, .46, .72, 1), lw=13), 'iron', 'bronze', scale=1.05), Part('ring', lambda hi: loft_ring(b, hi, emb, lu=(1, 1.5, 2), lw=11, n=(130, 420)), 'iron', 'bronze', scale=1.05), Part('knob', knob, 'bronze', inst=HALF, scale=.9), Part('cheek', chk, 'iron', 'bronze', scale=1.4, cage=.009), lining('cheekin', chk), Part('neck', neck, 'iron', 'bronze', scale=.9), lining('neckin', neck, pin='bl'), inside('dark', (lambda az: b.pos(1.95, az, -.005 - .004 * sstep(AZ(104), AZ(118), az)) - np.stack([0 * az, .012 * sstep(AZ(104), AZ(118), az), 0 * az], -1), lambda az: b.pos(.75, az, -.012))), Part('quill', quill(0), 'feather', scale=1.05, cage=.005, team=dye, kin=[quill(i) for i in range(1, 7)]), Part('wing', shoulder, 'bronze', scale=1.1, cage=.010), Part('boss', boss, 'bronze', scale=1.2, cage=.006)], open=1, hair=0)
_gallic()

# ---------------------------------------------------------------- the two wreaths: laurel and sun crown, worn over the hair, tied at the back with a ribbon in the team colour
def tie(y=1.6700, z=-.0690):  # knot, bow loops and two tails at the back of the head
    knot = lambda hi: lathe([(.0001, .0100), (.0070, .0080), (.0100, .0010), (.0075, -.0070), (.0001, -.0100)], hi, n=(50, 60), lo=(4, 3), a0=0, a1=np.pi).moved(place((0, y, z - .004), (0, 1, .1), (0, 0, -1)))
    tail = lambda x0, x1, L, s: (lambda t: np.array([-lerp(x0, x1, t) - .006 * np.sin(t * 7 + s) * t, y - .004 - L * t, z - .006 - .030 * np.sin(np.clip(t * 1.3, 0, 1) * np.pi * .5) - .008 * np.sin(t * 6 + s)]))
    band = lambda f, tw: (lambda hi: ribbon(f, lambda t: np.array([-1., 0, tw * np.sin(t * 5)]), hi, half=.0125, lt=6)); loop = lambda hi: ribbon(lambda t: np.array([-.004 - .040 * np.sin(np.pi * t) ** .8, y + .014 * np.sin(TAU * t), z - .005 - .010 * np.sin(np.pi * t)]), lambda t: np.array([0, 0., -1.]) + np.array([-.5, 0, 0]), hi, half=.0085, lt=7, notch=0)
    return [Part('knot', knot, 'cloth', team=1, scale=.8), Part('tail', band(tail(.004, .030, .150, 0.), .35), 'cloth', team=1, scale=.9, cage=.005), Part('loop', loop, 'cloth', team=1, scale=.8, cage=.005)]
def _laurel():
    C = np.array([0, 0, .053]); way = lambda az: np.array([-.0975 * np.sin(az), curve(AZ([0, 50, 95, 150, 180]), [1.7120, 1.7040, 1.6920, 1.6780, 1.6720])(az), .053 + (.1120 if np.cos(az) > 0 else .1190) * np.cos(az)]); out_ = lambda az: nrm(np.array([-np.sin(az) / .0975, .10 / .1, np.cos(az) / .112]) * [1, .10, 1]); r = np.random.default_rng(7); Ms, Bs = [], []
    n = 12
    for i in range(n):
        az = AZ(np.interp(i, [0, n - 1], [170, 17])); p, o = way(az), out_(az); d = nrm(way(az - .02) - way(az + .02)); up = nrm(np.cross(o, d)); up = up * np.sign(up[1]); k = np.interp(i, [0, 3, n - 3, n - 1], [.74, .96, 1.04, .92])
        for j, (a, tilt, off) in enumerate(((46, 13, .0010), (-24, 15, .0010), (12, 25, .0030))):
            a = AZ(a + r.uniform(-7, 7)); s = k * r.uniform(.93, 1.07) * (1. if j < 2 else .90); y = d * np.cos(a) + up * np.sin(a); t = AZ(tilt + r.uniform(-5, 5)); y2 = y * np.cos(t) + o * np.sin(t); z2 = o * np.cos(t) - y * np.sin(t); M = place(p + o * off + d * (.004 * j), y2, z2 + up * r.uniform(-.30, .15)); M[:3, :3] *= s; Ms.append(M)
        if i % 2 == 1 and i < n - 1: Bs.append(place(p + o * .0060 + up * .010 * (1 if i % 4 == 1 else -1) + d * .010, o, d))
    Ms = Ms[15:] + Ms[:15]; stem = lambda hi: sweep(lambda t: way(AZ(lerp(176, 4, t))), lambda t: lerp(.0046, .0022, t), hi, n=(220, 20), lo=(10, 3), a0=0, a1=TAU, emb=lambda r, t, a, s: r.add(.0006 * np.cos(s / .011 * TAU + 3 * a)))
    berry = lambda hi: lathe([(.0001, .0062), (.0045, .0046), (.0062, .0002), (.0040, -.0046)], hi, n=(30, 40), lt=(0, .55, 1), lo=(3, 4), emb=lambda r, t, a, R: r.add(-.0010 * sstep(.20, .05, t)))
    item('h_laurel', [rigid('leaf', lambda hi: leaf(.0640, .0132, hi, lt=(0, .22, .58, 1), thick=.0016), Ms, 'gold', scale=1.7, cage=.0055, ang=70), Part('stem', stem, 'gold', scale=.6, cage=.004), rigid('berry', berry, Bs, 'gold', scale=1.3, cage=.003)] + tie(1.6720, -.0730), open=1, hair=1)
_laurel()
def _sol():
    yc = curve(AZ([0, 45, 95, 180]), [1.7020, 1.6990, 1.6890, 1.6760]); hh = curve(AZ([0, 30, 60, 110, 180]), [.0245, .0195, .0170, .0145, .0120]); R = lambda az, y: (.0985 + .06 * np.maximum(1.70 - y, -.05) * 0, .1130, .1180)
    def pos(az, v, off=0.):  # the band: v = -1 lower .. 1 upper edge, leaning outwards a little at the top
        az, v = np.broadcast_arrays(np.asarray(az, float), np.asarray(v, float)); c = np.cos(az); q = off + .0055 * v; return np.stack([-(.0990 + q) * np.sin(az), yc(az) + hh(az) * v, .053 + (np.where(c > 0, .1140, .1190) + q) * c], -1)
    def band(hi):
        v, az = axis(hi, 110, (1, .1, -1)), axis(hi, 520, AZ([0, 14, 28, 44, 60, 78, 98, 122, 150, 180])); V, A = mesh2(v, az); P = pos(A, V); r = Relief(V); s = az_len(P); s = s[len(v) // 2] + 0 * V; y = V * hh(A)
        if hi:
            H = hh(A); r.add(line(np.abs(y) - H + .0030, .0030, .0034)); r.add(line(np.abs(y) - H + .0078, .0011, .0014)); g = sstep(.024, .027, s)
            q, i = rep(s - .034, .0300); h1 = np.hypot(q, y) / .0080; m = g * (s > .034) * sstep(AZ(150), AZ(140), A); r.add(dome(h1, .0052) * m, 1); r.add(line((h1 - 1.32) * .0080, .0012, .0020) * m); q2, _ = rep(s - .034 + .0150, .0300); lz = np.abs(q2) / .0040 + np.abs(y) / np.maximum(H * .56, .001); r.add(.0030 * sstep(1.05, .55, lz) * m)
        return lens(pos(A, V, -.0016), .0016, r, np.stack([s, y], -1), (0, 1.69, .05), hi, closed='tb')
    def disc(hi):  # the sun over the brow
        def emb(r, t, a, R):
            d = R / .0275; r.add(line((d - .56) * .0275, .0013, .0024)); r.add(.0052 * np.clip(np.cos(a * 6), 0, 1) ** .55 * sstep(.62, .70, d) * sstep(1.04, .66, d)); r.add(.0030 * np.clip(np.cos(a * 6 + np.pi), 0, 1) ** 2.2 * sstep(.62, .70, d) * sstep(.96, .66, d)); r.add(-.0016 * line((d - .96) * .0275, .0010))
        return lathe([(.0001, .0135), (.0070, .0118), (.0130, .0070), (.0155, .0040), (.0275, .0010), (.0290, -.0025), (.0265, -.0050), (.0001, -.0055)], hi, n=(170, 260), lt=(0, .16, .30, .51, .55, .60, 1), lo=(5, 10), emb=emb, uvr=.024).moved(place(pos(0, .34, .0045), (0, .18, 1), (0, 1, 0)))
    def ray(hi, L=.150, w=.0150):  # a long blade of light: ridge in the middle, hollow flanks, sharp edges
        t, q = axis(hi, 160, (0, .5, 1)), axis(hi, 60, 3, -1, 1); Tt, Q = mesh2(t, q); ww = w * ((1 - Tt) ** .90 * .985 + .015); r = Relief(Tt); a = np.abs(Q)
        if hi: r.add(-.0013 * np.sin(np.pi * np.clip((a - .10) / .72, 0, 1)) * (1 - Tt) ** .5 * (ww / w) ** .5); r.add(.0007 * sstep(.84, .95, a) * sstep(1, .8, Tt))
        z = .0062 * (1 - a) * (ww / w) ** .8 + .0009; base = np.stack([Q * ww, Tt * L, 0 * Q], -1); return lens(base, z - .0009, r, np.stack([Q * ww, Tt * L], -1), ('d', 0, 0, 1), hi, closed='lr')
    Ms = []; k_ = 7
    for i in range(k_):  # 13 rays: one over the brow, six on each side, long and short in turn
        az = AZ(i * 17.6); el = AZ(np.interp(i, [0, 3, 6], [74, 60, 42])); o = nrm(np.array([-np.sin(az), 0, np.cos(az)])); y = o * np.cos(el) + np.array([0, np.sin(el), 0]); s = (1.12, .66, 1., .62, .90, .56, .74)[i]; M = place(pos(az, .55, -.0035), y, o * np.sin(el) - np.array([0, np.cos(el), 0])); S = np.diag([lerp(1., s, .45), s, 1., 1.]); Ms.append(M @ S)
    fns = [(lambda hi, M=M: ray(hi).moved(M)) for M in Ms[1:]]; r0 = lambda hi: ray(hi).moved(Ms[0])
    item('h_sol', [Part('band', band, 'gold', 'ruby', scale=1.35, cage=.008), Part('sun', disc, 'gold', scale=1.4, inst=[ID], cage=.007), Part('ray0', r0, 'gold', scale=1.0, inst=[ID], cage=.004, ang=24, slim=.00015), Part('ray', fns[0], 'gold', scale=1.0, cage=.004, ang=24, slim=.00015, kin=fns[1:])] + tie(1.6760, -.0730), open=1, hair=1)
_sol()

# ---------------------------------------------------------------- thraex: flat broad brim, lattice visor, a crest that rises into the neck and head of a griffin, two tall feathers
def _thraex():
    from sculpt import Beast, chain, egg, ball, add, cut, cone
    b = Bowl((0, 1.650, .046), .113, .124, .131, .116, [(0, 72), (30, 76), (62, 84), (95, 91), (130, 102), (180, 109)], full=.02); width = curve(AZ([0, 35, 75, 110, 145, 180]), [.066, .080, .097, .097, .095, .094]); rise = curve(AZ([0, 35, 75, 110, 145, 180]), [.010, .004, -.006, -.012, -.014, -.012]); vis = Mask([1.712, 1.690, 1.660, 1.640, 1.600, 1.560, 1.532, 1.512, 1.494], [.108, .109, .1115, .1120, .1090, .1020, .0985, .1030, .1150], [.170, .172, .180, .186, .193, .192, .190, .196, .210], keel=.017, kw=1.05)
    palm = Ink(); [palm.leaf(0, -.0085, np.pi / 2 + a, L, .0030, 1., .3, b_) for a, L, b_ in ((0, .0200, 0), (.52, .0185, .10), (-.52, .0185, -.10), (1.05, .0160, .22), (-1.05, .0160, -.22))]; palm.spiral(.0065, -.0080, .0036, .0008, 2.2, 1.2, (.0014, .0009)).spiral(-.0065, -.0080, .0036, .0008, .94, -1.2, (.0014, .0009))
    def e_bowl(r, th, A, P):
        up = b.up(th, A); s = A * .118; H = .0330; r.add(.0028 * sstep(H + .0040, H - .001, up)); r.add(line(up - H, .0022, .0032), 1); r.add(line(up - .0066, .0020, .0026), 1); q, i = rep(s, .0265, .5); r.add(.0036 * palm.at(q, up - .0195)[0], 1); r.add(.0024 * line(up - (H + .0110), .0030)); r.add(.00010 * Lumps(4, .012)(P))
        for a0, a1 in ((.55, 1.10), (1.62, 2.15)): r.add(.0030 * line(np.abs(A - (a0 + a1) / 2) - (a1 - a0) / 2 * np.sqrt(np.clip(1 - ((up - H - .014) / .072) ** 2, 0, 1)), .022) * sstep(H + .014, H + .018, up) * (up < H + .086))  # raised ribs on the skull
    def e_brim(r, d, A, s, v, W): m = (d < .95); q, _ = rep(s, .0200); y = v - W * .55; r.add(.0030 * dome(np.hypot(q, y) / .0058) * m, 1); r.add(.0022 * dome(np.hypot(np.abs(q) - .0100, y) / .0026) * m, 1); r.add(line(v - W * .30, .0018, .0024) * m, 1); r.add(line(v - W * .80, .0018, .0024) * m, 1)
    vine = Ink().stroke([(.016, 1.5050), (.030, 1.5200), (.052, 1.5230), (.074, 1.5330), (.094, 1.5540)], [.0014, .0026, .0028, .0024, .0014], n=50).spiral(.0330, 1.5350, .0100, .0018, -1.2, 1.35, (.0024, .0012)).spiral(.0700, 1.5480, .0100, .0018, -1.4, 1.35, (.0024, .0012)).leaf(.0500, 1.5230, -.45, .020, .0048, 1., .4, .2).leaf(.0880, 1.5470, -.30, .022, .0050, 1., .4, .2).leaf(.0940, 1.5540, .95, .022, .0050, 1., .4, -.1).leaf(.0520, 1.5250, 1.2, .020, .0046, 1., .4, -.2)
    def visor(hi):
        ys = np.array([0, .14, .30, .50, .70, .84, .92, 1.]); aw = AZ([0, 11, 25, 42, 60, 84, 112]); u, az = axis(hi, 260, ys), axis(hi, 320, aw); U, A = mesh2(u, az); yt = below_brim(b, width, rise, vis, az, np.interp(az, AZ([0, 40, 80, 112]), [1.700, 1.694, 1.664, 1.642])); yb = np.interp(az, AZ([0, 30, 70, 112]), [1.490, 1.495, 1.512, 1.532]); y = yt + (yb - yt) * U; P = vis.pos(A, y); r = Relief(U); s = az_len(P); up = P[..., 1]
        if hi:
            ex, ey = s - .0560, up - 1.6170 - .10 * (s - .056); a_, b_ = .0465, np.where(ey > 0, .0480, .0370); f = (np.abs(ex) / a_) ** 2.6 + (np.abs(ey) / b_) ** 2.6; d = (f ** (1 / 2.6) - 1) * .036; r.add(line(d - .0036, .0034, .0046), 1); m = sstep(-.0004, -.0022, d); r.add(-.0010 * m)
            p, i = rep((ex + ey) / np.sqrt(2), .0140); q, j = rep((ex - ey) / np.sqrt(2), .0140); w = .0070 - .0021; k = np.maximum(np.abs(p), np.abs(q)); r.hole(sstep(w + .0004, w - .0010, k) * m, .0036); r.add(.0016 * np.maximum(line(np.abs(p) - .0070, .0016), line(np.abs(q) - .0070, .0016)) * m); r.add(dome(np.hypot(np.abs(p) - .0070, np.abs(q) - .0070) / .0034, .0032) * m, 1)
            r.add(.0036 * sstep(.0064, .0050, s), 1); q, _ = rep(up, .0170); r.add(dome(np.hypot(q, s) / .0038, .0030) * (up < 1.69), 1); r.add(.0034 * vine.at(s, up)[0] * sstep(.002, .005, d), 1)
            h = np.hypot(s - .1360, up - 1.6060) / .0170; an = np.arctan2(s - .1360, up - 1.6060); r.add(dome(h / .42, .0066), 1); r.add(line((h - .86) * .0170, .0020, .0032), 1); r.add(.0028 * np.clip(np.cos(an * 6), 0, 1) * sstep(.46, .54, h) * sstep(.80, .66, h), 1); v = (1 - U) * (yt - yb); r.add(line(v - .0030, .0038, .0044), 1)
        return sheet(P, r, np.stack([s[len(u) // 2] + 0 * U, y], -1), (0, 1.6, -.2), t=.004, sides='br', ishi=hi)
    def nape(hi):
        az = axis(hi, 160, 6, AZ(102), np.pi); u = axis(hi, 60, 3); U, A = mesh2(u, az); I = b.pos(b.rim(A) + .02, A, -.007); drop = np.interp(A, AZ([102, 130, 180]), [.106, .092, .072]); fl = sstep(AZ(100), AZ(135), A); P = I + np.stack([-np.sin(A) * (.012 * fl - .010 * (1 - fl)) * U ** 2, -drop * U, np.cos(A) * .030 * U ** 2], -1); r = Relief(U)
        if hi: v = U * drop; r.add(line(v - drop + .003, .0038, .0040), 1); [r.add(.0022 * line(v - drop + .018 + i * .013, .0036)) for i in range(3)]
        return sheet(P, r, None, (0, 1.6, .02), t=.004, sides='b', ishi=hi)
    # the griffin: neck along the crest, looking forward over the brow
    def solid(P):
        x = np.abs(P[..., 0]); q = np.stack([x, P[..., 1], P[..., 2]], -1); f = chain(q, [(0, 1.700, -.062, .0105), (0, 1.776, -.089, .0135), (0, 1.828, -.036, .0170), (0, 1.853, .022, .0205), (0, 1.876, .072, .0235), (0, 1.892, .104, .0250)], .010)
        f = add(f, egg(q, (0, 1.8950, .1180), (.0275, .0270, .0370)), .008); f = add(f, egg(q, (.0140, 1.8800, .1200), (.0165, .0180, .0280)), .006)  # skull, cheeks
        f = add(f, chain(q, [(.0080, 1.9120, .1480, .0050), (.0200, 1.9150, .1300, .0070), (.0250, 1.9080, .1040, .0050)], .004), .0050)  # brows
        beak = chain(q, [(0, 1.8980, .1400, .0190), (0, 1.8960, .1650, .0150), (0, 1.8830, .1850, .0098), (0, 1.8620, .1930, .0035)], .006); f = add(f, beak, .0060); f = add(f, chain(q, [(0, 1.8720, .1280, .0140), (0, 1.8660, .1540, .0085), (0, 1.8640, .1690, .0032)], .005), .0040)
        f = cut(f, chain(q, [(.0215, 1.8800, .1360, .0016), (.0150, 1.8800, .1560, .0022), (.0080, 1.8730, .1740, .0024), (.0, 1.8700, .1790, .0022)], 0), .0016)  # the mouth
        f = cut(f, ball(q, (.0275, 1.8995, .1330), .0100), .0030); f = np.minimum(f, ball(q, (.0195, 1.8985, .1315), .0078)); return cut(f, egg(q, (.0125, 1.8960, .1700), (.0040, .0026, .0056)), .0015)  # eyes, nostrils
    g = Beast(solid, [(1.702, -.064), (1.772, -.086), (1.824, -.036), (1.850, .020), (1.873, .070), (1.889, .104), (1.889, .134), (1.884, .160), (1.876, .176)], tilt=lambda t: AZ(80) * sstep(.86, 1, t) ** 1.2, far=.07)
    def beast(t0, t1, lt, nt, la):
        def fn(hi):
            t, a = axis(hi, nt, lt), axis(hi, 150, la); Tt, A = mesh2(t, a); P = g.pos(Tt, A); r = Relief(Tt)
            if t1 < .99: q = np.stack([0 * Tt, g.c(Tt)[..., 0], g.c(Tt)[..., 1]], -1); P = P + (q - P) * (.30 * sstep(.655, .70, Tt))[..., None]
            if hi:
                c = g.c(t); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))][:, None] + 0 * A; m = sstep(.700, .640, Tt); r.add(.0040 * scales(A * .0230, -s, .0165) * m); r.add(.0050 * line(Tt - .672, .010)); eye = np.linalg.norm(np.abs(P) - np.array([.0240, 1.8985, .1385]), axis=-1); r.k = np.maximum(r.k, sstep(.0040, .0028, eye)); r.tint(sstep(.80, .84, Tt) * sstep(.0, .1, Tt))
            L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g.c(t), axis=0), axis=1))][:, None] + 0 * A; R = np.linalg.norm(np.diff(P, axis=1), axis=-1).sum(1).max() / np.pi; return sheet(P, r, np.stack([A * R, -L], -1), np.stack([0 * Tt, g.c(Tt)[..., 0], g.c(Tt)[..., 1]], -1), ishi=hi)
        return fn
    la = AZ([0, 34, 68, 100, 135, 180]); neck = beast(0, .70, (0, .16, .32, .50, .655, .70), 260, la); head = beast(.66, 1, (.66, .72, .765, .81, .855, .90, .945, .98, 1.), 300, AZ([0, 26, 54, 82, 112, 145, 180]))
    B, Tp = over_bowl(b, 40, -92, -.008), (lambda w: np.stack([g.c(lerp(.76, .0, np.asarray(w, float)))[..., 1], g.c(lerp(.76, .0, np.asarray(w, float)))[..., 0] - .004], -1))
    def e_keel(r, V, W, s, v): L = s[:, -1:]; H = v[-1:]; r.add(.0024 * sstep(.004, .0025, H - v), 1); q, _ = rep(s, .0180); r.add(.0030 * dome(np.maximum(np.abs(q) / .0062, np.abs(v - H * .60) / np.maximum(H * .26, .001)) ** 1.0, 1.) * (H > .02), 0); r.add(.0016 * line(np.abs(q) - .0090, .0011), 1)
    keel = lambda hi: fin(B, Tp, lambda V, W: lerp(.0085, .0165, V ** .8) * (1 - .25 * sstep(.75, 1, W)), hi, e_keel, lu=(0, 1), lw=8, bulge=.2, n=(70, 380), sides='lr')
    thr = spline([(1.7130, .1190), (1.7680, .1215), (1.8120, .1060), (1.8520, .0930), (1.8800, .1040)]); breast = lambda hi: sweep(lambda t: np.array([0, thr(t)[0], thr(t)[1]]), lambda t: lerp(.0200, .0175, np.sin(np.pi * min(t * 1.1, 1))), hi, n=(220, 110), lo=(6, 4), up=(1, 0, 0), a0=0, a1=np.pi, emb=lambda r, t, a, s: r.add(.0036 * scales((a - np.pi / 2) * .0185, s, .0150) * sstep(1.02, .92, t)))
    spikes = [(.10 + i * .078) for i in range(8)]
    def spike(i):  # one plate of the comb along the back of the neck
        t = spikes[i]; k = (.55, .72, .86, .96, 1., .98, .88, .72)[i]; c, d = g.c(t), nrm(g.c(t, 1)); up = np.array([0, d[1], -d[0]]); fw = np.array([0, d[0], d[1]]); rad = g.pos(np.array([t]), np.array([0.]))[0]; M = place(rad - up * .0095, up * .86 - fw * .50, (-1., 0, 0)); M[:3, :3] *= k; return lambda hi: comb1(hi).moved(M)
    def comb1(hi): t, q = axis(hi, 60, (0, .5, 1)), axis(hi, 50, 3, -1, 1); Tt, Q = mesh2(t, q); w = .0120 * (1 - Tt ** 1.5) + .0004; r = Relief(Tt); (r.add(.0010 * line(np.abs(Q) - .55, .16) * sstep(1, .6, Tt)) if hi else 0); return lens(np.stack([Q * w, Tt * .039, 0 * Q], -1), .0040 * (1 - np.abs(Q)) + .0004, r, np.stack([Q * w, Tt * .039], -1), ('d', 0, 0, 1), hi, closed='tlr')
    ear = lambda hi: sweep(lambda t: np.array([-.0200 - .0150 * t, 1.9080 + .0400 * t - .008 * t * t, .0980 - .0220 * t]), lambda t: .0082 * (1 - t) ** .75 * (.55 + .9 * min(t * 3, .5)) + .0004, hi, n=(90, 40), lo=(4, 4), squash=.55, up=(0, 0, 1), emb=lambda r, t, a, s: r.add(-.0024 * np.clip(np.cos(a - .5), 0, 1) ** 3 * np.sin(np.pi * t)))
    way = lambda t: np.array([-.1230 - .050 * t - .020 * t ** 2, 1.6950 + .2650 * t - .015 * t ** 2, .0560 - .020 * t - .075 * t ** 3]); fea = lambda hi: feather(way, lambda t: np.array([-.80, 0, .60]) + np.array([0, 0, 0]), .0270, hi, lt=6, thick=.0046, bow=.16, seed=5, quill=.03, tipk=.66, barb=.0080)
    sock = lambda hi: sweep(lambda t: way(lerp(-.085, .16, t)), lambda t: (.0100 + .0035 * t + .0030 * np.exp(-((t - .97) / .05) ** 2) + .002 * np.exp(-((t - .10) / .08) ** 2)), hi, n=(110, 60), lo=(3, 6), cap=(1, 1), emb=lambda r, t, a, s: r.add(.0016 * np.abs(np.cos(3 * a)) * sstep(.14, .2, t) * sstep(.92, .86, t)))
    cols, edge = hem([(visor, AZ([0, 11, 25, 42, 60, 84, 112])), (nape, np.linspace(AZ(102), np.pi, 6))]); waist = lambda az: np.where((az < 1.96)[:, None], vis.pos(az, np.interp(az, AZ([0, 30, 70, 112]), [1.5180, 1.5210, 1.5360, 1.5540]), -.0085), np.stack([-.099 * np.sin(az), 1.548 + 0 * az, .046 + .124 * np.cos(az)], -1)); deep = lambda az: np.stack([-.062 * np.sin(az), 1.585 + 0 * az, .050 + .075 * np.cos(az)], -1)
    item('h_thraex', [Part('bowl', lambda hi: bowl(b, hi, e_bowl, lu=6, lw=11), 'bronze', 'gold'), Part('brim', lambda hi: brim(b, hi, width, rise, e_brim, lw=12, lu=(0, .94)), 'bronze', 'gold', cage=.009), Part('visor', visor, 'bronze', 'gold', scale=1.5), Part('nape', nape, 'bronze', 'gold', scale=.8), Part('keel', keel, 'bronze', 'gold', scale=.9), Part('breast', breast, 'gold', scale=1., cage=.007), Part('neck', neck, 'gold', scale=1.1, cage=.013), Part('head', head, 'gold', 'gold', scale=1.8, cage=.013, ang=80), Part('ear', ear, 'gold', scale=1.3, cage=.004), Part('comb', spike(4), 'gold', inst=[ID], scale=1., cage=.003, kin=[spike(i) for i in range(8) if i != 4]), Part('feather', fea, 'hair', scale=1.1, team=1, cage=.006), Part('sock', sock, 'gold', scale=.8, cage=.005), inside('dark', (edge, waist, deep), cols)], open=0, hair=0)
_thraex()

# ---------------------------------------------------------------- lion: the skin of the head as a hood, upper jaw over the brow, mane down to the shoulders
def _lion():
    from sculpt import chain, egg, ball, add, cut, march
    C = np.array([0, 1.7720, .1000]); EY, ER = np.array([.0415, 1.8035, .1560]), .0150
    def solid(P):
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); f = egg(q, (0, 1.7740, .0600), (.1060, .0800, .1120)); f = add(f, egg(q, (.0700, 1.7640, .1220), (.0360, .0400, .0540)), .018)  # skull, cheekbones
        f = add(f, chain(q, [(.0170, 1.8300, .1150, .0280), (.0150, 1.8160, .1650, .0215), (.0140, 1.8020, .2060, .0170), (.0130, 1.7930, .2350, .0145)], .008), .012)  # broad flat bridge of the nose
        f = add(f, egg(q, (.0270, 1.7565, .2140), (.0340, .0340, .0400)), .008); f = add(f, egg(q, (.0100, 1.7480, .2300), (.0200, .0250, .0230)), .008); f = add(f, chain(q, [(.0560, 1.7440, .1960, .0180), (.0780, 1.7420, .1480, .0170), (.0920, 1.7320, .1030, .0140)], .010), .010)  # muzzle, lips running back
        f = add(f, chain(q, [(.0150, 1.8180, .1830, .0095), (.0360, 1.8300, .1700, .0125), (.0640, 1.8350, .1400, .0120), (.0880, 1.8230, .1000, .0090)], .006), .007)  # heavy frowning brows
        f = cut(f, egg(q, (.0470, 1.8045, .1800), (.0210, .0120, .0190)), .006); f = cut(f, chain(q, [(.0300, 1.7970, .1840, .0040), (.0330, 1.7860, .2000, .0034), (.0340, 1.7780, .2110, .0026)], .004), .006)  # sockets, the furrow from the eye to the muzzle
        f = np.minimum(f, ball(q, EY, ER)); f = add(f, chain(q, [(.0240, 1.8010, .1760, .0034), (.0410, 1.8130, .1720, .0046), (.0600, 1.8150, .1560, .0036)], .003), .0025); f = add(f, chain(q, [(.0250, 1.7990, .1760, .0024), (.0420, 1.7930, .1700, .0034), (.0580, 1.7980, .1560, .0026)], .003), .0025)  # eyes under heavy lids
        f = cut(f, chain(q, [(0, 1.8400, .1500, .0050), (0, 1.8260, .1900, .0030)], .004), .010); f = add(f, egg(q, (0, 1.7900, .2455), (.0265, .0155, .0130)), .003); f = cut(f, egg(q, (.0135, 1.7855, .2610), (.0062, .0050, .0080)), .003); return cut(f, chain(q, [(0, 1.7760, .2590, .0022), (0, 1.7440, .2590, .0024), (0, 1.7180, .2400, .0034)], 0), .005)  # brow furrow, nose leather, nostrils, cleft lip
    th1 = curve(AZ([0, 40, 80, 104, 122, 138, 155, 180]), AZ([112, 110, 104, 97, 82, 57, 36, 25]))
    def pos(u, a): u, a = np.broadcast_arrays(np.asarray(u, float), np.asarray(a, float)); th = u * th1(a); D = np.stack([-np.sin(th) * np.sin(a), np.sin(th) * np.cos(a), np.cos(th)], -1); D[np.abs(np.sin(a)) < 1e-9, 0] = 0; O = np.broadcast_to(C, D.shape); return O + D * march(solid, O, D, .24, .02)[..., None]
    lip = lambda a: pos(np.ones_like(a), a); nose_ = lambda q: np.maximum(egg(q, (0, 1.7905, .2475), (.0280, .0170, .0170)), -(q[..., 1] - 1.7750 - .30 * q[..., 0]))
    def face(hi):
        u, a = axis(hi, 330, (0, .085, .175, .28, .40, .50, .61, .82, 1.)), axis(hi, 340, AZ([0, 20, 32, 45, 60, 79, 98, 118, 138, 158, 180])); U, A = mesh2(u, a); P = pos(U, A); r = Relief(U); L = dn_len(P); L = gaussian_filter1d(L, max(1, len(a) // 14), axis=1, mode='nearest') if hi else L
        if hi:
            q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); nose = sstep(.0016, -.0006, nose_(q)); eye = np.linalg.norm(q - EY, axis=-1); ball_ = sstep(ER + .0006, ER + .0002, eye) * (q[..., 2] > .150); lipm = sstep(.0100, .0040, np.linalg.norm(P - lip(a)[None], axis=-1)) * (A > AZ(112)); rim_ = sstep(.0050, .0018, eye - ER) * (1 - ball_) * (q[..., 2] > .152)
            hair = fur(A * .060 * (.35 + .65 * U), -L, .0060, .0230, 3) * .6 + fur(A * .060 * (.35 + .65 * U), -L, .0030, .0120, 8) * .4; m = (1 - nose) * (1 - ball_) * (1 - .8 * rim_); r.add((hair - .5) * (.0012 + .0034 * sstep(.35, 1, U)) * m * (1 - .7 * lipm)); r.tint(np.maximum(np.maximum(nose, lipm), rim_)); r.paint(ball_)
            for i in range(3): r.add(-.0016 * line(q[..., 2] - (.196 + .0125 * i) - .35 * np.abs(q[..., 0] - .012), .0016) * sstep(.036, .024, q[..., 0]) * (q[..., 1] > 1.788) * sstep(.004, .010, q[..., 0]))  # wrinkles of the snarl
            for i in range(5): w_ = np.hypot(q[..., 0] - (.024 + .0075 * i), q[..., 1] - (1.7640 - .0070 * (i % 2) - .0012 * i)); r.add(-.0016 * np.exp(-(w_ / .0014) ** 2) * (q[..., 2] > .2))  # whisker pits
            pu = np.linalg.norm(nrm(q - EY) - nrm(np.array([.16, -.06, 1.])), axis=-1); r.k = np.maximum(r.k, ball_ * sstep(.36, .30, pu))
        m = sheet(P, r, np.stack([-np.sin(A) * L, np.cos(A) * L], -1) * .92, C, t=.010 * sstep(AZ(100), AZ(125), A) + .003, sides='b', ishi=hi); return m if hi else hug(m, pos(*mesh2((u[1:] + u[:-1]) / 2, (a[1:] + a[:-1]) / 2)))
    def coat(D, mat):  # golden short fur, pale round the mouth and under the eyes, dark on the bridge and behind the brows
        q = D['pos'] * [1, 1, 1]; x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]; c = mat('fur'); pale = np.maximum(.95 * sstep(1.774, 1.756, y) * sstep(.165, .200, z), .55 * np.exp(-((x - .042) / .014) ** 2 - ((y - 1.7865) / .007) ** 2) * (z > .150)); pale = np.maximum(pale, .5 * np.exp(-((x - .046) / .012) ** 2 - ((y - 1.8290) / .005) ** 2)); dark = np.maximum(.75 * sstep(.075, .110, x + .30 * (.16 - z)), .55 * np.exp(-(x / .010) ** 2) * sstep(1.79, 1.81, y)); return tint_mix(tint_mix(c, mat('furdark'), np.clip(dark, 0, 1)), mat('furpale'), np.clip(pale, 0, 1))
    def palate(hi):  # from the lips up to the brow of the wearer
        a = axis(hi, 160, 7, AZ(116), np.pi); u = axis(hi, 60, 3); U, A = mesh2(u, a); O = lip(a)[None]; O = O - nrm(O - C) * .0070; ph = (np.pi - A) / (np.pi - AZ(116)) * AZ(88); I = np.stack([-.060 * np.sin(ph), 1.7230 + 0 * ph, .050 + .072 * np.cos(ph)], -1); P = lerp(O, I, U[..., None]) + np.stack([0 * U, .016 * np.sin(np.pi * U), 0 * U], -1); P[:, -1, 0] = 0; r = Relief(U)
        if hi: r.add(.0020 * np.cos(U * 5 * TAU))
        return sheet(P, r, None, ('d', 0, -1, 0), ishi=hi)
    def teeth(hi):  # small teeth: a zigzag strip behind the lip
        a_ = np.array([180, 176.5, 173, 169.5, 166, 162.5, 159, 143, 138, 133.5, 129, 125.5, 122]); l_ = np.array([.0050, .0120, .0050, .0125, .0050, .0140, .0030, .0050, .0190, .0060, .0210, .0060, .0160]); s = axis(hi, 420, 13, 0, 12); v = axis(hi, 40, 2); V, S_ = mesh2(v, s); at = AZ(np.interp(s, np.arange(13), a_)); O = lip(at); O = O - nrm((O - C) * [1, 0, 1]) * .0070; O[np.abs(np.sin(at)) < 1e-9, 0] = 0
        len_ = np.interp(s, np.arange(13), l_); P = O[None] + np.array([0, .0060, 0]) - np.array([0, 1., 0]) * (V * (len_ + .0060)[None])[..., None]; r = Relief(V); return lens(P, .0034 * (1 - .75 * V) * (.50 + .50 * np.interp(s, np.arange(13), np.arange(13) % 2)[None]), r, np.stack([az_len(P)[0][None] + 0 * V, -V * (len_ + .006)[None]], -1), (0, 1.72, .08), hi, closed='b')
    cp = pos([1.], [AZ(151)])[0]; cn = nrm((cp - C) * [1, 0, 1]); fang = lambda hi: sweep(lambda t: cp - cn * (.0095 + .0110 * t * t) + np.array([.0050 * t, .0080 - .0500 * t, 0]), lambda t: .0082 * (1 - t ** 1.6) ** .8 + .0002, hi, n=(100, 50), lo=(4, 5), up=(0, 0, 1), emb=lambda r, t, a, s: r.add(-.0005 * np.abs(np.sin(a * 3)) * sstep(.1, .4, t)))
    def ear(hi):
        t, q = axis(hi, 120, 4), axis(hi, 120, 5, -1, 1); Tt, Q = mesh2(t, q); w = .0280 * np.sqrt(np.clip(1 - np.clip((Tt - .30) / .70, 0, 1) ** 2.4, 0, 1)) * (.86 + .14 * sstep(0, .3, Tt)); y = Q * w; r = Relief(Tt)
        if hi: r.add(.0024 * (fur(y * (1 + .3 * Tt), -Tt * .05, .0070, .0240, 5) - .4) * sstep(1., .9, np.abs(Q))); r.tint(sstep(.70, .45, np.abs(Q)) * sstep(.88, .66, Tt) * .9)
        base = np.stack([y, Tt * .0540, .0190 * (Q ** 2) * (w / .028) - .010 * np.sin(np.pi * Tt)], -1); return lens(base, .0034, r, np.stack([y, Tt * .048], -1), ('d', 0, 0, 1), hi).moved(place((-.0780, 1.8280, .1130), (-.85, 1., .12), (-.30, -.05, 1.)) @ np.diag([1.12, 1.12, 1.12, 1]))
    # mane: a hood behind the face, and pointed locks in rows over it
    hem_ = AZ(lerp(52, 180, np.linspace(0, 1, 6))); hood = Loft([(1.7450, .1180, .092, .1600), (1.6900, .1270, .100, .1700), (1.6200, .1330, .106, .1740), (1.5600, .1410, .110, .1720), (1.5000, .1520, .116, .1740)], 1.8520, lambda a: np.interp(a, hem_, [1.5000, 1.4900, 1.5260, 1.4940, 1.5240, 1.4840]), zc=.046); a0 = curve([0, .5, .9, 1.1, 1.4, 1.7, 2], AZ([30, 46, 56, 58, 58, 56, 52]))
    def mane(hi, lt=(0, .45, .85, 1.2, 1.6, 2.), lw=6):
        t, w = axis(hi, 240, lt), axis(hi, 280, lw); Tt, W = mesh2(t, w); A = lerp(a0(Tt), np.pi, W); P = hood.pos(np.maximum(Tt, 1e-3), A); r = Relief(Tt); s = az_len(P); L = dn_len(P)
        if hi: r.add(.0040 * (fur(s - s[:, -1:], -L, .0200, .1400, 12, .5) - .5)); r.add(.0024 * (fur(s - s[:, -1:], -L, .0100, .0800, 4, .8) - .5)); r.paint(sstep(-.0024, .0028, r.e) * .9)
        return sheet(P, r, np.stack([s - s[:, -1:], -L], -1), np.stack([0 * Tt, P[..., 1] - .01, .028 + 0 * Tt], -1), t=.012, sides='bl', ishi=hi)
    def lock(c, closed=0, seed=0, H_=lambda t: .012 * np.sin(np.pi * t * .8) - .004 * t):  # one lock of hair in its own frame: grows along +Y, stands off along +Z; closed: with one ring more
        def f(hi):
            t, k = axis(hi, 120, (0, .30, .66, 1) if closed else (0, .40, 1)), axis(hi, 110, (0, 1, 2, 3)); Tt, K = mesh2(t, k); bk = np.clip(K - 2, 0, 1); Q = np.where(K <= 2, K - 1, 1 - 2 * bk); w = .0350 * np.clip(.60 + 1.0 * Tt, 0, 1) * np.clip(1 - Tt ** 2.2, 0, 1) ** .85; L = .125; r = Relief(Tt); a = np.abs(Q)
            if hi:
                for i, (o, wd, e) in enumerate(((-.62, .40, .74), (.05, .46, 1.), (.66, .38, .82))): cx = o * (1 - .75 * Tt ** 1.5); g = (Q * np.maximum(w, .004) / .035 - cx * np.maximum(w, .004) / .035) / (wd * .62 * np.maximum(1 - (Tt / e) ** 2.5, .02) ** .8); r.add(.0024 * np.clip(1 - g ** 2, 0, 1) ** 1.5 * sstep(e + .02, e - .35, Tt) * sstep(0, .2, Tt))
                ph = Q * 2.6 + .5 * np.sin(Tt * 4.2 + c * 9 + seed) * (1 - Tt); r.add(.0009 * (np.abs(np.cos(ph * np.pi)) - .6) * sstep(1, .75, a) * sstep(1.0, .75, Tt)); r.paint(sstep(.22, .95, Tt + .16 * (r.e / .0024 - .5)) * (1 - .45 * bk ** .5)); r.tint(np.maximum(.60 * sstep(.36, .04, Tt), .25 * bk ** .5))
            fat = np.clip(1.25 * (1 - Tt), 0, 1) ** .9 * np.clip(Tt / .34, 0, 1) ** .8; z = .0200 * (1 - .74 * np.abs(Q) ** 1.5) * fat; z = np.where(K <= 2, z, .0200 * .26 * fat - .004 * np.sin(np.pi * bk) * fat); P = np.stack([Q * w + c * L * (np.sin(np.pi * Tt) * .9 - Tt * .6), Tt * L, z + H_(Tt)], -1); u_ = np.where(K <= 2, Q * w, w + 2 * bk * w); return sheet(P, r, np.stack([u_, Tt * L], -1), np.stack([c * L * (np.sin(np.pi * Tt) * .9 - Tt * .6), Tt * L, .005 + H_(Tt)], -1), ishi=hi)
        return f
    r_ = np.random.default_rng(12); Ma, Mb, Mc = [], [], []
    def put(Ms, t, w, beta, k, tilt=8, sink=.006, turn=0, long=1.):
        A_ = lambda t, w: hood.pos(t, lerp(float(a0(t)), np.pi, w)); p = A_(t, w); et = nrm(A_(min(t + .02, 2), w) - A_(max(t - .02, .01), w)); ea = nrm(A_(t, min(w + .01, 1)) - A_(t, max(w - .01, 0))); n = nrm(np.cross(et, ea)); n = n if n @ (p - np.array([0, 1.66, .03])) > 0 else -n; b_ = AZ(beta); d = et * np.cos(b_) + ea * np.sin(b_); d = d * np.cos(AZ(tilt)) + n * np.sin(AZ(tilt)); M = place(p - n * sink, d, nrm(n + np.array([0, 0, turn]))); M[:3, :3] *= k * np.array([long ** -.5, long, 1]); Ms.append(M)
    for i, a in enumerate((7, 26, 47, 68, 90, 111)):  # the ruff: a ring of locks that radiates from the lion's face
        a_ = AZ(a); p = pos([.70 if a < 60 else .88], [a_])[0]; d = np.array([-np.sin(a_), np.cos(a_), -.80 - .45 * np.cos(a_)]); d[1] -= .20; n = np.array([-.45 * np.sin(a_), .45 * np.cos(a_), 1.]); M = place(p - nrm(d) * .024, d + np.array([-.22, .10, 0]) * (-1) ** i * .8 + r_.uniform(-.08, .08, 3), n); M[:3, :3] *= (.98, .86, 1.04, .90, 1.02, .90)[i]; Ma.append(M)
    for i, t in enumerate((1.10, 1.32, 1.56, 1.80)): put(Ma, t, -.035, (16, 8, 2, -6)[i] + r_.uniform(-4, 4), (.86, .92, .90, .84)[i], tilt=(9, 6, 4, 2)[i], turn=.75)
    for j, (w, ts, be, wd) in enumerate((  # four columns of locks from the cheek to the back, every second one half a row lower: (share of the way round, rows, lean backwards at the top / middle / bottom, size)
            (.150, (.50, .88, 1.20, 1.52, 1.82), (50, 26, 4), 1.00), (.420, (.30, .70, 1.06, 1.42, 1.74), (38, 20, 3), 1.05), (.690, (.46, .88, 1.22, 1.56, 1.84), (18, 10, 2), 1.05), (.965, (.28, .72, 1.08, 1.42, 1.76), (-3, -3, -3), 1.00))):
        for i, t in enumerate(ts): low = np.clip((t - 1.45) / .4, 0, 1); put((Mb, Mc)[(i + j) % 2], t, w, np.interp(t, [.45, 1, 1.8], be) + (r_.uniform(-8, 8) if j < 3 else -3.5 * r_.uniform()), wd * (np.interp(t, [.3, .8, 1.3, 1.85], [1.00, 1.16, 1.22, 1.04]) + r_.uniform(-.03, .03)), tilt=(7, 6, 5, 4)[j], long=1.14 - .12 * low)
    def lin_(hi): t, w = np.array([2., 1.55, 1.1, .5]), np.linspace(0, 1, 6); Tt, W = mesh2(t, w); return sheet(hood.pos(Tt, lerp(a0(Tt) - .012, np.pi, W), -.0112), None, None, np.stack([0 * Tt, 1.62 + 0 * Tt, .028 + 0 * Tt], -1)).flip()
    def back_(hi): a = np.linspace(0, AZ(118), 7); P = np.stack([pos(np.full(7, .985), a), lerp(pos(np.full(7, .985), a), np.array([0, 1.770, -.010]), .62)]); P[:, 0, 0] = 0; return sheet(P, None, None, ('d', 0, 0, -1))  # closes the mask of the lion behind the ruff
    item('h_lion', [Part('back', back_, 'void', void=1), Part('face', face, 'fur', 'nose', 'amber', scale=1.75, cage=.013, ang=80, paint=coat), Part('mane', mane, 'underfur', xmat='mane', scale=.62, cage=.014, ang=80), rigid('ruff', lock(.09, 1), Ma, 'ruff', trim='underfur', xmat='rufftip', scale=1.0, cage=.011, ang=75, alone=2), rigid('lock', lock(.15), Mb, 'mane', trim='underfur', xmat='manetip', scale=1.0, cage=.016, ang=75, alone=2), rigid('lockb', lock(-.17, 0, 2), Mc, 'mane', trim='underfur', xmat='manetip', scale=1.0, cage=.016, ang=75, alone=2), Part('ear', ear, 'fur', 'underfur', scale=1.1, cage=.005), Part('palate', palate, 'mouth', scale=.8, cage=.006), Part('teeth', teeth, 'ivory', scale=1.2, cage=.003), Part('fang', fang, 'ivory', scale=1.1, cage=.003), Part('dark', lin_, 'void', void=1)], open=1, hair=0)
_lion()
