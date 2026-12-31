"""What makes a high hall look built: mouldings, galleries, blind arches, benches, doors that are only carved, shelves of bones, and one great thing
for the middle of each hall. Also what hangs from the vault, and what tells where one can get up.

Walls: y = 0 is the wall, what stands out of it has a y below zero. See kits_core.py.
"""
import math

import numpy as np
from mathutils import Matrix, Vector

from kits_core import CUT, DARK, GLOW, GOLD, IRON, PI, ROUGH, TRIM, WOOD, Model, Stone, bead, joint, lancet, ngon, polar, put, spokes, step, turned
from kits_crypt import aged, eight
from kits_hall import coals, forged, link_, pebbles
from kits_lands import iron, rivets
from sculpt import euler, f32


# ---------------------------------------------------------------- small things all of them share

def bar(c, y, z0, z1, x=99.0, back=0.12):
    """A course along the wall, as far as it stands out."""
    return np.maximum(np.maximum(np.maximum(y - c.y, c.y - back), np.abs(c.z - (z0 + z1) / 2) - (z1 - z0) / 2), np.abs(c.x) - x)


def roll(c, y, z, r, x=99.0):
    return np.maximum(np.hypot(c.y - y, c.z - z) - r, np.abs(c.x) - x)


def pane(u, v, r):
    """A flame, pointed above and round below. (0, 0) is its middle, r half its height."""
    w = r * 0.52
    q = np.clip((v + r * 0.35) / (1.35 * r), 0, 1)
    wide = np.where(v < -r * 0.35, w * np.sqrt(np.maximum(1 - ((v + r * 0.35) / (r * 0.65)) ** 2, 0)), w * (1 - q) ** 0.72 * (1 + 0.55 * q))
    return np.maximum(np.abs(u) - wide, np.abs(v) - r) * 0.72


def hearth(c, x, z, r, front, deep=0.05):
    """The sign of the game: a flame over a bowl, small ones beside it, and a ring of beads around. Nobody ever prayed to it."""
    u, v = c.x - x, c.z - z
    q, a = np.hypot(u, v), np.arctan2(v, u)
    out = lambda d, y: np.maximum(np.maximum(d, front - y - c.y), c.y - front - 0.04)
    c.add(np.maximum(np.hypot(q - r * 0.93, c.y - front) - r * 0.060, c.y - front - 0.04), 0.006)
    c.add(np.maximum(np.hypot(q - r * 0.68, c.y - front) - r * 0.030, c.y - front - 0.04), 0.004)
    n = 18
    t = (np.mod(a / (2 * PI) * n + 0.5, 1) - 0.5) * 2 * PI / n
    px, pz = q * np.cos(t) - r * 0.805, q * np.sin(t)
    c.add(np.sqrt(px ** 2 + pz ** 2 + (c.y - front) ** 2) - r * 0.058, 0.004)
    # Three flames, and what they burn in.
    for m, h, up in ((0.0, 0.40, 0.09), (-0.27, 0.23, -0.02), (0.27, 0.23, -0.02)):
        d = pane(u - m * r, v - up * r, h * r)
        c.add(out(np.maximum(d, -(d + r * 0.075)), deep), 0.006)
        c.add(out(pane(u - m * r, v - (up - 0.10) * r, h * r * 0.42), deep * 0.8), 0.004)
    bowl = np.maximum(np.hypot(u, (v + r * 0.16) * 1.15) - r * 0.46, v + r * 0.27)
    c.add(out(np.maximum(bowl, -(bowl + r * 0.08)), deep), 0.006)
    c.add(out(np.maximum(np.abs(v + r * 0.585) - r * 0.035, np.abs(u) - r * 0.22), deep * 0.8), 0.006)


def straight(c, half):
    """Ends that meet the next one."""
    c.keep(np.abs(c.x) - half)
    return c


def shaft_(c, x, y, z0, z1, r, k=0.004):
    """A small round column with foot and head."""
    line = [(z0, r * 1.9), (z0 + r * 0.9, r * 1.9)] + bead(z0 + r * 0.9, r * 1.25, r * 0.42) + [(z0 + r * 2.1, r), (z1 - r * 3.1, r)] + bead(z1 - r * 3.1, r, r * 0.26) + [(z1 - r * 2.4, r * 1.02), (z1 - r * 0.9, r * 1.75), (z1 - r * 0.85, r * 2.05), (z1, r * 2.05)]
    c.add(turned(c, line, (x, y)), k)
    # Leaves around its head.
    q, a = polar(c, (x, y))
    t = np.mod(a + PI / 6, PI / 3) - PI / 6
    c.add(np.sqrt((q * np.sin(t)) ** 2 + ((q * np.cos(t) - r * 1.55)) ** 2 + ((c.z - z1 + r * 1.5) * 0.75) ** 2) - r * 0.40, r * 0.25)


# ---------------------------------------------------------------- along the walls

def cornice():
    """Two metres of a moulded course: it parts the lower order of a wall from the upper one. 0.40 high."""
    c = Stone((-1.09, -0.36, -0.05), (1.09, 0.14, 0.45), 0.0092)
    c.add(bar(c, -0.09, 0.0, 0.40))
    c.add(roll(c, -0.10, 0.035, 0.036), 0.006)
    c.add(bar(c, -0.27, 0.27, 0.345), 0.004)
    c.add(roll(c, -0.265, 0.262, 0.024), 0.006)
    c.cut(roll(c, -0.265, 0.155, 0.125), 0.004)
    # Rain and dust run off its upper side.
    c.add(np.maximum(np.maximum((c.z - 0.345) * 0.94 - (c.y + 0.27) * 0.30, c.y - 0.12), np.maximum(-0.27 - c.y, 0.30 - c.z)))
    # Buds in the hollow.
    x = np.mod(c.x, 0.25) - 0.125
    c.add(np.sqrt(x ** 2 + (c.y + 0.150) ** 2 + (c.z - 0.150) ** 2) - 0.046, 0.012)
    for s in (-1, 1):
        c.add(np.sqrt(((x - s * 0.052) * 0.8) ** 2 + (c.y + 0.140) ** 2 + ((c.z - 0.110 - s * 0.0) * 1.1) ** 2) - 0.030, 0.012)
    aged(c, 9001, 0.040, 0.6)
    return Model('cornice', [straight(c, 1.0).body(TRIM, 1.0, behind=0.08)], (1900, 460, 90), 512, floor=False, back=0.0, far=0.35)


def triforium():
    """Four metres of a gallery that nobody goes along: a front on corbels, three pointed arches, and the dark behind them. 3.5 high."""
    c = Stone((-2.09, -0.60, -0.05), (2.09, 0.14, 3.60), 0.0150)
    front = -0.44
    for i in range(5):
        x = -1.6 + i * 0.8
        q = np.maximum(np.abs(c.x - x) - 0.11, np.maximum(c.y - 0.12, np.hypot((c.y - 0.05) * 0.78, c.z - 0.42) - 0.40))
        c.add(np.maximum(q, c.z - 0.42), 0.004)
    c.add(bar(c, front - 0.05, 0.36, 0.46), 0.003)
    c.add(bar(c, front, 0.42, 1.14))
    c.add(bar(c, front - 0.07, 1.10, 1.22), 0.004)
    c.add(roll(c, front - 0.05, 1.10, 0.034), 0.006)
    # Little pointed fields in the front.
    x = np.mod(c.x + 0.25, 0.5) - 0.25
    f = lancet(x, c.z, 0.175, 0.80, 0.20)
    c.cut(np.maximum(np.maximum(f, 0.56 - c.z), np.abs(c.y - front) - 0.045), 0.006)
    # The arches.
    m = np.mod(c.x + 2.0, 4 / 3) - 2 / 3
    o = lancet(m, c.z, 0.50, 2.34, 0.72)
    c.add(bar(c, front, 1.18, 3.42, back=-0.12))
    c.cut(np.maximum(np.maximum(o, 1.22 - c.z), c.y + 0.02), 0.004)
    for d, r, y in ((0.075, 0.034, -0.035), (0.005, 0.026, 0.02)):
        c.add(np.maximum(np.hypot(o - d, c.y - front - y) - r, 2.30 - c.z), 0.008)
    c.add(bar(c, front - 0.06, 3.34, 3.48), 0.004)
    c.add(roll(c, front - 0.055, 3.335, 0.032), 0.006)
    joint(c, np.where((o > 0.03) & (o < 0.26) & (c.z > 2.34), spokes(m, c.z, 0.50, 2.34, 0.72, 0.26), 9), 0.004, 0.016)
    for i in range(4):
        shaft_(c, -2.0 + i * 4 / 3, front + 0.08, 1.20, 2.36, 0.078)


    aged(c, 9011, 0.040, 0.6, 0.3)
    straight(c, 2.0)
    d = Stone((-2.02, -0.14, 1.15), (2.02, 0.06, 3.30), 0.030)
    d.add(d.box((0, -0.05, 2.22), (1.995, 0.03, 1.04)))

    return Model('triforium', [c.body(TRIM, 1.0, behind=0.10), d.body(DARK, 0.05)], (6200, 1300, 240), 1024, floor=False, back=0.0, far=0.8)


def blind():
    """A high arch that leads nowhere, with a console for somebody in it. 1.95 wide, 4.15 high, its console at 0.62."""
    a, z0, h = 0.66, 2.50, 1.22
    c = Stone((-1.08, -0.46, -0.06), (1.08, 0.14, 4.22), 0.0140)
    o = lancet(c.x, c.z, a, z0, h)
    front = lambda d, y: np.maximum(np.maximum(d, y - c.y), c.y - 0.12)
    c.add(front(np.maximum(np.maximum(o - 0.25, 0.32 - c.z), np.abs(c.x) - 0.95), -0.13))
    c.cut(np.maximum(np.maximum(o, 0.50 - c.z), c.y + 0.005), 0.004)
    c.add(np.maximum(np.hypot(o - 0.235, c.y + 0.150) - 0.046, z0 - 0.12 - c.z), 0.012)
    for d, r, y in ((0.125, 0.034, -0.145), (0.035, 0.036, -0.105)):
        c.add(np.maximum(np.hypot(o - d, c.y - y) - r, z0 - 0.04 - c.z), 0.008)
    for s in (-1, 1):
        shaft_(c, s * (a + 0.085), -0.150, 0.44, z0, 0.062)
        c.add(c.ball((s * (a + 0.24), -0.15, z0 - 0.14), (0.075, 0.075, 0.080)), 0.015)
    # A bud on its point, and a sill.
    top = z0 + h + 0.30
    c.add(c.ball((0, -0.15, top), (0.078, 0.062, 0.105)), 0.03)
    c.add(c.ball((0, -0.15, top - 0.105), (0.088, 0.070, 0.024)), 0.012)
    c.add(c.limb((0, -0.12, top - 0.20), (0, -0.15, top - 0.05), 0.05, 0.04), 0.02)
    c.add(bar(c, -0.24, 0.30, 0.42, 1.0), 0.004)
    c.add(roll(c, -0.20, 0.27, 0.045, 0.96), 0.01)
    c.add(turned(c, [(0.02, 0.05), (0.10, 0.12), (0.22, 0.20), (0.34, 0.30), (0.46, 0.34), (0.48, 0.38), (0.62, 0.38)], (0, -0.02), eight), 0.01)
    # A pattern of points on the wall behind.
    p = 0.24
    e = np.minimum(np.abs(np.mod(c.x + c.z * 0.6, p) - p / 2), np.abs(np.mod(c.x - c.z * 0.6, p) - p / 2)) * 0.86
    joint(c, np.where((o < -0.02) & (c.y > -0.06) & (c.z > 0.65), e, 9), 0.006, 0.010)
    aged(c, 9021, 0.040, 0.6)
    return Model('blind', [c.body(TRIM, 1.0, behind=0.08)], (5600, 1200, 220), 1024, floor=False, back=0.0, far=0.6)


