# the golden palm of the Games: a frond of folded leaves, polished gold, silk ribbon. python palm.py <out.png> <w> <h> <samples>
import bpy, sys, math, random
from mathutils import Vector
out, W, H, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; random.seed(4)
def rib(t): return Vector((0.40 * max(t, 0) ** 2.1, 0, 1.32 * t))
def tang(t): e = 0.004; return (rib(t + e) - rib(t - e)).normalized()
def mesh(name, V, F, mat, solid=0, sub=0):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in V], [], F); m.update(); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); o.data.materials.append(mat)
    for p in m.polygons: p.use_smooth = True
    if solid: s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = solid; s.offset = 0
    if sub: s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = sub
    return o
def mat(name, col, metal, rough, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    for n, v in k.items():
        if n in b.inputs: b.inputs[n].default_value = v
    return m
gold = mat('gold', (1.0, 0.63, 0.19), 1, 0.2); deep = mat('deep', (0.95, 0.52, 0.13), 1, 0.3); red = mat('red', (0.60, 0.006, 0.010), 0, 0.5, **{'Specular IOR Level': 0.25})
# the rib
V, F, N, S = [], [], 60, 10
for i in range(N + 1):
    t = -0.24 + 1.235 * i / N; c = rib(t) if t > 0 else Vector((0, 0, 1.32 * t)); r = 0.0185 * (1 - 0.82 * max(0, t)) + (0.004 if t < -0.2 else 0); T = tang(max(t, 0.01)); U = Vector((0, 1, 0)); X = U.cross(T).normalized()
    for s in range(S): a = s / S * math.tau; V.append(c + X * math.cos(a) * r + U * math.sin(a) * r)
for i in range(N):
    for s in range(S): a, b = i * S + s, i * S + (s + 1) % S; F.append((a, b, b + S, a + S))
F.append(tuple(range(S))); F.append(tuple(N * S + s for s in reversed(range(S)))); mesh('rib', V, F, deep)
# the leaves: folded along the middle, long and narrow, bending down towards the tip
def leaf(t, side, L, ang, w, lift):
    p0, T = rib(t), tang(t); X = Vector((T.z, 0, -T.x)) * side; d0 = (T * math.cos(ang) + X * math.sin(ang)).normalized(); n = 9; V, F, p, d = [], [], p0.copy(), d0.copy()
    for i in range(n + 1):
        s = i / n; wd = w * (math.sin(math.pi * min(1, 0.14 + 0.86 * s ** 0.62)) ** 0.8 if s < 1 else 0.0) + 0.0006; b = Vector((d.z, 0, -d.x)); y = -lift * s * s * L - 0.004
        c = p + Vector((0, y, 0)); fold = Vector((0, 0.52 * wd, 0)); V += [c + b * wd - fold, c + fold * 0.9, c - b * wd - fold]
        d = (d + Vector((0, 0, -0.030 - 0.02 * s))).normalized(); p = p + d * (L / n)
    for i in range(n): k = i * 3; F += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
    mesh('leaf', V, F, gold, 0.0022, 1)
K = 16
for i in range(K):
    for side in (1, -1):
        t = 0.13 + 0.85 * ((i + (0.45 if side < 0 else 0)) / K) ** 0.96; e = math.sin(math.pi * (0.20 + 0.70 * t)); L = 0.60 * e ** 1.05 + 0.05; ang = math.radians(57 - 39 * t ** 1.15 + random.uniform(-1.6, 1.6)); leaf(t, side, L * random.uniform(0.96, 1.03), ang, 0.0385 * (0.55 + 0.6 * e), 0.10 * side * 0.4 + random.uniform(-0.05, 0.05))
leaf(0.985, 1, 0.25, 0.03, 0.026, 0)
# the ribbon: two turns, a bow, two tails
def strip(f, n, w, name):
    V, F = [], []
    for i in range(n + 1): c, b = f(i / n); b = b.normalized(); V += [c - b * w, c, c + b * w]; V[-2] = c + Vector((0, -0.004, 0))
    for i in range(n): k = i * 3; F += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
    mesh(name, V, F, red, 0.003, 1)
z0 = 0.035
for y in (-0.022, 0.02): strip(lambda u, y=y: (Vector((math.cos(u * math.tau) * 0.031, math.sin(u * math.tau) * 0.031, z0 + y + 0.006 * math.sin(u * math.tau))), Vector((0, 0, 1))), 24, 0.021, 'turn')
for s in (1, -1):
    strip(lambda u, s=s: (Vector((s * (0.015 + 0.18 * math.sin(math.pi * u) ** 0.8 * (0.62 + 0.38 * math.cos(math.pi * (u - 0.35)))), -0.03 - 0.035 * math.sin(math.pi * u), z0 + 0.075 * math.sin(math.tau * u) + 0.03 * math.sin(math.pi * u))), Vector((0.1 * s, 0.9, 0.35))), 22, 0.030, 'bow')
    def tail(u, s=s):
        x = s * (0.012 + 0.16 * u + 0.022 * math.sin(u * 6.5 + (0.6 if s > 0 else 0)))
        z = z0 - 0.02 - (0.36 if s > 0 else 0.30) * u
        return Vector((x, -0.036 - 0.03 * math.sin(u * 5.2 + s), z)), Vector((0.82, 0.35 * math.cos(u * 6 + s), 0.32 * s))
    strip(tail, 26, 0.030, 'tail')
strip(lambda u: (Vector((math.cos(math.pi * u + math.pi) * 0.024, -0.045 - 0.012 * math.sin(math.pi * u), z0)), Vector((0, 0.05, 1))), 10, 0.030, 'knot')
# light: a big soft window, a strip on the other side, fire behind, and a dark room for the gold to mirror
def area(loc, size, e, col, sy=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = col; l.size = size
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector((0.18, 0, 0.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
area((-2.2, -2.4, 2.6), 1.5, 95, (1, 0.93, 0.80)); area((2.6, -1.6, 0.9), 0.35, 60, (1, 0.72, 0.42), 2.6); area((0.4, 2.6, 2.2), 1.6, 120, (1, 0.80, 0.50)); area((0.2, -3.2, -1.2), 1.8, 16, (1, 0.55, 0.35))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; g = nt.nodes.new('ShaderNodeTexGradient'); m = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); r = nt.nodes.new('ShaderNodeValToRGB'); m.inputs['Rotation'].default_value = (0, math.radians(90), 0); m.inputs['Location'].default_value = (0.5, 0, 0); m.inputs['Scale'].default_value = (0.5, 0.5, 0.5)
nt.links.new(tc.outputs['Generated'], m.inputs[0]); nt.links.new(m.outputs[0], g.inputs[0]); nt.links.new(g.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], bg.inputs[0]); e = r.color_ramp.elements; e[0].position = 0.25; e[0].color = (0.30, 0.17, 0.08, 1); e[1].position = 0.75; e[1].color = (0.05, 0.018, 0.012, 1); bg.inputs[1].default_value = 0.8
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.98; co = bpy.data.objects.new('c', cam); co.location = (0.13, -5, 0.60); co.rotation_euler = (math.radians(90), 0, 0); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3; sc.view_settings.view_transform = 'Filmic'; sc.view_settings.look = 'Medium High Contrast'; sc.view_settings.exposure = 0.6
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
