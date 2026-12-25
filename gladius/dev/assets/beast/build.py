# The lion for the game:  python build.py mesh|rest|maps|pack|all <work folder>   (MESHOPT as for the gladiators)
#   mesh: sculpt -> even game mesh (one half) and its bone weights                                              -> skin.npz
#   rest: teeth, claws, eyes, the locks of the mane, uv                                                         -> low.npy
#   maps: colour, normal, occlusion / roughness, all asked from the sculpt itself, texel by texel               -> li_a/n/m.png
#   pack: quantised container with a second, coarser index list                                                 -> lion.bin
import sys, os, json, time, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import numpy as np, lion as L, mane as M, net as N
from clay import *
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/lion'; T0 = time.time(); RES = 1024
def log(*a): print('%6.1f' % (time.time() - T0), *a, flush=True)
H2W = L.head2world
JAW2W = lambda q: H2W(L.jaw2head(q))
# ---------------------------------------------------------------- the bones: name, parent, where they turn (x > 0 is his left side)
def bones():
    B = [('body', None, (0, .95, -.12)), ('loin', 'body', (0, .97, -.30)), ('hips', 'loin', (0, .97, -.47)), ('tail1', 'hips', (0, .975, -.765)), ('tail2', 'tail1', (0, .905, -.862)), ('tail3', 'tail2', (0, .780, -.950)), ('tail4', 'tail3', (0, .620, -1.005)), ('tail5', 'tail4', (0, .450, -1.030)),
         ('chest', 'body', (0, .95, .06)), ('neck1', 'chest', (0, .975, .36)), ('neck2', 'neck1', (0, 1.010, .53)), ('head', 'neck2', tuple(L.HEAD_AT)), ('jaw', 'head', tuple(H2W(L.JAW_AT))), ('lid', 'head', tuple(H2W([0, .0625, .23]))), ('lip', 'head', tuple(H2W([0, .010, .30])))]
    for s, k in (('R', -1), ('L', 1)):
        m = lambda p: (p[0] * k, p[1], p[2]); B += [('ear' + s, 'head', m(H2W([.098, .092, .050]))), ('scap' + s, 'chest', m((.080, 1.040, .260))), ('hum' + s, 'scap' + s, m(L.SHO)), ('fore' + s, 'hum' + s, m(L.ELB)), ('paw' + s, 'fore' + s, m(L.WRI)), ('toe' + s, 'paw' + s, m(L.KNU)), ('thigh' + s, 'hips', m(L.HIP)), ('shank' + s, 'thigh' + s, m(L.KNE)), ('meta' + s, 'shank' + s, m(L.HOC)), ('ball' + s, 'meta' + s, m(L.BAL))]
    n = [b[0] for b in B]; return n, [-1 if b[1] is None else n.index(b[1]) for b in B], np.array([b[2] for b in B], float)
NAMES, PARENT, AT = bones(); IX = {n: i for i, n in enumerate(NAMES)}
# ---------------------------------------------------------------- where things are on him
def eye_frame(q): d = (q - L.EYE) * 1.; return d @ L.EX, d @ L.EY, d @ L.EZ
def where(P):  # head space, jaw space, distance behind the line where the face ends
    q = L.world2head(np.c_[np.abs(P[:, 0]), P[:, 1:]]); j = (q - L.JAW_AT) @ L.JAW_M + L.JAW_AT; return q, j
K_SIZE = 1.20  # one knob for the whole count
def size(P):  # the edge length a place deserves
    q, j = where(P); x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; s = np.full(len(P), .080); s = mix(s, .049, ss(.62, .50, y)); s = mix(s, .034, ss(.20, .13, y)); s = mix(s, .0235, ss(.115, .085, y)); s = np.where(z < -.80, np.minimum(s, mix(.055, .0215, ss(-.80, -.90, z))), s); s = mix(s, .110, ss(.20, .34, z) * ss(.62, .74, y))
    near = lambda c, r, a, b: a + (b - a) * ss(r, r * 2.6, np.linalg.norm(q - np.asarray(c), axis=1)); f = np.full(len(P), .030); f = np.minimum(f, near(L.EYE + L.EZ * .015, .021, .0092, .030)); f = np.minimum(f, near((.018, .022, .402), .022, .0105, .030)); f = np.minimum(f, near((.012, .052, .394), .020, .0095, .030)); f = np.where((q[:, 2] > .20) & (q[:, 1] < .0), np.minimum(f, .0185), f); f = np.minimum(f, near(M.EAR, .034, .0155, .030))
    face = M.region(P, 0 * P + [1., 0, 0])[0]; front = ss(.05, -.005, M.hairline(q) - q[:, 2]); ear = ss(.080, .060, np.linalg.norm(q - M.EAR, axis=1)); return mix(s, f, np.maximum(front, ear)) * K_SIZE
# ---------------------------------------------------------------- small hard things: teeth, claws, eyes; each a tube with a bent axis
def horn(base, tip, r, bend, n=6, m=4, flat=1.):  # -> v, f, t (0 at the root .. 1 at the tip)
    base, tip, bend = [np.asarray(q, float) for q in (base, tip, bend)]; ax = nrm(tip - base); u = nrm(np.cross(ax, [1, 0, .01] if abs(ax[0]) < .9 else [0, 1, 0])); w = np.cross(ax, u); V, tt = [], []
    for i in range(m): t = i / m; c = base + (tip - base) * t + bend * 4 * t * (1 - t); k = r * (1 - t ** 1.7) ** .72; V += [c + (u * np.cos(a) + w * np.sin(a) * flat) * k for a in np.arange(n) / n * 2 * np.pi]; tt += [t] * n
    V.append(tip); tt.append(1.); f = [t for i in range(m - 1) for j in range(n) for t in ((i * n + j, i * n + (j + 1) % n, (i + 1) * n + j), (i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))] + [((m - 1) * n + j, (m - 1) * n + (j + 1) % n, m * n) for j in range(n)]
    V = np.array(V); f = np.array(f); g = V[f]; vol = np.einsum('ij,ij->i', g[:, 0] - base, np.cross(g[:, 1] - base, g[:, 2] - base)).sum(); return V, f if vol > 0 else f[:, ::-1], np.array(tt)
def teeth():
    U = [((.0335, -.020, .352), (.0355, -.088, .346), .0108, (0, 0, .0060), 7, 5), ((.0062, -.030, .3785), (.0062, -.0440, .3780), .0046, (0, 0, .001), 5, 2), ((.0162, -.030, .3745), (.0162, -.0455, .3740), .0050, (0, 0, .001), 5, 2), ((.0530, -.030, .300), (.0530, -.0560, .298), .0095, (0, 0, 0), 5, 2), ((.0570, -.030, .268), (.0565, -.0600, .266), .0120, (0, 0, 0), 5, 2)]
    D = [((.0265, -.050, .3560), (.0300, .0060, .3640), .0098, (0, 0, .0050), 7, 5), ((.0050, -.050, .3700), (.0050, -.0290, .3730), .0042, (0, 0, .001), 5, 2), ((.0140, -.050, .3660), (.0140, -.0275, .3690), .0046, (0, 0, .001), 5, 2), ((.0440, -.048, .298), (.0440, -.0160, .298), .0090, (0, 0, 0), 5, 2), ((.0500, -.046, .262), (.0500, -.0120, .262), .0115, (0, 0, 0), 5, 2)]
    out = []
    for rows, W, b in ((U, H2W, 'head'), (D, JAW2W, 'jaw')):
        for a, t, r, bend, n, m in rows: v, f, tt = horn(a, t, r, bend, n, m, 1. if m > 2 else .62); out.append((W(v), f, tt, b))
    return out
