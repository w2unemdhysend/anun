"""The dead one meets most, built like the heroes, but lighter.

python scripts/vatra/risen.py OUT_DIR NAME ...

Parts that not everybody has carry a number from 1 to 7 (`group`): the game leaves them out by who it is, see `lacks` in
stage/cast.ts.
"""
import contextlib
import math
import sys

import numpy as np

import armoury as A
import arms
import bodies as B
import garb as G
import plates as P
from armoury import CHEST, HIPS, chain, hide, plate, wool
from plates import PI, Figure, Loft, at, ball, cast, curve, join, lerp, less, limb, on, placed, ribbon, soft, spun, step, swept, unit

BONE = (0.56, 0.465, 0.325)
GRIM = (0.088, 0.066, 0.049)
COLD = (0.22, 0.62, 0.90)
IRON = dict(tone=0.15, polish=0.30, rust=1.0, wear=0.9)


@contextlib.contextmanager
def group(f, k):
    n = len(f.sheets)
    yield
    for q in f.sheets[n:]:
        q.group = k


def eaten(d, deep=0.03, size=0.045, sides='LRTB', holes=0.0):
    """Iron with its edges rusted away."""
    P.torn(d, deep, size, holes, sides)
    d.lay('steel', np.clip(d.frayed, 0, 1) * 0.9, tone=0.07, polish=0.05, rust=1.0)


# ---------------------------------------------------------------- bones

RIBS = Loft([(-0.06, 0.112, 0.080, 0.080, 2.1), (0.02, 0.134, 0.094, 0.092, 2.15), (0.10, 0.142, 0.100, 0.100, 2.2), (0.18, 0.136, 0.098, 0.100, 2.2), (0.25, 0.112, 0.086, 0.092, 2.1), (0.31, 0.074, 0.064, 0.076, 2.0), (0.36, 0.050, 0.050, 0.060, 2.0)])


def shank(f, joint, line, r, dress, lower=1.0, mirror=None, knob=2.0, **kw):
    """A long bone: a head at each end and a thin shaft."""
    radius = soft((0, 0.72 * knob), (0.045, knob), (0.095, 0.82 * knob), (0.17, 1.10), (0.5, 0.92), (0.80, 1.06), (0.905, 0.80 * knob * lower), (0.955, 0.98 * knob * lower), (1, 0.70 * knob * lower))

    def dents(d):
        dress(d)
        # Two cheeks at each end, and a line along the shaft.
        end = step(0.10, 0.03, np.minimum(d.v, 1 - d.v))
        d.h += end * 0.0030 * np.cos(2 * PI * d.u * 2)
        P.groove(d, (np.mod(d.u, 1) - 0.5) * d.wide, 0.004, 0.0012)
    f.add(joint, swept(line, lambda t: r * radius(t), up=(0, 1, 0), tips=(0.035, 0.035)), dents, closed=True, mirror=mirror, share=0.9, fine=0.75, **kw)


