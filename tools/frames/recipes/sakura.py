"""One branch in bloom, from the lower left up and across."""
import math

import numpy as np


def bloom(k, at, size, turn, tilt=(-16, 10), mat='petal', opened=1.0):
    """Five petals with a notch at the tip."""
    from kit import turned

    s = np.linspace(0, 1, 15)
    c = np.linspace(-1, 1, 13)
    for i in range(5):
        # Width along the petal, and how far each strand of it reaches: the middle one stops short.
        w = 0.44 * np.sin(np.pi * (0.1 + 0.62 * s)) ** 0.9
        long = 1.0 - 0.2 * np.exp(-((c / 0.2) ** 2)) - 0.26 * np.abs(c) ** 3
        v = np.stack([w[:, None] * c[None], s[:, None] * long[None], 0.16 + 0.2 * s[:, None] ** 2 * opened * -1 + 0.3 * s[:, None] + 0.14 * c[None] ** 2], -1).reshape(-1, 3)
        v = turned(v, 0, 0, 72 * i) + [0, 0, 0.03 * (i % 2)]
        f = [(a * 13 + b, a * 13 + b + 1, (a + 1) * 13 + b + 1, (a + 1) * 13 + b) for a in range(14) for b in range(12)]
        uv = np.stack(np.meshgrid(s, (c + 1) / 2, indexing='ij'), -1).reshape(-1, 2)
        k.mesh(v * size, f, mat, uv, sharp=0)
        k.last(at, (*tilt, turn))
    rot = lambda p: np.array(at) + turned(np.array(p, float) * size, *tilt, turn)
    for i in range(6):
        a = math.tau * i / 6 + 0.3
        tip = (0.3 * math.cos(a), 0.3 * math.sin(a), 0.46)
        k.tube([rot((0, 0, 0.18)), rot((tip[0] * 0.6, tip[1] * 0.6, 0.36)), rot(tip)], 0.022 * size, 'thread', sides=6)
        k.ball('pollen', 0.062 * size, rot(tip), sides=10)
    k.ball('heart', 0.13 * size, rot((0, 0, 0.2)), sides=14)


def build(k):
    from kit import spline

    k.group = 'branch'
    main = spline([(-61, -62, 3), (-57, -36, 4), (-61, -10, 5), (-54, 16, 5), (-56, 38, 5), (-42, 53, 5), (-18, 57, 5), (4, 63, 4), (24, 64, 3)], 160)
    s = np.linspace(0, 1, 160)
    k.tube(main, np.interp(s, [0, 0.5, 1], [4.8, 3.2, 0.8]) + 0.35 * np.sin(s * 70), 'bark', sides=16)
    for line, r in (([(-60, -14, 5), (-49, -4, 7), (-43, 6, 8)], 1.7), ([(-55, 40, 5), (-66, 50, 5), (-68, 62, 5)], 1.7), ([(-18, 57, 5), (-6, 50, 7), (6, 49, 8)], 1.4), ([(-58, -38, 4), (-66, -32, 4), (-67, -22, 4)], 1.4)):
        k.tube(spline(line, 24), np.linspace(r, r * 0.5, 24), 'bark', sides=12)
    k.group = 'far'
    bloom(k, (-60, 42, 7), 12, 20, (18, -14), 'pale')
    bloom(k, (-62, -28, 7), 10, 50, (10, -20), 'pale')
    bloom(k, (22, 63, 6), 9.5, 12, (18, 20), 'pale')
    bloom(k, (5, 51, 8), 9, 40, (-30, 14), 'pale')
    k.group = 'near'
    bloom(k, (-45, 51, 13), 17, 6, (-12, 12))
    bloom(k, (-57, 14, 12), 13.5, 33, (-10, -18))
    bloom(k, (-22, 60, 11), 13, -14, (14, 6))
    bloom(k, (-53, -54, 11), 15.5, 14, (-14, 14))
    k.group = 'buds'
    for x, y, a in ((-41, 9, -40), (35, 65.5, -70), (-69, 66, 10), (-38, -61, -110)):
        k.tube([(x - 3 * math.sin(math.radians(-a)) * 1.6, y - 3 * math.cos(math.radians(a)) * 1.6, 7), (x, y, 8)], 0.8, 'calyx', sides=8)
        k.ball('bud', 1); k.last((x, y, 8), (0, 0, a), (2.7, 3.7, 2.6))
        k.ball('calyx', 1); k.last((x + 2.4 * math.sin(math.radians(a)), y - 2.4 * math.cos(math.radians(a)), 8.2), (0, 0, a), (2.0, 1.8, 2.0))
    k.group = 'fall'
    t, c = np.linspace(0, 1, 14), np.linspace(-1, 1, 11)
    w = 4.0 * np.sin(np.pi * (0.1 + 0.62 * t)) ** 0.9
    v = np.stack([w[:, None] * c[None], (t[:, None] * (1 - 0.2 * np.exp(-((c[None] / 0.2) ** 2)) - 0.24 * np.abs(c[None]) ** 3) - 0.5) * 9, 6 * (t[:, None] - 0.5) ** 2 + 1.2 * c[None] ** 2], -1).reshape(-1, 3)
    k.mesh(v, [(a * 11 + b, a * 11 + b + 1, (a + 1) * 11 + b + 1, (a + 1) * 11 + b) for a in range(13) for b in range(10)], 'petal', np.stack(np.meshgrid(t, (c + 1) / 2, indexing='ij'), -1).reshape(-1, 2), sharp=0)


def paint(p):
    base = dict(line='#5a1238', soft=0.6, depth=0.45, cool='#8a2a8a', warm='#fff0e0')
    p.mat('petal', [(0, '#f0447f'), (0.3, '#ff86b0'), (0.75, '#ffc0d6'), (1, '#ffdbe6')], shade='#d9588f', light='#fff2f6', crease='#c0407a', **base)
    p.mat('pale', [(0, '#e85a90'), (0.35, '#ff9fc0'), (1, '#ffd0e0')], shade='#c25a96', light='#ffe8f0', crease='#b04482', **base)
    p.mat('bark', '#6b4348', shade='#33182c', light='#b0806a', line='#1f0c1a', soft=0.35, depth=0.7)
    p.mat('thread', '#ffe9b8', line='#c0407a', quiet=True)
    p.mat('pollen', '#ffc93c', light='#fff0a0', line='#a03a4a')
    p.mat('heart', '#d42a68', line='#a0205a', quiet=True)
    p.mat('bud', '#ff7fae', shade='#d04a88', light='#ffd0e0', line='#5a1238', soft=0.5)
    p.mat('calyx', '#8a3a4a', shade='#4a1a34', light='#c06a64', line='#1f0c1a')
    p.lay(p.group('branch', outer=1.15, inner=0.5), shadow=0.5)
    p.lay(p.group('buds', outer=1.0, inner=0.4), shadow=0.4)
    p.lay(p.group('far', outer=1.1, inner=0.45, step=0.7), shadow=0.45)
    p.lay(p.group('near', outer=1.2, inner=0.5, step=0.7), shadow=0.5)
    fall = p.group('fall', outer=0.9, inner=0)
    # They fall beside the face, not over it.
    for d, l, x in ((8, 1.2, -62), (10.5, 6.5, 42), (9.2, 4, -56)):
        p.move(p.moved(fall, x, 0), 'drift', tag='petal', dur=f'{d}s', delay=f'{-l}s')
