"""What the heroes hold: a basic one, one for each of the two paths, and one for those who have gone far. Models of their own.

python scripts/vatra/arms.py OUT_DIR NAME ...      warrior-arm, warrior-arm-titan, warrior-arm-forgemaster, warrior-arm-high ...

A weapon lies along +z, the right hand holds it at 0. A bow stands in the left hand, its string towards +y.
"""
import math
import sys

import numpy as np

import armoury as A
import plates as P
from armoury import hide, plate, shining
from plates import PI, Figure, Loft, at, curve, lerp, placed, ribbon, soft, spun, step, swept, unit

AMBER, FIRE, HEAT = (1.0, 0.50, 0.14), (1.0, 0.24, 0.03), (1.0, 0.66, 0.30)


def figure(name, faces=(5200, 1100), side=768, seed=1):
    f = Figure(name, side, faces, dict(pose={}, far=0.16), seed)
    f.quality, f.small = (74, 72, 66), 256
    return f


def veins(d, colour, power=0.95, size=0.075, wide=0.0024, deep=0.004, where=1.0, seed=0, whole=0.5):
    """Cracks that glow from within, all of them hang together. whole: how much of the thing has none."""
    e = P.cells(d.at + 0.37 * seed, size, 1)
    k = P.noise(d.at + seed, size * 1.7, 401, 3)
    # They open and close along their way, and end somewhere.
    w = wide * np.clip(0.75 + 1.9 * (k - whole + 0.5), 0, 1.7)
    hot = step(w + 0.0005, w * 0.30, e) * step(0.12, 0.6, w / wide) * where
    near = step(w * 3 + 0.004, w, e) * step(0.12, 0.8, w / wide) * where
    d.h -= hot * deep + near * deep * 0.25
    c = np.asarray(colour, float)
    d.lay('steel', near * 0.6, tone=0.05, rust=0, polish=0.2)
    d.lay('light', np.clip(near * 0.12 + hot, 0, 1), colour=c * (1, 0.8, 0.7) if c[0] >= c[2] else c, power=0.5 * power)
    d.lay('light', step(w * 0.35, 0, e) * hot, colour=np.clip(c + 0.10, 0, 1), power=power)


def heart(colour, power=1.0, pale=0.25):
    """Something that burns: dark skin, deep colour, and a few places where one looks into it."""
    c = np.asarray(colour, float)

    def dress(d):
        n = P.noise(d.at + 1.7, 0.040, 77, 3)
        d.lay('light', colour=c * (0.55, 0.42, 0.40) if c[0] >= c[2] else c * (0.40, 0.45, 0.60), power=power * 0.55)
        d.lay('light', step(-0.25, 0.45, n), colour=c, power=power * 0.95)
        d.lay('light', step(0.35, 0.75, n) * 0.8, colour=lerp(c, 1.0, pale), power=power * 1.3)
        d.h += n * 0.0016
    return dress


def crystal(f, base, tip, r, colour, power=0.5, joint='weapon', sides=6, small=False, copies=None):
    """Six sides and a point, clear and lit from within."""
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    k = curve([base, (base + tip) / 2, tip])
    c = np.asarray(colour, float)

    def g(u, v):
        t = np.clip(v, 0, 1)
        p = swept(k, lambda t: r * np.interp(t, [0, 0.04, 0.62, 0.97, 1], [0.15, 0.72, 1.0, 0.06, 0.004]), up=(0.31, 0.94, 0.1))(u, v)
        m = k(t)
        a = np.abs(np.mod(np.mod(u, 1) * sides, 1) - 0.5) * 2
        return m + (p - m) * (np.cos(PI / sides) / np.cos((a - 0) * PI / sides * 0.98))[..., None]

    def dress(d):
        d.lay('gem', colour=c * 0.55, power=power * 0.30)
        d.lay('light', step(0.55, 0.9, d.v) * 0.5 + 0.4 * step(0.0014, 0.0003, P.cells(d.at, r * 1.1, 2)), colour=lerp(c, 1, 0.25), power=power)
        q = np.abs(np.mod(d.u * sides, 1) - 0.0)
        d.lay('light', step(0.05, 0.0, np.minimum(q, 1 - q)) * 0.6, colour=lerp(c, 1, 0.5), power=power * 0.7)
    f.add(joint, g, dress, closed=True, small=small, fine=1.2, copies=copies)


def grip(f, z0, z1, r=0.0205, joint='weapon', colour=(0.055, 0.030, 0.019), turns=14, flat=1.0, line=None):
    """A handle wound with a strap."""
    def wound(d):
        d.lay('leather', colour=colour)
        P.grain(d)
        q = np.mod(d.v * turns + d.u, 1)
        d.h += (np.sin(q * PI) ** 0.5) * 0.0022 - step(0.06, 0.0, np.minimum(q, 1 - q)) * 0.0010
    path = line or [(0, 0, z1), (0, 0, z0)]
    f.add(joint, swept(path, r, flat=flat, up=(0, 1, 0)), wound, closed=True, share=1.0)


def shaft(f, z0, z1, r=0.0195, joint='weapon', stuff='wood', line=None, radius=None, colour=(0.075, 0.042, 0.024), more=None, share=0.8, up=(0, 1, 0)):
    def dress(d):
        if stuff == 'wood':
            d.lay('wood', colour=colour)
            d.h += P.noise(np.stack([d.s * 8, d.t * 0.6, d.s * 0], -1), 0.05, 90, 3) * 0.0012
        else:
            d.lay(stuff, **({'tone': 0.10, 'polish': 0.5} if stuff == 'steel' else {}))
            P.pitted(d)
        if more:
            more(d)
    f.add(joint, swept(line or [(0, 0, z1), (0, 0, z0)], radius or r, up=up), dress, closed=True, share=share)


def ring(f, z, r, high=0.018, stuff='gold', joint='weapon', bulge=0.006, more=None, m=None, x=0.0, y=0.0, **kw):
    """A ferrule."""
    prof = [(r * 0.9, high / 2 + 0.001), (r + bulge * 0.4, high / 2), (r + bulge, high * 0.2), (r + bulge, -high * 0.2), (r + bulge * 0.4, -high / 2), (r * 0.9, -high / 2 - 0.001)]

    def dress(d):
        d.lay(stuff, **kw)
        P.groove(d, d.t - d.long * 0.5, 0.0014, 0.0012)
        if more:
            more(d)
    f.add(joint, P.turned(prof, place=(x, y, z)), dress, closed=True, copies=[m] if m is not None else None, share=1.0, fine=0.8)


def knob(f, z, size, stuff='gold', joint='weapon', x=0.0, y=0.0, turn=None, more=None, small=False, **kw):
    s = np.broadcast_to(np.asarray(size, float), 3)
    f.add(joint, placed(P.dome(tuple(s), (0, PI)), at(x, y, z, turn)), lambda d: (d.lay(stuff, **kw), P.pitted(d) if stuff == 'steel' else None, more(d) if more else None), closed=True, share=0.9, fine=0.8, small=small)


def spike(f, base, tip, r, stuff='steel', joint='weapon', sides=4, more=None, bend=None, small=False, tone=0.16):
    """A thorn with flat sides."""
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    pts = [base, (base + tip) / 2 + (np.asarray(bend, float) if bend is not None else 0), tip]
    k = curve(pts)

    def g(u, v):
        p = swept(k, lambda t: r * (1 - t) ** 0.85 + 0.0004, up=(0.31, 0.94, 0.1))(u, v)
        c = k(np.clip(v, 0, 1))
        a = np.mod(u, 1) * sides
        q = np.abs(np.mod(a, 1) - 0.5) * 2
        return c + (p - c) * (0.74 + 0.26 * q)[..., None]
    f.add(joint, g, lambda d: (d.lay(stuff, **({'tone': tone, 'polish': 0.6} if stuff == 'steel' else {})), P.pitted(d), more(d) if more else None), closed=True, small=small)


def slab(f, half, m, dress, bevel=0.014, joint='weapon', share=1.0, fine=1.0, dent=0.0, taper=(1, 1)):
    """A block out of six plates with broken edges. half: (x, y, z); taper: how much smaller it is at its lower and its upper end."""
    hx, hy, hz = half
    b = bevel
    sides = [((1, 0, 0), (0, 1, 0), (0, 0, 1), hx, hy, hz), ((-1, 0, 0), (0, -1, 0), (0, 0, 1), hx, hy, hz), ((0, 1, 0), (-1, 0, 0), (0, 0, 1), hy, hx, hz), ((0, -1, 0), (1, 0, 0), (0, 0, 1), hy, hx, hz), ((0, 0, 1), (1, 0, 0), (0, 1, 0), hz, hx, hy), ((0, 0, -1), (-1, 0, 0), (0, 1, 0), hz, hx, hy)]
    for n, a, c, dn, da, dc in sides:
        n, a, c = (np.asarray(q, float) for q in (n, a, c))

        def g(u, v, n=n, a=a, c=c, dn=dn, da=da, dc=dc):
            x, y = (2 * u - 1), (1 - 2 * v)
            px, py = x * da, y * dc
            # Within the bevel the plate bends down half of the way to its neighbour.
            ex, ey = np.clip((np.abs(px) - (da - b)) / b, 0, 1), np.clip((np.abs(py) - (dc - b)) / b, 0, 1)
            px, py = np.sign(px) * (np.abs(px) - 0.42 * b * ex * ex), np.sign(py) * (np.abs(py) - 0.42 * b * ey * ey)
            down = 0.42 * b * (1 - (1 - np.maximum(ex, ey)) ** 2) + 0.12 * b * ex * ey
            p = n * (dn - down)[..., None] + a * px[..., None] + c * py[..., None]
            k = lerp(taper[0], taper[1], (p[..., 2] / hz + 1) / 2)
            return P.moved(m, p * np.stack([k, k, np.ones_like(k)], -1))
        f.add(joint, g, dress, free='', face=m[:3, :3] @ n, share=share, fine=fine)


def leafblade(f, line, wide, thick, dress, joint='weapon', side=(0, 1, 0), share=1.2, fine=1.2, lift=0.0, edge=1.0):
    """A blade along a line of (x, y, z), `wide(t)`: (from its back to the line, from the line to its edge), sharpened. side: across it."""
    k = curve(line)
    side = np.asarray(side, float)

    def g(sign):
        def h(u, v):
            t = np.clip(v, 0, 1)
            p = k(t)
            d = unit(k(np.clip(t + 0.004, 0, 1)) - k(np.clip(t - 0.004, 0, 1)))
            x = unit(np.cross(d, side))
            a, b = wide(t)
            w = lerp(-a, b, u)
            # Thick at the back, a hollow, then the edge.
            q = np.interp(u, [0, 0.05, 0.30, 0.55, 0.80, 1.0], [0.55, 1.0, 0.95, 0.70, 0.50, 0.03])
            return p + x * w[..., None] + side * (sign * thick * q * np.minimum(1, 0.2 + (a + b) / 0.05))[..., None]
        return h
    for s in (1, -1):
        f.add(joint, g(s), dress, free='', face=side * s, share=share, fine=fine)


