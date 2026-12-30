"""The mason's yard: how a carved part for the lands of VATRA is made.

A part is digital clay (sculpt.py): shapes are added and cut, then time works on it (edges chip, faces weather, cracks run). What
comes out has a million triangles. It is thinned out to three levels of detail, and what was lost is baked into two pictures:
the normal in the space of the model itself (so no seams and no tangents), and occlusion, worn edges and cracks.

Blender's axes while modelling: z is up, the front looks to -y. In the game y is up and the front looks to +z.
"""
import math
import pathlib
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from sculpt import Clay, euler, f32, lattice

PI = math.pi
#: What a corner is made of, the same numbers as in src/games/vatra/stage/pieces.ts.
ROUGH, TRIM, GOLD, CUT, GLOW, WOOD, DARK, IRON, LEAF = range(9)
MATS = ('rough', 'trim', 'gold', 'cut', 'glow', 'wood', 'dark', 'iron', 'leaf')


def box_blur(a, r, axis):
    n = 2 * r + 1
    pad = [(0, 0)] * 3
    pad[axis] = (r + 1, r)
    s = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64 if a.shape[axis] > 1500 else f32)
    hi, lo = [slice(None)] * 3, [slice(None)] * 3
    hi[axis], lo[axis] = slice(n, None), slice(0, -n)
    return ((s[tuple(hi)] - s[tuple(lo)]) / n).astype(f32)


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Stone(Clay):
    """Clay that weathers. `low` is how it was before: the levels for far away are made of that, cracks would only confuse them."""

    def __init__(self, lo, hi, step=0.01):
        super().__init__(lo, hi, step)
        self.low = None

    def ages(self):
        if self.low is None:
            self.low = self.d.copy()

    def _both(self, how, d, k):
        how(self, d, k)
        if self.low is not None:
            self.d, self.low = self.low, self.d
            how(self, d, k)
            self.d, self.low = self.low, self.d
        return self

    def add(self, d, k=0.0):
        return self._both(Clay.add, d, k)

    def cut(self, d, k=0.0):
        return self._both(Clay.cut, d, k)

    def soft(self, metres, passes=2):
        """What it would look like after so many metres of wear."""
        return self._soft(self.d, metres, passes)

    def _soft(self, d, metres, passes=2):
        lim = max(metres * 2.5, self.step * 4)
        d = np.clip(d, -lim, lim)
        r = max(1, int(round(metres / self.step / math.sqrt(passes))))
        for _ in range(passes):
            for a in range(3):
                d = box_blur(d, r, a)
        return d

    def noise(self, size, seed=1, octaves=3, gain=0.5, stretch=(1, 1, 1), where=None):
        """Only near the skin, unless `where` says otherwise: the rest is nobody's business and takes long."""
        m = np.abs(self.d) < max(0.10, self.step * 6) if where is None else where
        x, y, z = self.x[m], self.y[m], self.z[m]
        n, amp, total = 0, 1.0, 0.0
        for o in range(octaves):
            k = 2 ** o / size
            n = n + amp * lattice(x * k * stretch[0] + 7.3, y * k * stretch[1] + 3.1, z * k * stretch[2] + 11.7, seed * 13 + o)
            total += amp
            amp *= gain
        out = np.zeros(self.d.shape, f32)
        out[m] = n / total
        return out

    def chipped(self, size=0.035, much=0.5, seed=1, patch=0.22, least=0.12):
        """Edges break away: nowhere evenly, and here and there a whole corner. `much` from 0 to 1, `size` how deep."""
        self.ages()
        s = self.soft(size)
        n = self.noise(patch, seed, 4, 0.6) * 1.6
        keep = size * (least + (1 - much) * 0.35 + 0.75 * step(-0.55 + much * 0.7, 0.75, n + 0.35 * (1 - much)))
        self.d = np.maximum(self.d, s - keep * 0.55)
        return self

    def rounded(self, metres):
        """All edges at once, as a hand would break them."""
        self.d = np.maximum(self.d, self.soft(metres) - metres * 0.02)
        return self

    def weathered(self, amount=0.005, size=0.16, seed=3):
        """Waves, dents and pits."""
        self.ages()
        self.d = self.d + amount * (0.8 * self.noise(size, seed, 3) + 0.45 * self.noise(size * 0.2, seed + 1, 2))
        pit = self.noise(size * 0.28, seed + 2, 2)
        self.d = self.d + amount * 1.4 * step(0.32, 0.75, pit)
        return self

    def chisel(self, amount=0.002, size=0.022, lean=0.4, seed=5):
        """Marks of a tool."""
        self.ages()
        n = np.sin((self.z + lean * (self.x + self.y) + 0.02 * self.noise(0.3, seed, 1)) / size * PI)
        self.d = self.d + amount * n * step(-0.2, 0.5, self.noise(0.24, seed + 1, 2))
        return self

    def cracked(self, size=0.7, wide=0.006, deep=0.05, seed=7, much=0.5, stretch=(1, 1, 1)):
        """Thin lines that begin and end somewhere."""
        self.ages()
        f = self.noise(size, seed, 4, 0.55, stretch) * size * 0.55
        on = self.noise(size * 1.3, seed + 5, 2)
        w = wide * step(0.45 - much, 0.8 - much, on)
        # Thinner than the grid it would become a row of dots.
        w = np.where(w < self.step * 0.36, -1, np.maximum(w, self.step * 0.55))
        line = np.maximum(np.abs(f) - w, -(self.d + deep))
        self.d = np.maximum(self.d, -line)
        return self

    def grooves(self, zs, wide=0.006, deep=0.018, wave=0.0, seed=9):
        """Level joints between courses."""
        self.ages()
        z = self.z + (wave * self.noise(0.5, seed, 2) if wave else 0)
        for h in zs:
            line = np.maximum(np.abs(z - h) - wide, -(self.d + deep))
            self.d = np.maximum(self.d, -line)
        return self

    def broken(self, seed=1, size=0.4, plane=None, rough=0.10):
        """Everything beyond a plane (point, normal) breaks off, never straight."""
        at, n = plane
        m = Vector(n).normalized()
        f = (self.x - at[0]) * m.x + (self.y - at[1]) * m.y + (self.z - at[2]) * m.z
        m = np.abs(f) < rough * 2.2
        f = f + rough * (self.noise(size, seed, 3, where=m) + 0.5 * np.abs(self.noise(size * 0.45, seed + 3, 2, where=m)))
        return self.cut(-f)

    def split(self, size, seed, gap=0.012, deep=None, stretch=(1, 1, 1)):
        """Broken into pieces."""
        self.ages()
        e = self.shards(size, seed, stretch) + 0.012 * self.noise(size * 0.3, seed + 1, 2)
        cut = e - gap
        if deep is not None:
            cut = np.maximum(cut, -(self.d + deep))
        self.d = np.maximum(self.d, -cut)
        return self

    def body(self, mat=TRIM, weight=1.0, organic=False, lump=(0.0, 0.0), behind=None):
        """`lump`: how far the two lower levels are melted together before they are thinned out. `behind`: nobody sees what is further back."""
        return Body(self, mat, weight, organic, lump, behind)

    def at(self, field, p):
        """A field at points of the world."""
        q = (p - np.asarray(self.lo, f32)) / self.step
        n = np.array(field.shape)
        i = np.clip(np.floor(q).astype(np.int32), 0, n - 2)
        t = np.clip(q - i, 0, 1)
        out = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
                    out = out + w * field[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c]
        return out


