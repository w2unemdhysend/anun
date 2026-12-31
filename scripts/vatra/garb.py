"""Heads, hoods, hats, sleeves and what hangs from people. In the manner of armoury.py: every function adds to a figure.

In the space of the head the chin is at 0, the crown at 0.235, the eyes at 0.12; -y is where it looks.
"""
import numpy as np

import armoury as A
import plates as P
from armoury import CHEST, FORE, HIPS, SHIN, hide, wool
from plates import PI, Loft, at, ball, box, curve, join, less, lerp, limb, on, placed, ribbon, soft, spun, step, swept, unit


# ---------------------------------------------------------------- heads

def face_field(p, thin=0.0, nose=1.0):
    """A head without hair. thin: how hollow its cheeks are."""
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = ball(x, (0, 0.012, 0.150), (0.077, 0.097, 0.089))
    d = join(d, ball(x, (0, -0.020, 0.072), (0.056 - 0.006 * thin, 0.068, 0.072)), 0.03)
    d = join(d, ball(x, (0, -0.070, 0.017), (0.024, 0.021, 0.020)), 0.03)
    d = join(d, ball(x, (0.046, -0.056, 0.096), (0.024, 0.026, 0.020)), 0.022)
    d = join(d, limb(x, (0.012, -0.090, 0.141), (0.046, -0.076, 0.140), 0.010, 0.009), 0.014)
    d = less(d, ball(x, (0.032, -0.100, 0.120), (0.021, 0.022, 0.016)), 0.016)
    d = join(d, ball(x, (0.031, -0.0755, 0.120), 0.0135), 0.002)
    d = join(d, limb(x, (0.030, -0.089, 0.1295), (0.044, -0.083, 0.126), 0.0035), 0.006)
    d = join(d, limb(p, (0, -0.090, 0.136), (0, -0.110 * nose, 0.090), 0.0075, 0.0105), 0.010)
    d = join(d, ball(x, (0.010, -0.098, 0.085), (0.0085, 0.010, 0.007)), 0.006)
    d = join(d, limb(x, (0, -0.0930, 0.0605), (0.019, -0.084, 0.0595), 0.0065, 0.003), 0.006)
    d = join(d, limb(x, (0, -0.0920, 0.0510), (0.016, -0.084, 0.0525), 0.0065, 0.003), 0.006)
    if thin:
        d = less(d, ball(x, (0.052, -0.062, 0.062), (0.016 + 0.006 * thin, 0.024, 0.026)), 0.02)
    d = join(d, ball(x, (0.080, 0.010, 0.112), (0.009, 0.021, 0.031)), 0.008)
    return join(d, limb(p, (0, 0.022, -0.09), (0, 0.012, 0.06), 0.054, 0.050), 0.03)


def face(f, colour=(0.30, 0.155, 0.10), thin=0.0, brows=(0.035, 0.022, 0.015), eyes=(0.05, 0.04, 0.03), glow=None, beard=None, share=1.6, nose=1.0):
    def dress(d):
        x, y, z = np.abs(d.at[..., 0]), d.at[..., 1], d.at[..., 2]
        d.lay('skin', colour=colour, rough=0.52)
        front = step(-0.03, -0.055, y)
        d.lay('skin', np.exp(-((x - 0.046) / 0.022) ** 2 - ((z - 0.088) / 0.020) ** 2) * 0.5 * front, colour=np.asarray(colour) * (1.05, 0.72, 0.68))
        d.lay('skin', np.exp(-((z - 0.0560) / 0.0075) ** 2) * step(0.024, 0.015, x) * front * 0.7, colour=np.asarray(colour) * (0.85, 0.52, 0.50))
        d.lay('void', np.exp(-((z - 0.0558) / 0.0012) ** 2) * step(0.022, 0.017, x) * front * 0.8)
        # Eyes: white, iris, pupil, the line of the lids.
        e = np.hypot((x - 0.031) / 1.35, z - 0.1200)
        d.lay('skin', step(0.0082, 0.0072, e) * front, colour=(0.42, 0.38, 0.33), rough=0.25)
        i = np.hypot(x - 0.0305, z - 0.1203)
        d.lay('light' if glow else 'gem', step(0.0054, 0.0046, i) * front, **(dict(colour=glow, power=1.6) if glow else dict(colour=eyes, power=0.0)))
        if not glow:
            d.lay('void', step(0.0026, 0.0020, i) * front)
        d.lay('void', np.exp(-((e - 0.0084) / 0.0011) ** 2) * front * step(0.114, 0.119, z) * 0.9)
        hairs = P.noise(np.stack([x * 26, z * 6, x * 0], -1), 0.05, 131, 2)
        b = np.exp(-((z - 0.1415 + 0.10 * (x - 0.03) ** 2 * 60 * 0.1) / 0.0036) ** 2) * step(0.010, 0.016, x) * step(0.054, 0.044, x) * front
        d.lay('hair', np.clip(b * (0.8 + 0.6 * hairs), 0, 1), colour=brows)
        d.h += P.noise(d.at, 0.006, 133, 2) * 0.00025
        if beard:
            k = step(0.078, 0.060, z + 0.10 * np.maximum(0, x - 0.02) * -4 * 0.2) * step(-0.02, 0.02, z + 0.03) * step(0.02, -0.02, y)
            d.lay('hair', np.clip(k * (0.75 + 0.5 * hairs) - np.exp(-((z - 0.056) / 0.008) ** 2) * step(0.02, 0.014, x), 0, 1), colour=beard)
    f.add('head', P.cast(lambda p: face_field(p, thin, nose), (0, -0.005, 0.105), far=0.22, fine=(260, 220)), dress, closed=True, share=share, fine=1.5, name='face')