def roundel():
    """A stone sign in a square frame, 1.7 each way around its own middle."""
    c = Stone((-0.92, -0.26, -0.92), (0.92, 0.14, 0.92), 0.0098)
    sq = np.maximum(np.abs(c.x), np.abs(c.z))
    c.add(np.maximum(np.maximum(sq - 0.84, -0.10 - c.y), c.y - 0.12))
    q = np.hypot(c.x, c.z)
    c.cut(np.maximum(np.maximum(sq - 0.74, -0.055 - c.y) * 1.0, c.y + 0.045), 0.004)
    c.add(np.maximum(np.hypot(sq - 0.80, c.y + 0.095) - 0.040, c.y - 0.1), 0.006)
    c.cut(np.maximum(q - 0.70, c.y + 0.02), 0.01)
    hearth(c, 0, 0, 0.70, -0.045, 0.060)
    # Three leaves in every corner.
    for sx in (-1, 1):
        for sz in (-1, 1):
            for t, l in ((0, 0.13), (-0.62, 0.10), (0.62, 0.10)):
                w = math.atan2(sz, sx) + t
                c.add(c.limb((sx * 0.55, -0.055, sz * 0.55), (sx * 0.55 + math.cos(w) * l, -0.075, sz * 0.55 + math.sin(w) * l), 0.030, 0.040), 0.012)
    aged(c, 9031, 0.038, 0.62, 0.45)
    return Model('roundel', [c.body(TRIM, 1.0, behind=0.08)], (4200, 900, 160), 512, floor=False, back=0.0, far=0.4)


def bench():
    """A stone seat along a wall, hollow from all who have waited on it. 2.2 wide, 0.46 high."""
    c = Stone((-1.18, -0.60, -0.02), (1.18, 0.12, 0.54), 0.0100)
    seat = c.box((0, -0.24, 0.415), (1.10, 0.29, 0.055), soft=0.016)
    worn_ = 0.018 * np.exp(-((np.abs(c.x) - 0.46) / 0.26) ** 2 - ((c.y + 0.30) / 0.20) ** 2)
    c.add(np.maximum(seat, c.z - 0.47 + worn_))
    c.add(bar(c, -0.42, 0.30, 0.37, 1.04), 0.006)
    c.add(bar(c, -0.10, 0.0, 0.40, 1.02))
    for x in (-0.86, 0, 0.86):
        q = np.maximum(np.abs(c.x - x) - 0.105, np.maximum(c.y - 0.1, np.hypot(c.y + 0.02, (c.z - 0.34) * 1.05) - 0.40))
        q = np.maximum(q, -(np.hypot(c.y + 0.50, c.z - 0.17) - 0.135))
        c.add(np.maximum(np.maximum(q, c.z - 0.36), -c.z), 0.004)
        c.add(c.box((x, -0.16, 0.045), (0.135, 0.22, 0.05), soft=0.01), 0.004)
    aged(c, 9041, 0.042, 0.65, 0.4)
    return Model('bench', [c.body(TRIM, 1.0, behind=0.08)], (3000, 760, 160), 512, back=0.0, far=0.5)


def stonedoor():
    """A door that was never meant to open: two leaves of stone with rings and nails, under three rolls that become an arch. 2.3 wide, 3.45 high."""
    a, z0, h = 0.70, 1.86, 1.12
    c = Stone((-1.24, -0.44, -0.03), (1.24, 0.14, 3.55), 0.0128)
    o = lancet(c.x, c.z, a, z0, h)
    face = lambda d, y: np.maximum(np.maximum(np.maximum(d, y - c.y), c.y - 0.12), -c.z)
    c.add(face(np.maximum(o - 0.40, np.abs(c.x) - 1.12), -0.10))
    c.add(face(np.maximum(o - 0.24, np.abs(c.x) - 1.12), -0.17), 0.002)
    c.cut(np.maximum(o, c.y + 0.03), 0.003)
    for d, r, y in ((0.335, 0.052, -0.125), (0.205, 0.048, -0.185), (0.060, 0.040, -0.150)):
        c.add(np.maximum(np.hypot(o - d, c.y - y) - r, 0.42 - c.z), 0.008)
    # What the rolls stand on.
    for s in (-1, 1):
        c.add(c.box((s * (a + 0.21), -0.13, 0.21), (0.235, 0.17, 0.215), soft=0.012), 0.003)
        c.add(c.box((s * (a + 0.21), -0.13, 0.42), (0.215, 0.15, 0.030), soft=0.012), 0.004)
        c.add(c.box((s * (a + 0.21), -0.13, z0 - 0.02), (0.225, 0.15, 0.045), soft=0.012), 0.004)
    # Leaves with bands of iron, all of it stone.
    leaf = lambda y: np.maximum(np.maximum(o, y - c.y), c.y - 0.12)
    c.add(leaf(-0.055))
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.012, c.y + 0.0), -c.z + 0.02), 0.003)
    plank = np.mod(np.abs(c.x), 0.172) - 0.086
    joint(c, np.where((o < -0.01) & (np.abs(np.abs(c.x)) > 0.03), np.abs(np.abs(plank) - 0.086), 9), 0.004, 0.012)
    for z in (0.42, 1.16, 1.94):
        c.add(np.maximum(np.maximum(o + 0.02, np.abs(np.abs(c.z - z)) - 0.048), np.maximum(-0.082 - c.y, c.y - 0.05)), 0.003)
        for s in (-1, 1):
            c.add(c.ball((s * 0.09, -0.085, z), (0.034, 0.026, 0.034)), 0.004)
            for x in (0.26, 0.43, 0.60):
                c.add(c.ball((s * x, -0.082, z), (0.022, 0.020, 0.022)), 0.003)
    for s in (-1, 1):
        c.add(c.ring((s * 0.15, -0.095, 1.40), 0.075, 0.017, euler(80, 0, 0)), 0.003)
        c.add(c.ball((s * 0.15, -0.075, 1.475), 0.032), 0.004)
    c.add(c.box((0, -0.20, 0.055), (1.13, 0.20, 0.06), soft=0.014), 0.003)
    aged(c, 9051, 0.042, 0.62, 0.55)
    return Model('stonedoor', [c.body(TRIM, 1.0, behind=0.08)], (6200, 1400, 260), 1024, back=0.0, far=0.6)


# ---------------------------------------------------------------- bones

def skull(seed, jaw=True):
    """Around the middle of the head, looking to -y."""
    c = Stone((-0.085, -0.125, -0.125), (0.085, 0.110, 0.105), 0.0062)
    c.add(c.ball((0, 0.018, 0.022), (0.069, 0.086, 0.068)))
    c.add(c.ball((0, -0.050, -0.022), (0.050, 0.046, 0.052)), 0.022)
    for s in (-1, 1):
        c.add(c.ball((s * 0.045, -0.052, -0.030), (0.020, 0.026, 0.016)), 0.014)
        c.add(c.limb((s * 0.018, -0.088, 0.012), (s * 0.050, -0.074, 0.010), 0.010, 0.008), 0.012)
        c.cut(c.ball((s * 0.0265, -0.094, -0.010), (0.0175, 0.028, 0.0165)), 0.006)
        c.cut(c.ball((s * 0.070, -0.030, -0.006), (0.012, 0.024, 0.022)), 0.010)
    c.cut(np.maximum(np.abs(c.x) - 0.011 + (c.z + 0.034) * 0.32, np.maximum(np.abs(c.z + 0.040) - 0.016, c.y + 0.075)), 0.004)
    c.add(c.ball((0, -0.070, -0.068), (0.032, 0.030, 0.020)), 0.012)
    if jaw:
        c.add(c.string([(-0.046, -0.012, -0.050), (-0.038, -0.050, -0.092), (0, -0.082, -0.100), (0.038, -0.050, -0.092), (0.046, -0.012, -0.050)], [0.009, 0.012, 0.014, 0.012, 0.009]), 0.008)
    teeth = np.abs(np.mod(c.x + 0.004, 0.008) - 0.004)
    joint(c, np.where((c.z < -0.066) & (c.z > -0.092) & (c.y < -0.06), teeth, 9), 0.0008, 0.006)
    c.weathered(0.0016, 0.05, seed)
    c.cracked(0.12, 0.0016, 0.006, seed + 1, 0.6)
    return c


def femur(seed, long=0.40):
    """A long bone along x."""
    h = long / 2
    c = Stone((-h - 0.03, -0.045, -0.040), (h + 0.03, 0.045, 0.040), 0.0088)
    c.add(c.string([(-h + 0.02, 0, 0), (-h * 0.4, 0.006, 0.004), (h * 0.4, 0.006, 0.004), (h - 0.02, 0, 0)], [0.017, 0.0125, 0.0125, 0.018]))
    for s in (-1, 1):
        for y in (-0.016, 0.017):
            c.add(c.ball((s * (h - 0.006), y, 0.002), (0.022, 0.019, 0.019)), 0.010)
    c.weathered(0.0015, 0.05, seed)
    return c


def bonepile(heads, longs, seed, spread, high, r=None):
    """Skulls and long bones on each other. `spread(rnd, k)` gives where the k-th of them lies."""
    rnd = np.random.default_rng(seed)
    a, b = [skull(seed + i, i != 1).body(CUT, 1.0, True) for i in range(2)], femur(seed + 9).body(CUT, 0.7, True)
    out = []
    for i in range(longs):
        x, y, z = spread(rnd, i / longs, False)
        out.append(b.moved(put(x, y, z, rnd.uniform(-70, 70) if r is None else rnd.uniform(0, 360), rnd.uniform(0.85, 1.1), (rnd.uniform(-20, 20), rnd.uniform(-9, 9)))))
    for i in range(heads):
        x, y, z = spread(rnd, i / heads, True)
        out.append(a[i % 2].moved(put(x, y, z, rnd.uniform(-60, 60) if r is None else rnd.uniform(0, 360), rnd.uniform(0.92, 1.12), (rnd.uniform(-22, 26), rnd.uniform(-24, 24)))))
    return out


