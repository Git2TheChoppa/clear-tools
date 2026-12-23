# Pictures of the kit (Cycles, a few seconds each). KITDIR = a working folder that holds glad/ (a finished build of the gladiator: game.pkl, gl_a/n/m.png), the stand for the helmets.
#   python look.py hi <out prefix> <item> [views]     the dense sculpt with flat materials, straight from kit.py (no bake needed)
#   views: comma separated f s b q r l (turned) t (top) u (from below); add 'body' to put helmets on the gladiator, 'lo' to show the game mesh instead of the sculpt
#   python look.py game <out prefix> <build dir> <item> [views]     the finished item with its packed textures; back faces are not drawn, 'loud' paints them magenta; 'webp' takes the compressed textures
#   python look.py sheets <build dir> <out dir> [helmets small jewels weapons shield]: the contact sheets of a finished build
#   weapons: 'row' lays the item on its side and shows it from the front, turned, from the edge and from the back in one picture; 'zoom=a:b' keeps only the length from a to b
import sys, os, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..'), os.path.join(HERE, '..', 'gladiator')]
import numpy as np, bpy, preview as P, pickle
from forms import *
import kit, tint
HI = .6  # density of the sculpt in the previews
KIT = os.path.join(os.environ.get('KITDIR', '.'), '')
def world(kind='studio'):  # a simple arena sky: metal needs something to reflect
    s = bpy.context.scene; wd = s.world; nt = wd.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); ra = nt.nodes.new('ShaderNodeValToRGB'); mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1; mp.inputs[2].default_value = 1
    nt.links.new(tc.outputs['Generated'], sx.inputs[0]); nt.links.new(sx.outputs[2], mp.inputs[0]); nt.links.new(mp.outputs[0], ra.inputs[0]); nt.links.new(ra.outputs[0], bg.inputs[0]); e = ra.color_ramp.elements; e[0].position, e[0].color = 0, (.30, .23, .15, 1); e[1].position, e[1].color = 1, (.22, .34, .62, 1)
    for p, c in ((.46, (.42, .33, .22, 1)), (.50, (.10, .08, .07, 1)), (.60, (.16, .13, .12, 1)), (.66, (.80, .74, .66, 1)), (.80, (.42, .54, .76, 1))): q = e.new(p); q.color = c
    bg.inputs[1].default_value = 1.0
def flat_obj(m, part, tintc, team):  # a sculpt with its materials as vertex colours
    v = m.v; b = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me = mesh_np('m', b, m.f); me.shade_smooth(); M = tint.MATS
    n = len(v); h = m.h; D = dict(ao=np.ones(n), up=np.clip((h[:, 0] - .3) * 2.2, -.55, .5), trim=h[:, 2], ext=h[:, 3], hole=h[:, 1], pos=v, big=0 * v[:, 0], fine=0 * v[:, 0], curv=0 * v[:, 0]); C, R, E = tint.layers(part, D); C = lin(np.clip(C, 0, 1)); pl = np.clip(1 - np.abs(E - .5) * 4, 0, 1)[:, None]; C = C * (1 - pl) + C * tintc * pl
    if part.team and not callable(part.team): C = C * (1 - (1 - team) * np.clip(1 - E * 2, 0, 1)[:, None])
    E = np.clip(E * 2, 0, 1); q = h[:, 1]; C = C * (1 - q[:, None] * .97); E = E * (1 - q); R = R * (1 - q) + q
    for nm, a in (('Col', C), ('Orm', np.stack([R, E, 0 * R], 1))): at = me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); x = np.ones((n, 4), np.float32); x[:, :3] = a; at.data.foreach_set('color', x.ravel())
    ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob); me.materials.append(vmat()); return ob