def skull_field(p, jaw=True):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = ball(x, (0, 0.018, 0.153), (0.073, 0.096, 0.082))
    d = join(d, ball(x, (0, -0.050, 0.140), (0.058, 0.042, 0.040)), 0.03)
    d = join(d, limb(x, (0.010, -0.092, 0.143), (0.050, -0.076, 0.143), 0.0095, 0.011), 0.012)
    d = less(d, ball(x, (0, 0.0, 0.052), (0.050, 0.052, 0.040)), 0.02)
    d = join(d, limb(x, (0.050, -0.074, 0.104), (0.068, -0.010, 0.106), 0.0085, 0.0060), 0.012)
    d = join(d, ball(x, (0.046, -0.072, 0.100), (0.017, 0.016, 0.015)), 0.014)
    d = join(d, box(x, (0, -0.066, 0.078), (0.030, 0.022, 0.024), None, 0.014), 0.018)
    d = less(d, ball(x, (0.031, -0.096, 0.121), (0.0205, 0.040, 0.0180)), 0.008)
    d = less(d, join(ball(x, (0.006, -0.100, 0.092), (0.0075, 0.030, 0.010)), ball(p, (0, -0.100, 0.103), (0.006, 0.030, 0.011)), 0.006), 0.004)
    d = less(d, ball(x, (0.066, -0.040, 0.125), (0.012, 0.030, 0.028)), 0.014)
    return d


def jaw_field(p):
    x = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = limb(x, (0.0, -0.082, 0.022), (0.030, -0.068, 0.026), 0.0125, 0.0125)
    d = join(d, limb(x, (0.030, -0.068, 0.026), (0.052, -0.014, 0.046), 0.0125, 0.0115), 0.010)
    d = join(d, limb(x, (0.052, -0.014, 0.046), (0.057, 0.002, 0.096), 0.0110, 0.0085), 0.010)
    return join(d, box(x, (0, -0.079, 0.041), (0.023, 0.007, 0.011), None, 0.006), 0.010)


def bony(colour=(0.40, 0.33, 0.225), old=0.7, more=None):
    def dress(d):
        d.lay('bone', colour=colour, old=old)
        n = P.cells(d.at, 0.045, 7)
        d.h -= np.exp(-(n / 0.0006) ** 2) * 0.0006 * step(-0.1, 0.3, P.noise(d.at, 0.08, 12))
        d.h += P.noise(d.at, 0.012, 14, 3) * 0.0004
        if more:
            more(d)
    return dress


