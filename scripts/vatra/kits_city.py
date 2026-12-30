"""What is left of a city and of its water works: fluted columns, an aqueduct, roofs of clay tiles, doors, a fountain, walls that end in steps."""
import math

import numpy as np

from kits_core import DARK, IRON, PI, ROUGH, TRIM, WOOD, Model, Stone, attic, joint, lancet, ngon, spokes, step, turned
from kits_crypt import aged
from sculpt import Clay, euler, f32


# ---------------------------------------------------------------- masonry

def near(c, at, half, more=0.16):
    """A window in a block of clay, so that a wall of three hundred stones does not take an hour."""
    cut = tuple(slice(max(0, int((a - h - more - lo) / c.step)), max(1, int((a + h + more - lo) / c.step) + 2)) for a, h, lo in zip(at, half, c.lo))
    q = Clay.__new__(Clay)
    q.step, q.lo = c.step, None
    q.x, q.y, q.z, q.d = c.x[cut], c.y[cut], c.z[cut], c.d[cut]
    return q, cut


def masonry(c, lo, hi, y0, y1, keep, seed, course=(0.28, 0.44), long=(0.42, 0.95), out=0.020, gap=0.006, soft=0.020, turn=False):
    """A wall of hewn stones from (x, z) `lo` to `hi`, y0 to y1 deep. `keep(x, z, r)` says of the middle of a stone whether it is still there. `turn`: it runs along y."""
    r = np.random.default_rng(seed)
    thick = y1 - y0
    z, n = lo[1], 0
    while z < hi[1] - 0.03:
        h = r.uniform(*course)
        if hi[1] - z - h < course[0] * 0.7:
            h = hi[1] - z
        rows = [(y0, y1)]
        if thick > 0.62:
            m = y0 + thick * r.uniform(0.42, 0.58)
            rows = [(y0, m), (m, y1)]
        for a, b in rows:
            # Long and short in turn at the ends: that holds a corner together.
            x = lo[0]
            first = True
            while x < hi[0] - 0.02:
                w = r.uniform(*long)
                if first:
                    w = long[1] * 0.9 if n % 2 else long[0] * 1.05
                    first = False
                if hi[0] - x - w < long[0] * 0.8:
                    w = hi[0] - x
                mx, mz = x + w / 2, z + h / 2
                if keep(mx, mz, r):
                    e = r.uniform(-0.3, 1) * out
                    at = [mx, (a + b) / 2 + (-e if a == y0 else e) * 0.5, mz]
                    half = [w / 2 - gap, (b - a) / 2 + e * 0.5 - (0.0 if len(rows) == 1 else gap * 0.5), h / 2 - gap]
                    core = [w / 2 + 0.012, (b - a) / 2 - 0.030, h / 2 + 0.012]
                    mid = [mx, (a + b) / 2, mz]
                    if turn:
                        at, half, core, mid = [[v[1], v[0], v[2]] for v in (at, half, core, mid)]
                    q, cut = near(c, at, half)
                    t = euler(r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), r.uniform(-0.6, 0.6))
                    d = np.minimum(q.box(at, half, t, soft), q.box(mid, core, None, 0.01))
                    c.d[cut] = np.minimum(q.d, d)
                x += w
        z += h
        n += 1


def ragged(seed, line, wild=0.35):
    """The upper edge of a ruin: `line` is a list of (x, height). Stones above it are gone, and near it some of them."""
    xs, zs = zip(*line)
    return lambda x, z, r: z < np.interp(x, xs, zs) + r.uniform(-1, 1) * wild * 0.5


def worn(c, seed, chips=0.05, much=0.6, crack=0.3):
    c.chipped(chips, much, seed, 0.34)
    c.chipped(max(0.018, c.step * 1.6), 0.7, seed + 1, 0.14)
    c.weathered(0.008, 0.22, seed + 2)
    c.cracked(1.1, max(0.005, c.step * 0.45), 0.04, seed + 3, crack)
    return c


# ---------------------------------------------------------------- columns

def fluting(c, r0, r1, z0, z1, n=20):
    """A shaft with hollows, a little fatter in its lower third."""
    t = np.clip((c.z - z0) / (z1 - z0), 0, 1)
    r = r0 + (r1 - r0) * t + 0.012 * np.sin(t * PI * 0.9)
    q, a = np.hypot(c.x, c.y), np.arctan2(c.y, c.x)
    w = 2 * PI * r / n
    u = (np.mod(a / (2 * PI) * n, 1) - 0.5) * w
    ends = np.minimum(step(z0 + 0.03, z0 + 0.10, c.z), 1 - step(z1 - 0.12, z1 - 0.05, c.z))
    d = q - r
    hollow = np.sqrt(u * u + (q - r - 0.018) ** 2) - w * 0.43
    d = np.maximum(d, -np.where(ends > 0, hollow + (1 - ends) * 0.04, 9))
    return np.maximum(d, np.maximum(z0 - c.z, c.z - z1))


def foot_(c, r, w):
    c.add(c.box((0, 0, 0.10), (w, w, 0.105), soft=0.012))
    c.add(turned(c, attic(0.20, r, w - r - 0.02, 0.27)))


