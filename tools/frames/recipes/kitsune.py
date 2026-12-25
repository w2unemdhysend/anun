"""A fox mask pushed up to one side, its cord and tassel, and fox fire at the other corner."""
import math

import numpy as np

AT, LEAN, SIZE = np.array([43.0, 43.0]), -13, 0.87
HALF = [(0, -23), (3.4, -22.2), (6.2, -18.6), (9.2, -12.5), (14.6, -7), (20.4, -1.5), (22.4, 6), (20.4, 13), (14, 18), (7, 19.6), (0, 19)]
EAR = [(4.5, 15), (6.5, 24), (12.5, 33.5), (19.6, 37), (22.8, 27), (22.6, 17), (20, 9), (12, 9)]
INNER = [(10, 18), (11.5, 25), (15.5, 31), (18.6, 33), (19.8, 26), (19.4, 18), (16, 14)]


def build(k):
    from kit import spline

    def put():
        k.last((*AT, 0), (0, 0, LEAN), (SIZE, SIZE, 1))

    half = spline(HALF, 90)[:, :2]
    face = np.vstack([half, half[1:-1][::-1] * [-1, 1]])
    muzzle = lambda x, y: 6.2 * np.exp(-(x / 5.2) ** 2 - ((y + 12) / 9) ** 2) - 2.0 * np.exp(-((np.abs(x) - 9.5) / 5.5) ** 2 - ((y - 1.5) / 4) ** 2) + 1.4 * np.exp(-((np.abs(x) - 9) / 7) ** 2 - ((y - 9) / 4) ** 2)
    k.group = 'ears'
    for m in (-1, 1):
        for o, mat, z, h in ((EAR, 'white', 2, 3.2), (INNER, 'inner', 5.0, 0.8)):
            q = np.array(o, float) * [m, 1]
            k.dome(spline(np.vstack([q, q[:1]]), 90)[:-1, :2], h, mat, power=2.4, z=z); put()
    k.group = 'mask'
    k.dome(face, 8, 'white', power=2.6, middle=(0, 0), lift=muzzle, z=6); put()
    # Cords: one runs along the upper edge and away behind the corner, the other hangs down the side.
    k.group = 'cord'
    for off in (-0.9, 0.9):
        a = np.linspace(0, 1, 120)
        line = spline([(24, 54, 5), (4, 55.5, 5), (-18, 53.5, 5), (-38, 53.5, 5), (-53, 50, 2), (-56, 40, -5)], 120)
        k.tube(line + np.c_[np.zeros(120), off * np.cos(a * 60), off * np.sin(a * 60)], 1.25, 'cord', sides=12)
    k.group = 'tassel'
    line = spline([(61, 42, 9), (66, 32, 9), (63, 20, 9), (65, 8, 9)], 90)
    for off in (-0.85, 0.85):
        a = np.linspace(0, 1, 90)
        k.tube(line + np.c_[off * np.cos(a * 44), np.zeros(90), off * np.sin(a * 44)], 1.2, 'cord', sides=12)
    # A flat knot of three loops.
    for w in (-62, 0, 62):
        a = np.linspace(0, math.tau, 50, endpoint=False)
        q = np.stack([2.5 * np.sin(a), 5.2 + 4.8 * np.cos(a)], -1)
        c, s = math.cos(math.radians(w)), math.sin(math.radians(w))
        k.tube(np.c_[65 + q[:, 0] * c + q[:, 1] * s, 1.5 + (-q[:, 0] * s + q[:, 1] * c) * 0.95, np.full(50, 11.0)], 1.15, 'cord', sides=10, closed=True)
    k.lathe([(0.02, 0), (2.6, 0.3), (4.4, 2), (4.9, 4.6), (4.2, 7), (2.2, 8.6), (1.2, 9.2), (0.02, 9.4)], 'gold', 32, sharp=0)
    k.last((65, -10, 11), (8, 0, 0))
    k.tube([(62, -7.4, 15.6), (65, -7.8, 16.2), (68, -7.4, 15.6)], 0.55, 'slit', sides=8)
    k.ball('gold', 2.4, (65, -13, 11))
    rng = np.random.default_rng(3)
    for i in range(19):
        x = (i - 9) / 9
        t = np.linspace(0, 1, 20)[:, None]
        z = 9 + 2.2 * math.sqrt(max(0, 1 - x * x)) * (1 if i % 2 else -0.4)
        k.tube(np.array([65 + 1.4 * x, -14, z]) + [2.6 * x, -21 - rng.uniform(0, 2.4), 0] * t + np.array([0.7, 0, 0]) * np.sin(t * 5 + i), 0.75, 'thread', sides=8)


