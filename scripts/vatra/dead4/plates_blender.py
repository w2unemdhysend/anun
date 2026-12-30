"""The light for bodies whose joints hang on a chain or on a spring: the tool of before (../plates_blender.py), which is told where such a joint is.
A pose may have `more`: {joint: [the joint it hangs on, or null for the ground, sixteen numbers]}."""
import importlib.util
import pathlib
import sys

from mathutils import Matrix

UP = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(UP))
spec = importlib.util.spec_from_file_location('plates_blender_of_all', UP / 'plates_blender.py')
all_ = importlib.util.module_from_spec(spec)
spec.loader.exec_module(all_)
plain = all_.stands


def stands(settings, size=None):
    kw = dict(settings)
    more = kw.pop('more', {})
    size = kw.pop('size', None) or size
    m = plain(kw, size)
    for name, (on, a) in more.items():
        b = Matrix([a[0:4], a[4:8], a[8:12], a[12:16]])
        m[name] = m[on] @ b if on else b
    return m


all_.stands = stands

# How they are looked at outside of the game: a pose and where what hangs is. Numbers of `more`: x, y, z from the joint or the ground, then turns about x, y, z.
VIEWS = dict(
    lancer=dict(more=dict(off=(None, 0.22, -0.46, 1.12, 0, 0, 0)), hand_l=(0.10, -0.36, 1.10), hand_r=(-0.44, -0.10, 1.12), weapon=((-0.44, -0.10, 1.12), (0.02, -0.03, 1))),
    censer=dict(size=dict(sh=0.196, hip=0.100, waist=0.215, neck=0.365), hand_r=(-0.36, -0.40, 1.16), hand_l=(0.20, -0.34, 1.12), more=dict(t1=(None, -0.36, -0.42, 1.10, 0, 0, 0), t2=(None, -0.36, -0.42, 0.93, 0, 0, 0), t3=(None, -0.36, -0.42, 0.76, 0, 0, 20))),
    ringer=dict(size=dict(hipz=0.80, thigh=0.38, shin=0.38, neck=0.365, sh=0.285, hip=0.135), hips=(8, 0, 0), chest=(14, 0, 0), head=(-14, 0, 0), hand_r=(-0.34, -0.36, 0.86), hand_l=(0.16, -0.40, 0.98), weapon=((-0.34, -0.38, 0.84), (0.85, -0.05, 0.25)), more=dict(heart=('chest', 0, 0.31, 0.60, 17, 0, 0), t1=('heart', 0, 0, -0.15, 0, 0, 0))),
    dancer=dict(size=dict(hipz=1.005, thigh=0.482, shin=0.478, waist=0.195, neck=0.352, sh=0.196, hip=0.098), hand_r=(-0.42, -0.22, 1.10), hand_l=(0.40, -0.26, 1.02), weapon=((-0.42, -0.24, 1.06), (-0.45, -0.35, 1)), more=dict(bow=(None, 0.40, -0.28, 0.98, 20, 35, 0))),
    drowned=dict(size=dict(hipz=0.87, thigh=0.415, shin=0.415, neck=0.345, sh=0.262, hip=0.128), hand_r=(-0.52, -0.05, 0.62), more=dict(t1=(None, -0.52, -0.05, 0.60, 14, 8, 0), t2=(None, -0.57, 0.01, 0.34, 60, 10, 0), t3=(None, -0.60, 0.24, 0.21, 84, 0, 0), t4=(None, -0.60, 0.50, 0.19, 88, 0, 0), t5=(None, -0.60, 0.76, 0.19, 86, 0, 40))),
)


def place(on, x, y, z, *turn):
    from mathutils import Euler
    import math
    m = Matrix.Translation((x, y, z)) @ Euler([math.radians(a) for a in turn or (0, 0, 0)]).to_matrix().to_4x4()
    return [on, [v for r in m for v in r]]


if __name__ == '__main__':
    what, *rest = sys.argv[sys.argv.index('--') + 1:]
    if what == 'light':
        all_.light(rest[0], rest[1], int(rest[2]))
    else:
        pose = VIEWS[rest[1]]
        all_.POSES['own'] = {**all_.POSES['stand'], **pose, 'more': {k: place(*v) for k, v in pose.get('more', {}).items()}}
        all_.view(rest[0], rest[1], rest[2], 'own', lod=int(rest[3]) if len(rest) > 3 else 0)
