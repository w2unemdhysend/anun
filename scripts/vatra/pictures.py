"""Makes the game's pictures out of a folder of large PNGs painted for it. python -I scripts/vatra/pictures.py FROM [NAME ...] [--old SHEET] [--to DIR]
  FROM/<anything>/<name>/[<slot>-]<kind>.png  ->  public/textures/vatra/<name>/[<slot>-]<kind>.webp

Surfaces that repeat become 1024 wide. What OpenCV does for them:
  * wide patches of light are evened out, or one would count the tiles on a long wall;
  * an edge that does not meet its other side is laid over it and cut along the way nobody sees (`meet`);
  * colours are made smaller as light and not as numbers, slopes as slopes, and what gets lost of them on the way makes the surface rougher,
    so nothing glitters from far away;
  * where nothing says how open a surface is, that is reckoned from its height.
Sheets with many pictures (SHEETS) stay as sharp as they are, and lose the empty space around each picture. Windows get lead that stands out and
panes that lean a little, each its own way. The outline of a window goes to src/games/vatra/stage/lancet.json.

Stains get two more rows: what the sheet before (--old, 4 by 4) had and the new one has not. See src/games/vatra/stage/stains.ts.
Needs OpenCV and NumPy."""
import json
import pathlib
import sys

import cv2
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
TILE = 1024
# How many pictures lie side by side and one below the other, and how large one of them becomes. None: the whole of it is used.
SHEETS = {'decals': (4, 4, None), 'glass': (4, 2, (384, 944)), 'banners': (4, 2, (328, 880)), 'doors': (4, 2, None), 'panels': (4, 2, None), 'pottery': (2, 2, None)}
# Rough ice is the same on cliffs and on spires, so it lies there only once.
NAMES = {'glacier/rock': 'deep-ice/', 'glacier/growth': None}
# By how much the light of a surface grows, so that lands that have been lit for the one before stay as they are.
GAIN = {'trim-slate': 1.45, 'trim-basalt': 1.09}
# Which pictures of the old sheet of stains are kept: two long cracks, soot above a torch, a puddle. Then four heaps of ash.
KEPT = (1, 2, 4, 9, 12, 13, 14, 15)
WEIGHT = {'albedo': 80, 'normal': 80, 'roughness': 55, 'ao': 60, 'height': 70, 'metallic': 60, 'emissive': 78}


def linear(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).astype(np.float32)


def bent(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-7) ** (1 / 2.4) - 0.055).astype(np.float32)


def blur(a, s, wrap):
    e = min(int(s * 3) + 1, a.shape[0] - 1, a.shape[1] - 1)
    q = cv2.copyMakeBorder(a, e, e, e, e, cv2.BORDER_WRAP if wrap else cv2.BORDER_REPLICATE)
    return cv2.GaussianBlur(q, (0, 0), s)[e:-e, e:-e]


def area(a, w, h):
    return a if a.shape[:2] == (h, w) else cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)


def read(path, kind):
    """Colours as light, slopes as slopes, everything else 0 to 1. Channels are red, green, blue."""
    a = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)
    if kind in ('albedo', 'emissive'):
        a = cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA if a.shape[2] == 4 else cv2.COLOR_BGR2RGB)
        a[..., :3] = linear(a[..., :3])
        return a[..., :3] if a.shape[2] == 4 and a[..., 3].min() > 0.98 else a
    if kind == 'normal':
        n = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2RGB) * 2 - 1
        return n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-4)
    return a if a.ndim == 2 else a[..., 0]


# ---------------------------------------------------------------- what repeats

def even(c, much=0.8):
    """Takes wide patches of light and dark out of a tile."""
    g = c @ np.float32([0.2126, 0.7152, 0.0722])
    wide = blur(g, c.shape[0] / 9, True)
    print(f'    wide light {wide.std() / g.mean():.3f}', end='')
    c = c * ((g.mean() / np.maximum(wide, 1e-4)) ** much)[..., None]
    g = c @ np.float32([0.2126, 0.7152, 0.0722])
    print(f' -> {blur(g, c.shape[0] / 9, True).std() / g.mean():.3f}')
    return c


def seam(c):
    """By how much the first row and the last one differ, against the worst two neighbours inside."""
    g = bent(area(c, TILE, TILE)) @ np.float32([0.3, 0.55, 0.15])
    return float(np.abs(g[0] - g[-1]).mean() / np.abs(np.diff(g, axis=0)).mean(1).max())


