"""Three more of the common dead: one that is swollen, one from the water and one of stone. Every function gives {joint: [mesh, ...]}."""
import math

import numpy as np

from dead import claw, rag
from sculpt import Clay, euler, f32, gathered, put

PI = math.pi


# --- Husk: swollen, and something in it still glows ----------------------------------------------------------------------

def husk(m):
    skin, bone = m['flesh'], m['oldbone']
    c = Clay((-0.40, -0.44, -0.30), (0.40, 0.38, 0.52), 0.0092)
    c.add(c.ball((0, 0.030, 0.185), (0.250, 0.195, 0.215)))
    c.add(c.ball((0.030, 0.135, 0.285), (0.225, 0.160, 0.175)), 0.08)
    # The belly has grown for a long time.
    c.add(c.ball((0.010, -0.095, 0.000), (0.262, 0.262, 0.235)), 0.07)
    for s in (-1, 1):
        c.add(c.ball((s * 0.250, 0.030, 0.285), (0.105, 0.112, 0.108)), 0.07)
        c.add(c.ball((s * 0.120, -0.120, 0.235), (0.095, 0.055, 0.060)), 0.05)
    c.rough(0.010, 0.13, 5)
    whole = c.d.copy()
    # It has burst, from under the breast down to the navel.
    hole = np.minimum(c.ball((0.030, -0.330, 0.085), (0.120, 0.170, 0.110), euler(0, 14, 0)), c.ball((-0.020, -0.350, -0.055), (0.085, 0.140, 0.095)))
    hole = hole + 0.016 * np.sin(c.x * 64 + 2) * np.sin(c.z * 58)
    c.cut(np.maximum(hole, -(whole + 0.115)), 0.014)
    boils = [(0.165, 0.200, 0.375, 0.040), (-0.105, 0.265, 0.300, 0.047), (0.075, 0.292, 0.215, 0.034), (-0.215, 0.080, 0.345, 0.036), (0.235, -0.130, 0.040, 0.030), (0.020, 0.195, 0.430, 0.030)]
    for x, y, z, r in boils:
        c.add(np.maximum(c.ball((x, y, z), r * 1.35), -c.ball((x * 1.10, y * 1.10, z * 1.06), r * 0.86)), 0.016)
    for x, y, z, r in ((-0.10, 0.205, 0.10, 0.026), (-0.245, -0.09, 0.05, 0.026), (0.19, -0.20, -0.10, 0.024), (0.10, 0.225, 0.08, 0.022)):
        c.add(c.ball((x, y, z), r), 0.014)
    body = c.mesh('body', skin)
    c = Clay((-0.32, -0.34, -0.20), (0.34, 0.36, 0.50), 0.0082)
    c.add(c.ball((0.005, -0.085, 0.030), (0.185, 0.182, 0.190)))
    for x, y, z, r in boils:
        c.add(c.ball((x * 1.04, y * 1.04, z * 1.02), r * 0.94))
    c.rough(0.010, 0.05, 8)
    light = c.mesh('rot', m['bile'], fine=0.8)
    c = Clay((-0.32, -0.42, -0.08), (0.34, 0.10, 0.36), 0.0070)
    for i, z in enumerate((0.000, 0.055, 0.110, 0.165)):
        for s in (-1, 1):
            # Broken off in the middle, and bent out of the way.
            stop = 0.16 + 0.13 * ((i * 2 + (s > 0)) % 3) / 2
            pts = []
            for k in range(8):
                a = 1.12 + (stop - 1.12) * k / 7
                out = 0.014 * max(0, k - 4)
                pts.append((s * math.sin(a) * (0.262 + out * 0.3) + 0.010, -0.080 - math.cos(a) * (0.232 + out - 0.012 * abs(i - 1)), z + 0.060 - 0.050 * k / 7 + 0.010 * s))
            c.add(c.string(pts, [0.0175, 0.0170, 0.0165, 0.0160, 0.0155, 0.0145, 0.0115, 0.0035]))
    ribs = c.mesh('ribs', bone, fine=1.3)
    c = Clay((-0.20, 0.05, 0.10), (0.24, 0.42, 0.56), 0.0072)
    for x, y, z, n, a in ((0.02, 0.215, 0.360, 0.13, 0.1), (-0.06, 0.245, 0.270, 0.11, -0.4), (0.085, 0.235, 0.255, 0.10, 0.5), (0.01, 0.262, 0.170, 0.085, 0.0)):
        c.add(c.string([(x, y - 0.03, z), (x + a * n * 0.4, y + n * 0.55, z + n * 0.45), (x + a * n * 0.6, y + n * 0.80, z + n * 1.0)], [0.022, 0.014, 0.002]), 0.01)
    spurs = c.mesh('spurs', bone)

    c = Clay((-0.18, -0.22, -0.13), (0.18, 0.24, 0.33), 0.0066)
    c.add(c.ball((0, 0.020, 0.150), (0.096, 0.112, 0.102)))
    c.add(c.ball((0, -0.045, 0.085), (0.078, 0.072, 0.072)), 0.04)
    c.add(c.ball((0, 0.085, 0.010), (0.140, 0.120, 0.100)), 0.06)
    c.add(c.string([(-0.066, -0.030, 0.030), (0.0, -0.105, -0.018), (0.066, -0.030, 0.030)], [0.036, 0.034, 0.036]), 0.03)
    for s in (-1, 1):
        c.add(c.limb((s * 0.012, -0.095, 0.158), (s * 0.072, -0.060, 0.150), 0.019, 0.016), 0.02)
        c.cut(c.ball((s * 0.037, -0.112, 0.128), (0.023, 0.034, 0.018), euler(0, s * 16, 0)), 0.010)
    c.add(c.string([(-0.050, -0.045, 0.010), (0.012, -0.112, -0.048), (0.060, -0.045, 0.006)], [0.028, 0.026, 0.028]), 0.025)
    c.cut(c.ball((0.008, -0.122, 0.018), (0.052, 0.062, 0.050), euler(0, 12, 0)), 0.010)
    c.add(c.ball((0.045, -0.092, 0.140), (0.036, 0.030, 0.032)), 0.014)
    c.cut(c.ball((0, -0.128, 0.088), (0.013, 0.022, 0.016)), 0.006)
    c.rough(0.006, 0.06, 9)
    head = c.mesh('head', skin, fine=1.5)
    c = Clay((-0.08, -0.14, -0.03), (0.08, 0.0, 0.18), 0.0046)
    c.add(c.ball((-0.037, -0.089, 0.127), 0.0135))
    c.add(c.ball((0.047, -0.112, 0.146), 0.0165))
    c.add(c.ball((0.008, -0.052, 0.020), (0.036, 0.030, 0.036)))
    sick = c.mesh('eyes', m['bile'])
    c = Clay((-0.07, -0.15, -0.05), (0.07, -0.03, 0.09), 0.0044)
    for i in range(6):
        x = -0.034 + i * 0.0135 + 0.003 * (i % 2)
        c.add(c.limb((x, -0.088 + 6 * x * x, -0.022), (x, -0.096 + 6 * x * x, 0.012 - 0.006 * (i % 3)), 0.0056, 0.0030))
        if i % 3:
            c.add(c.limb((x, -0.086 + 6 * x * x, 0.068), (x, -0.096 + 6 * x * x, 0.040), 0.0060, 0.0028))
    teeth = c.mesh('teeth', bone)

    c = Clay((-0.33, -0.33, -0.22), (0.33, 0.31, 0.25), 0.0090)
    c.add(c.ball((0, -0.050, 0.050), (0.225, 0.200, 0.180)))
    for s in (-1, 1):
        c.add(c.ball((s * 0.110, 0.030, -0.020), (0.112, 0.110, 0.118)), 0.07)
    c.rough(0.009, 0.12, 12)
    belly = c.mesh('belly', skin)
    c = Clay((-0.34, -0.36, -0.06), (0.34, 0.32, 0.14), 0.0072)
    x, y, z = c.local((0, -0.030, 0.012), euler(-7, 4, 0))
    a = np.arctan2(y, x)
    for off in (0.0, 0.030):
        c.add(np.sqrt((np.sqrt((x / 1.06) ** 2 + (y / 1.02) ** 2) - 0.232 - 0.006 * np.sin(5 * a)) ** 2 + (z - off) ** 2) - 0.0165 - 0.0028 * np.sin(a * 44 + z * 160))
    c.add(c.string([(0.10, -0.255, 0.0), (0.115, -0.270, -0.10), (0.10, -0.262, -0.20)], [0.018, 0.0155, 0.018]), 0.008)
    rope = c.mesh('rope', m['strap'])

    p = {'chest': [body, light, ribs, spurs], 'head': [head, sick, teeth], 'hips': [belly, rope],
         'robe': [rag(m['rag'], 0.50, 0.246, 21, torn=0.17, deep=0.94)],
         'cloak': [shawl(m)]}
    c = Clay((-0.15, -0.15, -0.36), (0.15, 0.15, 0.13), 0.0082)
    c.add(c.limb((0, 0, 0), (0, 0, -0.29), 0.092, 0.080))
    c.add(c.ball((0.010, 0.022, -0.13), (0.085, 0.100, 0.115)), 0.04)
    c.rough(0.009, 0.10, 15)
    upper = c.mesh('upper', skin)
    c = Clay((-0.17, -0.17, -0.38), (0.17, 0.17, 0.12), 0.0082)
    c.add(c.string([(0, 0, 0), (0, 0.010, -0.13), (0, 0, -0.30)], [0.080, 0.112, 0.074]))
    for x, y, z, r in ((0.082, -0.050, -0.10, 0.032), (-0.075, 0.060, -0.17, 0.028), (0.03, 0.108, -0.09, 0.026)):
        c.add(c.ball((x, y, z), r), 0.014)
    c.rough(0.009, 0.09, 17)
    fore = c.mesh('fore', skin)
    c = Clay((-0.13, -0.13, -0.32), (0.13, 0.13, -0.18), 0.0066)
    q = np.sqrt(c.x ** 2 + c.y ** 2)
    c.add(np.maximum(np.abs(q - 0.094) - 0.013, np.abs(c.z + 0.245) - 0.026))
    c.add(c.ring((0, -0.112, -0.245), 0.024, 0.0075, euler(0, 90, 0)))
    iron = c.mesh('shackle', m['rust'])
    c = Clay((-0.13, -0.16, -0.26), (0.13, 0.12, 0.07), 0.0072)
    c.add(c.ball((0, 0, -0.025), (0.070, 0.044, 0.066)))
    for i in range(4):
        x = -0.054 + i * 0.036
        c.add(c.string([(x, -0.005, -0.055), (x * 1.18, 0.004, -0.115), (x * 1.20, -0.028, -0.165), (x * 1.15, -0.070, -0.185)], [0.026, 0.0235, 0.0205, 0.0125]), 0.008)
    c.add(c.string([(0.055, -0.010, -0.02), (0.098, -0.036, -0.060), (0.092, -0.080, -0.095)], [0.026, 0.0225, 0.014]), 0.01)
    c.rough(0.004, 0.05, 19)
    hand = c.mesh('hand', skin)
    c = Clay((-0.16, -0.16, -0.53), (0.16, 0.16, 0.13), 0.0090)
    c.add(c.limb((0, 0, 0), (0, 0, -0.44), 0.124, 0.088))
    c.rough(0.009, 0.11, 21)
    thigh = c.mesh('thigh', skin)
    c = Clay((-0.14, -0.14, -0.52), (0.14, 0.15, 0.11), 0.0085)
    c.add(c.string([(0, 0, 0), (0, 0.022, -0.17), (0, 0, -0.43)], [0.086, 0.098, 0.066]))
    c.rough(0.008, 0.09, 23)
    shin = c.mesh('shin', skin)
    c = Clay((-0.12, -0.26, -0.11), (0.12, 0.13, 0.11), 0.0078)
    c.add(c.ball((0, 0.020, -0.025), (0.074, 0.086, 0.070)))
    c.add(c.ball((0, -0.090, -0.055), (0.080, 0.110, 0.044)), 0.05)
    for i in range(4):
        c.add(c.ball((-0.052 + i * 0.034, -0.185 + 0.012 * abs(i - 1), -0.066), (0.021, 0.034, 0.021)), 0.008)
    c.keep(-(c.z + 0.088))
    sole = c.mesh('foot', skin)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], [fore] + ([iron] if s == 'r' else []), [hand]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin], [sole]
    return p


