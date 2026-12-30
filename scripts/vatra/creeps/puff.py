"""The puffball: a swollen mushroom on two root feet. Its skin is cracked, and when it swells one sees what glows in it."""
import math

import numpy as np

import hides
import plates as P
from plates import PI, ball, cast, curve, join, lerp, less, limb, soft, spun, step, swept, unit
from skin import REST, Creep, chained, down, one, spot

MID = np.array([0, 0, 0.86])
CREAM, WART, EARTH = (0.460, 0.350, 0.225), (0.130, 0.078, 0.044), (0.042, 0.030, 0.020)
SPORE = (0.86, 0.80, 0.16)


def swollen(p):
    t = ball(p, (0, 0, 0.870), (0.470, 0.460, 0.420))
    t = join(t, ball(p, (0.02, 0.03, 0.560), (0.300, 0.290, 0.240)), 0.18)
    # A heavy fold hangs over two hollows.
    m = p * 1.0
    m[..., 0] = np.abs(p[..., 0])
    t = join(t, limb(m, (0.030, -0.420, 1.000), (0.260, -0.330, 0.985), 0.060, 0.045), 0.07)
    t = join(t, limb(m, (0.0, -0.455, 0.800), (0.190, -0.400, 0.760), 0.045, 0.040), 0.07)
    t = less(t, ball(m, (0.135, -0.440, 0.905), (0.070, 0.070, 0.036)), 0.035)
    # Dents, and a crater on top.
    for x, y, z, r in ((0.40, 0.12, 0.98, 0.10), (-0.34, 0.30, 0.80, 0.12), (-0.40, -0.10, 1.05, 0.08), (0.18, 0.42, 1.02, 0.09), (0.36, -0.12, 0.66, 0.08)):
        t = less(t, ball(p, np.array([x, y, z]) * np.array([1.12, 1.12, 1.0]), r), 0.09)
    return less(t, ball(p, (0, 0, 1.305), (0.075, 0.075, 0.075)), 0.05)


def cracks(at):
    """Metres to the nearest crack; they are wider where the skin is thin."""
    c = P.cells(at * np.array([1, 1, 0.85]), 0.170, 801)
    n = P.noise(at, 0.21, 805, 3)
    where = step(-0.15, 0.35, n + 0.35 * step(0.9, 1.15, at[..., 2]) - 0.5 * step(0.62, 0.50, at[..., 2]))
    return c, where


