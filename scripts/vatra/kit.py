"""What all pictures of VATRA share: starting Cycles, simple shapes from bmesh, and materials. Run inside Blender 5."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

AMBER = (1.0, 0.36, 0.06)


def fresh(samples=96, size=(1920, 1080), clear=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'GPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPTIX'
    s.cycles.max_bounces = 6
    s.cycles.transparent_max_bounces = 16
    s.render.resolution_x, s.render.resolution_y = size
    s.render.film_transparent = clear
    # Keeps embers orange. AgX turns them into salmon.
    s.view_settings.view_transform = 'Filmic'
    s.view_settings.look = 'Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA' if clear else 'RGB'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.016, 0.022, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
    return s


def put(bm, name, mat=None, smooth=False, at=None, parent=None):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    if at is not None:
        ob.matrix_world = at if isinstance(at, Matrix) else Matrix.Translation(at)
    bpy.context.scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def plate(points, y0, y1, holes=()):
    """A flat shape in x and z, as thick as from y0 to y1 (the viewer is at -y)."""
    bm = bmesh.new()
    rings = [points, *holes]
    edges = []
    for ring in rings:
        vs = [bm.verts.new((x, y0, z)) for x, z in ring]
        edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    if holes:
        bmesh.ops.triangle_fill(bm, use_beauty=True, edges=edges)
        # Only what lies inside of the outline and outside of the holes.
        bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges)
    else:
        bm.faces.new(list(bm.verts))
    ex = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    bmesh.ops.translate(bm, vec=(0, y1 - y0, 0), verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)])
    return bm


def bevel(ob, width, segments=3, angle=30):
    m = ob.modifiers.new('bevel', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = width, segments, 'ANGLE', math.radians(angle)
    m.harden_normals = False
    ob.data.shade_smooth()
    n = ob.modifiers.new('normals', 'WEIGHTED_NORMAL')
    n.keep_sharp = True
    return ob


def cut(ob, tool, solver='EXACT'):
    m = ob.modifiers.new('cut', 'BOOLEAN')
    m.operation, m.object, m.solver = 'DIFFERENCE', tool, solver
    tool.hide_render = True
    tool.hide_viewport = False
    tool.display_type = 'WIRE'
    return ob


def box(x0, x1, y0, y1, z0, z1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    bmesh.ops.translate(bm, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=bm.verts)
    return bm


class Nodes:
    """Short words for building a material."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.bsdf = next(n for n in self.t.nodes if n.type == 'BSDF_PRINCIPLED')
        self.out = next(n for n in self.t.nodes if n.type == 'OUTPUT_MATERIAL')

    def add(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.link(v, n.inputs[k])
        return n

    def link(self, v, socket):
        if hasattr(v, 'outputs'):
            v = v.outputs[0]
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, socket)
        else:
            socket.default_value = v

    def set(self, **kw):
        names = {'color': 'Base Color', 'metal': 'Metallic', 'rough': 'Roughness', 'normal': 'Normal', 'glow': 'Emission Color', 'power': 'Emission Strength', 'clear': 'Transmission Weight', 'ior': 'IOR', 'alpha': 'Alpha', 'sheen': 'Sheen Weight', 'spec': 'Specular IOR Level', 'sub': 'Subsurface Weight', 'coat': 'Coat Weight'}
        for k, v in kw.items():
            self.link(v, self.bsdf.inputs[names[k]])
        return self.mat

    def coords(self, kind='Object'):
        return self.add('ShaderNodeTexCoord').outputs[kind]

    def noise(self, scale, detail=4, rough=0.55, vector=None, distortion=0):
        n = self.add('ShaderNodeTexNoise', {'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': distortion})
        self.link(vector or self.coords(), n.inputs['Vector'])
        return n.outputs[0]

    def cells(self, scale, feature='F1', vector=None, metric='EUCLIDEAN'):
        n = self.add('ShaderNodeTexVoronoi', {'Scale': scale}, feature=feature)
        if feature != 'DISTANCE_TO_EDGE' and hasattr(n, 'distance'):
            n.distance = metric
        self.link(vector or self.coords(), n.inputs['Vector'])
        return n.outputs['Distance']

    def ramp(self, v, *stops, ease='LINEAR'):
        n = self.add('ShaderNodeValToRGB', {'Fac': v})
        n.color_ramp.interpolation = ease
        while len(n.color_ramp.elements) < len(stops):
            n.color_ramp.elements.new(0.5)
        for e, (at, c) in zip(n.color_ramp.elements, stops):
            e.position = at
            e.color = (c, c, c, 1) if isinstance(c, (int, float)) else (*c, 1)
        return n.outputs[0]

    def math(self, op, a, b=0.0, clamp=False):
        n = self.add('ShaderNodeMath', {0: a, 1: b}, operation=op)
        n.use_clamp = clamp
        return n.outputs[0]

    def mix(self, k, a, b, how='MIX'):
        n = self.add('ShaderNodeMix', data_type='RGBA', blend_type=how)
        col = lambda c: (*c, 1) if isinstance(c, tuple) and len(c) == 3 else c
        self.link(k, n.inputs[0])
        self.link(col(a), n.inputs[6])
        self.link(col(b), n.inputs[7])
        return n.outputs[2]

    def bump(self, height, strength=0.3, distance=0.02, normal=None):
        n = self.add('ShaderNodeBump', {'Height': height, 'Strength': strength, 'Distance': distance})
        if normal:
            self.link(normal, n.inputs['Normal'])
        return n.outputs[0]

    def edges(self, radius=0.02, samples=6):
        """1 on edges that a hand has worn, 0 on flat parts."""
        b = self.add('ShaderNodeBevel', {'Radius': radius}, samples=samples)
        g = self.add('ShaderNodeNewGeometry')
        d = self.add('ShaderNodeVectorMath', {0: b.outputs[0], 1: g.outputs['Normal']}, operation='DOT_PRODUCT')
        return self.ramp(d.outputs['Value'], (0.80, 1.0), (0.985, 0.0))

    def dirt(self, distance=0.3, samples=6):
        a = self.add('ShaderNodeAmbientOcclusion', {'Distance': distance}, samples=samples)
        return a.outputs['AO']