# ---------------------------------------------------------------- the hammers of the warrior

def maul(name):
    look = name.split('-')[-1]
    f = figure(name, (6400, 1300), seed=5)
    top = 0.80
    across = spun(0, 90, 0)
    gold = dict(titan=0.9, forgemaster=0.6, high=1.15).get(look, 0.9)
    dark = dict(tone=0.115, polish=0.42, rust=0.22)

    def iron(colour, power, wide=0.0024, where=None):
        def dress(d):
            d.lay('steel', **dark)
            P.pitted(d, 2.2)
            P.dents(d, 0.003, 0.05, 1.0)
            e = np.minimum.reduce([d.s, d.wide - d.s, d.t, d.long - d.t])
            veins(d, colour, power, 0.120, wide, 0.004, step(0.012, 0.028, e) if where is None else where(d))
            P.groove(d, e - 0.020, 0.0016, 0.0014)
        return dress

    def bandage(d):
        d.lay('gold', tone=gold)
        P.border(d, 0.005, 0.0012, 'TB', 'gold', None, tone=gold)
        d.h += P.PATTERNS['braid'](d.s, d.t - d.long / 2, 0.026) * 0.0016
        P.rivets(d, 0.0045, 0.03, 0.0030, 'TB', 'gold', tone=gold)

    def head(hx, hy, hz, face=1.0, colour=AMBER, power=0.8, wide=0.0024):
        """A heavy middle and two faces that stand out."""
        slab(f, (hx * 0.45, hy * 0.80, hz * 0.80), at(0, 0, top), iron(colour, power, wide), 0.012)
        for s in (-1, 1):
            slab(f, (hx * 0.30, hy, hz), at(s * hx * 0.70, 0, top), iron(colour, power * 0.8, wide * 0.9), 0.026)
            b = np.array([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0]], float) * (hy + 0.0045, hz + 0.0045)
            b = b * 0.985
            line = [(s * hx * 0.63, y * (0.94 if abs(y) > 0 and abs(z) > 0 else 1), z * (0.94 if abs(y) > 0 and abs(z) > 0 else 1) + top) for y, z in b]
            f.add('weapon', ribbon(line, 0.034, lambda p, t: unit(p * (0, 1, 1) - np.array([0, 0, top]))), bandage, free='LR', thick=0.006, into=0.006, share=1.1, fine=1.4)

    if look == 'forgemaster':
        # An anvil on a shaft: a flat face, a horn, a waist, all of it hot from the fire.
        glow_ = iron(FIRE, 1.0, 0.0036)
        slab(f, (0.150, 0.110, 0.070), at(-0.055, 0, top + 0.055), glow_, 0.018)
        slab(f, (0.085, 0.082, 0.050), at(-0.030, 0, top - 0.055), iron(FIRE, 0.9, 0.003), 0.016)
        slab(f, (0.130, 0.105, 0.030), at(-0.030, 0, top - 0.125), iron(FIRE, 0.8, 0.0026), 0.014)
        f.add('weapon', swept([(0.085, 0, top + 0.055), (0.16, 0, top + 0.060), (0.235, 0, top + 0.074), (0.305, 0, top + 0.098)], soft((0, 0.066), (0.35, 0.056), (0.75, 0.032), (1, 0.001)), flat=0.92, up=(0, 1, 0)), glow_, closed=True, fine=1.2)
        hot = lambda d: (d.lay('steel', tone=0.12, rust=0.1), d.lay('light', step(0.02, 0.075, d.edge('LRTB')) * (0.8 + 0.2 * P.noise(d.at, 0.05, 3)), colour=(1.0, 0.30, 0.045), power=0.9))
        f.add('weapon', lambda u, v: np.stack([np.full_like(u, -0.207), lerp(-0.088, 0.088, u), top + 0.055 + lerp(0.050, -0.050, v)], -1), hot, face=(-1, 0, 0), free='')
        for z, w in ((-0.158, 0.034), (0.128, 0.030)):
            ring(f, top + z, w, 0.030, 'gold', tone=gold)
        spike(f, (-0.03, 0, top + 0.135), (-0.03, 0, top + 0.225), 0.026)
        # Links of a chain around the neck of it.
        link = lambda d: d.lay('steel', tone=0.14, polish=0.5)
        cop = []
        for k in range(12):
            a = 2 * PI * k / 12
            cop.append(at(0.052 * np.cos(a), 0.052 * np.sin(a), top - 0.185 - 0.010 * np.sin(a * 2 + 1), spun(70 if k % 2 else 8, 0, np.degrees(a) + 90)))
        f.add('weapon', swept([(0.0125, 0, 0), (0.010, 0, 0.007), (0, 0, 0.009), (-0.010, 0, 0.007), (-0.0125, 0, 0), (-0.010, 0, -0.007), (0, 0, -0.009), (0.010, 0, -0.007), (0.0125, 0, 0)], 0.0038, up=(0, 1, 0)), link, closed=True, copies=cop, fine=0.5, small=True)
        wood_top = top - 0.165
    else:
        grow = dict(titan=1.20, high=1.10).get(look, 1.0)
        colour, power, wide = dict(titan=((1.0, 0.50, 0.13), 0.95, 0.0032), high=((1.0, 0.62, 0.24), 1.0, 0.0034)).get(look, (FIRE, 0.75, 0.0020))
        head(0.245 * grow, 0.132 * grow, 0.140 * grow, colour=colour, power=power, wide=wide)
        ring(f, top + 0.140 * grow * 0.86, 0.036, 0.034, 'gold', tone=gold)
        spike(f, (0, 0, top + 0.12 * grow), (0, 0, top + 0.24 * grow), 0.030)
        ring(f, top - 0.140 * grow * 0.98, 0.034, 0.060, 'gold', tone=gold)
        if look == 'titan':
            # Teeth of stone that have grown out of it.
            for s in (-1, 1):
                for y, z, l in ((0.0, 0.10, 0.12), (0.10, -0.02, 0.09), (-0.10, 0.0, 0.095), (0.02, -0.11, 0.08)):
                    spike(f, (s * 0.27, y, top + z), (s * (0.30 + l), y * 1.35, top + z * 1.35), 0.034, tone=0.10, more=lambda d: veins(d, (1.0, 0.50, 0.13), 0.9, 0.06, 0.002))
        if look == 'high':
            # Two crowns of gold leaves around the faces, and a heart that burns white.
            for s in (-1, 1):
                for k in range(8):
                    a = 2 * PI * (k + 0.5) / 8
                    y, z = np.cos(a), np.sin(a)
                    spike(f, (s * 0.262, y * 0.135, top + z * 0.142), (s * 0.325, y * 0.175, top + z * 0.182), 0.022, 'gold', small=k % 2 == 0)
            for s in (-1, 1):
                knob(f, top, (0.052, 0.022, 0.052), 'void', y=s * 0.112, more=heart((1.0, 0.56, 0.17)))
                f.add('weapon', placed(P.turned([(0.050, 0.004), (0.060, 0.016), (0.070, 0.010), (0.074, -0.004)]), at(0, s * 0.106, top, spun(-90 * s, 0, 0))), lambda d: (d.lay('gold', tone=1.2), P.groove(d, d.t - 0.012, 0.002, 0.0015)), closed=True)
        wood_top = top - 0.13 * grow
    shaft(f, -0.56, wood_top + 0.01, 0.0205, 'weapon', 'steel' if look == 'high' else 'wood', colour=(0.050, 0.028, 0.018))
    grip(f, -0.46, -0.27, 0.0225)
    grip(f, -0.10, 0.12, 0.0225)
    for z in (-0.475, -0.255, -0.115, 0.135):
        ring(f, z, 0.0215, 0.016, 'gold', tone=gold)
    knob(f, -0.585, (0.034, 0.034, 0.030), 'steel', tone=0.14, more=lambda d: P.groove(d, d.t - d.long / 2, 0.002, 0.002))
    ring(f, -0.556, 0.022, 0.014, 'gold', tone=gold)
    return f


