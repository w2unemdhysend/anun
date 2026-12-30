"""What tells the desert, the jungle and the iron works from the crypts: flat lintels and thick bundled columns, stepped frames with masks of beasts, riveted posts and pipes."""
import math

import numpy as np

from kits_city import worn
from kits_core import DARK, GLOW, GOLD, IRON, PI, ROUGH, TRIM, Model, Stone, joint, step, turned
from kits_crypt import face
from sculpt import euler, f32


# ---------------------------------------------------------------- signs nobody has ever read

def sign(n, u, v):
    """A figure in a square from -0.5 to 0.5: how far it is to its border. None of them is a letter of anybody."""
    bar = lambda x, y, w, h: np.maximum(np.abs(u - x) - w, np.abs(v - y) - h)
    if n == 0:
        q = np.hypot(u, v)
        return np.minimum(np.abs(q - 0.32) - 0.055, q - 0.11)
    if n == 1:
        zig = np.abs(np.mod(u + 0.5, 0.33) - 0.165) * 1.3
        return np.maximum(np.minimum(np.abs(v - zig - 0.05), np.abs(v - zig + 0.24)) * 0.7 - 0.045, np.abs(u) - 0.45)
    if n == 2:
        return np.minimum(np.maximum(np.hypot(u, v - 0.16) - 0.36, v - 0.16), bar(0, 0.30, 0.40, 0.045))
    if n == 3:
        leaf = np.maximum(np.hypot(u - 0.42, v - 0.06) - 0.52, np.hypot(u + 0.42, v - 0.06) - 0.52)
        return np.minimum(leaf, bar(0, -0.26, 0.032, 0.20))
    if n == 4:
        return np.minimum(np.minimum(bar(-0.26, -0.24, 0.14, 0.16), bar(0.0, -0.12, 0.14, 0.28)), bar(0.26, 0.0, 0.14, 0.40))
    if n == 5:
        body = np.maximum(np.hypot(u + 0.05, v - 0.34) - 0.50, np.hypot(u + 0.05, v + 0.34) - 0.50)
        tail = np.maximum(np.abs(v) - (u - 0.20) * 1.1, u - 0.45) * 0.7
        return np.maximum(np.minimum(body, tail), 0.045 - np.hypot(u + 0.22, v - 0.04))
    if n == 6:
        return np.minimum(bar(0, 0.28, 0.40, 0.06), np.maximum(np.abs(np.mod(u + 0.5, 0.25) - 0.125) - 0.045, np.maximum(np.abs(u) - 0.42, np.abs(v + 0.06) - 0.32)))
    if n == 7:
        a, q = np.arctan2(v, u), np.hypot(u, v)
        w = np.mod(q - a / (2 * PI) * 0.17, 0.17) - 0.085
        return np.maximum(np.abs(w) - 0.036, q - 0.40)
    if n == 8:
        t = np.maximum(np.abs(u) * 0.86 + v * 0.5 - 0.20, -v - 0.32)
        return np.minimum(np.maximum(t, -(t + 0.085)), np.hypot(u, v + 0.12) - 0.075)
    if n == 9:
        s = 0.17 * np.sin(v * 11)
        return np.maximum(np.minimum(np.abs(u - s - 0.16), np.abs(u - s + 0.16)) * 0.62 - 0.042, np.abs(v) - 0.44)
    q = np.hypot(u / 0.30, v / 0.40) - 1
    return np.minimum(np.maximum(q * 0.3, 0.028 - np.minimum(np.abs(u), np.abs(np.abs(v + 0.05) - 0.12))), np.maximum(np.abs(np.abs(u) - np.abs(v) * 0.5 - 0.24) - 0.03, np.abs(v) - 0.42))


def carved_signs(c, x, z, front, x0, x1, z0, z1, size, seed, deep=0.016, lines=True):
    """Columns of them between two heights, raised a little out of a sunk ground. `front`: how far a point is before the face, positive outside."""
    r = np.random.default_rng(seed)
    nx, nz = max(1, round((x1 - x0) / size)), max(1, round((z1 - z0) / size))
    w, h = (x1 - x0) / nx, (z1 - z0) / nz
    i, k = np.clip(np.floor((x - x0) / w), 0, nx - 1).astype(np.int32), np.clip(np.floor((z - z0) / h), 0, nz - 1).astype(np.int32)
    which = r.integers(0, 11, (nx, nz))
    flip = np.where(r.random((nx, nz)) < 0.5, -1, 1)
    u, v = ((x - x0) / w - i - 0.5) * flip[i, k], (z - z0) / h - k - 0.5
    kind = which[i, k]
    zone = np.maximum(np.maximum(x0 - x, x - x1), np.maximum(z0 - z, z - z1))
    near = (np.abs(front) < 0.06) & (zone < 0.03)
    d = np.full(c.d.shape, 9.0, f32)
    for n in range(11):
        m = near & (kind == n)
        if m.any():
            d[m] = sign(n, u[m] * 1.12, v[m] * 1.12) * size * 0.86
    ground = np.maximum(zone, -deep - front)
    if lines:
        ground = np.maximum(ground, 0.010 - np.abs(np.mod(x - x0 + w / 2, w) - w / 2))
    c.cut(np.where(near, np.maximum(ground, 0.004 - np.maximum(d, 0) - 9 * (d > 0)), 9), 0.0)
    # What lies between the signs goes, the signs stay.
    c.cut(np.where(near, np.maximum(ground, -d), 9), 0.004)


def cavetto(c, front, z0, z1, out):
    """A hollow that throws the upper edge forward. `front`: before the face of what is below."""
    t = np.clip((c.z - z0) / (z1 - z0), 0, 1)
    return np.maximum(front - out * (1 - np.sqrt(np.maximum(1 - t ** 2.0, 0))) - 0.012, np.maximum(z0 - c.z, c.z - z1)) * 0.8


# ---------------------------------------------------------------- the desert

def bundle(c, r, z0, z1, n=8, top=True):
    """Stems tied together: thick low down, thinner to the top, with five bands below its bud."""
    z = c.z
    rr = np.interp(z, [z0, z0 + 0.10, z0 + 0.55, z0 + 1.6, z1 - 0.02, z1 + 0.02, z1 + 0.16, z1 + 0.40, z1 + 0.62], [r * 0.80, r * 0.92, r, r * 0.95, r * 0.80, r * 0.86, r * 1.10, r * 1.04, r * 0.74]).astype(f32)
    q, a = np.hypot(c.x, c.y), np.arctan2(c.y, c.x)
    k = np.mod(a, 2 * PI / n) - PI / n
    s = math.sin(PI / n)
    m = rr / (1 + s) * 1.06
    stems = np.sqrt((q * np.cos(k) - m) ** 2 + (q * np.sin(k)) ** 2) - m * s * 1.10
    d = np.minimum(stems, q - m)
    return np.maximum(d, np.maximum(z0 - z, z - (z1 + 0.62 if top else z1 + 9))) * 0.92


