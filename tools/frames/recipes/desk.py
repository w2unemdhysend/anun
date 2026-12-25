"""A desk late at night: a lamp that leans in, books, headphones, a plant."""
import math

import numpy as np


def book(k, x, y, w, h, turn, mat, z=9):
    from kit import turned

    put = lambda q: turned(np.c_[np.asarray(q, float), np.zeros(len(q))], 0, 0, turn)[:, :2] + [x, y]
    k.plate([put([(-w, h), (w, h), (w, h * 0.62), (-w, h * 0.62)])], 13, mat, bevel=0.7, z=z)
    k.plate([put([(-w, -h * 0.62), (w, -h * 0.62), (w, -h), (-w, -h)])], 13, mat, bevel=0.7, z=z)
    k.plate([put([(-w, h), (-w + 2.2, h), (-w + 2.2, -h), (-w, -h)])], 13, mat, bevel=0.9, z=z)
    k.plate([put([(-w + 1.4, h * 0.66), (w - 1.4, h * 0.66), (w - 1.4, -h * 0.66), (-w + 1.4, -h * 0.66)])], 10.5, 'pages', bevel=0.3, z=z)
    for dy in (-0.25, 0.1, 0.4):
        k.plate([put([(-w + 3, h * dy + 0.16), (w - 2, h * dy + 0.16), (w - 2, h * dy - 0.16), (-w + 3, h * dy - 0.16)])], 0.3, 'edge', bevel=0.05, z=z + 5.2)


def build(k):
    from kit import spline, turned

    k.group = 'top'
    k.plate([[(-70, -66), (70, -66), (70, -60), (-70, -60)]], 16, 'wood', bevel=1.4, z=7)
    k.group = 'books'
    book(k, -39, -56.4, 21, 3.7, 0, 'red')
    book(k, -41, -48.6, 18, 3.8, 2, 'teal')
    book(k, -38, -41.2, 15.5, 3.2, -3, 'yellow')
    # Headphones laid over the pile.
    k.group = 'phones'
    a = np.linspace(math.radians(8), math.radians(172), 60)
    c = np.array([-39.0, -36.0, 16])
    k.tube(np.c_[c[0] + 14.5 * np.cos(a), c[1] + 17 * np.sin(a), np.full(60, 15.0)], np.interp(np.linspace(0, 1, 60), [0, 0.2, 0.5, 0.8, 1], [1.3, 1.6, 2.4, 1.6, 1.3]), 'band', sides=16)
    for m in (-1, 1):
        k.ball('cup', 1); k.last((c[0] + m * 14.8, c[1] - 1.5, 17), (0, 0, m * 8), (4.4, 7.6, 7))
        k.ball('cushion', 1); k.last((c[0] + m * 11.2, c[1] - 1.7, 17), (0, 0, m * 8), (2.9, 6.6, 6.4))
    # The plant.
    k.group = 'plant'
    k.lathe([(0, 0), (5.6, 0), (6.8, 9.4), (7.8, 9.6), (7.8, 12), (6.6, 12), (6.2, 10.6), (0, 10.6)], 'pot', 32, sharp=40)
    k.last((14, -60, 9), (10, 0, 0))
    for i, (ang, long, w) in enumerate(((-58, 15, 3.0), (-28, 20, 3.4), (4, 22, 3.6), (34, 19, 3.4), (62, 14, 3.0))):
        t = np.linspace(0, 1, 30)
        h = np.radians(ang * (0.35 + 0.9 * t))
        q = np.cumsum(np.stack([np.sin(h), np.cos(h)], 1), 0) / 30 * long
        k.strap(np.c_[14 + q[:, 0], -49 + q[:, 1], 9 + 3 * np.sin(t * 3) + (i % 2) * 2], w * np.sin(np.pi * t ** 0.75) ** 0.8 + 0.05, 'leaf', face=(0.2 * (i - 2) / 2, 0.1, 1), cup=0.35)
    # The lamp: foot, two arms, a shade that looks at the desk.
    k.group = 'lamp'
    k.lathe([(0, 0), (9, 0), (9, 1.4), (7.4, 3.4), (2.2, 4.4), (0, 4.4)], 'enamel', 36, sharp=40)
    k.last((52, -60, 9), (12, 0, 0))
    p0, p1, p2 = np.array([52.0, -56, 10]), np.array([67.0, -10, 9]), np.array([58.0, 34, 10])
    for a_, b_ in ((p0, p1), (p1, p2)):
        k.tube([a_, a_ + (b_ - a_) * 0.5, b_], 1.25, 'steel', sides=14)
    for q in (p1, p2):
        k.ball('enamel', 2.9, q)
    k.lathe([(12.6, 0), (12.9, 0.6), (10.8, 6), (6.6, 11), (3.4, 13), (3.0, 16.4), (0, 16.8)], 'enamel', 40, sharp=40)
    k.last((47.5, 34.5, 10), (24, 0, 36))
    k.group = 'bulb'
    k.ball('bulb', 5.2, (49, 34.8, 13))


