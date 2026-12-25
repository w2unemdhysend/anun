"""A frog resting on the upper edge."""
import math

import numpy as np


def build(k):
    from kit import turned

    at, tilt = np.array([-8.0, 45.5, 9.0]), -5
    put = lambda p: at + turned(np.asarray(p, float), 0, 0, tilt)
    k.group = 'head'
    n = len(k.objects)
    k.ball('skin', 1)
    k.last(put((0, 3.6, 0)), (0, 0, tilt), (30, 13.2, 15))
    k.ball('skin', 1)
    k.last(put((0, -1.5, 3)), (0, 0, tilt), (28, 9.5, 14))
    for x in (-16.5, 16.5):
        k.ball('skin', 1)
        k.last(put((x, 17.5, 2)), (0, 0, tilt), (9, 9, 9))
    k.blend(4, 'skin', voxel=0.8, smooth=10)
    for x, m in ((-16.5, -1), (16.5, 1)):
        k.ball('eye', 1)
        k.last(put((x, 18.4, 5.2)), (0, 0, tilt), (6.9, 6.9, 7))
        k.ball('pupil', 1)
        k.last(put((x + 0.8, 18.4, 11)), (0, 0, tilt), (3.4, 4.7, 2.2))
        k.ball('shine', 1.35, put((x - 0.6, 20.6, 13.2)))
        k.ball('cheek', 1)
        k.last(put((22 * m, 1.4, 14.2)), (0, 30 * m, tilt), (4.3, 2.7, 1.2))
    t = np.linspace(-1, 1, 40)
    k.tube(put(np.c_[t * 14.5, 1.6 - 3.4 * np.cos(t * math.pi * 0.5) + 1.6 * np.cos(t * math.pi * 1.5) * 0.35, 17.6 - 3.4 * t ** 2]), 0.72, 'mouth', sides=10)
    for m in (-1, 1):
        k.ball('mouth', 0.62, put((2.3 * m, 7.6, 15.2)))
    # Hands over the edge, three fingers each.
    k.group = 'hands'
    for x, m, s in ((-37, -1, 1.0), (24, 1, 1.0)):
        n = len(k.objects)
        k.ball('skin', 1)
        k.last((x, 49, 10), (0, 0, 0), (6.4, 5, 4.4))
        for i, a in enumerate((-32, 0, 32)):
            d = turned([0, -1, 0], 0, 0, a)
            k.tube([np.array([x, 48.5, 11]) + d * 2, np.array([x, 48.5, 12]) + d * 6.5, np.array([x, 48.5, 11]) + d * 9.6], [2.2, 1.75, 1.6], 'skin', sides=14)
            k.ball('skin', 2.75, np.array([x, 48.5, 11]) + d * 10)
        k.blend(len(k.objects) - n, 'skin', voxel=0.55, smooth=6)
    # A water lily behind one eye.
    k.group = 'lily'
    c = put((-31, 8.5, 8))
    for row, (count, long, open_) in enumerate(((6, 9.4, 66), (5, 6.8, 34))):
        for i in range(count):
            a = 360 * i / count + row * 25
            s = np.linspace(0, 1, 16)
            r = math.radians(open_)
            p = np.c_[np.zeros(16), s * long * math.sin(r), s * long * math.cos(r) + 1.4 * s ** 2]
            q = turned(p, 0, 0, a)
            k.strap(turned(q, -34, -24, 0) + c, long * 0.33 * np.sin(np.pi * s ** 0.8 * 0.985 + 0.02) ** 0.7, 'petal', face=turned(turned([0, -math.cos(r), math.sin(r)], 0, 0, a), -34, -24, 0), cup=0.35)
    k.ball('heart', 1.9, turned([0, 0, 3.4], -34, -24, 0) + c)
    k.group = 'lids'
    for x in (-16.5, 16.5):
        k.ball('lid', 1)
        k.last(put((x, 18.4, 5.4)), (0, 0, tilt), (7.4, 7.4, 7.4))
        s = np.linspace(-1, 1, 18)
        k.tube(put(np.c_[x + s * 5.8, 17.8 - 2.6 * np.cos(s * math.pi / 2), 12.4 - 4.4 * s ** 2]), 0.6, 'mouth', sides=8)


def paint(p):
    p.mat('skin', '#5fc24a', shade='#1f7a4e', light='#b8ef7a', line='#0f3a2a', soft=0.45, gloss=0.55, tight=0.55, depth=0.5)
    p.mat('lid', '#58b846', shade='#1f7a4e', light='#a8e570', line='#0f3a2a', soft=0.45)
    p.mat('eye', '#fff8e6', shade='#d9b98a', light='#ffffff', line='#0f3a2a', soft=0.4)
    p.mat('pupil', '#1c1420', shade='#120c16', light='#3a2c40', line='#0f3a2a', quiet=True)
    p.mat('shine', '#ffffff', lit=True, quiet=True)
    p.mat('cheek', '#ff9a8a', lit=True, quiet=True)
    p.mat('mouth', '#17452f', lit=True, quiet=True, line='#0f3a2a')
    p.mat('petal', [(0, '#ff8fc0'), (0.6, '#ffd3e6'), (1, '#fff4f8')], line='#6a1f4a', crease='#c0568c', soft=0.5, depth=0.3, cool='#8a3aa0')
    p.mat('heart', '#ffc93a', line='#6a1f4a')
    p.lay(p.group('head', outer=1.4, inner=0.8), shadow=0.45, soft=2)
    p.lay(p.group('hands', outer=1.3, inner=0.7), shadow=0.45)
    p.lay(p.group('lily', outer=1.1, inner=0.4), shadow=0.4)
    p.move(p.group('lids', outer=0, inner=0.5), 'blink', dur='5.6s')
