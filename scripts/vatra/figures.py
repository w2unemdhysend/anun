"""All figures of VATRA and how they move."""
import math

from mathutils import Matrix, Vector

import dead
import heroes
from rig import MAN, Pose, joints, stick, walk

FIGURES = {'bones': dead.bones, 'crawler': dead.crawler, 'archer': dead.archer, 'mara': dead.mara, 'knight': dead.knight, 'morok': dead.morok, 'warrior': heroes.warrior, 'warlock': heroes.warlock, 'ranger': heroes.ranger, 'cleric': heroes.cleric}


def bones_pose(what, t):
    if what == 'hit':
        a = math.radians(ease(-120.0, 20.0, t * 1.1))
        way = Vector((0.35 * t - 0.1, -math.cos(a), -math.sin(a)))
        return joints(Pose(lift=-0.05 - 0.04 * t, hips=(6 + 8 * t, 0, -12 + 26 * t), chest=(2 + 20 * t, 0, -16 + 36 * t), head=(-6, 0, 10 - 24 * t), foot_r=(-0.17, 0.14 - 0.10 * t, 0), foot_l=(0.15, -0.20, 0),
                           weapon=stick((-0.30 + 0.14 * t, -0.16 - 0.34 * t, 1.62 - 0.60 * ease(0.0, 1.0, t)), way, (1, 0, 0)), hand_l=(0.32, -0.22, 1.04), off=True))
    if what == 'walk':
        kw = walk(t, 0.27, 0.10, lean=10)
        s = math.cos(2 * math.pi * t)
        kw.update(weapon=stick((-0.36, -0.20 + 0.06 * s, 1.02), (-0.15, -0.75, 0.62)), hand_l=(0.27, -0.30 - 0.05 * s, 1.08), off=True, hem=(0, 0.10))
        return joints(Pose(**kw))
    return joints(Pose(lift=-0.04, hips=(4, 0, 6), chest=(10, 0, -10), head=(-6, 4, 6), foot_r=(-0.16, 0.10, 0), foot_l=(0.15, -0.14, 0),
                       weapon=stick((-0.38, -0.20, 0.98), (-0.25, -0.55, 0.75)), hand_l=(0.27, -0.32, 1.08), off=True))


def warrior_pose(what, t):
    if what == 'hit':
        w, a = swept(t)
        return joints(Pose(lift=-0.09, hips=(4, 0, a * 0.16), chest=(8, 0, a * 0.36), head=(0, 0, -a * 0.30), foot_r=(-0.27, 0.14 - 0.10 * t, 0), foot_l=(0.25, -0.18, 0), weapon=w, grip=-0.34,
                           wind=(-0.20 * math.sin(math.pi * t), 0.12), hem=(-0.06 * math.sin(math.pi * t), 0.04)))
    if what == 'walk':
        kw = walk(t, 0.25, 0.10, 0.028, lean=8, swing=7)
        s = math.cos(2 * math.pi * t)
        kw.update(weapon=stick((-0.27, -0.27 + 0.03 * s, 1.02), (-0.42, 0.10, 0.90), (0.2, -1, 0)), grip=-0.36, wind=(0.02 * s, 0.24), hem=(0, 0.10 + 0.06 * abs(s)))
        return joints(Pose(**kw))
    return joints(Pose(lift=-0.05, hips=(3, 0, -10), chest=(5, 0, -8), head=(0, 0, 14), foot_r=(-0.24, 0.12, 0), foot_l=(0.23, -0.14, 0),
                       weapon=stick((-0.26, -0.30, 1.03), (-0.52, 0.02, 0.86), (0.2, -1, 0)), grip=-0.36, wind=(0.03, 0.05)))


def warlock_pose(what, t):
    if what == 'hit':
        k = ease(0.0, 1.0, t * 1.5) if t < 0.67 else 1 - 0.5 * ease(0.0, 1.0, (t - 0.67) * 3)
        q = joints(Pose(lift=-0.05, hips=(4, 0, 14 - 30 * k), chest=(2 + 8 * k, 0, 16 - 34 * k), head=(4, 0, -22 + 44 * k), foot_r=(-0.14, 0.12, 0), foot_l=(0.13, -0.18, 0), weapon=stick((-0.42, -0.10, 1.16), (-0.24, 0.16, 1)),
                        hand_l=(0.40 - 0.24 * k, 0.04 - 0.62 * k, 1.34 + 0.08 * k), wind=(0, 0.05 + 0.15 * k), hem=(0, 0.08)))
        q['fire'] = Matrix.Translation(q['hand_l'].translation + Vector((0, -0.02, 0.045))) @ Matrix.Scale(1 + 0.5 * k, 4)
        return q
    if what == 'walk':
        kw = walk(t, 0.22, 0.08, 0.018, lean=7, swing=6)
        s = math.cos(2 * math.pi * t)
        kw.update(weapon=stick((-0.36, -0.22, 1.12), (-0.06, -0.10, 1)), hand_l=(0.36, -0.36, 1.22), wind=(0, 0.12), hem=(0.03 * s, 0.20 + 0.03 * math.cos(4 * math.pi * t)))
        q = joints(Pose(**kw))
    else:
        q = joints(Pose(lift=-0.02, hips=(2, 0, 6), chest=(4, 0, 6), head=(6, 0, -8), foot_r=(-0.12, 0.05, 0), foot_l=(0.12, -0.08, 0),
                        weapon=stick((-0.38, -0.20, 1.14), (-0.10, -0.06, 1)), hand_l=(0.34, -0.40, 1.30), hem=(0, 0.02)))
    q['fire'] = Matrix.Translation(q['hand_l'].translation + Vector((0, -0.02, 0.045)))
    return q


