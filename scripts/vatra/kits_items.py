"""What sells or gives something: three chests, a forge that makes a thing twice, an altar that takes things apart, a low stall."""
import math

import numpy as np

from kits_core import DARK, GLOW, GOLD, IRON, PI, TRIM, WOOD, Model, Stone, joint, lancet, turned
from kits_crypt import aged
from kits_lands import iron, rivets
from sculpt import euler


def grain(c, axis, seed, amount=0.0035):
    """Fibres along a plank, and what a hundred hands have rubbed off."""
    long = [0.16, 0.16, 0.16]
    long[axis] = 3.0
    c.ages()
    c.d = c.d + amount * c.noise(0.10, seed, 3, stretch=tuple(1 / v if v < 1 else 0.12 for v in long)) + 0.0015 * c.noise(0.03, seed + 1, 1)
    return c


def vaulted(c, w, d, z0, h):
    """A lid as round as a barrel that lies along x."""
    r = (d * d + h * h) / (2 * h)
    return np.maximum(np.hypot(c.y, c.z - z0 - h + r) - r, np.maximum(np.abs(c.x) - w, z0 - c.z))


def chest_iron():
    w, d, z0, h = 0.44, 0.28, 0.40, 0.20
    c = Stone((-0.52, -0.38, 0), (0.52, 0.38, 0.70), 0.0062)
    c.add(c.box((0, 0, 0.225), (w, d, 0.175), soft=0.008))
    c.add(vaulted(c, w, d, z0 + 0.012, h))
    joint(c, np.where(c.z < z0, np.abs(np.mod(c.z - 0.05, 0.117) - 0.0585) - 0.0585, 9), 0.004, 0.012)
    joint(c, np.where(c.z > z0 + 0.02, np.mod(np.arctan2(c.y, c.z - z0 + 0.12) + 0.17, 0.34) - 0.17, 9) * 0.3, 0.004, 0.010)
    # The gap between box and lid.
    c.cut(np.maximum(np.abs(c.z - z0 - 0.006) - 0.005, 0.014 - np.minimum(np.abs(np.abs(c.x) - w), np.abs(np.abs(c.y) - d)) - 0.028), 0.002)
    grain(c, 0, 4001)
    g = Stone((-0.54, -0.40, 0), (0.54, 0.40, 0.72), 0.0062)
    shell = np.minimum(g.box((0, 0, 0.225), (w + 0.012, d + 0.012, 0.187)), vaulted(g, w + 0.012, d + 0.012, z0, h + 0.012))
    bands = np.minimum(np.minimum(np.abs(np.abs(g.x) - 0.27) - 0.034, np.abs(np.abs(g.x) - w + 0.012) - 0.032), np.where(g.z < z0 + 0.04, np.abs(g.z - z0) - 0.028, 9))
    g.add(np.maximum(shell, bands))
    g.add(np.maximum(shell, np.abs(g.z - 0.06) - 0.030))
    for s in (-1, 1):
        for t in (-1, 1):
            g.add(g.ball((s * (w - 0.02), t * (d - 0.02), 0.035), (0.055, 0.055, 0.040)), 0.012)
        # Rings to carry it by.
        g.add(g.ring((s * (w + 0.045), 0, 0.27), 0.070, 0.011, euler(0, 82, 0)), 0.0)
        g.add(g.box((s * (w + 0.018), 0, 0.335), (0.022, 0.045, 0.022), soft=0.006), 0.004)
    # Plate, hasp and keyhole.
    g.add(np.maximum(np.maximum(np.abs(g.x) - 0.085 + 0.25 * np.maximum(0.30 - g.z, 0), np.abs(g.z - 0.31) - 0.085), np.abs(g.y + d + 0.016) - 0.014), 0.003)
    g.add(g.box((0, -d - 0.035, 0.405), (0.030, 0.012, 0.085), soft=0.006), 0.004)
    g.add(g.ring((0, -d - 0.052, 0.36), 0.026, 0.009, euler(90, 0, 0)), 0.0)
    g.cut(np.maximum(np.minimum(np.hypot(g.x, g.z - 0.285) - 0.013, np.maximum(np.abs(g.x) - 0.006, np.abs(g.z - 0.262) - 0.022)), np.abs(g.y + d + 0.03) - 0.02))
    pts = [(s * 0.27, -d - 0.014, z) for s in (-1, 1) for z in (0.13, 0.20, 0.28, 0.34)] + [(s * (w - 0.012), -d - 0.014, z) for s in (-1, 1) for z in (0.12, 0.21, 0.31)] + [(x, -d - 0.014, 0.06) for x in np.linspace(-0.36, 0.36, 7)]
    pts += [(x, y * -1, z) for x, y, z in pts] + [(s * (w + 0.014), y, z) for s in (-1, 1) for y in (-0.2, 0.2) for z in (0.06, 0.40)]
    rivets(g, pts, 0.0105)
    return Model('chest-iron', [c.body(WOOD, 0.9), iron(g, 4003, 1.3)], (6400, 1500, 300), 512, far=0.35)


