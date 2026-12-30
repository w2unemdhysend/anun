# Which way does green point in the picture? p = slope to the right, q = slope along green. In a height field dp/dUP == dq/dRIGHT, so the correlation is + when green is up, - when it is down.
import glob, os, numpy as np
from PIL import Image
def look(f):
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 127.5 - 1
    if max(a.shape) > 1100: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    z = np.maximum(a[..., 2], 0.3) if a[..., 2].mean() > 0.5 else 1.0
    p, q = a[..., 0] / z, a[..., 1] / z
    up = lambda m: np.roll(m, 1, 0) - np.roll(m, -1, 0)
    right = lambda m: np.roll(m, -1, 1) - np.roll(m, 1, 1)
    x, y = up(p).ravel(), right(q).ravel()
    k = (np.abs(x) < 0.5) & (np.abs(y) < 0.5)
    x, y = x[k], y[k]
    return float((x * y).mean() / np.sqrt((x * x).mean() * (y * y).mean() + 1e-12))
for title, g in (('surfaces', 'public/textures/vatra/*/normal.webp'), ('bodies', 'public/vatra/3d/*-n.webp'), ('grove', 'public/textures/vatra/grove/*-n.webp')):
    r = [(os.path.basename(os.path.dirname(f)) if title == 'surfaces' else os.path.basename(f)[:-7], look(f)) for f in sorted(glob.glob(g))]
    print(title, len(r), 'up', sum(v > 0.05 for _, v in r), 'down', sum(v < -0.05 for _, v in r)); print('  ', ' '.join(f'{n} {v:+.2f}' for n, v in r))
