"""The ember hound: a lean dog of charred ribs, embers between them, and what is left of its hide.

python scripts/vatra/beasts/hound.py OUT_DIR [bare]
"""
import math
import sys

import numpy as np

import frame as F
import four
import plates as P
from frame import Body, belly, chain
from plates import PI, at, ball, curve, join, lerp, less, limb, placed, soft, spun, step, swept, unit

EMBER = (1.0, 0.33, 0.055)
CHAR = (0.030, 0.027, 0.026)
ASH = (0.205, 0.192, 0.180)

# Joints at rest. Left legs; the right ones are the same at -x.
FORE = [(0.088, -0.335, 0.715), (0.102, -0.262, 0.458), (0.100, -0.278, 0.176), (0.099, -0.304, 0.056), (0.101, -0.392, 0.016)]
HIND = [(0.078, 0.355, 0.742), (0.108, 0.232, 0.478), (0.096, 0.505, 0.248), (0.095, 0.474, 0.056), (0.097, 0.386, 0.016)]
NECK = [((0, -0.335, 0.790), 's5', 0.090), ((0, -0.470, 0.905), 's6', 0.050), ((0, -0.598, 1.000), 'head', 0.034)]
TAIL = [((0, 0.480, 0.775), 't1'), ((0, 0.590, 0.690), 't2'), ((0, 0.665, 0.570), 't3'), ((0, 0.712, 0.435), 't4')]
JAW = (0, -0.655, 0.962)
RIG = four.Rig([(-0.02, 's1'), (0.09, 's2'), (0.19, 's3'), (0.285, 's4')], NECK,
               {'l2': dict(at=FORE, line=[(0.070, -0.285, 0.800), (0.098, -0.392, 0.600), FORE[1]], reach=(0.038, 0.080), top=(0.590, 0.840), of='s1', wide=(0.040, 0.026, 0.018)),
                'l4': dict(at=HIND, line=[(0.070, 0.40, 0.730), (0.09, 0.32, 0.62), HIND[1]], reach=(0.070, 0.120), top=(0.610, 0.780), of='s4', wide=(0.050, 0.030, 0.018))}, TAIL, split=0.10, tail_from=0.045)


BIG = 1.17
NAPE = np.array([0, -0.600, 0.985])


def grown(p):
    return (p - NAPE) / BIG + NAPE


SKULL = at(*NAPE) @ at(size=BIG) @ at(*-NAPE)


def trunk(x):
    """What burns inside, and the back it hangs on: the ribs lie around it."""
    d = ball(x, (0, -0.190, 0.650), (0.100, 0.215, 0.168))
    d = join(d, ball(x, (0, 0.000, 0.680), (0.090, 0.170, 0.112)), 0.06)
    d = join(d, chain(x, [(0, -0.36, 0.785), (0, -0.20, 0.808), (0, 0.02, 0.795), (0, 0.18, 0.800), (0, 0.34, 0.800), (0, 0.47, 0.772)], [0.044, 0.034, 0.032, 0.036, 0.046, 0.032], 0.02), 0.035)
    return join(d, chain(x, [(0, -0.420, 0.620), (0, -0.340, 0.515), (0, -0.180, 0.478), (0, 0.010, 0.545)], [0.036, 0.030, 0.026, 0.016], 0.02), 0.03)


