"""What stands, hangs and lies about in halls: fire bowls and torches of iron, chains, heaps of fallen stone, broken columns, blind windows."""
import math

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from kits_core import DARK, GLOW, GOLD, IRON, PI, ROUGH, TRIM, WOOD, Model, Stone, attic, coords, joint, lancet, link, ngon, spokes, step, thinned, turned
from kits_crypt import aged, dressed, moulded, round_column
from sculpt import euler, f32


# ---------------------------------------------------------------- blocks, and how they fall

def cut_block(x, y, z, seed, kind='box', chips=0.04, breaks=2):
    """One stone of a wall that has fallen: its mesh lies around its own middle."""
    m = 0.05
    c = Stone((-x - m, -y - m, -z - m), (x + m, y + m, z + m), max(0.0075, max(x, y, z) / 46))
    q = c.box((0, 0, 0), (x, y, z), soft=0.008)
    if kind == 'wedge':
        # A stone out of an arch.
        q = np.maximum(q, (np.abs(c.x) - x + 0.24 * (z - c.z) * x / z) * 0.95)
    elif kind == 'drum':
        q = c.tube((0, 0, 0), x, z)
        q = np.maximum(q, -(np.sqrt((np.mod(np.arctan2(c.y, c.x), PI / 8) - PI / 16) ** 2 * x * x + (np.hypot(c.x, c.y) - x) ** 2) - 0.028))
    elif kind == 'moulded':
        # A piece of a cornice.
        q = np.maximum(q, -(np.sqrt((c.y + y) ** 2 + (c.z + z * 0.25) ** 2) - z * 0.62))
        q = np.minimum(q, np.maximum(np.abs(c.x) - x, np.sqrt((c.y + y * 0.62) ** 2 + (c.z - z * 0.70) ** 2) - z * 0.26))
    c.add(q)
    r = np.random.default_rng(seed)
    for i in range(1 if kind == 'drum' else breaks):
        n = Vector(r.normal(size=3)).normalized()
        e = abs(n.x) * x + abs(n.y) * y + abs(n.z) * z
        c.broken(seed + i * 3, 0.22, (tuple(n * e * r.uniform(0.40, 0.72)), tuple(n)), 0.05)
    c.chipped(chips, 0.7, seed + 1, 0.22)
    c.chipped(0.014, 0.7, seed + 2, 0.10)
    c.weathered(0.005, 0.16, seed + 3)
    c.cracked(0.6, 0.004, 0.03, seed + 4, 0.35)
    return c


def tumble(shapes, drops, walls=(), frames=190):
    """Lets blocks fall and gives where each of them comes to rest. `drops`: which shape, from where, and how it is turned."""
    s = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    s.rigidbody_world.point_cache.frame_end = frames
    s.rigidbody_world.substeps_per_frame, s.rigidbody_world.solver_iterations = 12, 24
    held = []

    def solid(ob, kind, shape='CONVEX_HULL'):
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.rigidbody.object_add(type=kind)
        b = ob.rigid_body
        b.collision_shape, b.friction, b.restitution, b.use_margin, b.collision_margin = shape, 0.85, 0.02, True, 0.002
        b.linear_damping, b.angular_damping = 0.12, 0.35
        ob.select_set(False)
        held.append(ob)
        return ob
    for at, half in [((0, 0, -0.5), (6, 6, 0.5)), *walls]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=at, scale=[2 * v for v in half])
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        solid(bpy.context.object, 'PASSIVE', 'BOX')
    low = [thinned(q, 160) for q in shapes]
    obs = []
    size = [d[3] for d in drops]
    for n, (i, at, turn, _) in enumerate(drops):
        ob = link(f'fall{n}', low[i])
        ob.rotation_mode = 'XYZ'
        ob.location, ob.rotation_euler = at, Euler([math.radians(v) for v in turn])
        ob.scale = [size[n]] * 3
        solid(ob, 'ACTIVE').rigid_body.mass = 40
        obs.append(ob)
    for f in range(1, frames + 1):
        s.frame_set(f)
    bpy.context.view_layer.update()
    out = [ob.matrix_world.copy() for ob in obs]
    for ob in held:
        bpy.data.objects.remove(ob)
    bpy.ops.rigidbody.world_remove()
    s.frame_set(1)
    return out


def pebbles(r, n, spread, sizes, seed, dense=lambda x, y: 1.0, small=0.0075):
    """Small stones in one piece of clay. They lie where they lie, a little in the ground."""
    x0, x1, y0, y1 = spread
    c = Stone((x0 - 0.12, y0 - 0.12, -0.03), (x1 + 0.12, y1 + 0.12, max(sizes) * 1.7), small)
    left, go = n, 0
    while left and go < n * 20:
        go += 1
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        if r.random() > dense(x, y):
            continue
        left -= 1
        s = sizes[0] + (sizes[1] - sizes[0]) * r.random() ** 2.6
        h = np.array([1, r.uniform(0.6, 0.95), r.uniform(0.45, 0.8)]) * s
        t = euler(r.uniform(-16, 16), r.uniform(-16, 16), r.uniform(0, 360))
        q = c.box((x, y, h[2] * 0.72), h, t, 0.0)
        # Corners off, so that it is no brick.
        a, b, d = c.local((x, y, h[2] * 0.72), t)
        for _ in range(4):
            v = Vector(r.normal(size=3)).normalized()
            q = np.maximum(q, a * v.x + b * v.y + d * v.z - s * r.uniform(0.52, 0.80))
        c.add(q)
    c.chipped(0.010, 0.6, seed, 0.08)
    c.weathered(0.003, 0.05, seed + 1)
    return c


