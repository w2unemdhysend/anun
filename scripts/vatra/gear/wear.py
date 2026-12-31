"""What can be worn besides one's own: a function for every look in LOOKS (src/games/vatra/equipment/types.ts), and what is seen under it.

All of it fits all eight heroes: they have the same bones, and what they keep on (sleeves, trousers) lies closer to them than anything here.
How far out things lie, so that nothing cuts through anything: sleeves and trousers up to 0.021, coats and breastplates 0.022 to 0.034,
belts 0.036 to 0.056, what lies on the shoulders 0.036 to 0.060, cloaks beyond that.
Signs are invented: drops, waves, flames, seeds.
"""
import sys
import pathlib

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
import armoury as A  # noqa: E402
import bodies as H  # noqa: E402
import garb as G  # noqa: E402
import heads  # noqa: E402
import plates as P  # noqa: E402
from armoury import CHEST, FORE, HIPS, SHIN, THIGH, UPPER, chain, hide, plate, wool  # noqa: E402
from plates import PI, Loft, at, curve, lerp, on, placed, ribbon, soft, spun, step, swept, unit  # noqa: E402
from piece import Piece, cracks  # noqa: E402

#: Cloth is painted pale: whoever wears it brings the colour (art/gearMeshes.ts).
PALE = (0.250, 0.240, 0.225)
TAN, DARK = (0.066, 0.034, 0.019), (0.030, 0.019, 0.013)
STEEL = dict(tone=0.30, polish=0.62, rust=0.22)

veins = lambda **k: (lambda d: cracks(d, **k))
IRON = veins()
SMALL = veins(size=0.05, wide=0.0016, whole=0.45)


def EMBROIDERED(d):
    """In cloth an ember smoulders along the torn hem, and in a few threads above it."""
    f = getattr(d, 'frayed', None)
    cracks(d, 0.12, 0.0020, 0.66, deep=0.0001)
    if f is not None:
        d.ember = np.maximum(d.ember, np.clip(f, 0, 1) * step(-0.25, 0.35, P.noise(d.at, 0.05, 8)) * 0.9).astype(np.float32)


def sign(d, x, y, r, stuff='gold', high=0.0016):
    """A drop with a flame in it: the sign of nobody. x, y in metres from its middle, y upwards."""
    q = np.hypot(x, y + 0.18 * r)
    drop = np.maximum(q - 0.62 * r, np.where(y > -0.18 * r, np.abs(x) - 0.62 * r * np.clip(1 - (y + 0.18 * r) / (1.18 * r), 0, 1) ** 0.9, -9))
    ring = step(0.10 * r, 0.05 * r, np.abs(drop + 0.06 * r))
    wave = 0.10 * r * np.sin(y / r * 5.0)
    core = step(0.05 * r, 0.0, np.abs(x - wave) - 0.17 * r * np.clip(0.62 - y / r, 0, 1) * step(-0.62 * r, -0.40 * r, y)) * step(0.52 * r, 0.42 * r, y) * step(-0.56 * r, -0.50 * r, y)
    # Seven short rays around it, and three seeds below.
    a, far = np.arctan2(x, y + 0.18 * r), np.hypot(x, y + 0.18 * r)
    rays = step(0.045 * r, 0.02 * r, np.abs(np.mod(a / (2 * PI) * 9 + 0.5, 1) - 0.5) * 2 * PI / 9 * far) * step(0.74 * r, 0.77 * r, far) * step(0.98 * r, 0.94 * r, far) * (y < 0.42 * r)
    seeds = np.max([step(0.07 * r, 0.045 * r, np.hypot(x - i * 0.17 * r, y + 1.22 * r - abs(i) * 0.05 * r)) for i in (-1, 0, 1)], 0)
    k = np.clip(ring + core + rays + seeds, 0, 1)
    d.h += k * high
    d.lay(stuff, k)
    return k


def socket(f, joint, m, r=0.016, mirror=None, **kw):
    """A round setting with a dark stone in it. This is where an ember sits."""
    f.stones += [(j, m if j == joint else at(0, 0, 0) @ np.diag([-1, 1, 1, 1]) @ m, r) for j in dict.fromkeys((joint, mirror or joint))]
    old = f.kind
    f.kind = 'plain'
    f.add(joint, placed(P.turned([(r * 0.92, r * 0.30), (r * 1.10, r * 0.34), (r * 1.34, r * 0.10), (r * 1.40, -r * 0.30)]), m), lambda d: (d.lay('gold', tone=0.95), P.flutes(d, d.u, 1 / 18, 0.0009)), closed=True, mirror=mirror, fine=0.8, crack=None, small=True, **kw)

    def stone(d):
        d.lay('gem', colour=(0.030, 0.026, 0.034))
        d.h += np.abs(np.mod(d.u * 6, 1) - 0.5) * r * 0.10 * step(0.98, 0.7, d.v)
    f.add(joint, placed(P.dome((r, r, r * 0.62), (0, PI / 2)), m), stone, closed=True, mirror=mirror, fine=0.8, share=1.4, crack=lambda d: setattr(d, 'ember', (0.55 + 0.45 * step(-0.3, 0.5, P.noise(d.at, 0.012, 4))).astype(np.float32)), **kw)
    f.kind = old


def cape(f, k, dress, z0=0.36, low=0.2, off=0.03, **kw):
    A.mantle(f, dress, z0=z0, off=off, low=low if callable(low) else (lambda th: low), **kw)


# ---------------------------------------------------------------- under everything

def somebody(who):
    """The face a class has under its own hat, for when it wears something else. It keeps its own colours."""
    return lambda f: heads.face(f, who, share=1.5)


def hair(f):
    """Short, combed back, with a few locks that will not stay."""
    f.kind = 'hair'
    look = G.locks((0.150, 0.140, 0.130))
    line = lambda v: 0.92 * step(0.16, 0.62, v) + 0.34 * step(0.62, 0.95, v)
    # A band lies on the forehead, so the hair begins under it.
    heads.crop(f, (0.150, 0.140, 0.130), over=0.02, down=0.024)
    G.strands(f, [(0, -0.055, 0.236), (0, -0.090, 0.222), (0, -0.106, 0.192), (0, -0.108, 0.164)], 5, look, 0.048, 0.0125, seed=8, long=(0.55, 0.95), small=0.3, flat=0.5)
    G.strands(f, [(0, 0.098, 0.12), (0, 0.112, 0.05), (0, 0.106, -0.02), (0, 0.098, -0.075)], 7, look, 0.062, 0.0165, seed=21, small=0.3)


def long_hair(f):
    """Parted in the middle, over the shoulders in front and down the back."""
    f.kind = 'hair'
    look = G.locks((0.150, 0.140, 0.130))
    line = lambda v: 0.72 * step(0.21, 0.46, v) + 0.30 * step(0.50, 0.95, v)
    f.add('head', on(heads.SCALP, lambda v: line(v), lambda v: 2 * PI - line(v), 0.2489, -0.030, lambda u, v: 0.0035 + 0.0032 * np.sin(2 * PI * u * 19 + 2 * np.sin(v * 5)) * step(0.05, 0.4, v)), lambda d: (look(d), P.torn(d, 0.012, 0.014, sides='B')), free='LRB', thick=0.004, share=1.2, fine=1.1)
    for s in (-1, 1):
        G.strands(f, [(s * 0.006, -0.046, 0.246), (s * 0.040, -0.082, 0.216), (s * 0.068, -0.074, 0.170), (s * 0.084, -0.052, 0.110)], 3, look, 0.018, 0.0120, seed=31 + s, up=(0, 1, 0), long=(0.85, 1.0), small=0.2, flat=0.5)
    heads.tresses(f, (0.150, 0.140, 0.130), low=-0.090, much=5)
    G.strands(f, [(0, 0.094, 0.14), (0, 0.116, 0.05), (0, 0.120, -0.05), (0, 0.112, -0.16)], 9, look, 0.080, 0.0175, seed=22, small=0.3)


def beard(f):
    f.kind = 'hair'
    heads.beard(f, (0.150, 0.140, 0.130))


# ---------------------------------------------------------------- heads

def head_hood(f):
    f.kind, f.crack = 'cloth', EMBROIDERED
    G.hood(f, wool(PALE, fade=0.7, dirty=0.3, low=0.0, creases=1.5, more=lambda d: (P.border(d, 0.013, 0.0013, 'LR', 'gold', 'waves'), P.stitches(d, 0.018, 0.008, 'LR'))), 1.04, 0.020, 0.84, seed=2)
    # Wound around the neck under it.
    f.kind = 'second'
    G.scarf(f, wool(PALE, fade=0.6, creases=1.6), z=0.336, r=0.004, fat=0.024, turns=2, seed=5)
    f.kind = 'leather'
    q = [(-0.066, -0.108, -0.028), (-0.030, -0.132, -0.040), (0.030, -0.132, -0.040), (0.066, -0.108, -0.028)]
    A.strap(f, 'head', q, 0.016, lambda p, t: unit(np.stack([p[..., 0] * 5, p[..., 0] * 0 - 1, p[..., 0] * 0], -1)), DARK, holes=False)
    socket(f, 'head', at(0, -0.141, -0.040, spun(90, 0, 0)), 0.012)
    f.kind = 'hair'
    heads.fringe(f, dict(hair=(0.150, 0.140, 0.130)))


def head_bonemask(f):
    """A face cut out of old bone, tied over a cap of leather. Two short horns, one of them broken."""
    f.kind, f.crack = 'leather', veins(size=0.07, whole=0.62)
    cap = Loft([(-0.045, 0.082, 0.060, 0.104), (0.03, 0.090, 0.070, 0.112), (0.10, 0.095, 0.098, 0.118), (0.16, 0.094, 0.108, 0.118), (0.21, 0.079, 0.092, 0.100), (0.245, 0.046, 0.054, 0.060), (0.259, 0.0005, 0.0005, 0.0005)])
    seam = lambda d: (P.ridge(d, np.abs(d.u - 0.5) * d.wide, 0.004, 0.0018), P.stitches(d, 0.008, 0.008, 'LRB'), [P.groove(d, np.abs(d.u - q) * d.wide, 0.0022, 0.0012) for q in (0.24, 0.76)])
    side = lambda v: 1.16 * step(0.25, 0.62, v)
    f.add('head', on(cap, lambda v: side(v), lambda v: 2 * PI - side(v), 0.2589, -0.045, 0.003), hide(TAN, more=seam), free='LRB', thick=0.005, share=1.15, fine=1.2)
    f.kind = 'second'
    neck = Loft([(-0.13, 0.082, 0.076, 0.082), (-0.07, 0.074, 0.070, 0.076), (-0.02, 0.072, 0.066, 0.086), (0.05, 0.078, 0.072, 0.098), (0.12, 0.080, 0.080, 0.102), (0.20, 0.060, 0.066, 0.080)])
    f.add('head', on(neck, 0, 2 * PI, 0.17, -0.125, lambda u, v: 0.002 + 0.0035 * np.sin(v * 40 + 2 * np.sin(2 * PI * u))), wool(np.array(PALE) * 0.5, fade=0.4, creases=2), closed=True, share=0.6, second=('neck', lambda p: 0.5 * step(-0.02, -0.10, p[..., 2])))
    f.kind, f.crack = 'plain', veins(size=0.045, wide=0.0016, whole=0.52)
    base = P.cast(lambda p: P.join(G.skull_field(p), P.box(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1), (0, -0.070, 0.036), (0.036, 0.018, 0.032), None, 0.02), 0.02), (0, 0.004, 0.115), far=0.22, fine=(260, 220))
    front = lambda u, v: base(np.mod(lerp(-0.275, 0.275, u), 1.0), lerp(0.16, 0.86, v)) * (1.09, 1.07, 1.0) + np.array([0, -0.015, 0.002])

    def bone(d):
        G.bony((0.43, 0.355, 0.245), 0.65)(d)
        x, z = np.abs(d.at[..., 0]), d.at[..., 2]
        eye = np.sqrt(((x - 0.033) / 0.0215) ** 2 + ((z - 0.123 - 0.26 * (x - 0.033)) / 0.0125) ** 2)
        d.lay('void', step(1.12, 0.86, eye))
        d.h += np.exp(-((eye - 1.35) / 0.16) ** 2) * 0.0014
        # Three cuts under each eye, and long teeth.
        for q in (0.022, 0.034, 0.046):
            P.groove(d, np.maximum(np.abs(x - q - 0.05 * (0.10 - z)) - 0.0002, np.abs(z - 0.088 + 0.3 * (q - 0.022)) - 0.014), 0.0016, 0.0016)
        t = np.abs(np.mod(x / 0.0112, 1) - 0.5) * 2
        row = step(0.045, 0.042, x)
        d.h += row * step(0.027, 0.024, np.abs(z - 0.038)) * (0.0022 * (1 - t ** 4) - 0.0008)
        d.lay('void', row * step(0.028, 0.026, np.abs(z - 0.038)) * step(0.80, 0.97, t) * 0.9)
        P.groove(d, np.where(x < 0.046, z - 0.040 + 0.0024 * np.cos(x / 0.0112 * 2 * PI), 1), 0.0016, 0.0016)
        P.rivets(d, 0.008, 0.05, 0.0034, 'LR', 'gold')
    f.add('head', front, bone, free='LRTB', thick=0.005, share=1.55, fine=1.5, face=(0, -1, 0))
    # Sparks far inside: only with an ember.
    for s in (-1, 1):
        f.add('head', placed(P.dome((0.010, 0.006, 0.0065), (0, PI)), at(s * 0.034, -0.091, 0.1235)), lambda d: d.lay('void'), closed=True, fine=0.5, share=0.6, small=True, crack=lambda d: setattr(d, 'ember', np.ones(d.u.shape, np.float32)))
    f.crack = None
    for s, l in ((-1, 1.0), (1, 0.55)):
        o = np.array([s * 0.062, -0.050, 0.196])
        f.add('head', swept([o, o + (s * 0.030 * l, -0.004, 0.040 * l), o + (s * 0.040 * l, 0.018, 0.082 * l), o + (s * 0.026 * l, 0.050, 0.118 * l)], lambda t, l=l: 0.0165 * (1 - (t if l > 0.9 else t * 0.55)) ** 0.75 + 0.0005), A.horn((0.18, 0.14, 0.09), (0.38, 0.31, 0.20)), closed=True, share=1.0)
    f.kind = 'leather'
    for z, a in ((0.165, 0.92), (0.055, 1.02)):
        p, n = A.around(cap, z, 0.008, a, 2 * PI - a, 15)
        nk = curve(n)
        A.strap(f, 'head', p, 0.018, lambda q, t, nk=nk: nk(t), DARK, buckle_at=0.5, size=0.8, holes=False)


