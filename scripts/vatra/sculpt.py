"""Digital clay. A shape is a field of distances on a grid: things are added to it, cut from it, and then it becomes a mesh."""
import math

import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

f32 = np.float32


def lattice(x, y, z, seed):
    """Smooth random numbers, -1 to 1, one wave per unit."""
    n = 32
    grid = np.random.default_rng(seed).uniform(-1, 1, (n, n, n)).astype(f32)
    out = 0
    ix, iy, iz = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32)
    fx, fy, fz = x - ix, y - iy, z - iz
    fx, fy, fz = (t * t * (3 - 2 * t) for t in (fx, fy, fz))
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (fx if a else 1 - fx) * (fy if b else 1 - fy) * (fz if c else 1 - fz)
                out = out + w * grid[(ix + a) % n, (iy + b) % n, (iz + c) % n]
    return out


def euler(x=0, y=0, z=0):
    return (Matrix.Rotation(math.radians(z), 4, 'Z') @ Matrix.Rotation(math.radians(y), 4, 'Y') @ Matrix.Rotation(math.radians(x), 4, 'X'))


class Clay:
    def __init__(self, lo, hi, step=0.01):
        self.lo, self.step = lo, step
        axes = [np.arange(a, b + step, step, dtype=f32) for a, b in zip(lo, hi)]
        self.x, self.y, self.z = np.meshgrid(*axes, indexing='ij')
        self.d = np.full(self.x.shape, 1.0, f32)

    # How something meets what is already there. `k` is how softly.
    def add(self, d, k=0.0):
        if k:
            h = np.maximum(k - np.abs(self.d - d), 0) / k
            self.d = np.minimum(self.d, d) - h * h * k / 4
        else:
            self.d = np.minimum(self.d, d)
        return self

    def cut(self, d, k=0.0):
        d = -d
        if k:
            h = np.maximum(k - np.abs(self.d - d), 0) / k
            self.d = np.maximum(self.d, d) + h * h * k / 4
        else:
            self.d = np.maximum(self.d, d)
        return self

    def keep(self, d, k=0.0):
        return self.cut(-d, k)

    def local(self, at=(0, 0, 0), turn=None):
        x, y, z = self.x - at[0], self.y - at[1], self.z - at[2]
        if turn is None:
            return x, y, z
        r = turn.to_3x3().transposed()
        return tuple(r[i][0] * x + r[i][1] * y + r[i][2] * z for i in range(3))

    # Shapes: distances, negative inside.
    def ball(self, at, r, turn=None):
        x, y, z = self.local(at, turn)
        if isinstance(r, (int, float)):
            return np.sqrt(x * x + y * y + z * z) - r
        a = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
        b = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
        return a * (a - 1) / np.maximum(b, 1e-6)

    def limb(self, a, b, ra, rb=None):
        rb = ra if rb is None else rb
        px, py, pz = self.x - a[0], self.y - a[1], self.z - a[2]
        bx, by, bz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        t = np.clip((px * bx + py * by + pz * bz) / max(bx * bx + by * by + bz * bz, 1e-9), 0, 1)
        return np.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - (ra + (rb - ra) * t)

    def string(self, points, r):
        """Limbs one after the other; `r` one radius or one for every point."""
        rs = r if isinstance(r, (list, tuple)) else [r] * len(points)
        d = None
        for (a, b), (ra, rb) in zip(zip(points, points[1:]), zip(rs, rs[1:])):
            e = self.limb(a, b, ra, rb)
            d = e if d is None else np.minimum(d, e)
        return d

    def box(self, at, half, turn=None, soft=0.0):
        x, y, z = self.local(at, turn)
        qx, qy, qz = np.abs(x) - half[0] + soft, np.abs(y) - half[1] + soft, np.abs(z) - half[2] + soft
        out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
        return out + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - soft

    def tube(self, at, r, half, turn=None, wide=1.0):
        """A cylinder along z. `wide` stretches it in y."""
        x, y, z = self.local(at, turn)
        q = np.sqrt(x * x + (y / wide) ** 2) - r
        return np.minimum(np.maximum(q, np.abs(z) - half), 0) + np.sqrt(np.maximum(q, 0) ** 2 + np.maximum(np.abs(z) - half, 0) ** 2)

    def ring(self, at, big, small, turn=None, wide=1.0):
        x, y, z = self.local(at, turn)
        return np.sqrt((np.sqrt(x * x + (y / wide) ** 2) - big) ** 2 + z * z) - small

    def round(self, zs, rs, deep=1.0, folds=None, at=(0, 0), lean=(0, 0)):
        """Something turned around z: radius `rs` at the heights `zs`, `deep` flattens it in y. `folds(angle, z)` is added to the radius, `lean` moves the lower end away."""
        o = np.argsort(zs)
        zs, rs = np.asarray(zs, f32)[o], np.asarray(rs, f32)[o]
        t = self.z - zs[-1]
        x, y = self.x - at[0] - lean[0] * t, (self.y - at[1] - lean[1] * t) / deep
        r = np.sqrt(x * x + y * y)
        want = np.interp(self.z, zs, rs).astype(f32)
        if folds:
            want = want + folds(np.arctan2(y, x), self.z)
        slope = np.interp(self.z, (zs[1:] + zs[:-1]) / 2, np.diff(rs) / np.maximum(np.diff(zs), 1e-6)) if len(zs) > 2 else (rs[1] - rs[0]) / (zs[1] - zs[0])
        return ((r - want) / np.sqrt(1 + slope * slope) * min(1.0, 0.5 + deep / 2)).astype(f32)

    def shards(self, size, seed=1, stretch=(1, 1, 1)):
        """How far it is to the nearest border between broken pieces of about this size. Never negative."""
        p = [v / size / k for v, k in zip((self.x, self.y, self.z), stretch)]
        base = [np.floor(v).astype(np.int32) for v in p]
        jitter = np.random.default_rng(seed).uniform(0.08, 0.92, (16, 16, 16, 3)).astype(f32)
        near = np.full(self.x.shape, 9.0, f32)
        next_ = near.copy()
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for c in (-1, 0, 1):
                    i, j, k = base[0] + a, base[1] + b, base[2] + c
                    q = jitter[i % 16, j % 16, k % 16]
                    d = np.sqrt((i + q[..., 0] - p[0]) ** 2 + (j + q[..., 1] - p[1]) ** 2 + (k + q[..., 2] - p[2]) ** 2)
                    next_ = np.minimum(next_, np.maximum(near, d))
                    near = np.minimum(near, d)
        return (next_ - near) * size * 0.5

    def gear(self, at, r, half, teeth, deep=0.018, turn=None, hole=0.0, spokes=0):
        """A toothed wheel around its own z. `spokes` is the number of round windows in it."""
        x, y, z = self.local(at, turn)
        q, a = np.sqrt(x * x + y * y), np.arctan2(y, x)
        d = q - r - deep * np.clip(np.sin(a * teeth) * 2.4, -1, 1) * 0.5
        if hole:
            d = np.maximum(d, hole - q)
        for i in range(spokes):
            t = 2 * math.pi * i / spokes
            m = (hole + r) * 0.5
            d = np.maximum(d, (r - hole) * 0.27 - np.sqrt((x - math.cos(t) * m) ** 2 + (y - math.sin(t) * m) ** 2))
        return np.maximum(d, np.abs(z) - half)

    def leaf(self, points, widths, thick, normal='y'):
        """A flat blade along a line of points, sharpened towards its edges. Lies across x and z, or across y and z."""
        u, v = (self.x, self.y) if normal == 'y' else (self.y, self.x)
        d = None
        for (a, b), (ra, rb) in zip(zip(points, points[1:]), zip(widths, widths[1:])):
            (ax, az), (bx, bz) = a, b
            px, pz, ex, ez = u - ax, self.z - az, bx - ax, bz - az
            t = np.clip((px * ex + pz * ez) / max(ex * ex + ez * ez, 1e-9), 0, 1)
            e = np.sqrt((px - ex * t) ** 2 + (pz - ez * t) ** 2) - (ra + (rb - ra) * t)
            d = e if d is None else np.minimum(d, e)
        return np.maximum(d, np.abs(v) - thick * np.clip(-d / (max(widths) * 0.55), 0.12, 1))

    def rough(self, amount, size, seed=1, octaves=2):
        """Uneven like something made by hand, or old."""
        n = 0
        for o in range(octaves):
            n = n + lattice(self.x / size * 2 ** o + 9.1, self.y / size * 2 ** o + 5.3, self.z / size * 2 ** o + 2.7, seed + o) / 2 ** o
        self.d = self.d + n * amount
        return self

    def mesh(self, name, *mats, smooth=True, fine=1.0):
        """`fine`: how many times its share of triangles it gets when it is baked."""
        d = self.d.copy()
        # Closed also where the block of clay ends.
        for a in range(3):
            s = [slice(None)] * 3
            for e in (0, -1):
                s[a] = e
                d[tuple(s)] = np.maximum(d[tuple(s)], self.step)
        lim = 4 * self.step
        g = openvdb.FloatGrid(float(lim))
        g.copyFromArray(np.clip(d, -lim, lim).astype(f32))
        points, quads = g.convertToQuads(0.0)
        if not len(points):
            raise ValueError(f'{name}: nothing left of it')
        points = points * self.step + np.asarray(self.lo, f32)
        q = points[quads]
        volume = np.einsum('ij,ij->i', q[:, 0], np.cross(q[:, 1], q[:, 2])).sum()
        if volume < 0:
            quads = quads[:, ::-1]
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(points))
        me.vertices.foreach_set('co', points.astype(f32).ravel())
        me.loops.add(quads.size)
        me.loops.foreach_set('vertex_index', quads.astype(np.int32).ravel())
        me.polygons.add(len(quads))
        me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype=np.int32))
        me.update(calc_edges=True)
        if smooth:
            me.shade_smooth()
        for m in mats:
            me.materials.append(m)
        if fine != 1.0:
            me['fine'] = fine
        return me


