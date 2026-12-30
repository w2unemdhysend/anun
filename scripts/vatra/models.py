"""Figures and things as real bodies for the game: a light mesh for each joint, and three pictures (colour, shape, metal) that carry what the clay had.

blender -b --factory-startup -P models.py -- OUT_DIR NAME ...
Writes OUT_DIR/NAME.bin (gzip: a line of JSON, then numbers) and OUT_DIR/NAME-c.webp, -n.webp, -m.webp. src/games/vatra/stage/figures.ts reads them.
"""
import gzip
import json
import math
import pathlib
import struct
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import clayware
import cloth
import crypt
import dead
import figures
import foes
import kit
import masters
import more
import wares


def materials():
    m = cloth.everything()
    m.update(
        straw=cloth.cloth('straw', (0.34, 0.225, 0.085), (0.50, 0.36, 0.16)),
        sand=cloth.cloth('sand', (0.30, 0.165, 0.060), (0.42, 0.26, 0.11)),
        rust2=cloth.cloth('rust2', (0.125, 0.036, 0.014)),
        amber=kit.glow('amber', (1.0, 0.30, 0.03), 1.1),
        clay=cloth.leather('clay', (0.110, 0.050, 0.026)),
        black_hair=cloth.leather('black_hair', (0.016, 0.012, 0.011)),
        slate=cloth.cloth('slate', (0.020, 0.043, 0.112), (0.075, 0.125, 0.235)),
        crimson=cloth.cloth('crimson', (0.062, 0.0032, 0.0056), (0.16, 0.015, 0.016)),
        teal=cloth.cloth('teal', (0.009, 0.050, 0.078), (0.045, 0.145, 0.185)),
        linen=cloth.cloth('linen', (0.225, 0.205, 0.170), (0.40, 0.36, 0.29)),
        wet=cloth.cloth('wet', (0.012, 0.028, 0.031), (0.050, 0.090, 0.092), rough=0.40),
        gunmetal=cloth.plate('gunmetal', 0.060, 0.013, (0.86, 1.0, 1.20), 0.05),
        patina=cloth.patina(),
        flesh=cloth.flesh(),
        scales=cloth.scales(),
        fin=cloth.leather('fin', (0.075, 0.088, 0.040)),
        bark=cloth.bark(),
        mossy=cloth.moss(),
        coral=cloth.coral('coral', (0.150, 0.042, 0.044), (0.330, 0.215, 0.190)),
        limy=cloth.bone('limy', (0.300, 0.300, 0.250), (0.060, 0.072, 0.060)),
        drowned=cloth.patina('drowned', (0.115, 0.085, 0.045), (0.020, 0.066, 0.060), 1.15),
        shelf=cloth.coral('shelf', (0.095, 0.050, 0.024), (0.230, 0.160, 0.085)),
        slab=crypt.stone('slab', 0.115),
        basalt=crypt.stone('basalt', 0.030),
        pitch=crypt.stone('pitch', 0.010),
        pool=cloth.ember('pool', 1.6, (0.80, 0.035, 0.016), (0.10, 0.002, 0.003), 7),
        blood=kit.glow('blood', (0.90, 0.020, 0.012), 1.0),
        weight=kit.glow('weight', (0.36, 0.24, 1.0), 1.9),
        water=kit.glow('water', (0.030, 0.26, 1.0), 1.9),
        frost=kit.glow('frost', (0.38, 0.82, 1.0), 1.7),
        storm=kit.glow('storm', (0.58, 0.40, 1.0), 2.2),
        force=kit.glow('force', (1.0, 0.84, 0.60), 1.6),
        chamber=cloth.ember('chamber', 3.0, (1.0, 0.44, 0.07), (0.62, 0.13, 0.008), 9),
        bile=cloth.ember('bile', 2.2, (0.50, 0.80, 0.10), (0.050, 0.120, 0.012), 7),
        deep=cloth.ember('deep', 3.0, (0.08, 0.92, 0.70), (0.004, 0.110, 0.120), 7),
        slag=cloth.ember('slag', 3.4, (1.0, 0.33, 0.035), (0.50, 0.040, 0.003), 4),
    )
    return m


