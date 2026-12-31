"""Makes files for the game out of what kits_make.py has written down: a .glb for each model, and sheets with two pictures each: one for halls, one for all other lands,
and a third one for what makes high halls look built (kits_works.py). That one has a folder RAW of its own and is laid out by itself.

1. python kits_pack.py plan RAW            decides where each picture lies on the sheet (RAW/sheet.json), writes the two pictures
   python kits_pack.py works RAW           the same for the third sheet; the first two stay as they are
2. blender -b --factory-startup -P kits_pack.py -- models RAW     writes public/assets/vatra/models/k-*.glb

COLOR_0 of a corner: r material / 16, g occlusion, b worn edge. TEXCOORD_0: where it lies on the sheet, x < 0: nowhere.
"""
import json
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/vatra/models'
SIDE = 4096
LIST = ROOT / 'src/games/vatra/art/kitSheets.json'
# On the first sheet: halls, and what stands in every land. Everything else is on the second.
HALLS = {'arch', 'archbroken', 'balustrade', 'balustrade-broken', 'block', 'brazier', 'chandelier', 'column', 'corner', 'crown', 'dado', 'debris', 'drums', 'halfcrown', 'halfshaft', 'heap', 'keeper',
         'chest-iron', 'chest-silver', 'chest-gold', 'printer', 'scrapper', 'stall', 'links', 'mourner', 'niche', 'pillar', 'post', 'rubble', 'sconce', 'shaft', 'stairrail', 'stump', 'swag', 'tomb', 'tomb-open', 'tracery', 'tripod', 'warden', 'window'}
SHEETS = ('kits', 'lands')
# Cut off at the height of a wall when one looks from above: there it needs a lid (material 3, see CAPPED in stage/glsl.ts). Middle and half of each, across and deep.
CUTS = {'span': [(-2.38, 0, 0.42, 0.80), (2.38, 0, 0.42, 0.80)], 'span-broken': [(-2.38, 0, 0.42, 0.80)], 'tower': [(0, 0, 2.5, 2.5)]}
# How wide the picture of a model is on the sheet: what stands before everybody's eyes gets the most.
LARGE = {'altar', 'throne', 'well', 'bell', 'fallen', 'triforium', 'blind', 'rockdoor', 'stonedoor', 'ossuary', 'column', 'pillar', 'arch', 'niche', 'keeper', 'mourner', 'warden', 'fluted', 'lotus', 'lintel', 'roundarch', 'ironpost', 'signs'}
# How well the normals and the baked dirt of a sheet are kept. The third one is mostly seen from below and from far away.
FINE = {'works': (62, 48)}
SMALL = {'debris', 'block', 'sconce', 'post', 'shaft', 'halfshaft', 'slabs'}


def width(name, side):
    return min(side, 1024 if name in LARGE else 256 if name in SMALL else 512)