def shawl(m):
    """What is left of a shroud over one shoulder."""
    c = Clay((-0.44, -0.36, -0.62), (0.44, 0.44, 0.16), 0.0095)
    a = np.arctan2(c.y, c.x)
    d = c.round([0.12, 0.02, -0.08, -0.30, -0.60], [0.150, 0.215, 0.330, 0.345, 0.330], 0.86, lambda t, z: 0.016 * np.sin(8 * t + 1) * np.clip(-z * 3, 0, 1), at=(0.0, 0.055))
    hem = -0.26 + 0.17 * np.sin(2 * a + 0.4) + 0.08 * np.sin(7 * a) + 0.05 * np.sin(17 * a + 2)
    c.add(np.maximum(np.maximum(np.abs(d) - 0.0105, (hem - c.z) * 0.6), (np.abs(np.mod(a - 2.15 + PI, 2 * PI) - PI) - 1.42) * 0.22))
    c.rough(0.008, 0.07, 25)
    return c.mesh('shawl', m['rag'])


# --- Stalker: waits where the water is black -----------------------------------------------------------------------------

def fan(mat, spines, web, name='fin', thick=0.0055, step=0.0062, at=0.0):
    """A fin in the plane of y and z: thin skin between spines. `spines`: [(foot, tip), ...] as (y, z)."""
    ys = [p[0] for s in spines for p in s]
    zs = [p[1] for s in spines for p in s]
    c = Clay((at - 0.04, min(ys) - 0.04, min(zs) - 0.04), (at + 0.04, max(ys) + 0.04, max(zs) + 0.04), step)
    for (a, b), (e, f) in zip(spines, spines[1:]):
        # The skin reaches only so far between two spines.
        n = 9
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            low = [(a[k] + (e[k] - a[k]) * t0, a[k] + (e[k] - a[k]) * t1) for k in (0, 1)]
            k0, k1 = (web - 0.55 * web * math.sin(PI * t) for t in (t0, t1))
            hi = [((b[k] + (f[k] - b[k]) * t0 - low[k][0]) * k0 + low[k][0], (b[k] + (f[k] - b[k]) * t1 - low[k][1]) * k1 + low[k][1]) for k in (0, 1)]
            c.add(c.limb((at, low[0][0], low[1][0]), (at, hi[0][0], hi[1][0]), 0.0150, 0.0120))
    c.d = np.maximum(c.d, np.abs(c.x - at) - thick * 0.62)
    for (a, b) in spines:
        mid = ((a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.05, (a[1] + b[1]) / 2)
        c.add(c.string([(at, *a), (at, *mid), (at, *b)], [thick * 1.9, thick * 1.4, thick * 0.35]))
    return c.mesh(name, mat)


def stalker(m):
    skin, fin, bone = m['scales'], m['fin'], m['oldbone']
    c = Clay((-0.26, -0.20, -0.30), (0.26, 0.24, 0.48), 0.0078)
    c.add(c.round([-0.27, -0.10, 0.10, 0.24, 0.34, 0.44], [0.098, 0.088, 0.142, 0.158, 0.098, 0.060], 0.86))
    for s in (-1, 1):
        c.add(c.ball((s * 0.185, 0.005, 0.270), (0.070, 0.062, 0.066)), 0.06)
        c.add(c.ball((s * 0.070, -0.095, 0.200), (0.080, 0.045, 0.070)), 0.04)
    c.add(c.string([(0, 0.075, -0.26), (0, 0.090, -0.05), (0, 0.135, 0.18), (0, 0.105, 0.38)], [0.030, 0.026, 0.030, 0.034]), 0.03)
    # Ribs show under the skin.
    c.d = c.d + 0.0055 * np.sin((c.z - 0.55 * c.y - 0.10 * np.abs(c.x)) * 105) * np.exp(-((c.z - 0.13) / 0.12) ** 2) * (np.abs(c.x) > 0.02)
    body = c.mesh('body', skin)
    back_ = fan(fin, [((0.10, 0.36), (0.26, 0.56)), ((0.135, 0.24), (0.345, 0.42)), ((0.130, 0.12), (0.330, 0.24)), ((0.105, 0.00), (0.270, 0.06)), ((0.090, -0.12), (0.190, -0.12))], 0.90, 'backfin')

    c = Clay((-0.14, -0.36, -0.12), (0.14, 0.18, 0.28), 0.0062)
    c.add(c.string([(0, 0.055, 0.045), (0, -0.015, 0.100), (0, -0.120, 0.092), (0, -0.220, 0.066), (0, -0.290, 0.052)], [0.070, 0.084, 0.060, 0.038, 0.020]))
    c.add(c.ball((0, 0.050, 0.010), (0.062, 0.066, 0.080)), 0.04)
    jaw = c.string([(0, -0.010, 0.040), (0, -0.115, 0.012), (0, -0.205, -0.010), (0, -0.258, -0.012)], [0.058, 0.042, 0.026, 0.014])
    c.cut(np.maximum(np.abs(c.z - 0.044 - 0.16 * (c.y + 0.06)) - 0.010 + 0.10 * np.clip(-c.y - 0.05, 0, 1) * 0 - 0.055 * np.clip(-c.y - 0.05, 0, 0.25), c.y + 0.055), 0.006)
    c.add(jaw, 0.008)
    for s in (-1, 1):
        c.add(c.limb((s * 0.035, -0.105, 0.142), (s * 0.076, -0.010, 0.150), 0.017, 0.020), 0.015)
        c.cut(c.ball((s * 0.060, -0.080, 0.116), (0.022, 0.026, 0.018)), 0.008)
        for i in range(3):
            c.cut(np.maximum(np.abs(c.y - 0.045 - 0.022 * i - 0.10 * (c.z - 0.05)) - 0.0035, np.maximum(np.abs(c.z - 0.050) - 0.034, 0.045 - s * c.x)), 0.004)
    head = c.mesh('head', skin, fine=1.5)
    c = Clay((-0.08, -0.12, 0.08), (0.08, -0.04, 0.15), 0.0042)
    for s in (-1, 1):
        c.add(c.ball((s * 0.055, -0.080, 0.117), 0.0125))
    eyes = c.mesh('eyes', m['deep'])
    c = Clay((-0.07, -0.31, -0.05), (0.07, -0.06, 0.09), 0.0042)
    for i in range(7):
        y = -0.105 - i * 0.026
        w = 0.043 - 0.0050 * i
        for s in (-1, 1):
            h = 0.020 + 0.010 * (i % 2)
            c.add(c.limb((s * w, y, 0.046 + 0.0 * i), (s * w * 1.02, y - 0.008, 0.044 - h), 0.0048, 0.0012))
            c.add(c.limb((s * (w - 0.007), y + 0.012, 0.010 - 0.0022 * i), (s * (w - 0.004), y + 0.004, 0.014 + h * 0.9 - 0.0022 * i), 0.0046, 0.0012))
    teeth = c.mesh('teeth', bone)
    crest = fan(fin, [((-0.090, 0.150), (-0.060, 0.300)), ((-0.040, 0.172), (0.040, 0.375)), ((0.015, 0.170), (0.135, 0.365)), ((0.060, 0.135), (0.215, 0.290)), ((0.090, 0.080), (0.250, 0.170)), ((0.095, 0.020), (0.215, 0.045))], 0.92, 'crest')
    ears = []
    for s in (-1, 1):
        e = fan(fin, [((0.0, 0.035), (0.075, 0.155)), ((0.0, 0.010), (0.135, 0.085)), ((0.0, -0.015), (0.140, 0.0)), ((0.0, -0.035), (0.100, -0.065))], 0.90, 'ear', step=0.0058)
        ears.append((e, put(s * 0.066, 0.015, 0.095, euler(0, s * 16, s * -52))))
    ears = gathered('ears', ears)

    c = Clay((-0.15, -0.14, -0.13), (0.15, 0.14, 0.17), 0.0078)
    c.add(c.round([-0.10, 0.03, 0.14], [0.098, 0.108, 0.092], 0.86))
    for s in (-1, 1):
        c.add(c.ball((s * 0.080, 0.01, -0.030), (0.066, 0.076, 0.070)), 0.04)
    hips = c.mesh('hips', skin)
    p = {'chest': [body, back_], 'head': [head, eyes, teeth, crest, ears], 'hips': [hips],
         'robe': [rag(m['wet'], 0.44, 0.122, 31, torn=0.22, name='weed')], 'cloak': reeds(m)}
    c = Clay((-0.09, -0.09, -0.42), (0.09, 0.09, 0.09), 0.0070)
    c.add(c.string([(0, 0, 0), (0, 0.006, -0.12), (0, 0, -0.36)], [0.050, 0.052, 0.036]))
    upper = c.mesh('upper', skin)
    c = Clay((-0.08, -0.08, -0.40), (0.08, 0.08, 0.07), 0.0066)
    c.add(c.string([(0, 0, 0), (0, 0.004, -0.10), (0, 0, -0.35)], [0.038, 0.044, 0.029]))
    fore = c.mesh('fore', skin)
    blade = fan(fin, [((0.030, 0.02), (0.110, 0.115)), ((0.036, -0.06), (0.145, 0.015)), ((0.034, -0.14), (0.130, -0.095)), ((0.028, -0.22), (0.085, -0.205))], 0.88, 'elbow')
    hand = webbed(m)
    c = Clay((-0.11, -0.12, -0.54), (0.11, 0.13, 0.10), 0.0076)
    c.add(c.string([(0, 0, 0), (0, 0.010, -0.18), (0, 0, -0.47)], [0.080, 0.074, 0.046]))
    thigh = c.mesh('thigh', skin)
    c = Clay((-0.09, -0.10, -0.52), (0.09, 0.12, 0.08), 0.0070)
    c.add(c.string([(0, 0, 0), (0, 0.020, -0.14), (0, 0, -0.45)], [0.047, 0.052, 0.030]))
    shin = c.mesh('shin', skin)
    calf = fan(fin, [((0.050, -0.10), (0.125, -0.03)), ((0.046, -0.20), (0.135, -0.16)), ((0.034, -0.30), (0.090, -0.29))], 0.86, 'calf')
    c = Clay((-0.14, -0.30, -0.11), (0.14, 0.11, 0.07), 0.0068)
    c.add(c.ball((0, 0.015, -0.030), (0.036, 0.056, 0.044)))
    tips = [(-0.090, -0.225), (0.0, -0.265), (0.090, -0.225)]
    for x, y in tips:
        c.add(c.string([(x * 0.12, -0.005, -0.050), (x * 0.55, y * 0.50, -0.066), (x, y, -0.080)], [0.024, 0.0165, 0.0065]), 0.012)
    for (x, y), (u, v) in zip(tips, tips[1:]):
        for t in (0.25, 0.5, 0.75):
            c.add(c.limb((0, -0.04, -0.072), ((x + (u - x) * t) * 0.80, (y + (v - y) * t) * 0.80, -0.078), 0.010, 0.0065), 0.006)
    c.keep(-(c.z + 0.088))
    sole = c.mesh('foot', skin)
    for s in 'rl':
        p[f'arm_{s}'], p[f'fore_{s}'], p[f'hand_{s}'] = [upper], [fore, blade], hand
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin, calf], [sole]
    return p


