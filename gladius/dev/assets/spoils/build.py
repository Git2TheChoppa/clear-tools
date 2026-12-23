# Builds the spoils chest: one atlas and one mesh file with `base`, `lid`, `lock` and `coin`. Shapes: chest.py, lion.py, hoard.py; colours: paint.py; tools: ../kit.
#   MESHOPT=<folder of the npm package meshoptimizer> python build.py <dir> [all | mesh | bake | finish | check] [px=1024]      about two minutes
# mesh: game meshes and packed uvs -> lo.pkl | bake: sculpts -> bake.npz | finish: spoils.bin, sp_a / sp_n / sp_m (.png, .webp) -> <dir>/out | check: wrong sides, holes, the lid's way, size
import sys, os, json, pickle, struct
from common import *
import chest, lion, hoard
K = kitbuild(); say = K.say
MAX_TRI = dict(base=3200, lid=1800, lock=500, coin=100); MAX_BYTES = 270000
QUALITY = dict(a=46, n=46, m=40); SOFT = dict(a=.55, n=.50, ao=1.1, rough=1.6)  # webp quality; blur in texels before packing: noise finer than the screen shows costs a third of the bytes
def order(): [ITEMS.__setitem__(k, ITEMS.pop(k)) for k in ('_void', 'base', 'lid', 'lock', 'coin')]
order()

# ---------------------------------------------------------------- mesh
def stage_mesh(D, px):
    K.stage_mesh(D, [], px); q = pickle.load(open(D + '/lo.pkl', 'rb')); N = {L['id'] + '.' + L['name']: L for L in q['lo']}; fit = lambda L: np.linalg.lstsq(np.c_[L['uv0'], np.ones(len(L['uv0']))], L['U0'], rcond=None)[0]; on = lambda u, k: np.r_[u, 1.] @ k; coin = [fit(N['coin.' + k]) for k in ('head', 'tail', 'edge')]
    for (i2, p), L in zip(K.parts_of([]), q['lo']):  # parts that wear the texture of another one: the free coins of the heap that of the coin, the back paws that of the front paws, the lion's eyes that of the stone in the medallion
        if L['name'] == 'loose': L['U0'] = np.stack([on(u, coin[int(round(k))]) for u, k in zip(L['uv0'], hoard.loose(False).h[:, 0])]); L['U'] = L['U0'][L['vi']]
        elif 'wears' in p.kw: w = p.kw['wears']; k = fit(N[w if '.' in w else i2 + '.' + w]); L['U0'] = np.stack([on(u, k) for u in L['uv0']]); L['U'] = L['U0'][L['vi']]
    pickle.dump(q, open(D + '/lo.pkl', 'wb')); px_m = {L['id'] + '.' + L['name']: round(float(np.sqrt(K.uv_area(L).sum() * px * px / max(1e-9, np.linalg.norm(np.cross(L['v'][L['t'][:, 1]] - L['v'][L['t'][:, 0]], L['v'][L['t'][:, 2]] - L['v'][L['t'][:, 0]]), axis=1).sum() / 2)))) for L in q['lo'] if not L['dark']}; say('pixels per metre', px_m)

# ---------------------------------------------------------------- finish
def assemble(lo, ps):
    """Every item as one mesh with its four masks (cloth, wood, treasure, jewels). A part may give its mask per triangle: a function of the middle of the triangle on the first copy."""
    out = []
    for id in ('base', 'lid', 'lock', 'coin'):
        V, N, U, F, M, B_, k = [], [], [], [], [], [], 0
        for L, (i2, p) in zip(lo, ps):
            if i2 != id: continue
            mk = p.kw.get('mask', NONE)
            for q in L['copies']:
                t = q['t']; m = np.asarray(mk(L['v0'][q['vi'][t]].mean(1)) if callable(mk) else np.tile(mk, (len(t), 1)), float); key = np.c_[t.ravel(), np.repeat(np.round(m * 255).astype(int), 3, 0)]; key, inv = np.unique(key, axis=0, return_inverse=True); i = key[:, 0]
                V.append(q['v'][i]); N.append(q['n'][i]); U.append(L['U0'][q['vi']][i]); M.append(key[:, 1:] / 255); F.append(inv.ravel().reshape(-1, 3) + k); B_ += [p.name] * len(t); k += len(i)
        V, N, U, F, M = (np.concatenate(z) for z in (V, N, U, F, M)); F = K.weld(V, N, U, M, F); ok = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 2e-8; F, B_ = F[ok], np.array(B_)[ok]
        used, first = np.unique(F, return_index=True); used = F.ravel()[np.sort(first)]; mp = np.zeros(len(V), int); mp[used] = np.arange(len(used)); out.append(dict(name=id, v=V[used], n=N[used], uv=U[used], tri=mp[F], mask=M[used], info=dict(ITEMS[id]['info']), part=B_))
    return share_masks(out)