def paint(p):
    import paint as P
    from line import spline, turned

    place = lambda q: turned(np.asarray(q, float) * SIZE, LEAN) + AT
    p.mat('white', '#fff8ee', shade='#a48cc0', light='#ffffff', line='#2a1028', soft=0.8, gloss=0.35, tight=0.5, depth=0.5, cool='#6a4ab0', warm='#fff2d8')
    p.mat('inner', '#e02a40', shade='#8a1038', light='#ff7a70', line='#5a0a28', soft=0.6)
    p.mat('cord', '#e02238', shade='#7a0c34', light='#ff8070', line='#2a0614', soft=0.45, depth=0.8)
    p.mat('thread', '#f03a44', shade='#8a1038', light='#ff9a80', line='#2a0614', soft=0.45)
    p.mat('gold', '#ffc440', shade='#a8541e', light='#fff4b8', line='#3a140c', soft=0.4, gloss=0.8, tight=0.3)
    p.mat('slit', '#3a140c', lit=True)
    ears, mask = p.group('ears', outer=1.15, inner=0.4), p.group('mask', outer=1.2, inner=0)

    def mark(art, cover, ink):
        """Paint on the lacquer: it takes the light and the shade of what is under it."""
        lum = np.clip(art[..., :3].mean(-1, keepdims=True) / 0.93, 0, 1.05)
        m = (cover * (art[..., 3] > 0.98))[..., None]
        return np.concatenate([art[..., :3] * (1 - m) + np.clip(P.rgb(ink) * lum, 0, 1) * m, art[..., 3:]], -1)

    w = lambda a, *stops: np.interp(np.linspace(0, 1, 40), np.linspace(0, 1, len(stops)), stops) * SIZE
    red, black, gold = (np.zeros((1280, 1280)) for _ in range(3))
    for m in (-1, 1):
        f = np.array([m, 1])
        line = lambda pts: place(spline(np.array(pts, float) * f, 40))
        # Eye: a slit that rises outwards, with a red sweep over it.
        black = np.maximum(black, P.stroke(line([(4.6, -0.8), (9, 1.6), (14.4, 5.4)]), w(0, 0.5, 3.4, 0.6)))
        red = np.maximum(red, P.stroke(line([(3.8, 1.2), (9, 5.0), (16.6, 9.4)]), w(0, 0.3, 3.0, 0.3)))
        red = np.maximum(red, P.stroke(line([(6.4, -4.8), (12, -2.6), (17.4, 1.4)]), w(0, 0.3, 1.7, 0.2)))
        gold = np.maximum(gold, P.stroke(line([(5.0, -1.4), (9.6, 0.0), (14.4, 3.6)]), w(0, 0.2, 0.9, 0.2)))
        for a, b in (((8.0, -11.6), (13.8, -7.6)), ((6.8, -14.2), (11.4, -12.0))):
            red = np.maximum(red, P.stroke(line([a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.5), b]), w(0, 0.3, 1.3, 0.2)))
        # Three drops on the brow.
        red = np.maximum(red, P.stroke(line([(3.4, 10.6), (4.6, 13.2), (4.2, 16.4)]), w(0, 0.3, 2.3, 0.2)))
    red = np.maximum(red, P.stroke(place(spline([(0, 8.4), (0, 12.4), (0, 17.4)], 40)), w(0, 0.4, 3.0, 0.2)))
    black = np.maximum(black, P.shape([place([(-2.7, -17.6), (2.7, -17.6), (1.2, -20.4), (0, -21.0), (-1.2, -20.4)])]))
    black = np.maximum(black, P.stroke(place(spline([(-4.6, -20.4), (-2.0, -22.0), (0, -21.2), (2.0, -22.0), (4.6, -20.4)], 40)), 0.7))
    for cover, ink in ((red, '#dc1e38'), (gold, '#ffb82e'), (black, '#2a0e20')):
        mask = mark(mask, cover, ink)
    p.lay(p.group('cord', outer=1.05, inner=0.45), 'both', shadow=0.45)
    s = P.shadow(P.over(mask, ears)[..., 3], strong=0.5, soft=1.8) * np.maximum(P.face_mask(1280), p.front[..., 3])[..., None]
    p.quality = 80
    p.move(p.group('tassel', outer=1.1, inner=0.45), 'swing', tag='tassel', pivot=(61, 42), dur='2.3s', turn='4deg')
    p.move(P.over(mask, P.over(ears, s)), 'sway', tag='mask', pivot=tuple(AT), dur='4.8s', turn='1.2deg')

    def fire(at, size):
        out = P.canvas()
        for outline, ink in (
            ([(0, -10), (-7.4, -7.4), (-9.6, 0), (-6.4, 7), (-5.6, 13), (-1.4, 9.6), (1.2, 16), (4.4, 24), (5.2, 14.6), (8.4, 9), (9.8, 1), (7.4, -7)], '#2f52e8'),
            ([(0, -8.6), (-5.6, -5.6), (-6.4, 1), (-3, 7.6), (0, 6.6), (3.4, 14.6), (5.4, 6.6), (6.8, 0), (5.2, -6)], '#4fb8ff'),
            ([(0, -7.2), (-3.6, -4), (-3.6, 0.8), (-0.6, 3.8), (2.4, 7.4), (4.0, 1), (3.4, -4.6)], '#e6fdff'),
        ):
            q = np.array(outline, float) * size + at
            cover = P.blur(P.shape([spline(np.vstack([q, q[:1]]), 160)]), 0.14)
            out = P.over(P.ink(cover, ink), out)
        return P.ringed(out, 0.95, '#141048')

    big, small, tiny = fire((-55, -48), 1.0), fire((-31, -63), 0.62), fire((-66, -14), 0.42)
    p.move(P.halo(P.over(big, P.over(small, tiny)), 5, 0.95, '#3a7aff'), 'glow', tag='firelight', dur='1.8s', low='0.45', coarse=True, quality=60)
    for name, art, pivot, d in (('big', big, (-55, -57), 1.3), ('small', small, (-31, -69), 1.05), ('tiny', tiny, (-66, -18), 0.9)):
        p.move(art, 'flicker', tag=f'fire-{name}', pivot=pivot, dur=f'{d}s')
