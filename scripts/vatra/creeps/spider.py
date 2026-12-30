"""The pale spinner: long legs, a swollen belly with something dim in it."""
import math

import numpy as np

import hides
import plates as P
from plates import PI, ball, cast, curve, join, lerp, less, limb, soft, spun, step, swept, unit
from skin import REST, Creep, chained, down, half, spot

PALE = (0.66, 0.555, 0.425)
DUSK = (0.052, 0.033, 0.023)


def tube(points, radius, flat=1.0, tips=(0, 0), up=None, bow=0.0):
    """A tube around straight links, thickest where `radius` says; the corners are rounded a little."""
    return swept(points, radius, flat, up=(0, 0, 1) if up is None else up, tips=tips)


def bones(points, round_=0.10):
    """A line of straight links whose corners are soft: t runs evenly with the length."""
    p = np.asarray(points, float)
    d = np.concatenate([[0], np.cumsum(np.sqrt((np.diff(p, axis=0) ** 2).sum(1)))])
    all_ = d[-1]

    def at(x):
        x = np.clip(x, 0, all_)
        return np.stack([np.interp(x, d, p[:, k]) for k in range(3)], -1)

    def f(t):
        x = np.asarray(t, float) * all_
        w = round_ * all_ * 0.5
        w = np.minimum(w, np.minimum(x, all_ - x) + 1e-6)
        return (at(x - w) + 2 * at(x - w * 0.5) + 2 * at(x) + 2 * at(x + w * 0.5) + at(x + w)) / 8
    return f, d[1:-1] / all_


