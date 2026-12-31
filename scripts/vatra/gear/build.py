"""Makes the pieces of gear and lays all of them into one set of pictures.

python scripts/vatra/gear/build.py make KEEP NAME ... | all     each piece into KEEP/NAME.npz (one Blender each, four at a time)
python scripts/vatra/gear/build.py lay KEEP OUT                 all of them into OUT/NAME.bin and OUT/gear-{c,n,m}[-half|-low].webp
"""
import concurrent.futures
import gzip
import json
import pathlib
import struct
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from piece import JOINTS, KINDS, PAD, lay_out  # noqa: E402

SIDE = 4096


def words(f):
    """What a piece says besides its mesh: where it is held, and where the stones in it sit (joint, matrix, size)."""
    out = {}
    flat = lambda m: [round(float(x), 4) for x in np.asarray(m)[:3].T.ravel()]
    for k in ('held', 'tucked'):
        if getattr(f, k):
            out[k] = [getattr(f, k)[0], flat(getattr(f, k)[1])]
    if f.stones:
        out['stones'] = [[JOINTS.index(j), flat(m), r] for j, m, r in f.stones]
    return out


def spots_of(q, many=5):
    """Where something may grow out of a piece: open places that look outwards, far from each other. Joint, place, direction."""
    p, n, k, w, j = q['p0'], q['n0'], q['k0'], q['w0'], q['j0']
    t, s = q['t0'], q['s0']
    open_ = np.zeros(len(p))
    for i in range(len(q['sizes'])):
        mine = s == i
        a = q[f'N{i}'][..., 2]
        x, y = (np.clip(np.round(t[mine] + PAD).astype(int), 0, (a.shape[1] - 1, a.shape[0] - 1))).T
        open_[mine] = a[y, x] / 255
    good = (k <= 2) & (open_ > 0.80) & np.isin(w, [KINDS.index(x) for x in ('steel', 'cloth', 'second', 'leather', 'plain')])
    if good.sum() < 3:
        return []
    at = np.flatnonzero(good)
    # Steel first, and what looks up or aside rather than down.
    like = 0.05 + 0.10 * (w[at] == KINDS.index('steel')) + 0.05 * np.clip(n[at, 2], -0.5, 1)
    out, far = [], np.full(len(at), 0.4)
    for _ in range(many):
        i = int(np.argmax(np.minimum(far, 0.25) + like))
        a = at[i]
        out.append([int(j[a]), *(round(float(x), 4) for x in (*p[a], *n[a]))])
        away = np.linalg.norm(p[at] - p[a], axis=1) + 0.3 * (j[at] != j[a])
        far = np.minimum(far, away)
    return out