def ossuary():
    """Shelves in the wall, full of those who had no grave of their own. 2.3 wide, 2.55 high."""
    c = Stone((-1.24, -0.52, -0.03), (1.24, 0.14, 2.66), 0.0122)
    c.add(bar(c, -0.42, 0.0, 2.36, 1.10))
    for i in range(3):
        z = 0.34 + i * 0.66
        x = np.abs(c.x) - 0.505
        q = np.hypot(np.maximum(np.abs(x) - 0.30, 0), np.maximum(c.z - z - 0.30, 0)) - 0.145
        c.cut(np.maximum(np.maximum(np.where(c.z > z + 0.30, q, np.abs(x) - 0.445), z - c.z), np.maximum(c.y + 0.02, -0.60 - c.y)), 0.004)
        c.add(bar(c, -0.455, z - 0.075, z, 1.12), 0.004)
    c.add(bar(c, -0.49, 0.0, 0.16, 1.16), 0.004)
    c.add(bar(c, -0.48, 2.32, 2.44, 1.16), 0.004)
    c.add(roll(c, -0.45, 2.31, 0.036, 1.13), 0.006)
    # A gable with a small sign.
    c.add(np.maximum(np.maximum(c.z - 2.62 + np.abs(c.x) * 0.17, 2.40 - c.z), np.maximum(-0.34 - c.y, np.maximum(c.y - 0.12, np.abs(c.x) - 1.05))), 0.004)
    aged(c, 9061, 0.040, 0.62, 0.45)
    bones = []
    for i in range(3):
        for s in (-1, 1):
            z = 0.34 + i * 0.66
            full = [(5, 6), (4, 7), (5, 5), (3, 8), (4, 4), (2, 6)][i * 2 + (s > 0)]

            def lies(rnd, t, head, s=s, z=z):
                if head:
                    return s * 0.505 + (t - 0.4) * 0.80 + rnd.uniform(-0.03, 0.03), -0.29 + rnd.uniform(-0.05, 0.04), z + 0.20 + rnd.uniform(-0.03, 0.03)
                return s * 0.505 + rnd.uniform(-0.24, 0.24), -0.22 + rnd.uniform(-0.13, 0.10), z + 0.035 + 0.075 * t
            bones += bonepile(*full, 9070 + i * 7 + s, lies, 0.3)
    return Model('ossuary', [c.body(TRIM, 1.0, behind=0.08), *bones], (11000, 2300, 140), 1024, back=0.0, far=0.4)


def bones():
    """What is left of two or three of them in a corner, 1.3 across and as high as a hand."""
    def lies(rnd, t, head):
        a, d = rnd.uniform(0, 6.28), (0.10 + 0.32 * t if head else 0.52 * math.sqrt(t))
        return math.cos(a) * d, math.sin(a) * d, (0.085 + 0.10 * (1 - t) if head else 0.028 + 0.055 * (1 - t))
    out = bonepile(5, 13, 9101, lies, 0.2, 1)
    # A cage of ribs, open above.
    c = Stone((-0.30, -0.22, -0.01), (0.30, 0.24, 0.26), 0.0072)
    c.add(c.string([(-0.24, 0, 0.035), (0, 0.01, 0.030), (0.24, 0, 0.040)], [0.017, 0.019, 0.015]))
    for i in range(6):
        x = -0.20 + i * 0.075
        w = 0.125 + 0.03 * math.sin(i * 0.9)
        for s in (-1, 1):
            c.add(c.string([(x, 0, 0.035), (x + 0.012, s * w, 0.070), (x + 0.030, s * w * 1.12, 0.130), (x + 0.045, s * w * 0.78, 0.185 - 0.012 * i)], [0.0095, 0.0095, 0.0085, 0.0070]), 0.006)
    c.weathered(0.0012, 0.05, 9111)
    out.append(c.body(CUT, 1.1, True).moved(put(0.34, -0.22, 0, 35)))
    return Model('bones', out, (4600, 1100, 180), 512, far=0.3)


# ---------------------------------------------------------------- piers

def pierfoot():
    """Around the foot of a pier 0.9 wide that stands 1.07 out of its wall. y = 0 is its front."""
    c = Stone((-0.66, -0.22, -0.04), (0.66, 1.12, 0.62), 0.0125)
    x, y = np.abs(c.x), np.maximum(-c.y, c.y - 9)
    out = lambda w: np.maximum(np.maximum(x - 0.45 - w, y - w), c.y - 1.10)
    course = lambda w, a, b: np.maximum(out(w), np.maximum(a - c.z, c.z - b))
    c.add(course(0.135, 0.0, 0.26))
    c.add(course(0.085, 0.22, 0.36), 0.004)
    t = np.maximum(x - 0.45, y)
    c.add(np.maximum(np.hypot(t - 0.055, c.z - 0.395) - 0.042, c.y - 1.10), 0.008)
    c.add(course(0.045, 0.36, 0.48), 0.006)
    c.add(np.maximum(np.hypot(t - 0.028, c.z - 0.485) - 0.026, c.y - 1.10), 0.006)
    c.cut(np.maximum(np.maximum(x - 0.40, 0.05 - c.y), np.maximum(-0.1 - c.z, c.z - 0.7)))
    aged(c, 9121, 0.045, 0.68)
    return Model('pierfoot', [c.body(TRIM, 1.0)], (2300, 560, 120), 512, far=0.4)


def pierhead():
    """The same at its upper end: z = 0 is the vault."""
    c = Stone((-0.68, -0.26, -0.68), (0.68, 1.12, 0.06), 0.0125)
    x, y = np.abs(c.x), -c.y
    t = np.maximum(x - 0.45, y)
    course = lambda w, a, b: np.maximum(np.maximum(t - w, c.y - 1.10), np.maximum(a - c.z, c.z - b))
    c.add(np.maximum(np.hypot(t - 0.026, c.z + 0.60) - 0.030, c.y - 1.10))
    c.add(course(0.02, -0.60, 0.05))
    # It widens towards what it carries.
    c.add(np.maximum(np.maximum(t - 0.03 - 0.13 * step(-0.50, -0.16, c.z), c.y - 1.10), np.maximum(-0.52 - c.z, c.z - 0.0)), 0.01)
    c.add(course(0.175, -0.17, 0.05), 0.004)
    c.add(np.maximum(np.hypot(t - 0.165, c.z + 0.175) - 0.024, c.y - 1.10), 0.006)
    # Leaves that bend out under the slab.
    for px, py, ang in [(-0.30, -0.02, -90), (0, -0.02, -90), (0.30, -0.02, -90)] + [(s * 0.47, q, 0 if s > 0 else 180) for s in (-1, 1) for q in (0.18, 0.48, 0.78)]:
        w = math.radians(ang)
        dx, dy = math.cos(w), math.sin(w)
        c.add(c.string([(px, py, -0.52), (px + dx * 0.045, py + dy * 0.045, -0.36), (px + dx * 0.12, py + dy * 0.12, -0.24), (px + dx * 0.165, py + dy * 0.165, -0.27)], [0.070, 0.072, 0.052, 0.030]), 0.016)
    c.cut(np.maximum(np.maximum(x - 0.40, 0.05 - c.y), np.abs(c.z) - 0.9))
    aged(c, 9131, 0.036, 0.6)
    return Model('pierhead', [c.body(TRIM, 1.0)], (3000, 640, 120), 512, floor=False, far=0.4)


# ---------------------------------------------------------------- what hangs, and what has fallen

def eye_chain(points, seed, each=0.13, r=0.046, thick=0.0125, stepsize=0.0088):
    """A heavier chain than that of the small lamps."""
    p = [Vector(q) for q in points]
    long = (p[1] - p[0]).length
    n = max(2, round(long / each))
    w = (p[1] - p[0]).normalized()
    c = Stone([min(a[i] for a in p) - 0.07 for i in range(3)], [max(a[i] for a in p) + 0.07 for i in range(3)], stepsize)
    side = w.cross(Vector((0.3, 0.9, 0.1))).normalized()
    other = w.cross(side)
    for i in range(n):
        k = (i % 2) * PI / 2 + 0.2 * math.sin(i * 1.7)
        c.add(link_(c, p[0].lerp(p[1], i / n) - w * 0.022, p[0].lerp(p[1], (i + 1) / n) + w * 0.022, side * math.cos(k) + other * math.sin(k), r, thick))
    return c


DISH = [(-0.44, 0.12), (-0.40, 0.30), (-0.30, 0.52), (-0.16, 0.69), (-0.02, 0.79), (0.07, 0.83)]


def dish(c):
    q, a = polar(c)
    c.add(turned(c, DISH))
    c.cut(turned(c, [(z + 0.045, r - 0.05) for z, r in DISH] + [(0.30, 0.80)]), 0.004)
    # A band around its edge, straps down its sides, a knob below.
    c.add(np.maximum(np.abs(q - 0.835) - 0.018, np.abs(c.z - 0.035) - 0.055), 0.003)
    want = np.interp(c.z, [p[0] for p in DISH], [p[1] for p in DISH])
    n = 12
    t = np.mod(a + PI / n, 2 * PI / n) - PI / n
    c.add(np.maximum(np.maximum(np.abs(q * np.sin(t)) - 0.026, np.abs(q * np.cos(t) - want) - 0.018), np.maximum(-0.42 - c.z, c.z - 0.05)) * 0.85, 0.003)
    c.add(turned(c, [(-0.62, 0.004), (-0.60, 0.040), (-0.555, 0.055), (-0.52, 0.030), (-0.49, 0.060), (-0.46, 0.13), (-0.42, 0.14)]), 0.006)
    # Teeth on its edge: they hold what burns.
    for i in range(n):
        w = (i + 0.5) * 2 * PI / n
        e = lambda k, h: (math.cos(w) * k, math.sin(w) * k, h)
        c.add(c.string([e(0.82, 0.06), e(0.855, 0.13), e(0.90, 0.185)], [0.024, 0.017, 0.006]), 0.004)


def bowl():
    """A bowl of fire on three chains that meet in a ring. z = 0 is where its coals lie, the ring is at 1.0. 1.75 wide."""
    c = Stone((-0.98, -0.98, -0.66), (0.98, 0.98, 0.24), 0.0112)
    dish(c)
    for i in range(3):
        a = i * 2 * PI / 3 + PI / 6
        c.add(c.ring((math.cos(a) * 0.855, math.sin(a) * 0.855, 0.10), 0.046, 0.015, euler(90, 0, math.degrees(a))), 0.004)
    chains = [forged(eye_chain([(math.cos(a) * 0.845, math.sin(a) * 0.845, 0.14), (math.cos(a) * 0.05, math.sin(a) * 0.05, 0.96)], 9201 + i), 9205 + i, 0.8) for i, a in enumerate(k * 2 * PI / 3 + PI / 6 for k in range(3))]
    top = Stone((-0.13, -0.13, 0.86), (0.13, 0.13, 1.16), 0.0070)
    top.add(top.ring((0, 0, 1.01), 0.072, 0.019, euler(90, 0, 20)))
    return Model('bowl', [forged(c, 9211, 1.2), *chains, forged(top, 9215, 0.4), *coals(0.70, 0.0, 9217)], (7600, 1800, 320), 512, floor=False, far=0.5)


