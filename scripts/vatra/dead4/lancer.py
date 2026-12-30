"""The lancer: a dead man who still stands in the row. A shield of boards as tall as his chin and narrow, held together by bones, a long spear,
scraps of mail, and a hat of iron with a brim that hangs."""
from common import *

DYE = (0.036, 0.050, 0.062)
RUST = dict(tone=0.17, polish=0.32, rust=0.9, wear=1.0)


def mail(size=0.0125, holes=0.30, rag=0.07, tone=0.22):
    def dress(d):
        P.rings(d, size, tone=tone, rust=0.75)
        keep = (1 - step(0.10, 0.0, d.ring) * 0.0).astype(np.float32)
        P.torn(d, rag, 0.050, holes)
        d.alpha = np.minimum(d.alpha, keep)
    return dress


def hat(f):
    """A bowl of eight plates with a ridge over each seam, a brim that has sunk on one side, and mail behind."""
    bowl = Loft([(0.120, 0.104, 0.122, 0.136), (0.165, 0.103, 0.121, 0.135), (0.215, 0.090, 0.106, 0.120), (0.262, 0.062, 0.073, 0.084), (0.300, 0.030, 0.035, 0.040), (0.322, 0.012, 0.014, 0.016), (0.330, 0.0006, 0.0006, 0.0006)])

    def plates(d):
        plate(**RUST, dent=2.0)(d)
        q = (np.mod(d.u * 8, 1) - 0.5) / 8 * np.maximum(d.wide * (0.15 + 0.85 * d.v), 0.01)
        P.ridge(d, q, 0.0042, 0.0046)
        k = np.abs(np.abs(q) - 0.011)
        r = np.hypot(k, np.mod(d.t, 0.026) - 0.013)
        d.h += step(0.0040, 0.0026, r) * step(0.12, 0.2, d.v) * 0.0022
    f.add('head', on(bowl, PI, 3 * PI, 0.3298, 0.140, 0.004), plates, closed=True, share=1.15, fine=1.1)

    def brim(u, v):
        a = 2 * PI * u
        sag = 0.020 * np.sin(a - 0.7) + 0.010 * np.sin(3 * a + 0.5)
        r = lerp(0.112, 0.232 + 0.010 * np.cos(2 * a) + 0.004 * np.sin(5 * a), v)
        z = 0.158 - 0.058 * v ** 1.25 - 0.012 * v * np.cos(a) + sag * v ** 1.5
        return np.stack([r * np.sin(a) * 0.96, 0.008 - r * 1.05 * np.cos(a), z], -1)

    def rim(d):
        plate(**RUST, dent=2.6, sides='B', roll=0.0050, rivet=(0.018, 0.045, 0.0040, 'steel'))(d)
        P.groove(d, d.t - 0.018, 0.003, 0.0016)
        # A bite out of it, and rust that has gone through.
        a = np.mod(d.u - 0.30 + 0.5, 1) - 0.5
        cut = np.hypot(a * 1.3, d.b - 0.0) - 0.030 + P.noise(d.at, 0.02, 461, 2) * 0.008
        P.torn(d, 0.006, 0.04, 0.10, 'B')
        d.alpha = np.minimum(d.alpha, step(-0.001, 0.0015, cut)).astype(np.float32)
    f.add('head', brim, rim, closed=True, free='B', thick=0.0045, share=1.05, fine=1.2, face=(0, 0, 1))
    # A nail of bone on top.
    f.add('head', swept([(0, 0, 0.318), (0.002, 0.004, 0.352), (0.006, 0.014, 0.392)], soft((0, 0.0125), (0.2, 0.0140), (0.35, 0.0085), (1, 0.001)), tips=(0.05, 0.02)), G.bony((0.42, 0.36, 0.25), 0.9), closed=True, share=0.9, fine=0.6)
    fall = Loft([(-0.20, 0.170, 0.128, 0.150), (-0.08, 0.128, 0.112, 0.138), (0.04, 0.108, 0.118, 0.132), (0.15, 0.106, 0.122, 0.132)])
    f.add('head', on(fall, 0.95, 2 * PI - 0.95, 0.146, -0.150, lambda u, v: 0.004 + 0.007 * v * np.sin(u * 34)), mail(0.0115, 0.16, 0.045), share=0.9, fine=0.8, second=('neck', lambda p: step(0.02, -0.12, p[..., 2]) * 0.8))


