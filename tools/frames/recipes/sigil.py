"""Cyber sigilism: long forked needles that grow out of small pierced nodes, and a dagger on bead chains. Drawn, then ground like steel."""
import math

import numpy as np

# Right half; the left one is its mirror image. Points of the line, width at the thickest, where that is along the line.
GREAT = [
    ([(1, 54), (14, 60), (32, 59), (47, 55), (60, 59), (70, 73)], 5.8, 0.55),
    ([(43, 56), (58, 47), (65, 26), (65, -2), (58, -30), (43, -52), (22, -66)], 7.0, 0.24),
    ([(39, 57), (49, 44), (53, 24), (49, 4), (39, -11)], 4.8, 0.26),
]
FINE = [
    ([(61, 42), (68, 36), (72, 24)], 3.0, 0.2),
    ([(64, 0), (69, -12), (71, -28)], 3.2, 0.2),
    ([(61, -20), (52, -24), (46, -20), (42, -29)], 3.2, 0.22),
    ([(53, -36), (60, -46), (60, -61)], 3.2, 0.22),
    ([(16, 59), (22, 65), (19, 73)], 3.2, 0.22),
    ([(35, 58), (42, 64), (41, 73)], 3.2, 0.22),
    ([(10, 58), (19, 52), (22, 42)], 3.2, 0.25),
    ([(27, 59), (32, 51), (30, 40)], 2.8, 0.25),
    ([(52, 30), (45, 28), (40, 19)], 2.8, 0.25),
]
NODES = [(46, 54, 6.4), (12, 58, 4.6), (64, 14, 4.4), (57, -28, 4.4)]
# Drop-shaped holes: middle, length, width, way of the point in degrees from straight up.
HOLES = [(46.5, 55, 8.4, 3.6, 78), (12, 58.4, 6.4, 2.8, 100), (55, 49.5, 5.6, 2.4, 200), (63.8, 13, 8.4, 2.5, 180), (57.4, -27, 7.2, 2.3, 205), (0, 57.5, 6.6, 2.5, 0)]


def limb(line, wide, at, ink=0.0, n=110):
    """A stroke that swells to `wide` at `at` of its length and ends in a needle. With `ink` the line around it, which thins out with it."""
    from paint import stroke
    from line import spline

    p = spline(line, n)[:, :2]
    s = np.linspace(0, 1, n)
    w = np.where(s < at, 0.42 + 0.58 * np.sin(s / at * math.pi / 2), np.clip(1 - (s - at) / (1 - at), 0, 1) ** 1.05)
    return stroke(p, wide * w + 0.12 + 2 * ink * np.clip((1 - s) / 0.3, 0.12, 1) ** 0.8)


def drop(x, y, long, wide, way):
    from paint import shape

    a = np.linspace(0, math.tau, 60)
    q = np.c_[wide * np.sin(a) * np.sin(a / 2) ** 1.4, long * 0.5 * np.cos(a)]
    c, s = math.cos(math.radians(-way)), math.sin(math.radians(-way))
    return shape([np.c_[q[:, 0] * c - q[:, 1] * s + x, q[:, 0] * s + q[:, 1] * c + y]])


def fused(a, units):
    """Closes the sharp angles where limbs meet, so that they grow out of each other."""
    import cv2
    import paint as P

    r = P.disk(units * a.shape[0] / P.ROOM)
    m = cv2.morphologyEx((a > 0.5).astype(np.uint8), cv2.MORPH_CLOSE, r)
    return np.clip((P.blur(m.astype(float), 0.22) - 0.5) * 5 + 0.5, 0, 1)


def chain(line, big=1.35, small=0.72, gap=3.1):
    """Beads on a line: one large, two small."""
    from line import spline
    from paint import stroke

    d = np.linalg.norm(np.diff(np.array(line, float), axis=0), axis=1).sum()
    p = spline(line, max(4, int(d * 1.04 / gap)))[:, :2]
    out = 0
    for i, q in enumerate(p):
        r = big if i % 3 == 0 else small
        out = np.maximum(out, stroke([q, q + [0.01, 0]], 2 * r))
    return out


