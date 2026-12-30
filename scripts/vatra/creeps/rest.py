"""Where every joint of the five lies while the body rests. Metres, x to its left, y up, z ahead, the ground is 0.

python scripts/vatra/creeps/rest.py        writes src/games/vatra/animation/breeds/creep-rest.json

The bodies are built on these numbers and the game moves them by the same ones: after a change build the body anew, too.
"""
import json
import math
import pathlib

OUT = pathlib.Path(__file__).parents[3] / 'src/games/vatra/animation/breeds/creep-rest.json'
n4 = lambda p: [round(float(q), 4) for q in p]


# ---------------------------------------------------------------- spider

#: Coxa and foot of the four legs of one side, from front to back (x, z), and how long that leg is.
LEGS = (((0.105, 0.300), (0.60, 1.17), 1.12), ((0.135, 0.205), (1.12, 0.62), 1.04), ((0.135, 0.095), (1.13, -0.22), 0.94), ((0.105, 0.000), (0.72, -1.05), 1.12))
#: Femur, patella with tibia, metatarsus, tarsus.
LONG = (0.60, 0.60, 0.44, 0.15)
COXA = 0.47


def leg(hip, foot, k):
    """The four joints and the tip, in the upright plane through hip and foot."""
    a, b, c, d = (q * k for q in LONG)
    (hx, hz), (fx, fz) = hip, foot
    far = math.hypot(fx - hx, fz - hz)
    ux, uz = (fx - hx) / far, (fz - hz) / far
    # The last link comes down steeply.
    ar, ay = far - d * 0.34, d * 0.94
    bend = math.radians(24)
    bc = math.sqrt(b * b + c * c + 2 * b * c * math.cos(bend))
    r, y = ar, ay - COXA
    n = math.hypot(r, y)
    up = math.atan2(y, r) + math.acos((a * a + n * n - bc * bc) / (2 * a * n))
    kr, ky = a * math.cos(up), COXA + a * math.sin(up)
    way = math.atan2(ay - ky, ar - kr)
    off = math.asin(c * math.sin(bend) / bc)
    mr, my = kr + b * math.cos(way + off), ky + b * math.sin(way + off)
    return [(hx + ux * q, y, hz + uz * q) for q, y in ((0, COXA), (kr, ky), (mr, my), (ar, ay), (far, 0.0))]


def spider():
    at = {'chest': (0, 0.50, 0.16), 's1': (0, 0.525, -0.045), 's2': (0, 0.62, -0.40), 'jaw_r': (-0.042, 0.485, 0.345), 'jaw_l': (0.042, 0.485, 0.345),
          't1': (-0.075, 0.455, 0.350), 't2': (-0.150, 0.500, 0.520), 't3': (0.075, 0.455, 0.350), 't4': (0.150, 0.500, 0.520)}
    tips = {}
    # 1 to 4 on the right, 5 to 8 on the left.
    for i in range(8):
        hip, foot, k = LEGS[i % 4]
        side = -1 if i < 4 else 1
        *joints, tip = [(side * x, y, z) for x, y, z in leg(hip, foot, k)]
        for name, p in zip('abcd', joints):
            at[f'l{i + 1}{name}'] = p
        tips[f'l{i + 1}'] = tip
    return dict(at=at, tips=tips)


# ---------------------------------------------------------------- serpent

#: It lies straight along its axis, half before the middle and half behind it; the axis itself is at height 0. Metres of one link, how many, where the skull begins.
LINK, LINKS, SKULL = 0.46, 16, 3.42
#: How thick it is at each end of a link, from the skull to the tip of the tail (half of its width).
ROUND = (0.170, 0.196, 0.232, 0.276, 0.318, 0.350, 0.368, 0.372, 0.366, 0.350, 0.324, 0.290, 0.248, 0.200, 0.148, 0.094, 0.012)


#: How much larger the head is than it is drawn in serpent.py.
HEAD = 1.2


def serpent():
    at = {'head': (0, 0, SKULL), 'jaw': (0, -0.030 * HEAD, SKULL + 0.060 * HEAD), 't1': (0, -0.040 * HEAD, SKULL + 0.30 * HEAD), 't2': (0, -0.042 * HEAD, SKULL + 0.47 * HEAD)}
    for i in range(LINKS):
        at[f's{i + 1}'] = (0, 0, SKULL - LINK * i)
    return dict(at=at, tips={'tail': (0, 0, SKULL - LINK * LINKS)}, round=ROUND)


