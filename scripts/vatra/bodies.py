"""The heroes, built plate by plate.

`f.slot` says to which place of the gear what follows belongs: it can be left out in the game when something else is worn there
(plates.SLOTS). What belongs to none is always there: sleeves, trousers. A face goes with the head: whoever puts on a hood gets it back from gear/wear.py.

python scripts/vatra/bodies.py OUT_DIR NAME ...
"""
import sys

import numpy as np

import armoury as A
import garb as G
import heads
import plates as P
from armoury import CHEST, HIPS, chain, hide, plate, shining, wool
from plates import PI, Figure, Loft, at, curve, lerp, on, placed, ribbon, soft, spun, step, swept, unit

RED = (0.070, 0.0072, 0.0075)
WINE = (0.060, 0.006, 0.008)
SOOT = (0.020, 0.018, 0.017)


def cuirass(f, dress, low=None, tone=None, keel=0.013, off=0.020, half=1.60, neck=0.345, arm=0.165):
    """Breast and back, and a second plate over the belly that ends in a point."""
    body = Loft([(-0.20, 0.146, 0.108, 0.096, 2.2), (-0.12, 0.146, 0.114, 0.095, 2.2), (-0.02, 0.162, 0.134, 0.106, 2.25), (0.09, 0.190, 0.160, 0.130, 2.35), (0.18, 0.206, 0.158, 0.146, 2.45), (0.26, 0.205, 0.134, 0.146, 2.4), (0.32, 0.165, 0.104, 0.126, 2.2), (0.37, 0.100, 0.080, 0.092, 2.0)],
                more=lambda th, z: keel * np.exp(-np.abs(th) / 0.10) * step(0.33, 0.15, z) + P.bump(th, z, PI - 0.42, 0.17, 0.30, 0.075, 0.009) + P.bump(th, z, -PI + 0.42, 0.17, 0.30, 0.075, 0.009) - 0.010 * np.exp(-((np.abs(th) - PI) / 0.10) ** 2) * step(-0.1, 0.05, z))

    def rim(u):
        a = np.abs(2 * u - 1) * half
        return lerp(neck - 0.012 * np.cos(np.clip(a / 0.7, 0, 1) * PI), arm, step(0.72, 1.32, a))
    f.add('chest', on(body, -half, half, rim, -0.075, lambda u, v: off + 0.002 * v), dress, free='LRT', thick=0.004, share=0.9)
    f.add('chest', on(body, PI - half, PI + half, lambda u: rim(u) + 0.012, -0.075, off), dress, free='LRT', thick=0.004, share=1.1)
    for mid, high, s in ((0, 0.145, 0.9), (PI, 0.095, 1.05)):
        f.add('chest', on(body, mid - 1.56, mid + 1.56, lambda u, high=high: lerp(high, 0.0, np.abs(2 * u - 1) ** 0.8), -0.150, lambda u, v: off + 0.0065 + 0.004 * v), low or dress, free='LRTB', thick=0.0035, share=s, second=None)
    # Where breast and back are strapped together.
    for s in (-1, 1):
        th = np.linspace(s * 1.05, s * 2.05, 9)
        for z in (0.06, -0.03):
            q, r = body(th, th * 0 + z, off + 0.006), body(th, th * 0 + z, off + 0.05)
            A.strap(f, 'chest', q, 0.022, (lambda k: (lambda p, t: k(t)))(curve(unit(r - q))), buckle_at=0.5, size=0.8, stuff='steel', holes=False)
    return body


def faulds(f, dress, n=3, z=0.115, drop=0.052, off=0.022, grow=0.007):
    for k in range(n):
        top = z - k * drop * 0.80
        f.add('hips', on(HIPS, 0, 2 * PI, top, lambda u, top=top: top - drop - 0.012 * np.cos(2 * PI * u) ** 2, lambda u, v, k=k: off + grow * k + 0.006 * v), dress, free='B', thick=0.0035, closed=True, share=0.9)


def tassets(f, dress, n=3, z=-0.02, drop=0.075, mid=-0.35, half=0.85, off=0.030, share=1.0):
    """Plates that hang from the belt over the thighs."""
    for k in range(n):
        top = z - k * drop * 0.86
        f.add('thigh_r', on(A.THIGH, lambda v, k=k: mid - half * (1 - 0.05 * (k + v)), lambda v, k=k: mid + half * (1 - 0.05 * (k + v)), top, lambda u, top=top, k=k: top - drop - (0.030 * (1 - (2 * u - 1) ** 2) if k == n - 1 else 0.0), lambda u, v, k=k: off + 0.005 * k + 0.005 * v), dress, free='LRB', thick=0.0035, mirror='thigh_l', share=share)


def gorget(f, dress, n=3, z=0.335, r=0.098):
    k3 = Loft([(-0.06, r + 0.060, r + 0.030, r + 0.045), (-0.02, r + 0.018, r + 0.002, r + 0.008), (0.03, r - 0.006, r - 0.012, r - 0.008), (0.10, r - 0.006, r - 0.006, r - 0.006)])
    f.add('chest', placed(on(k3, 0, 2 * PI, 0.0, -0.055, 0.004), at(0, 0.004, z)), dress, closed=True, free='TB', thick=0.0035)
    for k in range(n - 1):
        f.add('chest', placed(on(k3, 0, 2 * PI, 0.036 + 0.026 * k, 0.000 + 0.026 * k, lambda u, v, k=k: 0.0015 * (k + 1) + 0.003 * (1 - v)), at(0, 0.002 - 0.003 * k, z)), dress, closed=True, free='T', thick=0.003, second=('neck', lambda p, k=k: np.full(p.shape[:-1], 0.35 * (k + 1))))


def warrior():
    f = Figure('warrior', 2048, (24000, 4200), dict(size=None), seed=3)
    tone = dict(tone=0.27, polish=0.55, rust=0.34)
    trimmed = plate(**tone, trim='gold', wide=0.017, pattern='braid', rivet=(0.027, 0.045, 0.0040, 'steel'))
    bare = plate(**tone, rivet=(0.010, 0.040, 0.0036, 'steel'))
    edge = plate(**tone, trim='gold', wide=0.0085, sides='B', rivet=(0.018, 0.05, 0.0034, 'gold'))
    small = plate(**tone, roll=0.0016, dent=0.4)

    def back(d):
        P.ridge(d, d.s - d.wide / 2, 0.004, 0.0020)
        for k in (0.25, 0.5, 0.75):
            P.groove(d, (d.s - d.wide / 2) - (k - 0.5) * 2 * d.wide * 0.20 * (1 + (1 - d.v)), 0.0022, 0.0011)
    chest = plate(**tone, trim='gold', wide=0.017, sides='LRT', pattern='braid', rivet=(0.027, 0.05, 0.004, 'steel'), more=back)

    def fan(d):
        # Folds that open like a shell from the point in the middle.
        a = np.arctan2(d.s - d.wide / 2, d.long * 1.5 - d.t) * 0.5
        P.flutes(d, a, 0.085, 0.0024, step(0.02, 0.04, d.edge()))
    belly = plate(**tone, trim='gold', wide=0.012, sides='T', rivet=(0.020, 0.04, 0.0036, 'gold'), more=fan)

    mail = chain(0.0105, 0.27, 0.30)
    A.trousers(f, wool((0.040, 0.034, 0.030), fade=0.4), 0.004)
    A.sleeve(f, mail, off=0.010, folds=0.0025, end=-0.50)
    f.slot = 'chest'
    A.skirt(f, wool(SOOT, rag=0.07, dirty=0.8, low=0.35), long=0.66, off=0.004, folds=0.024, waves=7, seed=4, spread=0.05, share=0.75)
    A.skirt(f, chain(0.0105, 0.27, 0.35, dags=0.034), long=0.38, off=0.017, folds=0.010, waves=8, seed=2, spread=0.018, share=1.0, top=-0.02)
    cuirass(f, chest, belly)
    f.add('hips', on(HIPS, 0, 2 * PI, 0.20, 0.05, 0.010), mail, closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.7)
    faulds(f, edge, 3)
    tassets(f, trimmed, 2, z=-0.055, drop=0.105)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.045, 0.036, 0.042, tilt=0.012, plates=7)
    A.belt(f, 'hips', HIPS, -0.012, 0.044, 0.030, tilt=-0.040, sag=-0.010, buckled=False)
    A.pouch(f, 'hips', at(-0.165, 0.115, -0.070, spun(0, 0, -125)), 1.05)
    A.pouch(f, 'hips', at(0.150, 0.135, -0.055, spun(0, 0, 140)), 0.85)
    f.slot = 'chest'
    gorget(f, plate(**tone, trim='gold', wide=0.007, sides='T'))
    f.slot = 'shoulders'
    A.pauldron(f, trimmed, 3, 1.10, lame=edge, tall=0.052)
    f.slot = 'chest'
    A.couter(f, trimmed, 1.02)
    f.slot = 'hands'
    A.vambrace(f, plate(**tone, trim='gold', wide=0.008, rivet=(0.016, 0.03, 0.003, 'steel')), 0.013, -0.050, -0.215)
    A.gauntlet(f, plate(**tone, trim='gold', wide=0.010, sides='T', rivet=(0.018, 0.03, 0.003, 'steel')), small)
    f.slot = 'feet'
    A.cuisse(f, bare)
    A.poleyn(f, trimmed, 1.02)
    A.greave(f, plate(**tone, trim='gold', wide=0.010, rivet=(0.018, 0.035, 0.003, 'steel')))
    A.boot(f, hide((0.030, 0.018, 0.012), sew=False))
    A.sabaton(f, small)
    f.slot = 'cloak'
    # The cloak lies over the shoulders in a thick roll, and falls from there.
    red = wool(RED, rag=0.085, dirty=1.0, low=0.62, fade=0.8)
    A.cloak(f, red, half=1.30, long=1.20, waves=8, seed=5, folds=0.046, spread=0.09, top=0.002)
    roll = curve([(-0.150, -0.075, 0.262), (-0.165, 0.010, 0.318), (-0.120, 0.095, 0.335), (0.0, 0.140, 0.325), (0.120, 0.095, 0.335), (0.165, 0.010, 0.318), (0.150, -0.075, 0.262)])
    f.add('chest', swept(roll, lambda t: 0.020 + 0.012 * np.sin(np.clip(t, 0, 1) * PI) + 0.003 * np.sin(t * 40), flat=0.8, up=(0, 0, 1), twist=lambda t: 9 * t, tips=(0.04, 0.04)), wool(RED, fade=0.5, low=0, creases=2.2), closed=True, share=0.9)
    for s in (-1, 1):
        f.add('chest', placed(P.dome((0.026, 0.026, 0.012), (0, PI / 2)), at(s * 0.150, -0.088, 0.252, spun(78, 0, s * 22))), lambda d: (d.lay('gold'), P.groove(d, d.long - d.t - 0.007, 0.0016, 0.0014), setattr(d, 'h', d.h + np.sin(d.u * 2 * PI * 8) * 0.0012 * step(0.2, 0.5, d.v) * step(0.85, 0.7, d.v))), closed=True, fine=1.5)
    f.slot = 'head'
    helm(f, tone)
    return f


