"""What grew over the dead of a forest: old roots wound into a giant, moss over its back, antlers, and a hollow in its breast with a light in it.

python scripts/vatra/giants/grove.py OUT_DIR grove [--form]
"""
import math
import sys

import numpy as np

from clay import PI, P, Giant, at, ball, braid, cast, curve, join, lerp, less, limb, placed, soft, spun, step, swept, unit, write

BUILT = dict(hip=0.15, hipz=0.94, thigh=0.46, shin=0.45, waist=0.20, neck=0.40, sh=0.35, shz=0.30, ua=0.37, fa=0.44)
UA, FA = BUILT['ua'], BUILT['fa']
OAK = (0.084, 0.069, 0.054)
SPORE = (0.62, 1.0, 0.22)
HEART = np.array([0.010, -0.205, 0.120])


def green(d, g, dark=1.0):
    """Moss where g is 1: cushions, and dead brown in it."""
    d.h += g * (0.0040 + 0.0045 * P.noise(d.at, 0.028, 811, 3))
    d.lay('moss', g * 0.95, colour=np.asarray((0.046, 0.060, 0.018)) * dark)
    d.lay('moss', g * step(0.05, 0.6, P.noise(d.at, 0.055, 813, 3)) * 0.75, colour=np.asarray((0.098, 0.106, 0.026)) * dark)
    d.lay('moss', g * step(0.2, 0.7, P.noise(d.at, 0.11, 815, 2)) * 0.6, colour=np.asarray((0.074, 0.050, 0.022)) * dark)


def oak(k=1.0, moss=0.42, seed=0, tip=0.0, near=None, big=1.0, pale=0.8, more=None, stem=True):
    """Bark in long plates, lichen on it, moss on what looks up. stem: the plates run along the sheet, else along z."""
    c = np.asarray(OAK) * k

    def dress(d):
        q = d.at + seed * 0.37
        if stem:
            a, r = 2 * PI * d.u, d.wide / (2 * PI)
            w = np.stack([np.cos(a) * r, np.sin(a) * r, d.t * 0.30], -1) + seed * 0.37
        else:
            w = q * (1, 1, 0.32)
        w = w + 0.010 * np.stack([P.noise(q, 0.05, 801 + i, 2) for i in range(3)], -1)
        e = P.cells(w, 0.040 * big, 30 + seed % 4)
        top = step(0.0010 * big, 0.0085 * big, e)
        d.lay('wood', colour=c, rings=0.8)
        d.h += top * 0.0085 * big + P.noise(q * (1, 1, 0.5), 0.017, 805, 3) * 0.0026
        d.lay('wood', step(0.4, 1.0, top) * (0.55 + 0.4 * P.noise(q, 0.06, 807, 2)), colour=c * 1.34 + 0.006, rings=0.5)
        d.lay('void', step(0.35, 0.0, top) * 0.58)
        l = step(0.22, 0.42, P.noise(q, 0.050, 809, 3)) * step(-0.05, 0.3, P.noise(q, 0.24, 817, 2)) * pale * top
        d.h += l * 0.0010
        d.lay('stone', l * 0.75, colour=(0.215, 0.232, 0.165), old=0.2)
        if tip:
            d.lay('wood', step(tip, 1.0, d.v) * 0.8, colour=(0.135, 0.105, 0.072))
        g = step(0.30, 0.75, d.n[..., 2] + 0.6 * P.noise(q, 0.09, 819, 3) + moss - 0.45) * step(-0.25, 0.10, P.noise(q, 0.026, 821, 3) + 0.4 * (moss - 0.35))
        green(d, g)
        if near is not None:
            v = np.asarray(near[0]) - d.at
            far = np.sqrt((v * v).sum(-1))
            face = np.clip((v * d.n).sum(-1) / np.maximum(far, 1e-3), 0, 1)
            d.lay('light', step(near[1], near[1] * 0.15, far) * face * 0.55, colour=SPORE, power=0.34)
        if more:
            more(d)
    return dress


def pelt(d, deep=0.09, sides='B', dark=1.0):
    """Moss so thick that it hangs over its own edge."""
    d.lay('moss', colour=(0.040, 0.052, 0.016))
    green(d, np.ones_like(d.u), dark)
    d.h += P.noise(d.at, 0.045, 823, 3) * 0.010
    d.lay('leather', step(0.35, 0.55, P.noise(d.at, 0.030, 825, 2)) * 0.6, colour=(0.120, 0.066, 0.026))
    if sides:
        P.torn(d, deep, 0.055, sides=sides, sharp=1.2)


