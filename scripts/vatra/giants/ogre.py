"""The stone breaker: a hump with arms on it. It has lived among rocks for so long that they have grown into its back.

python scripts/vatra/giants/ogre.py OUT_DIR ogre [--form]
"""
import sys

import numpy as np

from clay import PI, P, Giant, at, ball, boulder, box, cast, curve, draped, foot, girth, hull, join, lefts, lerp, less, limb, paw, placed, rights, rope, soft, spun, step, stone, swept, touch, write  # noqa: F401

import risen as R
from risen import group

BUILT = dict(hip=0.190, hipz=0.80, thigh=0.38, shin=0.37, waist=0.24, neck=0.36, sh=0.40, shz=0.30, ua=0.42, fa=0.46)
HIDE = (0.158, 0.126, 0.094)
SLATE = (0.150, 0.150, 0.146)
NAIL = (0.075, 0.062, 0.046)
UA = BUILT['ua']


def crag(colour=HIDE, crack=0.075, more=None, dry=1.0, dark=0.0):
    """Skin that has been out in every weather: grey where it is thick, furrowed like dry mud."""
    c = np.asarray(colour) * (1 - dark)

    def dress(d):
        q = d.at
        d.lay('skin', colour=c, rough=0.72, veins=0.25, second=c * (0.72, 0.62, 0.60))
        thick = step(-0.10, 0.45, P.noise(q, 0.16, 401, 3) + 0.55 * np.clip(d.n[..., 1] + 0.5 * d.n[..., 2], -1, 1) - 0.12) * dry
        d.lay('stone', thick * 0.75, colour=np.asarray((0.200, 0.182, 0.156)) * (1 - dark))
        d.h += P.noise(q, 0.050, 403, 3) * 0.0030 + P.noise(q, 0.011, 405, 2) * 0.0009
        # Only in places: at the back of the arms, over the shoulders, where it bends.
        old = thick * step(-0.22, 0.30, P.noise(q, 0.14, 408, 3) + 0.25 * thick)
        k = P.cells(q + 0.012 * np.stack([P.noise(q, 0.05, 407 + i, 2) for i in range(3)], -1), crack, 409)
        w = 0.0022 + 0.0028 * thick
        g = np.exp(-(k / w) ** 2) * (0.12 + 0.88 * old)
        d.h -= g * 0.0050
        d.lay('void', np.exp(-(k / (w * 0.6)) ** 2) * old * 0.5)
        # Warts.
        m = np.clip(P.noise(q, 0.030, 411, 2) - 0.42, 0, 1) * step(0.0, 0.3, P.noise(q, 0.20, 413, 2))
        d.h += m * 0.020
        if more:
            more(d)
    return dress


def grown(moss=0.8, crack=0.13, seed=0, colour=SLATE, near=None):
    """Rock that has grown out of it, with the moss of many years on top."""
    def dress(d):
        d.lay('stone', colour=colour, tile=0.7)
        q = d.at + seed * 0.61
        d.h += P.noise(q, 0.050, 421, 4) * 0.0040 + P.noise(q, 0.009, 423, 2) * 0.0009
        # It has split along its layers.
        a = q[..., 2] * 0.90 + 0.30 * q[..., 0] + 0.18 * q[..., 1] + 0.010 * P.noise(q, 0.09, 425, 2)
        lay = np.abs(np.mod(a / 0.036, 1) - 0.5) * 2
        where = step(-0.05, 0.35, P.noise(q, 0.15, 427, 2))
        d.h -= step(0.80, 1.0, lay) * where * 0.0036
        c = P.cells(q, crack, 40 + seed)
        k = np.exp(-(c / 0.0042) ** 2)
        d.h -= k * 0.0075
        d.lay('void', np.exp(-(c / 0.0026) ** 2) * 0.85)
        # Pale rings of lichen.
        r = P.noise(q, 0.055, 429, 2)
        ring = np.exp(-((r - 0.33) / 0.055) ** 2) * 0.55 + step(0.36, 0.55, r) * 0.30
        d.lay('stone', ring * step(-0.4, 0.4, d.n[..., 2]), colour=(0.36, 0.35, 0.27))
        g = step(0.30, 0.80, d.n[..., 2] + 0.60 * P.noise(q, 0.10, 431, 3) + moss - 0.70) * step(-0.25, 0.10, P.noise(q, 0.028, 433, 3) + 0.35 * (moss - 0.4))
        d.h += g * (0.0050 + 0.0045 * P.noise(q, 0.011, 435, 2))
        d.lay('moss', g, colour=(0.058, 0.074, 0.020))
    return dress


