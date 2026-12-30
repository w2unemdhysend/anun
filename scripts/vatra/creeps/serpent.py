"""The serpent: as thick as a barrel, dark scales with worn gold at their edges, horns over its eyes, moss on its back."""
import math

import numpy as np

import hides
import plates as P
from plates import PI, ball, cast, join, lerp, less, limb, soft, spun, step, swept, unit
from rest import HEAD as LARGE, LINK, LINKS, ROUND, SKULL
from skin import REST, Creep, chained, down, half, mirrored, one, spot

END = SKULL - LINK * LINKS
#: Half of its width at a place of the axis (metres ahead of its middle).
_at = [SKULL + 0.30, *(SKULL - LINK * i for i in range(LINKS + 1))]
_r = [0.145, *ROUND]


def thick(z):
    from scipy.interpolate import PchipInterpolator
    k = PchipInterpolator(_at[::-1], _r[::-1])
    return np.maximum(k(np.clip(z, END, SKULL + 0.30)), 0.006)


#: Flat underneath, a slight ridge along the back.
def round_(a, r):
    x = np.sin(a) * (1 + 0.03 * np.sin(a) ** 2)
    z = np.where(np.cos(a) > 0, 0.94 * np.cos(a) + 0.05 * np.exp(-(a / 0.22) ** 2), -0.80 * np.abs(np.cos(a)) ** 0.72)
    return x * r, z * r


def side(z0, z1):
    """The left half of a piece of its body: u from the back down to the belly, v towards the tail."""
    def f(u, v):
        z = lerp(z0, z1, v)
        x, h = round_(PI * np.asarray(u, float), thick(z))
        return np.stack([x, -z, h], -1)
    return f


along = chained(['head', *(f's{i + 1}' for i in range(LINKS))], lambda p, u, v: (SKULL + p[:, 1]) / LINK + 0.5)

#: Rows of scales between back and belly, and how many follow each other in one piece.
ACROSS, ROWS, EDGE = 11, 12, 0.765
OLIVE, BLACK, PALE = (0.0235, 0.0275, 0.0165), (0.0050, 0.0060, 0.0056), (0.150, 0.092, 0.030)


def scales(a, b, rows, wrap):
    """Leaves that lie on each other like tiles, the front one on top. a: across, one row a unit; b: along. Gives where in its own leaf each dot is
    (x -1 to 1 across, y -1 at its root to 1 at its tip), how far inside its edge, and two numbers of that leaf."""
    best = np.full(a.shape, 1e9)
    X, Y, E, I, J = (np.zeros(a.shape) for _ in range(5))
    i0, j0 = np.floor(a), np.floor(b)
    for di in (-1, 0, 1, 2):
        i = i0 + di
        off = 0.5 * np.mod(i, 2)
        for dj in (-2, -1, 0, 1):
            j = j0 + dj
            x, y = a - i, (b - (j + off)) / 0.98
            e = 1 - np.abs(x / 1.03) ** 1.55 - np.where(y > 0, np.abs(y) ** 1.55, np.abs(y) ** 3)
            ok = (e > 0) & (j + off < best)
            best = np.where(ok, j + off, best)
            for all_, one_ in ((X, x), (Y, y), (E, e), (I, i), (J, np.mod(j, rows) if wrap else j)):
                all_[...] = np.where(ok, one_, all_)
    return X, Y, E, I, J


def rnd(i, j, k=0):
    q = np.sin(i * 12.9898 + j * 78.233 + k * 37.719) * 43758.5453
    return q - np.floor(q)


