"""The dancer with the sickles: light, long in the leg, wound into the linen of the desert from the toes to the neck. The ends have come loose and
fly after it. Rings of bronze on arms and legs, and before the face a smooth plate of burnt clay."""
from common import *

LINEN = (0.385, 0.305, 0.200)
WEAR = (0.235, 0.175, 0.110)
BLUE = (0.020, 0.062, 0.092)
OCHRE = (0.40, 0.190, 0.045)
CLAY = (0.300, 0.142, 0.082)
SIZE = dict(hipz=1.005, thigh=0.482, shin=0.478, waist=0.195, neck=0.352, sh=0.196, hip=0.098)


def torso(p):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    t = ball(p, (0, 0.006, 0.352), (0.142, 0.098, 0.165))
    t = join(t, ball(p, (0, -0.006, 0.150), (0.104, 0.080, 0.140)), 0.07)
    t = join(t, ball(p, (0, 0.014, 0.012), (0.142, 0.112, 0.105)), 0.07)
    t = join(t, limb(x, (0.030, 0.006, 0.475), (0.166, 0.006, 0.468), 0.050, 0.046), 0.05)
    t = join(t, ball(x, (0.058, -0.066, 0.372), (0.066, 0.044, 0.054)), 0.045)
    t = join(t, ball(x, (0.070, 0.070, 0.350), (0.072, 0.040, 0.095)), 0.05)
    t = join(t, limb(x, (0.110, 0.012, 0.498), (0.028, 0.006, 0.552), 0.034, 0.040), 0.04)
    return join(t, limb(p, (0, 0.008, 0.500), (0, 0.000, 0.610), 0.050, 0.044), 0.035)


def wound(seed=0, wide=0.034, tilt=0.35, tone=1.0, dust=None):
    linen = bands(np.asarray(LINEN) * tone, wide=wide, tilt=tilt, dirty=0.75, seed=seed, shade=0.55, fade=0.55)

    def dress(d):
        linen(d)
        # Old turns among the newer ones, and the dust of the road from below.
        d.lay('cloth', step(0.10, 0.45, P.noise(d.at, 0.14, 351 + seed, 3)) * 0.55, colour=np.asarray(WEAR) * tone, fade=0.6, dirty=0.8)
        if dust:
            d.lay('cloth', step(dust[0], dust[1], d.at[..., 2] + 0.10 * P.noise(d.at, 0.07, 353, 3)) * 0.75, colour=(0.105, 0.068, 0.042), fade=0.7, dirty=1.0)
    return dress


def ragged(colour, deep=0.05, holes=0.10, trim=None, size=0.030, sides='B', low=0.4, side=0.005):
    def dress(d):
        wool(colour, fade=0.8, dirty=0.7, low=low, creases=1.5)(d)
        if trim:
            P.border(d, 0.0085, 0.0010, 'LR', 'cloth', None, colour=trim)
            # Small strokes across the end, woven in.
            q = np.abs(np.mod(d.b / 0.030, 1) - 0.5)
            d.lay('cloth', step(0.20, 0.10, q) * step(0.20, 0.17, d.b) * step(0.045, 0.060, d.b), colour=trim, fade=0.6, dirty=0.6)
        keep = d.alpha
        P.torn(d, deep, size, holes, sides)
        a = np.minimum(keep, d.alpha)
        if side and deep:
            # Threads have come out of its long edges as well.
            d.alpha = a
            P.torn(d, side, 0.020, 0, 'LR')
            a = np.minimum(a, d.alpha)
        d.alpha = a
    return dress


def bronze(d, k=1.0):
    d.lay('gold', tone=0.24, tint=(1.0, 0.70, 0.38))
    P.pitted(d, 1.2)
    d.lay('gold', step(0.05, 0.4, P.noise(d.at, 0.03, 331, 3)) * 0.5, tone=0.10, tint=(0.95, 0.74, 0.50))
    d.h += np.sin(d.u * 2 * PI * 14 + 0.6) * 0.0007


def bangle(f, joint, z, r, thick=0.0058, tilt=(0, 0), mirror=None, y=0.0, small=False):
    a = np.linspace(0, 2 * PI, 19)
    f.add(joint, placed(swept(np.stack([r * np.sin(a), -r * np.cos(a), 0 * a], -1), thick, up=(0, 0, 1)), at(0, y, z, spun(tilt[0], tilt[1], 0))), bronze, closed=True, share=0.9, fine=0.45, mirror=mirror, small=small)


