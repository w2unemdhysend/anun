"""Spider lilies on black thorns."""
import math

import numpy as np

SEED = 7


# Petals of one flower, those behind first: way from straight up, how far the tip curls (the sign says to which side), its share of the size.
REAR = [(-6, -150, 1.06), (38, 160, 1.12), (-50, -165, 1.12), (84, 165, 1.14), (-92, -165, 1.12), (128, -150, 1.02), (-136, 150, 1.02), (-172, 150, 0.95)]
NEAR = [(18, 150, 0.92), (62, 170, 1.02), (-30, -155, 0.94), (-76, -170, 1.02), (108, 150, 0.98), (-116, -140, 0.98)]
# Whiskers: the way they leave, the way their tips look, length.
SWEEP = [(126, 6, 3.1), (113, 18, 3.35), (101, 4, 3.0), (88, 26, 3.0), (70, 12, 2.6), (-124, -8, 3.0), (-111, -20, 3.3), (-98, -8, 3.0), (-86, -28, 2.95), (-68, -10, 2.5), (28, -8, 2.2), (-22, 12, 2.1)]


def lily(k, at, size, turn, group, whiskers=SWEEP, rear=REAR, near=NEAR):
    """A ball of ribbons that curl back at the tips; long whiskers sweep out from under it and up."""
    from kit import turned, unit

    at = np.array(at, float)
    s = np.linspace(0, 1, 70)
    for name, petals, base in (('rear', rear, 0.0), ('near', near, 5.0)):
        k.group = f'{group}_{name}'
        for i, (start, curl, long) in enumerate(petals):
            way = math.copysign(1, curl)
            a = np.radians(start + curl * s ** 4.6 + way * 16 * np.sin(s * 3.1))
            p = np.cumsum(np.stack([np.sin(a), np.cos(a)], 1), 0) / len(s) * size * 1.5 * long
            p = np.c_[p, (base + (i % 4) * 0.9 + 6.5 * np.sin(s * 2.5)) * size / 22]
            # Rolls over near the tip and shows the dark side.
            lean = way * np.interp(s, [0, 0.4, 0.7, 0.9, 1], [-0.3, 0.0, 0.4, 1.2, 1.9])
            t = unit(np.gradient(p, axis=0))
            side = unit(np.cross(t, [0, 0, 1.0]))
            face = np.array([0, 0, 1.0]) * np.cos(lean)[:, None] + side * np.sin(lean)[:, None]
            w = size * 0.122 * np.interp(s, [0, 0.12, 0.45, 0.68, 0.86, 1], [0.2, 0.42, 0.95, 1, 0.72, 0.16])
            k.strap(p, w, name, face=face, cup=0.24, wave=0.2, waves=3.4, across=13)
            k.last(at, (0, 0, turn))
    k.group = f'{group}_whisker'
    q = np.linspace(0, 1, 60)
    for start, end, long in whiskers:
        a = np.radians(start + (end - start) * np.clip((q - 0.12) / 0.88, 0, 1) ** 0.9)
        p = np.cumsum(np.stack([np.sin(a), np.cos(a)], 1), 0) / len(q) * size * long
        p = np.c_[p, np.full(len(q), -1.0)]
        k.tube(p, np.linspace(0.78, 0.6, len(q)) * (size / 24) ** 0.4, 'whisker', sides=8)
        k.last(at, (0, 0, turn))
        k.ball('anther', 1, sides=12)
        tip = -(end + 50)
        k.last(at + turned(p[-1] + [0, 0, 2], 0, 0, turn), (0, 0, turn + tip), np.array([1.15, 2.0, 1.1]) * (size / 24) ** 0.4)


# The large one below left, one leaning over the upper right corner, a small one beside the first.
LILIES = [
    ('small', (17, -61, 5), 10, -52, SWEEP[1:4] + SWEEP[10:]),
    ('high', (48, 48, 8), 16, 48, [(a, b, c * (0.5 if a > 80 else 0.62 if a > 0 else 0.7)) for a, b, c in SWEEP if not -100 > a > -112]),
    # Its whiskers go up along the picture's side and out along its foot, never over the face.
    ('big', (-45, -48.5, 9), 19, 10, [(-122, -14, 1.5), (-106, -26, 1.6), (-92, -14, 1.72), (-70, -18, 2.1), (-46, -4, 2.3), (-24, 2, 2.5), (-4, 14, 2.2), (126, 60, 1.7), (113, 66, 1.95), (100, 50, 1.65)]),
]


