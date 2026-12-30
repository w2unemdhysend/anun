"""What frame.py needs Blender for: thinning a skin, unwrapping it, the light in its corners, and pictures to look at.

blender -b --factory-startup -P thin.py -- thin RAW.npz OUT.npz FACES HALF
blender -b --factory-startup -P thin.py -- flat CUT.npz OUT.npz FACES
blender -b --factory-startup -P thin.py -- light MESH.npz OUT.png SIDE
blender -b --factory-startup -P thin.py -- view DIR NAME STANCE.npz OUT.png [clay|full] [LOD] [HIDE] [TURNS] [WIDE]
"""
import math
import pathlib
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
import kit
import plates_blender as B


def poly(name, p, f):
    me = bpy.data.meshes.new(name)
    me.from_pydata(p.astype(float).tolist(), [], f.tolist())
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    return ob


def tris(me):
    me.calc_loop_triangles()
    f = np.zeros(len(me.loop_triangles) * 3, np.int32)
    l = np.zeros(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', f)
    me.loop_triangles.foreach_get('loops', l)
    p = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', p)
    return p.reshape(-1, 3), f.reshape(-1, 3), l.reshape(-1, 3)


def collapse(ob, faces, group=None, factor=2.0):
    m = ob.modifiers.new('d', 'DECIMATE')
    now = sum(len(q.vertices) - 2 for q in ob.data.polygons)
    m.ratio = min(1.0, faces / max(1, now))
    m.use_collapse_triangulate = True
    if group:
        m.vertex_group = group
        m.vertex_group_factor = factor
        m.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')


def thin(where, out, faces, half):
    d = np.load(where)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ob = poly('skin', d['p'], d['f'])
    g = ob.vertex_groups.new(name='keep')
    keep = d['keep']
    for k in np.unique(np.round(keep, 2)):
        g.add(np.flatnonzero(np.round(keep, 2) == k).tolist(), float(k), 'REPLACE')
    if int(half):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
        bm.to_mesh(ob.data)
        bm.free()
    # In two goes, so that the group counts for the finer half of it.
    collapse(ob, max(int(faces) * 5, 6000))
    collapse(ob, int(faces), 'keep', 4.0)
    p, f, _ = tris(ob.data)
    if int(half):
        # The rim is what has a side with one triangle only.
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
        u, c = np.unique(e, axis=0, return_counts=True)
        rim = np.unique(u[c == 1])
        rim = rim[np.abs(p[rim, 0]) < 0.02]
        p[rim, 0] = 0
    np.savez(out, p=p, f=f)


def flat(where, out, faces):
    d = np.load(where)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ob = poly('skin', d['p'], d['f'])
    me = ob.data
    label = d['label']
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    for e in bm.edges:
        k = [label[f.index] for f in e.link_faces]
        e.seam = len(k) == 2 and bool(k[0] != k[1])
    bm.to_mesh(me)
    bm.free()
    me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.004)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.006, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    # Everything into the square, however it was packed.
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    uv = (uv - uv.min(0)) / (uv.max(0) - uv.min(0)).max() * 0.992 + 0.004
    me.uv_layers[0].data.foreach_set('uv', uv.ravel())
    got = {}
    for k in range(2):
        if k:
            collapse(ob, int(faces))
        p, f, l = tris(ob.data)
        uv = np.zeros(len(ob.data.loops) * 2, np.float32)
        ob.data.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)[l].reshape(-1, 2)
        key = np.concatenate([f.reshape(-1, 1).astype(np.float64), np.round(uv * 8192)], 1)
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        got[f'p{k}'], got[f'uv{k}'], got[f'f{k}'] = p[f.reshape(-1)[first]], np.clip(uv[first], 0, 1), back.reshape(-1, 3).astype(np.int32)
    np.savez(out, **got)


def light(where, out, side):
    d = np.load(where)
    kit.fresh(48, (64, 64))
    s = bpy.context.scene
    tri, own = d['tri'], d['first'][d['tri'][:, 0]]
    ob = B.mesh('own', d['p'], tri[own], d['t'], d['n'])
    if (~own).any():
        B.mesh('others', d['p'], tri[~own])
    mat = bpy.data.materials.new('t')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    mat.node_tree.nodes.active = node
    image = node.image = bpy.data.images.new('light', int(side), int(side), alpha=False, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    image.generated_color = (1, 1, 1, 1)
    ob.data.materials.append(mat)
    s.world.light_settings.distance = float(d['far'])
    s.cycles.use_denoising = False
    s.cycles.samples = 64
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', margin=8, use_clear=False)
    image.file_format = 'PNG'
    image.save(filepath=str(out))


def view(folder, name, stance, out, how='full', lod='0', hide='0', turns='90,0,-40,180', wide=''):
    folder = pathlib.Path(folder)
    head, lods = B.unpack(folder / f'{name}.bin')
    p, n, j, t, f, g, b, k = lods[min(int(lod), len(lods) - 1)]
    st = np.load(stance)
    m = dict(zip(st['names'].tolist(), st['m']))
    m = np.stack([m[q] for q in head['joints']]).astype(np.float32)
    go = lambda w: np.einsum('nij,nj->ni', m[w][:, :3, :3], p) + m[w][:, :3, 3]
    up = lambda w: np.einsum('nij,nj->ni', m[w][:, :3, :3], n)
    q, w = go(j) * (1 - k[:, None]) + go(b) * k[:, None], up(j) * (1 - k[:, None]) + up(b) * k[:, None]
    keep = np.array([not (int(hide) >> i) & 1 or i == 0 for i in range(8)])[g[f[:, 0]]]
    f = f[keep]
    kit.fresh(48, (2000, 1120))
    s = bpy.context.scene
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.15, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    if how == 'clay':
        mat = kit.Nodes('clay').set(color=(0.30, 0.28, 0.26, 1), rough=0.6)
    else:
        mat = B.stuff(folder, name)
    list_ = [float(x) for x in turns.split(',')]
    x = 0.0
    top = float(q[:, 2].max())
    row = []
    for a in list_:
        r = np.array(Matrix.Rotation(math.radians(a), 3, 'Z'), np.float32)
        q2 = q @ r.T
        lo, hi = float(q2[:, 0].min()), float(q2[:, 0].max())
        row.append((r, q2, x - lo))
        x += hi - lo + 0.12 * top
    total = x - 0.12 * top
    for r, q2, o in row:
        ob = B.mesh(name, q2 + np.array([o - total / 2, 0, 0], np.float32), f, t, w @ r.T)
        ob.data.materials.append(mat)
    bpy.ops.mesh.primitive_plane_add(size=80)
    bpy.context.object.data.materials.append(kit.Nodes('floor').set(color=(0.055, 0.055, 0.058, 1), rough=0.8))
    z = top / 1.9
    power = z * z
    kit.lamp('AREA', (-3.5 * z, -4.5 * z, 4.6 * z), (0, 0, 1.0 * z), 420 * power, (1.0, 0.86, 0.70), 1.2 * z)
    kit.lamp('AREA', (4.5 * z, -2.0 * z, 3.0 * z), (0, 0, 1.0 * z), 160 * power, (0.62, 0.76, 1.0), 2.0 * z)
    kit.lamp('AREA', (0, 5 * z, 4.0 * z), (0, 0, 1.2 * z), 300 * power, (0.75, 0.85, 1.0), 2.0 * z)
    ratio = 2000 / 1120
    size = float(wide) if wide else max(total * 1.04, top * 1.15 * ratio)
    s.render.resolution_y = int(min(1120, max(420, 2000 * top * 1.2 / size)))
    kit.camera((0, -20 * z, top * 0.5 + 1.6 * z), (0, 0, top * 0.49), 50, ortho=size)
    s.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)