def hide(d):
    """One piece of the hide. Its upper and its lower edge are the same, so that the pieces join."""
    u, v = d.u, d.v
    a, b = u / EDGE * ACROSS, v * ROWS
    X, Y, E, I, J = scales(a, b, ROWS, True)
    # Noise that comes back to itself at the end of the piece.
    k = d.long / (2 * PI)
    ring = np.stack([k * np.cos(2 * PI * v), k * np.sin(2 * PI * v), u * d.wide], -1)
    big, mid = P.noise(ring, 0.34, 501, 3), P.noise(ring, 0.05, 505, 3)
    r1, r2 = rnd(I, J), rnd(I, J, 1)
    # Saddles over the back, dark, with a pale line around them, and dark spots between them lower down.
    s = u + 0.035 * (r1 - 0.5) + 0.03 * big
    wave = 0.5 + 0.5 * np.cos(4 * PI * v)
    rim = 0.10 + 0.30 * wave ** 0.8
    saddle = step(rim + 0.012, rim - 0.012, s)
    line = np.exp(-((s - rim - 0.030) / 0.020) ** 2)
    spot_ = step(0.095, 0.065, np.hypot(s - 0.545, 0.42 * (np.mod(2 * v + 0.5, 1) - 0.5) * 1.6))
    dark = np.clip(saddle * 0.92 + spot_ * 0.8, 0, 1)
    c = lerp(np.asarray(OLIVE), np.asarray(BLACK), (dark * 0.9)[..., None])
    c = lerp(c, np.asarray(PALE), (line * 0.42 * (1 - dark) + step(0.64, 0.78, s) * 0.16)[..., None])
    c = c * (0.72 + 0.56 * r2 + 0.22 * mid)[..., None]
    # Each scale: higher towards its tip, a keel along its middle, thin at the edge.
    keel = np.exp(-(X / 0.13) ** 2) * step(-0.9, -0.2, Y) * step(0.98, 0.70, Y) * step(0.70, 0.50, u)
    lift = np.clip(E, 0, 1) ** 0.5
    h = (0.35 + 0.65 * (Y * 0.5 + 0.5)) * lift
    size = d.wide * EDGE / ACROSS
    d.h += (h * 0.170 + keel * 0.055 - 0.07 * np.abs(X) ** 2) * size + mid * 0.0008
    # Worn: the tips and the keels rub against everything.
    tip = step(0.17, 0.03, E) * step(0.10, 0.60, Y)
    rub = np.clip(0.25 + 0.9 * (0.5 + 0.5 * big) + 0.5 * (r1 - 0.5), 0, 1)
    gold = np.clip(tip * 1.25 + keel * 0.16 * step(-0.2, 0.7, Y), 0, 1) * rub * step(0.80, 0.70, u)
    # Dark at its root, where the one before it lies on it.
    c = c * (0.42 + 0.58 * step(-0.55, 0.25, Y))[..., None]
    lay(d, c, 0.42 + 0.16 * r2 + 0.10 * mid, 1.0)
    d.lay('gold', np.clip(gold, 0, 1) * 0.80, tone=0.80, tint=(0.60, 0.36, 0.11))
    # The belly: broad plates, one behind the other.
    low = step(EDGE - 0.004, EDGE + 0.010, u)
    q = np.mod(b + 0.10 * (u - EDGE) / (1 - EDGE), 1)
    plate = np.clip((1 - q) / 0.10, 0, 1) ** 0.5 * (0.45 + 0.55 * q)
    number = rnd(np.floor(b), 5.0 * 0 + 3.0)
    pale = np.asarray((0.105, 0.080, 0.044)) * (0.80 + 0.25 * number + 0.16 * mid)[..., None]
    pale = lerp(pale, np.asarray((0.030, 0.026, 0.018)), np.clip(step(0.10, 0.0, 1 - q) * 0.7 + step(EDGE + 0.07, EDGE, u) * 0.75 + step(0.05, 0.6, big) * 0.35, 0, 1)[..., None])
    d.h = lerp(d.h, d.h * 0 + plate * 0.0075, low)
    lay(d, pale, 0.44, low)
    d.lay('chitin', step(0.0035, 0.0, E) * (1 - low) * 0.8, colour=(0.008, 0.007, 0.006), dark=(0.004, 0.004, 0.004), old=0)


def lay(d, c, rough, mask):
    """A colour that has been mixed already."""
    d.lay('plain', mask, colour=c, rough=rough)


def plain(d, colour, rough=0.5):
    w, di = P._worn(d), P._dirt(d)
    c = colour * (1 + 0.5 * w - 0.55 * di)[..., None]
    return c, np.clip(rough + 0.25 * di, 0.2, 0.95), 0.0, 0.0


P.STUFF.update(plain=plain)


