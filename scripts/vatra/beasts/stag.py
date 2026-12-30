"""The horned hunter: a big red deer with the chest and the arms of a man where its neck would be, and the skull of a stag on top.

python stag.py OUT_DIR [bare]

In metres, x to its left, -y to the front, z up. Withers 1.28 m, antlers 2.95 m. The game knows the same places (animation/breeds/stag.ts).
"""
import math
import sys

import numpy as np

import four
import frame as F
import plates as P
from frame import Body, belly, chain
from plates import PI, at, ball, curve, join, lerp, less, limb, placed, soft, spun, step, swept, unit

FORE = [(0.135, -0.500, 1.005), (0.150, -0.395, 0.735), (0.142, -0.425, 0.435), (0.139, -0.432, 0.120), (0.139, -0.512, 0.012)]
HIND = [(0.120, 0.545, 1.070), (0.158, 0.350, 0.800), (0.134, 0.712, 0.525), (0.130, 0.672, 0.125), (0.130, 0.592, 0.012)]
TORSO = [((0, -0.545, 1.265), 'waist', 0.085), ((0, -0.590, 1.475), 'chest', 0.075), ((0, -0.608, 1.835), 'neck', 0.030), ((0, -0.620, 1.925), 'head', 0.028)]
TAIL = [((0, 0.735, 1.150), 't1'), ((0, 0.800, 1.050), 't2')]
SHOULDER, ELBOW, WRIST, FIST = (0.232, -0.600, 1.755), (0.318, -0.585, 1.452), (0.372, -0.690, 1.190), (0.392, -0.738, 1.110)
JAW = (0, -0.655, 1.945)
BACK = four.Rig([(0.03, 's1'), (0.16, 's2'), (0.28, 's3'), (0.42, 's4')], TORSO,
                {'l2': dict(at=FORE, line=[(0.090, -0.330, 1.190), (0.135, -0.545, 0.930), FORE[1]], reach=(0.060, 0.130), top=(0.860, 1.200), of='s1', wide=(0.055, 0.034, 0.024)),
                 'l4': dict(at=HIND, line=[(0.110, 0.590, 1.060), (0.14, 0.47, 0.94), HIND[1]], reach=(0.105, 0.180), top=(0.930, 1.140), of='s4', wide=(0.070, 0.038, 0.024))}, TAIL, split=0.16, tail_from=0.07)


def arm(p):
    """How far down the arm a place is: 0 on the chest, 3 in the hand."""
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    a, b, c, d = (np.asarray(k, float) for k in (SHOULDER, ELBOW, WRIST, FIST))
    h = unit(unit(b - a) + np.array([1.4, 0, 0.1]))
    k = step(-0.055, 0.055, (q - a) @ h + 0.012) * step(0.16, 0.11, four.near(q, [a, b, c, d]))
    k = k + step(-0.034, 0.034, (q - b) @ unit(unit(b - a) + unit(c - b))) * (k > 0.98)
    return k + step(-0.022, 0.022, (q - c) @ unit(c - b)) * (k > 1.98)


def RIG(p):
    names, a, b, part = BACK(p)
    names = [*names, 'arm_l', 'fore_l', 'hand_l', 'arm_r', 'fore_r', 'hand_r']
    num = {n: i for i, n in enumerate(names)}
    k = np.where((p[..., 2] > 1.02), arm(p), 0)
    for side, s in ((p[..., 0] >= 0, 'l'), (p[..., 0] < 0, 'r')):
        ids = np.array([num['chest'], num['arm_' + s], num['fore_' + s], num['hand_' + s]])
        lo = np.minimum(np.floor(k).astype(int), 2)
        w = side & (k > 0.015)
        a, b, part = np.where(w, ids[lo], a), np.where(w, ids[lo + 1], b), np.where(w, k - lo, part)
    return names, a, b, part