def sickle(f, joint):
    """The handle at 0; it bends forward, away over whoever it reaches for, and is sharp on the inside."""
    def iron(d):
        d.lay('steel', tone=0.40, polish=0.60, rust=0.24, wear=1.2)
        P.pitted(d, 1.2)
        # The edge has been ground so often that it is another colour.
        d.lay('steel', step(0.62, 0.74, d.u), tone=0.62, polish=0.66, rust=0.05, wear=0.6)
        P.groove(d, (d.u - 0.22) * d.wide, 0.0050, 0.0022)
        P.dents(d, 0.0010, cuts=1.2)
    path = [(0, 0.004, 0.085), (0, 0.048, 0.180), (0, 0.078, 0.305), (0, 0.040, 0.450), (0, -0.080, 0.556), (0, -0.245, 0.575), (0, -0.390, 0.500), (0, -0.468, 0.375)]
    arms.leafblade(f, path, lambda t: (np.interp(t, [0, 0.12, 0.45, 0.8, 1.0], [0.012, 0.014, 0.024, 0.016, 0.001]), np.interp(t, [0, 0.10, 0.18, 0.5, 0.8, 1.0], [0.010, 0.013, 0.040, 0.052, 0.032, 0.001])), 0.0058, iron, joint=joint, side=(-1, 0, 0), share=1.2, fine=1.15)
    arms.grip(f, -0.118, 0.080, 0.0165, joint=joint, colour=(0.050, 0.022, 0.016), turns=12)
    f.add(joint, turned([(0.012, 0.012), (0.0215, 0.006), (0.0235, -0.004), (0.017, -0.012)], place=(0, 0, 0.086)), bronze, closed=True, share=0.9, fine=0.6)
    # A ring at its end, and a strip of cloth in the ring.
    a = np.linspace(0, 2 * PI, 15)
    f.add(joint, swept(np.stack([0 * a, 0.026 * np.sin(a), -0.146 + 0.026 * np.cos(a)], -1), 0.0056, up=(1, 0, 0)), bronze, closed=True, share=0.8, fine=0.5)
    f.add(joint, ribbon([(0, 0, -0.166), (0.012, 0.022, -0.235), (-0.006, 0.030, -0.315), (0.010, 0.052, -0.400)], lambda t: 0.030 + 0.006 * t, (1, 0.2, 0)), ragged(BLUE, 0.022, 0.05, OCHRE), face=(1, 0, 0), share=0.7, fine=0.6)


