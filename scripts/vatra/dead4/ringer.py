"""The ringer: a giant bent under a gallows of beams, and on it, against his back, a cracked bell of bronze. Rope holds all of it together. A sack is
tied over his head and wads of cloth over his ears; in both hands he has the log with which the bell was rung."""
from common import *

FLESH = (0.185, 0.158, 0.150)
SACK = (0.255, 0.188, 0.108)
DARK = (0.105, 0.072, 0.045)
HEMP = (0.205, 0.150, 0.082)
OAK = (0.118, 0.072, 0.040)
GREEN = (0.075, 0.190, 0.145)
# The same numbers stand in animation/breeds/ringer.ts. BELL: where it hangs, from the chest, and how it leans on him, degrees.
SIZE = dict(hipz=0.80, thigh=0.38, shin=0.38, neck=0.365, sh=0.285, hip=0.135)
BELL = (0.0, 0.31, 0.60)
LEAN = 17


def torso(p):
    t = ball(p, (0, 0.010, 0.350), (0.268, 0.176, 0.215))
    t = join(t, ball(p, (0, -0.052, 0.110), (0.225, 0.196, 0.170)), 0.10)
    t = join(t, ball(p, (0, 0.008, 0.000), (0.208, 0.158, 0.130)), 0.08)
    t = join(t, limb(p, (-0.245, 0.006, 0.480), (0.245, 0.006, 0.480), 0.092), 0.09)
    t = join(t, ball(p, (0, 0.070, 0.455), (0.205, 0.105, 0.125)), 0.08)
    for s in (-1, 1):
        t = join(t, ball(p, (s * 0.118, -0.124, 0.385), (0.125, 0.066, 0.082)), 0.045)
        t = join(t, ball(p, (s * 0.170, 0.076, 0.320), (0.090, 0.075, 0.150)), 0.06)
        t = join(t, limb(p, (s * 0.180, 0.030, 0.535), (s * 0.050, -0.005, 0.600), 0.060, 0.074), 0.06)
    return join(t, limb(p, (0, 0.000, 0.480), (0, -0.030, 0.565), 0.100, 0.076), 0.05)


def flesh(tone=1.0, more=None, dust=None):
    c = np.asarray(FLESH) * tone

    def marks(d):
        # Old bruises where ropes and beams have lain for years, and the green that runs down from the bell.
        d.lay('skin', step(0.10, 0.5, P.noise(d.at, 0.12, 501, 3)) * 0.6, colour=c * (0.72, 0.60, 0.68), rough=0.55, veins=0.5)
        d.lay('skin', step(0.20, 0.6, P.noise(d.at + 2.1, 0.09, 503, 3)) * 0.55, colour=c * (1.35, 1.28, 1.15), rough=0.62)
        run_ = step(0.30, 0.7, P.noise(np.stack([d.at[..., 0] * 5, d.at[..., 1] * 5, d.at[..., 2] * 0.6], -1), 0.10, 505, 3)) * step(0.02, 0.10, d.at[..., 1])
        d.lay('skin', run_ * 0.55, colour=np.asarray(GREEN) * 0.8, rough=0.7)
        if dust:
            d.lay('skin', step(dust[0], dust[1], d.at[..., 2] + 0.08 * P.noise(d.at, 0.08, 507, 3)) * 0.8, colour=(0.085, 0.062, 0.045), rough=0.9)
        if more:
            more(d)
    return R.flesh(c, marks)


def sacking(colour=SACK, deep=0.0, holes=0.0, size=0.050, patches=True, low=0.4, seed=0):
    """Coarse stuff of sacks, patched with other sacks."""
    def dress(d):
        wool(colour, fade=0.75, dirty=0.95, low=low, creases=1.7, weave=0.24)(d)
        thread = np.sin(d.s / 0.0062 * PI) * np.sin(d.t / 0.0062 * PI)
        d.h += thread * 0.0007
        d.lay('cloth', step(0.25, 0.7, P.noise(d.at, 0.16, 511 + seed, 3)) * 0.5, colour=np.asarray(colour) * 0.55, fade=0.6, dirty=1.0)
        if patches:
            q = np.stack([d.s, d.t], -1) / 0.23 + 0.37 * seed
            i, r = np.floor(q), np.abs(np.mod(q, 1) - 0.5)
            on_ = np.mod(np.sin(i[..., 0] * 12.7 + i[..., 1] * 78.2 + seed) * 43.7, 1) > 0.66
            e = np.maximum(r[..., 0] * 1.15, r[..., 1]) - 0.33 + 0.02 * P.noise(d.at, 0.05, 513, 2)
            k = step(0.012, 0.0, e) * on_
            d.lay('cloth', k, colour=np.asarray(colour) * (0.62, 0.58, 0.62), fade=0.8, dirty=0.8)
            d.h += k * 0.0022
            st = np.exp(-((e + 0.012) / 0.020) ** 2) * (np.mod((d.s + d.t) / 0.017, 1) < 0.42) * on_
            d.lay('cloth', st, colour=np.asarray(HEMP) * 1.4, fade=0.4)
            d.h += st * 0.0015
        if deep or holes:
            P.torn(d, deep, size, holes)
    return dress


