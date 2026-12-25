"""Two pieces of a broken circuit board."""
import math

import numpy as np

# Corners of each piece; the short steps are where it broke.
LOW = [(-66, -66), (22, -66), (26, -60), (20, -56), (27, -51), (18, -47), (-30, -47), (-34, -44), (-47, -31), (-47, 0), (-51, 5), (-46, 10), (-54, 14), (-58, 9), (-62, 16), (-66, 12)]
HIGH = [(66, 66), (66, 8), (60, 4), (57, 11), (51, 6), (47, 13), (47, 40), (40, 47), (10, 47), (3, 52), (9, 57), (1, 61), (6, 66)]


def trace(k, line, w=1.25, z=6.4):
    p = np.asarray(line, float)
    for a, b in zip(p, p[1:]):
        t = (b - a) / np.linalg.norm(b - a)
        n = np.array([-t[1], t[0]]) * w / 2
        a, b = a - t * w * 0.2, b + t * w * 0.2
        k.plate([[a + n, b + n, b - n, a - n]], 0.7, 'gold', bevel=0.2, z=z)


def pad(k, x, y, r=2.2):
    c = lambda q: [(x + q * math.cos(a), y + q * math.sin(a)) for a in np.linspace(0, math.tau, 24, endpoint=False)]
    k.plate([c(r), c(r * 0.45)], 0.9, 'gold', bevel=0.25, z=6.5)


def chip(k, x, y, w, h, legs, turn=False):
    k.plate([[(x - w, y - h), (x + w, y - h), (x + w, y + h), (x - w, y + h)]], 5, 'chip', bevel=0.9, z=9)
    for i in range(legs):
        q = (i + 0.5) / legs * 2 - 1
        for m in (-1, 1):
            for cx, cy, a, b in ((x + q * w * 0.94, y + m * (h + 1.7), 0.95, 2.1), (x + m * (w + 1.7), y + q * h * 0.94, 2.1, 0.95)):
                k.plate([[(cx - a, cy - b), (cx + a, cy - b), (cx + a, cy + b), (cx - a, cy + b)]], 1.2, 'leg', bevel=0.3, z=7.0)
    k.ball('dot', 1, (x - w * 0.6, y + h * 0.6, 11.5), sides=16)
    k.last((x - w * 0.6, y + h * 0.6, 11.4), (0, 0, 0), (1.5, 1.5, 0.5))


def build(k):
    k.group = 'low'
    k.plate([LOW], 5, 'board', bevel=0.7, z=3.5)
    chip(k, -51, -51, 10, 10, 4)
    trace(k, [(-35, -56), (-8, -56), (-3, -61), (12, -61)])
    trace(k, [(-35, -51), (-6, -51), (-2, -55), (14, -55)])
    trace(k, [(-51, -35), (-51, -12), (-56, -7), (-56, 4)])
    trace(k, [(-57, -35), (-57, -16), (-61, -12), (-61, 0)])
    for q in ((12, -61), (14, -55), (-56, 5), (-61, 1)):
        pad(k, *q)
    k.group = 'high'
    k.plate([HIGH], 5, 'board', bevel=0.7, z=3.5)
    chip(k, 55, 55, 7, 7, 3)
    trace(k, [(43, 60), (30, 60), (26, 56), (14, 56)])
    trace(k, [(43, 53), (32, 53), (30, 51), (22, 51)])
    trace(k, [(60, 43), (60, 30), (56, 26), (56, 16)])
    trace(k, [(52, 43), (52, 34)])
    for q in ((14, 56), (56, 16), (52, 33)):
        pad(k, *q)
    # Two capacitors, seen a little from the side.
    k.group = 'cans'
    for x, y, r, m in ((-22, -56.5, 5.4, 'can'), (28, 62, 0, 'can')):
        if r:
            k.ball(m, 1); k.last((x, y, 9), (0, 0, 0), (r, r, 5))
            k.ball('lid', 1); k.last((x - 0.4, y + 0.5, 12), (0, 0, 0), (r * 0.72, r * 0.72, 2.6))
    k.group = 'lamps'
    for x, y in ((0, -52), (-52, 2), (59, 36)):
        k.ball('lamp', 1); k.last((x, y, 8), (0, 0, 0), (2.4, 2.4, 2.4))


def paint(p):
    import paint as P

    p.mat('board', '#157a5a', shade='#0b3f44', light='#3fc08a', line='#05201f', soft=0.4, depth=0.6)
    p.mat('gold', '#ffcf5a', shade='#c07a2a', light='#fff4b8', line='#0b4a3c', crease='#0b4a3c', soft=0.4, depth=0.2)
    p.mat('chip', '#2c2a3a', shade='#14121e', light='#77749a', line='#08070e', soft=0.4, gloss=0.25)
    p.mat('leg', '#d8deea', shade='#6a7290', light='#ffffff', line='#08070e', soft=0.4)
    p.mat('dot', '#6d6a88', line='#08070e', quiet=True)
    p.mat('can', '#e08a34', shade='#8a3a30', light='#ffc070', line='#1f0c10', soft=0.4, gloss=0.4)
    p.mat('lid', '#e8ecf6', shade='#8088a8', light='#ffffff', line='#1f0c10', soft=0.4)
    p.mat('lamp', '#7dffb0', lit=True, line='#0a4a34')
    for g in ('low', 'high'):
        p.lay(p.group(g, outer=1.25, inner=0.4, step=0.8), shadow=0.5)
    p.lay(p.group('cans', outer=1.0, inner=0.5), shadow=0.5)
    lamps = p.group('lamps', outer=0.7, inner=0)
    p.lay(lamps * np.array([0.35, 0.5, 0.45, 1]), shadow=0.3)
    p.move(P.over(lamps, P.halo(lamps, 2.4, 1.0, '#4dffa0')), 'glow', dur='1.1s', low='0')