def stones(seed):
    """The five shapes heaps are made of."""
    a = cut_block(0.30, 0.17, 0.15, seed)
    b = cut_block(0.21, 0.19, 0.14, seed + 10)
    d = cut_block(0.17, 0.15, 0.20, seed + 20, 'wedge')
    e = cut_block(0.34, 0.24, 0.055, seed + 30, chips=0.035)
    f = cut_block(0.27, 0.15, 0.13, seed + 40, 'moulded')
    return [q.body(TRIM, 1.0) for q in (a, b, d, e, f)]


def rubble():
    """A heap at the foot of a wall. Its back is at y = 0."""
    r = np.random.default_rng(601)
    kinds = stones(601)
    order = [3, 0, 1, 0, 2, 4, 1, 3, 0, 2, 1, 4, 2, 1, 0, 3, 2, 1, 4, 0]
    drops = [(int(k), (r.normal(0, 0.30), -r.uniform(0.28, 0.52), 0.35 + 0.30 * i), r.uniform(0, 360, 3), r.uniform(0.55, 1.05) if i > 2 else 1.1) for i, k in enumerate(order)]
    # Low borders keep its foot together, as larger stones below it would.
    at = tumble([k.mesh for k in kinds], drops, [((0, 0.5, 3), (3, 0.5, 5)), ((-1.75, -1, 0.1), (0.6, 2, 0.13)), ((1.75, -1, 0.1), (0.6, 2, 0.13)), ((0, -1.62, 0.1), (3, 0.6, 0.11))])
    out = [kinds[d[0]].moved(m) for d, m in zip(drops, at) if m.translation.length < 1.75]
    near = lambda x, y: math.exp(-((x / 1.0) ** 2 + ((y + 0.35) / 0.65) ** 2))
    out.append(pebbles(r, 64, (-1.5, 1.5, -1.45, -0.05), (0.020, 0.085), 640, near).body(ROUGH, 0.7))
    return Model('rubble', out, (8600, 2100, 420), 1024, back=0.0, far=0.5)


def heap():
    """The same in the open: what lies under a hole in a vault."""
    r = np.random.default_rng(651)
    kinds = stones(651)
    order = [3, 0, 1, 0, 4, 2, 0, 3, 1, 2, 4, 0, 1, 2, 3, 1, 0, 2, 4, 1, 3, 0]
    drops = [(int(k), (r.normal(0, 0.26), r.normal(0, 0.26), 0.35 + 0.30 * i), r.uniform(0, 360, 3), r.uniform(0.55, 1.05) if i > 3 else 1.15) for i, k in enumerate(order)]
    side = [((2.0 * math.cos(a), 2.0 * math.sin(a), 0.1), (0.9 if abs(math.cos(a)) > 0.5 else 3, 3 if abs(math.cos(a)) > 0.5 else 0.9, 0.12)) for a in (0, PI / 2, PI, PI * 1.5)]
    at = tumble([k.mesh for k in kinds], drops, side)
    out = [kinds[d[0]].moved(m) for d, m in zip(drops, at) if m.translation.length < 1.6]
    near = lambda x, y: math.exp(-(x * x + y * y) / 1.0)
    out.append(pebbles(r, 80, (-1.6, 1.6, -1.6, 1.6), (0.020, 0.09), 690, near, 0.0085).body(ROUGH, 0.7))
    return Model('heap', out, (9200, 2200, 440), 1024, far=0.5)


def debris():
    """Small stones and two broken ones, about two metres wide: along walls and under everything that has lost a piece."""
    r = np.random.default_rng(701)
    c = pebbles(r, 74, (-1.0, 1.0, -0.85, 0.85), (0.016, 0.075), 701, lambda x, y: math.exp(-(x * x * 1.4 + y * y * 2.2)), 0.0068)
    a = cut_block(0.17, 0.12, 0.095, 711).body(TRIM, 1.0)
    b = cut_block(0.13, 0.12, 0.05, 721).body(TRIM, 1.0)
    lay = lambda q, x, y, z, t: q.moved(Matrix.Translation((x, y, z)) @ euler(*t))
    return Model('debris', [c.body(ROUGH, 0.9), lay(a, 0.24, -0.10, 0.085, (4, 7, 31)), lay(b, -0.36, 0.22, 0.042, (-3, 5, -40))], (3600, 900, 190), 512, far=0.35)


