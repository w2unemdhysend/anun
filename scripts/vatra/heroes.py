"""The four who carry the fire. Every function gives {joint: [mesh, ...]}. Faces stay in the shade of a helm, a hat or a hood."""
import math

import numpy as np

from dead import fist
from sculpt import Clay, euler, f32

PI = math.pi


def back(c, half):
    """How far outside of the sector behind the figure, as an angle."""
    a = np.arctan2(c.y, c.x)
    return np.abs(np.mod(a - PI / 2 + PI, 2 * PI) - PI) - half


def cloak(mat, long=1.28, r=0.20, half=1.75, seed=1, spread=0.20, torn=0.10, deep=0.78, folds=1.0, name='cloak', step=0.0095, top=0.035):
    w = r + spread + 0.13
    c = Clay((-w, -w * 0.8, -long - torn - 0.05), (w, w, top + 0.03), step)
    ph = np.random.default_rng(seed).uniform(0, 6.28, 8)
    wave = lambda a, z: folds * np.clip((-z - 0.05) / long, 0, 1) ** 0.8 * (0.036 * np.sin(6 * a + ph[0] + 0.8 * z) + 0.020 * np.sin(11 * a + ph[1] - 1.4 * z)) + 0.004 * np.sin(19 * a + ph[2])
    d = c.round([top, -0.02, -0.16, -0.55, -long - torn], [r * 0.62, r * 0.98, r + 0.075, r + 0.05 + spread * 0.42, r + spread], deep, wave)
    d = np.abs(d) - 0.0085
    a = np.arctan2(c.y, c.x)
    hem = -long + torn * (0.45 * np.sin(3 * a + ph[3]) + 0.40 * np.sin(7 * a + ph[4]) + 0.45 * np.sin(15 * a + ph[5]))
    c.add(np.maximum(d, (hem - c.z) * 0.75))
    c.keep(back(c, half - 0.22 * np.clip(-c.z / long, 0, 1)) * r)
    return c.mesh(name, mat)


def robe(mat, long=0.98, r=0.165, spread=0.155, seed=1, deep=0.86, torn=0.035, slit=0.0, folds=1.0, name='robe', open_front=0.0, step=0.0095):
    w = r + spread + 0.10
    c = Clay((-w, -w, -long - 0.04), (w, w, 0.06), step)
    ph = np.random.default_rng(seed).uniform(0, 6.28, 8)
    wave = lambda a, z: folds * np.clip(-z / long, 0, 1) * (0.026 * np.sin(8 * a + ph[0]) + 0.014 * np.sin(14 * a + ph[1] + z)) + 0.0035 * np.sin(25 * a)
    d = c.round([0.05, -0.05, -0.35, -long - 0.03], [r * 0.93, r, r + spread * 0.36, r + spread], deep, wave)
    d = np.maximum(d, -(d + 0.022))
    a = np.arctan2(c.y, c.x)
    hem = -long + torn * (np.sin(5 * a + ph[2]) + 0.7 * np.sin(13 * a + ph[3]))
    c.add(np.maximum(d, hem - c.z))
    if open_front:
        away = np.abs(np.mod(a + PI / 2 + PI, 2 * PI) - PI)
        c.cut((away - open_front * np.clip(-c.z / long, 0.05, 1)) * r)
    return c.mesh(name, mat)


def hood(mat, big=1.0, name='hood', drop=0.0):
    """Round and soft, open to the front. The rim throws the face into shade."""
    c = Clay((-0.21, -0.24, -0.16), (0.21, 0.23, 0.36), 0.0075)
    b = big
    c.add(c.ball((0, 0.018 * b, 0.135), (0.132 * b, 0.150 * b, 0.158 * b)))
    c.add(c.ball((0, 0.085 * b, 0.10 - drop), (0.092 * b, 0.110 * b, 0.115 * b)), 0.06)
    c.add(np.maximum(c.round([-0.13, -0.03, 0.06], [0.165 * b, 0.118 * b, 0.11 * b], 0.92), c.z - 0.08), 0.05)
    c.keep(-(c.z + 0.125))
    rim = c.ring((0, -0.098 * b, 0.122), 0.098 * b, 0.022, euler(82, 0, 0), 1.26)
    c.add(rim, 0.02)
    c.cut(c.ball((0, -0.140 * b, 0.115), (0.088 * b, 0.165 * b, 0.115 * b)), 0.012)
    a = np.arctan2(c.x, -(c.y - 0.02))
    c.d = c.d + 0.0045 * np.sin(10 * a + 9 * c.z) * np.clip(c.y * 6 + 0.4, 0, 1)
    return c.mesh(name, mat)


def shade(mat, big=1.0):
    c = Clay((-0.12, -0.12, -0.05), (0.12, 0.10, 0.27), 0.01)
    c.add(c.ball((0, -0.010, 0.110), (0.083 * big, 0.088 * big, 0.115 * big)))
    return c.mesh('shade', mat)


def torso(mat, r=0.185, deep=0.70, name='torso', slim=0.82):
    c = Clay((-0.27, -0.21, -0.25), (0.27, 0.21, 0.42), 0.009)
    c.add(c.round([-0.22, -0.02, 0.16, 0.27, 0.34, 0.40], [r * 0.93, r * slim, r * 1.03, r * 1.10, r * 0.72, r * 0.40], deep))
    for s in (-1, 1):
        c.add(c.ball((s * 0.205, 0, 0.275), 0.072), 0.07)
    return c.mesh(name, mat)


def sleeve(mat, n, a=0.062, b=0.050, folds=0.004, name='sleeve', cuff=0.0):
    w = max(a, b, cuff) + 0.05
    c = Clay((-w, -w, -n - 0.05), (w, w, 0.07), 0.0075)
    c.add(c.limb((0, 0, 0), (0, 0, -n), a, b))
    # Creases where the arm bends, almost none elsewhere.
    c.d = c.d + folds * np.sin(c.z * 88 + 2.4 * np.sin(np.arctan2(c.y, c.x))) * (0.25 + np.exp(-((c.z + n) / 0.06) ** 2) + 0.6 * np.exp(-((c.z + 0.03) / 0.05) ** 2))
    c.rough(0.004, 0.09, 6)
    return c.mesh(name, mat)


