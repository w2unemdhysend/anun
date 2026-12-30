"""The vault: floor, columns, tombs, braziers, the great fire."""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

import kit
from sculpt import Clay, euler, f32, lattice

PI = math.pi


def wrap(x, y, period, size, seed, octaves=4, gain=0.5):
    """Noise that repeats after `period`."""
    out, amp = 0, 1
    for o in range(octaves):
        n = max(2, int(round(period / size)) * 2 ** o)
        g = np.random.default_rng(seed * 17 + o).uniform(-1, 1, (n, n)).astype(f32)
        u, v = x / period * n, y / period * n
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        s, t = u - i, v - j
        s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t)
        a = g[i % n, j % n] * (1 - s) + g[(i + 1) % n, j % n] * s
        b = g[i % n, (j + 1) % n] * (1 - s) + g[(i + 1) % n, (j + 1) % n] * s
        out = out + amp * (a * (1 - t) + b * t)
        amp *= gain
    return out


def slabs(n=1100, period=8.0, seed=7):
    """Old flagstones. Gives height, tone of every stone and how deep in a joint a place is. Repeats in both directions."""
    rnd = np.random.default_rng(seed)
    a = np.linspace(0, period, n, endpoint=False, dtype=f32)
    x, y = np.meshgrid(a, a, indexing='ij')
    # Nothing in the vault is quite straight.
    wx, wy = x + 0.035 * wrap(x, y, period, 1.6, 3), y + 0.035 * wrap(x, y, period, 1.6, 4)
    rows = np.array([1.02, 1.26, 0.92, 1.18, 1.06, 1.34, 1.22])
    rows = np.concatenate([[0], np.cumsum(rows / rows.sum() * period)])
    v = np.mod(wy, period)
    r = np.clip(np.searchsorted(rows, v, side='right') - 1, 0, 6)
    gap = np.minimum(v - rows[r], rows[r + 1] - v)
    tone, tilt, level = np.zeros_like(x), np.zeros_like(x), np.zeros_like(x)
    side = np.full_like(x, 9)
    ident = np.zeros(x.shape, int)
    for k in range(7):
        parts = rnd.uniform(0.72, 1.75, 6)
        parts = parts / parts.sum() * period
        cuts = np.concatenate([[0], np.cumsum(parts)])
        shift = rnd.uniform(0, period)
        u = np.mod(wx + shift, period)
        c = np.clip(np.searchsorted(cuts, u, side='right') - 1, 0, 5)
        m = r == k
        d = np.minimum(u - cuts[c], cuts[c + 1] - u)
        side[m] = d[m]
        t, lv = rnd.uniform(0, 1, 6), rnd.uniform(-0.028, 0.016, 6)
        tx, ty = rnd.normal(0, 0.014, 6), rnd.normal(0, 0.014, 6)
        mid = (cuts[:-1] + cuts[1:]) / 2
        tone[m], level[m] = t[c][m], lv[c][m]
        tilt[m] = ((u - mid[c]) * tx[c] + (v - (rows[k] + rows[k + 1]) / 2) * ty[c])[m]
        ident[m] = (k * 6 + c)[m]
    edge = np.minimum(gap, side) + 0.020 * wrap(x, y, period, 0.22, 9, 3)
    # Broken corners and edges.
    edge = edge - 0.05 * np.clip(wrap(x, y, period, 0.5, 12, 3) - 0.35, 0, 1)
    joint = np.clip(1 - edge / 0.030, 0, 1)
    round_ = np.clip(edge / 0.085, 0, 1)
    h = level + tilt + 0.028 * (np.sqrt(np.clip(round_, 0, 1)) - 1) - 0.055 * joint
    # Some stones are cracked right across.
    ang = np.random.default_rng(5).uniform(0, PI, 42)
    crack = np.abs(np.sin(x * np.cos(ang)[ident] * PI / period * 8 + y * np.sin(ang)[ident] * 0 + 1.4 * wrap(x, y, period, 0.9, 21, 4))) / 3
    has = np.random.default_rng(8).uniform(0, 1, 42)[ident] > 0.62
    split = np.where(has, np.clip(1 - crack / 0.011, 0, 1), 0) * (1 - joint)
    h = h - 0.030 * split
    h = h + 0.0060 * wrap(x, y, period, 0.55, 14, 6, 0.60) + 0.0035 * wrap(x, y, period, 0.06, 15, 3, 0.6)
    return x, y, h, tone, np.maximum(joint, split)