HERE = pathlib.Path(__file__).parent
#: Pictures of real materials over the reckoned ones: which of ours wear them, and how many metres one of them covers.
WORN = {
    HERE / 'materials' / 'steel': (0.75, ('plate', 'plate2', 'black', 'steel', 'rust', 'gunmetal')),
    HERE / 'materials' / 'leather': (0.62, ('leather', 'strap', 'clay', 'fin', 'black_hair')),
    HERE / 'materials' / 'cloth': (0.95, ('red', 'coal', 'plum', 'lining', 'moss', 'moss2', 'ivory', 'grey', 'rag', 'shroud', 'night', 'straw', 'sand', 'rust2', 'slate', 'crimson', 'teal', 'linen', 'wet')),
    HERE / 'materials' / 'bone': (0.55, ('bone', 'oldbone', 'deadbone')),
    HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'old-gold': (0.7, ('gold', 'oldgold')),
    HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'trim-slate': (1.1, ('slab',)),
    HERE.parents[1] / 'public' / 'textures' / 'vatra' / 'trim-basalt': (1.1, ('basalt',)),
}


def dress(m, much=0.85):
    """Keeps the colour each material has, and takes grain, wear and relief from the picture."""
    for folder, (tile, names) in WORN.items():
        load = lambda f: bpy.data.images.load(str(folder / f'{f}.webp'), check_existing=True)
        maps = {f: load(f) for f in ('albedo', 'roughness', 'ao')}
        for f in ('roughness', 'ao'):
            maps[f].colorspace_settings.name = 'Non-Color'
        px = np.empty(1024 * 1024 * 4, np.float32)
        maps['albedo'].pixels.foreach_get(px)
        px = px.reshape(-1, 4)[:, :3]
        # Pixels come as they are in the file, and the material gets them as light.
        mean = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4).mean(0)
        for name in names:
            mat = m[name]
            t = mat.node_tree
            b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
            n = kit.Nodes.__new__(kit.Nodes)
            n.mat, n.t, n.bsdf = mat, t, b
            place = n.add('ShaderNodeMapping', {'Vector': n.coords()})
            place.inputs['Scale'].default_value = (1 / tile,) * 3
            def look(f):
                q = n.add('ShaderNodeTexImage', {'Vector': place}, image=maps[f], projection='BOX', projection_blend=0.3)
                return q.outputs[0]
            def given(socket):
                s = b.inputs[socket]
                if s.is_linked:
                    return s.links[0].from_socket
                v = s.default_value
                return tuple(v) if hasattr(v, '__len__') else v
            colour, ao = look('albedo'), look('ao')
            share = n.add('ShaderNodeVectorMath', {0: colour}, operation='DIVIDE')
            share.inputs[1].default_value = mean
            shaded = n.mix(0.7, share.outputs[0], ao, 'MULTIPLY')
            t.links.new(n.mix(much, given('Base Color'), shaded, 'MULTIPLY'), b.inputs['Base Color'])
            rough = n.add('ShaderNodeMix', data_type='FLOAT')
            rough.inputs[0].default_value = 0.6
            for i, v in ((2, given('Roughness')), (3, look('roughness'))):
                n.link(v, rough.inputs[i])
            t.links.new(rough.outputs[0], b.inputs['Roughness'])
            grey = n.add('ShaderNodeRGBToBW', {0: colour}).outputs[0]
            height = n.math('ADD', n.math('MULTIPLY', grey, 1.4), n.math('MULTIPLY', ao, 0.5))
            before = b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].is_linked else None
            t.links.new(n.bump(height, 0.45, 0.012, before), b.inputs['Normal'])
    return m


