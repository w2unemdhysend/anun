"""Painting side of the avatar frames: turns the data that kit.py wrote into illustrated pictures.

Every pixel of a body looks up its colour in a short ramp from shade to light by the way it faces one lamp in the upper left.
Dark lines come from the outline of the bodies, not from their texture, so they keep one weight in every frame.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOM = 160
SIZE = 320
LAMP = np.array([-0.5, 0.62, 0.6])
LAMP = LAMP / np.linalg.norm(LAMP)
SPARK = LAMP + np.array([0, 0, 1])
SPARK = SPARK / np.linalg.norm(SPARK)


# ------------------------------------------------------------------ colour

M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
M1I, M2I = np.linalg.inv(M1), np.linalg.inv(M2)


def rgb(c):
    if not isinstance(c, str):
        return np.asarray(c, dtype=float)
    return np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)]) / 255


def lab(c):
    c = np.clip(c, 0, 1)
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return np.cbrt(lin @ M1.T) @ M2.T


def unlab(c):
    lin = np.clip((c @ M2I.T) ** 3 @ M1I.T, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def gradient(stops, x):
    """`stops` is [(place, colour)...], mixed the way the eye does. Gives OKLab."""
    at = np.array([s[0] for s in stops], dtype=float)
    col = np.array([lab(rgb(s[1])) for s in stops])
    return np.stack([np.interp(x, at, col[:, i]) for i in range(3)], -1)


def lean(c, light, hue):
    """Lighter or darker, with the hue pulled to one side, as a painter mixes a shade."""
    out = c.copy()
    out[..., 0] = np.clip(c[..., 0] * light if light < 1 else c[..., 0] + (1 - c[..., 0]) * (light - 1), 0, 1)
    out[..., 1:] = c[..., 1:] * (0.9 if light < 1 else 0.85) + lab(rgb(hue))[1:] * 0.18
    return out


def ramp(stops, x):
    return unlab(gradient(stops, x))


CHROME = [(-1, '#59607c'), (-0.6, '#c9d2e6'), (-0.42, '#eef2fb'), (-0.16, '#7d88a4'), (-0.06, '#10111d'), (0.16, '#23283f'), (0.24, '#8fa2c4'), (0.42, '#ffffff'), (0.7, '#f2f6ff'), (1, '#9db2d8')]


# ------------------------------------------------------------------ bodies


class Mat:
    """How a body is painted. Only `base` is needed; `shade`, `light` and `line` follow from it unless given.

    base    a colour, or stops [(u, colour)...] along the body (`by='v'`: across it)
    soft    0 gives flat steps like in a cartoon, 1 a smooth roll
    gloss   strength of the small highlight, `tight` how small
    metal   stops of a reflection ramp instead of the lamp
    clear   0 solid; else how much of the middle can be seen through, the edges stay
    bounce  colour thrown back from below right
    edge    weight of the line around it, 1 as in the rest of the group
    crease  colour of the lines inside, when it is not `line`
    hook    last word on colour and opacity: (c, a, normal, u, v, contact) -> (c, a)
    quiet   lies on another body like paint: no line where the two touch
    lamp    light from another side: (0, 0, 1) for what turns round, so that its light does not turn with it
    """

    def __init__(self, base='#888888', shade=None, light=None, line=None, soft=0.5, gloss=0.0, tight=0.5, metal=None, tint=None, clear=0.0, bounce=None, by='u', lit=False, dark=0.62, bright=1.3, cool='#3a1a6a', warm='#ffd08a', depth=0.6, inside=None, hook=None, edge=1.0, crease=None, quiet=False, lamp=None):
        self.__dict__.update(locals())
        del self.__dict__['self']


def body(d, sel, m):
    """Colour and opacity of the pixels `sel` for one material."""
    n = d['n'][sel].astype(float)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    lamp = LAMP if m.lamp is None else np.asarray(m.lamp, float)
    u = d['uv'][sel][:, 0 if m.by == 'u' else 1].astype(float)
    ao = d['ao'][sel].astype(float)
    pick = lambda c: gradient(c, u) if isinstance(c, list) else np.broadcast_to(lab(rgb(c)), (len(u), 3)).copy()
    base = pick(m.base)
    if m.inside is not None:
        far = d['back'][sel]
        base[far] = pick(m.inside)[far]
    if m.lit:
        return unlab(base), np.ones(len(u))
    if m.metal:
        r = 2 * n[:, 2:3] * n - np.array([0, 0, 1])
        e = np.clip(r[:, 1] * 0.86 - r[:, 0] * 0.42, -1, 1)
        c = gradient(m.metal, e)
        c[:, 0] *= 1 - 0.55 * (1 - smooth(0.25, 0.9, ao))
        if m.tint:
            t = lab(rgb(m.tint))
            c[:, 1:] = c[:, 1:] * 0.5 + t[1:] * (0.4 + 0.6 * (1 - np.abs(c[:, 0:1] - 0.6)))
        c = unlab(c)
    else:
        x = 0.5 + 0.5 * n @ lamp - m.depth * (1 - smooth(0.15, 0.95, ao)) * 0.55
        shade = pick(m.shade) if m.shade else lean(base, m.dark, m.cool)
        light = pick(m.light) if m.light else lean(base, m.bright, m.warm)
        w = 0.02 + 0.2 * m.soft
        a, b = smooth(0.47 - w, 0.47 + w, x)[:, None], smooth(0.86 - w * 0.7, 0.86 + w * 0.7, x)[:, None]
        c = shade + (base - shade) * a
        c = unlab(c + (light - c) * b)
        if m.bounce:
            k = smooth(0.25, 0.95, n @ np.array([0.62, -0.66, 0.1])) * (1 - n[:, 2]) * smooth(0.3, 0.9, ao)
            c = c + (rgb(m.bounce) - c) * (0.75 * k)[:, None]
    if m.gloss:
        h = n @ SPARK
        cut = 0.9 + 0.095 * m.tight
        k = smooth(cut - 0.012, cut + 0.012, h) * m.gloss
        c = c + (1 - c) * k[:, None]
    else:
        k = 0
    if m.clear:
        edge = (1 - np.clip(n[:, 2], 0, 1)) ** 1.3
        alpha = np.clip((1 - m.clear) + m.clear * smooth(0.12, 0.8, edge), 0, 1)
        alpha = np.maximum(alpha, k)
    else:
        alpha = np.ones(len(u))
    if m.hook:
        c, alpha = m.hook(c, alpha, n, *d['uv'][sel].astype(float).T, ao)
    return np.clip(c, 0, 1), alpha


def disk(r):
    r = max(1, int(round(r)))
    y, x = np.ogrid[-r : r + 1, -r : r + 1]
    return (x * x + y * y <= r * r + r * 0.6).astype(np.uint8)


def paint_group(d, mats, kinds, outer=1.4, inner=0.8, step=2.0, line=None, weight=0.35):
    """One group of bodies as premultiplied colour, with its lines. `step`: how deep a jump has to be to get a line, `weight`: how much thicker the lines are below right."""
    ids = d['id'].astype(int)
    h, w = ids.shape
    px = w / ROOM
    mask = ids > 0
    out = np.zeros((h, w, 4))
    lines = np.zeros((h, w, 3))
    weights = np.ones((h, w))
    creases = np.zeros((h, w, 3))
    loud = mask.copy()
    for name in sorted(set(kinds.values())):
        here = np.isin(ids, [i for i, k in kinds.items() if k == name])
        if not here.any():
            continue
        m = mats[name]
        c, a = body(d, here, m)
        out[here] = np.c_[c * a[:, None], a]
        weights[here] = m.edge
        if m.quiet:
            loud[here] = False
        if m.line or line:
            lines[here] = rgb(m.line or line)
        else:
            b = m.base[len(m.base) // 2][1] if isinstance(m.base, list) else m.base
            lines[here] = unlab(lean(lab(rgb(b)), 0.3, '#2a0a3a'))
        creases[here] = rgb(m.crease) if m.crease else lines[here]
    if inner:
        z = np.where(mask, d['z'], -1e4).astype(np.float32)
        near = cv2.dilate(z, disk(inner * px))
        edge = mask & (near - z > step)
        # Bodies that touch without a jump in depth get a thin line as well.
        wide = ids.astype(np.float32)
        k = disk(inner * px * 0.5)
        lo = -cv2.dilate(-np.where(loud, wide, 1e4).astype(np.float32), k)
        hi = cv2.dilate(np.where(loud, wide, -1).astype(np.float32), k)
        edge |= mask & (hi - lo > 0.5) & (cv2.dilate(z, k) - z > 0.02)
        soft = cv2.GaussianBlur(edge.astype(np.float64), (0, 0), 1.2) * mask
        soft = np.clip(soft * 1.4, 0, 1)[..., None] * np.minimum(1, out[..., 3:] * 1.5)
        out = out * (1 - soft) + np.concatenate([creases * soft, soft], -1)
    if outer:
        gap, near = nd.distance_transform_edt(~mask, return_indices=True)
        shift = weight * outer * px
        thick = weights[near[0], near[1]] * outer * px
        low = nd.shift(gap, (shift, shift), order=1, mode='nearest')
        a = np.clip(np.maximum(thick - gap, thick - low) + 0.5, 0, 1) * ~mask
        ring = np.concatenate([lines[near[0], near[1]] * a[..., None], a[..., None]], -1)
        out = out + ring * (1 - out[..., 3:])
    return out


# ------------------------------------------------------------------ pictures


def over(top, under):
    return top + under * (1 - top[..., 3:])


def blur(a, units):
    return cv2.GaussianBlur(a, (0, 0), units * a.shape[1] / ROOM)


def grid(n):
    c = (np.arange(n) + 0.5) / n * ROOM - ROOM / 2
    return np.meshgrid(c, -c)


def face_mask(n, grow=0.0):
    """Where the avatar is: 1 inside, soft for one pixel at the edge."""
    x, y = grid(n)
    d = np.maximum(np.maximum(np.abs(x), np.abs(y)) - 50, np.abs(x - y) / 1.41421 - 86 / 1.41421)
    return np.clip(0.5 - (d - grow) * n / ROOM, 0, 1)


def shadow(a, x=1.1, y=-1.9, soft=1.6, ink='#160309', strong=0.42):
    px = a.shape[1] / ROOM
    s = nd.shift(blur(a, soft), (-y * px, x * px), order=1)
    s = np.clip(s * strong, 0, 1)[..., None]
    return np.concatenate([rgb(ink) * s, s], -1)


def fade(n, wide=11.0):
    """Falls to nothing towards the edge of the picture, for what has no outline of its own to end at."""
    x, y = grid(n)
    return smooth(0, wide, ROOM / 2 - (np.abs(x) ** 8 + np.abs(y) ** 8) ** 0.125)[..., None]


def halo(p, soft, strong, colour=None):
    """Light around a picture: a wide blur in its own colour or in the one given."""
    b = np.stack([blur(p[..., i], soft) for i in range(4)], -1)
    a = np.clip(b[..., 3:] * strong, 0, 1) * fade(p.shape[1])
    c = rgb(colour) if colour else b[..., :3] / np.maximum(b[..., 3:], 1e-6)
    return np.concatenate([np.clip(c, 0, 1) * a, a], -1)


def shrink(p, size=SIZE):
    return cv2.resize(p, (size, size), interpolation=cv2.INTER_AREA)


def to_image(p):
    a = p[..., 3:]
    c = np.where(a > 1e-4, p[..., :3] / np.maximum(a, 1e-4), 0)
    return Image.fromarray((np.clip(np.concatenate([c, a], -1), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------ flat drawing


def canvas(n=1280):
    return np.zeros((n, n, 4))


def spots(p, n=1280):
    """Units to pixels."""
    p = np.asarray(p, dtype=float)
    return np.stack([(p[..., 0] / ROOM + 0.5) * n, (0.5 - p[..., 1] / ROOM) * n], -1)


def shape(outlines, n=1280):
    """Cover of a filled shape; more outlines cut holes. Edges are soft over one pixel."""
    a = np.zeros((n, n), np.uint8)
    cv2.fillPoly(a, [np.round(spots(o, n) * 16).astype(np.int32) for o in outlines], 255, cv2.LINE_AA, 4)
    return a / 255


def stroke(path, width, n=1280):
    """Cover of a brush line with round ends. `width` may change along it."""
    p = np.asarray(path, dtype=float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    m = max(2, int(d[-1] * n / ROOM / 1.5))
    at = np.linspace(0, d[-1], m)
    q = spots(np.stack([np.interp(at, d, p[:, 0]), np.interp(at, d, p[:, 1])], -1), n)
    w = np.interp(at, d, np.broadcast_to(np.asarray(width, float), (len(p),))) * n / ROOM / 2
    a = np.zeros((n, n), np.uint8)
    for (x, y), r in zip(q, w):
        cv2.circle(a, (int(round(x * 16)), int(round(y * 16))), int(round(r * 16)), 255, -1, cv2.LINE_AA, 4)
    return a / 255


def ink(cover, colour, alpha=1.0):
    """A colour, or a picture of colours, laid where `cover` is."""
    a = np.clip(cover * alpha, 0, 1)[..., None]
    return np.concatenate([rgb(colour) * a, a], -1)


def grown(cover, units):
    """The same shape, larger by so much all round."""
    n = cover.shape[0]
    return np.clip(units * n / ROOM - nd.distance_transform_edt(cover < 0.5) + 0.5, 0, 1)


def ringed(p, units, colour):
    """A picture with an even line around it."""
    return over(p, ink(grown(p[..., 3], units), colour))


def relief(cover, high=6.0, ridge=0.25, round_=False, z=4.0, kind=1):
    """Gives a drawn shape a body, as if Blender had written it: it rises from its edge to a ridge along the middle, or to a round back."""
    n = cover.shape[0]
    px = n / ROOM
    mask = cover > 0.5
    far = nd.distance_transform_edt(mask) / px
    h = np.minimum(far, high)
    if round_:
        h = np.sqrt(np.clip(high ** 2 - (high - h) ** 2, 0, None))
    h = blur(h, ridge)
    gy, gx = np.gradient(h * px)
    nrm = np.stack([-gx, gy, np.ones((n, n))], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    x, y = grid(n)
    uv = np.stack([x / ROOM + 0.5, y / ROOM + 0.5], -1)
    return {'n': nrm * mask[..., None], 'id': mask * kind, 'uv': uv, 'ao': np.ones((n, n)), 'z': np.where(mask, z + h, 0).astype(np.float32), 'back': np.zeros((n, n), bool)}


CELLS = 64


def pixels(art, n=1280):
    """True pixel art. `art` is a list of (rows, colours, column, row): letters are looked up in `colours`, anything else is empty.
    There is one grid of 64 by 64 for the whole square, colours are flat and nothing is half transparent."""
    p = np.zeros((CELLS, CELLS, 4))
    for rows, colours, x, y in art:
        for j, line in enumerate(rows):
            for i, ch in enumerate(line):
                if ch in colours and 0 <= y + j < CELLS and 0 <= x + i < CELLS:
                    p[y + j, x + i] = (*rgb(colours[ch]), 1)
    return np.repeat(np.repeat(p, n // CELLS, 0), n // CELLS, 1)


def load(folder, name):
    z = np.load(Path(folder) / f'{name}.npz')
    d = {k: z[k] for k in z.files}
    # A few rays for each pixel leave grain in the contact shade.
    here = (d['id'] > 0).astype(np.float32)
    d['ao'] = blur(d['ao'].astype(np.float32) * here, 0.4) / np.maximum(blur(here, 0.4), 1e-3)
    return d


def objects(folder):
    out = {}
    for o in json.loads((Path(folder) / 'objects.json').read_text()):
        out.setdefault(o['group'], {})[o['id']] = o['mat']
    return out
