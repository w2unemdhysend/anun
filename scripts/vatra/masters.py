"""The masters of the lands, one more for each kind of place. Built at the size of a man; poses.ts makes them as tall as they are. Every function gives {joint: [mesh, ...]}."""
import math

import numpy as np
from mathutils import Matrix, Vector

import heroes
from dead import claw, eyes, fist, foot, long_bone, pelvis, rag, ribs, skull
from foes import block, worn
from sculpt import Clay, euler, f32, gathered, put

PI = math.pi


def facing(at, way, size=1.0, roll=0.0):
    """Puts a thing at `at` so that its front (-y) looks along `way`."""
    w = Vector(way).normalized()
    return Matrix.Translation(at) @ (-w).to_track_quat('Y', 'Z').to_matrix().to_4x4() @ euler(0, roll, 0) @ Matrix.Scale(size, 4)


# --- Warden: keeps the bones, and is made of them --------------------------------------------------------------------------

def bone_crown(m):
    """Fingers of many hands, all of them pointing up."""
    c = Clay((-0.30, -0.28, 0.12), (0.30, 0.32, 0.86), 0.0072)
    c.add(c.ring((0, 0.024, 0.262), 0.122, 0.0175, wide=1.16))
    for i in range(13):
        a = -PI / 2 + (i - 6) * 0.483
        x, y = math.cos(a), math.sin(a)
        h = 0.27 + 0.13 * math.cos((i - 6) * 0.52) + 0.05 * (i % 2)
        at = [(x * 0.124, 0.024 + y * 0.144, 0.250)]
        for t, out in ((0.36, 0.050), (0.68, 0.066), (1.0, 0.040)):
            at.append((x * (0.124 + out), 0.024 + y * (0.144 + out), 0.250 + h * t))
        c.add(c.string(at, [0.0165, 0.0130, 0.0105, 0.0030]), 0.006)
        for p, r in ((at[1], 0.0195), (at[2], 0.0160)):
            c.add(c.ball(p, r), 0.006)
    c.rough(0.003, 0.04, 5)
    return c.mesh('crown', m['bone'])


def bone_sword(m, long=1.42):
    """Split from the thigh of something larger."""
    c = Clay((-0.17, -0.045, 0.04), (0.17, 0.045, long + 0.10), 0.0078)
    z = [0.06, 0.26, 0.50, 0.80, 1.10, long - 0.10, long + 0.06]
    x = [0.0, 0.004, 0.012, 0.016, 0.010, -0.010, -0.045]
    d = c.leaf(list(zip(x, z)), [0.050, 0.066, 0.076, 0.088, 0.100, 0.078, 0.004], 0.024)
    c.add(d)
    c.add(c.string([(0, 0, 0.05), (0.006, 0, 0.50), (0.008, 0, 1.05), (-0.022, 0, long - 0.08)], [0.030, 0.026, 0.021, 0.006]), 0.02)
    for px, pz, r in ((0.098, 0.60, 0.030), (-0.082, 0.84, 0.034), (0.116, 1.02, 0.026), (-0.066, 0.44, 0.022), (-0.096, 1.16, 0.024), (0.086, 0.36, 0.018)):
        c.cut(c.ball((px, 0, pz), (r, 0.06, r * 1.5)), 0.004)
    c.cut(np.maximum(np.abs(c.x - 0.008 - 0.010 * np.sin(c.z * 17)) - 0.0095, np.maximum(0.019 - np.abs(c.y), np.abs(c.z - 0.66) - 0.36)), 0.004)
    c.rough(0.004, 0.06, 7)
    blade = c.mesh('blade', m['bone'])
    c = Clay((-0.04, -0.035, 0.26), (0.05, 0.035, 1.06), 0.0056)
    c.add(np.maximum(np.abs(c.x - 0.008 - 0.010 * np.sin(c.z * 17)) - 0.0085, np.maximum(np.abs(c.y) - 0.0205, np.abs(c.z - 0.66) - 0.35)))
    line = c.mesh('line', m['chill'], fine=0.7)
    # Where the blade begins two ribs go up along it.
    c = Clay((-0.22, -0.07, -0.52), (0.22, 0.07, 0.36), 0.0070)
    for s in (-1, 1):
        c.add(c.string([(0, 0, 0.040), (s * 0.085, 0, 0.052), (s * 0.150, 0, 0.130), (s * 0.148, 0, 0.225), (s * 0.118, 0, 0.300)], [0.026, 0.021, 0.016, 0.011, 0.003]), 0.008)
    for i in range(9):
        c.add(c.ball((0, 0, 0.020 - i * 0.054), (0.0265, 0.0265, 0.0265)), 0.010)
    c.add(c.ball((0, 0, -0.470), (0.040, 0.034, 0.036)), 0.01)
    return [blade, line, c.mesh('hilt', m['deadbone'])]


def cage(m):
    """Somebody's ribs, bound to the arm. They have stopped a great deal."""
    c = Clay((-0.33, -0.27, -0.44), (0.33, 0.08, 0.44), 0.0082)
    for i in range(11):
        z = 0.345 - i * 0.065
        k = math.sin((i + 0.9) / 11.6 * PI)
        w = 0.075 + 0.215 * k
        for s in (-1, 1):
            pts = [(s * w * math.sin(a), -0.045 - (0.130 + 0.055 * k) * math.cos(a) + 0.05 * (1 - k), z - 0.050 * math.sin(a) + 0.030 * math.sin(2 * a)) for a in (0.0, 0.30, 0.62, 0.95, 1.28, 1.62, 1.95)]
            c.add(c.string(pts, [0.0165, 0.0190, 0.0200, 0.0195, 0.0180, 0.0150, 0.0060]), 0.006)
    for i in range(13):
        z = 0.375 - i * 0.0625
        k = math.sin((i + 0.6) / 13.2 * PI)
        c.add(c.ball((0, -0.050 - (0.130 + 0.055 * k) + 0.05 * (1 - k), z), (0.032, 0.026, 0.027)), 0.010)
        c.add(c.limb((0, -0.200 - 0.04 * k + 0.04, z), (0, -0.222 - 0.045 * k + 0.05, z - 0.020), 0.013, 0.005), 0.006)
    c.rough(0.003, 0.05, 9)
    front = c.mesh('cage', m['oldbone'])
    c = Clay((-0.30, -0.16, -0.36), (0.30, 0.09, 0.36), 0.0095)
    k = np.sqrt((c.x / 0.250) ** 2 + (c.z / 0.330) ** 2)
    c.add(np.maximum(np.abs(c.y + 0.085 - 0.11 * k * k) - 0.012, (k - 1) * 0.24 + 0.012 * np.sin(np.arctan2(c.x, c.z) * 9)))
    for z in (-0.10, 0.10):
        c.add(c.ring((0, 0.015, z), 0.052, 0.012), 0.004)
    return [front, c.mesh('hide', m['leather'])]