def head_circlet(f):
    """A band of metal around the brow, with a point over it and small blades at the temples."""
    f.kind, f.crack = 'plain', SMALL
    band = Loft([(0.12, 0.094, 0.110, 0.120), (0.16, 0.094, 0.109, 0.120), (0.20, 0.088, 0.100, 0.110), (0.23, 0.074, 0.086, 0.094)])
    peak = lambda u: 0.020 * np.exp(-((u - 0.5) / 0.040) ** 2) + 0.007 * np.exp(-((np.abs(u - 0.5) - 0.17) / 0.03) ** 2)
    f.add('head', on(band, PI, 3 * PI, lambda u: 0.174 + peak(u), lambda u: 0.150 - 0.55 * peak(u), 0.004), lambda d: (d.lay('gold', tone=0.95), P.border(d, 0.0042, 0.0012, 'TB', 'gold'), setattr(d, 'h', d.h + P.PATTERNS['leaves'](d.s, d.t - d.long / 2, 0.018) * 0.0013)), closed=True, free='TB', thick=0.004, share=1.7, fine=1.5)
    for k, a in enumerate((0.30, 0.62, 0.95, -0.30, -0.62, -0.95)):
        w = np.array([np.sin(a), -np.cos(a), 0])
        b = band(np.array([a]), np.array([0.172]), 0.003)[0]
        l = (0.058, 0.044, 0.034)[k % 3]
        f.add('head', swept([b, b + w * 0.006 + (0, 0, l * 0.5), b + w * 0.003 + (0, 0, l)], lambda t: 0.0072 * (1 - t) ** 0.8 + 0.0004, flat=0.45, up=np.cross(w, (0, 0, 1))), lambda d: d.lay('gold', tone=1.0), closed=True, fine=0.7, share=1.2, small=k % 3 == 2)
    socket(f, 'head', at(*(band(np.array([0.0]), np.array([0.176]), 0.007)[0]), spun(84, 0, 0)), 0.0125)
    f.crack = None
    # A drop of metal on a short chain at each temple.
    for s in (-1, 1):
        x, y, z = band(np.array([s * 1.35]), np.array([0.150]), 0.006)[0]
        f.add('head', swept([(x, y, z), (x * 1.01, y, z - 0.020), (x * 1.01, y, z - 0.040)], 0.0016), lambda d: d.lay('gold', tone=0.9), closed=True, fine=0.4, small=True)
        f.add('head', placed(P.dome((0.0052, 0.0052, 0.013), (0, PI)), at(x * 1.01, y, z - 0.050)), lambda d: d.lay('gold'), closed=True, fine=0.6, small=True)


def head_sallet(f):
    """A steel hat with a long tail over the nape, a visor with one slit, and a chin plate that stands on the chest."""
    f.kind, f.crack = 'steel', IRON
    bowl = Loft([(-0.02, 0.104, 0.120, 0.150), (0.04, 0.108, 0.126, 0.138), (0.10, 0.110, 0.130, 0.132), (0.16, 0.107, 0.127, 0.128), (0.21, 0.095, 0.112, 0.114), (0.25, 0.073, 0.084, 0.088), (0.28, 0.042, 0.048, 0.052), (0.296, 0.0005, 0.0005, 0.0005)], more=lambda th, z: 0.010 * np.exp(-(np.abs(np.sin(th)) / 0.09) ** 2) * step(0.295, 0.26, z))

    def low(u):
        a = np.abs(2 * u - 1)
        return lerp(0.005, 0.150, step(0.42, 0.72, a))

    def shell(u, v):
        th = lerp(PI, 3 * PI, u) - PI
        v = np.broadcast_to(v, np.broadcast(u, v).shape)
        z = lerp(0.2958, low(u), v ** 1.0)
        p = bowl(th, z, 0.004)
        # The tail sweeps out behind.
        back = np.exp(-((th - PI) / 0.85) ** 2) * step(0.62, 1.0, v)
        p[..., 1] = p[..., 1] + 0.070 * back ** 1.3
        p[..., 2] = p[..., 2] - 0.022 * back
        return p
    # th runs from the front round the back to the front again, so u = 0.5 is the nape.
    f.add('head', shell, plate(**STEEL, trim='gold', wide=0.011, sides='B', pattern='beads', rivet=(0.019, 0.045, 0.0032, 'gold'), more=lambda d: [P.groove(d, (np.abs(np.mod(d.u + 0.5, 1) - 0.5) - q) * d.wide, 0.0022, 0.0013) for q in (0.10, 0.18)]), closed=True, free='B', thick=0.004, share=1.35, fine=1.3)

    def visor(u, v):
        a = lerp(-1.42, 1.42, u)
        z = lerp(0.176 - 0.012 * np.abs(2 * u - 1) ** 2, 0.066 + 0.030 * np.abs(2 * u - 1) ** 2, v)
        out = np.interp(v, [0, 0.35, 0.6, 1], [0.137, 0.150, 0.150, 0.138]) - 0.004 * np.abs(2 * u - 1)
        return np.stack([np.sin(a) * (0.119 + 0.003 * np.sin(PI * v)), -out * np.cos(a) ** 0.9 * (np.cos(a) > 0) - 0.002, z], -1)

    def slit(d):
        x, z = np.abs(d.at[..., 0]), d.at[..., 2]
        e = np.maximum(np.abs(z - 0.130 + 0.10 * x) - 0.0062, x - 0.086)
        d.h += np.exp(-(np.clip(e, 0, 1) / 0.0042) ** 2) * 0.0030
        k = step(0.0007, -0.0007, e)
        d.h -= k * 0.004
        d.lay('void', k)
        P.ridge(d, d.at[..., 0], 0.004, 0.0030)
        for q in (0.35, 0.65, 0.95):
            P.groove(d, np.where(z < 0.112, (np.arctan2(x, 0.12) - q) * 0.13, 1), 0.0020, 0.0012)
    f.add('head', visor, plate(**STEEL, trim='gold', wide=0.008, sides='TB', rivet=(0.014, 0.05, 0.0028, 'gold'), more=slit), free='LRTB', thick=0.004, face=(0, -1, 0), share=1.5, fine=1.3)
    for s in (-1, 1):
        f.add('head', placed(P.dome((0.017, 0.017, 0.009), (0, PI / 2)), at(s * 0.117, -0.012, 0.140, spun(0, 90 * s, 0))), lambda d: (d.lay('gold'), P.groove(d, d.long - d.t - 0.007, 0.0016, 0.0013)), closed=True, small=True, crack=None)
    # The chin plate, in two hoops.
    jaw = Loft([(-0.09, 0.106, 0.120, 0.090), (-0.05, 0.100, 0.122, 0.088), (0.0, 0.101, 0.132, 0.088), (0.05, 0.104, 0.140, 0.088), (0.085, 0.107, 0.141, 0.088)])
    f.add('head', on(jaw, -1.62, 1.62, lambda u: 0.082 - 0.016 * np.abs(2 * u - 1) ** 2, -0.030, lambda u, v: 0.0 + 0.006 * np.exp(-((2 * u - 1) / 0.09) ** 2)), plate(**STEEL, trim='gold', wide=0.007, sides='T'), free='LRTB', thick=0.004, share=1.2, fine=1.1)
    f.add('head', on(jaw, -1.70, 1.70, -0.022, lambda u: -0.085 - 0.020 * np.cos((2 * u - 1) * PI / 2), lambda u, v: 0.005 + 0.012 * v + 0.006 * np.exp(-((2 * u - 1) / 0.09) ** 2)), plate(**STEEL, trim='gold', wide=0.007, sides='B', rivet=(0.014, 0.05, 0.003, 'gold')), free='LRTB', thick=0.004, share=1.1)
    f.crack = None
    f.kind = 'leather'
    f.add('head', placed(P.dome((0.100, 0.112, 0.145), (0, PI)), at(0, 0.002, 0.120)), lambda d: d.lay('void'), closed=True, share=0.12)


def head_greathelm(f):
    """Straight walls and a flat top. A slit, a band over the brow, and air through holes in the shape of a flame."""
    f.kind, f.crack = 'steel', IRON
    wall = Loft([(-0.075, 0.108, 0.136, 0.116, 2.3), (-0.03, 0.112, 0.146, 0.122, 2.35), (0.05, 0.114, 0.150, 0.128, 2.35), (0.13, 0.115, 0.146, 0.132, 2.3), (0.20, 0.110, 0.132, 0.126, 2.2), (0.235, 0.100, 0.116, 0.114, 2.15)], more=lambda th, z: 0.012 * np.exp(-(np.abs(np.sin(th / 2)) / 0.075) ** 2))
    low = lambda u: -0.052 - 0.030 * np.exp(-((u - 0.5) / 0.13) ** 2)

    def front(d):
        x, z, y = np.abs(d.at[..., 0]), d.at[..., 2], d.at[..., 1]
        e = np.maximum(np.abs(z - 0.127 - 0.06 * x) - 0.0066, np.abs(x - 0.049) - 0.041) + (y > 0) * 1.0
        d.h += np.exp(-(np.clip(e, 0, 1) / 0.005) ** 2) * 0.0034
        k = step(0.0007, -0.0007, e)
        hole = k * 1.0
        for i in range(4):
            for j in range(5 - i):
                hole = np.maximum(hole, step(0.0048, 0.0036, np.hypot(x - 0.024 - 0.013 * j - 0.004 * i, z - 0.070 + 0.0165 * i)) * (y < 0))
        d.h -= hole * 0.004
        d.lay('void', hole)
        P.ridge(d, np.where(y < 0, d.at[..., 0], 1), 0.004, 0.0030)
        # Where two sheets of steel lie over each other.
        P.groove(d, np.where(y < 0, 1, np.abs(d.at[..., 0]) - 0.0), 0.0026, 0.0018)
    f.add('head', on(wall, PI, 3 * PI, 0.200, low, 0.003), plate(**STEEL, trim='gold', wide=0.012, sides='B', pattern='waves', more=front, rivet=(0.021, 0.04, 0.0036, 'gold')), closed=True, free='B', thick=0.0045, share=1.5, fine=1.4)

    def top(u, v):
        r = np.interp(v, [0, 0.62, 0.80, 0.92, 1.0], [0.001, 0.66, 0.90, 1.0, 1.02])
        z = np.interp(v, [0, 0.62, 0.80, 0.92, 1.0], [0.262, 0.256, 0.244, 0.222, 0.190])
        p = wall(lerp(PI, 3 * PI, u), np.minimum(np.broadcast_to(z, np.broadcast(u, v).shape), 0.232), 0.007)
        p = p * np.stack([r * np.ones_like(u), r * np.ones_like(u), 0 * p[..., 2]], -1)
        p[..., 2] = z
        return p
    f.add('head', top, plate(**STEEL, trim='gold', wide=0.010, sides='B', more=lambda d: [P.rivets(d, 0.019, 0.032, 0.0038, 'B', 'gold')]), closed=True, free='B', thick=0.004, share=1.15, fine=1.3, face=(0, 0, 1))
    # A band over the brow that runs down beside the slit in two points.
    fall = lambda u: 0.030 * np.exp(-((np.abs(u - 0.5) - 0.17) / 0.030) ** 2)
    f.add('head', on(wall, PI, 3 * PI, 0.166, lambda u: 0.144 - fall(u), 0.0075), lambda d: (d.lay('gold', tone=0.95), P.border(d, 0.004, 0.0012, 'TB', 'gold'), setattr(d, 'h', d.h + P.PATTERNS['teeth'](d.s, d.t - 0.011, 0.013) * 0.0012 * step(0.020, 0.018, d.t))), closed=True, free='TB', thick=0.003, share=1.4, fine=1.5)
    socket(f, 'head', at(0, float(wall(np.array([0.0]), np.array([0.182]), 0.010)[0][1]), 0.182, spun(86, 0, 0)), 0.0135)
    f.crack = None
    f.add('head', P.dome((0.098, 0.112, 0.125), (0, PI)), lambda d: d.lay('void'), closed=True, share=0.12)


