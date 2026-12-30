"""Corners of figures that look nowhere (a normal of no length) get the one of the faces around them.

  python scripts/vatra/mend.py            says which files have any
  python scripts/vatra/mend.py --write    and mends them
"""
import gzip
import json
import math
import pathlib
import struct
import sys

import numpy as np

FOLDER = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'vatra' / '3d'
CORNER = np.dtype([('p', '<i2', 3), ('j', 'u1'), ('b', 'u1'), ('n', 'i1', 3), ('k', 'u1'), ('t', '<u2', 2)])


def mend(path, write):
    raw = bytearray(gzip.decompress(path.read_bytes()))
    long = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + long])
    if 'joints' not in head:
        return 0
    at, bad = 4 + long, 0
    for q in head['lods']:
        a = np.frombuffer(raw, CORNER, q['verts'], at)
        f = np.frombuffer(raw, '<u2' if q['wide'] == 2 else '<u4', q['faces'] * 3, at + q['verts'] * CORNER.itemsize).reshape(-1, 3)
        at += q['verts'] * CORNER.itemsize + math.ceil(q['faces'] * 3 * q['wide'] / 4) * 4
        none = np.abs(a['n'].astype(int)).sum(1) == 0
        if not none.any():
            continue
        bad += int(none.sum())
        p = a['p'].astype(float)
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        # A corner on both sides of something thin sees two faces that cancel out: the greatest of them decides.
        n = np.zeros_like(p)
        for i in np.nonzero(none)[0]:
            mine = c[(f == i).any(1)]
            k = mine.sum(0)
            if np.linalg.norm(k) < 0.2 * np.linalg.norm(mine, axis=1).max(initial=1e-9):
                k = mine[np.linalg.norm(mine, axis=1).argmax()] if len(mine) else np.array([0, 1.0, 0])
            n[i] = k / max(np.linalg.norm(k), 1e-9) if np.linalg.norm(k) > 1e-9 else (0, 1, 0)
        a['n'][none] = np.round(n[none] * 127).astype(np.int8)
    if bad and write:
        path.write_bytes(gzip.compress(bytes(raw), 9, mtime=0))
    return bad


if __name__ == '__main__':
    for path in sorted(FOLDER.glob('*.bin')):
        try:
            bad = mend(path, '--write' in sys.argv)
        except (ValueError, KeyError) as e:
            print('SKIP', path.name, e)
            continue
        if bad:
            print(path.name, bad)