def block():
    a = cut_block(0.36, 0.22, 0.19, 731, chips=0.06)
    return Model('block', [a.body(TRIM, 1.0).moved(Matrix.Translation((0, 0, 0.18)) @ euler(1.5, -2.5, 0))], (1500, 420, 90), 512, far=0.4)


# ---------------------------------------------------------------- broken columns

def stump():
    """What is left standing of a column: foot, one drum and a half. About 1.5 m high."""
    c = Stone((-0.82, -0.82, 0), (0.82, 0.82, 1.80), 0.0118)
    eight = lambda a: ngon(a, 8, 0.0)
    c.add(turned(c, [(0, 0.74), (0.17, 0.74), (0.185, 0.71)], shape=eight))
    c.add(turned(c, [(0.18, 0.66), *attic(0.20, 0.53, 0.12, 0.26), (0.47, 0.52), (0.49, 0.50)]))
    shaft = c.tube((0, 0, 1.1), 0.485, 0.66)
    a = np.arctan2(c.y, c.x)
    n = 14
    w = 2 * PI * 0.485 / n
    u = (np.mod(a / (2 * PI) * n, 1) - 0.5) * w
    shaft = np.maximum(shaft, -(np.sqrt(u * u + (np.hypot(c.x, c.y) - 0.505) ** 2) - w * 0.42))
    c.add(np.maximum(shaft, 0.50 - c.z))
    joint(c, np.where(c.z > 0.6, c.z - 1.08, 9), 0.006, 0.05)
    c.broken(741, 0.45, ((0, 0, 1.42), (0.42, 0.24, 0.88)), 0.17)
    aged(c, 742, 0.05, 0.7, 0.45)
    r = np.random.default_rng(745)
    d = pebbles(r, 34, (-1.05, 1.05, -1.05, 1.05), (0.02, 0.08), 746, lambda x, y: float(0.62 < math.hypot(x, y) < 1.05) * 0.8, 0.0085)
    b = cut_block(0.24, 0.17, 0.13, 751).body(TRIM, 0.8)
    return Model('stump', [c.body(TRIM, 1.0), d.body(ROUGH, 0.5), b.moved(Matrix.Translation((0.80, -0.42, 0.115)) @ euler(6, 9, 35))], (6600, 1600, 330), 1024, far=0.6)


def drums():
    """A column that has fallen along x: three drums out of line, its capital a little further on."""
    kinds = []
    for i, (r, h) in enumerate(((0.47, 0.44), (0.46, 0.50), (0.455, 0.40))):
        kinds.append(cut_block(r, r, h, 761 + i * 10, 'drum', 0.05))
    cap = Stone((-0.66, -0.66, -0.36), (0.66, 0.66, 0.36), 0.0125)
    cap.add(turned(cap, [(-0.31, 0.44), (-0.27, 0.47), (-0.24, 0.43), (0.02, 0.47), (0.16, 0.56), (0.19, 0.60)]))
    for i in range(8):
        a = i * PI / 4
        cap.add(cap.string([(math.cos(a) * q, math.sin(a) * q, z) for q, z in ((0.43, -0.22), (0.49, -0.02), (0.60, 0.12), (0.62, 0.05))], [0.085, 0.080, 0.050, 0.035]), 0.02)
    cap.add(cap.box((0, 0, 0.25), (0.56, 0.56, 0.065), soft=0.012))
    cap.broken(791, 0.4, ((0.36, 0.30, 0.0), (0.8, 0.5, 0.1)), 0.12)
    aged(cap, 792, 0.05, 0.7, 0.4)
    lying = euler(0, 90, 0)
    put = [(-1.02, 0.03, 0.455, 2, 20), (-0.02, -0.07, 0.448, -7, 75), (0.97, 0.10, 0.440, 11, 130)]
    out = [k.body(TRIM, 1.0).moved(Matrix.Translation((x, y, z)) @ euler(0, 0, t) @ lying @ euler(0, 0, roll)) for k, (x, y, z, t, roll) in zip(kinds, put)]
    out.append(cap.body(TRIM, 1.0).moved(Matrix.Translation((1.95, -0.16, 0.50)) @ euler(8, 71, 24)))
    r = np.random.default_rng(795)
    out.append(pebbles(r, 56, (-1.6, 2.3, -0.95, 0.95), (0.02, 0.085), 796, lambda x, y: math.exp(-((abs(y) - 0.52) / 0.24) ** 2), 0.0105).body(ROUGH, 0.5))
    return Model('drums', out, (8800, 2100, 420), 1024, far=0.7)


# ---------------------------------------------------------------- iron and fire

def forged(c, seed, weight, mat=IRON):
    """Hammered, eaten by rust."""
    c.ages()
    c.d = c.d + 0.0016 * c.noise(0.030, seed, 2) + 0.0012 * c.noise(0.012, seed + 1, 1)
    return c.body(mat, weight)


