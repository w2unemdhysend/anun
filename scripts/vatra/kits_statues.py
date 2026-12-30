"""Who stands in the niches. A mannequin takes its pose, a cloak of real cloth is laid over it and falls, and what comes to rest is stone.

Nobody of a real faith: a keeper with an old book, one who mourns, a warden in armour, one who carries a lamp.
"""
import math

import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

from kits_core import PI, TRIM, Model, Stone, coords, folds, link, ngon, polar, step, thinned, triangles, turned
from kits_crypt import dressed, eight, face, hand
from kits_core import step
from sculpt import euler, f32

G = 0.20


def solid(c, me):
    """A closed mesh as distances on the grid of a piece of clay."""
    p = (coords(me) - np.asarray(c.lo, f32)) / c.step
    t = triangles(me)
    g = openvdb.FloatGrid.createLevelSetFromPolygons(p.astype(np.float64), triangles=t.astype(np.uint32), halfWidth=5.0)
    out = np.full(c.d.shape, 5.0, f32)
    g.copyToArray(out, ijk=(0, 0, 0))
    return out * c.step


def mannequin(limbs, head, hip=1.0, chest=(0.165, 0.115)):
    c = Stone((-0.46, -0.44, G - 0.02), (0.46, 0.34, 1.98), 0.011)
    c.add(c.round([G, 0.6, hip], [0.150, 0.155, 0.160], 0.80))
    c.keep(hip + 0.02 - c.z)
    c.add(c.ball((0, 0.0, 1.02), (0.170, 0.130, 0.130)), 0.05)
    c.add(c.ball((0, 0.0, 1.30), (chest[0], chest[1], 0.200)), 0.08)
    c.add(c.limb((-0.150, 0.005, 1.475), (0.150, 0.005, 1.475), 0.062), 0.06)
    for points, rs in limbs:
        c.add(c.string(points, rs), 0.02)
    c.add(c.limb((0, 0.0, 1.46), head, 0.060), 0.03)
    c.add(c.ball((head[0], head[1] + 0.012, head[2] + 0.022), (0.090, 0.112, 0.128)), 0.02)
    return c


def draped(body, line, open_, deep=0.90, wide=1.22, seed=1, frames=48, around=124, up=0.0125, pin=0.10, stiff=1.6, top=True, floor=True, more=()):
    """Lays cloth around a mannequin and lets it fall. `line`: heights and radii from the crown down, `open_(z)`: half of the gap in front, in radians."""
    s = bpy.context.scene
    zs, rs = [p[0] for p in line], [p[1] for p in line]
    # Rows at even distances along the profile.
    long = np.concatenate([[0], np.cumsum(np.hypot(np.diff(zs), np.diff(rs)))])
    n = int(long[-1] / up)
    q = np.linspace(0, long[-1], n)
    z, r = np.interp(q, long, zs), np.interp(q, long, rs)
    a = np.linspace(-PI, PI, around + 1)[:-1]
    rnd = np.random.default_rng(seed)
    wave = sum(rnd.uniform(0.5, 1) * np.sin(a * k + rnd.uniform(0, 6.28)) for k in (7, 11, 13, 17, 23)) / 3
    grow = np.clip((q - 0.16) / 0.9, 0, 1) ** 0.8
    rr = r[:, None] * (1 + 0.085 * wave[None] * grow[:, None])
    # 0 is in front.
    p = np.stack([np.sin(a)[None] * rr, -np.cos(a)[None] * rr * deep, np.repeat(z[:, None], around, 1)], 2).astype(f32)
    gap = np.array([open_(v) for v in z])[:, None] > np.abs(a)[None]
    quads = []
    for i in range(n - 1):
        for j in range(around):
            k = (j + 1) % around
            if not (gap[i, j] or gap[i, k] or gap[i + 1, j] or gap[i + 1, k]):
                quads.append((i * around + j, i * around + k, (i + 1) * around + k, (i + 1) * around + j))
    me = bpy.data.meshes.new('cloth')
    me.from_pydata(p.reshape(-1, 3).tolist(), [], quads)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = link('cloth', me)
    held = ob.vertex_groups.new(name='held')
    crown = [v.index for v in me.vertices if (v.co.z > zs[0] - pin)]
    held.add(crown, 1.0, 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH')
    k = m.settings
    k.quality, k.mass, k.air_damping, k.time_scale = 7, 0.35, 1.6, 1.25
    k.tension_stiffness = k.compression_stiffness = 22
    k.shear_stiffness, k.bending_stiffness = 6, stiff
    k.tension_damping = k.compression_damping = k.shear_damping = 14
    k.bending_damping = 0.8
    k.vertex_group_mass, k.pin_stiffness = 'held', 1.0
    k.shrink_min = 1 - wide
    m.collision_settings.collision_quality = 3
    m.collision_settings.distance_min = 0.009
    m.collision_settings.use_self_collision = True
    m.collision_settings.self_distance_min = 0.007
    m.collision_settings.self_friction = 6
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    hard = [link('body', body)]
    if floor:
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.6, depth=0.2, location=(0, 0, G - 0.1 + 0.004))
        hard.append(bpy.context.object)
    hard += [link('more', q) for q in more]
    for h in hard:
        h.modifiers.new('hit', 'COLLISION')
        h.collision.thickness_outer, h.collision.cloth_friction = 0.006, 25
    s.frame_start, s.frame_end = 1, frames
    s.gravity = (0, 0, -9.81)
    for f in range(1, frames + 1):
        s.frame_set(f)
    t = ob.modifiers.new('thick', 'SOLIDIFY')
    t.thickness, t.offset = 0.026, 0.0
    bpy.context.view_layer.update()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for h in (ob, *hard):
        bpy.data.objects.remove(h)
    s.frame_set(1)
    return out