def greatsword(name):
    """As long as whoever swings it is high up to the chest. A blade with a hollow, thorns above the guard, a guard that bends towards the tip."""
    f = figure(name, (4200, 900), seed=47)
    z0, z1 = 0.150, 1.390
    mild = dict(tone=0.33, polish=0.72, rust=0.14)
    wide = lambda t: np.interp(t, [0, 0.10, 0.80, 0.93, 0.985, 1.0], [0.046, 0.041, 0.033, 0.027, 0.010, 0.0008]) * (1 + 0.02 * np.sin(t * 21))

    def blade(d):
        d.lay('steel', **mild)
        P.pitted(d, 1.4)
        # Sharpened along its edges, dents where it has met other steel.
        k = np.abs(2 * d.u - 1)
        d.lay('steel', step(0.70, 0.86, k), tone=0.50, polish=0.92, rust=0.02)
        P.dents(d, 0.0010, 0.09, cuts=2.4)
        d.lay('steel', step(0.30, 0.20, k) * step(0.62, 0.56, d.v), tone=0.12, polish=0.4, rust=0.3)
        # Waves cut into the hollow, up to half its length.
        w = np.abs((d.s - d.wide / 2) - 0.0040 * np.sin(d.t / 0.020))
        cut = step(0.0019, 0.0007, w) * step(0.50, 0.44, d.v) * step(0.045, 0.060, d.v)
        d.h -= cut * 0.0012
        d.lay('gold', cut * 0.85, tone=0.8)

    def side(s):
        def g(u, v):
            w, k = wide(np.clip(v, 0, 1)), np.abs(2 * u - 1)
            q = np.interp(k, [0, 0.16, 0.26, 0.42, 0.74, 1.0], [0.58, 0.62, 0.97, 1.0, 0.64, 0.02])
            return np.stack([(2 * u - 1) * w, s * 0.0085 * q * np.minimum(1, w / 0.016), lerp(z0, z1, v)], -1)
        return g
    for s in (-1, 1):
        f.add('weapon', side(s), blade, face=(0, s, 0), share=1.15, fine=1.2)
    # Leather over the root of the blade, for a hand that goes there, and two thorns before it.
    f.add('weapon', swept([(0, 0, z0 + 0.012), (0, 0, z0 + 0.075), (0, 0, z0 + 0.142)], lambda t: 0.049 - 0.004 * t, flat=0.25), lambda d: (d.lay('leather', colour=(0.050, 0.028, 0.019)), P.grain(d), P.stitches(d, 0.006, 0.008, 'TB'), P.groove(d, np.mod(d.t, 0.030) - 0.015, 0.002, 0.001)), closed=True, share=1.0)
    for s in (-1, 1):
        spike(f, (s * 0.034, 0, z0 + 0.158), (s * 0.094, 0, z0 + 0.205), 0.0125, 'steel', tone=0.30)
    # The guard: two arms that end in drops.
    arm = lambda s: [(s * 0.010, 0, z0 - 0.008), (s * 0.075, 0, z0 - 0.010), (s * 0.150, 0, z0 + 0.012), (s * 0.205, 0, z0 + 0.052)]
    for s in (-1, 1):
        f.add('weapon', swept(arm(s), soft((0, 0.0195), (0.35, 0.0135), (0.8, 0.0120), (1, 0.0135)), flat=1.25, up=(0, 1, 0)), lambda d: (d.lay('steel', tone=0.22, polish=0.6, rust=0.2), P.pitted(d), [P.groove(d, d.t - q, 0.002, 0.0016) for q in (0.050, 0.060)], d.lay('gold', step(0.80, 0.82, d.v))), closed=True, fine=1.1)
        knob(f, z0 + 0.062, (0.0195, 0.0170, 0.0235), 'gold', x=s * 0.212)
    slab(f, (0.030, 0.021, 0.026), at(0, 0, z0 - 0.006), lambda d: (d.lay('gold', tone=0.95), P.border(d, 0.006, 0.0012, 'LRTB', 'gold')), 0.007)
    for s in (-1, 1):
        knob(f, z0 - 0.006, (0.0135, 0.0065, 0.0135), 'void', y=s * 0.0215, more=lambda d: d.lay('gem', colour=(0.17, 0.018, 0.014)))
    # A long handle in two parts, and a weight that pulls against the blade.
    shaft(f, -0.300, z0 - 0.020, 0.0165, 'weapon', 'wood', colour=(0.050, 0.028, 0.018))
    grip(f, -0.085, z0 - 0.034, 0.0200)
    grip(f, -0.285, -0.105, 0.0190)
    for z in (-0.292, -0.095, z0 - 0.034):
        ring(f, z, 0.0195, 0.013, 'gold', tone=0.9)
    knob(f, -0.330, (0.0330, 0.0215, 0.0330), 'steel', tone=0.22, more=lambda d: (P.groove(d, d.t - d.long / 2, 0.002, 0.002), d.lay('gold', step(0.014, 0.013, np.abs(d.t - d.long / 2)))))
    return f


# ---------------------------------------------------------------- a branch with a fire in a cage

def rod(name):
    look = name.split('-')[-1]
    f = figure(name, (5200, 1150), seed=11)
    dark = (0.052, 0.030, 0.019)
    bark = lambda d: (d.lay('wood', colour=dark), setattr(d, 'h', d.h + P.noise(np.stack([d.s * 5, d.t * 0.5, d.s * 0], -1), 0.05, 90, 3) * 0.0034 - 0.0012 * step(0.004, 0.0, P.cells(d.at * (1, 1, 0.35), 0.035, 3))))
    line = [(0.012, 0, 0.375), (-0.006, 0, 0.18), (0.010, -0.004, -0.10), (-0.012, 0.004, -0.55), (0.012, 0, -0.98)]
    f.add('weapon', swept(line, soft((0, 0.028), (0.12, 0.021), (0.5, 0.0185), (0.8, 0.017), (1, 0.013)), up=(0, 1, 0)), bark, closed=True, share=0.9)
    grip(f, -0.07, 0.09, 0.0225, line=[(-0.002, -0.001, 0.09), (0.008, -0.003, -0.07)], turns=9)
    for z, x in ((0.105, 0.0), (-0.085, 0.009), (0.335, 0.008)):
        ring(f, z, 0.0225, 0.015, 'gold', x=x)
    ring(f, -0.965, 0.0145, 0.030, 'steel', x=0.012, tone=0.15)
    z0 = 0.475

    def cage(n, r, top, stuff, thick=0.0125, lean=0.0, start=0.5):
        for i in range(n):
            a = i * 2 * PI / n + start
            x, y = np.cos(a), np.sin(a)
            x2, y2 = np.cos(a + lean), np.sin(a + lean)
            f.add('weapon', swept([(0.012, 0, 0.350), (0.012 + x * r, y * r, 0.425), (0.012 + x2 * r * 0.95, y2 * r * 0.95, 0.53), (0.012 + x2 * r * 0.20, y2 * r * 0.20, top)], lambda t: thick * (1.1 - t) ** 0.7 + 0.001, up=(0.2, 0.3, 1)), stuff, closed=True, fine=0.9)
    if look == 'infernalist':
        # Horns around a fire that has outgrown them.
        cage(5, 0.098, 0.735, A.horn((0.045, 0.030, 0.024), (0.16, 0.09, 0.05)), 0.021, 0.5)
        knob(f, 0.500, (0.062, 0.062, 0.076), 'void', x=0.012, more=heart((1.0, 0.27, 0.04)))
        for k in range(4):
            a = k * PI / 2 + 0.3
            spike(f, (0.012 + 0.02 * np.cos(a), 0.02 * np.sin(a), 0.30), (0.012 + 0.10 * np.cos(a), 0.10 * np.sin(a), 0.245), 0.014, bend=(0, 0, -0.018), small=k > 1)
        for k in range(3):
            z = 0.265 - 0.035 * k
            ring(f, z, 0.0245, 0.012, 'steel', tone=0.12, x=0.002, more=lambda d: veins(d, FIRE, 0.8, 0.03, 0.0014))
    elif look == 'plagueweaver':
        # Roots that have grown around a flask, and what grows on them.
        green = (0.46, 0.80, 0.14)
        cage(6, 0.080, 0.66, bark, 0.0125, 1.5)
        knob(f, 0.480, (0.056, 0.056, 0.068), 'void', x=0.012, more=lambda d: (d.lay('gem', colour=(0.10, 0.22, 0.03), power=0.25), d.lay('light', step(0.50, 0.56, d.v + 0.02 * P.noise(d.at, 0.03, 9)), colour=green, power=0.75, veins=0.6)))
        ring(f, 0.552, 0.024, 0.022, 'gold', x=0.012, tone=0.7)
        rng = np.random.default_rng(5)
        for k in range(9):
            z, a = rng.uniform(0.14, 0.40), rng.uniform(0, 2 * PI)
            r = rng.uniform(0.012, 0.024)
            out = np.array([np.cos(a), np.sin(a), 0.55])
            m = at(0.004 + 0.036 * out[0], 0.036 * out[1], z, spun(0, 0, np.degrees(a) + 90) @ spun(-52, 0, 0))
            f.add('weapon', placed(P.turned([(0.0005, r * 0.55), (r * 0.6, r * 0.42), (r, 0.0), (r * 0.8, -r * 0.10), (r * 0.25, 0.0), (r * 0.18, -r * 1.1)]), m), lambda d: (d.lay('skin', colour=(0.24, 0.17, 0.09), rough=0.5), d.lay('light', step(0.42, 0.55, d.v) * step(0.95, 0.75, d.v), colour=green, power=0.55)), closed=True, small=k > 3)
    elif look == 'high':
        cage(3, 0.105, 0.74, lambda d: (d.lay('gold', tone=1.05), P.dents(d, 0.0006, 0.04)), 0.0165, 0.9)
        cage(3, 0.088, 0.66, A.horn((0.035, 0.026, 0.022), (0.12, 0.08, 0.05)), 0.016, 0.9, 0.5 + PI / 3)
        crystal(f, (0.012, 0, 0.395), (0.012, 0, 0.62), 0.046, (1.0, 0.40, 0.10), 1.0)
        for m in (spun(74, 0, 0), spun(100, 28, 0)):
            f.add('weapon', placed(P.turned([(0.108, 0.006), (0.115, 0), (0.108, -0.006), (0.101, 0), (0.108, 0.006)]), at(0.012, 0, 0.50, m)), lambda d: (d.lay('gold', tone=1.15), P.groove(d, d.t - d.long * 0.25, 0.002, 0.001)), closed=True, fine=0.8)
    else:
        cage(4, 0.066, 0.615, bark, 0.0145)
        knob(f, z0, (0.040, 0.040, 0.048), 'void', x=0.012, more=heart((1.0, 0.36, 0.07)))
    # A few things that hang from it.
    for k, (z, l) in enumerate(((0.300, 0.085), (0.285, 0.065))):
        a = 0.8 + 2.4 * k
        x, y = 0.004 + 0.027 * np.cos(a), 0.027 * np.sin(a)
        f.add('weapon', swept([(x * 0.7, y * 0.7, z), (x * 1.25, y * 1.25, z - l * 0.3), (x * 1.3, y * 1.3, z - l)], 0.0022), hide((0.06, 0.034, 0.02), sew=False), closed=True, small=True, fine=0.5)
        f.add('weapon', placed(P.dome((0.0095, 0.0095, 0.018), (0, PI)), at(x * 1.3, y * 1.3, z - l - 0.014)), lambda d: d.lay('bone'), closed=True, small=True, fine=0.6)
    return f


# ---------------------------------------------------------------- bows