def warden(m):
    bone, old, coat = m['bone'], m['oldbone'], m['coal']
    c = Clay((-0.26, -0.22, -0.16), (0.26, 0.22, 0.36), 0.0085)
    c.add(c.ball((0, 0.0, 0.150), (0.120, 0.080, 0.150)))
    c.rough(0.014, 0.05, 3)
    ghost = c.mesh('ghost', m['chill'], fine=0.7)
    # The coat over the back, open in front; outside, the ribs of others are sewn to it.
    c = Clay((-0.34, -0.28, -0.24), (0.34, 0.30, 0.46), 0.0085)
    d = c.round([-0.22, 0.0, 0.18, 0.31, 0.38], [0.175, 0.190, 0.232, 0.205, 0.120], 0.80, lambda a, z: 0.004 * np.sin(17 * a))
    a = np.arctan2(c.y, c.x)
    away = np.abs(np.mod(a + PI / 2 + PI, 2 * PI) - PI)
    c.add(np.maximum(np.abs(d) - 0.011, (0.50 - away) * 0.2))
    vest = c.mesh('vest', coat)
    c = Clay((-0.36, -0.32, -0.20), (0.36, 0.34, 0.44), 0.0074)
    for i in range(6):
        z = 0.285 - i * 0.082
        for s in (-1, 1):
            r = (0.222, 0.246, 0.252, 0.236, 0.218, 0.206)[i]
            pts = [(s * r * math.sin(b), r * 0.80 * math.cos(b), z + 0.045 - 0.085 * b / 2.6) for b in (1.05, 1.30, 1.55, 1.80, 2.05, 2.30, 2.55)]
            c.add(c.string(pts, [0.0170, 0.0175, 0.0170, 0.0160, 0.0140, 0.0110, 0.0040]), 0.004)
    outer = c.mesh('sewn', old)
    small = skull(old, 'small', 0.80)
    row = []
    for i in range(7):
        a = PI / 2 + (i - 3) * 0.66
        x, y = math.cos(a), math.sin(a)
        row.append((small, facing((x * 0.225, y * 0.175 + 0.012, 0.300 + 0.045 * max(0, y)), (x, y, -0.25), 0.62 + 0.05 * (i % 2))))
    collar = gathered('collar', row, 1.25)
    p = {'chest': [ghost, ribs(bone, 0.0150, 5), vest, outer, collar],
         'head': [skull(bone, 'face', 1.24), eyes(m['cold'], 1.24, 0.0135), bone_crown(m)]}
    # Two halves of a long coat. Rows of bone hold them down.
    p['cloak'] = [heroes.cloak(coat, 1.42, 0.250, 1.62, 61, 0.24, 0.16, folds=1.2)]
    # A back of bones on the back of the coat: that is what those see who run behind him.
    c = Clay((-0.40, 0.10, -1.02), (0.40, 0.50, 0.02), 0.0082)
    line = lambda z: float(np.interp(-z, [0.0, 0.16, 0.55, 1.42], [0.180, 0.272, 0.330, 0.400]))
    for i in range(17):
        z = -0.045 - i * 0.056
        y = line(z)
        k = 1.0 - 0.022 * i
        c.add(c.ball((0, y, z), (0.040 * k, 0.032, 0.0255)), 0.010)
        c.add(c.limb((0, y + 0.015, z), (0, y + 0.075 * k, z - 0.026), 0.0145, 0.004), 0.006)
        if 1 <= i <= 12 and i % 2:
            n = (0.30, 0.33, 0.33, 0.29, 0.24, 0.18)[i // 2]
            for s in (-1, 1):
                # Along the cloth, which is round.
                r = y / 0.78
                pts = [(s * r * math.sin(b), y * math.cos(b) * 1.0 + 0.012, z + 0.035 - 0.16 * (b / 1.1) ** 2) for b in np.linspace(0.06, n / r, 6)]
                c.add(c.string(pts, [0.0175, 0.0190, 0.0185, 0.0165, 0.0125, 0.0045]), 0.006)
    c.rough(0.003, 0.05, 65)
    p['cloak'].append(c.mesh('backbone', old, fine=1.1))
    c = Clay((-0.50, -0.42, -0.98), (0.50, 0.46, 0.08), 0.0100)
    ph = np.random.default_rng(63).uniform(0, 6.28, 4)
    wave = lambda a, z: np.clip(-z / 0.9, 0, 1) * (0.026 * np.sin(7 * a + ph[0]) + 0.014 * np.sin(12 * a + ph[1]))
    d = c.round([0.05, -0.08, -0.45, -0.95], [0.182, 0.196, 0.262, 0.350], 0.86, wave)
    a = np.arctan2(c.y, c.x)
    away = np.abs(np.mod(a + PI / 2 + PI, 2 * PI) - PI)
    hem = -0.86 + 0.045 * np.sin(5 * a + ph[2]) + 0.035 * np.sin(13 * a + ph[3])
    c.add(np.maximum(np.maximum(np.abs(d) - 0.010, hem - c.z), (0.24 + 0.45 * np.clip(-c.z, 0, 1) - away) * 0.22))
    skirt = c.mesh('skirt', coat)
    c = Clay((-0.50, -0.42, -0.80), (0.50, 0.46, 0.0), 0.0078)
    for i in range(5):
        z = -0.10 - i * 0.135
        r = float(np.interp(-z, [0, 0.45, 0.95], [0.196, 0.262, 0.350])) + 0.012
        for s in (-1, 1):
            t0 = 0.36 + 0.42 * -z
            pts = [(s * r * math.sin(b), -r * 0.86 * math.cos(b), z - 0.030 * math.sin((b - t0) * 1.6)) for b in np.linspace(t0, t0 + 1.25, 6)]
            c.add(c.string(pts, [0.0060, 0.0125, 0.0145, 0.0145, 0.0125, 0.0050]), 0.004)
    p['robe'] = [skirt, c.mesh('rows', old)]
    p['hips'] = [pelvis(old), *heroes.belt({**m, 'gold': m['rust'], 'oldgold': m['rust']}, 0.186, 0.075, 0.84, 0.036)]
    p['hips'].append(gathered('buckle', [(small, facing((0, -0.178, 0.050), (0, -1, 0.05), 0.72))], 1.6))
    p['weapon'], p['off'] = bone_sword(m), cage(m)
    sleeve = heroes.sleeve(coat, 0.33, 0.074, 0.062, 0.006)
    c = Clay((-0.10, -0.12, -0.36), (0.10, 0.11, 0.08), 0.0074)
    c.add(c.string([(0.020, 0, -0.01), (0.028, 0.006, -0.16), (0.016, 0, -0.30)], [0.027, 0.020, 0.024]))
    c.add(c.string([(-0.020, 0, -0.01), (-0.026, -0.006, -0.16), (-0.018, 0, -0.30)], [0.024, 0.018, 0.026]), 0.006)
    # Vertebrae down the outside of the forearm.
    for i in range(5):
        z = -0.035 - i * 0.052
        c.add(c.ball((0, 0.044, z), (0.036, 0.024, 0.023)), 0.006)
        c.add(c.limb((0, 0.052, z), (0, 0.088 - 0.006 * i, z + 0.022), 0.012, 0.003), 0.005)
    fore = c.mesh('fore', bone)
    greave = Clay((-0.13, -0.14, -0.50), (0.13, 0.12, 0.10), 0.0082)
    c = greave
    c.add(np.maximum(np.abs(c.round([0.02, -0.12, -0.40], [0.070, 0.074, 0.052], 1.0)) - 0.009, np.maximum(c.y - 0.012, np.maximum(c.z - 0.02, -0.40 - c.z))))
    c.add(c.limb((0, -0.075, 0.040), (0, -0.070, -0.38), 0.014, 0.008), 0.01)
    c.add(c.ball((0, -0.055, 0.020), (0.056, 0.040, 0.058)), 0.012)
    greave = greave.mesh('greave', m['black'])
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [sleeve], [fore], [fist(bone, 1.30)]
        p[f'thigh_{s}'] = [long_bone(old, 0.48, 0.034, 0.050)]
        p[f'shin_{s}'] = [long_bone(old, 0.48, 0.030, 0.044, 'shin', True), greave]
        p[f'foot_{s}'] = [foot(old)]
        big = skull(bone, 'pad', 1.30)
        face = gathered('padskull', [(big, facing((sign * 0.015, -0.010, -0.020), (sign * 0.80, -0.55, 0.05), 0.95))], 1.1)
        c = Clay((-0.34, -0.26, -0.08), (0.34, 0.26, 0.46), 0.0078)
        for i in range(5):
            b = (i - 2) * 0.52
            y = math.sin(b)
            c.add(c.string([(sign * 0.02, 0.05 + y * 0.10, 0.10), (sign * (0.10 + 0.05 * math.cos(b)), 0.05 + y * 0.17, 0.225), (sign * (0.12 + 0.10 * math.cos(b)), 0.05 + y * 0.20, 0.34 + 0.05 * math.cos(b))], [0.022, 0.016, 0.003]), 0.008)
        p[f'pad_{s}'] = [face, c.mesh('spurs', old)]
    return p


# --- Colossus: the slag heap got up ------------------------------------------------------------------------------------------

def crust(c, d, size, seed, gap=0.010, deep=0.040, stretch=(1, 1, 1)):
    """A body of plates with gaps between them. Under it is what still glows."""
    sh = c.shards(size, seed, stretch)
    # Plates bulge a little, and each lies a little higher or lower.
    c.add(d - 0.016 * np.clip(sh / (size * 0.28), 0, 1))
    c.cut(np.maximum(sh - gap, -(d + deep)), 0.006)


def rock(lo, hi, step, shape, size, seed, m, gap=0.010, fine=1.0, hot=0.45, rough=0.006, under=0.022, extra=None):
    """[plates, glow] of one part. `shape(c)` gives its distances."""
    c = Clay(lo, hi, step)
    crust(c, shape(c), size, seed, gap)
    if extra:
        extra(c)
    c.rough(rough, 0.07, seed)
    plates = c.mesh('plates', m['basalt'], fine=fine)
    c = Clay(lo, hi, step * 1.35)
    c.add(shape(c) + under)
    return [plates, c.mesh('slag', m['slag'], fine=hot)]


def columns(c, feet, r=0.042):
    """Basalt breaks into columns with six sides."""
    for (at, way, n) in feet:
        w = Vector(way).normalized()
        turn = w.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        x, y, z = c.local(at, turn)
        s = np.maximum(np.abs(x), np.abs(x) * 0.5 + np.abs(y) * 0.866)
        c.add(np.maximum(s - r, np.maximum(-z - 0.08, z + 0.35 * x + 0.2 * y - n)), 0.003)


def colossus(m):
    def trunk(c):
        d = np.minimum(block(c, (0, 0.020, 0.200), (0.405, 0.265, 0.225), taper=0.42, soft=0.09), c.ball((0, 0.150, 0.300), (0.330, 0.200, 0.190)))
        d = np.minimum(d, block(c, (0, 0.0, -0.060), (0.235, 0.190, 0.100), soft=0.05))
        return np.minimum(d, block(c, (0, -0.200, 0.250), (0.270, 0.085, 0.130), euler(-10, 0, 0), soft=0.05))

    rnd = np.random.default_rng(5)
    back_ = []
    for i in range(16):
        x, y = rnd.uniform(-0.27, 0.27), rnd.uniform(0.10, 0.30)
        back_.append(((x, y, 0.36 - 0.5 * (y - 0.10)), (x * 0.9, 0.75, 1.0), 0.10 + 0.17 * rnd.uniform() + 0.10 * (1 - abs(x) / 0.27)))
    def crater(c):
        # A mouth in the breast, and one between the columns.
        c.cut(np.maximum(c.ball((0.02, -0.320, 0.130), (0.100, 0.110, 0.070), euler(0, 18, 0)) + 0.012 * np.sin(c.x * 80) * np.sin(c.z * 70), 0), 0.012)
        columns(c, back_, 0.050)
    p = {'chest': rock((-0.46, -0.36, -0.20), (0.46, 0.52, 0.86), 0.0118, trunk, 0.255, 3, m, 0.0078, extra=crater, hot=0.5)}

    def skull_(c):
        d = np.minimum(block(c, (0, 0.0, 0.080), (0.105, 0.125, 0.115), taper=0.10, soft=0.040), block(c, (0, -0.070, 0.005), (0.092, 0.095, 0.055), soft=0.026))
        return np.minimum(d, block(c, (0, -0.090, 0.140), (0.118, 0.056, 0.034), euler(12, 0, 0), soft=0.016))

    def face(c):
        for s in (-1, 1):
            c.cut(c.ball((s * 0.052, -0.150, 0.090), (0.036, 0.075, 0.0190), euler(0, s * -18, 0)), 0.006)
        c.cut(np.maximum(np.abs(c.z - 0.040 - 0.012 * np.sin(c.x * 95)) - 0.0125, np.maximum(np.abs(c.x) - 0.078, c.y + 0.045)), 0.005)
        columns(c, [((0.0, 0.05, 0.15), (0, 0.35, 1), 0.14), ((0.062, 0.05, 0.14), (0.3, 0.3, 1), 0.10), ((-0.062, 0.05, 0.14), (-0.3, 0.3, 1), 0.085)], 0.032)
    p['head'] = rock((-0.17, -0.22, -0.10), (0.17, 0.20, 0.36), 0.0080, skull_, 0.21, 7, m, 0.0040, 1.8, 0.7, 0.004, 0.030, face)
    c = Clay((-0.10, -0.14, 0.05), (0.10, -0.05, 0.13), 0.0056)
    for s in (-1, 1):
        c.add(c.ball((s * 0.052, -0.092, 0.089), (0.027, 0.018, 0.0150), euler(0, s * -18, 0)))
    p['head'].append(c.mesh('eyes', m['slag']))
    p['hips'] = rock((-0.32, -0.28, -0.24), (0.32, 0.28, 0.16), 0.0110, lambda c: np.minimum(block(c, (0, 0.0, 0.010), (0.235, 0.190, 0.095), soft=0.05), block(c, (0, -0.03, -0.100), (0.110, 0.150, 0.100), taper=0.4, soft=0.05)), 0.190, 9, m, 0.0070)
    upper = rock((-0.22, -0.22, -0.46), (0.22, 0.22, 0.18), 0.0108, lambda c: np.minimum(c.string([(0, 0, 0), (0, 0, -0.20), (0, 0, -0.36)], [0.135, 0.120, 0.105]), block(c, (0, 0, -0.17), (0.115, 0.125, 0.120), soft=0.05)), 0.185, 11, m, 0.0070)
    fore = rock((-0.26, -0.26, -0.46), (0.26, 0.26, 0.18), 0.0112, lambda c: np.minimum(c.string([(0, 0, 0), (0, 0, -0.40)], [0.118, 0.130]), block(c, (0, 0, -0.230), (0.168, 0.172, 0.155), taper=-0.25, soft=0.065)), 0.215, 13, m, 0.0074)

    def knuckles(c):
        d = block(c, (0, 0.020, -0.095), (0.180, 0.120, 0.115), soft=0.050)
        for i in range(3):
            x = -0.120 + i * 0.120
            d = np.minimum(d, block(c, (x, 0.000, -0.225), (0.056, 0.075, 0.075), euler(-10, 0, 0), soft=0.024))
            d = np.minimum(d, block(c, (x, -0.095, -0.215), (0.054, 0.070, 0.052), euler(18, 0, 0), soft=0.022))
        return np.minimum(d, block(c, (0.185, -0.070, -0.125), (0.052, 0.095, 0.055), euler(0, 0, 16), soft=0.022))
    hand = rock((-0.30, -0.24, -0.36), (0.30, 0.20, 0.08), 0.0108, knuckles, 0.200, 15, m, 0.0066)
    thigh = rock((-0.22, -0.22, -0.46), (0.22, 0.22, 0.16), 0.0112, lambda c: np.minimum(c.ball((0, 0, 0), 0.125), block(c, (0, 0, -0.195), (0.138, 0.148, 0.185), taper=0.05, soft=0.06)), 0.210, 17, m, 0.0072)
    shin = rock((-0.24, -0.26, -0.48), (0.24, 0.24, 0.18), 0.0112, lambda c: np.minimum(block(c, (0, 0.0, -0.215), (0.158, 0.165, 0.180), taper=-0.18, soft=0.06), block(c, (0, -0.075, 0.015), (0.112, 0.090, 0.095), soft=0.04)), 0.215, 19, m, 0.0074)
    sole = rock((-0.26, -0.34, -0.12), (0.26, 0.24, 0.14), 0.0108, lambda c: np.maximum(np.minimum(block(c, (0, -0.030, -0.020), (0.170, 0.185, 0.075), soft=0.035), np.minimum(block(c, (-0.085, -0.225, -0.045), (0.070, 0.075, 0.048), soft=0.02), block(c, (0.085, -0.225, -0.045), (0.070, 0.075, 0.048), soft=0.02))), -(c.z + 0.090)), 0.230, 21, m, 0.0066, hot=0.3)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'], p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = upper, fore, hand, thigh, shin, sole
        rnd = np.random.default_rng(23 + sign)
        feet = [((sign * rnd.uniform(-0.06, 0.15), rnd.uniform(-0.13, 0.15), 0.08), (sign * rnd.uniform(0.3, 0.75), rnd.uniform(-0.15, 0.3), 1.0), rnd.uniform(0.08, 0.26)) for _ in range(9)]
        p[f'pad_{s}'] = rock((-0.36, -0.30, -0.20), (0.36, 0.32, 0.46), 0.0112, lambda c: np.minimum(c.ball((sign * 0.030, 0.010, 0.030), (0.205, 0.210, 0.150)), block(c, (sign * 0.060, 0, 0.060), (0.170, 0.190, 0.090), euler(0, sign * 24, 0), soft=0.05)), 0.215, 25 + sign, m, 0.0070, extra=lambda c: columns(c, feet, 0.046))
    return p


# --- Grove: what grew over the dead of a forest ---------------------------------------------------------------------------------

def twisted(c, path, rs, strands=5, turns=0.9, fat=0.55, seed=1, knots=2):
    """Roots wound around one another along a line."""
    path = [Vector(p) for p in path]
    n = 11
    rnd = np.random.default_rng(seed)
    ts = np.linspace(0, len(path) - 1.0001, n)
    mids, radii = [], []
    for t in ts:
        i = int(t)
        k = t - i
        mids.append(path[i].lerp(path[i + 1], k))
        radii.append(rs[i] + (rs[i + 1] - rs[i]) * k)
    way = (path[-1] - path[0]).normalized()
    side = way.cross(Vector((0.3, 1, 0.1))).normalized()
    over = way.cross(side)
    c.add(c.string([tuple(p) for p in mids], [r * 0.72 for r in radii]), 0.012)
    for s in range(strands):
        a0 = 2 * PI * s / strands + rnd.uniform(-0.3, 0.3)
        w = rnd.uniform(0.8, 1.2)
        pts = []
        for i, (p, r) in enumerate(zip(mids, radii)):
            a = a0 + turns * 2 * PI * i / n * rnd.uniform(0.92, 1.08)
            pts.append(tuple(p + (side * math.cos(a) + over * math.sin(a)) * r * (0.62 + 0.10 * math.sin(i * 1.7 + s))))
        c.add(c.string(pts, [r * fat * w * (0.85 + 0.15 * math.sin(i * 2.1 + s)) for i, r in enumerate(radii)]), 0.010)
    for _ in range(knots):
        i = int(rnd.integers(2, n - 2))
        a = rnd.uniform(0, 6.28)
        c.add(c.ball(tuple(mids[i] + (side * math.cos(a) + over * math.sin(a)) * radii[i] * 0.9), radii[i] * 0.42), 0.02)


def grain(c, amount=0.006, size=26):
    """Bark: long furrows that run mostly upwards."""
    a = np.arctan2(c.y, c.x)
    c.d = c.d + amount * np.sin(a * size * 0.5 + 2.4 * np.sin(c.z * 11) + 1.3 * np.sin(c.z * 29 + 2 * a)) * (0.6 + 0.4 * np.sin(c.z * 17 + 3 * a))
    return c


def boughs(m, seed=5):
    """Branches for antlers: they go out wide, then up, and moss hangs from them."""
    rnd = np.random.default_rng(seed)
    wood = Clay((-0.92, -0.34, 0.02), (0.92, 0.52, 0.98), 0.0112)
    hang = Clay((-0.92, -0.34, -0.20), (0.92, 0.52, 0.98), 0.0112)

    def grow(at, way, r, n, side, deep=0):
        pts, rs = [at], [r]
        for i in range(6):
            way = way + rnd.normal(0, 0.16, 3) + np.array([0, 0.01, 0.055 + 0.05 * i])
            way = way / np.linalg.norm(way)
            at = at + way * n / 6
            pts.append(at)
            rs.append(max(0.0125, r * (1 - (i + 1) / 6.8)))
            if deep < 2 and i in ((1, 2, 3, 4) if deep == 0 else (2, 4)):
                off = way * 0.75 + np.array([side * rnd.uniform(-0.45, 0.55), rnd.uniform(-0.75, 0.75), rnd.uniform(0.35, 1.1)])
                grow(at, off / np.linalg.norm(off), rs[-1] * 0.74, n * (0.50 if deep == 0 else 0.55), side, deep + 1)
            if deep == 0 and i in (1, 2, 4) or deep == 1 and i == 3 and rnd.uniform() < 0.6:
                h = rnd.uniform(0.10, 0.24)
                q = tuple(at)
                hang.add(hang.string([(q[0], q[1], q[2] + 0.004), (q[0] + 0.012, q[1], q[2] - h * 0.5), (q[0], q[1] + 0.01, q[2] - h)], [0.026, 0.019, 0.008]), 0.010)
                hang.add(hang.ball((q[0], q[1], q[2] + 0.010), (0.040, 0.034, 0.018)), 0.014)
        wood.add(wood.string([tuple(p) for p in pts], rs), 0.012)
    for s in (-1, 1):
        grow(np.array([s * 0.070, 0.02, 0.200]), np.array([s * 0.92, 0.06, 0.20]), 0.046, 0.86, s)
        grow(np.array([s * 0.055, 0.06, 0.225]), np.array([s * 0.50, 0.34, 0.80]), 0.030, 0.52, s, 1)
    wood.rough(0.006, 0.05, 7)
    hang.rough(0.008, 0.04, 9)
    return [wood.mesh('boughs', m['bark'], fine=1.7), hang.mesh('hanging', m['mossy'], fine=0.8)]


def grove(m):
    wood, moss = m['bark'], m['mossy']
    c = Clay((-0.44, -0.38, -0.24), (0.44, 0.44, 0.54), 0.0112)
    c.add(c.ball((0, 0.030, 0.180), (0.300, 0.225, 0.240)))
    c.add(c.ball((0, 0.150, 0.300), (0.280, 0.190, 0.170)), 0.08)
    c.add(c.limb((0, 0.02, -0.18), (0, 0.02, 0.10), 0.165, 0.200), 0.06)
    for s in (-1, 1):
        twisted(c, [(s * 0.10, -0.12, -0.20), (s * 0.22, -0.17, 0.05), (s * 0.26, -0.10, 0.28), (s * 0.33, 0.0, 0.32)], [0.060, 0.070, 0.080, 0.110], 4, 0.6, seed=3 + s)
        c.add(c.string([(s * 0.05, -0.20, -0.18), (s * 0.11, -0.245, 0.02), (s * 0.075, -0.235, 0.20), (s * 0.19, -0.16, 0.36)], [0.036, 0.042, 0.038, 0.030]), 0.02)
    # Hollow, like every old tree.
    c.cut(c.ball((0.010, -0.270, 0.070), (0.082, 0.150, 0.125), euler(0, 6, 0)) + 0.012 * np.sin(c.z * 60 + c.x * 40), 0.016)
    grain(c, 0.0075, 30)
    c.rough(0.010, 0.09, 5)
    trunk = c.mesh('trunk', wood)
    c = Clay((-0.10, -0.26, -0.08), (0.12, -0.08, 0.22), 0.0075)
    rnd = np.random.default_rng(11)
    for i in range(9):
        c.add(c.ball((0.010 + rnd.uniform(-0.050, 0.050), -0.165 + rnd.uniform(-0.03, 0.02), 0.070 + rnd.uniform(-0.09, 0.09)), rnd.uniform(0.014, 0.030)), 0.01)
    spores = c.mesh('spores', m['bile'], fine=1.2)
    c = Clay((-0.46, -0.20, -0.06), (0.46, 0.52, 0.62), 0.0110)
    c.add(np.maximum(np.minimum(c.ball((0, 0.150, 0.305), (0.300, 0.210, 0.185)), c.ball((0, 0.040, 0.200), (0.315, 0.238, 0.250))), np.maximum(0.255 + 0.10 * np.sin(c.x * 13) + 0.06 * np.sin(c.y * 19 + c.x * 7) - c.z - 0.35 * c.y, -c.y - 0.10)))
    c.rough(0.020, 0.045, 13)
    pelt = c.mesh('pelt', moss, fine=0.8)
    # Shelves of fungus on the back.
    c = Clay((-0.36, 0.02, -0.10), (0.36, 0.60, 0.56), 0.0086)
    for x, y, z, r, t in ((-0.14, 0.300, 0.30, 0.105, -20), (0.03, 0.330, 0.21, 0.120, 6), (0.17, 0.280, 0.33, 0.090, 24), (-0.05, 0.300, 0.09, 0.090, -8), (0.13, 0.270, 0.10, 0.070, 14), (-0.20, 0.240, 0.17, 0.075, -30)):
        px, py, pz = c.local((x, y, z), euler(-12, 0, t))
        q = np.sqrt(px * px + (py * 0.95) ** 2)
        c.add(np.maximum(q - r - 0.008 * np.sin(np.arctan2(py, px) * 5), np.abs(pz + 1.3 * q * q) - 0.014 * np.clip((r - q) / r * 2.4, 0.25, 1)), 0.004)
    fungus = c.mesh('fungus', m['shelf'], fine=0.9)
    # What hangs down its back: roots and long moss.
    c = Clay((-0.48, -0.10, -1.02), (0.48, 0.50, 0.06), 0.0115)
    for i in range(19):
        a = 0.02 + (i / 18) * (PI - 0.04)
        x, y = math.cos(a) * 0.330, math.sin(a) * 0.235 + 0.02
        n = rnd.uniform(0.40, 0.92) * (0.72 + 0.28 * math.sin(a))
        w = rnd.uniform(-0.04, 0.04)
        r = rnd.uniform(0.022, 0.044)
        c.add(c.string([(x * 0.80, y * 0.85, 0.0), (x * 1.04, y * 1.18, -0.16), (x * 1.08 + w, y * 1.34, -0.16 - n * 0.45), (x * 1.05 - w, y * 1.40, -0.16 - n * 0.84)], [r * 0.9, r, r * 0.72, 0.005]), 0.014)
    c.rough(0.010, 0.05, 15)
    p = {'chest': [trunk, spores, pelt, fungus], 'cloak': [c.mesh('beard', moss)]}

    c = Clay((-0.18, -0.30, -0.20), (0.18, 0.20, 0.32), 0.0074)
    c.add(c.string([(0, 0.050, 0.060), (0, -0.020, 0.120), (0, -0.105, 0.075), (0, -0.165, 0.020)], [0.092, 0.098, 0.072, 0.050]))
    for s in (-1, 1):
        c.add(c.string([(s * 0.010, -0.150, 0.060), (s * 0.070, -0.120, 0.150), (s * 0.105, -0.010, 0.195), (s * 0.095, 0.080, 0.180)], [0.022, 0.030, 0.034, 0.022]), 0.014)
        c.add(c.string([(s * 0.018, -0.190, 0.010), (s * 0.075, -0.115, 0.030), (s * 0.095, -0.010, 0.050)], [0.022, 0.026, 0.026]), 0.012)
        c.cut(c.ball((s * 0.050, -0.150, 0.098), (0.026, 0.055, 0.022), euler(0, s * -22, 0)), 0.008)
        # A beard of roots.
        for i in range(3):
            x = s * (0.020 + 0.026 * i)
            c.add(c.string([(x, -0.150 + 0.030 * i, -0.005), (x * 1.3, -0.175 + 0.035 * i, -0.080), (x * 1.0, -0.150 + 0.030 * i, -0.170 + 0.030 * i)], [0.017, 0.012, 0.003]), 0.008)
    c.cut(np.maximum(np.abs(c.z - 0.010 - 0.010 * np.sin(c.x * 70)) - 0.009, np.maximum(np.abs(c.x) - 0.056, c.y + 0.10)), 0.006)
    grain(c, 0.0045, 24)
    c.rough(0.005, 0.05, 17)
    face = c.mesh('face', wood, fine=1.5)
    c = Clay((-0.09, -0.16, 0.05), (0.09, -0.06, 0.14), 0.0050)
    for s in (-1, 1):
        c.add(c.ball((s * 0.048, -0.112, 0.098), 0.0165))
    p['head'] = [face, c.mesh('lights', m['bile'], fine=0.8), *boughs(m)]

    c = Clay((-0.30, -0.28, -0.30), (0.30, 0.28, 0.18), 0.0105)
    c.add(c.ball((0, 0.010, 0.010), (0.215, 0.175, 0.130)))
    for i in range(9):
        a = i * 2 * PI / 9 + 0.2
        c.add(c.string([(math.cos(a) * 0.17, math.sin(a) * 0.14, 0.08), (math.cos(a + 0.4) * 0.205, math.sin(a + 0.4) * 0.165, -0.04), (math.cos(a + 0.7) * 0.16, math.sin(a + 0.7) * 0.13, -0.20)], [0.040, 0.044, 0.018]), 0.016)
    grain(c, 0.005, 26)
    c.rough(0.008, 0.07, 19)
    p['hips'] = [c.mesh('stump', wood)]
    c = Clay((-0.40, -0.38, -0.66), (0.40, 0.38, 0.05), 0.0110)
    for i in range(22):
        a = i * 2 * PI / 22 + rnd.uniform(-0.1, 0.1)
        x, y = math.cos(a) * 0.205, math.sin(a) * 0.170
        n = rnd.uniform(0.22, 0.58)
        r = rnd.uniform(0.020, 0.038)
        c.add(c.string([(x * 0.85, y * 0.85, 0.0), (x * 1.12, y * 1.15, -0.12), (x * 1.25, y * 1.28, -0.10 - n * 0.6), (x * 1.22, y * 1.30, -0.10 - n)], [r, r, r * 0.7, 0.005]), 0.012)
    c.rough(0.009, 0.05, 21)
    p['robe'] = [c.mesh('skirt', moss)]

    c = Clay((-0.17, -0.17, -0.46), (0.17, 0.17, 0.14), 0.0092)
    twisted(c, [(0, 0, 0.03), (0.010, 0.012, -0.18), (0, 0, -0.37)], [0.112, 0.092, 0.086], 5, 0.8, seed=23)
    grain(c, 0.004, 20)
    upper = c.mesh('upper', wood)
    c = Clay((-0.22, -0.22, -0.52), (0.22, 0.22, 0.14), 0.0098)
    twisted(c, [(0, 0, 0.01), (0, 0.010, -0.14), (0, 0.005, -0.30), (0, 0, -0.44)], [0.092, 0.128, 0.142, 0.112], 7, 0.7, seed=25, knots=3)
    for i in range(5):
        a = 0.5 + i * 0.62
        c.add(c.string([(math.cos(a) * 0.10, math.sin(a) * 0.10, -0.06 - 0.06 * i), (math.cos(a) * 0.165, math.sin(a) * 0.165, -0.02 - 0.06 * i), (math.cos(a) * 0.195, math.sin(a) * 0.195, 0.045 - 0.06 * i)], [0.026, 0.017, 0.003]), 0.01)
    grain(c, 0.0055, 26)
    c.rough(0.006, 0.06, 27)
    fore = c.mesh('fore', wood)
    c = Clay((-0.24, -0.26, -0.46), (0.24, 0.16, 0.10), 0.0094)
    c.add(c.ball((0, 0, -0.030), (0.110, 0.085, 0.085)))
    for i in range(4):
        x = -0.082 + i * 0.055
        w = 1 - 0.09 * abs(i - 1.4)
        c.add(c.string([(x, 0, -0.050), (x * 1.55, 0.030, -0.150 * w), (x * 1.9, 0.0, -0.260 * w), (x * 1.95, -0.085, -0.350 * w), (x * 1.8, -0.165, -0.390 * w)], [0.044, 0.037, 0.030, 0.021, 0.004]), 0.012)
    c.add(c.string([(0.085, -0.010, -0.01), (0.165, -0.050, -0.09), (0.170, -0.130, -0.18), (0.135, -0.190, -0.23)], [0.040, 0.033, 0.023, 0.004]), 0.012)
    grain(c, 0.0035, 22)
    hand = c.mesh('hand', wood)
    c = Clay((-0.18, -0.18, -0.58), (0.18, 0.18, 0.14), 0.0098)
    twisted(c, [(0, 0, 0.02), (0.012, 0, -0.22), (0, 0, -0.46)], [0.130, 0.112, 0.094], 6, 0.7, seed=29)
    grain(c, 0.0045, 22)
    thigh = c.mesh('thigh', wood)
    c = Clay((-0.18, -0.20, -0.56), (0.18, 0.20, 0.14), 0.0098)
    twisted(c, [(0, -0.01, 0.02), (0, 0.022, -0.18), (0, 0, -0.45)], [0.104, 0.108, 0.092], 6, 0.8, seed=31)
    grain(c, 0.0045, 22)
    shin = c.mesh('shin', wood)
    c = Clay((-0.28, -0.38, -0.12), (0.28, 0.26, 0.12), 0.0096)
    c.add(c.ball((0, 0.0, -0.010), (0.105, 0.115, 0.080)))
    for i, (x, y) in enumerate(((-0.165, -0.170), (-0.055, -0.270), (0.070, -0.275), (0.175, -0.160), (0.12, 0.165), (-0.12, 0.165))):
        c.add(c.string([(x * 0.3, y * 0.3, -0.020), (x * 0.68, y * 0.62, -0.040), (x, y, -0.072)], [0.056, 0.042, 0.012]), 0.016)
    grain(c, 0.004, 20)
    c.keep(-(c.z + 0.089))
    sole = c.mesh('foot', wood)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], [fore], [hand]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
        c = Clay((-0.30, -0.28, -0.16), (0.30, 0.30, 0.30), 0.0100)
        c.add(c.ball((sign * 0.030, 0.010, 0.045), (0.190, 0.190, 0.125)))
        c.add(np.maximum(c.ball((sign * 0.030, 0.010, 0.020), (0.205, 0.205, 0.150)), 0.02 - c.z + 0.03 * np.sin(np.arctan2(c.y, c.x) * 7)), 0.02)
        c.rough(0.020, 0.045, 33 + sign)
        cushion = c.mesh('cushion', moss, fine=0.8)
        c = Clay((-0.34, -0.30, -0.10), (0.34, 0.32, 0.44), 0.0092)
        for i in range(4):
            a = -0.9 + i * 0.62
            h = 0.20 + 0.09 * ((i * 5) % 3) / 2
            c.add(c.string([(sign * 0.06, math.sin(a) * 0.10, 0.08), (sign * (0.13 + 0.03 * math.cos(a)), math.sin(a) * 0.17, 0.10 + h * 0.5), (sign * (0.13 + 0.09 * math.cos(a)), math.sin(a) * 0.22, 0.12 + h)], [0.036, 0.022, 0.004]), 0.01)
        c.rough(0.005, 0.05, 37)
        p[f'pad_{s}'] = [cushion, c.mesh('snags', wood)]
    return p


