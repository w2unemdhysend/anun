"""The carved stone of halls: columns with their capitals, arches, niches and who stands in them, balustrades, tombs.

Heights: the lower order ends with a cap stone at 3.56, a little above the walls as they are seen from above. What goes on from there
to the vault are parts of their own.
"""
import math

import numpy as np
from mathutils import Matrix, Vector

from kits_core import (DARK, GOLD, IRON, LEAF, PI, ROUGH, TRIM, Model, Stone, attic, bead, folds, joint, lancet, ngon, polar, spokes, step,
                       turned, volute)
from sculpt import euler, f32

TOP = 3.56


def leaf(c, a0, z0, high, bell, wide, curl=0.10, thick=0.022, lift=0.03, lobes=4, at=(0, 0)):
    """A carved leaf that stands off a bell, bends out at its tip and rolls over. `bell(v)` is the radius it lies on."""
    r, a = polar(c, at)
    da = np.mod(a - a0 + PI, 2 * PI) - PI
    v = (c.z - z0) / high
    vv = np.clip(v, 0, 1)
    u = da * np.maximum(bell(vv) + lift, 0.05)
    body = np.maximum(np.sin(np.clip(vv * 0.80 + 0.22, 0, 1) * PI), 0) ** 0.6
    lobe = 0.70 + 0.36 * np.abs(np.sin(vv * lobes * PI + 0.45)) ** 0.6
    w = wide * body * lobe
    k = np.clip(np.abs(u) / wide, 0, 1.3)
    # Its middle stands out, its sides fall back to the bell.
    out = bell(vv) + lift * (1 - 0.55 * k * k) + curl * vv ** 3.0
    rib = 0.55 * thick * np.exp(-(u / (0.12 * wide)) ** 2) - 0.50 * thick * np.exp(-((np.abs(u) - 0.22 * wide) / (0.07 * wide)) ** 2)
    vein = -0.45 * thick * step(0.35, 1.0, np.sin((vv * lobes - k * 0.6) * 2 * PI + 1.6)) * (k > 0.24)
    d = np.maximum(np.abs(r - out) - thick - rib - vein, (np.abs(u) - w) * 0.8)
    d = np.maximum(d, np.maximum(-v, v - 1) * high * 0.9)
    m = Matrix.Rotation(a0, 4, 'Z')
    p = m @ Vector((float(bell(np.float32(1.0))) + lift + curl + 0.004, 0, 0))
    roll = c.ball((p.x + at[0], p.y + at[1], z0 + high - 0.030), (0.036 + curl * 0.20, wide * 0.62, 0.036 + curl * 0.12), m)
    return np.minimum(d, roll).astype(f32)


def capital(z0, z1, r0, r1, n=8, seed=1, stepsize=0.0075, at=(0, 0), half=False, gold=True, mat=LEAF, weight=2.4, big=1.0):
    """A bell with two rows of leaves and scrolls at its corners, from z0 to z1, and the ring below it."""
    lim = r1 + 0.20 * big
    y1 = min(0.16, at[1] + lim) if half else at[1] + lim
    c = Stone((at[0] - lim, at[1] - lim, z0 - 0.03), (at[0] + lim, y1, z1 + 0.02), stepsize)
    h = z1 - z0
    bell = lambda v: r0 * 0.93 + (r1 * 0.80 - r0 * 0.93) * (0.15 * v + 0.85 * v ** 3.0)
    vs = np.linspace(0, 1, 12)
    c.add(turned(c, [(z0 + v * h, float(bell(v))) for v in vs], at))
    gap = 2 * PI * r0 / n / 2
    front = lambda a: not half or math.sin(a) < 0.35
    for i in range(n):
        a = (i + 0.5) * 2 * PI / n
        if front(a):
            c.add(leaf(c, a, z0 + 0.04 * h, 0.86 * h, lambda v: bell(0.04 + v * 0.86), gap * 0.98, 0.085 * big, 0.020 * big, 0.020 * big, 5, at), 0.004)
    for i in range(n):
        a = i * 2 * PI / n
        if front(a):
            c.add(leaf(c, a, z0, 0.52 * h, lambda v: bell(v * 0.52), gap * 0.94, 0.090 * big, 0.022 * big, 0.046 * big, 3, at), 0.004)
    for i in range(4):
        a = PI / 4 + i * PI / 2
        if front(a):
            c.add(volute(c, a, z1 - 0.10 * h / 0.5, r1 + 0.05 * big, 0.095 * h / 0.5, at), 0.006)
    c.chipped(0.014, 0.42, seed, 0.16)
    c.weathered(0.0022, 0.07, seed + 3)
    out = [c.body(mat, weight, lump=(0.006, 0.022))]
    if gold:
        f = 0.034 * big
        g = Stone((at[0] - r0 - 0.10, at[1] - r0 - 0.10, z0 - 0.08), (at[0] + r0 + 0.10, min(y1, at[1] + r0 + 0.10), z0 + 0.06), 0.006)
        g.add(turned(g, [(z0 - 0.055, r0 - 0.02), (z0 - 0.050, r0 + 0.012), *bead(z0 - 0.042, r0 + 0.014, f), (z0 + 0.032, r0 + 0.010), (z0 + 0.040, r0 - 0.03)], at))
        g.weathered(0.0012, 0.05, seed)
        out.append(g.body(GOLD, 0.8, behind=0.06 if half else None))
    return out


def slab(x, y, z0, z1, seed, turn=0.0, stepsize=0.011, chips=0.75, lip=0.0, mid=(0, 0), mat=TRIM, weight=1.3):
    """A cap stone: heavy, its edges broken long ago. x and y are half its sides."""
    r = math.hypot(x, y) if turn else 0
    ax, ay = (r, r) if turn else (x, y)
    c = Stone((mid[0] - ax - 0.03, mid[1] - ay - 0.03, z0 - 0.03), (mid[0] + ax + 0.03, mid[1] + ay + 0.03, z1 + 0.03), stepsize)
    t = euler(0, 0, turn)
    m = (z0 + z1) / 2
    c.add(c.box((*mid, m), (x, y, (z1 - z0) / 2), t, 0.012))
    if lip:
        c.cut(np.maximum(-(c.box((*mid, m), (x - lip, y - lip, 1), t)), c.z - (z0 + (z1 - z0) * 0.40)), 0.01)
    c.ages()
    # The top is not level any more, and layers have come off.
    top = np.abs(c.z - z1) < 0.14
    flake = step(0.05, 0.16, c.noise(0.42, seed + 6, 3, where=top))
    c.d = np.maximum(c.d, c.z - z1 + 0.012 + 0.014 * c.noise(0.5, seed + 2, 2, where=top) + 0.018 * flake)
    c.chipped(0.06, chips, seed, 0.30)
    c.chipped(0.022, 0.8, seed + 1, 0.12)
    c.weathered(0.006, 0.2, seed + 4)
    c.cracked(0.8, 0.004, 0.035, seed + 8, 0.42)
    return c.body(mat, weight)


