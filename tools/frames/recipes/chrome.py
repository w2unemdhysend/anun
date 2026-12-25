"""Liquid metal that runs over the upper edge and drips."""
import numpy as np


def build(k):
    k.group = 'metal'
    first = len(k.objects)
    # A thick bead along the edge, uneven on purpose.
    x = np.linspace(-1, 1, 120)
    y = 51.5 + 2.6 * np.sin(x * 5.2 + 0.6) + 1.2 * np.sin(x * 11)
    r = (7.6 + 2.0 * np.sin(x * 4.1 + 2.2) + 1.2 * np.sin(x * 9.3)) * np.clip((1 - np.abs(x)) * 9, 0, 1) ** 0.35
    k.tube(np.c_[x * 60 - 1, y, np.full(120, 3.0)], r, 'chrome', sides=20, flat=0.8)
    # Runs: where, how far down, how thick; each ends in a heavy drop.
    for x0, y0, end, fat, bulb in ((-47, 50, 6, 5.2, 7.2), (-33, 50, 34, 3.8, 5.0), (-9, 50, 39, 3.6, 4.8), (22, 50, 37, 4.4, 5.6), (36, 50, 33, 3.4, 4.6), (53, 48, -12, 5.0, 6.8)):
        s = np.linspace(0, 1, 40)
        rad = np.interp(s, [0, 0.18, 0.62, 0.88, 1], [fat * 1.9, fat, fat * 0.72, bulb, bulb * 0.72])
        k.tube(np.c_[x0 + 0.9 * np.sin(s * 3), y0 + (end - y0) * s, np.full(40, 2.0)], rad, 'chrome', sides=18, flat=0.85)
        k.ball('chrome', bulb * 0.97, (x0 + 0.9 * np.sin(2.7), end + 1.0, 2.2))
    for x0, y0, a in ((-20, 58, 6), (12, 59, 5.4), (44, 56, 6.6)):
        k.ball('chrome', a, (x0, y0, 4))
    k.blend(len(k.objects) - first, 'chrome', voxel=0.55, smooth=14)
    k.group = 'drop'
    s = np.linspace(0, 1, 24)
    k.tube(np.c_[np.zeros(24), 6 - 11 * s, np.full(24, 5.0)], 4.0 * np.sin(np.pi * s ** 1.9) ** 0.75 + 0.05, 'chrome', sides=20)


def paint(p):
    p.mat('chrome', metal=p.chrome, line='#0b0c16', crease='#1b1e33')
    p.lay(p.group('metal', outer=1.3, inner=0), shadow=0.5, soft=1.8)
    drop = p.group('drop', outer=1.1, inner=0)
    p.move(p.moved(drop, -47, -10), 'slide', tag='drop', dur='3.8s')
    p.move(p.moved(drop, 53, -26, 0.85), 'slide', tag='drop2', dur='5.1s', delay='-2s')
    p.glint((-42, 57), 10, dur='4.4s')
    p.glint((24, 39), 7, dur='4.4s', delay='-2.1s')