def legs(f):
    rest = REST['spider']
    lines = []
    for i in range(8):
        p = [spot(rest['at'][f'l{i + 1}{q}']) for q in 'abcd'] + [spot(rest['tips'][f'l{i + 1}'])]
        hip = p[0]
        out = unit(np.array([p[-1][0] - hip[0], p[-1][1] - hip[1], 0.0]))
        # It begins under the breast, and the claw bends down.
        start = hip - out * 0.045 + np.array([0, 0, 0.012])
        lines.append((start, p, out))
    cuts = None

    # One leg is thick where it lifts, thin where it only stands, with a knot at each joint.
    def radius(k, cuts):
        c0, c1, c2, c3 = cuts
        rows = [(0, 0.030), (c0, 0.041), (lerp(c0, c1, 0.16), 0.034), (lerp(c0, c1, 0.48), 0.039), (lerp(c0, c1, 0.86), 0.027), (c1 - 0.010, 0.031), (c1 + 0.022, 0.034), (lerp(c1, c2, 0.20), 0.0265), (lerp(c1, c2, 0.62), 0.0265), (lerp(c1, c2, 0.93), 0.0185),
                (c2, 0.0215), (lerp(c2, c3, 0.14), 0.0165), (lerp(c2, c3, 0.90), 0.0120), (c3, 0.0142), (lerp(c3, 1, 0.3), 0.0105), (lerp(c3, 1, 0.85), 0.0072), (1, 0.0022)]
        r = soft(*rows)
        return lambda t: r(t) * k

    def dress(d):
        c0, c1, c2, c3 = f.cuts
        v = d.v
        # Dusky towards every joint and at the end, pale between them.
        ring = step(0.030, 0.006, np.abs(v - c1)) + step(0.028, 0.004, np.abs(v - c2)) + step(0.022, 0.004, np.abs(v - c3)) + step(c3 - 0.02, 1, v) * 0.8 + step(c0 + 0.05, c0 - 0.02, v) * 0.7
        band = step(0.045, 0.030, np.abs(v - lerp(c0, c1, 0.55))) + step(0.036, 0.024, np.abs(v - lerp(c1, c2, 0.45)))
        d.lay('chitin', colour=PALE, dark=DUSK, rings=np.clip(ring + 0.42 * band * (0.7 + 0.5 * P.noise(d.at, 0.02, 7, 2)), 0, 1), rough=0.40, old=0.45)
        # Thin furrows run along it, and it is notched at the joints.
        d.h += 0.0008 * np.sin(2 * PI * d.u * 7) * step(0.03, 0.06, np.abs(v - c1))
        for c, w in ((c0, 0.007), (c1 - 0.004, 0.0060), (c1 + 0.046, 0.005), (c2, 0.0055), (c3, 0.005)):
            d.h -= np.exp(-((v - c) / w) ** 2) * 0.0042
        d.h += P.noise(d.at, 0.008, 9, 2) * 0.0007
        # Sockets of the hairs, and a few dusky specks.
        q = P.noise(np.stack([d.u * 0.24, d.t, d.u * 0], -1), 0.011, 19, 1)
        d.h += step(0.55, 0.95, q) * 0.0012
        d.lay('chitin', step(0.62, 0.98, q) * 0.6, colour=DUSK, dark=DUSK, old=0)

    shapes = []
    for i, (start, p, out) in enumerate(lines):
        line, cut = bones([start, *p], 0.085)
        cuts = [cut[0], cut[1], cut[2], cut[3]]
        if i == 0:
            f.cuts = cuts
        side = unit(np.cross(out, np.array([0, 0, 1.0])))
        k = np.linalg.norm(p[1] - p[0]) / 0.672
        shapes.append((line, cuts, side * (1 if i < 4 else -1), radius(k, cuts), out))
    # All the legs share the lines of the first one: their joints lie at the same v.
    c = f.cuts
    even = lambda n, a, b: list(np.linspace(a, b, n, endpoint=False))
    near = [0.0, c[0] * 0.55, c[0], *even(4, lerp(c[0], c[1], 0.12), c[1] - 0.040), c[1] - 0.036, c[1] - 0.012, c[1] + 0.012, c[1] + 0.036, *even(3, lerp(c[1], c[2], 0.24), c[2] - 0.032), c[2] - 0.030, c[2], c[2] + 0.030, *even(2, lerp(c[2], c[3], 0.40), c[3] - 0.02), c[3] - 0.018, c[3] + 0.018, lerp(c[3], 1, 0.6), 1.0]
    low = [0.0, c[0], lerp(c[0], c[1], 0.5), c[1] - 0.018, c[1] + 0.022, c[2], c[3], 1.0]
    names = [f'l1{q}' for q in 'abcd']
    skin = down(names, c[1:], (0.036, 0.030, 0.018))

    def shape(i):
        line, cuts, side, r, out = shapes[i]
        return swept(line, r, 0.92, up=side)
    swap = lambda i: {f'l1{q}': f'l{i + 1}{q}' for q in 'abcd'}
    f.put(skin, shape(0), dress, also=[(shape(i), swap(i)) for i in range(1, 8)], vs=(near, low), us=(np.linspace(0, 1, 8), np.linspace(0, 1, 5)), closed=True, share=1.45, squeeze=0.60, lit=1)

    # Bristles: bands of hairs over, before and behind each leg, cut out of the picture.
    def hairs(seed, n, lean):
        def dress(d):
            d.lay('bristle', colour=(0.085, 0.056, 0.038), tip=(0.36, 0.27, 0.18))
            hides.fringe(d, n, (0.35, 1.0), lean, 0.0019, seed, ends=0.03)
        return dress

    def band(i, turn, a, b, wide):
        line, cuts, side, r, out = shapes[i]

        def g(u, v):
            t = lerp(a, b, v)
            p = line(t)
            e = 2e-3
            way = unit(line(np.clip(t + e, 0, 1)) - line(np.clip(t - e, 0, 1)))
            over = unit(np.cross(way, np.broadcast_to(side, way.shape)))
            over = over * np.sign((over * np.array([0, 0, 1.0]) + over * out * 0.4).sum(-1, keepdims=True).mean())
            n = over * math.cos(turn) + np.broadcast_to(side, way.shape) * math.sin(turn)
            w = wide(v)
            return p + n * (r(t) * 0.55 + u * w)[..., None]
        g.face = side * math.cos(turn) - np.array([0, 0, 1.0]) * math.sin(turn)
        return g
    wide = lambda k: (lambda v: 0.012 + k * soft((0, 0.5), (0.3, 1.0), (0.75, 0.8), (1, 0.25))(v))
    for turn, a, b, k, n, seed in ((0.0, c[0] + 0.02, c[3] + 0.03, 0.062, 74, 11), (2.15, c[0] + 0.06, c[3] + 0.02, 0.050, 66, 12), (-2.15, c[0] + 0.06, c[3] + 0.02, 0.050, 66, 13)):
        lines_ = lambda q: [np.clip((x - a) / (b - a), 0, 1) for x in q if a < x < b]
        vs = ([0.0, *lines_(near[3:-2:2]), 1.0], [0.0, *lines_([c[1], c[2]]), 1.0])
        sk = lambda p, u, v, a=a, b=b: skin[1](p, u, lerp(a, b, v))
        f.put((names, sk), band(0, turn, a, b, wide(k)), hairs(seed, n, 0.55), also=[(band(i, turn, a, b, wide(k)), swap(i)) for i in range(1, 8)], vs=vs, us=[0, 1], face=band(0, turn, a, b, wide(k)).face, share=1.3, squeeze=0.55, airy=True, small=turn != 0.0)
    # Two claws at each end.
    tips = []
    for i in range(8):
        tip = spot(rest['tips'][f'l{i + 1}'])
        out = lines[i][2]
        for s in (-1, 1):
            tips.append((i, tip, out, s))

    def claw(i, tip, out, s):
        side = np.cross(out, np.array([0, 0, 1.0])) * s
        a = tip + np.array([0, 0, 0.022]) - out * 0.004
        return swept([a, a + out * 0.018 + side * 0.008 - np.array([0, 0, 0.008]), a + out * 0.026 + side * 0.012 - np.array([0, 0, 0.030])], soft((0, 0.0052), (0.6, 0.0036), (1, 0.0006)), up=side)
    first, *others = tips
    f.put('l1d', claw(*first), lambda d: d.lay('chitin', colour=DUSK, dark=(0.012, 0.009, 0.007), rough=0.3), also=[(claw(*q), {'l1d': f'l{q[0] + 1}d'}) for q in others], us=np.linspace(0, 1, 4), vs=[0, 0.5, 1], closed=True, small=True, share=0.8, lit=1)