def bell(mat, n=0.27, a=0.055, b=0.135, name='bell'):
    """A wide sleeve that opens towards the hand."""
    c = Clay((-0.17, -0.20, -n - 0.09), (0.17, 0.24, 0.05), 0.0078)
    wave = lambda t, z: 0.010 * np.sin(6 * t) * np.clip(-z / n, 0, 1)
    d = c.round([0.04, -0.05, -n * 0.6, -n - 0.02], [a * 0.8, a, (a + b) / 2, b], 1.25, wave, lean=(0, -0.10))
    d = np.maximum(d, -(d + 0.014))
    d = np.maximum(d, -(c.z + n - 0.015 + 0.55 * np.clip(-c.y, 0, 1) * 0 + 0.20 * c.y))
    c.add(np.where(c.z > -n * 0.35, c.round([0.05, -n * 0.45], [a * 0.8, (a + b) / 2.1], 1.2), d))
    return c.mesh(name, mat)


def leg(mat, n, a, b, name='leg'):
    c = Clay((-0.13, -0.13, -n - 0.07), (0.13, 0.13, 0.10), 0.009)
    c.add(c.limb((0, 0, 0), (0, 0, -n), a, b))
    c.d = c.d + 0.003 * np.sin(c.z * 80)
    return c.mesh(name, mat)


def boot(mat, plate=None, big=1.0, name='boot'):
    c = Clay((-0.10, -0.25, -0.105), (0.10, 0.13, 0.10), 0.0075)
    c.add(c.ball((0, 0.02, -0.03), (0.056 * big, 0.074 * big, 0.062)))
    c.add(c.ball((0, -0.085, -0.055), (0.056 * big, 0.120 * big, 0.043)), 0.05)
    c.keep(-(c.z + 0.088))
    if plate:
        c.d = c.d + 0.0045 * np.sign(np.sin(c.y * 105)) * (c.y < -0.02)
    return c.mesh(name, mat)


def belt(m, r=0.180, z=0.055, deep=0.80, wide=0.030, buckle='gold'):
    c = Clay((-0.24, -0.24, z - 0.07), (0.24, 0.24, z + 0.07), 0.0065)
    q = c.round([z - 0.07, z + 0.07], [r + 0.012, r], deep)
    c.add(np.maximum(np.abs(q) - 0.011, np.abs(c.z - z) - wide))
    out = [c.mesh('belt', m['strap'])]
    c = Clay((-0.08, -0.24, z - 0.07), (0.08, -0.08, z + 0.07), 0.005)
    y = -r * deep - 0.012
    c.add(c.box((0, y, z), (0.042, 0.013, 0.040), soft=0.008))
    c.cut(c.box((0, y, z), (0.024, 0.03, 0.022), soft=0.004))
    c.add(c.limb((0, y - 0.006, z), (0.03, y - 0.006, z), 0.006))
    return out + [c.mesh('buckle', m[buckle])]


# --- Warrior -------------------------------------------------------------------------------------------------------

def lames(c, r0, r1, z0, z1, n, deep, thick=0.012):
    """Hoops of plate that overlap like tiles."""
    t = np.clip((z0 - c.z) / (z0 - z1), 0, 0.9999)
    k = t * n
    r = r0 + (r1 - r0) * t + 0.017 * (k - np.floor(k))
    q = np.sqrt(c.x ** 2 + (c.y / deep) ** 2)
    d = np.abs(q - r) * 0.86 - thick
    return np.maximum(d, np.maximum(c.z - z0, z1 - c.z))


def pauldron(m, sign, big=1.0):
    turn = euler(0, sign * 26, 0)
    at = (sign * 0.030, 0, 0.020)
    out = []
    c = Clay((-0.27, -0.24, -0.20), (0.27, 0.24, 0.24), 0.0075)
    x, y, z = c.local(at, turn)
    r = np.sqrt(x * x + (y / 1.06) ** 2 + (z / 0.92) ** 2)
    polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
    k = polar / 0.42
    d = np.abs(r - (0.150 * big + 0.017 * (k - np.floor(k)) + 0.006 * np.floor(k))) - 0.010
    c.add(np.maximum(d, (polar - 1.78) * 0.15))
    # A ridge that turns blades away from the neck.
    c.add(np.maximum(np.abs(np.sqrt((x + sign * 0.075) ** 2 * 1.0 + (z * 1.0) ** 2 + (y / 1.05) ** 2) - 0.158 * big) - 0.030, np.abs(x + sign * 0.055) - 0.010), 0.006)
    out.append(c.mesh('pauldron', m['plate']))
    c = Clay((-0.27, -0.24, -0.20), (0.27, 0.24, 0.24), 0.0068)
    x, y, z = c.local(at, turn)
    r = np.sqrt(x * x + (y / 1.06) ** 2 + (z / 0.92) ** 2)
    polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
    for p, q in ((1.72, 0.036), (0.84, 0.026)):
        c.add(np.sqrt((r - 0.150 * big - q) ** 2 + ((polar - p) * 0.17) ** 2) - (0.0125 if p > 1 else 0.0085))
    for i in range(5):
        a = -PI / 2 + (i - 2) * 0.52 + (0 if sign > 0 else PI) + PI / 2 * 0
        px, py, pz = math.sin(1.32) * math.cos(a), math.sin(1.32) * math.sin(a), math.cos(1.32)
        c.add(np.sqrt((x - px * (0.150 * big + 0.034)) ** 2 + (y - py * (0.150 * big + 0.044)) ** 2 + (z - pz * (0.150 * big + 0.022)) ** 2) - 0.014)
    out.append(c.mesh('trim', m['gold']))
    return out


