"""The cartridge: black forged iron, brass on its edges, and a window of amber glass with a fire behind it.

blender -b --factory-startup -P scripts/vatra/cartridge.py -- OUT_DIR scene|front VATRA|ВАТРА [samples] [scale]
"""
import math
import pathlib
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import emblem
import kit
import solid
from cartridge_signs import signs

out, what, text, *rest = sys.argv[sys.argv.index('--') + 1:]
samples = int(rest[0]) if rest else 64
share = float(rest[1]) if len(rest) > 1 else 1.0
HIGH = 13.2

def strokes(name, lines, mat, y, wide, deep):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions = '3D'
    c.bevel_mode, c.bevel_depth, c.bevel_resolution = 'ROUND', wide / 2, 2
    for pts in lines:
        s = c.splines.new('POLY')
        s.points.add(len(pts) - 1)
        for p, (x, z) in zip(s.points, pts):
            p.co = (x, 0, z, 1)
    c.materials.append(mat)
    ob = bpy.data.objects.new(name, c)
    ob.location = (0, y, 0)
    ob.scale = (1, deep, 1)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mirrored(half):
    return half + [(-x, z) for x, z in half[::-1] if x > 1e-6]


def inset(points, by):
    """Moves every edge of a closed outline inwards."""
    n, res = len(points), []
    area = sum(points[i][0] * points[(i + 1) % n][1] - points[(i + 1) % n][0] * points[i][1] for i in range(n))
    sign = 1 if area > 0 else -1
    for i in range(n):
        (ax, az), (bx, bz), (cx, cz) = points[i - 1], points[i], points[(i + 1) % n]
        d1, d2 = math.atan2(bz - az, bx - ax), math.atan2(cz - bz, cx - bx)
        n1, n2 = (-math.sin(d1) * sign, math.cos(d1) * sign), (-math.sin(d2) * sign, math.cos(d2) * sign)
        k = by / (1 + n1[0] * n2[0] + n1[1] * n2[1])
        res.append((bx + (n1[0] + n2[0]) * k, bz + (n1[1] + n2[1]) * k))
    return res


def build(mats):
    iron, dark, brass = mats['iron'], mats['iron2'], mats['brass']
    body = mirrored([(5.3, 0), (5.3, 1.5), (6.2, 2.4), (6.2, 11.0), (5.5, 12.0), (2.1, 12.35), (0, 13.2)])[::-1]
    kit.bevel(kit.put(kit.plate(body, 0.0, 2.5), 'body', iron), 0.13)
    window = [(-4.55, 1.75), (4.55, 1.75), (4.55, 10.3), (3.95, 10.9), (-3.95, 10.9), (-4.55, 10.3)]
    face = inset(body, 0.30)
    kit.bevel(kit.put(kit.plate(face, -0.42, 0.05, [window]), 'face', dark), 0.10)
    # A thin line of brass in the step between body and face, and a broader one around the window.
    kit.bevel(kit.put(kit.plate(inset(body, 0.22), -0.055, 0.03, [inset(body, 0.40)]), 'line', brass), 0.02)
    kit.bevel(kit.put(kit.plate(inset(window, -0.02), -0.50, -0.02, [inset(window, 0.115)]), 'sill', brass), 0.035)
    # What the mark is set into.
    kit.put(kit.plate(inset(window, 0.05), -0.16, 0.0), 'ground', mats['ground'])
    # Buttresses with the signs on them.
    for s in (1, -1):
        b = [(4.86, 2.2), (5.62, 2.2), (5.62, 9.8), (5.24, 10.7), (4.86, 9.8)]
        ob = kit.bevel(kit.put(kit.plate([(x * s, z) for x, z in (b if s > 0 else b[::-1])], -0.66, -0.3), 'buttress', iron), 0.06)
        for z in (2.32, 9.45):
            kit.bevel(kit.put(kit.box(min(4.80 * s, 5.68 * s), max(4.80 * s, 5.68 * s), -0.70, -0.3, z, z + 0.13), 'band', brass), 0.025)
        k = 0.20
        lines = []
        for i, sign in enumerate(signs()):
            z = 8.60 - i * 0.96
            for pts in (sign if s > 0 else sign):
                lines.append([(5.24 * s + (x - 1) * k, z + q * k) for x, q in pts])
        strokes('groove', lines, mats['pit'], -0.655, 0.105, 0.35)
        strokes('signs', lines, mats['rune'], -0.664, 0.052, 0.4)
    # The stone at the top, in a setting with four claws, and two lines that lead from it to the shoulders.
    gem = [(0, 0.44), (0.33, 0.21), (0.33, -0.21), (0, -0.44), (-0.33, -0.21), (-0.33, 0.21)]
    cz = 11.62
    ring = lambda k: [(x * k, cz + z * k) for x, z in gem]
    kit.bevel(kit.put(kit.plate(ring(1.42), -0.56, -0.3, [ring(1.02)]), 'setting', brass), 0.035)
    kit.put(kit.plate(ring(1.2), -0.44, -0.3), 'bed', mats['pit'])
    import bmesh
    bm = bmesh.new()
    lower = [bm.verts.new((x, -0.44, z)) for x, z in ring(1.03)]
    girdle = [bm.verts.new((x, -0.60, z)) for x, z in ring(1.0)]
    table = [bm.verts.new((x, -0.92, z)) for x, z in ring(0.46)]
    for a, b in ((lower, girdle), (girdle, table)):
        for i in range(6):
            bm.faces.new((a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i]))
    bm.faces.new(table)
    bm.faces.new(lower[::-1])
    kit.put(bm, 'gem', mats['gem'])
    for s in (1, -1):
        strokes('lead', [[(0.62 * s, cz), (3.1 * s, cz - 0.24), (4.5 * s, cz - 0.36)]], brass, -0.418, 0.07, 0.5)
        for x, z in ((4.55, 11.26),):
            b = kit.box(-0.13, 0.13, -0.07, 0.07, -0.13, 0.13)
            ob = kit.bevel(kit.put(b, 'nail', brass, at=Matrix.Translation((x * s, -0.45, z)) @ Matrix.Rotation(math.pi / 4, 4, 'Y')), 0.04)
    if text:
        solid.mark(text, mats, 0.0094, (emblem.CX, 470), -0.16)
        for o in bpy.context.scene.objects:
            if o.type == 'CURVE' and o.name.split('-')[0].split('.')[0] in ('gold', 'bone', 'sparks', 'fire', 'rim', 'hero'):
                o.location.z += 6.42
    # The fire itself lights the ground around it.
    kit.lamp('AREA', (0, -1.0, 6.3), (0, 0, 6.3), 14, (1, 0.42, 0.1), 3.0, 3.0, 170)
    kit.lamp('POINT', (0, -0.72, cz), (0, 0, cz), 1.1, (1, 0.25, 0.05), 0.1)


