"""Steel, leather, cloth and bone were baked into the figures. This lays them down as pictures, too, half as large. python -I scripts/vatra/fetch_worn.py"""
import pathlib

from PIL import Image

HOME = pathlib.Path(__file__).resolve().parent / 'materials'
OUT = pathlib.Path(__file__).resolve().parents[2] / 'public/textures/vatra'
for name in ('steel', 'leather', 'cloth', 'bone'):
    (OUT / name).mkdir(exist_ok=True)
    kb = 0
    for kind, quality in (('albedo', 78), ('normal', 78), ('roughness', 55), ('ao', 55), ('metallic', 60)):
        file = HOME / name / f'{kind}.webp'
        if file.exists():
            to = 512 if kind in ('albedo', 'normal') else 256
            im = Image.open(file).convert('RGB' if kind in ('albedo', 'normal') else 'L').resize((to, to), Image.LANCZOS)
            im.save(OUT / name / f'{kind}.webp', quality=quality, method=6)
            kb += (OUT / name / f'{kind}.webp').stat().st_size / 1024
    print(name, round(kb), 'KB')