def webbed(m):
    c = Clay((-0.13, -0.15, -0.30), (0.13, 0.08, 0.05), 0.0064)
    c.add(c.ball((0, 0, -0.030), (0.040, 0.021, 0.050)))
    nails = Clay((-0.13, -0.18, -0.34), (0.13, 0.06, -0.08), 0.0056)
    ends = []
    for i in range(4):
        x = -0.034 + i * 0.0225
        w = 1.0 - 0.09 * abs(i - 1.4)
        a, b, d = (x * 1.7, 0.012, -0.050 - 0.075 * w), (x * 2.3, 0.004, -0.050 - 0.135 * w), (x * 2.5, -0.030, -0.050 - 0.180 * w)
        c.add(c.string([(x, 0, -0.050), a, b, d], [0.0125, 0.0110, 0.0098, 0.0080]), 0.006)
        ends.append(b)
        nails.add(nails.string([d, (x * 2.62, -0.062, -0.050 - 0.222 * w), (x * 2.6, -0.105, -0.050 - 0.232 * w)], [0.0086, 0.0066, 0.0008]))
    for a, b in zip(ends, ends[1:]):
        for t in (0.3, 0.7):
            c.add(c.limb((0, 0, -0.06), tuple((a[k] + (b[k] - a[k]) * t) * (0.9 if k == 2 else 1) for k in range(3)), 0.0075, 0.0050), 0.004)
    c.add(c.string([(0.034, 0, -0.02), (0.074, -0.018, -0.062), (0.082, -0.050, -0.100)], [0.0125, 0.0110, 0.0080]), 0.006)
    nails.add(nails.string([(0.082, -0.050, -0.100), (0.082, -0.090, -0.132)], [0.0084, 0.0010]))
    return [c.mesh('hand', m['scales']), nails.mesh('nails', m['oldbone'])]


