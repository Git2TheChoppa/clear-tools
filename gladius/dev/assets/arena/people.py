# Crowd impostors: 16 spectators x 8 frames, rendered in Cycles as data, not as colour.
#   python people.py cells <from> <to> <dir>     render cells (one .npy each)           python people.py atlas <dir> <out.webp> <alpha.webp>
# Channels of a cell: R cloth mask, G shade (baked soft light, gamma 2), B second mask, A coverage.
#   (R,B) = (1,0) tunic   (1,1) mantle, waved cloth   (0,1) skin   (0,0) hair, sandals, straw: the game tints each part per spectator.
import os, sys, math, json, zlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import figure as G, mh
CW, CH, MW, MH_ = 128, 192, 1.5, 2.25     # cell size in pixels and in metres (feet on the bottom edge)
COLS, ROWS, FR = 16, 8, 8
TU, RO, HA = 'outfit_wdg_mycenaean_tunic', 'outfit_mindfront_kimono', 'outfit_toigo_halter_dress_midi'
MB, FB = 'body_male_generic', 'body_female_generic'
P = [ # sex, age, race, muscle, weight, hair, outfit, wrap, extras, height scale
 ('male', 'young', 'caucasian', 'averagemuscle', 'averageweight', 'short02', TU, None, '', 1.0),
 ('male', 'young', 'caucasian', 'averagemuscle', 'averageweight', 'short01', TU, 'toga', '', 1.03),
 ('male', 'old', 'caucasian', 'minmuscle', 'averageweight', 'short04', TU, 'toga', 'beard', .99),
 ('female', 'young', 'caucasian', 'averagemuscle', 'averageweight', 'rehmanpolanski_hair_bun_brown', RO, None, '', .97),
 ('female', 'young', 'asian', 'averagemuscle', 'averageweight', 'braid01', RO, 'shawl', '', .96),
 ('female', 'old', 'caucasian', 'minmuscle', 'averageweight', 'bob02', RO, 'shawl', 'hood', .94),
 ('male', 'old', 'caucasian', 'averagemuscle', 'maxweight', 'short04', TU, 'toga', '', .99),
 ('male', 'young', 'african', 'maxmuscle', 'averageweight', 'short04', TU, None, 'beard', 1.04),
 ('female', 'young', 'african', 'averagemuscle', 'averageweight', 'afro01', RO, 'shawl', '', .98),
 ('male', 'young', 'asian', 'averagemuscle', 'averageweight', 'short02', TU, None, 'hat', 1.0),
 ('female', 'young', 'caucasian', 'averagemuscle', 'averageweight', 'long01', HA, None, '', .98),
 ('male', 'old', 'african', 'averagemuscle', 'averageweight', 'short04', TU, 'cloak', 'beard', 1.0),
 ('male', 'child', 'caucasian', 'averagemuscle', 'averageweight', 'short02', TU, None, '', 1.12),
 ('female', 'young', 'african', 'averagemuscle', 'maxweight', 'bob02', RO, None, 'hood', .97),
 ('female', 'young', 'caucasian', 'averagemuscle', 'averageweight', 'ponytail01', HA, 'shawl', '', .97),
 ('male', 'young', 'caucasian', 'maxmuscle', 'averageweight', 'short01', TU, 'cloak', 'beard', 1.05),
]
def mir(d): return (-d[0], d[1], d[2])
SEAT = {'upperleg01.L': (.24, -.1, 1), 'lowerleg01.L': (.06, -1, -.06), 'foot.L': (.12, -.3, 1)}
def arms(uL, lL, uR, lR): return {'upperarm01.L': uL, 'lowerarm01.L': lL, 'upperarm01.R': uR, 'lowerarm01.R': lR}
def pose(k, r):  # (aims, turns, lift, waved cloth side or None)
    J = lambda d, a=.09: tuple(np.array(d, float) + r.uniform(-a, a, 3)); hy, hp = r.uniform(-.3, .3), r.uniform(-.12, .1)
    legs = {}; turns = {}; cloth = None; lift = 0
    if k < 4:
        w = r.uniform(.8, 1.7)
        for n, d in SEAT.items(): d = (d[0] * w, d[1], d[2]); legs[n] = J(d, .04); legs[n.replace('.L', '.R')] = J(mir(d), .04)
        lean = r.uniform(-.02, .16); lift = None
        if k == 0: A = arms(J((.3, -1, .3)), J((-.25, -.45, 1)), J((-.3, -1, .3)), J((.25, -.45, 1)))
        elif k == 1:   # turned to a neighbour, one hand talking
            hy = .95; turns['spine03'] = G.axis_angle((0, 1, 0), .35); A = arms(J((.45, -.8, .35)), J((.55, .55, .8)), J((-.3, -1, .3)), J((.3, -.5, 1))); lean = .1
        elif k == 2: A = arms(J((.5, -.62, .62)), J((-.15, .55, 1)), J((-.5, -.62, .62)), J((.15, .55, 1))); lean = .06
        else: A = arms(J((.34, -.62, .75)), J((-.62, .62, .85)), J((-.34, -.62, .75)), J((.62, .62, .85))); lean = .04
        turns['spine05'] = G.axis_angle((1, 0, 0), lean)
    else:
        s = r.uniform(.05, .16); legs = {'upperleg01.L': J((s, -1, .04), .03), 'lowerleg01.L': J((s * .5, -1, -.08), .03), 'upperleg01.R': J((-s, -1, .04), .03), 'lowerleg01.R': J((-s * .5, -1, -.08), .03)}
        hp = r.uniform(-.28, -.1)
        if k == 4: A = arms(J((.55, 1, .12)), J((.1, 1, .12)), J((-.55, 1, .12)), J((-.1, 1, .12)))
        elif k == 5:
            A = arms(J((.95, .62, .15)), J((.42, 1, .2)), J((-.35, 1, .2)), J((-.05, 1, .1))); lift = .07; turns['spine04'] = G.axis_angle((0, 0, 1), -.1)
            legs = {'upperleg01.L': J((.2, -1, .3), .03), 'lowerleg01.L': J((.12, -1, -.5), .03), 'upperleg01.R': J((-.16, -1, .16), .03), 'lowerleg01.R': J((-.1, -1, -.4), .03)}
        elif k == 6: A = arms(J((.62, .8, .15), .05), J((.42, 1, .1), .05), J((-.4, -.75, .4)), J((-.2, .7, .7))); cloth = 1; turns['spine04'] = G.axis_angle((0, 0, 1), -.08)
        else: A = arms(J((.35, 1, .2), .05), J((-.42, .8, .1), .05), J((-.8, -.2, .4)), J((-.5, .8, .4))); cloth = -1; turns['spine04'] = G.axis_angle((0, 0, 1), .08)
    turns['neck02'] = G.axis_angle((0, 1, 0), hy * .6); turns['head'] = G.axis_angle((0, 1, 0), hy * .4) @ G.axis_angle((1, 0, 0), hp)
    aims = dict(A); aims.update(legs)
    for n in list(aims):  # the second bone of each limb follows the first
        if n.endswith('01.L') or n.endswith('01.R'): aims[n.replace('01.', '02.')] = aims[n]
    return aims, turns, lift, cloth

