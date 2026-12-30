"""Every figure from the camera of the game, all sides and all steps in one picture. Three pictures of it: colour, shape, glow.

blender -b --factory-startup -P sprites.py -- OUT_DIR NAME [samples]
sheets.py cuts them up and packs them.
"""
import json
import math
import pathlib
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cloth
import crypt
import figures
import kit
from look import stand

#: The camera of the game looks down so steeply.
TILT = math.radians(50)
RIGHT, UP = Vector((1, 0, 0)), Vector((0, math.sin(TILT), math.cos(TILT)))

WALK = [('walk', i / 8) for i in range(8)]
HERO = [('stand', 0)] + WALK + [('hit', t) for t in (0.0, 0.28, 0.5, 0.74, 1.0)]
FOE = WALK + [('hit', t) for t in (0.0, 0.36, 0.62, 1.0)]
ARCHER = WALK + [('stand', 0)]
MARA = [('walk', i / 4) for i in range(4)] + [('hit', t) for t in (0.0, 0.36, 0.7, 1.0)]
#: Angles of the game: 90 looks to the viewer, 0 to the right. The dead are mirrored for the left side.
ALL = (90, 45, 0, -45, -90, -135, 180, 135)
HALF = (90, 45, 0, -45, -90)
#: steps, sides, pixels in one metre, and the cell: width, height, and where the ground point is in it (metres).
SHEETS = {
    'warrior': (HERO, ALL, 96, (4.0, 3.7, 2.0, 1.35)),
    'warlock': (HERO, ALL, 96, (3.0, 3.0, 1.5, 0.95)),
    'ranger': (HERO, ALL, 96, (3.2, 3.1, 1.6, 1.05)),
    'cleric': (HERO, ALL, 96, (3.0, 3.2, 1.5, 0.95)),
    'bones': (FOE, HALF, 84, (3.0, 2.9, 1.5, 1.05)),
    'archer': (ARCHER, HALF, 84, (3.0, 2.8, 1.5, 0.95)),
    'crawler': (FOE, HALF, 84, (3.2, 2.6, 1.6, 1.25)),
    'mara': (MARA, HALF, 84, (3.0, 3.0, 1.5, 0.85)),
    'knight': (FOE, HALF, 72, (8.2, 8.0, 4.1, 3.0)),
    'morok': (MARA, HALF, 60, (8.4, 8.2, 4.2, 2.8)),
}


def props(m):
    """What stands in the vault: one side, one step."""
    rock, dark = crypt.stone(), crypt.stone('stone2', 0.044)
    return {
        'column0': [crypt.column(rock, broken=2.75, seed=2)],
        'column1': [crypt.column(rock, broken=1.55, seed=3)],
        'column2': [crypt.column(rock, broken=3.5, seed=6, r=0.74)],
        'tomb0': [crypt.tomb(dark, 2, 1.0)],
        'tomb1': [crypt.tomb(dark, 5)],
        'heap0': [crypt.rubble(dark, 1, 13, 0.46)],
        'heap1': [crypt.rubble(dark, 4, 12, 0.40)],
        'brazier': crypt.brazier(m['black'], cloth.char() if hasattr(cloth, 'char') else crypt.char('coal')),
        'pyre': crypt.pyre(dark, crypt.char(), m['ember']),
    }


#: turn, size
PLACE = {'tomb0': (62, 1.0), 'tomb1': (-66, 1.0), 'heap0': (20, 1.25), 'heap1': (110, 1.2), 'column2': (12, 1.12)}
PROP = (5.0, 6.0, 2.5, 1.7)


def shapes():
    """A material that shows which way a surface looks, as the camera sees it."""
    n = kit.Nodes('shape')
    g = n.add('ShaderNodeNewGeometry')
    t = n.add('ShaderNodeVectorTransform', {'Vector': g.outputs['Normal']}, vector_type='NORMAL', convert_from='WORLD', convert_to='CAMERA')
    s = n.add('ShaderNodeVectorMath', {0: t.outputs[0], 1: (0.5, 0.5, -0.5)}, operation='MULTIPLY')
    a = n.add('ShaderNodeVectorMath', {0: s.outputs[0], 1: (0.5, 0.5, 0.5)}, operation='ADD')
    e = n.add('ShaderNodeEmission', {'Color': a.outputs[0], 'Strength': 1.0})
    n.t.links.new(e.outputs[0], n.out.inputs['Surface'])
    return n.mat


def three(scene, out, name, samples):
    """Colour under an even sky, shape, glow."""
    world = scene.world.node_tree.nodes['Background'].inputs
    v = scene.view_settings
    v.look = 'None'
    v.view_transform = 'Standard'
    v.exposure = 1.0
    world[0].default_value, world[1].default_value = (1, 1, 1, 1), 0.80
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle = 0.75, math.radians(70)
    ob = bpy.data.objects.new('sun', sun)
    ob.rotation_euler = (math.radians(18), math.radians(-12), 0)
    scene.collection.objects.link(ob)
    # What glows is wanted in the colour, but it may not light its surroundings here.
    scene.cycles.max_bounces = 2
    scene.cycles.samples = samples
    kit.render(f'{out}/{name}-colour.png')
    sun.energy = 0
    world[1].default_value = 0
    v.exposure = 0
    scene.cycles.max_bounces = 0
    scene.cycles.samples = 24
    kit.render(f'{out}/{name}-glow.png')
    v.view_transform = 'Raw'
    scene.view_layers[0].material_override = shapes()
    scene.cycles.use_denoising = False
    kit.render(f'{out}/{name}-shape.png')


if __name__ == '__main__':
    out, name, *rest = sys.argv[sys.argv.index('--') + 1:]
    samples = int(rest[0]) if rest else 48
    scene = kit.fresh(samples, (64, 64), True)
    scene.view_layers[0].cycles.use_denoising = True
    m = cloth.everything()
    if name == 'props':
        things = props(m)
        steps, sides, dense, cell = list(things), [0], 84, PROP
        columns, lines = 5, math.ceil(len(steps) / 5)
    else:
        steps, sides, dense, cell = SHEETS[name]
        columns, lines = len(steps), len(sides)
        parts = figures.FIGURES[name](m)
    w, h, ax, ay = cell
    if w * columns * dense > 8200:
        raise SystemExit('too wide')
    scene.render.resolution_x, scene.render.resolution_y = round(w * columns * dense), round(h * lines * dense)
    for i, what in enumerate(steps):
        for k, side in enumerate(sides):
            col, line = (i % columns, i // columns) if name == 'props' else (i, k)
            at = Matrix.Translation(RIGHT * (col * w + ax - columns * w / 2) + UP * (lines * h / 2 - (line + 1) * h + ay))
            if name == 'props':
                turn, size = PLACE.get(what, (0, 1.0))
                for me in things[what]:
                    ob = bpy.data.objects.new(me.name, me)
                    ob.matrix_world = at @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4)
                    scene.collection.objects.link(ob)
            else:
                stand(parts, figures.pose(name, *what), at @ Matrix.Rotation(math.radians(90 - side), 4, 'Z'))
    far = 60
    kit.camera((0, -far * math.cos(TILT), far * math.sin(TILT)), (0, 0, 0), ortho=max(w * columns, h * lines))
    scene.camera.data.clip_end = 300
    three(scene, out, name, samples)
    json.dump({'steps': steps if name == 'props' else len(steps), 'sides': len(sides), 'dense': dense, 'cell': cell, 'columns': columns}, open(f'{out}/{name}.json', 'w'))
