"""A cloud of stars across the lower corner, clear enough to see the picture through, and a small galaxy that turns above it."""
import math

import numpy as np


def paint(p):
    import cv2
    import paint as P
    from scipy.ndimage import gaussian_filter, map_coordinates

    n = 1280
    x, y = P.grid(n)
    rng = np.random.default_rng(77)

    def noise(first, seed, octaves=5, sharp=0.55):
        g = np.random.default_rng(seed)
        out = np.zeros((n, n))
        for o in range(octaves):
            s = first / 2 ** o
            q = gaussian_filter(g.standard_normal((n, n)), s, mode='wrap')
            out += q / q.std() * sharp ** o
        return out / out.std()

    def bent(f, a, b, far):
        j, i = np.meshgrid(np.arange(n), np.arange(n))
        return map_coordinates(f, [i + a * far, j + b * far], order=1, mode='wrap')

    a, b = noise(70, 1, 3), noise(70, 2, 3)

    def band(path):
        """1 on a line and less beside it. Each point of the line says how wide it is there."""
        q = np.array(path, float)
        t = np.linspace(0, len(q) - 1, 60)
        sx, sy, wide = (np.interp(t, np.arange(len(q)), q[:, i]) for i in range(3))
        m = n // 4
        gx, gy = P.grid(m)
        d = np.min([np.hypot(gx - u, gy - v) / w for u, v, w in zip(sx, sy, wide)], 0)
        return cv2.resize(np.exp(-d ** 2), (n, n), interpolation=cv2.INTER_CUBIC)

    def cloud(path, seed, stops, line, amount):
        f = bent(noise(62, seed, 5, 0.46), a, b, 46)
        near = band(path)
        # A thin film first, then billows with clear edges: each step is a flat tone, as gouache would be laid.
        h = near * 1.2 + f * 0.36 * (0.25 + near) - 0.2
        out = P.canvas()
        for at, ink, alpha in stops:
            m = P.smooth(at - 0.012, at + 0.012, h)
            out = P.over(P.ink(m, ink, alpha), out)
        fila = bent(noise(12, seed + 5, 3), a, b, 40)
        out = P.over(P.ink(P.smooth(0.07, 0.0, np.abs(fila)) * P.smooth(0.55, 0.9, h), line, 0.4), out)
        return out * P.fade(n, 7) * amount, h

    back, _ = cloud([(-67, 34, 8), (-65, 6, 14), (-60, -28, 23), (-48, -50, 29), (-14, -63, 21), (24, -65, 16), (56, -68, 9)], 11, [(0.22, '#3a1a86', 0.42), (0.40, '#4a22a8', 0.55), (0.60, '#4a4ad8', 0.7), (0.80, '#2f8ae8', 0.82), (1.02, '#62d8f6', 0.92)], '#bff6ff', 0.95)
    front, h = cloud([(-68, -14, 8), (-62, -38, 15), (-54, -56, 21), (-26, -64, 17), (4, -66, 13), (30, -69, 8)], 29, [(0.36, '#7a1f96', 0.55), (0.52, '#a828a8', 0.75), (0.70, '#e83fa4', 0.9), (0.90, '#ff7a94', 0.96), (1.10, '#ffb48c', 1), (1.32, '#ffe9b4', 1)], '#fff0c8', 1.0)
    p.quality = 70
    p.move(P.halo(front, 6, 0.55, '#d83ab8') * P.fade(n), 'glow', tag='light', dur='3.2s', low='0.4', coarse=True, quality=58)
    p.move(back, 'sway', tag='far', pivot=(-20, 0), dur='6.5s', turn='2.2deg')
    p.move(front, 'sway', tag='near', pivot=(-20, -10), dur='4.6s', turn='-1.8deg')
    # Stars strewn through it, few of them large.
    stars = P.canvas()
    for _ in range(52):
        t = rng.uniform()
        q = np.array([np.interp(t, [0, 0.3, 0.55, 1], [-66, -64, -48, 44]), np.interp(t, [0, 0.3, 0.55, 1], [30, -20, -56, -68])]) + rng.normal(0, 7.5, 2)
        if np.abs(q).max() > 74 or np.abs(q).max() < 42:
            continue
        r = rng.choice([0.75, 1.0, 1.5], p=[0.5, 0.35, 0.15])
        stars = P.over(P.ink(P.stroke([q, q + 0.01], r * 1.3), rng.choice(['#ffffff', '#fff0c0', '#bfeaff'])), stars)
    p.move(stars, 'glow', tag='stars', dur='1.9s', low='0.6')

    # The galaxy: two arms of dust, a warm heart; it is made round, so that it can turn on the spot.
    c = np.array([49.0, 49.0])
    R = 24.0
    gx, gy = x - c[0], y - c[1]
    r, w = np.hypot(gx, gy), np.arctan2(gy, gx)
    arm = 0.5 + 0.5 * np.cos(2 * (w + 3.1 * np.log(np.maximum(r, 1.2) / 3)))
    f = noise(22, 91, 4)
    e = arm ** 1.3 * np.clip(1.1 - (r / R) ** 2.4, 0, 1) + 0.13 * f * P.smooth(R, 8, r) + 0.95 * np.exp(-(r / 5.6) ** 2)
    e *= P.smooth(R + 1.5, R - 2.5, r)
    g = P.canvas()
    g = P.over(P.ink(P.smooth(R + 0.5, R - 6, r), '#2a1468', 0.72), g)
    for at, ink, alpha in ((0.26, '#4a2ac0', 0.85), (0.46, '#5a6cf4', 0.95), (0.66, '#8ad8ff', 1), (0.9, '#fff0c8', 1)):
        g = P.over(P.ink(P.smooth(at - 0.02, at + 0.02, e), ink, alpha), g)
    g = P.over(P.ink(P.smooth(6.6, 5.6, r + 0.8 * np.sin(w * 2 + 1)), '#ffb06a'), g)
    g = P.over(P.ink(P.smooth(4.6, 3.8, r), '#fff6d8'), g)
    for i in range(46):
        q = rng.uniform(6.5, R - 1.5)
        t = -3.1 * math.log(q / 3) + (i % 2) * math.pi + rng.normal(0, 0.34)
        s = c + q * np.array([math.cos(t), math.sin(t)])
        g = P.over(P.ink(P.stroke([s, s + 0.01], rng.choice([0.7, 1.0, 1.7], p=[0.4, 0.4, 0.2])), rng.choice(['#ffffff', '#ffd0ea', '#c8f4ff'])), g)
    p.move(P.halo(P.ink(P.smooth(R, 4, r), '#7a8aff'), 5, 0.7) * P.fade(n), 'glow', tag='galaxylight', dur='2.7s', low='0.4', coarse=True, quality=58)
    s = P.shadow(P.smooth(R, R - 5, r), strong=0.35) * P.face_mask(n)[..., None]
    p.move(s, '', tag='under', coarse=True, quality=50)
    p.move(g, 'spin', tag='galaxy', pivot=tuple(c), dur='36s', quality=78)
    for i, (sx, sy, rr) in enumerate(((-54, -52, 11), (14, -65, 8), (-64, 2, 8), (68, 22, 8), (18, 62, 7))):
        p.glint((sx, sy), rr, ink='#fffbe8', dur='5s', delay=f'{-1.0 * i}s')
