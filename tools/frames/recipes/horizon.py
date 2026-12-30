"""Two halves of an iron ring that amber has broken apart. It grows out of both cracks, and splinters of it hang in the air."""
import math

import numpy as np

# Root x and y, degrees from straight up (to the right is less than zero), length, thickness, height over the picture.
UPPER = [(-45, 45, 45, 27, 5.2, 7), (-50, 38, 72, 17, 3.8, 5), (-38, 50, 14, 19, 4.0, 5), (-42, 47, 30, 15, 3.0, 10), (-48, 42, 60, 12, 2.5, 9), (-30, 52, -8, 10, 2.6, 4), (-52, 29, 96, 9, 2.4, 4)]
LOWER = [(45, -45, 226, 24, 5.0, 7), (50, -38, 252, 16, 3.7, 5), (38, -50, 196, 17, 3.9, 5), (47, -42, 238, 12, 2.7, 10), (31, -52, 172, 9, 2.4, 4)]


def crystal(k, x, y, turn, long, r, z, mat='amber'):
    """Six sides and a slanted point."""
    k.lathe([(0.02, -long * 0.3), (r * 0.72, -long * 0.3), (r, long * 0.5), (r * 0.86, long * 0.72), (0.02, long)], mat, 6, sharp=20)
    k.last((x, y, z), (-14, 20 + x * 3, turn))


def build(k):
    from kit import even, outward, rim

    def half(line, side):
        # The line runs clockwise; it is opened at the crack.
        w = np.where((line[:, 0] + line[:, 1]) * side > 7)[0]
        cut = np.where(np.diff(w) > 1)[0]
        return line[np.r_[w[cut[0] + 1:], w[:cut[0] + 1]] if len(cut) else w]

    for name, side in (('upper', 1), ('lower', -1)):
        p = even(half(rim(5.2, 9, 1200), side), 420)
        # The inner edge follows the picture by itself: moved inwards, the bend of the outer one would cross over itself.
        b = even(half(rim(-0.4, 4, 1200), side), 420)
        s = np.linspace(0, 1, 420)
        out = outward(p, closed=False)
        k.group = name
        # A flat plate, broken off at both ends. In the middle of each side its edge is drawn out into a low point.
        far = np.full(420, 4.6)
        for along in (p[:, 0], p[:, 1]):
            d = np.abs(along) / 19
            far += np.where((d < 1) & (np.abs(p).max(1) - np.abs(along) > 5), 7.0 * (1 - d) ** 2.1, 0)
        jag = np.array([[0, -5.4], [2.6, -2.2], [0.4, 0.6], [3.4, 3.4]])
        a = p + out * far[:, None]
        t0, t1 = p[0] - p[1], p[-1] - p[-2]
        t0, t1 = t0 / np.linalg.norm(t0), t1 / np.linalg.norm(t1)
        start = np.array([p[0] + t0 * e + out[0] * o for e, o in jag])
        end = np.array([p[-1] + t1 * (3 - e) + out[-1] * o for e, o in jag[::-1]])
        k.plate([np.vstack([start, a[6:-6], end, b[6:-6][::-1]])], 7.0, 'iron', bevel=1.1, z=3.2, steps=3)
        # A second plate on it, narrower, with a rail along the inner side.
        mid = 0.62 * (far - 4.6)
        k.plate([np.vstack([(p + out * (1.9 + mid)[:, None])[16:-16], (p - out * 1.9)[16:-16][::-1]])], 2.4, 'iron', bevel=0.7, z=7.2, steps=3)
        k.tube(np.c_[(p - out * 3.7)[10:-10], np.full(400, 7.0)], 1.25, 'rail', sides=10)
        for at in (27, -27):
            for along, across in ((p[:, 0], p[:, 1]), (p[:, 1], p[:, 0])):
                i = int(np.argmin(np.where(np.abs(across) > 50, np.abs(along - at), 99)))
                if 20 < i < 400 and abs(along[i] - at) < 1:
                    k.ball('rail', (1.7, 1.7, 1.3), (*p[i], 8.4), sides=16)
        # Bands that hold both plates together.
        for along, across in ((p[:, 0], p[:, 1]), (p[:, 1], p[:, 0])):
            for at in (20, -20):
                i = int(np.argmin(np.where(np.abs(across) > 50, np.abs(along - at), 99)))
                if 20 < i < 400 and abs(along[i] - at) < 1:
                    q, o, t = p[i], out[i], np.array([out[i][1], -out[i][0]])
                    k.plate([[q + o * 6.2 - t * 1.5, q + o * 6.2 + t * 1.5, q - o * 5.4 + t * 1.5, q - o * 5.4 - t * 1.5]], 3.0, 'brass', bevel=0.7, z=8.0)
    k.group = 'glass'
    for c in UPPER + LOWER:
        crystal(k, *c)
    k.group = 'splinter'
    crystal(k, 0, 0, 24, 8.5, 3.0, 6)
    k.group = 'chip'
    crystal(k, 0, 0, -32, 5.2, 2.0, 6)