# --- Herald: it was sent up from the deep ------------------------------------------------------------------------------------------

def barnacles(c, spots, k=0.006):
    """Small craters that grow in heaps. `spots`: (at, outwards, radius)."""
    for at, out, r in spots:
        w = Vector(out).normalized()
        x, y, z = c.local(at, w.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        q = np.sqrt(x * x + y * y)
        cone = np.maximum((q - (r * 1.25 - (z + r * 0.3) * 0.62)) * 0.85, np.abs(z - r * 0.25) - r * 0.75)
        c.add(np.maximum(cone, -(np.sqrt(x * x + y * y + (z - r * 1.05) ** 2) - r * 0.62)), k)


def crusted(m, lo, hi, spots, name='barnacles'):
    """The same as a body of their own: they are pale, whatever they sit on."""
    c = Clay(lo, hi, 0.0064)
    barnacles(c, spots)
    return c.mesh(name, m['limy'], fine=0.9)


def heap(rnd, n, at, out, spread, r=0.017):
    """Places for barnacles around one point of a body that is round there."""
    o = Vector(out).normalized()
    u = o.cross(Vector((0.2, 0.3, 1))).normalized()
    v = o.cross(u)
    spots = []
    for _ in range(n):
        a, b = rnd.normal(0, spread, 2)
        w = (o + (u * a + v * b) * 3.2).normalized()
        spots.append((tuple(Vector(at) + u * a + v * b - o * (a * a + b * b) * 2.2), tuple(w), r * rnd.uniform(0.6, 1.25)))
    return spots


def reef(m, seed=3):
    """The crest: a fan of coral, from ear to ear and higher than the head is long."""
    rnd = np.random.default_rng(seed)
    c = Clay((-0.46, -0.12, 0.06), (0.46, 0.24, 0.78), 0.0092)

    def grow(at, a, r, n, deep):
        pts, rs = [at], [r]
        for i in range(4):
            a += rnd.normal(0, 0.13)
            at = (at[0] + math.sin(a) * n / 4, at[1] + rnd.normal(0, 0.010) + 0.012, at[2] + math.cos(a) * n / 4)
            pts.append(at)
            rs.append(max(0.0095, r * (1 - 0.13 * (i + 1))))
            if deep < 2 and i in (1, 3):
                for s in (-1, 1):
                    grow(at, a + s * rnd.uniform(0.35, 0.60), rs[-1] * 0.82, n * 0.56, deep + 1)
        c.add(c.string(pts, rs), 0.010)
        c.add(c.ball(at, rs[-1] * 1.22), 0.006)
    for i in range(7):
        a = (i - 3) * 0.40
        grow((math.sin(a) * 0.105, 0.045, 0.120 + math.cos(a) * 0.115), a, 0.027 - 0.0015 * abs(i - 3), 0.30 - 0.018 * abs(i - 3), 0)
    c.rough(0.004, 0.03, 5)
    return c.mesh('reef', m['coral'], fine=1.2)


def trident(m):
    """Half a trident and half an anchor. The points on its sides hook backwards."""
    c = Clay((-0.05, -0.05, -1.06), (0.05, 0.05, 1.10), 0.0074)
    c.add(c.limb((0, 0, -1.02), (0, 0, 1.06), 0.0205))
    c.d = c.d - 0.0030 * np.clip(np.sin(c.z * 70 + np.arctan2(c.y, c.x)), 0, 1)
    shaft = c.mesh('shaft', m['wood'], fine=0.8)
    c = Clay((-0.38, -0.07, 0.70), (0.38, 0.07, 1.78), 0.0082)
    # The middle point.
    c.add(c.leaf([(0, 1.12), (0, 1.36), (0, 1.52), (0, 1.74)], [0.022, 0.026, 0.050, 0.002], 0.020))
    c.add(c.limb((0, 0, 1.00), (0, 0, 1.55), 0.026, 0.008), 0.01)
    for s in (-1, 1):
        # Up like horns.
        c.add(c.string([(0, 0, 1.02), (s * 0.095, 0, 1.055), (s * 0.170, 0, 1.150), (s * 0.182, 0, 1.290), (s * 0.150, 0, 1.430)], [0.032, 0.030, 0.026, 0.020, 0.012]), 0.012)
        c.add(c.leaf([(s * 0.156, 1.40), (s * 0.146, 1.46), (s * 0.128, 1.58)], [0.020, 0.032, 0.002], 0.015), 0.006)
        # And down like the arms of an anchor.
        c.add(c.string([(s * 0.150, 0, 1.105), (s * 0.235, 0, 1.040), (s * 0.268, 0, 0.930)], [0.022, 0.019, 0.013]), 0.010)
        c.add(c.leaf([(s * 0.262, 0.955), (s * 0.268, 0.900), (s * 0.255, 0.790)], [0.018, 0.036, 0.002], 0.014), 0.006)
    for z in (0.96, 0.88, -0.02, -0.55, -1.00):
        c.add(c.ring((0, 0, z), 0.022, 0.0125), 0.004)
    rnd = np.random.default_rng(9)
    barnacles(c, heap(rnd, 5, (0.05, -0.030, 1.04), (0.1, -1, 0), 0.030, 0.014) + heap(rnd, 4, (-0.16, 0.026, 1.14), (-0.3, 1, 0), 0.025, 0.013))
    head = c.mesh('fork', m['drowned'], fine=1.3)
    c = Clay((-0.06, -0.06, 1.02), (0.06, 0.06, 1.20), 0.0060)
    c.add(c.ball((0, 0, 1.105), (0.034, 0.040, 0.052)))
    c.rough(0.005, 0.03, 11)
    eye = c.mesh('pearl', m['deep'], fine=0.7)
    c = Clay((-0.16, -0.12, 0.30), (0.16, 0.14, 1.04), 0.0084)
    for i, (x, n) in enumerate(((0.018, 0.46), (-0.020, 0.34), (0.004, 0.56))):
        y = 0.022 * (1 if i % 2 else -1)
        c.add(c.string([(x, y, 0.92), (x * 2.6, y * 2.4, 0.92 - n * 0.35), (x * 1.6, y * 3.0, 0.92 - n * 0.7), (x * 3.0, y * 2.6, 0.92 - n)], [0.020, 0.020, 0.015, 0.003]), 0.006)
    return [shaft, head, eye, c.mesh('weed', m['mossy'], fine=0.7)]


def shell(m, sign, seed):
    """A great shell for a shoulder."""
    c = Clay((-0.30, -0.27, -0.22), (0.30, 0.27, 0.27), 0.0084)
    turn = euler(0, sign * 34, 0)
    x, y, z = c.local((sign * 0.020, 0, 0.0), turn)
    # Ribs run from the neck outwards.
    a = np.arctan2(y, sign * x + 0.20)
    r = np.sqrt((x / 1.12) ** 2 + (y / 1.12) ** 2 + (z / 0.92) ** 2)
    rib = 0.011 * np.abs(np.cos(a * 11))
    d = np.abs(r - 0.182 - rib) - 0.011
    edge = 0.262 + 0.016 * np.cos(a * 22) - (sign * x + 0.10)
    c.add(np.maximum(np.maximum(d, (-0.050 - z) * 0.8), -edge * 0.8))
    c.d = c.d + 0.0025 * np.sin(np.sqrt((sign * x + 0.2) ** 2 + y * y) * 120)
    rnd = np.random.default_rng(seed)
    spots = heap(rnd, 9, (sign * 0.070, -0.070, 0.165), (sign * 0.4, -0.45, 1), 0.040, 0.023) + heap(rnd, 8, (sign * 0.120, 0.085, 0.120), (sign * 0.7, 0.5, 0.8), 0.036, 0.021)
    c.rough(0.004, 0.05, seed)
    return [c.mesh('shell', m['drowned']), crusted(m, (-0.30, -0.27, -0.10), (0.30, 0.27, 0.30), spots)]


def herald(m):
    plate, wet = m['drowned'], m['wet']
    rnd = np.random.default_rng(21)
    c = Clay((-0.34, -0.30, -0.22), (0.34, 0.30, 0.46), 0.0092)
    d = c.round([-0.21, -0.06, 0.12, 0.26, 0.35, 0.40], [0.178, 0.186, 0.236, 0.236, 0.158, 0.110], 0.80)
    c.add(d)
    for s in (-1, 1):
        c.add(c.ball((s * 0.088, -0.120, 0.195), (0.125, 0.090, 0.105)), 0.05)
    # Hoops, like those around a cask.
    for z, r in ((-0.120, 0.186), (-0.020, 0.200), (0.075, 0.226)):
        q = np.sqrt(c.x ** 2 + (c.y / 0.80) ** 2)
        c.add(np.sqrt((q - r - 0.004) ** 2 * 0.7 + (c.z - z) ** 2) - 0.0135, 0.004)
    # Three slits: it has gills, or it had.
    for s in (-1, 1):
        for i in range(3):
            c.cut(c.limb((s * 0.050, -0.30, 0.150 - i * 0.052), (s * 0.150, -0.24, 0.185 - i * 0.052), 0.0125, 0.0070), 0.006)
    onhull = (heap(rnd, 9, (0.150, -0.140, 0.290), (0.5, -0.8, 0.5), 0.040, 0.019) + heap(rnd, 8, (-0.175, -0.060, 0.050), (-1, -0.5, 0), 0.040, 0.018) + heap(rnd, 9, (0.060, 0.188, 0.230), (0.2, 1, 0.2), 0.045, 0.021) + heap(rnd, 7, (-0.120, 0.150, 0.060), (-0.5, 1, 0), 0.040, 0.019))
    c.rough(0.006, 0.09, 23)
    hull = c.mesh('hull', plate)
    onhull = crusted(m, (-0.34, -0.30, -0.10), (0.34, 0.30, 0.42), onhull)
    c = Clay((-0.20, -0.24, 0.0), (0.20, -0.06, 0.24), 0.0090)
    c.add(c.ball((0, -0.120, 0.120), (0.150, 0.066, 0.095)))
    within = c.mesh('within', m['deep'], fine=0.6)
    c = Clay((-0.32, -0.28, 0.18), (0.32, 0.34, 0.56), 0.0088)
    rnd2 = np.random.default_rng(25)
    for i in range(17):
        a = -0.35 + i * (PI + 0.70) / 16
        x, y = math.cos(a), math.sin(a)
        h = 0.10 + 0.10 * max(0, y) + rnd2.uniform(0, 0.05)
        c.add(c.string([(x * 0.170, y * 0.135 + 0.01, 0.320), (x * 0.215, y * 0.180 + 0.01, 0.340 + h * 0.5), (x * (0.225 + 0.02 * (i % 2)), y * 0.200 + 0.01, 0.330 + h)], [0.030, 0.021, 0.013]), 0.010)
        c.add(c.ball((x * (0.225 + 0.02 * (i % 2)), y * 0.200 + 0.01, 0.330 + h), 0.018), 0.006)
    c.rough(0.005, 0.03, 27)
    ruff = c.mesh('ruff', m['coral'])

    # A helm like a bell, with long bars before the face.
    c = Clay((-0.20, -0.24, -0.09), (0.20, 0.22, 0.34), 0.0074)
    d = c.round([-0.075, 0.02, 0.12, 0.20, 0.250, 0.278], [0.142, 0.126, 0.134, 0.112, 0.066, 0.012], 1.08, at=(0, 0.006))
    c.add(np.abs(d + 0.008) - 0.011)
    c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + ((c.y - 0.006) / 1.08) ** 2) - 0.142) - 0.016, np.abs(c.z + 0.062) - 0.016), 0.004)
    c.add(np.maximum(np.abs(d + 0.002) - 0.016, np.abs(c.z - 0.158) - 0.013), 0.004)
    for x in (-0.066, -0.033, 0.0, 0.033, 0.066):
        c.cut(c.limb((x, -0.20, 0.004 + 0.3 * abs(x)), (x, -0.20, 0.118 - 0.35 * abs(x)), 0.0100), 0.004)
        c.cut(np.maximum(np.abs(c.x - x) - 0.0100, np.maximum(np.abs(c.z - 0.062) - 0.052 + 0.35 * abs(x), c.y + 0.04)), 0.004)
    onhelm = (heap(rnd, 6, (0.095, -0.075, 0.185), (0.7, -0.6, 0.6), 0.026, 0.015) + heap(rnd, 6, (-0.085, 0.100, 0.160), (-0.6, 0.8, 0.4), 0.030, 0.017))
    c.rough(0.004, 0.06, 29)
    helm = c.mesh('helm', plate, fine=1.5)
    onhelm = crusted(m, (-0.20, -0.20, 0.06), (0.20, 0.22, 0.32), onhelm)
    c = Clay((-0.13, -0.13, -0.04), (0.13, 0.12, 0.18), 0.0084)
    c.add(c.ball((0, -0.020, 0.062), (0.098, 0.098, 0.074)))
    c.rough(0.010, 0.05, 31)
    p = {'chest': [hull, onhull, within, ruff], 'head': [helm, onhelm, c.mesh('lantern', m['deep'], fine=0.6), reef(m)], 'weapon': trident(m)}
    p['cloak'] = [heroes.cloak(wet, 1.34, 0.245, 1.55, 71, 0.20, 0.26, folds=1.35)]
    # A net it could not get rid of, and weed.
    c = Clay((-0.46, -0.20, -1.12), (0.46, 0.50, 0.06), 0.0100)
    for i in range(15):
        a = 0.10 + (i / 14) * (PI - 0.20)
        x, y = math.cos(a) * 0.335, math.sin(a) * 0.265
        n = rnd.uniform(0.35, 1.00)
        w = rnd.uniform(-0.05, 0.05)
        c.add(c.string([(x * 0.62, y * 0.62, 0.0), (x * 1.03, y * 1.06, -0.15), (x * 1.10 + w, y * 1.24, -0.12 - n * 0.5), (x * 1.18 - w, y * 1.32, -0.10 - n)], [0.024, 0.028, 0.022, 0.004]), 0.010)
    c.d = np.maximum(c.d, -9)
    p['cloak'].append(c.mesh('kelp', m['mossy'], fine=0.8))
    p['robe'] = [heroes.robe(wet, 0.92, 0.190, 0.170, 73, torn=0.090, folds=1.5, open_front=0.34)]
    c = Clay((-0.28, -0.26, -0.24), (0.28, 0.26, 0.17), 0.0088)
    c.add(lames_(c, 0.186, 0.232, 0.110, -0.170, 4, 0.86))
    c.cut(np.maximum(np.abs(c.x) - 0.018 - 0.12 * np.clip(0.02 - c.z, 0, 1), np.maximum(c.y, c.z - 0.03)), 0.006)
    onbelt = (heap(rnd, 8, (0.165, -0.110, 0.030), (0.8, -0.6, 0), 0.034, 0.017))
    c.rough(0.004, 0.06, 33)
    tassets = c.mesh('tassets', plate)
    c = Clay((-0.25, -0.24, 0.02), (0.25, 0.24, 0.13), 0.0072)
    q = np.sqrt(c.x ** 2 + (c.y / 0.86) ** 2)
    for z in (0.052, 0.090):
        c.add(np.sqrt((q - 0.206) ** 2 + (c.z - z) ** 2) - 0.0165 - 0.0030 * np.sin(np.arctan2(c.y, c.x) * 46 + c.z * 150))
    p['hips'] = [tassets, crusted(m, (0.02, -0.26, -0.12), (0.28, 0.06, 0.17), onbelt), c.mesh('rope', m['strap'])]
    c = Clay((-0.13, -0.13, -0.38), (0.13, 0.13, 0.11), 0.0078)
    c.add(lames_(c, 0.080, 0.092, 0.02, -0.30, 5, 1.0, 0.010))
    c.add(c.limb((0, 0, 0), (0, 0, -0.32), 0.072, 0.066))
    c.rough(0.003, 0.06, 35)
    upper = c.mesh('upper', plate)
    c = Clay((-0.14, -0.14, -0.38), (0.14, 0.14, 0.12), 0.0076)
    c.add(c.round([0.05, -0.08, -0.24, -0.31], [0.072, 0.096, 0.074, 0.098], 1.0))
    c.keep(np.maximum(c.z - 0.045, -0.31 - c.z))
    c.add(c.ball((0, 0.030, 0.0), (0.074, 0.074, 0.070)), 0.012)
    for z in (-0.02, -0.255):
        c.add(c.ring((0, 0, z), 0.080, 0.012), 0.004)
    onarm = (heap(rnd, 7, (0.045, 0.075, -0.130), (0.5, 0.85, 0), 0.026, 0.015) + heap(rnd, 4, (-0.080, -0.020, -0.150), (-1, -0.2, 0), 0.024, 0.014))
    c.rough(0.004, 0.06, 37)
    fore = [c.mesh('fore', plate), crusted(m, (-0.14, -0.13, -0.27), (0.14, 0.15, 0.02), onarm)]
    c = Clay((-0.12, -0.12, -0.54), (0.12, 0.12, 0.11), 0.0086)
    c.add(lames_(c, 0.104, 0.090, 0.02, -0.36, 5, 1.0, 0.010))
    c.add(c.limb((0, 0, 0), (0, 0, -0.45), 0.088, 0.062))
    thigh = c.mesh('thigh', plate)
    c = Clay((-0.13, -0.15, -0.52), (0.13, 0.14, 0.12), 0.0082)
    c.add(c.round([0.03, -0.12, -0.34, -0.45], [0.078, 0.090, 0.066, 0.084], 1.0))
    c.keep(np.maximum(c.z - 0.04, -0.45 - c.z))
    c.add(c.ball((0, -0.040, 0.012), (0.076, 0.070, 0.082)), 0.014)
    for z in (-0.055, -0.375):
        c.add(c.ring((0, 0, z), 0.080, 0.013), 0.004)
    onleg = (heap(rnd, 7, (0.050, -0.070, -0.180), (0.5, -0.85, 0), 0.028, 0.015))
    c.rough(0.004, 0.06, 39)
    shin = [c.mesh('shin', plate), crusted(m, (-0.06, -0.15, -0.32), (0.14, 0.04, -0.04), onleg)]
    boot = heroes.boot(plate, None, 1.18)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], fore, [fist(plate, 1.42)]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], shin, boot if isinstance(boot, list) else [boot]
        p[f'pad_{s}'] = shell(m, sign, 41 + sign)
    return p