def helm(m):
    c = Clay((-0.17, -0.20, -0.07), (0.17, 0.17, 0.36), 0.0062)
    q = lambda: c.round([-0.05, 0.05, 0.17, 0.235, 0.290, 0.325], [0.124, 0.116, 0.121, 0.104, 0.062, 0.004], 1.14)
    c.add(q())
    # The face is a keel: two flat plates that meet in front.
    c.keep((np.abs(c.x) * 0.52 - c.y * 0.86) - 0.121, 0.012)
    c.add(np.maximum(np.maximum(np.abs(np.abs(c.x) * 0.52 - c.y * 0.86 - 0.121) - 0.007, np.abs(c.x) - 0.016), np.abs(c.z - 0.10) - 0.145), 0.006)
    slit = np.maximum(np.abs(c.z - 0.150 + np.abs(c.x) * 0.10) - 0.0105, np.maximum(np.abs(np.abs(c.x) - 0.050) - 0.036, c.y + 0.03))
    c.cut(slit)
    for i in range(3):
        for s in (-1, 1):
            c.cut(np.maximum(c.box((s * (0.026 + i * 0.021), -0.12, 0.050 - i * 0.006), (0.0042, 0.08, 0.036), soft=0.003), c.y + 0.03))
    # A low comb from front to back.
    c.add(c.string([(0, -0.105, 0.225), (0, -0.04, 0.300), (0, 0.05, 0.312), (0, 0.125, 0.215)], [0.007, 0.013, 0.013, 0.008]), 0.010)
    steel = c.mesh('helm', m['plate2'])
    c = Clay((-0.05, -0.12, 0.02), (0.05, 0.30, 0.44), 0.0062)
    c.add(c.string([(0, -0.075, 0.315), (0, 0.02, 0.352), (0, 0.115, 0.315), (0, 0.185, 0.215), (0, 0.215, 0.090)], [0.012, 0.030, 0.036, 0.030, 0.012]))
    c.d = c.d + 0.006 * np.sin(np.arctan2(c.z - 0.10, c.y) * 46)
    c.rough(0.006, 0.03, 4)
    crest = c.mesh('crest', m['red'])
    c = Clay((-0.17, -0.20, -0.07), (0.17, 0.17, 0.36), 0.0060)
    c.d = q() - 0.007
    c.keep((np.abs(c.x) * 0.52 - c.y * 0.86) - 0.128)
    band = np.minimum(np.abs(c.z - 0.186) - 0.0115, np.abs(c.z + 0.040) - 0.012)
    c.keep(band)
    trim = c.mesh('band', m['gold'])
    return [steel, trim, crest, shade(m['void'], 1.12)]


def cuirass(m):
    c = Clay((-0.29, -0.25, -0.12), (0.29, 0.24, 0.42), 0.008)
    c.add(c.round([-0.10, -0.02, 0.14, 0.25, 0.33, 0.385], [0.172, 0.176, 0.225, 0.226, 0.160, 0.100], 0.76))
    c.keep((np.abs(c.x) * 0.30 - c.y * 0.955) - 0.168, 0.03)
    for s in (-1, 1):
        c.add(c.ball((s * 0.195, 0, 0.265), (0.085, 0.10, 0.085)), 0.05)
        # Grooves that run from the waist up over the breast.
        c.cut(np.maximum(np.abs(np.abs(c.x) - 0.060 - 0.30 * (c.z - 0.02)) - 0.0045, np.maximum(c.y, -(c.y + 0.4))) + np.clip(0.06 - c.z, 0, 1) + np.clip(c.z - 0.235, 0, 1), 0.006)
    front = c.mesh('cuirass', m['plate'])
    c = Clay((-0.29, -0.27, -0.12), (0.29, 0.24, 0.42), 0.0068)
    d = c.round([-0.10, -0.02, 0.14, 0.25, 0.33, 0.385], [0.172, 0.176, 0.225, 0.226, 0.160, 0.100], 0.76)
    d = np.maximum(d, (np.abs(c.x) * 0.30 - c.y * 0.955) - 0.168)
    c.add(np.maximum(np.abs(d) - 0.0095, np.minimum(np.abs(c.z + 0.066) - 0.014, np.abs(c.z - 0.318 + 0.10 * np.abs(c.x)) - 0.012)))
    # The sign of the company: a small flame.
    y = -0.178
    c.add(np.maximum(np.minimum(c.ball((0, y, 0.150), (0.030, 0.03, 0.034)), c.limb((0, y, 0.165), (0.006, y, 0.222), 0.021, 0.002)), np.abs(d) - 0.012))
    return [front, c.mesh('rims', m['gold'])]


def collar(mat, r=0.150, fat=0.058, seed=5):
    """Fur."""
    c = Clay((-0.30, -0.27, -0.14), (0.30, 0.27, 0.13), 0.0078)
    x, y, z = c.local((0, 0.012, -0.030), euler(-14, 0, 0))
    c.add(np.sqrt((np.sqrt(x * x + (y / 0.86) ** 2) - r) ** 2 + (z * 0.82) ** 2) - fat)
    c.rough(0.026, 0.050, seed, 3)
    return c.mesh('fur', mat)