def trunk(f):
    # Pieces, each as long as it is thick, so that the scales grow smaller towards both ends and keep their shape.
    cuts = [SKULL + 0.24]
    while cuts[-1] > END + 0.02:
        z = cuts[-1]
        for _ in range(4):
            l = 3.05 * float(thick((z + z - (l if _ else 0.5)) / 2))
        cuts.append(z - max(l, 0.16))
    cuts[-1] = END
    n = len(cuts) - 1
    middle = int(np.argmin([abs((a + b) / 2 - 0.4) for a, b in zip(cuts, cuts[1:])]))
    order = [middle, *(i for i in range(n) if i != middle)]
    g = [side(cuts[i], cuts[i + 1]) for i in order]
    also = [(mirrored(g[0]), {})] + [(q, {}) for x in g[1:] for q in (x, mirrored(x))]
    f.put(along, g[0], hide, also=also, us=(np.linspace(0, 1, 9), [0, 0.22, 0.46, 0.74, 1]), vs=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), share=1.65, lit=1)
    print('pieces', n)

    # Horny teeth along the spine, the largest behind the neck.
    spikes = []
    rng = np.random.default_rng(3)
    z = SKULL - 0.16
    while z > -2.3:
        r = float(thick(z))
        big = r * (0.42 * np.interp(z, [-2.3, -0.5, 1.8, 3.0, SKULL], [0.35, 0.62, 1.0, 0.95, 0.6])) * rng.uniform(0.82, 1.12)
        spikes.append((z, r, big, rng.uniform(-0.10, 0.10)))
        z -= 0.34 * r + 0.035

    def tooth(z, r, big, lean):
        a = np.array([0, -z, r * 0.90])
        pts = [a + (0, -big * 0.45, 0), a + (lean * big, big * 0.10, big * 0.55), a + (lean * big * 2, big * 0.95, big * 0.98)]
        return swept(pts, lambda t: big * np.interp(t, [0, 0.35, 0.75, 1], [0.46, 0.34, 0.15, 0.01]), 0.55, up=(1, 0, 0))

    def horny(d):
        d.lay('chitin', colour=(0.115, 0.088, 0.058), dark=(0.020, 0.017, 0.013), rings=step(0.45, 0.0, d.v), rough=0.40)
        d.h += 0.0016 * np.sin(d.v * 34 + 2 * P.noise(d.at, 0.05, 61, 2)) * step(0.0, 0.3, d.v)
        d.lay('bone', step(0.60, 0.95, d.v) * 0.8, colour=(0.40, 0.31, 0.19), old=0.5)
    keep, drop = spikes[::2], spikes[1::2]
    f.put(along, tooth(*keep[4]), horny, also=[(tooth(*q), {}) for i, q in enumerate(keep) if i != 4], us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=([0, 0.4, 0.75, 1], [0, 0.45, 1]), closed=True, share=1.1, lit=3)
    f.put(along, tooth(*drop[4]), horny, also=[(tooth(*q), {}) for i, q in enumerate(drop) if i != 4], us=np.linspace(0, 1, 7), vs=[0, 0.4, 0.75, 1], closed=True, share=0.9, small=True, lit=3)

    # Moss, where the rain stands on it: pads that hang down on one side, and tufts on them.
    pads = [(2.62, 0.30, -0.35, 1.30), (1.72, 0.44, -1.35, 0.62), (0.92, 0.50, -0.50, 1.45), (0.02, 0.46, -1.25, 0.70), (-0.80, 0.42, -0.55, 1.15), (-1.55, 0.36, -1.10, 0.55), (-2.35, 0.28, -0.6, 0.9)]

    def pad(z0, l, a0, a1):
        def g(u, v):
            z = z0 + l * (0.5 - v)
            a = lerp(a0, a1, u)
            over = 0.016 + 0.026 * np.sin(PI * np.clip(u, 0, 1)) ** 0.7 * np.sin(PI * np.clip(v, 0, 1)) ** 0.7
            x, h = round_(np.abs(a), thick(z) + over)
            return np.stack([x * np.sign(a), -z, h], -1)
        return g

    def green(d):
        e = d.edge('LRTB')
        n = P.noise(d.p, 0.13, 71, 4)
        # No carpet: it has grown outwards from a few places, and between them the scales look through.
        far = np.hypot((d.u - 0.5) * 1.12, (d.v - 0.5) * 1.04) * 2
        ragged = 0.30 * (1 - far) - 0.15 * n - 0.05 * P.noise(d.p, 0.035, 79, 3) - 0.035
        d.alpha = np.minimum(d.alpha, step(-0.006, 0.006, np.minimum(ragged, e - 0.010))).astype(np.float32)
        d.lay('moss', colour=(0.034, 0.043, 0.014))
        lumps = P.noise(d.p, 0.034, 73, 3)
        d.h += 0.010 * lumps + 0.0035 * P.noise(d.p, 0.006, 75, 2)
        d.lay('moss', step(0.15, 0.7, lumps) * 0.7, colour=(0.070, 0.076, 0.024))
        d.lay('moss', step(-0.1, -0.7, lumps) * 0.7, colour=(0.012, 0.015, 0.007))
        # Small pale cups of lichen.
        c = P.cells(d.p, 0.075, 77)
        d.lay('stone', step(0.026, 0.032, c) * step(0.2, 0.6, n) * 0.8, colour=(0.30, 0.31, 0.22))
    g = [pad(*q) for q in pads]
    f.put(along, g[2], green, also=[(q, {}) for i, q in enumerate(g) if i != 2], us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=(np.linspace(0, 1, 5), np.linspace(0, 1, 3)), face=(0.3, 0, 1), share=0.95, lit=2)

    def tuft(z0, l, a, high):
        def g(u, v):
            z = z0 + l * (0.5 - v)
            r = thick(z) + 0.010
            x, h = round_(np.full(np.shape(v), abs(a)), r)
            p = np.stack([x * np.sign(a), -z + 0.02 * np.sin(v * 9 + z0), h], -1)
            out = np.array([math.sin(a), 0.35, math.cos(a)])
            return p + out * (u * high)[..., None] - np.array([0, 0, 1.0]) * (u * u * high * 0.5 * abs(math.sin(a)))[..., None]
        g.face = np.array([math.cos(a), 0, -math.sin(a)])
        return g
    tufts = []
    for z0, l, a0, a1 in pads:
        for q, high in ((0.32, 0.085), (0.56, 0.115), (0.80, 0.100)):
            tufts.append(tuft(z0 + 0.05 * math.sin(q * 40 + z0), l * 0.72, lerp(a0, a1, q) + 0.02, high))

    def blades(d):
        d.lay('bristle', colour=(0.020, 0.027, 0.010), tip=(0.095, 0.105, 0.036))
        hides.fringe(d, 62, (0.35, 1.0), 0.30, 0.0034, 31, curl=0.5, ends=0.12)
    f.put(along, tufts[7], blades, also=[(q, {}) for i, q in enumerate(tufts) if i != 7], us=[0, 1], vs=(np.linspace(0, 1, 5), [0, 0.5, 1]), face=tufts[7].face, airy=True, share=0.9)