def round_column(half, seed):
    """One round shaft on a square plinth, a leaf capital, a cap stone over the wall."""
    y0 = -0.12 if half else 0.0
    r = 0.335
    hid = 0.07 if half else None
    e = 0.16 if half else 0.72
    c = Stone((-0.68, y0 - 0.68, 0), (0.68, min(e, y0 + 0.68), 0.40), 0.0095)
    c.add(c.box((0, y0, 0.12), (0.62, 0.62, 0.13), soft=0.01))
    c.add(c.box((0, y0, 0.305), (0.545, 0.545, 0.065), soft=0.012))
    c.chipped(0.055, 0.7, seed + 4, 0.26)
    c.chipped(0.020, 0.7, seed + 5, 0.10)
    c.weathered(0.005, 0.18, seed + 5)
    c.cracked(0.7, 0.004, 0.03, seed + 6, 0.3)
    foot = c.body(TRIM, 1.0, behind=hid)
    c = Stone((-0.58, y0 - 0.58, 0.35), (0.58, min(e, y0 + 0.58), 2.80), 0.0098)
    c.add(turned(c, [*attic(0.365, r + 0.004, 0.165, 0.36), (0.74, r), (2.74, r - 0.024), (2.79, r - 0.02)], (0, y0)))
    c.grooves([1.22, 1.74, 2.26], 0.0065, 0.020, 0.008, seed + 3)
    # Each drum has slipped a hair's breadth and lost pieces at its joint.
    c.chipped(0.045, 0.62, seed + 11, 0.34)
    c.chipped(0.016, 0.7, seed + 12, 0.12)
    c.weathered(0.006, 0.22, seed + 12)
    c.cracked(0.9, 0.005, 0.035, seed + 14, 0.45, (1, 1, 0.6))
    shaft = c.body(TRIM, 1.0, behind=hid)
    cap = capital(2.80, 3.23, r - 0.018, 0.47, 8, seed + 21, at=(0, y0), half=half)
    c = Stone((-0.62, y0 - 0.62, 3.20), (0.62, min(e, y0 + 0.62), 3.36), 0.009)
    c.add(c.box((0, y0, 3.265), (0.49, 0.49, 0.045), soft=0.008))
    c.add(c.box((0, y0, 3.325), (0.545, 0.545, 0.027), soft=0.006))
    c.chipped(0.026, 0.6, seed + 31, 0.2)
    c.weathered(0.003, 0.12, seed + 32)
    abacus = c.body(TRIM, 1.0, behind=hid)
    if half:
        lid = slab(0.72, 0.86, 3.335, TOP, seed + 41, lip=0.06, mid=(0, 0.02))
    else:
        lid = slab(0.74, 0.74, 3.335, TOP + 0.02, seed + 41, lip=0.06)
    return [foot, shaft, *cap, abacus, lid]


def column():
    return Model('column', round_column(True, 0), (8200, 1900, 420), 1024, back=0.0)


def corner():
    return Model('corner', round_column(False, 60), (9000, 2100, 460), 1024)


def shafts(c, line, n, around, thin, at=(0, 0), off=0.0, core=None):
    """A core with thin shafts in front of it."""
    d = turned(c, line, at, core)
    for i in range(n):
        a = off + i * 2 * PI / n
        p = (at[0] + math.cos(a) * around, at[1] + math.sin(a) * around)
        d = np.minimum(d, turned(c, [(line[0][0], thin), (line[-1][0], thin)], p))
    return d


eight = lambda a: ngon(a + PI / 8, 8, 0.0)
waves = lambda a: 1 + 0.05 * np.cos(8 * a)


def pillar():
    """Stands free: a bundle of eight shafts around a core with eight sides. As thick at its foot as the rules say (0.92)."""
    c = Stone((-0.98, -0.98, 0), (0.98, 0.98, 0.74), 0.0125)
    c.add(turned(c, [(-0.05, 0.94), (0.20, 0.94), (0.215, 0.91), (0.225, 0.86), (0.35, 0.86), (0.39, 0.80), (0.42, 0.78)], shape=eight))
    c.add(turned(c, attic(0.41, 0.52, 0.24, 0.31), shape=lambda a: ngon(a + PI / 8, 8, 0.55)))
    c.chipped(0.065, 0.7, 4, 0.30)
    c.chipped(0.022, 0.7, 5, 0.12)
    c.weathered(0.006, 0.2, 5)
    c.cracked(0.9, 0.005, 0.03, 6, 0.3)
    foot = c.body(TRIM, 1.0)
    g = Stone((-0.72, -0.72, 0.68), (0.72, 0.72, 0.86), 0.009)
    g.add(turned(g, [(0.69, 0.50), (0.695, 0.590), *bead(0.70, 0.585, 0.044), (0.79, 0.565), *bead(0.792, 0.560, 0.020), (0.84, 0.50)], shape=waves))
    g.weathered(0.0014, 0.06, 3)
    ring = g.body(GOLD, 0.8)
    c = Stone((-0.68, -0.68, 0.80), (0.68, 0.68, 2.74), 0.0112)
    c.add(shafts(c, [(0.80, 0.505), (2.74, 0.49)], 8, 0.470, 0.112, core=eight))
    c.grooves([1.30, 1.84, 2.36], 0.007, 0.022, 0.006, 3)
    c.chipped(0.045, 0.65, 11, 0.36)
    c.chipped(0.018, 0.7, 13, 0.13)
    c.weathered(0.006, 0.22, 12)
    c.cracked(1.0, 0.0055, 0.04, 15, 0.45, (1, 1, 0.6))
    shaft = c.body(TRIM, 1.0, lump=(0.0, 0.03))
    cap = capital(2.77, 3.22, 0.575, 0.72, 12, 22, 0.0095, big=1.15)
    c = Stone((-0.96, -0.96, 3.19), (0.96, 0.96, 3.36), 0.0115)
    c.add(turned(c, [(3.20, 0.82), (3.27, 0.86), (3.275, 0.92), (3.35, 0.94)], shape=eight))
    c.chipped(0.03, 0.6, 31, 0.2)
    c.weathered(0.003, 0.12, 32)
    abacus = c.body(TRIM, 0.8)
    lid = slab(0.86, 0.86, 3.335, TOP + 0.04, 43, lip=0.07, stepsize=0.0125)
    return Model('pillar', [foot, ring, shaft, *cap, abacus, lid], (10500, 2400, 480), 1024)


def shaft_free():
    """What goes on above a pillar: 3 metres that can be set one on the other, with a gold ring in the middle."""
    c = Stone((-0.62, -0.62, -0.02), (0.62, 0.62, 3.02), 0.0125)
    c.add(shafts(c, [(-0.1, 0.445), (3.1, 0.445)], 8, 0.415, 0.100, core=eight))
    c.grooves([0.02, 0.62, 1.22, 1.78, 2.40, 2.98], 0.006, 0.02, 0.005, 3)
    c.chipped(0.032, 0.5, 11, 0.36)
    c.weathered(0.006, 0.24, 12)
    c.cracked(1.0, 0.005, 0.03, 17, 0.3, (1, 1, 0.6))
    s = c.body(TRIM, 1.0, lump=(0.0, 0.03))
    g = Stone((-0.62, -0.62, 1.42), (0.62, 0.62, 1.58), 0.009)
    g.add(turned(g, [(1.44, 0.44), (1.445, 0.525), *bead(1.45, 0.522, 0.040), (1.53, 0.52), *bead(1.532, 0.512, 0.018), (1.572, 0.44)], shape=waves))
    g.weathered(0.0014, 0.06, 3)
    return Model('shaft', [s, g.body(GOLD, 0.9)], (3400, 900, 220), 512, floor=False)


def shaft_wall():
    """The same for a column that leans on a wall: a round shaft with two thin ones beside it."""
    c = Stone((-0.46, -0.44, -0.02), (0.46, 0.14, 3.02), 0.0105)
    line = [(-0.1, 0.235), (3.1, 0.235)]
    c.add(turned(c, line, (0, -0.10)))
    for x in (-0.30, 0.30):
        c.add(turned(c, [(-0.1, 0.095), (3.1, 0.095)], (x, -0.03)))
    c.grooves([0.02, 0.66, 1.26, 1.84, 2.46, 2.98], 0.006, 0.02, 0.005, 4)
    c.chipped(0.03, 0.5, 12, 0.34)
    c.weathered(0.005, 0.22, 13)
    s = c.body(TRIM, 1.0, behind=0.05)
    g = Stone((-0.46, -0.44, 1.42), (0.46, 0.14, 1.58), 0.008)
    for x, y, r in ((0, -0.10, 0.235), (-0.30, -0.03, 0.095), (0.30, -0.03, 0.095)):
        g.add(turned(g, [(1.44, r - 0.02), (1.445, r + 0.014), *bead(1.452, r + 0.012, 0.036), (1.535, r + 0.01), (1.545, r - 0.02)], (x, y)))
    g.weathered(0.0012, 0.05, 3)
    return Model('halfshaft', [s, g.body(GOLD, 0.9, behind=0.05)], (2600, 700, 170), 512, floor=False, back=0.0)


