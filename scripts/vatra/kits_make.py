"""Sculpts the carved parts of the lands and writes them down as numbers.

blender -b --factory-startup -P kits_make.py -- FOLDER NAME ...   (no names: all of them)
Then kits_pack.py makes the files for the game, and kits_look.py takes pictures of them.
"""
import importlib
import pathlib
import sys
import traceback

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import kits_core

SETS = ('kits_crypt', 'kits_statues', 'kits_hall', 'kits_city', 'kits_lands', 'kits_coast', 'kits_items', 'kits_works')


def everything():
    out = {}
    for name in SETS:
        if (pathlib.Path(__file__).parent / f'{name}.py').exists():
            out.update(importlib.import_module(name).ALL)
    return out


if __name__ == '__main__':
    folder, *names = sys.argv[sys.argv.index('--') + 1:]
    known = everything()
    for name in names or known:
        try:
            kits_core.setup()
            kits_core.make(known[name](), folder)
        except Exception:
            traceback.print_exc()
            print(f'FAILED {name}', flush=True)