def maul(m):
    top = 0.80
    c = Clay((-0.31, -0.21, top - 0.21), (0.31, 0.21, top + 0.21), 0.0078)
    head = lambda grow=0.0: np.maximum(c.box((0, 0, top), (0.255 + grow, 0.150 + grow, 0.150 + grow), soft=0.02),
                                       np.maximum((np.abs(c.y) + np.abs(c.z - top)) * 0.7071 - 0.170 - grow, (np.abs(c.x) + np.abs(c.z - top)) * 0.7071 - 0.250 - grow))
    c.add(head())
    # Faces of the hammer stand out, the middle is drawn in.
    c.cut(np.maximum(np.abs(c.x) - 0.120, -(np.maximum(np.abs(c.y), np.abs(c.z - top)) - 0.128)), 0.02)
    crack = np.abs(np.sin(c.x * 15 + 2.2 * np.sin(c.z * 13) + 1.3 * np.sin(c.y * 17)) / 17)
    vein = np.minimum(crack, np.abs(np.sin(c.z * 14 + 1.9 * np.sin(c.x * 11 + 1.0) + c.y * 7) / 17))
    c.cut(np.maximum(vein - 0.0105, -(head() + 0.050)), 0.004)
    stone = c.mesh('head', m['black'])
    c = Clay((-0.28, -0.18, top - 0.18), (0.28, 0.18, top + 0.18), 0.010)
    c.add(np.maximum(head(-0.017), -(np.maximum(np.abs(c.x) - 0.128, -(np.maximum(np.abs(c.y), np.abs(c.z - top)) - 0.108)))))
    hot = c.mesh('hot', m['ember'])
    c = Clay((-0.30, -0.19, top - 0.19), (0.30, 0.19, top + 0.24), 0.0072)
    for s in (-1, 1):
        c.add(np.maximum(np.abs(head(0.006)) - 0.008, np.abs(c.x - s * 0.205) - 0.017))
    c.add(c.limb((0, 0, top + 0.13), (0, 0, top + 0.215), 0.028, 0.006))
    c.add(c.tube((0, 0, top - 0.15), 0.036, 0.035))
    iron = c.mesh('bands', m['oldgold'])
    c = Clay((-0.05, -0.05, -0.62), (0.05, 0.05, top - 0.10), 0.0068)
    c.add(c.limb((0, 0, -0.58), (0, 0, top - 0.12), 0.0205, 0.0215))
    c.d = c.d - 0.0035 * np.clip(np.sin(c.z * 130 + np.arctan2(c.y, c.x)), 0, 1) * ((c.z > -0.42) & (c.z < 0.12))
    c.add(c.ball((0, 0, -0.585), 0.032))
    return [stone, hot, iron, c.mesh('shaft', m['strap'])]


def warrior(m):
    c = Clay((-0.30, -0.30, -0.36), (0.30, 0.30, 0.14), 0.0085)
    c.add(lames(c, 0.172, 0.262, 0.11, -0.22, 4, 0.84))
    c.cut(np.maximum(np.abs(c.x) - 0.070 - 0.10 * np.clip(-c.z, 0, 1), np.maximum(c.y, c.z + 0.02)), 0.01)
    p = {
        'chest': [torso(m['coal'], 0.19), *cuirass(m)],
        'head': helm(m),
        'hips': [c.mesh('fauld', m['plate']), *belt(m, 0.186, 0.090, 0.82)],
        'cloak': [cloak(m['red'], 1.20, 0.225, 1.62, 3, 0.24, 0.13), collar(m['strap'], 0.165, 0.060)],
        'weapon': maul(m),
    }
    # A cloth in front, between the plates of the skirt.
    c = Clay((-0.14, -0.34, -0.62), (0.14, -0.08, 0.06), 0.008)
    y = -0.172 + 0.17 * c.z + 0.012 * np.sin(c.x * 42) * np.clip(-c.z * 2, 0, 1)
    c.add(np.maximum(np.abs(c.y - y) - 0.007, np.maximum(np.abs(c.x) - 0.098 - 0.03 * np.clip(-c.z, 0, 1), -(c.z + 0.54 + 0.035 * np.sin(c.x * 60) - 0.35 * np.abs(c.x)))))
    p['robe'] = [c.mesh('tabard', m['red'])]
    upper = Clay((-0.11, -0.11, -0.36), (0.11, 0.11, 0.09), 0.0078)
    upper.add(upper.limb((0, 0, 0), (0, 0, -0.26), 0.070, 0.058))
    upper.d = upper.d + 0.0055 * np.sign(np.sin(upper.z * 70))
    upper = upper.mesh('upper', m['plate'])
    c = Clay((-0.13, -0.13, -0.33), (0.13, 0.13, 0.11), 0.0075)
    c.add(c.limb((0, 0, -0.03), (0, 0, -0.24), 0.064, 0.046))
    c.add(np.maximum(np.abs(c.round([-0.07, -0.28], [0.060, 0.076]) + 0.006) - 0.009, np.abs(c.z + 0.225) - 0.050), 0.012)
    c.add(c.ball((0, 0.012, 0.0), (0.072, 0.080, 0.064)), 0.01)
    c.add(c.ball((0, 0.075, 0.0), (0.034, 0.045, 0.030)), 0.02)
    fore = c.mesh('fore', m['plate2'])
    glove = fist(m['plate'], 1.36, 'glove')
    c = Clay((-0.14, -0.15, -0.50), (0.14, 0.14, 0.10), 0.0085)
    c.add(c.limb((0, 0, 0), (0, 0, -0.42), 0.098, 0.074))
    c.add(np.maximum(c.limb((0, -0.012, -0.05), (0, -0.018, -0.38), 0.106, 0.082), -(np.abs(c.z + 0.20) * 0 + 0.004 - c.y * 0)), 0.01)
    c.d = c.d + 0.004 * np.sign(np.sin(c.z * 42))
    thigh = c.mesh('cuisse', m['plate'])
    c = Clay((-0.13, -0.17, -0.49), (0.13, 0.15, 0.13), 0.0082)
    c.add(c.string([(0, 0, 0), (0, 0.016, -0.16), (0, 0, -0.42)], [0.068, 0.078, 0.056]))
    c.keep((np.abs(c.x) * 0.55 - c.y * 0.83) - 0.066, 0.02)
    c.add(c.ball((0, -0.020, 0.012), (0.082, 0.086, 0.080)), 0.008)
    c.add(c.limb((0, -0.09, 0.012), (0, -0.128, 0.022), 0.030, 0.004), 0.02)
    shin = c.mesh('greave', m['plate2'])
    c = Clay((-0.13, -0.15, -0.06), (0.13, 0.13, 0.12), 0.007)
    q = c.ball((0, -0.020, 0.012), (0.088, 0.092, 0.086))
    c.add(np.maximum(np.abs(q) - 0.006, np.abs(c.z + 0.035) - 0.010))
    knee = c.mesh('knee', m['gold'])
    sole = boot(m['plate'], True, 1.18)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'pad_{s}'] = pauldron(m, sign, 1.12 if s == 'r' else 1.0)
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], [fore], [glove]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin, knee], [sole]
    return p


# --- Warlock -------------------------------------------------------------------------------------------------------