# ---------------------------------------------------------------- chests

def over_sleeve(f, dress, cuff, off=0.0255, end=-0.425, wide=0.020, folds=0.0045):
    """Over the sleeve everybody has: its folds run as those under it do, so they never cross."""
    A.sleeve(f, dress, loft=None, off=off, folds=folds, end=end + 0.03, top=-0.035, share=0.8)
    A.pad(f, dress, top=0.078, end=-0.060, off=lambda v: off + 0.0015 + 0.005 * (1 - v), free='', share=0.8, fine=1.5)
    f.add('fore_r', on(FORE, PI, 3 * PI, end + 0.29 + 0.052, end + 0.29 - 0.020, lambda u, v: off + 0.008 + wide * v ** 1.4 + 0.003 * np.sin(2 * PI * u * 5) * v), cuff, closed=True, free='TB', thick=0.005, mirror='fore_l', share=1.0, into=0.03)


def collar(f, dress, z0=0.318, z1=0.412, r=0.086, flare=0.020, half=2.5, dip=0.030, **kw):
    """A collar that stands, open in front."""
    def g(u, v):
        a = lerp(PI - half, PI + half, u)
        k = 1 - v
        q = r + flare * k ** 1.5 + 0.030 * step(0.55, 1.0, v)
        return np.stack([q * 1.06 * np.sin(a), 0.010 - q * 1.10 * np.cos(a), lerp(z1 - dip * np.abs(2 * u - 1) ** 3, z0, v)], -1)
    f.add('chest', g, dress, free='LRT', thick=0.006, second=('neck', lambda p: 0.45 * step(z0 + 0.02, z1, p[..., 2])), face=(0, 1, 0.2) if half < 1.2 else None, **kw)


def chest_robe(f):
    """Three layers: a long one, a longer one under it, a short coat laid over itself."""
    hem = lambda w=0.020, pat='waves': (lambda d: (P.border(d, w, 0.0012, 'L', 'gold', pat), d.lay('gold', step(0.0045, 0.0035, np.abs(d.b - 0.105))), d.lay('gold', step(0.0022, 0.0015, np.abs(d.b - 0.120)))))
    f.kind, f.crack = 'second', EMBROIDERED
    A.skirt(f, wool(PALE, rag=0.055, dirty=0.8, low=0.32, fade=0.6), long=0.95, off=0.006, folds=0.018, waves=8, seed=61, spread=0.058, share=0.62)
    f.kind = 'cloth'
    A.skirt(f, wool(PALE, rag=0.050, dirty=0.9, low=0.36, fade=0.7, more=hem()), long=0.90, off=0.022, folds=0.030, waves=8, seed=61, spread=0.088, open_=0.32, share=0.80)
    A.skirt(f, wool(PALE, rag=0.018, dirty=0.4, low=0.10, fade=0.6, more=lambda d: (P.border(d, 0.016, 0.0012, 'L', 'gold', 'waves'), d.lay('gold', step(0.0055, 0.0045, np.abs(d.b - 0.030))))), long=0.36, off=0.034, folds=0.014, waves=8, seed=61, spread=0.050, open_=0.50, share=0.85)
    # The coat: left over right.
    lap = lambda s: on(CHEST, s * -0.40, s * 1.85, lambda u: lerp(0.200, 0.352, step(0.0, 0.46, u)), -0.200, lambda u, v: 0.0235 + (0.007 if s > 0 else 0.0) + 0.003 * v)
    edge = lambda side: wool(PALE, fade=0.6, more=lambda d: (P.border(d, 0.022, 0.0014, side, 'gold', 'leaves'), P.stitches(d, 0.027, 0.009, side)))
    f.add('chest', lambda u, v: lap(-1)(1 - u, v), edge('RT'), free='RTB', thick=0.005, share=0.95)
    f.add('chest', lap(1), edge('LT'), free='LTB', thick=0.005, share=0.95)
    f.add('chest', on(CHEST, PI - 1.42, PI + 1.42, 0.356, -0.200, lambda u, v: 0.022 + 0.003 * v), wool(PALE, fade=0.6, more=lambda d: (P.groove(d, d.s - d.wide / 2, 0.0022, 0.0014), P.stitches(d, 0.006, 0.009, '')) and None), share=0.75, crack=EMBROIDERED)
    f.add('hips', on(HIPS, PI, 3 * PI, 0.215, 0.02, 0.023), wool(PALE, fade=0.6), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.6)
    over_sleeve(f, wool(PALE, fade=0.6), wool(PALE, fade=0.4, more=lambda d: P.border(d, 0.012, 0.0013, 'TB', 'gold', 'braid')))
    f.kind = 'second'
    collar(f, wool(PALE, fade=0.5, more=lambda d: P.border(d, 0.010, 0.0013, 'LRT', 'gold', None)), share=1.1)
    for s in (-1, 1):
        G.strip(f, wool(PALE, rag=0.020, fade=0.5, more=lambda d: (P.border(d, 0.006, 0.0012, 'LR', 'gold'), d.lay('gold', step(0.45, 0.60, P.PATTERNS['leaves'](d.t, d.s - d.wide / 2, 0.036)) * step(0.008, 0.011, d.edge('LR'))), setattr(d, 'h', d.h + P.PATTERNS['leaves'](d.t, d.s - d.wide / 2, 0.036) * 0.0010))), x=s * 0.060, wide=0.056, long=0.66, out=0.192, z=0.03, seed=2 + s, lean=s * 0.030, share=0.95)
    socket(f, 'chest', at(-0.040, float(CHEST(np.array([-0.26]), np.array([0.235]), 0.036)[0][1]), 0.235, spun(72, 0, -14)), 0.016)


def chest_vestment(f):
    """Wide shoulders of stiff cloth, a long panel in front and one behind, pleats under them."""
    f.kind, f.crack = 'cloth', EMBROIDERED
    pleat = lambda d: P.flutes(d, d.s, 0.030, 0.0034, step(0.0, 0.05, d.o))
    A.skirt(f, wool(PALE, rag=0.028, dirty=0.9, low=0.34, fade=0.6, more=lambda d: (pleat(d), d.lay('gold', step(0.0075, 0.0065, np.abs(d.b - 0.075))))), long=0.90, off=0.014, folds=0.020, waves=8, seed=71, spread=0.100, share=0.80)
    f.kind = 'second'
    # The panel behind goes with the skirt.
    A.skirt(f, wool(PALE, rag=0.0, dirty=0.8, low=0.30, fade=0.5, more=lambda d: (P.border(d, 0.018, 0.0014, 'LB', 'gold', 'leaves'), sign(d, d.wide - d.s - 0.0, d.b - 0.20, 0.075))), long=0.80, off=0.030, folds=0.020, waves=8, seed=71, spread=0.100, open_=2.30, share=0.85)
    f.kind = 'cloth'
    f.add('chest', on(CHEST, PI, 3 * PI, 0.350, -0.205, lambda u, v: 0.022 + 0.002 * v), wool(PALE, fade=0.6, more=lambda d: P.flutes(d, d.s, 0.040, 0.0026, step(0.20, 0.30, d.t))), closed=True, share=0.75)
    f.add('hips', on(HIPS, PI, 3 * PI, 0.215, 0.02, 0.022), wool(PALE, fade=0.6), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.6)
    f.kind = 'second'

    def panel(d):
        wool(PALE, dirty=0.8, low=0.20, fade=0.5)(d)
        P.border(d, 0.016, 0.0014, 'LRB', 'gold', 'leaves')
        for q, r in ((0.17, 0.060), (0.36, 0.048), (0.53, 0.036)):
            sign(d, d.s - d.wide / 2, q - d.t, r)
    G.strip(f, panel, wide=0.215, long=0.72, out=0.214, z=0.02, seed=3, folds=0.007, end=lambda x: 0.07 * (1 - np.abs(x)), share=1.0)
    # The breast of the same cloth, down to the belt.
    f.add('chest', on(CHEST, -0.62, 0.62, 0.335, -0.195, lambda u, v: 0.030 + 0.002 * v), wool(PALE, fade=0.5, more=lambda d: (P.border(d, 0.014, 0.0014, 'LR', 'gold', 'leaves'), P.stitches(d, 0.019, 0.008, 'LR'))), free='LRB', thick=0.005, share=0.95)
    over_sleeve(f, wool(PALE, fade=0.6), wool(PALE, fade=0.5, more=lambda d: P.border(d, 0.016, 0.0013, 'B', 'gold', 'leaves')), wide=0.034)
    # The yoke, wide and stiff.
    f.kind = 'cloth'
    A.mantle(f, wool(PALE, fade=0.6, dirty=0.3, low=0.0, creases=0.7, more=lambda d: (P.border(d, 0.020, 0.0016, 'B', 'gold', 'leaves'), d.lay('gold', step(0.0025, 0.0017, np.abs(d.b - 0.030))), P.flutes(d, d.s, d.wide / 28, 0.0020, step(0.028, 0.040, d.b)))), z0=0.372, off=0.033, folds=0.003, seed=17, low=lambda th: 0.225 - 0.045 * np.cos(th) ** 6, spread=0.020, waves=12, thick=0.007)
    f.kind = 'second'
    collar(f, wool(PALE, fade=0.4, more=lambda d: (P.border(d, 0.012, 0.0014, 'LRT', 'gold', 'braid'))), z1=0.432, flare=0.030, half=2.35, share=1.1)
    socket(f, 'chest', at(0, float(CHEST(np.array([0.0]), np.array([0.205]), 0.040)[0][1]), 0.205, spun(80, 0, 0)), 0.020)


