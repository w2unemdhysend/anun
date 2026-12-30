"""What everybody on four legs has in common: which joints pull where, and sheets that lie on a body."""
import contextlib

import numpy as np
from scipy.ndimage import map_coordinates

import frame as F
import plates as P
from plates import PI, lerp, step, unit


@contextlib.contextmanager
def group(f, k):
    """What is added in here is not worn by everybody."""
    n = len(f.sheets)
    yield
    for q in f.sheets[n:]:
        q.group = k


def near(p, pts):
    """Metres to a line of straight pieces."""
    d = np.full(p.shape[:-1], 9.0)
    for a, b in zip(pts, pts[1:]):
        d = np.minimum(d, P.limb(p, a, b, 0.0, 0.0))
    return d


class Rig:
    """Joints of a beast at rest, in metres. All of them share one space.

    spine: [(y, name)] from front to back: between two of them the back bends.
    neck: [(place, name, half a width)] from the chest on; way: where the neck goes.
    legs: {'l2': dict(at=[five places from the pivot to the tip], reach=(near, far), top=(lower, upper), of='s1', wide=(...))}, left ones only.
    tail: [(place, name)]
    """

    def __init__(self, spine, neck, legs, tail=(), split=0.1, tail_from=None):
        self.spine, self.neck, self.legs, self.tail, self.split, self.tail_from = spine, neck, legs, tail, split, tail_from
        self.names = [n for _, n in spine] + [n for _, n, _ in neck] + [n for _, n in tail]
        for k in legs:
            self.names += [k + c for c in 'abcd'] + [F.other(k + 'a')[:2] + c for c in 'abcd']

    def down(self, leg, p):
        """How far down a leg a place is: 0 on the body, 4 on the toes."""
        L = self.legs[leg]
        at = [np.asarray(q, float) for q in L['at']]
        out = near(p, L.get('line') or at[:2])
        k = step(L['reach'][1], L['reach'][0], out) * step(L['top'][1], L['top'][0], p[..., 2])
        # Whatever is farther down than its elbow is leg and nothing else.
        k = np.maximum(k, step(at[1][2] + 0.02, at[1][2] - 0.05, p[..., 2]) * step(0.25, 0.12, near(p, at)))
        for i in range(1, 4):
            h = unit(unit(at[i] - at[i - 1]) + unit(at[i + 1] - at[i]))
            w = L['wide'][i - 1]
            t = (p - at[i]) @ h
            # Only near the joint: the leg may come back beside itself.
            k = k + step(-w, w, t) * (np.minimum(1, k) > 0.98)
        return k

    def __call__(self, p):
        p = np.asarray(p, float)
        names = self.names
        num = {n: i for i, n in enumerate(names)}
        m = p.shape[:-1]
        # The back.
        ys = np.array([y for y, _ in self.spine])
        k = np.interp(p[..., 1], ys, np.arange(len(ys)))
        lo = np.minimum(np.floor(k).astype(int), len(ys) - 2)
        part = P.step(0.0, 1.0, k - lo)
        ids = np.array([num[n] for _, n in self.spine])
        a, b = ids[lo], ids[lo + 1]
        # The neck.
        if self.neck:
            first = np.asarray(self.neck[0][0], float)
            up = np.zeros(m)
            for i, (at, n, w) in enumerate(self.neck):
                at = np.asarray(at, float)
                if i + 1 < len(self.neck):
                    way = unit(np.asarray(self.neck[i + 1][0], float) - at)
                way = unit(way)
                up = up + step(-w, w, (p - at) @ way) * (up > i - 0.02)
            on = up > 1e-3
            ids = np.array([num[self.spine[0][1]]] + [num[n] for _, n, _ in self.neck])
            lo = np.minimum(np.floor(up).astype(int), len(ids) - 2)
            a, b, part = np.where(on, ids[lo], a), np.where(on, ids[lo + 1], b), np.where(on, up - lo, part)
        if self.tail:
            at = [np.asarray(q, float) for q, _ in self.tail]
            up = np.zeros(m)
            for i, q in enumerate(at):
                way = unit((at[i + 1] if i + 1 < len(at) else 2 * q - at[i - 1]) - q)
                up = up + step(-0.03, 0.03, (p - q) @ way) * (up > i - 0.02)
            on = (up > 1e-3) & (near(p, [*at, 2 * at[-1] - at[-2]]) < (self.tail_from or 0.05))
            ids = np.array([num[self.spine[-1][1]]] + [num[n] for _, n in self.tail])
            lo = np.minimum(np.floor(up).astype(int), len(ids) - 2)
            a, b, part = np.where(on, ids[lo], a), np.where(on, ids[lo + 1], b), np.where(on, up - lo, part)
        # The legs.
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        left = p[..., 0] >= 0
        for leg, L in self.legs.items():
            here = (q[..., 1] < self.split) == (L['at'][0][1] < self.split)
            d = np.where(here, self.down(leg, q), 0)
            on = d > 0.015
            for side, name in ((left, leg), (~left, F.other(leg + 'a')[:2])):
                ids = np.array([num[L['of']]] + [num[name + c] for c in 'abcd'])
                lo = np.minimum(np.floor(d).astype(int), 3)
                w = on & side
                a, b, part = np.where(w, ids[lo], a), np.where(w, ids[lo + 1], b), np.where(w, d - lo, part)
        return names, a, b, part


