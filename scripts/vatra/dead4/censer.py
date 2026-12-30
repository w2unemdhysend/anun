"""The one with the censer: thin, bowed, in robes of brown ochre. Hood, collar and cape are of dark wine red: low, wide and round, head and shoulders in
one, never a point; around the hood lies a wreath of dry herbs and seed heads, and there is nobody in it. From the hand hangs a round vessel of bronze, pierced all over, with something that still glows inside."""
from common import *

# Saturated and dark: the game lifts whoever is dark out of the dark (stage/glsl-figure.ts), and grey would become white there.
OCHRE = (0.060, 0.032, 0.012)
UMBER = (0.028, 0.014, 0.006)
WINE = (0.080, 0.010, 0.009)
STOLE = (0.120, 0.032, 0.016)
EMBER = (1.0, 0.46, 0.12)
THREAD = (0.36, 0.215, 0.070)
SIZE = dict(sh=0.196, hip=0.100, waist=0.215, neck=0.365)


def robe(colour, deep=0.10, holes=0.12, burnt=0.0, low=0.45, size=0.050, creases=2.1, weave=0.34):
    def dress(d):
        wool(colour, fade=0.40, dirty=0.8, low=low, creases=creases, weave=weave)(d)
        # Worn in the folds, and darker where the smoke has gone through it.
        run_ = P.noise(np.stack([d.s * 6, d.t * 0.5, d.s * 0], -1), 0.09, 301, 3)
        d.lay('cloth', step(0.15, 0.60, run_) * 0.45, colour=np.asarray(colour) * 1.30, fade=0.35, dirty=0.4)
        d.lay('cloth', step(0.15, 0.60, -run_) * 0.40, colour=np.asarray(colour) * 0.55, fade=0.2, dirty=0.8)
        if burnt:
            n = P.noise(d.at, 0.055, 303, 3) * 0.10
            q = d.b + n
            d.lay('cloth', step(burnt, burnt * 0.15, q), colour=(0.012, 0.009, 0.008), fade=0.2, dirty=0.2)
            e = np.exp(-((q - burnt * 0.30) / 0.0075) ** 2) * step(0.15, 0.45, P.noise(d.at, 0.030, 305, 2))
            d.lay('light', np.clip(e, 0, 1) * 0.9, colour=EMBER, power=0.55)
        P.torn(d, deep, size, holes)
    return dress


def sign(d, x, z, r=0.026, colour=THREAD):
    """A round of sparks, open below, and a drop in the middle of it. Sewn on. It belongs to nobody."""
    q = np.hypot(x, z)
    a = np.arctan2(x, -z)
    n = 9
    i = np.round(a / (2 * PI) * n)
    b = i / n * 2 * PI
    k = step(0.0040, 0.0024, np.hypot(x - r * np.sin(b), z + r * np.cos(b))) * (np.abs(i) > 0)
    drop = np.hypot(x * (1 + 14 * np.clip(z + 0.004, 0, 0.05)), (z - 0.002) * 0.62)
    k = np.maximum(k, step(0.0066, 0.0048, drop))
    for s in (-1, 1):
        k = np.maximum(k, step(0.0018, 0.0010, np.abs(x - s * (0.0030 + 0.0035 * np.sin((z + r) * 210)))) * step(-r * 0.75, -r * 0.95, z) * step(-r * 1.75, -r * 1.55, z))
    d.h += k * 0.0016 * (0.7 + 0.3 * np.sin((d.s + d.t) * 2400))
    d.lay('cloth', k * 0.95, colour=colour, fade=0.5, dirty=0.4)


def plain(colour):
    """Thick felt: no threads to be seen, so that nothing on his head looks like a chequered cloth."""
    return robe(colour, 0.0, 0.0, low=0.0, weave=0.06, creases=2.6)