def brim(zs, gaps, z0, z1):
    """How far a cloak is open in front, with a round arch over the face."""
    return lambda z: 0.0 if z > z1 else float(gaps[-1] * math.sqrt(max(0.0, 1 - ((z - z0) / (z1 - z0)) ** 2))) if z > z0 else float(np.interp(z, zs, gaps))


def cowl(c, z, seed, r=0.105, deep=0.86):
    """Loose folds around the neck."""
    f = folds(seed, 6, 0.016, 1.2)
    a = np.arctan2(c.x, -c.y)
    for i in range(3):
        q = z - 0.036 * i
        drop = 0.050 * np.maximum(np.cos(a), 0) * (0.6 + 0.5 * i)
        c.add(c.ring((0, -0.012 - 0.006 * i, 0), 0.0, 0.0) * 0 + np.sqrt((np.sqrt(c.x ** 2 + ((c.y + 0.012 + 0.006 * i) / deep) ** 2) - r - 0.022 * i - f(a, c.z)) ** 2 + (c.z - q + drop) ** 2) - 0.026, 0.008)


def under(c, line, deep, seed, waves, much, grow, at=(0, 0), k=0.0):
    """The long garment below it: pleats cut deep, as they were in stone."""
    zs, rs = [p[0] for p in line], [p[1] for p in line]
    f = folds(seed, waves, much, 0.35)
    d = c.round(zs, rs, deep, lambda a, z: f(a, z) * np.interp(z, *zip(*grow)).astype(f32), at)
    return c.add(np.maximum(np.maximum(d, c.z - zs[-1]), zs[0] - c.z), k)


def plinth(seed):
    c = Stone((-0.42, -0.42, 0), (0.42, 0.42, G + 0.03), 0.0085)
    c.add(turned(c, [(-0.02, 0.385), (0.055, 0.385), (0.065, 0.355), (0.10, 0.33), (0.135, 0.345), (0.145, 0.38), (G, 0.385)], shape=eight))
    c.chipped(0.034, 0.65, seed, 0.2)
    c.weathered(0.004, 0.14, seed + 1)
    return c.body(TRIM, 0.6)


def cut_in_stone(c, seed, weight, chips=0.012):
    c.rounded(0.010)
    c.chipped(chips, 0.45, seed, 0.15)
    c.weathered(0.0030, 0.11, seed + 1)
    c.cracked(0.7, 0.003, 0.02, seed + 2, 0.14)
    return c.body(TRIM, weight, True, lump=(0.004, 0.014))


