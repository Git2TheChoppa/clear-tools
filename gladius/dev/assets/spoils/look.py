# Pictures of the chest (Cycles, some seconds each). KITDIR = any working folder.
#   python look.py hi <out prefix> <items> <views>            the dense sculpt with its materials, straight from chest.py / lion.py / hoard.py (no bake needed); 'lo' in the views shows the game mesh
#   python look.py game <out prefix> <build dir> <views>      what the game gets: spoils.bin and the webp textures, back faces not drawn ('loud': magenta, 'png': uncompressed textures)
#   python look.py shots <build dir> <out dir>                the set of pictures for the lead
#   items: base,lid,lock,coin (comma separated); views (comma separated): front left right side back top open opentop, or at=x:y:z:size:yaw:pitch for a close look; w=<pixels>, open=<degrees>
import sys, os, time
from common import *
import bpy, preview as Pv, chest, lion, hoard, paint
KL = kitlook()
RED = np.array((.30, .010, .014)); GEM = np.array((.10, .55, .95)) * .55  # the cloth's colour; the light that the game adds to the stones, by mask a
def lights(sand=True):  # low warm sun from the front left, blue-violet sky, bright sand
    s = bpy.context.scene; [bpy.data.objects.remove(o, do_unlink=True) for o in list(bpy.data.objects) if o.type == 'LIGHT']; KL.world(); s.world.node_tree.nodes['Background'].inputs[1].default_value = .85
    for n, d, e, c, a in (('sun', (-.62, .60, .72), 5.2, (1, .86, .66), .02), ('sky', (.7, .6, .35), .7, (.62, .70, 1), .6)):
        from mathutils import Vector; l = bpy.data.lights.new(n, 'SUN'); l.energy, l.angle, l.color = e, a, c; o = bpy.data.objects.new(n, l); o.rotation_euler = Vector((d[0], -d[2], d[1])).to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(o)
    if sand: Pv.add(dict(v=[[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]], f=[[3, 2, 1, 0]], color=(.62, .46, .30), rough=.95, smooth=False, name='sand'))
def reset(w=900, h=700, spp=24): Pv.reset(w, h, spp, transparent=False); KL._vm.clear(); lights()
def camera(out, eye, tgt, fov, w, h, spp=None):  # game space; fov: angle over the width of the picture
    from mathutils import Vector; s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = w, h; s.cycles.samples = spp or s.cycles.samples; c = bpy.data.cameras.new('c'); c.sensor_fit = 'HORIZONTAL'; c.angle_x = np.radians(fov); c.clip_start = .01; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; e, t = (Vector((q[0], -q[2], q[1])) for q in (eye, tgt)); o.location = e; o.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = out; bpy.ops.render.render(write_still=True)
def orbit(yaw, h=.9, d=2.3, tgt=(0, .33, 0)): a = np.radians(yaw); return (d * np.sin(a), h, d * np.cos(a)), tgt
VIEWS = dict(front=(*orbit(0), 25, .92), left=(*orbit(-30), 26, 1.02), right=(*orbit(30), 26, 1.02), side=(*orbit(-90), 26, .92), back=(*orbit(180), 26, .92), top=((0, 1.75, 1.25), (0, .33, 0), 28, .92), open=(*orbit(0, tgt=(0, .47, 0)), 26, 1.15), opentop=((0, 1.75, 1.25), (0, .42, -.02), 28, 1.), openleft=(*orbit(-30, tgt=(0, .47, -.05)), 30, 1.1), heap=((0, 1.35, 1.35), (0, .43, .02), 24, .72), low=(*orbit(-22, .35, 2.0), 28, .8), lock=((0, .42, 1.4), (0, .365, .27), 9.6, 1.1), lockq=((-.75, .52, 1.25), (0, .365, .27), 9.6, 1.1), lockb=((.5, .45, -1.1), (0, .365, .27), 9.6, 1.1), paw=((-.9, .30, 1.2), (-.425, .052, .26), 10.5, .95))
def shoot(out, v, px):
    if v.startswith('at='): x, y, z, sz, yaw, pit = map(float, v[3:].split(':')); a, b = np.radians(yaw), np.radians(pit); t = np.array([x, y, z]); e = t + 2.2 * np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)]); camera(out, e, t, float(np.degrees(2 * np.arctan(sz / 2 / 2.2))), px, px)
    else: e, t, f, asp = VIEWS[v]; camera(out, e, t, f, px, int(px * asp))