def skeleton(f, colour=BONE, old=0.95, missing=((3, 1), (5, -1)), feet=True, legs=True, hands=True):
    bone = G.bony(colour, old)

    def spine(d):
        bone(d)
        z = d.at[..., 2]
        q = np.mod(z / 0.036, 1)
        d.h += 0.0042 * (np.abs(q - 0.5) * 2) ** 2
        d.lay('void', np.exp(-((q - 0.5) / 0.12) ** 2) * 0.55)
    line = curve([(0, 0.046, -0.235), (0, 0.030, -0.13), (0, 0.052, 0.0), (0, 0.074, 0.13), (0, 0.062, 0.25), (0, 0.034, 0.34), (0, 0.022, 0.42)])
    f.add('hips', placed(swept(line, soft((0, 0.028), (0.35, 0.025), (0.7, 0.021), (1, 0.018)), up=(1, 0, 0)), at(0, 0, 0.20)), spine, closed=True, share=0.9, fine=0.9, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])))
    thorn = []
    for k in range(12):
        z = -0.17 + 0.042 * k
        t = np.linspace(0, 1, 60)
        y = float(line(t[np.argmin(np.abs(line(t)[:, 2] - z))])[1])
        thorn.append(at(0, y + 0.030, z - 0.004, spun(-118, 0, 0), 1 - 0.022 * k))
    f.add('chest', placed(P.dome((0.0055, 0.0095, 0.036), (0, PI * 0.6), power=2.4), np.eye(4)), bone, closed=True, copies=thorn, small=True, fine=0.35, share=0.6)
    # Ribs: from the spine out, around, and down to the breastbone.
    for i in range(9):
        z0 = 0.305 - 0.038 * i
        loose = i > 6
        for s in (-1, 1):
            if (i, s) in missing:
                continue
            end = 1.55 if loose else 0.16
            if (i, -s) in missing:
                end = 1.05
            th = np.linspace(PI - 0.18, end, 9)
            k = (PI - 0.18 - th) / (PI - 0.18)
            fall = (0.030 + 0.010 * i) * np.sin(np.clip(k * 1.15, 0, 1) * PI / 2) * (1.55 - 0.05 * i)
            pts = RIBS(th * s, np.clip(z0 - fall + 0.012 * np.sin(k * PI), -0.06, 0.36), 0.0)
            f.add('chest', swept(pts, lambda t: 0.0078 * (1.12 - 0.30 * t), flat=1.45, up=(0, 0, 1), tips=(0.02, 0.05)), bone, closed=True, share=0.7, fine=0.62, small=i in (1, 5, 8))
    f.add('chest', swept([(0, -0.062, 0.318), (0, -0.082, 0.255), (0, -0.099, 0.17), (0, -0.103, 0.095), (0, -0.098, 0.060)], soft((0, 0.024), (0.2, 0.014), (0.6, 0.017), (0.85, 0.012), (1, 0.004)), flat=0.42, up=(0, 1, 0), tips=(0.06, 0.06)), bone, closed=True, share=0.9, fine=0.8)
    for s in (-1, 1):
        f.add('chest', swept([(s * 0.018, -0.060, 0.312), (s * 0.085, -0.062, 0.325), (s * 0.165, -0.020, 0.318), (s * 0.236, 0.006, 0.308)], soft((0, 0.0125), (0.2, 0.0080), (0.7, 0.0085), (1, 0.0140)), up=(0, 0, 1), tips=(0.06, 0.06)), bone, closed=True, share=0.8, fine=0.8)

        def blade(u, v, s=s):
            w = np.interp(v, [0, 0.2, 1], [0.105, 0.092, 0.012])
            x = s * (0.205 - 0.035 * v - (1 - u) * w)
            return np.stack([x, 0.082 + 0.030 * np.sin(np.clip(v * 1.2, 0, 1) * PI) - 0.10 * np.maximum(0, np.abs(x) - 0.12), 0.300 - 0.150 * v - 0.012 * u], -1)
        f.add('chest', blade, lambda d: (bone(d), P.ridge(d, d.t - 0.028, 0.006, 0.006)), free='LRTB', thick=0.006, face=(0, 1, 0), share=0.8, fine=0.7)
    # Hips: two bowls, the block between them, the bow in front.
    for s in (-1, 1):
        def wing(u, v, s=s):
            th = s * lerp(0.72, 2.75, u)
            top = 0.115 - 0.060 * (2 * u - 1) ** 2 + 0.010 * np.sin(u * 9)
            z = lerp(top, -0.030 + 0.02 * u, v)
            r = np.interp(v, [0, 0.5, 1], [1.0, 0.86, 0.60])
            return np.stack([0.150 * r * np.sin(th), 0.018 - 0.092 * r * np.cos(th), z], -1)
        f.add('hips', wing, lambda d: (bone(d), P.ridge(d, d.t - 0.006, 0.010, 0.004)), free='LRTB', thick=0.007, share=0.7, fine=0.7)
        f.add('hips', placed(P.dome((0.034, 0.034, 0.034), (0, PI)), at(s * 0.088, 0.0, -0.004)), bone, closed=True, share=0.6, fine=0.6)
    f.add('hips', swept([(-0.090, -0.020, -0.012), (-0.050, -0.062, -0.034), (0, -0.074, -0.044), (0.050, -0.062, -0.034), (0.090, -0.020, -0.012)], 0.0135, up=(0, 0, 1)), bone, closed=True, share=0.6, fine=0.6)
    f.add('hips', swept([(0, 0.080, 0.110), (0, 0.092, 0.040), (0, 0.082, -0.030), (0, 0.060, -0.070)], soft((0, 0.046), (0.5, 0.036), (1, 0.008)), flat=0.5, up=(0, 1, 0)), lambda d: (bone(d), P.groove(d, (np.mod(d.t / 0.030, 1) - 0.5) * 0.030, 0.003, 0.002)), closed=True, share=0.7, fine=0.7)
    m = 'arm_l'
    shank(f, 'arm_r', [(0.022, 0.004, 0.022), (0.002, 0, -0.022), (-0.004, 0.004, -0.15), (0, 0, -0.302)], 0.0132, bone, mirror=m, knob=2.25)
    f.add('fore_r', swept([(0, 0.016, 0.022), (0.004, 0.004, -0.03), (0.012, 0.002, -0.15), (0.012, 0, -0.262)], lambda t: 0.0092 * soft((0, 1.9), (0.10, 1.6), (0.25, 1.05), (0.7, 0.9), (0.93, 1.3), (1, 0.9))(t), up=(0, 1, 0), tips=(0.04, 0.04)), bone, closed=True, mirror='fore_l', share=0.8, fine=0.75)
    f.add('fore_r', swept([(-0.004, -0.008, 0.004), (-0.012, -0.006, -0.04), (-0.016, -0.002, -0.15), (-0.012, -0.002, -0.262)], lambda t: 0.0088 * soft((0, 1.4), (0.10, 1.1), (0.25, 0.95), (0.7, 1.05), (0.93, 1.75), (1, 1.2))(t), up=(0, 1, 0), tips=(0.04, 0.04)), bone, closed=True, mirror='fore_l', share=0.8, fine=0.75)

    def knuckles(d):
        bone(d)
        x = d.at[..., 0]
        q = np.abs(np.mod(x / 0.021 + 0.5, 1) - 0.5) * 2
        k = step(-0.012, -0.030, d.at[..., 2])
        d.h += k * 0.0040 * (1 - (1 - q) ** 2)
        d.lay('void', k * step(0.22, 0.02, np.abs(1 - q)) * 0)
        d.lay('void', k * step(0.86, 1.0, q) * 0.8)
    if hands:
        A.hand(f, knuckles, finger=lambda d: (bone(d), setattr(d, 'h', d.h - 0.0022 * np.exp(-((np.mod(d.v * 2.9, 1) - 0.5) / 0.16) ** 2))), big=0.86)
    if not legs:
        return bone
    shank(f, 'thigh_r', [(0.030, 0, 0.004), (0.006, 0, 0.012), (-0.016, 0, -0.030), (-0.008, -0.008, -0.20), (0, 0, -0.474)], 0.0155, bone, mirror='thigh_l', knob=1.80, lower=1.28)
    f.add('shin_r', placed(P.dome((0.020, 0.011, 0.024), (0, PI)), at(0, -0.038, 0.006)), bone, closed=True, mirror='shin_l', share=0.7, fine=0.5, small=True)
    shank(f, 'shin_r', [(0.002, 0, 0.004), (0.005, -0.002, -0.06), (0.006, -0.006, -0.22), (0.004, 0, -0.462)], 0.0150, bone, mirror='shin_l', knob=2.15, lower=0.86)
    f.add('shin_r', swept([(-0.030, 0.012, -0.030), (-0.027, 0.012, -0.12), (-0.022, 0.010, -0.30), (-0.026, 0.004, -0.468)], lambda t: 0.0070 * soft((0, 1.7), (0.12, 0.95), (0.8, 0.9), (0.94, 1.7), (1, 1.2))(t), up=(0, 1, 0), tips=(0.04, 0.04)), bone, closed=True, mirror='shin_l', share=0.7, fine=0.6, small=True)
    if feet:
        g = A._foot(0.92, -0.006)

        def toes(d):
            bone(d)
            y, x = d.at[..., 1], d.at[..., 0]
            q = np.abs(np.mod(x / (0.0165 - 0.05 * np.clip(y, -0.2, 0)) + 0.5, 1) - 0.5) * 2
            k = step(-0.02, -0.06, y) * step(-0.079, -0.070, d.at[..., 2])
            d.h += k * 0.0050 * (1 - q ** 3) - k * 0.0016 * np.exp(-((np.mod(y / 0.030, 1) - 0.5) / 0.14) ** 2)
            d.lay('void', k * step(0.80, 1.0, q) * 0.9)
            d.h += P.noise(d.at, 0.022, 9, 2) * 0.003 * (1 - k)

        def sole(u, v):
            y, a = lerp(0.0660, -0.1835, v), 2 * PI * u
            c = (g(y, a * 0) + g(y, a * 0 + PI) + g(y, a * 0 + PI / 2) + g(y, a * 0 - PI / 2)) / 4
            k = 1 - np.clip(v / 0.09, 0, 1)
            return c + (g(y, a) - c) * np.sqrt(np.maximum(0.0, 1 - k * k))[..., None] * np.interp(v, [0, 0.25, 0.45, 0.7, 1], [0.92, 0.80, 0.70, 0.95, 1.0])[..., None]
        f.add('foot_r', sole, toes, closed=True, mirror='foot_l', share=1.0, fine=1.1)
        # The block between shin and heel.
        f.add('foot_r', placed(P.dome((0.027, 0.036, 0.036), (0, PI), power=2.3), at(0, 0.004, -0.022)), bone, closed=True, mirror='foot_l', share=0.7, fine=0.7)
    return bone


