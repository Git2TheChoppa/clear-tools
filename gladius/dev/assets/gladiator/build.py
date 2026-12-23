# Builds the gladiator atlas and meshes. Stages (each one is quick or can be split over processes):
#   python build.py <dir> mesh [px]        sculpt, game meshes, packed uvs      -> parts.pkl
#   python build.py <dir> bake <k> <n>     bakes every n-th part (share k)      -> bake_<k>.npz
#   python build.py <dir> finish           materials, textures, packed meshes   -> gl_a / gl_n / gl_m .png, gladiator.bin
#   python build.py <dir> touch            only the last touches to the finished meshes (needs game.pkl) -> gladiator.bin
import sys, os, time, json, pickle, glob; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..')]
import numpy as np
OUT, STAGE = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); T0 = time.time(); say = lambda *a: print('%6.1fs' % (time.time() - T0), *a, flush=True)
import mh, figure as F, wrap as w, outfit as O, bake as B, pack as K
from wrap import Mesh, sstep, bump, nrm
GI = F.GI

# ---------------------------------------------------------------- mesh helpers
def from_bl(o):
    me = o.data; n = len(me.vertices); v = np.zeros(n * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    f = [tuple(p.vertices) for p in me.polygons]; u = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); return v, f, u.reshape(-1, 2)
def subdivide(v, f, uv, uvl, levels):
    import bpy; o = B.obj('s', v, f, uv, uvl); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = levels
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); r = from_bl(o); bpy.data.objects.remove(o); return r
class Surface:
    """Closest point / ray queries on a mesh, with interpolated vertex attributes."""
    def __init__(s, v, f):
        from mathutils.bvhtree import BVHTree; s.v = v; s.t = O.tris(f); s.b = BVHTree.FromPolygons([tuple(map(float, p)) for p in v], [tuple(map(int, t)) for t in s.t])
    def near(s, P):
        from mathutils import Vector; ti, bc = np.zeros(len(P), int), np.zeros((len(P), 3))
        for i, p in enumerate(P): q, _, t, _ = s.b.find_nearest(Vector(p)); ti[i] = t; bc[i] = s._bc(np.array(q), t)
        return ti, bc
    def _bc(s, q, t):
        a, b, c = s.v[s.t[t]]; v0, v1, v2 = b - a, c - a, q - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        D = max(d00 * d11 - d01 * d01, 1e-20); y, z = (d11 * d20 - d01 * d21) / D, (d00 * d21 - d01 * d20) / D; r = np.clip([1 - y - z, y, z], 0, 1); return r / r.sum()
    def take(s, a, P): t, b = s.near(P); return np.einsum('ij,ij...->i...', b, np.asarray(a)[s.t[t]])
    def drop(s, P, N, far):  # along the normal, both ways, at most far[i]; keeps the point when nothing is hit
        from mathutils import Vector; out = P.copy()
        for i, (p, n) in enumerate(zip(P, N)):
            h = [r for r in (s.b.ray_cast(Vector(p - n * 1e-5), Vector(n), float(far[i])), s.b.ray_cast(Vector(p + n * 1e-5), Vector(-n), float(far[i]))) if r[0] is not None]
            if h: out[i] = np.array(min(h, key=lambda r: r[3])[0])
        return out
def refine(v, t, attrs, levels, soft=2):  # split every triangle in four, levels times; positions are smoothed a little so that no facets show
    for _ in range(levels):
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, i = np.unique(e, axis=0, return_inverse=True); i = i.ravel().reshape(3, -1) + len(v); mid = lambda a: np.concatenate([a, (a[u[:, 0]] + a[u[:, 1]]) / 2]); v = mid(v); attrs = [mid(a) for a in attrs]; a, b, c = t.T; t = np.concatenate([np.stack(q, 1) for q in ((a, i[0], i[2]), (i[0], b, i[1]), (i[2], i[1], c), (i[0], i[1], i[2]))]); v = O.smooth_attr(v, t, soft)
    return v, t, attrs
def edge_distance(v, t):  # distance of every vertex to the rim of an open mesh
    from scipy.spatial import cKDTree; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); r = np.unique(u[c == 1]); return cKDTree(v[r]).query(v)[0]
def starts(f): return np.r_[0, np.cumsum([len(q) for q in f])]
def outward(m, ref, radial=False):  # turns every connected piece of a part so that its front faces away from the body; ref = (tree over skin points, their normals)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n = len(m.v); e = np.concatenate([np.array([(q[i], q[(i + 1) % len(q)]) for q in m.f]) for i in range(3)]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)
    F_ = np.array([q[:3] for q in m.f]); c = lab[F_[:, 0]]; N = np.cross(m.v[F_[:, 1]] - m.v[F_[:, 0]], m.v[F_[:, 2]] - m.v[F_[:, 0]]); C = m.v[F_].mean(1); bad = set()
    for q in np.unique(c):
        i = np.nonzero(c == q)[0]; i = i[np.linspace(0, len(i) - 1, min(len(i), 400)).astype(int)]; o = nrm(C[i] * [1, 0, 1]) if radial else ref[1][ref[0].query(C[i])[1]]
        if np.einsum('ij,ij->', N[i], o) < 0: bad.add(q)
    m.f = [f[::-1] if c[i] in bad else f for i, f in enumerate(m.f)]; return m
