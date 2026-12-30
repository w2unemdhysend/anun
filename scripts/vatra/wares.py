"""What heroes set down and what they find: a guard, a snare, an anvil, a chest, a shrine, a crate and a jar. Fronts look to -y."""
import math

import numpy as np
from mathutils import Matrix

from more import lathe
from sculpt import Clay, euler

PI = math.pi
#: How high over the ground the head of the guard sits. Its joint turns around the middle of the tripod, on the ground.
PIVOT = 0.62


def guard(m):
    """Clockwork that keeps watch. Two bells for mouths, three legs, and a crown wheel to turn on."""
    c = Clay((-0.42, -0.42, -0.01), (0.42, 0.42, 0.66), 0.0084)
    for i in range(3):
        a = PI / 2 + i * 2 * PI / 3
        x, y = math.cos(a), math.sin(a)
        c.add(c.string([(x * 0.070, y * 0.070, 0.430), (x * 0.205, y * 0.205, 0.405), (x * 0.265, y * 0.265, 0.210), (x * 0.345, y * 0.345, 0.030)], [0.030, 0.026, 0.021, 0.0165]))
        c.add(c.ball((x * 0.205, y * 0.205, 0.405), 0.037), 0.006)
        c.add(c.ball((x * 0.350, y * 0.350, 0.018), (0.050, 0.050, 0.026)), 0.010)
    c.add(c.limb((0, 0, 0.36), (0, 0, 0.60), 0.046, 0.034))
    c.keep(-c.z)
    legs = c.mesh('legs', m['oldgold'])
    c = Clay((-0.18, -0.18, 0.28), (0.18, 0.18, 0.64), 0.0078)
    c.add(c.round([0.30, 0.34, 0.42, 0.50, 0.53], [0.030, 0.086, 0.104, 0.080, 0.050]))
    c.keep(np.maximum(c.z - 0.53, 0.30 - c.z))
    c.add(c.gear((0, 0, 0.575), 0.112, 0.016, 18, 0.018, None, 0.040))
    pot = c.mesh('pot', m['gunmetal'])
    # A weight on a chain keeps it going.
    c = Clay((-0.08, -0.08, 0.04), (0.08, 0.08, 0.32), 0.0068)
    c.add(c.limb((0, 0, 0.30), (0, 0, 0.18), 0.0085))
    c.add(c.round([0.065, 0.085, 0.160, 0.185], [0.014, 0.042, 0.036, 0.012]))
    c.keep(np.maximum(c.z - 0.31, 0.065 - c.z))
    weight = c.mesh('weight', m['gold'])

    c = Clay((-0.26, -0.40, -0.06), (0.26, 0.24, 0.36), 0.0078)
    c.add(c.ball((0, 0.030, 0.110), (0.112, 0.128, 0.106)))
    c.add(c.limb((0, 0.0, -0.05), (0, 0.0, 0.05), 0.048))
    for s in (-1, 1):
        # Bells, not barrels.
        x, y, z = c.local((s * 0.105, 0, 0.100), euler(90, 0, 0))
        q = np.sqrt(x * x + y * y)
        want = np.interp(z, [-0.10, 0.10, 0.22, 0.300, 0.345], [0.058, 0.048, 0.052, 0.068, 0.094]).astype(np.float32)
        c.add(np.maximum(np.maximum(q - want, z - 0.345), -0.10 - z), 0.008)
        for zz, r in ((0.02, 0.060), (0.200, 0.060), (0.338, 0.096)):
            c.add(np.sqrt((q - r + 0.006) ** 2 + (z - zz) ** 2) - 0.0095, 0.002)
        c.cut(np.maximum(q - want + 0.016, 0.16 - z), 0.002)
    head = c.mesh('bells', m['gold'], fine=1.2)
    c = Clay((-0.20, -0.30, 0.02), (0.20, -0.06, 0.18), 0.0068)
    for s in (-1, 1):
        c.add(c.ball((s * 0.105, -0.170, 0.100), (0.036, 0.030, 0.036)))
    c.add(c.ball((0, -0.088, 0.150), (0.026, 0.026, 0.026)))
    glow = c.mesh('fire', m['chamber'], fine=0.8)
    c = Clay((-0.24, -0.16, -0.06), (0.24, 0.28, 0.36), 0.0074)
    c.add(c.ring((0, -0.094, 0.150), 0.031, 0.0105, euler(68, 0, 0)))
    for s in (-1, 1):
        c.add(c.gear((s * 0.170, 0.050, 0.100), 0.062, 0.011, 13, 0.015, euler(0, 90, 0), 0.016))
    # The key that somebody turns, and a small vane.
    c.add(c.limb((0, 0.14, 0.120), (0, 0.215, 0.120), 0.0115))
    for s in (-1, 1):
        c.add(c.ring((s * 0.030, 0.222, 0.120), 0.024, 0.0085, euler(90, 0, 0)), 0.002)
    c.add(c.limb((0, 0.03, 0.20), (0, 0.03, 0.31), 0.0085, 0.0065))
    c.add(c.leaf([(0.0, 0.235), (0.085, 0.262), (0.150, 0.300)], [0.010, 0.026, 0.002], 0.008, 'x'), 0.002)
    top = [head, glow, c.mesh('works', m['gunmetal'])]
    for me in top:
        me.transform(Matrix.Translation((0, 0, PIVOT)))
    return {'root': [legs, pot, weight], 'head': top}