def arrow(f, look, long=0.76):
    """On the string: the nock at the hand, the head up along z."""
    glow = dict(deadeye=(1.0, 0.84, 0.55), windrunner=(0.40, 1.0, 0.78), high=(1.0, 0.70, 0.30)).get(look)
    shaft(f, 0.0, long - 0.05, 0.0048, 'shaft', colour=(0.12, 0.080, 0.045), share=0.5)
    tone = dict(deadeye=0.5, high=0.10).get(look, 0.24)
    for k in range(2):
        side = (1.0, 0, 0) if k else (0, 1.0, 0)
        leafblade(f, [(0, 0, long - 0.085), (0, 0, long - 0.04), (0, 0, long + 0.02)], lambda t: (np.zeros_like(t), np.interp(t, [0, 0.15, 0.4, 1], [0.004, 0.017, 0.015, 0.0008])), 0.0032,
                  lambda d: (d.lay('steel', tone=tone, polish=0.6), d.lay('light', step(0.5, 0.9, d.s / np.maximum(d.wide, 1e-6)), colour=glow, power=0.6) if glow else None), 'shaft', side=side, share=0.7, fine=0.7)
        leafblade(f, [(0, 0, long - 0.085), (0, 0, long - 0.04), (0, 0, long + 0.02)], lambda t: (np.interp(t, [0, 0.15, 0.4, 1], [0.004, 0.017, 0.015, 0.0008]), np.zeros_like(t)), 0.0032,
                  lambda d: d.lay('steel', tone=tone, polish=0.6), 'shaft', side=side, share=0.7, fine=0.7)
    # Three vanes, cut slant.
    for k in range(3):
        a = 2 * PI * k / 3 + 0.4
        n = np.array([math.cos(a), math.sin(a), 0])

        def g(u, v, n=n):
            r = 0.004 + u * np.interp(v, [0, 0.18, 0.85, 1], [0.001, 0.014, 0.022, 0.017])
            z = lerp(0.155, 0.028, v) - u * 0.012
            return n * r[..., None] + np.array([0, 0, 1.0]) * z[..., None]

        def vane(d):
            d.lay('cloth', colour=(0.16, 0.13, 0.10) if look != 'windrunner' else (0.10, 0.17, 0.14))
            d.h += 0.0006 * np.sin((d.t + d.s * 0.7) * 2 * PI / 0.0035)
        f.add('shaft', g, vane, thick=0.0016, share=0.6, fine=0.7)


def bow(name, f=None):
    look = name.split('-')[-1]
    f = f or figure(name, (5200, 1150), seed=21)
    high = dict(deadeye=0.98, windrunner=0.86, high=0.95).get(look, 0.86)
    line = lambda t, h=high: np.stack([np.zeros_like(t), 0.225 * t * t - 0.50 * np.clip(np.abs(t) - 0.78, 0, 1) * np.abs(t), t * h], -1)
    ends = line(np.array([1.0]))[0]
    wood = dict(windrunner=(0.13, 0.115, 0.085), high=(0.035, 0.026, 0.022)).get(look, (0.095, 0.050, 0.026))

    def limb(d):
        d.lay('wood', colour=wood)
        d.h += P.noise(np.stack([d.s * 8, d.t * 0.5, d.s * 0], -1), 0.05, 90, 3) * 0.0010
        if look == 'high':
            d.lay('gold', step(0.62, 0.70, P.PATTERNS['leaves'](d.s - d.wide * 0.25, d.t, 0.030)), tone=1.1)
    for s in (-1, 1):
        def g(u, v, s=s):
            t = lerp(0.03, 1.0, np.clip(v, 0, 1)) * s
            p, q = line(t), line(t + 0.004 * s)
            d = unit(q - p)
            y = np.cross(d, np.broadcast_to((1.0, 0, 0), d.shape))
            # Flat like a lath, wide where it begins to bend.
            w = np.interp(np.abs(t), [0, 0.12, 0.30, 0.8, 1], [0.013, 0.019, 0.0195, 0.0115, 0.0065])
            k = np.interp(np.abs(t), [0, 0.12, 0.30, 0.8, 1], [0.017, 0.0125, 0.0085, 0.0070, 0.0065])
            a = 2 * PI * u
            sg = lambda q: np.sign(q) * np.abs(q) ** 0.75
            return p + np.array([1.0, 0, 0]) * (w * sg(np.cos(a)))[..., None] + y * (k * sg(np.sin(a)))[..., None]
        f.add('bow', g, limb, closed=True, share=1.0, fine=1.2)
        # The nock.
        f.add('bow', placed(P.dome((0.0095, 0.0095, 0.022), (0, PI)), at(0, ends[1], s * (high + 0.004), spun(s * 32, 0, 0))), A.horn(), closed=True, fine=0.7)
        for t in (0.14, 0.42, 0.70) if look != 'deadeye' else (0.14, 0.86):
            p = line(np.array([s * t]))[0]
            w = np.interp(t, [0, 0.12, 0.30, 0.8, 1], [0.013, 0.019, 0.0195, 0.0115, 0.0065]) + 0.0015
            d = unit(line(np.array([s * t + 0.01]))[0] - p)
            f.add('bow', placed(P.turned([(w * 0.9, 0.011), (w + 0.002, 0.009), (w + 0.002, -0.009), (w * 0.9, -0.011)], deep=0.62), at(p[0], p[1], p[2], spun(np.degrees(np.arctan2(-d[1], d[2])), 0, 0))), lambda d: (d.lay('gold'), P.groove(d, d.t - d.long / 2, 0.0014, 0.0012)), closed=True, fine=0.6)
        if look == 'deadeye':
            # Steel laid over the limbs in long scales, white light along their edge.
            for k in range(4):
                a, b = 0.17 + 0.165 * k, 0.17 + 0.165 * (k + 1) + 0.03

                def h(u, v, a=a, b=b, s=s):
                    t = lerp(a, b, v) * s
                    p, q = line(t), line(t + 0.004 * s)
                    d = unit(q - p)
                    y = np.cross(d, np.broadcast_to((1.0, 0, 0), d.shape)) * s
                    w = np.interp(np.abs(t), [0, 0.3, 1], [0.024, 0.024, 0.014]) * np.interp(v, [0, 0.75, 1], [1, 1.0, 0.1])
                    x = (2 * u - 1)
                    return p + np.array([1.0, 0, 0]) * (x * w)[..., None] - y * (0.017 - 0.009 * x * x + 0.004 * v)[..., None]
                f.add('bow', h, lambda d: (d.lay('steel', tone=0.42, polish=0.7, rust=0.05), P.ridge(d, d.s - d.wide / 2, 0.003, 0.002), d.lay('light', step(0.0045, 0.002, d.edge('LR')), colour=(1.0, 0.86, 0.60), power=0.8), P.rivets(d, 0.010, 0.05, 0.0026, 'T', 'gold')), free='LRTB', thick=0.0026, face=(0, -1, 0.0), share=1.2, fine=0.9)
        if look == 'windrunner':
            # Feathers of thin bronze along the outer half.
            for k in range(6):
                t = 0.34 + 0.105 * k
                p = line(np.array([s * t]))[0]
                l = 0.155 - 0.012 * k
                leafblade(f, [(0, p[1] - 0.004, p[2]), (0, p[1] - 0.030, p[2] + s * l * 0.55), (0, p[1] - 0.020 + 0.02 * k / 5, p[2] + s * l)], lambda t: (0.004 + 0.012 * np.sin(PI * np.clip(t * 0.9 + 0.1, 0, 1)), 0.003 + 0.007 * np.sin(PI * np.clip(t * 0.9 + 0.1, 0, 1))), 0.0032, lambda d: (d.lay('gold', tone=0.55, tint=(0.30, 0.52, 0.42)), P.flutes(d, d.s * 0.7 + d.t * 0.5, 0.0075, 0.0007), d.lay('light', step(0.72, 1.0, d.v) * 0.8, colour=(0.40, 1.0, 0.78), power=0.55)), 'bow', (1, 0, 0), share=0.9, fine=0.8)
        if look == 'high':
            for k, (t, l) in enumerate(((0.20, 0.13), (0.36, 0.16), (0.54, 0.13))):
                p = line(np.array([s * t]))[0]
                spike(f, (0, p[1] - 0.004, p[2]), (0, p[1] - l * 0.75, p[2] + s * l), 0.0125, 'gold', 'bow', bend=(0, 0.012, -s * 0.02))
            p = line(np.array([s * 0.10]))[0]
            crystal(f, (0, p[1] - 0.030, p[2] - s * 0.02), (0, p[1] - 0.045, p[2] + s * 0.075), 0.014, (1.0, 0.66, 0.24), 0.9, 'bow')
    # The hand's place.
    grip(f, -0.062, 0.062, 0.0205, 'bow', turns=11, line=[(0, 0.002, 0.062), (0, 0.004, 0), (0, 0.002, -0.062)])
    for z in (-0.070, 0.070):
        ring(f, z, 0.0205, 0.014, 'gold', 'bow')
    glow = dict(deadeye=(1.0, 0.86, 0.60), windrunner=(0.40, 1.0, 0.78), high=(1.0, 0.70, 0.30)).get(look)
    f.add('bow', swept([(0, ends[1] + 0.003, high), (0, ends[1] + 0.003, 0), (0, ends[1] + 0.003, -high)], 0.0022 if glow else 0.0026), shining(glow, 0.75, 0.0) if glow else (lambda d: d.lay('cloth', colour=(0.34, 0.27, 0.17))), closed=True, share=0.5, fine=0.4)
    arrow(f, look)
    if look == 'deadeye':
        # A ring to look through.
        f.add('bow', placed(P.turned([(0.026, 0.004), (0.031, 0), (0.026, -0.004), (0.022, 0), (0.026, 0.004)]), at(-0.036, 0.0, 0.125, spun(90, 0, 0))), lambda d: d.lay('gold', tone=1.1), closed=True, fine=0.8)
        f.add('bow', placed(P.dome((0.021, 0.021, 0.004), (0, PI)), at(-0.036, 0.0, 0.125, spun(90, 0, 0))), lambda d: (d.lay('gem', colour=(0.35, 0.28, 0.16), power=0.3), d.lay('light', step(0.0016, 0.0008, np.abs(np.hypot(d.at[..., 0] + 0.036, d.at[..., 2] - 0.125) - 0.011)), colour=(1.0, 0.86, 0.6), power=0.9)), closed=True, small=True)
    return f


# ---------------------------------------------------------------- suns, stones and stars on a staff

