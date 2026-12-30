"""What the five dead of phase 4 share: the tools of the folder above, and a few things that only they wear."""
import contextlib
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import armoury as A  # noqa: E402
import arms  # noqa: E402
import garb as G  # noqa: E402
import haunts as H  # noqa: E402
import plates as P  # noqa: E402
import risen as R  # noqa: E402
from armoury import CHEST, FORE, HIPS, SHIN, THIGH, UPPER, chain, hide, plate, wool  # noqa: E402,F401
from plates import PI, Figure, Loft, at, ball, box, cast, curve, dome, join, lerp, less, limb, on, placed, ribbon, soft, spun, step, swept, turned, unit  # noqa: E402,F401
from risen import BONE, COLD, IRON, group, link  # noqa: E402,F401

# Blender is asked for the light through the script of this folder: it knows joints that hang.
P.HERE = HERE


def hung(on_, x=0.0, y=0.0, z=0.0, turn=None):
    """Where a joint of its own is while the light is worked out."""
    return [on_, [float(v) for v in at(x, y, z, turn).ravel()]]


def longer(f, n, k, *joints):
    H.longer(f, n, k, *joints)


def scaled(f, n, k, where=(0, 0, 0)):
    """Everything since `n` larger or smaller about a place."""
    c = np.asarray(where, float)
    for q in f.sheets[n:]:
        q.f = (lambda g: lambda u, v: c + (g(u, v) - c) * k)(q.f)


def only_left(f, n):
    """Of what is mirrored since `n` only the left half stays."""
    H.lefts(f, n)


def only_right(f, n):
    H.rights(f, n)


def bark(colour, rough=1.0):
    """Old wood: long cracks, splinters, pale where hands or blows have been."""
    def dress(d):
        d.lay('wood', colour=colour, rings=1.4)
        n = P.noise(np.stack([d.s * 9, d.t * 0.7, d.s * 0], -1), 0.05, 90, 4)
        d.h += n * 0.0016 * rough
        crack = step(0.55, 0.8, P.noise(np.stack([d.s * 14, d.t * 0.8, d.s * 0 + 3], -1), 0.06, 94, 3))
        d.h -= crack * 0.0022 * rough
        d.lay('void', crack * 0.7)
    return dress


def rope(colour=(0.115, 0.086, 0.050), lay=0.0105, deep=0.0021):
    """Three strands that wind around each other."""
    def dress(d):
        d.lay('cloth', colour=colour, fade=0.5, dirty=0.7)
        q = np.mod(d.t / lay / 2.6 + d.u, 1) * 3
        d.h += np.abs(np.sin(q * PI)) ** 0.6 * deep + P.noise(np.stack([d.s * 5, d.t * 5, d.s * 0], -1), 0.012, 97, 2) * deep * 0.25
        d.lay('cloth', step(0.22, 0.0, np.abs(np.sin(q * PI))) * 0.75, colour=np.asarray(colour) * 0.22, dirty=1.0)
    return dress


def line(f, joint, points, r=0.010, colour=(0.115, 0.086, 0.050), up=(0, 0, 1), tips=(0.02, 0.02), **kw):
    """A rope along points."""
    return f.add(joint, swept(points, r, up=up, tips=tips), rope(colour, r * 1.05, r * 0.2), closed=True, share=kw.pop('share', 0.75), fine=kw.pop('fine', 0.6), **kw)


def knot(f, joint, x, y, z, r=0.022, colour=(0.115, 0.086, 0.050), turn=None, ends=0.0, **kw):
    """Three loops drawn tight, and two ends that hang from them."""
    m = at(x, y, z, turn)
    for k, (ax, az) in enumerate(((0, 0), (72, 40), (-64, 74))):
        a = np.linspace(0, 2 * PI, 11)
        f.add(joint, placed(swept(np.stack([r * 0.80 * np.sin(a), 0 * a, r * 0.62 * np.cos(a)], -1), r * 0.40, up=(0, 1, 0)), m @ at(0, 0, 0, spun(ax, 0, az))), rope(colour, r * 0.4, r * 0.09), closed=True, share=0.7, fine=0.45, small=k > 0, **kw)
    if ends:
        for s in (-1, 1):
            line(f, joint, [(x, y, z), (x + s * r * 0.8, y - r * 0.35, z - ends * 0.35), (x + s * r * 1.1, y - r * 0.1, z - ends * (1.0 if s > 0 else 0.72))], r * 0.36, colour, up=(0, 1, 0), small=s < 0, **kw)


