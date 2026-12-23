# What the chest is made of. Oak: every plank is cut from its own log, so the grain runs in arches and flows round knots; the sculpt and the colours take it from the same
# function. Metals: the kit's recipe with more dirt and a little verdigris in the hollows. A painting function gets the points of a part (D, see tint.py) and gives sRGB, roughness, metal.
import numpy as np
from common import *
from scipy.ndimage import map_coordinates
from tint import MATS, S
class Noise2:
    """Smooth random numbers over a plane (unit cells, about -1.5 .. 1.5)."""
    def __init__(s, seed, n=256): s.n = n; s.g = np.random.default_rng(seed).standard_normal((n, n)).astype(np.float32)
    def __call__(s, x, y): x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); q = np.stack([x.ravel(), y.ravel()]) % s.n; f = np.floor(q); t = q - f; return map_coordinates(s.g, f + t * t * (3 - 2 * t), order=1, mode='grid-wrap').reshape(x.shape) * 1.25
_N = [Noise2(11 + i) for i in range(4)]
def hash01(i, seed=0.): x = np.sin((np.asarray(i, float) + 1.7 * seed + .3) * 127.1) * 43758.5453; return x - np.floor(x)
def ramp(a, b, t): return a + (b - a) * np.clip(t, 0, 1)[..., None]
def lin(h): return S(h) ** 2.2

# ---------------------------------------------------------------- oak
class Oak:
    """One plank, x along it, y across (metres from its middle), W wide. knots: [(x, y, r), ...]."""
    def __init__(s, seed, W=.075, knots=()):
        g = np.random.default_rng(seed); s.W, s.knots = W, knots; s.y0 = g.uniform(-.55, .55) * W; s.d = g.uniform(.30, .75) * W; s.tz = g.choice([-1, 1]) * g.uniform(.045, .10); s.ty = g.uniform(-.03, .03); s.pitch = g.uniform(.0060, .0084); s.tone, s.hue = g.uniform(-1, 1, 2); s.o = g.uniform(0, 200, 4)
    def __call__(s, x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); o = s.o; core = np.zeros(x.shape); w = y; ko = np.zeros(x.shape)
        for kx, ky, r in s.knots:  # the grain gives way to a knot like water to a stone
            dx, dy = (x - kx) / 1.7, y - ky; q = np.hypot(dx, dy) * (1 + .13 * _N[0](np.arctan2(dy, dx) * 1.3 + kx * 90, 3.1)); w = w - np.where(q > r, dy * r * r / np.maximum(q * q, 1e-9), dy) * 1.25 * np.exp(-(q / (6 * r)) ** 2); core = np.maximum(core, sstep(1.25, .80, q / r)); ko = np.where(q < 1.15 * r, 40 + q / .0019, ko)
        a = w - s.y0 - s.ty * x - .0035 * _N[0](x / .16 + o[0], w / .20 + o[1]); b = s.d + s.tz * x + .0060 * _N[1](x / .22 + o[1], w / .09 + o[2]); u = np.sqrt(a * a + b * b) / s.pitch; u = u + .30 * _N[2](u * .8 + o[3], x / .3) + .10 * _N[3](x / .035 + o[0], w / .006); u = np.where(ko > 0, ko, u); i = np.floor(u); f = u - i; k = .40 + .60 * hash01(i, s.o[0])
        early = sstep(.66, .14, f) * k; late = sstep(.55, 1., f) * k; st = _N[2](x / .085 + o[2], w / .0032 + o[1]) * .6 + _N[1](x / .20 + o[3], w / .0100 + o[0]) * .6; p = _N[3](x / .0115 + o[1], w / .00115 + o[2]); pore = sstep(.60, 1.5, p) * (.20 + .80 * early); return dict(early=early, late=late, streak=st, pore=pore, core=core, broad=_N[0](x / .13 + o[1], w / .045 + o[3]))
def grain(g): return -.00030 * g['early'] - .00028 * g['pore'] + .00010 * g['streak']  # relief in metres
class Boards:
    """Planks side by side: y = the lines between them (metres), x along. Called with x and y it gives everything the sculpt and the paint need."""
    def __init__(s, seed, y, knots={}): s.y = np.asarray(y, float); s.o = [Oak(seed * 101 + 7 * k, b - a, knots.get(k, ())) for k, (a, b) in enumerate(zip(s.y[:-1], s.y[1:]))]
    def __call__(s, x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); n = len(s.o); k = np.clip(np.searchsorted(s.y, y, 'right') - 1, 0, n - 1); a, b = s.y[k], s.y[k + 1]; out = dict(k=k, e=np.minimum(y - a, b - y), v=y - (a + b) / 2)
        for i, o in enumerate(s.o):
            m = k == i
            if not m.any(): continue
            for q, v in dict(o(x[m], out['v'][m]), tone=o.tone, hue=o.hue).items(): out.setdefault(q, np.zeros(x.shape))[m] = v
        return out
    def gap(s, y): e = np.abs(np.asarray(y, float)[:, None] - s.y).min(1); return sstep(.0050, .0026, e)  # 1 in the gaps between the planks