def sun(name):
    look = name.split('-')[-1]
    f = figure(name, (5600, 1200), seed=31)
    tone = dict(inquisitor=0.62, high=1.2).get(look, 1.0)
    gold = lambda more=None: (lambda d: (d.lay('gold', tone=tone), P.dents(d, 0.0004, 0.05), more(d) if more else None))
    shaft(f, -0.98, 0.46, 0.0165, stuff='gold', more=lambda d: P.flutes(d, d.u, 1 / 8, 0.0012, step(0.0, 0.03, d.v)))
    grip(f, -0.09, 0.10, 0.0205, turns=12, colour=(0.12, 0.10, 0.075))
    for z, r in ((0.41, 0.022), (0.115, 0.021), (-0.105, 0.021), (-0.60, 0.018), (-0.93, 0.018)):
        ring(f, z, r, 0.022, 'gold', tone=tone)
    spike(f, (0, 0, -0.945), (0, 0, -1.02), 0.016, 'steel')
    z0 = 0.70
    r = dict(zealot=0.185, high=0.195).get(look, 0.170)
    colour = dict(inquisitor=(1.0, 0.36, 0.10), zealot=(1.0, 0.74, 0.28), high=(1.0, 0.82, 0.50)).get(look, (1.0, 0.78, 0.42))
    knob(f, 0.468, (0.030, 0.030, 0.034), 'gold', tone=tone, more=lambda d: P.flutes(d, d.u, 1 / 10, 0.0022))
    f.add('weapon', placed(P.turned([(0.034, 0.05), (0.022, 0.03), (0.016, 0.0), (0.024, -0.02)]), at(0, 0, z0 - r - 0.035)), gold(), closed=True)
    # The ring: square, with a border of beads and a line of light on its inside.
    q = 0.0165
    prof = [(r - q * 0.8, -q * 0.75), (r + q * 0.75, -q), (r + q, 0), (r + q * 0.75, q), (r - q * 0.8, q * 0.75), (r - q, 0), (r - q * 0.8, -q * 0.75)]
    f.add('weapon', placed(P.turned(prof[::-1]), at(0, 0, z0, spun(90, 0, 0))), gold(lambda d: (setattr(d, 'h', d.h + P.PATTERNS['beads'](d.s, d.t - d.long * 0.5, 0.016) * 0.0014 * step(0.012, 0.009, np.abs(d.t - d.long * 0.5))), d.lay('light', step(0.10, 0.06, np.abs(np.mod(d.v + 0.02, 1) - 0.02)) * 1.0, colour=colour, power=0.75))), closed=True, share=1.3, fine=1.3)
    rays = dict(inquisitor=9, zealot=16, high=20).get(look, 7)
    for i in range(rays):
        full = look in ('zealot', 'high')
        a = (2 * PI * (i + 0.5) / rays if full else PI * (i + 0.5) / rays)
        if full and abs(a - 1.5 * PI) < 0.34:
            continue
        x, z = np.cos(a), np.sin(a)
        l = (0.105 if i % 2 else 0.062) * (1.5 if look == 'inquisitor' and i % 2 == 0 else 1)
        spike(f, (x * (r + 0.010), 0, z0 + z * (r + 0.010)), (x * (r + l), 0, z0 + z * (r + l)), 0.0145, 'steel' if look == 'inquisitor' else 'gold', tone=0.14, small=full and i % 2 == 0, more=(lambda d: d.lay('light', step(0.4, 0.0, d.v) * 0.8, colour=colour, power=0.8)) if look == 'inquisitor' else None, bend=(-z * 0.012, 0, x * 0.012) if look == 'inquisitor' else None)
    # What burns in it.
    def tongue(x, h, w, z=0.0, s=1.0):
        f.add('weapon', swept([(x, 0, z0 - 0.055 + z), (x * 1.5 + 0.006 * s, 0, z0 - 0.055 + z + h * 0.45), (x * 1.2 - 0.008 * s, 0, z0 - 0.055 + z + h)], lambda t: w * np.sin(np.clip(0.22 + 0.80 * t, 0, 1) * PI) ** 0.8 + 0.0006, flat=0.6, up=(0, 1, 0), twist=lambda t: 1.6 * t), heart(colour, 1.0, 0.4), closed=True, share=0.7)
    if look == 'inquisitor':
        # A basket of iron with coals: here the light is a fire that judges.
        f.add('weapon', placed(P.turned([(0.082, 0.035), (0.080, 0.0), (0.060, -0.040), (0.025, -0.060), (0.001, -0.064)]), at(0, 0, z0 - 0.055)), lambda d: (d.lay('steel', tone=0.12), P.pitted(d), d.lay('light', step(0.0, 0.004, 0.018 - np.abs(np.mod(d.u * 9, 1) - 0.5) * d.wide / 9 * 1.1) * step(0.16, 0.22, d.v) * step(0.80, 0.70, d.v), colour=colour, power=0.85)), closed=True, free='T', thick=0.004)
        for x, h, w in ((0.0, 0.19, 0.026), (0.030, 0.15, 0.021), (-0.032, 0.14, 0.021), (0.054, 0.085, 0.014), (-0.054, 0.095, 0.014)):
            tongue(x, h, w, 0.03, 1 if x >= 0 else -1)
        for s in (-1, 1):
            f.add('weapon', swept([(s * 0.078, 0, z0 - 0.035), (s * 0.12, 0, z0 - 0.02), (s * (r - 0.012), 0, z0 - 0.03)], 0.0065), lambda d: d.lay('steel', tone=0.13), closed=True)
    else:
        for x, h, w in ((0.0, 0.165, 0.022), (0.022, 0.125, 0.017), (-0.022, 0.115, 0.017), (0.036, 0.075, 0.012), (-0.036, 0.080, 0.012)):
            tongue(x, h * (1.25 if look != name.split('-')[1] else 1), w * (1.2 if look == 'high' else 1), 0, 1 if x >= 0 else -1)
        f.add('weapon', placed(P.turned([(0.046, 0.012), (0.040, -0.008), (0.018, -0.022), (0.010, -0.085)]), at(0, 0, z0 - 0.060)), gold(lambda d: P.flutes(d, d.u, 1 / 9, 0.0016)), closed=True)
        if look in ('zealot', 'high'):
            r2 = r * 0.66
            m = at(0, 0, z0, spun(90, 0, 0) if look == 'zealot' else spun(62, 24, 0))
            f.add('weapon', placed(P.turned([(r2, 0.006), (r2 + 0.007, 0), (r2, -0.006), (r2 - 0.007, 0), (r2, 0.006)]), m), gold(), closed=True)
    if look == 'zealot':
        # Two wings under the sun.
        for s in (-1, 1):
            for k in range(5):
                a = 0.10 + 0.24 * k
                l = 0.215 - 0.026 * k
                b = np.array([s * 0.020, 0, 0.455])
                e = np.array([s * np.cos(a), 0, np.sin(a)])
                leafblade(f, [b, b + e * l * 0.5 + (0, 0, 0.012), b + e * l], lambda t: (0.004 + 0.013 * np.sin(PI * np.clip(0.12 + 0.9 * t, 0, 1)), 0.004 + 0.009 * np.sin(PI * np.clip(0.12 + 0.9 * t, 0, 1))), 0.0045, gold(lambda d: P.flutes(d, d.s * 0.6 + d.t * 0.45, 0.008, 0.0008)), side=(0, 1, 0), share=0.8, fine=0.8)
    if look == 'high':
        # Small stars that have been set around it.
        for k in range(5):
            a = PI * (0.1 + 0.2 * k)
            crystal(f, (np.cos(a) * (r + 0.135), 0, z0 + np.sin(a) * (r + 0.135)), (np.cos(a) * (r + 0.185), 0, z0 + np.sin(a) * (r + 0.185)), 0.010, colour, 0.9, small=k % 2 == 1)
    return f


FIVE = {'fire': (1.0, 0.26, 0.05), 'water': (0.10, 0.36, 1.0), 'frost': (0.50, 0.86, 1.0), 'storm': (0.62, 0.44, 1.0), 'force': (1.0, 0.86, 0.55)}


def five(name):
    look = name.split('-')[-1]
    f = figure(name, (5600, 1200), seed=41)
    pale = look == 'archon'
    wood = (0.30, 0.245, 0.17) if pale else (0.050, 0.030, 0.021) if look != 'cryoarchitect' else (0.075, 0.080, 0.085)
    line = [(0, 0, 0.52), (-0.004, 0, 0.25), (0.007, -0.003, -0.10), (-0.008, 0.003, -0.55), (0.006, 0, -0.96)]
    spin = lambda d: (d.lay('bone' if pale else 'wood', colour=wood), setattr(d, 'h', d.h + 0.0018 * np.sin(2 * PI * (d.u * 2 + d.t / 0.17)) + P.noise(np.stack([d.s * 8, d.t * 0.6, d.s * 0], -1), 0.05, 90, 3) * 0.001))
    f.add('weapon', swept(line, soft((0, 0.021), (0.5, 0.0185), (1, 0.0145)), up=(0, 1, 0)), spin, closed=True)
    grip(f, -0.08, 0.09, 0.0215, turns=11, colour=(0.10, 0.055, 0.03), line=[(0.0, 0, 0.09), (0.007, -0.003, -0.08)])
    for z, x in ((0.105, 0), (-0.095, 0.007), (-0.50, -0.008)):
        ring(f, z, 0.0205, 0.015, 'gold', x=x)
    knob(f, -0.965, (0.022, 0.022, 0.032), 'steel', x=0.006, tone=0.15)
    z0, r = 0.755, 0.165
    metal = dict(cryoarchitect=dict(stuff='steel', tone=0.42, polish=0.7, rust=0.0, tint=(0.80, 0.93, 1.0))).get(look, dict(stuff='gold', tone=1.2 if look == 'high' else 0.9))
    stuff, kw = metal['stuff'], {k: v for k, v in metal.items() if k != 'stuff'}
    metal = lambda more=None: (lambda d: (d.lay(stuff, **kw), P.dents(d, 0.0004, 0.05), more(d) if more else None))
    knob(f, 0.505, (0.034, 0.034, 0.020), 'void', more=metal(lambda d: P.flutes(d, d.u, 1 / 12, 0.0016)))
    f.add('weapon', swept([(0, 0, 0.50), (0, 0, 0.55), (0, 0, z0 - r)], soft((0, 0.022), (0.5, 0.015), (1, 0.020))), metal(), closed=True)
    for s in (-1, 1):
        f.add('weapon', swept([(s * 0.012, 0, 0.525), (s * 0.085, 0, 0.565), (s * 0.150, 0, 0.640), (s * 0.182, 0, 0.730), (s * 0.200, 0, 0.800)], lambda t: 0.0155 * (1.08 - t) ** 0.8, up=(0, 1, 0)), metal(), closed=True)
    ringy = lambda r, q: P.turned([(r, q), (r + q, 0), (r, -q), (r - q, 0), (r, q)])
    if look != 'cryoarchitect':
        f.add('weapon', placed(ringy(r, 0.0125), at(0, 0, z0, spun(90, 0, 0))), metal(lambda d: P.groove(d, np.mod(d.t + d.long * 0.02, d.long * 0.25) - d.long * 0.02, 0.0020, 0.0012)), closed=True, fine=1.3)
    if look == 'high':
        for q, m in ((0.86, spun(0, 0, 0) @ spun(18, 0, 0)), (0.72, spun(90, 0, 0) @ spun(0, 62, 0))):
            f.add('weapon', placed(ringy(r * q, 0.0075), at(0, 0, z0, m)), metal(), closed=True)
        knob(f, z0, 0.036, 'void', more=heart((0.92, 0.86, 1.0), 1.0))
    if pale:
        # Two moons back to back.
        for s in (-1, 1):
            leafblade(f, [(s * (0.04 + 0.225 * np.sin(a)), 0, z0 + 0.255 * np.cos(a)) for a in np.linspace(0.42, 2.72, 7)], lambda t: (0.002 + 0.020 * np.sin(PI * t), 0.002 + 0.020 * np.sin(PI * t)), 0.007, lambda d: (d.lay('bone', colour=(0.50, 0.44, 0.33), old=0.5), P.groove(d, d.s - d.wide * 0.35, 0.002, 0.0014), d.lay('light', step(0.72, 0.98, d.u) * 0.8, colour=(1.0, 0.93, 0.78), power=0.6)), side=(0, s, 0), share=1.0)
        knob(f, z0, 0.030, 'void', more=heart((1.0, 0.92, 0.76), 1.0))
    if look == 'cryoarchitect':
        # Ice has taken the place of the ring.
        ice = (0.42, 0.80, 1.0)
        for k in range(11):
            a = PI * (-0.12 + 1.24 * k / 10)
            l = 0.10 + 0.075 * ((k * 7) % 5) / 4
            q = np.array([np.cos(a), 0, np.sin(a)])
            t = np.array([-np.sin(a), 0, np.cos(a)]) * (0.02 if k % 2 else -0.02)
            crystal(f, np.array([0, 0, z0]) + q * (r - 0.03), np.array([0, 0.012 * (k % 3 - 1), z0]) + q * (r + l) + t, 0.021 + 0.004 * (k % 3), ice, 0.6, small=k % 2 == 1)
        crystal(f, (0, 0, z0 - r + 0.02), (0, 0, z0 + 0.085), 0.034, ice, 0.8)
    for i, (kind, c) in enumerate(FIVE.items()):
        a = PI / 2 + i * 2 * PI / 5
        x, z = np.cos(a), np.sin(a)
        at_ = np.array([x * r, 0, z0 + z * r])
        q = np.array([x, 0, z])
        k = 1.25 if look == 'high' else 1.0
        crystal(f, at_ - q * 0.030 * k, at_ + q * 0.050 * k, 0.0215 * k, c, 0.9)
        f.add('weapon', placed(P.turned([(0.022 * k, 0.010), (0.028 * k, 0.004), (0.026 * k, -0.010), (0.014, -0.016)]), at(*(at_ - q * 0.006), spun(0, np.degrees(np.arctan2(x, z)), 0))), metal(), closed=True, small=True)
    return f