def head(f):
    n = len(f.sheets)

    def field(p):
        t = ball(p, (0, 0.012, 0.128), (0.078, 0.094, 0.092))
        t = join(t, ball(p, (0, -0.024, 0.064), (0.054, 0.058, 0.060)), 0.03)
        return join(t, limb(p, (0, 0.012, -0.07), (0, 0.010, 0.05), 0.050, 0.050), 0.03)
    f.add('head', cast(field, (0, 0, 0.09), far=0.2, fine=(150, 130)), wound(5, 0.024, 0.9, 0.92), closed=True, share=0.9, fine=1.0)

    # The face that is none: an even curve of clay, one crack through it, and the marks of the thumbs that made it.
    def clay(d):
        c = np.asarray(CLAY)
        d.lay('stone')
        d.lay('skin', colour=c, rough=0.66)
        d.lay('skin', step(-0.1, 0.5, P.noise(d.at, 0.09, 341, 3)) * 0.55, colour=c * (1.35, 1.40, 1.45), rough=0.58)
        d.lay('skin', step(0.15, 0.6, P.noise(d.at + 3, 0.05, 343, 3)) * 0.5, colour=c * 0.52, rough=0.6)
        d.h += P.noise(d.at, 0.030, 345, 2) * 0.0009
        x, z = d.at[..., 0], d.at[..., 2]
        w = x - 0.022 - 0.35 * (z - 0.10) - 0.012 * P.noise(d.at, 0.035, 347, 3)
        d.h -= np.exp(-(w / 0.0012) ** 2) * step(0.075, 0.105, z) * 0.0030
        d.lay('void', np.exp(-(w / 0.0010) ** 2) * step(0.075, 0.105, z) * 0.9)
        fine_ = step(0.0008, 0.0001, P.cells(d.at, 0.030, 5)) * step(0.0, 0.4, P.noise(d.at, 0.08, 349, 2))
        d.h -= fine_ * 0.0006
        d.lay('void', fine_ * 0.35)
        # Rubbed pale where it stands out, dark towards the edge.
        d.lay('skin', step(0.030, 0.004, d.edge('LRTB')) * 0.75, colour=c * 0.38, rough=0.7)

    def plate_(u, v):
        x, y = 2 * u - 1, 1 - 2 * v
        # A square drawn onto a round one.
        a, b = x * np.sqrt(np.maximum(0, 1 - y * y / 2)), y * np.sqrt(np.maximum(0, 1 - x * x / 2))
        r2 = np.clip(a * a + b * b, 0, 1)
        wide_ = 0.077 * (1 - 0.12 * np.clip(-b, 0, 1))
        ridge_ = 0.0075 * np.exp(-(a / 0.20) ** 2) * np.exp(-((b + 0.02) / 0.45) ** 2)
        wide_ = wide_ * 1.08
        return np.stack([a * wide_, -0.076 - 0.046 * np.sqrt(np.maximum(0, 1 - 0.94 * r2)) - ridge_ + 0.02 * b * b * (b < 0), 0.106 + b * 0.118], -1)
    f.add('head', plate_, clay, free='LRTB', thick=0.0075, face=(0, -1, 0), share=1.5, fine=1.3, name='mask')
    # Cloth around it: turns that lie over each other above the brow, one over the chin.
    skull_ = drape(field, (0, 0.010), -0.02, 0.215, far=0.2, hang=0.0, smooth=1.0)
    a = np.linspace(0, 2 * PI, 25)
    for k, (z, tilt, turn, off, c, high) in enumerate(((0.168, 0.030, 0.3, 0.006, LINEN, 0.022), (0.176, -0.034, -0.5, 0.013, BLUE, 0.020), (0.190, 0.018, 0.9, 0.016, LINEN, 0.018), (0.186, 0.040, 2.6, 0.020, BLUE, 0.015))):
        zz = z + tilt * np.cos(a - turn) + 0.003 * np.sin(3 * a + k)
        f.add('head', swept(skull_(a, zz, off), 0.0085, flat=high / 0.0085, up=(0, 0, 1)), wound(9 + k, 0.022, 0.6, 1.0) if c is LINEN else ragged(c, 0, 0), closed=True, share=0.85, fine=0.8)
    f.add('head', placed(P.dome((0.080, 0.092, 0.044), (0, PI / 2)), at(0, 0.012, 0.196)), wound(14, 0.022, 1.6), closed=True, share=0.7, fine=0.7)
    # Knotted at the back.
    knot(f, 'head', 0.0, 0.124, 0.176, 0.026, np.asarray(BLUE) * 1.2)
    # And its ends, long, behind.
    for x, l, w, c in ((-0.030, 0.62, 0.052, BLUE), (0.034, 0.52, 0.044, LINEN), (0.004, 0.40, 0.040, BLUE)):
        k = [(x, -0.010, 0.030), (x * 1.3, 0.030, -0.040), (x * 1.8 + 0.01, 0.034, -0.180), (x * 2.0, 0.020, -0.33), (x * 2.5, 0.026, 0.03 - l)]
        f.add('tail', ribbon(k, lambda t, w=w: w * np.interp(t, [0, 0.15, 1], [0.6, 1.0, 1.12]), (0, 1, 0.15)), ragged(c, 0.050, 0.10, OCHRE if c is BLUE else None), face=(0, 1, 0), second=('tail1', lambda p: step(-0.10, -0.26, p[..., 2])), share=0.9, fine=0.9)
    return n


