"""Studs on a strap, safety pins through the picture, a chain with a small heart lock."""
import math

import numpy as np


def loop(k, a, b, r, wire, face, mat='chrome'):
    """One link of a chain from a to b; `face` turns it around its length."""
    from kit import unit

    a, b = np.asarray(a, float), np.asarray(b, float)
    t = unit(b - a)
    side = unit(np.cross(t, [0, 0, 1.0]))
    up = np.cross(side, t)
    w = side * math.cos(face) + up * math.sin(face)
    n = 14
    h = np.linspace(-math.pi / 2, math.pi / 2, n)
    end = b[None] - t * r + (np.cos(h)[:, None] * t + np.sin(h)[:, None] * w) * r
    start = a[None] + t * r + (-np.cos(h)[:, None] * t - np.sin(h)[:, None] * w) * r
    k.tube(np.vstack([end, start]), wire, mat, sides=12, closed=True)


def pin(k, at, turn, scale=1.0):
    """A safety pin along x, point to the right. The lower arm goes through the picture."""
    from kit import spline, turned

    put = lambda p: turned(np.asarray(p, float) * scale, 0, 0, turn) + np.array(at)
    w = 1.05 * scale
    a = np.linspace(0, math.tau * 1.0, 26)
    coil = np.c_[-20.5 - 3.6 * np.sin(a), 0 + 3.6 * np.cos(a), 3 + a * 0.32]
    upper = spline([(20, 3.6, 3), (0, 3.6, 3.4), (-19, 3.6, 3)], 40)
    lower = spline([(-20.5, 3.6, 5), (-12, -0.6, 5), (-6, -3.2, 2.4), (-2, -4.1, -2.4), (9, -4.6, -2.4), (13.5, -4.4, 2), (21, -3.8, 4)], 90)
    k.tube(put(upper), w, 'chrome', sides=14)
    k.tube(put(coil), w, 'chrome', sides=14)
    k.tube(put(lower), np.linspace(1, 0.8, 90) * w, 'chrome', sides=14)
    cap = [(17.5, 5.8), (22, 6.2), (26, 4.4), (27.6, 0.4), (26.4, -4), (22, -6.2), (17.5, -5.6), (18.6, 0)]
    k.plate([np.array([put((x, y, 0))[:2] for x, y in smooth(cap)])], 5.4 * scale, 'cap', bevel=1.5 * scale, z=4.2)
    return put


def smooth(p):
    from kit import spline

    return spline(p, 60, closed=True)[:, :2]


def build(k):
    from kit import even, spline

    # The strap with its studs: down the left side, a little askew.
    k.group = 'strap'
    lean = lambda x, y: (x + (y + 5) * 0.035, y)
    k.plate([np.array([lean(*q) for q in [(-60, -47), (-58.5, -49), (-48.5, -49), (-47, -47), (-47, 28), (-53.5, 35), (-60, 28)]])], 3, 'leather', bevel=0.9, z=2.4)
    for m in (-58.4, -48.6):
        y = np.arange(-45, 26, 4.1)
        for v in y:
            a, b = lean(m, v), lean(m, v + 2.3)
            k.tube([(*a, 4), (*b, 4)], 0.32, 'thread', sides=6)
    for y in (-28, -15, -2, 11):
        k.lathe([(6.1, 0), (6.1, 0.9), (0.9, 5.6), (0, 5.8)], 'stud', 4, sharp=20)
        k.last((*lean(-53.5, y), 3.6), (90, 0, 2 + 0))
        k.objects[-1]['ob'].rotation_euler = (math.pi / 2, math.pi / 4, math.radians(-2))
    k.lathe([(2.2, 0), (2.2, 0.8), (1.6, 1.3), (0, 1.5)], 'stud', 24)
    k.last((*lean(-53.5, 25), 3.6), (90, 0, 0))
    a = np.linspace(0, math.tau, 40, endpoint=False)
    k.tube(np.c_[-54.6 + 4.2 * np.cos(a), -41.5 + 4.2 * np.sin(a), 6 + np.sin(a) * 1.5], 1.0, 'chrome', closed=True)
    k.group = 'pins'
    pin(k, (36, 45, 0), -38, 1.05)
    pin(k, (50.5, -13, 0), 97, 0.8)
    # Chain: hangs from the strap to the right corner by its own weight.
    k.group = 'chain'
    x = np.linspace(-54, 52.5, 200)
    c = 118.0
    y = c * np.cosh((x + 8) / c)
    y += (x + 54) / 106.5 * (12 - (y[-1] - y[0]))
    line = np.c_[x, y - y[0] - 45, np.full(200, 6.5)]
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    count = 23
    q = even(line, count + 1)
    for i in range(count):
        t = (q[i + 1] - q[i]) * 0.24
        loop(k, q[i] - t, q[i + 1] + t, 2.15, 0.78, 0.35 if i % 2 else 1.25)
    low = q[np.argmin(q[:, 1])]
    k.group = 'lock'
    k.tube(spline(np.c_[low[0] + np.array([-3.4, -3.4, -2.7, 0, 2.7, 3.4, 3.4]), low[1] + np.array([-8.5, -4.2, -0.8, 0.9, -0.8, -4.2, -8.5]), np.full(7, 7.5)], 50), 0.95, 'chrome', sides=14)
    n = len(k.objects)
    for m in (-1, 1):
        k.tube(np.array([(m * 3.7, 1.6, 0), (m * 3.0, -1.2, 0), (m * 1.6, -4.6, 0), (m * 0.2, -7.6, 0)]) + [low[0], low[1] - 10.6, 9], [4.2, 4.0, 2.7, 0.9], 'pink', sides=20)
        k.ball('pink', 4.35, (low[0] + m * 3.7, low[1] - 8.7, 9))
    k.blend(4, 'pink', voxel=0.4, smooth=5)
    k.ball('hole', 1)
    k.last((low[0], low[1] - 9.8, 13), (0, 0, 0), (1.35, 1.35, 0.8))
    k.plate([[(low[0] - 0.55, low[1] - 10), (low[0] + 0.55, low[1] - 10), (low[0] + 1.05, low[1] - 13.6), (low[0] - 1.05, low[1] - 13.6)]], 0.6, 'hole', bevel=0.1, z=13)
    (k.folder / 'low.txt').write_text(f'{low[0]} {low[1]}')


def paint(p):
    p.mat('chrome', metal=p.chrome, line='#14121c', crease='#1f1f2e')
    p.mat('cap', metal=p.chrome, line='#14121c', crease='#1f1f2e')
    p.mat('leather', '#2b2229', shade='#120d13', light='#5d4d58', line='#0a070b', soft=0.6)
    p.mat('thread', '#ff5fa8', lit=True, quiet=True)
    p.mat('stud', metal=p.chrome, line='#14121c', crease='#2a2a3c')
    p.mat('pink', '#ff3f92', shade='#a0145e', light='#ff9cc8', line='#3a0826', soft=0.4, gloss=0.8, tight=0.6)
    p.mat('hole', '#3a0826', lit=True, quiet=True)
    p.lay(p.group('strap', outer=1.2, inner=0.6), shadow=0.45)
    p.lay(p.group('chain', outer=0.9, inner=0.5, step=0.8), shadow=0.45)
    p.lay(p.group('pins', outer=1.0, inner=0.55), 'both', shadow=0.45)
    x, y = map(float, (p.folder / 'low.txt').read_text().split())
    p.move(p.group('lock', outer=1.1, inner=0.6), 'swing', pivot=(x, y + 0.5), dur='3.4s', turn='9deg')