def fluted():
    """A column of the city: round, twenty hollows, a plain capital under a square stone. 3.56 m, as high as one builds here."""
    c = Stone((-0.56, -0.56, 0), (0.56, 0.56, 3.62), 0.0098)
    r = 0.325
    foot_(c, r, 0.50)
    c.add(fluting(c, r, r - 0.045, 0.47, 3.12), 0.004)
    c.add(turned(c, [(3.08, r - 0.045), (3.11, r - 0.012), (3.135, r - 0.008), (3.155, r - 0.035), (3.21, r - 0.035), (3.22, r - 0.015), (3.24, r - 0.012), (3.30, r + 0.075), (3.345, r + 0.112), (3.365, r + 0.105)]), 0.003)
    for i in range(16):
        a = i * PI / 8
        c.add(c.ball((math.cos(a) * (r + 0.055), math.sin(a) * (r + 0.055), 3.285), (0.040, 0.040, 0.048), euler(0, 0, 0)), 0.010)
    c.add(c.box((0, 0, 3.405), (0.455, 0.455, 0.045), soft=0.010), 0.002)
    c.add(c.box((0, 0, 3.500), (0.490, 0.490, 0.060), soft=0.012), 0.003)
    c.grooves([1.38, 2.28], 0.006, 0.02, 0.006, 1003)
    worn(c, 1001, 0.050, 0.6, 0.4)
    return Model('fluted', [c.body(TRIM, 1.0)], (6800, 1600, 330), 1024)


def fluted_broken():
    """What the same looks like when it has stood too long."""
    c = Stone((-0.56, -0.56, 0), (0.56, 0.56, 2.75), 0.0092)
    r = 0.325
    foot_(c, r, 0.50)
    c.add(fluting(c, r, r - 0.045, 0.47, 3.12), 0.004)
    c.grooves([1.38], 0.006, 0.02, 0.006, 1013)
    c.broken(1014, 0.5, ((0, 0, 2.22), (0.55, -0.30, 0.78)), 0.16)
    c.broken(1016, 0.4, ((0.26, -0.10, 1.05), (0.95, -0.25, 0.45)), 0.10)
    worn(c, 1011, 0.055, 0.7, 0.5)
    return Model('fluted-broken', [c.body(TRIM, 1.0)], (5600, 1300, 270), 1024)


# ---------------------------------------------------------------- the aqueduct: 5.6 m from pier to pier, 12 m high, its channel at 11 m

PITCH, LEG, DEEP, HIGH = 5.6, 0.86, 0.80, 11.9


def span_(broken, seed):
    """One arch with half a pier on each side. Its foot is at 0."""
    c = Stone((-PITCH / 2 - 0.12, -DEEP - 0.24, 0), (PITCH / 2 + 0.12, DEEP + 0.24, HIGH + 0.12), 0.030)
    a, z0 = PITCH / 2 - LEG, 7.05
    o0 = lambda x, z: math.hypot(x, max(z - z0, 0)) - a if z > z0 else abs(x) - a
    edge = ragged(seed, [(-3, 12.4), (-1.9, 12.2), (-1.0, 11.2), (-0.2, 10.6), (0.5, 9.9), (1.4, 8.0), (1.8, 5.8), (2.9, 4.6)], 0.5) if broken else (lambda x, z, r: True)
    clear = lambda x, z, r: o0(x, z) > 0.30 and edge(x, z, r)
    for s in (-1, 1):
        a0, a1 = sorted((s * PITCH / 2, s * a))
        masonry(c, (a0, 0), (a1, z0 - 0.15), -DEEP, DEEP, edge, seed + 5 + s, (0.40, 0.60), (0.36, 0.62), 0.030, 0.011, 0.030)
    masonry(c, (-PITCH / 2, z0 - 0.15), (PITCH / 2, 10.42), -DEEP, DEEP, clear, seed, (0.40, 0.60), (0.55, 1.15), 0.030, 0.011, 0.030)
    if not broken:
        # Nothing shows between the stones and the ring.
        c.add(np.maximum(np.maximum(np.abs(c.x) - PITCH / 2, np.abs(c.y) - DEEP + 0.06), np.maximum(np.maximum(z0 - c.z, c.z - 10.4), 0.45 - np.where(c.z > z0, np.hypot(c.x, c.z - z0) - a, np.abs(c.x) - a))))
    # The way of the water on top.
    for s in (-1, 1):
        masonry(c, (-PITCH / 2, 10.98), (PITCH / 2, 11.66), s * 0.58 - 0.20, s * 0.58 + 0.20, lambda x, z, r: edge(x, z, r) and (z < 11.3 or r.random() < 0.72), seed + 3 + s, (0.32, 0.36), (0.6, 1.2), 0.02, 0.010, 0.03)
    o = lancet(c.x, c.z, a, z0, a)
    if broken:
        stay = c.x - 0.55 + 0.10 * c.noise(0.5, seed + 9, 2)
    solid = lambda d: np.maximum(d, stay) if broken else d
    ring = np.maximum(np.maximum(o - 0.52, -o), np.maximum(np.abs(c.y) - DEEP - 0.045, z0 - c.z))
    c.add(solid(ring))
    f = spokes(c.x, c.z, a, z0, a, 0.42)
    joint(c, np.where((o > -0.02) & (o < 0.54) & (c.z > z0) & ((c.x < 0.5) | (not broken)), f, 9), 0.014, 0.06)
    # Where the arch begins, and under the channel.
    for z, w, h in ((z0 - 0.02, 0.10, 0.15), (10.58, 0.12, 0.13), (10.84, 0.20, 0.13)):
        for s in ((-1, 1) if z < 9 else (0,)):
            if broken and (s == 1 and z > 5.6):
                continue
            x, half = (s * (PITCH / 2 - LEG / 2 + 0.03), LEG / 2 + 0.09) if s else (0, PITCH / 2)
            q = c.box((x, 0, z), (half, DEEP + w, h), soft=0.022)
            if broken and z > 9:
                q = np.maximum(q, c.x + (0.55 if z > 10.7 else 0.1) + 0.2 * c.noise(0.6, seed + 11, 2))
            c.add(q, 0.004)
    joint(c, np.where(np.abs(c.z - 10.7) < 0.3, np.mod(c.x + 0.4, 1.4) - 0.7, 9), 0.010, 0.04)
    c.add(solid_floor(c, broken, seed))
    worn(c, seed + 20, 0.085, 0.62, 0.28)
    c.keep(np.abs(c.x) - PITCH / 2)
    return c


