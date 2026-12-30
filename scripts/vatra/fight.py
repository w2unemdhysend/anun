"""The fight, as it should feel: one pool of amber light, four back to back, and the dark full of eyes.

blender -b --factory-startup -P fight.py -- OUT.png [samples] [scale]
"""
import math
import pathlib
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cartridge_signs
import cloth
import crypt
import figures
import kit
from look import stand
from sculpt import Clay, euler

out, *rest = sys.argv[sys.argv.index('--') + 1:]
samples = int(rest[0]) if rest else 64
share = float(rest[1]) if len(rest) > 1 else 0.5
rnd = random.Random(12)
scene = kit.fresh(samples, (int(1920 * share), int(1080 * share)))
scene.cycles.max_bounces = 5
scene.cycles.volume_bounces = 0
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.02
bg = scene.world.node_tree.nodes['Background']
bg.inputs[0].default_value, bg.inputs[1].default_value = (0.030, 0.050, 0.085, 1), 0.16
m = cloth.everything()
rock, dark = crypt.stone(), crypt.stone('stone2', 0.040)


def place(me, x, y, turn=0.0, size=1.0, z=0.0):
    for k in me if isinstance(me, list) else [me]:
        ob = bpy.data.objects.new(k.name, k)
        ob.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4)
        scene.collection.objects.link(ob)


crypt.floor(around=[(x * 8 - 12, y * 8 - 12) for x in range(4) for y in range(4)])
place(crypt.pyre(dark, crypt.char(), m['ember']), 0, 0)
crypt.fire((0, 0, 0.16), 0.80, 2.75, 9.5, 3.1)
kit.lamp('POINT', (0, 0, 1.25), (0, 0, 0), 760, (1.0, 0.44, 0.13), 0.42)
kit.lamp('POINT', (0, 0, 2.7), (0, 0, 0), 330, (1.0, 0.50, 0.18), 0.5)

# The vault around them.
col = [crypt.column(rock, broken=b, seed=i) for i, b in ((1, None), (2, 3.1), (3, 1.7))]
for x, y, k, t in ((-7.6, 6.3, 0, 10), (7.9, 6.6, 0, 50), (-11.4, 0.6, 2, 0), (11.0, -0.4, 1, 80), (-6.4, -6.7, 2, 30)):
    place(col[k], x, y, t)
place(crypt.tomb(dark, 2, 1.0), 7.9, 2.0, 28)
place(crypt.tomb(dark, 5), -8.7, 3.0, -24)
place(crypt.tomb(dark, 6, 1.0), -2.9, 9.2, 80)
for i, (x, y) in enumerate(((-7.6, 4.9), (6.1, 6.0), (8.8, -3.8), (-9.4, -2.6), (3.4, 9.6), (-5.0, 7.4))):
    place(crypt.rubble(dark, i, 9, rnd.uniform(0.2, 0.36)), x, y, rnd.uniform(0, 360))
side = crypt.wall(dark)
for i in range(-2, 3):
    place(side, i * 6.5, 12.6)

