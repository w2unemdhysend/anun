"""An orbit thrown round the picture: a comet runs on it in front, a ringed planet hangs behind."""
import math

import numpy as np

TILT = -24
A, B = 71, 24


def orbit(a):
    """Angle 0 is on the right, positive angles run behind the picture."""
    from kit import turned

    a = np.asarray(a, float)
    return turned(np.stack([A * np.cos(a), B * np.sin(a), -9 * np.sin(a) + 4], -1), 0, 0, TILT) + [0, -23, 0]


def build(k):
    from kit import turned

    k.group = 'path'
    # The line is broken: dashes that get shorter with distance from the comet.
    for a, b, r in ((-0.55, 0.06, 0.95), (0.16, 0.42, 0.85), (0.5, 0.68, 0.8), (0.78, 0.9, 0.75), (2.35, 2.6, 0.7), (2.7, 3.0, 0.8), (3.08, 3.3, 0.85)):
        k.tube(orbit(np.linspace(a, b, 40)), r, 'path', sides=10)
    k.group = 'tail'
    q = np.linspace(-2.2, -0.62, 120)
    s = np.linspace(0, 1, 120)
    line = orbit(q)
    for j, (mat, fat, late) in enumerate((('far', 7.8, 0.0), ('mid', 5.0, 0.22), ('near', 2.6, 0.46))):
        m = int(late * 119)
        # The tail widens away from the head and frays into three points.
        w = fat * np.sin(np.linspace(0.02, 1, 120 - m) * math.pi * 0.62) ** 1.2
        k.tube(line[::-1][: 120 - m] + [0, 0, j * 2.0], w[::-1] * 0.94, mat, sides=18, flat=0.4)
    for off, a, b, fat in ((7.0, -2.12, -1.1, 1.7), (-6.4, -2.0, -0.95, 1.5)):
        q2 = np.linspace(a, b, 50)
        t = orbit(q2)
        nrm = np.gradient(t, axis=0)
        nrm = np.stack([-nrm[:, 1], nrm[:, 0]], -1)
        nrm /= np.linalg.norm(nrm, axis=1)[:, None]
        k.tube(t + np.c_[nrm, np.zeros(50)] * (off * np.linspace(1, 0.45, 50))[:, None], fat * np.sin(np.linspace(0.03, 0.97, 50) * math.pi) ** 0.8, 'mid', sides=10)
    k.group = 'head'
    c = orbit(-0.58)
    k.ball('rock', 1); k.last(c + [0, 0, 6], (12, 0, 20), (8.6, 7.6, 7.8))
    for dx, dy, r in ((-2.6, 2.6, 2.1), (2.8, -1.0, 1.7), (-1.8, -3.4, 1.4), (3.0, 3.8, 1.1)):
        k.lathe([(r * 1.25, 0), (r, 0.7), (r * 0.8, 0.1), (0.05, -0.5)], 'pit', 20, sharp=0)
        d = np.array([dx / 8.6, dy / 7.6, 0])
        d[2] = math.sqrt(max(0.05, 1 - d[0] ** 2 - d[1] ** 2))
        k.last(c + [0, 0, 6] + d * [8.2, 7.2, 7.5], (90 - 40 * d[1], 40 * d[0], 0))
    k.group = 'planet'
    at = np.array([-46.0, 53.0, 0])
    k.ball('planet', 12.5, at, sides=40)
    a = np.linspace(0, math.tau, 90, endpoint=False)
    for r0, r1, m in ((16.5, 19.5, 'ring'), (20.3, 22.4, 'ring2')):
        v = np.vstack([turned(np.c_[np.cos(a) * r, np.zeros(90), np.sin(a) * r], 20, 0, 22) for r in (r0, r1)]) + at
        k.mesh(v, [(i, (i + 1) % 90, 90 + (i + 1) % 90, 90 + i) for i in range(90)], m, sharp=0)


def paint(p):
    import paint as P

    def bands(c, a, n, u, v, ao):
        import numpy as np

        y = n[:, 1] * 0.93 - n[:, 0] * 0.36
        k = P.smooth(0.0, 0.06, np.sin(y * 9.5 + 0.8 + 0.25 * np.sin(n[:, 0] * 5))) * 0.55
        return c + (c * P.rgb('#ffdf9a') - c) * k[:, None] * -0.6 + (P.rgb('#ffb7a0') - c) * (k * 0.35)[:, None], a

    fade = lambda lo: lambda c, a, n, u, v, ao: (c, a * np.interp(u, [0, 0.45, 1], [0.95, 0.85, lo]))
    p.mat('path', '#ffe0a0', shade='#c98a5a', light='#fff6d8', line='#241a5a', soft=0.4)
    p.mat('far', [(0, '#6a8cff'), (1, '#8a4cff')], shade='#4a3ad0', light='#a8c4ff', line='#1d1452', soft=0.8, depth=0, hook=fade(0.55))
    p.mat('mid', [(0, '#7fe0ff'), (1, '#6a9cff')], shade='#4a7cf0', light='#c8f4ff', line='#1d1452', soft=0.8, depth=0, hook=fade(0.7), quiet=True)
    p.mat('near', '#e8fcff', shade='#9adcff', light='#ffffff', line='#1d1452', soft=0.8, depth=0, quiet=True)
    p.mat('rock', '#ffb65c', shade='#c2435a', light='#fff0b0', line='#3a0f2e', soft=0.5, bounce='#7fd0ff')
    p.mat('pit', '#e08048', shade='#93305a', light='#ffd890', line='#8a2a4a', quiet=True, soft=0.5)
    p.mat('planet', '#ff8a6a', shade='#7a2a86', light='#ffd9a0', line='#2a0f42', soft=0.7, hook=bands, gloss=0.25, tight=0.3)
    p.mat('ring', '#ffe2a8', shade='#c98a6a', light='#fff6d8', line='#2a0f42')
    p.mat('ring2', '#d8a0e8', shade='#8a5ab0', light='#f4d8ff', line='#2a0f42')
    path = p.group('path', outer=0.7, inner=0)
    z = p.d['z']
    front = P.cv2.dilate(np.where(p.d['id'] > 0, z, -1e4).astype(np.float32), P.disk(9)) > 2.5
    p.lay(path, 'back')
    p.lay(path * (front * 1.0)[..., None], shadow=0.35)
    tail = p.group('tail', outer=1.0, inner=0)
    p.lay(P.over(tail, P.halo(tail, 3.4, 0.35, '#5a7cff')), shadow=0.35)
    head = p.group('head', outer=1.15, inner=0.4)
    p.lay(P.over(head, P.halo(head, 3.0, 0.8, '#ffb060')), shadow=0)
    p.move(p.group('planet', outer=1.2, inner=0.5), 'bob', tag='planet', pivot=(-46, 53), dur='4.4s', far='1cqh', turn='3deg')
    for x, y, r, d in ((52, 58, 9, 0), (-60, -46, 7, 1.5), (36, 66, 5, 2.7)):
        p.glint((x, y), r, ink='#fff3c0', dur='4.2s', delay=f'{-d}s')
