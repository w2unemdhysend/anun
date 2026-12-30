"""What the giants are kneaded of, on top of plates.py: skins that are pulled over a field of distances along a line, boulders, splinters
with hard edges, roots that wind around each other.

Fields take (..., 3) and give metres to the surface, negative inside, as in plates.py.
"""
import math
import pathlib
import sys

import numpy as np
from scipy.ndimage import map_coordinates

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import plates as P  # noqa: E402
from plates import PI, Figure, at, ball, box, curve, join, lerp, less, limb, placed, soft, spun, step, swept, unit  # noqa: E402,F401


#: While one looks for a form, half as exactly will do.
ROUGH = 0.5 if '--form' in sys.argv else 1.0


def cast(field, middle=(0, 0, 0), far=0.4, fine=(200, 160), **kw):
    f = P.cast(field, middle, far=far, fine=(round(fine[0] * ROUGH), round(fine[1] * ROUGH)), **kw)
    # From pole to pole: with too few rows there is nothing left of it but a line.
    f.round = True
    return f


class Giant(Figure):
    """A figure that keeps its own proportions in its file, and can be written without pictures while one still looks for its form."""

    def __init__(self, name, side, faces, built, seed=1, pose=None, far=0.34):
        super().__init__(name, side, faces, pose=dict(pose=pose or {}, size=built, far=far), seed=seed)
        self.built = built
        # (how light, how strong the contrast, around which lightness, how dark the hollows): the game lifts whatever is dark out of the ground, so the
        # pictures themselves have to go deeper than a photograph would.
        self.tone = None
        # The least light in a corner, 0 to 1: a stone half in the skin is dark below, and comes out of it with the next step.
        self.least = 0.0

    def form(self, out):
        """Only the mesh: a few seconds."""
        out = pathlib.Path(out)
        out.mkdir(parents=True, exist_ok=True)
        for q in self.sheets:
            self._measure(q)
        self._pack()
        joints = []
        for q in self.sheets:
            for j in (*(q.chain[1] if q.chain else ()), q.joint, q.mirror, q.second and q.second[0], q.second and q.mirror and q.second[0].replace('_r', '_l')):
                if j and j not in joints:
                    joints.append(j)
        lods = [self._mesh(self._tolerance(self.faces[0], False), False, joints), self._mesh(self._tolerance(self.faces[1], True), True, joints)]
        scale = max(float(np.abs(r['p']).max()) for r in lods[0][0]) * 1.001
        self._bin(out, joints, scale, lods)
        print('FORM', self.name, 'triangles', [len(t) for _, t in lods], 'sheets', len(self.sheets), 'joints', len(joints), 'dots a metre', round(self.dots), flush=True)

    def _dots(self, q, tol):
        d = super()._dots(q, tol)
        if self.tone:
            gain, contrast, about, deep = self.tone
            paint = d.paint

            def graded():
                d.open = self.least + (1 - self.least) * d.open
                col, rough, metal, own = paint()
                l = np.maximum(col @ np.array([0.21, 0.72, 0.07]), 1e-4)[..., None]
                dark = col * gain * (l / about) ** (contrast - 1) * (1 - deep * (1 - d.open[..., None]))
                # What glows stays as it is.
                k = np.clip(np.broadcast_to(own, d.u.shape)[..., None] * 12, 0, 1)
                return dark * (1 - k) + col * k, rough, metal, own
            d.paint = graded
        return d

    # Splinters have edges: their sheets say themselves where their lines go and which way each of them looks.
    def _grid(self, q, tol, coarse):
        if getattr(q, 'facets', None):
            return q.facets.lines(coarse)
        u, v = super()._grid(q, tol, coarse)
        least = 3 if coarse else 4
        if getattr(q.f, 'round', False) and len(v) - 1 < least:
            v = self._lines(q.bv, tol / q.fine, least)
        return u, v

    def _count(self, tol, coarse):
        # The lines of a splinter lie double, and what is between the two is thrown away: it must not be paid for.
        n = 0
        for q in self.sheets:
            g = getattr(q, 'facets', None)
            if g and not (coarse and q.small):
                u, v = g.lines(coarse)
                real = g.n * len(v) // 2 * 2
                n += (real - (len(u) - 1) * (len(v) - 1) * 2) * len(q.copies) * (2 if q.mirror else 1)
        return n + super()._count(tol, coarse)

    def _normals(self, q, u, v):
        if getattr(q, 'facets', None):
            return q.facets.normal(u, v)
        return super()._normals(q, u, v)


