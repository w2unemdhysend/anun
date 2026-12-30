"""Those of the dead who are no soldiers: what crawls, what lurks, what floats, and the guards of stone.

python scripts/vatra/haunts.py OUT_DIR NAME ...
"""
import math
import sys

import numpy as np

import armoury as A
import garb as G
import plates as P
import risen as R
from armoury import plate, wool
from plates import PI, Figure, Loft, at, ball, box, cast, curve, join, lerp, less, limb, on, placed, soft, spun, step, swept, unit
from risen import BONE, COLD, GRIM, IRON, group


def lefts(f, n):
    """What was added since the sheet n is worn on the left only."""
    for q in f.sheets[n:]:
        q.f, q.joint, q.mirror = (lambda g: lambda u, v: g(u, v) * np.array([-1.0, 1, 1]))(q.f), q.mirror, None


def longer(f, n, k, *joints):
    """Limbs of those who are built longer."""
    for q in f.sheets[n:]:
        if not joints or q.joint in joints:
            q.f = (lambda g: lambda u, v: g(u, v) * np.array([1, 1, k]))(q.f)
            if q.second:
                q.second = (q.second[0], (lambda h: lambda p: h(p * np.array([1, 1, 1 / k])))(q.second[1]))


def legless(f, n):
    """Skirts of those who float: no knee parts the halves, so the middle hangs straight down with them."""
    for q in f.sheets[n:]:
        if q.chain:
            q.chain = (lambda p: step(-0.02, -0.26, p[..., 2]) + step(-0.40, -0.62, p[..., 2]), q.chain[1])


def rights(f, n):
    for q in f.sheets[n:]:
        q.mirror = None


# ---------------------------------------------------------------- stone

def hewn(mid, half, cuts=(), edge=0.016, chip=0.010, seed=0, turn=None):
    """A block with corners knocked off. cuts: (where it looks, how far from the middle)."""
    m = np.asarray(mid, float)
    cut = [(np.asarray(n, float) / np.linalg.norm(n), d) for n, d in cuts]

    def field(p):
        t = box(p, m, half, turn, edge)
        for n, d in cut:
            t = -join(-t, -((p - m) @ n - d), edge)
        q = p + seed * 0.37
        # Broken corners, and nothing is quite straight.
        t = t + 0.0035 * P.noise(q, 0.11, 301, 3)
        return t + chip * np.maximum(0, P.noise(q, 0.085, 307, 2) - 0.12) * 2.6
    return field


def rock(moss=0.6, crack=0.16, lit=0.0, seed=0, carve=None, colour=(0.165, 0.158, 0.145), near=(0, 0, 0)):
    def dress(d):
        d.lay('stone', colour=colour)
        q = d.at + seed * 0.61
        d.h += P.noise(q, 0.045, 311, 4) * 0.0024 + P.noise(q, 0.008, 313, 2) * 0.0006
        # The strokes of the chisel.
        d.h += 0.0005 * np.sin((d.at[..., 2] + 0.6 * d.at[..., 0] + 0.003 * P.noise(q, 0.07, 315, 2)) / 0.0024) * step(0.05, 0.5, P.noise(q, 0.10, 317, 2))
        if carve:
            carve(d)
        if crack:
            c = P.cells(q, crack, 40 + seed)
            where = step(-0.12, 0.20, P.noise(q, 0.20, 319, 2))
            w = 0.0030 + 0.0040 * where
            k = np.exp(-(c / w) ** 2) * where
            d.h -= k * 0.0085
            d.lay('void', np.exp(-(c / (w * 0.6)) ** 2) * where * 0.9)
            if lit:
                far = np.sqrt(((d.at - np.asarray(near)) ** 2).sum(-1))
                d.lay('light', np.exp(-(c / 0.0034) ** 2) * where * step(lit, lit * 0.45, far), colour=COLD, power=0.75)
        if moss:
            g = step(0.30, 0.75, d.n[..., 2] + 0.55 * P.noise(q, 0.10, 321, 3) + moss - 0.62) * step(-0.25, 0.10, P.noise(q, 0.030, 323, 3) + 0.35 * (moss - 0.4))
            d.h += g * (0.0035 + 0.0030 * P.noise(q, 0.010, 325, 2))
            d.lay('moss', g)
    return dress


def bronze(d, k, high=0.0055, every=0.070, along=None, r=0.0075):
    """A band laid around the stone, k: 0 to 1 where it lies; along: metres along it, for its nails."""
    # Metal is smooth where the stone under it is not.
    d.h = d.h * (1 - 0.8 * k) + k * high
    d.lay('steel', k, tint=(1.0, 0.74, 0.42), tone=0.17, polish=0.35, rust=0.55, wear=0.55)
    d.lay('moss', k * step(0.15, 0.6, P.noise(d.at, 0.045, 331, 3)) * 0.55, colour=(0.050, 0.105, 0.080))
    if along is not None:
        x, across = along
        q = np.hypot((np.mod(x / every, 1) - 0.5) * every, across)
        b = np.clip(1 - (q / r) ** 2, 0, 1) ** 0.5
        d.h += b * 0.0045