def lames_(c, r0, r1, z0, z1, n, deep, thick=0.012):
    return heroes.lames(c, r0, r1, z0, z1, n, deep, thick)


# --- Regent: the works still run, nobody is left to wind them -------------------------------------------------------------------------

def broken_ring(m):
    """A toothed ring behind the head. A third of it is gone, and it was never round a centre."""
    c = Clay((-0.62, 0.10, -0.12), (0.62, 0.28, 1.12), 0.0090)
    at = (0, 0.185, 0.500)
    turn = euler(90, 0, 0)
    d = c.gear(at, 0.470, 0.0165, 30, 0.052, turn, 0.408)
    x, y, z = c.x, c.y - at[1], c.z - at[2]
    a = np.arctan2(x, z)
    # The gap is up on one side; its ends are not straight.
    gone = np.abs(np.mod(a - 0.95 + PI, 2 * PI) - PI) - 0.62 - 0.035 * np.sin(np.sqrt(x * x + z * z) * 22)
    c.add(np.maximum(d, -gone * 0.42))
    q = np.sqrt(x * x + z * z)
    c.add(np.maximum(np.sqrt((q - 0.436) ** 2 + (y + 0.0165) ** 2) - 0.0085, -gone * 0.42), 0.004)
    # One piece of what is missing still hangs there.
    part = np.abs(np.mod(a - 1.02 + PI, 2 * PI) - PI) - 0.17
    lift = c.gear((0.035, at[1] - 0.01, at[2] + 0.030), 0.486, 0.0150, 30, 0.052, euler(84, 0, 4), 0.424)
    c.add(np.maximum(lift, part * 0.42))
    ring = c.mesh('halo', m['gold'], fine=1.4)
    # What carries it: two bent arms from the shoulder blades.
    c = Clay((-0.40, 0.04, 0.06), (0.40, 0.26, 0.60), 0.0080)
    for s in (-1, 1):
        c.add(c.string([(s * 0.070, 0.100, 0.180), (s * 0.170, 0.170, 0.200), (s * 0.290, 0.190, 0.240), (s * 0.350, 0.185, 0.290)], [0.021, 0.0165, 0.0150, 0.0130]))
        c.add(c.ball((s * 0.170, 0.170, 0.200), 0.027), 0.004)
    # Two hands of a clock with nothing between them: small lights on the inner edge.
    arms_ = c.mesh('arms', m['black'])
    c = Clay((-0.46, 0.13, 0.02), (0.46, 0.20, 0.98), 0.0072)
    for i in range(24):
        b = 2 * PI * i / 24
        if abs((b - 0.95 + PI) % (2 * PI) - PI) < 0.72:
            continue
        c.add(c.ball((math.sin(b) * 0.436, 0.160, 0.500 + math.cos(b) * 0.436), 0.0135 if i % 2 else 0.0190))
    return [ring, arms_, c.mesh('hours', m['chamber'], fine=0.9)]


