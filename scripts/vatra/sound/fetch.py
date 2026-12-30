"""Brings the raw recordings for the sounds of VATRA: python -I -X utf8 scripts/vatra/sound/fetch.py [folder]

sources.tsv says which file of which item. Everything there is CC0 by the word of whoever has put it up:
- archive.org: "The Complete Designer's Choice SFX Collection" by Nicholas A. Judy, and the Sunset Editorial and Red libraries
  that Craig Smith of USC has digitized. The page of an item says so, and is kept beside its sounds (meta/<item>.json).
- github.com/lavenderdotpet/CC0-Public-Domain-Sounds: packs of Kenney and of Ben Burnes, with their own licence texts.
The files stay outside of the repository. Nothing in them is run.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("VATRA_SOUND_RAW", "G:/ANUN-assets/phase4/sound")
AGENT = {"User-Agent": "asset-fetch/1.0"}
GIT = "https://raw.githubusercontent.com/lavenderdotpet/CC0-Public-Domain-Sounds/HEAD/"


def get(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst):
        return True
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    for turn in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90) as r:
                data = r.read()
            with open(dst + ".part", "wb") as f:
                f.write(data)
            os.replace(dst + ".part", dst)
            return True
        except Exception as e:
            print("again", turn, os.path.basename(dst), e, flush=True)
            time.sleep(3 + turn * 6)
    return False


def main():
    rows = [line.split("\t") for line in open(os.path.join(HERE, "sources.tsv"), encoding="utf-8").read().splitlines()[1:]]
    jobs = []
    for key, item, name in rows:
        end = os.path.splitext(name)[1]
        url = (GIT if item == "lavender" else f"https://archive.org/download/{item}/") + urllib.parse.quote(name)
        jobs.append((url, f"{RAW}/raw/{key}{end}"))
    for item in sorted({r[1] for r in rows if r[1] != "lavender"}):
        dst = f"{RAW}/meta/{item}.json"
        if get(f"https://archive.org/metadata/{item}", dst):
            said = json.load(open(dst, encoding="utf-8"))["metadata"].get("licenseurl", "")
            if "publicdomain/zero" not in said:
                raise SystemExit(f"{item}: not CC0 any more ({said})")
    with ThreadPoolExecutor(3) as pool:
        done = list(pool.map(lambda j: get(*j), jobs))
    print(sum(done), "of", len(jobs), "files are there")


if __name__ == "__main__":
    main()