def sentinel():
    f = Figure('sentinel', 1024, (12500, 2700), seed=91)
    f.quality, f.small = (74, 70, 64), 256

    def put(joint, mid, half, cuts, dress, far=None, fine=1.0, share=0.9, seed=0, edge=0.016, chip=0.010, mirror=None, turn=None, small=False):
        f.add(joint, cast(hewn(mid, half, cuts, edge, chip, seed, turn), mid, far=far or float(np.linalg.norm(half)) + 0.05, fine=(200, 170), turn=turn), dress, closed=True, share=share, fine=fine, mirror=mirror, small=small)

    # What holds the stones together.
    def core(d):
        d.lay('stone', colour=(0.045, 0.047, 0.050))
        c = P.cells(d.at, 0.050, 77)
        d.h -= np.exp(-(c / 0.004) ** 2) * 0.004
        d.lay('light', np.exp(-(c / 0.0042) ** 2), colour=COLD, power=0.8)
    f.add('hips', cast(lambda p: ball(p, (0, 0, 0.16), (0.125, 0.105, 0.15)), (0, 0, 0.16), far=0.3), core, closed=True, share=0.5, fine=0.6)
    for j, m, r in (('arm_r', 'arm_l', 0.075), ('fore_r', 'fore_l', 0.074), ('thigh_r', 'thigh_l', 0.090), ('shin_r', 'shin_l', 0.084), ('foot_r', 'foot_l', 0.066)):
        f.add(j, placed(P.dome((r, r, r), (0, PI)), at(0, 0.006, 0)), core, closed=True, mirror=m, share=0.45, fine=0.9)

    def chest(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        front = step(-0.08, -0.12, y)
        # A cuirass, cut by somebody who had seen one: breast, midrib, a sunken field with a ring in it.
        pec = z - (0.125 + 0.55 * np.maximum(0, 0.17 - np.abs(np.abs(x) - 0.15)) ** 2 * 6 - 0.10 * np.exp(-(x / 0.05) ** 2))
        d.h += step(-0.004, 0.006, pec) * front * 0.0130
        P.groove(d, np.where(front > 0.5, x, 9.0), 0.010, 0.0085)
        r = np.hypot(x, z - 0.196)
        d.h -= step(0.088, 0.082, r) * front * 0.0150
        d.h += np.exp(-((r - 0.094) / 0.008) ** 2) * front * 0.0080
        # A ring in three pieces around a slanting eye.
        turn = np.mod(np.arctan2(x, z - 0.196) + PI / 3, 2 * PI / 3) - PI / 3
        ring = step(0.0085, 0.0060, np.abs(r - 0.060)) * step(PI / 3 - 0.10, PI / 3 - 0.16, np.abs(turn))
        eye = step(1.05, 0.92, (np.abs(x) / 0.021) ** 1.3 + (np.abs(z - 0.196) / 0.036) ** 1.3)
        k = np.clip(ring + eye, 0, 1) * front
        d.h -= k * 0.006
        d.lay('light', k, colour=COLD, power=0.95)
        # A belt of cut leaves under the arms and around the back.
        w = (z - 0.075) / 0.020
        d.h += step(1.0, 0.85, np.abs(w)) * (0.004 + 0.004 * np.abs(np.sin((x + y) / 0.017 * PI / 2)) * (1 - np.abs(np.clip(w, -1, 1)))) * (1 - front * step(0.10, 0.09, np.abs(x)))
    put('chest', (0, 0.005, 0.185), (0.325, 0.185, 0.185), [((0.80, 0, -0.60), 0.215), ((-0.80, 0, -0.60), 0.215), ((0.42, 0, 0.91), 0.215), ((-0.42, 0, 0.91), 0.215), ((0, -0.80, -0.60), 0.190), ((0, -0.72, 0.70), 0.225), ((0, 0.80, -0.55), 0.185), ((0.6, -0.8, 0), 0.290), ((-0.6, -0.8, 0), 0.290)],
        rock(0.75, 0.20, 0.27, 1, chest, near=(0, -0.18, 0.18)), fine=1.6, share=1.15, chip=0.014)
    put('chest', (0.02, 0.165, 0.255), (0.215, 0.085, 0.135), [((0.6, 0.6, 0.5), 0.165), ((-0.6, 0.6, 0.5), 0.170), ((0, 0.7, -0.7), 0.130)], rock(0.95, 0.15, 0, 2), seed=3)

    def collar(d):
        rock(0.55, 0.13, 0, 3)(d)
        k = step(0.022, 0.019, np.abs(d.t - 0.030))
        bronze(d, k, along=(d.s, d.t - 0.030))
    neck = Loft([(-0.05, 0.215, 0.205, 0.175, 3.4), (0.03, 0.185, 0.180, 0.155, 3.4), (0.075, 0.172, 0.172, 0.148, 3.4)])
    f.add('chest', placed(on(neck, PI, 3 * PI, 0.075, -0.05, 0.010), at(0, -0.012, 0.335)), collar, closed=True, free='T', thick=0.040, share=0.9, fine=1.0)

    # A helm of stone with a stern brow over a long slit.
    def helm(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        front = step(-0.03, -0.06, y)
        P.ridge(d, np.where(front > 0.5, x, 9.0), 0.010, 0.009)
        brow = 0.138 + 0.22 * np.abs(x)
        eye = np.maximum(np.abs(z - brow) - 0.0125, np.abs(np.abs(x) - 0.052) - 0.040)
        d.h -= step(0.004, -0.003, eye) * front * 0.016
        d.lay('void', step(0.002, -0.002, eye) * front)
        d.lay('light', step(-0.002, -0.007, eye) * front, colour=COLD, power=1.35)
        d.h += np.exp(-((z - brow - 0.028) / 0.010) ** 2) * front * 0.013
        for i in range(3):
            q = np.maximum(np.abs(np.abs(x) - 0.026 - 0.021 * i) - 0.0050, np.abs(z - 0.055 - 0.004 * i) - 0.030 + 0.006 * i)
            d.h -= step(0.002, -0.002, q) * front * 0.011
            d.lay('void', step(0.001, -0.002, q) * front * 0.85)
        k = step(0.015, 0.012, np.abs(z - 0.205)) * (1 - 0.0 * front)
        bronze(d, k, 0.004)
    put('head', (0, -0.004, 0.125), (0.118, 0.140, 0.150), [((0.66, -0.75, 0), 0.142), ((-0.66, -0.75, 0), 0.142), ((0.62, 0, 0.78), 0.150), ((-0.62, 0, 0.78), 0.150), ((0, -0.66, 0.75), 0.162), ((0, 0.70, 0.71), 0.160), ((0, -0.70, -0.71), 0.170), ((0.7, 0.7, 0), 0.150), ((-0.7, 0.7, 0), 0.150)], rock(0.45, 0.13, 0, 4, helm), fine=1.5, share=1.4, chip=0.006, edge=0.012)
    with group(f, 1):
        put('head', (0, 0.012, 0.300), (0.019, 0.135, 0.066), [((0, -0.62, 0.78), 0.075), ((0, 0.75, 0.66), 0.085)], rock(0.4, 0.09, 0, 5), seed=5, edge=0.008, chip=0.008)

    # Shoulders: two slabs, the upper one held by bronze.
    def slab(d):
        rock(0.80, 0.17, 0, 6)(d)
        z = d.at[..., 2] + 0.35 * d.at[..., 0]
        k = step(0.021, 0.018, np.abs(z - 0.000)) * step(0.30, -0.10, d.n[..., 2] - 0.4)
        bronze(d, k, along=(d.at[..., 1] + 0.5 * d.at[..., 0], z - 0.0))
    put('pad_r', (-0.065, 0.004, 0.060), (0.175, 0.185, 0.105), [((-0.55, 0, 0.83), 0.120), ((-0.75, -0.66, 0), 0.190), ((-0.75, 0.66, 0), 0.190), ((0, -0.62, 0.78), 0.165), ((0, 0.62, 0.78), 0.165), ((-0.80, 0, -0.60), 0.170)], slab, mirror='pad_l', fine=1.15, seed=6, chip=0.016)
    put('arm_r', (-0.045, 0.004, -0.085), (0.130, 0.142, 0.062), [((-0.7, -0.7, 0), 0.150), ((-0.7, 0.7, 0), 0.150), ((-0.7, 0, -0.7), 0.115)], rock(0.6, 0.14, 0, 7), mirror='arm_l', fine=0.8, seed=7, chip=0.014)

    def bands(*zs, moss=0.5, seed=8, wide=0.020, carve=None, crack=0.15):
        def dress(d):
            rock(moss, crack, 0, seed, carve)(d)
            z = d.at[..., 2]
            a = np.arctan2(d.at[..., 0], -d.at[..., 1]) * 0.12
            for q in zs:
                bronze(d, step(wide, wide - 0.003, np.abs(z - q)), along=(a, z - q))
        return dress
    put('arm_r', (0, 0, -0.195), (0.088, 0.092, 0.072), [((0.7, 0.7, 0), 0.105), ((-0.7, 0.7, 0), 0.105), ((0.7, -0.7, 0), 0.105), ((-0.7, -0.7, 0), 0.105)], bands(-0.195, seed=8), mirror='arm_l', fine=0.7)

    # The right arm ends in a hammer, the left one in a fist.
    eight = lambda a, b=None: [((s, t, 0), a) for s in (0.7, -0.7) for t in (0.7, -0.7)] + ([((s, 0, -0.8), b) for s in (0.6, -0.6)] if b else [])
    n = len(f.sheets)
    put('fore_r', (0, 0, -0.135), (0.112, 0.118, 0.105), eight(0.132), bands(-0.075, -0.195, seed=9), fine=0.9)

    def maul(d):
        r = np.hypot(d.at[..., 0], d.at[..., 1])
        d.h -= np.exp(-((r - 0.100) / 0.006) ** 2) * step(-0.215, -0.230, d.at[..., 2]) * 0.009
        # Fluted sides.
        a = np.arctan2(d.at[..., 0], -d.at[..., 1])
        d.h -= step(0.62, 0.95, np.abs(np.sin(a * 6))) * step(0.40, 0.2, np.abs(d.n[..., 2])) * step(0.075, 0.060, np.abs(d.at[..., 2] + 0.140)) * 0.010
    put('hand_r', (0, 0, -0.130), (0.176, 0.182, 0.130), eight(0.208, 0.178), bands(-0.030, -0.232, seed=10, wide=0.017, carve=maul, moss=0.6), fine=1.3, share=1.0, chip=0.022, seed=10)
    rights(f, n)
    n = len(f.sheets)
    put('fore_r', (0, 0, -0.145), (0.102, 0.108, 0.122), eight(0.120), bands(-0.085, -0.225, seed=11), fine=0.9, mirror='fore_l', seed=2)
    A.hand(f, rock(0.3, 0.09, 0, 12), finger=rock(0.0, 0.07, 0, 13), big=2.15)
    lefts(f, n)

    def girdle(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        bronze(d, step(0.024, 0.021, np.abs(z - 0.060)), along=(x + 0.8 * y, z - 0.060))
        r = np.hypot(x, z - 0.040)
        front = step(-0.08, -0.11, y)
        d.h += step(0.054, 0.048, r) * front * 0.012 - np.exp(-((r - 0.034) / 0.005) ** 2) * front * 0.007
        d.lay('steel', step(0.056, 0.053, r) * front, tint=(1.0, 0.74, 0.42), tone=0.17, polish=0.35, rust=0.55, wear=0.55)
    put('hips', (0, 0.002, 0.020), (0.225, 0.160, 0.100), [((0.75, 0, -0.66), 0.150), ((-0.75, 0, -0.66), 0.150), ((0.7, -0.7, 0), 0.220), ((-0.7, -0.7, 0), 0.220), ((0.7, 0.7, 0), 0.220), ((-0.7, 0.7, 0), 0.220)], rock(0.5, 0.17, 0, 14, girdle), fine=1.15, chip=0.012)
    put('hips', (0.004, 0.0, 0.158), (0.165, 0.128, 0.030), [((0.7, -0.7, 0), 0.170), ((-0.7, -0.7, 0), 0.165)], rock(0.3, 0.12, 0, 15), fine=0.7, seed=8, turn=spun(3, 0, 4))
    # Slabs in front of the thighs.
    put('thigh_r', (-0.030, -0.105, -0.085), (0.095, 0.030, 0.110), [((-0.7, 0, -0.7), 0.105), ((0.7, 0, -0.7), 0.105)], bands(seed=16), mirror='thigh_l', fine=0.8, seed=9, turn=spun(7, 0, 0), chip=0.004)
    put('thigh_r', (0, 0.004, -0.195), (0.112, 0.118, 0.142), eight(0.138, 0.152), bands(-0.285, seed=17), mirror='thigh_l', fine=0.9, seed=11)
    put('shin_r', (0, -0.040, 0.004), (0.092, 0.090, 0.092), [((0.6, -0.4, 0.7), 0.088), ((-0.6, -0.4, 0.7), 0.088), ((0.6, -0.4, -0.7), 0.088), ((-0.6, -0.4, -0.7), 0.088), ((0, -1, 0), 0.086)], rock(0.6, 0.11, 0, 18), mirror='shin_l', fine=0.8, seed=12)
    put('shin_r', (0, 0.006, -0.238), (0.128, 0.134, 0.150), eight(0.158) + [((0.86, 0, 0.5), 0.142), ((-0.86, 0, 0.5), 0.142), ((0, 0.86, 0.5), 0.146), ((0, -0.86, 0.5), 0.150)], bands(-0.310, seed=19, wide=0.022), mirror='shin_l', fine=1.0, seed=13, chip=0.014)

    def toes(d):
        x, y = d.at[..., 0], d.at[..., 1]
        q = np.abs(np.mod(x / 0.066 + 0.5, 1) - 0.5) * 2
        k = step(-0.135, -0.165, y)
        d.h -= k * step(0.78, 1.0, q) * 0.020
        d.lay('void', k * step(0.90, 1.0, q) * 0.7)
    put('foot_r', (0, -0.055, -0.022), (0.135, 0.180, 0.060), [((0, -0.55, 0.83), 0.105), ((0.75, -0.66, 0), 0.190), ((-0.75, -0.66, 0), 0.190), ((0.6, 0, 0.8), 0.112), ((-0.6, 0, 0.8), 0.112)], rock(0.85, 0.15, 0, 20, toes), mirror='foot_l', fine=1.0, seed=14)

    # A banner nobody remembers, and roots that have found a way in.
    def rag(d):
        wool((0.035, 0.052, 0.070), fade=0.9, dirty=1.0, low=0.55, creases=1.5)(d)
        P.border(d, 0.016, 0.0010, 'LR', 'cloth', None, colour=(0.12, 0.10, 0.065))
        P.torn(d, 0.16, 0.050, 0.30)
    with group(f, 2):
        G.strip(f, rag, wide=0.215, long=0.66, out=0.186, z=0.030, seed=4, folds=0.012)
    root = lambda d: (d.lay('wood', colour=(0.060, 0.046, 0.030)), setattr(d, 'h', d.h + P.noise(d.at, 0.012, 9, 2) * 0.002), d.lay('moss', step(0.2, 0.5, d.n[..., 2] + P.noise(d.at, 0.03, 5, 2)) * 0.8))
    with group(f, 3):
        rng = np.random.default_rng(12)
        for i in range(7):
            x = -0.26 + 0.085 * i + rng.uniform(-0.02, 0.02)
            long = rng.uniform(0.22, 0.46)
            pts = [(x, 0.10, 0.385 - 0.3 * abs(x)), (x * 1.05, 0.195, 0.350 - 0.2 * abs(x)), (x + rng.uniform(-0.05, 0.05), 0.262, 0.22), (x + rng.uniform(-0.07, 0.07), 0.262 - 0.03 * rng.random(), 0.36 - long)]
            f.add('chest', swept(pts, soft((0, 0.013), (0.5, 0.009), (1, 0.002)), up=(1, 0, 0), tips=(0.04, 0.04)), root, closed=True, share=0.7, fine=0.55, small=i % 2 == 0)
    return f


# ---------------------------------------------------------------- what crawls

def claws(f, dress, nail=(0.055, 0.044, 0.032), big=1.0, long=1.0, bony=False, spread=1.0):
    """An open hand with long fingers that end in nails."""
    b = big
    palm = Loft([(0.03, 0.026 * b, 0.020 * b, 0.018 * b, 2.3), (-0.005, 0.030 * b, 0.020 * b, 0.016 * b, 2.5), (-0.045, 0.041 * b, 0.017 * b, 0.014 * b, 2.8), (-0.074, 0.040 * b, 0.014 * b, 0.013 * b, 2.8), (-0.084, 0.034 * b, 0.006, 0.006, 2.6)])

    def back(d):
        dress(d)
        x = d.at[..., 0] / b
        q = np.abs(np.mod(x / 0.021 + 0.5, 1) - 0.5) * 2
        k = step(-0.010, -0.032, d.at[..., 2])
        d.h += k * 0.0038 * b * (1 - q * q)
        d.lay('void', k * step(0.84, 1.0, q) * (0.85 if bony else 0.25))
    f.add('hand_r', lambda u, v: palm(2 * PI * u, lerp(0.03, -0.084, v)), back, closed=True, mirror='hand_l', share=1.0, fine=0.9)

    def finger(d):
        dress(d)
        q = np.exp(-((np.mod(d.v * 3.05 + 0.02, 1) - 0.5) / 0.17) ** 2)
        d.h -= q * 0.0018 * b * step(0.86, 0.80, d.v)
        k = step(0.755, 0.785, d.v)
        d.h -= k * 0.0012 * b
        d.lay('bone', k, colour=nail, old=1.0)
    rad = soft((0, 0.0118), (0.08, 0.0128), (0.20, 0.0092), (0.34, 0.0118), (0.46, 0.0082), (0.60, 0.0102), (0.76, 0.0084), (0.90, 0.0048), (1, 0.0006))
    for x, l, w in ((-0.031, 0.93, -1.0), (-0.0105, 1.04, -0.35), (0.0105, 1.0, 0.35), (0.0305, 0.84, 1.0)):
        g = l * long * b
        pts = [(x * b, 0.0, -0.066 * b), (x * b + 0.010 * w * spread * b, 0.006 * b, -0.066 * b - 0.042 * g), (x * b + 0.017 * w * spread * b, -0.004 * b, -0.066 * b - 0.080 * g), (x * b + 0.020 * w * spread * b, -0.026 * b, -0.066 * b - 0.112 * g), (x * b + 0.019 * w * spread * b, -0.058 * b, -0.066 * b - 0.134 * g)]
        f.add('hand_r', swept(pts, lambda t: rad(t) * b, up=(1, 0, 0), tips=(0.03, 0.03)), finger, closed=True, mirror='hand_l', share=0.9, fine=0.85)
    g = long * b
    f.add('hand_r', swept([(-0.022 * b, -0.002, -0.020 * b), (-0.046 * b, -0.010 * b, -0.040 * b), (-0.064 * b, -0.024 * b, -0.040 * b - 0.030 * g), (-0.066 * b, -0.050 * b, -0.040 * b - 0.052 * g)], lambda t: rad(t) * b * 1.12, up=(0, 1, 0), tips=(0.03, 0.03)), finger, closed=True, mirror='hand_l', share=0.9, fine=0.8)


def crawler():
    f = Figure('crawler', 1024, (7600, 1700), seed=95)
    f.quality, f.small = (74, 70, 64), 256
    pale = (0.52, 0.44, 0.32)
    bone = R.skeleton(f, pale, 1.0, missing=((2, -1), (4, 1), (6, 1)), feet=False, legs=False, hands=False)
    claws(f, bone, big=1.02, long=1.12, bony=True)
    G.skull(f, pale, eyes=COLD, open_=0.55, old=0.95, bright=1.3)
    R.shank(f, 'hips', [(-0.060, 0.0, 0.004), (-0.098, 0.0, -0.030), (-0.105, 0.016, -0.22), (-0.088, 0.030, -0.44)], 0.0150, bone, knob=1.8, lower=1.2)
    R.shank(f, 'hips', [(-0.088, 0.034, -0.452), (-0.076, 0.040, -0.60), (-0.060, 0.040, -0.80)], 0.0125, bone, knob=1.9, lower=0.6)

    def broken(d):
        bone(d)
        d.lay('void', step(0.93, 0.97, d.v) * 0.8)
    f.add('hips', swept([(0.060, 0.0, 0.004), (0.098, 0.0, -0.030), (0.108, 0.012, -0.12), (0.112, 0.018, -0.215)], lambda t: 0.0145 * soft((0, 1.4), (0.12, 1.8), (0.28, 1.1), (0.8, 1.0), (0.93, 1.1), (1, 0.35))(t), up=(0, 1, 0)), broken, closed=True, share=0.7, fine=0.7)
    # What is left of a shroud drags behind.
    tube = Loft([(-0.56, 0.150, 0.030, 0.052, 2.2), (-0.36, 0.170, 0.050, 0.074, 2.2), (-0.16, 0.172, 0.082, 0.100, 2.2), (0.0, 0.158, 0.106, 0.114, 2.1), (0.10, 0.148, 0.100, 0.108, 2.1)])

    def worn(d):
        wool(GRIM, fade=0.85, dirty=1.0, low=0.5, creases=1.9)(d)
        P.torn(d, 0.30, 0.060, 0.50)
    f.add('hips', on(tube, PI, 3 * PI, 0.085, -0.545, lambda u, v: 0.006 + 0.016 * v * np.sin(2 * PI * u * 7 + 2.4 * v) + 0.010 * v * np.sin(2 * PI * u * 3 + 1)), worn, closed=True, free='B', thick=0.003, share=0.75, fine=0.9)
    R.cord(f, 'hips', tube, 0.050, 0.016, r=0.0095, turns=2)
    with group(f, 1):
        R.cap(f)
    with group(f, 2):
        R.shroud(f)
    with group(f, 3):
        R.shackle(f, 'fore_r', -0.205, 0.030, 0.045, thick=0.008)
        for k in range(5):
            R.link(f, 'fore_r', at(-0.034 - 0.004 * k, 0.004, -0.232 - 0.040 * k, spun(0, 6, 90 * (k % 2))), 0.015, 0.0040)
    return f


# ---------------------------------------------------------------- what lurks

MUD = (0.098, 0.108, 0.082)


def beast(f, colour=(0.44, 0.38, 0.27), eyes=COLD):
    """The skull of something with a long snout."""
    bone = G.bony(colour, 1.0)

    def field(p):
        t = ball(p, (0, 0.024, 0.142), (0.062, 0.080, 0.058))
        t = join(t, limb(p, (0, -0.040, 0.116), (0, -0.190, 0.076), 0.046, 0.023), 0.030)
        t = join(t, limb(p, (0, -0.020, 0.176), (0, -0.150, 0.106), 0.022, 0.014), 0.028)
        for s in (-1, 1):
            t = join(t, limb(p, (s * 0.022, -0.078, 0.150), (s * 0.062, -0.030, 0.158), 0.013), 0.016)
            t = join(t, limb(p, (s * 0.052, -0.074, 0.096), (s * 0.070, 0.022, 0.104), 0.013), 0.018)
            t = join(t, limb(p, (s * 0.020, -0.120, 0.074), (s * 0.014, -0.186, 0.064), 0.014), 0.018)
            t = less(t, ball(p, (s * 0.050, -0.062, 0.128), (0.021, 0.024, 0.017)), 0.012)
            t = less(t, limb(p, (s * 0.062, 0.010, 0.128), (s * 0.052, -0.020, 0.120), 0.014), 0.012)
            t = less(t, limb(p, (s * 0.010, -0.215, 0.094), (s * 0.008, -0.172, 0.098), 0.0075), 0.006)
        return t

    def dress(d):
        bone(d)
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        ax = np.abs(x)
        P.groove(d, np.where(z > 0.12, x + 0.002 * np.sin(y / 0.004), 9.0), 0.0022, 0.0016)
        pit = np.sqrt(((ax - 0.050) / 0.018) ** 2 + ((y + 0.066) / 0.022) ** 2 + ((z - 0.128) / 0.015) ** 2)
        d.lay('void', step(1.35, 0.95, pit) * 0.95)
        d.lay('light', step(0.0105, 0.0045, np.sqrt((y + 0.064) ** 2 * 0.45 + (z - 0.128) ** 2)) * step(0.054, 0.048, ax) * step(0.020, 0.026, ax), colour=eyes, power=1.5)
        d.lay('void', step(1.1, 0.7, np.sqrt(((ax - 0.009) / 0.008) ** 2 + ((z - 0.094) / 0.009) ** 2)) * step(-0.170, -0.185, y) * 0.9)
        d.lay('moss', step(0.35, 0.7, d.n[..., 2] + P.noise(d.at, 0.03, 71, 3) - 0.25) * 0.75)
    f.add('head', cast(field, (0, -0.040, 0.118), far=0.26, fine=(280, 240)), dress, closed=True, share=1.4, fine=1.5, name='skull')
    drop = spun(17, 0, 0)
    jaw = at(0, 0.010, 0.086, drop) @ at(0, -0.010, -0.086)

    def low(d):
        bone(d)
        d.lay('void', step(0.6, 1.0, P.noise(d.at, 0.02, 73, 2) + 0.4) * 0.3)
    f.add('head', placed(swept([(-0.058, 0.012, 0.100), (-0.052, -0.020, 0.060), (-0.032, -0.100, 0.046), (-0.012, -0.166, 0.044), (0, -0.176, 0.044), (0.012, -0.166, 0.044), (0.032, -0.100, 0.046), (0.052, -0.020, 0.060), (0.058, 0.012, 0.100)], soft((0, 0.007), (0.15, 0.012), (0.5, 0.0105), (0.85, 0.012), (1, 0.007)), flat=1.55, up=(0, 0, 1), tips=(0.02, 0.02)), jaw), low, closed=True, share=1.0, fine=1.0)
    ups, downs = [], []
    for s in (-1, 1):
        for i in range(7):
            k = i / 6
            big = 1.0 + (1.15 if i == 5 else 0.35 if i in (4, 6) else 0)
            ups.append(at(s * lerp(0.040, 0.0125, k), lerp(-0.058, -0.188, k), lerp(0.070, 0.060, k), spun(180 + 5, s * 6, 0), big))
            downs.append(jaw @ at(s * lerp(0.036, 0.0100, k), lerp(-0.062, -0.166, k), 0.052, spun(4, -s * 5, 0), 0.85 * big))
    f.add('head', P.dome((0.0052, 0.0060, 0.0200), (0, PI * 0.55), power=1.7), lambda d: d.lay('bone', colour=(0.60, 0.52, 0.36), old=0.6), closed=True, copies=ups + downs, small=True, share=0.6, fine=0.32)


def stalker():
    f = Figure('stalker', 1024, (9600, 2300), seed=101)
    f.quality, f.small = (74, 70, 64), 256
    wet = lambda k=1.0, more=None: R.flesh(np.asarray(MUD) * k, more)

    def torso(p):
        t = ball(p, (0, 0.012, 0.405), (0.148, 0.122, 0.175))
        t = join(t, ball(p, (0, 0.034, 0.170), (0.086, 0.066, 0.130)), 0.07)
        t = join(t, ball(p, (0, 0.006, 0.010), (0.118, 0.092, 0.092)), 0.06)
        t = join(t, limb(p, (-0.178, 0.012, 0.520), (0.178, 0.012, 0.520), 0.046), 0.07)
        t = join(t, ball(p, (0, 0.086, 0.495), (0.118, 0.066, 0.100)), 0.07)
        for s in (-1, 1):
            t = join(t, ball(p, (s * 0.066, -0.086, 0.430), (0.070, 0.036, 0.050)), 0.04)
            t = join(t, limb(p, (s * 0.120, 0.052, 0.500), (s * 0.036, 0.020, 0.610), 0.034, 0.036), 0.05)
            t = join(t, ball(p, (s * 0.094, 0.074, 0.380), (0.054, 0.040, 0.095)), 0.04)
        return join(t, limb(p, (0, 0.024, 0.540), (0, -0.010, 0.690), 0.054, 0.046), 0.05)

    def hide_(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        # Every rib shows.
        side = step(0.012, 0.045, np.abs(x)) * step(0.215, 0.255, z) * step(0.475, 0.430, z + 0.3 * np.maximum(0, y)) * step(0.120, 0.070, y)
        q = np.mod((z + 0.42 * np.abs(x) - 0.20 * y) / 0.0335, 1) - 0.5
        d.h += side * 0.0062 * np.cos(q * 2 * PI) * (0.75 + 0.25 * np.cos(3 * q * 2 * PI))
        d.h -= np.exp(-(x / 0.008) ** 2) * step(-0.02, -0.05, y) * step(0.28, 0.32, z) * 0.005
        d.h -= np.exp(-((z - 0.268 - 1.7 * x * x) / 0.012) ** 2) * step(-0.01, -0.04, y) * step(0.12, 0.09, np.abs(x)) * 0.007
        d.lay('moss', step(0.42, 0.75, d.n[..., 2] + P.noise(d.at, 0.05, 77, 3) + 0.25 * step(0.0, 0.05, y) - 0.1) * 0.85, colour=(0.040, 0.050, 0.016))
    f.add('hips', cast(torso, (0, 0.020, 0.235), far=0.60, fine=(230, 280)), wet(1.0, hide_), closed=True, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])), share=1.0, fine=1.4)
    sinew = lambda k, a, b: wet(k, lambda d: setattr(d, 'h', d.h + 0.0038 * np.sin(2 * PI * (d.u * 5 + 1.1 * d.v)) * step(a, a + 0.1, d.v) * step(b, b - 0.1, d.v)))
    arm = swept([(0.062, 0.006, 0.004), (0.004, 0.005, 0.004), (-0.006, 0.0, -0.13), (0, 0.006, -0.30), (0, 0.012, -0.365), (0, 0.0, -0.48), (0, 0, -0.715)], lambda t: soft((0, 0.030), (0.09, 0.052), (0.20, 0.050), (0.36, 0.041), (0.47, 0.031), (0.535, 0.040), (0.62, 0.043), (0.85, 0.027), (1, 0.025))(t), up=(0, 1, 0), tips=(0.02, 0.02))
    f.add('arm_r', arm, sinew(0.96, 0.10, 0.92), closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-0.300, -0.420, p[..., 2])), share=0.85, fine=1.0)
    leg = swept([(0, 0.004, 0.060), (0, 0.002, 0.0), (0, -0.010, -0.20), (0, -0.012, -0.44), (0, 0.016, -0.60), (0, 0.010, -0.78), (0, 0.004, -0.915)], lambda t: soft((0, 0.060), (0.10, 0.076), (0.26, 0.070), (0.44, 0.048), (0.51, 0.045), (0.62, 0.052), (0.82, 0.032), (1, 0.030))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    f.add('thigh_r', leg, sinew(0.90, 0.10, 0.92), closed=True, mirror='thigh_l', second=('knee_r', lambda p: step(-0.410, -0.535, p[..., 2])), share=0.8, fine=1.0)
    R.barefoot(f, wet(0.72), 1.18, toe=0.026)
    f.add('foot_r', P.dome((0.0085, 0.0100, 0.044), (0, PI * 0.6), power=2.0), lambda d: d.lay('bone', colour=(0.060, 0.050, 0.036), old=1.0), closed=True, mirror='foot_l', copies=[at(x, -0.196 + 0.35 * abs(x), -0.056, spun(104, 0, -300 * x)) for x in (-0.040, -0.013, 0.013, 0.040)], small=True, share=0.6, fine=0.4)
    claws(f, wet(0.66), big=1.26, long=1.62, spread=1.35)
    beast(f)
    # Thorns along the spine and the arms.
    line = curve([(0, 0.105, 0.02), (0, 0.098, 0.17), (0, 0.128, 0.33), (0, 0.150, 0.47), (0, 0.100, 0.575)])
    thorns = [at(*(line(np.array([t]))[0]), spun(-62 - 40 * t, 0, 0), 0.75 + 0.75 * math.sin(PI * min(1, t * 1.15))) for t in np.linspace(0.04, 0.97, 10)]
    horny = lambda d: (d.lay('bone', colour=(0.105, 0.088, 0.060), old=1.0), setattr(d, 'h', d.h + 0.0008 * np.sin(d.u * 2 * PI * 6)))
    f.add('hips', P.dome((0.0085, 0.021, 0.070), (0, PI * 0.6), power=1.8), horny, closed=True, copies=thorns, share=0.7, fine=0.45, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])))
    f.add('fore_r', P.dome((0.010, 0.014, 0.060), (0, PI * 0.6), power=1.7), horny, closed=True, mirror='fore_l', copies=[at(-0.004, 0.030, z, spun(-60, 0, 0), k) for z, k in ((-0.015, 1.15), (-0.075, 0.95), (-0.130, 0.72))], small=True, share=0.6, fine=0.4)
    # Weeds hang from the skull and the shoulders.
    weed = lambda d: (d.lay('hair', colour=(0.030, 0.038, 0.012)), setattr(d, 'h', d.h + 0.0016 * np.sin(d.u * 2 * PI * 4)), d.lay('void', step(0.75, 1.0, d.v) * 0.4))
    G.strands(f, [(0, 0.060, 0.205), (0, 0.112, 0.150), (0, 0.128, 0.050), (0, 0.130, -0.060), (0, 0.120, -0.150)], 8, weed, 0.066, 0.0125, seed=41, spread=1.5, long=(0.55, 1.0), small=0.4, flat=0.45, fine=0.6)
    for s in (-1, 1):
        G.strands(f, [(s * 0.150, 0.040, 0.336), (s * 0.185, 0.086, 0.300), (s * 0.170, 0.120, 0.180), (s * 0.160, 0.112, 0.020)], 5, weed, 0.052, 0.0115, seed=43 + s, joint='chest', spread=1.2, long=(0.5, 1.0), small=0.5, flat=0.45, fine=0.55)
    R.rags(f, (0.046, 0.044, 0.028), long=0.44, seed=6, deep=0.20, holes=0.46, off=-0.012, spread=0.030)
    waist = Loft([(-0.06, 0.140, 0.112, 0.116, 2.1), (0.05, 0.132, 0.106, 0.110, 2.1), (0.15, 0.098, 0.074, 0.104, 2.1)])
    G.sash(f, A.hide((0.040, 0.030, 0.019), sides='TB', more=lambda d: P.dents(d, 0.003, 0.05, 0)), z=0.086, high=0.100, off=0.012, folds=0.004, loft=waist, seed=3)
    R.cord(f, 'hips', waist, 0.062, 0.022, colour=(0.060, 0.050, 0.026), r=0.0095, turns=2)
    rng = np.random.default_rng(8)
    reed = lambda d: (d.lay('wood', colour=(0.150, 0.130, 0.056)), setattr(d, 'h', d.h + 0.0007 * np.sin(d.u * 2 * PI * 5)))
    pipe = lambda d: (d.lay('leather', colour=(0.090, 0.046, 0.020)), setattr(d, 'h', d.h + P.noise(d.at, 0.004, 5, 2) * 0.0022))
    for k in range(2):
        with group(f, 1 + k):
            for i in range(5):
                a = -0.115 + 0.055 * i + rng.uniform(-0.012, 0.012) + 0.012 * k
                lean, long, back = 1.9 * a + rng.uniform(-0.10, 0.10), rng.uniform(0.34, 0.60), rng.uniform(0.05, 0.22)
                foot, top = np.array([a, 0.120, 0.220]), np.array([a + lean * long, 0.135 + back, 0.300 + long])
                mid = (foot + top) / 2 + np.array([-0.02 * np.sign(a), 0.02, 0.02])
                f.add('chest', swept([foot, mid, top], soft((0, 0.0052), (1, 0.0030)), up=(0, 1, 0), tips=(0.01, 0.01)), reed, closed=True, share=0.5, fine=0.4)
                if i % 2 == k:
                    d_ = (top - mid) / np.linalg.norm(top - mid)
                    f.add('chest', swept([top - d_ * 0.125, top - d_ * 0.02], soft((0, 0.006), (0.12, 0.0125), (0.88, 0.0120), (1, 0.004)), up=(0, 1, 0), tips=(0.1, 0.1)), pipe, closed=True, share=0.6, fine=0.5)
    with group(f, 3):
        horns = lambda d: (d.lay('bone', colour=(0.20, 0.155, 0.095), old=1.0), setattr(d, 'h', d.h + 0.0012 * np.sin(d.u * 2 * PI * 5 + 9 * d.v)))
        for s in (-1, 1):
            f.add('head', swept([(s * 0.034, 0.030, 0.186), (s * 0.068, 0.048, 0.252), (s * 0.116, 0.040, 0.312), (s * 0.128, 0.012, 0.386)], soft((0, 0.0175), (0.1, 0.0130), (0.8, 0.0085), (1, 0.0012)), up=(0, 1, 0), tips=(0.02, 0.02)), horns, closed=True, share=0.8, fine=0.7)
            f.add('head', swept([(s * 0.080, 0.046, 0.270), (s * 0.090, -0.004, 0.300), (s * 0.086, -0.036, 0.342)], soft((0, 0.0095), (0.7, 0.0068), (1, 0.001)), up=(1, 0, 0), tips=(0.02, 0.02)), horns, closed=True, share=0.7, fine=0.5, small=s > 0)
            if s < 0:
                f.add('head', swept([(s * 0.118, 0.038, 0.320), (s * 0.158, 0.060, 0.352), (s * 0.172, 0.052, 0.402)], soft((0, 0.0090), (0.7, 0.0060), (1, 0.001)), up=(0, 1, 0), tips=(0.02, 0.02)), horns, closed=True, share=0.7, fine=0.5)
    return f


