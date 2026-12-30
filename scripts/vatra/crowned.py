"""Masters, built like the heroes.

python scripts/vatra/crowned.py OUT_DIR NAME ...
"""
import math
import sys

import numpy as np

import armoury as A
import garb as G
import plates as P
import risen as R
from armoury import plate, wool
from haunts import claws, lefts, legless, longer, rights
from plates import PI, Figure, Loft, at, ball, cast, curve, join, lerp, limb, on, placed, soft, spun, step, swept

AMBER = (1.0, 0.46, 0.12)
COLD = R.COLD


def ring(r, x=0.0, y=0.0, z=0.0, turn=None, deep=1.0, a0=0.0, a1=2 * PI, n=25):
    """Places on a circle that faces the front."""
    a = np.linspace(a0, a1, n)
    p = np.stack([r * np.sin(a), 0 * a, r * deep * np.cos(a)], -1)
    return (p if turn is None else p @ turn.T) + np.array([x, y, z])


def cog(f, joint, m, r, n, hole=0.32, spokes=3, thick=0.010, dress=None, tooth=0.13, mirror=None, small=False, share=1.0, fine=0.5):
    """A wheel with teeth. They and the holes are cut into the picture, the disc has a rim."""
    def disc(u, v):
        a, q = 2 * PI * u, r * lerp(0.10, 1 + tooth, v)
        return np.stack([q * np.sin(a), 0 * q - thick * 0.5, q * np.cos(a)], -1)

    def cut(d):
        q, a = r * lerp(0.10, 1 + tooth, d.v) / r, 2 * PI * d.u
        (dress or plate(0.30, 0.6, 0.35, tint=(1.0, 0.72, 0.36), roll=0))(d)
        t = np.cos(a * n)
        edge = 1 + tooth * step(-0.15, 0.35, t) - tooth * 0.5
        arm = np.abs(np.mod(a / (2 * PI) * spokes + 0.5, 1) - 0.5) * 2 * PI / spokes * q * r
        hollow = np.minimum(np.minimum(q * r - (hole + 0.10) * r, 0.76 * r - q * r), arm - 0.11 * r)
        d.alpha = np.minimum(d.alpha, np.clip(step(0.02, -0.02, q - edge) * step(0.0012, -0.0012, hollow), 0, 1)).astype(np.float32)
        d.h += 0.0025 * step(0.82, 0.84, q) * step(0.97, 0.95, q) + 0.0030 * step(0.26, 0.24, q)
        d.h -= np.exp(-((q - 0.90) / 0.012) ** 2) * 0.0016
    for s in (1, -1):
        f.add(joint, placed(lambda u, v, s=s: disc(u, v) * np.array([1, s, 1]), m), cut, closed=True, mirror=mirror, small=small or s < 0, share=share, fine=fine, face=tuple(np.asarray(m)[:3, :3] @ np.array([0, -1.0 * s, 0])))


