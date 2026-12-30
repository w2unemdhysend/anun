"""The drowned sailor: swollen with water, grown over by the sea, a net over one shoulder and an anchor on a chain in his right hand."""
from common import *

SKIN = (0.205, 0.236, 0.200)
BELLY = (0.268, 0.292, 0.250)
BLUE = (0.118, 0.150, 0.172)
VEIN = (0.058, 0.074, 0.086)
WEED = (0.060, 0.076, 0.030)
SHELL = (0.40, 0.365, 0.285)
SAIL = (0.110, 0.045, 0.030)
RUST = dict(tone=0.13, polish=0.25, rust=1.0, wear=0.7)
# The links rub each other bright. They must be seen on black stone as well as on snow.
WORN = dict(tone=0.34, polish=0.45, rust=0.55, wear=0.9)
# How he is built against a man; the same numbers stand in animation/breeds/drowned.ts.
SIZE = dict(hipz=0.87, thigh=0.415, shin=0.415, neck=0.345, sh=0.262, hip=0.128)
SHORT = 0.415 / 0.455


def torso(p):
    t = ball(p, (0, 0.020, 0.330), (0.250, 0.190, 0.210))
    # The belly hangs over the belt.
    t = join(t, ball(p, (0, -0.110, 0.105), (0.262, 0.238, 0.205)), 0.09)
    t = join(t, ball(p, (0, 0.012, 0.010), (0.232, 0.190, 0.150)), 0.08)
    t = join(t, limb(p, (-0.248, 0.010, 0.462), (0.248, 0.010, 0.462), 0.098), 0.09)
    # A hump of fat behind the neck.
    t = join(t, ball(p, (0, 0.110, 0.440), (0.200, 0.120, 0.135)), 0.08)
    for s in (-1, 1):
        t = join(t, ball(p, (s * 0.112, -0.128, 0.345), (0.118, 0.080, 0.072)), 0.045)
        t = join(t, ball(p, (s * 0.205, 0.004, 0.085), (0.078, 0.115, 0.075)), 0.05)
        t = join(t, limb(p, (s * 0.165, 0.030, 0.505), (s * 0.045, 0.004, 0.570), 0.062, 0.075), 0.06)
    # Rolls at the neck.
    t = join(t, ball(p, (0, -0.012, 0.535), (0.118, 0.112, 0.060)), 0.05)
    return less(t, ball(p, (0, -0.352, 0.085), (0.017, 0.020, 0.014)), 0.02)


def wet(more=None, tone=1.0, cold=None, weeds=None, wrinkled=0.0):
    """Skin that has lain in water for years: one pale colour that changes slowly and has no edges anywhere, dark veins under it, wrinkles where it was
    soaked longest. cold: from which height to which it turns blue, towards hands and feet. weeds: the same for what has run down out of the hair."""
    def dress(d):
        c = np.asarray(SKIN) * tone
        d.lay('skin', colour=c, rough=0.33)
        # Waves as long as a forearm, so soft that nobody can say where one begins.
        slow = 0.5 + 0.5 * np.clip(P.noise(d.at, 0.42, 221, 1) * 1.4, -1, 1)
        d.lay('skin', slow * 0.55, colour=np.asarray(BELLY) * tone, rough=0.33)
        if cold:
            z = d.at[..., 2] + 0.03 * P.noise(d.at, 0.25, 231, 1)
            d.lay('skin', np.clip((z - cold[0]) / (cold[1] - cold[0]), 0, 1) ** 1.3 * 0.85, colour=np.asarray(BLUE) * tone, rough=0.36)
        # Veins: thin, dark, all of them hang together, and sink in and come up again.
        e = P.cells(d.at + 0.018 * np.stack([P.noise(d.at, 0.05, q, 2) for q in (301, 303, 305)], -1), 0.105, 1)
        up = 0.35 + 0.65 * step(-0.5, 0.5, P.noise(d.at, 0.22, 307, 2))
        d.lay('skin', np.exp(-(e / 0.0030) ** 2) * up * 0.62, colour=VEIN, rough=0.33)
        d.lay('skin', np.exp(-(e / 0.0100) ** 2) * up * 0.22, colour=VEIN, rough=0.33)
        d.h += np.exp(-(e / 0.0040) ** 2) * up * 0.0007
        # Swollen, and wrinkled by the water.
        d.h += P.noise(d.at, 0.060, 229, 2) * 0.0022 + P.noise(d.at * (1, 1, 2.6), 0.018, 227, 2) * 0.0006
        if wrinkled:
            f_ = d.t / 0.0052 + 2.2 * P.noise(d.at, 0.020, 311, 2)
            d.h += (np.abs(np.sin(PI * f_)) ** 0.7 - 0.6) * 0.0011 * wrinkled
            d.lay('skin', np.abs(np.cos(PI * f_)) ** 6 * 0.35 * wrinkled, colour=np.asarray(BLUE) * 0.55, rough=0.4)
        if weeds:
            # What runs out of the hair with the water: threads as thin as a finger is wide at the most, that thin out on their way.
            a = np.stack([d.at[..., 0], d.at[..., 1], d.at[..., 2] * 0.09], -1)
            k = np.clip((d.at[..., 2] - weeds[1]) / (weeds[0] - weeds[1]), 0, 1)
            n = np.abs(P.noise(a, 0.050, 239, 2))
            d.lay('skin', np.exp(-(n / (0.022 + 0.050 * k)) ** 2) * k ** 0.7 * 0.62, colour=WEED, rough=0.36)
        if more:
            more(d)
    return dress