def lotus_(broken):
    c = Stone((-0.68, -0.68, 0), (0.68, 0.68, 3.62 if not broken else 2.6), 0.0112)
    r = 0.43
    c.add(turned(c, [(0, 0.62), (0.13, 0.62), (0.185, 0.56), (0.20, 0.50)]))
    c.add(bundle(c, r, 0.18, 2.50), 0.006)
    if not broken:
        for i in range(5):
            c.add(np.maximum(np.hypot(c.x, c.y) - r * 0.845 - 0.010 * (i % 2), np.abs(c.z - 2.24 - i * 0.058) - 0.024), 0.004)
        # Leaves at the foot of the bud.
        a = np.mod(np.arctan2(c.y, c.x) + PI / 8, PI / 4) - PI / 8
        q = np.hypot(c.x, c.y)
        blade = np.maximum(np.abs(a) * q - 0.105 * np.clip((2.92 - c.z) / 0.36, 0, 1) ** 0.7, 2.52 - c.z)
        c.add(np.maximum(blade * 0.7, np.maximum(q - np.interp(c.z, [2.5, 2.66, 2.95], [r * 0.90, r * 1.15, r * 1.10]) - 0.014, 0.2 - q)), 0.004)
        c.add(c.box((0, 0, 3.185), (0.36, 0.36, 0.085), soft=0.012), 0.004)
        c.add(c.box((0, 0, 3.41), (0.60, 0.60, 0.155), soft=0.016))
        carved_signs(c, np.where(np.abs(c.x) > np.abs(c.y), c.y, c.x), c.z, np.maximum(np.abs(c.x), np.abs(c.y)) - 0.60, -0.50, 0.50, 3.30, 3.51, 0.20, 2005, 0.014)
    c.grooves([1.12] if broken else [1.12, 1.98], 0.006, 0.022, 0.008, 2003)
    if broken:
        c.broken(2014, 0.5, ((0, 0, 1.92), (-0.42, -0.30, 0.86)), 0.17)
    worn(c, 2011 if broken else 2001, 0.052, 0.62, 0.4)
    return Model('lotus-broken' if broken else 'lotus', [c.body(TRIM, 1.0)], (5400, 1300, 280) if broken else (7200, 1700, 340), 1024)


def lotus():
    return lotus_(False)


def lotus_broken():
    return lotus_(True)


def lintel():
    """Two leaning piers and one great stone across them: four metres from middle to middle of a pier, 2.68 free. A hollow cornice, signs on the piers."""
    c = Stone((-2.04, -0.84, 0), (2.04, 0.84, 3.62), 0.0150)
    lean = 0.62 - 0.050 * c.z
    front = np.abs(c.y) - lean
    ax = np.abs(c.x)
    # Inside they lean, too.
    inner = 1.34 + 0.028 * c.z - ax
    c.add(np.maximum(np.maximum(front, inner), c.z - 2.66))
    c.add(np.maximum(np.maximum(np.abs(c.y) - 0.52, 2.60 - c.z), np.maximum(c.z - 3.10, ax - 2.02)), 0.0)
    c.add(np.maximum(np.sqrt((np.abs(c.y) - 0.535) ** 2 + (c.z - 3.08) ** 2) - 0.045, ax - 2.02), 0.006)
    c.add(np.maximum(cavetto(c, np.abs(c.y) - 0.52, 3.10, 3.42, 0.20), ax - 2.02), 0.0)
    c.add(c.box((0, 0, 3.485), (2.02, 0.735, 0.072), soft=0.014), 0.0)
    # Ribs in the hollow.
    rib = np.mod(c.x, 0.16) - 0.08
    c.cut(np.maximum(np.sqrt(rib ** 2 + (np.abs(c.y) - 0.60 - 0.16 * np.clip((c.z - 3.12) / 0.3, 0, 1) ** 2) ** 2) - 0.026, np.maximum(3.14 - c.z, c.z - 3.40)), 0.006)
    for s in (-1, 1):
        carved_signs(c, c.x * s, c.z, front, 1.50, 1.90, 0.62, 2.42, 0.40, 2025 + s, 0.018, False)
    carved_signs(c, c.x, c.z, np.abs(c.y) - 0.52, -1.24, 1.24, 2.70, 2.98, 0.28, 2031, 0.016, False)
    c.add(np.maximum(np.maximum(np.abs(c.y) - 0.66, 1.31 - ax), c.z - 0.20), 0.004)
    joint(c, np.where((c.z > 2.6) & (c.z < 3.42), c.x - 0.14, np.where(c.z < 2.6, np.minimum(np.abs(c.z - 0.98), np.abs(c.z - 1.86)), 9)), 0.006, 0.03)
    c.keep(ax - 2.0)
    worn(c, 2021, 0.055, 0.62, 0.35)
    return Model('lintel', [c.body(TRIM, 1.0)], (9400, 2200, 420), 1024, far=0.9)


def lintel_broken():
    """The great stone has broken in two: one end still lies on its pier, the other has come down."""
    out = []
    for side in (-1, 1):
        c = Stone((-2.06, -0.92, 0) if side < 0 else (1.2, -0.92, 0), (-0.2, 0.92, 3.62) if side < 0 else (2.06, 0.92, 2.2), 0.0145)
        front = np.abs(c.y) - (0.62 - 0.050 * c.z)
        x = c.x * side
        c.add(np.maximum(np.maximum(front, 1.34 + 0.028 * c.z - x), np.maximum(x - 2.02, c.z - (2.66 if side < 0 else 2.0))))
        c.add(np.maximum(np.maximum(np.abs(c.y) - 0.66, 1.31 - x), np.maximum(c.z - 0.20, x - 2.02)), 0.004)
        if side < 0:
            up = np.maximum(c.x + 0.66 + 0.30 * (c.z - 3) + 0.14 * c.noise(0.4, 2047, 3, where=np.abs(c.x + 0.7) < 0.5), -2.02 - c.x)
            for d in (np.maximum(np.abs(c.y) - 0.52, np.maximum(2.60 - c.z, c.z - 3.10)), cavetto(c, np.abs(c.y) - 0.52, 3.10, 3.42, 0.20), c.box((-1.5, 0, 3.485), (2, 0.735, 0.072), soft=0.014)):
                c.add(np.maximum(d, up))
        carved_signs(c, x, c.z, front, 1.50, 1.90, 0.62, 2.42, 0.40, 2025 + side, 0.018, False)
        joint(c, np.minimum(np.abs(c.z - 0.98), np.abs(c.z - 1.86)), 0.006, 0.03)
        c.keep(x - 2.0)
        if side > 0:
            c.broken(2044, 0.4, ((1.7, 0, 1.36), (-0.35, -0.2, 0.9)), 0.14)
        worn(c, 2041 + side, 0.055, 0.66, 0.4)
        out.append(c.body(TRIM, 1.0))
    return Model('lintel-broken', out, (8200, 1900, 380), 1024, far=0.9)


