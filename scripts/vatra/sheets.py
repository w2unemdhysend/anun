"""Cuts the sheets of sprites.py up, packs the figures close together and writes what the game loads.

python scripts/vatra/sheets.py SHEET_DIR
public/vatra/<name>.webp: colour. <name>-n.webp: which way a surface looks (red, green) and how much it glows (blue).
The same with -s: half as large, for phones. src/games/vatra/view/sheets.json: where every figure is.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parents[2]
OUT, META = HERE / 'public/vatra', HERE / 'src/games/vatra/view/sheets.json'
#: How large the figures end up, as a share of what was drawn.
SHARE = {'knight': 0.86, 'morok': 0.86}
GAP = 3


def spread(rgb, solid, steps=4):
    """Colours run a little over the edge, so that nothing dark creeps in from outside when a picture is made smaller."""
    rgb, solid = rgb.astype(np.float32), solid.copy()
    for _ in range(steps):
        total, count = np.zeros_like(rgb), np.zeros(solid.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            s = np.roll(solid, (dy, dx), (0, 1))
            total += np.roll(rgb, (dy, dx), (0, 1)) * s[..., None]
            count += s
        new = ~solid & (count > 0)
        rgb[new] = total[new] / count[new][:, None]
        solid |= new
    return rgb


def pack(sizes, width):
    """Shelves: the tallest first. Gives the places and the height."""
    order = sorted(range(len(sizes)), key=lambda i: -sizes[i][1])
    at, x, y, row = [None] * len(sizes), 0, 0, 0
    for i in order:
        w, h = sizes[i]
        if x + w + GAP > width:
            x, y, row = 0, y + row + GAP, 0
        at[i] = (x, y)
        x, row = x + w + GAP, max(row, h)
    return at, y + row


def save(image, name, quality):
    image.save(OUT / f'{name}.webp', quality=quality, method=6, alpha_quality=90, exact=True)


def sheet(folder, name):
    info = json.loads((folder / f'{name}.json').read_text())
    look = lambda k: Image.open(folder / f'{name}-{k}.png')
    share = SHARE.get(name, 1.0)
    colour, shape, glow = look('colour').convert('RGBA'), look('shape').convert('RGB'), look('glow').convert('RGB')
    dense = info['dense'] * share
    if share != 1:
        size = (round(colour.width * share), round(colour.height * share))
        # Premultiplied, or the dark outside would come in.
        colour, shape, glow = (k.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA') if k.mode == 'RGBA' else k.resize(size, Image.LANCZOS) for k in (colour, shape, glow))
    c, s, g = np.asarray(colour), np.asarray(shape), np.asarray(glow).max(-1)
    w, h, ax, ay = info['cell']
    many = len(info['steps']) if isinstance(info['steps'], list) else info['steps']
    lines = info['sides'] if isinstance(info['steps'], int) else -(-many // info['columns'])
    boxes = []
    for line in range(lines):
        for col in range(info['columns']):
            if isinstance(info['steps'], list) and line * info['columns'] + col >= many:
                continue
            x0, x1 = round(col * w * dense), round((col + 1) * w * dense)
            y0, y1 = round(line * h * dense), round((line + 1) * h * dense)
            solid = c[y0:y1, x0:x1, 3] > 5
            ys, xs = np.nonzero(solid.any(1))[0], np.nonzero(solid.any(0))[0]
            edge = min(xs[0], ys[0], x1 - x0 - 1 - xs[-1], y1 - y0 - 1 - ys[-1])
            if edge < 2:
                print(f'  {name}: figure {col},{line} touches the edge of its cell')
            a, b, e, f = max(xs[0] - 1, 0), max(ys[0] - 1, 0), min(xs[-1] + 2, x1 - x0), min(ys[-1] + 2, y1 - y0)
            # Metres from the point on the ground to the left and upper edge.
            boxes.append((x0 + a, y0 + b, int(e - a), int(f - b), (x0 + a) / dense - (col * w + ax), ((line + 1) * h - ay) - (y0 + b) / dense))
    area = sum((k[2] + GAP) * (k[3] + GAP) for k in boxes)
    width = next(k for k in (512, 1024, 1536, 2048, 3072, 4096) if k * k >= area * 0.9)
    at, high = pack([k[2:4] for k in boxes], width)
    high = -(-high // 4) * 4
    big, deep = np.zeros((high, width, 4), np.uint8), np.zeros((high, width, 3), np.uint8)
    deep[..., :2] = 128
    for (x, y, bw, bh, *_), (u, v) in zip(boxes, at):
        big[v:v + bh, u:u + bw] = c[y:y + bh, x:x + bw]
        deep[v:v + bh, u:u + bw] = np.dstack([s[y:y + bh, x:x + bw, :2], g[y:y + bh, x:x + bw]])
    solid = big[..., 3] > 127
    rgb = spread(big[..., :3], solid)
    big[..., :3] = np.where(big[..., 3:] > 127, big[..., :3], rgb).clip(0, 255)
    flat = spread(deep[..., :2], solid)
    deep[..., :2] = np.where(solid[..., None], deep[..., :2], flat).clip(0, 255)
    a, b = Image.fromarray(big, 'RGBA'), Image.fromarray(deep, 'RGB')
    save(a, name, 86)
    save(b, f'{name}-n', 84)
    half = (width // 2, high // 2)
    save(a.convert('RGBa').resize(half, Image.BOX).convert('RGBA'), f'{name}-s', 84)
    save(b.resize(half, Image.BOX), f'{name}-n-s', 82)
    r = lambda k: round(float(k), 3)
    return {
        'size': [width, high],
        'dense': r(dense),
        'sides': info['sides'],
        **({'names': info['steps']} if isinstance(info['steps'], list) else {'steps': many}),
        # x, y, width, height in the picture, then left and top in metres.
        'boxes': [[u, v, k[2], k[3], r(k[4]), r(k[5])] for k, (u, v) in zip(boxes, at)],
    }


def ground(folder):
    colour = Image.open(folder / 'floor-colour.png').convert('RGB')
    shape = np.asarray(Image.open(folder / 'floor-shape.png').convert('RGB')).copy()
    # Dark and smooth places are wet: they shine.
    grey = np.asarray(colour.convert('L')).astype(np.float32)
    shape[..., 2] = np.clip(255 - grey * 2.1, 0, 255)
    for name, k, q in (('floor', colour, 82), ('floor-n', Image.fromarray(shape), 84)):
        save(k.resize((1024, 1024), Image.LANCZOS), name, q)
        save(k.resize((512, 512), Image.LANCZOS), f'{name}-s', q)


def fire(folder, name, columns, lines):
    """The end of a round melts into its beginning."""
    a, b = (np.asarray(Image.open(folder / f'{name}{i}.png').convert('RGB')).astype(np.float32) for i in (0, 1))
    n, h, w = columns * lines, a.shape[0] // lines, a.shape[1] // columns
    out = np.zeros_like(a)
    for i in range(n):
        y, x = (i // columns) * h, (i % columns) * w
        cut = np.s_[y:y + h, x:x + w]
        k = i / n
        # Both are light, so their squares add up.
        out[cut] = np.sqrt(b[cut] ** 2 * (1 - k) + a[cut] ** 2 * k)
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8))
    save(img, name, 82)
    save(img.resize((img.width // 2, img.height // 2), Image.BOX), f'{name}-s', 80)


if __name__ == '__main__':
    folder = pathlib.Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    META.parent.mkdir(parents=True, exist_ok=True)
    known = json.loads(META.read_text()) if META.exists() else {}
    names = sys.argv[2:] or [p.stem for p in sorted(folder.glob('*.json'))]
    for name in names:
        if name == 'floor':
            ground(folder)
        elif name == 'blaze':
            fire(folder, 'blaze', 8, 4)
        elif name == 'lick':
            fire(folder, 'lick', 8, 2)
        else:
            known[name] = sheet(folder, name)
            print(name, known[name]['size'], [round((OUT / f'{name}{e}.webp').stat().st_size / 1024) for e in ('', '-n', '-s', '-n-s')], 'KB')
    META.write_text(json.dumps(known, separators=(',', ':')) + '\n')
