"""A long embroidered towel laid over the upper edge, the way it is hung round a portrait at home. The pattern is my own, counted in crosses."""
import math

import numpy as np

CROSS = 1.32  # side of one cross


def pattern(i, j):
    """Colour of the cross in column i from the middle and row j from the lower hem: 0 cloth, 1 red, 2 black."""
    a = np.abs(i)
    out = np.zeros(np.broadcast(i, j).shape, int)
    # Lower border: teeth, then a line.
    out = np.where((j == 0) | (j == 5), 1, out)
    out = np.where((j >= 1) & (j <= 3) & ((i + 90) % 4 <= 3 - j) & ((i + 90) % 4 >= j - 1), 1, out)
    out = np.where((j == 4) & ((i + 90) % 4 == 1), 2, out)
    # A rhomb with a cross and four small hooks in it, and buds between.
    b = np.abs(j - 15)
    d = a + b
    out = np.where(d == 8, 1, out)
    out = np.where((d == 7) & (a % 2 == 1), 1, out)
    out = np.where((d == 5), 2, out)
    out = np.where((d <= 3) & ((a == 0) | (b == 0) | (a == b)), 1, out)
    out = np.where((a == 1) & (b == 1), 2, out)
    corner = (8 - a) + (8 - b)
    out = np.where((a <= 8) & (b <= 8) & (b > 0) & (corner <= 3) & (corner != 2), np.where(corner <= 1, 1, 2), out)
    # Upper border: a thin line and separate crosses that thin out upwards.
    out = np.where(j == 25, 1, out)
    out = np.where((j == 27) & (i % 2 == 0), 2, out)
    out = np.where((j == 29) & (i % 4 == 0), 1, out)
    out = np.where((j >= 28) & (j <= 30) & (a <= 1) & (a + np.abs(j - 29) <= 1), 1, out)
    return np.where(a > 8, np.where((a == 9) & (j % 2 == 0) & (j < 32), 1, 0), out)


FALLS = [('left', -57.5, 60, 88), ('right', 57.5, 60, 112)]


def build(k):
    from kit import turned

    for g, x0, top, long in FALLS:
        k.group = g
        n, m = 110, 56
        s, q = np.linspace(0, 1, n), np.linspace(-1, 1, m)
        half = CROSS * 9.8
        # Gathered at the top, opened out below, in soft upright folds.
        wide = half * np.interp(s, [0, 0.12, 0.4, 1], [0.62, 0.72, 0.95, 1.0])
        fold = np.sin(q[None] * 5.4 + 0.7 * np.sin(s * 4)[:, None] + (0.6 if x0 > 0 else 0)) * np.interp(s, [0, 0.4, 1], [2.9, 1.9, 1.2])[:, None]
        x = x0 + q[None] * wide[:, None] + 1.1 * np.sin(s * 5 + x0)[:, None]
        y = top - long * s[:, None] + 1.1 * fold / 2 * s[:, None]
        v = np.stack([x, np.broadcast_to(y, x.shape), 7 + fold + 1.0 * np.sin(s * 9)[:, None]], -1)
        f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(n - 1) for j in range(m - 1)]
        k.mesh(v.reshape(-1, 3), f, f'cloth_{g}', np.stack(np.meshgrid(s, (q + 1) / 2, indexing='ij'), -1).reshape(-1, 2), sharp=0)
        rng = np.random.default_rng(4)
        for i, j in enumerate(np.linspace(1, m - 2, 21).astype(int)):
            p = v[-1, j]
            t = np.linspace(0, 1, 14)[:, None]
            k.tube(p + [rng.uniform(-0.6, 0.6), -7.4, 0] * t + np.array([0.5, 0, 0]) * np.sin(t * 5 + i), 0.62, 'fringe_red' if i % 3 == 1 else 'fringe', sides=8)
    # Between the two corners the cloth hangs in a shallow bow.
    k.group = 'swag'
    n, m = 40, 150
    s, x = np.linspace(0, 1, n), np.linspace(-1, 1, m)
    deep = np.interp(np.abs(x), [0, 0.8, 1], [19, 15.5, 13]) 
    bow = 64.5 - 6.5 * (1 - x ** 2)
    y = bow[None] - deep[None] * s[:, None] - 1.6 * s[:, None] * (1 - x[None] ** 2) + 4
    ripple = np.sin(s[:, None] * 13 - 3.2 * x[None] ** 2) * np.interp(np.abs(x), [0, 1], [1.7, 2.7])[None]
    v = np.stack([np.broadcast_to(x * 57, y.shape), y, 9 + ripple + 3 * np.sin(s * 3)[:, None]], -1)
    f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(n - 1) for j in range(m - 1)]
    k.mesh(v.reshape(-1, 3), f, 'cloth_swag', np.stack(np.meshgrid(s, (x + 1) / 2, indexing='ij'), -1).reshape(-1, 2), sharp=0)
    # A knot of guelder berries and leaves holds each corner.
    k.group = 'knots'
    for m_ in (-1, 1):
        c = np.array([57 * m_, 59.0, 15])
        for i, (dx, dy, r) in enumerate(((0, 0, 4.4), (-5.6, 2.2, 3.9), (4.8, 3.2, 3.8), (-1.6, -5.8, 3.9), (4.4, -4.0, 3.6), (0.2, 5.8, 3.6))):
            k.ball('berry', r, c + [dx * m_, dy, (i % 3) * 1.2])
        for w in (118, 250, 30):
            t = np.linspace(0, 1, 24)
            a = math.radians(w * m_)
            k.strap(np.c_[c[0] + math.sin(a) * (4 + 11 * t), c[1] + math.cos(a) * (4 + 11 * t), 13 + np.sin(t * 3)], 3.4 * np.sin(np.pi * np.clip(0.1 + 0.9 * t, 0, 1)) ** 0.8, 'leaf', cup=0.35, wave=0.12, waves=3)


