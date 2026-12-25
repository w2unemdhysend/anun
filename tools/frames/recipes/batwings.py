"""Bat wings that open from behind the picture."""
import math

import numpy as np


def build(k):
    from kit import spline

    n0 = len(k.objects)
    k.group = 'right'
    # The arm: from behind the edge up to the wrist, then four fingers that fan out and down.
    root, elbow, wrist = np.array([42.0, 6, -3]), np.array([54.0, 27, -2]), np.array([60.0, 47, 0])
    tips = [np.array([73.0, 27, -1]), np.array([72.5, 0, -1]), np.array([66.0, -21, -1]), np.array([49.0, -32, -1])]
    bends = [np.array([71.0, 42, 0]), np.array([71.5, 26, 0]), np.array([65.0, 14, 0]), np.array([56.0, 6, 0])]
    lines = [spline([wrist, b, t], 40) for b, t in zip(bends, tips)]
    k.tube(spline([root, elbow, wrist], 40), np.interp(np.linspace(0, 1, 40), [0, 0.5, 1], [3.4, 2.7, 2.5]), 'bone', sides=16)
    k.ball('bone', 3.2, wrist)
    for l in lines:
        k.tube(l, np.linspace(1.75, 0.35, 40), 'bone', sides=12)
    # The claw on the wrist.
    c = spline([wrist + [0, 1, 1], wrist + [-0.5, 11, 1], wrist + [-7, 19, 1]], 24)
    k.tube(c, 2.4 * (1 - np.linspace(0, 1, 24)) ** 0.8 + 0.05, 'claw', sides=14)
    k.group = 'skin'
    inner = spline([elbow, (50, 8, -3), (44, -22, -3)], 40)
    for i, (a, b) in enumerate(zip(lines, [*lines[1:], inner])):
        # Skin between two fingers sags, and its free edge is cut like a bow.
        m, s = 17, np.linspace(0, 1, 40)
        q = np.linspace(0, 1, m)
        stop = 1 - 0.3 * np.sin(q * math.pi)
        at = s[:, None] * stop[None]
        pick = lambda line, t: np.stack([np.interp(t, np.linspace(0, 1, 40), line[:, j]) for j in range(3)], -1)
        v = pick(a, at) * (1 - q)[None, :, None] + pick(b, at) * q[None, :, None]
        v[..., 2] -= 3.2 * np.sin(q * math.pi)[None] * s[:, None] ** 0.5 + 0.4
        f = [(x * m + y, x * m + y + 1, (x + 1) * m + y + 1, (x + 1) * m + y) for x in range(39) for y in range(m - 1)]
        k.mesh(v.reshape(-1, 3), f, 'skin', np.stack(np.meshgrid(s, q, indexing='ij'), -1).reshape(-1, 2), sharp=0)
    k.group = 'left'
    k.mirrored(n0)
    for o in k.objects[len(k.objects) // 2 :]:
        o['group'] = 'left' if o['group'] == 'right' else 'skinleft'
    # A pair of small fangs below, as a clasp.
    k.group = 'fangs'
    for m in (-1, 1):
        t = np.linspace(0, 1, 24)
        k.tube(np.c_[m * (6.2 - 1.6 * t ** 2), -50.5 - 14 * t, 8 - 3 * t], 3.2 * (1 - t) ** 0.65 + 0.05, 'fang', sides=18)
    k.tube(spline([(-13, -48.5, 6), (-6, -51, 9), (0, -50, 9.5), (6, -51, 9), (13, -48.5, 6)], 40), np.interp(np.linspace(0, 1, 40), [0, 0.5, 1], [0.8, 3.0, 0.8]), 'gum', sides=16)


def paint(p):
    import paint as P

    def skin(c, a, n, u, v, ao):
        # Light comes through it: warmest where it is thinnest.
        t = np.sin(v * math.pi) * P.smooth(0.1, 0.8, u)
        c = c + (P.rgb('#ff4a6a') - c) * (0.42 * t)[:, None]
        vein = 1 - P.smooth(0.05, 0.13, np.abs(((v * 3 + np.sin(u * 7) * 0.12) % 1) - 0.5))
        c = c * (1 - 0.18 * vein * P.smooth(0.2, 0.5, u))[:, None]
        return c, 0.94 - 0.2 * t

    p.mat('skin', '#8a1f4a', shade='#3c0f38', light='#d2486a', line='#14060f', soft=0.8, depth=0.4, hook=skin)
    p.mat('bone', '#3a2a40', shade='#170d1e', light='#927a9e', line='#0a0509', soft=0.45, gloss=0.35, bounce='#c02a50')
    p.mat('claw', '#f0e2cc', shade='#8a6a80', light='#fffaf0', line='#0a0509', soft=0.45, gloss=0.4)
    p.mat('fang', '#fff4e0', shade='#a888a0', light='#ffffff', line='#1a0a14', soft=0.45, gloss=0.6)
    p.mat('gum', '#d8344e', shade='#7a1038', light='#ff8a80', line='#1a0a14', soft=0.5, gloss=0.5)
    for side, m in (('right', 1), ('left', -1)):
        skins = p.group('skin' if m > 0 else 'skinleft', outer=1.15, inner=0.4)
        wing = P.over(p.group(side, outer=1.2, inner=0.5), skins)
        p.move(wing, 'flap', at='back', tag=side, pivot=(m * 44, 4), dur='4.4s', turn=f'{-7 * m}deg')
    p.lay(p.group('fangs', outer=1.15, inner=0.5), shadow=0.5)
    p.glint((-6, -53), 6, dur='4.4s', delay='-1.2s')
