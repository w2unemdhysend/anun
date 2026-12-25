"""A window on a rainy evening: a cat on the sill, something hot in a mug, small warm lamps."""
import math

import numpy as np


def build(k):
    from kit import rim, spline, turned

    k.group = 'window'
    k.plate([rim(6.2, r=5, n=300), rim(-0.6, r=3, n=300)], 5, 'wood', bevel=1.2, z=2.5)
    k.plate([rim(2.2, r=4, n=300), rim(-1.4, r=3, n=300)], 3.4, 'wood', bevel=0.8, z=3)
    k.group = 'curtain'
    # Gathered by a tie on the left: folds run from the rod to the knot and fan out below.
    folds, n = 90, 40
    s = np.linspace(0, 1, n)
    v = np.linspace(0, 1, folds)
    wide = np.interp(s, [0, 0.25, 0.55, 0.62, 0.7, 1], [33, 27, 11.5, 8, 9.5, 15])
    left = np.interp(s, [0, 0.55, 1], [-60, -60.5, -61])
    x = left[:, None] + wide[:, None] * v[None]
    y = np.repeat((58 - 88 * s)[:, None], folds, 1) - 5 * np.sin(v * math.pi)[None] * np.interp(s, [0, 0.6, 1], [0, 1, 0])[:, None]
    z = 6 + 1.7 * np.sin(v * math.tau * 5 + s[:, None] * 1.2) * np.interp(s, [0, 0.6, 1], [1, 0.6, 1])[:, None]
    f = [(i * folds + j, (i + 1) * folds + j, (i + 1) * folds + j + 1, i * folds + j + 1) for i in range(n - 1) for j in range(folds - 1)]
    k.mesh(np.stack([x, y, z], -1).reshape(-1, 3), f, 'cloth', np.stack(np.meshgrid(s, v, indexing='ij'), -1).reshape(-1, 2), sharp=0)
    k.group = 'rod'
    k.tube([(-66, 59, 7), (66, 59, 7)], 1.5, 'brass', sides=16)
    for m in (-1, 1):
        k.ball('brass', 2.7, (67 * m, 59, 7))
    for a in np.linspace(-58, -30, 6):
        b = np.linspace(0, math.tau, 24, endpoint=False)
        k.tube(np.c_[a + np.cos(b) * 0.5, 58.6 + np.sin(b) * 2.6, 7 + np.cos(b) * 2.6], 0.55, 'brass', sides=8, closed=True)
    k.ball('brass', 1)
    k.last((-56.5, 4.8, 8), (0, 0, 8), (5.6, 1.7, 2.6))
    # Lamps on a wire over the free half.
    k.group = 'wire'
    x = np.linspace(-24, 58, 60)
    q = (x + 24) / 82
    hang = np.c_[x, 56 - 6.5 * np.sin(q * math.pi * 2) ** 2 + 1.5 * np.sin(q * 9), np.full(60, 8.0)]
    k.tube(hang, 0.42, 'cord', sides=8)
    k.group = 'lamps'
    for i in (8, 20, 32, 44, 55):
        a = hang[i]
        k.lathe([(0.9, 0), (1.0, -1.6)][::-1], 'cord', 12)
        k.last(a, (0, 0, 6 * math.sin(i)))
        k.ball('lamp', 1)
        k.last(a + [0, -4.0, 0.4], (0, 0, 6 * math.sin(i)), (2.0, 2.7, 2.0))
    k.group = 'sill'
    k.plate([[(-68, -57.6), (68, -57.6), (68, -51.6), (-68, -51.6)]], 18, 'wood', bevel=1.4, z=7)
    k.plate([[(-62, -61.5), (62, -61.5), (62, -58), (-62, -58)]], 12, 'wood', bevel=0.8, z=5)
    # The mug, with a hoop for a handle.
    k.group = 'mug'
    k.lathe([(0, 0), (5.2, 0), (6, 0.8), (6.3, 6), (6.3, 11.2), (5.9, 11.7), (5.5, 11), (5.4, 9.8), (0, 9.8)], 'mug', 36, sharp=50)
    k.last((-40, -51.6, 12), (14, 0, 0))
    k.lathe([(6.36, 3), (6.42, 3), (6.42, 6), (6.36, 6)], 'band', 36, sharp=0)
    k.last((-40, -51.6, 12), (14, 0, 0))
    b = np.linspace(-1.9, 1.9, 24)
    k.tube(np.c_[-34.6 + 4.2 * np.cos(b), -45.6 + 3.9 * np.sin(b), np.full(24, 12.0)], 1.15, 'mug', sides=12)
    # The cat: one loaf with a head on it.
    k.group = 'cat'
    c = np.array([33.0, -51.6, 12.0])
    n = len(k.objects)
    k.ball('fur', 1); k.last(c + [4, 10.5, -1], (0, 0, 0), (19, 11.5, 9.5))
    k.ball('fur', 1); k.last(c + [14, 8.5, 0], (0, 0, 0), (11, 9.5, 9))
    k.ball('fur', 1); k.last(c + [-10, 7, 1], (0, 0, 0), (9, 7.5, 8))
    k.ball('fur', 1); k.last(c + [-10, 14, 6], (0, 0, 5), (10.4, 8.8, 8.5))
    for m in (-1, 1):
        k.ball('fur', 1); k.last(c + [-10 + m * 4.4, 10.4, 11], (0, 0, 0), (4.2, 3.1, 3))
        k.lathe([(4.3, -2), (3.4, 2), (0.5, 7.2), (0, 7.4)], 'fur', 20, sharp=0)
        k.last(c + [-10 + m * 6.4, 19.5, 5], (0, 0, -14 * m + 5), (1, 1, 0.55))
    k.blend(len(k.objects) - n, 'fur', voxel=0.45, smooth=5)
    for m in (-1, 1):
        k.ball('muzzle', 1); k.last(c + [-10 + m * 2.0, 10.6, 13], (0, 0, 0), (2.7, 2.1, 1.9))
        a = np.linspace(math.pi * 1.12, math.pi * 1.88, 14)
        k.tube(np.c_[c[0] - 10 + m * 5 + np.cos(a) * 2.3, c[1] + 15.6 + np.sin(a) * 1.7, np.full(14, c[2] + 14.2 - 0.6 * 1)], 0.5, 'ink', sides=8)
        k.plate([np.array([(-1.7, -1.2), (1.5, -1.0), (0.3, 3.6)]) + [c[0] - 10 + m * 6.5, c[1] + 20.6]], 0.4, 'ear', bevel=0.12, z=c[2] + 8.2)
    k.ball('nose', 1); k.last(c + [-10, 12.4, 15], (0, 0, 0), (1.05, 0.75, 0.6))
    # Stripes lie on the fur.
    body = lambda x: 10.5 + 11.5 * math.sqrt(max(0, 1 - ((x - 4) / 19) ** 2))
    for x in (4.5, 10.5, 16.5):
        a = np.linspace(0, 1, 14)
        top = body(x)
        k.strap(np.c_[c[0] + x + 1.6 * a ** 2, c[1] + top + 0.1 - 8 * a, c[2] + 11.2 * np.sin(np.clip(a * 0.95 + 0.05, 0, 1) * math.pi / 2) ** 0.8], 1.45 * (1 - a) ** 0.6 + 0.1, 'stripe', face=(0, 0.3, 1), cup=-0.1)
    for x, h in ((-13.2, 3.0), (-10, 3.8), (-6.8, 3.0)):
        a = np.linspace(0, 1, 8)
        k.strap(np.c_[np.full(8, c[0] + x), c[1] + 22.6 - (0 if x == -10 else 0.7) - h * a, np.interp(a, [0, 1], [c[2] + 9.2, c[2] + 13.4])], 0.75 * (1 - a) ** 0.5 + 0.1, 'stripe', face=(0, 0.4, 1), cup=0)
    k.group = 'tail'
    p = spline([(c[0] + 14, c[1] + 6, 12), (c[0] + 22, c[1] + 5, 15), (c[0] + 28, c[1] + 2, 18), (c[0] + 29.5, c[1] - 5, 19), (c[0] + 28.5, c[1] - 13, 19), (c[0] + 24, c[1] - 16.5, 19), (c[0] + 20.5, c[1] - 14, 19)], 50)
    k.tube(p, np.interp(np.linspace(0, 1, 50), [0, 0.7, 1], [2.9, 2.6, 2.0]), 'tail', sides=16)
    k.ball('tail', 2.05, p[-1])
    k.blend(2, 'tail', voxel=0.4, smooth=4)
    # Drops on the glass.
    k.group = 'drops'
    rng = np.random.default_rng(12)
    for x, y, r in ((40, 38, 2.1), (28, 43, 1.4), (45, 22, 1.7), (33, 27, 1.1), (43, 6, 1.3), (17, 42, 1.0), (-22, 36, 1.2), (47, 31, 0.9), (37, 14, 0.9), (22, 35, 0.8)):
        k.ball('drop', 1)
        k.last((x, y, 0), (0, 0, 0), (r, r * 1.2, r * 0.7))
    k.group = 'run'
    s = np.linspace(0, 1, 30)
    k.tube(np.c_[0.7 * np.sin(s * 5), 9 - 18 * s, np.zeros(30)], np.interp(s, [0, 0.8, 0.93, 1], [0.12, 0.7, 1.75, 1.2]), 'drop', sides=14, flat=0.7)


