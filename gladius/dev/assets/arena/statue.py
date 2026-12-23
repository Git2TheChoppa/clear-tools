# Sculpture for the arena: a victorious gladiator, a togate orator, a winged Victoria, and the seated emperor (body and right arm separate).
#   python statue.py <out.bin> [preview.png]
# Figures are posed and draped, fused with a voxel remesh, decimated, and get baked ambient occlusion per vertex.
# File: u16 count, then per part u16 nVert, u16 nTri; then per part  i16 xyz (mm) * nVert | i8 normal xyz, u8 ao * nVert | u8 class * nVert (padded to 2) | u16 index * 3 nTri
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # before mathutils can be found
import figure as G, people as Q
A = lambda **k: {n.replace('_', '.'): v for n, v in k.items()}
def full(a): d = dict(a); [d.update({n.replace('01.', '02.'): a[n]}) for n in a if n.endswith(('01.L', '01.R'))]; return d
def along(a): a = np.asarray(a, float); a /= np.linalg.norm(a); b = np.cross([0, 1, 0], a); b = b / np.linalg.norm(b) if np.linalg.norm(b) > 1e-3 else np.array([1., 0, 0]); return np.stack([b, np.cross(a, b), a], 1)
def box(c, R, s, k=0): v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * s / 2; return (v @ np.asarray(R).T + c, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], k)
def fist(F, side):  # curls the fingers of one hand, thumb left standing
    t = {}; s = 1 if side == 'L' else -1
    for f in range(2, 6):
        for j in (1, 2, 3):
            n = 'finger%d-%d.%s' % (f, j, side); d = F.tail[F.ix[n]] - F.head[F.ix[n]]; palm = np.cross(F.head[F.ix['finger5-1.' + side]] - F.head[F.ix['finger2-1.' + side]], d); ax = np.cross(d, palm); t[n] = G.axis_angle(ax, s * (1.25 if j > 1 else 1.1))
    return t
def ground(F): F.lift = 0; F.lift = -min(F.at(n, True)[1] for n in ('foot.L', 'foot.R')) + .02
def cloth(F, body, outfit, r, folds=1.0):
    ov, of, _, _ = F.mesh(outfit); an = np.arctan2(ov[:, 0] - ov[:, 0].mean(), ov[:, 2] - ov[:, 2].mean()); wy = F.at('spine04')[1]; dn = np.clip((wy - ov[:, 1]) / .7, 0, 1); ra = np.stack([ov[:, 0] - F.at('spine04')[0], 0 * an, ov[:, 2] - F.at('spine04')[2]], 1); ra /= np.linalg.norm(ra, axis=1, keepdims=True) + 1e-6
    return ov + ra * (folds * (np.sin(an * 9 + r) * .02 + np.sin(an * 17 + 2 * r) * .012) * (.2 + dn) + .008)[:, None], of
def torso(F, body, ov, of, outfit, lim=.5):
    bv, bf, _, _ = F.mesh(body); w = G.pw(body); arm = [F.ix[n] for n in F.ix if n.split('.')[0].startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))]; na = w[:, arm].sum(1) < lim; ow = G.pw(outfit)[:, arm].sum(1) < .45; return np.concatenate([bv, ov]), [q for q in bf if na[q].all()] + [q + len(bv) for q in of if ow[q].all()]
def helmet(F, k=2):
    hd, tp = F.at('head'), F.at('head', True); up = (tp - hd) / np.linalg.norm(tp - hd); R = F.R[F.ix['head']]; c = hd + up * .085 + R @ np.array([0, 0, .015]); th = np.linspace(0, math.pi, 16); ph = np.linspace(0, 2 * math.pi, 28, endpoint=False); v = np.array([c + R @ np.array([.125 * math.sin(t) * math.sin(p), .165 * math.cos(t), .145 * math.sin(t) * math.cos(p)]) for t in th for p in ph]); out = [(v, Q.grid_faces(16, 28, np.ones((16, 28), bool)), k)]
    pv, pf = Q.lathe(c + up * .015, up, [(.13, .03), (.215, -.02), (.21, -.04), (.13, .0)]); out.append((pv, pf, k)); a = np.linspace(-1.95, 1.0, 18); cr = np.array([c + R @ np.array([s * .016, .165 * math.cos(b) * q, .15 * math.sin(b) * q]) for q in (.95, 1.55) for b in a for s in (-1, 1)]); f = []; n = 36
    for i in range(17): p, q = i * 2, (i + 1) * 2; f += [(p, p + n, q + n, q), (p + 1, q + 1, q + n + 1, p + n + 1), (p + n, p + n + 1, q + n + 1, q + n), (p, q, q + 1, p + 1)]
    f += [(0, 1, n + 1, n), (34, n + 34, n + 35, 35)]; out.append((cr, f, k)); return out