#: Everything of the head is given from the place where the skull begins: -y ahead, z up.
HEAD = P.at(0, -SKULL, 0, None, LARGE)


def skull(p):
    m = p * np.array([1.0, 1, 1])
    ax = np.abs(p[..., 0])
    m[..., 0] = ax
    t = ball(m, (0, -0.21, 0.030), (0.150, 0.250, 0.118))
    t = join(t, ball(m, (0.120, -0.135, -0.010), (0.112, 0.185, 0.100)), 0.05)
    t = join(t, ball(m, (0, -0.495, 0.004), (0.112, 0.205, 0.076)), 0.07)
    t = join(t, ball(m, (0.028, -0.640, 0.000), (0.055, 0.075, 0.052)), 0.05)
    t = join(t, limb(m, (0.060, -0.520, 0.070), (0.142, -0.265, 0.118), 0.024, 0.040), 0.035)
    t = join(t, limb(m, (0.098, -0.560, -0.020), (0.176, -0.130, -0.030), 0.020, 0.026), 0.03)
    # The bone over the nose, and the hollows beside it.
    t = join(t, limb(m, (0, -0.640, 0.045), (0, -0.300, 0.128), 0.018, 0.030), 0.035)
    t = less(t, ball(m, (0.115, -0.470, 0.060), (0.030, 0.075, 0.026)), 0.035)
    t = less(t, ball(m, (0.158, -0.385, 0.052), 0.040), 0.020)
    t = less(t, ball(m, (0.060, -0.690, 0.026), (0.016, 0.018, 0.012)), 0.014)
    cut = lerp(-0.040, -0.115, step(-0.16, -0.04, p[..., 1]))
    return np.maximum(t, cut - p[..., 2])