def solid_floor(c, broken, seed):
    q = c.box((0, 0, 11.0), (PITCH / 2, 0.5, 0.08))
    return np.maximum(q, c.x + 0.8) if broken else q


def span():
    return Model('span', [span_(False, 1101).body(TRIM, 1.0)], (9800, 2300, 420), 1024, 2, far=1.2)


def span_broken():
    return Model('span-broken', [span_(True, 1131).body(TRIM, 1.0)], (9200, 2200, 420), 1024, 2, far=1.2)


# ---------------------------------------------------------------- walls that end in steps

def ruin():
    """Four metres of an old wall with a window: 4.1 m at one end, one course at the other."""
    c = Stone((-2.15, -0.52, 0), (2.15, 0.52, 4.45), 0.0165)
    a, z0, h = 0.36, 2.05, 0.52
    hole = lambda x, z: abs(x + 0.72) < 0.52 and 1.02 < z < 2.62
    edge = ragged(1201, [(-2.1, 4.3), (-1.3, 4.0), (-0.6, 3.5), (0.1, 2.9), (0.7, 1.9), (1.3, 1.1), (2.1, 0.35)], 0.5)
    masonry(c, (-2.0, 0), (2.0, 4.3), -0.36, 0.36, lambda x, z, r: edge(x, z, r) and not hole(x, z), 1201, (0.26, 0.40), (0.38, 0.86), 0.028)
    x = c.x + 0.72
    o = lancet(x, c.z, a, z0, h)
    c.add(np.maximum(np.maximum(o - 0.24, -o), np.maximum(np.abs(c.y) - 0.395, 1.10 - c.z)))
    joint(c, np.where((o > -0.02) & (o < 0.26), spokes(x, c.z, a, z0, h, 0.30), 9), 0.007, 0.03)
    c.add(c.box((-0.72, 0, 1.06), (0.66, 0.44, 0.065), soft=0.016), 0.004)
    c.add(c.box((0, 0, 0.07), (2.0, 0.44, 0.09), soft=0.02), 0.0)
    c.d = np.maximum(c.d, np.where((c.z < 0.2), np.abs(c.x) - 2.02, -1))
    worn(c, 1205, 0.055, 0.68, 0.3)
    return Model('ruin', [c.body(TRIM, 1.0)], (7800, 1900, 380), 1024, far=0.9)


def ruin_corner():
    """The corner of a house that is gone: two walls that meet, the higher one with the holes of its beams."""
    c = Stone((-0.55, -0.55, 0), (3.15, 2.65, 5.05), 0.0185)
    edge = ragged(1221, [(-0.5, 4.9), (0.4, 4.7), (1.0, 3.7), (1.7, 2.6), (2.4, 1.2), (3.1, 0.4)], 0.5)
    side = ragged(1223, [(-0.5, 4.9), (0.5, 4.4), (1.1, 3.0), (1.7, 1.7), (2.6, 0.5)], 0.5)
    beam = lambda x, z: 2.9 < z < 3.2 and 0.9 < x < 1.2
    masonry(c, (-0.36, 0), (3.0, 4.9), -0.36, 0.30, lambda x, z, r: edge(x, z, r) and not beam(x, z), 1221, (0.26, 0.40), (0.38, 0.86), 0.028)
    masonry(c, (-0.36, 0), (2.5, 4.9), -0.36, 0.30, lambda x, z, r: side(x, z, r) and x > 0.2, 1223, (0.26, 0.40), (0.38, 0.86), 0.028, turn=True)
    c.add(c.box((0.42, -0.03, 2.62), (0.86, 0.44, 0.05), soft=0.015), 0.0)
    worn(c, 1225, 0.060, 0.68, 0.3)
    w = Stone((0.86, -1.0, 2.86), (1.24, 0.9, 3.24), 0.0125)
    w.add(w.box((1.05, -0.05, 3.05), (0.105, 0.78, 0.12), euler(3, 2, 4), 0.01))
    w.broken(1231, 0.2, ((1.05, -0.62, 3.05), (0.3, -1, 0.2)), 0.10)
    w.weathered(0.006, 0.10, 1232)
    return Model('ruin-corner', [c.body(TRIM, 1.0), w.body(WOOD, 0.6)], (8600, 2100, 420), 1024, far=0.9)


