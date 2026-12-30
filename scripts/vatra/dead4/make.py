"""The dead of phase 4, built plate by plate like everybody else.

python scripts/vatra/dead4/make.py OUT_DIR NAME ...
"""
import importlib
import sys

from common import *  # noqa: F401,F403

NAMES = ('lancer', 'drowned', 'censer', 'dancer', 'ringer', 'flung')

if __name__ == '__main__':
    out = sys.argv[1]
    for n in sys.argv[2:] or NAMES:
        getattr(importlib.import_module(n), n)().write(out)