def helm(f, tone):
    """A pointed bowl with a comb, a visor like a keel, and a plume from the nape."""
    bowl = Loft([(-0.02, 0.100, 0.118, 0.118), (0.06, 0.106, 0.124, 0.124), (0.14, 0.107, 0.124, 0.128), (0.20, 0.098, 0.110, 0.118), (0.25, 0.076, 0.082, 0.092), (0.285, 0.046, 0.048, 0.055), (0.305, 0.016, 0.016, 0.018), (0.312, 0.0005, 0.0005, 0.0005)], more=lambda th, z: 0.012 * np.exp(-(np.abs(np.sin(th)) / 0.10) ** 2) * step(0.02, 0.16, z) * step(0.311, 0.28, z))
    gold = dict(trim='gold', wide=0.011)

    def comb(d):
        x = np.minimum(np.abs(d.s - d.wide / 2), np.minimum(d.s, d.wide - d.s))
        P.groove(d, x - 0.011, 0.0018, 0.0012)
        for k in range(6):
            P.groove(d, (np.mod(d.u * 6 + 0.5, 1) - 0.5) * d.wide / 6 * (0.5 + 0.5 * d.v), 0.0016, 0.0009)
    f.add('head', on(bowl, 0, 2 * PI, 0.3118, 0.128, 0.004), plate(**tone, trim='gold', wide=0.016, sides='B', pattern='braid', more=comb, rivet=(0.024, 0.03, 0.003, 'gold')), closed=True, free='B', thick=0.0035, share=1.35)
    # The nape in hoops.
    for k in range(3):
        z = 0.128 - 0.040 * k
        f.add('head', on(bowl, 0.95, 2 * PI - 0.95, z, z - 0.052, lambda u, v, k=k: 0.001 + 0.006 * k + 0.004 * v + 0.010 * step(1, 3, k + v)), plate(**tone, trim='gold', wide=0.006, sides='B', rivet=(0.013, 0.05, 0.003, 'steel')), free='LRB', thick=0.003, share=1.2)
    # The visor: two flat sides that meet in front.
    def visor(u, v):
        a = lerp(-1.32, 1.32, u)
        z = lerp(0.196 - 0.040 * np.abs(2 * u - 1) ** 1.5, -0.048 + 0.022 * np.abs(2 * u - 1) ** 2, v)
        w = np.abs(np.sin(a))
        out = soft((0, 0.128), (0.35, 0.150), (0.55, 0.156), (0.8, 0.140), (1, 0.120))(v)
        y = -out * (1 - 0.52 * w ** 1.25) + 0.004
        return np.stack([np.sign(a) * w * (0.119 + 0.004 * np.sin(PI * v)), y, z], -1)

    def slits(d):
        x, z = d.at[..., 0], d.at[..., 2]
        eye = np.maximum(np.abs(z - 0.128 + 0.10 * np.abs(x)) - 0.0068, np.abs(np.abs(x) - 0.052) - 0.040)
        d.h += np.exp(-(np.clip(eye, 0, 1) / 0.0045) ** 2) * 0.0028
        P.ridge(d, x, 0.004, 0.003)
        hole = step(0.0007, -0.0007, eye)
        for i in range(5):
            for k in range(3):
                hole = np.maximum(hole, step(0.0052, 0.0040, np.hypot(np.abs(x) - 0.026 - 0.0145 * i, (z - 0.066 + 0.021 * k + 0.004 * i))))
        d.h -= hole * 0.004
        d.lay('void', hole)
    f.add('head', visor, plate(**tone, **gold, more=slits, rivet=(0.017, 0.04, 0.003, 'steel')), free='LRTB', thick=0.0035, face=(0, -1, 0), share=1.5, fine=1.3)
    for s in (-1, 1):
        f.add('head', placed(P.dome((0.015, 0.015, 0.009), (0, PI / 2)), at(s * 0.115, -0.018, 0.150, spun(0, 90 * s, 0))), lambda d: (d.lay('gold'), P.groove(d, d.long - d.t - 0.006, 0.0015, 0.0012)), closed=True, small=True)
    f.add('head', P.dome((0.092, 0.100, 0.13), (0, PI)), lambda d: d.lay('void'), closed=True, share=0.12)
    # The plume: a row of tufts along the comb that falls down behind.
    line = curve([(0, 0.010, 0.318), (0, 0.075, 0.352), (0, 0.140, 0.325), (0, 0.185, 0.240), (0, 0.200, 0.120), (0, 0.195, 0.0)])
    rng = np.random.default_rng(4)
    for k in range(13):
        t0 = 0.02 + 0.050 * k
        side = (k % 3 - 1) * 0.55 + rng.uniform(-0.2, 0.2)
        p = line(t0)
        d = unit(line(min(1, t0 + 0.05)) - line(max(0, t0 - 0.02)))
        up = np.array([side * 0.6, -d[2], d[1]])
        up = up / np.linalg.norm(up) * (1 if np.dot(up, (0, 0.4, 1)) > 0 else -1)
        l = rng.uniform(0.15, 0.20) * (1 - 0.25 * t0)
        pts = [p - up * 0.012, p + up * 0.022 + d * l * 0.30, p + up * 0.026 + d * l * 0.68 - np.array([0, 0, 0.016]), p + up * 0.004 + d * l - np.array([0, 0, 0.055])]
        f.add('head', swept(pts, soft((0, 0.010), (0.3, 0.021), (0.7, 0.017), (1, 0.002)), flat=0.6, up=np.cross(d, up) + 1e-4), lambda d: (d.lay('hair', colour=(0.095, 0.0085, 0.009)), setattr(d, 'h', d.h + P.noise(np.stack([d.s * 22, d.t * 0.7, d.s * 0], -1), 0.05, 121, 3) * 0.0022)), closed=True, share=0.8, fine=0.7, small=k % 2 == 1, second=None)


PURPLE, EMBER = (0.038, 0.013, 0.050), (0.150, 0.030, 0.007)
GREEN, UMBER = (0.026, 0.044, 0.019), (0.070, 0.036, 0.019)
LINEN, TEAL, OCHRE = (0.27, 0.205, 0.125), (0.012, 0.055, 0.070), (0.215, 0.115, 0.036)
NIGHT = (0.013, 0.025, 0.078)


def legs(f, cloth=(0.034, 0.030, 0.028), leather=UMBER, cuff=None, high=-0.10, off=0.004, wide=0.004):
    A.trousers(f, wool(cloth, fade=0.4), off)
    f.slot = 'feet'
    A.boot(f, hide(leather, sew=False), shaft=hide(leather), high=high, wide=wide, cuff=cuff)


def warlock():
    f = Figure('warlock', 2048, (22500, 4000), dict(size=None), seed=13)
    purple, black = wool(PURPLE, fade=0.6), wool((0.017, 0.016, 0.017), fade=0.5)
    ember = lambda d: (d.lay('gold', tone=0.9), P.border(d, 0.0, 0.0, '', 'gold'))
    legs(f, leather=(0.032, 0.020, 0.015))
    f.slot = 'chest'
    # Under the robe burns the lining, and the hem has been too near to the fire.
    def coal(d):
        d.lay('light', step(0.03, 0.0, d.b + 0.02 * P.noise(d.at, 0.03, 5)) * step(-0.1, 0.3, P.noise(d.at, 0.05, 8)), colour=(1.0, 0.24, 0.03), power=0.8)
    A.skirt(f, wool(EMBER, rag=0.05, fade=0.5, dirty=0.7, low=0.35), long=0.95, off=0.006, folds=0.018, waves=8, seed=1, spread=0.055, share=0.8)
    A.skirt(f, wool(PURPLE, rag=0.075, dirty=0.95, low=0.42, fade=0.7, more=coal), long=0.97, off=0.022, folds=0.030, waves=8, seed=1, spread=0.090, open_=0.30, share=1.0, free='', thick=0.0)
    G.shirt(f, purple, 0.016, 0.004, seed=1)
    # Two bands of signs run down in front.
    trim = lambda d: (wool((0.020, 0.012, 0.020), fade=0.3)(d), P.border(d, 0.006, 0.0012, 'LR', 'gold'), d.lay('gold', step(0.45, 0.60, P.PATTERNS['leaves'](d.t, d.s - d.wide / 2, 0.034)) * step(0.008, 0.011, d.edge('LR')), tone=0.8), setattr(d, 'h', d.h + P.PATTERNS['leaves'](d.t, d.s - d.wide / 2, 0.034) * 0.0010))
    for s in (-1, 1):
        G.strip(f, trim, x=s * 0.075, wide=0.050, long=0.72, out=0.176, z=0.03, seed=2 + s, lean=s * 0.045)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.045, 0.030, 0.046, tilt=0.012, plates=5)
    A.belt(f, 'hips', HIPS, -0.005, 0.036, 0.024, tilt=0.045, sag=-0.008, buckled=False)
    G.tome(f, at(-0.205, -0.030, -0.075, spun(4, 10, -72)), size=1.05)
    A.pouch(f, 'hips', at(0.180, 0.055, -0.045, spun(0, 0, 112)), 1.0)
    for k, a in enumerate((0.55, 0.80, 1.05)):
        q = HIPS(np.array([a]), np.array([0.0]), 0.052)[0]
        G.flask(f, 'hips', at(q[0], q[1], -0.045 - 0.008 * k, spun(0, 0, np.degrees(a))), ((1.0, 0.30, 0.05), (0.45, 0.85, 0.12), (0.62, 0.20, 1.0))[k], 1.05, 0.28)
    f.slot = ''
    A.sleeve(f, purple, off=0.013, folds=0.0045, end=-0.42)
    f.slot = 'hands'
    G.bell_sleeve(f, wool(PURPLE, band=None, fade=0.6, dirty=0.6, low=0.10, more=lambda d: P.border(d, 0.014, 0.0012, 'B', 'gold', 'waves', tone=0.8)), seed=3)
    f.slot = ''
    A.sleeve(f, black, off=0.003, folds=0.003, end=-0.545, top=-0.26, share=0.6)
    f.slot = 'hands'
    G.wraps(f, 'fore_r', A.FORE, -0.175, -0.285, wool((0.045, 0.036, 0.028)), 0.006, 6, 'fore_l')
    A.hand(f, hide((0.034, 0.022, 0.017), sew=False), big=0.98)
    f.slot = 'shoulders'
    # Torn cloth over the shoulders, and the bones of small things on a cord.
    rag = lambda th: 0.135 - 0.030 * np.cos(th * 5 + 1) - 0.020 * np.sin(th * 9)
    A.mantle(f, wool((0.020, 0.019, 0.020), rag=0.05, dirty=0.4, fade=0.7), z0=0.350, off=0.036, folds=0.008, seed=3, low=rag, spread=0.022, waves=9)
    A.mantle(f, wool((0.026, 0.012, 0.030), rag=0.035, dirty=0.3, fade=0.6), z0=0.362, off=0.046, folds=0.008, seed=7, low=lambda th: 0.215 - 0.020 * np.cos(th * 4), spread=0.014, waves=11)
    f.slot = 'head'
    G.scarf(f, wool((0.022, 0.020, 0.021), fade=0.6), z=0.318, r=0.004, fat=0.026, turns=2, seed=2)
    f.slot = 'shoulders'
    th = np.linspace(-1.25, 1.25, 9)
    neck = CHEST(th, 0.225 - 0.070 * np.cos(th) ** 2, 0.075)
    f.add('chest', swept(neck, 0.0030), hide((0.05, 0.03, 0.02), sew=False), closed=True, fine=0.6)
    for k in range(1, 8):
        q = neck[k]
        f.add('chest', placed(P.dome((0.008, 0.007, 0.022 if k % 2 else 0.014), (0, PI), power=2.3), at(q[0], q[1] - 0.004, q[2] - 0.018, spun(-12, 0, np.degrees(th[k])))), G.bony(), closed=True, fine=0.6, small=k % 2 == 0)
    G.skull(f, m=at(0, -0.268, 0.095, spun(10, 0, 0), 0.32), joint='chest', eyes=(1.0, 0.3, 0.05), jaw=False, share=1.4)
    f.slot = 'head'
    # An old face in the shade of the hat.
    heads.face(f, 'warlock')
    heads.beard(f, (0.330, 0.315, 0.290))
    G.mane(f, (0.200, 0.188, 0.168), z1=-0.120, half=2.15, seed=6)
    felt = wool((0.032, 0.012, 0.042), fade=0.8, dirty=0.4, low=0.0, creases=1.7)
    G.cone_hat(f, felt, wool((0.032, 0.012, 0.042), fade=0.8, dirty=0.3, low=0.0, creases=1.3, more=lambda d: (P.border(d, 0.007, 0.0012, 'B', 'gold', tone=0.7), P.torn(d, 0.012, 0.03))), lambda d: (d.lay('leather', colour=(0.050, 0.026, 0.016)), P.grain(d), P.border(d, 0.005, 0.0012, 'TB', 'gold'), P.rivets(d, 0.019, 0.045, 0.0045, 'T', 'gold')), lift=0.120, back=0.20)
    A.buckle(f, 'head', at(-0.080, -0.098, 0.210, spun(-25, 0, -40)), 1.3)
    # A feather that was black once.
    f.add('head', ribbon([(0.098, -0.062, 0.197), (0.135, -0.020, 0.264), (0.160, 0.060, 0.310), (0.165, 0.150, 0.300)], lambda t: 0.004 + 0.042 * np.sin(np.clip(t * 1.05 + 0.05, 0, 1) * PI) ** 0.7, (1, -0.2, 0.3)), lambda d: (d.lay('hair', colour=(0.030, 0.022, 0.040)), P.ridge(d, d.s - d.wide / 2, 0.003, 0.002), setattr(d, 'h', d.h + np.sin((d.t + np.abs(d.s - d.wide / 2) * 1.3) * 900) * 0.0004), P.torn(d, 0.012, 0.02, sides='LR')), face=(1, -0.2, 0.3), share=1.3, fine=1.2)
    return f


