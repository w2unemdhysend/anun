"""Bodies out of sheets. Every plate, strap, fold and bone is a function from (u, v) to a place, and that one function gives the
corners of the light mesh, its coarse sister, and for every dot of the pictures the true shape, how worn it is and what it is made of.
Nothing is carved, nothing is thinned out: edges stay straight, and what is a rim stays a rim.

  f = Figure('warrior', side=2048, faces=(22000, 4000))
  f.add('chest', lambda u, v: ..., plate('steel'), free='LRTB', thick=0.004)
  f.write(out)                     NAME.bin, NAME-c.webp (colour), NAME-n.webp (slopes, openness), NAME-m.webp (rough, metal, own light)

Axes as in rig.py: x to the left of the figure, -y to the front, z up. u runs across, v runs down. Needs numpy, scipy and pillow; Blender
is called for the light that reaches into corners (plates_blender.py).
"""
import gzip
import json
import math
import pathlib
import struct
import subprocess
import time

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

PI = math.pi
f32 = np.float32
HERE = pathlib.Path(__file__).parent
BLENDER = r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'


# ---------------------------------------------------------------- numbers

def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def unit(v):
    return v / np.maximum(np.sqrt((v * v).sum(-1, keepdims=True)), 1e-12)


def spun(x=0, y=0, z=0):
    """Degrees, around x, then y, then z."""
    x, y, z = (math.radians(a) for a in (x, y, z))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return np.array([[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], [-sy, cy * sx, cy * cx]])


def at(x=0, y=0, z=0, turn=None, size=1.0):
    m = np.eye(4)
    m[:3, :3] = (np.eye(3) if turn is None else turn) * (np.asarray(size) if np.ndim(size) else size)
    m[:3, 3] = (x, y, z)
    return m


def moved(m, p):
    return p @ m[:3, :3].T + m[:3, 3]


_grids = {}


def noise(p, size, seed=0, octaves=3, gain=0.5):
    """Smooth random numbers around 0, about -1 to 1. p: (..., 3) in metres, size: metres of the largest wave."""
    out = 0.0
    total = 0.0
    for o in range(octaves):
        g = _grids.get(seed + o)
        if g is None:
            g = _grids[seed + o] = np.random.default_rng(9176 + seed + o).uniform(-1, 1, (32, 32, 32)).astype(f32)
        q = p * (2 ** o / size) + 7.31 * (o + 1)
        i = np.floor(q).astype(np.int32)
        t = (q - i).astype(f32)
        t = t * t * (3 - 2 * t)
        i &= 31
        j = (i + 1) & 31
        x0, y0, z0, x1, y1, z1 = i[..., 0], i[..., 1], i[..., 2], j[..., 0], j[..., 1], j[..., 2]
        a, b, c = t[..., 0], t[..., 1], t[..., 2]
        n = lerp(lerp(lerp(g[x0, y0, z0], g[x1, y0, z0], a), lerp(g[x0, y1, z0], g[x1, y1, z0], a), b),
                 lerp(lerp(g[x0, y0, z1], g[x1, y0, z1], a), lerp(g[x0, y1, z1], g[x1, y1, z1], a), b), c)
        k = gain ** o
        out = out + n * k
        total += k
    return out / total * 1.6


def cells(p, size, seed=0):
    """The nearest border between stones that lie side by side, in metres: for cracks that hang together."""
    q = np.asarray(p, float) / size
    q = q + 0.22 * np.stack([noise(p + 3.1 * k, size * 0.8, 700 + seed + k, 2) for k in range(3)], -1)
    rnd = _grids.get(('cells', seed))
    if rnd is None:
        rnd = _grids[('cells', seed)] = np.random.default_rng(510 + seed).uniform(0, 1, (16, 16, 16, 3))
    i = np.floor(q).astype(np.int32)
    a = np.full(q.shape[:-1], 9.0)
    b = a.copy()
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                j = i + np.array([x, y, z])
                k = j & 15
                d = np.sqrt(((j + rnd[k[..., 0], k[..., 1], k[..., 2]] - q) ** 2).sum(-1))
                b = np.where(d < a, a, np.minimum(b, d))
                a = np.minimum(a, d)
    return ((b - a) * size * 0.5).astype(f32)


def curve(points, *more):
    """A soft line through points, 0 to 1. Gives a function that gives (..., 3). More columns come out as they went in."""
    p = np.asarray(points, float)
    d = np.concatenate([[0], np.cumsum(np.sqrt((np.diff(p[:, :3], axis=0) ** 2).sum(1)))])
    k = PchipInterpolator(d / d[-1], p) if len(p) < 3 else _catmull(d / d[-1], p)
    return k


def _catmull(t, p):
    from scipy.interpolate import CubicHermiteSpline
    m = np.gradient(p, t, axis=0)
    return CubicHermiteSpline(t, p, m)


def soft(*pairs):
    """A number that changes along something: soft((0, 1), (0.5, 2), (1, 1))."""
    x, y = zip(*pairs)
    k = PchipInterpolator(x, y)
    return lambda t: k(np.clip(t, x[0], x[-1]))


# ---------------------------------------------------------------- shapes

class Loft:
    """Something round about z. rows: (z, half width, depth in front, depth behind, how boxy, y, x). th: 0 in front, + to its left."""

    def __init__(self, rows, more=None):
        rows = [tuple(r) + (None,) * (7 - len(r)) for r in rows]
        rows = sorted((z, a, bf if bf is not None else a, bb if bb is not None else (bf if bf is not None else a), n or 2.0, y or 0.0, x or 0.0) for z, a, bf, bb, n, y, x in rows)
        self.z0, self.z1 = rows[0][0], rows[-1][0]
        k = np.array(rows, float)
        self.k = PchipInterpolator(k[:, 0], k[:, 1:])
        self.more = more

    def __call__(self, th, z, off=0.0):
        th, z = np.broadcast_arrays(np.asarray(th, float), np.asarray(z, float))
        a, bf, bb, n, y, x = np.moveaxis(self.k(np.clip(z, self.z0, self.z1)), -1, 0)
        s, c = np.sin(th), np.cos(th)
        off = np.asarray(off, float)
        if self.more is not None:
            off = off + self.more(th, z)
        e = 2 / n
        w = np.where(c > 0, bf, bb)
        return np.stack([x + (a + off) * np.sign(s) * np.abs(s) ** e, y - (w + off) * np.sign(c) * np.abs(c) ** e, z], -1)


def bump(th, z, th0, z0, wide, high, much):
    """A hill on a loft."""
    return much * np.exp(-((th - th0) / wide) ** 2 - ((z - z0) / high) ** 2)


def on(loft, th0, th1, z0, z1, off=0.0):
    """A sheet on a loft. All of them numbers or functions: th0, th1, off of v (off of u and v), z0 (upper) and z1 (lower) of u."""
    val = lambda q, t: q(t) if callable(q) else q

    def f(u, v):
        th = lerp(val(th0, v), val(th1, v), u)
        z = lerp(val(z0, u), val(z1, u), v)
        o = off(u, v) if callable(off) else off
        return loft(th, z, o)
    return f


def swept(line, radius, flat=1.0, up=(0, 0, 1), twist=0.0, tips=(0, 0)):
    """A tube along a line. radius: a number or a function of v; flat: how much thinner it is across `up`. tips: how round its ends are closed (share of its length)."""
    line = line if callable(line) else curve(line)
    up = np.asarray(up, float)

    def f(u, v):
        t = np.clip(v, 0, 1)
        p = line(t)[..., :3]
        e = 1e-3
        d = unit(line(np.clip(t + e, 0, 1))[..., :3] - line(np.clip(t - e, 0, 1))[..., :3])
        x = unit(np.cross(np.broadcast_to(up, d.shape), d))
        y = np.cross(d, x)
        r = radius(t) if callable(radius) else np.full(t.shape, radius)
        if tips[0]:
            r = r * np.sqrt(np.clip(1 - (1 - np.clip(t / tips[0], 0, 1)) ** 2, 0, 1))
        if tips[1]:
            r = r * np.sqrt(np.clip(1 - (1 - np.clip((1 - t) / tips[1], 0, 1)) ** 2, 0, 1))
        a = 2 * PI * u + (twist(t) if callable(twist) else twist)
        k = flat(t) if callable(flat) else flat
        return p + x * (r * np.cos(a))[..., None] + y * (r * k * np.sin(a))[..., None]
    return f


