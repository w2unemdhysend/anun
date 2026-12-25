"""An old tape: the corners of a viewfinder, bands of noise that tear, colours that have come apart."""
import numpy as np


def paint(p):
    import paint as P

    n = 1280
    x, y = P.grid(n)
    box = lambda x0, y0, x1, y1: P.shape([[(x0, y0), (x1, y0), (x1, y1), (x0, y1)]])

    def split(cover, d=1.5, alpha=0.85):
        """The same mark three times, as a worn tape shows it: red to one side, blue-green to the other, white where they meet."""
        px = int(d * n / P.ROOM)
        a, b = np.roll(cover, -px, 1), np.roll(cover, px, 1)
        out = P.over(P.ink(a, '#ff2f6a', alpha), P.ink(b, '#22e0f0', alpha))
        out = P.over(P.ink(cover, '#fff8f0', 0.96), out)
        return P.over(out, P.ink(P.grown(np.max([a, b, cover], 0), 1.0), '#160a24', 0.95))

    # Corners of the finder: three of them, one is torn away.
    w = 3.7
    corners = np.max([
        box(-62, 62 - w, -34, 62), box(-62, 38, -62 + w, 62),
        box(36, 62 - w, 62, 62), box(62 - w, 40, 62, 62),
        box(-62, -62, -36, -62 + w), box(-62, -62, -62 + w, -40),
    ], 0)
    play = P.shape([[(-54, 47), (-54, 57), (-45.5, 52)]])
    p.lay(split(np.maximum(corners, play)), shadow=0)
    # Bands of noise: broken lines, denser below, each a little out of place.
    g = np.random.default_rng(12)

    def noise(y0, y1, x0, x1, fill, seed):
        r = np.random.default_rng(seed)
        out = np.zeros((n, n))
        q = y0
        while q < y1:
            h = r.choice([0.7, 1.1, 1.8])
            at = x0 + r.uniform(0, 8)
            while at < x1:
                long = r.exponential(9) + 2
                if r.random() < fill:
                    out = np.maximum(out, box(at, q, min(x1, at + long), q + h))
                at += long + r.exponential(4) + 1
            q += h + r.choice([0.5, 0.9, 1.5])
        return out

    low = noise(-59, -44, -8, 72, 0.7, 3)
    mid = noise(6, 12.5, 40, 73, 0.62, 5)
    left = noise(-26, -20, -73, -44, 0.62, 9)
    veil = P.blur(box(-4, -60, 71, -43), 0.5)
    band = lambda c, t, far: P.over(split(c, 1.3, 0.75), P.ink(t, far, 0.5))
    p.move(band(low, veil, '#8a5aff'), 'jump', tag='noise', dur='2.6s', far='2.6cqw')
    p.move(band(mid, P.blur(box(42, 5, 72, 13.5), 0.5), '#ff4a8a'), 'jump', tag='noise', dur='3.7s', delay='-1.4s', far='-3cqw')
    p.move(band(left, P.blur(box(-72, -27, -45, -19), 0.5), '#22c0f0'), 'jump', tag='noise', dur='3.1s', delay='-0.6s', far='3cqw')
    # The lamp that says it is running.
    dot = P.stroke([(50, 50), (50.01, 50)], 9)
    lamp = P.ringed(P.ink(dot, '#ff2a3c'), 0.9, '#2a0414')
    lamp = P.over(P.ink(P.stroke([(48.6, 51.6), (48.61, 51.6)], 2.4), '#ffd0c8', 0.9), lamp)
    p.lay(lamp * np.array([0.45, 0.4, 0.5, 1]), shadow=0.2)
    p.move(P.over(lamp, P.halo(lamp, 2.6, 0.6, '#ff2a3c')), 'glow', tag='lamp', dur='0.9s', low='0')
    p.quality = 72