def whiskers():  # stiff hairs out of the pads; three-sided needles, thicker than life or no screen would show them
    out = []; g = np.random.default_rng(4)
    for y, z, l in [(.0005, .345, .100), (-.0060, .328, .125), (-.0130, .350, .100), (-.0190, .325, .135), (-.0260, .345, .100), (-.0295, .326, .120)]: d = nrm([.84, -.10 + y * 9 + g.normal(0, .05), -.50 + g.normal(0, .07)]); v, f, t = horn((.060, y, z), np.array([.060, y, z]) + d * (l + .012), .00105, (0, .010, .004), 3, 3); out.append((H2W(v), f, t * .34, 'lip'))  # (no brighter than straw, or they glitter from afar)
    return out
def claws():
    out = []
    for x, z, k, b in ((.140, .386, 1.18, 'toeL'), (.128, -.604, 1.04, 'ballL')):
        for dx, dz, s in L.TOES: X, Z = x + dx * k * 1.08, z + dz * k; q = s * k; v, f, t = horn((X, .046 * k, Z + .110 * k), (X, .010 * k, Z + .143 * k), .0072 * q, (0, .006 * k, .006 * k), 5, 3); out.append((v, f, t, b))
    return out
def eyeball(n=14, m=6):  # a cap: only what can be seen between the lids; the axis is where he looks
    a = np.linspace(0, 1.45, m + 1)[1:]; b = np.arange(n) / n * 2 * np.pi; q = np.concatenate([[[0, 0, 1.]], np.stack([np.sin(a)[:, None] * np.cos(b), np.sin(a)[:, None] * np.sin(b), np.cos(a)[:, None] + 0 * b], -1).reshape(-1, 3)]); g = nrm(np.array([.34, .02, .94])); ex = nrm(np.cross([0, 1, 0], g)); ey = np.cross(g, ex)
    f = [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)] + [t for i in range(m - 1) for j in range(n) for t in ((1 + i * n + j, 1 + (i + 1) * n + j, 1 + i * n + (j + 1) % n), (1 + i * n + (j + 1) % n, 1 + (i + 1) * n + j, 1 + (i + 1) * n + (j + 1) % n))]
    w = q @ np.stack([ex, ey, g]); r = np.r_[0, np.repeat(a / 1.45, n)]; uv = np.stack([.5 + .5 * r * np.r_[0, np.tile(np.cos(b), m)], .5 + .5 * r * np.r_[0, np.tile(np.sin(b), m)]], 1); return H2W(L.EYE + w * L.ER), np.array(f), nrm(w @ L.HEAD_M.T), uv
# ---------------------------------------------------------------- which bone holds which stroke
def labels(v):  # the bone that the nearest stroke belongs to, side x > 0
    P = np.asarray(v, np.float32); x, y, z = P.T; n = len(P); best = np.full(n, 9.); lab = np.zeros(n, int); q, j = where(P)
    def put(d, bone): nonlocal best; m = d < best; best = np.where(m, d, best); lab[m] = (np.full(n, IX[bone]) if isinstance(bone, str) else bone)[m]
    spine = np.select([z < -.47, z < -.30, z < .06, z < .36, z < .53], [IX['hips'], IX['loin'], IX['body'], IX['chest'], IX['neck1']], IX['neck2'])
    def many(build, bone):
        c = Clay(.006); build(c)
        for kind, f, *_ in c.ops:
            if kind == '+': put(f(x, y, z), bone(f) if callable(bone) else bone)
    many(L.trunk, spine)
    c = Clay(.006); L.front(c); S = [f for k, f, *_ in c.ops]; leg = lambda a, b, d: np.select([y > a, y > b, y > d], [IX['humL'], IX['foreL'], IX['pawL']], IX['toeL']); bend = y + (z - .30) * .35  # the joints lie across the leg
    for i, f in enumerate(S): d = f(x, y, z); put(d, 'scapL' if i in (0, 1) else 'humL' if i in (2, 3, 4) else 'chest' if i in (5, 6, 7) else np.where(y > .575, IX['humL'], np.where(bend > .205, IX['foreL'], np.where(y > .072 - (z - .392) * .3, IX['pawL'], IX['toeL']))))
    c = Clay(.006); L.hind(c); S = [f for k, f, *_ in c.ops]; kn = (y - .56) + (z + .395) * .55; hk = (y - .280) - (z + .655) * .9
    for i, f in enumerate(S): d = f(x, y, z); put(d + (.02 if i in (2,) else 0), 'hips' if i in (2, 4) else np.where(kn > 0, IX['thighL'], np.where(hk > 0, IX['shankL'], np.where(y > .060 - (z + .612) * .3, IX['metaL'], IX['ballL']))))
    c = Clay(.006); L.paw(c, .140, .386, 0, 1.18, True); [put(f(x, y, z), np.where(z > .400, IX['toeL'], IX['pawL'])) for _, f, *_ in c.ops]; c = Clay(.006); L.paw(c, .128, -.604, 0, 1.04, False); [put(f(x, y, z), np.where(z > -.590, IX['ballL'], IX['metaL'])) for _, f, *_ in c.ops]
    c = Clay(.006); L.tail(c); C = c.ops[0][1]; at = C.near(x, y, z) / (len(C.C) - 1); d = C(x, y, z); ty = AT[[IX['tail%d' % i] for i in range(1, 6)]]; tl = np.argmin(np.stack([np.linalg.norm(P - (ty[i] + (ty[i + 1] if i < 4 else np.array([0, .18, -1.0]))) / 2, axis=1) for i in range(5)]), 0) + IX['tail1']; put(np.where(z < -.80, d, 9.), tl)
    hc = Clay(.003); L.skull(hc); jc = L.jaw_(); hd = hc._eval(*q.T.astype(np.float32)); jd = jc._eval(*j.T.astype(np.float32)); inhead = (q[:, 2] > -.02) & (np.minimum(hd, jd) < .03); lab = np.where(inhead, np.where(jd < hd, IX['jaw'], IX['head']), lab); return lab
