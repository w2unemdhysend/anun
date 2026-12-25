"""Black lace over the upper edge, pinned with a rose."""
import math

import numpy as np

W = 140


def build(k):
    from kit import turned, unit

    k.group = 'lace'
    # Hung from a line above the picture, in soft folds, longer on the left.
    n = 60
    u = np.linspace(0, 1, W)
    s = np.linspace(0, 1, n)
    x = -66 + 128 * u
    top = 61 + 4.5 * np.sin(u * math.pi) - 3 * u
    drop = np.interp(u, [0, 0.12, 0.3, 0.5, 0.75, 1], [74, 58, 33, 23, 26, 20])
    wave = np.sin(u * math.tau * 6.5 + 0.8 * np.sin(u * 9))
    y = top[None] - drop[None] * s[:, None] - 1.4 * wave[None] * s[:, None]
    xx = x[None] + 2.2 * np.cos(u * math.tau * 6.5)[None] * s[:, None]
    z = 5 + 3.0 * wave[None] * (0.3 + 0.7 * s[:, None])
    f = [(i * W + j, (i + 1) * W + j, (i + 1) * W + j + 1, i * W + j + 1) for i in range(n - 1) for j in range(W - 1)]
    k.mesh(np.stack([xx, y, z], -1).reshape(-1, 3), f, 'lace', np.stack(np.meshgrid(s, u, indexing='ij'), -1).reshape(-1, 2), sharp=0)
    k.group = 'band'
    k.tube(np.c_[x, top, np.full(W, 6.0)], 1.5, 'cord', sides=12)
    for i in range(4, W - 2, 7):
        k.ball('pearl', 1.25, (x[i], top[i], 7.4), sides=16)
    # The rose: petals wound round a bud, from the inside out.
    k.group = 'rose'
    c = np.array([-49.0, 51.0, 14.0])
    t = np.linspace(0, 1, 15)
    q = np.linspace(-1, 1, 17)
    for i in range(15):
        a = i * 137.5
        r = 1.2 + 0.98 * i ** 0.92
        size = 3.6 + 0.62 * i
        lean = 12 + 4.6 * i
        w = np.sin(math.pi * (0.16 + 0.66 * t)) ** 0.7
        v = np.stack([w[:, None] * q[None] * size, (t[:, None] - 0.12 * q[None] ** 2) * size * 1.05, 0.30 * size * q[None] ** 2 - 0.42 * size * t[:, None] ** 3], -1).reshape(-1, 3)
        # Upright near the middle, laid back outside.
        v = turned(v, 90 - lean, 0, 0) + [0, r, 0]
        f = [(m * 17 + b, m * 17 + b + 1, (m + 1) * 17 + b + 1, (m + 1) * 17 + b) for m in range(14) for b in range(16)]
        k.mesh(turned(v, 0, 0, a) + c - [0, 0, 0.3 * i], f, 'rose', np.stack(np.meshgrid(t, (q + 1) / 2, indexing='ij'), -1).reshape(-1, 2), sharp=0)
    k.ball('rose', 1); k.last(c + [0, 0, 1], (0, 0, 0), (2.6, 2.6, 3))
    k.group = 'leaves'
    for a, long in ((118, 17), (205, 15), (-28, 15)):
        s = np.linspace(0, 1, 26)
        d = np.array([-math.sin(math.radians(a)), math.cos(math.radians(a))])
        p = np.c_[c[0] + d[0] * (6 + long * s), c[1] + d[1] * (6 + long * s), 9 + 2 * np.sin(s * 3)]
        k.strap(p, 4.6 * np.sin(np.pi * s ** 0.8) ** 0.9 + 0.05, 'leaf', face=(0.1, 0.1, 1), cup=0.35)


def paint(p):
    import paint as P

    def lace(c, a, n, u, v, ao):
        # u runs down, v along. A net of small cells, flowers in a row, scallops with a corded hem.
        drop = np.interp(v, [0, 0.12, 0.3, 0.5, 0.75, 1], [74, 58, 33, 23, 26, 20])
        x, y = v * 128, u * drop
        low = drop - y
        cell = lambda q: np.abs((q % 1) - 0.5)
        net = np.minimum(cell((x + y) / 3.1), cell((x - y) / 3.1))
        solid = (net < 0.13).astype(float)
        # Scallops: bows of nine units along the lower edge.
        w = (x % 11) - 5.5
        hem = low - 2.6 * (np.abs(w) / 5.5) ** 2
        out = hem < 0.3
        solid = np.maximum(solid, (np.abs(hem - 1.4) < 0.95) * 1.0)
        solid = np.maximum(solid, (np.abs(hem - 4.4) < 0.42) * 1.0)
        solid = np.maximum(solid, (np.hypot(w, hem - 7.4) < 1.5) * 1.0)
        # Flowers: five petals round a hole, every other row set over.
        for row, (at, size, step) in enumerate(((13.5, 5.2, 22), (26, 4.6, 22), (39, 5.2, 22), (53, 4.6, 22))):
            fx = ((x + (11 if row % 2 else 0)) % step) - step / 2
            fy = low - at
            r, w2 = np.hypot(fx, fy), np.arctan2(fy, fx)
            lobe = size * (0.62 + 0.38 * np.abs(np.cos(w2 * 2.5)))
            solid = np.where((r < lobe) & (y > 3), 1.0, solid)
            solid = np.where((r < 1.5) & (r > 0.7), 0.0, solid)
            solid = np.where((np.abs(r - lobe * 0.62) < 0.32) & (r > 1.8), 0.35, solid)
        a = np.where(out, 0, 0.5 + 0.48 * solid)
        c = c * (0.8 + 0.35 * solid[:, None])
        return c, a * (u > 0.004)

    p.mat('lace', '#2a1f36', shade='#0c0714', light='#8a76a2', line='#0a0610', soft=0.9, depth=0.2, hook=lace)
    p.mat('cord', '#3a2c48', shade='#140c1c', light='#9a86b0', line='#0a0610', soft=0.4, gloss=0.4)
    p.mat('pearl', '#e8dff4', shade='#8a78a8', light='#ffffff', line='#0a0610', soft=0.4, gloss=0.8)
    p.mat('rose', [(0, '#5a0a26'), (0.6, '#a0143a'), (1, '#c8284a')], shade='#3e0720', light='#f0607a', line='#14040c', crease='#2c0414', soft=0.55, depth=0.7)
    p.mat('leaf', '#2e3a3c', shade='#121a20', light='#7a9a8a', line='#070b0d', soft=0.5)
    p.quality = 72
    veil = p.group('lace', outer=0, inner=0)
    s = P.shadow(veil[..., 3], strong=0.3, soft=1.2, x=0.8, y=-1.6) * P.face_mask(1280, -1.5)[..., None]
    p.move(P.over(veil, s), 'sway', tag='veil', pivot=(0, 180), dur='4.8s', turn='0.7deg')
    p.move(p.group('band', outer=1.0, inner=0.4), '', tag='band')
    rose = P.over(p.group('rose', outer=1.15, inner=0.5, step=0.7), p.group('leaves', outer=1.1, inner=0.4))
    p.move(rose, '', tag='rose')
    p.glint((-53, 57), 7, ink='#ffe0ea', dur='4.8s')
