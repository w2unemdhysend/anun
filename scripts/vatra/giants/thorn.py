"""Roots and briar that have grown into the shape of somebody, around a small light.

python scripts/vatra/giants/thorn.py OUT_DIR thorn [--form]
"""
import math
import sys

import numpy as np

from clay import PI, P, Giant, at, ball, braid, cast, curve, lerp, placed, soft, spun, step, swept, unit, write

BUILT = dict(hip=0.105, hipz=0.95, thigh=0.46, shin=0.45, waist=0.22, neck=0.36, sh=0.215, shz=0.285, ua=0.335, fa=0.345)
UA = BUILT['ua']
BARK = (0.112, 0.083, 0.060)
PALE = (0.72, 1.0, 0.36)
STEMS = soft((0, 1.0), (0.5, 0.86), (0.85, 0.62), (1, 0.30))


def bark(k=1.0, moss=0.35, seed=0, tip=0.0, near=None, green=False):
    """k: how light. near: (where, how far) a light shines on it. tip: where along it the bark gets thin and red."""
    c = np.asarray((0.052, 0.066, 0.026) if green else BARK) * k

    def dress(d):
        d.lay('wood', colour=c, rings=1.3)
        q = d.at + seed * 0.37
        # Furrows along it that part and meet, and rings where it has stopped for a winter.
        a = d.u * 2 * PI * 4 + 1.5 * P.noise(np.stack([d.s * 6, d.t * 0.9, d.s * 0 + seed], -1), 0.05, 501, 2)
        r = np.abs(np.sin(a))
        d.h += (r - 0.6) * 0.0030 + P.noise(q, 0.020, 503, 3) * 0.0022
        d.lay('void', step(0.22, 0.04, r) * 0.55)
        ring = np.exp(-((np.mod(d.t / 0.052 + 0.4 * P.noise(q, 0.1, 505, 2), 1) - 0.5) / 0.07) ** 2)
        d.h += ring * 0.0012
        if tip:
            d.lay('wood', step(tip, 1.0, d.v) * 0.8, colour=(0.120, 0.044, 0.030))
        g = step(0.35, 0.80, d.n[..., 2] + 0.55 * P.noise(q, 0.07, 507, 3) + moss - 0.45) * step(-0.2, 0.15, P.noise(q, 0.022, 509, 3) + 0.3 * (moss - 0.4))
        d.h += g * 0.0022
        d.lay('moss', g * 0.9, colour=(0.056, 0.070, 0.024))
        if near is not None:
            far = np.sqrt(((d.at - np.asarray(near[0])) ** 2).sum(-1))
            face = np.clip(((np.asarray(near[0]) - d.at) * d.n).sum(-1) / np.maximum(far, 1e-3), 0, 1)
            d.lay('light', step(near[1], near[1] * 0.25, far) * face ** 1.5 * 0.55, colour=PALE, power=0.55)
    return dress


def stem(f, joint, line, r, dress=None, r1=None, wob=0.10, seed=0, second=None, mirror=None, small=False, fine=0.62, share=0.72, flat=1.0, tips=(0.02, 0.03), sides=None):
    """One root. r: how thick at its thick end; r1: how thick at the other."""
    rng = np.random.default_rng(6000 + seed)
    a, b = rng.uniform(0, 6.28, 2)
    r1 = r * 0.12 if r1 is None else r1
    rad = lambda t: lerp(r, r1, t ** 1.15) * (1 + wob * np.sin(t * 17 + a) + wob * 0.7 * np.sin(t * 31 + b))
    return f.add(joint, swept(line, rad, flat=flat, up=(0.13, 1.0, 0.09), tips=tips), dress or bark(seed=seed), closed=True, fine=fine, share=share, small=small, second=second, mirror=mirror)


