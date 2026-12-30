"""Ruins over the sea and in the woods: a great window without its church, the gate before whoever rules a place."""

import numpy as np

from kits_city import masonry, ragged, worn
from kits_core import PI, TRIM, Model, Stone, attic, joint, lancet, spokes, turned
from kits_crypt import aged


def rim(c, o, at, r, y, k=0.006, low=None):
    d = np.sqrt((o - at) ** 2 + (c.y - y) ** 2) - r
    c.add(d if low is None else np.maximum(d, low - c.z), k)


def portal():
    """What is left of the west wall of a church by the sea: one arch in three steps with a wheel of stone in its head, masonry that ends in steps. 6.6 m wide, 6.6 high, one walks through it."""
    a, z0, h = 1.32, 2.75, 2.15
    c = Stone((-3.55, -1.12, 0), (3.55, 1.12, 6.95), 0.0305)
    hole = lambda x, z: (abs(x) < a + 0.62 and z < z0) or (z >= z0 and lancet(np.float32(x), np.float32(z), a, z0, h) < 0.62)
    edge = ragged(3001, [(-3.4, 2.2), (-2.9, 4.6), (-2.3, 5.9), (-1.4, 6.3), (-0.3, 6.75), (0.5, 6.4), (1.3, 6.2), (1.9, 5.4), (2.6, 4.9), (3.0, 3.1), (3.4, 1.4)], 0.6)
    masonry(c, (-3.3, 0), (3.3, 6.75), -0.62, 0.62, lambda x, z, r: edge(x, z, r) and not hole(x, z), 3001, (0.30, 0.46), (0.42, 0.98), 0.032, 0.010, 0.03)
    o = lancet(c.x, c.z, a, z0, h)
    y = np.abs(c.y)
    # The steps of the jamb, each with its shaft.
    for i, (w0, d) in enumerate(((0.0, 0.30), (0.22, 0.50), (0.44, 0.70))):
        c.add(np.maximum(np.maximum(w0 - o, o - 0.70), np.maximum(y - d, -c.z)), 0.0)
        for s in (-1, 1):
            rim(c, o, w0 + 0.03, 0.082, s * (d + 0.03), 0.010, 0.34)
    c.add(np.maximum(np.maximum(np.abs(o - 0.74) - 0.085, y - 0.80), z0 + 0.1 - c.z), 0.01)
    joint(c, np.where((o > -0.02) & (o < 0.84) & (c.z > z0), spokes(c.x, c.z, a, z0, h, 0.46), 9), 0.010, 0.05)
    for s in (-1, 1):
        for t in (-1, 1):
            c.add(c.box((s * (a + 0.42), t * 0.42, 0.17), (0.46, 0.46, 0.18), soft=0.03), 0.0)
            c.add(c.box((s * (a + 0.40), t * 0.40, z0 - 0.06), (0.44, 0.44, 0.085), soft=0.03), 0.01)
            # Buttresses beside it.
            x = s * 2.72
            c.add(c.box((x, t * 0.72, 1.35), (0.30, 0.30, 1.35), soft=0.03), 0.0)
            c.add(np.maximum(c.box((x, t * 0.62, 2.95), (0.27, 0.32, 0.45), soft=0.03), (np.abs(c.y) - 1.02 + (c.z - 2.68) * 0.9) * 0.74), 0.0)
    # Tracery: two lights and a wheel, one of the bars has fallen.
    x = np.abs(c.x)
    wheel = np.hypot(c.x, c.z - 3.95)
    ang = np.arctan2(c.z - 3.95, c.x)
    q = np.mod(ang + PI / 4, PI / 2) - PI / 4
    four = np.hypot(wheel * np.cos(q) - 0.24, wheel * np.sin(q)) - 0.215
    bars = np.minimum(np.abs(wheel - 0.54) - 0.055, np.maximum(np.abs(four) - 0.040, wheel - 0.52))
    light = lancet(x - 0.66, c.z, 0.60, 2.55, 0.95)
    bars = np.minimum(bars, np.maximum(np.maximum(np.abs(light) - 0.050, 2.62 - c.z), 0.50 - wheel))
    bars = np.maximum(np.maximum(bars, o - 0.1), np.maximum(y - 0.105, 2.36 - c.z + 0.25 * np.sin(c.x * 5)))
    c.add(np.maximum(bars, -(np.hypot(c.x - 0.72, c.z - 2.85) - 0.42)), 0.006)
    worn(c, 3011, 0.085, 0.64, 0.3)
    c.keep(-c.z)
    return Model('portal', [c.body(TRIM, 1.0)], (12500, 3000, 560), 1024, far=1.3)