def ribbon(line, wide, face, off=0.0):
    """A flat band along a line, `wide` across. face(p, t): which way its outside looks."""
    line = line if callable(line) else curve(line)

    def f(u, v):
        t = np.clip(v, 0, 1)
        p = line(t)[..., :3]
        e = 1e-3
        d = unit(line(np.clip(t + e, 0, 1))[..., :3] - line(np.clip(t - e, 0, 1))[..., :3])
        n = unit(face(p, t) if callable(face) else np.broadcast_to(np.asarray(face, float), p.shape))
        x = unit(np.cross(d, n))
        n = np.cross(x, d)
        w = wide(t) if callable(wide) else wide
        o = off(u, v) if callable(off) else off
        return p + x * ((u - 0.5) * w)[..., None] + n * np.broadcast_to(np.asarray(o, float), t.shape)[..., None]
    return f


def dome(size, polar=(0.0, PI / 2), round_=(0, 2 * PI), power=2.0, off=0.0, keel=0.0, sharp=0.22):
    """Part of a ball around z: v from the top down. size: (x, y, z)."""
    size = np.asarray(size, float)

    def f(u, v):
        a, p = lerp(round_[0], round_[1], u), lerp(polar[0], polar[1], v)
        e = 2 / power
        sg = lambda q: np.sign(q) * np.abs(q) ** e
        o = off(u, v) if callable(off) else off
        d = np.stack([sg(np.sin(p) * np.sin(a)), -sg(np.sin(p) * np.cos(a)), sg(np.cos(p))], -1)
        if keel:
            # A ridge over the middle, from front to back.
            o = o + keel * np.exp(-np.abs(np.sin(p) * np.sin(a)) / sharp)
        return d * (size + np.asarray(o, float)[..., None] if np.ndim(o) else size + o)
    return f


def turned(profile, turn=None, place=(0, 0, 0), deep=1.0):
    """Turned on a wheel. profile: points (radius, height) from the top down."""
    k = curve([(r, z, 0) for r, z in profile])

    def f(u, v):
        q = k(np.clip(v, 0, 1))
        a = 2 * PI * u
        p = np.stack([q[..., 0] * np.sin(a), -q[..., 0] * np.cos(a) * deep, q[..., 1]], -1)
        return (p if turn is None else p @ turn.T) + np.asarray(place, float)
    return f


def placed(f, m):
    return lambda u, v: moved(m, f(u, v))


def cast(field, middle=(0, 0, 0), polar=(0.001, PI - 0.001), far=0.4, fine=(200, 160), turn=None, axis=None):
    """The surface of a field of distances (negative inside) as seen from its middle: heads, skulls, fists. Marches along rays once and keeps the result."""
    kept = {}

    def rays(u, v):
        a, p = 2 * PI * u, lerp(polar[0], polar[1], v)
        d = np.stack([np.sin(p) * np.sin(a), -np.sin(p) * np.cos(a), np.cos(p)], -1)
        return d if turn is None else d @ turn.T

    def f(u, v):
        if 'r' not in kept:
            uu, vv = np.meshgrid(np.linspace(0, 1, fine[0] + 1), np.linspace(0, 1, fine[1] + 1))
            d = rays(uu, vv)
            m = np.asarray(middle, float)
            # From far outside inwards, so that the outermost surface is found.
            t = np.full(uu.shape, far)
            for _ in range(90):
                t = np.maximum(t - np.clip(field(m + d * t[..., None]), -0.004, 0.05) * 0.8, 0.002)
            t[:, -1] = t[:, 0]
            t[0] = t[0].mean()
            t[-1] = t[-1].mean()
            kept['r'] = t.astype(float)
        uw = np.mod(u, 1.0)
        uw = np.where((uw == 0) & (np.asarray(u) > 0.5), 1.0, uw)
        r = map_coordinates(np.pad(np.pad(kept['r'][:, :-1], ((0, 0), (3, 4)), 'wrap'), ((3, 3), (0, 0)), 'reflect'), [np.clip(v, 0, 1) * fine[1] + 3, uw * fine[0] + 3], order=3)
        return np.asarray(middle, float) + rays(u, v) * r[..., None]
    return f


# Fields for `cast`: p is (..., 3).
def ball(p, at_, r):
    q = p - np.asarray(at_, float)
    if np.ndim(r) == 0:
        return np.sqrt((q * q).sum(-1)) - r
    r = np.asarray(r, float)
    a = np.sqrt(((q / r) ** 2).sum(-1))
    b = np.sqrt(((q / r ** 2) ** 2).sum(-1))
    return a * (a - 1) / np.maximum(b, 1e-6)


def limb(p, a, b, ra, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    rb = ra if rb is None else rb
    d = b - a
    t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)
    q = p - a - t[..., None] * d
    return np.sqrt((q * q).sum(-1)) - lerp(ra, rb, t)


def box(p, at_, half, turn=None, round_=0.0):
    q = p - np.asarray(at_, float)
    if turn is not None:
        q = q @ turn
    q = np.abs(q) - np.asarray(half, float) + round_
    return np.sqrt((np.maximum(q, 0) ** 2).sum(-1)) + np.minimum(q.max(-1), 0) - round_


def join(a, b, k=0.0):
    if not k:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def less(a, b, k=0.0):
    if not k:
        return np.maximum(a, -b)
    h = np.maximum(k - np.abs(a + b), 0) / k
    return np.maximum(a, -b) + h * h * k / 4


# ---------------------------------------------------------------- what things are made of

_photos = {}
FOLDERS = {'steel': HERE / 'materials' / 'steel', 'leather': HERE / 'materials' / 'leather', 'cloth': HERE / 'materials' / 'cloth', 'bone': HERE / 'materials' / 'bone', 'gold': HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'old-gold', 'rust': HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'iron-rust', 'wood': HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'old-planks',
           'stone': HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'worn-stone', 'moss': HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'moss-rock'}


def photo(name, kind):
    key = name, kind
    if key not in _photos:
        im = np.asarray(Image.open(FOLDERS[name] / f'{kind}.webp').convert('RGB'), f32) / 255
        if kind == 'albedo':
            im = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
            im = im / im.mean((0, 1))
        else:
            im = im[..., :1]
        _photos[key] = im.astype(f32)
    return _photos[key]


def look(name, kind, s, t, metres):
    im = photo(name, kind)
    h, w, n = im.shape
    x, y = np.mod(s / metres, 1) * w, np.mod(t / metres, 1) * h
    i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    a, b = (x - i)[..., None].astype(f32), (y - j)[..., None].astype(f32)
    i, j, i1, j1 = i % w, j % h, (i + 1) % w, (j + 1) % h
    return lerp(lerp(im[j, i], im[j, i1], a), lerp(im[j1, i], im[j1, i1], a), b)


class Dots:
    """All dots of one sheet: where they are on it (u, v; s, t in metres; l, r, o, b: metres to its left, right, upper and lower edge), and what has been said about them."""

    def __init__(self, **kw):
        self.__dict__.update(kw)
        n = self.u.shape
        #: How far the surface stands out, metres.
        self.h = np.zeros(n, f32)
        self.layers = []
        self.alpha = np.ones(n, f32)

    def lay(self, stuff, mask=1.0, **kw):
        """From here on it is made of this, as far as the mask says."""
        self.layers.append((stuff, np.broadcast_to(np.asarray(mask, f32), self.u.shape), kw))
        return self

    def paint(self):
        n = self.u.shape
        col, rough, metal, own = np.zeros((*n, 3), f32), np.full(n, 0.8, f32), np.zeros(n, f32), np.zeros(n, f32)
        for stuff, k, kw in self.layers:
            c, r, m, g = STUFF[stuff](self, **kw)
            col = lerp(col, c, k[..., None])
            rough, metal, own = lerp(rough, r, k), lerp(metal, m, k), lerp(own, g, k)
        return col, rough, metal, own


