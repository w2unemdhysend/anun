"""A band of clear film that winds around the picture, in front and behind."""
import numpy as np


def build(k):
    from kit import TAU, spline, unit

    k.group = 'band'
    pts = [(-72, 30, 2), (-62, 8, 10), (-46, -14, 14), (-47, -38, 9), (-60, -55, 0), (-38, -66, -9), (-6, -58, -8), (24, -50, 6), (45, -36, 13), (60, -14, 6), (62, 14, -4), (56, 40, -9), (36, 60, -5), (12, 59, 6), (-10, 49, 12), (-30, 54, 6), (-33, 71, 0)]
    n = 520
    p = spline(pts, n)
    s = np.linspace(0, 1, n)
    w = 11.4 * np.sin(np.pi * s) ** 0.28
    t = unit(np.gradient(p, axis=0))
    a = unit(np.cross(t, np.array([0, 0, 1.0])))
    b = np.cross(a, t)
    # It turns over slowly and shows its edge now and then, as a real band does.
    lean = 1.25 * np.sin(s * TAU * 3.1 + 0.5)
    face = b * np.cos(lean)[:, None] + a * np.sin(lean)[:, None]
    k.strap(p, w, 'film', face=face, cup=0.12, wave=0.07, waves=9, across=17)


FILM = [(0, '#5fd8ff'), (0.2, '#8f8bff'), (0.4, '#ff7fd0'), (0.6, '#ffb98a'), (0.8, '#8ff0c8'), (1, '#5fd8ff')]


def paint(p):
    from paint import ramp, smooth

    def film(c, a, n, u, v, ao):
        # Colours of a soap film: they follow the way the band faces, not its cloth.
        hue = (u * 2.6 + n[:, 0] * 0.42 - n[:, 1] * 0.3 + v * 0.18) % 1
        c = ramp(FILM, hue)
        x = 0.5 + 0.5 * n @ np.array([-0.55, 0.62, 0.56])
        c = c * (0.72 + 0.28 * smooth(0.2, 0.7, x))[:, None]
        sheen = smooth(0.86, 0.97, x) * 0.6 + np.exp(-(((v - 0.3) / 0.05) ** 2)) * 0.25 * smooth(0.4, 0.8, x)
        hem = smooth(0.4, 0.47, np.abs(v - 0.5))
        c = c + (1 - c) * np.clip(sheen + hem * 0.55, 0, 1)[:, None]
        steep = 1 - np.clip(n[:, 2], 0, 1)
        return c, np.clip(0.54 + 0.32 * smooth(0.1, 0.75, steep) + 0.4 * sheen + 0.5 * hem, 0, 0.94)

    p.mat('film', '#b0a0ff', hook=film, line='#4b3fa8', crease='#5a4cc0')
    p.lay(p.group('band', outer=0.85, inner=0.6, step=3), 'both', shadow=0.32, free=True)
    p.whole('sway', pivot=(0, 0), dur='5.5s', turn='1.8deg')
    for x, y, r, d in ((-46, -8, 8, 0), (47, -32, 7, 1.6), (-9, 50, 6, 2.9)):
        p.glint((x, y), r, dur='4.4s', delay=f'{-d}s')