def hinge_turn(deg): y, z = ITEMS['lid']['info']['hinge']; return T(0, y, z) @ Rot((1, 0, 0), -np.radians(deg)) @ T(0, -y, -z)
def flat(m, p):  # a sculpt with its materials as vertex colours, tinted the way the game does it
    n = len(m.v); h = m.h; D = dict(ao=np.ones(n), up=np.clip((h[:, 0] - .3) * 2.2, -.55, .5), trim=h[:, 2], ext=h[:, 3], hole=h[:, 1], pos=m.v, big=paint.wear(m.v, 1, .05) * .8, fine=paint.wear(m.v, 2, .006) * .7, curv=0 * m.v[:, 0], h=h[:, 0], conv=0 * m.v[:, 0]); D.update(dict(trim=0 * h[:, 0], ext=0 * h[:, 0]) if p.name == 'loose' else {}); C, R, E = tint.layers(p, D); C = np.clip(C, 0, 1) ** 2.2; k = p.kw.get('mask', NONE); k = NONE if callable(k) else k; C = C * (1 - k[0] * (1 - RED / .62) * (1 - E[:, None])) ; q = h[:, 1:2]; return C * (1 - q * .97), np.clip(R, 0, 1), E * (1 - q[:, 0])
def sculpt_objs(ids, M={}, dens=.6, lo=False, only=None):
    t0 = time.time(); tot = 0
    for id in ids:
        for p in ITEMS[id]['parts']:
            if only and p.name not in only: continue
            for k, g in enumerate([p.fn] + p.kin):
                m = g(0 if lo else dens); m = both(m) if m.twin is not None else m; C, R, E = flat(m, p)
                for Mi in p.inst if not k else [ID]:
                    q = m.moved(M.get(id, ID) @ Mi); me = KL.mesh_np(p.name, np.stack([q.v[:, 0], -q.v[:, 2], q.v[:, 1]], 1), q.f); me.shade_smooth() if not lo else me.shade_flat(); tot += len(q.tris())
                    for nm, a in (('Col', C), ('Orm', np.stack([R, E, 0 * R], 1))): at = me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); x = np.ones((len(q.v), 4), np.float32); x[:, :3] = a; at.data.foreach_set('color', x.ravel())
                    me.materials.append(KL.vmat()); o = bpy.data.objects.new(p.name, me); bpy.context.scene.collection.objects.link(o)
            print('  %-5s %-8s %8d points %6d tris x%d %5.1fs bad %d' % (id, p.name, len(m.v), len(m.tris()), len(p.inst), time.time() - t0, int(np.isnan(m.v).sum())), flush=True)
    print('triangles', tot, flush=True)
# ---------------------------------------------------------------- the packed game version
_gm = {}
def game_mat(D, ext, loud=False):  # albedo tinted by the vertex mask, occlusion, roughness, metal as the game reads them; back faces are not there
    if 'm' in _gm and _gm['m'].name in bpy.data.materials: return _gm['m']
    m = bpy.data.materials.new('spoils'); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes.new, nt.links.new; p = nt.nodes['Principled BSDF']
    def img(t, data): i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(D + '/sp_%s.%s' % (t, ext), check_existing=True); i.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i.outputs[0]
    def attr(n): a = N('ShaderNodeVertexColor'); a.layer_name = n; q = N('ShaderNodeSeparateColor'); L(a.outputs[0], q.inputs[0]); return q.outputs
    def mix(f, a, col): q = N('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = 'MULTIPLY'; q.clamp_factor = True; L(f, q.inputs[0]); L(a, q.inputs[6]); (L(col, q.inputs[7]) if hasattr(col, 'node') else q.inputs[7].__setattr__('default_value', (*col, 1))); return q.outputs[2]
    o = N('ShaderNodeSeparateColor'); L(img('m', 1), o.inputs[0]); k, j = attr('Mask'), attr('Jewel'); c = mix(k[0], img('a', 0), RED / .62); p.inputs['Emission Color'].default_value = (*GEM, 1); L(j[0], p.inputs['Emission Strength']); r = N('ShaderNodeMapRange'); L(o.outputs[0], r.inputs[0]); r.inputs[3].default_value = .30; g = N('ShaderNodeCombineColor'); [L(r.outputs[0], g.inputs[q]) for q in range(3)]; one = N('ShaderNodeValue'); one.outputs[0].default_value = 1.; c = mix(one.outputs[0], c, g.outputs[0]); L(c, p.inputs['Base Color']); L(o.outputs[1], p.inputs['Roughness'])
    e = N('ShaderNodeMapRange'); e.interpolation_type = 'SMOOTHSTEP'; L(o.outputs[2], e.inputs[0]); e.inputs[1].default_value, e.inputs[2].default_value = .16, .36; L(e.outputs[0], p.inputs['Metallic']); n = N('ShaderNodeNormalMap'); L(img('n', 1), n.inputs['Color']); L(n.outputs[0], p.inputs['Normal'])
    b = N('ShaderNodeEmission' if loud else 'ShaderNodeBsdfTransparent'); b.inputs[0].default_value = (1, 0, 1, 1) if loud else (1, 1, 1, 1); f = N('ShaderNodeNewGeometry'); x = N('ShaderNodeMixShader'); L(f.outputs['Backfacing'], x.inputs[0]); L(p.outputs[0], x.inputs[1]); L(b.outputs[0], x.inputs[2]); L(x.outputs[0], nt.nodes['Material Output'].inputs[0]); _gm['m'] = m; return m
def game_obj(g, D, ext, M=ID, loud=False):
    v, nn, t = g['v'] @ M[:3, :3].T + M[:3, 3], g['n'] @ M[:3, :3].T, g['tri']; b = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1); me = KL.mesh_np('g', b(v), np.c_[t, -np.ones(len(t), int)]); l = me.uv_layers.new(name='UV'); l.data.foreach_set('uv', g['uv'][t.ravel()].astype(np.float32).ravel()); me.shade_smooth()
    for nm, a in (('Mask', g['mask'][:, :3]), ('Jewel', g['mask'][:, [3, 3, 3]])): c = np.ones((len(v), 4), np.float32); c[:, :3] = a; at = me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', c.ravel())
    me.normals_split_custom_set_from_vertices(b(nn).tolist()); o = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(o); me.materials.append(game_mat(D, ext, loud)); return o