def crown_free():
    """The capital under a vault, 0.9 high, on a pillar."""
    cap = capital(0.05, 0.62, 0.52, 0.76, 12, 71, 0.010, big=1.35)
    c = Stone((-1.0, -1.0, 0.59), (1.0, 1.0, 0.92), 0.0125)
    c.add(turned(c, [(0.60, 0.86), (0.68, 0.90), (0.69, 0.97), (0.80, 0.98), (0.81, 0.90), (0.90, 0.86)], shape=eight))
    c.chipped(0.03, 0.5, 31, 0.2)
    c.weathered(0.004, 0.14, 32)
    return Model('crown', [*cap, c.body(TRIM, 0.8)], (4200, 1000, 240), 512, floor=False)


def crown_wall():
    cap = capital(0.05, 0.55, 0.30, 0.50, 8, 73, 0.0085, at=(0, -0.10), half=True, big=1.15)
    c = Stone((-0.66, -0.76, 0.52), (0.66, 0.16, 0.86), 0.010)
    c.add(c.box((0, -0.10, 0.59), (0.52, 0.50, 0.06), soft=0.01))
    c.add(c.box((0, -0.10, 0.70), (0.60, 0.58, 0.06), soft=0.01))
    c.add(c.box((0, -0.06, 0.80), (0.50, 0.46, 0.05), soft=0.01))
    c.chipped(0.03, 0.5, 33, 0.2)
    c.weathered(0.004, 0.14, 34)
    return Model('halfcrown', [*cap, c.body(TRIM, 0.8, behind=0.07)], (3200, 800, 200), 512, floor=False, back=0.0)


def coping(x0, x1, y, z0, z1, seed, n, stepsize=0.0125, turn=0.0):
    """A row of cap stones, each its own height."""
    rnd = np.random.default_rng(seed)
    c = Stone((x0 - 0.02, -y - 0.05, z0 - 0.02), (x1 + 0.02, y + 0.05, z1 + 0.06), stepsize)
    at = np.linspace(x0, x1, n + 1) + np.concatenate([[0], rnd.uniform(-0.10, 0.10, n - 1), [0]])
    for a, b in zip(at, at[1:]):
        h = z1 + rnd.uniform(-0.025, 0.03)
        c.add(c.box(((a + b) / 2, rnd.uniform(-0.015, 0.015), (z0 + h) / 2), ((b - a) / 2 - 0.007, y + rnd.uniform(-0.02, 0.02), (h - z0) / 2), euler(rnd.uniform(-0.8, 0.8), rnd.uniform(-0.7, 0.7), rnd.uniform(-1, 1)), 0.014))
    c.chipped(0.055, 0.7, seed, 0.28)
    c.chipped(0.02, 0.75, seed + 1, 0.12)
    c.weathered(0.007, 0.2, seed + 2)
    c.cracked(0.8, 0.004, 0.03, seed + 3, 0.3)
    return c.body(TRIM, 1.0)


def arch_body(broken=False, seed=100):
    """Two metres to each side of its middle: jambs with thin shafts, a ring of cut stones in two orders, cap stones on top."""
    a, z0, h = 1.46, 1.62, 1.50
    c = Stone((-2.04, -0.42, 0), (2.04, 0.42, 3.40), 0.0128)
    c.add(c.box((0, 0, 1.70), (2.02, 0.27, 1.72), soft=0.008))
    o = lancet(c.x, c.z, a, z0, h)
    # Outer order: a moulded ring in front of the wall.
    ring = np.maximum(np.abs(o - 0.20) - 0.115, np.abs(c.y) - 0.335)
    ring = np.maximum(ring, z0 - 0.02 - c.z)
    c.add(ring, 0.012)
    c.cut(np.maximum(np.abs(o - 0.215) - 0.030, 0.305 - np.abs(c.y)), 0.012)
    label = np.sqrt((o - 0.355) ** 2 + (np.abs(c.y) - 0.275) ** 2) - 0.042
    c.add(np.maximum(label, z0 - 0.04 - c.z), 0.01)
    # Inner order sits back.
    c.cut(np.maximum(o - 0.10, 0.155 - np.abs(c.y)), 0.0)
    c.cut(o)
    # The band the arch springs from.
    band = np.maximum(np.maximum(np.abs(c.z - (z0 - 0.05)) - 0.055, np.abs(c.y) - 0.36), np.maximum(-(o + 0.06), np.abs(c.x) - 2.02))
    c.add(band, 0.004)
    foot = np.maximum(np.maximum(c.z - 0.24, np.abs(c.y) - 0.37), np.maximum(-(o + 0.07), np.abs(c.x) - 2.02))
    c.add(foot, 0.004)
    parts = []
    for s in (-1, 1):
        for t in (-1, 1):
            p = (s * (a + 0.015), t * 0.235)
            c.add(turned(c, [(0.22, 0.13), *attic(0.235, 0.078, 0.052, 0.12), (0.37, 0.078), (1.36, 0.076), (1.38, 0.10), (1.40, 0.078), (1.50, 0.115), (1.56, 0.14)], p), 0.004)
    joint(c, np.where((o > 0.10) & (o < 0.33) & (np.abs(c.y) > 0.16) | (o < 0.10) & (np.abs(c.y) < 0.16), spokes(c.x, c.z, a, z0, h, 0.34), 9), 0.006, 0.02)
    # Courses of the wall above and beside it.
    row = np.floor(c.z / 0.40)
    side = np.abs(np.mod(c.x + 0.37 * row, 0.86) - 0.43)
    joint(c, np.where((o > 0.37) | (c.z < z0 - 0.12) & (c.z > 0.26) & (o > 0.10), np.minimum(np.abs(np.mod(c.z + 0.2, 0.40) - 0.2), side), 9), 0.006, 0.02)
    if broken:
        # It has fallen long ago: what is left leans over the way like a beak.
        c.broken(seed, 0.5, ((0.10, 0, 2.6), (1.0, 0, -0.42)), 0.13)
        stump = Stone((0.9, -0.42, 0), (2.04, 0.42, 1.7), 0.0128)
        stump.add(stump.box((1.75, 0, 0.6), (0.30, 0.27, 0.75), soft=0.01))
        stump.add(stump.box((1.75, 0, 0.12), (0.36, 0.37, 0.13), soft=0.01))
        stump.broken(seed + 5, 0.4, ((1.75, 0, 1.15), (-0.5, 0.1, 1.0)), 0.16)
        stump.chipped(0.05, 0.8, seed + 6, 0.25)
        stump.weathered(0.008, 0.2, seed + 7)
        stump.cracked(0.7, 0.005, 0.03, seed + 8, 0.4)
        parts.append(stump.body(TRIM, 1.0))
    c.chipped(0.045, 0.6, seed + 1, 0.30)
    c.chipped(0.018, 0.7, seed + 2, 0.12)
    c.weathered(0.007, 0.24, seed + 3)
    c.cracked(1.1, 0.005, 0.035, seed + 4, 0.38)
    parts.insert(0, c.body(TRIM, 1.0))
    parts.append(coping(-2.0, -0.35 if broken else 2.0, 0.43, 3.36, TOP, seed + 9, 2 if broken else 5))
    return parts


def arch():
    return Model('arch', arch_body(), (11000, 2600, 560), 1024)


def archbroken():
    return Model('archbroken', arch_body(True, 120), (9000, 2200, 480), 1024)