def paint(p):
    import paint as P

    INK = {1: P.rgb('#d9182e'), 2: P.rgb('#241420')}

    def stitched(long, swag=False):
        def hook(c, a, n, u, v, ao):
            lum = np.clip(c.mean(1, keepdims=True) / 0.9, 0.35, 1.12)
            if swag:
                x, y = (v - 0.5) * 114 / CROSS, (1 - u) * 17 / CROSS
            else:
                x, y = (v - 0.5) * 2 * 9.8, (1 - u) * long / CROSS
            i, j = np.round(x).astype(int), np.floor(y).astype(int)
            if swag:
                k = np.where((j == 0) | (j == 4), 1, 0)
                k = np.where((j >= 1) & (j <= 3) & (np.abs((i % 6) - 3) + np.abs(j - 2) == 1), 1, k)
                k = np.where((j == 2) & (i % 6 == 0), 2, k)
            else:
                k = pattern(i, j)
            fx, fy = x - np.round(x), y - j - 0.5
            # Two threads that cross, with cloth in the four notches; the weave of the cloth itself is fainter.
            thread = P.smooth(0.34, 0.2, np.minimum(np.abs(fx - fy), np.abs(fx + fy)))
            weave = 0.97 + 0.03 * np.cos(fx * math.tau * 2) * np.cos(fy * math.tau * 2)
            out = c * weave[:, None]
            for key, ink in INK.items():
                on = (k == key)[:, None]
                shade = 0.82 + 0.3 * (np.abs(fx + fy) < np.abs(fx - fy))[:, None]
                out = np.where(on, out + (np.clip(ink * lum * shade, 0, 1) - out) * (0.74 + 0.26 * thread)[:, None], out)
            return out, a

        return hook

    cloth = dict(shade='#a894b8', light='#ffffff', line='#3a2038', soft=0.8, depth=0.5, cool='#6a5aa8', warm='#fff4dc')
    for g, _, _, long in FALLS:
        p.mat(f'cloth_{g}', '#fbf3e6', hook=stitched(long), **cloth)
    p.mat('cloth_swag', '#fbf3e6', hook=stitched(0, True), **cloth)
    p.mat('fringe', '#fff6e8', shade='#b8a0b8', light='#ffffff', line='#3a2038')
    p.mat('fringe_red', '#d9182e', shade='#8a1030', light='#ff6a6a', line='#3a2038')
    p.mat('berry', '#e0203a', shade='#7a0c34', light='#ff8a7a', line='#2a0612', soft=0.5, gloss=0.8, tight=0.4)
    p.mat('leaf', '#4a9a48', shade='#1c4f3c', light='#a8dc6a', line='#0c241c', soft=0.5)
    p.quality = 74
    s = lambda g: P.over(g, P.shadow(g[..., 3], strong=0.5) * P.face_mask(1280)[..., None])
    for g, x, d in (('left', -57, 4.6), ('right', 57, 5.4)):
        p.move(s(p.group(g, outer=1.1, inner=0.4)), 'sway', tag=g, pivot=(x, 60), dur=f'{d}s', turn='1.8deg')
    p.move(s(p.group('swag', outer=1.1, inner=0)), '', tag='swag')
    p.move(p.group('knots', outer=1.1, inner=0.5), '', tag='knots')
    p.glint((-59, 62), 6, dur='5.2s')
    p.glint((55, 61), 6, dur='5.2s', delay='-2.6s')
