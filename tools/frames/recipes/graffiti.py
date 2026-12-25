"""Spray paint over two corners, still wet, and the can."""
import math

import numpy as np


def build(k):
    from kit import turned

    k.group = 'can'
    at, tip = (51, -58, 10), (8, 0, -14)
    k.lathe([(0, 0), (7.6, 0), (8.6, 1.2), (8.6, 2), (8.2, 2.4), (8.2, 28), (8.6, 28.4), (8.6, 29.6), (7.0, 31.6), (4.6, 33.4), (4.6, 34.4)], 'tin', 48, sharp=35)
    k.last(at, tip)
    k.lathe([(8.28, 7), (8.34, 7), (8.34, 24), (8.28, 24)], 'label', 48, sharp=0)
    k.last(at, tip)
    k.lathe([(4.2, 34.2), (4.2, 38), (3.8, 39.2), (2.6, 39.6), (0, 39.6)], 'cap', 32, sharp=40)
    k.last(at, tip)
    k.ball('hole', 1); k.last(np.array(at) + turned([0, 37.4, 4.1], *tip), tip, (0.9, 0.9, 0.5))


def paint(p):
    import paint as P
    from line import spline

    n = 1280
    x, y = P.grid(n)

    def spray(line, wide, seed):
        """A sprayed stroke: full in the middle, a grainy edge, a few flecks."""
        g = np.random.default_rng(seed)
        solid = P.stroke(spline(line, 160), wide)
        near = P.blur(solid, 1.1)
        grain = P.blur(g.random((n, n)), 0.12)
        grain = (grain - grain.min()) / (grain.max() - grain.min())
        a = np.maximum(solid * 0.985, P.smooth(0.42, 0.62, near * 0.8 + grain * 0.42 - 0.1) * (near > 0.06))
        return np.clip(P.blur(a, 0.1), 0, 1)

    def drips(points):
        out = np.zeros((n, n))
        for px, py, long, r in points:
            q = np.array([(px + 0.4 * math.sin(t * 5), py - long * t) for t in np.linspace(0, 1, 30)])
            out = np.maximum(out, P.stroke(q, np.interp(np.linspace(0, 1, 30), [0, 0.2, 0.8, 0.93, 1], [r * 1.5, r, r * 0.8, r * 1.5, r * 1.1])))
        return out

    def flecks(cx, cy, spread, count, seed):
        g = np.random.default_rng(seed)
        out = np.zeros((n, n))
        for _ in range(count):
            a, d = g.uniform(0, math.tau), g.uniform(0.5, 1) ** 0.7 * spread
            q = (cx + d * math.cos(a), cy + d * math.sin(a))
            out = np.maximum(out, P.stroke([q, (q[0] + 0.01, q[1])], g.uniform(0.7, 2.6)))
        return out

    def wet(cover, base, shade, light):
        """Paint has a thickness: a thin light along its upper edge and a dark one below."""
        px = n / P.ROOM
        soft = P.blur(cover, 0.45)
        slope = P.nd.shift(soft, (1.0 * px * 0.5, 0.6 * px * 0.5), order=1) - P.nd.shift(soft, (-1.0 * px * 0.5, -0.6 * px * 0.5), order=1)
        c = np.broadcast_to(P.rgb(base), (n, n, 3)).copy()
        c += (P.rgb(light) - c) * np.clip(-slope * 1.5, 0, 0.9)[..., None]
        c += (P.rgb(shade) - c) * np.clip(slope * 1.5, 0, 0.8)[..., None]
        art = np.concatenate([c * cover[..., None], cover[..., None]], -1)
        return P.ringed(art, 0.75, '#1a0a1e')

    # A crown over the upper left corner, slashes across the lower right, a loose heart.
    crown = spray([(-72, 42), (-69, 65), (-59, 53), (-50, 72), (-40, 57), (-28, 71), (-29, 49), (-51, 44), (-72, 42)], 6.2, 1)
    crown = np.maximum(crown, drips([(-66, 42, 32, 2.6), (-55, 44, 17, 2.2), (-33, 49, 13, 2.6)]))
    crown = np.maximum(crown, flecks(-49, 53, 25, 16, 3))
    p.quality = 74
    p.lay(wet(crown, '#ff3f9a', '#a8126e', '#ffc2de'), shadow=0.4)
    band = spray([(-6, -57), (14, -50), (30, -47), (17, -57), (4, -66), (26, -61), (48, -53), (36, -62), (26, -69), (46, -67), (68, -60)], 5.4, 4)
    band = np.maximum(band, drips([(-2, -57, 13, 2.3), (12, -64, 8, 2.2)]))
    band = np.maximum(band, flecks(30, -52, 22, 14, 7) * (y > -74))
    p.lay(wet(band, '#26d6c8', '#0c6a8a', '#d0fff0'), shadow=0.4)
    arrow = spray([(62, -8), (58, 12), (62, 31)], 4.8, 9)
    arrow = np.maximum(arrow, spray([(51, 25), (62, 35), (69, 22)], 4.8, 10))
    p.lay(wet(np.maximum(arrow, flecks(58, 12, 11, 5, 11)), '#ffd52e', '#c0701a', '#fffbd0'), shadow=0.35)

    def label(c, a, nn, u, v, ao):
        w = (v * 14 + u * 2.2) % 1
        c = np.where((w < 0.5)[:, None], c * 0.35 + P.rgb('#ff3f9a') * 0.65 * (0.45 + 0.75 * c.mean(1, keepdims=True)), c)
        return c, a

    p.mat('tin', '#c8cee4', shade='#5a6090', light='#ffffff', line='#12101e', soft=0.35, gloss=0.4, tight=0.1)
    p.mat('label', '#2a2444', shade='#120e24', light='#7a72a8', line='#12101e', soft=0.35, hook=label)
    p.mat('cap', '#ff3f9a', shade='#a8126e', light='#ffb0d8', line='#12101e', soft=0.4, gloss=0.5)
    p.mat('hole', '#2a0a20', lit=True, quiet=True)
    can = p.group('can', outer=1.2, inner=0.5)
    s = P.shadow(can[..., 3], strong=0.5) * np.maximum(P.face_mask(n), p.front[..., 3])[..., None]
    p.move(P.over(can, s), 'twitch', tag='can', pivot=(51, -58), dur='5s', turn='-6deg')
    q = np.linspace(0, 1, 24)
    drop = wet(P.stroke(np.c_[np.zeros(24), 4 - 8 * q], 3.2 * np.sin(np.pi * q ** 1.7) ** 0.8 + 0.1), '#ff3f9a', '#a8126e', '#ffc2de')
    p.move(p.moved(drop, -66, 7), 'slide', tag='drop', dur='4.6s')