def swollen(d):
    x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
    front = step(0.0, -0.06, y)
    # The cut through which the water went in, sewn with a sailmaker's thread.
    k = front > 0.5
    w = x * 0.80 + (z - 0.12) * 0.60
    q = -x * 0.60 + (z - 0.12) * 0.80
    R.seam(d, np.where(k, w - 0.045, 9.0), q, -0.12, 0.12)
    # Stretched skin at the sides of the belly.
    m = np.exp(-((np.abs(x) - 0.215) / 0.045) ** 2) * step(0.30, 0.18, z) * step(-0.12, -0.02, z) * front
    d.h -= step(0.35, 0.9, np.sin(z * 260 + 7 * P.noise(d.at, 0.06, 241, 2))) * m * 0.0016
    d.lay('skin', m * 0.5 * step(0.35, 0.9, np.sin(z * 260 + 7 * P.noise(d.at, 0.06, 241, 2))), colour=(0.20, 0.13, 0.14), rough=0.4)
    d.lay('skin', np.exp(-((np.hypot(x, z - 0.085)) / 0.035) ** 2) * front * 0.7, colour=(0.15, 0.13, 0.12), rough=0.4)


def grown(p):
    """Where a few shells sit on him: on the left shoulder, on the back, and under the right breast. They sit on bare skin, each by itself."""
    a = np.exp(-(np.linalg.norm((p - (0.215, 0.060, 0.440)) / (0.10, 0.13, 0.11), axis=-1)) ** 2)
    b = np.exp(-(np.linalg.norm((p - (0.10, 0.215, 0.330)) / (0.12, 0.10, 0.14), axis=-1)) ** 2)
    c = np.exp(-(np.linalg.norm((p - (-0.215, -0.150, 0.150)) / (0.075, 0.10, 0.10), axis=-1)) ** 2)
    n = P.noise(p, 0.075, 243, 3)
    return step(0.32, 0.62, np.maximum(np.maximum(a, 0.92 * b), 0.95 * c) + 0.30 * n)