def teeth(d, z, top, wide=0.030, size=0.0072):
    """A row of teeth along the front."""
    x, y = d.at[..., 0], d.at[..., 1]
    k = step(wide, wide - 0.002, np.abs(x)) * step(-0.045, -0.055, y) * step(0.0105, 0.0095, np.abs(d.at[..., 2] - z))
    q = np.abs(np.mod(x / size, 1) - 0.5) * 2
    d.h += k * (0.0016 * (1 - q ** 4) - 0.0006)
    d.lay('bone', k, colour=(0.46, 0.37, 0.22), old=0.5)
    d.lay('void', k * np.maximum(step(0.86, 0.97, q), step(0.0012, 0.0002, np.abs(d.at[..., 2] - z - (0.0098 if not top else -0.0098)))) * 0.9)


def skull(f, colour=(0.40, 0.33, 0.225), eyes=None, jaw=True, m=None, joint='head', group=0, open_=0.0, copies=None, share=1.5, old=0.7, small=False, bright=1.5):
    """A skull with sockets, cheekbones and a jaw of its own. eyes: a light far inside."""
    m = np.eye(4) if m is None else m

    def dress(d):
        bony(colour, old)(d)
        x = np.abs(d.at[..., 0])
        z, y = d.at[..., 2], d.at[..., 1]
        teeth(d, 0.0625, True)
        hole = np.clip(step(1.10, 0.78, np.sqrt(((x - 0.031) / 0.0195) ** 2 + ((z - 0.121) / 0.017) ** 2)) + step(1.1, 0.8, np.sqrt((x / 0.0115) ** 2 + ((z - 0.096) / 0.0135) ** 2)), 0, 1) * step(-0.045, -0.06, y)
        d.lay('void', hole * 0.92)
        if eyes:
            r = np.hypot(x - 0.031, z - 0.120)
            d.lay('light', step(0.0115, 0.0045, r) * step(-0.03, -0.045, y), colour=eyes, power=bright)
    base = P.cast(skull_field, (0, 0.004, 0.125), far=0.22, fine=(260, 220))
    f.add(joint, placed(base, m), (lambda d: (setattr(d, 'at', _back(m, d.at)), dress(d))), closed=True, share=share, fine=1.5, group=group, copies=copies, small=small, name='skull')
    if jaw:
        j = m @ at(0, -0.008 * open_, 0.0, spun(14 * open_, 0, 0))

        def low(d):
            d.at = _back(j, d.at)
            bony(colour, old)(d)
            teeth(d, 0.0445, False, 0.026)
        # A jaw is a bow: made along its line.
        line = curve([(-0.057, 0.004, 0.100), (-0.056, -0.004, 0.066), (-0.051, -0.016, 0.040), (-0.033, -0.064, 0.0275), (0, -0.084, 0.0235), (0.033, -0.064, 0.0275), (0.051, -0.016, 0.040), (0.056, -0.004, 0.066), (0.057, 0.004, 0.100)])

        def bow(u, v):
            t = np.clip(v, 0, 1)
            c = line(t)
            w = np.abs(2 * t - 1)
            d = unit(line(np.clip(t + 1e-3, 0, 1)) - line(np.clip(t - 1e-3, 0, 1)))
            n = unit(np.cross(d, np.broadcast_to((0, 0, 1.0), d.shape)) * -1)
            n = np.where((w < 0.72)[..., None], n, unit(n + 0))
            up = np.cross(n, d)
            tall = np.interp(w, [0, 0.35, 0.62, 0.80, 1.0], [0.0165, 0.0165, 0.0135, 0.0130, 0.0060])
            deep = np.interp(w, [0, 0.35, 0.62, 0.80, 1.0], [0.0090, 0.0080, 0.0070, 0.0050, 0.0050])
            a = 2 * PI * u
            sg = lambda q: np.sign(q) * np.abs(q) ** 0.7
            return c + n * (deep * sg(np.cos(a)))[..., None] + up * (tall * sg(np.sin(a)) + 0.008 * (w < 0.5) * step(0.5, 0.2, w))[..., None]
        f.add(joint, placed(bow, j), low, closed=True, share=share, fine=1.2, group=group, copies=copies, small=small, name='jaw')


def _back(m, p):
    r = m[:3, :3]
    s = np.linalg.norm(r[:, 0])
    return ((p - m[:3, 3]) @ (r / s)) / s


