"""What bodies with more or fewer than two legs need beyond plates.py.

`Body` is a `Figure` whose joints all share one space, the one the beast stands in at rest: the game turns every joint away from there, so
any corner may follow any two of them. Beside the sheets of plates.py it knows skins: one closed surface out of a field of distances,
halved in the middle, thinned out by Blender, unwrapped by charts, and painted dot by dot from the field itself, so that a shoulder
flows into a leg without a seam.

Axes as everywhere here: x to the left of the beast, -y to the front, z up. `_r` and odd legs are at -x.
"""
import json
import math
import pathlib
import subprocess
import sys
import tempfile
import time

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
import plates as P
from plates import Dots, Figure, f32, step, unit

BLENDER = P.BLENDER


def other(j):
    """The same joint on the other side."""
    if j.endswith('_r'):
        return j[:-2] + '_l'
    if j.endswith('_l'):
        return j[:-2] + '_r'
    if len(j) == 3 and j[0] == 'l' and j[1].isdigit():
        k = int(j[1])
        return f'l{k + 1 if k % 2 else k - 1}{j[2]}'
    return j


# ---------------------------------------------------------------- fields

def chain(p, pts, radii, k=0.0):
    """A row of limbs, soft where they meet."""
    d = None
    for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:]):
        q = P.limb(p, a, b, ra, rb)
        d = q if d is None else P.join(d, q, k)
    return d


