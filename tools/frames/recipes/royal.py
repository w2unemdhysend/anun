"""A heavy crown worn askew and a mantle with a fur collar."""
import math

import numpy as np


def build(k):
    from kit import spline, turned

    # ---- the crown, turned round y, then tipped
    at, tip = np.array([25.0, 42.0, 6.0]), (20, 0, -17)
    R = 21.0

    def put(q):
        return turned(np.asarray(q, float), *tip) + at

    def round_(a, y, r=R):
        return np.stack([r * np.sin(a), np.broadcast_to(y, np.shape(a)), r * np.cos(a)], -1)

    k.group = 'cap'
    k.ball('velvet', 1); k.last(put([0, 5, 0]), tip, (R * 0.9, 13.5, R * 0.9))
    k.group = 'crown'
    a = np.linspace(0, math.tau, 141)
    spikes = 7
    q = (a / math.tau * spikes + 0.5) % 1
    # Points with a round valley between them.
    high = 6.5 + 13.5 * np.abs(2 * q - 1) ** 1.35
    s = np.linspace(0, 1, 16)
    out = R * (1 + 0.16 * s ** 1.5)
    y = s[:, None] * high[None]
    v = np.stack([out[:, None] * np.sin(a)[None], y, out[:, None] * np.cos(a)[None]], -1).reshape(-1, 3)
    f = [(i * 141 + j, i * 141 + j + 1, (i + 1) * 141 + j + 1, (i + 1) * 141 + j) for i in range(15) for j in range(140)]
    ob = k.mesh(put(v), f, 'gold', sharp=0)
    m = ob.modifiers.new('thick', 'SOLIDIFY')
    m.thickness, m.offset = 1.5, 0
    for yy, r in ((0.2, 1.9), (6.0, 0.9)):
        k.tube(put(round_(a[:-1], yy, R * (1 + 0.16 * (yy / 14) ** 1.5) + 0.3)), r, 'gold', sides=12, closed=True)
    for i in range(spikes):
        # The points stand half a step on from the seam.
        w = math.tau * (i + 0.5) / spikes
        k.ball('pearl', 2.5, put([R * 1.17 * math.sin(w), 20.6, R * 1.17 * math.cos(w)]), sides=18)
        if math.cos(w) > -0.1:
            k.ball('ruby' if i % 2 == 0 else 'sapphire', 1)
            k.last(put([R * 1.03 * math.sin(w), 8.8, R * 1.03 * math.cos(w)]), (tip[0], math.degrees(w), tip[2]), (2.7, 3.5, 1.8))
            for x in (-0.5, 0.5):
                b = w + x * math.tau / spikes * 0.62
                k.ball('pearl', 0.95, put([R * 1.03 * math.sin(b), 3.1, R * 1.03 * math.cos(b) + 0.4]), sides=12)
    # ---- the mantle: two falls of velvet that part in the middle, a roll of fur along the top
    k.group = 'cloth'
    n, w = 60, 140
    x = np.linspace(-1, 1, w)
    s = np.linspace(0, 1, n)
    top = -39 - 13.5 * (1 - np.abs(x) ** 1.8)
    low = -70 + 5.5 * np.abs(x) ** 2.4
    fold = np.sin(x * 25 + np.sign(x) * 2)
    y = top[None] + (low - top)[None] * s[:, None] - 1.2 * fold[None] * s[:, None] ** 2
    xx = x[None] * (57 + 8 * s[:, None] ** 0.8)
    z = 3 + 5 * np.sin(s * math.pi * 0.55)[:, None] + 2.2 * fold[None] * s[:, None] ** 0.7
    f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(n - 1) for j in range(w - 1)]
    k.mesh(np.stack([xx, y, z], -1).reshape(-1, 3), f, 'velvet', np.stack(np.meshgrid(s, x, indexing='ij'), -1).reshape(-1, 2), sharp=0)
    k.group = 'fur'
    m = len(k.objects)
    line = spline([(-60, -33, 7), (-48, -40.5, 9), (-26, -49, 11), (0, -54, 12), (26, -49, 11), (48, -40.5, 9), (60, -33, 7)], 46)
    rng = np.random.default_rng(2)
    for i, c in enumerate(line):
        k.ball('fur', 1, sides=14)
        k.last(c + rng.uniform(-0.6, 0.6, 3), (0, 0, 0), (4.6, 6.6 + 0.8 * math.sin(i * 2.1), 5.0))
    k.blend(len(k.objects) - m, 'fur', voxel=0.7, smooth=3)
    for i in range(3, 45, 6):
        for dy in ((2.0,) if i % 4 else (-2.2,)):
            c = line[i]
            k.tube([c + [0, dy + 2.2, 5.0], c + [0.4, dy, 5.6], c + [0, dy - 2.6, 5.0]], [0.35, 1.25, 0.1], 'spot', sides=10)
    k.group = 'clasp'
    k.lathe([(5.6, 0), (5.6, 1.2), (4.4, 2.2), (3.7, 2.0)], 'gold', 32, sharp=30)
    k.last((0, -54, 16), (90, 0, 0))
    k.ball('ruby', 1); k.last((0, -54, 18), (0, 0, 0), (3.6, 3.6, 2.2))


def paint(p):
    p.mat('gold', '#f2ae36', shade='#a4501c', light='#fff0a0', line='#2a0e10', crease='#6a2c12', soft=0.45, gloss=0.55, tight=0.55, depth=0.55, inside='#a85a20')
    p.mat('velvet', '#c01a3a', shade='#5a0a34', light='#ff5a5a', line='#2a0412', soft=0.8, depth=0.7)
    p.mat('fur', '#fff4e2', shade='#c4a4b8', light='#ffffff', line='#3a1a2a', soft=0.6, depth=0.9)
    p.mat('spot', '#2a1a2a', lit=True, quiet=True)
    p.mat('pearl', '#fff0dc', shade='#c090a8', light='#ffffff', line='#2a0e10', soft=0.4, gloss=0.8)
    p.mat('ruby', '#f02a44', shade='#8a0a34', light='#ff9a8a', line='#2a0e10', soft=0.4, gloss=1.0, tight=0.5)
    p.mat('sapphire', '#2f74ff', shade='#1a2a9a', light='#9ad0ff', line='#2a0e10', soft=0.4, gloss=1.0, tight=0.5)
    p.lay(p.group('cloth', outer=1.25, inner=0.4, step=3), shadow=0.45)
    p.lay(p.group('fur', outer=1.2, inner=0), shadow=0.45)
    p.lay(p.group('clasp', outer=1.1, inner=0.45), shadow=0.5)
    p.lay(p.group('cap', outer=1.0, inner=0), shadow=0)
    p.lay(p.group('crown', outer=1.3, inner=0.5), shadow=0.55)
    p.glint((12, 47), 10, ink='#fffbe0', dur='4.4s')
    p.glint((45, 53), 7, ink='#fffbe0', dur='4.4s', delay='-2.2s')