class Body:
    """A finished piece of clay: its mesh with a million corners, where it is worn and cracked, and its two simpler selves."""

    def __init__(self, c, mat, weight=1.0, organic=False, lump=(0.0, 0.0), behind=None):
        self.mat, self.weight, self.organic, self.behind = mat, weight, organic, behind
        me = c.mesh(MATS[mat])
        p = coords(me)
        near, wide = max(0.012, c.step * 2), max(0.034, c.step * 5)
        a, b = c.soft(near) - c.d, c.soft(wide) - c.d
        wear = step(0.10, 0.42, c.at(a, p) / near) * 0.7 + step(0.08, 0.36, c.at(b, p) / wide) * 0.45
        dirt = step(0.05, 0.40, -c.at(a, p) / near) * 0.75 + step(0.05, 0.35, -c.at(b, p) / wide) * 0.4
        self.mesh = me
        for name, v in (('wear', wear), ('dirt', dirt)):
            me.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', np.clip(v, 0, 1).astype(f32))
        self.calm = []
        for m in lump:
            d = c.d if c.low is None else c.low
            if m:
                # Melted together it would shrink, so it gets a little more to stand on.
                d = c._soft(d, m) - m * 0.25
            q = Clay.__new__(Clay)
            q.lo, q.step, q.d = c.lo, c.step * 2, d[::2, ::2, ::2]
            try:
                self.calm.append(q.mesh(MATS[mat]))
            except ValueError:
                self.calm.append(me)

    def level(self, n):
        return self.mesh if n == 0 else self.calm[min(n, len(self.calm)) - 1]

    def moved(self, m):
        """The same piece somewhere else."""
        q = Body.__new__(Body)
        q.mat, q.weight, q.organic, q.behind = self.mat, self.weight, self.organic, None
        turned = []
        for me in (self.mesh, *self.calm):
            me = me.copy()
            me.transform(m)
            if m.determinant() < 0:
                me.flip_normals()
            turned.append(me)
        q.mesh, *q.calm = turned
        return q


