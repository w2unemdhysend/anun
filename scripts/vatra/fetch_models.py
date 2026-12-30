"""Turns fetched scans into light models for the game. Blender 5.3:
blender -b --factory-startup --disable-autoexec -P scripts/vatra/fetch_models.py -- RAW OUT FAMILY [FAMILY ...]
Every scan becomes three meshes, lod0 to lod2, standing on y = 0, front to +z, in metres. All models of a family share one picture, and each
of the three meshes has a place of its own in it. What the scan knew is baked into that picture: colour, normals in the space of the model
(so there are no tangents and no seams, and a mesh of 300 triangles is lit like one of 100000), occlusion, roughness and metal.
OUT gets <id>.glb and raw .npy pictures; fetch_pack.py makes WebP of them."""
import json
import math
import pathlib
import re
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# fetch_models.json, id: source, and what to do with it. tris: triangles of the three meshes. dense: how much of the picture it gets for each metre,
# against the others. front: turn so that an open sheet of rock looks at us. cut: which part of its width. parts: which of its objects. big: metres of
# its largest side. far: how far from the light mesh the scan may be.
FAMILIES = {k: (v['size'], v['models']) for k, v in json.loads(pathlib.Path(__file__).with_name('fetch_models.json').read_text(encoding='utf-8')).items()}

args = sys.argv[sys.argv.index('--') + 1:]
RAW, OUT = pathlib.Path(args[0]), pathlib.Path(args[1])
OUT.mkdir(parents=True, exist_ok=True)


