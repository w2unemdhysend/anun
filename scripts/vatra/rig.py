"""How a figure stands and moves. Everything is counted from the ground between its feet; it looks to -y, its right hand is at -x."""
import math

from mathutils import Matrix, Vector

from sculpt import bend, euler, frame

MAN = dict(hip=0.115, hipz=0.95, thigh=0.455, shin=0.455, waist=0.20, neck=0.37, sh=0.245, shz=0.285, ua=0.29, fa=0.27)
T = Matrix.Translation


def stick(at, way, front=(0, -1, 0)):
    """A weapon: +z runs along it, `at` is where the right hand holds it, -y is its front."""
    at, way = Vector(at), Vector(way).normalized()
    return frame(at, at - way, Vector(front))


class Pose:
    def __init__(self, **kw):
        self.lift = 0.0
        self.sway = (0, 0)
        self.hips = self.chest = self.head = (0, 0, 0)
        self.hand_r, self.hand_l = (-0.34, -0.12, 0.92), (0.34, -0.12, 0.92)
        self.foot_r, self.foot_l = (-0.13, 0, 0), (0.13, 0, 0)
        self.toe_r = self.toe_l = 0.0
        self.weapon = self.off = None
        self.grip = None
        self.wind = (0, 0)
        self.hem = (0, 0)
        self.elbow_r, self.elbow_l = (-0.7, 0.6, -0.4), (0.7, 0.6, -0.4)
        self.phase = 0
        self.__dict__.update(kw)


def shear(sx, sy):
    """Cloth that is held at the top and hangs behind at the bottom."""
    m = Matrix.Identity(4)
    m[0][2], m[1][2] = -sx, -sy
    return m


def joints(p, size=MAN):
    s = {**MAN, **size}
    out = {'root': Matrix.Identity(4)}
    hips = T((p.sway[0], p.sway[1], s['hipz'] + p.lift)) @ euler(*p.hips)
    chest = hips @ T((0, 0, s['waist'])) @ euler(*p.chest)
    head = chest @ T((0, -0.01, s['neck'])) @ euler(*p.head)
    out.update(hips=hips, chest=chest, head=head)
    # Cloth hangs down whatever the body does.
    top = chest @ Vector((0, 0, s['neck'] - 0.04))
    turn = euler(0, 0, p.hips[2] + p.chest[2])
    out['cloak'] = T(top) @ turn @ shear(*p.wind)
    waist = hips @ Vector((0, 0, 0.10))
    out['robe'] = T(waist) @ euler(0, 0, p.hips[2]) @ shear(*p.hem)
    if p.weapon is not None:
        out['weapon'] = p.weapon
        p.hand_r = p.weapon.translation
        if p.grip is not None:
            p.hand_l = p.weapon @ Vector((0, 0, p.grip))
    for side, sign in (('r', -1), ('l', 1)):
        a = chest @ Vector((sign * s['sh'], 0, s['shz']))
        e, h = bend(a, getattr(p, f'hand_{side}'), s['ua'], s['fa'], getattr(p, f'elbow_{side}'))
        out[f'arm_{side}'] = frame(a, e)
        out[f'fore_{side}'] = frame(e, h, Vector((0, 0, 1)) if abs((e - h).normalized().z) < 0.7 else Vector((0, -1, 0)))
        m = out[f'fore_{side}'].copy()
        m.translation = h
        out[f'hand_{side}'] = m
        # Shoulder plates go along with the arm, but only a little.
        lift = max(0.0, (e - a).normalized().z + 0.85)
        out[f'pad_{side}'] = chest @ T((sign * s['sh'], 0, s['shz'])) @ euler(0, sign * -22 * lift, 0)
        hip = hips @ Vector((sign * s['hip'], 0, -0.02))
        foot = Vector(getattr(p, f'foot_{side}'))
        toe = getattr(p, f'toe_{side}')
        k, f = bend(hip, foot + Vector((0, 0.0, 0.09)), s['thigh'], s['shin'], (sign * 0.25, -1, 0))
        out[f'thigh_{side}'] = frame(hip, k)
        out[f'shin_{side}'] = frame(k, f)
        out[f'foot_{side}'] = T(f) @ euler(toe, 0, sign * 9 + p.hips[2] * 0.5)
    if p.off is not None:
        out['off'] = p.off if isinstance(p.off, Matrix) else out['fore_l'] @ T((0, 0, -0.18))
    return out


def walk(t, long=0.30, high=0.11, bob=0.025, lean=5, swing=8):
    """The legs of one step, t from 0 to 1. Gives the settings for a pose."""
    a = 2 * math.pi * t
    kw = {}
    for side, sign, off in (('r', -1, 0.0), ('l', 1, math.pi)):
        c, s = math.cos(a + off), math.sin(a + off)
        # On the ground the foot goes back evenly, in the air it swings to the front.
        y = -long * c
        z = high * max(0.0, -s) if False else high * max(0.0, s)
        kw[f'foot_{side}'] = (sign * 0.115, y, z)
        kw[f'toe_{side}'] = 28 * max(0.0, math.sin(a + off + 0.9)) - 14 * max(0.0, c)
    kw['lift'] = -0.045 - bob * math.cos(2 * a)
    kw['hips'] = (lean * 0.5, 2.5 * math.sin(a), swing * math.cos(a))
    kw['chest'] = (lean, -2.5 * math.sin(a), -1.6 * swing * math.cos(a))
    kw['head'] = (-lean, 0, 0.6 * swing * math.cos(a))
    return kw
