"""What the five are covered with: horn of insects, thin skin with light behind it, hairs, scales, wing skin, mushroom skin. Added to the
list of plates.py. Each gives colour, how rough, how much metal, own light."""
import math

import numpy as np

import skin  # It knows where plates.py is.
import plates as P
from plates import PI, f32, lerp, noise, step

col = lambda c: np.asarray(c, f32)


def chitin(d, colour=(0.30, 0.22, 0.15), dark=(0.035, 0.024, 0.017), rings=None, rough=0.42, old=0.6):
    """Horn of an insect: dark where it is thick, pale and worn where it rubs. rings: 0 to 1, how dark it is there."""
    big, fine = noise(d.p, 0.06, 401, 4), noise(d.p, 0.007, 405, 2)
    c = col(colour) * (1 + 0.22 * big + 0.14 * fine)[..., None]
    c = lerp(c, col(dark), np.clip(step(0.0, 0.9, big + 0.35 * fine) * old * 0.8, 0, 1)[..., None])
    if rings is not None:
        c = lerp(c, col(dark), np.clip(rings, 0, 1)[..., None])
    w, di = P._worn(d), P._dirt(d)
    c = lerp(c, col(colour) * 1.55 + 0.02, (w * 0.55)[..., None])
    c = lerp(c, col((0.012, 0.009, 0.007)), (di * 0.82)[..., None])
    return c, np.clip(rough + 0.10 * fine + 0.3 * di - 0.08 * w, 0.22, 0.95), 0.0, 0.0


def wax(d, colour=(0.60, 0.48, 0.36), deep=(0.30, 0.12, 0.07), thin=0.0, light=(1.0, 0.50, 0.18), power=0.0, rough=0.34):
    """Skin so thin that one sees into it. thin: 0 to 1, where; power: what shines through there."""
    big, fine = noise(d.p, 0.10, 411, 4), noise(d.p, 0.010, 415, 2)
    c = col(colour) * (1 + 0.14 * big + 0.08 * fine)[..., None]
    c = lerp(c, col(deep), (np.clip(thin, 0, 1) * 0.8)[..., None])
    own = np.broadcast_to(np.asarray(power, f32), d.u.shape)
    # What shines through takes the colour of the light.
    c = lerp(c, col(light), np.clip(own * 2.2, 0, 0.85)[..., None])
    w, di = P._worn(d), P._dirt(d)
    c = lerp(c, col(colour) * 1.25, (w * 0.3)[..., None])
    c = lerp(c, col(deep) * 0.25, (di * 0.7)[..., None])
    return c, np.clip(rough + 0.12 * fine + 0.25 * di, 0.2, 0.9), 0.0, own * (1 - di * 0.6)


def bristle(d, colour=(0.16, 0.11, 0.075), tip=(0.42, 0.33, 0.23)):
    n = noise(np.stack([d.s * 30, d.t * 1.5, d.s * 0], -1), 0.05, 421, 2)
    c = lerp(col(colour), col(tip), np.clip(d.u if getattr(d, 'tips', None) is None else d.tips, 0, 1)[..., None]) * (1 + 0.4 * n)[..., None]
    return np.clip(c, 0.004, 1), 0.7, 0.0, 0.0


P.STUFF.update(chitin=chitin, wax=wax, bristle=bristle)


def fringe(d, n, long=(0.45, 1.0), lean=0.5, thick=0.0016, seed=0, both=False, curl=0.15, ends=0.04):
    """A band that is nothing but hairs: u goes from the skin outwards, v along the limb. The picture is cut, the mesh is not."""
    rng = np.random.default_rng(seed)
    a = np.zeros(d.u.shape, f32)
    x, y = d.s, d.t
    w = d.wide
    for k in range(n):
        at = (k + rng.uniform(0.1, 0.9)) / n * d.long
        l = w * rng.uniform(*long) * ((P.step(0, ends, at / d.long) * P.step(1, 1 - ends, at / d.long) if ends else 1) * 0.75 + 0.25)
        way = lean + rng.uniform(-0.25, 0.25)
        bow = curl * rng.uniform(-1, 1)
        q = np.clip(x / l, 0, 1)
        mid = at + way * x + bow * x * q
        r = thick * rng.uniform(0.7, 1.35) * (1 - q ** 1.6 * 0.8)
        a = np.maximum(a, step(r * 1.25, r * 0.75, np.abs(y - mid)) * (x < l))
    d.alpha = np.minimum(d.alpha, a).astype(f32)
