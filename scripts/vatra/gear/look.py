"""Pictures of heroes in gear, to look at. Blender runs it:

blender -b --factory-startup -P look.py -- OUT.png '{"rows": [{"cls": "warrior", "wear": {"chest": "robe", ...}, "pose": "stand", "gem": [1, .4, .1], "fine": 2}], "turns": [0, 180], "size": [1600, 900], "close": 0}'

DIR of the meshes is public/vatra/3d, that of the gear public/vatra/3d/gear.
"""
import json
import math
import pathlib
import sys

import bpy
import numpy as np
from mathutils import Matrix

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
import kit  # noqa: E402
import plates_blender as V  # noqa: E402

BODY = HERE.parents[2] / 'public' / 'vatra' / '3d'
JOINTS = ('hips', 'chest', 'head', 'waist', 'neck', 'cloak', 'cloak1', 'cloak2', 'cloak3', 'robe', 'robe_r', 'robe_l', 'hem_r', 'hem_l', 'tab', 'tab1',
          'arm_r', 'arm_l', 'sleeve_r', 'sleeve_l', 'fore_r', 'fore_l', 'hand_r', 'hand_l', 'pad_r', 'pad_l', 'thigh_r', 'thigh_l', 'knee_r', 'knee_l', 'shin_r', 'shin_l', 'foot_r', 'foot_l',
          'off', 'hang', 'orb1', 'orb2', 'orb3')
GROUP = dict(head=1, chest=2, shoulders=3, cloak=4, hands=5, feet=6, belt=7)
#: cloth, second cloth, steel, skin, hair, leather, times what is painted; and the metal of the trimming, by how rare a piece is.
_told = json.loads((HERE.parents[2] / 'src' / 'games' / 'vatra' / 'art' / 'gearHues.json').read_text())
HUES, TRIM = _told['stuff'], _told['metals']
LONG = {'cleric', 'reaper', 'artificer'}

V.POSES.update({
    'run': dict(hand_r=(-0.34, 0.16, 1.00), hand_l=(0.32, -0.42, 1.16), foot_r=(-0.10, -0.46, 0.14), foot_l=(0.10, 0.44, 0.20), hips=(12, 0, -8), chest=(8, 0, 14), head=(-10, 0, -4)),
    'up': dict(hand_r=(-0.24, -0.16, 1.98), hand_l=(0.24, -0.16, 1.98), foot_r=(-0.14, 0.10, 0.10), foot_l=(0.14, -0.16, 0.30), hips=(0, 0, 0), chest=(-6, 0, 0), head=(-14, 0, 0)),
    'sit': dict(lift=-0.42, hand_r=(-0.22, -0.40, 0.66), hand_l=(0.22, -0.40, 0.66), foot_r=(-0.16, -0.50, 0), foot_l=(0.16, -0.46, 0), hips=(4, 0, 0), chest=(10, 0, 0), head=(-6, 0, 0)),
    'swing': dict(hand_r=(0.18, -0.62, 1.06), hand_l=(0.28, -0.52, 1.00), foot_r=(-0.24, 0.26, 0), foot_l=(0.22, -0.30, 0), hips=(6, 0, 16), chest=(10, 0, 34), head=(0, 0, -30)),
})
_mats = {}


def gear_stuff(kind, hues, glow, fine, small):
    key = kind, tuple(map(tuple, hues)), tuple(glow or ()), fine
    if key in _mats:
        return _mats[key]
    n = kit.Nodes(f'gear{len(_mats)}')

    def picture(k, colour=False):
        q = n.add('ShaderNodeTexImage', image=bpy.data.images.load(str(BODY / 'gear' / f'gear-{k}{small if k != "m" else ""}.webp'), check_existing=True))
        q.image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        q.image.alpha_mode = 'CHANNEL_PACKED'
        return q
    c, w, m = picture('c', True), picture('n'), picture('m')
    parts = n.add('ShaderNodeSeparateColor', {0: m.outputs[0]})
    slope = n.add('ShaderNodeSeparateColor', {0: w.outputs[0]})
    up = n.add('ShaderNodeCombineColor', {0: slope.outputs[0], 1: n.math('SUBTRACT', 1.0, slope.outputs[1]), 2: 1.0})
    flat = n.add('ShaderNodeNormalMap', {'Color': up.outputs[0]})
    tint = (1, 1, 1) if kind in (0, 7) else hues[kind - 1]
    cloth = n.mix(1.0, c.outputs[0], (*tint, 1), 'MULTIPLY')
    t = TRIM[fine]
    # By how bright it is and not by its colour: where cloth begins no blue comes out of the gold.
    grey = n.math('DIVIDE', n.add('ShaderNodeRGBToBW', {0: c.outputs[0]}).outputs[0], 0.43)
    metal = n.mix(1.0, n.add('ShaderNodeCombineColor', {0: grey, 1: grey, 2: grey}).outputs[0], (*t, 1), 'MULTIPLY')
    base = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, m.outputs[1]), 1.3333), cloth, metal)
    base = n.mix(0.55, base, slope.outputs[2], 'MULTIPLY')
    shine = c.outputs[0] if kind == 7 else (*(glow or (0, 0, 0)), 1)
    mat = n.set(color=base, rough=parts.outputs[0], metal=parts.outputs[1], normal=flat.outputs[0], glow=shine, power=n.math('MULTIPLY', parts.outputs[2], 3.0), alpha=c.outputs[1])
    _mats[key] = mat
    return mat


