"""Clockwork in one corner, and a small wheel across from it."""
import math

import numpy as np


def wheel(k, group, r, teeth, mat, spokes, hub, z=4.0):
    """Lies around the origin; the page turns it. `r` is the reach of the teeth."""
    k.group = group
    deep = 2 * math.pi * r / teeth * 0.36
    o = []
    for i in range(teeth):
        for a, q in ((-0.32, r - deep), (-0.2, r), (0.2, r), (0.32, r - deep)):
            w = math.tau * (i + a) / teeth
            o.append((q * math.cos(w), q * math.sin(w)))
    ring = lambda q, n=80: [(q * math.cos(math.tau * i / n), q * math.sin(math.tau * i / n)) for i in range(n)]
    outer, inner = r - deep - r * 0.17, hub + r * 0.09
    holes = []
    for i in range(spokes):
        a0, a1 = math.tau * i / spokes, math.tau * (i + 1) / spokes
        w = r * 0.075
        arc = lambda q, m: [(q * math.cos(t), q * math.sin(t)) for t in np.linspace(a0 + math.asin(min(0.95, w / q)), a1 - math.asin(min(0.95, w / q)), 18)[::m]]
        holes.append(arc(outer, 1) + arc(inner, -1))
    k.plate([o, *holes], 5, mat, bevel=0.75, z=z)
    k.plate([ring(outer + r * 0.105), ring(outer + r * 0.055)], 1.0, mat, bevel=0.35, z=z + 2.6)
    k.plate([ring(hub * 0.78, 40)], 3, 'hub', bevel=0.9, z=z + 2.6)
    k.plate([[(-hub * 0.5, -0.55), (hub * 0.5, -0.55), (hub * 0.5, 0.55), (-hub * 0.5, 0.55)]], 0.5, 'slot', bevel=0.1, z=z + 4.2)


WHEELS = [('big', 25, 16, 'brass', 5, 6.0, (-43, -40)), ('mid', 16.5, 10, 'steel', 4, 4.6, (-7.5, -57)), ('small', 12.6, 8, 'copper', 3, 3.6, (-57, -6.5)), ('far', 14.5, 9, 'steel', 4, 4.2, (53, 45)), ('pin', 10.6, 7, 'brass', 3, 3.0, (35, 60))]


def build(k):
    for g, r, t, m, s, h, _ in WHEELS:
        wheel(k, g, r, t, m, s, h)


def paint(p):
    import paint as P

    # Lit from straight above, so that the light on them does not turn round with them; the sheen that stays is laid over.
    kw = dict(lamp=(0, 0, 1), soft=0.75, depth=0.9)
    p.mat('brass', '#d99a3c', shade='#7a3a1e', light='#ffd67c', line='#2a120e', **kw)
    p.mat('steel', '#9aa6be', shade='#434a68', light='#dfe8f8', line='#141626', **kw)
    p.mat('copper', '#d0683c', shade='#742630', light='#ffab74', line='#2a0e12', **kw)
    p.mat('hub', '#5a4a58', shade='#2a1c2c', light='#a8949c', line='#1a0e18', **kw)
    p.mat('slot', '#1c1018', lit=True, quiet=True)
    n = 1280
    x, y = P.grid(n)
    for i, (g, r, teeth, _, _, _, (cx, cy)) in enumerate(WHEELS):
        w = p.group(g, outer=1.15, inner=0.45)
        # Contact shade under it stays below while it turns.
        disk = np.clip((r * 0.97 - np.hypot(x - cx, y - cy)) * n / P.ROOM + 0.5, 0, 1)
        p.lay(P.shadow(disk, strong=0.5) * P.face_mask(n)[..., None], shadow=0)
    front = p.front
    p.front = None
    p.move(front, '', tag='shade')
    pitch = 1.6
    for i, (g, r, teeth, _, _, _, (cx, cy)) in enumerate(WHEELS):
        w = p.group(g, outer=1.15, inner=0.45)
        turn = 360 if g in ('big', 'far') else -360
        off = {'mid': 8, 'small': 14, 'pin': 6}.get(g, 0)
        p.move(p.moved(w, cx, cy, 1, off), 'spin', tag=g, pivot=(cx, cy), dur=f'{teeth * pitch:.1f}s', turn=f'{turn}deg')
        # Brushed metal: two light fans and two dark ones that never move.
        a = np.arctan2(y - cy, x - cx)
        fan = 0.5 + 0.5 * np.cos(2 * (a - math.radians(128)))
        d = np.hypot(x - cx, y - cy)
        body = np.asarray(p.moved(w, cx, cy)[..., 3])
        zone = np.clip((r * 0.8 - d) * 6, 0, 1) * np.clip((d - r * 0.6) * 6, 0, 1)
        light = P.ink(zone * P.smooth(0.62, 1, fan), '#fff6dc', 0.5)
        dark = P.ink(zone * P.smooth(0.42, 0, fan), '#1a0a24', 0.34)
        p.move(P.over(light, dark), '', tag=f'{g}sheen')
