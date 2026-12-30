"""The one in armour: a beetle under eight plates that slide over each other, so that it can close them around itself into a ball.

python scarab.py OUT_DIR [bare]

In metres, x to its left, -y to the front, z up. 1.2 m high, 1.6 m long. Every plate is a piece of a ball of the same size: standing they lie flat over each other like the
bands of an armadillo, rolled up each of them takes its eighth of the round. The game knows the same places (animation/breeds/scarab.ts).
"""
import math
import sys

import numpy as np

from frame import Body, chain
import plates as P
from plates import PI, at, ball, curve, join, lerp, less, limb, placed, soft, spun, step, swept, unit

# The ball: how far from its middle the plates are, how much narrower it is, and how far to the sides they go.
ROUND, NARROW, SIDE = 0.600, 0.925, math.radians(76)
WIDE = math.radians(57)
MANY = 8
# Where the plates are as it stands: the middle of the ball of each, and which part of that ball it is (degrees from the top to the back).
ANGLE = np.linspace(-50, 48, MANY)
# Found so that each hind edge lies 2.6 cm over the next plate: at the back they have to come down for that.
PLACE = [(-0.24, 0.437), (-0.13, 0.471), (-0.03, 0.475), (0.055, 0.456), (0.125, 0.421), (0.175, 0.376), (0.205, 0.329), (0.217, 0.287)]
HEAD = (0, -0.640, 0.470)
# Legs on the left: where they leave the body, knee, heel, claws.
LEGS = {'l2': [(0.270, -0.360, 0.400), (0.560, -0.610, 0.525), (0.700, -0.780, 0.130), (0.745, -0.885, 0.012)],
        'l4': [(0.300, 0.010, 0.385), (0.655, 0.025, 0.530), (0.800, 0.050, 0.130), (0.905, 0.060, 0.012)],
        'l6': [(0.270, 0.360, 0.400), (0.570, 0.575, 0.530), (0.715, 0.770, 0.130), (0.775, 0.870, 0.012)]}

BRONZE = (0.470, 0.275, 0.105)
CHITIN = (0.0085, 0.0120, 0.0135)
MUD = (0.062, 0.045, 0.029)


def chitin(d, colour=CHITIN, shine=1.0, wear=1.0):
    """Dark and hard, brown where the light comes through it, pale where something has rubbed on it for years."""
    big, mid, fine = P.noise(d.p, 0.16, 501, 4), P.noise(d.p, 0.045, 503, 3), P.noise(d.p, 0.009, 505, 2)
    c = np.asarray(colour, P.f32) * (1 + 0.35 * big + 0.22 * mid + 0.10 * fine)[..., None]
    c = lerp(c, np.array([0.007, 0.022, 0.018], P.f32), (step(-0.1, 0.8, big) * 0.6)[..., None])
    w, di = P._worn(d, wear), P._dirt(d)
    c = lerp(c, np.array([0.085, 0.080, 0.070], P.f32), w[..., None] * 0.50)
    c = lerp(c, np.array([0.026, 0.019, 0.013], P.f32), di[..., None] * 0.80)
    return c, np.clip(0.46 - 0.17 * shine + 0.10 * mid + 0.12 * fine + 0.40 * di - 0.03 * w, 0.22, 0.95), np.clip(0.30 * shine - 0.3 * di, 0, 1), 0.0


P.STUFF['chitin'] = chitin


def bronze(d, mask, more=1.0):
    """Old bronze: bright at its edges, green in its corners."""
    d.lay('gold', mask, tint=BRONZE, tone=1.05, wear=0.9)
    green = step(0.10, 0.75, P.noise(d.at, 0.055, 511, 4) + 0.25 * P.noise(d.at, 0.012, 513, 2)) * more
    d.lay('bone', mask * green * 0.85, colour=(0.048, 0.120, 0.092), old=0.4)
    d.lay('leather', mask * step(0.35, 0.85, P.noise(d.at, 0.09, 515, 3)) * 0.6, colour=(0.050, 0.032, 0.020), wear=0.4)


