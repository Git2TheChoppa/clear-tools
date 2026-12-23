# High-poly -> low-poly baking with Cycles, and the material recipes that turn the baked masks into albedo / roughness / metalness.
# parts: [dict(name, lo=Mesh, hi=Mesh, mat='bronze', scale=1 (texel density), img=None | dict(path, uvloops, uv) for a photo albedo, cage=.02)]
import bpy, numpy as np, time
from scipy.ndimage import gaussian_filter, distance_transform_edt
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.use_denoising = False; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); return s
def obj(name, v, f, uv=None, uvloops=None, h=None, smooth=True, n=None):  # n: own vertex normals (the game uses the same ones)
    v = np.asarray(v, float); me = bpy.data.meshes.new(name); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], [tuple(int(i) for i in q) for q in f]); me.update()
    if uv is not None: l = me.uv_layers.new(name='UV'); idx = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', (np.asarray(uv)[idx] if uvloops is None else np.asarray(uv)[np.concatenate([np.asarray(q) for q in uvloops])]).astype(np.float32).ravel())
    if h is not None: a = me.color_attributes.new('H', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(v), 4), np.float32); c[:, :3] = np.asarray(h, np.float32); a.data.foreach_set('color', c.ravel())
    if smooth: me.shade_smooth()
    if n is not None: n = np.asarray(n, float); me.normals_split_custom_set_from_vertices(np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1).tolist())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def pack_uv(parts, res, margin=4, rotate=True):
    """All charts of all parts into one square. Returns per part the packed uv per loop (list aligned with the faces)."""
    obs = [obj('lo_' + p['name'], p['lo'].v, p['lo'].f, p['lo'].uv * p.get('scale', 1.), getattr(p['lo'], 'uvloops', None)) for p in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=rotate, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=margin / res, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); out = []
    for o in obs: u = np.zeros(len(o.data.loops) * 2, np.float32); o.data.uv_layers['UV'].data.foreach_get('uv', u); out.append(u.reshape(-1, 2))
    return obs, out