def threads(dark=1.0, thin=0.0, hem=0.14):
    """Long moss: many threads side by side that end one after another."""
    def dress(d):
        s = d.s + d.luck * 0.7
        d.lay('moss', colour=np.asarray((0.058, 0.068, 0.030)) * dark)
        q = np.stack([s, d.t * 0.10, s * 0 + d.luck], -1)
        a = P.noise(q, 0.0135, 831, 2)
        b = P.noise(np.stack([s, d.t * 0.22, s * 0 + 3 + d.luck], -1), 0.040, 833, 2)
        d.h += a * 0.0045
        d.lay('moss', step(0.0, 0.5, a) * 0.8, colour=np.asarray((0.118, 0.124, 0.050)) * dark)
        d.lay('void', step(-0.10, -0.45, a) * 0.6)
        x = np.abs(d.u - 0.5) * 2
        # It is thin where it begins, and at its sides.
        ragged = 0.9 * step(0.085, 0.0, d.t + 0.05 * b)
        keep = 0.55 * b + 0.50 * a + 0.60 - thin - 0.62 * d.v ** 1.7 - 0.75 * step(0.40, 1.0, x + 0.25 * b) - (ragged if thin >= 0 else 0)
        d.alpha = np.minimum(d.alpha, step(-0.04, 0.05, keep) * step(0.0, 0.01, d.long - d.t)).astype(np.float32)
    return dress


def root(f, joint, line, r, dress=None, r1=None, wob=0.10, seed=0, second=None, mirror=None, small=False, fine=0.7, share=0.72, flat=1.0, tips=(0.02, 0.03), chain=None, up=(0.13, 1.0, 0.09)):
    rng = np.random.default_rng(6500 + seed)
    a, b = rng.uniform(0, 6.28, 2)
    r1 = r * 0.12 if r1 is None else r1
    rad = lambda t: lerp(r, r1, t ** 1.12) * (1 + wob * np.sin(t * 13 + a) + wob * 0.7 * np.sin(t * 27 + b))
    return f.add(joint, swept(line, rad, flat=flat, up=up, tips=tips), dress or oak(seed=seed), closed=True, fine=fine, share=share, small=small, second=second, mirror=mirror, chain=chain)


def hang(f, joint, top, long, wide, face=(0, -1, 0), seed=0, mirror=None, small=True, lean=(0, 0), dark=1.0, chain=None, share=0.55):
    """A strip of long moss."""
    x, y, z = top
    pts = [(x, y, z), (x + lean[0] * 0.4, y + lean[1] * 0.4, z - long * 0.35), (x + lean[0], y + lean[1], z - long)]
    return f.add(joint, P.ribbon(pts, wide, face, lambda u, v: 0.012 * np.sin(u * 7 + seed) * np.asarray(v, float)), threads(dark), face=face, fine=0.45, share=share, small=small, mirror=mirror, chain=chain, rows=2)


def shelf(f, joint, m, r, small=False, share=0.8, seed=0):
    """A bracket of fungus: a half round that looks towards +y."""
    def g(u, v):
        a = lerp(-1.75, 1.75, u)
        v = np.asarray(v, float)
        k = 0.56
        q = np.where(v < k, v / k, 1 - (v - k) / (1 - k))
        rr = r * (1 + 0.05 * np.sin(4 * a + seed) + 0.03 * np.sin(9 * a + 2 * seed))
        z = np.where(v < k, r * (0.30 * (1 - q ** 1.8) + 0.03 * np.sin(q * 12)), -r * 0.42 * (1 - q) ** 0.8 - r * 0.02)
        return np.stack([np.sin(a) * rr * q, np.cos(a) * rr * q, z], -1)

    def dress(d):
        k = 0.56
        q = np.where(d.v < k, d.v / k, 1 - (d.v - k) / (1 - k))
        up = d.v < k + 0.02
        w = q + 0.02 * P.noise(d.at, 0.03, 841 + seed, 2)
        d.lay('leather', colour=(0.175, 0.098, 0.046), tile=0.4)
        band = np.abs(np.mod(w * 5.2, 1) - 0.5) * 2
        d.lay('bone', np.where(up, step(0.45, 0.9, band) * 0.65, 0.95), colour=(0.36, 0.27, 0.165), old=0.4)
        d.lay('leather', np.where(up, step(0.35, 0.0, w) * 0.8, 0), colour=(0.060, 0.034, 0.020), tile=0.4)
        d.lay('bone', step(0.86, 0.94, w), colour=(0.56, 0.47, 0.32), old=0.2)
        d.h += band * 0.0022 * up + P.noise(d.at, 0.012, 843, 2) * 0.0010
        # Pores on its lower side, and there it glows a little.
        d.h -= np.where(up, 0, step(0.25, 0.6, P.noise(d.at, 0.007, 845, 1)) * 0.0014)
        d.lay('light', np.where(up, 0, 0.45 * step(0.75, 0.2, q) * step(-0.1, 0.4, P.noise(d.at, 0.03, 849, 2))), colour=SPORE, power=0.16)
        green(d, np.where(up, step(0.35, 0.10, w + 0.25 * P.noise(d.at, 0.05, 847, 2)), 0))
    return f.add(joint, placed(g, m), dress, face=None, share=share, fine=0.75, small=small)


def spores(f, joint, spots, small=False):
    f.add(joint, P.dome((0.0100, 0.0100, 0.0125), (0, PI * 0.95)), lambda d: d.lay('light', colour=SPORE, power=1.0, veins=0.2), closed=True, copies=spots, share=0.5, fine=0.35, small=small)


