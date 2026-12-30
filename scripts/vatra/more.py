"""Four more who came to the fire, and what stands around. Built like the first four in heroes.py: every function gives {joint: [mesh, ...]}."""
import math

import numpy as np

from dead import fist
from heroes import back, belt, boot, bell, cape, cloak, cuirass, helm, high_boot, leg, mask, pauldron, robe, shade, sleeve, torso, warrior
from sculpt import Clay, euler, f32

PI = math.pi


def standing(mat, r=0.150, low=0.255, high=0.50, flare=0.055, gap=0.95, thick=0.008, name='collar', lean=0.10, step=0.0075):
    """A collar that stands up around the head, open in front. `gap` is half of the opening."""
    w = r + flare + 0.09
    c = Clay((-w, -w, low - 0.04), (w, w + 0.04, high + 0.04), step)
    t = np.clip((c.z - low) / (high - low), 0, 1)
    y = c.y - lean * t * t - 0.012
    q = np.sqrt(c.x ** 2 + (y / 0.90) ** 2)
    a = np.abs(np.arctan2(c.x, -y))
    top = high - 0.10 * np.clip(1 - (a - gap) / 0.9, 0, 1) ** 1.5
    d = np.abs(q - r - flare * t ** 1.4) - thick
    c.add(np.maximum(np.maximum(d, (gap - a) * r), np.maximum(c.z - top, low - c.z)))
    return c.mesh(name, mat)


def front_cloth(mat, top, wide, long, name='apron', flare=0.05, thick=0.008, seed=3, y0=-0.172, slope=0.17, torn=0.02):
    """A cloth that hangs down in front from the belt."""
    w = wide + flare + 0.05
    c = Clay((-w, -0.44, -long - 0.07), (w, -0.05, top + 0.03), 0.0082)
    ph = np.random.default_rng(seed).uniform(0, 6.28, 3)
    y = y0 + slope * c.z + 1.1 * c.x * c.x * np.clip(1 + c.z / long, 0, 1) + 0.012 * np.sin(c.x * 34 + ph[0]) * np.clip(-c.z * 2, 0, 1)
    side = np.abs(c.x) - wide - flare * np.clip(-c.z / long, 0, 1)
    hem = -long + torn * (np.sin(c.x * 42 + ph[1]) + 0.6 * np.sin(c.x * 90 + ph[2]))
    c.add(np.maximum(np.abs(c.y - y) * 0.95 - thick, np.maximum(side, np.maximum(hem - c.z, c.z - top))))
    return c.mesh(name, mat)


# --- Gravimancer: a sceptre whose stone does not fall -------------------------------------------------------------------

def sceptre(m):
    """Short and heavy. A stone hangs in a ring of iron that has burst."""
    z0, r = 0.575, 0.158
    c = Clay((-0.07, -0.07, -0.40), (0.07, 0.07, 0.44), 0.0062)
    c.add(c.limb((0, 0, -0.32), (0, 0, 0.36), 0.0175, 0.0195))
    c.d = c.d - 0.0030 * np.clip(np.sin(c.z * 150 + np.arctan2(c.y, c.x)), 0, 1) * ((c.z > -0.14) & (c.z < 0.12))
    for z, q in ((-0.335, 0.040), (0.175, 0.031), (0.352, 0.036)):
        c.add(c.ball((0, 0, z), (q, q, q * 0.72)), 0.006)
    shaft = c.mesh('sceptre', m['black'])
    c = Clay((-0.25, -0.055, z0 - 0.25), (0.25, 0.055, z0 + 0.25), 0.0062)
    q, a = np.sqrt(c.x ** 2 + (c.z - z0) ** 2), np.arctan2(c.z - z0, c.x)
    # Square in cross-section and thickest where it is held. It has come apart on the upper right.
    fat = 0.0215 - 0.0055 * np.sin(a)
    band = np.maximum(np.abs(q - r) - fat * 0.80, np.abs(c.y) - fat)
    open_ = (0.50 - np.abs(a - 0.90) + 0.10 * np.sign(np.sin(c.y * 160 + q * 90))) * r
    c.add(np.maximum(band, open_))
    # The piece that is missing hangs a little further out.
    far = np.sqrt((c.x - 0.030) ** 2 + (c.z - z0 - 0.034) ** 2)
    c.add(np.maximum(np.maximum(np.abs(far - r) - 0.0135, np.abs(c.y) - 0.0165), (np.abs(a - 0.90) - 0.20) * r))
    for s in (-1, 1):
        c.add(c.string([(s * 0.018, 0, z0 - r - 0.052), (s * 0.055, 0, z0 - r - 0.030), (s * 0.085, 0, z0 - r + 0.022)], [0.017, 0.015, 0.008]), 0.012)
    c.add(c.limb((0, 0, z0 - r - 0.075), (0, 0, z0 - r - 0.005), 0.030, 0.026), 0.012)
    ring = c.mesh('ring', m['gunmetal'], fine=1.5)
    c = Clay((-0.20, -0.03, z0 - 0.20), (0.20, 0.03, z0 + 0.20), 0.0055)
    q, a = np.sqrt(c.x ** 2 + (c.z - z0) ** 2), np.arctan2(c.z - z0, c.x)
    c.add(np.maximum(np.sqrt((q - r + 0.0175) ** 2 + c.y ** 2) - 0.0062, (0.58 - np.abs(a - 0.90)) * r))
    light = c.mesh('pull', m['weight'])
    return [shaft, ring, light, *weight_stone(m, (0, 0, z0), 0.080, 3)]


def weight_stone(m, at, r, seed, crack=0.0055):
    """A stone with something in it that pulls."""
    lo, hi = [v - r - 0.03 for v in at], [v + r + 0.03 for v in at]
    c = Clay(lo, hi, 0.0055)
    c.add(c.ball(at, r))
    # Flat where it has been struck.
    rnd = np.random.default_rng(seed)
    for _ in range(9):
        n = rnd.normal(0, 1, 3)
        n = n / np.linalg.norm(n)
        c.keep((c.x - at[0]) * n[0] + (c.y - at[1]) * n[1] + (c.z - at[2]) * n[2] - r * rnd.uniform(0.76, 0.90), 0.008)
    whole = c.d.copy()
    c.cut(np.maximum(c.shards(r * 1.5, seed) - crack, -(whole + r * 0.30)), 0.003)
    c.rough(0.0025, 0.03, seed)
    stone = c.mesh('stone', m['slab'])
    c = Clay(lo, hi, 0.0065)
    c.add(c.ball(at, r * 0.74))
    return [stone, c.mesh('core', m['weight'])]


def satellites(m):
    """Three stones that go around with him. They have a joint of their own."""
    out = []
    for i, (at, r) in enumerate((((0.44, 0.20, 0.30), 0.060), ((-0.40, 0.30, 0.10), 0.048), ((0.05, 0.47, 0.44), 0.040))):
        out += weight_stone(m, at, r, 11 + i, 0.0048)
    return out