def belly(p, a, b, r, thin=0.55, at=0.45, sharp=1.3):
    """A muscle: thin at both ends, thick at `at`."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    q = p - a - t[..., None] * d
    k = np.where(t < at, t / at, (1 - t) / (1 - at))
    return np.sqrt((q * q).sum(-1)) - r * (thin + (1 - thin) * np.sin(np.clip(k, 0, 1) * math.pi / 2) ** sharp)


def slope(field, p, e=0.0015):
    """Which way it leads out, and how much it is bent there (1 / metres, positive on ridges)."""
    n = np.zeros_like(p)
    for i in range(3):
        o = np.zeros(3)
        o[i] = e
        n[..., i] = field(p + o) - field(p - o)
    return unit(n)


def bent(field, p, e):
    s = -6 * field(p)
    for i in range(3):
        o = np.zeros(3)
        o[i] = e
        s = s + field(p + o) + field(p - o)
    return s / (e * e)


def onto(field, p, n=None, times=4, most=0.03):
    """The nearest place on the surface, or that along n."""
    q = p.copy()
    for _ in range(times):
        d = field(q)
        g = slope(field, q) if n is None else n
        q = q - g * np.clip(d, -most, most)[..., None]
    return q


def nets(field, lo, hi, size):
    """The surface of a field as four-cornered faces, one corner in every cell it runs through."""
    axes = [np.arange(a, b + size, size) for a, b in zip(lo, hi)]
    g = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float64)
    v = np.stack([field(g[i]) for i in range(len(axes[0]))])
    inside = v < 0
    cells = tuple(n - 1 for n in v.shape)
    corner = lambda a, i, j, k: a[i:i + cells[0], j:j + cells[1], k:k + cells[2]]
    some = sum(corner(inside, i, j, k).astype(np.int8) for i in (0, 1) for j in (0, 1) for k in (0, 1))
    live = (some > 0) & (some < 8)
    idx = -np.ones(cells, np.int64)
    idx[live] = np.arange(live.sum())
    at = np.argwhere(live)
    total, count = np.zeros((len(at), 3)), np.zeros(len(at))
    ends = [((i, j, k), a) for a in range(3) for i in (0, 1) for j in (0, 1) for k in (0, 1) if (i, j, k)[a] == 0]
    for o, a in ends:
        o2 = list(o)
        o2[a] = 1
        va = v[tuple((at + o).T)]
        vb = v[tuple((at + o2).T)]
        cut = (va < 0) != (vb < 0)
        t = np.where(cut, va / np.where(cut, va - vb, 1), 0)
        q = at + np.asarray(o, float)
        q[:, a] += t
        total += q * cut[:, None]
        count += cut
    p = (total / count[:, None]) * size + np.asarray(lo, float)
    faces = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        sa = np.take(inside, range(v.shape[a] - 1), a)
        sb = np.take(inside, range(1, v.shape[a]), a)
        cut = np.argwhere(sa != sb)
        cut = cut[(cut[:, b] > 0) & (cut[:, c] > 0) & (cut[:, b] < cells[b]) & (cut[:, c] < cells[c])]
        eb, ec = np.eye(3, dtype=int)[b], np.eye(3, dtype=int)[c]
        q = np.stack([idx[tuple((cut - eb - ec).T)], idx[tuple((cut - ec).T)], idx[tuple(cut.T)], idx[tuple((cut - eb).T)]], 1)
        flip = ~sa[tuple(cut.T)]
        q[flip] = q[flip][:, ::-1]
        faces.append(q)
    return p, np.concatenate(faces)


def blender(what, *args):
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', str(HERE / 'thin.py'), '--', what, *map(str, args)], capture_output=True, text=True)
    if 'DONE' not in r.stdout:
        raise RuntimeError(r.stdout[-2500:] + r.stderr[-2500:])
    return r.stdout


# ---------------------------------------------------------------- the body

class Body(Figure):
    # Everything that gives no light of its own can be made darker or lighter at the end.
    # One number, or one each for red, green and blue.
    tone = 1.0

    def __init__(self, name, side=1024, faces=(8000, 1800), seed=1, stance=None, far=0.45, tmp=None):
        super().__init__(name, side, faces, seed=seed)
        #: Where joints stand for the light and for pictures, when they do not all share one space.
        self.stance = stance or {}
        self.far = far
        self.tmp = pathlib.Path(tmp or pathlib.Path(tempfile.gettempdir()) / 'vatra-beasts')
        self.tmp.mkdir(parents=True, exist_ok=True)
        self.first = []

    def add(self, joint, f, dress, weigh=None, **kw):
        """weigh: a function of the place that gives (names, first, second, part): which two joints pull there, and how much the second."""
        m = kw.get('mirror')
        if m is True:
            kw['mirror'] = other(joint)
        q = super().add(joint, f, dress, **kw)
        q.weigh = weigh
        q.skin = None
        return q

    def skin(self, field, dress, weigh, lo, hi, faces=(3000, 700), size=0.008, charts=None, keep=None, share=1.0, flow=None, joint='s1', cut=None, whole=False, key=''):
        """One skin over a field that is the same on both sides. charts(p, n): a number for every place, borders between them are cut.
        keep(p): 0 to 1, where more corners are kept. flow(p): metres across and along, for what grows on it. cut(p): 0 where there is a hole."""
        q = super().add(joint, None, dress, mirror=None if whole else other(joint), share=share, name=f'skin{key}')
        q.mirror = None if whole else (other(joint) if other(joint) != joint else joint)
        q.weigh, q.flow, q.cut = weigh, flow, cut
        q.skin = dict(field=field, lo=lo, hi=hi, faces=faces, size=size, charts=charts, keep=keep, whole=whole)
        q.closed, q.free = False, ''
        return q

    # ------------------------------------------------ skins

    def _grow(self, q):
        s = q.skin
        field = s['field']
        lo = np.asarray(s['lo'], float).copy()
        if not s['whole']:
            lo[0] = -2.5 * s['size']
        p, f = nets(field, lo, s['hi'], s['size'])
        p = onto(field, p, times=2, most=s['size'])
        keep = np.ones(len(p)) if s['keep'] is None else np.clip(s['keep'](p), 0, 1)
        a, b, c, d = (self.tmp / f'{self.name}{q.i}-{k}.npz' for k in ('raw', 'thin', 'cut', 'flat'))
        np.savez(a, p=p.astype(f32), f=f.astype(np.int32), keep=keep.astype(f32))
        blender('thin', a, b, s['faces'][0] // (1 if s['whole'] else 2), int(not s['whole']))
        t = np.load(b)
        p, f = t['p'].astype(float), t['f']
        mid = np.abs(p[:, 0]) < 1e-5
        p = onto(field, p, times=3, most=0.01)
        if not s['whole']:
            p[mid, 0] = 0
        g = unit(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]))
        c0 = p[f].mean(1)
        n0 = slope(field, c0)
        wrong = (g * n0).sum(1) < 0
        if wrong.mean() > 0.5:
            f = f[:, ::-1].copy()
        label = np.zeros(len(f), np.int32) if s['charts'] is None else np.asarray(s['charts'](c0, n0), np.int32)
        label = self._tidy(f, label)
        np.savez(c, p=p.astype(f32), f=f.astype(np.int32), label=label)
        blender('flat', c, d, s['faces'][1] // (1 if s['whole'] else 2))
        t = np.load(d)
        q.lods = []
        for k in range(2):
            p, uv, f = t[f'p{k}'].astype(float), t[f'uv{k}'].astype(float), t[f'f{k}']
            if k:
                mid = np.abs(p[:, 0]) < 2e-3
                p = onto(field, p, times=3, most=0.02)
                if not s['whole']:
                    p[mid, 0] = 0
            n = slope(field, p, 0.003)
            if not s['whole']:
                e = np.abs(p[:, 0]) < 1e-5
                n[e, 0] = 0
                n = unit(n)
            q.lods.append((p, n, uv, f))
        p, n, uv, f = q.lods[0]
        area = np.sqrt((np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) ** 2).sum(1)).sum() / 2
        a, b = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
        flat = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2
        # A square as wide as its picture is in the world.
        q.wide = q.long = math.sqrt(area / flat)
        q.sign = 1.0
        print('  skin', q.name, 'corners', len(p), 'triangles', len(f), len(q.lods[1][3]), 'full', round(flat, 2), flush=True)

    @staticmethod
    def _tidy(f, label, small=10):
        """Crumbs of a chart go to whoever is around them."""
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
        of = np.tile(np.arange(len(f)), 3)
        o = np.lexsort((e[:, 1], e[:, 0]))
        e, of = e[o], of[o]
        same = (e[1:] == e[:-1]).all(1)
        a, b = of[:-1][same], of[1:][same]
        for _ in range(12):
            k = label[a] == label[b]
            n, comp = connected_components(coo_matrix((np.ones(k.sum()), (a[k], b[k])), (len(f), len(f))), directed=False)
            count = np.bincount(comp, minlength=n)
            tiny = count[comp] < small
            if not tiny.any():
                break
            for x, y in ((a, b), (b, a)):
                m = tiny[x] & ~tiny[y] & (label[x] != label[y])
                label[x[m]] = label[y[m]]
        k = label[a] == label[b]
        _, comp = connected_components(coo_matrix((np.ones(k.sum()), (a[k], b[k])), (len(f), len(f))), directed=False)
        return comp.astype(np.int32)

    def _measure(self, q):
        if q.skin:
            self._grow(q)
        else:
            super()._measure(q)

    # ------------------------------------------------ meshes

    def _count(self, tol, coarse):
        kept, self.sheets = self.sheets, [q for q in self.sheets if not q.skin]
        n = super()._count(tol, coarse)
        self.sheets = kept
        return n + sum(len(q.lods[int(coarse)][3]) * (2 if q.mirror else 1) for q in kept if q.skin)

    def _links(self, q, p, joints, side):
        if q.weigh is None:
            i = np.full(len(p), joints.index(q.joint))
            return (i, i), np.zeros(len(p))
        names, a, b, part = q.weigh(p)
        num = np.array([joints.index(other(n) if side else n) for n in names])
        return (num[a], num[b]), np.clip(part, 0, 1)

    def _mesh(self, tol, coarse, joints):
        rec, tri, count = [], [], 0
        x0 = 1 / self.side
        for q in self.sheets:
            if q.skin:
                p, n, uv, f = q.lods[int(coarse)]
                t = np.stack([(q.x + uv[:, 0] * q.w) * x0, (q.y + uv[:, 1] * q.h) * x0], 1)
                for side in (0, 1) if q.mirror else (0,):
                    s = np.array([-1, 1, 1]) if side else np.ones(3)
                    links, part = self._links(q, p, joints, side)
                    rec.append(dict(p=p * s, n=n * s, t=t, j=q.joint, j2=None, part=part, group=q.group, links=links, first=side == 0))
                    tri.append((f[:, ::-1] if side else f) + count)
                    count += len(p)
                continue
            if coarse and q.small:
                continue
            kept, self.sheets = self.sheets, [q]
            r, t = super()._mesh(tol, coarse, joints)
            self.sheets = kept
            i = 0
            for m in q.copies:
                for side in (0, 1) if q.mirror else (0,):
                    one = r[i]
                    i += 1
                    if q.weigh:
                        p = one['p'] * (np.array([-1, 1, 1]) if side else 1)
                        one['links'], one['part'] = self._links(q, p, joints, side)
                    elif side and q.chain:
                        names = q.chain[1]
                        back = {joints.index(n): joints.index(other(n)) for n in names}
                        one['links'] = tuple(np.array([back[int(x)] for x in w]) for w in one['links'])
                    elif side and q.second:
                        one['j2'] = other(q.second[0])
            rec += r
            tri.append(t + count)
            count += sum(len(o['p']) for o in r)
        return rec, np.concatenate(tri)

    # ------------------------------------------------ pictures

    def _dots(self, q, tol):
        if not q.skin:
            return super()._dots(q, tol)
        s = q.skin
        p, n, uv, f = q.lods[0]
        w, h = q.w, q.h
        tri = -np.ones((h, w), np.int32)
        bary = np.zeros((h, w, 3), f32)
        xy = uv * (w, h)
        for k in range(len(f)):
            a, b, c = xy[f[k]]
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
            x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(det) < 1e-9:
                continue
            l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / det
            l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / det
            l2 = 1 - l0 - l1
            m = (l0 > -1e-4) & (l1 > -1e-4) & (l2 > -1e-4)
            tri[y0:y1, x0:x1][m] = k
            bary[y0:y1, x0:x1][m] = np.stack([l0, l1, l2], -1)[m]
        q.full = tri >= 0
        # Beyond the border of a chart its last dots go on.
        q.near = distance_transform_edt(~q.full, return_distances=False, return_indices=True)
        q.tri, q.bary = tri, bary
        # Only what is on the skin is worked out: one long row of dots.
        some = q.full
        at = (p[f[tri[some]]] * bary[some][..., None]).sum(-2)
        field = s['field']
        at = onto(field, at, times=3, most=0.02)
        nn = slope(field, at)
        big = np.full(len(at), 9.0)
        rng = np.random.default_rng(self.seed * 1000 + q.i)
        u, v = (k[some] for k in np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h))
        S, T = (u * q.wide, v * q.long) if q.flow is None else q.flow(at)
        one = lambda *_: big
        d = Dots(u=u, v=v, s=S, t=T, l=big, r=big, o=big, b=big, p=at + q.i * 0.713, at=at, n=nn, wide=q.wide, long=q.long, edge=one, along=lambda *_: S, round=one, luck=float(rng.uniform(0, 5)), seed=int(rng.integers(0, 90)), frayed=np.zeros(u.shape, f32))
        d.bend, d.bend2 = bent(field, at, 0.010), bent(field, at, 0.004)
        return d

    @staticmethod
    def _spread(q, a):
        """A row of dots back in its place in the picture, and beyond the borders."""
        o = np.zeros((*q.full.shape, *a.shape[1:]), a.dtype)
        o[q.full] = a
        return o[tuple(q.near)]

    def _slopes(self, q, d, tol):
        if not q.skin:
            return super()._slopes(q, d, tol)
        p, n0, uv, f = q.lods[0]
        some = q.full
        D = self._spread(q, d.at + d.n * d.h[..., None])
        dn_ = self._spread(q, d.n)
        comp = self._chart_of(q)[q.tri]

        def diff(a, axis):
            fwd, back = np.roll(a, -1, axis), np.roll(a, 1, axis)
            cf, cb = np.roll(comp, -1, axis), np.roll(comp, 1, axis)
            full = q.full
            ff = (cf == comp) & np.roll(full, -1, axis)
            bb = (cb == comp) & np.roll(full, 1, axis)
            up, dn = np.where(ff[..., None], fwd, a), np.where(bb[..., None], back, a)
            return (up - dn) / np.maximum(ff.astype(int) + bb.astype(int), 1)[..., None]
        n = unit(np.cross(diff(D, 1), diff(D, 0)))
        n = n * np.where((n * dn_).sum(-1, keepdims=True) < 0, -1.0, 1.0)
        bad = ~np.isfinite(n).all(-1) | ((n * dn_).sum(-1) < 0.15)
        n = np.where(bad[..., None], dn_, n)[some]
        # The two ways the picture runs on each triangle.
        a, b, c = (p[f[:, k]] for k in range(3))
        ua, ub, uc = (uv[f[:, k]] * (q.w, q.h) for k in range(3))
        e1, e2, d1, d2 = b - a, c - a, ub - ua, uc - ua
        det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
        det = np.where(np.abs(det) < 1e-9, 1e-9, det)
        tri = q.tri[some]
        Tu = ((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None])[tri]
        Tv = ((e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None])[tri]
        M = unit((n0[f[tri]] * q.bary[some][..., None]).sum(-2))
        s = np.sign((M * np.cross(Tu, Tv)).sum(-1, keepdims=True))
        T, S = np.cross(Tv, M) * s, np.cross(M, Tu) * s
        k = 1 / np.maximum(np.sqrt(np.maximum((T * T).sum(-1), (S * S).sum(-1))), 1e-12)[..., None]
        T, S = T * k, S * k
        tt, ss, ts = (T * T).sum(-1), (S * S).sum(-1), (T * S).sum(-1)
        x, y, z = (n * T).sum(-1), (n * S).sum(-1), np.maximum((n * M).sum(-1), 0.12)
        det = np.maximum(tt * ss - ts * ts, 1e-6)
        x, y = (x * ss - y * ts) / det, (y * tt - x * ts) / det
        l = np.sqrt(x * x + y * y + z * z)
        dot_ = 1 / (self.dots * q.share)
        h = self._spread(q, d.h)
        g = lambda a, r: gaussian_filter(a, max(0.6, r / dot_), mode='nearest')
        near, far = (h - g(h, 0.004))[some], (h - g(h, 0.014))[some]
        b = np.clip(near / 0.0009, -1, 1) * 0.65 + np.clip(far / 0.0022, -1, 1) * 0.5
        b = b + np.clip(d.bend / 120, -0.6, 0.6) + np.clip(d.bend2 / 400, -0.3, 0.3)
        d.ridge, d.hollow, d.near = np.clip(b, 0, 1).astype(f32), np.clip(-b, 0, 1).astype(f32), near
        return np.stack([x / l, y / l], -1)

    @staticmethod
    def _chart_of(q):
        """Triangles whose corners hang together in the picture."""
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        p, n, uv, f = q.lods[0]
        a, b = np.concatenate([f[:, 0], f[:, 1]]), np.concatenate([f[:, 1], f[:, 2]])
        _, c = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (len(p), len(p))), directed=False)
        return c[f[:, 0]]

    # ------------------------------------------------ files

    def _stands(self, rec, joints):
        """Corners and normals where they are at rest."""
        if not self.stance:
            return np.concatenate([r['p'] for r in rec]), np.concatenate([r['n'] for r in rec])
        P_, N_ = [], []
        eye = np.eye(4)
        m = np.stack([np.asarray(self.stance.get(j, eye), float) for j in joints])
        inv = np.linalg.inv(m[:, :3, :3])
        for r in rec:
            n = len(r['p'])
            if r['links']:
                a, b, k = r['links'][0], r['links'][1], r['part'][:, None]
            else:
                a = np.full(n, joints.index(r['j']))
                b = np.full(n, joints.index(r['j2'])) if r['j2'] else a
                k = r['part'][:, None]
            go = lambda w: np.einsum('nij,nj->ni', m[w][:, :3, :3], r['p']) + m[w][:, :3, 3]
            up = lambda w: np.einsum('nj,nji->ni', r['n'], inv[w])
            P_.append(go(a) * (1 - k) + go(b) * k)
            N_.append(unit(up(a) * (1 - k) + up(b) * k))
        return np.concatenate(P_), np.concatenate(N_)

    def write(self, out, paint=True):
        began = time.time()
        out = pathlib.Path(out)
        out.mkdir(parents=True, exist_ok=True)
        for q in self.sheets:
            self._measure(q)
        self._pack()
        tol = self._tolerance(self.faces[0], False)
        joints = list(self.first)
        for q in self.sheets:
            names = []
            if q.weigh:
                names += list(q.weigh(np.zeros((1, 3)))[0])
            else:
                names += [*(q.chain[1] if q.chain else ()), q.joint, *([q.second[0]] if q.second else [])]
            for j in names:
                for k in (j, other(j)) if q.mirror else (j,):
                    if k not in joints:
                        joints.append(k)
        lods = [self._mesh(tol, False, joints)]
        if self.faces[1]:
            lods.append(self._mesh(self._tolerance(self.faces[1], True), True, joints))
        scale = max(float(np.abs(r['p']).max()) for r in lods[0][0]) * 1.001
        self._bin(out, joints, scale, lods)
        rec, tri = lods[0]
        pos, nor = self._stands(rec, joints)
        np.savez(self.tmp / f'{self.name}-stance.npz', names=np.array(joints), m=np.stack([np.asarray(self.stance.get(j, np.eye(4)), float) for j in joints]))
        print('MADE', self.name, 'triangles', [len(t) for _, t in lods], 'joints', len(joints), 'sheets', len(self.sheets), 'dots a metre', round(self.dots), 'top', round(float(pos[:, 2].max()), 3), round(time.time() - began, 1), 's', flush=True)
        if not paint:
            return
        tmp = self.tmp / f'{self.name}-light.npz'
        flags = np.concatenate([np.full(len(r['p']), r['first']) for r in rec])
        np.savez(tmp, p=pos.astype(f32), n=nor.astype(f32), t=np.concatenate([r['t'] for r in rec]).astype(f32), first=flags, tri=tri.astype(np.int32), far=self.far)
        light = tmp.with_suffix('.png')
        blender('light', tmp, light, self.side // 2)
        open_ = zoom(np.asarray(Image.open(light).convert('L'), f32) / 255, 2, order=1)
        s = self.side
        C, N, M = np.zeros((s, s, 4), f32), np.zeros((s, s, 3), f32), np.zeros((s, s, 3), f32)
        C[..., :3], C[..., 3], N[..., :2], N[..., 2], M[..., 0] = 0.05, 1, 0.5, 1, 0.8
        for q in self.sheets:
            d = self._dots(q, tol)
            q.dress(d)
            slope_ = self._slopes(q, d, tol)
            r = 1 if q.closed else 0
            d.open = open_[slice(q.y, q.y + q.h), slice(q.x - r, q.x + q.w + r)]
            if q.skin:
                d.open = d.open[q.full]
            col, rough, metal, own = d.paint()
            col = col * P.lerp(np.broadcast_to(np.asarray(self.tone, P.f32), 3), 1.0, np.clip(own * 12, 0, 1)[..., None])
            cave = np.clip(1 - np.clip(-d.near / 0.0011, 0, 1) * 0.55, 0, 1)
            whole = (slice(q.y - 3, q.y + q.h + 3), slice(q.x - 3, q.x + q.w + 3))
            for sheet, a in ((C, [np.clip(col, 0, 1), d.alpha[..., None]]), (N, [slope_ * 0.5 + 0.5, (d.open * cave)[..., None]]), (M, [np.broadcast_to(x, d.u.shape)[..., None] for x in (rough, metal, own)])):
                a = np.concatenate(a, -1)
                if q.skin:
                    a = self._spread(q, a)
                if q.closed:
                    a = np.pad(np.pad(a[:, 1:-1], ((0, 0), (3, 3), (0, 0)), 'wrap'), ((3, 3), (0, 0), (0, 0)), 'edge')
                else:
                    a = np.pad(a, ((3, 3), (3, 3), (0, 0)), 'edge')
                sheet[whole] = a
        rgb = C[..., :3]
        C[..., :3] = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - 0.055)
        pic = lambda a: Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8))
        has = bool((C[..., 3] < 0.5).any())
        colour = C if has else C[..., :3]
        for a, k, quality in ((colour, 'c', self.quality[0]), (N, 'n', self.quality[1]), (M, 'm', self.quality[2])):
            pic(a).save(out / f'{self.name}-{k}.webp', quality=quality, method=6)
        pic(colour).resize((self.small, self.small), Image.LANCZOS).save(out / f'{self.name}-c-s.webp', quality=78, method=6)
        kb = {p.name[len(self.name):]: round(p.stat().st_size / 1024) for p in sorted(out.glob(f'{self.name}[-.]*')) if p.suffix in ('.webp', '.bin')}
        print('PAINTED', self.name, kb, 'sum', sum(kb.values()), 'KB', round(time.time() - began, 1), 's', flush=True)