def torso(p):
    """In the space of the hips: the breast begins 0.24 above them."""
    t = ball(p, (0, 0.03, -0.01), (0.235, 0.190, 0.165))
    t = join(t, ball(p, (0.0, -0.055, 0.155), (0.265, 0.235, 0.205)), 0.08)
    t = join(t, ball(p, (0, 0.035, 0.410), (0.345, 0.235, 0.240)), 0.10)
    t = join(t, ball(p, (-0.03, 0.180, 0.600), (0.330, 0.235, 0.235)), 0.10)
    t = join(t, limb(p, (-0.385, 0.045, 0.555), (0.385, 0.045, 0.540), 0.140, 0.115), 0.09)
    t = join(t, ball(p, (-0.20, 0.140, 0.660), (0.215, 0.190, 0.185)), 0.07)
    for s, k in ((-1, 1.10), (1, 1.0)):
        # Breast, sides, the ropes of muscle down the back.
        t = join(t, ball(p, (s * 0.155, -0.165, 0.435), (0.165 * k, 0.095, 0.115)), 0.045)
        t = join(t, ball(p, (s * 0.275, 0.090, 0.370), (0.110 * k, 0.130, 0.200)), 0.06)
        t = join(t, limb(p, (s * 0.090, 0.190, 0.140), (s * 0.120, 0.300, 0.420), 0.065, 0.095), 0.06)
        t = join(t, limb(p, (s * 0.22, -0.02, 0.660), (s * 0.075, -0.110, 0.680), 0.105, 0.105), 0.06)
    return join(t, limb(p, (0, 0.02, 0.560), (0, -0.240, 0.590), 0.150, 0.110), 0.06)


#: The head hangs in front of the breast.
AHEAD = np.array([0.0, -0.250, 0.030])


def face(p):
    t = ball(p, (0, -0.075, 0.075), (0.122, 0.140, 0.112))
    t = join(t, limb(p, (0, 0.09, 0.0), (0, -0.05, 0.02), 0.120, 0.10), 0.05)
    # The lower jaw stands out farther than all the rest.
    t = join(t, ball(p, (0, -0.140, -0.052), (0.128, 0.115, 0.070)), 0.030)
    t = join(t, box(p, (0, -0.185, -0.060), (0.080, 0.045, 0.034), None, 0.03), 0.03)
    for s in (-1, 1):
        t = join(t, limb(p, (s * 0.012, -0.200, 0.096), (s * 0.100, -0.140, 0.112), 0.032, 0.030), 0.018)
        t = join(t, ball(p, (s * 0.086, -0.140, 0.022), (0.046, 0.046, 0.038)), 0.02)
        t = less(t, ball(p, (s * 0.052, -0.202, 0.060), (0.026, 0.026, 0.0165)), 0.014)
        t = join(t, ball(p, (s * 0.024, -0.222, 0.022), (0.020, 0.022, 0.018)), 0.012)
    t = join(t, limb(p, (0, -0.196, 0.080), (0, -0.224, 0.034), 0.022, 0.028), 0.014)
    t = less(t, box(p, (0, -0.250, -0.016), (0.090, 0.050, 0.004), spun(6, 0, 0), 0.003), 0.012)
    return t