# Four, each with a side of their own.
parts = {k: figures.FIGURES[k](m) for k in figures.FIGURES if k != 'morok'}
HEROES = (('warrior', -1.95, -1.00, -48, 'hit', 0.60), ('warlock', 1.62, -1.45, 36, 'hit', 0.62), ('ranger', 1.95, 0.95, 118, 'stand', 0), ('cleric', -1.62, 1.25, -118, 'hit', 0.45))
for kind, x, y, turn, what, t in HEROES:
    at = Matrix.Translation((x, y, 0.0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
    stand(parts[kind], figures.pose(kind, what, t), at)
    if kind == 'warlock':
        kit.lamp('POINT', at @ Vector((0.16, -0.9, 1.6)), (0, 0, 0), 60, (1, 0.40, 0.09), 0.10)
    if kind == 'cleric':
        kit.lamp('POINT', at @ Vector((-0.3, -0.55, 2.3)), (0, 0, 0), 85, (1, 0.62, 0.28), 0.12)
    if kind == 'warrior':
        kit.lamp('POINT', at @ Vector((0.55, -0.95, 1.05)), (0, 0, 0), 55, (1, 0.33, 0.06), 0.15)

# The dead come from everywhere, thick in the dark, few near the light.
taken = [(x, y, 1.15) for _, x, y, *_ in HEROES] + [(0, 0, 1.5), (-7.6, 6.3, 1.2), (7.9, 6.6, 1.2), (7.9, 2.0, 1.4), (-8.7, 3.0, 1.4), (11, -0.4, 1.2), (-11.4, 0.6, 1.2), (-6.4, -6.7, 1.2), (0.9, 5.3, 1.9)]
crowd = []
for _ in range(6000):
    a, r = rnd.uniform(0, 2 * math.pi), 3.35 + 9.0 * rnd.random() ** 0.80
    x, y = math.cos(a) * r * 1.12, math.sin(a) * r
    if not (-11.5 < x < 11.5 and -7.4 < y < 11.4) or any((x - p) ** 2 + (y - q) ** 2 < (w + 0.30) ** 2 for p, q, w in taken):
        continue
    near = max(0.0, 1 - (r - 3.5) / 3.2)
    if rnd.random() < 0.40 * near:
        continue
    taken.append((x, y, 0.42 + 0.22 * near))
    crowd.append((x, y, r))
    if len(crowd) > 92:
        break
for i, (x, y, r) in enumerate(crowd):
    kind = rnd.choices(('bones', 'archer', 'crawler', 'mara'), (62, 15 if r > 6 else 0, 14, 8))[0]
    turn = math.degrees(math.atan2(-y, -x)) + 90 + rnd.uniform(-16, 16)
    what, t = ('hit', rnd.uniform(0.0, 0.8)) if r < 4.6 and kind != 'archer' else (('stand', 0) if kind == 'archer' and rnd.random() < 0.6 else ('walk', rnd.random()))
    at = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(rnd.uniform(0.94, 1.08), 4)
    stand(parts[kind], figures.pose(kind, what, t), at)
stand(parts['knight'], figures.pose('knight', 'walk', 0.32), Matrix.Translation((0.9, 5.2, 0)) @ Matrix.Rotation(math.radians(-6), 4, 'Z') @ Matrix.Scale(1.22, 4))
kit.lamp('AREA', (0.4, 9.4, 6.6), (0.9, 5.2, 2.4), 620, (0.35, 0.62, 1.0), 3.0)
kit.lamp('POINT', (0.2, 4.0, 2.9), (0, 0, 0), 30, (0.25, 0.65, 1.0), 0.2)

# What the four do. Thin lines and few of them.
def ring(r, thin, x, y, mat, z=0.045):
    c = Clay((-r - 0.1, -r - 0.1, -0.03), (r + 0.1, r + 0.1, 0.03), min(0.02, thin * 1.1))
    c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + c.y ** 2) - r) - thin, np.abs(c.z) - 0.006))
    place(c.mesh('circle', mat), x, y, 0, 1, z)


gleam = kit.glow('gleam', (1.0, 0.42, 0.08), 1.5)
cx, cy = -1.62, 1.25
ring(1.75, 0.014, cx, cy, gleam)
ring(1.42, 0.009, cx, cy, gleam)
cartridge_signs.circle(cx, cy, 1.585, 21, 0.105, gleam, 0.05)

wx, wy = 1.62, -1.45
for i in range(24):
    a = i / 24 * 2 * math.pi + rnd.uniform(-0.05, 0.05)
    h = rnd.uniform(0.34, 0.74)
    crypt.fire((wx + math.cos(a) * 1.62, wy + math.sin(a) * 1.62, 0.0), 0.18, h, 6, rnd.uniform(0, 90), 'lick')
for a in range(6):
    kit.lamp('POINT', (wx + math.cos(a * 1.047) * 1.62, wy + math.sin(a * 1.047) * 1.62, 0.35), (0, 0, 0), 15, (1, 0.34, 0.06), 0.16)