def tower():
    """A watch tower on a height far away: five metres wide, sixteen high, one side of its crown fallen."""
    c = Stone((-3.1, -3.1, 0), (3.1, 3.1, 17.4), 0.052)
    top = lambda x, y, z, q: z < 16.4 - 1.1 * max(0, x + y - 1.0) - 0.8 * max(0, x - 1) + q.uniform(-0.4, 0.4)
    slit = lambda x, z: False
    for s in (-1, 1):
        for flip in (False, True):
            keep = (lambda x, z, q, s=s: top(x, s * 2.2, z, q) and not slit(x, z)) if not flip else (lambda x, z, q, s=s: top(s * 2.2, x, z, q) and abs(x) < 2.1 and not slit(x, z))
            masonry(c, (-2.45, 0), (2.45, 16.6), s * 2.2 - 0.36, s * 2.2 + 0.36, keep, 1303 + s + flip * 5, (0.5, 0.75), (0.7, 1.5), 0.05, 0.016, 0.05, flip)
    c.add(np.maximum(np.maximum(np.abs(c.x), np.abs(c.y)) - 2.46, np.maximum(-0.2 - c.z, c.z - 13.9)))
    for s in (-1, 1):
        for u, v in ((c.x, c.y), (c.y, c.x)):
            for z0, h in ((5.6, 1.3), (10.6, 1.7)):
                o = np.maximum(np.maximum(np.abs(u) - 0.30, np.abs(c.z - z0 - h / 2) - h / 2 + 0.25 * np.abs(u)), 1.9 - s * v)
                c.cut(o)
    for z, w in ((0.5, 0.22), (4.4, 0.10), (9.0, 0.10), (13.6, 0.16)):
        q = np.maximum(np.maximum(np.abs(c.x), np.abs(c.y)) - 2.56 - w, np.abs(c.z - z) - (0.5 if z < 1 else 0.13))
        c.add(np.maximum(q, c.x * 0.6 + c.y * 0.5 + c.z - 16.6))
    # Merlons.
    for s in (-1, 1):
        for i in range(-1, 2):
            for x, y in ((i * 1.75, s * 2.35), (s * 2.35, i * 1.75)):
                if x + y > 1.2:
                    continue
                c.add(c.box((x, y, 16.3), (0.50, 0.50, 0.75), soft=0.05))
    worn(c, 1310, 0.13, 0.62, 0.2)
    d = Stone((-2.4, -2.4, 5.0), (2.4, 2.4, 13.0), 0.06)
    for z0, h in ((5.6, 1.3), (10.6, 1.7)):
        for q in ((0.34, 2.02), (2.02, 0.34)):
            d.add(d.box((0, 0, z0 + h / 2), (*q, h / 2 + 0.1)))
    return Model('tower', [c.body(TRIM, 1.0), d.body(DARK, 0.03)], (8600, 2100, 420), 1024, 2, far=2.0)


# ---------------------------------------------------------------- houses

TILE, ROW = 4 / 11, 2 / 3


def slope(c, seed, eave=2.36, rise=1.34, lost=0.02):
    """Rows of clay tiles on both sides of a ridge along x. The pictures of the land have rows of the same width."""
    r = np.random.default_rng(seed)
    k = math.hypot(eave, rise)
    s = np.sign(c.y) + (c.y == 0)
    v = np.abs(c.y)
    # Along the slope, and out of it.
    n = (c.z * eave + v * rise) / k - rise * eave / k
    u = c.x + 2 - 0.233
    i, j = np.floor(u / TILE).astype(np.int32), np.floor(v / ROW).astype(np.int32)
    fu, fv = u / TILE - i, v / ROW - j
    g = r.uniform(0, 1, (32, 8, 2, 2)).astype(f32)
    q = g[np.mod(i, 32), np.clip(j, 0, 7), (s > 0).astype(np.int32)]
    bulge = 0.052 * np.sin(np.clip(fu, 0, 1) * PI) ** 0.8
    lift = 0.020 + 0.034 * fv + (q[..., 0] - 0.5) * 0.024
    d = (n - bulge - lift) * 0.80
    gone = q[..., 1] < lost
    return np.where(gone, np.maximum(d, n + 0.02), d), n