def ranger():
    f = Figure('ranger', 2048, (23000, 4100), dict(size=None), seed=23)
    green = wool(GREEN, fade=0.7)
    brown, black = hide(UMBER), hide((0.030, 0.019, 0.013))
    legs(f, (0.036, 0.032, 0.026), (0.060, 0.031, 0.017), cuff=hide((0.075, 0.042, 0.024)), high=-0.055)
    for k, z in enumerate((-0.165, -0.265, -0.365)):
        p, n = A.around(A.SHIN, z, 0.013, 0, 2 * PI, 17)
        nk = curve(n)
        A.strap(f, 'shin_r', p, 0.018, lambda q, t, nk=nk: nk(t), (0.032, 0.018, 0.012), buckle_at=0.25, size=0.65, mirror='shin_l', holes=False, stuff='steel')
    A.cuisse(f, hide((0.052, 0.028, 0.016), more=lambda d: P.border(d, 0.010, 0.0014, '', 'leather', 'waves', colour=(0.075, 0.042, 0.024))), 0.013, -0.110, -0.360, 1.5)
    A.poleyn(f, hide((0.060, 0.032, 0.018)), 0.90, wing=False)
    f.slot = 'chest'
    G.shirt(f, green, 0.012, 0.004, seed=2)
    # A jerkin of leather in scales, laced in front.
    def scales(d):
        d.lay('leather', colour=UMBER)
        k = d.t / 0.030
        i = np.floor(k)
        c = np.mod(d.s / 0.036 + 0.5 * np.mod(i, 2), 1) - 0.5
        q = (k - i) + 1.4 * c * c
        d.h += np.where(q < 1, 0.0022 * q, 0.0022 * (q - 1) * 0.3) - step(0.90, 1.0, q) * step(1.12, 1.0, q) * 0.0020
        P.grain(d, 0.6)
        P.border(d, 0.013, 0.0018, '', 'leather', 'waves', colour=(0.034, 0.019, 0.012))
        P.rivets(d, 0.0065, 0.036, 0.003, 'LRTB', 'gold')
    rim = lambda u: lerp(0.330, 0.150, step(0.60, 1.0, np.abs(2 * u - 1)))
    for mid in (0, PI):
        f.add('chest', on(CHEST, mid - 1.50, mid + 1.50, rim, -0.185, lambda u, v: 0.024 + 0.004 * v), scales, free='LRTB', thick=0.005, share=1.05)
    for s in (-1, 1):
        for z in (0.05, -0.05, -0.14):
            th = np.linspace(s * 1.20, s * 1.94, 7)
            q, r = CHEST(th, th * 0 + z, 0.030), CHEST(th, th * 0 + z, 0.07)
            A.strap(f, 'chest', q, 0.018, (lambda k: (lambda p, t: k(t)))(curve(unit(r - q))), buckle_at=0.5, size=0.7, stuff='steel', holes=False)
    for s in (-1, 1):
        mid = s * 0.62
        f.add('hips', on(HIPS, mid - 0.60, mid + 0.60, 0.030, lambda u, s=s: -0.215 - 0.050 * np.sin(PI * u), lambda u, v: 0.030 + 0.030 * v), scales, free='LRB', thick=0.005, share=1.0, second=('robe_r' if s < 0 else 'robe_l', lambda p: 0.75 * step(0.0, -0.22, p[..., 2])))
    f.add('hips', on(HIPS, PI - 1.15, PI + 1.15, 0.030, -0.235, lambda u, v: 0.028 + 0.028 * v), brown, free='LRB', thick=0.005, share=0.8)
    A.skirt(f, wool(GREEN, rag=0.06, dirty=0.8, low=0.25, fade=0.7), long=0.42, off=0.012, folds=0.014, waves=8, seed=6, spread=0.040, share=0.75)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.050, 0.036, 0.044, tilt=0.010, plates=4)
    A.belt(f, 'hips', HIPS, 0.000, 0.048, 0.026, tilt=-0.050, sag=-0.006, buckled=False)
    A.pouch(f, 'hips', at(-0.130, -0.150, -0.045, spun(0, 0, -38)), 0.95)
    A.pouch(f, 'hips', at(-0.195, -0.030, -0.055, spun(0, 0, -80)), 1.05)
    A.pouch(f, 'hips', at(-0.120, 0.165, -0.035, spun(0, 0, -146)), 0.90)
    # A long knife at the left hip.
    knife(f, at(0.205, 0.015, 0.00, spun(-24, -6, 8)))
    f.slot = 'chest'
    G.bandolier(f, off=0.032, side=1, wide=0.044)
    f.slot = ''
    A.sleeve(f, green, off=0.010, folds=0.0045, end=-0.50)
    f.slot = 'hands'
    A.vambrace(f, hide((0.066, 0.034, 0.018), more=lambda d: (P.border(d, 0.010, 0.0014, 'TB', 'leather', 'waves', colour=(0.034, 0.019, 0.012)), [P.groove(d, (np.mod(d.t / 0.030 + s * d.s / 0.030, 1) - 0.5) * 0.030, 0.0014, 0.0008) for s in (-1, 1)])), 0.014, -0.045, -0.240)
    for z in (-0.080, -0.145, -0.210):
        p, n = A.around(A.FORE, z, 0.020, 0, 2 * PI, 15)
        nk = curve(n)
        A.strap(f, 'fore_r', p, 0.014, lambda q, t, nk=nk: nk(t), (0.032, 0.018, 0.012), buckle_at=0.75, size=0.55, mirror='fore_l', holes=False, stuff='steel')
    A.hand(f, black, big=1.0)
    f.slot = 'shoulders'
    A.pad(f, scales, share=0.9)
    f.slot = 'cloak'
    A.cloak(f, wool(GREEN, rag=0.085, dirty=0.9, low=0.40, fade=0.8), half=1.42, long=0.98, waves=9, seed=8, folds=0.036, spread=0.07, top=0.004)
    f.slot = 'shoulders'
    A.mantle(f, wool(GREEN, rag=0.040, dirty=0.4, low=0.05, fade=0.8), z0=0.376, off=0.046, folds=0.010, seed=4, low=lambda th: 0.140 - 0.035 * np.cos(th) + 0.018 * np.sin(5 * th), spread=0.028, waves=10)
    f.add('chest', placed(P.dome((0.024, 0.024, 0.010), (0, PI / 2)), at(0, -0.196, 0.275, spun(68, 0, 0))), lambda d: (d.lay('gold'), P.groove(d, d.long - d.t - 0.006, 0.0016, 0.0014), setattr(d, 'h', d.h + np.sin(d.u * 2 * PI * 5) * 0.0016 * step(0.15, 0.5, d.v) * step(0.85, 0.7, d.v))), closed=True, fine=1.4)
    f.slot = ''
    quiver(f)
    f.slot = 'head'
    heads.face(f, 'ranger')
    heads.fringe(f, 'ranger')
    G.hood(f, wool(GREEN, fade=0.8, dirty=0.2, low=0.0, creases=1.5, more=lambda d: P.stitches(d, 0.008, 0.010, 'LR', (0.10, 0.11, 0.05))), 1.0, 0.018, 0.86, seed=2)
    return f


def knife(f, m, long=0.34, joint='hips'):
    """A long knife in its sheath."""
    body = Loft([(-long, 0.006, 0.004, 0.004, 2.4), (-long + 0.03, 0.014, 0.008, 0.008, 2.6), (-0.02, 0.022, 0.012, 0.012, 2.8), (0.0, 0.022, 0.012, 0.012, 2.8)])
    f.add(joint, placed(on(body, 0, 2 * PI, 0.0, -long + 0.0004), m), lambda d: (hide((0.042, 0.022, 0.014))(d), d.lay('steel', step(0.86, 0.87, d.v) + step(0.10, 0.09, d.v), tone=0.24), P.groove(d, d.v * long - 0.036, 0.002, 0.001)), closed=True, copies=None, fine=1.1)
    f.add(joint, placed(swept([(0, 0, 0.115), (0, 0, 0.06), (0, 0, 0.012)], 0.0125, flat=0.8), m), lambda d: (d.lay('leather', colour=(0.055, 0.030, 0.018)), setattr(d, 'h', d.h + (np.sin(np.mod(d.v * 9 + d.u, 1) * PI) ** 0.5) * 0.0018)), closed=True, fine=0.9)
    f.add(joint, placed(swept([(-0.042, 0, 0.004), (0, 0, 0.010), (0.042, 0, 0.004)], lambda t: 0.0075 + 0.004 * np.abs(2 * t - 1) ** 3, up=(0, 0, 1)), m), lambda d: d.lay('gold', tone=0.85), closed=True, fine=0.8)
    f.add(joint, placed(P.dome((0.017, 0.013, 0.014), (0, PI)), m @ at(0, 0, 0.122)), lambda d: d.lay('gold', tone=0.85), closed=True, fine=0.8)


def quiver(f):
    m = at(-0.055, 0.215, 0.060, spun(10, 26, 0))
    body = Loft([(-0.30, 0.044, 0.036, 0.036, 2.3), (-0.29, 0.050, 0.041, 0.041, 2.3), (0.0, 0.056, 0.046, 0.046, 2.3), (0.24, 0.066, 0.054, 0.054, 2.3), (0.27, 0.070, 0.057, 0.057, 2.3)])
    f.add('chest', placed(on(body, PI, 3 * PI, 0.27, -0.299), m), hide((0.074, 0.037, 0.019), more=lambda d: (P.border(d, 0.022, 0.0014, 'TB', 'gold', 'waves', tone=0.85), [P.groove(d, d.v * d.long - q, 0.002, 0.0014) for q in (0.19, 0.38)], d.lay('leather', step(0.19, 0.20, d.v) * step(0.27, 0.26, d.v) * 0.9, colour=(0.032, 0.018, 0.012)))), closed=True, free='T', thick=0.005, share=1.1, into=0.03)
    f.add('chest', placed(P.turned([(0.001, 0.0), (0.060, 0.0)], deep=0.8), m @ at(0, 0, 0.235)), lambda d: d.lay('void'), closed=True, share=0.2, face=(0, 0, 1))
    rng = np.random.default_rng(6)
    spots = [(0.030, 0.0), (0.008, 0.026), (-0.026, 0.016), (-0.032, -0.012), (0.0, -0.022), (0.026, -0.024), (0.038, 0.020)]
    for i, (x, y) in enumerate(spots):
        z = 0.330 + rng.uniform(-0.02, 0.055)
        lean = spun(rng.uniform(-5, 5), rng.uniform(-6, 6), rng.uniform(0, 360))
        k = m @ at(x, y, z, lean)
        f.add('chest', placed(swept([(0, 0, 0.020), (0, 0, -0.06), (0, 0, -0.13)], 0.0042), k), lambda d: d.lay('wood', colour=(0.16, 0.10, 0.05)), closed=True, fine=0.4, share=0.6, small=i > 3)
        for j in range(3):
            q = spun(0, 0, 120 * j)
            f.add('chest', placed(lambda u, v: np.stack([u * 0, 0.003 + u * 0.021 * np.sin(np.clip(v * 0.92 + 0.10, 0, 1) * PI) ** 0.6, lerp(0.012, -0.072, v) - 0.014 * u], -1), k @ at(0, 0, 0, q)), lambda d, i=i: (d.lay('hair', colour=((0.34, 0.27, 0.17), (0.20, 0.035, 0.022), (0.30, 0.24, 0.16))[i % 3]), setattr(d, 'h', d.h + np.sin((d.t + d.s * 0.7) * 1100) * 0.0003)), face=k[:3, :3] @ q @ np.array([1.0, 0, 0]), share=0.9, fine=0.5, small=i > 3 or j == 2)