def _dirt(d, much=1.0):
    """How much has gathered in corners, 0 to 1."""
    n = noise(d.p, 0.09, 40, 3)
    return np.clip(step(0.9, 0.25, d.open + 0.16 * n) * 0.9 + step(0.12, 0.9, d.hollow) * (0.75 + 0.3 * n), 0, 1) * much


def _worn(d, much=1.0):
    n = noise(d.p, 0.05, 50, 3)
    return np.clip(step(0.10, 0.75, d.ridge + 0.22 * n) * much, 0, 1)


def steel(d, tone=0.36, tint=(1.0, 0.985, 0.95), polish=0.5, rust=0.35, dark=0.0, wear=1.0, tile=0.62):
    a = look('steel', 'albedo', d.s + d.luck, d.t + d.luck * 1.7, tile)
    ro = look('steel', 'roughness', d.s + d.luck, d.t + d.luck * 1.7, tile)[..., 0]
    big = noise(d.p, 0.22, 3, 4)
    base = np.asarray(tint, f32) * tone
    c = base * np.clip(lerp(1.0, a, 0.62), 0.35, 1.9) * (1 + 0.16 * big)[..., None]
    rough = np.clip(0.62 - 0.32 * polish + 0.42 * (ro - 0.55) + 0.06 * big, 0.24, 0.9)
    # Long thin scratches.
    sc = noise(np.stack([d.s * 1.0 + 0.4 * d.t, d.t * 24, d.t * 0], -1), 0.05, 60, 2)
    line = step(0.62, 0.95, sc) * 0.5
    c = c * (1 + 0.35 * line)[..., None]
    w = _worn(d, wear)
    c = lerp(c, np.asarray(tint, f32) * min(0.72, tone * 1.75 + 0.12), w[..., None] * 0.85)
    rough = lerp(rough, 0.27, w * 0.7)
    if dark:
        c = c * lerp(1, 1 - dark, (1 - w))[..., None]
    di = _dirt(d)
    red = np.clip(step(0.15, 0.85, noise(d.p, 0.12, 70, 4) + 0.85 * di - 0.5 * w + rust - 0.45), 0, 1) * min(1, rust * 2)
    c = lerp(c, np.array([0.105, 0.046, 0.02], f32) * np.clip(a, 0.5, 1.8), red[..., None] * 0.8)
    c = lerp(c, np.array([0.020, 0.016, 0.012], f32), di[..., None] * 0.82)
    m = np.clip(1 - 0.75 * red - 0.55 * di, 0, 1)
    return c, np.clip(rough + 0.34 * red + 0.36 * di, 0.2, 0.95), m, 0.0


def gold(d, tone=1.0, wear=1.0, tint=(0.62, 0.40, 0.155), tile=0.5):
    a = look('gold', 'albedo', d.s + d.luck, d.t + d.luck, tile)
    big = noise(d.p, 0.1, 13, 3)
    c = np.asarray(tint, f32) * tone * np.clip(lerp(1, a, 0.5), 0.4, 1.7) * (0.9 + 0.2 * big)[..., None]
    w, di = _worn(d, wear), _dirt(d, 1.1)
    c = lerp(c, np.array([0.86, 0.63, 0.31], f32) * min(tone, 1.0), w[..., None] * 0.7)
    c = lerp(c, np.array([0.035, 0.026, 0.014], f32), np.clip(di, 0, 1)[..., None] * 0.88)
    return c, np.clip(0.40 + 0.08 * big - 0.14 * w + 0.38 * di, 0.22, 0.9), np.clip(1 - 0.5 * di, 0, 1), 0.0


def leather(d, colour=(0.085, 0.043, 0.024), tile=0.5, wear=1.0, dark=0.0):
    a = look('leather', 'albedo', d.s + d.luck, d.t + d.luck * 0.6, tile)
    ro = look('leather', 'roughness', d.s + d.luck, d.t + d.luck * 0.6, tile)[..., 0]
    c = np.asarray(colour, f32) * np.clip(lerp(1, a, 0.9), 0.3, 2.4) * (1 + 0.22 * noise(d.p, 0.16, 23, 3))[..., None]
    w, di = _worn(d, wear), _dirt(d)
    c = lerp(c, np.asarray(colour, f32) * 2.6 + 0.02, w[..., None] * 0.55)
    c = lerp(c, np.array([0.010, 0.008, 0.006], f32), di[..., None] * 0.75)
    return c, np.clip(0.56 + 0.4 * (ro - 0.6) - 0.10 * w + 0.25 * di, 0.34, 0.95), 0.0, 0.0


def cloth(d, colour=(0.12, 0.012, 0.012), weave=0.34, fade=0.5, dirty=0.6, hem=0.0, tile=None):
    tile = tile or weave
    a = look('cloth', 'albedo', d.s + d.luck, d.t + d.luck, tile)
    big, mid = noise(d.p, 0.35, 33, 4), noise(d.p, 0.07, 37, 3)
    c = np.asarray(colour, f32) * np.clip(lerp(1, a, 0.55), 0.35, 1.8) * (1 + 0.20 * big + 0.10 * mid)[..., None]
    w, di = _worn(d, 0.9), _dirt(d)
    grey = np.asarray(colour, f32) * 1.55 + 0.018
    c = lerp(c, grey, (np.clip(w * 0.65 + fade * step(0.0, 1.1, big + 0.4 * mid) * 0.5, 0, 1))[..., None])
    mud = np.clip(step(hem, 0, d.b + 0.05 * big) if hem else 0, 0, 1) * dirty
    c = lerp(c, np.array([0.030, 0.023, 0.016], f32), np.clip(mud + di * 0.6, 0, 1)[..., None] * 0.8)
    return c, np.clip(0.88 + 0.08 * mid, 0.7, 1), 0.0, 0.0


def bone(d, colour=(0.44, 0.36, 0.25), old=0.7, tile=0.42):
    a = look('bone', 'albedo', d.s + d.luck, d.t + d.luck * 1.3, tile)
    big = noise(d.p, 0.10, 83, 4)
    c = np.asarray(colour, f32) * np.clip(lerp(1, a, 0.9), 0.3, 1.8) * (1 + 0.15 * big)[..., None]
    w, di = _worn(d), _dirt(d, 1.0)
    c = lerp(c, np.asarray(colour, f32) * 0.36 * np.array([1, 0.82, 0.6], f32), (np.clip(step(-0.2, 0.9, big + 0.6 * di) * old, 0, 1))[..., None])
    c = lerp(c, np.asarray(colour, f32) * 1.35, w[..., None] * 0.5)
    c = lerp(c, np.array([0.022, 0.014, 0.008], f32), di[..., None] * 0.86)
    return c, np.clip(0.62 + 0.12 * big + 0.25 * di - 0.12 * w, 0.4, 0.95), 0.0, 0.0


