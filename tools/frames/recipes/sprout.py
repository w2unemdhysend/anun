"""Two leaves that have come up out of the picture, and a ladybird on its way there."""
import math

import numpy as np


def leaf(k, way, long, wide, z, droop):
    """A broad leaf from the origin; `way` is where it leaves, in degrees from straight up."""
    from kit import unit

    s = np.linspace(0, 1, 46)
    a = np.radians(way + droop * s ** 1.5)
    p = np.cumsum(np.stack([np.sin(a), np.cos(a)], 1), 0) / len(s) * long
    p = np.c_[p, z + 7 * np.sin(s * math.pi * 0.9)]
    w = wide * np.sin(np.pi * s ** 0.78) ** 0.85
    t = unit(np.gradient(p, axis=0))
    left = np.c_[-t[:, 1], t[:, 0], np.zeros(len(s))]
    k.strap(p, w, 'leaf', face=unit(np.array([0, 0, 1.0]) + left * 0.12), cup=0.38, wave=0.05, waves=2.4, across=21, thick=0.8)


def build(k):
    from kit import spline

    k.group = 'sprout'
    stem = spline([(3, 40, 4), (1.5, 45, 5), (-1.5, 50, 5), (0, 54, 5)], 40)
    k.tube(stem, np.linspace(2.9, 2.1, 40), 'stem', sides=16)
    n = len(k.objects)
    leaf(k, -52, 38, 11.5, 6, -66)
    leaf(k, 50, 31, 9.5, 8, 66)
    for i in range(n, len(k.objects)):
        k.objects[i]['ob'].location = (0, 53, 0)
    k.ball('stem', 2.6, (0, 53.2, 6))
    # Earth pushed up around the foot of it.
    k.group = 'earth'
    n = len(k.objects)
    for x, y, rx, ry in ((2, 45.5, 17, 6.6), (-10, 45, 11, 4.4), (14, 45, 11, 4.8)):
        k.ball('earth', 1)
        k.last((x, y, 3), (0, 0, 0), (rx, ry, 5.5))
    for x, y, r in ((-20, 46, 2.4), (24, 46.2, 2.8), (9, 50.6, 2.3), (-6, 50, 2.0), (18, 49, 1.9)):
        k.ball('earth', 1, sides=10)
        k.last((x, y, 4), (20, 30, x * 3), (r * 1.2, r, r))
    k.blend(len(k.objects) - n, 'earth', voxel=0.7, smooth=2)
    for x, y, r in ((-29, 51.5, 1.5), (31, 52, 1.8)):
        k.ball('earth', 1, sides=8)
        k.last((x, y, 7), (20, 30, x), (r, r * 0.8, r))
    k.group = 'bug'
    c = np.array([48.0, -22.0, 5.0])
    k.ball('ink', 1); k.last(c + [1.8, 6.2, 0], (0, 0, 0), (4.0, 3.4, 3.2))
    for m in (-1, 1):
        k.ball('wing', 1); k.last(c + [0.0 + m * 0.5, 0, 0], (0, m * 6, -14), (6.8, 7.8, 5.6))
        for y in (-3.4, 0.4, 4.0):
            t = np.linspace(0, 1, 10)
            k.tube(np.c_[c[0] + m * (5.5 + 5 * t), c[1] + y + 1.2 * m * t - 2.2 * t ** 2, np.full(10, 1.2)], 0.62, 'ink', sides=8)
        t = np.linspace(0, 1, 12)
        k.tube(np.c_[c[0] + 1.9 + m * (1.4 + 2.6 * t), c[1] + 8.6 + 4 * t - 1.3 * t ** 2, np.full(12, 5.0)], 0.5, 'ink', sides=8)
    t = np.linspace(-1, 1, 30)
    k.tube(np.c_[c[0] + 1.6 * t, c[1] + 7.0 * t, c[2] + 5.9 * np.sqrt(1 - (t * 0.9) ** 2) + 0.1], 0.5, 'ink', sides=8)
    for x, y, r in ((-3.4, 2.9, 1.5), (3.6, 1.6, 1.6), (-3.7, -2.6, 1.4), (2.4, -3.8, 1.3)):
        k.ball('ink', 1); k.last(c + [x, y, 4.7 - 0.05 * (x * x + y * y)], (0, 0, 0), (r, r, 0.9))


def paint(p):
    def vein(c, a, n, u, v, ao):
        import paint as P

        d = np.abs(v - 0.5)
        rib = 1 - P.smooth(0.012, 0.03, d)
        side = 1 - P.smooth(0.05, 0.12, np.abs(((u * 5.4 - d * 1.5) % 1) - 0.5))
        k = np.maximum(rib, side * 0.5 * (d < 0.4) * (u > 0.08) * (u < 0.86))
        return c + (P.rgb('#d6f79a') - c) * (k * 0.75)[:, None], a

    p.mat('leaf', [(0, '#3fae45'), (0.6, '#62c84a'), (1, '#9be05c')], shade='#157050', light='#d2f586', line='#0c3426', crease='#1b6a42', soft=0.55, depth=0.35, hook=vein)
    p.mat('stem', '#6cc552', shade='#24804a', light='#c6f08a', line='#0c3426', soft=0.5)
    p.mat('earth', '#8a5238', shade='#4a2434', light='#c98a58', line='#2a1018', soft=0.35, depth=0.6)
    p.mat('wing', '#f0323a', shade='#97123a', light='#ff8a70', line='#2a0814', soft=0.5, gloss=0.8, tight=0.6)
    p.mat('ink', '#2a1722', shade='#160a12', light='#5a4050', line='#160a12', quiet=True)
    p.move(p.group('sprout', outer=1.35, inner=0.6, step=1.5), 'sway', pivot=(3, 44), dur='3.6s', turn='3.5deg')
    p.move(p.group('earth', outer=1.3, inner=0.5), '', tag='earth')
    p.lay(p.group('bug', outer=1.1, inner=0.45), shadow=0.45)