def signs():
    """A slab in a wall that leans back, full of signs in rows, a roll around it and a hollow cornice. 2.1 m wide, 2.9 high."""
    c = Stone((-1.24, -0.50, 0), (1.24, 0.16, 3.04), 0.0102)
    face_ = -c.y - (0.25 - 0.052 * c.z)
    c.add(np.maximum(np.maximum(face_, c.y - 0.14), np.maximum(np.abs(c.x) - 1.05, c.z - 2.62)))
    out = lambda d, q: np.sqrt(d ** 2 + q ** 2)
    edge = np.where(c.z > 2.52, np.abs(c.z - 2.60), 9)
    roll = np.minimum(np.where(c.z < 2.62, out(np.abs(c.x) - 1.03, face_ + 0.012), 9), np.where(np.abs(c.x) < 1.05, out(c.z - 2.60, face_ + 0.012), 9)) - 0.042
    c.add(np.maximum(roll, c.y - 0.14), 0.004)
    c.add(np.maximum(np.maximum(cavetto(c, face_, 2.62, 2.90, 0.17), np.abs(c.x) - 1.05 - 0.12 * np.clip((c.z - 2.62) / 0.28, 0, 1) ** 2), c.y - 0.14))
    c.add(c.box((0, -0.10, 2.945), (1.19, 0.26, 0.045), soft=0.012), 0.0)
    carved_signs(c, c.x, c.z, face_, -0.92, 0.92, 0.46, 2.46, 0.262, 2061, 0.017)
    c.add(c.box((0, -0.08, 0.13), (1.14, 0.235, 0.14), soft=0.014), 0.006)
    c.keep(c.y - 0.14)
    worn(c, 2063, 0.030, 0.55, 0.4)
    c.broken(2067, 0.3, ((1.05, -0.2, 2.75), (0.8, -0.3, 0.6)), 0.10)
    return Model('signs', [c.body(TRIM, 1.0, behind=0.12)], (6800, 1600, 300), 1024, back=0.0, far=0.4)


def pylon():
    """The gate of a temple: two leaning towers of big stones and a lower lintel between them, 8 m wide and 6.4 high, 2.9 m free."""
    c = Stone((-4.15, -1.25, 0), (4.15, 1.25, 6.6), 0.034)
    ax = np.abs(c.x)
    front = np.abs(c.y) - (1.02 - 0.062 * c.z)
    side = np.maximum(ax - (3.95 - 0.090 * c.z), 1.45 + 0.012 * c.z - ax)
    tower = np.maximum(np.maximum(front, side), c.z - 5.6)
    # Courses of big stones.
    zs = [0.62, 1.30, 1.92, 2.60, 3.24, 3.90, 4.52, 5.10]
    c.add(tower)
    k = np.searchsorted(np.array(zs), c.z.ravel()).reshape(c.z.shape)
    for j in range(len(zs) + 1):
        m = k == j
        f = np.abs(np.mod(c.x + j * 0.47, 1.05) - 0.52)
        joint(c, np.where(m, 0.52 - f, 9), 0.012, 0.05)
    c.grooves(zs, 0.012, 0.05, 0.01, 2083)
    for s in (-1, 1):
        x = c.x * s
        c.add(np.maximum(np.maximum(cavetto(c, np.maximum(front, side), 5.6, 6.12, 0.30), 1.1 - x), np.abs(c.y) - 1.2))
        c.add(c.box((s * 2.46, 0, 6.20), (1.32, 0.98, 0.09), soft=0.025), 0.0)
        c.add(np.maximum(np.hypot(np.maximum(np.abs(front), 0), c.z - 5.58) - 0.075, np.maximum(x - 3.5, 1.45 - x)), 0.01)
        carved_signs(c, x, c.z, front, 1.95, 3.25, 1.32, 4.50, 0.63, 2085 + s, 0.040, False)
    c.add(np.maximum(np.maximum(np.abs(c.y) - 0.72, ax - 1.6), np.maximum(3.05 - c.z, c.z - 3.85)))
    c.add(np.maximum(cavetto(c, np.abs(c.y) - 0.72, 3.85, 4.30, 0.24), ax - 1.55))
    c.add(c.box((0, 0, 4.37), (1.55, 0.98, 0.09), soft=0.02))
    carved_signs(c, c.x, c.z, np.abs(c.y) - 0.72, -1.3, 1.3, 3.18, 3.74, 0.52, 2091, 0.030, False)
    c.broken(2094, 0.9, ((3.1, 0, 5.75), (0.62, -0.15, 0.76)), 0.34)
    worn(c, 2081, 0.10, 0.62, 0.3)
    return Model('pylon', [c.body(TRIM, 1.0)], (9800, 2400, 460), 1024, far=1.4)


def sandheap():
    """Sand the wind has laid against a wall."""
    c = Stone((-1.75, -1.55, -0.12), (1.75, 0.10, 0.72), 0.020)
    q = (c.x / 1.62) ** 2
    h = 0.58 * np.exp(-2.2 * q) * np.clip(1 - (-c.y / (1.42 - 0.25 * np.sin(c.x * 2.1))), 0, 1) ** 1.35 + 0.012 * np.sin(c.y * 24 + 1.8 * np.sin(c.x * 2.3)) * np.exp(-1.5 * q) - 0.03
    c.add(np.maximum((c.z - h) * 0.86, -0.10 - c.z))
    c.keep(c.y - 0.06)
    return Model('sandheap', [c.body(ROUGH, 1.0, True, behind=0.03)], (1500, 420, 110), 0, back=0.0, far=0.4)


def colossus():
    """The head of a giant statue, fallen and half sunk into the ground: 2.2 m of it look out. Nobody knows who that was."""
    k, turn = 10.4, euler(-17, 15, -14)
    c, m = face((0.0, 0.0, 0.62), k, turn, 2101, stepsize=0.0215)
    x, y, z = c.local((0.0, 0.0, 0.62), turn)
    x, y, z = x / k, y / k, z / k
    # A cloth over the head, in folds, that falls down beside the face; a band across the brow.
    shell = (np.sqrt((x / 0.104) ** 2 + ((y - 0.020) / 0.120) ** 2 + ((z - 0.030) / 0.122) ** 2) - 1) * 0.104
    side = np.maximum(np.sqrt((np.abs(x) / (0.104 + 0.028 * np.clip(-(z - 0.03) / 0.1, 0, 1))) ** 2 + ((y - 0.034) / 0.088) ** 2) * 0.1 - 0.1, np.maximum(z - 0.04, -0.17 - z))
    cloth = np.minimum(shell, side)
    open_ = np.maximum(np.sqrt((x / 0.075) ** 2 + ((z + 0.030) / 0.108) ** 2) * 0.075 - 0.075, y - 0.01)
    cloth = np.maximum(cloth, -open_)
    wave = np.mod(z * 1.0 + np.abs(x) * 0.35, 0.021) / 0.021
    cloth = cloth - 0.0022 * np.sin(wave * PI) * step(-0.06, 0.0, y + 0.06)
    c.add(cloth * k * 0.9, 0.02)
    band = np.maximum(np.abs(shell - 0.002) - 0.006, np.maximum(np.abs(z - 0.072 + 0.0 * y) - 0.013, y - 0.03))
    c.add(band * k * 0.9, 0.02)
    c.keep(-(c.z + 0.12))
    c.broken(2105, 0.8, ((0.62, 0.1, 1.95), (0.60, 0.15, 0.80)), 0.24)
    worn(c, 2103, 0.075, 0.6, 0.45)
    e = Stone((-2.1, -2.1, -0.10), (2.1, 2.1, 0.55), 0.030)
    a = np.arctan2(e.y, e.x)
    q = np.hypot(e.x, e.y)
    h = 0.34 * np.exp(-(((q - 1.0) / 0.52) ** 2)) * (0.8 + 0.35 * np.sin(a * 2 + 1)) - 0.045
    e.add(np.maximum((e.z - h) * 0.8, -0.08 - e.z))
    return Model('colossus', [c.body(TRIM, 1.0), e.body(ROUGH, 0.15, True)], (8600, 2100, 420), 1024, far=1.0)