# ---------------------------------------------------------------- the bell

def bronze(d, wear=1.0, green=1.0):
    d.lay('gold', tone=0.36, tint=(1.0, 0.66, 0.34), wear=1.3 * wear)
    P.pitted(d, 1.4)
    z = d.at[..., 2]
    d.lay('gold', step(-0.1, 0.5, P.noise(d.at, 0.16, 521, 3)) * 0.7, tone=0.19, tint=(1.0, 0.62, 0.36), wear=0.8)
    if green:
        a = np.arctan2(d.at[..., 0], d.at[..., 1])
        run_ = P.noise(np.stack([np.sin(a) * 1.3, np.cos(a) * 1.3, z * 0.45], -1), 0.085, 523, 3)
        patch = P.noise(d.at, 0.15, 525, 4)
        k = np.clip(step(0.05, 0.55, run_ * 0.75 + patch * 0.75 + 0.10), 0, 1)
        d.lay('skin', k * 0.86 * green, colour=GREEN, rough=0.86)
        d.lay('skin', step(0.30, 0.75, patch + 0.35 * P.noise(d.at, 0.03, 527, 2)) * 0.8 * green, colour=(0.150, 0.300, 0.225), rough=0.92)
        d.h += k * P.noise(d.at, 0.016, 529, 2) * 0.0010


OUTER = [(0.0006, -0.082), (0.085, -0.084), (0.152, -0.098), (0.196, -0.132), (0.216, -0.190), (0.226, -0.290), (0.242, -0.400), (0.270, -0.510), (0.310, -0.605), (0.358, -0.685), (0.398, -0.738), (0.410, -0.765), (0.402, -0.784)]
INNER = [(0.402, -0.784), (0.378, -0.782), (0.352, -0.735), (0.312, -0.665), (0.268, -0.580), (0.232, -0.480), (0.210, -0.360), (0.198, -0.230), (0.170, -0.160), (0.090, -0.128), (0.0006, -0.124)]
CRACK = 2.35