def deer(x):
    # The barrel, deep before and drawn up behind.
    d = ball(x, (0, -0.250, 0.965), (0.178, 0.360, 0.285))
    d = join(d, ball(x, (0, 0.120, 1.020), (0.168, 0.370, 0.225)), 0.12)
    d = join(d, ball(x, (0.025, 0.520, 1.080), (0.135, 0.230, 0.175)), 0.10)
    d = join(d, chain(x, [(0, -0.370, 1.205), (0, -0.150, 1.200), (0, 0.150, 1.180), (0, 0.420, 1.200), (0, 0.690, 1.140)], [0.060, 0.052, 0.050, 0.060, 0.048], 0.05), 0.06)
    d = join(d, limb(x, (0.062, 0.400, 1.200), (0.050, 0.690, 1.135), 0.036, 0.030), 0.04)
    # Breast and keel.
    d = join(d, belly(x, (0.040, -0.600, 1.080), (0.050, -0.380, 0.745), 0.100, 0.6, 0.45), 0.06)
    # Shoulder: the blade with its ridge, the thick muscle behind it.
    d = join(d, belly(x, (0.080, -0.330, 1.230), (0.150, -0.540, 0.900), 0.075, 0.6, 0.55), 0.040)
    d = join(d, limb(x, (0.092, -0.330, 1.215), (0.152, -0.500, 0.960), 0.020, 0.022), 0.024)
    d = join(d, belly(x, (0.110, -0.290, 1.130), (0.152, -0.375, 0.780), 0.078, 0.42, 0.48), 0.040)
    d = join(d, belly(x, (0.140, -0.555, 0.960), (0.152, -0.415, 0.740), 0.060, 0.65, 0.35), 0.034)
    # Foreleg: a short thick forearm, a flat knee, a thin cannon with its tendon.
    d = join(d, ball(x, (0.150, -0.345, 0.775), 0.030), 0.03)
    d = join(d, belly(x, (0.150, -0.410, 0.770), (0.142, -0.428, 0.460), 0.054, 0.44, 0.22, 1.0), 0.030)
    d = join(d, belly(x, (0.150, -0.370, 0.740), (0.142, -0.405, 0.480), 0.030, 0.5, 0.3), 0.02)
    d = join(d, ball(x, (0.142, -0.428, 0.440), (0.032, 0.033, 0.045)), 0.018)
    d = join(d, limb(x, (0.142, -0.428, 0.420), (0.139, -0.436, 0.135), 0.0195, 0.0195), 0.018)
    d = join(d, limb(x, (0.142, -0.398, 0.415), (0.139, -0.408, 0.140), 0.0125, 0.0130), 0.012)
    d = join(d, ball(x, (0.139, -0.428, 0.122), (0.0265, 0.030, 0.029)), 0.014)
    d = join(d, limb(x, (0.139, -0.434, 0.112), (0.139, -0.468, 0.058), 0.0215, 0.0250), 0.014)
    # Thigh and croup.
    d = join(d, belly(x, (0.085, 0.560, 1.130), (0.150, 0.370, 0.830), 0.112, 0.50, 0.42), 0.050)
    d = join(d, belly(x, (0.075, 0.690, 1.090), (0.148, 0.480, 0.800), 0.088, 0.40, 0.42), 0.050)
    d = join(d, belly(x, (0.105, 0.420, 1.110), (0.158, 0.330, 0.830), 0.062, 0.42, 0.55), 0.040)
    d = join(d, ball(x, (0.158, 0.335, 0.808), (0.042, 0.042, 0.052)), 0.030)
    # Shank, tendon, the high heel.
    d = join(d, belly(x, (0.155, 0.360, 0.800), (0.135, 0.690, 0.545), 0.058, 0.44, 0.28, 1.0), 0.030)
    d = join(d, belly(x, (0.150, 0.450, 0.800), (0.137, 0.640, 0.620), 0.046, 0.35, 0.32), 0.026)
    d = join(d, chain(x, [(0.148, 0.560, 0.715), (0.138, 0.670, 0.630), (0.134, 0.745, 0.548)], [0.022, 0.0135, 0.0200], 0.01), 0.020)
    d = join(d, chain(x, [(0.146, 0.540, 0.690), (0.138, 0.645, 0.615), (0.134, 0.715, 0.555)], [0.022, 0.0150, 0.0160], 0.01), 0.018)
    d = join(d, ball(x, (0.134, 0.715, 0.520), (0.030, 0.037, 0.045)), 0.018)
    d = join(d, limb(x, (0.134, 0.712, 0.495), (0.130, 0.672, 0.140), 0.0215, 0.0195), 0.018)
    d = join(d, limb(x, (0.134, 0.742, 0.490), (0.130, 0.700, 0.145), 0.0130, 0.0125), 0.012)
    d = join(d, ball(x, (0.130, 0.678, 0.127), (0.0270, 0.030, 0.029)), 0.014)
    return join(d, limb(x, (0.130, 0.670, 0.115), (0.130, 0.636, 0.058), 0.0215, 0.0250), 0.014)


def man(x, arms=True):
    # Hips that grow out of the shoulders of the deer, a thin waist, ribs under dry skin.
    d = chain(x, [(0, -0.520, 1.180), (0, -0.560, 1.310), (0, -0.585, 1.430)], [0.150, 0.112, 0.100], 0.05)
    d = join(d, belly(x, (0.052, -0.660, 1.190), (0.050, -0.672, 1.500), 0.046, 0.7, 0.5), 0.030)
    d = join(d, ball(x, (0.030, -0.590, 1.590), (0.142, 0.118, 0.190)), 0.050)
    # Breast, collar bones, the broad back.
    d = join(d, belly(x, (0.030, -0.688, 1.640), (0.205, -0.628, 1.725), 0.058, 0.6, 0.35), 0.026)
    d = join(d, limb(x, (0.018, -0.672, 1.775), (0.215, -0.612, 1.812), 0.0165, 0.0165), 0.018)
    d = join(d, belly(x, (0.080, -0.500, 1.480), (0.190, -0.560, 1.745), 0.058, 0.5, 0.65), 0.034)
    d = join(d, belly(x, (0.020, -0.512, 1.700), (0.225, -0.560, 1.780), 0.048, 0.6, 0.4), 0.030)
    d = join(d, limb(x, (0.016, -0.505, 1.460), (0.016, -0.515, 1.720), 0.030, 0.032), 0.03)
    # What fills the space between neck and shoulder.
    d = join(d, chain(x, [(0.030, -0.575, 1.800), (0.120, -0.582, 1.785), (0.200, -0.592, 1.765)], [0.062, 0.054, 0.050], 0.02), 0.030)
    # Neck.
    d = join(d, chain(x, [(0, -0.590, 1.780), (0, -0.612, 1.880), (0, -0.625, 1.960)], [0.066, 0.054, 0.050], 0.02), 0.045)
    d = join(d, belly(x, (0.055, -0.590, 1.930), (0.012, -0.665, 1.790), 0.021, 0.7, 0.5), 0.016)
    d = join(d, belly(x, (0.030, -0.570, 1.930), (0.190, -0.575, 1.800), 0.034, 0.6, 0.3), 0.03)
    if not arms:
        return d
    # Long arms.
    d = join(d, belly(x, (0.200, -0.602, 1.795), (0.268, -0.596, 1.600), 0.069, 0.62, 0.30), 0.034)
    d = join(d, belly(x, (0.236, -0.622, 1.720), (0.314, -0.612, 1.470), 0.045, 0.55, 0.55), 0.022)
    d = join(d, belly(x, (0.240, -0.572, 1.730), (0.318, -0.566, 1.460), 0.044, 0.55, 0.45), 0.022)
    d = join(d, ball(x, (0.318, -0.572, 1.452), 0.034), 0.02)
    d = join(d, belly(x, (0.312, -0.590, 1.475), (0.370, -0.684, 1.205), 0.047, 0.50, 0.26, 1.0), 0.022)
    d = join(d, belly(x, (0.326, -0.580, 1.440), (0.372, -0.672, 1.215), 0.030, 0.5, 0.3), 0.016)
    d = join(d, ball(x, (0.372, -0.690, 1.190), (0.024, 0.030, 0.028)), 0.014)
    # A hand that is closed around something.
    d = join(d, ball(x, (0.384, -0.716, 1.142), (0.024, 0.042, 0.044)), 0.018)
    for i in range(4):
        z = 1.172 - 0.026 * i
        y = -0.728 - 0.006 * i
        d = join(d, chain(x, [(0.402, y - 0.020, z), (0.386, y - 0.050, z - 0.006), (0.356, y - 0.040, z - 0.010), (0.352, y - 0.010, z - 0.008)], [0.0135, 0.0130, 0.0118, 0.0100], 0.003), 0.007)
    return join(d, chain(x, [(0.366, -0.700, 1.165), (0.345, -0.735, 1.170), (0.352, -0.768, 1.158)], [0.0155, 0.0140, 0.0115], 0.004), 0.008)