def coords(me):
    p = np.empty(len(me.vertices) * 3, f32)
    me.vertices.foreach_get('co', p)
    return p.reshape(-1, 3)


def area(me):
    a = np.empty(len(me.polygons), f32)
    me.polygons.foreach_get('area', a)
    return float(a.sum())


def triangles(me):
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', t)
    return t.reshape(-1, 3)


def link(name, me):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def thinned(me, want, behind=None):
    """So many triangles that keep its shape best."""
    ob = link('thin', me.copy())
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    # Step by step: the first ones take only what nobody could see anyway, and make the rest faster.
    for goal in (*(g for g in (want * 24, want * 5) if g < n * 0.6), want, want, want):
        now = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if now <= goal * 1.04:
            continue
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio, m.use_collapse_triangulate = goal / now, True
        bpy.context.view_layer.update()
        low = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        ob.modifiers.clear()
        old, ob.data = ob.data, low
        bpy.data.meshes.remove(old)
    low = ob.data
    bpy.data.objects.remove(ob)
    return cleaned(low, behind)


def cleaned(me, behind=None):
    """No needles and no two corners in one spot."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.dissolve_degenerate(bm, dist=0.0008, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-8], context='FACES')
    if behind is not None:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.y > behind for v in f.verts)], context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(me)
    bm.free()
    return me


class Tree:
    """What a ray hits."""

    def __init__(self, parts):
        ps, ts, n = [], [], 0
        for me in parts:
            p = coords(me)
            ps.append(p)
            ts.append(triangles(me) + n)
            n += len(p)
        self.p, self.t = np.concatenate(ps), np.concatenate(ts)
        self.tree = BVHTree.FromPolygons(self.p.tolist(), self.t.tolist(), all_triangles=True)


class Skin:
    """Only asked for the way out at a point."""

    def __init__(self, me):
        ob = link('skin', me)
        bpy.context.view_layer.update()
        self.tree = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
        bpy.data.objects.remove(ob)


class Turn:
    """Several of us may sculpt at the same time, but only one bakes on the graphics card."""

    def __init__(self, folder):
        self.file = pathlib.Path(folder) / 'baking.lock'

    def __enter__(self):
        while True:
            try:
                self.file.open('x').close()
                return self
            except FileExistsError:
                try:
                    if time.time() - self.file.stat().st_mtime > 240:
                        self.file.unlink()
                except FileNotFoundError:
                    pass
                time.sleep(0.5)

    def __exit__(self, *_):
        self.file.unlink(missing_ok=True)


def sphere(n, seed=1):
    """Directions of a half ball around z, more of them near its top."""
    rnd = np.random.default_rng(seed)
    u, v = (np.arange(n) + rnd.uniform(0, 1, n)) / n, np.arange(n) * 0.6180339887 % 1
    r = np.sqrt(u)
    return np.stack([r * np.cos(2 * PI * v), r * np.sin(2 * PI * v), np.sqrt(1 - u)], 1)


def occlusion(tree, p, n, far=0.7, rays=56, floor=True, back=None):
    """How open every point is. `floor`: it stands on the ground. `back`: it stands in front of a wall whose face is at this y."""
    out = np.empty(len(p), f32)
    way = sphere(rays)
    hit = tree.tree.ray_cast
    for i in range(len(p)):
        z = n[i] / max(np.linalg.norm(n[i]), 1e-6)
        a = np.cross(z, (0.0, 1.0, 0.0) if abs(z[1]) < 0.8 else (1.0, 0.0, 0.0))
        a /= max(np.linalg.norm(a), 1e-6)
        b = np.cross(z, a)
        ds = way[:, :1] * a + way[:, 1:2] * b + way[:, 2:] * z
        o = p[i] + z * 0.006
        dark = 0.0
        for d in ds.tolist():
            t = hit(o, d, far)[3]
            t = far if t is None else t
            if floor and d[2] < -0.02:
                t = min(t, max(0.0, o[2]) / -d[2])
            if back is not None and d[1] > 0.02:
                t = min(t, max(0.0, back - o[1]) / d[1])
            dark += (1 - t / far) ** 1.4
        out[i] = 1 - dark / rays
    return np.clip(out, 0, 1)


def corner_normals(me, high=None, sharp=38, organic=False):
    """Normals per corner: smooth where the stone is, broken where an edge is. Gives (corner -> normal)."""
    p, t = coords(me), triangles(me)
    e1, e2 = p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]
    fn = np.cross(e1, e2)
    big = np.linalg.norm(fn, axis=1, keepdims=True)
    unit = fn / np.maximum(big, 1e-12)
    weight = np.sqrt(np.maximum(big, 1e-12))
    order = np.argsort(t.ravel(), kind='stable')
    first = np.searchsorted(t.ravel()[order], np.arange(len(p) + 1))
    faces = order // 3
    out = np.empty((len(t) * 3, 3), f32)
    lim = math.cos(math.radians(62 if organic else sharp))
    for v in range(len(p)):
        f = faces[first[v]:first[v + 1]]
        if not len(f):
            continue
        c = unit[f] @ unit[f].T
        w = (c > lim) * weight[f].T
        q = w @ unit[f]
        out[order[first[v]:first[v + 1]]] = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
    if high is not None:
        # The skin before it was thinned out knows better, as long as the two do not contradict each other.
        find = high.tree.find_nearest
        hn = np.zeros((len(p), 3), f32)
        for i, q in enumerate(p.tolist()):
            r = find(q)
            if r[0] is not None:
                hn[i] = r[1]
        h = hn[t.ravel()]
        same = np.sum(h * np.repeat(unit, 3, 0), 1)
        k = step(0.72, 0.9, same)[:, None] * (0.75 if organic else 0.5)
        out = out * (1 - k) + h * k
        out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    return t, out


class Model:
    """`tris` are the triangles of its levels of detail, `side` the size of its picture (0: none, all is told by its corners)."""

    def __init__(self, name, bodies, tris=(9000, 2200, 450), side=1024, tall=1, floor=True, back=None, far=0.7, reach=0.03, keep=None):
        self.name, self.bodies, self.tris, self.side, self.tall = name, bodies, tris, side, tall
        self.floor, self.back, self.far, self.reach, self.keep = floor, back, far, reach, keep


def lods(model):
    """The thin meshes of a model, one list for each level: [(mesh, material, organic)]."""
    sizes = [area(b.mesh) * b.weight for b in model.bodies]
    out = []
    for i, want in enumerate(model.tris):
        level = []
        for b, s in zip(model.bodies, sizes):
            n = max(16, want * s / sum(sizes))
            level.append((thinned(b.level(i), n, b.behind), b.mat, b.organic))
        out.append(level)
    return out


def joined(name, level):
    me = bpy.data.meshes.new(name)
    ps, ts, ms, n = [], [], [], 0
    for q, mat, _ in level:
        p, t = coords(q), triangles(q)
        ps.append(p)
        ts.append(t + n)
        ms.append(np.full(len(t), mat, np.int32))
        n += len(p)
    p, t, m = np.concatenate(ps), np.concatenate(ts), np.concatenate(ms)
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', p.ravel())
    me.loops.add(len(t) * 3)
    me.loops.foreach_set('vertex_index', t.ravel().astype(np.int32))
    me.polygons.add(len(t))
    me.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    return me, m


def emission(kind):
    """Shows what is to be baked as light."""
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, e, c = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeCombineColor'))
    for i, name in ((1, 'wear'), (2, 'dirt')):
        a = t.nodes.new('ShaderNodeAttribute')
        a.attribute_name = name
        t.links.new(a.outputs['Fac'], c.inputs[i])
    ao = t.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 12
    ao.inputs['Distance'].default_value = 0.35
    t.links.new(ao.outputs['AO'], c.inputs[0])
    t.links.new(c.outputs[0], e.inputs[0])
    t.links.new(e.outputs[0], out.inputs[0])
    return m


def unwrapped(ob, side):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=3.0 / side, area_weight=0.3, correct_aspect=False, scale_to_bounds=False, margin_method='FRACTION')
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(model, low, folder):
    """Two pictures of what the thin mesh has lost."""
    s = bpy.context.scene
    w, h = model.side, model.side * model.tall
    high = []
    glow = emission('told')
    for b in model.bodies:
        me = b.mesh
        me.materials.clear()
        me.materials.append(glow)
        high.append(link('high', me))
    unwrapped(low, model.side)
    s.render.engine = 'CYCLES'
    s.cycles.use_denoising = False
    s.render.bake.margin = 8
    s.render.bake.margin_type = 'EXTEND'
    s.render.bake.use_selected_to_active = True
    s.render.bake.cage_extrusion = model.reach
    s.render.bake.max_ray_distance = model.reach * 2.2
    s.render.bake.normal_space = 'OBJECT'
    # What the game calls y is up.
    s.render.bake.normal_r, s.render.bake.normal_g, s.render.bake.normal_b = 'POS_X', 'POS_Z', 'NEG_Y'
    mat = bpy.data.materials.new('target')
    mat.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(mat)
    for kind, suffix, samples in (('NORMAL', 'n', 4), ('EMIT', 'o', 24)):
        img = bpy.data.images.new(f'{model.name}-{suffix}', w, h, alpha=False, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        mat.node_tree.nodes.active = node
        bpy.ops.object.select_all(action='DESELECT')
        for q in high:
            q.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        s.cycles.samples = samples
        bpy.ops.object.bake(type=kind)
        px = np.empty(w * h * 4, f32)
        img.pixels.foreach_get(px)
        np.save(folder / f'{model.name}-{suffix}.npy', (np.clip(px.reshape(h, w, 4)[::-1, :, :3], 0, 1) * 65535).astype(np.uint16))
        bpy.data.images.remove(img)
    for q in high:
        bpy.data.objects.remove(q)


def make(model, folder):
    """Everything about one model, written down as numbers. kits_pack.py makes files for the game out of them."""
    folder = pathlib.Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    start = time.time()
    levels = lods(model)
    # The first level gets its normals from the picture, if it has one.
    skins = [[None if i == 0 and model.side else Skin(b.level(i)) for b in model.bodies] for i in range(2)]
    data = {'mats': np.array(sorted({b.mat for b in model.bodies})), 'side': np.array([model.side, model.side * model.tall if model.side else 0])}
    for n, level in enumerate(levels):
        me, mats = joined(f'{model.name}{n}', level)
        ts, ns, at = [], [], 0
        whole = Tree([m for m, _, _ in level])
        for (q, _, organic), skin in zip(level, skins[min(n, 1)]):
            t, c = corner_normals(q, skin if n < 2 else None, organic=organic)
            ts.append(t + at)
            ns.append(c)
            at += len(q.vertices)
        t, c = np.concatenate(ts), np.concatenate(ns)
        p = coords(me)
        # Occlusion belongs to a point, and looks along the middle of its faces.
        mean = np.zeros((len(p), 3), f32)
        np.add.at(mean, t.ravel(), c)
        dark = occlusion(whole, p, mean, model.far, floor=model.floor, back=model.back)
        if n:
            # A corner that sticks in another piece must not darken half the shaft.
            dark = np.maximum(dark, 0.30 + 0.12 * n)
        worn = np.zeros(len(p), f32)
        at = 0
        for (q, _, _), b in zip(level, model.bodies):
            m = len(q.vertices)
            v = np.empty(len(b.mesh.vertices), f32)
            b.mesh.attributes['wear'].data.foreach_get('value', v)
            worn[at:at + m] = nearest(coords(b.mesh), v, coords(q))
            at += m
        uv = np.full((len(t) * 3, 2), -1.0, f32)
        if n == 0 and model.side:
            ob = link(model.name, me)
            with Turn(folder):
                bake(model, ob, folder)
            q = np.empty(len(me.loops) * 2, f32)
            me.uv_layers[0].data.foreach_get('uv', q)
            uv = q.reshape(-1, 2)
            bpy.data.objects.remove(ob)
        data.update({f'p{n}': p, f't{n}': t, f'n{n}': c, f'uv{n}': uv, f'm{n}': mats, f'o{n}': dark, f'w{n}': worn})
    np.savez_compressed(folder / f'{model.name}.npz', **data)
    lo, hi = data['p0'].min(0), data['p0'].max(0)
    print(f"MADE {model.name:<16} tris {[len(data[f't{n}']) for n in range(len(levels))]} size {np.round(hi - lo, 2).tolist()} foot {lo[2]:.3f} occ {data['o0'].min():.2f}..{data['o0'].max():.2f} {time.time() - start:.0f}s", flush=True)


def nearest(p, v, q, cell=0.05):
    """The value of the nearest of the points p, for every point of q."""
    lo = p.min(0) - cell
    key = lambda a: np.floor((a - lo) / cell).astype(np.int64)
    n = key(p).max(0) + 3
    flat = lambda k: (k[:, 0] * n[1] + k[:, 1]) * n[2] + k[:, 2]
    kp = flat(key(p))
    order = np.argsort(kp, kind='stable')
    kp = kp[order]
    out = np.zeros(len(q), f32)
    far = np.full(len(q), 9.0, f32)
    kq = key(q)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                k = np.clip(kq + (a, b, c), 0, n - 1)
                f = flat(k)
                i0, i1 = np.searchsorted(kp, f, 'left'), np.searchsorted(kp, f, 'right')
                for i in np.nonzero(i1 > i0)[0]:
                    s = order[i0[i]:i1[i]]
                    d = np.sum((p[s] - q[i]) ** 2, 1)
                    j = int(np.argmin(d))
                    if d[j] < far[i]:
                        far[i], out[i] = d[j], v[s[j]]
    return out


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'GPU'
    return s


def put(x=0.0, y=0.0, z=0.0, turn=0.0, size=1.0, tilt=(0, 0)):
    m = Matrix.Translation((x, y, z)) @ euler(tilt[0], tilt[1], turn)
    return m @ (Matrix.Diagonal((*size, 1)) if isinstance(size, tuple) else Matrix.Scale(size, 4))


def polar(c, at=(0, 0)):
    x, y = c.x - at[0], c.y - at[1]
    return np.sqrt(x * x + y * y), np.arctan2(y, x)


def ngon(a, n, soft=0.0):
    """How far the side of a regular shape is from its middle at an angle, when its corners are at 1."""
    s = 2 * PI / n
    q = np.cos(PI / n) / np.cos(np.mod(a, s) - s / 2)
    return q * (1 - soft) + soft


def turned(c, line, at=(0, 0), shape=None, scale=1.0):
    """A profile that goes round: pairs of height and radius from below to above. `shape` changes the radius with the angle."""
    zs, rs = np.array([p[0] for p in line], f32), np.array([p[1] for p in line], f32)
    r, a = polar(c, at)
    if shape is not None:
        r = r / shape(a)
    # Distance to the line in the half plane, segment by segment.
    d = np.full(c.x.shape, 9.0, f32)
    lo, hi = zs[0], zs[-1]
    for (z0, r0), (z1, r1) in zip(zip(zs, rs), zip(zs[1:], rs[1:])):
        ez, er = z1 - z0, r1 - r0
        t = np.clip(((c.z - z0) * ez + (r - r0) * er) / max(ez * ez + er * er, 1e-12), 0, 1)
        d = np.minimum(d, (c.z - z0 - ez * t) ** 2 + (r - r0 - er * t) ** 2)
    d = np.sqrt(d)
    want = np.interp(c.z, zs, rs)
    inside = (r < want) & (c.z > lo) & (c.z < hi)
    # The faces above and below.
    d = np.minimum(d, np.where(r < rs[0], np.abs(c.z - lo), 9))
    d = np.minimum(d, np.where(r < rs[-1], np.abs(c.z - hi), 9))
    return np.where(inside, -d, d).astype(f32) * scale


def bead(z, r, fat, n=5):
    """Points of a roll that stands out."""
    return [(z + fat * (1 - math.cos(t * PI / n)), r + fat * math.sin(t * PI / n)) for t in range(n + 1)]


def attic(z, r, wide, high):
    """The foot of a column: a roll, a hollow, a smaller roll."""
    k = high / 0.36
    out = [(z, r + wide)]
    out += bead(z + 0.005 * k, r + wide - 0.055 * k, 0.062 * k)
    z1 = z + 0.140 * k
    out += [(z1, r + wide - 0.075 * k), (z1 + 0.03 * k, r + wide * 0.42), (z1 + 0.075 * k, r + wide * 0.34), (z1 + 0.09 * k, r + wide * 0.46)]
    out += bead(z1 + 0.095 * k, r + wide * 0.42, 0.030 * k)
    out += [(z1 + 0.175 * k, r + wide * 0.25), (z + high, r)]
    return out


def volute(c, a0, z, r, size, at=(0, 0)):
    """A scroll under the corner of an abacus."""
    m = Matrix.Rotation(a0, 4, 'Z')
    p = m @ Vector((r, 0, 0))
    x, y, zz = c.local((p.x + at[0], p.y + at[1], z), m)
    q, a = np.sqrt(x * x + zz * zz), np.arctan2(zz, x)
    turn = np.mod(np.log(np.maximum(q, 1e-4) / size) / 0.26 - a / (2 * PI) + 0.5, 1) - 0.5
    d = np.maximum(q - size, np.abs(y) - size * 0.52)
    return np.maximum(d, -(np.maximum(np.abs(turn) - 0.13, -(d + size * 0.17)))).astype(f32)


def lancet(x, z, a, z0, h):
    """How far it is to the edge of an opening with a pointed head: half its width, the height where the arch begins, and how high it rises."""
    r = (a * a + h * h) / (2 * a)
    x = np.abs(x)
    return np.where(z > z0, np.sqrt((x + r - a) ** 2 + np.maximum(z - z0, 0) ** 2) - r, x - a).astype(f32)


def spokes(x, z, a, z0, h, every=0.32):
    """Joints between the stones of such an arch: 0 where one is."""
    r = (a * a + h * h) / (2 * a)
    t = np.arctan2(np.maximum(z - z0, 0), np.abs(x) + r - a) * r
    n = max(2, round(math.atan2(h, r - a) * r / every))
    e = math.atan2(h, r - a) * r / n
    return (np.abs(np.mod(t / e + 0.5, 1) - 0.5) * e + 9.0 * (z < z0 - 0.02)).astype(f32)


def folds(seed, waves=9, deep=0.02, drift=0.6):
    """Cloth carved in stone: round ridges, sharp valleys, none like the other."""
    rnd = np.random.default_rng(seed)
    of = [(waves * k, rnd.uniform(0, 6.28), rnd.uniform(-1, 1) * drift, w) for k, w in ((0.5, 0.55), (1.0, 1.0), (1.7, 0.45))]
    w = sum(o[3] for o in of)

    def f(a, z):
        out = 0
        for n, p, k, u in of:
            out = out + u * np.sqrt(np.abs(np.sin(a * round(n) / 2 + p + k * z + 0.35 * np.sin(a * 2 + p * 2))) + 0.004)
        return deep * (out / w - 0.62)
    return f


def joint(c, f, wide=0.005, deep=0.02):
    """A line cut into the skin wherever f is near 0."""
    c.ages()
    c.d = np.maximum(c.d, -np.maximum(np.abs(f) - wide, -(c.d + deep)))
    return c