def spikes(line, r, n, big=1.0, seed=0, a=0.06, b=0.96, lean=0.45, away=None):
    """Where thorns stand on a root: along a line, all around it. away: a point they turn away from."""
    rng = np.random.default_rng(8000 + seed)
    k = line if callable(line) else curve(line)
    out = []
    for i in range(n):
        t = a + (b - a) * (i + rng.uniform(0.2, 0.8)) / n
        p = k(np.array([t]))[0][:3]
        d = unit((k(np.array([min(1, t + 0.01)])) - k(np.array([max(0, t - 0.01)])))[0][:3])
        side = unit(np.cross(d, rng.normal(size=3)))
        if away is not None:
            side = unit(side * 0.6 + unit(p - np.asarray(away)))
            side = unit(side - d * (side @ d))
        z = unit(side + d * lean)
        x = unit(np.cross(z, rng.normal(size=3)))
        m = np.eye(4)
        s = big * rng.uniform(0.65, 1.15) * (1 - 0.35 * t)
        q = r(t) if callable(r) else r * (1 - 0.7 * t)
        m[:3, 0], m[:3, 1], m[:3, 2] = x * s, np.cross(z, x) * s, z * s
        m[:3, 3] = p + side * q * 0.75
        out.append(m)
    return out


THORN = P.dome((0.0072, 0.0072, 0.046), (0, PI * 0.56), power=1.55)


def horny(d):
    d.lay('wood', colour=(0.100, 0.050, 0.032))
    d.lay('bone', step(0.75, 0.15, d.v) * 0.9, colour=(0.34, 0.22, 0.13), old=0.7)


def petals(d):
    """Five of them, cut out of one round sheet, with their stamens."""
    r, a = d.v, 2 * PI * d.u
    q = np.abs(np.mod(a / (2 * PI / 5) + 0.5, 1) - 0.5) * 2
    d.lay('cloth', colour=(0.62, 0.55, 0.47), dirty=0.1, fade=0.0)
    d.lay('cloth', step(0.75, 0.15, r) * 0.7, colour=(0.52, 0.30, 0.26), dirty=0.1, fade=0.0)
    d.lay('gold', step(0.24, 0.17, r), tone=0.75)
    d.lay('light', 0.10 * step(0.2, 0.5, r), colour=(1.0, 0.90, 0.74), power=0.6)
    edge = 0.97 - 0.42 * q ** 2.4 - 0.05 * np.exp(-(q / 0.12) ** 2)
    d.alpha = np.minimum(d.alpha, step(0.02, -0.02, r - edge)).astype(np.float32)


def flower(u, v):
    a = 2 * PI * u
    r = 0.058 * np.asarray(v, float)
    return np.stack([r * np.cos(a), r * np.sin(a), 0.020 * v ** 1.6 + 0.004 * np.sin(5 * a) * v], -1)


def leaf(u, v):
    w = 0.019 * np.sin(PI * np.clip(v, 0, 1) ** 0.8)
    x = (np.asarray(u, float) - 0.5) * 2
    return np.stack([x * w, 0.010 * np.abs(x) + 0.012 * np.sin(v * 2.6), 0.078 * np.asarray(v, float)], -1)


def green(d):
    x = np.abs(d.u - 0.5) * 2
    d.lay('moss', colour=(0.046, 0.058, 0.022))
    d.lay('wood', step(0.4, 0.9, d.v + 0.3 * P.noise(d.at * 1.0 + d.luck, 0.02, 3, 2)) * 0.6, colour=(0.120, 0.060, 0.026))
    d.h -= np.exp(-(x / 0.10) ** 2) * 0.0010 + np.exp(-((np.mod(d.v * 7 - x * 1.5, 1) - 0.5) / 0.12) ** 2) * 0.0005


def on_line(line, ts, seed=0, size=1.0, up=(0, 0, 1), lift=0.0):
    """Places along a line for flowers and leaves, turned away from it."""
    rng = np.random.default_rng(9000 + seed)
    k = line if callable(line) else curve(line)
    out = []
    for t in ts:
        p = k(np.array([t]))[0][:3]
        z = unit(np.asarray(up, float) + rng.normal(0, 0.45, 3))
        x = unit(np.cross(z, rng.normal(size=3)))
        s = size * rng.uniform(0.75, 1.15)
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x * s, np.cross(z, x) * s, z * s, p + z * lift
        out.append(m)
    return out


