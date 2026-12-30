"""The leather wing: a hand with long fingers and torn skin between them, a small body in fur, large ears."""
import math

import numpy as np

import hides
import plates as P
from plates import PI, ball, cast, curve, join, lerp, less, limb, soft, spun, step, swept, unit
from rest import WING, WINGS
from skin import REST, Creep, chained, down, half, mirrored, one, spot

PT = {k: np.array([x, -z, WING]) for k, (x, z) in WINGS.items()}
#: The left wing is made, the right one is its mirror.
OTHER = {'l5a': 'l1a', 'l5b': 'l1b', 'l6a': 'l2a', 'l6b': 'l2b', 'l7a': 'l3a', 'l7b': 'l3b', 's3': 's1', 's4': 's2', 'wing_l': 'wing_r', 'wing_l1': 'wing_r1', 'wing_l2': 'wing_r2', 'l8a': 'l4a', 'l8b': 'l4b', 'ear_l': 'ear_r'}
FUR, SKIN_, THIN = (0.060, 0.040, 0.029), (0.052, 0.027, 0.023), (0.200, 0.080, 0.055)


def finger(n):
    a, b, c = PT['wrist'], PT['k' + n], PT['t' + n]
    return lambda v: np.where(np.asarray(v)[..., None] <= 0.5, a + (b - a) * (np.clip(v, 0, 0.5) * 2)[..., None], b + (c - b) * (np.clip(np.asarray(v) - 0.5, 0, 0.5) * 2)[..., None])


def hemmed(v, u, deep):
    """The hem runs in a bow from one finger to the next."""
    return np.where(v <= 0.5, v, 0.5 + (v - 0.5) * (1 - deep * np.sin(PI * np.clip(u, 0, 1)) ** 0.8))


def between(a, b, deep, bulge):
    def f(u, v):
        t = hemmed(np.asarray(v, float), u, deep)
        p = lerp(finger(a)(t), finger(b)(t), np.asarray(u, float)[..., None])
        return p + np.array([0, 0, 1.0]) * (bulge * np.sin(PI * np.clip(u, 0, 1)) * np.sin(PI * 0.5 * np.clip(t * 1.4, 0, 1)))[..., None]
    f.face = (0, 0, 1)
    return f


def web(d, n, holes=0.55, fan=0.5):
    """Skin between fingers: folds that run with them, veins that part, and what time has torn out of it."""
    u, v = d.u, d.v
    big, fine = P.noise(d.p, 0.16, 601 + n, 4), P.noise(d.p, 0.016, 605 + n, 3)
    # Veins: each parts twice on its way to the hem.
    vein = np.zeros(u.shape)
    for lines, start, wide in ((3, 0.0, 0.0038), (6, 0.25, 0.0027), (12, 0.52, 0.0018)):
        x = u * lines + 0.30 * P.noise(d.p, 0.13, 611 + n + lines, 2) * (0.4 + v)
        q = np.abs(np.mod(x, 1) - 0.5) / lines * np.maximum(d.wide, 0.1)
        vein = np.maximum(vein, np.exp(-(q / wide) ** 2) * step(start, start + 0.12, v))
    net = np.clip(1 - np.abs(P.noise(d.p, 0.060, 621 + n, 3)) * 9, 0, 1)
    # Folds across, where it is pushed together when the wing closes.
    fold = np.sin((d.s + 0.02 * big) / 0.0135 * PI) * step(0.9, 0.1, v)
    thin = np.clip(step(0.1, 0.9, v) * 0.55 + step(-0.1, 0.9, big) * 0.5, 0, 1)
    c = lerp(np.asarray(SKIN_), np.asarray(THIN), (thin * 0.85)[..., None])
    c = c * (1 + 0.20 * fine + 0.16 * big)[..., None]
    c = lerp(c, np.asarray((0.018, 0.007, 0.008)), np.clip(vein * 0.90 + net * 0.34, 0, 0.94)[..., None])
    # Holes, the most of them near the hem; what stands around them is dry and pale.
    e = (1 - v) * d.long
    w = P.noise(d.p * np.array([1, 0.62, 1]), 0.120, 631 + n, 3) + 0.30 * P.noise(d.p, 0.020, 637 + n, 2) - lerp(1.15, 0.36, holes) - np.clip(e / 0.36, 0, 1) * 0.34 - vein * 0.22
    rag = e - 0.050 * np.clip(0.35 + P.noise(np.stack([d.s, d.s * 0, d.s * 0], -1), 0.045, 641 + n, 3) * 1.5, 0, 1.6) - 0.004 * P.noise(d.p, 0.006, 645 + n, 2)
    side = np.minimum(u, 1 - u) * np.maximum(d.wide, 0.05)
    w = np.where(side < 0.008, -1.0, w)
    d.alpha = np.minimum(d.alpha, np.minimum(step(0.015, -0.015, w), step(-0.0012, 0.0012, rag + step(0.012, 0.0, side) * 0.02))).astype(np.float32)
    dry = np.clip(step(-0.16, -0.02, w) + step(0.018, 0.002, rag), 0, 1)
    c = lerp(c, np.asarray((0.255, 0.150, 0.095)), (dry * 0.55)[..., None])
    d.lay('plain', 1.0, colour=c, rough=0.62 - 0.12 * thin)
    d.h += vein * 0.0022 + net * 0.0006 + fold * 0.0006 + 0.0006 * fine
    # A little of any light behind it comes through where it is thin.
    d.shine = (thin * 0.030 * (1 - 0.7 * vein)).astype(np.float32)


