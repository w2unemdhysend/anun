"""A thundercloud rests on the upper edge and strikes down both sides."""
import math

import numpy as np


def build(k):
    rng = np.random.default_rng(12)
    k.group = 'cloud'
    n0 = len(k.objects)
    # Billows: a few large ones that stand clear of each other, smaller ones on their shoulders, flat below.
    for x, y, r in ((-54, 54, 12), (-37, 61, 14.5), (-14, 58, 13), (8, 62, 14.5), (32, 58, 13), (52, 57, 13), (-66, 48, 7.5), (67, 48, 7.5), (-25, 50, 8), (20, 50, 8), (-45, 48, 7), (43, 48, 7)):
        k.ball('cloud', r, (x, y, 6 + rng.uniform(-3, 4)), sides=36)
    for x, y, r in ((-47, 66, 7.5), (-25, 67.5, 7), (-2, 69, 6.5), (20, 69, 7), (42, 67, 7.5), (-62, 58, 6), (62, 61, 7)):
        k.ball('cloud', r, (x, y, 11), sides=28)
    k.blend(len(k.objects) - n0, 'cloud', voxel=0.7, smooth=2)


# Bolts as corners, thickness at the top; twigs leave from a corner.
BOLTS = [
    ([(-53, 44), (-66, 22), (-55, 19), (-69, -8), (-57, -12), (-70, -46)], 6.6, [[(-55, 19), (-49, 8), (-53, 4), (-49, -8)], [(-57, -12), (-52, -24), (-55, -28), (-50, -42)]]),
    ([(56, 46), (67, 30), (56, 25), (70, 0), (58, -6), (69, -32), (60, -37), (66, -64)], 6.0, [[(56, 25), (51, 14), (54, 9)], [(58, -6), (51, -20), (55, -25), (49, -44)], [(60, -37), (52, -50), (54, -58)]]),
]


def paint(p):
    import paint as P

    def bolt(line, w):
        q = np.array(line, float)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        # Sharp corners: every stretch is a blade of its own, wide at its head.
        out = np.zeros((1280, 1280))
        for i in range(len(q) - 1):
            a, b = q[i], q[i + 1]
            wa, wb = w * (1 - 0.72 * d[i] / d[-1]), w * (1 - 0.72 * d[i + 1] / d[-1])
            t = (b - a) / np.linalg.norm(b - a)
            nrm = np.array([-t[1], t[0]])
            tip = b if i == len(q) - 2 else b + t * wb * 0.35
            head = a - t * wa * 0.35
            out = np.maximum(out, P.shape([[head + nrm * wa * 0.55, head - nrm * wa * 0.55, tip - nrm * (0.05 if i == len(q) - 2 else wb * 0.42), tip + nrm * (0.05 if i == len(q) - 2 else wb * 0.42)]]))
        return out

    main = np.zeros((1280, 1280))
    twigs = np.zeros((1280, 1280))
    for line, w, small in BOLTS:
        main = np.maximum(main, bolt(line, w))
        for t in small:
            twigs = np.maximum(twigs, bolt(t, w * 0.52))
    cover = np.maximum(main, twigs)
    inner = 1 - P.grown(1 - cover, 0.9)
    art = P.ringed(P.over(P.ink(np.clip(inner, 0, 1), '#fffbe0'), P.ink(cover, '#ffd23a')), 1.0, '#2a1450')
    s = P.shadow(cover, strong=0.4) * P.face_mask(1280)[..., None]
    p.quality = 78
    p.lay(P.over(P.over(art, P.halo(P.ink(cover, '#8a6aff'), 2.4, 0.9)), s), shadow=0)
    # A strike: white heat with a wide violet light, and the cloud lit from below.
    hot = P.over(P.ink(cover, '#ffffff'), P.over(P.halo(P.ink(cover, '#e8d8ff'), 1.6, 1.6), P.halo(P.ink(cover, '#7a5aff'), 5.5, 1.5)))
    x, y = P.grid(1280)
    half = P.smooth(-6, 6, x)[..., None]
    p.move(hot * (1 - half), 'strike', tag='flash', dur='5.2s', delay='-1s', coarse=True, quality=66)
    p.move(hot * half, 'strike', tag='flash', dur='6.4s', delay='-4s', coarse=True, quality=66)
    p.mat('cloud', '#6a5ab4', shade='#2c2064', light='#c8bcff', line='#140c2e', soft=0.35, depth=1.0, bounce='#ffb85a', cool='#241466', warm='#f0e8ff', crease='#2c2064')
    cloud = p.group('cloud', outer=1.3, inner=0.35, step=0.8)
    c = P.over(cloud, P.shadow(cloud[..., 3], strong=0.5, soft=2.2, y=-3.0) * P.face_mask(1280)[..., None])
    p.move(c, 'bob', tag='cloud', pivot=(0, 58), dur='4.2s', far='0.5cqh', turn='0.6deg')
    under = cloud[..., 3] * P.smooth(66, 44, y)
    lit = lambda a, b: P.ink(P.blur(under * np.exp(-((x - a) / b) ** 2), 1.2) * cloud[..., 3], '#e0c8ff', 0.75)
    p.move(lit(-54, 20), 'strike', tag='lit', dur='5.2s', delay='-1s', coarse=True, quality=60)
    p.move(lit(56, 20), 'strike', tag='lit', dur='6.4s', delay='-4s', coarse=True, quality=60)