def dusty(d, much=0.4):
    """Dry earth lies on what looks up and sticks to what is low."""
    n = P.noise(d.at, 0.08, 521, 4)
    d.lay('leather', step(0.55, 1.35, d.n[..., 2] * 0.8 + 1.1 * n) * much, colour=(0.090, 0.078, 0.060), wear=0.2)
    low = step(0.42, 0.10, d.at[..., 2] + 0.12 * n)
    d.h += low * 0.0016 * P.noise(d.at, 0.014, 523, 2)
    d.lay('leather', low * 0.8, colour=MUD, wear=0.2)


def shell(k, out=0.0):
    a, (y, z) = math.radians(ANGLE[k]), PLACE[k]

    def f(u, v):
        s = u * 2 - 1
        p = s * SIDE
        half = WIDE / 2 * (1 - 0.20 * np.abs(s) ** 3)
        q = a + (v - 0.5) * 2 * half
        # Each leans on the next like a tile, and its hind edge is turned up a little.
        r = ROUND + (v - 0.5) * 0.070 + 0.008 * np.clip((v - 0.86) / 0.14, 0, 1) ** 2 + out
        r = r + 0.010 * np.cos(p * 5.0) * (0.3 + 0.7 * v) * (1 - s ** 4)
        c = np.cos(p)
        return np.stack([NARROW * r * np.sin(p), y + r * c * np.sin(q), z + r * c * np.cos(q)], -1)
    return f


def armour(k):
    def dress(d):
        d.lay('chitin')
        s, t = d.s - d.wide / 2, d.t
        # Furrows run from edge to edge over it, with a row of small pits in each.
        warp = 0.012 * P.noise(d.at, 0.16, 531, 2)
        q = np.abs(np.mod((s + warp) / 0.078, 1) - 0.5) * 0.078
        pit = np.sqrt(q ** 2 + (np.abs(np.mod(t / 0.017, 1) - 0.5) * 0.017) ** 2)
        d.h += -np.exp(-(q / 0.0050) ** 2) * 0.0022 - np.exp(-(pit / 0.0040) ** 2) * 0.0034
        d.h += 0.0026 * P.noise(d.at, 0.10, 533, 3) + 0.0008 * P.noise(d.at, 0.012, 535, 2)
        # Rings of growth near its root.
        d.h += 0.0010 * np.sin(t / 0.0058 + 2 * P.noise(d.at, 0.09, 537, 2)) * step(0.30, 0.12, d.v)
        P.dents(d, 0.0055, 0.10, 3)
        # Old blows: cracks, and flakes that have come off beside them.
        c = P.cells(d.at + 0.012 * P.noise(d.at, 0.05, 539, 2)[..., None], 0.150, 541 + k)
        some = step(0.12, 0.34, P.noise(d.at, 0.20, 543 + k, 2))
        d.h -= np.exp(-(c / 0.0021) ** 2) * some * 0.0050
        chip = step(0.012, 0.003, c + 0.010 * P.noise(d.at, 0.018, 545, 3)) * some
        d.h -= chip * 0.0018
        d.lay('chitin', chip * 0.75, colour=(0.075, 0.048, 0.029), shine=0.2)
        # Bronze along the hind edge, nailed on. Here and there a piece is gone.
        e = d.edge('B')
        gone = step(0.44, 0.50, P.noise(np.stack([d.s, d.s * 0, d.s * 0 + k], -1), 0.14, 547, 2))
        band = step(0.064, 0.0615, e) * (1 - gone)
        d.h += band * 0.0042 + 0.0030 * band * step(0.010, 0.004, e) + 0.0022 * band * np.exp(-((e - 0.054) / 0.0035) ** 2)
        tooth = np.abs(np.mod(d.s / 0.034, 1) - 0.5) * 2
        d.h -= band * np.exp(-((e - 0.020 - 0.022 * tooth) / 0.0024) ** 2) * 0.0022
        bronze(d, band)
        d.lay('chitin', gone * step(0.064, 0.058, e) * 0.5, colour=(0.055, 0.038, 0.027), shine=0.0)
        n = max(1, round(d.wide / 0.115))
        w = np.mod(d.s, d.wide / n) - d.wide / n / 2
        nail = np.clip(1 - (w * w + (e - 0.037) ** 2) / 0.0105 ** 2, 0, 1)
        d.h += np.sqrt(nail) * 0.0062
        d.lay('gold', step(0, 0.1, nail), tint=(0.46, 0.30, 0.14), tone=0.9)
        # The bright line where it has been rubbed most, and dirt right before the band.
        d.lay('leather', step(0.100, 0.066, e) * (1 - band) * step(-0.5, 0.4, P.noise(d.at, 0.05, 549, 3)) * 0.8, colour=MUD, wear=0.1)
        d.lay('leather', step(0.45, 0.05, d.v) * 0.6, colour=(0.030, 0.023, 0.016), wear=0.1)
        side = np.minimum(d.l, d.r)
        d.h += 0.0030 * np.exp(-((side - 0.012) / 0.006) ** 2)
        dusty(d, 0.26)
    return dress