def sleeve(c, elbow, wrist, r0, r1, low, k=0.015):
    """Wide at the hand: it hangs down from the forearm in two folds."""
    e, w = Vector(elbow), Vector(wrist)
    for t in np.linspace(0, 1, 9):
        p = e.lerp(w, t)
        z = p.z - r0 - (0.04 + low * t ** 0.8) * (0.92 + 0.08 * math.sin(t * 9))
        c.add(c.limb(tuple(p), (p.x * 1.02, p.y + 0.012 * t, z), r0 + (r1 - r0) * t, 0.012 + 0.010 * (1 - t)), 0.018)


def keeper():
    head, turn = Vector((0.0, -0.040, 1.700)), euler(14, 0, 8)
    arms = [([(-0.175, 0.01, 1.47), (-0.225, -0.045, 1.19), (-0.080, -0.215, 1.20)], [0.060, 0.052, 0.038]), ([(0.175, 0.01, 1.47), (0.232, -0.040, 1.20), (0.090, -0.215, 1.285)], [0.060, 0.052, 0.038])]
    m = mannequin(arms, tuple(head))
    body = thinned(m.body().mesh, 9000)
    cloth = draped(body, [(1.868, 0.004), (1.862, 0.050), (1.835, 0.100), (1.780, 0.135), (1.68, 0.150), (1.58, 0.165), (1.52, 0.215), (1.45, 0.275), (1.25, 0.330), (0.90, 0.350), (0.50, 0.370), (G + 0.012, 0.392)],
                   brim([G, 0.9, 1.25, 1.42, 1.50, 1.62], [0.62, 0.70, 0.72, 0.42, 0.36, 0.60], 1.62, 1.835), seed=5)
    c = Stone((-0.46, -0.46, G - 0.02), (0.46, 0.44, 1.92), 0.0066)
    under(c, [(G - 0.02, 0.268), (G + 0.05, 0.258), (0.60, 0.205), (1.06, 0.158), (1.30, 0.165), (1.46, 0.150), (1.53, 0.085)], 0.84, 11, 17, 0.052, [(0.2, 1.0), (0.8, 0.85), (1.05, 0.55), (1.2, 0.22), (1.45, 0.10)], (0, -0.012))
    c.add(c.ring((0, -0.012, 1.055), 0.158, 0.017, wide=0.84), 0.006)
    c.add(c.string([(0.03, -0.158, 1.05), (0.045, -0.190, 0.88), (0.040, -0.212, 0.66)], [0.014, 0.012, 0.013]), 0.004)
    c.add(c.string([(0.03, -0.158, 1.05), (0.012, -0.190, 0.93), (0.006, -0.206, 0.76)], [0.014, 0.012, 0.013]), 0.004)
    for points, rs in arms:
        c.add(c.string(points, [r + 0.012 for r in rs]), 0.015)
    sleeve(c, arms[0][0][1], arms[0][0][2], 0.050, 0.046, 0.20)
    sleeve(c, arms[1][0][1], arms[1][0][2], 0.050, 0.046, 0.17)
    cowl(c, 1.555, 13)
    c.add(solid(c, cloth), 0.010)
    out = [plinth(300), cut_in_stone(c, 301, 1.0)]
    h = Stone((-0.20, -0.36, 1.10), (0.20, -0.10, 1.48), 0.0042)
    t = euler(-14, 0, 6)
    at = (0.000, -0.245, 1.275)
    h.add(h.box(at, (0.082, 0.022, 0.110), t, 0.007))
    h.cut(np.maximum(h.box(at, (0.2, 0.014, 0.102), t), -h.box(at, (0.074, 0.05, 0.102), t)))
    h.add(np.maximum(h.box(at, (0.030, 0.026, 0.030), t @ euler(0, 45, 0), 0.004), -h.box(at, (0.020, 0.05, 0.020), t @ euler(0, 45, 0))), 0.002)
    hand(h, (-0.092, -0.232, 1.185), (0.86, -0.22, 0.46), (0.1, 1, 0.1), 1.05, 0.30)
    hand(h, (0.108, -0.235, 1.325), (-0.75, -0.42, -0.30), (0.0, 0.9, -0.3), 1.05, 0.55)
    out.append(dressed(h, 'hands', 304, 1.8))
    f, _ = face(tuple(head), 1.0, turn, 1, beard=True, stepsize=0.0040)
    out.append(dressed(f, 'face', 306, 2.2))
    return Model('keeper', out, (9500, 2200, 460), 1024, far=0.5)


