"""An iron crown whose points burn down to ash, and below it a basket of coals. A chain with a drop of amber hangs from either end of the crown."""
import math

import numpy as np

# Foot along the band, lean at the tip, height, width. The points are flames that somebody has hammered out of iron.
POINTS = [(-46, -10, 24, 7.4), (-31, -6, 30, 8.6), (-15.5, 3.5, 25, 7.0), (0, 0, 34, 9.6), (15.5, -3.5, 25, 7.0), (31, 6, 30, 8.6), (46, 10, 24, 7.4)]


def band(x):
    """Height of the band's middle: it is highest in the middle and goes round the corners."""
    return 46.5 - 0.0024 * x * x


def sag(x):
    """The upper edge of the basket."""
    return -48.4 - 2.2 * (1 - (x / 58) ** 2)


def flame(foot, lean, high, wide, n=40):
    """The outline of one point: broad and round below, bent once, sharp at the tip."""
    s = np.linspace(0, 1, n)
    mid = lean * (1.5 * s ** 2 - 0.5 * s) + 1.7 * np.sign(lean or 0.001) * np.sin(s * math.pi * 1.6) * (0 if not lean else 1)
    half = wide * np.interp(s, [0, 0.18, 0.4, 0.7, 1], [0.66, 0.92, 0.86, 0.42, 0.0])
    return np.vstack([np.c_[foot + mid - half, s * high], np.c_[foot + mid + half, s * high][::-1][1:]]), np.c_[foot + mid, s * high]


def link(k, at, turn, side, z, mat='chain'):
    a = np.linspace(0, math.tau, 26, endpoint=False)
    p = np.c_[1.75 * np.cos(a) * (0.25 if side else 1), 3.1 * np.sin(a), 1.4 * np.cos(a) * (1 if side else 0)]
    k.tube(p, 0.85, mat, sides=9, closed=True)
    k.last((at[0], at[1], z), (0, 0, turn))


