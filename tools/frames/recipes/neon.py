"""Two bent glass tubes that do not quite meet, on their holders and cables."""
import numpy as np


def tube(k, line, mat, r=2.5):
    from kit import rounded

    p = rounded(line, 5, n=160, closed=False)
    z = np.full(len(p), 6.0)
    k.tube(np.c_[p, z], r, mat, sides=18)
    # Black ends with a metal ring, where the wire goes in.
    for a, b in ((p[0], p[6]), (p[-1], p[-7])):
        t = (a - b) / np.linalg.norm(a - b)
        k.tube([(*(a + t * s), 6.0) for s in np.linspace(-1.4, 4.4, 6)], r * 1.16, 'cap', sides=18)
        k.tube([(*(a + t * s), 6.0) for s in np.linspace(-1.6, -0.2, 4)], r * 1.36, 'ring', sides=18)
    return p


def build(k):
    from kit import spline

    k.group = 'pink'
    tube(k, [(2, 62), (58, 62), (58, 24), (67, 14), (58, 4), (58, -6)], 'pink', 3.0)
    k.group = 'blue'
    tube(k, [(-58, 2), (-58, -12), (-67, -21), (-58, -30), (-58, -61), (-6, -61)], 'blue', 3.0)
    k.group = 'short'
    tube(k, [(9, -61), (26, -61)], 'blue', 3.0)
    tube(k, [(-30, 62), (-13, 62)], 'pink', 3.0)
    k.group = 'cable'
    for line in ([(58, -10, 3), (60, -20, 2), (55, -28, 1), (59, -36, 2), (56, -43, 1)], [(-58, 6, 3), (-61, 15, 1), (-56, 24, 2), (-59, 33, 1)], [(-9, 62, 3), (-5.5, 66.5, 1), (-2, 62, 3)], [(-2, -61, 3), (1.5, -66, 1), (5, -61, 3)]):
        k.tube(spline(line, 40), 1.0, 'cable', sides=10)


def paint(p):
    import paint as P

    def gas(core, body, rim):
        def hook(c, a, n, u, v, ao):
            # White heat in the middle, colour towards the glass, a hard reflection on top.
            x = np.clip(n[:, 2], 0, 1)
            c = P.ramp([(0, rim), (0.45, body), (0.86, core), (1, '#ffffff')], x)
            spark = P.smooth(0.95, 0.965, n @ np.array([-0.45, 0.55, 0.7]))
            return c + (1 - c) * spark[:, None], a

        return hook

    p.mat('pink', '#ff3b7f', hook=gas('#ffc2d6', '#ff3f86', '#c0125e'), line='#3a0424', lit=False)
    p.mat('blue', '#29d3ff', hook=gas('#d2fbff', '#2cc8ff', '#1465d0'), line='#04183f')
    p.mat('cap', '#2c2636', shade='#120d1a', light='#7a6f90', line='#08050d', soft=0.4, gloss=0.5)
    p.mat('ring', '#c9cede', shade='#5a5f7c', light='#ffffff', line='#08050d', soft=0.3)
    p.mat('cable', '#241e2e', shade='#0f0b16', light='#6a5f80', line='#08050d')
    p.lay(p.group('cable', outer=0.7, inner=0.3), shadow=0.35)
    for g, colour in (('blue', '#1fb4ff'), ('short', '#ff2f78'), ('pink', '#ff2f78')):
        t = p.group(g, outer=0.95, inner=0.4)
        lit = P.over(t, P.over(P.halo(t, 1.7, 0.75, colour), P.halo(t, 4.6, 0.7, colour)))
        if g == 'short':
            # The two short ones have a loose contact: dark glass stays when their light goes.
            lit = P.over(t, sum(P.halo(t * (P.grid(len(t))[1] * m > 0)[..., None], w, 0.7, c) for m, c in ((1, '#ff2f78'), (-1, '#1fb4ff')) for w in (1.7, 4.6)).clip(0, 1))
            p.lay(t * np.array([0.42, 0.34, 0.42, 1]), shadow=0.4)
            p.move(lit, 'buzz', dur='5.5s')
        else:
            p.lay(lit, shadow=0)