def _mat(name, kind, img=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; out = nt.nodes['Material Output']
    if kind == 'emit': e = nt.nodes.new('ShaderNodeEmission'); a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'H'; nt.links.new(a.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    if kind == 'img': e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); t.image.colorspace_settings.name = 'Non-Color'; nt.links.new(t.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    return m
def bake(parts, uvs, res, which=None, ao=48, dist=.22, log=True):
    """uvs: packed uv per part and loop (pack_uv). which: indices of the parts to bake here (several processes can share the work). parts[i]['occ'] names the parts that shade it.
    -> dict(nrm, ao, h, img as float16 images, mask = part index + 1), rows top to bottom."""
    t0 = time.time(); s = reset(); R = res; which = range(len(parts)) if which is None else which; obs, his = {}, {}; need = set(which); s.world.light_settings.distance = dist
    for i in which: need |= {k for k, p in enumerate(parts) if p['name'] in parts[i].get('occ', ())}
    for i in need: p = parts[i]; H = p['hi']; his[i] = obj('hi_' + p['name'], H.v, H.f, getattr(H, 'uv', None), getattr(H, 'uvloops', None), H.h); his[i].data.materials.append(_mat('e', 'emit'))
    def image(n): i = bpy.data.images.new(n, R, R, alpha=True, float_buffer=True); i.colorspace_settings.name = 'Non-Color'; i.generated_color = (0, 0, 0, 0); return i
    I = {k: image(k) for k in ('nrm', 'ao', 'h', 'img')}; tm = bpy.data.materials.new('lo'); tm.use_nodes = True; tn = tm.node_tree.nodes.new('ShaderNodeTexImage'); tm.node_tree.nodes.active = tn
    for i in which: L = parts[i]['lo']; o = obs[i] = obj('lo_' + parts[i]['name'], L.v, L.f, np.asarray(uvs[i]), np.arange(len(uvs[i]))[None], n=getattr(L, 'n', None)); o.data.materials.append(tm)
    b = s.render.bake; b.margin = 0; b.target = 'IMAGE_TEXTURES'; b.normal_space = 'TANGENT'; masks = np.zeros((R, R), np.uint8)
    def run(i, kind, key, spp):
        s.cycles.samples = spp; tn.image = I[key]; bpy.ops.object.select_all(action='DESELECT'); his[i].select_set(True); obs[i].select_set(True); bpy.context.view_layer.objects.active = obs[i]; c = parts[i].get('cage', .02); bpy.ops.object.bake(type=kind, cage_extrusion=c, max_ray_distance=c * 2.4, use_selected_to_active=True, use_clear=False, margin=0)
    for i in which:
        for k, o in obs.items(): o.hide_render = k != i
        def show(ks): [setattr(o, 'hide_render', k not in ks) for k, o in his.items()]
        show({i}); run(i, 'NORMAL', 'nrm', 1); run(i, 'EMIT', 'h', 1)
        if parts[i].get('img'): m0 = his[i].data.materials[0]; his[i].data.materials[0] = _mat('i', 'img', parts[i]['img']); run(i, 'EMIT', 'img', 4); his[i].data.materials[0] = m0
        if ao: show({i} | {k for k in his if parts[k]['name'] in parts[i].get('occ', ())}); run(i, 'AO', 'ao', ao)
        a = np.zeros(R * R * 4, np.float32); I['nrm'].pixels.foreach_get(a); m = a.reshape(R, R, 4)[::-1, :, 3] > .5; masks[m & (masks == 0)] = i + 1
        if log: print('  baked %-10s %5.1fs' % (parts[i]['name'], time.time() - t0), flush=True)
    out = {'mask': masks}
    for k in I: a = np.zeros(R * R * 4, np.float32); I[k].pixels.foreach_get(a); out[k] = a.reshape(R, R, 4)[::-1, :, :3].astype(np.float16).copy()
    return out
def raster(parts, uvs, res, attr):
    """Interpolates attr(part) (n verts x k) over the uv layout: -> (image res x res x k, part index + 1). Gives every texel its place in 3D, so details can be painted by position."""
    out, who = None, np.zeros((res, res), np.int16)
    for pi, (p, u) in enumerate(zip(parts, uvs)):
        A = np.asarray(attr(p['lo']), float); k = 0
        if out is None: out = np.zeros((res, res, A.shape[1]))
        for q in p['lo'].f:
            U = np.asarray(u[k:k + len(q)], float) * res; U[:, 1] = res - U[:, 1]; k += len(q)
            for j in range(1, len(q) - 1):
                a, b, c = U[0], U[j], U[j + 1]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if abs(D) < 1e-9: continue
                Y, X = np.mgrid[max(y0, 0):min(y1 + 1, res), max(x0, 0):min(x1 + 1, res)]; px, py = X + .5 - a[0], Y + .5 - a[1]; w1 = (px * (c[1] - a[1]) - py * (c[0] - a[0])) / D; w2 = (py * (b[0] - a[0]) - px * (b[1] - a[1])) / D; w0 = 1 - w1 - w2; m = (w0 > -1e-4) & (w1 > -1e-4) & (w2 > -1e-4)
                if m.any(): Yy, Xx = Y[m], X[m]; out[Yy, Xx] = w0[m][:, None] * A[q[0]] + w1[m][:, None] * A[q[j]] + w2[m][:, None] * A[q[j + 1]]; who[Yy, Xx] = pi + 1
    return out, who
def merge(bs):
    out = {k: v.copy() for k, v in bs[0].items()}
    for b in bs[1:]:
        m = (b['mask'] > 0) & (out['mask'] == 0)
        for k in out: out[k][m] = b[k][m]
    return out
def dilate(a, valid):  # fill the gutters with the nearest baked texel
    ix = distance_transform_edt(~valid, return_distances=False, return_indices=True); return a[ix[0], ix[1]]
def shrink(a, k): return a if k == 1 else a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3)).squeeze()
def noise(res, scale, seed, oct=4):
    r = np.random.default_rng(seed); out = np.zeros((res, res)); amp = 1.
    for o in range(oct): g = r.standard_normal((res, res)); out += amp * (lambda q: q / q.std())(gaussian_filter(g, max(.4, scale / 2 ** o), mode='wrap')); amp *= .55
    return out / out.std()