def half(v, f, u):  # the faces of the right half (x < 0), vertices renumbered
    st = starts(f); ks = [i for i, q in enumerate(f) if v[list(q)][:, 0].mean() < 0]; ids = np.unique(np.concatenate([f[i] for i in ks])); mp = {a: b for b, a in enumerate(ids)}
    return ids, [tuple(mp[a] for a in f[i]) for i in ks], np.concatenate([u[st[i]:st[i + 1]] for i in ks])
def dense_loops(m, uvl):  # a Mesh with one uv per loop
    m.uv = np.asarray(uvl, float); st = starts(m.f); m.uvloops = [np.arange(a, b) for a, b in zip(st[:-1], st[1:])]; return m
def scale_islands(m, imp):  # uv islands to their real size (metres) x importance
    f, u = m.f, m.uv; st = starts(f); key, par = {}, []
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    ids = np.zeros(len(u), int)
    for i, q in enumerate(f):
        for j, vi in enumerate(q):
            t = (vi, round(float(u[st[i] + j][0]) * 4096), round(float(u[st[i] + j][1]) * 4096))
            if t not in key: key[t] = len(par); par.append(len(par))
            ids[st[i] + j] = key[t]
        for j in range(1, len(q)): par[find(ids[st[i] + j])] = find(ids[st[i]])
    root = np.array([find(i) for i in ids]); a3, a2, cn = {}, {}, {}
    for i, q in enumerate(f):
        r = root[st[i]]; P = m.v[list(q)]; U = u[st[i]:st[i + 1]]
        for j in range(1, len(q) - 1):
            a3[r] = a3.get(r, 0) + np.linalg.norm(np.cross(P[j] - P[0], P[j + 1] - P[0])); d1, d2 = U[j] - U[0], U[j + 1] - U[0]; a2[r] = a2.get(r, 0) + abs(d1[0] * d2[1] - d1[1] * d2[0])
        cn.setdefault(r, []).append(P.mean(0))
    for r in a3: u[root == r] *= np.sqrt(a3[r] / max(a2[r], 1e-12)) * imp(np.mean(cn[r], 0))
    return len(a3)

# ---------------------------------------------------------------- head: hairline, beard, locks of hair
HC = np.array([0, 1.655, .055])  # middle of the skull
def head_polar(P): d = P - HC; r = np.linalg.norm(d, axis=-1); return np.degrees(np.arctan2(-d[..., 0], d[..., 2])), np.degrees(np.arcsin(np.clip(d[..., 1] / np.maximum(r, 1e-9), -1, 1))), d
def hairline(P): a, e, d = head_polar(P); a = np.abs(a); return e + 1.6 * np.sin(a * .42) + 1.2 * np.sin(a * .93 + 1) - np.interp(a, [0, 25, 45, 58, 68, 80, 90, 105, 118, 135, 160, 180], [27, 28, 25, 14, -4, -8, 7, 5, -14, -36, -44, -44])
def beardline(P):
    a, e, d = head_polar(P); a = np.abs(a); top = np.interp(a, [0, 14, 22, 40, 62, 78, 92], [-34, -34, -30, -26, -14, -2, 2]); low = np.interp(a, [0, 30, 60, 92], [-68, -66, -52, -30])
    mouth = np.hypot(d[..., 0] / .026, (d[..., 1] + .081) / .0085) - 1; return np.minimum(np.minimum(top - e, e - low), np.minimum(np.minimum((90 - a) * .8, mouth * 14), (.170 - np.linalg.norm(d, axis=-1)) * 600))
def tufts(P, seed, n, size, dirf):  # overlapping locks: each point belongs to the tallest lock around it
    from scipy.spatial import cKDTree; r = np.random.default_rng(seed); c = P[r.choice(len(P), n, replace=len(P) < n)]; k = cKDTree(c); d, i = k.query(P, 6); D = dirf(c); e = np.zeros(len(P)); amp = .75 + .25 * r.random(n); L = 1.7 * size
    for q in range(6):
        j = i[:, q]; v = P - c[j]; a = np.einsum('ij,ij->i', v, D[j]); b = np.sqrt(np.maximum((v ** 2).sum(1) - a ** 2, 0)); h = np.sqrt(np.clip(1 - (a / L) ** 2 - (b / (size * (1 - .35 * a / L))) ** 2, 0, 1)) * amp[j] + .10 * np.cos(b / size * 9); e = np.maximum(e, h * (d[:, q] < L * 1.1))
    return e

