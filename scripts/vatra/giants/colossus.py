"""A hill that has got up: plates of cold slag on a body of fire, six-sided columns on its back, a furnace in its breast.

python scripts/vatra/giants/colossus.py OUT_DIR colossus [--form]
"""
import sys

import numpy as np

from clay import PI, P, Giant, Facets, at, ball, boulder, box, cast, join, lerp, less, limb, soft, spun, step, stone, swept, touch, write  # noqa: F401
from haunts import hewn

BUILT = dict(hip=0.18, hipz=0.82, thigh=0.38, shin=0.38, waist=0.21, neck=0.38, sh=0.44, shz=0.31, ua=0.36, fa=0.40)
BASALT = (0.060, 0.057, 0.058)
ASH = (0.205, 0.198, 0.190)
HOT = (1.0, 0.36, 0.05)
WHITE = (1.0, 0.66, 0.24)
#: The mouth of the furnace, in the space of the breast.
MOUTH = np.array([0.010, -0.250, 0.118])


def slag(seed=0, crack=0.16, hot=None, ash=0.55, more=None, tone=1.0, glow=0.75):
    """Rock that was liquid once. hot: (where, how far): there the cracks still glow. ash: how much lies on top of it."""
    def dress(d):
        q = d.at + seed * 0.53
        d.lay('stone', colour=np.asarray(BASALT) * tone, tile=0.8, old=0.3)
        # Tongues that have set one over another, and the holes of bubbles.
        a = q[..., 2] * 1.0 + 0.35 * q[..., 0] + 0.045 * P.noise(q, 0.16, 701, 3)
        tongue = np.mod(a / 0.085, 1)
        d.h += (tongue ** 3) * 0.0065 * step(-0.2, 0.3, P.noise(q, 0.22, 703, 2))
        d.h += P.noise(q, 0.060, 705, 4) * 0.0055 + P.noise(q, 0.013, 707, 2) * 0.0013
        pit = step(0.30, 0.62, P.noise(q, 0.017, 709, 2)) * step(-0.1, 0.35, P.noise(q, 0.13, 711, 2))
        d.h -= pit * 0.0042
        d.lay('void', pit * 0.75)
        # Rust where iron has come out.
        d.lay('stone', step(0.15, 0.65, P.noise(q, 0.15, 713, 3)) * 0.55, colour=(0.110, 0.052, 0.030))
        w = q + 0.020 * np.stack([P.noise(q, 0.07, 715 + i, 2) for i in range(3)], -1)
        c = P.cells(w, crack, 60 + seed)
        where = step(-0.30, 0.15, P.noise(q, 0.25, 719, 2))
        k = np.exp(-(c / 0.0065) ** 2) * where
        d.h -= k * 0.0150
        d.lay('void', np.exp(-(c / 0.0045) ** 2) * where * 0.95)
        g = step(0.25, 0.85, d.n[..., 2] + 0.45 * P.noise(q, 0.11, 721, 3) + ash - 0.60) * (1 - pit) * (1 - k)
        d.h += g * 0.0020
        d.lay('stone', g * 0.80, colour=ASH, old=0.2)
        if hot is not None:
            for at_, far in hot if isinstance(hot, list) else [hot]:
                r = np.sqrt(((d.at - np.asarray(at_)) ** 2).sum(-1)) + 0.05 * P.noise(q, 0.10, 723, 2)
                h = step(far, far * 0.35, r)
                d.lay('light', np.exp(-(c / 0.0044) ** 2) * where * h, colour=HOT, power=glow)
                d.lay('light', np.exp(-(c / 0.0018) ** 2) * where * h ** 2, colour=WHITE, power=glow * 1.3)
        if more:
            more(d)
    return dress


def molten(power=0.55, size=0.065, dark=0.92):
    """What is under the plates: a skin that has set, and light in the cracks of it."""
    def dress(d):
        d.lay('stone', colour=(0.040, 0.030, 0.027), old=0.0)
        c = P.cells(d.at + 0.014 * np.stack([P.noise(d.at, 0.05, 731 + i, 2) for i in range(3)], -1), size, 77)
        k = np.exp(-(c / (size * 0.10)) ** 2)
        d.h -= k * 0.006
        d.lay('light', k, colour=HOT, power=power)
        d.lay('light', np.exp(-(c / (size * 0.045)) ** 2), colour=WHITE, power=power * 1.2)
        d.lay('void', step(0.0, 0.6, P.noise(d.at, 0.09, 735, 2)) * dark)
    return dress