def victor():
    F = G.Figure(G.macro('male', 'young', 'caucasian', 'maxmuscle', 'averageweight'), 'body_male_generic', 1.0); t = fist(F, 'R'); t.update(fist(F, 'L')); t.update({'spine05': G.axis_angle((0, 0, 1), .05), 'neck02': G.axis_angle((0, 1, 0), -.35)})
    F.pose(full(A(upperleg01_L=(.16, -1, .12), lowerleg01_L=(.06, -1, -.1), upperleg01_R=(-.13, -1, -.06), lowerleg01_R=(-.03, -1, -.05), upperarm01_L=(.42, -1, .12), lowerarm01_L=(.05, -.75, .7), upperarm01_R=(-.55, 1, .12), lowerarm01_R=(-.02, 1, .1))), t); ground(F); bv, bf, _, _ = F.mesh('body_male_generic'); o = [(bv, bf, 0)] + helmet(F, 0)
    w = G.pw('body_male_generic'); leg = [F.ix[n] for n in F.ix if n.startswith(('upperleg01', 'upperleg02', 'pelvis', 'root', 'spine05'))]; k = w[:, leg].sum(1); n = bv - [bv[:, 0].mean(), 0, bv[:, 2].mean()]; n[:, 1] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-6; an = np.arctan2(n[:, 0], n[:, 2]); o.append((bv + n * (.035 + .012 * np.sin(an * 13))[:, None], [q for q in bf if (k[q] > .5).all() and bv[q][:, 1].mean() > .58], 0))
    h = F.at('finger3-1.R'); d = np.array([-.06, 1, .12]); d /= np.linalg.norm(d); R = along(d); o += [box(h + d * .36, R, np.array([.03, .075, .66])), box(h + d * .05, R, np.array([.06, .2, .045])), box(h - d * .1, R, np.array([.06, .06, .06]))]
    c = F.at('wrist.L') + np.array([.1, -.12, .1]); a = np.linspace(-.95, .95, 10); y = np.linspace(-.56, .56, 5); v = np.array([c + np.array([.12 + .22 * math.cos(q) - .14, yy, .36 * math.sin(q)]) + np.array([e, 0, 0]) for e in (0, -.05) for yy in y for q in a]); g = [(i * 10 + j, i * 10 + j + 1, (i + 1) * 10 + j + 1, (i + 1) * 10 + j) for i in range(4) for j in range(9)]; f = [tuple(reversed(q)) for q in g] + [tuple(x + 50 for x in q) for q in g]
    for i in range(4): f += [(i * 10, (i + 1) * 10, (i + 1) * 10 + 50, i * 10 + 50), (i * 10 + 9, i * 10 + 59, (i + 1) * 10 + 59, (i + 1) * 10 + 9)]
    for j in range(9): f += [(j, j + 50, j + 51, j + 1), (40 + j, 41 + j, 91 + j, 90 + j)]
    o.append((v, f, 0)); pv, pf = Q.wrap(F, 'cloak', (bv, bf), False, np.random.default_rng(4)); o.append((pv, pf, 0)); return o, F
def orator():
    F = G.Figure(G.macro('male', 'old', 'caucasian', 'averagemuscle', 'averageweight'), 'body_male_generic', 1.0); t = fist(F, 'L'); t.update({'neck02': G.axis_angle((0, 1, 0), -.25)}); F.pose(full(A(upperleg01_L=(.1, -1, .02), lowerleg01_L=(.04, -1, -.05), upperleg01_R=(-.12, -1, .16), lowerleg01_R=(-.05, -1, -.12), upperarm01_L=(.32, -1, .2), lowerarm01_L=(-.12, -.05, 1), upperarm01_R=(-.8, .12, .55), lowerarm01_R=(-.25, .55, .9))), t); ground(F)
    bv, bf, _, _ = F.mesh('body_male_generic'); ov, of = cloth(F, 'body_male_generic', Q.TU, 1.0, .8); vv, ff = torso(F, 'body_male_generic', ov, of, Q.TU); pv, pf = Q.wrap(F, 'toga', (vv, ff), False, np.random.default_rng(9)); hv, hf, _, _ = F.mesh('hair_short04'); h = F.at('finger3-1.L'); return [(bv, bf, 0), (ov, of, 0), (pv, pf, 0), (hv, hf, 0), box(h + np.array([0, .02, .0]), along((0, .5, .5)), np.array([.07, .07, .42]))], F