def wings(f):
    near, low = np.linspace(0, 1, 11), np.linspace(0, 1, 5)
    level = lambda v: (np.asarray(v) > 0.5 + 1e-6).astype(int)

    def pair(names):
        return names, lambda p, u, v: (level(v), level(v) + 2, np.clip(u, 0, 1))
    both = lambda g: [(mirrored_up(g), OTHER)]

    def mirrored_up(g):
        q = mirrored(g)
        q.face = (0, 0, 1)
        return q
    for n, (a, b, fa, fb, deep) in enumerate((('3', '4', 'l5', 'l6', 0.44), ('4', '5', 'l6', 'l7', 0.42))):
        g = between(a, b, deep, 0.022)
        f.put(pair([fa + 'a', fa + 'b', fb + 'a', fb + 'b']), g, lambda d, n=n: web(d, n), also=both(g), us=(np.linspace(0, 1, 9), np.linspace(0, 1, 4)), vs=(near, low), face=(0, 0, 1), share=1.0, lit=1)

    # Between the last finger and the elbow, and between the elbow and the body.
    e, x, s, w = PT['elbow'], PT['hem'], PT['shoulder'], PT['wrist']

    def outer(u, v):
        t = hemmed(np.asarray(v, float), u, 0.24)
        p = lerp(finger('5')(t), e + (x - e) * t[..., None], np.asarray(u, float)[..., None])
        return p + np.array([0, 0, 0.026]) * (np.sin(PI * np.clip(u, 0, 1)) * np.sin(PI * 0.5 * t))[..., None]
    outer.face = (0, 0, 1)
    flank = curve([s + (-0.010, 0, -0.030), (0.078, 0.060, 0.395), (0.066, 0.190, 0.350), (0.090, 0.330, 0.338), spot(REST['bat']['tips']['l8'])])

    def inner(u, v):
        t = hemmed(np.asarray(v, float), u, 0.22)
        p = lerp(e + (x - e) * t[..., None], np.where(np.asarray(v)[..., None] <= 0, s, flank(np.clip(t, 0, 1))[..., :3]), np.asarray(u, float)[..., None])
        return p + np.array([0, 0, 0.018]) * (np.sin(PI * np.clip(u, 0, 1)) * np.sin(PI * 0.5 * t))[..., None]
    inner.face = (0, 0, 1)
    # The upper edge lies on the arm: there only the joint of the skin pulls, and that one keeps to the arm.
    f.put((['l7a', 'l7b', 's4'], lambda p, u, v: (level(v), np.full(len(p), 2), np.where(v < 0.02, 1.0, np.clip(u, 0, 1)))), outer, lambda d: web(d, 2, 0.45), also=both(outer), us=(np.linspace(0, 1, 9), np.linspace(0, 1, 4)), vs=(near, low), face=(0, 0, 1), share=1.0, lit=1)
    f.put((['s3', 'chest', 'hips', 'l8b'], lambda p, u, v: (np.zeros(len(p), int), 1 + (v > 0.42).astype(int) + (v > 0.80).astype(int), np.where(v < 0.02, 0.0, np.clip(u, 0, 1)))), inner, lambda d: web(d, 3, 0.30), also=both(inner), us=(np.linspace(0, 1, 9), np.linspace(0, 1, 4)), vs=(near, low), face=(0, 0, 1), share=0.9, lit=1)

    # In front of the elbow.
    at = 0.60
    arm = lambda u: np.where(np.asarray(u)[..., None] < at, w + (e - w) * (np.clip(u, 0, at) / at)[..., None], e + (s - e) * ((np.clip(u, at, 1) - at) / (1 - at))[..., None])

    def lead(u, v):
        edge = w + (s - w) * np.asarray(u, float)[..., None] + np.array([0, -1.0, 0]) * (0.030 - 0.045 * np.sin(PI * np.clip(u, 0, 1)))[..., None] * np.sin(PI * np.clip(u, 0.0, 1))[..., None]
        return lerp(arm(u), edge, np.asarray(v, float)[..., None])
    lead.face = (0, 0, 1)

    def plain_web(d):
        web(d, 4, 0.0)
        d.alpha = np.ones_like(d.alpha)
    f.put((['wing_l1', 'wing_l'], lambda p, u, v: (np.zeros(len(p), int), np.ones(len(p), int), lerp((u > at + 1e-6).astype(float), np.clip(u, 0, 1), np.clip(v, 0, 1)))), lead, plain_web, also=both(lead), us=(np.linspace(0, 1, 6), [0, at, 1]), vs=([0, 0.5, 1], [0, 1]), face=(0, 0, 1), share=0.7, lit=1)

    # Between the legs.
    a, b = spot(REST['bat']['tips']['l4']), spot(REST['bat']['tips']['l8'])

    def tail(u, v):
        t = np.asarray(v, float) * (1 - 0.30 * np.sin(PI * np.clip(u, 0, 1)))
        top = lerp(np.array([-0.040, 0.205, 0.335]), np.array([0.040, 0.205, 0.335]), np.asarray(u, float)[..., None])
        return lerp(top, lerp(a, b, np.asarray(u, float)[..., None]), t[..., None])
    f.put((['l4b', 'l8b', 'hips'], lambda p, u, v: (np.where(v < 0.3, 2, 0), np.where(v < 0.3, 2, 1), np.where(v < 0.3, 0.0, np.clip(u, 0, 1)))), tail, lambda d: web(d, 5, 0.35), us=(np.linspace(0, 1, 6), [0, 0.5, 1]), vs=(np.linspace(0, 1, 5), [0, 1]), face=(0, 0, 1), share=0.7, lit=1)

    # The bones: one picture for all of them.
    def bony(d):
        c = np.asarray(SKIN_) * 1.25
        d.lay('chitin', colour=c, dark=(0.016, 0.010, 0.010), old=0.8, rough=0.50, rings=step(0.10, 0.02, d.v) * 0.5 + step(0.92, 0.99, d.v) * 0.5)
        d.h += 0.0010 * P.noise(np.stack([d.u * 0.08, d.t * 0.25, d.u * 0], -1), 0.02, 651, 3) + 0.0006 * np.sin(d.t / 0.006 * PI) * step(0.15, 0.3, d.v) * step(0.8, 0.7, d.v)
        d.lay('bone', step(0.55, 0.95, P.noise(d.at, 0.06, 655, 3)) * 0.5, colour=(0.30, 0.22, 0.15), old=0.8)
    up = np.array([0, 0, 0.004])

    def tube(a, b, r0, r1, knob=1.45):
        a, b = np.asarray(a, float) + up, np.asarray(b, float) + up
        bow = np.cross(unit(b - a), [0, 0, 1.0]) * np.linalg.norm(b - a) * 0.022
        r = lambda t: lerp(r0, r1, t) * (1 + (knob - 1) * np.exp(-(t / 0.07) ** 2) + (knob - 1) * np.exp(-((1 - t) / 0.06) ** 2) - 0.12 * np.sin(PI * t))
        return swept([a, (a + b) / 2 + bow, b], r, 0.95, up=(0, 0, 1), tips=(0.03, 0.03))
    rods = [('wing_l', s + (-0.02, 0, -0.006), e, 0.0215, 0.0155), ('wing_l1', e, w, 0.0165, 0.0115)]
    for n, k in (('3', 'l5'), ('4', 'l6'), ('5', 'l7')):
        rods += [(k + 'a', w, PT['k' + n], 0.0086, 0.0066), (k + 'b', PT['k' + n], PT['t' + n], 0.0068, 0.0026)]
    hip, knee, foot = (spot(REST['bat'][q][j]) for q, j in (('at', 'l8a'), ('at', 'l8b'), ('tips', 'l8')))
    rods += [('l8a', hip, knee, 0.0135, 0.0090), ('l8b', knee, foot, 0.0090, 0.0060)]
    # The second finger lies against the third one.
    rods += [('l5a', w, lerp(PT['wrist'], PT['k3'], 0.80) + (0, -0.030, 0), 0.0066, 0.0030)]
    shapes = [(j, tube(a, b, r0, r1)) for j, a, b, r0, r1 in rods]
    also = [(g, {'wing_l1': j}) for i, (j, g) in enumerate(shapes) if i != 1] + [(mirrored(g), {'wing_l1': OTHER[j]}) for j, g in shapes]
    f.put('wing_l1', shapes[1][1], bony, also=also, us=(np.linspace(0, 1, 7), np.linspace(0, 1, 4)), vs=([0, 0.03, 0.10, 0.5, 0.90, 0.97, 1], [0, 1]), closed=True, share=1.2, lit=2)

    # The thumb with its claw, and claws on the feet.
    def claw(d):
        d.lay('chitin', colour=(0.055, 0.036, 0.028), dark=(0.012, 0.009, 0.008), rough=0.32)
        d.lay('bone', step(0.72, 1, d.v) * 0.7, colour=(0.30, 0.22, 0.15), old=0.6)
    hook = lambda a, way, down_, l, r: swept([a, np.asarray(a) + np.asarray(way) * l * 0.5 + (0, 0, l * 0.10), np.asarray(a) + np.asarray(way) * l * 0.92 - np.asarray(down_) * l * 0.10, np.asarray(a) + np.asarray(way) * l * 1.02 - np.asarray(down_) * l * 0.42], soft((0, r), (0.45, r * 0.8), (0.6, r * 1.05), (1, r * 0.05)), up=(1, 0, 0))
    thumb = hook(w + (0, 0, 0.004), unit(np.array([0.35, -1.0, 0.25])), np.array([0, 0, 1.0]), 0.105, 0.0085)
    toes = [hook(foot + (0.006 * i, -0.004, 0), unit(np.array([0.25 * i, 1.0, 0.1])), np.array([0, 0, 1.0]), 0.050, 0.0048) for i in (-1, 0, 1)]
    also = [(mirrored(thumb), {'wing_l2': 'wing_r2'})] + [(g, {'wing_l2': 'l8b'}) for g in toes] + [(mirrored(g), {'wing_l2': 'l4b'}) for g in toes]
    f.put('wing_l2', thumb, claw, also=also, us=np.linspace(0, 1, 6), vs=np.linspace(0, 1, 6), closed=True, small=True, share=0.9, lit=2)