def cleric():
    f = Figure('cleric', 2048, (23500, 4100), dict(size=None), seed=33)
    linen = wool(LINEN, fade=0.6)
    tone = dict(tone=0.40, polish=0.72, rust=0.12, tint=(1.0, 0.97, 0.90))
    legs(f, (0.075, 0.058, 0.040), (0.066, 0.036, 0.021))
    A.greave(f, plate(**tone, trim='gold', wide=0.010))
    f.slot = 'chest'
    A.skirt(f, wool((0.090, 0.012, 0.011), rag=0.045, dirty=0.8, low=0.30, fade=0.5), long=0.94, off=0.008, folds=0.018, waves=8, seed=11, spread=0.055, share=0.7)
    A.skirt(f, wool(LINEN, dirty=1.0, low=0.42, fade=0.6, rag=0.028, more=lambda d: (None)), long=0.90, off=0.024, folds=0.030, waves=8, seed=11, spread=0.085, share=1.0, open_=0.34)
    G.shirt(f, linen, 0.012, 0.004, seed=5)
    # Under it a coat of mail, over it a breastplate with a rising sun.
    f.add('hips', on(HIPS, 0, 2 * PI, 0.20, -0.06, 0.018), chain(0.0105, 0.36, 0.15, (1.0, 0.93, 0.78)), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.7)

    def sun(d):
        P.ridge(d, d.s - d.wide / 2, 0.003, 0.0012)
        x, z = d.at[..., 0], d.at[..., 2] - 0.105
        r, a = np.hypot(x, z), np.arctan2(z, x)
        half = step(-0.002, 0.002, z)
        ray = np.cos(a * 14 + PI) * 0.5 + 0.5
        k = np.clip(step(0.036, 0.034, r) + step(0.043, 0.046, r) * step(0.110, 0.104, r) * step(0.30 + 0.55 * step(0.05, 0.11, r), 0.45 + 0.55 * step(0.05, 0.11, r), ray), 0, 1) * half
        k = np.maximum(k, step(0.0035, 0.0025, np.abs(z + 0.006)) * step(0.105, 0.100, np.abs(x))) * (d.at[..., 1] < 0)
        d.h += k * 0.0018
        d.lay('gold', k, tone=1.05)
    cuirass(f, plate(**tone, trim='gold', wide=0.016, sides='LRT', pattern='leaves', more=sun), plate(**tone, trim='gold', wide=0.012, sides='T'), keel=0.008, off=0.024)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.045, 0.034, 0.046, colour=(0.080, 0.040, 0.022), tilt=0.010, plates=6)
    f.slot = 'chest'
    # The stole: two bands from the neck to the knees.
    red = lambda d: (wool((0.120, 0.012, 0.012), fade=0.4)(d), P.border(d, 0.008, 0.0012, '', 'gold', None), d.lay('gold', step(0.50, 0.62, P.PATTERNS['leaves'](d.t, d.s - d.wide / 2, 0.050)) * step(0.012, 0.014, d.edge()) * step(d.long - 0.17, d.long - 0.15, d.t), tone=0.95), P.rivets(d, 0.004, 0.012, 0.0024, 'B', 'gold'))
    for s in (-1, 1):
        G.strip(f, red, x=s * 0.090, wide=0.068, long=0.62, out=0.184, z=0.02, seed=5 + s, lean=s * 0.020)
        th = np.array([s * 2.7, s * 2.1, s * 1.55, s * 1.05, s * 0.72, s * 0.56, s * 0.50, s * 0.48])
        z = np.array([0.340, 0.352, 0.350, 0.325, 0.255, 0.130, 0.0, -0.135])
        off = np.array([0.046, 0.044, 0.046, 0.046, 0.054, 0.056, 0.052, 0.046])
        p, q = CHEST(th, z, off), CHEST(th, z, off + 0.05)
        q[:3, 2] += 0.05
        nk = curve(unit(q - p))
        f.add('chest', ribbon(p, 0.066, lambda a, t, nk=nk: nk(t)), red, free='LR', thick=0.004, share=1.1, fine=1.1)
    f.slot = 'belt'
    G.tome(f, at(-0.215, 0.020, -0.090, spun(2, 8, -88)), (0.060, 0.012, 0.012), size=1.1)
    G.flask(f, 'hips', at(0.200, -0.060, -0.055, spun(0, 0, 70)), (1.0, 0.72, 0.28), 1.3, 0.6)
    A.pouch(f, 'hips', at(0.180, 0.080, -0.045, spun(0, 0, 118)), 0.95)
    f.slot = ''
    A.sleeve(f, chain(0.0105, 0.36, 0.15, (1.0, 0.93, 0.78)), off=0.010, folds=0.002, end=-0.40)
    f.slot = 'hands'
    G.bell_sleeve(f, wool(LINEN, fade=0.6, dirty=0.6, low=0.10, more=lambda d: P.border(d, 0.020, 0.0012, 'B', 'gold', 'leaves', tone=0.9)), b=0.105, seed=6)
    A.vambrace(f, plate(**tone, trim='gold', wide=0.009), 0.008, -0.10, -0.250)
    A.hand(f, hide((0.075, 0.042, 0.026), sew=False), big=0.98)
    f.slot = 'shoulders'
    A.pauldron(f, plate(**tone, trim='gold', wide=0.017, pattern='leaves', rivet=(0.027, 0.05, 0.0036, 'gold')), 2, 1.02, lame=plate(**tone, trim='gold', wide=0.008, sides='B'))
    A.mantle(f, wool(LINEN, fade=0.6, dirty=0.4, low=0.03, more=lambda d: P.border(d, 0.012, 0.0012, 'B', 'gold', 'braid', tone=0.95)), z0=0.372, off=0.044, folds=0.009, seed=8, low=lambda th: 0.190 - 0.060 * np.cos(th) ** 4 * (np.cos(th) > 0) + 0.012 * np.sin(6 * th), spread=0.022, waves=10)
    f.slot = 'cloak'
    A.cloak(f, wool((0.095, 0.012, 0.011), rag=0.040, dirty=0.95, low=0.50, fade=0.6, hem=None, more=lambda d: P.border(d, 0.014, 0.0012, 'LR', 'gold', 'braid', tone=0.8)), half=1.12, long=1.18, waves=8, seed=15, folds=0.036, spread=0.07, top=0.004)
    f.slot = 'head'
    heads.face(f, 'cleric')
    heads.fringe(f, 'cleric', 6, 0.120)
    heads.tresses(f, 'cleric')
    G.hood(f, wool(LINEN, fade=0.6, dirty=0.3, low=0.0, creases=1.4, more=lambda d: P.border(d, 0.012, 0.0012, 'LR', 'gold', 'braid', tone=0.95)), 1.0, 0.010, 0.80, seed=5)
    G.circlet(f, 0.196, gemmed=(0.45, 0.03, 0.02))
    # A small halo: a ring that stands behind the head.
    m = at(0, 0.150, 0.165, spun(90, 0, 0))
    f.add('head', placed(P.turned([(0.150, 0.005), (0.162, 0.0), (0.150, -0.005), (0.142, 0), (0.150, 0.005)]), m), lambda d: (d.lay('gold', tone=1.05), P.flutes(d, d.u, 1 / 40, 0.0012)), closed=True, fine=1.1)
    for k in range(9):
        a = PI * (k + 0.5) / 9
        q = np.array([np.cos(a), 0, np.sin(a)])
        c = np.array([0, 0.150, 0.165])
        f.add('head', swept([c + q * 0.158, c + q * 0.180, c + q * (0.215 if k % 2 == 0 else 0.192)], lambda t: 0.0075 * (1 - t) + 0.0005), lambda d: d.lay('gold', tone=1.05), closed=True, fine=0.6, small=k % 2 == 1)
    for s in (-1, 1):
        f.add('head', swept([(s * 0.143, 0.150, 0.165), (s * 0.122, 0.120, 0.180), (s * 0.108, 0.060, 0.192)], 0.0050), lambda d: d.lay('gold', tone=1.0), closed=True, fine=0.6)
    return f