def stag_(p):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    return join(deer(x), man(x), 0.070)


GROWN = 1.16
NAPE = np.array([0, -0.625, 1.950])
SKULL = at(*NAPE) @ at(size=GROWN) @ at(*-NAPE)


def skull(p):
    return bare_skull((p - NAPE) / GROWN + NAPE) * GROWN


def bare_skull(p):
    """Of a stag, on the neck of a man. It looks a little down."""
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = ball(x, (0, -0.640, 2.010), (0.072, 0.098, 0.072))
    d = join(d, chain(x, [(0, -0.700, 2.005), (0, -0.800, 1.960), (0, -0.935, 1.880)], [0.052, 0.040, 0.026], 0.03), 0.035)
    d = join(d, limb(x, (0.028, -0.760, 1.950), (0.024, -0.900, 1.872), 0.0265, 0.0150), 0.020)
    # Cheek bones and the rims of the eyes.
    d = join(d, limb(x, (0.070, -0.640, 1.985), (0.052, -0.790, 1.945), 0.0130, 0.0130), 0.014)
    ring = [(0.052 + 0.010 * math.cos(t) * 0, -0.700 + 0.032 * math.cos(t), 2.008 + 0.028 * math.sin(t)) for t in np.linspace(0, 2 * PI, 9)]
    d = join(d, chain(x, [(0.060, y, z) for _, y, z in ring], [0.0095] * 9, 0.004), 0.010)
    d = join(d, limb(x, (0.016, -0.690, 2.062), (0.062, -0.655, 2.050), 0.0150, 0.0130), 0.014)
    d = join(d, limb(x, (0.030, -0.600, 2.060), (0.044, -0.592, 2.096), 0.0260, 0.0240), 0.018)
    d = less(d, ball(x, (0.064, -0.700, 2.006), (0.032, 0.024, 0.021)), 0.007)
    d = less(d, ball(x, (0.074, -0.660, 1.955), (0.022, 0.055, 0.016)), 0.012)
    # The long hole of the nose.
    d = less(d, ball(x, (0.007, -0.905, 1.915), (0.0125, 0.058, 0.020)), 0.006)
    under = 1.925 + 0.56 * (x[..., 1] + 0.80)
    mouth = np.maximum(x[..., 2] - np.minimum(under, 1.930) + 0.012, np.maximum(x[..., 1] + 0.655, x[..., 0] - 0.1))
    return less(d, mouth, 0.008)


def charts(p, n):
    y, z = p[:, 1], p[:, 2]
    q = np.stack([np.abs(p[:, 0]), y, z], -1)
    out = np.zeros(len(p), int)
    side = n[:, 0] > 0
    fore, hind = (y < 0.0) & (z < 0.76), (y > 0.0) & ((z < 0.88) & (y < 0.60) & (z < 0.80 + 0.3 * (y - 0.35)) | (z < 0.74))
    out[fore] = 1 + side[fore]
    out[hind] = 3 + side[hind]
    up = (z > 1.30 + 0.12 * (y + 0.55)) & (y < -0.38)
    out[up] = np.where(n[up, 1] < 0, 5, 6)
    k = arm(p)
    out[(k > 0.5) & up | (k > 1.0) & (z > 1.0)] = 0
    a = ((k > 0.5) & up) | ((k > 1.0) & (z > 1.0))
    out[a] = np.where(n[a, 1] * 0.8 + n[a, 0] * 0.6 < 0, 7, 8)
    w = a & (k > 2.4)
    out[w] = np.where(n[w, 0] > 0, 9, 10)
    low = (out == 0) & (n[:, 2] < -0.5)
    out[low] = 11
    return out


def skull_charts(p, n):
    y = p[:, 1]
    out = np.where(n[:, 2] < -0.35, 1, np.where(y > -0.60, 2, 0))
    out[(out == 0) & (y < -0.70) & (n[:, 0] > 0.55)] = 3
    return out


def keep(p):
    q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1)
    k = np.full(len(p), 0.22)
    near = lambda c, a, b: step(b, a, np.sqrt(((q - np.asarray(c)) ** 2).sum(1)))
    for c in (*FORE[1:4], *HIND[1:4]):
        k = np.maximum(k, 0.7 * near(c, 0.05, 0.11))
    k = np.maximum(k, 0.45 * step(1.25, 1.42, q[:, 2]))
    k = np.maximum(k, 0.65 * near(ELBOW, 0.04, 0.09))
    k = np.maximum(k, 1.0 * near((0.38, -0.74, 1.13), 0.05, 0.09))
    k = np.maximum(k, 0.55 * near(SHOULDER, 0.05, 0.14))
    return k


def stag(bare=False):
    f = Body('stag', 2048 if '2k' in sys.argv else 1024, (9400, 1950), seed=307, far=0.45)
    f.quality, f.small = (70, 66, 58), 512 if '2k' in sys.argv else 256
    f.first = ['s1', 's2', 's3', 's4', 'waist', 'chest', 'neck', 'head', 'jaw']
    plain = lambda d: d.lay('bone')
    f.skin(stag_, plain if bare else hide, RIG, (0, -0.86, 0.02), (0.46, 0.80, 2.00), faces=(4700, 1130), size=0.0105, charts=charts, keep=keep, share=1.0)
    f.skin(skull, plain if bare else relic, None, (0, -1.04, 1.79), (0.13, -0.48, 2.20), faces=(1150, 280), size=0.0066, charts=skull_charts, keep=lambda p: np.full(len(p), 0.4), share=1.7, joint='head', key='2')
    antlers(f, plain if bare else antler)
    hooves(f, plain if bare else horn)
    if not bare:
        worn(f)
    spear(f)
    return f