def clear(): [bpy.data.objects.remove(o, do_unlink=True) for o in list(bpy.data.objects) if o.type == 'CAMERA' or o.name.startswith('g')]
def scene(G, D, ext, what, deg=0., loud=False):
    clear(); info = {k: g.get('info', {}) for k, g in G.items()}; y, z = info['lid']['hinge']; H = T(0, y, z) @ Rot((1, 0, 0), -np.radians(deg)) @ T(0, -y, -z)
    for k in what:
        if k == 'coin': S = Rot((1, 0, 0), np.pi / 2); [game_obj(G[k], D, ext, M @ S, loud) for M in (T(-.024, .100, 0), T(.024, .100, 0) @ Rot((0, 1, 0), np.pi))]
        else: game_obj(G[k], D, ext, H if k == 'lid' else ID, loud)
VIEWS['coin'] = ((0, .115, .60), (0, .100, 0), 9.4, .52)
SHOTS = [('closed_900', 'base lid lock', 0, 'front', 900), ('closed_250', 'base lid lock', 0, 'front', 250), ('closed_left', 'base lid lock', 0, 'left', 900), ('closed_right', 'base lid lock', 0, 'right', 900), ('open_front', 'base lid', 105, 'open', 900), ('open_top', 'base lid', 105, 'opentop', 900), ('lock', 'lock', 0, 'lock', 700), ('coin', 'coin', 0, 'coin', 900), ('closed_nolock', 'base lid', 0, 'front', 900), ('paw', 'base lid', 0, 'paw', 700)]
def montage(files, out, cols=2): KL.montage(files, out, cols)
if __name__ == '__main__':
    mode, out = sys.argv[1:3]; t0 = time.time()
    if mode == 'hi':
        ids, views = sys.argv[3].split(','), sys.argv[4].split(','); opt = dict(v.split('=', 1) for v in views if v.startswith(('w=', 'open=', 'only=', 'spp=', 'd='))); vs = [v for v in views if v in VIEWS or v.startswith('at=')]; reset(spp=int(opt.get('spp', 16))); op = float(opt.get('open', 0)); M = {'lid': hinge_turn(op)} if op else {}
        sculpt_objs(ids, M, float(opt.get('d', .6)), 'lo' in views, opt['only'].split('+') if 'only' in opt else None); fs = []
        for i, v in enumerate(vs): f = '%s-%s.png' % (out, v if v in VIEWS else 'z%d' % i); shoot(f, v, int(opt.get('w', 900))); fs.append(f)
        if len(fs) > 1: montage(fs, out + '.png')
        print('%.0fs' % (time.time() - t0), fs)
    else:  # game: <out prefix> <build dir> <views> | shots: <build dir> <out dir>
        D = sys.argv[3] if mode == 'game' else out; G = KL.read_bin(D + '/spoils.bin'); args = sys.argv[4].split(',') if len(sys.argv) > 4 else []; opt = dict(v.split('=', 1) for v in args if '=' in v and not v.startswith('at=')); ext = 'png' if 'png' in args else 'webp'; reset(spp=int(opt.get('spp', 32))); loud = 'loud' in args
        if mode == 'game':
            fs = []; op = float(opt.get('open', 0)); what = opt.get('what', 'base+lid' if op else 'base+lid+lock').split('+')
            for i, v in enumerate(v for v in args if v in VIEWS or v.startswith('at=')): scene(G, D, ext, what, op, loud); f = '%s-%s.png' % (out, v if v in VIEWS else 'z%d' % i); shoot(f, v, int(opt.get('w', 900))); fs.append(f); print('%.0fs' % (time.time() - t0), f, flush=True)
        else:
            os.makedirs(sys.argv[3], exist_ok=True)
            for n, what, deg, v, px in SHOTS:
                if len(sys.argv) > 4 and n not in sys.argv[4].split(','): continue
                scene(G, D, 'webp', what.split(), deg); shoot('%s/%s.png' % (sys.argv[3], n), v, px); print('%.0fs' % (time.time() - t0), n, flush=True)