def bvh(v, f):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons([tuple(x) for x in v], [tuple(map(int, q)) for q in f])
def shell(tree, cen, dirs, rmax, off, smooth=1.2):  # wrap a grid of directions from centres (h, w, 3) around a mesh; returns points
    from scipy.ndimage import gaussian_filter
    H, W = dirs.shape[:2]; r = np.full((H, W), np.nan)
    for i in range(H):
        for j in range(W):
            o = cen[i, j] + dirs[i, j] * rmax; h = tree.ray_cast(tuple(o), tuple(-dirs[i, j]), rmax)
            if h[0] is not None: r[i, j] = rmax - h[3]
    for _ in range(60):  # fill misses from neighbours
        m = np.isnan(r)
        if not m.any(): break
        s = np.zeros_like(r); c = np.zeros_like(r)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = np.roll(r, (dy, dx), (0, 1)); ok = ~np.isnan(q); s[ok] += q[ok]; c += ok
        r = np.where(m & (c > 0), s / np.maximum(c, 1), r)
    r = np.nan_to_num(r, nan=.15); g = gaussian_filter(r, smooth, mode=('nearest', 'wrap')); r = np.maximum(r, g * .97) + off
    return r
def grid_faces(H, W, keep, wrap=True):
    f = []
    for i in range(H - 1):
        for j in range(W if wrap else W - 1):
            k = (j + 1) % W
            if keep[i, j] and keep[i + 1, j] and keep[i, k] and keep[i + 1, k]: f.append((i * W + j, i * W + k, (i + 1) * W + k, (i + 1) * W + j))
    return f