SAP = (0.70, 1.0, 0.20)
FUR = (0.078, 0.050, 0.032)
MOSS = (0.052, 0.068, 0.018)


def grain(d, a, b, size=0.045, deep=0.0055, mask=1.0, seed=0):
    """Bark: long scales with deep furrows between them. a: metres across, b: metres along."""
    q = np.stack([a, b * 0.30, a * 0], -1)
    warp = P.noise(q, 0.09, 401 + seed, 2) * 0.012
    c = P.cells(q + warp[..., None], size, 403 + seed)
    crack = np.exp(-(c / 0.0042) ** 2)
    fine = P.noise(np.stack([a * 7, b * 0.6, a * 0], -1), 0.05, 405 + seed, 3)
    d.h += mask * (-crack * deep + fine * 0.0016 + 0.0030 * np.sqrt(np.clip(c / 0.02, 0, 1)))
    return c, crack, fine


def bark(d, a, b, colour=(0.092, 0.068, 0.048), size=0.045, deep=0.0055, mask=1.0, seed=0):
    c, crack, fine = grain(d, a, b, size, deep, mask, seed)
    d.lay('wood', mask, colour=colour)
    d.lay('wood', mask * step(0.1, 0.8, fine) * 0.55, colour=np.asarray(colour) * 1.9)
    d.lay('wood', mask * step(0.0, 0.7, P.noise(d.at, 0.13, 407 + seed, 3)) * 0.5, colour=np.asarray(colour) * (0.55, 0.50, 0.46))
    d.lay('void', mask * crack * 0.85)
    return c, crack


def mossy(d, much=0.0, mask=1.0, thick=0.004, seed=0):
    """Moss sits on whatever looks up, and in the shade."""
    n = P.noise(d.at, 0.065, 411 + seed, 3)
    k = step(0.42, 0.72, d.n[..., 2] * 0.8 + 0.55 * n + much) * mask
    d.h += k * (thick + 0.0030 * P.noise(d.at, 0.0075, 413, 2) + 0.0022 * P.noise(d.at, 0.018, 415, 2))
    d.lay('moss', k, colour=MOSS)
    d.lay('moss', k * step(0.2, 0.8, P.noise(d.at, 0.03, 417 + seed, 3)) * 0.7, colour=(0.105, 0.112, 0.030))
    # Pale scales of lichen beside it.
    l = step(0.44, 0.58, P.noise(d.at, 0.030, 419 + seed, 2) - 0.25 * (n < 0)) * mask * (1 - k)
    d.lay('bone', l * 0.55, colour=(0.200, 0.215, 0.160), old=0.3)
    return k


def hide(d):
    p = d.at
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    kf, kh = BACK.down('l2', q), BACK.down('l4', q)
    leg = np.maximum(kf * (y < 0.16), kh * (y >= 0.16))
    # Where the deer ends and the wood begins.
    edge = 1.345 + 0.11 * P.noise(p, 0.10, 421, 3) + 0.28 * (y + 0.62)
    man_ = step(-0.035, 0.035, z - edge) * step(-0.36, -0.42, y)
    man_ = np.maximum(man_, step(0.4, 0.8, arm(p)) * (z > 1.0))
    # Fur: along the back, down the legs.
    on = np.where(leg > 0.6, 1.0, 0.0)
    turn = np.arctan2(d.n[..., 0], d.n[..., 1])
    a1, b1 = np.arctan2(p[..., 0], z - 0.98) * 0.20, y * 0.94 - z * 0.42
    a2, b2 = turn * lerp(0.055, 0.028, step(1.0, 2.0, leg)), -z + 0.10 * y
    dark = np.asarray(FUR)
    shade = step(1.02, 1.24, z)[..., None] * -0.38 + 1 - 0.55 * step(0.62, 0.30, z)[..., None]
    tone = dark * shade
    pale = np.exp(-((y - 0.72) / 0.10) ** 2 - ((z - 1.02) / 0.13) ** 2)[..., None]
    tone = lerp(tone, np.array([0.185, 0.140, 0.092]), pale * 0.75)
    ruff = np.exp(-((y + 0.60) / 0.16) ** 2 - ((z - 1.10) / 0.22) ** 2)
    d.lay('hair', colour=dark * 0.7)
    for k, a, b, w, l, h in ((1 - on, a1, b1, 0.0175, 0.062, 0.0062), (on, a2, b2, 0.0085, 0.030, 0.0028)):
        four.fur(d, dark, a + 0.05 * P.noise(p, 0.20, 423, 2), b, w, l, h * (1 + 0.8 * ruff), 31, mask=k * (1 - man_))
    # The colours of the coat over it.
    d.lay('hair', (1 - man_) * 0.62 * step(1.02, 1.26, z), colour=dark * 0.42)
    d.lay('hair', (1 - man_) * 0.70 * step(0.66, 0.34, z), colour=dark * 0.30)
    d.lay('hair', (1 - man_) * 0.70 * pale[..., 0], colour=(0.200, 0.150, 0.100))
    d.lay('hair', (1 - man_) * 0.45 * ruff, colour=(0.120, 0.088, 0.060))
    # Mud on the feet.
    d.lay('leather', step(0.26, 0.05, z + 0.05 * P.noise(p, 0.05, 425, 3)) * 0.75, colour=(0.034, 0.026, 0.019), wear=0.2)
    # Wood where a man should be.
    k = arm(p)
    way = np.clip(k, 0, 1)
    a3 = lerp(np.arctan2(p[..., 0], -(p[..., 1] + 0.56)) * 0.16, turn * 0.045, way)
    c, crack = bark(d, a3, z, (0.100, 0.074, 0.052), 0.050, 0.0070, man_, 0)
    d.lay('wood', man_ * step(1.6, 2.4, k) * 0.7, colour=(0.040, 0.030, 0.023))
    heart = np.sqrt((p[..., 0] / 0.17) ** 2 + ((y + 0.72) / 0.12) ** 2 + ((z - 1.62) / 0.23) ** 2)
    hot = step(1.0, 0.25, heart) * man_
    d.lay('light', np.exp(-(c / (0.0012 + 0.0036 * hot)) ** 2) * hot * step(-0.3, 0.3, P.noise(p, 0.07, 427, 2)), colour=SAP, power=0.95)
    grown = mossy(d, 0.05 * man_, 1 - 0.7 * step(0.7, 0.4, z), 0.0050)
    mossy(d, 0.34, np.exp(-((z - edge) / 0.06) ** 2) * (y < -0.36) * (1 - grown), 0.0060, 3)