def share_masks(out):  # four bytes a vertex for masks that hardly ever change: the vertices of base end in just the order in which those of lid begin, so both can read the same block (see write)
    g = {q['name']: q for q in out}; rows = np.unique(np.concatenate([np.round(q['mask'] * 255).astype(int) for q in out]), axis=0); kind = lambda q: (np.round(q['mask'] * 255).astype(int)[:, None] == rows).all(2).argmax(1); c, l = kind(g['base']), kind(g['lid']); nb, nl = np.bincount(c, minlength=len(rows)), np.bincount(l, minlength=len(rows)); key = {}
    L = sorted(range(len(rows)), key=lambda k: (nl[k] == 0, nb[k] < nl[k], -nl[k])); rank = np.empty(len(rows)); rank[L] = np.arange(len(L)); key['lid'] = rank[l]; r = rank[c] - 100  # the kinds of which base has enough come first
    for i, k in enumerate(L):
        w = np.flatnonzero(c == k); m = min(nl[k], len(w))
        if m: r[w[len(w) - m:]] = i
        if nb[k] < nl[k]: break
    key['base'] = r; k = kind(g['lock']); key['lock'] = np.where(g['lock']['mask'].any(1), 0, 1) * 100 + rank[k]
    for id, k in key.items(): o = np.argsort(k, kind='stable'); mp = np.argsort(o); q = g[id]; q.update(v=q['v'][o], n=q['n'][o], uv=q['uv'][o], mask=q['mask'][o], tri=mp[q['tri']])
    return out