def stone(d, colour=(0.165, 0.160, 0.150), tile=0.9, old=0.5):
    """Hewn stone: pale where it was knocked, brown with old water, black in the cuts."""
    a = look('stone', 'albedo', d.s + d.luck, d.t + d.luck * 1.3, tile)
    big, fine = noise(d.p, 0.24, 183, 4), noise(d.p, 0.018, 185, 3)
    c = np.asarray(colour, f32) * np.clip(lerp(1, a, 0.95), 0.25, 1.9) * (1 + 0.22 * big + 0.12 * fine)[..., None]
    w, di = _worn(d), _dirt(d, 1.0)
    c = lerp(c, np.asarray(colour, f32) * np.array([0.60, 0.50, 0.38], f32), (np.clip(step(-0.1, 0.8, big + 0.5 * di) * old, 0, 1))[..., None] * 0.7)
    c = lerp(c, np.asarray(colour, f32) * 1.75, w[..., None] * 0.6)
    c = lerp(c, np.array([0.012, 0.011, 0.010], f32), di[..., None] * 0.88)
    return c, np.clip(0.80 + 0.08 * big + 0.12 * di - 0.10 * w, 0.55, 0.97), 0.0, 0.0


def moss(d, colour=(0.050, 0.066, 0.018), tile=0.6):
    a = look('moss', 'albedo', d.s, d.t, tile)
    n = noise(d.p, 0.010, 191, 2)
    c = np.asarray(colour, f32) * np.clip(lerp(1, a, 0.7), 0.3, 1.8) * (1 + 0.7 * n + 0.35 * noise(d.p, 0.09, 193, 3))[..., None]
    return np.clip(c, 0.002, 1), np.full(d.u.shape, 0.95, f32), 0.0, 0.0


def wood(d, colour=(0.10, 0.058, 0.03), rings=1.0):
    n = noise(np.stack([d.s * 9, d.t * 0.8, d.s * 0], -1), 0.08, 90, 4)
    c = np.asarray(colour, f32) * (1 + 0.45 * n * rings)[..., None]
    w, di = _worn(d), _dirt(d)
    c = lerp(c, np.asarray(colour, f32) * 2.0, w[..., None] * 0.5)
    c = lerp(c, np.array([0.012, 0.009, 0.006], f32), di[..., None] * 0.7)
    return c, np.clip(0.62 - 0.12 * w + 0.1 * n, 0.4, 0.9), 0.0, 0.0


def skin(d, colour=(0.30, 0.155, 0.10), rough=0.55, veins=0.0, second=None):
    big, fine = noise(d.p, 0.09, 101, 4), noise(d.p, 0.012, 107, 3)
    c = np.asarray(colour, f32) * (1 + 0.16 * big + 0.12 * fine)[..., None]
    if second is not None:
        c = lerp(c, np.asarray(second, f32), step(-0.1, 0.8, noise(d.p, 0.16, 111, 4))[..., None] * 0.8)
    if veins:
        v = 1 - np.abs(noise(d.p, 0.10, 117, 3)) * 5
        c = lerp(c, np.asarray(colour, f32) * np.array([0.45, 0.35, 0.55], f32), (np.clip(v, 0, 1) * veins)[..., None])
    w, di = _worn(d), _dirt(d)
    c = lerp(c, np.asarray(colour, f32) * 1.4, w[..., None] * 0.35)
    c = lerp(c, np.asarray(colour, f32) * 0.14, di[..., None] * 0.8)
    return c, np.clip(rough + 0.12 * fine + 0.2 * di, 0.25, 0.95), 0.0, 0.0


def flesh(d, colour, rough):
    """Painted elsewhere, place by place (heads.py). Light that does not get in is the only thing added: dirt would make an ill face of a sound one."""
    deep = step(0.55, 0.12, d.open)
    return np.asarray(colour, f32) * lerp(1, np.array([0.50, 0.34, 0.32], f32), deep[..., None] * 0.7), np.asarray(rough, f32), 0.0, 0.0


def hair(d, colour=(0.10, 0.012, 0.012), along='t'):
    q = d.s if along == 't' else d.t
    n = noise(np.stack([q * 30, (d.t if along == 't' else d.s) * 1.2, q * 0], -1), 0.05, 121, 3)
    di = _dirt(d)
    c = np.asarray(colour, f32) * (1 + 0.6 * n)[..., None]
    return lerp(c, np.asarray(colour, f32) * 0.15, di[..., None] * 0.8), np.clip(0.6 + 0.15 * n, 0.35, 0.95), 0.0, 0.0


def void(d, colour=(0.004, 0.004, 0.005)):
    return np.broadcast_to(np.asarray(colour, f32), (*d.u.shape, 3)), 0.95, 0.0, 0.0


def light(d, colour=(1.0, 0.36, 0.06), power=0.7, veins=0.0, metal=0.0):
    """Shines by itself. The strongest colour is 1; how strongly it shines stands in a number of its own."""
    k = np.full(d.u.shape, power * 0.45, f32)
    if veins:
        k = k * (1 - veins + veins * step(-0.35, 0.55, noise(d.p, 0.05, 131, 3)))
    return np.broadcast_to(np.asarray(colour, f32), (*d.u.shape, 3)), 0.5, metal, k


def gem(d, colour=(0.4, 0.02, 0.03), power=0.12):
    n = noise(d.p, 0.02, 141, 2)
    return np.asarray(colour, f32) * (1 + 0.5 * n)[..., None], 0.12, 0.0, np.full(d.u.shape, power, f32)


def mail(d, tone=0.30, tint=(1, 0.97, 0.92), rust=0.4):
    """Only the colour: the rings themselves are made by `rings`."""
    big = noise(d.p, 0.12, 151, 3)
    c = np.asarray(tint, f32) * tone * (1 + 0.25 * big)[..., None] * lerp(0.25, 1.25, d.ring)[..., None]
    red = step(0.1, 0.9, noise(d.p, 0.14, 157, 4) + rust - 0.4) * rust
    c = lerp(c, np.array([0.09, 0.042, 0.02], f32) * lerp(0.3, 1.2, d.ring)[..., None], red[..., None])
    di = _dirt(d) * 0.6
    c = lerp(c, np.array([0.012, 0.010, 0.008], f32), di[..., None])
    return c, np.clip(lerp(0.8, 0.40, d.ring) + 0.2 * red, 0.3, 0.95), np.clip(lerp(0.35, 1.0, d.ring) - 0.5 * red, 0, 1), 0.0


STUFF = dict(steel=steel, gold=gold, leather=leather, cloth=cloth, bone=bone, stone=stone, moss=moss, wood=wood, skin=skin, flesh=flesh, hair=hair, void=void, light=light, gem=gem, mail=mail)


# ---------------------------------------------------------------- what is hammered, sewn and cut into it. All of them change d.h and may lay something.

def rolled(d, r=0.0045, sides='', high=0.7, stuff=None, wide=None, **kw):
    """A rolled edge along the free sides, or along those given."""
    e = d.edge(sides)
    k = np.sqrt(np.clip(r * r - (e - r) ** 2, 0, None)) * high
    k = np.where(e < r, np.maximum(k, r * high * np.sqrt(np.clip(e / r, 0, 1))), k)
    d.h += np.where(e < 2 * r, k, 0)
    if stuff:
        d.lay(stuff, step((wide or 2.1 * r) + 0.0008, (wide or 2.1 * r) - 0.0008, e), **kw)


def border(d, wide=0.018, high=0.0016, sides='', stuff='gold', pattern=None, inner=0.0022, **kw):
    """A band of another metal along the edges, with a raised lip on both sides and something in between."""
    e = d.edge(sides)
    k = step(wide + 0.0007, wide - 0.0007, e)
    lip = np.exp(-((e - inner) / (inner * 0.7)) ** 2) + np.exp(-((e - wide + inner) / (inner * 0.7)) ** 2)
    d.h += high * (k * 0.6 + np.clip(lip, 0, 1) * 0.8 * step(wide + 0.001, wide, e))
    if pattern:
        d.h += PATTERNS[pattern](d.along(sides), e - wide / 2, wide - 4 * inner) * high * 0.9 * step(wide - inner, wide - inner * 2, e) * step(inner, inner * 2, e)
    d.lay(stuff, k, **kw)
    return k