def niche():
    """A frame before a hollow in the wall: thin shafts, a pointed head with three lobes, a gable moulding, a sill on a console."""
    a, z0, h = 0.56, 1.98, 0.98
    c = Stone((-1.08, -0.42, 0.28), (1.08, 0.18, 3.36), 0.0098)
    o = lancet(c.x, c.z, a, z0, h)
    plate = np.maximum(np.maximum(o - 0.40, 0.62 - c.z), np.maximum(-0.10 - c.y, c.y - 0.16))
    c.add(plate, 0.0)
    label = np.maximum(np.maximum(np.abs(o - 0.36) - 0.055, -0.20 - c.y), np.maximum(c.y - 0.1, z0 - 0.06 - c.z))
    c.add(label, 0.01)
    c.add(np.maximum(np.sqrt((o - 0.36) ** 2 + (c.y + 0.20) ** 2) - 0.040, z0 - 0.06 - c.z), 0.012)
    roll = np.maximum(np.sqrt((o - 0.10) ** 2 + (c.y + 0.10) ** 2) - 0.045, z0 - 0.03 - c.z)
    c.add(roll, 0.008)
    c.cut(np.maximum(np.maximum(np.abs(o - 0.225) - 0.05, c.y + 0.055), np.maximum(-c.y - 0.3, 0.75 - c.z)), 0.02)
    # Three lobes hang into its head.
    lobes = np.minimum(np.sqrt(c.x ** 2 + (c.z - (z0 + 0.50)) ** 2) - 0.275, np.sqrt((np.abs(c.x) - 0.275) ** 2 + (c.z - (z0 + 0.13)) ** 2) - 0.262)
    lobes = np.minimum(lobes, np.maximum(np.abs(c.x) - 0.30, c.z - (z0 + 0.45)))
    lobes = np.minimum(lobes, np.maximum(np.abs(c.x) - (a - 0.02), c.z - z0 - 0.02))
    hole = np.maximum(o, np.maximum(-c.y - 1, c.y - 1))
    c.cut(np.maximum(hole, np.where(np.abs(c.y - 0.02) < 0.045, lobes, -1)), 0.004)
    # Sill and console.
    c.add(c.box((0, -0.10, 0.665), (1.00, 0.26, 0.055), soft=0.012), 0.004)
    c.add(c.box((0, -0.06, 0.585), (0.92, 0.19, 0.045), soft=0.012), 0.004)
    c.add(np.maximum(turned(c, [(0.33, 0.03), (0.36, 0.075), (0.40, 0.06), (0.46, 0.16), (0.545, 0.30)], (0, 0.0)), c.y - 0.16), 0.01)
    for s in (-1, 1):
        p = (s * 0.80, -0.15)
        c.add(turned(c, [(0.71, 0.13), (0.75, 0.13), *attic(0.75, 0.066, 0.05, 0.11), (0.87, 0.066), (1.70, 0.064), (1.715, 0.085), (1.735, 0.066), (1.82, 0.10), (1.88, 0.135), (1.885, 0.15), (1.945, 0.15)], p), 0.003)
        for k in range(5):
            t = k * PI / 2.5 + 0.3
            c.add(c.ball((p[0] + math.cos(t) * 0.112, p[1] + math.sin(t) * 0.112, 1.845), (0.030, 0.030, 0.045)), 0.008)
    # A bud on its point.
    c.add(turned(c, [(3.10, 0.035), (3.18, 0.03), (3.20, 0.07), (3.24, 0.085), (3.28, 0.05), (3.33, 0.012)], (0, -0.13)), 0.01)
    for s in (-1, 1):
        for k in range(3):
            t = 0.42 + k * 0.30
            r = (a * a + h * h) / (2 * a) + 0.36
            x, z = s * (math.cos(t * 0.88) * r - (r - 0.36 - a)), z0 + math.sin(t * 0.88) * r
            c.add(c.ball((x + s * 0.03, -0.17, z + 0.03), (0.055, 0.05, 0.05)), 0.02)
    joint(c, np.where((o > 0.02) & (o < 0.40), spokes(c.x, c.z, a, z0, h, 0.36), 9), 0.004, 0.014)
    c.chipped(0.026, 0.55, 201, 0.22)
    c.weathered(0.004, 0.16, 202)
    c.cracked(0.9, 0.0042, 0.03, 204, 0.36)
    return Model('niche', [c.body(TRIM, 1.0, behind=0.13)], (9000, 2200, 460), 1024, back=0.0)


# ---------------------------------------------------------------- who stands in the niches

def robe(c, line, deep, cloth, grow, at=(0, 0), k=0.0):
    """A long garment. `grow`: how much of the folds is there at a height."""
    zs = [p[0] for p in line]
    rs = [p[1] for p in line]
    c.add(c.round(zs, rs, deep, lambda a, z: cloth(a, z) * np.interp(z, *zip(*grow)).astype(f32), at), k)
    return c


def face(at, size, turn, seed, beard=False, stepsize=0.0042):
    """A carved head: calm, eyes closed. Gives its clay, so that a hood or a crown can be put over it."""
    s = size
    c = Stone((at[0] - 0.19 * s, at[1] - 0.20 * s, at[2] - 0.24 * s), (at[0] + 0.19 * s, at[1] + 0.19 * s, at[2] + 0.22 * s), stepsize)
    m = Matrix.Translation(at) @ turn @ Matrix.Scale(s, 4)
    q = lambda x, y, z: tuple(m @ Vector((x, y, z)))
    b = lambda p, r, t=None: c.ball(q(*p), tuple(v * s for v in r), turn @ t if t else turn)
    c.add(b((0, 0.012, 0.030), (0.078, 0.098, 0.098)))
    c.add(b((0, -0.022, -0.040), (0.060, 0.070, 0.082)), 0.03 * s)
    c.add(b((0, -0.068, -0.098), (0.026, 0.024, 0.022)), 0.02 * s)
    c.add(c.limb(q(0, -0.086, 0.030), q(0, -0.110, -0.024), 0.0095 * s, 0.0145 * s), 0.012 * s)
    for t in (-1, 1):
        c.cut(b((t * 0.032, -0.100, 0.018), (0.022, 0.020, 0.0135)), 0.012 * s)
        c.add(b((t * 0.032, -0.078, 0.013), (0.0165, 0.016, 0.0105)), 0.003 * s)
        c.add(c.limb(q(t * 0.010, -0.092, 0.042), q(t * 0.054, -0.072, 0.036), 0.0075 * s), 0.012 * s)
        c.add(b((t * 0.044, -0.062, -0.022), (0.020, 0.020, 0.018)), 0.02 * s)
        c.add(b((t * 0.010, -0.106, -0.028), (0.0075, 0.008, 0.006)), 0.005 * s)
    c.add(b((0, -0.090, -0.054), (0.021, 0.011, 0.0055)), 0.005 * s)
    c.add(b((0, -0.088, -0.066), (0.018, 0.011, 0.0065)), 0.005 * s)
    c.cut(b((0, -0.104, -0.0600), (0.021, 0.013, 0.0016)), 0.002 * s)
    if beard:
        c.add(b((0, -0.062, -0.120), (0.046, 0.036, 0.062)), 0.025 * s)
        c.ages()
        x, y, z = c.local(at, turn)
        c.d = c.d + 0.0032 * s * np.sin(x / s * 260 + 6 * np.sin(z / s * 40)) * step(-0.070 * s, -0.095 * s, z)
    c.add(c.limb(q(0, 0.018, -0.07), q(0, 0.032, -0.20), 0.052 * s, 0.060 * s), 0.02 * s)
    return c, m


def hand(c, wrist, way, palm, size=1.0, curl=0.0, spread=0.004, k=0.006):
    """A hand of five fingers: where the wrist is, where the fingers point, where the palm looks. `curl` closes it."""
    w, p = Vector(way).normalized(), Vector(palm)
    p = (p - w * p.dot(w)).normalized()
    s = w.cross(p)
    at = Vector(wrist)
    k0 = at + w * 0.050 * size
    m = Matrix((s, p, w)).transposed().to_4x4()
    d = c.ball(tuple(k0), (0.040 * size, 0.017 * size, 0.050 * size), m)
    c.add(d, k)
    for i in range(4):
        x = (i - 1.5) * 0.0195 * size
        a = at + w * (0.088 - 0.004 * abs(i - 1.3)) * size + s * x
        n = (0.040, 0.046, 0.043, 0.034)[i] * size
        t = curl
        pts = [a]
        for j in range(2):
            t += curl
            d_ = w * math.cos(t) + p * math.sin(t) + s * (i - 1.5) * spread * 8
            pts.append(pts[-1] + d_ * n * (1.0 if j == 0 else 0.85))
        c.add(c.string([tuple(v) for v in pts], [0.0105 * size, 0.0098 * size, 0.0080 * size]), k * 0.5)
    a = at + w * 0.030 * size + s * 0.034 * size
    b = a + (w * 0.8 + s * 0.45 + p * (0.25 + curl)).normalized() * 0.040 * size
    e = b + (w + p * (0.2 + curl)).normalized() * 0.032 * size
    c.add(c.string([tuple(a), tuple(b), tuple(e)], [0.014 * size, 0.0115 * size, 0.009 * size]), k)
    return c