def sceptre(name):
    look = name.split('-')[-1]
    f = figure(name, (5600, 1200), seed=51)
    violet = (0.50, 0.24, 1.0)
    dark = dict(tone=0.11, polish=0.5, rust=0.12)
    z0, r = 0.585, 0.158
    shaft(f, -0.32, 0.38, 0.0185, stuff='steel', more=lambda d: P.flutes(d, d.u, 1 / 6, 0.0016))
    grip(f, -0.13, 0.11, 0.0215, turns=15, colour=(0.040, 0.030, 0.036))
    for z in (0.125, -0.145, 0.355):
        ring(f, z, 0.0205, 0.018, 'gold', tone=0.75)
    knob(f, -0.335, (0.036, 0.036, 0.030), 'steel', tone=0.12, more=lambda d: (P.flutes(d, d.u, 1 / 8, 0.002), d.lay('light', step(0.12, 0.05, d.v), colour=violet, power=0.6)))
    iron = lambda more=None: (lambda d: (d.lay('steel', **dark), P.pitted(d, 1.4), more(d) if more else None))
    stone = lambda d: (d.lay('steel', tone=0.055, polish=0.25, rust=0.05), P.pitted(d, 2.0), veins(d, violet, 1.0, 0.055, 0.0026, 0.004, whole=0.3))
    if look == 'chronoblade':
        # A blade without a hurry: broad, with a dial at its root whose hands do not agree.
        ivory = (0.95, 0.88, 0.70)
        leafblade(f, [(0, 0, 0.40), (0.004, 0, 0.62), (0.020, 0, 0.86), (0.060, 0, 1.08), (0.125, 0, 1.25)], lambda t: (np.interp(t, [0, 0.08, 0.6, 1], [0.030, 0.050, 0.052, 0.001]), np.interp(t, [0, 0.08, 0.25, 0.6, 1], [0.028, 0.050, 0.066, 0.060, 0.001])), 0.011, lambda d: (d.lay('steel', tone=0.40, polish=0.8, rust=0.04), P.groove(d, d.s - d.wide * 0.42, 0.006, 0.0022), d.lay('gold', step(0.72, 0.78, P.PATTERNS['leaves'](d.s - d.wide * 0.42, d.t, 0.026)) * step(0.6, 0.5, d.v), tone=1.1), d.lay('light', step(0.93, 0.985, d.u), colour=ivory, power=0.7)), fine=1.4, share=1.3)
        for s in (-1, 1):
            f.add('weapon', placed(P.turned([(0.0005, 0.018), (0.050, 0.018), (0.056, 0.022), (0.066, 0.018), (0.070, 0.0)]), at(0, 0, 0.44, spun(90 * s, 0, 0))), lambda d: (d.lay('gold', tone=0.95), d.lay('bone', step(0.62, 0.60, d.v), colour=(0.55, 0.49, 0.36), old=0.4), d.lay('void', step(0.0011, 0.0005, np.abs(np.mod(d.u * 12 + 0.5, 1) - 0.5) * d.wide / 12) * step(0.44, 0.46, d.v) * step(0.60, 0.58, d.v)), d.lay('void', step(0.0016, 0.0008, np.abs(d.at[..., 0] * 0.8 - (d.at[..., 2] - 0.44) * 0.6)) * step(0.040, 0.038, np.hypot(d.at[..., 0], d.at[..., 2] - 0.44)) * (d.at[..., 0] > 0)), d.lay('void', step(0.002, 0.001, np.abs(d.at[..., 0] + (d.at[..., 2] - 0.44) * 0.3)) * step(0.028, 0.026, np.hypot(d.at[..., 0], d.at[..., 2] - 0.44)) * (d.at[..., 2] > 0.44))), closed=True, share=1.5, fine=1.2)
            spike(f, (s * 0.05, 0, 0.42), (s * 0.155, 0, 0.375), 0.017, 'gold', bend=(0, 0, 0.012))
        for k in range(3):
            f.add('weapon', placed(P.turned([(0.088 + 0.012 * k, 0.003), (0.092 + 0.012 * k, 0), (0.088 + 0.012 * k, -0.003), (0.084 + 0.012 * k, 0), (0.088 + 0.012 * k, 0.003)]), at(0, 0, 0.44, spun(90 + 20 * (k - 1), 26 * (k - 1), 0))), lambda d: (d.lay('gold', tone=1.0), P.flutes(d, d.u, 1 / 60, 0.0012)), closed=True, small=k == 1)
        return f
    grow = dict(singularity=1.12, high=1.18).get(look, 1.0)
    r *= grow
    z0 = 0.415 + r
    q = 0.0195 * grow
    prof = [(r - q * 0.8, -q), (r + q * 0.8, -q), (r + q, 0), (r + q * 0.8, q), (r - q * 0.8, q), (r - q, 0), (r - q * 0.8, -q)]

    def arc(a0, a1, off=(0, 0), thick=1.0, lit=True):
        g = P.turned(prof[::-1])

        def h(u, v):
            a = lerp(a0, a1, u) / (2 * PI)
            p = g(a + 0.25, v) * (1, 1, 1)
            return np.stack([p[..., 0] + off[0], p[..., 2] * thick, p[..., 1] + z0 + off[1]], -1)
        f.add('weapon', h, iron(lambda d: (P.groove(d, d.t - d.long * 0.35, 0.002, 0.0016), d.lay('light', step(0.007, 0.004, np.minimum(d.l, d.r)), colour=violet, power=1.0), d.lay('light', step(0.022, 0.012, np.abs(d.v - 0.915)), colour=violet, power=1.0))), free='LR', thick=0.012, share=1.2, fine=1.3)
    if look == 'singularity':
        # The ring has come apart in four, and what was in it has fallen into itself.
        for k in range(4):
            a = PI / 4 + k * PI / 2
            arc(a - 0.60, a + 0.60, (np.cos(a) * 0.014, np.sin(a) * 0.014))
        knob(f, z0, 0.070, 'void', more=lambda d: None)
        for k, (r1, m) in enumerate(((0.098, spun(72, 14, 0)), (0.122, spun(75, 16, 0)))):
            f.add('weapon', placed(P.turned([(r1 - 0.012, 0.001), (r1 + 0.010, 0.0008), (r1 + 0.012, 0), (r1 + 0.010, -0.0008), (r1 - 0.012, -0.001)]), at(0, 0, z0, m)), lambda d, k=k: d.lay('light', colour=lerp(np.array(violet), 1, 0.35 if k == 0 else 0.0), power=1.0 if k == 0 else 0.6, veins=0.7), closed=True, small=k == 1)
        rng = np.random.default_rng(8)
        for k in range(7):
            a = k * 2 * PI / 7
            c = np.array([np.cos(a) * 0.118, rng.uniform(-0.05, 0.05), z0 + np.sin(a) * 0.118])
            f.add('weapon', placed(P.dome(tuple(rng.uniform(0.009, 0.018, 3)), (0, PI), power=3.2), at(*c, spun(*rng.uniform(0, 360, 3)))), stone, closed=True, fine=0.6, small=k > 2)
    else:
        arc(0.90 + 0.50, 0.90 - 0.50 + 2 * PI)
        arc(0.90 - 0.24, 0.90 + 0.24, (0.032, 0.036))
        size = 0.080 * grow
        rng = np.random.default_rng(3)
        n = unit(rng.normal(0, 1, (11, 3)))
        far = rng.uniform(0.78, 0.92, 11) * size

        def rough(u, v):
            p = P.dome((1, 1, 1), (0, PI))(u, v)
            k = np.min(np.where(p @ n.T > 0.05, far / np.maximum(p @ n.T, 0.05), 9), -1)
            return p * np.minimum(size, k)[..., None] + (0, 0, z0)
        f.add('weapon', rough, stone, closed=True, share=1.2, fine=1.4)
        if look == 'high':
            for k, m in enumerate((spun(66, 20, 0), spun(118, -26, 0))):
                f.add('weapon', placed(P.turned([(0.122, 0.0065), (0.129, 0), (0.122, -0.0065), (0.115, 0), (0.122, 0.0065)]), at(0, 0, z0, m)), lambda d: (d.lay('gold', tone=1.1), P.flutes(d, d.u, 1 / 48, 0.0010)), closed=True)
            for k in range(5):
                a = PI * (0.15 + 0.7 * k / 4) + 0.35
                spike(f, (np.cos(a) * r, 0, z0 + np.sin(a) * r), (np.cos(a) * (r + 0.09), 0, z0 + np.sin(a) * (r + 0.09)), 0.017, 'gold', small=k % 2 == 1)
    for s in (-1, 1):
        f.add('weapon', swept([(s * 0.012, 0, 0.365), (s * 0.055, 0, 0.385), (s * 0.095, 0, z0 - r + 0.040)], lambda t: 0.017 * (1.15 - t) ** 0.7), iron(), closed=True)
    f.add('weapon', placed(P.turned([(0.030, 0.05), (0.024, 0.03), (0.036, 0.0), (0.021, -0.022)]), at(0, 0, 0.375)), iron(lambda d: P.flutes(d, d.u, 1 / 8, 0.0018)), closed=True)
    return f


