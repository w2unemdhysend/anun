"""What the heroes and the dead wear, made of sheets (plates.py). Every function adds to a figure and gives nothing back.

Spaces: 'chest' begins 0.20 over the hips, 'arm_r' at the shoulder and runs down -z for 0.29, 'fore_r' at the elbow for 0.27, 'thigh_r'
and 'shin_r' for 0.455 each, 'robe' 0.10 over the hips, 'cloak' at the neck, 0.33 over the chest. Elbows point to +y, knees to -y.
Everything on the right side (-x) is mirrored to the left.
"""
import numpy as np

import plates as P
from plates import PI, Loft, at, box, curve, lerp, on, placed, ribbon, soft, spun, step, swept, unit

#: The trunk of a man under his armour, in the space of the chest and in that of the hips.
CHEST = Loft([(-0.24, 0.150, 0.108, 0.098, 2.2), (-0.14, 0.143, 0.110, 0.094, 2.2), (-0.02, 0.155, 0.122, 0.104, 2.25), (0.10, 0.184, 0.142, 0.126, 2.35), (0.20, 0.204, 0.146, 0.140, 2.4), (0.275, 0.205, 0.128, 0.136, 2.3), (0.33, 0.150, 0.096, 0.112, 2.1), (0.37, 0.085, 0.072, 0.080, 2.0), (0.42, 0.066, 0.064, 0.066, 2.0)])
HIPS = Loft([(-0.40, 0.235, 0.185, 0.205, 2.1), (-0.20, 0.212, 0.168, 0.180, 2.1), (-0.10, 0.196, 0.154, 0.164, 2.1), (0.0, 0.176, 0.138, 0.142, 2.1), (0.08, 0.158, 0.120, 0.112, 2.15), (0.16, 0.150, 0.110, 0.098, 2.2)])
UPPER = Loft([(-0.36, 0.045), (-0.29, 0.047), (-0.20, 0.052), (-0.10, 0.058), (0.0, 0.066), (0.06, 0.060)])
FORE = Loft([(-0.30, 0.030), (-0.27, 0.031), (-0.18, 0.040), (-0.08, 0.049), (0.0, 0.047), (0.05, 0.047)])
THIGH = Loft([(-0.50, 0.060, 0.064, 0.056), (-0.455, 0.061, 0.066, 0.056), (-0.36, 0.068, 0.072, 0.066), (-0.20, 0.083, 0.090, 0.082), (-0.05, 0.096, 0.100, 0.100), (0.05, 0.098, 0.100, 0.104)])
SHIN = Loft([(-0.51, 0.038, 0.050, 0.042), (-0.455, 0.040, 0.042, 0.042), (-0.36, 0.043, 0.044, 0.050), (-0.24, 0.056, 0.050, 0.070), (-0.14, 0.062, 0.052, 0.076), (-0.05, 0.057, 0.055, 0.060), (0.04, 0.058, 0.060, 0.052)])
ROBE = 0.10


# ---------------------------------------------------------------- how things are finished

def plate(tone=0.36, polish=0.5, rust=0.3, tint=(1.0, 0.985, 0.95), trim=None, wide=0.018, sides='', pattern=None, rivet=None, roll=0.0045, dent=1.0, flute=None, more=None, trimmed=None, dark=0.0, wear=1.0):
    """A plate of steel. trim: the metal of its border; rivet: (inside, every, radius); flute: function of the dots."""
    def dress(d):
        d.lay('steel', tone=tone, polish=polish, rust=rust, tint=tint, dark=dark, wear=wear)
        P.pitted(d)
        P.dents(d, 0.0015 * dent, cuts=0.6 * dent)
        if flute:
            flute(d)
        if trim:
            P.border(d, wide, 0.0017, sides, trim, pattern, **(trimmed or {}))
        elif roll:
            P.rolled(d, roll, sides)
            e = d.edge(sides)
            P.groove(d, e - roll * 2.6, 0.0016, 0.0010)
        if rivet:
            i, every, r, *kind = rivet
            P.rivets(d, i, every, r, sides, *(kind or ['gold' if trim else 'steel']))
        if more:
            more(d)
    return dress


def hide(colour=(0.085, 0.043, 0.024), sew=True, dark=0.0, wear=1.0, more=None, thick=1.0, sides=''):
    def dress(d):
        d.lay('leather', colour=colour, wear=wear, dark=dark)
        P.grain(d, thick)
        P.dents(d, 0.0016, 0.06, 0)
        if sew:
            P.stitches(d, 0.006, sides=sides)
            d.h += np.minimum(d.edge(sides) / 0.003, 1) * 0.0008
        if more:
            more(d)
    return dress


