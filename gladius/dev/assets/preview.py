# Quick Cycles preview renders of meshes. render(objs, out, ...) with objs = [dict(v, f, color|vcol|image+uv+uvloops, rough, metal, smooth)]
import bpy, math, numpy as np
from mathutils import Vector, Matrix
def reset(w=640, h=900, samples=24, sky=(0.32, 0.36, 0.44), key=4.0, transparent=False):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.film_transparent = transparent; s.view_settings.view_transform = 'AgX'; s.render.threads_mode = 'AUTO'
    wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (*sky, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    for n, rot, e, c in (('key', (52, 0, 38), key, (1, .93, .82)), ('rim', (64, 0, 205), key * .9, (.75, .85, 1))):
        l = bpy.data.lights.new(n, 'SUN'); l.energy = e; l.angle = 0.08; l.color = c; o = bpy.data.objects.new(n, l); o.rotation_euler = [math.radians(a) for a in rot]; s.collection.objects.link(o)
    return s
def add(o):  # game space (+Y up, +Z front) -> blender (+Z up, -Y front)
    v = np.asarray(o['v'], float); b = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me = bpy.data.meshes.new('m'); me.from_pydata(b.tolist(), [], [list(map(int, f)) for f in o['f']]); me.validate(); me.update()
    ob = bpy.data.objects.new(o.get('name', 'm'), me); bpy.context.scene.collection.objects.link(ob); m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = o.get('rough', .55); p.inputs['Metallic'].default_value = o.get('metal', 0)
    if o.get('vcol') is not None:
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(v), 4)); c[:, :3] = o['vcol']; at.data.foreach_set('color', c.ravel()); n = nt.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'; nt.links.new(n.outputs[0], p.inputs['Base Color'])
    elif o.get('image'):
        uvl = me.uv_layers.new(name='UV'); loops = np.concatenate([o['uv'][u] for u in o['uvloops']]); uvl.data.foreach_set('uv', loops.ravel()); n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(o['image']); nt.links.new(n.outputs[0], p.inputs['Base Color'])
        if o.get('orm'):  # ambient occlusion, roughness, metalness in one picture
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(o['orm']); t.image.colorspace_settings.name = 'Non-Color'; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs[0], sp.inputs[0]); b_ = [x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'][0]; nt.links.new(sp.outputs[1], b_.inputs['Roughness']); nt.links.new(sp.outputs[2], b_.inputs['Metallic'])
        if o.get('normal'): t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(o['normal']); t.image.colorspace_settings.name = 'Non-Color'; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], p.inputs['Normal'])
    else: p.inputs['Base Color'].default_value = (*o.get('color', (.75, .52, .38)), 1)
    if o.get('smooth', True): me.shade_smooth()
    me.materials.append(m); return ob
def shot(out, target=(0, .95, 0), dist=4.2, yaw=25, pitch=6, fov=26):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.angle = math.radians(fov); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    ya, pi = math.radians(yaw), math.radians(pitch); t = Vector((target[0], -target[2], target[1])); d = Vector((math.sin(ya) * math.cos(pi), -math.cos(ya) * math.cos(pi), math.sin(pi))) * dist
    o.location = t + d; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = out; bpy.ops.render.render(write_still=True)
