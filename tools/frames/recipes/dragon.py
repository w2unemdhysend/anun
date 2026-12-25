"""A long green dragon wound round the picture: gold belly, crimson mane, one claw over the edge. The most work, and the last but one to earn."""
import math

import numpy as np

HEAD, LEAN, SIZE = np.array([49.5, 42.5, 20.0]), 24, 0.92
TOP = [(7, -4.5), (11, 1), (9.6, 9), (3.6, 13.4), (-2.4, 13.2), (-6.4, 10.0), (-11.4, 8.4), (-15.8, 9.8), (-20.4, 9.2), (-23.4, 6.2), (-23.6, 2.6), (-20.8, 0.9), (-16.4, 1.7), (-11.6, 0.2), (-7.0, -0.4), (-2.4, -2.8), (2.4, -4.8)]
JAW = [(8.4, -3.4), (3.0, -4.6), (-2.6, -4.9), (-8.4, -5.0), (-13.6, -6.0), (-17.8, -4.4), (-20.0, -6.0), (-18.6, -9.6), (-13.0, -11.6), (-5.4, -11.4), (2.4, -11.0), (8.6, -8.4)]
BODY = [(-37, 71, -4), (-52, 66, 2), (-59, 50, 6), (-55, 32, 2), (-62, 12, 5), (-57, -10, 8), (-65, -34, 8), (-54, -57, 8), (-32, -65, 9), (-10, -58, 9), (14, -66, 9), (38, -62, 9), (58, -52, 9), (67, -32, 8), (60, -10, 7), (66, 12, 7), (67, 30, 9), (58, 44, 12)]


def loop(points, n=120):
    from kit import spline

    q = np.array(points, float)
    return spline(np.vstack([q, q[:1]]), n + 1)[:-1, :2]


