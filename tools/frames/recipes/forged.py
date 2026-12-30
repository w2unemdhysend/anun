"""One bar of black iron, bent round the picture by hand. Its ends are still hot, and they hold a drop of amber."""
import math

import numpy as np


def coil(c, r0, r1, turns, start, way, n=90):
    """A scroll: from `start` degrees round `c`, closer and closer."""
    s = np.linspace(0, 1, n)
    a = math.radians(start) + way * math.tau * turns * s
    r = r0 + (r1 - r0) * s ** 0.8
    return np.c_[c[0] + np.cos(a) * r, c[1] + np.sin(a) * r]


def bar(k, p, r, mat, turn, uv0=0.0, uv1=1.0, z=3.0):
    """A square rod with broken edges along a flat line. `turn` says how far it is twisted at each point, in quarters."""
    n = len(p)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    side = np.c_[-t[:, 1], t[:, 0], np.zeros(n)]
    ang = np.radians([33, 57, 123, 147, 213, 237, 303, 327])
    a = ang[None] + turn[:, None] * math.pi / 2
    ring = np.c_[p, np.full(n, z)][:, None] + r[:, None, None] * (np.cos(a)[..., None] * side[:, None] + np.sin(a)[..., None] * np.array([0, 0, 1.0]))
    f = [(i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j) for i in range(n - 1) for j in range(8)]
    f += [tuple(range(8))[::-1], tuple((n - 1) * 8 + j for j in range(8))]
    u = np.linspace(uv0, uv1, n)
    return k.mesh(ring.reshape(-1, 3), f, mat, np.c_[np.repeat(u, 8), np.tile(np.arange(8) / 8, n)], sharp=24)


AMBER = (10.5, -58.0)


def build(k):
    from kit import even, rim

    p = rim(4.6, 9, 1200)
    # Clockwise from below, left of the amber, round to its right side.
    i = int(np.argmin(np.hypot(p[:, 0] + 8, p[:, 1] + 54.6)))
    j = int(np.argmin(np.hypot(p[:, 0] - 29, p[:, 1] + 54.6)))
    p = np.vstack([p[i:], p[:j]])
    left = coil((-8, -63.8), 9.2, 3.6, 1.12, 90, -1)[::-1]
    right = coil((29, -63.8), 9.2, 3.6, 1.12, 90, 1)
    line = even(np.vstack([left, p, right]), 1400)
    s = np.linspace(0, 1, 1400)
    rng = np.random.default_rng(5)
    dents = np.interp(s, np.linspace(0, 1, 150), rng.uniform(-1, 1, 150))
    r = 5.3 * np.interp(s, [0, 0.012, 0.075, 0.13, 0.87, 0.925, 0.988, 1], [0.34, 0.33, 0.48, 1, 1, 0.48, 0.33, 0.34]) * (1 + 0.035 * dents)
    # Where it gets thinner it still lies close to the picture, and the scrolls go up with it.
    lift = np.maximum(0, 5.3 - r) * 0.8
    a, b = [int(np.argmin(np.hypot(line[:, 0] - q, line[:, 1] + 54.6))) for q in (-8, 29)]
    lift[:a], lift[b:] = lift[a], lift[b]
    line[:, 1] += lift
    # Twisted cold along the upper edge and down the right side, plain where it bends.
    x, y = line[:, 0], line[:, 1]
    top = (y > 50) & (np.abs(x) < 34)
    side = (x > 50) & (np.abs(y) < 26)
    step = np.where(top | side, 1.0, 0.0)
    step = np.convolve(step, np.ones(40) / 40, 'same')
    turn = np.cumsum(step) / 26
    # Every twist ends on a flat side again.
    for zone in (top, side):
        w = np.where(zone)[0]
        a, b = max(0, w[0] - 40), min(len(s) - 1, w[-1] + 40)
        off = round(turn[b]) - turn[b]
        turn[a:] += np.interp(np.arange(a, len(s)), [a, b], [0, off])
    k.group = 'bar'
    bar(k, line, r, 'iron', turn)
    # Collars where the twist begins and ends, and one that holds each scroll to the bar.
    k.group = 'collars'
    long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    marks = [np.argmin(np.hypot(x - a, y - b)) for a, b in ((-37, 54.6), (37, 54.6), (54.6, 29), (54.6, -29), (-54.6, 0))]
    for m in marks:
        w = np.where(np.abs(long - long[m]) < 2.6)[0]
        bar(k, line[w], np.full(len(w), 6.5), 'iron', np.zeros(len(w)), z=3.2)
        for d in (-1, 1):
            e = np.where(np.abs(long - long[m] - d * 2.6) < 0.75)[0]
            bar(k, line[e], np.full(len(e), 7.1), 'brass', np.zeros(len(e)), z=3.2)
        k.ball('brass', (1.35, 1.35, 1.1), (*line[m], 3.2 + 4.8), sides=16)
    k.group = 'amber'
    q = np.linspace(0, math.tau, 90, endpoint=False)
    # A drop, a little askew, held by four claws of iron.
    o = np.c_[9.4 * np.cos(q) * (1 - 0.13 * np.sin(q)), 10.6 * np.sin(q) - 0.6 * np.cos(2 * q)]
    k.dome(o, 7.5, 'amber', power=2.0, z=4)
    k.last((*AMBER, 0), (0, 0, -7))
    k.group = 'claws'
    k.tube(np.c_[o * 1.05 + AMBER, np.full(90, 4.0)], 1.55, 'iron2', sides=10, closed=True)
    for a in (38, 142, 218, 322):
        c, d = math.cos(math.radians(a)), math.sin(math.radians(a))
        at = np.array([[11.4, 2.5], [10.4, 7.0], [8.0, 10.2], [6.2, 11.0]])
        k.tube([(AMBER[0] + e * c, AMBER[1] + e * 1.12 * d, z) for e, z in at], [2.1, 1.8, 1.25, 0.6], 'iron2', sides=10)