def outside(d):
    x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
    r = np.hypot(x, y)
    th = np.arctan2(x, -y)
    bronze(d)
    for z0, w, h in ((-0.150, 0.006, 0.0050), (-0.172, 0.0040, 0.0032), (-0.345, 0.0050, 0.0042), (-0.362, 0.0036, 0.0028), (-0.545, 0.0036, 0.0028), (-0.562, 0.0055, 0.0046), (-0.700, 0.0070, 0.0055)):
        P.ridge(d, z - z0, w * 1.3, h * 1.25)
    # Around the shoulder a row of beads, large and small by turns; around the middle eight round marks, each with a flower in it. Nothing that could be read.
    n = 44
    q = (np.mod(th / (2 * PI) * n, 1) - 0.5) * 2 * PI * r / n
    big = np.mod(np.floor(th / (2 * PI) * n), 2) < 0.5
    d.h += np.sqrt(np.clip(1 - (q * q + (z + 0.222) ** 2) / np.where(big, 0.0125, 0.0070) ** 2, 0, 1)) * np.where(big, 0.0062, 0.0040)
    n = 8
    a = (np.mod(th / (2 * PI) * n + 0.5, 1) - 0.5) * 2 * PI * r / n
    b = z + 0.452
    e = np.hypot(a, b)
    for r0, w, h in ((0.066, 0.0055, 0.0050), (0.052, 0.0030, 0.0030)):
        d.h += np.exp(-((e - r0) / w) ** 2) * h
    # Six round petals and a knob in the middle.
    for k in range(6):
        w = k * PI / 3
        u, v = a * np.cos(w) + b * np.sin(w) - 0.0275, b * np.cos(w) - a * np.sin(w)
        d.h += np.sqrt(np.clip(1 - (u / 0.0140) ** 2 - (v / 0.0095) ** 2, 0, 1)) * 0.0052
    d.h += np.sqrt(np.clip(1 - (e / 0.0085) ** 2, 0, 1)) * 0.0056
    # A wave runs round above the lip.
    d.h += np.exp(-((z + 0.632 - 0.010 * np.sin(th * 26)) / 0.0042) ** 2) * 0.0042
    P.dents(d, 0.0022, cuts=0.8)
    # Where it was struck for a hundred years it is bright.
    for a0, s in ((-1.75, 1.0), (0.4, 0.7)):
        w = np.exp(-((np.mod(th - a0 + PI, 2 * PI) - PI) * r / 0.085) ** 2 - ((z + 0.715) / 0.050) ** 2) * s
        d.lay('gold', np.clip(w * 1.5, 0, 1) * step(-0.5, 0.2, P.noise(d.at, 0.03, 531, 3)), tone=0.72, tint=(1.0, 0.72, 0.38), wear=1.5)
        d.h -= w * 0.004
    # The crack: from the lip up over the whole side, with a branch, and a cold light deep in it.
    def split(a0, z0, z1, lean, wide, seed, glow=1.0):
        up = np.clip((z - z0) / (z1 - z0), 0, 1)
        jag = 0.050 * P.noise(np.stack([z * 0 + seed, z * 0, z], -1), 0.12, 533, 3) + 0.016 * P.noise(np.stack([z * 0 + seed, z * 0, z], -1), 0.030, 535, 2)
        w = (np.mod(th - a0 + PI, 2 * PI) - PI) * r - lean * (z - z0) - jag
        half = wide * (1 - up) ** 0.7
        k = step(half + 0.0018, half - 0.0006, np.abs(w)) * (z > z0 - 0.02) * (z < z1)
        d.h -= k * 0.010
        d.h += np.exp(-((np.abs(w) - half - 0.004) / 0.004) ** 2) * (z < z1) * (z > z0 - 0.02) * 0.0022 * (1 - up)
        d.lay('void', k)
        d.lay('light', step(half * 0.75, half * 0.25, np.abs(w)) * k * step(0.96, 0.6, up) * glow, colour=COLD, power=0.95)
    split(CRACK, -0.790, -0.150, 0.10, 0.0165, 1.3)
    split(CRACK + 0.17, -0.545, -0.300, -0.75, 0.0070, 4.1)
    split(-0.70, -0.790, -0.500, -0.18, 0.0090, 7.7, 0.8)


def inside(d):
    d.lay('gold', tone=0.11, tint=(1.0, 0.66, 0.40), wear=0.5)
    P.pitted(d, 1.6)
    d.lay('skin', step(0.0, 0.5, P.noise(d.at, 0.12, 541, 3)) * 0.8, colour=np.asarray(GREEN) * 0.45, rough=0.9)
    d.lay('void', step(-0.60, -0.30, d.at[..., 2]) * 0.75)
    th = np.arctan2(d.at[..., 0], -d.at[..., 1])
    w = np.abs((np.mod(th - CRACK + PI, 2 * PI) - PI) * np.hypot(d.at[..., 0], d.at[..., 1]))
    d.lay('light', step(0.022, 0.004, w) * step(-0.25, -0.5, d.at[..., 2]) * 0.8, colour=COLD, power=0.8)


def both(d):
    """Outside and inside are one skin: from afar they are cut into the same few pieces, and neither comes through the other."""
    z, r = d.at[..., 2], np.hypot(d.at[..., 0], d.at[..., 1])
    o = np.array(OUTER)
    k = (r < np.interp(-z, -o[:, 1], o[:, 0]) - 0.012) & (z > -0.782)
    outside(d)
    h, lay = np.array(d.h), d.lay
    d.lay = lambda stuff, mask=1.0, **kw: lay(stuff, np.asarray(mask) * k, **kw)
    inside(d)
    d.lay, d.h = lay, np.where(k, d.h - h, h)


