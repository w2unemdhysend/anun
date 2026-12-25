"""A ring of light over the picture and two white wings that hold it from below."""
import math

import numpy as np


def feather(k, root, tip, wide, z, mat, bow=0.0, seed=0):
    """From where it is fixed to where it ends; `bow` bends it sideways, in shares of its length."""
    rng = np.random.default_rng(seed)
    t = np.linspace(0, 1, 40)
    root, tip = np.array(root, float), np.array(tip, float)
    d = tip - root
    side = np.array([-d[1], d[0]])
    xy = root + d * t[:, None] + side * (bow * 4 * t * (1 - t) - bow * 0.8 * t ** 4)[:, None]
    p = np.c_[xy, z + 2.4 * np.sin(t * 2.6) - 1.4 * t ** 2]
    w = wide * np.interp(t, [0, 0.12, 0.45, 0.8, 0.93, 1], [0.4, 0.72, 0.95, 1.0, 0.7, 0.04])
    k.strap(p, w, mat, face=(-0.16 + rng.uniform(-0.05, 0.05), 0.14, 1), cup=0.22, across=13)


# The arm runs up along the picture's edge; feathers open from it outwards, the longest from its upper end.
ARM = [(55, 8), (55.5, -12), (53, -32), (46, -49), (34, -60), (20, -66)]
TIPS = [(58, 56), (65, 49), (70.5, 39), (73, 27), (74.5, 14), (75, 0), (75, -14), (74, -28), (71.5, -42), (67, -54), (59, -64), (48, -71), (36, -74)]


def build(k):
    from kit import spline, turned

    n0 = len(k.objects)
    k.group = 'right'
    arm = spline([(*q, 0) for q in ARM], 120)[:, :2]
    tips = spline([(*q, 0) for q in TIPS], 120)[:, :2]
    for row, (count, reach, wide, z, mat, first) in enumerate(((13, 1.0, 5.0, 0, 'long', 0.0), (11, 0.66, 4.7, 6, 'mid', 0.02), (10, 0.37, 4.2, 12, 'down', 0.0))):
        for i in range(count):
            q = first + (0.98 - first) * i / (count - 1)
            root, tip = arm[int(119 * q ** 0.92)], tips[int(119 * q)]
            feather(k, root, root + (tip - root) * reach, wide * (1.08 - 0.3 * q), z + i * 0.45, mat, 0.07 - 0.12 * q, row * 20 + i)
    # The arm itself is covered with small round feathers, each over the one before it.
    for i in range(15):
        q = i / 14
        j = int(4 + 110 * q)
        d = arm[min(j + 3, 119)] - arm[j - 3]
        d /= np.linalg.norm(d)
        out = np.array([-d[1], d[0]]) if d[1] < 0 else np.array([d[1], -d[0]])
        root = arm[j] - out * 2.2 - d * -1.5
        feather(k, root, root + out * (8.0 - 2.2 * q) - d * 7.0, 4.3 - 0.9 * q, 18 + i * 0.4, 'fluff', 0.05, 70 + i)
    k.mirrored(n0)
    for o in k.objects[len(k.objects) // 2:]:
        o['group'] = 'left'
    k.group = 'ring'
    a = np.linspace(0, math.tau, 180, endpoint=False)
    k.tube(turned(np.stack([27 * np.cos(a), 5.8 * np.sin(a), 12 * -np.sin(a)], -1), 0, 0, -6) + [2, 66, 4], 2.7, 'gold', sides=26, closed=True)
    k.group = 'fall'
    t = np.linspace(0, 1, 30)
    k.strap(np.c_[2.2 * np.sin(t * 2.4) - 1.4, (t - 0.5) * 15, 3 * np.sin(t * 3)], 2.7 * np.interp(t, [0, 0.1, 0.4, 0.85, 1], [0.1, 0.4, 0.9, 0.9, 0.05]), 'long', cup=0.3)


def paint(p):
    import paint as P

    def barbs(c, a, n, u, v, ao):
        s = np.abs(v - 0.5)
        quill = P.smooth(0.045, 0.02, s) * P.smooth(1.0, 0.85, u)
        line = 0.5 + 0.5 * np.cos((u * 26 + s * 13) * math.tau)
        # Two small splits where the barbs have come apart.
        split = P.smooth(0.03, 0.01, np.abs(u - 0.62 - s * 0.42)) * P.smooth(0.2, 0.3, s) + P.smooth(0.03, 0.01, np.abs(u - 0.78 - s * 0.36)) * P.smooth(0.24, 0.34, s) * (v > 0.5)
        c = c * (0.955 + 0.045 * line)[:, None]
        c = c + (P.rgb('#8a92d0') - c) * np.clip(split * 0.75, 0, 1)[:, None]
        return c + (P.rgb('#c4b6e8') - c) * (quill * 0.8)[:, None], a

    white = dict(light='#ffffff', line='#2f2a5c', soft=0.8, depth=0.75, warm='#fff6dc', cool='#5a5ac8', hook=barbs)
    p.mat('long', [(0, '#dcdcfa'), (0.5, '#f8f6ff'), (0.86, '#fffaf0'), (1, '#ffe6b4')], shade='#8f9adc', crease='#6a70b8', **white)
    p.mat('mid', [(0, '#ece8fc'), (1, '#fffdf8')], shade='#a0a8e4', crease='#7a80c4', **white)
    p.mat('down', '#fffdfa', shade='#b0b4ea', crease='#8a90d0', **white)
    p.mat('fluff', '#ffffff', shade='#cfcdf6', crease='#c6c8f0', **{**white, 'hook': None})
    p.mat('gold', '#ffd24a', shade='#e0862a', light='#fffbe0', line='#6a2f12', soft=0.6, gloss=0.8, tight=0.3)
    p.quality = 76
    for g, m, d in (('left', -1, '0s'), ('right', 1, '0s')):
        w = p.group(g, outer=1.15, inner=0.42, step=0.5)
        s = P.shadow(w[..., 3], strong=0.4, soft=1.8) * P.face_mask(1280)[..., None]
        p.move(P.over(w, s), 'sway', tag=g, pivot=(22 * m, -64), dur='3.8s', delay=d, turn=f'{1.7 * m}deg')
    ring = p.group('ring', outer=1.05, inner=0)
    p.move(P.halo(ring, 4.6, 1.3, '#ffd24a'), 'glow', tag='ringlight', dur='2.4s', low='0.4', coarse=True, quality=66)
    p.move(P.over(ring, P.shadow(ring[..., 3], strong=0.3, y=-5, soft=2.4) * P.face_mask(1280)[..., None]), 'bob', tag='ring', pivot=(2, 66), dur='3.2s', far='0.7cqh', turn='1.2deg')
    fall = p.group('fall', outer=0.9, inner=0)
    p.move(p.moved(fall, -62, 4, 0.9), 'drift', tag='feather', dur='9s', delay='-3s')
    p.move(p.moved(fall, 42, 0, 0.75), 'drift', tag='feather', dur='11s', delay='-8s')
    for i, (x, y, r) in enumerate(((-20, 70, 6), (64, 20, 7), (-66, 6, 6))):
        p.glint((x, y), r, ink='#fff3c0', dur='4.6s', delay=f'{-1.5 * i}s')