def chest_brigandine(f):
    """Small plates between two layers of cloth: from outside one sees only the heads of their rivets."""
    def studded(more=None, row=0.050):
        def dress(d):
            wool(PALE, fade=0.6, dirty=0.5, low=0.0, creases=0.5)(d)
            i = np.floor(d.t / row)
            q = d.t / row - i
            # The edge of each row of plates shows through.
            d.h += (0.0016 * q ** 2 - 0.0007) + 0.0010 * np.exp(-((q - 0.03) / 0.05) ** 2)
            P.groove(d, (np.mod(d.s / 0.062 + 0.5 * np.mod(i, 2), 1) - 0.5) * 0.062, 0.0030, 0.0007)
            s = (np.mod(d.s / 0.062 + 0.5 * np.mod(i, 2), 1) - 0.5) * 0.062
            for x, y in ((0, 0.40), (-0.0145, 0.40), (0.0145, 0.40)):
                r = np.hypot(s - x, (q - y) * row)
                k = np.clip(1 - (r / 0.0042) ** 2, 0, 1)
                d.h += np.sqrt(k) * 0.0028 - np.exp(-((r - 0.0052) / 0.0011) ** 2) * 0.0005
                d.lay('gold', step(0.0, 0.12, k))
            if more:
                more(d)
        return dress
    seam = lambda d: (d.lay('leather', step(0.010, 0.009, d.edge()), colour=(0.16, 0.13, 0.11)), P.stitches(d, 0.0055, 0.007))
    f.kind, f.crack = 'second', EMBROIDERED
    A.skirt(f, wool(PALE, rag=0.012, dirty=0.7, low=0.20, fade=0.5, more=lambda d: P.flutes(d, d.s, 0.034, 0.0050, 1.0)), long=0.47, off=0.010, folds=0.008, waves=8, seed=81, spread=0.050, share=0.75)
    f.kind = 'steel'
    f.crack = None
    A.skirt(f, chain(0.0105, 0.27, 0.30, dags=0.030), long=0.34, off=0.020, folds=0.006, waves=8, seed=81, spread=0.030, share=0.85, top=-0.02)
    f.add('hips', on(HIPS, 0, 2 * PI, 0.20, 0.05, 0.016), chain(0.0105, 0.27, 0.30), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.6)
    f.kind, f.crack = 'cloth', IRON
    rim = lambda u: lerp(0.330, 0.158, step(0.62, 1.0, np.abs(2 * u - 1)))
    for s in (-1, 1):
        f.add('chest', on(CHEST, s * (-0.03 if s > 0 else 1.56), s * (1.56 if s > 0 else -0.03), lambda u, s=s: lerp(0.330, 0.158, step(0.45, 1.0, u if s > 0 else 1 - u)), -0.190, lambda u, v, s=s: 0.0245 + (0.004 if s > 0 else 0) + 0.004 * v), studded(seam), free='LRTB', thick=0.006, share=1.0)
    f.add('chest', on(CHEST, PI - 1.56, PI + 1.56, rim, -0.190, lambda u, v: 0.0245 + 0.004 * v), studded(seam), free='LRTB', thick=0.006, share=0.9)
    for k in range(3):
        top = 0.100 - 0.050 * k
        f.add('hips', on(HIPS, 0, 2 * PI, top, top - 0.064, lambda u, v, k=k: 0.0245 + 0.004 * k + 0.007 * v), studded(lambda d: (d.lay('leather', step(0.007, 0.006, d.b), colour=(0.16, 0.13, 0.11)), P.stitches(d, 0.004, 0.007, 'B')), 0.058), closed=True, free='B', thick=0.005, share=0.85)
    f.kind, f.crack = 'leather', None
    for z in (0.150, 0.050, -0.050):
        th = np.linspace(-0.30, 0.34, 7)
        q, r = CHEST(th, th * 0 + z, 0.0385), CHEST(th, th * 0 + z, 0.08)
        A.strap(f, 'chest', q, 0.026, (lambda k: (lambda p, t: k(t)))(curve(unit(r - q))), TAN, buckle_at=0.62, size=0.95, holes=False)
    for s in (-1, 1):
        th = np.array([s * 0.62, s * 0.80, s * 1.10, s * 2.0, s * 2.40])
        z = np.array([0.290, 0.335, 0.356, 0.345, 0.270])
        p, q = CHEST(th, z, 0.036), CHEST(th, z, 0.08)
        q[1:4, 2] += 0.05
        nk = curve(unit(q - p))
        A.strap(f, 'chest', p, 0.036, lambda a, t, nk=nk: nk(t), TAN, buckle_at=0.16, size=0.9)
    # A collar of mail.
    f.kind = 'steel'
    A.mantle(f, chain(0.0105, 0.27, 0.30, dags=0.022), z0=0.388, off=0.020, folds=0.003, seed=6, low=lambda th: 0.300 - 0.014 * np.cos(2 * th), spread=0.018, waves=8, free='', thick=0.0)
    f.add('chest', on(UPPER, 0, 2 * PI, 0, 0.02, 0), lambda d: None, closed=True, share=0.1) if False else None
    socket(f, 'chest', at(-0.105, float(CHEST(np.array([-0.62]), np.array([0.205]), 0.034)[0][1]), 0.205, spun(78, 0, -34)), 0.015)


def chest_plate(f):
    """A full harness: a breastplate in two pieces with folds that open like a shell, hoops, plates over the thighs, cups at the elbows."""
    def rays(d):
        a = np.arctan2(d.s - d.wide / 2, d.long * 1.02 - d.t)
        P.flutes(d, a, 0.125, 0.0030, step(0.03, 0.06, d.edge()) * step(0.10, 0.16, d.long - d.t))
        P.ridge(d, d.s - d.wide / 2, 0.005, 0.0026)
    back = lambda d: (P.ridge(d, d.s - d.wide / 2, 0.004, 0.0020), [P.groove(d, (d.s - d.wide / 2) - k * 2 * d.wide * 0.18 * (1 + (1 - d.v)), 0.0024, 0.0013) for k in (-0.5, -0.25, 0.25, 0.5)])
    trimmed = plate(**STEEL, trim='gold', wide=0.015, pattern='waves', rivet=(0.024, 0.045, 0.0038, 'gold'))
    edge = plate(**STEEL, trim='gold', wide=0.0085, sides='B', rivet=(0.018, 0.05, 0.0034, 'gold'))
    f.kind, f.crack = 'second', EMBROIDERED
    A.skirt(f, wool(PALE, rag=0.030, dirty=0.8, low=0.30, fade=0.5, more=lambda d: P.border(d, 0.012, 0.0012, 'L', 'gold', None)), long=0.62, off=0.006, folds=0.022, waves=7, seed=91, spread=0.052, share=0.70)
    f.kind, f.crack = 'steel', None
    A.skirt(f, chain(0.0105, 0.27, 0.25, dags=0.032), long=0.36, off=0.018, folds=0.009, waves=7, seed=91, spread=0.022, share=0.85, top=-0.02)
    f.add('hips', on(HIPS, 0, 2 * PI, 0.20, 0.05, 0.012), chain(0.0105, 0.27, 0.25), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.6)
    f.crack = IRON
    H.cuirass(f, plate(**STEEL, trim='gold', wide=0.018, sides='LRT', pattern='leaves', rivet=(0.028, 0.05, 0.004, 'gold'), more=lambda d: rays(d) if (d.at[..., 1] < 0).mean() > 0.5 else back(d)), plate(**STEEL, trim='gold', wide=0.012, sides='T', rivet=(0.020, 0.04, 0.0036, 'gold'), more=lambda d: P.flutes(d, np.arctan2(d.s - d.wide / 2, d.long * 1.5 - d.t) * 0.5, 0.085, 0.0026, step(0.02, 0.04, d.edge()))), keel=0.017, off=0.0225)
    H.faulds(f, edge, 4, z=0.118, drop=0.050, off=0.025)
    H.tassets(f, trimmed, 3, z=-0.060, drop=0.092, half=0.95, off=0.033)
    H.gorget(f, plate(**STEEL, trim='gold', wide=0.007, sides='T'), 3)
    f.crack = None
    A.couter(f, trimmed, 1.03)
    # Plates around the upper arm.
    for k in range(2):
        z = -0.120 - 0.052 * k
        f.add('arm_r', on(UPPER, 0, 2 * PI, z, z - 0.064, lambda u, v, k=k: 0.0225 + 0.0015 * k + 0.004 * v), edge, closed=True, free='TB', thick=0.003, mirror='arm_l', share=0.9, small=k > 0)
    socket(f, 'chest', at(0, float(CHEST(np.array([0.0]), np.array([0.190]), 0.045)[0][1]), 0.190, spun(84, 0, 0)), 0.021)


# ---------------------------------------------------------------- shoulders

def shoulders_mantle(f):
    """Two short capes one over the other, a chain across the chest."""
    f.kind, f.crack = 'second', EMBROIDERED
    rag = lambda th: 0.118 - 0.026 * np.cos(th * 4 + 0.6) - 0.014 * np.sin(th * 9)
    A.mantle(f, wool(PALE, rag=0.040, dirty=0.4, fade=0.6), z0=0.388, off=0.040, folds=0.009, seed=3, low=rag, spread=0.030, waves=10)
    f.kind = 'cloth'
    A.mantle(f, wool(PALE, fade=0.6, dirty=0.3, low=0.02, more=lambda d: P.border(d, 0.015, 0.0014, 'B', 'gold', 'waves')), z0=0.402, off=0.050, folds=0.009, seed=3, low=lambda th: 0.215 - 0.030 * np.cos(th) + 0.010 * np.sin(6 * th), spread=0.022, waves=10)
    f.crack = None
    f.kind = 'leather'
    q = []
    for s in (-1, 1):
        a = s * 0.52
        p = CHEST(np.array([a]), np.array([0.275]), 0.072)[0]
        q.append(p)
        f.add('chest', placed(P.dome((0.024, 0.024, 0.011), (0, PI / 2)), at(*p, spun(70, 0, np.degrees(a)))), lambda d: (d.lay('gold'), P.groove(d, d.long - d.t - 0.006, 0.0018, 0.0015), setattr(d, 'h', d.h + np.sin(d.u * 2 * PI * 7) * 0.0015 * step(0.2, 0.5, d.v) * step(0.85, 0.7, d.v))), closed=True, fine=1.1, share=1.2)
    a, b = q
    for drop in (0.030, 0.056):
        line = [a, lerp(a, b, 0.25) + (0, -0.034, -drop * 0.72), lerp(a, b, 0.5) + (0, -0.044, -drop), lerp(a, b, 0.75) + (0, -0.034, -drop * 0.72), b]
        f.add('chest', swept(line, 0.0042, up=(0, 1, 0)), lambda d: (d.lay('gold'), setattr(d, 'h', d.h + np.sin(d.t / 0.0065 * PI) * 0.0018), d.lay('void', step(0.35, 0.0, np.abs(np.mod(d.t / 0.013, 1) - 0.5)) * step(0.10, 0.05, np.abs(np.mod(d.u * 2, 1) - 0.5)) * 0.8)), closed=True, fine=0.7, share=1.0, small=drop < 0.05)
    socket(f, 'chest', at(*(CHEST(np.array([0.0]), np.array([0.262]), 0.088)[0]), spun(66, 0, 0)), 0.015)


def hoops(f, dress, n=3, z0=-0.040, high=0.046, off=0.026, half=2.35, lean=0.0, joint='arm_r', mirror='arm_l', loft=None):
    """Plates down the upper arm, each under the one above it."""
    for k in range(n):
        z = z0 - k * high * 0.74
        f.add(joint, on(loft or UPPER, -PI / 2 - half, -PI / 2 + half, z, z - high, lambda u, v, k=k: off - 0.002 * k + 0.006 * v), dress, free='LRB', thick=0.0032, mirror=mirror, small=k == 1, share=0.95)


def shoulders_spaulders(f):
    """Close to the arm: a cap, three hoops under it, a round plate before the armpit."""
    f.kind, f.crack = 'steel', IRON
    edge = plate(**STEEL, trim='gold', wide=0.007, sides='B', rivet=(0.014, 0.04, 0.0030, 'gold'))
    A.pad(f, plate(**STEEL, trim='gold', wide=0.010, sides='B', pattern='beads', rivet=(0.018, 0.045, 0.0034, 'gold'), more=lambda d: [P.flutes(d, d.u, 1 / 16, 0.0022, step(0.18, 0.34, d.v) * step(0.80, 0.66, d.v))]), top=0.094, end=-0.050, off=lambda v: 0.030 + 0.008 * v, share=1.1)
    hoops(f, edge, 3)
    f.crack = None
    f.kind = 'plain'
    f.add('chest', placed(P.turned([(0.0005, 0.011), (0.012, 0.010), (0.016, 0.004), (0.030, 0.003), (0.036, 0.005), (0.040, 0.0), (0.040, -0.006)]), at(-0.165, -0.115, 0.215, spun(76, 0, -32))), lambda d: (d.lay('steel', **STEEL), P.pitted(d), d.lay('gold', step(0.0065, 0.0055, d.long - d.t)), P.flutes(d, d.u, 1 / 12, 0.0016, step(0.40, 0.5, d.v) * step(0.80, 0.7, d.v))), closed=True, mirror='chest', fine=1.0, share=1.2)
    f.kind = 'leather'
    p, n = A.around(UPPER, -0.120, 0.024, 0, 2 * PI, 15)
    nk = curve(n)
    A.strap(f, 'arm_r', p, 0.020, lambda q, t: nk(t), DARK, buckle_at=0.75, size=0.7, mirror='arm_l', holes=False)
    socket(f, 'pad_r', at(-0.075, 0.0, 0.066, spun(0, -48, 0)), 0.014, mirror='pad_l')


def shoulders_pauldrons(f):
    """Wide and heavy, with a wall against blows at the neck and three thorns of steel."""
    f.kind, f.crack = 'steel', IRON
    trimmed = plate(**STEEL, trim='gold', wide=0.018, pattern='waves', rivet=(0.028, 0.045, 0.0042, 'gold'), more=lambda d: P.flutes(d, d.u, 1 / 9, 0.0036, step(0.06, 0.16, d.v) * step(0.030, 0.045, d.edge())))
    edge = plate(**STEEL, trim='gold', wide=0.009, sides='B', rivet=(0.018, 0.045, 0.0036, 'gold'))
    A.pauldron(f, trimmed, 4, 1.22, lame=edge, tall=0.062)
    f.crack = None
    f.kind = 'leather'
    A.pad(f, hide(DARK, sew=False), top=0.092, end=-0.090, off=lambda v: 0.036 + 0.004 * v, free='', share=0.6, small=True)
    f.kind = 'plain'
    for k, (y, l) in enumerate(((0.0, 0.085), (-0.062, 0.060), (0.062, 0.060))):
        o = np.array([-0.118, y + 0.004, 0.072 - 0.012 * (k > 0)])
        w = unit(np.array([-0.80, y * 3.0, 0.62]))
        f.add('pad_r', swept([o - w * 0.012, o + w * l * 0.5, o + w * l + (0.004, 0, 0.010)], lambda t: 0.0135 * (1 - t) ** 0.85 + 0.0005), lambda d: (d.lay('steel', tone=0.34, polish=0.7, rust=0.1), P.pitted(d), d.lay('gold', step(0.16, 0.14, d.v)), P.groove(d, (d.v - 0.15) * d.long, 0.0014, 0.0012)), closed=True, mirror='pad_l', fine=0.8, share=0.9, small=k == 2)
    socket(f, 'pad_r', at(-0.060, -0.096, 0.062, spun(48, 0, -20)), 0.016, mirror='pad_l')


