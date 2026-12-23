# Stonework. python stone.py <stone.webp> <trim.webp> [preview prefix]
#   stone.webp 2048 x 1024: left = height, right = albedo of a 4 m tile of travertine ashlar (8 courses of 0.5 m, staggered blocks of 1 m)
#   trim.webp  1024 x 1024: height of carved bands, each tiling sideways over 4 m (rows listed in TRIM); the last quarter is a 512 px marble albedo
import sys, os
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
S = 1024; px = 256.0; rg = np.random.default_rng(5); W = dict(mode='wrap')
def noise(sig, seed, shape=(S, S)):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal(shape), sig, **W); return (n - n.mean()) / n.std()
def fbm(base, octs, seed, gain=.5, shape=(S, S)):
    o = 0; a = 1; t = 0
    for i in range(octs): o = o + noise(tuple(np.atleast_1d(base) / 2 ** i) if np.ndim(base) else base / 2 ** i, seed + i, shape) * a; t += a * a; a *= gain
    return o / np.sqrt(t)
yy, xx = np.mgrid[0:S, 0:S].astype(float)
def stone():
    CH, CWd = 128, 256; wx, wy = noise(26, 1) * 1.3, noise(26, 2) * 1.3; row = np.floor((yy + wy) / CH) % 8; off = np.array([0, .5, .18, .68, .05, .55, .3, .8])[row.astype(int)] * CWd; wid = np.array([1, 1, 1, 1, 1, 1, 1, 1])[row.astype(int)]
    u = (xx + wx + off) % S; col = np.floor(u / CWd); fu = u % CWd; fv = (yy + wy) % CH; e = np.minimum(np.minimum(fu, CWd - fu), np.minimum(fv, CH - fv)); bid = (row * 4 + col).astype(int)
    tilt = rg.normal(0, 1, (32, 3)); tone = rg.normal(0, 1, 32); chip = np.clip(fbm(9, 3, 30) - .55, 0, 3) * 5; e2 = e - chip * (e < 22)
    H = 9 * np.clip((e2 - .8) / 3.6, 0, 1) ** .8 - 9 + tilt[bid, 0] * 1.5 + (fu / CWd - .5) * tilt[bid, 1] * 1.6 + (fv / CH - .5) * tilt[bid, 2] * 1.6
    bed = fbm((3.2, 34), 4, 60); pit = np.clip(fbm((2.2, 9), 3, 70) - .95, 0, 2); pit2 = np.clip(fbm((1.1, 3.2), 2, 80) - 1.35, 0, 2); face = np.clip((e - 5) / 8, 0, 1)
    H = H + (bed * .5 - pit * 3.6 - pit2 * 2.4) * face + noise(1.1, 90) * .22 + fbm(40, 3, 95) * .8
    A = tone[bid] * .33 + bed * .2 + fbm(70, 4, 110) * .32 - pit * 1.0 * face - pit2 * .8 * face + noise(.8, 120) * .1; joint = np.exp(-(np.clip(e2, 0, 99) / 2.0) ** 2); A = A - joint * 1.5 - np.exp(-(np.clip(e2, 0, 99) / 9) ** 2) * .3
    return H, A, 26.0
