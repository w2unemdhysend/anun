"""A fire that climbs the picture from below. Eight pictures of one movement, so the tongues really lick."""
import math

import numpy as np

CELLS = 8
# Root x and y, lean in degrees from straight up, length, thickness, its own beat, which way the tip hooks.
TONGUES = [
    (-51, -46, 20, 52, 11.5, 0.0, 1), (-54, -20, 9, 46, 8.6, 0.38, -0.45), (-53, 12, -6, 34, 5.6, 0.7, 1),
    (-36, -52, 14, 33, 10.5, 0.55, -1), (-20, -54, -6, 22, 8.6, 0.9, 1), (-4, -54, 8, 15, 7.4, 0.25, -1), (12, -54, -8, 19, 8.0, 0.65, 1),
    (29, -53, 8, 26, 9.4, 0.12, -1), (46, -48, -16, 44, 11.0, 0.45, 1), (55, -26, -6, 38, 7.6, 0.8, -1), (53, 0, 8, 24, 4.8, 0.2, 1),
]
# The same fire three times over, each inside the last: how long, how thick, how far its beat runs ahead.
SKINS = [('red', 1.0, 1.0, 0.0), ('orange', 0.74, 0.7, 0.05), ('yellow', 0.46, 0.4, 0.1)]


def build(k):
    from kit import TAU, spline

    s = np.linspace(0, 1, 30)
    for c in range(CELLS):
        t = c / CELLS
        for level, (skin, far, fat, ahead) in enumerate(SKINS):
            k.group = f'{skin}{c}'
            n = len(k.objects)
            for i, (x, y, lean, long, thick, beat, hook) in enumerate(TONGUES):
                w = TAU * (t + beat + ahead)
                # A wave runs up the tongue once in every round, and its tip hooks over.
                grow = long * far * (1 + 0.14 * math.sin(w))
                a = np.radians(-lean) + (0.35 + 0.35 * s) * np.sin(w - 5.0 * s) * s ** 0.6 + hook * 0.75 * s ** 2.4
                p = np.array([x, y - 3 * level * 0]) + np.cumsum(np.stack([np.sin(a), np.cos(a)], 1), 0) / len(s) * grow
                r = thick * fat * np.interp(s, [0, 0.15, 0.4, 0.75, 1], [0.8, 1, 0.8, 0.34, 0.01]) + 0.04
                k.tube(np.c_[p, np.full(len(s), 2.0)], r, skin, sides=16)
            foot = spline([(-52, 4, 1), (-54, -26, 1), (-47, -47, 1), (-24, -52, 1), (0, -53, 1), (24, -52, 1), (45, -47, 1), (54, -28, 1), (52, -6, 1)], 80)
            q = np.linspace(0, 1, 80)
            # The lower edge rolls along slowly instead of lying flat.
            swell = 1 + 0.2 * np.sin(q * TAU * 6 + TAU * (t + ahead)) * np.sin(q * math.pi)
            k.tube(foot, np.interp(q, np.linspace(0, 1, 9), [0.3, 4.4, 7.6, 5.6, 4.8, 5.6, 7.4, 4.2, 0.3]) * swell * (1, 0.7, 0.4)[level], skin, sides=14)
            k.blend(len(k.objects) - n, skin, voxel=0.8, smooth=4)
        k.group = f'spark{c}'
        # Sparks torn off the tips.
        for i, (x, y, h, r, beat) in enumerate(((-45, 34, 28, 2.6, 0.1), (-62, 20, 34, 2.0, 0.6), (47, 14, 32, 2.7, 0.35), (62, 2, 30, 1.9, 0.85))):
            u = (t + beat) % 1
            size = r * math.sin(math.pi * min(1, u * 1.02)) ** 0.6
            if size > 0.3:
                k.lathe([(0, -1), (0.62, -0.72), (0.85, -0.2), (0.6, 0.4), (0.2, 1.1), (0, 1.5)], 'spark', 16, sharp=0)
                k.last((x + 2.5 * math.sin(u * 6 + i), y + h * u, 6), (0, 0, 20 * math.sin(u * 7 + i)), (size * 0.8, size * 1.35, size * 0.8))


def paint(p):
    import paint as P

    p.mat('red', '#ea2a2c', shade='#a50f2a', light='#ff5a30', line='#4e0618', soft=0.7, depth=0)
    p.mat('orange', '#ff7f1e', shade='#f4511c', light='#ffa62e', soft=0.7, depth=0)
    p.mat('yellow', '#ffcf3e', shade='#ffae28', light='#fff0a0', soft=0.7, depth=0)
    p.mat('spark', '#ffab2a', shade='#ff6a1f', light='#ffe98a', line='#4e0618', depth=0)
    cells = []
    for c in range(CELLS):
        g = p.group(f'red{c}', outer=1.1, inner=0)
        for skin in ('orange', 'yellow'):
            q = p.group(f'{skin}{c}', outer=0, inner=0)
            # Inner fire lies in the outer one with a soft edge, never past it.
            g = P.over(np.stack([P.blur(q[..., i], 0.28) for i in range(4)], -1) * (g[..., 3:] > 0.99), g)
        cells.append(P.over(p.group(f'spark{c}', outer=0.8, inner=0), g))
    p.move(cells, 'strip', dur='0.88s', cells=CELLS, quality=70)