def paint(p):
    import paint as P

    hot = [(0, '#ffc23a'), (0.018, '#f2641c'), (0.045, '#b02c1c'), (0.075, '#5c2a34'), (0.11, '#3f3d4a'), (0.89, '#3f3d4a'), (0.925, '#5c2a34'), (0.955, '#b02c1c'), (0.982, '#f2641c'), (1, '#ffc23a')]
    dark = [(0, '#c8401a'), (0.03, '#7a1a1a'), (0.075, '#2a1620'), (0.11, '#17151f'), (0.89, '#17151f'), (0.925, '#2a1620'), (0.97, '#7a1a1a'), (1, '#c8401a')]
    lit = [(0, '#fffbe0'), (0.045, '#ffc05a'), (0.1, '#b08a90'), (0.13, '#b4b4c8'), (0.87, '#b4b4c8'), (0.9, '#b08a90'), (0.955, '#ffc05a'), (1, '#fffbe0')]
    p.mat('iron', hot, shade=dark, light=lit, line='#0b0910', crease='#0b0910', soft=0.35, gloss=0.3, tight=0.3, bounce='#ff8a2a', depth=0.7)
    p.mat('iron2', '#4a4656', shade='#17141f', light='#c8c4d4', line='#0b0910', soft=0.35, gloss=0.4, tight=0.35, bounce='#ff9a2a')
    p.mat('brass', '#c98a34', shade='#5e2c18', light='#ffe09a', line='#0b0910', soft=0.4, gloss=0.6, tight=0.45)

    n = 1280
    x, y = P.grid(n)
    # Old air and dust in it: clouds that follow the shape of the drop.
    rng = np.random.default_rng(3)
    cloud = P.blur(rng.standard_normal((n, n)), 1.5)
    cloud = P.blur(cloud, 0.8) / np.abs(P.blur(cloud, 0.8)).max()

    def inside(c, a, m, u, v, ao):
        # Light goes through it and comes out on the far side; the near side stays deep.
        far = P.smooth(-0.45, 0.75, m @ np.array([0.5, -0.62, 0.1]))
        c = c + (P.rgb('#ffd65a') - c) * (0.92 * far ** 1.4)[:, None]
        i = np.clip(((u + 0.5) * n).astype(int), 0, n - 1)
        j = np.clip(((0.5 - v) * n).astype(int), 0, n - 1)
        c = c * (1 + 0.22 * cloud[j, i])[:, None]
        rim = P.smooth(0.5, 0.12, m[:, 2])
        return c + (P.rgb('#7a2408') - c) * (0.6 * rim * (1 - far))[:, None], a

    p.mat('amber', '#f0781a', shade='#8a2a0a', light='#ffb84a', line='#2a0c08', soft=1.0, gloss=1.0, tight=0.3, hook=inside)
    p.lay(p.group('bar', outer=1.15, inner=0.4), shadow=0.5)
    p.lay(p.group('collars', outer=1.0, inner=0.4), shadow=0.5)
    gem = p.group('amber', outer=1.05, inner=0.45)
    stone = P.smooth(1.05, 0.9, np.hypot((x - AMBER[0]) / 8.8, (y - AMBER[1]) / 9.9))
    warm = P.halo(P.ink(stone, '#ff9a2a'), 6.5, 1.5, '#ff8a1e')
    p.move(warm * (1 - gem[..., 3:]), 'glow', 'back', tag='warmth', dur='2.2s', low='0.35', coarse=True, quality=60)
    p.lay(gem, shadow=0.5)
    claws = p.group('claws', outer=0.95, inner=0.4)
    p.lay(claws, shadow=0.45)
    # The heat goes back and forth in the ends of the bar.
    ends = p.group('bar', outer=0, inner=0)
    u = np.where(p.d['id'] > 0, p.d['uv'][..., 0].astype(float), 0.5)
    near = P.smooth(0.05, 0.0, np.minimum(u, 1 - u)) * ends[..., 3] * (gem[..., 3] < 0.5) * (claws[..., 3] < 0.5)
    glow = P.over(P.ink(near, '#ffd25a', 0.5), P.halo(P.ink(near, '#ff6a1a'), 2.0, 0.8))
    p.move(glow, 'glow', tag='heat', dur='1.7s', low='0.1', coarse=True, quality=64)
    p.move(P.over(P.ink(stone * (1 - claws[..., 3]) * P.smooth(9, 0, np.hypot(x - AMBER[0] - 2.4, y - AMBER[1] + 3.2)), '#ffe890', 0.42), warm * 0.25 * (1 - claws[..., 3:])), 'glow', tag='lit', dur='2.2s', low='0', coarse=True, quality=64)
    dot = P.ink(P.stroke([(0, 0), (0.01, 0)], 1.9), '#ffe6a0')
    dot = P.over(dot, P.halo(P.ink(dot[..., 3], '#ff6a1a'), 1.4, 2.0))
    for i, (a, b, d) in enumerate(((-6, -52, 4.6), (28, -52, 5.4), (12, -48, 6.3))):
        p.move(p.moved(dot, a, b, 1.05 - 0.15 * i), 'rise', tag='spark', dur=f'{d}s', delay=f'{-1.7 * i - 0.6:.1f}s')
    p.glint((-37, 60), 6, ink='#fff2c8', dur='5.2s')