def bowltorn():
    """The same after it has come down: split in two, flat enough to step over, with the end of its chain and dead coals."""
    c = Stone((-0.98, -0.98, -0.66), (0.98, 0.98, 0.24), 0.0112)
    dish(c)
    c.d = np.maximum(c.d, c.z - 0.22)
    a = Stone.__new__(Stone)
    a.lo, a.step, a.x, a.y, a.z, a.d, a.low = c.lo, c.step, c.x, c.y, c.z, c.d.copy(), None
    c.broken(9221, 0.5, ((0.12, 0.05, 0), (1, 0.35, 0.15)), 0.16)
    a.broken(9221, 0.5, ((0.12, 0.05, 0), (-1, -0.35, -0.15)), 0.16)
    k = Stone((-0.9, -0.9, -0.04), (0.9, 0.9, 0.12), 0.0100)
    rnd = np.random.default_rng(9225)
    for i in range(34):
        w, d = rnd.uniform(0, 6.28), 0.2 + 0.62 * math.sqrt(rnd.uniform(0, 1))
        s = rnd.uniform(0.022, 0.050)
        k.add(k.box((math.cos(w) * d, math.sin(w) * d, s * 0.5), (s, s * 0.8, s * 0.7), euler(*rnd.uniform(0, 360, 3)), 0.006))
    k.chipped(0.012, 0.6, 9227, 0.05)
    ends = []
    for i, (x0, y0, x1, y1) in enumerate(((0.35, 0.55, 0.95, 0.75), (-0.2, -0.62, -0.75, -0.95))):
        ends.append(forged(eye_chain([(x0, y0, 0.05), (x1, y1, 0.03)], 9231 + i), 9235 + i, 0.5))
    one = forged(c, 9241, 1.0).moved(Matrix.Translation((-0.22, 0.02, 0.36)) @ Matrix.Scale(0.62, 4, (0, 0, 1)) @ euler(0, -7, 12))
    two = forged(a, 9245, 1.0).moved(Matrix.Translation((0.40, -0.10, 0.20)) @ Matrix.Scale(0.70, 4, (0, 0, 1)) @ euler(9, 26, -14))
    return Model('bowl-torn', [one, two, k.body(ROUGH, 0.7), *ends], (4600, 1100, 220), 512, far=0.4)


def weight():
    """What pulls a chain down again: a block of iron with a ring to hold on to. z = 0 is where it hangs from, 0.78 long."""
    c = Stone((-0.26, -0.26, -0.84), (0.26, 0.26, 0.05), 0.0070)
    c.add(turned(c, [(-0.60, 0.145), (-0.585, 0.17), (-0.40, 0.17), (-0.385, 0.155), (-0.36, 0.17), (-0.24, 0.17), (-0.20, 0.13), (-0.16, 0.06), (-0.12, 0.05)], shape=lambda a: ngon(a, 6, 0.35)))
    c.add(c.ring((0, 0, -0.06), 0.052, 0.018, euler(90, 0, 0)), 0.004)
    c.add(c.ring((0, 0, -0.70), 0.105, 0.021, euler(90, 0, 90)), 0.006)
    c.cut(np.maximum(np.hypot(c.x, c.z + 0.48) - 0.052, np.abs(np.abs(c.y) - 0.17) - 0.018), 0.004)
    return Model('weight', [forged(c, 9251, 1.0)], (1500, 420, 110), 256, floor=False, far=0.3)


def crane():
    """What a chain runs over at an edge: a post, an arm that turns out over the drop, a wheel at its end and a winch. The edge is y = 0, the chain
    hangs from (0, -0.78, 1.54); the post stands behind the edge and to the side, where nobody lands."""
    p, tip = (-0.54, 0.36), (0.0, -0.78)
    c = Stone((-0.80, -0.96, -0.03), (0.16, 0.62, 1.80), 0.0098)
    c.add(c.tube((*p, 0.012), 0.165, 0.026))
    rivets(c, [(p[0] + 0.12 * math.cos(a), p[1] + 0.12 * math.sin(a), 0.040) for a in np.arange(6) * PI / 3], 0.019)
    c.add(c.limb((*p, 0.0), (*p, 0.16), 0.080, 0.048), 0.014)
    c.add(c.limb((*p, 0.1), (*p, 1.69), 0.041, 0.036), 0.010)
    for z in (0.44, 1.04, 1.52):
        c.add(c.tube((*p, z), 0.056, 0.022), 0.004)
    c.add(c.ball((*p, 1.74), (0.046, 0.046, 0.060)), 0.008)
    # The arm goes on behind the post, so that it does not look as if it would fall.
    ux, uy = tip[0] - p[0], tip[1] - p[1]
    d = math.hypot(ux, uy)
    ux, uy = ux / d, uy / d
    at = lambda s, z: (p[0] + ux * s, p[1] + uy * s, z)
    c.add(c.limb(at(-0.16, 1.60), at(d - 0.10, 1.63), 0.033, 0.026), 0.012)
    c.add(c.string([at(0.03, 1.00), at(0.24, 1.16), at(0.50, 1.40), at(0.74, 1.60)], [0.024, 0.022, 0.021, 0.018]), 0.010)
    c.add(c.string([at(0.40, 1.60), at(0.47, 1.50), at(0.40, 1.44), at(0.34, 1.49), at(0.37, 1.545)], [0.012, 0.013, 0.012, 0.010, 0.006]), 0.004)
    # Two cheeks and the wheel between them.
    turn = euler(90, 0, math.degrees(math.atan2(uy, ux)))
    for s in (-1, 1):
        q = (tip[0] - uy * 0.046 * s - ux * 0.06, tip[1] + ux * 0.046 * s - uy * 0.06, 1.63)
        c.add(c.tube(q, 0.062, 0.008, turn), 0.003)
    c.add(np.maximum(c.tube((tip[0] - ux * 0.02, tip[1] - uy * 0.02, 1.62), 0.105, 0.026, turn), -c.ring((tip[0] - ux * 0.02, tip[1] - uy * 0.02, 1.62), 0.114, 0.020, turn)), 0.002)
    c.add(c.string([(tip[0], tip[1], 1.60), (tip[0], tip[1], 1.52)], [0.013, 0.013]), 0.003)
    # The winch, with a handle.
    side = euler(90, 0, math.degrees(math.atan2(uy, ux)) + 90)
    c.add(c.tube(at(0.10, 0.74), 0.066, 0.115, side), 0.004)
    for s in (0.0, 0.20):
        c.add(c.tube(at(s, 0.74), 0.098, 0.011, side), 0.003)
    c.add(c.string([at(0.21, 0.74), at(0.27, 0.74), at(0.275, 0.90), at(0.36, 0.905)], [0.014, 0.014, 0.013, 0.017]), 0.003)
    return Model('crane', [iron(c, 9291, 1.0)], (4200, 1000, 220), 512, floor=False, far=0.35)


def coil():
    """The chain and its weight as they lie above before anybody has let them down. 0.75 across."""
    parts = []
    rnd = np.random.default_rng(9261)
    for k, (r, h) in enumerate(((0.30, 0.035), (0.23, 0.095), (0.15, 0.150))):
        n = max(5, round(2 * PI * r / 0.125))
        c = Stone((-r - 0.10, -r - 0.10, h - 0.07), (r + 0.10, r + 0.10, h + 0.08), 0.0090)
        for i in range(n):
            a, b = i * 2 * PI / n, (i + 1) * 2 * PI / n
            w = Vector((math.cos(b) - math.cos(a), math.sin(b) - math.sin(a), 0)).normalized() * 0.02
            z0, z1 = h + rnd.uniform(-0.008, 0.008), h + rnd.uniform(-0.008, 0.008)
            side = Vector((0, 0, 1)) if i % 2 else Vector((math.cos(a), math.sin(a), 0.4))
            c.add(link_(c, (math.cos(a) * r - w.x, math.sin(a) * r - w.y, z0), (math.cos(b) * r + w.x, math.sin(b) * r + w.y, z1), side, 0.044, 0.0125))
        parts.append(forged(c, 9265 + k, 1.0))
    c = Stone((-0.22, -0.22, -0.02), (0.22, 0.22, 0.42), 0.0078)
    c.add(c.tube((0.02, 0, 0.17), 0.135, 0.17, euler(68, 0, 25)))
    parts.append(forged(c, 9271, 0.7).moved(put(0.36, 0.05, 0.0)))
    return Model('coil', parts, (3200, 800, 180), 256, far=0.25)


def chips():
    """Where hands and boots have broken an edge: fresh, pale stone in shallow bites, 2.6 along x. y = 0 is the edge, z = 0 the ground behind it."""
    c = Stone((-1.36, -0.20, -0.42), (1.36, 0.52, 0.10), 0.0100)
    rnd = np.random.default_rng(9281)
    for i in range(11):
        x = -1.2 + i * 0.24 + rnd.uniform(-0.06, 0.06)
        w, d, h = rnd.uniform(0.09, 0.21), rnd.uniform(0.08, 0.24), rnd.uniform(0.020, 0.045)
        q = c.box((x, 0.02 + d * 0.4, h * 0.30), (w, d, h), euler(rnd.uniform(-7, 7), rnd.uniform(-6, 6), rnd.uniform(-30, 30)), 0.004)
        c.add(q)
        if i % 2:
            c.add(c.box((x + 0.05, -0.02, -rnd.uniform(0.08, 0.22)), (w * 0.7, 0.05, rnd.uniform(0.06, 0.13)), euler(rnd.uniform(-9, 9), 0, rnd.uniform(-14, 14)), 0.004))
    c.chipped(0.034, 0.85, 9283, 0.10)
    c.weathered(0.006, 0.07, 9285)
    return Model('chips', [c.body(CUT, 1.0)], (1700, 420, 110), 256, floor=False, far=0.2)


# ---------------------------------------------------------------- one great thing for each hall

def altar():
    """A block of stone under little arches, and behind it a wall of niches that ends in three points. 2.7 wide, 3.3 high; it looks to -y."""
    c = Stone((-1.42, -0.86, -0.03), (1.42, 0.62, 1.26), 0.0135)
    c.add(c.box((0, -0.10, 0.09), (1.36, 0.70, 0.10), soft=0.014))
    c.add(c.box((0, -0.16, 0.60), (1.05, 0.44, 0.46), soft=0.010))
    c.add(c.box((0, -0.16, 1.075), (1.17, 0.55, 0.060), soft=0.018), 0.004)
    c.add(c.box((0, -0.16, 0.985), (1.10, 0.49, 0.032), soft=0.012), 0.010)
    x = np.mod(c.x + 1.05, 0.42) - 0.21
    o = lancet(x, c.z, 0.145, 0.62, 0.20)
    c.cut(np.maximum(np.maximum(o, 0.26 - c.z), np.maximum(np.abs(c.x) - 1.0, np.abs(c.y + 0.60) - 0.075)), 0.006)
    c.add(np.maximum(np.maximum(np.hypot(o - 0.022, c.y + 0.595) - 0.018, 0.30 - c.z), np.abs(c.x) - 1.03), 0.004)
    # Wax and what else has run down.
    c.add(c.ball((0.62, -0.46, 1.12), (0.16, 0.13, 0.035)), 0.03)
    c.add(c.string([(0.60, -0.70, 1.12), (0.61, -0.725, 1.00), (0.60, -0.72, 0.86)], [0.030, 0.024, 0.018]), 0.02)
    aged(c, 9301, 0.042, 0.62, 0.5)
    r = Stone((-1.44, 0.02, 0.0), (1.44, 0.66, 3.42), 0.0148)
    r.add(r.box((0, 0.46, 1.10), (1.30, 0.14, 1.10), soft=0.012))
    r.add(r.box((0, 0.42, 0.11), (1.38, 0.22, 0.12), soft=0.012))
    for x0, a, z0, h, k in ((-0.86, 0.36, 1.78, 0.62, 0.92), (0.86, 0.36, 1.78, 0.62, 0.92), (0, 0.44, 2.10, 0.82, 1.0)):
        o = lancet(r.x - x0, r.z, a, z0, h)
        r.add(np.maximum(np.maximum(o - 0.085, 1.1 - r.z), np.abs(r.y - 0.46) - 0.14), 0.002)
        r.cut(np.maximum(np.maximum(o + 0.02, 1.36 - r.z), r.y - 0.43), 0.004)
        r.add(np.maximum(np.hypot(o - 0.055, r.y - 0.315) - 0.036, 1.40 - r.z), 0.006)
        r.add(r.ball((x0, 0.40, z0 + h + 0.16), (0.070, 0.070, 0.095)), 0.03)
    for s in (-1, 0, 1, 2):
        shaft_(r, (s - 0.5) * 0.86, 0.31, 1.24, 2.02, 0.050)
    r.add(np.maximum(np.maximum(np.abs(r.z - 1.24) - 0.05, np.abs(r.x) - 1.36), np.abs(r.y - 0.42) - 0.20), 0.004)
    hearth(r, 0, 2.16, 0.40, 0.42, 0.045)
    aged(r, 9311, 0.040, 0.62, 0.55)
    return Model('altar', [c.body(TRIM, 1.0), r.body(TRIM, 1.0)], (9000, 2100, 760), 1024, far=0.8)