def dog(p):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = trunk(x)
    # The waist is thin, the croup falls away.
    d = join(d, ball(x, (0, 0.165, 0.732), (0.056, 0.150, 0.062)), 0.05)
    d = join(d, limb(x, (0.034, 0.03, 0.772), (0.044, 0.34, 0.780), 0.026, 0.034), 0.03)
    d = join(d, ball(x, (0.020, 0.360, 0.742), (0.062, 0.125, 0.070)), 0.04)
    d = join(d, limb(x, (0.040, 0.300, 0.800), (0.034, 0.445, 0.760), 0.022, 0.018), 0.018)
    # Breast.
    d = join(d, belly(x, (0.018, -0.425, 0.640), (0.060, -0.300, 0.500), 0.040), 0.03)
    # Shoulder blade, its two muscles, and the long one behind the arm.
    d = join(d, belly(x, (0.050, -0.262, 0.838), (0.098, -0.400, 0.600), 0.045, 0.6, 0.5), 0.022)
    d = join(d, limb(x, (0.056, -0.285, 0.835), (0.104, -0.385, 0.640), 0.013, 0.016), 0.014)
    d = join(d, belly(x, (0.072, -0.230, 0.770), (0.104, -0.244, 0.490), 0.043, 0.45, 0.45), 0.022)
    d = join(d, belly(x, (0.098, -0.402, 0.612), (0.104, -0.280, 0.455), 0.041, 0.62, 0.35), 0.018)
    d = join(d, limb(x, (0.078, -0.372, 0.668), (0.092, -0.388, 0.610), 0.030, 0.029), 0.034)
    # Forearm: thick above, a wrist, a short pastern.
    d = join(d, ball(x, (0.103, -0.234, 0.474), 0.0205), 0.018)
    d = join(d, belly(x, (0.103, -0.270, 0.475), (0.100, -0.280, 0.200), 0.034, 0.48, 0.24, 1.0), 0.018)
    d = join(d, belly(x, (0.103, -0.247, 0.455), (0.100, -0.264, 0.215), 0.019, 0.5, 0.3), 0.012)
    d = join(d, ball(x, (0.100, -0.276, 0.180), (0.0225, 0.023, 0.026)), 0.012)
    d = join(d, limb(x, (0.100, -0.279, 0.165), (0.099, -0.305, 0.058), 0.0170, 0.0205), 0.012)
    d = join(d, limb(x, (0.100, -0.254, 0.158), (0.100, -0.256, 0.148), 0.0085, 0.0070), 0.006)
    d = join(d, four.paw(x, 0.100, -0.312, -0.404, 0.0, 0.0150, wide=0.029), 0.012)
    d = join(d, ball(x, (0.100, -0.322, 0.022), (0.024, 0.026, 0.016)), 0.010)
    # Thigh: flat and long, as of somebody who runs.
    d = join(d, belly(x, (0.062, 0.375, 0.770), (0.104, 0.236, 0.498), 0.062, 0.50, 0.42), 0.030)
    d = join(d, belly(x, (0.055, 0.470, 0.745), (0.104, 0.300, 0.468), 0.050, 0.42, 0.40), 0.030)
    d = join(d, limb(x, (0.082, 0.350, 0.640), (0.104, 0.272, 0.490), 0.030, 0.024), 0.026)
    d = join(d, ball(x, (0.108, 0.226, 0.486), (0.030, 0.030, 0.036)), 0.018)
    # Shank, the tendon that stands off it, the heel.
    d = join(d, belly(x, (0.106, 0.240, 0.480), (0.097, 0.488, 0.262), 0.035, 0.48, 0.28, 1.0), 0.018)
    d = join(d, belly(x, (0.103, 0.290, 0.480), (0.097, 0.450, 0.330), 0.030, 0.3, 0.3), 0.016)
    d = join(d, chain(x, [(0.101, 0.385, 0.415), (0.097, 0.462, 0.332), (0.096, 0.532, 0.262)], [0.0140, 0.0090, 0.0135], 0.008), 0.016)
    d = join(d, chain(x, [(0.100, 0.375, 0.392), (0.097, 0.440, 0.330), (0.096, 0.506, 0.266)], [0.0150, 0.0095, 0.0110], 0.008), 0.012)
    d = join(d, ball(x, (0.096, 0.508, 0.245), (0.0215, 0.026, 0.027)), 0.012)
    d = join(d, limb(x, (0.096, 0.510, 0.235), (0.095, 0.476, 0.058), 0.0180, 0.0195), 0.012)
    d = join(d, four.paw(x, 0.096, 0.466, 0.376, 0.0, 0.0145, wide=0.027), 0.012)
    d = join(d, ball(x, (0.096, 0.456, 0.022), (0.023, 0.025, 0.016)), 0.010)
    # Neck: a throat, a nape, and cords between them.
    d = join(d, chain(x, [(0, -0.330, 0.735), (0, -0.440, 0.835), (0, -0.590, 0.955)], [0.066, 0.047, 0.038], 0.03), 0.045)
    d = join(d, chain(x, [(0, -0.260, 0.815), (0, -0.420, 0.915), (0, -0.590, 1.020)], [0.032, 0.036, 0.034], 0.03), 0.035)
    d = join(d, belly(x, (0.044, -0.605, 0.985), (0.074, -0.385, 0.710), 0.027, 0.6, 0.5), 0.014)
    return join(d, head(grown(x)) * BIG, 0.018)


def head(x):
    d = ball(x, (0, -0.640, 1.012), (0.054, 0.082, 0.050))
    d = join(d, chain(x, [(0, -0.690, 1.000), (0, -0.770, 0.980), (0, -0.885, 0.950)], [0.036, 0.0275, 0.0215], 0.02), 0.024)
    # Flanks of the snout, where the long teeth sit.
    d = join(d, limb(x, (0.020, -0.735, 0.970), (0.0145, -0.872, 0.941), 0.0180, 0.0135), 0.014)
    d = join(d, belly(x, (0.050, -0.610, 1.000), (0.044, -0.665, 0.955), 0.026, 0.6, 0.5), 0.016)
    d = join(d, limb(x, (0.058, -0.625, 0.985), (0.040, -0.742, 0.985), 0.0110, 0.0105), 0.010)
    # A brow that hangs over the eye.
    d = join(d, limb(x, (0.016, -0.712, 1.036), (0.050, -0.676, 1.026), 0.0110, 0.0100), 0.012)
    d = join(d, limb(x, (0, -0.570, 1.040), (0, -0.680, 1.052), 0.0090, 0.0060), 0.014)
    d = less(d, ball(x, (0.041, -0.716, 1.006), (0.0155, 0.0200, 0.0125)), 0.007)
    d = less(d, ball(x, (0.062, -0.660, 1.012), (0.016, 0.032, 0.018)), 0.014)
    d = join(d, ball(x, (0, -0.897, 0.956), (0.0175, 0.0150, 0.0135)), 0.008)
    d = less(d, limb(x, (0.0085, -0.920, 0.956), (0.0090, -0.896, 0.958), 0.0050), 0.003)
    # Flat underneath: there the jaw closes.
    under = 0.931 + 0.19 * np.maximum(0, x[..., 1] + 0.80) - 0.03 * np.maximum(0, -0.80 - x[..., 1])
    mouth = np.maximum(x[..., 2] - under, np.maximum(x[..., 1] + 0.668, x[..., 0] - 0.06))
    return less(d, mouth, 0.008)