def boards(f):
    """The shield, on the joint `off`: its front to -y, z up. It stands upright, whatever the arm does (animation/breeds/lancer.ts)."""
    tops = (0.500, 0.590, 0.625, 0.560, 0.440)
    lows = (-0.560, -0.660, -0.700, -0.675, -0.590)
    wide = 0.0465
    for i in range(5):
        x = (i - 2) * 0.0905
        y = -0.052 + 0.95 * x * x
        turn = spun(0, (0.8, -0.5, 0.3, -0.7, 1.1)[i], math.degrees(math.atan(1.9 * x)))
        z1, z0 = tops[i], lows[i]
        prof = Loft([(z0, wide * 0.90, 0.0125, 0.0125, 5), (z0 + 0.05, wide, 0.0140, 0.0140, 5), (0, wide * 0.985, 0.0140, 0.0140, 5), (z1 - 0.06, wide * 0.98, 0.0135, 0.0135, 5), (z1, wide * 0.93, 0.0100, 0.0100, 5)])

        def dress(d, i=i, z1=z1, z0=z0):
            bark((0.088, 0.060, 0.038) if i % 2 else (0.110, 0.076, 0.048), 1.3)(d)
            x_, z = d.at[..., 0], d.at[..., 2]
            # A round sign that nobody remembers, over all five boards: a ring, a ring of dots in it, a flower of seven petals, and a dot in a small ring.
            # Ochre, rubbed off along the grain, and more of it gone towards the ground.
            X, Z = x_, z - 0.165
            r, a = np.hypot(X, Z), np.arctan2(X, Z)
            ink = step(0.0085, 0.0055, np.abs(r - 0.150))
            q = (np.mod(a / (2 * PI) * 21 + 0.5, 1) - 0.5) * 2 * PI / 21 * 0.124
            ink = np.maximum(ink, step(0.0090, 0.0062, np.hypot(q, r - 0.124)))
            q = np.abs((np.mod(a / (2 * PI) * 7 + 0.5, 1) - 0.5) * 2 * PI / 7 * r)
            long = np.clip((r - 0.040) / 0.064, 0, 1)
            ink = np.maximum(ink, step(0.0015, -0.0015, q - 0.0215 * np.sin(PI * long ** 0.85)) * (r > 0.040) * (r < 0.104))
            ink = np.maximum(ink, np.maximum(step(0.0065, 0.0040, np.abs(r - 0.027)), step(0.0115, 0.0085, r)))
            grain = P.noise(np.stack([x_ * 7, d.at[..., 1] * 7, z * 0.7], -1), 0.05, 463, 3)
            gone = 0.55 * grain + 0.55 * P.noise(d.at, 0.085, 471, 2) - 0.9 * Z
            k = ink * (1 - 0.88 * step(0.02, 0.24, gone)) * (np.cos(2 * PI * d.u) < -0.1)
            d.lay('cloth', k * 0.80, colour=(0.40, 0.235, 0.080), fade=0.6, dirty=0.6)
            # Where iron has met it.
            for a, b, c, l in ((0.9, 0.03, 0.30, 0.13), (-0.5, -0.05, -0.05, 0.10), (2.2, 0.08, -0.28, 0.12), (-1.1, -0.10, 0.36, 0.09)):
                w = np.abs((X - b) * math.sin(a) + (z - c) * math.cos(a)) + np.maximum(0, np.hypot(X - b, z - c) - l) * 0.5
                d.h -= np.exp(-(w / 0.0030) ** 2) * 0.0045
                d.lay('wood', np.exp(-(w / 0.0040) ** 2) * 0.8, colour=(0.20, 0.145, 0.090))
            split = P.noise(np.stack([d.s * 5, d.s * 0 + i, d.s * 0], -1), 0.05, 467, 3)
            d.alpha = np.minimum(d.alpha, step(-0.001, 0.001, d.o - 0.028 - 0.050 * split)).astype(np.float32)
            d.alpha = np.minimum(d.alpha, step(-0.001, 0.001, d.b - 0.012 - 0.030 * split)).astype(np.float32)
            d.lay('wood', step(-0.05, 0.05, 0.05 - z + z0) * 0.8, colour=(0.034, 0.026, 0.018))
        f.add('off', placed(on(prof, PI, 3 * PI, z1, z0), at(x, y, 0, turn)), dress, closed=True, share=0.95, fine=0.8)
    # Two bones across it, tied on.
    bone = G.bony((0.50, 0.42, 0.29), 0.95)
    for k, (z, l, r, tilt) in enumerate(((0.345, 0.262, 0.0125, 3), (-0.330, 0.252, 0.0135, -4))):
        t = math.tan(math.radians(tilt))
        R.shank(f, 'off', [(-l, -0.112 + 0.95 * l * l * 0.9, z - l * t), (-0.10, -0.090, z - 0.10 * t), (0, -0.081, z), (0.10, -0.090, z + 0.10 * t), (l, -0.112 + 0.95 * l * l * 0.9, z + l * t)], r, bone, knob=2.0)
        for x in (-0.136, 0.045, 0.136):
            y = -0.066 + 0.95 * x * x
            for q in (-1, 1):
                a = np.linspace(0, 2 * PI, 9)
                f.add('off', swept([(x + q * 0.022 * math.sin(b), y - 0.010 - 0.024 * math.cos(b), z + x * t + 0.030 * math.sin(b)) for b in a], 0.0052, up=(0, 1, 0)), rope((0.095, 0.070, 0.042), 0.0052, 0.0012), closed=True, share=0.6, fine=0.42, small=True)
    # Ribs along its upper edge, like a comb.
    for x, h, lean in ((-0.170, 0.105, -0.05), (-0.060, 0.135, -0.02), (0.065, 0.130, 0.03), (0.150, 0.110, 0.07)):
        z = 0.400 + 0.10 * (abs(x) < 0.1)
        f.add('off', swept([(x, -0.050 + 0.95 * x * x, z - 0.02), (x + lean * 0.4, -0.074 + 0.95 * x * x, z + 0.10), (x + lean, -0.052 + 0.95 * x * x, z + 0.10 + h)], soft((0, 0.0095), (0.5, 0.0085), (0.85, 0.0060), (1, 0.001)), flat=1.4, up=(0, 1, 0), tips=(0.03, 0.02)), bone, closed=True, share=0.8, fine=0.6)
    # Iron at its foot and straps for the arm.
    arc = lambda x: -0.052 + 0.95 * x * x
    f.add('off', lambda u, v: (lambda x: np.stack([x, arc(x) - 0.021, lerp(-0.500, -0.545, v) - 0.03 * np.cos(x * 9)], -1))(lerp(-0.222, 0.222, u)), lambda d: (plate(**RUST, sides='TB', rivet=(0.022, 0.060, 0.0052, 'steel'), dent=2)(d), R.eaten(d, 0.008, 0.04, 'TB', 0.06)), free='LRTB', thick=0.005, face=(0, -1, 0), share=0.8, fine=0.7)
    for x in (-0.055, 0.075):
        f.add('off', ribbon([(x, arc(x) + 0.012, 0.075), (x, arc(x) + 0.085, 0.045), (x, arc(x) + 0.100, 0.0), (x, arc(x) + 0.085, -0.045), (x, arc(x) + 0.012, -0.075)], 0.036, (0, 1, 0)), hide((0.050, 0.030, 0.018)), free='LR', thick=0.004, share=0.6, fine=0.6, small=True)