def throne():
    """A seat for one who is much larger than we are, on two steps. 2.4 wide, 4.1 high; it looks to -y."""
    c = Stone((-1.24, -1.42, -0.02), (1.24, 0.92, 4.22), 0.0185)
    c.add(c.box((0, -0.24, 0.11), (1.18, 1.12, 0.12), soft=0.016))
    c.add(c.box((0, -0.12, 0.31), (0.98, 0.90, 0.10), soft=0.016), 0.004)
    c.add(c.box((0, 0.02, 0.72), (0.78, 0.64, 0.34), soft=0.014))
    c.add(c.box((0, -0.06, 1.05), (0.70, 0.66, 0.055), soft=0.022), 0.006)
    # Its back becomes a point, and two towers stand beside it.
    o = lancet(c.x, c.z, 0.60, 2.70, 1.02)
    c.add(np.maximum(np.maximum(o - 0.12, 0.4 - c.z), np.abs(c.y - 0.62) - 0.16), 0.004)
    c.cut(np.maximum(np.maximum(o + 0.02, 1.36 - c.z), c.y - 0.53), 0.006)
    c.add(np.maximum(np.hypot(o - 0.06, c.y - 0.455) - 0.046, 1.36 - c.z), 0.008)
    hearth(c, 0, 2.62, 0.44, 0.525, 0.055)
    e = lambda a: ngon(a, 8, 0.0)
    for s in (-1, 1):
        c.add(turned(c, [(0.35, 0.21), (0.52, 0.21), (0.56, 0.165), (2.92, 0.165), (2.98, 0.215), (3.06, 0.215), (3.10, 0.155), (3.72, 0.02)], (s * 0.80, 0.62), e), 0.004)
        c.add(c.ball((s * 0.80, 0.62, 3.76), 0.055), 0.01)
        for k in range(6):
            w = k * PI / 3
            c.add(c.ball((s * 0.80 + math.cos(w) * 0.105, 0.62 + math.sin(w) * 0.105, 3.34), (0.04, 0.04, 0.05)), 0.012)
        # Arms, each of which ends in a curl.
        c.add(c.box((s * 0.80, -0.02, 1.02), (0.13, 0.58, 0.44), soft=0.014), 0.004)
        c.add(c.box((s * 0.80, -0.04, 1.50), (0.165, 0.64, 0.050), soft=0.020), 0.006)
        c.add(c.tube((s * 0.80, -0.62, 1.40), 0.155, 0.170, euler(0, 90, 0)), 0.006)
        c.cut(np.maximum(np.abs(np.hypot(c.y + 0.62, c.z - 1.40) - 0.092) - 0.013, 0.150 - np.abs(np.abs(c.x) - 0.80)), 0.004)
        q = lancet(c.y + 0.02, c.z, 0.30, 0.98, 0.26)
        c.cut(np.maximum(np.maximum(q, 0.70 - c.z), 0.095 - np.abs(np.abs(c.x) - 0.80)), 0.006)
    aged(c, 9321, 0.050, 0.66, 0.6)
    return Model('throne', [c.body(TRIM, 1.0)], (8200, 1900, 720), 1024, far=0.9)


def well():
    """A round well with a rim that ropes have cut into, two posts with a beam, and a wheel for the chain. 2.5 wide, 2.9 high."""
    c = Stone((-1.30, -1.30, -0.02), (1.30, 1.30, 1.02), 0.0150)
    e = lambda a: ngon(a, 12, 0.35)
    c.add(turned(c, [(0, 1.24), (0.14, 1.24), (0.17, 1.12), (0.22, 1.04), (0.70, 1.02), (0.74, 1.10), (0.80, 1.14), (0.90, 1.14)], shape=e))
    c.cut(turned(c, [(0.10, 0.74), (1.10, 0.76)]), 0.012)
    q, a = polar(c)
    t = (np.mod(a / (2 * PI) * 12 + 0.5, 1) - 0.5) * 2 * PI / 12
    f = lancet(q * np.sin(t), c.z, 0.155, 0.46, 0.17)
    c.cut(np.maximum(np.maximum(f, 0.28 - c.z), 0.965 - q * np.cos(t)), 0.006)
    joint(c, np.where((c.z > 0.74), np.sin(t + PI / 12) * q, 9), 0.006, 0.02)
    for w in (0.5, 0.62, 2.6, 3.9, 4.02):
        c.cut(np.maximum(np.hypot(q * np.sin(a - w), c.z - 0.93) - 0.045, 0.60 - q), 0.012)
    aged(c, 9331, 0.050, 0.68, 0.5)
    p = Stone((-1.26, -0.30, 0.10), (1.26, 0.30, 3.00), 0.0135)
    for s in (-1, 1):
        p.add(p.box((s * 1.05, 0, 1.42), (0.085, 0.095, 1.30), euler(0, s * -2, 0), 0.012))
        p.add(p.limb((s * 0.98, 0, 1.95), (s * 0.48, 0, 2.55), 0.055), 0.006)
    p.add(p.box((0, 0, 2.62), (1.22, 0.100, 0.105), euler(0, 1.2, 0), 0.014), 0.004)
    p.ages()
    p.d = p.d + 0.006 * p.noise(0.12, 9333, 3, stretch=(1, 1, 0.15)) + 0.003 * p.noise(0.04, 9334, 1)
    g = Stone((-0.36, -0.12, 1.96), (0.36, 0.12, 2.64), 0.0085)
    g.add(np.maximum(np.maximum(np.abs(np.hypot(g.x, g.z - 2.26) - 0.225) - 0.035, np.abs(g.y) - 0.045), -(np.hypot(np.hypot(g.x, g.z - 2.26) - 0.275, g.y) - 0.036)))
    for i in range(5):
        w = i * 2 * PI / 5
        g.add(g.limb((0, 0, 2.26), (math.cos(w) * 0.21, 0, 2.26 + math.sin(w) * 0.21), 0.018), 0.004)
    g.add(g.tube((0, 0, 2.26), 0.042, 0.085, euler(90, 0, 0)), 0.004)
    for s in (-1, 1):
        g.add(g.box((0, s * 0.078, 2.42), (0.028, 0.010, 0.18), soft=0.004), 0.003)
    down = [forged(eye_chain([(s * 0.265, 0, 2.24), (s * 0.265, 0, 0.42 if s > 0 else 1.10)], 9341 + s), 9345 + s, 0.8) for s in (-1, 1)]
    w = Stone((-0.80, -0.80, 0.40), (0.80, 0.80, 0.52), 0.02)
    w.add(w.tube((0, 0, 0.45), 0.76, 0.03))
    return Model('well', [c.body(TRIM, 1.0), p.body(WOOD, 0.8), forged(g, 9351, 0.8), *down, w.body(DARK, 0.05)], (8600, 2000, 560), 1024, far=0.8)


def bell():
    """A great bell that has come down through the vault: tilted, torn, half in the floor, its beam beside it. 2.6 across, 2.2 high."""
    c = Stone((-1.22, -1.22, -0.70), (1.22, 1.22, 2.08), 0.0165)
    line = [(-0.62, 1.10), (-0.50, 1.12), (-0.42, 1.08), (-0.20, 0.96), (0.20, 0.80), (0.70, 0.68), (1.15, 0.62), (1.42, 0.54), (1.56, 0.38), (1.62, 0.20), (1.64, 0.05)]
    c.add(turned(c, line))
    c.cut(turned(c, [(-0.90, 1.02), (-0.50, 1.00), (-0.20, 0.87), (0.20, 0.71), (0.70, 0.60), (1.15, 0.54), (1.36, 0.45), (1.46, 0.20)]), 0.004)
    q, a = polar(c)
    want = np.interp(c.z, [p[0] for p in line], [p[1] for p in line])
    for z in (-0.40, -0.34, -0.14, 0.62, 0.68, 1.12):
        c.add(np.maximum(np.hypot(q - want - 0.004, c.z - z) - 0.020, c.z - 1.5), 0.006)
    # A row of flames goes round it.
    n = 14
    t = (np.mod(a / (2 * PI) * n + 0.5, 1) - 0.5) * 2 * PI / n
    d = pane(q * np.sin(t), c.z - 0.24, 0.20)
    c.add(np.maximum(np.maximum(d, -(d + 0.022)), np.abs(q - want) - 0.022), 0.004)
    # Its crown.
    for i in range(3):
        w = i * PI / 3 + 0.2
        c.add(c.string([(math.cos(w) * 0.26 * s, math.sin(w) * 0.26 * s, z) for s, z in ((-1, 1.58), (-0.9, 1.80), (0, 1.94), (0.9, 1.80), (1, 1.58))], 0.050), 0.012)
    # The tear from its lip upwards.
    c.cut(np.maximum(np.abs(np.arctan2(np.sin(a + 1.95), np.cos(a + 1.95)) * q + 0.10 * np.sin(c.z * 5) + 0.05 * np.sin(c.z * 13)) - 0.055 * np.clip((0.62 - c.z) / 1.1, 0, 1), c.z - 0.60))
    c.broken(9361, 0.4, ((0.72, -0.66, -0.36), (0.72, -0.70, -0.55)), 0.10)
    c.ages()
    c.d = c.d + 0.0035 * c.noise(0.12, 9363, 3) + 0.0014 * c.noise(0.03, 9364, 1)
    tilt = Matrix.Translation((0.02, 0.0, 0.62)) @ euler(-13, 17, 0)
    b = Stone((-1.75, -0.20, -0.18), (1.75, 0.20, 0.18), 0.0140)
    b.add(b.box((0, 0, 0), (1.55, 0.135, 0.120), soft=0.012))
    b.broken(9371, 0.3, ((1.05, 0, 0), (1, 0.3, 0.2)), 0.22)
    b.d = b.d + 0.007 * b.noise(0.14, 9373, 3, stretch=(0.15, 1, 1))
    r = np.random.default_rng(9375)
    s = pebbles(r, 46, (-1.5, 1.5, -1.5, 1.5), (0.05, 0.20), 9377, lambda x, y: 1.0 if 0.95 < math.hypot(x, y) < 1.5 else 0.05, 0.0130)
    return Model('bell', [c.body(GOLD, 1.0).moved(tilt), b.body(WOOD, 0.7).moved(put(-0.55, 1.18, 0.16, -14, 1.0, (4, -5))), s.body(TRIM, 0.7)], (8600, 2000, 760), 1024, far=0.9)


