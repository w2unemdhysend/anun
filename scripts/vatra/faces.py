"""Portraits of the eight, lit by the fire. blender -b --factory-startup -P faces.py -- OUT_DIR [samples] [name ...]"""
import math
import pathlib
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import figures
import kit
import models
from figures import Pose, joints, stick
from look import stand
from sculpt import Clay

out, *rest = sys.argv[sys.argv.index('--') + 1:]
only = rest[1:]
#: which way the figure turns, where to look, how close, step
FACES = {'warrior': (-14, (0.0, 0, 1.64), 0.70, 'stand'), 'warlock': (10, (0.10, 0, 1.62), 0.92, 'stand'), 'ranger': (-30, (0.00, 0, 1.60), 0.62, 'walk'), 'cleric': (12, (-0.04, 0, 1.64), 0.66, 'stand'),
         'gravimancer': (-14, (-0.13, 0, 1.69), 0.86, 'stand'), 'reaper': (-20, (-0.02, 0, 1.66), 0.72, 'stand'), 'weaver': (12, (-0.12, 0, 1.70), 0.98, 'stand'), 'artificer': (16, (-0.02, 0, 1.63), 0.68, 'stand')}


def held(at, way, front=(0, -1, 0), grip=9, **kw):
    """The later four: calm, and what they carry is where the picture shows it."""
    q = joints(Pose(**{**dict(lift=-0.03, hips=(2, 0, -8), chest=(4, 0, -6), head=(2, 0, 12), foot_r=(-0.18, 0.10, 0), foot_l=(0.17, -0.12, 0), weapon=stick(at, way, front), grip=None if grip == 9 else grip, wind=(0, 0.04)), **kw}))
    q['heart'] = Matrix.Translation(q['chest'].translation)
    return q


POSES = {'gravimancer': lambda: held((-0.36, -0.26, 1.16), (-0.02, -0.02, 1), hand_l=(0.36, -0.20, 0.96)),
         'reaper': lambda: held((0.25, 0.20, 0.86), (0.06, 0.02, 1), hand_l=(0.34, -0.10, 0.95), head=(5, 0, 14)),
         'weaver': lambda: held((-0.42, -0.14, 0.98), (0.02, -0.03, 1), hand_l=(0.36, -0.20, 1.02), head=(3, 0, -4)),
         'artificer': lambda: held((-0.30, -0.24, 1.10), (-0.10, -0.20, 1), hand_l=(0.36, -0.20, 1.02), head=(2, 0, -2))}
#: how far in front of the neck, how high
EYES = {'warlock': (-0.125, 0.115), 'ranger': (-0.115, 0.115), 'cleric': (-0.115, 0.115), 'gravimancer': (-0.104, 0.140), 'reaper': (-0.108, 0.120), 'weaver': (-0.112, 0.112)}
scene = kit.fresh(int(rest[0]) if rest else 160, (384, 384), True)
bg = scene.world.node_tree.nodes['Background'].inputs
bg[0].default_value, bg[1].default_value = (0.020, 0.032, 0.050, 1), 0.35
m = models.materials()
for i, (name, (turn, look, wide, what)) in enumerate(FACES.items()):
    if only and name not in only:
        continue
    x = i * 30.0
    pose = POSES[name]() if name in POSES else figures.pose(name, what, 0.0)
    stand(models.FIGURES[name](m), pose, Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z'))
    at = Vector((x, 0, 0)) + Vector(look)
    if name in EYES:
        # Two sparks of the fire in the eyes.
        head = Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ pose['head']
        eye = kit.glow(f'eye-{name}', (1.0, 0.42, 0.08), 7.0)
        for side in (-1, 1):
            c = Clay((-0.03, -0.03, -0.03), (0.03, 0.03, 0.03), 0.002)
            c.add(c.ball((0, 0, 0), (0.0135, 0.008, 0.0062)))
            ob = bpy.data.objects.new('eye', c.mesh('eye', eye))
            ob.matrix_world = head @ Matrix.Translation(Vector((side * 0.034, EYES[name][0], EYES[name][1]))) @ Matrix.Rotation(math.radians(side * -14), 4, 'Y')
            scene.collection.objects.link(ob)
    # The fire is in front and below, the cold comes from behind.
    kit.lamp('AREA', at + Vector((-1.5, -2.2, -0.35)), at, 92, (1.0, 0.50, 0.17), 0.9)
    kit.lamp('AREA', at + Vector((1.7, -1.8, 0.8)), at, 26, (1.0, 0.62, 0.32), 1.2)
    kit.lamp('AREA', at + Vector((1.6, 1.8, 1.1)), at, 120, (0.34, 0.60, 1.0), 0.8)
    cam = kit.camera(at + Vector((0, -5, -1.5 if name == 'warlock' else 0.30)), at, ortho=wide)
    kit.render(f'{out}/face-{name}.png')