class Charts:
    """Blurs that stay inside each chart. Where a part ends in its own mirror plane (the middle of the lion's face, of the medallion, of the padding) they see the mirror image go on beyond the edge, so that no line shows there."""
    def __init__(s, lo, ps, who, px):  # who: chart of every texel, 0 between them; px: size of the maps
        from scipy.ndimage import find_objects; k = who.shape[0] // px; s.c = K.B.shrink((who > 0).astype(np.float32), k) >= .5; s.W = K.B.dilate(who, who > 0)[k // 2::k, k // 2::k]; s.box = find_objects(s.W); s.soft = [p.kw.get('soft', 1.) for _, p in ps]; s.seam = {}
        for i, (L, (_, p)) in enumerate(zip(lo, ps)):
            if L['dark']: continue
            t, v, U = L['t0'], L['v0'], L['U0'] * [px, -px] + [0, px]; e = np.concatenate([t[:, [0, 1, 2]], t[:, [1, 2, 0]], t[:, [2, 0, 1]]]); _, q, n = np.unique(np.sort(e[:, :2], 1), axis=0, return_index=True, return_counts=True); e = e[q[n == 1]]
            for M in p.inst:
                if np.linalg.det(M[:3, :3]) > 0 or np.abs(M @ M - ID).max() > 1e-6: continue
                on = np.abs(v @ M[:3, :3].T + M[:3, 3] - v).max(1) < 1e-6; s.seam.setdefault(i + 1, []).extend(tuple(U[k]) for k in e[on[e[:, 0]] & on[e[:, 1]]])
    def __call__(s, x, sig, odd=False, soft=True):  # odd: x is a normal, whose part across the edge changes its sign in the mirror
        from scipy.ndimage import gaussian_filter, map_coordinates; x = np.asarray(x, float); one = x.ndim == 2; x = x[..., None] if one else x; out = x.copy()
        for i, b in enumerate(s.box):
            if b is None: continue
            f = sig * (s.soft[i] if soft else 1); r = int(3 * f) + 2; y0, x0 = max(b[0].start - r, 0), max(b[1].start - r, 0); B = np.s_[y0:b[0].stop + r, x0:b[1].stop + r]; mine = s.W[B] == i + 1; q, w, ins = x[B].copy(), mine.astype(float), (mine & s.c[B]).astype(float); h_, w_ = w.shape; src = q * ins[..., None]
            for a, c, o in s.seam.get(i + 1, ()):
                a, c, o = (np.array(z) - [x0, y0] for z in (a, c, o)); l = np.linalg.norm(c - a)
                if l < 1e-6: continue
                t = (c - a) / l; n = np.array([t[1], -t[0]]); n = n if (o - a) @ n < 0 else -n; P = np.stack([a, c, a + n * r, c + n * r]); (u0, v0), (u1, v1) = np.maximum(np.floor(P.min(0)).astype(int), 0), np.ceil(P.max(0)).astype(int) + 1; Y, X = np.mgrid[v0:min(v1, h_), u0:min(u1, w_)]; g = np.stack([X + .5, Y + .5], -1) - a; k, d = g @ t / l, g @ n; m = (d > 0) & (d <= r) & (k >= -1e-6) & (k <= 1 + 1e-6); Y, X, at = Y[m], X[m], (g - 2 * d[..., None] * n + a - .5)[m]
                look = lambda z: map_coordinates(z, [at[:, 1], at[:, 0]], order=1, mode='nearest'); g = look(ins); m = g > .2; z = np.stack([look(src[..., k]) for k in range(x.shape[2])], -1)[m] / g[m][:, None]
                if odd: e = np.array([n[0], -n[1]]); z[:, :2] -= 2 * (z[:, :2] @ e)[:, None] * e
                q[Y[m], X[m]], w[Y[m], X[m]] = z, 1.
            g = gaussian_filter(w, f)[mine][:, None]; out[B][mine] = gaussian_filter(q * w[..., None], (f, f, 0))[mine] / g
        return out[..., 0] if one else out
    def calm(s, x): from scipy.ndimage import gaussian_filter, distance_transform_edt; t = np.clip(distance_transform_edt(~s.c) / 3 - 1, 0, 1)[..., None]; return x + (gaussian_filter(x.astype(float), (12, 12, 0)) - x) * t  # the wide gaps between charts: nothing there that costs bytes
def tame(b, who, pos, ps):
    """The edges of planks: a steep texel there only sparkles, as sky and rim light find every slope that looks away from the camera. Less slope and more shade, in the gaps themselves nearly flat. -> how far every texel is to be kept in the dark (gaps and narrow side faces), how far it is dirt instead of metal (narrow side faces: at so flat an angle metal mirrors any light)"""
    n, dark, dull = b['nrm'].astype(np.float32), np.zeros(who.shape, np.float32), np.zeros(who.shape, np.float32)
    for i, (_, p) in enumerate(ps):
        q = who == i + 1; k = p.kw['gaps'](pos[q]) if 'gaps' in p.kw else np.zeros(int(q.sum()))
        if p.mat == 'wood': v = n[q] * 2 - 1; z = np.maximum(v[:, 2], .05); s = np.hypot(v[:, 0], v[:, 1]) / z; t = .50 - .34 * k; h = t * np.tanh(s / t) / np.maximum(s, 1e-6); n[q] = nrm(np.c_[v[:, :2] / z[:, None] * h[:, None], np.ones(len(v))]) * .5 + .5; b['ao'][q, 0] *= 1 - .55 * sstep(.4, 1.1, s)
        if 'dull' in p.kw: dull[q] = p.kw['dull'](pos[q]); k = np.maximum(k, p.kw.get('deep', .88) * dull[q])
        dark[q] = k
    b['nrm'] = n; return dark, dull