def grove():
    f = Giant('grove', 1536, (14500, 3600), BUILT, seed=241, pose=dict(hand_r=(-0.95, -0.10, 0.80), hand_l=(0.95, -0.10, 0.80), foot_r=(-0.27, 0, 0), foot_l=(0.27, 0, 0)), far=0.40)
    f.tone = (0.85, 1.25, 0.06, 0.5)
    f.quality, f.small = (72, 54, 60), 384
    up = ('waist', lambda p: step(0.00, 0.20, p[..., 2]))

    # ---- the trunk: roots that go together to one stem, and open around a hollow
    ropes = []
    for i in range(11):
        rng = np.random.default_rng(700 + i)
        a0 = 2 * PI * (i + 0.5) / 11
        t = np.linspace(0, 1, 9)
        z = lerp(-0.07, 0.50, t)
        a = a0 + 0.55 * (t - 0.4) * (1 if i % 3 else -1.3) + 0.12 * np.sin(6 * t + i)
        w = np.mod(a + PI, 2 * PI) - PI
        gap = np.exp(-((z - HEART[2]) / 0.13) ** 2) * np.exp(-(w / 0.60) ** 2)
        w = w + np.where(w >= 0, 1, -1) * gap * 0.38
        rx = np.interp(z, [-0.07, 0.05, 0.20, 0.34, 0.44, 0.52], [0.165, 0.215, 0.292, 0.300, 0.225, 0.110])
        ry = np.interp(z, [-0.07, 0.05, 0.20, 0.34, 0.44, 0.52], [0.130, 0.170, 0.215, 0.220, 0.165, 0.085])
        ropes.append((np.stack([np.sin(w) * rx, -np.cos(w) * ry + 0.045 * np.sin(PI * np.clip(t, 0, 1)), z], -1), (0.050, 0.042, 0.058)[i % 3]))

    def trunk(p):
        t = join(ball(p, (0, 0.045, 0.200), (0.262, 0.200, 0.255)), ball(p, (0, 0.105, 0.310), (0.262, 0.185, 0.165)), 0.07)
        t = join(t, limb(p, (0, 0.015, -0.13), (0, 0.02, 0.10), 0.130, 0.170), 0.06)
        for pts, r in ropes:
            for j in range(0, 8):
                t = join(t, limb(p, pts[j], pts[j + 1], r, r), 0.014)
        t = less(t, ball(p, HEART + (0, -0.035, 0), (0.088, 0.135, 0.135)) + 0.014 * P.noise(p, 0.05, 5, 2), 0.022)
        return t

    def hollow(d):
        q = (d.at - HEART - (0, -0.035, 0)) / (0.088, 0.135, 0.135)
        r = np.sqrt((q * q).sum(-1)) + 0.12 * P.noise(d.at, 0.03, 851, 3)
        k = step(1.20, 1.02, r)
        d.lay('wood', k, colour=(0.050, 0.038, 0.020))
        # Rotten wood shines from inside, brightest where it is deepest.
        deep = step(-0.19, -0.075, d.at[..., 1])
        d.lay('light', k * deep * 0.95, colour=SPORE, power=0.62, veins=0.55)
        d.lay('light', k * step(0.18, 0.5, P.noise(d.at, 0.022, 853, 2)) * deep, colour=(0.86, 1.0, 0.55), power=0.95)
        d.lay('void', k * step(-0.05, -0.4, P.noise(d.at, 0.035, 855, 2)) * 0.7)
    f.add('chest', cast(trunk, (0, 0.040, 0.205), far=0.62, fine=(300, 240)), oak(1.0, 0.45, 1, near=(HEART + (0, -0.03, 0), 0.24), big=1.25, more=hollow, stem=False), closed=True, share=0.95, fine=1.5)
    # Roots that still hang across the opening.
    for i, k in enumerate(([(-0.115, -0.235, 0.265), (-0.040, -0.262, 0.190), (0.020, -0.262, 0.085), (0.105, -0.225, -0.015)], [(0.120, -0.225, 0.235), (0.082, -0.256, 0.150), (0.090, -0.250, 0.060), (0.040, -0.215, -0.040)], [(-0.105, -0.215, 0.140), (-0.075, -0.246, 0.070), (-0.085, -0.230, -0.010), (-0.060, -0.190, -0.080)])):
        root(f, 'chest', k, (0.0190, 0.0150, 0.0165)[i], oak(0.95, 0.25, 10 + i, near=(HEART, 0.22)), r1=0.011, seed=10 + i, fine=0.6)
    rng = np.random.default_rng(11)
    spots = [at(HEART[0] + rng.uniform(-0.062, 0.062), rng.uniform(-0.225, -0.130), HEART[2] + rng.uniform(-0.095, 0.095), spun(90, 0, 0), rng.uniform(0.7, 1.7)) for _ in range(13)]
    spores(f, 'chest', spots, small=True)
    # From the hips up into it.
    for i in range(9):
        a = 2 * PI * (i + 0.5) / 9
        t = np.linspace(0, 1, 8)
        b = a + 1.1 * t * (1 if i % 2 else -1)
        r = np.interp(t, [0, 0.35, 0.7, 1], [0.165, 0.120, 0.135, 0.190])
        line = np.stack([np.sin(b) * r, -np.cos(b) * r * 0.80 + 0.012, lerp(-0.05, 0.36, t)], -1)
        root(f, 'hips', line, (0.052, 0.042)[i % 2], oak(0.88 + 0.1 * (i % 3), 0.35, 20 + i), r1=0.034, seed=20 + i, second=up, fine=0.75, share=0.75)

    # Moss over the back and the shoulders, like a pelt.
    tilt = spun(-34, 0, 0)

    def cover(p):
        return trunk(p) - 0.020 - 0.012 * P.noise(p, 0.07, 861, 2)
    f.add('chest', P.cast(cover, (0, 0.060, 0.215), polar=(0.001, 1.62), far=0.62, fine=(220, 120), turn=tilt), lambda d: pelt(d, 0.13), closed=True, share=0.85, fine=0.9)
    # Shelves of fungus up its back.
    for i, (x, y, z, r, t) in enumerate(((-0.150, 0.265, 0.345, 0.150, 24), (0.050, 0.305, 0.265, 0.165, -8), (0.195, 0.245, 0.375, 0.120, -34), (-0.070, 0.315, 0.140, 0.135, 10), (0.150, 0.290, 0.120, 0.110, -26), (-0.225, 0.225, 0.195, 0.110, 42), (0.065, 0.250, 0.440, 0.100, -10))):
        shelf(f, 'chest', at(x, y, z, spun(12, 0, t)), r, small=i > 4, seed=i)

    # ---- the head: a mask of wood with the muzzle of a stag. It is made at the neck, then set forward and a little larger.
    first, ahead = len(f.sheets), np.array([0.0, -0.060, 0.015])
    grown = 1.20
    def mask(p):
        t = ball(p, (0, 0.015, 0.120), (0.092, 0.105, 0.094))
        t = join(t, limb(p, (0, -0.050, 0.108), (0, -0.205, 0.018), 0.064, 0.041), 0.035)
        for s in (-1, 1):
            t = join(t, limb(p, (s * 0.016, -0.150, 0.092), (s * 0.098, -0.072, 0.158), 0.016, 0.024), 0.016)
            t = join(t, limb(p, (s * 0.070, -0.055, 0.060), (s * 0.034, -0.185, 0.022), 0.028, 0.017), 0.016)
            t = less(t, ball(p, (s * 0.062, -0.120, 0.104), (0.027, 0.038, 0.021)), 0.008)
            t = less(t, ball(p, (s * 0.016, -0.246, 0.026), (0.0075, 0.014, 0.0110)), 0.004)
        t = less(t, box_(p, (0, -0.190, -0.008), (0.050, 0.080, 0.0045)), 0.006)
        return t

    def box_(p, m, h):
        return P.box(p, m, h, spun(-28, 0, 0), 0.003)

    def looks(d):
        x, y, z = (((d.at - ahead) / grown)[..., i] for i in range(3))
        e = np.sqrt(((np.abs(x) - 0.060) / 0.019) ** 2 + ((z - 0.104) / 0.0145) ** 2)
        k = step(-0.060, -0.072, y)
        d.lay('void', step(1.75, 1.15, e) * k * 0.92)
        d.lay('light', step(1.05, 0.65, e) * k, colour=SPORE, power=1.25)
        d.lay('light', step(0.60, 0.25, e) * k, colour=(0.92, 1.0, 0.70), power=1.8)
        d.h -= np.exp(-((x + 0.004 * np.sin(z * 60)) / 0.0022) ** 2) * 0.0030 * step(-0.10, -0.13, y)
    f.add('head', cast(mask, (0, -0.045, 0.098), far=0.34, fine=(260, 220)), oak(1.45, 0.20, 2, big=0.60, pale=0.6, more=looks, stem=False), closed=True, share=1.45, fine=1.5)
    # A beard of roots, and a neck.
    for i in range(9):
        x = (i - 4) / 4
        long = 0.150 + 0.085 * (1 - x * x) + 0.03 * (i % 2)
        y = -0.205 + 0.125 * abs(x) ** 1.3
        root(f, 'head', [(x * 0.040, y + 0.030, 0.020), (x * 0.056, y - 0.010, -0.030), (x * 0.066, y - 0.018 + 0.02 * (i % 2), -0.030 - long * 0.55), (x * 0.050 + 0.01 * (-1) ** i, y + 0.014, -0.030 - long)], 0.0170, oak(1.0, 0.35, 30 + i, tip=0.5), r1=0.0025, seed=30 + i, fine=0.5, small=i % 2 == 1, share=0.6)
    for i in range(6):
        a = 2 * PI * i / 6
        root(f, 'head', [(math.sin(a) * 0.088, 0.045 - math.cos(a) * 0.080, -0.110), (math.sin(a + 0.4) * 0.066, 0.030 - math.cos(a + 0.4) * 0.064, -0.010), (math.sin(a + 0.8) * 0.058, 0.025 - math.cos(a + 0.8) * 0.060, 0.080)], 0.036, oak(0.85, 0.3, 40 + i), r1=0.026, seed=40 + i, fine=0.55, share=0.6)
    f.add('head', P.cast(lambda p: mask(p) - 0.016 - 0.010 * P.noise(p, 0.05, 863, 2), (0, 0.010, 0.120), polar=(0.001, 1.25), far=0.30, fine=(140, 80), turn=spun(-38, 0, 0)), lambda d: pelt(d, 0.045), closed=True, share=0.9, fine=0.7)

    # Antlers: out to the sides first, then up. Each of them is its own.
    ends = []

    def grow(at_, way, r, n, side, rng, deep=0):
        pts, rs = [at_], [r]
        for i in range(6):
            way = unit(way + rng.normal(0, 0.10, 3) + np.array([-side * 0.03 * i, 0, 0.085 + 0.075 * i]))
            at_ = at_ + way * n / 6
            pts.append(at_)
            rs.append(max(0.009, r * (1 - (i + 1) / 6.9)))
            if deep < 2 and i in ((1, 2, 3, 4) if deep == 0 else (2,)):
                off = unit(way * 0.55 + np.array([side * rng.uniform(-0.25, 0.45), (-1) ** i * rng.uniform(0.30, 0.75), rng.uniform(0.55, 1.1)]))
                grow(at_, off, rs[-1] * 0.80, n * (0.62 - 0.045 * i if deep == 0 else 0.50), side, rng, deep + 1)
            if deep == 0 and i in (1, 2, 3, 4) or deep == 1 and i == 3:
                ends.append((at_ - (0, 0, rs[-1] * 0.7), rng.uniform(0.13, 0.32) * (1 if deep == 0 else 0.7), side))
        b = len(f.sheets)
        root(f, 'head', pts, rs[0], oak(1.30 - 0.1 * deep, 0.55 - 0.1 * deep, 200 + b, tip=0.60, big=0.75), r1=0.0040, wob=0.07, seed=200 + b, fine=(0.95, 0.65, 0.5)[deep], small=deep > 1, share=(0.95, 0.75, 0.6)[deep])
    for s in (-1, 1):
        rng = np.random.default_rng(31 if s < 0 else 47)
        grow(np.array([s * 0.055, 0.020, 0.170]), unit(np.array([s * 0.98, 0.06, 0.05])), 0.046, 0.76, s, rng)
        grow(np.array([s * 0.045, 0.055, 0.180]), unit(np.array([s * 0.55, 0.62, 0.62])), 0.029, 0.36, s, rng, 1)
    for i, (p, long, s) in enumerate(ends):
        hang(f, 'head', p, long, 0.085, (0.15 * s, -1, 0), 60 + i, small=i % 3 == 1, lean=(0.012 * s, 0.01))

    for q in f.sheets[first:]:
        round_ = getattr(q.f, 'round', False)
        q.f = placed(q.f, at(*ahead, None, grown))
        q.f.round = round_

    # ---- hips and what hangs from them
    f.add('hips', cast(lambda p: join(ball(p, (0, 0.010, 0.000), (0.185, 0.150, 0.110)), ball(p, (0, 0.01, 0.09), (0.130, 0.110, 0.09)), 0.05), (0, 0.010, 0.0), far=0.32, fine=(120, 90)), oak(0.75, 0.3, 3, stem=False), closed=True, share=0.6, fine=0.7)
    for i in range(10):
        a = 2 * PI * (i + 0.4) / 10
        b = a + (0.75 if i % 2 else -0.6)
        root(f, 'hips', [(math.sin(a) * 0.150, -math.cos(a) * 0.125 + 0.01, 0.110), (math.sin(lerp(a, b, 0.5)) * 0.205, -math.cos(lerp(a, b, 0.5)) * 0.168 + 0.01, 0.010), (math.sin(b) * 0.175, -math.cos(b) * 0.145 + 0.01, -0.130)], 0.046, oak(0.95, 0.5, 50 + i), r1=0.024, seed=50 + i, fine=0.65, share=0.65)
    for i in range(15):
        rng = np.random.default_rng(420 + i)
        a = 2 * PI * (i + 0.5) / 15 + rng.uniform(-0.1, 0.1)
        c, s = math.cos(a), math.sin(a)
        long = rng.uniform(0.30, 0.56) + 0.14 * max(0, -c)
        pts = [(s * 0.150, -c * 0.130, 0.0), (s * 0.212, -c * 0.185, -0.13), (s * 0.235 + rng.uniform(-0.02, 0.02), -c * 0.215, -0.12 - long * 0.5), (s * 0.245 + rng.uniform(-0.05, 0.05), -c * 0.230, -0.12 - long)]
        root(f, 'robe', pts, 0.0270, oak(0.80, 0.4, 70 + i, tip=0.7), r1=0.0035, wob=0.15, seed=70 + i, small=i % 3 == 1, fine=0.55, share=0.5)
    for i in range(11):
        rng = np.random.default_rng(440 + i)
        a = 2 * PI * i / 11 + 0.15
        c, s = math.cos(a), math.sin(a)
        hang(f, 'robe', (s * 0.225, -c * 0.198, rng.uniform(-0.03, 0.06)), rng.uniform(0.40, 0.70), rng.uniform(0.13, 0.19), (s, -c, 0.05), 80 + i, small=i % 2 == 1, lean=(s * 0.035, -c * 0.035), dark=0.85, share=0.6)

    # ---- what hangs down its back. It swings in four pieces.
    top, names = 0.0, ('cloak', 'cloak1', 'cloak2', 'cloak3')
    way = (lambda p: np.maximum(0, (top - p[..., 2]) / 0.3 - 0.5), names)
    A = soft((0, 0.235), (0.10, 0.310), (0.30, 0.345), (0.60, 0.345), (1.2, 0.390))
    B = soft((0, 0.225), (0.10, 0.285), (0.30, 0.300), (0.60, 0.290), (1.2, 0.340))

    def fall(off, long, half=1.42):
        def g(u, v):
            th = lerp(PI - half, PI + half, u)
            s = np.asarray(v, float) * long
            k = np.clip((s - 0.05) / 0.4, 0, 1)
            o = off + 0.022 * k * (np.sin(9 * th + 1.2 + v) + 0.5 * np.sin(17 * th + 2.0 * v))
            return np.stack([(A(s) + o) * np.sin(th), -(B(s) + o) * np.cos(th) + 0.012, top - s], -1)
        return g
    f.add('cloak', fall(0.0, 1.06), threads(0.72, -0.12), face=(0, 1, 0.1), chain=way, share=0.85, fine=1.0, name='cloak')
    for i in range(11):
        rng = np.random.default_rng(460 + i)
        a = PI + (i - 5) / 5 * 1.22 + rng.uniform(-0.06, 0.06)
        long = rng.uniform(0.62, 1.12)
        z = np.linspace(-0.02, -long, 6)
        o = 0.028 + 0.014 * np.sin(np.arange(6) * 1.7 + i)
        w = a + 0.10 * np.sin(np.arange(6) * 1.1 + i * 2) * np.linspace(0, 1, 6)
        pts = np.stack([(A(-z) + o) * np.sin(w), -(B(-z) + o) * np.cos(w) + 0.012, z], -1)
        root(f, 'cloak', pts, 0.0300, oak(0.90, 0.35, 90 + i, tip=0.7), r1=0.0040, wob=0.14, seed=90 + i, chain=way, fine=0.62, small=i % 3 == 1, share=0.55)

    # ---- arms: slim above, heavy below
    arm = [(0, 0, 0.050), (0.006, 0.006, -0.12), (0, 0, -UA), (0, 0.004, -UA - 0.20), (0, 0, -UA - FA)]
    fat = soft((0, 0.092), (0.18, 0.092), (0.38, 0.076), (0.48, 0.084), (0.68, 0.128), (0.86, 0.118), (1, 0.080))
    bend = ('sleeve_r', lambda p: step(-UA + 0.10, -UA - 0.10, p[..., 2]))
    core = lambda k: (lambda t: fat(t) * k)
    f.add('arm_r', swept(arm, core(0.66), up=(0.13, 1, 0.09), tips=(0.04, 0.04)), oak(0.50, 0.0, 4, pale=0), closed=True, mirror='arm_l', second=bend, share=0.5, fine=0.7)
    for i in range(6):
        r = (0.062, 0.048, 0.056, 0.044, 0.060, 0.046)[i]
        line = braid(arm, fat, i, 6, 0.85, 0.05 * i, out=0.68, wobble=0.12, seed=40 + i)
        root(f, 'arm_r', line, r * 0.80, oak(0.88 + 0.12 * (i % 3), 0.42, 100 + i), r1=r * 0.70, seed=100 + i, mirror='arm_l', second=bend, fine=0.85, share=0.8)
    # Broken branches along the forearm.
    for i, (a, z, l) in enumerate(((2.6, -0.050, 0.17), (3.4, -0.130, 0.22), (2.2, -0.200, 0.18), (3.9, -0.060, 0.12), (3.0, -0.270, 0.15))):
        d = np.array([-math.sin(a), -math.cos(a), 0])
        root(f, 'fore_r', [d * 0.060 + (0, 0, z - 0.05), d * 0.140 + (0, 0, z + 0.010), d * (0.150 + l * 0.35) + (0, 0, z + l * 0.55), d * (0.165 + l * 0.40) + (0, 0, z + l)], 0.0290, oak(1.05, 0.3, 110 + i, tip=0.55), r1=0.0060, seed=110 + i, mirror='fore_l', fine=0.55, small=i in (3, 4), share=0.6)
    hang(f, 'fore_r', (-0.060, 0.115, -0.150), 0.34, 0.15, (-0.4, 1, 0), 120, mirror='fore_l', small=False)
    hang(f, 'fore_r', (-0.125, -0.020, -0.200), 0.26, 0.12, (-1, 0.1, 0), 121, mirror='fore_l')
    # Hands.
    f.add('hand_r', cast(lambda p: join(ball(p, (0, 0, -0.040), (0.098, 0.066, 0.085)), limb(p, (0, 0, 0.04), (0, 0, -0.04), 0.070, 0.075), 0.03), (0, 0, -0.030), far=0.24, fine=(110, 90)), oak(0.85, 0.3, 5, big=0.7, stem=False), closed=True, mirror='hand_l', share=0.65, fine=0.7)
    for i in range(4):
        x = -0.076 + i * 0.051
        w = 1 - 0.08 * abs(i - 1.4)
        root(f, 'hand_r', [(x * 0.55, 0.005, 0.030), (x, 0.004, -0.050), (x * 1.55, 0.034, -0.155 * w), (x * 1.85, 0.004, -0.265 * w), (x * 1.90, -0.085, -0.350 * w), (x * 1.75, -0.165, -0.385 * w)], 0.0430, oak(0.92, 0.3, 130 + i, tip=0.62), r1=0.0040, wob=0.13, seed=130 + i, mirror='hand_l', fine=0.75, share=0.75)
    root(f, 'hand_r', [(-0.040, -0.010, 0.010), (-0.105, -0.030, -0.045), (-0.158, -0.085, -0.120), (-0.150, -0.150, -0.185), (-0.115, -0.195, -0.225)], 0.0410, oak(0.92, 0.3, 135, tip=0.62), r1=0.0040, wob=0.12, seed=135, mirror='hand_l', fine=0.7, share=0.7)

    # ---- shoulders: a cushion of moss with broken wood in it; on the left a young tree has taken root
    for m, s in (('r', -1), ('l', 1)):
        lump = lambda p, s=s: ball(p, (s * 0.030, 0.010, 0.030), (0.190, 0.190, 0.130)) + 0.030 * P.noise(p + s, 0.09, 865, 3)
        f.add(f'pad_{m}', P.cast(lump, (s * 0.030, 0.010, 0.020), polar=(0.001, 1.85), far=0.32, fine=(150, 100), turn=spun(0, s * 16, 0)), lambda d: pelt(d, 0.07), closed=True, share=0.85, fine=0.9)
        for i in range(5):
            a = 2 * PI * i / 5 + 0.3 * s
            root(f, f'pad_{m}', [(s * -0.10, 0.0, -0.01), (s * 0.02 + math.cos(a) * 0.115, 0.010 + math.sin(a) * 0.115, 0.075), (s * 0.03 + math.cos(a) * 0.185, 0.010 + math.sin(a) * 0.185, 0.0), (s * 0.03 + math.cos(a) * 0.160, 0.010 + math.sin(a) * 0.165, -0.110)], 0.038, oak(0.9, 0.75, 140 + i), r1=0.016, seed=140 + i + (s > 0) * 7, fine=0.6, small=i % 2 == 1, share=0.6)
        for i in range(4):
            a = 2 * PI * i / 4 + 0.7
            hang(f, f'pad_{m}', (s * 0.03 + math.cos(a) * 0.175, 0.010 + math.sin(a) * 0.175, 0.010), 0.24 + 0.08 * (i % 2), 0.17, (math.cos(a), math.sin(a), 0.1), 150 + i + (s > 0) * 5, small=i > 1)
    for i, (x, y, dx, dy, h) in enumerate(((0.05, -0.05, 0.05, -0.12, 0.26), (0.09, 0.05, 0.13, 0.05, 0.33), (0.00, 0.09, 0.02, 0.14, 0.24), (0.12, -0.02, 0.17, -0.06, 0.18))):
        root(f, 'pad_r', [(-x, y, 0.05), (-x - dx * 0.35, y + dy * 0.35, 0.10 + h * 0.4), (-x - dx * 0.7, y + dy * 0.9, 0.10 + h * 0.75), (-x - dx * 1.1, y + dy, 0.10 + h)], 0.036, oak(1.1, 0.35, 160 + i, tip=0.6), r1=0.0070, seed=160 + i, fine=0.6, share=0.65, small=i == 3)
    shelf(f, 'pad_r', at(-0.165, 0.060, 0.040, spun(0, 0, 70)), 0.080, seed=8, small=True)
    young = [[(0.050, 0.010, 0.080), (0.060, 0.020, 0.240), (0.035, 0.030, 0.400), (0.050, 0.020, 0.560)], [(0.058, 0.020, 0.230), (0.120, 0.000, 0.320), (0.160, -0.020, 0.430)], [(0.045, 0.028, 0.320), (-0.010, 0.070, 0.400), (-0.030, 0.100, 0.490)], [(0.038, 0.030, 0.410), (0.090, 0.070, 0.480), (0.120, 0.100, 0.560)]]
    leaves = []
    for i, k in enumerate(young):
        root(f, 'pad_l', k, 0.0230 if i == 0 else 0.0120, oak(1.6, 0.0, 170 + i, big=0.5, pale=1.0), r1=0.0040, wob=0.05, seed=170 + i, fine=0.55, share=0.6)
        c, rng = curve(k), np.random.default_rng(480 + i)
        for t in np.linspace(0.45 if i == 0 else 0.35, 1.0, 9):
            z = unit(rng.normal(0, 0.8, 3) + (0, 0, 0.35))
            x = unit(np.cross(z, rng.normal(size=3)))
            m = np.eye(4)
            q = rng.uniform(1.1, 1.8)
            m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x * q, np.cross(z, x) * q, z * q, c(np.array([t]))[0][:3]
            leaves.append(m)

    def leaf(u, v):
        x = (np.asarray(u, float) - 0.5) * 2
        return np.stack([x * 0.021 * np.sin(PI * np.clip(v, 0, 1) ** 0.75), 0.008 * np.abs(x) + 0.014 * np.sin(v * 2.6), 0.070 * np.asarray(v, float)], -1)

    def leafy(d):
        x = np.abs(d.u - 0.5) * 2
        d.lay('moss', colour=(0.070, 0.092, 0.022))
        d.lay('wood', step(0.3, 0.9, d.v + 0.5 * P.noise(d.at + d.luck, 0.02, 3, 2)) * 0.75, colour=(0.230, 0.120, 0.030))
        d.h -= np.exp(-(x / 0.10) ** 2) * 0.0010 + np.exp(-((np.mod(d.v * 7 - x * 1.5, 1) - 0.5) / 0.12) ** 2) * 0.0005
    f.add('pad_l', leaf, leafy, copies=leaves, face=(0, 1, 0), rows=2, share=1.0, fine=0.25)

    # ---- legs, and feet that are roots
    leg = [(0.010, 0.0, 0.080), (0, 0.004, -0.06), (0.006, -0.006, -0.24), (0, -0.006, -0.46), (0, 0.022, -0.64), (0, 0.004, -0.88)]
    calf = soft((0, 0.090), (0.12, 0.122), (0.30, 0.118), (0.50, 0.092), (0.66, 0.106), (0.9, 0.082), (1, 0.088))
    knee = ('knee_r', lambda p: step(-0.46 + 0.10, -0.46 - 0.10, p[..., 2]))
    f.add('thigh_r', swept(leg, lambda t: calf(t) * 0.66, up=(0.13, 1, 0.09), tips=(0.04, 0.04)), oak(0.50, 0.0, 6, pale=0), closed=True, mirror='thigh_l', second=knee, share=0.45, fine=0.7)
    for i in range(6):
        r = (0.066, 0.050, 0.060, 0.047, 0.062, 0.050)[i]
        line = braid(leg, calf, i, 6, 0.75, 0.04 * i, out=0.68, wobble=0.11, seed=60 + i)
        root(f, 'thigh_r', line, r * 0.84, oak(0.82 + 0.12 * (i % 3), 0.40, 180 + i), r1=r * 0.72, seed=180 + i, mirror='thigh_l', second=knee, fine=0.85, share=0.75)
    hang(f, 'thigh_r', (-0.105, -0.050, -0.120), 0.30, 0.14, (-0.8, -0.5, 0), 190, mirror='thigh_l')
    f.add('shin_r', P.cast(lambda p: ball(p, (0, -0.050, -0.005), (0.092, 0.075, 0.085)) + 0.016 * P.noise(p, 0.06, 867, 2), (0, -0.045, 0.0), polar=(0.001, 1.9), far=0.2, fine=(90, 60), turn=spun(38, 0, 0)), lambda d: pelt(d, 0.045), closed=True, mirror='shin_l', share=0.7, fine=0.65)
    f.add('foot_r', cast(lambda p: -join(-ball(p, (0, 0.0, -0.010), (0.112, 0.125, 0.092)), -(-0.088 - p[..., 2]), 0.01), (0, 0, -0.015), far=0.22, fine=(90, 70)), oak(0.7, 0.55, 7, stem=False, big=0.8), closed=True, mirror='foot_l', share=0.55, fine=0.65)
    for i in range(8):
        a = 2 * PI * (i + 0.35) / 8
        c, s = math.cos(a), math.sin(a)
        long = 0.175 + 0.125 * max(0, c) + 0.03 * (i % 2)
        pts = [(s * 0.050, -c * 0.050, 0.110), (s * 0.085, -c * 0.090, 0.015), (s * long * 0.62, -c * long * 0.62, -0.040), (s * long, -c * long, -0.066), (s * long * 1.40, -c * long * 1.40, -0.084)]
        root(f, 'foot_r', pts, 0.0470, oak(0.78, 0.65, 190 + i), r1=0.0080, wob=0.13, seed=190 + i, mirror='foot_l', small=i in (3, 5), fine=0.7, share=0.6)
    return f


if __name__ == '__main__':
    write({'grove': grove}, sys.argv[1:])