def materials():
    m = {
        'iron': kit.iron('iron', 0.026, 0.5, 0.5, 0.06),
        'iron2': kit.iron('iron2', 0.019, 0.3, 0.5, 0.05),
        'brass': kit.brass('brass', 0.8, 0.8),
        'rune': kit.glow('rune', (1.0, 0.20, 0.012), 2.6),
        'spark': kit.glow('spark', (1.0, 0.20, 0.012), 2.4),
        'rim': kit.glow('rim', (1.0, 0.24, 0.02), 1.5),
        'dark': kit.iron('dark', 0.006, 0, 1, 0.01),
    }
    n = kit.Nodes('pit')
    m['pit'] = n.set(color=(0.004, 0.004, 0.004, 1), rough=0.8)
    n = kit.Nodes('ground')
    grain = n.math('ADD', n.math('MULTIPLY', n.cells(6, 'SMOOTH_F1'), 0.7), n.math('MULTIPLY', n.noise(9, 6, 0.7), 0.5))
    m['ground'] = n.set(color=(0.0065, 0.0062, 0.006, 1), metal=0.2, rough=n.ramp(n.noise(5, 4), (0.3, 0.55), (0.7, 0.8)), normal=n.bump(grain, 0.32, 0.03))
    n = kit.Nodes('gold')
    wear = n.ramp(n.noise(5, 8, 0.75), (0.30, 0.0), (0.42, 1.0))
    m['gold'] = n.set(color=n.mix(wear, (0.10, 0.055, 0.02), (0.78, 0.50, 0.19)), metal=1.0, rough=n.ramp(n.noise(18, 3), (0.3, 0.24), (0.7, 0.40)), normal=n.bump(n.noise(14, 5), 0.1, 0.02))
    n = kit.Nodes('bone')
    tone = n.ramp(n.noise(2.6, 7, 0.7), (0.28, (0.24, 0.185, 0.115)), (0.40, (0.50, 0.42, 0.30)), (0.62, (0.66, 0.585, 0.455)))
    m['bone'] = n.set(color=tone, rough=0.42, sub=0.1, normal=n.bump(n.noise(20, 5, 0.6), 0.12, 0.02))
    # Glass with a fire behind it: hottest where the four walk in, dark red at the tip.
    n = kit.Nodes('fire')
    c = n.add('ShaderNodeSeparateXYZ', {'Vector': n.coords('Object')})
    x, y = c.outputs[0], c.outputs[1]
    reach = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', n.math('MULTIPLY', x, x), 0.55), n.math('POWER', n.math('ADD', y, 0.35), 2)))
    veins = n.noise(1.5, 6, 0.62, distortion=1.4)
    heat = n.math('ADD', n.math('MULTIPLY', reach, 0.29), n.math('MULTIPLY', n.math('SUBTRACT', veins, 0.5), 0.55))
    colour = n.ramp(heat, (0.0, (1.0, 0.42, 0.08)), (0.26, (1.0, 0.19, 0.012)), (0.60, (0.50, 0.045, 0.002)), (0.95, (0.10, 0.006, 0.001)))
    m['fire'] = n.set(color=(0.05, 0.015, 0.004, 1), rough=0.12, coat=0.6, glow=colour, power=1.9)
    n = kit.Nodes('gem')
    core = n.ramp(n.add('ShaderNodeLayerWeight', {'Blend': 0.35}).outputs['Facing'], (0.0, 1.0), (0.75, 0.05))
    m['gem'] = n.set(color=(0.75, 0.035, 0.004, 1), rough=0.02, clear=0.8, ior=1.75, coat=0.4, glow=(0.9, 0.03, 0.002, 1), power=n.math('MULTIPLY', core, 0.34))
    return m