def slate(name='slate', wet=0.42):
    n = kit.Nodes(name)
    tone = n.add('ShaderNodeAttribute', attribute_name='tone').outputs['Fac']
    joint = n.add('ShaderNodeAttribute', attribute_name='joint').outputs['Fac']
    damp = n.add('ShaderNodeAttribute', attribute_name='damp').outputs['Fac']
    c = n.ramp(tone, (0.0, (0.034, 0.039, 0.046)), (0.5, (0.056, 0.062, 0.070)), (1.0, (0.094, 0.098, 0.102)))
    fleck = n.add('ShaderNodeAttribute', attribute_name='fleck').outputs['Fac']
    c = n.mix(n.ramp(fleck, (0.42, 0.0), (0.72, 0.75)), c, (0.030, 0.032, 0.034))
    c = n.mix(n.ramp(fleck, (0.16, 0.45), (0.38, 0.0)), c, (0.125, 0.120, 0.108))
    c = n.mix(joint, c, (0.0085, 0.008, 0.0075))
    c = n.mix(n.math('MULTIPLY', damp, 0.6), c, (0.012, 0.014, 0.017))
    r = n.ramp(damp, (0.45, 0.74), (0.90, 0.74 - wet))
    return n.set(color=c, rough=r, spec=0.38)


def floor(period=8.0, around=((0, 0),), n=1100, mat=None):
    x, y, h, tone, joint = slabs(n, period)
    # One more row on both sides closes the seam between two tiles.
    m = n + 1
    ext = lambda a: np.pad(a, ((0, 1), (0, 1)), mode='wrap')
    X, Y = np.meshgrid(np.linspace(0, period, m), np.linspace(0, period, m), indexing='ij')
    co = np.stack([X, Y, ext(h)], -1).reshape(-1, 3).astype(f32)
    i = np.arange(m * m, dtype=np.int32).reshape(m, m)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('floor')
    me.vertices.add(len(co))
    me.vertices.foreach_set('co', co.ravel())
    me.loops.add(q.size)
    me.loops.foreach_set('vertex_index', q.ravel())
    me.polygons.add(len(q))
    me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32))
    damp = np.clip(0.5 + 0.75 * wrap(x, y, period, 2.4, 31, 4) - h * 6, 0, 1)
    fleck = np.clip(0.5 + 0.55 * wrap(x, y, period, 0.7, 33, 5, 0.62), 0, 1)
    for name, v in (('tone', tone), ('joint', joint), ('damp', damp), ('fleck', fleck)):
        at = me.attributes.new(name, 'FLOAT', 'POINT')
        at.data.foreach_set('value', ext(v).astype(f32).ravel())
    me.update(calc_edges=True)
    me.shade_smooth()
    me.materials.append(mat or slate())
    for a, b in around:
        ob = bpy.data.objects.new('floor', me)
        ob.location = (a, b, 0)
        bpy.context.scene.collection.objects.link(ob)
    return me


def stone(name='stone', tone=0.060, moss=0.0, warm=0.0):
    n = kit.Nodes(name)
    c = n.mix(n.ramp(n.noise(1.7, 8, 0.66), (0.32, 0.0), (0.66, 1.0)), (tone * 0.45, tone * 0.49, tone * 0.54), (tone * (1.35 + warm), tone * 1.36, tone * (1.38 - warm)))
    c = n.mix(n.ramp(n.dirt(0.35, 6), (0.25, 1.0), (0.8, 0.0)), c, (0.007, 0.007, 0.007))
    c = n.mix(n.math('MULTIPLY', n.edges(0.03, 4), n.ramp(n.noise(6, 5), (0.35, 0.2), (0.6, 1.0))), c, (tone * 2.7, tone * 2.6, tone * 2.45))
    return n.set(color=c, rough=n.ramp(n.noise(3, 4), (0.3, 0.55), (0.7, 0.8)), normal=n.bump(n.math('ADD', n.noise(7, 8, 0.65), n.math('MULTIPLY', n.cells(5), 0.3)), 0.4, 0.05))