def pedestal(c, w, z1, seed):
    """A square post with sunk fields, a foot and a lid."""
    c.add(c.box((0, 0, 0.075), (w + 0.085, w + 0.085, 0.080), soft=0.012))
    c.add(c.box((0, 0, 0.185), (w + 0.035, w + 0.035, 0.035), soft=0.014), 0.008)
    c.add(c.box((0, 0, (0.15 + z1) / 2), (w, w, (z1 - 0.15) / 2), soft=0.008))
    for s in (-1, 1):
        for x, y in ((c.x, c.y), (c.y, c.x)):
            q = np.maximum(np.maximum(np.abs(x) - w + 0.075, np.abs(c.z - (0.24 + z1 - 0.13) / 2) - (z1 - 0.37) / 2 + 0.02), w - 0.022 - s * y)
            c.cut(q, 0.010)
            # A lozenge in each field.
            m = (0.24 + z1 - 0.13) / 2
            c.add(np.maximum(np.maximum(np.abs(x) / 0.62 + np.abs(c.z - m) - 0.155, w - 0.030 - s * y), s * y - w + 0.004) * 0.75, 0.006)
    c.add(c.box((0, 0, z1 - 0.055), (w + 0.030, w + 0.030, 0.030), soft=0.012), 0.010)
    c.add(c.box((0, 0, z1 + 0.012), (w + 0.075, w + 0.075, 0.048), soft=0.014), 0.004)
    aged(c, seed, 0.042, 0.65)


def coals(r, z, seed):
    """Embers: a glowing bed with dark lumps on it."""
    g = Stone((-r - 0.04, -r - 0.04, z - 0.12), (r + 0.04, r + 0.04, z + 0.10), 0.0075)
    q = np.hypot(g.x, g.y)
    g.add(np.maximum(q - r, np.abs(g.z - z + 0.03 - 0.035 * np.cos(np.clip(q / r, 0, 1) * 1.5)) - 0.030))
    g.d = g.d + 0.020 * g.noise(0.075, seed, 2)
    d = Stone((-r - 0.05, -r - 0.05, z - 0.08), (r + 0.05, r + 0.05, z + 0.15), 0.0075)
    rnd = np.random.default_rng(seed)
    for i in range(26):
        a, b = i * 2.4 + rnd.uniform(-0.3, 0.3), math.sqrt((i + 0.4) / 26) * r * 0.97
        s = rnd.uniform(0.030, 0.056)
        d.add(d.box((math.cos(a) * b, math.sin(a) * b, z + 0.036 * math.cos(b / r * 1.4) + rnd.uniform(0, 0.02)), (s, s * 0.8, s * 0.7), euler(*rnd.uniform(0, 360, 3)), 0.006))
    d.chipped(0.012, 0.6, seed + 1, 0.05)
    d.d = d.d + 0.006 * d.noise(0.03, seed + 2, 2)
    return [g.body(GLOW, 0.4), d.body(ROUGH, 0.7)]


def basket(z, r, seed):
    """A bowl of riveted iron with eight prongs, their tips bent outwards."""
    c = Stone((-r - 0.16, -r - 0.16, z - 0.22), (r + 0.16, r + 0.16, z + 0.24), 0.0062)
    q = np.hypot(c.x, c.y)
    bowl = np.abs(np.sqrt(q * q + ((c.z - z - 0.02) * 1.75) ** 2) - r) * 0.72 - 0.0095
    c.add(np.maximum(bowl, c.z - z - 0.02))
    for h, w in ((z + 0.015, 1.02), (z + 0.105, 1.07)):
        c.add(np.maximum(np.abs(q - r * w) - 0.0085, np.abs(c.z - h) - 0.019), 0.002)
    for i in range(8):
        a = (i + 0.5) * PI / 4
        e = lambda k, h: (math.cos(a) * r * k, math.sin(a) * r * k, h)
        c.add(c.string([e(0.30, z - 0.150), e(0.72, z - 0.105), e(1.03, z - 0.005), e(1.09, z + 0.105), e(1.17, z + 0.190), e(1.30, z + 0.205)], [0.013, 0.014, 0.0145, 0.0135, 0.011, 0.007]), 0.003)
        c.add(c.ball(e(1.10, z + 0.015), 0.0145), 0.002)
        c.add(c.ball(e(1.14, z + 0.105), 0.0140), 0.002)
    c.add(turned(c, [(z - 0.215, 0.115), (z - 0.195, 0.115), (z - 0.190, 0.055), (z - 0.155, 0.050), (z - 0.135, 0.075)]), 0.004)
    return forged(c, seed, 1.5)


def brazier():
    """A bowl of embers on a stone post: they lie at 1.12 m."""
    c = Stone((-0.40, -0.40, 0), (0.40, 0.40, 0.93), 0.0088)
    pedestal(c, 0.255, 0.86, 801)
    return Model('brazier', [c.body(TRIM, 1.0), basket(1.125, 0.29, 805), *coals(0.226, 1.135, 807)], (6800, 1700, 340), 1024, far=0.5)


