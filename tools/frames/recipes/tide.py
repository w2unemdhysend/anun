"""A wave that rises from below and curls over on one side."""
import math

import numpy as np

# Height of the water from left to right, for the swell in front and the one behind.
FRONT = ([-72, -60, -44, -28, -10, 8, 26, 44, 60, 72], [-49, -43, -40, -45, -50, -50, -45, -40, -41, -46])
REAR = ([-72, -58, -42, -24, -6, 14, 34, 52, 72], [-33, -33, -41, -44, -39, -36, -40, -44, -40])


def swell(k, line, mat, z, thick, low=-70):
    """A sheet of water: a round upper edge, then a slope that comes towards the viewer."""
    x = np.linspace(-71, 71, 150)
    top = np.interp(x, *line)
    top = np.convolve(np.pad(top, 9, 'edge'), np.ones(19) / 19, 'valid')
    end = np.clip((1 - np.abs(x) / 71) * 9, 0, 1) ** 0.5
    s = np.linspace(0, 1, 40)
    low = low + 2.2 * np.sin(x * 0.12 + 1) + 8 * np.clip(np.abs(x) / 71 - 0.55, 0, 1) ** 2 / 0.2
    y = top[None] - (top[None] - low[None]) * s[:, None] ** 1.3 * end[None]
    d = z + thick * (np.sqrt(np.clip(1 - (1 - s) ** 5, 0, 1))[:, None] - 1) + 1.3 * np.sin(x[None] * 0.16 + s[:, None] * 5) * s[:, None]
    v = np.stack([np.repeat(x[None], 40, 0), y, d], -1).reshape(-1, 3)
    uv = np.stack(np.meshgrid(s, np.linspace(0, 1, 150), indexing='ij'), -1).reshape(-1, 2)
    f = [(i * 150 + j, (i + 1) * 150 + j, (i + 1) * 150 + j + 1, i * 150 + j + 1) for i in range(39) for j in range(149)]
    k.mesh(v, f, mat, uv, sharp=0)
    return x, top


def foam(k, points, seed, size=2.6):
    rng = np.random.default_rng(seed)
    n = len(k.objects)
    for q in points:
        r = size * rng.uniform(0.62, 1.2)
        k.ball('foam', r, (q[0] + rng.uniform(-1, 1), q[1] + rng.uniform(-0.8, 0.8), q[2]), sides=16)
    k.blend(len(k.objects) - n, 'foam', voxel=0.55, smooth=3)


def build(k):
    from kit import spline, unit

    k.group = 'rear'
    x, top = swell(k, REAR, 'deep', 3, 5)
    k.group = 'curl'
    # The breaker: a horn of water that climbs the right side, leans in and rolls over.
    line = spline([(60, -60, 5), (63, -38, 6), (64, -10, 7), (62, 14, 8), (55, 31, 9), (45, 35, 10), (38, 28, 11), (43, 21, 11)], 120)
    s = np.linspace(0, 1, 120)
    k.tube(line, np.interp(s, [0, 0.25, 0.5, 0.72, 0.9, 1], [15, 12.4, 9.6, 6.9, 4.0, 1.5]), 'water', sides=30, flat=0.55)
    t = unit(np.gradient(line, axis=0))
    out = np.c_[t[:, 1], -t[:, 0], np.zeros(120)]
    # Water runs up it in stripes.
    for j, (o, a, b) in enumerate(((0.45, 10, 96), (0.05, 4, 84), (-0.4, 16, 102))):
        r = np.interp(s, [0, 0.25, 0.5, 0.72, 0.9, 1], [15, 12.4, 9.6, 6.9, 4.0, 1.5])
        q = line - out * (r * o)[:, None] + [0, 0, 1] * (r * 0.55 * math.sqrt(1 - o * o))[:, None]
        w = np.sin(np.linspace(0, math.pi, b - a)) ** 0.7 * np.interp(np.arange(a, b), [0, 119], [1.5, 0.7])
        k.tube(q[a:b], w + 0.03, 'stripe', sides=10, flat=0.4)
    k.group = 'crest'
    edge = line - out * np.interp(s, [0, 0.25, 0.5, 0.72, 0.9, 1], [15, 12.4, 9.6, 6.9, 4.0, 1.5])[:, None]
    foam(k, [e + [0, 0, 1.5] for e in edge[34::3]] + [(44, 19, 12), (39.5, 18, 12), (48, 17, 12), (36.5, 24, 12), (43, 14, 11)], 3, 3.3)
    k.group = 'front'
    x, top = swell(k, FRONT, 'water', 13, 6)
    k.group = 'cap'
    foam(k, [(x[i], top[i] - 0.5, 13.5) for i in range(5, 146, 3)], 8, 2.3)
    k.group = 'spray'
    for x, y, r in ((24, 37, 2.4), (20, 46, 1.6), (44, 47, 1.8), (-55, -28, 2.2), (-64, -20, 1.5), (-45, -30, 1.4), (30, 47, 1.2)):
        k.ball('drop', r, (x, y, 14))


def paint(p):
    import paint as P

    def water(lo, hi):
        def hook(c, a, n, u, v, ao):
            return c, a * np.interp(u, [0, 0.2, 1], [lo, hi, 0.96])

        return hook

    p.mat('water', '#2f9fe8', shade='#1a4fc0', light='#8ae6ff', line='#0c2468', crease='#1a49b4', soft=0.8, gloss=0.35, tight=0.4, depth=0.35, hook=water(0.8, 0.86))
    p.mat('deep', '#1f63d0', shade='#173a9c', light='#4fb4f4', line='#0c2468', soft=0.8, depth=0.3, hook=water(0.72, 0.82))
    p.mat('stripe', '#a6efff', lit=True, quiet=True, line='#0c2468')
    p.mat('foam', '#f2fcff', shade='#8fc4ee', light='#ffffff', line='#0c2468', soft=0.45, depth=0.7)
    p.mat('drop', '#8ae0ff', shade='#2f78dc', light='#ffffff', line='#0c2468', soft=0.4, gloss=0.7)
    p.move(p.group('rear', outer=1.0, inner=0), 'sway', at='back', tag='back', pivot=(0, -120), dur='4.2s', turn='1.6deg')
    p.lay(p.group('curl', outer=1.2, inner=0), shadow=0.45)
    p.lay(p.group('crest', outer=1.15, inner=0), shadow=0)
    p.lay(p.group('spray', outer=1.0, inner=0), shadow=0.3)
    swell = P.over(p.group('cap', outer=1.1, inner=0), p.group('front', outer=1.2, inner=0))
    p.move(swell, 'sway', tag='swell', pivot=(0, -140), dur='3.4s', turn='1.5deg')