def gravimancer(m):
    grey = {**m, 'plate': m['gunmetal'], 'plate2': m['gunmetal'], 'red': m['slate'], 'gold': m['oldgold'], 'rust': m['steel']}
    p = {k: list(v) for k, v in warrior(grey).items()}
    steel, trim, _, _ = helm(grey)
    p['head'] = [steel, trim, shade(m['void'], 1.12)]
    p['chest'] = [*p['chest'], standing(m['gunmetal'], 0.156, 0.27, 0.530, 0.062, 1.05, name='gorget'), standing(m['slate'], 0.144, 0.27, 0.500, 0.052, 1.02, name='inner')]
    p['robe'] = [robe(m['slate'], 0.93, 0.176, 0.165, 61, torn=0.030, open_front=0.52, folds=1.25, name='coat'), front_cloth(m['slate'], 0.05, 0.085, 0.74, 'tabard')]
    p['cloak'] = [cloak(m['slate'], 1.27, 0.215, 1.50, 62, 0.22, 0.09), cape(m['slate'], 0.185, 0.17, 63, folds=0.8)]
    p['weapon'] = sceptre(m)
    p['heart'] = satellites(m)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'pad_{s}'] = pauldron(grey, sign, 0.80)
    return p


# --- Reaper: a scythe that drinks ---------------------------------------------------------------------------------------

def scythe(m):
    """The right hand holds it at 0, the left one lower. The blade looks to -x."""
    c = Clay((-0.09, -0.05, -0.92), (0.09, 0.05, 1.08), 0.0068)
    c.add(c.string([(0.030, 0, -0.86), (0.012, 0, -0.55), (-0.010, 0, -0.15), (-0.004, 0, 0.30), (0.014, 0, 0.70), (0.006, 0, 1.03)], [0.0165, 0.0180, 0.0185, 0.0180, 0.0185, 0.0205]))
    c.d = c.d - 0.0028 * np.clip(np.sin(c.z * 140 + np.arctan2(c.y, c.x)), 0, 1) * (np.minimum(np.abs(c.z), np.abs(c.z + 0.42)) < 0.10)
    shaft = c.mesh('shaft', m['wood'])
    arc = [(0.045, 0.985), (-0.10, 1.035), (-0.27, 1.040), (-0.45, 0.985), (-0.62, 0.870), (-0.76, 0.700), (-0.845, 0.500)]
    wide = [0.044, 0.074, 0.084, 0.076, 0.058, 0.034, 0.002]
    c = Clay((-0.90, -0.03, 0.44), (0.10, 0.03, 1.15), 0.0058)
    c.add(c.leaf(arc, wide, 0.0125))
    # Nicks along the inner edge.
    for x, z in ((-0.20, 0.955), (-0.42, 0.915), (-0.585, 0.800)):
        c.cut(c.ball((x, 0, z), 0.017))
    blade = c.mesh('blade', m['steel'])
    c = Clay((-0.90, -0.04, 0.44), (0.22, 0.04, 1.18), 0.0060)
    # The back of the blade, and a hook on the other side.
    spine = [(x + 0.0, 0, z + w * 0.86) for (x, z), w in zip(arc[:-1], wide)]
    spine = [(a[0] - (0.012 * i), 0, a[2] - 0.0022 * i * i) for i, a in enumerate(spine)]
    c.add(c.string(spine, [0.018, 0.0165, 0.0150, 0.0130, 0.0110, 0.0060]))
    c.add(c.string([(0.03, 0, 0.99), (0.115, 0, 1.025), (0.185, 0, 1.105)], [0.024, 0.016, 0.003]), 0.01)
    c.add(c.tube((0.008, 0, 0.985), 0.0315, 0.070), 0.006)
    c.add(c.ball((0.028, 0, -0.875), (0.027, 0.027, 0.034)))
    iron = c.mesh('iron', m['black'])
    c = Clay((-0.09, -0.07, 0.80), (0.11, 0.07, 0.96), 0.0060)
    for i, z in enumerate((0.905, 0.865, 0.828)):
        c.add(c.ball((0.012, 0, z), (0.036 - 0.003 * i, 0.036 - 0.003 * i, 0.0145)), 0.004)
        c.add(c.limb((0.012, 0.02, z), (0.012, 0.056 - 0.006 * i, z - 0.012), 0.010, 0.004), 0.004)
    bone = c.mesh('knots', m['bone'])
    c = Clay((-0.72, -0.024, 0.72), (-0.02, 0.024, 1.10), 0.0050)
    c.add(np.maximum(c.string([(-0.08, 0, 1.030), (-0.26, 0, 1.040), (-0.44, 0, 0.990), (-0.60, 0, 0.880), (-0.66, 0, 0.815)], [0.004, 0.0075, 0.0075, 0.006, 0.002]), np.abs(c.y) - 0.0148))
    return [shaft, blade, iron, bone, c.mesh('vein', m['blood'])]


def bone_mask(m):
    """A plain face of bone, broken off above one eye."""
    b = 1.02
    c = Clay((-0.12, -0.17, -0.03), (0.12, 0.04, 0.26), 0.0055)
    shell = c.ball((0, -0.012, 0.112), (0.090 * b, 0.112 * b, 0.128 * b))
    c.add(np.maximum(np.maximum(np.abs(shell) - 0.0075, c.y + 0.018), np.maximum(c.z - 0.212, 0.004 - c.z)))
    c.add(c.limb((0, -0.121, 0.158), (0, -0.131, 0.098), 0.009, 0.012), 0.022)
    for s in (-1, 1):
        c.add(c.limb((s * 0.014, -0.117, 0.166), (s * 0.068, -0.083, 0.172), 0.011, 0.008), 0.014)
        c.cut(c.ball((s * 0.037, -0.112, 0.140), (0.0245, 0.05, 0.0085), euler(0, s * -13, 0)), 0.004)
        c.cut(np.maximum(np.abs(np.abs(c.x - s * 0.052) - 0.004 - 0.03 * (0.10 - c.z)) - 0.0016, np.maximum(np.abs(c.z - 0.075) - 0.034, c.y + 0.05)), 0.002)
    c.cut(c.ball((0.082, -0.060, 0.232), (0.052, 0.090, 0.050), euler(0, 24, 0)), 0.003)
    crack = c.string([(-0.012, -0.12, 0.212), (0.006, -0.12, 0.185), (-0.004, -0.12, 0.165)], [0.0032, 0.0026, 0.001])
    c.cut(np.maximum(crack, c.y + 0.06), 0.002)
    for i in range(3):
        c.cut(np.maximum(np.abs(c.x - (i - 1) * 0.013) - 0.0022, np.maximum(np.abs(c.z - 0.040) - 0.016, c.y + 0.06)), 0.002)
    c.rough(0.0018, 0.03, 6)
    return c.mesh('mask', m['bone'], fine=1.8)


def hair(m, seed=7):
    """Combed back by the wind, down to the shoulders."""
    c = Clay((-0.17, -0.15, -0.20), (0.17, 0.32, 0.30), 0.0062)
    c.add(c.ball((0, 0.020, 0.140), (0.110, 0.128, 0.128)))
    c.keep((-c.y - 0.066 - 0.30 * np.clip(c.z - 0.14, 0, 1)) , 0.01)
    rnd = np.random.default_rng(seed)
    for i in range(17):
        a = (i / 16 - 0.5) * 2.5
        x, h = math.sin(a) * 0.098, 0.17 + 0.05 * math.cos(a * 1.2)
        out = rnd.uniform(0.8, 1.25)
        c.add(c.string([(x, 0.01 + 0.055 * math.cos(a), h + 0.02), (x * 1.18, 0.10 + 0.045 * math.cos(a), h - 0.08), (x * 1.22, 0.135 + 0.055 * out * math.cos(a), h - 0.20), (x * 1.32 + rnd.uniform(-0.02, 0.02), 0.165 + 0.075 * out * math.cos(a), h - 0.30 - 0.05 * out)], [0.030, 0.026, 0.017, 0.002]), 0.012)
    c.d = c.d + 0.0045 * np.sin(np.arctan2(c.x, c.y - 0.02) * 34 + 5 * c.z)
    return c.mesh('hair', m['black_hair'])