def fallen():
    """A keeper three times as large as life, face up in four pieces, as he fell from his place long ago. 5.2 long, 1.3 high."""
    import kits_statues
    m = kits_statues.keeper()
    k = 2.55
    # He lies along x with his head to the right.
    lay = Matrix.Translation((-2.55, 0, 0.60)) @ Matrix.Scale(k, 4) @ euler(0, 90, 0) @ euler(0, 0, -90)
    whole = []
    for b in m.bodies:
        whole.append(b.mesh.copy())
        whole[-1].transform(lay)
    p = np.concatenate([kits_statues.coords(w) for w in whole])
    lo, hi = p.min(0) - 0.08, p.max(0) + 0.08
    out = []
    cuts = [((None), (-0.95, 0.35), (0.10, -0.10, 0.0, 3)), ((-0.95, 0.35), (0.70, -0.25), (0.02, 0.10, -7, -4)), ((0.70, -0.25), (1.72, 0.5), (0.16, -0.12, 9, 7)), ((1.72, 0.5), None, (0.46, 0.34, -28, 22))]
    for i, (a, b, (dx, dy, turn, tilt)) in enumerate(cuts):
        x0, x1 = (lo[0] if a is None else a[0] - 0.45), (hi[0] if b is None else b[0] + 0.45)
        c = Stone((x0, lo[1], lo[2]), (x1, hi[1], hi[2]), 0.0190)
        for w in whole:
            c.add(kits_statues.solid(c, w), 0.012)
        if a is not None:
            c.broken(9381 + i, 0.5, ((a[0], 0, 0.6), (-1, a[1], 0.12)), 0.20)
        if b is not None:
            c.broken(9382 + i, 0.5, ((b[0], 0, 0.6), (1, -b[1], -0.12)), 0.20)
        c.chipped(0.050, 0.75, 9391 + i, 0.30)
        c.weathered(0.007, 0.20, 9395 + i)
        c.cracked(0.9, 0.007, 0.05, 9399 + i, 0.55)
        mid = Vector(((max(x0, lo[0]) + min(x1, hi[0])) / 2, 0, 0.55))
        t = Matrix.Translation(mid + Vector((dx, dy, 0))) @ euler(tilt, 0, turn) @ Matrix.Translation(-mid)
        q = c.body(TRIM, 1.0, True).moved(t)
        low = kits_statues.coords(q.mesh)[:, 2].min()
        out.append(q.moved(Matrix.Translation((0, 0, -0.10 - low))))
    r = np.random.default_rng(9405)
    s = pebbles(r, 60, (-2.7, 2.9, -1.2, 1.2), (0.05, 0.22), 9407, lambda x, y: 0.9 if abs(y) > 0.45 else 0.3, 0.0150)
    return Model('fallen', [*out, s.body(TRIM, 0.7)], (11000, 2500, 900), 1024, far=0.8)


def ladle():
    """What a foundry pours with: a bucket as large as a cart, in an iron yoke on two trestles, still glowing inside. 3 wide, 2.7 high."""
    c = Stone((-1.10, -1.10, 0.28), (1.10, 1.10, 2.06), 0.0150)
    c.add(turned(c, [(0.36, 0.60), (0.40, 0.70), (0.62, 0.78), (1.80, 0.94), (1.86, 1.00), (1.98, 1.00)]))
    c.cut(turned(c, [(0.62, 0.62), (1.80, 0.82), (2.20, 0.86)]), 0.006)
    q, a = polar(c)
    for z, w in ((0.74, 0.80), (1.28, 0.875)):
        c.add(np.maximum(np.abs(q - w) - 0.030, np.abs(c.z - z) - 0.060), 0.003)
    c.add(c.limb((0, -0.90, 1.90), (0, -1.05, 1.99), 0.14, 0.10), 0.04)
    c.cut(c.limb((0, -0.70, 1.98), (0, -1.12, 2.05), 0.10, 0.075), 0.02)
    pts = [(math.cos(w) * k, math.sin(w) * k, z) for z, k in ((0.74, 0.832), (1.28, 0.905)) for w in np.linspace(0, 2 * PI, 19)[:-1]]
    rivets(c, pts, 0.022)
    for s in (-1, 1):
        c.add(c.tube((s * 0.98, 0, 1.36), 0.115, 0.115, euler(0, 90, 0)), 0.006)
    f = Stone((-1.56, -0.72, -0.02), (1.56, 0.72, 2.76), 0.0150)
    for s in (-1, 1):
        for y in (-1, 1):
            f.add(f.limb((s * 1.24, y * 0.58, 0.04), (s * 1.20, y * 0.07, 1.42), 0.062, 0.055))
            f.add(f.box((s * 1.24, y * 0.58, 0.03), (0.13, 0.12, 0.035), soft=0.008), 0.004)
        f.add(f.box((s * 1.23, 0, 0.52), (0.045, 0.46, 0.045), soft=0.008), 0.004)
        f.add(f.box((s * 1.20, 0, 1.36), (0.085, 0.20, 0.17), soft=0.012), 0.006)
        # The yoke it is lifted by.
        f.add(f.string([(s * 1.36, 0, 1.36), (s * 1.38, 0, 2.05), (s * 1.10, 0, 2.42), (0, 0, 2.50)], [0.052, 0.052, 0.056, 0.066]), 0.006)
    f.add(f.ring((0, 0, 2.62), 0.105, 0.034, euler(90, 0, 0)), 0.006)
    g = Stone((-0.90, -0.90, 1.62), (0.90, 0.90, 1.84), 0.0130)
    g.add(np.maximum(np.hypot(g.x, g.y) - 0.81, np.abs(g.z - 1.70) - 0.045))
    g.d = g.d + 0.022 * g.noise(0.17, 9413, 2)
    d = Stone((-0.90, -0.90, 1.62), (0.90, 0.90, 1.88), 0.0130)
    d.add(np.maximum(np.maximum(np.hypot(d.x, d.y) - 0.83, np.abs(d.z - 1.735) - 0.028), d.shards(0.30, 9415) * -1 + 0.026))
    return Model('ladle', [iron(c, 9411, 1.0), iron(f, 9412, 0.9), g.body(GLOW, 0.2), d.body(ROUGH, 0.3)], (7600, 1800, 700), 1024, far=0.8)


def hammer():
    """A hammer that water once lifted: a beam between two posts, its head over an anvil. 3.4 long, 2.9 high; it works along x."""
    w = Stone((-1.78, -0.62, -0.02), (1.78, 0.62, 2.98), 0.0165)
    for y in (-0.42, 0.42):
        w.add(w.box((0.40, y, 1.42), (0.150, 0.115, 1.42), soft=0.014))
        w.add(w.limb((0.95, y, 0.10), (0.42, y, 1.35), 0.075), 0.006)
        w.add(w.box((0.40, y, 0.10), (0.75, 0.140, 0.11), soft=0.014), 0.004)
    w.add(w.box((0.40, 0, 2.62), (0.170, 0.58, 0.12), soft=0.014), 0.004)
    w.add(w.box((0.05, 0, 1.62), (1.62, 0.115, 0.135), euler(0, 5, 0), 0.014))
    w.d = w.d + 0.006 * w.noise(0.13, 9421, 3, stretch=(0.5, 1, 0.3)) + 0.003 * w.noise(0.04, 9422, 1)
    c = Stone((-1.80, -0.52, -0.02), (1.80, 0.60, 2.12), 0.0145)
    # Its head, the anvil on a block, bands, an axle.
    c.add(c.box((-1.34, 0, 1.66), (0.235, 0.245, 0.33), euler(0, 5, 0), 0.020))
    c.add(c.box((-1.31, 0, 1.29), (0.165, 0.175, 0.090), euler(0, 5, 0), 0.016), 0.010)
    c.add(c.box((-1.30, 0, 0.94), (0.29, 0.20, 0.075), soft=0.018))
    c.add(c.box((-1.30, 0, 0.80), (0.15, 0.13, 0.13), soft=0.018), 0.05)
    c.add(c.limb((-1.02, 0, 0.955), (-0.74, 0, 0.985), 0.075, 0.022), 0.02)
    c.add(c.tube((0.40, 0, 1.60), 0.075, 0.57, euler(90, 0, 0)), 0.004)
    for x in (-1.02, -0.20, 1.02, 1.50):
        c.add(np.maximum(c.box((x, 0, 1.62 - (x - 0.05) * 0.0875), (0.040, 0.135, 0.156), euler(0, 5, 0), 0.006), -c.box((x, 0, 1.62 - (x - 0.05) * 0.0875), (0.09, 0.112, 0.132), euler(0, 5, 0), 0.006)), 0.0)
    rivets(c, [(-1.34 + dx, s * 0.247, 1.66 + dz) for s in (-1, 1) for dx in (-0.15, 0.15) for dz in (-0.22, 0.22)], 0.026)
    s = Stone((-1.80, -0.52, -0.02), (-0.78, 0.52, 0.76), 0.0130)
    s.add(s.box((-1.30, 0, 0.35), (0.42, 0.40, 0.36), soft=0.020))
    aged(s, 9431, 0.050, 0.7, 0.5)
    return Model('hammer', [w.body(WOOD, 0.9), iron(c, 9433, 1.1), s.body(TRIM, 0.8)], (7000, 1700, 680), 1024, far=0.8)


def orrery():
    """Rings of old gold that once turned around a star, on a foot of stone. 2.7 across, 3.5 high."""
    c = Stone((-0.82, -0.82, -0.02), (0.82, 0.82, 1.32), 0.0125)
    e = lambda a: ngon(a, 9, 0.0)
    c.add(turned(c, [(0, 0.78), (0.12, 0.78), (0.14, 0.70), (0.24, 0.70), (0.28, 0.58), (0.36, 0.42), (0.50, 0.34), (0.86, 0.30), (0.98, 0.36), (1.06, 0.46), (1.10, 0.50), (1.20, 0.50)], shape=e))
    q, a = polar(c)
    c.d = np.where((c.z > 0.40) & (c.z < 0.92), c.d + 0.014 * (1 - np.abs(np.sin(a * 9 / 2))), c.d)
    aged(c, 9441, 0.045, 0.66, 0.5)
    g = Stone((-1.36, -1.36, 0.98), (1.36, 1.36, 3.72), 0.0170)
    mid = (0, 0, 2.34)

    def hoop(big, wide, thick, turn):
        x, y, z = g.local(mid, turn)
        r = np.hypot(x, y)
        d = np.maximum(np.abs(r - big) - thick, np.abs(z) - wide)
        w = np.arctan2(y, x)
        # Marks for hours that nobody counts.
        return np.maximum(d, -np.maximum(np.maximum(np.abs(np.mod(w / (2 * PI) * 36 + 0.5, 1) - 0.5) * 2 * PI / 36 * r - 0.010, big + thick - 0.012 - r), np.abs(z) - wide * 0.6))
    g.add(hoop(1.24, 0.060, 0.030, euler(90, 0, 24)))
    g.add(hoop(1.10, 0.050, 0.026, euler(62, 18, -30)), 0.0)
    g.add(hoop(0.94, 0.045, 0.024, euler(18, 34, 0)), 0.0)
    g.add(g.limb((0, 0, 1.16), (0, 0, 1.42), 0.075, 0.045), 0.01)
    for t, b, r in ((0.6, 1.24, 0.095), (2.9, 1.10, 0.125), (4.6, 0.94, 0.075)):
        turn = {1.24: euler(90, 0, 24), 1.10: euler(62, 18, -30), 0.94: euler(18, 34, 0)}[b]
        v = turn @ Vector((math.cos(t) * b, math.sin(t) * b, 0))
        g.add(g.ball((v.x, v.y, v.z + mid[2]), r), 0.006)
    g.ages()
    g.d = g.d + 0.0016 * g.noise(0.10, 9443, 2)
    s = Stone((-0.36, -0.36, 1.98), (0.36, 0.36, 2.70), 0.0110)
    s.add(s.ball(mid, 0.26))
    for i in range(9):
        v = Vector((math.sin(i * 2.4) * math.cos(i * 1.3), math.cos(i * 2.4) * math.cos(i * 1.3), math.sin(i * 1.3)))
        s.cut(0.225 - (s.x * v.x + s.y * v.y + (s.z - mid[2]) * v.z))
    return Model('orrery', [c.body(TRIM, 1.0), g.body(GOLD, 1.2), s.body(GLOW, 0.3)], (8200, 1900, 740), 1024, far=0.7)


