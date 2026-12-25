"""A mixtape in front, with some of its tape pulled out."""
import math

import numpy as np

AT, LEAN, SIZE = np.array([-9.0, -55.6, 9.0]), -6, 0.84
REELS = [(-13.5, 1.5), (13.5, 1.5)]


def build(k):
    from kit import rounded, spline, turned

    put = lambda q: turned(np.c_[np.asarray(q, float) * SIZE, np.zeros(len(q))], 0, 0, LEAN)[:, :2] + AT[:2]
    rect = lambda x, y, w, h, r=2.0: rounded([(x - w, y + h), (x + w, y + h), (x + w, y - h), (x - w, y - h)], r, 80)
    circle = lambda x, y, r, n=48: [(x + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, math.tau, n, endpoint=False)]
    k.group = 'tape'
    s = np.linspace(0, 1, 260)
    line = spline([(12, -66, 3), (30, -71, 4), (48, -63, 6), (58, -47, 7), (52, -33, 9), (43, -39, 11), (50, -52, 10), (64, -50, 7), (69, -30, 5), (61, -10, 4), (66, 8, 3), (59, 22, 3)], 260)
    lean = 1.1 * np.sin(s * math.tau * 2.6)
    k.strap(line, 2.5, 'tape', face=np.c_[np.sin(lean), 0.35 * np.cos(lean), np.cos(lean)], cup=0.05, across=7)
    k.group = 'box'
    k.plate([put(rect(0, 0, 34, 21.5, 3.2))], 8, 'shell', bevel=1.3, z=9)
    k.plate([put([(-21, -21.6), (21, -21.6), (18, -11.5), (-18, -11.5)])], 2.4, 'shell', bevel=0.7, z=13.4)
    k.plate([put(rect(0, 4.5, 29.5, 13.2, 2.4))], 1.0, 'label', bevel=0.3, z=13.2)
    k.plate([put(rect(0, 4.5 - 7.6, 29.4, 2.0, 0.4))], 0.5, 'stripe', bevel=0.1, z=13.7)
    k.plate([put(rect(0, 4.5 - 11.0, 28.4, 1.4, 0.4))], 0.5, 'stripe2', bevel=0.1, z=13.7)
    k.plate([put(rect(0, 1.5, 21.5, 6.8, 6.4)), *[put(circle(x, y, 4.9)) for x, y in REELS]], 1.4, 'frame', bevel=0.4, z=14.0)
    k.plate([put(rect(0, 1.5, 6.2, 4.4, 0.8))], 0.6, 'glass', bevel=0.2, z=14.9)
    for x, y in ((-30.5, 18), (30.5, 18), (-30.5, -18), (30.5, -18)):
        q = put([(x, y)])[0]
        k.ball('screw', 1); k.last((*q, 13), (0, 0, 0), (1.5, 1.5, 0.7))
    # The writing on the label is a scribble on purpose.
    t = np.linspace(0, 1, 90)
    w = put(np.c_[-21 + 36 * t, 13 + 2.2 * np.sin(t * 38) * np.interp(t, [0, 0.3, 0.42, 0.5, 1], [1, 0.8, 0.05, 0.9, 0.5])])
    k.tube(np.c_[w, np.full(90, 13.8)], 0.55, 'ink', sides=8)
    k.group = 'pits'
    for x, y in REELS:
        k.plate([put(circle(x, y, 5.6))], 0.6, 'dark', bevel=0.1, z=12)
    k.group = 'reel'
    k.plate([circle(0, 0, 4.7), circle(0, 0, 3.2)], 1.2, 'hub', bevel=0.3, z=13)
    for i in range(6):
        a = math.tau * i / 6
        c, q = math.cos(a), math.sin(a)
        k.plate([[(x * c - y * q, x * q + y * c) for x, y in ((3.6, -0.6), (1.6, -0.5), (1.6, 0.5), (3.6, 0.6))]], 1.2, 'hub', bevel=0.25, z=13)


def paint(p):
    import paint as P

    p.mat('shell', '#4a4a78', shade='#24224a', light='#9a9ad6', line='#120e2a', soft=0.4, gloss=0.3, tight=0.2)
    p.mat('label', '#fff0d2', shade='#d0b0a8', light='#ffffff', line='#2a1a3e', soft=0.4)
    p.mat('stripe', '#ff6f6a', lit=True, quiet=True)
    p.mat('stripe2', '#ffc24a', lit=True, quiet=True)
    p.mat('frame', '#3a3560', shade='#1d1a3a', light='#8a84c4', line='#120e2a', soft=0.4)
    p.mat('glass', '#7a4a3e', shade='#3e2430', light='#d08a6a', line='#120e2a', gloss=0.5, tight=0.1)
    p.mat('screw', '#b8bcd8', shade='#5a5c88', light='#ffffff', line='#120e2a')
    p.mat('ink', '#34406a', lit=True, quiet=True)
    p.mat('dark', '#171228', lit=True)
    p.mat('hub', '#fff6e4', shade='#b0a0c0', light='#ffffff', line='#120e2a', lamp=(0, 0, 1), soft=0.5)
    p.mat('tape', '#7a4434', shade='#34182a', light='#e0a078', line='#1c0c18', soft=0.6, gloss=0.5, tight=0.3)
    p.lay(p.group('tape', outer=0.9, inner=0.45), shadow=0.45)
    p.lay(p.group('pits', outer=0, inner=0), shadow=0)
    reel = p.group('reel', outer=0.5, inner=0)
    box = p.group('box', outer=1.35, inner=0.5)
    pits = p.front
    p.front = P.over(P.over(box, P.shadow(box[..., 3], strong=0.5) * P.face_mask(1280)[..., None]), pits)
    from line import turned

    for i, (x, y) in enumerate(REELS):
        q = turned((x * SIZE, y * SIZE), LEAN) + AT[:2]
        p.move(p.moved(reel, q[0], q[1], SIZE, i * 20), 'spin', tag='reel', pivot=tuple(q), dur=f'{3.6 + i * 1.8}s', turn='-360deg')
    note = P.canvas()
    for shape in ([P.stroke([(-2.4, -3), (-2.39, -3)], 4.6), P.stroke([(-0.5, -3), (-0.5, 6)], 1.2), P.stroke([(-0.5, 6), (2.2, 4.4), (3.0, 1.6)], [1.9, 1.7, 0.6])],):
        note = P.ringed(P.ink(np.max(shape, 0), '#ffc24a'), 0.9, '#2a1a3e')
    for i, (x, y, d) in enumerate(((-48, -16, 4.4), (56, 34, 5.2))):
        p.move(p.moved(note, x, y, 1.15 - 0.2 * i, 10 - 24 * i), 'rise', tag='note', dur=f'{d}s', delay=f'{-1.6 * i - 1}s')