def charts(p, n):
    """Where the skin is cut open: head, neck, body, and every leg along its inner and its outer side."""
    y, z = p[:, 1], p[:, 2]
    q = np.stack([np.abs(p[:, 0]), y, z], -1)
    out = np.zeros(len(p), int)
    kf, kh = RIG.down('l2', q), RIG.down('l4', q)
    fore = (y < 0.10) & (z < 0.475)
    hind = (y >= 0.10) & ((z < 0.52) & (y < 0.40) | (z < 0.42))
    side = n[:, 0] > 0.0
    out[fore] = 1 + side[fore]
    out[hind] = 3 + side[hind]
    neck = (p - np.array([0, -0.40, 0.84])) @ unit(np.array([0, -0.72, 0.69])) > 0
    out[neck & ~fore] = 5
    headed = (p - np.array([0, -0.585, 0.99])) @ unit(np.array([0, -0.85, 0.5])) > 0
    out[headed] = 6
    out[headed & (n[:, 2] < -0.6) & (y < -0.66)] = 7
    low = (out == 0) & (n[:, 2] < -0.55)
    out[low] = 8
    paws = (z < 0.075) & (fore | hind)
    out[paws & (n[:, 2] < -0.35)] = np.where(y[paws & (n[:, 2] < -0.35)] < 0.1, 9, 10)
    return out


def keep(p):
    """Head and feet need more corners than a flank, and what bends more than what does not."""
    k = np.full(len(p), 0.25)
    y, z = p[:, 1], p[:, 2]
    k = np.maximum(k, 0.75 * step(-0.56, -0.66, y))
    k = np.maximum(k, 0.45 * step(0.12, 0.05, z))
    for at_ in (*FORE[1:4], *HIND[1:4]):
        k = np.maximum(k, 0.75 * step(0.075, 0.035, np.sqrt(((np.abs(p) * (1, 0, 0) + p * (0, 1, 1) - np.asarray(at_)) ** 2).sum(1))))
    # Under the ribs nobody looks.
    k = np.where((y > -0.33) & (y < 0.03) & (z > 0.52) & (z < 0.77) & (np.abs(p[:, 0]) < 0.106) & (z > 0.5), 0.05, k)
    return k


def cinders(d, deep=1.0, hot=0.0, size=0.030, where=1.0, along=None):
    """Burnt through: long cracks as in a log. hot: 0 to 1, how much of it glows. along: which way the grain runs (0 as the back, 1 as a leg)."""
    p = d.at
    if along is not None:
        k = along[..., None]
        p = p * lerp(np.array([1.25, 0.42, 1.0]), np.array([1.25, 1.0, 0.40]), k)
    c = P.cells(p, size, 21)
    some = step(-0.45, 0.25, P.noise(d.at, 0.085, 9, 2)) * where
    w = 0.0011 + 0.0018 * step(-0.2, 0.6, P.noise(d.at, 0.05, 10, 2))
    k = np.exp(-(c / w) ** 2) * some
    d.h -= k * 0.0050 * deep
    d.h += P.noise(d.at, 0.010, 5, 3) * 0.0007 * deep
    d.lay('void', np.exp(-(c / (w * 0.7)) ** 2) * some * 0.8)
    if np.ndim(hot) or hot:
        glow = np.exp(-(c / (0.0010 + 0.0026 * hot)) ** 2) * step(0.05, 0.4, hot)
        d.lay('light', np.clip(glow, 0, 1) * some, colour=EMBER, power=0.85)
    return c