def thorn(k, base, way, long, thick, mat='thorn'):
    from kit import unit

    s = np.linspace(0, 1, 10)[:, None]
    way = unit(way)
    hook = np.array([-way[1], way[0], 0.0])
    k.tube(base + way * long * s + hook * long * 0.3 * s ** 2, thick * (1 - s[:, 0]) ** 0.8 + 0.04, mat, sides=10)


def bramble(k, line, radius, seed, mirror=1):
    """Two stems wound round each other, thinning out towards the end."""
    from kit import TAU, ease, outward

    rng = np.random.default_rng(seed)
    n = len(line)
    s = np.linspace(0, 1, n)
    nrm = np.c_[outward(line, closed=False), np.zeros(n)]
    body = np.interp(s, [0, 0.1, 0.65, 1], [1, 1, 0.75, 0.05])
    # The free end lets go of the edge and curls away.
    off = ease((s - 0.72) / 0.28)
    line = line[:, :2] + nrm[:, :2] * (off * 9)[:, None]
    for j, r in enumerate((radius, radius * 0.72)):
        w = s * 5.2 * TAU / 2 + j * math.pi
        amp = radius * 1.0 * np.interp(s, [0, 0.7, 1], [1, 0.9, 0.1])
        p = np.c_[line[:, :2], np.zeros(n)] + nrm * (np.sin(w) * amp)[:, None] + np.array([0, 0, 1]) * (2.2 + np.cos(w) * amp)[:, None]
        k.tube(p, r * body, 'stem', sides=16)
        at = 0.05 + 0.05 * j
        side = 1
        while at < 0.93:
            i = int(at * n)
            t = p[i + 1] - p[i - 1]
            t /= np.linalg.norm(t)
            way = nrm[i] * side * (1 if side > 0 else 0.8) + t * 0.55 + np.array([0, 0, 0.25])
            thorn(k, p[i] + nrm[i] * side * r * body[i] * 0.55, way, r * (2.5 if side > 0 else 1.7) * (0.55 + 0.45 * body[i]) * rng.uniform(0.85, 1.15), r * 0.62 * body[i])
            at += rng.uniform(0.075, 0.11)
            side = -side if rng.random() < 0.75 else side


def build(k):
    from kit import rim, vec

    k.group = 'bramble'
    ring = rim(3.4, r=7, n=600)
    # Clockwise from the top left. One stem leaves the lower left corner and climbs, the other leaves the upper right and falls.
    c = lambda x, y: int(np.argmin(np.hypot(ring[:, 0] - x, ring[:, 1] - y)))
    a, b = c(-53, -53), c(53, 53)
    way = np.roll(ring, -a, 0)
    m = (b - a) % len(ring)
    bramble(k, way[: m - 60 : 2], 2.5, 3)
    bramble(k, np.vstack([way[m:], way[:0]])[:-70:2], 2.3, 5)
    for g, at, size, turn, whiskers in LILIES:
        lily(k, at, size, turn, g, whiskers)
    k.group = 'fall'
    from kit import unit

    s = np.linspace(0, 1, 24)
    p = np.c_[np.sin(s * 2.2) * 5 - 3, (s - 0.5) * 13, np.sin(s * 3) * 2]
    k.strap(p, 2.1 * np.sin(np.pi * s ** 0.8) ** 0.8, 'petal', face=vec(0.3, 0.1, 1), cup=0.35, wave=0.2, waves=1.5)


