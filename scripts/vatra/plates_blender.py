"""What plates.py needs Blender for: how much light reaches every dot, and pictures to look at.

blender -b --factory-startup -P plates_blender.py -- light MESH.npz OUT.png SIDE
blender -b --factory-startup -P plates_blender.py -- view DIR NAME OUT.png [POSE] [WEAPON DIR/NAME]
"""
import gzip
import json
import math
import os
import pathlib
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import kit
import rig

#: Arms away from the body, legs apart: nothing that will move throws a shadow into the picture.
SPREAD = dict(hand_r=(-0.66, -0.10, 1.02), hand_l=(0.66, -0.10, 1.02), foot_r=(-0.19, 0, 0), foot_l=(0.19, 0, 0), elbow_r=(-0.3, 0.9, 0.0), elbow_l=(0.3, 0.9, 0.0))


def stands(settings, size=None):
    """The joints of a pose, those of cloth and those that share a space with their neighbour, too."""
    kw = {**settings}
    stick = kw.pop('weapon', None)
    if stick:
        kw['weapon'] = rig.stick(*stick)
    m = rig.joints(rig.Pose(**kw), size or {})
    s = {**rig.MAN, **(size or {})}
    T = Matrix.Translation
    m['waist'] = m['chest'] @ T((0, 0, -s['waist']))
    m['neck'] = m['head'] @ T((0, 0.01, -s['neck']))
    for k in 'rl':
        m[f'sleeve_{k}'] = m[f'fore_{k}'] @ T((0, 0, s['ua']))
        m[f'knee_{k}'] = m[f'shin_{k}'] @ T((0, 0, s['thigh']))
        m[f'robe_{k}'] = m[f'hem_{k}'] = m['robe']
    for k in (1, 2, 3):
        m[f'cloak{k}'] = m['cloak']
    m['tab'] = m['tab1'] = m['hips'] @ T((0, 0, 0.08))
    m['tail'] = m['tail1'] = m['head'] @ T((0, 0.1, 0.16))
    if 'off' not in m:
        m['off'] = m['fore_l'] @ T((0, 0, -0.18))
    m.setdefault('weapon', m['hand_r'])
    m.setdefault('bow', m['hand_l'])
    m.setdefault('shaft', m['hand_r'])
    m.setdefault('heart', m['chest'] @ T((0, -0.02, -0.1)))
    return m


def mesh(name, p, tri, t=None, n=None):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', p.astype(np.float32).ravel())
    me.loops.add(tri.size)
    me.loops.foreach_set('vertex_index', tri.astype(np.int32).ravel())
    me.polygons.add(len(tri))
    me.polygons.foreach_set('loop_start', np.arange(0, tri.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    if t is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', np.stack([t[tri.ravel(), 0], 1 - t[tri.ravel(), 1]], 1).astype(np.float32).ravel())
    me.shade_smooth()
    if n is not None:
        me.normals_split_custom_set_from_vertices(n.astype(np.float32))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def posed(p, n, j, names, m):
    q, w = p.copy(), n.copy()
    for i, k in enumerate(names):
        a = np.array(m.get(str(k), Matrix.Identity(4)), np.float32)
        mine = j == i
        q[mine] = p[mine] @ a[:3, :3].T + a[:3, 3]
        w[mine] = n[mine] @ np.linalg.inv(a[:3, :3])
    return q, w


def light(where, out, side):
    d = np.load(where)
    kit.fresh(48, (64, 64))
    s = bpy.context.scene
    given = json.loads(str(d['pose']))
    m = stands({**SPREAD, **given.get('pose', {})}, given.get('size'))
    p, n = posed(d['p'], d['n'], d['j'], d['names'], m)
    tri, first = d['tri'], d['first']
    own = first[tri[:, 0]]
    ob = mesh('own', p, tri[own], d['t'], n)
    if (~own).any():
        mesh('others', p, tri[~own])
    mat = bpy.data.materials.new('t')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    mat.node_tree.nodes.active = node
    image = node.image = bpy.data.images.new('light', side, side, alpha=False, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    image.generated_color = (1, 1, 1, 1)
    ob.data.materials.append(mat)
    s.world.light_settings.distance = given.get('far', 0.30)
    s.cycles.use_denoising = False
    s.cycles.samples = 64
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', margin=8, use_clear=False)
    image.file_format = 'PNG'
    image.save(filepath=str(out))


def unpack(path):
    raw = gzip.decompress(pathlib.Path(path).read_bytes())
    long = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + long])
    lods, at = [], 4 + long
    for q in head['lods']:
        a = np.frombuffer(raw, dtype=[('p', '<i2', 3), ('j', 'u1'), ('b', 'u1'), ('n', 'i1', 3), ('k', 'u1'), ('t', '<u2', 2)], count=q['verts'], offset=at)
        at += q['verts'] * 16
        f = np.frombuffer(raw, dtype='<u2' if q['wide'] == 2 else '<u4', count=q['faces'] * 3, offset=at).reshape(-1, 3)
        at += math.ceil(q['faces'] * 3 * q['wide'] / 4) * 4
        p = a['p'].astype(np.float32) / 32767 * head['scale']
        n = a['n'].astype(np.float32) / 127
        lods.append((np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1), np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1), a['j'].copy(), a['t'].astype(np.float32) / 65535, f.astype(np.int32), a['k'] >> 5, a['b'].copy(), (a['k'] & 31).astype(np.float32) / 31))
    return head, lods