def pieces(cls, wear, tucked=False):
    out, hide = [], 0
    for slot, look in wear.items():
        if look == 'own':
            continue
        if slot in GROUP:
            hide |= 1 << GROUP[slot]
        out.append(f'{slot}-{look}' if slot != 'ring' else look)
    head = wear.get('head', 'own')
    if head in ('hood', 'circlet'):
        out.append(f'face-{cls}')
        if head != 'hood':
            out.append('hair-long' if cls in LONG else 'hair')
        if cls == 'warlock':
            out.append('beard')
    return out, hide


def show(row, x, turn, small):
    cls, wear = row['cls'], row.get('wear', {})
    m = V.stands(V.POSES[row.get('pose', 'stand')], None)
    m['hang'] = Matrix.Translation((m['hand_l'] @ Matrix.Translation((0, -0.03, -0.048))).to_translation())
    names, hide = pieces(cls, wear)
    r = np.array(Matrix.Rotation(math.radians(turn), 3, 'Z'), np.float32)
    top = 0
    head, lods = V.unpack(BODY / f'{cls}.bin')
    lod = row.get('lod', 0)
    sets = [(cls, head['joints'], lods[lod], None, head)]
    for q in names:
        h, l = V.unpack(BODY / 'gear' / f'{q}.bin')
        sets.append((q, JOINTS, l[lod], q, h))
    for name, joints, (p, n, j, t, f, g, b, k), piece, h in sets:
        if row.get('only') and not piece:
            continue
        if piece and h.get('held'):
            way = h['tucked'] if row.get('tucked') else h['held']
            a = np.array(way[1], np.float32).reshape(4, 3)
            mine = j == JOINTS.index('off')
            p, n, j = p.copy(), n.copy(), j.copy()
            p[mine] = p[mine] @ a[:3] + a[3]
            n[mine] = n[mine] @ a[:3]
            j[mine] = JOINTS.index(way[0])
        q, w = V.posed(p, n, j, joints, m)
        q2, w2 = V.posed(p, n, b, joints, m)
        q, w = q + (q2 - q) * k[:, None], w + (w2 - w) * k[:, None]
        q = q @ r.T + np.array([x, 0, 0], np.float32)
        w = w @ r.T
        top = max(top, float(q[:, 2].max()))
        if not piece:
            keep = np.array([k == 0 or not (hide >> k) & 1 for k in range(8)])[g[f[:, 0]]]
            ob = V.mesh(name, q, f[keep], t, w)
            ob.data.materials.append(body_stuff(name))
        else:
            for kind in np.unique(g):
                mine = g[f[:, 0]] == kind
                ob = V.mesh(f'{name}{kind}', q, f[mine], t, w)
                ob.data.materials.append(gear_stuff(int(kind), HUES[cls], row.get('gem'), row.get('fine', 0), small))
    return top


def body_stuff(name):
    if name not in _mats:
        _mats[name] = V.stuff(BODY, name)
    return _mats[name]


def main(out, spec):
    spec = json.loads(pathlib.Path(spec).read_text())
    size, turns, rows = spec.get('size', (1800, 900)), spec.get('turns', (0, 180)), spec['rows']
    kit.fresh(spec.get('samples', 40), size)
    s = bpy.context.scene
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.15, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    wide = spec.get('wide', 1.0)
    n = len(rows) * len(turns)
    top = 0
    for i, row in enumerate(rows):
        for k, turn in enumerate(turns):
            top = max(top, show(row, (i * len(turns) + k - (n - 1) / 2) * wide, turn, spec.get('small', '-half')))
    bpy.ops.mesh.primitive_plane_add(size=60)
    bpy.context.object.data.materials.append(kit.Nodes('floor').set(color=(0.055, 0.055, 0.058, 1), rough=0.8))
    for x in np.arange(-(n - 1) / 2 * wide, n / 2 * wide, 3.0):
        kit.lamp('AREA', (x - 2.0, -4.5, 4.4), (x + 0.8, 0, 1.0), 260, (1.0, 0.84, 0.68), 1.4)
        kit.lamp('AREA', (x + 3.5, -2.5, 3.0), (x + 0.8, 0, 1.0), 90, (0.62, 0.76, 1.0), 2.0)
        kit.lamp('AREA', (x, 5, 4.0), (x + 0.8, 0, 1.2), 220, (0.75, 0.85, 1.0), 2.0)
    k = size[0] / size[1]
    ortho = spec.get('ortho') or max(wide * n, top * 1.08 * k)
    mid = spec.get('mid', top * 0.49)
    kit.camera((0, -12, mid + spec.get('high', 0.7)), (0, 0, mid), 50, ortho=ortho)
    s.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


main(*sys.argv[sys.argv.index('--') + 1:])