def gravimancer():
    f = Figure('gravimancer', 2048, (24500, 4300), dict(size=None), seed=43)
    tone = dict(tone=0.115, polish=0.72, rust=0.10, tint=(0.92, 0.95, 1.06), wear=0.8)
    violet = (0.50, 0.24, 1.0)
    trimmed = plate(**tone, trim='gold', wide=0.015, pattern='teeth', rivet=(0.025, 0.05, 0.0036, 'gold'))
    edge = plate(**tone, trim='gold', wide=0.0075, sides='B')
    small = plate(**tone, roll=0.0016, dent=0.4)
    blue = wool(NIGHT, fade=0.5)
    A.trousers(f, wool((0.020, 0.021, 0.028), fade=0.4), 0.004)
    f.slot = 'chest'
    A.skirt(f, chain(0.0105, 0.16, 0.10, (0.92, 0.95, 1.06), dags=0.030), long=0.46, off=0.010, folds=0.010, waves=7, seed=24, spread=0.026, share=0.9)
    A.skirt(f, wool(NIGHT, rag=0.05, dirty=0.8, low=0.32, fade=0.6), long=0.86, off=0.027, folds=0.024, waves=7, seed=24, spread=0.070, share=0.85, open_=0.95)
    def pull(d):
        # Lines that all bend towards one point.
        x, z = d.at[..., 0], d.at[..., 2] - 0.172
        r = np.hypot(x, z)
        front = d.at[..., 1] < 0
        for q in (0.040, 0.062, 0.090):
            P.groove(d, np.where(front, r - q, 1), 0.0022, 0.0016)
        k = step(0.0030, 0.0012, np.abs(r - 0.040)) * front
        d.lay('light', k, colour=violet, power=0.8)
    cuirass(f, plate(**tone, trim='gold', wide=0.016, sides='LRT', pattern='teeth', more=pull), plate(**tone, trim='gold', wide=0.012, sides='T', rivet=(0.020, 0.04, 0.0034, 'gold')), keel=0.004)
    # In the middle of the chest sits the thing itself.
    mid = float(CHEST(np.array([0.0]), np.array([0.172]), 0.018)[0][1])
    f.add('chest', placed(P.dome((0.026, 0.026, 0.018), (0, PI / 2)), at(0, mid - 0.004, 0.172, spun(88, 0, 0))), lambda d: (d.lay('void'), d.lay('light', step(0.72, 0.95, d.v), colour=violet, power=1.0), d.lay('light', step(0.3, 0.7, P.noise(d.at, 0.018, 4)) * step(0.7, 0.4, d.v) * 0.6, colour=violet, power=0.5)), closed=True, fine=1.4, share=1.4)
    f.add('chest', placed(P.turned([(0.027, 0.010), (0.034, 0.012), (0.040, 0.004), (0.041, -0.006)]), at(0, mid, 0.172, spun(88, 0, 0))), lambda d: (d.lay('gold', tone=0.95), P.flutes(d, d.u, 1 / 24, 0.0014)), closed=True)
    f.add('hips', on(HIPS, 0, 2 * PI, 0.20, 0.05, 0.010), chain(0.0105, 0.16, 0.10), closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=0.7)
    faulds(f, edge, 4)
    tassets(f, trimmed, 3, z=-0.060, drop=0.095, half=0.95)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.045, 0.038, 0.044, colour=(0.030, 0.022, 0.024), tilt=0.006, plates=9)
    f.slot = 'chest'
    G.strip(f, lambda d: (blue(d), P.border(d, 0.012, 0.0014, 'LRB', 'gold', 'teeth', tone=0.9), (lambda r: (d.lay('gold', np.maximum(step(0.003, 0.002, np.abs(r - 0.034)), step(0.0025, 0.0015, np.abs(r - 0.046))) * 0.95), d.lay('light', step(0.012, 0.009, r), colour=violet, power=0.7)))(np.hypot(d.s - d.wide / 2, d.t - 0.28))), wide=0.165, long=0.74, out=0.212, z=0.0, end=lambda x: 0.09 * (1 - np.abs(x)), share=1.15)
    gorget(f, plate(**tone, trim='gold', wide=0.007, sides='T'), 3)
    f.slot = 'cloak'
    # A high collar that opens like a shell.
    collar = lambda u, v: (lambda a: np.stack([(0.135 + 0.070 * (1 - v)) * np.sin(a), 0.030 - (0.120 + 0.075 * (1 - v)) * np.cos(a), lerp(0.560 - 0.10 * np.abs(2 * u - 1) ** 2.2 + 0.008 * np.abs(np.sin(u * PI * 6)), 0.300, v)], -1))(lerp(PI - 1.75, PI + 1.75, u))
    f.add('chest', collar, plate(**tone, trim='gold', wide=0.013, sides='LRT', pattern='teeth', more=lambda d: P.flutes(d, d.u, 1 / 14, 0.0026, step(0.02, 0.06, d.t))), free='LRT', thick=0.005, share=1.1, fine=1.2, face=(0, 1, 0))
    f.slot = 'shoulders'
    A.pauldron(f, trimmed, 4, 1.16, lame=edge, tall=0.040)
    f.slot = ''
    A.sleeve(f, chain(0.0105, 0.16, 0.10), off=0.010, folds=0.002, end=-0.50)
    f.slot = 'chest'
    A.couter(f, trimmed, 1.04)
    f.slot = 'hands'
    A.vambrace(f, plate(**tone, trim='gold', wide=0.008), 0.013, -0.050, -0.215)
    A.gauntlet(f, plate(**tone, trim='gold', wide=0.010, sides='T'), small, cuff=0.115, flare=0.036)
    f.slot = 'feet'
    A.cuisse(f, plate(**tone, rivet=(0.010, 0.040, 0.0034, 'gold')))
    A.poleyn(f, trimmed, 1.02)
    A.greave(f, plate(**tone, trim='gold', wide=0.010))
    A.boot(f, hide((0.022, 0.016, 0.016), sew=False))
    A.sabaton(f, small)
    f.slot = 'cloak'
    A.cloak(f, wool(NIGHT, rag=0.055, dirty=0.9, low=0.50, fade=0.6, more=lambda d: P.border(d, 0.016, 0.0014, 'LR', 'gold', 'teeth', tone=0.75)), half=1.42, long=1.24, waves=9, seed=25, folds=0.042, spread=0.13, top=0.006)
    f.slot = 'head'
    crown_helm(f, tone, violet)
    f.slot = ''
    # Three stones go around him.
    import arms
    for i, (q, r) in enumerate((((0.44, 0.20, 0.30), 0.060), ((-0.40, 0.30, 0.10), 0.048), ((0.05, 0.47, 0.44), 0.040))):
        rng = np.random.default_rng(80 + i)
        n = unit(rng.normal(0, 1, (10, 3)))
        far = rng.uniform(0.74, 0.92, 10) * r

        def rough(u, v, n=n, far=far, r=r, q=q):
            p = P.dome((1, 1, 1), (0, PI))(u, v)
            k = np.min(np.where(p @ n.T > 0.05, far / np.maximum(p @ n.T, 0.05), 9), -1)
            return p * np.minimum(r, k)[..., None] + np.array(q)
        f.add('heart', rough, lambda d: (d.lay('steel', tone=0.055, polish=0.2, rust=0.05), P.pitted(d, 2), arms.veins(d, violet, 1.0, 0.045, 0.0022, 0.003, whole=0.3)), closed=True, share=0.8, fine=1.1)
    return f


def crown_helm(f, tone, glow):
    """Closed all around, a slit like a T, and a crown of plates that stand up."""
    bowl = Loft([(-0.055, 0.098, 0.120, 0.112), (0.0, 0.103, 0.126, 0.120), (0.08, 0.106, 0.128, 0.126), (0.15, 0.106, 0.124, 0.128), (0.21, 0.094, 0.106, 0.114), (0.255, 0.070, 0.076, 0.084), (0.290, 0.036, 0.038, 0.043), (0.305, 0.0005, 0.0005, 0.0005)], more=lambda th, z: 0.012 * np.exp(-(np.abs(np.sin(th / 2)) / 0.09) ** 2) * step(0.30, 0.2, z))

    def slit(d):
        x, z, y = np.abs(d.at[..., 0]), d.at[..., 2], d.at[..., 1]
        eye = np.maximum(np.abs(z - 0.128 - 0.18 * (x - 0.03)) - 0.0075, x - 0.070)
        nose = np.maximum(x - 0.0060 - 0.05 * np.clip(0.125 - z, 0, 1), np.abs(z - 0.050) - 0.078)
        h = np.minimum(eye, nose) + (y > 0) * 1.0
        d.h += np.exp(-(np.clip(h, 0, 1) / 0.0045) ** 2) * 0.0030
        k = step(0.0007, -0.0007, h)
        d.h -= k * 0.004
        d.lay('void', k)
        d.lay('light', step(0.0065, 0.002, np.abs(z - 0.128 - 0.18 * (x - 0.03))) * step(0.016, 0.028, x) * step(0.062, 0.050, x) * (y < 0), colour=glow, power=1.1)
        for q in (0.4, 0.8, 1.2):
            P.groove(d, np.where((z < 0.10) & (y < 0), (np.abs(np.arctan2(x, -y)) - q) * 0.12, 1), 0.0018, 0.0010)
    f.add('head', on(bowl, PI, 3 * PI, 0.3049, -0.055, 0.004), plate(**tone, trim='gold', wide=0.012, sides='B', pattern='teeth', more=slit), closed=True, free='B', thick=0.004, share=1.5, fine=1.4)
    f.add('head', on(bowl, PI, 3 * PI, 0.196, 0.166, 0.009), lambda d: (d.lay('gold'), P.border(d, 0.005, 0.001, 'TB', 'gold'), setattr(d, 'h', d.h + P.PATTERNS['teeth'](d.s, d.t - d.long / 2, 0.018) * 0.0014)), closed=True, free='TB', thick=0.003, share=1.3)
    for k in range(9):
        a = PI + (k - 4) * 0.50
        c, s = np.sin(a), -np.cos(a)
        l = 0.115 + 0.035 * (1 - abs(k - 4) / 4)
        b = np.array([c * 0.108, s * 0.118 + 0.004, 0.185])
        w = np.array([c, s, 0.0])
        t = np.array([-s, c, 0.0])
        f.add('head', lambda u, v, b=b, w=w, t=t, l=l: b + t * ((u - 0.5) * 0.050 * np.interp(v, [0, 0.55, 1], [0.02, 0.85, 1]))[..., None] + w * (0.010 + 0.055 * (1 - v) ** 1.5 + 0.010 * (2 * u - 1) ** 2 * -1)[..., None] + np.array([0, 0, 1.0]) * ((1 - v) * l)[..., None], plate(**tone, trim='gold', wide=0.006, sides='LR', more=lambda d: P.ridge(d, d.s - d.wide / 2, 0.003, 0.0022)), free='LR', thick=0.003, face=w, share=1.1, small=False)


