# From baked masks to textures: material recipes of the kit (the gladiator's own from bake.MATS plus a few that only the gear needs).
import numpy as np, bake as B
from bake import S
from scipy.ndimage import gaussian_filter, map_coordinates
MATS = dict(B.MATS, plate=dict(B.MATS['plate'], rough=.40), hair=dict(base='#d2d2d2', cav='#4c4c58', edge='#f6f6f6', rough=.74, rcav=.9, metal=0, var=.08), feather=dict(base='#e9dfca', cav='#8d7c62', edge='#fffaf0', rough=.72, rcav=.9, metal=0, var=.06), fur=dict(base='#c08a4a', cav='#54300f', edge='#eccb92', rough=.80, rcav=.95, metal=0, var=.10), ruff=dict(base='#ad7236', cav='#855226', edge='#c48a4a', rough=.80, rcav=.95, metal=0, var=.10), rufftip=dict(base='#dcaa60', cav='#b98343', edge='#ecc584', rough=.78, rcav=.95, metal=0, var=.09), mane=dict(base='#6d3f1b', cav='#4a2910', edge='#875428', rough=.80, rcav=.95, metal=0, var=.13), manetip=dict(base='#a96f33', cav='#804e21', edge='#c48f4f', rough=.78, rcav=.95, metal=0, var=.11), underfur=dict(base='#46280f', cav='#2c1808', edge='#5c371a', rough=.86, rcav=.95, metal=0, var=.10),
    furpale=dict(base='#e6d2ab', cav='#8a6436', edge='#fff4da', rough=.82, rcav=.95, metal=0, var=.06), furdark=dict(base='#7d4a1c', cav='#2a1507', edge='#b98346', rough=.80, rcav=.95, metal=0, var=.10), nose=dict(base='#2c1814', cav='#0e0605', edge='#5a3a30', rough=.42, rcav=.8, metal=0, var=.06), amber=dict(base='#e8a020', cav='#5a2404', edge='#ffd860', rough=.12, rcav=.4, metal=0, var=.05), ivory=dict(base='#efe3c4', cav='#8a6a3c', edge='#fffaf0', rough=.34, rcav=.7, metal=0, var=.05), mouth=dict(base='#5a1c18', cav='#1c0605', edge='#8a3a30', rough=.55, rcav=.9, metal=0, var=.08), paint=dict(base='#cfcfcf', cav='#5c564e', edge='#f2ede2', rough=.62, rcav=.9, metal=0, var=.09), ash=dict(base='#a8794a', cav='#4a2c14', edge='#d6ac78', rough=.62, rcav=.9, metal=0, var=.16), plank=dict(base='#7f5630', cav='#2c1b0d', edge='#b08350', rough=.74, rcav=.95, metal=0, var=.20), plank2=dict(base='#6f4624', cav='#28170a', edge='#a6764a', rough=.70, rcav=.95, metal=0, var=.18),
    glass=dict(base='#17131f', cav='#07050b', edge='#6a6192', rough=.20, rcav=.34, metal=0, var=.10), violet=dict(base='#9a5cff', cav='#5a1fd0', edge='#d9c2ff', rough=.30, rcav=.5, metal=0, var=.10), scorched=dict(base='#2d2827', cav='#0f0b0a', edge='#5f5550', rough=.60, rcav=.9, metal=.0, var=.14), lava=dict(base='#ff8a24', cav='#ff5a10', edge='#ffd27a', rough=.60, rcav=.7, metal=0, var=.12), ruby=dict(base='#9c1420', cav='#3a0408', edge='#ff6a60', rough=.16, rcav=.5, metal=0, var=.05), void=dict(base='#1a1412', cav='#050404', edge='#2a201b', rough=.95, rcav=1, metal=0, var=.05))