# ---------------------------------------------------------------- what floats

def mara():
    f = Figure('mara', 1024, (8200, 2000), seed=105)
    f.quality, f.small = (74, 70, 64), 256
    DUSK, FOG = (0.030, 0.036, 0.044), (0.072, 0.084, 0.094)
    pale = (0.34, 0.33, 0.30)

    def gown(colour, deep, holes, size=0.055, cold=0.0):
        def dress(d):
            wool(colour, fade=0.9, dirty=0.8, low=0.35, creases=2.0)(d)
            P.torn(d, deep, size, holes)
            if cold:
                # It glows faintly where it ends.
                d.lay('light', step(0.35, 0.0, d.b / d.long) * 0.35 * step(-0.2, 0.5, P.noise(d.at, 0.09, 81, 3)), colour=COLD, power=0.16)
        return dress
    n = len(f.sheets)
    A.skirt(f, gown(DUSK, 0.30, 0.42, 0.060, 0.5), long=1.02, off=-0.004, folds=0.026, waves=6, seed=61, spread=0.040, share=0.75)
    A.skirt(f, gown(FOG, 0.36, 0.55, 0.075), long=0.80, off=0.016, folds=0.038, waves=6, seed=61, spread=0.075, share=0.85, open_=0.22)
    legless(f, n)
    G.shirt(f, gown(FOG, 0.0, 0.18), 0.010, 0.006, seed=21)
    G.sash(f, wool((0.050, 0.046, 0.042), fade=0.8, dirty=0.9, low=0, creases=2), z=0.060, high=0.060, off=0.020, folds=0.006, seed=8)
    n = len(f.sheets)
    A.sleeve(f, gown(DUSK, 0.03, 0.22), off=0.014, folds=0.007, seed=27, end=-0.345)
    longer(f, n, 0.32 / 0.29)
    G.bell_sleeve(f, gown(DUSK, 0.17, 0.34), a=0.050, b=0.110, long=0.300, folds=0.013, seed=23)
    bone = G.bony(pale, 0.95)
    for q, r in ((0.012, 0.0095), (-0.013, 0.0090)):
        f.add('fore_r', swept([(q * 0.4, 0.004, 0.020), (q, 0, -0.05), (q * 1.15, 0, -0.18), (q, 0, -0.322)], lambda t, r=r: r * soft((0, 1.5), (0.15, 1.0), (0.7, 0.95), (0.93, 1.5), (1, 1.1))(t), up=(0, 1, 0), tips=(0.04, 0.04)), bone, closed=True, mirror='fore_l', share=0.8, fine=0.7)
    claws(f, bone, big=1.06, long=1.72, bony=True, spread=1.25)
    A.mantle(f, gown(DUSK, 0.17, 0.30), z0=0.392, off=0.044, folds=0.013, seed=25, low=lambda th: 0.205 - 0.030 * np.cos(th) + 0.026 * np.sin(3 * th), spread=0.034, waves=9)
    G.skull(f, pale, eyes=COLD, open_=1.5, old=1.0, bright=1.7)
    G.hood(f, lambda d: (wool(DUSK, fade=0.8, dirty=0.5, low=0.0, creases=2.0)(d), P.torn(d, 0.026, 0.05, 0.12, 'LR')), 1.06, 0.040, 0.74, seed=9)
    hair = G.locks((0.080, 0.086, 0.086))
    for s in (-1, 1):
        G.strands(f, [(s * 0.064, -0.060, 0.215), (s * 0.090, -0.108, 0.150), (s * 0.092, -0.128, 0.040), (s * 0.088, -0.140, -0.080), (s * 0.084, -0.132, -0.210)], 5, hair, 0.026, 0.0090, seed=31 + s, up=(0, 1, 0), long=(0.6, 1.0), small=0.4, fine=0.6)
    with group(f, 1):
        # Weeds she brought up from the bottom.
        weed = lambda d: (d.lay('hair', colour=(0.024, 0.038, 0.020)), setattr(d, 'h', d.h + 0.0016 * np.sin(d.u * 2 * PI * 4)))
        for a, n in ((0.75, 4), (1.55, 5), (2.5, 5), (-0.85, 4), (-1.7, 5), (-2.7, 5)):
            c, q = math.cos(a), math.sin(a)
            G.strands(f, [(0.020 * q, 0.010 - 0.020 * c, 0.300), (0.096 * q, 0.010 - 0.106 * c, 0.245), (0.131 * q, 0.010 - 0.148 * c, 0.120), (0.140 * q, 0.014 - 0.160 * c, -0.010), (0.168 * q, 0.020 - 0.180 * c, -0.150)], n, weed, 0.046, 0.0090, seed=int(60 + 10 * a), up=(c, q, 0), spread=1.25, long=(0.45, 1.0), small=0.5, flat=0.5, fine=0.5)
    with group(f, 2):
        # The chain she was sunk with.
        links = curve([(-0.150, -0.075, 0.325), (-0.085, -0.142, 0.230), (0, -0.166, 0.170), (0.085, -0.142, 0.230), (0.150, -0.075, 0.325)])
        for i, t in enumerate(np.linspace(0.02, 0.98, 13)):
            p, q = links(np.array([t]))[0], links(np.array([min(1, t + 0.02)]))[0] - links(np.array([max(0, t - 0.02)]))[0]
            R.link(f, 'chest', at(*p, spun(0, math.degrees(math.atan2(q[0], q[2])), 0) @ spun(0, 0, 90 * (i % 2))), 0.0145, 0.0040)
        f.add('chest', placed(P.dome((0.036, 0.024, 0.044), (0, PI), power=3.4), at(0, -0.176, 0.115)), lambda d: (plate(**IRON, roll=0, dent=2)(d), d.lay('void', step(0.0065, 0.0050, np.maximum(np.abs(d.at[..., 0]) - 0.0015, np.abs(d.at[..., 2] - 0.112) - 0.010) + 0.004) * step(-0.18, -0.19, d.at[..., 1]))), closed=True, share=1.0, fine=0.7)
    with group(f, 3):
        A.cloak(f, gown(FOG, 0.30, 0.50, 0.080), half=1.05, long=1.10, waves=7, seed=65, folds=0.046, spread=0.10, top=0.004, share=0.7, fine=0.9)
    return f


HAUNTS = dict(sentinel=sentinel, crawler=crawler, stalker=stalker, mara=mara)

if __name__ == '__main__':
    out = sys.argv[1]
    for n in sys.argv[2:]:
        HAUNTS[n]().write(out)