def ranger_pose(what, t):
    if what == 'hit' and t > 0.5:
        # Let go: the right hand flies back, the bow swings to the front.
        k = (t - 0.5) * 2
        p = Pose(lift=-0.03, hips=(0, 0, 34), chest=(0, 0, 22), head=(0, 0, -48), foot_r=(-0.17, 0.17, 0), foot_l=(0.15, -0.20, 0), hand_l=(0.07, -0.62, 1.42 - 0.03 * k), hand_r=(-0.30 - 0.04 * k, 0.03 + 0.04 * k, 1.44 - 0.12 * k),
                 elbow_r=(-1, 0.55, 0.05), elbow_l=(0.6, 0, -1), wind=(0.05 * k, 0.05))
        q = joints(p)
        q['bow'] = stick(p.hand_l, (-0.14, -0.10 * k, 1), (0.25, -1, 0))
        return q
    if what == 'walk':
        kw = walk(t, 0.31, 0.13, 0.030, lean=12, swing=9)
        s = math.cos(2 * math.pi * t)
        kw.update(hand_l=(0.34, -0.26 - 0.05 * s, 1.06), hand_r=(-0.32, -0.06 + 0.14 * s, 1.02), wind=(0, 0.34), hem=(0, 0.14))
        p = Pose(**kw)
        q = joints(p)
        q['bow'] = stick(p.hand_l, (0.10, 0.42, 0.9), (0.35, -0.9, 0.4))
        return q
    # Drawn: the bow in front, the right hand at the chin.
    p = Pose(lift=-0.03, hips=(0, 0, 34), chest=(0, 0, 24), head=(0, 0, -50), foot_r=(-0.17, 0.17, 0), foot_l=(0.15, -0.20, 0),
             hand_l=(0.06, -0.62, 1.42), hand_r=(-0.13, -0.14, 1.44), elbow_r=(-1, 0.55, 0.25), elbow_l=(0.6, 0, -1), wind=(0, 0.03))
    q = joints(p)
    way = Vector(p.hand_l) - Vector(p.hand_r)
    q['bow'] = stick(p.hand_l, (-0.14, 0, 1), way)
    q['shaft'] = stick(p.hand_r, way)
    return q


def cleric_pose(what, t):
    if what == 'hit':
        k = math.sin(math.pi * min(1.0, 0.15 + t * 0.85))
        return joints(Pose(lift=-0.02, hips=(-2, 0, 0), chest=(-4 - 6 * k, 0, 0), head=(-4 - 14 * k, 0, 0), foot_r=(-0.14, 0.06, 0), foot_l=(0.14, -0.10, 0),
                           weapon=stick((-0.32 + 0.04 * k, -0.30, 1.12 + 0.42 * k), (-0.08 + 0.05 * k, -0.02, 1)), hand_l=(0.42, -0.26, 1.20 + 0.46 * k), wind=(0, 0.04), hem=(0, 0.02)))
    if what == 'walk':
        kw = walk(t, 0.22, 0.08, 0.018, lean=6, swing=5)
        s = math.cos(2 * math.pi * t)
        kw.update(weapon=stick((-0.38, -0.24, 1.10), (-0.05, -0.08, 1)), hand_l=(0.30, -0.24 - 0.06 * s, 1.02), wind=(0, 0.08), hem=(0.03 * s, 0.18 + 0.03 * math.cos(4 * math.pi * t)))
        return joints(Pose(**kw))
    return joints(Pose(lift=-0.02, hips=(0, 0, -5), chest=(2, 0, -6), head=(4, 0, 8), foot_r=(-0.12, 0.05, 0), foot_l=(0.12, -0.08, 0),
                       weapon=stick((-0.40, -0.22, 1.10), (-0.08, -0.03, 1)), hand_l=(0.36, -0.36, 1.18)))