def wrap(F, kind, base, sit, r):  # toga: over the left shoulder, under the right arm; shawl: both shoulders, open in front; cloak: down the back
    v, f = base; tree = bvh(v, f); ch = F.at('spine02'); nk = F.at('neck01'); pel = F.at('root'); kn = (F.at('lowerleg01.L') + F.at('lowerleg01.R')) / 2
    ys = F.at('upperarm01.L')[1] + .02; yb = {'toga': .28, 'shawl': .78 if not sit else pel[1] - .02, 'cloak': .3}[kind] * (1 if sit is False else 1); yb = max(yb, .3 if not sit else kn[1] - .12)
    W, n0, n1 = 72, 34, 9; ph = np.linspace(0, 2 * np.pi, W, endpoint=False)   # phi = 0 is the figure's front, increasing to its left (+x)
    cx, cz = ch[0], (ch[2] + pel[2]) / 2; dirs = np.zeros((n0 + n1, W, 3)); cen = np.zeros_like(dirs); yy = np.zeros((n0 + n1, W))
    for i in range(n0 + n1):
        el = 0 if i < n0 else (i - n0 + 1) / n1 * 1.25; y = yb + (ys - yb) * min(1, i / (n0 - 1)); y -= .05 if i >= n0 else 0
        dirs[i] = np.stack([np.sin(ph) * math.cos(el), np.full(W, math.sin(el)), np.cos(ph) * math.cos(el)], 1); cen[i] = (cx, y, cz); yy[i] = y + (el * .16)
    rr = shell(tree, cen, dirs, .95, .022, 1.5)
    left = (np.sin(ph) + 1) / 2; Y = (yy - yb) / (ys - yb)
    s1, s2, s3 = r.uniform(0, 6.28, 3)
    if kind == 'toga':
        top = np.interp(left, [0, .3, .62, 1], [.42, .5, .95, 1.6]); keep = Y < top[None]; diag = Y * 9 - left[None] * 7.5; fold = .5 * np.sin(diag * 2.6 + s1) + .3 * np.sin(diag * 5.3 + s2) + .3 * np.sin(ph[None] * 6 + Y * 2 + s3) * (1 - Y); edge = np.exp(-((Y - top[None]) / .05) ** 2) * .035
    elif kind == 'shawl':
        d = np.abs(np.angle(np.exp(1j * ph))); op = np.interp(Y, [0, .5, 1, 1.3], [.95, .75, .35, .5]); keep = (d[None] > op); keep &= Y > .32 + .25 * (d[None] < 1.6); fold = .55 * np.sin(ph[None] * 9 + Y * 5 + s1) + .35 * np.sin(Y * 22 + np.cos(ph)[None] * 5 + s2); edge = np.exp(-((d[None] - op) / .12) ** 2) * .02
    else:
        d = np.abs(np.angle(np.exp(1j * ph))); keep = d[None] > np.interp(Y, [0, .8, 1, 1.3], [1.5, 1.35, .3, .5]); fold = .9 * np.sin(ph[None] * 10 + s1) * (1.1 - np.clip(Y, 0, 1)) + .2 * np.sin(Y * 14 + s2); edge = np.exp(-((Y - 1.02) / .06) ** 2) * .025; rr = rr + .1 * (1 - np.clip(Y, 0, 1)) ** 1.5
    rr = rr + .016 * fold + edge; pts = (cen + dirs * rr[..., None]).reshape(-1, 3); return pts, grid_faces(n0 + n1, W, keep)
