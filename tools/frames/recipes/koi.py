"""Two koi that circle the picture in clear water, seen from above."""
import math

import numpy as np

FISH = [
    ('low', [(26, -56, 9), (6, -62, 8), (-18, -61, 7), (-39, -54, 6), (-55, -39, 5), (-61, -20, 4)], 9.4, 'orange'),
    ('high', [(-22, 61, 8), (-2, 66, 7), (20, 64, 7), (41, 57, 6), (56, 42, 5), (62, 22, 4)], 8.6, 'ink'),
]


def build(k):
    from kit import spline, unit

    for name, pts, r, mat in FISH:
        line = spline(np.array(pts) * [0.94, 0.89, 1], 150)
        s = np.linspace(0, 1, 150)
        wide = r * np.interp(s, [0, 0.03, 0.09, 0.2, 0.36, 0.6, 0.84, 1], [0.25, 0.5, 0.74, 0.95, 1.0, 0.74, 0.36, 0.2])
        wide = np.convolve(np.pad(wide, 5, 'edge'), np.ones(11) / 11, 'valid')
        t = unit(np.gradient(line, axis=0))
        side = unit(np.cross(t, [0, 0, 1.0]))
        k.group = f'{name}_fins'
        for i, m, long, w, lean in ((36, 1, 2.0, 0.62, 52), (36, -1, 2.0, 0.62, 52), (82, 1, 1.05, 0.36, 40), (82, -1, 1.05, 0.36, 40)):
            q = np.linspace(0, 1, 30)
            a = np.radians(lean * (1 - 0.55 * q))
            way = side[i] * m * np.sin(a)[:, None] + t[i] * np.cos(a)[:, None]
            p = line[i] + side[i] * m * wide[i] * 0.72 - [0, 0, 2.5] + np.cumsum(way, 0) / 30 * r * long
            k.strap(p, r * w * np.sin(np.pi * np.clip(0.14 + 0.8 * q, 0, 1)) ** 0.8, f'{mat}_fin', cup=0.12, wave=0.07, waves=4, across=13)
        k.group = f'{name}_tail'
        for m in (-1, 1):
            q = np.linspace(0, 1, 40)
            a = m * np.radians(20 + 26 * np.sin(q * 2.2))
            way = t[-1] * np.cos(a)[:, None] + side[-1] * np.sin(a)[:, None]
            p = line[-4] + np.cumsum(way, 0) / 40 * r * 2.7 + np.c_[np.zeros((40, 2)), -1.5 + 2.0 * np.sin(q * 5 + m)]
            k.strap(p, r * 0.5 * np.interp(q, [0, 0.2, 0.6, 1], [0.35, 0.75, 1, 0.06]), f'{mat}_fin', face=(0.3 * m, 0.2, 1), cup=0.2, wave=0.12, waves=3, across=13)
        k.group = f'{name}_body'
        k.tube(line, wide, mat, sides=48, flat=0.72)
        # The back fin lies along the ridge.
        q = np.linspace(0, 1, 44)
        ridge = line[46:90] + np.c_[np.zeros((44, 2)), wide[46:90] * 0.72] + side[46:90] * (0.9 * np.sin(q * 3))[:, None]
        k.strap(ridge, r * 0.17 * np.sin(np.pi * np.clip(0.05 + 0.9 * q, 0, 1)) ** 0.6, f'{mat}_fin', cup=0.3, across=7)
        for m in (-1, 1):
            e = line[11] + side[11] * m * wide[11] * 0.78 + [0, 0, wide[11] * 0.44]
            k.ball('eye', r * 0.13, e, sides=18)
            b = line[1] + side[1] * m * r * 0.32 + [0, 0, 1]
            z = np.linspace(0, 1, 14)[:, None]
            k.tube(b + (side[1] * m * 0.8 - t[1]) * r * 0.5 * z + side[1] * m * r * 0.2 * z ** 2, r * 0.06 * (1.1 - z[:, 0]), f'{mat}_fin', sides=8)
    k.group = 'pads'
    for x, y, r, turn in ((58, -50, 15.5, 130), (42, -65, 8.6, 20)):
        a = np.linspace(math.radians(13), math.radians(347), 80)
        o = np.vstack([[0.05, 0], np.c_[np.cos(a), np.sin(a)] * (1 + 0.012 * np.sin(a * 9))[:, None]]) * r
        k.dome(o, 1.3, 'pad', power=6, middle=(-0.2 * r, 0), lift=lambda x_, y_, r=r: 1.7 * (np.hypot(x_, y_) / r) ** 5, z=4 if r > 10 else 7)
        k.last((x, y, 0), (0, 0, turn))
    k.group = 'lotus'
    c = np.array([57, -50, 9.0])
    for ring, (n, long, w, up) in enumerate(((8, 10.5, 2.9, 0.25), (7, 8.4, 2.6, 0.6), (5, 5.6, 2.1, 1.1))):
        for i in range(n):
            a = math.tau * (i + 0.5 * (ring % 2)) / n + 0.2
            q = np.linspace(0, 1, 22)
            out = np.array([math.sin(a), math.cos(a), 0])
            p = c + out * (long * np.sin(q * 1.35))[:, None] + np.array([0, 0, 1]) * (ring * 1.5 + long * up * (1 - np.cos(q * 1.5)))[:, None]
            k.strap(p, w * np.sin(np.pi * np.clip(0.12 + 0.88 * q ** 0.9, 0, 1)) ** 0.75 + 0.05, 'petal', face=(-out[0] * 0.4, -out[1] * 0.4, 1), cup=0.45)
    k.ball('heart', 1.9, c + [0, 0, 7])