def ease(a, b, t):
    t = max(0.0, min(1.0, t))
    t = t * t * (3 - 2 * t)
    return tuple(p + (q - p) * t for p, q in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * t


def swept(t, r=0.40, z=1.04, start=-128, end=112, tilt=0.12):
    """A two-handed weapon that goes round from the right to the left. Gives its place and the turn of the body."""
    a = math.radians(ease(float(start), float(end), t))
    way = Vector((math.sin(a), -math.cos(a), tilt - 0.30 * math.sin(math.pi * t)))
    b = a * 0.55
    at = Vector((math.sin(b) * r - 0.06, -math.cos(b) * r, z))
    return stick(at, way, (0, 0, 1)), math.degrees(a)


def archer_pose(what, t):
    if what == 'walk':
        kw = walk(t, 0.25, 0.10, lean=8)
        s = math.cos(2 * math.pi * t)
        p = Pose(**kw, hand_l=(0.34, -0.26 - 0.04 * s, 1.02), hand_r=(-0.32, -0.10 + 0.10 * s, 0.98), wind=(0, 0.16), hem=(0, 0.08))
        q = joints(p)
        q['bow'] = stick(p.hand_l, (0.12, 0.35, 0.9), (0.35, -0.9, 0.4))
        return q
    p = Pose(lift=-0.05, hips=(2, 0, 34), chest=(4, 0, 24), head=(2, 0, -52), foot_r=(-0.17, 0.17, 0), foot_l=(0.15, -0.20, 0),
             hand_l=(0.06, -0.60, 1.38), hand_r=(-0.13, -0.13, 1.40), elbow_r=(-1, 0.55, 0.25), elbow_l=(0.6, 0, -1))
    q = joints(p)
    way = Vector(p.hand_l) - Vector(p.hand_r)
    q['bow'] = stick(p.hand_l, (-0.14, 0, 1), way)
    q['shaft'] = stick(p.hand_r, way)
    return q


def crawler_pose(what, t):
    if what == 'hit':
        k = math.sin(math.pi * min(1.0, t * 1.1))
        p = Pose(lift=0.10 * k, hips=(66 - 16 * k, 0, 0), chest=(-10 - 14 * k, 0, 0), head=(-52 + 10 * k, 0, 0), hand_r=(-0.26, -0.58 - 0.12 * k, 0.05 + 0.62 * k * (1 - t)), hand_l=(0.28, -0.42, 0.03), elbow_r=(-1, 0.5, 0.9), elbow_l=(1, 0.5, 0.9))
        q = joints(p, {'hipz': 0.20, 'sh': 0.225})
        for side in 'rl':
            q[f'hand_{side}'] = Matrix.Translation(q[f'hand_{side}'].translation) @ Matrix.Rotation(math.radians(-78), 4, 'X')
        return q
    a = 2 * math.pi * (t if what == 'walk' else 0.1)
    s, c = math.sin(a), math.cos(a)
    reach = lambda q: (-0.42 - 0.20 * math.cos(q), 0.03 + 0.12 * max(0.0, math.sin(q)))
    (ry, rz), (ly, lz) = reach(a), reach(a + math.pi)
    p = Pose(lift=0, hips=(74, 7 * s, 9 * c), chest=(-6, 4 * s, -12 * c), head=(-58, 0, 10 * c),
             hand_r=(-0.30, ry, rz), hand_l=(0.30, ly, lz), elbow_r=(-1, 0.5, 0.9), elbow_l=(1, 0.5, 0.9))
    q = joints(p, {'hipz': 0.20, 'sh': 0.225})
    for side in 'rl':
        # The hands lie flat and pull.
        h = q[f'hand_{side}'].translation
        q[f'hand_{side}'] = Matrix.Translation(h) @ Matrix.Rotation(math.radians(-78), 4, 'X')
    return q


def mara_pose(what, t):
    if what == 'hit':
        k = ease(0.0, 1.0, t)
        p = Pose(lift=0.20 - 0.10 * k, hips=(10 + 14 * k, 0, 0), chest=(0 + 26 * k, 0, 10 - 20 * k), head=(-8 - 14 * k, 0, 0), hand_r=(-0.42 + 0.30 * k, -0.20 - 0.48 * k, 1.86 - 0.80 * k), hand_l=(0.44 - 0.30 * k, -0.22 - 0.44 * k, 1.78 - 0.60 * k),
                 elbow_r=(-1, 0.2, 0.1), elbow_l=(1, 0.2, 0.1), wind=(0, 0.22 + 0.22 * k))
        return joints(p, {'ua': 0.32, 'fa': 0.33})
    a = 2 * math.pi * t
    b = 0.04 * math.sin(a)
    p = Pose(lift=0.16 + b, hips=(14, 0, 0), chest=(16, 0, 5 * math.sin(a)), head=(-16, 6, 0), hand_r=(-0.30, -0.58, 1.34 + b * 1.5), hand_l=(0.33, -0.46, 1.20 - b),
             elbow_r=(-1, 0, -0.4), elbow_l=(1, 0, -0.4), wind=(0.05 * math.cos(a), 0.30 + 0.05 * math.sin(a)))
    return joints(p, {'ua': 0.32, 'fa': 0.33})


def knight_pose(what, t):
    if what == 'hit':
        # Over the head and down in front.
        a = math.radians(ease(-150.0, -8.0, t * 1.15))
        way = Vector((-0.10, -math.cos(a) if a > -math.pi / 2 else -math.cos(a), -math.sin(a)))
        at = Vector((-0.06, -0.20 - 0.26 * max(0, math.cos(a)), 1.58 - 0.62 * ease(0.0, 1.0, t * 1.15)))
        return joints(Pose(lift=-0.06 - 0.10 * t, hips=(4 + 12 * t, 0, 0), chest=(-10 + 34 * t, 0, 0), head=(2 - 14 * t, 0, 0), foot_r=(-0.25, 0.20, 0), foot_l=(0.24, -0.26, 0),
                           weapon=stick(at, way, (0, 0, 1)), grip=-0.28, elbow_r=(-1, -0.2, 0.1), elbow_l=(1, -0.2, 0.1), wind=(0, 0.05 + 0.28 * math.sin(math.pi * t))))
    if what == 'walk':
        kw = walk(t, 0.24, 0.09, 0.026, lean=8, swing=7)
        s = math.cos(2 * math.pi * t)
        kw.update(weapon=stick((-0.30, -0.24, 1.00), (-0.30, 0.42, 0.86), (0.2, -1, 0.3)), grip=-0.30, wind=(0.02 * s, 0.20), hem=(0, 0.10))
        return joints(Pose(**kw))
    return joints(Pose(lift=-0.06, hips=(4, 0, 10), chest=(8, 0, 8), head=(2, 0, -12), foot_r=(-0.25, 0.10, 0), foot_l=(0.24, -0.14, 0),
                       weapon=stick((-0.20, -0.34, 1.06), (-0.62, -0.10, 0.80), (0.3, -1, 0)), grip=-0.30, wind=(0.04, 0.05)))


def morok_pose(what, t):
    if what == 'hit':
        k = ease(0.0, 1.0, t * 1.1)
        p = Pose(lift=0.20 - 0.16 * k, hips=(2 + 10 * k, 0, 0), chest=(-6 + 26 * k, 0, 0), head=(0 + 4 * k, 0, 0), hand_r=(-0.62 + 0.24 * k, -0.24 - 0.50 * k, 2.10 - 1.62 * k), hand_l=(0.62 - 0.24 * k, -0.24 - 0.50 * k, 2.10 - 1.62 * k),
                 elbow_r=(-1, 0.2, 0.2), elbow_l=(1, 0.2, 0.2), wind=(0, 0.05 + 0.14 * k))
        q = joints(p, {'ua': 0.52, 'fa': 0.52, 'sh': 0.34, 'neck': 0.42, 'shz': 0.30})
        q['heart'] = q['chest'] @ Matrix.Translation((0, -0.02, -0.10))
        return q
    a = 2 * math.pi * t
    b = 0.03 * math.sin(a)
    p = Pose(lift=0.10 + b, hips=(4, 0, 0), chest=(12, 0, 3 * math.sin(a)), head=(6, 4 * math.sin(a), 0), hand_r=(-0.62, -0.44, 0.86 + b), hand_l=(0.62, -0.44, 0.92 - b),
             elbow_r=(-1, 0.4, 0.35), elbow_l=(1, 0.4, 0.35), wind=(0.02 * math.cos(a), 0.06 + 0.02 * math.sin(a)))
    q = joints(p, {'ua': 0.52, 'fa': 0.52, 'sh': 0.34, 'neck': 0.42, 'shz': 0.30})
    q['heart'] = q['chest'] @ Matrix.Translation((0, -0.02, -0.10))
    return q


#: How much larger than a man of 1.85 m.
SIZE = {'knight': 1.72, 'morok': 2.55, 'crawler': 1.05, 'mara': 1.08}


def pose(kind, what='stand', t=0.0):
    k = Matrix.Scale(SIZE.get(kind, 1.0), 4)
    return {joint: k @ m for joint, m in globals()[f'{kind}_pose'](what, float(t)).items()}