def obelisk():
    """A needle on a stepped foot, 5.4 m, its point once gilded. Bands of plain carving, nothing one could read."""
    c = Stone((-0.92, -0.92, 0), (0.92, 0.92, 5.10), 0.0160)
    c.add(c.box((0, 0, 0.13), (0.88, 0.88, 0.135), soft=0.02))
    c.add(c.box((0, 0, 0.36), (0.70, 0.70, 0.115), soft=0.018))
    c.add(c.box((0, 0, 0.80), (0.52, 0.52, 0.36), soft=0.012))
    c.add(c.box((0, 0, 1.17), (0.58, 0.58, 0.060), soft=0.014), 0.008)
    w = 0.44 - (c.z - 1.2) * 0.047
    m = np.maximum(np.abs(c.x), np.abs(c.y))
    c.add(np.maximum(m - w, np.maximum(1.2 - c.z, c.z - 4.72)))
    f, t = m, np.where(np.abs(c.x) > np.abs(c.y), c.y, c.x)
    inside = np.maximum(np.abs(t) - w + 0.085, np.maximum(1.40 - c.z, c.z - 4.50))
    c.cut(np.maximum(inside, w - 0.022 - f), 0.006)
    carved_signs(c, t / np.maximum(w - 0.10, 0.05) * 0.26, c.z, f - w + 0.022, -0.26, 0.26, 1.44, 4.46, 0.50, 1639, 0.016, False)
    worn(c, 1631, 0.045, 0.6, 0.5)
    g = Stone((-0.36, -0.36, 4.66), (0.36, 0.36, 5.44), 0.0095)
    g.add(np.maximum((np.maximum(np.abs(g.x), np.abs(g.y)) - 0.285 + (g.z - 4.72) * 0.42) * 0.92, 4.70 - g.z))
    g.chipped(0.018, 0.6, 1635, 0.12)
    g.weathered(0.003, 0.06, 1636)
    return Model('obelisk', [c.body(TRIM, 1.0), g.body(GOLD, 0.7)], (5600, 1300, 260), 1024, far=0.7)


# ---------------------------------------------------------------- the jungle

def stepped(c, x, z, x1, z0, z1, front, n=3, w=0.10, d=0.055):
    """A frame that goes back in steps around a field that is `x1` wide to each side."""
    for i in range(n):
        g = i * w
        q = np.maximum(np.maximum(np.abs(x) - x1 - w * n + g, np.maximum(z0 - w * (n - i) * 0.0 - z, z - z1 - w * (n - i))), front + i * d)
        c.add(np.maximum(q, c.y - 0.14), 0.004)


def scroll(c, x, z, front, at, r, way=1, fat=0.026, turns=1.6):
    """A tendril that rolls itself up."""
    a = np.linspace(0, turns * 2 * PI, 22)
    q = r * (1 - a / a[-1] * 0.80)
    px, pz = at[0] + way * np.cos(a + PI) * q, at[1] + np.sin(a + PI) * q
    d = np.full(c.d.shape, 9.0, f32)
    for i in range(len(a) - 1):
        ex, ez = px[i + 1] - px[i], pz[i + 1] - pz[i]
        t = np.clip(((x - px[i]) * ex + (z - pz[i]) * ez) / max(ex * ex + ez * ez, 1e-9), 0, 1)
        d = np.minimum(d, (x - px[i] - ex * t) ** 2 + (z - pz[i] - ez * t) ** 2)
    c.add(np.sqrt(d + front ** 2) - fat, 0.010)


def beast(c, at, s, seed=0):
    """The mask of an animal that never lived: round eyes under heavy brows, a broad snout, four fangs, a mane of curls. Looks to -y, `s` is its width."""
    ox, oy, oz = at
    b = lambda x, y, z, r, k=0.02, t=None: c.add(c.ball((ox + x * s, oy - y * s, oz + z * s), tuple(v * s for v in r), t), k * s)
    f = lambda x, y, z, r, k=0.012, t=None: c.cut(c.ball((ox + x * s, oy - y * s, oz + z * s), tuple(v * s for v in r), t), k * s)
    b(0, 0.05, 0.04, (0.36, 0.16, 0.34), 0.03)
    b(0, 0.20, -0.10, (0.20, 0.13, 0.12), 0.05)
    b(0, 0.29, -0.045, (0.115, 0.075, 0.062), 0.03)
    for t in (-1, 1):
        f(t * 0.055, 0.355, -0.050, (0.024, 0.03, 0.020))
        b(t * 0.115, 0.255, -0.135, (0.105, 0.085, 0.070), 0.025)
        f(t * 0.165, 0.225, 0.085, (0.085, 0.060, 0.070), 0.03)
        b(t * 0.165, 0.165, 0.085, (0.066, 0.060, 0.060), 0.006)
        f(t * 0.165, 0.225, 0.085, (0.020, 0.018, 0.020), 0.004)
        c.add(c.string([(ox + t * x * s, oy - y * s, oz + z * s) for x, y, z in ((0.055, 0.26, 0.10), (0.12, 0.245, 0.178), (0.22, 0.20, 0.185), (0.29, 0.13, 0.12))], [0.040 * s, 0.043 * s, 0.036 * s, 0.022 * s]), 0.02 * s)
        b(t * 0.30, 0.08, 0.24, (0.075, 0.05, 0.10), 0.03, euler(0, t * 28, 0))
        f(t * 0.30, 0.125, 0.235, (0.040, 0.03, 0.065), 0.01, euler(0, t * 28, 0))
        for i, (x, z, h) in enumerate(((0.095, -0.205, 0.105), (0.200, -0.190, 0.080))):
            c.add(c.limb((ox + t * x * s, oy - 0.235 * s, oz + z * s), (ox + t * (x + 0.012) * s, oy - 0.255 * s, oz + (z - h) * s), 0.030 * s, 0.007 * s), 0.004 * s)
    # The open mouth, and what is behind the teeth.
    f(0, 0.24, -0.245, (0.185, 0.10, 0.055), 0.02)
    for i in range(-2, 3):
        b(i * 0.052, 0.225, -0.208, (0.022, 0.022, 0.030), 0.003)
    b(0, 0.14, -0.330, (0.19, 0.10, 0.060), 0.03)
    for i in range(3):
        c.add(c.limb((ox - 0.07 * s, oy - 0.235 * s, oz + (0.02 + i * 0.030) * s), (ox + 0.07 * s, oy - 0.235 * s, oz + (0.02 + i * 0.030) * s), 0.011 * s), 0.012 * s)
    b(0, 0.18, 0.225, (0.055, 0.045, 0.075), 0.02)


