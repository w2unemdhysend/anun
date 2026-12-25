"""Modelling side of the avatar frames. Runs inside Blender: make.py starts it.

Everything is measured in hundredths of the avatar: it spans -50..50, x to the right, y up, z towards the viewer, and its
picture lies at z = 0. The camera looks straight down z and sees -80..80. Nothing is lit here: every group of objects is
written out as normals, ids, depth and contact, and paint.py draws it.
"""
import json
import math
from pathlib import Path

import bpy
import numpy as np

ROOM = 160
PIXELS = 1280
TAU = math.tau


def vec(*v):
    return np.array(v, dtype=float)


def unit(v):
    v = np.asarray(v, dtype=float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def lerp(a, b, t):
    return a + (b - a) * t


def ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def turned(points, x=0, y=0, z=0):
    """Turns points around the origin: first about x, then y, then z. Degrees."""
    p = np.asarray(points, dtype=float)
    for axis, a in (((1, 2), x), ((2, 0), y), ((0, 1), z)):
        if a:
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            i, j = axis
            q = p.copy()
            q[..., i] = p[..., i] * c - p[..., j] * s
            q[..., j] = p[..., i] * s + p[..., j] * c
            p = q
    return p


def spline(points, n=64, closed=False):
    """A smooth line through the given points (centripetal Catmull-Rom), n points evenly along its length."""
    p = np.asarray(points, dtype=float)
    if p.shape[1] == 2:
        p = np.c_[p, np.zeros(len(p))]
    if closed:
        p = np.vstack([p[-1], p, p[0], p[1]])
    else:
        p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1 : i + 3]
        t0 = 0.0
        t1 = t0 + max(1e-6, np.linalg.norm(b - a)) ** 0.5
        t2 = t1 + max(1e-6, np.linalg.norm(c - b)) ** 0.5
        t3 = t2 + max(1e-6, np.linalg.norm(d - c)) ** 0.5
        t = np.linspace(t1, t2, 24, endpoint=False)[:, None]
        a1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b
        a2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c
        a3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
        b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
        b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out = np.vstack([*out, p[-2]])
    return even(out, n, closed)


def even(p, n, closed=False):
    """The same line with n points at equal distances. A closed one does not repeat its first point."""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    at = np.linspace(0, d[-1], n, endpoint=not closed)
    return np.stack([np.interp(at, d, p[:, k]) for k in range(p.shape[1])], 1)


def rounded(corners, r, n=200, closed=True):
    """A polygon with rounded corners as an even line."""
    c = np.asarray(corners, dtype=float)
    out = []
    m = len(c)
    for i in range(m):
        if not closed and i in (0, m - 1):
            out.append(c[i][None])
            continue
        a, b, d = c[i - 1], c[i], c[(i + 1) % m]
        ra = min(r, np.linalg.norm(a - b) / 2, np.linalg.norm(d - b) / 2)
        p, q = b + unit(a - b) * ra, b + unit(d - b) * ra
        t = np.linspace(0, 1, 12)[:, None]
        out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    p = np.vstack(out + ([out[0][:1]] if closed else []))
    return even(p, n, closed)


def rim(out=0, r=8, n=240):
    """The edge of the avatar, moved outwards, clockwise from the top left. The cut corners stay cut."""
    o = out
    k = 0.414 * o
    return rounded([(-36 - k, 50 + o), (50 + o, 50 + o), (50 + o, -36 - k), (36 + k, -50 - o), (-50 - o, -50 - o), (-50 - o, 36 + k)], r, n)


def outward(p, closed=True):
    """Direction away from the avatar at each point of a line that runs clockwise."""
    t = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)
    t = unit(t[:, :2])
    return np.c_[-t[:, 1], t[:, 0]]