def clasp(c, at, half=0.036, turn=None):
    """A toggle of bone."""
    x, y, z = c.local(at, turn)
    t = np.clip(x / half, -1, 1)
    return np.sqrt((x - t * half) ** 2 + y * y + z * z) - (0.0085 + 0.0045 * np.abs(t) ** 3)


def reaper(m):
    c = Clay((-0.25, -0.22, -0.14), (0.25, 0.21, 0.37), 0.0075)
    c.add(c.round([-0.13, -0.02, 0.15, 0.26, 0.34], [0.158, 0.150, 0.192, 0.194, 0.130], 0.72))
    # Closed on one side, like a coat for riding.
    line = c.x - 0.062 - 0.10 * (c.z - 0.05)
    c.add(np.maximum(np.abs(c.round([-0.13, -0.02, 0.15, 0.26, 0.34], [0.158, 0.150, 0.192, 0.194, 0.130], 0.72) - 0.004) - 0.0085, np.maximum(np.maximum(line, -c.x - 0.150), c.y)), 0.004)
    for s in (-1, 1):
        c.cut(np.maximum(np.abs(np.abs(c.x) - 0.118 + 0.10 * (c.z - 0.1)) - 0.0028, np.abs(c.y) - 9), 0.003)
    vest = c.mesh('vest', m['strap'])
    c = Clay((-0.12, -0.22, -0.10), (0.18, -0.06, 0.33), 0.0050)
    for i, z in enumerate((-0.055, 0.025, 0.105, 0.185, 0.262)):
        y = -float(np.interp(z, [-0.13, -0.02, 0.15, 0.26, 0.34], [0.158, 0.150, 0.192, 0.194, 0.130])) * 0.72
        c.add(clasp(c, (0.050 + 0.10 * (z - 0.05), y - 0.012 + 0.012, z), 0.032, euler(0, 0, 14)))
    clasps = c.mesh('clasps', m['bone'])
    p = {
        'head': [hair(m), bone_mask(m), shade(m['void'], 0.92)],
        'chest': [torso(m['crimson'], 0.166, 0.70), vest, clasps, standing(m['strap'], 0.128, 0.255, 0.445, 0.050, 0.80)],
        'robe': [robe(m['crimson'], 0.90, 0.150, 0.150, 71, torn=0.085, open_front=0.62, name='skirt', folds=1.35), robe(m['strap'], 0.70, 0.163, 0.135, 72, torn=0.045, open_front=1.55, name='tails', folds=0.8)],
        'hips': belt({**m, 'gold': m['bone']}, 0.160, 0.075, 0.80, 0.034),
        'cloak': [cloak(m['crimson'], 0.86, 0.178, 1.28, 73, 0.12, 0.30, step=0.0085, folds=1.3), cape(m['strap'], 0.165, 0.115, 74, folds=0.5)],
        'weapon': scythe(m),
    }
    c = Clay((-0.22, -0.24, -0.10), (0.22, 0.20, 0.08), 0.0058)
    # Finger bones that hang from the belt.
    for i, a in enumerate((-2.62, -2.38, -0.75, -0.50, -0.27)):
        x, y = math.cos(a) * 0.186, math.sin(a) * 0.150
        n = 0.070 + 0.016 * (i % 3)
        c.add(c.string([(x, y, 0.045), (x * 1.03, y * 1.03, 0.045 - n * 0.5), (x * 1.05, y * 1.05, 0.045 - n)], [0.0115, 0.0070, 0.0100]))
    p['hips'].append(c.mesh('charms', m['bone']))
    upper, glove = sleeve(m['crimson'], 0.29, 0.058, 0.050), fist(m['strap'], 1.04, 'glove')
    fore = sleeve(m['strap'], 0.27, 0.053, 0.041, 0.0015, 'bracer')
    c = Clay((-0.09, -0.09, -0.24), (0.09, 0.09, -0.02), 0.0052)
    for z in (-0.075, -0.130, -0.185):
        r = 0.053 + (0.041 - 0.053) * (-z / 0.27)
        c.add(clasp(c, (0, r + 0.001, z), 0.026))
    ties = c.mesh('ties', m['bone'])
    thigh, shin, sole = leg(m['coal'], 0.455, 0.077, 0.056), high_boot({**m, 'leather': m['strap']}), boot(m['strap'])
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], [fore, ties], [glove]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
        # Layers of black leather on the shoulder, held by a bone.
        c = Clay((-0.19, -0.17, -0.19), (0.19, 0.17, 0.15), 0.0070)
        x, y, z = c.local((sign * 0.020, 0, 0.010), euler(0, sign * 34, 0))
        r = np.sqrt(x * x + y * y + (z / 0.84) ** 2)
        polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
        k = polar / 0.46
        c.add(np.maximum(np.abs(r - 0.104 - 0.015 * (k - np.floor(k)) - 0.004 * np.floor(k)) - 0.0075, (polar - 1.62) * 0.12))
        pad = c.mesh('pad', m['strap'])
        c = Clay((-0.19, -0.17, -0.05), (0.19, 0.17, 0.17), 0.0056)
        c.add(clasp(c, (sign * 0.066, -0.010, 0.106), 0.045, euler(0, sign * 34, 90)))
        p[f'pad_{s}'] = [pad, c.mesh('pin', m['bone'])]
    return p


# --- Weaver: five lights around nothing ---------------------------------------------------------------------------------

#: What the five stones hold, in the order they sit around the ring.
FIVE = ('holy', 'storm', 'water', 'frost', 'force')


