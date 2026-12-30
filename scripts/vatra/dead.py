"""The dead of VATRA, piece by piece. Every function gives {joint: [mesh, ...]}."""
import math

import numpy as np

from sculpt import Clay, euler, f32

PI = math.pi


def skull(mat, name='skull', big=1.18):
    c = Clay((-0.17, -0.22, -0.06), (0.17, 0.19, 0.34), 0.0065)
    b = big
    q = lambda *p: tuple(v * b for v in p)
    c.add(c.ball(q(0, 0.022, 0.165), q(0.088, 0.108, 0.092)))
    c.add(c.ball(q(0, -0.050, 0.108), q(0.060, 0.058, 0.070)), 0.035)
    for s in (-1, 1):
        # Brow, cheekbone, jaw.
        c.add(c.limb(q(s * 0.012, -0.098, 0.158), q(s * 0.066, -0.066, 0.163), 0.014 * b, 0.011 * b), 0.018)
        c.add(c.limb(q(s * 0.050, -0.082, 0.098), q(s * 0.079, -0.010, 0.112), 0.013 * b, 0.009 * b), 0.014)
        c.add(c.string([q(s * 0.074, -0.002, 0.085), q(s * 0.062, -0.018, 0.022), q(s * 0.026, -0.088, 0.004)], [0.012 * b, 0.014 * b, 0.015 * b]), 0.012)
    c.add(c.ball(q(0, -0.090, 0.006), q(0.034, 0.020, 0.020)), 0.02)
    c.add(c.box(q(0, -0.082, 0.055), q(0.034, 0.022, 0.030), soft=0.012), 0.012)
    for s in (-1, 1):
        c.cut(c.ball(q(s * 0.034, -0.108, 0.130), q(0.0245, 0.036, 0.0235), euler(0, s * 12, 0)), 0.008)
        c.cut(c.ball(q(s * 0.066, -0.035, 0.150), q(0.012, 0.030, 0.030)), 0.02)
    c.cut(c.limb(q(0.006, -0.120, 0.090), q(0, -0.120, 0.106), 0.011 * b, 0.007 * b), 0.004)
    # Teeth: one gap between the jaws, and lines across it.
    c.cut(c.box(q(0, -0.105, 0.046), q(0.045, 0.03, 0.0045)), 0.004)
    front = np.maximum(c.y + 0.076 * b, np.abs(c.z - 0.049 * b) - 0.022 * b)
    c.cut(np.maximum(front, np.abs(((c.x / (0.0125 * b)) % 1) - 0.5) * 0.0125 * b - 0.0016), 0.002)
    c.cut(c.ball(q(0, 0.03, 0.03), q(0.050, 0.060, 0.050)), 0.02)
    c.rough(0.0025, 0.035, 3)
    return c.mesh(name, mat)


def ribs(mat, thick=0.0145, seed=4, missing=()):
    c = Clay((-0.26, -0.19, -0.25), (0.26, 0.21, 0.43), 0.0075)
    for i, (z, r) in enumerate(zip((0.315, 0.268, 0.220, 0.172, 0.124, 0.076, 0.034), (0.112, 0.146, 0.166, 0.176, 0.176, 0.166, 0.148))):
        q = np.sqrt(c.x ** 2 + (c.y / 0.74) ** 2)
        h = z + 0.36 * c.y - 0.10 * np.abs(c.x)
        d = np.sqrt((q - r) ** 2 * 0.8 + (c.z - h) ** 2 * 0.72) - thick
        if i > 4:
            d = np.maximum(d, np.minimum((0.050 + 0.030 * (i - 5)) - np.abs(c.x), -c.y + 0.0))
        for k, s in missing:
            if k == i:
                d = np.maximum(d, np.minimum(s * c.x - 0.03, -(c.y - 0.05)))
        c.add(d, 0.006)
    c.add(c.box((0, -0.118, 0.165), (0.021, 0.013, 0.105), euler(8, 0, 0), 0.012), 0.012)
    for i in range(12):
        z = -0.23 + i * 0.054
        y = 0.108 - 0.030 * math.cos((z - 0.10) * 5)
        c.add(c.ball((0, y, z), (0.031, 0.027, 0.0225)), 0.006)
        c.add(c.limb((0, y + 0.018, z), (0, y + 0.054, z - 0.018), 0.011, 0.006), 0.006)
    for s in (-1, 1):
        c.add(c.string([(s * 0.018, -0.100, 0.288), (s * 0.11, -0.100, 0.312), (s * 0.225, -0.018, 0.312)], [0.014, 0.013, 0.017]), 0.01)
        c.add(c.ball((s * 0.135, 0.112, 0.225), (0.066, 0.013, 0.086), euler(0, s * 14, s * -20)), 0.01)
        c.add(c.limb((s * 0.10, 0.125, 0.265), (s * 0.228, 0.03, 0.312), 0.012, 0.017), 0.012)
    c.rough(0.003, 0.05, seed)
    return c.mesh('ribs', mat)