def relic(d):
    p = (d.at - NAPE) / GROWN + NAPE
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    d.lay('bone', colour=(0.330, 0.268, 0.180), old=0.9)
    d.h += P.noise(np.stack([p[..., 0] * 4, y, z * 4], -1), 0.045, 431, 3) * 0.0014
    # Seams of the bones, and cracks.
    P.groove(d, np.where((d.n[..., 2] > 0.1) & (y > -0.86), p[..., 0] + 0.0018 * np.sin(y / 0.0032), 9.0), 0.0017, 0.0016)
    c = P.cells(p, 0.062, 433)
    line = np.exp(-(c / 0.0011) ** 2) * step(-0.2, 0.3, P.noise(p, 0.08, 435, 2))
    d.h -= line * 0.0022
    d.lay('void', line * 0.7)
    d.lay('bone', step(0.05, 0.6, P.noise(p, 0.07, 437, 3)) * 0.6, colour=(0.170, 0.128, 0.078), old=1.0)
    d.lay('bone', step(-0.86, -0.93, y) * 0.55, colour=(0.120, 0.088, 0.056), old=1.0)
    pit = np.sqrt(((x - 0.064) / 0.032) ** 2 + ((y + 0.700) / 0.024) ** 2 + ((z - 2.006) / 0.021) ** 2)
    d.lay('void', step(1.25, 1.02, pit))
    d.lay('light', step(1.12, 0.96, pit) * step(0.052, 0.036, x) * 0.6, colour=SAP, power=0.5)
    d.lay('void', step(1.3, 0.95, np.sqrt((x / 0.0125) ** 2 + ((y + 0.905) / 0.058) ** 2 + ((z - 1.915) / 0.020) ** 2)))
    d.lay('leather', step(-0.4, -0.8, d.n[..., 2]) * 0.8 * step(-0.66, -0.70, y), colour=(0.040, 0.026, 0.018))
    mossy(d, -0.02, step(-0.80, -0.66, y), 0.0035, 5)


ANTLER = [(0.051, -0.588, 2.122), (0.112, -0.553, 2.205), (0.250, -0.480, 2.330), (0.385, -0.455, 2.500), (0.440, -0.515, 2.690), (0.400, -0.610, 2.850), (0.345, -0.665, 2.940)]


def antlers(f, dress):
    beam = curve(ANTLER)
    f.add('head', swept(beam, soft((0, 0.0345), (0.05, 0.0290), (0.35, 0.0240), (0.75, 0.0170), (0.95, 0.0075), (1, 0.0020)), up=(0, 1, 0), tips=(0.05, 0.05)), dress, mirror='head', closed=True, share=0.95, fine=4.0)
    f.add('head', placed(P.dome((0.044, 0.044, 0.017), (0, PI)), at(0.053, -0.587, 2.128, spun(0, 32, 0))), dress, mirror='head', closed=True, share=0.6, fine=0.6, small=True)
    tines = [((0.075, -0.580, 2.150), (0.105, -0.720, 2.180), (0.120, -0.840, 2.255), (0.115, -0.900, 2.350), 0.0150, False),
             ((0.145, -0.535, 2.232), (0.205, -0.650, 2.262), (0.245, -0.735, 2.345), (0.250, -0.760, 2.430), 0.0120, True),
             ((0.330, -0.462, 2.420), (0.410, -0.580, 2.440), (0.465, -0.670, 2.520), (0.475, -0.700, 2.610), 0.0130, False),
             ((0.436, -0.505, 2.660), (0.520, -0.480, 2.745), (0.565, -0.500, 2.840), (0.572, -0.530, 2.910), 0.0118, False),
             ((0.425, -0.560, 2.770), (0.440, -0.450, 2.840), (0.425, -0.400, 2.910), (0.400, -0.385, 2.950), 0.0100, True)]
    for a, b, c, d, r, small in tines:
        f.add('head', swept(curve([a, b, c, d]), soft((0, r * 1.45), (0.5, r * 1.05), (0.9, r * 0.45), (1, r * 0.10)), up=(1, 0, 0), tips=(0.03, 0.05)), dress, mirror='head', closed=True, share=0.75, fine=3.0, small=small)


def hooves(f, dress):
    """Two toes, each a half of the hoof, and two small ones above the heel."""
    for leg, (x, y, z) in (('l2d', (0.139, -0.468, 0.060)), ('l4d', (0.130, 0.636, 0.060))):
        for s in (-1, 1):
            def toe(u, v, s=s, x=x, y=y, z=z):
                a = 2 * PI * u
                k = np.clip(v, 0, 1)
                r = lerp(0.0225, 0.0300, k)
                c = np.stack([x + s * lerp(0.0120, 0.0160, k), y - 0.026 * k + 0.004, z + 0.006 - 0.066 * k], -1)
                nose = np.maximum(0, -np.cos(a))
                return c + np.stack([r * 0.58 * np.sin(a) * (1 - 0.35 * nose ** 3), r * np.cos(a) * (1 + 0.62 * nose ** 2 * k), 0 * a + 0.014 * (1 - k) * np.cos(a)], -1)
            f.add(leg, toe, dress, mirror=True, closed=True, share=0.8, fine=2.0, free='B')
        f.add(leg, P.dome((0.0095, 0.0085, 0.024), (0, PI * 0.6), power=2.2), dress, mirror=True, closed=True, copies=[at(x + s * 0.018, y + 0.060, z + 0.045, spun(150, s * 10, 0)) for s in (-1, 1)], share=0.6, fine=0.35, small=True)
    # What is left of the lower jaw.
    line = [(-0.052, -0.665, 1.962), (-0.049, -0.690, 1.912), (-0.030, -0.800, 1.868), (-0.0125, -0.910, 1.826), (0, -0.925, 1.822), (0.0125, -0.910, 1.826), (0.030, -0.800, 1.868), (0.049, -0.690, 1.912), (0.052, -0.665, 1.962)]
    f.add('jaw', placed(swept(line, soft((0, 0.0100), (0.13, 0.0175), (0.30, 0.0130), (0.5, 0.0090), (0.70, 0.0130), (0.87, 0.0175), (1, 0.0100)), flat=1.6, up=(0, 0, 1), tips=(0.02, 0.02)), SKULL), dress, closed=True, share=1.0, fine=1.6)