def spread(v, f, w0, t):  # heat: every bone's share flows over the skin, t = how far (metres), per vertex
    import scipy.sparse as sp; from scipy.sparse.linalg import splu; e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); l = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); a = 2 / 3 * ((t[e[:, 0]] + t[e[:, 1]]) / 2 / np.maximum(l, 1e-4)) ** 2; n = len(v); A = sp.coo_matrix((np.r_[-a, -a], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A = A + sp.diags(1 - np.asarray(A.sum(1)).ravel()); return splu(A.tocsc()).solve(w0)
def weights(v, f):
    lab = labels(v); w = np.zeros((len(v), len(NAMES))); w[np.arange(len(v)), lab] = 1; q, j = where(v); x, y, z = v.T; face = np.isin(lab, [IX['head'], IX['jaw']]); t = np.where(y > .60, .050, .030); t = np.where(y < .12, .018, t); t = np.where(face, .012, t); t = np.where((z > .3) & (y > .7) & ~face, .070, t); w = np.clip(spread(v, f, w, t), 0, 1)
    # the ear, the upper lid and the lifting lip are taken out of the head's share by place
    def take(bone, m): i, h = IX[bone], IX['head']; w[:, i] = w[:, h] * m; w[:, h] *= 1 - m
    take('earL', ss(.070, .046, np.linalg.norm((q - [.120, .136, .046]) * [1, 1, 1.1], axis=1)) * ss(.092, .114, q[:, 0] * .62 + q[:, 1] * .55)); ex, ey, ez = eye_frame(q); r = np.sqrt(ex ** 2 + ey ** 2); take('lid', ss(.0225, .0165, r) * ss(-.0005, .003, ey) * ss(.006, .012, ez)); take('lip', ss(.215, .300, q[:, 2]) * ss(.045, .004, q[:, 1]) * .9)
    side = np.array([n.endswith('L') for n in NAMES]); keep = ss(.0, .055, x); w[:, side] *= keep[:, None]; w /= np.maximum(w.sum(1, keepdims=True), 1e-9); return w
def top4(w): i = np.argsort(-w, 1)[:, :4]; t = np.take_along_axis(w, i, 1); t = np.where(t < .02, 0, t); return i, t / t.sum(1, keepdims=True)
# ---------------------------------------------------------------- stage 1
def vnormals(v, f): n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); [np.add.at(n, f[:, i], c) for i in range(3)]; return nrm(n)
def unwrap(groups, res, block):
    """groups: [(v, f, texel density)]; block: w, h in texels kept free for the strands -> per group (vertex map, faces, uv in texels, y down), corner of the block"""
    import xatlas; lo, hi, best = 380., 620., None
    def run(tpu, turned=True):  # (it likes to lay a chart on its side: the block is handed in so that it comes out upright)
        a = xatlas.Atlas()
        for v, f, k in groups: a.add_mesh((v * k).astype(np.float32), f.astype(np.uint32))
        w, h = block[1 if turned else 0] / tpu, block[0 if turned else 1] / tpu; a.add_mesh(np.array([[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]], np.float32) + 5, np.array([[0, 1, 2], [0, 2, 3]], np.uint32)); co = xatlas.ChartOptions(); co.max_iterations = 4; co.normal_deviation_weight = 1.3; co.roundness_weight = .02; co.straightness_weight = 4.; co.normal_seam_weight = 1.; co.max_cost = 3.2; po = xatlas.PackOptions(); po.padding = 4; po.texels_per_unit = tpu; po.resolution = res; po.bruteForce = True; po.rotate_charts = False; po.rotate_charts_to_axis = False; a.generate(co, po); return a
    for _ in range(9):
        m = (lo + hi) / 2; a = run(m); ok = a.atlas_count == 1 and a.width <= res and a.height <= res
        if ok: lo, best = m, a
        else: hi = m
        if hi - lo < 12: break
    a = best; s = np.array([a.width, a.height]); out = [a.get_mesh(i) for i in range(len(groups) + 1)]; b = out[-1][2] * s; e = b.max(0) - b.min(0); assert abs(e[0] - block[0]) < 4 and abs(e[1] - block[1]) < 4, ('the block lies on its side', e)
    log('uv: %d charts, %.0f texels a metre, %d x %d' % (a.chart_count, lo, a.width, a.height)); return [(vm.astype(int), f.astype(int), uv * s) for vm, f, uv in out[:-1]], b.min(0).round().astype(int), lo
def stage_mesh():
    c = L.whole(); v, f = c.mesh((0, -.01, -1.10), (.36, 1.35, 1.20), .0045); log('sculpt', len(v)); fine = v.copy(); import fast_simplification as fs; v, f = fs.simplify(v.astype(np.float32), f.astype(np.int32), target_count=9000, agg=5); v = v.astype(float); f = f.astype(np.int64); v[np.abs(v[:, 0]) < 1.5e-3, 0] = 0; log('start', len(v), len(f))
    v, f = N.net(v, f, size, lambda p: c.press(p, 3, .0015), 9, 'skin'); from scipy.spatial import cKDTree; mid = fine[fine[:, 0] < 1e-6]; tm, ta = cKDTree(mid), cKDTree(fine)
    def settle(v):  # whoever has not found the surface (sharp edges, the middle of the nose) goes to the nearest place on the fine sculpt
        v = v.copy(); flat = v[:, 0] < 1e-9; lost = np.abs(c.at(v)) > .0008; a, o = lost & flat, lost & ~flat
        if a.any(): v[a] = mid[tm.query(v[a])[1]]
        if o.any(): v[o] = fine[ta.query(v[o])[1]]
        w = c.press(v, 3, .001); w[flat, 0] = 0; good = np.abs(c.at(w)) < np.abs(c.at(v)); return np.where(good[:, None], w, v)
    for _ in range(4): v = N.relax(v, f, size, settle, .3)
    _, one, to = np.unique(v.round(6), axis=0, return_index=True, return_inverse=True); v = v[one]; f = to.ravel()[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]  # two that ended up on the same spot are one
    d = np.abs(c.at(v)); log('skin', len(v), len(f), 'off the sculpt: mean %.2f mm, worst %.1f mm' % (d.mean() * 1e3, d.max() * 1e3)); W = weights(v, f); np.savez(OUT + '/skin.npz', v=v, f=f, W=W)
# ---------------------------------------------------------------- stage 1b: everything else that is not skin, uv, mask -> low.npz
BLOCK = (512, 224)  # texels of the strands: 8 kinds side by side, roots at the top
def zone(v, f):  # which triangles get which texel density: 0 face, 1 body, 2 paws, 3 what the mane hides
    c = v[f].mean(1); g, d = M.region(c, nrm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))); q, j = where(c); head = q[:, 2] > M.hairline(q) - .012; ear = np.linalg.norm(q - M.EAR, axis=1) < .066; return np.where(head | ear, 0, np.where(g > .85, 3, np.where((c[:, 1] < .13), 2, 1)))