def pelvis(mat):
    c = Clay((-0.21, -0.17, -0.17), (0.21, 0.17, 0.15), 0.0075)
    for s in (-1, 1):
        c.add(c.ball((s * 0.092, 0.018, 0.045), (0.074, 0.024, 0.074), euler(12, s * 22, s * 34)), 0.02)
        c.add(c.string([(s * 0.115, -0.02, -0.02), (s * 0.05, -0.085, -0.055), (0, -0.088, -0.050)], [0.030, 0.017, 0.017]), 0.016)
        c.add(c.string([(s * 0.105, 0.0, -0.03), (s * 0.06, 0.03, -0.105), (s * 0.022, -0.05, -0.085)], [0.026, 0.018, 0.013]), 0.014)
    c.add(c.ball((0, 0.072, 0.035), (0.045, 0.030, 0.075), euler(-14, 0, 0)), 0.02)
    c.rough(0.003, 0.05, 8)
    return c.mesh('pelvis', mat)


def long_bone(mat, n, r=0.0225, knob=0.036, name='long', two=False):
    c = Clay((-0.075, -0.075, -n - 0.06), (0.075, 0.075, 0.06), 0.0075)
    if two:
        c.add(c.string([(0.020, 0, -0.01), (0.030, 0.006, -n * 0.5), (0.016, 0, -n + 0.02)], [r * 0.95, r * 0.62, r * 0.85]))
        c.add(c.string([(-0.020, 0, -0.01), (-0.026, -0.006, -n * 0.5), (-0.018, 0, -n + 0.02)], [r * 0.8, r * 0.58, r * 0.95]), 0.006)
    else:
        c.add(c.string([(0, 0, 0), (0.006, 0, -n * 0.5), (0, 0, -n)], [r * 1.05, r * 0.86, r * 1.05]))
    for z in (0, -n):
        for s in (-1, 1):
            c.add(c.ball((s * knob * 0.52, 0, z), knob * 0.86), 0.02)
    c.rough(0.0025, 0.05, 5)
    return c.mesh(name, mat)


def fist(mat, big=1.0, name='fist'):
    c = Clay((-0.075, -0.085, -0.10), (0.075, 0.075, 0.05), 0.006)
    b = big
    c.add(c.box((0, 0.012, -0.012), (0.036 * b, 0.016, 0.034), soft=0.012))
    for i in range(4):
        x = (-0.030 + i * 0.020) * b
        c.add(c.string([(x, 0.010, -0.038), (x * 1.05, -0.028, -0.052), (x, -0.050, -0.026), (x * 0.95, -0.034, -0.004)], [0.0115, 0.0105, 0.0100, 0.0085]), 0.004)
    c.add(c.string([(0.034 * b, 0.0, 0.0), (0.040 * b, -0.034, -0.012), (0.018 * b, -0.055, -0.018)], [0.012, 0.011, 0.009]), 0.004)
    return c.mesh(name, mat)