def hood(c, m, s, open_=0.074, seed=1, drop=0.05):
    """Cloth over a head, open in front."""
    q = lambda x, y, z: tuple(m @ Vector((x, y, z)))
    r = m.to_3x3().normalized().to_4x4()
    b = lambda p, v: c.ball(q(*p), tuple(e * s for e in v), r)
    d = np.minimum(b((0, 0.020, 0.018), (0.106, 0.128, 0.134)), b((0, 0.052, -0.060), (0.112, 0.112, 0.150)))
    x, y, z = c.local(q(0, 0, 0), r)
    x, y, z = x / s, y / s, z / s
    d = d + 0.0055 * s * np.sin(9 * np.arctan2(x, -(y - 0.03)) * 0.5 + 24 * z)
    hollow = np.maximum(np.sqrt((x / open_) ** 2 + ((z + 0.028) / (open_ * 1.62)) ** 2) - 1, y - 0.03) * open_ * s
    return np.maximum(d, -hollow)


def dressed(c, name, seed, weight=1.0):
    c.chipped(0.012, 0.42, seed, 0.15)
    c.weathered(0.0028, 0.10, seed + 1)
    c.cracked(0.6, 0.003, 0.02, seed + 2, 0.22)
    return c.body(TRIM, weight, True, lump=(0.004, 0.012))


def console_(seed):
    """What a statue stands on."""
    c = Stone((-0.40, -0.36, 0), (0.40, 0.36, 0.21), 0.008)
    c.add(turned(c, [(-0.02, 0.33), (0.05, 0.33), (0.06, 0.30), (0.10, 0.27), (0.14, 0.29), (0.15, 0.325), (0.19, 0.33)], shape=eight))
    c.chipped(0.028, 0.6, seed, 0.2)
    c.weathered(0.004, 0.14, seed + 1)
    return c.body(TRIM, 0.6)


G = 0.19


def keeper():
    """Hooded, an old book against the chest, the other hand gathers the cloak."""
    c = Stone((-0.42, -0.36, G - 0.02), (0.42, 0.34, 1.80), 0.0066)
    cloth = folds(3, 13, 0.040)
    robe(c, [(G - 0.03, 0.300), (G + 0.10, 0.275), (0.75, 0.205), (1.14, 0.168), (1.40, 0.180), (1.56, 0.130), (1.66, 0.075)], 0.80, cloth, [(0.1, 1.0), (0.8, 0.75), (1.15, 0.30), (1.4, 0.10)])
    c.add(c.limb((-0.17, 0.0, 1.52), (0.17, 0.0, 1.52), 0.085), 0.08)
    # Over it a cloak: drawn from the left shoulder across to the right hip.
    r, a = polar(c, (0, 0.01))
    over = c.round([G + 0.06, 0.5, 1.0, 1.3, 1.52, 1.64], [0.335, 0.285, 0.232, 0.222, 0.200, 0.110], 0.86, lambda t, z: folds(8, 11, 0.044, 1.4)(t, z) * np.interp(z, [0.2, 1.0, 1.5], [1, 0.75, 0.25]).astype(f32), (0, 0.012))
    edge = c.x * 0.86 - (c.z - 1.06) * 0.42 - 0.02 + 0.02 * np.sin(c.z * 21)
    front = np.where(c.y < 0.05, edge, -1)
    c.add(np.maximum(over, front), 0.004)
    # The fold it makes there, thick as a rope.
    for i, (o, w) in enumerate(((0.0, 0.030), (0.045, 0.022), (0.085, 0.017))):
        pts = [(0.19, -0.13, 1.47 - o), (0.12, -0.198, 1.24 - o), (0.02, -0.215, 1.06 - o * 1.1), (-0.12, -0.195, 0.80 - o * 1.2), (-0.20, -0.12, 0.62 - o)]
        c.add(c.string(pts, [w * 0.7, w, w, w, w * 0.6]), 0.02)
    # Arms.
    c.add(c.string([(-0.215, 0.0, 1.49), (-0.255, -0.05, 1.20), (-0.085, -0.225, 1.19)], [0.080, 0.075, 0.052]), 0.03)
    c.add(c.string([(0.215, 0.0, 1.49), (0.265, -0.04, 1.20), (0.105, -0.225, 1.30)], [0.080, 0.078, 0.050]), 0.03)
    c.add(c.string([(-0.15, -0.16, 1.17), (-0.20, -0.13, 1.03), (-0.21, -0.10, 0.90)], [0.050, 0.046, 0.018]), 0.025)
    c.add(c.string([(0.19, -0.15, 1.20), (0.23, -0.12, 1.06), (0.235, -0.09, 0.95)], [0.055, 0.046, 0.018]), 0.025)
    body = dressed(c, 'robe', 301)
    h = Stone((-0.20, -0.34, 1.10), (0.20, -0.10, 1.46), 0.0042)
    t = euler(-14, 0, 9)
    h.add(h.box((-0.005, -0.243, 1.265), (0.080, 0.020, 0.105), t, 0.006))
    h.cut(np.maximum(h.box((-0.005, -0.243, 1.265), (0.2, 0.013, 0.098), t), -(h.box((-0.005, -0.243, 1.265), (0.074, 0.03, 0.098), t))))
    hand(h, (-0.105, -0.235, 1.175), (0.86, -0.25, 0.45), (0.1, 1, 0.1), 1.0, 0.30)
    hand(h, (0.115, -0.235, 1.315), (-0.75, -0.42, -0.25), (0.0, 0.9, -0.3), 1.0, 0.55)
    hands = dressed(h, 'hands', 304, 1.6)
    f, m = face((0.0, -0.045, 1.735), 0.98, euler(12, 0, 6), 1, beard=True)
    head = dressed(f, 'face', 306, 1.8)
    q = Stone((-0.20, -0.24, 1.44), (0.20, 0.22, 1.95), 0.0052)
    q.add(hood(q, m, 0.98))
    q.add(np.maximum(q.round([1.46, 1.56, 1.66], [0.185, 0.150, 0.10], 0.92, folds(5, 9, 0.022), (0, 0.0)), q.z - 1.66), 0.03)
    return Model('keeper', [console_(300), body, hands, head, dressed(q, 'hood', 308, 1.3)], (9000, 2000, 420), 1024, far=0.5)