# ---------------------------------------------------------------- bat

#: Its wings lie spread and flat. Places of one wing (x outwards, z ahead) and how high the wing is; 0 is the lowest point of its belly.
WING = 0.440
WINGS = dict(shoulder=(0.075, 0.060), elbow=(0.265, -0.070), wrist=(0.560, 0.150), k3=(0.835, 0.120), t3=(1.100, -0.050), k4=(0.745, -0.085), t4=(0.905, -0.375), k5=(0.600, -0.150), t5=(0.590, -0.480), foot=(0.115, -0.440), hem=(0.345, -0.375))


def bat():
    at = {'chest': (0, 0.360, 0.030), 'hips': (0, 0.335, -0.150), 'head': (0, 0.430, 0.185), 'jaw': (0, 0.405, 0.235)}
    tips = {}
    for side, x, wing, fingers, web, leg in ((-1, 'r', 'wing_r', ('l1', 'l2', 'l3'), ('s1', 's2'), 'l4'), (1, 'l', 'wing_l', ('l5', 'l6', 'l7'), ('s3', 's4'), 'l8')):
        p = lambda n: (side * WINGS[n][0], WING, WINGS[n][1])
        at[wing], at[wing + '1'], at[wing + '2'] = p('shoulder'), p('elbow'), p('wrist')
        for f, k in zip(fingers, '345'):
            at[f + 'a'], at[f + 'b'], tips[f] = p('wrist'), p('k' + k), p('t' + k)
        # The skin between body and elbow, and between elbow and the last finger. Both turn around the elbow.
        at[web[0]] = at[web[1]] = p('elbow')
        tips[web[0]] = p('hem')
        at[leg + 'a'], at[leg + 'b'] = (side * 0.055, 0.325, -0.195), (side * 0.100, 0.330, -0.320)
        tips[leg] = (side * WINGS['foot'][0], 0.340, WINGS['foot'][1])
        at['ear_' + x] = (side * 0.048, 0.500, 0.190)
    return dict(at=at, tips=tips)


# ---------------------------------------------------------------- wisp

#: Six links of the flame, and three threads of soot of three links.
def wisp():
    at = {'chest': (0, 0.90, 0)}
    flame = (0.700, 0.860, 1.020, 1.170, 1.310, 1.440)
    for i, y in enumerate(flame):
        # The inner flame and the outer one stand in the same place and move each in its own way.
        at[f't{i + 1}'] = at[f's{i + 1}'] = (0, y, 0)
    for i in range(3):
        a = 2.1 * i + 0.4
        for k, q in enumerate('abc'):
            at[f'l{i + 1}{q}'] = (0.060 * math.sin(a) * (1 + 0.5 * k), 0.800 - 0.150 * k, 0.060 * math.cos(a) * (1 + 0.5 * k))
    return dict(at=at, tips={'t': (0, 1.60, 0), 'l': (0, 0.330, 0)})


# ---------------------------------------------------------------- puff

def puff():
    at = {'hips': (0, 0.360, 0), 'chest': (0, 0.420, 0), 'head': (0, 1.240, 0), 't1': (0, 0.860, 0), 's1': (0, 0.860, 0)}
    for i, side in enumerate((-1, 1)):
        at[f'l{i + 1}a'], at[f'l{i + 1}b'] = (side * 0.180, 0.370, 0.0), (side * 0.215, 0.120, 0.030)
    # What hangs from its collar.
    for i, a in enumerate((0.9, 2.45, -2.45, -0.9)):
        at[f't{i + 2}'] = (0.300 * math.sin(a), 0.380, 0.300 * math.cos(a))
    return dict(at=at, tips={})


if __name__ == '__main__':
    all_ = dict(spider=spider(), serpent=serpent(), bat=bat(), wisp=wisp(), puff=puff())
    flat = lambda m: {j: n4(p) if isinstance(p, (tuple, list)) else p for j, p in m.items()} if isinstance(m, dict) else n4(m)
    text = json.dumps({k: {q: flat(m) for q, m in v.items()} for k, v in all_.items()}, separators=(',', ':'))
    OUT.write_text(text.replace('},"', '},\n"').replace('],"', '], "') + '\n', encoding='utf-8')
    print(OUT, len(text), {k: len(v['at']) for k, v in all_.items()})