def hat(m):
    c = Clay((-0.33, -0.33, 0.10), (0.33, 0.35, 0.80), 0.0085)
    # The brim hangs in front and at the sides, uneven like old felt.
    q = np.sqrt(c.x ** 2 + (c.y - 0.0) ** 2)
    a = np.arctan2(c.y, c.x)
    brim = 0.205 - 0.62 * np.clip(q - 0.10, 0, 1) ** 1.35 + 0.016 * np.sin(3 * a + 0.6) * q / 0.25 + 0.10 * np.clip(c.y, -1, 0) * (q > 0.1)
    c.add(np.maximum(np.abs(c.z - brim) * 0.86 - 0.0095, q - 0.285 + 0.014 * np.sin(5 * a + 1)))
    c.add(c.string([(0, 0.0, 0.19), (0, 0.010, 0.30), (0.008, 0.040, 0.42), (0.026, 0.100, 0.525), (0.050, 0.190, 0.575), (0.065, 0.275, 0.545)], [0.128, 0.105, 0.075, 0.050, 0.030, 0.010]), 0.035)
    c.d = c.d + 0.0055 * np.sin(c.z * 62 + 2.5 * np.sin(a * 2)) * np.clip((c.z - 0.26) * 6, 0, 1)
    c.cut(c.ball((0, -0.02, 0.06), (0.112, 0.128, 0.14)), 0.01)
    felt = c.mesh('hat', m['plum'])
    c = Clay((-0.17, -0.17, 0.17), (0.17, 0.17, 0.32), 0.0062)
    d = c.limb((0, 0, 0.19), (0, 0.010, 0.30), 0.128, 0.105)
    c.add(np.maximum(np.abs(d) - 0.010, np.abs(c.z - 0.236) - 0.0165))
    c.add(c.box((0.0, -0.122, 0.236), (0.024, 0.014, 0.025), soft=0.006))
    return [felt, c.mesh('ribbon', m['gold'])]


def fire_in_hand(m, big=1.0, seed=2):
    """A small flame that the hand carries."""
    c = Clay((-0.13, -0.13, -0.02), (0.13, 0.13, 0.36), 0.0062)
    b = big
    c.add(c.string([(0, 0, 0.055 * b), (0.008, 0.0, 0.13 * b), (-0.012, 0.006, 0.22 * b), (0.012, 0, 0.32 * b)], [0.052 * b, 0.046 * b, 0.023 * b, 0.002]))
    for i, (x, y, h) in enumerate(((0.05, 0.01, 0.17), (-0.052, -0.012, 0.19), (0.012, -0.050, 0.14), (0.0, 0.052, 0.18))):
        c.add(c.string([(x * 0.5 * b, y * 0.5 * b, 0.05 * b), (x * 1.1 * b, y * 1.1 * b, h * 0.55 * b), (x * 0.8 * b, y * b, h * b)], [0.030 * b, 0.018 * b, 0.0015]), 0.02)
    return [c.mesh('fire', m['flame'])]


def warlock(m):
    sleeve_u, sleeve_f = sleeve(m['plum'], 0.29, 0.068, 0.064), bell(m['plum'])
    hand = fist(m['skin'], 1.05, 'hand')
    inner = robe(m['lining'], 0.96, 0.140, 0.105, 4, torn=0.02, folds=0.7, name='under')
    p = {
        'head': [*hat(m), hood(m['coal'], 0.93), shade(m['void'], 0.96)],
        'chest': [torso(m['plum'], 0.172, 0.74)],
        'robe': [robe(m['plum'], 0.955, 0.160, 0.205, 6, torn=0.05, open_front=0.42, folds=1.3), inner],
        'hips': belt(m, 0.168, 0.075, 0.86, 0.034),
        'cloak': [cape(m['coal'])],
        'fire': fire_in_hand(m),
        'weapon': rod(m),
    }
    # A book on a chain.
    c = Clay((-0.30, -0.14, -0.24), (-0.12, 0.10, 0.08), 0.006)
    turn = euler(0, 10, 6)
    c.add(c.box((-0.205, -0.02, -0.075), (0.038, 0.078, 0.105), turn, 0.008))
    book = c.mesh('book', m['leather'])
    c = Clay((-0.30, -0.14, -0.24), (-0.12, 0.10, 0.08), 0.006)
    c.add(np.maximum(np.abs(c.box((-0.205, -0.02, -0.075), (0.042, 0.082, 0.109), turn, 0.008)) - 0.005, -np.maximum(np.abs(c.y + 0.02) - 0.058, np.abs(c.z + 0.075) - 0.085)))
    p['hips'] += [book, c.mesh('clasps', m['gold'])]
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [sleeve_u], [sleeve_f], [hand]
    return p


def cape(mat, r=0.175, long=0.24, seed=2, name='cape', half=PI, folds=0.7):
    """Covers the shoulders."""
    c = Clay((-0.36, -0.32, -long - 0.10), (0.36, 0.32, 0.09), 0.0085)
    ph = np.random.default_rng(seed).uniform(0, 6.28, 4)
    wave = lambda a, z: folds * np.clip(-z / long, 0, 1) * (0.012 * np.sin(9 * a + ph[0]) + 0.008 * np.sin(17 * a + ph[1]))
    d = c.round([0.07, 0.0, -0.07, -0.13, -long - 0.09], [0.088, 0.118, 0.225, 0.272, 0.300], 0.80, wave)
    a = np.arctan2(c.y, c.x)
    hem = -long + 0.022 * np.sin(5 * a + ph[2]) + 0.018 * np.sin(13 * a + ph[3])
    c.add(np.maximum(np.abs(d) - 0.0095, hem - c.z))
    if half < PI:
        c.keep(back(c, half) * r)
    return c.mesh(name, mat)