def paint(p):
    import paint as P

    def ribbon(c, a, n, u, v, ao):
        # A pale hem and a dark fold down the middle, as if inked.
        d = np.abs(v - 0.5)
        hem = P.smooth(0.4, 0.47, d) * (1 - P.smooth(0.8, 1, u))
        fold = (1 - P.smooth(0.015, 0.06, d)) * (1 - P.smooth(0.45, 0.8, u))
        root = 1 - P.smooth(0.0, 0.3, u)
        c = c + (P.rgb('#ff9c86') - c) * (hem * 0.5)[:, None]
        return c + (P.rgb('#7a0520') - c) * np.clip(fold * 0.55 + root * 0.6, 0, 1)[:, None], a

    ink = dict(line='#25030d', crease='#5c0518', soft=0.45, depth=0.3, cool='#5a0a4a', warm='#ff9070', hook=ribbon)
    p.mat('near', [(0, '#d81028'), (0.35, '#ff2234'), (1, '#ff2f38')], inside=[(0, '#8a0820'), (1, '#b80c28')], shade='#d00f2a', light='#ff6a52', **ink)
    p.mat('rear', [(0, '#a80c24'), (0.5, '#d4122c'), (1, '#e81a32')], inside=[(0, '#6a0418'), (1, '#960824')], shade='#a00a24', light='#ff3c42', **ink)
    p.mat('whisker', [(0, '#c80f28'), (0.6, '#ff3a44'), (1, '#ff7a66')], line='#25030d', soft=0.4, edge=0.6)
    p.mat('anther', '#ffd45a', shade='#e08a2a', light='#fff3b0', line='#25030d', soft=0.3, edge=0.8)
    p.mat('petal', '#f81c30', inside='#a80a28', shade='#a60a28', light='#ff7a62', line='#25030d', soft=0.45, depth=0.3)
    p.mat('stem', '#2a2130', shade='#0b0810', light='#75657f', line='#050307', soft=0.45, gloss=0.55, tight=0.55, bounce='#d01838')
    p.mat('thorn', [(0, '#2a2130'), (0.6, '#3a2c3c'), (1, '#8d1a30')], shade='#0b0810', light='#8a7a94', line='#050307', soft=0.4, gloss=0.4, bounce='#d01838')
    p.lay(p.group('bramble', outer=1.0, inner=0.55), 'both')
    p.quality = 76
    x, y = P.grid(1280)
    art, beams, all_ = {}, [np.zeros((1280, 1280, 4)) for _ in range(3)], []
    for g, at, size, turn, _ in LILIES:
        w = p.group(f'{g}_whisker', outer=0.65, inner=0)
        petals = P.over(p.group(f'{g}_near', outer=1.0, inner=0.5, step=0.6), p.group(f'{g}_rear', outer=1.0, inner=0.5, step=0.6))
        art[g] = P.over(petals, w)
        # The light that runs up the whiskers, cut into three stretches by distance from the heart.
        far = np.hypot(x - at[0], y - at[1]) / size
        for i, c in enumerate((1.1, 1.8, 2.5)):
            band = np.exp(-(((far - c) / 0.42) ** 2))[..., None]
            beams[i] = np.maximum(beams[i], w * band * (1 - petals[..., 3:]))
    everything = P.over(art['big'], P.over(art['small'], art['high']))
    # Breath of red light round the flowers, under them.
    glow = P.over(P.halo(everything, 3.0, 0.75, '#ff1a30'), P.halo(everything, 8.5, 0.8, '#ff1430'))
    p.move(glow, 'glow', tag='aura', dur='1.9s', low='0.35', quality=60, coarse=True)
    p.move(art['small'], '', tag='small')
    p.move(art['high'], 'sway', tag='high', pivot=(48, 48), dur='4.6s', turn='2.4deg')
    p.move(art['big'], 'sway', tag='big', pivot=(-45, -48.5), dur='5.4s', turn='1.6deg')
    for i, b in enumerate(beams):
        hot = P.over(P.ink(b[..., 3], ('#ffc0a0', '#ffd8a0', '#fff2b8')[i]), P.halo(b, 1.4, 1.2, ('#ff5a4a', '#ff8a4a', '#ffc04a')[i]))
        p.move(hot, 'pulse', tag='beam', dur='3.8s', delay=f'{i * 0.32 - 2.2:.2f}s', quality=70, coarse=True)
    fall = p.group('fall', outer=1.0, inner=0.5)
    # Falls down the right side.
    p.move(p.moved(fall, 42, 0), 'drift', tag='petal', dur='8s', delay='-1s')
    ember = P.canvas()
    dot = P.stroke([(0, 0), (0.01, 0)], 2.0)
    ember = P.over(P.ink(dot, '#ffe0a0'), P.halo(P.ink(dot, '#ff5a3a'), 1.5, 1.6))
    for i, (ex, ey, d) in enumerate(((-52, -24, 5.2), (54, 24, 6.4), (-60, -14, 7.1))):
        p.move(p.moved(ember, ex, ey, 1 - 0.15 * i), 'rise', tag='ember', dur=f'{d}s', delay=f'{-1.9 * i - 1:.1f}s')