def mask():
    """A beast on a stepped stone, 2.2 m wide, set into a wall or before a rock."""
    c = Stone((-1.22, -0.78, 0), (1.22, 0.16, 2.62), 0.0118)
    front = -c.y
    c.add(np.maximum(np.maximum(np.abs(c.x) - 1.12, c.z - 2.22), np.maximum(front - 0.10, c.y - 0.14)))
    stepped(c, c.x, c.z, 0.80, 0.30, 1.90, front - 0.27, 3, 0.105, 0.055)
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.80, np.abs(c.z - 1.10) - 0.80), 0.10 - front), 0.004)
    # A plain ground with curls, and the beast before it.
    for t in (-1, 1):
        for z, r, w in ((0.56, 0.16, 1), (1.00, 0.17, -1), (1.46, 0.17, 1), (1.72, 0.10, -1)):
            scroll(c, c.x * t, c.z, front - 0.105, (0.60, z), r, w, 0.030)
    beast(c, (0, -0.10, 1.06), 1.38)
    for i in range(7):
        a = PI * (0.14 + i * 0.12)
        c.add(c.ball((math.cos(a) * 0.60, -0.15, 1.18 + math.sin(a) * 0.54), (0.085, 0.07, 0.115), euler(0, 90 - math.degrees(a), 0)), 0.02)
    c.add(c.box((0, -0.12, 0.13), (1.17, 0.30, 0.14), soft=0.016), 0.004)
    c.add(c.box((0, -0.10, 0.29), (1.10, 0.24, 0.035), soft=0.014), 0.010)
    c.add(c.box((0, -0.10, 2.27), (1.17, 0.27, 0.065), soft=0.016), 0.004)
    c.add(c.box((0, -0.06, 2.40), (0.98, 0.20, 0.075), soft=0.016), 0.004)
    c.add(c.box((0, -0.04, 2.52), (0.74, 0.16, 0.060), soft=0.016), 0.004)
    worn(c, 2201, 0.034, 0.62, 0.45)
    return Model('mask', [c.body(TRIM, 1.0, behind=0.10)], (8200, 1900, 340), 1024, back=0.0, far=0.5)


def grille():
    """A window of a temple: five turned bars between stepped jambs, dark behind them. 2 m wide, from the ground to 2.6 m."""
    c = Stone((-1.12, -0.48, 0), (1.12, 0.16, 2.72), 0.0108)
    front = -c.y
    c.add(np.maximum(np.maximum(np.abs(c.x) - 1.00, c.z - 2.36), np.maximum(front - 0.10, c.y - 0.14)))
    stepped(c, c.x, c.z, 0.56, 0.86, 1.94, front - 0.24, 3, 0.085, 0.045)
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.56, np.abs(c.z - 1.38) - 0.54), -0.055 - front), 0.004)
    c.add(c.box((0, -0.10, 0.74), (0.90, 0.24, 0.085), soft=0.014), 0.004)
    for z, w, h in ((0.10, 0.28, 0.105), (0.255, 0.23, 0.040), (0.36, 0.17, 0.050), (0.56, 0.17, 0.035), (0.645, 0.21, 0.030)):
        c.add(c.box((0, -0.06, z), (1.04, w, h), soft=0.016), 0.006)
    u = np.mod(c.x, 0.20) - 0.10
    c.add(np.maximum(np.maximum(np.abs(u) / 0.8 + np.abs(c.z - 0.455) - 0.10, front - 0.155), np.abs(c.x) - 0.98), 0.004)
    for z, x, w, h in ((2.41, 1.05, 0.25, 0.055), (2.52, 0.90, 0.20, 0.060), (2.63, 0.72, 0.15, 0.050)):
        c.add(c.box((0, -0.06, z), (x, w, h), soft=0.016), 0.004)
    for t in (-1, 1):
        for i in range(5):
            scroll(c, c.x * t, c.z, front - 0.105, (0.905, 0.98 + i * 0.245), 0.070, 1 if i % 2 else -1, 0.018, 1.3)
    worn(c, 2221, 0.026, 0.6, 0.45)
    b = Stone((-0.60, -0.20, 0.82), (0.60, 0.08, 1.96), 0.0085)
    for i in range(5):
        x = -0.44 + i * 0.22
        line = [(0.84, 0.070), (0.90, 0.072), (0.92, 0.056)]
        for z in (1.02, 1.16, 1.34, 1.42, 1.60, 1.74):
            line += [(z - 0.040, 0.054), (z - 0.022, 0.074), (z, 0.080), (z + 0.022, 0.074), (z + 0.040, 0.054)]
        b.add(turned(b, [*line, (1.84, 0.056), (1.86, 0.072), (1.93, 0.070)], (x, -0.055)))
    worn(b, 2229, 0.018, 0.5, 0.2)
    d = Stone((-0.60, 0.02, 0.80), (0.60, 0.12, 1.96), 0.02)
    d.add(d.box((0, 0.075, 1.38), (0.57, 0.02, 0.55)))
    return Model('grille', [c.body(TRIM, 1.0, behind=0.10), b.body(TRIM, 1.0), d.body(DARK, 0.05)], (7400, 1800, 320), 1024, back=0.0, far=0.4)


def temple():
    """The door of a temple in the forest, closed by darkness: jambs in steps with turned colonnettes, a lintel with a mask, above it a crest of lobes. 4.2 m wide, 5 m high."""
    c = Stone((-2.25, -1.00, 0), (2.25, 0.30, 5.35), 0.0215)
    front = -c.y
    c.add(np.maximum(np.maximum(np.abs(c.x) - 2.05, c.z - 3.10), np.maximum(front - 0.16, c.y - 0.26)))
    stepped(c, c.x, c.z, 0.72, 0.0, 2.26, front - 0.56, 4, 0.115, 0.095)
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.72, c.z - 2.26), -0.10 - front), 0.004)
    for t in (-1, 1):
        # A pilaster, and before it a small round column.
        c.add(c.box((t * 1.56, -0.20, 1.45), (0.27, 0.30, 1.45), soft=0.02), 0.004)
        for i in range(7):
            scroll(c, c.x * t, c.z, front - 0.50, (1.56, 0.62 + i * 0.30), 0.105, 1 if i % 2 else -1, 0.026, 1.4)
        line = [(0.30, 0.13), (0.38, 0.13), (0.42, 0.095)]
        for z in (0.72, 1.06, 1.40, 1.74, 2.04):
            line += [(z - 0.055, 0.090), (z - 0.02, 0.118), (z + 0.02, 0.118), (z + 0.055, 0.090)]
        c.add(turned(c, [*line, (2.20, 0.095), (2.24, 0.13), (2.34, 0.14)], (t * 1.04, -0.66)), 0.004)
        c.add(c.box((t * 1.56, -0.22, 0.17), (0.36, 0.40, 0.18), soft=0.02), 0.004)
        c.add(c.box((t * 1.04, -0.62, 0.16), (0.21, 0.24, 0.16), soft=0.02), 0.004)
        c.add(c.box((t * 1.56, -0.22, 2.78), (0.35, 0.40, 0.09), soft=0.02), 0.006)
        c.add(c.box((t * 1.56, -0.22, 2.96), (0.40, 0.45, 0.09), soft=0.02), 0.006)
    c.add(c.box((0, -0.46, 2.60), (1.26, 0.28, 0.27), soft=0.024), 0.0)
    c.add(c.box((0, -0.36, 3.00), (2.08, 0.42, 0.10), soft=0.022), 0.004)
    beast(c, (0, -0.68, 2.62), 0.62)
    for t in (-1, 1):
        for i in range(3):
            scroll(c, c.x * t, c.z, front - 0.745, (0.42 + i * 0.27, 2.60), 0.125, 1 if i % 2 else -1, 0.030, 1.5)
    # The crest: an outline of lobes, one frame inside another, its ends curled up.
    x = np.abs(c.x)
    lobes = 9.0
    for px, pz, r in ((0, 4.30, 0.62), (0.52, 4.00, 0.50), (0.98, 3.66, 0.46), (1.40, 3.40, 0.40), (0.4, 3.5, 0.8)):
        lobes = np.minimum(lobes, np.hypot(x - px, c.z - pz) - r)
    lobes = np.maximum(lobes, 3.06 - c.z)
    peak = np.maximum(np.hypot(x + 0.30, c.z - 4.72) - 0.52, 4.6 - c.z)
    lobes = np.minimum(lobes, peak)
    c.add(np.maximum(lobes, np.maximum(front - 0.44, c.y - 0.16)), 0.004)
    c.cut(np.maximum(np.maximum(lobes + 0.17, 3.12 - c.z), 0.30 - front), 0.02)
    c.add(np.sqrt((lobes + 0.085) ** 2 + (front - 0.44) ** 2) - 0.050 + 9 * (c.z < 3.10), 0.014)
    beast(c, (0, -0.26, 3.74), 0.92)
    for t in (-1, 1):
        for q, z, r, w in ((0.62, 3.50, 0.17, 1), (0.98, 3.42, 0.15, -1), (1.32, 3.34, 0.12, 1), (0.62, 3.92, 0.12, -1)):
            scroll(c, c.x * t, c.z, front - 0.305, (q, z), r, w, 0.034, 1.5)
    c.add(c.box((0, -0.36, 0.075), (2.12, 0.58, 0.085), soft=0.02), 0.0)
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.72, c.z - 2.26), np.maximum(-0.10 - front, 0.16 - c.z)), 0.004)
    worn(c, 2241, 0.065, 0.66, 0.45)
    c.broken(2245, 0.6, ((1.62, -0.2, 3.60), (0.78, -0.1, 0.62)), 0.22)
    d = Stone((-0.80, 0.02, 0.05), (0.80, 0.20, 2.40), 0.03)
    d.add(d.box((0, 0.11, 1.2), (0.76, 0.03, 1.12)))
    return Model('temple', [c.body(TRIM, 1.0, behind=0.22), d.body(DARK, 0.03)], (11000, 2600, 480), 1024, back=0.10, far=0.9)


