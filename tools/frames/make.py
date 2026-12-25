"""Builds the avatar frames: public/frames/*.webp and src/ui/frameArt.json.

    python tools/frames/make.py                  all of them
    python tools/frames/make.py higan flame      only these
    python tools/frames/make.py higan --paint    colours and lines again, without Blender

A frame is one file in recipes/. It has `build(k)`, which models it with kit.py inside Blender, and `paint(p)`, which says how
the groups are painted, which lie behind the avatar and which move. Needs Blender 5 (BLENDER=path), NumPy, SciPy, OpenCV, Pillow.
"""
import importlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
CACHE = ROOT / 'node_modules' / '.cache' / 'frames'
OUT = ROOT / 'public' / 'frames'
LIST = ROOT / 'src' / 'ui' / 'frameArt.json'
sys.path[:0] = [str(HERE)]
sys.dont_write_bytecode = True


def model(name):
    """Inside Blender."""
    from kit import Kit

    k = Kit(CACHE / name)
    importlib.import_module(f'recipes.{name}').build(k)
    k.render(only=os.environ.get('ONLY', '').split() or None)


def main():
    if '--model' in sys.argv:
        return model(sys.argv[sys.argv.index('--model') + 1])
    from picture import Picture

    names = [a for a in sys.argv[1:] if not a.startswith('--')] or sorted(p.stem for p in (HERE / 'recipes').glob('[a-z]*.py'))
    blender = os.environ.get('BLENDER', 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe')
    for name in names:
        t = time.time()
        recipe = importlib.import_module(f'recipes.{name}')
        if '--paint' not in sys.argv and hasattr(recipe, 'build'):
            done = subprocess.run([blender, '-b', '--factory-startup', '-P', str(Path(__file__)), '--', '--model', name], capture_output=True, text=True, encoding='utf8', errors='replace')
            if done.returncode or 'Traceback' in done.stdout + done.stderr:
                sys.exit((done.stdout + done.stderr)[-3000:])
        p = Picture(name, CACHE / name)
        recipe.paint(p)
        parts, size = p.save(OUT)
        art = json.loads(LIST.read_text('utf8')) if LIST.exists() else {}
        art[name] = parts
        LIST.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(art[k])}' for k in sorted(art)) + '\n}\n', 'utf8')
        print(f'{name:12} {len(parts)} parts {size / 1024:6.1f} kB  {time.time() - t:5.1f} s', flush=True)


if __name__ == "__main__":
    main()