def snare(m):
    """Lies flat and waits. The teeth stand up a little."""
    c = Clay((-0.40, -0.40, -0.005), (0.40, 0.40, 0.14), 0.0078)
    q, a = np.sqrt(c.x ** 2 + c.y ** 2), np.arctan2(c.y, c.x)
    c.add(np.maximum(np.abs(q - 0.285) - 0.030, np.abs(c.z - 0.020) - 0.018))
    for i in range(16):
        b = 2 * PI * i / 16
        x, y = math.cos(b), math.sin(b)
        r = 0.338 if i % 2 else 0.325
        c.add(c.string([(x * 0.300, y * 0.300, 0.026), (x * r, y * r, 0.060), (x * 0.300, y * 0.300, 0.112 if i % 2 else 0.092)], [0.026, 0.018, 0.0025]), 0.004)
    # Two flat springs from side to side.
    for y in (-0.062, 0.062):
        c.add(np.maximum(np.maximum(np.abs(c.y - y - 0.20 * y * np.cos(c.x * 11)) - 0.0165, np.abs(c.x) - 0.272), np.abs(c.z - 0.016) - 0.010), 0.004)
    c.keep(-c.z)
    jaws = c.mesh('jaws', m['oldgold'])
    c = Clay((-0.16, -0.16, -0.005), (0.16, 0.16, 0.10), 0.0068)
    c.add(c.gear((0, 0, 0.020), 0.118, 0.018, 15, 0.016, None, 0.050))
    c.add(c.ring((0, 0, 0.040), 0.062, 0.0125))
    c.keep(-c.z)
    wheel = c.mesh('wheel', m['gunmetal'])
    c = Clay((-0.08, -0.08, 0.0), (0.08, 0.08, 0.09), 0.0062)
    c.add(c.ball((0, 0, 0.034), (0.052, 0.052, 0.034)))
    return {'root': [jaws, wheel, c.mesh('core', m['chamber'])]}


def anvil(m):
    c = Clay((-0.42, -0.20, 0.20), (0.40, 0.20, 0.53), 0.0082)
    c.add(c.box((0.060, 0, 0.445), (0.225, 0.088, 0.050), soft=0.012))
    # Its horn, and the waist below.
    c.add(c.limb((-0.150, 0, 0.452), (-0.370, 0, 0.476), 0.066, 0.010), 0.014)
    c.add(c.box((0.020, 0, 0.350), (0.100, 0.060, 0.070), soft=0.02), 0.035)
    c.add(c.box((0.020, 0, 0.258), (0.180, 0.118, 0.030), soft=0.012), 0.022)
    c.cut(c.box((0.215, 0.030, 0.50), (0.017, 0.017, 0.05)), 0.002)
    for x, y, z, r in ((0.10, -0.095, 0.490, 0.020), (-0.05, 0.095, 0.488, 0.017), (0.285, -0.080, 0.47, 0.020)):
        c.cut(c.ball((x, y, z), r), 0.006)
    c.rough(0.0035, 0.06, 5)
    iron = c.mesh('anvil', m['black'])
    c = Clay((-0.26, -0.24, -0.01), (0.28, 0.24, 0.26), 0.0092)
    a = np.arctan2(c.y, c.x - 0.02)
    c.add(np.maximum(np.sqrt((c.x - 0.02) ** 2 + c.y ** 2) - 0.185 - 0.010 * np.sin(5 * a) - 0.006 * np.sin(13 * a) - 0.10 * np.clip(0.09 - c.z, 0, 1), np.maximum(c.z - 0.232, -c.z)))
    c.rough(0.006, 0.05, 7)
    log = c.mesh('log', m['wood'])
    c = Clay((-0.26, -0.24, 0.10), (0.28, 0.24, 0.22), 0.0082)
    q = np.sqrt((c.x - 0.02) ** 2 + c.y ** 2)
    c.add(np.maximum(np.abs(q - 0.190 - 0.010 * np.sin(5 * np.arctan2(c.y, c.x - 0.02))) - 0.013, np.abs(c.z - 0.165) - 0.022))
    return {'root': [log, iron, c.mesh('hoop', m['rust'])]}