def build(k):
    from kit import spline, turned, unit

    rng = np.random.default_rng(6)
    line = spline(BODY, 420) * [0.935, 0.93, 1]
    s = np.linspace(0, 1, 420)
    r = np.interp(s, [0, 0.06, 0.2, 0.45, 0.7, 0.9, 1], [0.5, 1.7, 3.9, 6.6, 7.6, 6.9, 6.4])
    r = np.convolve(np.pad(r, 15, 'edge'), np.ones(31) / 31, 'valid')
    cut = 66
    k.group = 'tail'
    k.tube(line[:cut + 6], r[:cut + 6], 'thin', sides=36)
    k.group = 'body'
    k.tube(line[cut:], r[cut:], 'body', sides=56)
    t = unit(np.gradient(line, axis=0))
    out = unit(np.stack([-t[:, 1], t[:, 0], np.zeros(420)], -1)) * -1  # to the right of the way: away from the picture
    # A row of fins along the back.
    for i in list(range(10, 404, 8)):
        k.group = 'tail' if i < cut else 'body'
        q = np.linspace(0, 1, 10)[:, None]
        size = r[i] * 0.95 + 0.8
        root = line[i] + out[i] * r[i] * 0.78 + [0, 0, r[i] * 0.42]
        k.tube(root + out[i] * size * q - t[i] * size * 0.85 * q ** 1.6, size * 0.42 * (1 - q[:, 0]) ** 0.75 + 0.04, 'fin', sides=8, flat=0.5)
    # A flame at the end of the tail.
    k.group = 'tail'
    for w, long in ((-46, 10), (-18, 14), (8, 15.5), (34, 11.5)):
        q = np.linspace(0, 1, 24)
        way = np.stack([np.cos(math.radians(10 + w) - 0.8 * q), np.sin(math.radians(10 + w) - 0.8 * q), np.zeros(24)], -1)
        p = line[3] + np.cumsum(way, 0) / 24 * long
        k.strap(p, 2.7 * np.sin(np.pi * np.clip(0.16 + 0.84 * q, 0, 1)) ** 0.8, 'mane', cup=0.4)
    # Feet that hold the picture's edge.
    def foot(at, turn, size):
        put = lambda q: np.array(at, float) + turned(np.asarray(q, float) * size, 0, 0, turn)
        k.tube(put(spline([(15, -4, -5), (9, 3.4, 1), (2, 1.6, 4)], 24)), np.linspace(4.4, 3.1, 24) * size, 'limb', sides=18)
        k.ball('limb', 3.7 * size, put([(1.2, 1, 4)])[0])
        for w, long in ((-34, 9.4), (-2, 10.6), (30, 9.6), (150, 6.0)):
            a = math.radians(w)
            d = np.array([-math.cos(a), math.sin(a), 0])
            q = np.linspace(0, 1, 18)[:, None]
            p = np.array([0.6, 1, 4]) + d * (long * q) + np.array([0, 0, 1]) * (3.4 * np.sin(q * 2.9))
            k.tube(put(p), (1.9 - 0.5 * np.abs(np.sin(q[:, 0] * 6))) * size, 'limb', sides=14)
            q2 = np.linspace(0, 1, 12)[:, None]
            k.tube(put(p[-1] + d * 5.2 * q2 + np.array([0, -1.4, -3.4]) * q2 ** 2), 1.55 * size * (1 - q2[:, 0]) ** 0.8 + 0.05, 'claw', sides=10)
    k.group = 'feet'
    foot((50, -14, 13), 8, 0.88)
    foot((-45, -46, 14), 226, 0.82)

    # The head from the side, looking down at the picture.
    def put():
        k.last(HEAD, (0, 0, LEAN), (SIZE, SIZE, SIZE))

    at = lambda q: HEAD + turned(np.asarray(q, float) * SIZE, 0, 0, LEAN)
    k.group = 'mane'
    for i in range(17):
        q = i / 16
        a = math.radians(118 - 208 * q)
        root = np.array([6 + 3.6 * math.cos(a), 3.5 + 8.6 * math.sin(a), -3 - 3 * (i % 2)])
        long = (17 + 5 * math.sin(i * 2.1)) * (1 - 0.32 * abs(q - 0.4))
        g = np.linspace(0, 1, 30)
        w = a * 0.62 + 0.55 * np.sin(g * 3.6 + i) * g
        way = np.stack([np.cos(w), np.sin(w), 0.1 * np.ones(30)], -1)
        k.strap(at(root + np.cumsum(way, 0) / 30 * long), SIZE * 3.3 * np.sin(np.pi * np.clip(0.14 + 0.86 * g ** 0.8, 0, 1)) ** 0.9 + 0.04, 'mane', cup=0.45)
    k.group = 'head'
    k.dome(loop(JAW), 4.4, 'jaw', power=2.2, z=-1); put()
    k.dome(loop([(6, -3), (-18, 2.4), (-19.4, -5.6), (-8, -7.4), (5, -8)]), 0.8, 'mouth', z=-2); put()
    k.strap(at(spline([(2, -5.4, 2), (-7, -4.9, 3), (-13, -3.6, 3.4), (-17.4, -4.4, 3)], 40)), SIZE * np.linspace(1.9, 0.5, 40), 'tongue', cup=0.3)
    k.dome(loop(TOP), 7.4, 'skull', power=2.3, middle=(-1, 5), z=0, lift=lambda x, y: 1.9 * np.exp(-((x + 17.5) / 4.4) ** 2 - ((y - 6.4) / 2.8) ** 2) - 1.5 * np.exp(-((x + 10.5) / 4.2) ** 2 - ((y - 4.8) / 2.6) ** 2)); put()
    for x, y, long, m in ((-20.6, 1.9, 5.2, -1), (-16.6, 1.8, 3.0, -1), (-13.4, 0.9, 2.6, -1), (-10.2, 0.3, 2.4, -1), (-7.2, -0.1, 2.1, -1), (-17.8, -5.0, 4.6, 1), (-14.2, -5.8, 2.6, 1), (-11.0, -5.4, 2.3, 1), (-8.0, -5.0, 2.0, 1)):
        q = np.linspace(0, 1, 12)[:, None]
        k.tube(at(np.array([x, y, 4.0]) + np.array([0.9 * q[:, 0] ** 2, m * long * q[:, 0], np.zeros(12)]).T), SIZE * (0.34 * long ** 0.75 * (1 - q[:, 0]) ** 0.7 + 0.03), 'claw', sides=10)
    # Eye under a heavy brow, nostril, cheek fins, ear, two antlers.
    k.ball('eye', 2.5 * SIZE, at((-3.6, 6.7, 6.2)), sides=30)
    k.tube(at(spline([(-8.6, 6.8, 7.2), (-4.6, 9.8, 8.6), (0.6, 10.2, 7.6), (4.2, 8.4, 5)], 30)), SIZE * np.interp(np.linspace(0, 1, 30), [0, 0.4, 1], [0.7, 1.75, 0.5]), 'brow', sides=14)
    k.ball('dark', 1); k.last(at((-19.6, 7.0, 6.4)), (0, 0, LEAN + 24), (1.5, 0.95, 0.9))
    for w, long, y in ((-14, 11.5, 2.0), (-40, 10, -1.6), (12, 11, 5.4)):
        q = np.linspace(0, 1, 22)
        a = np.radians(w + 16 * q)
        k.strap(at(np.array([4.8, y, 6.4]) + np.cumsum(np.stack([np.cos(a), np.sin(a), -0.25 * np.ones(22)], -1), 0) / 22 * long), SIZE * 2.3 * np.sin(np.pi * np.clip(0.2 + 0.8 * q, 0, 1)) ** 0.8, 'fin', cup=0.4)
    for z, lift in ((5, 0), (-5, 2.6)):
        main = spline([(3.6, 11.6 + lift * 0.3, z), (8.0, 18.4 + lift, z), (16, 21.6 + lift, z), (22.5, 27.6 + lift, z)], 50)
        k.tube(at(main), SIZE * 2.0 * (1 - np.linspace(0, 1, 50)) ** 0.62 + 0.05, 'antler', sides=16)
        for j, (dx, dy) in ((17, (0.4, 8.0)), (31, (3.6, -5.2))):
            q = np.linspace(0, 1, 16)[:, None]
            k.tube(at(main[j] + np.array([dx, dy, 0]) * q + np.array([1.2, 0, 0]) * q ** 2), SIZE * 1.25 * (1 - q[:, 0]) ** 0.7 + 0.05, 'antler', sides=12)
    k.group = 'whiskers'
    for pts in ([(-20.5, 4.4, 8), (-26, 8.5, 9), (-25, 17, 8), (-31.5, 21, 7), (-34, 16.6, 6)], [(-18.4, 3.0, 9), (-21, -5, 11), (-15.4, -12.5, 12), (-18.0, -21, 12), (-12.8, -26, 11)]):
        k.tube(at(spline(pts, 90)), SIZE * np.linspace(1.15, 0.22, 90), 'whisker', sides=10)


