"""Sent up from the deep: old bronze and scales, coral where a helm had its plume, shells for shoulders, a trident with a pearl.

python scripts/vatra/giants/herald.py OUT_DIR herald [--form]
"""
import math
import sys

import numpy as np

from clay import PI, P, Giant, at, curve, foot, lerp, placed, rope, soft, spun, step, swept, unit, write  # first: it knows where the others are

import armoury as A
from armoury import wool
from haunts import longer
from plates import Loft, on

BUILT = dict(hip=0.12, hipz=0.95, thigh=0.455, shin=0.455, waist=0.20, neck=0.38, sh=0.285, shz=0.285, ua=0.32, fa=0.30)
SEA = (0.30, 1.0, 0.86)
CORAL = (0.330, 0.040, 0.026)
VERDIGRIS = (0.092, 0.200, 0.168)


def lime(d, g):
    """The white crust that everything gets down there."""
    d.h += g * 0.0016
    d.lay('bone', g * 0.85, colour=(0.40, 0.385, 0.330), old=0.6)


def bronze(green=0.62, tone=0.30, more=None, sides='', roll=0.004, seed=0, limed=0.5):
    """Bronze that has lain in the sea: green in every hollow, bare on its edges."""
    def dress(d):
        q = d.at + seed * 0.41
        d.lay('gold', tone=tone, tint=(0.52, 0.33, 0.155), wear=1.0)
        P.dents(d, 0.0016, 0.06, 0.8)
        d.h += P.noise(q, 0.018, 901, 3) * 0.0009
        if roll and sides:
            P.rolled(d, roll, sides)
        if more:
            more(d)
        g = step(-0.30, 0.25, P.noise(q, 0.075, 903, 4) + (green - 0.5) * 1.6)
        d.lay('stone', g * 0.90, colour=VERDIGRIS, old=0.2)
        d.lay('stone', g * step(0.0, 0.5, P.noise(q, 0.022, 905, 3)) * 0.8, colour=(0.150, 0.310, 0.255), old=0.1)
        # Streaks run down from it.
        r = P.noise(np.stack([d.at[..., 0], d.at[..., 1], d.at[..., 2] * 0.12], -1) + seed, 0.022, 907, 2)
        d.lay('stone', step(0.10, 0.45, r) * 0.45, colour=(0.035, 0.060, 0.050), old=0.2)
        lime(d, step(0.42, 0.60, P.noise(q, 0.045, 909, 3)) * step(0.0, 0.3, P.noise(q, 0.21, 911, 2)) * limed)
    return dress


def scales(size=0.030, colour=(0.040, 0.092, 0.090), shine=0.55, down=True, more=None, belly=None, seed=0):
    """Scales in rows, each over the next one below it."""
    def dress(d):
        n = max(4, round(d.wide / size))
        a = d.u * n
        pitch = size * 0.52
        t = (d.t if down else d.long - d.t) / pitch
        row = np.floor(t)
        got = np.zeros(t.shape, bool)
        h, rim, tone = np.zeros(t.shape), np.zeros(t.shape), np.zeros(t.shape)
        for k in (-1, 0, 1):
            r = row + k
            off = 0.5 * np.mod(r, 2)
            c = np.floor(a - off) + 0.5
            dx = (a - off - c) * 2
            dy = t - r + 0.15
            # Round below, and straight above, where the one before lies on it.
            q = np.sqrt(np.clip(dx, -1, 1) ** 2 * 0.98 + (np.clip(dy - 0.55, 0, None) / 1.40) ** 2)
            hit = (q < 1) & ~got & (dy > -0.6)
            h = np.where(hit, 0.35 + 0.42 * np.clip(dy, 0, 2) / 1.6 - 0.25 * dx ** 2, h)
            rim = np.where(hit, q, rim)
            i = np.mod(np.mod(c, n) * 12.9898 + r * 78.233, 6.2831)
            tone = np.where(hit, np.sin(i * 43.7), tone)
            got |= hit
        d.h += h * 0.0062 * (size / 0.03)
        c0 = np.asarray(colour, float)
        d.lay('leather', colour=c0, tile=0.4)
        d.lay('gem', 0.55 + 0.25 * tone, colour=c0 * (0.9 + 0.35 * tone[..., None]), power=0.0)
        d.lay('gold', step(0.80, 0.97, rim) * step(-0.4, 0.3, P.noise(d.at, 0.09, 921, 3)) * shine, tone=0.42, tint=(0.40, 0.52, 0.36))
        d.lay('void', np.where(got, step(0.40, 0.10, h) * 0.5, 0.75))
        if belly is not None:
            d.lay('bone', belly(d) * 0.55, colour=(0.20, 0.235, 0.190), old=0.5)
        lime(d, step(0.45, 0.62, P.noise(d.at + seed, 0.05, 923, 3)) * 0.6)
        if more:
            more(d)
    return dress


def coral(d):
    """Red coral with its small mouths, pale at the ends."""
    d.lay('bone', colour=CORAL, old=0.35)
    d.h += P.noise(d.at, 0.020, 931, 3) * 0.0024
    c = P.cells(d.at, 0.0125, 9)
    m = step(0.0030, 0.0050, c)
    d.h -= m * 0.0012
    d.lay('bone', m * 0.7, colour=(0.52, 0.180, 0.110), old=0.1)
    d.lay('bone', step(0.72, 1.0, d.v) * 0.75, colour=(0.60, 0.30, 0.20), old=0.1)
    d.lay('void', step(-0.1, -0.5, P.noise(d.at, 0.05, 933, 2)) * 0.45)


def nacre(tint=(0.42, 0.385, 0.335), band=(0.215, 0.085, 0.060), ribs=0.0, along='t', seed=0):
    """The outside of a shell. ribs: metres from one to the next."""
    def dress(d):
        q = d.at + seed
        d.lay('bone', colour=tint, old=0.35)
        x = (d.t if along == 't' else d.s) + 0.010 * P.noise(q, 0.06, 941, 2)
        w = np.abs(np.mod(x / 0.034, 1) - 0.5) * 2
        d.lay('bone', step(0.35, 0.85, w + 0.35 * P.noise(q, 0.05, 943, 2)) * 0.8, colour=band, old=0.4)
        # It has grown a little every year.
        d.h += 0.0014 * np.mod(x / 0.0105, 1)
        if ribs:
            P.flutes(d, d.s if along == 't' else d.t, ribs, 0.0060)
        g = step(0.15, 0.55, P.noise(q, 0.07, 945, 3))
        d.lay('moss', g * 0.7, colour=(0.036, 0.058, 0.034))
        lime(d, step(0.35, 0.55, P.noise(q, 0.035, 947, 3)) * 0.7)
    return dress