#: For cloth on somebody who has no flesh.
THIN = Loft([(-0.40, 0.205, 0.160, 0.175, 2.1), (-0.20, 0.182, 0.142, 0.150, 2.1), (-0.10, 0.166, 0.128, 0.134, 2.1), (0.0, 0.152, 0.116, 0.122, 2.1), (0.08, 0.146, 0.104, 0.110, 2.1), (0.16, 0.120, 0.09, 0.10, 2.1)])


def rags(f, colour=GRIM, long=0.46, seed=2, deep=0.16, holes=0.34, off=0.006, spread=0.035, **kw):
    def worn(d):
        wool(colour, fade=0.8, dirty=1.0, low=0.5, creases=1.8)(d)
        P.torn(d, deep, 0.050, holes)
    A.skirt(f, worn, loft=THIN, long=long, off=off, folds=0.020, waves=7, seed=seed, spread=spread, share=0.7, fine=0.75, **kw)


def cord(f, joint, loft, z, off, colour=(0.075, 0.055, 0.035), r=0.0085, tilt=0.0, turns=1):
    for k in range(turns):
        p, _ = A.around(loft, z - 0.014 * k, off, 0, 2 * PI, 21, tilt=tilt)
        f.add(joint, swept(p, r, up=(0, 0, 1)), lambda d: (d.lay('cloth', colour=colour), setattr(d, 'h', d.h + np.sin(d.t / 0.0032 + d.u * 2 * PI * 2) * 0.0016)), closed=True, share=0.8, fine=0.6, small=True)


def rusty(f, long=0.80):
    """A sword that lay in the ground."""
    notch = ((0.22, 0.012, 1), (0.40, 0.018, 0), (0.55, 0.012, 1), (0.71, 0.020, 1), (0.84, 0.010, 0))

    def wide(t):
        w = np.interp(t, [0, 0.72, 0.93, 1.0], [0.028, 0.0245, 0.016, 0.002])
        a, b = w.copy(), w.copy()
        for q, deep, side in notch:
            k = deep * np.exp(-np.abs((t - q) / 0.014) ** 1.5)
            a, b = (a - k, b) if side else (a, b - k)
        return np.maximum(a, 0.001), np.maximum(b, 0.001)

    def iron(d):
        d.lay('steel', tone=0.17, polish=0.35, rust=1.0, wear=1.2)
        P.pitted(d, 2.2)
        P.groove(d, d.s - d.wide * 0.5, 0.008, 0.0022)
    k = curve([(0, 0, 0.075), (0, 0, 0.45), (0, 0, long + 0.05)])

    def g(sign):
        def h(u, v):
            t = np.clip(v, 0, 1)
            a, b = wide(t)
            q = np.interp(u, [0, 0.16, 0.5, 0.84, 1.0], [0.06, 0.7, 0.92, 0.7, 0.06])
            return k(t) + np.array([1.0, 0, 0]) * lerp(-a, b, u)[..., None] + np.array([0, 1.0, 0]) * (sign * 0.0062 * q)[..., None]
        return h
    for s in (1, -1):
        f.add('weapon', g(s), iron, face=(0, s, 0), share=1.2, fine=0.9)
    f.add('weapon', swept([(-0.104, 0, 0.090), (-0.05, 0, 0.074), (0, 0, 0.070), (0.05, 0, 0.074), (0.104, 0, 0.090)], soft((0, 0.013), (0.15, 0.0085), (0.5, 0.0125), (0.85, 0.0085), (1, 0.013)), flat=0.8, up=(0, 1, 0), tips=(0.05, 0.05)), plate(**IRON, roll=0), closed=True, share=1.0, fine=0.7)
    arms.grip(f, -0.090, 0.066, 0.0145, colour=(0.040, 0.026, 0.018), turns=10)
    f.add('weapon', placed(P.dome((0.021, 0.016, 0.021), (0, PI)), at(0, 0, -0.106)), plate(**IRON, roll=0), closed=True, fine=0.6)


def boards(f, r=0.275):
    """A round shield of planks in an iron rim, half of it rotten. On the forearm, its front to -y."""
    bite = ((0.24, 0.25, 0.105), (-0.29, -0.10, 0.060), (0.05, -0.30, 0.045))

    def disc(u, v):
        a, q = 2 * PI * u, r * v
        return np.stack([q * np.sin(a), -0.080 + 0.34 * q * q, -q * np.cos(a)], -1)

    def dress(d):
        x, z = d.at[..., 0], d.at[..., 2]
        q = np.hypot(x, z)
        i = np.floor(x / 0.078 + 0.5)
        d.s, d.t = z, x
        d.lay('wood', colour=(0.105, 0.066, 0.040), rings=1.5)
        d.h += P.noise(np.stack([x * 9, z * 0.7, x * 0 + i], -1), 0.06, 90, 4) * 0.0016 + 0.0008 * np.sin(i * 7)
        gap = np.abs(np.mod(x / 0.078 + 0.5, 1) - 0) * 0.078
        gap = np.minimum(gap, 0.078 - gap)
        d.h -= np.exp(-(gap / 0.0022) ** 2) * 0.004
        d.lay('void', np.exp(-(gap / 0.0018) ** 2) * 0.85)
        # Scars of old blows.
        for (a, b, c) in ((0.9, 0.05, 0.02), (-0.6, -0.08, 0.05), (2.4, 0.02, -0.11)):
            w = np.abs((x - b) * math.sin(a) + (z - c) * math.cos(a)) + np.maximum(0, np.hypot(x - b, z - c) - 0.09) * 0.5
            d.h -= np.exp(-(w / 0.0025) ** 2) * 0.003
        rim = step(r - 0.036, r - 0.033, q)
        d.h += rim * 0.0035
        d.lay('steel', rim, tone=0.11, polish=0.25, rust=1.0, wear=0.25)
        n = np.round(np.arctan2(x, z) / (2 * PI / 14)) * (2 * PI / 14)
        k = np.hypot(x - (r - 0.018) * np.sin(n), z - (r - 0.018) * np.cos(n))
        d.h += step(0.0075, 0.004, k) * 0.003
        out = np.full(x.shape, 9.0)
        for (a, b, c) in bite:
            out = np.minimum(out, np.hypot(x - a, z - b) - c)
        d.alpha = np.minimum(d.alpha, step(-0.002, 0.002, out + P.noise(np.stack([x * 4, z * 0.8, x * 0], -1), 0.03, 17, 3) * 0.020)).astype(np.float32)
    f.add('off', disc, dress, closed=True, thick=0.014, face=(0, -1, 0), share=0.85, fine=1.5)
    f.add('off', placed(P.dome((0.066, 0.066, 0.046), (0, PI / 2)), at(0, -0.080, 0, spun(90, 0, 0))), lambda d: (plate(**IRON, dent=2)(d), P.rivets(d, 0.010, 0.04, 0.005, 'B', 'steel')), closed=True, fine=0.8)