def gable(holed=False):
    """The roof of a small house, four by four metres: tiles, the ends of its rafters, a wall under each end of its ridge. z = 0 is the top of the walls."""
    seed = 1441 if holed else 1401
    c = Stone((-2.32, -2.42, -0.16), (2.32, 2.42, 1.62), 0.0175)
    d, n = slope(c, seed, lost=0.07 if holed else 0.015)
    d = np.maximum(np.maximum(d, -(n + 0.045)), np.maximum(np.abs(c.x) - 2.24 - 0.02 * np.sin(c.y * 9), np.abs(c.y) - 2.36))
    if holed:
        e = np.hypot((c.x - 0.55) / 1.15, (c.y + 1.05) / 0.72) - 1 + 0.42 * c.noise(0.8, seed + 2, 3, where=np.full(c.d.shape, True)) + 0.10 * (np.floor((c.x + 1.77) / TILE) % 2)
        d = np.maximum(d, -e * 0.7)
    c.add(d)
    # The ridge: one tile behind the other.
    m = np.mod(c.x + 0.2, 0.52) / 0.52
    ridge = np.sqrt(c.y ** 2 + (c.z - 1.33) ** 2) - 0.115 - 0.022 * m
    c.add(np.maximum(ridge, np.abs(c.x) - 2.28), 0.004)
    c.chipped(0.022, 0.55, seed + 5, 0.4)
    c.weathered(0.004, 0.3, seed + 6)
    out = [c.body(ROUGH, 1.0)]
    w = Stone((-2.12, -2.12, -0.10), (2.12, 2.12, 1.36), 0.016)
    for s in (-1, 1):
        q = np.maximum(np.abs(w.x * s - 1.86) - 0.13, np.maximum((w.z * 2.36 + np.abs(w.y) * 1.34) / 2.714 - 1.165 + 0.055, -0.08 - w.z))
        q = np.maximum(q, 0.24 - np.hypot(w.y, w.z - 0.62))
        w.add(q)
        w.add(np.maximum(np.abs(np.hypot(w.y, w.z - 0.62) - 0.28) - 0.05, np.abs(w.x - s * 1.93) - 0.10), 0.004)
    w.chipped(0.03, 0.5, seed + 8, 0.3)
    w.weathered(0.006, 0.2, seed + 9)
    out.append(w.body(TRIM, 0.7))
    b = Stone((-2.16, -2.40, -0.20), (2.16, 2.40, 1.36), 0.0150)
    for i in range(8):
        x = -1.96 + i * 0.56
        for s in (-1, 1):
            if holed and s < 0 and i in (4, 6):
                b.add(b.limb((x, -2.26, 0.05 - 0.10), (x + 0.04, -1.55, 0.36), 0.050))
                continue
            t = euler(-s * math.degrees(math.atan2(1.34, 2.36)), 0, 0)
            b.add(b.box((x, s * 1.13, 0.67 - 0.095), (0.052, 1.30, 0.062), t, 0.006))
    if holed:
        for k in (0.34, 0.68, 1.02, 1.36, 1.70):
            b.add(b.box((0.1, -k * 1.02, 1.34 - k * 0.578 - 0.03), (1.9, 0.030, 0.016), euler(math.degrees(math.atan2(1.34, 2.36)), 0.6 * (k * 3 % 2 - 1), 0), 0.003))
    b.add(b.box((0, 0, 1.18), (1.98, 0.055, 0.085), soft=0.006))
    b.weathered(0.004, 0.12, seed + 12)
    out.append(b.body(WOOD, 0.55))
    if holed:
        f = Stone((-1.80, -2.0, -0.12), (1.80, 2.0, 0.02), 0.03)
        f.add(f.box((0, 0, -0.05), (1.75, 1.95, 0.03)))
        out.append(f.body(DARK, 0.03))
    return Model('gable-broken' if holed else 'gable', out, (6400, 1500, 260) if not holed else (7400, 1700, 280), 512, floor=False, far=0.5)


def gable_broken():
    return gable(True)


def door():
    """The door of a house: a round arch on two jambs, a step, boards with bands of iron. 2.75 m high."""
    a, z0 = 0.56, 1.62
    c = Stone((-1.02, -0.42, 0), (1.02, 0.16, 2.80), 0.0098)
    o = lancet(c.x, c.z, a, z0, a)
    c.add(np.maximum(np.maximum(np.maximum(o - 0.27, -o), 0.05 - c.z), np.maximum(-0.10 - c.y, c.y - 0.12)))
    c.add(np.maximum(np.maximum(np.abs(o - 0.29) - 0.045, z0 - 0.05 - c.z), np.maximum(-0.155 - c.y, c.y - 0.12)), 0.006)
    joint(c, np.where((o > -0.02) & (o < 0.26), spokes(c.x, c.z, a, z0, a, 0.30), 9), 0.006, 0.022)
    for s in (-1, 1):
        c.add(c.box((s * (a + 0.135), -0.03, z0 - 0.03), (0.185, 0.145, 0.055), soft=0.012), 0.004)
        c.add(c.box((s * (a + 0.135), -0.03, 0.16), (0.175, 0.135, 0.16), soft=0.014), 0.004)
    c.add(c.box((0, -0.095, z0 + a + 0.15), (0.095, 0.10, 0.20), soft=0.014), 0.006)
    c.add(c.box((0, -0.10, 0.06), (0.92, 0.29, 0.065), soft=0.016), 0.0)
    worn(c, 1501, 0.034, 0.6, 0.35)
    w = Stone((-0.62, -0.05, 0.08), (0.62, 0.12, 2.24), 0.0085)
    e = lancet(w.x, w.z, a + 0.02, z0, a + 0.02)
    u = np.mod(w.x + 0.5, 0.186) - 0.093
    w.add(np.maximum(np.maximum(e, 0.10 - w.z), np.maximum(0.045 + 0.02 * step(0.082, 0.093, np.abs(u)) - w.y, w.y - 0.10)))
    w.weathered(0.003, 0.08, 1505)
    i = Stone((-0.62, -0.03, 0.08), (0.62, 0.10, 2.24), 0.0070)
    for z in (0.52, 1.42):
        i.add(np.maximum(np.maximum(np.abs(i.z - z) - 0.032, lancet(i.x, i.z, a + 0.02, z0, a + 0.02)), np.maximum(0.026 - i.y, i.y - 0.06)))
        for x in (-0.44, -0.26, -0.08, 0.10, 0.28, 0.46):
            i.add(i.ball((x, 0.026, z), 0.016), 0.003)
    i.add(i.ring((0.30, 0.012, 0.98), 0.062, 0.0105, euler(90, 0, 0)), 0.002)
    i.add(i.ball((0.30, 0.026, 1.045), 0.028), 0.003)
    return Model('door', [c.body(TRIM, 1.0, behind=0.10), w.body(WOOD, 0.4), i.body(IRON, 0.5)], (5600, 1400, 280), 512, back=0.0, far=0.4)


