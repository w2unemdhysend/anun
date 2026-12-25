"""Two sunflowers across the corners, a cornflower and a bee."""
import math

import numpy as np

BLOOMS = [('big', (47, -46, 8), 27, 12), ('small', (-50, 51, 7), 19.5, -20)]


def petal(k, at, way, near, long, wide, z, mat, seed, curl=0.0):
    from kit import turned

    rng = np.random.default_rng(seed)
    t = np.linspace(0, 1, 26)
    a = math.radians(way)
    bend = rng.uniform(-0.16, 0.16)
    r = near + (long - near) * t
    ang = a + bend * t ** 2
    p = np.stack([np.sin(ang) * r, np.cos(ang) * r, z + 3.0 * np.sin(t * 2.6) - curl * t ** 3], -1)
    w = wide * np.sin(np.pi * np.clip(0.12 + 0.88 * t ** 0.85, 0, 1)) ** 0.8 + 0.04
    lean = rng.uniform(-0.25, 0.25)
    k.strap(p, w, mat, face=(math.cos(a) * lean, -math.sin(a) * lean, 1), cup=0.3, wave=0.06, waves=1.5, across=9)
    k.last(at)


def leaf(k, at, turn, long, wide, mat='leaf', bend=8):
    t = np.linspace(0, 1, 40)
    a = np.radians(turn + bend * t * 3)
    p = np.array(at, float) + np.c_[np.cumsum(np.stack([np.sin(a), np.cos(a)], 1), 0) / 40 * long, 3 * np.sin(t * 2.6)]
    w = wide * np.interp(t, [0, 0.08, 0.28, 0.6, 1], [0.25, 0.8, 1, 0.62, 0.02])
    k.strap(p, w, mat, face=(0.15, 0.1, 1), cup=0.3, wave=0.09, waves=4, across=13)


def build(k):
    from kit import spline

    k.group = 'leaves'
    k.tube(spline([(40, -52, 2), (18, -64, 2), (-10, -63, 2), (-34, -66, 2)], 60), np.linspace(2.0, 0.9, 60), 'stem', sides=12)
    k.tube(spline([(-52, 46, 2), (-62, 26, 2), (-58, 2, 2), (-63, -18, 2)], 60), np.linspace(1.9, 0.8, 60), 'stem', sides=12)
    leaf(k, (20, -63, 5), -72, 30, 8.5)
    leaf(k, (64, -26, 3), 6, 26, 7.5, bend=-6)
    leaf(k, (-60, 24, 4), 196, 30, 8.5, bend=6)
    leaf(k, (-30, 56, 3), 84, 27, 7.5, bend=6)
    leaf(k, (-58, 2, 5), 160, 15, 4.2, 'young')
    for g, at, r, turn in BLOOMS:
        k.group = f'{g}_petals'
        n = 17
        for i in range(n):
            petal(k, at, 360 * i / n + turn, r * 0.34, r * (0.98 + 0.06 * math.sin(i * 2.3)), r * 0.155, -1.5, 'under', i)
        for i in range(n):
            petal(k, at, 360 * (i + 0.5) / n + turn, r * 0.34, r * (0.86 + 0.06 * math.cos(i * 1.9)), r * 0.145, 2.0 + (i % 2) * 0.8, 'over', 50 + i)
        k.group = f'{g}_heart'
        a = np.linspace(0, math.tau, 90, endpoint=False)
        rr = r * 0.46
        k.dome(np.c_[np.cos(a), np.sin(a)] * rr, rr * 0.42, f'seed_{g}', power=2.6, middle=(0, 0), lift=lambda x, y: -rr * 0.16 * np.exp(-(x * x + y * y) / (rr * 0.42) ** 2), z=3)
        k.last(at)
    # The cornflower: funnels that open into teeth.
    k.group = 'blue'
    c = np.array([4, -62, 9.0])
    for ring, (m, long, wide) in enumerate(((9, 10.5, 2.9), (6, 6.4, 2.0))):
        for i in range(m):
            w = 360 * i / m + ring * 20
            for d in (-13, 0, 13):
                petal(k, c, w + d, 1.0, long * (1 if d == 0 else 0.86), wide * 0.6, 1 + ring * 2, 'corn', 200 + ring * 30 + i * 3 + d)
    for i in range(7):
        w = math.radians(i * 137.5)
        k.ball('cornheart', 0.95, c + [1.1 * i ** 0.5 * math.sin(w), 1.1 * i ** 0.5 * math.cos(w), 6], sides=12)
    # The bee.
    k.group = 'bee'
    k.ball('bee', 1); k.last((0, 0, 4), (0, 0, 24), (6.2, 4.5, 4.5))
    k.ball('fuzz', 3.4, (5.4, 2.4, 4.4))
    for x, y in ((7.4, 3.9), (8.2, 1.9)):
        k.ball('eye', 0.85, (x, y, 7.0), sides=14)
    for a, b in (((6.6, 5.2), (9.2, 9.4)), ((8.0, 4.4), (12.0, 7.2))):
        k.tube(spline([(*a, 5), ((a[0] + b[0]) / 2 + 0.2, (a[1] + b[1]) / 2 + 1.0, 5), (*b, 5)], 14), 0.4, 'eye', sides=8)
    k.group = 'wings'
    for turn, long in ((-34, 11.5), (-4, 10)):
        t = np.linspace(0, 1, 22)
        a = math.radians(turn)
        k.strap(np.c_[0.8 + math.sin(a) * long * t, 3.6 + math.cos(a) * long * t, np.full(22, 6.0)], 3.5 * np.sin(np.pi * np.clip(0.08 + 0.9 * t, 0, 1)) ** 0.7, 'wing', cup=0.15)