def tripod():
    """The same without the stone, for lands that build with other things."""
    c = Stone((-0.40, -0.40, 0), (0.40, 0.40, 1.0), 0.0066)
    for i in range(3):
        a = i * 2 * PI / 3 + PI / 2
        e = lambda k, h: (math.cos(a) * k, math.sin(a) * k, h)
        c.add(c.string([e(0.345, 0.018), e(0.315, 0.012), e(0.285, 0.04), e(0.215, 0.32), e(0.185, 0.60), e(0.235, 0.88), e(0.29, 0.985)], [0.017, 0.022, 0.019, 0.017, 0.016, 0.018, 0.016]), 0.003)
    for h, k in ((0.32, 0.215), (0.60, 0.183)):
        c.add(c.ring((0, 0, h), k, 0.0115), 0.004)
    for i in range(3):
        a = i * 2 * PI / 3 + PI / 2
        c.add(c.limb((0, 0, 0.32), (math.cos(a) * 0.215, math.sin(a) * 0.215, 0.32), 0.009), 0.003)
    c.add(c.ball((0, 0, 0.32), 0.026), 0.004)
    return Model('tripod', [forged(c, 811, 1.0), basket(1.125, 0.29, 815), *coals(0.226, 1.135, 817)], (6200, 1500, 320), 1024, far=0.5)


def sconce():
    """A torch in a ring of iron. y = 0 is the wall, and its flame begins at z = 0, 0.32 before the wall."""
    c = Stone((-0.12, -0.44, -0.66), (0.12, 0.05, 0.06), 0.0052)
    c.add(c.box((0, -0.006, -0.36), (0.042, 0.014, 0.165), soft=0.004))
    c.add(np.maximum(c.box((0, -0.006, -0.545), (0.055, 0.014, 0.055), euler(0, 45, 0), 0.004), 0), 0.004)
    c.add(np.maximum(c.box((0, -0.006, -0.175), (0.050, 0.014, 0.050), euler(0, 45, 0), 0.004), 0), 0.004)
    for z in (-0.26, -0.47):
        c.add(c.ball((0, -0.022, z), 0.014), 0.002)
    c.add(c.string([(0, -0.01, -0.46), (0, -0.10, -0.475), (0, -0.185, -0.42), (0, -0.205, -0.36)], [0.0135, 0.0125, 0.0120, 0.0130]), 0.004)
    c.add(c.string([(0, -0.01, -0.24), (0, -0.09, -0.215), (0, -0.19, -0.235)], [0.0115, 0.0105, 0.0105]), 0.004)
    # The way the torch leans.
    lean = Matrix.Translation((0, -0.215, -0.33)) @ euler(18, 0, 0)
    e = lambda x, y, z: tuple(lean @ Vector((x, y, z)))
    r = lean.to_3x3().to_4x4()
    for h, k in ((-0.055, 0.046), (0.095, 0.062)):
        c.add(c.ring(e(0, 0, h), k, 0.0105, r), 0.003)
    for i in range(4):
        a = i * PI / 2 + PI / 4
        c.add(c.string([e(math.cos(a) * k, math.sin(a) * k, h) for k, h in ((0.044, -0.055), (0.062, 0.095), (0.072, 0.175), (0.092, 0.200))], [0.0088, 0.0088, 0.0078, 0.0050]), 0.002)
    w = Stone((-0.09, -0.42, -0.70), (0.09, -0.02, 0.06), 0.0048)
    w.add(w.limb(e(0, 0, -0.30), e(0, 0, 0.16), 0.024, 0.034))
    w.d = w.d + 0.0025 * np.sin(np.arctan2(w.x, w.y + 0.2) * 11)
    # Rags soaked in tar.
    t = Stone((-0.11, -0.46, -0.22), (0.11, -0.16, 0.10), 0.0050)
    for i in range(5):
        t.add(t.ring(e(0, 0, 0.13 + i * 0.036), 0.024 + 0.010 * math.sin((i + 0.6) / 5 * PI), 0.024, r @ euler(9 * math.sin(i * 2.1), 9 * math.cos(i * 2.1), 0)), 0.004)
    t.add(t.limb(e(0, 0, 0.12), e(0, 0, 0.29), 0.036, 0.022), 0.004)
    t.d = t.d + 0.008 * t.noise(0.035, 823, 2)
    return Model('sconce', [forged(c, 821, 1.2), w.body(WOOD, 0.6), t.body(DARK, 0.5)], (3400, 850, 180), 512, floor=False, back=0.0, far=0.3)


def link_(c, a, b, side, r=0.032, thick=0.0088):
    """One link of a chain from a to b, flat towards `side`."""
    a, b = Vector(a), Vector(b)
    w = (b - a).normalized()
    s = (Vector(side) - w * w.dot(Vector(side))).normalized()
    half = (b - a).length / 2
    m = (a + b) / 2
    x, y, z = c.x - m.x, c.y - m.y, c.z - m.z
    u = x * w.x + y * w.y + z * w.z
    v = x * s.x + y * s.y + z * s.z
    n = w.cross(s)
    o = x * n.x + y * n.y + z * n.z
    q = np.sqrt(np.maximum(np.abs(u) - half + r * 0.45, 0) ** 2 + v * v) - r
    return np.sqrt(q * q + o * o) - thick