def fur(d, colour=FUR, n=0):
    """Short hair that lies backwards."""
    lie = P.noise(np.stack([d.u * d.wide * 1.0, d.t * 0.16, d.u * 0], -1), 0.011, 661 + n, 3)
    big = P.noise(d.at, 0.09, 665 + n, 3)
    d.lay('plain', colour=np.asarray(colour) * (1 + 0.55 * lie + 0.35 * big)[..., None], rough=0.88)
    d.lay('plain', step(0.25, 0.8, lie) * 0.6, colour=np.broadcast_to(np.asarray((0.150, 0.105, 0.072)), (*d.u.shape, 3)), rough=0.88)
    d.h += lie * 0.0022 + big * 0.0015


def body(f):
    def torso(p):
        m = p * 1.0
        m[..., 0] = np.abs(p[..., 0])
        t = ball(m, (0, -0.045, 0.365), (0.092, 0.135, 0.092))
        t = join(t, ball(m, (0.050, -0.065, 0.405), (0.052, 0.072, 0.048)), 0.04)
        t = join(t, ball(m, (0, 0.110, 0.338), (0.066, 0.140, 0.066)), 0.06)
        t = join(t, ball(m, (0, -0.165, 0.410), (0.056, 0.060, 0.056)), 0.04)
        # The keel of the breast, to which the wings are bound.
        t = join(t, limb(m, (0, -0.120, 0.300), (0, 0.020, 0.278), 0.016), 0.04)
        return less(t, limb(m, (0.055, -0.100, 0.290), (0.050, 0.030, 0.282), 0.018), 0.03)

    def coat(d):
        fur(d)
        y, z = d.at[..., 1], d.at[..., 2]
        # Ribs show through on the sides.
        rib = np.sin((y + 0.25 * z) / 0.0165 * PI) * step(-0.10, -0.02, y) * step(0.10, 0.03, y) * step(0.6, 0.2, np.abs(d.n[..., 2]))
        d.h += rib * 0.0030
        d.lay('plain', step(0.36, 0.29, z) * 0.45, colour=np.broadcast_to(np.asarray((0.115, 0.078, 0.052)), (*d.u.shape, 3)), rough=0.9)
        d.lay('skin', step(0.20, 0.24, y) * 0.8, colour=(0.10, 0.050, 0.042), rough=0.6)
    a, b = half(cast(torso, (0, 0.010, 0.350), far=0.40, fine=(180, 200), turn=spun(90, 0, 0)))
    f.put(chained(['chest', 'hips'], lambda p, u, v: step(0.02, 0.16, p[:, 1])), a, coat, also=[(b, {})], us=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 13), np.linspace(0, 1, 6)), share=1.25)

    # Longer hair stands out of the coat: a ruff around the neck and two rings behind it.
    def ruff(d):
        d.lay('bristle', colour=(0.050, 0.033, 0.024), tip=(0.230, 0.165, 0.110))
        hides.fringe(d, 95, (0.45, 1.0), 0.10, 0.0036, 41, curl=0.5, ends=0.0)

    def ring(y, z, rx, rz, l, back):
        def g(u, v):
            a = 2 * PI * np.asarray(v, float)
            o = np.stack([np.sin(a), 0 * a, np.cos(a)], -1)
            q = np.asarray(u, float)[..., None]
            return np.array([0, y, z]) + o * np.array([rx, 1, rz]) + (o * (1 - back) + np.array([0, back, -0.10])) * q * l
        g.face = None
        return g
    rings = [ring(-0.170, 0.415, 0.050, 0.050, 0.085, 0.62), ring(-0.115, 0.390, 0.080, 0.078, 0.090, 0.78), ring(-0.020, 0.362, 0.086, 0.084, 0.080, 0.88), ring(0.080, 0.342, 0.066, 0.066, 0.075, 0.90)]
    also = [(g, {'chest': 'hips'} if i == 2 else {}) for i, g in enumerate(rings[1:])]
    for g in rings:
        del g.face
    f.put('chest', rings[0], ruff, also=also, us=[0, 1], vs=(np.linspace(0, 1, 13), np.linspace(0, 1, 7)), airy=True, share=1.3)