def flesh(d):
    x, y, z = np.abs(d.at[..., 0]), d.at[..., 1], d.at[..., 2]
    d.lay('leather', colour=CHAR, wear=0.6)
    d.lay('leather', step(-0.2, 0.5, P.noise(d.at, 0.10, 17, 3)) * 0.7, colour=(0.052, 0.036, 0.029), wear=0.8)
    # Sinew runs down the limbs and along the back.
    leg = step(0.56, 0.44, z)
    turn = np.arctan2(d.n[..., 0], d.n[..., 1])
    a, b = lerp(z + 0.3 * y, turn * 0.030, leg), lerp(y, z, leg)
    sinew = P.noise(np.stack([a * 8, b * 0.8, a * 0], -1), 0.055, 61, 2)
    headed = step(-0.60, -0.68, y)
    d.h += (0.0034 * (1 - np.abs(sinew)) ** 2 + 0.0008 * P.noise(np.stack([a * 26, b * 1.4, a * 0], -1), 0.05, 63, 2)) * (1 - headed)
    # Between the ribs lie coals.
    deep = trunk(np.stack([x, y, z], -1))
    core = step(0.0065, 0.0015, deep) * step(-0.355, -0.325, y) * step(0.085, 0.045, y) * step(0.500, 0.530, z) * step(0.812, 0.790, z)
    heart = np.sqrt((d.at[..., 0] / 0.17) ** 2 + ((y + 0.16) / 0.30) ** 2 + ((z - 0.655) / 0.20) ** 2)
    hot = np.clip(step(1.35, 0.80, heart) * 0.8 + 0.3 * P.noise(d.at, 0.08, 11, 2), 0, 1) * (1 - core)
    cinders(d, 1.0, hot * 0.6, 0.040, (1 - core) * (1 - 0.6 * headed), leg)
    c = P.cells(d.at, 0.050, 51)
    near = 1 - step(0.55, 1.0, np.sqrt(((y + 0.15) / 0.24) ** 2 + ((z - 0.665) / 0.13) ** 2))
    gap = 0.0020 + 0.0048 * near * step(-0.6, 0.5, P.noise(d.at, 0.09, 53, 2))
    d.h += core * (0.013 * np.sqrt(np.clip(c / 0.018, 0, 1)) - 0.007 + P.noise(d.at, 0.012, 7, 3) * 0.0018)
    d.lay('leather', core, colour=(0.026, 0.022, 0.021), wear=0.6)
    d.lay('bone', core * step(0.35, 0.9, P.noise(d.at, 0.030, 55, 3) + 0.5 * d.n[..., 2]) * 0.55, colour=ASH, old=0.3)
    d.lay('light', core * step(1.9, 0.5, c / gap), colour=(1.0, 0.21, 0.022), power=0.55)
    d.lay('light', core * step(0.95, 0.15, c / gap), colour=(1.0, 0.40, 0.075), power=0.95)
    # Ash lies on whatever looks up.
    ash = step(0.15, 1.15, d.n[..., 2] + 0.55 * P.noise(d.at, 0.07, 15, 3)) * (1 - core) * (1 - 0.8 * np.exp(-((y + 0.40) / 0.05) ** 2 - ((z - 0.66) / 0.08) ** 2))
    d.lay('bone', ash * 0.50, colour=ASH, old=0.5)
    d.lay('bone', step(0.10, 0.02, z) * 0.45 * step(-0.3, 0.6, P.noise(d.at, 0.04, 16, 3)), colour=ASH, old=0.6)
    at_, n_ = d.at, d.n
    d.at = grown(d.at)
    face(d)
    d.at = at_


def face(d):
    x, y, z = np.abs(d.at[..., 0]), d.at[..., 1], d.at[..., 2]
    on = step(-0.60, -0.66, y) * step(0.90, 0.92, z)
    # The snout is nearly bone, the cheeks still have skin.
    bare = on * step(-0.655, -0.715, y + 0.35 * np.maximum(0, x - 0.02) + 0.02 * P.noise(d.at, 0.04, 19, 3))
    d.lay('bone', bare * 0.95, colour=(0.125, 0.104, 0.086), old=1.0)
    d.h += bare * P.noise(np.stack([d.at[..., 0] * 6, y, z * 6], -1), 0.05, 23, 3) * 0.0010
    P.groove(d, np.where((on > 0.5) & (z > 0.97), d.at[..., 0] + 0.001 * np.sin(y / 0.003), 9.0), 0.0016, 0.0014)
    # Wrinkles over the lip.
    lip = np.exp(-((z - 0.948 - 0.19 * np.maximum(0, y + 0.80) - 0.012) / 0.012) ** 2) * on * step(-0.70, -0.74, y)
    d.h += lip * 0.0016 * np.sin(y / 0.0021 + 6 * z)
    d.lay('leather', lip * 0.75, colour=(0.040, 0.024, 0.019))
    pit = np.sqrt(((x - 0.0405) / 0.0150) ** 2 + ((y + 0.713) / 0.0165) ** 2 + ((z - 1.0055) / 0.0100) ** 2)
    d.lay('void', step(1.75, 1.10, pit) * on)
    eye = np.sqrt(((y + 0.7145) / 0.0105) ** 2 + ((z - 1.0055 - 0.35 * (y + 0.7145)) / 0.0052) ** 2)
    out = step(0.020, 0.026, x) * on
    d.lay('light', step(1.25, 0.85, eye) * out, colour=EMBER, power=1.2)
    d.lay('light', step(0.75, 0.35, eye) * out, colour=(1.0, 0.62, 0.18), power=2.4)
    hole = np.sqrt(((x - 0.0088) / 0.0046) ** 2 + ((z - 0.957) / 0.0046) ** 2)
    d.lay('leather', step(-0.880, -0.888, y) * on, colour=(0.012, 0.011, 0.011))
    d.lay('light', step(1.05, 0.6, hole) * step(-0.898, -0.904, y) * on, colour=EMBER, power=0.7)
    # The roof of the mouth glows from the throat.
    roof = step(-0.45, -0.8, d.n[..., 2]) * step(-0.660, -0.680, y) * step(0.985, 0.965, z) * on * step(0.026, 0.016, x)
    d.lay('light', roof * step(-0.84, -0.70, y), colour=(1.0, 0.25, 0.03), power=0.55)