def chain_of(points, seed, size=(0.03, 0.03, 0.03), stepsize=0.0055, each=0.088):
    """Links along a line of points."""
    p = [Vector(q) for q in points]
    long = [0]
    for a, b in zip(p, p[1:]):
        long.append(long[-1] + (b - a).length)
    n = round(long[-1] / each)
    at = lambda t: Vector([np.interp(t, long, [q[i] for q in p]) for i in range(3)])
    lo = [min(q[i] for q in p) - 0.05 for i in range(3)]
    hi = [max(q[i] for q in p) + 0.05 for i in range(3)]
    c = Stone(lo, hi, stepsize)
    for i in range(n):
        a, b = at(i * long[-1] / n), at((i + 1) * long[-1] / n)
        w = (b - a).normalized()
        side = Vector((1, 0.2, 0)) if abs(w.z) > 0.7 else Vector((0, 0, 1))
        other = w.cross(side)
        k = (i % 2) * PI / 2 + 0.35 * math.sin(i * 1.7)
        c.add(link_(c, a - w * 0.016, b + w * 0.016, side * math.cos(k) + other * math.sin(k)))
    return c


def swag():
    """A chain that hangs between two points 3 m apart, and an end of it that has come loose. Its ends are at z = 0."""
    line = [(x, 0.03 * math.sin(x * 2), 0.92 * ((x / 1.5) ** 2 - 1)) for x in np.linspace(-1.5, 1.5, 40)]
    a = chain_of(line, 831)
    b = chain_of([(0.55, 0.02, -0.80), (0.56, 0.03, -1.15), (0.55, 0.02, -1.62)], 835)
    return Model('swag', [forged(a, 832, 1.0), forged(b, 836, 0.5)], (6200, 1500, 340), 0, floor=False, far=0.12)


def links():
    """Two metres of chain, straight down from z = 0."""
    return Model('links', [forged(chain_of([(0, 0, 0), (0, 0, -2)], 841), 842, 1.0)], (3000, 700, 150), 0, floor=False, far=0.12)


def chandelier():
    """A wheel of iron with eight candles, three chains to one ring. z = 0 is where it hangs from."""
    c = Stone((-0.86, -0.86, -1.62), (0.86, 0.86, -1.10), 0.0088)
    q = np.hypot(c.x, c.y)
    c.add(np.maximum(np.abs(q - 0.70) - 0.012, np.abs(c.z + 1.42) - 0.042))
    c.add(np.maximum(np.abs(q - 0.24) - 0.010, np.abs(c.z + 1.42) - 0.026), 0.002)
    for i in range(4):
        a = i * PI / 4
        for s in (-1, 1):
            c.add(c.limb((math.cos(a) * 0.24 * s, math.sin(a) * 0.24 * s, -1.42), (math.cos(a) * 0.70 * s, math.sin(a) * 0.70 * s, -1.42), 0.013), 0.004)
    for i in range(8):
        a = (i + 0.5) * PI / 4
        x, y = math.cos(a) * 0.70, math.sin(a) * 0.70
        c.add(turned(c, [(-1.385, 0.02), (-1.350, 0.03), (-1.340, 0.072), (-1.320, 0.080), (-1.314, 0.074)], (x, y)), 0.003)
        c.add(c.string([(x, y, -1.46), (x * 1.02, y * 1.02, -1.51), (x * 1.09, y * 1.09, -1.545), (x * 1.13, y * 1.13, -1.52)], [0.011, 0.011, 0.009, 0.006]), 0.004)
    w = Stone((-0.80, -0.80, -1.36), (0.80, 0.80, -1.12), 0.0072)
    r = np.random.default_rng(851)
    for i in range(8):
        a = (i + 0.5) * PI / 4
        x, y, h = math.cos(a) * 0.70, math.sin(a) * 0.70, r.uniform(0.05, 0.145)
        w.add(w.tube((x, y, -1.325 + h / 2), 0.028, h / 2 + 0.01))
        for k in range(4):
            b = r.uniform(0, 6.28)
            z = -1.325 + h * r.uniform(0.2, 0.9)
            w.add(w.limb((x + math.cos(b) * 0.026, y + math.sin(b) * 0.026, -1.325 + h), (x + math.cos(b) * 0.030, y + math.sin(b) * 0.030, z), 0.008, 0.011), 0.006)
    chains = []
    for i in range(3):
        a = i * 2 * PI / 3 + 0.4
        chains.append(forged(chain_of([(math.cos(a) * 0.03, math.sin(a) * 0.03, -0.17), (math.cos(a) * 0.69, math.sin(a) * 0.69, -1.36)], 855 + i, stepsize=0.0066), 856 + i, 0.4))
    top = Stone((-0.08, -0.08, -0.24), (0.08, 0.08, 0.02), 0.005)
    top.add(top.ring((0, 0, -0.145), 0.042, 0.011, euler(90, 0, 30)))
    top.add(top.limb((0, 0, 0), (0, 0, -0.095), 0.010), 0.004)
    return Model('chandelier', [forged(c, 852, 1.2), w.body(TRIM, 0.6), forged(top, 859, 0.2), *chains], (8600, 2100, 440), 0, floor=False, far=0.2)