def antler(d):
    d.lay('bone', colour=(0.150, 0.104, 0.066), old=0.9)
    n = P.noise(np.stack([d.s * 5, d.t * 0.35, d.s * 0], -1), 0.030, 441, 3)
    d.h += n * 0.0022 * (1 - 0.8 * d.v) + 0.0016 * step(0.2, 0.6, P.noise(d.at, 0.012, 443, 2)) * (1 - d.v)
    d.lay('bone', step(0.1, 0.7, n) * 0.6 * (1 - d.v), colour=(0.255, 0.190, 0.125), old=0.5)
    d.lay('bone', step(0.72, 0.98, d.v), colour=(0.480, 0.410, 0.300), old=0.35)
    mossy(d, 0.16 - 0.35 * d.v, 1.0, 0.0030, 7)


def horn(d):
    d.lay('bone', colour=(0.036, 0.030, 0.026), old=0.6)
    d.h += np.sin(d.t / 0.0032 + 2 * P.noise(d.at, 0.04, 311, 2)) * 0.0005
    d.lay('bone', step(0.75, 1.0, d.v) * 0.5, colour=(0.105, 0.088, 0.070), old=0.5)


def slab(size=0.050, deep=0.008, tear=0.022, sides='LRTB', much=0.10, seed=0, colour=(0.085, 0.060, 0.042)):
    """A piece of bark that has grown on it, or was tied there."""
    def dress(d):
        bark(d, d.s + seed, d.t, colour, size, deep, 1.0, 11 + seed)
        P.torn(d, tear, 0.034, 0.12, sides)
        e = d.edge(sides)
        d.lay('wood', step(0.022, 0.004, e - tear * 0.4) * 0.8, colour=np.asarray(colour) * 2.3)
        mossy(d, much, 1.0, 0.0055, 13 + seed)
    return dress


def rug(d):
    """Moss that hangs down at its sides in beards."""
    e = np.minimum(d.l, d.r)
    a, b = (d.t, d.s)
    beard = P.noise(np.stack([a * 9, e * 0.7, a * 0], -1), 0.05, 451, 3)
    low = 1 - step(0.10, 0.28, e)
    d.h += 0.0050 * P.noise(d.at, 0.0085, 413, 2) + 0.0040 * P.noise(d.at, 0.024, 415, 2) + low * beard * 0.006
    d.lay('moss', colour=MOSS)
    d.lay('moss', step(0.1, 0.8, P.noise(d.at, 0.050, 453, 3)) * 0.8, colour=(0.110, 0.116, 0.034))
    d.lay('moss', step(0.0, 0.7, P.noise(d.at, 0.13, 455, 3)) * 0.7, colour=(0.022, 0.030, 0.010))
    d.lay('moss', low * step(0.0, 0.7, beard) * 0.8, colour=(0.120, 0.128, 0.052))
    # Small leaves of last autumn lie on it.
    c = P.cells(d.at, 0.034, 457)
    k = P.noise(d.at, 0.034, 459, 1)
    leaf = step(0.0085, 0.0115, c) * step(0.42, 0.5, k) * (1 - low)
    d.h += leaf * 0.004
    d.lay('leather', leaf, colour=(0.150, 0.058, 0.018), wear=0.6)
    # Its ends are strands.
    q = P.noise(np.stack([a * 1.0, a * 0, a * 0], -1), 0.020, 461, 2)
    d.alpha = np.minimum(d.alpha, step(-0.004, 0.004, e - 0.055 * np.clip(0.75 + q * 1.1, 0.05, 1.6))).astype(F.f32)
    P.torn(d, 0.03, 0.05, 0.16, 'TB')


def beard(f, joint, at_, long, wide, seed, weigh=None, mirror=None, small=False, lean=(0, 0, 0)):
    """A rag of moss that hangs from something."""
    a = np.asarray(at_, float)
    w = np.asarray(lean, float)

    def g(u, v):
        s = (u - 0.5) * wide * (1 - 0.45 * v)
        t = np.clip(v, 0, 1)
        return a + np.stack([s * math.cos(seed) + 0.010 * np.sin(4 * v + seed), s * math.sin(seed) + 0.012 * np.sin(5 * v + 2 * seed), -t * long], -1) + w * (t ** 1.5)[..., None]

    def dress(d):
        n = P.noise(np.stack([d.s * 8, d.t * 0.6, d.s * 0 + seed], -1), 0.05, 471, 3)
        d.lay('moss', colour=(0.062, 0.074, 0.026))
        d.lay('moss', step(0.0, 0.7, n) * 0.7, colour=(0.135, 0.140, 0.062))
        d.lay('moss', step(0.0, 0.7, -n) * 0.7, colour=(0.020, 0.026, 0.010))
        d.h += n * 0.003
        q = P.noise(np.stack([d.s * 1.0, d.s * 0, d.s * 0 + seed], -1), 0.012, 473, 2)
        r = np.minimum(d.l, d.r) / (wide * 0.5)
        d.alpha = np.minimum(d.alpha, step(-0.03, 0.03, (0.62 + 0.42 * q + 0.35 * np.clip(r, 0, 1)) - d.v) * step(0.02, 0.10, r + 0.25 * n * d.v)).astype(F.f32)
    f.add(joint, g, dress, weigh=weigh, mirror=mirror, face=(0, -1, 0), share=0.7, fine=0.8, small=small)