def dark(f, size=(0.085, 0.095, 0.125), z=0.105, y=0.0, joint='head', eyes=None):
    """What one sees in a hood: nothing, and maybe two sparks."""
    def dress(d):
        d.lay('void')
        if eyes:
            r = np.hypot((np.abs(d.at[..., 0]) - 0.033) / 1.5, d.at[..., 2] - 0.123 - 0.18 * (np.abs(d.at[..., 0]) - 0.033))
            d.lay('light', step(0.0085, 0.0035, r) * (d.at[..., 1] < 0), colour=eyes, power=1.7)
    f.add(joint, placed(P.dome(size, (0, PI)), at(0, y, z)), dress, closed=True, share=0.7 if eyes else 0.12)


# ---------------------------------------------------------------- on heads

HOOD = Loft([(-0.13, 0.150, 0.118, 0.130), (-0.07, 0.122, 0.112, 0.122), (0.0, 0.108, 0.124, 0.124), (0.08, 0.108, 0.140, 0.132), (0.16, 0.107, 0.146, 0.136), (0.215, 0.092, 0.136, 0.126), (0.255, 0.064, 0.108, 0.098), (0.280, 0.030, 0.060, 0.050), (0.290, 0.0006, 0.0006, 0.0006)])


def hood(f, dress, big=1.0, peak=0.0, wide=0.62, seed=0, low=-0.12, thick=0.007, up=0.232, folds=0.006, joint='head', group=0, share=1.1):
    """A hood with a round top. wide: half the angle of its opening, up: how high that goes, peak: how far its rim comes forward."""
    ph = np.random.default_rng(seed + 31).uniform(0, 6.28, 5)

    def open_(z):
        k = np.clip((up - z) / (up + 0.02), 0, 1)
        return wide * np.sin(np.clip(k ** 0.55, 0, 1) * PI * 0.62) ** 0.9 * step(up + 0.002, up - 0.03, z) + 0.0 * z

    def g(u, v):
        z = lerp(0.2898, low, np.clip(v, 0, 1) ** 1.12)
        o = open_(z)
        th = lerp(o, 2 * PI - o, u)
        rim = np.exp(-np.minimum(u, 1 - u) / 0.035)
        back = np.sin(th / 2) ** 2
        # Folds run from the crown to the nape and gather around the neck.
        w = folds * step(0.05, 0.5, v) * (np.sin(9 * th + ph[0] + 3 * v) * 0.5 + np.sin(z * 75 + 2.2 * np.cos(th) + ph[1]) * back * step(0.10, -0.03, z) * 1.3)
        p = HOOD(th, z, w + 0.004 * rim + (big - 1) * 0.10)
        p[..., 1] -= peak * rim * step(-0.05, 0.10, z)
        return p
    f.add(joint, g, dress, free='LRB', thick=thick, share=share, fine=1.2, into=0.03, group=group)


def cone_hat(f, dress, brim_dress, band=None, seed=0, lift=0.040, back=0.0):
    """A pointed hat that has seen weather: a wide brim that hangs, a crown with creases, and its tip bent over. lift: how far the brim is turned up in front, so that one sees who is under it. back: how far all of it is pushed back, metres of height for a metre ahead."""
    def worn(g):
        def put(u, v):
            p = np.array(g(u, v), float)
            p[..., 2] -= back * p[..., 1]
            return p
        return put
    ph = np.random.default_rng(seed + 3).uniform(0, 6.28, 6)
    crown = Loft([(0.150, 0.116, 0.128, 0.132, 2, 0.004, 0), (0.200, 0.106, 0.116, 0.120, 2, 0.006, 0), (0.270, 0.086, 0.092, 0.096, 2, 0.010, 0.004), (0.340, 0.066, 0.068, 0.072, 2, 0.022, 0.004), (0.405, 0.050, 0.050, 0.054, 2, 0.046, -0.004), (0.455, 0.037, 0.036, 0.040, 2, 0.086, -0.012), (0.485, 0.025, 0.024, 0.027, 2, 0.128, -0.018), (0.497, 0.013, 0.012, 0.013, 2, 0.160, -0.020), (0.500, 0.0005, 0.0005, 0.0005, 2, 0.170, -0.021)])
    f.add('head', worn(on(crown, PI, 3 * PI, 0.4999, 0.150, lambda u, v: 0.0045 * np.sin(v * 30 + 1.6 * np.sin(2 * PI * u + ph[0]) + ph[1]) * step(0.08, 0.3, v) * step(1.0, 0.86, v) + 0.004 * np.sin(4 * PI * u + ph[2] + 5 * v) * step(1, 0.8, v))), dress, closed=True, share=1.1, fine=1.2)

    def brim(u, v):
        a = 2 * PI * u
        r = lerp(0.108, 0.292 + 0.012 * np.sin(3 * a + ph[3]), v)
        z = 0.158 + 0.012 * (1 - v) ** 3 - 0.050 * v ** 1.6 + v ** 1.4 * (0.022 * np.sin(2 * a + ph[4]) + 0.012 * np.sin(5 * a + ph[5])) + 0.040 * v ** 1.6 * np.abs(np.sin(a)) ** 3 + lift * v ** 1.6 * np.maximum(0, np.cos(a)) ** 2
        return np.stack([r * np.sin(a), 0.004 - r * 1.03 * np.cos(a), z], -1)
    f.add('head', worn(brim), brim_dress, closed=True, free='B', thick=0.006, share=1.0, fine=1.1, face=(0, 0, 1))
    if band:
        f.add('head', worn(on(crown, PI, 3 * PI, 0.208, 0.170, 0.006)), band, closed=True, free='TB', thick=0.004, share=1.3)