def head(f):
    def field(p):
        x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        t = ball(x, (0, 0.016, 0.132), (0.086, 0.100, 0.086))
        t = join(t, ball(x, (0.046, -0.034, 0.058), (0.056, 0.062, 0.056)), 0.03)
        t = join(t, ball(x, (0, -0.040, 0.026), (0.080, 0.066, 0.042)), 0.03)
        t = join(t, limb(x, (0.008, -0.092, 0.138), (0.056, -0.070, 0.132), 0.013, 0.012), 0.014)
        t = join(t, ball(x, (0, -0.100, 0.096), (0.018, 0.022, 0.018)), 0.010)
        t = join(t, ball(x, (0.040, -0.078, 0.082), (0.026, 0.022, 0.018)), 0.014)
        t = less(t, ball(x, (0.034, -0.104, 0.113), (0.019, 0.020, 0.013)), 0.010)
        # The mouth has fallen open.
        t = less(t, ball(p, (0.003, -0.108, 0.046), (0.030, 0.036, 0.0165)), 0.008)
        t = join(t, limb(x, (0, -0.100, 0.025), (0.024, -0.090, 0.031), 0.0095, 0.007), 0.008)
        return join(t, limb(p, (0, 0.02, -0.07), (0, 0.012, 0.06), 0.080, 0.070), 0.04)

    def dress(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        front = step(-0.045, -0.065, y)
        eye = np.hypot((np.abs(x) - 0.034) / 1.35, z - 0.113)
        d.lay('skin', step(0.024, 0.010, eye) * front * 0.85, colour=(0.075, 0.085, 0.080), rough=0.35)
        d.lay('void', step(0.0135, 0.0100, eye) * front)
        left = x < 0.0
        d.lay('light', step(0.0068, 0.0040, np.hypot(np.abs(x) - 0.034, z - 0.113)) * front * left, colour=(0.45, 0.80, 0.62), power=1.3)
        m = np.hypot((x - 0.003) / 1.9, z - 0.046)
        d.lay('void', step(0.0150, 0.0105, m) * front)
        d.lay('skin', np.exp(-((m - 0.0165) / 0.0030) ** 2) * front * 0.8, colour=(0.13, 0.15, 0.16), rough=0.3)
        for k in range(6):
            q = np.maximum(np.abs(x - 0.003 - 0.0085 * (k - 2.5)) - 0.0034, np.abs(z - 0.0565 + 0.03 * (x * 12) ** 2) - 0.0040)
            if k not in (1, 4):
                d.lay('bone', step(0.0012, -0.0005, q) * front, colour=(0.33, 0.27, 0.15), old=0.9)
        # One eye is closed for good.
        crust(d, step(0.35, 0.65, np.exp(-(np.linalg.norm((d.at - (0.048, -0.070, 0.118)) / (0.036, 0.05, 0.036), axis=-1)) ** 2) + 0.25 * P.noise(d.at, 0.04, 247, 2)), 0.0125, SHELL, 2)
    n = len(f.sheets)
    f.add('head', cast(field, (0, -0.004, 0.085), far=0.24, fine=(240, 210)), wet(dress, 1.03, weeds=(0.20, -0.06)), closed=True, share=1.45, fine=1.35)
    limpets(f, 'head', [((0.062, -0.078, 0.128), (0.6, -0.75, 0.25), 0.9), ((0.040, -0.092, 0.104), (0.3, -0.95, 0), 0.7), ((0.078, -0.040, 0.104), (0.95, -0.35, 0), 1.0), ((0.066, -0.040, 0.176), (0.6, -0.4, 0.7), 1.1), ((0.020, -0.060, 0.205), (0.2, -0.4, 0.9), 0.8)], 0.0165, SHELL, 3)
    # Weeds instead of hair: they lie flat, wet, and hang over the face.
    rng = np.random.default_rng(77)
    back = drape(torso, (0, 0.0), 0.10, 0.62, hang=0.6)
    up_ = np.array([0, 0, 0.2 + SIZE['neck']])
    for i in range(19):
        a = -PI + 2 * PI * (i + 0.5) / 19 + rng.uniform(-0.12, 0.12)
        front = abs(a) < 0.80
        # In front only two strands, to the sides of the face.
        if abs(a) < 0.42:
            continue
        c, s = math.cos(a), math.sin(a)
        r = 0.104
        pts = [(0.012 * s, 0.018 - 0.012 * c, 0.236), (0.052 * s, 0.018 - 0.060 * c, 0.228), (0.088 * s, 0.018 - 0.098 * c, 0.190), (r * 0.98 * s, 0.018 - (r + 0.012) * c, 0.120)]
        if front:
            l = rng.uniform(0.10, 0.20)
            pts += [(r * 1.04 * s, 0.018 - (r + 0.022) * c, 0.110 - l * 0.6), (r * 1.10 * s, 0.018 - (r + 0.036) * c, 0.100 - l)]
        else:
            low = rng.uniform(0.18, 0.34)
            pts += [(r * 1.10 * s, 0.020 - (r + 0.022) * c, 0.060)]
            pts += [tuple(back(a + 0.12 * math.sin(2 * k + i), z, 0.020 + 0.012 * k) - up_) for k, z in enumerate(np.linspace(0.525, low, 4))]
        w = rng.uniform(0.032, 0.054)
        g = rng.uniform(0.7, 1.6)
        f.add('head', ribbon(pts, lambda t, w=w, i=i: w * np.interp(t, [0, 0.2, 0.75, 1.0], [0.5, 1.0, 0.95, 0.30]) * (1 + 0.12 * np.sin(t * 21 + i)), lambda a_, t, s=s, c=c: np.stack([0 * t + s, 0 * t - c, 0 * t + 0.75 * (1 - t)], -1)), kelp((0.042 * g, 0.046 * g, 0.013 * g)), face=(s, -c, 0.4), share=0.75, fine=0.8, small=i % 3 == 2, second=None if front else ('chest', lambda p: step(0.03, -0.10, p[..., 2])))
    return n


def anchor(f, joint):
    """Hangs from its ring at 0 down along -z: a stock of wood, two arms with flukes, and all of it rust and shells."""
    def iron(d):
        d.lay('steel', **RUST)
        P.pitted(d, 3.0)
        d.h += P.noise(d.at, 0.030, 251, 3) * 0.0034
        flake = step(0.25, 0.4, P.noise(d.at, 0.055, 253, 3))
        d.h += flake * 0.0022
        d.lay('steel', flake * 0.6, tone=0.07, polish=0.2, rust=0.6, wear=0.5)
        crust(d, step(0.42, 0.62, P.noise(d.at, 0.095, 257, 3) + 0.25 * step(-0.25, -0.42, d.at[..., 2])), 0.017, SHELL, 4)
    a = np.linspace(0, 2 * PI, 13)
    f.add(joint, swept(np.stack([0.038 * np.sin(a), 0 * a, -0.030 + 0.038 * np.cos(a)], -1), 0.0085, up=(0, 1, 0)), iron, closed=True, share=0.6, fine=0.55)
    f.add(joint, swept([(0, 0, -0.050), (0, 0, -0.22), (0, 0, -0.40), (0, 0, -0.535)], soft((0, 0.020), (0.1, 0.0215), (0.6, 0.0245), (1, 0.034)), flat=0.8, up=(0, 1, 0), tips=(0.02, 0.03)), iron, closed=True, share=0.9, fine=0.8)
    f.add(joint, swept([(-0.268, 0, -0.360), (-0.215, 0, -0.455), (-0.115, 0, -0.522), (0, 0, -0.548), (0.115, 0, -0.522), (0.215, 0, -0.455), (0.268, 0, -0.360)], soft((0, 0.010), (0.14, 0.0205), (0.5, 0.031), (0.86, 0.0205), (1, 0.010)), flat=0.85, up=(0, 1, 0), tips=(0.02, 0.02)), iron, closed=True, share=0.9, fine=1.0)
    for s in (-1, 1):
        # A fluke like a broad spearhead.
        k = curve([(s * 0.196, 0, -0.420), (s * 0.248, 0, -0.372), (s * 0.292, 0, -0.300)])
        for t in (1, -1):
            f.add(joint, lambda u, v, k=k, s=s, t=t: k(np.clip(v, 0, 1)) + np.stack([0 * u, lerp(-1, 1, u) * np.interp(v, [0, 0.30, 0.55, 1.0], [0.018, 0.070, 0.060, 0.002]), 0 * u], -1) + np.array([-s * 0.8, 0, 0.6]) * (t * 0.0085 * np.interp(np.abs(2 * u - 1), [0, 0.6, 1.0], [1.0, 0.7, 0.10]) * np.interp(v, [0, 0.8, 1], [1, 0.8, 0.1]))[..., None], iron, face=(-s * 0.8 * t, 0, 0.6 * t), share=0.8, fine=0.7)
    # The stock stands across.
    f.add(joint, swept([(0, -0.215, -0.105), (0, 0, -0.098), (0, 0.215, -0.105)], soft((0, 0.018), (0.15, 0.024), (0.5, 0.031), (0.85, 0.024), (1, 0.018)), up=(1, 0, 0), tips=(0.02, 0.02)), bark((0.072, 0.052, 0.036), 1.6), closed=True, share=0.75, fine=0.7)
    for y in (-0.120, -0.036, 0.036, 0.120):
        f.add(joint, placed(turned([(0.026, 0.011), (0.0335 - 0.03 * abs(y), 0.010), (0.0335 - 0.03 * abs(y), -0.010), (0.026, -0.011)]), at(0, y, -0.100, spun(90, 0, 0))), iron, closed=True, share=0.6, fine=0.5, small=True)
    leaves(f, joint, (0.03, -0.030, -0.36), 3, 0.34, 0.036, 0.35, 0.03, (0.050, 0.052, 0.016), 9, face=(0.3, -1, 0), small=0.4)


# Four links in each piece of the chain, and four pieces: 0.27 m each. flung.py makes the long one that flies of the same.
PIECE = 0.27


def chain_(f, joint, long=PIECE, n=4, r=0.0290, thick=0.0088, small_too=True):
    each = long / n
    ms = [at(0, 0, -each * (i + 0.5), spun(0, 0, 90 * (i % 2) + 8)) for i in range(n)]
    a = np.linspace(0, 2 * PI, 11)
    f.add(joint, swept(np.stack([r * 0.80 * np.sin(a), 0 * a, (each * 0.5 + thick * 1.1) * np.cos(a)], -1), thick, up=(0, 1, 0)), plate(**WORN, roll=0), closed=True, copies=ms, share=0.8, fine=0.34)
    # From far away it is a rope of iron.
    return ms


def drowned():
    f = Figure('drowned', 1024, (8900, 2100), seed=137, pose=dict(size=SIZE, pose=dict(more=dict(
        t1=hung(None, -1.10, -0.55, 1.62), t2=hung(None, -1.30, -0.55, 1.62), t3=hung(None, -1.50, -0.55, 1.62), t4=hung(None, -1.70, -0.55, 1.62), t5=hung(None, -1.40, 0.45, 1.20)))))
    f.quality, f.small = (74, 72, 66), 256
    body = cast(torso, (0, -0.030, 0.235), far=0.66, fine=(240, 220))
    belly = ('waist', lambda p: step(-0.02, 0.17, p[..., 2]))
    f.add('hips', body, wet(swollen, 1.0, weeds=(0.52, 0.10)), closed=True, second=belly, share=1.0, fine=1.35)
    limpets(f, 'hips', [q for q in sown(body, 7, lambda p: grown(p) * (p[..., 2] < 0.27), 5, (0.7, 1.5))], 0.021, SHELL, 5)
    limpets(f, 'chest', [(p - (0, 0, 0.2), n, k) for p, n, k in sown(body, 13, lambda p: grown(p) * (p[..., 2] > 0.30), 6, (0.7, 1.7))], 0.022, SHELL, 6)
    n = len(f.sheets)
    # Arms like full skins. The right one has pulled on the chain for a hundred years.
    arm = lambda k, more=None: dict(f=swept([(0.090, 0.004, 0.000), (0.014, 0.003, 0.004), (-0.012, 0.0, -0.13), (-0.004, 0.006, -0.29), (0, 0, -0.41), (0, 0, -0.590)], lambda t: k * soft((0, 0.066), (0.12, 0.086), (0.24, 0.090), (0.38, 0.084), (0.52, 0.071), (0.66, 0.090), (0.84, 0.078), (1, 0.052))(t), up=(0, 1, 0), tips=(0.05, 0.02)), dress=wet(more, 1.0, cold=(-0.20, -0.60), weeds=(0.09, -0.24)))
    sleeve = lambda s: (f's_{s}' and f'sleeve_{s}', lambda p: step(-0.235, -0.345, p[..., 2]))
    a = arm(1.10)
    f.add('arm_r', a['f'], a['dress'], closed=True, second=sleeve('r'), share=0.95, fine=1.0)
    limpets(f, 'fore_r', [(p + (0, 0, 0.29), n_, k) for p, n_, k in sown(a['f'], 5, lambda p: step(0.09, 0.03, np.abs(p[..., 2] + 0.45)) * (p[..., 1] < 0.03), 8, (0.7, 1.5))], 0.020, SHELL, 8, small=True)
    b = arm(1.0)
    f.add('arm_l', lambda u, v: b['f'](1 - u, v) * np.array([-1.0, 1, 1]), b['dress'], closed=True, second=sleeve('l'), share=0.9, fine=0.95)
    leg = swept([(0, 0, 0.060), (0, 0, 0.0), (0, -0.006, -0.18), (0, -0.004, -0.395), (0, 0.012, -0.52), (0, 0.004, -0.780), (0, -0.004, -0.835)], lambda t: soft((0, 0.095), (0.094, 0.128), (0.263, 0.122), (0.432, 0.094), (0.517, 0.082), (0.64, 0.094), (0.81, 0.074), (0.94, 0.060), (1, 0.056))(t), up=(0, 1, 0), tips=(0.05, 0.03))
    f.add('thigh_r', leg, wet(None, 1.0, cold=(-0.25, -0.80)), closed=True, mirror='thigh_l', second=('knee_r', lambda p: step(-0.340, -0.465, p[..., 2])), share=0.75, fine=0.9)
    A.hand(f, wet(None, 1.0, cold=(0.9, 0.05), wrinkled=0.6), finger=wet(None, 1.0, cold=(0.9, 0.05), wrinkled=1.0), big=1.42)
    R.barefoot(f, wet(None, 1.0, cold=(0.9, 0.08), wrinkled=0.7), 1.24, 0.024)

    wide_leg = over(leg, lambda th, v: 0.014 + 0.030 * v ** 2 + 0.007 * np.sin(5 * th + 6 * v))
    # Breeches of sailcloth, red once, torn off under the knee.
    def sail(deep=0.13, holes=0.16):
        def dress(d):
            wool(SAIL, fade=0.85, dirty=1.0, low=0.5, creases=1.6)(d)
            # Where they were longest in the mud: darker towards the hem, without an edge.
            d.lay('cloth', np.clip(d.v * 1.3 - 0.35, 0, 1) * 0.6, colour=(0.034, 0.030, 0.020), fade=0.3, dirty=1.0)
            P.torn(d, deep, 0.055, holes)
        return dress
    n = len(f.sheets)
    f.add('thigh_r', lambda u, v: wide_leg(u, lerp(0.07, 0.66, v)), sail(), closed=True, free='B', thick=0.004, mirror='thigh_l', second=('knee_r', lambda p: step(-0.340, -0.465, p[..., 2])), share=0.8, fine=0.9)
    s = drape(torso, (0, -0.010), -0.16, 0.56, hang=0.0)
    f.add('hips', lambda u, v: s(2 * PI * u, lerp(0.045 - 0.075 * np.cos(2 * PI * u) ** 2 * (np.cos(2 * PI * u) > 0), -0.185, v), 0.008 + 0.012 * v), sail(0.05, 0.05), closed=True, share=0.7, fine=0.9)
    # A rope for a belt, and what is left of a shirt under the net.
    for k in range(3):
        f.add('hips', swept(s(np.linspace(0, 2 * PI, 25), 0.035 - 0.090 * np.maximum(0, np.cos(np.linspace(0, 2 * PI, 25))) ** 2 + 0.021 * k, 0.020), 0.0115, up=(0, 0, 1)), rope((0.150, 0.112, 0.066), 0.0115, 0.0024), closed=True, share=0.6, fine=0.62, small=k == 1)
    kx = s(0.42, -0.030, 0.035)
    knot(f, 'hips', *kx, 0.030, (0.150, 0.112, 0.066), ends=0.24)

    # The net: over the left shoulder, across the belly, down to the right knee, with cork and weeds in it.
    v_ = drape(torso, (0, 0.0), -0.42, 0.585, hang=1.0, smooth=3.0)

    def net(u, v):
        th = lerp(-0.60, 3.75, u)
        # From the neck to where it ends; on the right it begins under the arm.
        side = np.sin(th)
        top = 0.560 - 0.42 * step(0.25, -0.55, side) - 0.02 * np.cos(3 * th)
        z = lerp(top, -0.300 + 0.10 * np.sin(th * 1.3 + 0.8), v)
        p = v_(th, z, 0.018 + 0.030 * v + 0.010 * v * np.sin(9 * th))
        k = step(0.44, 0.60, z)[..., None]
        return p * (1 - k) + np.stack([p[..., 0] * 0.55 + 0.050, p[..., 1] * 0.55 + 0.01, z + 0.012], -1) * k
    f.add('hips', net, netting((0.200, 0.150, 0.082), 0.047, 0.0042, 0.05), free='', second=belly, share=1.0, fine=1.05, face=None)
    for (th, z), k in zip(((0.10, 0.20), (0.75, -0.02), (1.50, 0.12), (2.4, 0.02), (-0.35, 0.02), (1.9, -0.18)), range(6)):
        p = v_(th, z, 0.040)
        f.add('hips', placed(P.dome((0.026, 0.026, 0.036), (0, PI), power=2.6), at(*p, spun(70, 0, math.degrees(th)))), lambda d: (bark((0.200, 0.125, 0.064))(d), crust(d, step(0.2, 0.5, P.noise(d.at, 0.04, 265, 2)), 0.012, SHELL, 9)), closed=True, share=0.6, fine=0.5, second=belly, small=k > 2)
    # Weeds that hang from the shoulders and the belt.
    leaves(f, 'chest', (0.205, -0.060, 0.330), 5, 0.52, 0.052, 0.30, 0.055, (0.046, 0.050, 0.014), 11, face=(0.35, -1, 0))
    leaves(f, 'chest', (0.150, 0.190, 0.300), 6, 0.62, 0.056, 0.42, 0.060, (0.036, 0.044, 0.013), 12, face=(0.2, 1, 0))
    leaves(f, 'chest', (-0.190, 0.150, 0.310), 4, 0.46, 0.050, 0.35, 0.050, (0.050, 0.046, 0.014), 13, face=(-0.4, 1, 0))
    leaves(f, 'hips', (-0.205, -0.110, 0.010), 4, 0.40, 0.046, 0.30, 0.050, (0.046, 0.050, 0.014), 14, face=(-0.8, -0.6, 0))
    leaves(f, 'fore_r', (-0.070, 0.0, -0.10), 3, 0.24, 0.036, 0.40, 0.020, (0.046, 0.050, 0.014), 15, face=(-1, 0, 0), small=1.0)
    head(f)
    # The chain goes round his arm, and through a ring of iron at the wrist.
    R.shackle(f, 'fore_r', -0.232, 0.070, 0.062, thick=0.014)
    turns = curve([(0.098 * math.cos(a), 0.098 * math.sin(a), -0.075 - 0.0145 * a) for a in np.linspace(0, 5 * PI, 26)])
    f.add('fore_r', swept(np.stack([turns(np.array([t]))[0] for t in np.linspace(0, 1, 40)]), 0.0165, up=(0, 0, 1), tips=(0.02, 0.02)), irons(0.056), closed=True, share=1.0, fine=0.62)
    for k in range(4):
        chain_(f, f't{k + 1}')
        f.add(f't{k + 1}', swept([(0, 0, 0), (0, 0, -PIECE)], 0.010), plate(**RUST, roll=0), closed=True, share=0.2, fine=0.4, name='core')
    anchor(f, 't5')
    return f