def claw(mat, long=0.17, name='claw', r=0.0125):
    """An open hand with long fingers."""
    c = Clay((-0.11, -0.12, -0.08 - long), (0.11, 0.09, 0.05), 0.0065)
    c.add(c.ball((0, 0, -0.025), (0.042, 0.018, 0.045)))
    for i in range(4):
        x = -0.034 + i * 0.0225
        w = 1.0 - 0.10 * abs(i - 1.4)
        c.add(c.string([(x, 0, -0.045), (x * 1.55, 0.016, -0.045 - long * 0.38 * w), (x * 1.95, -0.010, -0.045 - long * 0.72 * w), (x * 2.0, -0.052, -0.045 - long * w)], [r, r * 0.92, r * 0.75, r * 0.22]), 0.006)
    c.add(c.string([(0.036, 0, -0.02), (0.075, -0.02, -0.055), (0.080, -0.06, -0.10)], [r, r * 0.85, r * 0.25]), 0.006)
    return c.mesh(name, mat)


def foot(mat):
    c = Clay((-0.075, -0.20, -0.10), (0.075, 0.10, 0.05), 0.0068)
    c.add(c.ball((0, 0.035, -0.055), (0.028, 0.042, 0.030)))
    c.add(c.ball((0, 0.0, -0.020), (0.030, 0.036, 0.028)), 0.015)
    for i in range(4):
        x = -0.033 + i * 0.022
        c.add(c.string([(x * 0.5, 0.0, -0.045), (x, -0.085, -0.066), (x * 1.15, -0.165 + abs(i - 2) * 0.014, -0.080)], [0.013, 0.011, 0.009]), 0.008)
    return c.mesh('foot', mat)


def rag(mat, long=0.42, r=0.165, seed=2, name='rag', wide=PI, thick=0.011, deep=0.80, torn=0.13):
    """A torn cloth around the hips. Hangs from the joint 'robe'."""
    w = r + 0.20
    c = Clay((-w, -w, -long - 0.14), (w, w, 0.03), 0.0085)
    rnd = np.random.default_rng(seed)
    ph = rnd.uniform(0, 6.28, 6)
    fold = lambda a, z: np.clip(-z / long, 0, 1.2) * (0.020 * np.sin(7 * a + ph[0]) + 0.012 * np.sin(13 * a + ph[1])) + 0.004 * np.sin(23 * a)
    d = c.round([0.02, -0.12, -long - 0.14], [r, r + 0.02, r + 0.085], deep, fold)
    d = np.abs(d + thick / 2) - thick / 2
    a = np.arctan2(c.y, c.x)
    hem = -long + torn * (0.55 * np.sin(3 * a + ph[2]) + 0.45 * np.sin(8 * a + ph[3]) + 0.35 * np.sin(17 * a + ph[4]))
    c.add(np.maximum(d, (hem - c.z) * 0.7))
    if wide < PI:
        away = np.abs(np.mod(a + PI / 2 + PI, 2 * PI) - PI)
        c.keep((away - wide) * r)
    c.rough(0.006, 0.06, seed + 3)
    return c.mesh(name, mat)


def sword(m, long=0.78):
    """Rust has eaten into it."""
    c = Clay((-0.05, -0.03, 0.07), (0.05, 0.03, long + 0.10), 0.0055)
    w = np.interp(c.z, [0.08, long * 0.8, long + 0.07], [0.036, 0.030, 0.001]).astype(f32)
    c.add((np.abs(c.x) * 0.36 + np.abs(c.y) * 0.95) - w * 0.36)
    for x, z in ((0.036, 0.33), (-0.034, 0.48), (0.031, 0.61), (-0.037, 0.22)):
        c.cut(c.ball((x, 0, z), 0.0115))
    c.keep(c.box((0, 0, (long + 0.17) / 2), (0.048, 0.028, (long + 0.03) / 2)))
    blade = c.mesh('blade', m['rust'])
    c = Clay((-0.13, -0.035, -0.13), (0.13, 0.035, 0.11), 0.006)
    c.add(c.string([(-0.105, 0, 0.088), (0, 0, 0.072), (0.105, 0, 0.088)], [0.014, 0.016, 0.014]))
    c.add(c.limb((0, 0, -0.085), (0, 0, 0.07), 0.0145))
    c.add(c.ball((0, 0, -0.105), 0.024))
    return [blade, c.mesh('hilt', m['black'])]