def wool(colour=(0.12, 0.012, 0.012), rag=None, hem=None, band=None, fade=0.5, dirty=0.6, low=0.30, more=None, weave=0.34, creases=1.0):
    """rag: how deep it is torn; hem: colour of a woven border; band: (width, pattern, metal)."""
    def dress(d):
        d.lay('cloth', colour=colour, fade=fade, dirty=dirty, hem=low, weave=weave)
        P.weave(d, 1.2, weave)
        # Creases that are too small for the mesh.
        q = np.stack([d.s * 1.5, d.t * 0.45, d.s * 0], -1)
        d.h += (P.noise(q, 0.09, 301 + d.seed, 3) * 0.0036 + P.noise(d.p, 0.035, 305 + d.seed, 2) * 0.0008) * creases
        if hem:
            e = d.edge('B' if rag is None else 'B')
            k = step(0.034, 0.032, e) * step(0.010, 0.012, e)
            d.lay('cloth', k, colour=hem, fade=0.2, dirty=dirty, hem=low)
        if band:
            w, pattern, metal = band
            P.border(d, w, 0.0010, '', metal, pattern)
        if more:
            more(d)
        if rag is not None:
            P.torn(d, rag, 0.045, holes=0.12 if rag > 0.06 else 0)
    return dress


def chain(size=0.0105, tone=0.30, rust=0.35, tint=(1, 0.97, 0.92), dags=0.0, band=None):
    def dress(d):
        P.rings(d, size, tone=tone, rust=rust, tint=tint)
        if band:
            k = step(band + 0.001, band - 0.001, d.b)
            None
            d.lay('gold', k * d.ring, tone=0.8)
        if dags:
            n = max(1, round(d.wide / 0.075))
            q = np.abs(np.mod(d.u * n, 1) - 0.5) * 2
            line = dags * (1 - np.sqrt(np.clip(1 - q * q, 0, 1)))
            d.alpha = np.minimum(d.alpha, step(-0.0015, 0.0015, d.b - line - (1 - d.ring) * 0.003)).astype(np.float32)
    return dress


def shining(colour, power=0.7, veins=0.4):
    return lambda d: d.lay('light', colour=colour, power=power, veins=veins)


def horn(colour=(0.05, 0.042, 0.036), tip=(0.20, 0.17, 0.13)):
    def dress(d):
        d.lay('bone', colour=colour, old=0.8)
        d.lay('bone', np.clip(d.v * 1.4 - 0.5, 0, 1), colour=tip, old=0.4)
        d.h += np.sin(d.t / 0.0045 + 2 * P.noise(d.p, 0.05, 311, 2)) * 0.0006 * (1 - d.v)
    return dress


# ---------------------------------------------------------------- small things

def buckle(f, joint, m, size=1.0, stuff='gold', mirror=None, **kw):
    """A frame with a tongue. m: where it lies, its own -y is the outside."""
    a, b = 0.021 * size, 0.017 * size
    line = [(-a, 0, -b), (0, 0, -b * 1.12), (a, 0, -b), (a * 1.1, 0, 0), (a, 0, b), (0, 0, b * 1.12), (-a, 0, b), (-a * 1.1, 0, 0), (-a, 0, -b)]
    metal = lambda d: d.lay(stuff, **kw)
    f.add(joint, swept(line, 0.0036 * size, up=(0, 1, 0)), metal, closed=True, mirror=mirror, copies=[m], small=True, fine=0.5)
    f.add(joint, swept([(-a, -0.002, 0), (0, -0.0065 * size, 0), (a * 1.05, -0.003, 0)], 0.0024 * size, up=(0, 1, 0)), metal, closed=True, mirror=mirror, copies=[m], small=True, fine=0.4)


def strap(f, joint, line, wide=0.034, face=(0, -1, 0), colour=(0.075, 0.036, 0.019), off=0.0, buckle_at=None, mirror=None, second=None, stuff='gold', holes=True, thick=0.004, size=1.0, end=None):
    """A belt along a line, with a buckle at buckle_at (0 to 1 along it)."""
    k = curve(line)

    def more(d):
        if holes and buckle_at is not None:
            q = np.abs(np.mod(d.t, 0.024) - 0.012)
            hole = step(0.0032, 0.0022, np.hypot(q, d.s - d.wide / 2)) * step(0.0, 0.02, d.v - buckle_at) * step(0.22, 0.2, d.v - buckle_at)
            d.h -= hole * 0.002
            d.lay('void', hole)
    f.add(joint, ribbon(k, wide, face, off), hide(colour, sides='LR', more=more), free='LR', thick=thick, mirror=mirror, second=second, into=0.008, face=None if callable(face) else face)
    if buckle_at is not None:
        p = k(buckle_at)[:3]
        d = unit(k(min(1, buckle_at + 0.01))[:3] - k(max(0, buckle_at - 0.01))[:3])
        n = unit(face(p[None], np.array([buckle_at]))[0] if callable(face) else np.asarray(face, float))
        x = d
        z = unit(np.cross(x, -n))
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, -n, z, p + n * 0.007
        buckle(f, joint, m, wide / 0.034 * size, stuff, mirror)


def around(loft, z, off=0.012, th0=0.0, th1=2 * PI, n=25, tilt=0.0, sag=0.0):
    """A line around a trunk, for belts: gives its points and which way they look."""
    th = np.linspace(th0, th1, n)
    zz = z + tilt * np.sin(th) + sag * np.cos(th)
    p = loft(th, zz, off)
    q = loft(th, zz, off + 0.02)
    return p, unit(q - p)


