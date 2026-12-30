"""python scripts/vatra/creeps/make.py OUT_DIR NAME ... [form]"""
import importlib
import sys

if __name__ == '__main__':
    out, *names = sys.argv[1:]
    form = 'form' in names
    for n in names:
        if n != 'form':
            getattr(importlib.import_module(n), n)().write(out, form)
