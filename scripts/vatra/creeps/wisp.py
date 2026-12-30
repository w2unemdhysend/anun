"""The wandering light: a cold flame around a burnt kernel, and threads of soot under it."""
import math

import numpy as np

import hides
import plates as P
from plates import PI, ball, cast, curve, join, lerp, less, limb, soft, spun, step, swept, unit
from rest import wisp as rests
from skin import REST, Creep, chained, down, one, spot

DEEP, COLD, WHITE = (0.020, 0.095, 0.300), (0.075, 0.430, 0.800), (0.36, 0.82, 1.0)
UP = [REST['wisp']['at'][f't{i + 1}'][1] for i in range(6)] + [REST['wisp']['tips']['t'][1]]
MID = 0.90


def level(p, u, v):
    """How many joints up it is; each turns around its own height."""
    return np.interp(p[:, 2], UP, np.arange(7)) - 0.0


#: Half of the width of the flame at each height, as a share.
WIDE = soft((0, 0.10), (0.08, 0.50), (0.22, 0.92), (0.34, 1.0), (0.52, 0.78), (0.72, 0.46), (0.90, 0.20), (1, 0.05))


def flame(f):
    lo, hi = UP[0] - 0.035, UP[-1]

    def tongue(turn, r, span, h0, h1, lean, swirl):
        """A sheet bent around the kernel, that closes above it."""
        def g(u, v):
            t = np.asarray(v, float)
            z = lerp(hi, lo, t) if h1 is None else lerp(h1, h0, t)
            k = (z - lo) / (hi - lo)
            a = turn + (np.asarray(u, float) - 0.5) * span * (0.55 + 0.45 * t) + swirl * k
            w = r * WIDE(np.clip(k, 0, 1))
            return np.stack([np.sin(a) * w + lean * k * k * math.sin(turn), -np.cos(a) * w - lean * k * k * math.cos(turn), z], -1)
        return g

    def fire(d, power, seed):
        """One lick of the flame, cut out of the sheet: a root as thin as a thread, a belly with a hollow in it, a parted tip."""
        u, v = d.u, d.v
        x, k = (u - 0.5) * 2, 1 - v
        at = lambda a, b, c=0.0: np.stack([x * a, k * b, x * 0 + seed + c], -1)
        x = x + 0.34 * P.noise(at(0.0, 0.42), 0.17, 701 + seed, 2) * step(0.0, 0.4, k) + 0.20 * P.noise(at(0.10, 0.42), 0.055, 703 + seed, 2) * step(0.15, 0.7, k)
        n = P.noise(np.stack([x * 0.13, k * 0.30, x * 0 + seed], -1), 0.075, 705 + seed, 3)
        # As wide as this at each height, and split above.
        wide = np.interp(k, [0, 0.08, 0.24, 0.42, 0.62, 0.82, 1.0], [0.02, 0.24, 0.66, 0.74, 0.50, 0.22, 0.0]) * (1 + 0.28 * n)
        e = wide - np.abs(x)
        fork = np.abs(x - 0.06 - 0.20 * (k - 0.5)) - 0.34 * np.clip((k - 0.50) / 0.5, 0, 1) ** 1.4
        e = np.where(k > 0.5, np.minimum(e, fork + 0.02), e)
        # The hollow: one sees through it to what is behind.
        hole = np.hypot((x + 0.10 * n) / 0.30, (k - 0.30) / 0.17) - 1
        e = np.minimum(e, hole * 0.30)
        long = np.abs(P.noise(np.stack([x * 0.20, k * 0.10, x * 0 + seed + 3], -1), 0.055, 709 + seed, 2))
        e = np.where(k > 0.42, np.minimum(e, long * 0.9 - 0.05 + 0.5 * step(0.62, 0.42, k)), e)
        d.alpha = np.minimum(d.alpha, step(-0.018, 0.018, e)).astype(np.float32)
        core = step(0.03, 0.22, e)
        heat = step(0.95, 0.12, k)
        c = lerp(np.asarray(DEEP), np.asarray(COLD), np.clip(step(0.0, 0.12, e) * 0.55 + heat * 0.55, 0, 1)[..., None])
        c = lerp(c, np.asarray(WHITE), (core * heat ** 2 * 0.60)[..., None])
        d.lay('plain', colour=c, rough=0.95)
        d.shine = (power * (0.30 + 0.70 * core) * (0.30 + 0.70 * heat) * (0.85 + 0.25 * n)).astype(np.float32)
    us, vs = (np.linspace(0, 1, 6), np.linspace(0, 1, 4)), (np.linspace(0, 1, 14), np.linspace(0, 1, 8))
    # Six long ones outside, four short ones close around the kernel.
    high = (0.06, -0.14, 0.0, -0.20, 0.03, -0.09)
    outer = [tongue(2 * PI * i / 6 + 0.25 * math.sin(i * 2.4), 0.205 + 0.03 * math.sin(i * 1.7), 1.30, lo - 0.05, hi + high[i], 0.05 * math.sin(i * 3.1), 1.0 + 0.35 * math.sin(i * 2.0)) for i in range(6)]
    inner = [tongue(2 * PI * i / 4 + 1.0, 0.150, 1.35, lo + 0.02, hi - 0.22 - 0.05 * (i % 2), 0.0, -0.8) for i in range(4)]
    f.put(chained([f's{i + 1}' for i in range(6)], level), outer[0], lambda d: fire(d, 0.50, 1), also=[(g, {}) for g in outer[1::2]], us=us, vs=vs, airy=True, share=1.5)
    f.put(chained([f's{i + 1}' for i in range(6)], level), outer[2], lambda d: fire(d, 0.50, 7), also=[(g, {}) for g in outer[4:5]], us=us, vs=vs, airy=True, share=1.5)
    f.put(chained([f't{i + 1}' for i in range(6)], level), inner[0], lambda d: fire(d, 0.72, 4), also=[(g, {}) for g in inner[1:]], us=us, vs=vs, airy=True, share=1.5)

    # Sparks of soot and light that go up in it.
    def flake(i):
        rng = np.random.default_rng(40 + i)
        a, z = rng.uniform(0, 2 * PI), lerp(UP[1], UP[5] + 0.06, (i + 0.5) / 12)
        r = 0.235 * WIDE((z - lo) / (hi - lo)) * rng.uniform(0.95, 1.45)
        m = spun(*(rng.uniform(0, 360, 3)))
        s = rng.uniform(0.006, 0.014)
        c = np.array([math.sin(a) * r, -math.cos(a) * r, z])
        return lambda u, v: c + np.stack([(u - 0.5) * 2 * s, (v - 0.5) * 2.6 * s, 0.35 * s * np.cos((u - 0.5) * PI)], -1) @ m.T

    def ash(d):
        n = P.noise(d.p, 0.012, 721, 2)
        e = 1 - np.hypot((d.u - 0.5) * 2, (d.v - 0.5) * 2) - 0.25 * n
        d.alpha = np.minimum(d.alpha, step(0.02, 0.08, e)).astype(np.float32)
        rim = step(0.30, 0.10, e) * step(-0.1, 0.5, P.noise(d.p, 0.03, 727, 2))
        d.lay('plain', colour=lerp(np.asarray((0.010, 0.012, 0.015)), np.asarray(COLD), rim[..., None]), rough=0.95)
        d.shine = (rim * 0.34).astype(np.float32)
    flakes = [flake(i) for i in range(12)]
    f.put(chained([f's{i + 1}' for i in range(6)], level), flakes[0], ash, also=[(g, {}) for g in flakes[1:]], us=[0, 0.5, 1], vs=[0, 1], small=True, airy=True, share=4.0)