def reeds(m):
    """Rushes and weed that grew on its back while it waited."""
    rnd = np.random.default_rng(41)
    c = Clay((-0.40, 0.00, -0.66), (0.40, 0.52, 0.56), 0.0082)
    for i in range(11):
        x = -0.17 + i * 0.034 + rnd.uniform(-0.01, 0.01)
        n = 0.34 + 0.22 * rnd.uniform() - 0.6 * abs(x)
        lean = rnd.uniform(0.35, 0.75)
        c.add(c.string([(x, 0.10, -0.12), (x * 1.3, 0.12 + 0.18 * lean, -0.10 + n * 0.55), (x * 1.9, 0.12 + 0.46 * lean, -0.08 + n)], [0.0105, 0.0085, 0.0045]))
        if i % 3 == 1:
            c.add(c.limb((x * 1.75, 0.12 + 0.38 * lean, -0.08 + n * 0.86), (x * 1.95, 0.12 + 0.48 * lean, -0.07 + n * 1.02), 0.0165, 0.0150), 0.006)
    rush = c.mesh('reeds', m['straw'])
    c = Clay((-0.36, -0.10, -0.80), (0.36, 0.40, 0.06), 0.0090)
    for i in range(15):
        a = 0.10 + (i / 14) * (PI - 0.20)
        x, y = math.cos(a) * 0.215, math.sin(a) * 0.150
        n = rnd.uniform(0.32, 0.72)
        w = rnd.uniform(-0.03, 0.03)
        c.add(c.string([(x * 0.75, y * 0.80, 0.0), (x * 1.05, y * 1.12, -0.14), (x * 1.10 + w, y * 1.32, -0.14 - n * 0.5), (x * 1.08 - w, y * 1.30, -0.14 - n)], [0.030, 0.027, 0.019, 0.004]), 0.012)
    c.rough(0.006, 0.05, 43)
    return [rush, c.mesh('weed', m['mossy'])]


