"""Pieces of gear: made like the heroes (plates.py), but every piece is a mesh of its own and all of them share one set of pictures.

A piece is made once and kept in a folder of its own; `build.py` lays all of them into the atlas. What the pictures say:

  c   the colour. Cloth is painted pale and takes its colour in the game from whoever wears it (see KINDS).
  n   slopes, and how open the place is (as for the heroes).
  m   rough, metal, where an ember glows, and (alpha: 1 none, 0.25 all) where the metal of the trimming lies: iron, silver or gold, as rare as the piece is.
"""
import json
import math
import pathlib
import subprocess
import sys
import time

import cv2
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
import plates as P  # noqa: E402
from plates import f32, lerp, step  # noqa: E402

#: What a sheet is made of, as far as the game tints it. The order is known to src/games/vatra/art/gearMeshes.ts.
KINDS = ('plain', 'cloth', 'second', 'steel', 'skin', 'hair', 'leather', 'lit')
#: All pieces know the same joints in the same order, so that those of one hero can be put behind each other. In gearMeshes.ts as well.
JOINTS = ('hips', 'chest', 'head', 'waist', 'neck', 'cloak', 'cloak1', 'cloak2', 'cloak3', 'robe', 'robe_r', 'robe_l', 'hem_r', 'hem_l', 'tab', 'tab1',
          'arm_r', 'arm_l', 'sleeve_r', 'sleeve_l', 'fore_r', 'fore_l', 'hand_r', 'hand_l', 'pad_r', 'pad_l', 'thigh_r', 'thigh_l', 'knee_r', 'knee_l', 'shin_r', 'shin_l', 'foot_r', 'foot_l',
          'off', 'hang', 'orb1', 'orb2', 'orb3')
PAD = 3
#: Dots of the pictures for one metre.
DOTS = 640.0


def lay_out(sizes, side):
    """Rectangles into a square: where each goes, or None if there is no room."""
    sky = [(0, 0, side)]
    out = [None] * len(sizes)
    for i in sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0])):
        w, h = sizes[i][0] + 2 * PAD, sizes[i][1] + 2 * PAD
        best = None
        for k in range(len(sky)):
            x = sky[k][0]
            if x + w > side:
                break
            y, j, left = 0, k, w
            while left > 0:
                y = max(y, sky[j][1])
                left -= sky[j][2]
                j += 1
            if y + h <= side and (best is None or (y + h, x) < best[:2]):
                best = y + h, x, y
        if best is None:
            return None
        top, x, y = best
        out[i] = x + PAD, y + PAD
        new = []
        for sx, sy, sw in sky:
            if sx + sw <= x or sx >= x + w:
                new.append((sx, sy, sw))
                continue
            if sx < x:
                new.append((sx, sy, x - sx))
            if sx + sw > x + w:
                new.append((x + w, sy, sx + sw - x - w))
        new.append((x, top, w))
        sky = sorted(new)
    return out


def cracks(d, size=0.085, wide=0.0021, whole=0.50, seed=0, where=1.0, deep=0.00012):
    """A net of thin cracks that hang together. Without an ember nobody sees them."""
    e = P.cells(d.at + 0.37 * seed + d.luck, size, 1)
    k = P.noise(d.at + seed + d.luck, size * 1.7, 401, 3)
    w = wide * np.clip(0.75 + 1.9 * (k - whole + 0.5), 0, 1.7)
    hot = step(w + 0.0005, w * 0.30, e) * step(0.12, 0.6, w / wide) * where
    d.h -= (hot * deep).astype(f32)
    d.ember = np.maximum(d.ember, np.clip(hot, 0, 1)).astype(f32)