def hood(f):
    """Low, wide and round on top, wider at the temples, and behind it falls onto the shoulders in soft folds; an opening in front with a thick rolled
    edge, and nothing in it."""
    # From the shoulders up to the crown: height, how far back, half of its width, half of its depth.
    UP = soft((0, -0.165), (0.16, -0.095), (0.32, -0.015), (0.48, 0.060), (0.62, 0.118), (0.76, 0.170), (0.88, 0.205), (1, 0.220))
    BACK_ = soft((0, 0.022), (0.32, 0.020), (0.62, 0.028), (1, 0.046))
    WIDE = soft((0, 0.200), (0.16, 0.170), (0.32, 0.164), (0.48, 0.178), (0.62, 0.172), (0.76, 0.143), (0.88, 0.096), (0.96, 0.046), (1, 0.001))
    DEEP = soft((0, 0.170), (0.16, 0.150), (0.32, 0.154), (0.48, 0.168), (0.62, 0.166), (0.76, 0.140), (0.88, 0.094), (0.96, 0.046), (1, 0.001))

    def bare(u, v, out=0.0):
        t = np.clip(v, 0, 1)
        # 0 is behind, half way round is in front.
        th = 2 * PI * u
        x, y = np.sin(th), np.cos(th)
        # Behind and at the sides it lies in heavy rolls that sag in the middle of the back; at the ring it is drawn in a little.
        rear = np.clip(0.55 + 0.75 * y, 0, 1)
        low = step(0.62, 0.30, t)
        w = 0.0135 * low * rear * np.sin(26 * t + 2.2 * y + 0.8 * x) + 0.0055 * np.sin(5 * th + 6 * t) * step(0.90, 0.60, t) + 0.0075 * np.sin(2 * th + 5 * t + 0.6) * step(1.0, 0.75, t)
        w = w - 0.0070 * np.exp(-((t - 0.660) / 0.045) ** 2)
        r = np.maximum(0.0008, np.stack([WIDE(t), DEEP(t)]) + (w + out) * step(1.0, 0.93, t))
        return np.stack([r[0] * x, BACK_(t) + r[1] * y, UP(t) - 0.016 * low * rear * (1 - np.abs(x)) * step(0.0, 0.2, t)], -1)

    def hole(p):
        # An arch that goes on down behind the collar, distances from its edge.
        x, z = p[..., 0], p[..., 2] - 0.030
        return (np.sqrt((x / np.where(z > 0, 0.090, 0.090 + 0.10 * np.clip(-z, 0, 0.1))) ** 2 + (z / np.where(z > 0, 0.092, 0.170)) ** 2) - 1) * 0.082

    def g(u, v):
        p = bare(u, v)
        # The rim of the opening stands out.
        k = np.exp(-(hole(p) / 0.032) ** 2) * (p[..., 1] < 0.02)
        # Most of all above it, like a brow, and there it sags to one side.
        q = step(0.02, 0.11, p[..., 2])
        return p + np.stack([0 * k, -k * (0.014 + 0.022 * q), -k * q * (0.010 + 0.05 * p[..., 0])], -1)

    def dress(d):
        plain(WINE)(d)
        q = np.where(d.at[..., 1] < 0.03, hole(d.at), 9.0)
        d.alpha = np.minimum(d.alpha, step(-0.0015, 0.0015, q)).astype(np.float32)
        d.h += np.exp(-((q - 0.016) / 0.0040) ** 2) * 0.0018
        d.lay('cloth', step(0.55, 0.75, np.sin(d.at[..., 2] * 520 + d.at[..., 0] * 260)) * np.exp(-((q - 0.024) / 0.0022) ** 2), colour=THREAD, fade=0.5)
    f.add('head', g, dress, closed=True, share=1.15, fine=1.35, name='hood')
    # The rolled edge, found on the hood itself.
    a = np.linspace(0, 2 * PI, 33)
    pts = []
    uu, vv = np.meshgrid(np.linspace(0.25, 0.75, 161), np.linspace(0.0, 0.80, 161))
    p = g(uu, vv)
    front = p[..., 1] < 0.02
    h = np.where(front, np.abs(hole(p)), 9)
    ang = np.arctan2(p[..., 0], p[..., 2] - 0.030)
    for b in a[:-1]:
        m = h + 0.05 * np.abs(np.angle(np.exp(1j * (ang - b))))
        i = np.unravel_index(np.argmin(m), m.shape)
        pts.append(p[i])
    pts = np.array(pts)
    pts = (np.roll(pts, 1, 0) + 2 * pts + np.roll(pts, -1, 0)) / 4
    pts = np.concatenate([pts, pts[:1]])
    f.add('head', swept(pts, lambda t: 0.0125 * (1 + 0.18 * np.sin(2 * PI * 5 * t + 1)), up=(0, 1, 0)), plain(WINE), closed=True, share=1.0, fine=1.7)
    # Inside: a deep dark right behind the rim, hollow, so that nothing of the hood is seen through the opening.
    def dark(u, v):
        p = bare(u, lerp(0.10, 0.93, v), -0.016)
        q = np.exp(-(p[..., 0] / 0.080) ** 2 - ((p[..., 2] - 0.020) / 0.110) ** 2) * (p[..., 1] < 0)
        return p + np.array([0, 1.0, 0]) * (q * 0.020)[..., None]
    f.add('head', dark, lambda d: d.lay('void'), closed=True, share=0.12, fine=0.9, name='dark')
    # A wreath of dry herbs, lower behind than in front: a bundle of stems, broad leaves that lie on it every way, and round seed heads between them.
    AT = 0.700

    def lies(th, out=0.0):
        th = np.asarray(th, float)
        return bare(th / (2 * PI), AT - 0.050 * np.cos(th), 0.012 + out)
    a = np.linspace(0, 2 * PI, 29)
    pts = lies(a) + np.array([0, 0, 1.0]) * (0.006 * np.sin(5 * a + 1))[:, None]
    pts[-1] = pts[0]

    def stems(d):
        d.lay('hair', colour=(0.072, 0.050, 0.018))
        q = np.mod(d.t / 0.030 + d.u, 1) * 4
        d.h += np.abs(np.sin(q * PI)) * 0.0030
        d.lay('hair', step(0.25, 0.0, np.abs(np.sin(q * PI))) * 0.8, colour=(0.020, 0.013, 0.006))
    f.add('head', swept(pts, lambda t: 0.0165 * (1 + 0.16 * np.sin(2 * PI * 11 * t)), up=(0, 0, 1)), stems, closed=True, share=0.9, fine=0.7)
    rng = np.random.default_rng(61)

    def on_it(th, turn, up, out):
        """A place on the wreath: along it, turned by `turn`, z away from the hood."""
        p, q = lies(th, out), lies(th + 0.02, out)
        n = unit(np.array([math.sin(th), math.cos(th), 0.45]))
        t = unit((q - p) - n * np.dot(q - p, n))
        b = np.cross(n, t)
        y = unit(math.cos(turn) * t + math.sin(turn) * b + n * 0.08)
        x = unit(np.cross(y, n))
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, np.cross(x, y), p + b * up
        return m
    W = soft((0, 0.003), (0.18, 0.010), (0.5, 0.0185), (0.82, 0.0140), (1, 0.003))

    def leaf(u, v):
        k = 2 * u - 1
        return np.stack([k * W(v), 0.072 * v, 0.004 + 0.012 * np.sin(PI * v) - 0.007 * k * k], -1)

    def dry(colour):
        def dress(d):
            d.lay('hair', colour=colour)
            k = np.abs(2 * d.u - 1)
            d.h += np.exp(-(k / 0.10) ** 2) * 0.0016 - np.abs(np.sin((d.v * 9 - k * 1.6) * PI)) ** 6 * 0.0007
            d.lay('hair', step(0.72, 1.0, k + 0.35 * P.noise(d.at, 0.02, 341, 2)) * 0.7, colour=np.asarray(colour) * 0.45)
        return dress
    n = 34
    ms = [on_it(2 * PI * (i + rng.uniform(0, 0.6)) / n, math.radians(rng.uniform(-30, 34)) + (PI if rng.uniform() < 0.35 else 0), rng.uniform(-0.010, 0.010), 0.008) for i in range(n)]
    f.add('head', leaf, dry((0.105, 0.078, 0.024)), copies=ms[::2], face=(0, 0, 1), share=1.3, fine=0.55, name='leaves')
    f.add('head', leaf, dry((0.066, 0.058, 0.020)), copies=ms[1::2], face=(0, 0, 1), share=1.3, fine=0.55, name='leaves2')
    heads = []
    for i in range(9):
        m = on_it(2 * PI * (i + 0.5 + rng.uniform(-0.25, 0.25)) / 9, math.radians(rng.uniform(-70, 70)), rng.uniform(-0.012, 0.012), 0.014)
        heads.append(m @ at(0, 0, 0, spun(-60, 0, 0)) * np.array([1, 1, 1, 1.0]))
    r = 0.0165

    def seed(d):
        d.lay('hair', colour=(0.110, 0.066, 0.024))
        d.h += np.abs(np.sin(d.u * 10 * PI)) * 0.0010
        d.lay('hair', step(r * 0.75, r * 1.0, d.at[..., 2]) * 0.8, colour=(0.030, 0.018, 0.008))
    f.add('head', turned([(0.0006, r * 1.30), (r * 0.62, r * 1.32), (r * 0.50, r * 0.95), (r * 0.92, r * 0.45), (r * 1.0, -r * 0.10), (r * 0.62, -r * 0.80), (0.0006, -r * 1.0)]), seed, closed=True, copies=heads, share=0.9, fine=0.55, name='seeds')