def drape(field, line, th0, th1, off=0.01, far=0.5, up=(0, 0, 1), fine=(150, 150), out=None):
    """A sheet that lies on whatever the field is: seen from a line in its middle, th 0 upwards and + to the left. th0, th1: functions of v or numbers."""
    line = line if callable(line) else P.curve(line)
    kept = {}
    up = np.asarray(up, float)
    val = lambda q, t: q(t) if callable(q) else q

    def rays(u, v):
        t = np.clip(v, 0, 1)
        c = line(t)[..., :3]
        d = unit(line(np.clip(t + 1e-3, 0, 1))[..., :3] - line(np.clip(t - 1e-3, 0, 1))[..., :3])
        x = unit(np.cross(d, np.broadcast_to(up, d.shape)))
        y = np.cross(x, d)
        x = x * np.sign(x[..., :1] + 1e-9)
        a = lerp(val(th0, t), val(th1, t), u)
        return c, y * np.cos(a)[..., None] + x * np.sin(a)[..., None]

    def g(u, v):
        if 'r' not in kept:
            uu, vv = np.meshgrid(np.linspace(0, 1, fine[0] + 1), np.linspace(0, 1, fine[1] + 1))
            c, d = rays(uu, vv)
            t = np.full(uu.shape, far)
            for _ in range(80):
                t = np.maximum(t - np.clip(field(c + d * t[..., None]), -0.004, 0.05) * 0.8, 0.002)
            kept['r'] = t
        r = map_coordinates(np.pad(kept['r'], 3, 'edge'), [np.clip(v, 0, 1) * fine[1] + 3, np.clip(u, 0, 1) * fine[0] + 3], order=1)
        c, d = rays(u, v)
        o = off(u, v) if callable(off) else off
        return c + d * (r + o)[..., None] + (out(u, v) if out else 0)
    return g


def comb(f, line, high, joint, weigh, lean=0.0, seed=0, back=0.55, colour=(0.1, 0.05, 0.03), side=0.0, small=False, burnt=(0.014, 0.012, 0.011), glow=None, every=1.0, share=0.85, up=(0, 0.45, 1.0)):
    """A row of hair that stands up along a line: a strip whose upper edge is cut into spikes. high: a function of how far along."""
    line = P.curve(line)
    ph = np.random.default_rng(seed + 60).uniform(0, 6.28, 4)

    up_ = up

    def g(u, v):
        t = np.clip(u, 0, 1)
        p = line(t)[..., :3]
        w = unit(line(np.clip(t + 0.004, 0, 1))[..., :3] - line(np.clip(t - 0.004, 0, 1))[..., :3])
        up = unit(np.cross(np.broadcast_to(np.array([1.0, 0, 0]), w.shape), w))
        up = up * np.sign((up * np.asarray(up_, float)).sum(-1, keepdims=True) + 1e-9)
        h = high(t) * (1 - v)
        x = side + lean * h + 0.006 * np.sin(2 * PI * t * 3 + ph[0]) * (1 - v)
        return p + up * (h - 0.012 * v)[..., None] + w * (back * h * (1 - 0.3 * v))[..., None] + np.array([1.0, 0, 0]) * x[..., None]

    def dress(d):
        t = d.u * d.wide
        top = 1 - d.v
        c = np.asarray(colour)
        n1 = P.noise(np.stack([t * 11, top * 0.25, t * 0], -1), 0.05, 141 + seed, 2)
        d.lay('hair', colour=c * 0.7)
        d.lay('hair', step(0.1, 0.8, n1) * 0.6, colour=c * 1.7)
        d.lay('leather', step(0.35, 0.95, top) * 0.95, colour=burnt, wear=0.2)
        d.h += n1 * 0.0024
        # Spikes: each has its own height.
        tip = np.zeros(d.u.shape)
        for k, (each, tall) in enumerate(((0.024, 1.0), (0.017, 0.82), (0.011, 0.62))):
            each = each * every
            i = np.floor(t / each + 0.37 * k)
            q = (t / each + 0.37 * k - i - 0.5) * 2
            r = np.mod(np.sin(i * 12.9898 + 78.233 * (k + seed)) * 43758.5453, 1)
            q = q - 0.5 * (r - 0.5)
            tip = np.maximum(tip, tall * (0.55 + 0.45 * r) * (1 - np.abs(q) ** 1.25))
        d.alpha = np.minimum(d.alpha, step(-0.02, 0.02, tip * 1.02 - top)).astype(F.f32)
        if glow:
            d.lay('light', step(0.12, 0.02, tip - top) * step(0.35, 0.7, top) * step(0.0, 0.5, P.noise(d.at, 0.05, 143, 2)) * 0.8, colour=glow, power=0.6)
    f.add(joint, g, dress, weigh=weigh, face=(1, 0, 0), share=share, fine=0.9, small=small)