def hand_blade(m, long, wide):
    """The hand of a great clock instead of a hand. Hangs along -z."""
    c = Clay((-0.13, -0.05, -long - 0.06), (0.13, 0.05, 0.06), 0.0072)
    d = c.leaf([(0, -0.02), (0, -long * 0.22), (0, -long * 0.34), (0, -long * 0.60), (0, -long)], [0.020, 0.026, wide, wide * 0.62, 0.002], 0.015)
    c.add(d)
    # Pierced where it is widest.
    c.cut(c.ball((0, 0, -long * 0.36), (wide * 0.46, 0.08, wide * 0.95)), 0.003)
    c.add(c.limb((0, 0, -long * 0.50), (0, 0, -long * 0.94), 0.0125, 0.003), 0.006)
    blade = c.mesh('blade', m['steel'], fine=1.1)
    c = Clay((-0.13, -0.07, -0.30), (0.13, 0.07, 0.09), 0.0066)
    c.add(c.gear((0, 0, -0.010), 0.056, 0.018, 12, 0.014, euler(90, 0, 0), 0.018))
    c.add(c.limb((0, 0, 0.05), (0, 0, -0.10), 0.030, 0.022), 0.004)
    for s in (-1, 1):
        c.add(c.string([(0, 0, -0.085), (s * 0.052, 0, -0.125), (s * 0.060, 0, -0.185), (s * 0.030, 0, -0.235)], [0.013, 0.0125, 0.0100, 0.0035]), 0.004)
    return [blade, c.mesh('mount', m['gold'])]


