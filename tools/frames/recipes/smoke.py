"""Black smoke: ink laid along two corners and then carried round by a handful of whirls, as it would curl in water."""
import numpy as np

# Middle, reach, how far it turns (the sign says which way).
WHIRLS = [
    (-55, -22, 15, 5.4), (-30, -58, 14, -5.6), (-62, 12, 11, -5.0), (4, -62, 11, 5.2), (-46, -46, 20, 2.4), (-66, -58, 12, -3.4), (24, -57, 8, -4.6), (-57, 33, 8, 4.4),
    (52, 40, 14, -5.2), (28, 58, 12, 5.4), (62, 16, 10, 4.8), (60, 62, 13, 3.0), (6, 63, 8, -4.6), (60, -4, 7, -4.2),
]
# Where the ink lies before it moves.
INK = [
    ([(-70, -70), (-62, -40), (-58, -8), (-62, 18), (-57, 40)], [21, 17, 13, 9, 3]),
    ([(-70, -70), (-40, -60), (-8, -58), (18, -61), (34, -56)], [21, 18, 13, 8, 2]),
    ([(70, 68), (58, 48), (58, 22), (62, 2), (58, -12)], [18, 16, 12, 7, 2]),
    ([(70, 68), (44, 60), (20, 60), (2, 62), (-8, 58)], [18, 14, 11, 7, 2]),
]


def paint(p):
    import paint as P
    from line import spline

    n = 1280
    x, y = P.grid(n)
    gx, gy = x.copy(), y.copy()
    steps = 26
    # Backwards: where did the ink at this point come from?
    for _ in range(steps):
        vx, vy = np.zeros_like(gx), np.zeros_like(gy)
        for cx, cy, r, turn in WHIRLS:
            dx, dy = gx - cx, gy - cy
            w = turn / steps * np.exp(-(dx * dx + dy * dy) / (r * r))
            vx += dy * w
            vy -= dx * w
        gx, gy = gx + vx, gy + vy
    ink = np.zeros((n, n))
    thread = np.zeros((n, n))
    for line, wide in INK:
        q = spline(line, 120)
        w = np.interp(np.linspace(0, 1, 120), np.linspace(0, 1, len(wide)), wide)
        near = np.full((n, n), 1e9)
        for (a, b), r in zip(q[::2], w[::2]):
            d = np.hypot(gx - a, gy - b) / r
            near = np.minimum(near, d)
        ink = np.maximum(ink, 1 - P.smooth(0.55, 1.0, near))
        thread = np.maximum(thread, (0.5 + 0.5 * np.cos(near * 22)) * (near < 1))
    cover = np.clip(ink * (0.8 + 0.2 * thread), 0, 1)
    cover = np.clip(P.blur(cover, 0.22), 0, 1)
    # A lamp from the upper left: thick places are raised, their upper edge is violet grey.
    h = P.blur(ink * 0.8 + thread * ink * 0.35, 0.9)
    gy_, gx_ = np.gradient(h * n / P.ROOM * 2.2)
    lit = (gx_ * 0.62 + gy_ * 0.78) / np.sqrt(1 + gx_ ** 2 + gy_ ** 2)
    c = P.ramp([(0, '#08050f'), (0.42, '#1f1736'), (0.6, '#54467e'), (0.8, '#a898d8'), (1, '#e2d8ff')], np.clip(0.42 + 0.75 * lit, 0, 1))
    a = np.clip(cover * 0.94, 0, 0.94)[..., None]
    a = a * P.fade(n, 16)
    art = np.concatenate([c * a, a], -1)
    s = P.shadow(cover, strong=0.3) * P.face_mask(n, -1.5)[..., None]
    p.quality = 74
    low = P.smooth(-14, 14, -(x + y))[..., None]
    for name, part, pivot, dur in (('low', low, (-64, -64), '6.4s'), ('high', 1 - low, (64, 64), '7.6s')):
        p.move(P.over(art, s) * part, 'sway', tag=name, pivot=pivot, dur=dur, turn='2.6deg')
    ember = P.ink(P.stroke([(0, 0), (0.01, 0)], 2.4), '#ffe0a0')
    ember = P.over(ember, P.halo(P.ink(ember[..., 3], '#ff5a2a'), 1.8, 2.0))
    for i, (ex, ey, d) in enumerate(((-44, -40, 5.2), (-20, -56, 6.6), (46, 36, 5.9), (-58, -10, 7.3), (58, 46, 6.9))):
        p.move(p.moved(ember, ex, ey, 1.15 - 0.1 * i), 'rise', tag='ember', dur=f'{d}s', delay=f'{-1.7 * i - 0.6:.1f}s')