def mourner():
    """Bowed, palms together, wide sleeves hang down."""
    c = Stone((-0.40, -0.40, G - 0.02), (0.40, 0.34, 1.72), 0.0066)
    cloth = folds(17, 15, 0.042)
    robe(c, [(G - 0.03, 0.315), (G + 0.08, 0.285), (0.70, 0.205), (1.10, 0.160), (1.36, 0.172), (1.52, 0.125), (1.62, 0.070)], 0.82, cloth, [(0.1, 1.0), (0.8, 0.8), (1.12, 0.28), (1.4, 0.10)])
    c.add(c.limb((-0.165, 0.0, 1.47), (0.165, 0.0, 1.47), 0.085), 0.08)
    over = c.round([G + 0.02, 0.5, 1.0, 1.3, 1.48, 1.60], [0.345, 0.285, 0.225, 0.215, 0.195, 0.10], 0.90, lambda t, z: folds(21, 12, 0.046, 0.8)(t, z) * np.interp(z, [0.2, 1.0, 1.5], [1, 0.7, 0.2]).astype(f32), (0, 0.02))
    gap = 0.045 + 0.10 * np.clip((1.30 - c.z) / 1.1, 0, 1) + 0.012 * np.sin(c.z * 17)
    c.add(np.maximum(over, np.where(c.y < 0.06, gap - np.abs(c.x), -1)), 0.004)
    # A cord around the waist with its ends.
    c.add(c.string([(0.012, -0.175, 1.07), (0.026, -0.205, 0.90), (0.020, -0.225, 0.66)], [0.013, 0.012, 0.012]), 0.004)
    c.add(c.string([(-0.012, -0.175, 1.07), (-0.030, -0.205, 0.94), (-0.034, -0.222, 0.76)], [0.013, 0.012, 0.012]), 0.004)
    for x, z in ((0.020, 0.645), (-0.034, 0.745)):
        c.add(c.ball((x, -0.226, z), (0.018, 0.018, 0.030)), 0.004)
    for s in (-1, 1):
        c.add(c.string([(s * 0.205, 0.0, 1.44), (s * 0.245, -0.055, 1.16), (s * 0.055, -0.250, 1.245)], [0.082, 0.078, 0.050]), 0.03)
        # The sleeve hangs from the wrist to the thigh.
        for t in np.linspace(0, 1, 7):
            x, y, z = s * (0.060 + 0.150 * t), -0.245 + 0.150 * t, 1.235 - 0.060 * t
            low = 0.86 - 0.05 * math.sin(t * 3.1) + 0.08 * t
            c.add(c.limb((x, y, z), (x + s * 0.012, y + 0.02, low), 0.034, 0.012 + 0.010 * (1 - t)), 0.022)
    body = dressed(c, 'robe', 321)
    h = Stone((-0.09, -0.38, 1.18), (0.09, -0.18, 1.52), 0.0040)
    for s in (-1, 1):
        hand(h, (s * 0.021, -0.262, 1.262), (-s * 0.05, -0.16, 1.0), (-s, 0, 0), 1.0, 0.02, 0.0)
    hands = dressed(h, 'hands', 324, 1.6)
    f, m = face((0.0, -0.085, 1.655), 0.96, euler(31, 0, 0), 2)
    head = dressed(f, 'face', 326, 1.7)
    q = Stone((-0.20, -0.29, 1.36), (0.20, 0.22, 1.90), 0.0052)
    q.add(hood(q, m, 1.0, 0.070))
    q.add(np.maximum(q.round([1.40, 1.50, 1.62], [0.185, 0.150, 0.09], 0.95, folds(25, 9, 0.024), (0, 0.0)), q.z - 1.62), 0.03)
    return Model('mourner', [console_(320), body, hands, head, dressed(q, 'hood', 328, 1.3)], (9000, 2000, 420), 1024, far=0.5)


def warden():
    """In old armour, both hands on the pommel of a great sword that stands before the feet."""
    c = Stone((-0.44, -0.40, G - 0.02), (0.44, 0.36, 1.78), 0.0066)
    # A long coat split in front, legs behind it.
    cloth = folds(31, 12, 0.036)
    robe(c, [(0.42, 0.275), (0.55, 0.262), (0.90, 0.205), (1.05, 0.172)], 0.80, cloth, [(0.4, 1.0), (0.9, 0.6), (1.05, 0.1)])
    gap = 0.020 + 0.11 * np.clip((1.00 - c.z) / 0.6, 0, 1)
    c.cut(np.maximum(np.maximum(np.abs(c.x) - gap, c.y + 0.02), c.z - 1.0))
    c.keep(0.40 + 0.03 * np.sin(np.arctan2(c.y, c.x) * 9) - c.z)
    for s in (-1, 1):
        c.add(c.string([(s * 0.095, 0.0, 1.0), (s * 0.105, -0.030, 0.62), (s * 0.115, 0.0, 0.28)], [0.095, 0.070, 0.055]), 0.0)
        c.add(c.ball((s * 0.106, -0.055, 0.645), (0.062, 0.050, 0.070)), 0.008)
        for z, r in ((0.58, 0.079), (0.48, 0.076), (0.38, 0.071)):
            c.add(c.ring((s * 0.110, -0.012, z), r - 0.008, 0.011), 0.006)
        c.add(c.limb((s * 0.115, 0.03, G + 0.045), (s * 0.150, -0.150, G + 0.035), 0.055, 0.040), 0.02)
    # Breast and belly.
    c.add(c.round([1.00, 1.08, 1.22, 1.40, 1.52, 1.58], [0.172, 0.160, 0.196, 0.216, 0.180, 0.10], 0.76), 0.01)
    c.add(c.limb((0, -0.150, 1.12), (0, -0.166, 1.42), 0.016, 0.022), 0.03)
    for z in (1.045, 1.10, 1.155):
        c.add(np.maximum(np.abs(c.round([0.9, 1.3], [0.186, 0.186], 0.80)) - 0.010, np.abs(c.z - z) - 0.020), 0.006)
    c.add(c.ring((0, 0, 0.985), 0.190, 0.022, wide=0.82), 0.006)
    # Shoulders in four plates.
    for s in (-1, 1):
        for i in range(4):
            t = i / 3
            m = euler(0, s * (18 + 26 * t), 0)
            c.add(np.maximum(c.ball((s * (0.225 + 0.020 * t), 0.0, 1.475 - 0.060 * i), (0.105 - 0.008 * i, 0.120 - 0.007 * i, 0.075), m), (1.455 - 0.062 * i) - c.z), 0.004)
        c.add(c.string([(s * 0.250, 0.0, 1.42), (s * 0.275, -0.055, 1.17), (s * 0.050, -0.285, 1.115)], [0.066, 0.062, 0.046]), 0.012)
        c.add(c.ball((s * 0.278, -0.040, 1.170), (0.052, 0.064, 0.058)), 0.006)
        c.add(c.limb((s * 0.13, -0.205, 1.14), (s * 0.060, -0.280, 1.12), 0.058, 0.064), 0.008)
    body = dressed(c, 'armour', 341)
    k = Stone((-0.44, -0.10, G - 0.02), (0.44, 0.40, 1.62), 0.0072)
    over = np.abs(k.round([G, 0.5, 1.0, 1.4, 1.54], [0.375, 0.330, 0.280, 0.255, 0.185], 0.92, lambda t, z: folds(37, 11, 0.055, 0.8)(t, z) * np.interp(z, [0.2, 1.0, 1.5], [1, 0.7, 0.3]).astype(f32), (0, 0.02))) - 0.016
    k.add(np.maximum(np.maximum(over, 0.03 - k.y), np.maximum(k.z - 1.55, G - 0.005 - k.z)))
    cloak = dressed(k, 'cloak', 345, 0.9)
    # The sword: its guard hangs down like two horns.
    w = Stone((-0.20, -0.40, G - 0.02), (0.20, -0.22, 1.24), 0.0045)
    y = -0.318
    blade = np.maximum(np.abs(w.x) - np.interp(w.z, [G, G + 0.09, 0.90], [0.004, 0.036, 0.046]).astype(f32), np.abs(w.y - y) - 0.013 * np.clip(1.25 - np.abs(w.x) / 0.05, 0.15, 1) + 0.004 * (np.abs(w.x) < 0.010))
    w.add(np.maximum(blade, np.maximum(G - w.z, w.z - 0.92)))
    for s in (-1, 1):
        w.add(w.string([(0, y, 0.925), (s * 0.070, y, 0.930), (s * 0.120, y, 0.895), (s * 0.135, y, 0.850)], [0.022, 0.018, 0.015, 0.011]), 0.006)
    w.add(w.limb((0, y, 0.93), (0, y, 1.13), 0.017), 0.004)
    w.add(w.ball((0, y, 1.165), (0.036, 0.030, 0.034)), 0.004)
    for z in np.arange(0.965, 1.05, 0.020):
        w.add(w.ring((0, y, z), 0.016, 0.0045), 0.002)
    hand(w, (0.075, -0.292, 1.135), (-0.95, -0.22, 0.08), (0.0, 0.55, -1), 1.05, 0.62)
    hand(w, (-0.080, -0.288, 1.100), (0.95, -0.25, 0.05), (0.0, 0.65, -0.7), 1.05, 0.70)
    sword = dressed(w, 'sword', 348, 1.4)
    f, m = face((0.0, -0.030, 1.720), 0.98, euler(9, 0, 0), 3, beard=True)
    head = dressed(f, 'face', 349, 1.5)
    q = Stone((-0.19, -0.20, 1.44), (0.19, 0.20, 1.98), 0.0048)
    p = lambda x, y, z: tuple(m @ Vector((x, y, z)))
    r = m.to_3x3().normalized().to_4x4()
    # Mail down to the shoulders, an open helmet with a crest.
    helm = q.ball(p(0, 0.014, 0.048), (0.100, 0.122, 0.128), r)
    x, yy, z = q.local(p(0, 0, 0), r)
    helm = np.maximum(helm, -(np.maximum(np.sqrt((x / 0.064) ** 2 + ((z + 0.030) / 0.092) ** 2) - 1, yy - 0.0) * 0.06))
    q.add(np.maximum(helm, -0.085 - z))
    q.add(np.maximum(np.maximum(np.abs(x) - 0.010, q.ball(p(0, 0.014, 0.050), (0.150, 0.146, 0.156), r)), 0.052 - z), 0.006)
    q.add(np.maximum(np.maximum(np.abs(z - 0.052) - 0.012, q.ball(p(0, 0.014, 0.048), (0.108, 0.130, 0.140), r)), -0.2 - yy), 0.004)
    mail = q.round([1.46, 1.54, 1.62, 1.72], [0.190, 0.160, 0.118, 0.104], 0.95, None, (0, 0.0))
    mail = mail + 0.0030 * np.sin(q.z * 420) * np.sin(np.arctan2(q.y, q.x) * 44)
    q.add(np.maximum(np.maximum(mail, q.z - 1.74), -(np.maximum(np.sqrt((x / 0.062) ** 2 + ((z + 0.030) / 0.100) ** 2) - 1, yy + 0.02) * 0.06)), 0.006)
    return Model('warden', [console_(340), body, cloak, sword, head, dressed(q, 'helm', 351, 1.3)], (9500, 2100, 440), 1024, far=0.5)