def head(f):
    def skull(p):
        m = p * 1.0
        m[..., 0] = np.abs(p[..., 0])
        t = ball(m, (0, -0.240, 0.462), (0.064, 0.082, 0.064))
        t = join(t, ball(m, (0.030, -0.262, 0.442), (0.038, 0.048, 0.036)), 0.02)
        t = join(t, ball(m, (0, -0.318, 0.436), (0.040, 0.046, 0.032)), 0.028)
        t = join(t, limb(m, (0.013, -0.328, 0.470), (0.048, -0.284, 0.492), 0.010, 0.015), 0.014)
        # The leaf on its nose.
        t = join(t, ball(m, (0, -0.352, 0.462), (0.020, 0.010, 0.030)), 0.012)
        t = join(t, ball(m, (0.012, -0.362, 0.446), (0.013, 0.010, 0.012)), 0.006)
        t = less(t, ball(m, (0.043, -0.310, 0.470), 0.015), 0.010)
        t = less(t, ball(m, (0.009, -0.374, 0.446), 0.0052), 0.004)
        return np.maximum(t, 0.414 - 0.20 * (p[..., 1] + 0.30) - p[..., 2])

    def lower(p):
        m = p * 1.0
        m[..., 0] = np.abs(p[..., 0])
        t = limb(m, (0.036, -0.232, 0.405), (0.017, -0.340, 0.402), 0.015, 0.011)
        t = join(t, ball(m, (0, -0.300, 0.398), (0.030, 0.052, 0.013)), 0.012)
        return np.maximum(t, p[..., 2] - (0.4125 - 0.20 * (p[..., 1] + 0.30)))

    def hairy(d, upper=True):
        fur(d, n=3)
        y, z = d.at[..., 1], d.at[..., 2]
        bare = np.clip(step(-0.300, -0.328, y) + step(0.42, 0.40, z) * 0.4, 0, 1)
        d.lay('skin', bare * 0.95, colour=(0.120, 0.052, 0.046), rough=0.5)
        d.h += bare * P.noise(d.at, 0.007, 671, 2) * 0.0012
        d.lay('skin', bare * step(0.2, 0.7, P.noise(d.at, 0.02, 675, 3)) * 0.7, colour=(0.030, 0.016, 0.016), rough=0.5)
        inner = step(0.75, 0.92, (-1 if upper else 1) * d.n[..., 2]) * step(-0.215, -0.235, y)
        d.lay('skin', inner, colour=(0.19, 0.040, 0.040), rough=0.3)
    ways = dict(far=0.3, fine=(160, 170), turn=spun(90, 0, 0))
    a, b = half(cast(skull, (0, -0.270, 0.445), **ways))
    f.put('head', a, hairy, also=[(b, {})], us=(np.linspace(0, 1, 9), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 15), np.linspace(0, 1, 7)), share=1.9)
    a, b = half(cast(lower, (0, -0.292, 0.402), **ways))
    f.put('jaw', a, lambda d: hairy(d, False), also=[(b, {})], us=(np.linspace(0, 1, 6), [0, 0.4, 1]), vs=(np.linspace(0, 1, 9), [0, 0.4, 0.75, 1]), share=1.4)

    def eye(d):
        d.lay('gem', colour=(0.020, 0.010, 0.006), power=0.0)
        k = -d.n[..., 1] * 0.8 + 0.6 * np.abs(d.n[..., 0])
        d.lay('light', step(0.45, 0.85, k), colour=(1.0, 0.36, 0.05), power=0.42)
    f.put('head', P.dome((1, 1, 1), (0, PI)), eye, copies=[P.at(s * 0.0385, -0.3035, 0.4695, None, 0.0098) for s in (-1, 1)], closed=True, us=(np.linspace(0, 1, 8), np.linspace(0, 1, 5)), vs=(np.linspace(0, 1, 6), np.linspace(0, 1, 4)), share=0.03)

    # Teeth: two long ones above, two below, small ones between.
    def tooth(d):
        d.lay('bone', colour=(0.60, 0.50, 0.36), old=0.4)
    peg = lambda x, y, z, l, r, up=-1: swept([(x, y, z), (x * 1.04, y - 0.003, z + up * l * 0.55), (x * 0.98, y + 0.003, z + up * l)], soft((0, r), (0.5, r * 0.7), (1, r * 0.05)), up=(1, 0, 0))
    pegs = [peg(s * 0.0175, -0.350, 0.424, 0.030, 0.0050) for s in (1, -1)] + [peg(s * 0.0130, -0.342, 0.408, 0.019, 0.0040, 1) for s in (1, -1)]
    f.put('head', pegs[0], tooth, also=[(pegs[1], {}), (pegs[2], {'head': 'jaw'}), (pegs[3], {'head': 'jaw'})], us=np.linspace(0, 1, 5), vs=[0, 0.5, 1], closed=True, small=True, share=1.0)

    # The ears are the largest thing of it: a leaf, rolled in at its root, with ribs across.
    root = spot(REST['bat']['at']['ear_l'])
    R = spun(-14, 22, -28)

    def ear(u, v):
        x = (np.asarray(u, float) - 0.5) * 2
        t = np.asarray(v, float)
        w = 0.074 * np.interp(t, [0, 0.12, 0.35, 0.6, 0.85, 1.0], [0.42, 0.72, 1.0, 0.86, 0.42, 0.015])
        roll = lerp(1.75, 0.55, step(0, 0.6, t)) * (0.7 + 0.3 * np.abs(x))
        px = np.sin(x * roll) / np.maximum(roll, 1e-3) * w
        py = -(1 - np.cos(x * roll)) / np.maximum(roll, 1e-3) * w + 0.040 * t * t
        p = np.stack([px, py, t * 0.215 - 0.010], -1)
        return p @ R.T + root
    ear.face = R @ np.array([0, 1.0, 0])

    def shell(d):
        u, v = np.abs(d.u - 0.5) * 2, d.v
        fine = P.noise(d.p, 0.012, 681, 3)
        thin = step(0.10, 0.55, v) * step(1.0, 0.55, u)
        c = lerp(np.asarray(SKIN_) * 1.2, np.asarray((0.230, 0.085, 0.062)), (thin * 0.75)[..., None]) * (1 + 0.25 * fine)[..., None]
        rib = np.sin((d.v + 0.10 * u * u) * 46) * step(0.92, 0.6, u) * step(0.05, 0.2, v) * step(0.95, 0.75, v)
        vein = np.exp(-((u - 0.45 * (1 - v)) / 0.05) ** 2) + np.exp(-(u / 0.05) ** 2) * 0.8
        c = lerp(c, np.asarray((0.030, 0.013, 0.013)), np.clip(vein * 0.55, 0, 0.8)[..., None])
        d.lay('plain', colour=c, rough=0.60)
        d.h += rib * 0.0013 + vein * 0.0012 + step(0.86, 1.0, u) * 0.002
        # Notches in its edge.
        edge = np.minimum((1 - u) * 0.07, (1 - v) * 0.215)
        n = P.noise(np.stack([v * 0.215 + (d.u > 0.5) * 3, v * 0, v * 0], -1), 0.05, 685, 3)
        d.alpha = np.minimum(d.alpha, step(-0.001, 0.001, edge - 0.012 * np.clip(n * 2.2 - 0.55, 0, 1.5))).astype(np.float32)
        d.shine = (thin * 0.035).astype(np.float32)
    m = mirrored(ear)
    m.face = ear.face * np.array([-1, 1, 1])
    f.put('ear_l', ear, shell, also=[(m, {'ear_l': 'ear_r'})], us=(np.linspace(0, 1, 9), [0, 0.25, 0.5, 0.75, 1]), vs=(np.linspace(0, 1, 9), [0, 0.35, 0.7, 1]), face=ear.face, share=1.3, lit=4)


def bat():
    f = Creep('bat', 1024, (7000, 1500), far=0.22, seed=231)
    # Its skin wears the colours of serpent.py's `plain`.
    import serpent  # noqa: F401
    wings(f)
    body(f)
    head(f)
    return f
