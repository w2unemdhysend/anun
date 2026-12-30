"""Puts the portraits on a dark ground with embers in it, all that are in DIR. python scripts/vatra/facepack.py DIR"""
import pathlib
import sys

import numpy as np
from PIL import Image

out = pathlib.Path(__file__).resolve().parents[2] / 'public/vatra'
folder = pathlib.Path(sys.argv[1])
y, x = np.mgrid[0:384, 0:384] / 383
warm = np.clip(1 - np.hypot(x - 0.42, (y - 1.05) * 0.9) / 0.95, 0, 1)[..., None] ** 1.6
ground = Image.fromarray((np.array([9, 11, 15]) * (1 - warm) + np.array([122, 52, 16]) * warm).astype(np.uint8)).convert('RGBA')
names = [n for n in ('warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer') if (folder / f'face-{n}.png').exists()]
row = Image.new('RGB', (len(names) * 384, 384))
for i, name in enumerate(names):
    k = Image.alpha_composite(ground, Image.open(folder / f'face-{name}.png').convert('RGBA')).convert('RGB')
    row.paste(k, (i * 384, 0))
    k.resize((256, 256), Image.LANCZOS).save(out / f'face-{name}.webp', quality=86, method=6)
row.save(folder / 'f.png')
