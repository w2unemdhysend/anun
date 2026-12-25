"""Three jellyfish that drift past, clear enough to see through."""
import math

import numpy as np

# Middle of the bell, radius, turn, colours, how long the arms are.
JELLIES = [
    ('one', (57, 44, 6), 20, -5, 'rose', 1.0),
    ('two', (-55, -22, 6), 14, 14, 'aqua', 1.0),
    ('three', (-36, 63, 4), 8, 24, 'gold', 0.9),
]


def build(k):
    from kit import turned

    rng = np.random.default_rng(3)
    for name, at, r, turn, mat, arms in JELLIES:
        put = lambda q: turned(np.asarray(q, float) * r, 0, 0, turn) + np.array(at, float)
        k.group = f'{name}_bell'
        side = [(0.02, 0.98), (0.35, 0.94), (0.68, 0.76), (0.9, 0.45), (1.0, 0.1), (0.97, -0.1), (0.86, -0.17)][::-1]
        t = np.linspace(0, 1, 7)
        q = np.linspace(0, 1, 34)
        prof = np.stack([np.interp(q, t, [s[i] for s in side]) for i in (0, 1)], -1)
        prof = np.array([np.convolve(np.pad(prof[:, i], 3, 'edge'), np.ones(7) / 7, 'valid') for i in (0, 1)]).T
        k.lathe(prof * r, mat, 72, sharp=0)
        k.last(at, (16, 0, turn))
        # The stomach shines through the bell.
        k.group = f'{name}_core'
        k.ball(f'{mat}_core', 1, sides=28)
        k.last(put((0, 0.44, 0.1)), (16, 0, turn), (r * 0.46, r * 0.27, r * 0.3))
        # Frilled arms in the middle, threads round the rim.
        k.group = f'{name}_arms'
        s = np.linspace(0, 1, 90)
        for i, x in enumerate((-0.36, -0.1, 0.16, 0.42)):
            long = (2.5, 3.1, 2.8, 2.2)[i] * arms
            w = 0.16 * np.sin(s * (7.5 + i) + i * 1.7) * s ** 0.7
            line = np.stack([x + w + 0.12 * (i - 1.5) * s, 0.12 - long * s, 0.12 * np.cos(s * 9 + i)], -1)
            k.strap(put(line), r * 0.13 * np.interp(s, [0, 0.1, 0.5, 1], [0.6, 1, 0.8, 0.08]), f'{mat}_arm', wave=0.9, waves=9 * arms, cup=0.1, across=9)
        for i, x in enumerate(np.linspace(-0.86, 0.86, 9)):
            long = rng.uniform(2.1, 3.5) * arms
            w = 0.11 * np.sin(s * rng.uniform(6, 9) + i) * s
            line = np.stack([x * (1 - 0.1 * s) + w, -0.12 + 0.05 * math.cos(x * 3) - long * s, np.full(90, -0.3 + 0.6 * (i % 2))], -1)
            k.tube(put(line), r * np.linspace(0.026, 0.01, 90), f'{mat}_thread', sides=6)


def paint(p):
    import paint as P

    def bell(lo, hi, spot):
        def hook(c, a, n, u, v, ao):
            # The edge is dense, the middle lets the picture through; ribs run down, freckles near the rim.
            face = np.clip(n[:, 2], 0, 1)
            rib = np.exp(-((((v * 16) % 1) - 0.5) / 0.09) ** 2) * P.smooth(1.0, 0.55, u)
            fleck = (np.sin(v * math.tau * 16) * np.sin(u * 40) > 0.55) & (u > 0.18) & (u < 0.5)
            c = c + (P.rgb(hi) - c) * np.clip(0.55 * rib + 0.75 * (1 - face) ** 1.6, 0, 1)[:, None]
            c = np.where(fleck[:, None], P.rgb(spot), c)
            rim = P.smooth(0.16, 0.05, u)
            return c + (P.rgb(hi) - c) * (rim * 0.7)[:, None], np.clip(0.42 + 0.5 * (1 - face) ** 1.3 + 0.2 * rib + 0.3 * rim + 0.3 * fleck, 0, 0.94)

        return hook

    for m, base, shade, light, line, spot, arm in (
        ('rose', '#e65ad0', '#6a2ab8', '#ffc4f4', '#2c0f58', '#fff0a8', '#ff8ad8'),
        ('aqua', '#35b8f0', '#1f4ac0', '#b4fbff', '#0c1f58', '#ffffff', '#7ae4ff'),
        ('gold', '#ffa45a', '#c03a7a', '#ffe8b0', '#4a1038', '#fff8d8', '#ffc88a'),
    ):
        p.mat(m, base, shade=shade, light=light, line=line, soft=0.8, gloss=0.8, tight=0.6, depth=0.2, hook=bell(base, light, spot))
        p.mat(f'{m}_core', arm, shade=base, light='#ffffff', line=base, soft=1.0, hook=lambda c, a, n, u, v, ao: (c, a * (0.35 + 0.5 * np.clip(n[:, 1] * -0.8 + 0.4, 0, 1))))
        p.mat(f'{m}_arm', arm, shade=base, light=light, line=line, soft=0.8, depth=0.3, crease=shade, hook=lambda c, a, n, u, v, ao: (c, a * np.interp(u, [0, 0.5, 1], [0.92, 0.8, 0.35])))
        p.mat(f'{m}_thread', light, lit=True, quiet=True, line=base, hook=lambda c, a, n, u, v, ao: (c, a * np.interp(u, [0, 0.6, 1], [0.9, 0.7, 0.2])))
    p.quality = 74
    all_ = []
    parts = {}
    for name, at, r, *_ in JELLIES:
        arms = p.group(f'{name}_arms', outer=0.7, inner=0.25)
        bell_ = P.over(p.group(f'{name}_core', outer=0, inner=0), p.group(f'{name}_bell', outer=1.05, inner=0))
        parts[name] = (arms, bell_)
        all_.append(P.over(bell_, arms))
    glow = P.halo(P.over(all_[0], P.over(all_[1], all_[2])), 5.5, 0.6)
    p.move(glow, 'glow', tag='light', dur='2.8s', low='0.4', coarse=True, quality=60)
    for (name, at, r, *_), d in zip(JELLIES, (4.6, 3.7, 3.1)):
        arms, bell_ = parts[name]
        s = P.shadow(P.over(bell_, arms)[..., 3], strong=0.22, soft=1.6) * P.face_mask(1280, -1.5)[..., None]
        p.move(P.over(arms, s), 'sway', tag=f'{name}-arms', pivot=at[:2], dur=f'{d * 1.15:.1f}s', turn='4deg')
        p.move(bell_, 'bob', tag=name, pivot=at[:2], dur=f'{d}s', far='0.7cqh', turn='1.6deg')
    bead = P.ringed(P.ink(P.stroke([(0, 0), (0.01, 0)], 2.6), '#d8fbff', 0.75), 0.6, '#1f4ac0')
    for i, (x, y, d) in enumerate(((-62, -46, 5.6), (30, 58, 6.8), (66, -18, 6.2))):
        p.move(p.moved(bead, x, y, 1.1 - 0.2 * i), 'rise', tag='air', dur=f'{d}s', delay=f'{-2.1 * i - 0.5:.1f}s')
