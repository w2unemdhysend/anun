"""Pictures of the carved parts as the game gets them: the thin mesh with its baked pictures, its levels side by side, from the
shoulder and from above.

blender -b --factory-startup -P kits_look.py -- FOLDER OUT NAME ...   (NAME+NAME: side by side in one picture)
"""
import math
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import bpy
import numpy as np
from mathutils import Matrix, Vector

import kits_core as core

WALLS = pathlib.Path(__file__).resolve().parents[2] / 'public/textures/vatra'
f32 = np.float32


def picture(px, name):
    h, w = px.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    out = np.ones((h, w, 4), f32)
    out[:, :, :3] = px[::-1].astype(f32) / 65535
    img.pixels.foreach_set(out.ravel())
    img.update()
    return img


def material(kind, normal=None, more=None):
    m = bpy.data.materials.new(core.MATS[kind])
    m.use_nodes = True
    t = m.node_tree
    new, join = t.nodes.new, t.links.new
    b = t.nodes['Principled BSDF']

    def math_(op, a, c):
        n = new('ShaderNodeMath')
        n.operation, n.use_clamp = op, True
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                join(v, n.inputs[i])
        return n.outputs[0]

    def mix(f, a, c, how='MIX'):
        n = new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', how
        for i, v in ((0, f), (6, a), (7, c)):
            if isinstance(v, (int, float, tuple)):
                n.inputs[i].default_value = v
            else:
                join(v, n.inputs[i])
        return n.outputs[2]

    folder = {core.TRIM: 'trim-slate', core.LEAF: 'trim-slate', core.ROUGH: 'slate-wall', core.WOOD: 'trim-slate', core.CUT: 'slate-wall'}.get(kind)
    occ, wear = new('ShaderNodeAttribute'), new('ShaderNodeAttribute')
    occ.attribute_name, wear.attribute_name = 'occ', 'wear'
    o, w = occ.outputs['Fac'], wear.outputs['Fac']
    crack = 0.0
    if more:
        n, s = new('ShaderNodeTexImage'), new('ShaderNodeSeparateColor')
        n.image = more
        join(n.outputs[0], s.inputs[0])
        o, w, crack = s.outputs[0], s.outputs[1], s.outputs[2]
    if folder and (WALLS / folder / 'albedo.webp').exists():
        co, mp = new('ShaderNodeTexCoord'), new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (0.42, 0.42, 0.42)
        join(co.outputs['Object'], mp.inputs[0])
        got = {}
        for k in ('albedo', 'roughness', 'normal'):
            n = new('ShaderNodeTexImage')
            n.image = bpy.data.images.load(str(WALLS / folder / f'{k}.webp'), check_existing=True)
            n.image.colorspace_settings.name = 'sRGB' if k == 'albedo' else 'Non-Color'
            n.projection, n.projection_blend = 'BOX', 0.25
            join(mp.outputs[0], n.inputs[0])
            got[k] = n.outputs[0]
        base = mix(1.0, got['albedo'], (1.5, 1.42, 1.3, 1) if kind != core.WOOD else (1.2, 0.62, 0.32, 1), 'MULTIPLY')
        base = mix(math_('MULTIPLY', w, 0.5), base, (0.30, 0.285, 0.26, 1))
        base = mix(math_('MULTIPLY', crack, 0.75), base, (0.010, 0.010, 0.012, 1))
        join(got['roughness'], b.inputs['Roughness'])
    else:
        tone = {core.GOLD: ((0.55, 0.33, 0.10, 1), 0.36, 1.0), core.IRON: ((0.05, 0.047, 0.045, 1), 0.5, 1.0), core.DARK: ((0.006, 0.006, 0.007, 1), 0.9, 0.0), core.GLOW: ((1, 0.35, 0.06, 1), 0.6, 0.0)}.get(kind, ((0.12, 0.12, 0.12, 1), 0.8, 0))
        base = mix(crack, tone[0], (0.03, 0.022, 0.014, 1)) if kind == core.GOLD else mix(math_('MULTIPLY', w, 0.6), tone[0], tuple(min(1, 3 * v) for v in tone[0][:3]) + (1,))
        b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = tone[1], tone[2]
        if kind == core.GLOW:
            b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = tone[0], 6
    base = mix(1.0, base, o, 'MULTIPLY')
    join(base, b.inputs['Base Color'])
    if normal:
        # Back from what the game calls up to what Blender calls up.
        n, s, c, nm = new('ShaderNodeTexImage'), new('ShaderNodeSeparateColor'), new('ShaderNodeCombineColor'), new('ShaderNodeNormalMap')
        n.image = normal
        nm.space = 'OBJECT'
        join(n.outputs[0], s.inputs[0])
        join(s.outputs[0], c.inputs[0])
        join(math_('SUBTRACT', 1.0, s.outputs[2]), c.inputs[1])
        join(s.outputs[1], c.inputs[2])
        join(c.outputs[0], nm.inputs['Color'])
        out = nm.outputs[0]
        if folder and 'normal' in got:
            bump = new('ShaderNodeBump')
            bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.22, 0.02
            join(got['albedo'], bump.inputs['Height'])
            join(out, bump.inputs['Normal'])
            out = bump.outputs[0]
        join(out, b.inputs['Normal'])
    return m