# ---------------------------------------------------------------- cloaks

def neck_roll(f, dress, r=0.020, low=0.0):
    k = curve([(-0.150, -0.075, 0.262), (-0.165, 0.010, 0.318), (-0.120, 0.095, 0.335), (0.0, 0.140, 0.325), (0.120, 0.095, 0.335), (0.165, 0.010, 0.318), (0.150, -0.075, 0.262)])
    f.add('chest', swept(k, lambda t: r + 0.012 * np.sin(np.clip(t, 0, 1) * PI) + 0.003 * np.sin(t * 40), flat=0.8, up=(0, 0, 1), twist=lambda t: 9 * t, tips=(0.04, 0.04)), dress, closed=True, share=0.8)


def cloak_torn(f):
    f.kind, f.crack = 'cloth', EMBROIDERED
    A.cloak(f, wool(PALE, rag=0.150, dirty=1.0, low=0.70, fade=0.8), half=1.30, long=1.20, waves=8, seed=105, folds=0.044, spread=0.090, top=0.004, share=0.78)
    f.kind = 'second'
    A.cloak(f, wool(PALE, rag=0.120, dirty=0.7, low=0.30, fade=0.7), half=1.12, long=0.52, waves=8, seed=105, folds=0.030, spread=0.090, top=0.010, share=0.75, r=0.2)
    f.sheets[-1].f = (lambda g: (lambda u, v: g(u, v) * (1.05, 1.0, 1.0) + np.array([0, 0.016, 0])))(f.sheets[-1].f)
    neck_roll(f, wool(PALE, fade=0.6, low=0, creases=2.2))
    # Held by a rope with a knot.
    f.kind, f.crack = 'leather', None
    q = [(-0.140, -0.100, 0.262), (-0.080, -0.165, 0.232), (0.0, -0.186, 0.212), (0.080, -0.165, 0.232), (0.140, -0.100, 0.262)]
    rope = lambda d: (d.lay('cloth', colour=(0.16, 0.115, 0.065)), setattr(d, 'h', d.h + np.sin((d.u * 2 + d.t / 0.016) * 2 * PI) * 0.0016))
    f.add('chest', swept(q, 0.0072, up=(0, 1, 0)), rope, closed=True, fine=0.8)
    f.add('chest', placed(P.dome((0.017, 0.013, 0.015), (0, PI)), at(0.0, -0.192, 0.210)), rope, closed=True, fine=0.7)
    for s, l in ((-1, 0.090), (1, 0.065)):
        f.add('chest', swept([(s * 0.006, -0.196, 0.202), (s * 0.018, -0.200, 0.202 - l * 0.5), (s * 0.014, -0.198, 0.202 - l)], lambda t: 0.0062 + 0.003 * step(0.8, 1.0, t)), rope, closed=True, fine=0.6, small=True)


def fur(colour=(0.060, 0.050, 0.042), tip=(0.26, 0.225, 0.185), deep=0.040):
    def dress(d):
        d.lay('hair', colour=colour)
        n = P.noise(np.stack([d.s * 16, d.t * 1.2, d.s * 0], -1), 0.05, 121 + d.seed, 3)
        m = P.noise(np.stack([d.s * 3.5, d.t * 1.4, d.s * 0], -1), 0.05, 151 + d.seed, 3)
        d.h += n * 0.0034 + m * 0.0050
        d.lay('hair', np.clip(step(0.55, 0.98, d.v + 0.14 * n), 0, 1) * 0.9, colour=tip)
        d.lay('hair', np.clip(0.5 * n + 0.2, 0, 0.6), colour=np.asarray(tip) * 0.55)
        P.torn(d, deep, 0.012, sides='B', sharp=1.3)
    return dress


def cloak_fur(f):
    """Cloth with the coat of some beast over the shoulders."""
    f.kind, f.crack = 'cloth', EMBROIDERED
    A.cloak(f, wool(PALE, rag=0.060, dirty=1.0, low=0.60, fade=0.7, more=lambda d: P.border(d, 0.016, 0.0014, 'LR', 'gold', 'braid')), half=1.40, long=1.20, waves=8, seed=115, folds=0.046, spread=0.105, top=0.004, share=0.78)
    f.kind, f.crack = 'leather', None
    # Five rows of tufts, each over the one below it.
    for k in range(5):
        top = 0.255 + 0.032 * k
        f.add('chest', lambda u, v, k=k, top=top: CHEST(lerp(PI - 2.62 + 0.05 * k, PI + 2.62 - 0.05 * k, u), np.minimum(lerp(top + 0.050, top - 0.052, v), 0.415), 0.058 + 0.010 * np.sin(PI * np.clip(v * 1.1, 0, 1)) + 0.020 * v - 0.004 * k + 0.006 * np.sin(lerp(0, 60, u) + 2 * k) * v), fur(), free='', share=0.85, fine=0.9, small=k in (1, 3))
    A.strap(f, 'chest', [(-0.150, -0.130, 0.235), (-0.070, -0.198, 0.205), (0.070, -0.198, 0.205), (0.150, -0.130, 0.235)], 0.028, lambda p, t: unit(np.stack([p[..., 0] * 3.5, p[..., 0] * 0 - 1, p[..., 0] * 0 + 0.25], -1)), TAN, holes=False)
    f.kind = 'plain'
    for s in (-1, 1):
        f.add('chest', swept([(s * 0.058, -0.205, 0.222), (s * 0.050, -0.222, 0.196), (s * 0.034, -0.224, 0.168)], lambda t: 0.0095 * (1 - t) ** 0.7 + 0.0006), A.horn((0.42, 0.34, 0.23), (0.50, 0.42, 0.30)), closed=True, fine=0.7)
    socket(f, 'chest', at(0, -0.214, 0.206, spun(80, 0, 0)), 0.017)


def cloak_war(f):
    """Straight and heavy, with a border and a sign, on two plates at the shoulders."""
    f.kind, f.crack = 'cloth', EMBROIDERED

    def banner(d):
        wool(PALE, dirty=0.9, low=0.45, fade=0.6)(d)
        P.border(d, 0.030, 0.0016, 'LRB', 'gold', 'leaves')
        d.lay('gold', step(0.0032, 0.0024, np.abs(d.edge('LRB') - 0.041)))
        sign(d, (d.u - 0.5) * d.wide, 0.52 - d.t, 0.165, high=0.0020)
        P.torn(d, 0.010, 0.05)
    A.cloak(f, banner, half=1.34, long=1.14, waves=7, seed=125, folds=0.036, spread=0.085, top=0.004, share=0.95)
    f.kind = 'second'
    neck_roll(f, wool(PALE, fade=0.5, low=0, creases=2.2), 0.022)
    f.kind, f.crack = 'plain', None
    for s in (-1, 1):
        m = at(s * 0.142, -0.108, 0.262, spun(74, 0, s * 28))
        f.add('chest', placed(P.turned([(0.0005, 0.014), (0.014, 0.012), (0.018, 0.005), (0.030, 0.006), (0.036, 0.0), (0.036, -0.008)]), m), lambda d: (d.lay('gold'), P.flutes(d, d.u, 1 / 14, 0.0016, step(0.35, 0.45, d.v) * step(0.85, 0.75, d.v))), closed=True, fine=1.1, share=1.1)
    q = [(-0.140, -0.128, 0.255), (-0.070, -0.190, 0.222), (0.0, -0.206, 0.206), (0.070, -0.190, 0.222), (0.140, -0.128, 0.255)]
    f.add('chest', swept(q, 0.0060, up=(0, 1, 0)), lambda d: (d.lay('gold'), setattr(d, 'h', d.h + np.abs(np.sin(d.t / 0.011 * PI)) * 0.0022)), closed=True, fine=0.8)
    socket(f, 'chest', at(-0.142, -0.121, 0.266, spun(74, 0, -28)), 0.0125)


# ---------------------------------------------------------------- hands

PALM = Loft([(0.045, 0.031, 0.025, 0.023, 2.3), (-0.005, 0.033, 0.023, 0.019, 2.5), (-0.04, 0.043, 0.023, 0.017, 2.8), (-0.066, 0.043, 0.017, 0.015, 2.8)])


def hands_wraps(f):
    f.kind, f.crack = 'skin', None
    A.hand(f, lambda d: (d.lay('skin', colour=(0.30, 0.165, 0.110)), setattr(d, 'h', d.h + P.noise(d.p, 0.008, 5, 2) * 0.0003)), big=0.96)
    f.kind, f.crack = 'second', EMBROIDERED
    cloth = wool(PALE, dirty=0.7, low=0.0, fade=0.6)
    G.wraps(f, 'fore_r', FORE, -0.060, -0.285, cloth, 0.0175, 10, 'fore_l', share=0.95)
    G.wraps(f, 'hand_r', PALM, 0.036, -0.052, cloth, 0.0030, 5, 'hand_l', share=0.95)
    f.kind, f.crack = 'leather', None
    for z in (-0.110, -0.245):
        p, n = A.around(FORE, z, 0.026, 0, 2 * PI, 13)
        nk = curve(n)
        A.strap(f, 'fore_r', p, 0.013, lambda q, t, nk=nk: nk(t), DARK, buckle_at=0.72, size=0.6, mirror='fore_l', holes=False)
    # A few beads of bone.
    f.kind = 'plain'
    for k in range(3):
        f.add('fore_r', placed(P.dome((0.0065, 0.0065, 0.0085), (0, PI)), at(-0.058 + 0.003 * k, 0.012 - 0.016 * k, -0.168 - 0.003 * k)), G.bony(), closed=True, mirror='fore_l', fine=0.5, small=True)


def hands_gloves(f):
    f.kind, f.crack = 'leather', veins(size=0.06, whole=0.62)
    A.hand(f, hide(TAN, sew=False), big=1.03)
    cuff = hide(TAN, more=lambda d: (P.border(d, 0.009, 0.0014, 'TB', 'leather', 'waves', colour=(0.034, 0.019, 0.012)), P.rivets(d, 0.016, 0.034, 0.0032, 'TB', 'gold')))
    f.add('fore_r', on(FORE, PI, 3 * PI, -0.105, -0.292, lambda u, v: 0.0185 + 0.022 * (1 - v) ** 2.2 + 0.0025 * np.sin(v * 22 + 1.5 * np.sin(2 * PI * u)) * step(0.35, 0.7, v)), cuff, closed=True, free='TB', thick=0.005, mirror='fore_l', share=1.0)
    f.add('hand_r', on(PALM, PI, 3 * PI, 0.044, -0.004, 0.0055), hide(DARK, sew=False), closed=True, free='TB', thick=0.003, mirror='hand_l', small=True, share=0.8)
    # Pads over the knuckles.
    f.add('hand_r', lambda u, v: np.stack([(u - 0.5) * 0.090, 0.0200 + 0.007 * np.cos((u - 0.5) * PI * 0.86) + 0.0045 * np.abs(np.sin(u * 4 * PI)) ** 0.8 * np.sin(v * PI) - 0.015 * v * v, lerp(-0.026, -0.074, v)], -1), hide(DARK, more=lambda d: P.rivets(d, 0.006, 0.020, 0.0026, 'T', 'gold')), free='LRTB', thick=0.003, face=(0, 1, -0.4), mirror='hand_l', share=1.1, into=0.005, fine=1.2)
    f.crack = None
    for z in (-0.175, -0.250):
        p, n = A.around(FORE, z, 0.0265, 0, 2 * PI, 13)
        nk = curve(n)
        A.strap(f, 'fore_r', p, 0.016, lambda q, t, nk=nk: nk(t), DARK, buckle_at=0.74, size=0.7, mirror='fore_l', holes=False)