DENS = {0: 1.75, 1: 1., 2: 1.15, 3: .55}
def rigid(n, b): i = np.zeros((n, 4), int); w = np.zeros((n, 4)); i[:, 0] = IX[b]; w[:, 0] = 1; return i, w
def stage_rest():
    z = np.load(OUT + '/skin.npz'); v, f, W = z['v'], z['f'], z['W']; n = vnormals(v, f); n[np.abs(v[:, 0]) < 1e-7, 0] = 0; n = nrm(n); zo = zone(v, f); groups, used = [], []
    for k in range(4): t = f[zo == k]; u, i = np.unique(t, return_inverse=True); groups.append((v[u], i.reshape(-1, 3), DENS[k])); used.append(u); log('zone', k, len(t), 'triangles')
    small = [(a, b, t, 'tooth', bone) for a, b, t, bone in teeth() + whiskers()] + [(a, b, t, 'claw', bone) for a, b, t, bone in claws()]; ev, ef, en, euv = eyeball(); iris = 60  # texels across the eyeball
    # one free block for the strands, with a narrow shelf under it for the small things: eye, ivory, horn
    packed, corner, tpu = unwrap(groups, RES, (BLOCK[0], BLOCK[1] + iris + 12)); uvw = lambda q: np.stack([q[:, 0] / RES, 1 - q[:, 1] / RES], 1); P = []
    for k, (vm, t, uv) in enumerate(packed): u = used[k][vm]; ix, wt = top4(W[u]); P.append(dict(name='skin', v=v[u], n=n[u], uv=uvw(uv), tri=t, W=(ix, wt), src=u, kind=0))
    V, Nn, UV, TR, WI, WW, o = [], [], [], [], [], [], 0; sx, sy = corner[0], corner[1] + BLOCK[1] + 4
    for a, b, t, kind, bone in small:
        m = len(a); x = sx + iris + 12 + (0 if kind == 'tooth' else 40); V.append(a); Nn.append(vnormals(a, b)); r_ = np.random.default_rng(int(abs(a[0, 0]) * 1e5)).random() * 14; UV.append(np.stack([np.full(m, x + 8. + r_), sy + 3 + t * (iris - 6)], 1)); TR.append(b + o); i, w = rigid(m, bone); WI.append(i); WW.append(w); o += m
    P.append(dict(name='small', v=np.concatenate(V), n=np.concatenate(Nn), uv=uvw(np.concatenate(UV)), tri=np.concatenate(TR), W=(np.concatenate(WI), np.concatenate(WW)), kind=1)); i, w = rigid(len(ev), 'head'); P.append(dict(name='eye', v=ev, n=en, uv=uvw(euv * [iris, -iris] + [sx, sy + iris]), tri=ef, W=(i, w), kind=2))
    # ---- hair
    whole = L.whole(); sk = M.Skin(whole, h=.009); mn = M.coat(sk); X, O = mn['X'], mn['O']; VV, NN = M.strip(X, O, mn['W'], mn['kind'], 7); nl, R = VV.shape[:2]; from scipy.spatial import cKDTree
    vb = np.concatenate([v, v * [-1, 1, 1]]); sw = [IX[a[:-1] + ('R' if a[-1] == 'L' else 'L')] if a[-1] in 'RL' else i for i, a in enumerate(NAMES)]; Wb = np.concatenate([W, W[:, sw]]); jw = IX['jaw']; tr = cKDTree(vb); near = lambda p: (lambda d, i: (Wb[i] * (1 / (d + .012))[:, :, None]).sum(1) / (1 / (d + .012)).sum(1)[:, None])(*tr.query(p, 5))
    root = near(mn['P']); lie = near(VV[:, :, 1].reshape(-1, 3)).reshape(nl, R, 1, -1).repeat(3, 2); t = M.RINGS[None, :, None, None]; own = root[:, None, None]
    # what lies on a foreleg goes along with it, almost entirely, and hangs less freely; what hangs between the forelegs or under the chest belongs to the trunk alone. (One answer for a whole lock, one for each ring of it: otherwise it is torn apart)
    fl = [IX[q] for q in NAMES if q[:-1] in ('fore', 'paw', 'toe')]; lie[..., fl] *= ss(.08, .13, np.abs(VV[:, 1:, 1, 0]).mean(1))[:, None, None, None]; lie = lie + own * (1 - lie.sum(-1, keepdims=True)); on = lie[..., fl].sum(-1); hold = np.clip(t * 1.1, 0, 1) * (np.where(mn['d'] == .6, 0, 1)[:, None, None] * mix(.62, .94, on))[..., None]; on = on * hold[..., 0]
    hw = own * (1 - hold) + lie * hold; hw = hw.reshape(-1, len(NAMES)); face = mn['d'] < .12; ix, wt = top4(hw)
    k = np.arange(nl * R * 3).reshape(nl, R, 3); quad = lambda a, b, c, d: np.stack([a, b, c, a, c, d], -1); hi = quad(k[:, :-1, :-1], k[:, :-1, 1:], k[:, 1:, 1:], k[:, 1:, :-1]).reshape(-1, 3); rows = [0, 2, R - 1]; far = np.concatenate([quad(k[:, a, 0], k[:, a, 2], k[:, b, 2], k[:, b, 0]).reshape(-1, 3) for a, b in zip(rows[:-1], rows[1:])])
    cell = BLOCK[0] / 8; across = np.array([.03, .5, .97]); u = corner[0] + (mn['kind'][:, None, None] + across[None, None]) * cell + 0 * VV[..., 0]; y = corner[1] + 1 + np.broadcast_to(M.RINGS[None, :, None], VV.shape[:3]) * (BLOCK[1] - 2); flip = mn['flip']; u = np.where(flip[:, None, None], corner[0] + (mn['kind'][:, None, None] + 1 - across[None, None]) * cell, u)
    P.append(dict(name='mane', v=VV.reshape(-1, 3), n=NN.reshape(-1, 3), uv=uvw(np.stack([u, y], -1).reshape(-1, 2)), tri=hi, lod=far, W=(ix, wt), kind=3, tone=M.tones(mn, VV), along=np.broadcast_to(M.RINGS[None, :, None], VV.shape[:3]).reshape(-1), root=np.repeat(mn['P'][:, None], R * 3, 1).reshape(-1, 3), length=np.repeat(mn['L'], R * 3), on=on.reshape(-1)))
    log('skin', sum(len(p['tri']) for p in P[:4]), 'x2, small', len(P[4]['tri']), 'x2, eye', len(P[5]['tri']), 'x2, mane', nl, 'locks', len(hi)); np.save(OUT + '/low.npy', np.array([P, corner, iris, tpu], object), allow_pickle=True)