def chest(m):
    """Heavy, bound with iron, and it has been waiting."""
    def body(c):
        x, y = np.abs(c.x), np.abs(c.y)
        low = np.maximum(np.maximum(x - 0.515 - 0.05 * (c.z - 0.40), y - 0.305 - 0.05 * (c.z - 0.40)), np.maximum(c.z - 0.415, 0.035 - c.z))
        lid = np.maximum(np.maximum(np.sqrt(c.y ** 2 + ((c.z - 0.430) * 1.12) ** 2) - 0.312, 0.430 - c.z), x - 0.522)
        return low, lid
    c = Clay((-0.60, -0.40, -0.01), (0.60, 0.40, 0.76), 0.0108)
    low, lid = body(c)
    whole = np.minimum(low, lid)
    c.add(whole)
    # Boards.
    c.cut(np.maximum(np.minimum(np.abs(np.mod(c.z / 0.128, 1) - 0.5) * 0.128 - 0.0045 + 9 * (c.z > 0.42), np.abs(np.mod(np.arctan2(c.z - 0.43, c.y) / 0.45, 1) - 0.5) * 0.135 - 0.0045 + 9 * (c.z < 0.44)), -(whole + 0.012)), 0.003)
    c.rough(0.004, 0.09, 9)
    wood = c.mesh('boards', m['wood'])
    c = Clay((-0.60, -0.42, -0.01), (0.60, 0.42, 0.78), 0.0098)
    low, lid = body(c)
    whole = np.minimum(low, lid)
    band = np.minimum(np.abs(np.abs(c.x) - 0.300) - 0.036, 0.462 - np.abs(c.x))
    rim = np.minimum(np.abs(c.z - 0.392) - 0.026, np.minimum(np.abs(c.z - 0.452) - 0.022, np.abs(c.z - 0.065) - 0.030))
    c.add(np.maximum(np.abs(whole - 0.004) - 0.013, np.minimum(band, rim)))
    for x in (-0.300, 0.300, -0.495, 0.495):
        for z in (0.130, 0.240, 0.345):
            c.add(c.ball((x, -0.318 - 0.05 * (z - 0.40) * 0 + 0.012, z), 0.0190), 0.003)
    for sx in (-1, 1):
        c.add(c.ring((sx * 0.560, 0, 0.270), 0.072, 0.0150, euler(0, sx * 74, 0)), 0.003)
        for y in (-0.23, 0.23):
            c.add(c.ball((sx * 0.440, y, 0.030), (0.060, 0.060, 0.034)), 0.006)
    c.keep(-c.z)
    iron = c.mesh('iron', m['black'])
    c = Clay((-0.12, -0.40, 0.26), (0.12, -0.27, 0.55), 0.0074)
    c.add(c.box((0, -0.326, 0.400), (0.066, 0.017, 0.092), soft=0.012))
    c.add(c.ring((0, -0.345, 0.400), 0.030, 0.0085, euler(90, 0, 0)), 0.002)
    c.cut(c.limb((0, -0.36, 0.408), (0, -0.36, 0.380), 0.0125, 0.0065), 0.002)
    return {'root': [wood, iron, c.mesh('lock', m['oldgold'])]}