def bell(f, joint):
    n = len(f.sheets)
    f.add(joint, turned(OUTER + INNER[1:]), both, closed=True, share=1.05, fine=2.1, name='bell')
    # The loops it hangs by.
    for k in range(3):
        a = PI * k / 3
        c, s = math.cos(a), math.sin(a)
        f.add(joint, swept([(0.072 * c, 0.072 * s, -0.090), (0.078 * c, 0.078 * s, -0.040), (0.040 * c, 0.040 * s, 0.004), (0, 0, 0.014), (-0.040 * c, -0.040 * s, 0.004), (-0.078 * c, -0.078 * s, -0.040), (-0.072 * c, -0.072 * s, -0.090)], 0.0155, up=(-s, c, 0)), lambda d: bronze(d, 1.0, 0.7), closed=True, share=0.7, fine=0.6)
    f.add('t1', swept([(0, 0, 0.0), (0, 0, -0.25), (0, 0, -0.44)], lambda t: 0.0135 + 0.006 * t), plate(**IRON, dent=1.5), closed=True, share=0.5, fine=0.5)
    f.add('t1', turned([(0.0006, -0.380), (0.022, -0.388), (0.050, -0.425), (0.076, -0.485), (0.082, -0.530), (0.066, -0.578), (0.034, -0.604), (0.026, -0.640), (0.032, -0.690), (0.0006, -0.705)]), lambda d: (plate(**IRON, dent=2.5)(d), d.lay('steel', step(0.02, 0.0, np.abs(d.at[..., 2] + 0.53) - 0.012) * step(-0.2, 0.3, P.noise(d.at, 0.04, 545, 2)), tone=0.42, polish=0.6, rust=0.2)), closed=True, share=0.8, fine=0.7)
    return n


# ---------------------------------------------------------------- what carries it

def gallows(f):
    wood_ = bark(OAK, 1.6)

    def timber(d):
        wood_(d)
        d.lay('wood', step(0.15, 0.6, P.noise(d.at, 0.14, 551, 3)) * 0.5, colour=np.asarray(OAK) * 0.5)
        d.lay('moss', step(0.35, 0.7, P.noise(d.at, 0.11, 553, 3)) * 0.35)
        P.dents(d, 0.002, cuts=1.0)
    x, y, z = BELL
    top = 0.075
    f.add('chest', cast(H.hewn((0, y - 0.006, z + top), (0.545, 0.050, 0.056), ((( 1, 0, 0.7), 0.42), ((-1, 0.2, 0.6), 0.44)), 0.014, 0.012, 3), (0, y - 0.006, z + top), far=0.62, fine=(120, 160), axis=(1, 0, 0)), timber, closed=True, share=0.95, fine=0.95)
    for s in (-1, 1):
        a, b = np.array([s * 0.235, 0.200, -0.140]), np.array([s * 0.375, y - 0.070, z + 0.215])
        f.add('chest', swept([a, (a + b) / 2 + (0, 0.012, 0), b], lambda t: np.interp(t, [0, 0.5, 0.96, 1.0], [0.036, 0.040, 0.043, 0.036]), up=(0, 1, 0)), timber, closed=True, share=0.8, fine=0.75)
        # A stay from the beam down to the post, and rope around every joint.
        cx = s * 0.352
        for k in range(4):
            o = 0.021 * (k - 1.5)
            m = at(cx + o * 0.9, y - 0.036, z + top - 0.006 + 0.008 * math.sin(k * 2.1), spun(0, 0, 7 * (-1) ** k))
            q = np.linspace(0, 2 * PI, 15)
            f.add('chest', placed(swept(np.stack([0.010 * np.sin(q), 0.100 * np.sin(q), 0.074 * np.cos(q)], -1), 0.0120, up=(1, 0, 0)), m), rope(HEMP, 0.0125, 0.0026), closed=True, share=0.6, fine=0.5, small=k in (0, 3))
        for k in range(2):
            m = at(cx, y - 0.040, z + top, spun(0, 48 * (1 if k else -1), 0))
            q = np.linspace(0, 2 * PI, 15)
            f.add('chest', placed(swept(np.stack([0.080 * np.sin(q), 0.098 * np.cos(q), 0.013 * np.sin(2 * q)], -1), 0.0135, up=(0, 0, 1)), m), rope(HEMP, 0.0135, 0.0028), closed=True, share=0.6, fine=0.5)
        knot(f, 'chest', cx + s * 0.02, y - 0.128, z + top - 0.010, 0.032, HEMP, ends=0.26)
        # Its end is bound with iron, and strips of sacking hang from it.
        f.add('chest', placed(P.dome((0.020, 0.070, 0.076), (0.1, PI - 0.1), power=5), at(s * 0.486, y - 0.006, z + top)), plate(**IRON, dent=2), closed=True, share=0.7, fine=0.6)
        for k, (w, l, c) in enumerate(((0.058, 0.36, SACK), (0.046, 0.52, DARK))):
            xx = s * (0.520 - 0.075 * k)
            f.add('chest', ribbon([(xx, y - 0.060, z + top + 0.050), (xx, y - 0.075, z + 0.02), (xx + s * 0.012, y - 0.055, z - l * 0.4), (xx - s * 0.010, y - 0.030, z - l)], lambda t, w=w: w * (1 + 0.15 * np.sin(t * 7)), (0, -1, 0.1)), sacking(c, 0.05, 0.10, 0.03, False), face=(0, -1, 0), share=0.7, fine=0.7)
    # Iron straps from the beam to the loops of the bell.
    for s in (-1, 1):
        q = np.array([(0, -0.066, 0.062), (0, 0.054, 0.062), (0, 0.060, 0.010), (0, 0.034, -0.090), (0, -0.040, -0.090), (0, -0.072, 0.010), (0, -0.066, 0.062)]) + (s * 0.030, y, z + top)
        f.add('chest', swept(q, 0.0085, flat=2.1, up=(1, 0, 0)), plate(**IRON, dent=1.5), closed=True, share=0.7, fine=0.6)