def strip(folder, name, poses, out, turn='90', gap='0.2', lod='0', wide='', rise='0', how='full', cols='0'):
    """Many moments of one movement side by side, on the ground of the game. poses: a json of [{joints: {name: twelve numbers}, high, x, z}]."""
    import json
    folder = pathlib.Path(folder)
    head, lods = B.unpack(folder / f'{name}.bin')
    p, n, j, t, f, g, b, k = lods[min(int(lod), len(lods) - 1)]
    kit.fresh(32, (2000, 1120))
    s = bpy.context.scene
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.13, 0.15, 0.19, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    mat = kit.Nodes('clay').set(color=(0.30, 0.28, 0.26, 1), rough=0.6) if how == 'clay' else B.stuff(folder, name)
    C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], np.float32)
    r = np.array(Matrix.Rotation(math.radians(float(turn)), 3, 'Z'), np.float32)
    ready, tops = [], []
    for q in json.load(open(poses)):
        m = []
        for name_ in head['joints']:
            a = np.array(q['joints'].get(name_) or q['joints']['s1'], np.float32).reshape(3, 4)
            m.append(np.concatenate([C @ a[:, :3] @ C.T, (C @ a[:, 3])[:, None]], 1))
        m = np.stack(m)
        go = lambda w: np.einsum('nij,nj->ni', m[w][:, :3, :3], p) + m[w][:, :3, 3]
        up = lambda w: np.einsum('nij,nj->ni', m[w][:, :3, :3], n)
        v = (go(j) * (1 - k[:, None]) + go(b) * k[:, None]) @ r.T
        v[:, 2] += q.get('high', 0)
        ready.append((v, (up(j) * (1 - k[:, None]) + up(b) * k[:, None]) @ r.T))
    many = int(cols) or len(ready)
    rows = -(-len(ready) // many)
    top = max(float(v[:, 2].max()) for v, _ in ready)
    total = 0.0
    for row in range(rows):
        x = 0.0
        for v, w in ready[row * many:(row + 1) * many]:
            lo, hi = float(v[:, 0].min()), float(v[:, 0].max())
            ob = B.mesh(name, v + np.array([x - lo, row * 1.0, (rows - 1 - row) * top * 1.12], np.float32), f, t, w)
            ob.data.materials.append(mat)
            x += hi - lo + float(gap)
        total = max(total, x - float(gap))
        bpy.ops.mesh.primitive_plane_add(size=1, location=(total / 2, row * 1.0, (rows - 1 - row) * top * 1.12))
        o = bpy.context.object
        o.scale = (total * 2, 0.98 if rows > 1 else 40, 1)
        o.data.materials.append(kit.Nodes('floor').set(color=(0.06, 0.06, 0.063, 1), rough=0.8))
    high = top * 1.12 * rows
    z = high / 1.9
    mid = total / 2
    kit.lamp('SUN', (mid - 5, -8, 9), (mid, 0, 0), 3.0, (1.0, 0.9, 0.78), 0.1)
    kit.lamp('AREA', (mid, -9 * z, 3.0 * z), (mid, 0, high / 2), 260 * max(z, total / 4) ** 2, (0.7, 0.82, 1.0), 3.0 * z)
    size = float(wide) if wide else total * 1.03
    s.render.resolution_y = int(min(1300, max(300, 2000 * high * 1.08 / size)))
    kit.camera((mid, -20 * z, high * 0.5 + float(rise) * z), (mid, 0, high * 0.48), 50, ortho=max(size, high * 1.08 * 2000 / s.render.resolution_y) if s.render.resolution_y >= 1300 else size)
    s.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    what, *rest = sys.argv[sys.argv.index('--') + 1:]
    dict(thin=thin, flat=flat, light=light, view=view, strip=strip)[what](*rest)
    print('DONE')