def textures(D, lo, ps, px):
    from scipy.ndimage import zoom; b = dict(np.load(D + '/bake.npz')); R = px * K.SS; pos, who = K.raster(lo, R); g = K.B.dilate(b['ao'][..., 0].astype(np.float32), b['m_ao']); b['ao'] = np.clip(zoom(g, K.SS, order=1, grid_mode=True, mode='nearest'), 0, 1)[..., None]; b['m_ao'] = np.ones((R, R), bool)
    for i, (_, p) in enumerate(ps):
        if 'lift' in p.kw: q = who == i + 1; l = p.kw['lift']; l = l(pos[q])[:, None] if callable(l) else l; b['ao'][q] = l + (1 - l) * b['ao'][q]
        if 'shade' in p.kw: q = who == i + 1; b['ao'][q, 0] = p.kw['shade'](pos[q], b['ao'][q, 0])  # where the baked shadow is not the right one for all places that use the texel
    miss = {L['id'] + '.' + L['name']: round(float((~b['m_nrm'][who == i + 1]).mean()), 4) for i, L in enumerate(lo) if not L['dark']}; tot = float((~b['m_nrm'][who > 0]).mean()); say('atlas covered %.3f; texels the bake missed: %.4f of all; worst' % (float((who > 0).mean()), tot), sorted([x for x in miss.items() if x[1] > .004], key=lambda x: -x[1])[:8])
    fold = [(L['id'] + '.' + L['name'], round(float(K.uv_area(L).sum() * R * R / max((who == i + 1).sum(), 1)), 2)) for i, L in enumerate(lo) if not L['dark']]; say('charts that overlap themselves', [x for x in fold if x[1] > 1.06])
    q = who == [p.name for _, p in ps].index('heap') + 1; x, l = np.abs(pos[q][:, 0]), b['ao'][q, 0]; l = l[x < .04].mean(), l[(x > .06) & (x < .16)].mean(); say('light on the heap: %.2f in its middle, %.2f beside it' % l); assert l[0] > .85 * l[1], 'where its halves meet the heap covers itself in the shadow bake'
    dark, dull = (K.B.shrink(K.B.dilate(q, who > 0), K.SS) for q in tame(b, who, pos, ps))
    fine = Charts(lo, ps, who, R); tint.gaussian_filter = lambda h, s: fine(h, s, soft=False); a, n, m = tint.compose(b, who, pos, [p for _, p in ps], K.SS)  # its blur of the heights finds worn edges and must not see the neighbour's chart
    G = Charts(lo, ps, who, px); u8 = lambda x: np.clip(x + .5, 0, 255).astype(np.uint8); n = nrm(G(n / 127.5 - 1, SOFT['n'], True)) * 127.5 + 127.5; q = .9 * dull[..., None]; a = a + (np.array([p.kw.get('soil', (44, 27, 15)) for _, p in [ps[0]] + ps], float)[G.W] - a) * q; g = m[..., 1] + (255. - m[..., 1]) * q[..., 0]; return *(u8(G.calm(x)) for x in (G(a, SOFT['a']), n, np.stack([G(m[..., 0], SOFT['ao']) * (1 - dark) + 24 * dark, .5 * G(g, SOFT['rough']) + .5 * G(g, 3 * SOFT['rough']), m[..., 2] * (1 - q[..., 0])], -1))), who
def encode(D, a, n, m, room):  # the quality falls step by step until the three pictures fit into the room that is left
    from PIL import Image; import io; im = dict(a=Image.fromarray(a), n=Image.fromarray(n), m=Image.fromarray(m)); [x.save(D + '/out/sp_%s.png' % t) for t, x in im.items()]
    for k in range(20):
        W = {t: io.BytesIO() for t in im}; [x.save(W[t], 'WEBP', quality=QUALITY[t] - k, method=6, use_sharp_yuv=True) for t, x in im.items()]; sz = {t: w.tell() for t, w in W.items()}
        if sum(sz.values()) <= room: break
    [open(D + '/out/sp_%s.webp' % t, 'wb').write(w.getvalue()) for t, w in W.items()]; return sz, k
