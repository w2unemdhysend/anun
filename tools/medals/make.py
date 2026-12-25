"""Strikes the medals in Blender and photographs them.

  blender -b --factory-startup -P tools/medals/make.py -- <out folder> <size> <samples> [name.tier ...]

Every pin is built from the flat cells in marks.py: a body with a real thickness, a wire around every cell, enamel between
the wires. One lamp from the upper left, one weak sheet of light from below, nothing else.
"""
import math
import os
import re
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from marks import PINS, TRACK  # noqa: E402

THICK = 5.0
WIRE = 0.85
STEP = 1.15

ENAMEL = {'r': '#cf2328', 'b': '#1c56c4', 'g': '#17803f', 'y': '#f3b21a', 'c': '#fbeed6', 'k': '#2a121b', 'p': '#ef7f96', 'o': '#ea6a24'}
METAL = {1: ('#b8633a', 0.34), 2: ('#a9b4c2', 0.25), 3: ('#e9ab36', 0.22)}


# ------------------------------------------------------------ paths

def trace(d, fine=14):
    """An SVG path as closed or open runs of points."""
    parts = re.findall(r'[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?', d)
    runs, run = [], []
    x = y = sx = sy = 0.0
    cmd, i = '', 0

    def num():
        nonlocal i
        i += 1
        return float(parts[i - 1])

    while i < len(parts):
        if parts[i].isalpha():
            cmd = parts[i]
            i += 1
        rel = cmd.islower()
        c = cmd.lower()
        ox, oy = (x, y) if rel else (0.0, 0.0)
        if c == 'm':
            if run:
                runs.append((run, False))
            x, y = num() + ox, num() + oy
            sx, sy, run = x, y, [(x, y)]
            cmd = 'l' if rel else 'L'
        elif c == 'l':
            x, y = num() + ox, num() + oy
            run.append((x, y))
        elif c == 'h':
            x = num() + ox
            run.append((x, y))
        elif c == 'v':
            y = num() + oy
            run.append((x, y))
        elif c in 'cs':
            if c == 'c':
                x1, y1 = num() + ox, num() + oy
            else:
                x1, y1 = x, y
            x2, y2 = num() + ox, num() + oy
            x3, y3 = num() + ox, num() + oy
            for k in range(1, fine + 1):
                t = k / fine
                a, b, e, f = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
                run.append((a * x + b * x1 + e * x2 + f * x3, a * y + b * y1 + e * y2 + f * y3))
            x, y = x3, y3
        elif c == 'a':
            rx, ry, _, large, sweep = num(), num(), num(), num(), num()
            ex, ey = num() + ox, num() + oy
            # The end points, turned into a middle and two angles. No path here is tilted.
            dx, dy = (x - ex) / 2 / rx, (y - ey) / 2 / ry
            q = dx * dx + dy * dy
            if q > 1:
                rx, ry, dx, dy, q = rx * q ** 0.5, ry * q ** 0.5, dx / q ** 0.5, dy / q ** 0.5, 1.0
            k = math.sqrt(max(0.0, 1 - q) / q) * (-1 if large == sweep else 1)
            cx, cy = k * dy, -k * dx
            a0, a1 = math.atan2(dy - cy, dx - cx), math.atan2(-dy - cy, -dx - cx)
            mx, my = (x + ex) / 2 + cx * rx, (y + ey) / 2 + cy * ry
            if sweep and a1 <= a0:
                a1 += 2 * math.pi
            if not sweep and a1 >= a0:
                a1 -= 2 * math.pi
            n = max(4, int(abs(a1 - a0) / 0.13))
            run += [(mx + rx * math.cos(a0 + (a1 - a0) * j / n), my + ry * math.sin(a0 + (a1 - a0) * j / n)) for j in range(1, n + 1)]
            x, y = ex, ey
        elif c == 'z':
            runs.append((run, True))
            x, y, run = sx, sy, []
        else:
            raise ValueError(cmd)
    if run:
        runs.append((run, False))
    out = []
    for points, closed in runs:
        clean = [p for j, p in enumerate(points) if j == 0 or math.dist(p, points[j - 1]) > 1e-3]
        if closed and math.dist(clean[0], clean[-1]) < 1e-3:
            clean.pop()
        if len(clean) > 1:
            out.append((clean, closed))
    return out


# ------------------------------------------------------------ things

def rgb(hexa):
    v = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v], 1)


