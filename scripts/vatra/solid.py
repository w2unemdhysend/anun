"""Turns the drawn mark into solid shapes for Blender: every path becomes a curve with a thickness."""
import math
import re

import bpy

import emblem

TOKEN = re.compile(r'[MLHVCAZz]|-?\d*\.?\d+(?:e-?\d+)?')


def rings(d, steps=14):
    """The outlines of an svg path that uses M L H V C A Z, as lists of points."""
    t = TOKEN.findall(d)
    i, out, now, cmd = 0, [], [], 'M'
    x = y = 0.0

    def num():
        nonlocal i
        i += 1
        return float(t[i - 1])

    while i < len(t):
        if t[i].isalpha():
            cmd = t[i]
            i += 1
        if cmd in 'Zz':
            out.append(now)
            now = []
            cmd = 'M'
            continue
        if cmd == 'M':
            if now:
                out.append(now)
            x, y = num(), num()
            now, cmd = [(x, y)], 'L'
        elif cmd in 'LHV':
            x = num() if cmd != 'V' else x
            y = num() if cmd != 'H' else y
            now.append((x, y))
        elif cmd == 'C':
            p = [num() for _ in range(6)]
            now += emblem.bezier((x, y), p[0:2], p[2:4], p[4:6], steps)[1:]
            x, y = p[4:6]
        elif cmd == 'A':
            r = num()
            for _ in range(4):
                num()
            nx, ny = num(), num()
            # Only whole circles are drawn with arcs here: the end is a hair beside the start.
            turn = 1 if nx < x else -1
            now += [(x + turn * r * math.sin(a), y + r - r * math.cos(a)) for a in (2 * math.pi * k / 48 for k in range(1, 48))]
            x, y = nx, ny
    if now:
        out.append(now)
    clean = []
    for ring in out:
        ring = [p for k, p in enumerate(ring) if k == 0 or math.dist(p, ring[k - 1]) > 1e-4]
        if len(ring) > 2 and math.dist(ring[0], ring[-1]) < 1e-3:
            ring.pop()
        if len(ring) > 2:
            clean.append(ring)
    return clean


def curve(name, shapes, mat, scale, middle, y, thick, edge=0.0, offset=0.0):
    """`shapes`: (path, (dx, dy, kx, ky)). The mark lies in x and z; `y` is its front, the viewer at -y."""
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions, c.fill_mode = '2D', 'BOTH'
    c.extrude, c.bevel_depth, c.bevel_resolution, c.offset = thick / 2 - edge, edge, 2, offset
    for d, (dx, dy, kx, ky) in shapes:
        for ring in rings(d):
            s = c.splines.new('POLY')
            s.points.add(len(ring) - 1)
            s.use_cyclic_u = True
            for p, (px, py) in zip(s.points, ring):
                p.co = ((dx + px * kx - middle[0]) * scale, -(dy + py * ky - middle[1]) * scale, 0, 1)
    c.materials.append(mat)
    ob = bpy.data.objects.new(name, c)
    ob.location = (0, y + thick / 2, 0)
    ob.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.scene.collection.objects.link(ob)
    return ob


TAG = re.compile(r'<path d="([^"]+)" fill="(#\w+)"[^>]*?/>')
MOVE = re.compile(r'transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)(?: ([-\d.]+))?\)"')


def paths(svg):
    """(d, fill, place) of every path in a piece of svg."""
    for m in TAG.finditer(svg):
        t = MOVE.search(m.group(0))
        place = (0, 0, 1, 1)
        if t:
            k = float(t.group(3))
            place = (float(t.group(1)), float(t.group(2)), k, float(t.group(4) or k))
        yield m.group(1), m.group(2), place


def mark(text, mats, scale, middle, y):
    """The whole mark as inlay. Gold and bone stand out, the fire is glass set into the ground, the four stand before it."""
    e = emblem
    ink = {e.GOLD: [], e.BONE: []}
    for piece in (e.crown(), e.stones(), e.brazier(), e.letters(text)):
        for d, fill, place in paths(piece):
            ink.setdefault(fill, []).append((d, place))
    # Shadows are cut out of the light on the threshold, so here it is four stripes between them.
    top, low, near, far = e.SILL + 20, 662, 268, 180
    xs = [(-far, -near)]
    for _, x, k, _ in e.ORDER:
        w = 25 * k
        xs += [(x - w, x * 1.52 - w * 1.5), (x + w, x * 1.52 + w * 1.5)]
    xs.append((far, near))
    for (a, b), (c, d) in zip(xs[::2], xs[1::2]):
        ink[e.GOLD].append((e.line([(e.CX + a, top), (e.CX + c, top), (e.CX + d, low), (e.CX + b, low)]), (0, 0, 1, 1)))
    curve('gold', ink[e.GOLD], mats['gold'], scale, middle, y - 0.05, 0.10, 0.012)
    # One by one: where two letters touch, a common outline would leave a hole.
    for shape in ink[e.BONE]:
        curve('bone', [shape], mats['bone'], scale, middle, y - 0.09, 0.14, 0.018)
    curve('sparks', ink[e.FIRE], mats['spark'], scale, middle, y - 0.03, 0.06, 0.01)
    curve('fire', [(e.line(e.outline(176, 378)), (0, 0, 1, 1))], mats['fire'], scale, middle, y - 0.02, 0.04)
    for n, (kind, x, k, flip) in enumerate(e.ORDER):
        place = (e.CX + x, e.SILL + 6, -k if flip else k, k)
        front = y - 0.07 - 0.035 * n
        curve(f'rim-{kind}', [(e.HEROES[kind], place)], mats['rim'], scale, middle, front, 0.02, 0, 0.035)
        curve(f'hero-{kind}', [(e.HEROES[kind], place)], mats['dark'], scale, middle, front - 0.03, 0.04, 0.006)
