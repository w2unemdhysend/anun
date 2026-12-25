"""Two horns that grow over the picture and a tail that has other plans."""
import math

import numpy as np


def build(k):
    from kit import spline

    k.group = 'horns'
    n0 = len(k.objects)
    # They grow from behind the upper edge, bow outwards and close again over it.
    line = spline([(19, 28, -19), (30, 49, -15), (46, 57.5, -5), (57, 66, 0), (54, 77, 3)], 160)
    s = np.linspace(0, 1, 160)
    # Rings stand close at the root and fade out half way; the point stays smooth.
    rib = np.abs(np.sin(math.pi * 7 * s ** 0.85)) ** 0.7 * np.interp(s, [0, 0.1, 0.5, 0.66], [1, 1, 0.8, 0])
    r = 12.4 * (1 - s) ** 0.7 + 0.1
    k.tube(line, r * (0.93 + 0.08 * rib), 'horn', sides=40)
    k.mirrored(n0)
    k.group = 'tail'
    line = spline([(6, -36, -12), (16, -56, -10), (38, -66, -5), (58, -60, 4), (66, -43, 7), (58, -27, 7), (55, -13, 6), (62, -1, 5), (63.5, 9, 5)], 160)
    k.tube(line, np.interp(s, [0, 0.3, 1], [4.4, 3.9, 1.7]), 'tail', sides=24)
    for i in range(18, 122, 9):
        t = line[i + 1] - line[i - 1]
        t /= np.linalg.norm(t)
        side = np.array([t[1], -t[0], 0.25])
        q = np.linspace(0, 1, 10)[:, None]
        size = 5.4 * (1 - i / 180)
        k.tube(line[i] + side * (2.4 + size * q) - t * size * 0.7 * q ** 2, 1.6 * (1 - i / 220) * (1 - q[:, 0]) ** 0.8 + 0.05, 'spike', sides=10)
    # The tip: a spade, drawn as one outline.
    o = spline([(0, 15), (4.5, 8.5), (10.2, 3.6), (10.6, -1.6), (6.4, -3.6), (2.2, -1.4), (0, 0.6)], 60)[:, :2]
    o = np.vstack([o, o[1:-1][::-1] * [-1, 1]])
    k.dome(o, 3.6, 'spade', power=1.7, middle=(0, 4), z=4)
    k.last((64, 9, 1), (0, 0, -8))


def paint(p):
    import paint as P

    def ribs(c, a, n, u, v, ao):
        # Growth rings, close at the root, gone half way up; fine streaks along the horn.
        ring = np.abs(np.sin(math.pi * 7 * u ** 0.85))
        dark = P.smooth(0.3, 0.05, ring) * P.smooth(0.64, 0.5, u)
        grain = 0.94 + 0.08 * np.sin(v * math.tau * 22 + u * 9)
        c = c * grain[:, None]
        return c + (P.rgb('#24061c') - c) * (dark * 0.8)[:, None], a

    p.mat('horn', [(0, '#c02440'), (0.3, '#a81c3c'), (0.6, '#5c1234'), (0.85, '#200a20')], shade='#3a0a28', light='#ff8a7a', line='#14040c', soft=0.5, gloss=0.6, tight=0.55, bounce='#ff6a2a', hook=ribs)
    p.mat('tail', '#b01e3c', shade='#520c30', light='#ff7a70', line='#14040c', soft=0.5, gloss=0.5, tight=0.3, bounce='#ff6a2a')
    p.mat('spike', [(0, '#7a1430'), (1, '#1c0a1c')], shade='#2a0820', light='#c84a5a', line='#14040c', soft=0.4)
    p.mat('spade', '#c8243e', shade='#5c0e32', light='#ff8a7a', line='#14040c', soft=0.6, gloss=0.6, tight=0.4)
    horns = p.group('horns', outer=1.25, inner=0.5)
    # They are still warm: a red light round them breathes.
    p.move(P.halo(horns, 4.2, 1.1, '#ff3a2a') * (1 - horns[..., 3:]), 'glow', 'back', tag='warmth', dur='1.9s', low='0.2', coarse=True, quality=60)
    p.lay(horns, 'both', shadow=0.5)
    p.move(p.group('tail', outer=1.2, inner=0.45), 'sway', at='both', tag='tail', pivot=(14, -61), dur='2.7s', turn='3deg')
    dot = P.ink(P.stroke([(0, 0), (0.01, 0)], 2.0), '#ffe0a0')
    dot = P.over(dot, P.halo(P.ink(dot[..., 3], '#ff4a1a'), 1.5, 2.0))
    for i, (x, y, d) in enumerate(((-60, 60, 4.8), (46, 60, 5.7), (-36, 56, 6.5))):
        p.move(p.moved(dot, x, y, 1.05 - 0.15 * i), 'rise', tag='spark', dur=f'{d}s', delay=f'{-1.6 * i - 0.7:.1f}s')