def only(*objects):
    # Whatever was taken out a moment ago is still in this list, as nothing.
    for o in filter(None, list(bpy.context.view_layer.objects)):
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def brought(src):
    """All meshes of a scan, with the materials they came with."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(RAW / 'polyhaven' / src / f'{src}.gltf'))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes:
        m = o.matrix_world.copy()
        o.parent = None
        o.data = o.data.copy()
        o.data.transform(m)
        o.matrix_world = Matrix()
    for o in new:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    return meshes


def box(me):
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    return co.min(0), co.max(0)


def gather(name, plan):
    """One mesh that holds what is wanted of a scan, turned, cut and set down."""
    meshes = brought(plan['src'])
    want = [o for o in meshes if re.search(plan.get('parts', '.'), o.name.replace('_LOD0', ''))]
    for o in meshes:
        if o not in want:
            bpy.data.objects.remove(o)
    only(*want)
    if len(want) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    # Glass and flames are drawn by the game.
    drop = [i for i, m in enumerate(o.data.materials) if m and re.search('glass|flame', m.name)]
    if drop:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in drop], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    me = o.data
    if plan.get('front'):
        n = np.empty(len(me.polygons) * 3, np.float32)
        a = np.empty(len(me.polygons), np.float32)
        me.polygons.foreach_get('normal', n)
        me.polygons.foreach_get('area', a)
        way = (n.reshape(-1, 3) * a[:, None]).sum(0)
        me.transform(Matrix.Rotation(-math.pi / 2 - math.atan2(way[1], way[0]), 4, 'Z'))
    if 'cut' in plan:
        low, high = box(me)
        bm = bmesh.new()
        bm.from_mesh(me)
        for k, side in zip(plan['cut'], (-1, 1)):
            if 0 < k < 1:
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(low[0] + (high[0] - low[0]) * k, 0, 0), plane_no=(side, 0, 0), clear_outer=True)
        bm.to_mesh(me)
        bm.free()
    low, high = box(me)
    size = high - low
    k = plan['big'] / float(size.max()) if 'big' in plan else 1
    me.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, -low[2])))
    me.update()
    return o


def crumbs(bm):
    """Takes away what a scan leaves floating around: pieces of less than a thousandth of the whole."""
    whole, seen, small = sum(f.calc_area() for f in bm.faces), set(), []
    for first in bm.faces:
        if first in seen:
            continue
        piece, queue = [], [first]
        seen.add(first)
        while queue:
            f = queue.pop()
            piece.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g)
                        queue.append(g)
        if sum(f.calc_area() for f in piece) < whole * 0.001:
            small += piece
    bmesh.ops.delete(bm, geom=small, context='FACES')


def thin(o, name, tris):
    """A copy with so many triangles."""
    low = o.copy()
    low.data = o.data.copy()
    low.name = low.data.name = name
    bpy.context.collection.objects.link(low)
    low.data.materials.clear()
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 2e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    crumbs(bm)
    bm.to_mesh(low.data)
    bm.free()
    only(low)
    for _ in range(4):
        now = len(low.data.polygons)
        if now <= tris * 1.03:
            break
        m = low.modifiers.new('thin', 'DECIMATE')
        m.ratio = tris / now
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='thin')
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(low.data)
    bm.free()
    for uv in list(low.data.uv_layers):
        low.data.uv_layers.remove(uv)
    for a in [a.name for a in low.data.attributes if a.name not in ('position', '.edge_verts', '.corner_vert', '.corner_edge', 'sharp_face', 'material_index') and not a.is_internal and not a.is_required]:
        low.data.attributes.remove(low.data.attributes[a])
    low.data.shade_smooth()
    return low


def charts(low, least):
    """Which piece of the skin every triangle belongs to: pieces that look one way, and none smaller than a part `least` of the whole."""
    flat = low.copy()
    flat.data = low.data.copy()
    bpy.context.collection.objects.link(flat)
    only(flat)
    m = flat.modifiers.new('iron', 'SMOOTH')
    m.factor, m.iterations = 0.5, 8
    bpy.ops.object.modifier_apply(modifier='iron')
    count = len(low.data.polygons)
    n, area = np.empty(count * 3, np.float32), np.empty(count, np.float32)
    flat.data.polygons.foreach_get('normal', n)
    low.data.polygons.foreach_get('area', area)
    bpy.data.objects.remove(flat)
    n = n.reshape(-1, 3)
    bm = bmesh.new()
    bm.from_mesh(low.data)
    pairs = np.array([[f.index for f in e.link_faces] for e in bm.edges if len(e.link_faces) == 2], np.int64).reshape(-1, 2)
    wide = np.array([e.calc_length() for e in bm.edges if len(e.link_faces) == 2], np.float32)
    bm.free()
    # The way a triangle looks is the way its surroundings look.
    for _ in range(10):
        more = n * area[:, None]
        soft = more * 1.0
        np.add.at(soft, pairs[:, 0], more[pairs[:, 1]])
        np.add.at(soft, pairs[:, 1], more[pairs[:, 0]])
        n = soft / np.maximum(np.linalg.norm(soft, axis=1, keepdims=True), 1e-12)
    # Ways that are far from each other, then the usual moving of centres.
    ways = [n[int(area.argmax())]]
    while len(ways) < 14:
        near = (n @ np.array(ways).T).max(1)
        k = int((np.where(near < 0.62, 1 - near, 0) * area).argmax())
        if near[k] >= 0.62:
            break
        ways.append(n[k])
    ways = np.array(ways)
    for _ in range(12):
        mine = (n @ ways.T).argmax(1)
        for i in range(len(ways)):
            v = (n[mine == i] * area[mine == i, None]).sum(0)
            if np.linalg.norm(v) > 0:
                ways[i] = v / np.linalg.norm(v)
    mine = (n @ ways.T).argmax(1)
    # Pieces that hang together; small ones join the neighbour they share most with.
    piece = np.arange(count)
    while True:
        same = mine[pairs[:, 0]] == mine[pairs[:, 1]]
        low_, high_ = np.minimum(piece[pairs[same, 0]], piece[pairs[same, 1]]), np.maximum(piece[pairs[same, 0]], piece[pairs[same, 1]])
        if (low_ == high_).all():
            break
        to = np.arange(count)
        np.minimum.at(to, high_, low_)
        while (to[to] != to).any():
            to = to[to]
        piece = to[piece]
    least *= area.sum()
    alone = set()
    while True:
        size = np.bincount(piece, area, count)
        small = [p for p in np.unique(piece) if size[p] < least and p not in alone]
        if not small:
            return piece
        p = min(small, key=lambda q: size[q])
        a, b = piece[pairs[:, 0]], piece[pairs[:, 1]]
        edge = (a == p) ^ (b == p)
        if edge.any():
            piece[piece == p] = np.bincount(np.where(a[edge] == p, b[edge], a[edge]), wide[edge]).argmax()
        else:
            alone.add(p)


def unfold(low, dense, least):
    piece = charts(low, least)
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bm.faces.ensure_lookup_table()
    for e in bm.edges:
        e.seam = len(e.link_faces) != 2 or bool(piece[e.link_faces[0].index] != piece[e.link_faces[1].index])
    bm.to_mesh(low.data)
    bm.free()
    low.data.uv_layers.new(name='UVMap')
    only(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, correct_aspect=False, margin=0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(low.data.loops) * 2, np.float32)
    low.data.uv_layers.active.data.foreach_get('uv', uv)
    # As large in the picture as on the mesh.
    uv = uv.reshape(-1, 3, 2)
    a, b, c = uv[:, 0], uv[:, 1], uv[:, 2]
    flat_area = np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])).sum() / 2
    area = sum(p.area for p in low.data.polygons)
    uv *= dense * math.sqrt(area / max(flat_area, 1e-12))
    low.data.uv_layers.active.data.foreach_set('uv', uv.reshape(-1))
    return len(np.unique(piece))


def lay_out(lows, size):
    only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=5 / size, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def gap(high, low, most):
    """How far the light mesh strays from the scan: `most` per cent of it lies closer."""
    tree = BVHTree.FromObject(low, bpy.context.evaluated_depsgraph_get())
    corners = high.data.vertices
    far = [tree.find_nearest(corners[i].co)[3] or 0 for i in range(0, len(corners), max(1, len(corners) // 6000))]
    return float(np.percentile(far, most))


def glow(high):
    """Materials that give out what is baked: the colour, or occlusion, roughness and metal."""
    for slot in high.material_slots:
        m = slot.material
        if not m or 'plug' in m:
            continue
        m['plug'] = 1
        nodes, links = m.node_tree.nodes, m.node_tree.links
        end = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
        body = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
        light = nodes.new('ShaderNodeEmission')
        light.name = 'OUT'
        both = nodes.new('ShaderNodeCombineColor')
        both.name = 'ORM'
        both.inputs[0].default_value = 1
        for i, socket in ((1, 'Roughness'), (2, 'Metallic')):
            if body.inputs[socket].links:
                links.new(body.inputs[socket].links[0].from_socket, both.inputs[i])
            else:
                both.inputs[i].default_value = body.inputs[socket].default_value
        hue = nodes.new('ShaderNodeRGB')
        hue.name = 'HUE'
        hue.outputs[0].default_value = tuple(body.inputs['Base Color'].default_value)
        m['hue'] = 'HUE'
        if body.inputs['Base Color'].links:
            keep = nodes.new('NodeReroute')
            keep.name = 'COL'
            links.new(body.inputs['Base Color'].links[0].from_socket, keep.inputs[0])
            m['hue'] = 'COL'
        m['body'], m['end'] = body.name, end.name


def plug(high, what):
    for slot in high.material_slots:
        m = slot.material
        if not m:
            continue
        nodes, links = m.node_tree.nodes, m.node_tree.links
        end = nodes[m['end']]
        if what == 'body':
            links.new(nodes[m['body']].outputs[0], end.inputs[0])
            continue
        links.new(nodes[m['hue'] if what == 'colour' else 'ORM'].outputs[0], nodes['OUT'].inputs[0])
        links.new(nodes['OUT'].outputs[0], end.inputs[0])


def family(name):
    size, plans = FAMILIES[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.cycles.device = 'GPU'
    scene.world = bpy.data.worlds.new('w')
    highs, lows = [], []
    for id, plan in plans.items():
        high = gather(id, plan)
        glow(high)
        high.hide_render = True
        mine, pieces = [], []
        from_ = high
        for i, tris in enumerate(plan['tris']):
            low = thin(from_, f'{id}.lod{i}', tris)
            pieces.append(unfold(low, plan['dense'] * (1, 0.55, 0.3)[i], (0.008, 0.02, 0.04)[i]))
            low.hide_render = True
            mine.append(low)
            from_ = low
        highs.append((high, plan))
        lows.append(mine)
        print('MADE', id, [round(x, 2) for x in high.dimensions], len(high.data.polygons), [len(l.data.polygons) for l in mine], pieces, flush=True)
    lay_out([l for mine in lows for l in mine], size)
    images = {}
    for kind in ('colour', 'orm', 'normal', 'shade', 'who'):
        images[kind] = bpy.data.images.new(kind, size, size, alpha=False, float_buffer=True, is_data=True)
    paper = bpy.data.materials.new('paper')
    paper.use_nodes = True
    sheet = paper.node_tree.nodes.new('ShaderNodeTexImage')
    paper.node_tree.nodes.active = sheet
    ink = bpy.data.materials.new('ink')
    ink.use_nodes = True
    ink.node_tree.nodes.clear()
    pen = ink.node_tree.nodes.new('ShaderNodeEmission')
    end = ink.node_tree.nodes.new('ShaderNodeOutputMaterial')
    ink.node_tree.links.new(pen.outputs[0], end.inputs[0])
    page = ink.node_tree.nodes.new('ShaderNodeTexImage')
    page.image = images['who']
    ink.node_tree.nodes.active = page
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = 'EXTEND'
    scene.render.bake.use_clear = False
    for n, ((high, plan), mine) in enumerate(zip(highs, lows)):
        high.hide_render = False
        for i, low in enumerate(mine):
            low.data.materials.append(paper)
            low.hide_render = False
            # Rays from too far out hit the neighbouring stone; what they miss is filled from around by fetch_pack.py.
            stray = gap(high, low, (99.5, 98, 93)[i])
            scene.world.light_settings.distance = plan['far']
            only(low, high)
            bpy.context.view_layer.objects.active = low
            for kind in ('colour', 'orm', 'normal', 'shade'):
                sheet.image = images[kind]
                plug(high, kind if kind in ('colour', 'orm') else 'body')
                scene.cycles.samples = 96 if kind == 'shade' else 8
                bpy.ops.object.bake(
                    type={'normal': 'NORMAL', 'shade': 'AO'}.get(kind, 'EMIT'), use_selected_to_active=True, cage_extrusion=stray * 1.15 + 0.002 * max(high.dimensions), max_ray_distance=stray * 2.6 + 0.006 * max(high.dimensions),
                    normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Z', normal_b='NEG_Y', use_clear=False, margin=6)
            low.data.materials.clear()
            low.data.materials.append(ink)
            pen.inputs[0].default_value = ((n + 1) / 255, 0, 0, 1)
            scene.cycles.samples = 1
            only(low)
            bpy.ops.object.bake(type='EMIT', use_clear=False, margin=6)
            low.hide_render = True
            low.data.materials.clear()
        high.hide_render = True
        print('BAKED', high.name, flush=True)
    for kind, image in images.items():
        data = np.empty(size * size * 4, np.float32)
        image.pixels.foreach_get(data)
        np.save(OUT / f'{name}-{kind}.npy', data.reshape(size, size, 4)[::-1, :, :3].astype(np.float16))
    (OUT / f'{name}.txt').write_text('\n'.join(plans))
    for (high, plan), mine in zip(highs, lows):
        id = high.name
        for i, low in enumerate(mine):
            low.name = low.data.name = f'lod{i}'
        only(*mine)
        bpy.ops.export_scene.gltf(
            filepath=str(OUT / f'{id}.glb'), export_format='GLB', use_selection=True, export_materials='NONE', export_animations=False, export_yup=True, export_attributes=False, export_apply=False,
            export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=10, export_draco_position_quantization=13, export_draco_normal_quantization=8, export_draco_texcoord_quantization=13)
        for low in mine:
            low.name = low.data.name = f'{id}.{low.name}'


for name in args[2:]:
    family(name)
