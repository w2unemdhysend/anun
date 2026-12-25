"""Clear ice that has grown over two corners."""
import math

import numpy as np

# Foot, way (degrees from straight up, to the right), length, thickness, depth.
BIG = [(48, -54, -17, 49, 8.4, 6), (57, -42, 12, 50, 7.2, 3), (28, -59, -72, 42, 6.4, 9), (55, -56, 44, 26, 6.4, 8), (36, -59, -34, 29, 6.6, 12), (10, -60, -80, 22, 4.6, 11), (56, -24, 30, 24, 4.6, 7)]
SMALL = [(-46, 53, 156, 25, 5.8, 6), (-54, 43, 190, 30, 5.2, 4), (-32, 54, 112, 30, 5.4, 7), (-55, 55, -40, 17, 5.2, 9), (-45, 57, -8, 13, 4.4, 10)]


def crystal(k, x, y, way, long, thick, z, seed):
    """A six-sided needle with a slanted point."""
    rng = np.random.default_rng(seed)
    a = math.radians(way)
    t, side = np.array([math.sin(a), math.cos(a), 0.0]), np.array([math.cos(a), -math.sin(a), 0.0])
    up = np.array([0, 0, 1.0])
    ang = np.linspace(0, math.tau, 6, endpoint=False) + rng.uniform(0.2, 0.7)
    wide = rng.uniform(0.86, 1.14, 6)
    ring = lambda at, r: np.array([x, y, z]) + t * at + (np.cos(ang) * wide * r)[:, None] * side + (np.sin(ang) * wide * r)[:, None] * up
    tip = np.array([x, y, z]) + t * long + side * thick * rng.uniform(-0.35, 0.35) + up * thick * 0.3
    neck = ring(0, thick) + t * (long * 0.7 + rng.uniform(-0.1, 0.1, 6) * long)[:, None]
    v = np.vstack([ring(-thick, thick * 0.72), ring(long * 0.12, thick * 1.02), neck, tip[None]])
    f = [(6 * j + i, 6 * j + (i + 1) % 6, 6 * j + 6 + (i + 1) % 6, 6 * j + 6 + i) for j in range(2) for i in range(6)] + [(12 + i, 12 + (i + 1) % 6, 18) for i in range(6)]
    uv = np.r_[np.zeros(6), np.full(6, 0.15), np.full(6, 0.7), 1]
    k.mesh(v, f, 'ice', np.c_[uv, uv], sharp=4, bevel=0.35)


def build(k):
    for g, group, seed in ((BIG, 'low', 3), (SMALL, 'high', 40)):
        k.group = group
        for i, c in enumerate(g):
            crystal(k, *c, seed + i)


def paint(p):
    import paint as P

    def ice(c, a, n, u, v, ao):
        # Each face has its own tone; the edges are the brightest and the least clear.
        x = 0.5 + 0.5 * n @ np.array([-0.62, 0.55, 0.56])
        c = P.ramp([(0, '#2450c0'), (0.38, '#3f8ff0'), (0.62, '#86d4ff'), (0.84, '#d8f6ff'), (1, '#ffffff')], x * 0.92 + 0.14 * u - 0.13)
        frost = P.smooth(0.3, 0.0, u)
        c = c + (1 - c) * (0.55 * frost)[:, None]
        return c, np.clip(0.5 + 0.42 * P.smooth(0.6, 0.95, x) + 0.35 * P.smooth(0.45, 0.1, x) + 0.4 * frost, 0, 0.95)

    p.mat('ice', '#a6e2ff', hook=ice, line='#1f3f94', crease='#f4fdff')
    p.lay(p.group('high', outer=1.15, inner=0.5, step=1.0), shadow=0.4)
    p.lay(p.group('low', outer=1.15, inner=0.5, step=1.0), shadow=0.45)
    for x, y, r, d in ((37, -13, 10, 0), (62, 2, 8, 1.7), (-40, 28, 8, 3.1)):
        p.glint((x, y), r, dur='4.8s', delay=f'{-d}s')