def things(m):
    rock, dark = crypt.stone(), crypt.stone('stone2', 0.044)
    one = lambda *meshes: {'root': list(meshes)}
    return {
        'column': lambda: one(crypt.column(rock, 3.2, seed=6, r=0.70)),
        'stump': lambda: one(crypt.column(rock, broken=1.55, seed=3)),
        'tomb': lambda: one(crypt.tomb(dark, 5)),
        'tomb2': lambda: one(crypt.tomb(dark, 2, 1.0)),
        'rubble': lambda: one(crypt.rubble(dark, 1, 13, 0.46)),
        'brazier': lambda: one(*crypt.brazier(m['black'], crypt.char('coal'))),
        'pyre': lambda: one(*crypt.pyre(dark, crypt.char(), m['ember'])),
        'altar': lambda: one(*more.altar(m, dark)),
        'pedestal': lambda: one(*more.pedestal(m, dark)),
        'dummy': lambda: one(*more.dummy(m)),
        'urn': lambda: one(*more.urn(m, clayware.wares()['urn'])),
        'barrel': lambda: one(*more.barrel(m)),
        'vent': lambda: one(*more.vent(m, dark)),
        'spikes': lambda: more.spikes(m, dark),
        'guard': lambda: wares.guard(m),
        'snare': lambda: wares.snare(m),
        'anvil': lambda: wares.anvil(m),
        'chest': lambda: wares.chest(m),
        'shrine': lambda: wares.shrine(m),
        'crate': lambda: wares.crate(m),
        'amphora': lambda: wares.amphora(m, clayware.wares()['amphora']),
    }


FIGURES = {**figures.FIGURES, 'gravimancer': more.gravimancer, 'reaper': more.reaper, 'weaver': more.weaver, 'artificer': more.artificer,
           'husk': foes.husk, 'stalker': foes.stalker, 'sentinel': foes.sentinel,
           **{k: getattr(masters, k) for k in ('warden', 'colossus', 'grove', 'herald', 'regent')}}
#: Triangles and the side of the pictures. Everything else gets the last line.
SIZES = {
    **{k: (13000, 1024) for k in ('warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer')},
    'morok': (18000, 1024), 'knight': (14000, 1024), 'mara': (7000, 512), 'bones': (7500, 1024), 'archer': (8000, 1024), 'crawler': (6000, 512),
    'husk': (7600, 1024), 'stalker': (7800, 1024), 'sentinel': (9000, 1024),
    **{k: (17000, 1024) for k in ('warden', 'colossus', 'grove', 'herald', 'regent')},
    'column': (2600, 1024), 'altar': (5200, 1024), 'pyre': (4600, 1024), 'dummy': (4200, 1024), 'tomb': (1500, 512), 'tomb2': (1900, 512), 'urn': (700, 512), 'spikes': (1900, 512),
    'guard': (2600, 512), 'snare': (1400, 512), 'anvil': (900, 512), 'chest': (2200, 512), 'shrine': (1900, 512), 'crate': (900, 512), 'amphora': (1100, 512),
    '': (2400, 512),
}
#: Fire is made of sparks in the game, and nobody carries a shaft that has not been drawn yet.
LEFT_OUT = {'fire'}


def lowered(me, want):
    ob = bpy.data.objects.new(me.name + '-low', me.copy())
    bpy.context.scene.collection.objects.link(ob)
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    bpy.context.view_layer.update()
    skin = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    d = ob.modifiers.new('fewer', 'DECIMATE')
    d.ratio = min(1.0, want / n)
    d.use_collapse_triangulate = True
    bpy.context.view_layer.update()
    low = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    # Thin things sometimes throw a point far away: back to where the clay was.
    for v in low.vertices:
        at, _, _, far = skin.find_nearest(v.co)
        if at is not None and far > 0.012:
            v.co = at
    low.shade_smooth()
    return low


def area(me):
    a = np.empty(len(me.polygons), np.float32)
    me.polygons.foreach_get('area', a)
    return float(a.sum())