def chest_silver():
    """Plates of steel over dark wood, a lid with four slopes, little pointed fields."""
    w, d, z0 = 0.50, 0.31, 0.50
    g = Stone((-0.62, -0.42, 0), (0.62, 0.42, 0.90), 0.0070)
    g.add(g.box((0, 0, 0.29), (w, d, 0.205), soft=0.010))
    g.add(g.box((0, 0, 0.085), (w + 0.035, d + 0.035, 0.028), soft=0.010), 0.004)
    g.add(g.box((0, 0, z0 - 0.012), (w + 0.030, d + 0.030, 0.020), soft=0.008), 0.004)
    slope = np.maximum((np.abs(g.y) - d - 0.02) * 0.62, (np.abs(g.x) - w - 0.02) * 0.62) + (g.z - z0 - 0.035) * 0.78
    g.add(np.maximum(np.maximum(slope, np.abs(g.z - z0 - 0.16) - 0.14), np.maximum(np.abs(g.x) - w - 0.026, np.abs(g.y) - d - 0.026)))
    n = 5
    q = 2 * (w - 0.05) / n
    u = np.mod(g.x + w - 0.05, q) - q / 2
    o = np.maximum(lancet(u, g.z, q * 0.33, 0.29, 0.11), np.maximum(0.155 - g.z, np.abs(g.x) - w + 0.06))
    g.cut(np.maximum(o, d - 0.030 - np.abs(g.y)), 0.004)
    g.add(np.maximum(np.maximum(np.abs(o - 0.012) - 0.008, np.abs(g.y) - d - 0.006), np.maximum(0.15 - g.z, np.abs(g.x) - w + 0.045)), 0.003)
    v = np.maximum(lancet(np.abs(g.y) - 0.125, g.z, 0.075, 0.29, 0.10), 0.155 - g.z)
    g.cut(np.maximum(v, w - 0.030 - np.abs(g.x)), 0.004)
    for s in (-1, 1):
        for t in (-1, 1):
            g.add(turned(g, [(0.0, 0.050), (0.03, 0.058), (0.06, 0.040), (0.10, 0.052), (0.12, 0.034), (0.44, 0.034), (0.46, 0.048), (0.50, 0.052), (0.53, 0.036), (0.57, 0.012)], (s * (w + 0.005), t * (d + 0.005))), 0.004)
        g.add(g.ring((s * (w + 0.050), 0, 0.33), 0.085, 0.012, euler(0, 80, 0)), 0.0)
    pts = [(x, s * (d + 0.030), z0 - 0.012) for x in np.linspace(-w + 0.06, w - 0.06, 11) for s in (-1, 1)] + [(x, s * (d + 0.035), 0.085) for x in np.linspace(-w + 0.06, w - 0.06, 11) for s in (-1, 1)]
    rivets(g, pts, 0.010)
    h = Stone((-0.60, -0.46, 0.14), (0.60, 0.40, 0.92), 0.0068)
    h.add(h.box((0, 0, z0 + 0.292), (w - 0.27, 0.020, 0.016), soft=0.006))
    for i in range(9):
        h.add(h.ball((-0.2 + i * 0.05, 0, z0 + 0.318), (0.019, 0.017, 0.024)), 0.004)
    for s in (-1, 1):
        h.add(h.ball((s * (w - 0.27), 0, z0 + 0.325), 0.034), 0.004)
    h.add(np.maximum(np.hypot(h.x, h.z - 0.44) - 0.088, np.abs(h.y + d + 0.034) - 0.014), 0.0)
    h.add(np.maximum(np.abs(np.hypot(h.x, h.z - 0.44) - 0.074) - 0.010, np.abs(h.y + d + 0.042) - 0.014), 0.004)
    h.cut(np.maximum(np.minimum(np.hypot(h.x, h.z - 0.452) - 0.016, np.maximum(np.abs(h.x) - 0.007, np.abs(h.z - 0.42) - 0.030)), np.abs(h.y + d + 0.05) - 0.026))
    h.weathered(0.0015, 0.04, 4013)
    k = Stone((-0.50, -0.32, 0.14), (0.50, 0.32, 0.44), 0.0120)
    k.add(k.box((0, 0, 0.29), (w - 0.026, d - 0.026, 0.14)))
    return Model('chest-silver', [iron(g, 4011, 1.4), h.body(GOLD, 0.8), k.body(DARK, 0.05)], (7400, 1700, 320), 512, far=0.4)


