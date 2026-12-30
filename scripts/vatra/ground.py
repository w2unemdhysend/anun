"""The floor as a tile that repeats, and fire as a strip of pictures.

blender -b --factory-startup -P ground.py -- OUT_DIR floor|blaze|lick
"""
import math
import pathlib
import sys

import bpy
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import crypt
import kit
from sprites import three

TILE = 8.0
#: columns, lines, pixels of a cell, metres of a cell, radius, height, seconds of one round
FIRES = {'blaze': (8, 4, (192, 256), (2.7, 3.6), 0.74, 3.7, 2.6, 1.7), 'lick': (8, 2, (96, 160), (0.66, 1.1), 0.17, 1.12, 1.9, 0.8)}

out, what = sys.argv[sys.argv.index('--') + 1:][:2]
if what == 'floor':
    scene = kit.fresh(64, (1536, 1536))
    crypt.floor(TILE, [(x * TILE - TILE * 1.5, y * TILE - TILE * 1.5) for x in range(3) for y in range(3)], 1100)
    kit.camera((0, 0, 20), (0, 0, 0), ortho=TILE)
    scene.camera.rotation_euler = (0, 0, 0)
    three(scene, out, 'floor', 64)
else:
    columns, lines, size, (w, h), r, high, power, last = FIRES[what]
    n = columns * lines
    scene = kit.fresh(48, (columns * size[0], lines * size[1]))
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    scene.cycles.volume_step_rate = 0.6
    tilt = math.radians(50)
    for turn in (0, 1):
        for i in range(n):
            col, line = i % columns, i // columns
            x, v = (col + 0.5 - columns / 2) * w, (lines / 2 - line - 1) * h + h * 0.15
            # Two rounds side by side: the second one is where the first will be when it starts again.
            t = (i / n + turn) * last
            ob = crypt.fire((x, v * math.sin(tilt), v * math.cos(tilt) - 0.02 + turn * 0), r, high, power, 3.1, f'{what}{turn}-{i}', 1.55)
            for node in ob.active_material.node_tree.nodes:
                if node.type == 'MAPPING':
                    a = node.inputs['Location'].default_value
                    a[0] += t * 0.16
                    a[2] -= t * 1.15 * (1.0 if what == 'blaze' else 1.5)
            ob['turn'] = turn
    far = 40
    kit.camera((0, -far * math.cos(tilt), far * math.sin(tilt)), (0, 0, 0), ortho=max(columns * w, lines * h))
    for turn in (0, 1):
        for ob in scene.objects:
            if 'turn' in ob:
                ob.hide_render = ob['turn'] != turn
        kit.render(f'{out}/{what}{turn}.png')