def body(f):
    skin = (['chest', 'hips', 'head'], lambda p, u, v: (np.zeros(len(p), int), np.where(p[:, 2] < 0.86, 1, 2), np.where(p[:, 2] < 0.86, step(0.60, 0.40, p[:, 2]), step(1.05, 1.27, p[:, 2]))))
    whole = cast(swollen, MID, far=0.75, fine=(260, 220))

    def outside(d):
        at, z = d.at, d.at[..., 2]
        c, where = cracks(at)
        n, m, k = P.noise(at, 0.24, 811, 4), P.noise(at, 0.045, 815, 3), P.noise(at, 0.010, 819, 2)
        d.lay('plain', colour=np.asarray(CREAM) * (0.82 + 0.26 * n + 0.18 * m + 0.10 * k)[..., None], rough=0.80)
        # Browner towards the top and in patches, earthy below.
        d.lay('plain', np.clip(step(0.05, 0.75, n) * 0.55 + step(1.05, 1.30, z) * 0.55, 0, 0.85), colour=np.asarray((0.205, 0.120, 0.066)) * (1 + 0.3 * m)[..., None], rough=0.85)
        d.lay('plain', step(0.66, 0.42, z + 0.08 * n) * 0.85, colour=np.asarray(EARTH) * (1.2 + 0.5 * m)[..., None], rough=0.95)
        # Warts of all sizes, the skin puckers around them.
        for size, high, seed in ((0.085, 0.0100, 821), (0.042, 0.0055, 827)):
            w = P.cells(at, size, seed)
            knob = step(size * 0.10, size * 0.30, w) * step(-0.35, 0.10, P.noise(at, 0.16, seed + 2, 2))
            d.h += knob * high
            d.lay('plain', knob * 0.62, colour=np.asarray(WART) * (1.1 + 0.6 * k + 0.5 * m)[..., None], rough=0.9)
            d.lay('plain', knob * step(size * 0.26, size * 0.38, w) * 0.5, colour=np.asarray((0.36, 0.26, 0.16)) * (1 + 0.4 * k)[..., None], rough=0.85)
        d.h += 0.0030 * m + 0.0010 * k
        # Cracks: their lips stand up and are dry, and between them the picture is cut away.
        lip = step(0.034, 0.010, c) * where
        d.h += lip * 0.0075
        d.lay('plain', lip * 0.75, colour=np.asarray((0.105, 0.060, 0.034)) * (1 + 0.4 * k)[..., None], rough=0.95)
        gap = c - 0.0095 * where + 0.0030 * (1 - where) + 0.0016 * k
        d.alpha = np.minimum(d.alpha, step(-0.0012, 0.0012, gap)).astype(np.float32)
        # What looks out of the two hollows.
        x = np.abs(at[..., 0])
        pit = np.hypot((x - 0.135) / 0.050, (z - 0.905) / 0.025)
        front = step(-0.25, -0.33, at[..., 1])
        d.lay('plain', step(1.7, 0.9, pit) * front * 0.96, colour=np.broadcast_to(np.asarray((0.012, 0.008, 0.006)), (*d.u.shape, 3)), rough=0.8)
        d.lay('light', step(0.42, 0.20, np.hypot((x - 0.130) / 0.050, (z - 0.900) / 0.030)) * front, colour=SPORE, power=0.55)
    f.put(skin, whole, outside, closed=True, us=(np.linspace(0, 1, 33), np.linspace(0, 1, 13)), vs=(np.linspace(0, 1, 25), np.linspace(0, 1, 10)), share=1.0, lit=1)

    # Under the skin it is dark, and under the dark something glows. The game lets the innermost ball grow until it shows.
    def within(k, bumps):
        def g(u, v):
            p = whole(u, v) - MID
            o = 1 + (bumps * P.noise(p, 0.20, 831, 2) if bumps else 0)
            return MID + p * (k * o)[..., None] if bumps else MID + p * k
        return g

    def dark(d):
        n = P.noise(d.at, 0.05, 835, 3)
        d.lay('plain', colour=np.asarray((0.030, 0.017, 0.010)) * (1 + 0.6 * n)[..., None], rough=0.9)
        d.h += n * 0.006

    def glowing(d):
        n, m = P.noise(d.at, 0.09, 841, 3), P.noise(d.at, 0.022, 845, 2)
        c = lerp(np.asarray((0.80, 0.26, 0.025)), np.asarray(SPORE), (0.65 * step(-0.4, 0.7, n))[..., None])
        d.lay('plain', colour=c, rough=0.9)
        d.shine = np.clip(0.21 + 0.20 * n + 0.10 * m, 0.05, 1).astype(np.float32)
    coarse = dict(us=(np.linspace(0, 1, 19), np.linspace(0, 1, 10)), vs=(np.linspace(0, 1, 14), np.linspace(0, 1, 7)))
    f.put('s1', within(0.945, 0), dark, closed=True, share=0.22, airy=True, **coarse)
    f.put('t1', within(0.895, 0.035), glowing, closed=True, share=0.28, airy=True, **coarse)

    # The mouth on top: torn flaps around a hole.
    def flap(i):
        a = 2 * PI * i / 7 + 0.3 * math.sin(i * 2.2)
        o, s = np.array([math.sin(a), -math.cos(a), 0]), np.array([math.cos(a), math.sin(a), 0])
        l = 0.105 * (1 + 0.28 * math.sin(i * 3.7))

        def g(u, v):
            t = np.asarray(v, float)
            r = 0.112 - 0.052 * np.sin(t * 1.9) + 0.020 * t * t
            z = 1.240 + l * np.sin(t * 1.35)
            w = 0.120 * np.interp(t, [0, 0.3, 0.7, 1], [1.0, 0.95, 0.60, 0.10])
            return o * r[..., None] + s * ((np.asarray(u, float) - 0.5) * w)[..., None] + np.array([0, 0, 1.0]) * z[..., None]
        g.face = o
        return g

    def torn_(d):
        n = P.noise(d.p, 0.03, 851, 3)
        d.lay('plain', colour=np.asarray((0.190, 0.112, 0.062)) * (1 + 0.45 * n)[..., None], rough=0.9)
        d.lay('plain', step(0.45, 1.0, d.v) * 0.8, colour=np.asarray((0.40, 0.29, 0.17)) * (1 + 0.3 * n)[..., None], rough=0.9)
        d.h += n * 0.003 + 0.002 * np.sin(d.u * 22)
        e = np.minimum(np.minimum(d.u, 1 - d.u) * 0.12, (1 - d.v) * 0.10)
        d.alpha = np.minimum(d.alpha, step(-0.001, 0.001, e - 0.010 * np.clip(0.6 + 1.6 * n, 0, 2))).astype(np.float32)
    flaps = [flap(i) for i in range(7)]
    f.put('head', flaps[0], torn_, also=[(g, {}) for g in flaps[1:]], us=([0, 0.5, 1], [0, 1]), vs=(np.linspace(0, 1, 6), [0, 0.5, 1]), face=flaps[0].face, share=1.1, lit=2)


