"""Faces of people. A head is a field of distances (plates.cast walks along rays to it): skull and jaw first, then flesh, eyes behind lids, a nose, lips, ears.
Everything is in the space of the joint `head`: x to its right, -y ahead, z up, the chin at 0, metres. PEOPLE says how each of them differs."""
import numpy as np
from scipy.ndimage import map_coordinates

import garb as G
import plates as P
from plates import PI, Loft, ball, join, lerp, less, limb, on, step

#: Where an eye is, how wide it is cut and how large the ball behind the lids is.
EYE = np.array([0.0316, -0.0748, 0.1185])
BALL, WIDE = 0.0125, 0.0155

#: jaw: how broad it is below the ears. full: flesh on the cheeks. nose: how long, hook: how bent, broad: its wings. lips: how thick. brow: how far the bone stands out, up: how high the hair of it lies.
#: age 0 to 1. lid: how far the eye is open, eye: how large it is, tilt: how much higher its outer corner. smile: how far the corners of the mouth are drawn up, 0 to 1: nobody here looks sour.
PLAIN = dict(jaw=1.0, full=1.0, nose=1.0, hook=0.0, broad=1.0, lips=1.0, brow=1.0, up=0.0, age=0.1, lid=1.0, eye=1.0, tilt=1.0, chin=1.0, soft=0.0, smile=0.6,
             skin=(0.47, 0.295, 0.205), hair=(0.055, 0.033, 0.020), eyes=(0.055, 0.105, 0.115), stubble=0.0, short=0.0, arch=0.3, bushy=1.0, scar=0.0, freckles=0.0)
PEOPLE = {
    # An old man who has read much by candle light and likes to tell of it: lines from laughing, long nose, white brows.
    'warlock': dict(jaw=0.97, full=0.98, nose=1.06, hook=0.45, lips=0.85, brow=1.05, up=0.0010, age=0.72, lid=0.96, smile=0.65, chin=1.02, skin=(0.50, 0.340, 0.255), hair=(0.30, 0.285, 0.26), eyes=(0.30, 0.15, 0.04), bushy=1.5, stubble=0.8, short=1.0),
    # Weather and wind, a short beard, an old scar, and an eye for a joke.
    'ranger': dict(jaw=0.98, nose=0.99, hook=0.12, age=0.18, smile=0.62, skin=(0.47, 0.310, 0.218), hair=(0.060, 0.032, 0.017), eyes=(0.085, 0.120, 0.050), stubble=0.5, short=1.0, scar=0.8, arch=0.35),
    # Calm and friendly.
    'cleric': dict(jaw=0.83, full=1.02, nose=0.86, broad=0.82, lips=1.34, brow=0.3, up=0.0022, age=0.0, lid=1.05, eye=1.15, tilt=1.6, chin=0.86, soft=1.0, smile=0.68, skin=(0.54, 0.350, 0.255), hair=(0.12, 0.062, 0.026), eyes=(0.070, 0.13, 0.20), arch=0.85, bushy=0.70, freckles=0.35),
    # Has seen many roads and is at home on all of them.
    'weaver': dict(jaw=0.94, full=1.06, nose=0.92, broad=1.06, lips=1.06, brow=0.65, up=0.0012, age=0.22, lid=0.90, tilt=2.2, smile=0.66, skin=(0.50, 0.335, 0.222), hair=(0.022, 0.016, 0.013), eyes=(0.065, 0.036, 0.017), arch=0.35),
    # Pale and quiet, with a wry corner of the mouth.
    'reaper': dict(jaw=0.92, full=1.08, nose=0.93, broad=0.90, lips=1.10, brow=0.62, up=0.0006, age=0.02, lid=0.99, eye=1.08, tilt=1.9, chin=0.90, soft=0.70, smile=0.60, skin=(0.54, 0.385, 0.315), hair=(0.014, 0.012, 0.013), eyes=(0.20, 0.23, 0.27), arch=0.70, bushy=0.85),
    # Broad and good-natured.
    'warrior': dict(jaw=1.07, full=1.06, nose=1.02, broad=1.08, brow=1.10, age=0.25, smile=0.60, chin=1.06, skin=(0.51, 0.335, 0.240), hair=(0.115, 0.060, 0.026), eyes=(0.070, 0.115, 0.150), stubble=0.5, short=1.0, bushy=1.2),
    # Dark skin, a fine nose, looks at things for a long time.
    'gravimancer': dict(jaw=0.98, full=1.02, nose=0.98, broad=1.14, lips=1.30, brow=0.85, up=0.0008, age=0.08, eye=1.03, smile=0.55, skin=(0.185, 0.100, 0.062), hair=(0.012, 0.010, 0.009), eyes=(0.075, 0.040, 0.020), arch=0.45),
    # Curious, freckled, soot behind the ears.
    'artificer': dict(jaw=0.87, full=1.04, nose=0.85, broad=0.86, lips=1.22, brow=0.4, up=0.0024, age=0.0, lid=1.06, eye=1.13, tilt=1.2, chin=0.88, soft=0.9, smile=0.75, skin=(0.53, 0.345, 0.250), hair=(0.17, 0.05, 0.016), eyes=(0.070, 0.130, 0.075), arch=0.60, bushy=0.80, freckles=0.8),
}


