"""Dust for the arena: two puffs simulated as real smoke (3D, incompressible), lit from above and from the side, baked as a flipbook.

    python puff.py <out dir> [--n 112] [--steps 96] [--px 128] [--only 0]
    node ../../embed.js dust=<out dir>/dust.webp

Sheet: 8 x 4 frames, rows 0-1 = puff A, rows 2-3 = puff B. R = how much light from above gets there, G = coverage, B = light from the right minus light
from the left (0.5 = even). Every frame is cropped to the size of its cloud: how fast it grows in the world is up to whoever throws it.
Everything is original: no footage, no library.
"""
import os
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ.setdefault(k, '1')
import argparse, sys
import numpy as np
from scipy import fft, ndimage as nd
from PIL import Image

ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--n', type=int, default=112); ap.add_argument('--steps', type=int, default=96); ap.add_argument('--px', type=int, default=128)
ap.add_argument('--only', type=int, default=-1); ap.add_argument('--q', type=int, default=84); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
FR, F = 16, np.float32


def noise(shape, cells, rng):
    """smooth noise with about `cells` lumps across the longest side, mean 0, deviation 1"""
    k = max(shape) / cells; r = nd.gaussian_filter(rng.standard_normal(shape).astype(F), k * 0.42, mode='wrap'); return (r - r.mean()) / r.std()


class Smoke:
    def __init__(s, n, seed, kind):
        s.nx, s.ny, s.nz = n, n, int(n * 0.72); s.h = 2.0 / n; sh = (s.nx, s.ny, s.nz); rng = np.random.default_rng(seed); s.rng = rng
        s.X, s.Y, s.Z = np.meshgrid(*[(np.arange(m, dtype=F) - m / 2 + 0.5) * s.h for m in sh], indexing='ij'); s.I = np.stack(np.meshgrid(*[np.arange(m, dtype=F) for m in sh], indexing='ij'))
        k = [2 * np.pi * fft.fftfreq(m, s.h).astype(F) for m in sh[:2]] + [2 * np.pi * fft.rfftfreq(sh[2], s.h).astype(F)]; s.K = np.meshgrid(*k, indexing='ij'); s.K2 = sum(a * a for a in s.K); s.K2[0, 0, 0] = 1
        # a handful of dust, not a ball of it: lumps of different size, thrown outwards at different speeds
        d = np.zeros(sh, F); v = np.zeros((3,) + sh, F); W = (1.0, 0.92, 1.0) if kind == 0 else (1.32, 0.74, 1.1); lumps = 30
        for i in range(lumps):
            u = rng.standard_normal(3); u /= np.linalg.norm(u); q = 0.19 * ((i + 0.5) / lumps) ** 0.45; c = [u[j] * q * W[j] for j in range(3)]; r = rng.uniform(0.045, 0.085)
            w = np.exp(-((s.X - c[0]) ** 2 + (s.Y - c[1]) ** 2 + (s.Z - c[2]) ** 2) / (r * r)); d += w * rng.uniform(0.6, 1.1)
            for j in range(3): v[j] += w * u[j] * W[j] * rng.uniform(0.2, 1.1)
        d *= np.clip(0.8 + 0.45 * noise(sh, 15, rng) + 0.35 * noise(sh, 32, rng), 0.0, 2.4); s.d = np.clip(d - 0.06, 0, 1.4).astype(F)
        env = np.exp(-((s.X / W[0]) ** 2 + (s.Y / W[1]) ** 2 + (s.Z / W[2]) ** 2) / 0.14)
        for cells, amp in ((8, 0.34), (15, 0.40), (30, 0.30)):
            for j in range(3): v[j] += noise(sh, cells, rng) * amp * env
        s.v = v; s.project()

    def project(s, swell=0.0):
        """nothing piles up and nothing vanishes; `swell` lets the dust itself grow (the air it was thrown with)"""
        V = [fft.rfftn(c) for c in s.v]; div = sum(k * c for k, c in zip(s.K, V))
        if swell: div = div + 1j * fft.rfftn(s.d * F(swell))
        div = div / s.K2; s.v = np.stack([fft.irfftn(c - k * div, s.d.shape).astype(F) for k, c in zip(s.K, V)])

    def back(s, f, dt, order=1): return nd.map_coordinates(f, s.I - s.v * (dt / s.h), order=order, mode='nearest', prefilter=order > 1)

    def step(s, dt, buoy, conf, drag, fade, swell, blur):
        g = lambda f, a: (np.roll(f, -1, a) - np.roll(f, 1, a)) / (2 * s.h)
        w = np.stack([g(s.v[2], 1) - g(s.v[1], 2), g(s.v[0], 2) - g(s.v[2], 0), g(s.v[1], 0) - g(s.v[0], 1)]); m = np.sqrt((w ** 2).sum(0)); n = np.stack([g(m, 0), g(m, 1), g(m, 2)]); n /= np.sqrt((n ** 2).sum(0)) + 1e-3
        s.v += (np.cross(n, w, axis=0) * conf * s.h * dt).astype(F); s.v[1] += s.d * buoy * dt; s.v *= 1 - drag * dt
        p = s.I - s.v * (dt / s.h); s.v = np.stack([nd.map_coordinates(c, p, order=1, mode='nearest') for c in s.v]).astype(F); s.project(swell)
        # density: forwards, backwards, half the error taken off (keeps the edges of the billows), and never outside what was there
        a = s.back(s.d, dt); b = nd.map_coordinates(a, s.I + s.v * (dt / s.h), order=1, mode='nearest'); c = a + 0.5 * (s.d - b); p = s.I - s.v * (dt / s.h)
        q = np.clip(np.round(p).astype(np.int32), 0, np.array(s.d.shape)[:, None, None, None] - 1); lo, hi = nd.minimum_filter(s.d, 3), nd.maximum_filter(s.d, 3); s.d = np.clip(c, lo[q[0], q[1], q[2]], hi[q[0], q[1], q[2]]).astype(F)
        if blur > 0: s.d += (nd.uniform_filter(s.d, 3) - s.d) * F(blur); s.v += (np.stack([nd.uniform_filter(c, 3) for c in s.v]) - s.v) * F(blur)
        s.d = np.maximum(0, s.d * (1 - fade * dt) - 0.05 * dt)