def grown(f):
    """Small ones of its kind that grow on it, on its back and beside its brow."""
    whole = cast(swollen, MID, far=0.75, fine=(130, 110))
    spots = []
    for u, v, s in ((0.36, 0.27, 1.0), (0.405, 0.30, 0.62), (0.33, 0.335, 0.72), (0.66, 0.30, 0.92), (0.705, 0.345, 0.58), (0.52, 0.42, 0.86), (0.555, 0.375, 0.55), (0.16, 0.22, 0.60), (0.835, 0.235, 0.70)):
        p = whole(np.array([u]), np.array([v]))[0]
        out = unit(unit(p - MID) + np.array([0, 0, 0.45]))
        x = unit(np.cross(out, [0.3, 1, 0.2]))
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x * s, np.cross(out, x) * s, out * s, p - out * 0.012
        spots.append(m)

    def cap(d):
        n = P.noise(d.p, 0.020, 861, 3)
        v = d.v
        d.lay('plain', colour=np.asarray((0.40, 0.29, 0.17)) * (1 + 0.35 * n)[..., None], rough=0.7)
        d.lay('plain', step(0.50, 0.62, v) * 0.9, colour=np.asarray((0.50, 0.42, 0.29)) * (1 + 0.25 * n)[..., None], rough=0.8)
        d.lay('plain', step(0.16, 0.05, v) * 0.7 + step(0.3, 0.7, n) * 0.4 * step(0.5, 0.4, v), colour=np.asarray(WART) * (1.2 + 0.4 * n)[..., None], rough=0.8)
        d.h += n * 0.0016 + step(0.52, 0.60, v) * 0.0010 * np.sin(d.u * 2 * PI * 18)
    stalk = P.turned([(0.0006, 0.098), (0.022, 0.095), (0.040, 0.078), (0.047, 0.056), (0.040, 0.044), (0.018, 0.046), (0.014, 0.020), (0.018, -0.010)])
    f.put(['chest'][0], stalk, cap, copies=spots, closed=True, us=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 9), [0, 0.35, 0.6, 1]), share=1.2, lit=2)