def shield(m, r=0.27, broken=True):
    """Boards in an iron rim. Lies on the forearm, its front to -y."""
    c = Clay((-r - 0.03, -0.10, -r - 0.03), (r + 0.03, 0.05, r + 0.03), 0.008)
    q = np.sqrt(c.x ** 2 + c.z ** 2)
    bow = -0.045 + 0.35 * q * q
    c.add(np.maximum(np.abs(c.y - bow) - 0.012, q - r + 0.012))
    c.cut(np.maximum(np.abs(((c.x / 0.105 + 0.5) % 1) - 0.5) * 0.105 - 0.0035, c.y - bow + 0.003))
    if broken:
        c.cut(c.limb((r * 0.9, 0, r * 0.95), (r * 0.42, 0, r * 0.40), 0.10, 0.012))
        c.cut(c.limb((-r, 0, -r * 0.35), (-r * 0.6, 0, -r * 0.28), 0.045, 0.008))
    boards = c.mesh('boards', m['wood'])
    c = Clay((-r - 0.03, -0.12, -r - 0.03), (r + 0.03, 0.05, r + 0.03), 0.008)
    q = np.sqrt(c.x ** 2 + c.z ** 2)
    bow = -0.045 + 0.35 * q * q
    c.add(np.maximum(np.abs(c.y - bow) - 0.020, np.abs(q - r + 0.004) - 0.019))
    c.add(c.ball((0, -0.045, 0), (0.072, 0.042, 0.072)))
    if broken:
        c.cut(c.limb((r * 0.9, 0, r * 0.95), (r * 0.42, 0, r * 0.40), 0.10, 0.012))
    return [boards, c.mesh('rim', m['rust'])]


def eyes(mat, big=1.18, r=0.0080):
    c = Clay((-0.07, -0.16, 0.10), (0.07, -0.05, 0.21), 0.004)
    for s in (-1, 1):
        c.add(c.ball((s * 0.034 * big, -0.090 * big, 0.130 * big), r))
    return c.mesh('eyes', mat)


def bones(m, rank=0):
    body = m['bone']
    p = {
        'head': [skull(body), eyes(m['cold'])],
        'chest': [ribs(body, missing=((3, 1), (5, -1)))],
        'hips': [pelvis(body)],
        'robe': [rag(m['rag'], 0.40)],
    }
    arm, fore, hand = long_bone(body, 0.29), long_bone(body, 0.27, two=True, name='fore', knob=0.030), fist(body)
    thigh, shin, sole = long_bone(body, 0.455, 0.027, 0.042, 'thigh'), long_bone(body, 0.455, 0.025, 0.038, 'shin'), foot(body)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [arm], [fore], [hand]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
    p['weapon'] = sword(m)
    p['off'] = shield(m)
    return p


def hung(m):
    """What is left of a hood and a cape, for the archers."""
    import heroes
    return [heroes.hood(m['rag'], 1.17, 'hood')], [heroes.cape(m['rag'], 0.17, 0.26, 21, folds=1.4), heroes.cloak(m['rag'], 0.62, 0.17, 1.2, 22, 0.10, 0.20)]