def lower(p):
    m = p * 1.0
    m[..., 0] = np.abs(p[..., 0])
    t = ball(m, (0, -0.36, -0.070), (0.112, 0.290, 0.050))
    t = join(t, limb(m, (0.128, -0.070, -0.050), (0.080, -0.520, -0.066), 0.046, 0.032), 0.04)
    t = join(t, ball(m, (0, -0.610, -0.064), (0.070, 0.080, 0.036)), 0.04)
    t = np.maximum(t, p[..., 2] + 0.043)
    return less(t, ball(m, (0, -0.36, -0.030), (0.070, 0.24, 0.026)), 0.015)


def face(d, upper):
    """Shields on the head, small scales on the cheeks, flesh inside the mouth."""
    at = (d.at + np.array([0, SKULL, 0])) / LARGE
    x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
    n = d.n
    q = np.stack([x, y * 0.8, z], -1)
    c = P.cells(q, 0.060, 511)
    c2 = P.cells(q, 0.036, 517)
    big, mid = P.noise(q, 0.16, 521, 3), P.noise(q, 0.020, 525, 3)
    front = step(-0.30, -0.42, y)
    gap = np.where(front > 0.5, c, c2)
    k = np.clip(gap / 0.011, 0, 1) ** 0.5
    d.h += k * 0.0062 + mid * 0.0012
    dark = np.clip(0.62 + 0.45 * big + step(0.03, 0.0, np.abs(z - 0.045 + 0.12 * (y + 0.38))) * 0.7 * step(0.09, 0.11, x), 0, 1)
    col = lerp(np.asarray(OLIVE) * 1.15, np.asarray(BLACK), dark[..., None])
    col = lerp(col, np.asarray(PALE), (step(-0.012, -0.034, z) * 0.35)[..., None])
    lay(d, col * (0.62 + 0.25 * step(0.004, 0.018, gap) + 0.3 * mid)[..., None], 0.44, 1.0)
    d.lay('gold', np.exp(-((gap - 0.0040) / 0.0013) ** 2) * np.clip(0.30 + 0.8 * big, 0, 1) * 0.72, tone=0.80, tint=(0.60, 0.36, 0.11))
    d.lay('chitin', step(0.0022, 0.0004, gap) * 0.9, colour=(0.008, 0.007, 0.006), dark=(0.004, 0.004, 0.004), old=0)
    # Inside.
    inner = step(0.86, 0.95, -n[..., 2]) * step(-0.030, -0.036, z) if upper else step(0.55, 0.85, n[..., 2]) * step(-0.095, -0.060, z)
    inner = inner * step(-0.02, -0.08, y)
    d.lay('skin', inner, colour=(0.21, 0.050, 0.046), rough=0.30)
    d.h += inner * (0.0030 * np.sin(y / 0.014 * PI) * step(0.10, 0.03, x) - k * 0.0050)