# ---------------------------------------------------------------- blind windows and little arcades

def window():
    """A small lancet in a wall, closed long ago by dark glass. Its foot is at 1.05 m."""
    a, z0, h = 0.27, 1.92, 0.52
    c = Stone((-0.66, -0.26, 0.88), (0.66, 0.14, 2.96), 0.0086)
    o = lancet(c.x, c.z, a, z0, h)
    c.add(np.maximum(np.maximum(o - 0.20, 1.12 - c.z), np.maximum(-0.075 - c.y, c.y - 0.12)))
    c.add(np.maximum(np.sqrt((o - 0.185) ** 2 + (c.y + 0.085) ** 2) - 0.034, z0 - 0.10 - c.z), 0.010)
    c.add(np.maximum(np.sqrt((o - 0.045) ** 2 + (c.y + 0.072) ** 2) - 0.030, 1.18 - c.z), 0.006)
    for s in (-1, 1):
        c.add(c.ball((s * (a + 0.19), -0.10, z0 - 0.12), (0.060, 0.055, 0.060)), 0.012)
    c.cut(np.maximum(o, np.maximum(1.18 - c.z, c.y - 0.055)), 0.004)
    # The slope inside, and the sill.
    c.add(np.maximum(np.maximum(o - 0.02, 1.10 - c.z), np.maximum((c.z - 1.16) * 0.8 + (c.y + 0.02) * -0.9 * 0.6, c.y - 0.12)), 0.004)
    c.add(c.box((0, -0.075, 1.115), (0.52, 0.155, 0.045), soft=0.012), 0.004)
    c.add(c.box((0, -0.045, 1.050), (0.46, 0.105, 0.032), soft=0.012), 0.006)
    joint(c, np.where((o > 0.02) & (o < 0.20), spokes(c.x, c.z, a, z0, h, 0.24), 9), 0.004, 0.014)
    aged(c, 901, 0.030, 0.55)
    d = Stone((-0.32, -0.03, 1.10), (0.32, 0.10, 2.50), 0.0075)
    e = lancet(d.x, d.z, a + 0.02, z0, h + 0.02)
    d.add(np.maximum(np.maximum(e, 1.12 - d.z), np.abs(d.y - 0.045) - 0.012))
    # Lead between the panes.
    k = 0.115
    lead = np.minimum(np.abs(np.mod(d.x + d.z * 0.62, k) - k / 2), np.abs(np.mod(d.x - d.z * 0.62, k) - k / 2)) * 0.85
    b = Stone((-0.32, -0.03, 1.10), (0.32, 0.10, 2.50), 0.0062)
    lead = np.minimum(np.abs(np.mod(b.x + b.z * 0.62, k) - k / 2), np.abs(np.mod(b.x - b.z * 0.62, k) - k / 2)) * 0.85
    b.add(np.maximum(np.maximum(np.sqrt(lead ** 2 + (b.y - 0.031) ** 2) - 0.0075, lancet(b.x, b.z, a + 0.02, z0, h + 0.02)), 1.12 - b.z))
    return Model('window', [c.body(TRIM, 1.0, behind=0.10), d.body(DARK, 0.15), b.body(IRON, 0.5)], (6200, 1500, 320), 512, floor=False, back=0.0, far=0.4)


