"""What crawls, coils and flaps is built out of the same sheets as the dead (../plates.py), with two things more:

  - every corner lies where it is while the body rests, and says which two joints it follows: `skin(p, u, v)` gives for each corner the
    number of the first joint, of the second one, and how much the second one pulls. The game gives each joint the way from the place of
    rest to where it is now (src/games/vatra/animation/breeds/creep-bones.ts), so any two joints may share a corner;
  - `also`: the same picture on another shape. Eight legs wear one skin, and so do all the pieces of a snake.

Where the joints rest stands in src/games/vatra/animation/breeds/creep-rest.json: this and the game read the same numbers.
"""
import json
import math
import pathlib
import subprocess
import sys
import time

import numpy as np
from PIL import Image
from scipy.ndimage import zoom

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
import plates as P
from plates import f32, moved, unit

REST = json.loads((HERE.parents[2] / 'src/games/vatra/animation/breeds/creep-rest.json').read_text(encoding='utf-8'))


def spot(p):
    """A place of rest as it stands in the list (y up, z ahead) in the space of these scripts (-y ahead, z up)."""
    x, y, z = p
    return np.array([x, -z, y], float)


# ---------------------------------------------------------------- which joints a corner follows

def one(name):
    """All of it goes with one joint."""
    return [name], lambda p, u, v: (np.zeros(len(p), int), np.zeros(len(p), int), np.zeros(len(p)))


def down(names, cuts, soft):
    """Along a tube: from the first joint to the last. cuts: where in v one ends and the next begins; soft: how far around it both of them pull (numbers, or one for each cut)."""
    soft = np.broadcast_to(np.asarray(soft, float), (len(cuts),))

    def f(p, u, v):
        a = np.zeros(len(p), int)
        part = np.zeros(len(p))
        for i, c in enumerate(cuts):
            a = np.where(v >= c + soft[i], i + 1, a)
            near = np.abs(v - c) < soft[i]
            a = np.where(near, i, a)
            part = np.where(near, P.step(c - soft[i], c + soft[i], v), part)
        return a, np.minimum(a + 1, len(names) - 1), part
    return names, f


def chained(names, far):
    """far(p, u, v): how many joints down it is, 0 for the first: 1.5 is half the second and half the third."""
    def f(p, u, v):
        k = np.clip(far(p, u, v), 0, len(names) - 1)
        a = np.minimum(np.floor(k).astype(int), len(names) - 2)
        return a, a + 1, k - a
    return names, f


def half(f):
    """One side of something round (u from 0 to a half), and the other one of it."""
    a = lambda u, v: f(np.asarray(u, float) * 0.5, v)
    return a, mirrored(a)


def mirrored(f):
    return lambda u, v: f(u, v) * np.array([-1.0, 1, 1])