def chest_gold():
    """A little house of gilt metal: arcades along its sides, a steep roof of scales with a crest, on four paws."""
    w, d, z0 = 0.56, 0.31, 0.60
    g = Stone((-0.72, -0.46, 0), (0.72, 0.46, 1.16), 0.0078)
    g.add(g.box((0, 0, 0.36), (w, d, 0.24), soft=0.008))
    for z, e, h in ((0.135, 0.050, 0.030), (0.180, 0.028, 0.018), (0.575, 0.028, 0.016), (0.610, 0.055, 0.024)):
        g.add(g.box((0, 0, z), (w + e, d + e, h), soft=0.010), 0.004)
    # The roof, and gables with a rose in them.
    top = 0.40
    s_ = (np.abs(g.y) - (d + 0.03) * (1 - (g.z - z0 - 0.02) / top)) * 0.80
    g.add(np.maximum(np.maximum(s_, np.abs(g.x) - w - 0.005), z0 - g.z), 0.0)
    row = (g.z - z0 - 0.03) / 0.066
    k = np.floor(row)
    u = np.mod(g.x + 0.5 * np.mod(k, 2) * 0.10, 0.10) - 0.05
    scale = np.hypot(u, (row - k - 0.95) * 0.066) - 0.052
    g.add(np.maximum(np.maximum(np.maximum(scale * 0.8, s_ - 0.010), np.abs(g.x) - w + 0.01), np.maximum(z0 + 0.03 - g.z, g.z - z0 - top + 0.03)), 0.0)
    for s in (-1, 1):
        g.add(np.maximum(np.maximum(np.abs(s_ - 0.004) - 0.022, np.abs(g.x - s * (w + 0.012)) - 0.022), z0 - g.z), 0.004)
        r = np.hypot(g.y, g.z - z0 - 0.135)
        a = np.arctan2(g.z - z0 - 0.135, g.y)
        g.cut(np.maximum(r - 0.070 - 0.016 * np.cos(5 * a), w - 0.02 - np.abs(g.x)), 0.004)
        for t in (-1, 1):
            g.add(g.ball((s * (w - 0.02), t * (d - 0.02), 0.085), (0.075, 0.075, 0.060)), 0.02)
            for q in (-0.028, 0.0, 0.028):
                g.add(g.ball((s * (w + 0.02) + q, t * (d + 0.045), 0.030), (0.017, 0.036, 0.026)), 0.012)
            g.add(turned(g, [(0.20, 0.036), (0.23, 0.046), (0.25, 0.028), (0.50, 0.026), (0.53, 0.044), (0.57, 0.046)], (s * (w + 0.010), t * (d + 0.010))), 0.004)
    n = 6
    q = 2 * (w - 0.055) / n
    u = np.mod(g.x + w - 0.055, q) - q / 2
    o = np.maximum(lancet(u, g.z, q * 0.34, 0.40, 0.12), np.maximum(0.215 - g.z, np.abs(g.x) - w + 0.06))
    g.cut(np.maximum(o, d - 0.040 - np.abs(g.y)), 0.004)
    v = np.maximum(lancet(np.abs(g.y) - 0.125, g.z, 0.080, 0.40, 0.11), 0.215 - g.z)
    g.cut(np.maximum(v, w - 0.040 - np.abs(g.x)), 0.004)
    # In every field stands somebody no bigger than a finger.
    who = np.minimum(np.sqrt((u / 0.040) ** 2 + ((np.abs(g.y) - d + 0.022) / 0.024) ** 2 + ((g.z - 0.31) / 0.10) ** 2) - 1, np.sqrt((u / 0.021) ** 2 + ((np.abs(g.y) - d + 0.020) / 0.022) ** 2 + ((g.z - 0.427) / 0.026) ** 2) - 1) * 0.022
    g.add(np.maximum(who, np.abs(g.x) - w + 0.07), 0.004)
    # The crest of the ridge.
    ridge = z0 + top + 0.02
    g.add(g.box((0, 0, ridge), (w + 0.03, 0.022, 0.020), soft=0.006), 0.004)
    c = np.mod(g.x + 0.04, 0.08) - 0.04
    g.add(np.maximum(np.maximum(np.abs(np.hypot(c, g.z - ridge - 0.045) - 0.026) - 0.009, np.abs(g.y) - 0.010), np.abs(g.x) - w + 0.03), 0.004)
    for x in (-w - 0.02, 0.0, w + 0.02):
        g.add(turned(g, [(ridge, 0.024), (ridge + 0.04, 0.018), (ridge + 0.055, 0.036), (ridge + 0.085, 0.038), (ridge + 0.11, 0.016), (ridge + 0.13, 0.004)], (x, 0)), 0.004)
    g.weathered(0.0016, 0.05, 4021)
    k = Stone((-0.58, -0.32, 0.18), (0.58, 0.32, 0.60), 0.0130)
    k.add(k.box((0, 0, 0.38), (w - 0.036, d - 0.036, 0.19)))
    return Model('chest-gold', [g.body(GOLD, 1.5), k.body(DARK, 0.05)], (8600, 1900, 340), 512, far=0.4)


