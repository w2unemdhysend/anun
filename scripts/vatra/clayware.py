"""Fired clay for jars: four pictures (plain, carved, black slip, flaking glaze) of scripts/vatra/materials/pottery wrapped around whatever was turned on a wheel."""
import math
import pathlib

import bpy
import numpy as np

import kit

SHEET = pathlib.Path(__file__).resolve().parent / 'materials' / 'pottery'
PLAIN, CARVED, SLIP, GLAZE = range(4)


def cells():
    """The four fields of the sheet as pictures of their own: {(kind, field): image}. A field is mirrored where it ends, so it needs no seam."""
    out = {}
    for kind in ('albedo', 'normal', 'roughness'):
        whole = bpy.data.images.load(str(SHEET / f'{kind}.webp'), check_existing=True)
        w, h = whole.size
        px = np.empty(w * h * 4, np.float32)
        whole.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
        for n in range(4):
            # Blender counts the rows from below. The edge of a field is left out.
            x, y, e = (n % 2) * w // 2, (1 - n // 2) * h // 2, 6
            part = px[y + e:y + h // 2 - e, x + e:x + w // 2 - e]
            name = f'clay-{kind}-{n}'
            image = bpy.data.images.get(name) or bpy.data.images.new(name, part.shape[1], part.shape[0], alpha=False)
            image.colorspace_settings.name = 'sRGB' if kind == 'albedo' else 'Non-Color'
            image.pixels.foreach_set(part.copy().ravel())
            image.update()
            image.pack()
            out[kind, n] = image
    return out


def ware(name, layers, oil=False, tint=(0.70, 0.66, 0.63), steep=1.3):
    """layers: (field, how many of them go around, metres one is high, where it begins, from, to), from the lowest upwards; each one covers those before it between two heights."""
    pics = cells()
    n = kit.Nodes(name)
    xyz = n.add('ShaderNodeSeparateXYZ', {0: n.coords()})
    x, y, z = xyz.outputs
    turn = n.math('DIVIDE', n.math('ARCTAN2', y, x), 2 * math.pi)
    # Where one coat ends the brush has not kept a straight line.
    edge = n.math('MULTIPLY', n.math('SUBTRACT', n.noise(9, 3), 0.5), 0.045)
    level = n.math('ADD', z, edge)
    colour = rough = nx = ny = None
    for field, around, high, start, low, top in layers:
        u, v = n.math('MULTIPLY', turn, around), n.math('DIVIDE', n.math('SUBTRACT', z, start), high)
        at = n.add('ShaderNodeCombineXYZ', {0: u, 1: v})
        look = lambda kind: n.add('ShaderNodeTexImage', {'Vector': at}, image=pics[kind, field], extension='MIRROR').outputs[0]
        # In a mirrored field the light would come from the wrong side.
        side = lambda q: n.math('SUBTRACT', 1.0, n.math('MULTIPLY', n.math('FLOORED_MODULO', n.math('FLOOR', q), 2.0), 2.0))
        slope = n.add('ShaderNodeSeparateXYZ', {0: look('normal')}).outputs
        lean = [n.math('MULTIPLY', n.math('SUBTRACT', n.math('MULTIPLY', slope[i], 2.0), 1.0), side(q)) for i, q in ((0, u), (1, v))]
        paint = look('albedo')
        if field == CARVED:
            # Soot has stayed in what was cut, or nobody would see it from a few steps away.
            paint = n.mix(1.0, n.add('ShaderNodeGamma', {'Color': paint, 'Gamma': 2.1}), (1.75, 2.6, 3.6), 'MULTIPLY')
        mine = (paint, look('roughness'), *lean)
        if colour is None:
            colour, rough, nx, ny = mine
            continue
        k = n.math('MULTIPLY', n.math('DIVIDE', n.math('SUBTRACT', level, low), 0.014, clamp=True), n.math('DIVIDE', n.math('SUBTRACT', top, level), 0.014, clamp=True))
        blend = lambda a, b: n.math('ADD', n.math('MULTIPLY', a, n.math('SUBTRACT', 1.0, k)), n.math('MULTIPLY', b, k))
        colour, rough, nx, ny = n.mix(k, colour, mine[0]), blend(rough, mine[1]), blend(nx, mine[2]), blend(ny, mine[3])
    colour = n.mix(1.0, colour, tint, 'MULTIPLY')
    # Damp from the ground, and dust that nobody wipes off.
    colour = n.mix(n.math('MULTIPLY', n.ramp(z, (0.0, 1.0), (0.16, 0.0)), 0.6), colour, (0.05, 0.036, 0.026))
    colour = n.mix(n.math('MULTIPLY', n.ramp(n.noise(5.5, 5), (0.45, 0.0), (0.75, 1.0)), 0.35), colour, (0.16, 0.125, 0.095))
    if oil:
        # It has run down from the lip, here a little and there a lot.
        way = n.add('ShaderNodeCombineXYZ', {0: n.math('COSINE', n.math('ARCTAN2', y, x)), 1: n.math('SINE', n.math('ARCTAN2', y, x))})
        long = n.math('MULTIPLY', n.ramp(n.noise(3.4, 2, vector=way), (0.44, 0.0), (0.74, 1.0)), 0.62)
        run = n.math('DIVIDE', n.math('SUBTRACT', z, n.math('SUBTRACT', 0.82, long)), 0.03, clamp=True)
        colour = n.mix(n.math('MULTIPLY', run, 0.88), colour, (0.012, 0.008, 0.005))
        rough = n.math('SUBTRACT', rough, n.math('MULTIPLY', run, 0.42))
    # The slope of the picture, turned to where the clay looks.
    flat = n.add('ShaderNodeVectorMath', {0: n.add('ShaderNodeCombineXYZ', {0: n.math('MULTIPLY', y, -1.0), 1: x})}, operation='NORMALIZE')
    aside = n.add('ShaderNodeVectorMath', {0: flat}, operation='SCALE')
    n.link(n.math('MULTIPLY', nx, steep), aside.inputs['Scale'])
    normal = n.add('ShaderNodeNewGeometry').outputs['Normal']
    lean = n.add('ShaderNodeVectorMath', {0: aside, 1: n.add('ShaderNodeCombineXYZ', {2: n.math('MULTIPLY', ny, steep)})}, operation='ADD')
    bent = n.add('ShaderNodeVectorMath', {0: n.add('ShaderNodeVectorMath', {0: normal, 1: lean}, operation='ADD')}, operation='NORMALIZE')
    return n.set(color=colour, rough=rough, normal=bent, metal=0.0)


def wares():
    return dict(
        # Black at the foot and at the neck, red in between, and around its belly what somebody has carved.
        amphora=ware('amphora', [(PLAIN, 4, 0.36, 0.0, 0, 9), (CARVED, 2, 0.60, 0.065, 0.165, 0.585), (SLIP, 4, 0.36, 0.0, -1, 0.125), (SLIP, 4, 0.36, 0.0, 0.655, 9)], oil=True),
        # Of its glaze there is not much left.
        urn=ware('urn', [(PLAIN, 4, 0.40, 0.0, 0, 9), (GLAZE, 2, 0.86, -0.06, 0.150, 9)]),
    )
