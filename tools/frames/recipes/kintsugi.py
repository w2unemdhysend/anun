"""A dark blue bowl rim that broke and was mended with gold; one piece has not come back yet. Drawn, not modelled."""
import math

import numpy as np


def paint(p):
    import paint as P
    from scipy.ndimage import gaussian_filter
    from scipy.spatial import cKDTree

    n = 1280
    px = n / P.ROOM
    x, y = P.grid(n)
    rng = np.random.default_rng(23)

    def box(half, r):
        """Distance to a square with round corners, less than zero inside."""
        qx, qy = np.abs(x) - half + r, np.abs(y) - half + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    rim = np.maximum(box(67.5, 20), -box(43.5, 13))
    # Cracks: borders between the nearest of many points, slightly bent.
    warp = [gaussian_filter(rng.standard_normal((n, n)), 60) for _ in range(2)]
    wx, wy = (w / np.abs(w).max() * 5 for w in warp)
    seeds = []
    for side in range(4):
        for i in np.linspace(-1, 1, 7)[:-1]:
            for r in (47, 63):
                q = np.array([i * 62 + rng.uniform(-4.5, 4.5) + (r > 50) * 5, r + rng.uniform(-3.0, 3.0)])
                for _ in range(side):
                    q = np.array([q[1], -q[0]])
                seeds.append(q)
    seeds = np.array(seeds)
    d, j = cKDTree(seeds).query(np.stack([x + wx, y + wy], -1).reshape(-1, 2), k=2)
    d, j = d.reshape(n, n, 2), j.reshape(n, n, 2)
    gap = (d[..., 1] ** 2 - d[..., 0] ** 2) / (2 * np.linalg.norm(seeds[j[..., 0]] - seeds[j[..., 1]], axis=-1))
    way = np.degrees(np.arctan2(seeds[:, 1], seeds[:, 0])) % 360
    low, high = (way > 172) & (way < 292), (way > 8) & (way < 86)
    keep = low | high
    here, there = keep[j[..., 0]], keep[j[..., 1]]
    solid = lambda s: np.clip(0.5 + s * px, 0, 1)
    shard = solid(-rim) * here * np.where(there, solid(gap - 0.85), solid(gap - 0.35))
    shard = P.blur(shard, 0.09)
    p.mat('glaze', '#2c4cc0', shade='#141c5c', light='#8ab4ff', line='#0a0c2c', soft=0.7, gloss=0.8, tight=0.4, cool='#2a1a7a', warm='#d8f0ff', bounce='#ffb84a')
    p.mat('gold', '#ffc23a', shade='#b8621c', light='#fff6c0', line='#5a2408', soft=0.5, gloss=0.9, tight=0.25)
    body = p.relief(np.maximum(solid(-rim) * here * (there | (gap > 0.35)), 0), 'glaze', high=8.5, ridge=0.8, round_=True, outer=0, inner=0)
    # Waves in thin white, one row over the other, on some of the pieces; a rim line on all.
    white = np.zeros((n, n))
    step = 9.0
    for row in range(-18, 19):
        cy = row * step * 0.34
        sx = ((x + (row % 2) * step / 2 + step * 40) % step) - step / 2
        r = np.hypot(sx, y - cy)
        inside = (r < step * 0.5)
        arcs = np.max([P.smooth(0.42, 0.2, np.abs(r - step * q)) for q in (0.46, 0.31, 0.16)], 0)
        # Rows further down lie over those above.
        white = np.where(inside & (y > cy - step * 0.02), np.where(True, arcs, white), white) if row == -18 else np.where(inside & (y > cy), arcs, white)
    some = np.isin(j[..., 0], [i for i in range(len(seeds)) if i % 5 in (0, 2)])
    fine = P.smooth(0.6, 0.35, np.abs(rim + 3.0)) * 0.9
    paintwork = np.maximum(white * some * P.smooth(-4.2, -4.9, rim), fine) * P.smooth(1.4, 2.0, gap)
    art = np.concatenate([body[..., :3] + (P.rgb('#e4f0ff') * np.clip(body[..., :3].mean(-1, keepdims=True) * 2.6, 0.3, 1) - body[..., :3]) * (paintwork * 0.85)[..., None], body[..., 3:]], -1) * shard[..., None]
    # Broken edges show the pale clay, seams are filled with gold.
    seam = solid(-rim + 0.5) * here * there * solid(1.75 + 0.55 * np.sin(x * 0.5 + y * 0.37) - gap)
    knots = np.zeros((n, n))
    seam = P.blur(np.maximum(seam, knots), 0.2)
    seam = np.clip((seam - 0.4) * 4, 0, 1)
    gold = p.relief(seam, 'gold', high=1.5, ridge=0.15, round_=True, outer=0.35, inner=0)
    clay = P.ink(np.clip(P.grown(shard, 0.7) * solid(-rim + 0.3), 0, 1), '#c8b49a')
    art = P.over(gold, P.over(art, clay * (here * (~there) * P.smooth(1.6, 1.1, gap))[..., None]))
    art = P.ringed(art, 1.15, '#0a0c2c')

    # The missing piece hovers off the broken end.
    def piece(outline, at, turn, tag, d):
        from line import turned

        cover = P.shape([np.array(outline, float)])
        g = p.relief(cover, 'glaze', high=4.5, ridge=0.4, round_=True, outer=0, inner=0)
        g = np.concatenate([g[..., :3] + (P.rgb('#e4f0ff') * 0.9 - g[..., :3]) * (white * P.smooth(0.55, 0.9, P.blur(cover, 1.0)) * 0.8)[..., None], g[..., 3:]], -1)
        edge = cover * (1 - np.clip(1 - P.grown(1 - cover, 1.0), 0, 1))
        g = P.over(P.ink(edge, '#ffc23a'), g)
        g = p.moved(P.ringed(g, 1.1, '#0a0c2c'), *at, 1.0, turn)
        p.move(P.over(g, P.shadow(g[..., 3], strong=0.4) * P.face_mask(n)[..., None]), 'bob', tag=tag, pivot=at, dur=f'{d}s', far='1.1cqh', turn='5deg')

    p.quality = 80
    p.lay(art, shadow=0.55)
    piece([(-7, 6), (2, 8.5), (8, 3), (5, -7), (-3, -8), (-8, -2)], (40.5, -58), 12, 'loose', 3.4)
    piece([(-4, 4), (3.4, 4.6), (4.4, -2), (-1, -5)], (59, -45), -20, 'chip', 2.7)
    piece([(-4, 3), (2, 5), (4.6, -1), (0, -5)], (-22, 61), 30, 'chip', 3.0)
    # Light runs through the gold from one broken end to the other.
    turn_ = np.degrees(np.arctan2(y, x)) % 360
    for i, a in enumerate((188, 212, 236, 260, 284, 20, 45, 70)):
        near = np.exp(-(((turn_ - a + 180) % 360 - 180) / 13) ** 2)
        hot = P.ink(seam * near, '#fffbe0')
        p.move(P.over(hot, P.halo(P.ink(seam * near, '#ffb02e'), 1.7, 1.5)), 'pulse', tag='seam', dur='3.6s', delay=f'{-3.6 + 0.24 * i:.2f}s', coarse=True, quality=64)
    p.glint((-57, -57), 7, ink='#fff6c8', dur='4.4s')
    p.glint((58, 55), 7, ink='#fff6c8', dur='4.4s', delay='-2.2s')