# ---------------------------------------------------------------- stage 2: the maps
def raster(parts, res):  # per texel: place, normal and the texture frame of the triangle, exactly as the shader will build it
    pos, nor, T, B, who = np.zeros((res, res, 3)), np.zeros((res, res, 3)), np.zeros((res, res, 3)), np.zeros((res, res, 3)), np.zeros((res, res), int)
    for pi, p in enumerate(parts):
        U = p['uv'] * [res, -res] + [0, res]
        for q in p['tri']:
            a, b, c = U[q]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(D) < 1e-9: continue
            Y, X = np.mgrid[max(y0 - 1, 0):min(y1 + 2, res), max(x0 - 1, 0):min(x1 + 2, res)]; px, py = X + .5 - a[0], Y + .5 - a[1]; w1 = (px * (c[1] - a[1]) - py * (c[0] - a[0])) / D; w2 = (py * (b[0] - a[0]) - px * (b[1] - a[1])) / D; w0 = 1 - w1 - w2; e = -.75 / max(np.sqrt(abs(D)), 1); m = (w0 > e) & (w1 > e) & (w2 > e); inside = (w0 > -1e-4) & (w1 > -1e-4) & (w2 > -1e-4); m &= inside | (who[Y, X] == 0)
            if not m.any(): continue
            Yy, Xx = Y[m], X[m]; w = np.stack([w0[m], w1[m], w2[m]], 1); pos[Yy, Xx] = w @ p['v'][q]; N_ = nrm(w @ p['n'][q]); nor[Yy, Xx] = N_; e1, e2 = p['v'][q[1]] - p['v'][q[0]], p['v'][q[2]] - p['v'][q[0]]; d1, d2 = p['uv'][q[1]] - p['uv'][q[0]], p['uv'][q[2]] - p['uv'][q[0]]; s = np.sign(np.cross(e1, e2) @ N_.mean(0)) or 1; c1, c2 = np.cross(e2, N_), np.cross(N_, e1); t, b_ = c1 * d1[0] + c2 * d2[0], c1 * d1[1] + c2 * d2[1]; k = 1 / np.sqrt(np.maximum(np.maximum((t * t).sum(1), (b_ * b_).sum(1)), 1e-30)); T[Yy, Xx] = t * k[:, None] * s; B[Yy, Xx] = b_ * k[:, None] * s; who[Yy, Xx] = pi + 1
    return pos, nor, T, B, who
def tangent(m, T, B, N_):  # an object-space normal -> what the texture must say so that x T + y B + z N points that way
    z = (m * N_).sum(-1); a, b, c = (T * T).sum(-1), (T * B).sum(-1), (B * B).sum(-1); p, q = (m * T).sum(-1), (m * B).sum(-1); d = np.maximum(a * c - b * b, 1e-9); x, y = (p * c - q * b) / d, (q * a - p * b) / d; return nrm(np.stack([x, y, np.maximum(z, .05)], -1))
def vnoise(P, f, seed=0):  # smooth value noise at points
    q = P * f + seed * 17.31 + 1000; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): h = ((i[:, 0] + a) * 73856093) ^ ((i[:, 1] + b) * 19349663) ^ ((i[:, 2] + c) * 83492791); h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff; out = out + (h / 0x7fffffff) * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
    return out * 2 - 1
def furflow(P, N_, q, mane):  # which way short fur lies
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; s = np.sign(P[:, 0] + 1e-9); body = np.stack([.12 * s, -.42 + 0 * y, -1. + 0 * y], 1); leg = np.stack([0 * y, -1. + 0 * y, -.22 + 0 * y], 1); k = ss(.64, .50, y)[:, None]; d = body * (1 - k) + leg * k; k = ss(.10, .055, y)[:, None]; d = d * (1 - k) + np.array([0, -.5, 1.]) * k; tail = ss(-.78, -.86, z)[:, None]; d = d * (1 - tail) + np.array([0, -1., -.15]) * tail
    face = nrm(np.stack([q[:, 0] * 1.0, (q[:, 1] - .02) * .9, -(.44 - q[:, 2]) * .9], 1)) @ L.HEAD_M.T; face[:, 0] *= s; k = ss(-.03, .03, q[:, 2])[:, None] * (y > .7)[:, None]; d = d * (1 - k) + face * k; d = d * (1 - mane[:, None]) + M.flow(P, N_, M.region(P, N_)[1]) * mane[:, None]; d = d - N_ * (d * N_).sum(1, keepdims=True); return nrm(d)
