# Tileable arena sand, 1024 px = 4 m. Two grey pictures in one file, left = height, right = albedo variation; the page turns the height into a
# normal map while it loads (a lossy picture keeps grey detail well and normal maps badly).      python ground.py <out.webp> [preview.png] [quality]
import sys, os
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
S = 1024; M = 4.0; px = S / M; rg = np.random.default_rng(23)
wrap = dict(mode='wrap')
def noise(sig, seed):  # tileable gaussian noise, unit variance
    n = gaussian_filter(np.random.default_rng(seed).standard_normal((S, S)), sig, **wrap); return (n - n.mean()) / n.std()
def fbm(base, octs, seed, gain=.5):
    o = 0; a = 1; t = 0
    for i in range(octs): o = o + noise(base / 2 ** i, seed + i) * a; t += a * a; a *= gain
    return o / np.sqrt(t)
yy, xx = np.mgrid[0:S, 0:S].astype(float)
def box(cx, cy, ang, w, l, pad=1.7):  # index grid and local coordinates (u along, v across) of a rotated, wrapped window
    R = int(pad * max(w, l)) + 2; j = np.arange(int(cy) - R, int(cy) + R + 1); i = np.arange(int(cx) - R, int(cx) + R + 1); I, J = np.meshgrid(i, j); dx, dy = I - cx, J - cy; c, s = np.cos(ang), np.sin(ang)
    return np.ix_(j % S, i % S), (dx * c + dy * s) / l, (-dx * s + dy * c) / w
wob = [fbm(16, 2, 500 + k) for k in range(2)]
# trampled ground: every step flattens what was there before, sinks a soft hollow and pushes a rounded rim up around it (heights in millimetres)
H = fbm(110, 3, 100) * 5 + fbm(26, 3, 120) * 2.2
def step(cx, cy, a, w, l, dep, side, sharp):
    ix, u, v = box(cx, cy, a, w, l); u = u + wob[0][ix] * .07; v = v + wob[1][ix] * .09
    if sharp > .5: v = v * (1 + .32 * np.exp(-((u + .12) / .3) ** 2)) + side * .1 * u ** 2      # a waist between heel and ball
    r = np.sqrt(u * u + v * v); inn = 1 / (1 + np.exp((r - 1) * (4.6 + 5 * sharp))); rim = np.exp(-((r - 1.42) / .34) ** 2) * (.6 + .4 * np.clip(-u * 1.3, -1, 1)); base = float(np.median(H[ix]))
    prof = base - dep * (1 - .3 * r ** 2 + .35 * np.clip(-u - .3, 0, 1) - .25 * np.exp(-((u + .1) / .25) ** 2))
    H[ix] = H[ix] * (1 - inn * .8) + prof * inn * .8 + rim * dep * .7
for k in range(360):  # old, worn-in steps first, a few crisp ones on top
    f = k / 360; sharp = 0 if f < .86 else rg.uniform(.2, .8); step(rg.uniform(0, S), rg.uniform(0, S), rg.uniform(0, 6.283), px * rg.uniform(.055, .1), px * rg.uniform(.1, .17), rg.uniform(5, 14) * (.8 + .4 * f), 1 if k % 2 else -1, sharp)
    if k % 40 == 39: H = gaussian_filter(H, 3.0, **wrap) + noise(5, 600 + k) * .35
H = gaussian_filter(H, 1.8, **wrap)
for _ in range(7):  # drag marks of heels and shield rims
    ix, u, v = box(rg.uniform(0, S), rg.uniform(0, S), rg.uniform(0, 6.283), px * rg.uniform(.02, .045), px * rg.uniform(.2, .5)); v = v + 1.1 * np.sin(u * 1.9 + v * .1) + wob[0][ix] * .25; e = np.exp(-(u / .7) ** 2); H[ix] += (-np.exp(-v ** 2 * 1.4) * 4 + 2.2 * np.exp(-((np.abs(v) - 1.5) / .6) ** 2)) * e
# crumbs of clotted sand gather in the hollows, grit lies everywhere
low = gaussian_filter(H, 26, **wrap) - H; low = np.clip(low / low.std(), -1, 2); grit = np.zeros((S, S)); tone = np.zeros((S, S))
for _ in range(5200):
    x, y = rg.uniform(0, S), rg.uniform(0, S)
    if low[int(y) % S, int(x) % S] < rg.uniform(-1.2, 1.4): continue
    r = min(1.0 + px * .003 * rg.pareto(2.4), 5.5); k = rg.uniform(.6, 1); b = rg.normal(0, 1); ix, u, v = box(x, y, rg.uniform(0, 3), r * k, r, 1.2); f = np.sqrt(np.clip(1 - u * u - v * v, 0, 1)); grit[ix] = np.maximum(grit[ix], f * r * 1.15); tone[ix] = np.where(f > .2, b, tone[ix])
H = H + grit + noise(1.0, 300) * .32 + noise(2.6, 301) * .45
cav = H - gaussian_filter(H, 7, **wrap); cav2 = H - gaussian_filter(H, 30, **wrap); A = np.tanh(cav / 2.2) * .3 + np.tanh(cav2 / 9) * .22 + fbm(70, 6, 400, .62) * .3 + noise(.6, 420) * .26 + noise(1.3, 421) * .16 + np.clip(tone, -1.5, 1.5) * .3
R = 56.0; h = np.clip((H - H.mean()) / R + .5, 0, 1); a = np.clip((A - A.mean()) / (6.2 * A.std()) + .5, 0, 1)     # height range in the file: 56 mm
out = np.concatenate([h, a], 1); q = int(sys.argv[3]) if len(sys.argv) > 3 else 62
Image.fromarray((out * 255 + .5).astype(np.uint8)).convert('RGB').save(sys.argv[1], quality=q, method=6); print('height range mm', H.min().round(1), H.max().round(1), 'std', H.std().round(2), 'bytes', os.path.getsize(sys.argv[1]))
if len(sys.argv) > 2:  # lit preview, 2 x 2 tiles
    k = np.array(Image.open(sys.argv[1]).convert('L'), float) / 255; h, a = k[:, :S], k[:, S:]; g = R / 1000 * px / 2; nx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * g; ny = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * g; l = 1 / np.sqrt(nx ** 2 + ny ** 2 + 1); L = np.array([.62, .35, .7]); L /= np.linalg.norm(L); d = np.clip((nx * L[0] + ny * L[1] + L[2]) * l, 0, 1)
    c = np.stack([.62 * (1 + (a - .5) * .7), .52 * (1 + (a - .5) * .76), .385 * (1 + (a - .5) * .86)], 2) * (d[..., None] * np.array([1, .95, .86]) * .85 + np.array([.2, .235, .33])); c = np.tile(c, (2, 2, 1)); Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).resize((1400, 1400), Image.LANCZOS).save(sys.argv[2])
