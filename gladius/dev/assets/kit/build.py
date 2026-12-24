# Builds the kit: one atlas and one mesh file with every helmet, weapon and shield of kit.py.
#   python build.py <dir> [all | mesh | bake | finish | check] [only=id,id] [px=1024]      (MESHOPT = folder of the npm package meshoptimizer, for the coarse index lists)
# mesh: game meshes, normals, packed uvs -> lo.pkl | bake: sculpts, normal / relief / occlusion at twice the size -> bake.npz | finish: materials, textures, kit.bin -> <dir>/out
import sys, os, time, pickle; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..'), os.path.join(HERE, '..', 'gladiator')]
import numpy as np, bpy, scipy.sparse as sp
from forms import *
import kit, tint, bake as B, pack as K
T0 = time.time()
def say(*a): print('%6.1fs' % (time.time() - T0), *a, flush=True)
SS = 2  # bake at twice the final size

# ---------------------------------------------------------------- game mesh of one part: triangles, normals with hard edges, one uv per vertex
def split(v, t, cn):  # one vertex per (point, normal)
    key = np.c_[t.ravel(), np.round(cn.reshape(-1, 3) * 64).astype(int)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return t.ravel()[first], cn.reshape(-1, 3)[first], first, inv.ravel().reshape(-1, 3)
def slimmed(ps):  # the game mesh of every part without the triangles nobody would miss. `slim`: error in metres; a turn of the normals and a shift of the texture count too, except in plain dark linings
    import subprocess, json; ms = [p.fn(False) for _, p in ps]; ts = [triangulate(m) for m in ms]; V = np.concatenate([m.v for m in ms]); E = float(np.ptp(V, 0).max()); A, jobs, k = [], [], 0
    for m, t, (_, p) in zip(ms, ts, ps): cn, _ = normals(m.v, t, 80); n = np.zeros((len(m.v), 3)); np.add.at(n, t.ravel(), cn.reshape(-1, 3)); q = dark(p) or 0; A.append(np.c_[nrm(n) * .0012 / E / .35 * (q == 0), m.uv * .5 / E / .2 * (0 if q == 1 else .5 if q else 1)]); jobs.append(dict(idx=(t + k).ravel().tolist(), target=1, err=p.kw.get('slim', .0018 if q else .0004), abs=True, open=not q)); k += len(m.v)
    r = json.loads(subprocess.run(['node', os.path.join(HERE, '..', 'simplify.mjs')], input=json.dumps(dict(pos=V.ravel().round(7).tolist(), attr=np.concatenate(A).ravel().round(7).tolist(), jobs=jobs)), capture_output=True, text=True, check=True).stdout); o = np.r_[0, np.cumsum([len(m.v) for m in ms])]
    return [(m, np.array(x, int).reshape(-1, 3) - o[i]) for i, (m, x) in enumerate(zip(ms, r))]
def mirrors(p):  # the planes in which a part meets its own mirror images: (normal, distance)
    out = []
    for M in p.inst[1:]:
        A = M[:3, :3]
        if np.linalg.det(A) > 0 or np.abs(A - A.T).max() > 1e-6: continue
        pn = np.linalg.eigh((np.eye(3) - A) / 2)[1][:, 2]; d0 = float(M[:3, 3] @ pn) / 2
        if np.abs(M[:3, 3] - 2 * d0 * pn).max() < 1e-4: out.append((pn, d0))  # (not a glide)
    return out
def closed(v, t, planes, tol=.0009):  # an open edge that runs along such a plane lies exactly on it: no hairline between the halves
    if v is None or not planes: return v
    u, i = np.unique(np.round(v, 7), axis=0, return_inverse=True); i = i.ravel(); f = i[t]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); have = {tuple(x) for x in e.tolist()}; e = np.array([x for x in e.tolist() if (x[1], x[0]) not in have], int).reshape(-1, 2)
    for pn, d0 in planes: d = u @ pn - d0; k = np.unique(e[(np.abs(d[e]) < tol).all(1)]); u[k] -= np.outer(d[k], pn)
    return u[i]
def game_part(p, m, t):
    n = len(m.v); ks = [m] + [g(False) for g in p.kin]; pl = mirrors(p)
    for q in ks: q.v, q.twin = closed(q.v, t, pl), closed(q.twin, t, pl)
    vs, ts, tag = [], [], []; assert np.allclose(p.inst[0], np.eye(4)), p.name
    for a, q in enumerate(ks):
        assert len(q.v) == n, p.name
        for i, M in enumerate(p.inst):
            for w_, fl in ((q.v, 0), (q.twin, 1)):
                if w_ is None: continue
                vs.append(w_ @ M[:3, :3].T + M[:3, 3]); ts.append((t if (np.linalg.det(M[:3, :3]) > 0) != bool(fl) else t[:, ::-1]) + n * len(ts)); tag.append((a, i, fl))
    V, F = np.concatenate(vs), np.concatenate(ts); cn, _ = normals(V, F, p.ang); cage, _ = normals(V, F, p.kw.get('rays', 115)); k = len(t); vi, nn, first, tt = split(m.v, t, cn[:k]); L = dict(v=m.v[vi], uv=m.uv[vi], n=nn, c=cage[:k].reshape(-1, 3)[first], t=tt, h=m.h[vi], v0=m.v, uv0=m.uv, t0=t, vi=vi, copies=[])
    for j, (a, i, fl) in enumerate(tag):  # every copy as the game will get it
        fj = F[j * k:j * k + k] - n * j; wi, wn, _, wt = split(vs[j], fj, cn[j * k:j * k + k]); L['copies'].append(dict(v=vs[j][wi], n=wn, t=wt, vi=wi))
    return L
