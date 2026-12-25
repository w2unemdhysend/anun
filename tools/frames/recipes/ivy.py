"""Ivy that hangs down one side."""
import math

import numpy as np


def leaf(k, at, turn, size, tilt, mat='leaf'):
    """Five lobes round a middle vein, folded a little."""
    a = np.linspace(0, math.tau, 91)[:-1]
    # Radius by direction from the tip: long point, two shoulders, two small ears, a notch at the stalk.
    deg = np.degrees(np.abs((a + math.pi) % math.tau - math.pi))
    r = np.interp(deg, [0, 14, 32, 56, 78, 108, 128, 155, 172, 180], [1.3, 0.92, 0.66, 1.0, 0.68, 0.84, 0.72, 0.62, 0.34, 0.2])
    rings = np.linspace(0, 1, 9)[1:]
    v, uv = [(0, 0, 0)], [(0, 0.5)]
    for q in rings:
        x, y = np.sin(a) * r * q, np.cos(a) * r * q
        z = 0.2 * np.abs(x) - 0.3 * q ** 2 * (0.6 + 0.4 * np.cos(a * 5))
        v += list(zip(x, y, z))
        uv += list(zip(np.full(90, q), a / math.tau))
    f = [(0, 1 + i, 1 + (i + 1) % 90) for i in range(90)]
    f += [(1 + 90 * j + i, 1 + 90 * (j + 1) + i, 1 + 90 * (j + 1) + (i + 1) % 90, 1 + 90 * j + (i + 1) % 90) for j in range(7) for i in range(90)]
    k.mesh(np.array(v) * size, [q[::-1] for q in f], mat, uv, sharp=0)
    k.last(at, (*tilt, turn))


def vine(k, line, sizes, seed, r=1.7):
    from kit import spline, unit

    rng = np.random.default_rng(seed)
    p = spline(line, 160)
    k.tube(p, np.linspace(r, r * 0.45, 160), 'stem', sides=12)
    n = len(sizes)
    for i, size in enumerate(sizes):
        j = int((0.05 + 0.95 * i / max(1, n - 1)) * 158)
        t = unit(p[min(j + 2, 159)] - p[j - 2])
        way = math.degrees(math.atan2(-t[0], t[1]))
        side = 1 if i % 2 else -1
        last = i == n - 1
        turn = way + (0 if last else side * rng.uniform(48, 84))
        out = np.array([-math.sin(math.radians(turn)), math.cos(math.radians(turn)), 0])
        at = p[j] + out * size * 0.62 + [0, 0, 3 + (i % 3) * 2.2]
        k.tube([p[j], (p[j] + at) / 2 + [0, 0, 1], at], [0.7, 0.55, 0.45], 'stem', sides=8)
        leaf(k, at, turn, size, (rng.uniform(-22, 12), rng.uniform(-22, 22)), 'young' if i > n - 4 else 'leaf')


def build(k):
    k.group = 'top'
    vine(k, [(58, 58, 5), (44, 55, 6), (26, 57, 6), (6, 54, 6), (-14, 57, 5), (-32, 54, 5)], [12.5, 12, 11, 9.6, 8.6, 7, 5.6, 4.6], 4)
    k.group = 'side'
    vine(k, [(50, 56, 5), (53, 40, 6), (50, 22, 6), (54, 4, 6), (50, -14, 5), (54, -32, 5), (51, -48, 4)], [13, 12.6, 12.2, 11.4, 10.6, 9.6, 8.6, 7.4, 6.2, 5.2], 9, 1.9)
    k.group = 'knot'
    leaf(k, (51, 53, 14), 28, 14, (-10, 12))


def paint(p):
    import paint as P

    def veins(c, a, n, u, v, ao):
        deg = np.abs((v + 0.5) % 1 - 0.5) * 360
        ink = np.zeros(len(u))
        for d in (0, 56, 108):
            ink = np.maximum(ink, 1 - P.smooth(0.028, 0.06, np.sin(np.radians(np.minimum(90, np.abs(deg - d)))) * u))
        c = c + (P.rgb('#cdeea0') - c) * (ink * 0.62 * (u < 0.86))[:, None]
        return c, a

    p.mat('leaf', '#2f8f4a', shade='#0f4a44', light='#8fdc72', line='#07241f', crease='#0c3b34', soft=0.5, depth=0.7, hook=veins)
    p.mat('young', '#74bf46', shade='#23754a', light='#d3f58a', line='#07241f', crease='#1b5a3c', soft=0.5, depth=0.7, hook=veins)
    p.mat('stem', '#7a5a42', shade='#3a2434', light='#c09a6a', line='#1a0f16', soft=0.4)
    p.lay(p.group('top', outer=1.15, inner=0.5, step=1.0), shadow=0.5)
    p.move(p.group('side', outer=1.15, inner=0.5, step=1.0), 'sway', pivot=(54, 56), dur='4.8s', turn='2.2deg')
    p.move(p.group('knot', outer=1.15, inner=0.5), '', tag='knot')