def balcony():
    """A slab on two brackets with a low balustrade. Its floor is at z = 0, the wall at y = 0."""
    c = Stone((-1.22, -1.02, -0.72), (1.22, 0.06, 0.98), 0.0118)
    c.add(c.box((0, -0.46, -0.075), (1.16, 0.50, 0.075), soft=0.014))
    c.add(c.box((0, -0.44, -0.18), (1.10, 0.44, 0.035), soft=0.012), 0.006)
    for s in (-1, 1):
        x = s * 0.80
        q = np.maximum(np.abs(c.x - x) - 0.115, np.maximum(c.y - 0.02, np.hypot(c.y + 0.86, c.z + 0.78) * -1 + 0.60))
        q = np.maximum(q, np.maximum(-0.84 - c.y, np.maximum(c.z + 0.18, -0.70 - c.z)))
        c.add(q, 0.004)
        c.add(c.tube((x, -0.74, -0.27), 0.075, 0.125, euler(0, 90, 0)), 0.006)
        c.add(c.box((x, -0.02, -0.58), (0.125, 0.05, 0.10), soft=0.01), 0.006)
    b = Stone((-1.22, -1.06, -0.02), (1.22, 0.06, 0.92), 0.0105)
    rail = lambda at, half: b.add(b.box(at, half, soft=0.012), 0.002)
    rail((0, -0.86, 0.80), (1.14, 0.085, 0.045))
    rail((0, -0.86, 0.035), (1.14, 0.075, 0.035))
    for s in (-1, 1):
        rail((s * 1.06, -0.43, 0.80), (0.080, 0.43, 0.045))
        rail((s * 1.06, -0.86, 0.42), (0.095, 0.095, 0.42))
        rail((s * 1.06, -0.86, 0.865), (0.115, 0.115, 0.028))
    post = lambda x, y: b.add(turned(b, [(0.06, 0.050), (0.10, 0.052), (0.13, 0.034), (0.27, 0.062), (0.34, 0.058), (0.52, 0.030), (0.66, 0.032), (0.68, 0.044), (0.70, 0.034), (0.76, 0.052)], (x, y)), 0.003)
    for i in range(8):
        if i not in (5,):
            post(-0.86 + i * 0.246, -0.86)
    for s in (-1, 1):
        for y in (-0.18, -0.40, -0.62):
            post(s * 1.06, y)
    worn(c, 1521, 0.034, 0.6, 0.3)
    worn(b, 1525, 0.022, 0.55, 0.2)
    return Model('balcony', [c.body(TRIM, 1.0, behind=0.03), b.body(TRIM, 1.1, behind=0.03)], (6200, 1500, 280), 512, floor=False, back=0.0, far=0.5)


# ---------------------------------------------------------------- squares

def fountain():
    """Eight sides, a rim to sit on, a bowl on a stem. Long dry, or full to its rim: whoever draws water does so at 0.52 m."""
    e = lambda a: ngon(a, 8, 0.0)
    c = Stone((-1.86, -1.86, 0), (1.86, 1.86, 0.84), 0.0155)
    c.add(turned(c, [(0, 1.80), (0.12, 1.80), (0.14, 1.76)], shape=e))
    c.add(turned(c, [(0.13, 1.66), (0.18, 1.66), (0.22, 1.58), (0.56, 1.58), (0.60, 1.62), (0.62, 1.70), (0.74, 1.72), (0.755, 1.69)], shape=e))
    c.cut(turned(c, [(0.30, 1.36), (0.90, 1.40)], shape=e), 0.012)
    a = np.arctan2(c.y, c.x)
    side = np.mod(a, PI / 4) - PI / 8
    q = np.hypot(c.x, c.y)
    f, t = q * np.cos(side), q * np.sin(side)
    c.cut(np.maximum(np.maximum(np.abs(t) - 0.50, np.abs(c.z - 0.39) - 0.115), 1.58 * math.cos(PI / 8) - 0.030 - f), 0.008)
    c.add(np.maximum(np.maximum(np.abs(t) / 0.55 + np.abs(c.z - 0.39) - 0.10, 1.58 * math.cos(PI / 8) - 0.04 - f), f - 1.58 * math.cos(PI / 8) + 0.006) * 0.7, 0.006)
    worn(c, 1601, 0.050, 0.62, 0.4)
    c.broken(1603, 0.4, ((1.42, -0.72, 0.68), (0.75, -0.35, 0.75)), 0.14)
    s = Stone((-0.98, -0.98, 0.24), (0.98, 0.98, 2.30), 0.0115)
    s.add(turned(s, [(0.24, 0.40), (0.42, 0.40), (0.46, 0.34), (0.52, 0.30), (0.58, 0.33), (0.64, 0.22), (0.80, 0.19), (0.98, 0.27), (1.10, 0.25), (1.22, 0.15), (1.28, 0.20), (1.33, 0.16), (1.38, 0.26), (1.50, 0.64), (1.58, 0.84), (1.63, 0.90), (1.68, 0.90)]))
    s.cut(turned(s, [(1.52, 0.34), (1.60, 0.72), (1.72, 0.85)]), 0.01)
    w, t = np.hypot(s.x, s.y), np.arctan2(s.y, s.x)
    s.d = np.where((s.z > 1.36) & (s.z < 1.60), s.d + 0.014 * (1 - np.abs(np.sin(t * 12))), s.d)
    s.add(turned(s, [(1.50, 0.17), (1.60, 0.14), (1.68, 0.075), (1.80, 0.095), (1.88, 0.15), (1.94, 0.13), (2.00, 0.07), (2.08, 0.085), (2.16, 0.06), (2.23, 0.012)]), 0.008)
    for i in range(4):
        b = i * PI / 2 + PI / 4
        s.add(s.ball((math.cos(b) * 0.88, math.sin(b) * 0.88, 1.645), (0.075, 0.075, 0.06)), 0.012)
    worn(s, 1611, 0.030, 0.55, 0.35)
    return Model('fountain', [c.body(TRIM, 1.0), s.body(TRIM, 1.0)], (8600, 2100, 420), 1024, far=0.8)