def bands(colour, wide=0.036, tilt=0.35, dirty=0.8, seed=0, holes=0.0, shade=0.42, fade=0.7):
    """Bandages: strips wound over each other, each with its lower edge over the next, crossed here and there by another turn."""
    def dress(d):
        wool(colour, fade=fade, dirty=dirty, low=0.0, creases=0.8, weave=0.22)(d)
        a = (d.u - 0.5) * 2 * PI
        wob = P.noise(d.at, 0.11, 401 + seed, 2) * wide * 0.42
        for k, (sign, on_) in enumerate(((1, 1.0), (-1, step(0.12, 0.2, P.noise(d.at, 0.17, 407 + seed, 2))))):
            q = (d.t + wob * sign + sign * tilt * wide * 1.6 * np.sin(a + 0.8 * k)) / wide + (0.37 if k else 0)
            i = np.floor(q)
            r = q - i
            lift = (r * 0.0021 + step(0.0, 0.10, r) * 0.0006) * on_
            d.h += lift
            edge = np.maximum(step(0.12, 0.0, r), step(0.965, 1.0, r) * 0.5) * on_
            d.h -= step(0.09, 0.0, r) * 0.0016 * on_
            d.lay('cloth', edge * 0.75, colour=np.asarray(colour) * 0.25, dirty=1.0)
            tone = np.sin(i * 12.9 + 4.1 * k + seed) * 0.5
            d.lay('cloth', np.clip(np.abs(tone) * shade * 1.6, 0, 1) * on_, colour=np.asarray(colour) * (0.62 if True else 1), fade=0.4, dirty=dirty)
        if holes:
            P.torn(d, 0.0, 0.05, holes)
    return dress


def netting(colour=(0.060, 0.056, 0.038), size=0.042, cord=0.0036, rag=0.05, weed=0.0):
    """A net for fish: the holes are cut into the picture."""
    def dress(d):
        d.lay('cloth', colour=colour, fade=0.6, dirty=0.6)
        w = P.noise(d.at, 0.10, 431, 2) * size * 0.30
        a, b = (d.s + d.t + w) / size, (d.s - d.t + w) / size
        da, db = (np.abs(np.mod(q, 1) - 0.5) for q in (a, b))
        near = np.maximum(da, db)
        across = (0.5 - near) * size / math.sqrt(2)
        tie = np.hypot(0.5 - da, 0.5 - db) * size / math.sqrt(2)
        k = np.maximum(step(cord * 1.15, cord * 0.85, across), step(cord * 2.0, cord * 1.6, tie))
        d.h += np.sqrt(np.clip(1 - (across / cord) ** 2, 0, 1)) * 0.0030 + step(cord * 2.2, cord, tie) * 0.0022
        torn_ = step(0.55, 0.62, P.noise(d.at, 0.13, 437, 3))
        d.alpha = np.minimum(d.alpha, k * (1 - torn_)).astype(np.float32)
        if weed:
            m = step(0.62 - weed, 0.80 - weed, P.noise(d.at, 0.09, 441, 3))
            d.lay('hair', m, colour=(0.036, 0.046, 0.016))
            d.alpha = np.maximum(d.alpha, (m > 0.6) * step(0.0, 0.012, d.edge('LRTB'))).astype(np.float32)
        if rag:
            keep = d.alpha.copy()
            P.torn(d, rag, 0.05, 0)
            d.alpha = np.minimum(keep, d.alpha)
    return dress


def limpets(f, joint, spots, size=0.017, colour=(0.33, 0.30, 0.235), seed=0, small=False, mirror=None):
    """Shells that have grown there. spots: (place, which way it looks, how large)."""
    copies = []
    rng = np.random.default_rng(seed + 501)
    for p, n, k in spots:
        z = np.asarray(n, float) / np.linalg.norm(n)
        x = np.cross((0.31, 0.2, 0.92), z)
        x /= np.linalg.norm(x)
        a = rng.uniform(0, 6.28)
        y = np.cross(z, x)
        m = np.eye(4)
        s = k
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = (x * math.cos(a) + y * math.sin(a)) * s, (y * math.cos(a) - x * math.sin(a)) * s, z * s, np.asarray(p, float)
        copies.append(m)

    def shell(d):
        d.lay('bone', colour=colour, old=0.75)
        q = np.abs(np.mod(d.u * 6, 1) - 0.5) * 2
        d.h += (1 - q ** 2) * 0.0016 * step(0.05, 0.3, d.v)
        d.lay('void', step(0.16, 0.10, d.v))
        d.lay('moss', step(0.75, 1.0, d.v) * 0.6)
    f.add(joint, turned([(a * size, b * size) for a, b in ((0.02, 0.42), (0.26, 0.50), (0.42, 0.66), (0.72, 0.38), (1.0, -0.08))]), shell, closed=True, copies=copies, share=1.5, fine=0.18, small=small, mirror=mirror)