def cap(f, k=0.0):
    """An open helmet that has rusted on the skull."""
    bowl = Loft([(0.02, 0.092, 0.108, 0.120), (0.10, 0.092, 0.112, 0.130), (0.16, 0.088, 0.106, 0.127), (0.21, 0.070, 0.080, 0.102), (0.245, 0.036, 0.042, 0.054), (0.258, 0.0006, 0.0006, 0.0006)])
    f.add('head', on(bowl, 0, 2 * PI, 0.2579, lambda u: 0.142 - 0.075 * step(0.85, 1.6, np.abs(np.mod(2 * PI * u + PI, 2 * PI) - PI)), 0.006), lambda d: (plate(**IRON, dent=1.8, sides='B', rivet=(0.012, 0.032, 0.0036, 'steel'))(d), P.ridge(d, np.minimum(np.abs(d.s - d.wide / 2), np.minimum(d.s, d.wide - d.s)), 0.007, 0.004), eaten(d, 0.018, 0.05, 'B', 0.16)), closed=True, free='B', thick=0.0035, share=1.1, fine=0.9)
    f.add('head', ribbon([(0, -0.114, 0.158), (0, -0.127, 0.120), (0, -0.128, 0.082)], lambda t: 0.024 - 0.006 * t, (0, -1, 0)), plate(**IRON), free='LRTB', thick=0.004, face=(0, -1, 0), small=True, fine=0.6)


def lone_pauldron(f):
    """One shoulder still has its iron. On the left, where there is no mirror."""
    n = len(f.sheets)
    iron = lambda d: (plate(**IRON, dent=2, rivet=(0.012, 0.04, 0.0036, 'steel'))(d), P.ridge(d, d.s - d.wide / 2, 0.007, 0.005), eaten(d, 0.014, 0.05, 'LRB', 0.10))
    A.pad(f, iron, top=0.082, end=-0.052, off=lambda v: 0.022 + 0.012 * v, half=2.5, free='LRB', thick=0.004, fine=0.8)
    A.pad(f, iron, top=-0.026, end=-0.092, off=lambda v: 0.024 + 0.010 * v, half=2.3, free='LRB', thick=0.004, fine=0.7, small=True)
    for q in f.sheets[n:]:
        # Only the mirrored half stays.
        g = q.f
        q.f = lambda u, v, g=g: g(1 - u, v) * np.array([-1.0, 1, 1])
        q.joint, q.mirror = 'arm_l', None


def breastplate(f):
    body = Loft([(-0.10, 0.140, 0.112, 0.10, 2.2), (0.0, 0.156, 0.126, 0.11, 2.25), (0.10, 0.168, 0.134, 0.12, 2.3), (0.20, 0.160, 0.122, 0.13, 2.3), (0.30, 0.130, 0.09, 0.12, 2.2)])
    f.add('chest', on(body, -1.35, 1.35, lambda u: 0.285 - 0.06 * (2 * u - 1) ** 2 - 0.03 * np.cos(u * 2 * PI) ** 2, lambda u: -0.060 + 0.05 * (2 * u - 1) ** 2, 0.004), lambda d: (plate(**IRON, dent=2.4, rivet=(0.012, 0.04, 0.004, 'steel'))(d), P.ridge(d, d.s - d.wide / 2, 0.008, 0.005), eaten(d, 0.035, 0.07, 'LRTB', 0.30)), free='LRTB', thick=0.0035, share=0.9, fine=0.9)
    for s in (-1, 1):
        f.add('chest', ribbon([(s * 0.095, -0.108, 0.250), (s * 0.105, -0.060, 0.335), (s * 0.100, 0.030, 0.345), (s * 0.085, 0.100, 0.270)], 0.030, lambda p, t: unit(p - np.array([0, 0, 0.20]))), hide((0.045, 0.026, 0.016)), free='LR', thick=0.004, share=0.6, fine=0.6, small=True)


def shroud(f, colour=GRIM, seed=5, low=0.10, z0=0.392, deep=0.13):
    """What is left of a hood lies around the neck."""
    def worn(d):
        wool(colour, fade=0.8, dirty=0.9, low=0.2, creases=2.0)(d)
        P.torn(d, deep, 0.05, 0.34)
    loft = Loft([(0.0, 0.180, 0.130, 0.125, 2.2), (0.10, 0.198, 0.132, 0.130, 2.3), (0.20, 0.206, 0.120, 0.130, 2.4), (0.27, 0.200, 0.104, 0.118, 2.3), (0.33, 0.120, 0.086, 0.098, 2.1), (0.40, 0.078, 0.078, 0.084, 2.0)])
    A.mantle(f, worn, loft=loft, z0=z0, off=0.022, folds=0.012, seed=seed, low=lambda th: low - 0.03 * np.cos(3 * th), spread=0.020, waves=9)


def bones():
    f = Figure('bones', 1024, (7400, 1750), seed=61)
    f.quality, f.small = (74, 72, 66), 256
    skeleton(f)
    G.skull(f, BONE, eyes=COLD, old=0.95, open_=0.35, share=1.35, bright=1.2)
    rags(f)
    cord(f, 'hips', THIN, 0.030, 0.014, turns=2)
    rusty(f)
    boards(f)
    with group(f, 1):
        cap(f)
    with group(f, 2):
        lone_pauldron(f)
    with group(f, 3):
        breastplate(f)
    with group(f, 4):
        shroud(f)
    return f