def five(m):
    """A staff. Its head is a ring with five stones in it, and the middle stays empty."""
    c = Clay((-0.05, -0.05, -1.00), (0.05, 0.05, 0.56), 0.0068)
    c.add(c.string([(0.006, 0, -0.96), (-0.008, 0.003, -0.55), (0.007, -0.003, -0.10), (-0.004, 0, 0.25), (0, 0, 0.52)], [0.0150, 0.0175, 0.0190, 0.0185, 0.0205]))
    a = np.arctan2(c.y, c.x)
    c.d = c.d + 0.0022 * np.sin(2 * a + c.z * 26)
    wood = c.mesh('staff', m['wood'])
    z0, r = 0.745, 0.165
    c = Clay((-0.26, -0.05, 0.42), (0.26, 0.05, z0 + 0.27), 0.0062)
    q = np.sqrt(c.x ** 2 + (c.z - z0) ** 2)
    c.add(np.sqrt((q - r) ** 2 + c.y ** 2) - 0.0125)
    c.add(c.string([(0, 0, 0.48), (0, 0, z0 - r - 0.02)], [0.026, 0.024]), 0.01)
    for s in (-1, 1):
        # Two arms hold the ring from below.
        c.add(c.string([(s * 0.012, 0, 0.525), (s * 0.085, 0, 0.565), (s * 0.150, 0, 0.635), (s * 0.172, 0, 0.700)], [0.016, 0.0135, 0.0115, 0.006]), 0.012)
    spots = [(math.cos(PI / 2 + i * 2 * PI / 5), math.sin(PI / 2 + i * 2 * PI / 5)) for i in range(5)]
    for x, z in spots:
        turn = euler(0, math.degrees(math.atan2(x, z)), 0)
        c.add(np.maximum(np.abs(c.ball((x * r, 0, z0 + z * r), (0.034, 0.034, 0.030), turn)) - 0.0062, np.abs(c.local((x * r, 0, z0 + z * r), turn)[2]) - 0.0085), 0.004)
    c.add(c.ball((0, 0, 0.50), (0.032, 0.032, 0.017)), 0.004)
    c.add(c.ball((0, 0, -0.955), (0.024, 0.024, 0.034)))
    frame_ = c.mesh('frame', m['oldgold'])
    out = [wood, frame_]
    for (x, z), kind in zip(spots, FIVE):
        at = (x * r, 0, z0 + z * r)
        c = Clay([v - 0.07 for v in at], [v + 0.07 for v in at], 0.0050)
        u, v, w = c.local(at, euler(0, math.degrees(math.atan2(x, z)), 0))
        # Six sides, pointed at both ends.
        side = np.maximum.reduce([np.abs(u * math.cos(k) + v * math.sin(k)) for k in (0, PI / 3, 2 * PI / 3)])
        c.add(np.maximum(side - 0.0265, (side * 0.9 + np.abs(w) * 0.55) - 0.0360))
        out.append(c.mesh(f'stone-{kind}', m[kind]))
    return out


def straw(m):
    c = Clay((-0.40, -0.40, 0.10), (0.40, 0.40, 0.42), 0.0078)
    q = np.sqrt(c.x ** 2 + c.y ** 2)
    a = np.arctan2(c.y, c.x)
    top = 0.375 - 0.62 * q + 0.32 * q * q
    c.add(np.maximum(np.abs(c.z - top) * 0.86 - 0.011, q - 0.365 + 0.006 * np.sin(23 * a)))
    c.d = c.d + 0.0022 * np.sin(q * 260) + 0.0016 * np.sin(a * 46)
    # An old one: a piece of the brim is gone.
    c.cut(c.limb((0.30, 0.24, 0.0), (0.30, 0.24, 0.5), 0.055), 0.01)
    hat = c.mesh('straw', m['straw'])
    c = Clay((-0.20, -0.20, 0.0), (0.20, 0.20, 0.40), 0.0068)
    q = np.sqrt(c.x ** 2 + c.y ** 2)
    top = 0.375 - 0.62 * q + 0.32 * q * q
    c.add(np.maximum(np.abs(c.z - top) - 0.017, np.abs(q - 0.135) - 0.020))
    c.add(np.maximum(np.abs(c.ball((0, -0.005, 0.12), (0.112, 0.128, 0.150))) - 0.005, np.abs(np.abs(c.x) - 0.095) - 0.010))
    return [hat, c.mesh('band', m['teal'])]


def scarf(mat, r=0.118, seed=4, name='scarf', tail=True):
    """Wound around the neck twice, its end hangs behind."""
    c = Clay((-0.22, -0.22, -0.05), (0.22, 0.30, 0.42), 0.0078)
    for z, q, tilt in ((0.315, r + 0.010, 10), (0.355, r - 0.004, -9)):
        x, y, w = c.local((0, -0.004, z), euler(tilt, 3, 0))
        a = np.arctan2(y, x)
        c.add(np.sqrt((np.sqrt(x * x + (y / 0.95) ** 2) - q) ** 2 + (w * 0.75) ** 2) - 0.036 - 0.004 * np.sin(5 * a + seed) - 0.003 * np.sin(w * 160), 0.008)
    if tail:
        y = 0.155 + 0.10 * np.clip(0.32 - c.z, 0, 1)
        c.add(np.maximum(np.abs(c.y - y) - 0.011, np.maximum(np.abs(c.x - 0.055) - 0.045, np.maximum(c.z - 0.34, 0.0 - c.z + 0.012 * np.sin(c.x * 90)))), 0.01)
    c.rough(0.004, 0.05, seed)
    return c.mesh(name, mat)


def weaver(m):
    p = {
        'head': [*straw(m), hooded(m['teal'], 0.90), mask({**m, 'leather': m['teal']}), shade(m['void'], 0.93)],
        'chest': [torso(m['sand'], 0.172, 0.72), scarf(m['teal'])],
        'robe': [robe(m['teal'], 0.94, 0.146, 0.165, 81, torn=0.030, folds=1.3, name='under'), robe(m['sand'], 0.72, 0.163, 0.150, 82, torn=0.035, open_front=0.95, folds=1.1, name='over')],
        'hips': belt({**m, 'strap': m['rust2']}, 0.168, 0.085, 0.82, 0.048),
        'cloak': [cape(m['sand'], 0.178, 0.185, 83, folds=1.0), cloak(m['teal'], 0.80, 0.180, 0.95, 84, 0.10, 0.10, step=0.0085)],
        'weapon': five(m),
    }
    p['robe'].append(front_cloth(m['sand'], 0.05, 0.062, 0.66, 'sash', 0.02, slope=0.20))
    c = Clay((-0.10, -0.42, -0.70), (0.10, -0.10, 0.02), 0.0066)
    # Marks sewn on it, nobody's letters.
    y = -0.172 + 0.20 * c.z + 1.1 * c.x * c.x * np.clip(1 + c.z / 0.66, 0, 1) + 0.012 * np.sin(c.x * 34 + float(np.random.default_rng(3).uniform(0, 6.28, 3)[0])) * np.clip(-c.z * 2, 0, 1) - 0.006
    ink = np.minimum.reduce([
        np.abs(np.abs(c.x) + np.abs(c.z + 0.16) * 0.8 - 0.034) - 0.0050, np.abs(np.sqrt(c.x ** 2 + (c.z + 0.30) ** 2) - 0.026) - 0.0050 + 9 * (c.z > -0.297),
        np.maximum(np.abs(np.abs(c.x) * 0.9 + (c.z + 0.40)) - 0.0050, np.abs(c.x) - 0.036), np.maximum(np.abs(np.abs(c.x) * 0.9 + (c.z + 0.43)) - 0.0050, np.abs(c.x) - 0.036),
        np.maximum(np.abs(c.z + 0.615) - 0.0055, np.abs(c.x) - 0.066)])
    c.add(np.maximum(np.abs(c.y - y) - 0.0080, ink))
    p['robe'].append(c.mesh('marks', m['teal']))
    up, fore, hand = sleeve(m['sand'], 0.29, 0.066, 0.062, 0.005), bell(m['sand'], b=0.122), fist(m['skin'], 1.06, 'hand')
    thigh, shin, sole = leg(m['teal'], 0.455, 0.070, 0.056), leg(m['teal'], 0.41, 0.054, 0.046, 'wraps'), boot(m['strap'], big=0.95)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [up], [fore], [hand]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
    return p


def hooded(mat, big):
    from heroes import hood
    return hood(mat, big)


# --- Artificer: brass, leather and a loud voice --------------------------------------------------------------------------