def worn(f):
    side = lambda p: man(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1))
    chest = lambda p: man(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1), False)
    body = lambda p: deer(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1))
    # Eyes, deep in their holes.
    f.add('head', placed(P.dome((0.0125, 0.0125, 0.0125), (0, PI)), SKULL @ at(0.050, -0.701, 2.006)), lambda d: d.lay('light', colour=(0.80, 1.0, 0.32), power=2.6), mirror='head', closed=True, share=0.3, fine=0.45)
    teeth = [SKULL @ at(s * lerp(0.031, 0.024, k), lerp(-0.735, -0.835, k), lerp(1.931, 1.895, k), spun(180 + 20, s * 6, 0)) for s in (-1, 1) for k in np.linspace(0, 1, 6)]
    f.add('head', P.dome((0.0072, 0.0085, 0.0135), (0, PI * 0.55), power=3.0), lambda d: (d.lay('bone', colour=(0.360, 0.290, 0.190), old=0.9), d.lay('bone', step(0.5, 0.9, d.v) * 0.7, colour=(0.120, 0.080, 0.045), old=1.0)), closed=True, copies=teeth, small=True, share=0.5, fine=0.30)
    # Bark on the shoulders, one piece over the other.
    for k, (a, b, off, w) in enumerate((((0.300, -0.592, 1.690), (0.352, -0.588, 1.545), 0.016, 1.55), ((0.232, -0.598, 1.770), (0.330, -0.590, 1.635), 0.030, 1.75), ((0.130, -0.585, 1.780), (0.270, -0.592, 1.725), 0.040, 1.60))):
        lift = lambda u, v, o=off, k=k: o + 0.030 * v ** 1.6 + 0.007 * np.sin(PI * u * 3 + k)
        f.add('arm_l', four.drape(side, [a, b], -w, w, lift, far=0.24, up=(0.5, 0, 0.9)), slab(0.040, 0.0075, 0.018, 'LRB', 0.12 + 0.05 * k, k), weigh=RIG, mirror=True, free='LRTB', thick=0.010, face=(1, 0, 0.6), share=0.9, fine=0.9, small=k == 0)
    # Bark over the breast and the loins.
    with four.group(f, 1):
        f.add('chest', four.drape(chest, [(0, -0.590, 1.750), (0, -0.590, 1.560), (0, -0.585, 1.420)], lambda t: -0.95 + 0.25 * t, lambda t: 0.95 - 0.25 * t, lambda u, v: 0.013 + 0.010 * np.sin(PI * u * 5) ** 2 * v, far=0.3, up=(0, -1, 0)), slab(0.045, 0.008, 0.026, 'LRTB', -0.06, 5, (0.072, 0.052, 0.038)), weigh=RIG, free='LRTB', thick=0.010, face=(0, -1, 0), share=0.9, fine=0.9)
    for s, z, y, w, lean in ((-1, 1.350, -0.60, 0.10, 0.05), (0, 1.335, -0.62, 0.13, 0.0), (1, 1.350, -0.60, 0.11, -0.04)):
        f.add('waist', four.drape(lambda p: np.minimum(chest(p), body(p)), [(0.02 * s, y, z + 0.030), (0.03 * s, y - 0.03, z - 0.120), (0.035 * s, y - 0.01, z - 0.300)], 0.85 * s - 0.50, 0.85 * s + 0.50, lambda u, v, s=s: 0.020 + 0.022 * v + 0.010 * (s == 0), far=0.4, up=(0, -1, 0)), slab(0.036, 0.007, 0.030, 'LRB', 0.02, 7 + s, (0.066, 0.047, 0.034)), weigh=RIG, free='LRB', thick=0.009, face=(0, -1, 0), share=0.75, fine=0.9, small=s == 0)
    # A belt of roots.
    for k, (z, r, ph) in enumerate(((1.392, 0.0125, 0.0), (1.372, 0.0100, 2.1), (1.408, 0.0085, 4.0))):
        t = np.linspace(0, 2 * PI, 25)
        pts = []
        for q in t:
            w = np.array([math.sin(q), -math.cos(q), 0])
            o = np.array([0, -0.578, z + 0.014 * math.sin(3 * q + ph)])
            far = 0.3
            for _ in range(60):
                far -= float(np.clip(chest((o + w * far)[None])[0], -0.004, 0.05)) * 0.8
            pts.append(o + w * (far + 0.014 + 0.004 * math.sin(5 * q + ph)))
        f.add('waist', swept(np.asarray(pts), r, up=(0, 0, 1)), lambda d: (d.lay('wood', colour=(0.052, 0.036, 0.024)), setattr(d, 'h', d.h + P.noise(np.stack([d.s * 5, d.t * 0.5, d.s * 0], -1), 0.03, 90, 3) * 0.0022), mossy(d, 0.05, 1.0, 0.003, 9)), weigh=RIG, closed=True, share=0.6, fine=0.6, small=k > 0)
    # Small bones on strings.
    for k, (x, y, z, l) in enumerate(((0.085, -0.690, 1.375, 0.10), (0.118, -0.655, 1.380, 0.15), (-0.098, -0.680, 1.378, 0.13))):
        f.add('waist', swept([(x, y - 0.012, z), (x, y - 0.026, z - l * 0.5), (x, y - 0.024, z - l)], 0.0028), lambda d: d.lay('leather', colour=(0.040, 0.026, 0.018)), weigh=RIG, closed=True, share=0.3, fine=0.3, small=True)
        f.add('waist', placed(P.dome((0.0100, 0.0085, 0.034), (0, PI), power=1.6), at(x, y - 0.024, z - l - 0.024, spun(0, 12 * k - 10, 0))), lambda d: d.lay('bone', colour=(0.330, 0.268, 0.180), old=0.9), weigh=RIG, closed=True, share=0.5, fine=0.4, small=True)
    # Moss over the back of the deer.
    with four.group(f, 2):
        f.add('s1', four.drape(body, [(0, -0.330, 1.000), (0, -0.050, 1.000), (0, 0.240, 1.010), (0, 0.480, 1.030)], lambda t: -1.42 + 0.30 * np.sin(PI * t * 1.4) ** 2, lambda t: 1.36 - 0.26 * np.sin(PI * t * 1.7 + 0.5) ** 2, lambda u, v: 0.020 + 0.010 * np.sin(2 * PI * v * 4) * (2 * u - 1) ** 2, far=0.5), rug, weigh=RIG, free='LRTB', thick=0.008, face=(0, 0, 1), share=0.85, fine=1.0, rows=7)
    # A mane from the skull to the withers, and a beard down the breast.
    mane = [(0, -0.560, 1.985), (0, -0.530, 1.880), (0, -0.500, 1.720), (0, -0.500, 1.520), (0, -0.470, 1.370), (0, -0.370, 1.285), (0, -0.230, 1.255)]
    high = lambda t: 0.085 + 0.075 * np.sin(PI * np.clip(t * 1.1, 0, 1)) ** 0.8
    look = dict(colour=(0.070, 0.050, 0.036), burnt=(0.024, 0.018, 0.014), every=1.7, up=(0, 1.0, 0.8), back=0.75)
    four.comb(f, mane, high, 'chest', RIG, lean=0.24, seed=11, side=0.016, **look)
    four.comb(f, mane, lambda t: high(t) * 0.9, 'chest', RIG, lean=-0.30, seed=12, side=-0.016, small=True, **look)
    ruff = [(0, -0.690, 1.300), (0, -0.700, 1.180), (0, -0.690, 1.050), (0, -0.640, 0.900), (0, -0.520, 0.760), (0, -0.330, 0.690)]
    look = dict(colour=(0.110, 0.082, 0.056), burnt=(0.040, 0.030, 0.022), every=1.7, up=(0, -1.0, -0.6), back=1.1)
    long = lambda t: 0.050 + 0.085 * np.sin(PI * np.clip(t * 0.9 + 0.1, 0, 1))
    four.comb(f, ruff, long, 's1', RIG, lean=0.35, seed=13, side=0.030, **look)
    four.comb(f, ruff, long, 's1', RIG, lean=-0.35, seed=14, side=-0.030, **look)
    # A short tail.
    f.add('s4', swept([(0, 0.690, 1.160), (0, 0.755, 1.135), (0, 0.800, 1.060), (0, 0.815, 0.950), (0, 0.808, 0.880)], soft((0, 0.034), (0.35, 0.036), (0.75, 0.026), (1, 0.003)), flat=0.62, up=(0, 1, 0.3), tips=(0.05, 0.05)), lambda d: four.fur(d, FUR, d.s, d.t, 0.012, 0.05, 0.005, 33), weigh=RIG, closed=True, share=0.8, fine=0.8, rows=5)
    # Moss hangs from the antlers.
    with four.group(f, 3):
        for k, (a, l, w) in enumerate((((0.205, -0.508, 2.285), 0.30, 0.080), ((0.372, -0.460, 2.470), 0.36, 0.090), ((0.455, -0.655, 2.500), 0.22, 0.060))):
            beard(f, 'head', a, l, w, 0.4 + k, mirror=None, small=k == 2)
        for k, (a, l, w) in enumerate((((-0.300, -0.468, 2.385), 0.33, 0.085), ((-0.435, -0.520, 2.680), 0.40, 0.080), ((-0.118, -0.830, 2.245), 0.16, 0.050))):
            beard(f, 'head', a, l, w, 1.7 + k, mirror=None, small=k == 2)