def paint(p):
    import paint as P

    p.mat('wood', '#a8623c', shade='#4f2438', light='#e8a468', line='#1c0a18', soft=0.4, depth=0.7)
    for m, b, s, l in (('red', '#d8455a', '#7a1c48', '#ff9a8a'), ('teal', '#2f9a9a', '#174a6a', '#8ae0c8'), ('yellow', '#f0b04a', '#a0503a', '#ffe6a0')):
        p.mat(m, b, shade=s, light=l, line='#1c0a18', soft=0.4)
    p.mat('pages', '#fff0d8', shade='#c8a0a0', light='#ffffff', line='#1c0a18')
    p.mat('edge', '#c8a8a0', lit=True, quiet=True)
    p.mat('band', '#3e3a5c', shade='#1c1836', light='#9a94cc', line='#100a1e', soft=0.4, gloss=0.4)
    p.mat('cup', '#5a548c', shade='#28224e', light='#b4acec', line='#100a1e', soft=0.4, gloss=0.5)
    p.mat('cushion', '#2a2440', shade='#141024', light='#6a6290', line='#100a1e')
    p.mat('pot', '#e87a4e', shade='#8c3048', light='#ffb88a', line='#1c0a18', soft=0.4)
    p.mat('leaf', '#4fae62', shade='#1c5a5a', light='#bdf08a', line='#0a2422', soft=0.5)
    p.mat('enamel', '#3c8f8a', shade='#1a4060', light='#a0ecd0', line='#0c1626', soft=0.45, gloss=0.6)
    p.mat('steel', '#c8cce0', shade='#5a5c86', light='#ffffff', line='#0c1626', soft=0.3)
    p.mat('bulb', '#fff6c8', lit=True, line='#e8a04a')
    # The light: a soft cone from the shade to the desk.
    x, y = P.grid(1280)
    ox, oy = 48, 34.5
    way = np.degrees(np.arctan2(-(x - ox), -(y - oy)))
    far = np.hypot(x - ox, y - oy)
    cone = P.smooth(44, 30, np.abs(way - 33)) * P.smooth(106, 24, far) * P.smooth(3, 12, far) * (y > -60)
    cone = P.blur(cone, 1.4) * P.smooth(-60.5, -59, y)
    p.move(P.ink(cone, '#ffd98a', 0.34), 'glow', tag='light', dur='3.1s', low='0.72', coarse=True)
    lamp = P.over(p.group('lamp', outer=1.15, inner=0.5), p.group('bulb', outer=0.6, inner=0))
    top = p.group('top', outer=1.2, inner=0.5)
    pile = p.group('books', outer=1.1, inner=0.45)
    phones = p.group('phones', outer=1.1, inner=0.5)
    p.move(p.group('plant', outer=1.1, inner=0.45), 'sway', tag='plant', pivot=(14, -58), dur='4.4s', turn='1.6deg')
    p.lay(top, shadow=0.45)
    for g in (pile, phones, lamp):
        p.lay(g, shadow=0.45)
    for i, (a, b, d) in enumerate(((4, -18, 6.2), (20, 0, 7.4))):
        dust = P.stroke([(0, 0), (0.01, 0)], 1.5)
        p.move(p.moved(P.ink(dust, '#fff2c0', 0.9), a, b), 'rise', tag='dust', dur=f'{d}s', delay=f'{-2.2 * i}s')