def reaper():
    f = Figure('reaper', 2048, (23500, 4100), dict(size=None), seed=53)
    blood, black = (0.068, 0.0075, 0.0080), (0.022, 0.016, 0.014)
    dark = lambda **k: hide(black, **k)
    tone = dict(tone=0.17, polish=0.45, rust=0.35)
    legs(f, (0.022, 0.019, 0.019), (0.028, 0.019, 0.015), cuff=hide((0.036, 0.024, 0.018)), high=-0.045)
    for z in (-0.130, -0.215, -0.300, -0.385):
        p, n = A.around(A.SHIN, z, 0.013, 0, 2 * PI, 17)
        nk = curve(n)
        A.strap(f, 'shin_r', p, 0.017, lambda q, t, nk=nk: nk(t), (0.045, 0.026, 0.018), buckle_at=0.28, size=0.62, mirror='shin_l', holes=False, stuff='steel')
    A.poleyn(f, plate(**tone, rivet=(0.012, 0.03, 0.003, 'steel')), 0.92)
    f.slot = 'chest'
    A.skirt(f, wool(blood, rag=0.095, dirty=0.95, low=0.45, fade=0.7), long=0.92, off=0.012, folds=0.026, waves=8, seed=31, spread=0.075, share=0.85, open_=0.30)
    A.skirt(f, hide(black, sew=True, sides='', more=lambda d: P.torn(d, 0.11, 0.05)), long=0.74, off=0.036, folds=0.022, waves=8, seed=31, spread=0.060, share=0.85, open_=0.62)
    G.shirt(f, wool((0.024, 0.019, 0.019), fade=0.5), 0.010, 0.003, seed=7)
    # A coat of black leather, held together by finger bones.
    def coat(d):
        dark()(d)
        for q in (0.30, 0.70):
            P.groove(d, (d.u - q) * d.wide, 0.0022, 0.0012)
            None
        P.border(d, 0.010, 0.0014, 'LR', 'leather', None, colour=(0.045, 0.028, 0.021))
    rim = lambda u: lerp(0.345, 0.155, step(0.66, 1.0, np.abs(2 * u - 1)))
    for s in (-1, 1):
        f.add('chest', on(CHEST, s * (0.055 if s > 0 else 1.62), s * (1.62 if s > 0 else 0.055), lambda u, s=s: lerp(0.350, 0.155, step(0.45, 1.0, u if s > 0 else 1 - u)), -0.195, lambda u, v: 0.022 + 0.003 * v), coat, free='LRB', thick=0.005, share=1.0)
    f.add('chest', on(CHEST, PI - 1.60, PI + 1.60, rim, -0.195, lambda u, v: 0.022 + 0.004 * v), coat, free='LRB', thick=0.005, share=0.9)
    for k in range(5):
        z = 0.200 - 0.085 * k
        q = CHEST(np.array([0.0]), np.array([z]), 0.032)[0]
        f.add('chest', swept([(-0.040, q[1] + 0.006, z), (-0.032, q[1], z), (0, q[1] - 0.001, z), (0.032, q[1], z), (0.040, q[1] + 0.006, z)], lambda t: 0.0050 + 0.0045 * np.abs(2 * t - 1) ** 2.5), G.bony(), closed=True, share=1.0, fine=0.8)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.045, 0.036, 0.048, colour=(0.034, 0.020, 0.015), stuff='steel', tilt=0.008, plates=0)
    A.belt(f, 'hips', HIPS, -0.008, 0.044, 0.028, colour=(0.045, 0.026, 0.018), stuff='steel', tilt=0.050, sag=-0.004, buckled=False)
    G.skull(f, m=at(-0.118, -0.176, -0.105, spun(6, 0, -34), 0.40), joint='hips', jaw=False, share=1.3)
    G.skull(f, m=at(0.150, -0.150, -0.085, spun(4, 0, 46), 0.34), joint='hips', jaw=False, share=1.2, small=True)
    for k, a in enumerate((1.25, 1.42, 1.60, -1.35, -1.55, -1.75)):
        q = HIPS(np.array([a]), np.array([0.0]), 0.056)[0]
        G.charm(f, 'hips', (q[0], q[1], -0.012), 0.055 + 0.012 * (k % 3), size=(0.0085, 0.0075, 0.026))
    A.pouch(f, 'hips', at(0.130, 0.165, -0.045, spun(0, 0, 145)), 0.95, (0.034, 0.021, 0.016))
    knife(f, at(-0.200, 0.060, 0.0, spun(-28, 8, -10)), 0.30)
    f.slot = ''
    A.sleeve(f, dark(sew=False), off=0.010, folds=0.0040, end=-0.50)
    f.slot = 'hands'
    G.wraps(f, 'fore_r', A.FORE, -0.040, -0.270, wool((0.050, 0.038, 0.030), dirty=0.8), 0.010, 9, 'fore_l')
    for k in range(3):
        f.add('fore_r', swept([(-0.004 + 0.018 * (k - 1), 0.052, -0.050), (-0.004 + 0.018 * (k - 1), 0.066, -0.12), (0.018 * (k - 1), 0.050, -0.235)], lambda t: 0.0068 + 0.0035 * np.abs(2 * t - 1) ** 3), G.bony(), closed=True, mirror='fore_l', fine=0.7, small=k != 1)
    for z in (-0.085, -0.190):
        p, n = A.around(A.FORE, z, 0.026, 0, 2 * PI, 15)
        nk = curve(n)
        A.strap(f, 'fore_r', p, 0.015, lambda q, t, nk=nk: nk(t), (0.034, 0.020, 0.015), buckle_at=0.72, size=0.55, mirror='fore_l', holes=False, stuff='steel')
    A.hand(f, dark(sew=False), big=1.0)
    f.slot = 'shoulders'
    bare = lambda d: (dark()(d), P.rivets(d, 0.010, 0.026, 0.0036, '', 'steel'))
    A.pauldron(f, plate(**tone, rivet=(0.012, 0.034, 0.0036, 'steel'), more=lambda d: P.ridge(d, d.s - d.wide / 2, 0.005, 0.003)), 3, 1.02, lame=bare)
    for k, (x, z, l) in enumerate(((-0.062, 0.092, 0.085), (-0.020, 0.112, 0.110), (-0.100, 0.055, 0.070))):
        d_ = unit(np.array([x * 0.8 - 0.02, 0.0, z]))
        o = np.array([x, 0.004, z])
        f.add('pad_r', swept([o, o + d_ * l * 0.55 + (0, 0.004, 0), o + d_ * l + (0.016, 0.006, 0.010)], lambda t: 0.0165 * (1 - t) ** 0.8 + 0.0006), A.horn((0.20, 0.155, 0.10), (0.40, 0.33, 0.22)), closed=True, mirror='pad_l')
    f.slot = 'cloak'
    A.cloak(f, wool(blood, rag=0.13, dirty=0.95, low=0.60, fade=0.8), half=1.20, long=1.22, waves=9, seed=35, folds=0.040, spread=0.07, top=0.004)
    # A collar that stands.
    f.add('chest', lambda u, v: (lambda a: np.stack([(0.118 + 0.040 * (1 - v)) * np.sin(a), 0.018 - (0.108 + 0.034 * (1 - v)) * np.cos(a), lerp(0.500 - 0.075 * np.abs(2 * u - 1) ** 2, 0.318, v)], -1))(lerp(PI - 2.35, PI + 2.35, u)), hide((0.026, 0.018, 0.016), more=lambda d: P.border(d, 0.008, 0.0014, 'LRT', 'steel', None, tone=0.2)), free='LRT', thick=0.006, share=1.0, face=(0, 1, 0))
    f.slot = 'shoulders'
    A.mantle(f, hide((0.024, 0.017, 0.015), more=lambda d: P.torn(d, 0.05, 0.035)), z0=0.350, off=0.040, folds=0.008, seed=9, low=lambda th: 0.165 - 0.030 * np.cos(th) + 0.020 * np.sin(5 * th), spread=0.024, waves=9)
    f.slot = 'head'
    # The mask of bone is pushed up onto the hair. Under it is somebody.
    f.slot = 'head'
    heads.face(f, 'reaper')
    maske(f, at(0, 0.000, 0.168, spun(-76, 0, 0), 1.10))
    hair = G.locks((0.0085, 0.0075, 0.0080))
    cap = Loft([(0.02, 0.086, 0.030, 0.104), (0.10, 0.090, 0.060, 0.112), (0.17, 0.088, 0.088, 0.108), (0.215, 0.068, 0.076, 0.084), (0.242, 0.034, 0.040, 0.042), (0.252, 0.0005, 0.0005, 0.0005)])
    f.add('head', on(cap, lambda v: 1.25 * step(0.10, 0.5, v), lambda v: 2 * PI - 1.25 * step(0.10, 0.5, v), 0.2519, 0.02, 0.006), (lambda d: (hair(d), setattr(d, 'h', d.h + np.sin(d.u * 2 * PI * 26 + 2 * np.sin(d.v * 5)) * 0.0022))), share=1.1, free='LR', thick=0.004)
    G.strands(f, [(0, -0.040, 0.045), (0, 0.006, -0.050), (0, 0.022, -0.18), (0, 0.010, -0.28), (0, 0.004, -0.36)], 9, hair, 0.078, 0.0175, seed=3, joint='tail', second=('tail1', lambda p: step(-0.10, -0.24, p[..., 2])), long=(0.65, 1.0), small=0.3)
    for s in (-1, 1):
        G.strands(f, [(s * 0.060, -0.030, 0.225), (s * 0.092, -0.052, 0.160), (s * 0.100, -0.066, 0.070), (s * 0.098, -0.074, -0.020), (s * 0.092, -0.082, -0.090)], 4, hair, 0.030, 0.0140, seed=12 + s, up=(0, 1, 0), long=(0.7, 1.0), small=0.3)
    return f


def maske(f, m):
    """A mask of bone: brows, cheeks, a nose that is not there, a line of sewn teeth. m: where the middle of a head goes that wears it."""
    middle = np.array([0, 0.004, 0.115])
    base = P.cast(lambda p: P.join(G.skull_field(p), P.box(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1), (0, -0.066, 0.040), (0.034, 0.020, 0.034), None, 0.02), 0.02), middle, far=0.22, fine=(260, 220))
    back = np.linalg.inv(m)

    def front(u, v):
        # Only what looks ahead.
        return base(np.mod(lerp(-0.285, 0.285, u), 1.0), lerp(0.13, 0.86, v)) * (1.03, 1.0, 1.0) - middle

    def dress(d):
        G.bony((0.46, 0.385, 0.27), 0.6)(d)
        q = d.at @ back[:3, :3].T + back[:3, 3] + middle
        x, z = np.abs(q[..., 0]), q[..., 2]
        eye = np.sqrt(((x - 0.032) / 0.0205) ** 2 + ((z - 0.121 - 0.20 * (x - 0.032)) / 0.0145) ** 2)
        d.lay('void', step(1.12, 0.86, eye))
        d.lay('void', step(1.0, 0.8, np.sqrt((x / 0.0095) ** 2 + ((z - 0.095) / 0.0140) ** 2)) * 0.95)
        # Sewn shut.
        P.groove(d, z - 0.052, 0.0024, 0.0020)
        k = step(0.0016, 0.0008, np.abs(np.mod(x / 0.0115, 1) - 0.5) * 0.0115) * step(0.0110, 0.0095, np.abs(z - 0.052)) * step(0.040, 0.037, x)
        d.h += k * 0.0016
        d.lay('leather', k, colour=(0.026, 0.017, 0.013))
        for q in (0.034, 0.046):
            r = np.maximum(np.abs(x - q) - 0.0014 - 0.02 * np.clip(0.10 - z, 0, 1) * 0.2, np.abs(z - 0.078) - 0.022)
            d.lay('leather', step(0.0012, 0.0, r) * 0.85, colour=(0.10, 0.010, 0.008))
    f.add('head', placed(front, m), dress, free='LRTB', thick=0.005, share=1.2, fine=1.4, face=m[:3, :3] @ np.array([0, -1.0, 0]))
    A.strap(f, 'head', [(-0.088, -0.060, 0.188), (-0.096, 0.010, 0.165), (-0.074, 0.084, 0.140), (0.0, 0.122, 0.130), (0.074, 0.084, 0.140), (0.096, 0.010, 0.165), (0.088, -0.060, 0.188)], 0.014, lambda p, t: unit(p * (1, 1, 0)), (0.050, 0.028, 0.019), holes=False)