def spear(f, long=1.86, back=0.98):
    """Held at 0, its point along +z."""
    path = curve([(0, 0, long - 0.22), (0.004, 0.003, 0.9), (-0.004, -0.002, 0.1), (0.003, 0, -0.5), (0, 0, -back)])
    f.add('weapon', swept(path, soft((0, 0.0130), (0.35, 0.0165), (0.8, 0.0175), (1, 0.0150)), up=(0, 1, 0), tips=(0.004, 0.004)), bark((0.120, 0.082, 0.050), 1.0), closed=True, share=0.55, fine=0.55)
    arms.grip(f, -0.105, 0.110, 0.0195, colour=(0.040, 0.027, 0.018), turns=11)
    iron = lambda d: (d.lay('steel', tone=0.26, polish=0.45, rust=0.8, wear=1.3), P.pitted(d, 1.6), P.ridge(d, d.s - d.wide * 0.5, 0.005, 0.0028))
    # A long leaf with two hooks under it that keep whoever is on it away.
    wide = lambda t: (np.interp(t, [0, 0.12, 0.30, 0.55, 0.9, 1.0], [0.012, 0.020, 0.036, 0.031, 0.010, 0.0008]),) * 2
    for s in (1, -1):
        def leaf(u, v, s=s):
            t = np.clip(v, 0, 1)
            w = wide(t)[0] * (1 - 0.16 * np.exp(-np.abs((t - 0.62) / 0.018) ** 1.5) * (u > 0.5))
            q = np.interp(u, [0, 0.25, 0.5, 0.75, 1.0], [0.05, 0.55, 1.0, 0.55, 0.05])
            return np.stack([lerp(-1, 1, u) * w, s * (0.0085 * (1 - 0.6 * t)) * q, long - 0.21 + 0.40 * t], -1)
        f.add('weapon', leaf, iron, face=(0, s, 0), share=1.4, fine=1.0)
        arms.spike(f, (s * 0.010, 0, long - 0.235), (s * 0.072, 0, long - 0.165), 0.0105, bend=(s * 0.006, 0, -0.012), tone=0.16)
    f.add('weapon', turned([(0.0135, long - 0.165), (0.0175, long - 0.20), (0.0205, long - 0.27), (0.0185, long - 0.33), (0.0150, long - 0.335)]), plate(**RUST, roll=0, rivet=None), closed=True, share=0.9, fine=0.7)
    arms.spike(f, (0, 0, -back + 0.04), (0, 0, -back - 0.12), 0.0175, tone=0.14)
    # What he has tied under the point: cord, a few finger bones, a rag of the colour of the row.
    line(f, 'weapon', [(0.019 * math.cos(a), 0.019 * math.sin(a), long - 0.40 - 0.0035 * a) for a in np.linspace(0, 6 * PI, 25)], 0.0045, small=True, fine=0.4)
    rag = lambda d: (wool(DYE, fade=0.9, dirty=0.9, low=0.2, creases=1.8)(d), P.torn(d, 0.09, 0.035, 0.24, 'LRB'))
    f.add('weapon', lambda u, v: np.stack([0.018 + 0.010 * np.sin(v * 5 + u * 2), lerp(-0.010, 0.050 + 0.030 * v, u) + 0.018 * np.sin(v * 6), long - 0.42 - 0.34 * v + 0.05 * u], -1), rag, share=0.8, fine=0.8, face=(1, 0, 0))


