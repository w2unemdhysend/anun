"""Stands figures side by side to look at them. blender -b -P look.py -- OUT.png name[:view] ... """
import importlib
import math
import pathlib
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cloth
import kit
import rig


def stand(parts, frames, at=Matrix.Identity(4), root=None):
    """Puts every piece where its joint is. A parent's inverse may hold a slant, an object's own place may not."""
    if root is None:
        root = bpy.data.objects.get('zero')
        if not root:
            root = bpy.data.objects.new('zero', None)
            bpy.context.scene.collection.objects.link(root)
    out = []
    for joint, meshes in parts.items():
        if joint not in frames:
            continue
        for me in meshes:
            ob = bpy.data.objects.new(me.name, me)
            ob.parent = root
            ob.matrix_parent_inverse = at @ frames[joint]
            bpy.context.scene.collection.objects.link(ob)
            out.append(ob)
    return out


def turned(x, y, view):
    return Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(view), 4, 'Z')


if __name__ == '__main__':
    import figures
    out, high, *names = sys.argv[sys.argv.index('--') + 1:]
    high = float(high)
    wide = high * 0.92
    n = len(names)
    scene = kit.fresh(48, (min(2000, int(560 * n)), 760))
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.15, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    m = cloth.everything()
    made = {}
    for i, name in enumerate(names):
        kind, _, view = name.partition(':')
        view, _, what = view.partition(':')
        if kind not in made:
            made[kind] = figures.FIGURES[kind](m)
        pose = figures.pose(kind, *(what.split('@') if what else ('stand', '0')))
        stand(made[kind], pose, turned((i - (n - 1) / 2) * wide, 0, float(view or 0)))
    grey = kit.Nodes('floor')
    kit.put(kit.box(-40, 40, -40, 40, -0.2, 0), 'floor', grey.set(color=(0.03, 0.033, 0.038, 1), rough=0.8))
    kit.lamp('AREA', (-5, -6, 7), (0, 0, 1), 700, (1.0, 0.78, 0.55), 1.4)
    kit.lamp('AREA', (6, 5, 6), (0, 0, 1), 650, (0.6, 0.78, 1.0), 1.4)
    e = math.radians(24)
    kit.camera((0, -20 * math.cos(e), high * 0.5 + 20 * math.sin(e)), (0, 0, high * 0.5), ortho=wide * n)
    kit.render(out)