def thing(folder, name, level):
    d = np.load(folder / f'{name}.npz')
    level = min(level, max(int(k[1:]) for k in d.files if k[0] == 'p'))
    p, t, n, uv, mats = (d[f'{k}{level}'] for k in ('p', 't', 'n', 'uv', 'm'))
    me = bpy.data.meshes.new(f'{name}{level}')
    me.from_pydata(p.tolist(), [], t.tolist())
    me.uv_layers.new().data.foreach_set('uv', uv.ravel())
    for k, v in (('occ', d[f'o{level}']), ('wear', d[f'w{level}'])):
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(f32))
    normal = more = None
    if level == 0 and (folder / f'{name}-n.npy').exists():
        normal, more = picture(np.load(folder / f'{name}-n.npy'), name + 'n'), picture(np.load(folder / f'{name}-o.npy'), name + 'o')
    used = sorted(set(mats.tolist()))
    for k in used:
        me.materials.append(material(k, normal, more))
    me.polygons.foreach_set('material_index', np.array([used.index(v) for v in mats.tolist()], np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    me.normals_split_custom_set(n.tolist())
    me.update()
    return core.link(name, me), p.min(0), p.max(0)


def light(kind, at, to, power, colour, size):
    d = bpy.data.lights.new(kind, kind)
    d.energy, d.color = power, colour
    if kind == 'AREA':
        d.size = size
    elif kind == 'SUN':
        d.angle = size
    else:
        d.shadow_soft_size = size
    ob = bpy.data.objects.new(kind, d)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)


def look(folder, out, names):
    s = core.setup()
    s.render.resolution_x, s.render.resolution_y = 1800, 1000
    s.cycles.samples, s.cycles.use_denoising = 48, True
    s.view_settings.view_transform, s.view_settings.exposure = 'AgX', 0.6
    x, tall, deep = 0.0, 0.0, 0.0
    for name in names:
        for level in ((0, 1, 2) if len(names) == 1 else (0,)):
            ob, lo, hi = thing(folder, name, level)
            ob.location.x = x - lo[0]
            x += hi[0] - lo[0] + 0.25 * (hi[2] - lo[2]) + 0.15
            tall, deep = max(tall, hi[2]), max(deep, hi[1] - lo[1])
    wide = x
    bpy.ops.mesh.primitive_plane_add(size=80)
    floor = bpy.context.object
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.035, 0.036, 0.04, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
    floor.data.materials.append(m)
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.14, 0.22, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    r = max(wide, tall * 1.5)
    mid = Vector((wide / 2 - 0.1, 0, tall / 2))
    light('AREA', (mid.x + r * 0.9, -r * 0.9, tall * 1.6), mid, 32 * r * r, (1.0, 0.62, 0.30), r * 0.25)
    light('AREA', (mid.x - r * 1.0, -r * 0.5, tall * 1.9), mid, 16 * r * r, (0.55, 0.70, 1.0), r * 0.3)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = 60
    far = max(wide / (36 / 60) , tall / (20 / 60)) * 1.08 + deep
    for view, way in (('a', Vector((0.10, -1, 0.16))), ('b', Vector((0.0, -0.75, 1.0)))):
        cam.location = mid + way.normalized() * far
        cam.rotation_euler = (mid - cam.location).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = str(out / f"{'+'.join(names)}-{view}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    folder, out, *names = sys.argv[sys.argv.index('--') + 1:]
    pathlib.Path(out).mkdir(parents=True, exist_ok=True)
    for name in names:
        look(pathlib.Path(folder), pathlib.Path(out), name.split('+'))
