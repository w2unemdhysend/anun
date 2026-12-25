"""A pale moon moth on the upper corner, a thin moon below it, and a small moth on its way. Drawn, not modelled."""
import math

import numpy as np

# Right half of the moth, its body along y. Front wing, hind wing with its long tail.
FORE = [(1.5, 6), (10, 15), (22, 21.5), (34, 22.5), (37.5, 19.5), (35, 13), (31, 5), (24, -2), (13, -5), (2, -3)]
HIND = [(1.5, 1), (12, -1), (22, -5), (26, -12), (22, -20), (17.5, -26), (18, -36), (23, -46), (22.5, -52), (17, -51), (13, -42), (10.5, -31), (6.5, -20), (2, -9)]


def closed(points, n=200):
    from line import spline

    p = np.array(points, float)
    # The corner at the body stays a corner.
    return spline(np.vstack([p, p[:1]]), n)


def paint(p):
    import paint as P
    from line import spline, turned

    n = 1280
    p.mat('wing', '#a4ecc0', shade='#3f9a9a', light='#f4ffe0', line='#173a3c', soft=0.9, depth=0.3, cool='#3a6ab0', warm='#fffbd0')
    p.mat('body', '#fff8e6', shade='#a898b0', light='#ffffff', line='#2a2438', soft=0.7)
    p.mat('moon', '#ffe9a8', shade='#c88a5a', light='#fffbe6', line='#4a2a3a', soft=0.7)

    def moth(at, turn, size):
        place = lambda q: turned(np.asarray(q, float) * size, turn) + at
        out = {}
        for m in (1, -1):
            side = np.array([m, 1])
            one = P.canvas()
            for shape, veins, eye in (
                (HIND, [[(3, -2), (12, -8), (21, -13)], [(3, -4), (10, -12), (18, -21)], [(3, -6), (8, -16), (13, -28), (17, -40), (19, -48)]], (14.5, -11.5, 2.5)),
                (FORE, [[(3, 5), (14, 12), (26, 16), (34, 18)], [(3, 3), (15, 7), (27, 9), (33, 10)], [(3, 1), (13, 2), (22, 2), (28, 2)]], (19.5, 11.5, 2.7)),
            ):
                o = place(closed(shape) * side)
                cover = P.shape([o])
                w = p.relief(cover, 'wing', high=3.0 * size, ridge=0.2, round_=True, outer=0.95, inner=0)
                # Pale towards the edge, veins, the dark arm in front, the eye.
                deep = P.blur(cover, 4.5 * size)
                w = P.over(P.ink(cover * P.smooth(0.8, 0.45, deep), '#fdf6c0', 0.5), w)
                for v in veins:
                    w = P.over(P.ink(P.stroke(place(spline(np.array(v) * side, 40)), np.linspace(0.85, 0.3, 40) * size), '#e8ffd8', 0.75) * cover[..., None], w)
                if shape is FORE:
                    arm = P.stroke(place(spline(np.array([(0, 6.5), (10, 15.4), (22, 21.6), (35.5, 21.9)]) * side, 60)), np.interp(np.linspace(0, 1, 60), [0, 0.4, 1], [3.4, 2.6, 0.8]) * size)
                    w = P.over(P.ink(arm * P.grown(cover, 0.7), '#8a2f5a'), w)
                e = place(np.array(eye[:2]) * side)
                dot = lambda r: P.stroke([e, e + 0.01], r * 2 * size)
                for r, ink in ((eye[2] * 1.35, '#8a2f5a'), (eye[2], '#ffd86a'), (eye[2] * 0.6, '#3a2050'), (eye[2] * 0.22, '#ffffff')):
                    w = P.over(P.ink(dot(r), ink), w)
                s = P.shadow(w[..., 3], strong=0.35, soft=1.0) * one[..., 3:]
                one = P.over(w, P.over(s, one))
            out[m] = one
        q = spline([(0, 9), (0, 3), (0, -5), (0, -12)], 60)
        body = P.stroke(place(q), np.interp(np.linspace(0, 1, 60), [0, 0.12, 0.35, 0.6, 1], [4.0, 6.2, 7.4, 5.4, 2.2]) * size)
        b = p.relief(body, 'body', high=3 * size, ridge=0.4, round_=True, outer=0.9, inner=0)
        for y in (-3.5, -6, -8.4):
            b = P.over(P.ink(P.stroke(place([(-3, y), (0, y - 0.8), (3, y)]), 0.8 * size) * body[..., None][..., 0], '#c8a8b8', 0.8), b)
        feel = np.zeros((n, n))
        for m in (1, -1):
            stem = spline([(0.8 * m, 9.5), (4.5 * m, 14), (9.5 * m, 15.5)], 30)
            feel = np.maximum(feel, P.stroke(place(stem), 0.9 * size))
            for i in range(4, 28, 3):
                feel = np.maximum(feel, P.stroke(place([stem[i], stem[i] + [1.4 * m, -2.4]]), 0.6 * size))
                feel = np.maximum(feel, P.stroke(place([stem[i], stem[i] + [-0.6 * m, 2.6]]), 0.6 * size))
        out[0] = P.over(b, P.ringed(P.ink(feel, '#ffdf9a'), 0.5, '#4a2a3a'))
        return out

    # The moon.
    c = np.array([-49.0, -48.0])
    x, y = P.grid(n)
    px = n / P.ROOM
    disc = np.clip(0.5 + (23 - np.hypot(x - c[0], y - c[1])) * px, 0, 1)
    bite = np.clip(0.5 + (20.5 - np.hypot(x - c[0] - 9.2, y - c[1] - 7.4)) * px, 0, 1)
    horn = p.relief(disc * (1 - bite), 'moon', high=3.4, ridge=0.3, round_=True, outer=1.1, inner=0)
    p.move(P.halo(horn, 6, 0.55, '#ffe08a'), 'glow', tag='moonlight', dur='3.4s', low='0.35', coarse=True, quality=60)
    p.lay(horn, shadow=0.45)
    # Stars on threads, three lengths.
    for sx, top, low, r in ((-34, -36, -45, 2.7), (-41, -30, -52, 3.4), (-50, -31, -40, 2.3)):
        thread = P.ink(P.stroke([(sx, top), (sx, low)], 0.6), '#ffe9a8', 0.9)
        a = np.linspace(0, math.tau, 11)[:-1] + math.pi / 2
        star = P.shape([np.c_[sx + np.cos(a) * r * np.where(np.arange(10) % 2, 0.45, 1), low - r + np.sin(a) * r * np.where(np.arange(10) % 2, 0.45, 1)]])
        p.move(P.over(P.ringed(P.ink(star, '#fff3c0'), 0.7, '#4a2a3a'), P.ringed(thread, 0.35, '#4a2a3a')), 'sway', tag='star', pivot=(sx, top), dur=f'{2.6 + abs(sx) % 7 * 0.3:.1f}s', turn='7deg')
    p.quality = 78
    for at, turn, size, d, name in ((np.array([43.5, 47.5]), 18, 0.79, 3.6, 'big'), (np.array([-60.0, 34.0]), -28, 0.32, 1.9, 'small')):
        w = moth(at, turn, size)
        whole = P.over(w[0], P.over(w[1], w[-1]))
        s = P.shadow(whole[..., 3], strong=0.4, soft=1.8, x=1.6, y=-2.6) * P.face_mask(n)[..., None]
        axis = turned(np.array([0.0, 1.0]), turn)
        for m, tag in ((1, 'right'), (-1, 'left')):
            art = P.over(w[m], s) if m == 1 and name == 'big' else w[m]
            p.move(art, 'swing', tag=f'{name}-{tag}', pivot=tuple(at), dur=f'{d}s', delay='0s' if m == 1 else f'{-d}s', turn='4.5deg')
        p.move(w[0], '', tag=f'{name}-body')
    for i, (gx, gy, r) in enumerate(((-2, 62, 6), (70, -8, 6), (-66, 58, 5))):
        p.glint((gx, gy), r, ink='#f0ffd8', dur='4.6s', delay=f'{-1.5 * i}s')
