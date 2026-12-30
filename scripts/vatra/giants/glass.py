"""Splinters of a dark crystal that hang together around a dim light, in the outline of somebody slender.

python scripts/vatra/giants/glass.py OUT_DIR glass [--form]

Every joint carries a few splinters of its own, and none of them touches those of the next: animation/breeds/glass.ts moves them apart.
"""
import sys

import numpy as np

from clay import PI, P, Giant, at, ball, cast, lefts, rights, splinter, spun, step, swept, write  # noqa: F401

BUILT = dict(hip=0.088, hipz=0.985, thigh=0.475, shin=0.485, waist=0.205, neck=0.355, sh=0.205, shz=0.290, ua=0.310, fa=0.315)
UA = BUILT['ua']
GLOW = (0.34, 0.46, 1.0)


def crystal(seed=0, tone=1.0, near=None, ghost=0.0):
    """Smoky glass: black in the middle, clear and grey-violet where it is thin, bright at its edges. near: (where, how far) the light shines into it."""
    def dress(d):
        g = d.facets
        q = d.at + seed * 0.71
        edge, end = g.rim(d)
        i = np.clip(np.floor(d.u * g.n).astype(int), 0, g.n - 1)
        narrow = (i % 2 == 0) & g.bevel
        d.lay('gem', colour=np.asarray((0.013, 0.014, 0.023)) * tone, power=0.0)
        # Planes inside of it, one behind the other, that send back what little light there is.
        for k, (size, turn, much) in enumerate(((0.085, 2.6, 0.36), (0.034, -3.4, 0.16))):
            a = d.t * 1.0 + turn * d.s + 0.012 * P.noise(q, 0.08, 601 + k, 2)
            w = np.mod(a / size + 0.37 * seed, 1)
            d.lay('gem', np.exp(-w * 5.0) * much * step(-0.3, 0.5, P.noise(q, 0.09, 603 + k, 2)), colour=np.asarray((0.070, 0.082, 0.150)) * tone, power=0.008)
        d.h += 0.0006 * P.noise(q, 0.030, 607, 2)
        # Shells where it has broken: rings around one place.
        rng = np.random.default_rng(600 + seed)
        c = np.array([rng.uniform(0.2, 0.8) * d.wide, rng.uniform(0.2, 0.8) * d.long])
        r = np.hypot(d.s - c[0], d.t - c[1])
        d.h += np.sin(r / 0.0052) * 0.0007 * np.exp(-(r / 0.045) ** 2)
        thin = step(0.10, 0.0, end / max(1e-3, d.long))
        d.lay('gem', thin * 0.6, colour=(0.110, 0.130, 0.230), power=0.02)
        d.lay('gem', np.where(narrow, 0.75, step(0.0034, 0.0006, edge) * 0.55), colour=(0.20, 0.245, 0.38), power=0.035)
        if near is not None:
            v = np.asarray(near[0]) - d.at
            far = np.sqrt((v * v).sum(-1))
            face = np.clip((v * d.n).sum(-1) / np.maximum(far, 1e-3), 0, 1)
            d.lay('light', step(near[1], near[1] * 0.2, far) * (0.15 + 0.85 * face) * 0.75, colour=GLOW, power=0.42, veins=0.4)
        if ghost:
            d.lay('light', step(0.5, 1.0, d.v) * ghost, colour=GLOW, power=0.3)
    return dress


def ember(power=1.3, veins=0.45):
    """A light that is nearly out: it smoulders in threads, dark in between."""
    def dress(d):
        d.lay('gem', colour=(0.020, 0.026, 0.080), power=0.05)
        c = P.cells(d.at * (1, 1, 0.45), 0.020, 21)
        k = 0.5 + 0.5 * P.noise(d.at, 0.035, 611, 2)
        d.lay('light', step(0.0060, 0.0005, c) * (0.45 + 0.55 * k), colour=GLOW, power=power, veins=veins)
        d.lay('light', step(0.0022, 0.0003, c) * k, colour=(0.62, 0.74, 1.0), power=power * 1.5)
        d.lay('light', 0.35 + 0.35 * k, colour=GLOW, power=power * 0.45)
    return dress