def straw_hat(f, dress, r=0.355, high=0.150, z=0.165, under=None, back=0.0):
    """back: how far it is pushed back off the forehead, metres of height for a metre ahead."""
    prof = [(0.0006, z + high), (0.030, z + high - 0.008), (r * 0.45, z + high * 0.50), (r * 0.80, z + high * 0.13), (r, z - 0.010)]
    k = P.turned(prof)
    wavy = lambda u, v: k(u, v) + np.stack([u * 0, u * 0, 0.010 * v * np.sin(4 * PI * u + 0.7) + 0.005 * v * np.sin(10 * PI * u) - back * k(u, v)[..., 1]], -1)
    f.add('head', wavy, dress, closed=True, free='B', thick=0.007, share=1.1, fine=1.1)


def straw(colour=(0.36, 0.25, 0.10), band=None):
    def dress(d):
        d.lay('cloth', colour=colour, fade=0.6, dirty=0.8)
        r = np.hypot(d.at[..., 0], d.at[..., 1])
        a = np.arctan2(d.at[..., 0], -d.at[..., 1])
        k = r / 0.0125
        i = np.floor(k)
        q = k - i
        n = np.round(np.maximum(6, i * 0.0125 * 2 * PI / 0.021))
        c = np.mod(a / (2 * PI) * n + 0.5 * np.mod(i, 2), 1)
        d.h += np.sin(q * PI) ** 0.6 * 0.0016 + np.sin(c * PI) ** 0.7 * 0.0012
        d.lay('cloth', step(0.30, 0.0, np.minimum(q, 1 - q)) * 0.55, colour=np.asarray(colour) * 0.35)
        d.lay('cloth', np.clip(P.noise(d.at, 0.05, 71, 3) - 0.1, 0, 1) * 0.8, colour=np.asarray(colour) * (0.55, 0.50, 0.45))
        if band:
            w = np.maximum(step(0.004, 0.003, np.abs(r - 0.125) - 0.010), step(0.003, 0.002, np.abs(r - 0.155) - 0.003))
            d.lay('cloth', w, colour=band, fade=0.4)
    return dress


def circlet(f, z=0.176, dress=None, gemmed=None, loft=None, off=0.008, front=0.014):
    base = loft or HOOD
    f.add('head', on(base, PI, 3 * PI, lambda u: z + 0.012 + front * np.exp(-((np.mod(u + 0.0, 1) - 0.5) / 0.045) ** 2), lambda u: z - 0.010 - 0.6 * front * np.exp(-((u - 0.5) / 0.03) ** 2), off), dress or (lambda d: (d.lay('gold'), P.border(d, 0.0, 0.001, '', 'gold'), setattr(d, 'h', d.h + P.PATTERNS['braid'](d.s, d.t - d.long / 2, 0.016) * 0.0014))), closed=True, free='TB', thick=0.004, share=1.5, fine=1.2)
    if gemmed is not None:
        p = base(np.array([0.0]), np.array([z + 0.004]), off + 0.005)[0]
        f.add('head', placed(P.dome((0.011, 0.007, 0.014), (0, PI)), at(*p)), lambda d: d.lay('gem', colour=gemmed, power=0.35), closed=True, fine=0.8)