def paint(p):
    import paint as P

    def skin(base, patches, black):
        def hook(c, a, n, u, v, ao):
            lum = np.clip(c.mean(1, keepdims=True) / 0.88, 0.2, 1.15)
            across = np.cos(v * math.tau)
            wob = 0.05 * np.sin(u * 31 + across * 4) + 0.12 * np.sin(across * 5 + u * 14)
            out = c
            for ink, spots in ((patches[0], patches[1]), (black[0], black[1])):
                near = np.min([np.hypot((u - x) / rx, (across - y) / ry) for x, y, rx, ry in spots], 0) + wob
                m = P.smooth(1.04, 0.94, near)[:, None]
                out = out + (np.clip(P.rgb(ink) * lum, 0, 1) - out) * m
            # Scales on the back, none on the head.
            su, sv = u * 40, across * 5.2
            row = np.floor(su)
            cell = np.hypot((su - row - 0.1) * 0.9, (((sv + 0.5 * (row % 2)) % 1) - 0.5) * 1.25)
            net = P.smooth(0.62, 0.72, cell) * P.smooth(0.2, 0.26, u) * P.smooth(0.95, 0.85, u)
            return out * (1 - 0.2 * net)[:, None], a

        return hook

    fin = lambda tint: lambda c, a, n, u, v, ao: (c * (0.86 + 0.16 * np.cos((v - 0.5) * 44))[:, None], np.interp(u, [0, 0.35, 1], [0.95, 0.8, 0.45]))
    p.mat('orange', '#fff6ea', shade='#8a86c8', light='#ffffff', line='#2a1230', soft=0.9, gloss=0.5, tight=0.6, depth=0.3, hook=skin(0, ('#ff5a1f', [(0.1, 0.1, 0.1, 1.2), (0.36, -0.3, 0.12, 0.8), (0.6, 0.5, 0.09, 0.9), (0.82, -0.1, 0.08, 1.2)]), ('#2a1a30', [(0.46, 0.75, 0.035, 0.3)])))
    p.mat('orange_fin', '#ffe6d0', shade='#e88a6a', light='#ffffff', line='#5a2438', soft=0.8, depth=0.2, hook=fin(0))
    p.mat('ink', '#fdf4ea', shade='#8a86c8', light='#ffffff', line='#1c1024', soft=0.9, gloss=0.5, tight=0.6, depth=0.3, hook=skin(0, ('#e8283a', [(0.13, 0.0, 0.055, 0.6), (0.44, 0.45, 0.1, 0.7), (0.74, -0.4, 0.07, 0.9)]), ('#241a34', [(0.28, -0.6, 0.075, 0.7), (0.57, -0.1, 0.05, 0.8), (0.86, 0.5, 0.06, 1.0), (0.05, 0.7, 0.035, 0.5)])))
    p.mat('ink_fin', '#eceaf8', shade='#6a6a9a', light='#ffffff', line='#241a34', soft=0.8, depth=0.2, hook=fin(0))
    p.mat('eye', '#1c1020', shade='#0a0610', light='#a0a0c0', line='#1c1024', gloss=1)

    def pad(c, a, n, u, v, ao):
        w = np.arctan2(v, u)
        rib = np.exp(-((((w / math.tau * 13) % 1) - 0.5) / 0.05) ** 2) * P.smooth(0.0, 0.03, np.hypot(u, v))
        return c + (P.rgb('#bff08a') - c) * (0.55 * rib)[:, None], a

    p.mat('pad', '#3f9f5a', shade='#145a58', light='#a0e87a', line='#0a2a2a', soft=0.6, depth=0.5, hook=pad)
    p.mat('petal', [(0, '#ffe9a8'), (0.3, '#ffd0e4'), (1, '#ff6fae')], shade='#c04a9a', light='#fff4fa', line='#5a1240', soft=0.6, depth=0.5)
    p.mat('heart', '#ffd040', shade='#d07a1a', light='#fff4b0', line='#7a3a1a')
    # Rings on the water, before and behind.
    x, y = P.grid(1280)
    rings = np.zeros((1280, 1280))
    for cx, cy, rr in ((-52, -50, (13, 20, 26)), (50, 52, (12, 19, 25)), (57, -50, (20, 24))):
        for i, r in enumerate(rr):
            w = np.arctan2(y - cy, x - cx)
            d = np.abs(np.hypot(x - cx, (y - cy)) - r - 0.6 * np.sin(w * 3 + i))
            rings = np.maximum(rings, P.smooth(1.0, 0.35, d) * (0.5 + 0.5 * np.sin(w * 2 + i * 1.8)) * (1 - 0.2 * i))
    water = P.ink(rings, '#d4f8ff', 0.85)
    water = P.over(water, P.ink(np.roll(rings, (7, 5), (0, 1)), '#1f6ab8', 0.5)) * P.fade(1280, 6)
    p.quality = 78
    p.move(water, 'glow', tag='rings', dur='2.8s', low='0.35', coarse=True, quality=70)
    pads = p.group('pads', outer=1.1, inner=0.4)
    p.lay(pads, shadow=0.4)
    p.lay(p.group('lotus', outer=1.0, inner=0.45), shadow=0.45)
    from line import spline

    for (name, pts, r, _), d in zip(FISH, (4.4, 5.2)):
        line = spline(np.array(pts) * [0.94, 0.89, 1], 150)
        fins = p.group(f'{name}_fins', outer=0.9, inner=0.35)
        body = P.over(p.group(f'{name}_body', outer=1.15, inner=0.35), fins)
        tail = p.group(f'{name}_tail', outer=0.95, inner=0.35)
        both = P.over(body, tail)
        s = P.shadow(both[..., 3], strong=0.36, soft=2.0, x=1.8, y=-3.0) * P.face_mask(1280)[..., None]
        p.move(P.over(tail, s), 'swing', tag=f'{name}-tail', pivot=tuple(line[-6][:2]), dur=f'{d * 0.42:.1f}s', turn='7deg')
        p.move(body, 'sway', tag=name, pivot=tuple(line[-10][:2]), dur=f'{d * 0.84:.1f}s', turn='1.3deg')