def build(k):
    k.group = 'points'
    for foot, lean, high, wide in POINTS:
        o, mid = flame(foot, lean, high, wide)
        low = band(foot) - 3
        big = foot == 0
        k.dome(o + [0, low], 5.6 if big else 4.6, 'point', power=1.25, middle=(foot, low + high * 0.24), z=3 if abs(foot) in (16,) else 5)
    k.group = 'band'
    x = np.linspace(-54, 54, 220)
    y = band(x)
    for off, r in ((4.0, 1.5), (-4.4, 1.7)):
        k.tube(np.c_[x, y + off, np.full(220, 9.0)], r, 'rail', sides=12)
    k.plate([np.vstack([np.c_[x, y + 3.8], np.c_[x, y - 4.2][::-1]])], 5, 'band', bevel=0.6, z=6)
    for a in (-54, 54):
        k.ball('rail', (3.1, 6.2, 3.4), (a, band(a) - 0.2, 7), sides=24)
    k.group = 'stones'
    for a, w, h in ((0, 6.0, 4.9), (-23, 3.7, 3.3), (23, 3.7, 3.3), (-41, 2.6, 2.6), (41, 2.6, 2.6)):
        k.ball('amber', (w, h, 3.2), (a, band(a) - 0.2, 8.6), sides=36)
        q = np.linspace(0, math.tau, 60, endpoint=False)
        k.tube(np.c_[a + (w + 0.5) * np.cos(q), band(a) - 0.2 + (h + 0.5) * np.sin(q), np.full(60, 8.6)], 0.95, 'rail', sides=10, closed=True)
    # The chain hangs from the end of the band, link after link.
    k.group = 'chain'
    for i in range(9):
        link(k, (0, -3 - 4.4 * i), 0, i % 2, 6)
    o = np.linspace(0, math.tau, 60, endpoint=False)
    drop = np.c_[4.0 * np.sin(o) * np.where(np.cos(o) > 0, 1 - 0.55 * np.cos(o) ** 1.0, 1), 5.4 * np.cos(o)]
    k.group = 'drop'
    k.dome(drop, 3.6, 'amber', power=2.0, z=5)
    k.last((0, -48.2, 0))
    k.tube([(0, -40.2, 6), (0, -42, 6.4), (0, -43.6, 7.4)], [1.5, 2.2, 1.2], 'rail', sides=12)
    # The basket: two rails with bars between them, and lumps of coal behind.
    k.group = 'glow'
    x = np.linspace(-55, 55, 120)
    k.plate([np.vstack([np.c_[x, sag(x) - 1 + 1.2 * np.sin(x * 0.55) + 0.8 * np.sin(x * 1.3 + 2)], np.c_[x, sag(x) - 13.5][::-1]])], 1, 'fire', bevel=0.2, z=0)
    k.group = 'coals'
    rng = np.random.default_rng(8)
    spots = []
    for i in range(900):
        r = rng.uniform(3.6, 5.6) if i > 60 else rng.uniform(5.2, 6.6)
        q = np.array([rng.uniform(-52, 52), 0])
        q[1] = sag(q[0]) + rng.uniform(-11.5, 1.6)
        if all(np.hypot(*(q - s[:2])) > (r + s[2]) * 0.93 for s in spots):
            spots.append((*q, r))
    for x_, y_, r in spots:
        lat, lon = 5, 7
        v = [[0, 0, 1]] + [[math.sin(math.pi * i / lat) * math.cos(math.tau * j / lon), math.sin(math.pi * i / lat) * math.sin(math.tau * j / lon), math.cos(math.pi * i / lat)] for i in range(1, lat) for j in range(lon)] + [[0, 0, -1]]
        v = np.array(v) * rng.uniform(0.8, 1.1, (len(v), 1)) * [r, r * 0.84, r * 0.8]
        f = [(0, 1 + j, 1 + (j + 1) % lon) for j in range(lon)]
        f += [(1 + (i - 1) * lon + j, 1 + i * lon + j, 1 + i * lon + (j + 1) % lon, 1 + (i - 1) * lon + (j + 1) % lon) for i in range(1, lat - 1) for j in range(lon)]
        f += [(1 + (lat - 2) * lon + j, len(v) - 1, 1 + (lat - 2) * lon + (j + 1) % lon) for j in range(lon)]
        k.mesh(v, f, 'coal', sharp=12)
        k.last((x_, y_, 4), (rng.uniform(-40, 40), rng.uniform(-40, 40), rng.uniform(0, 360)))
    k.group = 'basket'
    x = np.linspace(-58, 58, 160)
    k.tube(np.c_[x, sag(x) - 1.6, 10 + 2 * np.cos(x / 58 * 1.5)], 2.0, 'rail', sides=12)
    k.tube(np.c_[x * 0.96, sag(x) - 13.4, 9 + 2 * np.cos(x / 58 * 1.5)], 2.3, 'rail', sides=12)
    for a in np.linspace(-46.5, 46.5, 7):
        y = sag(a)
        w = np.linspace(0, 1, 16)
        k.tube(np.c_[a + (1 - w) * a * -0.03, y - 14 + 16.6 * w, 12.5 + 1.5 * np.sin(w * math.pi)], 1.75 * np.interp(w, [0, 0.8, 0.88, 1], [1, 1, 1.35, 0.15]), 'band', sides=8)
        k.ball('rail', (1.2, 1.2, 0.9), (a, y - 13.4, 14.4), sides=12)
    for a in (-58, 58):
        k.tube([(a, -66, 9), (a, -58, 10), (a, -47, 10), (a, -42.5, 9)], [2.4, 3.0, 2.7, 1.6], 'rail', sides=14)
        k.ball('rail', 3.1, (a, -40.6, 9), sides=20)
        k.ball('rail', (2.6, 3.4, 2.6), (a, -67, 9), sides=20)
    k.group = 'flame'
    k.lathe([(0, -0.4), (1.5, 0.7), (2.0, 2.4), (1.6, 4.4), (0.8, 6.8), (0.2, 9.0), (0, 9.6)], 'fire', 24, sharp=0)