def archer():
    f = Figure('archer', 1024, (7800, 1850), seed=71)
    f.quality, f.small = (74, 72, 66), 256
    pale = (0.50, 0.425, 0.310)
    skeleton(f, pale, missing=((4, 1), (6, -1)))
    G.skull(f, pale, eyes=COLD, old=0.95, open_=0.25, share=1.35, bright=1.2)
    brown, moss = (0.085, 0.064, 0.047), (0.056, 0.064, 0.045)
    rags(f, brown, long=0.40, seed=12)
    A.belt(f, 'hips', THIN, 0.025, 0.014, 0.036, colour=(0.045, 0.026, 0.017), stuff='steel', tilt=0.014)
    shroud(f, moss, 8, 0.12, deep=0.10)

    def worn(d):
        wool(moss, fade=0.8, dirty=1.0, low=0.6, creases=1.8)(d)
        P.torn(d, 0.16, 0.055, 0.34)
    A.cloak(f, worn, half=1.15, long=0.60, waves=7, seed=9, folds=0.030, spread=0.05, top=0.0, fine=0.8, share=0.7)
    G.hood(f, lambda d: (wool(moss, fade=0.8, dirty=0.5, low=0.0, creases=1.8)(d), P.torn(d, 0.022, 0.05, 0.10, 'LR')), 1.02, 0.026, 0.80, seed=5)
    arms.bow('dead-bow', f)
    # A quiver of raw hide with what is left in it.
    m = at(-0.045, 0.262, 0.120, spun(5, 26, 0))
    f.add('chest', placed(P.turned([(0.060, 0.215), (0.056, 0.20), (0.052, 0.0), (0.050, -0.22), (0.040, -0.245), (0.001, -0.25)]), m), lambda d: (hide((0.060, 0.034, 0.021))(d), P.torn(d, 0.018, 0.05, 0, 'T')), closed=True, free='T', thick=0.005, share=0.6, fine=0.7)
    for k in range(4):
        a = 1.7 * k
        x, y = 0.026 * math.cos(a), 0.026 * math.sin(a)
        f.add('chest', placed(swept([(x * 0.5, y * 0.5, -0.05), (x, y, 0.30 + 0.02 * (k % 2))], 0.0042), m), lambda d: d.lay('wood', colour=(0.10, 0.075, 0.05)), closed=True, share=0.4, fine=0.4, small=True)
        f.add('chest', placed(lambda u, v, x=x, y=y, k=k: np.stack([x + (u - 0.5) * 0.034 * math.cos(k), y + (u - 0.5) * 0.034 * math.sin(k), 0.215 + 0.095 * (1 - v) + 0.02 * np.abs(u - 0.5)], -1), m), lambda d: (d.lay('cloth', colour=(0.16, 0.13, 0.10)), P.torn(d, 0.006, 0.012, 0, 'LR')), thick=0.0016, share=0.5, fine=0.5, small=True)
    with group(f, 1):
        lone_pauldron(f)
    return f


# ---------------------------------------------------------------- the brute

ASHEN = (0.225, 0.218, 0.168)


def flesh(colour=ASHEN, more=None):
    """Grey skin over hard muscle, with old seams."""
    def dress(d):
        d.lay('skin', colour=colour, rough=0.58, veins=0.65, second=np.asarray(colour) * (0.80, 0.56, 0.58))
        d.h += P.noise(d.at, 0.030, 211, 3) * 0.0016 + P.noise(d.at, 0.007, 213, 2) * 0.0005
        if more:
            more(d)
    return dress


def seam(d, x, w, a, b):
    """A cut that somebody sewed up: x across, w along from a to b."""
    k = step(a, a + 0.01, w) * step(b, b - 0.01, w)
    d.h -= np.exp(-(x / 0.0030) ** 2) * k * 0.0034
    d.lay('void', np.exp(-(x / 0.0020) ** 2) * k * 0.8)
    q = np.abs(np.mod(w / 0.020, 1) - 0.5) * 0.020
    t = np.exp(-(q / 0.0020) ** 2) * step(0.014, 0.011, np.abs(x)) * k
    d.h += t * 0.0022
    d.lay('leather', t, colour=(0.035, 0.022, 0.015))


def barefoot(f, dress, big=1.1, toe=0.0205):
    g = A._foot(big, 0.0)

    def toes(d):
        dress(d)
        y, x = d.at[..., 1], d.at[..., 0]
        q = np.abs(np.mod(x / toe + 0.5, 1) - 0.5) * 2
        k = step(-0.115 * big, -0.135 * big, y)
        d.h -= k * step(0.80, 1.0, q) * 0.0060
        d.lay('void', k * step(0.86, 1.0, q) * 0.8)

    def f0(u, v):
        y, a = lerp(0.066 * big, -0.186 * big, v), 2 * PI * u
        c = (g(y, a * 0) + g(y, a * 0 + PI) + g(y, a * 0 + PI / 2) + g(y, a * 0 - PI / 2)) / 4
        k = 1 - np.clip(v / 0.09, 0, 1)
        e = np.clip((v - 0.93) / 0.07, 0, 1)
        return c + (g(y, a) - c) * (np.sqrt(np.maximum(0.0, 1 - k * k)) * np.sqrt(np.maximum(0.0, 1 - 0.85 * e * e)))[..., None]
    f.add('foot_r', f0, toes, closed=True, mirror='foot_l', share=0.9, fine=0.9)
    f.add('foot_r', placed(P.dome((0.036, 0.042, 0.088), (0, PI), power=2.1), at(0, 0.010, 0.022)), dress, closed=True, mirror='foot_l', share=0.7, fine=0.6)


def link(f, joint, m, r=0.021, thick=0.0048, long=1.45, mirror=None):
    a = np.linspace(0, 2 * PI, 13)
    f.add(joint, placed(swept(np.stack([r * np.sin(a), 0 * a, r * long * np.cos(a)], -1), thick, up=(0, 1, 0)), m), plate(**IRON, roll=0), closed=True, share=0.35, fine=0.35, small=True, mirror=mirror)


def shackle(f, joint, z, r, high=0.055, mirror=None, thick=0.012, y=0.0):
    ring = Loft([(-high / 2, r, r, r), (0, r + thick * 0.3, r + thick * 0.3, r + thick * 0.3), (high / 2, r, r, r)])
    f.add(joint, placed(on(ring, 0, 2 * PI, high / 2, -high / 2, thick * 0.5), at(0, y, z)), plate(**IRON, sides='TB', rivet=(0.012, 0.045, 0.0052, 'steel'), dent=1.6), closed=True, free='TB', thick=thick, mirror=mirror, share=0.9, fine=0.7)