def meet(maps):
    """Lays the lower edge of a tile over its upper one, where they look most alike, and cuts along the way that is seen least."""
    c = maps['albedo']
    n = c.shape[0]
    g = blur(bent(c) @ np.float32([0.3, 0.55, 0.15]), 1.5, True)
    best = None
    for k in range(48, 420, 4):
        d = float(np.mean((g[:k] - g[n - k:]) ** 2)) * (1 + 0.25 * k / 420)
        if best is None or d < best[0]:
            best = (d, k)
    k = best[1]
    cost = blur(np.abs(g[:k] - g[n - k:]), 2, False) ** 2 + 1e-5
    cost[: k // 8] += 0.05
    cost[-(k // 8):] += 0.05
    # From left to right: the way must come back to where it began, or it would show at the side.
    middle = cost.sum(1).argmin()
    cost[np.abs(np.arange(k) - middle) > 2, :3] += 1
    cost[np.abs(np.arange(k) - middle) > 2, -3:] += 1
    total = cost.copy()
    for x in range(1, n):
        was = np.pad(total[:, x - 1], 1, constant_values=np.inf)
        total[:, x] += np.minimum(np.minimum(was[:-2], was[1:-1]), was[2:])
    way = np.zeros(n, np.int32)
    way[-1] = total[:, -1].argmin()
    for x in range(n - 2, -1, -1):
        lo = max(way[x + 1] - 1, 0)
        way[x] = lo + total[lo:way[x + 1] + 2, x].argmin()
    # 1 below the cut: there the upper edge is seen.
    mask = np.clip((np.arange(k)[:, None] - way[None]) / 10 + 0.5, 0, 1).astype(np.float32)
    out = {}
    for kind, a in maps.items():
        m = mask if a.ndim == 2 else mask[..., None]
        a = np.concatenate([a[n - k:] * (1 - m) + a[:k] * m, a[k:n - k]])
        out[kind] = cv2.resize(a, (n, n), interpolation=cv2.INTER_CUBIC)
    print(f'    an edge laid over {k} of {n} dots')
    return out


def lighter(c, k):
    c = c * k
    # The brightest spots bend towards white instead of being cut off.
    return np.where(c > 0.7, 0.7 + 0.3 * (1 - np.exp(-(c - 0.7) / 0.3)), c)


def open_of(h, wrap):
    lo, hi = np.percentile(h, (0.5, 99.5))
    h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)
    low = sum(np.maximum(blur(h, s, wrap) - h, 0) * k for s, k in ((3, 1.2), (9, 1.2), (24, 0.8)))
    return np.clip(1 - low, 0.25, 1)


def tile(maps, name):
    for turned in (False, True):
        side = {k: np.swapaxes(a, 0, 1) for k, a in maps.items()} if turned else maps
        q = seam(side['albedo'])
        if q > 1.2:
            side = meet(side)
            print(f'    seam {q:.2f} -> {seam(side["albedo"]):.2f}')
            maps = {k: np.ascontiguousarray(np.swapaxes(a, 0, 1)) for k, a in side.items()} if turned else side
    maps['albedo'] = even(maps['albedo'])
    if name in GAIN:
        maps['albedo'] = lighter(maps['albedo'], GAIN[name])
    maps = smaller(maps, TILE, TILE)
    if 'height' in maps and 'ao' not in maps:
        maps['ao'] = open_of(maps['height'], True)
    return maps


def smaller(maps, w, h):
    out = {k: area(a, w, h) for k, a in maps.items()}
    if 'normal' in out:
        long = np.linalg.norm(out['normal'], axis=2)
        out['normal'] = out['normal'] / np.maximum(long[..., None], 1e-4)
        if 'roughness' in out:
            lost = np.clip((1 - long) / np.maximum(long, 1e-3), 0, 0.5)
            out['roughness'] = np.clip((out['roughness'] ** 4 + lost) ** 0.25, 0, 1)
    return out


# ---------------------------------------------------------------- sheets

def cells(a, wide, high):
    h, w = a.shape[0] // high, a.shape[1] // wide
    return [a[k * h:(k + 1) * h, i * w:(i + 1) * w] for k in range(high) for i in range(wide)]


def together(parts, wide):
    return np.concatenate([np.concatenate(parts[i:i + wide], 1) for i in range(0, len(parts), wide)])


def filled(c):
    """What is clear has a colour, too, and it must not creep in at the edges."""
    a = c[..., 3]
    solid = np.uint8(a > 0.97)
    solid = cv2.erode(solid, np.ones((3, 3), np.uint8))
    _, near = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    y, x = np.nonzero(solid)
    look = np.zeros((near.max() + 1, 3), np.float32)
    look[near[y, x]] = c[y, x, :3]
    rgb = look[near]
    rgb = np.where(solid[..., None] > 0, c[..., :3], blur(rgb, 1.2, False))
    return np.dstack([rgb, a])


def cropped(maps, wide, high, size):
    """Every picture with its outline in the middle of its cell. Gives back where the outline lies in there."""
    w, h = size
    mask = [np.uint8(c[..., 3] > 0.5) for c in cells(maps['albedo'], wide, high)]
    boxes = [cv2.boundingRect(max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)) for m in mask]
    out = {}
    for kind, a in maps.items():
        fill = (0, 0, 1) if kind == 'normal' else 0
        parts = []
        for c, (x, y, bw, bh) in zip(cells(a, wide, high), boxes):
            q = np.zeros((h, w) + c.shape[2:], np.float32) + np.float32(fill) if c.ndim == 3 and kind == 'normal' else np.zeros((h, w) + c.shape[2:], np.float32)
            # Its middle and its upper edge stay where they are.
            left, top = x + bw // 2 - w // 2, y + bh // 2 - h // 2
            c = cv2.copyMakeBorder(c, 64, 64, 64, 64, cv2.BORDER_REPLICATE)
            q[:] = c[top + 64:top + 64 + h, left + 64:left + 64 + w]
            parts.append(q)
        out[kind] = together(parts, wide)
    return out, boxes, mask


def leaded(maps, wide, high):
    """Lead that stands out of a window, and panes that lean a little, each its own way."""
    luck = np.random.default_rng(7)
    normals, rough, lead_all = [], [], []
    for c, e in zip(cells(maps['albedo'], wide, high), cells(maps['emissive'], wide, high)):
        h, w = c.shape[:2]
        rgb = bent(c[..., :3])
        shine = bent(e[..., :3]).max(2)
        grey = cv2.GaussianBlur(np.minimum(rgb.max(2), shine + 0.12), (0, 0), 0.8)
        # Thin and dark between two panes, and without a hue of its own.
        dark = cv2.morphologyEx(grey, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
        lead = np.uint8((dark > 0.1) & (grey < 0.4)) | np.uint8(grey < 0.09) & np.uint8(cv2.GaussianBlur(grey, (0, 0), 3) < 0.2)
        inside = np.uint8(c[..., 3] > 0.5)
        rim = inside - cv2.erode(inside, np.ones((11, 11), np.uint8))
        lead = cv2.morphologyEx((lead | rim) & inside, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        lead = cv2.medianBlur(lead, 5) | rim
        n, _, stats, _ = cv2.connectedComponentsWithStats(lead, connectivity=8)
        _, label = cv2.connectedComponents(lead, connectivity=8)
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] < 90:
                lead[label == i] = 0
        deep = cv2.distanceTransform(lead, cv2.DIST_L2, 5)
        r = 4.0
        came = np.sqrt(np.clip(1 - (1 - np.clip(deep / r, 0, 1)) ** 2, 0, 1)) * r * 0.9
        came = cv2.GaussianBlur(came, (0, 0), 0.9)
        panes, label = cv2.connectedComponents(1 - lead, connectivity=4)
        lean = luck.normal(0, 0.05, (panes, 2)).astype(np.float32)
        tilt = cv2.GaussianBlur(lean[label], (0, 0), 1.2) * (1 - lead)[..., None]
        # Old glass is never level.
        waves = cv2.resize(luck.normal(0, 1, (h // 24, w // 24)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * 1.1
        relief = came + waves * (1 - lead) + (grey - cv2.GaussianBlur(grey, (0, 0), 2)) * 3
        gx, gy = cv2.Scharr(relief, cv2.CV_32F, 1, 0) / 32, cv2.Scharr(relief, cv2.CV_32F, 0, 1) / 32
        q = np.dstack([-gx + tilt[..., 0], gy + tilt[..., 1], np.ones_like(gx)])
        normals.append(q / np.linalg.norm(q, axis=2, keepdims=True))
        soft = cv2.GaussianBlur(lead.astype(np.float32), (0, 0), 0.7)
        rough.append(np.clip(0.13 + 0.5 * soft + 0.12 * np.abs(waves), 0, 1))
        lead_all.append(soft)
    maps['normal'], maps['roughness'], maps['metallic'] = together(normals, wide), together(rough, wide), together(lead_all, wide)
    maps['emissive'] = maps['emissive'][..., :3] * (1 - maps['metallic'][..., None])
    return maps


def outline(mask, box, size):
    """The left half of a window, from its foot to its point: metres across (its width is 1) and up from its foot."""
    x, y, w, h = box
    big = cv2.GaussianBlur(cv2.resize(mask * 255, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC), (0, 0), 4)
    line = max(cv2.findContours(np.uint8(big > 127), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)[:, 0].astype(np.float32) / 4
    line = line[line[:, 0] <= x + w / 2 + 0.3]
    line = line[np.argsort(-line[:, 1])]
    up = [(y + h - v) / w for v in np.linspace(y + h, y, 200)]
    across = [float(np.median(line[np.abs(line[:, 1] - v) < 1.6][:, 0].min()) if np.any(np.abs(line[:, 1] - v) < 1.6) else x + w / 2) for v in np.linspace(y + h, y, 200)]
    across = [(x + w / 2 - a) / w for a in across]
    across[-1] = 0
    curve = np.float32([[a * 1000, u * 1000] for a, u in zip(across, up)])
    keep = cv2.approxPolyDP(curve.reshape(-1, 1, 2), 3.5, False)[:, 0] / 1000
    keep[0] = (0.5, 0)
    print(f'    an outline of {len(keep)} corners, {h / w:.3f} times as high as wide')
    return {'high': round(h / w, 4), 'cell': [round(w / size[0], 4), round(h / size[1], 4)], 'half': [[round(float(a), 4), round(float(b), 4)] for a, b in keep]}


def stains(new, old):
    each = new.shape[1] // 4
    a = read(old, 'albedo')
    a[..., :3] *= a[..., 3:]
    a = cv2.resize(a, (each * 4, each * 4), interpolation=cv2.INTER_CUBIC)
    a = np.clip(a, 0, 1)
    a[..., :3] = np.clip(a[..., :3] / np.maximum(a[..., 3:], 1e-3), 0, 1)
    before = cells(a, 4, 4)
    return np.concatenate([new, together([before[k] for k in KEPT], 4)])


def sheet(maps, name, old):
    wide, high, size = SHEETS[name]
    if maps['albedo'].shape[2] == 4:
        maps['albedo'] = filled(maps['albedo'])
    h, w = maps['albedo'].shape[:2]
    if w > 2048:
        maps = smaller(maps, 2048, 2048 * h // w)
    if name == 'glass':
        maps = leaded(maps, wide, high)
    if size:
        maps, boxes, mask = cropped(maps, wide, high, size)
        if name == 'glass':
            (ROOT / 'src/games/vatra/stage/lancet.json').write_text(json.dumps(outline(mask[0], boxes[0], size)) + '\n', encoding='utf-8', newline='\n')
            maps['albedo'] = maps['albedo'][..., :3]
        else:
            print('   ', name, 'fills', [round(float(np.mean([b[2 + i] for b in boxes])) / size[i], 4) for i in (0, 1)], 'of its cell')
    if name == 'decals' and old:
        maps['albedo'] = stains(maps['albedo'], old)
    if 'height' in maps and 'ao' not in maps:
        maps['ao'] = open_of(maps['height'], False)
    return maps


# ---------------------------------------------------------------- files

def save(a, to, kind):
    if kind == 'normal':
        a = a * 0.5 + 0.5
    elif kind in ('albedo', 'emissive'):
        a = np.dstack([bent(a[..., :3])] + ([a[..., 3]] if a.shape[2] == 4 else []))
        a = cv2.cvtColor(a.astype(np.float32), cv2.COLOR_RGBA2BGRA if a.shape[2] == 4 else cv2.COLOR_RGB2BGR)
    if kind == 'normal':
        a = a[..., ::-1]
    q = np.uint8(np.clip(a, 0, 1) * 255 + 0.5)
    to.parent.mkdir(parents=True, exist_ok=True)
    if q.ndim == 3 and q.shape[2] == 4:
        # OpenCV throws away the colour of what is clear, so Pillow writes these.
        from PIL import Image
        Image.fromarray(cv2.cvtColor(q, cv2.COLOR_BGRA2RGBA)).save(to, 'WEBP', quality=WEIGHT[kind], method=6, exact=True)
    else:
        cv2.imwrite(str(to), q, [cv2.IMWRITE_WEBP_QUALITY, WEIGHT[kind]])
    print(f'{to.parent.name}/{to.name} {q.shape[1]}x{q.shape[0]} {to.stat().st_size // 1024} KB', flush=True)


def main():
    args = sys.argv[1:]
    out = pathlib.Path(args.pop(args.index('--to') + 1)) if '--to' in args else ROOT / 'public'
    old = args.pop(args.index('--old') + 1) if '--old' in args else None
    args = [a for a in args if a not in ('--to', '--old')]
    home, wanted = pathlib.Path(args[0]), set(args[1:])
    groups = {}
    for path in sorted(home.rglob('*.png')):
        kind = path.stem.rsplit('-', 1)[-1]
        if kind in WEIGHT and (not wanted or path.parent.name in wanted):
            groups.setdefault((path.parent.name, path.stem[: -len(kind)]), {})[kind] = path
    for (name, slot), files in groups.items():
        to = NAMES.get(f'{name}/{slot[:-1]}', f'{name}/{slot}')
        if to is None:
            continue
        print(f'{name}/{slot}')
        maps = {k: read(p, k) for k, p in files.items()}
        maps = sheet(maps, name, old) if name in SHEETS else tile(maps, name)
        for kind, a in maps.items():
            # The game never asks for the clay: it is baked into the jars.
            home = ROOT / 'scripts/vatra/materials' if name == 'pottery' and out == ROOT / 'public' else out / 'textures/vatra'
            save(a, home / f'{to}{kind}.webp', kind)


main()