def only(what):
    """Every material shows one of its values as light, so that it can be baked as it is."""
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        t = mat.node_tree
        out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not out or not b:
            continue
        for n in [n for n in t.nodes if n.name.startswith('bake')]:
            t.nodes.remove(n)
        new = lambda kind: (lambda n: (setattr(n, 'name', 'bake'), n)[1])(t.nodes.new(kind))
        def feed(source, target):
            s = b.inputs[source]
            if s.is_linked:
                t.links.new(s.links[0].from_socket, target)
            else:
                v = s.default_value
                if hasattr(target.default_value, '__len__') and not hasattr(v, '__len__'):
                    v = (v, v, v, 1)
                target.default_value = v
        e = new('ShaderNodeEmission')
        power = new('ShaderNodeMath')
        power.operation = 'MULTIPLY'
        feed('Emission Strength', power.inputs[0])
        power.inputs[1].default_value = 1 / 3
        power.use_clamp = True
        # What glows only a little is not a light.
        if what == 'colour':
            mix = new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            t.links.new(power.outputs[0], mix.inputs[0])
            feed('Base Color', mix.inputs[6])
            feed('Emission Color', mix.inputs[7])
            t.links.new(mix.outputs[2], e.inputs[0])
        else:
            c = new('ShaderNodeCombineColor')
            feed('Roughness', c.inputs[0])
            feed('Metallic', c.inputs[1])
            t.links.new(power.outputs[0], c.inputs[2])
            t.links.new(c.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], out.inputs['Surface'])


def whole():
    for mat in bpy.data.materials:
        if mat.use_nodes:
            t = mat.node_tree
            out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
            b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if out and b:
                t.links.new(b.outputs[0], out.inputs['Surface'])


def bake(low, highs, side, name, out):
    target = bpy.data.materials.new('target')
    target.use_nodes = True
    node = target.node_tree.nodes.new('ShaderNodeTexImage')
    target.node_tree.nodes.active = node
    low.data.materials.clear()
    low.data.materials.append(target)
    s = bpy.context.scene
    s.cycles.use_denoising = False
    bpy.ops.object.select_all(action='DESELECT')
    for h in highs:
        h.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    s.render.image_settings.file_format = 'WEBP'
    for key, kind, samples, quality in (('n', 'NORMAL', 4, 90), ('c', 'colour', 12, 84), ('m', 'metal', 6, 82)):
        image = bpy.data.images.new(f'{name}-{key}', side, side, alpha=False, float_buffer=False)
        image.colorspace_settings.name = 'sRGB' if key == 'c' else 'Non-Color'
        node.image = image
        s.cycles.samples = samples
        if kind == 'NORMAL':
            whole()
            bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=0.012, max_ray_distance=0.03, margin=6, normal_space='TANGENT')
        else:
            only(kind)
            bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=0.012, max_ray_distance=0.03, margin=6)
        image.file_format = 'WEBP'
        image.save(filepath=str(out / f'{name}-{key}.webp'), quality=quality)


def packed(ob, where, scale):
    """The corners of the light mesh, each once, sorted by joint. where: {index of the piece: [(joint number, shift), ...]}"""
    me = ob.data
    me.calc_loop_triangles()
    n = len(me.loops)
    pos = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', pos)
    pos = pos.reshape(-1, 3)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    nor = np.array([v.vector for v in me.corner_normals], np.float32)
    uv = np.empty(n * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    piece = np.empty(len(me.vertices), np.int32)
    me.attributes['piece'].data.foreach_get('value', piece)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    tri = tri.reshape(-1, 3)
    key = np.stack([vi, np.round(uv[:, 0] * 65535).astype(np.int32), np.round(uv[:, 1] * 65535).astype(np.int32)], 1)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    back = back.reshape(-1)
    verts, faces, count = [], [], 0
    of = piece[vi[first]]
    part = piece[vi[tri[:, 0]]]
    for i, uses in where.items():
        mine = np.nonzero(of == i)[0]
        if not len(mine):
            continue
        slot = np.full(len(first), -1, np.int32)
        slot[mine] = np.arange(len(mine))
        f = slot[back[tri[part == i]]]
        for joint, shift in uses:
            p = pos[vi[first[mine]]] - np.array(shift, np.float32)
            q = nor[first[mine]]
            rec = np.zeros(len(mine), dtype=[('p', '<i2', 3), ('j', 'u1'), ('x', 'u1'), ('n', 'i1', 4), ('t', '<u2', 2)])
            # x to the right, y up, z to the front: the figure looks to +z.
            # With fewer triangles a corner may lie a hair outside of the clay: without the clip it would come out on the other side.
            rec['p'] = np.clip(np.round(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1) / scale * 32767), -32767, 32767)
            rec['j'] = joint
            rec['n'][:, :3] = np.round(np.clip(np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1), -1, 1) * 127)
            rec['t'] = np.round(np.stack([uv[first[mine], 0], 1 - uv[first[mine], 1]], 1) * 65535)
            verts.append(rec)
            faces.append(f + count)
            count += len(mine)
    return np.concatenate(verts), np.concatenate(faces).astype('<u4' if count > 65535 else '<u2')