def belt(f, joint, loft, z, off=0.012, wide=0.042, colour=(0.07, 0.034, 0.018), stuff='gold', tilt=0.0, sag=0.0, buckled=True, second=None, plates=0):
    p, n = around(loft, z, off, -0.02, 2 * PI - 0.02, 33, tilt, sag)
    nk = curve(n)
    f.add(joint, ribbon(p, wide, lambda q, t: nk(t)), hide(colour, sides='LR'), free='LR', thick=0.005, second=second, into=0.008)
    if buckled:
        m = np.eye(4)
        m[:3, 3] = loft(0.0, z + sag, off + 0.010)
        buckle(f, joint, m, wide / 0.032, stuff)
    if plates:
        # Small cast plates along it.
        cop = []
        for k in range(plates):
            th = 0.42 + (2 * PI - 0.84) * k / (plates - 1)
            a, b = loft(th, z + tilt * np.sin(th) + sag * np.cos(th), off + 0.004), loft(th, z + tilt * np.sin(th) + sag * np.cos(th), off + 0.03)
            y = -unit(b - a)
            y[2] = 0
            y = unit(y)
            m = np.eye(4)
            m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = np.cross(y, (0, 0, 1)), y, (0, 0, 1), a
            cop.append(m)
        s = wide * 0.40

        def knob(d):
            d.lay(stuff)
            r = np.hypot(d.u - 0.5, d.v - 0.5) * 2
            d.h += np.exp(-((r - 0.62) / 0.12) ** 2) * 0.0018 + np.sqrt(np.clip(1 - (r / 0.42) ** 2, 0, 1)) * 0.0045
        f.add(joint, lambda u, v: np.stack([(u - 0.5) * 2 * s, -0.004 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2) - 0.002, (0.5 - v) * 2 * s], -1), knob, free='LRTB', thick=0.003, face=(0, -1, 0), copies=cop, small=True, fine=0.6, into=0.004)


def pouch(f, joint, m, size=1.0, colour=(0.080, 0.040, 0.022), mirror=None):
    a, b, h = 0.040 * size, 0.022 * size, 0.046 * size
    prof = Loft([(-h, a * 0.82, b * 0.7, b * 0.5, 3), (-h * 0.7, a, b * 1.05, b * 0.6, 3.2), (0, a * 0.96, b, b * 0.6, 3.2), (h * 0.8, a * 0.9, b * 0.7, b * 0.55, 3), (h, a * 0.86, b * 0.45, b * 0.45, 3)])
    f.add(joint, lambda u, v: prof(2 * PI * (u + 0.5), lerp(h, -h, v)) * np.where(v > 0.985, 0.1, 1.0)[..., None] + np.where(v > 0.985, 0.9, 0)[..., None] * np.array([0, 0, -h]), hide(colour, sew=False), closed=True, copies=[m], mirror=mirror)
    flap = lambda u, v: np.stack([(u - 0.5) * 2 * a * (1.02 - 0.18 * v * v), -b * (0.55 + 0.68 * np.sin(np.clip(v * 1.7, 0, PI / 2))) - 0.003, h * (1.03 - 1.25 * np.maximum(v - 0.12, 0) - 0.16 * (1 - (2 * u - 1) ** 2) * step(0.7, 1, v))], -1)
    f.add(joint, flap, hide(tuple(c * 0.85 for c in colour), sides='LRB'), free='LRB', thick=0.003, face=(0, -1, 0.3), copies=[m], mirror=mirror, into=0.006)
    f.add(joint, placed(P.dome((0.007 * size, 0.004 * size, 0.007 * size), (0, PI)), at(0, -b * 1.24, -h * 0.02)), lambda d: d.lay('gold'), closed=True, copies=[m], mirror=mirror, small=True, fine=0.3)


# ---------------------------------------------------------------- arms and hands

def sleeve(f, dress, loft=None, off=0.0, end=-0.53, top=0.045, folds=0.0, seed=0, fine=1.0, share=1.0):
    """One sleeve from the shoulder to the wrist, bent at the elbow."""
    def g(u, v):
        th, z = 2 * PI * u, lerp(top, end, v)
        a = (loft or UPPER)(th, np.maximum(z, -0.29))
        b = FORE(th, np.minimum(z + 0.29, 0.05))
        b[..., 2] -= 0.29
        k = step(-0.24, -0.33, z)[..., None]
        p = lerp(a, b, k)
        n = np.stack([np.sin(th), -np.cos(th), th * 0], -1)
        o = off + folds * (np.sin(z * 95 + 2.2 * np.sin(th + seed) + 1.3 * np.sin(2 * th)) * (0.35 + np.exp(-((z + 0.29) / 0.07) ** 2)))
        p = p + n * np.broadcast_to(o, th.shape)[..., None]
        # Round over the shoulder, and closed where it goes under the coat.
        h = np.clip((z - top + 0.062) / 0.062, 0, 1)
        r = np.sqrt(np.maximum(0.0, 1 - h * h))[..., None]
        if top > 0:
            p = p * r + np.stack([0.022 * h ** 1.5, 0 * h, 0 * h], -1)
        p[..., 2] = z
        return p
    f.add('arm_r', g, dress, closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-0.235, -0.345, p[..., 2])), fine=fine, share=share)


