"""Two big soft ears on the upper edge and a bell below."""
import math

import numpy as np


def ear(k, x, y, lean, size, group):
    from kit import turned

    k.group = group
    n = len(k.objects)
    s = np.linspace(0, 1, 24)
    # The outer shell: wide foot, one straight side, one round side.
    left = np.c_[-13 + 11.5 * s ** 1.15, 27 * s]
    right = np.c_[13.5 - 15 * s ** 1.6, 27 * s]
    o = np.vstack([left, right[::-1]])
    at = np.array([x, y, 0.0])
    place = lambda p, z: np.c_[turned(np.c_[np.asarray(p) * size, np.zeros(len(p))], 0, 0, lean)[:, :2] + at[:2], np.full(len(p), z)]
    k.plate([place(o, 0)[:, :2]], 8 * size, 'fur', bevel=3.6 * size, z=3)
    for m in range(5):
        k.ball('fur', 1)
        k.last(place([(-10 + 5 * m, 0.5)], 3)[0], (0, 0, lean), np.array([5.2, 4.6, 4.2]) * size)
    k.blend(len(k.objects) - n, 'fur', voxel=0.6, smooth=7)
    inner = np.c_[o[:, 0] * 0.62 + 0.4, o[:, 1] * 0.7 + 2.2]
    k.plate([place(inner, 0)[:, :2]], 2.2, 'skin', bevel=0.9, z=6.6 * size)
    # Tufts that lie over the inside.
    for i, (dx, a, long) in enumerate(((-8.4, 0, 15), (-5.0, 0, 10), (-1.8, 0, 6.5))):
        t = np.linspace(0, 1, 20)
        q = np.c_[dx + 1.5 * np.sin(t * 2.6) + 4.2 * t ** 2.4, 1.0 + long * t]
        k.tube(place(q, 8.2 * size), 3.0 * size * np.sin(math.pi * np.clip(t * 0.86 + 0.14, 0, 1)) ** 0.8 + 0.05, 'tuft', sides=12, flat=0.6)


def build(k):
    ear(k, -30, 41, 14, 1.22, 'left')
    ear(k, 29, 41.5, -17, 1.2, 'right')
    # A collar that hangs from the lower corners, with a bell.
    k.group = 'collar'
    s = np.linspace(-1, 1, 90)
    line = np.c_[s * 47, -52.5 - 5.5 * (1 - s ** 2), 2 + 6 * (1 - s ** 2) ** 0.5]
    k.strap(line, 3.6, 'band', face=(0, 0.1, 1), cup=-0.2, across=9)
    for x in (-34, -23, 23, 34):
        k.ball('stud', 1)
        k.last((x, -52.5 - 5.5 * (1 - (x / 47) ** 2), 6.4 + 3 * (1 - (x / 47) ** 2)), (0, 0, 0), (1.7, 1.7, 1.2))
    k.group = 'bell'
    k.ball('gold', 8.6, (0, -62.5, 14))
    k.tube(np.c_[np.cos(np.linspace(0, math.tau, 60, endpoint=False)) * 8.8, np.full(60, -61.6), 14 + np.sin(np.linspace(0, math.tau, 60, endpoint=False)) * 8.8], 0.95, 'gold', sides=10, closed=True)
    k.ball('dark', 1, (0, -66, 21.6)); k.last((0, -65.6, 21.4), (0, 0, 0), (2.0, 2.0, 1.4))
    k.plate([[(-0.75, -71), (0.75, -71), (0.75, -66), (-0.75, -66)]], 1.4, 'dark', bevel=0.3, z=21.0)


def paint(p):
    p.mat('fur', '#3a3346', shade='#1b1428', light='#7d6f96', line='#120a1c', soft=0.6, depth=0.5, bounce='#ff7fae')
    p.mat('skin', '#ff9db8', shade='#d0567f', light='#ffd3dc', line='#120a1c', soft=0.6)
    p.mat('tuft', '#6d608a', shade='#443a5c', light='#a799c4', line='#120a1c', crease='#2a2040', soft=0.6)
    p.mat('band', '#e8344a', shade='#8f1038', light='#ff8a80', line='#2a0614', soft=0.5)
    p.mat('stud', '#ffd76a', line='#5a2410', soft=0.4, gloss=0.6)
    p.mat('gold', '#ffc23a', shade='#c8641e', light='#fff0a8', line='#3a1408', soft=0.4, gloss=0.8, tight=0.5)
    p.mat('dark', '#4a1a10', lit=True, quiet=True)
    p.lay(p.group('left', outer=1.4, inner=0.6), shadow=0.5)
    p.lay(p.group('collar', outer=1.1, inner=0.4), shadow=0.45)
    p.move(p.group('right', outer=1.4, inner=0.6), 'twitch', pivot=(27, 42), dur='4.8s', turn='-7deg')
    p.move(p.group('bell', outer=1.2, inner=0.5), 'swing', pivot=(0, -55), dur='1.9s', turn='7deg')