# ---------------------------------------------------------------- balustrades

RAIL = 0.96


def baluster(c, x, foot=0.16, top=0.80, fat=1.0):
    h = top - foot
    v = lambda t, r: (foot + t * h, r * fat)
    line = [v(0.12, 0.052), v(0.15, 0.075), v(0.19, 0.052), v(0.24, 0.050), v(0.36, 0.092), v(0.44, 0.098), v(0.52, 0.086), v(0.70, 0.046), v(0.77, 0.042), v(0.80, 0.066), v(0.83, 0.066), v(0.86, 0.046), v(0.90, 0.055)]
    c.add(turned(c, line, (x, 0)))
    for z in (foot + 0.055 * h, top - 0.050 * h):
        c.add(c.box((x, 0, z), (0.088 * fat, 0.088 * fat, 0.055 * h), soft=0.004), 0.003)


def moulded(c, x0, x1, z0, z1, y, seed=0):
    """A rail with a hollow below its edge."""
    m, h = (x0 + x1) / 2, (x1 - x0) / 2
    c.add(c.box((m, 0, (z0 + z1) / 2 + (z1 - z0) * 0.18), (h, y, (z1 - z0) * 0.32), soft=0.012))
    c.add(c.box((m, 0, z0 + (z1 - z0) * 0.22), (h, y - 0.045, (z1 - z0) * 0.24), soft=0.006), 0.004)


def aged(c, seed, chips=0.045, much=0.65, crack=0.36):
    c.chipped(chips, much, seed, 0.26)
    c.chipped(0.016, 0.72, seed + 1, 0.11)
    c.weathered(0.005, 0.18, seed + 2)
    c.cracked(0.8, 0.0042, 0.03, seed + 3, crack)
    return c


def balustrade():
    """Two metres of it, 0.96 high."""
    c = Stone((-1.02, -0.26, 0), (1.02, 0.26, 1.0), 0.0088)
    moulded(c, -1.0, 1.0, 0.80, RAIL, 0.205)
    c.add(c.box((0, 0, 0.075), (1.0, 0.19, 0.085), soft=0.012))
    c.add(c.box((0, 0, 0.145), (1.0, 0.145, 0.02), soft=0.005), 0.004)
    for i in range(6):
        baluster(c, -0.835 + i * 0.334)
    joint(c, np.where(c.z > 0.79, c.x - 0.17, np.where(c.z < 0.16, c.x + 0.33, 9)), 0.005, 0.03)
    aged(c, 401)
    return Model('balustrade', [c.body(TRIM, 1.0)], (6200, 1500, 300), 512)


def balustrade_broken():
    c = Stone((-1.02, -0.34, 0), (1.02, 0.62, 1.0), 0.0095)
    c.add(c.box((-0.63, 0, 0.88), (0.39, 0.205, 0.08), soft=0.012))
    c.broken(411, 0.3, ((-0.36, 0, 0.88), (1, 0.3, 0.2)), 0.09)
    c.add(c.box((0, 0, 0.075), (1.0, 0.19, 0.085), soft=0.012))
    for i in (0, 1):
        baluster(c, -0.835 + i * 0.334)
    stub = Stone((-1.02, -0.34, 0), (1.02, 0.62, 1.0), 0.0095)
    for i, h in ((2, 0.62), (3, 0.36), (5, 0.30)):
        q = Stone((-1.02, -0.34, 0), (1.02, 0.62, 1.0), 0.0095)
        baluster(q, -0.835 + i * 0.334)
        q.broken(415 + i, 0.16, ((-0.835 + i * 0.334, 0, h), (0.4, 0.2, 1)), 0.05)
        stub.add(q.d)
    c.add(stub.d)
    c.broken(419, 0.3, ((0.80, 0, 0.05), (1, 0.2, 0.9)), 0.06)
    # What fell off lies behind it.
    c.add(c.box((0.30, 0.42, 0.105), (0.30, 0.09, 0.17), euler(12, 4, 24), 0.012))
    c.add(c.box((-0.42, 0.44, 0.07), (0.10, 0.10, 0.07), euler(8, 14, 40), 0.01))
    c.add(c.string([(-0.10, 0.36, 0.055), (0.02, 0.50, 0.085), (0.06, 0.56, 0.06)], [0.05, 0.095, 0.05]))
    aged(c, 421, 0.05, 0.75, 0.45)
    c.keep(-c.z - 0.0)
    return Model('balustrade-broken', [c.body(TRIM, 1.0)], (6200, 1500, 300), 512)


def post():
    """Where a balustrade ends or turns."""
    c = Stone((-0.34, -0.34, 0), (0.34, 0.34, 1.02), 0.0088)
    c.add(c.box((0, 0, 0.11), (0.29, 0.29, 0.12), soft=0.012))
    c.add(c.box((0, 0, 0.55), (0.225, 0.225, 0.50), soft=0.010))
    c.add(c.box((0, 0, 0.245), (0.255, 0.255, 0.03), soft=0.008), 0.006)
    c.add(c.box((0, 0, 0.985), (0.255, 0.255, 0.03), soft=0.008), 0.006)
    for s in (-1, 1):
        c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.145, np.abs(c.z - 0.61) - 0.265), 0.200 - s * c.y), 0.012)
        c.cut(np.maximum(np.maximum(np.abs(c.y) - 0.145, np.abs(c.z - 0.61) - 0.265), 0.200 - s * c.x), 0.012)
    aged(c, 431)
    lid = Stone((-0.40, -0.40, 0.99), (0.40, 0.40, 1.28), 0.0088)
    lid.add(lid.box((0, 0, 1.065), (0.335, 0.335, 0.055), soft=0.012))
    # A flat pyramid on it, its point broken off.
    k = np.maximum(np.abs(lid.x), np.abs(lid.y))
    lid.add(np.maximum(np.maximum(k * 0.42 + (lid.z - 1.12) - 0.115, lid.z - 1.205), 1.08 - lid.z) * 0.92, 0.004)
    aged(lid, 436, 0.05, 0.75)
    return Model('post', [c.body(TRIM, 1.0), lid.body(TRIM, 1.1)], (3200, 800, 180), 512)