def rod(m):
    """A crooked branch that ends in a cage with a coal in it."""
    c = Clay((-0.13, -0.10, -0.98), (0.13, 0.10, 0.66), 0.0078)
    c.add(c.string([(0.01, 0, -0.94), (-0.012, 0.004, -0.55), (0.010, -0.004, -0.10), (-0.006, 0, 0.18), (0.012, 0, 0.36)], [0.015, 0.018, 0.021, 0.020, 0.024]))
    for i in range(4):
        a = i * PI / 2 + 0.5
        x, y = math.cos(a), math.sin(a)
        c.add(c.string([(0.012, 0, 0.35), (0.012 + x * 0.066, y * 0.066, 0.425), (0.012 + x * 0.062, y * 0.062, 0.52), (0.012 + x * 0.018, y * 0.018, 0.61)], [0.014, 0.0125, 0.0105, 0.005]), 0.010)
    c.rough(0.004, 0.05, 7)
    wood = c.mesh('rod', m['wood'])
    c = Clay((-0.06, -0.06, 0.40), (0.08, 0.06, 0.55), 0.006)
    c.add(c.ball((0.012, 0, 0.475), (0.040, 0.040, 0.046)))
    c.rough(0.010, 0.04, 2)
    return [wood, c.mesh('coal', m['flame'])]


# --- Ranger --------------------------------------------------------------------------------------------------------

def bow(m, high=0.86, hot=True, wood='wood'):
    """As tall as its owner. Held in the left hand; +z up, the string towards +y."""
    c = Clay((-0.05, -0.12, -high - 0.05), (0.05, 0.30, high + 0.05), 0.0072)
    pts, rs = [], []
    for i in range(-12, 13):
        t = i / 12
        # Two curves: away from the archer in the middle, and a hook at the ends.
        y = 0.215 * t * t - 0.055 * max(0, abs(t) - 0.80) * 9 * abs(t)
        pts.append((0, y, t * high))
        rs.append(0.0185 - 0.0085 * abs(t))
    c.add(c.string(pts, rs))
    c.add(c.limb((0, 0.0, -0.075), (0, 0.0, 0.075), 0.0235), 0.01)
    limb = c.mesh('bow', m[wood])
    c = Clay((-0.05, -0.06, -high - 0.05), (0.05, 0.30, high + 0.05), 0.0072)
    for s in (-1, 1):
        for t in (0.13, 0.62, 0.93):
            y = 0.215 * t * t - 0.055 * max(0, t - 0.80) * 9 * t
            c.add(c.ball((0, y, s * t * high), (0.0225, 0.0225, 0.018)))
    rings = c.mesh('rings', m['gold' if hot else 'rust'])
    c = Clay((-0.02, 0.10, -high - 0.03), (0.02, 0.24, high + 0.03), 0.004)
    e = pts[-1]
    c.add(c.limb((0, e[1], -high), (0, e[1], high), 0.0036))
    return [limb, rings, c.mesh('string', m['arrow' if hot else 'rag'])]


def arrow(m, long=0.78, hot=True):
    """Lies along z, its point at the top."""
    c = Clay((-0.035, -0.035, -0.03), (0.035, 0.035, long + 0.03), 0.0052)
    c.add(c.limb((0, 0, 0), (0, 0, long - 0.05), 0.0062))
    c.add(c.limb((0, 0, long - 0.09), (0, 0, long), 0.018, 0.001))
    shaft = c.mesh('shaft', m['arrow' if hot else 'wood'])
    c = Clay((-0.045, -0.045, -0.02), (0.045, 0.045, 0.17), 0.0048)
    for k in range(3):
        t = euler(0, 0, 120 * k)
        x, y, z = c.local((0, 0, 0), t)
        c.add(np.maximum(np.maximum(np.abs(x) - 0.0028, np.abs(y - 0.018) - 0.018), np.abs(z - 0.075 + y * 1.2) - 0.055))
    return [shaft, c.mesh('fletch', m['ivory' if hot else 'rag'])]


def quiver(m):
    """On the back, over the right shoulder."""
    turn = euler(12, 24, 0)
    at = (-0.055, 0.170, 0.12)
    c = Clay((-0.34, 0.04, -0.34), (0.20, 0.34, 0.56), 0.0078)
    x, y, z = c.local(at, turn)
    q = np.sqrt(x * x + (y / 0.8) ** 2)
    r = 0.062 + 0.018 * np.clip((z + 0.3) / 0.6, 0, 1)
    c.add(np.maximum(np.maximum(q - r, -(q - r + 0.014) - 9 * (z < 0.24)), np.abs(z) - 0.27))
    case = c.mesh('quiver', m['leather'])
    c = Clay((-0.34, 0.04, -0.34), (0.20, 0.34, 0.56), 0.0070)
    x, y, z = c.local(at, turn)
    q = np.sqrt(x * x + (y / 0.8) ** 2)
    for h in (0.255, -0.02, -0.255):
        c.add(np.maximum(np.abs(q - 0.062 - 0.018 * (h + 0.3) / 0.6) - 0.009, np.abs(z - h) - 0.012))
    trim = c.mesh('hoops', m['oldgold'])
    c = Clay((-0.36, 0.04, 0.18), (0.10, 0.40, 0.64), 0.0062)
    x, y, z = c.local(at, turn)
    for i, (a, b, h) in enumerate(((0.0, 0.0, 0.42), (0.034, 0.012, 0.385), (-0.034, 0.010, 0.395), (0.016, -0.030, 0.37), (-0.018, -0.028, 0.405))):
        k = np.abs(z - h) - 0.055
        c.add(np.maximum(np.minimum(np.maximum(np.abs(x - a) - 0.0035, np.abs(y - b) - 0.019), np.maximum(np.abs(y - b) - 0.0035, np.abs(x - a) - 0.019)), k))
        c.add(np.maximum(np.sqrt((x - a) ** 2 + (y - b) ** 2) - 0.0055, np.abs(z - 0.32) - 0.10))
    return [case, trim, c.mesh('fletchings', m['arrow'])]