def kelp(colour=(0.034, 0.044, 0.014)):
    """Long wet leaves with a wavy edge."""
    def dress(d):
        d.lay('skin', colour=colour, rough=0.34, second=np.asarray(colour) * (1.7, 1.15, 0.8))
        x = np.abs(d.u - 0.5) * 2
        d.h += np.exp(-(x / 0.12) ** 2) * 0.0024 + np.sin(d.t / 0.016 + 2 * P.noise(d.at, 0.05, 451, 2)) * 0.0014 * x
        P.torn(d, 0.010, 0.022, 0.10, 'LRB')
    return dress


def leaves(f, joint, hold, n=5, long=0.45, wide=0.05, fan=0.5, out=0.03, colour=(0.034, 0.044, 0.014), seed=0, face=(0, -1, 0), small=0.4, second=None, chain_=None, down=(0, 0, -1)):
    """A handful of kelp that hangs from one place."""
    rng = np.random.default_rng(seed + 601)
    hold, face, down = (np.asarray(q, float) for q in (hold, face, down))
    face = face / np.linalg.norm(face)
    side = np.cross(down, face)
    for i in range(n):
        a = ((i + 0.5) / n * 2 - 1) * fan
        l = long * rng.uniform(0.62, 1.0)
        b, c = rng.uniform(-1, 1, 2)
        pts = [hold + side * (0.5 * wide * (i - (n - 1) / 2) * 0.8 + math.sin(a) * l * t + 0.022 * b * math.sin(t * 5 + i)) + down * (l * t * math.cos(a * 0.8)) + face * (out * math.sin(min(1, t * 2.2) * PI / 2) + 0.012 * c * math.sin(4 * t + i)) for t in np.linspace(0, 1, 6)]
        f.add(joint, ribbon(pts, lambda t, w=wide * rng.uniform(0.75, 1.15): w * np.interp(t, [0, 0.12, 0.6, 1.0], [0.35, 0.9, 1.0, 0.45]) * (1 + 0.10 * np.sin(t * 19 + i)), face), kelp(np.asarray(colour) * rng.uniform(0.75, 1.35)), face=face, share=0.8, fine=0.8, small=rng.uniform() < small, second=second, **({'chain': chain_} if chain_ else {}))


@contextlib.contextmanager
def since(f):
    """Gives the number of the first sheet that is made in here."""
    yield len(f.sheets)


# ---------------------------------------------------------------- things that lie on a body of any shape

def drape(field, mid=(0.0, 0.0), z0=-0.4, z1=0.6, far=0.62, hang=1.0, smooth=1.6, n=(120, 80)):
    """What lies on a cast body: gives s(th, z, off) -> places. Seen from the axis at `mid`, th 0 in front. hang: how much of it falls straight down
    from the widest place above, as cloth does."""
    from scipy.ndimage import gaussian_filter1d, map_coordinates
    th = np.linspace(0, 2 * PI, n[0], endpoint=False)
    z = np.linspace(z1, z0, n[1])
    a, zz = np.meshgrid(th, z)
    way = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
    base = np.stack([0 * a + mid[0], 0 * a + mid[1], zz], -1)
    t = np.full(a.shape, far)
    for _ in range(80):
        t = np.maximum(t - np.clip(field(base + way * t[..., None]), -0.004, 0.05) * 0.8, 0.002)
    fallen = np.maximum.accumulate(t, 0)
    t = lerp(t, fallen, hang)
    t = gaussian_filter1d(gaussian_filter1d(t, smooth, axis=1, mode='wrap'), smooth, axis=0, mode='nearest')
    kept = np.concatenate([t[:, -3:], t, t[:, :4]], 1)

    def s(a, z, off=0.0):
        one = np.ndim(a) == 0 and np.ndim(z) == 0
        a, z = np.broadcast_arrays(np.atleast_1d(np.asarray(a, float)), np.asarray(z, float))
        i = np.mod(a, 2 * PI) / (2 * PI) * n[0] + 3
        k = np.clip((z1 - z) / (z1 - z0), 0, 1) * (n[1] - 1)
        r = map_coordinates(kept, [k, i], order=1, mode='nearest') + off
        o = np.stack([mid[0] + r * np.sin(a), mid[1] - r * np.cos(a), z], -1)
        return o[0] if one else o
    return s