def scarf(f, dress, z=0.335, r=0.0, fat=0.030, turns=2, seed=0, joint='chest', lean=0.0):
    """Cloth wound around the neck."""
    rng = np.random.default_rng(seed + 71)
    for k in range(turns):
        ph = rng.uniform(0, 6.28)
        q = [(0.088 + r + 0.012 * k) * np.array([np.sin(a), -np.cos(a) * 1.06, 0]) + np.array([0, -0.004 + 0.012, z + 0.036 * k - 0.016 * np.cos(a + 0.4 * k) * (1.2 - 0.6 * k)]) for a in np.linspace(0, 2 * PI, 17)]
        f.add(joint, swept(q, lambda t, ph=ph: fat * (1 + 0.14 * np.sin(2 * PI * t * 3 + ph)), flat=0.72, up=(0, 0, 1), twist=lambda t: 0.6 * np.sin(2 * PI * t)), (lambda d: (dress(d), setattr(d, 'h', d.h + np.sin(d.u * 2 * PI * 5 + 3 * np.sin(d.v * 2 * PI * 2)) * 0.0035 + np.sin(d.u * 2 * PI * 9 + d.v * 40) * 0.0014))), closed=True, share=0.9, second=('neck', lambda p, k=k: np.full(p.shape[:-1], 0.4 * k)))


def strands(f, line, n, dress, wide=0.05, r=0.012, seed=0, joint='head', second=None, spread=1.0, long=(0.75, 1.0), small=0.5, up=(1, 0, 0), flat=0.55, fine=0.7):
    """Locks of hair along a line, side by side across `up`."""
    rng = np.random.default_rng(seed + 90)
    k = curve(line)
    side = np.asarray(up, float)
    for i in range(n):
        x = ((i + 0.5) / n * 2 - 1) * wide
        l = rng.uniform(*long)
        a, b = rng.uniform(-1, 1, 2)
        pts = [k(np.array([t * l]))[0] + side * (x * (1 + (spread - 1) * t) + 0.012 * np.sin(t * 5 + 3 * a) * t) + np.array([0, 0.010 * b * t, 0]) for t in np.linspace(0, 1, 6)]
        f.add(joint, swept(pts, lambda t, q=rng.uniform(0.85, 1.2): r * q * (0.55 + 0.45 * np.sin(np.clip(t * 1.6 + 0.15, 0, 1) * PI / 2)) * np.clip((1 - t) * 3.2, 0.02, 1) ** 0.7, flat=flat, up=(0, 1, 0)), dress, closed=True, share=0.8, fine=fine, small=rng.uniform() < small, second=second)


def mane(f, colour, z0=0.150, z1=-0.100, half=2.15, wide=0.092, spread=0.020, layers=2, seed=0, joint='head', rag=0.075, second=None):
    """Hair that falls from the crown over neck and shoulders, in tufts. half: how far it comes round from the back."""
    rng = np.random.default_rng(seed + 51)
    for k in range(layers):
        ph = rng.uniform(0, 6.28, 4)
        o = 0.012 * (layers - 1 - k)

        def g(u, v, ph=ph, o=o, k=k):
            th = PI + (2 * u - 1) * half * (1 - 0.10 * k)
            z = lerp(z0, z1 + 0.035 * (layers - 1 - k), v)
            tuft = np.sin(9 * th + ph[0] + 1.4 * v) + 0.6 * np.sin(17 * th + ph[1] - 2 * v)
            r = wide + o + spread * np.sin(np.clip(v * 1.15, 0, 1) * PI / 2) + 0.0052 * tuft * step(0.0, 0.35, v)
            return np.stack([r * np.sin(th), 0.010 - r * 1.10 * np.cos(th) - 0.012 * v * np.cos(th), z + 0 * th], -1)

        def dress(d, k=k):
            d.lay('hair', colour=np.asarray(colour) * (0.8 if k == 0 else 1.0))
            d.h += P.noise(np.stack([d.s * 24, d.t * 0.8, d.s * 0 + k], -1), 0.05, 121, 3) * 0.0022
            P.torn(d, rag, 0.022)
        f.add(joint, g, dress, free='B', thick=0.0035, share=0.9, second=second)


