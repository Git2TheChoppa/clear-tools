#!/usr/bin/env python3
"""Bakes the ball of the Harpastum mode: python3 bake.py <outdir>  (needs numpy and Pillow; everything is drawn here, nothing is sampled from elsewhere)

One square tile holds two of the eight triangular panels of the ball: ivory leather in the lower-left triangle (uv = a, b), oxblood leather in the
upper-right one (uv = 1 - a, 1 - b). a, b, c = 1 - a - b are the weights of the three poles; the page's ballGeo() maps them to the sphere the same way.
  ballC.webp  colour          ballN.webp  normals (cotangent frame: x = -dh/du, y = -dh/dv)          ballM.webp  R enamel line, G roughness, B metal
"""
import sys, os
import numpy as np
from PIL import Image

out = sys.argv[1] if len(sys.argv) > 1 else '.'
N, SS = 512, 2
S = N * SS
rng = np.random.default_rng(11)
v, u = np.mgrid[0:S, 0:S].astype(np.float32)
u = (u + .5) / S; v = 1 - (v + .5) / S                       # image rows run down, v runs up
dark = u + v > 1
a = np.where(dark, 1 - u, u); b = np.where(dark, 1 - v, v); c = np.clip(1 - a - b, 0, 1)
P = np.stack([np.sin(k * np.pi / 2) for k in (a, b, c)], -1); P /= np.linalg.norm(P, axis=-1, keepdims=True)
m = P.min(-1); M = P.max(-1)
ss = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))
bow = lambda t: np.maximum(0, np.sin(np.pi * np.clip(t, 0, 1)))     # 0 at both ends, 1 in the middle
def blur(x, r):                                              # wrap-around gaussian through the spectrum
    f = np.fft.fftfreq(S)[:, None] ** 2 + np.fft.rfftfreq(S)[None, :] ** 2
    return np.fft.irfft2(np.fft.rfft2(x) * np.exp(-2 * np.pi ** 2 * r * r * f), s=(S, S)).astype(np.float32)
def noise(r): n = blur(rng.standard_normal((S, S)), r); return n / n.std()