HIDE = (0.105, 0.052, 0.031)


def hair(colour=HIDE, deep=0.05, size=0.035, holes=0.45, sides='LRTB', burn=0.034, wide=0.0125, long=0.040, seed=0):
    """Hide with hair that lies backwards, burnt from its edges on."""
    def dress(d):
        lean = 0.35 * P.noise(d.at, 0.14, 131, 2)
        four.fur(d, colour, d.s + lean * d.t * 0.3, d.t, wide, long, 0.0046, seed)
        P.torn(d, deep, size, holes, sides)
        w = P.noise(d.p, 0.07, 241 + d.seed, 3) - (1.15 - holes) - np.clip(d.edge(sides) / 0.5, 0, 0.4)
        q = np.maximum(step(burn, 0.004, d.edge(sides) - deep * np.clip(0.42 + P.noise(np.stack([d.along(sides), d.s * 0, d.s * 0], -1), size * 2.4, 221 + d.seed, 3) * 0.6, 0, 1.6)), step(-0.34, -0.06, w))
        d.lay('leather', np.clip(q * 1.2, 0, 1), colour=(0.015, 0.013, 0.012), wear=0.3)
        # Where it still smoulders.
        e = step(-0.060, -0.015, w) * step(-0.10, 0.35, P.noise(d.at, 0.05, 129, 2))
        d.lay('light', np.clip(e, 0, 1), colour=EMBER, power=0.6)
    return dress


def bristles(f, places, dress, long=0.075, r=0.0052, seed=0, joint='s1', small=0.5):
    """Tufts that stand off: places are (point, way)."""
    rng = np.random.default_rng(seed)
    for i, (a, w) in enumerate(places):
        a, w = np.asarray(a, float), unit(np.asarray(w, float))
        l = long * rng.uniform(0.65, 1.15)
        s = rng.uniform(-1, 1, 3) * 0.20
        pts = [a - w * 0.012, a + (w + s * 0.3) * l * 0.4, a + (w + s + np.array([0, 0.30, -0.12])) * l]
        f.add(joint, swept(pts, lambda t, r=r * rng.uniform(0.8, 1.3): r * np.clip(1.05 - t, 0.02, 1) ** 0.75 * (0.75 + 0.6 * np.sin(np.clip(t * 2.2, 0, 1) * PI)), flat=0.42, up=np.cross(w, (1, 0.2, 0.1)), tips=(0.02, 0.02)), dress, weigh=RIG, closed=True, share=0.7, fine=0.36, small=rng.uniform() < small)


