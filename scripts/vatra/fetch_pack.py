"""Makes the pictures of the families baked by fetch_models.py. python -I scripts/vatra/fetch_pack.py OUT FAMILY [FAMILY ...] [--to DIR]
Stone is brought to one grey of the same lightness: a land gives it its colour. The rest keeps its own.
  <family>-albedo.webp   sRGB
  <family>-normal.webp   normals in the space of the model, n * 0.5 + 0.5, y up
  <family>-orm.webp      occlusion, roughness, metal"""
import json
import pathlib
import shutil
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

args = sys.argv[1:]
ROOT = pathlib.Path(args.pop()) if '--to' in args else pathlib.Path(__file__).resolve().parents[2] / 'public'
args = [a for a in args if a != '--to']
PICTURES, MODELS = ROOT / 'textures/vatra/models', ROOT / 'assets/vatra/models'
# How much of its own colour a family keeps, and how light it is in the middle (linear).
STONE = {'cliffs': (0.3, 0.2), 'rocks': (0.16, 0.2), 'statues': (0.15, 0.3)}
# How far its spots may lie from the middle, in natural logarithms.
LOUD = 0.36
# What was too new, too bright or of the wrong earth: its mean colour, and how much of its own is left. Metal is left as it is.
OLD = ((0.078, 0.058, 0.041), 0.5)
WAX = ((0.46, 0.37, 0.24), 0.5)
TONE = {
    'barrel-broken': OLD, 'stave-a': OLD, 'stave-b': OLD, 'stave-c': OLD, 'bucket': ((0.07, 0.053, 0.039), 0.5), 'table': ((0.066, 0.046, 0.031), 0.6),
    'shield': ((0.062, 0.047, 0.036), 0), 'candles-a': WAX, 'candles-b': WAX, 'candles-c': WAX,
}
# Painted with a sign we do not want: the paint is gone, only the boards are left.
BARE = {'shield': 0.12}
WEIGHT = {'albedo': 78, 'normal': 82, 'orm': 72}


def srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, None) ** (1 / 2.4) - 0.055)


def spread(a, there):
    """Fills what lies between the islands with the nearest colour, so that small mips stay clean."""
    near = ndimage.distance_transform_edt(~there, return_distances=False, return_indices=True)
    return a[near[0], near[1]]


def picture(a, to, quality, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(to, quality=quality, method=6)
    return round(to.stat().st_size / 1024)


out = pathlib.Path(args[0])
for name in args[1:]:
    colour, orm, normal, shade, who = (np.load(out / f'{name}-{kind}.npy').astype(np.float32) for kind in ('colour', 'orm', 'normal', 'shade', 'who'))
    who = np.rint(who[..., 0] * 255).astype(int)
    # Where no ray met the scan nothing was drawn: that is filled from around, like the room between the islands.
    there = (who > 0) & (np.linalg.norm(normal * 2 - 1, axis=2) > 0.5) & (normal.max(axis=2) > 0.02)
    if name in STONE:
        keep, light = STONE[name]
        for n in np.unique(who[there]):
            mine = who == n
            c = colour[mine]
            grey = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            mean = max(np.median(grey), 1e-4)
            # Spots of lichen and rust stay lighter or darker, but not louder than on the others. Their colour goes, and that of the whole stone, too.
            loud = np.log(np.maximum(grey, 1e-3) / mean)
            calm = np.exp(loud * min(1, LOUD / max(loud.std(), 1e-3)))
            own = c / np.maximum(grey, 1e-3)[:, None]
            own /= own.mean(0)
            colour[mine] = (1 + (own - 1) * keep) * calm[:, None] * light
        colour = np.clip(colour, 0.015, 0.85)
    for n, id in enumerate((out / f'{name}.txt').read_text().split(), 1):
        if id in TONE:
            hue, keep = np.array(TONE[id][0], np.float32), TONE[id][1]
            mine = (who == n) & there & (orm[..., 2] < 0.5)
            c = colour[mine]
            grey = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            own = c / np.maximum(grey, 1e-4)[:, None]
            own /= own.mean(0)
            tone = grey / grey.mean()
            if id in BARE:
                tone = np.maximum(tone, 1e-3) ** BARE[id]
                tone *= np.random.default_rng(7).normal(1, 0.05, tone.shape)
                orm[mine, 1] = 0.72 + 0.1 * (orm[mine, 1] - orm[mine, 1].mean())
            colour[mine] = hue * tone[:, None] * (1 + (own - 1) * keep)
    if name == 'things':
        # Brass that nobody has polished for a hundred years.
        metal = np.clip(orm[..., 2:3], 0, 1)
        colour = colour * (1 - 0.42 * metal)
        orm[..., 1] = np.maximum(orm[..., 1], 0.36 * metal[..., 0])
    orm[..., 0] = np.clip(shade[..., 0], 0, 1) ** 0.85
    orm[..., 1] = np.clip(orm[..., 1], 0.5 if name in ('cliffs', 'rocks') else 0.12, 1)
    PICTURES.mkdir(parents=True, exist_ok=True)
    MODELS.mkdir(parents=True, exist_ok=True)
    kb = [
        picture(srgb(spread(colour, there)), PICTURES / f'{name}-albedo.webp', WEIGHT['albedo']),
        picture(spread(normal, there), PICTURES / f'{name}-normal.webp', WEIGHT['normal']),
        picture(spread(orm, there), PICTURES / f'{name}-orm.webp', WEIGHT['orm'], who.shape[0] // 2),
    ]
    for id in (out / f'{name}.txt').read_text().split():
        shutil.copyfile(out / f'{id}.glb', MODELS / f'{id}.glb')
        kb.append(round((out / f'{id}.glb').stat().st_size / 1024))
    print(name, 'pictures', kb[:3], 'models', sum(kb[3:]), 'KB in', len(kb) - 3)

# The list of all models that are there, for the game.
FAMILY = {id: path.stem for path in out.glob('*.txt') for id in path.read_text().split()}
rows = []
for id, family in FAMILY.items():
    file = MODELS / f'{id}.glb'
    if not file.exists():
        continue
    data = file.read_bytes()
    told = json.loads(data[20 : 20 + int.from_bytes(data[12:16], 'little')])
    by = {m['name']: m['primitives'][0] for m in told['meshes']}
    tris = [told['accessors'][by[f'lod{i}']['indices']]['count'] // 3 for i in range(3)]
    at = told['accessors'][by['lod0']['attributes']['POSITION']]
    size = [round(b - a, 2) for a, b in zip(at['min'], at['max'])]
    rows.append(f"  '{id}': {{ family: '{family}', tris: {tris}, size: {size} }},")
if ROOT.name == 'public':
    (ROOT.parent / 'src/games/vatra/art/scanList.ts').write_text(
        "export type Family = 'cliffs' | 'rocks' | 'statues' | 'wood' | 'things';\n/** One scanned model: its sheet, the triangles of its three levels, how wide, high and deep it is in metres. */\n"
        'export interface Scan {\n  family: Family;\n  tris: readonly [number, number, number];\n  size: readonly [number, number, number];\n}\n'
        '/** Written by scripts/vatra/fetch_pack.py. */\nconst LIST = {\n'
        + '\n'.join(rows)
        + '\n} as const satisfies Record<string, Scan>;\nexport type ScanId = keyof typeof LIST;\nexport const SCANS: Readonly<Record<ScanId, Scan>> = LIST;\n',
        encoding='utf-8', newline='\n')