def stretch(L):  # worst and mean ratio of the texture's two scales over the part
    p, u = L['v'][L['t']], L['uv'][L['t']]; e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; X = nrm(e1); N = nrm(np.cross(e1, e2)); Y = np.cross(N, X); A = np.stack([np.stack([(e1 * X).sum(1), (e2 * X).sum(1)], 1), np.stack([(e1 * Y).sum(1), (e2 * Y).sum(1)], 1)], 1); U = np.stack([u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]], 2); ar = np.abs(np.linalg.det(A)) / 2; ok = ar > 1e-8
    s = np.linalg.svd(U[ok] @ np.linalg.inv(A[ok]), compute_uv=False); return float(np.average(np.minimum(s[:, 0] / np.maximum(s[:, 1], 1e-6), 9), weights=ar[ok])), float(np.sqrt(np.average(s[:, 0] * s[:, 1], weights=ar[ok])))
def against(p, L):  # does the game mesh look the other way than the sculpt? A bake hides that and inverts the relief. -> share of its area that differs at the same place of the chart, share without any sculpt of its direction nearby
    from scipy.spatial import cKDTree; m = p.fn(.2); t = triangulate(m); fn = lambda v, t: np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); S, G = fn(m.v, t), fn(L['v'], L['t']); w = np.linalg.norm(G, axis=1); near = lambda a, b, k: cKDTree(a).query(b, min(k, len(t)))[1].reshape(len(G), -1); a = (S[near(m.uv[t].mean(1), L['uv'][L['t']].mean(1), 12)].sum(1) * G).sum(1) < 0; b = ((S[near(m.v[t].mean(1), L['v'][L['t']].mean(1), 40)] * G[:, None]).sum(-1) < 0).all(1); return float(w[a].sum() / w.sum()), float(w[b].sum() / w.sum())
def uv_area(L): u = L['U'][L['t']]; a, b = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; return np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / 2
FEAST = set(kit.feast.IDS)  # the pieces of the feast have a pack and a sheet of their own (kitf, kf_a, kf_n, kf_m): they are only built when they are named, and the big kit stays as it is
def parts_of(only): return [(id, p) for id, it in kit.ITEMS.items() if (id in only if only else id not in FEAST) or id[0] == '_' for p in it['parts']]  # '_void', '_lining': small charts for everything inside a helmet
def dark(p): return p.kw.get('void')
def stage_mesh(D, only, px):
    out = []
    ps = parts_of(only)
    for (id, p), (m, t) in zip(ps, slimmed(ps)): L = game_part(p, m, t); L.update(id=id, name=p.name, st=stretch(L) if not dark(p) else (1, 1), dark=dark(p) or 0, turned=(0, 0) if dark(p) else against(p, L)); out.append(L)
    pack(out, parts_of(only), px); pickle.dump(dict(lo=out, px=px), open(D + '/lo.pkl', 'wb')); tri = {}
    for L, (id, p) in zip(out, parts_of(only)): tri.setdefault(id, {})[p.name] = sum(len(c['t']) for c in L['copies'])
    for id, q in tri.items(): say('%-12s %5d triangles ' % (id, sum(q.values())), q)
    area = sum(uv_area(L).sum() for L in out if not L['dark']); say('all %d triangles, uv coverage %.2f' % (sum(sum(q.values()) for q in tri.values()), area)); bad = [(L['id'], L['name'], round(L['st'][0], 2)) for L in out if L['st'][0] > 1.45 and not L['dark']]; say('stretched charts', bad); layout(out, D, px)
    turned = [(L['id'], L['name'], *np.round(L['turned'], 2)) for L in out if L['turned'][0] > .5 or L['turned'][1] > .02]; assert not turned, ('sculpt and game mesh look different ways', turned)