def ranger(m):
    c = Clay((-0.25, -0.21, -0.12), (0.25, 0.21, 0.36), 0.0078)
    c.add(c.round([-0.10, -0.02, 0.15, 0.26, 0.33], [0.158, 0.152, 0.190, 0.190, 0.130], 0.72))
    seams = np.abs(np.sin(c.z * 38 + 5 * np.abs(c.x))) / 38
    c.cut(np.maximum(seams - 0.0022, -(np.abs(c.x) - 0.012)), 0.004)
    vest = c.mesh('vest', m['leather'])
    c = Clay((-0.25, -0.22, -0.12), (0.25, 0.21, 0.38), 0.0068)
    d = c.round([-0.10, -0.02, 0.15, 0.26, 0.33], [0.158, 0.152, 0.190, 0.190, 0.130], 0.72)
    c.add(np.maximum(np.abs(d - 0.006) - 0.008, np.abs((c.x * 0.80 + c.z * 0.60) - 0.10) - 0.020))
    strap = c.mesh('strap', m['strap'])
    p = {
        'head': [hood(m['moss'], 1.0), mask(m), shade(m['void'], 0.98)],
        'chest': [torso(m['moss2'], 0.166, 0.70), vest, strap, *quiver(m)],
        'robe': [robe(m['moss2'], 0.46, 0.155, 0.085, 9, torn=0.05, open_front=0.75, name='skirt', folds=1.1)],
        'hips': belt(m, 0.160, 0.075, 0.80, 0.028),
        'cloak': [cloak(m['moss'], 0.80, 0.175, 1.70, 12, 0.17, 0.12, step=0.0085), cape(m['moss'], 0.16, 0.15, 5, folds=0.9)],
        'bow': bow(m), 'shaft': arrow(m),
    }
    upper, glove = sleeve(m['moss2'], 0.29, 0.054, 0.046), fist(m['strap'], 1.05, 'glove')
    c = Clay((-0.10, -0.10, -0.31), (0.10, 0.10, 0.07), 0.0068)
    c.add(c.limb((0, 0, 0), (0, 0, -0.25), 0.046, 0.037))
    c.add(np.maximum(c.limb((0, 0, -0.06), (0, 0, -0.24), 0.055, 0.045), np.maximum(c.z + 0.07, -(c.z + 0.225))))
    for z in (-0.09, -0.15, -0.21):
        c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + c.y ** 2) - 0.053 - 0.05 * (z + 0.15)) - 0.006, np.abs(c.z - z) - 0.007))
    bracer = c.mesh('bracer', m['leather'])
    thigh, shin, sole = leg(m['coal'], 0.455, 0.078, 0.057), high_boot(m), boot(m['leather'])
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], [bracer], [glove]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
    return p


def mask(m):
    c = Clay((-0.10, -0.13, 0.0), (0.10, 0.06, 0.16), 0.006)
    c.add(c.ball((0, -0.015, 0.075), (0.078, 0.092, 0.088)))
    c.keep(np.maximum(c.z - 0.098 + 0.10 * np.abs(c.x), 0.0 - c.z))
    return c.mesh('mask', m['leather'])


def high_boot(m):
    c = Clay((-0.11, -0.12, -0.47), (0.11, 0.12, 0.08), 0.0075)
    c.add(c.string([(0, 0, 0), (0, 0.016, -0.17), (0, 0, -0.40)], [0.057, 0.063, 0.048]))
    c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + c.y ** 2) - 0.071) - 0.010, np.abs(c.z + 0.045) - 0.032), 0.012)
    c.d = c.d + 0.003 * np.sin(c.z * 75 + 1.5 * np.sin(np.arctan2(c.y, c.x))) * np.exp(-((c.z + 0.33) / 0.09) ** 2)
    return c.mesh('boot-leg', m['leather'])


# --- Cleric --------------------------------------------------------------------------------------------------------

def staff(m):
    """Ends in a ring of light with rays."""
    c = Clay((-0.04, -0.04, -1.02), (0.04, 0.04, 0.52), 0.0068)
    c.add(c.limb((0, 0, -0.98), (0, 0, 0.48), 0.0165, 0.0175))
    for z in (0.40, 0.18, -0.12, -0.90):
        c.add(c.ball((0, 0, z), (0.027, 0.027, 0.020)), 0.006)
    pole = c.mesh('pole', m['oldgold'])
    z0 = 0.685
    c = Clay((-0.27, -0.045, 0.42), (0.27, 0.045, 0.98), 0.0068)
    turn = euler(90, 0, 0)
    c.add(c.ring((0, 0, z0), 0.170, 0.0165, turn))
    c.add(c.limb((0, 0, 0.45), (0, 0, z0 - 0.165), 0.024, 0.020), 0.015)
    # Seven rays, only on the upper half: a sun that is rising.
    for i in range(7):
        a = PI * (i + 0.5) / 7
        x, z = math.cos(a), math.sin(a)
        r = 0.262 if i % 2 else 0.228
        c.add(c.limb((x * 0.17, 0, z0 + z * 0.17), (x * r, 0, z0 + z * r), 0.0145, 0.003), 0.006)
    ring = c.mesh('ring', m['gold'])
    c = Clay((-0.16, -0.03, z0 - 0.16), (0.16, 0.03, z0 + 0.16), 0.006)
    c.add(c.ring((0, 0, z0), 0.133, 0.0105, turn))
    c.add(c.string([(0, 0, z0 - 0.052), (0.006, 0, z0 + 0.0), (-0.006, 0, z0 + 0.092)], [0.034, 0.030, 0.002]))
    c.add(c.string([(0.018, 0, z0 - 0.045), (0.046, 0, z0 - 0.005), (0.036, 0, z0 + 0.045)], [0.020, 0.014, 0.001]), 0.012)
    c.add(c.string([(-0.018, 0, z0 - 0.045), (-0.044, 0, z0 - 0.012), (-0.040, 0, z0 + 0.030)], [0.020, 0.013, 0.001]), 0.012)
    return [pole, ring, c.mesh('light', m['holy'])]