def bound(f):
    """The ropes with which he carries: over the shoulders, crossed on the breast, around the belly."""
    s = drape(torso, (0, 0.0), -0.14, 0.60, far=0.6, hang=0.0, smooth=1.2)
    second = ('waist', lambda p: step(-0.02, 0.17, p[..., 2]))
    for g in (-1, 1):
        for k, o in enumerate((0.0, 0.037)):
            th = np.array([g * 2.55, g * 2.0, g * 1.25, g * 0.72, g * 0.10, -g * 0.55, -g * 1.15, -g * 1.75, -g * 2.45])
            z = np.array([0.470, 0.560, 0.585, 0.515, 0.345 + 0.01 * g, 0.215, 0.120, 0.075, 0.060]) - o
            t = np.linspace(0, 1, 33)
            th, z = np.interp(t, np.linspace(0, 1, 9), th), np.interp(t, np.linspace(0, 1, 9), z)
            from scipy.ndimage import gaussian_filter1d
            th, z = gaussian_filter1d(th, 1.6, mode='nearest'), gaussian_filter1d(z, 1.6, mode='nearest')
            f.add('hips', swept(s(th, z, 0.013 + (0.016 if g > 0 else 0)), 0.0180, up=(0, 0, 1)), rope(HEMP, 0.018, 0.0040), closed=True, second=second, share=0.7, fine=0.7, small=k == 1)
    knot(f, 'chest', 0.0, float(s(0.0, 0.330, 0.035)[1]) - 0.006, 0.125, 0.046, HEMP, ends=0.22)
    # Sacking under the ropes on the shoulders.
    for g in (-1, 1):
        f.add('chest', placed(P.dome((0.105, 0.150, 0.048), (0.002, PI / 2 + 0.35), power=2.6), at(g * 0.180, 0.018, 0.362, spun(0, g * 16, 0))), sacking(SACK, 0.02, 0.0, 0.03, True, seed=3 + g), closed=True, share=0.7, fine=0.8)
    return s