def hands_gauntlets(f):
    f.kind, f.crack = 'steel', IRON
    flute = lambda d: P.flutes(d, d.u, 1 / 14, 0.0024, step(0.016, 0.028, d.edge()))
    A.vambrace(f, plate(**STEEL, trim='gold', wide=0.009, pattern=None, rivet=(0.017, 0.03, 0.003, 'gold'), more=flute), 0.0185, -0.048, -0.220)
    f.crack = SMALL
    A.gauntlet(f, plate(**STEEL, trim='gold', wide=0.012, sides='T', pattern='beads', rivet=(0.020, 0.03, 0.003, 'gold'), more=lambda d: P.flutes(d, d.u, 1 / 14, 0.0026, step(0.020, 0.034, d.o))), plate(**STEEL, roll=0.0016, dent=0.4), cuff=0.112, flare=0.036)
    f.kind = 'plain'
    socket(f, 'hand_r', at(0, 0.0310, -0.018, spun(-88, 0, 0)), 0.0115, mirror='hand_l')


# ---------------------------------------------------------------- feet

def feet_soft(f):
    f.kind, f.crack = 'leather', veins(size=0.08, whole=0.66)
    A.boot(f, hide((0.075, 0.041, 0.024), sew=False), shaft=hide((0.075, 0.041, 0.024)), high=-0.215, wide=0.006, cuff=hide((0.050, 0.028, 0.018)))
    f.kind, f.crack = 'second', EMBROIDERED
    G.wraps(f, 'shin_r', SHIN, -0.050, -0.330, wool(PALE, dirty=0.9, low=0.2), 0.0115, 9, 'shin_l', share=0.9)
    f.kind, f.crack = 'leather', None
    # A thong that crosses itself up the shin.
    for s in (-1, 1):
        z = np.linspace(-0.360, -0.060, 25)
        th = s * (z + 0.36) * 21 + PI / 2 * s
        f.add('shin_r', swept(SHIN(th, z, 0.0185), 0.0034, flat=1.6, up=(0, 0, 1)), hide(DARK, sew=False), closed=True, mirror='shin_l', fine=0.6, share=0.8, small=s > 0)


def feet_tall(f):
    f.kind, f.crack = 'leather', veins(size=0.08, whole=0.60)
    dark = (0.046, 0.026, 0.016)
    A.boot(f, hide(dark, sew=False), shaft=hide(dark), high=-0.030, wide=0.010)
    # The top is turned down.
    f.add('shin_r', on(SHIN, PI, 3 * PI, -0.018, lambda u: -0.115 - 0.030 * np.exp(-((np.mod(u, 1) - 0.5) / 0.12) ** 2), lambda u, v: 0.0175 + 0.004 * np.sin(PI * v) + 0.012 * v), hide(TAN, more=lambda d: (P.border(d, 0.010, 0.0014, 'B', 'leather', 'waves', colour=(0.034, 0.019, 0.012)), P.rivets(d, 0.018, 0.034, 0.0032, 'B', 'gold'))), closed=True, free='TB', thick=0.005, mirror='shin_l', share=1.0)
    # A strong toe and a strong heel.
    foot = A._foot(1.0, 0.0065)
    f.add('foot_r', lambda u, v: foot(lerp(-0.118, -0.1800, v), lerp(-1.62, 1.62, u)) + np.array([0, 0, 0.001]), hide(TAN, more=lambda d: P.rivets(d, 0.007, 0.022, 0.0026, 'T', 'gold')), free='LRT', thick=0.003, face=(0, -0.4, 1), mirror='foot_l', share=0.9)
    f.crack = None
    for z in (-0.185, -0.275, -0.365):
        p, n = A.around(SHIN, z, 0.0165, 0, 2 * PI, 15)
        nk = curve(n)
        A.strap(f, 'shin_r', p, 0.021, lambda q, t, nk=nk: nk(t), TAN, buckle_at=0.27, size=0.75, mirror='shin_l', holes=False)
    p = [(-0.050, 0.004, -0.030), (-0.046, -0.050, -0.022), (0.0, -0.074, -0.018), (0.046, -0.050, -0.022), (0.050, 0.004, -0.030)]
    A.strap(f, 'foot_r', p, 0.019, lambda q, t: unit(np.stack([q[..., 0], q[..., 1] * 0.7 + 0.01, q[..., 0] * 0 + 0.03], -1)), TAN, buckle_at=0.2, size=0.7, mirror='foot_l', holes=False)


def feet_sabatons(f):
    f.kind, f.crack = 'steel', IRON
    trimmed = plate(**STEEL, trim='gold', wide=0.013, pattern='waves', rivet=(0.021, 0.04, 0.0034, 'gold'))
    A.cuisse(f, plate(**STEEL, trim='gold', wide=0.009, rivet=(0.017, 0.045, 0.0034, 'gold'), more=lambda d: P.flutes(d, d.u, 1 / 9, 0.0030, step(0.018, 0.034, d.edge()))), 0.0135)
    A.poleyn(f, trimmed, 1.04)
    A.greave(f, plate(**STEEL, trim='gold', wide=0.011, rivet=(0.019, 0.035, 0.0032, 'gold'), more=lambda d: P.flutes(d, d.u, 1 / 12, 0.0022, step(0.020, 0.034, d.edge()) * step(0.10, 0.22, np.abs(d.u - 0.5)))), 0.0105)
    f.crack = None
    A.sabaton(f, plate(**STEEL, roll=0.0018, dent=0.4, trim='gold', wide=0.0045, sides='B'), 1.05)
    f.kind = 'leather'
    A.boot(f, hide((0.030, 0.018, 0.012), sew=False))
    f.kind = 'plain'
    socket(f, 'shin_r', at(0, -0.0945, 0.006, spun(90, 0, 0)), 0.0125, mirror='shin_l')


# ---------------------------------------------------------------- belts

def belt_sash(f):
    f.kind, f.crack = 'second', EMBROIDERED
    red = wool(PALE, fade=0.5)
    G.sash(f, red, 0.050, 0.110, 0.036, knot=(-0.080, -0.208))
    for k, (x, l) in enumerate(((-0.098, 0.44), (-0.064, 0.35))):
        G.strip(f, wool(PALE, rag=0.028, fade=0.5, more=lambda d: d.lay('gold', step(0.0045, 0.0035, np.abs(d.b - 0.060)))), x=x, wide=0.054, long=l, out=0.200 + 0.006 * k, z=0.02, seed=12 + k, lean=-0.012, share=0.9)
    f.kind, f.crack = 'leather', None
    A.belt(f, 'hips', HIPS, 0.050, 0.049, 0.016, colour=DARK, tilt=0.004)
    A.pouch(f, 'hips', at(0.196, 0.035, -0.030, spun(0, 0, 104)), 0.95, TAN)
    f.kind = 'plain'
    for k in range(3):
        a = 0.52 + 0.17 * k
        q = HIPS(np.array([a]), np.array([0.0]), 0.062)[0]
        G.charm(f, 'hips', (q[0], q[1], 0.040), 0.075 + 0.020 * (k % 2), size=(0.0085, 0.0075, 0.022))
    socket(f, 'hips', at(-0.080, -0.234, 0.052, spun(90, 0, -18)), 0.014)


def belt_studded(f):
    f.kind, f.crack = 'leather', veins(size=0.05, wide=0.0016, whole=0.55)
    p, n = A.around(HIPS, 0.046, 0.038, -0.02, 2 * PI - 0.02, 33, 0.008)
    nk = curve(n)

    def studs(d):
        for q in (0.25, 0.5, 0.75):
            s = (np.mod(d.t / 0.024 + (0.5 if q == 0.5 else 0), 1) - 0.5) * 0.024
            k = np.clip(1 - (s * s + (d.s - q * d.wide) ** 2) / 0.0046 ** 2, 0, 1)
            d.h += np.sqrt(k) * 0.0034
            d.lay('gold', step(0, 0.12, k))
    f.add('hips', ribbon(p, 0.066, lambda q, t: nk(t)), hide(TAN, sides='LR', more=studs), free='LR', thick=0.006, into=0.008, share=1.2)
    A.buckle(f, 'hips', at(*HIPS(0.0, 0.046, 0.050)), 1.9)
    f.crack = None
    A.belt(f, 'hips', HIPS, -0.006, 0.047, 0.028, colour=DARK, tilt=0.045, sag=-0.006, buckled=False)
    A.pouch(f, 'hips', at(-0.150, 0.130, -0.052, spun(0, 0, -130)), 1.05, TAN)
    A.pouch(f, 'hips', at(-0.205, 0.020, -0.050, spun(0, 0, -94)), 0.95, TAN)
    H.knife(f, at(-0.190, -0.105, 0.0, spun(-20, 10, -34)), 0.20)
    f.kind = 'plain'
    socket(f, 'hips', at(*HIPS(0.0, 0.046, 0.0545), spun(90, 0, 0)), 0.0135)


def belt_plates(f):
    """Plates on a strap, a boss in front, and a short row of hoops that hangs at each hip."""
    f.kind, f.crack = 'leather', None
    A.belt(f, 'hips', HIPS, 0.045, 0.036, 0.052, colour=DARK, buckled=False)
    f.kind, f.crack = 'plain', SMALL
    cop = []
    n = 13
    for k in range(n):
        th = 0.52 + (2 * PI - 1.04) * k / (n - 1)
        a, b = HIPS(th, 0.045, 0.041), HIPS(th, 0.045, 0.07)
        y = -unit(b - a)
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = np.cross(y, (0, 0, 1)), y, (0, 0, 1), a
        cop.append(m)

    def link(d):
        d.lay('steel', **STEEL)
        P.pitted(d)
        P.border(d, 0.0062, 0.0014, '', 'gold')
        r = np.hypot(d.s - d.wide / 2, d.t - d.long / 2)
        k = np.sqrt(np.clip(1 - (r / 0.0098) ** 2, 0, 1))
        d.h += k * 0.0042
        d.lay('gold', step(0, 0.2, k))
    f.add('hips', lambda u, v: np.stack([(u - 0.5) * 0.061, -0.0060 * (1 - (2 * u - 1) ** 2) - 0.004, (0.5 - v) * 0.062], -1), link, free='LRTB', thick=0.004, face=(0, -1, 0), copies=cop, fine=0.7, into=0.005, share=1.2)
    q = HIPS(0.0, 0.045, 0.046)
    f.add('hips', placed(P.turned([(0.0005, 0.016), (0.022, 0.014), (0.028, 0.007), (0.044, 0.006), (0.050, 0.0), (0.050, -0.012)]), at(*q, spun(90, 0, 0))), lambda d: (d.lay('steel', **STEEL), P.pitted(d), d.lay('gold', step(0.0085, 0.0075, d.long - d.t)), P.flutes(d, d.u, 1 / 16, 0.0020, step(0.42, 0.52, d.v) * step(0.82, 0.74, d.v)), P.rivets(d, 0.004, 0.025, 0.0026, 'B', 'gold')), closed=True, share=1.3, fine=1.1)
    f.kind, f.crack = 'steel', IRON
    for s in (-1, 1):
        for k in range(3):
            top = 0.012 - 0.046 * k
            f.add('hips', on(HIPS, s * 1.35 - 0.36, s * 1.35 + 0.36, top, lambda u, top=top, k=k: top - 0.056 - (0.022 * np.sin(PI * u) if k == 2 else 0), lambda u, v, k=k: 0.052 + 0.004 * k + 0.006 * v), plate(**STEEL, trim='gold', wide=0.008, sides='LRB', rivet=(0.014, 0.04, 0.003, 'gold')), free='LRB', thick=0.0032, share=0.95, small=k == 1, second=('robe_r' if s < 0 else 'robe_l', lambda p: 0.55 * step(0.0, -0.14, p[..., 2])))
    f.kind = 'plain'
    socket(f, 'hips', at(q[0], q[1] - 0.012, q[2], spun(90, 0, 0)), 0.018)


# ---------------------------------------------------------------- what is in the other hand. Made around its grip, blade or bottom along z.

ITEM = 'off'


def two_edged(f, joint, z0, z1, wide, thick, dress, share=1.2, fine=1.2):
    """A straight blade with two edges and a hollow down its middle. wide: half its width along its length, 0 to 1."""
    def g(sign_):
        def h(u, v):
            w, k = wide(np.clip(v, 0, 1)), np.abs(2 * u - 1)
            q = np.interp(k, [0, 0.14, 0.26, 0.40, 0.72, 1.0], [0.62, 0.66, 0.96, 1.0, 0.62, 0.02])
            return np.stack([(2 * u - 1) * w, sign_ * thick * q * np.minimum(1, w / 0.012), lerp(z0, z1, v)], -1)
        return h
    for s in (-1, 1):
        f.add(joint, g(s), dress, face=(0, s, 0), share=share, fine=fine)


