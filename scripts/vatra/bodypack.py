"""Puts baked bodies where the game reads them. python scripts/vatra/bodypack.py DIR NAME ...
DIR is where models.py has written to. Small devices get pictures of half the size, but only of bodies whose pictures are 1024 wide: their names stand in SMALL in stage.ts."""
import pathlib
import shutil
import sys

from PIL import Image

out = pathlib.Path(__file__).resolve().parents[2] / 'public/vatra/3d'
folder = pathlib.Path(sys.argv[1])
total = 0
for name in sys.argv[2:]:
    shutil.copyfile(folder / f'{name}.bin', out / f'{name}.bin')
    wide = 0
    for kind, quality in (('c', 86), ('n', 80), ('m', 80)):
        picture = Image.open(folder / f'{name}-{kind}.webp').convert('RGB')
        wide = max(wide, picture.width)
        # Roughness, metal and light are soft: half is enough for everybody.
        side = min(picture.width, 512) if kind == 'm' else picture.width
        if side != picture.width:
            picture = picture.resize((side, side), Image.LANCZOS)
        picture.save(out / f'{name}-{kind}.webp', quality=quality, method=6)
        if kind != 'm' and wide == 1024:
            picture.resize((512, 512), Image.LANCZOS).save(out / f'{name}-{kind}-s.webp', quality=quality, method=6)
    size = sum(f.stat().st_size for f in out.glob(f'{name}*') if f.stem.split('-')[0] == name)
    total += size
    print(name, wide, round(size / 1024), 'KB', 'small too' if wide == 1024 else '')
print(round(total / 1048576, 2), 'MB')