def tracery():
    """High up in a wall: two lights under a wheel of four leaves, all blind. 3 m wide, from z = 0 to 3.9."""
    a, z0, h = 1.24, 1.70, 1.62
    c = Stone((-1.62, -0.36, -0.16), (1.62, 0.16, 3.92), 0.0135)
    o = lancet(c.x, c.z, a, z0, h)
    front = lambda d, y: np.maximum(np.maximum(d, y - c.y), c.y - 0.12)
    c.add(front(np.maximum(o - 0.27, 0.10 - c.z), -0.10))
    c.add(np.maximum(np.sqrt((o - 0.245) ** 2 + (c.y + 0.115) ** 2) - 0.045, 1.0 - c.z), 0.012)
    c.add(np.maximum(np.sqrt((o - 0.075) ** 2 + (c.y + 0.10) ** 2) - 0.045, 0.14 - c.z), 0.010)
    c.cut(np.maximum(o, np.maximum(0.14 - c.z, c.y - 0.05)), 0.006)
    # Bars of stone: in two sizes, as a mason thinks.
    x = np.abs(c.x) - 0.62
    light = lancet(x, c.z, 0.545, 1.42, 0.74)
    bar = lambda d, w: np.abs(d) - w
    wheel = np.hypot(c.x, c.z - 2.54)
    ring = bar(wheel - 0.475, 0.038)
    t = np.arctan2(c.z - 2.54, c.x)
    q = np.mod(t + PI / 4, PI / 2) - PI / 4
    px, pz = wheel * np.cos(q), wheel * np.sin(q)
    four = np.hypot(px - 0.215, pz) - 0.192
    petals = np.maximum(bar(four, 0.024), wheel - 0.45)
    plate = np.maximum(np.maximum(o, 0.14 - c.z), np.maximum(np.where(c.z > 1.42, -(light + 0.0), np.abs(c.x) - 0.055), 0.475 - wheel))
    lobes = np.minimum(np.hypot(x, c.z - 1.79) - 0.215, np.hypot(np.abs(x) - 0.250, c.z - 1.52) - 0.235)
    lobes = np.minimum(lobes, np.maximum(np.abs(x) - 0.485, c.z - 1.44))
    leaf = np.maximum(np.maximum(light, -lobes), np.maximum(1.30 - c.z, 0.0 * x))
    c.add(front(plate, 0.0), 0.004)
    c.add(front(np.maximum(leaf, o), 0.018), 0.003)
    c.add(front(np.maximum(np.minimum(ring, petals), o), -0.012), 0.004)
    for s in (-1, 0, 1):
        p = (s * 1.185, -0.045)
        c.add(turned(c, [(0.14, 0.095), (0.17, 0.095), *attic(0.17, 0.050, 0.04, 0.09), (0.28, 0.050), (1.27, 0.049), (1.285, 0.066), (1.30, 0.052), (1.39, 0.095), (1.43, 0.108), (1.47, 0.108)], p), 0.003)
    c.add(np.maximum(np.sqrt(np.minimum(np.abs(light), 9) ** 2 + (c.y + 0.030) ** 2) - 0.030, np.maximum(1.42 - c.z, o)), 0.006)
    c.add(c.box((0, -0.10, 0.075), (1.50, 0.22, 0.060), soft=0.014), 0.004)
    c.add(c.box((0, -0.06, -0.020), (1.42, 0.15, 0.050), soft=0.014), 0.008)
    aged(c, 911, 0.030, 0.5, 0.3)
    d = Stone((-1.30, 0.0, 0.10), (1.30, 0.13, 3.40), 0.016)
    d.add(np.maximum(np.maximum(lancet(d.x, d.z, a + 0.03, z0, h + 0.03), 0.12 - d.z), np.abs(d.y - 0.075) - 0.018))
    return Model('tracery', [c.body(TRIM, 1.0, behind=0.10), d.body(DARK, 0.1)], (9600, 2300, 420), 1024, floor=False, back=0.0, far=0.5)


def dado():
    """Two metres of small blind arches along the foot of a wall, 1.34 m high."""
    c = Stone((-1.02, -0.30, 0), (1.02, 0.14, 1.40), 0.0100)
    c.add(c.box((0, 0.0, 0.10), (1.0, 0.24, 0.105), soft=0.012))
    c.add(c.box((0, 0.0, 0.235), (1.0, 0.205, 0.035), soft=0.016), 0.008)
    c.add(c.box((0, 0.02, 0.70), (1.0, 0.115, 0.50)))
    u = np.mod(c.x, 0.5) - 0.25
    o = lancet(u, c.z, 0.185, 0.80, 0.245)
    c.cut(np.maximum(np.maximum(o, 0.30 - c.z), c.y + 0.015), 0.006)
    lobes = np.minimum(np.hypot(u, c.z - 0.905) - 0.085, np.hypot(np.abs(u) - 0.082, c.z - 0.80) - 0.092)
    lobes = np.minimum(lobes, np.maximum(np.abs(u) - 0.165, c.z - 0.78))
    c.add(np.maximum(np.maximum(o, -lobes), np.maximum(np.maximum(0.74 - c.z, -0.055 - c.y), c.y)), 0.003)
    c.add(np.maximum(np.sqrt((o - 0.030) ** 2 + (c.y + 0.095) ** 2) - 0.026, 0.80 - c.z), 0.006)
    for i in range(5):
        c.add(turned(c, [(0.27, 0.070), (0.30, 0.070), *attic(0.30, 0.036, 0.03, 0.07), (0.38, 0.036), (0.68, 0.035), (0.69, 0.050), (0.70, 0.038), (0.755, 0.068), (0.79, 0.078), (0.82, 0.078)], (-1.0 + i * 0.5, -0.115)), 0.003)
    c.add(c.box((0, 0.0, 1.265), (1.0, 0.215, 0.048), soft=0.014), 0.004)
    c.add(c.box((0, 0.0, 1.185), (1.0, 0.165, 0.040), soft=0.016), 0.010)
    joint(c, np.where(c.z > 1.13, c.x - 0.31, np.where(c.z < 0.27, c.x + 0.24, 9)), 0.004, 0.03)
    c.keep(np.abs(c.x) - 1.0)
    aged(c, 921, 0.032, 0.6)
    return Model('dado', [c.body(TRIM, 1.0, behind=0.10)], (6600, 1500, 300), 512, back=0.0, far=0.4)


ALL = {'brazier': brazier, 'tripod': tripod, 'sconce': sconce, 'rubble': rubble, 'heap': heap, 'debris': debris, 'block': block, 'stump': stump, 'drums': drums,
       'window': window, 'tracery': tracery, 'dado': dado, 'swag': swag, 'links': links, 'chandelier': chandelier}