def arm(k):
    """In the space of the upper arm. k: how thick."""
    def field(p):
        t = ball(p, (-0.010, 0.006, -0.020), (0.165 * k, 0.170 * k, 0.175 * k))
        t = join(t, limb(p, (0, 0, -0.06), (0, 0, -UA), 0.112 * k, 0.094 * k), 0.05)
        t = join(t, ball(p, (0, -0.062 * k, -0.220), (0.088 * k, 0.082 * k, 0.130)), 0.035)
        t = join(t, ball(p, (-0.012, 0.064 * k, -0.200), (0.090 * k, 0.076 * k, 0.150)), 0.035)
        t = join(t, ball(p, (0, 0.040 * k, -UA), (0.080 * k, 0.082 * k, 0.075 * k)), 0.035)
        t = join(t, ball(p, (-0.018 * k, -0.004, -UA - 0.145), (0.140 * k, 0.130 * k, 0.165)), 0.045)
        t = join(t, ball(p, (0.050 * k, -0.030 * k, -UA - 0.110), (0.080 * k, 0.085 * k, 0.120)), 0.035)
        return join(t, limb(p, (0, 0, -UA - 0.16), (0, 0, -UA - 0.455), 0.108 * k, 0.076 * k), 0.05)
    return field


def leg(p):
    t = ball(p, (0.0, 0.010, 0.020), (0.160, 0.170, 0.150))
    t = join(t, limb(p, (0, 0, -0.03), (0, -0.012, -0.36), 0.142, 0.098), 0.05)
    t = join(t, ball(p, (-0.020, -0.056, -0.150), (0.110, 0.095, 0.170)), 0.04)
    t = join(t, ball(p, (0, -0.040, -0.385), (0.084, 0.080, 0.076)), 0.03)
    t = join(t, ball(p, (0, 0.040, -0.510), (0.095, 0.100, 0.125)), 0.045)
    return join(t, limb(p, (0, 0.0, -0.40), (0, 0.004, -0.72), 0.086, 0.078), 0.04)