def head(f):
    skin = lambda up: (lambda d: face(d, up))
    ways = dict(far=0.95, fine=(220, 240), turn=spun(90, 0, 0))
    a, b = half(P.placed(cast(skull, (0, -0.33, 0.015), **ways), HEAD))
    f.put('head', a, skin(True), also=[(b, {})], us=(np.linspace(0, 1, 13), np.linspace(0, 1, 7)), vs=(np.linspace(0, 1, 19), np.linspace(0, 1, 8)), share=1.45)
    a, b = half(P.placed(cast(lower, (0, -0.34, -0.066), **ways), HEAD))
    f.put('jaw', a, skin(False), also=[(b, {})], us=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 13), np.linspace(0, 1, 6)), share=1.0)

    # Eyes of amber with an upright slit.
    def eye(d):
        n = d.n
        slit = np.abs(n[..., 1] + 0.30)
        d.lay('gem', colour=(0.55, 0.24, 0.03), power=0.0)
        ray = P.noise(np.stack([np.arctan2(n[..., 1] + 0.3, n[..., 2]) * 3, slit * 2, slit * 0], -1), 0.4, 81, 2)
        d.lay('light', 1.0, colour=(0.95, 0.40, 0.05), power=np.clip(0.30 + 0.24 * ray - 0.42 * slit, 0.03, 1))
        d.lay('gem', step(0.62, 0.80, slit), colour=(0.05, 0.018, 0.006), power=0.0)
        d.lay('void', step(0.17, 0.11, slit / np.sqrt(np.clip(1.02 - n[..., 2] ** 2, 0.05, 1))))
    f.put('head', P.dome((1, 1, 1), (0, PI)), eye, copies=[HEAD @ P.at(s * 0.131, -0.385, 0.050, None, 0.0345) for s in (-1, 1)], closed=True, us=(np.linspace(0, 1, 11), np.linspace(0, 1, 6)), vs=(np.linspace(0, 1, 8), np.linspace(0, 1, 5)), share=0.05)

    def horn(d):
        t = d.v
        d.lay('chitin', colour=(0.125, 0.092, 0.058), dark=(0.018, 0.015, 0.012), rings=step(0.55, 0.05, t), rough=0.36)
        ring = np.sin(t * 60 + 1.6 * P.noise(d.at, 0.05, 83, 2))
        d.h += 0.0026 * ring * step(0.02, 0.15, t) * step(0.95, 0.6, t) + 0.0010 * P.noise(np.stack([d.u * 0.5, d.t * 0.2, d.u * 0], -1), 0.03, 85, 2)
        d.lay('bone', step(0.55, 0.95, t) * 0.85, colour=(0.44, 0.35, 0.22), old=0.5)

    def pair(points, radius, flat=0.85):
        pts = np.asarray(points, float)
        g = P.placed(swept(pts, radius, flat, up=(0, 0, 1) if abs(unit(pts[-1] - pts[0])[2]) < 0.8 else (1, 0, 0)), HEAD)
        return g, mirrored(g)
    long = pair([(0.100, -0.285, 0.100), (0.142, -0.170, 0.190), (0.196, 0.020, 0.262), (0.212, 0.200, 0.268), (0.196, 0.310, 0.300)], soft((0, 0.040), (0.15, 0.044), (0.5, 0.030), (0.85, 0.013), (1, 0.001)))
    low = pair([(0.150, -0.140, 0.010), (0.232, -0.020, 0.030), (0.300, 0.110, 0.020), (0.322, 0.200, 0.045)], soft((0, 0.034), (0.3, 0.031), (0.75, 0.014), (1, 0.001)))
    brow = pair([(0.105, -0.395, 0.105), (0.132, -0.350, 0.155), (0.158, -0.275, 0.190)], soft((0, 0.022), (0.4, 0.018), (1, 0.001)))
    chin = pair([(0.105, -0.200, -0.085), (0.140, -0.110, -0.125), (0.160, 0.000, -0.135)], soft((0, 0.024), (0.4, 0.019), (1, 0.001)))
    nose = P.placed(swept([(0, -0.630, 0.040), (0, -0.622, 0.092), (0, -0.560, 0.140)], soft((0, 0.024), (0.4, 0.018), (1, 0.001)), up=(1, 0, 0)), HEAD)
    f.put('head', long[0], horn, also=[(long[1], {}), (low[0], {}), (low[1], {})], us=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 9), [0, 0.4, 0.75, 1]), closed=True, share=1.1)
    f.put('head', brow[0], horn, also=[(brow[1], {}), (nose, {}), (chin[0], {'head': 'jaw'}), (chin[1], {'head': 'jaw'})], us=np.linspace(0, 1, 7), vs=np.linspace(0, 1, 5), closed=True, share=1.0, small=True)

    # Fangs that lie outside the lower lip, and small teeth behind them.
    def ivory(d):
        d.lay('bone', colour=(0.62, 0.52, 0.36), old=0.45)
        d.lay('skin', step(0.16, 0.04, d.v), colour=(0.20, 0.05, 0.045), rough=0.35)
        d.lay('bone', step(0.7, 1, d.v) * 0.6, colour=(0.80, 0.72, 0.55), old=0.1)
    fang = pair([(0.080, -0.590, -0.022), (0.090, -0.612, -0.090), (0.084, -0.590, -0.170), (0.076, -0.560, -0.200)], soft((0, 0.021), (0.2, 0.0195), (0.6, 0.012), (1, 0.0008)), 0.9)
    f.put('head', fang[0], ivory, also=[(fang[1], {})], us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=(np.linspace(0, 1, 7), [0, 0.5, 1]), closed=True, share=1.0)

    def rowed(top):
        pts = [(0.086, -0.560, -0.038), (0.122, -0.420, -0.040), (0.150, -0.260, -0.044), (0.160, -0.160, -0.052)] if top else [(0.052, -0.630, -0.050), (0.088, -0.500, -0.050), (0.112, -0.330, -0.050), (0.124, -0.190, -0.050)]
        line = P.curve(np.asarray(pts))
        h = -0.046 if top else 0.036

        def g(u, v):
            p = line(np.clip(v, 0, 1))[..., :3]
            return P.moved(HEAD, p + np.stack([0 * u, 0 * u + 0.012 * u, (u - 0.12) * h * np.interp(v, [0, 0.1, 0.6, 1], [0.6, 1, 0.8, 0.4])], -1))
        g.face = (1.0, 0.0, 0.0)
        return g

    def teeth(d):
        q = np.mod(d.v * 11, 1) - 0.5
        d.lay('bone', colour=(0.60, 0.50, 0.35), old=0.4)
        d.lay('skin', step(0.25, 0.10, d.u), colour=(0.20, 0.05, 0.045), rough=0.35)
        d.alpha = np.minimum(d.alpha, step(0.02, -0.02, np.abs(q + 0.10 * d.u) - 0.40 * np.clip(1 - d.u, 0, 1) ** 0.75)).astype(np.float32)
    g = rowed(True), rowed(False)
    m = [mirrored(q) for q in g]
    for q in m:
        q.face = (-1.0, 0, 0)
    f.put('head', g[0], teeth, also=[(m[0], {}), (g[1], {'head': 'jaw'}), (m[1], {'head': 'jaw'})], us=[0, 1], vs=np.linspace(0, 1, 7), face=(1, 0, 0), airy=True, small=True, share=0.9)

    # The tongue lies in its mouth until it is put out.
    def tongue(u, v):
        t = np.clip(v, 0, 1)
        y = lerp(-0.200, -0.640, t)
        x = (u - 0.5) * np.interp(t, [0, 0.5, 0.75, 1], [0.040, 0.032, 0.040, 0.085])
        return P.moved(HEAD, np.stack([x, y, -0.0415 + 0.004 * np.cos((u - 0.5) * PI)], -1))

    def forked(d):
        d.lay('skin', colour=(0.090, 0.016, 0.022), rough=0.25)
        d.lay('skin', step(0.55, 0.9, d.v), colour=(0.022, 0.010, 0.014), rough=0.25)
        x, t = np.abs(d.u - 0.5) * 2, d.v
        k = np.clip((t - 0.68) / 0.32, 0, 1)
        d.alpha = np.minimum(d.alpha, np.where(t < 0.68, 1.0, step(0.03, -0.03, np.abs(x - 0.62 * k) - 0.46 * (1 - k) ** 0.8 * (1 - 0.5 * k)))).astype(np.float32)
    f.put(down(['t1', 't2'], [0.55], 0.25), tongue, forked, us=[0, 0.5, 1], vs=np.linspace(0, 1, 9), face=(0, 0, 1), small=True, airy=True, share=0.9)


def serpent():
    f = Creep('serpent', 1024, (8800, 1950), far=0.30, seed=221)
    trunk(f)
    head(f)
    return f