def cuirass_field(k, p):  # > 0 where the cuirass covers the body: waist, neck opening, round armholes
    J, E = k.J('shR'), k.J('elR'); d = nrm(E - J); q = np.stack([-np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1) - J; t = np.maximum(q @ d, -.030); arm = np.linalg.norm(q - t[:, None] * d, axis=1) - .092
    return np.minimum(np.minimum(np.minimum(p[:, 1] - 1.03, .33 - np.abs(p[:, 0])), arm), np.minimum(np.linalg.norm(p - [0, 1.560, .015], axis=1) - .130, 1.505 - p[:, 1]))
HALVES = ('skin', 'eyes', 'cuirass', 'hair', 'beard', 'straps')  # built for one side, always shown on both
# ---------------------------------------------------------------- everything, twice: dense for baking, light for the game
def build():
    fig = F.figure('hero'); V = fig['v']; B.reset()
    # dense skin: one subdivision, muscles sharpened (not on hands, feet, face)
    hv, hf, hu = subdivide(V, fig['f'], fig['uv'], fig['uvloops'], 1); ht = O.tris(hf); base = Surface(V, fig['f']); W = base.take(fig['W'], hv); hn = K.normals(hv, hf); soft = O.smooth_attr(hv, ht, 60)
    det = np.einsum('ij,ij->i', hv - soft, hn); det -= O.smooth_attr(det, ht, 200); keep = 1 - np.clip(W[:, [GI[b] for b in ('fistR', 'fistL', 'ftR', 'ftL')]].sum(1) + sstep(1.50, 1.56, hv[:, 1]), 0, 1)
    det = np.clip(det, -.0055, .0055) * keep; hv = hv + hn * (det * 1.25)[:, None]; hn = K.normals(hv, hf); say('dense skin', len(hv))
    skin_hi = dense_loops(Mesh(hv, hf, np.zeros((len(hv), 2)), np.stack([np.clip(.5 + det * 80, 0, 1), 0 * det, 0 * det], 1)), hu); hs = Surface(hv, hf); hs_w = lambda p: base.take(fig['W'], p)
    # game skin: a hand-made low-poly body with clean edge loops, one subdivision, dropped onto the dense one
    v, G, f, fu, uv = F.fitted(fig, 'body_male1591'); lv, lf, lu = subdivide(v, f, uv, fu, 1); lW = hs_w(lv); fine = np.clip(lW[:, [GI[b] for b in ('fistR', 'fistL', 'ftR', 'ftL')]].sum(1), 0, 1); lv = hs.drop(lv, K.normals(lv, lf), .045 - .037 * fine); lv = hs.drop(lv, K.normals(lv, lf), .03 - .024 * fine); lv[np.abs(lv[:, 0]) < .0015, 0] = 0
    ids, lf2, lu2 = half(lv, lf, lu); skin_lo = dense_loops(Mesh(lv[ids], lf2, np.zeros((len(ids), 2))), lu2); n = scale_islands(skin_lo, lambda c: 1.30 if c[1] > 1.6 else .8 if c[1] < .12 else 1.0); say('game skin (half)', len(ids), 'verts', len(lf2), 'quads', n, 'islands')
    ev, eG, ef, efu, euv = F.fitted(fig, 'eyes_low-poly'); ids, ef2, eu2 = half(ev, [tuple(q) for q in ef], euv[np.concatenate([np.array(q) for q in efu])]); blank = np.zeros((len(ids), 2)); eye, eyeh = dense_loops(Mesh(ev[ids], ef2, blank), eu2 * .055), dense_loops(Mesh(ev[ids], ef2, blank), eu2)
    k = O.Kit(dict(fig, v=hv, f=hf, W=W)); skins = mh.ROOT + '/web/textures/'
    P = [dict(name='skin', lo=skin_lo, hi=skin_hi, mat='skin', cage=.012, img=skins + 'skin_young_caucasian_male_bare.jpg'), dict(name='eyes', lo=eye, hi=eyeh, mat='eyes', cage=.004, img=mh.ROOT + '/textures/eyes_brown.png', occ=('skin',))]
    # pieces cut out of the body surface: g > 0 is kept, `rise` lifts the game mesh so that it encloses the relief on average
    sv, su, st = K.split_loops(skin_lo.v, skin_lo.f, skin_lo.uv); ln = K.normals(skin_lo.v, skin_lo.f); ln[np.abs(skin_lo.v[:, 0]) < 1e-6, 0] = 0; ln = nrm(ln)
    def solid(g, P):  # nothing from inside the mouth: a ray outwards must not meet more skin
        from mathutils import Vector; g = np.array(g(P)); o = np.array([0, 1.600, .070])
        for i in np.nonzero((g > -5) & (P[:, 1] > 1.5) & (np.abs(P[:, 0]) < .055) & (P[:, 2] > .06))[0]:
            d = nrm(P[i] - o)
            if hs.b.ray_cast(Vector(P[i] + d * .004), Vector(d), .2)[0] is not None: g[i] = -1.
        return g
    def snap(g, P, it=4):  # moves points along the skin until g = 0: a clean edge however coarse the mesh is
        for _ in range(it):
            e = 1e-3; G = np.stack([(g(P + d) - g(P - d)) / (2 * e) for d in np.eye(3) * e], 1); P = P - G * (g(P) / np.maximum((G ** 2).sum(1), .05))[:, None]; P = np.einsum('ij,ijk->ik', *(lambda t, b: (b, hs.v[hs.t[t]]))(*hs.near(P)))
        return P
    def cut(g, rise, off, relief, soft=0, metric=False):  # metric: g is a distance in metres, so the rim can be drawn and cut exactly
        hh, t, (nn, dd), gg = O.clip(hv, ht, (g(hv) + .004) if metric else solid(g, hv), [hn, det])
        if soft: hh, dd = O.smooth_attr(hh, t, soft), O.smooth_attr(dd, t, soft)
        hh, t, (nn, dd, gg) = refine(hh, t, [nn, dd, gg], 2); nn = nrm(O.smooth_attr(K.normals(hh, t), t, 4)); r = relief(hh, gg, dd, np.maximum(g(hh), 0) if metric else edge_distance(hh, t)); q = hh + nn * (off(hh, gg) + r.e)[:, None]; hi = Mesh(q, t, np.zeros((len(q), 2)), w.heights(r, -.004, .010))
        pp, tt, (n2, u2), g2 = O.clip(skin_lo.v[sv], st, solid(g, skin_lo.v[sv]), [ln[sv], su]);
        if metric: rim_ = np.nonzero(np.abs(g2) < 1e-9)[0]; q_ = pp[rim_]; mid_ = np.abs(q_[:, 0]) < 1e-6; q_ = snap(g, q_); q_[mid_, 0] = 0; pp[rim_] = q_
        return Mesh(pp + n2 * (off(pp, g2) + rise(g2))[:, None], tt, u2), hi
    mir = lambda p: np.stack([-np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1); g_cuir = lambda p: cuirass_field(k, p)
    def r_cuir(p, g, dd, rim):
        r = w.Relief(g); up = sstep(1.075, 1.10, p[:, 1]); r.add(dd * 1.5 * (.3 + .7 * up)); r.add(.0034 * sstep(.0165, .0140, rim) * up, 1); r.add(.0020 * bump(rim, .0235, .0018) * up, 1); y = p[:, 1] - 1.385; d = np.hypot(p[:, 0], y) / .034; q = O.sun(w.Relief(g), d, np.arctan2(p[:, 0], y), 8, .8); return r.add(q.e * (p[:, 2] > 0) * (d < 1), 1)
    lo, hi = cut(g_cuir, lambda g: .001 + 0 * g, lambda p, g: .0095 - .0070 * sstep(1.105, 1.075, p[:, 1]), r_cuir, 8, True); P.append(dict(name='cuirass', lo=lo, hi=hi, mat='plate', trim='gold', cage=.012, scale=.9))
    crown = np.array([0, 1.735, .02]); lo, hi = cut(hairline, lambda g: .0045 * sstep(0, 9, g), lambda p, g: .0015 + .0035 * sstep(0, 10, g), lambda p, g, dd, rim: w.Relief(g).add(.0085 * tufts(mir(p), 5, 330, .0125, lambda c: nrm(c - crown)) * sstep(0, 6, g))); P.append(dict(name='hair', lo=lo, hi=hi, mat='hair', cage=.014, scale=1.1))
    lo, hi = cut(beardline, lambda g: .003 * sstep(0, 7, g), lambda p, g: .001 + .005 * sstep(0, 9, g), lambda p, g, dd, rim: w.Relief(g).add(.0075 * tufts(mir(p), 9, 210, .0085, lambda c: nrm(np.array([0, -1., .25]) + 0 * c)) * sstep(0, 5, g))); P.append(dict(name='beard', lo=lo, hi=hi, mat='hair', cage=.012, scale=1.1)); say('cut pieces', {p['name']: len(p['lo'].f) for p in P[2:]})
    def add(name, fn, mat, scale=1., cage=.012, occ=(), trim='gold', under=('skin',)):
        lo, hi = fn(False), fn(True); lo, hi = (lo, hi) if isinstance(lo, Mesh) else (w.join(lo), w.join(hi)); P.append(dict(name=name, lo=lo, hi=hi, mat=mat, scale=scale, cage=cage, trim=trim, occ=tuple(under) + tuple(occ)))
    add('greaveT', lambda h: O.greave(k, h), 'plate', 1.1); add('greaveS', lambda h: O.greave(k, h, False), 'plate'); add('wrap', lambda h: O.wraps(k, h), 'linen', .7); add('fwrap', lambda h: O.wraps(k, h, 'fore', .30, .96, 9), 'linen', .8); add('bracer', lambda h: O.bracer(k, h), 'leather', 1.1); add('armilla', lambda h: O.armilla(k, h), 'gold')
    add('manU', lambda h: O.manica(k, h)[0], 'plate', 1., .008); add('manF', lambda h: O.manica(k, h)[1], 'plate', 1., .008); add('pauldron', lambda h: O.pauldron(k, h), 'plate', 1.25, .016, under=())
    add('belt', lambda h: O.belt(k, h)[0], 'leather', 1., occ=('buckle',)); add('buckle', lambda h: O.belt(k, h)[1], 'gold', 1.4); add('cloth', lambda h: O.cloth(k, h), 'cloth', .6, .03, ('belt',), 'thread'); add('strip', lambda h: O.strip(k, h, 4), 'leather', 1.5, .010, ('cloth', 'belt')); add('flap', lambda h: O.flap(k, h), 'cloth', 1.25, .02, ('belt', 'buckle'), 'thread')
    add('straps', lambda h: O.harness(k, h)[0], 'leather', .9); add('disc', lambda h: O.harness(k, h)[1], 'plate', 1.5); add('discB', lambda h: O.harness(k, h)[2], 'plate', 1.1); add('sole', lambda h: O.sandal(k, h)[0], 'darkleather', .5); add('sstraps', lambda h: O.sandal(k, h)[1], 'leather', .9, .008)
    from scipy.spatial import cKDTree
    ref = (cKDTree(hv), hn); [outward(p[q], ref, p['name'] in ('cloth', 'strip', 'flap')) for p in P if p['name'] not in ('skin', 'eyes', 'cuirass', 'hair', 'beard') for q in ('lo', 'hi')]
    for p in P:  # own normals, straight across the middle of mirrored halves; the bake and the game use the same ones
        L = p['lo']; L.n = K.welded(L.v, L.f); m = (np.abs(L.v[:, 0]) < 1e-5) & (p['name'] in HALVES); L.n[m, 0] = 0; L.n = nrm(L.n)
    return fig, k, P, hs

if STAGE == 'mesh':
    RES = int(sys.argv[3]) if len(sys.argv) > 3 else 1024; fig, k, P, hs = build(); say('parts', len(P)); obs, uvs = B.pack_uv(P, RES, 5); area = 0
    for p, u in zip(P, uvs):
        s = starts(p['lo'].f)
        for i, j in zip(s[:-1], s[1:]): d1, d2 = u[i + 1:j - 1] - u[i], u[i + 2:j] - u[i]; area += np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2
    pickle.dump(dict(P=P, uvs=uvs, res=RES), open(OUT + '/parts.pkl', 'wb')); say('uv coverage %.2f' % area, {p['name']: len(p['lo'].f) for p in P})
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (1024, 1024), (16, 16, 20)); d = ImageDraw.Draw(im); r = np.random.default_rng(2)
    for p, u in zip(P, uvs):
        s = starts(p['lo'].f); c = tuple(int(x) for x in r.integers(90, 255, 3))
        for i, j in zip(s[:-1], s[1:]): d.polygon([(float(q[0]) * 1023, (1 - float(q[1])) * 1023) for q in u[i:j]], outline=c)
        d.text((float(u[:, 0].mean()) * 1023, (1 - float(u[:, 1].mean())) * 1023), p['name'], fill=(255, 255, 255))
    im.save(OUT + '/uv.png')
if STAGE == 'bake':
    q = pickle.load(open(OUT + '/parts.pkl', 'rb')); i, n = int(sys.argv[3]), int(sys.argv[4]); b = B.bake(q['P'], q['uvs'], q['res'], list(range(len(q['P'])))[i::n], int(sys.argv[5]) if len(sys.argv) > 5 else 32); np.savez(OUT + '/bake_%d.npz' % i, **b); say('baked share', i)

# ---------------------------------------------------------------- finish
SKIN_MEAN = np.array([.90, .70, .57])
def paint_skin(d):  # the photo becomes a neutral ratio (the game multiplies it with the skin tone); muscles are drawn in with occlusion and relief, details are painted by position
    r = np.clip(d['img'] / SKIN_MEAN, .35, 1.35); l = r.mean(1, keepdims=True); r = l + (r - l) * .8; ao = np.clip(d['ao'], 0, 1); c = .70 * np.clip(r, 0, 1.4) ** 1.25 * (1 + .30 * np.clip(d['conv'], -1, 1))[:, None] * (1 + .035 * d['big'] + .03 * d['fine'])[:, None]; c = c * (1 - (1 - ao)[:, None] * [.62, .74, .80]); ro = np.clip(.50 - .10 * d['conv'] + .05 * d['big'] + .03 * d['fine'] + .25 * (1 - ao), .3, .95)
    P = d['pos']; a, e, q = head_polar(P); X, y = np.abs(P[:, 0]), P[:, 1]; hd = (y > 1.5) * 1.; k = np.clip((X - .012) / .045, 0, 1); mid = 1.6595 + .0050 * np.sin(k * 2.5) - .002 * k; th = .0044 * (1 - .60 * k ** 1.5) * sstep(.0095, .016, X); s_ = np.sin((X * 1.0 + (y - mid) * 1.1) * 2 * np.pi / .0021 + 1.5 * np.sin(X * 700)); brow = sstep(1.25, .45, np.abs(y - mid) / np.maximum(th, 1e-5)) * sstep(.060, .051, X) * (P[:, 2] > .09) * (y > 1.64) * (.78 + .22 * s_)
    stub = np.clip(np.maximum(sstep(-3, 7, beardline(P)) * .75, sstep(-1, 7, hairline(P))), 0, 1) * hd * (.8 + .2 * np.clip(d['fine'], -1, 1)); c = c * (1 - stub[:, None] * [.34, .30, .24]); lid = np.exp(-(np.hypot((X - .0305) / .017, (y - 1.6385) / .0085) - 1) ** 2 / .05) * (P[:, 2] > .10); c = c * (1 - .24 * lid[:, None]); c = c * (1 - brow[:, None] * [.90, .92, .93]); ro = ro + .2 * np.maximum(brow, stub * .5)
    dust = np.clip(sstep(.55, .05, y) * (.45 + .30 * d['big']) + .30 * np.exp(-((y - .50) / .05) ** 2) * (P[:, 2] > .04), 0, .75) * (.7 + .3 * ao); c = c * (1 - dust[:, None]) + np.array([.66, .66, .60]) * (.55 + .45 * ao[:, None]) * dust[:, None]; return c, np.clip(ro + .25 * dust, .3, 1), 0 * ao
def paint_eyes(d): return d['img'] * (.55 + .45 * d['ao'])[:, None], .12 + 0 * d['ao'], 0 * d['ao']
def weights(k, base, name, v, n):  # bone weights of a part, by what it is worn on
    GB = F.GB; W = np.zeros((len(v), len(GB))); one = lambda b: W.__setitem__((slice(None), GI[b]), 1.)
    rigid = dict(eyes='head', hair='head', beard='head', greaveT='knR', greaveS='knR', armilla='shR', pauldron='pdR', belt='body', buckle='body', disc='chest', discB='chest', sole='ftR')
    if name in rigid: one(rigid[name]); return W
    if name in ('cloth', 'strip', 'flap'):
        A = np.arctan2(v[:, 0], v[:, 2]); u = np.clip((1.0 - v[:, 1]) / .30, 0, 1); mob = .95 * sstep(.02, .55, u); fr = sstep(.45, .85, np.cos(A)); bk = sstep(.45, .85, -np.cos(A)); side = 1 - fr - bk
        if name == 'strip': c = np.arctan2(v[:, 0].mean(), v[:, 2].mean()); fr, bk = sstep(.45, .85, np.cos(c)) + 0 * u, sstep(.45, .85, -np.cos(c)) + 0 * u; side = 1 - fr - bk
        if name == 'flap': fr, bk, side = 1 + 0 * u, 0 * u, 0 * u
        W[:, GI['body']] = 1 - mob; W[:, GI['kF']] = mob * fr; W[:, GI['kB']] = mob * bk; W[:, GI['thR']] = mob * side * (v[:, 0] < 0); W[:, GI['thL']] = mob * side * (v[:, 0] >= 0); return W
    W = base.take(FIGW, v)
    def move(a, b, q=1.): W[:, GI[b]] += W[:, GI[a]] * q; W[:, GI[a]] *= 1 - q
    if name in ('cuirass', 'straps'):
        for S in 'RL': move('sh' + S, 'cl' + S); move('cl' + S, 'chest', .55 if name == 'cuirass' else .2); move('th' + S, 'body')
    if name == 'manU':
        for b in ('chest', 'clR'): move(b, 'shR')
    if name in ('manF', 'bracer', 'fwrap'): move('fistR', 'elR', 1. if name != 'fwrap' else .5); move('shR', 'elR', .7)
    return W
def zones(k, v):  # which gear hides a point of the skin: name -> mask
    J = k.J; t = lambda a, b: ((v - J(a)) @ (J(b) - J(a))) / ((J(b) - J(a)) @ (J(b) - J(a))); W = base_.take(FIGW, v); up, lo, leg = W[:, GI['shR']] > .5, W[:, [GI['elR'], GI['fistR']]].sum(1) > .5, W[:, [GI['knR'], GI['thR']]].sum(1) > .5
    tu, tl, ts = t('shR', 'elR'), t('elR', 'hR'), t('knR', 'ftR'); r = np.linalg.norm(v - J('shR'), axis=1)
    return dict(ua=(up & (tu > .44)) | (lo & (tl < .06) & (tl > -.2) & False), fa=lo & (tl > .16) & (tl <= .44), fb=lo & (tl > .44) & (tl < .89), sh=leg & (ts > .16) & (ts < .90), to=(G_CUIR(v) > .013) & (np.linalg.norm((v - J('shR')) - np.maximum((v - J('shR')) @ nrm(J('elR') - J('shR')), -.03)[:, None] * nrm(J('elR') - J('shR')), axis=1) > .092 + .030), wa=(v[:, 1] > .995) & (v[:, 1] < 1.065) & (np.abs(v[:, 0]) < .26), hi=(v[:, 1] > .80) & (v[:, 1] <= .995) & (np.abs(v[:, 0]) < .26) & False, sc=hairline(v) > 9)
def reduce(g, lab, core):  # fewer triangles for the core zone (mostly fingers and toes); zones keep their borders
    import subprocess; ks = range(lab.max() + 1); n = [int((lab == i).sum()) for i in ks]; r = json.loads(subprocess.run(['node', os.path.join(HERE, '..', 'simplify.mjs')], input=json.dumps(dict(pos=g['v'].ravel().round(6).tolist(), attr=np.c_[g['n'], g['uv']].ravel().round(5).tolist(), jobs=[dict(idx=g['tri'][lab == i].ravel().tolist(), target=core if i == 0 else n[i], err=.01) for i in ks])), capture_output=True, text=True, check=True).stdout)
    tri = np.concatenate([np.array(x, int).reshape(-1, 3) for x in r]); lab = np.concatenate([np.full(len(x) // 3, i) for i, x in enumerate(r)]); used = np.unique(tri); m = np.zeros(len(g['v']), int); m[used] = np.arange(len(used)); g['W'] = tuple(x[used] for x in g['W']); [g.__setitem__(c, g[c][used]) for c in ('v', 'n', 'uv', 'mask')]; return m[tri], lab
def lods(out, ratio=.34):  # a second, coarser index list per mesh for distant views (same vertices); the skin keeps its zone borders
    import subprocess
    for g in out:
        n = len(g['tri']); z = g.get('info', {}).get('zones'); cuts = np.r_[0, np.cumsum(z[1]) // 3] if z else np.array([0, n])
        if n < 40: continue
        jobs = [dict(idx=g['tri'][a:b].ravel().tolist(), target=int((b - a) * ratio), err=.007 if z else .0035, abs=True, open=not z) for a, b in zip(cuts[:-1], cuts[1:])]
        r = json.loads(subprocess.run(['node', os.path.join(HERE, '..', 'simplify.mjs')], input=json.dumps(dict(pos=g['v'].ravel().round(6).tolist(), attr=np.c_[g['n'] * .012, g['uv'] * .06].ravel().round(5).tolist(), jobs=jobs)), capture_output=True, text=True, check=True).stdout)
        g['lod'] = np.concatenate([np.array(x, int).reshape(-1, 3) for x in r])
        if z: z.append([len(x) for x in r])
    return out
def touch(out):  # what only shows close by: works on the finished meshes, so that nothing has to be baked again
    G = {g['name']: g for g in out}; s = G['sole']; v = s['v'] = s['v'].copy(); foot = G['skin']['v']; foot = foot[(foot[:, 1] < .06) & (foot[:, 2] < .27)]
    # the rim of the sole follows the underside of the foot: a flat board would stand off at the heel and under the arch
    top = np.nonzero(v[:, 1] > 0)[0]; mid = v[(v[:, 1] < 0) & (np.abs(v[:, 0] - np.median(v[:, 0])) < .02)]; mid = mid[np.argsort(mid[:, 2])]; o = top[np.argsort(np.arctan2(v[top, 0] - v[top, 0].mean(), v[top, 2] - .1))]
    d = np.hypot(foot[:, None, 0] - v[None, o, 0], foot[:, None, 2] - v[None, o, 2]); h = np.array([foot[d[:, i] < .026, 1].min() if (d[:, i] < .026).any() else .05 for i in range(len(o))]); h = np.clip(h + .005, .008, .030); h = (np.roll(h, 1) + 2 * h + np.roll(h, -1)) / 4
    c = np.interp(v[o, 2], mid[:, 2], mid[:, 0]); v[o] = np.stack([c + (v[o, 0] - c) * .87, h, .1 + (v[o, 2] - .1) * .955], 1)
    # plates that stand off the body get an inside: the knee piece of the tall greave on a bent leg, the shoulder plate on a raised arm (plain metal: a small spot of the smooth field beside the ridge)
    g = G['greaveT']; y = g['v'][:, 1]; a = np.arctan2(g['v'][:, 0] + .206, g['v'][:, 2]); spot = g['uv'][np.argmin(np.abs(y - .30) * 4 + np.abs(a - .5))]
    for name, ymin in (('greaveT', .425), ('pauldron', 0)):
        g = G[name]; y = g['v'][:, 1]
        if g.get('lined'): continue
        T = g['tri'][(y[g['tri']] > ymin).all(1)]; ids = np.unique(T); m = np.full(len(y), -1); m[ids] = len(y) + np.arange(len(ids)); uv = g['uv'][ids]; lo = g['lod'][(y[g['lod']] > ymin).all(1)]
        for k_, x in (('v', g['v'][ids] - g['n'][ids] * .0015), ('n', -g['n'][ids]), ('uv', spot + (uv - uv.mean(0)) * .04), ('mask', g['mask'][ids])): g[k_] = np.concatenate([g[k_], x])
        g['W'] = tuple(np.concatenate([x, x[ids]]) for x in g['W']); g['tri'] = np.concatenate([g['tri'], m[T][:, ::-1]]); g['lod'] = np.concatenate([g['lod'], m[lo][:, ::-1]]); g['lined'] = 1; say('lining of', name, len(ids), 'verts', len(T), len(lo), 'tris')
    # the two halves share the middle line: its points must lie on it (some of the spine stood 2 mm off), and none may hang on a bone of one side, or the back opens like a zip when the arms move
    for name in ('skin', 'cuirass'):
        g = G[name]; v = g['v'] = g['v'].copy(); key = [tuple(q) for q in v.round(5)]; E = {}
        for a, b, c in g['tri']:
            for i, j in ((a, b), (b, c), (c, a)): E[key[i], key[j]] = 1
        rim = {q for i, j in E if (j, i) not in E for q in (i, j)}; off = np.array([q in rim and .00001 < abs(q[0]) < .0035 and q[1] < 1.5 for q in key]); v[off, 0] = 0; say(name, len({q for q, o in zip(key, off) if o}), 'points put back on the middle line')
    for name in ('skin', 'cuirass', 'straps', 'hair', 'beard'):
        g = G[name]; ix, wt = (x.copy() for x in g['W']); x = np.abs(g['v'][:, 0]); fade = sstep(.0008, .030, x); W = np.zeros((len(x), len(F.GB))); r = np.arange(len(x))
        for c in range(4): np.add.at(W, (r, ix[:, c]), wt[:, c])
        side = W.copy()
        for b, _ in F.GB:
            if b[-1] in 'RL' and b != 'chest':
                q = W[:, GI[b]] * (1 - fade); W[:, GI[b]] -= q; W[:, GI['body' if b[:2] in ('th', 'kn', 'ft') else 'chest']] += q
        n_ = (np.abs(W - side).max(1) > .01) & (x < .0008); say('middle line of', name, int((x < .0008).sum()), 'verts,', int(n_.sum()), 'hung on one side, at most', round(float(np.abs(W - side)[x < .0008].max()) if (x < .0008).any() else 0, 2)); g['W'] = F.top4(W)
    return out
def write_mesh(out, bind, off): return K.write(OUT + '/gladiator.bin', touch(out), dict(bones=[[x, y] for x, y in F.GB], bind=[round(float(x), 5) for x in bind.transpose(0, 2, 1).ravel()], off=[round(float(x), 5) for x in off.ravel()]))
def game_mesh(name, m, uvl, W, mask):
    vi, uv, tri = K.split_loops(m.v, m.f, uvl); i, wt = F.top4(W); return dict(name=name, v=m.v[vi], n=m.n[vi], uv=np.stack([uv[:, 0], uv[:, 1]], 1), tri=tri, W=(i[vi], wt[vi]), mask=np.tile(mask, (len(vi), 1)).astype(float))
if STAGE == 'finish':
    from PIL import Image
    q = pickle.load(open(OUT + '/parts.pkl', 'rb')); P, uvs = q['P'], q['uvs']; b = B.merge([dict(np.load(f)) for f in sorted(glob.glob(OUT + '/bake_*.npz'))]); [p.__setitem__('paint', dict(skin=paint_skin, eyes=paint_eyes).get(p['name'])) for p in P]; pos, who = B.raster(P, uvs, q['res'], lambda L: L.v); miss = [(p['name'], round(float((b['mask'][who == i + 1] == 0).mean()), 3)) for i, p in enumerate(P)]; say('texels the bake missed', [x for x in miss if x[1] > .03]); hx = np.isin(who, [i + 1 for i, p in enumerate(P) if p['name'] in HALVES]); f = B.dilate(np.where(hx, sstep(.0050, .0008, np.abs(pos[..., 0])), 0.), who > 0); flat = np.array([.5, .5, 1.]); b['nrm'] = b['nrm'] * (1 - f[..., None]) + flat * f[..., None]; a, n, m = B.compose(b, P, q['res'], pos=B.dilate(pos, who > 0))
    for x, t in ((a, 'a'), (n, 'n'), (m, 'm')): Image.fromarray(x).save(OUT + '/gl_%s.png' % t)
    say('textures'); fig = F.figure('hero'); FIGW = fig['W']; H_ = P[0]['hi']; base_ = Surface(fig['v'], fig['f']); k = O.Kit(dict(fig, v=H_.v, f=H_.f, W=base_.take(fig['W'], H_.v)));
    G_CUIR = lambda p: cuirass_field(k, p)
    MASK = dict(skin=(1, 0, 0, 0), cloth=(0, 1, 0, 0), flap=(0, 1, 0, 0), hair=(0, 0, 1, 0), beard=(0, 0, 1, 0)); out = []
    for p, u in zip(P, uvs):
        nm, L = p['name'], p['lo']; mk = MASK.get(nm, (0, 0, 0, 0))
        if nm == 'skin':
            W = base_.take(fig['W'], L.v); g = game_mesh(nm, L, u, W, mk); Z = zones(k, g['v']); lab = np.zeros(len(g['tri']), int); names = list(Z)
            for i, z in enumerate(names): lab[(lab == 0) & Z[z][g['tri']].all(1)] = i + 1
            g['tri'], lab = reduce(g, lab, 2700); cnt = np.bincount(lab, minlength=len(names) + 1); g['info'] = dict(zones=[['core'] + names, [int(c) * 3 for c in cnt]]); out.append(g); say('skin zones', dict(zip(['core'] + names, cnt.tolist())))
        elif nm == 'strip':
            for i in O.STRIPS: S_ = outward(O.strip(k, False, i), None, True); S_.n = K.welded(S_.v, S_.f); out.append(game_mesh('strip%d' % i, S_, u, weights(k, base_, nm, S_.v, S_.n), mk))
        else: out.append(game_mesh(nm, L, u, weights(k, base_, nm, L.v, L.n), mk))
    lods(out); say('lod triangles', sum(len(g.get('lod', g['tri'])) for g in out)); pickle.dump(dict(out=out, fig={k_: fig[k_] for k_ in ('bind', 'off')}), open(OUT + '/game.pkl', 'wb'))
    n = write_mesh(out, fig['bind'], fig['off']); say('mesh file', n, 'bytes', sum(len(g['v']) for g in out), 'verts', sum(len(g['tri']) for g in out), 'tris')
if STAGE == 'touch': q = pickle.load(open(OUT + '/game.pkl', 'rb')); say('mesh file', write_mesh(q['out'], q['fig']['bind'], q['fig']['off']), 'bytes')
