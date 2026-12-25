"""A gothic portal: clustered columns, an ogee gable with a rose window, candles on the ledge."""
import math

import numpy as np

EAVES = 41


def ogee(w, y0, y1, n=40):
    """Half of the gable's line, from the right eave to the point."""
    from kit import spline

    h = y1 - y0
    return spline([(w, y0), (w * 0.93, y0 + h * 0.26), (w * 0.72, y0 + h * 0.46), (w * 0.42, y0 + h * 0.6), (w * 0.17, y0 + h * 0.74), (0, y1)], n)[:, :2]


def ring(cx, cy, r, n=60):
    a = np.linspace(0, math.tau, n, endpoint=False)
    return np.c_[cx + np.cos(a) * r, cy + np.sin(a) * r]


def foils(cx, cy, r, count, start=90):
    """The outline of a trefoil, quatrefoil and so on: round lobes that meet in points."""
    out = []
    lobe = r * math.sin(math.pi / count) / (1 + math.sin(math.pi / count)) * 1.12
    for i in range(count):
        a = math.radians(start) + math.tau * i / count
        c = np.array([cx + math.cos(a) * (r - lobe), cy + math.sin(a) * (r - lobe)])
        half = math.pi * (0.5 + 1 / count)
        t = np.linspace(a - half, a + half, 14)
        out.append(np.c_[c[0] + np.cos(t) * lobe, c[1] + np.sin(t) * lobe])
    return np.vstack(out)


def candle(k, x, y, r, h, seed):
    rng = np.random.default_rng(seed)
    n = len(k.objects)
    k.lathe([(0, 0), (r * 1.02, 0), (r, h * 0.5), (r * 0.98, h - 1), (r * 0.86, h + 0.5), (r * 0.45, h - 0.4), (0, h - 0.7)], 'wax', 30, sharp=0)
    k.last((x, y, 7))
    for i in range(5):
        a = -0.9 + i * 0.45 + rng.uniform(-0.12, 0.12)
        long = h * rng.uniform(0.25, 0.7)
        s = np.linspace(0, 1, 14)
        p = np.c_[np.full(14, math.sin(a) * r * 0.95), h - 0.2 - long * s, np.full(14, math.cos(a) * r * 0.95)]
        k.tube(p, 0.55 + 0.5 * s ** 3, 'wax', sides=10)
        k.last((x, y, 7))
    k.blend(len(k.objects) - n, 'wax', voxel=0.35, smooth=4)
    k.tube([(x, y + h - 0.6, 7), (x + 0.15, y + h + 0.9, 7), (x + 0.5, y + h + 2.1, 7)], 0.28, 'wick', sides=8)
    return x + 0.4, y + h + 1.6


FIRES = []