def lay(keep, out):
    import wear
    keep, out = pathlib.Path(keep), pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    have = {n: np.load(keep / f'{n}.npz') for n in wear.PIECES if (keep / f'{n}.npz').exists()}
    print('missing', [n for n in wear.PIECES if n not in have])
    sizes = np.concatenate([q['sizes'] for q in have.values()])
    scale, spots = 1.0, None
    while True:
        now = np.maximum(3, np.round(sizes * scale)).astype(int)
        spots = lay_out([tuple(s) for s in now], SIDE)
        if spots:
            break
        scale *= 0.985
    print('scale', round(scale, 3), 'full to', round(max(y + s[1] for (x, y), s in zip(spots, now)) / SIDE, 3), 'covered', round(float((now[:, 0] * now[:, 1]).sum()) / SIDE ** 2, 3))
    # Only as high as it is full: the card keeps every dot of it.
    high = min(SIDE, -(-(max(y + s[1] for (x, y), s in zip(spots, now)) + PAD) // 64) * 64)
    C, N, M = np.zeros((high, SIDE, 4), np.uint8), np.zeros((high, SIDE, 3), np.uint8), np.zeros((high, SIDE, 4), np.uint8)
    C[..., :3], C[..., 3], N[..., :2], N[..., 2], M[...] = 40, 255, 128, 255, (200, 0, 0, 255)
    i, total = 0, 0
    for name, q in have.items():
        count = len(q['sizes'])
        at, was = np.array(spots[i:i + count]), q['sizes']
        size = now[i:i + count]
        for k in range(count):
            x, y = at[k]
            w, h = size[k]
            for sheet, a in ((C, q[f'C{k}']), (N, q[f'N{k}']), (M, q[f'M{k}'])):
                # Made smaller with every dot counted, the border goes along.
                if scale < 1:
                    a = cv2.resize(a[PAD:-PAD, PAD:-PAD], (int(w), int(h)), interpolation=cv2.INTER_AREA)
                    a = cv2.copyMakeBorder(a, PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE)
                sheet[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = a.reshape(h + 2 * PAD, w + 2 * PAD, -1)
        head = {'form': 2, 'scale': 0, 'lods': [], **words(wear.build(name)), 'spots': spots_of(q)}
        reach = max(float(np.abs(q['p0']).max()), float(np.abs(q['p1']).max())) * 1.001
        head['scale'] = reach
        blob = b''
        for l in (0, 1):
            p, n, s = q[f'p{l}'], q[f'n{l}'], q[f's{l}']
            a = np.zeros(len(p), dtype=[('p', '<i2', 3), ('j', 'u1'), ('b', 'u1'), ('n', 'i1', 3), ('k', 'u1'), ('t', '<u2', 2)])
            a['p'] = np.clip(np.round(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1) / reach * 32767), -32767, 32767)
            a['n'] = np.round(np.clip(np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1), -1, 1) * 127)
            t = q[f't{l}'] / was[s] * size[s] + at[s]
            a['t'] = np.round(np.clip(t / (SIDE, high), 0, 1) * 65535)
            a['j'], a['b'], a['k'] = q[f'j{l}'], q[f'b{l}'], q[f'k{l}'] | (q[f'w{l}'] << 5)
            f = q[f'f{l}'].astype('<u2')
            head['lods'].append({'verts': len(p), 'faces': len(f), 'wide': 2})
            blob += a.tobytes() + f.tobytes()
            blob += b'\0' * (-len(blob) % 4)
        text = json.dumps(head).encode()
        text += b' ' * (-len(text) % 4)
        raw = gzip.compress(struct.pack('<I', len(text)) + text + blob, 9, mtime=0)
        (out / f'{name}.bin').write_bytes(raw)
        total += len(raw)
        if '--again' in sys.argv:
            print(name, len(head['spots']), 'spots', len(head.get('stones', ())), 'stones')
        i += count
    # Around every sheet its own colours go on: nothing foreign comes in when it is seen from afar.
    def spread(a, mask):
        img, m = a.copy(), mask.copy()
        k = np.ones((3, 3), np.uint8)
        for _ in range(8):
            big = cv2.dilate(m, k)
            grown = cv2.dilate(img * (m[..., None] > 0), k)
            img = np.where(((big > 0) & (m == 0))[..., None], grown.reshape(img.shape), img)
            m = big
        return img
    used = np.zeros((high, SIDE), np.uint8)
    for (x, y), (w, h) in zip(spots, now):
        used[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = 255
    C[..., :3] = spread(C[..., :3], used)
    N, M = spread(N, used), spread(M, used)

    def save(a, name, side, quality):
        b = a if side == SIDE else cv2.resize(a, (side, side * high // SIDE), interpolation=cv2.INTER_AREA)
        # exact: colours under holes are kept, or their edges would turn black from afar.
        Image.fromarray(b).save(out / name, quality=quality, method=6, exact=True)
        return (out / name).stat().st_size
    kb = {
        'c': save(C, 'gear-c.webp', SIDE, 82), 'n': save(N, 'gear-n.webp', SIDE, 78), 'm': save(M, 'gear-m.webp', SIDE // 2, 80),
        'c-half': save(C, 'gear-c-half.webp', SIDE // 2, 76), 'n-half': save(N, 'gear-n-half.webp', SIDE // 2, 72),
        'c-low': save(C, 'gear-c-low.webp', SIDE // 4, 76), 'm-low': save(M, 'gear-m-low.webp', SIDE // 8, 72),
    }
    print({k: round(v / 1024) for k, v in kb.items()}, 'meshes', round(total / 1024), 'all', round((sum(kb.values()) + total) / 1024 / 1024, 2), 'MB')


if __name__ == '__main__':
    what, *rest = sys.argv[1:]
    if what == 'one':
        import wear
        wear.build(rest[1]).make(rest[0])
    elif what == 'make':
        import wear
        names = list(wear.PIECES) if rest[1:] == ['all'] else [n for n in wear.PIECES if n in rest[1:] or n.split('-')[0] in rest[1:]]

        def one(n):
            r = subprocess.run([sys.executable, '-X', 'utf8', __file__, 'one', rest[0], n], capture_output=True, text=True, encoding='utf-8')
            print((r.stdout.strip() or '') + (f'\nFAILED {n}\n{r.stderr[-1200:]}' if r.returncode else ''), flush=True)
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            list(pool.map(one, names))
    elif what == 'lay':
        lay(*rest[:2])
    elif what == 'kinds':
        print(json.dumps(dict(kinds=KINDS, joints=JOINTS)))