def crust(f, joint, spots, small=False):
    """Barnacles: small craters."""
    ring_ = [(0.0002, 0.0085), (0.0040, 0.0080), (0.0060, 0.0150), (0.0088, 0.0125), (0.0140, 0.0010), (0.0150, -0.003)]

    def dress(d):
        d.lay('bone', colour=(0.46, 0.435, 0.370), old=0.45)
        d.lay('void', step(0.30, 0.22, d.v) * 0.9)
        d.h += 0.0010 * np.sin(d.u * 2 * PI * 9) * step(0.3, 0.45, d.v)
    f.add(joint, P.turned(ring_), dress, closed=True, copies=spots, share=0.7, fine=0.4, small=small)


def heap(n, middle, out, spread, size, seed=0):
    """A group of places around a point of something round, looking outwards."""
    rng = np.random.default_rng(9500 + seed)
    o = unit(np.asarray(out, float))
    u = unit(np.cross(o, (0.2, 0.3, 1.0)))
    v = np.cross(o, u)
    all_ = []
    for _ in range(n):
        a, b = rng.normal(0, spread, 2)
        z = unit(o + (u * a + v * b) * 3.0)
        x = unit(np.cross(z, rng.normal(size=3)))
        k = size * rng.uniform(0.6, 1.4)
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2] = x * k, np.cross(z, x) * k, z * k
        m[:3, 3] = np.asarray(middle, float) + u * a + v * b - o * (a * a + b * b) * 2.2
        all_.append(m)
    return all_


def weed(dark=1.0, seed=0):
    """A long leaf from the sea with a wavy edge."""
    def dress(d):
        x = (d.u - 0.5) * 2
        d.lay('leather', colour=np.asarray((0.052, 0.062, 0.022)) * dark, tile=0.3)
        d.lay('leather', step(0.0, 0.6, P.noise(d.at + d.luck, 0.05, 951, 3)) * 0.7, colour=np.asarray((0.120, 0.092, 0.024)) * dark, tile=0.3)
        d.h -= np.exp(-(x / 0.10) ** 2) * 0.0024
        d.h += 0.0030 * np.sin(d.t / 0.021 + 3 * np.abs(x)) * np.abs(x)
        w = 0.80 * np.minimum(1, d.v / 0.06) ** 0.5 * (1 - d.v ** 2.4) + 0.16 * np.sin(d.t / 0.016 + d.luck * 9 + 1.5 * np.sign(x)) * step(0.02, 0.2, d.v) * step(1.0, 0.8, d.v)
        d.alpha = np.minimum(d.alpha, step(0.02, -0.02, np.abs(x) - w)).astype(np.float32)
    return dress


def kelp(f, joint, pts, wide, face, seed=0, chain=None, small=False, mirror=None, share=0.55):
    return f.add(joint, P.ribbon(pts, wide, face, lambda u, v: 0.014 * np.sin(np.asarray(v, float) * 15 + seed + 2 * u)), weed(seed=seed), face=face, chain=chain, small=small, mirror=mirror, fine=0.55, share=share, rows=5)