def ogre():
    f = Giant('ogre', 1408, (9000, 2000), BUILT, seed=201, pose=dict(hand_r=(-0.86, -0.16, 0.62), hand_l=(0.86, -0.16, 0.62), foot_r=(-0.30, 0, 0), foot_l=(0.30, 0, 0), elbow_r=(-0.3, 0.9, 0.0), elbow_l=(0.3, 0.9, 0.0)), far=0.40)
    f.tone = (0.82, 1.30, 0.08, 0.15)
    f.least = 0.42
    f.quality, f.small = (72, 52, 58), 384

    def trunk(d):
        x, y, z = (d.at[..., i] for i in range(3))
        front = step(0.02, -0.06, y)
        # Folds under the breast and over the belly, a navel, a seam of old scars.
        d.h -= np.exp(-((z - 0.330 - 0.9 * (np.abs(x) - 0.14) ** 2) / 0.012) ** 2) * front * step(0.30, 0.22, np.abs(x)) * 0.012
        for i, h in enumerate((0.255, 0.060)):
            d.h -= np.exp(-((z - h - 0.35 * x * x) / 0.010) ** 2) * front * step(0.26, 0.18, np.abs(x)) * 0.006
        d.h -= np.exp(-(x / 0.012) ** 2) * front * step(0.36, 0.42, z) * 0.007
        r = np.hypot(x, z - 0.135)
        d.h -= np.exp(-(r / 0.014) ** 2) * front * 0.012
        d.lay('void', np.exp(-(r / 0.010) ** 2) * front * 0.7)
        for i, (a, b, c) in enumerate(((0.10, 0.48, 0.9), (0.13, 0.45, 0.9), (0.16, 0.42, 0.9))):
            u, v = x - a - 0.5 * (z - b), z - b
            k = step(0.075, 0.060, np.abs(v)) * front
            d.h += (np.exp(-((np.abs(u) - 0.007) / 0.005) ** 2) * 0.0022 - np.exp(-(u / 0.004) ** 2) * 0.0035) * k
            d.lay('skin', np.exp(-(u / 0.008) ** 2) * k * 0.8, colour=(0.27, 0.13, 0.10))
    f.add('hips', cast(torso, (0, 0.03, 0.30), far=0.85, fine=(260, 260)), crag(more=trunk), closed=True, second=('waist', lambda p: step(0.02, 0.24, p[..., 2])), share=0.95, fine=1.6)

    there = at(*AHEAD)

    def features(d):
        x, y, z = (d.at[..., i] - AHEAD[i] for i in range(3))
        ax = np.abs(x)
        front = step(-0.10, -0.13, y)
        pit = np.sqrt(((ax - 0.052) / 0.028) ** 2 + ((z - 0.060) / 0.017) ** 2)
        d.lay('void', step(1.25, 0.8, pit) * front * 0.9)
        d.lay('light', step(0.0115, 0.0065, np.hypot(ax - 0.050, (z - 0.060) * 1.15)) * front, colour=(1.0, 0.62, 0.16), power=1.1)
        mouth = np.abs(z + 0.016 + 0.10 * (y + 0.25))
        d.lay('void', step(0.0075, 0.0035, mouth) * front * step(0.100, 0.088, ax) * 0.95)
        d.lay('void', step(1.1, 0.6, np.hypot((ax - 0.020) / 0.0095, (z - 0.012) / 0.0085)) * step(-0.205, -0.215, y) * 0.9)
        # Furrows over the brow and beside the nose.
        for h in (0.150, 0.168):
            d.h -= np.exp(-((z - h + 0.12 * ax) / 0.0045) ** 2) * front * step(0.09, 0.06, ax) * 0.0030
        d.h -= np.exp(-((ax - 0.050 + 0.5 * (z - 0.02)) / 0.004) ** 2) * front * step(-0.02, 0.0, z) * step(0.045, 0.03, z) * 0.0035
        d.lay('stone', step(0.10, 0.16, z + 0.3 * (y + 0.12) + 0.03 * P.noise(d.at, 0.04, 77, 2)) * 0.9, colour=(0.19, 0.18, 0.165))
    f.add('head', placed(cast(face, (0, -0.085, 0.022), far=0.36, fine=(260, 230)), there), crag(crack=0.045, more=features), closed=True, share=1.5, fine=1.5)
    ivory = lambda d: (d.lay('bone', colour=(0.46, 0.38, 0.24), old=0.9), d.lay('void', step(0.10, 0.0, d.v) * 0.7), setattr(d, 'h', d.h + 0.0010 * np.sin(d.u * 2 * PI * 5)))
    f.add('head', placed(swept([(-0.066, -0.205, -0.045), (-0.080, -0.234, -0.010), (-0.086, -0.238, 0.034), (-0.076, -0.226, 0.082)], soft((0, 0.021), (0.4, 0.0185), (1, 0.003)), up=(0, 1, 0), tips=(0.05, 0.06)), there), ivory, closed=True, share=1.0, fine=0.8)
    # The other one is broken off.
    f.add('head', placed(swept([(0.066, -0.205, -0.045), (0.080, -0.234, -0.014), (0.085, -0.238, 0.016)], soft((0, 0.021), (0.8, 0.0185), (1, 0.013)), up=(0, 1, 0), tips=(0.05, 0.03)), there), ivory, closed=True, share=1.0, fine=0.7)
    f.add('head', P.dome((0.0095, 0.0085, 0.017), (0, PI * 0.55), power=2.4), ivory, closed=True, copies=[there @ at(x, -0.226 + abs(x) * 0.25, -0.022, spun(-6, 0, 0), 1 - 5 * abs(x)) for x in (-0.034, -0.012, 0.011, 0.036)], small=True, share=0.7, fine=0.4)
    for s in (-1, 1):
        # Ears, long and torn.
        f.add('head', placed(swept([(s * 0.108, -0.050, 0.050), (s * 0.150, -0.020, 0.062), (s * 0.196, 0.030, 0.066), (s * 0.224, 0.075, 0.050)], soft((0, 0.020), (0.35, 0.034), (0.7, 0.024), (1, 0.004)), flat=0.30, up=(0, 0.5, 1), tips=(0.05, 0.05)), there), crag(crack=0.05, dark=0.1), closed=True, share=0.8, fine=0.7)
    stone(f, 'head', AHEAD + (0.010, -0.045, 0.165), (0.098, 0.105, 0.058), grown(0.75, 0.10, 21), seed=21, fine=0.9, turn=spun(-8, 5, 20))
    stone(f, 'head', AHEAD + (-0.060, 0.030, 0.150), (0.075, 0.080, 0.066), grown(0.75, 0.10, 22), seed=22, fine=0.7, turn=spun(10, -20, 0), small=True)

    # The right arm has done all the work.
    n = len(f.sheets)
    big = 1.30
    f.add('arm_r', hull(arm(big), [(0, 0, 0.03), (0, 0, -0.30), (0, 0, -0.60), (0, 0, -0.845)], far=0.32, fine=(150, 300), ends=(0.13, 0.05)), crag(), closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-UA + 0.085, -UA - 0.085, p[..., 2])), share=0.95, fine=1.25)
    paw(f, crag(crack=0.055, dark=0.12), NAIL, b=2.75, fine=1.0, turn=35)
    rights(f, n)
    n = len(f.sheets)
    f.add('arm_r', hull(arm(0.80), [(0, 0, 0.03), (0, 0, -0.30), (0, 0, -0.60), (0, 0, -0.845)], far=0.32, fine=(150, 300), ends=(0.13, 0.05)), crag(), closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-UA + 0.07, -UA - 0.07, p[..., 2])), share=0.9, fine=1.15)
    paw(f, crag(crack=0.055, dark=0.12), NAIL, b=1.95, fine=0.9, turn=35)
    lefts(f, n)
    f.add('thigh_r', hull(leg, [(0, 0, 0.02), (0, 0, -0.30), (0, 0.01, -0.50), (0, 0.004, -0.69)], far=0.30, fine=(140, 260), ends=(0.14, 0.05)), crag(), closed=True, mirror='thigh_l', second=('knee_r', lambda p: step(-0.31, -0.46, p[..., 2])), share=0.8, fine=1.0)
    foot(f, crag(crack=0.055, dark=0.10), NAIL, b=1.90, wide=1.18)

    # Rocks out of its back. The breast space begins 0.24 above the hips.
    def out(mid, size, seed, joint='chest', moss=0.85, **kw):
        stone(f, joint, mid, size, grown(moss, 0.14, seed), seed=seed, **kw)
    out((-0.075, 0.330, 0.470), (0.185, 0.155, 0.175), 1, fine=1.2, turn=spun(-20, 8, 10))
    out((-0.285, 0.215, 0.500), (0.170, 0.170, 0.155), 2, fine=1.1, turn=spun(-10, -24, 0))
    out((0.170, 0.265, 0.420), (0.155, 0.145, 0.145), 3, fine=1.0, turn=spun(-20, 24, 20))
    out((0.050, 0.385, 0.270), (0.140, 0.110, 0.130), 4, fine=0.9, turn=spun(0, 0, 30))
    out((-0.200, 0.345, 0.270), (0.120, 0.105, 0.120), 5, fine=0.8, turn=spun(10, 0, -20))
    out((0.215, 0.300, 0.200), (0.095, 0.085, 0.100), 6, fine=0.7, small=True)
    # A jagged crest between the shoulders.
    out((-0.130, 0.215, 0.630), (0.085, 0.095, 0.150), 7, fine=0.8, turn=spun(-14, -16, 25), moss=0.6)
    out((0.040, 0.205, 0.600), (0.070, 0.080, 0.125), 8, fine=0.7, turn=spun(-14, 12, 0), moss=0.6)
    # Over the right shoulder, down the arm, and on the back of the hand.
    out((-0.115, 0.030, 0.060), (0.180, 0.190, 0.130), 9, joint='pad_r', fine=1.1, turn=spun(0, -30, 0))
    out((-0.135, 0.055, -0.130), (0.090, 0.130, 0.130), 10, joint='arm_r', fine=0.8, turn=spun(0, 12, 0))
    out((-0.115, 0.075, -0.120), (0.100, 0.115, 0.160), 11, joint='fore_r', fine=0.9, turn=spun(6, 8, 0), moss=0.5)
    out((-0.040, 0.135, -0.285), (0.100, 0.065, 0.100), 12, joint='fore_r', fine=0.7, moss=0.4)
    with group(f, 1):
        out((0.085, 0.030, 0.055), (0.120, 0.125, 0.085), 13, joint='pad_l', fine=0.8, turn=spun(0, 30, 0))

    # A rope around the belly, and what it has tied to it.
    slope = (0, -0.20, 1)
    for k in range(3):
        rope(f, 'hips', girth(torso, (0, 0.02, -0.010 - 0.042 * k), slope, 0.012, (0.02 * k, 2 * PI + 0.02 * k), 41), 0.0235, small=k == 2, share=0.7, fine=0.8)
    knot = torso_at(-0.020, 0.42)
    f.add('hips', placed(P.dome((0.050, 0.040, 0.046), (0, PI), power=2.4), at(*knot, spun(0, 20, 20))), twine(0.02), closed=True, share=0.7, fine=0.7)
    robe = np.array([0, 0, 0.10])

    def tied(a, drop, size, seed, z=-0.05, turn=None, off=0.02):
        p = torso_at(z, a)
        d = np.array([np.sin(a), -np.cos(a), 0])
        m = p + d * (size[1] * 0.55 + off) - (0, 0, drop + size[2]) - robe
        b = boulder(m, size, seed, turn=turn)
        stone(f, 'robe', m, size, grown(0.35, 0.12, seed), seed=seed, fine=0.8, turn=turn)
        top = m + (0, 0, size[2] * 1.0)
        for n in ((np.cos(a), np.sin(a), 0.15), (-np.sin(a) * 0.9, np.cos(a) * 0.9, 0.2), (0.15, 0.1, 1)):
            rope(f, 'robe', girth(b, m, n, 0.004, n=29), 0.0125, small=True, share=0.6, fine=0.5)
        rope(f, 'robe', [top - (0, 0, 0.02), top + d * 0.01 + (0, 0, 0.03), p - robe + (0, 0, 0.02)], 0.0145, share=0.6, fine=0.6, tips=(0.05, 0.05))
    tied(-1.25, 0.065, (0.115, 0.100, 0.120), 31, turn=spun(0, 10, 0))
    tied(1.45, 0.030, (0.140, 0.120, 0.130), 32, turn=spun(10, 0, 20))
    tied(2.75, 0.090, (0.105, 0.095, 0.105), 33)
    tied(-2.55, 0.020, (0.130, 0.110, 0.135), 34, turn=spun(0, -14, 0))
    # Hides in front, behind and over the thighs.
    front = lambda u, v: np.stack([(u - 0.5) * lerp(0.36, 0.26, v), -0.262 + 1.1 * ((u - 0.5) * 0.30) ** 2 + 0.030 * v + 0.014 * np.sin(u * 13 + 3 * v) * v, -0.130 - v * (0.33 + 0.03 * np.sin(u * 9))], -1)
    f.add('robe', front, pelt(1), free='LRB', thick=0.012, face=(0, -1, 0), share=0.8, fine=1.2)
    back = lambda u, v: np.stack([(0.5 - u) * lerp(0.50, 0.34, v), 0.262 - 1.0 * ((u - 0.5) * 0.45) ** 2 + 0.030 * v + 0.014 * np.sin(u * 12 + 2 * v) * v, -0.120 - v * (0.36 + 0.03 * np.sin(u * 8))], -1)
    f.add('robe', back, pelt(2), free='LRB', thick=0.012, face=(0, 1, 0), share=0.7, fine=1.0)
    with group(f, 2):
        f.add('thigh_r', draped(leg, (0, 0.0), 0.075, lambda u: -0.245 - 0.030 * np.sin(u * 11), -2.75, -0.15, lambda u, v: 0.014 + 0.018 * v + 0.007 * np.sin(u * 17 + 2 * v)), pelt(3), free='LRB', thick=0.010, mirror='thigh_l', share=0.65, fine=0.9)
        rope(f, 'thigh_r', girth(leg, (0, 0, -0.145), (0.15, 0, 1), 0.030, n=25), 0.0105, mirror='thigh_l', small=True, share=0.5, fine=0.5)
    # A rope wound around the left arm, and iron on the right one: somebody has kept it in a quarry once.
    n = len(f.sheets)
    rope(f, 'fore_r', girth(lambda p: arm(0.80)(p - (0, 0, UA)), (0, 0, -0.250), (0.06, 0.1, 1), 0.006, (0, 2 * PI * 4.4), 90, sag=lambda q: -0.0052 * q), 0.0135, mirror='fore_l', share=0.55, fine=0.55, tips=(0.004, 0.004))
    lefts(f, n)
    R.shackle(f, 'fore_r', -0.395, 0.112, 0.080, thick=0.020)
    with group(f, 3):
        for k in range(4):
            R.link(f, 'fore_r', at(-0.140 - 0.006 * k, 0.012, -0.420 - 0.058 * k, spun(0, 6, 90 * (k % 2))), 0.024, 0.0068)
    # What it throws. It lies under the ground as a crumb until the hands have torn it out, see animation/breeds/ogre.ts.
    f.add('s1', cast(boulder((0, 0, 0), (0.250, 0.210, 0.200), 51, soft_=0.026, chip=0.016), far=0.32, fine=(190, 150)), grown(0.6, 0.15, 51), closed=True, share=0.7, fine=1.2, copies=[at(0, 0, -0.03, size=0.04)])
    return f