def light(tau, axis, flip):
    """how much light gets to every cell from one side: what is lost on the way comes back in part as light scattered many times"""
    t = np.flip(tau, axis) if flip else tau; c = np.cumsum(t, axis) - t * 0.5; c = np.flip(c, axis) if flip else c; return 0.66 * np.exp(-c) + 0.34 * np.exp(-0.22 * c)


def render(d, h, dens, cx, cy, R, px):
    """one frame: the cloud seen along z, cropped to the square of half-width R around (cx, cy)"""
    tau = d * (dens * h); cum = np.cumsum(tau, 2) - tau; w = np.exp(-cum) * (1 - np.exp(-tau)); a = w.sum(2); T, Rr, Ll = light(tau, 1, True), light(tau, 0, True), light(tau, 0, False)
    q = [(w * c).sum(2) for c in (T, Rr - Ll)]; n = d.shape[0]; u = (np.arange(px) + 0.5) / px * 2 - 1; gx = (cx + u * R) / h + n / 2 - 0.5; gy = (cy - u * R) / h + d.shape[1] / 2 - 0.5; P = np.stack(np.meshgrid(gx, gy, indexing='ij'))
    s = R / h * 2 / px * 0.5; f = [nd.map_coordinates(nd.gaussian_filter(c, max(0.0, s - 0.5)) if s > 0.5 else c, P, order=3, mode='constant') for c in [a] + q]; a = np.clip(f[0], 0, 1)
    # colour also where there is (almost) no dust, or the edges would turn dark when the picture is scaled
    out = []
    for c in f[1:]:
        N, D = c.copy(), a.copy(); k = c / np.maximum(a, 1e-4); m = np.clip((a - 0.02) / 0.06, 0, 1)
        for sg in (2, 5, 12, 40): fill = nd.gaussian_filter(N, sg) / (nd.gaussian_filter(D, sg) + 1e-6); ok = np.clip(nd.gaussian_filter(D, sg) / 0.01, 0, 1); k = k * m + (fill * ok + k * (1 - ok)) * (1 - m); m = np.maximum(m, ok)
        out.append(k)
    return a.T, out[0].T, out[1].T  # (rows from the top)


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def puff(kind):
    s = Smoke(A.n, 71 + kind * 18, kind); shots = []; at = np.round(np.linspace(0, 1, FR) ** 1.35 * (A.steps - 1) + 2).astype(int)
    for i in range(int(at[-1]) + 1):
        if i in at:
            for _ in range(int((at == i).sum())): shots.append(s.d.copy())
        t = i / A.steps; s.step(0.020, 0.35, 11.0 * max(0.0, 1 - 1.5 * t), 1.1, 0.2 + 1.3 * t, 7.0 * np.exp(-t * 7), 0.22 * min(1.0, t * 1.6))
        if i % 12 == 0: print('puff', kind, 'step', i, 'speed %.2f' % float(np.abs(s.v).max()), 'dust %.0f' % float(s.d.sum()), flush=True)
    # the window: the middle of the cloud and the radius that holds it, both smooth in time
    C, R = [], []
    for d in shots:
        p = d.sum(2); m = p.sum(); x = (p.sum(1) * s.X[:, 0, 0]).sum() / m; y = (p.sum(0) * s.Y[0, :, 0]).sum() / m; r = np.hypot(s.X[:, :, 0] - x, s.Y[:, :, 0] - y); al = 1 - np.exp(-p * s.h * 9); C.append((x, y)); R.append(np.max(r * (al > 0.10)))
    C, R = nd.gaussian_filter1d(np.array(C), 1.5, axis=0, mode='nearest'), np.maximum.accumulate(nd.gaussian_filter1d(np.array(R), 1.2, mode='nearest')) * 1.05; print('radius', np.round(R, 2)); fr = []
    for i, d in enumerate(shots):
        a, t, l = render(d, s.h, 15.0 * (R[0] / R[i]) ** 0.5 * 1.5, C[i][0], C[i][1], R[i], A.px); u = (np.arange(A.px) + 0.5) / A.px * 2 - 1; a = a * smooth(1.0, 0.86, np.hypot(u[None], u[:, None])); fr.append(np.stack([t, a, l], -1))
    return np.stack(fr)