def paint(p):
    import paint as P

    def cover(c, su, sv, on):
        """Rows of round scales, each lit at its rim."""
        row = np.floor(su)
        fx, fy = su - row, ((sv + 0.5 * (row % 2)) % 1) - 0.5
        d = np.hypot((fx - 0.05) * 0.95, fy * 1.3)
        edge = P.smooth(0.60, 0.74, d) * on
        lip = P.smooth(0.34, 0.56, d) * (1 - P.smooth(0.56, 0.66, d)) * on
        c = c + (P.rgb('#0c4a4a') - c) * (0.62 * edge)[:, None]
        return c + (P.rgb('#d8ff9a') - c) * (0.34 * lip)[:, None]

    def hide(rows):
        def hook(c, a, n, u, v, ao):
            around = (v - 0.5) * 2  # 0 on the inner side, 0.5 towards us
            lum = np.clip(c.mean(1, keepdims=True) / 0.36, 0.3, 1.5)
            belly = P.smooth(0.24, 0.20, np.abs(around - 0.02))
            c = cover(c, u * rows, v * 13, P.smooth(0.2, 0.28, np.abs(around - 0.02)))
            plate = (u * rows) % 1
            gold = np.clip(P.rgb('#ffc24a') * lum * (1.05 - 0.55 * P.smooth(0.72, 0.98, plate) + 0.12 * P.smooth(0.3, 0.0, plate))[:, None], 0, 1)
            line = P.smooth(0.05, 0.02, np.abs(np.abs(around - 0.02) - 0.225))
            c = c + (gold - c) * belly[:, None]
            return c * (1 - 0.6 * line)[:, None], a

        return hook

    def skull(c, a, n, u, v, ao):
        x, y = u * 100, v * 100
        lum = np.clip(c.mean(1, keepdims=True) / 0.36, 0.3, 1.6)
        # Gold lips and a paler muzzle; scales only at the back of the cheek.
        c = cover(c, (x - 0.35 * y) * 0.52, (y + 0.2 * x) * 0.42, P.smooth(-4.5, 0.5, x))
        lip = P.smooth(2.4, 1.2, np.where(x < -14, y - 1.0, y - np.interp(x, [-16, -11, -7, -2, 3], [1.6, 0.3, -0.3, -2.6, -4.6])))
        c = c + (np.clip(P.rgb('#ffc24a') * lum, 0, 1) - c) * (0.92 * lip)[:, None]
        ridge = P.smooth(0.55, 0.25, np.abs(((x + 0.7 * y) * 0.42) % 1 - 0.5) * 2) * P.smooth(5.8, 7.2, y) * P.smooth(-6.0, -7.5, x) * P.smooth(-17, -15.5, x)
        return c + (P.rgb('#0c4a4a') - c) * (0.45 * ridge)[:, None], a

    green = dict(shade='#0c4a52', light='#b4f07a', line='#06181c', soft=0.65, gloss=0.45, tight=0.45, depth=0.7, cool='#1a3a8a', warm='#fff4b0', bounce='#ffb84a')
    p.mat('body', '#23a05a', hook=hide(92), **green)
    p.mat('thin', '#23a05a', hook=hide(24), **green)
    p.mat('limb', '#2aa85e', **green)
    p.mat('skull', '#2cae60', hook=skull, **green)
    p.mat('brow', '#48c46a', **{**green, 'light': '#e0ff9a'})
    p.mat('jaw', '#f4b23e', shade='#a04a20', light='#fff0a0', line='#06181c', soft=0.6, depth=0.6, hook=lambda c, a, n, u, v, ao: (c * (0.78 + 0.22 * P.smooth(0.1, 0.3, np.abs(((u * 100) * 0.34) % 1 - 0.5) * 2))[:, None], a))
    p.mat('mouth', '#6a0c2a', shade='#2c0414', light='#a01c3c', line='#1c0410', quiet=True)
    p.mat('tongue', '#ff5a6e', shade='#b01e4a', light='#ffb0b0', line='#3a0418')
    p.mat('claw', [(0, '#ffe2a0'), (1, '#fffdf2')], shade='#c08a5a', light='#ffffff', line='#06181c', soft=0.4, gloss=0.5, tight=0.3)
    p.mat('mane', [(0, '#a01038'), (0.5, '#e8283c'), (1, '#ff8a3a')], shade='#6a0c34', light='#ffb46a', line='#22040f', soft=0.55, depth=0.7, crease='#6a0c34')
    p.mat('fin', [(0, '#c01c3c'), (1, '#ff7a3a')], shade='#6a0c34', light='#ffc07a', line='#22040f', soft=0.5)
    p.mat('antler', [(0, '#c8843a'), (0.6, '#f4c870'), (1, '#fff4d0')], shade='#7a3a20', light='#fff8dc', line='#1c0a0c', soft=0.5, gloss=0.4)
    p.mat('whisker', '#ffd25a', shade='#c0702a', light='#fff8c8', line='#3a1408', soft=0.4)
    p.mat('eye', '#ffe04a', shade='#ff8a1a', light='#fffbd0', line='#1c0a0c', soft=0.8, gloss=0.6, tight=0.3)
    p.mat('dark', '#1c0a14', lit=True)
    p.quality = 74
    s = lambda g, a=0.5: P.over(g, P.shadow(g[..., 3], strong=a, soft=1.6) * P.face_mask(1280)[..., None])
    p.move(s(p.group('tail', outer=1.1, inner=0.4)), 'sway', tag='tail', pivot=(-52, 32), dur='2.9s', turn='3deg')
    body = p.group('body', outer=1.3, inner=0.4)
    p.move(s(body), '', tag='body')
    p.move(s(p.group('feet', outer=1.1, inner=0.45)), '', tag='feet')
    # Light that runs along the back.
    from line import spline

    q = spline([b[:2] for b in BODY], 420) * [0.935, 0.93]
    x, y = P.grid(1280)
    for i, j in enumerate((110, 170, 230, 290, 350)):
        near = np.exp(-((x - q[j, 0]) ** 2 + (y - q[j, 1]) ** 2) / 13 ** 2)
        p.move(P.ink(near * body[..., 3] * P.smooth(0.42, 0.8, body[..., 1]), '#f4ffb0', 0.8), 'pulse', tag='shine', dur='4.2s', delay=f'{-4.2 + 0.3 * i:.1f}s', coarse=True, quality=55)
    neck = (57, 40)
    p.move(p.group('mane', outer=1.15, inner=0.45), 'sway', tag='mane', pivot=neck, dur='2.3s', turn='3.4deg')
    head = p.group('head', outer=1.2, inner=0.5)
    # A slit in the eye and a spark on it.
    from line import turned as turn2

    e = HEAD[:2] + turn2(np.array([-3.8, 6.5]) * SIZE, LEAN)
    slit = P.stroke([e + turn2(np.array([-0.3, 1.7]), LEAN), e, e + turn2(np.array([0.3, -1.9]), LEAN)], [0.4, 1.5, 0.4])
    head = P.over(P.ink(P.stroke([e + [-0.9, 0.9], e + [-0.89, 0.9]], 0.9), '#ffffff'), P.over(P.ink(slit * head[..., 3], '#2a0814'), head))
    p.move(p.group('whiskers', outer=0.9, inner=0.3), 'sway', tag='whiskers', pivot=(34, 38), dur='1.9s', turn='5deg')
    p.move(s(head, 0.55), 'sway', tag='head', pivot=neck, dur='4.4s', turn='1.6deg')
    dot = P.ink(P.stroke([(0, 0), (0.01, 0)], 2.0), '#fff0b0')
    dot = P.over(dot, P.halo(P.ink(dot[..., 3], '#ff6a1a'), 1.5, 2.0))
    for i, (ax, ay, d) in enumerate(((26, 43, 3.6), (30, 39, 4.4), (23, 41, 5.2))):
        p.move(p.moved(dot, ax, ay, 1.0 - 0.14 * i), 'rise', tag='ember', dur=f'{d}s', delay=f'{-1.3 * i - 0.6:.1f}s')