def pad(f, dress, top=0.066, end=-0.120, off=lambda v: 0.020 + 0.006 * v, half=PI, thick=0.005, free='B', **kw):
    """Hard stuff over the shoulder, round on top."""
    def g(u, v):
        th, z = lerp(PI - half, PI + half, u), lerp(top, end, v)
        p = UPPER(th, np.minimum(z, 0.045), np.broadcast_to(off(v), th.shape))
        h = np.clip((z - top + 0.075) / 0.075, 0, 1) if top > 0 else 0 * z
        p = p * np.sqrt(np.maximum(0.0, 1 - h * h))[..., None] + np.stack([0.020 * h ** 1.5, 0 * h, 0 * h], -1)
        p[..., 2] = z
        return p
    f.add('arm_r', g, dress, closed=half >= PI, free=free, thick=thick, mirror='arm_l', **kw)


#: The line of a finger from its knuckle around a shaft, seen from the side: (y, z).
FINGER = [(0.004, -0.060), (-0.006, -0.0745), (-0.026, -0.080), (-0.048, -0.070), (-0.0575, -0.050), (-0.050, -0.030), (-0.036, -0.0215)]


def hand(f, dress, finger=None, big=1.0, lames=None):
    """A hand that closes around what it holds. lames: finish of the small plates on the fingers, for gauntlets."""
    b = big
    palm = Loft([(0.03, 0.028 * b, 0.022 * b, 0.020 * b, 2.3), (-0.005, 0.032 * b, 0.022 * b, 0.018 * b, 2.5), (-0.04, 0.042 * b, 0.022 * b, 0.016 * b, 2.8), (-0.066, 0.042 * b, 0.016 * b, 0.014 * b, 2.8), (-0.076, 0.036 * b, 0.006, 0.006, 2.6)])
    f.add('hand_r', lambda u, v: palm(2 * PI * u, lerp(0.03, -0.076, v)) + np.array([0, -0.002, 0]), dress, closed=True, mirror='hand_l', share=1.15)
    for i, (x, long) in enumerate([(-0.031, 0.95), (-0.0105, 1.0), (0.0105, 0.97), (0.0305, 0.86)]):
        pts = []
        for k, (y, z) in enumerate(FINGER):
            q = np.array([y + 0.030, z + 0.047]) * (0.97 if long > 0.9 else 0.92)
            pts.append((x * b * (1 - 0.05 * k / 6), q[0] - 0.030, q[1] - 0.047))
        # The knuckles make the segments thicker at both ends.
        r = lambda t, l=long: (0.0117 - 0.0022 * t + 0.0010 * np.cos(2 * PI * t * 2.9)) * b * (0.94 + 0.06 * l)
        f.add('hand_r', swept(pts, r, up=(1, 0, 0), tips=(0.06, 0.07)), finger or dress, closed=True, mirror='hand_l', share=1.15, fine=1.0)
        if lames:
            k = curve(pts)
            for a, e in ((0.05, 0.37), (0.36, 0.66), (0.65, 0.93)):
                def seg(u, v, k=k, a=a, e=e, r=r):
                    t = lerp(a, e, v)
                    p = k(t)
                    d = unit(k(np.clip(t + 0.01, 0, 1)) - k(np.clip(t - 0.01, 0, 1)))
                    x_ = np.broadcast_to(np.array([1.0, 0, 0]), p.shape)
                    n = np.cross(x_, d)
                    w = lerp(-1.75, 1.75, u)
                    q = (r(t) + 0.0032 + 0.0016 * v)[..., None]
                    return p + (x_ * np.sin(w)[..., None] + n * np.cos(w)[..., None]) * q
                f.add('hand_r', seg, lames, free='LRTB', thick=0.0016, mirror='hand_l', into=0.004, small=True, fine=0.55, share=1.1)
    thumb = [(-0.026 * b, -0.004, -0.018), (-0.044 * b, -0.012, -0.030), (-0.052 * b, -0.030, -0.042), (-0.050 * b, -0.050, -0.046), (-0.044 * b, -0.060, -0.042)]
    f.add('hand_r', swept(thumb, lambda t: (0.0142 - 0.0035 * t) * b, up=(0, 0, 1), tips=(0.05, 0.10)), finger or dress, closed=True, mirror='hand_l', share=1.1)