def S(hexa): h = hexa.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
# sRGB colours: base, cavity (dirt / patina), edge (worn highlight); rough / rough in cavities; metal
MATS = {  # metal: .5 = neutral, takes the armour tint of the rig in the game; 1 = trim in its own colour
    'plate': dict(base='#c9c9cc', cav='#4a4644', edge='#ffffff', rough=.40, rcav=.70, metal=.5, var=.09), 'gold': dict(base='#eeb74a', cav='#7a4a14', edge='#ffe9b0', rough=.25, rcav=.6, metal=1, var=.06), 'bronze': dict(base='#c98f50', cav='#51361f', edge='#f6d39a', rough=.32, rcav=.7, metal=1, var=.09), 'steel': dict(base='#c3c8d0', cav='#45464a', edge='#f3f6fa', rough=.28, rcav=.66, metal=1, var=.07), 'iron': dict(base='#8b8a90', cav='#322e2c', edge='#d0d0d6', rough=.42, rcav=.8, metal=1, var=.12),
    'leather': dict(base='#7a4a2c', cav='#2a170d', edge='#b98352', rough=.60, rcav=.86, metal=0, var=.16), 'darkleather': dict(base='#4b2f21', cav='#190f09', edge='#8a6040', rough=.6, rcav=.85, metal=0, var=.16), 'linen': dict(base='#e2d3b0', cav='#86704e', edge='#f6eed8', rough=.92, rcav=.95, metal=0, var=.10), 'wood': dict(base='#85592f', cav='#331f10', edge='#b5865a', rough=.7, rcav=.9, metal=0, var=.2),
    'thread': dict(base='#e6b04a', cav='#6d4416', edge='#ffe2a0', rough=.52, rcav=.8, metal=1, var=.10), 'cloth': dict(base='#cfcfcf', cav='#70707a', edge='#f4f4f4', rough=.88, rcav=.95, metal=0, var=.06), 'hair': dict(base='#a8a8a8', cav='#3a3a42', edge='#dcdcdc', rough=.78, rcav=.9, metal=0, var=.12), 'stone': dict(base='#d9d3c6', cav='#8b8274', edge='#f4f0e6', rough=.6, rcav=.8, metal=0, var=.06),
}
def compose(b, parts, res, mats=MATS, pos=None):
    """Masks -> (albedo, normal, orm) uint8 images. orm: ambient occlusion, roughness, metal code (0 = not metal, .5 = metal that takes the armour tint, 1 = trim metal in its own colour)."""
    R = b['mask'].shape[0]; valid = b['mask'] > 0; f64 = lambda a: a.astype(np.float64); D = lambda k, c=0: dilate(f64(b[k][..., c]), valid); ao = np.clip(D('ao'), 0, 1); h, hole, trim = (np.clip(D('h', c), 0, 1) for c in range(3)); mk = dilate(b['mask'], valid); n = dilate(f64(b['nrm']), valid); img = dilate(f64(b['img']), valid)
    big, fine = noise(R, R / 24, 1), noise(R, R / 220, 2, 3); alb = np.zeros((R, R, 3)); ro = np.zeros((R, R)); me = np.zeros((R, R)); k = 3. * R / 1024; conv = np.clip((h - gaussian_filter(h, k)) * 6 + (h - gaussian_filter(h, k * 3)) * 3, -1, 1)  # raised edges > 0, grooves < 0
    def paint(M, m):  # one material over the texels m
        base, cav, edge = S(M['base']), S(M['cav']), S(M['edge']); dirt = np.clip((1 - ao[m]) * 1.15 + np.clip(-conv[m], 0, 1) * .8 - .06 + .10 * big[m], 0, 1) ** 1.1; wear = np.clip(np.clip(conv[m], 0, 1) * 1.3 + .10 * fine[m] * (conv[m] > .05), 0, 1); v = 1 + M['var'] * (.55 * big[m] + .45 * fine[m]) * .6
        c = base * v[:, None]; c = c * (1 - dirt[:, None]) + cav * dirt[:, None]; c = c * (1 - wear[:, None] * .8) + edge * wear[:, None] * .8; return c, np.clip(M['rough'] + (M['rcav'] - M['rough']) * dirt - .10 * wear + .05 * big[m] + .03 * fine[m], .08, 1), M['metal'] * (1 - .35 * dirt)
    for i, p in enumerate(parts):
        m = mk == i + 1
        if not m.any(): continue
        if p['mat'] in mats: c, r, e = paint(mats[p['mat']], m)
        else: c, r, e = p['paint'](dict(img=img[m], ao=ao[m], h=h[m], conv=conv[m], big=big[m], fine=fine[m], trim=trim[m], pos=pos[m] if pos is not None else None))
        if p.get('trim') and trim[m].max() > .02: c2, r2, e2 = paint(mats[p['trim']], m); t = sstep01(trim[m] * 1.6 - .2); c = c * (1 - t[:, None]) + c2 * t[:, None]; r = r * (1 - t) + r2 * t; e = e * (1 - t) + e2 * t
        q = hole[m]; alb[m] = c * (1 - q[:, None] * .96); ro[m] = r * (1 - q) + q; me[m] = e * (1 - q)
    f = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); nn = n * 2 - 1; nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6); return f(alb), ((nn * .5 + .5) * 255 + .5).astype(np.uint8), np.stack([f(.14 + .86 * ao), f(ro), f(me)], -1)
def sstep01(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