def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
_vm = {}
def vmat():
    if 'm' in _vm and _vm['m'].name in bpy.data.materials: return _vm['m']
    m = bpy.data.materials.new('vc'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; b = nt.nodes.new('ShaderNodeVertexColor'); b.layer_name = 'Orm'; s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a.outputs[0], p.inputs['Base Color']); nt.links.new(b.outputs[0], s.inputs[0]); nt.links.new(s.outputs[0], p.inputs['Roughness']); nt.links.new(s.outputs[1], p.inputs['Metallic'])
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 0, 1, 1); g = nt.nodes.new('ShaderNodeNewGeometry'); mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(g.outputs['Backfacing'], mx.inputs[0]); nt.links.new(p.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs[0]); _vm['m'] = m; return m  # flipped faces show up in magenta
def mesh_np(name, b, f):  # fast mesh from arrays
    q = f[:, 3] >= 0; loops = np.concatenate([f[q].ravel(), f[~q][:, :3].ravel()]).astype(np.int32); nq, nt = int(q.sum()), int((~q).sum()); st = np.concatenate([np.arange(nq) * 4, nq * 4 + np.arange(nt) * 3]).astype(np.int32)
    me = bpy.data.meshes.new(name); me.vertices.add(len(b)); me.vertices.foreach_set('co', np.asarray(b, np.float32).ravel()); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops); me.polygons.add(len(st)); me.polygons.foreach_set('loop_start', st); me.update(calc_edges=True); return me
TEAM = np.array((.10, .25, .75)) / .8; PLATE = np.array((.80, .58, .34))
def gladiator(only=None, M=None):  # the finished figure as a stand
    from PIL import Image; os.makedirs(KIT + 'tmp', exist_ok=True); G = KIT + 'glad/'; M_ = M; q = pickle.load(open(G + 'game.pkl', 'rb')); F_ = {m['name']: m for m in q['out']}; alb = np.asarray(Image.open(G + 'gl_a.png')).astype(float) / 255; orm = np.asarray(Image.open(G + 'gl_m.png')).astype(float) / 255; mk = np.clip(1 - np.abs(orm[..., 2] - .5) * 4, 0, 1)[..., None]
    def tex(name, a): f = KIT + 'tmp/pv_%s.png' % name; (None if os.path.exists(f) else Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f)); return f
    pl = tex('plate', alb * (1 - mk) + alb * mk * np.array((.80, .58, .34))); tx = dict(skin=tex('skin', alb * np.array((.80, .54, .40)) / .70), cloth=tex('cloth', np.where(orm[..., 2:3] > .5, alb, alb * np.array((.10, .25, .75)))), hair=tex('hair', alb * np.array((.22, .13, .08)))); pm = tex('m', np.stack([orm[..., 0], orm[..., 1], np.clip(orm[..., 2] * 2, 0, 1)], -1)); half = ('skin', 'eyes', 'cuirass', 'hair', 'beard', 'straps')
    def add(n, S='R'): m = F_[n]; v, t = m['v'], m['tri']; v, t = (v * [-1, 1, 1], t[:, ::-1]) if S == 'L' else (v, t); v = v if M_ is None else v @ M_[:3, :3].T + M_[:3, 3]; P.add(dict(v=v, f=t, uv=m['uv'], uvloops=t, image=tx['skin' if n == 'skin' else 'cloth' if n in ('cloth', 'flap') else 'hair' if n in ('hair', 'beard') else 'x'] if n in ('skin', 'cloth', 'flap', 'hair', 'beard') else pl, normal=G + 'gl_n.png', orm=pm, smooth=True))
    for s in only or ['skin', 'eyes', 'cuirass', 'belt', 'buckle', 'cloth', 'flap', 'pauldron:R', 'pauldron:L', 'bracer:L', 'bracer:R', 'greaveT:L', 'greaveT:R', 'sole:R', 'sole:L', 'sstraps:R', 'sstraps:L'] + [x for x in F_ if x.startswith('strip')]:
        n, _, S = s.partition(':')
        if n in half: add(n, 'R'); add(n, 'L')
        else: add(n, S or 'R')
VIEWS = dict(f=(-4, 4), s=(-90, 3), b=(176, 8), q=(-36, 8), r=(-140, 14), t=(-30, 55), u=(-20, -25), l=(38, 6))
def closeup(opt, c, sz): a = [o for o in opt if o.startswith('at=')]; q = list(map(float, a[0][3:].split(':'))) if a else None; return (tuple(q[:3]), q[3]) if a else (c, sz)  # at=x:y:z:size looks at one place
def frame_of(id):  # centre and size of an item for the camera
    if id.startswith('h_'): return (0, 1.70, .02), .62
    m = [p.fn(False).moved(M) for p in kit.ITEMS[id]['parts'] for M in p.inst]; v = np.concatenate([q.v for q in m]); return tuple((v.min(0) + v.max(0)) / 2), float((v.max(0) - v.min(0)).max()) * 1.08