def archer(m):
    import heroes
    p = bones(m)
    del p['off']
    head, back = hung(m)
    p['head'] += head
    p['cloak'] = back
    p['robe'] = [rag(m['rag'], 0.34, seed=12)]
    p['weapon'] = []
    p['bow'] = heroes.bow(m, 0.70, hot=False, wood='bone')
    p['shaft'] = heroes.arrow(m, 0.72, hot=False)
    return p


def crawler(m):
    """Its legs stayed in the grave."""
    body = m['oldbone']
    c = Clay((-0.14, -0.12, -0.62), (0.14, 0.12, 0.05), 0.0078)
    for i in range(9):
        z = -0.04 - i * 0.062
        c.add(c.ball((0.03 * math.sin(i * 1.1), 0.05, z), (0.031 - i * 0.0018, 0.027 - i * 0.0014, 0.0235)), 0.008)
        c.add(c.limb((0.03 * math.sin(i * 1.1), 0.065, z), (0.03 * math.sin(i * 1.1), 0.105, z - 0.02), 0.011, 0.005), 0.006)
    tail = c.mesh('tail', body)
    p = {
        'head': [skull(body), eyes(m['cold'])],
        'chest': [ribs(body, seed=9, missing=((2, -1), (4, 1), (6, 1)))],
        'hips': [tail, rag(m['rag'], 0.40, 0.125, seed=17, name='trail', torn=0.20)],
    }
    arm, fore, hand = long_bone(body, 0.29), long_bone(body, 0.27, two=True, name='fore', knob=0.030), claw(body, 0.14)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [arm], [fore], [hand]
    return p


def mara(m):
    """A shroud with nobody in it."""
    import heroes
    c = Clay((-0.52, -0.46, -1.30), (0.52, 0.56, 0.16), 0.0105)
    ph = np.random.default_rng(31).uniform(0, 6.28, 8)
    wave = lambda a, z: np.clip(-z / 0.9, 0, 1.3) * (0.040 * np.sin(5 * a + ph[0] + 2.0 * z) + 0.026 * np.sin(9 * a + ph[1] - 3 * z)) + 0.004 * np.sin(21 * a)
    d = c.round([0.14, 0.02, -0.10, -0.40, -0.80, -1.28], [0.09, 0.15, 0.245, 0.215, 0.265, 0.19], 0.80, wave, lean=(0, -0.22))
    a = np.arctan2(c.y, c.x)
    hem = -0.86 + 0.26 * np.sin(3 * a + ph[2]) + 0.16 * np.sin(8 * a + ph[3]) + 0.10 * np.sin(17 * a + ph[4])
    c.add(np.maximum(np.abs(d) - 0.0105, (hem - c.z) * 0.6))
    c.rough(0.010, 0.09, 33)
    veil = c.mesh('veil', m['mist'])
    c = Clay((-0.40, -0.30, -0.62), (0.40, 0.42, 0.14), 0.0095)
    d = c.round([0.12, 0.0, -0.12, -0.60], [0.10, 0.165, 0.275, 0.34], 0.80, lambda t, z: 0.020 * np.sin(8 * t + 1) * np.clip(-z * 3, 0, 1))
    a = np.arctan2(c.y, c.x)
    c.add(np.maximum(np.abs(d) - 0.0105, (-0.34 + 0.12 * np.sin(4 * a) + 0.09 * np.sin(11 * a + 2) - c.z) * 0.6))
    c.rough(0.008, 0.07, 35)
    over = c.mesh('over', m['shroud'])
    p = {
        'cloak': [veil, over],
        'head': [heroes.hood(m['shroud'], 1.10), heroes.shade(m['void'], 1.08), eyes(m['cold'], 1.05, 0.0125)],
    }
    arm, fore, hand = heroes.sleeve(m['shroud'], 0.32, 0.060, 0.052, 0.008), torn_sleeve(m), claw(m['oldbone'], 0.24, r=0.0115)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [arm], [fore], [hand]
    return p