def husk():
    f = Figure('husk', 1024, (9600, 2300), seed=81)
    f.quality, f.small = (76, 72, 66), 256

    def scars(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        front = step(0.0, -0.03, y)
        # Belly and breast: what lies under the skin.
        d.h -= np.exp(-(x / 0.010) ** 2) * step(0.12, 0.18, z) * step(0.44, 0.40, z) * front * 0.0045
        d.h -= np.exp(-((z - 0.300 - 0.30 * x * x) / 0.012) ** 2) * front * step(0.19, 0.15, np.abs(x)) * 0.0040
        d.h -= np.exp(-(x / 0.014) ** 2) * step(0.0, 0.05, y) * 0.0060
        k = front > 0.5
        w = x * 0.86 + (z - 0.19) * 0.50
        q = -x * 0.50 + (z - 0.19) * 0.86
        seam(d, np.where(k, w, 9.0), q, -0.10, 0.13)

    def torso(p):
        t = ball(p, (0, 0.012, 0.345), (0.232, 0.172, 0.215))
        t = join(t, ball(p, (0, -0.036, 0.120), (0.205, 0.178, 0.165)), 0.10)
        t = join(t, ball(p, (0, 0.010, 0.000), (0.190, 0.150, 0.130)), 0.08)
        t = join(t, limb(p, (-0.205, 0.008, 0.478), (0.205, 0.008, 0.478), 0.082), 0.09)
        t = join(t, ball(p, (0, 0.092, 0.440), (0.175, 0.110, 0.130)), 0.08)
        for s in (-1, 1):
            t = join(t, ball(p, (s * 0.098, -0.112, 0.385), (0.108, 0.066, 0.078)), 0.05)
            t = join(t, ball(p, (s * 0.150, 0.086, 0.330), (0.085, 0.075, 0.140)), 0.06)
            t = join(t, limb(p, (s * 0.150, 0.030, 0.520), (s * 0.040, 0.000, 0.595), 0.050, 0.062), 0.06)
        t = join(t, limb(p, (0, 0.010, 0.500), (0, -0.030, 0.640), 0.088, 0.070), 0.06)
        return t + 0.0022 * np.sin(p[..., 2] * 62) * np.exp(-((np.abs(p[..., 0]) - 0.175) / 0.045) ** 2) * (p[..., 2] < 0.36)
    f.add('hips', cast(torso, (0, 0, 0.27), far=0.62, fine=(220, 200)), flesh(more=scars), closed=True, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])), share=1.0, fine=1.3)
    arm = swept([(0.080, 0.004, 0.010), (0.010, 0.003, 0.012), (-0.010, 0.0, -0.13), (0, 0.006, -0.29), (0, 0, -0.41), (0, 0, -0.585)], lambda t: soft((0, 0.060), (0.12, 0.093), (0.24, 0.092), (0.38, 0.078), (0.52, 0.060), (0.64, 0.074), (0.82, 0.056), (1, 0.047))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    f.add('arm_r', arm, flesh(more=lambda d: seam(d, d.at[..., 0] + 0.6 * (d.at[..., 2] + 0.14), np.where(d.at[..., 1] < 0, d.at[..., 2], 9.0), -0.20, -0.08)), closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-0.235, -0.345, p[..., 2])), share=0.95, fine=1.0)
    leg = swept([(0, 0, 0.070), (0, 0, 0.0), (0, -0.006, -0.20), (0, -0.004, -0.43), (0, 0.016, -0.58), (0, 0.006, -0.850)], lambda t: soft((0, 0.085), (0.10, 0.108), (0.28, 0.100), (0.46, 0.074), (0.54, 0.066), (0.66, 0.078), (0.85, 0.054), (1, 0.047))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    f.add('thigh_r', leg, flesh(), closed=True, mirror='thigh_l', second=('knee_r', lambda p: step(-0.375, -0.505, p[..., 2])), share=0.8, fine=0.9)
    A.hand(f, flesh(np.asarray(ASHEN) * 0.92), finger=flesh(np.asarray(ASHEN) * 0.88), big=1.68)
    barefoot(f, flesh(np.asarray(ASHEN) * 0.80), 1.16)
    G.face(f, ASHEN, thin=0.55, brows=(0.05, 0.045, 0.035), glow=COLD, share=1.2)
    # What binds him.
    neck = Loft([(-0.05, 0.128, 0.118, 0.128), (0.05, 0.112, 0.104, 0.112)])
    f.add('chest', placed(on(neck, 0, 2 * PI, 0.040, -0.034, 0.010), at(0, -0.012, 0.345, spun(9, 0, 0))), plate(**IRON, sides='TB', rivet=(0.018, 0.055, 0.0070, 'steel'), dent=2), closed=True, free='TB', thick=0.015, share=1.0, fine=0.9)
    shackle(f, 'fore_r', -0.225, 0.058, 0.070, 'fore_l')
    shackle(f, 'shin_r', -0.350, 0.062, 0.065, 'shin_l', y=0.006)
    for k in range(4):
        link(f, 'chest', at(0.030 + 0.004 * k, -0.150 - 0.006 * (k > 1), 0.296 - 0.047 * k, spun(6, 0, 90 * (k % 2) + 12)), 0.019)
        link(f, 'fore_r', at(-0.066, 0.004, -0.262 - 0.045 * k, spun(0, 4, 90 * (k % 2))), 0.018)
    big = Loft([(-0.40, 0.250, 0.200, 0.215, 2.1), (-0.20, 0.232, 0.190, 0.200, 2.1), (-0.10, 0.216, 0.180, 0.186, 2.1), (0.0, 0.206, 0.176, 0.172, 2.1), (0.08, 0.204, 0.180, 0.164, 2.1), (0.16, 0.20, 0.18, 0.16, 2.1)])

    def worn(d):
        wool((0.046, 0.032, 0.023), fade=0.8, dirty=1.0, low=0.6, creases=1.8)(d)
        P.torn(d, 0.15, 0.055, 0.30)
    A.skirt(f, worn, loft=big, long=0.44, off=0.010, folds=0.020, waves=8, seed=14, spread=0.035, share=0.7, fine=0.8)
    cord(f, 'hips', big, 0.035, 0.024, r=0.0135, turns=2)
    with group(f, 1):
        # A bucket of iron, hammered shut over the head.
        b = Loft([(-0.050, 0.112, 0.120, 0.112, 2.3), (0.05, 0.116, 0.130, 0.122, 2.4), (0.16, 0.112, 0.126, 0.122, 2.4), (0.225, 0.098, 0.108, 0.106, 2.3), (0.252, 0.070, 0.074, 0.074, 2.1), (0.262, 0.0006, 0.0006, 0.0006)])

        def bucket(d):
            plate(**IRON, dent=2.6, sides='B', rivet=(0.014, 0.045, 0.0055, 'steel'))(d)
            x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
            front = step(-0.02, -0.05, y)
            for e in (0.0, 0.5):
                w = (np.mod(d.u + 0.25 + e + 0.5, 1) - 0.5) * d.wide
                P.ridge(d, np.clip(np.abs(w) - 0.010, 0, 1), 0.004, 0.0030)
                q = np.hypot(w, np.mod(z / 0.040, 1) * 0.040 - 0.020)
                d.h += step(0.0062, 0.0040, q) * 0.0030
            for cx, cz, r in ((0.040, 0.128, 0.0165), (-0.041, 0.122, 0.0135)):
                q = np.hypot((x - cx), z - cz) + P.noise(d.at, 0.02, 71, 2) * 0.002
                d.h += np.exp(-((q - r - 0.006) / 0.004) ** 2) * front * 0.0035
                hole = step(r, r - 0.0015, q) * front
                d.lay('void', hole)
                d.lay('light', step(0.0098, 0.0070, np.hypot(x - cx * 0.95, z - cz + 0.001)) * front, colour=COLD, power=1.2)
            for k in range(-3, 4):
                q = np.maximum(np.abs(x - 0.0170 * k), np.abs(z - 0.022) - 0.028 + 0.0025 * abs(k))
                hole = step(0.0048, 0.0036, q) * front
                d.lay('void', hole)
                d.h -= hole * 0.004
        f.add('head', on(b, PI, 3 * PI, 0.2619, lambda u: -0.046 + 0.010 * np.cos(2 * PI * u * 3), 0.004), bucket, closed=True, free='B', thick=0.006, share=1.25, fine=1.0)
    with group(f, 2):
        # A plate bolted to one shoulder, and what broke off in his back.
        c = len(f.sheets)
        A.pad(f, lambda d: (plate(**IRON, dent=2.4, sides='LRB', rivet=(0.016, 0.050, 0.0062, 'steel'))(d), P.ridge(d, d.s - d.wide / 2, 0.009, 0.006)), top=0.112, end=-0.090, off=lambda v: 0.052 + 0.020 * v, half=2.5, free='LRB', thick=0.007, fine=1.0)
        for q in f.sheets[c:]:
            g = q.f
            q.f = lambda u, v, g=g: g(1 - u, v) * np.array([-1.0, 1, 1]) + np.array([0.012, 0, 0.012])
            q.joint, q.mirror = 'arm_l', None
        for k, (x, z, ax, az, long) in enumerate(((0.115, 0.250, -58, 24, 0.44), (-0.070, 0.175, -72, -18, 0.30), (-0.125, 0.285, -48, -30, 0.36))):
            m = at(x, 0.115, z, spun(ax, 0, az))
            f.add('chest', placed(swept([(0, 0, -0.02), (0, 0.004, long * 0.5), (0, 0, long)], 0.0088), m), lambda d: (d.lay('wood', colour=(0.085, 0.052, 0.030)), P.torn(d, 0.030, 0.012, 0, 'B')), closed=True, share=0.6, fine=0.5)
    with group(f, 3):
        # An iron belly on two chains.
        g = Loft([(-0.10, 0.215, 0.216, 0.17, 2.2), (0.0, 0.218, 0.226, 0.17, 2.2), (0.10, 0.222, 0.212, 0.17, 2.2)])
        f.add('hips', on(g, -0.95, 0.95, lambda u: 0.215 - 0.05 * (2 * u - 1) ** 2, lambda u: 0.030 + 0.06 * (2 * u - 1) ** 2, 0.012), lambda d: (plate(**IRON, dent=2.4, sides='LRTB', rivet=(0.016, 0.050, 0.0058, 'steel'))(d), P.ridge(d, d.s - d.wide / 2, 0.012, 0.006), eaten(d, 0.018, 0.06, 'B', 0.12)), free='LRTB', thick=0.006, share=0.9, fine=0.8, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])))
    return f