class Kit:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.objects = []
        self.group = 'main'
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s = self.scene = bpy.context.scene
        s.render.engine = 'CYCLES'
        s.cycles.device = 'CPU'
        s.cycles.samples = 1
        s.cycles.use_adaptive_sampling = False
        s.cycles.use_denoising = False
        s.cycles.pixel_filter_type = 'BOX'
        s.cycles.filter_width = 0.01
        s.cycles.max_bounces = 0
        s.render.threads_mode = 'FIXED'
        s.render.threads = 6
        s.render.film_transparent = True
        s.render.resolution_x = s.render.resolution_y = PIXELS
        s.render.resolution_percentage = 100
        s.world = bpy.data.worlds.new('w')
        cam = bpy.data.cameras.new('cam')
        cam.type = 'ORTHO'
        cam.ortho_scale = ROOM
        self.cam = cam
        o = bpy.data.objects.new('cam', cam)
        o.location = (0, 0, 500)
        s.collection.objects.link(o)
        s.camera = o
        layer = s.view_layers[0]
        for name in 'NDA':
            layer.aovs.add().name = name
        self.reach = 9
        self.material = self._material()

    def _material(self):
        m = bpy.data.materials.new('data')
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        add = nt.nodes.new
        link = nt.links.new
        geo, info, attr, ao = add('ShaderNodeNewGeometry'), add('ShaderNodeObjectInfo'), add('ShaderNodeAttribute'), add('ShaderNodeAmbientOcclusion')
        attr.attribute_name = 'uvw'
        ao.samples = 24
        ao.inputs['Distance'].default_value = self.reach
        split_a, split_p = add('ShaderNodeSeparateXYZ'), add('ShaderNodeSeparateXYZ')
        link(attr.outputs['Vector'], split_a.inputs[0])
        link(geo.outputs['Position'], split_p.inputs[0])
        d, a = add('ShaderNodeCombineXYZ'), add('ShaderNodeCombineXYZ')
        link(info.outputs['Object Index'], d.inputs[0])
        link(split_a.outputs[0], d.inputs[1])
        link(split_a.outputs[1], d.inputs[2])
        link(ao.outputs['AO'], a.inputs[0])
        link(split_p.outputs[2], a.inputs[1])
        link(geo.outputs['Backfacing'], a.inputs[2])
        for name, src in (('N', geo.outputs['Normal']), ('D', d.outputs[0]), ('A', a.outputs[0])):
            out = add('ShaderNodeOutputAOV')
            out.aov_name = name
            link(src, out.inputs['Color'])
        em = add('ShaderNodeEmission')
        link(em.outputs[0], add('ShaderNodeOutputMaterial').inputs[0])
        return m

    # ------------------------------------------------------------ objects

    def mesh(self, verts, faces, mat, uv=None, sharp=40, sub=0, bevel=0):
        """Adds a mesh to the current group. `uv` travels to the painter: u along, v across. `sharp`: edges steeper than this many degrees stay hard."""
        me = bpy.data.meshes.new(mat)
        me.from_pydata(np.asarray(verts, dtype=float).tolist(), [], [tuple(int(i) for i in f) for f in faces])
        me.validate()
        ob = bpy.data.objects.new(mat, me)
        self.scene.collection.objects.link(ob)
        if uv is not None and len(me.vertices) == len(uv):
            at = me.attributes.new('uvw', 'FLOAT_VECTOR', 'POINT')
            uv = np.asarray(uv, dtype=float)
            at.data.foreach_set('vector', np.c_[uv, np.zeros(len(uv))].ravel())
        return self.keep(ob, mat, sharp, sub, bevel)

    def keep(self, ob, mat, sharp=40, sub=0, bevel=0):
        if bevel:
            b = ob.modifiers.new('bevel', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit = bevel, 3, 'ANGLE', math.radians(35)
        if sub:
            b = ob.modifiers.new('sub', 'SUBSURF')
            b.levels = b.render_levels = sub
        me = ob.data
        if ob.type == 'MESH':
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            if sharp and not bevel:
                me.set_sharp_from_angle(angle=math.radians(sharp))
            me.materials.clear()
            me.materials.append(self.material)
        else:
            me.materials.append(self.material)
        ob.pass_index = len(self.objects) + 1
        self.objects.append({'id': ob.pass_index, 'mat': mat, 'group': self.group, 'ob': ob})
        return ob

    def last(self, move=(0, 0, 0), turn=(0, 0, 0), scale=1):
        """Places the newest object: scale, then turn (degrees, about x, y, z), then move."""
        ob = self.objects[-1]['ob']
        ob.rotation_mode = 'XYZ'
        ob.scale = (scale,) * 3 if np.isscalar(scale) else scale
        ob.rotation_euler = [math.radians(a) for a in turn]
        ob.location = move
        return ob

    def tube(self, path, radius, mat, sides=14, closed=False, flat=1.0, up=(0, 0, 1), tip=True):
        """A rod along a line. `radius` may change along it; `flat` squashes it along `up`."""
        p = np.asarray(path, dtype=float)
        if p.shape[1] == 2:
            p = np.c_[p, np.zeros(len(p))]
        n = len(p)
        r = np.broadcast_to(np.asarray(radius, dtype=float), (n,))
        t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else unit(np.gradient(p, axis=0))
        # A frame that does not spin: carried along from point to point.
        a = unit(np.cross(t[0], vec(*up)) if np.linalg.norm(np.cross(t[0], vec(*up))) > 1e-3 else np.cross(t[0], vec(1, 0, 0)))
        side = [a]
        for i in range(1, n):
            a = unit(a - t[i] * np.dot(a, t[i]))
            side.append(a)
        side = np.array(side)
        if closed:
            # Undo the leftover twist evenly.
            b0 = np.cross(t[0], side[0])
            e = side[-1] - t[0] * np.dot(side[-1], t[0])
            twist = math.atan2(np.dot(e, b0), np.dot(e, side[0]))
            w = -twist * np.arange(n) / n
            other = np.cross(t, side)
            side = side * np.cos(w)[:, None] + other * np.sin(w)[:, None]
        other = np.cross(t, side)
        ang = np.linspace(0, TAU, sides, endpoint=False)
        ring = p[:, None] + r[:, None, None] * (np.cos(ang)[None, :, None] * side[:, None] + flat * np.sin(ang)[None, :, None] * other[:, None])
        v = ring.reshape(-1, 3)
        uv = np.stack(np.meshgrid(np.linspace(0, 1, n), ang / TAU, indexing='ij'), -1).reshape(-1, 2)
        f = []
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            for k in range(sides):
                m = (k + 1) % sides
                f.append((i * sides + k, i * sides + m, j * sides + m, j * sides + k))
        if not closed and tip:
            for end, order in ((0, -1), (n - 1, 1)):
                c = len(v)
                v = np.vstack([v, p[end] + t[end] * r[end] * (0.5 if end else -0.5)])
                uv = np.vstack([uv, [end / (n - 1), 0]])
                f += [(end * sides + k, end * sides + (k + 1) % sides, c)[::order] for k in range(sides)]
        return self.mesh(v, f, mat, uv, sharp=0)

    def strap(self, path, width, mat, face=(0, 0, 1), cup=0.25, wave=0.0, waves=3, across=9, thick=0.0):
        """A leaf, petal or ribbon along a line. `face` is where its upper side looks (one or one per point), `cup` bends the edges up."""
        p = np.asarray(path, dtype=float)
        n = len(p)
        w = np.broadcast_to(np.asarray(width, dtype=float), (n,))
        t = unit(np.gradient(p, axis=0))
        up = np.broadcast_to(np.asarray(face, dtype=float), (n, 3))
        side = unit(np.cross(t, up))
        up = unit(np.cross(side, t))
        s = np.linspace(-1, 1, across)
        ruffle = wave * np.sin(np.linspace(0, waves * TAU, n))[:, None] * np.abs(s)[None] ** 1.5 * np.sign(s)[None]
        lift = (cup * s[None] ** 2 + ruffle) * w[:, None]
        v = (p[:, None] + (w[:, None] * s[None])[..., None] * side[:, None] + lift[..., None] * up[:, None]).reshape(-1, 3)
        uv = np.stack(np.meshgrid(np.linspace(0, 1, n), (s + 1) / 2, indexing='ij'), -1).reshape(-1, 2)
        f = [(i * across + k, i * across + k + 1, (i + 1) * across + k + 1, (i + 1) * across + k) for i in range(n - 1) for k in range(across - 1)]
        ob = self.mesh(v, f, mat, uv, sharp=0)
        if thick:
            b = ob.modifiers.new('thick', 'SOLIDIFY')
            b.thickness, b.offset = thick, 0
        return ob

    def lathe(self, profile, mat, sides=32, sharp=40):
        """Turned around y: profile is (radius, y) from bottom to top."""
        q = np.asarray(profile, dtype=float)
        n = len(q)
        a = np.linspace(0, TAU, sides, endpoint=False)
        v = np.stack([q[:, None, 0] * np.sin(a)[None], np.repeat(q[:, 1:2], sides, 1), q[:, None, 0] * np.cos(a)[None]], -1).reshape(-1, 3)
        uv = np.stack(np.meshgrid(np.linspace(0, 1, n), a / TAU, indexing='ij'), -1).reshape(-1, 2)
        f = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(n - 1) for k in range(sides)]
        if q[0, 0] > 1e-6:
            f.append(tuple(range(sides))[::-1])
        if q[-1, 0] > 1e-6:
            f.append(tuple((n - 1) * sides + k for k in range(sides)))
        return self.mesh(v, f, mat, uv, sharp=sharp)

    def ball(self, mat, r=1.0, at=(0, 0, 0), sides=28):
        """`r` may be one number or three."""
        a = np.linspace(-math.pi / 2, math.pi / 2, sides // 2 + 1)
        ob = self.lathe(np.c_[np.cos(a).round(6), np.sin(a)], mat, sides, sharp=0)
        ob.scale = (r,) * 3 if np.isscalar(r) else r
        ob.location = at
        return ob

    def plate(self, outlines, depth, mat, bevel=0.6, z=0.0, steps=4):
        """A flat shape with thickness and a rounded edge. Several outlines cut holes into each other. The shape keeps its size."""
        cu = bpy.data.curves.new(mat, 'CURVE')
        cu.dimensions = '2D'
        cu.fill_mode = 'BOTH'
        cu.extrude = max(0.01, depth / 2 - bevel)
        cu.bevel_depth, cu.bevel_resolution, cu.offset = bevel, steps, -bevel
        for i, o in enumerate(outlines):
            o = np.asarray(o, dtype=float)
            # Blender moves the edge by the direction it runs in: the body one way round, its holes the other.
            area = np.sum(o[:, 0] * np.roll(o[:, 1], -1) - o[:, 1] * np.roll(o[:, 0], -1))
            if (area > 0) == (i > 0):
                o = o[::-1]
            sp = cu.splines.new('POLY')
            sp.points.add(len(o) - 1)
            sp.points.foreach_set('co', np.c_[o[:, :2], np.zeros(len(o)), np.ones(len(o))].ravel())
            sp.use_cyclic_u = True
        ob = bpy.data.objects.new(mat, cu)
        self.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        new = bpy.data.objects.new(mat, me)
        new.location = (0, 0, z)
        self.scene.collection.objects.link(new)
        return self.keep(new, mat, sharp=50)

    def dome(self, outline, high, mat, power=2.2, rings=22, middle=None, lift=None, z=0.0):
        """A pillow over a flat outline that can be seen whole from its middle. `lift(x, y)` adds height. The painter gets x and y, a hundredth of a unit each."""
        o = np.asarray(outline, dtype=float)[:, :2]
        if np.sum(o[:, 0] * np.roll(o[:, 1], -1) - o[:, 1] * np.roll(o[:, 0], -1)) < 0:
            o = o[::-1]
        c = o.mean(0) if middle is None else np.asarray(middle, float)
        n = len(o)
        q = np.linspace(0, 1, rings + 1)[1:] ** 0.8
        flat = np.vstack([c[None], (c + (o - c)[None] * q[:, None, None]).reshape(-1, 2)])
        h = high * (1 - np.r_[0, np.repeat(q, n)] ** power) ** (1 / power)
        if lift:
            h = h + lift(flat[:, 0], flat[:, 1])
        f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        f += [(1 + n * j + i, 1 + n * (j + 1) + i, 1 + n * (j + 1) + (i + 1) % n, 1 + n * j + (i + 1) % n) for j in range(rings - 1) for i in range(n)]
        return self.mesh(np.c_[flat, h + z], f, mat, flat / 100, sharp=0)

    def blend(self, count, mat, voxel=0.7, smooth=6):
        """Melts the newest `count` objects into one body."""
        gone = [self.objects.pop() for _ in range(count)][::-1]
        verts, faces = [], []
        graph = bpy.context.evaluated_depsgraph_get()
        graph.update()
        for g in gone:
            e = g['ob'].evaluated_get(graph)
            me = e.to_mesh()
            m = np.array(g['ob'].matrix_world)
            co = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
            base = sum(len(v) for v in verts)
            flip = np.linalg.det(m[:3, :3]) < 0
            faces += [tuple(base + i for i in (reversed(p.vertices) if flip else p.vertices)) for p in me.polygons]
            verts.append(co)
            e.to_mesh_clear()
            bpy.data.objects.remove(g['ob'])
        ob = self.mesh(np.vstack(verts), faces, mat, sharp=0)
        r = ob.modifiers.new('melt', 'REMESH')
        r.mode, r.voxel_size, r.use_smooth_shade = 'VOXEL', voxel, True
        s = ob.modifiers.new('smooth', 'SMOOTH')
        s.factor, s.iterations = 0.5, smooth
        return ob

    def mirrored(self, since):
        """Adds the mirror image, left for right, of every object made after the first `since`."""
        for o in list(self.objects[since:]):
            ob = o['ob'].copy()
            self.scene.collection.objects.link(ob)
            bpy.context.view_layer.update()
            flip = np.diag([-1.0, 1, 1, 1])
            import mathutils

            ob.matrix_world = mathutils.Matrix(flip.tolist()) @ o['ob'].matrix_world
            ob.pass_index = len(self.objects) + 1
            self.objects.append({'id': ob.pass_index, 'mat': o['mat'], 'group': o['group'], 'ob': ob})

    # ------------------------------------------------------------ output

    def render(self, only=None):
        """One file of data for each group."""
        import OpenImageIO as oiio

        s = self.scene
        im = s.render.image_settings
        im.media_type = 'MULTI_LAYER_IMAGE'
        im.file_format = 'OPEN_EXR_MULTILAYER'
        im.color_depth, im.exr_codec = '32', 'ZIP'
        for g in dict.fromkeys(o['group'] for o in self.objects):
            if only and g not in only:
                continue
            for o in self.objects:
                o['ob'].hide_render = o['group'] != g
            path = str(self.folder / f'{g}.exr')
            s.render.filepath = path
            bpy.ops.render.render(write_still=True)
            found = {}
            head = oiio.ImageBuf(path)
            for part in range(head.nsubimages):
                img = oiio.ImageBuf(path, part, 0)
                a = img.get_pixels(oiio.FLOAT)
                for i, n in enumerate(img.spec().channelnames):
                    found['.'.join(n.split('.')[-2:])] = a[..., i]
                img.clear()
            head.clear()
            axes = 'XYZ' if 'N.X' in found else 'RGB'
            N, D, A = (np.stack([found[f'{k}.{c}'] for c in axes], -1) for k in 'NDA')
            np.savez_compressed(self.folder / f'{g}.npz', n=N.astype(np.float16), id=np.round(D[..., 0]).astype(np.int16), uv=D[..., 1:].astype(np.float16), ao=A[..., 0].astype(np.float16), z=A[..., 1].astype(np.float32), back=A[..., 2] > 0.5)
            Path(path).unlink()
        (self.folder / 'objects.json').write_text(json.dumps([{k: o[k] for k in ('id', 'mat', 'group')} for o in self.objects]))