class Noise:  # smooth random numbers over space, so that patches run on across chart borders
    def __init__(s, seed, n=48): s.g = np.random.default_rng(seed).standard_normal((n, n, n)).astype(np.float32); s.n = n
    def __call__(s, P, size, octaves=3):
        o = 0; a = 1.; t = 0
        for i in range(octaves): o = o + a * map_coordinates(s.g, (P / size * 2 ** i + 11.3 * i).T % s.n, order=1, mode='grid-wrap'); t += a * a; a *= .6
        return o / np.sqrt(t) * 1.35
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
MATS.update({'blade': dict(base='#98a4b5', cav='#2b2f38', edge='#f4f8ff', rough=.27, rcav=.62, metal=1, var=.05), 'patina': dict(base='#b98448', cav='#3c6a58', edge='#f2d59a', rough=.36, rcav=.80, metal=1, var=.12), 'thin glass': dict(base='#4b4068', cav='#17121f', edge='#a79fd2', rough=.20, rcav=.34, metal=0, var=.10), 'lava white': dict(base='#fff0c4', cav='#ffc060', edge='#ffffff', rough=.60, rcav=.7, metal=0, var=.06), 'lava red': dict(base='#f04a14', cav='#c02a06', edge='#ff7a30', rough=.60, rcav=.7, metal=0, var=.12), 'sunlit': dict(base='#ffe39a', cav='#c98f2e', edge='#fff6d8', rough=.24, rcav=.6, metal=1, var=.04), 'platedeep': dict(base='#7f7f85', cav='#383533', edge='#c4c4c8', rough=.56, rcav=.82, metal=.5, var=.09), 'enamel': dict(base='#dcdcdc', cav='#6c6672', edge='#ffffff', rough=.30, rcav=.70, metal=0, var=.05), 'stained': dict(base='#5f3a24', cav='#29160b', edge='#96653f', rough=.52, rcav=.88, metal=0, var=.17), 'dark steel': dict(base='#7b828d', cav='#24262c', edge='#eaf0f8', rough=.33, rcav=.72, metal=1, var=.09)})
MATS.update({'verdigris': dict(base='#4f9080', cav='#234a42', edge='#a8d6c0', rough=.78, rcav=.92, metal=0, var=.14), 'dusk': dict(base='#4a2390', cav='#250c55', edge='#8a5ae0', rough=.22, rcav=.4, metal=0, var=.12), 'edge': dict(base='#dfe4ea', cav='#8b9098', edge='#ffffff', rough=.20, rcav=.5, metal=1, var=.05), 'dark iron': dict(base='#5d5b62', cav='#1d1a19', edge='#b4b2b8', rough=.46, rcav=.85, metal=1, var=.13), 'hot iron': dict(base='#8c2a10', cav='#5a1406', edge='#c8501c', rough=.60, rcav=.8, metal=0, var=.12)})
def recipe(M, D):  # one material -> colour, roughness, metal code for the points in D (occlusion, relief, noise)
    base, cav, edge = S(M['base']), S(M['cav']), S(M['edge']); dirt = np.clip((1 - D['ao']) * 1.05 + np.clip(-D['up'], 0, 1) * .95 - .10 + .10 * D['big'], 0, 1) ** 1.1; wear = np.clip(np.clip(D['up'] - .12, 0, 1) * 1.5 * (1 + .35 * D['fine']), 0, 1); v = 1 + M['var'] * (.55 * D['big'] + .45 * D['fine']) * .7
    c = base * v[:, None]; c = c * (1 - dirt[:, None]) + cav * dirt[:, None]; c = c * (1 - wear[:, None] * .8) + edge * wear[:, None] * .8; return c, np.clip(M['rough'] + (M['rcav'] - M['rough']) * dirt - .10 * wear + .055 * D['big'] + .03 * D['fine'], .13, 1), M['metal'] * (1 - (.12 if M['metal'] > .9 else .30) * dirt)
def mix(a, b, t): return tuple(x * (1 - (t[:, None] if np.ndim(x) == 2 else t)) + y * (t[:, None] if np.ndim(y) == 2 else t) for x, y in zip(a, b))
def layers(p, D):  # the materials of a part: base (or its own painting function), then the second and the third mask
    fn = p.kw.get('paint'); q = fn(D, lambda name: recipe(MATS[name], D)) if fn else recipe(MATS[p.mat], D)
    for mk, nm in ((D['trim'], p.trim), (D['ext'], p.xmat)):
        if nm and mk.max() > .02: q = mix(q, nm(D, lambda name: recipe(MATS[name], D)) if callable(nm) else recipe(MATS[nm], D), ss(0, 1, mk * 1.6 - .2))
    return q