# ---------------------------------------------------------------- the black knight

def greatsword(f, wake=COLD):
    def black(d):
        d.lay('steel', tone=0.085, polish=0.55, rust=0.35, wear=1.5)
        P.pitted(d, 1.2)
        x = d.s - d.wide * 0.5
        P.groove(d, x, 0.012, 0.0030)
        k = step(0.10, 0.20, d.v) * step(0.80, 0.60, d.v) * step(-0.05, 0.25, P.noise(d.at, 0.09, 17, 2))
        d.lay('light', np.exp(-(x / 0.0032) ** 2) * k, colour=wake, power=0.75)
    k = curve([(0, 0, 0.085), (0, 0, 0.70), (0, 0, 1.30)])

    def half(sign):
        def g(u, v):
            t = np.clip(v, 0, 1)
            w = np.interp(t, [0, 0.05, 0.10, 0.62, 0.90, 1.0], [0.030, 0.052, 0.047, 0.042, 0.034, 0.002])
            # Teeth where it met other blades.
            for q, deep in ((0.31, 0.007), (0.47, 0.010), (0.66, 0.006)):
                w = w - deep * np.exp(-np.abs((t - q) / 0.007) ** 1.5) * (u > 0.5)
            q = np.interp(u, [0, 0.20, 0.42, 0.5, 0.58, 0.80, 1.0], [0.04, 0.62, 1.0, 0.96, 1.0, 0.62, 0.04])
            return k(t) + np.array([1.0, 0, 0]) * (lerp(-1, 1, u) * w)[..., None] + np.array([0, 1.0, 0]) * (sign * 0.0085 * q)[..., None]
        return g
    for s in (1, -1):
        f.add('weapon', half(s), black, face=(0, s, 0), share=1.0, fine=0.8)
    dark = plate(0.075, 0.45, 0.6, roll=0)
    for s in (-1, 1):
        f.add('weapon', swept([(0, 0, 0.070), (s * 0.07, 0, 0.074), (s * 0.135, 0, 0.098), (s * 0.165, 0, 0.140)], soft((0, 0.018), (0.5, 0.0125), (0.85, 0.012), (1, 0.002)), flat=0.8, up=(0, 1, 0), tips=(0.02, 0.02)), dark, closed=True, share=0.9, fine=0.7)
    f.add('weapon', placed(P.dome((0.030, 0.022, 0.030), (0, PI)), at(0, 0, 0.074)), lambda d: (dark(d), d.lay('light', step(0.011, 0.008, np.hypot(d.at[..., 0], d.at[..., 2] - 0.074)), colour=wake, power=0.8)), closed=True, fine=0.8)
    arms.grip(f, -0.235, 0.064, 0.0165, colour=(0.022, 0.017, 0.015), turns=20)
    f.add('weapon', placed(P.dome((0.026, 0.022, 0.026), (0, PI), power=1.6), at(0, 0, -0.255)), dark, closed=True, fine=0.6)