def victoria():
    F = G.Figure(G.macro('female', 'young'), 'body_female_generic', 1.0); t = fist(F, 'R'); t.update({'neck02': G.axis_angle((0, 1, 0), -.2)}); F.pose(full(A(upperleg01_L=(.08, -1, .3), lowerleg01_L=(.03, -1, -.35), upperleg01_R=(-.08, -1, -.12), lowerleg01_R=(-.02, -1, -.2), upperarm01_L=(.55, -.75, .1), lowerarm01_L=(.25, -.6, .7), upperarm01_R=(-.5, .95, .25), lowerarm01_R=(-.05, 1, .4))), t); ground(F); F.lift += .06
    bv, bf, _, _ = F.mesh('body_female_generic'); ov, of = cloth(F, 'body_female_generic', Q.RO, 2.0, 1.5); w = G.pw(Q.RO); arm = [F.ix[n] for n in F.ix if n.split('.')[0].startswith(('lowerarm', 'wrist', 'finger', 'metacarpal'))]; slv = w[:, arm].sum(1); of = [q for q in of if slv[q].max() < .35]; back = np.clip((1.0 - ov[:, 1]) / .9, 0, 1) ** 1.3; ov = ov + np.stack([0 * back, 0 * back, -back * .26], 1); hv, hf, _, _ = F.mesh('hair_rehmanpolanski_hair_bun_brown'); o = [(bv, bf, 0), (ov, of, 0), (hv, hf, 0)]
    h = F.at('finger3-1.R') + np.array([0, .17, .02]); a = np.linspace(0, 2 * math.pi, 22, endpoint=False); b = np.linspace(0, 2 * math.pi, 7, endpoint=False); wr = np.array([h + np.array([(.17 + .036 * math.cos(q) * (1 + .25 * math.sin(p * 11))) * math.sin(p), (.17 + .036 * math.cos(q) * (1 + .25 * math.sin(p * 11))) * math.cos(p), .036 * math.sin(q)]) for p in a for q in b]); o.append((wr, Q.grid_faces(22, 7, np.ones((22, 7), bool)) + [(21 * 7 + j, 21 * 7 + (j + 1) % 7, (j + 1) % 7, j) for j in range(7)], 0))
    ch = F.at('spine01')
    for s in (-1, 1):  # wings: two rows of long feathers fanned from the shoulder blade
        for row, (n, L0, L1, off) in enumerate(((9, .62, 1.15, 0), (8, .34, .6, .03))):
            for i in range(n):
                t = i / (n - 1); a = 1.0 - t * 2.15; root = ch + np.array([s * (.09 + .5 * t ** .8 * (1 - .35 * t)), .06 + .42 * math.sin(t * 2.2) * (1 - .3 * t), -.12 - .05 * t + off]); L = L0 + (L1 - L0) * math.sin(.35 + t * 2.0); d = np.array([s * math.cos(-a) * .55, -abs(math.sin(a * .5 + 1.25)) * 1.0 + .25 * (1 - t) * 0, -.12]); d /= np.linalg.norm(d); d = np.array([s * (.12 + .75 * t), -1 + .55 * t, -.1]); d /= np.linalg.norm(d); w_ = np.cross(d, [0, 0, 1.]); w_ /= np.linalg.norm(w_); m = 8; wd = .075 - .01 * row; pr = [math.sin(min(1, .18 + q * 1.1) * math.pi / 2) * (1 if q < .75 else math.sqrt(max(0, 1 - ((q - .75) / .25) ** 2)) * .98 + .02) for q in np.linspace(0, 1, m)]
                v = np.array([root + d * L * q + w_ * wd * p * e + np.array([0, 0, z - .02 * abs(e) - .1 * q * q]) for z in (0, -.024) for q, p in zip(np.linspace(0, 1, m), pr) for e in (-1, 0, 1)]); f = []; N = m * 3
                for j in range(m - 1):
                    for e in range(2): p = j * 3 + e; f += [(p, p + 1, p + 4, p + 3), (p + N, p + 3 + N, p + 4 + N, p + 1 + N)]
                    f += [(j * 3, j * 3 + 3, j * 3 + 3 + N, j * 3 + N), (j * 3 + 2, j * 3 + 2 + N, j * 3 + 5 + N, j * 3 + 5)]
                f += [(0, N, N + 1, 1), (1, N + 1, N + 2, 2), (N - 3, N - 2, 2 * N - 2, 2 * N - 3), (N - 2, N - 1, 2 * N - 1, 2 * N - 2)]; o.append((v, f, 0))
    return o, F
