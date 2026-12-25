"""A bit of forest floor: rust caps on the left, small ones that glow on the right."""
import math

import numpy as np

# Foot, height, lean at the top, cap: radius, height, tilt towards us, turn. Group and kind.
CAPS = [
    ('left', 'rust', (-43, -64, 6), 45, -10, 17.5, 15, 20, 10),
    ('left', 'rust', (-35, -65, 10), 21, 5, 11.5, 10.5, 16, -12),
    ('left', 'rust', (-20, -66, 11), 10, 3, 7.4, 7.2, 22, -8),
    ('right', 'glow', (47, -65, 7), 30, 9, 13, 11.5, -17, -16),
    ('right', 'glow', (60, -66, 10), 14, 5, 8.6, 8, -14, -20),
    ('right', 'glow', (34, -67, 11), 9, -2, 6.2, 6.2, -12, 8),
]


def shroom(k, group, kind, foot, tall, lean, r, h, tilt, turn, seed):
    from kit import spline, turned

    rng = np.random.default_rng(seed)
    k.group = group
    foot = np.array(foot, float)
    top = foot + [lean, tall, 0]
    line = spline([foot, foot + [lean * 0.15 - 0.06 * tall, tall * 0.5, 0], top], 40)
    s = np.linspace(0, 1, 40)
    k.tube(line, r * np.interp(s, [0, 0.2, 0.7, 1], [0.33, 0.25, 0.2, 0.25]), f'stem_{kind}', sides=18)
    # From the middle of the gills out to the rim and over the top.
    side = [(0.02, 0.14), (0.45, 0.10), (0.78, 0.0), (0.93, -0.07), (0.985, -0.03), (1.0, 0.09), (0.95, 0.32), (0.82, 0.56), (0.6, 0.79), (0.32, 0.95), (0.02, 1.0)]
    k.lathe([(a * r, b * h) for a, b in side], f'cap_{kind}', 60, sharp=0)
    k.last(top - [0, h * 0.12, 0], (tilt, 0, turn))
    if kind == 'rust':
        # Warts, larger near the top.
        for i in range(int(6 + r * 0.6)):
            a, q = i * 2.4 + rng.uniform(-0.3, 0.3), 0.2 + 0.72 * ((i + 0.5) / (6 + r * 0.6)) ** 0.7
            y = np.interp(q, [0, 0.32, 0.6, 0.82, 0.95], [1.0, 0.95, 0.79, 0.56, 0.32])
            p = turned(np.array([math.sin(a) * q * r, y * h, math.cos(a) * q * r]), tilt, 0, turn)
            k.ball('wart', 1, sides=14)
            size = r * rng.uniform(0.075, 0.12) * (1.15 - 0.45 * q)
            k.last(top - [0, h * 0.12, 0] + p, (tilt, 0, turn), (size, size * 0.7, size))


def build(k):
    from kit import spline

    rng = np.random.default_rng(5)
    k.group = 'ground'
    n = len(k.objects)
    for x in np.linspace(-67, 67, 40):
        hump = 5.4 + 3.2 * math.exp(-((x + 42) / 20) ** 2) + 2.6 * math.exp(-((x - 50) / 16) ** 2)
        k.ball('moss', 1, (x + rng.uniform(-1, 1), -68.4 + rng.uniform(-0.6, 0.6), 6 + rng.uniform(-2, 3)))
        k.last(k.objects[-1]['ob'].location, (0, 0, 0), (5.4, hump, 6))
    k.blend(len(k.objects) - n, 'moss', voxel=0.8, smooth=5)
    k.group = 'grass'
    for i in range(20):
        x = rng.uniform(-10, 24) if i < 9 else rng.uniform(-70, 70)
        t = np.linspace(0, 1, 16)[:, None]
        lean, tall = rng.uniform(-5, 5), rng.uniform(5, 10.5)
        k.strap(np.array([x, -66, 12]) + [lean, 0, 0] * t ** 2 + [0, tall, 0] * t, 0.95 * (1 - t[:, 0]) ** 0.7 + 0.05, 'blade', cup=0.3)
    for i, c in enumerate(CAPS):
        shroom(k, *c, 10 + i)
    # A fern leaf that leans out at the left.
    k.group = 'fern'
    s = spline([(-58, -64, 2), (-66, -46, 1), (-69, -28, 2), (-66, -14, 3)], 40)
    k.tube(s, np.linspace(0.8, 0.2, 40), 'rib', sides=8)
    for i in range(3, 38, 2):
        for m in (-1, 1):
            q = i / 39
            long = 8.6 * math.sin(math.pi * (0.12 + 0.86 * q)) ** 0.8
            t = np.linspace(0, 1, 14)[:, None]
            a = math.radians(74 * m - 8)
            k.strap(s[i] + np.array([math.sin(-a), math.cos(a) + 0.25, 0.1]) * long * t, 1.25 * np.sin(np.pi * t[:, 0] ** 0.7) + 0.05, 'fern', cup=0.3, across=5)