def stole(m):
    """A band that hangs over both shoulders down the front."""
    c = Clay((-0.20, -0.40, -0.80), (0.20, -0.04, 0.10), 0.0082)
    y = -np.interp(c.z, [-0.80, -0.35, 0.0, 0.10], [0.318, 0.245, 0.168, 0.158]).astype(f32) + 0.24 * c.x * c.x * 4
    c.add(np.maximum(np.maximum(np.abs(c.y - y) - 0.008, np.abs(np.abs(c.x) - 0.068) - 0.036), -(c.z + 0.74 - 0.4 * np.abs(np.abs(c.x) - 0.068))))
    band = c.mesh('stole', m['red'])
    c = Clay((-0.20, -0.41, -0.80), (0.20, -0.04, 0.10), 0.0068)
    y = y0 = -np.interp(c.z, [-0.80, -0.35, 0.0, 0.10], [0.318, 0.245, 0.168, 0.158]).astype(f32) + 0.24 * c.x * c.x * 4 - 0.006
    k = np.abs(np.abs(c.x) - 0.068)
    line = np.minimum(np.abs(k - 0.034) - 0.0045, np.abs(k + np.abs(c.z + 0.60) - 0.022) * 0.7 - 0.005)
    line = np.minimum(line, np.maximum(np.abs(c.z + 0.68) - 0.006, k - 0.034))
    c.add(np.maximum(np.maximum(np.abs(c.y - y0) - 0.009, line), np.maximum(-(c.z + 0.735 - 0.4 * k), k - 0.04)))
    return [band, c.mesh('braid', m['gold'])]


def cleric(m):
    c = Clay((-0.27, -0.23, -0.12), (0.27, 0.22, 0.40), 0.0078)
    c.add(c.round([-0.10, -0.02, 0.14, 0.25, 0.33], [0.166, 0.166, 0.205, 0.206, 0.140], 0.74))
    c.keep((np.abs(c.x) * 0.22 - c.y * 0.975) - 0.150, 0.04)
    breast = c.mesh('breast', m['steel'])
    c = Clay((-0.27, -0.24, -0.12), (0.27, 0.22, 0.40), 0.0065)
    d = np.maximum(c.round([-0.10, -0.02, 0.14, 0.25, 0.33], [0.166, 0.166, 0.205, 0.206, 0.140], 0.74), (np.abs(c.x) * 0.22 - c.y * 0.975) - 0.150)
    sun = np.abs(np.sqrt(c.x ** 2 + (c.z - 0.165) ** 2) - 0.047) - 0.0055
    c.add(np.maximum(np.abs(d) - 0.0085, np.minimum(np.minimum(sun, np.sqrt(c.x ** 2 + (c.z - 0.165) ** 2) - 0.017) + 9 * (c.y > 0), np.abs(c.z + 0.055) - 0.013)))
    gilt = c.mesh('sun', m['gold'])
    p = {
        'head': [hood(m['ivory'], 1.02), circlet(m), shade(m['void'], 1.0)],
        'chest': [torso(m['grey'], 0.176, 0.72), breast, gilt],
        'robe': [robe(m['ivory'], 0.955, 0.165, 0.175, 14, torn=0.012, folds=1.25), *stole(m)],
        'hips': belt(m, 0.172, 0.080, 0.86, 0.026),
        'cloak': [cape(m['ivory'], 0.19, 0.20, 8, folds=0.8), trim_cape(m)],
        'weapon': staff(m),
    }
    up, fore = sleeve(m['grey'], 0.29, 0.066, 0.060), bell(m['ivory'], b=0.115)
    hand = fist(m['strap'], 1.10, 'glove')
    pads = []
    for sign in (-1, 1):
        c = Clay((-0.20, -0.19, -0.16), (0.20, 0.19, 0.18), 0.0072)
        x, y, z = c.local((sign * 0.022, 0, 0.018), euler(0, sign * 30, 0))
        r = np.sqrt(x * x + y * y + (z / 0.86) ** 2)
        polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
        k = polar / 0.55
        c.add(np.maximum(np.abs(r - 0.122 - 0.013 * (k - np.floor(k))) - 0.009, (polar - 1.42) * 0.13))
        a = c.mesh('pad', m['steel'])
        c = Clay((-0.20, -0.19, -0.16), (0.20, 0.19, 0.18), 0.0062)
        x, y, z = c.local((sign * 0.022, 0, 0.018), euler(0, sign * 30, 0))
        r = np.sqrt(x * x + y * y + (z / 0.86) ** 2)
        polar = np.arccos(np.clip(z / np.maximum(r, 1e-4), -1, 1))
        c.add(np.sqrt((r - 0.134) ** 2 + ((polar - 1.40) * 0.13) ** 2) - 0.0105)
        pads.append([a, c.mesh('padrim', m['gold'])])
    for s, q in (('r', pads[0]), ('l', pads[1])):
        p[f'pad_{s}'] = q
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [up], [fore], [hand]
    return p


def circlet(m):
    c = Clay((-0.18, -0.20, 0.13), (0.18, 0.20, 0.26), 0.0062)
    d = c.ball((0, 0.018, 0.135), (0.137, 0.156, 0.163))
    c.add(np.maximum(np.abs(d) - 0.0085, np.abs(c.z - 0.195 - 0.12 * c.y) - 0.0105))
    c.add(c.ball((0, -0.128, 0.186), (0.018, 0.014, 0.022)), 0.004)
    return c.mesh('circlet', m['gold'])


def trim_cape(m):
    c = Clay((-0.36, -0.32, -0.30), (0.36, 0.32, -0.10), 0.0078)
    ph = np.random.default_rng(8).uniform(0, 6.28, 4)
    wave = lambda a, z: 0.8 * np.clip(-z / 0.20, 0, 1) * (0.012 * np.sin(9 * a + ph[0]) + 0.008 * np.sin(17 * a + ph[1]))
    d = c.round([0.07, 0.0, -0.07, -0.13, -0.29], [0.088, 0.118, 0.225, 0.272, 0.300], 0.80, wave)
    a = np.arctan2(c.y, c.x)
    hem = -0.20 + 0.022 * np.sin(5 * a + ph[2]) + 0.018 * np.sin(13 * a + ph[3])
    c.add(np.maximum(np.abs(d) - 0.0125, np.abs(c.z - hem - 0.012) - 0.011))
    return c.mesh('capetrim', m['gold'])