def beak(m):
    c = Clay((-0.12, -0.34, 0.0), (0.12, 0.08, 0.26), 0.0062)
    c.add(c.ball((0, -0.012, 0.115), (0.090, 0.100, 0.118)))
    c.add(c.string([(0, -0.085, 0.105), (0, -0.15, 0.090), (0, -0.21, 0.060), (0, -0.245, 0.020)], [0.054, 0.042, 0.027, 0.008]), 0.03)
    c.cut(np.maximum(np.abs(c.x) - 0.0018, c.y + 0.10), 0.003)
    leather = c.mesh('beak', m['leather'])
    c = Clay((-0.13, -0.26, 0.02), (0.13, 0.02, 0.21), 0.0052)
    for s in (-1, 1):
        c.add(c.ring((s * 0.045, -0.094, 0.140), 0.031, 0.0105, euler(78, 0, s * 22)))
        c.add(c.limb((s * 0.078, -0.070, 0.142), (s * 0.108, 0.0, 0.150), 0.0085, 0.0085))
        # Rivets along the seam of the beak.
        for y, z in ((-0.125, 0.108), (-0.165, 0.092), (-0.200, 0.071)):
            c.add(c.ball((s * (0.044 + 0.22 * (y + 0.125)), y - 0.008, z), 0.0062))
    c.add(np.maximum(np.abs(c.limb((0, -0.15, 0.090), (0, -0.21, 0.060), 0.042, 0.027) - 0.001) - 0.005, np.abs((c.y + 0.176) * 0.89 + (c.z - 0.077) * 0.45) - 0.0085))
    rims = c.mesh('goggles', m['gold'])
    c = Clay((-0.12, -0.16, 0.08), (0.12, 0.0, 0.20), 0.0052)
    for s in (-1, 1):
        c.add(c.ball((s * 0.045, -0.088, 0.140), (0.028, 0.012, 0.028), euler(0, 0, s * 22)))
    return [leather, rims, c.mesh('glass', m['amber'])]


def cap(m):
    """Leather sewn from six pieces, a band of brass, and a lens that can be turned down."""
    c = Clay((-0.17, -0.18, -0.09), (0.17, 0.20, 0.31), 0.0068)
    c.add(c.ball((0, 0.014, 0.145), (0.118, 0.136, 0.128)))
    c.add(np.maximum(c.round([-0.07, 0.03, 0.12], [0.128, 0.108, 0.112], 1.06), c.z - 0.12), 0.03)
    c.cut(c.ball((0, -0.150, 0.095), (0.082, 0.120, 0.120)), 0.012)
    c.keep(-(c.z + 0.062))
    a = np.arctan2(c.y - 0.014, c.x)
    c.d = c.d + 0.0060 * (np.abs(np.sin(a * 3)) < 0.055) * (c.z > 0.16) + 0.0025 * np.sin(c.z * 70 + a)
    leather = c.mesh('cap', m['strap'])
    c = Clay((-0.19, -0.20, 0.10), (0.19, 0.20, 0.31), 0.0062)
    d = c.ball((0, 0.014, 0.145), (0.118, 0.136, 0.128))
    c.add(np.maximum(np.abs(d - 0.002) - 0.0075, np.abs(c.z - 0.190 - 0.10 * c.y) - 0.0125))
    c.add(c.gear((0.124, 0.010, 0.190), 0.036, 0.0075, 11, 0.010, euler(0, 90, 0), 0.012))
    c.add(c.ball((0.128, 0.010, 0.190), 0.0135))
    c.add(c.string([(0.130, 0.0, 0.200), (0.118, -0.085, 0.232), (0.070, -0.138, 0.232)], [0.0070, 0.0062, 0.0062]), 0.004)
    c.add(c.ring((0.050, -0.142, 0.228), 0.0245, 0.0062, euler(64, 0, 14)))
    return [leather, c.mesh('fittings', m['gold'])]


def launcher(m):
    """Two hands, brass and a spring. The right hand is at 0, the left one 0.36 further; it throws along +z, and its top looks to -y."""
    y0 = -0.092
    zs, rs = [0.10, 0.16, 0.24, 0.36, 0.48, 0.58, 0.66, 0.70], [0.082, 0.070, 0.060, 0.059, 0.068, 0.090, 0.130, 0.152]
    c = Clay((-0.19, y0 - 0.19, 0.06), (0.19, y0 + 0.19, 0.74), 0.0070)
    body = c.round(zs, rs, 1.0, at=(0, y0))
    d = np.maximum(body, np.abs(c.z - 0.40) - 0.30)
    c.add(np.maximum(d, -np.maximum(body + 0.0135, 0.20 - c.z)))
    c.add(c.ring((0, y0, 0.697), 0.150, 0.0125))
    for z, r in ((0.17, 0.076), (0.30, 0.066), (0.44, 0.070)):
        c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + (c.y - y0) ** 2) - r) - 0.0085, np.abs(c.z - z) - 0.0125), 0.003)
    bell_ = c.mesh('bell', m['gold'])
    c = Clay((-0.10, y0 - 0.10, -0.12), (0.10, y0 + 0.10, 0.14), 0.0065)
    c.add(c.ball((0, y0, 0.010), (0.070, 0.070, 0.104)))
    heat = c.mesh('heat', m['chamber'])
    c = Clay((-0.13, y0 - 0.13, -0.36), (0.13, 0.12, 0.46), 0.0066)
    a = np.arctan2(c.y - y0, c.x)
    q = np.sqrt(c.x ** 2 + (c.y - y0) ** 2)
    # Six ribs hold the glass, a boiler closes it behind.
    shell = c.ball((0, y0, 0.010), (0.080, 0.080, 0.118))
    c.add(np.maximum(np.abs(shell) - 0.0070, np.abs(np.sin(a * 3 + PI / 2)) * q / 3 - 0.0065))
    c.add(np.maximum(c.round([-0.345, -0.315, -0.22, -0.13, -0.085], [0.020, 0.048, 0.082, 0.086, 0.062], at=(0, y0)), np.abs(c.z + 0.215) - 0.130), 0.004)
    for z, r in ((-0.225, 0.0855), (-0.110, 0.0810), (0.108, 0.0800)):
        c.add(np.maximum(np.abs(q - r) - 0.0095, np.abs(c.z - z) - 0.0110), 0.003)
    c.add(c.ball((0, y0, -0.350), 0.026))
    # A beam below it, and what the hands hold.
    c.add(c.box((0, -0.016, 0.09), (0.017, 0.014, 0.33), soft=0.004))
    c.add(c.limb((0, y0 + 0.05, 0.38), (0, -0.016, 0.38), 0.016))
    c.add(c.limb((0, y0 + 0.07, -0.20), (0, -0.016, -0.20), 0.016))
    steel = c.mesh('works', m['plate2'])
    c = Clay((-0.05, -0.05, -0.10), (0.05, 0.12, 0.44), 0.0062)
    c.add(c.string([(0, -0.012, 0.012), (0, 0.030, 0.0), (0, 0.082, -0.030)], [0.019, 0.0195, 0.022]))
    c.add(c.string([(0, -0.012, 0.362), (0, 0.075, 0.362)], [0.0185, 0.0205]))
    wood = c.mesh('handles', m['wood'])
    c = Clay((-0.185, y0 - 0.14, -0.06), (-0.060, y0 + 0.13, 0.34), 0.0056)
    side = euler(0, 90, 0)
    c.add(c.gear((-0.094, y0 - 0.005, 0.085), 0.070, 0.0090, 12, 0.020, side))
    c.add(c.gear((-0.094, y0 - 0.004, 0.212), 0.042, 0.0090, 7, 0.018, side))
    c.add(c.limb((-0.075, y0 - 0.005, 0.085), (-0.140, y0 - 0.005, 0.085), 0.0125))
    c.add(c.limb((-0.075, y0 - 0.004, 0.212), (-0.108, y0 - 0.004, 0.212), 0.0110))
    # The crank.
    c.add(c.string([(-0.136, y0 - 0.005, 0.085), (-0.136, y0 - 0.075, 0.040)], [0.0110, 0.0095]))
    c.add(c.limb((-0.136, y0 - 0.075, 0.040), (-0.172, y0 - 0.075, 0.040), 0.0125, 0.0140))
    right = c.mesh('gears', m['oldgold'], fine=1.8)
    c = Clay((0.055, y0 - 0.12, -0.10), (0.125, y0 + 0.12, 0.24), 0.0060)
    c.add(c.gear((0.092, y0 - 0.012, 0.135), 0.058, 0.0085, 10, 0.018, side))
    c.add(c.limb((0.070, y0 - 0.012, 0.135), (0.106, y0 - 0.012, 0.135), 0.0115))
    return [bell_, heat, steel, wood, right, c.mesh('gear', m['oldgold'], fine=1.8)]