def frame(a, b, front=Vector((0, -1, 0))):
    """A bone from a to b: its own -z runs along it, its own -y looks to the front."""
    a, b = Vector(a), Vector(b)
    z = (a - b).normalized()
    y = -(Vector(front) - z * Vector(front).dot(z))
    if y.length < 1e-4:
        y = Vector((0, 0, 1)) - z * z.z
    y.normalize()
    x = y.cross(z)
    return Matrix(((x.x, y.x, z.x, a.x), (x.y, y.y, z.y, a.y), (x.z, y.z, z.z, a.z), (0, 0, 0, 1)))


def bend(a, c, first, second, hint):
    """Where the joint in the middle is when a limb reaches from a to c. `hint` is where the joint points."""
    a, c, hint = Vector(a), Vector(c), Vector(hint)
    way = c - a
    n = min(way.length, (first + second) * 0.999)
    u = way.normalized()
    c = a + u * n
    along = (first * first - second * second + n * n) / (2 * n)
    off = math.sqrt(max(first * first - along * along, 0))
    side = hint - u * hint.dot(u)
    side = side.normalized() if side.length > 1e-5 else Vector((0, 0, 0))
    return a + u * along + side * off, c


def gathered(name, pairs, fine=1.0):
    """One mesh out of many copies: [(mesh, matrix), ...]. All of them are of what the first one is of."""
    points, corners, first, at, last = [], [], [], 0, 0
    for me, m in pairs:
        n = len(me.vertices)
        v = np.empty(n * 3, f32)
        me.vertices.foreach_get('co', v)
        r = np.array(m, f32)
        points.append(v.reshape(-1, 3) @ r[:3, :3].T + r[:3, 3])
        k = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', k)
        s = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get('loop_start', s)
        corners.append(k + at)
        first.append(s + last)
        at += n
        last += len(k)
    p, k, s = np.concatenate(points), np.concatenate(corners), np.concatenate(first)
    out = bpy.data.meshes.new(name)
    out.vertices.add(len(p))
    out.vertices.foreach_set('co', p.astype(f32).ravel())
    out.loops.add(len(k))
    out.loops.foreach_set('vertex_index', k)
    out.polygons.add(len(s))
    out.polygons.foreach_set('loop_start', s)
    out.update(calc_edges=True)
    out.shade_smooth()
    out.materials.append(pairs[0][0].materials[0])
    if fine != 1.0:
        out['fine'] = fine
    return out


def put(x=0.0, y=0.0, z=0.0, turn=None, size=1.0):
    return Matrix.Translation((x, y, z)) @ (turn or Matrix.Identity(4)) @ Matrix.Scale(size, 4)
