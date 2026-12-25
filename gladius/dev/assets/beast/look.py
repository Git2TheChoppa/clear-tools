# Clay renders for judging shapes: views(meshes, out, [(yaw, pitch, target, width)], ...) puts several views side by side in one picture.
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..')]
import numpy as np, math
def scene(w, h, spp=16):
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = 3; s.render.threads_mode = 'FIXED'; s.render.threads = 4
    s.render.resolution_x, s.render.resolution_y = w, h; s.view_settings.view_transform = 'AgX'; wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; b = wd.node_tree.nodes['Background']; b.inputs[0].default_value = (.50, .56, .68, 1); b.inputs[1].default_value = .75
    return s
def light(rot, e, c, name='l'):
    import bpy; l = bpy.data.lights.new(name, 'SUN'); l.energy = e; l.angle = .12; l.color = c; o = bpy.data.objects.new(name, l); o.rotation_euler = [math.radians(a) for a in rot]; bpy.context.scene.collection.objects.link(o); return o
def mesh(v, f, color=(.62, .50, .38), col=None, rough=.6, smooth=True, at=(0, 0, 0), name='m', both=False):
    import bpy; v = np.asarray(v, float); f = np.asarray(f)
    if both:  # the other half, sewn to this one in the middle
        n = len(v); mid = np.abs(v[:, 0]) < 1e-7; to = np.where(mid, np.arange(n), np.cumsum(~mid) - 1 + n); w = v[~mid] * [-1, 1, 1]; f = np.concatenate([f, to[f][:, ::-1]]); v = np.concatenate([v, w]); col = None if col is None else np.concatenate([col, col[~mid]])
    b = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me = bpy.data.meshes.new(name); me.vertices.add(len(b)); me.vertices.foreach_set('co', b.astype(np.float32).ravel()); k = f.shape[1]; me.loops.add(len(f) * k); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * k, k, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(f), k, np.int32)); me.update(calc_edges=True)
    if smooth: me.shade_smooth()
    ob = bpy.data.objects.new(name, me); ob.location = (at[0], -at[2], at[1]); bpy.context.scene.collection.objects.link(ob); m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = rough; p.inputs['Base Color'].default_value = (*color, 1)
    if col is not None: a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(v), 4), np.float32); c[:, :3] = col; a.data.foreach_set('color', c.ravel()); n = nt.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'; nt.links.new(n.outputs[0], p.inputs['Base Color'])
    me.materials.append(m); return ob
def shoot(out, views, w=700, h=560, cols=2, persp=True):  # views: (yaw, pitch, target, width of the picture in metres at the target)
    import bpy; from mathutils import Vector; from PIL import Image; s = bpy.context.scene; ims = []; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; s.render.resolution_x, s.render.resolution_y = w, h
    keys = [x for x in bpy.data.objects if x.type == 'LIGHT']; rel = [x.rotation_euler.z for x in keys]
    for i, (ya, pi, t, wide) in enumerate(views):
        c.angle = math.radians(24 if persp else 2); c.sensor_fit = 'HORIZONTAL'; dist = wide / 2 / math.tan(c.angle / 2); a, b = math.radians(ya), math.radians(pi); t = Vector((t[0], -t[2], t[1])); d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))) * dist; o.location = t + d; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        for k, r in zip(keys, rel): k.rotation_euler.z = r + a
        s.render.filepath = os.path.abspath(out) + '.v%d.png' % i; bpy.ops.render.render(write_still=True); ims.append(Image.open(s.render.filepath).convert('RGB')); os.remove(s.render.filepath)
    rows = (len(ims) + cols - 1) // cols; S = Image.new('RGB', (w * cols, h * rows)); [S.paste(im, (i % cols * w, i // cols * h)) for i, im in enumerate(ims)]; S.save(out)
def studio(w=700, h=560, spp=14): s = scene(w, h, spp); light((48, 0, 42), 3.6, (1, .95, .86)); light((60, 0, 205), 2.2, (.75, .85, 1)); return s
def floor(y=0, c=(.45, .38, .30)): mesh([(-9, y, -9), (9, y, -9), (9, y, 9), (-9, y, 9)], [[0, 3, 2, 1]], c, smooth=False, name='floor')