def backpack(m):
    """A small wheel on the back, and the box that drives it."""
    c = Clay((-0.17, 0.08, -0.07), (0.17, 0.32, 0.33), 0.0072)
    c.add(c.box((0, 0.165, 0.115), (0.105, 0.052, 0.145), soft=0.022))
    for s in (-1, 1):
        c.add(np.maximum(np.abs(c.box((0, 0.165, 0.115), (0.110, 0.057, 0.150), soft=0.022)) - 0.004, np.abs(c.x - s * 0.062) - 0.013))
    box = c.mesh('box', m['leather'])
    c = Clay((-0.17, 0.18, -0.06), (0.17, 0.34, 0.33), 0.0064)
    flat = euler(90, 0, 0)
    c.add(c.gear((0, 0.245, 0.125), 0.118, 0.0125, 12, 0.030, flat))
    c.cut(np.maximum(np.abs(np.sqrt(c.x ** 2 + (c.z - 0.125) ** 2) - 0.066) - 0.022, 0.2475 - c.y), 0.004)
    c.add(c.limb((0, 0.20, 0.125), (0, 0.272, 0.125), 0.0215))
    c.add(c.ball((0, 0.274, 0.125), (0.024, 0.014, 0.024)))
    c.add(c.gear((0.118, 0.236, 0.275), 0.042, 0.0105, 7, 0.020, flat))
    c.add(c.limb((0.118, 0.20, 0.275), (0.118, 0.256, 0.275), 0.0130))
    return [box, c.mesh('wheel', m['gold'], fine=2.2)]


def tools(m):
    """Hammer, tongs and two bottles on the belt."""
    c = Clay((-0.30, -0.22, -0.26), (0.30, 0.16, 0.09), 0.0062)
    c.add(c.string([(-0.200, -0.035, 0.05), (-0.206, -0.040, -0.20)], [0.0105, 0.0125]))
    wood = c.mesh('haft', m['wood'])
    c = Clay((-0.30, -0.22, -0.26), (0.30, 0.16, 0.10), 0.0058)
    c.add(c.box((-0.200, -0.035, 0.055), (0.021, 0.052, 0.020), soft=0.004))
    for s in (-1, 1):
        c.add(c.string([(0.196, -0.030 + s * 0.022, -0.21), (0.200, -0.030 + s * 0.014, -0.06), (0.200, -0.030 - s * 0.010, 0.0), (0.198, -0.030 - s * 0.024, 0.045), (0.196, -0.030 - s * 0.006, 0.075)], [0.0070, 0.0075, 0.0085, 0.0080, 0.0060]))
    iron = c.mesh('tools', m['steel'])
    glass = Clay((-0.20, 0.02, -0.12), (0.24, 0.26, 0.14), 0.0058)
    corks = Clay((-0.20, 0.02, -0.12), (0.24, 0.26, 0.14), 0.0058)
    for a in (0.62, 1.02):
        x, y = math.cos(a) * 0.200, math.sin(a) * 0.172
        glass.add(glass.ball((x, y, 0.004), (0.031, 0.031, 0.042)))
        glass.add(glass.limb((x, y, 0.03), (x, y, 0.066), 0.0125), 0.006)
        corks.add(corks.limb((x, y, 0.066), (x, y, 0.088), 0.0150))
    return [wood, iron, glass.mesh('bottles', m['amber']), corks.mesh('corks', m['wood'])]


def artificer(m):
    c = Clay((-0.20, -0.23, -0.14), (0.20, 0.20, 0.37), 0.0072)
    d = c.round([-0.13, -0.02, 0.16, 0.27, 0.34], [0.166, 0.158, 0.188, 0.198, 0.138], 0.735)
    bib = np.maximum(np.abs(c.x) - 0.118 + 0.20 * np.clip(c.z - 0.14, 0, 1), np.maximum(c.z - 0.262, c.y))
    # The bib in front, and straps that cross behind.
    behind = np.maximum(np.abs(np.abs(c.x) - 0.045 - 0.36 * np.clip(c.z - 0.06, -1, 1)) - 0.019, -c.y)
    over = np.maximum(np.abs(np.abs(c.x) - 0.098) - 0.019, 0.22 - c.z)
    c.add(np.maximum(np.abs(d - 0.003) - 0.0085, np.minimum(np.minimum(bib, behind), over)))
    c.add(np.maximum(np.abs(d - 0.012) - 0.0075, np.maximum(np.abs(c.x - 0.020) - 0.046, np.maximum(np.abs(c.z - 0.105) - 0.040, c.y))), 0.003)
    apron = c.mesh('bib', m['leather'])
    c = Clay((-0.20, -0.23, 0.05), (0.20, 0.0, 0.30), 0.0052)
    for s in (-1, 1):
        c.add(c.ball((s * 0.098, -0.140, 0.236), (0.015, 0.009, 0.015)))
    for x, h in ((-0.004, 0.186), (0.016, 0.200), (0.038, 0.178)):
        c.add(c.limb((x, -0.148, 0.115), (x, -0.153, h), 0.0056, 0.0050))
    studs = c.mesh('studs', m['gold'])
    p = {
        'head': [*cap(m), *beak(m), shade(m['void'], 0.9)],
        'chest': [torso(m['linen'], 0.176, 0.74), apron, studs, *backpack(m)],
        'robe': [front_cloth(m['leather'], 0.06, 0.150, 0.66, 'apron', 0.045, 0.0095, slope=0.15, torn=0.006), robe(m['leather'], 0.44, 0.166, 0.105, 91, torn=0.018, open_front=1.45, folds=0.9, name='tails')],
        'hips': belt(m, 0.176, 0.080, 0.84, 0.034) + tools(m),
        'weapon': launcher(m),
    }
    up, hand = sleeve(m['linen'], 0.29, 0.068, 0.062, 0.006), fist(m['strap'], 1.12, 'glove')
    c = Clay((-0.13, -0.13, -0.32), (0.13, 0.13, 0.07), 0.0070)
    c.add(c.limb((0, 0, 0), (0, 0, -0.10), 0.056, 0.052))
    d = c.round([-0.085, -0.17, -0.265], [0.082, 0.064, 0.052])
    c.add(np.maximum(d, np.maximum(c.z + 0.085, -(c.z + 0.262))), 0.004)
    c.add(np.maximum(np.abs(d) - 0.008, np.abs(c.z + 0.100) - 0.014), 0.004)
    cuff = c.mesh('cuff', m['leather'])
    c = Clay((-0.10, -0.10, -0.26), (0.10, 0.10, -0.06), 0.0056)
    for z in (-0.150, -0.215):
        r = float(np.interp(z, [-0.265, -0.17, -0.085], [0.052, 0.064, 0.082]))
        c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + c.y ** 2) - r - 0.003) - 0.0060, np.abs(c.z - z) - 0.0095))
    rings = c.mesh('rings', m['gold'])
    thigh, shin, sole = leg(m['coal'], 0.455, 0.084, 0.064), high_boot(m), boot(m['leather'], big=1.08)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [up], [cuff, rings], [hand]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
    p['pad_l'] = pauldron({**m, 'plate': m['oldgold'], 'gold': m['plate2']}, 1, 0.80)
    c = Clay((-0.13, -0.12, -0.13), (0.13, 0.12, 0.12), 0.0072)
    c.add(np.maximum(np.abs(c.ball((-0.006, 0, 0.0), (0.088, 0.090, 0.092))) - 0.0085, -c.z - 0.055))
    p['pad_r'] = [c.mesh('pad', m['leather'])]
    return p