def shrine(m):
    """A black stone that wants something, and a bowl for it."""
    c = Clay((-0.46, -0.72, -0.01), (0.46, 0.44, 2.16), 0.0128)
    x, y = np.abs(c.x + 0.012 * np.sin(c.z * 2.4)), np.abs(c.y - 0.06)
    w = np.interp(c.z, [0.20, 1.72, 2.10], [0.225, 0.150, 0.004]).astype(np.float32)
    stone = np.maximum(np.maximum(np.maximum(x - w, y - w * 0.86), (x + y) * 0.7071 - w * 1.10), 0.15 - c.z)
    c.add(stone)
    c.add(np.maximum(np.maximum(np.abs(c.x) - 0.350 + 0.18 * c.z, np.abs(c.y - 0.05) - 0.330 + 0.18 * c.z), c.z - 0.115), 0.006)
    c.add(np.maximum(np.maximum(np.abs(c.x) - 0.285, np.abs(c.y - 0.06) - 0.265), np.maximum(c.z - 0.225, 0.10 - c.z)), 0.006)
    # Cut deep into three of its sides: marks of nobody's.
    def marks(c, w0):
        q = np.full(c.x.shape, 9.0, np.float32)
        for z, r, gap in ((1.42, 0.062, 0.9), (1.16, 0.050, -2.2), (0.93, 0.066, 2.4)):
            d = np.sqrt(c.x ** 2 + (c.z - z) ** 2)
            a = np.abs(np.mod(np.arctan2(c.x, c.z - z) - gap + PI, 2 * PI) - PI)
            q = np.minimum(q, np.maximum(np.abs(d - r) - 0.0085 - w0, (0.55 - a) * r))
            q = np.minimum(q, np.sqrt((c.x - 0.4 * r * math.sin(gap)) ** 2 + (c.z - z - 0.4 * r * math.cos(gap)) ** 2) - 0.0125 - w0)
        for z in (1.29, 1.045):
            q = np.minimum(q, np.maximum(np.abs(np.abs(c.x) - 0.018) - 0.0065 - w0, np.abs(c.z - z) - 0.022))
        return q
    c.cut(np.maximum(np.maximum(marks(c, 0.002), -(stone + 0.026)), c.y - 0.03), 0.003)
    for px, py, pz, r in ((0.20, -0.10, 0.62, 0.055), (-0.17, 0.20, 1.30, 0.060), (0.13, 0.02, 1.72, 0.040), (-0.30, -0.24, 0.10, 0.060), (0.34, 0.30, 0.09, 0.070)):
        c.cut(c.ball((px, py, pz), r), 0.010)
    c.rough(0.0055, 0.10, 13)
    pillar = c.mesh('pillar', m['pitch'])
    c = Clay((-0.12, -0.24, 0.84), (0.12, 0.0, 1.52), 0.0078)
    w = np.interp(c.z, [0.20, 1.72, 2.10], [0.225, 0.150, 0.004]).astype(np.float32)
    c.add(np.maximum(np.maximum(marks(c, 0.0), np.abs(c.y - 0.06 + w * 0.86 - 0.016) - 0.010), -9))
    signs = c.mesh('signs', m['blood'], fine=0.9)
    # The bowl.
    c = Clay((-0.26, -0.72, 0.02), (0.26, -0.22, 0.40), 0.0092)
    d = c.round([0.10, 0.14, 0.22, 0.30], [0.050, 0.120, 0.186, 0.205], at=(0, -0.460))
    c.add(np.maximum(np.maximum(d, -(d + 0.024) + 9 * (c.z < 0.14)), np.maximum(c.z - 0.300, 0.10 - c.z)))
    c.add(np.maximum(c.round([0.0, 0.04, 0.10], [0.118, 0.080, 0.056], at=(0, -0.460)), np.maximum(c.z - 0.115, 0.02 - c.z)), 0.006)
    c.add(c.ring((0, -0.460, 0.298), 0.198, 0.0125), 0.003)
    for i in range(5):
        a = 0.3 + i * 2 * PI / 5
        c.add(c.string([(math.cos(a) * 0.190, -0.460 + math.sin(a) * 0.190, 0.265), (math.cos(a) * 0.225, -0.460 + math.sin(a) * 0.225, 0.300), (math.cos(a) * 0.205, -0.460 + math.sin(a) * 0.205, 0.360)], [0.017, 0.0135, 0.003]), 0.004)
    bowl = c.mesh('bowl', m['black'])
    c = Clay((-0.20, -0.66, 0.19), (0.20, -0.26, 0.29), 0.0088)
    a = np.arctan2(c.y + 0.46, c.x)
    q = np.sqrt(c.x ** 2 + (c.y + 0.46) ** 2)
    c.add(np.maximum(q - 0.182, np.abs(c.z - 0.240 - 0.006 * np.sin(q * 60)) - 0.018))
    return {'root': [pillar, signs, bowl, c.mesh('pool', m['pool'])]}