def locks(colour=(0.012, 0.010, 0.010)):
    def dress(d):
        d.lay('hair', colour=colour)
        d.h += P.noise(np.stack([d.s * 24, d.t * 0.8, d.s * 0], -1), 0.05, 121, 3) * 0.0022
    return dress


# ---------------------------------------------------------------- on bodies

def shirt(f, dress, off=0.012, folds=0.004, seed=0, low=0.0, share=0.9, half=None):
    """A tunic: chest, and the waist that bends."""
    ph = np.random.default_rng(seed + 11).uniform(0, 6.28, 4)
    wave = lambda u, v: off + folds * (np.sin(2 * PI * u * 7 + ph[0] + 5 * v) * step(0.3, 1.0, v) + 0.8 * np.sin(v * 22 + 1.8 * np.sin(4 * PI * u + ph[1])) * step(0.55, 1, v))
    f.add('chest', on(CHEST, PI, 3 * PI, 0.352, -0.205, wave), dress, closed=True, share=share)
    f.add('hips', on(HIPS, PI, 3 * PI, 0.215, low, lambda u, v: off + folds * np.sin(2 * PI * u * 7 + ph[0] + 5)), dress, closed=True, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])), share=share * 0.8)


def bell_sleeve(f, dress, a=0.056, b=0.118, long=0.285, folds=0.010, seed=0, lining=None, start=-0.03):
    """Wide towards the hand, and longer below it."""
    ph = np.random.default_rng(seed + 21).uniform(0, 6.28, 3)

    def g(u, v):
        th = 2 * PI * u
        down = 0.5 - 0.5 * np.cos(th)
        z = lerp(start, -long, v) - 0.075 * down * v ** 2.2
        r = lerp(a, b, v ** 1.7)
        w = folds * v * (np.sin(5 * th + ph[0] + 2 * v) + 0.5 * np.sin(9 * th + ph[1]))
        y = (r * (1 + 0.42 * down * v) + w) * -np.cos(th)
        return np.stack([(r * 0.88 + w) * np.sin(th), y, z], -1)
    f.add('fore_r', g, dress, closed=True, free='B', thick=0.006, mirror='fore_l', share=1.0, fine=1.1, into=0.05)


def wraps(f, joint, loft, z0, z1, dress, off=0.005, turns=8, mirror=None, second=None, share=1.0):
    """Bandages wound around a limb."""
    def g(u, v):
        th = 2 * PI * u
        z = lerp(z0, z1, v)
        q = np.mod(v * turns + u, 1)
        return loft(th, z, off + 0.0035 * (1 - q))

    def d2(d):
        dress(d)
        q = np.mod(d.v * turns + d.u, 1)
        d.h += (1 - q) * 0.0010 - step(0.08, 0.0, np.minimum(q, 1 - q)) * 0.0016
    f.add(joint, g, d2, closed=True, mirror=mirror, second=second, share=share, fine=1.3)


def strip(f, dress, x=0.0, wide=0.09, long=0.75, out=0.168, z=0.02, seed=0, folds=0.006, end=None, share=1.1, second=True, joint='tab', lean=0.0):
    """A band of cloth that hangs in front."""
    ph = np.random.default_rng(seed + 5).uniform(0, 6.28, 2)

    def g(u, v):
        q = (u - 0.5) * wide
        e = end(2 * u - 1) if end else 0
        return np.stack([x + q + lean * v, -out + 0.6 * (np.abs(x + q) ** 2) / 0.17 - 0.016 * np.sin(v * 2.0) + folds * v * np.sin(u * 7 + ph[0] + 2.5 * v), z - v * (long + e)], -1)
    f.add(joint, g, dress, free='LRB', thick=0.0035, face=(0, -1, 0), second=('tab1', lambda p: step(-0.16, -0.36, p[..., 2])) if second else None, share=share)


def sash(f, dress, z=0.05, high=0.085, off=0.022, folds=0.004, loft=None, seed=0, joint='hips', knot=None):
    """Cloth wound around the waist."""
    ph = np.random.default_rng(seed + 41).uniform(0, 6.28, 3)
    f.add(joint, on(loft or HIPS, PI, 3 * PI, z + high / 2, z - high / 2, lambda u, v: off + 0.006 * np.sin(PI * v) + folds * np.sin(v * 17 + 1.3 * np.sin(2 * PI * u + ph[0]))), dress, closed=True, free='TB', thick=0.006, share=1.2, second=('waist', lambda p: step(0.02, 0.18, p[..., 2])))
    if knot is not None:
        f.add(joint, placed(P.dome((0.030, 0.024, 0.030), (0, PI), power=2.6), at(knot[0], knot[1], z)), dress, closed=True, share=1.2)