def stuff(name, colour, rough, metal=0.0, grain=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(colour)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    # Enamel is no plastic: the lamp must not lie on it as a white film.
    b.inputs['Specular IOR Level'].default_value = 0.5 if metal else 0.16
    if grain:
        # Sandblasted: only the light breaks on it, the colour stays even.
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 1.7
        noise.inputs['Detail'].default_value = 3
        where = nodes.new('ShaderNodeTexCoord')
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = grain
        bump.inputs['Distance'].default_value = 0.35
        links.new(where.outputs['Object'], noise.inputs['Vector'])
        links.new(noise.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def curve(name, runs, material, z, depth=0.0, wire=0.0, bevel=0.0):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D' if wire else '2D'
    if wire:
        data.bevel_depth = wire
        data.bevel_resolution = 4
        data.use_fill_caps = True
    else:
        data.fill_mode = 'BOTH'
        data.extrude = depth / 2
        data.bevel_depth = bevel
        data.bevel_resolution = 2
    for points, closed in runs:
        s = data.splines.new('POLY')
        s.points.add(len(points) - 1)
        for p, (x, y) in zip(s.points, points):
            p.co = (x - 32, 32 - y, 0, 1)
        s.use_cyclic_u = closed
    data.materials.append(material)
    o = bpy.data.objects.new(name, data)
    o.location.z = z
    bpy.context.collection.objects.link(o)
    o.parent = HOLDER
    return o


def pin(name, tier):
    if tier:
        tone, rough = METAL[tier]
        wire = stuff('wire', tone, rough, 1.0)
        bare = stuff('bare', tone, rough + 0.2, 1.0, 0.55)
        body = stuff('body', tone, rough + 0.08, 1.0)
        fill = {k: stuff(k, c, 0.42) for k, c in ENAMEL.items()}
        fill['m'] = bare
        if tier == 1:
            # Copper gets no enamel. What would be dark is left rough, the rest is brushed.
            dark = stuff('dark', '#5a2c1a', 0.62, 0.85, 0.8)
            fill = {k: dark if k in 'krbg' else bare for k in fill}
        if tier == 2:
            # One colour besides cream and ink.
            own = {'classic': 'r', 'social': 'b', 'action': 'g'}[TRACK[name]]
            fill = {k: v if k in 'ckm' + own else bare for k, v in fill.items()}
    else:
        wire = body = stuff('cast', '#c9b28d', 0.8)
        light = stuff('cast2', '#bfa67f', 0.85)
        fill = {k: light for k in [*ENAMEL, 'm']}
    z = 0.0
    for i, (d, colour, *wide) in enumerate(PINS[name]):
        runs = trace(d)
        if colour is None:
            curve(f'line{i}', runs, wire, z + 0.1, wire=wide[0])
            continue
        z += STEP
        curve(f'body{i}', runs, body, (z - THICK) / 2 - 0.12, depth=z + THICK - 0.24)
        curve(f'fill{i}', runs, fill[colour], z - 0.1, depth=0.2)
        curve(f'wire{i}', runs, wire, z - 0.12, wire=WIRE * (wide[0] if wide else 1))


def lamp(name, where, size, power, tone='#ffffff'):
    data = bpy.data.lights.new(name, 'AREA')
    data.shape = 'RECTANGLE'
    data.size, data.size_y = size
    data.energy = power
    data.color = rgb(tone)[:3]
    o = bpy.data.objects.new(name, data)
    o.location = where
    bpy.context.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = (-Vector(where)).to_track_quat('-Z', 'Y').to_euler()


def studio(size, samples):
    global HOLDER
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 6
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('room')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = rgb('#8d7a74')
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    scene.world = world
    cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 73
    cam.location = (0, 0, 120)
    cam.data.clip_end = 400
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    lamp('key', (-60, 75, 80), (60, 60), 125000, '#fff6ea')
    lamp('sheet', (50, -70, 60), (90, 40), 17000, '#cfdcff')
    HOLDER = bpy.data.objects.new('holder', None)
    HOLDER.rotation_euler = (math.radians(-17), math.radians(-9), 0)
    bpy.context.collection.objects.link(HOLDER)


def main():
    out, size, samples, *only = sys.argv[sys.argv.index('--') + 1:]
    os.makedirs(out, exist_ok=True)
    jobs = [j.split('.') for j in only] or [(n, t) for n in PINS for t in range(4)]
    for name, tier in jobs:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        studio(int(size), int(samples))
        pin(name, int(tier))
        bpy.context.scene.render.filepath = os.path.join(os.path.abspath(out), f'{name}-{tier}.png')
        bpy.ops.render.render(write_still=True)


main()