OAK = dict(dark='#3f2815', mid='#845a33', light='#b2824c', pore='#26160c', worn='#caa067', dirt='#150c06')  # paler than it should look: the game's warm light and tone curve make it darker and redder
def oak(g, D, stain=0.):
    """Colours of planks from their grain g. D['up']: worn edges > 0, hollows < 0. stain: darker (0..1) where metal lies on the wood."""
    up, ao = D['up'], D['ao']; v = .53 - .34 * g['early'] - .24 * g['late'] + .13 * g['streak'] + .10 * g['broad'] + .09 * g['tone'] - .16 * stain; v = np.clip(v - .42 * g['core'], 0, 1)
    c = ramp(lin(OAK['dark']), lin(OAK['mid']), v / .52); c = np.where((v > .52)[..., None], ramp(lin(OAK['mid']), lin(OAK['light']), (v - .52) / .48), c); c = ramp(c, lin(OAK['pore']), .56 * g['pore']); c = c * (1 + np.asarray(g['hue'])[..., None] * np.array([.05, 0., -.10]))
    w = np.clip((up - .10) * 1.5, 0, 1) * (1 - .5 * g['pore']); c = ramp(c, lin(OAK['worn']), .60 * w); d = np.clip((1 - ao) * 1.0 + np.clip(-up - .10, 0, 1) * 1.1 - .08 + .35 * stain, 0, 1); c = ramp(c, lin(OAK['dirt']), d ** .85 * .92); q = sstep(.0050, .0026, g['e']); c = ramp(c, lin(OAK['dirt']), .94 * q)  # the gaps are dark whatever light falls into them
    return np.clip(c, 0, 1) ** (1 / 2.2), np.clip(.70 + .14 * g['pore'] + .08 * g['early'] - .07 * g['late'] + .05 * g['broad'] - .10 * w + .25 * d + .5 * q, .2, 1), np.zeros(len(v))

# ---------------------------------------------------------------- metals and the rest
MATS.update(  # aged = straps, bands and fittings; gilt = lion, wreath, studs and raised ornament
    aged=dict(base='#6b4623', cav='#241509', edge='#d9ad6a', rough=.60, rcav=.85, metal=1, var=.16), gilt=dict(base='#e6ae52', cav='#5c3312', edge='#ffe9b6', rough=.25, rcav=.62, metal=1, var=.07), **{'black iron': dict(base='#46424a', cav='#17130f', edge='#8d8a92', rough=.52, rcav=.85, metal=1, var=.12)},
    lion=dict(base='#d69c46', cav='#2a170b', edge='#ffe2a4', rough=.40, rcav=.80, metal=1, var=.08),
    coin=dict(base='#ffd46e', cav='#7e4a10', edge='#ffeeb6', rough=.30, rcav=.60, metal=1, var=.04), silver=dict(base='#e6dfd0', cav='#4a443e', edge='#ffffff', rough=.27, rcav=.62, metal=1, var=.05),
    lining=dict(base='#d2d2d2', cav='#6a6a72', edge='#f6f6f6', rough=.84, rcav=.95, metal=0, var=.05), pearl=dict(base='#f1e9dc', cav='#a08c78', edge='#ffffff', rough=.20, rcav=.5, metal=0, var=.04), stone=dict(base='#dcdcdc', cav='#77777c', edge='#ffffff', rough=.08, rcav=.3, metal=0, var=.05), under=dict(base='#2a1a10', cav='#0f0805', edge='#4a2e1c', rough=.9, rcav=1, metal=0, var=.1))
def metal(name, patina=.55, soot=.5):
    """The kit's recipe, soot in the hollows, then verdigris where dirt and water stay: deep down, in patches."""
    def fn(D, mat):
        c, r, e = mat(name); q = np.clip((1 - D['ao']) * 1.5 - .22 + np.clip(-D['up'], 0, 1) * .55, 0, 1) * soot; c = c + (S(MATS[name]['cav']) - c) * (q * .85)[:, None]; r = r + (.85 - r) * q * .6; w = sstep(.16, .62, np.clip(-D['up'], 0, 1) * .75 + (1 - D['ao']) * .95 + .10 * D['big']) * sstep(-.5, .9, D['big'] + .5 * D['fine']) * patina; green = S('#4f6e58') * (1 + .10 * D['fine'][:, None]); return c + (green - c) * (w * .55)[:, None], np.clip(r + .30 * w, 0, 1), e
    return fn
def bronze(shine=0.):
    """Bands, straps and fittings: a dull dark ground with blotches and some green in the corners; what stands up from it (frame lines, outer edges, ornament) is rubbed bright. shine: how far the ground is polished too, where hands take hold."""
    base = metal('aged', 1.)
    def fn(D, mat):
        c, r, e = base(D, mat); r = r + .10 * np.clip(D['big'], -1, 1) * (D['ao'] > .3); p = np.clip(np.maximum(sstep(.10, .42, D['conv']) * sstep(-.25, .15, D['up']), sstep(.20, .60, D['up'])), 0, 1); p = np.maximum(p, shine * sstep(.45, .85, D['ao'])) * (1 - .5 * sstep(.3, .1, D['ao'])); g = S('#dca254') * (1 + .06 * D['big'][:, None]); return c + (g - c) * (.88 * p)[:, None], np.clip(r + (.26 - r) * .92 * p, .2, .95), e
    return fn