def lancer():
    f = Figure('lancer', 1024, (8600, 1950), seed=131, pose=dict(pose=dict(
        # The shield is lit away from the body, as it is seen.
        more=dict(off=hung(None, 0.62, -0.62, 1.02)), hand_l=(0.62, -0.42, 1.05), weapon=((-0.72, -0.30, 1.05), (0, 0, 1)))))
    f.quality, f.small = (74, 72, 66), 256
    pale = (0.545, 0.470, 0.345)
    R.skeleton(f, pale, missing=((4, -1), (6, 1)))
    G.skull(f, pale, eyes=COLD, old=0.9, open_=0.18, share=1.2, bright=1.4)
    # Mail over the shoulders, down to the lowest ribs in front, longer behind. What is under it shows through the holes.
    body = Loft([(-0.14, 0.150, 0.108, 0.112, 2.1), (-0.02, 0.158, 0.114, 0.116, 2.15), (0.10, 0.168, 0.118, 0.120, 2.2), (0.20, 0.186, 0.116, 0.122, 2.3), (0.275, 0.196, 0.104, 0.116, 2.3), (0.325, 0.150, 0.086, 0.100, 2.1), (0.360, 0.092, 0.074, 0.086, 2.0)])
    f.add('chest', on(body, PI, 3 * PI, 0.352, lambda u: 0.010 - 0.080 * np.abs(np.mod(u, 1) - 0.5) * 2 + 0.03 * np.sin(u * 19), lambda u, v: 0.008 + 0.005 * v * np.sin(u * 44)), mail(0.0125, 0.34, 0.080), closed=True, share=0.85, fine=0.9)
    A.sleeve(f, mail(0.0125, 0.30, 0.060), loft=Loft([(-0.29, 0.046), (-0.16, 0.046), (-0.06, 0.054), (0.0, 0.060), (0.06, 0.054)]), off=0.004, end=-0.215, folds=0.003, share=0.75)
    # A coat of the colour of the row, and under it the rest of the mail.
    A.skirt(f, mail(0.0125, 0.26, 0.10), loft=R.THIN, long=0.30, off=0.008, folds=0.012, waves=7, seed=9, spread=0.020, share=0.7, fine=0.7)

    def coat(d):
        wool(DYE, fade=0.9, dirty=1.0, low=0.5, creases=1.8)(d)
        P.border(d, 0.014, 0.0008, 'B', 'cloth', None, colour=(0.24, 0.135, 0.042))
        P.torn(d, 0.19, 0.055, 0.30)
    A.skirt(f, coat, loft=R.THIN, long=0.60, off=-0.002, folds=0.026, waves=7, seed=9, spread=0.050, share=0.7, fine=0.8)
    A.belt(f, 'hips', R.THIN, 0.040, 0.026, 0.046, colour=(0.044, 0.027, 0.017), stuff='steel', tilt=0.012)
    # A cape of the same cloth from one shoulder to the other, short, in rags.
    with since(f):
        def cape(d):
            wool(DYE, fade=0.9, dirty=0.9, low=0.6, creases=2.0)(d)
            P.torn(d, 0.20, 0.060, 0.32)
        A.cloak(f, cape, half=1.05, long=0.66, waves=7, seed=19, folds=0.030, spread=0.05, top=0.006, r=0.17, fine=0.8, share=0.65)
    # Iron on the shins, one shoulder.
    n = len(f.sheets)
    thin = Loft([(-0.46, 0.036, 0.040, 0.036), (-0.36, 0.036, 0.038, 0.036), (-0.20, 0.044, 0.046, 0.046), (-0.08, 0.046, 0.050, 0.044), (0.0, 0.046, 0.054, 0.044)])
    f.add('shin_r', on(thin, -1.75, 1.75, lambda u: -0.050 + 0.016 * np.cos((u - 0.5) * 2 * PI), -0.400, lambda u, v: 0.006 + 0.008 * np.exp(-((u - 0.5) / 0.05) ** 2) * (1 - 0.6 * v)), lambda d: (plate(**RUST, dent=2.2, roll=0.0042)(d), R.eaten(d, 0.010, 0.05, 'LRB', 0.10)), free='LRTB', thick=0.0035, mirror='shin_l', share=0.75, fine=0.8)
    for z in (-0.120, -0.300):
        p, q = A.around(thin, z, 0.002, 1.7, 2 * PI - 1.7, n=9)
        k = curve(q)
        f.add('shin_r', ribbon(p, 0.020, lambda a, t, k=k: k(t)), hide((0.045, 0.028, 0.018), sew=False), free='LR', thick=0.003, mirror='shin_l', small=True, fine=0.5, share=0.5, into=0.004)
    with group(f, 1):
        R.lone_pauldron(f)
    hat(f)
    with group(f, 2):
        # A skull at the belt, for company.
        G.skull(f, (0.36, 0.29, 0.19), m=at(-0.165, -0.075, -0.085, spun(0, 0, -62), 0.42), joint='hips', share=0.8, old=1.0, small=True)
        line(f, 'hips', [(-0.150, -0.085, 0.030), (-0.166, -0.082, -0.005), (-0.166, -0.078, -0.040)], 0.0050, small=True, fine=0.4)
    boards(f)
    spear(f)
    return f