def gate():
    """The lower half of the gate before a boss: 8 m from side to side, 4.6 free, each jamb in four steps of shafts, a pier with a sunk field beside it. It ends at 3.56 with cap stones."""
    a = 2.30
    c = Stone((-4.06, -1.22, 0), (4.06, 1.22, 3.64), 0.0240)
    x, y = np.abs(c.x), np.abs(c.y)
    for i in range(4):
        w, d = a + i * 0.21, 0.34 + i * 0.20
        c.add(np.maximum(np.maximum(w - x, x - 3.2), np.maximum(y - d, c.z - 3.34)), 0.0)
        for s in (-1, 1):
            for t in (-1, 1):
                p = (s * (w + 0.015), t * (d + 0.015))
                c.add(turned(c, [(0.42, 0.135), (0.50, 0.135), *attic(0.50, 0.078, 0.05, 0.12), (0.66, 0.078), (2.86, 0.076), (2.875, 0.100), (2.90, 0.080), (3.02, 0.115), (3.12, 0.150), (3.16, 0.155), (3.22, 0.155)], p), 0.004)
    c.add(np.maximum(np.maximum(3.10 - x, x - 3.96), np.maximum(y - 1.02, c.z - 3.34)))
    c.add(np.maximum(np.maximum(2.22 - x, x - 4.0), np.maximum(y - 1.10, c.z - 0.34)), 0.0)
    c.add(np.maximum(np.maximum(2.24 - x, x - 3.98), np.maximum(y - 1.07, np.abs(c.z - 0.40) - 0.06)), 0.01)
    for t in (-1, 1):
        for s in (-1, 1):
            o = lancet(c.x - s * 3.53, c.z, 0.25, 2.35, 0.42)
            c.cut(np.maximum(np.maximum(o, 0.72 - c.z), 0.93 - c.y * t), 0.006)
            c.add(np.maximum(np.sqrt((o - 0.05) ** 2 + (c.y * t - 1.03) ** 2) - 0.034, 0.74 - c.z), 0.004)
            c.add(np.maximum(np.maximum(np.abs(np.hypot(c.x - s * 3.53, c.z - 2.36) - 0.13) - 0.030, 0.90 - c.y * t), c.y * t - 0.985), 0.004)
    c.add(np.maximum(np.maximum(2.16 - x, x - 4.0), np.maximum(y - 1.12, np.abs(c.z - 3.30) - 0.055)), 0.004)
    c.add(np.maximum(np.maximum(2.10 - x, x - 4.0), np.maximum(y - 1.17, np.abs(c.z - 3.455) - 0.105)), 0.0)
    joint(c, np.where((c.z > 0.5) & (c.z < 3.2), np.abs(np.mod(c.z - 0.5, 0.66) - 0.33), np.where(c.z > 3.34, x - 3.12, 9)), 0.007, 0.03)
    aged(c, 3101, 0.050, 0.62)
    c.keep(x - 4.0)
    return Model('gate', [c.body(TRIM, 1.0)], (12500, 3000, 560), 1024, far=1.0)


def gatehead():
    """Its upper half: four steps of a pointed arch, a gable with blind tracery. From above it is not there. z = 0 is where the shafts end, 3.5 m over the ground."""
    a, h = 2.30, 2.62
    c = Stone((-4.06, -1.22, -0.08), (4.06, 1.22, 5.10), 0.0310)
    o = lancet(c.x, c.z, a, 0.0, h)
    x, y = np.abs(c.x), np.abs(c.y)
    c.add(np.maximum(np.maximum(-o, y - 0.86), np.maximum(x - 3.3, c.z + 1.02 * x - 4.72) * 0.72))
    c.add(np.maximum(np.maximum(3.10 - x, x - 3.96), np.maximum(y - 1.0, c.z - 1.1)))
    for i in range(4):
        w, d = i * 0.21, 0.34 + i * 0.20
        c.cut(np.maximum(np.maximum(o - w, -o - 9), d - y) if i else np.full(c.d.shape, 9.0, np.float32))
        for t in (-1, 1):
            rim(c, o, w + 0.03, 0.090, t * (d + 0.015), 0.012, 0.0)
            rim(c, o, w + 0.13, 0.042, t * (d + 0.02), 0.008, 0.0)
    joint(c, np.where((o > -0.02) & (o < 0.84), spokes(c.x, c.z, a, 0.0, h, 0.52), 9), 0.009, 0.04)
    # The gable: a coping with curled leaves, three lobes and a rose in its field.
    slope_ = (c.z + 1.02 * x - 4.72) * 0.70
    c.add(np.maximum(np.maximum(slope_ - 0.08, -slope_ - 0.12), np.maximum(y - 0.98, np.maximum(0.7 - c.z, x - 3.5))), 0.006)
    for t in (-1, 1):
        for k in range(6):
            px = 0.55 + k * 0.50
            for s in (-1, 1):
                c.add(c.ball((s * px, t * 0.55, 4.86 - 1.02 * px), (0.13, 0.16, 0.13)), 0.05)
        rose = np.hypot(c.x, c.z - 3.62)
        ang = np.mod(np.arctan2(c.z - 3.62, c.x) + PI / 2 + PI / 3, 2 * PI / 3) - PI / 3
        three = np.hypot(rose * np.cos(ang) - 0.20, rose * np.sin(ang)) - 0.18
        c.cut(np.maximum(np.minimum(three, rose - 0.10), 0.76 - c.y * t), 0.006)
        c.add(np.maximum(np.maximum(np.abs(rose - 0.45) - 0.050, c.y * t - 0.92), 0.80 - c.y * t), 0.004)
    for s in (-1, 1):
        # Pinnacles over the piers.
        c.add(c.box((s * 3.53, 0, 1.18), (0.50, 1.06, 0.085), soft=0.03), 0.0)
        for t in (-1, 1):
            at = (s * 3.53, t * 0.60)
            q = np.maximum(np.abs(c.x - at[0]), np.abs(c.y - at[1]))
            c.add(np.maximum(q - 0.26, np.maximum(1.2 - c.z, c.z - 1.85)))
            c.add(np.maximum((q - 0.30 + (c.z - 1.85) * 0.30) * 0.95, np.maximum(1.80 - c.z, c.z - 2.80)), 0.0)
            c.add(c.ball((*at, 2.84), (0.10, 0.10, 0.09)), 0.03)
    c.add(turned(c, [(4.60, 0.16), (4.72, 0.12), (4.78, 0.20), (4.88, 0.22), (4.96, 0.10), (5.04, 0.03)]), 0.03)
    aged(c, 3121, 0.060, 0.62)
    c.keep(np.maximum(x - 4.0, -0.02 - c.z))
    return Model('gatehead', [c.body(TRIM, 1.0)], (12000, 2800, 520), 1024, floor=False, far=1.2)


ALL = {'portal': portal, 'gate': gate, 'gatehead': gatehead}