class Piece(P.Figure):
    """kind: what the sheets that follow are made of. crack: how an ember shows in them (None: not at all)."""

    def __init__(self, name, faces=(2600, 560), seed=1, dots=1.0, far=0.22, pose=None):
        super().__init__(name, 0, faces, dict(pose=pose or {}, far=far), seed)
        self.dots = DOTS * dots
        self.kind, self.crack = 'plain', None
        #: For what is held: where it is when the hand has it, and where when both hands are needed. (joint, matrix)
        self.held = self.tucked = None
        #: The stones that are set into it: (joint, matrix, size).
        self.stones = []

    def add(self, joint, f, dress, *a, kind=None, crack='', **kw):
        q = super().add(joint, f, dress, *a, **kw)
        q.kind = KINDS.index(kind or self.kind)
        q.crack = self.crack if crack == '' else crack
        return q

    # ------------------------------------------------ pictures

    def _paint(self, q, tol, light):
        d = self._dots(q, tol)
        d.ember = np.zeros(d.u.shape, f32)
        q.dress(d)
        if q.crack:
            q.crack(d)
        slope = self._slopes(q, d, tol)
        r = 1 if q.closed else 0
        d.open = light[q.y:q.y + q.h, q.x - r:q.x + q.w + r]
        col, rough, metal, own = d.paint()
        # The metal of the trimming is whatever says 'gold' and has nothing over it.
        trim = np.zeros(d.u.shape, f32)
        for stuff, k, kw in d.layers:
            trim = lerp(trim, 1.0 if stuff == 'gold' and not kw.get('keep') else 0.0, k)
        glow = own if q.kind == KINDS.index('lit') else d.ember
        cave = np.clip(1 - np.clip(-d.near / 0.0011, 0, 1) * 0.55, 0, 1)
        rgb = np.clip(col, 0, 1)
        rgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - 0.055)
        flat = lambda *a: np.stack([np.broadcast_to(np.asarray(x, f32), d.u.shape) for x in a], -1)
        out = []
        for a in (np.concatenate([rgb, d.alpha[..., None]], -1), np.concatenate([slope * 0.5 + 0.5, (d.open * cave)[..., None]], -1), flat(rough, metal, np.clip(glow, 0, 1), 1 - 0.75 * trim)):
            if q.closed:
                a = np.pad(a[:, 1:-1], ((0, 0), (PAD, PAD), (0, 0)), 'wrap')
                a = np.pad(a, ((PAD, PAD), (0, 0), (0, 0)), 'edge')
            else:
                a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), 'edge')
            out.append(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8))
        return out

    def make(self, keep):
        """Meshes, light in corners and pictures of this one piece, into `keep`/NAME.npz."""
        began = time.time()
        keep = pathlib.Path(keep)
        keep.mkdir(parents=True, exist_ok=True)
        for q in self.sheets:
            self._measure(q)
            q.w, q.h = max(4, round(q.wide * self.dots * q.share)), max(4, round(q.long * self.dots * q.share))
        side = 128
        while (spots := lay_out([(q.w, q.h) for q in self.sheets], side)) is None:
            side += 64
        self.side = side
        for q, (q.x, q.y) in zip(self.sheets, spots):
            pass
        for q in self.sheets:
            for j in (*(q.chain[1] if q.chain else ()), q.joint, q.mirror, q.second and q.second[0]):
                if j and j not in JOINTS:
                    raise ValueError(f'{self.name}: {j} is no joint of the gear')
        joints = list(JOINTS)
        tol = self._tolerance(self.faces[0], False)
        lods = [self._mesh(tol, False, joints), self._mesh(self._tolerance(self.faces[1], True), True, joints)]
        # Which sheet each record belongs to: they come in the order of the sheets.
        for coarse, (rec, _) in enumerate(lods):
            i = 0
            for q in self.sheets:
                if coarse and q.small:
                    continue
                for _ in range(len(q.copies) * (2 if q.mirror else 1)):
                    rec[i]['sheet'] = q.i
                    i += 1
            assert i == len(rec)
        rec, tri = lods[0]
        tmp = keep / f'{self.name}-light.npz'
        cat = lambda k: np.concatenate([r[k] for r in rec]).astype(f32)
        used = sorted({r['j'] for r in rec})
        np.savez(tmp, p=cat('p'), n=cat('n'), t=cat('t'), j=np.concatenate([np.full(len(r['p']), used.index(r['j']), np.int32) for r in rec]), first=np.concatenate([np.full(len(r['p']), r['first']) for r in rec]), tri=tri.astype(np.int32), names=np.array(used), pose=json.dumps(self.pose or {}))
        png = tmp.with_suffix('.png')
        r = subprocess.run([P.BLENDER, '-b', '--factory-startup', '-P', str(HERE.parent / 'plates_blender.py'), '--', 'light', str(tmp), str(png), str(side // 2)], capture_output=True, text=True)
        if not png.exists():
            raise RuntimeError(r.stdout[-1500:] + r.stderr[-1500:])
        # A bake of few rays is full of grains: a filter that keeps edges takes them out and leaves the corners.
        raw = np.asarray(Image.open(png).convert('L'), np.uint8)
        raw = cv2.bilateralFilter(raw, 5, 26, 2.2)
        light = cv2.resize(raw, (side, side), interpolation=cv2.INTER_LINEAR).astype(f32) / 255
        png.unlink()
        tmp.unlink()
        out = dict(sizes=np.array([(q.w, q.h) for q in self.sheets]))
        for q in self.sheets:
            for k, a in zip('CNM', self._paint(q, tol, light)):
                out[f'{k}{q.i}'] = a
        for l, (rec, tri) in enumerate(lods):
            sheet = np.concatenate([np.full(len(r['p']), r['sheet'], np.int32) for r in rec])
            at = np.array([(q.x, q.y) for q in self.sheets], f32)
            out[f'p{l}'], out[f'n{l}'], out[f'f{l}'], out[f's{l}'] = np.concatenate([r['p'] for r in rec]).astype(f32), np.concatenate([r['n'] for r in rec]).astype(f32), tri.astype(np.int32), sheet
            # Places in the picture of its own sheet, in dots.
            out[f't{l}'] = np.concatenate([r['t'] for r in rec]).astype(f32) * side - at[sheet]
            out[f'j{l}'] = np.concatenate([r['links'][0] if r['links'] else np.full(len(r['p']), joints.index(r['j'])) for r in rec]).astype(np.uint8)
            out[f'b{l}'] = np.concatenate([r['links'][1] if r['links'] else np.full(len(r['p']), joints.index(r['j2']) if r['j2'] else 0) for r in rec]).astype(np.uint8)
            out[f'k{l}'] = np.concatenate([np.round(r['part'] * 31) for r in rec]).astype(np.uint8)
            out[f'w{l}'] = np.array([q.kind for q in self.sheets], np.uint8)[sheet]
        out['dots'] = self.dots
        np.savez_compressed(keep / f'{self.name}.npz', **out)
        print('MADE', self.name, 'triangles', [len(t) for _, t in lods], 'sheets', len(self.sheets), 'picture', side, round(time.time() - began, 1), 's', flush=True)