def head(f):
    def field(p):
        t = ball(p, (0, 0.012, 0.128), (0.094, 0.108, 0.104))
        t = join(t, ball(p, (0, -0.034, 0.048), (0.074, 0.076, 0.062)), 0.03)
        # The brow and the nose press through the cloth.
        t = join(t, limb(p, (-0.050, -0.076, 0.140), (0.050, -0.076, 0.140), 0.022), 0.02)
        t = join(t, ball(p, (0, -0.100, 0.096), (0.018, 0.020, 0.028)), 0.018)
        # Drawn together above, where the sack has its corner.
        t = join(t, limb(p, (0.016, 0.040, 0.205), (0.066, 0.088, 0.232), 0.036, 0.020), 0.035)
        for s in (-1, 1):
            t = join(t, ball(p, (s * 0.096, 0.012, 0.106), (0.036, 0.046, 0.050)), 0.02)
            t = less(t, ball(p, (s * 0.036, -0.106, 0.112), (0.020, 0.020, 0.013)), 0.012)
        fold = np.sin(np.arctan2(p[..., 0], p[..., 1]) * 9 + 5 * p[..., 2] / 0.1) * 0.0035 * step(0.03, -0.05, p[..., 2])
        return join(t, limb(p, (0, 0.012, -0.10), (0, 0.004, 0.02), 0.098, 0.076), 0.03) + fold

    def dress(d):
        sacking(SACK, seed=5, low=0.2)(d)
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        front = step(-0.040, -0.060, y)
        # Damp and dark where he breathes.
        d.lay('cloth', np.exp(-(np.hypot(x / 1.3, z - 0.045) / 0.045) ** 2) * front * 0.75, colour=np.asarray(SACK) * (0.30, 0.26, 0.26), dirty=1.0)
        for s in (-1, 1):
            q = np.hypot((x - s * 0.036) / 1.45, z - 0.112) + 0.0025 * P.noise(d.at, 0.012, 561, 2)
            d.lay('cloth', step(0.026, 0.013, q) * front * 0.8, colour=np.asarray(SACK) * 0.30, dirty=1.0)
            d.lay('void', step(0.0165, 0.0135, q) * front)
            d.lay('light', step(0.0092, 0.0040, np.hypot(x - s * 0.036, z - 0.112)) * front, colour=COLD, power=1.35)
        # Sewn shut over the mouth.
        R.seam(d, np.where(front > 0.5, z - 0.044 - 0.010 * np.cos(x * 40), 9.0), x, -0.046, 0.046)
        R.seam(d, np.where(front < 0.5, x - 0.01, 9.0), z, 0.0, 0.21)
    f.add('head', cast(field, (0, 0, 0.09), far=0.28, fine=(210, 190)), dress, closed=True, share=1.35, fine=1.25)
    a = np.linspace(0, 2 * PI, 27)
    skull = drape(field, (0, 0.006), -0.06, 0.24, far=0.24, hang=0.0, smooth=0.8)
    # The band that holds the wads on his ears, and the rope around his neck.
    for k, (z, tilt, turn) in enumerate(((0.162, 0.010, 2.9), (0.126, 0.050, 0.4))):
        f.add('head', swept(skull(a, z + tilt * np.cos(a - turn) + 0.004 * np.sin(3 * a), 0.006 + 0.004 * k), 0.0060, flat=3.0, up=(0, 0, 1)), sacking(DARK, patches=False), closed=True, share=0.8, fine=0.8)
    for k in range(3):
        f.add('head', swept(skull(a, -0.012 - 0.021 * k + 0.012 * np.cos(a + k), 0.012), 0.0125, up=(0, 0, 1)), rope(HEMP, 0.0125, 0.0026), closed=True, share=0.6, fine=0.6, small=k == 1)
    knot(f, 'head', 0.030, float(skull(0.3, -0.03, 0.020)[1]), -0.034, 0.028, HEMP, ends=0.20)