def torn_sleeve(m):
    c = Clay((-0.17, -0.18, -0.52), (0.17, 0.30, 0.06), 0.0082)
    a = np.arctan2(c.y, c.x)
    d = c.round([0.05, -0.06, -0.30, -0.50], [0.040, 0.056, 0.092, 0.105], 1.35, lambda t, z: 0.012 * np.sin(6 * t + 1) * np.clip(-z * 4, 0, 1), lean=(0, -0.22))
    c.add(np.maximum(np.abs(d) - 0.0095, (-0.36 + 0.09 * np.sin(3 * a + 1) + 0.07 * np.sin(8 * a) - c.z) * 0.6))
    c.rough(0.007, 0.06, 40)
    return c.mesh('torn', m['shroud'])


def greatsword(m, long=1.28):
    c = Clay((-0.10, -0.035, 0.08), (0.10, 0.035, long + 0.16), 0.0068)
    w = np.interp(c.z, [0.08, 0.30, long * 0.82, long + 0.13], [0.052, 0.064, 0.074, 0.001]).astype(f32)
    c.add((np.abs(c.x) * 0.34 + np.abs(c.y) * 0.95) - w * 0.34)
    for x, z in ((0.070, 0.52), (-0.074, 0.74), (0.078, 0.98), (-0.066, 0.36), (-0.080, 1.10)):
        c.cut(c.ball((x, 0, z), 0.022))
    c.cut(np.maximum(np.abs(c.x) - 0.0105, np.maximum(-(np.abs(c.y) - 0.010), np.abs(c.z - 0.60) - 0.40)))
    blade = c.mesh('blade', m['rust'])
    c = Clay((-0.02, -0.02, 0.18), (0.02, 0.02, 1.02), 0.005)
    c.add(c.box((0, 0, 0.60), (0.0090, 0.0125, 0.40)))
    line = c.mesh('line', m['chill'])
    c = Clay((-0.24, -0.05, -0.46), (0.24, 0.05, 0.16), 0.0072)
    c.add(c.string([(-0.205, 0, 0.125), (-0.10, 0, 0.082), (0, 0, 0.070), (0.10, 0, 0.082), (0.205, 0, 0.125)], [0.010, 0.021, 0.026, 0.021, 0.010]))
    c.add(c.limb((0, 0, -0.40), (0, 0, 0.07), 0.0185))
    c.add(c.ball((0, 0, -0.425), 0.034))
    return [blade, line, c.mesh('hilt', m['black'])]


def crown(m):
    """An iron helm that has grown into a crown of thorns."""
    c = Clay((-0.26, -0.26, 0.04), (0.26, 0.26, 0.60), 0.0068)
    b = 1.18
    d = c.ball((0, 0.022 * b, 0.170 * b), (0.108 * b, 0.128 * b, 0.112 * b))
    c.add(np.maximum(np.abs(d) - 0.0105, np.minimum(0.172 * b + 0.10 * np.clip(-c.y - 0.05, 0, 1) - c.z, np.maximum(-(c.y - 0.02), 0.06 - c.z))))
    c.add(c.limb((0, -0.125, 0.215), (0, -0.142, 0.110), 0.013, 0.006), 0.01)
    for i in range(9):
        a = PI / 2 + (i - 4) * 0.62
        x, y = math.cos(a), math.sin(a)
        h = 0.20 + 0.10 * ((i * 7) % 4) / 3 + (0.05 if i in (1, 7) else 0)
        c.add(c.string([(x * 0.118, 0.022 + y * 0.138, 0.232), (x * 0.158, 0.022 + y * 0.176, 0.232 + h * 0.45), (x * 0.146, 0.022 + y * 0.166, 0.232 + h)], [0.021, 0.014, 0.0025]), 0.014)
    return c.mesh('crown', m['black'])