def printer():
    """A forge that makes a thing a second time: an empty bed of iron over a fire, and a press above it that waits. The bed lies at 1.02 m."""
    f = Stone((-0.66, -0.54, 0), (0.66, 0.54, 0.96), 0.0105)
    f.add(f.box((0, 0, 0.10), (0.62, 0.50, 0.105), soft=0.016))
    f.add(f.box((0, 0, 0.235), (0.56, 0.44, 0.035), soft=0.014), 0.006)
    f.add(f.box((0, 0, 0.55), (0.50, 0.38, 0.32), soft=0.012))
    f.add(f.box((0, 0, 0.885), (0.57, 0.45, 0.045), soft=0.014), 0.006)
    f.cut(np.maximum(lancet(f.x, f.z, 0.22, 0.50, 0.16), np.maximum(0.33 - f.z, f.y + 0.10)), 0.008)
    f.add(np.maximum(np.maximum(np.abs(lancet(f.x, f.z, 0.22, 0.50, 0.16) - 0.035) - 0.024, np.abs(f.y + 0.39) - 0.025), 0.33 - f.z), 0.006)
    joint(f, np.where((f.z > 0.28) & (f.z < 0.84), np.minimum(np.abs(f.z - 0.55), np.abs(np.abs(f.x) - 0.37 + 0.10 * (f.z > 0.55))), 9), 0.005, 0.02)
    aged(f, 4031, 0.030, 0.6)
    c = Stone((-0.68, -0.52, 0.30), (0.68, 0.52, 2.24), 0.0098)
    c.add(c.box((0, 0, 0.965), (0.52, 0.41, 0.040), soft=0.010))
    c.add(np.maximum(np.maximum(np.maximum(np.abs(c.x) - 0.50, np.abs(c.y) - 0.39), 0.44 - np.maximum(np.abs(c.x), np.abs(c.y) + 0.11)), np.abs(c.z - 1.02) - 0.030), 0.004)
    grid = np.minimum(np.abs(np.mod(c.x + 0.05, 0.10) - 0.05), np.abs(np.mod(c.y + 0.05, 0.10) - 0.05)) - 0.010
    c.add(np.maximum(np.maximum(grid, np.maximum(np.abs(c.x) - 0.44, np.abs(c.y) - 0.33)), np.abs(c.z - 1.004) - 0.012), 0.0)
    for s in (-1, 1):
        at = (s * 0.56, 0)
        a, r = np.arctan2(c.y, c.x - at[0]), np.hypot(c.x - at[0], c.y)
        c.add(np.maximum(r - 0.044 - 0.007 * np.sin(a * 2 + c.z * 46), np.maximum(0.92 - c.z, c.z - 1.98)))
        c.add(turned(c, [(0.86, 0.085), (0.95, 0.090), (0.97, 0.062), (1.05, 0.058)], at), 0.006)
        c.add(turned(c, [(1.82, 0.055), (1.86, 0.085), (1.98, 0.090), (2.00, 0.050), (2.07, 0.055), (2.11, 0.012)], at), 0.006)
        c.add(c.limb((s * 0.54, 0, 1.62), (s * 0.34, 0, 1.86), 0.024), 0.006)
    c.add(np.maximum(np.maximum(np.abs(c.x) - 0.60, np.abs(c.y) - 0.080), np.abs(c.z - 1.90 - 0.05 * np.cos(np.clip(c.x * 3, -PI / 2, PI / 2))) - 0.055), 0.006)
    a, r = np.arctan2(c.y, c.x), np.hypot(c.x, c.y)
    c.add(np.maximum(r - 0.046 - 0.009 * np.sin(a + c.z * 120), np.maximum(1.66 - c.z, c.z - 2.10)), 0.0)
    c.add(c.box((0, 0, 1.655), (0.21, 0.17, 0.038), soft=0.010), 0.006)
    c.add(c.box((0, 0, 1.605), (0.17, 0.13, 0.020), soft=0.008), 0.004)
    c.add(turned(c, [(1.68, 0.12), (1.72, 0.085), (1.76, 0.060)]), 0.006)
    for i in range(4):
        x, y = 0.24 * math.cos(i * PI / 2 + 0.4), 0.24 * math.sin(i * PI / 2 + 0.4)
        c.add(c.limb((0, 0, 2.12), (x, y, 2.12), 0.017), 0.004)
        c.add(c.ball((x, y, 2.12), 0.034), 0.004)
    c.add(turned(c, [(2.07, 0.06), (2.16, 0.065), (2.20, 0.02)]), 0.004)
    # Bars before the fire.
    for i in range(5):
        c.add(c.limb((-0.16 + i * 0.08, -0.34, 0.33), (-0.16 + i * 0.08, -0.34, 0.60 - 0.02 * abs(i - 2)), 0.012))
    c.add(c.box((0, -0.34, 0.41), (0.22, 0.012, 0.014)), 0.003)
    rivets(c, [(x, s * 0.392, 1.022) for x in np.linspace(-0.44, 0.44, 8) for s in (-1, 1)] + [(x, s * 0.084, 1.93) for x in (-0.46, -0.30, 0.30, 0.46) for s in (-1, 1)], 0.014)
    h = Stone((-0.28, -0.38, 0.30), (0.28, 0.0, 0.72), 0.0125)
    h.add(h.ball((0, -0.12, 0.33), (0.23, 0.17, 0.11)))
    h.d = h.d + 0.022 * h.noise(0.07, 4035, 2)
    h.keep(0.32 - h.z)
    g = Stone((-0.68, -0.12, 1.80), (0.68, 0.12, 2.02), 0.0110)
    for s in (-1, 1):
        g.add(turned(g, [(1.875, 0.092), (1.89, 0.104), (1.93, 0.104), (1.945, 0.092)], (s * 0.56, 0)))
    return Model('printer', [f.body(TRIM, 0.9), iron(c, 4033, 1.4), h.body(GLOW, 0.12), g.body(GOLD, 0.15)], (9000, 2000, 380), 512, far=0.5)