def kernel(f):
    """A stone of a fruit that has been in the fire: furrows from pole to pole, and one crack that goes to its heart."""
    def stone(p):
        q = p - np.array([0, 0, MID])
        t = ball(p, (0, 0, MID - 0.005), (0.118, 0.102, 0.150))
        t = join(t, ball(p, (0, 0, MID + 0.085), (0.058, 0.050, 0.080)), 0.05)
        a = np.arctan2(q[..., 0], -q[..., 1])
        k = np.clip(1 - np.abs(q[..., 2]) / 0.16, 0, 1)
        t = t - 0.0060 * np.cos(a * 7 + 6 * q[..., 2]) * k
        # Hollows and holes, as a worm leaves them.
        for x, y, z, r in ((0.060, -0.086, 0.034, 0.028), (-0.074, 0.060, 0.050, 0.027), (-0.096, -0.036, -0.056, 0.025), (0.090, 0.054, -0.050, 0.029), (0.004, 0.105, -0.022, 0.022)):
            t = less(t, ball(p, (x, y, MID + z), r), 0.016)
        return t

    def burnt(d):
        q = d.at - np.array([0, 0, MID])
        c = P.cells(d.at * np.array([1, 1, 0.62]), 0.055, 731)
        n = P.noise(d.at, 0.030, 735, 3)
        gap = step(0.0040, 0.0008, c)
        wide = step(0.016, 0.003, np.abs(q[..., 0] * 0.8 + 0.030 * P.noise(d.at, 0.06, 739, 2) + 0.010)) * step(0.02, -0.02, q[..., 1]) * step(0.105, 0.07, np.abs(q[..., 2]))
        glow = np.clip(gap * (0.35 + 0.65 * step(-0.3, 0.5, n)) + wide, 0, 1)
        d.h += -glow * 0.0060 + 0.0014 * n + 0.0016 * step(0.004, 0.014, c)
        d.lay('chitin', colour=(0.030, 0.028, 0.030), dark=(0.007, 0.007, 0.009), rough=0.60, old=0.7)
        d.lay('plain', step(0.3, 0.8, n) * 0.5, colour=np.broadcast_to(np.asarray((0.095, 0.095, 0.105)), (*d.u.shape, 3)), rough=0.9)
        d.lay('light', glow, colour=(0.16, 0.62, 0.95), power=0.62)
    f.put('chest', cast(stone, (0, 0, MID + 0.005), far=0.3, fine=(240, 200)), burnt, closed=True, us=(np.linspace(0, 1, 21), np.linspace(0, 1, 9)), vs=(np.linspace(0, 1, 17), np.linspace(0, 1, 7)), share=1.7)


