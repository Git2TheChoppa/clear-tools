"""Light the tablets: a height field out of draw.js becomes stone, bronze, iron, porphyry or gold.   python relief.py <drawn dir> <out dir> [names]"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = sys.argv[1], sys.argv[2]
N = 704
# per title: what the plate is made of, what the relief is made of
MAT = {'ti_recruit': ('lime', 'lime'), 'ti_tiro': ('patina', 'patina'), 'ti_calc': ('iron', 'iron'), 'ti_veteran': ('iron', 'iron'), 'ti_crowd': ('bronze', 'bronze'), 'ti_lion': ('bronze', 'bronze'), 'ti_wall': ('porphyry', 'gold'), 'ti_wreck': ('porphyry', 'gold'),
       'ti_rudis': ('gold', 'gold'), 'ti_chosen': ('marble', 'gold'), 'ti_m_gladius': ('bronze', 'bronze'), 'ti_m_spear': ('bronze', 'bronze'), 'ti_m_twin': ('bronze', 'bronze'), 'ti_m_maul': ('bronze', 'bronze'), 'ti_saturn': ('verde', 'gold')}
# albedo, metal, roughness (as the exponent of the highlight), colour in the hollows
M = {'lime': ((.62, .54, .42), 0, 14, (.24, .18, .12)), 'marble': ((.86, .83, .78), 0, 40, (.40, .33, .27)), 'porphyry': ((.235, .034, .058), .12, 60, (.05, .008, .014)), 'verde': ((.022, .125, .062), .12, 60, (.004, .024, .012)), 'patina': ((.44, .27, .12), .7, 20, (.07, .25, .20)), 'bronze': ((.74, .36, .125), 1, 30, (.075, .028, .010)), 'iron': ((.42, .46, .53), 1, 28, (.045, .042, .048)), 'gold': ((1.0, .535, .13), 1, 40, (.20, .055, .008))}
FIELD = {'lime': .72, 'marble': .95, 'porphyry': .9, 'verde': .9, 'patina': .62, 'bronze': .40, 'iron': .42, 'gold': .50}  # the ground behind the relief is never polished: how bright it is beside it
rng = np.random.default_rng(7)
def noise(octs):
    o = np.zeros((N, N)); t = 0
    for f, a in octs: o += a * nd.zoom(rng.standard_normal((f + 3, f + 3)), (N + 0.0) / (f + 2), order=3)[:N, :N]; t += a
    return o / t
GRAIN, FINE, VEIN = noise([(12, 1), (24, .8), (48, .6), (96, .5)]), noise([(170, 1), (300, 1)]), noise([(5, 1), (10, .7), (22, .4)])
def load(i, k): return np.asarray(Image.open(f'{SRC}/{i}-{k}.png').convert('L'), float) / 255
def dome(m, w):  # a rounded edge of width w, flat inside
    d = nd.distance_transform_edt(m > .5); x = np.clip(d / w, 0, 1); return np.sqrt(np.clip(1 - (1 - x) ** 2, 0, 1))
def lin(c): return np.asarray(c, float)
def tablet(i):
    plate, frame, sym, text = (load(i, k) for k in ('plate', 'frame', 'sym', 'text')); pm, sm = MAT[i]
    # height in pixels: the plate with its bevel, a raised frame, the relief (grey levels lie lower), letters cut in
    h = 15 * dome(plate, 15) + 7 * dome(frame, 6); lev = nd.gaussian_filter(sym, 1.2); solid = sym > .1; edge = dome(solid, 26)
    h += 21 * edge * (0.45 + 0.55 * nd.gaussian_filter(sym, 2.6)) * solid; letters = dome(text, 8); h -= 8.5 * letters
    wear = GRAIN * (1.0 if pm in ('lime', 'patina') else .45); h += wear * .9 + FINE * (.42 if pm in ('lime', 'marble', 'porphyry', 'verde') else .24)
    if pm == 'lime': h -= 6 * np.clip(GRAIN - 1.35, 0, 1)
    h = nd.gaussian_filter(h, 1.25); gy, gx = np.gradient(h); n = np.dstack([-gx, -gy, np.full_like(h, 1.0)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    ao = np.clip(1 - np.clip(nd.gaussian_filter(h, 9) - h, 0, 99) / 9, .25, 1) * np.clip(1 - np.clip(nd.gaussian_filter(h, 26) - h, 0, 99) / 34, .4, 1)
    L = lin((-.52, -.66, .62)); L /= np.linalg.norm(L); F = lin((.7, .2, .55)); F /= np.linalg.norm(F); H = L + lin((0, 0, 1)); H /= np.linalg.norm(H)
    # the shadow the relief throws away from the light
    sh = np.ones_like(h)
    for s in range(2, 30, 2): sh = np.minimum(sh, np.clip(1 - (nd.shift(h, (s * .66 * 1.0, s * .52 * 1.0), order=1, mode='nearest') - h - s * .72) / 3.5, .32, 1))
    sh = nd.gaussian_filter(sh, 1.6); dif = np.clip(n @ L, 0, 1) * sh; fil = np.clip(n @ F, 0, 1)
    R = 2 * n[..., 2:3] * n - lin((0, 0, 1)); up = -R[..., 1]; env = .20 + .85 * np.clip(.5 + up * 1.15, 0, 1) ** 2.2 + .55 * np.exp(-((up + .30) / .10) ** 2) + .30 * np.clip(R[..., 0] * -1, 0, 1)  # what polished metal sees: sky, a bright horizon, dark sand
    def shade(k):
        alb, met, gl, low = M[k]; a = np.ones((N, N, 3)) * lin(alb); hol = np.clip(1.35 - ao * 1.25 + (GRAIN * .16 if k in ('patina', 'lime') else 0), 0, 1)[..., None]
        if k == 'marble': a = a * (1 - .20 * np.clip(1 - np.abs(VEIN) * 5, 0, 1)[..., None])
        if k == 'porphyry': a = a + .30 * (nd.gaussian_filter(rng.random((N, N)), 1.5) > .575)[..., None] * lin((.85, .45, .45))
        if k == 'verde': a = a + .2 * np.clip((nd.gaussian_filter(rng.random((N, N)), 5) - .514) / .016, 0, 1)[..., None] * lin((.42, .62, .40))  # green stone with pale crystals
        if k == 'lime': a = a * (1 + .16 * GRAIN[..., None])
        a = a * (1 - hol * .86) + lin(low) * hol * .86; spec = np.clip(n @ H, 0, 1) ** gl * sh * (1.35 if met else .30 if k != 'lime' else .05)
        d = a * ((1.30 * dif + .24 * fil)[..., None] * lin((1.05, .98, .88)) + .22 * lin((.75, .85, 1.1))); m = a * (env * (.42 + .58 * sh) * ao)[..., None] * 1.25 + a * dif[..., None] * .35
        return (d * (1 - met) + m * met) * ao[..., None] ** .5 + spec[..., None] * (lin(alb) * met + lin((1, .97, .9)) * (1 - met))
    c = shade(pm); top = nd.gaussian_filter(np.maximum(np.maximum(solid.astype(float) * (.35 + .65 * nd.gaussian_filter(sym, 1.5)), frame), 1 - nd.binary_erosion(plate > .5, iterations=14)), 2.0)[..., None]; c = c * (FIELD[pm] + (1 - FIELD[pm]) * top); ink = nd.gaussian_filter(text, .8)[..., None]
    if sm == pm: c = c * (1 - ink * .72)
    if sm != pm: k = nd.gaussian_filter(np.maximum((solid & (sym > .1)).astype(float), np.maximum(frame, text)), 1.0)[..., None]; g = shade(sm); g = np.maximum(g, lin(M[sm][0]) * .62 * ink) if pm in ('porphyry', 'verde') else g; c = c * (1 - k) + g * k
    c = c * .60; c = np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - .055)
    a = nd.gaussian_filter(plate, 1.0); s = nd.gaussian_filter(nd.shift(plate, (14, 5)), 10) * .55 * (1 - a); A = a + s; rgb = c * (a / np.maximum(A, 1e-4))[..., None]
    im = Image.fromarray((np.dstack([rgb, A]).clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); return im
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else list(MAT)
for i in ONLY: tablet(i).resize((176, 176), Image.LANCZOS).save(f'{OUT}/{i}.png'); print(i)
