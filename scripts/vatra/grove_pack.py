"""Makes files for the game out of what grove.mjs has written, see there.
  blender -b --factory-startup -P grove_pack.py -- models RAW [name ...]   public/assets/vatra/models/g-<name>.glb, nodes lod0 to lod2, and g-<name>.leaf with its crown
  python -I grove_pack.py skins RAW                                        public/textures/vatra/grove/<skin>-<what>-<c|n>.webp
  python -I grove_pack.py list RAW                                         src/games/vatra/stage/grove/baked.json: what there is, for the loader

Corners of a model: position, normal, uv (picture), uv1 (how much it flutters; (what + chance) / 3 with what = 0 bark, 1 picture of leaves, 2 shaped leaf
with its colour in the corners), colour (root of the tint, light that comes in as alpha).
c = colour. n = for bark: slopes x and y, light in the joints; for leaves: what is leaf, how much light goes through, height of the ribs."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MODELS = ROOT / 'public/assets/vatra/models'
SKINS = ROOT / 'public/textures/vatra/grove'
LIST = ROOT / 'src/games/vatra/stage/grove/baked.json'


def models(raw, names):
    import bpy
    names = names or sorted(p.stem for p in raw.glob('*.json') if p.with_suffix('.bin').exists())
    for name in names:
        head = json.loads((raw / f'{name}.json').read_text(encoding='utf8'))
        data = (raw / f'{name}.bin').read_bytes()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for n, l in enumerate(head['lods']):
            take = lambda key, s, t=np.float32: np.frombuffer(data, t, l['n'] * s, l[key]).reshape(-1, s).copy()
            p, o, u, c, w = take('p', 3), take('o', 3), take('u', 2), take('c', 4), take('w', 2)
            t = np.frombuffer(data, np.uint32, l['t'] * 3, l['i']).astype(np.int32)
            up = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
            me = bpy.data.meshes.new(f'lod{n}')
            me.vertices.add(l['n'])
            me.vertices.foreach_set('co', up(p).astype(np.float32).ravel())
            me.loops.add(len(t))
            me.loops.foreach_set('vertex_index', t)
            me.polygons.add(len(t) // 3)
            me.polygons.foreach_set('loop_start', np.arange(0, len(t), 3, dtype=np.int32))
            me.update(calc_edges=True)
            for layer, a in (('picture', u), ('how', w)):
                q = a[t].copy()
                q[:, 1] = 1 - q[:, 1]
                me.uv_layers.new(name=layer).data.foreach_set('uv', q.astype(np.float32).ravel())
            # As roots, so that dark greens are not all the same after rounding.
            c[:, :3] = np.sqrt(np.clip(c[:, :3], 0, 1))
            col = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
            col.data.foreach_set('color', c.astype(np.float32).ravel())
            me.color_attributes.active_color = col
            me.polygons.foreach_set('use_smooth', np.ones(len(t) // 3, bool))
            long = np.linalg.norm(o, axis=1, keepdims=True)
            me.normals_split_custom_set_from_vertices(up(np.where(long > 1e-6, o / np.maximum(long, 1e-6), [0, 1, 0])).tolist())
            me.update()
            bpy.context.scene.collection.objects.link(bpy.data.objects.new(f'lod{n}', me))
        out = MODELS / f'g-{name}.glb'
        bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_materials='NONE', export_animations=False, export_yup=True, export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE',
                                  export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=10,
                                  export_draco_position_quantization=12, export_draco_normal_quantization=7, export_draco_texcoord_quantization=12, export_draco_color_quantization=7, export_draco_generic_quantization=8)
        leaf = raw / f'{name}.leaf'
        if leaf.exists():
            (MODELS / f'g-{name}.leaf').write_bytes(leaf.read_bytes())
        print(f'PACKED {out.name} {out.stat().st_size / 1024:.0f} KB', flush=True)


def spread(rgb, full, rounds=24):
    """Colour grows out over the edge of a leaf, so that small pictures of it have no dark seam."""
    rgb, full = rgb.copy(), full.copy()
    for _ in range(rounds):
        total, count = np.zeros_like(rgb), np.zeros(full.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            f = np.roll(full, (dy, dx), (0, 1))
            total += np.roll(rgb, (dy, dx), (0, 1)) * f[..., None]
            count += f
        new = (full < 0.5) & (count > 0)
        rgb[new] = total[new] / count[new][:, None]
        full[new] = 1
    rgb[full < 0.5] = rgb[full > 0.5].mean(0)
    return rgb


def boughs(shoot, look, size=1024):
    """Four boughs out of the library's own shoots at their true size: twigs like a comb, and air between them. They are held at the upper edge."""
    from PIL import Image
    full, half = Image.fromarray((np.clip(shoot, 0, 1) * 255 + 0.5).astype(np.uint8)), size // 2
    w = full.width // 2
    one = [full.crop((w * (k & 1), w * (k >> 1), w * (k & 1) + w, w * (k >> 1) + w)) for k in range(4)]
    out = Image.new('RGBA', (size, size))
    wood = tuple(int(v) for v in np.asarray(full).reshape(-1, 4)[np.asarray(full)[..., 3].ravel() > 200][:, :3].mean(0) * [1.05, 0.72, 0.62])
    from PIL import ImageDraw
    for cell in range(4):
        rnd = np.random.default_rng(901 + cell)
        a = Image.new('RGBA', (half, half))
        pen = ImageDraw.Draw(a)
        bend, todo = (rnd.random() - 0.5) * 0.16, []
        axis = lambda t: (0.5 + bend * np.sin(t * 2.6), 0.01 + 0.86 * t)
        twig = lambda p, q, r: pen.line([p[0] * half, p[1] * half, q[0] * half, q[1] * half], fill=(*wood, 255), width=max(1, round(r)))
        for k in range(24):
            twig(axis(k / 24), axis((k + 1) / 24), 7 - 5 * k / 24)
        many = look['many']
        for k in range(many):
            side, t = (1 if k % 2 else -1), 0.1 + 0.84 * (k + 0.5 * rnd.random()) / many
            long = look['wide'] * (1 - t) ** 0.62 * min(1, 0.45 + t * 2.4) * (0.82 + 0.36 * rnd.random())
            turn = (look['turn'] + (rnd.random() - 0.5) * 0.3) * (1 - 0.35 * t)
            x, y = axis(t)
            at = lambda s: (x + side * np.sin(turn) * long * s, y + np.cos(turn) * long * s + look['hang'] * long * s * s)
            twig((x, y), at(0.5), 3)
            twig(at(0.5), at(0.96), 2)
            steps = max(2, round(long / look['step']))
            for q in range(steps):
                s = 0.2 + 0.8 * (q + 0.6) / steps
                # Along a twig the shoots stand to both sides, at its end they go on in its own way.
                own = side * turn + (0 if q == steps - 1 else (1 if q % 2 else -1) * (0.55 + 0.35 * rnd.random()))
                todo.append((*at(s), own, look['shoot'] * (0.85 + 0.35 * rnd.random()), rnd.random(), 0.5 + 0.36 * s + 0.24 * t))
        for k in range(3):
            todo.append((*axis(0.86 + 0.07 * k), bend + (k - 1) * 0.4, look['shoot'] * 1.1, rnd.random(), 1.08))
        order = rnd.permutation(len(todo))
        for rank, j in enumerate(order):
            x, y, turn, long, luck, light = todo[j]
            n = max(8, round(long * half))
            s = one[int(luck * 3.999)].resize((n, n), Image.LANCZOS)
            # What lies behind has less light, and so has what is near the trunk. Young shoots at the ends are lighter.
            deep = (0.66 + 0.4 * rank / len(order)) * light * 1.12
            s = Image.merge('RGBA', [c.point(lambda v: int(v * deep)) for c in s.split()[:3]] + [s.getchannel('A')])
            big = Image.new('RGBA', (2 * n, 2 * n))
            big.paste(s, (n // 2, n))
            big = big.rotate(np.degrees(turn), Image.BICUBIC)
            a.alpha_composite(big, (max(0, min(half - 2 * n, round(x * half - n))), max(0, min(half - 2 * n, round(y * half - n)))))
        # Nothing may touch the rim: its neighbour would shine through there.
        edge = np.asarray(a).copy()
        edge[:3], edge[-4:], edge[:, :4], edge[:, -4:] = 0, 0, 0, 0
        out.paste(Image.fromarray(edge), (half * (cell & 1), half * (cell >> 1)))
    return np.asarray(out).astype(np.float32) / 255


# How a bough of them is built, as parts of its picture: twigs to both sides, how far they reach and stand off, how much they hang, and how long and close the shoots are.
BOUGHS = {
    'pine': {'many': 13, 'wide': 0.45, 'turn': 1.02, 'hang': 0.02, 'step': 0.1, 'shoot': 0.17},
    'spruce': {'many': 14, 'wide': 0.42, 'turn': 0.86, 'hang': 0.24, 'step': 0.1, 'shoot': 0.135},
}


def skins(raw):
    from PIL import Image
    SKINS.mkdir(parents=True, exist_ok=True)
    total = 0
    for f in sorted(raw.glob('*-map.rgba')):
        name = f.name[:-len('-map.rgba')]
        what = name.rsplit('-', 1)[1]
        about = json.loads((raw / f'{name}.json').read_text(encoding='utf8'))
        size = (about['h'], about['w'])

        def read(k):
            f = raw / f'{name}-{k}.rgba'
            a = np.frombuffer(f.read_bytes(), np.uint8) if f.exists() else np.zeros(0)
            return a.reshape(*size, 4).astype(np.float32) / 255 if a.size == size[0] * size[1] * 4 else None

        if what == 'shoot' or (what == 'fine' and name != 'agaric-fine'):
            continue
        c, n, ao = read('map'), read('normalMap'), read('aoMap')
        if what == 'leaf' and name[:-5] in BOUGHS:
            single = raw / f'{name[:-5]}-shoot-map.rgba'
            h = json.loads((raw / f'{name[:-5]}-shoot.json').read_text(encoding='utf8'))
            c = boughs(np.frombuffer(single.read_bytes(), np.uint8).reshape(h['h'], h['w'], 4).astype(np.float32) / 255, BOUGHS[name[:-5]])
        lin = np.where(c[..., :3] <= 0.04045, c[..., :3] / 12.92, ((c[..., :3] + 0.055) / 1.055) ** 2.4)
        if what != 'fine':
            sat, light, *hue = about['tone']
            grey = (lin * [0.3, 0.59, 0.11]).sum(-1, keepdims=True)
            lin = np.clip((grey + (lin - grey) * (sat if what != 'bark' else sat * 0.75)) * light * (np.array(hue) if what != 'bark' else 1), 0, 1)
        if what in ('leaf', 'spray'):
            lin = spread(lin, (c[..., 3] > 0.45).astype(np.float32))
            # Ribs are thick and let less through than what is between them.
            bright = (lin * [0.3, 0.59, 0.11]).sum(-1)
            mid = bright.mean()
            second = np.stack([c[..., 3], np.clip(0.75 - (bright - mid) / max(mid, 0.01) * 0.4, 0.2, 1), np.clip(0.5 + (bright - mid) * 2, 0, 1)], -1)
        else:
            second = np.stack([n[..., 0], n[..., 1], ao[..., 0] if ao is not None else np.ones(size)], -1)
        srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.maximum(lin, 1e-9) ** (1 / 2.4) - 0.055)
        for end, a, q in (('c', srgb, 76), ('n', second, 74 if what == 'bark' else 64)):
            im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
            out = SKINS / f'{name}-{end}.webp'
            im.save(out, quality=q, method=6)
            total += out.stat().st_size
    print(f'pictures: {total / 1024:.0f} KB')


def listed(raw):
    out = {}
    for f in sorted(raw.glob('*.json')):
        if not f.with_suffix('.bin').exists():
            continue
        h = json.loads(f.read_text(encoding='utf8'))
        l = h['lods'][0]
        wide = max(abs(v) for v in (l['lo'][0], l['lo'][2], l['hi'][0], l['hi'][2]))
        skin = h['skin']
        out[h['name']] = {'kind': h['kind'], 'low': round(l['lo'][1], 2), 'high': round(l['hi'][1], 2), 'wide': round(wide, 2), 'tris': [q['t'] for q in h['lods']],
                          'crown': h.get('crown'), **({'bark': f'{h["bark"]}-bark'} if 'bark' in h['skins'] or (h['kind'] == 'wall' and h['bark'] != skin) else {}), **({'leaf': f'{skin}-leaf'} if 'leaf' in h['skins'] else {}), **({'spray': f'{skin}-spray'} if 'spray' in h['skins'] else {})}
    LIST.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in out.items()) + '\n}\n', encoding='utf8', newline='\n')
    print(f'{len(out)} plants, {sum(sum(v["tris"]) for v in out.values())} triangles')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    raw = pathlib.Path(args[1])
    if args[0] == 'models':
        models(raw, args[2:])
    elif args[0] == 'skins':
        skins(raw)
    else:
        listed(raw)