def mourner():
    head, turn = Vector((0.0, -0.085, 1.655)), euler(33, 0, 0)
    arms = [([(s * 0.172, 0.0, 1.455), (s * 0.222, -0.060, 1.175), (s * 0.042, -0.235, 1.262)], [0.060, 0.052, 0.036]) for s in (-1, 1)]
    m = mannequin(arms, tuple(head))
    body = thinned(m.body().mesh, 9000)
    cloth = draped(body, [(1.832, 0.004), (1.826, 0.050), (1.800, 0.100), (1.745, 0.138), (1.65, 0.158), (1.56, 0.175), (1.50, 0.220), (1.43, 0.275), (1.25, 0.325), (0.90, 0.345), (0.50, 0.365), (G + 0.012, 0.392)],
                   brim([G, 0.9, 1.20, 1.40, 1.50, 1.58], [0.34, 0.50, 0.62, 0.40, 0.32, 0.58], 1.58, 1.785), seed=9, wide=1.26)
    c = Stone((-0.46, -0.46, G - 0.02), (0.46, 0.44, 1.90), 0.0066)
    under(c, [(G - 0.02, 0.275), (G + 0.05, 0.262), (0.60, 0.208), (1.05, 0.155), (1.28, 0.162), (1.44, 0.145), (1.51, 0.080)], 0.84, 17, 19, 0.055, [(0.2, 1.0), (0.8, 0.85), (1.05, 0.5), (1.2, 0.22), (1.45, 0.10)], (0, -0.012))
    for points, rs in arms:
        c.add(c.string(points, [r + 0.012 for r in rs]), 0.015)
        sleeve(c, points[1], points[2], 0.050, 0.046, 0.26)
    cowl(c, 1.535, 19)
    c.add(solid(c, cloth), 0.010)
    out = [plinth(320), cut_in_stone(c, 321, 1.0)]
    h = Stone((-0.09, -0.38, 1.20), (0.09, -0.18, 1.54), 0.0040)
    for s in (-1, 1):
        hand(h, (s * 0.021, -0.250, 1.278), (-s * 0.05, -0.18, 1.0), (-s, 0, 0), 1.05, 0.02, 0.0)
    out.append(dressed(h, 'hands', 324, 1.8))
    f, _ = face(tuple(head), 1.0, turn, 2, stepsize=0.0040)
    out.append(dressed(f, 'face', 326, 2.2))
    return Model('mourner', out, (9500, 2200, 460), 1024, far=0.5)