def torso_at(z, a):
    d = np.array([[np.sin(a), -np.cos(a), 0.0]])
    return touch(torso, [[0, 0.02, z]], d)[0]


def twine(r):
    def dress(d):
        d.lay('cloth', colour=(0.155, 0.115, 0.062), dirty=0.9, fade=0.7)
        q = np.abs(np.mod((d.t * 1.2 + d.s) / (r * 1.3), 1) - 0.5) * 2
        d.h += r * 0.35 * (np.sqrt(np.clip(1 - q * q, 0, 1)) - 0.6)
        d.lay('void', step(0.86, 1.0, q) * 0.8)
    return dress


def pelt(seed):
    """The hide of something with long hair."""
    def dress(d):
        d.lay('hair', colour=(0.070, 0.044, 0.024))
        q = P.noise(np.stack([d.s * 5.5, d.t * 0.75, d.s * 0 + seed], -1), 0.045, 441, 3)
        d.h += q * 0.0075
        tuft = P.noise(np.stack([d.s * 2.2, d.t * 0.8, d.s * 0 + seed], -1), 0.06, 443, 2)
        d.lay('hair', step(0.05, 0.6, tuft) * 0.7, colour=(0.135, 0.092, 0.050))
        d.lay('void', step(0.25, 0.75, -q) * 0.5)
        P.torn(d, 0.085, 0.040, 0.0)
    return dress


if __name__ == '__main__':
    write({'ogre': ogre}, sys.argv[1:])