def emperor():  # classes: 0 toga, 1 skin, 2 tunic, 3 gold
    F = G.Figure(G.macro('male', 'old', 'caucasian', 'averagemuscle', 'maxweight'), 'body_male_generic', 1.0); t = fist(F, 'R'); t.update(fist(F, 'L')); F.pose(full(A(upperleg01_L=(.26, -.1, 1), lowerleg01_L=(.06, -1, .02), foot_L=(.12, -.3, 1), upperleg01_R=(-.26, -.1, 1), lowerleg01_R=(-.06, -1, -.05), foot_R=(-.12, -.3, 1), upperarm01_L=(.42, -.9, .3), lowerarm01_L=(-.05, -.2, 1), upperarm01_R=(0, -1, 0), lowerarm01_R=(0, -1, 0), wrist_R=(0, -1, 0))), t); ground(F)
    bv, bf, _, _ = F.mesh('body_male_generic'); ov, of = cloth(F, 'body_male_generic', Q.TU, 1.0, .5); vv, ff = torso(F, 'body_male_generic', ov, of, Q.TU); pv, pf = Q.wrap(F, 'toga', (vv, ff), True, np.random.default_rng(12)); hv, hf, _, _ = F.mesh('hair_short04'); w = G.pw('body_male_generic'); an = [F.ix[n] for n in F.ix if n.endswith('.R') and n.split('.')[0].startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))]; aw = w[:, an].sum(1); wt = G.pw(Q.TU)[:, an].sum(1)
    hd = F.at('head'); tp = F.at('head', True); up = (tp - hd) / np.linalg.norm(tp - hd); cr, cf = Q.lathe(hd + up * .16, up, [(.105, -.012), (.122, 0), (.105, .02), (.09, .004)]); body = [(bv, [q for q in bf if aw[q].max() < .6], 1), (ov, [q for q in of if wt[q].max() < .6], 2), (pv, pf, 0), (hv, hf, 4), (cr, cf, 3)]
    p = F.at('upperarm01.R'); sl = [q for q in of if wt[q].min() > .3]; arm = [(bv - p, [q for q in bf if aw[q].min() > .3], 1), (ov - p, sl, 2)]; return body, arm, F, p
def detail(co, no, hp, hn):  # the few vertices that are left take their normals from the full sculpture, so the folds survive in the shading
    from scipy.spatial import cKDTree
    d, ii = cKDTree(hp).query(co, k=10); w = np.exp(-(d / .012) ** 2) * (np.einsum('ij,ikj->ik', no, hn[ii]) > .25); n = np.einsum('ik,ikj->ij', w, hn[ii]) + no * .05; return n / np.linalg.norm(n, axis=1, keepdims=True)