def drumcolumn():
    """Round stones one on the other, each of them moved a little by roots and rain, a square cap. The columns of the forest."""
    r = np.random.default_rng(2261)
    c = Stone((-0.58, -0.58, 0), (0.58, 0.58, 3.64), 0.0105)
    c.add(c.box((0, 0, 0.14), (0.50, 0.50, 0.145), soft=0.02))
    c.add(turned(c, [(0.27, 0.42), (0.34, 0.44), (0.40, 0.40), (0.43, 0.36)]), 0.004)
    z = 0.42
    for i, h in enumerate((0.60, 0.54, 0.62, 0.50, 0.44)):
        x, y = r.uniform(-0.022, 0.022, 2)
        c.add(c.tube((x, y, z + h / 2), 0.335 - i * 0.008, h / 2 - 0.006, euler(r.uniform(-0.8, 0.8), r.uniform(-0.8, 0.8), 0)) - 0.0)
        z += h
    c.add(turned(c, [(3.08, 0.31), (3.12, 0.36), (3.16, 0.36), (3.18, 0.33), (3.26, 0.40), (3.30, 0.42)]), 0.004)
    c.add(c.box((0, 0, 3.36), (0.45, 0.45, 0.065), soft=0.016), 0.0)
    c.add(c.box((0.012, -0.01, 3.49), (0.50, 0.50, 0.075), euler(0.6, 0.4, 2), 0.018), 0.0)
    worn(c, 2263, 0.060, 0.70, 0.5)
    return Model('drumcolumn', [c.body(TRIM, 1.0)], (6000, 1400, 300), 1024)


# ---------------------------------------------------------------- the iron works

def rivets(c, points, r=0.017):
    for p in points:
        cut = tuple(slice(max(0, int((v - 0.05 - l) / c.step)), max(1, int((v + 0.05 - l) / c.step) + 2)) for v, l in zip(p, c.lo))
        q = np.sqrt((c.x[cut] - p[0]) ** 2 + (c.y[cut] - p[1]) ** 2 + (c.z[cut] - p[2]) ** 2) - r
        c.d[cut] = np.minimum(c.d[cut], q)


def iron(c, seed, weight=1.0):
    c.ages()
    c.d = c.d + 0.0020 * c.noise(0.05, seed, 2) + 0.0012 * c.noise(0.014, seed + 1, 1)
    return c.body(IRON, weight)


def ironpost():
    """Four angle irons with plates and crossed bars between them, on a foot of stone. 3.56 m."""
    f = Stone((-0.60, -0.60, 0), (0.60, 0.60, 0.44), 0.0110)
    f.add(f.box((0, 0, 0.13), (0.55, 0.55, 0.135), soft=0.016))
    f.add(f.box((0, 0, 0.32), (0.46, 0.46, 0.065), soft=0.014))
    worn(f, 2301, 0.036, 0.6, 0.35)
    c = Stone((-0.60, -0.60, 0.36), (0.60, 0.60, 3.62), 0.0098)
    w = 0.29
    for x in (-1, 1):
        for y in (-1, 1):
            c.add(c.box((x * (w - 0.055), y * w, 1.85), (0.058, 0.010, 1.42)))
            c.add(c.box((x * w, y * (w - 0.055), 1.85), (0.010, 0.058, 1.42)))
    c.add(c.box((0, 0, 0.42), (0.40, 0.40, 0.022), soft=0.004))
    c.add(c.tube((0, 0, 1.85), 0.105, 1.42))
    for k, z in enumerate((0.62, 1.60, 2.58, 3.14)):
        for s in (-1, 1):
            c.add(c.box((0, s * (w + 0.012), z), (w + 0.012, 0.012, 0.105 if k < 3 else 0.16), soft=0.003))
            c.add(c.box((s * (w + 0.012), 0, z), (0.012, w + 0.012, 0.105 if k < 3 else 0.16), soft=0.003))
    for z in (1.11, 2.09):
        for t in (-1, 1):
            for s in (-1, 1):
                a = math.degrees(math.atan2(0.52, 0.80))
                c.add(c.box((0, s * (w + 0.004), z), (0.026, 0.007, 0.46), euler(0, t * a, 0)))
                c.add(c.box((s * (w + 0.004), 0, z), (0.007, 0.026, 0.46), euler(t * a, 0, 0)))
    # Brackets and the plate on top.
    for s in (-1, 1):
        u, v = (c.x, c.y) if s > 0 else (c.y, c.x)
        c.add(np.maximum(np.maximum(np.abs(v) - 0.020, 2.92 - c.z), np.maximum(np.abs(u) - 0.54 + (3.42 - c.z) * 0.62, 0.28 - np.abs(u))))
    c.add(c.box((0, 0, 3.445), (0.55, 0.55, 0.026), soft=0.006))
    c.add(c.box((0, 0, 3.525), (0.50, 0.50, 0.052), soft=0.008))
    c.d = np.maximum(c.d, c.z - 3.578)
    pts = []
    for s in (-1, 1):
        for z in (0.56, 0.68, 1.54, 1.66, 2.52, 2.64, 3.04, 3.24):
            for x in (-0.24, -0.12, 0.0, 0.12, 0.24):
                pts += [(x, s * (w + 0.024), z), (s * (w + 0.024), x, z)]
        for x in (-0.44, -0.22, 0, 0.22, 0.44):
            pts += [(x, s * 0.50, 3.525), (s * 0.50, x, 3.525)]
    rivets(c, pts)
    return Model('ironpost', [f.body(TRIM, 0.6), iron(c, 2303, 1.2)], (8200, 1900, 360), 1024, far=0.5)