def stuff(folder, name):
    n = kit.Nodes(name)
    def picture(k, colour=False):
        q = n.add('ShaderNodeTexImage', image=bpy.data.images.load(str(folder / f'{name}-{k}.webp')))
        q.image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        return q
    c, w, m = picture('c', True), picture('n'), picture('m')
    parts = n.add('ShaderNodeSeparateColor', {0: m.outputs[0]})
    slope = n.add('ShaderNodeSeparateColor', {0: w.outputs[0]})
    # Blender counts the second slope upwards.
    up = n.add('ShaderNodeCombineColor', {0: slope.outputs[0], 1: n.math('SUBTRACT', 1.0, slope.outputs[1]), 2: 1.0})
    flat = n.add('ShaderNodeNormalMap', {'Color': up.outputs[0]})
    base = n.mix(0.55, c.outputs[0], slope.outputs[2], 'MULTIPLY')
    return n.set(color=base, rough=parts.outputs[0], metal=parts.outputs[1], normal=flat.outputs[0], glow=c.outputs[0], power=n.math('MULTIPLY', parts.outputs[2], 3.0), alpha=c.outputs[1])


POSES = {
    'stand': dict(hand_r=(-0.40, -0.16, 0.93), hand_l=(0.40, -0.13, 0.93), foot_r=(-0.17, 0.04, 0), foot_l=(0.16, -0.10, 0), hips=(0, 0, 6), chest=(2, 0, -8), head=(0, 0, 6)),
    'hold': dict(weapon=((-0.36, -0.30, 1.02), (0.25, -0.35, 1.0)), grip=-0.36, foot_r=(-0.18, 0.10, 0), foot_l=(0.16, -0.14, 0), hips=(0, 0, 12), chest=(3, 0, -10), head=(0, 0, 4)),
}