def crate(m):
    c = Clay((-0.41, -0.41, -0.01), (0.41, 0.41, 0.78), 0.0112)
    x, y, z = np.abs(c.x), np.abs(c.y), np.abs(c.z - 0.375)
    inner = np.maximum(np.maximum(x, y), z) - 0.340
    c.add(inner)
    # Boards go up on the sides and across on the lid.
    c.cut(np.maximum(np.where(z > 0.335, np.abs(np.mod(c.y / 0.137 + 0.5, 1) - 0.5), np.where(x > y, np.abs(np.mod(c.y / 0.137 + 0.5, 1) - 0.5), np.abs(np.mod(c.x / 0.137 + 0.5, 1) - 0.5))) * 0.137 - 0.0055, -(inner + 0.018)), 0.003)
    # A frame on every edge, and one slanting board on each side.
    big = np.maximum(np.maximum(x, y), z) - 0.372
    edge = np.minimum.reduce([np.maximum(0.298 - x, 0.298 - y), np.maximum(0.298 - x, 0.298 - z), np.maximum(0.298 - y, 0.298 - z)])
    c.add(np.maximum(big, edge), 0.003)
    for s in (-1, 1):
        for flat, along in ((c.x, c.y), (c.y, c.x)):
            c.add(np.maximum(np.abs(flat - s * 0.348) - 0.014, np.maximum(np.abs((along * s - (c.z - 0.375)) * 0.7071) - 0.036, np.maximum(np.abs(along), z) - 0.31)), 0.003)
    # One board has given way.
    c.cut(np.maximum(np.maximum(np.abs(c.x - 0.137) - 0.060, c.y + 0.29), np.abs(c.z - 0.50 + 0.2 * c.x) - 0.055 - 0.010 * np.sin(c.x * 160)), 0.004)
    c.rough(0.0055, 0.07, 15)
    wood = c.mesh('crate', m['wood'])
    c = Clay((-0.42, -0.42, -0.01), (0.42, 0.42, 0.78), 0.0100)
    x, y, z = np.abs(c.x), np.abs(c.y), np.abs(c.z - 0.375)
    big = np.maximum(np.maximum(x, y), z) - 0.374
    c.add(np.maximum(np.abs(big - 0.002) - 0.0075, np.maximum(np.maximum(0.292 - x, 0.292 - y), 0.292 - z)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for zz in (0.055, 0.695):
                c.add(c.ball((sx * 0.335, sy * 0.383, zz), 0.0165), 0.002)
                c.add(c.ball((sx * 0.383, sy * 0.335, zz), 0.0165), 0.002)
    return {'root': [wood, c.mesh('corners', m['rust'])]}


def amphora(m, clay):
    def handles(c):
        for s in (-1, 1):
            c.add(c.string([(s * 0.060, 0, 0.775), (s * 0.150, 0, 0.785), (s * 0.196, 0, 0.700), (s * 0.182, 0, 0.590)], [0.0175, 0.0190, 0.0190, 0.0200]), 0.014)
        q = np.sqrt(c.x ** 2 + c.y ** 2)
        c.cut(np.maximum(q - 0.046, 0.80 - c.z), 0.004)
        c.cut(c.ball((0.080, -0.030, 0.852), 0.026), 0.004)
    body = lathe('amphora', clay, [0.0, 0.04, 0.09, 0.22, 0.40, 0.54, 0.64, 0.70, 0.79, 0.82, 0.85], [0.088, 0.092, 0.070, 0.152, 0.222, 0.226, 0.160, 0.078, 0.066, 0.092, 0.090], 0.0088, handles, 0.0035, 17)
    # A rag keeps the oil in.
    c = Clay((-0.12, -0.12, 0.74), (0.12, 0.12, 0.92), 0.0070)
    c.add(c.ball((0, 0, 0.848), (0.058, 0.058, 0.034)))
    c.add(c.string([(0.02, 0, 0.86), (0.045, -0.040, 0.885), (0.085, -0.070, 0.850)], [0.026, 0.020, 0.008]), 0.012)
    c.rough(0.007, 0.03, 19)
    plug = c.mesh('plug', m['rag'])
    return {'root': [body, plug]}