def scythe(name):
    look = name.split('-')[-1]
    f = figure(name, (5600, 1200), seed=61)
    blood, soul = (1.0, 0.10, 0.06), (0.30, 0.86, 1.0)
    glow = dict(collector=soul, high=(1.0, 0.30, 0.10)).get(look, blood)
    pole = [(0.006, 0, 1.03), (0.014, 0, 0.70), (-0.004, 0, 0.30), (-0.010, 0, -0.15), (0.012, 0, -0.55), (0.030, 0, -0.86)]
    if look == 'collector':
        # Made of the backs of those who paid.
        f.add('weapon', swept(pole, lambda t: 0.0165 + 0.0055 * np.abs(np.sin(t * PI * 26)) ** 1.5, up=(0, 1, 0)), lambda d: (d.lay('bone', colour=(0.40, 0.34, 0.24)), P.dents(d, 0.0006, 0.03)), closed=True, fine=1.3)
    else:
        shaft(f, 0, 0, line=pole, radius=soft((0, 0.0205), (0.5, 0.0180), (1, 0.0165)), stuff='wood', colour=(0.045, 0.026, 0.018))
    grip(f, -0.10, 0.10, 0.0215, turns=12, line=[(-0.006, 0, 0.10), (-0.010, 0, -0.10)], colour=(0.045, 0.02, 0.018))
    grip(f, -0.52, -0.34, 0.0215, turns=11, line=[(0.000, 0, -0.34), (0.011, 0, -0.52)], colour=(0.045, 0.02, 0.018))
    for z, x in ((0.115, -0.006), (-0.115, -0.010), (-0.325, -0.002), (-0.535, 0.012)):
        ring(f, z, 0.0205, 0.014, 'steel', x=x, tone=0.14)
    arc = [(0.045, 0.985), (-0.10, 1.035), (-0.27, 1.040), (-0.45, 0.985), (-0.62, 0.870), (-0.76, 0.700), (-0.845, 0.500)]
    wide = np.array([0.040, 0.056, 0.062, 0.058, 0.046, 0.028, 0.001]) * dict(high=1.35, whirl=1.05, collector=1.1).get(look, 1.0)
    ts = np.linspace(0, 1, 7)

    def edge(d):
        d.lay('steel', tone=0.36 if look != 'high' else 0.10, polish=0.7, rust=0.16)
        P.dents(d, 0.0007, 0.05, 1.0)
        d.lay('steel', step(0.66, 0.74, d.u + 0.03 * P.noise(d.at, 0.05, 6)), tone=0.52, polish=0.85, rust=0.05)
        P.groove(d, d.s - d.wide * 0.34, 0.003, 0.0018)
        k = np.abs(d.s - d.wide * 0.34)
        d.lay('light', step(0.0042, 0.0012, k) * step(0.05, 0.12, d.v) * step(0.95, 0.8, d.v), colour=glow, power=0.75)
        if look in ('whirl', 'high', 'collector'):
            veins(d, glow, 0.9, 0.09, 0.0018, 0.002, step(0.50, 0.30, d.u) * step(0.02, 0.1, d.v), whole=0.2)
        P.pitted(d, 0.7)
    def notched(t):
        b = np.interp(t, ts, wide)
        n = sum(np.exp(-((t - c) / 0.007) ** 2) for c in (0.24, 0.31, 0.52, 0.71)) * 0.011
        return np.interp(t, ts, wide) * 0.62, np.maximum(b - n * (b > 0.02), 0.0004)
    # The edge looks inwards, to the one who holds it.
    line3 = [(x, 0, z) for x, z in arc]
    leafblade(f, line3, notched, 0.0095, edge, side=(0, 1, 0), fine=1.6, share=1.4)
    back_ = curve(line3)
    dark = lambda more=None: (lambda d: (d.lay('steel', tone=0.12, polish=0.5) if look != 'high' else d.lay('gold', tone=1.0), P.pitted(d), more(d) if more else None))
    up = lambda t: back_(t) + unit(np.cross(unit(back_(np.clip(t + 0.004, 0, 1)) - back_(np.clip(t - 0.004, 0, 1))), np.broadcast_to((0, 1.0, 0), (*np.shape(t), 3)))) * -(np.interp(t, ts, wide) * 0.62)[..., None]
    f.add('weapon', swept(lambda t: up(np.asarray(t) * 0.86), lambda t: 0.0165 * (1 - t) ** 0.6 + 0.003, up=(0, 1, 0)), dark(lambda d: P.flutes(d, d.v * 0 + d.t, 0.026, 0.0012)), closed=True, fine=1.1)
    if look in ('high', 'whirl'):
        for k, t in enumerate((0.16, 0.30, 0.45, 0.60)):
            p = up(np.array([t]))[0]
            o = up(np.array([t + 0.01]))[0] - p
            o = o / np.linalg.norm(o)
            q = np.array([o[2], 0, -o[0]])
            q = q if q[2] > 0 else -q
            spike(f, p, p + q * 0.075 + o * 0.055, 0.015, 'gold' if look == 'high' else 'steel', small=k % 2 == 1)
    spike(f, (0.02, 0, 0.99), (0.195, 0, 1.115), 0.025, bend=(0.012, 0, -0.026))
    f.add('weapon', placed(P.turned([(0.024, 0.075), (0.034, 0.062), (0.030, 0.0), (0.034, -0.055), (0.024, -0.070)]), at(0.008, 0, 0.985)), dark(lambda d: (P.groove(d, d.t - 0.02, 0.002, 0.002), P.rivets(d, 0.020, 0.035, 0.004, 'TB', 'steel'))), closed=True)
    # Knots of bone and teeth where the blade is bound on.
    for k, z in enumerate((0.893, 0.857, 0.824)):
        ring(f, z, 0.028 - 0.002 * k, 0.026, 'bone', x=0.012, bulge=0.009)
        spike(f, (0.012, 0.024, z), (0.012, 0.066 - 0.007 * k, z - 0.014), 0.010, 'bone', small=True)
    if look == 'whirl':
        # Another blade at the other end: whoever turns needs both.
        line2 = [(0.030, 0, -0.80), (0.13, 0, -0.875), (0.26, 0, -0.880), (0.38, 0, -0.815), (0.455, 0, -0.690)]
        leafblade(f, line2, lambda t: (np.interp(t, [0, 0.4, 1], [0.022, 0.026, 0.001]), np.interp(t, [0, 0.4, 1], [0.030, 0.046, 0.001])), 0.0085, edge, side=(0, -1, 0), fine=1.3, share=1.3)
        f.add('weapon', placed(P.turned([(0.020, 0.050), (0.028, 0.04), (0.028, -0.04), (0.012, -0.055)]), at(0.029, 0, -0.80)), dark(), closed=True)
    else:
        knob(f, -0.875, (0.026, 0.026, 0.034), 'steel', x=0.029, tone=0.13)
    if look == 'collector':
        # A lantern in which something still moves.
        c = np.array([0.105, 0, 0.845])
        f.add('weapon', swept([(0.02, 0, 0.965), (0.075, 0, 0.975), (0.105, 0, 0.93), c + (0, 0, 0.05)], 0.0055), dark(), closed=True)
        knob(f, c[2], (0.024, 0.024, 0.034), 'void', x=c[0], more=heart(soul, 1.0, 0.6))
        for k in range(4):
            a = PI / 4 + k * PI / 2
            f.add('weapon', swept([c + (0, 0, 0.052), c + (0.036 * np.cos(a), 0.036 * np.sin(a), 0.024), c + (0.036 * np.cos(a), 0.036 * np.sin(a), -0.024), c + (0, 0, -0.056)], 0.0042), dark(), closed=True, fine=0.6, small=k > 1)
        for z in (0.050, -0.050):
            ring(f, c[2] + z, 0.016, 0.012, 'steel', x=c[0], tone=0.13)
    if look == 'high':
        crystal(f, (0.008, -0.030, 0.955), (0.008, -0.030, 1.03), 0.017, glow, 1.0)
        crystal(f, (0.008, 0.030, 0.955), (0.008, 0.030, 1.03), 0.017, glow, 1.0, small=True)
    return f


# ---------------------------------------------------------------- the launcher

