"""Builds public/textures from its sources. Needed only when a source or a recipe changes; the results are committed.

    python -I scripts/textures.py <pbr folder> <hdr folder>

<pbr folder>  1K maps of https://pbr.corysimmons.com saved as <id>_albedo.png, <id>_normal.png and <id>_arm.png
<hdr folder>  panoramas from the lighting folder of https://github.com/corysimmons/pbr

The nine drawings come from figma-export/threejs_textures_pack and are never changed. Needs Pillow and NumPy.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PACK = ROOT / 'figma-export' / 'threejs_textures_pack'
OUT = ROOT / 'public' / 'textures'
LUMA = np.array([0.2126, 0.7152, 0.0722])


def load(path, size=None):
    im = Image.open(path).convert('RGB')
    if size and im.size != size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im).astype(np.float64) / 255


def save(a, name, quality=86):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(a).save(path, 'WEBP', quality=quality, method=6, alpha_quality=95)
    print(f'{name:44} {a.shape[1]}x{a.shape[0]} {path.stat().st_size // 1024:5} kB')


def soft(a, sigma):
    """Gaussian blur that wraps around, so whatever tiled before still does."""
    h, w = a.shape[:2]
    f = np.exp(-2 * (np.pi * sigma) ** 2 * (np.fft.fftfreq(h)[:, None] ** 2 + np.fft.fftfreq(w)[None] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * (f[..., None] if a.ndim == 3 else f), axes=(0, 1)))


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ the nine drawings


def drawings():
    grey = lambda n, size: load(PACK / n, size).max(2)
    rgb = lambda g: np.repeat(np.clip(g, 0, 1)[..., None], 3, 2)
    # Pure black has to stay pure black: these are masks and light.
    clean = lambda g: np.clip((g - 0.02) / 0.96, 0, 1)
    save(rgb(clean(grey('01_arcane_runic_ring.jpg', (1024, 1024)))), 'arcane/rune_ring_emissive.webp', 82)
    save(rgb(clean(grey('02_cyberpunk_hud_ring.jpg', (1024, 1024)))), 'cyber/circuit_ring_emissive.webp', 82)
    save(petal(), 'sakura/petal_sprite.webp', 90)

    planet = load(PACK / '04_exoplanet_albedo_2to1.jpg', (2048, 1024))
    sky = load(PACK / '05_deep_space_skybox_2to1.jpg', (2048, 1024))
    save(wrapped(planet, 40), 'orbital/planet_albedo.webp', 84)
    save(wrapped(sky, 40), 'orbital/nebula_sky.webp', 90)

    save(rgb(clean(grey('06_raindrop_ripple_centered.jpg', (512, 512)))), 'lofi/rain_ripple_sprite.webp')
    save(rgb(grey('07_specular_foil_pattern.jpg', (512, 512))), 'shared/card_foil_pattern.webp', 74)
    save(rgb(clean(grey('08_energy_shockwave_ring.jpg', (512, 512)))), 'shared/fx_shockwave_ring.webp', 84)
    save(rgb(clean(grey('09_radial_light_spark.jpg', (256, 256)))), 'shared/fx_spark_soft.webp', 90)


def petal():
    """Cuts the petal out of black. The rim was blended with that black, so its colour is taken from further inside."""
    a = load(PACK / '03_sakura_petal.jpg')
    cover = smooth(0.1, 0.42, a.max(2))
    # Only the petal: specks of compression noise in the black are far from it.
    cover *= smooth(0.02, 0.2, soft((a.max(2) > 0.3).astype(float), 3))
    solid = (smooth(0.75, 1, soft((a.max(2) > 0.35).astype(float), 3)) > 0.5).astype(float)
    colour, weight = a * solid[..., None], solid
    fill = colour.copy()
    known = solid.copy()
    for s in (2, 4, 8, 16, 32, 64, 128):
        c, w = soft(colour, s), soft(weight, s)
        grow = (known < 0.5) & (w > 0.02)
        fill[grow] = c[grow] / w[grow][:, None]
        known[grow] = 1
    fill[known < 0.5] = colour.sum((0, 1)) / weight.sum()
    ys, xs = np.where(cover > 0.02)
    pad = 26
    cy, cx = (ys.min() + ys.max()) // 2, (xs.min() + xs.max()) // 2
    half = max(np.ptp(ys), np.ptp(xs)) // 2 + pad
    box = (cx - half, cy - half, cx + half, cy + half)
    size = (512, 512)
    # Shrunk with its colours already spread past the edge, so no black can bleed in.
    c = np.asarray(Image.fromarray((np.clip(fill, 0, 1) * 255).astype(np.uint8)).crop(box).resize(size, Image.LANCZOS)) / 255
    k = np.asarray(Image.fromarray((cover * 255).astype(np.uint8)).crop(box).resize(size, Image.LANCZOS)) / 255
    return np.dstack([c, smooth(0.03, 0.97, k)])


def wrapped(a, n):
    """Hides the seam of a panorama: near the edge both sides fade into what the other side shows."""
    out = a.copy()
    w = a.shape[1]
    for i in range(n):
        k = 0.5 * (1 - i / n) ** 2
        out[:, i] = a[:, i] * (1 - k) + a[:, w - 1 - i] * k
        out[:, w - 1 - i] = a[:, w - 1 - i] * (1 - k) + a[:, i] * k
    return out


# ------------------------------------------------------------------ materials


def normals(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    # OpenGL: green looks up the picture, rows run down it.
    return -dx, dy


def cells(size, grid, seed, jitter=0.36):
    """Irregular stones that tile: distance to the nearest joint and a random number per stone."""
    rng = np.random.default_rng(seed)
    pts = np.array([((i + 0.5 + rng.uniform(-jitter, jitter) + (j % 2) * 0.5) / grid, (j + 0.5 + rng.uniform(-jitter, jitter)) / grid) for j in range(grid) for i in range(grid)])
    ids = np.arange(len(pts))
    allp = np.concatenate([pts + (dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    alli = np.tile(ids, 9)
    yy, xx = np.mgrid[:size, :size] / size
    d1 = np.full((size, size), 9.0)
    d2 = d1.copy()
    who = np.zeros((size, size), int)
    for p, i in zip(allp, alli):
        if not (-0.35 < p[0] < 1.35 and -0.35 < p[1] < 1.35):
            continue
        d = np.hypot(xx - p[0], yy - p[1])
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        who = np.where(near, i, who)
        d1 = np.where(near, d, d1)
    return (d2 - d1) * grid, rng.uniform(0, 1, len(pts))[who], d1 * grid


def material(src, name, out, *, flat=0.8, blotch=60, contrast=1.0, bump=3.0, metal=None, rough=None, tone=None, clean=False, relief=None, stones=None, normal_only=False, size=1024):
    a = load(src / f'{name}_albedo.png')
    n = load(src / f'{name}_normal.png') * 2 - 1
    arm = load(src / f'{name}_arm.png')
    mean = a.mean((0, 1))
    if clean:
        # Rust and bare spots: anything whose hue or brightness is far from the metal gives way to its surroundings.
        base = np.median(a, (0, 1))
        hue = np.abs(a / a.sum(2, keepdims=True) - base / base.sum()).sum(2)
        spot = np.clip(soft(np.maximum(smooth(0.045, 0.1, hue), 1 - smooth(0.35, 0.75, arm[..., 2])), 3) * 1.8, 0, 1)[..., None]
        a = a * (1 - spot) + base * (0.96 + 0.08 * (a @ LUMA)[..., None]) * spot
        arm = arm * (1 - spot) + np.median(arm, (0, 1)) * spot
        n = n * (1 - 0.7 * spot)
        mean = base
    # Large blotches are what gives a repeated texture away.
    a = mean + (a - (soft(a, blotch) - mean) * flat - mean) * contrast
    rough_map = arm[..., 1] - (soft(arm[..., 1], blotch) - arm[..., 1].mean()) * flat
    ao = arm[..., 0]
    nx, ny = n[..., 0] * bump, n[..., 1] * bump
    if relief is not None:
        hx, hy = normals(relief, 26)
        nx, ny = nx + hx, ny + hy
        a = a * (0.86 + 0.28 * relief)[..., None]
        rough_map = rough_map + (0.5 - relief) * 0.16
    if stones is not None:
        gap, pick, _ = stones
        joint = smooth(0.03, 0.14, gap)
        dome = smooth(0.0, 0.5, gap)
        hx, hy = normals(joint * 0.75 + dome * 0.25, 20)
        nx, ny = nx * joint + hx, ny * joint + hy
        a = a * (0.7 + 0.6 * pick)[..., None] * (0.3 + 0.7 * joint)[..., None]
        ao = ao * (0.35 + 0.65 * joint)
        rough_map = rough_map + (pick - 0.5) * 0.18 + (1 - joint) * 0.2
    if tone is not None:
        a = a * (np.array(tone) / a.mean((0, 1)))
    if rough is not None:
        rough_map = rough_map - rough_map.mean() + rough
    nz = np.ones_like(nx)
    vec = np.dstack([nx, ny, nz])
    vec /= np.linalg.norm(vec, axis=2, keepdims=True)
    if size != 1024:
        shrink = lambda m: np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)) / 255
        a, vec = shrink(a), shrink(vec * 0.5 + 0.5) * 2 - 1
        ao, rough_map = shrink(ao), shrink(rough_map)
    save(vec * 0.5 + 0.5, f'pbr/{out}/normal.webp', 76)
    if normal_only:
        return
    save(a, f'pbr/{out}/albedo.webp', 84)
    met = np.full_like(ao, metal if metal is not None else 0)
    save(np.dstack([ao, np.clip(rough_map, 0.04, 1), met]), f'pbr/{out}/arm.webp', 82)


def materials(src):
    # A hammer leaves shallow bowls that meet in soft ridges.
    _, _, near = cells(1024, 12, 5, 0.42)
    hammered = np.clip(near / 0.9, 0, 1.2) ** 2
    material(src, 'palletwalnut', 'walnut', bump=3.4, contrast=1.15)
    material(src, 'palletcedar', 'cedar', bump=3.4)
    material(src, 'palletpitch', 'timber', bump=4)
    material(src, 'brass', 'brass', clean=True, flat=1, blotch=14, contrast=0.6, bump=1, metal=1, rough=0.3, relief=soft(hammered, 5))
    material(src, 'gabbrov', 'flagstone', bump=3, stones=cells(1024, 5, 11), flat=0.9)
    material(src, 'brake', 'carbon', flat=1, blotch=5, contrast=1.5, bump=4, rough=0.42)
    material(src, 'bore', 'titanium', clean=True, flat=1, blotch=6, contrast=0.8, bump=1.6, metal=1, rough=0.34)
    material(src, 'rivettitanium', 'hull', clean=True, flat=1, blotch=12, contrast=0.9, bump=3, metal=1, rough=0.4)
    material(src, 'kevlar', 'felt', flat=0.95, bump=5, rough=0.92)
    material(src, 'mantle', 'baize', flat=0.95, bump=5, rough=0.9)
    material(src, 'skingraphite', 'leather', flat=0.8, bump=5, rough=0.5)
    material(src, 'nylonssand', 'linen', bump=4, normal_only=True, size=512)


# ------------------------------------------------------------------ panoramas


def read_hdr(path):
    data = path.read_bytes()
    at = data.index(b'\n\n') + 2
    end = data.index(b'\n', at)
    _, h, _, w = data[at:end].split()
    h, w = int(h), int(w)
    p = np.frombuffer(data, np.uint8)
    i = end + 1
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        i += 4
        for ch in range(4):
            x = 0
            while x < w:
                n = int(p[i])
                if n > 128:
                    out[y, x:x + n - 128, ch] = p[i + 1]
                    x += n - 128
                    i += 2
                else:
                    out[y, x:x + n, ch] = p[i + 1:i + 1 + n]
                    x += n
                    i += n + 1
    e = out[..., 3].astype(float)
    return out[..., :3] * np.where(e > 0, 2.0 ** (e - 136), 0)[..., None]


def write_hdr(a, name):
    """A flat Radiance file: small enough without the run-length packing, and every reader knows it."""
    top = np.maximum(a.max(2), 1e-9)
    e = np.ceil(np.log2(top))
    m = np.clip(a / (2.0 ** e)[..., None] * 256, 0, 255)
    rgbe = np.dstack([m, np.where(top > 1e-8, e + 128, 0)]).astype(np.uint8)
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    h, w = a.shape[:2]
    path.write_bytes(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n'.encode() + rgbe.tobytes())
    print(f'{name:44} {w}x{h} {path.stat().st_size // 1024:5} kB')


def panoramas(src):
    for name, out in (('studio_small_09', 'studio'), ('venice_sunset', 'sunset')):
        a = read_hdr(src / f'{name}.hdr')
        h, w = a.shape[:2]
        k = w // 256
        a = a[: h // k * k, : w // k * k].reshape(h // k, k, w // k, k, 3).mean((1, 3))
        # A bare sun turns into fireflies in a blurred reflection.
        top = a.max(2, keepdims=True)
        a = a * np.minimum(1, 40 / np.maximum(top, 1e-6))
        # Average brightness 1, so boards can be balanced against each other.
        area = np.cos((np.arange(a.shape[0]) + 0.5) / a.shape[0] * np.pi - np.pi / 2)[:, None]
        a = a / ((a @ LUMA) * area).mean() * area.mean()
        write_hdr(a, f'env/{out}.hdr')


if __name__ == '__main__':
    drawings()
    materials(Path(sys.argv[1]))
    panoramas(Path(sys.argv[2]))