def collar(f):
    """Two broad folds around the neck, so that head and shoulders are one round thing. The upper one is the narrower."""
    for k, (z, wx, wy, thick, tilt) in enumerate(((0.285, 0.214, 0.190, 0.046, 0.066), (0.338, 0.188, 0.172, 0.037, 0.070))):
        # Wound around: it begins and ends behind, one end under the other.
        a = np.linspace(PI - 0.16, 3 * PI + 0.16, 27)
        w = 1 + 0.030 * np.sin(5 * a + 2 * k) + 0.018 * np.sin(9 * a + 1.3 + k)
        pts = np.stack([wx * w * np.sin(a), 0.022 - wy * w * np.cos(a), z - tilt * np.cos(a) + 0.007 * np.sin(4 * a + 1.1 * k)], -1)
        pts[:, 2] += np.linspace(-0.010, 0.010, 27)
        f.add('chest', swept(pts, lambda t, thick=thick, k=k: thick * (1 + 0.14 * np.sin(2 * PI * 7 * t + k)), flat=0.80, up=(0, 0, 1), tips=(0.02, 0.02)), plain(np.asarray(WINE) * (0.85 if k else 1.0)), closed=True, share=0.9, fine=0.9, name=f'collar{k}')


def vessel(f, joint='t3'):
    """The ring in which the chains meet is at 0; the vessel hangs 0.40 below it."""
    glow = np.asarray(EMBER)
    Z = -0.415

    def brass(d, k=1.0):
        d.lay('gold', tone=0.20, tint=(1.0, 0.70, 0.36))
        P.pitted(d, 1.6)
        n = P.noise(d.at, 0.045, 311, 3)
        d.lay('gold', step(0.05, 0.40, n) * 0.6, tone=0.085, tint=(0.95, 0.72, 0.45))
        d.lay('moss', step(0.40, 0.62, P.noise(d.at + 0.7, 0.05, 313, 3)) * 0.22)
        d.lay('cloth', step(0.25, 0.65, P.noise(d.at, 0.07, 315, 3)) * 0.55, colour=(0.020, 0.016, 0.013), dirty=1.0)

    def dress(d):
        brass(d)
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2] - Z
        a = np.arctan2(x, -y) / (2 * PI)
        r = np.hypot(x, y)
        holes = np.zeros(d.h.shape)
        rim = np.zeros(d.h.shape)

        def pierced(q):
            nonlocal holes, rim
            holes = np.maximum(holes, step(0.0008, -0.0008, q))
            rim = np.maximum(rim, np.exp(-((q - 0.0042) / 0.0026) ** 2))
        # Below the lid: leaves, and two dots between them. Above: two rows of drops.
        for n, off, zz, kind in ((9, 0.0, 0.002, 'leaf'), (9, 0.5, 0.017, 'dot'), (9, 0.5, -0.016, 'dot'), (9, 0.0, 0.082, 'drop'), (6, 0.25, 0.118, 'dot'), (8, 0.0, -0.066, 'drop'), (6, 0.0, -0.106, 'dot')):
            s = (np.mod(a * n + off + 0.5, 1) - 0.5) / n * 2 * PI * r
            t = z - zz
            q = np.hypot(s, t)
            if kind == 'leaf':
                # Between two circles.
                pierced(np.hypot(np.abs(s) + 0.0135, t) - 0.0290)
            elif kind == 'drop':
                pierced(np.hypot(s, np.maximum(0, np.abs(t) - 0.012) + 0 * t) - 0.0095 * (1 - 0.35 * np.clip(t / 0.02, -1, 1) * np.sign(zz + 0.001)))
            else:
                pierced(q - 0.0075)
        d.h += rim * 0.0022 * (1 - holes)
        P.groove(d, z - 0.040, 0.0030, 0.0028)
        for zz in (0.047, 0.033, -0.040):
            P.ridge(d, z - zz, 0.0036, 0.0030)
        d.h -= holes * 0.006
        # Coals: brighter low down, never the same twice.
        n = P.noise(d.at, 0.030, 317, 3)
        d.lay('void', holes)
        d.lay('light', holes * (0.72 + 0.28 * np.clip(n * 1.6, -1, 1)), colour=lerp(glow * (1, 0.62, 0.4), glow, np.clip(0.6 - z * 4, 0, 1)[..., None]), power=2.1)
        # And its light lies on the metal around the holes.
        d.lay('light', rim * (1 - holes) * 0.30, colour=glow * (1, 0.7, 0.5), power=0.5)
    prof = [(0.0006, 0.172), (0.012, 0.170), (0.022, 0.160), (0.030, 0.152), (0.060, 0.132), (0.098, 0.096), (0.124, 0.054), (0.136, 0.044), (0.1385, 0.036), (0.1365, 0.028), (0.137, 0.006), (0.126, -0.040), (0.100, -0.084), (0.062, -0.115), (0.030, -0.128), (0.034, -0.140), (0.022, -0.156), (0.0006, -0.162)]
    f.add(joint, turned([(r, z + Z) for r, z in prof]), dress, closed=True, share=2.1, fine=1.5, name='vessel')
    ball_ = lambda z, r, m=None: f.add(joint, placed(P.dome((r, r, r), (0, PI)), at(0, 0, z)), brass, closed=True, share=0.9, fine=0.5)
    ball_(Z + 0.186, 0.018)
    ball_(Z - 0.170, 0.014)
    # Three chains to its rim, one to the lid, and the ring where they meet.
    for k in range(3):
        a = 2 * PI * (k + 0.17) / 3
        x, y = math.sin(a), -math.cos(a)
        f.add(joint, swept([(0.016 * x, 0.016 * y, -0.022), (0.075 * x, 0.075 * y, -0.18), (0.140 * x, 0.140 * y, Z + 0.036)], 0.0070, up=(y, -x, 0)), irons(0.030, 0.16, 0.7), closed=True, share=1.3, fine=0.5)
        f.add(joint, placed(P.dome((0.013, 0.013, 0.016), (0, PI)), at(0.143 * x, 0.143 * y, Z + 0.036)), brass, closed=True, share=0.8, fine=0.4)
    f.add(joint, swept([(0, 0, -0.022), (0, 0, Z + 0.20)], 0.0060, up=(0, 1, 0)), irons(0.026, 0.16, 0.7), closed=True, share=1.3, fine=0.4)
    f.add(joint, turned([(0.006, 0.010), (0.030, 0.002), (0.034, -0.008), (0.028, -0.022), (0.006, -0.030)]), brass, closed=True, share=0.9, fine=0.6)