def core(p):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = ball(x, (0, 0.120, 0.455), (0.370, 0.440, 0.175))
    d = join(d, ball(x, (0, -0.260, 0.440), (0.310, 0.280, 0.160)), 0.08)
    # Rings of the belly.
    y = x[..., 1]
    ring = np.abs(np.mod((y + 0.02) / 0.105, 1) - 0.5) * 2
    d = d + 0.012 * step(0.35, 0.0, ring) * step(0.00, 0.06, y) * step(0.44, 0.34, x[..., 2])
    # Where the legs begin.
    for h, k, _, _ in LEGS.values():
        h, k = np.asarray(h), np.asarray(k)
        d = join(d, ball(x, tuple(h - (0.045, 0, 0.010)), (0.090, 0.080, 0.075)), 0.030)
    # A keel between them. The neck belongs to the head: in the ball there is no room for it at the front.
    d = join(d, limb(x, (0, -0.420, 0.300), (0, 0.020, 0.268), 0.040, 0.034), 0.05)
    return join(d, limb(x, (0, -0.380, 0.450), (0, -0.450, 0.455), 0.110, 0.100), 0.05)


GROWN = 1.17
NAPE = np.array([0, -0.660, 0.480])
SKULL = at(*NAPE) @ at(size=GROWN) @ at(*-NAPE)


def skull(p):
    return join(bare_skull((p - NAPE) / GROWN + NAPE) * GROWN, limb(p, (0, -0.500, 0.455), (0, -0.700, 0.470), 0.098, 0.092), 0.05)


def bare_skull(p):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = ball(x, (0, -0.765, 0.470), (0.158, 0.130, 0.098))
    d = join(d, ball(x, (0.030, -0.875, 0.440), (0.090, 0.075, 0.052)), 0.035)
    # A brow that is drawn out into a short horn, and cheeks.
    d = join(d, chain(x, [(0.030, -0.780, 0.545), (0.110, -0.790, 0.530), (0.160, -0.740, 0.500)], [0.030, 0.026, 0.020], 0.01), 0.020)
    d = join(d, chain(x, [(0, -0.850, 0.505), (0, -0.920, 0.545), (0, -0.955, 0.610), (0, -0.950, 0.670)], [0.046, 0.034, 0.022, 0.006], 0.01), 0.024)
    d = join(d, limb(x, (0.135, -0.720, 0.430), (0.095, -0.880, 0.415), 0.036, 0.034), 0.020)
    d = less(d, ball(x, (0.128, -0.842, 0.482), (0.036, 0.036, 0.026)), 0.010)
    return less(d, ball(x, (0, -0.955, 0.420), (0.060, 0.040, 0.020)), 0.012)