def hound(bare=False):
    f = Body('hound', 1024, (8900, 1850), seed=211, far=0.30)
    f.tone = (0.30, 0.375, 0.45)
    f.quality, f.small = (76, 74, 66), 256
    f.first = ['s1', 's2', 's3', 's4', 's5', 's6', 'head', 'jaw']
    f.skin(dog, (lambda d: d.lay('bone')) if bare else flesh, RIG, (0, -1.02, -0.02), (0.20, 0.60, 1.14), faces=(4100, 900), size=0.007, charts=charts, keep=keep, share=1.2)

    def bone(d):
        d.lay('bone', colour=(0.092, 0.077, 0.066), old=0.85)
        d.h += P.noise(np.stack([d.s * 6, d.t * 0.8, d.s * 0], -1), 0.030, 71, 3) * 0.0012
        c = P.cells(d.at, 0.026, 73)
        d.h -= np.exp(-(c / 0.0009) ** 2) * 0.0014
        d.lay('bone', step(0.1, 0.9, d.n[..., 2] + 0.4 * P.noise(d.at, 0.03, 75, 2)) * 0.6, colour=ASH, old=0.6)

    def rib(d):
        bone(d)
        # Lit from behind by what is under them.
        inner = step(-0.10, -0.75, np.sign(d.at[..., 0]) * d.n[..., 0])
        d.lay('light', inner * 0.75, colour=(1.0, 0.24, 0.03), power=0.40)
    # Ribs go back and down from the spine, and come forward again to the keel.
    mid = lambda y: 0.660 + 0.12 * max(0.0, y + 0.10)
    for i in range(9):
        y0 = -0.300 + 0.0415 * i
        for s in (-1, 1):
            lost = {(4, 1): 1.70, (5, 1): 1.42, (7, -1): 1.25, (3, -1): 2.00}.get((i, s))
            end = lost or (2.80 - 0.05 * i - 0.24 * max(0, i - 5))
            pts = []
            for q in np.linspace(0, 1, 10):
                th = lerp(0.16, end, q)
                y = y0 + 0.066 * math.sin(min(1.0, th / 2.5) * PI * 0.72) + 0.004 * i * q
                o, w = np.array([0, y, mid(y)]), np.array([s * math.sin(th), 0, math.cos(th)])
                r = 0.30
                for _ in range(80):
                    r -= float(np.clip(trunk(np.abs(o + w * r) * (1, 0, 0) + (o + w * r) * (0, 1, 1)), -0.004, 0.05)) * 0.8
                pts.append(o + w * (r + 0.0110 + 0.0060 * math.sin(q * PI)))
            f.add('s1', swept(pts, lambda t, b=0.55 if lost else 0.60: 0.0088 * (1.12 - 0.34 * t) * np.where(t > 0.92, lerp(1, b, (t - 0.92) / 0.08), 1), flat=lambda t: 1.65 - 0.30 * t, up=(s * 1.0, 0.0, 0.25), tips=(0.02, 0.010 if lost else 0.03)), rib, closed=True, share=0.85, fine=0.66, small=i in (1, 3, 5, 7))
    # The points of the back.
    line = [(-0.345, 0.832, 0.020), (-0.300, 0.852, 0.034), (-0.255, 0.852, 0.040), (-0.210, 0.846, 0.040), (-0.165, 0.840, 0.036), (-0.120, 0.834, 0.032), (-0.075, 0.830, 0.028), (-0.030, 0.829, 0.025), (0.015, 0.829, 0.024), (0.060, 0.831, 0.023), (0.105, 0.834, 0.023), (0.150, 0.837, 0.023), (0.195, 0.839, 0.022), (0.240, 0.841, 0.020), (0.290, 0.843, 0.018), (0.335, 0.843, 0.017)]
    thorn = [at(0.002 * (-1) ** k, y, z - 0.012, spun(-24 if y < 0.02 else 16, 0, 0), (1, 1, h / 0.030)) for k, (y, z, h) in enumerate(line)]
    f.add('s1', P.dome((0.0068, 0.0140, 0.030), (0, PI * 0.62), power=2.6), bone, weigh=RIG, closed=True, copies=thorn, share=0.6, fine=0.40, small=True)

    # Mouth.
    def low(d):
        bone(d)
        d.lay('light', step(0.35, 0.9, d.n[..., 2]) * step(-0.78, -0.69, d.at[..., 1]) * step(-0.655, -0.675, d.at[..., 1]) * step(0.040, 0.034, np.abs(d.at[..., 0])) * 0.6, colour=(1.0, 0.24, 0.03), power=0.35)
    jaw(f, low)
    placed_ = lambda g: placed(g, SKULL)
    f.add('jaw', placed_(swept([(0, -0.668, 0.945), (0, -0.730, 0.926), (0, -0.800, 0.919), (0, -0.838, 0.920)], soft((0, 0.020), (0.5, 0.017), (1, 0.008)), flat=0.36, up=(1, 0, 0), tips=(0.1, 0.12))), lambda d: (d.lay('leather', colour=(0.050, 0.022, 0.016)), d.lay('light', step(-0.2, 0.6, P.noise(d.at, 0.025, 77, 3)) * 0.8, colour=(1.0, 0.27, 0.035), power=0.6)), closed=True, share=0.6, fine=0.55, small=True)
    f.add('head', placed_(placed(P.dome((0.020, 0.020, 0.026), (0, PI)), at(0, -0.665, 0.957))), lambda d: d.lay('light', colour=(1.0, 0.36, 0.06), power=1.0), closed=True, share=0.25, fine=0.5)
    ups, downs = [], []
    for s in (-1, 1):
        for i in range(8):
            k = i / 7
            big = 0.80 + (1.45 if i == 6 else 0.35 if i in (1, 2) else 0)
            y = lerp(-0.700, -0.876, k)
            ups.append(SKULL @ at(s * lerp(0.0305, 0.0085, k ** 1.2), y, 0.9345 + 0.19 * max(0, y + 0.80), spun(180 + 6, s * 7, 0), big))
            downs.append(SKULL @ at(s * lerp(0.0330, 0.0095, k ** 1.2), y + 0.012, 0.9225, spun(3, -s * 6, 0), 0.92 * big))
    tooth = lambda d: d.lay('bone', colour=(0.34, 0.27, 0.17), old=0.7)
    fang = P.dome((0.0048, 0.0060, 0.0170), (0, PI * 0.55), power=1.65)
    f.add('head', fang, tooth, closed=True, copies=ups, small=True, share=0.5, fine=0.30)
    f.add('jaw', fang, tooth, closed=True, copies=downs, small=True, share=0.5, fine=0.30)

    # Ears: thin, pointed, bitten.
    def ear(u, v):
        a = lerp(-1.25, 1.25, u)
        w = 0.0290 * np.sin(np.clip(v * 0.94 + 0.10, 0, 1) * PI) ** 0.62 * (1 - 0.12 * v)
        c = np.stack([0.032 + 0.024 * v, -0.612 + 0.018 * v + 0.012 * v * v, 1.036 + 0.112 * v], -1)
        x, y = np.array([0.78, 0.62, -0.10]), np.array([0.60, -0.78, 0.12])
        return c + x * (w * np.sin(a))[..., None] - y * (w * 0.85 * np.cos(a) - 0.010)[..., None]

    def lug(d):
        four.fur(d, np.asarray(HIDE) * 0.7, d.s, d.long - d.t, 0.009, 0.026, 0.0024, 5)
        d.lay('leather', step(0.35, 0.95, d.v), colour=(0.016, 0.013, 0.012))
        d.lay('light', step(0.80, 0.98, d.v) * step(-0.1, 0.5, P.noise(d.at, 0.03, 79, 2)), colour=EMBER, power=0.5)
        P.torn(d, 0.012, 0.020, 0.10, 'LR')
    f.add('ear_l', placed_(ear), lug, free='LR', thick=0.003, mirror=True, share=0.9, fine=0.9)

    # Claws.
    nails = []
    for (x, y0, y1, wide) in ((0.100, -0.312, -0.404, 0.029), (0.096, 0.466, 0.376, 0.027)):
        for i in range(4):
            k = (i - 1.5) / 1.5
            nails.append(at(x + k * wide * 1.30, y0 + (y1 - y0) * (1 - 0.30 * abs(k) ** 1.5) - 0.010, 0.013, spun(112, 0, -16 * k)))
    f.add('l2d', P.dome((0.0052, 0.0062, 0.026), (0, PI * 0.58), power=1.9), lambda d: d.lay('bone', colour=(0.040, 0.034, 0.030), old=0.6), weigh=RIG, mirror=True, closed=True, copies=nails, small=True, share=0.5, fine=0.32)

    # A tail of bones with singed hair.
    points = [(0, 0.440, 0.782), (0, 0.500, 0.770), (0, 0.590, 0.690), (0, 0.665, 0.570), (0, 0.712, 0.435), (0, 0.735, 0.330)]
    tail = curve(points)

    def link(d):
        bone(d)
        q = np.mod(d.v * 15, 1) - 0.5
        d.h += 0.0026 * (np.abs(q) * 2) ** 2
        d.lay('light', np.exp(-(q / 0.10) ** 2) * step(0.65, 0.0, d.v) * 0.7, colour=EMBER, power=0.45)
    f.add('s4', swept(tail, soft((0, 0.021), (0.15, 0.0165), (0.6, 0.0105), (0.93, 0.0065), (1, 0.001)), up=(1, 0, 0), tips=(0.02, 0.02)), link, weigh=RIG, closed=True, share=0.8, fine=0.9, rows=9)
    tuft = lambda d: (d.lay('hair', colour=np.asarray(HIDE) * 0.6), d.lay('leather', step(0.45, 0.95, d.v), colour=(0.014, 0.012, 0.011)), setattr(d, 'h', d.h + 0.0012 * np.sin(d.u * 2 * PI * 4)))
    four.comb(f, [q for q in map(tuple, tail(np.linspace(0.12, 1.0, 9)))][::-1], lambda t: 0.030 + 0.045 * np.sin(PI * np.clip(1.05 - t, 0, 1) ** 1.2), 's4', RIG, seed=4, back=-0.9, colour=HIDE, glow=EMBER)

    # What is left of the hide.
    with four.group(f, 1):
        f.add('s1', four.drape(dog, [(0, -0.250, 0.690), (0, -0.120, 0.690), (0, 0.060, 0.710)], -1.45, 0.85, lambda u, v: 0.024 + 0.007 * np.sin(2 * PI * u * 2 + 4 * v) * np.sin(PI * v)), hair(deep=0.045, holes=0.40), weigh=RIG, free='LRTB', thick=0.004, face=(0, 0, 1), share=0.95, fine=1.0, rows=5)
    with four.group(f, 2):
        f.add('s4', four.drape(dog, [(0, 0.040, 0.720), (0, 0.250, 0.735), (0, 0.480, 0.715)], -0.95, 1.65, lambda u, v: 0.013 + 0.006 * np.sin(2 * PI * u * 3 + 5 * v + 1) * np.sin(PI * v)), hair(deep=0.045, holes=0.36, seed=2), weigh=RIG, free='LRTB', thick=0.004, face=(0, 0, 1), share=0.95, fine=1.0, rows=6)
    with four.group(f, 3):
        f.add('s5', four.drape(dog, [(0, -0.590, 0.985), (0, -0.450, 0.870), (0, -0.300, 0.745)][::1], 2.2, -1.25, lambda u, v: 0.013 + 0.005 * np.sin(2 * PI * u * 4 + 5 * v + 2), up=(0, 0.7, 0.7)), hair(deep=0.040, holes=0.34, seed=4), weigh=RIG, free='LRTB', thick=0.004, share=0.95, fine=1.0, rows=6)
    # Its hackles are up from the nape to the withers.
    nape = [(0, -0.615, 1.055), (0, -0.520, 1.000), (0, -0.420, 0.935), (0, -0.330, 0.868), (0, -0.240, 0.848), (0, -0.140, 0.836)]
    tall = lambda t: 0.050 + 0.062 * np.sin(PI * np.clip(t * 1.05, 0, 1)) ** 0.8
    four.comb(f, nape, tall, 's5', RIG, lean=0.18, seed=1, side=0.010, colour=HIDE, glow=EMBER)
    four.comb(f, nape, lambda t: tall(t) * 0.86, 's5', RIG, lean=-0.24, seed=2, side=-0.010, small=True, colour=HIDE, glow=EMBER)
    curve_ = curve(nape)
    rng = np.random.default_rng(9)
    bristles(f, [(curve_(np.array([t]))[0] + np.array([s * 0.018, 0, -0.006]), np.array([s * 0.45, 0.62, 0.62])) for t, s in zip(np.linspace(0.04, 0.85, 12), rng.uniform(-1, 1, 12))], tuft, 0.080, 0.0080, 3, 's5', 0.6)
    with four.group(f, 4):
        collar(f)
    return f