def knight():
    f = Figure('knight', 1536, (16500, 3600), seed=91)
    f.quality, f.small = (76, 72, 66), 256
    tone = dict(tone=0.070, polish=0.42, rust=0.62, wear=1.5)
    edge = dict(rivet=(0.012, 0.045, 0.0044, 'steel'), roll=0.0052, dent=1.7)
    dark, plain = plate(**tone, **edge), plate(**tone, roll=0.0030, dent=1.2)
    ragged = lambda deep=0.016: (lambda d: (dark(d), eaten(d, deep, 0.05, 'B', 0.05)))

    def broken(d):
        dark(d)
        P.ridge(d, d.s - d.wide / 2, 0.005, 0.004)
        x, z = d.at[..., 0], d.at[..., 2]
        arms.veins(d, COLD, 0.75, 0.085, 0.0030, 0.005, where=step(0.150, 0.045, np.hypot(x - 0.055, z - 0.165)) * step(-0.02, -0.05, d.at[..., 1]), seed=3, whole=0.25)
    coal = (0.020, 0.019, 0.021)
    A.trousers(f, wool((0.018, 0.016, 0.015), fade=0.4), 0.004)
    A.sleeve(f, chain(0.0125, 0.10, 0.7), off=0.010, folds=0.0025, end=-0.50)
    f.add('hips', on(HIPS, 0, 2 * PI, 0.20, 0.05, 0.010), chain(0.0125, 0.10, 0.7), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.6)

    def skirts(d):
        wool(coal, fade=0.6, dirty=0.8, low=0.4, creases=1.6)(d)
        P.torn(d, 0.13, 0.055, 0.16)
    A.skirt(f, skirts, long=0.70, off=0.010, folds=0.024, waves=7, seed=4, spread=0.055, share=0.65, fine=0.9)
    B.cuirass(f, broken, dark)
    B.faulds(f, ragged(0.012), 3, off=0.024)
    B.tassets(f, ragged(), 3, z=-0.045, drop=0.090, share=0.8)
    A.belt(f, 'hips', HIPS, 0.040, 0.044, 0.046, colour=(0.028, 0.018, 0.013), stuff='steel', tilt=0.010)
    B.gorget(f, plain, 3)
    A.pauldron(f, lambda d: (dark(d), P.ridge(d, d.s - d.wide / 2, 0.008, 0.005)), 3, 1.24, lame=ragged(0.012), tall=0.060)
    for s, j in ((-1, 'pad_r'), (1, 'pad_l')):
        for k, (y, z, l) in enumerate(((-0.060, 0.098, 0.090), (0.0, 0.112, 0.120), (0.060, 0.098, 0.090))):
            arms.spike(f, (s * 0.055, y, z), (s * (0.055 + l * 0.72), y * 1.25, z + l * 0.70), 0.0145, joint=j, small=k != 1, tone=0.10, bend=(s * 0.004, 0, -0.008))
    A.couter(f, dark, 1.08)
    A.vambrace(f, dark, 0.014, -0.050, -0.215)
    A.gauntlet(f, dark, plain)
    A.cuisse(f, dark)
    A.poleyn(f, lambda d: (dark(d), P.ridge(d, d.s - d.wide / 2, 0.006, 0.005)), 1.08)
    A.greave(f, dark)
    A.sabaton(f, plain, 1.05)
    A.boot(f, hide((0.018, 0.013, 0.011), sew=False))

    def torn_cloak(d):
        wool((0.017, 0.0165, 0.019), fade=0.7, dirty=0.9, low=0.6, creases=1.9)(d)
        P.torn(d, 0.26, 0.075, 0.24)
    A.cloak(f, torn_cloak, half=1.28, long=1.22, waves=8, seed=8, folds=0.044, spread=0.10, top=0.004, share=0.7)
    G.scarf(f, wool((0.017, 0.0165, 0.019), fade=0.6, creases=2), z=0.330, fat=0.040, turns=2, seed=3)
    # A tall helmet with a keel. What looks out of it is cold.
    b = Loft([(-0.045, 0.106, 0.128, 0.112, 2.2), (0.04, 0.112, 0.146, 0.122, 2.25), (0.12, 0.112, 0.146, 0.126, 2.3), (0.19, 0.106, 0.128, 0.120, 2.3), (0.245, 0.086, 0.096, 0.098, 2.2), (0.285, 0.050, 0.055, 0.058, 2.0), (0.304, 0.0006, 0.0006, 0.0006)], more=lambda th, z: 0.012 * np.exp(-np.abs(np.sin(th / 2)) / 0.055) * step(0.29, 0.22, z))

    def helm(d):
        plate(**tone, dent=1.8, sides='B', rivet=(0.012, 0.035, 0.0040, 'steel'))(d)
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        front = step(-0.02, -0.05, y)
        P.ridge(d, np.where(front > 0.5, x, 9.0), 0.0055, 0.0045)
        # The brow: a plate that comes down over the eyes.
        brow = z - (0.150 + 0.24 * np.abs(x))
        d.h += step(-0.001, 0.001, brow) * front * 0.0045
        eye = np.maximum(np.abs(z - (0.127 + 0.24 * np.abs(x))) - 0.0070, np.abs(np.abs(x) - 0.047) - 0.036)
        d.lay('void', step(0.0010, -0.0010, eye) * front)
        d.lay('light', step(0.0, -0.0045, np.maximum(np.abs(z - (0.127 + 0.24 * np.abs(x))) - 0.0062, np.abs(np.abs(x) - 0.043) - 0.026)) * front, colour=COLD, power=0.9)
        for i in range(4):
            for k in range(4):
                q = np.maximum(np.abs(np.abs(x) - 0.022 - 0.014 * i) - 0.0026, np.abs(z - 0.074 + 0.022 * k - 0.10 * np.abs(x)) - 0.0070)
                d.lay('void', step(0.0006, -0.0006, q) * front * (i + k < 6))
    f.add('head', on(b, PI, 3 * PI, 0.3038, lambda u: -0.040 - 0.018 * np.exp(-((u - 0.5) / 0.12) ** 2), 0.004), helm, closed=True, free='B', thick=0.005, share=1.3, fine=1.1)
    f.add('head', swept([(0, -0.118, 0.215), (0, -0.075, 0.292), (0, 0.0, 0.330), (0, 0.085, 0.288), (0, 0.118, 0.205)], soft((0, 0.002), (0.3, 0.017), (0.6, 0.020), (1, 0.002)), flat=0.32, up=(1, 0, 0), tips=(0.02, 0.02)), plain, closed=True, share=0.8, fine=0.8)
    with group(f, 1):
        for s in (-1, 1):
            f.add('head', swept([(s * 0.092, -0.006, 0.196), (s * 0.170, -0.006, 0.222), (s * 0.226, -0.020, 0.300), (s * 0.212, -0.052, 0.396), (s * 0.176, -0.082, 0.452)], soft((0, 0.031), (0.30, 0.026), (0.65, 0.016), (0.9, 0.007), (1, 0.001)), up=(0, 1, 0), tips=(0.01, 0.01)), A.horn(), closed=True, share=0.9, fine=0.9)
            f.add('head', placed(on(Loft([(-0.012, 0.036, 0.036, 0.036), (0.012, 0.031, 0.031, 0.031)]), 0, 2 * PI, 0.012, -0.012, 0.0), at(s * 0.106, -0.006, 0.199, spun(0, s * 72, 0))), plain, closed=True, free='TB', thick=0.004, fine=0.5, small=True)
    with group(f, 2):
        # Those who came before hang at the belt.
        for k, (x, y, z, a) in enumerate(((-0.205, -0.150, -0.060, -50), (-0.262, -0.010, -0.085, -95))):
            G.skull(f, (0.27, 0.215, 0.145), m=at(x, y, z - 0.03, spun(0, 0, a), 0.44), joint='hips', share=0.8, old=1.0, small=True)
            link(f, 'hips', at(x, y, z + 0.030, spun(0, 0, a)), 0.011, 0.0030)
    greatsword(f)
    return f


DEAD = dict(bones=bones, archer=archer, husk=husk, knight=knight)

if __name__ == '__main__':
    out = sys.argv[1]
    for n in sys.argv[2:]:
        DEAD[n]().write(out)