# --- What stands around -------------------------------------------------------------------------------------------------

def lathe(name, mat, zs, rs, step=0.012, cuts=None, rough=0.0, seed=3):
    w = max(rs) + 0.06
    c = Clay((-w, -w, min(zs) - 0.03), (w, w, max(zs) + 0.03), step)
    c.add(np.maximum(c.round(zs, rs), np.maximum(c.z - max(zs), min(zs) - c.z)))
    if cuts:
        cuts(c)
    if rough:
        c.rough(rough, 0.09, seed)
    return c.mesh(name, mat)


def altar(m, rock):
    """The table on which a run is laid out: three steps, a slab with grooves, and a bowl of embers in it."""
    c = Clay((-1.55, -1.55, -0.02), (1.55, 1.55, 1.12), 0.020)
    octa = lambda r: np.maximum(np.maximum(np.abs(c.x), np.abs(c.y)), (np.abs(c.x) + np.abs(c.y)) * 0.7071) - r
    for r, z0, z1 in ((1.48, 0.0, 0.13), (1.22, 0.10, 0.26), (0.66, 0.24, 0.80), (0.98, 0.78, 1.0)):
        c.add(np.maximum(octa(r), np.abs(c.z - (z0 + z1) / 2) - (z1 - z0) / 2), 0.012)
    q = np.sqrt(c.x ** 2 + c.y ** 2)
    a = np.arctan2(c.y, c.x)
    c.cut(c.ball((0, 0, 1.06), (0.40, 0.40, 0.17)), 0.02)
    # Channels run from the bowl to four places at the rim.
    for i in range(4):
        w = np.abs(np.mod(a - i * PI / 2 - PI / 4 + PI, 2 * PI) - PI) * q
        c.cut(np.maximum(w - 0.030, np.maximum(0.955 - c.z, np.maximum(q - 0.84, 0.3 - q))), 0.01)
        x, y = math.cos(i * PI / 2 + PI / 4) * 0.84, math.sin(i * PI / 2 + PI / 4) * 0.84
        c.cut(c.ball((x, y, 1.03), (0.10, 0.10, 0.07)), 0.01)
    c.cut(np.maximum(np.abs(q - 0.60) - 0.012, 0.972 - c.z), 0.004)
    c.rough(0.010, 0.10, 5)
    stone = c.mesh('altar', rock)
    c = Clay((-0.5, -0.5, 0.80), (0.5, 0.5, 1.10), 0.014)
    rnd = np.random.default_rng(4)
    for i in range(46):
        r, t = 0.30 * math.sqrt(rnd.uniform()), rnd.uniform(0, 2 * PI)
        c.add(c.ball((math.cos(t) * r, math.sin(t) * r, 0.955 + 0.3 * (r * r)), (rnd.uniform(0.03, 0.055), rnd.uniform(0.03, 0.055), rnd.uniform(0.022, 0.04))), 0.004)
    coals = c.mesh('coals', m['ember'])
    c = Clay((-1.05, -1.05, 0.88), (1.05, 1.05, 1.03), 0.012)
    octa = np.maximum(np.maximum(np.abs(c.x), np.abs(c.y)), (np.abs(c.x) + np.abs(c.y)) * 0.7071) - 0.985
    c.add(np.maximum(np.abs(octa) - 0.014, np.abs(c.z - 0.955) - 0.030))
    return [stone, coals, c.mesh('hoop', m['oldgold'])]


def pedestal(m, rock):
    c = Clay((-0.62, -0.62, -0.02), (0.62, 0.62, 0.62), 0.013)
    octa = lambda r: np.maximum(np.maximum(np.abs(c.x), np.abs(c.y)), (np.abs(c.x) + np.abs(c.y)) * 0.7071) - r
    for r, z0, z1 in ((0.58, 0.0, 0.10), (0.49, 0.08, 0.18), (0.40, 0.16, 0.34), (0.50, 0.33, 0.42)):
        c.add(np.maximum(octa(r), np.abs(c.z - (z0 + z1) / 2) - (z1 - z0) / 2), 0.01)
    c.rough(0.006, 0.08, 6)
    base = c.mesh('pedestal', rock)
    c = Clay((-0.56, -0.56, 0.34), (0.56, 0.56, 0.44), 0.009)
    octa = np.maximum(np.maximum(np.abs(c.x), np.abs(c.y)), (np.abs(c.x) + np.abs(c.y)) * 0.7071) - 0.497
    c.add(np.maximum(np.abs(octa) - 0.010, np.abs(c.z - 0.385) - 0.018))
    return [base, c.mesh('hoop', m['oldgold'])]