def glass():
    f = Giant('glass', 1024, (5200, 1500), BUILT, seed=221, pose=dict(hand_r=(-0.72, -0.08, 1.0), hand_l=(0.72, -0.08, 1.0), foot_r=(-0.22, 0, 0), foot_l=(0.22, 0, 0)), far=0.16)
    f.quality, f.small = (76, 66, 66), 256
    n = [0]

    def put(joint, a, b, wide, thick=0.42, face=(0, -1, 0), mirror=None, near=None, small=False, tone=1.0, sides=5, waist=(0.26, 0.60), share=1.0, bow=0.0, tip=(0.0, 0.0), bevel=0.085):
        n[0] += 1
        q = splinter(f, joint, a, b, wide, None, thick, seed=n[0], n=sides, face=face, waist=waist, bevel=bevel, share=share, small=small, mirror=mirror, bow=bow, tip=tip)
        coat = crystal(n[0], tone, near)
        q.dress = lambda d, q=q: (setattr(d, 'facets', q.facets), coat(d))
        return q

    def flame(joint, m, size, mirror=None, small=False, power=1.2):
        f.add(joint, cast(lambda p: ball(p, m, size) + 0.18 * min(size) * P.noise(p, 0.05, 3, 2), m, far=max(size) * 1.5, fine=(50, 40)), ember(power), closed=True, mirror=mirror, small=small, share=0.8, fine=0.55)

    # The light: strongest in the breast, a thread of it down to the hips and up into the head.
    flame('chest', (0, -0.012, 0.140), (0.046, 0.038, 0.105), power=0.62)
    flame('hips', (0, 0.004, 0.060), (0.018, 0.018, 0.075), small=True, power=0.34)
    flame('head', (0, 0.0, 0.110), (0.026, 0.026, 0.060), power=0.45)
    c, h, l = ((0, 0.004, 0.135), 0.20), ((0, 0.0, 0.110), 0.13), ((0, 0.004, 0.060), 0.15)

    # The head: a long mask that has cracked from top to bottom, and blades that stand up behind it.
    put('head', (-0.010, -0.078, -0.055), (-0.034, -0.052, 0.250), 0.088, 0.36, (-0.45, -1, 0), near=h, waist=(0.34, 0.66), share=1.4)
    put('head', (0.012, -0.074, -0.028), (0.040, -0.050, 0.215), 0.078, 0.36, (0.45, -1, 0), near=h, waist=(0.38, 0.70), share=1.4)
    for s in (-1, 1):
        put('head', (s * 0.052, -0.026, -0.010), (s * 0.092, 0.050, 0.305 + 0.03 * s), 0.074, 0.34, (s, -0.25, 0), near=h, waist=(0.30, 0.55), share=1.2)
        put('head', (s * 0.036, 0.055, 0.020), (s * 0.120, 0.175, 0.330 - 0.05 * s), 0.056, 0.40, (s * 0.7, 1, 0), near=h, small=True)
    put('head', (0.0, 0.060, -0.010), (0.006, 0.150, 0.430), 0.078, 0.34, (0, 1, 0.2), near=h, waist=(0.28, 0.50), share=1.2)
    # Small ones that go round the head.
    put('neck', (-0.055, -0.045, 0.300), (-0.030, -0.052, 0.372), 0.030, 0.6, small=True)
    put('neck', (0.050, -0.030, 0.290), (0.040, -0.036, 0.350), 0.026, 0.6, small=True)
    put('neck', (0.0, 0.045, 0.285), (0.004, 0.058, 0.375), 0.040, 0.5, (0, 1, 0), small=True)

    # The breast: two plates that do not meet, and the light between them. The space of the breast begins 0.205 above the hips.
    put('chest', (-0.040, -0.074, -0.030), (-0.136, -0.074, 0.300), 0.142, 0.30, (-0.28, -1, 0.1), near=c, waist=(0.42, 0.78), share=1.4, sides=6)
    put('chest', (0.046, -0.078, -0.010), (0.140, -0.070, 0.315), 0.130, 0.30, (0.30, -1, 0.1), near=c, waist=(0.44, 0.76), share=1.4, sides=6)
    put('chest', (0.004, -0.088, 0.225), (0.000, -0.066, 0.365), 0.056, 0.38, near=c, small=True)
    for s in (-1, 1):
        put('chest', (s * 0.086, -0.008, -0.060), (s * 0.166, 0.010, 0.215), 0.096, 0.36, (s, -0.1, 0), near=c, waist=(0.45, 0.80))
        put('chest', (s * 0.034, 0.078, -0.030), (s * 0.100, 0.088, 0.300), 0.125, 0.30, (s * 0.3, 1, 0), near=c, waist=(0.40, 0.75), sides=6)
    # Blades that stand out of its back.
    for s, a, b, w in ((-1, (0.070, 0.105, 0.215), (0.330, 0.330, 0.640), 0.092), (1, (0.075, 0.105, 0.225), (0.285, 0.300, 0.700), 0.098), (-1, (0.090, 0.100, 0.120), (0.440, 0.340, 0.350), 0.082), (1, (0.092, 0.100, 0.130), (0.420, 0.330, 0.410), 0.080), (-1, (0.070, 0.095, 0.020), (0.350, 0.300, 0.060), 0.062), (1, (0.070, 0.095, 0.030), (0.340, 0.290, 0.110), 0.062)):
        put('chest', (s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]), w, 0.26, (s * -0.35, 1, 0.5), near=c, waist=(0.24, 0.46), small=a[2] < 0.05, share=0.9)

    # Shoulders: one large and one small. In the space of the pads x points away from the breast on the left.
    put('pad_r', (0.050, 0.004, 0.020), (-0.215, -0.012, 0.115), 0.175, 0.36, (-0.2, -0.3, 1), waist=(0.34, 0.60), share=1.2, sides=6)
    put('pad_r', (0.030, 0.045, 0.040), (-0.090, 0.110, 0.180), 0.076, 0.36, (-0.4, 0.6, 1), small=True)
    put('pad_l', (-0.045, 0.0, 0.020), (0.180, -0.010, 0.085), 0.145, 0.38, (0.2, -0.3, 1), waist=(0.34, 0.60), share=1.1)
    for m, s in (('r', -1), ('l', 1)):
        arm, fore, sleeve, hand = f'arm_{m}', f'fore_{m}', f'sleeve_{m}', f'hand_{m}'
        put(arm, (s * 0.016, -0.018, -0.028), (s * 0.010, -0.014, -0.300), 0.092, 0.50, (s * 0.5, -1, 0), waist=(0.28, 0.55))
        put(arm, (s * -0.014, 0.024, -0.050), (s * -0.004, 0.022, -0.270), 0.066, 0.55, (s * -0.4, 1, 0), waist=(0.3, 0.6), small=True)
        # A blade along the forearm that goes on past the elbow.
        put(fore, (s * 0.018, 0.030, 0.150 if s < 0 else 0.095), (s * 0.006, 0.010, -0.305), 0.086, 0.36, (s * 0.8, 1, 0), waist=(0.42, 0.66), share=1.1)
        put(fore, (s * -0.012, -0.024, -0.030), (s * -0.004, -0.018, -0.285), 0.066, 0.55, (s * -0.4, -1, 0), waist=(0.25, 0.55))
        put(sleeve, (s * 0.034, -0.030, -UA - 0.050), (s * 0.030, -0.020, -UA - 0.200), 0.032, 0.5, (s, -0.5, 0), small=True)
        # Long fingers, and nothing that holds them.
        for i, (x, y, long, w) in enumerate(((-0.032, -0.004, 0.180, 0.028), (-0.011, 0.004, 0.230, 0.030), (0.011, 0.003, 0.212, 0.028), (0.031, -0.006, 0.168, 0.026))):
            put(hand, (x * 0.9, y, -0.030), (x * 1.55, y - 0.030, -0.030 - long), w, 0.62, (0, 1, 0), sides=4, waist=(0.22, 0.45), small=i == 3, share=0.9, bevel=0.0)
        put(hand, (s * 0.040, -0.020, -0.010), (s * 0.072, -0.060, -0.125), 0.024, 0.62, (s, 0, 0), sides=4, small=True, bevel=0.0)
        put(hand, (0.0, 0.010, 0.030), (0.0, 0.004, -0.070), 0.058, 0.36, (0, 1, 0))

    # The waist is hardly there.
    for i in range(5):
        a = 2 * PI * (i + 0.35) / 5
        d = np.array([np.sin(a), -np.cos(a), 0])
        put('waist', d * 0.050 + (0, 0, 0.095 + 0.01 * (i % 2)), d * 0.066 + (0, 0, 0.205 + 0.016 * (i % 3)), 0.040, 0.45, d, near=l, small=i in (1, 3))
    for s in (-1, 1):
        put('hips', (s * 0.030, -0.052, -0.130), (s * 0.086, -0.058, 0.095), 0.098, 0.34, (s * 0.5, -1, 0), near=l, waist=(0.45, 0.76))
        put('hips', (s * 0.072, 0.036, -0.110), (s * 0.104, 0.030, 0.100), 0.092, 0.36, (s, 0.6, 0), near=l, waist=(0.4, 0.7))
    put('hips', (0, 0.070, -0.120), (0, 0.062, 0.090), 0.074, 0.40, (0, 1, 0), near=l, small=True)
    # What would be the tails of a coat. The robe begins 0.10 over the hips.
    for x, y, w, long, lean in ((-0.120, 0.070, 0.085, 0.62, -0.07), (-0.050, 0.115, 0.090, 0.76, -0.03), (0.052, 0.112, 0.086, 0.68, 0.03), (0.122, 0.066, 0.080, 0.54, 0.08), (-0.150, 0.000, 0.062, 0.42, -0.07), (0.150, -0.004, 0.062, 0.46, 0.06)):
        put('robe', (x + lean, y + 0.090, -0.085 - long), (x, y, -0.060), w, 0.28, (x * 4, y * 8 + 0.1, 0), waist=(0.52, 0.82), small=abs(x) > 0.14, share=0.9)

    for m, s in (('r', -1), ('l', 1)):
        thigh, knee, shin, foot = f'thigh_{m}', f'knee_{m}', f'shin_{m}', f'foot_{m}'
        put(thigh, (s * 0.012, -0.030, -0.455), (s * 0.018, -0.024, 0.020), 0.104, 0.42, (s * 0.35, -1, 0), waist=(0.40, 0.74))
        put(thigh, (s * -0.004, 0.034, -0.420), (s * -0.010, 0.032, -0.010), 0.086, 0.46, (s * -0.3, 1, 0), waist=(0.42, 0.72))
        put(thigh, (s * 0.048, 0.006, -0.300), (s * 0.054, 0.008, -0.060), 0.042, 0.5, (s, 0, 0), small=True)
        put(knee, (s * 0.002, -0.044, -0.590), (s * 0.004, -0.058, -0.350), 0.078, 0.42, waist=(0.4, 0.66))
        put(shin, (s * 0.000, -0.012, -0.465), (s * 0.002, -0.036, -0.005), 0.078, 0.44, waist=(0.52, 0.80))
        put(shin, (s * 0.002, 0.020, -0.450), (s * 0.004, 0.050, 0.030), 0.088, 0.40, (0, 1, 0), waist=(0.50, 0.76))
        put(shin, (s * 0.034, 0.010, -0.330), (s * 0.044, 0.014, -0.110), 0.030, 0.5, (s, 0, 0), small=True)
        # It stands on points.
        put(foot, (s * 0.002, -0.150, -0.086), (0.0, 0.020, 0.040), 0.066, 0.42, (0, -0.6, 1), waist=(0.44, 0.74))
        put(foot, (0.0, 0.060, -0.080), (0.0, 0.026, 0.025), 0.030, 0.6, (0, 1, 0.3), small=True)
    return f


if __name__ == '__main__':
    write({'glass': glass}, sys.argv[1:])