def stage_finish(D):
    q = pickle.load(open(D + '/lo.pkl', 'rb')); lo, px = q['lo'], q['px']; ps = K.parts_of([]); os.makedirs(D + '/out', exist_ok=True); out = assemble(lo, ps); nb = write(D + '/out/spoils.bin', out); a, n, m, who = textures(D, lo, ps, px); sz, k = encode(D, a, n, m, MAX_BYTES - 600 - nb); pickle.dump(out, open(D + '/game.pkl', 'wb'))
    for g in out: say('%-5s %5d triangles %5d vertices  box %s' % (g['name'], len(g['tri']), len(g['v']), np.round([g['v'].min(0), g['v'].max(0)], 3).tolist()), g['info'])
    say('spoils.bin %d bytes, webp' % nb, sz, 'quality', {t: q - k for t, q in QUALITY.items()}, 'together', nb + sum(sz.values()))
def write(path, out):  # pack.write, then all masks in one block: what one mesh ends with the next one may begin with
    pack.write(path, out, {}); b = open(path, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; H = json.loads(b[8:8 + n]); q = b[8 + n:]; body, pool = bytearray(), bytearray(); at = {}
    for h in sorted(H['meshes'], key=lambda h: -h['vc']):
        m = q[h['mk']:h['mk'] + 4 * h['vc']]; i = pool.find(m)
        while i % 4 and i > 0: i = pool.find(m, i + 1)
        if i < 0: k = next(k for k in range(min(len(pool), len(m)), -1, -4) if pool[len(pool) - k:] == m[:k]); i = len(pool) - k; pool.extend(m[k:])
        at[h['n']] = i
    for h in H['meshes']:
        for k, l in (('p', 6 * h['vc']), ('nr', 3 * h['vc']), ('uv', 4 * h['vc']), ('i', 2 * h['ic'])): a = q[h[k]:h[k] + l]; h[k] = len(body); body += a + bytes(-l % 4)
    for h in H['meshes']: h['mk'] = len(body) + at[h['n']]
    j = json.dumps(H, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(b'GMSH' + struct.pack('<I', len(j)) + j + bytes(body + pool)); return 8 + len(j) + len(body) + len(pool)

# ---------------------------------------------------------------- checks
def swing(g, deg): y, z = ITEMS['lid']['info']['hinge']; M = T(0, y, z) @ Rot((1, 0, 0), -np.radians(deg)) @ T(0, -y, -z); return dict(g, v=g['v'] @ M[:3, :3].T + M[:3, 3], n=g['n'] @ M[:3, :3].T)
def dense(g, step=.004):  # points all over a mesh
    P = []; v, t = g['v'], g['tri']
    for a, b, c in v[t]: k = max(1, int(np.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - a)) / step))); i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); m = i + j <= k; P.append(a + (b - a) * (i[m] / k)[:, None] + (c - a) * (j[m] / k)[:, None])
    return np.concatenate(P)
def inside_base(P, eps=.0012):  # how deep points lie in the solid of base: its bands and walls down to the ground, and the heap
    dx, dz = chest.RIM.X - np.abs(P[:, 0]), chest.RIM.Z - np.abs(P[:, 2]); dy = chest.JOIN - P[:, 1]; d = np.minimum(np.minimum(dx, dz), dy); return d - eps
ROUND = [(a, e) for e in (-35, 5, 45) for a in range(0, 360, 45)]; FRONT = [(a, e) for a in (-40, -15, 15, 40) for e in (3, 16, 38, 62)]; LOOSE = ('loose', 'goblet', 'stone', 'stone1', 'stone2', 'stone3', 'pearl', 'clasp')
def wrong(g, views, res=.0016, tol=.0006):  # share of the pictures that shows the wrong side of a face (the game draws front faces only: a hole), and of which parts
    V, T, bad, tot, by = g['v'], np.asarray(g['tri']), 0, 0, {}
    for a, e in views:
        x, y = np.radians((a, e)); Z, I = K.nearest(V, T, np.array([np.sin(x) * np.cos(y), np.sin(y), np.cos(x) * np.cos(y)]), res); w = (Z[1] > Z[0] + tol) & (I[1] >= 0); tot += int((w | (I[0] >= 0)).sum()); bad += int(w.sum())
        for k, c in zip(*np.unique(g['part'][I[1][w]], return_counts=True)): q = by.setdefault(str(k), [0, 0, None]); q[0] += int(c); q[1:] = [int(c), (a, e)] if c > q[1] else q[1:]
    return bad / max(tot, 1), {k: '%.4f at %s' % (q[0] / max(tot, 1), q[2]) for k, q in sorted(by.items(), key=lambda x: -x[1][0])[:3]}