def bay(mats):
    """The console the cartridge stands in: a plain slab, a slot, one lamp."""
    iron, brass = mats['iron'], mats['brass']
    top = 1.75
    hole = kit.put(kit.box(-6.05, 6.05, -0.75, 2.95, -3, 6), 'hole')
    slab = kit.put(kit.box(-9.4, 9.4, -5.2, 6.5, -3.2, top), 'slab', iron)
    kit.cut(slab, hole)
    kit.bevel(slab, 0.14)
    lip = kit.put(kit.box(-6.75, 6.75, -1.45, 3.6, top - 0.2, top + 0.34), 'lip', mats['iron2'])
    kit.cut(lip, hole)
    kit.bevel(lip, 0.12)
    for s in (1, -1):
        kit.bevel(kit.put(kit.box(min(9.52 * s, 24 * s), max(9.52 * s, 24 * s), -5.6, 6.5, -3.4, top - 0.22), 'wing', mats['iron2']), 0.16)
    kit.bevel(kit.put(kit.box(-1.5, 1.5, -3.42, -3.34, top - 0.02, top + 0.03), 'seam', brass), 0.015)
    kit.bevel(kit.put(kit.box(7.0, 8.5, -3.75, -3.2, top - 0.05, top + 0.05), 'lampbed', mats['iron2']), 0.04)
    kit.put(kit.box(-0.5, 0.5, -0.11, 0.11, -0.04, 0.04), 'lamp', kit.glow('lamp', (1, 0.22, 0.015), 4), at=(7.75, -3.47, top + 0.06))
    kit.lamp('POINT', (7.75, -3.6, top + 0.6), (0, 0, 0), 9, (1, 0.36, 0.06), 0.2)


size = (1920, 1080) if what == 'scene' else (1240, 1320)
scene = kit.fresh(samples, (int(size[0] * share), int(size[1] * share)), what == 'front')
mats = materials()
build(mats)
if what == 'scene':
    bay(mats)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.12
    back = kit.Nodes('back')
    kit.put(kit.box(-70, 70, 24, 24.2, -20, 50), 'wall', back.set(color=(0.012, 0.013, 0.016, 1), rough=0.9))
    # Two narrow lights from behind draw the edges, a dim one from above shows the iron.
    kit.lamp('AREA', (-15, 7, 13), (-4, 0, 7), 3000, (0.62, 0.76, 1.0), 1.6, 12, 110)
    kit.lamp('AREA', (15, 6, 11), (4, 0, 7), 2300, (1.0, 0.66, 0.36), 1.4, 12, 110)
    kit.lamp('AREA', (-3, -9, 22), (0, 0, 6), 800, (0.86, 0.9, 1.0), 10, 3, 130)
    # Raking light from the side: hammer marks, and the gold catches it.
    kit.lamp('AREA', (-17, -9, 10), (0, 0, 6), 900, (0.80, 0.88, 1.0), 2.4, 10, 90)
    kit.lamp('AREA', (13, -14, 15), (0, 0, 8), 420, (1.0, 0.80, 0.55), 6, 2, 100)
    kit.lamp('AREA', (0, 15, 9), (0, 24, 9), 260, (0.30, 0.38, 0.52), 14, 8)
    kit.camera((-7.6, -32.5, 10.8), (0.1, 0, 6.35), 45)
    kit.halo(1.0, 0.45, 0.6)
else:
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    kit.lamp('AREA', (-12, -7, 17), (0, 0, 7), 1500, (0.8, 0.88, 1.0), 3, 10, 130)
    kit.lamp('AREA', (12, -6, 13), (0, 0, 7), 900, (1.0, 0.78, 0.52), 2, 10, 130)
    kit.lamp('AREA', (0, -16, 16), (0, 0, 6), 500, (1, 0.96, 0.9), 8, 3, 130)
    kit.camera((0, -40, HIGH / 2), (0, 0, HIGH / 2), ortho=14.03)
    kit.halo(2.0, 0.12, 0.35)
kit.render(pathlib.Path(out) / f'cartridge-{what}-{"uk" if text != "VATRA" else "en"}.png')