# --- Sentinel: stone that was told to stay ---------------------------------------------------------------------------------

def block(c, at, half, turn=None, taper=0.0, soft=0.022):
    """A hewn block with its edges knocked off. `taper` makes it narrower towards its lower end."""
    x, y, z = c.local(at, turn)
    k = 1 - taper * (0.5 - z / (2 * half[2]))
    ax, ay = np.abs(x) / k, np.abs(y) / k
    d = np.maximum(np.maximum(ax - half[0], ay - half[1]), np.abs(z) - half[2])
    edge = np.maximum.reduce([(ax - half[0] + ay - half[1]) * 0.7071 + soft, (ax - half[0] + np.abs(z) - half[2]) * 0.7071 + soft, (ay - half[1] + np.abs(z) - half[2]) * 0.7071 + soft])
    return np.maximum(d, edge)


def worn(c, seed, chips, reach, r=0.05, amount=0.0045):
    """Corners that are gone, and an uneven face."""
    rnd = np.random.default_rng(seed)
    for _ in range(chips):
        at = [rnd.choice((-1, 1)) * reach[k] * rnd.uniform(0.75, 1.1) + reach[k + 3] for k in range(3)]
        c.cut(c.ball(at, (r * rnd.uniform(0.5, 1.2), r * rnd.uniform(0.5, 1.2), r * rnd.uniform(0.5, 1.2))), 0.010)
    return c.rough(amount, 0.085, seed)