def weaver():
    f = Figure('weaver', 2048, (23000, 4100), dict(size=None), seed=63)
    ochre, teal = wool(OCHRE, fade=0.7), wool(TEAL, fade=0.5)
    legs(f, TEAL, (0.075, 0.040, 0.022), high=-0.20)
    G.wraps(f, 'shin_r', A.SHIN, -0.045, -0.330, wool((0.16, 0.125, 0.080), dirty=0.9, low=0.2), 0.008, 10, 'shin_l')
    f.slot = 'chest'
    wave = lambda d: P.border(d, 0.022, 0.0012, 'B', 'gold', 'waves', tone=0.7)
    A.skirt(f, wool(TEAL, rag=0.055, dirty=0.95, low=0.40, fade=0.6), long=0.93, off=0.008, folds=0.020, waves=8, seed=42, spread=0.062, share=0.9)
    A.skirt(f, wool(OCHRE, rag=0.10, dirty=0.95, low=0.40, fade=0.8, more=lambda d: (d.lay('cloth', step(0.020, 0.018, np.abs(d.b - 0.17)), colour=TEAL, fade=0.4), d.lay('cloth', step(0.004, 0.003, np.abs(d.b - 0.205)), colour=TEAL, fade=0.4))), long=0.80, off=0.024, folds=0.028, waves=8, seed=42, spread=0.080, share=1.0, open_=0.30)
    G.shirt(f, teal, 0.010, 0.003, seed=9)
    # A coat that is laid over itself, left over right.
    lap = lambda s: on(CHEST, s * -0.42, s * 1.85, lambda u: lerp(0.215, 0.352, step(0.0, 0.42, u)), -0.200, lambda u, v: 0.022 + (0.008 if s > 0 else 0.0) + 0.003 * v)
    edge = lambda side: wool(OCHRE, fade=0.7, more=lambda d: (d.lay('cloth', step(0.026, 0.024, d.edge(side)), colour=TEAL, fade=0.4), P.groove(d, d.edge(side) - 0.026, 0.0024, 0.0016), P.stitches(d, 0.021, 0.009, side, (0.30, 0.22, 0.10)), P.stitches(d, 0.005, 0.009, side, (0.30, 0.22, 0.10))))
    f.add('chest', lambda u, v: lap(-1)(1 - u, v), edge('RT'), free='RTB', thick=0.005, share=1.0)
    f.add('chest', lap(1), edge('LT'), free='LTB', thick=0.005, share=1.0)
    f.add('chest', on(CHEST, PI - 1.40, PI + 1.40, 0.356, -0.200, lambda u, v: 0.020 + 0.003 * v), ochre, share=0.85)
    f.slot = 'belt'
    G.sash(f, wool((0.110, 0.022, 0.014), fade=0.5), 0.055, 0.115, 0.034, knot=(-0.075, -0.205))
    for k, (x, l) in enumerate(((-0.092, 0.42), (-0.060, 0.34))):
        G.strip(f, wool((0.110, 0.022, 0.014), rag=0.025, fade=0.5), x=x, wide=0.050, long=l, out=0.192 + 0.006 * k, z=0.02, seed=12 + k, lean=-0.012)
    A.belt(f, 'hips', HIPS, 0.060, 0.046, 0.018, colour=(0.050, 0.028, 0.018), tilt=0.004)
    # Five small stones on cords, one for each element.
    for k, c in enumerate(((1.0, 0.26, 0.05), (0.10, 0.36, 1.0), (0.50, 0.86, 1.0), (0.62, 0.44, 1.0), (1.0, 0.86, 0.55))):
        a = 0.55 + 0.20 * k
        q = HIPS(np.array([a]), np.array([0.0]), 0.060)[0]
        G.charm(f, 'hips', (q[0], q[1], 0.045), 0.085 + 0.018 * (k % 2), size=(0.0125, 0.0125, 0.020), dress=lambda d, c=c: (d.lay('gem', colour=np.array(c) * 0.5, power=0.2), d.lay('light', step(0.2, 0.7, P.noise(d.at, 0.018, 3)), colour=c, power=0.7)))
    A.pouch(f, 'hips', at(-0.185, 0.050, -0.045, spun(0, 0, -108)), 1.05, (0.085, 0.045, 0.024))
    scrolls(f)
    f.slot = ''
    A.sleeve(f, ochre, off=0.013, folds=0.0050, end=-0.42)
    f.slot = 'hands'
    G.bell_sleeve(f, wool(OCHRE, fade=0.7, dirty=0.6, low=0.10, more=lambda d: (d.lay('cloth', step(0.030, 0.028, d.b), colour=TEAL, fade=0.4), P.stitches(d, 0.024, 0.009, 'B', (0.30, 0.22, 0.10)))), b=0.128, long=0.275, seed=11)
    G.wraps(f, 'fore_r', A.FORE, -0.060, -0.285, wool((0.16, 0.125, 0.080)), 0.005, 9, 'fore_l')
    A.hand(f, lambda d: (d.lay('skin', colour=(0.27, 0.145, 0.092)), setattr(d, 'h', d.h + P.noise(d.p, 0.008, 5, 2) * 0.0003)), big=0.95)
    f.slot = 'shoulders'
    A.mantle(f, wool(OCHRE, rag=0.030, fade=0.8, dirty=0.4, low=0.03), z0=0.388, off=0.040, folds=0.010, seed=13, low=lambda th: 0.200 - 0.040 * np.cos(th) + 0.016 * np.sin(6 * th), spread=0.030, waves=11)
    f.slot = 'cloak'
    A.cloak(f, wool(TEAL, rag=0.12, dirty=0.9, low=0.40, fade=0.7, more=lambda d: d.lay('cloth', step(0.014, 0.012, np.abs(np.minimum(d.l, d.r) - 0.030)), colour=OCHRE, fade=0.4)), half=0.82, long=1.02, waves=9, seed=45, folds=0.030, spread=0.05, top=0.004)
    f.slot = 'head'
    G.scarf(f, teal, z=0.352, fat=0.033, turns=2, seed=5)
    G.strands(f, [(0, 0.020, -0.06), (0, 0.045, -0.14), (0, 0.040, -0.24), (0, 0.020, -0.33)], 2, (lambda d: (teal(d), P.torn(d, 0.02, 0.02))), 0.040, 0.030, seed=9, joint='tail', second=('tail1', lambda p: step(-0.12, -0.26, p[..., 2])), flat=0.22, small=0, fine=0.9)
    f.slot = 'head'
    heads.face(f, 'weaver')
    heads.crop(f, 'weaver')
    heads.fringe(f, 'weaver', 4, 0.120)
    G.strands(f, [(0, 0.080, 0.190), (0, 0.112, 0.120), (0, 0.116, 0.040), (0, 0.120, -0.03)], 5, G.locks((0.012, 0.010, 0.010)), 0.055, 0.020, seed=21, small=0.2)
    # Pushed back a little: one sees who is under it.
    lean = 0.24
    G.straw_hat(f, G.straw(band=TEAL), back=lean)
    f.add('head', placed(P.dome((0.024, 0.024, 0.020), (0, PI / 2 + 0.3)), at(0, 0, 0.306)), lambda d: (d.lay('gold', tone=0.9), P.flutes(d, d.u, 1 / 10, 0.0016)), closed=True)
    # Cords with beads and slips of paper hang from the brim.
    for k, a in enumerate((0.9, 2.2, 3.7, 5.2)):
        x, y = 0.335 * np.sin(a), -0.335 * np.cos(a)
        up = -lean * y
        f.add('head', swept([(x, y, 0.166 + up), (x, y, 0.110 + up), (x, y, 0.060 + up)], 0.0032), hide((0.10, 0.02, 0.015), sew=False), closed=True, fine=0.4, small=True, share=0.5)
        for z, r in ((0.120, 0.0075), (0.103, 0.0060)):
            f.add('head', placed(P.dome((r, r, r), (0, PI)), at(x, y, z + up)), lambda d: d.lay('gold', tone=0.9), closed=True, fine=0.5, small=True)
        f.add('head', lambda u, v, x=x, y=y, a=a, up=up: np.stack([x + (u - 0.5) * 0.026 * np.cos(a), y + (u - 0.5) * 0.026 * np.sin(a), 0.066 + up - 0.085 * v], -1), lambda d: (d.lay('cloth', colour=(0.42, 0.35, 0.22)), d.lay('cloth', step(0.10, 0.25, P.noise(np.stack([d.s * 3, d.t, d.s * 0], -1), 0.012, 61, 2)) * step(0.004, 0.006, d.edge()), colour=(0.10, 0.012, 0.010))), face=(np.sin(a), -np.cos(a), 0), share=1.2, small=True)
    return f


def scrolls(f):
    """Three rolls of paper at the right hip, clear of the cloak."""
    for k in range(3):
        x, z, l = (-0.212, -0.226, -0.222)[k], (0.006, -0.036, -0.078)[k], (0.105, 0.120, 0.095)[k]
        f.add('hips', swept([(x + 0.022, -l - 0.010, z + 0.022), (x, 0.004, z), (x + 0.014, l + 0.004, z - 0.020)], lambda t: 0.0195 - 0.002 * np.sin(PI * t), tips=(0.004, 0.004)), lambda d: (d.lay('cloth', colour=(0.36, 0.28, 0.16), fade=0.3), d.lay('cloth', step(0.05, 0.045, np.abs(np.abs(d.v - 0.5) - 0.18)), colour=(0.110, 0.022, 0.014)), P.groove(d, (d.u - 0.3) * d.wide, 0.002, 0.0012), d.lay('void', step(0.018, 0.012, np.minimum(d.v, 1 - d.v)) * 0.6)), closed=True, share=0.9)


def artificer():
    f = Figure('artificer', 2048, (25000, 4400), dict(size=None), seed=73)
    linen = wool((0.200, 0.170, 0.125), fade=0.6)
    brown, tan = (0.062, 0.031, 0.017), (0.095, 0.050, 0.027)
    brass = lambda more=None, tone=0.85: (lambda d: (d.lay('gold', tone=tone), P.dents(d, 0.0006, 0.05), more(d) if more else None))
    legs(f, (0.040, 0.037, 0.036), (0.052, 0.028, 0.016), cuff=hide((0.080, 0.045, 0.026)), high=-0.060)
    A.poleyn(f, hide(tan, more=lambda d: P.rivets(d, 0.010, 0.026, 0.0034, 'B', 'gold')), 0.94, wing=False)
    for z in (-0.150, -0.260, -0.370):
        p, n = A.around(A.SHIN, z, 0.013, 0, 2 * PI, 17)
        nk = curve(n)
        A.strap(f, 'shin_r', p, 0.020, lambda q, t, nk=nk: nk(t), (0.034, 0.020, 0.013), buckle_at=0.25, size=0.7, mirror='shin_l', holes=False)
    f.slot = 'chest'
    G.shirt(f, linen, 0.012, 0.0045, seed=15)
    # An apron of thick leather with burns on it, and a bib that is held by straps.
    def burnt(d):
        hide(brown, thick=1.4)(d)
        n = P.noise(d.at, 0.11, 88, 3)
        d.lay('leather', step(0.35, 0.8, n) * 0.85, colour=(0.012, 0.009, 0.008))
        P.stitches(d, 0.010, 0.010, 'LRTB', (0.16, 0.11, 0.06))
        P.rivets(d, 0.018, 0.12, 0.0050, 'LRT', 'gold')
    f.add('chest', on(CHEST, -0.86, 0.86, lambda u: 0.225 + 0.030 * np.cos(PI * (2 * u - 1)), -0.200, lambda u, v: 0.026 + 0.002 * v), burnt, free='LRTB', thick=0.006, share=1.0)
    A.skirt(f, burnt, long=0.66, off=0.026, folds=0.013, waves=5, seed=51, spread=0.048, share=0.9, open_=0.0, start=0.0)
    for s in (-1, 1):
        th = np.array([s * 0.62, s * 0.80, s * 1.15, s * 2.0, s * 2.45, s * 2.70])
        z = np.array([0.215, 0.300, 0.352, 0.330, 0.200, 0.060])
        p, q = CHEST(th, z, 0.030), CHEST(th, z, 0.08)
        q[2:3, 2] += 0.06
        nk = curve(unit(q - p))
        A.strap(f, 'chest', p, 0.034, lambda a, t, nk=nk: nk(t), (0.045, 0.024, 0.015), buckle_at=0.16)
    f.slot = 'belt'
    A.belt(f, 'hips', HIPS, 0.045, 0.044, 0.054, tilt=0.006, plates=0)
    A.belt(f, 'hips', HIPS, -0.015, 0.056, 0.032, tilt=-0.030, sag=-0.004, buckled=False)
    A.pouch(f, 'hips', at(-0.150, -0.165, -0.060, spun(0, 0, -44)), 1.15)
    A.pouch(f, 'hips', at(0.205, 0.040, -0.060, spun(0, 0, 98)), 1.20)
    for k, a in enumerate((0.60, 0.84, 1.08)):
        q = HIPS(np.array([a]), np.array([0.0]), 0.068)[0]
        G.flask(f, 'hips', at(q[0], q[1], -0.055, spun(0, 0, np.degrees(a))), (1.0, 0.44, 0.08), 1.15, 0.75)
    tools(f)
    f.slot = ''
    A.sleeve(f, linen, off=0.013, folds=0.0060, end=-0.36)
    f.slot = 'hands'
    # Gauntlets up to the elbow; the right one has a gauge.
    A.vambrace(f, hide(tan, more=lambda d: (P.border(d, 0.012, 0.0016, 'TB', 'gold', None, tone=0.85), P.rivets(d, 0.018, 0.030, 0.0034, 'TB', 'gold'))), 0.016, 0.000, -0.245)
    for z in (-0.070, -0.150):
        p, n = A.around(A.FORE, z, 0.024, 0, 2 * PI, 15)
        nk = curve(n)
        A.strap(f, 'fore_r', p, 0.018, lambda q, t, nk=nk: nk(t), (0.034, 0.020, 0.013), buckle_at=0.75, size=0.65, mirror='fore_l', holes=False)
    f.add('fore_l', placed(P.turned([(0.001, 0.010), (0.021, 0.010), (0.024, 0.013), (0.029, 0.008), (0.030, -0.006)]), at(0.066, 0.004, -0.110, spun(0, 90, 0))), brass(lambda d: (d.lay('bone', step(0.62, 0.60, d.v), colour=(0.45, 0.38, 0.26), old=0.3), d.lay('void', step(0.0009, 0.0004, np.abs(np.mod(d.u * 10, 1) - 0.5) * d.wide / 10) * step(0.36, 0.38, d.v) * step(0.56, 0.54, d.v)), d.lay('skin', step(0.0012, 0.0006, np.abs(d.u - 0.17) * d.wide * d.v) * step(0.5, 0.48, d.v), colour=(0.3, 0.02, 0.01)))), closed=True, share=1.4)
    A.hand(f, hide((0.036, 0.021, 0.014), sew=False), big=1.05)
    f.slot = 'shoulders'
    # On the left a pauldron of brass with a spring under it, on the right only leather.
    None
    shoulder(f, brass, tan)
    f.slot = 'cloak'
    pack(f, brass)
    f.slot = 'head'
    heads.face(f, 'artificer')
    heads.fringe(f, 'artificer')
    heads.tresses(f, 'artificer', low=-0.080, much=5)
    cap(f, brass)
    G.scarf(f, wool((0.115, 0.022, 0.014), fade=0.6), z=0.340, fat=0.029, turns=2, seed=8)
    return f