def tile(prof, period, n): return prof
def trims():  # heights in millimetres
    T = np.zeros((512, S)); u = xx[:512] / px  # metres along
    def band(y0, h, f): v = (np.arange(h) + .5)[:, None] / h; T[y0:y0 + h] = f(xx[:h], v)
    def egg(x, v):  # egg and dart on a quarter round, between two fillets
        P = 32.0; t = (x % P) / P - .5; q = (v - .14) / .72; ok = (q > 0) & (q < 1); body = np.sqrt(np.clip(1 - ((q - .05) / 1.0) ** 2, 0, 1)); eg = 1 - (t / .3) ** 2 - ((q - .42) / .5) ** 2; sh = 1 - (t / .42) ** 2 - ((q - .4) / .62) ** 2
        r = 20 + 14 * (1 - q) + np.where(sh > 0, -9 * np.clip(sh * 6, 0, 1), 0) + np.where(eg > 0, 9 + 13 * np.sqrt(np.clip(eg, 0, 1)), 0); dart = np.clip(1 - np.abs(np.abs(t) - .5) / (.05 * (1.15 - q)), 0, 1) * 9; r = r + dart; return np.where(ok, r, 40)
    def dent(x, v): P = 32.0; t = (x % P) / P; on = (np.abs(t - .5) < .31) & (v > .2) & (v < .86); return np.where(v < .2, 44, np.where(on, 38, 8 + 6 * v))
    def bead(x, v): P = 64.0; t = (x % P) / P; a = 1 - ((t - .32) / .26) ** 2 - ((v - .5) / .36) ** 2; b = 1 - ((t - .74) / .05) ** 2 - ((v - .5) / .36) ** 2; c = 1 - ((t - .88) / .05) ** 2 - ((v - .5) / .36) ** 2; return 6 + 30 * np.sqrt(np.clip(np.maximum(np.maximum(a, b), c), 0, 1))
    def key(x, v):  # meander, one unit is 128 px
        P = 128.0; t = (x % P) / P * 8; w = v * 8; g = np.zeros_like(t * v)
        for x0, y0, x1, y1 in [(0, 6, 8, 7), (0, 1, 1, 7), (0, 1, 6, 2), (5, 1, 6, 5), (2, 4, 6, 5), (2, 3, 3, 5)]: g = np.maximum(g, ((t >= x0) & (t < x1) & (w >= y0) & (w < y1)) * 1.0)
        return np.where((v < .05) | (v > .95), 26, 6 + 18 * g)
    def laurel(x, v):  # a bound garland of leaves
        P = 42.666; k = np.floor(x / P); r = np.zeros_like(x * v); c = 1 - ((v - .5) / .46) ** 2; r = 6 + 26 * np.sqrt(np.clip(c, 0, 1))
        for d, s in ((0, 1), (.5, -1), (.25, .25)):
            t = ((x / P + d) % 1) - .5; w = (v - .5 - s * .17); a = t * .8 + w * s * .9; b = w * .8 - t * s * .55; lf = 1 - (a / .5) ** 2 - (b / .17) ** 2; r = np.where(lf > 0, np.maximum(r, 24 + 18 * np.sqrt(np.clip(lf, 0, 1)) - 6 * np.exp(-(b / .025) ** 2)), r)
        return r
    def flute(x, v): P = 32.0; t = (x % P) / P - .5; return 30 - 20 * np.sqrt(np.clip(1 - (t / .4) ** 2, 0, 1))
    def scroll(x, v):  # running wave
        P = 128.0; t = (x % P) / P; X = (t - .5) * 2.2; Y = (.52 - v) * 2.0; r = np.hypot(X, Y * 1.0); a = np.arctan2(Y, X); sp = np.sin(a * 1 + r * 9.5); g = np.clip(sp * 3, 0, 1) * (r < .95) + (Y < -.62) * 1.0; return np.where((v < .06) | (v > .94), 26, 8 + 18 * np.clip(g, 0, 1))
    band(0, 64, egg); band(64, 48, dent); band(112, 24, bead); band(136, 96, key); band(232, 72, laurel); band(304, 96, flute); band(400, 112, scroll)
    T = gaussian_filter(T, (1.1, 1.1), mode=('nearest', 'wrap')); T += gaussian_filter(rg.standard_normal(T.shape), .9) * .8 - np.clip(gaussian_filter(rg.standard_normal(T.shape), 4) * 9 - 1.4, 0, 3) * 3; return T, 52.0
def marble():
    s = 512; n = fbm(70, 5, 200, .55, (s, s)); m = fbm(46, 4, 220, .5, (s, s)); y, x = np.mgrid[0:s, 0:s] / s * 2 * np.pi; v = np.abs(np.sin(x + 2 * y + n * 2.1)); v2 = np.abs(np.sin(2 * x - y + m * 2.4 + 1)); vein = np.exp(-v / .035) * .9 + np.exp(-v / .2) * .28; fine = np.exp(-v2 / .02) * .4 + np.exp(-v2 / .13) * .12
    return np.clip(.86 + n * .035 + m * .03 - vein * .42 * np.clip(m * .5 + .8, .2, 1.4) - fine * .3, 0, 1)
if __name__ == '__main__':
    H, A, R = stone(); h = np.clip((H + 14) / R, 0, 1); a = np.clip(A / 5.2 + .58, 0, 1); q = 66
    Image.fromarray((np.concatenate([h, a], 1) * 255 + .5).astype(np.uint8)).convert('RGB').save(sys.argv[1], quality=q, method=6)
    T, TR = trims(); t = np.clip(T / TR, 0, 1); mb = marble(); low = np.concatenate([mb, np.roll(mb, 256, 0)[:, ::-1]], 1); Image.fromarray((np.concatenate([t, low], 0) * 255 + .5).astype(np.uint8)).convert('RGB').save(sys.argv[2], quality=72, method=6)
    print('stone h', h.min().round(2), h.max().round(2), 'a', a.min().round(2), a.max().round(2), [os.path.getsize(p) for p in sys.argv[1:3]])
    if len(sys.argv) > 3:
        def lit(h, a, R, tint): g = R / 1000 * px / 2; nx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * g; ny = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * g; l = 1 / np.sqrt(nx ** 2 + ny ** 2 + 1); L = np.array([.5, .55, .67]); d = np.clip((nx * L[0] + ny * L[1] + L[2]) * l, 0, 1); c = np.array(tint) * a[..., None] * (d[..., None] * np.array([1, .95, .86]) * .95 + np.array([.2, .235, .33])); return (np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
        k = np.array(Image.open(sys.argv[1]).convert('L'), float) / 255; Image.fromarray(lit(k[:, :S], .55 + k[:, S:] * .75, R, (.62, .55, .44))).save(sys.argv[3] + 'stone.png'); k = np.array(Image.open(sys.argv[2]).convert('L'), float) / 255; im = lit(k[:512], np.ones((512, S)), TR, (.74, .7, .62)); m2 = (np.clip(k[512:, :, None] * np.array([.78, .74, .68]), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); Image.fromarray(np.concatenate([im, m2], 0)).save(sys.argv[3] + 'trim.png')