def gauntlet(f, dress, small, cuff=0.105, flare=0.030, glove=None, big=1.06):
    """A cuff that flares, plates over the back of the hand and over every joint of the fingers."""
    hand(f, glove or hide((0.045, 0.024, 0.015), sew=False), big=big, lames=small)
    cone = Loft([(-0.012, 0.038, 0.034, 0.032), (0.012, 0.039, 0.035, 0.035), (0.05, 0.046, 0.042, 0.046), (cuff, 0.050 + flare, 0.046 + flare, 0.052 + flare * 1.1)])
    top = lambda u: cuff + 0.022 * np.exp(-((np.abs(np.mod(u, 1) - 0.5)) / 0.16) ** 2)
    f.add('hand_r', lambda u, v: cone(2 * PI * u, lerp(top(u), -0.010, v)), dress, closed=True, free='TB', thick=0.003, mirror='hand_l', share=1.15)
    back = lambda u, v: np.stack([(u - 0.5) * lerp(0.074, 0.094, v) * big, 0.0175 + 0.011 * np.cos((u - 0.5) * PI * 0.86) - 0.004 * v + 0.004 * np.sin(v * PI), lerp(0.004, -0.050, v)], -1)
    f.add('hand_r', back, small, free='LRTB', thick=0.002, face=(0, 1, 0), mirror='hand_l', share=1.15, into=0.006)
    knuckle = lambda u, v: np.stack([(u - 0.5) * 0.093 * big, 0.0165 + 0.008 * np.cos((u - 0.5) * PI * 0.86) + 0.0052 * np.abs(np.sin(u * 4 * PI)) ** 0.8 * np.sin(v * PI) - 0.017 * v * v, lerp(-0.044, -0.074, v)], -1)
    f.add('hand_r', knuckle, small, free='LRTB', thick=0.002, face=(0, 1, -0.4), mirror='hand_l', share=1.15, into=0.005, fine=1.4)


def vambrace(f, dress, off=0.012, z0=-0.055, z1=-0.235, straps=None):
    """Two halves around the forearm."""
    f.add('fore_r', on(FORE, 0, 2 * PI, z0, z1, lambda u, v: off + 0.004 * np.exp(-(np.mod(u + 0.25, 0.5) - 0.25) ** 2 / 0.0008)), dress, closed=True, free='TB', thick=0.003, mirror='fore_l')
    if straps:
        for z in straps:
            p, n = around(FORE, z, off + 0.004, n=17)
            k = curve(n)
            f.add('fore_r', ribbon(p, 0.018, lambda q, t, k=k: k(t)), hide(sew=False), free='LR', thick=0.003, mirror='fore_l', into=0.004, small=True)


def couter(f, dress, size=1.0, wing=True):
    """The cup over the elbow, with a wing on its outside."""
    s = size
    cup = P.dome((0.056 * s, 0.056 * s, 0.052 * s), (0.02, 1.62), power=2.35, keel=0.016 * s)
    # Its pole looks to +y, where the elbow is.
    f.add('fore_r', placed(cup, at(0, 0.018, 0.0, spun(-90, 0, 0))), dress, closed=True, free='B', thick=0.0035, mirror='fore_l', face=None)
    if wing:
        def fan(u, v):
            a = lerp(-1.25, 1.25, u)
            r = lerp(0.030, 0.076 + 0.010 * np.cos(a * 2.4), v) * s
            return np.stack([-0.052 * s - 0.018 * v * s - 0.010 * np.sin(v * PI), 0.020 - r * np.cos(a) * 0.95 + 0.012, r * np.sin(a)], -1)
        f.add('fore_r', fan, dress, free='LRB', thick=0.003, face=(-1, 0, 0), mirror='fore_l')


def pauldron(f, dress, lames=3, big=1.0, lame=None, tall=0.0, joint='pad_r', mirror='pad_l', reach=0.0):
    """A cap over the shoulder in overlapping hoops. reach: how far it goes in front and behind; tall: height of the guard at the neck."""
    b = big
    lean = spun(0, -24, 0)
    m = at(-0.020 * b, 0.004, 0.012, lean)
    # The cap: from the ridge at the neck out over the shoulder.
    def cap(u, v):
        a = lerp(-2.45 - reach, 2.45 + reach, u) - PI / 2
        p = lerp(0.02, 1.50, v)
        r = np.array([0.122, 0.128, 0.108]) * b
        d = np.stack([np.sin(p) * np.sin(a), -np.sin(p) * np.cos(a), np.cos(p)], -1) * r
        # A flat place in front where the breastplate comes, a point on top.
        return d + np.array([0, 0, 0.004])
    f.add(joint, placed(cap, m), dress, free='LRB', thick=0.004, mirror=mirror)
    for k in range(lames):
        w = 0.040 * b
        z = -0.004 - k * w * 0.72
        r = 0.122 * b * (1.03 - 0.045 * k) + 0.004
        hoop = lambda u, v, z=z, r=r: (lambda a: np.stack([(r + 0.010 * v) * np.sin(a), -(r * 1.04 + 0.010 * v) * np.cos(a), z - v * w + 0.0 * a], -1))(lerp(-2.15 + 0.06 * 1, 2.15, u) - PI / 2)
        f.add(joint if k < 1 else 'arm_r', placed(hoop, m if k < 1 else at(-0.012 * b, 0.004, 0.008, spun(0, -9, 0))), lame or dress, free='LRB', thick=0.0032, mirror=mirror if k < 1 else 'arm_l')
    if tall:
        guard = lambda u, v: (lambda a: np.stack([(0.086 + 0.006 * v) * b * np.sin(a) * -1 * -1, -(0.112 + 0.004 * v) * b * np.cos(a), lerp(tall * np.sin(np.clip(u, 0, 1) * PI) ** 0.7 + 0.004, 0, v)], -1))(lerp(0.35, PI - 0.35, u))
        f.add(joint, placed(guard, m @ at(-0.030 * b, 0, 0.088 * b, spun(0, 14, 0))), dress, free='T', thick=0.0035, mirror=mirror, face=(1, 0, 0.2))