# The way of the maul: hot at its end, nothing where it began.
at = Matrix.Translation((-1.95, -1.00, 0)) @ Matrix.Rotation(math.radians(-48), 4, 'Z')
n = 60
import bmesh
bm = bmesh.new()
rows = []
fade = bm.verts.layers.float.new('fade')
for i in range(n + 1):
    t = i / n
    a = math.radians(-118 + 152 * t)
    row = []
    for k in range(5):
        r = 1.42 - 0.56 * t ** 1.5 * (k / 4)
        v = bm.verts.new(at @ Vector((math.sin(a) * r, -math.cos(a) * r, 1.02 - 0.12 * math.sin(math.pi * t) - 0.02 * k)))
        v[fade] = t ** 2.4 * (1 - k / 4) ** 1.3
        row.append(v)
    rows.append(row)
for a, b in zip(rows, rows[1:]):
    for k in range(4):
        bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
s = kit.Nodes('sweep')
f = s.add('ShaderNodeAttribute', attribute_name='fade').outputs['Fac']
s.set(color=(0, 0, 0, 1), spec=0.0, glow=s.ramp(f, (0.0, (0.9, 0.07, 0.004)), (0.7, (1.0, 0.36, 0.05))), power=5.0, alpha=s.math('MULTIPLY', f, 0.85))
kit.put(bm, 'sweep', s.mat, True)

# Arrows: five thin lines of gold.
at = Matrix.Translation((1.95, 0.95, 0)) @ Matrix.Rotation(math.radians(118), 4, 'Z')
streak = kit.Nodes('streak')
g = streak.add('ShaderNodeSeparateXYZ', {'Vector': streak.coords('Generated')})
streak.set(color=(0, 0, 0, 1), spec=0.0, glow=(1.0, 0.46, 0.08, 1), power=7.0, alpha=streak.math('POWER', g.outputs[2], 2.0))
for i in range(5):
    a = math.radians((i - 2) * 9.5)
    way = (at.to_3x3() @ Vector((math.sin(a), -math.cos(a), 0))).normalized()
    p = at @ Vector((0, 0, 1.36)) + way * (2.7 + [0.7, 0.2, 0.9, 0.0, 0.5][i])
    c = Clay((-0.02, -0.02, -1.5), (0.02, 0.02, 0.02), 0.006)
    c.add(c.limb((0, 0, -1.48), (0, 0, 0), 0.0065, 0.0105))
    ob = bpy.data.objects.new('streak', c.mesh('streak', streak.mat))
    ob.matrix_world = Matrix.Translation(p) @ way.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    scene.collection.objects.link(ob)

# Embers that rise from the fire.
c = Clay((-0.03, -0.03, -0.03), (0.03, 0.03, 0.03), 0.006)
c.add(c.ball((0, 0, 0), 0.012))
spark = c.mesh('spark', kit.glow('spark', (1, 0.36, 0.05), 18))
for _ in range(70):
    h = rnd.uniform(0.6, 5.0)
    a, r = rnd.uniform(0, 6.28), rnd.uniform(0.05, 0.4 + h * 0.36)
    place(spark, math.cos(a) * r + 0.12 * h, math.sin(a) * r, 0, rnd.uniform(0.5, 1.25), h)
# Bones on the ground tell that this is not the first hour.
import dead
bits = [dead.skull(m['bone'], 'relic'), dead.long_bone(m['bone'], 0.42, name='relic'), dead.long_bone(m['bone'], 0.3, name='relic')]
for _ in range(22):
    a, r = rnd.uniform(0, 6.28), rnd.uniform(1.9, 8)
    x, y = math.cos(a) * r, math.sin(a) * r
    ob = bpy.data.objects.new('relic', rnd.choice(bits))
    ob.matrix_world = Matrix.Translation((x, y, 0.05)) @ euler(rnd.uniform(70, 110), rnd.uniform(-20, 20), rnd.uniform(0, 360))
    scene.collection.objects.link(ob)

# Moonlight falls in from high above, hardly more than a guess.
kit.lamp('AREA', (-9, 10, 15), (0, 1, 0), 900, (0.42, 0.62, 1.0), 6)
kit.lamp('AREA', (10, -9, 14), (0, 0, 0), 330, (0.45, 0.62, 1.0), 7)
e = math.radians(47)
far = 30
kit.camera((0.25, -far * math.cos(e) + 1.75, far * math.sin(e)), (0.25, 1.95, 0.55), 60)
kit.halo(1.2, 0.30, 0.5)
kit.render(out)