def sown(fn, n, where, seed=0, size=(0.6, 1.4), flip=False):
    """Places on a surface fn(u, v) where `where(p)` (0 to 1) lets something grow: (place, way out, how large)."""
    rng = np.random.default_rng(seed + 701)
    u, v = rng.random(n * 90), rng.uniform(0.02, 0.98, n * 90)
    p = fn(u, v)
    e = 2e-3
    q = np.cross(fn(u + e, v) - p, fn(u, np.minimum(v + e, 0.999)) - p)
    q /= np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-9)
    if (q * (p - p.mean(0))).sum() < 0:
        q = -q
    if flip:
        q = -q
    k = np.asarray(where(p), float)
    out = []
    for i in np.argsort(-(k + 0.35 * rng.random(len(k)))):
        if k[i] < 0.05 or len(out) >= n:
            break
        s = lerp(size[0], size[1], rng.random() ** 1.6)
        if all(np.linalg.norm(p[i] - o[0]) > 0.014 * (s + o[2]) for o in out):
            out.append((p[i], q[i], s))
    return out


def crust(d, mask, size=0.021, colour=(0.34, 0.31, 0.24), seed=0):
    """A growth of small shells, each with its mouth, where the mask is."""
    q = np.stack([d.at[..., 0], d.at[..., 1], d.at[..., 2]], -1) / size
    rnd = np.random.default_rng(seed + 811).uniform(0.15, 0.85, (16, 16, 16, 4))
    i = np.floor(q).astype(np.int32)
    a = np.full(q.shape[:-1], 9.0)
    w = np.zeros(q.shape[:-1])
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                j = i + np.array([x, y, z])
                k = j & 15
                r = rnd[k[..., 0], k[..., 1], k[..., 2]]
                e = np.sqrt(((j + r[..., :3] - q) ** 2).sum(-1)) / (0.40 + 0.35 * r[..., 3])
                w = np.where(e < a, r[..., 3], w)
                a = np.minimum(a, e)
    k = mask * step(1.05, 0.95, a)
    d.h += k * np.interp(a, [0, 0.22, 0.34, 1.0], [0.15, 0.25, 1.0, 0.0]) * size * 0.30
    d.lay('bone', k, colour=np.asarray(colour), old=0.7)
    d.lay('bone', k * step(0.5, 0.9, w) * 0.6, colour=np.asarray(colour) * (0.72, 0.62, 0.55), old=0.9)
    d.lay('void', k * step(0.30, 0.20, a) * 0.92)
    d.lay('void', mask * step(1.0, 1.15, a) * 0.35)


def over(fn, off):
    """The same tube, `off(th, v)` farther from its middle line."""
    def g(u, v):
        p, q = fn(u, v), fn(np.mod(u + 0.5, 1.0), v)
        r = (p - q) / 2
        l = np.linalg.norm(r, axis=-1, keepdims=True)
        return p + r / np.maximum(l, 1e-6) * np.asarray(off(np.arctan2(r[..., 0], -r[..., 1]), v))[..., None]
    return g


def irons(long=0.046, tone=0.13, rust=0.95):
    """A chain that lies on something, drawn on a tube: one link flat, the next on its edge."""
    def dress(d):
        d.lay('steel', tone=tone, polish=0.3, rust=rust, wear=0.9)
        t = d.t / long
        a = (np.mod(d.u, 1) - 0.5) * 2 * d.round if False else np.cos(2 * PI * d.u)
        q = np.abs(np.mod(t, 1) - 0.5) * 2
        flat = np.hypot(np.maximum(0, q - 0.45) / 0.55, np.sin(2 * PI * d.u))
        k = step(0.95, 0.80, flat) * step(0.30, 0.52, flat)
        edge = step(0.55, 0.75, q) * step(0.55, 0.25, np.abs(np.sin(2 * PI * d.u)))
        m = np.maximum(k, edge)
        d.h += m * 0.0055
        d.lay('void', (1 - m) * 0.88)
    return dress


def squeezed(f, n, kx, ky=None, joints=('chest', 'hips', 'robe')):
    """Everything since `n` narrower or wider."""
    k = np.array([kx, ky or kx, 1.0])
    for q in f.sheets[n:]:
        if q.joint in joints:
            q.f = (lambda g: lambda u, v: g(u, v) * k)(q.f)
            for name in ('second', 'chain'):
                h = getattr(q, name)
                if h and callable(h[1] if name == 'second' else h[0]):
                    fn = h[1] if name == 'second' else h[0]
                    new = (lambda fn: lambda p: fn(p / k))(fn)
                    setattr(q, name, (h[0], new) if name == 'second' else (new, h[1]))
