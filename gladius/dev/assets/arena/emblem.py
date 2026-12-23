# The medallion at the centre of the arena: a sun-faced mosaic, 11 m across, tesserae of about 7 cm, half drowned in sand.
#   python emblem.py <out.webp> [preview.png]     1024 x 1024, colour of the stones; brightness 0 (pure black) marks bare sand between and beyond them
import sys, os, math
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
S = 1024; SS = 2; D = 11.0; ppm = S / D; rg = np.random.default_rng(3)
CREAM, OCHRE, RED, SLATE, BRICK, PALE = (214, 200, 168), (190, 142, 70), (138, 52, 40), (62, 70, 80), (166, 96, 62), (190, 178, 152)
def design():
    n = S * SS; im = Image.new('RGB', (n, n), (0, 0, 0)); q = ImageDraw.Draw(im); c = n / 2; k = ppm * SS; P = lambda r, a: (c + math.cos(a) * r * k, c + math.sin(a) * r * k); disc = lambda r, col: q.ellipse([c - r * k, c - r * k, c + r * k, c + r * k], fill=col)
    disc(5.3, SLATE); disc(5.12, CREAM)
    for i in range(64):  # running wave border
        a = i / 64 * 2 * math.pi; w = 2 * math.pi / 64; q.polygon([P(4.42, a), P(5.02, a + w * .5), P(4.42, a + w)], fill=RED if i % 2 else SLATE)
    disc(4.42, SLATE); disc(4.3, CREAM); N = 24
    for i in range(N):  # rays, long and wavy ones alternating
        a = i / N * 2 * math.pi; h = math.pi / N; L = 4.12 if i % 2 == 0 else 3.45; col = OCHRE if i % 2 == 0 else BRICK; pts = [P(1.72, a - h * .98)]; m = 9
        for j in range(m + 1): t = j / m; pts.append(P(1.72 + (L - 1.72) * t, a - h * .98 * (1 - t) + (.055 * math.sin(t * 9.4) if i % 2 else 0) * (1 - t * .4)))
        for j in range(m, -1, -1): t = j / m; pts.append(P(1.72 + (L - 1.72) * t, a + h * .98 * (1 - t) + (.055 * math.sin(t * 9.4) if i % 2 else 0) * (1 - t * .4)))
        q.polygon(pts, fill=col); q.line([P(1.8, a), P(L - .35, a + (.055 * math.sin(9.4) if i % 2 else 0) * .6)], fill=RED if i % 2 == 0 else SLATE, width=int(.07 * k))
    disc(1.78, SLATE); disc(1.68, OCHRE); disc(1.5, CREAM); face(q, c, k); return im
def face(q, c, k):  # a calm, frontal sun face with a crown of hair
    E = lambda x, y, rx, ry, col: q.ellipse([c + (x - rx) * k, c + (y - ry) * k, c + (x + rx) * k, c + (y + ry) * k], fill=col)
    for i in range(15): a = math.pi * (1.0 + i / 14 * 1.0); a = math.pi - .35 + (math.pi + .7) * i / 14; E(math.cos(a) * .98, math.sin(a) * 1.0, .27, .27, BRICK if i % 2 else OCHRE)
    E(0, .08, .92, 1.16, PALE); E(0, .1, .84, 1.08, (206, 176, 134)); 
    for s in (-1, 1):
        q.arc([c + (s * .4 - .3) * k, c - .48 * k, c + (s * .4 + .3) * k, c + .1 * k], 200, 340, fill=SLATE, width=int(.09 * k)); E(s * .4, -.02, .22, .12, CREAM); E(s * .4, -.02, .105, .115, SLATE); E(s * .5, .42, .2, .15, (186, 122, 86))
    q.polygon([(c - .07 * k, c - .08 * k), (c + .07 * k, c - .08 * k), (c + .17 * k, c + .46 * k), (c - .17 * k, c + .46 * k)], fill=(186, 146, 104)); q.line([(c - .17 * k, c + .47 * k), (c + .17 * k, c + .47 * k)], fill=BRICK, width=int(.06 * k)); q.polygon([(c - .3 * k, c + .74 * k), (c - .08 * k, c + .68 * k), (c, c + .71 * k), (c + .08 * k, c + .68 * k), (c + .3 * k, c + .74 * k), (c, c + .86 * k)], fill=RED)
def main(out, prev=None):
    im = np.asarray(design().resize((S, S), Image.BOX), np.float32); r = .072 * ppm / 2
    # tesserae in rings that follow the design, slightly irregular; each takes one colour
    pts = []; R = .05
    while R < 5.3: n = max(3, int(2 * math.pi * R / .074)); ph = rg.uniform(0, 6.28); a = ph + np.arange(n) / n * 2 * math.pi; pts.append(np.stack([np.cos(a) * R, np.sin(a) * R], 1) + rg.normal(0, .0055, (n, 2))); R += .074
    p = np.concatenate(pts) * ppm + S / 2; y, x = np.mgrid[0:S, 0:S] + .5; dd, ii = cKDTree(p).query(np.stack([x.ravel(), y.ravel()], 1), k=2); idx = ii[:, 0].reshape(S, S); gap = (dd[:, 1] - dd[:, 0]).reshape(S, S); pi = np.clip(p.astype(int), 0, S - 1); col = im[pi[:, 1], pi[:, 0]] * (1 + rg.normal(0, .085, (len(p), 1))) + rg.normal(0, 5, (len(p), 3))
    C = col[idx] * (.86 + .14 * np.clip(gap / 2.2, 0, 1))[..., None]; joint = np.clip(gap / 1.1, 0, 1)
    fb = lambda s, sd: (lambda n: n / n.std())(gaussian_filter(np.random.default_rng(sd).standard_normal((S, S)), s)); lost = rg.random(len(p)) < .035; rad = np.hypot(x - S / 2, y - S / 2) / ppm; cover = fb(60, 1) * .6 + fb(22, 2) * .5 + fb(7, 3) * .3; keep = np.clip((1.05 - cover + rg.normal(0, .25, len(p))[idx]) / .5, 0, 1) * (~lost[idx]) * np.clip((5.3 - rad) / .08, 0, 1)
    a = keep * (.35 + .65 * joint); lum = np.clip(C, 34, 255) * a[..., None]; Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).save(out, quality=74, method=6, use_sharp_yuv=True); print(os.path.getsize(out), len(p))
    if prev: b = np.asarray(Image.open(out).convert('RGB'), np.float32); al = np.clip(b.max(2, keepdims=True) / 60, 0, 1); sand = np.array([206, 188, 158.]); Image.fromarray(np.clip(sand * (1 - al * .9) + b * al * .9, 0, 255).astype(np.uint8)).save(prev)
if __name__ == '__main__': main(*sys.argv[1:])