def belly(d):
    y, z = d.at[..., 1], d.at[..., 2]
    d.lay('chitin', colour=(0.026, 0.021, 0.018), shine=0.6)
    ring = np.abs(np.mod((y + 0.02) / 0.105, 1) - 0.5) * 2
    soft_ = step(0.42, 0.12, ring) * step(-0.02, 0.05, y)
    # Between the rings it is soft.
    d.lay('skin', soft_ * step(0.46, 0.36, z) * 0.9, colour=(0.150, 0.082, 0.045), rough=0.6)
    d.h += 0.0018 * P.noise(d.at, 0.018, 551, 3) + 0.0010 * np.sin(y / 0.0040) * soft_
    P.groove(d, np.where((d.n[..., 2] < -0.3) & (y > -0.02), d.at[..., 0], 9.0), 0.0040, 0.0040)
    d.lay('chitin', step(0.1, 0.7, P.noise(d.at, 0.07, 553, 3)) * 0.5, colour=(0.070, 0.040, 0.022), shine=0.4)
    hair = P.noise(np.stack([d.at[..., 0] * 9, y * 1.5, z * 9], -1), 0.05, 555, 2)
    d.h += 0.0014 * hair
    d.lay('leather', step(0.40, 0.26, z + 0.05 * P.noise(d.at, 0.07, 557, 3)) * 0.55, colour=MUD, wear=0.2)


def face(d):
    p = (d.at - NAPE) / GROWN + NAPE
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    d.lay('chitin', shine=0.8)
    d.h += 0.0022 * P.noise(d.at, 0.016, 561, 2) * step(0.50, 0.56, z) + 0.0016 * P.noise(d.at, 0.05, 563, 3)
    # Grains on the brow.
    c = P.cells(d.at, 0.018, 565)
    d.h += 0.0030 * np.sqrt(np.clip(1 - (c / 0.0060) ** 2, 0, 1)) * step(0.47, 0.52, z)
    P.groove(d, np.where((z > 0.44) & (y > -0.84), d.at[..., 0], 9.0), 0.0030, 0.0030)
    P.groove(d, y + 0.862 + 0.30 * x, 0.0028, 0.0030)
    horn_ = step(0.555, 0.600, z) * step(-0.86, -0.90, y)
    bronze(d, step(0.590, 0.596, z) * step(0.665, 0.655, z) * step(-0.88, -0.90, y), 0.7)
    d.lay('chitin', horn_ * step(0.660, 0.672, z), colour=(0.150, 0.100, 0.062), shine=0.4)
    d.lay('void', step(1.25, 0.95, np.sqrt(((x - 0.128) / 0.036) ** 2 + ((y + 0.842) / 0.036) ** 2 + ((z - 0.482) / 0.026) ** 2)) * 0.9)
    d.lay('leather', step(0.44, 0.40, z) * 0.6 * step(-0.5, 0.4, P.noise(d.at, 0.05, 567, 3)), colour=MUD, wear=0.2)
    dusty(d, 0.25)


def limbed(d):
    """Legs: ribbed along their length, bristles where they bend, mud from below."""
    d.lay('chitin', shine=0.9)
    d.h += 0.0020 * np.cos(2 * PI * d.u * 7) + 0.0014 * P.noise(d.at, 0.022, 571, 3)
    P.groove(d, d.t - 0.018, 0.0040, 0.0030)
    P.groove(d, d.long - d.t - 0.018, 0.0040, 0.0030)
    d.lay('chitin', step(0.1, 0.7, P.noise(d.at, 0.06, 573, 3)) * 0.5, colour=(0.020, 0.021, 0.020), shine=0.7)
    dusty(d, 0.25)