GRIP = (-0.376, -0.742, 1.130)


def spear(f):
    """Of ash wood, as long as the hunter is high, with a leaf of dark iron."""
    from risen import IRON
    from armoury import plate
    x, y, _ = GRIP
    pole = [(x + 0.004, y, 0.02), (x - 0.005, y + 0.004, 0.70), (x, y, 1.13), (x + 0.006, y - 0.004, 1.70), (x, y, 2.19)]
    f.add('weapon', swept(curve(pole), soft((0, 0.0060), (0.04, 0.0130), (0.12, 0.0175), (0.5, 0.0190), (0.95, 0.0165), (1, 0.0150)), up=(0, 1, 0), tips=(0.02, 0.02)), lambda d: bark(d, d.s, d.t, (0.070, 0.046, 0.030), 0.022, 0.0022, 1.0, 21), closed=True, share=0.75, fine=0.7)
    wrap = lambda d: (d.lay('leather', colour=(0.105, 0.060, 0.034)), setattr(d, 'h', d.h + 0.0022 * np.abs(np.sin((d.t + 0.3 * d.s) / 0.0075))))
    f.add('weapon', swept([(x, y, 0.98), (x, y + 0.001, 1.08), (x, y, 1.17), (x, y, 1.27)], 0.0225, up=(0, 1, 0), tips=(0.03, 0.03)), wrap, closed=True, share=0.6, fine=0.6, small=True)
    f.add('weapon', swept([(x, y, 2.07), (x, y + 0.001, 2.11), (x, y, 2.16), (x, y, 2.215)], 0.0255, up=(0, 1, 0), tips=(0.05, 0.05)), wrap, closed=True, share=0.6, fine=0.6, small=True)

    def leaf(u, v):
        a = 2 * PI * u
        w = np.interp(v, [0, 0.08, 0.30, 0.62, 0.88, 1.0], [0.018, 0.026, 0.066, 0.050, 0.020, 0.001])
        c, s = np.cos(a), np.sin(a)
        # A ridge in the middle, sharp at both sides.
        k = 1 / (np.abs(s) + np.abs(c) + 1e-6)
        return np.stack([x + s * k * w, y + c * k * np.interp(v, [0, 0.1, 1.0], [0.017, 0.0125, 0.002]), 2.16 + 0.46 * v], -1)
    iron = plate(**IRON, roll=0, dent=1.5)
    f.add('weapon', leaf, lambda d: (iron(d), d.lay('steel', step(0.84, 0.97, np.abs(np.sin(2 * PI * d.u))) * 0.9, tone=0.50, polish=0.7, rust=0.1)), closed=True, share=1.1, fine=2.2)
    # Two rags, and a third of moss.
    for k, (dx, dy) in enumerate(((-0.018, 0.010), (0.016, 0.014), (0.0, -0.020))):
        beard(f, 'weapon', (x + dx, y + dy, 2.13), 0.24 + 0.05 * k, 0.050, 0.6 + 1.1 * k, small=k == 2)


if __name__ == '__main__':
    stag('bare' in sys.argv).write(sys.argv[1], paint='bare' not in sys.argv)