# ---------------------------------------------------------------- legs

def trousers(f, dress, off=0.0, folds=0.004, seed=0, end=-0.86, share=0.8):
    def g(u, v):
        th, z = 2 * PI * u, lerp(0.05, end, v)
        a = THIGH(th, np.maximum(z, -0.455))
        b = SHIN(th, np.minimum(z + 0.455, 0.04))
        k = step(-0.40, -0.50, z)[..., None]
        p = lerp(a, b + np.array([0, 0, -0.455]), k)
        n = np.stack([np.sin(th), -np.cos(th), th * 0], -1)
        o = off + folds * np.sin(z * 62 + 2.0 * np.sin(th + seed) + 1.1 * np.sin(2 * th + 1)) * (0.4 + np.exp(-((z + 0.455) / 0.08) ** 2))
        p = p + n * np.broadcast_to(o, th.shape)[..., None]
        p[..., 2] = z
        return p
    f.add('thigh_r', g, dress, closed=True, mirror='thigh_l', second=('knee_r', lambda p: step(-0.395, -0.515, p[..., 2])), share=share)


def cuisse(f, dress, off=0.012, z0=-0.075, z1=-0.385, half=2.3):
    f.add('thigh_r', on(THIGH, -half - 0.2, half - 0.2, z0, z1, off), dress, free='LRTB', thick=0.0035, mirror='thigh_l')


def poleyn(f, dress, size=1.0, wing=True):
    s = size
    cup = P.dome((0.066 * s, 0.070 * s, 0.050 * s), (0.02, 1.60), power=2.4, keel=0.018 * s)
    f.add('shin_r', placed(cup, at(0, -0.022, 0.004, spun(90, 0, 0))), dress, closed=True, free='B', thick=0.0035, mirror='shin_l')
    # Two hoops above and below it, that let the knee bend.
    f.add('shin_r', lambda u, v: (lambda a: np.stack([(0.066 + 0.002 * v) * s * np.sin(a), -(0.072 + 0.002 * v) * s * np.cos(a), -0.040 - 0.046 * v], -1))(lerp(-1.9, 1.9, u)), dress, free='LRB', thick=0.003, mirror='shin_l')
    f.add('thigh_r', lambda u, v: (lambda a: np.stack([(0.071 - 0.002 * v) * s * np.sin(a), -(0.078 - 0.002 * v) * s * np.cos(a), -0.372 - 0.044 * v], -1))(lerp(-1.9, 1.9, u)), dress, free='LRT', thick=0.003, mirror='thigh_l')
    if wing:
        def fan(u, v):
            a = lerp(-1.3, 1.3, u)
            r = lerp(0.026, 0.066 + 0.008 * np.cos(a * 2.6), v) * s
            return np.stack([-0.066 * s - 0.016 * v * s - 0.008 * np.sin(v * PI), -0.004 + r * np.cos(a) * 0.95 - 0.010, 0.004 + r * np.sin(a)], -1)
        f.add('shin_r', fan, dress, free='LRB', thick=0.003, face=(-1, 0, 0), mirror='shin_l')


def greave(f, dress, off=0.009, z0=-0.075, z1=-0.410):
    keel = lambda u, v: off + 0.007 * np.exp(-((np.mod(u + 0.5, 1) - 0.5) / 0.035) ** 2) * (1 - 0.5 * v) + 0.010 * step(0.86, 1.0, v)
    f.add('shin_r', on(SHIN, 0, 2 * PI, z0, z1, keel), dress, closed=True, free='TB', thick=0.0032, mirror='shin_l')


#: The shape of a foot along its length: (y, half width, height, how far its middle is off to the inside).
FOOT = [(0.066, 0.020, 0.018, 0.0), (0.060, 0.032, 0.050, 0.0), (0.030, 0.038, 0.080, 0.0), (-0.010, 0.040, 0.074, 0.0), (-0.060, 0.044, 0.050, -0.002), (-0.105, 0.048, 0.037, -0.004), (-0.145, 0.044, 0.030, -0.002), (-0.172, 0.031, 0.022, 0.004), (-0.181, 0.017, 0.012, 0.007), (-0.1835, 0.0004, 0.0004, 0.008)]