def soot(f):
    """Threads that hang from it, and rags of soot on them."""
    at = REST['wisp']['at']
    lines = []
    for i in range(3):
        p = [spot(at[f'l{i + 1}{q}']) for q in 'abc']
        lines.append([np.array([0, 0, MID - 0.05]) * 1.0 + (p[0] - [0, 0, p[0][2]]) * 0.4, *p, p[2] + (p[2] - p[1]) * np.array([1.6, 1.6, 0.95])])

    def strip(i, turn):
        line = curve(np.asarray(lines[i]))
        way = np.array([math.cos(turn), math.sin(turn), 0.0])

        def g(u, v):
            t = np.asarray(v, float)
            w = 0.115 * np.interp(t, [0, 0.15, 0.5, 1], [0.4, 1.0, 0.8, 0.45])
            return line(np.clip(t, 0, 1))[..., :3] + way * ((np.asarray(u, float) - 0.5) * w)[..., None]
        g.face = np.array([-way[1], way[0], 0])
        return g

    def black(d):
        x, t = d.u - 0.5, d.v
        mid = 0.20 * P.noise(np.stack([t * 0.5, t * 0, t * 0], -1), 0.12, 741, 2)
        n = P.noise(np.stack([x * 0.06, t * 0.45, x * 0], -1), 0.022, 745, 3)
        w = lerp(0.075, 0.020, t) + 0.30 * np.clip(P.noise(np.stack([t * 0.5, t * 0 + 1, t * 0], -1), 0.055, 749, 2), 0, 1) * step(1, 0.7, t)
        e = w - np.abs(x - mid) - 0.10 * np.abs(n)
        thread = 0.030 - np.abs(x + 0.24 * np.sin(t * 7) * (0.4 + t) + 0.05 * n)
        d.alpha = np.minimum(d.alpha, step(-0.01, 0.01, np.maximum(e, thread))).astype(np.float32)
        rim = step(0.05, 0.0, e) * step(0.45, 0.0, t)
        d.lay('plain', colour=lerp(np.asarray((0.0075, 0.0085, 0.011)), np.asarray(DEEP), rim[..., None]), rough=0.95)
        d.shine = (rim * 0.30).astype(np.float32)
    g = [(i, strip(i, a)) for i in range(3) for a in (0.7 * i + 0.2, 0.7 * i + 0.2 + PI / 2)]
    names = ['l1a', 'l1b', 'l1c']
    # Its upper end hangs on the first joint.
    f.put(down(names, [0.42, 0.70], 0.14), g[0][1], black, also=[(q, {f'l1{k}': f'l{i + 1}{k}' for k in 'abc'}) for i, q in g[1:]], us=[0, 1], vs=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), face=g[0][1].face, airy=True, share=1.6)


def wisp():
    f = Creep('wisp', 1024, (4200, 900), far=0.12, seed=241)
    import serpent  # noqa: F401  For `plain`.
    flame(f)
    kernel(f)
    soot(f)
    return f