def pack(out, ps, px, margin=3):
    """All charts into one square: each is drawn on a coarse grid and dropped into the lowest free place, large ones first; the size is what just fits. A chart with `rect` (front of the shield) keeps its place and its straight sides."""
    from PIL import Image, ImageDraw; from scipy.ndimage import maximum_filter; from scipy.fft import rfft2, irfft2
    al = out; ps = [q for L, q in zip(out, ps) if not L['dark']]; out = [L for L in out if not L['dark']]; R4 = [np.array(m, float) for m in ([[1, 0], [0, 1]], [[0, -1], [1, 0]], [[-1, 0], [0, -1]], [[0, 1], [-1, 0]])]; raw = [L['uv0'] * p.scale * np.asarray(p.kw.get('uvk', (1, 1))) for L, (_, p) in zip(out, ps)]; fixed = {}
    for i, (_, p) in enumerate(ps):
        if p.kw.get('rect'): w, h, x, y = p.kw['rect']; q = raw[i] - raw[i].min(0); fixed[i] = q / q.max(0) * [w, h] + [x, y]
    def stamp(U, t, c):  # cells covered by a chart with its margin; its corner in pixels
        lo_ = np.floor(U.min(0)) - margin; q = U - lo_; w, h = (np.ceil(q.max(0) / c + margin / c).astype(int) + 1) * c; im = Image.new('L', (int(w), int(h))); d = ImageDraw.Draw(im); [d.polygon([tuple(map(float, q[j])) for j in k], fill=1, outline=1) for k in t]; m = maximum_filter(np.asarray(im), margin); m = m.reshape(h // c, c, w // c, c).max((1, 3)); y, x = np.where(m.any(1))[0][-1] + 1, np.where(m.any(0))[0][-1] + 1; return m[:y, :x], lo_
    order = sorted([i for i in range(len(out)) if i not in fixed], key=lambda i: -np.prod(np.ptp(raw[i], 0)) ** .5 - .35 * np.ptp(raw[i], 0).max())
    def attempt(k, c):  # places for the scale k (pixels per unit), or None
        G = px // c; O = np.zeros((G, G)); at = {}
        for U, i in ((fixed[i], i) for i in fixed): m, q = stamp(U, out[i]['t0'], c); y, x = (np.round(q[::-1] / c)).astype(int); m = m[max(-y, 0):, max(-x, 0):]; y, x = max(y, 0), max(x, 0); O[y:y + m.shape[0], x:x + m.shape[1]] = np.maximum(O[y:y + m.shape[0], x:x + m.shape[1]], m)
        for i in order:
            FO = rfft2(O); best = None
            for r, M in enumerate(R4 if raw[i].size > 24 or k * np.ptp(raw[i], 0).max() > 40 else R4[:2]):
                m, q = stamp(raw[i] @ M.T * k, out[i]['t0'], c); h, w = m.shape
                if h > G or w > G: continue
                Z = np.zeros((G, G)); Z[:h, :w] = m; hit = irfft2(FO * np.conj(rfft2(Z)), s=(G, G))[:G - h + 1, :G - w + 1]; y, x = np.where(hit < .5)
                if len(y): j = np.argmin((y + h) * 1.0 + .35 * (x + w) + .15 * h); s = (y[j] + h) + .35 * (x[j] + w) + .15 * h; best = (s, y[j], x[j], r, m, q) if best is None or s < best[0] else best
            if best is None: return None
            _, y, x, r, m, q = best; O[y:y + m.shape[0], x:x + m.shape[1]] = np.maximum(O[y:y + m.shape[0], x:x + m.shape[1]], m); at[i] = raw[i] @ R4[r].T * k - q + [x * c, y * c]
        return at
    area = sum(float(np.abs(np.linalg.det(np.stack([u[L['t0'][:, 1]] - u[L['t0'][:, 0]], u[L['t0'][:, 2]] - u[L['t0'][:, 0]]], 1))).sum() / 2) for i, (L, u) in enumerate(zip(out, raw)) if i not in fixed); room = px * px - sum(np.prod(np.ptp(U, 0)) for U in fixed.values()); k = np.sqrt(room * .80 / area); at = None
    for f in np.r_[1., np.full(70, .985)]:  # coarse search downwards, then the fine grid
        k *= f; at = attempt(k, 4)
        if at: break
    for f in (1.045, 1.030, 1.015, 1.):
        fine = attempt(k * f, 2); at = fine or at; k = k * f if fine else k
        if fine: break
    for i, (L, U) in enumerate((L, fixed.get(i, at.get(i))) for i, L in enumerate(out)): L['U0'] = U / px; L['U'] = L['U0'][L['vi']]; assert 0 <= L['U0'].min() and L['U0'].max() <= 1, L['name']
    c = [L for L in out if L['id'] == '_void'][0]['U'].mean(0); h = [L for L in out if L['id'] == '_lining'][0]; one = lambda a: np.c_[a, np.ones(len(a))]; M = np.linalg.lstsq(one(h['uv0']), h['U0'], rcond=None)[0]
    for L in al:
        if L['dark'] == 2: L['U0'] = one(L['uv0']) @ M; L['U'] = L['U0'][L['vi']]
        elif L['dark']: L['U0'] = np.tile(c, (len(L['v0']), 1)) + (L['v0'][:, [0, 2]] + L['v0'][:, 1:2] * [.3, .2]) * .004; L['U'] = L['U0'][L['vi']]
def layout(out, D, px):
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (px, px), (16, 16, 20)); d = ImageDraw.Draw(im); r = np.random.default_rng(2)
    for L in out:
        c = tuple(int(x) for x in r.integers(90, 255, 3)); q = L['U'] * [1, -1] * px + [0, px]
        for t in L['t']: d.polygon([tuple(map(float, q[i])) for i in t], outline=c)
        d.text(tuple(map(float, q.mean(0))), L['id'][2:6] + '.' + L['name'], fill=(255, 255, 255))
    im.save(D + '/uv.png')

# ---------------------------------------------------------------- bake
def mesh_np(name, v, f, smooth=True):  # game space -> Blender space, straight from arrays
    f = f if f.shape[1] == 4 else np.c_[f, -np.ones(len(f), int)]; q = f[:, 3] >= 0; loops = np.concatenate([f[q].ravel(), f[~q][:, :3].ravel()]).astype(np.int32); nq, nt = int(q.sum()), int((~q).sum()); st = np.concatenate([np.arange(nq) * 4, nq * 4 + np.arange(nt) * 3]).astype(np.int32)
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype(np.float32).ravel()); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops); me.polygons.add(len(st)); me.polygons.foreach_set('loop_start', st); me.update(calc_edges=True); (me.shade_smooth() if smooth else None); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def curvature(m):  # how far a point stands out of its surroundings, fine and wide: worn edges > 0, grooves < 0
    t = m.f; q = t[:, 3] >= 0; e = np.concatenate([t[q][:, [0, 1]], t[q][:, [1, 2]], t[q][:, [2, 3]], t[q][:, [3, 0]], t[~q][:, [0, 1]], t[~q][:, [1, 2]], t[~q][:, [2, 0]]]); n = len(m.v); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = ((A + A.T) > 0).astype(np.float32); d = np.maximum(np.asarray(A.sum(1)).ravel(), 1); W = sp.diags(1 / d) @ A
    tr = m.tris(); fn = np.cross(m.v[tr[:, 1]] - m.v[tr[:, 0]], m.v[tr[:, 2]] - m.v[tr[:, 0]]); N = np.zeros_like(m.v); [np.add.at(N, tr[:, i], fn) for i in range(3)]; N = nrm(N); el = np.linalg.norm(m.v[e[:, 0]] - m.v[e[:, 1]], axis=1).mean(); p = m.v.astype(np.float32); r = []; k0 = 0; open_ = np.zeros(n, bool)
    for k, s in ((2, .00016), (16, .0010)):
        for _ in range(k - k0): p = .4 * p + .6 * (W @ p)
        k0 = k; r.append(np.tanh(((m.v - p) * N).sum(1) / (s * max(el / .001, .6))))
    return .5 * r[0] + .5 * r[1]