def sentinel(m):
    stone, brass = m['slab'], m['patina']
    c = Clay((-0.44, -0.34, -0.17), (0.44, 0.36, 0.50), 0.0100)
    c.add(block(c, (0, 0.010, 0.195), (0.345, 0.225, 0.215), taper=0.26, soft=0.045))
    c.add(block(c, (0, 0.110, 0.330), (0.250, 0.150, 0.120), euler(-16, 0, 0), soft=0.045), 0.02)
    c.add(block(c, (0, 0.000, -0.055), (0.215, 0.165, 0.080), soft=0.03))
    # Two plates on the breast, one over the belly.
    for s in (-1, 1):
        c.add(block(c, (s * 0.150, -0.205, 0.270), (0.128, 0.052, 0.110), euler(-8, 0, s * -9), soft=0.022))
    c.add(block(c, (0, -0.188, 0.070), (0.165, 0.044, 0.080), euler(6, 0, 0), 0.22, 0.020))
    c.cut(np.maximum(np.abs(c.z - 0.150) - 0.007, -(c.y + 0.17)), 0.004)
    worn(c, 3, 10, (0.30, 0.24, 0.20, 0, 0, 0.20), 0.055)
    torso = c.mesh('trunk', stone)
    c = Clay((-0.44, -0.36, -0.10), (0.44, 0.36, 0.52), 0.0080)
    body = np.minimum(block(c, (0, 0.010, 0.195), (0.345, 0.225, 0.215), taper=0.26, soft=0.045), block(c, (0, 0.110, 0.330), (0.250, 0.150, 0.120), euler(-16, 0, 0), soft=0.045))
    # Bands hold it together: two over the shoulders and one around.
    c.add(np.maximum(np.abs(body - 0.006) - 0.012, np.minimum(np.abs(np.abs(c.x) - 0.262) - 0.026, np.abs(c.z - 0.135 - 0.03 * np.abs(c.x)) - 0.024)))
    for s in (-1, 1):
        for y, z in ((-0.236, 0.335), (-0.225, 0.215), (-0.205, 0.135), (0.262, 0.330), (0.245, 0.165)):
            c.add(c.ball((s * (0.262 if z > 0.14 else 0.235), y, z), 0.0185), 0.004)
    bands = c.mesh('bands', brass)
    # A mark nobody reads any more, cut into the stone: a ring that does not close, and three drops.
    def mark(c, w):
        x, z = c.x, c.z - 0.285
        a = np.arctan2(x, -z)
        q = np.maximum(np.abs(np.sqrt(x * x + z * z) - 0.050) - 0.0060 - w, (0.62 - np.abs(a)) * 0.05 - w)
        for dx, dz, r in ((0.0, 0.006, 0.0120), (0.026, -0.076, 0.0090), (-0.030, -0.064, 0.0065)):
            q = np.minimum(q, np.sqrt((x - dx) ** 2 + (z - dz) ** 2) - r - w)
        return q
    c = Clay((-0.10, -0.30, 0.15), (0.10, -0.20, 0.40), 0.0056)
    c.add(np.maximum(np.abs(c.y + 0.252) - 0.012, mark(c, 0.0)))
    glow = c.mesh('sign', m['chill'])
    c = Clay((-0.14, -0.29, 0.13), (0.14, -0.17, 0.42), 0.0070)
    c.add(block(c, (0, -0.222, 0.272), (0.088, 0.030, 0.122), soft=0.018))
    c.cut(np.maximum(mark(c, 0.0025), c.y + 0.238), 0.003)
    keystone = c.mesh('keystone', stone)

    c = Clay((-0.20, -0.22, -0.10), (0.20, 0.20, 0.32), 0.0076)
    c.add(block(c, (0, -0.010, 0.085), (0.132, 0.135, 0.145), taper=0.14, soft=0.036))
    c.add(block(c, (0, -0.100, 0.178), (0.142, 0.066, 0.042), euler(10, 0, 0), soft=0.018), 0.004)
    c.keep((np.abs(c.x) * 0.36 - c.y * 0.93) - 0.158, 0.01)
    c.cut(np.maximum(np.abs(c.z - 0.112) - 0.0165, np.maximum(np.abs(c.x) - 0.096, c.y + 0.060)), 0.003)
    c.cut(np.maximum(np.abs(c.x) - 0.0060, np.maximum(np.abs(c.z - 0.045) - 0.050, c.y + 0.06)), 0.003)
    worn(c, 7, 6, (0.13, 0.13, 0.13, 0, 0, 0.10), 0.034)
    head = c.mesh('head', stone, fine=1.3)
    c = Clay((-0.13, -0.10, 0.07), (0.13, 0.0, 0.16), 0.0056)
    c.add(c.box((0, -0.066, 0.112), (0.098, 0.016, 0.018)))
    slit = c.mesh('slit', m['cold'])
    c = Clay((-0.20, -0.24, 0.10), (0.20, 0.20, 0.34), 0.0068)
    top = block(c, (0, -0.010, 0.085), (0.132, 0.135, 0.145), taper=0.14, soft=0.036)
    c.add(np.maximum(np.abs(top - 0.006) - 0.010, np.maximum(np.abs(c.x) - 0.024, 0.16 - c.z)))
    c.add(np.maximum(np.abs(top - 0.004) - 0.010, np.maximum(np.abs(c.z - 0.222) - 0.013, -9 * (c.y < -9))))
    helm = c.mesh('hoop', brass)

    c = Clay((-0.32, -0.28, -0.30), (0.32, 0.30, 0.17), 0.0095)
    c.add(block(c, (0, 0.010, 0.020), (0.225, 0.170, 0.095), soft=0.032))
    for s in (-1, 1):
        c.add(block(c, (s * 0.175, 0.0, -0.105), (0.050, 0.150, 0.120), euler(0, s * -12, 0), soft=0.018))
    c.add(block(c, (0, -0.178, -0.095), (0.092, 0.034, 0.135), euler(-10, 0, 0), 0.25, 0.016))
    c.add(block(c, (0, 0.188, -0.080), (0.130, 0.034, 0.120), euler(10, 0, 0), 0.18, 0.016))
    worn(c, 11, 8, (0.21, 0.17, 0.12, 0, 0, -0.03), 0.045)
    girdle = c.mesh('girdle', stone)
    c = Clay((-0.32, -0.28, -0.05), (0.32, 0.28, 0.16), 0.0080)
    c.add(np.maximum(np.abs(block(c, (0, 0.010, 0.020), (0.225, 0.170, 0.095), soft=0.032) - 0.004) - 0.013, np.abs(c.z - 0.062) - 0.027))
    c.add(np.maximum(c.gear((0, -0.178, 0.062), 0.050, 0.020, 8, 0.010, euler(90, 0, 0)), -9), 0.004)
    belt = c.mesh('belt', brass)

    p = {'chest': [torso, bands, glow, keystone], 'head': [head, slit, helm], 'hips': [girdle, belt], 'robe': [rag(m['shroud'], 0.52, 0.172, 51, torn=0.20, deep=0.95, wide=2.5)]}
    c = Clay((-0.20, -0.20, -0.40), (0.20, 0.20, 0.17), 0.0090)
    c.add(block(c, (0, 0, -0.045), (0.112, 0.112, 0.105), soft=0.030))
    c.add(block(c, (0, 0, -0.215), (0.102, 0.106, 0.090), euler(0, 0, 8), soft=0.026))
    c.add(c.limb((0, 0, 0.0), (0, 0, -0.32), 0.074))
    worn(c, 13, 5, (0.11, 0.11, 0.14, 0, 0, -0.13), 0.036)
    upper = c.mesh('upper', stone)
    c = Clay((-0.20, -0.20, -0.42), (0.20, 0.20, 0.15), 0.0090)
    c.add(c.limb((0, 0, 0.0), (0, 0, -0.30), 0.084))
    c.add(block(c, (0, 0, -0.160), (0.135, 0.138, 0.132), taper=-0.14, soft=0.034))
    worn(c, 15, 5, (0.13, 0.13, 0.12, 0, 0, -0.16), 0.040)
    fore = c.mesh('fore', stone)
    c = Clay((-0.20, -0.20, -0.36), (0.20, 0.20, 0.10), 0.0074)
    ring = block(c, (0, 0, -0.160), (0.135, 0.138, 0.132), taper=-0.14, soft=0.034)
    c.add(np.maximum(np.abs(ring - 0.004) - 0.012, np.minimum(np.abs(c.z + 0.090) - 0.018, np.abs(c.z + 0.235) - 0.018)))
    c.add(np.maximum(np.abs(np.sqrt(c.x ** 2 + c.y ** 2) - 0.090) - 0.014, np.abs(c.z + 0.004) - 0.026))
    cuffs = c.mesh('cuffs', brass)
    c = Clay((-0.19, -0.19, -0.29), (0.19, 0.17, 0.08), 0.0086)
    c.add(block(c, (0, 0.010, -0.070), (0.112, 0.070, 0.080), soft=0.022))
    for i in range(3):
        x = -0.074 + i * 0.074
        c.add(block(c, (x, -0.004, -0.180), (0.032, 0.038, 0.052), euler(-14, 0, 0), soft=0.012))
        c.add(block(c, (x, -0.062, -0.212), (0.031, 0.046, 0.030), euler(14, 0, 0), soft=0.012))
    c.add(block(c, (0.128, -0.050, -0.100), (0.030, 0.055, 0.034), euler(0, 0, 14), soft=0.012))
    worn(c, 17, 3, (0.11, 0.07, 0.07, 0, 0, -0.07), 0.028)
    hand = c.mesh('hand', stone)
    # The other arm ends in a maul.
    c = Clay((-0.30, -0.30, -0.50), (0.30, 0.30, 0.09), 0.0105)
    c.add(block(c, (0, 0, -0.210), (0.225, 0.225, 0.195), soft=0.070))
    c.add(block(c, (0, 0, -0.425), (0.140, 0.140, 0.050), taper=0.35, soft=0.030), 0.008)
    c.cut(np.maximum(np.abs(c.z + 0.215) - 0.010, -(np.maximum(np.abs(c.x), np.abs(c.y)) - 0.205)), 0.006)
    worn(c, 19, 12, (0.21, 0.21, 0.19, 0, 0, -0.21), 0.060)
    maul = c.mesh('maul', stone)
    c = Clay((-0.30, -0.30, -0.42), (0.30, 0.30, 0.02), 0.0085)
    ring = block(c, (0, 0, -0.210), (0.225, 0.225, 0.195), soft=0.070)
    c.add(np.maximum(np.abs(ring - 0.005) - 0.014, np.minimum(np.abs(c.z + 0.105) - 0.025, np.abs(c.z + 0.325) - 0.025)))
    for i in range(4):
        a = i * PI / 2 + PI / 4
        for z in (-0.105, -0.325):
            c.add(c.ball((math.cos(a) * 0.268, math.sin(a) * 0.268, z), 0.024), 0.004)
    hoops = c.mesh('hoops', brass)
    c = Clay((-0.20, -0.20, -0.50), (0.20, 0.20, 0.14), 0.0094)
    c.add(block(c, (0, 0, -0.200), (0.122, 0.132, 0.195), taper=0.10, soft=0.034))
    c.add(c.ball((0, 0, 0.0), 0.105), 0.01)
    worn(c, 21, 5, (0.12, 0.13, 0.17, 0, 0, -0.20), 0.040)
    thigh = c.mesh('thigh', stone)
    c = Clay((-0.21, -0.24, -0.50), (0.21, 0.21, 0.15), 0.0094)
    c.add(block(c, (0, 0.004, -0.225), (0.142, 0.150, 0.180), taper=-0.20, soft=0.036))
    c.add(block(c, (0, -0.060, 0.010), (0.106, 0.090, 0.092), euler(8, 0, 0), soft=0.026), 0.006)
    worn(c, 23, 6, (0.14, 0.15, 0.16, 0, 0, -0.22), 0.042)
    shin = c.mesh('shin', stone)
    c = Clay((-0.21, -0.22, -0.40), (0.21, 0.21, -0.05), 0.0080)
    ring = block(c, (0, 0.004, -0.225), (0.142, 0.150, 0.180), taper=-0.20, soft=0.036)
    c.add(np.maximum(np.abs(ring - 0.004) - 0.012, np.abs(c.z + 0.185) - 0.022))
    anklet = c.mesh('anklet', brass)
    c = Clay((-0.22, -0.32, -0.12), (0.22, 0.20, 0.12), 0.0088)
    c.add(block(c, (0, -0.020, -0.030), (0.150, 0.165, 0.062), soft=0.026))
    for i in range(3):
        c.add(block(c, (-0.098 + i * 0.098, -0.205, -0.048), (0.042, 0.066, 0.042), soft=0.016))
    c.keep(-(c.z + 0.090))
    worn(c, 25, 3, (0.14, 0.16, 0.05, 0, 0, -0.02), 0.030)
    sole = c.mesh('foot', stone)
    for s, sign in (('r', -1), ('l', 1)):
        p[f'arm_{s}'], p[f'fore_{s}'] = [upper], [fore, cuffs]
        p[f'hand_{s}'] = [maul, hoops] if s == 'r' else [hand]
        p[f'thigh_{s}'], p[f'shin_{s}'], p[f'foot_{s}'] = [thigh], [shin, anklet], [sole]
        c = Clay((-0.30, -0.30, -0.20), (0.30, 0.30, 0.26), 0.0095)
        c.add(block(c, (sign * 0.035, 0.005, 0.090), (0.190, 0.205, 0.070), euler(0, sign * 20, 0), soft=0.030))
        c.add(block(c, (sign * 0.105, 0.005, -0.010), (0.130, 0.180, 0.062), euler(0, sign * 38, 0), soft=0.026))
        worn(c, 27 + sign, 7, (0.19, 0.20, 0.08, sign * 0.04, 0, 0.07), 0.045)
        pad = c.mesh('pad', stone)
        c = Clay((-0.30, -0.30, -0.12), (0.30, 0.30, 0.28), 0.0078)
        ring = block(c, (sign * 0.035, 0.005, 0.090), (0.190, 0.205, 0.070), euler(0, sign * 20, 0), soft=0.030)
        x, y, z = c.local((sign * 0.035, 0.005, 0.090), euler(0, sign * 20, 0))
        c.add(np.maximum(np.abs(ring - 0.004) - 0.012, np.abs(np.abs(y) - 0.120) - 0.020))
        p[f'pad_{s}'] = [pad, c.mesh('straps', brass)]
    return p