def of(who):
    return {**PLAIN, **(PEOPLE[who] if isinstance(who, str) else who)}


def lids(x, w):
    """The upper and the lower edge of the opening, by how far aside a place is. Whoever smiles draws the lower one up a little."""
    wide, lid = WIDE * w['eye'], w['lid'] * w['eye']
    u = np.clip((x - EYE[0]) / wide, -1, 1)
    tilt = 0.0007 * w['tilt'] * u
    return EYE[2] + tilt + 0.0053 * lid * (1 - np.abs(u) ** 2.4) * (1 - 0.10 * u), EYE[2] + tilt - (0.0046 - 0.0007 * w['smile']) * lid * (1 - np.abs(u) ** 2.0) * (1 + 0.10 * u)


def corner(w):
    """Where the lips end."""
    s = w['smile']
    return np.array([0.0262 + 0.0020 * s, -0.0826 + 0.0012 * s, 0.0518 + 0.0064 * s])


def field(p, w):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    X, Y, Z = x[..., 0], x[..., 1], x[..., 2]
    full, age, soft, s, j = w['full'], w['age'], w['soft'], w['smile'], w['jaw']
    # Skull: a round back, a forehead that is flatter than the rest.
    d = ball(x, (0, 0.016, 0.153), (0.0765, 0.0965, 0.0865))
    d = join(d, ball(x, (0, -0.020, 0.152), (0.0650, 0.0735 + 0.0020 * soft, 0.0700)), 0.030)
    # The middle of the face down to the jaw, and the jaw itself from below the ear to the chin.
    d = join(d, ball(x, (0, -0.016, 0.082), (0.0610, 0.0660, 0.0680)), 0.034)
    d = join(d, limb(x, (0.0395 * j, -0.004, 0.040), ((0.0155 - 0.0040 * soft) * j, -0.0670, 0.0145), 0.0155, 0.0145), 0.030)
    d = join(d, limb(x, (0.0500 * j, 0.006, 0.092), (0.0405 * j, -0.004, 0.042), 0.0145, 0.0140), 0.026)
    d = join(d, ball(x, (0, -0.0735, 0.0165), ((0.0205 - 0.0040 * soft) * j, 0.0160 * w['chin'], 0.0150)), 0.022)
    # Cheekbones, the round of the cheek that a smile lifts, and the flesh between it and the jaw: without that there is a hollow beside the mouth, and everybody looks hungry.
    d = join(d, ball(x, (0.0445, -0.0560, 0.0995), (0.0235, 0.0220, 0.0160)), 0.026)
    d = join(d, ball(x, (0.0345, -0.0655, 0.0775 + 0.0030 * s), (0.0200 * full, 0.0190 * full, 0.0200)), 0.026)
    d = join(d, ball(x, (0.0325, -0.0475, 0.0510), (0.0200 * full, 0.0250 * full, 0.0260)), 0.030)
    # What carries the lips.
    d = join(d, ball(x, (0, -0.0730, 0.0555), (0.0320, 0.0205, 0.0265)), 0.026)
    # Brows: a soft edge over the eyes that runs out to the temples.
    b, o = 0.0080, 0.0026 * w['brow']
    d = join(d, limb(x, (0.0110, -0.0822 - o, 0.1405), (0.0350, -0.0762 - o, 0.1445), b, b * 0.9), 0.020)
    d = join(d, limb(x, (0.0350, -0.0762 - o, 0.1445), (0.0560, -0.0555, 0.1375), b * 0.9, b * 0.8), 0.018)
    # The hollow of the eye, wide and not deep.
    d = less(d, ball(x, (EYE[0] + 0.0005, -0.1015, EYE[2] + 0.0020), (0.0205, 0.0165, 0.0120)), 0.018)
    # Lids: a thin skin around the ball, cut open like an almond. A fold above.
    q = x - EYE
    r = np.sqrt((q * q).sum(-1))
    d = join(d, r - (BALL + 0.0016), 0.0075)
    up, low = lids(X, w)
    wide = WIDE * w['eye']
    fold = np.abs(np.hypot(Z - (up + 0.0038 - 0.0008 * age), np.maximum(0, np.abs(X - EYE[0]) - wide * 0.95)))
    d = d + 0.0009 * np.exp(-(fold / 0.0012) ** 2) * step(-0.068, -0.074, Y)
    hole = np.maximum(np.maximum(Z - up, low - Z), np.maximum(np.abs(X - EYE[0]) - wide, Y + 0.058))
    d = less(d, hole, 0.0011)
    d = np.minimum(d, r - BALL)
    # The nose: a bridge that melts into the cheeks, a round tip, wings with holes in them.
    n, bent, wing = w['nose'], w['hook'], w['broad']
    tip = np.array([0, -0.0922 - 0.0166 * n, 0.0845 - 0.0025 * bent + 0.0022 * soft])
    ridge = (0, -0.0958 - 0.0036 * bent, 0.1075)
    d = join(d, limb(p, (0, -0.0835, 0.1345), ridge, 0.0074, 0.0080), 0.024)
    d = join(d, limb(p, ridge, tip, 0.0078, 0.0086), 0.014)
    d = join(d, ball(p, tip + (0, 0.0002, -0.0002), (0.0098 * wing, 0.0094, 0.0090)), 0.008)
    d = join(d, ball(x, (0.0115 * wing, -0.0970, 0.0803), (0.0066, 0.0100, 0.0073)), 0.0080)
    d = join(d, limb(p, (0, -0.1035, 0.0770), (0, -0.0950, 0.0745), 0.0042), 0.0070)
    d = less(d, ball(x, (0.0066 * wing, -0.1005 - 0.004 * (n - 1), 0.0728), (0.0033, 0.0052, 0.0032)), 0.0032)
    # From the wings down past the mouth: hardly there in the young, soft in the old.
    out = 0.0034 * (1 - age)
    a, c = np.array([0.0205, -0.0970 - out, 0.0785]), np.array([0.0335, -0.0885 - out, 0.0630])
    d = less(d, limb(x, a, c, 0.0008 + 0.0022 * age, 0.0002 + 0.0014 * age), 0.0085 + 0.0041 * age)
    # The groove over the lip, the lips, the line between them, the dent over the chin.
    f, e = w['lips'], corner(w)
    d = less(d, limb(p, (0, -0.1010, 0.0705), (0, -0.0998, 0.0630), 0.0016), 0.0050)
    d = join(d, limb(x, (0.0042, -0.0934, 0.0566), e, 0.0046 * f, 0.0018), 0.0060)
    d = join(d, ball(x, (0, -0.0940, 0.0548), (0.0062, 0.0046, 0.0036)), 0.0040)
    d = join(d, limb(x, (0.0000, -0.0918, 0.0468), e + (-0.0030, 0.0004, -0.0016), 0.0060 * f, 0.0022), 0.0070)
    m = np.array([0.0130, -0.0985, 0.0519])
    d = less(d, limb(x, (0.0, -0.1010, 0.0518), m, 0.0011), 0.0024)
    d = less(d, limb(x, m, e + (-0.0016, -0.0046, 0.0001), 0.0011, 0.0004), 0.0024)
    d = less(d, ball(x, (0, -0.1010, 0.0345), (0.0170, 0.0108, 0.0050)), 0.0130)
    # Ears: a shell with a rim and a lobe.
    e = join(ball(x, (0.0760, 0.0150, 0.1140), (0.0072, 0.0160, 0.0220)), ball(x, (0.0725, 0.0085, 0.0910), (0.0060, 0.0090, 0.0105)), 0.010)
    e = less(e, ball(x, (0.0830, 0.0100, 0.1130), (0.0050, 0.0095, 0.0150)), 0.0050)
    d = join(d, e, 0.0070)
    # Down into the collar.
    return join(d, limb(p, (0, 0.024, -0.09), (0, 0.016, 0.05), 0.0530 - 0.0050 * soft, 0.0480 - 0.0060 * soft), 0.030 - 0.008 * soft)


