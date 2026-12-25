"""Puts the painted groups of one frame together and writes its files."""
import cv2
import numpy as np

import paint as P
from paint import SIZE, Mat, over  # noqa: F401  (Mat is for the recipes)


class Picture:
    """`back` lies behind the avatar and `front` over it. Whatever moves is a picture of its own."""

    def __init__(self, name, folder):
        self.name, self.folder = name, folder
        self.kinds = P.objects(folder) if (folder / 'objects.json').exists() else {}
        self.mats = {}
        self.back = self.front = None
        self.parts = []
        self.all = ('', {})
        self.free = False
        self.quality = 82

    def mat(self, name, *a, **kw):
        self.mats[name] = P.Mat(*a, **kw)

    def group(self, name, **kw):
        """One group of bodies, painted, in full size."""
        self.d = P.load(self.folder, name)
        return P.paint_group(self.d, self.mats, self.kinds[name], **kw)

    def relief(self, cover, mat, high=6.0, ridge=0.25, round_=False, **kw):
        """A drawn shape as a body of the material `mat`."""
        self.d = P.relief(cover, high, ridge, round_)
        return P.paint_group(self.d, self.mats, {1: mat}, **kw)

    def lay(self, p, at='front', shadow=0.42, cast=None, free=False, **kw):
        """Puts a picture on the still part. `at='both'`: what the last group has behind the avatar's plane stays behind it.
        `free` leaves the cut along the avatar's edge to the page, for a frame that moves as a `whole`."""
        self.free = free
        if at == 'both':
            z = self.d['z']
            near = cv2.dilate(np.where(self.d['id'] > 0, z, -1e4).astype(np.float32), P.disk(2 * p.shape[1] / P.ROOM)) > 0
            self.back = self._on(self.back, p, 0.3)
            p = p * (near * (1 if free else P.face_mask(p.shape[1], 0.4)))[..., None]
            at = 'front'
        if at == 'back':
            self.back = self._on(self.back, p, 0.3)
            return
        if shadow:
            s = P.shadow(p[..., 3] if cast is None else cast, strong=shadow, **kw)
            # On the avatar, and on what already lies there.
            ground = np.ones(p.shape[:2]) if free else P.face_mask(p.shape[1])
            if self.front is not None:
                ground = np.maximum(ground, self.front[..., 3])
            s = s * ground[..., None]
            self.front = s if self.front is None else over(s, self.front)
        self.front = p if self.front is None else over(p, self.front)

    def _on(self, under, p, strong):
        if under is None:
            return p
        s = P.shadow(p[..., 3], strong=strong) * under[..., 3:]
        return over(p, over(s, under))

    def move(self, p, how, at='front', tag=None, **style):
        """A part of its own, over everything laid before. `how` names its movement in frames.css; `style` becomes --names for it. (x, y) of `pivot` is in units. Without `how` it stands still."""
        if at == 'both':
            # Reaches round the edge: the same movement behind the avatar, and before it, cut to its shape.
            z = self.d['z']
            near = cv2.dilate(np.where(self.d['id'] > 0, z, -1e4).astype(np.float32), P.disk(2 * p.shape[1] / P.ROOM)) > 0
            self.parts.append((f'{tag or how}back', p, how, 'back', dict(style)))
            front = p * near[..., None]
            s = P.shadow(front[..., 3], strong=0.5)
            self.parts.append((tag or how, over(front, s), how, 'front', {**style, 'clip': 1}))
            return
        self.parts.append((tag or how, p, how, at, style))

    chrome = P.CHROME

    def moved(self, p, x, y, scale=1.0, turn=0):
        """A picture that was made around the middle, put somewhere else."""
        n = p.shape[0]
        px = n / P.ROOM
        m = cv2.getRotationMatrix2D((n / 2, n / 2), turn, scale)
        m[:, 2] += (x * px, -y * px)
        return np.clip(cv2.warpAffine(p, m, (n, n), flags=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR), 0, 1)

    def glint(self, at, r, ink='#ffffff', turn=0, **style):
        """A star that flashes up now and then."""
        n = P.SIZE * 4
        x, y = P.grid(n)
        x, y = np.abs(x - at[0]) / r, np.abs(y - at[1]) / r
        star = np.clip((1 - (np.sqrt(np.clip(x, 1e-6, None)) + np.sqrt(np.clip(y, 1e-6, None)))) * r * n / P.ROOM * 0.5 + 0.5, 0, 1)
        glow = np.clip(1 - np.hypot(x, y) * 1.6, 0, 1) ** 2 * 0.5
        a = np.maximum(star, glow)[..., None]
        self.move(np.concatenate([P.rgb(ink) * a, a], -1), 'glint', pivot=at, **style)

    def whole(self, how, **style):
        """Moves everything that was laid, before and behind the avatar alike."""
        self.all = (how, style)

    def save(self, folder):
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob(f'{self.name}-*.webp'):
            old.unlink()
        size = 0
        out = []
        whole = [(tag, p, self.all[0], tag, dict(self.all[1])) for tag, p in (('back', self.back), ('front', self.front)) if p is not None]
        seen, done = {}, {}
        for tag, p, how, at, style in [*whole, *self.parts]:
            n = seen[tag] = seen.get(tag, 0) + 1
            file = f'{self.name}-{tag}{n if n > 1 else ""}.webp'
            cells = style.pop('cells', None)
            if cells:
                im, (x0, y0, x1, y1) = strip(p)
            else:
                im = P.to_image(P.shrink(p))
                a = np.asarray(im)[..., 3] > 2
                if not a.any():
                    continue  # nothing of it is on this side of the avatar
                ys, xs = np.where(a.any(1))[0], np.where(a.any(0))[0]
                x0, y0, x1, y1 = max(0, xs[0] - 1), max(0, ys[0] - 1), min(SIZE, xs[-1] + 2), min(SIZE, ys[-1] + 2)
                im = im.crop((x0, y0, x1, y1))
            quality = style.pop('quality', self.quality)
            # Without a quality: true pixels, kept exactly.
            how_saved = {'quality': quality, 'alpha_quality': 92} if quality else {'lossless': True}
            # Soft light needs no more than half the points.
            if style.pop('coarse', False):
                im = im.resize((max(1, im.width // 2), max(1, im.height // 2)), P.Image.BOX)
            if id(p) in done:
                file = done[id(p)]
            else:
                im.save(folder / file, 'WEBP', method=6, exact=False, **how_saved)
                size += (folder / file).stat().st_size
                done[id(p)] = file
            part = {'f': file[:-5], 'at': 1 if at == 'front' else 0, 'box': [round(v / SIZE * 100, 2) for v in (x0, y0, x1 - x0, y1 - y0)]}
            if style.pop('clip', False) or self.free and tag == 'front':
                part['clip'] = 1
            if how:
                part['move'] = how
            pivot = style.pop('pivot', None)
            if pivot:
                px, py = pivot[0] / P.ROOM + 0.5, 0.5 - pivot[1] / P.ROOM
                part['from'] = [round((px * SIZE - x0) / (x1 - x0) * 100, 1), round((py * SIZE - y0) / (y1 - y0) * 100, 1)]
            if cells:
                part['cells'] = len(p)
            if style:
                part['set'] = style
            out.append(part)
        return out, size


def strip(cells):
    """Pictures of one movement side by side, all cut to the box that holds every one of them."""
    small = [np.asarray(P.to_image(P.shrink(c))) for c in cells]
    a = np.max([s[..., 3] for s in small], 0) > 2
    ys, xs = np.where(a.any(1))[0], np.where(a.any(0))[0]
    x0, y0, x1, y1 = max(0, xs[0] - 1), max(0, ys[0] - 1), min(SIZE, xs[-1] + 2), min(SIZE, ys[-1] + 2)
    return P.Image.fromarray(np.concatenate([s[y0:y1, x0:x1] for s in small], 1), 'RGBA'), (x0, y0, x1, y1)