def paw(p, x, y0, y1, z, r=0.0145, n=4, wide=0.030, spread=1.25, high=0.045):
    """Toes of a dog: arched, side by side."""
    d = None
    for i in range(n):
        k = (i - (n - 1) / 2) / ((n - 1) / 2)
        far = 1 - 0.30 * abs(k) ** 1.5
        a = (x + k * wide * 0.8, y0, z + high * 0.7)
        b = (x + k * wide * spread, y0 + (y1 - y0) * 0.55 * far, z + high * 0.55)
        c = (x + k * wide * spread * 1.05, y0 + (y1 - y0) * far, z + r * 0.9)
        q = P.join(P.limb(p, a, b, r * 1.05, r * 1.12), P.limb(p, b, c, r * 1.12, r), 0.006)
        d = q if d is None else P.join(d, q, 0.007)
    return d


_lots = {}


def _lot(seed):
    if seed not in _lots:
        _lots[seed] = np.random.default_rng(4400 + seed).uniform(-1, 1, (64, 64, 4))
    return _lots[seed]


def tufts(a, b, wide=0.010, long=0.034, seed=0, ragged=1.0):
    """Hair that lies in pointed tufts, each over the roots of the next. a: metres across, b: metres the way it lies.
    Gives how high it stands (0 to 1), how far down its tuft a place is (0 to 1), and a number of its own for every tuft (-1 to 1)."""
    lot = _lot(seed)
    a, b = np.broadcast_arrays(np.asarray(a, float), np.asarray(b, float))
    row = np.floor(b / (long * 0.45)).astype(int)
    best, down, own = np.full(a.shape, -1.0), np.zeros(a.shape), np.zeros(a.shape)
    for j in range(4):
        r = row - j
        col = np.floor(a / wide - 0.5 * (r & 1)).astype(int)
        for i in (-1, 0, 1):
            c = col + i
            q = lot[r & 63, c & 63]
            y = (b - r * long * 0.45 - q[..., 0] * 0.25 * long * ragged) / (long * (1 + 0.35 * q[..., 1] * ragged))
            w = wide * 0.72 * np.clip(1 - np.clip(y, 0, 1) ** 1.6, 0, 1) ** 0.75 + 1e-6
            x = (a - (c + 0.5 + 0.5 * (r & 1) + 0.28 * q[..., 2] * ragged) * wide - q[..., 3] * 0.45 * wide * np.clip(y, 0, 1) ** 2) / w
            on = (np.abs(x) < 1) & (y > 0) & (y < 1)
            h = np.where(on, 0.25 + 0.60 * y + 0.18 * np.sqrt(np.clip(1 - x * x, 0, 1)) + 0.05 * np.sin(x * 9 + q[..., 0] * 6), -1)
            up = h > best
            best, down, own = np.where(up, h, best), np.where(up, y, down), np.where(up, q[..., 2], own)
    return np.clip(best, 0, 1), down, own


def fur(d, colour, a, b, wide=0.010, long=0.034, high=0.0042, seed=0, dark=0.35, pale=1.9, mask=1.0):
    """Lays fur on it: roots in the dark, tips lighter, no tuft quite like the next."""
    h, y, own = tufts(a, b, wide, long, seed)
    h2, y2, own2 = tufts(a + 0.31 * wide, b + 0.21 * long, wide * 0.55, long * 0.75, seed + 1)
    c = np.asarray(colour, float)
    big = P.noise(d.at, 0.11, 127 + seed, 3)
    d.h += mask * (h * high + h2 * high * 0.35)
    d.lay('hair', mask, colour=c * 0.9)
    d.lay('hair', mask * step(0.55, 0.05, h) * 0.8, colour=c * dark * 0.5)
    d.lay('hair', mask * step(0.55, 1.0, y) * step(0.4, 0.9, h) * (0.55 + 0.35 * own), colour=c * pale)
    d.lay('hair', mask * step(0.1, 0.9, own2) * 0.35, colour=c * np.array([1.25, 1.1, 0.95]))
    d.lay('hair', mask * step(0.0, 0.8, big) * 0.55, colour=c * np.array([0.40, 0.42, 0.46]))
    return h, y