# ---------------------------------------------------------------- what the city has instead of pointed arches

def roundarch_(broken, seed):
    """A round arch on two square piers with a moulding where it begins, a key stone and a straight cornice. As wide as the others: 4 m, 2.68 free."""
    a, z0 = 1.34, 1.72
    c = Stone((-2.06, -0.66, 0), (2.06, 0.66, 3.64), 0.0145)
    ax = np.abs(c.x)
    o = np.where(c.z > z0, np.hypot(c.x, c.z - z0) - a, ax - a)
    y = np.abs(c.y)
    body = np.maximum(np.maximum(-o, y - 0.46), np.maximum(ax - 2.0, c.z - 3.20))
    c.add(body)
    # The ring of the arch in two steps, and panels beside it.
    c.add(np.maximum(np.maximum(np.maximum(-o, o - 0.30), y - 0.510), z0 - c.z), 0.0)
    c.add(np.maximum(np.maximum(np.maximum(0.235 - o, o - 0.33), y - 0.545), z0 - c.z), 0.004)
    joint(c, np.where((o > -0.02) & (o < 0.23) & (c.z > z0), spokes(c.x, c.z, a, z0, a, 0.34), 9), 0.007, 0.03)
    for s in (-1, 1):
        c.add(c.box((s * 1.70, 0, z0 - 0.055), (0.40, 0.555, 0.060), soft=0.014), 0.0)
        c.add(c.box((s * 1.70, 0, z0 - 0.155), (0.365, 0.515, 0.045), soft=0.014), 0.006)
        c.add(c.box((s * 1.70, 0, 0.14), (0.40, 0.555, 0.145), soft=0.016), 0.0)
        c.add(c.box((s * 1.70, 0, 0.315), (0.37, 0.52, 0.035), soft=0.014), 0.008)
        q = np.maximum(np.maximum(np.abs(c.x - s * 1.67) - 0.19, np.abs(c.z - 0.98) - 0.47), 0.435 - y)
        c.cut(q, 0.008)
    c.add(np.maximum(np.maximum(np.abs(c.x) - 0.115 - 0.05 * (c.z - 3.0), np.abs(c.z - 3.10) - 0.20), y - 0.60) * 0.95, 0.006)
    for z, w, h in ((3.215, 0.515, 0.030), (3.285, 0.565, 0.040), (3.375, 0.62, 0.050), (3.490, 0.585, 0.066)):
        c.add(c.box((0, 0, z), (2.02, w, h), soft=0.014), 0.004)
    # Small teeth under the cornice.
    c.add(np.maximum(np.maximum(np.abs(np.mod(c.x, 0.18) - 0.09) - 0.05, np.abs(c.z - 3.330) - 0.030), y - 0.610), 0.0)
    joint(c, np.where(c.z > 3.20, np.mod(c.x + 0.45, 1.3) - 0.65, np.where((c.z < z0 - 0.22) & (c.z > 0.36), np.abs(c.z - 0.98) - 0.0 + 9 * (np.abs(ax - 1.67) < 0.19), 9)), 0.006, 0.03)
    if broken:
        c.broken(seed + 4, 0.6, ((0.35, 0, 2.85), (0.93, 0.05, 0.36)), 0.22)
        e = Stone((1.2, -0.66, 0), (2.06, 0.66, 1.9), 0.0145)
        e.add(e.box((1.70, 0, 0.75), (0.36, 0.46, 0.75), soft=0.01))
        e.add(e.box((1.70, 0, 0.14), (0.40, 0.555, 0.145), soft=0.016), 0.0)
        e.add(e.box((1.70, 0, 0.315), (0.37, 0.52, 0.035), soft=0.014), 0.008)
        e.keep(e.x - 2.0)
        e.broken(seed + 6, 0.4, ((1.7, 0, 1.12), (0.5, 0.2, 0.84)), 0.14)
        worn(e, seed + 8, 0.05, 0.66, 0.3)
    c.keep(ax - 2.0)
    worn(c, seed, 0.045, 0.62, 0.35)
    return [c.body(TRIM, 1.0)] + ([e.body(TRIM, 0.8)] if broken else [])


