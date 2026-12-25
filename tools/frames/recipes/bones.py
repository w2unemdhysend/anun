"""Bony hands that hold the picture from behind."""
import math

import numpy as np


def bone(k, a, b, r, ends=1.5):
    """One bone from a to b: thin in the middle, a knuckle at each end."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    s = np.linspace(0, 1, 22)[:, None]
    k.tube(a + (b - a) * s, r * (0.72 + 0.5 * (2 * s[:, 0] - 1) ** 4), 'bone', sides=16)
    t = (b - a) / np.linalg.norm(b - a)
    side = np.array([-t[1], t[0], 0.0])
    for p, m in ((a, 1), (b, -1)):
        for j in (-1, 1):
            k.ball('bone', r * 0.86 * ends / 1.5, p + t * m * r * 0.35 + side * j * r * 0.5)


def hand(k, group, at, turn, flip, size=1.0, spread=(-26, -7, 11, 30)):
    """Four fingers come over the edge, the wrist stays behind. Made as if it came from the left."""
    from kit import turned

    k.group = group
    at = np.array(at, float)

    def put(p):
        q = np.array(p, float) * size
        q[..., 0] *= flip
        return turned(q, 0, 0, turn * flip) + at

    for i, a in enumerate(spread):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        y = (i - 1.5) * 7.6
        # Out from behind, round the edge, and onto the picture.
        root = np.array([9, y * 0.8, -7])
        knuckle = np.array([-6.6 + abs(i - 1.4) * 1.3, y, -1.0])
        long = (6.0, 7.4, 7.8, 6.4)[i]
        p1 = np.array([2.0, y + 1.6 * s, 6.5])
        p2 = p1 + [long * c, long * s, 0.6]
        p3 = p2 + [long * 0.8 * c, long * 0.8 * s, -4.2]
        for u, v, r in ((root, knuckle, 2.2), (knuckle + [0.4, 0, 2.2], p1, 2.25), (p1 + [1.6 * c, 1.6 * s, 0], p2, 1.95)):
            bone(k, put(u), put(v), r * size)
            k.blend(5, 'bone', voxel=0.4, smooth=4)
        q = np.linspace(0, 1, 14)[:, None]
        k.tube(put(p2 + [1.5 * c, 1.5 * s, 0] + (p3 - p2) * q), np.interp(q[:, 0], [0, 0.25, 0.75, 1], [2.1, 1.5, 1.1, 0.3]) * size, 'bone', sides=14)


def build(k):
    hand(k, 'left', (-54, -22, 0), 12, 1, 1.28, spread=(-20, -6, 7, 20))
    hand(k, 'right', (54, 24, 0), 2, -1, 1.28, spread=(-20, -7, 6, 18))


def paint(p):
    p.mat('bone', '#efe2c4', shade='#8d6f86', light='#fffaf0', line='#1a0f1e', crease='#5a3f5a', soft=0.45, depth=0.9, bounce='#b85a78', cool='#4a2a6a')
    for i, (g, m) in enumerate((('left', 1), ('right', -1))):
        p.move(p.group(g, outer=1.3, inner=0.55), 'twitch', at='both', tag=g, pivot=(-58 * m, -14 * m), dur='4.6s', delay=f'{-2.1 * i}s', turn=f'{-4 * m}deg')
