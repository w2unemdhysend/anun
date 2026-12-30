"""Makes the tiling pictures several lands share out of the scans brought by fetch.py. python -I scripts/vatra/fetch_tiles.py RAW [NAME ...] [--to DIR]
  public/textures/vatra/<name>/albedo.webp      sRGB
                              normal.webp       slopes, green is up
                              roughness.webp    white is rough
                              ao.webp           white is open
                              height.webp       white is on top
                              metallic.webp     only where there is bare metal"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

args = sys.argv[1:]
OUT = pathlib.Path(args.pop()) if '--to' in args else pathlib.Path(__file__).resolve().parents[2] / 'public'
args = [a for a in args if a != '--to']
RAW, OUT = pathlib.Path(args[0]), OUT / 'textures/vatra'
SIZE = 1024
GREY = np.array([0.2126, 0.7152, 0.0722], np.float32)

# src: the scan, a lower case name is from Poly Haven, others are from ambientCG. hue: what it is on average, linear, as a player sees it by
# white light. keep: how much its spots differ from that in colour. contrast: how much in lightness. flat: how much of the wide light and
# dark patches goes, which give away that a picture repeats. rough: from, to. bump: how steep. over: other scans laid into it, see `lay`.
SETS = json.loads((pathlib.Path(__file__).parent / 'fetch_tiles.json').read_text(encoding='utf-8'))
WEIGHT = {'albedo': 80, 'normal': 80, 'roughness': 55, 'ao': 60, 'height': 70, 'metallic': 60}


def linear(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - 0.055)


def blur(a, s):
    return ndimage.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s, mode='wrap')


def even(a, low=1, high=99):
    lo, hi = np.percentile(a[::4, ::4], (low, high))
    return np.clip((a - lo) / max(hi - lo, 1e-5), 0, 1)


def clouds(seed, wide):
    """Soft chance without a seam, 0 to 1. wide: how many spots lie side by side."""
    n = np.random.default_rng(seed).standard_normal((SIZE, SIZE))
    f = np.hypot(np.fft.fftfreq(SIZE)[:, None], np.fft.fftfreq(SIZE)[None]) * SIZE
    return even(np.fft.ifft2(np.fft.fft2(n) * np.exp(-((f / wide) ** 2)) / (1 + f) ** 0.6).real, 0.5, 99.5).astype(np.float32)


def grain(raw, name):
    """Reads the pictures of a scan as numbers from 0 to 1, SIZE wide."""
    old = name[0].islower()
    home = raw / ('polyhaven' if old else 'ambientcg') / name
    names = {'colour': 'diffuse', 'normal': 'nor_gl', 'rough': 'rough', 'ao': 'ao', 'height': 'displacement'} if old else {'colour': 'color', 'normal': 'normalgl', 'rough': 'roughness', 'ao': 'ambientocclusion', 'height': 'displacement', 'metal': 'metalness'}
    got = {}
    for kind, file in names.items():
        path = home / f'{file}.jpg'
        if path.exists():
            im = Image.open(path).convert('RGB' if kind in ('colour', 'normal') else 'L')
            a = np.asarray(im.resize((SIZE, SIZE), Image.LANCZOS), np.float32) / 255
        elif kind in ('rough', 'ao') and (home / 'arm.jpg').exists():
            a = np.asarray(Image.open(home / 'arm.jpg').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), np.float32)[..., 1 if kind == 'rough' else 0] / 255
        else:
            a = None
        got[kind] = a
    got['colour'] = linear(got['colour'])
    n = got['normal'] * 2 - 1
    got['slope'] = n[..., :2] / np.maximum(n[..., 2:], 0.25)
    got['height'] = even(got['height'], 0.5, 99.5)
    if got['ao'] is None:
        h = got['height']
        got['ao'] = np.clip(1 - np.maximum(blur(h, 14) - h, 0) * 1.6 - np.maximum(blur(h, 4) - h, 0) * 1.6, 0.25, 1)
    return got


def toned(s, plan):
    """Gives a scan the colour it has here."""
    c = s['colour']
    light = c @ GREY
    flat = plan.get('flat', 0.6)
    if flat:
        even_ = blur(light, 90) / light.mean()
        c = c / np.maximum(even_, 0.2)[..., None] ** flat
        light = c @ GREY
    k, keep = plan.get('contrast', 1), plan.get('keep', 0.6)
    bright = np.maximum(light / light.mean(), 1e-3) ** k
    own = c / c.reshape(-1, 3).mean(0)
    own = own / np.maximum(own @ GREY, 1e-3)[..., None]
    out = np.array(plan['hue'], np.float32) * bright[..., None] * np.maximum(1 + (own - 1) * keep, 0.02)
    out *= (np.array(plan['hue']) @ GREY) / (out @ GREY).mean()
    s['colour'] = np.clip(out, 0.004, 0.86)
    lo, hi = plan.get('rough', (0.5, 0.95))
    s['rough'] = lo + (hi - lo) * even(s['rough'], 2, 98)
    s['slope'] = s['slope'] * plan.get('bump', 1)
    return s


def turned(s, plan):
    """Another width: `times` (1, 2, 4) puts so many of it side by side. quarter: turned by 90 degrees."""
    n = plan.get('times', 1)
    if n > 1:
        for k, a in s.items():
            if a is None:
                continue
            small = np.stack([np.asarray(Image.fromarray(a[..., i]).resize((SIZE // n, SIZE // n), Image.BOX)) for i in range(a.shape[2])], 2) if a.ndim == 3 else np.asarray(Image.fromarray(a.astype(np.float32)).resize((SIZE // n, SIZE // n), Image.BOX))
            s[k] = np.tile(small, (n, n, 1) if a.ndim == 3 else (n, n))
    if plan.get('quarter'):
        for k, a in s.items():
            if a is not None:
                s[k] = np.rot90(a, axes=(0, 1)).copy()
        x, y = s['slope'][..., 0].copy(), s['slope'][..., 1].copy()
        s['slope'] = np.stack([-y, x], 2)
    return s


def lay(s, o, seed):
    """Lays another scan into it. where: low = into the joints, high = on top, patch = in spots. much: how much of it."""
    t = turned(toned(grain(RAW, o['src']), o), o)
    h = blur(s['height'], 2)
    n = clouds(seed, o.get('spots', 6))
    where = {'low': 1 - h, 'high': h, 'patch': np.full_like(h, 0.5)}[o['where']]
    # The rim follows the stones that lie on top, no soft fade.
    m = where * o.get('clings', 0.62) + n * 0.55 + (t['height'] - 0.5) * o.get('crisp', 0.35)
    edge = np.quantile(m, 1 - o['much'])
    m = np.clip((m - edge) / o.get('soft', 0.06) + 0.5, 0, 1).astype(np.float32)
    m = m * m * (3 - 2 * m)
    w = m[..., None]
    shade = np.clip(1 - (blur(m, 5) - m) * 0.9, 0.35, 1)
    s['colour'] = s['colour'] * (1 - w) + t['colour'] * w
    rise = o.get('rise', 0.12)
    s['slope'] = s['slope'] * (1 - w * o.get('hides', 0.85)) + t['slope'] * w
    bump = blur(m, 1.5) * rise * 26
    s['slope'] = s['slope'] - np.stack([np.roll(bump, -1, 1) - np.roll(bump, 1, 1), -(np.roll(bump, -1, 0) - np.roll(bump, 1, 0))], 2)
    s['rough'] = s['rough'] * (1 - m) + t['rough'] * m
    s['ao'] = (s['ao'] * (1 - m) + t['ao'] * m) * shade
    s['height'] = s['height'] * (1 - m * 0.7) + (t['height'] * 0.5 + 0.4) * m * 0.7 + m * rise
    if s.get('metal') is not None:
        s['metal'] = s['metal'] * (1 - m)
    return s


def make(name, plan):
    s = turned(toned(grain(RAW, plan['src']), plan), plan)
    for i, o in enumerate(plan.get('over', [])):
        s = lay(s, o, sum(map(ord, name)) + i * 13)
    # Dark at the bottom of joints, lighter where feet and rain rub.
    h = even(s['height'], 0.5, 99.5)
    s['colour'] = s['colour'] * (1 - plan.get('dirt', 0.25) * np.clip(blur(h, 5) - h, 0, 0.5)[..., None] * 3)
    if 'wet' in plan:
        s['rough'] = np.clip(s['rough'] - plan['wet'] * np.clip(0.62 - h, 0, 1) * 1.6, 0.1, 1)
    slope = s['slope']
    n = np.dstack([slope, np.ones((SIZE, SIZE), np.float32)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    home = OUT / name
    home.mkdir(parents=True, exist_ok=True)
    out = {'albedo': srgb(s['colour']), 'normal': n * 0.5 + 0.5, 'roughness': s['rough'], 'ao': s['ao'], 'height': h}
    if s.get('metal') is not None and plan.get('metal'):
        out['metallic'] = np.clip(s['metal'] * plan['metal'], 0, 1)
    size, kb = plan.get('size', SIZE), {}
    for kind, a in out.items():
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
        to = size if kind in ('albedo', 'normal') else size // 2
        if to != SIZE:
            im = im.resize((to, to), Image.LANCZOS)
        q = WEIGHT[kind] + plan.get('finer', 0)
        # Noisy ground costs the most and shows the least of it.
        while True:
            im.save(home / f'{kind}.webp', quality=q, method=6)
            kb[kind] = round((home / f'{kind}.webp').stat().st_size / 1024)
            if kb[kind] <= {'albedo': 205, 'normal': 205}.get(kind, 50) or q <= 35:
                break
            q -= 5
    print(f'{name:16}', sum(kb.values()), 'KB', kb, 'light', round(float((s['colour'] @ GREY).mean()), 3), flush=True)


if __name__ == '__main__':
    for name, plan in SETS.items():
        if not args[1:] or name in args[1:]:
            make(name, plan)