def ironarch():
    """A riveted frame across a way: two box posts and a plate with a flat arch cut out of it. As wide as the stone ones: 4 m, 2.68 free."""
    c = Stone((-2.04, -0.50, 0), (2.04, 0.50, 3.62), 0.0140)
    ax = np.abs(c.x)
    opening = np.where(c.z > 2.10, (np.hypot(c.x / 1.34, (c.z - 2.10) / 0.60) - 1) * 0.62, ax - 1.34)
    c.add(np.maximum(np.maximum(-opening, np.abs(c.y) - 0.052), np.maximum(ax - 2.0, c.z - 3.36)))
    # The flange around the opening, chords above and below.
    c.add(np.maximum(np.maximum(np.abs(opening - 0.012) - 0.018, np.abs(c.y) - 0.27), ax - 2.0))
    c.add(np.maximum(np.maximum(np.abs(ax - 1.94) - 0.09, np.abs(c.y) - 0.27), np.maximum(c.z - 3.36, 0.1 - c.z)))
    c.add(c.box((0, 0, 3.40), (2.0, 0.34, 0.034), soft=0.006))
    c.add(c.box((0, 0, 3.50), (2.0, 0.27, 0.062), soft=0.010))
    c.add(c.box((0, 0, 3.02), (2.0, 0.085, 0.036), soft=0.004))
    for x in (-1.52, -1.02, -0.5, 0.0, 0.5, 1.02, 1.52):
        c.add(np.maximum(np.maximum(np.abs(c.x - x) - 0.016, np.abs(c.y) - 0.20), np.maximum(-opening + 0.0, c.z - 3.38)))
    c.add(np.maximum(np.maximum(1.30 - ax, ax - 2.0), np.maximum(np.abs(c.y) - 0.38, c.z - 0.24)))
    c.d = np.maximum(c.d, ax - 2.0)
    pts = []
    for s in (-1, 1):
        for i in range(24):
            t = i / 23
            a = PI * t
            pts.append((math.cos(a) * 1.43, s * 0.060, 2.10 + math.sin(a) * 0.69))
        for z in np.arange(0.4, 2.1, 0.17):
            pts += [(1.43, s * 0.060, float(z)), (-1.43, s * 0.060, float(z)), (1.80, s * 0.060, float(z)), (-1.80, s * 0.060, float(z))]
        for x in np.arange(-1.9, 1.95, 0.16):
            pts += [(float(x), s * 0.060, 3.27), (float(x), s * 0.092, 3.02)]
    rivets(c, pts, 0.020)
    return Model('ironarch', [iron(c, 2321, 1.0)], (8800, 2000, 400), 1024, far=0.7)


def pipes():
    """Three pipes on a wall with flanges, a bend, a wheel and a gauge. 2.6 m wide, 3.1 high."""
    c = Stone((-1.36, -0.56, 0), (1.36, 0.06, 3.22), 0.0110)
    def flange(x, y, z, r, way):
        t = {'z': None, 'x': euler(0, 90, 0), 'y': euler(90, 0, 0)}[way]
        c.add(c.tube((x, y, z), r * 1.42, 0.020, t), 0.002)
        c.add(c.tube((x, y, z + (0.045 if way == 'z' else 0)) if way == 'z' else ((x + 0.045, y, z) if way == 'x' else (x, y + 0.045, z)), r * 1.42, 0.020, t), 0.002)
        for i in range(8):
            a = i * PI / 4 + 0.2
            u, v = math.cos(a) * r * 1.22, math.sin(a) * r * 1.22
            at = (x + u, y + v, z + 0.022) if way == 'z' else ((x + 0.022, y + u, z + v) if way == 'x' else (x + u, y + 0.022, z + v))
            c.add(c.tube(at, 0.013, 0.050, t), 0.0)
    a, b, d = 0.135, 0.092, 0.060
    c.add(c.string([(-0.88, -0.24, -0.1), (-0.88, -0.24, 2.30), (-0.80, -0.24, 2.50), (-0.62, -0.24, 2.60), (1.5, -0.24, 2.60)], a))
    c.add(c.string([(-0.46, -0.20, -0.1), (-0.46, -0.20, 1.52), (-0.41, -0.20, 1.64), (-0.30, -0.20, 1.70), (0.42, -0.20, 1.70), (0.54, -0.20, 1.76), (0.60, -0.20, 1.88), (0.60, -0.20, 3.3)], b))
    c.add(c.string([(-1.5, -0.14, 0.62), (0.80, -0.14, 0.62), (0.90, -0.14, 0.68), (0.94, -0.14, 0.78), (0.94, -0.14, 3.3)], d))
    for x, y, z, r, w in ((-0.88, -0.24, 0.30, a, 'z'), (-0.88, -0.24, 1.55, a, 'z'), (0.05, -0.24, 2.60, a, 'x'), (1.05, -0.24, 2.60, a, 'x'), (-0.46, -0.20, 1.05, b, 'z'), (0.10, -0.20, 1.70, b, 'x'), (0.60, -0.20, 2.18, b, 'z'), (0.94, -0.14, 1.40, d, 'z'), (0.30, -0.14, 0.62, d, 'x')):
        flange(x, y, z, r, w)
    # Straps that hold them to the wall.
    for x, y, z, r, w in ((-0.88, -0.24, 0.95, a, 'z'), (-0.46, -0.20, 0.34, b, 'z'), (0.60, -0.20, 2.86, b, 'z'), (0.94, -0.14, 2.3, d, 'z'), (-0.46, -0.24, 2.60, a, 'x')):
        t = None if w == 'z' else euler(0, 90, 0)
        c.add(c.tube((x, y, z), r + 0.014, 0.035, t), 0.0)
        if w == 'z':
            c.add(c.box((x, -0.02, z), (r + 0.075, 0.022, 0.05), soft=0.004))
            c.add(c.box((x, y / 2, z), (r * 0.8, -y / 2, 0.030)))
        else:
            c.add(c.box((x, -0.02, z), (0.05, 0.022, r + 0.075), soft=0.004))
            c.add(c.box((x, y / 2, z), (0.030, -y / 2, r * 0.8)))
    # A valve with its wheel.
    c.add(c.ball((-0.10, -0.20, 1.70), (0.16, 0.14, 0.15)), 0.02)
    c.add(c.limb((-0.10, -0.20, 1.70), (-0.10, -0.46, 1.70), 0.026), 0.01)
    g = Stone((-0.36, -0.52, 1.44), (0.16, -0.40, 1.96), 0.0070)
    t = euler(90, 0, 0)
    g.add(g.ring((-0.10, -0.46, 1.70), 0.185, 0.018, t))
    for i in range(3):
        q = i * PI / 3 + 0.3
        g.add(g.limb((-0.10 - math.cos(q) * 0.18, -0.46, 1.70 - math.sin(q) * 0.18), (-0.10 + math.cos(q) * 0.18, -0.46, 1.70 + math.sin(q) * 0.18), 0.012), 0.004)
    g.add(g.ball((-0.10, -0.46, 1.70), 0.036), 0.006)
    # A gauge of brass.
    e = Stone((-0.66, -0.52, 1.18), (-0.26, -0.22, 1.60), 0.0062)
    e.add(e.tube((-0.46, -0.36, 1.38), 0.125, 0.040, t))
    e.cut(e.tube((-0.46, -0.41, 1.38), 0.100, 0.018, t))
    e.add(e.limb((-0.46, -0.392, 1.38), (-0.41, -0.392, 1.44), 0.006))
    e.add(e.limb((-0.46, -0.32, 1.38), (-0.46, -0.24, 1.38), 0.032))
    c.keep(np.maximum(np.abs(c.x) - 1.30, c.z - 3.16))
    c.keep(c.y - 0.03)
    return Model('pipes', [iron(c, 2341, 1.0), iron(g, 2343, 0.5), e.body(GOLD, 0.4)], (7800, 1800, 340), 1024, back=0.0, far=0.5)