# ---------------------------------------------------------------- skins

def hull(field, line, far=0.4, fine=(240, 240), ends=(0.16, 0.16), up=(0, 1, 0), seam=0.5, after=None, steps=70):
    """The surface of a field, seen from a line that runs through it from the top down: limbs and trunks. Closed at both ends. `up`: where the
    seam is measured from; seam 0: it lies towards `up`, 0.5 on the other side. after: metres to push the surface out, of the place."""
    line = line if callable(line) else curve(line)
    up = np.asarray(up, float)
    kept = {}
    a0, a1 = ends
    fine = (round(fine[0] * ROUGH), round(fine[1] * ROUGH))

    def rays(u, v):
        v = np.asarray(v, float)
        t = np.clip((v - a0) / (1 - a0 - a1), 0, 1)
        o = line(t)[..., :3]
        e = 0.02
        T = unit(line(np.clip(t + e, 0, 1))[..., :3] - line(np.clip(t - e, 0, 1))[..., :3])
        X = unit(np.cross(np.broadcast_to(up, T.shape), T))
        Y = np.cross(T, X)
        p = np.where(v < a0, (1 - v / a0) * PI / 2, np.where(v > 1 - a1, -(v - 1 + a1) / a1 * PI / 2, 0.0))
        p = np.clip(p, -PI / 2 + 0.002, PI / 2 - 0.002)
        a = 2 * PI * (np.asarray(u, float) + seam)
        R = Y * -np.cos(a)[..., None] + X * np.sin(a)[..., None]
        return o, R * np.cos(p)[..., None] - T * np.sin(p)[..., None]

    def f(u, v):
        if 'r' not in kept:
            uu, vv = np.meshgrid(np.linspace(0, 1, fine[0] + 1), np.linspace(0, 1, fine[1] + 1))
            o, d = rays(uu, vv)
            t = np.full(uu.shape, float(far))
            live = np.ones(uu.shape, bool)
            for _ in range(steps):
                q = field(o[live] + d[live] * t[live][..., None])
                t[live] = np.maximum(t[live] - np.clip(q, -0.006, 0.06) * 0.82, 0.002)
                live[live] = np.abs(q) > 2e-4
                if not live.any():
                    break
            if after is not None:
                t = np.maximum(t + after(o + d * t[..., None]), 0.003)
            t[:, -1] = t[:, 0]
            t[0], t[-1] = t[0].mean(), t[-1].mean()
            kept['r'] = t
        uw = np.mod(u, 1.0)
        uw = np.where((uw == 0) & (np.asarray(u) > 0.5), 1.0, uw)
        if 'pad' not in kept:
            kept['pad'] = np.pad(np.pad(kept['r'][:, :-1], ((0, 0), (3, 4)), 'wrap'), ((3, 3), (0, 0)), 'reflect')
        r = map_coordinates(kept['pad'], [np.clip(v, 0, 1) * fine[1] + 3, uw * fine[0] + 3], order=3)
        o, d = rays(u, v)
        return o + d * r[..., None]
    return f


def boulder(mid, size, seed=0, n=13, soft_=0.018, chip=0.010, turn=None, flat=None):
    """A stone out of a field or a quarry: planes from all sides, rounded where they meet. flat: planes of one's own, (direction, how far)."""
    rng = np.random.default_rng(4000 + seed)
    m, s = np.asarray(mid, float), np.asarray(size, float)
    k = np.arange(n) + 0.5
    a, z = PI * (1 + 5 ** 0.5) * k, 1 - 2 * k / n
    w = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], -1) + rng.normal(0, 0.22, (n, 3))
    w = w / np.sqrt((w * w).sum(-1, keepdims=True))
    d = rng.uniform(0.80, 1.0, n)
    # Planes of a stretched ball.
    far = d * np.sqrt(((w * s) ** 2).sum(-1))
    planes = [(w[i], far[i]) for i in range(n)] + [(np.asarray(v, float) / np.linalg.norm(v), q) for v, q in (flat or ())]

    def field(p):
        q = p - m
        if turn is not None:
            q = q @ turn
        t = None
        for v, f in planes:
            h = q @ v - f
            t = h if t is None else -join(-t, -h, soft_)
        r = p + seed * 0.37
        t = t + 0.0040 * P.noise(r, 0.10, 301, 3)
        return t + chip * np.maximum(0, P.noise(r, 0.075, 307, 2) - 0.12) * 2.4
    return field