def launcher(name):
    look = name.split('-')[-1]
    f = figure(name, (7200, 1500), 1024, seed=71)
    y0 = -0.092
    hot = dict(striker=(0.36, 0.62, 1.0), swarm=(1.0, 0.62, 0.16), high=(1.0, 0.70, 0.30)).get(look, (1.0, 0.44, 0.10))
    brass = lambda more=None, tone=0.92: (lambda d: (d.lay('gold', tone=tone), P.dents(d, 0.0006, 0.06), more(d) if more else None))
    iron = lambda more=None: (lambda d: (d.lay('steel', tone=0.20, polish=0.5, rust=0.2), P.pitted(d), more(d) if more else None))
    on_axis = lambda prof, dress, **kw: f.add('weapon', placed(P.turned(prof), at(0, y0, 0)), dress, closed=True, **kw)
    around = lambda r, z, h=0.020, b=0.006, stuff='gold', **kw: ring(f, z, r, h, stuff, y=y0, bulge=b, **kw)
    if look == 'swarm':
        # Seven small mouths instead of a big one: they all speak at once.
        for k in range(7):
            a = k * PI / 3
            x, y = (0.062 * np.cos(a), 0.062 * np.sin(a)) if k < 6 else (0, 0)
            f.add('weapon', placed(P.turned([(0.021, 0.560), (0.021, 0.616), (0.024, 0.622), (0.031, 0.618), (0.029, 0.585), (0.026, 0.40), (0.026, 0.12)]), at(x, y0 + y, 0)), brass(lambda d: (d.lay('void', step(0.10, 0.06, d.v)), P.groove(d, d.t - 0.13, 0.002, 0.0016))), closed=True, small=k in (3, 4))
            f.add('weapon', placed(P.dome((0.019, 0.019, 0.030), (0, PI)), at(x, y0 + y, 0.575)), iron(lambda d: d.lay('light', step(0.30, 0.18, d.v), colour=hot, power=0.9)), closed=True, small=True)
        for z in (0.18, 0.34, 0.52):
            around(0.092, z, 0.026, 0.005, more=lambda d: P.rivets(d, 0.009, 0.035, 0.003, 'TB', 'steel'))
        on_axis([(0.030, 0.150), (0.092, 0.140), (0.094, 0.10), (0.070, 0.085)], brass())
    elif look == 'striker':
        # Two rails and rings that throw by themselves.
        for s in (-1, 1):
            slab(f, (0.011, 0.024, 0.30), at(s * 0.034, y0, 0.44), iron(lambda d: d.lay('light', step(0.0035, 0.001, np.abs(d.s - d.wide / 2)) * step(0.02, 0.05, d.edge('TB')), colour=hot, power=0.9)), 0.006, share=0.9)
        for k in range(6):
            z = 0.19 + 0.082 * k
            f.add('weapon', placed(P.turned([(0.047, 0.014), (0.060, 0.014), (0.066, 0), (0.060, -0.014), (0.047, -0.014), (0.045, 0), (0.047, 0.014)]), at(0, y0, z)), lambda d: (d.lay('gold', tone=0.55, tint=(0.62, 0.33, 0.17)), P.flutes(d, np.mod(d.t, 1), 0.0042, 0.0012), d.lay('light', step(0.08, 0.05, np.abs(d.v - 0.93)), colour=hot, power=0.8)), closed=True, fine=0.9, small=k % 2 == 1)
        for s in (-1, 1):
            spike(f, (s * 0.034, y0, 0.72), (s * 0.050, y0 - 0.004, 0.86), 0.018, 'steel')
        crystal(f, (0, y0, 0.18), (0, y0, 0.36), 0.020, hot, 1.0)
        on_axis([(0.030, 0.165), (0.080, 0.150), (0.086, 0.10), (0.070, 0.085)], brass())
    else:
        k = 1.12 if look == 'high' else 1.0
        bell = [(0.046, 0.34), (0.056, 0.48), (0.082 * k, 0.580), (0.118 * k, 0.662), (0.138 * k, 0.697), (0.150 * k, 0.706), (0.158 * k, 0.700), (0.152 * k, 0.685), (0.130 * k, 0.655), (0.092 * k, 0.575), (0.068, 0.48), (0.059, 0.36), (0.060, 0.24), (0.070, 0.16), (0.080, 0.105)]
        on_axis(bell, brass(lambda d: (d.lay('void', step(0.22, 0.10, d.v) * 0.9), setattr(d, 'h', d.h + P.PATTERNS['leaves'](d.s, d.t - d.long * 0.50, 0.040) * 0.0016 * step(0.024, 0.020, np.abs(d.t - d.long * 0.50))), P.groove(d, np.abs(d.t - d.long * 0.50) - 0.024, 0.002, 0.0016)), 1.05 if look == 'high' else 0.92), fine=1.3, share=1.1)
        for z, r in ((0.17, 0.0705), (0.30, 0.0605), (0.44, 0.0655)):
            around(r, z, 0.024, 0.007, more=lambda d: P.rivets(d, 0.008, 0.03, 0.003, 'TB', 'steel'))
        if look == 'high':
            for m, r in ((spun(0, 0, 0), 0.115), (spun(24, 14, 0), 0.130)):
                f.add('weapon', placed(P.turned([(r, 0.006), (r + 0.007, 0), (r, -0.006), (r - 0.007, 0), (r, 0.006)]), at(0, y0, 0.42, m)), brass(lambda d: P.flutes(d, d.u, 1 / 48, 0.001), 1.15), closed=True)
            for i in range(8):
                a = i * PI / 4 + 0.2
                spike(f, (0.150 * np.cos(a), y0 + 0.150 * np.sin(a), 0.700), (0.196 * np.cos(a), y0 + 0.196 * np.sin(a), 0.742), 0.015, 'gold', small=i % 2 == 1)
    # The chamber where it burns, in a cage; a boiler behind it.
    on_axis([(0.030, 0.108), (0.062, 0.075), (0.070, 0.010), (0.062, -0.060), (0.030, -0.092)], heart(hot, 0.95))
    for i in range(6):
        a = i * PI / 3 + PI / 6
        x, y = np.cos(a), np.sin(a)
        f.add('weapon', swept([(x * 0.066, y0 + y * 0.066, 0.112), (x * 0.083, y0 + y * 0.083, 0.055), (x * 0.085, y0 + y * 0.085, -0.02), (x * 0.070, y0 + y * 0.070, -0.095)], 0.0068), iron(), closed=True, fine=0.6)
    on_axis([(0.060, -0.080), (0.082, -0.095), (0.088, -0.16), (0.086, -0.235), (0.066, -0.300), (0.030, -0.335), (0.001, -0.345)], iron(lambda d: (P.groove(d, d.t - 0.045, 0.002, 0.002), P.rivets(d, 0.030, 0.026, 0.0040, 'T', 'gold'), [P.groove(d, (np.mod(d.u * 4, 1) - 0.5) * d.wide / 4, 0.0018, 0.0014) for _ in (0,)])))
    for z, r in ((-0.225, 0.086), (-0.108, 0.082), (0.108, 0.078)):
        around(r, z, 0.022, 0.007, more=lambda d: P.rivets(d, 0.007, 0.03, 0.003, 'TB', 'steel'))
    knob(f, -0.352, (0.022, 0.022, 0.024), 'gold', y=y0)
    # A pipe from the boiler to the front.
    for s in (-1, 1):
        f.add('weapon', swept([(s * 0.070, y0 + 0.050, -0.20), (s * 0.108, y0 + 0.040, -0.10), (s * 0.106, y0 + 0.030, 0.10), (s * 0.064, y0 + 0.022, 0.20)], 0.0088), brass(lambda d: P.groove(d, np.mod(d.t, 0.05) - 0.025, 0.002, 0.0014), 0.8), closed=True, small=s > 0)
    slab(f, (0.015, 0.013, 0.30), at(0, -0.018, 0.085), lambda d: (d.lay('wood', colour=(0.10, 0.052, 0.026)), P.rivets(d, 0.012, 0.08, 0.004, 'LR', 'gold')), 0.006, share=0.7)
    for z in (0.375, -0.195):
        slab(f, (0.013, 0.026, 0.013), at(0, -0.045, z), iron(), 0.005, share=0.6)
    grip(f, -0.03, 0.02, 0.0195, line=[(0, -0.012, 0.012), (0, 0.030, 0.0), (0, 0.085, -0.030)], turns=9)
    grip(f, 0, 0, 0.0195, line=[(0, -0.012, 0.362), (0, 0.035, 0.362), (0, 0.078, 0.362)], turns=8)
    knob(f, -0.036, (0.022, 0.022, 0.014), 'gold', y=0.092, turn=spun(65, 0, 0))
    knob(f, 0.362, (0.022, 0.022, 0.012), 'gold', y=0.084, turn=spun(90, 0, 0))
    # Wheels that turn it all, on its right side.
    def wheel(x, y, z, r, teeth, wide, side=1, small=False):
        def g(u, v):
            a = 2 * PI * u
            t = step(-0.35, 0.35, np.sin(a * teeth)) * 0.16
            q = np.interp(v, [0, 0.10, 0.14, 0.62, 0.66, 0.88, 0.94, 1.0], [0.001, 0.22, 0.30, 0.66, 0.72, 1.0, 1.0, 0.98])
            h = np.interp(v, [0, 0.10, 0.14, 0.62, 0.66, 0.88, 0.94, 1.0], [1.5, 1.4, 0.4, 0.4, 1.0, 1.0, 0.7, -1.0]) * wide
            rr = r * q * (1 + t * step(0.70, 0.90, v))
            return np.stack([x - side * h, y + rr * np.cos(a), z + rr * np.sin(a)], -1)
        f.add('weapon', g, lambda d: (d.lay('gold', tone=0.72), d.lay('void', step(0.30, 0.20, np.abs(np.mod(d.u * 5, 1) - 0.5) * 2 * 0.5 + np.abs(d.v - 0.39) * 1.2)), P.pitted(d, 0.5)), closed=True, share=1.3, fine=1.2, small=small)
    wheel(-0.098, y0 - 0.005, 0.085, 0.064, 14, 0.008)
    wheel(-0.102, y0 - 0.004, 0.202, 0.040, 9, 0.008, small=True)
    wheel(0.100, y0 - 0.012, 0.130, 0.055, 12, 0.008, -1, small=True)
    f.add('weapon', swept([(-0.112, y0 - 0.005, 0.085), (-0.134, y0 - 0.020, 0.078), (-0.138, y0 - 0.075, 0.045)], 0.0088), iron(), closed=True)
    f.add('weapon', placed(P.dome((0.013, 0.013, 0.024), (0, PI)), at(-0.156, y0 - 0.076, 0.044, spun(0, 90, 0))), lambda d: d.lay('wood', colour=(0.12, 0.06, 0.03)), closed=True)
    return f


#: The two paths of each class are in classes/paths.ts.
WAYS = {'warrior': (maul, 'titan', 'forgemaster'), 'warlock': (rod, 'infernalist', 'plagueweaver'), 'ranger': (bow, 'deadeye', 'windrunner'), 'cleric': (sun, 'inquisitor', 'zealot'),
        'weaver': (five, 'archon', 'cryoarchitect'), 'artificer': (launcher, 'swarm', 'striker'), 'gravimancer': (sceptre, 'singularity', 'chronoblade'), 'reaper': (scythe, 'whirl', 'collector')}
ARMS = {f'{c}-arm{q}': make for c, (make, a, b) in WAYS.items() for q in ('', f'-{a}', f'-{b}', '-high')} | {'warrior-arm-blade': greatsword}

if __name__ == '__main__':
    out, *names = sys.argv[1:]
    for n in names:
        for k in [q for q in ARMS if n == 'all' or q == n or q.startswith(n + '-arm')]:
            ARMS[k](k).write(out)