# ---------------------------------------------------------------- lands that have no masons

def furnace():
    """High in the wall of a foundry: an iron frame with bars, and behind it the fire that never went out. 2.4 wide, 3.6 high."""
    a, z0 = 0.86, 2.30
    c = Stone((-1.26, -0.44, -0.10), (1.26, 0.12, 3.60), 0.0145)
    o = np.where(c.z > z0, np.hypot(c.x, c.z - z0) - a, np.abs(c.x) - a)
    c.add(np.maximum(np.maximum(np.maximum(o - 0.22, -(o - 0.0)), 0.10 - c.z), np.maximum(-0.22 - c.y, c.y - 0.1)))
    c.add(np.maximum(np.hypot(o - 0.20, c.y + 0.22) - 0.040, 0.12 - c.z), 0.006)
    c.add(np.maximum(np.hypot(o - 0.02, c.y + 0.22) - 0.032, 0.12 - c.z), 0.006)
    c.add(c.box((0, -0.16, 0.06), (1.16, 0.20, 0.095), soft=0.014), 0.004)
    bars = np.maximum(np.abs(np.mod(c.x + 0.145, 0.29) - 0.145) - 0.026, np.abs(c.y + 0.10) - 0.026)
    c.add(np.maximum(np.maximum(bars, o - 0.02), 0.1 - c.z), 0.002)
    for z in (0.86, 1.60, 2.32):
        c.add(np.maximum(np.maximum(np.abs(c.z - z) - 0.045, np.abs(c.y + 0.125) - 0.020), o - 0.04), 0.003)
    t = np.linspace(0.16, PI - 0.16, 9)
    rivets(c, [(math.cos(w) * (a + 0.11), -0.225, z0 + math.sin(w) * (a + 0.11)) for w in t] + [(s * (a + 0.11), -0.225, z) for s in (-1, 1) for z in np.linspace(0.35, 2.15, 6)] + [(x * 0.29, -0.150, z) for x in range(-2, 3) for z in (0.86, 1.60, 2.32)], 0.027)
    # Two hoods of plate that catch the smoke.
    c.add(np.maximum(np.maximum(np.abs(np.hypot(c.x, c.z - z0) - a - 0.30) - 0.018, z0 + 0.30 - c.z), np.maximum(-0.40 - c.y, c.y - 0.1)), 0.004)
    g = Stone((-0.92, -0.06, 0.05), (0.92, 0.10, 3.20), 0.0200)
    p = np.where(g.z > z0, np.hypot(g.x, g.z - z0) - a, np.abs(g.x) - a)
    g.add(np.maximum(np.maximum(p - 0.03, 0.06 - g.z), np.abs(g.y - 0.02) - 0.035))
    g.d = g.d + 0.016 * g.noise(0.22, 9453, 2)
    return Model('furnace', [iron(c, 9451, 1.0), g.body(GLOW, 0.06)], (5200, 1200, 220), 512, floor=False, back=0.0, far=0.5)


def hooks():
    """A beam of iron on a wall with chains, hooks and tongs that nobody has taken down. 2.4 wide, 2.4 high from z = 0."""
    c = Stone((-1.28, -0.42, -0.06), (1.28, 0.10, 2.50), 0.0115)
    c.add(c.box((0, -0.10, 2.32), (1.18, 0.045, 0.060), soft=0.008))
    for s in (-0.95, 0, 0.95):
        c.add(c.box((s, -0.04, 2.32), (0.055, 0.09, 0.115), soft=0.008), 0.003)
        rivets(c, [(s, -0.135, 2.25), (s, -0.135, 2.39)], 0.022)
    parts = []
    for i, (x, low, end) in enumerate(((-0.78, 0.92, 'hook'), (-0.36, 1.46, 'ring'), (0.12, 0.62, 'hook'), (0.52, 1.24, 'tongs'), (0.90, 1.02, 'ring'))):
        c.add(c.string([(x, -0.14, 2.32), (x, -0.22, 2.30), (x, -0.235, 2.36)], [0.018, 0.017, 0.012]), 0.004)
        parts.append(forged(eye_chain([(x, -0.215, 2.27), (x + 0.01, -0.20, low)], 9471 + i), 9481 + i, 0.8))
        if end == 'hook':
            c.add(c.string([(x, -0.20, low), (x, -0.20, low - 0.12), (x + 0.09, -0.20, low - 0.24), (x + 0.02, -0.20, low - 0.34), (x - 0.09, -0.20, low - 0.28), (x - 0.115, -0.20, low - 0.19)], [0.022, 0.024, 0.028, 0.028, 0.020, 0.006]), 0.006)
        elif end == 'ring':
            c.add(c.ring((x, -0.20, low - 0.13), 0.125, 0.021, euler(90, 0, 12)), 0.004)
        else:
            for s in (-1, 1):
                c.add(c.string([(x, -0.20, low), (x + s * 0.13, -0.20, low - 0.18), (x - s * 0.03, -0.20, low - 0.42), (x - s * 0.10, -0.20, low - 0.72), (x - s * 0.045, -0.20, low - 0.86)], [0.018, 0.021, 0.021, 0.018, 0.012]), 0.004)
    return Model('hooks', [iron(c, 9461, 1.0), *parts], (5200, 1200, 220), 512, floor=False, back=0.0, far=0.4)


def spout():
    """A spring in a wall: a face that is neither man nor beast, and the basin under it. 1.7 wide, 2.5 high."""
    c = Stone((-0.94, -0.86, -0.02), (0.94, 0.12, 2.56), 0.0118)
    o = np.where(c.z > 1.66, np.hypot(c.x, c.z - 1.66) - 0.62, np.abs(c.x) - 0.62)
    c.add(np.maximum(np.maximum(o - 0.17, -c.z), np.maximum(-0.13 - c.y, c.y - 0.1)))
    c.cut(np.maximum(np.maximum(o, 0.62 - c.z), c.y + 0.045), 0.004)
    c.add(np.maximum(np.hypot(o - 0.14, c.y + 0.135) - 0.040, 0.70 - c.z), 0.006)
    # Fluted like a shell above.
    w = np.arctan2(c.z - 1.60, c.x)
    q = np.hypot(c.x, c.z - 1.60)
    c.add(np.maximum(np.maximum(np.maximum(q - 0.58, 0.20 - q), 1.62 - c.z), np.abs(c.y + 0.045) - 0.040 * np.abs(np.cos(w * 5.5)) - 0.004), 0.006)
    # The face.
    c.add(c.ball((0, -0.10, 1.26), (0.215, 0.155, 0.245)), 0.02)
    for s in (-1, 1):
        c.add(c.string([(s * 0.03, -0.235, 1.33), (s * 0.12, -0.215, 1.385), (s * 0.20, -0.13, 1.35)], [0.030, 0.034, 0.022]), 0.016)
        c.cut(c.ball((s * 0.085, -0.265, 1.295), (0.036, 0.045, 0.024)), 0.008)
        c.add(c.ball((s * 0.115, -0.205, 1.185), (0.060, 0.050, 0.060)), 0.03)
        for k in range(4):
            t = 0.35 + k * 0.62
            c.add(c.string([(s * math.sin(t) * 0.20, -0.07, 1.27 + math.cos(t) * 0.22), (s * math.sin(t + 0.12) * 0.31, -0.085, 1.27 + math.cos(t + 0.12) * 0.33), (s * math.sin(t + 0.40) * 0.36, -0.10, 1.27 + math.cos(t + 0.40) * 0.37)], [0.052, 0.040, 0.016]), 0.016)
    c.add(c.limb((0, -0.255, 1.345), (0, -0.295, 1.225), 0.026, 0.042), 0.016)
    c.cut(c.ball((0, -0.27, 1.115), (0.060, 0.11, 0.036)), 0.010)
    c.add(c.ring((0, -0.245, 1.115), 0.062, 0.018, euler(90, 0, 0), 1.0), 0.010)
    # The basin.
    b = lambda r0: np.hypot(c.x / 1.12, c.y + 0.02) - r0
    c.add(np.maximum(np.maximum(b(0.60 + 0.10 * step(0.20, 0.58, c.z)), c.y - 0.05), np.maximum(0.10 - c.z, c.z - 0.66)), 0.004)
    c.add(np.maximum(np.hypot(b(0.715), c.z - 0.645) - 0.040, c.y - 0.05), 0.006)
    c.add(np.maximum(np.maximum(b(0.50), c.y - 0.05), np.maximum(-c.z, c.z - 0.14)), 0.01)
    c.cut(np.maximum(np.maximum(b(0.61), c.y + 0.10), 0.40 - c.z), 0.010)
    aged(c, 9491, 0.036, 0.62, 0.45)
    return Model('spout', [c.body(TRIM, 1.0, behind=0.08)], (5600, 1300, 240), 512, back=0.0, far=0.5)