def dummy(m):
    """Stuffed with straw, on a pole, in an old breastplate."""
    c = Clay((-0.62, -0.32, 0.0), (0.62, 0.32, 1.95), 0.013)
    c.add(c.string([(0, 0, 0.72), (0, 0, 1.02), (0, 0, 1.36)], [0.17, 0.205, 0.17]))
    c.add(c.ball((0, 0, 1.66), (0.135, 0.140, 0.165)), 0.03)
    c.add(c.limb((-0.50, 0, 1.38), (0.50, 0, 1.38), 0.080, 0.080), 0.03)
    c.rough(0.016, 0.045, 7, 3)
    straw_ = c.mesh('stuffing', m['straw'])
    c = Clay((-0.66, -0.12, -0.02), (0.66, 0.12, 1.80), 0.011)
    c.add(c.limb((0, 0, 0.0), (0, 0, 1.5), 0.050, 0.045))
    c.add(c.limb((-0.62, 0, 1.38), (0.62, 0, 1.38), 0.030, 0.030))
    for x in (-0.36, 0.36):
        c.add(c.limb((x, 0, 0.03), (0, 0, 0.36), 0.030, 0.026))
    wood = c.mesh('frame', m['wood'])
    c = Clay((-0.64, -0.34, 0.60), (0.64, 0.34, 1.80), 0.0095)
    for z, r in ((0.84, 0.205), (1.18, 0.214)):
        q = np.sqrt(c.x ** 2 + c.y ** 2)
        c.add(np.maximum(np.abs(q - r) - 0.014, np.abs(c.z - z - 0.03 * np.sin(c.x * 6)) - 0.030))
    for s in (-1, 1):
        c.add(np.maximum(np.abs(np.sqrt(c.y ** 2 + (c.z - 1.38) ** 2) - 0.090) - 0.012, np.abs(c.x - s * 0.42) - 0.022))
    c.add(np.maximum(np.abs(np.sqrt((c.x / 0.95) ** 2 + c.y ** 2) - 0.150) - 0.013, np.abs(c.z - 1.545) - 0.018))
    ropes = c.mesh('ropes', m['strap'])
    c = Clay((-0.22, -0.30, 0.86), (0.22, -0.10, 1.34), 0.0080)
    q = np.sqrt(c.x ** 2 + (c.z - 1.10) ** 2)
    y = -0.225 + 0.9 * c.x ** 2
    c.add(np.maximum(np.abs(c.y - y) - 0.016, q - 0.165))
    c.cut(np.maximum(np.abs(q - 0.105) - 0.006, c.y - y + 0.006))
    c.cut(np.maximum(np.abs(q - 0.045) - 0.006, c.y - y + 0.006))
    return [straw_, wood, ropes, c.mesh('mark', m['rust'])]


def urn(m, clay):
    def cuts(c):
        c.cut(np.maximum(np.sqrt(c.x ** 2 + c.y ** 2) - 0.105, 0.58 - c.z), 0.01)
        for z in (0.44, 0.40):
            c.cut(np.abs(np.sqrt((np.sqrt(c.x ** 2 + c.y ** 2) - 0.262) ** 2 + (c.z - z) ** 2)) - 0.012, 0.005)
    return [lathe('urn', clay, [0.0, 0.03, 0.20, 0.42, 0.58, 0.66, 0.72, 0.76], [0.13, 0.145, 0.225, 0.258, 0.190, 0.115, 0.125, 0.160], 0.010, cuts, 0.004)]


def barrel(m):
    c = Clay((-0.40, -0.40, -0.02), (0.40, 0.40, 1.00), 0.011)
    a = np.arctan2(c.y, c.x)
    r = np.sqrt(c.x ** 2 + c.y ** 2)
    body = c.round([0.0, 0.25, 0.48, 0.71, 0.96], [0.285, 0.330, 0.345, 0.330, 0.285])
    c.add(np.maximum(body, np.abs(c.z - 0.48) - 0.48))
    c.cut(np.maximum(np.abs(np.sin(a * 8)) * r / 8 - 0.0045, -(body + 0.012)), 0.004)
    c.cut(np.maximum(r - 0.255, np.minimum(0.925 - c.z, c.z - 0.035)), 0.004)
    staves = c.mesh('staves', m['wood'])
    c = Clay((-0.40, -0.40, -0.02), (0.40, 0.40, 1.00), 0.0095)
    body = c.round([0.0, 0.25, 0.48, 0.71, 0.96], [0.285, 0.330, 0.345, 0.330, 0.285])
    hoops = np.minimum.reduce([np.abs(c.z - z) - 0.026 for z in (0.075, 0.275, 0.685, 0.885)])
    c.add(np.maximum(np.abs(body - 0.004) - 0.010, hoops))
    iron = c.mesh('hoops', m['black'])
    # A flame painted on it: this one burns.
    c = Clay((-0.22, -0.40, 0.30), (0.22, -0.20, 0.72), 0.0080)
    body = c.round([0.0, 0.25, 0.48, 0.71, 0.96], [0.285, 0.330, 0.345, 0.330, 0.285])
    sign = np.minimum(c.limb((0, -0.34, 0.41), (0, -0.34, 0.46), 0.062, 0.058), c.string([(0, -0.34, 0.46), (0.018, -0.34, 0.55), (-0.004, -0.34, 0.635)], [0.056, 0.034, 0.003]))
    c.add(np.maximum(np.abs(body - 0.002) - 0.006, sign))
    return [staves, iron, c.mesh('sign', m['ember'])]


def vent(m, rock):
    """A grate in the ground. Hot air throws up whoever stands on it."""
    c = Clay((-1.10, -1.10, -0.06), (1.10, 1.10, 0.20), 0.016)
    r = np.sqrt(c.x ** 2 + c.y ** 2)
    a = np.arctan2(c.y, c.x)
    c.add(np.maximum(np.abs(r - 0.88) - 0.16, np.abs(c.z - 0.03) - 0.09 + 0.35 * np.clip(np.abs(r - 0.88) - 0.08, 0, 1)))
    c.cut(np.maximum(np.abs(np.sin(a * 6)) * r / 6 - 0.010, 0.07 - c.z), 0.006)
    c.rough(0.006, 0.08, 9)
    ring = c.mesh('kerb', rock)
    c = Clay((-0.80, -0.80, 0.0), (0.80, 0.80, 0.12), 0.011)
    r = np.sqrt(c.x ** 2 + c.y ** 2)
    bars = np.minimum(np.abs(((c.x / 0.22 + 0.5) % 1) - 0.5) * 0.22 - 0.022, np.minimum(np.abs(r - 0.72) - 0.030, np.abs(r - 0.36) - 0.022))
    c.add(np.maximum(np.maximum(bars, r - 0.75), np.abs(c.z - 0.05) - 0.026))
    grate = c.mesh('grate', m['black'])
    c = Clay((-0.80, -0.80, -0.05), (0.80, 0.80, 0.05), 0.016)
    c.add(np.maximum(np.sqrt(c.x ** 2 + c.y ** 2) - 0.74, np.abs(c.z) - 0.018))
    return [ring, grate, c.mesh('heat', m['ember'])]


def spikes(m, rock):
    """Points that come out of the ground. The plate stays where it is, the points are a joint of their own."""
    c = Clay((-0.92, -0.92, 0.0), (0.92, 0.92, 0.08), 0.014)
    edge = np.maximum(np.abs(c.x), np.abs(c.y))
    c.add(np.maximum(edge - 0.88, np.abs(c.z - 0.028) - 0.030))
    spot = (((np.stack([c.x, c.y]) / 0.35 + 0.5) % 1) - 0.5) * 0.35
    c.cut(np.maximum(np.sqrt(spot[0] ** 2 + spot[1] ** 2) - 0.060, edge - 0.80), 0.006)
    plate = c.mesh('plate', m['black'])
    c = Clay((-0.86, -0.86, -0.02), (0.86, 0.86, 0.78), 0.014)
    for i in range(-2, 3):
        for k in range(-2, 3):
            c.add(c.limb((i * 0.35, k * 0.35, 0.0), (i * 0.35, k * 0.35, 0.72), 0.036, 0.004))
    return {'root': [plate], 'weapon': [c.mesh('points', m['steel'])]}