def hood(F, base, r):  # a fold of cloth over the head, open at the face
    v, f = base; tree = bvh(v, f); hd = F.at('head'); tp = F.at('head', True); c = hd + (tp - hd) * .45; fw = F.R[F.ix['head']] @ np.array([0, 0, 1.]); up = np.array([0, 1., 0]); rt = np.cross(up, fw); rt /= np.linalg.norm(rt); up = np.cross(fw, rt)
    H, W = 20, 40; el = np.linspace(-.95, 1.45, H); ph = np.linspace(0, 2 * np.pi, W, endpoint=False); D = np.zeros((H, W, 3))
    for i in range(H): D[i] = (np.sin(ph) * math.cos(el[i]))[:, None] * rt + (np.cos(ph) * math.cos(el[i]))[:, None] * fw + math.sin(el[i]) * up
    rr = shell(tree, np.broadcast_to(c, D.shape), D, .45, .018, 1.3); rr += .1 * np.clip(-el, 0, 1)[:, None] ** 1.5; rr += .006 * np.sin(ph * 9 + 1)[None]
    keep = (D @ fw) < .55 + .1 * np.clip(el, 0, 1)[:, None]; return (c + D * rr[..., None]).reshape(-1, 3), grid_faces(H, W, keep)
def flagcloth(F, side, r):  # a cloth swung overhead from the left hand
    h = F.at('finger3-1.L'); n, m = 22, 13; L, Wd = r.uniform(.58, .7), r.uniform(.3, .38); u, w = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m)); s1 = r.uniform(0, 6.28); sx = -1 if side > 0 else 1
    x = h[0] + sx * (u * L * (1 - .1 * u)); y = h[1] - .02 + (w - .45) * Wd * (.3 + .7 * np.clip(u * 2.2, 0, 1)) + .07 * np.sin(u * 5.2 + s1) * u - .1 * u ** 2; z = h[2] + .1 * np.sin(u * 8 + w * 1.5 + s1) * (.25 + u); y = np.minimum(y, MH_ - .05)
    return np.stack([x, y, z], 2).reshape(-1, 3), grid_faces(m, n, np.ones((m, n), bool), False)
def lathe(c, up, prof, n=28):
    up = up / np.linalg.norm(up); a = np.cross(up, [0, 0, 1.]); a /= np.linalg.norm(a); b = np.cross(a, up); t = np.linspace(0, 2 * np.pi, n, endpoint=False); H = len(prof); pts = np.array([[c + up * y + (a * math.cos(q) + b * math.sin(q)) * rad for q in t] for rad, y in prof]); return pts.reshape(-1, 3), grid_faces(H, n, np.ones((H, n), bool))