def boiler():
    """A riveted boiler that stands upright on a ring of stone, with a door of fire, brass bands and a chimney to 3.5 m."""
    f = Stone((-1.12, -1.12, 0), (1.12, 1.12, 0.36), 0.0155)
    f.add(f.tube((0, 0, 0.15), 1.04, 0.15))
    f.chipped(0.04, 0.6, 2361, 0.25)
    f.weathered(0.006, 0.2, 2362)
    c = Stone((-1.02, -1.16, 0.24), (1.02, 1.02, 3.62), 0.0145)
    c.add(turned(c, [(0.28, 0.88), (0.30, 0.90), (2.30, 0.90), (2.52, 0.82), (2.68, 0.66), (2.78, 0.42), (2.82, 0.24)]))
    c.add(turned(c, [(2.72, 0.32), (2.90, 0.30), (2.92, 0.23), (3.40, 0.22), (3.42, 0.28), (3.54, 0.30), (3.56, 0.27)]), 0.01)
    c.add(turned(c, [(0.28, 0.96), (0.40, 0.96), (0.41, 0.90)]))
    a = np.arctan2(c.y, c.x)
    q = np.hypot(c.x, c.y)
    seam = np.minimum(np.abs(np.mod(a + 0.3, PI / 2) - PI / 4) * q, np.abs(c.z - 1.30))
    c.add(np.maximum(np.maximum(np.abs(q - 0.90) - 0.014, seam - 0.065), np.maximum(0.45 - c.z, c.z - 2.24)), 0.0)
    # The door of the fire.
    c.add(np.maximum(np.hypot(c.x, c.z - 0.86) - 0.36, np.abs(c.y + 0.90) - 0.13), 0.006)
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.21, np.abs(c.z - 0.86) - 0.145), np.abs(c.y + 1.02) - 0.12), 0.006)
    for i in range(4):
        c.add(c.limb((-0.15 + i * 0.10, -0.985, 0.70), (-0.15 + i * 0.10, -0.985, 1.02), 0.014))
    pts = []
    for i in range(44):
        t = i * 2 * PI / 44
        for z in (0.50, 1.265, 1.335, 2.18):
            pts.append((math.cos(t) * 0.915, math.sin(t) * 0.915, z))
    rivets(c, pts, 0.021)
    c.add(c.string([(0.85, 0.1, 1.9), (1.0, 0.1, 1.9)], 0.05))
    g = Stone((-0.98, -0.98, 1.60), (0.98, 0.98, 2.62), 0.0140)
    for z in (1.72, 2.08):
        g.add(turned(g, [(z - 0.045, 0.918), (z - 0.03, 0.932), (z + 0.03, 0.932), (z + 0.045, 0.918)]))
        g.cut(turned(g, [(z - 0.2, 0.895), (z + 0.2, 0.895)]))
    g.weathered(0.002, 0.06, 2365)
    h = Stone((-0.26, -1.00, 0.68), (0.26, -0.84, 1.04), 0.0125)
    h.add(h.box((0, -0.905, 0.86), (0.20, 0.022, 0.135)))
    return Model('boiler', [f.body(TRIM, 0.6), iron(c, 2363, 1.1), g.body(GOLD, 0.5), h.body(GLOW, 0.05)], (7600, 1800, 340), 1024, far=0.7)


def cogs():
    """Three wheels that turned something once, on a plate at the wall. 2.8 m wide."""
    c = Stone((-1.46, -0.42, 0.40), (1.46, 0.08, 3.10), 0.0115)
    t = euler(90, 0, 0)
    c.add(c.box((0, -0.01, 1.70), (1.30, 0.03, 0.14), euler(0, 12, 0), 0.006))
    c.add(c.box((0.35, -0.01, 1.60), (0.14, 0.03, 1.05), euler(0, -14, 0), 0.006))
    for (x, z), r, n, y, win in (((-0.42, 1.62), 0.86, 26, -0.17, 6), ((0.74, 2.38), 0.52, 16, -0.19, 5), ((0.62, 1.02), 0.44, 14, -0.25, 0)):
        px, pz, q = c.x - x, c.z - z, None
        a, q = np.arctan2(pz, px), np.hypot(px, pz)
        d = q - r - 0.045 * np.clip(np.sin(a * n) * 2.6, -1, 1)
        if win:
            s = np.mod(a, 2 * PI / win) - PI / win
            hole = np.maximum(np.abs(q - r * 0.55) - r * 0.24, np.abs(PI / win - np.abs(s)) * -q + 0.055)
            d = np.maximum(d, -hole)
        c.add(np.maximum(d, np.abs(c.y - y) - 0.050), 0.0)
        c.add(np.maximum(np.maximum(q - r + 0.05, r - 0.15 - q), np.abs(c.y - y) - 0.068), 0.004)
        c.add(c.tube((x, y, z), r * 0.17, 0.095, t), 0.006)
        c.add(c.limb((x, 0.02, z), (x, y - 0.13, z), 0.052), 0.004)
    pts = [(x, -0.045, 1.70 - x * 0.21) for x in (-1.2, -1.05, 1.05, 1.2)]
    rivets(c, pts, 0.025)
    c.keep(c.y - 0.05)
    b = Stone((-1.40, -0.40, 0.40), (1.40, 0.0, 3.00), 0.0120)
    for (x, z), r, y in (((-0.42, 1.62), 0.115, -0.30), ((0.74, 2.38), 0.080, -0.31)):
        b.add(b.tube((x, y, z), r, 0.028, t))
        b.add(b.ball((x, y - 0.02, z), r * 0.6), 0.01)
    return Model('cogs', [iron(c, 2381, 1.0), b.body(GOLD, 0.35)], (7600, 1800, 340), 1024, floor=False, back=0.0, far=0.4)


ALL = {'lotus': lotus, 'lotus-broken': lotus_broken, 'lintel': lintel, 'lintel-broken': lintel_broken, 'signs': signs, 'pylon': pylon, 'sandheap': sandheap, 'colossus': colossus, 'obelisk': obelisk,
       'mask': mask, 'grille': grille, 'temple': temple, 'drumcolumn': drumcolumn, 'ironpost': ironpost, 'ironarch': ironarch, 'pipes': pipes, 'boiler': boiler, 'cogs': cogs}