def dancer():
    f = Figure('dancer', 1024, (8400, 2000), seed=157, pose=dict(size=SIZE, pose=dict(weapon=((-0.75, -0.35, 1.05), (0, 0, 1)), more=dict(bow=hung(None, 0.85, -0.45, 1.00)))))
    f.quality, f.small = (76, 74, 68), 256
    f.add('hips', cast(torso, (0, 0, 0.24), far=0.42, fine=(210, 210)), wound(1, 0.038), closed=True, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])), share=0.95, fine=1.25)
    arm = swept([(0.050, 0.002, 0.004), (0.006, 0.002, 0.006), (-0.004, 0.0, -0.13), (0, 0.004, -0.29), (0, 0, -0.41), (0, 0, -0.572)], lambda t: soft((0, 0.036), (0.12, 0.050), (0.24, 0.047), (0.38, 0.041), (0.50, 0.036), (0.63, 0.042), (0.84, 0.031), (1, 0.026))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    f.add('arm_r', arm, wound(2, 0.030, dust=(-0.40, -0.62)), closed=True, mirror='arm_l', second=('sleeve_r', lambda p: step(-0.235, -0.345, p[..., 2])), share=0.95, fine=0.95)
    leg = swept([(0, 0, 0.060), (0, 0, 0.0), (0, -0.006, -0.20), (0, -0.004, -0.45), (0, 0.014, -0.60), (0, 0.004, -0.905)], lambda t: soft((0, 0.058), (0.10, 0.084), (0.26, 0.078), (0.44, 0.053), (0.52, 0.048), (0.64, 0.057), (0.84, 0.037), (1, 0.034))(t), up=(0, 1, 0), tips=(0.05, 0.02))
    f.add('thigh_r', leg, wound(3, 0.038, dust=(-0.42, -0.86)), closed=True, mirror='thigh_l', second=('knee_r', lambda p: step(-0.400, -0.535, p[..., 2])), share=0.9, fine=1.0)
    A.hand(f, wound(4, 0.016, 0.6, 0.9), finger=wound(4, 0.012, 0.4, 0.85), big=0.92)
    R.barefoot(f, wound(6, 0.022, 0.5, 0.52), 0.94)
    # Loose turns that have slipped on arms and legs.
    for j, z, r, t, m in (('arm_r', -0.165, 0.050, (14, 10), 'arm_l'), ('thigh_r', -0.250, 0.083, (-10, 14), None), ('shin_l', -0.140, 0.062, (12, -8), None), ('fore_l', -0.060, 0.045, (18, 6), None)):
        a = np.linspace(0, 2 * PI, 15)
        f.add(j, placed(swept(np.stack([r * np.sin(a), -r * np.cos(a), 0.006 * np.sin(2 * a)], -1), 0.0050, flat=2.9, up=(0, 0, 1)), at(0, 0, z, spun(*t, 0))), wound(20, 0.02, 0.5, 0.8), closed=True, mirror=m, share=0.7, fine=0.6, small=True)
    for z, t in ((-0.170, (6, 5)), (-0.186, (-7, 2)), (-0.204, (4, -8)), (-0.140, (3, 7))):
        bangle(f, 'fore_r', z, 0.0425, 0.0062, t)
    for z, t in ((-0.176, (5, -5)), (-0.194, (-6, 4)), (-0.160, (2, 6))):
        bangle(f, 'fore_l', z, 0.0425, 0.0062, t)
    bangle(f, 'arm_l', -0.095, 0.058, 0.0078, (8, 12))
    for z, t in ((-0.385, (6, 4)), (-0.402, (-6, -3)), (-0.368, (3, -7))):
        bangle(f, 'shin_r', z, 0.050, 0.0066, t, 'shin_l', y=0.004)
    # Around the hips: a blue cloth that is open in front, linen over it, a belt of bronze rings.
    s = drape(torso, (0, 0.0), -0.12, 0.22, hang=0.25)
    hipped = Loft([(-0.40, 0.185, 0.150, 0.160, 2.1), (-0.20, 0.172, 0.138, 0.148, 2.1), (-0.10, 0.160, 0.126, 0.136, 2.1), (0.0, 0.147, 0.110, 0.126, 2.1), (0.08, 0.128, 0.092, 0.102, 2.1), (0.16, 0.112, 0.080, 0.084, 2.1)])
    A.skirt(f, ragged(BLUE, 0.09, 0.12, OCHRE, 0.045), loft=hipped, long=0.660, off=0.006, folds=0.022, waves=7, seed=43, spread=0.045, share=0.85, open_=0.95)
    A.skirt(f, ragged(WEAR, 0.13, 0.22, None, 0.050), loft=hipped, long=0.400, off=0.020, folds=0.020, waves=7, seed=43, spread=0.045, share=0.8, open_=0.60)
    G.strip(f, ragged(BLUE, 0.050, 0.06, OCHRE), wide=0.125, long=0.78, out=0.122, z=0.045, seed=12, folds=0.010, share=1.1)
    G.strip(f, ragged(LINEN, 0.060, 0.12), x=-0.055, wide=0.052, long=0.56, out=0.130, z=0.040, seed=15, folds=0.012, share=0.9)
    th = np.linspace(0, 2 * PI, 27)
    for k in range(2):
        f.add('hips', swept(s(th, 0.050 + 0.028 * k - 0.030 * np.cos(th) + 0.010 * np.sin(2 * th + k), 0.018 + 0.006 * k), 0.0095, flat=2.3, up=(0, 0, 1)), ragged(BLUE, 0, 0) if k else wound(24, 0.02, 0.5), closed=True, share=0.8, fine=0.75)
    ring_ = lambda a, z: at(*s(a, z - 0.030 * math.cos(a), 0.042), spun(90, 0, math.degrees(a)))
    a = np.linspace(0, 2 * PI, 11)
    f.add('hips', swept(np.stack([0.021 * np.sin(a), 0.021 * np.cos(a), 0 * a], -1), 0.0048, up=(0, 0, 1)), bronze, closed=True, copies=[ring_(q, 0.040) for q in np.linspace(0.32, 2 * PI - 0.32, 11)], share=0.8, fine=0.5, small=True)
    disc = P.turned([(0.0006, 0.012), (0.012, 0.011), (0.020, 0.006), (0.034, 0.008), (0.040, 0.003), (0.040, -0.004), (0.0006, -0.005)])
    f.add('hips', placed(disc, at(*s(0.0, 0.026, 0.046), spun(90, 0, 0))), bronze, closed=True, share=1.1, fine=0.7)
    # One turn of blue goes across the breast and the back.
    full = drape(torso, (0, 0.0), -0.05, 0.50, hang=0.0, smooth=1.0)
    a = np.linspace(0, 2 * PI, 29)
    zz = 0.255 + 0.195 * np.sin(a + 0.15)
    f.add('hips', swept(full(a, zz, 0.007), 0.0060, flat=4.4, up=(0, 0, 1)), ragged(BLUE, 0, 0, None), closed=True, second=('waist', lambda p: step(-0.02, 0.17, p[..., 2])), share=0.9, fine=0.9)
    # A scarf, and the long ends that fly behind: four on the back, two from the arms.
    G.scarf(f, ragged(BLUE, 0, 0), z=0.330, fat=0.026, turns=2, seed=9)
    names = ('cloak', 'cloak1', 'cloak2', 'cloak3')
    back = soft((0, 0.095), (0.06, 0.128), (0.2, 0.150), (0.6, 0.158), (1.4, 0.180))
    for x, w, l, c, lean in ((-0.115, 0.064, 1.12, BLUE, -0.05), (-0.045, 0.050, 0.86, LINEN, -0.02), (0.036, 0.066, 1.26, LINEN, 0.03), (0.110, 0.052, 0.98, BLUE, 0.06)):
        def g(u, v, x=x, w=w, l=l, lean=lean):
            s_ = v * l
            q = (u - 0.5) * w * (1 + 0.15 * v)
            return np.stack([x + lean * v * 2.0 + q + 0.018 * np.sin(5 * v + x * 40), back(s_) + 0.010 * np.sin(9 * v + x * 30) * v + 0.006 * np.sin(u * 5 + 7 * v), 0.015 - s_], -1)
        f.add('cloak', g, ragged(c, 0.075, 0.09, OCHRE if c is BLUE else None, 0.034), face=(0, 1, 0.1), chain=(lambda p: np.maximum(0, (0.015 - p[..., 2]) / 0.3 - 0.5), names), share=0.9, fine=0.95, name='end')
    for j, sx in (('fore_r', -1), ('fore_l', 1)):
        f.add(j, ribbon([(sx * 0.030, 0.020, 0.0), (sx * 0.046, 0.048, -0.05), (sx * 0.052, 0.062, -0.15), (sx * 0.040, 0.080, -0.26)], lambda t: 0.036, (sx * 0.6, 1, 0)), ragged(LINEN, 0.050, 0.10), face=(sx * 0.6, 1, 0), share=0.7, fine=0.6)
    head(f)
    sickle(f, 'weapon')
    sickle(f, 'bow')
    return f