def column(f, joint, a, b, r, seed=0, hot=None, mirror=None, small=False, share=0.75):
    """Basalt sets in columns with six sides. From a (hidden) to b, where it has broken off."""
    rng = np.random.default_rng(500 + seed)
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    z = d / np.linalg.norm(d)
    x = np.cross(z, (0.2, 1.0, 0.1))
    x = x / np.linalg.norm(x)
    y = np.cross(z, x)
    n = 6
    ang = (np.arange(n) + rng.uniform(-0.16, 0.16, n)) / n * 2 * PI + rng.uniform(0, 1)
    q = r * rng.uniform(0.90, 1.08, n)
    corners = np.stack([np.cos(ang) * q, np.sin(ang) * q], -1)
    # The end is not quite straight.
    tilt = rng.uniform(-0.35, 0.35, 2)
    line = lambda t, px, py: a + d * min(t, 1) + z * (tilt[0] * px + tilt[1] * py if t > 0.99 else 0) + x * px + y * py
    g = Facets(line, [(0.0, 0.94, 0, 0), (1.0, 1.0, 0, 0), (1.02, 0.86, 0, 0), (1.04, 1e-5, 0, 0)], corners, 0.09)
    # The last two rows close it: a slanting rim, and the end itself.
    top = b + z * r * 0.10
    g.p[-2] = g.p[-3] + (top - g.p[-3]) * 0.14 + z * r * 0.06
    g.p[-1] = g.p[-2].mean(0)
    g.__dict__.update(Facets.faces(g.p))
    long = float(np.linalg.norm(d))

    def dress(e):
        s = seed * 0.77
        p = e.at + s
        e.lay('stone', colour=np.asarray(BASALT) * (1.05 + 0.25 * np.sin(seed * 1.7)), tile=0.7, old=0.3)
        t = ((e.at - a) * z).sum(-1)
        e.h += P.noise(p, 0.050, 741, 3) * 0.0030 + P.noise(p, 0.011, 743, 2) * 0.0010
        # Joints across it, as if it were laid of drums.
        j = np.abs(np.mod((t + 0.010 * P.noise(p, 0.06, 745, 2)) / 0.095 + 0.3 * seed, 1) - 0.5) * 2
        e.h -= step(0.90, 1.0, j) * 0.0050
        e.lay('void', step(0.94, 1.0, j) * 0.8)
        flat = step(0.985, 1.0, t / long)
        lit = step(0.30, 0.85, e.n[..., 2] + 0.3 * P.noise(p, 0.07, 747, 3))
        e.lay('stone', np.clip(flat * 0.55 + lit * 0.45, 0, 1) * 0.85, colour=ASH, old=0.2)
        if hot:
            low = step(hot, 0.0, t + 0.03 * P.noise(p, 0.05, 749, 2))
            e.lay('light', low ** 2 * 0.9, colour=HOT, power=0.40)
    s = f.add(joint, g, dress, share=share, small=small, mirror=mirror)
    s.facets = g
    return s