def stone(f, joint, mid, size, dress, seed=0, fine=1.0, share=0.9, small=False, turn=None, soft_=0.018, chip=0.010, n=13, flat=None, mirror=None, second=None, grid=(150, 130)):
    r = float(np.max(size)) + 0.05
    return f.add(joint, cast(boulder(mid, size, seed, n, soft_, chip, turn, flat), mid, far=r * 1.15, fine=grid), dress, closed=True, share=share, fine=fine, small=small, mirror=mirror, second=second)


# ---------------------------------------------------------------- splinters

class Facets:
    """A splinter with n sides that is thick in the middle and ends in two points. rows: (how far along, width, offset x, offset y), from
    one end to the other; the first and last may have no width. Every side of it is flat, and its edges are cut once more."""

    def __init__(self, line, rows, corners, bevel=0.0):
        self.line = line
        c = np.asarray(corners, float)
        if bevel:
            # Each corner becomes a narrow side of its own.
            out = []
            for i in range(len(c)):
                a, b, d = c[i - 1], c[i], c[(i + 1) % len(c)]
                out += [lerp(b, a, bevel), lerp(b, d, bevel)]
            c = np.array(out)
        self.c, self.n, self.rows = c, len(c), rows
        self.bevel = bool(bevel)
        t = np.array([r[0] for r in rows], float)
        self.t = (t - t[0]) / (t[-1] - t[0])
        self.p = np.array([[line(r[0], q[0] * r[1] + r[2], q[1] * r[1] + r[3]) for q in (*c, c[0])] for r in rows], float)
        self.w = Facets.faces(self.p)['w']

    @staticmethod
    def faces(p):
        """Which way each of the sides looks."""
        m = p.mean((0, 1))
        A, B, C, D = p[:-1, :-1], p[:-1, 1:], p[1:, 1:], p[1:, :-1]
        w = np.cross(C - A, D - B)
        w = w / np.maximum(np.sqrt((w * w).sum(-1, keepdims=True)), 1e-12)
        side = np.sign((w * ((A + B + C + D) / 4 - m)).sum(-1, keepdims=True))
        return {'w': w * np.where(side == 0, 1, side)}

    def _where(self, u, v):
        u, v = np.clip(np.asarray(u, float), 0, 1), np.clip(np.asarray(v, float), 0, 1)
        i = np.clip(np.floor(u * self.n + 0.0).astype(int), 0, self.n - 1)
        j = np.clip(np.searchsorted(self.t, v, side='right') - 1, 0, len(self.t) - 2)
        return u, v, i, j

    def __call__(self, u, v):
        u, v, i, j = self._where(u, v)
        a, b = (u * self.n - i)[..., None], ((v - self.t[j]) / (self.t[j + 1] - self.t[j]))[..., None]
        return lerp(lerp(self.p[j, i], self.p[j, i + 1], a), lerp(self.p[j + 1, i], self.p[j + 1, i + 1], a), b)

    def normal(self, u, v):
        _, _, i, j = self._where(u, v)
        return self.w[j, i]

    def lines(self, coarse):
        e = 1e-9
        inner = np.arange(1, self.n) / self.n
        u = np.sort(np.concatenate([[0], inner - e, inner, [1 - e]]))
        # From afar it is thick in one place only.
        t = self.t[1:2] if coarse else self.t[1:-1]
        v = np.sort(np.concatenate([[0], t - e, t, [1 - e]]))
        return u, v

    def rim(self, d):
        """Metres from every dot to the nearest edge, for a sheet of it."""
        w = np.sqrt(((self.p[:, 1:] - self.p[:, :-1]) ** 2).sum(-1))
        _, _, i, j = self._where(d.u, d.v)
        a, b = d.u * self.n - i, (d.v - self.t[j]) / (self.t[j + 1] - self.t[j])
        wide = lerp(w[j, i], w[j + 1, i], b)
        long = np.sqrt(((self.p[1:, 0] - self.p[:-1, 0]) ** 2).sum(-1))[j]
        e = np.minimum(np.minimum(a, 1 - a) * wide, 9)
        return e, np.where(j == 0, (1 - b) * long, np.where(j == len(self.t) - 2, b * long, np.minimum(b, 1 - b) * long))