def stage_check(D):
    out = K_read(D + '/out/spoils.bin'); parts_ = {g['name']: g['part'] for g in pickle.load(open(D + '/game.pkl', 'rb'))}; bad = []
    for k, g in out.items():
        g = dict(g, part=parts_[k][:len(g['tri'])], name=k); h = np.isin(g['part'], LOOSE); cases = [('', g, ROUND)] if not h.any() else [(' without what lies loose', dict(g, tri=g['tri'][~h], part=g['part'][~h]), ROUND), (' with it, from the front', g, FRONT)]
        for t, q, v in cases: b, w = wrong(q, v, .0016 if k != 'coin' else .0003); say('%s%s: wrong side visible %.4f %s' % (k, t, b, w)); bad += [k + ' shows wrong sides'] if b > .0015 else []
        bad += ['%s: %d triangles' % (k, len(g['tri']))] if len(g['tri']) > MAX_TRI[k] else []
    whole = dict(v=np.concatenate([out['base']['v'], out['lid']['v'] + 0]), tri=np.concatenate([out['base']['tri'], out['lid']['tri'] + len(out['base']['v'])]), part=np.r_[parts_['base'], parts_['lid']]); b, w = wrong(whole, ROUND); say('closed chest: wrong side visible %.4f %s' % (b, w)); bad += ['gap in the closed chest'] if b > .0015 else []
    P = dense(out['lid']); V = out['base']['v']; V = V[(V[:, 1] > chest.JOIN + .004) & (np.abs(V[:, 2]) < .24)]; room = chest.IB + chest.IY * np.sqrt(np.clip(1 - (V[:, 2] / chest.IZ) ** 2, 0, 1)) - V[:, 1]; w = int(room.argmin()); say('closed: %.1f mm between the highest things of the heap and the padding, at %s' % (room.min() * 1e3, V[w].round(3).tolist())); bad += ['the heap touches the lid'] if room.min() < .004 else []
    for deg in (100, 105, 110):
        q = swing(dict(v=P, n=P), deg)['v']; d = inside_base(q); d[np.hypot(q[:, 1] - chest.HINGE[0], q[:, 2] - chest.HINGE[1]) < .012] = -1; say('lid open %d degrees: deepest point in the base %.1f mm, lowest point %.3f' % (deg, max(d.max(), 0) * 1e3, q[:, 1].min())); bad += ['lid cuts the base at %d degrees' % deg] if d.max() > .0005 else []
    for deg in (2, 5, 15, 40, 70): q = swing(dict(v=P, n=P), deg)['v']; d = inside_base(q); d[np.hypot(q[:, 1] - chest.HINGE[0], q[:, 2] - chest.HINGE[1]) < .02] = -1; bad += ['lid cuts the base on its way, at %d degrees: %.1f mm' % (deg, d.max() * 1e3)] if d.max() > .002 else []
    n = sum(os.path.getsize(D + '/out/' + f) for f in ('spoils.bin', 'sp_a.webp', 'sp_n.webp', 'sp_m.webp')); say('all files %d bytes' % n); bad += ['too large: %d bytes' % n] if n > MAX_BYTES else []; assert not bad, '; '.join(bad)
def K_read(f): return kitlook().read_bin(f)
if __name__ == '__main__':
    D = sys.argv[1].rstrip('/'); st = [a for a in sys.argv[2:] if '=' not in a] or ['all']; opt = dict(a.split('=') for a in sys.argv[2:] if '=' in a); os.makedirs(D, exist_ok=True); st = ['mesh', 'bake', 'finish', 'check'] if 'all' in st else st
    if 'mesh' in st: stage_mesh(D, int(opt.get('px', 1024)))
    if 'bake' in st: K.stage_bake(D, [])
    if 'finish' in st: stage_finish(D)
    if 'check' in st: stage_check(D)
    say('done')