def smaller(px, w):
    """The mean of its neighbours, where they show anything."""
    k = px.shape[1] // w
    return px if k == 1 else px.reshape(px.shape[0] // k, k, w, k, 3).mean((1, 3))


def shelves(sizes):
    """Squares and upright double squares, the big ones first, each on a multiple of its own width: nothing is lost that way."""
    free = np.ones((SIDE // 128, SIDE // 128), bool)
    at = {}
    for name, (w, h) in sorted(sizes.items(), key=lambda q: (-q[1][0] * q[1][1], q[0])):
        a, b = w // 128, h // 128
        for y in range(0, free.shape[0] - b + 1, a):
            x = next((x for x in range(0, free.shape[1] - a + 1, a) if free[y:y + b, x:x + a].all()), None)
            if x is not None:
                free[y:y + b, x:x + a] = False
                at[name] = (x * 128, y * 128, w, h)
                break
        else:
            raise SystemExit(f'no room for {name}')
    return at, 1 - free.mean()


def plan(raw):
    sizes = {}
    for f in sorted(raw.glob('*.npz')):
        with np.load(f) as d:
            if d['side'][0]:
                a, b = (int(v) for v in d['side'])
                sizes[f.stem] = (width(f.stem, a), b * width(f.stem, a) // a)
    at = {}
    for n, sheet in enumerate(SHEETS):
        own, used = shelves({k: v for k, v in sizes.items() if (k in HALLS) == (n == 0)})
        at.update(own)
        draw(raw, sheet, own)
        print(f'{sheet}: {len(own)} pictures, {used:.0%} of the sheet')
    (raw / 'sheet.json').write_text(json.dumps(at, indent=1), encoding='utf8')
    third = {k: v for k, v in json.loads(LIST.read_text(encoding='utf8')).items() if v == 2 and k not in at}
    LIST.write_text(json.dumps({k: v for k, v in sorted({**third, **{k: int(k not in HALLS) for k in at}}.items())}, indent=2) + '\n', encoding='utf8', newline='\n')


def works(raw):
    sizes = {}
    for f in sorted(raw.glob('*.npz')):
        with np.load(f) as d:
            a, b = (int(v) for v in d['side'])
            sizes[f.stem] = (width(f.stem, a), b * width(f.stem, a) // a)
    at, used = shelves(sizes)
    draw(raw, 'works', at)
    print(f'works: {len(at)} pictures, {used:.0%} of the sheet')
    (raw / 'sheet.json').write_text(json.dumps(at, indent=1), encoding='utf8')
    old = {k: v for k, v in json.loads(LIST.read_text(encoding='utf8')).items() if v < 2}
    LIST.write_text(json.dumps({k: v for k, v in sorted({**old, **{k: 2 for k in at}}.items())}, indent=2) + '\n', encoding='utf8', newline='\n')


def draw(raw, sheet, at):
    from PIL import Image
    for suffix, back in (('n', (128, 128, 128)), ('o', (255, 0, 0))):
        whole = np.empty((SIDE, SIDE, 3), np.uint8)
        whole[:] = back
        for name, (x, y, w, h) in at.items():
            px = smaller(np.load(raw / f'{name}-{suffix}.npy').astype(np.float32) / 65535, w)
            if suffix == 'n':
                v = px * 2 - 1
                v /= np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-4)
                px = v * 0.5 + 0.5
            whole[y:y + h, x:x + w] = np.round(px * 255)
        img = Image.fromarray(whole)
        for side, tail in ((SIDE, ''), (SIDE // 2, '-s')):
            q = img if side == SIDE else img.resize((side, side), Image.LANCZOS)
            f = OUT / f'{sheet}-{suffix}{tail}.webp'
            OUT.mkdir(parents=True, exist_ok=True)
            q.save(f, quality=FINE.get(sheet, (74, 58))[suffix == 'o'], method=6)
            print(f.name, f.stat().st_size // 1024, 'KB')


def models(raw, only):
    import bpy
    at = json.loads((raw / 'sheet.json').read_text(encoding='utf8'))
    for f in sorted(raw.glob('*.npz')):
        name = f.stem
        if only and name not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        d = np.load(f)
        for n in sorted(int(k[1:]) for k in d.files if k[0] == 'p'):
            p, t, c, uv, m, o, w = (d[f'{k}{n}'] for k in ('p', 't', 'n', 'uv', 'm', 'o', 'w'))
            if n:
                # A far level comes from a coarser grid: crumbs that hang over a broken end go, points stay within the finest one, and the foot is on the ground.
                lo, hi = d['p0'].min(0), d['p0'].max(0)
                far = ((p < lo - 0.02) | (p > hi + 0.02)).any(1)
                keep = ~far[t].all(1)
                t, m = t[keep], m[keep]
                c, uv = c[np.repeat(keep, 3)], uv[np.repeat(keep, 3)]
                p = np.clip(p, lo, hi)
                low = p[np.unique(t), 2].min()
                if low > lo[2] + 0.015:
                    p[p[:, 2] < low + 0.03, 2] = lo[2]
            # A point where two materials meet is there once for each of them.
            key = t.ravel().astype(np.int64) * 16 + np.repeat(m, 3)
            keys, corner = np.unique(key, return_inverse=True)
            old, mat = keys // 16, keys % 16
            if n == 0 and name in at:
                # The picture knows the normals. All the same here means: the game takes them from the triangles (art/models.ts).
                c = np.tile(np.array([[0, 0, 1]], np.float32), (len(corner), 1))
            pos, tris = p[old].astype(np.float32), corner.astype(np.int32)
            for x, y, a, b in CUTS.get(name, ()):
                tris = np.concatenate([tris, np.array([0, 1, 2, 0, 2, 3], np.int32) + len(pos)])
                pos = np.concatenate([pos, np.array([(x - a, y - b, 1), (x + a, y - b, 1), (x + a, y + b, 1), (x - a, y + b, 1)], np.float32)])
                c = np.concatenate([c, np.tile(np.array([[0, 0, 1]], c.dtype), (6, 1))])
                uv = np.concatenate([uv, np.full((6, 2), -1, uv.dtype)])
                keys, mat = np.concatenate([keys, np.zeros(4, keys.dtype)]), np.concatenate([mat, np.full(4, 3, mat.dtype)])
                old = np.concatenate([old, np.zeros(4, old.dtype)])
            corner = tris
            me = bpy.data.meshes.new(f'lod{n}')
            me.vertices.add(len(keys))
            me.vertices.foreach_set('co', pos.ravel())
            me.loops.add(len(corner))
            me.loops.foreach_set('vertex_index', corner.astype(np.int32))
            me.polygons.add(len(corner) // 3)
            me.polygons.foreach_set('loop_start', np.arange(0, len(corner), 3, dtype=np.int32))
            me.update(calc_edges=True)
            col = me.color_attributes.new('told', 'FLOAT_COLOR', 'POINT')
            rgba = np.stack([mat / 16, np.clip(o[old], 0, 1), np.clip(w[old], 0, 1), np.ones(len(keys))], 1).astype(np.float32)
            col.data.foreach_set('color', rgba.ravel())
            me.color_attributes.active_color = col
            if n == 0 and name in at:
                x, y, a, b = at[name]
                q = np.stack([(x + uv[:, 0] * a) / SIDE, 1 - (y + (1 - uv[:, 1]) * b) / SIDE], 1)
                q[uv[:, 0] < -0.5] = -1
                me.uv_layers.new(name='sheet').data.foreach_set('uv', q.astype(np.float32).ravel())
            me.polygons.foreach_set('use_smooth', np.ones(len(corner) // 3, bool))
            me.normals_split_custom_set(c.tolist())
            me.update()
            ob = bpy.data.objects.new(f'lod{n}', me)
            bpy.context.scene.collection.objects.link(ob)
        out = OUT / f'k-{name}.glb'
        bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_materials='NONE', export_animations=False, export_yup=True, export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE',
                                  export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=10,
                                  export_draco_position_quantization=11, export_draco_normal_quantization=6, export_draco_texcoord_quantization=12, export_draco_color_quantization=5, export_draco_generic_quantization=8)
        print(f'PACKED {out.name} {out.stat().st_size / 1024:.0f} KB', flush=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if args[0] == 'plan':
        plan(pathlib.Path(args[1]))
    elif args[0] == 'works':
        works(pathlib.Path(args[1]))
    else:
        models(pathlib.Path(args[1]), args[2:])