def bandolier(f, colour=(0.065, 0.034, 0.019), loft=None, off=0.020, wide=0.040, side=1, buckled=0.32, joint='chest', stuff='gold'):
    """A strap from one shoulder to the other hip, all the way around."""
    base = loft or CHEST
    th = np.linspace(0, 2 * PI, 33)
    z = 0.085 - 0.235 * np.sin(th * 1.0 + 0.0) * side
    z = np.clip(z, -0.15, 0.34)
    p, q = base(th, z, off + 0.012 * step(0.22, 0.33, z)), base(th, z, off + 0.05)
    nk = curve(unit(q - p))
    A.strap(f, joint, p, wide, lambda a, t: nk(t), colour, buckle_at=buckled, stuff=stuff)


def tome(f, m, colour=(0.10, 0.022, 0.018), joint='hips', size=1.0):
    """A book with corners of metal and a clasp."""
    a, b, c = 0.055 * size, 0.017 * size, 0.075 * size
    import arms
    arms.slab(f, (a, 0.006, c), m @ at(0, -b, 0), lambda d: (hide(colour)(d), P.border(d, 0.0, 0.0, '', 'gold'), P.groove(d, d.edge() - 0.010, 0.002, 0.001), d.lay('gold', step(0.024, 0.022, d.edge('LR') + d.edge('TB')), tone=0.9)), 0.004, joint)
    arms.slab(f, (a, 0.006, c), m @ at(0, b, 0), hide(colour), 0.004, joint)
    arms.slab(f, (a * 0.94, b, c * 0.95), m, lambda d: (d.lay('cloth', colour=(0.30, 0.24, 0.15)), setattr(d, 'h', d.h + np.sin(np.minimum(d.s, d.t) * 0 + d.at @ (m[:3, 1] * 2600)) * 0.0004)), 0.002, joint, share=0.6)
    f.add(joint, placed(swept([(a * 1.02, -b - 0.008, 0), (a * 1.10, 0, 0), (a * 1.02, b + 0.008, 0)], 0.006, flat=0.6), m), lambda d: d.lay('gold'), closed=True, fine=0.6)


def charm(f, joint, top, long=0.09, seed=0, dress=None, size=(0.010, 0.010, 0.020), mirror=None, colour=(0.05, 0.03, 0.02)):
    """Something small on a cord."""
    x, y, z = top
    f.add(joint, swept([(x, y, z), (x, y, z - long * 0.5), (x, y, z - long)], 0.0022), hide(colour, sew=False), closed=True, fine=0.4, small=True, mirror=mirror)
    f.add(joint, placed(P.dome(size, (0, PI)), at(x, y, z - long - size[2] * 0.7)), dress or bony(), closed=True, fine=0.6, small=True, mirror=mirror)


def flask(f, joint, m, colour, size=1.0, power=0.8, mirror=None):
    s = size
    prof = [(0.006 * s, 0.046 * s), (0.0085 * s, 0.044 * s), (0.0075 * s, 0.024 * s), (0.016 * s, 0.012 * s), (0.021 * s, -0.008 * s), (0.018 * s, -0.026 * s), (0.0005, -0.032 * s)]
    c = np.asarray(colour, float)
    f.add(joint, placed(P.turned(prof), m), lambda d: (d.lay('gem', colour=c * 0.4 + 0.02, power=0.1), d.lay('light', step(0.42, 0.50, d.v + 0.02 * P.noise(d.at, 0.02, 9)), colour=c, power=power), d.lay('wood', step(0.16, 0.13, d.v), colour=(0.14, 0.08, 0.04))), closed=True, mirror=mirror, share=1.1)
    f.add(joint, placed(P.turned([(0.0175 * s, 0.010 * s), (0.0195 * s, 0.005 * s), (0.0175 * s, 0.0)]), m), lambda d: d.lay('gold', tone=0.8), closed=True, fine=0.6, mirror=mirror, small=True)