def view(folder, name, out, pose='stand', others=(), size=(2000, 1080), hide=0, lod=0):
    # CLOSE=1: from the hips up.
    close = bool(os.environ.get('CLOSE'))
    folder = pathlib.Path(folder)
    kit.fresh(48, size)
    s = bpy.context.scene
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.15, 1)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    high, wide = 0.0, 0.68 if close else 1.08
    turns = (0, 140, 180, -40)
    for one in [name, *others]:
        head, lods = unpack(folder / f'{one}.bin')
        mat = stuff(folder, one)
        m = stands(POSES[pose], (head.get('size')))
        for i, turn in enumerate(turns):
            p, n, j, t, f, g, b, k = lods[min(lod, len(lods) - 1)]
            q, w = posed(p, n, j, head['joints'], m)
            q2, w2 = posed(p, n, b, head['joints'], m)
            q, w = q + (q2 - q) * k[:, None], w + (w2 - w) * k[:, None]
            keep = np.array([not (hide >> int(k)) & 1 or k == 0 for k in range(8)])[g[f[:, 0]]]
            r = np.array(Matrix.Rotation(math.radians(turn), 3, 'Z'), np.float32)
            ob = mesh(one, q @ r.T + np.array([(i - 1.5) * wide, 0, 0], np.float32), f[keep], t, w @ r.T)
            ob.data.materials.append(mat)
            high = max(high, float(q[:, 2].max()))
    bpy.ops.mesh.primitive_plane_add(size=40)
    floor = kit.Nodes('floor')
    bpy.context.object.data.materials.append(floor.set(color=(0.055, 0.055, 0.058, 1), rough=0.8))
    kit.lamp('AREA', (-3.5, -4.5, 4.6), (0, 0, 1.0), 330, (1.0, 0.80, 0.60), 1.2)
    kit.lamp('AREA', (4.5, -2.0, 3.0), (0, 0, 1.0), 90, (0.62, 0.76, 1.0), 2.0)
    kit.lamp('AREA', (0, 5, 4.0), (0, 0, 1.2), 260, (0.75, 0.85, 1.0), 2.0)
    k = size[0] / size[1]
    mid = high - wide * 2.0 / k if close else high * 0.49
    kit.camera((0, -9.5, mid + 0.45), (0, 0, mid), 50, ortho=wide * 4.0 if close else max(wide * 4.0, high * 1.08 * k))
    s.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


def row(folder, names, out, size=(2000, 1000), wide=0.85, gap=0.0):
    """Things beside each other, turned a little: for weapons."""
    folder = pathlib.Path(folder)
    kit.fresh(48, size)
    s = bpy.context.scene
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.15, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    lo, hi = 9.0, -9.0
    for i, one in enumerate(names):
        head, lods = unpack(folder / f'{one}.bin')
        p, n, j, t, f, g, b, k = lods[0]
        r = np.array(Matrix.Rotation(math.radians(-32), 3, 'Z'), np.float32)
        q = p @ r.T
        lo, hi = min(lo, float(q[:, 2].min())), max(hi, float(q[:, 2].max()))
        ob = mesh(one, q + np.array([(i - (len(names) - 1) / 2) * wide, 0, 0], np.float32), f, t, n @ r.T)
        ob.data.materials.append(stuff(folder, one))
    kit.lamp('AREA', (-3.5, -4.5, 3.6), (0, 0, 0.3), 330, (1.0, 0.80, 0.60), 1.2)
    kit.lamp('AREA', (4.5, -2.0, 2.0), (0, 0, 0.3), 110, (0.62, 0.76, 1.0), 2.0)
    kit.lamp('AREA', (0, 5, 3.0), (0, 0, 0.4), 260, (0.75, 0.85, 1.0), 2.0)
    mid = (lo + hi) / 2
    kit.camera((0, -9, mid + 0.6), (0, 0, mid), 50, ortho=max(wide * len(names), (hi - lo) * 1.06 * size[0] / size[1]))
    s.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    what, *rest = sys.argv[sys.argv.index('--') + 1:]
    if what == 'light':
        light(rest[0], rest[1], int(rest[2]))
    elif what == 'row':
        row(rest[0], rest[1].split(','), rest[2], wide=float(rest[3]) if len(rest) > 3 else 0.85)
    else:
        view(rest[0], rest[1], rest[2], *(rest[3:4] or ['stand']), others=rest[4].split(',') if len(rest) > 4 and rest[4] else (), hide=int(rest[5]) if len(rest) > 5 else 0, lod=int(rest[6]) if len(rest) > 6 else 0)
