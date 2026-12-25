"""A quick look at frames without a browser: python tools/frames/look.py out.png higan flame ... --faces=folder

Each one is shown as small as at the table first (45 px, on dark and on light, then only its black outline), then large."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.dont_write_bytecode = True
ART = json.loads((ROOT / 'src' / 'ui' / 'frameArt.json').read_text('utf8'))
CUT = [(0.14, 0), (1, 0), (1, 0.86), (0.86, 1), (0, 1), (0, 0.14)]


def worn(name, face, size, bg, black=False):
    """The frame on a picture `size` px wide."""
    full = round(size * 1.6)
    im = Image.new('RGBA', (full, full), bg)

    def avatar(p):
        m = Image.new('L', (size * 4, size * 4), 0)
        ImageDraw.Draw(m).polygon([(x * size * 4, y * size * 4) for x, y in CUT], fill=255)
        p.putalpha(m.resize((size, size), Image.LANCZOS))
        return p

    def lay(z):
        for a in ART[name]:
            if a['at'] != z or a.get('move') in ('blink', 'pulse', 'rise') or black and a.get('move') in ('glint', 'drift', 'slide', 'steam', 'glow'):
                continue
            p = Image.open(ROOT / 'public' / 'frames' / f"{a['f']}.webp").convert('RGBA')
            if a.get('cells'):
                p = p.crop((0, 0, p.width // a['cells'], p.height))
            x, y, w, h = (v / 100 * full for v in a['box'])
            p = p.convert('RGBa').resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS).convert('RGBA')
            if black:
                p = Image.merge('RGBA', (*[Image.new('L', p.size, 0)] * 3, p.getchannel('A')))
            if a.get('clip'):
                q = Image.new('RGBA', im.size)
                q.paste(p, (round(x), round(y)))
                p = Image.new('RGBA', im.size)
                o = (full - size) // 2
                p.paste(q.crop((o, o, o + size, o + size)), (o, o))
                x = y = 0
            im.alpha_composite(p, (round(x), round(y)))

    lay(0)
    if not black:
        im.alpha_composite(avatar(Image.open(face).convert('RGBA').resize((size, size), Image.LANCZOS)), ((full - size) // 2,) * 2)
    lay(1)
    return im


if __name__ == '__main__':
    out, *names = [a for a in sys.argv[1:] if not a.startswith('--faces=')]
    faces = sorted(Path(next(a[8:] for a in sys.argv if a.startswith('--faces='))).glob('*.png'), key=lambda p: int(p.stem))
    cells = []
    for i, n in enumerate(names):
        w = Image.new('RGBA', (900, 372), '#331520')
        w.paste('#fff1dc', (520, 0, 900, 372))
        f = faces[(i * 3) % 14]
        for j, (bg, black) in enumerate((('#331520', 0), ('#fff1dc', 0), ('#ffffff', 1))):
            w.paste(worn(n, f, 45, bg, black).resize((136, 136), Image.BICUBIC).crop((6, 6, 130, 130)), (0, j * 124))
        w.paste(worn(n, f, 248, '#331520'), (136, 0))
        w.paste(worn(n, f, 248, '#fff1dc'), (522, 0))
        ImageDraw.Draw(w).text((140, 358), n, fill='#ffffff')
        cells.append(np.asarray(w.convert('RGB')))
    if len(cells) % 2:
        cells.append(np.zeros_like(cells[0]))
    Image.fromarray(np.vstack([np.hstack(cells[i : i + 2]) for i in range(0, len(cells), 2)])).save(out)