def colossus():
    f = Giant('colossus', 1536, (13500, 3200), BUILT, seed=231, pose=dict(hand_r=(-0.92, -0.20, 0.62), hand_l=(0.92, -0.20, 0.62), foot_r=(-0.32, 0, 0), foot_l=(0.32, 0, 0), elbow_r=(-0.3, 0.9, 0.0), elbow_l=(0.3, 0.9, 0.0)), far=0.40)
    f.tone = (0.50, 1.40, 0.06, 0.7)
    f.quality, f.small = (72, 52, 60), 384

    def put(joint, mid, half, cuts, dress, fine=1.0, share=0.75, seed=0, edge=0.020, chip=0.020, mirror=None, turn=None, small=False, grid=(180, 150)):
        f.add(joint, cast(hewn(mid, half, cuts, edge, chip, seed, turn), mid, far=float(np.linalg.norm(half)) + 0.06, fine=grid, turn=turn), dress, closed=True, share=share, fine=fine, mirror=mirror, small=small)
    eight = lambda a, b=None, c=None: [((s, t, 0), a) for s in (0.7, -0.7) for t in (0.7, -0.7)] + ([((s, 0, -0.8), b) for s in (0.6, -0.6)] if b else []) + ([((s, 0, 0.8), c) for s in (0.6, -0.6)] if c else [])

    # The fire between the plates: seen at the waist, in the armpits, in elbows and knees.
    f.add('hips', cast(lambda p: join(ball(p, (0, 0.01, 0.140), (0.165, 0.130, 0.170)), ball(p, (0, 0.02, 0.02), (0.150, 0.125, 0.09)), 0.05), (0, 0.01, 0.13), far=0.34, fine=(90, 70)), molten(0.70), closed=True, share=0.6, fine=0.7)
    for j, m, r, z in (('arm_r', 'arm_l', 0.098, 0.0), ('fore_r', 'fore_l', 0.092, 0.0), ('thigh_r', 'thigh_l', 0.118, 0.0), ('shin_r', 'shin_l', 0.102, 0.0), ('hand_r', 'hand_l', 0.082, 0.0)):
        f.add(j, cast(lambda p, r=r: ball(p, (0, 0.006, 0), (r, r, r * 1.15)), (0, 0.006, 0), far=0.2, fine=(50, 40)), molten(0.45, 0.070), closed=True, mirror=m, share=0.5, fine=0.7)

    # ---- the breast
    def trunk(p):
        t = hewn((0, 0.030, 0.205), (0.405, 0.255, 0.215), [((0.82, 0, -0.57), 0.250), ((-0.82, 0, -0.57), 0.260), ((0.50, 0, 0.87), 0.255), ((-0.50, 0, 0.87), 0.245), ((0, -0.80, -0.60), 0.235), ((0, -0.62, 0.78), 0.262), ((0, 0.70, 0.70), 0.262), ((0, 0.80, -0.60), 0.225), ((0.62, -0.78, 0), 0.325), ((-0.62, -0.78, 0), 0.335), ((0.6, 0.8, 0), 0.330), ((-0.6, 0.8, 0), 0.320)], 0.026, 0.022, 3)(p)
        t = less(t, ball(p, MOUTH + (0, -0.02, 0), (0.150, 0.150, 0.098)) + 0.022 * P.noise(p, 0.06, 3, 2), 0.022)
        return t

    def furnace(d):
        q = (d.at - MOUTH) / (0.150, 0.150, 0.098)
        r = np.sqrt((q * q).sum(-1)) + 0.16 * P.noise(d.at, 0.040, 751, 3)
        front = step(-0.05, -0.10, d.at[..., 1])
        d.lay('stone', step(1.55, 1.10, r) * front * 0.7, colour=(0.12, 0.040, 0.020))
        d.lay('light', step(1.10, 0.86, r) * front, colour=HOT, power=0.95, veins=0.35)
        d.lay('light', step(0.98, 0.70, r) * front, colour=WHITE, power=1.35, veins=0.3)
    f.add('chest', cast(trunk, (0, 0.050, 0.205), far=0.56, fine=(280, 230)), slag(1, 0.19, (MOUTH, 0.27), 0.6, furnace), closed=True, share=0.95, fine=1.5)
    # Lips of stone around it, like the teeth of a jaw.
    for i, (x, z, w, h, t) in enumerate(((-0.140, 0.150, 0.034, 0.056, 24), (0.146, 0.156, 0.034, 0.054, -22), (0.096, 0.006, 0.050, 0.044, 28), (0.014, -0.014, 0.054, 0.040, 4), (-0.076, 0.000, 0.050, 0.042, -20))):
        stone(f, 'chest', (x * 1.15, -0.262, z), (w, 0.070, h), slag(10 + i, 0.12, (MOUTH, 0.17), 0.5), seed=60 + i, fine=0.75, share=0.75, turn=spun(0, t, 0), chip=0.012, n=11)
    # Breast plates over it.
    put('chest', (-0.225, -0.175, 0.300), (0.185, 0.095, 0.112), [((-0.7, -0.6, -0.4), 0.155), ((0.7, -0.5, -0.5), 0.150), ((0.3, -0.7, 0.7), 0.140), ((-0.6, 0, 0.8), 0.160)], slag(2, 0.17, (MOUTH, 0.20)), seed=21, turn=spun(12, 6, -12), fine=1.0)
    put('chest', (0.230, -0.170, 0.292), (0.180, 0.095, 0.112), [((0.7, -0.6, -0.4), 0.155), ((-0.7, -0.5, -0.5), 0.145), ((-0.3, -0.7, 0.7), 0.140), ((0.6, 0, 0.8), 0.155)], slag(3, 0.17, (MOUTH, 0.20)), seed=22, turn=spun(12, -8, 14), fine=1.0)

    # ---- the hill on its back: a crown of columns, the highest behind the head
    rng = np.random.default_rng(17)
    k = 0
    r = 0.062
    for row in range(5):
        for col in range(-3, 4):
            x = (col + 0.5 * (row % 2)) * r * 1.86
            y = 0.075 + row * r * 1.56
            if abs(x) > 0.335 - 0.02 * row or (row == 0 and abs(x) < 0.10):
                continue
            away = abs(x) / 0.33
            high = 0.42 + 0.34 * (1 - away ** 1.6) - 0.105 * row + rng.uniform(-0.055, 0.055)
            lean = np.array([x * 0.62, 0.14 + 0.17 * row, 1.0])
            lean = lean / np.linalg.norm(lean)
            a = np.array([x, y, 0.200 - 0.040 * row])
            column(f, 'chest', a, a + lean * (high - 0.10), r * rng.uniform(0.90, 1.04), k, hot=0.20 if away < 0.75 and row < 4 else None, small=False, share=0.7)
            k += 1
    for i, (x, y, z, s) in enumerate(((-0.27, 0.235, 0.140, 0.120), (0.26, 0.245, 0.120, 0.115), (0.02, 0.290, 0.090, 0.130), (-0.12, 0.300, 0.010, 0.095), (0.17, 0.285, -0.010, 0.090))):
        stone(f, 'chest', (x, y, z), (s * 1.15, s * 0.85, s), slag(20 + i, 0.15), seed=70 + i, fine=0.85, share=0.7, chip=0.018)

    # ---- the head: a block with a brow like a ledge
    def skull(p):
        t = hewn((0, 0.004, 0.105), (0.112, 0.130, 0.118), [((0.66, -0.75, 0), 0.146), ((-0.66, -0.75, 0), 0.146), ((0.6, 0, 0.8), 0.142), ((-0.6, 0, 0.8), 0.142), ((0, -0.7, 0.7), 0.150), ((0, 0.7, 0.7), 0.140)], 0.018, 0.010, 7)(p)
        t = join(t, box(p, (0, -0.092, 0.150), (0.122, 0.058, 0.030), spun(10, 0, 0), 0.020), 0.016)
        t = join(t, box(p, (0, -0.075, 0.000), (0.098, 0.090, 0.050), spun(-4, 0, 0), 0.026), 0.012)
        for s in (-1, 1):
            t = less(t, ball(p, (s * 0.054, -0.142, 0.104), (0.036, 0.050, 0.019)), 0.010)
        return less(t, box(p, (0, -0.150, 0.045), (0.074, 0.050, 0.008), None, 0.004), 0.010)

    def looks(d):
        x, y, z = (d.at[..., i] for i in range(3))
        front = step(-0.075, -0.095, y)
        e = np.sqrt(((np.abs(x) - 0.054) / 0.029) ** 2 + ((z - 0.103 - 0.10 * (np.abs(x) - 0.054)) / 0.0125) ** 2)
        d.lay('void', step(1.6, 1.1, e) * front * 0.9)
        d.lay('light', step(1.10, 0.80, e) * front, colour=HOT, power=1.1)
        d.lay('light', step(0.80, 0.35, e) * front, colour=WHITE, power=1.7)
        m = np.maximum(np.abs(z - 0.045 - 0.007 * np.sin(x * 95)) - 0.0070, np.abs(x) - 0.066)
        d.lay('light', step(0.002, -0.002, m) * front, colour=HOT, power=0.85, veins=0.3)
    f.add('head', cast(skull, (0, -0.004, 0.085), far=0.30, fine=(240, 210)), slag(4, 0.11, ((0, -0.14, 0.05), 0.10), 0.5, looks), closed=True, share=1.3, fine=1.35)
    for i, (x, y, h, r2) in enumerate(((0.0, 0.050, 0.190, 0.038), (0.066, 0.040, 0.130, 0.034), (-0.068, 0.036, 0.150, 0.035), (0.034, -0.018, 0.100, 0.028), (-0.034, -0.012, 0.085, 0.027))):
        column(f, 'head', (x, y, 0.150), (x * 1.5, y * 1.4 + 0.02, 0.185 + h), r2, 60 + i, small=i > 2)
    put('head', (0.0, -0.110, -0.052), (0.070, 0.050, 0.036), [((0.6, -0.6, -0.5), 0.066), ((-0.6, -0.6, -0.5), 0.066)], slag(5, 0.09), seed=23, fine=0.8, chip=0.008, edge=0.012)

    # ---- hips
    put('hips', (0, 0.004, -0.010), (0.250, 0.190, 0.092), [((0.75, 0, -0.66), 0.170), ((-0.75, 0, -0.66), 0.172), ((0.7, -0.7, 0), 0.250), ((-0.7, -0.7, 0), 0.250), ((0.7, 0.7, 0), 0.250), ((-0.7, 0.7, 0), 0.250)], slag(6, 0.17, ((0, 0, 0.12), 0.20)), seed=24, fine=1.0)
    for i, (a, z, s) in enumerate(((0.0, 0.125, 0.082), (1.15, 0.135, 0.085), (-1.15, 0.120, 0.088), (2.45, 0.140, 0.092), (-2.40, 0.130, 0.090))):
        x, y = 0.190 * np.sin(a), -0.150 * np.cos(a)
        stone(f, 'hips', (x, y, z), (s, s * 0.70, s * 0.82), slag(30 + i, 0.13), seed=80 + i, fine=0.75, share=0.7, turn=spun(0, 0, np.degrees(a)))
    put('hips', (0.0, -0.150, -0.135), (0.092, 0.045, 0.110), [((0.7, 0, -0.7), 0.105), ((-0.7, 0, -0.7), 0.100)], slag(7, 0.14), seed=25, turn=spun(-10, 0, 0), fine=0.7)

    # ---- shoulders, each a hill of its own
    def hill(m, s, many, seed_):
        rng = np.random.default_rng(seed_)
        put(f'pad_{m}', (s * 0.050, 0.006, 0.055), (0.205, 0.215, 0.125), [((s * 0.6, 0, 0.8), 0.170), ((s * 0.75, -0.66, 0), 0.225), ((s * 0.75, 0.66, 0), 0.225), ((0, -0.62, 0.78), 0.190), ((0, 0.62, 0.78), 0.190), ((s * 0.80, 0, -0.60), 0.200), ((s * -0.7, 0, 0.7), 0.160)], slag(8 + seed_, 0.18), seed=26 + seed_, fine=1.1, chip=0.026)
        for i in range(many):
            a = 2 * PI * i / 6
            c = np.array([s * 0.060, 0.010]) + (0 if i == 6 else 1) * 0.105 * np.array([np.cos(a), np.sin(a)])
            out = np.array([s * (0.42 + 0.9 * (c[0] * s - 0.05)), 0.9 * c[1], 1.0])
            out = out / np.linalg.norm(out)
            p = np.array([c[0], c[1], 0.080])
            column(f, f'pad_{m}', p, p + out * (rng.uniform(0.13, 0.25) + (0.07 if i == 6 else 0)), 0.054, 100 + seed_ * 10 + i, small=i in (1, 4))
    hill('r', -1, 7, 1)
    hill('l', 1, 5, 2)
    put('arm_r', (0, 0.004, -0.165), (0.122, 0.128, 0.120), eight(0.148, 0.140), slag(11, 0.16, ((0, 0, -0.36), 0.16)), seed=30, mirror='arm_l', fine=0.9)
    # Forearms that get thicker towards the fist.
    put('fore_r', (-0.012, 0.0, -0.215), (0.172, 0.176, 0.150), eight(0.212, 0.200, 0.160), slag(12, 0.17, ((0, 0, 0.0), 0.17)), seed=31, mirror='fore_l', fine=1.1, chip=0.026)
    stone(f, 'fore_r', (-0.120, 0.080, -0.170), (0.085, 0.100, 0.150), slag(13, 0.14), seed=90, mirror='fore_l', fine=0.8, share=0.7)
    stone(f, 'fore_r', (-0.040, 0.082, 0.010), (0.100, 0.062, 0.098), slag(9, 0.12, ((0, 0, 0), 0.12)), seed=93, mirror='fore_l', fine=0.75, share=0.7)
    stone(f, 'fore_r', (0.074, -0.030, -0.020), (0.048, 0.080, 0.075), slag(9, 0.12, ((0, 0, 0), 0.12)), seed=94, mirror='fore_l', fine=0.65, share=0.65, small=True)
    for i, (y, h) in enumerate(((0.090, 0.18), (0.020, 0.23), (-0.045, 0.15))):
        column(f, 'fore_r', (-0.105, y, -0.200), (-0.190 - 0.02 * i, y + 0.05, -0.150 + h), 0.044, 130 + i, mirror='fore_l', small=i == 2)

    def knuckles(p):
        t = hewn((0, 0.012, -0.105), (0.178, 0.125, 0.105), [((0.7, 0, -0.7), 0.180), ((-0.7, 0, -0.7), 0.180), ((0, 0.7, -0.7), 0.140)], 0.028, 0.018, 41)(p)
        return t
    f.add('hand_r', cast(knuckles, (0, 0.010, -0.105), far=0.32, fine=(150, 130)), slag(14, 0.14, ((0, 0, 0.0), 0.12)), closed=True, mirror='hand_l', share=0.75, fine=1.0)
    for i in range(3):
        x = -0.118 + 0.118 * i
        stone(f, 'hand_r', (x, 0.004, -0.225), (0.060, 0.082, 0.078), slag(40 + i, 0.11), seed=100 + i, mirror='hand_l', fine=0.75, share=0.7, chip=0.010, n=12)
        stone(f, 'hand_r', (x * 0.98, -0.108, -0.205), (0.055, 0.078, 0.055), slag(44 + i, 0.11), seed=104 + i, mirror='hand_l', fine=0.65, share=0.7, chip=0.009, n=11, small=i == 1)
    stone(f, 'hand_r', (-0.190, -0.075, -0.120), (0.054, 0.098, 0.058), slag(48, 0.11), seed=108, mirror='hand_l', fine=0.7, share=0.7, turn=spun(0, 0, -16), n=11)

    # ---- legs like the feet of a cliff
    put('thigh_r', (-0.004, 0.0, -0.190), (0.140, 0.148, 0.168), eight(0.172, 0.180, 0.165), slag(15, 0.17, ((0, 0, -0.38), 0.17)), seed=33, mirror='thigh_l', fine=1.0)
    stone(f, 'thigh_r', (-0.105, -0.055, -0.150), (0.070, 0.090, 0.130), slag(16, 0.13), seed=91, mirror='thigh_l', fine=0.7, share=0.7)
    stone(f, 'shin_r', (0, -0.085, 0.008), (0.098, 0.075, 0.092), slag(17, 0.12, ((0, 0.02, 0), 0.13)), seed=92, mirror='shin_l', fine=0.8, share=0.75)
    put('shin_r', (0, 0.006, -0.215), (0.158, 0.168, 0.160), eight(0.198, None, 0.150) + [((0, -0.7, 0.7), 0.175), ((0, 0.7, 0.7), 0.175)], slag(18, 0.17, ((0, 0, 0.0), 0.15)), seed=34, mirror='shin_l', fine=1.05, chip=0.026)
    column(f, 'shin_r', (-0.115, 0.050, -0.300), (-0.170, 0.075, -0.080), 0.046, 140, mirror='shin_l')
    column(f, 'shin_r', (-0.085, 0.120, -0.320), (-0.115, 0.170, -0.130), 0.043, 141, mirror='shin_l', small=True)
    put('foot_r', (0, -0.035, -0.022), (0.172, 0.190, 0.066), [((0, -0.55, 0.83), 0.120), ((0.75, -0.66, 0), 0.225), ((-0.75, -0.66, 0), 0.225), ((0.6, 0, 0.8), 0.128), ((-0.6, 0, 0.8), 0.128)], slag(19, 0.15), seed=35, mirror='foot_l', fine=0.95)
    for i, x in enumerate((-0.108, 0.0, 0.108)):
        stone(f, 'foot_r', (x, -0.232 + abs(x) * 0.25, -0.044), (0.060, 0.078, 0.047), slag(50 + i, 0.11), seed=110 + i, mirror='foot_l', fine=0.65, share=0.65, n=11, small=i == 1)
    return f


if __name__ == '__main__':
    write({'colossus': colossus}, sys.argv[1:])