def log(f, joint):
    """In both hands: the beam that struck the bell."""
    def wood_(d):
        bark(np.asarray(OAK) * 1.25, 1.5)(d)
        z = d.at[..., 2]
        # Smooth and pale where it is held, and at its end the wood is beaten to threads.
        d.lay('wood', step(0.06, 0.0, np.minimum(np.abs(z + 0.02) - 0.14, np.abs(z - 0.42) - 0.12)) * 0.6, colour=np.asarray(OAK) * 1.9)
        d.lay('wood', step(1.10, 1.17, z) * 0.75, colour=np.asarray(OAK) * (2.3, 2.2, 2.0))
        d.lay('skin', step(1.05, 1.17, z) * step(0.0, 0.5, P.noise(d.at, 0.05, 571, 3)) * 0.6, colour=np.asarray(GREEN), rough=0.8)
        P.dents(d, 0.003, cuts=1.4)
    pts = [(0.010, 0.006, -0.420), (0, 0, -0.20), (0, 0, 0.0), (0, 0, 0.30), (0.004, 0, 0.62), (0.010, -0.006, 0.90), (0.012, -0.010, 1.19)]
    f.add(joint, swept(pts, soft((0, 0.036), (0.10, 0.034), (0.26, 0.0315), (0.50, 0.0325), (0.62, 0.050), (0.72, 0.072), (0.90, 0.082), (1, 0.078)), up=(0, 1, 0), tips=(0.02, 0.012)), wood_, closed=True, share=1.0, fine=1.0)
    for z, r, w in ((0.700, 0.0735, 0.030), (0.880, 0.0830, 0.034), (1.090, 0.0850, 0.040)):
        f.add(joint, turned([(r - 0.004, w), (r + 0.007, w - 0.004), (r + 0.0085, 0), (r + 0.007, 0.004 - w), (r - 0.004, -w)], place=(0.010, -0.007, z)), plate(**IRON, dent=2.4, sides='TB', rivet=(0.012, 0.070, 0.0070, 'steel')), closed=True, free='TB', share=0.8, fine=0.75)
    for z in (-0.075, 0.075, 0.345, 0.495):
        for k in range(3):
            q = np.linspace(0, 2 * PI, 13)
            f.add(joint, placed(swept(np.stack([0.0385 * np.sin(q), -0.0385 * np.cos(q), 0 * q], -1), 0.0088, up=(0, 0, 1)), at(0, 0, z + 0.0165 * (k - 1), spun(4 * (-1) ** k, 3, 40 * k))), rope(HEMP, 0.0095, 0.002), closed=True, share=0.5, fine=0.42, small=k == 1)
    # A cut end of the rope by which it once hung.
    line(f, joint, [(0.0, 0.075, 0.780), (0.02, 0.120, 0.760), (0.03, 0.135, 0.66), (0.01, 0.150, 0.52)], 0.0150, HEMP, up=(1, 0, 0))
    a = np.linspace(0, 2 * PI, 15)
    f.add(joint, placed(swept(np.stack([0.090 * np.sin(a), -0.086 * np.cos(a), 0 * a], -1), 0.0150, up=(0, 0, 1)), at(0.008, -0.004, 0.785, spun(6, 4, 0))), rope(HEMP, 0.015, 0.0032), closed=True, share=0.6, fine=0.5)