def herald():
    f = Giant('herald', 1536, (17000, 3800), BUILT, seed=251, pose=dict(hand_r=(-0.80, -0.10, 0.92), hand_l=(0.80, -0.10, 0.92), foot_r=(-0.24, 0, 0), foot_l=(0.24, 0, 0)), far=0.30)
    f.tone = (0.90, 1.20, 0.08, 0.5)
    f.quality, f.small = (74, 60, 62), 384
    k_ua, k_fa = 0.32 / 0.29, 0.30 / 0.27
    skin = scales(0.026)

    # ---- the trunk: a cuirass of bronze over scales
    body = Loft([(-0.24, 0.150, 0.112, 0.100, 2.2), (-0.14, 0.142, 0.112, 0.096, 2.2), (-0.02, 0.160, 0.126, 0.110, 2.25), (0.10, 0.202, 0.150, 0.136, 2.35), (0.20, 0.232, 0.156, 0.152, 2.4), (0.275, 0.232, 0.138, 0.146, 2.3), (0.33, 0.168, 0.106, 0.120, 2.1), (0.37, 0.095, 0.082, 0.088, 2.0), (0.42, 0.072, 0.070, 0.072, 2.0)])
    f.add('chest', on(body, PI, 3 * PI, 0.40, -0.235), scales(0.030, belly=lambda d: step(0.06, 0.02, np.abs(d.at[..., 0])) * step(0, -0.05, d.at[..., 1])), closed=True, share=0.8, fine=0.9)
    # A great scallop lies over the breast: ribs run from the belt up and outwards.
    apex = np.array([0.0, 0.0, -0.105])

    def cuirass(u, v):
        th = lerp(-1.42, 1.42, u)
        low = -0.085 + 0.115 * (np.abs(th) / 1.42) ** 1.5
        high = 0.318 - 0.050 * np.exp(-(th / 0.30) ** 2) - 0.055 * step(1.0, 1.42, np.abs(th))
        return body(th, lerp(high, low, v), 0.016 + 0.018 * np.exp(-((v - 0.45) / 0.35) ** 2) * np.cos(th * 0.8))

    def scallop(d):
        x, z = d.at[..., 0], d.at[..., 2]
        a = np.arctan2(x * 0.92, z - apex[2])
        r = np.hypot(x, z - apex[2])
        k = np.abs(np.sin(a * 11.0))
        d.h += (np.sqrt(k) - 0.6) * 0.0105 * step(0.02, 0.12, r)
        d.lay('void', step(0.30, 0.02, k) * 0.55 * step(0.05, 0.12, r))
        for q in (0.135, 0.225, 0.305, 0.375):
            d.h += np.exp(-((r - q) / 0.0045) ** 2) * 0.0034 - step(q, q + 0.02, r) * 0.0012
        P.border(d, 0.016, 0.0030, 'LRTB', 'gold', 'waves', tone=0.40)
        # Three slits on either side: it breathes through them, and something shines inside.
        for i in range(3):
            c = 0.055 + 0.050 * i
            s = np.abs(z - c - 0.32 * (np.abs(x) - 0.115)) - 0.0072 * np.sqrt(np.clip(1 - ((np.abs(x) - 0.118) / 0.048) ** 2, 0, 1))
            m = step(0.0015, -0.0015, s) * step(0.050, 0.044, np.abs(np.abs(x) - 0.118))
            d.h -= m * 0.010
            d.h += np.exp(-((s - 0.0045) / 0.0028) ** 2) * step(0.056, 0.048, np.abs(np.abs(x) - 0.118)) * 0.0038
            d.cut = np.maximum(getattr(d, 'cut', 0), m)

    def breast(d):
        bronze(0.52, 0.34, scallop, roll=0)(d)
        d.lay('void', d.cut * 0.9)
        d.lay('light', d.cut * 0.95, colour=SEA, power=0.95)
    f.add('chest', cuirass, breast, free='LRTB', thick=0.008, share=1.25, fine=1.6)
    f.add('chest', placed(P.dome((0.034, 0.030, 0.034), (0, PI)), at(0, -0.150, -0.062)), lambda d: (d.lay('bone', colour=(0.46, 0.50, 0.47), old=0.0), d.lay('light', 0.5 + 0.4 * P.noise(d.at, 0.03, 3, 2), colour=SEA, power=0.55)), closed=True, share=0.8, fine=0.7)
    for i in range(3):
        a = 0.55 + 0.50 * i
        for s in (-1, 1):
            pts = [(s * 0.030 * math.sin(a), -0.150 - 0.012, -0.062 - 0.034 * math.cos(a)), (s * 0.062 * math.sin(a), -0.160, -0.062 - 0.060 * math.cos(a) + 0.02), (s * (0.040 + 0.05 * math.sin(a)), -0.150, -0.050 + 0.02 * i)]
            f.add('chest', swept(pts, soft((0, 0.0085), (0.6, 0.0070), (1, 0.0015)), up=(0, 1, 0), tips=(0.03, 0.03)), bronze(0.4, 0.5), closed=True, share=0.6, fine=0.5, small=True)
    # Plates down its back, like those of a sturgeon.
    for i in range(6):
        z = 0.300 - 0.082 * i
        y = float(body(np.array([PI]), np.array([z]))[0, 1])
        f.add('chest', placed(P.dome((0.056 - 0.003 * i, 0.028, 0.054), (0.05, 1.75), power=1.6, keel=0.020), at(0, y - 0.004, z, spun(-68, 0, 0))), bronze(0.6, 0.3, roll=0, seed=i), closed=True, free='B', thick=0.004, share=0.8, fine=0.7, small=i % 2 == 1)
    crust(f, 'chest', heap(8, (0.150, -0.128, 0.255), (0.6, -0.8, 0.35), 0.034, 1.25, 1) + heap(6, (-0.190, -0.080, 0.105), (-1, -0.5, 0), 0.030, 1.1, 2) + heap(8, (-0.120, 0.150, 0.210), (-0.4, 1, 0.1), 0.040, 1.3, 3) + heap(5, (0.130, 0.140, 0.080), (0.5, 1, 0), 0.030, 1.1, 4))

    # A ruff of coral around the neck, higher behind it.
    rng = np.random.default_rng(25)
    n = 15
    for i in range(n):
        a = 0.62 + (2 * PI - 1.24) * i / (n - 1)
        s, c = math.sin(a), -math.cos(a)
        h = 0.085 + 0.120 * max(0, c) ** 1.2 + rng.uniform(0, 0.045)
        b = np.array([s * 0.135, c * 0.105 + 0.006, 0.325])
        m = np.array([s * 0.185, c * 0.150 + 0.006, 0.340 + h * 0.45])
        e = np.array([s * (0.190 + 0.03 * (i % 2)), c * 0.168 + 0.006, 0.335 + h])
        f.add('chest', swept([b, m, e], soft((0, 0.0260), (0.5, 0.0175), (1, 0.0080)), up=(0.2, 0.3, 1), tips=(0.02, 0.06)), coral, closed=True, share=0.7, fine=0.6, small=i % 3 == 1)
        w = unit(np.array([-c, s, 0]) * (1 if i % 2 else -1) * 0.8 + np.array([s * 0.3, c * 0.3, 0.9]))
        f.add('chest', swept([m, m + w * 0.045, m + w * 0.075 + (0, 0, 0.02)], soft((0, 0.0140), (1, 0.0060)), up=(0.2, 0.3, 1), tips=(0.02, 0.08)), coral, closed=True, share=0.6, fine=0.45, small=True)

    # ---- the helm: a bell with bars, and in it only light
    bell = Loft([(-0.080, 0.150, 0.158, 0.156), (-0.050, 0.140, 0.150, 0.148), (0.020, 0.126, 0.138, 0.134), (0.110, 0.128, 0.140, 0.138), (0.180, 0.112, 0.122, 0.124), (0.230, 0.080, 0.088, 0.092), (0.262, 0.034, 0.036, 0.040), (0.268, 0.002, 0.002, 0.002)])

    def window(x, z):
        """Metres to the edge of the opening for the face, negative inside."""
        q = np.stack([x, 0 * x, z - 0.062], -1)
        return P.box(q, (0, 0, 0), (0.077, 1.0, 0.063), None, 0.046)

    def dome_(d):
        x, y, z = (d.at[..., i] for i in range(3))
        w = np.where(y < 0, window(x, z), 1.0)
        bronze(0.55, 0.36, lambda e: (P.border(e, 0.014, 0.003, 'B', 'gold', 'waves', tone=0.45), P.ridge(e, np.abs(z - 0.158), 0.010, 0.006)), roll=0)(d)
        d.alpha = np.minimum(d.alpha, step(-0.001, 0.001, w)).astype(np.float32)
        d.lay('stone', step(0.020, 0.004, w) * 0.6, colour=(0.030, 0.050, 0.044))
    f.add('head', on(bell, PI, 3 * PI, 0.2679, -0.080), dome_, closed=True, share=1.35, fine=1.4)
    a = np.linspace(0, 2 * PI, 33)
    # The rim of the opening, and bars before it.
    face_at = lambda x, z, off: np.stack([x, [_front(bell, p, q, o) for p, q, o in zip(x, z, np.broadcast_to(off, len(x)))], z], -1)
    sq = lambda t: np.sign(t) * np.abs(t) ** 0.62
    f.add('head', swept(face_at(0.076 * sq(np.sin(a)), 0.062 + 0.062 * sq(np.cos(a)), 0.002), 0.0125, up=(0, 1, 0)), bronze(0.35, 0.50, seed=2), closed=True, share=1.0, fine=0.8)
    for i, x in enumerate((-0.044, -0.015, 0.015, 0.044)):
        z = np.linspace(0.128, -0.006, 7)
        f.add('head', swept(face_at(np.full(7, x), z, 0.010 + 0.012 * np.sin(np.linspace(0, PI, 7))), 0.0072, up=(1, 0, 0)), bronze(0.35, 0.50, seed=3 + i), closed=True, share=0.9, fine=0.6)
    for t in (-0.85, -0.42, 0.42, 0.85):
        th = PI + t * 1.6
        z = np.linspace(0.250, -0.070, 9)
        f.add('head', swept(bell(np.full(9, th), z, 0.003), 0.0085, flat=1.2, up=(math.sin(th), -math.cos(th), 0.01)), bronze(0.40, 0.45, seed=8), closed=True, share=0.6, fine=0.55, small=True)

    def lantern(d):
        x, y, z = (d.at[..., i] for i in range(3))
        d.lay('void', 1.0)
        front = step(0.02, -0.04, y)
        # Water with a light far below in it.
        low = step(0.075, -0.045, z + 0.018 * P.noise(d.at, 0.035, 961, 3))
        d.lay('light', low ** 1.6 * front * 0.60, colour=SEA, power=0.42, veins=0.5)
        # Two eyes far inside, that look down their nose.
        t = np.abs(x) - 0.031
        e = np.hypot(t / 0.0185, (z - 0.080 - 0.38 * t) / (0.0060 + 0.05 * np.clip(t, -0.02, 0.01)))
        d.lay('light', step(2.6, 0.9, e) * front * 0.35, colour=SEA, power=0.5)
        d.lay('light', step(1.10, 0.65, e) * front, colour=(0.80, 1.0, 0.94), power=2.1)
    f.add('head', placed(P.dome((0.104, 0.108, 0.115), (0, PI)), at(0, -0.006, 0.050)), lantern, closed=True, share=1.0, fine=0.9)

    # A fan of red coral stands on it from ear to ear.
    def branch(p, way, r, n_, deep, rng):
        pts, rs = [p], [r]
        for i in range(5):
            way = unit(way + rng.normal(0, 0.10, 3) * (1, 0.45, 1) + (0, 0.02, 0.05))
            p = p + way * n_ / 5
            pts.append(p)
            rs.append(r * (1 - 0.13 * (i + 1)))
            if deep < 2 and i in ((1, 2, 3) if deep == 0 else (2,)):
                side = 1 if (i + deep + int(rng.integers(0, 2))) % 2 else -1
                turn = spun(0, side * rng.uniform(34, 58), 0)
                branch(p, unit(turn @ way + rng.normal(0, 0.12, 3) * (0, 1, 0)), rs[-1] * 0.78, n_ * (0.62 - 0.08 * i if deep == 0 else 0.55), deep + 1, rng)
        t = np.linspace(0, 1, 6)
        f.add('head', swept(pts, lambda q, rs=tuple(rs), t=t: np.interp(q, t, rs), flat=0.80, up=(0, 1, 0), tips=(0.01, 0.05)), coral, closed=True, share=(0.9, 0.7, 0.6)[deep], fine=(0.85, 0.65, 0.5)[deep], small=deep > 1)
    for i in range(7):
        w = (i - 3) / 3
        b = np.array([w * 0.095, 0.020 + 0.012 * (i % 2), 0.225 - 0.075 * w * w])
        branch(b, unit(np.array([w * 1.05, 0.10, 1.0 - 0.45 * abs(w)])), 0.0250 - 0.003 * abs(w), 0.36 - 0.055 * abs(w), 0, np.random.default_rng(70 + i))
    crust(f, 'head', heap(6, (0.098, -0.080, 0.165), (0.7, -0.6, 0.5), 0.022, 0.95, 5) + heap(6, (-0.090, 0.095, 0.150), (-0.6, 0.8, 0.4), 0.026, 1.05, 6))

    # ---- shoulders: a great whelk on the right, clams on the left
    def whelk(turns=2.6, r0=0.205, k=0.205):
        """A spiral that gets smaller and climbs. Its mouth looks forward."""
        a = np.linspace(0, 2 * PI * turns, 46)
        r = r0 * 0.58 * np.exp(-k * a * 0.72)
        z = 0.235 * (1 - np.exp(-k * a * 0.72))
        return np.stack([-np.sin(a + 0.35) * r, -np.cos(a + 0.35) * r, z], -1)
    line = whelk()

    def mouth(d):
        nacre(along='t', seed=1)(d)
        # Where the animal was it is smooth and dark.
        d.lay('void', step(0.030, 0.012, d.v) * 0.93)
        d.lay('bone', np.exp(-((d.v - 0.040) / 0.008) ** 2) * 0.9, colour=(0.52, 0.42, 0.36), old=0.2)
    fat = lambda t: 0.118 * np.exp(-0.205 * 0.72 * 2 * PI * 2.6 * t) * (0.86 + 0.14 * step(0.0, 0.05, t))
    lay = at(-0.045, 0.0, 0.055, spun(0, -52, 0) @ spun(-16, 0, 0), 1.12)
    f.add('pad_r', placed(swept(line, fat, up=(0, 0, 1), tips=(0.045, 0.01)), lay), mouth, closed=True, share=0.95, fine=1.25)
    # Horns along its widest turn.
    horns = []
    for i in range(9):
        a = 0.55 + i * 0.72
        r, rr = 0.205 * 0.58 * math.exp(-0.205 * 0.72 * a), 0.118 * math.exp(-0.205 * 0.72 * a)
        z = 0.235 * (1 - math.exp(-0.205 * 0.72 * a))
        o = np.array([-math.sin(a + 0.35), -math.cos(a + 0.35), 0.35])
        horns.append(lay @ at(*(np.array([o[0] * r, o[1] * r, z]) + unit(o) * rr * 0.86), None) @ _aim(unit(o + (0, 0, 0.35)), rr / 0.118))
    f.add('pad_r', P.dome((0.026, 0.026, 0.110), (0, PI * 0.56), power=1.6), nacre((0.46, 0.42, 0.36), (0.26, 0.11, 0.075), seed=2), closed=True, copies=horns, share=0.8, fine=0.6)
    # Below it scales of bronze, as on the other side.
    for m, s in (('r', -1), ('l', 1)):
        for i in range(2):
            f.add(f'pad_{m}', placed(P.dome((0.128 - 0.006 * i, 0.128 - 0.004 * i, 0.120), (0.75, 1.62), (-2.75, 2.75)), at(s * 0.004, 0, -0.020 - 0.062 * i, spun(0, 0, 90 * s))), bronze(0.6, 0.32, lambda d: P.border(d, 0.012, 0.0022, 'B', 'gold', 'waves', tone=0.4), roll=0, seed=i), free='LRB', thick=0.005, share=0.8, fine=0.8, small=i == 1)

    def clam(r, flat=0.42):
        def g(u, v):
            a = lerp(-1.42, 1.42, u)
            q = np.asarray(v, float)
            rr = r * (1 + 0.035 * np.abs(np.sin(a * 8.5)) * q)
            hump = r * flat * np.sin(np.clip(q * 0.94 + 0.06, 0, 1) * PI) ** 0.8 * (1 - 0.35 * (a / 1.42) ** 2)
            return np.stack([np.cos(a) * rr * q - 0.02, np.sin(a) * rr * q, hump + 0.004 * np.abs(np.sin(a * 8.5)) * q], -1)
        return g

    def ribbed(seed):
        def dress(d):
            nacre((0.44, 0.40, 0.34), (0.150, 0.110, 0.095), seed=seed)(d)
            k = np.abs(np.sin(lerp(-1.42, 1.42, d.u) * 8.5))
            d.h += (np.sqrt(k) - 0.6) * 0.0075 * step(0.05, 0.4, d.v)
            d.lay('void', step(0.30, 0.0, k) * 0.45 * step(0.1, 0.4, d.v))
        return dress
    for i, (x, y, z, r, tilt, turn) in enumerate(((-0.075, 0.000, 0.085, 0.265, 24, 0), (-0.045, -0.055, 0.105, 0.195, 12, -34), (-0.060, 0.070, 0.112, 0.180, 6, 38), (-0.060, 0.000, 0.150, 0.135, -10, 4))):
        f.add('pad_l', placed(clam(r), at(x, y, z, spun(0, 0, turn) @ spun(0, tilt, 0))), ribbed(3 + i), free='LRB', thick=0.007, share=0.95, fine=1.05, face=(0.2, 0, 1), small=i == 2)
    crust(f, 'pad_l', heap(9, (0.075, -0.060, 0.170), (0.4, -0.4, 1), 0.036, 1.35, 7) + heap(6, (0.060, 0.095, 0.155), (0.3, 0.5, 1), 0.030, 1.2, 8))
    crust(f, 'pad_r', heap(8, (-0.090, -0.105, 0.075), (-0.4, -1, 0.3), 0.030, 1.3, 9))
    for i, (m, s, x, y, z, h) in enumerate((('l', 1, 0.090, 0.040, 0.175, 0.150), ('l', 1, 0.050, -0.020, 0.200, 0.110), ('r', -1, -0.040, 0.090, 0.120, 0.130))):
        rng = np.random.default_rng(90 + i)
        for j in range(3):
            w = unit(np.array([s * 0.35 + rng.normal(0, 0.45), rng.normal(0, 0.45), 1.0]))
            p = np.array([x, y, z])
            f.add(f'pad_{m}', swept([p, p + w * h * 0.5 + rng.normal(0, 0.008, 3), p + w * h * (0.8 + 0.2 * j)], soft((0, 0.0165), (0.5, 0.0120), (1, 0.0065)), up=(0.2, 1, 0), tips=(0.02, 0.07)), coral, closed=True, share=0.65, fine=0.5, small=j == 2)

    # ---- arms. The pieces of the armoury are for a man, so they are made longer.
    n0 = len(f.sheets)
    A.sleeve(f, scales(0.022, seed=3), off=0.012, folds=0.0, end=-0.53, share=0.85)
    f.add('arm_r', on(A.UPPER, 0, 2 * PI, -0.085, -0.225, lambda u, v: 0.022 + 0.006 * np.abs(np.cos(v * PI * 3))), bronze(0.6, 0.32, lambda d: P.flutes(d, d.t, 0.046, 0.005), 'TB', seed=11), closed=True, free='TB', thick=0.005, mirror='arm_l', share=0.8)
    longer(f, n0, k_ua, 'arm_r')
    n0 = len(f.sheets)

    def cuffed(d):
        a = d.at[..., 2]
        P.border(d, 0.014, 0.0026, 'TB', 'gold', 'waves', tone=0.42)
        P.flutes(d, d.s, 0.034, 0.0045, step(0.020, 0.030, d.edge('TB')))
    f.add('fore_r', on(A.FORE, PI, 3 * PI, -0.030, -0.262, lambda u, v: 0.020 + 0.020 * (1 - v) ** 1.6 + 0.012 * step(0.80, 1.0, v)), bronze(0.52, 0.35, cuffed, roll=0, seed=12), closed=True, free='TB', thick=0.006, mirror='fore_l', share=1.0, fine=1.0)
    longer(f, n0, k_fa, 'fore_r')
    f.add('fore_r', placed(P.dome((0.066, 0.064, 0.066), (0.02, 1.7), power=2.2, keel=0.016), at(0, 0.030, 0.0, spun(-90, 0, 0))), bronze(0.5, 0.36, roll=0, seed=13), closed=True, free='B', thick=0.004, mirror='fore_l', share=0.8, fine=0.8)
    # Fins behind the forearms and the calves: skin between bones.
    fin(f, 'fore_r', 'fore_l', (-0.035, 0.050, -0.010), (-0.030, 0.045, -0.245), (-0.55, 0.85, 0.35), (0.165, 0.150, 0.120, 0.085, 0.050), 1)
    A.hand(f, scales(0.013, (0.046, 0.092, 0.088), seed=5), finger=webbed, big=1.22)
    crust(f, 'fore_r', heap(6, (0.050, 0.035, -0.120), (1, 0.6, 0), 0.026, 1.0, 10), small=True)

    # ---- hips
    f.add('hips', on(A.HIPS, PI, 3 * PI, 0.150, -0.180, -0.004), scales(0.030, seed=7), closed=True, share=0.6, fine=0.8)

    def tasset(th, half, z0, z1, off, seed, small=False):
        def g(u, v):
            a = lerp(-half, half, u)
            return A.HIPS(th + a * (1 - 0.16 * v), lerp(z0, z1 + 0.045 * np.abs(2 * u - 1) ** 2, v), off + 0.045 * v ** 1.3 + 0.010 * np.cos(a / half * 1.4))
        f.add('hips', g, bronze(0.56, 0.33, lambda d: (P.flutes(d, d.s - d.wide / 2, d.wide / 5, 0.0060, step(0.014, 0.024, d.edge('LRTB'))), P.border(d, 0.013, 0.0025, 'LRB', 'gold', 'waves', tone=0.42)), roll=0, seed=seed), free='LRTB', thick=0.006, share=0.9, fine=0.9, small=small)
    for i, (th, half, z1) in enumerate(((0.95, 0.42, -0.235), (-0.95, 0.42, -0.235), (1.95, 0.44, -0.205), (-1.95, 0.44, -0.205), (2.85, 0.36, -0.185), (-2.85, 0.36, -0.185))):
        tasset(th, half, 0.055, z1, 0.022, 20 + i)
    a = np.linspace(0, 2 * PI, 37)
    for k, z in enumerate((0.050, 0.088)):
        pts = A.HIPS(a, np.full(37, z) + 0.006 * np.sin(3 * a + k), 0.040)
        rope(f, 'hips', pts, 0.0200, colour=(0.170, 0.150, 0.095))
    for i, (x, l) in enumerate(((-0.055, 0.30), (-0.082, 0.21))):
        rope(f, 'hips', [(x, -0.175, 0.060), (x * 1.15, -0.205, -0.02), (x * 1.05, -0.215, -l * 0.6), (x * 1.2, -0.210, -l)], 0.0165, colour=(0.170, 0.150, 0.095), small=i == 1, tips=(0.02, 0.05))
    shellpin = placed(clam(0.085, 0.5), at(-0.070, -0.190, 0.115, spun(0, 0, -90) @ spun(0, 62, 0)))
    f.add('hips', shellpin, ribbed(9), free='LRB', thick=0.004, face=(0, -1, 0.3), share=1.0, fine=0.7)

    # ---- wet cloth, a net and weed
    WET = (0.016, 0.040, 0.043)
    wet = lambda rag, low=0.4: wool(WET, rag=rag, fade=0.35, dirty=0.7, low=low, more=lambda d: (d.lay('moss', step(0.15, 0.6, P.noise(d.at, 0.10, 971, 3) + 0.5 * d.v - 0.2) * 0.7, colour=(0.034, 0.050, 0.026)), lime(d, step(0.45, 0.60, P.noise(d.at, 0.05, 973, 3)) * step(0.3, 0.9, d.v) * 0.6)))
    A.skirt(f, wet(0.09), long=0.88, off=0.006, folds=0.034, waves=8, seed=73, spread=0.060, share=0.75, open_=0.36)
    top, names = 0.010, ('cloak', 'cloak1', 'cloak2', 'cloak3')
    way = (lambda p: np.maximum(0, (top - p[..., 2]) / 0.3 - 0.5), names)
    wide_, back_ = soft((0, 0.150), (0.05, 0.235), (0.14, 0.290), (0.45, 0.325), (1.4, 0.420)), soft((0, 0.140), (0.05, 0.190), (0.14, 0.225), (0.45, 0.255), (1.4, 0.380))

    def fall(u, v):
        th = lerp(PI - 1.40, PI + 1.40, u)
        s = np.asarray(v, float) * 1.32
        k = np.clip((s - 0.06) / 0.5, 0, 1)
        o = 0.014 + 0.036 * k * (0.62 * np.sin(8 * th + 1.0 + 0.9 * np.sin(1.7 * v)) + 0.42 * np.sin(13 * th + 2.1 + 1.2 * v))
        return np.stack([(wide_(s) + o) * np.sin(th), -(back_(s) + o) * np.cos(th) + 0.012, top - s], -1)
    f.add('cloak', fall, wet(0.15, 0.55), face=(0, 1, 0.1), chain=way, share=0.75, fine=1.0, name='cloak')
    rng = np.random.default_rng(33)
    for i in range(12):
        a = PI + (i - 5.5) / 5.5 * 1.22 + rng.uniform(-0.07, 0.07)
        long = rng.uniform(0.50, 1.20)
        z = np.linspace(-0.015, -long, 7)
        o = 0.052 + 0.012 * np.sin(np.arange(7) * 1.9 + i)
        w = a + 0.07 * np.sin(np.arange(7) * 1.1 + i * 2) * np.linspace(0, 1, 7)
        pts = np.stack([(wide_(-z) + o) * np.sin(w), -(back_(-z) + o) * np.cos(w) + 0.012, z], -1)
        kelp(f, 'cloak', pts, rng.uniform(0.060, 0.095), (math.sin(a), -math.cos(a), 0.05), 30 + i, chain=way, small=i % 3 == 1)
    # What is left of a net hangs across the skirt.
    def net(d):
        d.lay('cloth', colour=(0.165, 0.140, 0.085), dirty=0.9, fade=0.7)
        k = 0.030
        a, b = (d.s + d.t * 0.8) / k, (d.s - d.t * 0.8) / k
        q = np.minimum(np.abs(np.mod(a + 0.10 * np.sin(b * 2.1), 1) - 0.5), np.abs(np.mod(b + 0.10 * np.sin(a * 1.7), 1) - 0.5))
        knot = np.hypot(np.abs(np.mod(a, 1) - 0.5), np.abs(np.mod(b, 1) - 0.5))
        d.h += step(0.10, 0.0, q) * 0.003 + step(0.20, 0.05, knot) * 0.002
        hole = step(0.55, 0.62, P.noise(d.at, 0.075, 975, 2))
        d.alpha = np.minimum(d.alpha, np.clip(step(0.105, 0.075, q) + step(0.21, 0.17, knot), 0, 1) * (1 - hole)).astype(np.float32)
        P.torn(d, 0.10, 0.05, sides='B')
    f.add('robe', lambda u, v: A.HIPS(lerp(0.30, 2.5, u), np.maximum(lerp(0.0, -0.52, v) + A.ROBE, -0.40), 0.075 + 0.055 * v + 0.008 * np.sin(9 * u + 3 * v)) * (1, 1, 0) + np.stack([0 * u, 0 * u, lerp(-0.06 - 0.10 * u, -0.52 - 0.06 * np.sin(5 * u), v)], -1), net, share=0.9, fine=0.8, second=('robe_l', lambda p: step(-0.02, -0.26, p[..., 2]) * 0.85))
    for i, (a, l) in enumerate(((0.45, 0.46), (-0.40, 0.56), (-1.25, 0.50), (1.55, 0.58), (2.6, 0.52), (-2.5, 0.60))):
        s, c = math.sin(a), math.cos(a)
        j = 'robe_l' if s > 0 else 'robe_r'
        kelp(f, 'robe', [(s * 0.215, -c * 0.180, -0.040), (s * 0.250, -c * 0.225, -0.04 - l * 0.4), (s * 0.262, -c * 0.240, -0.04 - l * 0.75), (s * 0.275, -c * 0.245, -0.04 - l)], 0.085, (s, -c, 0.05), 50 + i, small=i > 3).second = (j, lambda p: step(-0.02, -0.26, p[..., 2]) * 0.8)

    # ---- legs
    A.trousers(f, scales(0.026, seed=8), off=0.004, folds=0.0, share=0.8)
    A.cuisse(f, bronze(0.55, 0.34, lambda d: (P.flutes(d, d.s - d.wide / 2, 0.050, 0.0055), P.border(d, 0.013, 0.0025, 'LRTB', 'gold', 'waves', tone=0.42)), roll=0, seed=14), off=0.018)
    A.poleyn(f, bronze(0.45, 0.40, roll=0.004, sides='B', seed=15), 1.12)
    A.greave(f, bronze(0.52, 0.36, lambda d: (P.flutes(d, d.s, 0.040, 0.0045), P.border(d, 0.013, 0.0025, 'TB', 'gold', 'waves', tone=0.42)), roll=0, seed=16), off=0.014)
    fin(f, 'shin_r', 'shin_l', (-0.020, 0.080, -0.090), (-0.012, 0.050, -0.390), (-0.25, 0.95, 0.30), (0.120, 0.115, 0.095, 0.070, 0.040), 2)
    foot(f, scales(0.020, (0.044, 0.090, 0.086), seed=9), (0.085, 0.095, 0.075), b=1.12, toes=3, wide=1.35, long=1.10, fine=0.9)
    crust(f, 'shin_r', heap(6, (0.045, -0.050, -0.220), (0.6, -0.8, 0), 0.028, 1.1, 11), small=True)

    trident(f)
    return f