def emit_mat():  # all masks of the sculpt in one bake: two of them share a channel (whole number + fraction)
    m = bpy.data.materials.new('masks'); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes.new, nt.links.new; e = N('ShaderNodeEmission'); L(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    def layer(n): a = N('ShaderNodeVertexColor'); a.layer_name = n; s = N('ShaderNodeSeparateColor'); L(a.outputs[0], s.inputs[0]); return s.outputs
    def op(k, a, b=None):
        q = N('ShaderNodeMath'); q.operation = k
        for i, x in enumerate((a, b)):
            if x is not None: (q.inputs[i].__setattr__('default_value', x) if isinstance(x, (int, float)) else L(x, q.inputs[i]))
        return q.outputs[0]
    unit = lambda x: op('MINIMUM', op('MAXIMUM', x, 0.), .999); H, X = layer('H'), layer('X'); c = N('ShaderNodeCombineColor'); two = lambda a, b, k: op('ADD', op('FLOOR', op('MULTIPLY', unit(a), float(k))), unit(b)); L(two(H[0], X[1], 2048), c.inputs[0]); L(two(H[1], X[0], 256), c.inputs[1]); L(H[2], c.inputs[2]); L(c.outputs[0], e.inputs[0]); return m
def unpack(e): a, b = np.floor(e[..., 0]), np.floor(e[..., 1]); return np.stack([(a + .5) / 2048, b / 255, e[..., 2]], -1), np.stack([e[..., 1] - b, e[..., 0] - a], -1)
def stage_bake(D, only):
    q = pickle.load(open(D + '/lo.pkl', 'rb')); lo, px = q['lo'], q['px']; ps = parts_of(only); R = px * SS; s = B.reset(); I = {}
    for k, r in (('nrm', R), ('e', R), ('ao', px)): i = bpy.data.images.new(k, r, r, alpha=True, float_buffer=True); i.colorspace_settings.name = 'Non-Color'; i.generated_color = (0, 0, 0, 0); I[k] = i
    tm = bpy.data.materials.new('lo'); tm.use_nodes = True; tn = tm.node_tree.nodes.new('ShaderNodeTexImage'); tm.node_tree.nodes.active = tn; lo = [L for L in lo]; ids = list(dict.fromkeys(id for id, _ in ps)); b = s.render.bake; b.margin = 0; b.normal_space = 'OBJECT'; b.target = 'IMAGE_TEXTURES'
    def low(sel, off):  # the game parts of a group as one object, and the cage the rays start from
        V, F, N, C, U, n = [], [], [], [], [], 0
        for i in sel: L = lo[i]; V.append(L['v'] + off[i]); C.append(L['v'] + off[i] + L['c'] * ps[i][1].cage); F.append(L['t'] + n); N.append(L['n']); U.append(L['U']); n += len(L['v'])
        V, C, F, N, U = (np.concatenate(a) for a in (V, C, F, N, U)); o = mesh_np('lo', V, F); me = o.data; l = me.uv_layers.new(name='UV'); l.data.foreach_set('uv', U[F.ravel()].astype(np.float32).ravel()); me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).tolist()); me.materials.append(tm); return o, mesh_np('cage', C, F)
    def high(sel, off, hi, col):
        V, F, H, X, n = [], [], [], [], 0
        for i in sel:
            p = ps[i][1]; m = p.fn(hi); m = both(m) if m.twin is not None else m; alone = col  # relief comes from the first copy alone; all copies shade each other in the occlusion pass
            if col: cv = curvature(m) * .5 + .5; x = np.stack([m.h[:, 3], cv, 0 * cv], 1)
            for m_ in [m] + ([] if alone else [(lambda z: both(z) if z.twin is not None else z)(g(hi)) for g in p.kin]):
                for M in p.inst[:1] if alone or p.kw.get('alone') == 2 else p.inst:
                    g = m_.moved(M); V.append((g.v + off[i]).astype(np.float32)); F.append(np.where(g.f >= 0, g.f + n, -1)); n += len(g.v)
                    if col: H.append(m.h[:, :3]); X.append(x)
        o = mesh_np('hi', np.concatenate(V), np.concatenate(F))
        if col:
            for nm, a in (('H', H), ('X', X)): c = np.ones((n, 4), np.float32); c[:, :3] = np.concatenate(a); at = o.data.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', c.ravel())
        return o, n
    def run(o, c, h, kind, key, spp): s.cycles.samples = spp; tn.image = I[key]; bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); o.select_set(True); c.hide_render = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type=kind, use_selected_to_active=True, use_cage=True, cage_object=c.name, max_ray_distance=.05, use_clear=False, margin=0)
    size = lambda id: 1; groups = [ids[i:i + 4] for i in range(0, len(ids), 4)]; em = emit_mat(); s.world.light_settings.distance = .20
    for g in groups:
        sel = [i for i, (id, p) in enumerate(ps) if id in g and not dark(p)]; off = {i: np.array([(j % 6) * 1.5, 0, (j // 6) * 1.5]) for j, i in enumerate(sel)}
        t_ = [time.time()]; o, c = low(sel, off); h, n = high(sel, off, 1, True); h.data.materials.append(em); t_.append(time.time()); run(o, c, h, 'NORMAL', 'nrm', 1); t_.append(time.time()); run(o, c, h, 'EMIT', 'e', 1); t_.append(time.time())
        for x in (o, c, h): me = x.data; bpy.data.objects.remove(x); bpy.data.meshes.remove(me)
        off = {i: np.array([g.index(ps[i][0]) * 3., 0, 4. if ps[i][1].kw.get('alone') else 0]) for i in sel}; o, c = low(sel, off); h, n2 = high(sel, off, .5, False); h.data.materials.append(em); t_.append(time.time()); run(o, c, h, 'AO', 'ao', 24); t_.append(time.time())
        for x in (o, c, h): me = x.data; bpy.data.objects.remove(x); bpy.data.meshes.remove(me)
        say('baked', ' '.join(g), '%.1fM + %.1fM points' % (n / 1e6, n2 / 1e6), 'sculpt, normal, masks, light sculpt, occlusion', np.diff(t_).round(1).tolist())
    out = {}
    for k in I:
        r = I[k].size[0]; a = np.zeros(r * r * 4, np.float32); I[k].pixels.foreach_get(a); a = a.reshape(r, r, 4)[::-1]; ok = a[..., 3] > .5
        for q, v in (zip(('h', 'x'), unpack(a)) if k == 'e' else ((k, a[..., :3]),)): out[q] = v.astype(np.float16); out['m_' + q] = ok.copy()
    np.savez(D + '/bake.npz', **out)

# ---------------------------------------------------------------- finish
def raster(lo, R):  # which part every texel belongs to and where it lies in space
    pos, who = np.zeros((R, R, 3), np.float32), np.zeros((R, R), np.int16)
    for pi, L in enumerate(lo):
        if L['dark']: continue
        U = L['U'] * R; U = np.stack([U[:, 0], R - U[:, 1]], 1)
        for t in L['t']:
            a, b, c = U[t]; x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, R); D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(D) < 1e-9: continue
            Y, X = np.mgrid[y0:y1, x0:x1]; qx, qy = X + .5 - a[0], Y + .5 - a[1]; w1 = (qx * (c[1] - a[1]) - qy * (c[0] - a[0])) / D; w2 = (qy * (b[0] - a[0]) - qx * (b[1] - a[1])) / D; w0 = 1 - w1 - w2; m = (w0 > -1e-4) & (w1 > -1e-4) & (w2 > -1e-4)
            if m.any(): pos[Y[m], X[m]] = w0[m][:, None] * L['v'][t[0]] + w1[m][:, None] * L['v'][t[1]] + w2[m][:, None] * L['v'][t[2]]; who[Y[m], X[m]] = pi + 1
    return pos, who
def assemble(lo, ps):  # every item as one mesh, all copies of its parts included
    out = []
    for id in dict.fromkeys(id for id, _ in ps if id[0] != '_'):
        V, N, U, F, M, B_, k = [], [], [], [], [], [], 0
        for L, (i2, p) in zip(lo, ps):
            if i2 != id: continue
            for q_ in L['copies']: tm = p.team(q_['v'], L['uv0'][q_['vi']]) if callable(p.team) else np.full(len(q_['v']), float(p.team)); V.append(q_['v']); N.append(q_['n']); U.append(L['U0'][q_['vi']]); F.append(q_['t'] + k); B_ += [p.name] * len(q_['t']); gl = p.glow(q_['v'], L['uv0'][q_['vi']]) if callable(p.glow) else float(p.glow); M.append(np.stack([0 * tm, tm, 0 * tm, 0 * tm + gl], 1)); k += len(q_['v'])
        V, N, U, F, M = (np.concatenate(z) for z in (V, N, U, F, M)); F = weld(V, N, U, M, F); ok = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-7; F, B_ = F[ok], np.array(B_)[ok]; used = np.unique(F); mp = np.zeros(len(V), int); mp[used] = np.arange(len(used)); info = dict(kit.ITEMS[id]['info'])
        for L, (i2, p) in zip(lo, ps):
            if i2 == id and p.kw.get('rect') and p.kw.get('face'): u = L['U']; info['face'] = [round(float(z), 5) for z in (*u.min(0), *u.max(0))]
        info['box'] = [round(float(z), 3) for z in (*V[used].min(0), *V[used].max(0))]  # for whoever frames a picture of it
        out.append(dict(name=id, v=V[used], n=N[used], uv=U[used], tri=mp[F], mask=M[used], info=info, part=B_))
    return out
def frames(lo, ps, b, R, reach=3.):
    """The baked normals (directions in space) become the numbers of the normal map: in the frame the game itself derives for every triangle from its texture coordinates (unequal scales of the texture included), so that round metal shows the sculpt and not its triangles.
    On the way: where a part meets its own mirror image the slope of the relief across the plane would jump and show as a line of light. It fades to nothing over the last `reach` texels (of the finished texture), but only where the surface crosses the plane straight, so that edges on the plane stay sharp."""
    n = 0; q = b['nrm'].astype(np.float32) * 2 - 1; obj = nrm(np.stack([q[..., 0], q[..., 2], -q[..., 1]], -1) + 1e-9); ok = b['m_nrm']; new = np.zeros((R, R, 3), np.float32); hit = np.zeros((R, R), bool)  # (Blender: z is up)
    for L, (_, p) in zip(lo, ps):
        if L['dark']: continue
        V, U = L['v'], L['U'] * R; U = np.stack([U[:, 0], R - U[:, 1]], 1); planes = mirrors(p)
        for t in L['t']:
            v, u, N = V[t], U[t], L['n'][t]; e1, e2 = v[1] - v[0], v[2] - v[0]; D = (u[1, 0] - u[0, 0]) * (u[2, 1] - u[0, 1]) - (u[1, 1] - u[0, 1]) * (u[2, 0] - u[0, 0]); g = np.cross(e1, e2); ar = np.linalg.norm(g)
            if abs(D) < 1e-9 or ar < 1e-12: continue
            x0, y0 = np.maximum(np.floor(u.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(u.max(0)).astype(int) + 1, R); Y, X = np.mgrid[y0:y1, x0:x1]; qx, qy = X + .5 - u[0, 0], Y + .5 - u[0, 1]; w1 = (qx * (u[2, 1] - u[0, 1]) - qy * (u[2, 0] - u[0, 0])) / D; w2 = (qy * (u[1, 0] - u[0, 0]) - qx * (u[1, 1] - u[0, 1])) / D; w0 = 1 - w1 - w2; m = (w0 > -1e-4) & (w1 > -1e-4) & (w2 > -1e-4) & ok[y0:y1, x0:x1]
            if not m.any(): continue
            Pu = (e1 * (u[2, 1] - u[0, 1]) - e2 * (u[1, 1] - u[0, 1])) / D; Pv = -(e2 * (u[1, 0] - u[0, 0]) - e1 * (u[2, 0] - u[0, 0])) / D; s = np.sign(np.cross(Pu, Pv) @ g) or 1.  # a step along u and along v (v runs upwards)
            W = np.stack([w0[m], w1[m], w2[m]], 1); Nn = nrm(W @ N); yy, xx = Y[m], X[m]; c = obj[yy, xx]
            for pn, d0 in planes:
                far = reach * SS * (ar / abs(D)) ** .5; dv = v @ pn - d0
                if np.abs(dv).min() > far and np.sign(dv).min() == np.sign(dv).max(): continue
                k = (1 - sstep(0, far, np.abs(W @ dv))) * sstep(.35, .15, np.abs(Nn @ pn)); c = nrm(c - (k * (c @ pn))[:, None] * pn); n += int((k > 0).sum())
            obj[yy, xx] = c; T, S = s * np.cross(Pv, Nn), s * np.cross(Nn, Pu); k = np.maximum((T * T).sum(1), (S * S).sum(1)) ** -.5; T, S = T * k[:, None], S * k[:, None]; z = (c * Nn).sum(1); a, o, e, f, h = (T * T).sum(1), (T * S).sum(1), (S * S).sum(1), (c * T).sum(1), (c * S).sum(1); d = np.maximum(a * e - o * o, 1e-9); new[yy, xx] = nrm(np.stack([(f * e - h * o) / d, (h * a - f * o) / d, np.maximum(z, .05)], 1)); hit[yy, xx] = True
    b['nrm'], b['obj'], b['m_nrm'] = new * .5 + .5, obj, hit; return n
def webps(d, limit=700e3):  # the three textures together stay below the limit: the quality goes down in small steps, in the surface map first, where it shows least
    from PIL import Image; f = lambda t: d + 'kt_%s.webp' % t; old = {}
    for k in range(60):
        q = dict(m=84 - (k + 2) // 3, n=88 - (k + 1) // 3, a=84 - k // 3)
        for t in 'anm':
            if old.get(t) != q[t]: Image.open(d + 'kt_%s.png' % t).save(f(t), quality=q[t], method=6, use_sharp_yuv=True)
        old = q
        if sum(os.path.getsize(f(t)) for t in 'anm') <= limit: return q
def stage_finish(D, only):
    from PIL import Image; q = pickle.load(open(D + '/lo.pkl', 'rb')); lo, px = q['lo'], q['px']; ps = parts_of(only); b = dict(np.load(D + '/bake.npz')); R = px * SS; os.makedirs(D + '/out', exist_ok=True); pos, who = raster(lo, R); w1 = raster(lo, px)[1]; g = B.dilate(b['ao'][..., 0].astype(np.float32), b['m_ao'] & (w1 > 0)); b['ao'] = np.clip(tint.finer(g, B.dilate(w1, w1 > 0), B.dilate(who, who > 0), SS), 0, 1)[..., None]; b['m_ao'] = np.ones((R, R), bool)
    miss = [(L['id'] + '.' + L['name'], round(float((~b['m_nrm'][who == i + 1]).mean()), 3)) for i, L in enumerate(lo) if not L['dark']]; say('texels the bake missed: %.4f of all; worst' % float((~b['m_nrm'][who > 0]).mean()), sorted([x for x in miss if x[1] > .01], key=lambda x: -x[1])[:12])
    fold = [(L['id'] + '.' + L['name'], round(float(uv_area(L).sum() * R * R / max((who == i + 1).sum(), 1)), 2)) for i, L in enumerate(lo) if not L['dark']]; say('charts that overlap themselves', [x for x in fold if x[1] > 1.06])
    say('texels eased towards a mirror plane', frames(lo, ps, b, R))
    a, n, m = tint.compose(b, who, pos, [p for _, p in ps], SS)
    for x, t in ((a, 'a'), (n, 'n'), (m, 'm')): Image.fromarray(x).save(D + '/out/kt_%s.png' % t)
    say('webp quality', webps(D + '/out/'))
    out = assemble(lo, ps)
    lods(out); n = save(D + '/out/kit.bin', out); pickle.dump(out, open(D + '/game.pkl', 'wb')); sm = [half(g) if g['name'][0] == 'h' and not kit.ITEMS[g['name']]['info'].get('whole') else dict(g) for g in out]; lods(sm); say('the same with helmets as right halves (kit_half.bin): %d bytes' % save(D + '/out/kit_half.bin', sm)); sz = {t: os.path.getsize(D + '/out/kt_%s.webp' % t) for t in 'anm'}; say('mesh file %d bytes, %d vertices, %d triangles; webp' % (n, sum(len(g['v']) for g in out), sum(len(g['tri']) for g in out)), sz, 'sum', sum(sz.values()))
def away(P, V, T):  # distance of the points P from the surface (V, T)
    a, b, c = (V[T[:, k]][None] for k in range(3)); d = np.full(len(P), np.inf); n = np.cross(b - a, c - a); nn = np.maximum((n * n).sum(-1), 1e-18)
    for s in range(0, len(P), 256):
        p = P[s:s + 256, None]; h = ((p - a) * n).sum(-1) / nn; q = p - h[..., None] * n; inside = np.broadcast_to(nn > 1e-15, h.shape).copy(); best = np.full(h.shape, np.inf)
        for u, v in ((a, b), (b, c), (c, a)):
            e = v - u; inside &= (np.cross(e, q - u) * n).sum(-1) >= 0; t = np.clip(((p - u) * e).sum(-1) / np.maximum((e * e).sum(-1), 1e-18), 0, 1); best = np.minimum(best, np.linalg.norm(p - u - t[..., None] * e, axis=-1))
        d[s:s + 256] = np.where(inside, np.abs(h) * np.sqrt(nn), best).min(1)
    return d
def lods(out, ratio=.34, errs=(.004, .006, .008, .012), tex=3.):  # a second, coarser index list on the same vertices for fighters that are small on the screen: the smallest error that gets down to about a third (the largest one only for helmets, and only if no tip is lost; the big shield is a flat board with a thin plate on it and needs a finer limit)
    import subprocess, json
    for g in out:
        n = len(g['tri']); errs_ = errs if g['name'][0] == 'h' else [e for e in errs if e < (.005 if g['name'] == 'shield' else .007)]; at = np.c_[g['n'] * .006, g['uv'] * tex]
        for err in errs_:
            job = dict(idx=g['tri'].ravel().tolist(), target=int(n * ratio), err=err, abs=True, open=True); r = json.loads(subprocess.run(['node', os.path.join(HERE, '..', 'simplify.mjs')], input=json.dumps(dict(pos=g['v'].ravel().round(6).tolist(), attr=at.ravel().round(5).tolist(), jobs=[job])), capture_output=True, text=True, check=True).stdout); g['lod'] = np.array(r[0], int).reshape(-1, 3); q = g['v'][g['lod']]; g['lod'] = g['lod'][np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-7]
            d = away(g['v'][np.unique(g['tri'])], g['v'], g['lod'])
            if err > .008 and d.max() > .025: g['lod'], d = last
            last = g['lod'], d
            if len(g['lod']) <= n * ratio * 1.12: break
        g['lodgap'] = float(np.percentile(d, 98)); say('coarse list %-11s %4d of %4d triangles, vertices leave the surface by %.1f mm (98 %%), %.1f mm at most' % (g['name'], len(g['lod']), n, g['lodgap'] * 1e3, d.max() * 1e3))
    return out
def half(g):  # the right half (x < 0) of a mesh that is its own mirror image
    x = g['v'][g['tri']][..., 0].mean(1); T = g['tri']; ar = np.linalg.norm(np.cross(g['v'][T[:, 1]] - g['v'][T[:, 0]], g['v'][T[:, 2]] - g['v'][T[:, 0]]), axis=1); assert abs(ar[x < 0].sum() - ar[x > 0].sum()) < .004 * ar.sum(), g['name']; t = T[x < 0]; k = np.unique(t); mp = np.zeros(len(g['v']), int); mp[k] = np.arange(len(k)); return dict(g, tri=mp[t], part=g['part'][x < 0], **{q: g[q][k] for q in ('v', 'n', 'uv', 'mask')})
def save(path, out):  # pack.write, then the masks of all meshes share one block: they are zeros next to a constant, and a reader only follows the offsets
    import json, struct; gs = []
    for g in out: o = np.lexsort(np.round(g['mask'] * 255).astype(int).T[[3, 1]] * [[1], [-1]]); mp = np.empty(len(o), int); mp[o] = np.arange(len(o)); gs.append(dict(g, tri=mp[g['tri']], lod=mp[g['lod']], **{q: g[q][o] for q in ('v', 'n', 'uv', 'mask')}))  # team colour, plain, glow
    K.write(path, gs, {}); b = open(path, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; H = json.loads(b[8:8 + n]); q = b[8 + n:]; M = [q[h['mk']:h['mk'] + 4 * h['vc']] for h in H['meshes']]; cnt = lambda c: max((sum(m[i:i + 4] == c for i in range(0, len(m), 4)) for m in M), default=0); T_, Z_, G_ = bytes((0, 255, 0, 0)), bytes(4), bytes((0, 0, 0, 255)); pool = bytearray(T_ * cnt(T_) + Z_ * cnt(Z_) + G_ * cnt(G_)); body = bytearray()
    def find(m):
        i = pool.find(m)
        while i % 4 and i > 0: i = pool.find(m, i + 1)
        if i < 0: i = len(pool); pool.extend(m)
        return i
    at = [find(m) for m in M]
    for h, m in zip(H['meshes'], at):
        for k, l in (('p', 6 * h['vc']), ('nr', 3 * h['vc']), ('uv', 4 * h['vc']), ('i', 2 * h['ic']), ('i1', 2 * h.get('ic1', 0))):
            if k in h: a = q[h[k]:h[k] + l]; h[k] = len(body); body += a + bytes(-l % 4)
    for h, m in zip(H['meshes'], at): h['mk'] = len(body) + m
    j = json.dumps(H, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(b'GMSH' + struct.pack('<I', len(j)) + j + bytes(body + pool)); return 8 + len(j) + len(body) + len(pool)
def weld(V, N, U, M, F):  # copies that touch in the mirror plane share their vertices when everything about them is equal
    k = np.c_[np.round(V / 2e-5), np.round(N * 90), np.round(U * 32768), M].astype(np.int64); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); return first[inv.ravel()][F]
# ---------------------------------------------------------------- checks: what the game would show from outside
def nearest(V, T, d, res):  # orthographic view along -d: depth and number of the nearest front side and of the nearest wrong side for every pixel
    r = nrm(np.cross((0, 1, 0), d)); u = np.cross(d, r); x, y, z = V @ r / res, V @ u / res, V @ d; x, y = x - np.floor(x.min()), y - np.floor(y.min()); W, H = int(x.max()) + 2, int(y.max()) + 2; Z, I = np.full((2, H, W), -1e9), np.full((2, H, W), -1); X, Y, C = x[T], y[T], z[T]; D = (X[:, 1] - X[:, 0]) * (Y[:, 2] - Y[:, 0]) - (Y[:, 1] - Y[:, 0]) * (X[:, 2] - X[:, 0])
    for i in np.where(np.abs(D) > 1e-9)[0]:
        ax, bx, cx = X[i]; ay, by, cy = Y[i]; j0, j1, i0, i1 = int(min(ay, by, cy)), int(max(ay, by, cy)) + 2, int(min(ax, bx, cx)), int(max(ax, bx, cx)) + 2; gy, gx = np.mgrid[j0:j1, i0:i1] + .5; w1 = ((gx - ax) * (cy - ay) - (gy - ay) * (cx - ax)) / D[i]; w2 = ((gy - ay) * (bx - ax) - (gx - ax) * (by - ay)) / D[i]; m = (w1 >= 0) & (w2 >= 0) & (w1 + w2 <= 1) & (gx < W) & (gy < H)
        if not m.any(): continue
        q = (C[i, 0] + w1 * (C[i, 1] - C[i, 0]) + w2 * (C[i, 2] - C[i, 0]))[m]; yi, xi = gy[m].astype(int), gx[m].astype(int); s = int(D[i] < 0); k = q > Z[s, yi, xi]; Z[s, yi[k], xi[k]] = q[k]; I[s, yi[k], xi[k]] = i
    return Z, I
def leaks(g, head=None, res=.0016, tol=.0006):  # share of the visible picture that is the wrong side of a face (and of which parts), share where the head comes through a closed helmet
    V, T = g['v'], np.asarray(g['tri']); n = len(T); hs = bad = tot = 0; by = {}
    if head is not None: V, T = np.concatenate([V, head[0]]), np.concatenate([T, head[1] + len(V)])
    cy = V[T][:, :, 1].mean(1)
    for a, e in [(a, e) for e in ((-8, 20, 50) if head is not None else (-35, 5, 45)) for a in range(0, 360, 45)]:
        a_, e_ = np.radians(a), np.radians(e); Z, I = nearest(V, T, np.array([np.sin(a_) * np.cos(e_), np.sin(e_), np.cos(a_) * np.cos(e_)]), res); w = (Z[1] > Z[0] + tol) & (I[1] < n) & (I[1] >= 0); f = ~w & (I[0] >= 0); tot += int(((I[0] < n) & f).sum() + w.sum()); bad += int(w.sum())
        for k, c in zip(*np.unique(g['part'][I[1][w]], return_counts=True)): q = by.setdefault(str(k), [0, 0, None]); q[0] += int(c); q[1:] = [int(c), (a, e)] if c > q[1] else q[1:]
        if head is not None: j = I[0][f]; hs += int((cy[j[j >= n]] > 1.575).sum())
    return bad / max(tot, 1), hs / max(tot, 1), {k: '%.4f at %s' % (q[0] / max(tot, 1), q[2]) for k, q in sorted(by.items(), key=lambda x: -x[1][0])[:3]}
def stage_check(D, only, stop=.0025):  # the game draws front faces only: nothing may show its wrong side, no head may come through a closed helmet
    q = pickle.load(open(D + '/lo.pkl', 'rb')); out = assemble(q['lo'], parts_of(only)); f = [x for x in (D + '/glad/game.pkl', os.path.dirname(D) + '/glad/game.pkl') if os.path.exists(x)]; head = None; bad = []
    if f: M = {m['name']: m for m in pickle.load(open(f[0], 'rb'))['out']}; v, t = M['skin']['v'], M['skin']['tri']; t = t[(v[t][:, :, 1] > 1.44).all(1)]; head = np.concatenate([v, v * [-1, 1, 1]]), np.concatenate([t, t[:, ::-1] + len(v)])
    for g in out:
        h = g['name'].startswith('h_'); b, s, w = leaks(g, head if h else None); s = s if h and not g['info'].get('open') else 0; say('%-12s wrong side visible %.4f %s%s' % (g['name'], b, w, '  head shows %.4f' % s if s else '')); bad += [g['name']] if b > stop or s > stop else []
    assert not bad, 'open or flipped faces: ' + ', '.join(bad)
if __name__ == '__main__':
    D = sys.argv[1].rstrip('/'); st = [a for a in sys.argv[2:] if '=' not in a] or ['all']; opt = dict(a.split('=') for a in sys.argv[2:] if '=' in a); only = [x for x in opt.get('only', '').split(',') if x]; os.makedirs(D, exist_ok=True); st = ['mesh', 'bake', 'finish', 'check'] if 'all' in st else st
    if 'mesh' in st: stage_mesh(D, only, int(opt.get('px', 1024)))
    if 'bake' in st: stage_bake(D, only)
    if 'finish' in st: stage_finish(D, only)
    if 'check' in st: stage_check(D, only)
    say('done')