def column(mat, high=6.0, broken=None, seed=1, r=0.62):
    """A bundle of eight shafts on a stepped base. `broken` is where it has snapped off."""
    c = Clay((-1.25, -1.25, -0.05), (1.25, 1.25, (broken or high) + 0.25), 0.034)
    x, y = c.x, c.y
    oct_ = np.maximum(np.maximum(np.abs(x), np.abs(y)), (np.abs(x) + np.abs(y)) * 0.7071)
    c.add(np.maximum(oct_ - 1.10, c.z - 0.26))
    c.add(np.maximum(oct_ - 0.96, c.z - 0.50), 0.02)
    q = np.sqrt(x * x + y * y)
    c.add(np.maximum(q - r * 0.86, c.z - high))
    for i in range(8):
        a = i * PI / 4 + PI / 8
        c.add(np.maximum(np.sqrt((x - math.cos(a) * r * 0.86) ** 2 + (y - math.sin(a) * r * 0.86) ** 2) - r * 0.235, c.z - high), 0.02)
    for z, w, s in ((0.60, r * 1.28, 0.085), (0.78, r * 1.20, 0.055), (2.75, r * 1.18, 0.07)):
        c.add(np.sqrt((q - w * 0.93) ** 2 + (c.z - z) ** 2) - s, 0.03)
        c.add(np.maximum(q - w * 0.93, np.abs(c.z - z) - s), 0.02)
    if broken:
        c.keep(c.z - broken - 0.34 * lattice(x * 1.7 + 4, y * 1.7 + seed, c.z * 0 + seed, seed) - 0.22 * x)
    c.rough(0.020, 0.42, seed, 4)
    # Chips along the edges.
    n = lattice(x * 3.1, y * 3.1, c.z * 3.1, seed + 9)
    c.cut(np.where(n > 0.52, c.d + 0.05, -9) * 0 + (0.52 - n) * 0.3 - 0.0, 0.03) if False else None
    return c.mesh('column', mat)


def tomb(mat, seed=2, open_=0.0):
    c = Clay((-0.95, -1.55, -0.03), (1.15, 1.55, 1.25), 0.026)
    c.add(c.box((0, 0, 0.12), (0.80, 1.40, 0.14), soft=0.03))
    c.add(c.box((0, 0, 0.45), (0.64, 1.22, 0.36), soft=0.02))
    for s in (-1, 1):
        for i in range(4):
            y = -0.84 + i * 0.56
            # Pointed niches along the sides.
            z = c.z - 0.46
            d = np.maximum(np.sqrt((np.abs(c.y - y) + 0.10) ** 2 + np.clip(z, 0, 9) ** 2) - 0.30, -(z + 0.22))
            c.cut(np.maximum(d, np.abs(c.x - s * 0.64) - 0.07), 0.01)
    if open_:
        c.cut(c.box((0, 0, 0.62), (0.46, 1.04, 0.42), soft=0.02))
    turn, at = euler(0, 0, 0), (0, 0, 0.88)
    if open_:
        turn, at = euler(4, 24, 9), (0.42, 0.10, 0.74)
    c.add(c.box(at, (0.72, 1.32, 0.085), turn, 0.03))
    x, y, z = c.local(at, turn)
    c.add(np.maximum(np.abs(x) * 0.60 + (z - 0.08) * 0.9 - 0.24, np.maximum(np.abs(y) - 1.15, -(z - 0.05))), 0.03)
    c.rough(0.018, 0.30, seed, 4)
    return c.mesh('tomb', mat)


def rubble(mat, seed=1, n=9, size=0.30):
    rnd = np.random.default_rng(seed)
    c = Clay((-1.2, -1.2, -0.05), (1.2, 1.2, 0.72), 0.022)
    for i in range(n):
        s = size * rnd.uniform(0.35, 1.15)
        a, q = rnd.uniform(0, 2 * PI), rnd.uniform(0, 0.85) ** 0.8
        c.add(c.box((math.cos(a) * q, math.sin(a) * q, s * 0.55), (s, s * rnd.uniform(0.5, 0.95), s * rnd.uniform(0.4, 0.8)), euler(*rnd.uniform(-34, 34, 2), rnd.uniform(0, 180)), 0.03))
    c.rough(0.026, 0.24, seed + 3, 3)
    return c.mesh('rubble', mat)