def off_dagger(f):
    f.kind, f.crack = 'plain', SMALL
    two_edged(f, ITEM, 0.048, 0.385, lambda t: 0.0225 * np.clip((1 - t) * 3.4, 0.0, 1) ** 0.8 * (1 + 0.10 * np.sin(t * 5)), 0.0062, lambda d: (d.lay('steel', tone=0.40, polish=0.8, rust=0.12), P.pitted(d)))
    f.crack = None
    f.add(ITEM, swept([(-0.058, 0, 0.060), (-0.026, 0, 0.046), (0, 0, 0.044), (0.026, 0, 0.046), (0.058, 0, 0.060)], lambda t: 0.0068 + 0.0046 * np.abs(2 * t - 1) ** 3, flat=1.3, up=(0, 1, 0)), lambda d: (d.lay('gold'), P.groove(d, d.v * d.long - d.long / 2 - 0.018, 0.0016, 0.0013), P.groove(d, d.v * d.long - d.long / 2 + 0.018, 0.0016, 0.0013)), closed=True, fine=0.9, share=1.1)
    f.kind = 'leather'
    f.add(ITEM, swept([(0, 0, 0.042), (0, 0, 0.0), (0, 0, -0.050)], lambda t: 0.0125 + 0.0022 * np.sin(PI * t), flat=0.85), lambda d: (d.lay('leather', colour=DARK), P.grain(d), setattr(d, 'h', d.h + np.sin(np.mod(d.v * 9 + d.u, 1) * PI) ** 0.5 * 0.0018)), closed=True, fine=0.9)
    f.kind = 'plain'
    f.add(ITEM, placed(P.dome((0.0165, 0.0165, 0.0150), (0, PI)), at(0, 0, -0.060)), lambda d: (d.lay('gold'), P.flutes(d, d.u, 1 / 8, 0.0016)), closed=True, fine=0.9)
    socket(f, ITEM, at(0, -0.0080, 0.046, spun(90, 0, 0)), 0.0085)
    # Its sheath stays at the belt.
    f.kind = 'leather'
    m = at(0.200, -0.060, 0.010, spun(-22, -8, 26))
    body = Loft([(-0.335, 0.004, 0.004, 0.004, 2.4), (-0.310, 0.014, 0.0095, 0.0095, 2.6), (-0.02, 0.0275, 0.0135, 0.0135, 2.8), (0.0, 0.0275, 0.0135, 0.0135, 2.8)])
    f.add('hips', placed(on(body, 0, 2 * PI, 0.0, -0.3348), m), lambda d: (hide(TAN)(d), d.lay('gold', step(0.86, 0.87, d.v) + step(0.10, 0.09, d.v)), P.groove(d, d.v * 0.335 - 0.036, 0.002, 0.001)), closed=True, share=0.9)
    grip = at(0, -0.030, -0.048)
    grip[:3, :3] = np.array([[0, 0, 1.0], [0, 1, 0], [-1, 0, 0]])
    f.held, f.tucked = ('hand_l', grip), ('hips', m @ at(0, 0, 0, spun(0, 180, 0)) @ at(0, 0, -0.040))


def off_grimoire(f):
    """A thick book with corners of metal, straps, and something that looks out of its cover."""
    import arms
    f.kind, f.crack = 'leather', IRON
    a, b, c = 0.082, 0.024, 0.112
    J = ITEM

    def cover(d):
        hide((0.080, 0.026, 0.022))(d)
        P.groove(d, d.edge('LRTB') - 0.012, 0.002, 0.0012)
        d.lay('gold', step(0.044, 0.042, d.edge('LR') + d.edge('TB')))
        d.h += step(0.044, 0.042, d.edge('LR') + d.edge('TB')) * 0.0014
        r = np.hypot(d.s - d.wide / 2, d.t - d.long / 2)
        for q in (0.040, 0.048):
            k = step(0.0022, 0.0014, np.abs(r - q))
            d.h += k * 0.0010
            d.lay('gold', k)
        t = np.arctan2(d.s - d.wide / 2, d.t - d.long / 2)
        k = step(0.35, 0.6, np.sin(t * 9)) * step(0.0035, 0.0025, np.abs(r - 0.044))
        d.lay('gold', k)
    for s in (-1, 1):
        arms.slab(f, (a, 0.0045, c), at(0, s * b, 0), cover, 0.0035, J, share=1.15)
    # Pages, a little shorter than the cover.
    f.kind, f.crack = 'plain', None
    page = lambda d: (d.lay('cloth', colour=(0.36, 0.29, 0.18), fade=0.3), setattr(d, 'h', d.h + np.sin(d.at[..., 1] * 2400) * 0.0005), d.lay('cloth', step(-0.2, 0.5, P.noise(d.at, 0.02, 9)) * 0.5, colour=(0.20, 0.14, 0.08)))
    arms.slab(f, (a * 0.93, b - 0.003, c * 0.94), at(0.003, 0, 0), page, 0.002, J, share=0.7)
    f.kind, f.crack = 'leather', None
    f.add(J, lambda u, v: np.stack([-a - 0.010 * np.sin(PI * u), (u - 0.5) * 2 * (b + 0.0045), (0.5 - v) * 2 * c], -1), lambda d: (hide((0.080, 0.026, 0.022))(d), [setattr(d, 'h', d.h + np.exp(-((d.v - q) * d.long / 0.006) ** 2) * 0.0034) for q in (0.14, 0.38, 0.62, 0.86)], P.border(d, 0.012, 0.001, 'TB', 'gold')), free='TB', thick=0.004, face=(-1, 0, 0), share=1.0)
    for z in (-0.055, 0.055):
        A.strap(f, J, [(-a - 0.004, -b - 0.008, z), (0, -b - 0.0085, z), (a - 0.004, -b - 0.0080, z), (a + 0.010, 0, z), (a - 0.004, b + 0.008, z)], 0.020, lambda p, t: unit(np.stack([np.clip(p[..., 0] - a * 0.9, 0, 1) * 9, np.where(t < 0.62, -1.0, np.where(t > 0.86, 1.0, 0.0)) + 1e-3, p[..., 0] * 0], -1)), TAN, buckle_at=0.36, size=0.8, holes=False)
    f.kind = 'plain'
    socket(f, J, at(0, -b - 0.0050, 0, spun(90, 0, 0)), 0.021)
    f.held = 'hand_l', at(0.004, -0.034, -0.104, spun(0, 0, 0)) @ at(0, 0, 0, spun(0, 90, 0))
    f.tucked = 'hips', at(0.215, 0.030, -0.110, spun(3, 8, 96), 0.92)


def off_censer(f):
    """A vessel with coals in it that hangs on three chains."""
    J = 'hang'
    f.kind, f.crack = 'plain', SMALL
    z = -0.330
    body = [(0.0005, -0.062), (0.022, -0.060), (0.050, -0.040), (0.060, -0.012), (0.058, 0.004), (0.064, 0.010), (0.064, 0.016), (0.052, 0.018)]
    f.add(J, placed(P.turned(body[::-1]), at(0, 0, z)), lambda d: (d.lay('gold', tone=0.95), P.flutes(d, d.u, 1 / 16, 0.0022, step(0.30, 0.40, d.v) * step(0.92, 0.8, d.v)), P.border(d, 0.006, 0.001, 'T', 'gold')), closed=True, share=1.2, fine=1.1)
    f.crack = None
    f.add(J, placed(P.turned([(0.020, -0.092), (0.030, -0.086), (0.014, -0.074), (0.012, -0.058)][::-1]), at(0, 0, z)), lambda d: d.lay('gold', tone=0.85), closed=True, fine=0.8)
    # The lid, cut through so that the smoke gets out.
    lid = [(0.004, 0.092), (0.012, 0.082), (0.010, 0.074), (0.030, 0.060), (0.048, 0.038), (0.056, 0.018)]

    def holes(d):
        d.lay('gold', tone=0.95)
        q = np.abs(np.mod(d.u * 9, 1) - 0.5) * 2
        k = step(0.62, 0.46, q + np.abs(d.v - 0.66) * 3.2)
        d.h += np.exp(-((q + np.abs(d.v - 0.66) * 3.2 - 0.70) / 0.10) ** 2) * 0.0012
        d.alpha = np.minimum(d.alpha, 1 - k).astype(np.float32)
    f.add(J, placed(P.turned(lid), at(0, 0, z)), holes, closed=True, share=1.3, fine=1.1)
    f.kind = 'lit'
    f.add(J, placed(P.dome((0.046, 0.046, 0.034), (0, PI / 2)), at(0, 0, z + 0.010)), lambda d: (d.lay('stone', colour=(0.03, 0.026, 0.024)), d.lay('light', step(-0.05, 0.5, P.noise(d.at, 0.016, 5, 2)), colour=(1.0, 0.36, 0.07), power=0.9)), closed=True, share=0.8)
    f.kind = 'plain'
    link = lambda d: (d.lay('gold', tone=0.9), setattr(d, 'h', d.h + np.sin(d.t / 0.006 * PI) * 0.0014))
    for k in range(3):
        a = 2 * PI * k / 3 + 0.3
        x, y = np.sin(a), np.cos(a)
        f.add(J, swept([(x * 0.063, y * 0.063, z + 0.012), (x * 0.040, y * 0.040, z + 0.115), (x * 0.012, y * 0.012, z + 0.225)], 0.0030), link, closed=True, fine=0.4, share=0.8)
    f.add(J, placed(P.turned([(0.006, 0.010), (0.019, 0.004), (0.021, -0.003), (0.006, -0.006)]), at(0, 0, z + 0.228)), lambda d: d.lay('gold'), closed=True, fine=0.7)
    f.add(J, swept([(0, 0, z + 0.232), (0, 0, z + 0.290), (0, 0, 0.004)], 0.0036), link, closed=True, fine=0.5)
    socket(f, J, at(0, -0.0640, z - 0.012, spun(96, 0, 0)), 0.0105)


def shield_front(f, g, dress, wood=(0.085, 0.048, 0.026), **kw):
    f.add(ITEM, g, dress, **kw)
    # Its inner side: boards, a strap.
    f.add(ITEM, lambda u, v: g(1 - u, v) + np.array([0, 0.012, 0]), lambda d: (d.lay('wood', colour=wood), [P.groove(d, np.mod(d.at[..., 0] + 0.03, 0.055) - 0.0275, 0.0020, 0.0016)]), face=(0, 1, 0), share=0.5, closed=kw.get('closed', False), crack=None, small=True)


def off_buckler(f):
    """Small and round, a boss in the middle, on the forearm. Its outside looks to -y."""
    f.kind, f.crack = 'steel', IRON
    R = 0.185
    prof = [(0.0005, 0.052), (0.030, 0.048), (0.048, 0.032), (0.056, 0.016), (0.064, 0.013), (R * 0.70, 0.016), (R * 0.93, 0.006), (R, -0.002)]
    turn = spun(90, 0, 0)

    def dress(d):
        d.lay('steel', **STEEL)
        P.pitted(d)
        P.dents(d, 0.0010, 0.12, cuts=1.4)
        r = np.interp(d.v, np.linspace(0, 1, 60), np.hypot(*np.moveaxis(P.turned(prof)(np.zeros(60), np.linspace(0, 1, 60))[:, :2], -1, 0)))
        a = d.u * 2 * PI
        # Waves that all run one way round the boss.
        band = step(0.072, 0.080, r) * step(R * 0.82, R * 0.76, r)
        d.h += band * (np.sin(a * 12 + r * 46) * 0.5 + 0.5) ** 2 * 0.0026
        for q, w in ((0.066, 0.006), (R * 0.88, 0.012)):
            k = step(w + 0.0008, w - 0.0008, np.abs(r - q))
            d.h += k * 0.0016
            d.lay('gold', k)
        P.rivets(d, R * 0.115, 0.050, 0.0050, 'B', 'gold')
    f.add(ITEM, placed(P.turned(prof), at(0, -0.066, 0, turn)), dress, closed=True, free='B', thick=0.006, share=1.05, fine=1.3, face=(0, -1, 0))
    f.crack = None
    f.kind = 'leather'
    f.add(ITEM, placed(P.turned([(0.0005, 0.0), (R * 0.98, -0.008)]), at(0, -0.061, 0, turn)), lambda d: (d.lay('wood', colour=(0.075, 0.043, 0.024)), P.groove(d, np.mod(d.at[..., 0] + 0.03, 0.055) - 0.0275, 0.0020, 0.0016)), closed=True, share=0.4, face=(0, 1, 0), small=True)
    A.strap(f, ITEM, [(-0.050, -0.062, 0.0), (-0.066, 0.0, 0.0), (0.0, 0.066, 0.0), (0.066, 0.0, 0.0), (0.050, -0.062, 0.0)], 0.030, lambda p, t: unit(np.stack([p[..., 0], p[..., 1], p[..., 0] * 0], -1)), TAN, holes=False)
    f.kind = 'plain'
    socket(f, ITEM, at(0, -0.1175, 0, turn), 0.017)
    f.held = 'off', np.eye(4)
    f.tucked = 'chest', at(0.0, 0.262, 0.030, spun(0, 0, 180))


