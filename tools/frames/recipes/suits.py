"""The four suits of the game as heavy enamel tokens: two pairs, thrown rather than placed."""
import math

import numpy as np


def token(k, name, outline, at, turn, r):
    """A gold setting with a cut stone in it. `outline` is about one unit wide."""
    from kit import turned

    at = np.array(at, float)
    o = np.asarray(outline, float) * r
    put = lambda p: turned(np.c_[p, np.zeros(len(p))], 0, 0, turn)[:, :2] + at[:2]
    k.plate([put(o)], 7, 'gold', bevel=2.0, z=at[2])
    # The stone: a flat table, one row of slopes down to the setting.
    n = len(o)
    low, high = put(o * 0.8), put(o * 0.5)
    v = np.vstack([np.c_[low, np.full(n, at[2] + 3.2)], np.c_[high, np.full(n, at[2] + 6.6)], [[*put(np.zeros((1, 2)))[0], at[2] + 6.6]]])
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    k.mesh(v, [q[::-1] for q in f] if np.cross(o[0], o[1]) < 0 else f, name, sharp=8)


def build(k):
    from kit import rounded

    ring = lambda n, r, start=90: [(r * math.cos(math.radians(start + 360 * i / n)), r * math.sin(math.radians(start + 360 * i / n))) for i in range(n)]
    star = [(r * math.cos(math.radians(90 + 36 * i)), r * math.sin(math.radians(90 + 36 * i))) for i, r in enumerate([1.18, 0.62] * 5)]
    k.group = 'low'
    token(k, 'green', np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) * 0.86, (-24, -54, 5), 13, 14)
    token(k, 'red', np.array(ring(3, 1.28)) - [0, 0.12], (-47, -37, 13), 12, 19)
    k.group = 'high'
    token(k, 'blue', ring(12, 1.0, 15), (51, 28, 5), 0, 13.5)
    token(k, 'yellow', star, (41, 49, 13), -14, 19)


def paint(p):
    gold = dict(metal=[(-1, '#6b3415'), (-0.5, '#d88a2c'), (-0.2, '#8a4a1c'), (0.05, '#5a2a14'), (0.3, '#f0b048'), (0.55, '#fff2c0'), (1, '#e8a03c')], line='#2a0e10')
    p.mat('gold', '#e8a63c', **gold)
    for name, base, shade, light in (('red', '#f0303a', '#9c0f35', '#ff8a78'), ('yellow', '#ffc21c', '#e0701a', '#fff0a0'), ('blue', '#2c78ff', '#1a34b0', '#8ad0ff'), ('green', '#1fb04c', '#0c6450', '#9cf08a')):
        p.mat(name, base, shade=shade, light=light, line='#2a0e10', crease=light, soft=0.55, gloss=0.35, tight=0.2, depth=0.3)
    p.lay(p.group('low', outer=1.3, inner=0.35, step=1.2), shadow=0.5)
    p.move(p.group('high', outer=1.3, inner=0.35, step=1.2), 'bob', pivot=(46, 40), dur='3.4s', far='1.2cqh', turn='2deg')
    p.glint((-53, -29), 9, dur='4.6s')
    p.glint((36, 57), 9, dur='4.6s', delay='-2.4s')