def feet(f):
    # Two stumps, each parted into roots.
    def bark(d):
        n, k = P.noise(d.at, 0.060, 871, 4), P.noise(np.stack([d.u * 0.35, d.t * 0.30, d.u * 0], -1), 0.022, 875, 3)
        d.lay('plain', colour=np.asarray((0.150, 0.100, 0.060)) * (1 + 0.5 * k + 0.25 * n)[..., None], rough=0.9)
        d.lay('plain', step(0.15, 0.03, d.at[..., 2] + 0.03 * n) * 0.85, colour=np.asarray(EARTH) * (1 + 0.4 * k)[..., None], rough=0.95)
        d.lay('moss', step(0.15, 0.7, n) * step(0.3, 0.8, d.n[..., 2]) * 0.7)
        d.h += 0.0060 * k + 0.0028 * n
    shapes = []
    for i, s in enumerate((-1, 1)):
        a, b = spot(REST['puff']['at'][f'l{i + 1}a']), spot(REST['puff']['at'][f'l{i + 1}b'])
        leg = swept([a + np.array([-0.055 * s, 0, 0.120]), a + np.array([-0.01 * s, 0, 0.01]), (a + b) / 2 + np.array([0.015 * s, -0.012, 0]), b + np.array([0, 0, 0.010]), b + np.array([0.004 * s, 0.0, -0.075])], soft((0, 0.128), (0.3, 0.118), (0.6, 0.088), (0.85, 0.098), (1, 0.105)), up=(1, 0, 0), tips=(0, 0.10))
        roots = []
        for j, (turn, l, r) in enumerate(((0.0, 0.205, 0.050), (0.85, 0.170, 0.043), (-0.80, 0.160, 0.040), (2.2, 0.130, 0.038), (-2.35, 0.140, 0.036))):
            q = turn * s
            o = np.array([math.sin(q), -math.cos(q), 0])
            o2 = np.array([math.sin(q + 0.35 * (-1) ** j), -math.cos(q + 0.35 * (-1) ** j), 0])
            c = np.array([b[0], b[1], 0])
            roots.append(swept([c + o * 0.02 + [0, 0, 0.075], c + o * 0.085 + [0, 0, 0.055], c + o * l * 0.75 + [0, 0, 0.022], c + o * l * 0.75 + o2 * l * 0.42 + [0, 0, 0.008]], soft((0, r * 1.1), (0.35, r), (0.75, r * 0.55), (1, r * 0.10)), up=(1, 0, 0)))
        shapes.append((leg, roots))
    f.put(down(['l1a', 'l1b'], [0.62], 0.22), shapes[0][0], bark, also=[(shapes[1][0], {'l1a': 'l2a', 'l1b': 'l2b'})], us=(np.linspace(0, 1, 13), np.linspace(0, 1, 7)), vs=(np.linspace(0, 1, 10), np.linspace(0, 1, 5)), closed=True, share=1.0, lit=1)
    every = [(g, {'l1b': f'l{i + 1}b'}) for i in range(2) for g in shapes[i][1]]
    f.put('l1b', every[0][0], bark, also=every[1:], us=(np.linspace(0, 1, 8), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 7), [0, 0.5, 1]), closed=True, share=1.0, lit=1)

    # A torn collar where the skin once was whole, and roots that hang under it.
    def collar(u, v):
        a, t = 2 * PI * np.asarray(u, float), np.asarray(v, float)
        r = 0.285 + 0.115 * t + 0.030 * np.sin(a * 5 + 1.0) * t
        z = 0.500 - 0.120 * t ** 1.5 + 0.022 * np.sin(a * 3) * t
        return np.stack([np.sin(a) * r, -np.cos(a) * r, z], -1)

    def rag(d):
        n = P.noise(d.at, 0.045, 881, 3)
        d.lay('plain', colour=np.asarray((0.300, 0.215, 0.130)) * (1 + 0.45 * n)[..., None], rough=0.9)
        d.lay('plain', step(0.35, 0.0, d.v) * 0.8, colour=np.asarray(EARTH) * (1.4 + 0.5 * n)[..., None], rough=0.95)
        d.h += 0.0035 * np.sin(d.u * 2 * PI * 34 + 3 * n) * step(0.05, 0.4, d.v) + n * 0.003
        q = np.stack([np.sin(2 * PI * d.u) * 0.38, np.cos(2 * PI * d.u) * 0.38, d.v * 0.05], -1)
        d.alpha = np.minimum(d.alpha, step(-0.0015, 0.0015, (1 - d.v) * d.long - 0.055 * np.clip(0.42 + 1.3 * P.noise(q, 0.085, 885, 3), 0, 1.8))).astype(np.float32)
    f.put('hips', collar, rag, closed=True, us=(np.linspace(0, 1, 25), np.linspace(0, 1, 11)), vs=(np.linspace(0, 1, 5), [0, 0.5, 1]), share=1.0, lit=1)
    hang = []
    for i in range(4):
        a = spot(REST['puff']['at'][f't{i + 2}'])
        o = unit(np.array([a[0], a[1], 0]))
        for k, (l, r, w) in enumerate(((0.235, 0.0165, 0.0), (0.165, 0.0115, 0.45), (0.185, 0.0125, -0.42))):
            side = np.array([-o[1], o[0], 0])
            b = a + side * (0.07 * k - 0.05)
            hang.append((swept([b - o * 0.05 + [0, 0, 0.055], b + o * 0.012, b + o * 0.024 + side * w * 0.05 - [0, 0, l * 0.5], b + o * (0.004 + 0.03 * k) + side * w * 0.10 - [0, 0, l]], soft((0, r), (0.4, r * 0.9), (0.8, r * 0.5), (1, r * 0.1)), up=(1, 0, 0)), {'t2': f't{i + 2}'}))
    f.put('t2', hang[0][0], bark, also=hang[1:], us=np.linspace(0, 1, 6), vs=np.linspace(0, 1, 7), closed=True, small=True, share=0.9, lit=2)


def puff():
    f = Creep('puff', 1024, (6500, 1500), far=0.45, seed=251)
    import serpent  # noqa: F401  For `plain`.
    body(f)
    grown(f)
    feet(f)
    return f