def _foot(big=1.0, off=0.0):
    k = np.array(FOOT)[::-1]
    from scipy.interpolate import PchipInterpolator
    q = PchipInterpolator(k[:, 0], k[:, 1:])

    def g(y, a):
        w, h, x = np.moveaxis(q(np.clip(y, k[0, 0], k[-1, 0])), -1, 0)
        s, c = np.sin(a), np.cos(a)
        # Flat below, round above.
        up = np.where(c > 0, h, 0.012)
        return np.stack([x + (w + off) * np.sign(s) * np.abs(s) ** 0.85 * big, y * big, -0.078 + (up + off) * np.sign(c) * np.abs(c) ** np.where(c > 0, 1.0, 0.5) * big], -1)
    return g


def boot(f, dress, big=1.0, shaft=None, high=-0.20, sole=(0.022, 0.016, 0.012), wide=0.0, cuff=None):
    """A foot with a sole, and a shaft up the shin that ends at `high` (in the space of the shin, -0.455 is the ankle)."""
    g = _foot(big, 0.002)

    def more(d):
        z = d.at[..., 2]
        d.lay('leather', step(-0.0775, -0.0795, z), colour=sole)
        d.h += np.exp(-((z + 0.0785) / 0.0022) ** 2) * -0.0014
        P.groove(d, z + 0.070, 0.0012, 0.0008)
    def whole(u, v):
        y, a = lerp(0.0660, -0.1835, v), 2 * PI * u
        p = g(y, a)
        # The heel is round and closed.
        c = (g(y, a * 0) + g(y, a * 0 + PI) + g(y, a * 0 + PI / 2) + g(y, a * 0 - PI / 2)) / 4
        k = 1 - np.clip(v / 0.09, 0, 1)
        return c + (p - c) * np.sqrt(np.maximum(0.0, 1 - k * k))[..., None]
    f.add('foot_r', whole, lambda d: (dress(d), more(d)), closed=True, mirror='foot_l', share=0.9)
    # The ankle bends with the foot.
    f.add('shin_r', on(SHIN, PI, 3 * PI, -0.395, -0.500, lambda u, v: 0.004 + 0.007 * v), shaft or dress, closed=True, mirror='shin_l', share=0.7)
    if shaft:
        o = lambda u, v: 0.007 + wide * (1 - v) + 0.0035 * np.sin(v * 26 + 2 * np.sin(2 * PI * u)) * step(0.35, 1, v)
        f.add('shin_r', on(SHIN, PI, 3 * PI, high, -0.452, o), shaft, closed=True, free='T', thick=0.004, mirror='shin_l', second=None)
        if cuff:
            f.add('shin_r', on(SHIN, PI, 3 * PI, high + 0.006, high - 0.060, lambda u, v: 0.013 + wide + 0.006 * v), cuff, closed=True, free='TB', thick=0.004, mirror='shin_l')


def sabaton(f, dress, big=1.03, n=5):
    g = _foot(big, 0.0065)
    edge = np.linspace(0.026, -0.150, n + 1)
    for k in range(n):
        a, b = edge[k] + 0.006, edge[k + 1] - 0.004
        f.add('foot_r', lambda u, v, a=a, b=b, k=k: g(lerp(a, b, v), lerp(-1.62, 1.62, u)) + np.array([0, 0, 1.0]) * (0.0028 * (1 - v))[..., None] * 0 + np.array([0, 0, 0.0030]) * (n - k) / n, dress, free='LRB', thick=0.0025, face=(0, 0, 1), mirror='foot_l', small=k in (1, 3), fine=0.8)
    f.add('foot_r', lambda u, v: g(lerp(-0.138, -0.1812, v), lerp(-1.62, 1.62, u)) + np.array([0, 0, 0.002]), dress, free='LRT', thick=0.0025, face=(0, -0.4, 1), mirror='foot_l')
    f.add('foot_r', lambda u, v: g(lerp(0.0650, 0.004, v), lerp(PI * 0.5, -PI * 0.5, u)) + np.array([0, 0, 0.001]), dress, free='LRB', thick=0.0025, face=(0, 0.6, 0.6), mirror='foot_l')


# ---------------------------------------------------------------- cloth

