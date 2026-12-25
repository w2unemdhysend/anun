"""Plasters stuck on at odd angles and felt-pen doodles between them. The doodles are drawn twice, so the line trembles."""
import math

import numpy as np


def build(k):
    from kit import rounded, turned

    for i, (g, x, y, turn, w, mat, z) in enumerate((('a', 47, -47, 42, 21, 'skin', 6), ('b', 46, -46, -40, 19, 'pink', 9), ('c', -48, 47, 38, 17, 'blue', 6))):
        k.group = g
        put = lambda q: turned(np.c_[np.asarray(q, float), np.zeros(len(q))], 0, 0, turn)[:, :2] + [x, y]
        h = 6.6
        k.plate([put(rounded([(-w, h), (w, h), (w, -h), (-w, -h)], 6.0, 90))], 2.6, mat, bevel=1.1, z=z)
        k.plate([put(rounded([(-7, h - 1.2), (7, h - 1.2), (7, -h + 1.2), (-7, -h + 1.2)], 1.4, 60))], 1.4, f'{mat}pad', bevel=0.5, z=z + 1.4)
        for sx in (-1, 1):
            for dx in (0, 3.2):
                for dy in (-3, 0, 3):
                    q = put([(sx * (w - 3.6 - dx), dy)])[0]
                    k.ball('hole', 1); k.last((*q, z + 1.3), (0, 0, 0), (0.55, 0.55, 0.2))


def paint(p):
    import paint as P
    from line import spline

    for m, base, shade, light, pad in (('skin', '#f0b48a', '#b86a6a', '#ffdcb8', '#ffd0a8'), ('pink', '#ff8fb4', '#c2487e', '#ffc8dc', '#ffb4cc'), ('blue', '#74c4f0', '#3a72b8', '#c0ecff', '#9adcf8')):
        p.mat(m, base, shade=shade, light=light, line='#2a1230', soft=0.4, depth=0.8)
        p.mat(f'{m}pad', pad, shade=shade, light='#ffffff', line='#2a1230', crease=shade, soft=0.4)
    p.mat('hole', '#8a4a5a', lit=True, quiet=True)

    def heart(x, y, s):
        t = np.linspace(0.12, math.tau - 0.02, 70)
        return np.c_[x + s * 0.062 * 16 * np.sin(t) ** 3, y + s * 0.062 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t))]

    def star(x, y, s, a0=90):
        q = [(x + s * math.cos(math.radians(a0 + 144 * i)), y + s * math.sin(math.radians(a0 + 144 * i))) for i in range(6)]
        return np.array(q)

    LINES = [
        ('#ff4a5e', 2.5, heart(-50, -44, 13)), ('#ff4a5e', 2.0, heart(-64, -24, 6)),
        ('#ffd23a', 2.5, star(52, 50, 13, 96)), ('#ffd23a', 1.9, star(34, 63, 6.4, 80)),
        # A crown, a bolt, a spiral, three quick strokes, a face.
        ('#7be0ff', 2.3, np.array([(-20, 57), (-23, 69), (-14.5, 62), (-9, 71), (-3.5, 62), (5, 69), (2, 57), (-20, 57)])),
        ('#b48cff', 2.3, np.array([(62, 20), (54, 7), (63, 7), (55, -8)])),
        ('#8cf08a', 2.1, np.array([(-61 + 0.34 * t * math.cos(t), 6 + 0.34 * t * math.sin(t)) for t in np.linspace(1, 19, 90)])),
        ('#ffffff', 2.1, np.array([(-26, -57), (-20, -66)])), ('#ffffff', 2.1, np.array([(-17, -56), (-13, -67)])), ('#ffffff', 2.1, np.array([(-8, -57), (-6, -66)])),
        ('#ff9a4a', 2.1, np.array([(10 + 6.6 * math.cos(t), -61 + 6.6 * math.sin(t)) for t in np.linspace(0.4, 6.8, 50)])),
        ('#ff9a4a', 1.9, np.array([(7.2, -58), (7.3, -60)])), ('#ff9a4a', 1.9, np.array([(12.4, -58), (12.5, -60)])),
        ('#ff9a4a', 1.7, np.array([(7 + 6 * t, -63.2 - 2.2 * math.sin(t * math.pi)) for t in np.linspace(0, 1, 12)])),
    ]

    def drawn(seed):
        g = np.random.default_rng(seed)
        out = P.canvas()
        for colour, w, line in LINES:
            m = 9 if len(line) > 20 else len(line)
            # The hand shakes a little: every line is bent by a few slow waves.
            q = np.asarray(line, float)
            t = np.linspace(0, 1, len(q))[:, None]
            q = q + sum(g.uniform(-0.55, 0.55, 2) * np.sin(t * f + g.uniform(0, 6)) for f in (4, 9, 15))
            d = np.linspace(0, 1, 200)
            q = np.stack([np.interp(d, t[:, 0], q[:, 0]), np.interp(d, t[:, 0], q[:, 1])], -1)
            out = P.over(P.ink(P.stroke(q, w * (0.92 + 0.16 * np.sin(d * 9 + m))), colour), out)
        out = P.ringed(out, 1.05, '#241030')
        return P.over(out, P.shadow(out[..., 3], strong=0.35, soft=0.8) * P.face_mask(1280)[..., None])

    for g in 'abc':
        p.lay(p.group(g, outer=1.15, inner=0.4), shadow=0.5)
    p.move([drawn(s) for s in (3, 14, 25)], 'strip', tag='doodle', dur='0.75s', cells=3, quality=68)