def _braid(s, t, w):
    """Two bands that wind around each other."""
    l = w * 2.6
    a, b = np.sin(2 * PI * s / l) * w * 0.30, -np.sin(2 * PI * s / l) * w * 0.30
    over = np.cos(2 * PI * s / l) > 0
    A, B = step(w * 0.20, w * 0.10, np.abs(t - a)), step(w * 0.20, w * 0.10, np.abs(t - b))
    return np.where(over, np.maximum(A, B * step(w * 0.16, w * 0.30, np.abs(t - a))), np.maximum(B, A * step(w * 0.16, w * 0.30, np.abs(t - b))))


def _beads(s, t, w):
    q = np.mod(s, w * 1.05) - w * 0.525
    return np.sqrt(np.clip(1 - (q * q + t * t) / (w * 0.42) ** 2, 0, 1))


def _waves(s, t, w):
    """Curls that run after each other."""
    l = w * 1.9
    q = np.mod(s, l) - l / 2
    r, a = np.hypot(q, t), np.arctan2(t, q)
    return step(0.35, 0.75, np.sin(a + r / w * 11)) * step(w * 0.52, w * 0.44, r)


def _teeth(s, t, w):
    q = np.abs(np.mod(s, w) / w - 0.5) * 2
    return step(-0.08, 0.08, q - (t / w + 0.5))


def _leaves(s, t, w):
    """A stem with leaves to both sides."""
    l = w * 1.5
    stem = step(w * 0.09, w * 0.05, np.abs(t - 0.16 * w * np.sin(2 * PI * s / l)))
    out = stem
    for k in (0, 1):
        q = np.mod(s + k * l / 2, l) - l / 2
        x, y = q / (w * 0.42), (t - (0.24 if k else -0.24) * w) / (w * 0.22)
        x, y = x + 0.5 * y * (1 if k else -1), y
        out = np.maximum(out, np.sqrt(np.clip(1 - x * x - y * y, 0, 1)) * (0.55 + 0.45 * step(0.0, 0.12, np.abs(y))))
    return out


PATTERNS = dict(braid=_braid, beads=_beads, waves=_waves, teeth=_teeth, leaves=_leaves)


def rivets(d, inside=0.012, every=0.035, r=0.0042, sides='', stuff='steel', high=0.75, **kw):
    """Heads of rivets in a row along the edges."""
    s, e = d.along(sides), d.edge(sides)
    n = np.maximum(1, np.round(d.round(sides) / every))
    gap = d.round(sides) / n
    q = np.mod(s, gap) - gap / 2
    k = np.clip(1 - (q * q + (e - inside) ** 2) / (r * r), 0, 1)
    # A ring of dirt around each.
    far = np.sqrt(q * q + (e - inside) ** 2)
    d.h += np.sqrt(k) * r * high - np.exp(-((far - r * 1.15) / (r * 0.28)) ** 2) * 0.0005
    if stuff:
        d.lay(stuff, step(0.0, 0.12, k), **kw)


def groove(d, x, wide=0.0025, deep=0.0012):
    """Cut in where x (metres) is about 0."""
    d.h -= np.exp(-(x / wide) ** 2) * deep


def ridge(d, x, wide=0.006, high=0.004):
    d.h += np.exp(-np.abs(x) / wide) * high


def flutes(d, x, every=0.03, high=0.0032, mask=1.0):
    """Hammered into folds, which makes it stiff: sharp ridges with round hollows between them."""
    q = np.abs(np.mod(x / every, 1) - 0.5) * 2
    d.h += (np.abs(np.sin(PI / 2 * (1 - q))) ** 0.7 * -1 + 1) * high * mask


def dents(d, much=0.0016, size=0.07, cuts=0.5):
    n = noise(d.p, size, 201 + d.seed, 3)
    d.h += n * much * 0.22 - step(0.60, 1.0, noise(d.p, size * 0.8, 205 + d.seed, 2)) * much * 0.9
    if cuts:
        # Where blades have slid off.
        rng = np.random.default_rng(d.seed + 77)
        for _ in range(int(3 * cuts + 0.5) + 1):
            u, v, a = rng.uniform(0.1, 0.9) * d.wide, rng.uniform(0.1, 0.9) * d.long, rng.uniform(-0.7, 0.7) + 0.6
            x, y = (d.s - u) * math.cos(a) + (d.t - v) * math.sin(a), -(d.s - u) * math.sin(a) + (d.t - v) * math.cos(a)
            l = rng.uniform(0.02, 0.06)
            d.h -= np.exp(-(y / 0.0011) ** 2) * step(l, l * 0.5, np.abs(x)) * 0.0011 * cuts


def rings(d, size=0.0105, stuff='mail', **kw):
    """Chain mail: rows of rings, each through four others."""
    x, y = d.s / size, d.t / (size * 0.62)
    row = np.floor(y)
    best = np.zeros(d.u.shape, f32)
    for k in (-1, 0, 1):
        q = row + k
        cx = np.floor(x - 0.5 * np.mod(q, 2)) + 0.5 + 0.5 * np.mod(q, 2)
        dx, dy = (x - cx), (y - (q + 0.5)) * 0.62
        r = np.sqrt(dx * dx + dy * dy)
        tube = np.sqrt(np.clip(1 - ((r - 0.40) / 0.135) ** 2, 0, 1))
        # Each ring leans: its lower half lies over the row below.
        lift = tube * (0.72 + 0.55 * np.where(np.mod(q, 2) > 0.5, 1, -1) * dx + 0.55 * dy)
        best = np.maximum(best, lift)
    d.ring = np.clip(best, 0, 1).astype(f32)
    d.h += d.ring * size * 0.26 + noise(d.p, 0.05, 211, 2) * 0.0012
    d.lay(stuff, 1.0, **kw)


def weave(d, much=1.0, tile=0.34):
    d.h += (look('cloth', 'ao', d.s + d.luck, d.t + d.luck, tile)[..., 0] - 0.7) * 0.0006 * much


def grain(d, much=1.0, tile=0.5):
    a = look('leather', 'albedo', d.s + d.luck, d.t + d.luck * 0.6, tile).mean(-1)
    d.h += (np.clip(a, 0.3, 2.2) - 1) * 0.0007 * much + (look('leather', 'ao', d.s + d.luck, d.t + d.luck * 0.6, tile)[..., 0] - 0.7) * 0.0005 * much


def pitted(d, much=1.0, tile=0.62):
    a = look('steel', 'albedo', d.s + d.luck, d.t + d.luck * 1.7, tile).mean(-1)
    d.h += (np.clip(a, 0.4, 1.8) - 1) * 0.00028 * much + (look('steel', 'ao', d.s + d.luck, d.t + d.luck * 1.7, tile)[..., 0] - 0.8) * 0.00022 * much


def stitches(d, inside=0.006, every=0.008, sides='', colour=(0.22, 0.17, 0.10)):
    s, e = d.along(sides), d.edge(sides)
    q = np.abs(np.mod(s, every) - every / 2)
    k = step(0.0014, 0.0007, np.abs(e - inside)) * step(every * 0.40, every * 0.30, q)
    d.h += k * 0.0009 - np.exp(-((e - inside) / 0.0022) ** 2) * 0.0009
    d.lay('cloth', k, colour=colour, dirty=0)


def torn(d, deep=0.05, size=0.03, holes=0.0, sides='B', seed=0, sharp=1.0):
    """The hem in rags. Cuts into the picture, not into the mesh."""
    e = d.edge(sides)
    s = d.along(sides)
    q = np.stack([s, s * 0, s * 0], -1)
    n = noise(q, size * 2.4, 221 + seed + d.seed, 3) * 0.6 + np.abs(noise(q, size, 227 + seed + d.seed, 2)) * 0.8
    # Threads that hang out of it.
    fine = noise(np.stack([s * 9, e * 0.7, s * 0], -1), size * 0.5, 231 + seed, 2)
    d.alpha = np.minimum(d.alpha, step(-0.0012, 0.0012, e - deep * np.clip(0.42 + n * sharp, 0.0, 1.6) - fine * 0.004)).astype(f32)
    if holes:
        w = noise(d.p, 0.07, 241 + seed + d.seed, 3) - (1.15 - holes) - np.clip(e / 0.5, 0, 0.4)
        d.alpha = np.minimum(d.alpha, step(0.02, -0.02, w)).astype(f32)
    d.frayed = step(0.03, 0.0, e - deep * np.clip(0.42 + n * sharp, 0.0, 1.6))