def make(name, parts, out):
    began = time.time()
    want, side = SIZES.get(name, SIZES[''])
    parts = {j: v for j, v in parts.items() if v and j not in LEFT_OUT}
    joints = list(parts)
    pieces, uses = [], {}
    for k, j in enumerate(joints):
        for me in parts[j]:
            if me not in pieces:
                pieces.append(me)
            uses.setdefault(pieces.index(me), []).append(k)
    # Faces and wheels are given more than their share.
    areas = [area(me) ** 0.8 * me.get('fine', 1.0) for me in pieces]
    # A piece that is worn twice counts twice.
    total = sum(a * len(uses[i]) for i, a in enumerate(areas))
    scene = bpy.context.scene
    x, highs, lows, where = 0.0, [], [], {}
    for i, me in enumerate(pieces):
        lo, hi = [Vector(map(f, zip(*(v.co for v in me.vertices)))) for f in (min, max)]
        shift = (x - lo.x, 0, 0)
        x += hi.x - lo.x + 0.15
        h = bpy.data.objects.new('high', me)
        h.location = shift
        scene.collection.objects.link(h)
        highs.append(h)
        low = lowered(me, max(70, want * areas[i] / total))
        low.transform(Matrix.Translation(shift))
        low.attributes.new('piece', 'INT', 'POINT').data.foreach_set('value', np.full(len(low.vertices), i, np.int32))
        ob = bpy.data.objects.new('low', low)
        scene.collection.objects.link(ob)
        lows.append(ob)
        where[i] = [(k, shift) for k in uses[i]]
    bpy.ops.object.select_all(action='DESELECT')
    for ob in lows:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = lows[0]
    bpy.ops.object.join()
    low = lows[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0035, area_weight=0.4, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    bake(low, highs, side, name, out)
    # A second mesh for small devices and for whoever is far away. It keeps the pictures.
    far = bpy.data.objects.new('far', low.data.copy())
    scene.collection.objects.link(far)
    d = far.modifiers.new('fewer', 'DECIMATE')
    d.ratio = 0.34
    far.data = bpy.data.meshes.new_from_object(far.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    far.modifiers.clear()
    far.data.shade_smooth()
    scale = max(max(abs(c) for v in me.vertices for c in v.co) for me in pieces) * 1.001
    head, blob = {'joints': joints, 'scale': scale, 'lods': []}, b''
    for ob in (low, far):
        v, f = packed(ob, where, scale)
        wide = f.dtype.itemsize
        head['lods'].append({'verts': len(v), 'faces': len(f), 'wide': wide})
        blob += v.tobytes() + f.tobytes()
        blob += b'\0' * (-len(blob) % 4)
    text = json.dumps(head).encode()
    text += b' ' * (-len(text) % 4)
    (out / f'{name}.bin').write_bytes(gzip.compress(struct.pack('<I', len(text)) + text + blob, 9))
    print('MADE', name, head['lods'], round((out / f'{name}.bin').stat().st_size / 1024), 'KB', round(time.time() - began, 1), 's', flush=True)
    for ob in [*highs, low, far]:
        bpy.data.objects.remove(ob)


if __name__ == '__main__':
    out, *names = sys.argv[sys.argv.index('--') + 1:]
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    kit.fresh(8, (64, 64))
    m = dress(materials())
    t = things(m)
    for name in names:
        make(name, FIGURES[name](m) if name in FIGURES else t[name](), out)