def censer():
    f = Figure('censer', 1024, (8300, 2000), seed=149, pose=dict(size=SIZE, pose=dict(more=dict(
        t1=hung(None, -0.95, -0.35, 1.60), t2=hung(None, -1.15, -0.35, 1.60), t3=hung(None, -1.10, -0.20, 1.20)))))
    f.quality, f.small = (76, 74, 68), 256
    # From afar a leaf is still as broad as a leaf: drawn from its ends alone it would be a thorn.
    grid = f._grid
    f._grid = lambda q, tol, coarse: (np.array([0.0, 1.0]), np.array([0.0, 0.5, 1.0])) if coarse and q.name.startswith('leaves') else grid(q, tol, coarse)
    n = len(f.sheets)
    # Three robes, each shorter than the one below it. The lowest touches the ground.
    A.skirt(f, robe(UMBER, 0.05, 0.05, 0.10), long=1.000, off=-0.010, folds=0.022, waves=7, seed=71, spread=0.100, share=0.8)
    A.skirt(f, robe(OCHRE, 0.13, 0.12, 0.14), long=0.880, off=0.006, folds=0.034, waves=7, seed=71, spread=0.118, share=1.0, open_=0.20)
    A.skirt(f, robe(np.asarray(OCHRE) * 0.70, 0.20, 0.20, 0.0), long=0.470, off=0.024, folds=0.030, waves=7, seed=71, spread=0.075, share=0.8, open_=0.55)
    G.shirt(f, robe(OCHRE, 0.0, 0.0), 0.012, 0.007, seed=31)
    G.sash(f, wool((0.060, 0.030, 0.022), fade=0.8, dirty=0.8, low=0, creases=2), z=0.062, high=0.075, off=0.030, folds=0.007, seed=18)
    squeezed(f, n, 0.80, 0.86)
    s = lambda z: Loft([(-0.1, 0.176 * 0.80 + 0.040, 0.138 * 0.86 + 0.044, 0.142 * 0.86 + 0.040), (0.2, 0.150 * 0.80 + 0.040, 0.110 * 0.86 + 0.044, 0.098 * 0.86 + 0.040)])
    for k in range(2):
        p, _ = A.around(s(0), 0.055 + 0.021 * k, 0.004, 0, 2 * PI, n=17)
        line(f, 'hips', p, 0.0085, (0.19, 0.125, 0.052), small=k == 1)
    knot(f, 'hips', 0.040, -0.176, 0.062, 0.022, (0.19, 0.125, 0.052), ends=0.30)
    # What he carries: small vessels of clay, a bunch of dry herbs, a bone.
    for x, y, z, r in ((-0.118, -0.145, -0.020, 0.030), (-0.166, -0.086, -0.045, 0.025)):
        f.add('hips', placed(turned([(0.010, 0.052), (0.016, 0.050), (0.012, 0.038), (0.022, 0.026), (r, 0.0), (r * 0.9, -0.022), (r * 0.5, -0.036), (0.001, -0.038)]), at(x, y, z)), lambda d: (d.lay('stone'), d.lay('cloth', 0.8, colour=(0.22, 0.10, 0.050), dirty=0.8), P.groove(d, d.at[..., 2] - z - 0.006, 0.003, 0.0016)), closed=True, share=0.9, fine=0.55, small=True)
        line(f, 'hips', [(x, y, z + 0.045), (x * 0.96, y * 0.98, z + 0.075), (x * 0.93, y * 0.95, 0.062)], 0.0035, small=True, fine=0.35)
    herb = lambda d: (d.lay('hair', colour=(0.105, 0.080, 0.032)), P.torn(d, 0.012, 0.010, 0))
    G.strands(f, [(0.150, -0.118, 0.050), (0.160, -0.124, -0.010), (0.172, -0.128, -0.120)], 7, herb, 0.018, 0.0060, seed=4, joint='hips', spread=2.4, up=(0.6, 0.8, 0), small=0.6, fine=0.45)

    # Sleeves: narrow above, wide as a bell at the wrist, soot at the edge.
    n = len(f.sheets)
    A.sleeve(f, robe(OCHRE, 0.0, 0.05), off=0.006, folds=0.006, seed=37, end=-0.345)
    G.bell_sleeve(f, robe(OCHRE, 0.045, 0.06, 0.07), a=0.050, b=0.106, long=0.255, folds=0.012, seed=33, lining=None)
    G.bell_sleeve(f, robe(UMBER, 0.0, 0.0), a=0.042, b=0.090, long=0.235, folds=0.010, seed=33)
    wound = bands((0.088, 0.050, 0.020), wide=0.020, dirty=0.9, seed=3)
    f.add('fore_r', on(FORE, 0, 2 * PI, -0.05, -0.292, -0.010), wound, closed=True, mirror='fore_l', share=0.8, fine=0.7)
    A.hand(f, wound, finger=wound, big=0.94)

    # The stole: two bands from the neck to the shins, a sign on each, and their ends are burnt.
    def stole(d):
        wool(STOLE, fade=0.40, dirty=0.8, low=0.3, creases=1.3)(d)
        P.border(d, 0.0075, 0.0010, 'LR', 'cloth', None, colour=THREAD)
        x = d.s - d.wide * 0.5
        for z in (0.145, 0.285, 0.425, 0.565):
            sign(d, x, -(d.t - z), 0.019)
        n = P.noise(d.at, 0.04, 321, 3) * 0.07
        d.lay('cloth', step(0.13, 0.03, d.b + n), colour=(0.012, 0.009, 0.008), fade=0.2, dirty=0.2)
        P.torn(d, 0.045, 0.030, 0.10, 'B')
    for x in (-0.072, 0.072):
        G.strip(f, stole, x=x, wide=0.082, long=0.70 if x < 0 else 0.62, out=0.188, z=0.030, seed=int(9 + 40 * x), folds=0.006, share=1.1)

    def yoke(d):
        wool(STOLE, fade=0.40, dirty=0.8, low=0.0, creases=1.3)(d)
        P.border(d, 0.0075, 0.0010, 'LR', 'cloth', None, colour=THREAD)
        sign(d, d.s - d.wide * 0.5, -(d.t - d.long * 0.62), 0.019)
    for x in (-1, 1):
        k = [(x * 0.090, -0.108, 0.272), (x * 0.082, -0.147, 0.180), (x * 0.076, -0.136, 0.040), (x * 0.072, -0.142, -0.100)]
        f.add('chest', ribbon(k, 0.080, lambda a, t, x=x: np.stack([0 * t + 0.10 * x, -np.sin(np.clip(t * 2.2, 0, 1) * PI / 2), np.cos(np.clip(t * 2.2, 0, 1) * PI / 2)], -1)), yoke, free='LR', thick=0.003, face=(0, -1, 0.3), share=1.0, fine=0.8)

    # A short cape over the shoulders, darker, in two layers; a longer one behind.
    n = len(f.sheets)
    narrow = lambda th: 0.225 - 0.075 * np.abs(np.sin(th)) ** 1.5 - 0.045 * step(1.8, 2.9, np.abs(th))
    A.mantle(f, robe(WINE, 0.075, 0.08, 0.0, weave=0.06), z0=0.305, off=0.030, folds=0.012, seed=35, low=narrow, spread=0.030, waves=8)
    squeezed(f, n, 0.86, 0.94)
    A.cloak(f, robe(np.asarray(OCHRE) * 0.72, 0.22, 0.20, 0.16), half=0.98, long=1.16, waves=7, seed=75, folds=0.034, spread=0.05, top=0.000, share=0.8, fine=0.95)
    collar(f)
    hood(f)
    for k in range(2):
        j = f't{k + 1}'
        ms = [at(0, 0, -0.17 / 4 * (i + 0.5), spun(0, 0, 90 * (i % 2))) for i in range(4)]
        a = np.linspace(0, 2 * PI, 9)
        f.add(j, swept(np.stack([0.0125 * np.sin(a), 0 * a, 0.0262 * np.cos(a)], -1), 0.0046, up=(0, 1, 0)), plate(tone=0.15, polish=0.35, rust=0.6, roll=0), closed=True, copies=ms, share=0.8, fine=0.30)
        f.add(j, swept([(0, 0, 0), (0, 0, -0.17)], 0.0058, up=(0, 1, 0)), irons(0.042, 0.13, 0.8), closed=True, share=0.6, fine=0.35)
    vessel(f)
    return f