def webbed(d):
    d.lay('leather', colour=(0.040, 0.078, 0.076), tile=0.3)
    d.h += P.noise(d.at, 0.010, 977, 2) * 0.0008 - np.exp(-((np.mod(d.v * 2.9 + 0.06, 1) - 0.5) / 0.13) ** 2) * 0.0012
    d.lay('bone', step(0.86, 0.90, d.v), colour=(0.10, 0.11, 0.085), old=0.8)


def fin(f, joint, mirror, a, b, out, longs, seed=0):
    """A fin from a to b: bones that stand out of the limb with skin between them."""
    a, b, o = np.asarray(a, float), np.asarray(b, float), unit(np.asarray(out, float))
    n = len(longs)
    k = curve([(i / (n - 1), l, 0) for i, l in enumerate(longs)])

    def g(u, v):
        long = np.interp(np.asarray(u, float), np.linspace(0, 1, n), longs)
        base = a + (b - a) * np.asarray(u, float)[..., None]
        lean = unit(o + np.array([0, 0, 1.0]) * 0.25)
        return base + (lean * (np.asarray(v, float) * long)[..., None]) + np.array([1.0, 0, 0]) * (0.006 * np.sin(np.asarray(u, float) * PI * (n - 1) * 2))[..., None]

    def web(d):
        q = np.abs(np.mod(d.u * (n - 1) + 0.5, 1) - 0.5) * 2
        d.lay('leather', colour=(0.105, 0.052, 0.040), tile=0.4)
        d.lay('leather', step(0.15, 0.75, d.v) * 0.7, colour=(0.180, 0.066, 0.046), tile=0.4)
        d.h += P.noise(np.stack([d.s, d.t * 0.2, 0 * d.s], -1), 0.012, 981 + seed, 2) * 0.0010
        # Between two bones its edge hangs back, and it is torn.
        cut = 1 - 0.30 * np.sin(q * PI / 2) ** 1.2 - 0.12 * np.maximum(0, P.noise(np.stack([d.s, 0 * d.s, 0 * d.s + seed], -1), 0.02, 983, 2))
        d.alpha = np.minimum(d.alpha, step(0.01, -0.01, d.v - cut)).astype(np.float32)
    f.add(joint, g, web, face=(1, 0, 0), mirror=mirror, share=0.9, fine=0.75)
    lean = unit(o + np.array([0, 0, 1.0]) * 0.25)
    for i, l in enumerate(longs):
        p = a + (b - a) * i / (n - 1)
        f.add(joint, swept([p - lean * 0.02, p + lean * l * 0.5, p + lean * l * 1.10], soft((0, 0.0090), (0.5, 0.0058), (1, 0.0010)), up=(1, 0, 0), tips=(0.02, 0.02)), nacre((0.36, 0.33, 0.26), (0.16, 0.07, 0.05), seed=seed), closed=True, mirror=mirror, share=0.6, fine=0.5, small=i in (1, 3))


