"""Soap bubbles and the ring they came from."""
import math

import numpy as np

BUBBLES = [(-47, -40, 19), (-24, -56, 9.5), (-60, -11, 8), (50, 52, 13.5), (30, 63, 7), (61, 28, 6), (-66, -62, 5.5)]


def build(k):
    from kit import spline

    k.group = 'wand'
    a = np.linspace(0, math.tau, 90, endpoint=False)
    c = np.array([47.0, -35.0, 8.0])
    k.tube(np.c_[c[0] + 13.5 * np.cos(a), c[1] + 13.5 * np.sin(a), np.full(90, 8.0)], 2.3, 'wand', sides=16, closed=True)
    for i in range(20):
        w = math.tau * i / 20
        k.ball('wand', 1); k.last(c + [15.6 * math.cos(w), 15.6 * math.sin(w), 0], (0, 0, math.degrees(w)), (1.3, 1.0, 1.4))
    d = np.array([0.44, -0.9, 0])
    q = np.linspace(0, 1, 40)[:, None]
    k.tube(c + d * (15 + 24.5 * q), 2.2 + 0.35 * np.sin(q[:, 0] * 34), 'wand', sides=16)
    k.group = 'film'
    k.lathe([(0.02, 0), (4, 0.3), (8, 0.2), (12.6, 0)], 'film', 60, sharp=0)
    k.last(c, (90, 0, 0))
    for i, (x, y, r) in enumerate(BUBBLES):
        k.group = f'b{i}'
        k.ball('bubble', r, (x, y, 14), sides=64)


def paint(p):
    import paint as P

    RAINBOW = [(0, '#ff86c8'), (0.2, '#ffc27a'), (0.4, '#9af0a8'), (0.6, '#6fd8ff'), (0.8, '#a08cff'), (1, '#ff86c8')]

    def soap(c, a, n, u, v, ao):
        # Clear in the middle, colours in bands towards the rim, a window and its echo as highlights.
        r = np.hypot(n[:, 0], n[:, 1])
        w = np.arctan2(n[:, 1], n[:, 0])
        c = P.ramp(RAINBOW, (r * 1.5 + 0.12 * np.sin(w * 2 + 0.6) + w / math.tau * 0.6) % 1)
        rim = P.smooth(0.5, 0.97, r)
        alpha = 0.1 + 0.62 * rim ** 1.6
        x, y = n[:, 0] + 0.42, n[:, 1] - 0.5
        s, t = x * 0.8 + y * 0.6, -x * 0.6 + y * 0.8
        win = P.smooth(0.27, 0.23, np.abs(s)) * P.smooth(0.135, 0.105, np.abs(t + 0.35 * s * s))
        win = win * (1 - 0.85 * P.smooth(0.035, 0.015, np.abs(s - 0.07)))
        x, y = n[:, 0] - 0.46, n[:, 1] + 0.56
        echo = P.smooth(0.17, 0.12, np.abs(x * 0.75 + y * 0.66)) * P.smooth(0.07, 0.04, np.abs(-x * 0.66 + y * 0.75)) * 0.75
        k = np.clip(win + echo, 0, 1)
        return c + (1 - c) * np.maximum(k, 0.35 * rim * (n[:, 1] > 0))[:, None], np.clip(alpha + 0.9 * k, 0, 0.98)

    p.mat('bubble', '#a0e0ff', hook=soap, line='#5a4ac0')
    p.mat('film', '#a0e0ff', hook=lambda c, a, n, u, v, ao: (P.ramp(RAINBOW, (u * 1.1 + 0.18 * np.sin(v * math.tau * 2)) % 1), np.full(len(u), 0.42)), line='#5a4ac0')
    p.mat('wand', '#ff6fa8', shade='#a82a7e', light='#ffd0e0', line='#3a0c34', soft=0.5, gloss=0.7, tight=0.5)
    p.lay(p.group('film', outer=0, inner=0), shadow=0)
    p.lay(p.group('wand', outer=1.15, inner=0), shadow=0.45)
    for i, (x, y, r) in enumerate(BUBBLES):
        b = p.group(f'b{i}', outer=0.75, inner=0)
        s = P.shadow(b[..., 3], strong=0.22, soft=1.6) * P.face_mask(1280, -1.5)[..., None]
        p.move(P.over(b, s), 'bob', tag='bubble', pivot=(x, y), dur=f'{3.2 + (i * 0.7) % 2.4:.1f}s', delay=f'{-i * 1.1:.1f}s', far=f'{1.0 + 8 / r:.1f}cqh', turn='4deg')
