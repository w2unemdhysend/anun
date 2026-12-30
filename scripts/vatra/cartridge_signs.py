"""The signs on the cartridge and on the ground: our own, from no real alphabet."""
import math

import bpy

# Our own signs: a door, a spark, a hammer, three breaths, a gate, a seed, a candlestick. No real alphabet.
SIGNS = (
    ((0, 0), (0, 1.8), (1, 3), (2, 1.8), (2, 0)), ((1, 0.7), (1, 1.5)), None,
    ((1, 0), (2, 1.5), (1, 3), (0, 1.5), (1, 0)), ((1, 1), (1, 2)), None,
    ((0.1, 1.9), (0.1, 2.7), (1.9, 2.7), (1.9, 1.9)), ((1, 0), (1, 2.7)), None,
    ((0, 0.2), (1, 0.7), (2, 0.2)), ((0, 1.2), (1, 1.7), (2, 1.2)), ((0, 2.2), (1, 2.7), (2, 2.2)), None,
    ((0, 3), (2, 3)), ((0.5, 0), (0.5, 3)), ((1.5, 0), (1.5, 3)), ((0.5, 1.4), (1.5, 1.4)), None,
    ((0, 1.5), (1, 2.3), (2, 1.5), (1, 0.7), (0, 1.5)), ((1, 2.3), (1, 3)), ((1, 0), (1, 0.7)), None,
    ((0.3, 2.5), (0.3, 1.3), (1.7, 1.3), (1.7, 2.5)), ((1, 0), (1, 1.3)), ((1, 1.9), (1, 3)), None,
)


def signs():
    group = []
    for s in SIGNS:
        if s is None:
            yield group
            group = []
        else:
            group.append(s)


def circle(x, y, r, n, size, mat, z=0.02, thick=0.011):
    """The signs in a circle on the ground."""
    c = bpy.data.curves.new('signs', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = thick
    all_ = list(signs())
    for i in range(n):
        a = i / n * 2 * math.pi
        for pts in all_[(i * 3) % len(all_)]:
            s = c.splines.new('POLY')
            s.points.add(len(pts) - 1)
            for p, (u, v) in zip(s.points, pts):
                q = r + (v - 1.5) * size * 0.62
                b = a - (u - 1) * size * 0.62 / r
                p.co = (x + math.cos(b) * q, y + math.sin(b) * q, z, 1)
    c.materials.append(mat)
    ob = bpy.data.objects.new('signs', c)
    bpy.context.scene.collection.objects.link(ob)
    return ob