HW = .105                                                    # half width of a bronze band (sine of the angle)
band = 1 - ss(HW - .006, HW + .004, m)
# coordinates along and across the nearest band: phi runs from pole to pole
srt = np.sort(P, -1); phi = np.degrees(np.arctan2(srt[..., 1], srt[..., 2]))      # 0 at a pole .. 45 half way
pole = np.degrees(np.arccos(np.clip(M, -1, 1)))              # angle from the nearest pole
# ---- leather
grain = np.abs(noise(2.2)) * .5 + np.abs(noise(4.5)) * .35   # creased cells
grain = blur(grain, .8); grain = (grain - grain.mean()) / grain.std()
wear = noise(46) * .6 + noise(17) * .4; fine = noise(1.2)
ivory, ox = np.array([238, 208, 156.]) / 255, np.array([132, 38, 28.]) / 255
base = np.where(dark[..., None], ox, ivory)
col = base * (1 + .045 * wear[..., None] + .035 * grain[..., None] + .02 * fine[..., None])
col *= (.74 + .26 * ss(HW, HW + .13, m))[..., None]          # shade under the band
soft = -np.log(np.exp(-13 * P).sum(-1)) / 13                 # the same distance without ridges between the three sides
h = .9 * ss(HW - .12, .5, soft) + .010 * grain + .012 * wear
# a double seam along each band: a groove with stitches lying across it
seam = np.exp(-((m - .165) / .0085) ** 2); dash = ss(.25, .55, np.abs(np.mod(phi * .55, 1) - .5) * 2)
thread = seam * (1 - dash) * (1 - band) * (pole > 17)
h -= .055 * np.exp(-((m - .165) / .013) ** 2); h += .075 * thread
tc = np.where(dark[..., None], np.array([226, 178, 96.]) / 255, np.array([116, 62, 36.]) / 255)
col = col * (1 - .8 * thread[..., None]) + tc * .8 * thread[..., None]; col *= (1 - .28 * np.exp(-((m - .165) / .016) ** 2) * (1 - thread))[..., None]
# embossed badge in the middle of each panel, the same seen from all three corners: three leaves and a ring; a star on the dark ones
mid = np.array([1, 1, 1.]) / np.sqrt(3); r = np.arccos(np.clip(P @ mid, -1, 1))
e1 = np.array([1, -.5, -.5]) / np.sqrt(1.5); e2 = np.cross(mid, e1); th = np.arctan2(P @ e2, P @ e1)
leaf = lambda n, r0, r1, w, rot: np.clip(1 - np.abs(np.mod((th - rot) / (2 * np.pi) * n + .5, 1) - .5) * 2 / np.maximum(1e-3, w * bow((r - r0) / (r1 - r0)) ** .7), 0, 1) * ((r > r0) & (r < r1))
ring = lambda r0, w: np.exp(-((r - r0) / w) ** 2)
badge_i = np.maximum.reduce([ss(0, .35, leaf(3, .06, .275, .62, 0)), .8 * ss(0, .35, leaf(3, .05, .19, .4, np.pi / 3)), ring(.33, .012), .8 * ring(.365, .007)])
badge_d = np.maximum.reduce([ss(0, .3, leaf(6, .02, .24, .42, 0)), ring(.285, .012), .7 * ss(.02, .012, np.hypot(r - .285, 0))])
badge = np.where(dark, badge_d, badge_i) * (1 - band)
h += .05 * badge; gilt = np.where(dark, 1., 0.) * ss(.3, .8, badge)
col = np.where(dark[..., None], col * (1 - .85 * gilt[..., None]) + np.array([205, 150, 62.]) / 255 * .85 * gilt[..., None], col * (1 - .5 * ss(.25, .8, badge))[..., None])
# ---- bronze
ham = noise(7); bz = np.array([240, 178, 82.]) / 255
bev = ss(HW, HW - .02, m)                                    # rolled edge
hb = 1.15 + .11 * np.exp(-((m - HW + .013) / .010) ** 2) + .012 * ham - .05 * (m < .031)
riv = np.zeros((S, S), np.float32)
for d in (26, 35, 44): riv = np.maximum(riv, np.clip(1 - (np.hypot((phi - d) * np.pi / 180, m - .062) / .0165) ** 2, 0, 1))
hb += .10 * np.sqrt(riv)
bc = bz * (.92 + .05 * ham[..., None]) * (.55 + .45 * ss(HW, HW - .025, m))[..., None]; bc *= (1 - .45 * np.exp(-((np.sqrt(np.clip(1 - riv, 0, 1)) - 1) / .22) ** 2) * (riv > 0))[..., None]
enam = 1 - ss(.022, .029, m); bc = bc * (1 - enam[..., None]) + np.array([.93, .9, .84]) * enam[..., None]
# bosses where the bands cross: a dished disc with a beaded rim and eight petals
R0 = 15.5; boss = 1 - ss(R0 - .4, R0 + .3, pole)
two = np.sort(P, -1)[..., :2]; az = np.arctan2(two[..., 0], two[..., 1])                      # 0..45 degrees, mirrored round the pole
q = pole / R0; hp = 1.32 + .14 * np.exp(-((q - .9) / .07) ** 2) - .10 * ss(.8, .2, q) + .22 * np.clip(1 - (q / .3) ** 2, 0, 1)
pet = np.clip(1 - np.abs(np.mod(az / (np.pi / 4) + .5, 1) - .5) * 2 / np.maximum(1e-3, .85 * bow((q - .3) / .5) ** .6), 0, 1) * ((q > .3) & (q < .8)); hp += .10 * ss(0, .5, pet)
pc = bz * (1.0 + .04 * ham[..., None]) * (.7 + .3 * ss(1, .86, q))[..., None] * (.72 + .28 * np.maximum(ss(0, .4, pet), np.maximum(ss(.36, .28, q), ss(.8, .86, q))))[..., None]
h = np.where(band > .5, hb, h); h = np.where(boss > .5, hp, h)
metal = np.maximum(band * (1 - enam), 0); metal = np.where(boss > .5, 1., metal); metal = np.maximum(metal, .75 * gilt)
enam = np.where(boss > .5, ss(.30, .22, q) * .9, enam)
col = np.where((band > .5)[..., None], bc, col); col = np.where((boss > .5)[..., None], pc, col); col = np.where((boss > .5)[..., None] & (enam > .5)[..., None], np.array([.93, .9, .84]), col)
rough = np.where(dark, .5, .62) + .05 * wear + .03 * grain; rough = np.where(band > .5, .30 + .035 * ham, rough); rough = np.where(boss > .5, .27 + .03 * ham, rough); rough = np.where(enam > .5, .22, rough); rough = np.where(gilt > .4, .42, rough)
# ---- normals: the diagonal between the two panels lies under a band, so one-sided differences there do no harm
h = blur(h, .9); du = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * S; dv = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * S
edge = np.minimum.reduce([u, 1 - u, v, 1 - v, np.abs(u + v - 1) / 1.414]); keep = ss(1.5 / S, 4 / S, edge)
k = .075; nx, ny = -du * k * keep, -dv * k * keep; l = np.sqrt(nx * nx + ny * ny + 1); nrm = np.stack([nx / l, ny / l, 1 / l], -1) * .5 + .5

def save(name, img, n, q):
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).resize((n, n), Image.LANCZOS); p = os.path.join(out, name); im.save(p, quality=q, method=6); print(name, im.size, os.path.getsize(p))
save('ballC.webp', col, N, 82); save('ballN.webp', nrm, N, 74); save('ballM.webp', np.stack([enam, rough, metal], -1), N // 2, 80)
