"""Rune stones that float on pieces of a golden circle."""
import math

import numpy as np

# Signs of our own, on a field one unit high.
RUNES = [
    [[(0, -1), (0, 1)], [(0, 0.95), (0.62, 0.35), (0, -0.2)], [(0, -0.2), (-0.55, -0.65)]],
    [[(-0.55, -1), (0, 1), (0.55, -1)], [(-0.3, -0.1), (0.3, -0.1)]],
    [[(-0.5, 1), (0.5, 0.35), (-0.5, -0.3), (0.5, -1)]],
    [[(0, -1), (0, 1)], [(-0.6, 0.3), (0, 0.95), (0.6, 0.3)], [(-0.45, -0.5), (0.45, -0.5)]],
    [[(-0.5, -1), (-0.5, 1), (0.5, 0.2), (0.5, -1)]],
]
STONES = [(-51, -46, 16.5, 14, 0, 'a'), (52, 47, 15.5, -12, 1, 'b'), (-58, -3, 11, -10, 2, 'c'), (14, 60, 10.5, 9, 3, 'c'), (-11, -60, 10, 22, 4, 'b')]


def build(k):
    from kit import turned

    for x, y, r, turn, rune, group in STONES:
        k.group = f'stone{group}'
        rng = np.random.default_rng(rune + 3)
        # A slab with chipped corners.
        o = []
        for cx, cy in ((-1, 1.25), (1, 1.25), (1, -1.25), (-1, -1.25)):
            u, v = rng.uniform(0.16, 0.46, 2)
            o += [(cx - math.copysign(u, cx), cy), (cx, cy - math.copysign(v, cy))]
        o = np.array(sorted(o, key=lambda q: math.atan2(q[1], q[0]))) * r * 0.84
        put = lambda q, z: np.c_[turned(np.c_[np.asarray(q, float), np.zeros(len(q))], 0, 0, turn)[:, :2] + [x, y], np.full(len(q), z)]
        k.plate([put(o, 0)[:, :2]], 6.5, 'stone', bevel=1.5, z=8)
        k.plate([put(o * 0.99, 0)[:, :2], put(o * 0.84, 0)[:, :2]], 1.0, 'gold', bevel=0.3, z=11.3)
        k.group = f'rune{group}'
        for line in RUNES[rune]:
            p = np.array(line) * r * 0.56
            k.tube(put(p, 11.6), r * 0.085, 'light', sides=10)
            for q in p:
                k.ball('light', r * 0.085, put([q], 11.6)[0], sides=12)


def paint(p):
    import paint as P

    p.mat('gold', '#f0b03e', shade='#a8561c', light='#fff0a8', line='#1c0c1c', soft=0.4, gloss=0.3)
    p.mat('stone', '#5a4aa6', shade='#2a1f66', light='#a99af0', line='#120a2c', soft=0.35, depth=0.6, bounce='#ffb45a')
    p.mat('light', '#fff2b0', lit=True, line='#ff9a2a')
    # The circle is drawn with light: two broken rings, ticks between them, one ring of dots.
    ring = lambda r, a, b: np.stack([r * np.cos(np.radians(np.linspace(a, b, 80))), r * np.sin(np.radians(np.linspace(a, b, 80)))], -1)
    lines = [P.stroke(ring(r, a, b), w) for r, w, a, b in ((68.5, 1.9, -14, 28), (68.5, 1.9, 62, 88), (68.5, 1.9, 172, 208), (68.5, 1.9, 236, 268), (59, 1.0, -4, 44), (59, 1.0, 186, 244))]
    lines += [P.stroke(np.array([[r * math.cos(math.radians(a)), r * math.sin(math.radians(a))] for r in (61.5, 65.5)]), 0.9) for a in [*range(-4, 30, 6), *range(188, 212, 6)]]
    lines += [P.stroke(ring(63.5, a, a + 0.1), 2.6) for a in (66, 74, 82, 240, 248, 256)]
    line = np.max(lines, 0)
    p.lay(P.ink(P.grown(line, 0.6), '#7a3a08', 0.75), shadow=0)
    p.lay(P.ink(line, '#ffd36a'), shadow=0)
    p.move(P.over(P.ink(line, '#fff4c8'), P.halo(P.ink(line, '#ffae3a'), 2.4, 1.0)), 'glow', tag='light', dur='2.2s', low='0.15', coarse=True)
    for i, g in enumerate('abc'):
        s = p.group(f'stone{g}', outer=1.2, inner=0.4, step=0.8)
        r = p.group(f'rune{g}', outer=0.35, inner=0)
        lit = P.over(P.over(r, P.halo(r, 1.5, 1.1, '#ff9a2a')), s)
        p.move(P.over(lit, P.halo(r, 4.5, 0.55, '#ffae3a')), 'bob', tag='stone', dur=f'{3.4 + i * 0.7:.1f}s', delay=f'{-i * 1.3:.1f}s', far='1.1cqh', turn='0.8deg', pivot=(0, 0))
    for x, y, r, d in ((38, 34, 6, 0), (-44, -24, 6, 1.4), (62, 18, 7, 2.6)):
        p.glint((x, y), r, ink='#ffe9a0', dur='4s', delay=f'{-d}s')