def shin(d):
    limbed(d)
    # A ring of bronze under the knee.
    ring = step(0.052, 0.056, d.t) * step(0.094, 0.090, d.t)
    d.h += ring * 0.0045 + 0.0020 * ring * (step(0.062, 0.058, d.t) + step(0.084, 0.088, d.t))
    bronze(d, ring)


def horny(d):
    d.lay('chitin', colour=(0.0080, 0.0105, 0.0120), shine=1.3)
    d.h += 0.0008 * np.sin(d.t / 0.0045 + 2 * P.noise(d.at, 0.05, 581, 2))
    d.lay('chitin', step(0.72, 0.98, d.v) * 0.8, colour=(0.170, 0.110, 0.062), shine=0.6)


def studded(d):
    d.h += 0.0008 * P.noise(d.at, 0.010, 583, 2)
    bronze(d, np.ones(d.u.shape), 0.8)


def eye(d):
    d.lay('chitin', colour=(0.012, 0.009, 0.008), shine=1.6)
    c = P.cells(d.at, 0.0055, 585)
    d.h -= np.exp(-(c / 0.0006) ** 2) * 0.0006
    d.lay('light', step(0.60, 0.10, d.v) * 0.9, colour=(1.0, 0.42, 0.08), power=1.1)


def axis(z, x=(1, 0, 0)):
    """A turn that puts what stands along z along this."""
    z = unit(np.asarray(z, float))
    x = np.asarray(x, float)
    x = unit(x - z * (x @ z))
    return np.stack([x, np.cross(z, x), z], 1)