def paint(p):
    import paint as P

    def cap(gill, rim, a_, b_):
        def hook(c, a, n, u, v, ao):
            under = u < 0.36
            blade = 0.5 + 0.5 * np.cos(v * math.tau * 34)
            g = P.rgb(gill) * (0.62 + 0.38 * blade)[:, None] * (0.72 + 0.28 * np.clip(u / 0.3, 0, 1))[:, None]
            streak = np.sin(v * math.tau * 9 + np.sin(u * 9) * 0.6) * 0.5 + 0.5
            top = c + (P.rgb(rim) - c) * (P.smooth(0.62, 0.42, u) * 0.75)[:, None]
            top = top * (0.94 + 0.08 * streak)[:, None]
            return np.where(under[:, None], g, top), a

        return hook

    p.mat('moss', '#5c9a3c', shade='#1f4a3e', light='#b8d85a', line='#0c1f1c', soft=0.7, depth=0.8, hook=lambda c, a, n, u, v, ao: (c, a))
    p.mat('blade', '#7cc24a', shade='#2a6a44', light='#d8f07a', line='#0c1f1c', soft=0.4)
    p.mat('fern', '#3f9a56', shade='#154a48', light='#a4dc6a', line='#0c1f1c', soft=0.4, crease='#154a48')
    p.mat('rib', '#8ac05a', line='#0c1f1c')
    p.mat('stem_rust', '#f4e2c0', shade='#a87a78', light='#fffaf0', line='#2a1018', soft=0.6, depth=0.9)
    p.mat('cap_rust', '#e0582a', shade='#8a1f3a', light='#ffb45a', line='#2a0a14', soft=0.55, gloss=0.5, tight=0.45, hook=cap('#f2d6ac', '#ffb060', 0, 0))
    p.mat('wart', '#fff0d4', shade='#c89a86', light='#ffffff', line='#5a1424', soft=0.5)
    p.mat('stem_glow', '#b8fff0', shade='#3a8aa8', light='#f4fffa', line='#0c2a3c', soft=0.6, by='u', depth=0.4)
    p.mat('cap_glow', '#2f9ab0', shade='#1c3f7c', light='#8af4e0', line='#0a1c34', soft=0.6, gloss=0.4, bounce='#7affd8', hook=cap('#9cffe4', '#5ce0d0', 0, 0))
    p.lay(p.group('fern', outer=1.0, inner=0.4), shadow=0.4)
    left = p.group('left', outer=1.2, inner=0.5)
    right = p.group('right', outer=1.15, inner=0.45)
    light = P.halo(right, 5.0, 0.9, '#3affd0')
    p.move(light, 'glow', tag='light', dur='2.6s', low='0.25', coarse=True, quality=60)
    s = lambda g: P.over(g, P.shadow(g[..., 3], strong=0.45) * P.face_mask(1280)[..., None])
    p.move(s(left), 'sway', tag='left', pivot=(-38, -68), dur='4.2s', turn='1.4deg')
    p.move(right, 'sway', tag='right', pivot=(46, -68), dur='3.5s', turn='1.6deg')
    ground = P.over(p.group('grass', outer=0.8, inner=0.3), p.group('ground', outer=1.2, inner=0))
    p.move(ground, '', tag='ground')
    dot = P.ink(P.stroke([(0, 0), (0.01, 0)], 1.9), '#e8fff4')
    dot = P.over(dot, P.halo(P.ink(dot[..., 3], '#3affd0'), 1.4, 1.8))
    for i, (x, y, d) in enumerate(((52, -30, 5.4), (64, -44, 6.6), (38, -52, 7.2))):
        p.move(p.moved(dot, x, y, 1.1 - 0.15 * i), 'rise', tag='spore', dur=f'{d}s', delay=f'{-1.9 * i - 0.8:.1f}s')