def row(id, opt, v):  # places of four copies lying on their side, and the frame that shows them
    z = [o for o in opt if o.startswith('zoom=')]; a, b = map(float, z[0][5:].split(':')) if z else (v[:, 1].min() - .02, v[:, 1].max() + .02); r = float(np.hypot(v[:, 0], v[:, 2])[(v[:, 1] > a) & (v[:, 1] < b)].max()) * 1.08 + .004; q = float(np.abs(v[:, 2])[(v[:, 1] > a) & (v[:, 1] < b)].max()) * 1.08 + .004; h = [r, r, max(q, r * .55), r]; y, Ms = 0., []
    for k, an in enumerate((0, 38, 90, 180)): y -= h[k]; Ms.append(T(0, y, 0) @ Rot((0, 0, 1), -np.pi / 2) @ Rot((0, 1, 0), np.radians(an))); y -= h[k]
    return Ms, ((a + b) / 2, y / 2, 0), (b - a), -y
def shoot_row(out, Ms, c, w, h, px=1400): s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = px, int(px * h / w); P.shot(out, c, max(w, h) / 2 / np.tan(np.radians(4)), 0, 0, 8)
def shoot(out, tgt, size, view, px=(640, 640), fov=20): a, e = VIEWS[view]; P.shot(out, tgt, size / 2 / np.tan(np.radians(fov / 2)), a, e, fov)
if __name__ == '__main__' and sys.argv[1] == 'hi':
    out, id = sys.argv[2], sys.argv[3]; opt = (sys.argv[4] if len(sys.argv) > 4 else 'f,s,b,q').split(','); t0 = time.time(); P.reset(560, 560, 12); world(); n = 0; Ms = [ID]
    if 'row' in opt: Ms, *fr = row(id, opt, np.concatenate([p.fn(False).moved(M).v for p in kit.ITEMS[id]['parts'] for M in p.inst]))
    for p in kit.ITEMS[id]['parts']:
        ms = [(lambda z: both(z) if z.twin is not None else z)(g(0 if 'lo' in opt else HI)) for g in [p.fn] + p.kin]; m = ms[0]
        for m_ in ms:
            for M in p.inst:
                for M2 in Ms: q = m_.moved(M2 @ M); flat_obj(q, p, PLATE, TEAM); n += len(q.tris())
        print('  %-8s %7d verts %7d tris x%d  %.1fs  bad %d' % (p.name, len(m.v), len(m.tris()), len(p.inst), time.time() - t0, int(np.isnan(m.v).sum())), flush=True)
    print(id, 'triangles', n)
    if 'body' in opt: gladiator(only=['skin', 'eyes', 'cuirass', 'pauldron:R', 'pauldron:L'] + (['hair'] if kit.ITEMS[id]['info'].get('hair') else []) + (['beard'] if kit.ITEMS[id]['info'].get('open') else []))
    c, sz = closeup(opt, *frame_of(id)); files = []
    if 'row' in opt: shoot_row(out + '.png', Ms, *fr); print('%.1fs' % (time.time() - t0)); sys.exit()
    for v in opt:
        if v in VIEWS: shoot(out + '-%s.png' % v, c, sz, v); files.append(out + '-%s.png' % v)
    from PIL import Image; ims = [Image.open(f).convert('RGB') for f in files]; S = Image.new('RGB', (560 * min(len(ims), 2), 560 * ((len(ims) + 1) // 2))); [S.paste(im, (560 * (i % 2), 560 * (i // 2))) for i, im in enumerate(ims)]; S.save(out + '.png'); print('%.1fs' % (time.time() - t0))

# ---------------------------------------------------------------- the finished kit, read back from kit.bin and the textures
#   python look.py game <out prefix> <build dir> <item> [views]     as above, but what the game will get; 'webp' uses the compressed textures
def read_bin(f):  # the same container the game reads (see ../pack.py)
    import json, struct; b = open(f, 'rb').read(); assert b[:4] == b'GMSH'; n = struct.unpack('<I', b[4:8])[0]; H = json.loads(b[8:8 + n]); o = 8 + n; out = {}
    for h in H['meshes']:
        g = lambda k, t, c, m: np.frombuffer(b, t, h[m] * c, o + h[k]).reshape(-1, c); vc = h['vc']; at = lambda k, t, c: np.frombuffer(b, t, vc * c, o + h[k]).reshape(-1, c)
        out[h['n']] = dict(v=at('p', '<u2', 3) / 65535 * np.array(h['ext']) + np.array(h['min']), n=nrm(at('nr', 'i1', 3) / 127.), uv=at('uv', '<u2', 2) / 65535, mask=at('mk', 'u1', 4) / 255, tri=np.frombuffer(b, '<u2', h['ic'], o + h['i']).reshape(-1, 3).astype(int), info=h.get('info', {}))
    for g in out.values(): t = g['tri']; g['tri'] = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]  # Blender crashes on collapsed triangles
    return out
_gm, LOUD = {}, 'loud' in ','.join(sys.argv).split(',')  # back faces are not drawn, as in the game; loud: they are magenta
def game_mat(D, ext, glow, tintc, team):  # albedo x team colour or armour tint, as the game does it
    key = (D, ext, glow, tuple(np.round(tintc, 3)), tuple(np.round(team, 3)))
    if key in _gm and _gm[key][1] is bpy.data.materials.get(_gm[key][0]): return _gm[key][1]
    m = bpy.data.materials.new('kit'); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes.new, nt.links.new; p = nt.nodes['Principled BSDF']
    def img(t, data): i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(D + '/out/kt_%s.%s' % (t, ext), check_existing=True); i.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i
    def math(op, a, b=None, c=None):
        q = N('ShaderNodeMath'); q.operation = op
        for i, x in enumerate((a, b, c)):
            if x is None: continue
            if isinstance(x, (int, float)): q.inputs[i].default_value = x
            else: L(x, q.inputs[i])
        return q.outputs[0]
    def mix(f, a, col, mode='MULTIPLY'): q = N('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = mode; L(f, q.inputs[0]); L(a, q.inputs[6]); (q.inputs[7].__setattr__('default_value', (*col, 1)) if isinstance(col, (tuple, list, np.ndarray)) else L(col, q.inputs[7])); q.clamp_factor = True; return q.outputs[2]
    a, n, o = img('a', 0), img('n', 1), img('m', 1); s = N('ShaderNodeSeparateColor'); L(o.outputs[0], s.inputs[0]); mk = N('ShaderNodeVertexColor'); mk.layer_name = 'Mask'; ms = N('ShaderNodeSeparateColor'); L(mk.outputs[0], ms.inputs[0]); metal = s.outputs[2]
    plate = math('SUBTRACT', 1., math('MULTIPLY', math('ABSOLUTE', math('SUBTRACT', metal, .5)), 4.)); plate = math('MAXIMUM', plate, 0.); t = math('MULTIPLY', ms.outputs[1], math('MAXIMUM', math('SUBTRACT', 1., math('MULTIPLY', metal, 2.)), 0.)); c = mix(plate, a.outputs[0], tintc); c = mix(t, c, team); L(c, p.inputs['Base Color']); L(s.outputs[1], p.inputs['Roughness']); L(math('MINIMUM', math('MULTIPLY', metal, 2.), 1.), p.inputs['Metallic'])
    nm = N('ShaderNodeNormalMap'); L(n.outputs[0], nm.inputs['Color']); L(nm.outputs[0], p.inputs['Normal'])
    if glow is not None: e = mix(math('ADD', ms.outputs[2], 0.), a.outputs[0], (0, 0, 0), 'MULTIPLY'); g = N('ShaderNodeVectorMath'); g.operation = 'MULTIPLY'; L(a.outputs[0], g.inputs[0]); g.inputs[1].default_value = glow; L(g.outputs[0], p.inputs['Emission Color']); L(math('MULTIPLY', ms.outputs[2], 1.), p.inputs['Emission Strength'])
    e = N('ShaderNodeEmission' if LOUD else 'ShaderNodeBsdfTransparent'); e.inputs[0].default_value = (1, 0, 1, 1) if LOUD else (1, 1, 1, 1); g = N('ShaderNodeNewGeometry'); mx = N('ShaderNodeMixShader'); L(g.outputs['Backfacing'], mx.inputs[0]); L(p.outputs[0], mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], nt.nodes['Material Output'].inputs[0]); _gm[key] = (m.name, m); return m
def game_obj(g, D, ext='png', glow=None, tintc=PLATE, team=TEAM, M=None):
    v = g['v'] if M is None else g['v'] @ M[:3, :3].T + M[:3, 3]; nn = g['n'] if M is None else nrm(g['n'] @ np.linalg.inv(M[:3, :3])); t = g['tri'] if M is None or np.linalg.det(M[:3, :3]) > 0 else g['tri'][:, ::-1]; b = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1); me = mesh_np('g', b(v + nn * 1e-4), np.c_[t, -np.ones(len(t), int)]); l = me.uv_layers.new(name='UV'); l.data.foreach_set('uv', g['uv'][t.ravel()].astype(np.float32).ravel()); me.shade_smooth()
    c = np.ones((len(v), 4), np.float32); c[:, :3] = g['mask'][:, [0, 1, 3]]; at = me.color_attributes.new('Mask', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', c.ravel()); me.normals_split_custom_set_from_vertices(b(nn).tolist()); ob = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(ob); me.materials.append(game_mat(D, ext, glow, tintc, team)); return ob
_on = []
def stage(spp=24):  # an empty scene; Blender is only reset once, a second reset leaves stale handles behind
    if not _on: P.reset(64, 64, spp); world(); _on.append(1); return
    [bpy.data.objects.remove(o, do_unlink=True) for o in list(bpy.data.objects) if o.type in ('MESH', 'CAMERA')]; [bpy.data.meshes.remove(m) for m in list(bpy.data.meshes) if not m.users]
def montage(files, out, cols=2, cell=None):
    from PIL import Image; ims = [Image.open(f).convert('RGB') for f in files]; w, h = cell or ims[0].size; S = Image.new('RGB', (w * min(cols, len(ims)), h * -(-len(ims) // cols)), (90, 90, 94)); [S.paste(im if im.size == (w, h) else im.resize((w, h), Image.LANCZOS), (w * (i % cols), h * (i // cols))) for i, im in enumerate(ims)]; S.save(out)
BUST = ['skin', 'eyes', 'cuirass', 'pauldron:R', 'pauldron:L']
def dressed(G, D, id, M, full=False, ext='webp', **kw):  # the figure with a helmet, at the place M
    inf = G[id]['info']; game_obj(G[id], D, ext, M=M, **kw); hair = (['hair'] if inf.get('hair') else []) + (['beard'] if inf.get('open') else [])
    if full: gladiator(['skin', 'eyes', 'cuirass', 'belt', 'buckle', 'cloth', 'flap', 'pauldron:R', 'pauldron:L', 'bracer:L', 'bracer:R', 'greaveT:L', 'greaveT:R', 'sole:R', 'sole:L', 'sstraps:R', 'sstraps:L'] + hair, M)
    else: gladiator(BUST + hair, M)
def wide(out, c, w, h, px, elev=0., spp=24):  # a flat (long lens) picture of w x h metres around c
    s = bpy.context.scene; s.cycles.samples = spp; s.render.resolution_x, s.render.resolution_y = px, int(round(px * h / w)); P.shot(out, c, max(w, h) / 2 / np.tan(np.radians(3)), 0, elev, 6)
def sheet_helmets(D, out, yaws=(-4, -36, -90, 176), px=320, gap=.60, ids=None, full=False, frame=None, elev=5., spp=20):  # one row of figures per view
    G = read_bin(D + '/out/kit.bin'); ids = ids or [i for i in G if i.startswith('h_')]; c, h = frame or (1.712, .62); files = []
    for k, y in enumerate(yaws):
        stage(spp)
        for j, id in enumerate(ids): dressed(G, D, id, T(j * gap, 0, 0) @ Rot((0, 1, 0), np.radians(y)), full)
        f = out + '-r%d.png' % k; wide(f, ((len(ids) - 1) * gap / 2, c, 0), len(ids) * gap, h, px * len(ids), elev, spp); files.append(f); print(f, flush=True)
    montage(files, out + '.png', 1)
def sheet_weapons(D, out, px=2400, ids=None, crop=None, yaws=(0, 50), gap=.035, lean=-13):  # things that are held in a hand, at one scale: from the front and turned; they lean back a little, so that flat blades catch the sky. crop = (y0, y1): only this length of them
    G = read_bin(D + '/out/kit.bin'); stage(32); x = 0; lo, hi = crop or (0, 0); L = Rot((1, 0, 0), np.radians(lean))
    for id in ids or [i for i in G if i[:2] in ('s_', 'w_')]:
        for y in yaws if id != 'w_buckler' else (0, 180): g = G[id]; v = g['v'] @ Rot((0, 1, 0), np.radians(y))[:3, :3].T; q = v if crop is None else v[(v[:, 1] > lo) & (v[:, 1] < hi)]; x += gap - q[:, 0].min(); game_obj(g, D, 'webp', M=T(x, 0, 0) @ L @ Rot((0, 1, 0), np.radians(y)), glow=dict(s_ember=(.75, .75, .75), s_obsidian=(.8, .8, .8)).get(id)); x += q[:, 0].max(); lo, hi = crop or (min(lo, v[:, 1].min()), max(hi, v[:, 1].max()))
    c = np.cos(np.radians(lean)); wide(out + '.png', ((x + gap) / 2, (lo + hi) / 2 * c, 0), x + gap, (hi - lo + (0 if crop else .06)) * c, px)
def sheet_shield(D, out, px=1500):
    G = read_bin(D + '/out/kit.bin'); stage(); [game_obj(G['shield'], D, 'webp', M=T(k * .86, 0, 0) @ Rot((0, 1, 0), np.radians(y))) for k, y in enumerate((-4, 180, -48, 142))]; wide(out + '.png', (1.29, 0, 0), 3.44, 1.16, px)
if __name__ == '__main__' and sys.argv[1] == 'sheets':  # python look.py sheets <build dir> <out dir> [helmets small jewels weapons shield]
    D, O = sys.argv[2:4]; todo = sys.argv[4:] or ['helmets', 'small', 'jewels', 'weapons', 'shield']; t0 = time.time(); os.makedirs(O, exist_ok=True)
    if 'helmets' in todo: sheet_helmets(D, O + '/helmets')
    if 'small' in todo: sheet_helmets(D, O + '/small', (-4, -40, -90, 176), px=168, gap=.70, full=True, frame=(.98, 2.06), elev=8., spp=16)  # 240 px per metre: a head is 60 px tall
    if 'weapons' in todo:
        ids = [i for i in read_bin(D + '/out/kit.bin') if i[:2] in ('s_', 'w_')]; pole = ['w_spear', 'w_trident', 'w_maul', 'w_axe']
        sheet_weapons(D, O + '/blades', ids=[i for i in ids if i not in pole and i != 'w_buckler']); sheet_weapons(D, O + '/poles', 1600, pole + ['w_buckler']); sheet_weapons(D, O + '/pole-heads', ids=pole, crop=(.50, 1.18), gap=.06)
    if 'shield' in todo: sheet_shield(D, O + '/shield')
    if 'jewels' in todo:
        for id in [i for i in read_bin(D + '/out/kit.bin') if i.startswith('h_') and (i in todo or not any(x.startswith('h_') for x in todo))]: sheet_helmets(D, O + '/jewel_' + id[2:], (-32,), 640, .62, [id], frame=(1.705, .62), spp=32)
        fs = [O + '/jewel_%s.png' % i[2:] for i in read_bin(D + '/out/kit.bin') if i.startswith('h_')]; [montage(fs, O + '/jewels.png', 3) for _ in [0] if all(map(os.path.exists, fs))]
    print('%.0fs' % (time.time() - t0))
if __name__ == '__main__' and sys.argv[1] == 'game':
    out, D, id = sys.argv[2:5]; opt = (sys.argv[5] if len(sys.argv) > 5 else 'f,s,b,q').split(','); t0 = time.time(); P.reset(640, 640, 24); world(); G = read_bin(D + '/out/kit.bin'); g = G[id]; ext = 'webp' if 'webp' in opt else 'png'; inf = g['info']
    if 'row' in opt: Ms, *fr = row(id, opt, g['v']); [game_obj(g, D, ext, M=M) for M in Ms]; shoot_row(out + '.png', Ms, *fr); print(id, len(g['tri']), 'triangles'); sys.exit()
    game_obj(g, D, ext)
    if 'body' in opt: gladiator(only=['skin', 'eyes', 'cuirass', 'pauldron:R', 'pauldron:L'] + (['hair'] if inf.get('hair') else []) + (['beard'] if inf.get('open') else []))
    c, sz = ((0, 1.70, .02), .62) if id.startswith('h_') else (tuple((g['v'].min(0) + g['v'].max(0)) / 2), float((g['v'].max(0) - g['v'].min(0)).max()) * 1.08); c, sz = closeup(opt, c, sz); files = []
    for v in opt:
        if v in VIEWS: shoot(out + '-%s.png' % v, c, sz, v); files.append(out + '-%s.png' % v)
    montage(files, out + '.png'); print(id, len(g['v']), 'vertices', len(g['tri']), 'triangles', '%.1fs' % (time.time() - t0))