def _aim(z, k=1.0):
    x = unit(np.cross(z, (0.31, 0.77, 0.2)))
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2] = x * k, np.cross(z, x) * k, np.asarray(z) * k
    return m


def _front(loft, x, z, off=0.0):
    """How far in front the skin of a loft is at a place that is seen from there."""
    t = np.linspace(-1.5, 1.5, 241)
    p = loft(t, np.full(241, z), off)
    return float(np.interp(x, p[:, 0], p[:, 1]))


def trident(f):
    """Half a trident, half an anchor."""
    metal = bronze(0.42, 0.42, seed=17)

    def shaft(d):
        d.lay('wood', colour=(0.070, 0.055, 0.042), rings=1.4)
        d.h += P.noise(np.stack([d.s, d.t * 0.12, 0 * d.s], -1), 0.012, 991, 3) * 0.0020
        d.lay('moss', step(0.2, 0.6, P.noise(d.at, 0.09, 993, 3)) * 0.7, colour=(0.034, 0.052, 0.028))
        lime(d, step(0.38, 0.55, P.noise(d.at, 0.05, 995, 3)) * 0.7)
    f.add('weapon', swept([(0, 0, -1.02), (0.004, 0, -0.4), (-0.004, 0, 0.3), (0, 0, 1.06)], 0.0215, up=(0, 1, 0), tips=(0.01, 0.0)), shaft, closed=True, share=0.7, fine=0.7)
    for z, h in ((0.985, 0.070), (0.86, 0.030), (0.11, 0.026), (-0.11, 0.026), (-0.60, 0.030), (-0.98, 0.055)):
        f.add('weapon', P.turned([(0.020, z + h), (0.031, z + h * 0.8), (0.034, z), (0.031, z - h * 0.8), (0.020, z - h)]), metal, closed=True, share=0.7, fine=0.6, small=abs(z) < 0.2)
    rope(f, 'weapon', [(0.0275 * math.sin(a), -0.0275 * math.cos(a), 0.085 - 0.170 * i / 40) for i, a in enumerate(np.linspace(0, 2 * PI * 5, 41))], 0.0085, colour=(0.170, 0.150, 0.095), fine=0.5, small=True)

    def blade(pts, wide, thick, seed=0):
        """A flat point along a line, with a ridge down its middle. The line lies in the plane x, z."""
        k = curve([(x, 0, z) for x, z in pts])

        def side(s):
            def g(u, v):
                t = np.asarray(v, float)
                p = k(t)[..., :3]
                d = unit(k(np.clip(t + 0.01, 0, 1))[..., :3] - k(np.clip(t - 0.01, 0, 1))[..., :3])
                x = np.stack([d[..., 2], 0 * t, -d[..., 0]], -1)
                q = (np.asarray(u, float) - 0.5) * 2
                return p + x * (q * wide(t))[..., None] + np.array([0, 1.0, 0]) * (s * thick(t) * (1 - np.abs(q)) ** 0.8)[..., None]
            return g

        def finish(d):
            metal(d)
            e = np.minimum(d.u, 1 - d.u)
            d.lay('gold', step(0.16, 0.03, e) * step(0.2, 0.4, d.v) * 0.85, tone=0.75, tint=(0.62, 0.45, 0.24))
        for s in (1, -1):
            f.add('weapon', side(s), finish, face=(0, s, 0), share=1.0, fine=0.95)
    thick = soft((0, 0.021), (0.6, 0.017), (1, 0.001))
    blade([(0, 1.04), (0, 1.30), (0, 1.52), (0, 1.80)], soft((0, 0.026), (0.45, 0.024), (0.62, 0.062), (1, 0.0005)), thick)
    for s in (-1, 1):
        blade([(s * 0.012, 1.055), (s * 0.110, 1.080), (s * 0.182, 1.180), (s * 0.190, 1.330), (s * 0.150, 1.610)], soft((0, 0.026), (0.55, 0.024), (0.70, 0.046), (1, 0.0005)), thick)
        blade([(s * 0.135, 1.115), (s * 0.235, 1.065), (s * 0.285, 0.960), (s * 0.262, 0.780)], soft((0, 0.021), (0.48, 0.021), (0.62, 0.050), (1, 0.0005)), thick)

    def pearl(d):
        d.lay('bone', colour=(0.44, 0.50, 0.47), old=0.0)
        d.lay('light', 0.65 + 0.35 * P.noise(d.at, 0.03, 997, 3), colour=SEA, power=1.05, veins=0.25)
    f.add('weapon', placed(P.dome((0.046, 0.046, 0.052), (0, PI)), at(0, 0, 1.135)), pearl, closed=True, share=0.9, fine=0.7)
    for s in (-1, 1):
        for y in (-1, 1):
            f.add('weapon', swept([(s * 0.020, y * 0.020, 1.055), (s * 0.052, y * 0.036, 1.110), (s * 0.044, y * 0.030, 1.175), (s * 0.014, y * 0.010, 1.215)], soft((0, 0.0115), (0.6, 0.0080), (1, 0.0030)), up=(0, 1, 0), tips=(0.02, 0.03)), metal, closed=True, share=0.6, fine=0.5, small=y > 0)
    crust(f, 'weapon', heap(5, (0.045, -0.026, 1.075), (0.2, -1, 0), 0.022, 0.9, 12) + heap(5, (-0.160, 0.022, 1.150), (-0.3, 1, 0), 0.022, 0.9, 13))
    for i, (x, l) in enumerate(((0.022, 0.52), (-0.026, 0.38), (0.004, 0.64))):
        y = 0.026 * (1 if i % 2 else -1)
        kelp(f, 'weapon', [(x, y, 0.93), (x * 2.8, y * 2.0, 0.93 - l * 0.35), (x * 1.4, y * 2.6, 0.93 - l * 0.7), (x * 3.0, y * 2.4, 0.93 - l)], 0.070, (0.3 * (-1) ** i, 1 if y > 0 else -1, 0), 60 + i, small=i == 1)


if __name__ == '__main__':
    write({'herald': herald}, sys.argv[1:])