def person(i, k):  # -> list of parts for person i in frame k
    sex, age, race, mus, wt, hair, outfit, wr, ex, hs = P[i]; r = np.random.default_rng(1000 + i * 37 + k * 5); body = MB if sex == 'male' else FB
    F = G.Figure(G.macro(sex, age, race, mus, wt), body, hs); aims, turns, lift, cloth = pose(k, np.random.default_rng(77 + i * 131 + k)); F.pose(aims, turns)
    sit = lift is None
    if sit: F.lift = 0; F.lift = -min(F.at('foot.L', True)[1], F.at('foot.R', True)[1]) + .02     # feet on the tread
    else: F.lift = lift - min(F.at('foot.L', True)[1], F.at('foot.R', True)[1]) + .03
    out = []; bv, bf, bu, buv = F.mesh(body); keepf, keepu = G.drop_hidden(bf, bu, outfit, body); out.append(dict(v=bv, f=keepf, uv=buv, uvl=keepu, kind='skin'))
    ov, of, _, _ = F.mesh(outfit); 
    if outfit == TU or outfit == HA:   # loose folds pressed into the plain garments, and a girdle
        me = ov.copy(); an = np.arctan2(ov[:, 0] - ov[:, 0].mean(), ov[:, 2] - ov[:, 2].mean()); wy = F.at('spine04')[1]; dn = np.clip((wy - ov[:, 1]) / .5, 0, 1); ra = np.stack([ov[:, 0] - F.at('spine04')[0], 0 * an, ov[:, 2] - F.at('spine04')[2]], 1); ra /= np.linalg.norm(ra, axis=1, keepdims=True) + 1e-6; me += ra * ((np.sin(an * 11 + i) * .014 + np.sin(an * 19 + 2 * i) * .008) * (.25 + dn))[:, None]; ov = me
    out.append(dict(v=ov, f=of, kind='tunic', solid=True, rest=F.out(mh.fit(outfit, F.b)), stripe=(i * 7 + 3) % 5 < 3 and outfit == TU, hem=(i * 5 + 1) % 4 < 2))
    # torso without arms: what the wraps are fitted to
    w = G.pw(body); arm = [F.ix[n] for n in F.ix if n.split('.')[0].startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))]; hdb = [F.ix[n] for n in F.ix if F.bones[F.ix[n]]['name'] in ('head', 'jaw', 'neck03') or 'special' in n or 'levator' in n or 'oris' in n]
    noarm = w[:, arm].sum(1) < (.75 if wr != 'toga' else .5); tf = [q for q in bf if noarm[q].all()]
    if wr: vv = np.concatenate([bv, ov]); ow = G.pw(outfit)[:, arm].sum(1) < .45; ff = tf + [q + len(bv) for q in of if ow[q].all()]; pv, pf = wrap(F, wr, (vv, ff), sit, r); out.append(dict(v=pv, f=pf, kind='mantle', solid=True))
    hv, hf, hu, huv = F.mesh('hair_' + hair)
    if 'hood' in ex: headf = [q for q in bf if w[q][:, hdb].sum(1).min() > .3]; pv, pf = hood(F, (np.concatenate([bv, hv]), headf), r); out.append(dict(v=pv, f=pf, kind='mantle', solid=True))
    else: out.append(dict(v=hv, f=hf, uv=huv, uvl=hu, kind='hair', tex='hair_' + hair + '.png'))
    if 'hat' in ex: hd, tp = F.at('head'), F.at('head', True); up = tp - hd; c = hd + up * .72; pv, pf = lathe(c, up, [(.27, -.035), (.24, -.01), (.115, .012), (.1, .05), (.07, .075), (.001, .085)]); out.append(dict(v=pv, f=pf, kind='hair', solid=True, straw=True))
    if cloth: pv, pf = flagcloth(F, cloth, r); out.append(dict(v=pv, f=pf, kind='mantle', solid=True))
    skin = 'skin_%s_%s_%s.jpg' % ('young' if age != 'old' else 'old', race, sex)
    if not os.path.exists(os.path.join(mh.ROOT, 'textures', skin)): skin = 'skin_young_%s_%s.jpg' % (race, sex)
    out[0]['tex'] = skin; out[0]['beard'] = 'beard' in ex; out[0]['fig'] = F; return out

# ---- rendering
_tex = {}
KIND = {'tunic': (1, 0, 0), 'mantle': (1, 0, 1), 'skin': (0, 0, 1), 'hair': (0, 0, 0)}
def setup(samples):
    import bpy
    from mathutils import Vector
    _tex.clear(); bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', '2'))
    s.render.resolution_x, s.render.resolution_y = CW * 2, CH * 2; s.render.film_transparent = True; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGBA'; s.cycles.max_bounces = 4; s.cycles.transparent_max_bounces = 12
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1; mr.inputs[3].default_value = .12; mr.inputs[4].default_value = .6
    nt.links.new(tc.outputs['Generated'], sx.inputs[0]); nt.links.new(sx.outputs[2], mr.inputs[0]); nt.links.new(mr.outputs[0], bg.inputs[1])
    l = bpy.data.lights.new('k', 'SUN'); l.energy = 2.1; l.angle = .3; o = bpy.data.objects.new('k', l); d = Vector((.62, .75, -.95)); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)     # key from the upper left front of the picture
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = MH_; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; e = math.radians(-6); o.location = (0, -10 * math.cos(e), MH_ / 2 + 10 * math.sin(e)); o.rotation_euler = (math.pi / 2 - e, 0, 0); return s
def tex(n):
    import bpy
    if n not in _tex: _tex[n] = bpy.data.images.load(os.path.join(mh.ROOT, 'textures', n)); _tex[n].colorspace_settings.name = 'Non-Color'
    return _tex[n]