def build(k):
    from kit import TAU, spline

    k.group = 'gable'
    half = ogee(59, EAVES - 1, 69.5)
    inner = ogee(52.5, EAVES - 1, 62.5)
    mirror = lambda p: np.c_[-p[:, 0], p[:, 1]]
    out = np.vstack([half, mirror(half)[::-1][1:]])
    low = np.vstack([inner, mirror(inner)[::-1][1:]])
    rose, r = (0, 52), 10.4
    k.plate([np.vstack([out, low[::-1]])], 5, 'stone', bevel=1.3, z=3.5)
    # The wall behind it: one rose of glass in the middle, a small round light on either side.
    k.plate([np.vstack([low, [(-46, 47.5), (46, 47.5)]])], 1.6, 'stone', bevel=0.3, z=1)
    for m in (-1, 1):
        k.lathe([(0.02, 0), (1.7, 0), (3.4, 0)], 'violet', 40)
        k.last((21.5 * m, 53, 2.2), (90, 0, 0))
        k.tube(np.c_[ring(21.5 * m, 53, 3.5), np.full(60, 2.4)], 0.85, 'stone', sides=10, closed=True)
    k.lathe([(r * i / 8 + 0.02, 0) for i in range(9)], 'red', 60)
    k.last((*rose, 2.4), (90, 0, 0))
    k.tube(np.c_[ring(*rose, r), np.full(60, 3.4)], 1.35, 'stone', sides=12, closed=True)
    k.plate([ring(*rose, r - 0.4), foils(*rose, r - 0.8, 6, 60)], 1.0, 'stone', bevel=0.25, z=3)
    k.lathe([(0, -0.5), (1.6, -0.5), (1.3, 0.4), (0.6, 0.9), (0, 1)], 'gem', 6, sharp=20)
    k.last((*rose, 3), (90, 0, 0))
    # Leaves climbing the gable, and the flower on its point.
    for i in (5, 11, 17, 24, 31):
        for m in (1, -1):
            x, y = half[i]
            k.tube([(x * m, y - 0.4, 4), (x * m + 1.4 * m, y + 1.6, 4.6), (x * m + 0.4 * m, y + 3.1, 5)], [1.5, 1.25, 0.5], 'stone', sides=10)
    k.lathe([(1.3, 0), (1, 1.4), (2.1, 2.2), (0.9, 3)], 'stone', 16)
    k.last((0, 67.6, 3.5), (0, 0, 0), 1.25)
    k.group = 'corner'
    k.plate([[(-52, 34), (-52, 51), (-34, 51)]], 2, 'dusk', bevel=0.2, z=-4)
    k.plate([[(51, -34), (51, -50), (35, -50)]], 2, 'dusk', bevel=0.2, z=-4)
    k.group = 'columns'
    n = len(k.objects)
    for dx, z, r in ((0, 5, 2.5), (-3.1, 3, 1.5), (3.1, 3, 1.5)):
        k.lathe([(r, 0), (r, 80)], 'stone', 24)
        k.last((55 + dx, -44, z))
    k.lathe([(5.6, 0), (5.6, 2.4), (4.7, 3.1), (5.1, 4.1), (3.8, 5.2), (3.3, 6)], 'stone', 8, sharp=30)
    k.last((55, -52, 4), (0, 22.5, 0))
    k.lathe([(3.2, 0), (3.6, 0.9), (3.2, 1.6), (4.4, 4.2), (5.9, 5.4), (5.9, 7)], 'stone', 8, sharp=30)
    k.last((55, 35, 4), (0, 22.5, 0))
    for y in (-14, 9):
        k.lathe([(3.4, 0), (4.6, 0.7), (4.6, 1.5), (3.4, 2.2)], 'stone', 24, sharp=30)
        k.last((55, y, 4))
    # Pinnacle: a steep spire on its own little block, hooks on both edges.
    k.lathe([(3.9, 0), (3.9, 4), (4.6, 4.6), (4.6, 5.6), (3, 6.4), (0.7, 22), (1.4, 23), (0.9, 24.2), (0, 25.4)], 'stone', 4, sharp=30)
    k.last((57, 42, 3), (0, 45, 0))
    for y in (52, 57, 62):
        for m in (1, -1):
            w = 2.4 * (66 - y) / 18 + 0.4
            k.tube([(57 + m * w, y, 4), (57 + m * (w + 1.5), y + 1, 4.4), (57 + m * (w + 1.2), y + 2.2, 4.4)], [0.9, 0.8, 0.35], 'stone', sides=8)
    k.mirrored(n)
    k.group = 'ledge'
    for x0, x1 in ((-64, -31), (35, 64)):
        k.plate([[(x0, -57.5), (x1, -57.5), (x1, -53.8), (x0, -53.8)]], 14, 'stone', bevel=0.9, z=5)
        k.plate([[(x0 + 2.5, -61), (x1 - 2.5, -61), (x1 - 2.5, -57.6), (x0 + 2.5, -57.6)]], 10, 'stone', bevel=0.7, z=4)
    k.group = 'wax'
    candle(k, -44, -54, 4.6, 24, 1)
    candle(k, -35.5, -54, 3.6, 12.5, 2)
    candle(k, 44.5, -54, 4.1, 15, 3)
    k.group = 'fire'
    k.lathe([(0, -0.4), (1.3, 0.6), (1.75, 2.2), (1.45, 4), (0.7, 6), (0.15, 7.6), (0, 8)], 'fire', 24, sharp=0)


def paint(p):
    import paint as P

    p.mat('stone', '#4a4358', shade='#191522', light='#a79cba', line='#0d0a14', crease='#15111d', soft=0.3, gloss=0.0, bounce='#8a1f3c', depth=0.9)
    p.mat('gem', '#ffb52e', light='#ffe9a0', line='#0d0a14', gloss=0.6)
    p.mat('red', [(0, '#ffe08a'), (0.35, '#ff7a4a'), (0.75, '#f0203f'), (1, '#a30d2c')], lit=True, line='#0d0a14')
    p.mat('violet', [(0, '#f0c0ff'), (0.6, '#a04cf0'), (1, '#5a1fa8')], lit=True, line='#0d0a14')
    p.mat('wax', '#f3e0c4', shade='#a5718c', light='#fffaf0', line='#2a1020', soft=0.5, gloss=0.35, tight=0.6)
    p.mat('wick', '#2a1020', line='#2a1020')
    fire = [(0, '#ff7a1a'), (0.3, '#ffd24a'), (0.7, '#fff4b8'), (1, '#ffb02a')]
    p.mat('fire', fire, lit=True, line='#e0480c')
    p.mat('dusk', '#241a33', lit=True, line='#0d0a14')
    p.lay(p.group('corner', outer=0, inner=0), 'back')
    p.lay(p.group('gable', outer=1.0, inner=0.5), shadow=0.5)
    p.lay(p.group('columns', outer=1.0, inner=0.5), shadow=0.5)
    p.lay(p.group('ledge', outer=1.0, inner=0.5), shadow=0.5)
    p.lay(p.group('wax', outer=0.95, inner=0.5), shadow=0.5)
    f = p.group('fire', outer=0.45, inner=0)
    f = f + P.halo(f, 4.5, 1.5, '#ff9a3a') * (1 - f[..., 3:])
    for i, (x, y, s) in enumerate(((-43.6, -28.4, 1.1), (-35.1, -39.9, 0.9), (44.9, -37.4, 1.0))):
        p.move(p.moved(f, x, y, s), 'flicker', pivot=(x, y), dur=f'{0.9 + 0.17 * i:.2f}s', delay=f'{-0.31 * i:.2f}s')