def ringer():
    lean = hung('chest', *BELL, spun(LEAN, 0, 0))
    f = Figure('ringer', 1536, (9000, 2100), seed=171, pose=dict(size=SIZE, far=0.4, pose=dict(weapon=((-1.0, -0.6, 1.0), (0, 0, 1)), more=dict(heart=lean, t1=hung('heart', 0, 0, -0.150)))))
    # From high above the mouth of the bell is the first thing one sees of him: it stays round in the model for afar as well.
    grid = f._grid
    f._grid = lambda q, tol, coarse: grid(q, tol / (2.6 if coarse and q.name == 'bell' else 1), coarse)
    f.quality, f.small = (72, 68, 60), 384
    f.add('hips', cast(torso, (0, 0, 0.27), far=0.66, fine=(230, 210)), flesh(), closed=True, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])), share=0.95, fine=1.15)
    arm = swept([(0.090, 0.004, 0.012), (0.010, 0.003, 0.014), (-0.012, 0.0, -0.13), (0, 0.006, -0.29), (0, 0, -0.41), (0, 0, -0.585)], lambda t: soft((0, 0.070), (0.12, 0.108), (0.24, 0.106), (0.38, 0.090), (0.52, 0.069), (0.64, 0.088), (0.82, 0.068), (1, 0.056))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    f.add('arm_r', arm, flesh(), closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-0.235, -0.345, p[..., 2])), share=0.85, fine=0.95)
    leg = swept([(0, 0, 0.070), (0, 0, 0.0), (0, -0.006, -0.17), (0, -0.004, -0.360), (0, 0.014, -0.48), (0, 0.004, -0.715)], lambda t: soft((0, 0.094), (0.10, 0.126), (0.28, 0.120), (0.46, 0.092), (0.55, 0.082), (0.68, 0.098), (0.86, 0.076), (1, 0.064))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    knee = ('knee_r', lambda p: step(-0.310, -0.430, p[..., 2]))
    f.add('thigh_r', leg, flesh(0.9, dust=(-0.40, -0.70)), closed=True, mirror='thigh_l', second=knee, share=0.6, fine=0.85)
    A.hand(f, flesh(0.80), finger=flesh(0.74), big=1.62)
    R.barefoot(f, flesh(0.62), 1.34, 0.025)
    # Trousers of sacking, tied under the knee, and rags around the shins.
    wide_leg = over(leg, lambda th, v: 0.018 + 0.036 * np.sin(np.clip(v * 1.15, 0, 1) * PI) ** 1.0 + 0.008 * np.sin(5 * th + 7 * v))
    f.add('thigh_r', lambda u, v: wide_leg(u, lerp(0.06, 0.66, v)), sacking(DARK, 0.05, 0.05, seed=1), closed=True, free='B', thick=0.004, mirror='thigh_l', second=knee, share=0.75, fine=0.95)
    rag = over(leg, lambda th, v: 0.008 + 0.005 * np.sin(3 * th + 30 * v))
    f.add('thigh_r', lambda u, v: rag(u, lerp(0.60, 0.985, v)), bands(np.asarray(SACK) * 0.72, wide=0.052, tilt=0.5, dirty=1.0, seed=7), closed=True, mirror='thigh_l', second=knee, share=0.65, fine=0.9)
    for k in range(3):
        q = np.linspace(0, 2 * PI, 15)
        f.add('shin_r', placed(swept(np.stack([0.100 * np.sin(q), 0.004 - 0.100 * np.cos(q), 0 * q], -1), 0.0105, up=(0, 0, 1)), at(0, 0.006, -0.062 - 0.019 * k, spun(4 * (-1) ** k, 5, 0))), rope(HEMP, 0.0105, 0.0022), closed=True, mirror='shin_l', share=0.5, fine=0.45, small=k == 1)
    # Rope wound around his forearms against the pull.
    for k in range(7):
        q = np.linspace(0, 2 * PI, 15)
        r = np.interp(k, [0, 6], [0.090, 0.072])
        f.add('fore_r', placed(swept(np.stack([r * np.sin(q), 0.003 - r * np.cos(q), 0.007 * np.sin(q)], -1), 0.0112, up=(0, 0, 1)), at(0, 0, -0.070 - 0.0215 * k, spun(4 * math.sin(k * 2.2), 5, 0))), rope(HEMP, 0.0112, 0.0024), closed=True, mirror='fore_l', share=0.55, fine=0.42, small=k % 2 == 1)
    big = Loft([(-0.45, 0.285, 0.250, 0.250, 2.1), (-0.20, 0.258, 0.228, 0.226, 2.1), (-0.10, 0.240, 0.218, 0.208, 2.1), (0.0, 0.228, 0.215, 0.186, 2.1), (0.08, 0.226, 0.232, 0.176, 2.1), (0.16, 0.226, 0.24, 0.17, 2.1)])
    A.skirt(f, sacking(SACK, 0.13, 0.12, 0.06, seed=2), loft=big, long=0.53, off=0.012, folds=0.026, waves=9, seed=23, spread=0.05, share=0.8, fine=0.95)
    G.strip(f, lambda d: (hide((0.085, 0.045, 0.026), sew=True, wear=1.2, sides='LRB')(d), P.torn(d, 0.03, 0.05, 0.02)), wide=0.250, long=0.600, out=0.262, z=0.035, seed=17, folds=0.010, share=0.95)
    q = np.linspace(0, 2 * PI, 31)
    ss = drape(torso, (0, -0.010), -0.16, 0.56, hang=0.0)
    for k in range(3):
        f.add('hips', swept(ss(q, 0.052 - 0.045 * np.maximum(0, np.cos(q)) ** 2 + 0.033 * k - 0.030, 0.026), 0.0178, up=(0, 0, 1)), rope(HEMP, 0.018, 0.004), closed=True, share=0.6, fine=0.7, small=k == 1)
    knot(f, 'hips', *ss(-0.55, 0.030, 0.050), 0.046, HEMP, ends=0.34)
    # From under the bell a long rag falls down behind his legs.
    names = ('cloak', 'cloak1', 'cloak2', 'cloak3')

    def tail(u, v):
        s_ = lerp(0.46, 1.26, v)
        th = (u - 0.5) * 2
        x = th * (0.205 + 0.05 * v)
        y = 0.215 + 0.05 * v - 0.075 * th * th + 0.020 * np.sin(th * 9 + 2.5 * v) * (0.4 + v)
        return np.stack([x, y, 0.015 - s_], -1)
    f.add('cloak', tail, sacking(np.asarray(SACK) * 0.70, 0.12, 0.10, 0.06, seed=9), face=(0, 1, 0.1), chain=(lambda p: np.maximum(0, (0.015 - p[..., 2]) / 0.3 - 0.5), names), share=0.8, fine=0.95)
    gallows(f)
    bound(f)
    head(f)
    bell(f, 'heart')
    log(f, 'weapon')
    return f