class Creep(P.Figure):
    def __init__(self, name, side=1024, faces=(7000, 1600), far=0.35, seed=1):
        super().__init__(name, side, faces, None, seed)
        self.quality, self.small, self.far = (76, 74, 68), 256, far

    def put(self, skin, f, dress, also=(), vs=None, us=None, airy=False, squeeze=1.0, lit=0, **kw):
        """also: (shape, {joint: joint}) for each further one that wears the same. vs, us: where its lines go, for near and for far; without
        them they go where it is bent. airy: hairs and rags, which take no light from anybody. squeeze: how much of its length the picture has.
        lit: only what has the same number darkens each other: a leg that will not stay there leaves no shadow on a belly."""
        names, fn = skin if isinstance(skin, tuple) else one(skin)
        q = self.add(names[0], f, dress, **kw)
        q.names, q.skin, q.also, q.vs, q.us, q.airy, q.squeeze, q.lit = list(names), fn, list(also), vs, us, airy, squeeze, lit
        return q

    def _pack(self):
        long = [q.long for q in self.sheets]
        for q in self.sheets:
            q.long *= q.squeeze
        super()._pack()
        for q, l in zip(self.sheets, long):
            q.long = l

    def _grid(self, q, tol, coarse):
        u, v = super()._grid(q, tol, coarse)
        pick = lambda given, own: own if given is None else np.asarray(given[1 if coarse else 0], float) if isinstance(given, tuple) else np.asarray(given, float)
        return pick(q.us, u), pick(q.vs, v)

    def _count(self, tol, coarse):
        n = 0
        for q in self.sheets:
            if coarse and q.small:
                continue
            u, v = self._grid(q, tol, coarse)
            rim = 0 if coarse or not q.thick else sum((len(u) if s in 'TB' else len(v)) - 1 for s in q.free) * 4
            n += ((len(u) - 1) * (len(v) - 1) * 2 + rim) * len(q.copies) * (1 + len(q.also))
        return n

    def _one(self, q, f, u, v, coarse):
        """Corners, slopes, places in the picture and triangles of one shape."""
        keep, q.f = q.f, f
        sign = q.sign
        uu, vv = np.meshgrid(u, v)
        p = f(uu, vv)
        if f is not keep:
            # A shape on the other side is turned inside out.
            c = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
            to = np.asarray(q.face, float) if q.face is not None else None
            if to is None:
                q.sign = 1.0 if (c * (p - p.mean((0, 1)))).sum() > 0 else -1.0
            elif getattr(f, 'face', None) is not None:
                q.sign = 1.0 if (c * np.asarray(f.face, float)).sum() > 0 else -1.0
            else:
                q.sign = 1.0 if (c * to).sum() > 0 else -1.0
        n = self._normals(q, uu, vv)
        nu, nv = len(u), len(v)
        idx = np.arange(nu * nv).reshape(nv, nu)
        a, b, c, d = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
        F = [np.stack([a, b, c], 1), np.stack([a, c, d], 1)]
        Ps, Ns, Us, Vs = [p.reshape(-1, 3)], [n.reshape(-1, 3)], [uu.ravel()], [vv.ravel()]
        base = nu * nv
        if q.thick and not coarse:
            for s in q.free:
                ku, kv = {'T': (u, np.zeros(nu)), 'B': (u, np.ones(nu)), 'L': (np.zeros(nv), v), 'R': (np.ones(nv), v)}[s]
                span = q.wide if s in 'LR' else q.long
                into = min(q.into, span * 0.4) / span
                iu, iv = ku + into * (s == 'L') - into * (s == 'R'), kv + into * (s == 'T') - into * (s == 'B')
                pe, ne = f(ku, kv), self._normals(q, ku, kv)
                pi, ni = f(iu, iv), self._normals(q, iu, iv)
                out = unit(pe - pi)
                w = min(q.thick * 1.2, q.into) / span
                bu, bv = ku + w * (s == 'L') - w * (s == 'R'), kv + w * (s == 'T') - w * (s == 'B')
                m = len(ku)
                Ps += [pe, pe - ne * q.thick, pi - ni * q.thick]
                Ns += [unit(out + ne * 0.35), unit(out - ne * 0.8), -ni]
                Us += [ku, bu, iu]
                Vs += [kv, bv, iv]
                for j in range(2):
                    o, r = base + j * m, np.arange(m - 1)
                    F += [np.stack([o + r, o + r + 1, o + m + r + 1], 1), np.stack([o + r, o + m + r + 1, o + m + r], 1)]
                base += 3 * m
        p, n, uu, vv, F = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Us), np.concatenate(Vs), np.concatenate(F)
        g = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]])
        F = F[(g * g).sum(1) > 1e-18]
        g = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]])
        wrong = (g * (n[F[:, 0]] + n[F[:, 1]] + n[F[:, 2]])).sum(1) < 0
        F[wrong] = F[wrong][:, ::-1]
        q.f, q.sign = keep, sign
        return p, n, uu, vv, F

    def _mesh(self, tol, coarse, joints):
        rec, tri, count = [], [], 0
        dot = 1 / self.side
        for q in self.sheets:
            if coarse and q.small:
                continue
            u, v = self._grid(q, tol, coarse)
            for i, (f, swap) in enumerate([(q.f, {}), *q.also]):
                p, n, uu, vv, F = self._one(q, f, u, v, coarse)
                t = np.stack([(q.x + uu * q.w) * dot, (q.y + vv * q.h) * dot], 1)
                num = np.array([joints.index(swap.get(k, k)) for k in q.names])
                for k, m in enumerate(q.copies):
                    p2, n2, f2 = moved(m, p), unit(n @ np.linalg.inv(m[:3, :3])), F
                    if np.linalg.det(m[:3, :3]) < 0:
                        f2 = f2[:, ::-1]
                    a, b, part = q.skin(p2, uu, vv)
                    # What hardly pulls is left out, and equal ones are one.
                    part = np.where((part < 0.016) | (num[a] == num[b]), 0, part)
                    a, part = np.where(part > 0.984, b, a), np.where(part > 0.984, 0, part)
                    rec.append(dict(lit=-1 if q.airy else q.lit, p=p2, n=n2, t=t, j=q.joint, j2=None, part=part, group=q.group, links=(num[a], num[b]), first=i == 0 and k == 0))
                    tri.append(f2 + count)
                    count += len(p2)
        return rec, np.concatenate(tri)

    def write(self, out, form=False):
        """form: only the shape, for a quick look."""
        began = time.time()
        out = pathlib.Path(out)
        out.mkdir(parents=True, exist_ok=True)
        for q in self.sheets:
            self._measure(q)
        self._pack()
        tol = self._tolerance(self.faces[0], False)
        joints = []
        for q in self.sheets:
            for swap in ({}, *(s for _, s in q.also)):
                for j in q.names:
                    if swap.get(j, j) not in joints:
                        joints.append(swap.get(j, j))
        known = REST[self.name]['at']
        lost = [j for j in joints if j not in known]
        assert not lost, f'nobody says where {lost} rest'
        assert len(joints) <= 60, len(joints)
        lods = [self._mesh(tol, False, joints), self._mesh(self._tolerance(self.faces[1], True), True, joints)]
        scale = max(float(np.abs(r['p']).max()) for r in lods[0][0]) * 1.001
        self._bin(out, joints, scale, lods)
        print('FORM', self.name, 'triangles', [len(t) for _, t in lods], 'joints', len(joints), 'dots a metre', round(self.dots), flush=True)
        if form:
            return
        rec, tri = lods[0]
        cat = lambda k: np.concatenate([r[k] for r in rec]).astype(f32)
        tmp = out / f'{self.name}-light.npz'
        np.savez(tmp, p=cat('p'), n=cat('n'), t=cat('t'), first=np.concatenate([np.full(len(r['p']), r['first']) for r in rec]), tri=tri.astype(np.int32), far=self.far, lit=np.concatenate([np.full(len(r['p']), r['lit']) for r in rec]))
        light = tmp.with_suffix('.png')
        r = subprocess.run([P.BLENDER, '-b', '--factory-startup', '-P', str(HERE / 'eyes.py'), '--', 'light', str(tmp), str(light), str(self.side // 2)], capture_output=True, text=True)
        if not light.exists():
            raise RuntimeError(r.stdout[-1500:] + r.stderr[-1500:])
        open_ = zoom(np.asarray(Image.open(light).convert('L'), f32) / 255, 2, order=1)
        light.unlink()
        tmp.unlink()
        s = self.side
        C, N, M = np.zeros((s, s, 4), f32), np.zeros((s, s, 3), f32), np.zeros((s, s, 3), f32)
        C[..., :3], C[..., 3], N[..., :2], N[..., 2], M[..., 0] = 0.05, 1, 0.5, 1, 0.8
        for q in self.sheets:
            d = self._dots(q, tol)
            q.dress(d)
            slope = self._slopes(q, d, tol)
            ring = 1 if q.closed else 0
            d.open = np.ones(d.u.shape, f32) if q.airy else open_[q.y:q.y + q.h, q.x - ring:q.x + q.w + ring]
            col, rough, metal, own = d.paint()
            if getattr(d, 'shine', None) is not None:
                own = own + d.shine
            cave = np.clip(1 - np.clip(-d.near / 0.0011, 0, 1) * 0.55, 0, 1)
            for sheet, a in ((C, [np.clip(col, 0, 1), d.alpha[..., None]]), (N, [slope * 0.5 + 0.5, (d.open * cave)[..., None]]), (M, [np.broadcast_to(x, d.u.shape)[..., None] for x in (rough, metal, own)])):
                a = np.concatenate(a, -1)
                if q.closed:
                    a = np.pad(np.pad(a[:, 1:-1], ((0, 0), (3, 3), (0, 0)), 'wrap'), ((3, 3), (0, 0), (0, 0)), 'edge')
                else:
                    a = np.pad(a, ((3, 3), (3, 3), (0, 0)), 'edge')
                sheet[q.y - 3:q.y + q.h + 3, q.x - 3:q.x + q.w + 3] = a
        rgb = C[..., :3]
        C[..., :3] = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - 0.055)
        has = bool((C[..., 3] < 0.5).any())
        whole = lambda a: Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8))
        for a, k, quality in ((C if has else C[..., :3], 'c', self.quality[0]), (N, 'n', self.quality[1]), (M, 'm', self.quality[2])):
            whole(a).save(out / f'{self.name}-{k}.webp', quality=quality, method=6)
        for a, k, quality in ((C if has else C[..., :3], 'c-s', 78), (M, 'm-s', 72)):
            whole(a).resize((self.small, self.small), Image.LANCZOS).save(out / f'{self.name}-{k}.webp', quality=quality, method=6)
        kb = {p.name[len(self.name):]: round(p.stat().st_size / 1024) for p in sorted(out.glob(f'{self.name}[-.]*')) if p.suffix in ('.webp', '.bin')}
        print('MADE', self.name, 'sheets', len(self.sheets), kb, 'together', sum(v for k, v in kb.items()), 'KB,', round(time.time() - began, 1), 's', flush=True)