def material(p, mask):
    import bpy
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); img = None
    if p.get('tex'): img = nt.nodes.new('ShaderNodeTexImage'); img.image = tex(p['tex'])
    if mask:
        s = nt.nodes.new('ShaderNodeEmission'); s.inputs[0].default_value = (*KIND[p['kind']], 1)
        if p['kind'] == 'skin': at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'K'; nt.links.new(at.outputs[0], s.inputs[0])
        if p['kind'] == 'tunic' and (p['stripe'] or p['hem']):  # two woven stripes down the front, a band at the hem: the second cloth colour
            at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'R'; sx = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(at.outputs['Vector'], sx.inputs[0]); y0 = float(p['rest'][:, 1].min())
            def mth(op, a, b=None, c=None):
                n = nt.nodes.new('ShaderNodeMath'); n.operation = op
                for q, x in enumerate((a, b, c)):
                    if x is None: continue
                    if isinstance(x, float): n.inputs[q].default_value = x
                    else: nt.links.new(x, n.inputs[q])
                return n.outputs[0]
            st = mth('COMPARE', mth('ABSOLUTE', sx.outputs[0]), .088, .019) if p['stripe'] else None; he = mth('COMPARE', sx.outputs[1], y0 + .055, .028) if p['hem'] else None
            f = mth('MAXIMUM', st, he) if st and he else (st or he); cc = nt.nodes.new('ShaderNodeCombineColor'); cc.inputs[0].default_value = 1; nt.links.new(f, cc.inputs[2]); nt.links.new(cc.outputs[0], s.inputs[0])
    else:
        s = nt.nodes.new('ShaderNodeBsdfDiffuse'); alb = {'skin': .78, 'hair': .7, 'tunic': .8, 'mantle': .8}[p['kind']]; s.inputs[0].default_value = (alb, alb, alb, 1)
        if p['kind'] == 'skin':  # the skin map only contributes its contrast (eyes, brows, lips), tone comes from the game
            bw = nt.nodes.new('ShaderNodeRGBToBW'); ma = nt.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; av = float(np.mean([.62 if 'african' not in p['tex'] else .34])); ma.inputs[1].default_value = .72 / av; ma.inputs[2].default_value = .02; ma.use_clamp = True; nt.links.new(img.outputs[0], bw.inputs[0]); nt.links.new(bw.outputs[0], ma.inputs[0]); nt.links.new(ma.outputs[0], s.inputs[0])
        if p['kind'] == 'hair' and img: bw = nt.nodes.new('ShaderNodeRGBToBW'); ma = nt.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = 1.1; ma.inputs[2].default_value = .3; ma.use_clamp = True; nt.links.new(img.outputs[0], bw.inputs[0]); nt.links.new(bw.outputs[0], ma.inputs[0]); nt.links.new(ma.outputs[0], s.inputs[0])
    if p['kind'] == 'hair' and img:
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(img.outputs[1], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(s.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    else: nt.links.new(s.outputs[0], out.inputs[0])
    return m
def add(p):
    import bpy
    v = p['v']; b = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me = bpy.data.meshes.new('m'); me.from_pydata(b.tolist(), [], [list(map(int, q)) for q in p['f']])
    if p.get('uv') is not None: uvl = me.uv_layers.new(name='UV'); uvl.data.foreach_set('uv', np.concatenate([p['uv'][u] for u in p['uvl']]).astype(np.float32).ravel())
    if p['kind'] == 'skin':  # sandals and a beard are painted into the masks
        c = np.zeros((len(v), 4)); c[:, 2] = 1; c[:, 3] = 1; F = p['fig']; c[v[:, 1] < F.at('foot.L')[1] - .02, 2] = 0
        if p['beard']: hd = F.at('jaw'); R = F.R[F.ix['head']]; q = (v - hd) @ R; W = G.pw(F.body)[:, [F.ix[n] for n in F.ix if n in ('head', 'jaw') or n.startswith(('oris', 'special04', 'risorius'))]].sum(1); c[(W > .4) & (q[:, 1] < -.012) & (q[:, 2] > -.02) , 2] = 0
        at = me.color_attributes.new('K', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', c.ravel())
    if p.get('rest') is not None: at = me.attributes.new('R', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', p['rest'].astype(np.float32).ravel())
    me.update(); me.shade_smooth(); ob = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(ob)
    if p.get('solid'): so = ob.modifiers.new('s', 'SUBSURF'); so.levels = so.render_levels = 1
    return ob
def render(path):
    import bpy
    s = bpy.context.scene; s.render.filepath = path; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(path); a = np.array(im.pixels[:], np.float32).reshape(CH * 2, CW * 2, 4)[::-1]; bpy.data.images.remove(im); os.remove(path); return a
def cell(i, k, d):
    import bpy
    s = setup(28); parts = person(i, k); obs = [add(p) for p in parts]
    for o, p in zip(obs, parts): o.data.materials.append(material(p, False))
    sh = render(os.path.join(d, 't%d_%d.exr' % (i, k))); s.cycles.samples = 10; s.cycles.use_denoising = False
    for o, p in zip(obs, parts): o.data.materials.clear(); o.data.materials.append(material(p, True))
    mk = render(os.path.join(d, 'u%d_%d.exr' % (i, k))); box = lambda a: a.reshape(CH, 2, CW, 2, -1).mean((1, 3)); a = box(sh[..., 3:4]); g = box(sh[..., :3].mean(2, keepdims=True)); m = box(mk[..., [0, 2]]); ma = box(mk[..., 3:4])
    np.save(os.path.join(d, 'c%02d_%d.npy' % (i, k)), np.concatenate([m[..., :1] / np.maximum(ma, 1e-3), g / np.maximum(a, 1e-3), m[..., 1:] / np.maximum(ma, 1e-3), a], 2).astype(np.float32))

def atlas(d, out_rgb, out_a, q=72, qa=80):
    from PIL import Image
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    W, H = COLS * CW, ROWS * CH; A = np.zeros((H, W, 4), np.float32)
    for i in range(16):
        for k in range(FR):
            c = np.load(os.path.join(d, 'c%02d_%d.npy' % (i, k))); al = c[..., 3]; idx = distance_transform_edt(al < .6, return_distances=False, return_indices=True); rgb = c[..., :3][tuple(idx)]; bl = np.stack([gaussian_filter(rgb[..., n], 2) for n in range(3)], 2); rgb = np.where(al[..., None] > .5, rgb, bl)  # colours bleed out under the edge so filtering never picks up black
            c = np.concatenate([rgb, al[..., None]], 2); c[0, :, 3] = c[-1, :, 3] = 0; c[:, 0, 3] = c[:, -1, 3] = 0; A[k * CH:(k + 1) * CH, i * CW:(i + 1) * CW] = c
    g = A[..., 1]; print('shade percentiles', np.percentile(g[A[..., 3] > .9], [1, 10, 50, 90, 99]).round(3)); A[..., 1] = np.sqrt(np.clip(g / 1.0, 0, 1))
    Image.fromarray((np.clip(A[..., :3], 0, 1) * 255 + .5).astype(np.uint8)).save(out_rgb, quality=q, method=6, use_sharp_yuv=True)
    Image.fromarray((np.clip(A[..., 3], 0, 1) * 255 + .5).astype(np.uint8)).save(out_a, quality=qa, method=6); print(os.path.getsize(out_rgb), os.path.getsize(out_a)); np.save(os.path.join(d, 'atlas.npy'), (np.clip(A, 0, 1) * 255).astype(np.uint8))
if __name__ == '__main__':
    if sys.argv[1] == 'cells':
        a, b, d = int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]; os.makedirs(d, exist_ok=True)
        for n in range(a, b):
            if not os.path.exists(os.path.join(d, 'c%02d_%d.npy' % (n // FR, n % FR))): cell(n // FR, n % FR, d)
    else: atlas(*sys.argv[2:5])