def stairrail():
    """Two metres of a rail on little arches, for stairs too: the game slants it."""
    c = Stone((-1.02, -0.24, 0), (1.02, 0.24, 1.02), 0.0092)
    c.add(c.box((0, 0, 0.90), (1.0, 0.20, 0.075), soft=0.02))
    c.add(c.box((0, 0, 0.805), (1.0, 0.145, 0.035), soft=0.01), 0.006)
    c.add(c.box((0, 0, 0.075), (1.0, 0.185, 0.085), soft=0.012))
    c.add(c.box((0, 0, 0.60), (1.0, 0.075, 0.20)))
    x = np.mod(c.x, 0.5) - 0.25
    o = lancet(x, c.z, 0.175, 0.50, 0.225)
    c.cut(np.maximum(o, 0.16 - c.z))
    c.add(np.maximum(np.maximum(np.abs(o - 0.030) - 0.018, np.abs(c.y) - 0.100), 0.50 - c.z), 0.006)
    # Three lobes in each of them.
    for i in range(5):
        baluster_x = -1.0 + i * 0.5
        c.add(turned(c, [(0.15, 0.10), (0.20, 0.10), (0.205, 0.075), (0.24, 0.085), (0.26, 0.055), (0.44, 0.052), (0.455, 0.07), (0.47, 0.055), (0.53, 0.095), (0.535, 0.105), (0.565, 0.105)], (baluster_x, 0)), 0.004)
    c.keep(np.abs(c.x) - 1.0)
    aged(c, 441)
    return Model('stairrail', [c.body(TRIM, 1.0)], (6200, 1500, 300), 512)


# ---------------------------------------------------------------- tombs

def chest_(seed, x=1.12, y=0.50, h=0.78):
    """The box of a sarcophagus: a stepped foot, corner shafts, a row of little pointed fields."""
    c = Stone((-x - 0.16, -y - 0.16, 0), (x + 0.16, y + 0.16, h + 0.04), 0.0105)
    c.add(c.box((0, 0, 0.065), (x + 0.10, y + 0.10, 0.075), soft=0.012))
    c.add(c.box((0, 0, 0.165), (x + 0.045, y + 0.045, 0.035), soft=0.012), 0.006)
    c.add(c.box((0, 0, h / 2 + 0.05), (x - 0.02, y - 0.02, h / 2 - 0.05), soft=0.008))
    c.add(c.box((0, 0, h - 0.035), (x + 0.03, y + 0.03, 0.035), soft=0.01), 0.008)
    for s, t in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        c.add(turned(c, [(0.19, 0.085), (0.23, 0.09), (0.25, 0.06), (h - 0.14, 0.06), (h - 0.12, 0.08), (h - 0.07, 0.09)], (s * (x - 0.03), t * (y - 0.03))), 0.004)
    n = 5
    w = (2 * x - 0.22) / n
    u = np.mod(c.x + x - 0.11, w) - w / 2
    o = lancet(u, c.z, w * 0.36, h * 0.52, h * 0.24)
    o = np.maximum(o, np.maximum(0.25 - c.z, np.abs(c.x) - x + 0.12))
    c.cut(np.maximum(o, y - 0.060 - np.abs(c.y)), 0.010)
    c.add(np.maximum(np.maximum(np.abs(o - 0.018) - 0.011, np.abs(c.y) - y - 0.002), np.maximum(0.24 - c.z, np.abs(c.x) - x + 0.09)), 0.006)
    # A carved flower in each field.
    a = np.arctan2(c.z - h * 0.50, u)
    r = np.sqrt((c.z - h * 0.50) ** 2 + u * u)
    c.add(np.maximum(np.maximum(r - 0.075 - 0.020 * np.cos(4 * a), np.abs(c.y) - y + 0.030 - 0.02 * np.cos(r * 40)), np.abs(c.x) - x + 0.12), 0.008)
    v = lancet(c.y, c.z, y * 0.52, h * 0.52, h * 0.24)
    c.cut(np.maximum(np.maximum(v, 0.25 - c.z), x - 0.060 - np.abs(c.x)), 0.010)
    return c


def lid_(x, y, z0, h, turn=None, at=(0, 0)):
    c = Stone((at[0] - x - 0.35, at[1] - y - 0.35, z0 - 0.35), (at[0] + x + 0.35, at[1] + y + 0.35, z0 + h + 0.12), 0.0105)
    lx, ly, lz = c.local((at[0], at[1], z0), turn)
    q = np.maximum(np.maximum(np.abs(lx) - x, np.abs(ly) - y), np.abs(lz - 0.055) - 0.055)
    c.add(q)
    # Four slopes that meet in a ridge.
    roof = np.maximum((np.abs(ly) - y + 0.05) * 0.50, (np.abs(lx) - x + 0.05) * 0.56) + (lz - 0.11) * 0.84
    c.add(np.maximum(np.maximum(roof, lz - h), -lz), 0.004)
    c.add(np.maximum(np.maximum(np.abs(ly) - 0.032, np.abs(lx) - x + y * 0.98 - 0.02), np.abs(lz - h + 0.02) - 0.034), 0.012)
    for s, t in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        a, b = Vector((s * (x - 0.05), t * (y - 0.05), 0.125)), Vector((s * (x - y + 0.02), 0, h - 0.015))
        m = Matrix.Translation((at[0], at[1], z0)) @ (turn or Matrix.Identity(4))
        c.add(c.limb(tuple(m @ a), tuple(m @ b), 0.026), 0.012)
    c.cut(np.maximum(np.maximum(np.abs(lx) - x + 0.12, np.abs(ly) - y + 0.12), lz - 0.05))
    return c


def tomb():
    a = aged(chest_(501), 501, 0.045, 0.6)
    b = aged(lid_(1.22, 0.60, 0.775, 0.36), 511, 0.026, 0.45, 0.45)
    return Model('tomb', [a.body(TRIM, 1.0), b.body(TRIM, 1.0)], (7600, 1800, 360), 1024)


def tomb_open():
    """Somebody has pushed the lid aside, or it was pushed from within."""
    c = chest_(521)
    c.cut(c.box((0, 0, 0.70), (0.98, 0.36, 0.46)), 0.004)
    aged(c, 521, 0.05, 0.7, 0.5)
    turn = euler(0, 0, 13)
    b = lid_(1.22, 0.60, 0.785, 0.36, turn, (0.10, 0.30))
    m = turn @ Vector((1, 0.15, 0))
    b.broken(533, 0.4, ((0.45, 0.30, 0.9), (m.x, m.y, 0.25)), 0.12)
    aged(b, 531, 0.028, 0.5, 0.5)
    # The broken end leans on the foot of the chest.
    k2 = Stone((-0.1, 0.45, 0), (1.5, 1.35, 0.75), 0.0115)
    t = euler(-58, 7, 24)
    x, y, z = k2.local((0.92, 0.80, 0.30), t)
    roof = np.maximum((np.abs(y) - 0.42) * 0.5, (x - 0.46) * 0.56) + (z - 0.06) * 0.84
    k2.add(np.maximum(np.maximum(np.maximum(np.abs(y) - 0.44, np.abs(x) - 0.48), -z - 0.05), np.maximum(roof, z - 0.22)))
    k2.broken(541, 0.3, ((0.55, 0.80, 0.3), (-1, 0.2, 0.1)), 0.10)
    k2.keep(-k2.z)
    aged(k2, 542, 0.028, 0.5, 0.4)
    d = Stone((-1.0, -0.40, 0.20), (1.0, 0.40, 0.36), 0.02)
    d.add(d.box((0, 0, 0.27), (0.97, 0.35, 0.03)))
    return Model('tomb-open', [c.body(TRIM, 1.0), b.body(TRIM, 0.9), k2.body(TRIM, 0.8), d.body(DARK, 0.05)], (8200, 1900, 400), 1024)


ALL = {'column': column, 'corner': corner, 'pillar': pillar, 'shaft': shaft_free, 'halfshaft': shaft_wall, 'crown': crown_free, 'halfcrown': crown_wall,
       'arch': arch, 'archbroken': archbroken, 'niche': niche,
       'balustrade': balustrade, 'balustrade-broken': balustrade_broken, 'post': post, 'stairrail': stairrail, 'tomb': tomb, 'tomb-open': tomb_open}