def scrapper():
    """A block of stone with a trough in it, and in the trough two rollers full of teeth that turn against each other."""
    f = Stone((-0.70, -0.52, 0), (0.70, 0.52, 1.02), 0.0105)
    f.add(f.box((0, 0, 0.075), (0.66, 0.48, 0.080), soft=0.016))
    f.add(f.box((0, 0, 0.185), (0.61, 0.43, 0.034), soft=0.014), 0.006)
    f.add(np.maximum(np.maximum(np.abs(f.x) - 0.50 - 0.05 * np.abs(f.z - 0.5), np.abs(f.y) - 0.34 - 0.05 * np.abs(f.z - 0.5)), np.abs(f.z - 0.52) - 0.34))
    f.add(f.box((0, 0, 0.90), (0.62, 0.45, 0.075), soft=0.016), 0.008)
    f.add(f.box((0, 0, 0.80), (0.57, 0.40, 0.030), soft=0.012), 0.008)
    f.cut(f.box((0, 0, 0.95), (0.46, 0.30, 0.22), soft=0.02), 0.006)
    for s in (-1, 0, 1):
        o = np.maximum(np.abs(f.x - s * 0.31) - 0.125, np.abs(f.z - 0.50) - 0.19)
        f.cut(np.maximum(o, 0.325 - np.abs(f.y)), 0.008)
        # Broken blades, cut into the stone.
        for k, (dx, lean) in enumerate(((-0.05, 0.30), (0.05, -0.22))):
            x, z = f.x - s * 0.31 - dx, f.z - 0.50
            u, v = x * math.cos(lean) + z * math.sin(lean), z * math.cos(lean) - x * math.sin(lean)
            f.add(np.maximum(np.maximum(np.abs(u) - 0.022 + 0.05 * np.maximum(v - 0.05, 0), np.abs(v) - 0.135), np.abs(np.abs(f.y) - 0.330) - 0.020 + 0.5 * np.abs(u)), 0.004)
    aged(f, 4051, 0.036, 0.62)
    c = Stone((-0.72, -0.40, 0.70), (0.80, 0.40, 1.20), 0.0098)
    along = euler(0, 90, 0)
    for s in (-1, 1):
        y, z = c.y - s * 0.135, c.z - 0.93
        q, a = np.hypot(y, z), np.arctan2(z, y)
        teeth = 0.026 * np.clip(np.sin(a * 9 * s + c.x * 9) * 2.2, -1, 1)
        c.add(np.maximum((q - 0.120 - teeth) * 0.8, np.abs(c.x) - 0.42))
        c.add(c.tube((0, s * 0.135, 0.93), 0.036, 0.62, along), 0.0)
        for t in (-1, 1):
            c.add(c.box((t * 0.54, s * 0.135, 0.985), (0.055, 0.075, 0.075), soft=0.012), 0.004)
        c.add(c.gear((0.655, s * 0.135, 0.93), 0.125, 0.026, 13, 0.030, along), 0.0)
    # The crank.
    c.add(c.limb((0.62, 0.135, 0.93), (0.755, 0.135, 0.93), 0.022))
    c.add(c.limb((0.745, 0.135, 0.93), (0.745, 0.02, 1.13), 0.019), 0.006)
    c.add(c.limb((0.745, 0.02, 1.13), (0.795, 0.02, 1.13), 0.024), 0.004)
    rivets(c, [(t * 0.54, s * 0.135 + u, 1.062) for t in (-1, 1) for s in (-1, 1) for u in (-0.05, 0.05)], 0.013)
    k = Stone((-0.50, -0.34, 0.68), (0.50, 0.34, 0.84), 0.0150)
    k.add(k.box((0, 0, 0.755), (0.455, 0.295, 0.02)))
    return Model('scrapper', [f.body(TRIM, 1.0), iron(c, 4053, 1.3), k.body(DARK, 0.03)], (8800, 2000, 360), 512, far=0.5)