def iron(name='iron', tone=0.022, rust=0.5, scale=1.0, wear=0.02):
    n = Nodes(name)
    big, fine = n.noise(1.6 * scale, 6), n.noise(34 * scale, 5, 0.65)
    pits = n.cells(9 * scale, 'SMOOTH_F1')
    worn = n.math('MULTIPLY', n.edges(wear), n.ramp(n.noise(7 * scale, 5), (0.35, 0.15), (0.65, 1.0)))
    red = n.math('MULTIPLY', n.ramp(n.noise(3.1 * scale, 8, 0.7), (0.52, 0.0), (0.72, 1.0)), rust)
    c = n.mix(big, (tone * 0.7, tone * 0.72, tone * 0.76), (tone * 1.7, tone * 1.7, tone * 1.72))
    c = n.mix(red, c, (0.052, 0.022, 0.010))
    c = n.mix(worn, c, (0.20, 0.19, 0.185))
    r = n.ramp(fine, (0.3, 0.42), (0.7, 0.62))
    r = n.mix(worn, r, (0.32, 0.32, 0.32))
    h = n.math('ADD', n.math('MULTIPLY', pits, 0.6), n.math('MULTIPLY', fine, 0.4))
    return n.set(color=c, metal=0.9, rough=r, normal=n.bump(h, 0.42, 0.05 / scale))


def brass(name='brass', scale=1.0, tone=1.0):
    n = Nodes(name)
    d = n.ramp(n.noise(6 * scale, 6, 0.65), (0.36, 0.0), (0.68, 1.0))
    c = n.mix(d, (0.15 * tone, 0.085 * tone, 0.03 * tone), (0.56 * tone, 0.36 * tone, 0.14 * tone))
    r = n.ramp(n.noise(26 * scale, 3), (0.3, 0.26), (0.7, 0.42))
    return n.set(color=c, metal=1.0, rough=r, normal=n.bump(n.noise(60 * scale, 2), 0.06, 0.01))


def glow(name, colour=AMBER, power=8.0):
    n = Nodes(name)
    return n.set(color=(0, 0, 0, 1), glow=(*colour, 1), power=power, rough=1.0)


def lamp(kind, at, to, power, colour=(1, 1, 1), size=1.0, size_y=None, spread=None):
    d = bpy.data.lights.new('lamp', kind)
    d.energy, d.color = power, colour
    if kind == 'AREA':
        d.size = size
        if size_y:
            d.shape, d.size_y = 'RECTANGLE', size_y
        if spread:
            d.spread = math.radians(spread)
    elif kind in ('POINT', 'SPOT'):
        d.shadow_soft_size = size
    ob = bpy.data.objects.new('lamp', d)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def camera(at, to, lens=50, ortho=None, shift=(0, 0), dof=None):
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    c.shift_x, c.shift_y = shift
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho
    if dof:
        c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, dof[0], dof[1]
    ob = bpy.data.objects.new('cam', c)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.camera = ob
    return ob


def render(path):
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def halo(threshold=1.0, strength=0.6, size=0.7):
    """Light that spills over in the lens. Blender 5 keeps the compositor in a node group."""
    s = bpy.context.scene
    g = bpy.data.node_groups.new('comp', 'CompositorNodeTree')
    s.compositing_node_group = g
    g.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    r = g.nodes.new('CompositorNodeRLayers')
    b = g.nodes.new('CompositorNodeGlare')
    for key, v in (('Type', 'Bloom'), ('Threshold', threshold), ('Strength', strength), ('Size', size), ('Quality', 'High')):
        if key in b.inputs:
            b.inputs[key].default_value = v
    o = g.nodes.new('NodeGroupOutput')
    g.links.new(r.outputs['Image'], b.inputs['Image'])
    g.links.new(b.outputs['Image'], o.inputs[0])
    s.render.use_compositing = True