def roundarch():
    return Model('roundarch', roundarch_(False, 1701), (9400, 2200, 420), 1024, far=0.8)


def roundarch_broken():
    return Model('roundarch-broken', roundarch_(True, 1721), (8000, 1900, 380), 1024, far=0.8)


def alcove():
    """A round-headed hollow between two flat pilasters under a low gable, a shell in its head. The sill lies at 0.66 m, as in the niches of the halls."""
    a, z0 = 0.52, 2.12
    c = Stone((-1.12, -0.44, 0.24), (1.12, 0.18, 3.56), 0.0102)
    y = -c.y
    o = np.where(c.z > z0, np.hypot(c.x, c.z - z0) - a, np.abs(c.x) - a)
    c.add(np.maximum(np.maximum(np.abs(c.x) - 0.92, np.maximum(0.62 - c.z, c.z - 2.92)), np.maximum(y - 0.09, c.y - 0.16)))
    c.add(np.maximum(np.maximum(np.maximum(-o, o - 0.115), y - 0.135), np.maximum(0.70 - c.z, c.y - 0.1)), 0.004)
    # The hollow goes far back: round, a shell of nine ribs in its head.
    c.cut(np.maximum(np.maximum(o, 0.70 - c.z), -y - 0.4), 0.0)
    for s in (-1, 1):
        c.add(c.box((s * 0.80, -0.115, 1.72), (0.115, 0.095, 0.98), soft=0.010), 0.0)
        for i in (-1, 0, 1):
            c.cut(np.maximum(np.hypot(c.x - s * 0.80 - i * 0.062, c.y + 0.222) - 0.026, np.maximum(0.98 - c.z, c.z - 2.48)), 0.004)
        for z, w, h in ((0.80, 0.145, 0.075), (0.90, 0.130, 0.022), (2.58, 0.130, 0.020), (2.66, 0.150, 0.045), (2.735, 0.165, 0.028)):
            c.add(c.box((s * 0.80, -0.115, z), (w, w - 0.02, h), soft=0.010), 0.004)
    for z, w, h in ((2.80, 0.24, 0.035), (2.87, 0.27, 0.035)):
        c.add(c.box((0, -0.02, z), (1.00, w, h), soft=0.010), 0.004)
    # The gable.
    up = c.z - 2.90 - 0.46 * (1 - np.abs(c.x) / 1.04)
    tri = np.maximum(up * 0.9, 2.88 - c.z)
    c.add(np.maximum(tri, np.maximum(y - 0.16, c.y - 0.16)))
    c.add(np.maximum(np.maximum(np.maximum(up * 0.9 - 0.045, -(up * 0.9 + 0.055)), np.maximum(y - 0.30, c.y - 0.16)), 2.88 - c.z), 0.004)
    c.add(c.ball((0, -0.17, 3.05), (0.095, 0.05, 0.095)), 0.02)
    # Sill and brackets.
    c.add(c.box((0, -0.11, 0.665), (1.00, 0.27, 0.050), soft=0.012), 0.004)
    c.add(c.box((0, -0.07, 0.585), (0.93, 0.20, 0.040), soft=0.012), 0.004)
    for s in (-1, 1):
        c.add(np.maximum(np.maximum(np.abs(c.x - s * 0.80) - 0.085, np.maximum(c.z - 0.56, 0.28 - c.z)), np.maximum(y - 0.03 - 0.62 * np.clip(c.z - 0.28, 0, 1) , c.y - 0.1)), 0.006)
    aged(c, 1741, 0.030, 0.58)
    b = Stone((-0.60, -0.02, 0.64), (0.60, 0.50, 2.72), 0.0125)
    bow = np.where(b.z > z0, np.sqrt(b.x ** 2 + (b.z - z0) ** 2 + (b.y * 1.25) ** 2), np.hypot(b.x, b.y * 1.25)) - 0.545
    ribs = np.where(b.z > z0, 0.020 * np.abs(np.sin(np.arctan2(b.z - z0, b.x) * 5.5)), 0)
    b.add(np.maximum(np.abs(bow - ribs * 0.8 + 0.0) - 0.030, -0.0 - b.y))
    b.add(b.box((0, 0.22, 0.68), (0.55, 0.24, 0.035)))
    b.weathered(0.003, 0.14, 1745)
    return Model('alcove', [c.body(TRIM, 1.0, behind=0.12), b.body(TRIM, 0.7)], (7800, 1800, 340), 1024, floor=False, back=None, far=0.5)


ALL = {'fluted': fluted, 'fluted-broken': fluted_broken, 'span': span, 'span-broken': span_broken, 'ruin': ruin, 'ruin-corner': ruin_corner, 'tower': tower,
       'gable': gable, 'gable-broken': gable_broken, 'door': door, 'balcony': balcony, 'fountain': fountain, 'roundarch': roundarch, 'roundarch-broken': roundarch_broken, 'alcove': alcove}