def skirt(f, dress, loft=None, long=0.62, off=0.010, open_=0.0, folds=0.020, waves=9, seed=1, top=0.0, spread=0.0, start=0.0, share=0.9, fine=1.0, thick=0.0, free='', group=0):
    """A skirt in two halves that go along with the knees, a long one in four. open_: half the angle that stays open in front.

    One over the other: give both the same waves and seed, then their folds run along and they never cross."""
    ph = np.random.default_rng(seed).uniform(0, 6.28, 6)
    base = loft or HIPS

    def g(th, v):
        z = lerp(top, -long, v)
        o = off + spread * v ** 1.2
        k = np.clip((v - 0.05) / 0.95, 0, 1) ** 0.9
        o = o + k * folds * (np.sin(waves * th + ph[0] + 0.7 * np.sin(2 * v + ph[1])) * 0.7 + 0.45 * np.sin((waves * 1.7) * th + ph[2] + 1.6 * v))
        p = base(th, np.maximum(z + ROBE, -0.40), o)
        p[..., 2] = z
        return p
    lo = open_
    # From the front over the right side to the back, and mirrored folds would be seen: so both halves are made on their own.
    for j, sign in (('robe_r', -1), ('robe_l', 1)):
        # The middle of the back stays with the hips, the back altogether goes a little less far.
        def goes(p):
            return step(0.01, 0.10, np.abs(p[..., 0])) * lerp(1.0, 0.85, step(0.02, 0.12, p[..., 1]))
        way = dict(second=(j, lambda p: goes(p) * step(-0.02, -0.26, p[..., 2])))
        if long > 0.7:
            way = dict(chain=(lambda p: goes(p) * (step(-0.02, -0.26, p[..., 2]) + step(-0.40, -0.62, p[..., 2])), ('robe', j, j.replace('robe', 'hem'))))
        f.add('robe', lambda u, v, sign=sign: g(sign * lerp(lo + start, PI, u), v), dress, free=free + ('L' if lo else ''), share=share, fine=fine, thick=thick, group=group, **way)


def cloak(f, dress, half=1.45, long=1.22, folds=0.026, waves=11, seed=1, top=0.012, spread=0.10, r=0.185, share=0.9, fine=1.0, slope=0.10, group=0, drop=0.0, free='', thick=0.0):
    """A cloak from the shoulders down in four pieces that swing. half: how far it goes around, radians to each side of the spine."""
    ph = np.random.default_rng(seed).uniform(0, 6.28, 8)
    # Down the slope of the shoulders first, then it falls.
    A = soft((0, 0.115), (0.035, 0.175), (0.09, 0.232), (0.16, 0.246), (0.45, 0.240 + spread * 0.45), (1.3, 0.235 + spread))
    B = soft((0, 0.120), (0.035, 0.158), (0.09, 0.190), (0.16, 0.202), (0.45, 0.200 + spread * 0.5), (1.3, 0.185 + spread * 1.2))

    def g(u, v):
        th = lerp(PI - half, PI + half, u)
        s = v * long
        a = np.abs(u - 0.5) * 2
        z = top - s - drop * a * a * (1 - v)
        k = np.clip((s - 0.06) / 0.5, 0, 1)
        o = 0.012 * step(0.0, 0.05, s) + folds * k * (0.62 * np.sin(waves * th + ph[0] + 0.9 * np.sin(1.7 * v + ph[1])) + 0.42 * np.sin(waves * 1.62 * th + ph[2] + 1.2 * v) + 0.25 * np.sin(waves * 2.5 * th + ph[3]))
        # Heavy folds hang from the two places where it is fastened.
        w = 1.0 - 0.10 * k * a
        x, y = (A(s) + o) * np.sin(th) * w, -(B(s) + o) * np.cos(th)
        return np.stack([x, y + 0.012, z], -1)
    names = ['cloak', 'cloak1', 'cloak2', 'cloak3']
    f.add('cloak', g, dress, free=free, thick=thick, face=(0, 1, 0.1), chain=(lambda p: np.maximum(0, (top - p[..., 2]) / 0.3 - 0.5), names[:max(2, int(np.ceil(long / 0.3 - 0.2)))]), share=share, fine=fine, group=group, name='cloak')


def tabard(f, dress, wide=0.20, long=0.60, out=0.158, seed=0, folds=0.010, taper=0.0, share=1.0):
    """A strip of cloth in front, in two pieces."""
    ph = np.random.default_rng(seed + 5).uniform(0, 6.28, 4)

    def g(u, v):
        x = (u - 0.5) * wide * (1 - taper * v)
        z = 0.02 - v * long
        y = -out + 0.030 * (2 * u - 1) ** 2 * (1 - 0.5 * v) - 0.012 * np.sin(v * 2.2) + folds * v * np.sin(u * 13 + ph[0] + 1.5 * v)
        return np.stack([x, y, z], -1)
    f.add('tab', g, dress, free='', face=(0, -1, 0), second=('tab1', lambda p: step(-0.16, -0.36, p[..., 2])), share=share)


def mantle(f, dress, loft=None, z0=0.36, z1=0.16, off=0.030, folds=0.006, seed=0, half=PI, spread=0.0, joint='chest', free='B', thick=0.004, waves=13, low=None):
    """A short cape or a cowl around the shoulders. low: the lower edge as a function of the angle."""
    ph = np.random.default_rng(seed + 9).uniform(0, 6.28, 3)
    base = loft or CHEST
    closed = half >= PI - 1e-6

    def g(u, v):
        th = lerp(PI - half, PI + half, u)
        zl = z1 if low is None else low(np.mod(th + PI, 2 * PI) - PI)
        z = lerp(z0, zl, v)
        o = off + spread * v + folds * v * np.sin(waves * th + ph[0]) + folds * 0.5 * np.sin(waves * 1.6 * th + ph[1] + 3 * v)
        return base(th, z, o)
    f.add(joint, g, dress, free=free, thick=thick, closed=closed)