def stall():
    """A low table of a trader: turned legs, a top of three planks with an iron rim, a brass dish for what is sold. The dish lies at 0.80 m."""
    c = Stone((-0.46, -0.40, 0), (0.46, 0.40, 0.82), 0.0080)
    c.add(c.box((0, 0, 0.735), (0.42, 0.345, 0.030), soft=0.010))
    c.add(c.box((0, 0, 0.665), (0.35, 0.275, 0.045), soft=0.008))
    joint(c, np.where(c.z > 0.70, np.abs(np.abs(c.y) - 0.115), 9), 0.004, 0.02)
    for s in (-1, 1):
        for t in (-1, 1):
            c.add(turned(c, [(0.0, 0.040), (0.03, 0.050), (0.06, 0.030), (0.12, 0.038), (0.15, 0.050), (0.19, 0.030), (0.34, 0.046), (0.46, 0.034), (0.50, 0.052), (0.54, 0.036), (0.56, 0.050), (0.70, 0.050)], (s * 0.31, t * 0.235)), 0.0)
        c.add(c.box((s * 0.31, 0, 0.155), (0.020, 0.235, 0.024), soft=0.006), 0.004)
    c.add(c.box((0, 0, 0.155), (0.31, 0.022, 0.022), soft=0.006), 0.004)
    # What is not for sale: two boxes under it.
    c.add(c.box((-0.09, 0.05, 0.27), (0.13, 0.10, 0.085), euler(0, 0, 14), soft=0.006), 0.0)
    grain(c, 0, 4071, 0.003)
    g = Stone((-0.46, -0.40, 0.55), (0.46, 0.40, 0.84), 0.0075)
    edge = np.maximum(np.abs(np.maximum(np.abs(g.x) - 0.425, np.abs(g.y) - 0.350)) - 0.007, np.abs(g.z - 0.735) - 0.022)
    g.add(edge)
    for s in (-1, 1):
        for t in (-1, 1):
            g.add(np.maximum(np.maximum(np.maximum(np.abs(g.x) - 0.434, np.abs(g.y) - 0.359), np.abs(g.z - 0.735) - 0.040), 0.70 - s * g.x - t * g.y), 0.0)
    rivets(g, [(x, s * 0.360, 0.735) for x in np.linspace(-0.3, 0.3, 6) for s in (-1, 1)] + [(s * 0.435, y, 0.735) for y in (-0.2, 0, 0.2) for s in (-1, 1)], 0.010)
    h = Stone((-0.26, -0.26, 0.74), (0.26, 0.26, 0.84), 0.0060)
    h.add(turned(h, [(0.762, 0.12), (0.774, 0.13), (0.784, 0.20), (0.806, 0.228), (0.814, 0.225)]))
    h.cut(turned(h, [(0.782, 0.10), (0.792, 0.18), (0.808, 0.212), (0.83, 0.218)]), 0.003)
    return Model('stall', [c.body(WOOD, 1.2), iron(g, 4073, 0.5), h.body(GOLD, 0.35)], (6600, 1500, 300), 512, far=0.4)


ALL = {'chest-iron': chest_iron, 'chest-silver': chest_silver, 'chest-gold': chest_gold, 'printer': printer, 'scrapper': scrapper, 'stall': stall}