def stage_maps():
    from scipy.ndimage import gaussian_filter as G, distance_transform_edt; from PIL import Image
    P, corner, iris, tpu = np.load(OUT + '/low.npy', allow_pickle=True); skin = [p for p in P if p['kind'] == 0]; pos, nor, T, B, who = raster(skin, RES); m = who > 0; p0, n0, T, B = pos[m], nor[m], T[m], B[m]; log('texels of skin', m.sum()); c = L.whole()
    p = p0.copy()
    for _ in range(4): d = c.at(p); g = c.normal(p, .0008); p = p - n0 * (d / np.clip((g * n0).sum(1), .35, 1))[:, None].clip(-.006, .006)
    bad = (np.linalg.norm(p - p0, axis=1) > .020) | (np.abs(c.at(p)) > .002); p[bad] = c.press(p0[bad], 4, .002); g = c.normal(p, .0007); wild = (g * n0).sum(1) < 0; g[wild] = n0[wild];  # (where the way along the normal leads past it: the nearest point)
    log('on the sculpt; strays', int(bad.sum()))
    occ = np.zeros(len(p)); 
    for k, h in enumerate([.006, .014, .030, .060, .120]): occ += np.clip(1 - c.at(p + g * h) / h, 0, 1) * [.16, .20, .24, .24, .22][k]
    down = np.clip(1 - c.at(p + nrm(g + [0, .9, 0]) * .10) / .10, 0, 1) * .5 + np.clip(1 - c.at(p + nrm(g + [0, .9, 0]) * .22) / .22, 0, 1) * .5; ao = np.clip(1 - occ * .95, 0, 1) * (1 - .35 * down); wide = ss(.50, .64, p[:, 1]) * ss(.30, .16, p[:, 2]); ao = 1 - (1 - ao) * (1 - .55 * wide); log('occlusion')  # (the great planes of the trunk are not to look stained)
    q, j = where(p); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; wide, back = M.region(p, g); behind = ss(.016, .080, M.hairline(q) - q[:, 2]); mane = ss(.55, .98, wide) * behind
    # ---- short fur: noise drawn out along the way it lies; its height gives colour, shade and relief
    D = furflow(p, g, q, mane); L_ = np.where(mane > .5, .030, np.where((q[:, 2] > .02) & (y > .8), .0085, .014))[:, None]; steps = np.linspace(-1, 1, 9)
    def fur(P_): return sum(vnoise(P_ + D * L_ * s, 420, 1) * .62 + vnoise(P_ + D * L_ * s * 1.6, 210, 2) * .55 for s in steps) / len(steps) * 2.6
    h = fur(p); S1 = nrm(np.cross(g, D)); e = .0011; gs = (fur(p + S1 * e) - fur(p - S1 * e)) / (2 * e); gd = (fur(p + D * e * 2) - fur(p - D * e * 2)) / (4 * e); log('fur')
    cloud = vnoise(p, 9, 3) * .6 + vnoise(p, 23, 4) * .4; tuft = sum(vnoise(p + D * .030 * s, 88, 6) for s in np.linspace(-1, 1, 7)) / 7 * 2.4; H = lambda a: np.array([int(a[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    rag = sum(vnoise(p + D * .050 * s, 64, 9) for s in np.linspace(-1, 1, 9)) / 9 * 2.8; wide = ss(.10, .98, wide); mane = ss(.52, .74, wide + rag * .75 * wide * (1 - wide) * 2) * behind  # it ends in strokes, not in a line
    # ---- colour (sRGB)
    col = np.tile(H('#b98548'), (len(p), 1)); put = lambda c1, k: col.__setitem__(slice(None), col * (1 - k[:, None]) + H(c1) * k[:, None]); top = ss(.55, .95, g[:, 1]); put('#a06f39', top * ss(.90, 1.04, y) * .75); put('#6f4a27', ss(.030, .006, x) * ss(.92, 1.0, y) * ss(.35, .2, z) * (g[:, 1] > .4) * .55); put('#c89c60', ss(.98, .72, y) * .8); put('#e3c795', ss(.25, -.55, g[:, 1]) * ss(.80, .60, y) * .95); inner = ss(.2, -.6, g[:, 0]) * ss(.80, .60, y) * (x > .03); put('#e2c896', inner * .8); put('#cfa569', ss(.42, .25, y) * .55); put('#d9b984', ss(.10, .03, y) * .5); put('#b98548', ss(-.76, -.84, z)); put('#a87c48', ss(.10, .02, x) * ss(-.26, -.10, z) * ss(-.2, -.7, g[:, 1]) * ss(.75, .62, y) * (z < .3) * .75); put('#8a5a2c', ss(.15, .5, cloud) * .16); put('#dcb67c', ss(-.15, -.6, cloud) * .18)
    pads = np.zeros(len(p))  # the pads he walks on: dark leather, seen when he leaps at you
    for x0_, z0_, k_ in ((.140, .386, 1.18), (.128, -.604, 1.04)):
        for cx, cz, rx, rz in [(0, .002, .044, .036), (-.022, -.012, .026, .030), (.022, -.012, .026, .030)] + [(dx * 1.05, dz + .080, .0185 * s_, .0290 * s_) for dx, dz, s_ in L.TOES]: pads = np.maximum(pads, ss(1.12, .86, np.hypot((x - x0_ - cx * k_) / (rx * k_), (z - z0_ - cz * k_) / (rz * k_))))
    pads *= ss(.034, .024, y) * ss(-.05, -.45, g[:, 1]); put('#4d372d', pads * .94)
    # what the mane covers is dark as the roots of it
    tone = M.tone(p, back); under = np.stack([np.interp(tone, [0, .5, 1], a) for a in zip(H('#8a5b2b'), H('#3a2010'), H('#130c08'))], 1); col = col * (1 - mane[:, None]) + under * mane[:, None]
    # ---- the face, in the space of the head
    X, Y, Z = q.T; hd = Clay(.003); L.skull(hd); front = ss(.02, .10, Z) * (y > .75); f3 = lambda c1, k: put(c1, np.clip(k, 0, 1) * front); pq = q.astype(np.float32); near = lambda c, r: np.exp(-(((q - np.asarray(c)) / np.asarray(r)) ** 2).sum(1)); isjaw = (L.jaw_()._eval(*j.T.astype(np.float32)) < hd._eval(*pq.T) + .001) & (Z > .06)
    f3('#b57b3c', ss(.06, .11, Y) * .8); f3('#c28d4d', ss(.5, 1., g @ L.HEAD_M[:, 1]) * ss(.10, .22, Z) * .5); f3('#a7692f', near((0, .075, .30), (.030, .05, .10)) * .55)     # forehead, bridge of the nose
    f3('#ecd9b2', near((.050, .032, .246), (.028, .011, .030)) * .90); f3('#dfc392', near((.052, .086, .246), (.022, .008, .020)) * .6); f3('#dcbb84', near((.105, -.02, .15), (.05, .05, .07)) * .6)   # light under and over the eyes, cheeks
    f3('#e9dcbf', ss(.022, -.012, Y) * ss(.285, .330, Z) * ~isjaw * .88); f3('#d9bd8c', isjaw * ss(.05, .16, Z) * .7); f3('#e8dabc', isjaw * ss(.290, .335, Z) * .90)                                    # pads of the whiskers, chin
    ex, ey, ez = eye_frame(q); there = (ez > -.045) & (ez < .030); f3('#c08a4a', near((.070, .022, .262), (.030, .028, .050)) * .75); f3('#f2e2be', ss(-.0125, -.0175, ey) * ss(-.0520, -.0220, ey) * ss(.040, .014, np.abs(ex - .003)) * there * .80); f3('#e6cc9c', ss(.0135, .0175, ey) * ss(.0350, .0240, ey) * ss(.027, .010, np.abs(ex + .005)) * there * .62)  # pale under the eye and a spot over it
    f3('#8a5a2b', ss(.1, .7, vnoise(np.stack([X, Y * 0, Z * .10], 1), 95, 7)) * near((.036, .110, .215), (.050, .040, .060)) * .42)  # faint stripes on the forehead
    up = np.where(ey > 0, L.LID_UP * np.clip(1 - ((ex + .004) / .0235) ** 2, 0, 1) ** .60, L.LID_LO * np.clip(1 - ((ex - .002) / .0225) ** 2, 0, 1) ** .75); dl = np.maximum(np.abs(ey) - up, (np.abs(ex) - .0205) * .8); rim = ss(.0060, .0022, dl) * (ez > .004) * (np.abs(ex) < .034); f3('#1c100b', rim)  # black rims of the eyes
    tear = np.array([[.0400, .0520, .2560], [.0370, .0430, .2680], [.0372, .0330, .2790], [.0385, .0230, .2920]]); dt = np.min([np.linalg.norm(q - (a + (b - a) * t), axis=1) for a, b in zip(tear[:-1], tear[1:]) for t in (0, .33, .66, 1)], 0); f3('#3a2214', ss(.0062, .0020, dt) * .70)     # and the dark line that runs down from the inner corner
    wh = np.zeros(len(p))
    for i, (yy, zz, n_) in enumerate([(.004, .330, 5), (-.008, .326, 6), (-.020, .322, 6), (-.031, .322, 5)]):
        for k in range(n_): c0 = np.array([0, yy - .0012 * k, zz + .046 - .0125 * k + .004 * (i % 2)]); wh = np.maximum(wh, ss(.0034, .0016, np.hypot(Y - c0[1], Z - c0[2])) * (X > .02))
    f3('#4a2c18', wh * .75 * ~isjaw)
    ld = L._N(*pq.T); lea = L.leather(q, ld); holes = lea * ss(.62, .30, ao); f3('#4d312a', lea); f3('#6d463c', lea * ss(.1, .8, g @ L.HEAD_M[:, 1]) * .7); f3('#1a0f0d', holes)                                                          # leather of the nose
    du = L.PALATE(*pq.T); jp = j.astype(np.float32); dj = L.HOLLOW(*jp.T)
    inm = np.where(isjaw, ss(.0045, .0012, dj), ss(.0045, .0012, du)) * (Z > .10); gy = np.where(isjaw, (g @ L.HEAD_M @ L.JAW_M)[:, 1], (g @ L.HEAD_M)[:, 1]); lip = np.where(isjaw, ss(.0130, .0075, dj) * ss(.30, .70, gy), ss(-.48, -.80, gy) * ss(-.026, -.036, Y)) * (Z > .15) * (Y < .012); corner_ = near((.077, -.047, .240), (.011, .009, .016)); f3('#241612', np.maximum(lip, corner_ * 1.2) * .90); f3('#7c332d', inm); f3('#35100e', inm * ss(.22, .13, Z)); ton = ss(.0040, .0015, L.TONGUE(*jp.T)) * isjaw; f3('#c4665c', ton * .95); ao = np.maximum(ao, .42 * np.maximum(inm, ton) * ss(.13, .24, Z)); calm = np.maximum(near((.066, .000, .290), (.030, .035, .050)), near((.070, .022, .262), (.034, .030, .055))) * front * (1 - np.clip(lea + inm + ton + lip + rim, 0, 1)); ao = ao + (np.maximum(ao, .92) - ao) * calm  # no bruises beside the muzzle
    e_ = np.linalg.norm((q - M.EAR + [0, 0, .010]) / [.054, .060, .042], axis=1); ear = (e_ < 1.35) & (Y > .070) & (X > .070); Dv = nrm([.50, 0., .86]); fr = (g @ L.HEAD_M) @ Dv; ea = q - M.EAR; ea = np.stack([ea[:, 0] * .86 - ea[:, 2] * .50, ea[:, 1]], 1); rr = np.linalg.norm(ea, axis=1); k = ear * ss(.02, -.25, fr); put('#a06f3c', k * .8); put('#2a1b13', k * ss(.041, .029, rr + rag * .006) * .94); hollow = ear * ss(.0, .4, fr); an = np.arctan2(ea[:, 1], ea[:, 0]); fl = ss(-.45, .25, vnoise(np.stack([np.cos(an) * 9, np.sin(an) * 9, rr * 12], 1), 1.9, 8)) * ss(.008, .026, rr + .008 * (ea[:, 0] < 0)); deep = ss(.040, .012, rr); put('#c09a68', hollow * .90); put('#6b4a30', hollow * deep * .85); put('#dcbf8c', hollow * fl * (1 - .55 * deep) * .34); ao = np.maximum(ao, .66 * hollow * (.80 + .20 * fl) * (1 - .40 * deep))
    # ---- shade of the fur, dirt in the creases
    amp = np.where(mane > .5, .30, np.where(Z * (y > .75) > .06, .125, .175)) * (1 - np.clip(lea + inm + ton + rim * .5, 0, 1)); col *= (1 + h * amp + np.where((mane > .5) | (Z * (y > .75) > .06), 0, tuft * .072))[:, None]; col *= (1 - .42 * np.clip(1 - ao, 0, 1) ** 1.3)[:, None]; toes = ss(.075, .03, y) * ss(.85, .45, ao); col *= (1 - .55 * toes)[:, None]
    ro = .70 + .07 * h; ro = np.where(lea > .5, .46, ro); ro = np.where(holes > .25, .90, ro); ro = np.where(ton > .4, .54, ro); ro = np.where((inm > .5) & (ton < .4), .56, ro); ro = np.where(lip > .5, .42, ro); ro = np.where(mane > .5, .92, ro); ro = np.where(pads > .5, .58, ro)
    # ---- scars of the old champion: long healed cuts, one mask, shown by one of the two kinds
    sc = np.zeros(len(p)); rs = np.random.default_rng(11)
    for a, b, w in [((.24, .92, .02), (.23, .70, -.12), .015), ((.24, .95, -.06), (.23, .74, -.20), .013), ((.24, .90, -.12), (.23, .72, -.26), .012), ((.20, .86, -.52), (.20, .62, -.42), .015), ((.21, .84, -.60), (.20, .66, -.52), .012), ((.19, .46, .33), (.19, .34, .33), .011)]:
        a, b = np.array(a), np.array(b); t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); w_ = np.sin(t * 9 + a[0] * 90) * .006; d = np.linalg.norm((p - (a + (b - a) * t[:, None])) * [.25, 1, 1] + np.stack([0 * t, 0 * t, w_], 1), axis=1); sc = np.maximum(sc, ss(w, w * .35, d) * ss(0, .1, t) * ss(1, .9, t))
    for a, b, w in [((.0130, .0560), (-.0050, -.0640), .0062), ((.0250, .0440), (.0170, -.0330), .0046), ((-.0420, .0080), (-.0560, -.0360), .0046)]: a, b = np.array(a), np.array(b); e2 = np.stack([ex, ey], 1); t = np.clip(((e2 - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); d = np.linalg.norm(e2 - (a + (b - a) * t[:, None]), axis=1) + .0008 * np.sin(t * 17); sc = np.maximum(sc, ss(w, w * .3, d) * ss(0, .08, t) * ss(1, .9, t) * (ez > -.075) * front * (dl > .001))  # over the blind eye, in its own frame
    # ---- relief: the sculpt's own normal, plus the hairs
    k = np.where(mane > .5, .0013, .00045) * (1 - np.clip(lea + inm + ton, 0, 1)); gn = nrm(g - (S1 * (gs * k)[:, None] + D * (gd * k)[:, None])); tn = tangent(gn, T, B, n0)
    alb, nm, orm = np.zeros((RES, RES, 3)), np.zeros((RES, RES, 3)), np.zeros((RES, RES, 3)); nm[..., 2] = 1; grey = (col * [.3, .55, .15]).sum(1, keepdims=True); col = grey + (col - grey) * np.where(mane > .5, 1., .84)[:, None]; alb[m] = np.clip(col, 0, 1); nm[m] = tn; orm[m] = np.stack([ao, ro, sc], 1); valid = m.copy()
    # ---- hair, eye, ivory, horn
    S = M.sheet(BLOCK[0] // 8, BLOCK[1]); y0, x0 = corner[1], corner[0]; sl = (slice(y0, y0 + BLOCK[1]), slice(x0, x0 + BLOCK[0])); a = S['a'][..., None]; ix = distance_transform_edt(S['a'] < .35, return_distances=False, return_indices=True); near_ = lambda q_: q_[ix[0], ix[1]]; sh = np.clip((.50 + .46 * (near_(S['id']) - .5) + .10 * near_(S['t'])) * near_(S['ao']) ** .8 * (.86 + .24 * near_(S['h'])), .04, 1); alb[sl] = sh[..., None]; nn = near_(S['n']); nm[sl] = nn; orm[sl] = S['a'][..., None]; valid[sl] = True
    yy, xx = np.mgrid[0:iris, 0:iris] + .5; u, w = (xx / iris - .5) * 2, -(yy / iris - .5) * 2; r = np.hypot(u, w) * 1.45; an = np.arctan2(w, u); fib = vnoise(np.stack([np.cos(an) * 6, np.sin(an) * 6, r * 1.5], -1).reshape(-1, 3), 1.7, 5).reshape(r.shape); ir = np.stack([np.interp(r + .05 * fib, [0, .24, .31, .60, .84, .95, 1.05, 1.45], a) for a in zip(H('#050302'), H('#050302'), H('#8a4a08'), H('#e09a24'), H('#f2bb45'), H('#7a4310'), H('#1a0f0a'), H('#3a261c'))], -1); ir *= (1 + .22 * fib * ((r > .31) & (r < .92)))[..., None]; se = (slice(y0 + BLOCK[1] + 4, y0 + BLOCK[1] + 4 + iris), slice(x0, x0 + iris)); ir *= (1 - .62 * ss(.10, .50, w))[..., None]; alb[se] = np.clip(ir, 0, 1); nm[se] = [0, 0, 1]; orm[se] = [1, .07, 0]; valid[se] = True
    t = np.linspace(0, 1, iris)[:, None]; r1 = np.random.default_rng(3).random((1, 34)) * .10
    for x1, w1, c0, rough in ((x0 + iris + 12, 34, ('#8a5a3c', '#d8c190', '#f0e6cc', '#f4eedd'), .28), (x0 + iris + 52, 34, ('#7a6248', '#4a382b', '#2a1f19', '#1a1411'), .36)): st = np.stack([np.interp(t[:, 0], [0, .16, .5, 1], a) for a in zip(*[H(q_) for q_ in c0])], -1)[:, None] * (1 - r1[:, :w1, None]); s_ = (slice(se[0].start, se[0].stop), slice(x1, x1 + w1)); alb[s_] = st; nm[s_] = [0, 0, 1]; orm[s_] = [1, rough, 0]; valid[s_] = True
    ix = distance_transform_edt(~valid, return_distances=False, return_indices=True); alb, nm, orm = [q_[ix[0], ix[1]] for q_ in (alb, nm, orm)]; log('painted'); eight = lambda q_: (np.clip(q_, 0, 1) * 255 + .5).astype(np.uint8)
    for k, im in (('a', eight(alb)), ('n', eight(nrm(nm) * .5 + .5)), ('m', eight(orm))): Image.fromarray(im).save(OUT + '/li_%s.png' % k)
# ---------------------------------------------------------------- stage 3: the container
def lods(p, target):
    q = dict(pos=p['v'].ravel().round(6).tolist(), attr=np.c_[p['n'], p['uv']].ravel().round(5).tolist(), jobs=[dict(idx=p['tri'].ravel().tolist(), target=target, err=.05)]); r = subprocess.run(['node', os.path.join(os.path.dirname(HERE), 'simplify.mjs')], input=json.dumps(q).encode(), stdout=subprocess.PIPE, check=True); return np.array(json.loads(r.stdout)[0]).reshape(-1, 3)
def stage_pack():
    import pack; P, corner, iris, tpu = np.load(OUT + '/low.npy', allow_pickle=True); out = []; c = L.whole(); flip = np.array([-1, 1, 1.])
    right = [IX[a[:-1] + 'R'] if a[-1] == 'L' else i for i, a in enumerate(NAMES)]
    def add(name, ps, mask, lod):  # joins parts into one entry; x > 0 was sculpted, x < 0 is what the container stores
        V, Nn, UV, TR, LD, I_, Wt, Mk, o = [], [], [], [], [], [], [], [], 0
        for p, mk, ld in zip(ps, mask, lod):
            s = name != 'mane'; V.append(p['v'] * (flip if s else 1)); Nn.append(p['n'] * (flip if s else 1)); UV.append(p['uv']); TR.append((p['tri'][:, ::-1] if s else p['tri']) + o); LD.append((ld[:, ::-1] if s else ld) + o); I_.append(np.array(right)[p['W'][0]] if s else p['W'][0]); Wt.append(p['W'][1]); Mk.append(mk); o += len(p['v'])
        v, nn = np.concatenate(V), np.concatenate(Nn); assert np.isfinite(v).all() and (np.linalg.norm(nn, axis=1) > .5).all(), name + ': a point without a direction makes black blocks on the screen'
        out.append(dict(name=name, v=v, n=nn, uv=np.concatenate(UV), tri=np.concatenate(TR), lod=np.concatenate(LD), mask=np.concatenate(Mk), W=(np.concatenate(I_), np.concatenate(Wt)))); log(name, len(v), 'vertices', len(out[-1]['tri']), 'triangles', len(out[-1]['lod']), 'far')
    # mask: r mane, g its tone (mane) or eye (r = 0), b how freely it swings, a occlusion of the place
    def mk(n, r=0, g=0, b=0, a=1.): q = np.zeros((n, 4)); q[:, 0], q[:, 1], q[:, 2], q[:, 3] = r, g, b, a; return q
    sk = [p for p in P if p['kind'] == 0]; far = [lods(p, int(len(p['tri']) * k)) for p, k in zip(sk, (.40, .36, .22, .30))]; add('body', sk, [mk(len(p['v'])) for p in sk], far); sm, ey, mn = [next(p for p in P if p['kind'] == k) for k in (1, 2, 3)]; none = np.zeros((0, 3), int); add('small', [sm], [mk(len(sm['v']), a=.9)], [none]); add('eye', [ey], [mk(len(ey['v']), g=1)], [ey['tri'][:14]])
    v, n = mn['v'], mn['n']; occ = np.zeros(len(v)); s = v * [1, 1, 1]; s[:, 0] = np.abs(s[:, 0]); d = c.at(s); depth = ss(-.01, .075, d); under = ss(.2, -.8, n[:, 1]); occ = (.42 + .58 * depth) * (1 - .30 * under); flex = mn['along'] ** 1.6 * np.clip(mn['length'] / .30, .4, 1.2) / 1.2 * (1 - .8 * mn['on']); add('mane', [mn], [mk(len(v), 1, mn['tone'], flex, np.clip(occ, 0, 1))], [mn['lod']])
    B = np.tile(np.eye(4), (len(NAMES), 1, 1)); at = AT.copy(); n = pack.write(OUT + '/lion.bin', out, dict(bones=[[a, b] for a, b in zip(NAMES, PARENT)], at=at.round(5).ravel().tolist())); log('lion.bin', round(n / 1024, 1), 'KB'); h = [q for q in out]; near = sum(len(q['tri']) * (1 if q['name'] == 'mane' else 2) for q in h); f_ = sum(len(q['lod']) * (1 if q['name'] == 'mane' else 2) for q in h); log('one lion:', near, 'triangles near,', f_, 'far')
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); st = sys.argv[1]
    if st in ('mesh', 'all'): stage_mesh()
    if st in ('rest', 'all'): stage_rest()
    if st in ('maps', 'all'): stage_maps()
    if st in ('pack', 'all'): stage_pack()