def head(w, fine=(900, 760)):
    """The surface of it, with the seam at the back of the head and twice as many places in front as behind."""
    middle = np.array([0, -0.004, 0.104], np.float32)
    kept = {}

    def way(u, v):
        a = 2 * PI * (u - 0.5) - 0.55 * np.sin(2 * PI * (u - 0.5))
        c = lerp(0.001, PI - 0.001, v)
        return np.stack([-np.sin(c) * np.sin(a), -np.sin(c) * np.cos(a), np.cos(c)], -1)

    def g(u, v):
        if 'r' not in kept:
            t = None
            # First roughly, then again from close by with every place there is. What is not smooth about it comes last: it costs the most.
            for n, start, turns in ((5, 0.24, 60), (1, 0.0035, 13)):
                uu, vv = np.meshgrid(np.linspace(0, 1, fine[0] // n + 1), np.linspace(0, 1, fine[1] // n + 1))
                d = way(uu, vv).astype(np.float32)
                if t is None:
                    r = np.full(uu.shape, start, np.float32)
                else:
                    r = map_coordinates(t, [vv * (t.shape[0] - 1), uu * (t.shape[1] - 1)], order=1).astype(np.float32) + np.float32(start)
                for _ in range(turns):
                    r = np.maximum(r - np.clip(field(middle + d * r[..., None], w), -0.003, 0.04) * 0.8, 0.002).astype(np.float32)
                t = r
            t = t - 0.0006 * P.noise(middle + d * t[..., None], 0.035, 211, 2)
            t[:, -1] = t[:, 0]
            t[0], t[-1] = t[0].mean(), t[-1].mean()
            kept['r'] = np.pad(np.pad(t[:, :-1], ((0, 0), (3, 4)), 'wrap'), ((3, 3), (0, 0)), 'reflect')
        uw = np.mod(u, 1.0)
        uw = np.where((uw == 0) & (np.asarray(u) > 0.5), 1.0, uw)
        r = map_coordinates(kept['r'], [np.clip(v, 0, 1) * fine[1] + 3, uw * fine[0] + 3], order=1)
        return middle + way(u, v) * r[..., None]
    return g


def bump(a, at_, size):
    return np.exp(-(((a - np.asarray(at_)) / np.asarray(size)) ** 2).sum(-1))


def paint(at, w):
    """Colour, roughness and small heights for places on the head."""
    x = np.stack([np.abs(at[..., 0]), at[..., 1], at[..., 2]], -1)
    X, Y, Z = x[..., 0], x[..., 1], x[..., 2]
    skin, hair = np.asarray(w['skin'], float), np.asarray(w['hair'], float)
    front = step(-0.030, -0.060, Y)
    old, s, wide = w['age'], w['smile'], WIDE * w['eye']
    n1, n2, n3 = P.noise(at, 0.030, 221, 3), P.noise(at, 0.0045, 223, 3), P.noise(at, 0.0016, 225, 2)
    c = skin * (1 + 0.05 * n1 + 0.04 * n2)[..., None]
    # Blood under the skin: cheeks, nose, ears. Bone near under it: brow and bridge, a little yellow.
    red = np.clip(0.62 * bump(x, (0.041, -0.078, 0.084), (0.019, 0.05, 0.016)) + 0.42 * bump(x, (0, -0.114, 0.083), (0.016, 0.018, 0.012)) + 0.45 * step(0.070, 0.080, X), 0, 1)
    c = lerp(c, c * (1.06, 0.80, 0.76), (red * (0.75 + 0.30 * n1))[..., None])
    c = lerp(c, c * (1.04, 1.04, 0.98), bump(x, (0, -0.09, 0.165), (0.05, 0.05, 0.022))[..., None] * 0.6)
    # The lids are thinner. Under the eyes only the old are darker: rings there make anybody look ill.
    c = lerp(c, c * (0.88, 0.78, 0.78), np.clip(bump(x, (0.030, -0.085, 0.1085), (0.016, 0.05, 0.0050)) * (0.10 + 0.45 * old) + bump(x, (0.031, -0.085, 0.1272), (0.019, 0.05, 0.0042)) * 0.50, 0, 1)[..., None])
    rough = 0.62 + 0.03 * n2 - 0.05 * bump(x, (0, -0.1, 0.10), (0.02, 0.05, 0.05)) + 0.05 * step(0.08, 0.03, Z)
    high = 0.00006 * n3 + 0.00006 * n2
    if w['freckles']:
        q = P.noise(at, 0.0021, 227, 1) + 0.35 * n1
        spots = step(0.62, 0.95, q) * np.clip(bump(x, (0.030, -0.085, 0.092), (0.024, 0.05, 0.016)) + 0.9 * bump(x, (0, -0.10, 0.095), (0.016, 0.04, 0.018)) + 0.25 * bump(x, (0, -0.09, 0.160), (0.05, 0.05, 0.02)), 0, 1)
        c = lerp(c, c * (0.74, 0.54, 0.42), (spots * w['freckles'] * 0.75)[..., None])
    # Lines, from laughing more than from care: beside the eyes, a few on the forehead.
    if w['age']:
        k = np.maximum(old - 0.2, 0.0) * 1.25
        wave = Z - 0.0030 * np.cos(X * 48) + 0.0012 * n1
        for z in (0.1625, 0.1715, 0.1805):
            high = high - 0.00034 * k * np.exp(-((wave - z) / 0.0013) ** 2) * step(0.048, 0.026, X) * front
        for q in (-0.42, -0.05, 0.36):
            ray = Z - EYE[2] - 0.001 - (X - 0.050) * q
            high = high - 0.00042 * k * np.exp(-(ray / 0.0009) ** 2) * step(0.0490, 0.0520, X) * step(0.0640, 0.0570, X) * front
        q = np.hypot((X - EYE[0]) / 1.5, Z - EYE[2] - 0.002)
        high = high - 0.00030 * k * np.exp(-((q - 0.0112) / 0.0011) ** 2) * step(EYE[2] - 0.004, EYE[2] - 0.009, Z) * front
    # Lips: the bow above, a fuller one below, both run out in the corner.
    ex, ez = 0.0262 + 0.0020 * s, 0.0518 + 0.0064 * s
    u = np.clip(X / ex, 0, 1)
    line = 0.0519 + (ez - 0.0519) * u ** 2.1 + 0.0004 * np.exp(-(X / 0.004) ** 2)
    edge = line + (0.0066 * w['lips'] ** 0.6 - 0.0010 * np.exp(-(X / 0.0032) ** 2) + 0.0006 * np.exp(-((X - 0.0065) / 0.004) ** 2)) * (1 - u ** 2.2)
    down = line - 0.0088 * w['lips'] ** 0.6 * (1 - u ** 2.0)
    lip = step(edge + 0.0008, edge - 0.0008, Z) * step(down - 0.0012, down + 0.0012, Z) * step(ex + 0.0004, ex - 0.0020, X) * step(-0.074, -0.079, Y)
    tone = lerp(skin * (0.92, 0.66, 0.63), skin * (0.92, 0.50, 0.48), w['soft'])
    c = lerp(c, tone * (1 + 0.08 * n2)[..., None], lip[..., None] * 0.78)
    rough = lerp(rough, 0.48, lip)
    high = high - lip * 0.00012 * np.abs(np.sin(at[..., 0] * 1900 + 2 * n2))
    c = lerp(c, skin * (0.26, 0.13, 0.12), (np.exp(-((Z - line) / 0.0008) ** 2) * step(ex + 0.0012, ex - 0.0030, X) * step(-0.074, -0.079, Y) * 0.80)[..., None])
    c = c * (1 - 0.70 * bump(x, (0.0066 * w['broad'], -0.105, 0.0732), (0.0034, 0.0065, 0.0024)))[..., None]
    # What grows on chin and cheeks: a shadow of it, or a short beard of hairs that lie downwards.
    if w['stubble'] or w['short']:
        top = 0.0665 + 0.80 * np.maximum(0, X - 0.034) - 0.0060 * np.exp(-((X - 0.038) / 0.011) ** 2)
        mouth = step(down + 0.0002, down + 0.0016, Z) * step(edge - 0.0002, edge - 0.0014, Z) * step(ex + 0.0002, ex - 0.0016, X)
        area = step(top + 0.0050, top - 0.0060, Z + 0.0030 * n2) * step(-0.024, -0.002, Z) * step(0.012, -0.014, Y) * (1 - mouth)
        area = area * np.clip(1 - bump(x, (0, -0.10, 0.0835), (0.021, 0.03, 0.0110)) * 1.6, 0, 1) * (1 - 0.45 * bump(x, (0, -0.095, 0.0400), (0.0100, 0.03, 0.0035)))
        strands = P.noise(np.stack([at[..., 0], at[..., 1], at[..., 2] * 0.24], -1), 0.0011, 231, 2)
        c = lerp(c, lerp(c * 0.82, hair, 0.30), (area * w['stubble'] * 0.60)[..., None])
        thick = np.clip(area * area * w['short'] * (0.92 + 0.30 * strands), 0, 1)
        c = lerp(c, hair * (1.00 + 0.38 * strands + 0.20 * n2)[..., None], thick[..., None] * 0.90)
        rough = lerp(rough, 0.66, np.clip(thick + 0.4 * area * w['stubble'], 0, 1))
        high = high + thick * (0.00100 + 0.00022 * strands)
    # An old cut through brow and cheek.
    cut = 0.0
    if w['scar']:
        q = at[..., 0] + 0.036 + 0.22 * (Z - 0.12) + 0.0008 * n1
        cut = np.exp(-(q / 0.0010) ** 2) * step(0.088, 0.094, Z) * step(0.154, 0.149, Z) * front * (1 - step(EYE[2] - 0.0045, EYE[2] - 0.003, Z) * step(EYE[2] + 0.0075, EYE[2] + 0.006, Z)) * w['scar']
        c = lerp(c, skin * (1.12, 0.92, 0.90), cut[..., None] * 0.7)
        high = high - 0.00035 * cut
    # Brows: thin where they begin, highest two thirds out, hairs that lie outwards. They hang over nobody's eyes.
    v = np.clip((X - 0.0105) / 0.045, 0, 1)
    mid = 0.1392 + w['up'] + (0.0042 + 0.0026 * w['arch']) * np.sin(PI * np.clip(v, 0, 1) ** 1.25 * 0.92) - 0.0016 * v ** 3
    fat = (0.0032 + 0.0011 * w['bushy']) * np.interp(X, [0.0090, 0.0150, 0.0240, 0.0380, 0.0550], [0.45, 0.90, 1.0, 0.78, 0.16])
    hairs = P.noise(np.stack([X * 0.55 + Z * 0.9, Z * 2.6 - X * 0.9, X * 0], -1), 0.0032, 233, 2)
    brow = np.clip(step(1.20, 0.45, np.abs(Z - mid) / fat + 0.40 * hairs) * step(0.0088, 0.0150, X) * step(0.0570, 0.0490, X) * front * (0.58 + 0.24 * w['bushy'] + 0.25 * hairs), 0, 1) * (1 - 0.8 * cut)
    c = lerp(c, np.minimum(hair * 0.8, 0.5 * hair + 0.10) * (1.0 + 0.35 * hairs)[..., None], brow[..., None] * 0.90)
    rough = lerp(rough, 0.70, brow)
    high = high + 0.00040 * brow * (1 + 0.6 * hairs) * w['bushy']
    # The eyes: only what lies between the lids. The lamp is painted into them as well, or they would be dead under every hood.
    up, low = lids(X, w)
    r = np.sqrt(((x - EYE) ** 2).sum(-1))
    white = step(BALL + 0.0007, BALL + 0.0003, r) * step(-0.063, -0.067, Y)
    c = lerp(c, np.array([0.60, 0.555, 0.51]) * (1 - 0.28 * step(0.008, 0.015, np.abs(X - EYE[0])))[..., None] * (1 - 0.42 * step(up - 0.0034, up, Z))[..., None], white[..., None])
    i = np.hypot(X - EYE[0] + 0.0004, Z - EYE[2] - 0.0003)
    a = np.arctan2(Z - EYE[2] - 0.0003, X - EYE[0] + 0.0004)
    big = 0.0068 * w['eye'] ** 0.5
    iris = np.asarray(w['eyes'], float)
    ring = np.clip(i / big, 0, 1)
    shine = 0.80 + 0.50 * P.noise(np.stack([np.cos(a) * 3, np.sin(a) * 3, i * 0], -1), 0.28, 241, 2) + 0.55 * np.exp(-((ring - 0.55) / 0.16) ** 2)
    # Light falls through the eye and lies on the side away from the lamp.
    shine = shine * (1.05 - 0.45 * np.clip((Z - EYE[2]) / big, -1, 1))
    col = iris * shine[..., None] * (1 - 0.70 * step(0.80, 1.0, ring))[..., None]
    col = lerp(col, np.array([0.004, 0.004, 0.005]), step(0.0034, 0.0028, i)[..., None])
    c = lerp(c, col, (white * step(big + 0.0003, big - 0.0004, i))[..., None])
    side = np.where(at[..., 0] > 0, 1.0, -1.0) * (X - EYE[0])
    c = lerp(c, np.array([0.92, 0.90, 0.86]), (white * step(0.00125, 0.00075, np.hypot(side + 0.0021, Z - EYE[2] - 0.0023)))[..., None])
    rough = lerp(rough, 0.12, white)
    # Lashes: a dark line on the edge of the upper lid that runs out a little beyond the corner, hardly anything below.
    near = step(1.14, 0.98, np.abs(X - EYE[0]) / wide) * step(-0.061, -0.066, Y)
    lash = np.exp(-((Z - up - 0.0004) / 0.00095) ** 2) * (0.74 + 0.22 * w['soft']) + np.exp(-((Z - low + 0.0003) / 0.0006) ** 2) * (0.20 + 0.10 * w['soft'])
    c = lerp(c, hair * 0.35 + 0.006, np.clip(lash * near, 0, 1)[..., None])
    return np.clip(c, 0.002, 1), np.clip(rough, 0.10, 0.95), high


def colour_of(who):
    return who if isinstance(who, tuple) else of(who)['hair']


#: What hair lies on: a head without ears.
SCALP = Loft([(-0.03, 0.074, 0.050, 0.094), (0.03, 0.082, 0.060, 0.106), (0.10, 0.088, 0.088, 0.114), (0.16, 0.086, 0.100, 0.112), (0.205, 0.072, 0.086, 0.094), (0.236, 0.042, 0.050, 0.056), (0.249, 0.0005, 0.0005, 0.0005)])


def crop(f, who, low=-0.035, near=0.98, over=0.66, down=0.0):
    """Short hair, combed back. near: how far from the middle it begins beside the eyes, over: at the corner above the forehead. down: how much lower the hairline lies, metres, for whoever has a band over it."""
    look = G.locks(colour_of(who))
    # The hairline: straight over the forehead, a corner at the temple, down in front of the ear and back along the jaw.
    from_ = down / (0.2489 - low)
    line = lambda v: over * step(0.095 + from_, 0.175 + from_, v) + (near - over) * step(0.17 + from_, 0.34 + from_, v) + 0.16 * step(0.34, 0.60, v) + 0.40 * step(0.60, 0.92, v)
    f.add('head', on(SCALP, lambda v: line(v), lambda v: 2 * PI - line(v), 0.2489, low, lambda u, v: 0.002 + 0.0035 * np.sin(2 * PI * u * 15 + 2 * np.sin(v * 5)) * step(0.05, 0.4, v)), lambda d: (look(d), P.torn(d, 0.012, 0.008)), free='LRB', thick=0.004, share=1.3, fine=1.1)
    # Locks along its edge, or it would look cut out of paper.
    for s in (-1, 1):
        G.strands(f, [(s * 0.034, -0.082, 0.223), (s * 0.060, -0.083, 0.198), (s * 0.079, -0.056, 0.160), (s * 0.087, -0.022, 0.105), (s * 0.084, 0.006, 0.040)], 4, look, 0.012, 0.0088, seed=44 + s, up=(0.25, 0.9, 0.3), long=(0.70, 1.0), small=0.3, flat=0.45)


def fringe(f, who, much=5, low=0.150):
    """Hair that shows under the edge of a hood or a hat: thin locks that lie across the forehead and down the temples, not points that hang into the face."""
    look = G.locks(colour_of(who))
    for s, a in ((-1, 3), (1, 7)):
        G.strands(f, [(s * 0.004, -0.050, 0.240), (s * 0.026, -0.090, 0.217), (s * 0.052, -0.092, 0.190), (s * 0.072, -0.072, 0.160), (s * 0.080, -0.052, low - 0.020)], much + 2, look, 0.017, 0.0092, seed=a + 30, up=(0.45, 0.35, 0.8), long=(0.80, 1.0), small=0.3, flat=0.5)


def tresses(f, who, low=-0.070, much=4):
    """Long hair that comes out on both sides of the face and lies on the chest."""
    look = G.locks(colour_of(who))
    for s in (-1, 1):
        G.strands(f, [(s * 0.071, -0.062, 0.150), (s * 0.077, -0.078, 0.095), (s * 0.075, -0.100, 0.030), (s * 0.068, -0.124, -0.025), (s * 0.062, -0.140, low)], much, look, 0.013, 0.0098, seed=15 + s, up=(0.8, 0.6, 0), long=(0.80, 1.0), small=0.3, flat=0.8)


def beard(f, colour):
    """What hangs from the chin of an old man. Light gets through it, or it would be black under a white one."""
    look = G.locks(colour)

    def dress(d):
        if hasattr(d, 'open'):
            d.open = 0.62 + 0.38 * d.open
        look(d)
    G.strands(f, [(0, -0.076, 0.036), (0, -0.116, 0.008), (0, -0.170, -0.050), (0, -0.192, -0.140), (0, -0.182, -0.235)], 9, dress, 0.036, 0.0155, seed=4, spread=0.35, long=(0.72, 1.0), small=0.3)


def face(f, who='warrior', skin=None, share=2.4, fine=1.6):
    """Puts a head on somebody. skin: another colour of it (gear is painted once and takes the colour of whoever wears it)."""
    w = of(who)
    if skin is not None:
        w = {**w, 'skin': skin}

    def dress(d):
        # Under a hood or a brim a face would be black: skin lets light through and gives it on.
        if hasattr(d, 'open'):
            d.open = 0.48 + 0.52 * d.open
        c, rough, high = paint(d.at, w)
        d.lay('flesh', colour=c, rough=rough)
        d.h += high.astype(np.float32)
    f.add('head', head(w), dress, closed=True, share=share, fine=fine, name='face')