def lantern():
    """A lamp of iron and old glass on an arm out of a wall. Its light is 0.62 before the wall at z = 0."""
    c = Stone((-0.20, -0.88, -0.40), (0.20, 0.06, 0.66), 0.0066)
    c.add(c.box((0, -0.010, 0.28), (0.045, 0.018, 0.22), soft=0.005))
    c.add(c.string([(0, -0.02, 0.40), (0, -0.30, 0.50), (0, -0.55, 0.49), (0, -0.66, 0.42), (0, -0.62, 0.35)], [0.017, 0.016, 0.014, 0.013, 0.012]), 0.004)
    c.add(c.string([(0, -0.02, 0.14), (0, -0.16, 0.16), (0, -0.30, 0.30), (0, -0.33, 0.44), (0, -0.26, 0.42), (0, -0.25, 0.36)], [0.013, 0.012, 0.012, 0.011, 0.009, 0.006]), 0.004)
    m = (0, -0.62)
    e = lambda a: ngon(a, 6, 0.0)
    c.add(turned(c, [(0.19, 0.155), (0.205, 0.165), (0.225, 0.160), (0.33, 0.030), (0.36, 0.020)], m, e), 0.002)
    c.add(turned(c, [(-0.225, 0.030), (-0.205, 0.105), (-0.185, 0.120), (-0.170, 0.120)], m, e), 0.002)
    for i in range(6):
        a = i * PI / 3
        c.add(c.limb((math.cos(a) * 0.115, m[1] + math.sin(a) * 0.115, -0.18), (math.cos(a) * 0.150, m[1] + math.sin(a) * 0.150, 0.20), 0.0095), 0.002)
    c.add(c.ring((0, m[1], 0.02), 0.128, 0.007), 0.002)
    g = Stone((-0.18, -0.80, -0.20), (0.18, -0.44, 0.22), 0.0062)
    g.add(turned(g, [(-0.175, 0.098), (0.195, 0.132)], m, e))
    g.cut(turned(g, [(-0.160, 0.086), (0.180, 0.118)], m, e))
    return Model('lantern', [iron(c, 9501, 1.0), g.body(GLOW, 0.3)], (2600, 700, 150), 256, floor=False, back=0.0, far=0.3)


def rockdoor():
    """A house for the dead in a cliff: pillars left standing in the rock, a lintel with signs, and the dark between. 3.2 wide, 4.0 high."""
    c = Stone((-1.72, -0.40, -0.06), (1.72, 0.14, 4.10), 0.0160)
    c.add(np.maximum(np.maximum(np.maximum(np.abs(c.x) - 1.60 + c.z * 0.030, c.z - 4.0), -c.z), np.maximum(-0.16 - c.y, c.y - 0.12)))
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 1.20, np.abs(c.z - 1.62) - 1.32), c.y + 0.005), 0.006)
    for x in (-0.42, 0.42):
        c.add(turned(c, [(0.28, 0.20), (0.44, 0.20), (0.48, 0.165), (1.70, 0.140), (2.30, 0.135), (2.40, 0.155), (2.50, 0.150), (2.76, 0.235), (2.80, 0.235), (2.81, 0.175), (2.96, 0.175)], (x, -0.03), lambda a: 1 + 0.045 * np.abs(np.cos(a * 4))), 0.004)
    # Three steps back into the rock, the inner ones smaller.
    for k, (w, h, y) in enumerate(((0.255, 2.60, -0.10), (0.215, 2.48, -0.055))):
        for x in (-0.84, 0, 0.84):
            c.add(np.maximum(np.maximum(np.abs(np.abs(c.x - x) - w) - 0.028, np.maximum(0.3 - c.z, c.z - h)), np.maximum(y - c.y, c.y - 0.1)), 0.003)
            c.add(np.maximum(np.maximum(np.abs(c.x - x) - w - 0.028, np.abs(c.z - h) - 0.035), np.maximum(y - c.y, c.y - 0.1)), 0.003)
    c.add(bar(c, -0.26, 3.44, 3.62, 1.66), 0.006)
    c.add(np.maximum(np.hypot(c.y + 0.10, c.z - 3.40) - 0.105, np.abs(c.x) - 1.58), 0.012)
    c.add(bar(c, -0.24, 0.0, 0.24, 1.66), 0.004)
    for i in range(7):
        x = -1.23 + i * 0.41
        c.add(np.maximum(pane(c.x - x, c.z - 3.82, 0.125), np.maximum(-0.205 - c.y, c.y - 0.1)), 0.006)
        c.cut(np.maximum(np.maximum(np.abs(c.x - x) - 0.055, np.abs(c.z - 3.13) - 0.13), np.maximum(-0.30 - c.y, c.y + 0.135)), 0.006)
    c.broken(9511, 0.6, ((1.50, -0.1, 3.62), (0.8, -0.2, 0.7)), 0.22)
    c.chipped(0.055, 0.75, 9513, 0.32)
    c.weathered(0.011, 0.24, 9515)
    c.cracked(1.0, 0.007, 0.05, 9517, 0.5)
    d = Stone((-1.22, -0.10, 0.28), (1.22, 0.08, 2.96), 0.0300)
    d.add(d.box((0, -0.005, 1.62), (1.19, 0.03, 1.31)))
    return Model('rockdoor', [c.body(TRIM, 1.0, behind=0.08), d.body(DARK, 0.05)], (6200, 1400, 260), 1024, floor=False, back=0.0, far=0.6)


def irons():
    """Irons somebody drove into the rock to climb by, a rope that is still tied to them, and a board. 1.2 wide, 3.7 high."""
    c = Stone((-0.62, -0.34, 0.0), (0.62, 0.10, 3.80), 0.0095)
    rnd = np.random.default_rng(9521)
    at = []
    for i in range(8):
        z, x, t = 0.34 + i * 0.44, (0.16 if i % 2 else -0.16) + rnd.uniform(-0.05, 0.05), rnd.uniform(-9, 9)
        w = 0.155
        s = math.sin(math.radians(t)) * w
        if i == 5:
            c.add(c.string([(x - w, 0.06, z - s), (x - w, -0.14, z - s), (x - 0.02, -0.17, z - 0.10)], [0.014, 0.014, 0.012]))
            continue
        c.add(c.string([(x - w, 0.06, z - s), (x - w, -0.165, z - s), (x + w, -0.165, z + s), (x + w, 0.06, z + s)], 0.0145), 0.004)
        at.append((x, z))
    r = Stone((-0.62, -0.34, 0.0), (0.62, 0.06, 3.80), 0.0085)
    line = [(0.30, -0.10, 3.62), (0.27, -0.21, 3.40), (0.24, -0.215, 2.9), (0.33, -0.20, 2.4), (0.27, -0.21, 1.9), (0.36, -0.20, 1.4), (0.31, -0.19, 0.85), (0.39, -0.17, 0.42)]
    r.add(r.string(line, 0.019))
    r.add(r.limb((0.39, -0.17, 0.42), (0.40, -0.17, 0.28), 0.030, 0.022), 0.006)
    r.d = r.d + 0.0045 * np.sin((r.z + 0.35 * r.x + 0.3 * r.y) * 150)
    r.add(r.ring((0.30, -0.12, 3.62), 0.045, 0.019, euler(70, 20, 0)))
    return Model('irons', [iron(c, 9523, 1.0), r.body(WOOD, 0.6)], (3400, 800, 160), 256, floor=False, back=0.0, far=0.25)


def roots():
    """Roots that have come through a wall from above. 2.7 wide, 3.7 long from z = 0 downwards."""
    c = Stone((-1.40, -0.46, -3.80), (1.40, 0.12, 0.16), 0.0165)
    rnd = np.random.default_rng(9531)
    for i in range(13):
        x = -1.12 + i * 0.187 + rnd.uniform(-0.06, 0.06)
        long, r = rnd.uniform(1.3, 3.5) * (1 - 0.25 * abs(x)), rnd.uniform(0.035, 0.085)
        pts, rs = [], []
        n = 9
        dx, ph = rnd.uniform(-0.22, 0.22), rnd.uniform(0, 6.28)
        for k in range(n + 1):
            t = k / n
            pts.append((x + dx * t * long * 0.5 + 0.10 * math.sin(ph + t * 5.2), -0.05 - 0.20 * math.sin(min(1, t * 1.6) * PI * 0.62) - 0.05 * math.sin(ph * 2 + t * 7), 0.10 - long * t))
            rs.append(r * (1 - t) ** 0.7 + 0.010)
        c.add(c.string(pts, rs), 0.035)
        for k in (3, 5, 7):
            if rnd.uniform(0, 1) < 0.75:
                p, s = pts[k], rnd.choice([-1, 1])
                l = rnd.uniform(0.25, 0.6)
                c.add(c.string([p, (p[0] + s * l * 0.35, p[1] - 0.03, p[2] - l * 0.45), (p[0] + s * l * 0.45, p[1] + 0.02, p[2] - l)], [rs[k] * 0.62, 0.017, 0.009]), 0.02)
    c.ages()
    c.d = c.d + 0.012 * c.noise(0.16, 9533, 3, stretch=(1, 1, 0.25)) + 0.005 * c.noise(0.045, 9535, 1, stretch=(1, 1, 0.2))
    return Model('roots', [c.body(WOOD, 1.0, True)], (5200, 1200, 240), 512, floor=False, back=0.0, far=0.4)


def crystals():
    """A nest of crystals that has grown out of a wall or the ground, up to 2.3 high and 2.6 wide. It leans to -y."""
    out = []
    rnd = np.random.default_rng(9541)
    rock = Stone((-1.40, -1.10, -0.20), (1.40, 0.60, 0.62), 0.0170)
    for x, y, s in ((0, -0.05, 0.62), (-0.66, 0.0, 0.42), (0.70, -0.02, 0.45), (0.2, -0.50, 0.36)):
        rock.add(rock.ball((x, y, -0.05), (s * 1.15, s, s * 0.60)), 0.10)
    rock.chipped(0.08, 0.8, 9543, 0.35)
    rock.weathered(0.014, 0.20, 9545)
    c = Stone((-1.40, -1.30, -0.10), (1.40, 0.60, 2.50), 0.0165)
    for i in range(12):
        long = (2.1, 1.65, 1.5, 1.1, 1.0, 0.9, 0.8, 0.7, 0.62, 0.55, 0.5, 0.45)[i]
        a = i * 2.4 + 0.5
        d = 0.10 + 0.075 * i
        x, y = math.cos(a) * d, math.sin(a) * d * 0.6 - 0.10
        t = euler(18 + 24 * math.sin(a) * -1 * min(1, d), 34 * math.cos(a) * min(1, d * 1.1), rnd.uniform(0, 60))
        r = long * rnd.uniform(0.085, 0.120)
        u, v, w = c.local((x, y, 0.02), t)
        q, b = np.hypot(u, v), np.arctan2(v, u)
        f = q / ngon(b, 6) - r * (0.82 + 0.18 * np.clip(w / long, 0, 1))
        c.add(np.maximum(np.maximum(f * 0.86, (w - long + q * 1.15 * (1.1 + 0.35 * np.cos(b * 2 + i))) * 0.66), -w - 0.1))
    c.chipped(0.020, 0.35, 9547, 0.2)
    out = [rock.body(ROUGH, 0.8), c.body(GLOW, 1.0)]
    return Model('crystals', out, (4600, 1100, 240), 512, far=0.7)


ALL = {'cornice': cornice, 'triforium': triforium, 'blind': blind, 'roundel': roundel, 'bench': bench, 'stonedoor': stonedoor, 'ossuary': ossuary, 'bones': bones, 'pierfoot': pierfoot, 'pierhead': pierhead,
       'bowl': bowl, 'bowl-torn': bowltorn, 'weight': weight, 'coil': coil, 'crane': crane, 'chips': chips, 'altar': altar, 'throne': throne, 'well': well, 'bell': bell, 'fallen': fallen, 'ladle': ladle, 'hammer': hammer, 'orrery': orrery,
       'furnace': furnace, 'hooks': hooks, 'spout': spout, 'lantern': lantern, 'rockdoor': rockdoor, 'irons': irons, 'roots': roots, 'crystals': crystals}