def body(f):
    rest = REST['spider']['at']

    # The breast: broad behind, a raised head with a furrow around it in front.
    def breast(p):
        t = ball(p, (0, -0.130, 0.505), (0.150, 0.165, 0.070))
        t = join(t, ball(p, (0, -0.275, 0.532), (0.088, 0.112, 0.068)), 0.055)
        t = join(t, ball(p, (0, -0.075, 0.500), (0.120, 0.120, 0.060)), 0.04)
        for s in (-1, 1):
            for i, (hip, _, _) in enumerate(_LEGS):
                t = join(t, ball(p, (s * hip[0] * 1.05, -hip[1], 0.474), 0.040), 0.030)
        t = less(t, limb(p, (-0.17, -0.185, 0.585), (-0.040, -0.235, 0.610), 0.026), 0.05)
        t = less(t, limb(p, (0.17, -0.185, 0.585), (0.040, -0.235, 0.610), 0.026), 0.05)
        # A pit in the middle, from which furrows run to the legs.
        return less(t, ball(p, (0, -0.100, 0.590), (0.012, 0.034, 0.022)), 0.030)

    def armour(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        up = step(0.0, 0.5, d.n[..., 2])
        a = np.arctan2(np.abs(x), -(y + 0.100))
        r = np.hypot(x, y + 0.100)
        rays = np.zeros(d.u.shape)
        for q in (0.62, 1.12, 1.62, 2.20):
            rays = np.maximum(rays, np.exp(-((a - q) * r / 0.0085) ** 2))
        rays = rays * step(0.018, 0.045, r) * step(0.165, 0.10, r) * up
        d.h -= rays * 0.0060
        dusk = np.clip(step(0.045, 0.02, np.abs(x) + 0.03 * P.noise(d.at, 0.03, 5, 2)) * step(-0.36, -0.22, y) * 0.0 + rays * 0.8 + step(0.090, 0.135, np.abs(x) - 0.03 * P.noise(d.at, 0.04, 6, 2)) * 0.75 * up + (1 - up) * 0.75, 0, 1)
        d.lay('chitin', colour=PALE, dark=DUSK, rings=dusk, rough=0.38, old=0.5)
        d.h += P.noise(d.at, 0.010, 15, 3) * 0.0013
        # Low hairs lie on it.
        lie = P.noise(np.stack([a * 40, r * 9, r * 0], -1), 0.30, 17, 2)
        d.h += lie * 0.0007 * up
        d.lay('chitin', step(0.35, 0.8, lie) * 0.35 * up, colour=(0.62, 0.52, 0.40), dark=PALE, old=0.2, rough=0.6)
    a, b = half(cast(breast, (0, -0.160, 0.500), far=0.42, fine=(220, 200)))
    f.put('chest', a, armour, also=[(b, {})], us=(np.linspace(0, 1, 12), np.linspace(0, 1, 6)), vs=(np.linspace(0.02, 0.98, 14), np.linspace(0.02, 0.98, 6)), share=1.2)

    # Eight eyes: two that look, and six small ones around them.
    def eye(d):
        d.lay('gem', colour=(0.012, 0.010, 0.012), power=0.0)
        n = d.n
        d.lay('light', step(0.93, 0.98, n[..., 2] * 0.75 - n[..., 1] * 0.66), colour=(1.0, 0.62, 0.28), power=0.55)
        d.lay('light', step(0.35, 0.75, -n[..., 1]) * step(0.95, 0.55, -n[..., 1]) * 0.25, colour=(1.0, 0.40, 0.12), power=0.35)
    spots = [(0.026, -0.383, 0.548, 0.0205), (0.034, -0.372, 0.583, 0.0135), (0.066, -0.350, 0.560, 0.0135), (0.060, -0.330, 0.588, 0.0115)]
    copies = [P.at(s * x, y, z, None, r) for x, y, z, r in spots for s in (-1, 1)]
    f.put('chest', P.dome((1, 1, 1), (0, PI)), eye, copies=copies, closed=True, us=(np.linspace(0, 1, 8), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 6), np.linspace(0, 1, 4)), share=0.055)

    # The stalk, and the belly behind it: heavy, taut, a little lopsided.
    f.put(down(['chest', 's1'], [0.5], 0.4), swept([(0, -0.010, 0.515), (0, 0.045, 0.528), (0, 0.105, 0.548)], soft((0, 0.046), (0.5, 0.033), (1, 0.050)), up=(1, 0, 0)), lambda d: d.lay('chitin', colour=DUSK, dark=DUSK), closed=True, us=(np.linspace(0, 1, 9), np.linspace(0, 1, 6)), vs=([0, 0.35, 0.65, 1], [0, 1]), share=0.8)

    def belly(p):
        t = ball(p, (0.004, 0.375, 0.640), (0.268, 0.320, 0.250))
        t = join(t, ball(p, (0, 0.180, 0.585), (0.170, 0.150, 0.150)), 0.10)
        t = join(t, ball(p, (0, 0.620, 0.565), (0.120, 0.140, 0.115)), 0.12)
        return t + 0.0

    def skin(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        n = d.n
        ax = np.abs(x)
        up = n[..., 2]
        # Along the back runs what beats in it: a dark leaf with side veins.
        leaf = np.interp(y, [0.09, 0.16, 0.26, 0.36, 0.46, 0.56, 0.66, 0.72], [0.010, 0.036, 0.030, 0.044, 0.030, 0.034, 0.018, 0.006])
        wob = 0.010 * P.noise(d.at, 0.045, 31, 2)
        back = step(0.15, 0.55, up)
        mark = step(leaf + 0.007, leaf - 0.007, ax + wob) * back
        veins = np.zeros(d.u.shape)
        for i in range(6):
            y0 = 0.17 + 0.082 * i
            line = y - y0 - 0.55 * ax - 0.9 * ax * ax + 0.5 * wob
            veins = np.maximum(veins, np.exp(-(line / (0.0065 * (1 - 0.6 * step(0.05, 0.24, ax)))) ** 2) * step(0.26, 0.15, ax + 0.4 * wob) * step(-0.25, 0.2, up))
        net = 1 - np.clip(np.abs(P.noise(d.at, 0.085, 35, 3)) * 7, 0, 1)
        # What is in it: round things, close together, with a dim light among them. One of them is no egg: it has legs, and they are drawn in.
        cell = P.cells(d.at * np.array([1, 1, 1.12]), 0.120, 5)
        egg = step(0.003, 0.024, cell)
        deep = step(0.010, 0.046, cell)
        side = step(0.55, 0.0, up) * step(0.06, 0.20, y) * step(0.74, 0.60, y)
        glow = side * (0.55 + 0.45 * step(-0.6, 0.5, P.noise(d.at, 0.24, 37, 2)))
        bent = 0.016 * np.stack([P.noise(d.at, 0.07, 46, 2), P.noise(d.at, 0.07, 47, 2)], -1)
        qy, qz = y - 0.44 + bent[..., 0], (z - 0.565) * 1.1 + bent[..., 1]
        r, ang = np.hypot(qy, qz), np.arctan2(qz, qy)
        core = step(0.078, 0.034, np.hypot(qy, qz * 1.2)) + step(0.052, 0.018, np.hypot(qy + 0.066, qz - 0.012))
        limbs = np.zeros(d.u.shape)
        for q, l, w in ((0.35, 0.125, 1.1), (1.05, 0.14, 0.9), (1.75, 0.13, -0.8), (2.35, 0.115, -1.2), (-0.55, 0.12, -1.0), (-1.30, 0.13, -0.7), (-2.05, 0.12, 0.9)):
            off = np.abs(np.arctan2(np.sin(ang - q - w * (r / 0.10) ** 2 * 0.55), np.cos(ang - q - w * (r / 0.10) ** 2 * 0.55))) * r
            limbs = np.maximum(limbs, step(0.0150, 0.0040, off) * step(l, l * 0.72, r))
        thing = np.clip(core + limbs * 0.8, 0, 1)
        dim = glow * (0.30 + 0.70 * (1 - egg) + 0.18 * deep) * (1 - 0.86 * thing)
        d.lay('wax', colour=(0.72, 0.62, 0.50), deep=(0.34, 0.13, 0.065), thin=np.clip(side * (0.30 + 0.35 * egg), 0, 1), power=np.clip(dim, 0, 1) * 0.20 * (1 - 0.5 * net), light=(1.0, 0.47, 0.15), rough=0.30)
        d.lay('wax', thing * side * 0.85, colour=(0.085, 0.034, 0.022), deep=(0.10, 0.03, 0.02), thin=0.5, rough=0.30)
        d.lay('chitin', np.clip(mark * 0.86 + veins * 0.62, 0, 0.92), colour=(0.115, 0.060, 0.040), dark=DUSK, old=0.6, rough=0.42)
        d.lay('chitin', step(0.12, 0.05, y + 0.03 * P.noise(d.at, 0.03, 41, 2)) * 0.8 + step(0.66, 0.73, y) * 0.85, colour=(0.10, 0.060, 0.042), dark=DUSK, rough=0.45)
        # Taut skin: fine creases across, four pairs of small pits, blood vessels that stand out.
        d.h += 0.0010 * np.sin((y * 0.9 + 0.30 * ax) / 0.0085 * PI) * step(-0.3, 0.3, P.noise(d.at, 0.10, 43, 2)) * 0.6
        d.h += net * 0.0014 * side + veins * 0.0012 - mark * 0.0008
        for y0, x0 in ((0.235, 0.085), (0.335, 0.098), (0.435, 0.092), (0.525, 0.072)):
            r = np.hypot(y - y0, ax - x0)
            k = np.exp(-(r / 0.013) ** 2) * back
            d.h -= k * 0.0075
            d.lay('chitin', np.clip(k * 1.1, 0, 0.9), colour=DUSK, dark=DUSK)
        d.h += P.noise(d.at, 0.055, 45, 2) * 0.0022
    a, b = half(cast(belly, (0, 0.375, 0.630), far=0.55, fine=(260, 220), turn=spun(90, 0, 0)))
    f.put(chained(['s1', 's2'], lambda p, u, v: step(0.20, 0.52, p[:, 1])), a, skin, also=[(b, {})], us=(np.linspace(0, 1, 12), np.linspace(0, 1, 6)), vs=(np.linspace(0, 1, 18), np.linspace(0, 1, 8)), share=1.25)

    # Hairs on the back of the belly stand up in rows.
    grid = cast(belly, (0, 0.375, 0.630), far=0.55, fine=(260, 220), turn=spun(90, 0, 0))

    def row(a, wide, y0=0.08, y1=0.93):
        def g(u, v):
            p = grid(np.full(np.shape(v), a), lerp(y0, y1, v))
            out = unit(p - np.array([0, 0.375, 0.56]))
            return p + (out + np.array([0, 0.45, 0.0])) * ((u * wide * np.sqrt(np.clip(np.sin(PI * np.clip(v, 0, 1)), 0.05, 1)))[..., None] - 0.004)
        way = grid(np.array([a]), np.array([0.5]))[0] - np.array([0, 0.375, 0.56])
        g.face = np.cross(unit(way), np.array([0, 1.0, 0]))
        return g

    def down_(d):
        d.lay('bristle', colour=(0.14, 0.095, 0.065), tip=(0.50, 0.40, 0.29))
        hides.fringe(d, 58, (0.25, 1.0), 0.45, 0.0019, 21, ends=0.05)
    rows = [row(a, w) for a, w in ((0.50, 0.095), (0.405, 0.080), (0.595, 0.080), (0.315, 0.070), (0.685, 0.070), (0.225, 0.055), (0.775, 0.055))]
    f.put(chained(['s1', 's2'], lambda p, u, v: step(0.20, 0.52, p[:, 1])), rows[0], down_, also=[(g, {}) for g in rows[1:]], us=[0, 1], vs=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), face=rows[0].face, airy=True, share=1.3)

    # What it spins with.
    def spin(d):
        d.lay('chitin', colour=(0.13, 0.085, 0.058), dark=DUSK)
        d.h -= np.exp(-((np.mod(d.v * 3, 1) - 0.5) / 0.12) ** 2) * 0.0018
        d.lay('wax', step(0.80, 0.95, d.v), colour=(0.70, 0.62, 0.52))
    pipes = []
    for s in (-1, 1):
        pipes += [swept([(s * 0.018, 0.700, 0.555), (s * 0.030, 0.748, 0.560), (s * 0.036, 0.800, 0.580)], soft((0, 0.024), (0.5, 0.017), (1, 0.0055)), up=(1, 0, 0), tips=(0, 0.06)),
                  swept([(s * 0.020, 0.700, 0.525), (s * 0.040, 0.742, 0.512), (s * 0.052, 0.782, 0.510)], soft((0, 0.021), (0.5, 0.014), (1, 0.0050)), up=(1, 0, 0), tips=(0, 0.06))]
    f.put('s2', pipes[0], spin, also=[(g, {}) for g in pipes[1:]], us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=([0, 0.4, 0.8, 1], [0, 1]), closed=True, share=0.9)

    # Jaws with fangs, and the two short arms beside them.
    def jaw(d):
        d.lay('chitin', colour=(0.27, 0.175, 0.110), dark=DUSK, rings=step(0.45, 1.0, d.v), rough=0.34)
        d.h += P.noise(d.at, 0.009, 51, 2) * 0.0010

    def base(s):
        return swept([(s * 0.032, -0.325, 0.500), (s * 0.044, -0.388, 0.492), (s * 0.042, -0.418, 0.430), (s * 0.034, -0.412, 0.362)], soft((0, 0.026), (0.3, 0.042), (0.65, 0.037), (0.92, 0.026), (1, 0.010)), 1.05, up=(1, 0, 0))

    def fang(s):
        return swept([(s * 0.036, -0.404, 0.378), (s * 0.039, -0.424, 0.345), (s * 0.030, -0.416, 0.305), (s * 0.014, -0.388, 0.276)], soft((0, 0.013), (0.3, 0.0125), (0.7, 0.0075), (1, 0.0010)), up=(1, 0, 0))
    f.put('jaw_l', base(1), jaw, also=[(base(-1), {'jaw_l': 'jaw_r'})], us=(np.linspace(0, 1, 9), np.linspace(0, 1, 6)), vs=(np.linspace(0, 1, 7), [0, 0.35, 0.75, 1]), closed=True, share=1.2)
    f.put('jaw_l', fang(1), lambda d: (d.lay('chitin', colour=(0.030, 0.016, 0.012), dark=(0.010, 0.007, 0.006), rough=0.22), d.lay('chitin', step(0.65, 1, d.v) * 0.8, colour=(0.20, 0.060, 0.030), dark=(0.06, 0.02, 0.01), rough=0.22)), also=[(fang(-1), {'jaw_l': 'jaw_r'})], us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=(np.linspace(0, 1, 6), [0, 0.5, 1]), closed=True, share=1.2)

    def palp(s):
        a, b = spot(rest['t3']), spot(rest['t4'])
        pts = np.array([a + (-0.03, 0.03, 0.0), a, b + (0, 0, 0.030), b + (0.010, -0.075, -0.150), b + (-0.004, -0.095, -0.235)]) * np.array([s, 1, 1])
        line, cut = bones(pts, 0.10)
        return swept(line, soft((0, 0.019), (0.20, 0.023), (0.45, 0.018), (0.52, 0.020), (0.75, 0.0165), (0.90, 0.0205), (0.97, 0.013), (1, 0.003)), up=(1, 0, 0)), cut
    g, cut = palp(1)

    def arm(d):
        d.lay('chitin', colour=PALE, dark=DUSK, rings=step(0.05, 0.02, np.abs(d.v - cut[1])) + step(0.68, 0.9, d.v), rough=0.42)
        d.h -= np.exp(-((d.v - cut[1]) / 0.02) ** 2) * 0.003
        d.h += P.noise(d.at, 0.008, 53, 2) * 0.0008
    f.put(down(['t3', 't4'], [cut[1]], 0.07), g, arm, also=[(palp(-1)[0], {'t3': 't1', 't4': 't2'})], us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=([0, 0.2, cut[1] - 0.06, cut[1], cut[1] + 0.06, 0.75, 0.9, 1], [0, cut[1], 0.88, 1]), closed=True, share=1.0)


from rest import LEGS as _LEGS


def spider():
    f = Creep('spider', 1024, (8800, 1850), far=0.40, seed=201)
    body(f)
    legs(f)
    return f