def shoulder(f, brass, tan):
    """Brass on the left, leather on the right: this one is not the same on both sides."""
    q = len(f.sheets)
    A.pauldron(f, brass(lambda d: (P.border(d, 0.014, 0.0016, '', 'gold', None, tone=0.6), P.rivets(d, 0.022, 0.034, 0.0042, '', 'steel'), P.ridge(d, d.s - d.wide / 2, 0.006, 0.003))), 3, 1.12, lame=brass(lambda d: P.rivets(d, 0.010, 0.04, 0.0036, 'B', 'steel'), 0.7), tall=0.045)
    for k in f.sheets[q:]:
        # It is made for the right side and stands on the left one only.
        g, face_ = k.f, k.face
        k.f = lambda u, v, g=g: g(1 - u, v) * (-1, 1, 1)
        k.joint, k.mirror = k.joint.replace('_r', '_l'), None
        k.free = k.free.translate(str.maketrans('LR', 'RL'))
        k.face = None if face_ is None else np.asarray(face_, float) * (-1, 1, 1)
    q = len(f.sheets)
    A.pauldron(f, hide(tan, more=lambda d: P.rivets(d, 0.010, 0.030, 0.0036, '', 'gold')), 2, 0.96, lame=hide(tan, more=lambda d: P.rivets(d, 0.010, 0.030, 0.0030, 'B', 'gold')))
    for k in f.sheets[q:]:
        k.mirror = None


def cap(f, brass):
    """A cap of leather with the goggles pushed up on it. The mask with the beak hangs at the neck: whoever is in a workshop full of smoke puts it on, here one sees a face."""
    skull = Loft([(-0.03, 0.082, 0.092, 0.100), (0.03, 0.088, 0.100, 0.108), (0.10, 0.092, 0.108, 0.114), (0.16, 0.091, 0.106, 0.114), (0.21, 0.076, 0.090, 0.096), (0.243, 0.044, 0.052, 0.056), (0.256, 0.0005, 0.0005, 0.0005)])
    line = lambda v: 1.12 * step(0.150, 0.330, v) + 0.10 * step(0.4, 1.0, v)
    seam = lambda d: (P.ridge(d, np.abs(d.u - 0.5) * d.wide, 0.004, 0.0016), P.stitches(d, 0.008, 0.008, 'LRB'))
    f.add('head', on(skull, lambda v: line(v), lambda v: 2 * PI - line(v), 0.2559, -0.015, 0.003), hide((0.066, 0.033, 0.018), more=seam), free='LRB', thick=0.005, share=1.2, fine=1.3)
    for s in (-1, 1):
        m = at(s * 0.036, -0.082, 0.213, spun(52, 0, s * 16))
        f.add('head', placed(P.turned([(0.019, 0.020), (0.025, 0.022), (0.028, 0.015), (0.028, 0.002), (0.031, -0.008)]), m), brass(lambda d: (P.groove(d, d.t - 0.018, 0.002, 0.0016), P.rivets(d, 0.006, 0.026, 0.0028, 'B', 'steel'))), closed=True, share=1.0)
        f.add('head', placed(P.dome((0.0205, 0.0205, 0.008), (0, PI / 2)), m @ at(0, 0, 0.011)), lambda d: (d.lay('gem', colour=(0.30, 0.13, 0.025), power=0.10), d.lay('light', step(0.006, 0.003, np.hypot(d.u - 0.30, (d.v - 0.55) * 0.4) * 0.05) * 0.5, colour=(1.0, 0.86, 0.6), power=0.3)), closed=True, share=0.9)
    p, n = A.around(skull, 0.198, 0.007, 0.70, 2 * PI - 0.70, 19)
    nk = curve(n)
    A.strap(f, 'head', p, 0.022, lambda q, t: nk(t), (0.034, 0.020, 0.013), buckle_at=0.5, size=0.8, holes=False)
    # One more glass on an arm at the side, that can be turned down.
    f.add('head', placed(P.turned([(0.016, 0.005), (0.022, 0.004), (0.022, -0.004), (0.016, -0.005)]), at(-0.106, -0.030, 0.196, spun(90, 0, -72))), brass(), closed=True, fine=0.9)
    f.add('head', swept([(-0.096, 0.030, 0.158), (-0.104, 0.004, 0.174), (-0.107, -0.012, 0.184)], 0.0042), brass(), closed=True, fine=0.6)
    # The beak: a tube that bends down, with a ring where it begins and small holes at its side.
    m = at(0, -0.178, 0.262, spun(-34, 0, 0), 0.80)
    f.add('chest', placed(swept(curve([(0, 0.0, 0.0), (0, -0.055, -0.002), (0, -0.110, -0.022), (0, -0.153, -0.060), (0, -0.167, -0.092)]), soft((0, 0.044), (0.2, 0.041), (0.5, 0.030), (0.8, 0.016), (0.97, 0.005), (1, 0.0006)), flat=1.08, up=(1, 0, 0)), m), hide((0.074, 0.037, 0.020), more=lambda d: ([P.groove(d, (np.abs(np.mod(d.u + q, 1) - 0.5)) * d.wide, 0.0018, 0.0010) for q in (0.0, 0.5)], None, d.lay('gold', step(0.86, 0.87, d.v), tone=0.85), d.lay('void', step(0.0036, 0.0028, np.hypot((np.mod(d.t, 0.013) - 0.0065), np.minimum(np.abs(np.mod(d.u + 0.25, 1) - 0.62), np.abs(np.mod(d.u + 0.25, 1) - 0.88)) * d.wide)) * step(0.20, 0.22, d.v) * step(0.55, 0.53, d.v)))), closed=True, share=1.3, fine=1.2)
    f.add('chest', placed(P.turned([(0.0005, 0.004), (0.043, 0.010), (0.049, 0.008), (0.049, -0.008), (0.043, -0.010)]), m @ at(0, -0.015, 0, spun(90, 0, 0))), brass(lambda d: P.rivets(d, 0.008, 0.026, 0.0028, 'T', 'steel')), closed=True)


def tools(f):
    """A hammer, a wrench and a file in loops at the right hip."""
    for k, a in enumerate((-1.25, -1.52, -1.80)):
        q = HIPS(np.array([a]), np.array([0.0]), 0.066)[0]
        m = at(q[0], q[1], -0.05, spun(0, 0, np.degrees(a)) @ spun(6, 0, 4 - 4 * k))
        f.add('hips', placed(swept([(0, 0, 0.055), (0, 0, -0.05), (0, 0, -0.155)], (0.0105, 0.0080, 0.0095)[k]), m), (lambda d: d.lay('wood', colour=(0.13, 0.070, 0.034))) if k != 1 else (lambda d: (d.lay('steel', tone=0.24), P.pitted(d))), closed=True, fine=0.8)
        iron = lambda d: (d.lay('steel', tone=0.24, rust=0.4), P.pitted(d))
        if k == 0:
            import arms
            arms.slab(f, (0.046, 0.017, 0.017), m @ at(0, 0, 0.066), iron, 0.006, 'hips')
        elif k == 1:
            f.add('hips', placed(swept([(-0.020, 0, 0.098), (-0.024, 0, 0.074), (0, 0, 0.056), (0.024, 0, 0.074), (0.020, 0, 0.098)], 0.0095, flat=0.7, up=(0, 1, 0)), m), iron, closed=True, fine=0.8)
        else:
            f.add('hips', placed(swept([(0, 0, 0.055), (0, 0, 0.10), (0, 0, 0.150)], lambda t: 0.0085 * (1 - 0.7 * t ** 3), flat=0.45, up=(1, 0, 0)), m), lambda d: (iron(d), P.flutes(d, d.t + d.s * 0.5, 0.004, 0.0005)), closed=True, fine=0.7, small=True)
        A.strap(f, 'hips', [(m @ np.array([x, y, -0.012, 1]))[:3] for x, y in ((-0.026, 0.012), (-0.015, -0.015), (0.015, -0.015), (0.026, 0.012))], 0.022, lambda p, t, m=m: m[:3, :3] @ np.array([0, -1.0, 0]) + p * 0, holes=False)


def pack(f, brass):
    """On the back: a boiler with a gauge and a wheel, a pipe on each side."""
    import arms
    m = at(0, 0.235, 0.085)
    body = Loft([(-0.150, 0.070, 0.05, 0.050, 2.6), (-0.140, 0.092, 0.05, 0.072, 2.8), (0.0, 0.104, 0.055, 0.082, 2.8), (0.120, 0.100, 0.055, 0.080, 2.8), (0.165, 0.080, 0.05, 0.064, 2.6), (0.180, 0.040, 0.03, 0.03, 2.4), (0.184, 0.0005, 0.0005, 0.0005, 2.2)])
    f.add('chest', placed(on(body, 0, 2 * PI, 0.1839, -0.1499), m), hide((0.074, 0.037, 0.020), more=lambda d: (P.border(d, 0.0, 0.0, ''), [d.lay('gold', step(0.012, 0.011, np.abs(d.at[..., 2] - q)), tone=0.8) for q in (0.205, 0.095, -0.025)], [setattr(d, 'h', d.h + step(0.012, 0.010, np.abs(d.at[..., 2] - q)) * 0.0022) for q in (0.205, 0.095, -0.025)])), closed=True, share=1.1)
    # A toothed wheel that turns nothing any more.
    def wheel(u, v):
        a = 2 * PI * u
        t = step(-0.35, 0.35, np.sin(a * 14)) * 0.15 * step(0.70, 0.90, v)
        q = np.interp(v, [0, 0.10, 0.14, 0.62, 0.66, 0.90, 0.95, 1.0], [0.001, 0.20, 0.28, 0.66, 0.72, 1.0, 1.0, 0.98])
        h = np.interp(v, [0, 0.10, 0.14, 0.62, 0.66, 0.90, 0.95, 1.0], [0.020, 0.018, 0.006, 0.006, 0.012, 0.012, 0.009, -0.006])
        r = 0.064 * q * (1 + t)
        return np.stack([-0.020 + r * np.cos(a), 0.320 + h, 0.040 + r * np.sin(a)], -1)
    f.add('chest', wheel, brass(lambda d: (d.lay('void', step(0.26, 0.16, np.abs(np.mod(d.u * 6, 1) - 0.5) + np.abs(d.v - 0.39) * 1.1)), P.pitted(d, 0.5))), closed=True, share=1.3, fine=1.3, face=(0, 1, 0))
    f.add('chest', placed(P.turned([(0.001, 0.010), (0.024, 0.010), (0.027, 0.014), (0.033, 0.008), (0.034, -0.010)]), at(0.048, 0.318, 0.150, spun(-90, 0, 0))), brass(lambda d: (d.lay('light', step(0.62, 0.58, d.v), colour=(1.0, 0.50, 0.12), power=0.55), d.lay('void', step(0.0010, 0.0005, np.abs(np.mod(d.u * 12, 1) - 0.5) * d.wide / 12) * step(0.36, 0.38, d.v) * step(0.58, 0.56, d.v)))), closed=True, share=1.3)
    for s in (-1, 1):
        f.add('chest', swept([(s * 0.095, 0.245, -0.03), (s * 0.132, 0.250, 0.03), (s * 0.130, 0.240, 0.17), (s * 0.105, 0.225, 0.275), (s * 0.108, 0.235, 0.345)], 0.0135, tips=(0, 0)), brass(lambda d: [P.groove(d, np.mod(d.t, 0.09) - 0.045, 0.003, 0.0016)], 0.75), closed=True)
        f.add('chest', placed(P.turned([(0.0125, 0.030), (0.021, 0.028), (0.022, 0.006), (0.0135, -0.004)]), at(s * 0.108, 0.236, 0.345)), brass(lambda d: d.lay('void', step(0.18, 0.12, d.v))), closed=True)
        G.flask(f, 'chest', at(s * 0.062, 0.325, 0.215, spun(-6, 0, 0)), (1.0, 0.50, 0.10), 1.05, 0.8)


HEROES = dict(warrior=warrior, warlock=warlock, ranger=ranger, cleric=cleric, gravimancer=gravimancer, reaper=reaper, weaver=weaver, artificer=artificer)

if __name__ == '__main__':
    out, *names = sys.argv[1:]
    for n in names:
        HEROES[n]().write(out)