def regent(m):
    dark, gold = m['black'], m['gold']
    c = Clay((-0.28, -0.22, -0.28), (0.28, 0.24, 0.48), 0.0078)
    # Wide at the shoulders, and almost nothing at the waist.
    d = c.round([-0.02, 0.06, 0.16, 0.27, 0.34, 0.375], [0.118, 0.136, 0.182, 0.192, 0.128, 0.085], 0.74)
    c.add(np.maximum(np.abs(d + 0.006) - 0.012, np.maximum(-0.02 - c.z, c.z - 0.370)))
    for i in range(3):
        # Plates overlap down the back.
        c.add(np.maximum(np.maximum(np.abs(d - 0.006 - 0.05 * np.clip(c.z - (0.10 + 0.085 * i), -0.05, 0.05)) - 0.007, np.abs(c.z - 0.10 - 0.085 * i) - 0.048), 0.03 - c.y), 0.003)
    # The breast stands open.
    c.cut(c.ball((0, -0.170, 0.175), (0.098, 0.110, 0.112)), 0.006)
    shell_ = c.mesh('breast', dark)
    c = Clay((-0.24, -0.22, -0.30), (0.24, 0.22, 0.44), 0.0070)
    x, y, z = c.local((0, 0, 0.175))
    c.add(np.sqrt((np.sqrt((x / 0.098) ** 2 + (z / 0.112) ** 2) - 1.02) ** 2 * 0.0105 + (c.y + 0.122 - 0.9 * x * x) ** 2) - 0.0125)
    # A spine of rings and rods where others have a belly.
    for i in range(6):
        zz = -0.250 + i * 0.046
        c.add(c.ring((0, 0.030, zz), 0.056 + 0.004 * abs(i - 2.5), 0.0125, wide=0.86), 0.002)
    c.add(c.limb((0, 0.030, -0.27), (0, 0.030, 0.05), 0.036))
    for s in (-1, 1):
        c.add(c.limb((s * 0.066, 0.0, -0.26), (s * 0.090, 0.0, 0.03), 0.0110))
        c.add(c.string([(s * 0.025, -0.108, 0.372), (s * 0.110, -0.112, 0.335), (s * 0.205, -0.040, 0.318)], [0.010, 0.0125, 0.0125]), 0.004)
    frame_ = c.mesh('frame', gold)
    c = Clay((-0.14, -0.15, 0.04), (0.14, 0.06, 0.32), 0.0066)
    c.add(c.gear((0.012, -0.108, 0.192), 0.066, 0.010, 14, 0.016, euler(90, 0, 0), 0.043))
    for i in range(3):
        b = 0.5 + i * 2 * PI / 3
        c.add(c.limb((0.012, -0.108, 0.192), (0.012 + math.cos(b) * 0.050, -0.108, 0.192 + math.sin(b) * 0.050), 0.0085))
    c.add(c.gear((-0.050, -0.096, 0.108), 0.036, 0.010, 10, 0.014, euler(90, 0, 0), 0.012))
    c.add(c.gear((0.054, -0.094, 0.104), 0.028, 0.010, 8, 0.013, euler(90, 0, 0), 0.010))
    works = c.mesh('works', m['oldgold'], fine=1.3)
    c = Clay((-0.13, -0.12, 0.05), (0.13, 0.05, 0.31), 0.0085)
    c.add(c.ball((0, -0.030, 0.175), (0.098, 0.056, 0.110)))
    heart = c.mesh('heart', m['chamber'], fine=0.6)
    p = {'chest': [shell_, frame_, works, heart, *broken_ring(m)]}

    # A face without a face.
    c = Clay((-0.14, -0.20, -0.07), (0.14, 0.17, 0.36), 0.0064)
    c.add(c.ball((0, 0.012, 0.130), (0.084, 0.104, 0.122)))
    c.add(c.ball((0, -0.028, 0.055), (0.062, 0.074, 0.094)), 0.03)
    c.keep((np.abs(c.x) * 0.58 - c.y * 0.82) - 0.104, 0.008)
    c.cut(np.maximum(np.abs(c.x) - 0.0105 - 0.014 * np.exp(-((c.z - 0.135) / 0.034) ** 2), np.maximum(np.abs(c.z - 0.115) - 0.088, c.y + 0.02)), 0.004)
    # A line where mask and head meet.
    c.cut(np.maximum(np.abs(c.y + 0.012 + 0.10 * (c.z - 0.12)) - 0.0035, -(c.d + 0.007)), 0.002)
    c.rough(0.0015, 0.05, 45)
    mask = c.mesh('mask', m['oldgold'], fine=1.6)
    c = Clay((-0.05, -0.11, 0.01), (0.05, 0.0, 0.22), 0.0056)
    c.add(c.box((0, -0.072, 0.115), (0.029, 0.016, 0.088)))
    slit = c.mesh('slit', m['chamber'], fine=0.8)
    c = Clay((-0.15, -0.16, -0.10), (0.15, 0.18, 0.46), 0.0068)
    d = c.ball((0, 0.012, 0.130), (0.084, 0.104, 0.122))
    c.add(np.maximum(np.abs(d - 0.005) - 0.009, -(c.y - 0.020) - 0.25 * (c.z - 0.13)))
    # Three thin blades stand up from the brow.
    for x, h in ((0.0, 0.165), (-0.046, 0.105), (0.046, 0.105)):
        c.add(c.string([(x, -0.060, 0.205), (x * 1.15, -0.040, 0.245 + h * 0.4), (x * 1.3, 0.010, 0.245 + h)], [0.0145, 0.0115, 0.0020]), 0.006)
    c.add(c.limb((0, 0.010, -0.08), (0, 0.012, 0.05), 0.038))
    for zz in (-0.055, -0.025, 0.005):
        c.add(c.ring((0, 0.010, zz), 0.042, 0.0085), 0.002)
    p['head'] = [mask, slit, c.mesh('nape', dark)]

    c = Clay((-0.22, -0.20, -0.18), (0.22, 0.20, 0.16), 0.0076)
    c.add(c.round([0.10, 0.03, -0.05, -0.12], [0.108, 0.134, 0.146, 0.100], 0.84))
    c.keep(np.maximum(c.z - 0.095, -0.115 - c.z))
    basin = c.mesh('basin', dark)
    c = Clay((-0.22, -0.23, -0.10), (0.22, 0.21, 0.14), 0.0066)
    q = np.sqrt(c.x ** 2 + (c.y / 0.84) ** 2)
    c.add(np.maximum(np.abs(q - 0.146) - 0.013, np.abs(c.z - 0.058) - 0.024))
    c.add(c.gear((0, -0.140, 0.058), 0.048, 0.013, 12, 0.012, euler(90, 0, 0), 0.016))
    for s in (-1, 1):
        c.add(c.gear((s * 0.150, 0.0, -0.010), 0.052, 0.012, 12, 0.012, euler(0, 90, 0), 0.018))
    girdle = c.mesh('girdle', gold)
    c = Clay((-0.10, -0.24, -0.46), (0.10, -0.10, 0.03), 0.0066)
    # A pendulum.
    c.add(c.limb((0, -0.165, 0.02), (0, -0.182, -0.33), 0.0075))
    c.add(np.maximum(np.sqrt(c.x ** 2 + (c.z + 0.365) ** 2) - 0.058, np.abs(c.y + 0.184) - 0.012 + 1.2 * (c.x ** 2 + (c.z + 0.365) ** 2)), 0.004)
    p['hips'] = [basin, girdle, c.mesh('pendulum', m['oldgold'])]
    # A skirt in four narrow parts.
    c = Clay((-0.46, -0.42, -1.00), (0.46, 0.46, 0.05), 0.0096)
    ph = np.random.default_rng(47).uniform(0, 6.28, 4)
    d = c.round([0.04, -0.10, -0.50, -1.00], [0.150, 0.165, 0.225, 0.315], 0.88, lambda a, z: np.clip(-z, 0, 1) * (0.018 * np.sin(8 * a + ph[0]) + 0.010 * np.sin(15 * a + ph[1])))
    a = np.arctan2(c.y, c.x)
    # They hang at the sides and behind.
    part = np.full(c.x.shape, 9.0, f32)
    for mid, w, n in ((PI / 2, 0.52, 0.98), (0.10, 0.40, 0.86), (PI - 0.10, 0.40, 0.86)):
        off = np.abs(np.mod(a - mid + PI, 2 * PI) - PI)
        part = np.minimum(part, np.maximum((off - w * (1 - 0.30 * np.clip(-c.z, 0, 1))) * (0.17 + 0.12 * np.clip(-c.z, 0, 1)), (-n + 0.55 * off - c.z) * 0.8))
    c.add(np.maximum(np.abs(d) - 0.0095, part))
    tails = c.mesh('tails', m['night'])
    c = Clay((-0.46, -0.42, -1.00), (0.46, 0.46, 0.05), 0.0086)
    d = c.round([0.04, -0.10, -0.50, -1.00], [0.150, 0.165, 0.225, 0.315], 0.88, lambda a, z: np.clip(-z, 0, 1) * (0.018 * np.sin(8 * a + ph[0]) + 0.010 * np.sin(15 * a + ph[1])))
    a = np.arctan2(c.y, c.x)
    part = np.full(c.x.shape, 9.0, f32)
    for mid, w, n in ((PI / 2, 0.52, 0.98), (0.10, 0.40, 0.86), (PI - 0.10, 0.40, 0.86)):
        off = np.abs(np.mod(a - mid + PI, 2 * PI) - PI)
        part = np.minimum(part, np.maximum((off - w * (1 - 0.30 * np.clip(-c.z, 0, 1))) * (0.17 + 0.12 * np.clip(-c.z, 0, 1)), (-n + 0.55 * off - c.z) * 0.8))
    c.add(np.maximum(np.abs(d) - 0.0135, np.abs(part + 0.012) - 0.0085))
    p['robe'] = [tails, c.mesh('hem', gold, fine=1.2)]
    p['cloak'] = [split_cape(m)]

    c = Clay((-0.10, -0.10, -0.40), (0.10, 0.10, 0.10), 0.0070)
    c.add(c.limb((0, 0, 0), (0, 0, -0.33), 0.026))
    c.add(c.round([0.0, -0.05, -0.22, -0.27], [0.030, 0.062, 0.050, 0.030], 1.0))
    c.keep(np.maximum(c.z - 0.03, -0.35 - c.z))
    upper = c.mesh('upper', dark)
    c = Clay((-0.10, -0.10, -0.40), (0.10, 0.10, 0.09), 0.0064)
    for zz, r in ((-0.045, 0.060), (-0.228, 0.052)):
        c.add(c.ring((0, 0, zz), r, 0.0085))
    c.add(c.gear((0, 0, -0.33), 0.052, 0.019, 11, 0.014, euler(0, 90, 0), 0.014))
    c.add(c.ball((0, 0, 0), 0.044))
    rings = c.mesh('rings', gold)
    c = Clay((-0.10, -0.10, -0.38), (0.10, 0.10, 0.06), 0.0068)
    c.add(c.round([0.02, -0.06, -0.20, -0.33], [0.034, 0.064, 0.048, 0.030], 1.0))
    c.keep(np.maximum(c.z - 0.015, -0.335 - c.z))
    for i in range(3):
        b = 2 * PI * i / 3 + PI / 2
        c.cut(c.limb((math.cos(b) * 0.070, math.sin(b) * 0.070, -0.075), (math.cos(b) * 0.058, math.sin(b) * 0.058, -0.24), 0.0125, 0.0090), 0.003)
    fore = c.mesh('fore', dark)
    c = Clay((-0.09, -0.09, -0.36), (0.09, 0.09, 0.03), 0.0066)
    c.add(c.limb((0, 0, -0.04), (0, 0, -0.29), 0.040, 0.028))
    for zz, r in ((-0.032, 0.056), (-0.270, 0.041), (-0.315, 0.036)):
        c.add(c.ring((0, 0, zz), r, 0.0085), 0.002)
    cuff = c.mesh('cuff', m['oldgold'])
    c = Clay((-0.11, -0.12, -0.58), (0.11, 0.12, 0.11), 0.0078)
    c.add(c.limb((0, 0, 0.0), (0, 0, -0.50), 0.030))
    c.add(c.round([0.03, -0.08, -0.30, -0.42], [0.052, 0.088, 0.064, 0.036], 1.0))
    c.keep(np.maximum(c.z - 0.045, -0.51 - c.z))
    thigh = c.mesh('thigh', dark)
    c = Clay((-0.11, -0.13, -0.58), (0.11, 0.13, 0.10), 0.0074)
    c.add(c.string([(0, -0.012, 0), (0, 0.010, -0.16), (0, 0, -0.50)], [0.046, 0.058, 0.030]))
    c.add(np.maximum(np.maximum(c.limb((0, -0.050, 0.05), (0, -0.034, -0.44), 0.036, 0.018), np.abs(c.x) * 0.8 - c.y * 0.6 - 0.066), -9), 0.006)
    shin = c.mesh('shin', dark)
    c = Clay((-0.11, -0.13, -0.56), (0.11, 0.12, 0.10), 0.0066)
    for sx in (-1, 1):
        c.add(c.gear((sx * 0.044, 0, 0), 0.046, 0.010, 11, 0.012, euler(0, 90, 0), 0.014))
    c.add(c.ring((0, 0.004, -0.095), 0.058, 0.0085))
    c.add(c.ring((0, 0, -0.420), 0.038, 0.0090))
    knee = c.mesh('knee', gold)
    c = Clay((-0.08, -0.30, -0.11), (0.08, 0.13, 0.09), 0.0066)
    c.add(c.string([(0, 0.030, -0.030), (0, -0.070, -0.046), (0, -0.170, -0.068), (0, -0.265, -0.078)], [0.046, 0.044, 0.030, 0.005]))
    c.add(c.limb((0, 0.0, 0.05), (0, 0.030, -0.05), 0.036, 0.040), 0.012)
    c.add(c.limb((0, 0.060, -0.040), (0, 0.105, -0.074), 0.020, 0.010), 0.01)
    c.keep(-(c.z + 0.089))
    sole = c.mesh('foot', dark)
    long, short = hand_blade(m, 0.86, 0.066), hand_blade(m, 0.58, 0.084)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper, rings], [fore, cuff], long if s == 'r' else short
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin, knee], [sole]
        c = Clay((-0.20, -0.18, -0.12), (0.20, 0.18, 0.22), 0.0072)
        x, y, z = c.local((sign * 0.018, 0, 0.0), euler(0, sign * 30, 0))
        r = np.sqrt(x * x + y * y + (z / 0.86) ** 2)
        polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
        k = polar / 0.50
        c.add(np.maximum(np.abs(r - (0.094 + 0.016 * (k - np.floor(k)) + 0.006 * np.floor(k))) - 0.0085, (polar - 1.55) * 0.09))
        pad = c.mesh('pad', dark)
        c = Clay((-0.22, -0.20, -0.14), (0.22, 0.20, 0.24), 0.0066)
        x, y, z = c.local((sign * 0.018, 0, 0.0), euler(0, sign * 30, 0))
        r = np.sqrt(x * x + y * y + (z / 0.86) ** 2)
        polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
        c.add(np.sqrt((r - 0.121) ** 2 + ((polar - 1.50) * 0.115) ** 2) - 0.0095)
        # Half a wheel stands on it.
        g = c.gear((sign * 0.030, 0, 0.085), 0.098, 0.010, 16, 0.018, euler(0, 90, 0) @ euler(0, 0, 0), 0.066)
        c.add(np.maximum(g, 0.055 - c.z), 0.004)
        p[f'pad_{s}'] = [pad, c.mesh('rim', gold)]
    return p


def split_cape(m):
    """Two long narrow tails from the shoulders."""
    c = Clay((-0.42, -0.10, -1.40), (0.42, 0.46, 0.06), 0.0098)
    ph = np.random.default_rng(49).uniform(0, 6.28, 4)
    d = c.round([0.03, -0.05, -0.20, -0.60, -1.40], [0.125, 0.190, 0.235, 0.265, 0.345], 0.80, lambda a, z: np.clip(-z / 1.3, 0, 1) * (0.024 * np.sin(9 * a + ph[0]) + 0.012 * np.sin(17 * a + ph[1])))
    a = np.arctan2(c.y, c.x)
    part = np.full(c.x.shape, 9.0, f32)
    for mid in (0.86, PI - 0.86):
        off = np.abs(np.mod(a - mid + PI, 2 * PI) - PI)
        w = np.interp(-c.z, [0, 0.25, 1.4], [0.72, 0.50, 0.26]).astype(f32)
        part = np.minimum(part, np.maximum((off - w) * 0.25, (-1.30 + 0.9 * off - c.z) * 0.7))
    c.add(np.maximum(np.abs(d) - 0.0095, part))
    return c.mesh('tails', m['night'])
