"""What skin.py needs Blender for: how much light reaches every dot of a body at rest, and pictures to look at.

blender -b --factory-startup -P eyes.py -- light MESH.npz OUT.png SIDE
blender -b --factory-startup -P eyes.py -- view DIR NAME OUT.png [form|worn] [LOD] [turn,turn,...] [groups left out] [pitch]
"""
import json
import math
import os
import pathlib
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import kit
import plates_blender as B


def light(where, out, side):
    d = np.load(where)
    kit.fresh(48, (64, 64))
    s = bpy.context.scene
    tri, first, lit = d['tri'], d['first'], d['lit']
    mat = bpy.data.materials.new('t')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    mat.node_tree.nodes.active = node
    image = node.image = bpy.data.images.new('light', side, side, alpha=False, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    image.generated_color = (1, 1, 1, 1)
    s.world.light_settings.distance = float(d['far'])
    s.cycles.use_denoising = False
    s.cycles.samples = 64
    for one in sorted(set(lit[tri[:, 0]].tolist()) - {-1}):
        mine = lit[tri[:, 0]] == one
        own = first[tri[:, 0]] & mine
        made = [B.mesh('own', d['p'], tri[own], d['t'], d['n'])]
        if (mine & ~own).any():
            made.append(B.mesh('others', d['p'], tri[mine & ~own]))
        made[0].data.materials.append(mat)
        bpy.ops.object.select_all(action='DESELECT')
        made[0].select_set(True)
        bpy.context.view_layer.objects.active = made[0]
        bpy.ops.object.bake(type='AO', margin=6, use_clear=False)
        for ob in made:
            bpy.data.objects.remove(ob)
    image.file_format = 'PNG'
    image.save(filepath=str(out))


def posed(name, joints, p, n, a, b, part):
    """The snake raised and in curves, to see how its skin bends."""
    rest = json.loads((pathlib.Path(__file__).parents[3] / 'src/games/vatra/animation/breeds/creep-rest.json').read_text(encoding='utf-8'))[name]
    at = {k: np.array([v[0], -v[2], v[1]]) for k, v in rest['at'].items()}
    M = {k: (np.eye(3), v) for k, v in at.items()}
    if name == 'serpent':
        q, way = np.array([0, -0.25, 1.95]), -2.1
        pts, dirs = [], []
        for i in range(16):
            up = np.interp(i, [0, 1, 2, 3, 4, 5, 6], [25, 60, 78, 80, 62, 30, 6])
            way += 0.42 * math.cos(i * 0.62 + 0.4) * np.interp(i, [0, 3, 6], [0.1, 0.4, 1.3])
            e = math.radians(up)
            d = np.array([math.sin(way) * math.cos(e) * 0 + math.cos(e) * math.sin(way + 2.1), math.cos(e) * math.cos(way + 2.1), -math.sin(e)])
            pts.append(q)
            dirs.append(d)
            q = q + d * 0.46
            r = rest['round'][i + 1] * 0.8
            if q[2] < r:
                q = np.array([q[0], q[1], r])
        for i, (q, d) in enumerate(zip(pts, dirs)):
            x = np.cross(d, [0, 0, 1.0]); x /= np.linalg.norm(x)
            M[f's{i + 1}'] = (np.stack([x, d, np.cross(x, d)], 1), q)
        e = math.radians(-12)
        R = np.array([[1, 0, 0], [0, math.cos(e), -math.sin(e)], [0, math.sin(e), math.cos(e)]])
        J = math.radians(28)
        RJ = R @ np.array([[1, 0, 0], [0, math.cos(J), -math.sin(J)], [0, math.sin(J), math.cos(J)]])
        M['head'] = (R, pts[0])
        for k, t in (('jaw', RJ), ('t1', RJ), ('t2', RJ)):
            M[k] = (t, pts[0] + R @ (at['jaw'] - at['head']) + (t @ (at[k] - at['jaw'])))
    out, slope = np.zeros_like(p), np.zeros_like(n)
    for which, w in ((a, 1 - part), (b, part)):
        for i, k in enumerate(joints):
            m = (which == i) & (w > 0)
            R, q = M[k]
            out[m] += ((p[m] - at[k]) @ R.T + q) * w[m][:, None]
            slope[m] += (n[m] @ R.T) * w[m][:, None]
    return out.astype(np.float32), (slope / np.linalg.norm(slope, axis=1, keepdims=True)).astype(np.float32)


def view(folder, name, out, how='worn', lod=0, turns=(0, 90, 180, -35), hide=0, pitch=12.0):
    folder = pathlib.Path(folder)
    head, lods = B.unpack(folder / f'{name}.bin')
    p, n, j, t, f, g, b, k = lods[min(lod, len(lods) - 1)]
    if os.environ.get('POSE'):
        p, n = posed(name, head['joints'], p, n, j, b, k)
    keep = np.array([not (hide >> int(q)) & 1 or q == 0 for q in range(8)])[g[f[:, 0]]]
    size = (2000, 1100)
    kit.fresh(40, size)
    s = bpy.context.scene
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    bg = s.world.node_tree.nodes['Background'].inputs
    bg[0].default_value, bg[1].default_value = (0.10, 0.12, 0.15, 1), 0.6
    mat = B.stuff(folder, name) if how == 'worn' else kit.Nodes('form').set(color=(0.42, 0.40, 0.37, 1), rough=0.75)
    lo, hi = p.min(0), p.max(0)
    if os.environ.get('NEAR'):
        *q, r = (float(x) for x in os.environ['NEAR'].split(','))
        lo, hi = np.array(q) - r, np.array(q) + r
    mid = (lo + hi) / 2
    r = float(np.hypot(*(hi - lo)[:2])) / 2
    high = float(hi[2] - lo[2])
    cols = 2 if len(turns) > 2 else len(turns)
    rows = math.ceil(len(turns) / cols)
    e = math.radians(pitch)
    wide = 2 * r * 1.04
    tall = high * math.cos(e) + 2 * r * math.sin(e) + 0.05 * r
    right, up = Vector((1, 0, 0)), Vector((0, math.sin(e), math.cos(e)))
    for i, turn in enumerate(turns):
        m = np.array(Matrix.Rotation(math.radians(turn), 3, 'Z'), np.float32)
        at = right * ((i % cols - (cols - 1) / 2) * wide) + up * (((rows - 1) / 2 - i // cols) * tall)
        q = (p - np.array([mid[0], mid[1], mid[2]], np.float32)) @ m.T + np.array(at, np.float32)
        ob = B.mesh(f'{name}{i}', q, f[keep], t, n @ m.T)
        ob.data.materials.append(mat)
    kit.lamp('AREA', (-3.5 * r, -5 * r, 5 * r), (0, 0, 0), 330 * r * r, (1.0, 0.82, 0.62), 1.5 * r)
    kit.lamp('AREA', (5 * r, -2.5 * r, 2 * r), (0, 0, 0), 120 * r * r, (0.62, 0.76, 1.0), 2.5 * r)
    kit.lamp('AREA', (0, 6 * r, 4 * r), (0, 0, 0), 300 * r * r, (0.75, 0.85, 1.0), 2.5 * r)
    far = 12 * r + 5
    kit.camera((0, -far * math.cos(e), far * math.sin(e)), (0, 0, 0), 50, ortho=max(wide * cols, tall * rows * size[0] / size[1]))
    s.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    what, *rest = sys.argv[sys.argv.index('--') + 1:]
    if what == 'light':
        light(rest[0], rest[1], int(rest[2]))
    else:
        folder, name, out, how, lod, turns, hide, pitch = rest + ['worn', '0', '0,90,180,-35', '0', '12'][len(rest) - 3:]
        view(folder, name, out, how, int(lod), tuple(float(q) for q in turns.split(',')), int(hide), float(pitch))