def knight(m):
    """The champion: twice as tall as the others, in the plate it was buried in."""
    import heroes
    dark = {**m, 'plate': m['black'], 'plate2': m['black'], 'gold': m['rust'], 'red': m['night'], 'oldgold': m['rust']}
    w = heroes.warrior(dark)
    p = {k: list(v) for k, v in w.items()}
    p['head'] = [skull(m['oldbone']), eyes(m['cold'], r=0.0125), crown(m)]
    p['weapon'] = greatsword(m)
    p['chest'] = [ribs(m['oldbone'], seed=3), *heroes.cuirass(dark), wound(m)]
    p['cloak'] = [heroes.cloak(m['night'], 1.26, 0.225, 1.55, 41, 0.22, 0.30, folds=1.3)]
    p['robe'] = [rag(m['night'], 0.62, 0.185, seed=43, torn=0.20)]
    for s, sign in (('r', -1), ('l', 1)):
        c = Clay((-0.30, -0.24, -0.10), (0.30, 0.24, 0.46), 0.0078)
        for i in range(4):
            a = (i - 1.5) * 0.42
            c.add(c.string([(sign * (0.07 + 0.03 * i), math.sin(a) * 0.12, 0.13 - 0.02 * i), (sign * (0.115 + 0.040 * i), math.sin(a) * 0.17, 0.235 - 0.02 * i), (sign * (0.105 + 0.050 * i), math.sin(a) * 0.19, 0.36 - 0.045 * i)], [0.030, 0.018, 0.0025]), 0.02)
        p[f'pad_{s}'] = heroes.pauldron(dark, sign, 1.10) + [c.mesh('thorns', m['black'])]
    return p


def wound(m):
    """Cold light in the breastplate, where something has gone in: a hole, and cracks to all sides. No single stroke, which would read as a letter."""
    c = Clay((-0.16, -0.24, 0.02), (0.16, -0.12, 0.32), 0.0055)
    at = (0.012, -0.187, 0.165)
    c.add(c.string([(0.004, -0.187, 0.180), at, (0.020, -0.187, 0.152)], [0.014, 0.019, 0.013]))
    for turn, far, bend in ((0.35, 0.052, 0.4), (1.45, 0.086, -0.3), (2.55, 0.060, 0.3), (3.60, 0.070, -0.4), (4.55, 0.096, 0.25), (5.50, 0.056, -0.3)):
        pts = [at]
        for k in (0.5, 1.0):
            a = turn + bend * k
            pts.append((at[0] + math.cos(a) * far * k, -0.187 + 0.006 * k, at[2] + math.sin(a) * far * k))
        c.add(c.string(pts, [0.010, 0.0055, 0.0015]))
    return c.mesh('wound', m['chill'])


def antlers(mat, seed=5):
    rnd = np.random.default_rng(seed)
    c = Clay((-0.56, -0.24, 0.10), (0.56, 0.40, 0.98), 0.0105)

    def grow(at, way, r, n, side):
        pts, rs = [at], [r]
        for i in range(5):
            way = way + rnd.normal(0, 0.15, 3) + np.array([side * 0.06, 0.01, 0.10])
            way = way / np.linalg.norm(way)
            at = at + way * n / 5
            pts.append(at)
            rs.append(r * (1 - (i + 1) / 5.6))
            if r > 0.013 and i in (1, 2, 3):
                off = way + np.array([side * rnd.uniform(-0.9, 1.1), rnd.uniform(-0.9, 0.5), rnd.uniform(0.1, 0.8)])
                grow(at, off / np.linalg.norm(off), r * 0.56, n * 0.48, side)
        c.add(c.string([tuple(p) for p in pts], rs), 0.012)

    for s in (-1, 1):
        grow(np.array([s * 0.075, 0.03, 0.22]), np.array([s * 0.62, 0.10, 0.78]), 0.034, 0.62, s)
        grow(np.array([s * 0.045, 0.07, 0.24]), np.array([s * 0.22, 0.34, 0.90]), 0.024, 0.46, s)
    return c.mesh('antlers', mat)