def thorn():
    f = Giant('thorn', 1024, (8800, 1800), BUILT, seed=211, pose=dict(hand_r=(-0.72, -0.08, 0.86), hand_l=(0.72, -0.08, 0.86), foot_r=(-0.20, 0, 0), foot_l=(0.20, 0, 0)), far=0.26)
    f.tone = (0.90, 1.20, 0.07, 0.5)
    f.quality, f.small = (72, 60, 60), 256
    heart = np.array([0.0, -0.030, 0.395])
    up = ('waist', lambda p: step(0.00, 0.20, p[..., 2]))

    # The trunk: roots that go round one another and leave a hollow in the breast.
    wide = curve([(-0.10, 0.075, 0), (0.0, 0.098, 0), (0.10, 0.078, 0), (0.20, 0.090, 0), (0.32, 0.142, 0), (0.44, 0.162, 0), (0.54, 0.128, 0), (0.62, 0.062, 0), (0.70, 0.040, 0)])
    n = 9
    for i in range(n):
        rng = np.random.default_rng(100 + i)
        a0 = 2 * PI * (i + 0.5) / n
        t = np.linspace(0, 1, 15)
        q = wide(t)
        z, r = q[:, 0] + rng.uniform(-0.02, 0.02), q[:, 1] * (1 + 0.07 * np.sin(t * 9 + i))
        a = a0 + 1.15 * (t - 0.62) * (1 if i % 3 else -1.2) + 0.16 * np.sin(t * 7 + 2 * i)
        # They bend aside in front of the light.
        w = np.mod(a + PI, 2 * PI) - PI
        gap = np.exp(-((z - heart[2]) / 0.085) ** 2) * np.exp(-(w / 0.75) ** 2)
        w = w + np.where(w >= 0, 1, -1) * gap * 0.42
        r = r + gap * 0.012
        line = np.stack([np.sin(w) * r, -np.cos(w) * r * 0.80 + 0.03 * np.sin(PI * t), z], -1)
        thick = (0.030, 0.024, 0.033)[i % 3]
        stem(f, 'hips', line, thick, bark(0.85 + 0.12 * (i % 3), 0.35, i, near=(heart, 0.19)), r1=0.013, seed=i, second=up, fine=0.75, share=0.85)
    for i in range(7):
        a = 2 * PI * i / 7 + 0.4
        t = np.linspace(0, 1, 9)
        r = np.interp(t, [0, 0.35, 0.7, 1], [0.090, 0.070, 0.120, 0.150])
        b = a - 1.9 * t
        line = np.stack([np.sin(b) * r, -np.cos(b) * r * 0.80 + 0.03 * np.sin(PI * t), lerp(-0.05, 0.50, t)], -1)
        if i in (0, 6):
            line[5:, 0] += np.sign(line[5:, 0]) * 0.03
        stem(f, 'hips', line, 0.017, bark(1.15, 0.2, 20 + i, near=(heart, 0.19)), r1=0.006, seed=20 + i, second=up, small=i % 2 == 0, fine=0.5)

    def glow(d):
        d.lay('light', colour=PALE, power=2.0, veins=0.5)
        k = P.cells(d.at, 0.030, 5)
        d.h -= np.exp(-(k / 0.004) ** 2) * 0.004
        d.lay('wood', np.exp(-(k / 0.0035) ** 2) * 0.9, colour=(0.16, 0.15, 0.05))
    f.add('hips', cast(lambda p: ball(p, heart, (0.058, 0.050, 0.074)) + 0.010 * P.noise(p, 0.05, 3, 2), heart, far=0.12, fine=(60, 50)), glow, closed=True, second=up, share=1.1, fine=0.9)
    for i in range(6):
        a = 2 * PI * i / 6
        d = np.array([np.sin(a), 0.2 - 0.5 * np.cos(a), 0.75 * np.cos(a)])
        stem(f, 'hips', [heart + d * 0.045, heart + d * 0.085 + (0.01, 0, 0.012), heart + d * 0.150], 0.0095, bark(0.9, 0, 40 + i, near=(heart, 0.16)), r1=0.007, seed=40 + i, second=up, small=True, fine=0.45, share=0.5)

    # Shoulders: they come out of the neck and go over into the arms. The breast space begins 0.22 above the hips.
    for i, (y, z, r) in enumerate(((-0.045, 0.030, 0.036), (0.040, 0.045, 0.041), (0.0, -0.030, 0.032))):
        stem(f, 'chest', [(-0.020, 0.02 + y * 0.5, 0.375 + z * 0.4), (-0.090, 0.010 + y, 0.345 + z), (-0.170, 0.005 + y, 0.318 + z * 0.9), (-0.235, y * 0.7, 0.262 + z * 0.4), (-0.262, y * 0.3, 0.180)], r, bark(0.95, 0.75, 50 + i), r1=0.016, seed=50 + i, mirror='chest', fine=0.7)
    arm = [(0.012, 0, 0.030), (0, 0, -0.10), (0, 0.004, -UA), (0, 0, -UA - 0.17), (0, 0, -UA - 0.335)]
    fat = soft((0, 0.046), (0.12, 0.052), (0.35, 0.044), (0.49, 0.034), (0.62, 0.046), (0.85, 0.033), (1, 0.025))
    bend = ('sleeve_r', lambda p: step(-UA + 0.085, -UA - 0.085, p[..., 2]))
    for i in range(4):
        r = (0.033, 0.026, 0.030, 0.021)[i]
        line = braid(arm, fat, i, 4, 1.15, 0.1 * i, out=0.66, wobble=0.22, seed=i)
        stem(f, 'arm_r', line, r, bark(0.88 + 0.1 * (i % 3), 0.35, 60 + i), r1=r * 0.62, seed=60 + i, mirror='arm_l', second=bend, fine=0.75, share=0.8)
    leg = [(0.055, 0.004, 0.120), (0.012, 0.002, 0.010), (0, 0, -0.12), (0, -0.004, -0.46), (0, 0.012, -0.66), (0, 0.004, -0.87)]
    calf = soft((0, 0.034), (0.10, 0.060), (0.22, 0.070), (0.48, 0.046), (0.62, 0.056), (0.9, 0.038), (1, 0.036))
    knee = ('knee_r', lambda p: step(-0.46 + 0.09, -0.46 - 0.09, p[..., 2]))
    for i in range(4):
        r = (0.040, 0.033, 0.036, 0.026)[i]
        line = braid(leg, calf, i, 4, 0.95, 0.13 * i, out=0.62, wobble=0.18, seed=10 + i)
        stem(f, 'thigh_r', line, r, bark(0.82 + 0.1 * (i % 3), 0.35, 70 + i), r1=r * 0.66, seed=70 + i, mirror='thigh_l', second=knee, fine=0.75, share=0.75)

    # Hands and feet: the same roots go on and part.
    for i, (x, y, long) in enumerate(((-0.030, -0.006, 0.225), (-0.010, 0.010, 0.262), (0.012, 0.008, 0.245), (0.030, -0.008, 0.205), (-0.034, -0.030, 0.155))):
        w = x * (2.5 if i < 4 else 2.4)
        pts = [(x * 0.35, y * 0.5, 0.045), (x * 0.8, y, -0.020), (w, y + 0.012, -0.36 * long), (w * 1.35, y - 0.006, -0.68 * long), (w * 1.30, y - 0.050, -long)]
        stem(f, 'hand_r', pts, 0.0165, bark(0.80, 0.15, 80 + i, tip=0.6), r1=0.0022, wob=0.16, seed=80 + i, mirror='hand_l', fine=0.62, share=0.75, tips=(0.03, 0.02))
    for i in range(7):
        a = 2 * PI * (i + 0.3) / 7
        c, s = math.cos(a), math.sin(a)
        long = 0.115 + 0.095 * max(0, c) + 0.02 * (i % 2)
        pts = [(s * 0.018, -c * 0.018, 0.060), (s * 0.032, -c * 0.034, -0.010), (s * long * 0.62, -c * long * 0.62, -0.060), (s * long, -c * long, -0.078), (s * long * 1.45, -c * long * 1.45, -0.086)]
        stem(f, 'foot_r', pts, 0.0215, bark(0.72, 0.55, 90 + i), r1=0.004, wob=0.14, seed=90 + i, mirror='foot_l', small=i in (3, 5), fine=0.6, share=0.6)

    # A head that is no head: a hood of roots around a hollow, and their ends stand up like a crown.
    void = lambda d: (d.lay('wood', colour=(0.020, 0.016, 0.012)), d.lay('void', 0.75), d.lay('light', step(0.0125, 0.0065, np.hypot(np.abs(d.at[..., 0]) - 0.027, (d.at[..., 2] - 0.128) * 1.25)) * step(-0.03, -0.05, d.at[..., 1]), colour=PALE, power=1.5))
    f.add('head', cast(lambda p: ball(p, (0, -0.004, 0.122), (0.060, 0.066, 0.092)), (0, -0.004, 0.122), far=0.14, fine=(60, 50)), void, closed=True, share=1.2, fine=0.8)
    crown = []
    for i in range(11):
        rng = np.random.default_rng(300 + i)
        a = 0.62 + (2 * PI - 1.24) * i / 10
        c, s = math.cos(a), math.sin(a)
        high = 0.30 + 0.14 * max(0, -c) + rng.uniform(0, 0.08)
        out = 0.085 + 0.045 * rng.random()
        pts = [(s * 0.030, -c * 0.030, -0.055), (s * 0.052, -c * 0.052 + 0.004, 0.015), (s * 0.082, -c * 0.086, 0.110), (s * 0.066, -c * 0.074 - 0.006, 0.195), (s * (out + 0.01), -c * out + 0.020, 0.26), (s * (out + 0.10) + rng.uniform(-0.03, 0.03), -c * (out + 0.05) + 0.065, high)]
        crown.append(pts)
        stem(f, 'head', pts, 0.0185 if i % 2 else 0.0225, bark(0.95, 0.25, 110 + i, tip=0.72), r1=0.0022, seed=110 + i, fine=0.62, share=0.85)
    # Two of them grow across the hollow.
    stem(f, 'head', [(-0.070, -0.050, 0.180), (-0.030, -0.082, 0.165), (0.025, -0.080, 0.150), (0.072, -0.040, 0.172)], 0.0125, bark(1.0, 0.1, 131), r1=0.009, seed=131, fine=0.5)
    stem(f, 'head', [(-0.066, -0.040, 0.050), (-0.020, -0.080, 0.070), (0.030, -0.082, 0.085), (0.074, -0.034, 0.070)], 0.0130, bark(0.9, 0.1, 132), r1=0.009, seed=132, fine=0.5)

    # Briar: it hangs over from the back and the shoulders.
    canes = [
        [(-0.05, 0.07, 0.31), (-0.14, 0.17, 0.50), (-0.30, 0.22, 0.56), (-0.47, 0.17, 0.42), (-0.55, 0.12, 0.22)],
        [(0.04, 0.08, 0.31), (0.12, 0.20, 0.54), (0.27, 0.27, 0.63), (0.45, 0.22, 0.50), (0.55, 0.13, 0.28)],
        [(0.00, 0.09, 0.25), (0.02, 0.26, 0.47), (-0.04, 0.42, 0.48), (-0.10, 0.52, 0.28), (-0.10, 0.52, 0.05)],
        [(-0.08, 0.05, 0.34), (-0.22, 0.08, 0.52), (-0.36, 0.00, 0.55), (-0.45, -0.10, 0.42)],
        [(0.09, 0.05, 0.34), (0.20, 0.05, 0.50), (0.32, -0.06, 0.52), (0.38, -0.15, 0.40)],
        [(0.05, 0.09, 0.20), (0.14, 0.24, 0.30), (0.24, 0.36, 0.24), (0.27, 0.42, 0.04)],
        [(-0.06, 0.09, 0.18), (-0.18, 0.22, 0.26), (-0.28, 0.32, 0.16), (-0.30, 0.36, -0.04)],
    ]
    for i, k in enumerate(canes):
        stem(f, 'chest', k, 0.0170, bark(1.0, 0.15, 140 + i, tip=0.75, green=i % 2 == 0), r1=0.0030, wob=0.05, seed=140 + i, fine=0.72, share=0.7)
    arc = lambda pts: curve(pts)
    chest = []
    for i, k in enumerate(canes):
        chest += spikes(k, 0.015, 7 if i < 3 else 5, 0.95, 150 + i)
    f.add('chest', THORN, horny, closed=True, copies=chest, share=0.7, fine=0.28)
    # The shoulders carry the longest thorns.
    big = [at(-0.150, 0.030, 0.375, spun(12, -18, 0), 2.3), at(-0.205, 0.000, 0.345, spun(-6, -42, 0), 2.9), at(-0.235, 0.045, 0.300, spun(24, -66, 0), 2.2), at(-0.095, 0.070, 0.390, spun(34, -8, 0), 1.9)]
    f.add('chest', THORN, horny, closed=True, copies=big + [np.diag([-1.0, 1, 1, 1]) @ m @ np.diag([-1.0, 1, 1, 1]) for m in big], share=0.9, fine=0.42)
    f.add('head', THORN, horny, closed=True, copies=sum((spikes(k, 0.017, 3, 0.8, 170 + i, a=0.45, b=0.98) for i, k in enumerate(crown)), []), small=True, share=0.6, fine=0.28)
    ups, lows = [], []
    for i in range(4):
        line = curve(braid(arm, fat, i, 4, 1.15, 0.1 * i, out=0.66, wobble=0.22, seed=i))
        ups += spikes(line, 0.024, 3, 0.95, 180 + i, a=0.08, b=0.46, away=(0, 0, -0.2))
        lows += [at(0, 0, UA) @ m for m in spikes(line, 0.020, 3, 1.0, 190 + i, a=0.54, b=0.92, away=(0, 0, -UA - 0.17), lean=-0.5)]
    f.add('arm_r', THORN, horny, closed=True, mirror='arm_l', copies=ups, small=True, share=0.6, fine=0.28)
    f.add('fore_r', THORN, horny, closed=True, mirror='fore_l', copies=lows, small=True, share=0.6, fine=0.28)
    # Along the outside of the forearm, like the teeth of a saw.
    f.add('fore_r', THORN, horny, closed=True, mirror='fore_l', copies=[at(-0.008, 0.026, z, spun(-58 + 200 * z * 0.2, 0, 0), k) for z, k in ((0.010, 1.9), (-0.070, 2.1), (-0.150, 1.8), (-0.225, 1.4))], share=0.8, fine=0.38)
    legs = []
    for i in range(4):
        legs += spikes(curve(braid(leg, calf, i, 4, 0.95, 0.13 * i, out=0.62, wobble=0.18, seed=10 + i)), 0.030, 3, 0.95, 200 + i, a=0.10, b=0.47, away=(0, 0, -0.2))
    f.add('thigh_r', THORN, horny, closed=True, mirror='thigh_l', copies=legs, small=True, share=0.6, fine=0.28)

    # A skirt of what hangs down.
    for i in range(12):
        rng = np.random.default_rng(400 + i)
        a = 2 * PI * (i + 0.5) / 12 + rng.uniform(-0.12, 0.12)
        c, s = math.cos(a), math.sin(a)
        long = rng.uniform(0.26, 0.50) + 0.10 * max(0, -c)
        pts = [(s * 0.080, -c * 0.066, 0.0), (s * 0.128, -c * 0.112, -0.10), (s * 0.150 + rng.uniform(-0.02, 0.02), -c * 0.140, -0.10 - long * 0.45), (s * 0.168 + rng.uniform(-0.05, 0.05), -c * 0.158, -0.10 - long)]
        stem(f, 'robe', pts, 0.0180, bark(0.75, 0.3, 210 + i, tip=0.8), r1=0.0025, wob=0.16, seed=210 + i, small=i % 3 == 1, fine=0.55, share=0.55)

    # A few pale flowers, and what is left of the leaves.
    where = on_line(canes[0], (0.42, 0.66), 1, 1.1, (-0.4, 0.2, 1), 0.018) + on_line(canes[1], (0.38, 0.60, 0.86), 2, 1.15, (0.4, 0.2, 1), 0.018) + on_line(canes[2], (0.36, 0.62), 3, 1.05, (0, 0.6, 1), 0.018) + on_line(canes[3], (0.80,), 4, 0.9, (-0.4, -0.4, 1), 0.016) + on_line(canes[5], (0.60,), 5, 0.95, (0.4, 0.7, 0.6), 0.016) + [at(-0.120, -0.105, 0.300, spun(52, -24, 0), 1.1)]
    f.add('chest', flower, petals, closed=True, copies=where, face=(0, 0, 1), share=1.7, fine=0.55)
    f.add('head', flower, petals, closed=True, copies=[at(0.088, -0.030, 0.215, spun(20, 42, 0), 1.0), at(0.060, -0.068, 0.236, spun(48, 14, 0), 0.72)], face=(0, 0, 1), share=1.7, fine=0.55, small=True)
    leaves = []
    for i, k in enumerate(canes):
        leaves += on_line(k, np.linspace(0.16, 0.97, 9), 20 + i, 1.45, (0.3 * (-1) ** i, 0.2, 0.8))
    f.add('chest', leaf, green, copies=leaves, face=(0, 1, 0), rows=3, small=True, share=0.9, fine=0.25)
    return f


if __name__ == '__main__':
    write({'thorn': thorn}, sys.argv[1:])