def own(a, W, sigma):  # a blur that never looks across the border of a chart (W: number of the chart every texel belongs to)
    from scipy.ndimage import find_objects; out = np.array(a, np.float32); f = lambda x: gaussian_filter(x, (sigma, sigma, 0)[:x.ndim], mode='constant')
    for i, s in enumerate(find_objects(W)):
        if s is None: continue
        m = W[s] == i + 1; w = f(m.astype(np.float32)); c = m if a.ndim == 2 else m[..., None]; v = f(a[s] * c) / np.maximum(w if a.ndim == 2 else w[..., None], 1e-6); out[s][m] = v[m]
    return out
def finer(a, W1, W, k):  # an image k times as large, every texel mixed only from texels of its own chart
    R = W.shape[0]; q = (np.arange(R) + .5) / k - .5; i = np.floor(q).astype(int); f = (q - i).astype(np.float32); v, w = np.zeros((R, R), np.float32), np.zeros((R, R), np.float32); n = W1.shape[0] - 1
    for dy in (0, 1):
        for dx in (0, 1): iy, ix = np.clip(i + dy, 0, n), np.clip(i + dx, 0, n); g = (f if dy else 1 - f)[:, None] * (f if dx else 1 - f)[None] * (W1[np.ix_(iy, ix)] == W); v += g * a[np.ix_(iy, ix)]; w += g
    j = np.clip(np.round(q).astype(int), 0, n); return np.where(w > 1e-3, v / np.maximum(w, 1e-3), a[np.ix_(j, j)])
def compose(b, who, pos, parts, SS):
    """-> albedo, normal, orm as uint8 images of the final size. orm: ambient occlusion, roughness, metal code (0 not metal, .5 takes the armour tint, 1 own colour)."""
    R = who.shape[0]; ok = (who > 0) & b['m_nrm']; near = lambda a, v: B.dilate(a, v); W = near(who, who > 0); f = lambda k, c: near(b[k][..., c].astype(np.float32), ok & b['m_' + k])
    h, hole, trim = (np.clip(f('h', c), 0, 1) for c in range(3)); ext, curv = np.clip(f('x', 0), 0, 1), f('x', 1) * 2 - 1; ao = np.clip(f('ao', 0), 0, 1); P = near(pos, who > 0); n = near(b['nrm'].astype(np.float32), ok)
    k = R / 1024; conv = np.clip((h - own(h, W, 1.5 * k)) * 7 + (h - own(h, W, 4 * k)) * 3, -1, 1); up = np.clip(.45 * conv + .75 * curv, -1, 1); N1, N2 = Noise(1), Noise(2); alb, ro, me = np.zeros((R, R, 3)), np.zeros((R, R)), np.zeros((R, R))
    for i, p in enumerate(parts):
        m = W == i + 1
        if not m.any(): continue
        Q = P[m]; Qn = p.kw['fold'](Q) if p.kw.get('fold') else Q  # fold: turned copies of a part meet with the same grain
        D = dict(ao=ao[m], h=h[m], up=up[m], conv=conv[m], curv=curv[m], trim=trim[m], ext=ext[m], hole=hole[m], pos=Q, big=N1(Qn, .055), fine=N2(Qn, .0045, 2), N=(N1, N2)); c, r, e = layers(p, D)
        q = D['hole']; alb[m] = c * (1 - q[:, None] * .97); ro[m] = r * (1 - q) + q; me[m] = e * (1 - q)
    sh = lambda a: a.reshape(R // SS, SS, R // SS, SS, -1).mean((1, 3)).squeeze(); u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); nn = n * 2 - 1; nn[..., 2] = np.maximum(nn[..., 2], .05); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6)
    turn = np.linalg.norm(own(near(b['obj'].astype(np.float32), ok), W, SS), axis=-1); ro = (ro ** 4 + np.clip(.5 * (1 - turn) / np.maximum(turn, .1), 0, .012)) ** .25  # where the normals turn from texel to texel the gloss is wider: fine engraving would sparkle on a small figure
    nn = sh(nn); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6)
    a = sh(np.clip(alb, 0, 1) ** 2.2) ** (1 / 2.2); mm = sh(me); return u8(a), ((nn * .5 + .5) * 255 + .5).astype(np.uint8), np.stack([u8(.14 + .86 * sh(ao)), u8(sh(ro)), u8(mm)], -1)