def off_tower(f):
    """As high as a door, bent around whoever stands behind it."""
    f.kind, f.crack = 'steel', IRON
    W, Z = 0.265, 0.47

    def g(u, v, o=0.0):
        a = lerp(-0.82, 0.82, u)
        # Cut at the lower corners, a low arch on top.
        k = np.abs(2 * u - 1)
        z = lerp(Z + 0.050 * (1 - k ** 2), -Z - 0.070 * (1 - k ** 1.6), v)
        w = 1 - 0.10 * step(0.55, 1.0, v)
        return np.stack([W / np.sin(0.82) * np.sin(a) * w, -0.075 - (W + o) * 1.05 * (np.cos(a) - np.cos(0.82)) + 0.006, z - 0.02], -1)

    def dress(d):
        d.lay('steel', **STEEL)
        P.pitted(d)
        P.dents(d, 0.0014, 0.14, cuts=2.0)
        x, y = d.s - d.wide / 2, d.long * 0.42 - d.t
        P.border(d, 0.030, 0.0022, '', 'gold', 'leaves')
        P.rivets(d, 0.042, 0.075, 0.0062, '', 'gold')
        P.ridge(d, np.where(np.hypot(x, y) > 0.118, x, 1), 0.007, 0.0040)
        # Rays that begin at the boss.
        r, a = np.hypot(x, y), np.arctan2(x, y)
        P.flutes(d, a, 2 * PI / 16, 0.0044, step(0.125, 0.150, r) * step(0.050, 0.075, d.edge()))
        k = step(0.0085, 0.0065, np.abs(r - 0.112))
        d.h += k * 0.0026
        d.lay('gold', k)
    f.add(ITEM, g, dress, free='LRTB', thick=0.010, share=0.92, fine=1.3, face=(0, -1, 0))
    mid = float(g(np.array([0.5]), np.array([0.42]))[0][1])
    zc = float(g(np.array([0.5]), np.array([0.42]))[0][2])
    f.crack = SMALL
    f.add(ITEM, placed(P.turned([(0.0005, 0.050), (0.034, 0.045), (0.060, 0.026), (0.074, 0.008), (0.094, 0.006), (0.096, -0.004)]), at(0, mid - 0.002, zc, spun(90, 0, 0))), lambda d: (d.lay('steel', **STEEL), P.pitted(d), P.dents(d), d.lay('gold', step(0.022, 0.021, d.long - d.t)), P.rivets(d, 0.011, 0.045, 0.0044, 'B', 'steel')), closed=True, share=1.0, fine=1.1)
    f.kind, f.crack = 'leather', None
    f.add(ITEM, lambda u, v: g(1 - u, v, -0.014) + np.array([0, 0.014, 0]), lambda d: (d.lay('wood', colour=(0.080, 0.046, 0.025)), P.groove(d, np.mod(d.s + 0.03, 0.075) - 0.0375, 0.0026, 0.0022), d.lay('steel', step(0.018, 0.017, np.minimum(np.abs(d.v - 0.22), np.abs(d.v - 0.70)) * d.long), tone=0.16)), face=(0, 1, 0), share=0.42)
    for z in (0.045, -0.075):
        A.strap(f, ITEM, [(-0.052, -0.120, z), (-0.066, -0.02, z), (0.0, 0.066, z), (0.066, -0.02, z), (0.052, -0.120, z)], 0.030, lambda p, t: unit(np.stack([p[..., 0], p[..., 1] + 0.02, p[..., 0] * 0], -1)), TAN, holes=False)
    f.kind = 'plain'
    socket(f, ITEM, at(0, mid - 0.052, zc, spun(90, 0, 0)), 0.020)
    f.held = 'off', np.eye(4)
    f.tucked = 'chest', at(0.0, 0.215, -0.040, spun(0, 0, 180))


# ---------------------------------------------------------------- small things

def ring(f, side=-1):
    """A band on a finger, with a stone."""
    f.kind, f.crack = 'plain', None
    m = at(side * -0.0105 if False else (-0.0105 if side < 0 else 0.0105), -0.0015, -0.0700, spun(-38, 0, 0))
    j = 'hand_r' if side < 0 else 'hand_l'
    f.add(j, placed(P.turned([(0.0128, 0.0034), (0.0150, 0.0026), (0.0150, -0.0026), (0.0128, -0.0034), (0.0124, 0.0), (0.0128, 0.0034)]), m), lambda d: (d.lay('gold', tone=1.05), P.flutes(d, d.u, 1 / 20, 0.0005)), closed=True, share=1.6, fine=0.7)
    f.add(j, placed(P.dome((0.0058, 0.0046, 0.0052), (0, PI)), m @ at(0, 0.0155, 0)), lambda d: d.lay('gem', colour=(0.05, 0.045, 0.06)), closed=True, share=1.6, fine=0.6, crack=lambda d: setattr(d, 'ember', np.ones(d.u.shape, np.float32)))


# ---------------------------------------------------------------- what an ember adds. Made at 0, growing along z; the game sets them where a piece has a place for them.

def ice(f, seed=1):
    """Crystals that have grown out of the steel."""
    rng = np.random.default_rng(seed)
    f.kind, f.crack = 'plain', None
    for k in range(4):
        a = rng.uniform(0, 2 * PI)
        lean = 0.0 if k == 0 else rng.uniform(0.45, 0.95)
        l = (0.082, 0.055, 0.044, 0.034)[k] * rng.uniform(0.85, 1.15)
        w = unit(np.array([np.sin(a) * lean, np.cos(a) * lean, 1.0]))
        r = l * rng.uniform(0.17, 0.23)
        o = np.array([np.sin(a), np.cos(a), 0]) * 0.012 * (k > 0) - w * 0.010
        up = unit(np.cross(w, (0.3, 0.9, 0.1)))
        s2 = np.cross(w, up)

        def g(u, v, o=o, w=w, up=up, s2=s2, l=l, r=r):
            q = np.interp(v, [0, 0.05, 0.62, 0.985, 1], [0.70, 0.86, 1.0, 0.05, 0.002]) * r
            a = np.mod(u, 1) * 6
            f_ = np.cos(PI / 6) / np.cos((np.abs(np.mod(a, 1) - 0.5) * 2 - 0) * PI / 6 * 0.98)
            t = 2 * PI * u
            return o + w * (v * l)[..., None] + (up * np.cos(t)[..., None] + s2 * np.sin(t)[..., None]) * (q * f_)[..., None]

        def clear(d):
            d.lay('gem', colour=(0.34, 0.52, 0.62))
            d.h += P.noise(d.at, 0.01, 7, 2) * 0.0003
            d.lay('gem', step(0.0010, 0.0003, P.cells(d.at, 0.016, 3)) * 0.7, colour=(0.75, 0.88, 0.95))
            d.lay('gem', step(0.25, 0.0, d.v) * 0.8, colour=(0.62, 0.76, 0.84))
        f.add(ITEM, g, clear, closed=True, share=0.9, fine=0.7, small=k == 3, crack=lambda d: setattr(d, 'ember', (0.18 + 0.5 * step(0.4, 0.95, d.v)).astype(np.float32)))


def arc(f, seed=1):
    """A small bolt from one place of the steel to another."""
    rng = np.random.default_rng(seed)
    f.kind, f.crack = 'plain', None
    for k in range(3):
        a = rng.uniform(0, 2 * PI)
        w = np.array([np.sin(a), np.cos(a), 0])
        n = 9
        t = np.linspace(0, 1, n)
        pts = w[None] * ((t - 0.5) * rng.uniform(0.09, 0.15))[:, None] + np.array([0, 0, 1.0]) * (np.sin(t * PI) * rng.uniform(0.020, 0.045))[:, None]
        pts[1:-1] += rng.normal(0, 0.0065, (n - 2, 3))
        i = np.arange(n)
        side = unit(np.array([-w[1], w[0], 0.5]))

        def g(u, v, pts=pts, side=side):
            q = np.stack([np.interp(v, t, pts[:, c]) for c in range(3)], -1)
            return q + side * ((u - 0.5) * 0.0052 * np.sin(np.clip(v, 0.03, 0.97) * PI) ** 0.4)[..., None]
        f.add(ITEM, g, lambda d: d.lay('gem', colour=(0.02, 0.02, 0.03)), face=np.cross(side, w) + 1e-3, share=0.5, rows=9, fine=0.4, crack=lambda d: setattr(d, 'ember', np.ones(d.u.shape, np.float32)))


def shard(f):
    """Three stones that go round whoever wears them."""
    f.kind, f.crack = 'plain', None
    for i, r in enumerate((0.030, 0.023, 0.018)):
        rng = np.random.default_rng(180 + i)
        n = unit(rng.normal(0, 1, (9, 3)))
        far = rng.uniform(0.70, 0.92, 9) * r

        def g(u, v, n=n, far=far, r=r):
            p = P.dome((1, 1, 1), (0, PI))(u, v)
            k = np.min(np.where(p @ n.T > 0.05, far / np.maximum(p @ n.T, 0.05), 9), -1)
            return p * np.minimum(r, k)[..., None] * (1.0, 0.8, 1.35)
        f.add(f'orb{i + 1}', g, lambda d: (d.lay('steel', tone=0.055, polish=0.2, rust=0.05), P.pitted(d, 2)), closed=True, share=1.0, fine=0.8, crack=veins(size=0.022, wide=0.0016, whole=0.30))


#: name: (function, triangles near and far, how sharp its pictures are)
PIECES = {
    **{f'face-{who}': (somebody(who), (2200, 300), 1.0) for who in heads.PEOPLE},
    'hair': (hair, (1300, 260), 0.9),
    'hair-long': (long_hair, (1700, 300), 0.8),
    'beard': (beard, (700, 160), 0.9),
    'head-hood': (head_hood, (2300, 420), 1.0),
    'head-bonemask': (head_bonemask, (3000, 560), 1.1),
    'head-circlet': (head_circlet, (1700, 340), 1.2),
    'head-sallet': (head_sallet, (2900, 560), 1.1),
    'head-greathelm': (head_greathelm, (2600, 520), 1.1),
    'chest-robe': (chest_robe, (4400, 900), 0.95),
    'chest-vestment': (chest_vestment, (4200, 900), 0.95),
    'chest-brigandine': (chest_brigandine, (4300, 860), 0.95),
    'chest-plate': (chest_plate, (5200, 980), 0.95),
    'shoulders-mantle': (shoulders_mantle, (2100, 420), 0.95),
    'shoulders-spaulders': (shoulders_spaulders, (2700, 480), 1.0),
    'shoulders-pauldrons': (shoulders_pauldrons, (3500, 620), 1.0),
    'cloak-torn': (cloak_torn, (2500, 480), 0.85),
    'cloak-fur': (cloak_fur, (2900, 560), 0.85),
    'cloak-war': (cloak_war, (2500, 480), 0.85),
    'hands-wraps': (hands_wraps, (3000, 560), 0.95),
    'hands-gloves': (hands_gloves, (3000, 560), 0.95),
    'hands-gauntlets': (hands_gauntlets, (4000, 620), 1.0),
    'feet-soft': (feet_soft, (2500, 520), 0.95),
    'feet-tall': (feet_tall, (2900, 560), 0.95),
    'feet-sabatons': (feet_sabatons, (4000, 700), 1.0),
    'belt-sash': (belt_sash, (1900, 380), 1.0),
    'belt-studded': (belt_studded, (2200, 400), 1.0),
    'belt-plates': (belt_plates, (2400, 460), 1.0),
    'off-dagger': (off_dagger, (1500, 300), 1.2),
    'off-grimoire': (off_grimoire, (1500, 320), 1.1),
    'off-censer': (off_censer, (2100, 420), 1.15),
    'off-buckler': (off_buckler, (1700, 340), 1.05),
    'off-tower': (off_tower, (2000, 420), 0.85),
    'ring-r': (lambda f: ring(f, -1), (240, 60), 1.4),
    'ring-l': (lambda f: ring(f, 1), (240, 60), 1.4),
    'ice-1': (lambda f: ice(f, 1), (150, 70), 0.9),
    'ice-2': (lambda f: ice(f, 5), (150, 70), 0.9),
    'arc-1': (lambda f: arc(f, 1), (60, 40), 0.8),
    'arc-2': (lambda f: arc(f, 6), (60, 40), 0.8),
    'shard': (shard, (420, 120), 1.0),
}


def build(name):
    make, faces, sharp = PIECES[name]
    f = Piece(name, faces, seed=100 + sum(map(ord, name)) % 800, dots=sharp)
    make(f)
    return f