def scarab(bare=False):
    f = Body('scarab', 1024, (8900, 1900), seed=509, far=0.45)
    f.quality, f.small = (70, 70, 60), 256
    f.first = [*(f's{k + 1}' for k in range(MANY)), 'waist', 'head']
    plain = lambda d: d.lay('bone')
    on = lambda dress: plain if bare else dress
    for k in range(MANY):
        f.add(f's{k + 1}', shell(k), on(armour(k)), free='LRTB', thick=0.020, face=(0, 0, 1), share=1.0, fine=3.6, name=f'shell{k}')
        a, (y, z) = math.radians(ANGLE[k]), PLACE[k]
        # Knobs along the hind edge, a thorn at each corner.
        some = []
        for p in np.radians((-56, -29, 0, 29, 56)):
            half = WIDE / 2 * (1 - 0.20 * abs(p / SIDE) ** 3)
            q = a + half * 0.76
            n = np.array([math.sin(p) / NARROW, math.cos(p) * math.sin(q), math.cos(p) * math.cos(q)])
            r = ROUND + 0.012
            some.append(at(NARROW * r * math.sin(p), y + r * math.cos(p) * math.sin(q), z + r * math.cos(p) * math.cos(q), axis(n)))
        f.add(f's{k + 1}', P.dome((0.026, 0.026, 0.030), (0, PI / 2), power=1.7), on(studded), closed=True, copies=some, small=True, share=0.7, fine=0.8)
        p = SIDE * 0.93
        q = a + WIDE / 2 * 0.80
        r = ROUND + 0.020
        w = np.array([NARROW * r * math.sin(p), y + r * math.cos(p) * math.sin(q), z + r * math.cos(p) * math.cos(q)])
        way = unit(np.array([0.35, 0.75 * math.cos(a) + 0.35, -0.75 * math.sin(a) - 0.25]))
        f.add(f's{k + 1}', swept([w - way * 0.045, w + way * 0.020, w + way * 0.085], soft((0, 0.026), (0.5, 0.022), (1, 0.002)), flat=0.7, up=(1, 0, 0), tips=(0.1, 0.02)), on(horny), closed=True, mirror=f's{k + 1}', share=0.6, fine=0.9)
    # Two short horns at the front edge, which close over the last plate.
    a, (y, z) = math.radians(ANGLE[0]) - WIDE / 2, PLACE[0]
    line = [(0.215, y + (ROUND - 0.012) * 0.92 * math.sin(a + t), z + (ROUND - 0.012) * 0.92 * math.cos(a + t)) for t in (0.12, 0.02, -0.08, -0.17)]
    f.add('s1', swept(curve([np.array(p) + (0.02 * i, 0, 0.012 * i) for i, p in enumerate(line)]), soft((0, 0.034), (0.5, 0.030), (1, 0.003)), flat=0.75, up=(1, 0, 0), tips=(0.1, 0.02)), on(horny), closed=True, mirror='s1', share=0.7, fine=1.0)

    f.skin(core, on(belly), None, (0, -0.62, 0.20), (0.50, 0.62, 0.66), faces=(700, 230), size=0.016, share=0.7, joint='waist',
           charts=lambda p, n: np.where(n[:, 2] > 0.15, 2, np.where(n[:, 2] < -0.45, 0, 3 + (n[:, 0] > 0))), keep=lambda p: 0.25 * step(0.45, 0.35, p[:, 2]))
    f.skin(skull, on(face), None, (0, -1.08, 0.32), (0.25, -0.38, 0.76), faces=(1000, 260), size=0.0105, share=1.35, joint='head', key='2', keep=lambda p: np.full(len(p), 0.4),
           charts=lambda p, n: np.where(n[:, 2] < -0.35, 1, np.where((p[:, 1] < -0.86) & (n[:, 1] < -0.3), 2, 0)))
    f.add('head', placed(P.dome((0.027, 0.027, 0.021), (0, PI / 2)), SKULL @ at(0.122, -0.842, 0.482, axis((0.86, -0.46, 0.22)))), on(eye), closed=True, mirror='head', share=0.9, fine=1.4)
    f.add('head', placed(P.dome((0.012, 0.012, 0.010), (0, PI / 2)), SKULL @ at(0.088, -0.880, 0.505, axis((0.55, -0.75, 0.5)))), on(eye), closed=True, mirror='head', share=0.6, fine=0.9, small=True)
    # Jaws like tongs.
    jaw = curve([(0.088, -0.880, 0.415), (0.165, -0.965, 0.408), (0.185, -1.070, 0.405), (0.120, -1.165, 0.410), (0.038, -1.205, 0.418)])
    f.add('jaw_l', placed(swept(jaw, soft((0, 0.040), (0.25, 0.043), (0.7, 0.026), (1, 0.003)), flat=0.72, up=(0, 0, 1), tips=(0.05, 0.02)), SKULL), on(horny), closed=True, mirror='jaw_r', share=1.1, fine=1.6)
    teeth = [SKULL @ at(*jaw(np.array([t]))[0], axis(w)) for t, w in ((0.42, (-1, -0.15, 0)), (0.60, (-0.8, -0.1, 0.05)))]
    f.add('jaw_l', P.dome((0.020, 0.016, 0.060), (0, PI / 2), power=1.35), on(horny), closed=True, mirror='jaw_r', copies=teeth, share=0.7, fine=0.8)
    # Feelers with clubs.
    f.add('ear_l', placed(swept(curve([(0.110, -0.880, 0.515), (0.200, -0.960, 0.575), (0.300, -0.985, 0.590)]), soft((0, 0.013), (0.8, 0.009), (1, 0.009)), tips=(0.03, 0.03)), SKULL), on(horny), closed=True, mirror='ear_r', share=0.5, fine=0.7, small=True)
    fan = [SKULL @ at(0.310 + 0.010 * i, -0.985 - 0.004 * i, 0.590, spun(0, 78, 0) @ spun((i - 1) * 17, 0, 0)) for i in range(3)]
    f.add('ear_l', placed(P.dome((0.017, 0.007, 0.050), (0, PI), power=1.8), at(0, 0, 0.045)), on(studded), closed=True, mirror='ear_r', copies=fan, share=0.5, fine=0.7, small=True)

    for name, (h, k, e, tip) in LEGS.items():
        h, k, e, tip = (np.asarray(q, float) for q in (h, k, e, tip))
        way = unit(k - h)
        out = np.array([0.35, 0, 1.0])
        f.add(name + 'a', swept(curve([h - way * 0.05, h * 0.55 + k * 0.45 + (0, 0, 0.022), k]), soft((0, 0.052), (0.35, 0.070), (0.8, 0.050), (1, 0.040)), flat=0.74, up=tuple(np.cross(way, (0, 0, 1))), tips=(0.06, 0.06)), on(limbed), closed=True, mirror=True, share=0.85, fine=1.2)
        f.add(name + 'b', placed(P.dome((0.047, 0.043, 0.075), (0, PI * 0.60), power=1.55), at(*(k - unit(k - (h + e) / 2) * 0.006), axis(unit(k - (h + e) / 2)))), on(horny), closed=True, mirror=True, share=0.7, fine=1.0)
        down = unit(e - k)
        f.add(name + 'b', swept(curve([k, k * 0.6 + e * 0.4 + (0.012, 0, 0.010), e]), soft((0, 0.040), (0.3, 0.040), (0.8, 0.050), (1, 0.036)), flat=0.66, up=tuple(np.cross(down, (1, 0, 0.3))), tips=(0.05, 0.06)), on(shin), closed=True, mirror=True, share=0.85, fine=1.2)
        side = unit(np.cross(down, np.cross((0, 0, 1), way)))
        side = side * (1 if side[0] > 0 else -1)
        spurs = [at(*(k + (e - k) * t + side * 0.022), axis(unit(side * 0.8 + down * 0.7))) for t in (0.42, 0.62, 0.82)]
        f.add(name + 'b', P.dome((0.014, 0.014, 0.075), (0, PI / 2), power=1.3), on(horny), closed=True, mirror=True, copies=spurs, share=0.5, fine=0.7, small=True)
        go = unit(tip - e)
        f.add(name + 'c', swept(curve([e - (0, 0, -0.01), e * 0.55 + tip * 0.45 + (0, 0, 0.012), tip + (0, 0, 0.012)]), lambda t: lerp(0.027, 0.018, t) * (1 + 0.20 * np.abs(np.sin(t * PI * 3))), tips=(0.08, 0.10)), on(limbed), closed=True, mirror=True, share=0.7, fine=1.0)
        across = unit(np.cross(go, (0, 0, 1)))
        for s in (-1, 1):
            f.add(name + 'c', swept(curve([tip + (0, 0, 0.014), tip + go * 0.045 + across * 0.026 * s + (0, 0, 0.014), tip + go * 0.080 + across * 0.034 * s + (0, 0, -0.008)]), soft((0, 0.012), (1, 0.002))), on(horny), closed=True, mirror=True, share=0.5, fine=0.7, small=True)
    # What closes the ball at both sides. As it stands these are inside.
    boss = placed(P.turned([(0.004, 0.046), (0.050, 0.040), (0.066, 0.026), (0.120, 0.020), (0.160, 0.004), (0.168, -0.030)]), at(0.195, 0.020, 0.470, axis((1, 0, 0), (0, 1, 0))))

    def round_(d):
        d.lay('chitin')
        r = np.sqrt((d.at[..., 1] - 0.02) ** 2 + (d.at[..., 2] - 0.47) ** 2)
        d.h += 0.0030 * np.cos(np.arctan2(d.at[..., 1] - 0.02, d.at[..., 2] - 0.47) * 9) * step(0.07, 0.09, r)
        bronze(d, np.maximum(step(0.070, 0.066, r), step(0.125, 0.129, r)))
        dusty(d, 0.3)
    f.add('shell_l', boss, on(round_), closed=True, mirror='shell_r', share=0.7, fine=1.0)
    return f


if __name__ == '__main__':
    scarab('bare' in sys.argv).write(sys.argv[1], paint='bare' not in sys.argv)