def warden():
    """In old armour, both hands on the pommel of a great sword, a cloak over the shoulders."""
    y = -0.315
    arms = [([(s * 0.195, 0.0, 1.455), (s * 0.262, -0.075, 1.185), (s * 0.060, -0.275, 1.135)], [0.066, 0.058, 0.046]) for s in (-1, 1)]
    m = Stone((-0.46, -0.44, G - 0.02), (0.46, 0.34, 1.98), 0.011)
    m.add(m.round([G, 0.6, 1.0], [0.215, 0.195, 0.170], 0.80))
    m.add(m.round([0.98, 1.08, 1.24, 1.40, 1.50, 1.56], [0.170, 0.160, 0.196, 0.210, 0.170, 0.09], 0.80), 0.02)
    for s in (-1, 1):
        m.add(m.ball((s * 0.215, 0.0, 1.455), (0.112, 0.120, 0.096)), 0.03)
    m.add(m.ball((0, -0.02, 1.70), (0.110, 0.130, 0.150)), 0.02)
    body = thinned(m.body().mesh, 9000)
    cloth = draped(body, [(1.585, 0.120), (1.575, 0.165), (1.555, 0.235), (1.515, 0.310), (1.44, 0.345), (1.20, 0.350), (0.90, 0.360), (0.50, 0.380), (G + 0.012, 0.400)],
                   lambda z: np.interp(z, [G, 0.9, 1.30, 1.48, 1.56, 1.59], [1.18, 1.22, 1.20, 0.98, 0.62, 0.50]), seed=15, pin=0.045)
    c = Stone((-0.46, -0.46, G - 0.02), (0.46, 0.44, 1.66), 0.0064)
    # A long coat, split in front, and the legs in it.
    under(c, [(0.36, 0.255), (0.60, 0.225), (0.90, 0.190), (1.02, 0.170)], 0.80, 31, 15, 0.045, [(0.36, 1.0), (0.85, 0.7), (1.0, 0.15)])
    c.cut(np.maximum(np.maximum(np.abs(c.x) - 0.012 - 0.10 * np.clip((0.98 - c.z) / 0.62, 0, 1), c.y + 0.03), c.z - 0.98), 0.012)
    c.keep(0.385 + 0.022 * np.sin(np.arctan2(c.y, c.x) * 11) - c.z, 0.006)
    for s in (-1, 1):
        c.add(c.string([(s * 0.095, -0.01, 1.0), (s * 0.108, -0.045, 0.64), (s * 0.118, -0.012, 0.27)], [0.092, 0.070, 0.054]))
        c.add(c.ball((s * 0.108, -0.078, 0.655), (0.060, 0.048, 0.072)), 0.008)
        for z, r in ((0.575, 0.076), (0.49, 0.077), (0.40, 0.072), (0.31, 0.066)):
            c.add(c.ring((s * 0.113, -0.026, z), r - 0.010, 0.0115), 0.006)
        for t in np.linspace(0, 1, 4):
            c.add(c.ball((s * (0.118 + 0.020 * t), -0.020 - 0.105 * t, G + 0.045 - 0.006 * t), (0.056 - 0.006 * t, 0.050, 0.046 - 0.012 * t)), 0.004)
    # Breast with a ridge, belly of hoops, a belt.
    f = c.round([1.12, 1.20, 1.32, 1.42, 1.50, 1.55], [0.178, 0.196, 0.214, 0.208, 0.170, 0.095], 0.80)
    c.add(f - 0.020 * np.exp(-(c.x / 0.040) ** 2) * step(-0.05, -0.12, c.y), 0.004)
    for i, z in enumerate((1.145, 1.095, 1.045)):
        c.add(np.maximum(c.round([z - 0.04, z + 0.05], [0.196 - 0.004 * i, 0.182 - 0.004 * i], 0.82), np.abs(c.z - z) - 0.034), 0.002)
    c.add(c.ring((0, 0, 0.990), 0.186, 0.021, wide=0.84), 0.006)
    c.add(np.maximum(c.box((0, -0.168, 0.985), (0.034, 0.022, 0.034), euler(0, 45, 0), 0.006), -c.box((0, -0.19, 0.985), (0.016, 0.022, 0.016), euler(0, 45, 0))), 0.004)
    for s in (-1, 1):
        # Tassets over the thighs.
        c.add(np.maximum(c.box((s * 0.105, -0.148, 0.865), (0.066, 0.016, 0.095), euler(-9, 0, s * 24), 0.012), 0), 0.006)
        for i in range(4):
            c.add(np.maximum(c.ball((s * (0.222 + 0.018 * i), -0.006, 1.470 - 0.052 * i), (0.104 - 0.008 * i, 0.122 - 0.008 * i, 0.082), euler(0, s * (12 + 11 * i), 0)), (1.446 - 0.056 * i) - c.z + s * (c.x - s * 0.22) * -0.35), 0.003)
        c.add(c.string(arms[(s + 1) // 2][0], [0.062, 0.060, 0.048]), 0.010)
        e = arms[(s + 1) // 2][0][1]
        c.add(c.ball(e, (0.058, 0.070, 0.062)), 0.005)
        c.add(c.ring(e, 0.058, 0.010, euler(20, s * 20, 0)), 0.004)
        c.add(c.limb((s * 0.150, -0.185, 1.160), (s * 0.075, -0.262, 1.140), 0.052, 0.064), 0.006)
    c.add(solid(c, cloth), 0.008)
    # Two clasps hold the cloak.
    for s in (-1, 1):
        c.add(c.ball((s * 0.105, -0.150, 1.485), (0.030, 0.018, 0.030)), 0.004)
    out = [plinth(340), cut_in_stone(c, 341, 1.0)]
    w = Stone((-0.20, -0.42, G - 0.02), (0.20, -0.20, 1.26), 0.0045)
    blade = np.maximum(np.abs(w.x) - np.interp(w.z, [G, G + 0.10, 0.92], [0.004, 0.038, 0.050]).astype(f32), np.abs(w.y - y) - 0.017 * np.clip(1.25 - np.abs(w.x) / 0.055, 0.2, 1) + 0.005 * (np.abs(w.x) < 0.011))
    w.add(np.maximum(blade, np.maximum(G - w.z, w.z - 0.94)))
    for s in (-1, 1):
        w.add(w.string([(0, y, 0.945), (s * 0.075, y, 0.952), (s * 0.130, y, 0.915), (s * 0.148, y, 0.865)], [0.025, 0.021, 0.018, 0.013]), 0.006)
    w.add(w.limb((0, y, 0.94), (0, y, 1.14), 0.019), 0.004)
    w.add(w.ball((0, y, 1.185), (0.042, 0.034, 0.038)), 0.004)
    hand(w, (0.082, -0.288, 1.160), (-0.95, -0.24, 0.02), (0.0, 0.50, -1), 1.12, 0.60)
    hand(w, (-0.086, -0.284, 1.110), (0.95, -0.27, 0.05), (0.0, 0.65, -0.7), 1.12, 0.68)
    out.append(dressed(w, 'sword', 348, 1.4))
    # A closed helmet: a slit, a ridge, holes to breathe through, and a crest that is mostly gone.
    q = Stone((-0.20, -0.24, 1.44), (0.20, 0.22, 2.02), 0.0044)
    t = euler(12, 0, 0)
    o = Vector((0, -0.036, 1.700))
    x, yy, z = q.local(tuple(o), t)
    at = lambda a, b, d: tuple(o + t.to_3x3() @ Vector((a, b, d)))
    skull = q.ball(at(0, 0.012, 0.045), (0.102, 0.126, 0.128), t)
    q.add(np.maximum(skull, -0.020 - z))
    # The visor comes to a blunt keel.
    keel = np.maximum(np.sqrt((x / 0.104) ** 2 + np.minimum((yy - 0.01) / 0.140, 0) ** 2 + np.maximum((yy - 0.01) / 0.118, 0) ** 2) - 1, 0) * 0.10 + np.minimum(np.sqrt((x / 0.104) ** 2 + ((yy - 0.01) / 0.130) ** 2) - 1, 0) * 0.10
    jaw = np.interp(z, [-0.150, -0.110, 0.030], [0.030, 0.010, 0.0]).astype(f32)
    q.add(np.maximum(keel + jaw - 0.014 * np.exp(-(x / 0.018) ** 2) * (yy < 0), np.maximum(-0.150 - z, z - 0.060)), 0.004)
    q.add(np.maximum(np.maximum(np.abs(z - 0.052) - 0.011, keel - 0.006), 0 * x), 0.003)
    q.cut(np.maximum(np.maximum(np.abs(z - 0.020 - 0.05 * np.abs(x)) - 0.0085, np.abs(x) - 0.084), yy + 0.02), 0.002)
    for i in range(4):
        for s in (-1, 1):
            q.cut(np.maximum(q.limb(at(s * (0.026 + 0.014 * i), -0.20, -0.034 - 0.012 * i), at(s * (0.022 + 0.012 * i), -0.05, -0.034 - 0.012 * i), 0.0062), yy + 0.02), 0.001)
    q.add(np.maximum(np.maximum(np.abs(x) - 0.0105, q.ball(at(0, 0.016, 0.052), (0.150, 0.150, 0.152), t)), np.maximum(0.055 - z, -(yy + 0.10))), 0.006)
    q.broken(355, 0.16, (at(0, 0.10, 0.185), (0.2, 0.9, 0.7)), 0.05)
    # Its collar in two plates.
    for i in range(2):
        q.add(np.maximum(np.abs(q.round([1.44, 1.50, 1.56, 1.62], [0.170 - 0.02 * i, 0.150 - 0.02 * i, 0.118 - 0.01 * i, 0.108], 0.95, None, (0, -0.006))) - 0.010, np.abs(q.z - 1.515 - 0.045 * i) - 0.032), 0.004)
    q.add(q.limb((0, -0.005, 1.46), at(0, 0.0, -0.06), 0.085), 0.0)
    out.append(dressed(q, 'helm', 351, 1.7))
    return Model('warden', out, (9800, 2200, 460), 1024, far=0.5)


ALL = {'keeper': keeper, 'mourner': mourner, 'warden': warden}
