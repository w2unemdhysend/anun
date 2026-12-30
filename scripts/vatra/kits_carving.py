"""The carved window of blind tracery (public/textures/vatra/relief, drawn by hand) as real stone.

Its heights are reckoned back from its normals, so the ribs stand out of the wall and throw shadows; its own pictures lie on it.
Around it stands a frame of the same stone as the other carved parts.

blender -b --factory-startup -P kits_carving.py -- FOLDER
Then kits_pack.py -- models FOLDER carving makes the file for the game. The width of the whole picture, WIDE, is written down in stage/glsl.ts as well.
"""
import pathlib
import sys

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import bpy

import kits_core
from kits_city import worn
from kits_core import ROUGH, TRIM, Model, Stone, box_blur, coords, joint, thinned, triangles
from sculpt import f32

PICTURE = pathlib.Path(__file__).resolve().parents[2] / 'public/textures/vatra/relief'
WIDE = 3.2
# The outermost band of the picture is a wall and a flat frame: that is what we build ourselves.
RIM = 106
OPEN = (0.5 - RIM / 1024) * WIDE
BACK, FRONT = 0.045, 0.170


def pixels(name):
    img = bpy.data.images.load(str(PICTURE / name))
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    px = np.empty(w * h * 4, f32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3].astype(np.float64)


def heights():
    """From 0 to 1, rows from above to below."""
    n = pixels('normal.webp') * 2 - 1
    up = np.clip(n[..., 2], 0.15, 1)
    gx, gy = -n[..., 0] / up, n[..., 1] / up
    # Mirrored on both sides it has no seam.
    gx = np.block([[gx, -gx[:, ::-1]], [gx[::-1], -gx[::-1, ::-1]]])
    gy = np.block([[gy, gy[:, ::-1]], [-gy[::-1], -gy[::-1, ::-1]]])
    h, w = gx.shape
    u, v = np.meshgrid(np.fft.fftfreq(w) * 2 * np.pi, np.fft.fftfreq(h) * 2 * np.pi)
    d = u * u + v * v
    d[0, 0] = 1
    f = (-1j * u * np.fft.fft2(gx) - 1j * v * np.fft.fft2(gy)) / d
    f[0, 0] = 0
    # Normals know nothing about whether the whole is level.
    f *= 1 - np.exp(-d * 95 ** 2 / 2) * 0.85
    z = np.real(np.fft.ifft2(f))[:h // 2, :w // 2]
    lo, hi = np.percentile(z[RIM:-RIM, RIM:-RIM], (1.5, 99))
    return np.clip((z - lo) / (hi - lo), 0, 1)


def frame():
    c = Stone((-1.74, -0.40, -0.02), (1.74, 0.14, 3.34), 0.0125)
    mid = WIDE / 2
    x, z = np.abs(c.x), c.z - mid
    q = np.maximum(x, np.abs(z)) - OPEN
    ring = lambda a, b, deep: np.maximum(np.maximum(a - q, q - b), np.maximum(-deep - c.y, c.y - 0.12))
    roll = lambda at, deep, r: np.sqrt((q - at) ** 2 + (c.y + deep) ** 2) - r
    c.add(ring(0.0, 0.26, 0.175))
    c.cut(roll(0.128, 0.215, 0.066), 0.004)
    c.add(roll(0.042, 0.168, 0.040), 0.006)
    c.add(ring(0.196, 0.26, 0.205), 0.004)
    # What rain and dust would run down on: a sill, and a label over it that turns down at its ends.
    c.add(np.maximum(c.box((0, -0.11, 0.075), (1.62, 0.22, 0.075), soft=0.012), (-c.y - 0.20) + (c.z - 0.08) * 0.9), 0.006)
    c.add(np.maximum(c.box((0, -0.12, 3.175), (1.64, 0.19, 0.062), soft=0.012), (-c.y - 0.19) - (3.17 - c.z) * 0.9), 0.004)
    for s in (-1, 1):
        c.add(c.box((s * 1.585, -0.09, 2.86), (0.052, 0.155, 0.27), soft=0.014), 0.006)
        c.add(np.sqrt((c.x - s * 1.585) ** 2 + (c.y + 0.16) ** 2 + ((c.z - 2.58) * 1.2) ** 2) - 0.088, 0.012)
    only = q > 0.005
    for k, at in enumerate((-0.78, -0.12, 0.61)):
        joint(c, np.where(only & (np.abs(z) > OPEN), np.abs(c.x - at - 0.09 * (k % 2)), 9), 0.004, 0.02)
        joint(c, np.where(only & (x > OPEN), np.abs(z - at * 1.05 + 0.07 * np.sign(c.x)), 9), 0.004, 0.02)
    worn(c, 3101, 0.026, 0.45, 0.35)
    c.broken(3107, 0.3, ((1.60, -0.25, 3.17), (0.55, -0.55, 0.62)), 0.09)
    c.broken(3109, 0.3, ((-1.62, -0.27, 0.06), (-0.66, -0.66, -0.2)), 0.08)
    return Model('carving-frame', [c.body(TRIM, 1.0, behind=0.10)], (5200, 1300, 260), 0, back=0.0, far=0.4, floor=False)


def relief(h, want, every):
    a = np.arange(RIM - 5, 1024 - RIM + 6, every)
    j, i = np.meshgrid(a, a)
    k = np.minimum(i, 1023), np.minimum(j, 1023)
    if every > 2:
        h = box_blur(box_blur(h[..., None], every // 2, 0), every // 2, 1)[..., 0]
    p = np.stack([((j + 0.5) / 1024 - 0.5) * WIDE, -(BACK + (FRONT - BACK) * h[k]), (1 - (i + 0.5) / 1024) * WIDE], -1).reshape(-1, 3).astype(f32)
    n = len(a)
    q = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)).ravel()
    t = np.concatenate([np.stack([q, q + n, q + n + 1], 1), np.stack([q, q + n + 1, q + 1], 1)])
    me = bpy.data.meshes.new('relief')
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', p.ravel())
    me.loops.add(len(t) * 3)
    me.loops.foreach_set('vertex_index', t.ravel().astype(np.int32))
    me.polygons.add(len(t))
    me.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    return thinned(me, want)


if __name__ == '__main__':
    folder = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
    kits_core.setup()
    kits_core.make(frame(), folder / 'parts')
    h = heights()
    with np.load(folder / 'parts/carving-frame.npz') as d:
        data = {k: d[k] for k in d.files}
    for n, (want, every) in enumerate(((7000, 2), (1700, 4), (300, 8))):
        me = relief(h, want, every)
        p, t = coords(me), triangles(me)
        # The picture knows the way every point of it looks: the shape itself looks straight out of the wall.
        near = OPEN - np.maximum(np.abs(p[:, 0]), np.abs(p[:, 2] - WIDE / 2))
        dark = np.clip(0.62 + near * 3.2, 0.62, 1)
        more = {'t': t + len(data[f'p{n}']), 'p': p, 'n': np.tile(np.array([[0, -1, 0]], f32), (len(t) * 3, 1)), 'uv': np.full((len(t) * 3, 2), -1, f32), 'm': np.full(len(t), ROUGH, data[f'm{n}'].dtype), 'o': dark.astype(f32), 'w': np.zeros(len(p), f32)}
        for k, v in more.items():
            data[f'{k}{n}'] = np.concatenate([data[f'{k}{n}'], v])
    data['mats'] = np.array([ROUGH, TRIM])
    np.savez_compressed(folder / 'carving.npz', **data)
    print('MADE carving', [len(data[f't{n}']) for n in range(3)], data['p0'].min(0), data['p0'].max(0), flush=True)