def collar(f):
    """Somebody once held it on a chain."""
    from armoury import plate
    from risen import IRON
    c, w = np.array([0, -0.452, 0.872]), unit(np.array([0, -0.72, 0.69]))
    side, up = np.array([1.0, 0, 0]), np.cross(w, (1.0, 0, 0))
    a, b = 0.070, 0.086

    def ring(u, v):
        t = 2 * PI * u
        r = 1 + 0.05 * np.sin(PI * v)
        return c + side * (a * r * np.sin(t))[..., None] + up * (b * r * np.cos(t))[..., None] + w * ((v - 0.5) * 0.034)[..., None]
    iron = plate(**IRON, roll=0, dent=2)
    f.add('s5', ring, lambda d: (iron(d), P.rolled(d, 0.0030, 'TB')), closed=True, free='TB', thick=0.004, share=0.9, fine=0.8)
    spikes = []
    for i in range(9):
        t = 2 * PI * (i + 0.5) / 9
        z = side * math.sin(t) + up * math.cos(t)
        x = unit(np.cross(w, z))
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, np.cross(z, x), z, c + side * a * 1.04 * math.sin(t) + up * b * 1.04 * math.cos(t)
        spikes.append(m)
    f.add('s5', P.dome((0.0080, 0.0080, 0.026), (0, PI * 0.55), power=1.35), iron, closed=True, copies=spikes, share=0.6, fine=0.35, small=True)
    low = c - up * b if up[2] > 0 else c + up * b
    for k in range(5):
        m = at(*(low + np.array([0.003 * k, 0.003 * k, -0.016 - 0.026 * k])), spun(0, 8, 90 * (k % 2)))
        a_ = np.linspace(0, 2 * PI, 13)
        f.add('s5', placed(swept(np.stack([0.0125 * np.sin(a_), 0 * a_, 0.0180 * np.cos(a_)], -1), 0.0036, up=(0, 1, 0)), m), iron, closed=True, share=0.35, fine=0.35, small=True)


def jaw(f, low):
    """A bow of bone that opens around the back of the mouth."""
    line = [(-0.043, -0.650, 0.975), (-0.041, -0.668, 0.945), (-0.031, -0.740, 0.922), (-0.0150, -0.850, 0.912), (0, -0.872, 0.912), (0.0150, -0.850, 0.912), (0.031, -0.740, 0.922), (0.041, -0.668, 0.945), (0.043, -0.650, 0.975)]
    f.add('jaw', placed(swept(line, soft((0, 0.0085), (0.14, 0.0135), (0.30, 0.0120), (0.5, 0.0095), (0.70, 0.0120), (0.86, 0.0135), (1, 0.0085)), flat=1.35, up=(0, 0, 1), tips=(0.02, 0.02)), SKULL), low, closed=True, share=1.0, fine=1.0, name='jaw')


if __name__ == '__main__':
    hound('bare' in sys.argv).write(sys.argv[1], paint='bare' not in sys.argv)