def brazier(iron, coal):
    """An iron bowl on three legs."""
    c = Clay((-0.62, -0.62, -0.02), (0.62, 0.62, 1.12), 0.0125)
    q = np.sqrt(c.x ** 2 + c.y ** 2)
    bowl = np.sqrt(q * q + (c.z - 1.12) ** 2 * 1.35) - 0.50
    c.add(np.maximum(np.maximum(bowl, -(bowl + 0.05)), c.z - 0.98))
    c.add(np.sqrt((q - 0.485) ** 2 + (c.z - 0.98) ** 2) - 0.036)
    for i in range(3):
        a = i * 2 * PI / 3 + PI / 6
        x, y = math.cos(a), math.sin(a)
        c.add(c.string([(x * 0.40, y * 0.40, 0.84), (x * 0.30, y * 0.30, 0.45), (x * 0.36, y * 0.36, 0.16), (x * 0.50, y * 0.50, 0.03)], [0.036, 0.030, 0.030, 0.045]), 0.03)
        c.add(c.string([(x * 0.47, y * 0.47, 0.98), (x * 0.545, y * 0.545, 1.08)], [0.030, 0.008]), 0.02)
    c.add(c.ring((0, 0, 0.40), 0.29, 0.020))
    bowl_ = c.mesh('brazier', iron)
    c = Clay((-0.46, -0.46, 0.80), (0.46, 0.46, 1.10), 0.016)
    rnd = np.random.default_rng(4)
    for i in range(26):
        a, q = rnd.uniform(0, 2 * PI), 0.36 * math.sqrt(rnd.uniform(0, 1))
        c.add(c.ball((math.cos(a) * q, math.sin(a) * q, 0.90 + 0.05 * rnd.uniform()), rnd.uniform(0.06, 0.10)))
    c.rough(0.016, 0.07, 3)
    return [bowl_, c.mesh('coals', coal)]


def pyre(rock, log, hot):
    """The great fire: a ring of stones, and logs that lean against each other."""
    out = []
    rnd = np.random.default_rng(6)
    c = Clay((-1.40, -1.40, -0.05), (1.40, 1.40, 0.50), 0.020)
    for i in range(13):
        a = i * 2 * PI / 13 + rnd.uniform(-0.06, 0.06)
        s = rnd.uniform(0.16, 0.235)
        c.add(c.box((math.cos(a) * 1.10, math.sin(a) * 1.10, s * 0.62), (s * 0.95, s * 1.16, s * 0.86), euler(rnd.uniform(-12, 12), rnd.uniform(-12, 12), math.degrees(a) + rnd.uniform(-14, 14)), 0.07))
    c.rough(0.026, 0.22, 5, 3)
    out.append(c.mesh('ring', rock))
    c = Clay((-0.98, -0.98, -0.02), (0.98, 0.98, 1.10), 0.0165)
    for i in range(9):
        a = i * 2 * PI / 9 + rnd.uniform(-0.15, 0.15)
        x, y = math.cos(a), math.sin(a)
        r = rnd.uniform(0.066, 0.092)
        c.add(c.limb((x * 0.80, y * 0.80, 0.06), (x * -0.06, y * -0.06, 0.66 + rnd.uniform(0, 0.24)), r, r * 0.72))
    for i in range(4):
        a = i * 1.7
        x, y = math.cos(a), math.sin(a)
        c.add(c.limb((x * 0.75, y * 0.75, 0.09), (-x * 0.62, -y * 0.45, 0.13), 0.085, 0.075))
    c.rough(0.022, 0.10, 11, 3)
    out.append(c.mesh('logs', log))
    c = Clay((-0.86, -0.86, -0.02), (0.86, 0.86, 0.46), 0.022)
    q = np.sqrt(c.x ** 2 + c.y ** 2)
    c.add(c.ball((0, 0, 0.02), (0.74, 0.74, 0.30)))
    c.rough(0.07, 0.12, 13, 3)
    out.append(c.mesh('bed', hot))
    return out


def char(name='char'):
    """Wood that burns: black scales, and red in the cracks between them."""
    n = kit.Nodes(name)
    v = n.cells(11, 'DISTANCE_TO_EDGE')
    k = n.ramp(v, (0.0, 1.0), (0.10, 0.0))
    heat = n.math('MULTIPLY', k, n.ramp(n.noise(3, 3), (0.40, 0.0), (0.62, 1.0)))
    return n.set(color=(0.012, 0.010, 0.009, 1), rough=0.85, glow=(1.0, 0.17, 0.012, 1), power=n.math('MULTIPLY', heat, 6.0), normal=n.bump(v, 0.7, 0.03))