def splinter(f, joint, a, b, wide, dress, thick=0.5, seed=0, n=5, face=(0, -1, 0), waist=(0.30, 0.62), tip=(0.0, 0.0), bevel=0.16, share=1.0, small=False, mirror=None, second=None, bow=0.0, group=0, name=''):
    """A piece of crystal from a to b, `wide` across, its broad side towards `face`. waist: where it is thickest. tip: how blunt its ends are."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    rng = np.random.default_rng(7000 + seed)
    d = b - a
    z = d / np.linalg.norm(d)
    y = np.asarray(face, float)
    y = y - z * (y @ z)
    y = y / np.linalg.norm(y)
    x = np.cross(y, z)
    ang = (np.arange(n) + rng.uniform(-0.26, 0.26, n)) / n * 2 * PI + rng.uniform(0, 1)
    r = rng.uniform(0.82, 1.08, n)
    corners = np.stack([np.cos(ang) * r, np.sin(ang) * r * thick], -1)
    w = wide / 2
    s = rng.uniform(-0.16, 0.16, 4) * w
    rows = [(0.0, w * tip[0], s[0] * 2.0, s[1]), (waist[0], w * rng.uniform(0.86, 1.0), 0, 0), (waist[1], w * rng.uniform(0.80, 0.96), s[2], 0), (1.0, w * tip[1], s[3] * 2.4, 0)]
    rows = [(t, max(q, 1e-6), sx, sy) for t, q, sx, sy in rows]
    line = lambda t, px, py: a + d * t + x * px + y * (py + bow * math.sin(PI * t))
    g = Facets(line, rows, corners, bevel)
    q = f.add(joint, g, dress, closed=False, share=share, small=small, mirror=mirror, second=second, group=group, name=name)
    q.facets = g
    return q


# ---------------------------------------------------------------- what grows

def braid(line, r, k, n, turns, phase=0.0, out=0.62, wobble=0.10, seed=0, m=15):
    """The line of root number k of n that wind around one another along `line`. r: how thick all of them are together, a function of 0 to 1."""
    line = line if callable(line) else curve(line)
    rng = np.random.default_rng(900 + seed * 31 + k)
    t = np.linspace(0, 1, m)
    o = line(t)[:, :3]
    e = 0.01
    T = unit(line(np.clip(t + e, 0, 1))[:, :3] - line(np.clip(t - e, 0, 1))[:, :3])
    X = unit(np.cross(np.broadcast_to(np.array([0.13, 1.0, 0.09]), T.shape), T))
    Y = np.cross(T, X)
    a = 2 * PI * (k / n + phase + turns * t) + rng.uniform(-0.3, 0.3) + 0.35 * np.sin(2 * PI * (t * rng.uniform(0.7, 1.5) + rng.random()))
    q = (r(t) if callable(r) else np.full(m, r)) * out * (1 + wobble * np.sin(2 * PI * (t * rng.uniform(1.2, 2.4) + rng.random())))
    return o + X * (np.cos(a) * q)[:, None] + Y * (np.sin(a) * q)[:, None]


def along(f, line, r, dress, joint, flat=1.0, fine=0.7, share=0.8, small=False, second=None, mirror=None, tips=(0.03, 0.02), chain=None, group=0, up=(0.13, 1.0, 0.09), rows=0):
    return f.add(joint, swept(line, r, flat=flat, up=up, tips=tips), dress, closed=True, fine=fine, share=share, small=small, second=second, mirror=mirror, chain=chain, group=group, rows=rows)


def write(all_, argv):
    """OUT_DIR NAME ... ; with --form only the mesh."""
    form = '--form' in argv
    out, *names = [a for a in argv if a != '--form']
    for n in names:
        g = all_[n]()
        g.form(out) if form else g.write(out)


# ---------------------------------------------------------------- lines on skins, limbs, hands

def lefts(f, n):
    """What was added since the sheet n is worn on the left only: skins, splinters and what bends with a second joint as well."""
    other = np.array([-1.0, 1, 1])
    for q in f.sheets[n:]:
        if q.mirror is None:
            continue
        q.f, q.joint, q.mirror = (lambda g: lambda u, v: g(u, v) * other)(q.f), q.mirror, None
        q.copies = [np.diag([-1.0, 1, 1, 1]) @ m @ np.diag([-1.0, 1, 1, 1]) for m in q.copies]
        if q.second:
            q.second = (q.second[0].replace('_r', '_l'), (lambda h: lambda p: h(p * other))(q.second[1]))
        if getattr(q, 'facets', None):
            g = q.facets
            g.p, g.w = g.p * other, g.w * other


def rights(f, n):
    for q in f.sheets[n:]:
        q.mirror = None


def touch(field, o, d, far=0.8):
    """Where rays that come from outside meet a field. o, d: (n, 3)."""
    o, d = np.asarray(o, float), unit(np.asarray(d, float))
    t = np.full(len(d), far)
    for _ in range(140):
        t = np.maximum(t - np.clip(field(o + d * t[:, None]), -0.004, 0.05) * 0.85, 0.0)
    return o + d * t[:, None]


def girth(field, mid, normal=(0, 0, 1), off=0.0, a=(0, 2 * PI), n=33, sag=None, far=0.8):
    """A line around something, in the plane through `mid`. a: from where to where, 0 is in front. sag: metres along the normal, of the angle."""
    z = unit(np.asarray(normal, float))
    front = np.array([0.0, 0, 1]) if abs(z[1]) > 0.9 else np.array([0.0, -1, 0])
    front = unit(front - z * (front @ z))
    left = np.cross(z, front)
    q = np.linspace(a[0], a[1], n)
    d = front * np.cos(q)[:, None] + left * np.sin(q)[:, None]
    m = np.asarray(mid, float) + (z * np.asarray(sag(q))[:, None] if sag else 0)
    p = touch(field, np.broadcast_to(m, (n, 3)), d, far)
    e = 1e-3
    g = np.stack([field(p + np.eye(3)[i] * e) - field(p - np.eye(3)[i] * e) for i in range(3)], -1)
    return p + unit(g) * off


def draped(field, mid, z0, z1, a0=0.0, a1=2 * PI, off=0.0, far=0.6, fine=(72, 28), lean=(0.0, 0.0)):
    """A sheet that lies on something round about z. z0, z1: its upper and lower edge, numbers or functions of u; a0, a1: from where to where,
    0 is in front, + is its left. off: metres above it, a number or a function of u and v. lean: how far the middle moves in y and x with z."""
    kept = {}
    val = lambda q, t: q(t) if callable(q) else np.full(np.shape(t), float(q))

    def f(u, v):
        if 'p' not in kept:
            uu, vv = np.meshgrid(np.linspace(0, 1, fine[0] + 1), np.linspace(0, 1, fine[1] + 1))
            z = lerp(val(z0, uu), val(z1, uu), vv)
            a = lerp(a0, a1, uu)
            d = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
            m = np.stack([mid[0] + lean[1] * z, mid[1] + lean[0] * z, z], -1)
            r = touch(field, m.reshape(-1, 3), d.reshape(-1, 3), far).reshape(m.shape) - m
            kept['p'] = np.sqrt((r * r).sum(-1))
            kept['k'] = np.pad(kept['p'], 3, 'edge' if abs(a1 - a0) < 2 * PI - 0.01 else 'reflect')
            if abs(a1 - a0) >= 2 * PI - 0.01:
                kept['k'] = np.pad(np.pad(kept['p'][:, :-1], ((0, 0), (3, 4)), 'wrap'), ((3, 3), (0, 0)), 'edge')
        u, v = np.asarray(u, float), np.asarray(v, float)
        z = lerp(val(z0, u), val(z1, u), v)
        a = lerp(a0, a1, u)
        r = map_coordinates(kept['k'], [np.clip(v, 0, 1) * fine[1] + 3, np.clip(u, 0, 1) * fine[0] + 3], order=2) + (off(u, v) if callable(off) else off)
        return np.stack([mid[0] + lean[1] * z + r * np.sin(a), mid[1] + lean[0] * z - r * np.cos(a), z], -1)
    return f


def rope(f, joint, line, r=0.02, colour=(0.155, 0.115, 0.062), mirror=None, second=None, small=False, fine=0.7, share=0.8, tips=(0.0, 0.0), n=None, slack=0.0):
    """Three strands laid around one another."""
    line = line if callable(line) else curve(line)

    def dress(d):
        d.lay('cloth', colour=colour, dirty=0.9, fade=0.7)
        a = d.t / (r * 2.6) + d.u * 3
        q = np.abs(np.mod(a, 1) - 0.5) * 2
        d.h += r * 0.30 * (np.sqrt(np.clip(1 - q * q, 0, 1)) - 0.6)
        d.h += np.sin((d.t - d.u * r * 4) / (r * 0.16)) * r * 0.025
        d.lay('void', step(0.86, 1.0, q) * 0.8)
    return f.add(joint, swept(line, r, up=(0.11, 0.2, 1.0), tips=tips), dress, closed=True, mirror=mirror, second=second, small=small, fine=fine, share=share)


def paw(f, dress, nail, b=2.0, curl=1.0, fingers=4, mirror='hand_l', fine=1.0, thick=1.0, share=0.95, spread=1.0, turn=0.0):
    """A heavy hand, half closed: it can strike, lean on its knuckles and hold a rock. turn: degrees about the wrist."""
    first = len(f.sheets)
    w = 0.0225
    n = fingers
    xs = [(i - (n - 1) / 2) * w * 2.02 for i in range(n)]

    def palm(p):
        q = p / b
        t = box(q, (0, 0.002, -0.046), (w * n - 0.010, 0.022, 0.040), None, 0.018)
        t = join(t, limb(q, (0, 0, 0.012), (0, 0, -0.030), 0.031, 0.036), 0.03)
        t = join(t, ball(q, (-0.036, -0.020, -0.034), (0.026, 0.022, 0.036)), 0.016)
        for x in xs:
            t = join(t, ball(q, (x, 0.010, -0.084), (0.0195, 0.0185, 0.0190)), 0.012)
        return t * b

    def back(d):
        dress(d)
        x, y, z = np.moveaxis(d.at @ spun(0, 0, turn), -1, 0) / b
        # Sinews on the back of it.
        k = step(-0.016, -0.050, z) * step(0.0, 0.012, y)
        q = np.abs(np.mod(x / (w * 2.02) + (0.5 if n % 2 else 0.0) + 0.0, 1) - 0.5) * 2
        d.h += k * 0.0022 * b * (1 - q * q)
    f.add('hand_r', cast(palm, (0, 0, -0.045 * b), far=0.14 * b, fine=(150, 130)), back, closed=True, mirror=mirror, share=share, fine=fine)

    def finger(d):
        dress(d)
        d.h -= np.exp(-((np.mod(d.v * 2.9 + 0.06, 1) - 0.5) / 0.15) ** 2) * 0.0013 * b * step(0.84, 0.78, d.v)
        # The nail lies on the outside of the last piece.
        out = np.cos((d.u - 0.25) * 2 * PI)
        k = step(0.80, 0.83, d.v) * step(0.15, 0.40, out)
        d.h += k * 0.0010 * b
        d.lay('bone', k, colour=nail, old=1.0)
    rad = soft((0, 0.0168), (0.10, 0.0185), (0.24, 0.0158), (0.38, 0.0178), (0.55, 0.0148), (0.68, 0.0162), (0.86, 0.0142), (1, 0.0095))

    def bone(x, long, w_, thick_=1.0, base=(0.006, -0.084)):
        # Three pieces, each bent against the one before it.
        p = np.array([x, base[0], base[1]])
        pts, a = [p], 8 * curl
        for i, l in enumerate((0.040, 0.034, 0.030)):
            t = math.radians(a)
            p = p + np.array([w_ * 0.0035 * spread, -math.sin(t) * l * long, -math.cos(t) * l * long])
            pts.append(p)
            a += (62, 58, 0)[i] * curl
        pts = [np.asarray(q) * b for q in pts]
        pts.insert(1, (pts[0] + pts[1]) / 2 + np.array([0, 0.002 * b, 0]))
        f.add('hand_r', swept(pts, lambda t: rad(t) * b * thick * thick_, up=(1, 0, 0), tips=(0.04, 0.07)), finger, closed=True, mirror=mirror, share=share, fine=fine * 0.85)
    for i, x in enumerate(xs):
        q = (i - (n - 1) / 2) / max(1, (n - 1) / 2)
        bone(x, 1.06 - 0.12 * q * q - 0.06 * q, q)
    # The thumb lies across the front.
    pts = [(-w * n + 0.018, -0.012, -0.020), (-w * n - 0.004, -0.032, -0.044), (-w * n + 0.004, -0.056, -0.070), (-w * n + 0.026, -0.068, -0.092)]
    f.add('hand_r', swept([np.asarray(q) * b for q in pts], lambda t: rad(t) * b * thick * 1.15, up=(0, 0, 1), tips=(0.04, 0.07)), finger, closed=True, mirror=mirror, share=share, fine=fine * 0.8)
    if turn:
        m = at(0, 0, 0, spun(0, 0, turn))
        for q in f.sheets[first:]:
            q.f = placed(q.f, m)


def foot(f, dress, nail, b=1.6, toes=4, wide=1.0, mirror='foot_l', long=1.0, share=0.9, fine=1.0):
    """A broad bare foot. The joint is the ankle, 0.09 above the ground."""
    n = toes
    w = 0.030 * wide
    xs = [(i - (n - 1) / 2) * w * 2.0 for i in range(n)]
    low = -0.09

    def field(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        t = ball(p, (0, 0.012 * b, low + 0.042 * b), (0.040 * b * wide, 0.052 * b, 0.050 * b))
        t = join(t, limb(p, (0, 0.0, 0.045), (0, -0.010 * b, low + 0.052 * b), 0.046 * b, 0.050 * b), 0.03)
        t = join(t, ball(p, (0, -0.060 * b * long, low + 0.030 * b), (0.058 * b * wide, 0.075 * b * long, 0.034 * b)), 0.035)
        for i, x0 in enumerate(xs):
            r = 0.0205 * (1.22 if i == n - 1 else 1.0)
            y0 = -(0.128 - 0.010 * abs(i - (n - 1) * 0.62)) * long
            t = join(t, limb(p, (x0 * b * 0.9, (y0 + 0.045) * b, low + 0.026 * b), (x0 * b * 1.06, y0 * b, low + 0.018 * b), r * b * wide, r * b * 0.94 * wide), 0.010)
        # The ground cuts it off.
        return -join(-t, -(low + 0.002 - z), 0.008)

    def skin(d):
        dress(d)
        x, y, z = (d.at[..., i] for i in range(3))
        for i, x0 in enumerate(xs):
            y0 = -(0.128 - 0.010 * abs(i - (n - 1) * 0.62)) * long * b
            q = ((x - x0 * b * 1.06) / (0.015 * b * wide)) ** 2 + ((y - y0 + 0.008 * b) / (0.017 * b)) ** 2
            k = step(1.0, 0.8, q) * step(low + 0.022 * b, low + 0.027 * b, z)
            d.h += k * 0.0012 * b
            d.lay('bone', k, colour=nail, old=1.0)
    f.add('foot_r', cast(field, (0, -0.045 * b * long, low + 0.034 * b), far=0.24 * b, fine=(220, 160)), skin, closed=True, mirror=mirror, share=share, fine=fine)