def bake(parts, target, voxel=.011, smooth=2, fuse=True):
    import bpy, bmesh
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 48; s.world = bpy.data.worlds.new('w'); s.world.light_settings.distance = .8; obs = []; src = []
    for v, f, k in parts:
        me = bpy.data.meshes.new('m'); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], [list(map(int, q)) for q in f]); me.update(); ob = bpy.data.objects.new('m', me); s.collection.objects.link(ob); obs.append(ob); bpy.context.view_layer.objects.active = ob
        for o in s.objects: o.select_set(o is ob)
        so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .02; so.offset = 0; bpy.ops.object.modifier_apply(modifier='t'); used = np.unique(np.concatenate([np.asarray(q) for q in f])); src.append((v[used], k))
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active; m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
    bm = bmesh.new(); bm.from_mesh(ob.data); seen = set(); isl = []   # drop the hollow inner shells the remesh leaves behind
    for v0 in bm.verts:
        if v0 in seen: continue
        st = [v0]; seen.add(v0); I = []
        while st:
            x = st.pop(); I.append(x)
            for e in x.link_edges: y = e.other_vert(x); (y not in seen) and (seen.add(y), st.append(y))
        isl.append(I)
    big = max(len(i) for i in isl); kill = []
    for I in isl:
        vol = sum(f.verts[0].co.dot(f.verts[1].co.cross(f.verts[2].co)) + (f.verts[0].co.dot(f.verts[2].co.cross(f.verts[3].co)) if len(f.verts) > 3 else 0) for f in {f for v in I for f in v.link_faces})
        if vol < 0 or len(I) < big * .004: kill += I
    bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(ob.data); bm.free(); sm = ob.modifiers.new('s', 'CORRECTIVE_SMOOTH' if False else 'SMOOTH'); sm.factor = .5; sm.iterations = smooth; bpy.ops.object.modifier_apply(modifier='s'); n = sum(len(p.vertices) - 2 for p in ob.data.polygons); hp = np.array([v.co[:] for v in ob.data.vertices]); hn = np.array([v.normal[:] for v in ob.data.vertices]); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = target / n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    me = ob.data; me.shade_smooth(); ca = me.color_attributes.new('ao', 'BYTE_COLOR', 'POINT'); me.color_attributes.active_color = ca; mt = bpy.data.materials.new('w'); me.materials.clear(); me.materials.append(mt); g = bpy.data.meshes.new('g'); g.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); s.collection.objects.link(go) if fuse else None
    for o in s.objects: o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob; s.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO'); co = np.array([v.co[:] for v in me.vertices]); no = np.array([v.normal[:] for v in me.vertices]); ao = np.array([c.color[0] for c in me.color_attributes['ao'].data]); fa = np.array([p.vertices[:] for p in me.polygons]); no = detail(co, no, hp, hn); V = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); N = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1)
    from scipy.spatial import cKDTree
    al = np.concatenate([v for v, _ in src]); kl = np.concatenate([np.full(len(v), k) for v, k in src]); _, ii = cKDTree(al).query(V); return V, N, ao, kl[ii].astype(np.uint8), fa
def main(out, prev=None):
    v, F = victor(); o, _ = orator(); w, _ = victoria(); eb, ea, EF, piv = emperor(); parts = [bake(v, 1500), bake(o, 1300), bake(w, 1900), bake(eb, 1900), bake(ea, 380, .009, 1, False)]; blob = [np.array([len(parts)] + [x for p in parts for x in (len(p[0]), len(p[4]))], '<u2').tobytes()]; print('emperor arm pivot (m)', piv.round(3), [(len(p[0]), len(p[4])) for p in parts])
    for V, N, ao, k, f in parts:
        blob.append(np.clip((V * 1000).round(), -32767, 32767).astype('<i2').tobytes()); q = np.zeros((len(V), 4), np.uint8); q[:, :3] = (np.clip(N, -1, 1) * 127).round().astype(np.int8).view(np.uint8); q[:, 3] = (np.clip(ao, 0, 1) * 255).astype(np.uint8); blob.append(q.tobytes()); k = np.append(k, 0) if len(k) % 2 else k; blob.append(k.astype(np.uint8).tobytes()); blob.append(f.astype('<u2').tobytes())
    open(out, 'wb').write(b''.join(blob)); print('bytes', os.path.getsize(out))
    if prev:
        import preview as P, bpy
        P.reset(1500, 800, 24)
        for i, (V, N, ao, k, f) in enumerate(parts):
            me = bpy.data.meshes.new('m'); V = V + [(-2.4, 0, 0), (-.9, 0, 0), (.7, 0, 0), (2.3, 0, 0), (3.3, 1.3, 0)][i]; me.from_pydata(np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).tolist(), [], f.tolist()); me.shade_smooth(); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
        P.shot(prev, (.3, 1.15, 0), 10, 12, 4, 30)
if __name__ == '__main__': main(*sys.argv[1:])