def morok(m):
    """Darkness. A robe of night, a cage of ribs that stands open like a gate, and cold fire where the heart was."""
    import heroes
    c = Clay((-0.70, -0.62, -1.32), (0.70, 0.86, 0.20), 0.0135)
    ph = np.random.default_rng(51).uniform(0, 6.28, 8)
    wave = lambda a, z: np.clip(-z / 0.8, 0, 1.4) * (0.060 * np.sin(5 * a + ph[0] + 1.6 * z) + 0.038 * np.sin(9 * a + ph[1] - 2 * z) + 0.018 * np.sin(17 * a + ph[2])) + 0.005 * np.sin(23 * a)
    d = c.round([0.18, 0.05, -0.10, -0.42, -0.85, -1.30], [0.10, 0.20, 0.36, 0.33, 0.42, 0.58], 0.80, wave, lean=(0, -0.10))
    a = np.arctan2(c.y, c.x)
    hem = -1.18 + 0.12 * np.sin(4 * a + ph[3]) + 0.09 * np.sin(9 * a + ph[4]) + 0.07 * np.sin(21 * a)
    away = np.abs(np.mod(a + PI / 2 + PI, 2 * PI) - PI)
    c.add(np.maximum(np.maximum(np.abs(d) - 0.0135, (hem - c.z) * 0.6), (0.62 - 0.25 * np.clip(-c.z - 0.5, 0, 1) - away) * 0.22))
    c.rough(0.016, 0.11, 53)
    robe = c.mesh('dark', m['night'])
    c = Clay((-0.34, -0.34, -0.42), (0.34, 0.22, 0.42), 0.0085)
    for i in range(8):
        z = 0.30 - i * 0.078
        r = 0.165 + 0.075 * math.sin((i + 1.2) / 9 * PI)
        for s in (-1, 1):
            pts = []
            for k in range(9):
                t = k / 8
                an = PI / 2 - s * t * 2.45
                q = r * (1 + 0.30 * t * t)
                pts.append((math.cos(an) * q, math.sin(an) * q * 0.86 - 0.06 * t, z - 0.10 * t + 0.05 * t * t))
            c.add(c.string(pts, [0.021 - 0.0145 * k / 8 for k in range(9)]), 0.008)
    for i in range(11):
        c.add(c.ball((0, 0.17, 0.34 - i * 0.066), (0.042, 0.038, 0.030)), 0.012)
    cage = c.mesh('cage', m['deadbone'])
    heart = heroes.fire_in_hand({'flame': m['coldflame']}, 1.45)
    p = {
        'cloak': [robe, heroes.collar(m['night'], 0.27, 0.085, 55)],
        'chest': [cage],
        'heart': heart,
        'head': [skull(m['deadbone'], 'face', 1.22), eyes(m['cold'], 1.22, 0.0145), antlers(m['black'])],
    }
    c = Clay((-0.12, -0.12, -0.60), (0.12, 0.12, 0.09), 0.0095)
    c.add(c.limb((0, 0, 0), (0, 0, -0.52), 0.080, 0.050))
    c.d = c.d + 0.003 * np.sin(c.z * 60 + 2 * np.sin(np.arctan2(c.y, c.x)))
    c.rough(0.020, 0.10, 57)
    arm = c.mesh('arm', m['night'])
    c = Clay((-0.13, -0.13, -0.58), (0.13, 0.13, 0.09), 0.0085)
    c.add(c.string([(0.022, 0, 0), (0.034, 0.008, -0.27), (0.018, 0, -0.52)], [0.030, 0.021, 0.026]))
    c.add(c.string([(-0.022, 0, 0), (-0.032, -0.008, -0.27), (-0.018, 0, -0.52)], [0.027, 0.019, 0.027]), 0.01)
    c.add(c.ball((0, 0, 0), 0.056), 0.02)
    fore, hand = c.mesh('fore', m['deadbone']), claw(m['deadbone'], 0.36, 'claws', 0.0175)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [arm], [fore], [hand]
    return p