def paint(p):
    import paint as P

    n = 1280
    x, y = P.grid(n)
    rng = np.random.default_rng(11)
    rough = P.blur(rng.standard_normal((n, n)), 0.55)
    rough /= np.abs(rough).max()

    p.mat('iron', '#46424f', shade='#1a1822', light='#a9a6ba', line='#0b0910', soft=0.4, gloss=0.25, tight=0.2, bounce='#ff8a2a', depth=0.8)
    p.mat('rail', '#5a5666', shade='#201c28', light='#d2cede', line='#0b0910', soft=0.35, gloss=0.4, tight=0.35, bounce='#ff8a2a')

    p.mat('brass', '#b87c30', shade='#54281a', light='#ffdc92', line='#0b0910', soft=0.4, gloss=0.5, tight=0.4)

    def inside(c, a, m, u, v, ao):
        # Dark at the root, light in the point, and every other side lets more of it through.
        k = np.clip(u, 0, 1)
        c = c + (P.rgb('#ffe88a') - c) * (0.75 * P.smooth(0.35, 1.0, k))[:, None]
        side = 0.5 + 0.5 * np.cos(v * math.tau * 3 + 0.6)
        return c * (0.82 + 0.3 * side)[:, None], a

    p.mat('amber', '#ff8a1a', shade='#a8380c', light='#ffc45a', line='#3a1006', crease='#8a2c0a', soft=0.3, gloss=0.75, tight=0.3, hook=inside)
    glass = p.group('glass', outer=1.0, inner=0.4)
    burst = P.halo(glass, 7.0, 1.5, '#ff8a1e')
    p.move(burst, 'glow', 'back', tag='burst', dur='2.6s', low='0.35', coarse=True, quality=58)
    for g, turn in (('upper', '0.5deg'), ('lower', '-0.5deg')):
        q = p.group(g, outer=1.15, inner=0.45)
        grain = 1 + 0.16 * rough
        q = np.concatenate([np.clip(q[..., :3] * grain[..., None], 0, 1) * (q[..., 3:] > 0), q[..., 3:]], -1)
        q[..., :3] = np.minimum(q[..., :3], q[..., 3:])
        # The light of the amber falls on the broken ends.
        near = P.smooth(34, 6, np.hypot(np.abs(x) - 45, np.abs(y) - 45)) * (x * y < 0)
        q[..., :3] += (P.rgb('#ff9a3a') * q[..., 3:] - q[..., :3]) * (0.42 * near * q[..., :3].mean(-1))[..., None] * 1.5
        q[..., :3] = np.clip(q[..., :3], 0, q[..., 3:])
        p.lay(q, shadow=0.55)
    p.lay(glass, shadow=0.55)
    veins = P.ink(glass[..., 3] * P.smooth(0.55, 0.9, glass[..., :3].mean(-1)), '#fff2b8', 0.7)
    p.move(P.over(veins, burst * 0.35), 'glow', tag='lit', dur='2.6s', low='0', coarse=True, quality=60)
    a, b = p.group('splinter', outer=0.95, inner=0.35), p.group('chip', outer=0.9, inner=0.35)
    for i, (g, at, s, turn, d) in enumerate(((a, (-66, 44), 1.0, 40, 3.4), (b, (-30, 71), 1.1, -10, 2.7), (a, (66, -34), 0.8, 190, 3.0), (b, (30, -69), 1.0, 160, 3.7), (b, (-70, 60), 0.8, 30, 2.3))):
        q = p.moved(g, *at, s, turn)
        q = P.over(q, P.halo(q, 2.4, 0.8, '#ff8a1e'))
        p.move(q, 'bob', tag='chip', pivot=at, dur=f'{d}s', delay=f'{-0.7 * i:.1f}s', far='1.3cqh', turn='7deg')
    p.glint((-60, 61), 8, ink='#fff2c8', dur='4.8s')
    p.glint((60, -57), 6, ink='#fff2c8', dur='4.8s', delay='-2.3s')