def paint(p):
    import paint as P

    both = lambda a: np.maximum(a, a[:, ::-1])
    holes = both(np.max([drop(*h) for h in HOLES], 0))

    def whole(ink):
        limbs = both(np.max([limb(*l, ink) for l in GREAT + FINE], 0))
        nodes = both(np.max([P.stroke([(x, y), (x + 0.01, y)], 2 * (r + ink)) for x, y, r in NODES], 0))
        spire = [([(0, 52), (0, 74)], 7.4, 0.5), ([(0, 62), (0, 34)], 6.6, 0.3)]
        return fused(np.max([limbs, nodes, *[limb(*l, ink) for l in spire]], 0), 2.4)

    body = whole(0) * (1 - holes)
    inked = np.maximum(whole(1.05) * (1 - np.clip(holes - P.grown(1 - holes, 1.0), 0, 1)), body)

    steel = [(-1, '#3a4266'), (-0.62, '#8fa0cc'), (-0.45, '#dfe8ff'), (-0.2, '#6a769e'), (-0.04, '#1a1c30'), (0.2, '#2e3450'), (0.32, '#8ea2d6'), (0.5, '#f4f8ff'), (0.75, '#ffffff'), (1, '#a9bbea')]
    p.mat('steel', metal=steel, line='#0a0a16', tint='#a9b4f0')
    p.mat('bead', '#c6d0f4', shade='#4c5688', light='#ffffff', line='#0a0a16', soft=0.4, gloss=0.7)
    art = p.relief(body, 'steel', high=5, ridge=0.6, outer=0, inner=0)
    art = P.over(art, P.ink(inked, '#0a0a16'))
    p.lay(art, shadow=0.55, soft=1.3)
    p.quality = 74
    # The dagger and its chains swing together.
    arc = both(np.maximum(chain([(42, -31), (36, -47), (20, -56), (4, -52)]), chain([(52, -40), (45, -58), (27, -67), (3, -57)], 1.2, 0.66)))
    hang = p.relief(arc, 'bead', high=1.4, ridge=0.15, round_=True, outer=0.65, inner=0)
    blade = np.max([
        P.shape([[(-2.1, -54), (2.1, -54), (1.7, -66.5), (0, -72), (-1.7, -66.5)]]),
        P.stroke([(0, -40), (0, -56)], [1.7, 2.4]),
        both(P.stroke([(0, -54.5), (5.5, -53), (10, -49)], [3.6, 2.4, 0.2])),
        both(P.stroke([(0, -55), (4.5, -58), (6, -62)], [2.8, 1.6, 0.2])),
        P.stroke([(0, -40.5), (0.01, -40.5)], 4.6),
    ], 0)
    blade = fused(blade, 0.8) * (1 - P.stroke([(0, -40.5), (0.01, -40.5)], 1.8))
    knife = p.relief(blade, 'steel', high=3, ridge=0.25, outer=0.9, inner=0)
    both_ = P.over(knife, hang)
    s = P.shadow(both_[..., 3], strong=0.45, soft=1.0) * P.face_mask(1280, -1.5)[..., None]
    p.move(P.over(both_, s), 'swing', tag='dagger', pivot=(0, 0), dur='2.6s', turn='1.6deg')
    # A cold light runs out along the limbs: three pictures of it, one after the other.
    x, y = P.grid(1280)
    rim = np.clip(P.nd.distance_transform_edt(body > 0.5) * P.ROOM / 1280, 0, 3)
    rim = (rim > 0) * np.exp(-((rim - 0.7) / 0.6) ** 2)
    core = P.ink(rim, '#ffffff', 0.95)
    lit = P.over(core, P.halo(P.ink(body, '#8fb4ff'), 1.8, 0.75))
    far = np.hypot(np.abs(x) * 0.9, y - 58) + np.clip(58 - y, 0, None) * 0.25
    for i, c in enumerate((14, 52, 92, 130)):
        band = np.exp(-(((far - c) / 17) ** 2))
        p.move(lit * band[..., None], 'pulse', tag='light', dur='4.2s', delay=f'{i * 0.24 - 3:.2f}s', quality=70, coarse=True)