def paint(p):
    import paint as P

    n = 1280
    x, y = P.grid(n)
    rng = np.random.default_rng(4)
    noise = sum(w * (lambda q: q / np.abs(q).max())(P.blur(rng.standard_normal((n, n)), b)) for b, w in ((2.6, 0.6), (1.0, 0.3), (0.4, 0.14)))
    # How far up each point the fire has come: the tip is ash already.
    top = np.zeros((n, n))
    for foot, lean, high, wide in POINTS:
        near = np.abs(x - foot - lean * 0.55) < 9
        top = np.where(near, (y - band(foot) + 3) / high, top)
    burnt = top + 0.22 * noise

    def at(u, v):
        return np.clip(((u + 0.5 * 1.6) / 1.6 * n).astype(int), 0, n - 1), np.clip(((0.8 - v) / 1.6 * n).astype(int), 0, n - 1)

    p.mat('point', '#34313d', shade='#121018', light='#8a8799', line='#0b0910', soft=0.35, gloss=0.25, tight=0.25, bounce='#ff8a2a', depth=0.7)
    p.mat('band', '#35313d', shade='#121018', light='#8a8698', line='#0b0910', soft=0.4, gloss=0.2, tight=0.2, bounce='#ff8a2a')
    p.mat('rail', '#6a6476', shade='#24202c', light='#e6e2f0', line='#0b0910', soft=0.35, gloss=0.5, tight=0.4, bounce='#ff9a3a')
    p.mat('chain', '#6a6476', shade='#1e1a26', light='#dcd8e6', line='#0b0910', soft=0.35, gloss=0.4, tight=0.4, bounce='#ff9a3a')
    p.mat('coal', '#3a3038', shade='#120c12', light='#8f8088', line='#0b0608', crease='#d8481a', soft=0.25, depth=0.9)
    p.mat('fire', [(0, '#ff7a1a'), (0.3, '#ffc83e'), (0.7, '#fff2b0'), (1, '#ffae2a')], lit=True, line='#c8380c')

    def inside(c, a, m, u, v, ao):
        far = P.smooth(-0.4, 0.8, m @ np.array([0.5, -0.62, 0.15]))
        return c + (P.rgb('#ffd65a') - c) * (0.9 * far ** 1.3)[:, None], a

    p.mat('amber', '#f0741a', shade='#8a2a0a', light='#ffb84a', line='#2a0c08', soft=1.0, gloss=1.0, tight=0.4, hook=inside)

    points = p.group('points', outer=1.15, inner=0.45)
    solid = points[..., 3]
    grey = P.smooth(0.71, 0.8, burnt) * solid
    tone = np.clip(points[..., :3].mean(-1, keepdims=True) * 1.9 + 0.36, 0, 0.96)
    line = (points[..., :3].max(-1) < 0.07 * 1.6) & (solid > 0.5)
    ash = np.concatenate([P.rgb('#d9cfcd') * tone * solid[..., None], solid[..., None]], -1)
    mix = (grey * ~line)[..., None]
    points = points * (1 - mix) + ash * mix
    edge = np.exp(-((burnt - 0.69) / 0.034) ** 2) * solid * ~line
    warm = np.exp(-((burnt - 0.63) / 0.09) ** 2) * (burnt < 0.72) * solid * ~line
    points[..., :3] += (P.rgb('#c8361a') * solid[..., None] - points[..., :3]) * (0.75 * warm * (burnt > 0.5))[..., None]
    points = P.over(P.ink(edge, '#ffb63a', 0.95), points)
    fire = P.over(P.ink(edge, '#fff0b0', 0.9), P.halo(P.ink(np.maximum(edge, 0.5 * warm), '#ff7a1a'), 1.8, 1.0))
    p.move(P.halo(P.ink(np.maximum(edge, warm), '#ff7a1a'), 6.0, 2.2), 'glow', 'back', tag='warmth', dur='2.4s', low='0.3', coarse=True, quality=56)
    p.lay(points, 'both', shadow=0.5)
    p.move(fire * P.fade(n), 'glow', tag='burn', dur='1.9s', low='0.05', coarse=True, quality=60)
    # Chains behind the band, so that they seem to come out of it.
    chain, drop = p.group('chain', outer=0.9, inner=0.35), p.group('drop', outer=0.95, inner=0.35)
    drop = P.over(drop, P.halo(drop, 3.0, 0.9, '#ff8a1e'))
    hang = P.over(drop, chain)
    for i, (a, d) in enumerate(((-57, '3.7s'), (57, '3.1s'))):
        q = p.moved(hang, a, band(a) + 1)
        p.move(P.over(q, P.shadow(q[..., 3], strong=0.4) * P.face_mask(n)[..., None]), 'sway', tag='chain', pivot=(a, band(a) - 1), dur=d, turn='2.6deg')
    front = p.group('band', outer=1.1, inner=0.45)
    front = P.over(p.group('stones', outer=0.95, inner=0.4), front)
    p.move(P.over(front, P.shadow(front[..., 3], strong=0.5) * np.maximum(P.face_mask(n), solid)[..., None]), '', tag='band')

    glow = p.group('glow', outer=0.6, inner=0)
    coals = p.group('coals', outer=0, inner=0.5, step=0.8)
    # Light comes up between the lumps and lies on their lower sides.
    gap = (1 - coals[..., 3]) * glow[..., 3]
    under = np.clip(P.blur(gap, 1.3) * 1.6, 0, 1) * coals[..., 3]
    coals[..., :3] += (P.rgb('#f0541a') * coals[..., 3:] - coals[..., :3]) * (0.75 * under)[..., None]
    bed = P.over(coals, glow)
    p.lay(P.ringed(bed, 1.0, '#0b0608'), shadow=0.5)
    basket = p.group('basket', outer=1.1, inner=0.45)
    free = 1 - basket[..., 3]
    tongue = p.group('flame', outer=0.35, inner=0)
    tongue = P.over(tongue, P.halo(tongue, 3.6, 1.3, '#ff8a2a'))
    for i, (a, high, d) in enumerate(((-31, 1.35, 1.0), (-12, 1.9, 1.17), (3.5, 1.3, 0.88), (19, 1.55, 1.23), (36, 2.0, 1.07))):
        q = p.moved(tongue, a, sag(a) - 1.5, high)
        p.move(q * free[..., None], 'flicker', tag='flame', pivot=(a, sag(a)), dur=f'{d}s', delay=f'{-0.31 * i:.2f}s', quality=70)
    p.move(P.over(P.ink(np.maximum(gap, 0.5 * under) * free, '#ffd870', 0.85), P.halo(P.ink(np.maximum(gap, under * 0.6), '#ff6a1a'), 3.4, 1.1) * free[..., None]) * P.fade(n), 'glow', tag='coals', dur='2.1s', low='0.1', coarse=True, quality=58)
    p.move(P.over(basket, P.shadow(basket[..., 3], strong=0.45) * np.maximum(P.face_mask(n), bed[..., 3])[..., None]), '', tag='basket')
    flake = P.shape([np.array([(-1.5, 0.2), (-0.3, 1.2), (1.4, 0.5), (0.9, -0.9), (-0.7, -1.0)])])
    for i, (a, b, d, c) in enumerate(((-28, 72, 5.2, '#d9cfcd'), (3, 74, 6.4, '#ffb84a'), (31, 72, 5.8, '#d9cfcd'), (-16, -44, 5.5, '#ffb84a'), (44, -45, 6.7, '#ffb84a'))):
        q = P.ink(flake, c)
        q = P.over(q, P.halo(P.ink(flake, '#ff6a1a' if c == '#ffb84a' else '#8a7a78'), 1.0, 1.1))
        p.move(p.moved(q, a, b, 1.0, 40 * i), 'rise', tag='flake', dur=f'{d}s', delay=f'{-1.3 * i - 0.5:.1f}s')
    p.glint((0, 48), 6, ink='#fff6d0', dur='5.6s')