def paint(p):
    import paint as P

    wood = dict(shade='#231d45', light='#7d76bd', line='#120e2a', soft=0.35, depth=0.9)
    p.mat('wood', '#4a4388', bounce='#ff9a5c', **wood)
    p.mat('cloth', '#8d86d6', shade='#4b438f', light='#c9c2ff', line='#2a2458', soft=0.7, hook=lambda c, a, n, u, v, ao: (c, 0.62 + 0.3 * (1 - np.clip(n[:, 2], 0, 1)) ** 0.7))
    p.mat('brass', '#e0a24a', shade='#7a3f3a', light='#ffe2a0', line='#2a1430', soft=0.4, gloss=0.6)
    p.mat('cord', '#2a2450', line='#120e2a')
    p.mat('lamp', [(0, '#ffa23a'), (0.5, '#ffd97a'), (1, '#fff3c4')], lit=True, line='#8a3a1a')
    p.mat('mug', '#f3ead8', shade='#9a86b8', light='#ffffff', line='#2a1a3e', soft=0.45, gloss=0.4)
    p.mat('band', '#ff8a6a', shade='#a0506a', light='#ffc09a', line='#2a1a3e', quiet=True)
    p.mat('fur', '#f09a4a', shade='#a8486a', light='#ffd08a', line='#3a1530', soft=0.5, depth=0.7)
    p.mat('tail', '#f09a4a', shade='#a8486a', light='#ffd08a', line='#3a1530', soft=0.5)
    p.mat('stripe', '#c9632e', shade='#8a3550', light='#e58a4a', line='#3a1530', quiet=True)
    p.mat('muzzle', '#ffe8cc', shade='#d99a9a', light='#fff8ea', line='#3a1530', quiet=True)
    p.mat('ear', '#e0708a', lit=True, quiet=True, line='#3a1530')
    p.mat('nose', '#d0506a', lit=True, quiet=True, line='#3a1530')
    p.mat('ink', '#3a1530', lit=True, quiet=True, line='#3a1530')

    def drop(c, a, n, u, v, ao):
        # Bent light: a drop is bright below and dark above, with a spark where the lamp is.
        x = 0.5 - 0.5 * n[:, 1]
        c = P.ramp([(0, '#2c3a78'), (0.5, '#8fa8e8'), (1, '#f2f8ff')], x)
        spark = P.smooth(0.93, 0.96, n @ P.SPARK)
        return c + (1 - c) * spark[:, None], np.clip(0.42 + 0.5 * (1 - n[:, 2]) + 0.6 * spark, 0, 1)

    p.mat('drop', '#a0b8f0', hook=drop, line='#24306a')
    p.lay(p.group('drops', outer=0.3, inner=0), shadow=0.25, soft=0.6, x=0.3, y=-0.6)
    p.lay(p.group('window', outer=1.1, inner=0.5), shadow=0.5)
    p.lay(p.group('curtain', outer=0.7, inner=0), shadow=0.4)
    p.lay(p.group('rod', outer=0.9, inner=0.5), shadow=0.4)
    p.lay(p.group('wire', outer=0.5, inner=0), shadow=0.3)
    p.lay(p.group('sill', outer=1.1, inner=0.6), shadow=0.45)
    p.lay(p.group('mug', outer=1.0, inner=0.5), shadow=0.45)
    lamps = p.group('lamps', outer=0.6, inner=0.4)
    p.lay(P.over(lamps, P.halo(lamps, 3.2, 0.9, '#ffb45a')), shadow=0)
    p.move(p.group('tail', outer=1.15, inner=0.4), 'sway', tag='tail', pivot=(54, -46), dur='3.8s', turn='6deg')
    cat = p.group('cat', outer=1.15, inner=0.6)
    s = P.shadow(cat[..., 3], strong=0.4) * np.maximum(P.face_mask(1280), p.front[..., 3])[..., None]
    p.move(P.over(cat, s), '', tag='cat')
    run = p.group('run', outer=0.25, inner=0)
    for i, (x, y) in enumerate(((31, 30), (12, 34), (-14, 30))):
        p.move(p.moved(run, x, y, 1 - 0.12 * i), 'slide', tag='run', dur=f'{5.2 + i * 1.3:.1f}s', delay=f'{-1.7 * i - 0.8:.1f}s')
    n = lamps.shape[0]
    gx, gy = P.grid(n)
    steam = np.zeros((n, n))
    for dx, ph in ((-2.4, 0), (1.8, 2)):
        wave = -40 + dx + 1.9 * np.sin(gy * 0.33 + ph) * P.smooth(-40, -28, gy)
        steam = np.maximum(steam, np.exp(-(((gx - wave) / (0.8 + 0.05 * (gy + 40))) ** 2)) * P.smooth(-41, -34, gy) * P.smooth(-18, -30, gy))
    a = (steam * 0.62)[..., None]
    p.move(np.concatenate([P.rgb('#fff1e0') * a, a], -1), 'steam', pivot=(-40, -40), dur='4.6s')