def fire(at, r=0.72, high=2.5, power=26.0, seed=0.0, name='blaze', wild=1.0):
    """Burning gas: a volume that glows. Tongues come from noise that is stretched upwards."""
    n = kit.Nodes(name)
    n.t.nodes.remove(n.bsdf)
    p = n.add('ShaderNodeSeparateXYZ', {'Vector': n.coords()})
    x, y, z = p.outputs
    h = n.math('DIVIDE', z, high)
    # Everything shakes more the higher it is.
    m = n.add('ShaderNodeMapping', {'Vector': n.coords(), 'Location': (seed, seed * 1.7, seed * 0.6), 'Scale': (1.5 / r, 1.5 / r, 1.75 / high * 1.2)})
    w = n.add('ShaderNodeTexNoise', {'Vector': m.outputs[0], 'Scale': 1.25, 'Detail': 5.0, 'Roughness': 0.56, 'Distortion': 0.45})
    s = n.add('ShaderNodeSeparateColor', {'Color': w.outputs['Color']})
    push = lambda c, a: n.math('MULTIPLY', n.math('SUBTRACT', s.outputs[c], 0.5), n.math('MULTIPLY', n.math('ADD', h, 0.16 * wild), a * r * wild))
    q = n.math('SQRT', n.math('ADD', n.math('POWER', n.math('ADD', x, push(0, 4.6)), 2.0), n.math('POWER', n.math('ADD', y, push(1, 4.6)), 2.0)))
    width = n.ramp(h, (0.0, 0.62), (0.13, 0.92), (0.45, 0.60), (0.80, 0.24), (1.0, 0.0))
    edge = n.math('SUBTRACT', n.math('MULTIPLY', width, r), q)
    d = n.add('ShaderNodeMapRange', {'Value': edge, 'From Min': 0.0, 'From Max': 0.30 * r}).outputs[0]
    lick = n.ramp(n.noise(2.1, 4, 0.6, vector=m.outputs[0]), (0.36 + 0.05 * (wild - 1), max(0.0, 0.12 - 0.2 * (wild - 1))), (0.60, 1.0))
    d = n.math('MULTIPLY', n.math('POWER', d, 1.5), lick)
    heat = n.math('SUBTRACT', n.math('MULTIPLY', d, 1.25), n.math('MULTIPLY', h, 0.52))
    c = n.ramp(heat, (0.0, (0.75, 0.045, 0.002)), (0.30, (1.0, 0.17, 0.010)), (0.75, (1.0, 0.42, 0.07)), (1.0, (1.0, 0.62, 0.20)))
    e = n.add('ShaderNodeEmission', {'Color': c, 'Strength': n.math('MULTIPLY', d, power / r)})
    n.t.links.new(e.outputs[0], n.out.inputs['Volume'])
    ob = kit.put(kit.box(-r * 1.55, r * 1.55, -r * 1.55, r * 1.55, 0, high), name, n.mat)
    ob.location = at
    ob.visible_shadow = False
    return ob


def wall(mat, wide=26.0, high=7.5):
    """Pointed arches side by side, with darkness in them."""
    c = Clay((-3.3, -0.9, -0.05), (3.3, 0.9, high), 0.055)
    c.add(c.box((0, 0.25, high / 2), (3.4, 0.55, high)))
    x = np.abs(c.x)
    for w, y in ((1.78, -0.36), (1.52, -0.06)):
        z = c.z - 2.5
        d = np.maximum(np.where(z > 0, np.sqrt((x + w * 0.62) ** 2 + z * z) - w * 1.62, x - w), -9)
        c.cut(np.maximum(d, -(c.y - y) * 0 + (c.y - y - 0.30)), 0.02)
    z = c.z - 2.5
    c.cut(np.where(z > 0, np.sqrt((x + 0.80) ** 2 + z * z) - 2.10, x - 1.30))
    for s in (-1, 1):
        for a in (0.0, 0.34):
            c.add(np.maximum(np.sqrt((c.x - s * (2.55 + a)) ** 2 + (c.y + 0.42) ** 2) - 0.19, c.z - high), 0.03)
        c.add(np.maximum(np.abs(c.x - s * 2.72) - 0.56, np.maximum(np.abs(c.y + 0.32) - 0.44, c.z - 0.75)), 0.03)
    # Courses of stone.
    c.d = c.d + 0.020 * np.clip(1 - np.abs(((c.z / 0.62) % 1) - 0.5) * 0.62 / 0.03, 0, 1) * 0 + 0.016 * (np.abs(((c.z / 0.62) % 1) - 0.5) > 0.47)
    c.rough(0.030, 0.55, 3, 4)
    return c.mesh('wall', mat)