kinds = [0, 1] if A.only < 0 else [A.only]
for k in kinds:
    f = os.path.join(A.out, 'puff%d.npy' % k)
    if not os.path.exists(f) or A.only >= 0: np.save(f, puff(k))
S = [np.load(os.path.join(A.out, 'puff%d.npy' % k)) for k in (0, 1) if os.path.exists(os.path.join(A.out, 'puff%d.npy' % k))]
if len(S) < 2: sys.exit()
W = A.px; sheet = np.zeros((4 * W, 8 * W, 3), F); tops = np.concatenate([s[..., 0][s[..., 1] > 0.15] for s in S]); lo, hi = np.percentile(tops, 1), np.percentile(tops, 99.5); sd = np.concatenate([np.abs(s[..., 2][s[..., 1] > 0.15]) for s in S]); sm = np.percentile(sd, 99); print('light above %.2f..%.2f side %.2f' % (lo, hi, sm))
for k, s in enumerate(S):
    for i in range(FR):
        r, c = k * 2 + i // 8, i % 8; q = s[i].copy(); q[..., 0] = np.clip((q[..., 0] - lo) / (hi - lo), 0, 1); q[..., 2] = np.clip(0.5 + 0.5 * q[..., 2] / sm, 0, 1); sheet[r * W:(r + 1) * W, c * W:(c + 1) * W] = q
im = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8)); im.save(os.path.join(A.out, 'dust.png')); im.save(os.path.join(A.out, 'dust.webp'), quality=A.q, method=6, use_sharp_yuv=True); print('dust.webp %.1f KB' % (os.path.getsize(os.path.join(A.out, 'dust.webp')) / 1024), im.size)