def regent():
    f = Figure('regent', 1536, (17500, 3800), seed=121)
    f.quality, f.small = (77, 73, 68), 256
    k_ua, k_leg = 0.33 / 0.29, 0.50 / 0.455
    lacquer = dict(tone=0.052, polish=0.95, rust=0.10, wear=0.8, dent=0.5)
    brass = dict(tone=0.30, polish=0.62, rust=0.35, tint=(1.0, 0.70, 0.33))
    dark = plate(**lacquer, trim='gold', wide=0.011, sides='', trimmed=dict(tone=0.85))
    plain = plate(**lacquer, roll=0.003)
    metal = plate(**brass, roll=0)

    def filigree(more=None, wide=0.013, pattern='leaves', sides=''):
        return plate(**lacquer, trim='gold', wide=wide, sides=sides, pattern=pattern, trimmed=dict(tone=0.85), more=more)

    def fire(d):
        # Coals in the depth, brightest in the middle.
        q = np.sqrt((d.at[..., 0] / 0.075) ** 2 + ((d.at[..., 2] - 0.150) / 0.090) ** 2) + 0.5 * P.noise(d.at, 0.030, 31, 3)
        d.lay('light', colour=(1.0, 0.36, 0.07), power=0.55)
        d.lay('light', step(0.75, 0.05, q), colour=(1.0, 0.56, 0.20), power=0.95)
        d.lay('void', np.clip(step(0.55, 1.15, q) + 0.75 * step(0.0050, 0.0012, P.cells(d.at, 0.034, 7)), 0, 0.94))

    # ---- the breast: a shell that stands open over the works
    shell = Loft([(-0.075, 0.098, 0.082, 0.084, 2.2), (0.02, 0.128, 0.104, 0.100, 2.25), (0.13, 0.186, 0.138, 0.128, 2.35), (0.23, 0.212, 0.142, 0.138, 2.4), (0.30, 0.196, 0.120, 0.122, 2.35), (0.345, 0.140, 0.094, 0.100, 2.2), (0.385, 0.082, 0.078, 0.080, 2.0)], more=lambda th, z: 0.008 * np.exp(-np.abs(np.abs(th) - PI) / 0.07) * step(0.33, 0.20, z))
    mid, tall = 0.160, 0.112
    gap = lambda z: 0.66 * np.sqrt(np.clip(1 - ((z - mid) / tall) ** 2, 0, None)) + 0.004

    def half(u, v):
        z = lerp(0.340, -0.070 + 0.020 * np.cos(2 * PI * u), v)
        o = gap(z)
        return shell(lerp(o, 2 * PI - o, u), z, 0.004)

    def engraved(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        # Suns and rays cut into the lacquer, and filled with gold.
        r = np.hypot(np.abs(x) - 0.125, z - 0.262)
        a = np.arctan2(np.abs(x) - 0.125, z - 0.262)
        k = np.clip(step(0.0016, 0.0006, np.abs(r - 0.024)) + step(0.12, 0.04, np.abs(np.mod(a / (2 * PI) * 12, 1) - 0.5) * r / 0.012) * step(0.030, 0.032, r) * step(0.052, 0.048, r), 0, 1) * step(-0.02, -0.05, y)
        b = step(0.0016, 0.0006, np.abs(np.mod((z + 0.55 * np.abs(x)) / 0.052, 1) - 0.5) * 0.052) * step(0.0, 0.04, y) * step(0.30, 0.27, z)
        q = np.clip(k + b, 0, 1)
        d.h -= q * 0.0008
        d.lay('gold', q, tone=0.8)
    f.add('chest', half, filigree(engraved, 0.015), free='LRB', thick=0.007, share=1.15, fine=1.35, face=None)
    # The frame of the window.
    a = np.linspace(0, 2 * PI, 33)
    zz = mid + tall * np.cos(a)
    f.add('chest', swept(shell(np.sign(np.sin(a)) * gap(zz) * (np.abs(np.sin(a)) > 1e-6), zz, 0.006), 0.0098, up=(0, 1, 0)), lambda d: (d.lay('gold', tone=0.9), setattr(d, 'h', d.h + 0.0020 * np.sin(d.t / 0.0065 * PI))), closed=True, share=1.0, fine=0.8)
    f.add('chest', placed(P.dome((0.090, 0.050, 0.104), (0, PI)), at(0, -0.018, mid)), fire, closed=True, share=0.5, fine=0.7)
    cog(f, 'chest', at(0.020, -0.096, 0.186, spun(0, 0, 6)), 0.056, 16, dress=metal)
    cog(f, 'chest', at(-0.046, -0.084, 0.112, spun(0, 0, -14)), 0.034, 11, dress=plate(0.34, 0.7, 0.2, roll=0), small=True)
    cog(f, 'chest', at(0.048, -0.082, 0.098, spun(0, 0, 16)), 0.027, 9, dress=metal, small=True)
    cog(f, 'chest', at(-0.040, -0.074, 0.226, spun(0, 0, -12)), 0.025, 9, dress=metal, small=True)
    for x in (-0.030, 0.0, 0.030):
        f.add('chest', swept([(x, -0.052, 0.060), (x * 1.1, -0.066, 0.16), (x, -0.052, 0.262)], 0.0042, up=(1, 0, 0)), metal, closed=True, share=0.6, fine=0.5, small=True)
    # A collar that stands up behind the head.
    fan = lambda u, v: (lambda th: np.stack([(0.105 + 0.075 * v) * np.sin(th), 0.012 - (0.095 + 0.070 * v) * np.cos(th), 0.345 + v * (0.115 * np.sin(np.clip((np.abs(th) - 0.0) / PI, 0, 1) * PI / 2) ** 2 + 0.010 + 0.012 * np.cos(9 * th))], -1))(lerp(PI - 2.0, PI + 2.0, u))
    f.add('chest', fan, filigree(lambda d: P.flutes(d, d.s, 0.040, 0.004), 0.012, None, 'LRT'), free='LRT', thick=0.005, share=1.0, fine=1.0, face=(0, 1, 0))
    for k, (r, z) in enumerate(((0.060, 0.352), (0.054, 0.382), (0.050, 0.410), (0.048, 0.436))):
        f.add('chest', placed(lambda u, v, r=r: (lambda th, q: np.stack([(r + 0.008 * np.cos(q)) * np.sin(th), -(r + 0.008 * np.cos(q)) * np.cos(th), 0.010 * np.sin(q)], -1))(2 * PI * u, 2 * PI * v), at(0, 0.006, z)), metal if k % 2 else plain, closed=True, share=0.6, fine=0.55, small=k == 3)

    # ---- where others have a belly: rings around a rod
    wave = ('waist', lambda p: step(0.03, 0.20, p[..., 2]))
    f.add('hips', swept([(0, 0.026, 0.02), (0, 0.022, 0.12), (0, 0.020, 0.26)], 0.030, up=(1, 0, 0)), plate(0.10, 0.6, 0.3, roll=0, more=lambda d: P.flutes(d, d.t, 0.012, 0.004)), closed=True, second=wave, share=0.6, fine=0.7)
    for i in range(5):
        z, r = 0.082 + 0.027 * i, 0.072 + 0.0045 * abs(i - 1.5)
        f.add('hips', placed(lambda u, v, r=r: (lambda th, q: np.stack([(r * 1.12 + 0.0105 * np.cos(q)) * np.sin(th), -(r * 0.92 + 0.0105 * np.cos(q)) * np.cos(th), 0.0115 * np.sin(q)], -1))(2 * PI * u, 2 * PI * v), at(0, 0.010, z)), metal if i % 2 else plain, closed=True, second=wave, share=0.7, fine=0.6)
    for s in (-1, 1):
        f.add('hips', swept([(s * 0.082, -0.020, 0.040), (s * 0.098, -0.022, 0.12), (s * 0.106, -0.020, 0.215)], soft((0, 0.013), (0.45, 0.013), (0.5, 0.0075), (1, 0.0075)), up=(0, 1, 0)), metal, closed=True, second=wave, share=0.7, fine=0.6)
    pelvis = Loft([(-0.120, 0.090, 0.078, 0.078, 2.2), (-0.06, 0.128, 0.104, 0.106, 2.3), (0.0, 0.140, 0.112, 0.114, 2.3), (0.055, 0.126, 0.104, 0.104, 2.2), (0.070, 0.090, 0.075, 0.075, 2.0)])
    f.add('hips', on(pelvis, PI, 3 * PI, 0.070, -0.120), plain, closed=True, share=0.7, fine=0.8)
    f.add('hips', on(pelvis, PI, 3 * PI, 0.056, 0.004, 0.010), lambda d: (d.lay('gold', tone=0.8), P.border(d, 0.010, 0.0018, 'TB', 'gold', 'braid', tone=0.95), P.flutes(d, d.s, 0.026, 0.003, step(0.012, 0.016, d.edge('TB')))), closed=True, free='TB', thick=0.006, share=1.1, fine=0.9)
    cog(f, 'hips', at(0, -0.168, 0.028), 0.050, 14, dress=metal)
    f.add('hips', placed(P.dome((0.017, 0.012, 0.017), (0, PI)), at(0, -0.176, 0.028)), lambda d: d.lay('light', colour=AMBER, power=0.9), closed=True, share=0.6, fine=0.5)

    # ---- a face without a face
    def head(p):
        t = join(ball(p, (0, 0.012, 0.135), (0.086, 0.106, 0.124)), ball(p, (0, -0.030, 0.050), (0.056, 0.068, 0.090)), 0.05)
        for s in (-1, 1):
            t = -join(-t, -(p @ np.array([s * 0.60, -0.80, 0.0]) - 0.092), 0.022)
        return t

    def mask(d):
        x, y, z = d.at[..., 0], d.at[..., 1], d.at[..., 2]
        seam = y + 0.004 + 0.12 * (z - 0.12)
        front = step(0.003, -0.003, seam)
        plate(**lacquer, roll=0)(d)
        d.lay('gold', front, tone=0.92, wear=0.6)
        d.h += front * 0.0035 - np.exp(-(seam / 0.0022) ** 2) * 0.004
        d.lay('void', np.exp(-(seam / 0.0016) ** 2) * 0.8)
        w = 0.0085 + 0.0135 * np.exp(-((z - 0.140) / 0.026) ** 2)
        slit = np.maximum(np.abs(x) - w * step(0.232, 0.205, z) * step(0.004, 0.030, z), np.abs(z - 0.118) - 0.112)
        d.h -= step(0.003, -0.002, slit) * front * 0.010
        d.h += np.exp(-((slit - 0.004) / 0.0026) ** 2) * front * 0.0022
        d.lay('light', step(0.0004, -0.0016, slit) * front, colour=AMBER, power=1.2)
        # Fine lines run from the slit over the cheeks, like those around the numbers of a clock.
        a = np.arctan2(np.abs(x), z - 0.140)
        r = np.hypot(x, z - 0.140)
        ray = step(0.0011, 0.0005, np.abs(np.mod(a / 0.17, 1) - 0.5) * 0.17 * r) * step(0.048, 0.052, r) * step(0.092, 0.084, r)
        d.h -= (ray + step(0.0012, 0.0005, np.abs(r - 0.046))) * front * step(0.002, 0.006, slit) * 0.0011
        P.dents(d, 0.0008, 0.05, 0.8)
    f.add('head', cast(head, (0, 0.0, 0.115), far=0.24, fine=(240, 220)), mask, closed=True, share=1.45, fine=1.5)
    circle = Loft([(0.186, 0.092, 0.100, 0.112), (0.212, 0.086, 0.094, 0.104)])
    f.add('head', on(circle, PI, 3 * PI, 0.214, 0.184, 0.008), lambda d: (d.lay('gold', tone=0.95), P.border(d, 0.008, 0.0016, 'TB', 'gold', 'teeth')), closed=True, free='TB', thick=0.006, share=1.1, fine=0.8)
    for i in range(9):
        w = (i - 4) / 4
        th = w * 1.75
        h = 0.175 - 0.090 * abs(w) + (0.030 if i % 2 == 0 else -0.020)
        c, s = math.cos(th), math.sin(th)
        b = np.array([0.097 * s, 0.004 - 0.103 * c, 0.205])
        t = b + np.array([0.030 * s, -0.020 * c + 0.055, h])
        f.add('head', swept([b, (b + t) / 2 + np.array([0.016 * s, -0.020 * c, 0]), t], soft((0, 0.0125), (0.5, 0.0095), (1, 0.0008)), flat=0.38, up=(-s, c, 0), tips=(0.01, 0.01)), metal if i % 2 else plain, closed=True, share=0.9, fine=0.6, small=i % 2 == 1)

    # ---- the dial that broke behind it
    C = np.array([0, 0.205, 0.330])
    tilt = spun(-7, 0, 0)
    dial = lambda d: (metal(d), P.flutes(d, d.t, 0.030, 0.0022), d.lay('void', step(0.9, 1.0, np.abs(2 * d.v - 1)) * 0.5))
    for a0, a1 in ((0.52, 4.35), (4.72, 5.55)):
        n = int(14 * (a1 - a0) / 2) + 4
        f.add('chest', swept(ring(0.395, *C, tilt, a0=a0, a1=a1, n=n), 0.0165, flat=0.62, up=(0, 1, 0), tips=(0.004, 0.004)), dial, closed=True, share=0.9, fine=0.8)
        f.add('chest', swept(ring(0.318, *C, tilt, a0=a0 + 0.05, a1=a1 - 0.08, n=n), 0.0075, up=(0, 1, 0), tips=(0.004, 0.004)), metal, closed=True, share=0.7, fine=0.55, small=True)
    teeth, bars = [], []
    for i in range(48):
        a = 2 * PI * i / 48
        ok = 0.56 < a < 4.33 or 4.75 < a < 5.52
        if ok:
            m = np.eye(4)
            m[:3, :3] = tilt @ spun(0, math.degrees(a), 0)
            m[:3, 3] = C + tilt @ np.array([0.418 * math.sin(a), 0, 0.418 * math.cos(a)])
            teeth.append(m)
            if i % 4 == 0:
                b = np.eye(4)
                b[:3, :3] = m[:3, :3]
                b[:3, 3] = C + tilt @ np.array([0.356 * math.sin(a), 0, 0.356 * math.cos(a)])
                bars.append(b)
    f.add('chest', P.dome((0.0125, 0.0105, 0.0200), (0, PI), power=5), metal, closed=True, copies=teeth, share=0.5, fine=0.4, small=True)
    f.add('chest', P.dome((0.0085, 0.0070, 0.0330), (0, PI), power=4), lambda d: (d.lay('gold', tone=0.95)), closed=True, copies=bars, share=0.6, fine=0.4)
    for s in (-1, 1):
        f.add('chest', swept([(s * 0.085, 0.118, 0.250), (s * 0.150, 0.180, 0.290), tuple(C + tilt @ np.array([s * 0.318 * math.sin(1.15), 0, 0.318 * math.cos(1.15)]))], soft((0, 0.013), (1, 0.008)), up=(0, 1, 0)), plain, closed=True, share=0.7, fine=0.6)

    # ---- arms
    A.pauldron(f, filigree(lambda d: P.ridge(d, d.s - d.wide / 2, 0.007, 0.005), 0.012), 3, 1.06, lame=dark, tall=0.0)
    for y, z, l in ((-0.045, 0.092, 0.110), (0.012, 0.104, 0.165), (0.066, 0.092, 0.115)):
        f.add('pad_r', swept([(-0.030, y, z - 0.012), (-0.075, y * 1.15, z + l * 0.45), (-0.092, y * 1.5 + 0.02, z + l)], soft((0, 0.0150), (0.5, 0.0110), (1, 0.0008)), flat=0.36, up=(0, 1, 0), tips=(0.01, 0.01)), metal, closed=True, mirror='pad_l', share=0.9, fine=0.6, small=y != 0.012)
    n = len(f.sheets)
    upper = Loft([(-0.255, 0.034, 0.036, 0.036), (-0.215, 0.041, 0.043, 0.044), (-0.11, 0.050, 0.052, 0.052), (-0.03, 0.050, 0.052, 0.052)])
    f.add('arm_r', on(upper, 0, 2 * PI, -0.02, -0.252), dark, closed=True, free='B', thick=0.004, mirror='arm_l', share=0.9)
    f.add('arm_r', placed(P.dome((0.060, 0.060, 0.060), (0, PI)), at(0, 0, 0)), metal, closed=True, mirror='arm_l', share=0.6, fine=0.6)
    fore = Loft([(-0.245, 0.030, 0.032, 0.032), (-0.16, 0.042, 0.046, 0.044), (-0.075, 0.050, 0.054, 0.050), (-0.040, 0.044, 0.046, 0.046)])
    f.add('fore_r', on(fore, PI, 3 * PI, -0.040, -0.242), filigree(lambda d: P.ridge(d, np.abs(d.s - d.wide / 2), 0.006, 0.004), 0.010), closed=True, free='TB', thick=0.004, mirror='fore_l', share=1.0)
    longer(f, n, k_ua)
    f.add('fore_r', placed(P.dome((0.043, 0.043, 0.043), (0, PI)), at(0, 0, 0)), metal, closed=True, mirror='fore_l', share=0.7, fine=0.65)
    cog(f, 'fore_r', at(-0.046, 0, 0, spun(0, 0, -90)), 0.036, 11, dress=metal, mirror='fore_l', small=True)
    for z, r in ((-0.292, 0.037), (-0.318, 0.040)):
        f.add('fore_r', placed(lambda u, v, r=r: (lambda th, q: np.stack([(r + 0.0075 * np.cos(q)) * np.sin(th), -(r + 0.0075 * np.cos(q)) * np.cos(th), 0.0095 * np.sin(q)], -1))(2 * PI * u, 2 * PI * v), at(0, 0, z)), metal, closed=True, mirror='fore_l', share=0.7, fine=0.55)

    # The hands of a clock.
    def pointer(long, broad):
        prof = soft((0, 0.018), (0.06, 0.013), (0.13, 0.014), (0.19, 0.052 * broad), (0.26, 0.066 * broad), (0.33, 0.052 * broad), (0.40, 0.018), (0.46, 0.020), (0.56, 0.046 * broad), (0.64, 0.050 * broad), (0.80, 0.026 * broad), (1, 0.0008))

        def side(s):
            def g(u, v):
                w = prof(v)
                q = np.interp(u, [0, 0.22, 0.5, 0.78, 1], [0.05, 0.75, 1.0, 0.75, 0.05])
                return np.stack([(u * 2 - 1) * w, s * 0.0095 * q * (1 - 0.55 * v), 0.012 - long * v], -1)
            return g

        def finish(d):
            plate(0.40, 0.85, 0.15, roll=0, dent=0.8)(d)
            x, t = d.at[..., 0], d.v
            e = prof(t) - np.abs(x)
            d.lay('gold', step(0.0095, 0.0080, e) * step(0.50, 0.46, t), tone=0.9)
            # A hole in the round part, as in all old hands, and light along the ridge.
            r = np.hypot(x / broad, (t - 0.262) * long)
            d.alpha = np.minimum(d.alpha, step(0.0395, 0.0410, r)).astype(np.float32)
            d.h += np.exp(-((r - 0.047) / 0.005) ** 2) * 0.0024
            d.lay('gold', step(0.056, 0.053, r), tone=0.95)
            P.groove(d, np.where(t > 0.46, x, 9.0), 0.0050, 0.0022)
            d.lay('light', np.exp(-(x / 0.0026) ** 2) * step(0.47, 0.52, t) * step(0.90, 0.78, t), colour=AMBER, power=0.85)
        for s in (1, -1):
            f.add('hand_r', side(s), finish, face=(0, s, 0), mirror='hand_l', share=1.15, fine=1.0)
        f.add('hand_r', placed(P.dome((0.027, 0.027, 0.027), (0, PI)), at(0, 0, -0.004)), metal, closed=True, mirror='hand_l', share=0.7, fine=0.6)
    n = len(f.sheets)
    pointer(0.74, 0.92)
    rights(f, n)
    n = len(f.sheets)
    pointer(0.56, 1.22)
    lefts(f, n)

    # ---- legs
    n = len(f.sheets)
    thigh = Loft([(-0.40, 0.046, 0.050, 0.048), (-0.30, 0.056, 0.060, 0.058), (-0.14, 0.072, 0.076, 0.074), (-0.03, 0.070, 0.074, 0.074)])
    f.add('thigh_r', on(thigh, PI, 3 * PI, -0.015, -0.395), filigree(lambda d: P.ridge(d, d.s - d.wide / 2, 0.008, 0.005), 0.012), closed=True, free='B', thick=0.005, mirror='thigh_l', share=0.9)
    f.add('thigh_r', placed(P.dome((0.078, 0.078, 0.078), (0, PI)), at(0, 0, 0)), metal, closed=True, mirror='thigh_l', share=0.5, fine=0.6)
    shin = Loft([(-0.425, 0.034, 0.038, 0.036), (-0.30, 0.043, 0.046, 0.052), (-0.15, 0.054, 0.056, 0.070), (-0.06, 0.050, 0.056, 0.056)])
    f.add('shin_r', on(shin, PI, 3 * PI, lambda u: -0.050 + 0.034 * np.exp(-((u - 0.5) / 0.10) ** 2), -0.425), filigree(lambda d: P.ridge(d, d.s - d.wide / 2, 0.007, 0.006), 0.011), closed=True, free='TB', thick=0.005, mirror='shin_l', share=0.95)
    longer(f, n, k_leg)
    f.add('shin_r', placed(P.dome((0.052, 0.052, 0.052), (0, PI)), at(0, 0, 0)), metal, closed=True, mirror='shin_l', share=0.7, fine=0.65)
    A.poleyn(f, dark, 1.0)
    cog(f, 'shin_r', at(-0.056, 0, 0, spun(0, 0, -90)), 0.042, 12, dress=metal, mirror='shin_l', small=True)
    f.add('foot_r', placed(P.dome((0.040, 0.040, 0.040), (0, PI)), at(0, 0, 0)), metal, closed=True, mirror='foot_l', share=0.6, fine=0.6)
    A.sabaton(f, dark, 1.0)
    A.boot(f, plain, 0.98, high=-0.02)

    # ---- cloth
    NIGHT = (0.017, 0.015, 0.018)
    gown = lambda sides, rag=None: wool(NIGHT, fade=0.5, dirty=0.6, low=0.35, rag=rag, more=lambda d: P.border(d, 0.017, 0.0014, sides, 'gold', 'leaves', tone=0.8))
    A.skirt(f, gown('LB'), long=0.98, off=0.012, folds=0.026, waves=7, seed=71, spread=0.070, share=0.8, open_=0.95)
    point = lambda x: 0.14 * (1 - np.abs(x))
    G.strip(f, wool((0.062, 0.016, 0.012), fade=0.5, dirty=0.7, low=0.35, more=lambda d: (P.border(d, 0.015, 0.0014, 'LRB', 'gold', 'leaves', tone=0.85), d.lay('gold', step(0.0022, 0.0010, np.abs(np.hypot(d.at[..., 0], d.at[..., 2] + 0.34) - 0.040)), tone=0.8))), wide=0.150, long=0.74, out=0.150, z=-0.010, seed=6, folds=0.006, end=point)
    A.cloak(f, wool(NIGHT, rag=0.040, fade=0.5, dirty=0.8, low=0.45, more=lambda d: P.border(d, 0.018, 0.0014, 'LR', 'gold', 'leaves', tone=0.8)), half=0.92, long=1.34, waves=8, seed=73, folds=0.040, spread=0.08, top=0.0, share=0.75)
    return f


def scaled(f, n, k):
    """What was added since the sheet n, broader or longer. k: along x, y, z."""
    k = np.asarray(k, float)
    for q in f.sheets[n:]:
        if np.allclose(q.copies[0], np.eye(4)) and len(q.copies) == 1:
            q.f = (lambda g: lambda u, v: g(u, v) * k)(q.f)
        else:
            q.copies = [np.diag([*k, 1.0]) @ m for m in q.copies]
        if q.second:
            q.second = (q.second[0], (lambda h: lambda p: h(p / k))(q.second[1]))
        if q.chain:
            q.chain = ((lambda h: lambda p: h(p / k))(q.chain[0]), q.chain[1])


def cold_fire(mid, size, power=1.0):
    """Fire without warmth: nearly white inside, deep blue where it ends, with dark veins."""
    def dress(d):
        p = (d.at - np.asarray(mid)) / np.asarray(size)
        q = np.sqrt((p * p).sum(-1)) + 0.45 * P.noise(d.at, 0.035, 33, 3)
        d.lay('light', colour=(0.05, 0.22, 0.62), power=0.42 * power)
        d.lay('light', step(1.0, 0.25, q), colour=(0.16, 0.52, 0.92), power=0.75 * power)
        d.lay('light', step(0.55, 0.05, q), colour=(0.55, 0.88, 1.0), power=1.05 * power)
        d.lay('void', np.clip(step(0.85, 1.35, q) + 0.65 * step(0.0045, 0.0010, P.cells(d.at, 0.030, 9)), 0, 0.92))
    return dress


def feather(colour=(0.020, 0.020, 0.027)):
    def dress(d):
        d.lay('hair', colour=colour)
        x = d.s - d.wide / 2
        P.ridge(d, x, 0.0022, 0.0018)
        d.h += 0.0009 * np.sin((np.abs(x) * 0.8 - d.t) / 0.0035 * PI)
        cut = P.noise(np.stack([d.t * 3, np.sign(x) * 4, 0 * x], -1), 0.05, 5, 2)
        d.alpha = np.minimum(d.alpha, step(0.02, -0.02, np.abs(d.u - 0.5) * 2 - 1 + 0.5 * step(0.35, 0.60, cut))).astype(np.float32)
    return dress


def morok():
    f = Figure('morok', 1536, (16000, 3500), seed=131)
    f.quality, f.small = (75, 71, 66), 256
    NIGHT, DEEP = (0.026, 0.026, 0.034), (0.015, 0.015, 0.021)
    bone = G.bony((0.150, 0.128, 0.098), 1.0)
    black = A.horn((0.020, 0.018, 0.018), (0.075, 0.068, 0.062))

    def gown(colour, deep, holes, size=0.07, cold=0.0):
        def dress(d):
            wool(colour, fade=0.8, dirty=0.7, low=0.4, creases=1.6)(d)
            P.torn(d, deep, size, holes)
            if cold:
                d.lay('light', step(0.40, 0.0, d.b / d.long) * cold * step(-0.1, 0.5, P.noise(d.at, 0.10, 83, 3)), colour=(0.16, 0.36, 0.56), power=0.05)
        return dress

    # ---- a gate of ribs, and what burns behind it
    line = curve([(0, 0.080, -0.34), (0, 0.075, -0.13), (0, 0.098, 0.02), (0, 0.112, 0.15), (0, 0.092, 0.28), (0, 0.045, 0.40), (0, 0.020, 0.46)])

    def spine(d):
        bone(d)
        q = np.mod(d.at[..., 2] / 0.046, 1)
        d.h += 0.0060 * (np.abs(q - 0.5) * 2) ** 2
        d.lay('void', np.exp(-((q - 0.5) / 0.12) ** 2) * 0.6)
    f.add('chest', swept(line, soft((0, 0.012), (0.15, 0.030), (0.5, 0.034), (0.8, 0.028), (1, 0.022)), up=(1, 0, 0), tips=(0.02, 0.02)), spine, closed=True, share=0.8, fine=0.8)
    for i in range(8):
        z, r = 0.325 - 0.062 * i, 0.150 + 0.070 * math.sin((i + 1.4) / 9 * PI)
        for s in (-1, 1):
            k = np.linspace(0, 1, 9)
            a = PI - 0.16 - k * 2.50
            q = r * (1 + 0.42 * k ** 2.2)
            pts = np.stack([s * q * np.sin(a), 0.012 - 0.90 * q * np.cos(a) - 0.030 * k, z + 0.012 - 0.110 * k + 0.060 * k * k], -1)
            f.add('chest', swept(pts, soft((0, 0.0150), (0.15, 0.0115), (0.6, 0.0125), (0.85, 0.0090), (1, 0.0008)), flat=1.5, up=(0, 0, 1), tips=(0.02, 0.01)), bone, closed=True, share=0.8, fine=0.7, small=i in (2, 5, 7))
    for s in (-1, 1):
        f.add('chest', swept([(s * 0.020, -0.050, 0.345), (s * 0.11, -0.060, 0.365), (s * 0.23, -0.018, 0.352), (s * 0.325, 0.006, 0.318)], soft((0, 0.0160), (0.2, 0.0110), (0.7, 0.0115), (1, 0.0190)), up=(0, 0, 1), tips=(0.06, 0.06)), bone, closed=True, share=0.7, fine=0.6)
    # The heart has its own joint, for it beats.
    glow = cold_fire((0, 0, 0.02), (0.075, 0.070, 0.12))
    f.add('heart', placed(P.dome((0.066, 0.056, 0.086), (0, PI), power=1.7), at(0, 0, 0)), glow, closed=True, share=0.9, fine=0.9)
    for i, (a, h, w) in enumerate(((0.3, 0.200, 0.028), (1.5, 0.150, 0.024), (2.6, 0.175, 0.026), (3.9, 0.135, 0.022), (5.2, 0.165, 0.025))):
        c, q = math.cos(a), math.sin(a)
        f.add('heart', swept([(0.030 * q, -0.026 * c, 0.010), (0.044 * q, -0.038 * c, 0.070), (0.026 * q + 0.010 * c, -0.022 * c, 0.070 + 0.55 * h), (0.034 * q - 0.012 * c, -0.026 * c, 0.050 + h)], lambda t, w=w: w * soft((0, 0.9), (0.3, 1.0), (0.7, 0.45), (1, 0.03))(t), flat=0.7, up=(c, q, 0), tips=(0.02, 0.01)), glow, closed=True, share=0.7, fine=0.7, small=i > 2)

    # ---- the head: a skull under a tree of horn
    n = len(f.sheets)
    G.skull(f, (0.235, 0.200, 0.150), eyes=COLD, open_=1.7, old=1.0, bright=1.9, share=1.4)
    scaled(f, n, (1.16, 1.16, 1.22))
    beam = curve([(0.050, 0.010, 0.235), (0.120, 0.050, 0.330), (0.245, 0.075, 0.420), (0.330, 0.050, 0.560), (0.345, -0.005, 0.720), (0.300, -0.050, 0.860)])
    f.add('head', swept(beam, soft((0, 0.0300), (0.06, 0.0225), (0.35, 0.0190), (0.75, 0.0120), (1, 0.0008)), up=(0, 1, 0), tips=(0.02, 0.01)), black, closed=True, mirror=None, share=0.9, fine=0.9)
    limbs = ((0.16, (0.030, -0.060, 0.085), (0.020, -0.130, 0.130), 0.0135), (0.36, (0.075, -0.020, 0.090), (0.105, -0.055, 0.205), 0.0135), (0.52, (0.090, 0.020, 0.050), (0.180, 0.010, 0.135), 0.0120), (0.66, (-0.045, 0.030, 0.090), (-0.050, 0.020, 0.190), 0.0110), (0.80, (0.070, 0.010, 0.050), (0.110, -0.010, 0.130), 0.0085))
    for t, b, c, r in limbs:
        p = beam(np.array([t]))[0]
        line = curve([tuple(p), tuple(p + np.array(b)), tuple(p + np.array(c))])
        f.add('head', swept(line, lambda q, r=r: r * soft((0, 1.15), (0.5, 0.75), (1, 0.05))(q), up=(0, 1, 0), tips=(0.02, 0.01)), black, closed=True, share=0.7, fine=0.65, small=t > 0.6)
    # The other side is not the same: horns never are.
    for q in list(f.sheets[-6:]):
        turn = spun(0, 5, -7).T * np.array([-0.97, 1.05, 0.93])
        foot = np.array([0, 0, 0.235])
        f.add('head', (lambda g, turn, foot: lambda u, v: (g(u, v) - foot) @ turn + foot)(q.f, turn, foot), black, closed=True, share=q.share, fine=q.fine, small=q.small)
    # Hair like smoke behind the skull.
    G.mane(f, (0.016, 0.016, 0.022), 0.232, -0.26, half=1.75, wide=0.082, spread=0.066, layers=2, seed=6, rag=0.12)

    # ---- arms longer than any living thing has them
    upper = curve([(0.060, 0.004, 0.012), (0.004, 0, 0.004), (-0.004, 0.004, -0.26), (0, 0, -0.52)])
    f.add('arm_r', swept(upper, lambda t: 0.0170 * soft((0, 1.7), (0.10, 1.9), (0.22, 1.0), (0.80, 1.0), (0.94, 1.9), (1, 1.4))(t), up=(0, 1, 0), tips=(0.04, 0.04)), bone, closed=True, mirror='arm_l', share=0.7, fine=0.7)
    for q, r, y in ((0.018, 0.0135, 0.008), (-0.020, 0.0125, -0.004)):
        f.add('fore_r', swept([(q * 0.5, y, 0.028), (q, y, -0.06), (q * 1.5, 0, -0.28), (q, 0, -0.515)], lambda t, r=r: r * soft((0, 1.6), (0.12, 1.1), (0.6, 0.9), (0.93, 1.5), (1, 1.1))(t), up=(0, 1, 0), tips=(0.04, 0.04)), bone, closed=True, mirror='fore_l', share=0.8, fine=0.7)
    claws(f, bone, nail=(0.030, 0.026, 0.024), big=1.50, long=1.62, bony=True, spread=1.30)
    n = len(f.sheets)
    A.sleeve(f, gown(NIGHT, 0.03, 0.14), off=0.020, folds=0.010, seed=91, end=-0.345)
    longer(f, n, 0.52 / 0.29)
    n = len(f.sheets)
    G.bell_sleeve(f, gown(NIGHT, 0.17, 0.22), a=0.062, b=0.150, long=0.300, folds=0.018, seed=93)
    scaled(f, n, (1.05, 1.05, 1.35))

    # ---- the night it wears
    n = len(f.sheets)
    A.skirt(f, gown(DEEP, 0.26, 0.20, 0.080, 0.8), long=1.20, off=0.010, folds=0.034, waves=6, seed=95, spread=0.12, share=0.7)
    A.skirt(f, gown(NIGHT, 0.34, 0.34, 0.095), long=0.98, off=0.032, folds=0.048, waves=6, seed=95, spread=0.17, share=0.75, open_=0.62)
    legless(f, n)
    A.cloak(f, gown(NIGHT, 0.26, 0.24, 0.095, 0.5), half=1.62, long=1.40, waves=8, seed=97, folds=0.056, spread=0.20, top=0.020, share=0.75)
    scaled(f, n, (1.24, 1.12, 1.0))
    body = Loft([(-0.24, 0.190, 0.135, 0.135, 2.1), (-0.05, 0.215, 0.160, 0.155, 2.2), (0.12, 0.262, 0.175, 0.190, 2.3), (0.26, 0.290, 0.165, 0.195, 2.3), (0.34, 0.240, 0.130, 0.165, 2.2), (0.40, 0.130, 0.100, 0.120, 2.0)])
    f.add('chest', on(body, 0.86, 2 * PI - 0.86, 0.385, -0.225, lambda u, v: 0.010 + 0.010 * v * np.sin(2 * PI * u * 6)), gown(NIGHT, 0.05, 0.10), free='LR', thick=0.012, share=0.9, face=(0, 1, 0))
    # A collar of black feathers over the shoulders.
    rng = np.random.default_rng(23)
    row = []
    for k, (m, z, r, l) in enumerate(((21, 0.375, 0.86, 1.25), (24, 0.392, 0.70, 1.10), (20, 0.410, 0.52, 0.95))):
        for i in range(m):
            th = 0.55 + (2 * PI - 1.10) * (i + 0.5 * (k % 2) + rng.uniform(-0.2, 0.2)) / (m - 0.5)
            s, c = math.sin(th), math.cos(th)
            p = (0.300 * r * s, 0.014 - 0.205 * r * c, z - 0.055 * (1 - r) + 0.018 * abs(s))
            row.append(at(*p, spun(0, 0, math.degrees(th)) @ spun(-(34 + 13 * k + rng.uniform(-9, 9)), rng.uniform(-9, 9), rng.uniform(-12, 12)), l * rng.uniform(0.85, 1.2)))
    leaf = lambda u, v: np.stack([(u - 0.5) * 0.062 * np.sin(np.clip(0.10 + 0.90 * v, 0, 1) * PI) ** 0.62, -0.012 * np.sin(v * PI * 0.9) - 0.010 * (1 - (2 * u - 1) ** 2), -0.185 * v], -1)
    f.add('chest', leaf, feather(), copies=row, face=(0, -1, 0), share=0.75, fine=0.5)
    return f


def warden():
    f = Figure('warden', 1536, (19500, 4000), seed=141)
    f.quality, f.small = (76, 72, 67), 256
    BONE, OLD = (0.500, 0.415, 0.290), (0.300, 0.240, 0.160)
    COAT = (0.040, 0.030, 0.025)
    old = G.bony(OLD, 1.0)

    def coat(deep=0.0, holes=0.0, size=0.06, sides=''):
        def dress(d):
            A.hide(COAT, sew=False, thick=1.6)(d)
            d.h += 0.0030 * P.noise(d.at, 0.075, 17, 3)
            if deep:
                P.torn(d, deep, size, holes)
        return dress
    n = len(f.sheets)
    bone = R.skeleton(f, BONE, 0.9, missing=((4, 1),))
    longer(f, n, 0.33 / 0.29, 'arm_r', 'fore_r')
    longer(f, n, 0.48 / 0.455, 'thigh_r', 'shin_r')
    f.add('chest', placed(P.dome((0.074, 0.050, 0.120), (0, PI)), at(0, 0.004, 0.165)), cold_fire((0, -0.03, 0.18), (0.075, 0.07, 0.125), 0.62), closed=True, share=0.6, fine=1.6)

    # ---- the coat, and the bones of others sewn to it
    vest = Loft([(-0.24, 0.172, 0.128, 0.128, 2.2), (-0.02, 0.182, 0.140, 0.132, 2.25), (0.12, 0.216, 0.156, 0.156, 2.35), (0.26, 0.240, 0.148, 0.164, 2.35), (0.34, 0.200, 0.120, 0.140, 2.2), (0.40, 0.112, 0.092, 0.104, 2.0)])
    f.add('chest', on(vest, 0.52, 2 * PI - 0.52, 0.375, -0.225, lambda u, v: 0.006 + 0.006 * v * np.sin(2 * PI * u * 5)), coat(0.022, 0.0, 0.05), free='LR', thick=0.014, share=0.95, face=(0, 1, 0))
    for i in range(5):
        z = 0.262 - 0.088 * i
        for s in (-1, 1):
            k = np.linspace(0, 1, 7)
            f.add('chest', swept(vest(s * (0.60 + 0.95 * k), z - 0.045 * np.sin(k * 2.2) + 0.012 * (i % 2), 0.022), soft((0, 0.0070), (0.15, 0.0125), (0.7, 0.0120), (1, 0.0040)), flat=1.3, up=(0, 0, 1), tips=(0.03, 0.03)), old, closed=True, share=0.8, fine=0.65, small=i % 2 == 1)
    A.sleeve(f, coat(0.03, 0.0), off=0.018, folds=0.009, seed=51, end=-0.36)
    # The skirt of the coat with rows of small bones, and the cloak with a back of bones on it.
    A.skirt(f, coat(0.075, 0.10, 0.07), long=0.98, off=0.020, folds=0.024, waves=6, seed=53, spread=0.090, share=0.8, open_=0.46)
    top, names = 0.004, ('cloak', 'cloak1', 'cloak2', 'cloak3')
    A.cloak(f, coat(0.11, 0.16, 0.08), half=1.30, long=1.36, waves=6, seed=55, folds=0.030, spread=0.13, top=top, share=0.75)
    hang = (lambda p: np.maximum(0, (top - p[..., 2]) / 0.3 - 0.5), names)
    B = soft((0, 0.120), (0.035, 0.158), (0.09, 0.190), (0.16, 0.202), (0.45, 0.265), (1.3, 0.341))
    out = lambda z: float(B(np.array([-z]))[0]) + 0.052

    def beads(d):
        old(d)
        q = np.mod(d.at[..., 2] / 0.058, 1)
        d.h += 0.0090 * (np.abs(q - 0.5) * 2) ** 2
        d.lay('void', np.exp(-((q - 0.5) / 0.10) ** 2) * 0.6)
    zz = np.linspace(-0.05, -1.10, 12)
    f.add('cloak', swept([(0.006 * math.sin(9 * z), out(z), z) for z in zz], soft((0, 0.030), (0.1, 0.036), (0.7, 0.028), (1, 0.010)), flat=0.62, up=(0, 1, 0), tips=(0.02, 0.02)), beads, closed=True, chain=hang, share=0.8, fine=0.8)
    for i in range(14):
        z = -0.075 - 0.073 * i
        f.add('cloak', swept([(0, out(z) + 0.012, z), (0, out(z) + 0.045, z - 0.012), (0, out(z) + 0.070 - 0.002 * i, z - 0.040)], soft((0, 0.0120), (0.5, 0.0080), (1, 0.0010)), up=(1, 0, 0), tips=(0.02, 0.02)), old, closed=True, chain=hang, share=0.5, fine=0.45, small=True)
    for i, w in enumerate((0.90, 1.00, 0.95, 0.82, 0.62)):
        z = -0.13 - 0.155 * i
        for s in (-1, 1):
            k = np.linspace(0.02, 1, 7)
            a = PI - k * w
            wide = np.interp(-z, [0, 0.16, 0.45, 1.3], [0.115, 0.246, 0.298, 0.365]) + 0.040
            pts = np.stack([s * wide * np.sin(a), 0.012 - (out(z) - 0.012) * np.cos(a), z + 0.030 - 0.150 * k ** 1.6], -1)
            f.add('cloak', swept(pts, soft((0, 0.0170), (0.4, 0.0165), (0.8, 0.0110), (1, 0.0010)), flat=1.35, up=(0, 0, 1), tips=(0.02, 0.01)), old, closed=True, chain=hang, share=0.7, fine=0.65, small=i > 2)
    for i in range(5):
        z = -0.16 - 0.150 * i
        for s in (-1, 1):
            a = np.linspace(0.62 + 0.30 * -z, 1.75, 6)
            pts = A.HIPS(s * a, np.full(6, max(z + A.ROBE, -0.40)), 0.056 + 0.090 * (-z / 0.98) ** 1.2)
            pts[..., 2] = z - 0.030 * np.sin((a - 0.6) * 1.6)
            goes = lambda p: step(0.01, 0.10, np.abs(p[..., 0])) * lerp(1.0, 0.85, step(0.02, 0.12, p[..., 1])) * (step(-0.02, -0.26, p[..., 2]) + step(-0.40, -0.62, p[..., 2]))
            j = 'robe_l' if s > 0 else 'robe_r'
            f.add('robe', swept(pts, soft((0, 0.0060), (0.2, 0.0125), (0.7, 0.0125), (1, 0.0040)), up=(0, 0, 1), tips=(0.03, 0.03)), old, closed=True, chain=(goes, ('robe', j, j.replace('robe', 'hem'))), share=0.6, fine=0.5, small=i % 2 == 1)
    A.belt(f, 'hips', R.THIN, 0.080, 0.040, 0.060, colour=(0.050, 0.028, 0.018), stuff='steel', buckled=False)
    G.skull(f, OLD, m=at(0, -0.176, 0.010, spun(8, 0, 0), 0.62), joint='hips', share=0.8, old=1.0, jaw=False)

    # ---- the heads he took: a collar of them, and two that were not human
    for i, a in enumerate((PI - 1.45, PI - 0.72, PI, PI + 0.72, PI + 1.45)):
        x, y = 0.205 * math.sin(a), 0.010 - 0.150 * math.cos(a)
        G.skull(f, OLD, m=at(x, y, 0.330, spun(0, 0, math.degrees(a)) @ spun(14, 0, 6 * (i % 3 - 1)), 0.62), joint='chest', share=0.6, old=1.0, jaw=False, small=i % 2 == 1)
    for j, s in (('pad_r', -1), ('pad_l', 1)):
        m = at(s * 0.010, -0.020, -0.085, spun(0, 0, s * 48) @ spun(-10, 0, 0), 1.42)
        n = len(f.sheets)
        G.skull(f, BONE, m=m, joint=j, share=1.0, old=0.95, jaw=True, open_=0.8)
        for k, (y, l) in enumerate(((-0.055, 0.17), (0.0, 0.27), (0.060, 0.21))):
            b = np.array([s * 0.055, y, 0.128])
            f.add(j, swept([b, b + np.array([s * 0.075, y * 0.5, 0.35 * l]), b + np.array([s * 0.105, y * 0.9 + 0.015, l])], soft((0, 0.0230), (0.5, 0.0155), (1, 0.0010)), up=(0, 1, 0), tips=(0.02, 0.01)), A.horn((0.200, 0.158, 0.105), (0.050, 0.040, 0.032)), closed=True, share=0.8, fine=0.65, small=k == 0)

    # ---- the head
    n = len(f.sheets)
    G.skull(f, BONE, eyes=COLD, open_=0.9, old=0.9, bright=1.8, share=1.4)
    crown = Loft([(0.150, 0.075, 0.086, 0.110), (0.195, 0.072, 0.080, 0.106)])
    f.add('head', on(crown, PI, 3 * PI, lambda u: 0.192 + 0.006 * np.sin(2 * PI * u * 11), 0.158, 0.007), lambda d: (old(d), P.groove(d, d.t - 0.010, 0.004, 0.002), P.groove(d, d.t - 0.028, 0.004, 0.002)), closed=True, free='TB', thick=0.010, share=1.0, fine=0.8)
    for i in range(11):
        a = 2 * PI * i / 11
        s, c = math.sin(a), math.cos(a)
        h = (0.225 if i in (0,) else 0.165 if i % 2 else 0.115) + 0.012 * math.sin(i * 2.3)
        b = np.array([0.078 * s, 0.010 - 0.096 * c, 0.168])
        f.add('head', swept([b, b + np.array([0.030 * s, -0.030 * c, 0.45 * h]), b + np.array([0.012 * s, -0.012 * c, h])], soft((0, 0.0165), (0.12, 0.0135), (0.5, 0.0105), (0.62, 0.0120), (1, 0.0010)), flat=0.75, up=(-s, c, 0), tips=(0.02, 0.01)), bone if i % 2 else old, closed=True, share=0.9, fine=0.6, small=i % 2 == 0 and i > 0)
    scaled(f, n, (1.12, 1.12, 1.12))

    # ---- arms and legs
    for i in range(5):
        z = -0.050 - 0.054 * i
        f.add('fore_r', swept([(-0.004, 0.012, z), (-0.010, 0.046, z + 0.008), (-0.012, 0.086 - 0.006 * i, z + 0.034)], soft((0, 0.0200), (0.45, 0.0125), (1, 0.0010)), up=(1, 0, 0), tips=(0.02, 0.01)), old, closed=True, mirror='fore_l', share=0.6, fine=0.5, small=i % 2 == 1)
    n = len(f.sheets)
    iron = plate(0.085, 0.45, 0.8, roll=0.004, dent=1.6, rivet=(0.011, 0.040, 0.0032))
    A.greave(f, iron)
    longer(f, n, 0.48 / 0.455)
    A.poleyn(f, iron, 1.0, wing=False)
    A.cuisse(f, coat(0.02), 0.014)

    # ---- the shield: somebody's ribs, bound to the outside of the arm
    n = len(f.sheets)
    for i in range(10):
        z = 0.330 - 0.070 * i
        k = math.sin((i + 0.9) / 10.6 * PI)
        w = 0.080 + 0.205 * k
        for s in (-1, 1):
            a = np.linspace(0.04, 1.72, 8)
            pts = np.stack([s * w * np.sin(a), -0.045 - (0.130 + 0.055 * k) * np.cos(a) + 0.05 * (1 - k), z - 0.050 * np.sin(a) + 0.030 * np.sin(2 * a)], -1)
            f.add('off', swept(pts, soft((0, 0.0165), (0.4, 0.0190), (0.8, 0.0150), (1, 0.0030)), flat=1.3, up=(0, 0, 1), tips=(0.02, 0.02)), bone, closed=True, share=0.8, fine=0.65, small=i % 3 == 1)
    k = lambda z: np.sin(np.clip((0.330 - z) / 0.07 + 0.9, 0.2, 10.4) / 10.6 * PI)
    zz = np.linspace(0.375, -0.375, 12)
    f.add('off', swept(np.stack([0 * zz, -0.050 - (0.130 + 0.055 * k(zz)) + 0.05 * (1 - k(zz)), zz], -1), soft((0, 0.018), (0.1, 0.031), (0.9, 0.027), (1, 0.010)), flat=0.8, up=(1, 0, 0), tips=(0.02, 0.02)), lambda d: (bone(d), setattr(d, 'h', d.h + 0.0080 * (np.abs(np.mod(d.at[..., 2] / 0.062, 1) - 0.5) * 2) ** 2), d.lay('void', np.exp(-((np.mod(d.at[..., 2] / 0.062, 1) - 0.5) / 0.10) ** 2) * 0.55)), closed=True, share=0.8, fine=0.8)

    def skin(u, v):
        x, z = 0.262 * (2 * u - 1), lerp(0.350, -0.350, v)
        r = np.maximum(np.abs(x) / 0.262, np.abs(z) / 0.350)
        q = np.sqrt((x / 0.262) ** 2 + (z / 0.350) ** 2) + 1e-6
        x, z = x * r / q, z * r / q
        return np.stack([x, -0.085 + 0.11 * r * r, z], -1)
    f.add('off', skin, lambda d: (A.hide((0.060, 0.036, 0.022), sew=False, thick=1.8)(d), P.stitches(d, 0.014, 0.022), P.dents(d, 0.004, 0.06, 0.4)), free='LRTB', thick=0.010, face=(0, -1, 0), share=0.7, fine=0.8)

    # He holds the forearm across, and then the spine stands upright.
    for q in f.sheets[n:]:
        q.f = (lambda g: lambda u, v: g(u, v) @ np.array([[0, 0, 1.0], [0, -1.0, 0], [1.0, 0, 0]]))(q.f)
        q.face = None if q.face is None else (0, 1, 0)

    # ---- the sword, split from the thigh of something larger
    mid = curve([(0, 0, 0.055), (0.006, 0, 0.45), (0.012, 0, 0.85), (0.006, 0, 1.20), (-0.045, 0, 1.48)])
    ph = np.random.default_rng(3).uniform(0, 6.28, 6)

    def half(sign):
        def g(u, v):
            t = np.clip(v, 0, 1)
            w = np.interp(t, [0, 0.06, 0.25, 0.60, 0.82, 0.93, 1.0], [0.046, 0.062, 0.074, 0.094, 0.098, 0.066, 0.003])
            side = np.where(u > 0.5, 1.0, -1.0)
            w = w * (1 + 0.055 * np.sin(23 * t + ph[0] + side) + 0.045 * np.sin(41 * t + ph[1] - 2 * side))
            for q, deep, s in ((0.24, 0.020, 1), (0.39, 0.026, -1), (0.55, 0.024, 1), (0.71, 0.030, 1), (0.80, 0.022, -1)):
                w = w - deep * np.exp(-((t - q) / 0.020) ** 2) * (side == s)
            q = np.interp(np.abs(2 * u - 1), [0, 0.30, 0.55, 0.82, 1.0], [0.92, 1.0, 0.78, 0.36, 0.03])
            fat = np.interp(t, [0, 0.1, 0.6, 0.95, 1], [0.030, 0.026, 0.021, 0.012, 0.002])
            return mid(t) + np.array([1.0, 0, 0]) * ((2 * u - 1) * w)[..., None] + np.array([0, 1.0, 0]) * (sign * fat * q)[..., None]
        return g

    def split(d):
        bone(d)
        x = d.at[..., 0] - 0.008 - 0.012 * np.sin(d.at[..., 2] * 17)
        k = step(0.24, 0.34, d.at[..., 2]) * step(1.08, 0.98, d.at[..., 2])
        d.h -= np.exp(-(x / 0.0095) ** 2) * k * 0.0060
        d.lay('light', step(0.0085, 0.0040, np.abs(x)) * k, colour=COLD, power=0.95)
        d.h += 0.0020 * P.noise(d.at * np.array([1, 1, 0.25]), 0.020, 12, 3)
        # Notched all along, and the edges are darker for it.
        e, t = np.minimum(d.s, d.wide - d.s), d.at[..., 2]
        q = np.stack([t, np.where(d.u > 0.5, 1.0, -1.0), 0 * t], -1)
        cut = 0.030 * np.clip(P.noise(q, 0.085, 61, 2) * 1.7 - 0.25, 0, 1) + 0.006 * np.abs(P.noise(q, 0.016, 62, 2))
        d.alpha = np.minimum(d.alpha, step(-0.0010, 0.0010, e - cut)).astype(np.float32)
        d.lay('bone', step(0.024, 0.004, e - cut) * 0.85, colour=(0.170, 0.135, 0.095), old=1.0)
    for s in (1, -1):
        f.add('weapon', half(s), split, face=(0, s, 0), share=1.05, fine=1.0)
    for s in (-1, 1):
        f.add('weapon', swept([(0, 0, 0.040), (s * 0.085, 0, 0.052), (s * 0.150, 0, 0.130), (s * 0.148, 0, 0.225), (s * 0.112, 0, 0.310)], soft((0, 0.026), (0.4, 0.0185), (0.8, 0.0115), (1, 0.0010)), up=(0, 1, 0), tips=(0.02, 0.01)), old, closed=True, share=0.8, fine=0.75)
    f.add('weapon', swept([(0, 0, 0.050), (0, 0, -0.20), (0, 0, -0.460)], soft((0, 0.026), (0.9, 0.0225), (1, 0.018)), up=(0, 1, 0), tips=(0.02, 0.02)), lambda d: (old(d), setattr(d, 'h', d.h + 0.0070 * (np.abs(np.mod(d.at[..., 2] / 0.052, 1) - 0.5) * 2) ** 2), d.lay('void', np.exp(-((np.mod(d.at[..., 2] / 0.052, 1) - 0.5) / 0.10) ** 2) * 0.5)), closed=True, share=0.7, fine=0.7)
    f.add('weapon', placed(P.dome((0.038, 0.033, 0.036), (0, PI)), at(0, 0, -0.475)), old, closed=True, share=0.6, fine=0.6)
    return f


CROWNED = dict(regent=regent, morok=morok, warden=warden)

if __name__ == '__main__':
    out = sys.argv[1]
    for n in sys.argv[2:]:
        CROWNED[n]().write(out)