# ---------------------------------------------------------------- the figure

#: Which group of the mesh belongs to which place of the gear (equipment/types.ts); the game leaves a group out when something else is worn there.
SLOTS = ('', 'head', 'chest', 'shoulders', 'cloak', 'hands', 'feet', 'belt')


class Sheet:
    pass


class Figure:
    def __init__(self, name, side=2048, faces=(22000, 4000), pose=None, seed=1):
        self.name, self.side, self.faces, self.pose, self.seed = name, side, faces, pose, seed
        self.sheets = []
        self.quality, self.small = (76, 76, 70), 512
        self.slot = ''

    def add(self, joint, f, dress, free='', closed=False, thick=0.0, face=None, mirror=None, second=None, share=1.0, fine=1.0, group=0, copies=None, small=False, into=0.016, name='', chain=None, rows=0):
        """free: which of its sides (L, R, T, B) are real edges with thickness. closed: u goes round. face: where its outside looks, if
        that cannot be guessed. mirror: the joint that gets the same thing on the other side. second: (joint, function of the place
        that gives 0 to 1). share: how much sharper its pictures are. fine: how much finer its mesh. group: 1 to 7, may be left out in
        the game. copies: matrices. small: not in the coarse mesh. chain: for what hangs down through many joints: a function of the
        place that gives how many joints down it is (1.5: half of the second, half of the third), and their names."""
        q = Sheet()
        q.__dict__.update(joint=joint, f=f, dress=dress, free=free, closed=closed, thick=thick, face=face, mirror=mirror, second=second, share=share, fine=fine, group=group or SLOTS.index(self.slot), copies=copies or [np.eye(4)], small=small, into=into, chain=chain, rows=rows or (18 if chain else 8 if second and second[0].startswith(('robe', 'tab', 'tail')) else 0), name=name or f'{joint}{len(self.sheets)}', i=len(self.sheets))
        self.sheets.append(q)
        return q

    # ------------------------------------------------ meshes

    def _measure(self, q):
        n = 65
        u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
        p = q.f(u, v)
        du, dv = np.diff(p, axis=1), np.diff(p, axis=0)
        lu, lv = np.sqrt((du * du).sum(-1)).sum(1), np.sqrt((dv * dv).sum(-1)).sum(0)
        q.wide, q.long = max(1e-4, float(np.quantile(lu, 0.85))), max(1e-4, float(np.quantile(lv, 0.85)))
        # The outside.
        c = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
        if q.face is not None:
            q.sign = 1.0 if (c * np.asarray(q.face, float)).sum() > 0 else -1.0
        else:
            q.sign = 1.0 if (c * (p - p.mean((0, 1)))).sum() > 0 else -1.0
        # How bent it is: how far a straight piece would be off, for each line.
        def bent(a, axis):
            d2 = np.diff(a, 2, axis=axis)
            m = np.sqrt((d2 * d2).sum(-1)) * (n - 1) ** 2
            m = np.quantile(m, 0.93, axis=1 - axis)
            m = np.concatenate([m[:1], m, m[-1:]])
            return np.sqrt(gaussian_filter(m, 1.2) / 8)
        q.bu, q.bv = bent(p, 1), bent(p, 0)

    def _lines(self, k, tol, least):
        """Where the lines of the mesh go: closer where it is bent."""
        dens = k / math.sqrt(tol)
        dens = np.maximum(dens, dens.max() * 0.12) + 1e-6
        c = np.concatenate([[0], np.cumsum((dens[1:] + dens[:-1]) / 2)]) / (len(dens) - 1)
        n = max(least, int(math.ceil(c[-1] - 0.15)))
        return np.interp(np.linspace(0, c[-1], n + 1), c, np.linspace(0, 1, len(dens)))

    def _grid(self, q, tol, coarse):
        t = tol / q.fine
        u = self._lines(q.bu, t, (5 if not coarse else 4) if q.closed else 1)
        # What bends in the game needs lines where it bends, however flat it hangs now.
        v = self._lines(q.bv, t, q.rows and (max(2, q.rows * 5 // 9) if coarse else q.rows) or 1)
        if q.rows:
            v = np.sort(lerp(v, np.linspace(0, 1, len(v)), 0.6))
        return u, v

    def _count(self, tol, coarse):
        n = 0
        for q in self.sheets:
            if coarse and q.small:
                continue
            u, v = self._grid(q, tol, coarse)
            rim = 0 if coarse or not q.thick else sum((len(u) if s in 'TB' else len(v)) - 1 for s in q.free) * 4
            n += ((len(u) - 1) * (len(v) - 1) * 2 + rim) * len(q.copies) * (2 if q.mirror else 1)
        return n

    def _tolerance(self, want, coarse):
        a, b = 1e-6, 0.2
        for _ in range(40):
            m = math.sqrt(a * b)
            a, b = (m, b) if self._count(m, coarse) > want else (a, m)
        return b

    def _normals(self, q, u, v):
        e = 1.5e-3
        wrap = (lambda x: x) if q.closed else (lambda x: np.clip(x, 0, 1))
        cl = lambda x: np.clip(x, 0, 1)
        pu = q.f(wrap(u + e), v) - q.f(wrap(u - e), v)
        pv = q.f(u, cl(v + e)) - q.f(u, cl(v - e))
        n = np.cross(pu, pv)
        bad = (n * n).sum(-1) < 1e-22
        if bad.any():
            # At a pole all the lines meet: a little beside it there is a surface again.
            v2 = np.clip(v, 0.012, 0.988)
            pu = q.f(wrap(u + e * 4), v2) - q.f(wrap(u - e * 4), v2)
            pv = q.f(u, cl(v2 + e)) - q.f(u, cl(v2 - e))
            n = np.where(bad[..., None], np.cross(pu, pv), n)
        return unit(n) * q.sign

    def _mesh(self, tol, coarse, joints):
        """Records of corners, triangles, and the same in one piece for the light."""
        rec, tri, count = [], [], 0
        x0y0 = 1 / self.side
        for q in self.sheets:
            if coarse and q.small:
                continue
            u, v = self._grid(q, tol, coarse)
            uu, vv = np.meshgrid(u, v)
            p, n = q.f(uu, vv), self._normals(q, uu, vv)
            nu, nv = len(u), len(v)
            idx = np.arange(nu * nv).reshape(nv, nu)
            a, b, c, d = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
            f = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
            P, N, U, V = [p.reshape(-1, 3)], [n.reshape(-1, 3)], [uu.ravel()], [vv.ravel()]
            F = [f]
            base = nu * nv
            if q.thick and not coarse:
                for s in q.free:
                    # Over the edge, and a little way back on the inside. The picture is folded back the same way.
                    k = {'T': (u, np.zeros(nu)), 'B': (u, np.ones(nu)), 'L': (np.zeros(nv), v), 'R': (np.ones(nv), v)}[s]
                    span = q.wide if s in 'LR' else q.long
                    into = min(q.into, span * 0.4) / span
                    ku, kv = k
                    iu = ku + into * (s == 'L') - into * (s == 'R')
                    iv = kv + into * (s == 'T') - into * (s == 'B')
                    pe, ne = q.f(ku, kv), self._normals(q, ku, kv)
                    pi, ni = q.f(iu, iv), self._normals(q, iu, iv)
                    out = unit(pe - pi)
                    w = min(q.thick * 1.2, q.into) / span
                    bu, bv = ku + w * (s == 'L') - w * (s == 'R'), kv + w * (s == 'T') - w * (s == 'B')
                    m = len(ku)
                    P += [pe, pe - ne * q.thick, pi - ni * q.thick]
                    N += [unit(out + ne * 0.35), unit(out - ne * 0.8), -ni]
                    U += [ku, bu, iu]
                    V += [kv, bv, iv]
                    for j in range(2):
                        o = base + j * m
                        r = np.arange(m - 1)
                        F += [np.stack([o + r, o + r + 1, o + m + r + 1], 1), np.stack([o + r, o + m + r + 1, o + m + r], 1)]
                    base += 3 * m
            P, N, U, V, F = np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(V), np.concatenate(F)
            # Counter-clockwise as seen from outside.
            g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            F = F[(g * g).sum(1) > 1e-18]
            g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            wrong = (g * (N[F[:, 0]] + N[F[:, 1]] + N[F[:, 2]])).sum(1) < 0
            F[wrong] = F[wrong][:, ::-1]
            t = np.stack([(q.x + U * q.w) * x0y0, (q.y + V * q.h) * x0y0], 1)
            part = np.clip(q.second[1](P), 0, 1) if q.second else np.zeros(len(P))
            links = None
            if q.chain:
                down, names = q.chain
                k = np.clip(down(P), 0, len(names) - 1)
                lo = np.minimum(np.floor(k).astype(int), len(names) - 2)
                part = k - lo
                num = np.array([joints.index(n) for n in names])
                links = num[lo], num[lo + 1]
            for k, m in enumerate(q.copies):
                for side in (0, 1) if q.mirror else (0,):
                    p2 = moved(m, P)
                    n2 = unit(N @ np.linalg.inv(m[:3, :3]))
                    f2 = F
                    if np.linalg.det(m[:3, :3]) < 0:
                        f2 = f2[:, ::-1]
                    j = q.joint
                    j2 = q.second[0] if q.second else None
                    if side:
                        p2, n2, f2 = p2 * (-1, 1, 1), n2 * (-1, 1, 1), f2[:, ::-1]
                        j = q.mirror
                        j2 = j2 and j2.replace('_r', '_l')
                    rec.append(dict(p=p2, n=n2, t=t, j=j, j2=j2, part=part, group=q.group, links=links, first=k == 0 and side == 0))
                    tri.append(f2 + count)
                    count += len(p2)
        return rec, np.concatenate(tri)

    # ------------------------------------------------ pictures

    def _pack(self):
        """Every sheet gets a place in the picture, as large as it is in the world."""
        pad, side = 3, self.side
        def fits(k):
            for q in self.sheets:
                w, h = q.wide * k * q.share, q.long * k * q.share
                q.w, q.h = max(4, min(side - 2 * pad, round(w))), max(4, min(side - 2 * pad, round(h)))
            sky = [(0, 0, side)]
            for q in sorted(self.sheets, key=lambda q: (-q.h, -q.w)):
                w, h = q.w + 2 * pad, q.h + 2 * pad
                best = None
                for i in range(len(sky)):
                    x = sky[i][0]
                    if x + w > side:
                        break
                    y, j, left = 0, i, w
                    while left > 0:
                        y = max(y, sky[j][1])
                        left -= sky[j][2]
                        j += 1
                    if y + h <= side and (best is None or (y + h, x) < best[:2]):
                        best = y + h, x, y
                if best is None:
                    return False
                top, x, y = best
                q.x, q.y = x + pad, y + pad
                new = []
                for sx, sy, sw in sky:
                    if sx + sw <= x or sx >= x + w:
                        new.append((sx, sy, sw))
                        continue
                    if sx < x:
                        new.append((sx, sy, x - sx))
                    if sx + sw > x + w:
                        new.append((x + w, sy, sx + sw - x - w))
                new.append((x, top, w))
                sky = sorted(new)
            return True
        a, b = 20.0, 6000.0
        for _ in range(26):
            m = (a + b) / 2
            a, b = (m, b) if fits(m) else (a, m)
        fits(a)
        self.dots = a

    def _dots(self, q, tol):
        i, j = np.meshgrid(np.arange(-1, q.w + 1) if q.closed else np.arange(q.w), np.arange(q.h))
        # A tube goes on beyond its seam.
        us, vs = np.mod((i + 0.5) / q.w, 1), (j + 0.5) / q.h
        u = us
        p = q.f(us, vs)
        n = self._normals(q, us, vs)
        s, t = us * q.wide, vs * q.long
        free = q.free
        sides = dict(L=s, R=q.wide - s, T=t, B=q.long - t)
        big = np.full(u.shape, 9.0)

        def edge(which=''):
            e = big
            for k in which or free:
                e = np.minimum(e, sides[k])
            return e

        def along(which=''):
            which = which or free
            e = edge(which)
            a = np.zeros(u.shape)
            for k in which:
                a = np.where(sides[k] <= e, t if k in 'LR' else s, a)
            return a

        def round_(which=''):
            which = which or free
            e = edge(which)
            a = np.full(u.shape, 1.0)
            for k in which:
                a = np.where(sides[k] <= e, q.long if k in 'LR' else q.wide, a)
            return a
        rng = np.random.default_rng(self.seed * 1000 + q.i)
        d = Dots(u=us, v=vs, s=s, t=t, l=sides['L'], r=sides['R'], o=sides['T'], b=sides['B'], p=p + q.i * 0.713, at=p, n=n, wide=q.wide, long=q.long, edge=edge, along=along, round=round_, luck=float(rng.uniform(0, 5)), seed=int(rng.integers(0, 90)), frayed=np.zeros(u.shape, f32))
        return d

    def _slopes(self, q, d, tol):
        """The true normal of every dot, and what the light mesh would show there without a picture."""
        D = d.at + d.n * d.h[..., None]
        def diff(a, axis):
            return np.gradient(a, axis=axis)
        n = unit(np.cross(diff(D, 1), diff(D, 0))) * q.sign
        bad = ~np.isfinite(n).all(-1) | ((n * d.n).sum(-1) < 0.05)
        n = np.where(bad[..., None], d.n, n)
        lu, lv = self._grid(q, tol, False)
        uu, vv = np.meshgrid(lu, lv)
        P, N = q.f(uu, vv), self._normals(q, uu, vv)
        def spread(x, lines):
            k = np.clip(np.searchsorted(lines, x, side='right') - 1, 0, len(lines) - 2)
            return k, np.clip((x - lines[k]) / np.maximum(lines[k + 1] - lines[k], 1e-9), 0, 1)
        ku, a = spread(d.u, lu)
        kv, b = spread(d.v, lv)
        A, B, C, E = (lambda g: (g[kv, ku], g[kv, ku + 1], g[kv + 1, ku], g[kv + 1, ku + 1]))(P)
        a, b = a[..., None], b[..., None]
        Tu = ((B - A) * (1 - b) + (E - C) * b) / np.maximum(lu[ku + 1] - lu[ku], 1e-9)[..., None] / q.w
        Tv = ((C - A) * (1 - a) + (E - B) * a) / np.maximum(lv[kv + 1] - lv[kv], 1e-9)[..., None] / q.h
        A, B, C, E = (lambda g: (g[kv, ku], g[kv, ku + 1], g[kv + 1, ku], g[kv + 1, ku + 1]))(N)
        M = unit(lerp(lerp(A, B, a), lerp(C, E, a), b))
        # As the shader does it: see stage/glsl-figure.ts.
        s = np.sign((M * np.cross(Tu, Tv)).sum(-1, keepdims=True))
        T, S = np.cross(Tv, M) * s, np.cross(M, Tu) * s
        k = 1 / np.maximum(np.sqrt(np.maximum((T * T).sum(-1), (S * S).sum(-1))), 1e-12)[..., None]
        T, S = T * k, S * k
        tt, ss, ts = (T * T).sum(-1), (S * S).sum(-1), (T * S).sum(-1)
        x, y, z = (n * T).sum(-1), (n * S).sum(-1), np.maximum((n * M).sum(-1), 0.12)
        det = np.maximum(tt * ss - ts * ts, 1e-6)
        x, y = (x * ss - y * ts) / det, (y * tt - x * ts) / det
        l = np.sqrt(x * x + y * y + z * z)
        # How it is bent: ridges are worn, hollows are dirty. Metres of one dot matter.
        dot_ = 1 / (self.dots * q.share)
        g = lambda a, r: gaussian_filter(a, max(0.6, r / dot_), mode='nearest')
        near, far = d.h - g(d.h, 0.004), d.h - g(d.h, 0.014)
        bent = np.clip(near / 0.0009, -1, 1) * 0.65 + np.clip(far / 0.0022, -1, 1) * 0.5
        shape = -(diff(n, 1) * unit(Tu)).sum(-1) - (diff(n, 0) * unit(Tv)).sum(-1)
        shape = -g(shape, 0.003) / dot_
        bent = bent + np.clip(shape / 260, -0.5, 0.5)
        e = d.edge()
        d.ridge = np.clip(bent + step(0.005, 0.0, e) * 0.55, 0, 1).astype(f32)
        d.hollow = np.clip(-bent, 0, 1).astype(f32)
        d.near = near
        return np.stack([x / l, y / l], -1)

    def solid(self, out):
        """Measures, packs and writes the meshes only: the pictures stay as they are."""
        out = pathlib.Path(out)
        out.mkdir(parents=True, exist_ok=True)
        for q in self.sheets:
            self._measure(q)
        self._pack()
        tol = self._tolerance(self.faces[0], False)
        joints = []
        for q in self.sheets:
            for j in (*(q.chain[1] if q.chain else ()), q.joint, q.mirror, q.second and q.second[0], q.second and q.mirror and q.second[0].replace('_r', '_l')):
                if j and j not in joints:
                    joints.append(j)
        lods = [self._mesh(tol, False, joints)]
        if self.faces[1]:
            lods.append(self._mesh(self._tolerance(self.faces[1], True), True, joints))
        scale = max(float(np.abs(r['p']).max()) for r in lods[0][0]) * 1.001
        self._bin(out, joints, scale, lods)
        return tol, joints, lods

    def write(self, out, preview=None, keep=None):
        began = time.time()
        out = pathlib.Path(out)
        tol, joints, lods = self.solid(out)
        # Light in corners.
        tmp = pathlib.Path(keep or out) / f'{self.name}-light.npz'
        rec, tri = lods[0]
        flags = np.concatenate([np.full(len(r['p']), r['first']) for r in rec])
        of = np.concatenate([np.full(len(r['p']), joints.index(r['j']), np.int32) for r in rec])
        np.savez(tmp, p=np.concatenate([r['p'] for r in rec]).astype(f32), n=np.concatenate([r['n'] for r in rec]).astype(f32), t=np.concatenate([r['t'] for r in rec]).astype(f32), j=of, first=flags, tri=tri.astype(np.int32), names=np.array(joints), pose=json.dumps(self.pose or {}))
        light = tmp.with_suffix('.png')
        r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', str(HERE / 'plates_blender.py'), '--', 'light', str(tmp), str(light), str(self.side // 2)], capture_output=True, text=True)
        if not light.exists():
            raise RuntimeError(r.stdout[-1500:] + r.stderr[-1500:])
        open_ = np.asarray(Image.open(light).convert('L'), f32) / 255
        light.unlink()
        tmp.unlink()
        open_ = zoom(open_, 2, order=1)
        # The pictures.
        s = self.side
        C, N, M = np.zeros((s, s, 4), f32), np.zeros((s, s, 3), f32), np.zeros((s, s, 3), f32)
        C[..., :3], C[..., 3], N[..., :2], N[..., 2], M[..., 0] = 0.05, 1, 0.5, 1, 0.8
        for q in self.sheets:
            d = self._dots(q, tol)
            q.dress(d)
            slope = self._slopes(q, d, tol)
            round_ = 1 if q.closed else 0
            win = (slice(q.y, q.y + q.h), slice(q.x - round_, q.x + q.w + round_))
            d.open = open_[win]
            col, rough, metal, own = d.paint()
            cave = np.clip(1 - np.clip(-d.near / 0.0011, 0, 1) * 0.55, 0, 1)
            whole = (slice(q.y - 3, q.y + q.h + 3), slice(q.x - 3, q.x + q.w + 3))
            for sheet, a in ((C, [np.clip(col, 0, 1), d.alpha[..., None]]), (N, [slope * 0.5 + 0.5, (d.open * cave)[..., None]]), (M, [np.broadcast_to(x, d.u.shape)[..., None] for x in (rough, metal, own)])):
                a = np.concatenate(a, -1)
                if q.closed:
                    a = np.pad(a[:, 1:-1], ((0, 0), (3, 3), (0, 0)), 'wrap')
                    a = np.pad(a, ((3, 3), (0, 0), (0, 0)), 'edge')
                else:
                    a = np.pad(a, ((3, 3), (3, 3), (0, 0)), 'edge')
                sheet[whole] = a
        rgb = C[..., :3]
        C[..., :3] = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - 0.055)
        save = lambda a, k, quality, lossless=False: Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)).save(out / f'{self.name}-{k}.webp', quality=quality, method=6)
        has = bool((C[..., 3] < 0.5).any())
        save(C if has else C[..., :3], 'c', self.quality[0])
        save(N, 'n', self.quality[1])
        save(M, 'm', self.quality[2])
        small = lambda a: Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((self.small, self.small), Image.LANCZOS)
        small(C if has else C[..., :3]).save(out / f'{self.name}-c-s.webp', quality=78, method=6)
        small(M).save(out / f'{self.name}-m-s.webp', quality=72, method=6)
        kb = {p.name[len(self.name):]: round(p.stat().st_size / 1024) for p in sorted(out.glob(f'{self.name}[-.]*')) if p.suffix in ('.webp', '.bin')}
        print('MADE', self.name, 'triangles', [len(t) for _, t in lods], 'sheets', len(self.sheets), 'dots a metre', round(self.dots), kb, round(time.time() - began, 1), 's', flush=True)

    def _bin(self, out, joints, scale, lods):
        head, blob = {'form': 2, 'joints': joints, 'scale': scale, 'lods': []}, b''
        for rec, tri in lods:
            n = sum(len(r['p']) for r in rec)
            a = np.zeros(n, dtype=[('p', '<i2', 3), ('j', 'u1'), ('b', 'u1'), ('n', 'i1', 3), ('k', 'u1'), ('t', '<u2', 2)])
            o = 0
            for r in rec:
                m = len(r['p'])
                w = a[o:o + m]
                p, q = r['p'], r['n']
                w['p'] = np.clip(np.round(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1) / scale * 32767), -32767, 32767)
                w['n'] = np.round(np.clip(np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1), -1, 1) * 127)
                w['t'] = np.round(np.clip(r['t'], 0, 1) * 65535)
                w['j'] = r['links'][0] if r['links'] else joints.index(r['j'])
                w['b'] = r['links'][1] if r['links'] else joints.index(r['j2']) if r['j2'] else 0
                w['k'] = np.round(r['part'] * 31).astype(np.uint8) | (r['group'] << 5)
                o += m
            f = tri.astype('<u4' if n > 65535 else '<u2')
            head['lods'].append({'verts': n, 'faces': len(f), 'wide': f.dtype.itemsize})
            blob += a.tobytes() + f.tobytes()
            blob += b'\0' * (-len(blob) % 4)
        text = json.dumps(head).encode()
        text += b' ' * (-len(text) % 4)
        (out / f'{self.name}.bin').write_bytes(gzip.compress(struct.pack('<I', len(text)) + text + blob, 9, mtime=0))