def paint(p):
    import paint as P
    from scipy.spatial import cKDTree

    def seeds(r):
        i = np.arange(260)
        a, q = np.radians(i * 137.508), np.sqrt((i + 0.5) / 260) * r * 0.46
        tree = cKDTree(np.c_[np.cos(a) * q, np.sin(a) * q] / 100)

        def hook(c, a, n, u, v, ao):
            d, j = tree.query(np.c_[u, v], k=2)
            q = np.hypot(u, v) * 100 / (r * 0.46)
            c = P.ramp([(0, '#5a7a2a'), (0.3, '#6a3a1e'), (0.6, '#4a1f1c'), (0.82, '#8a4a1a'), (1, '#e0901e')], np.clip(q, 0, 1)) * (0.55 + 0.6 * np.clip(c.mean(1) / 0.3, 0, 1.3))[:, None]
            # Each seed is a small dome: lit from the upper left, dark at its foot.
            gap = d[:, 1] - d[:, 0]
            wide = 0.46 * r / 100 / 16 * 1.6
            top = tree.data[j[:, 0]]
            lit = ((u - top[:, 0]) * -0.62 + (v - top[:, 1]) * 0.78) / wide
            c = c * (0.55 + 0.45 * P.smooth(0, wide * 0.55, gap))[:, None] * (1 + 0.55 * np.clip(lit, -1, 1))[:, None]
            return np.clip(c, 0, 1), a

        return hook

    def ray(c, a, n, u, v, ao):
        line = 0.5 + 0.5 * np.cos((v - 0.5) * 24)
        return c * (0.9 + 0.12 * line * (1 - u))[:, None], a

    def veins(c, a, n, u, v, ao):
        s = np.abs(v - 0.5)
        mid = P.smooth(0.05, 0.02, s)
        side = P.smooth(0.12, 0.03, np.abs(((u * 7 - s * 2.6) % 1) - 0.5)) * 0.55
        return c + (P.rgb('#d2ee8a') - c) * np.clip(mid + side, 0, 0.7)[:, None], a

    gold = dict(line='#5a1f10', soft=0.5, depth=0.5, crease='#b8501a', warm='#fff0a0', cool='#b03a3a')
    p.mat('under', [(0, '#c85a12'), (0.35, '#f29a14'), (1, '#ffc428')], shade='#c45a1c', light='#ffe26a', hook=ray, **gold)
    p.mat('over', [(0, '#d86a10'), (0.3, '#ffb41e'), (1, '#ffdc3a')], shade='#e07a18', light='#fff08a', hook=ray, **gold)
    for g, _, r, _ in BLOOMS:
        p.mat(f'seed_{g}', '#6a3a1e', shade='#2a1016', light='#c08040', line='#2a0c12', soft=0.8, hook=seeds(r))
    p.mat('leaf', '#4f9a3a', shade='#1c4f3e', light='#b0de5a', line='#0c241c', soft=0.5, hook=veins)
    p.mat('young', '#86c24a', shade='#2f7440', light='#dcf48a', line='#0c241c', soft=0.5)
    p.mat('stem', '#5c9a40', shade='#22543c', light='#b0dc6a', line='#0c241c', soft=0.4)
    p.mat('corn', [(0, '#3a2ab0'), (0.4, '#3f6cf0'), (1, '#6ab0ff')], shade='#2a3ab0', light='#b4dcff', line='#14104a', soft=0.5)
    p.mat('cornheart', '#7a3ad0', shade='#3a1a80', light='#d8a8ff', line='#14104a')
    p.mat('bee', '#ffc42e', shade='#c06a1a', light='#fff0a0', line='#241018', soft=0.5, hook=lambda c, a, n, u, v, ao: (np.where((np.sin(n[:, 0] * 7.5 - n[:, 1] * 3.2 + 0.7) > 0.25)[:, None], c * 0.16 + 0.03, c), a))
    p.mat('fuzz', '#e8a43a', shade='#8a4a24', light='#ffe8a0', line='#241018', soft=0.6)
    p.mat('eye', '#2a1420', shade='#120810', light='#a08098', line='#241018', gloss=0.8)
    p.mat('wing', '#e8f6ff', shade='#a8c8f0', light='#ffffff', line='#4a5a8a', hook=lambda c, a, n, u, v, ao: (c, a * 0.62))
    p.lay(p.group('leaves', outer=1.1, inner=0.45), shadow=0.45)
    p.quality = 76
    s = lambda g, a=0.5: P.over(g, P.shadow(g[..., 3], strong=a) * np.maximum(P.face_mask(1280), p.front[..., 3])[..., None])
    p.move(s(p.group('blue', outer=0.95, inner=0.35, step=0.8)), 'sway', tag='blue', pivot=(4, -62), dur='3.3s', turn='4deg')
    for (g, at, _, _), d, t in zip(BLOOMS, (5.0, 4.2), (2.2, 3)):
        bloom = P.over(p.group(f'{g}_heart', outer=0.9, inner=0), p.group(f'{g}_petals', outer=1.15, inner=0.45, step=0.7))
        p.move(s(bloom), 'sway', tag=g, pivot=at[:2], dur=f'{d}s', turn=f'{t}deg')
    bee = P.over(p.group('wings', outer=0.6, inner=0.3), p.group('bee', outer=0.95, inner=0.35))
    p.move(p.moved(bee, 60, 12, 0.92, 6), 'bob', tag='bee', pivot=(60, 12), dur='1.3s', far='1.6cqh', turn='5deg')
