"""Builds the recorded sounds of VATRA: public/vatra/sound/*.mp3 and the list src/games/vatra/audio/recorded.json.

    python -X utf8 scripts/vatra/sound/build.py            all of it
    python -X utf8 scripts/vatra/sound/build.py steps-ice  only these sheets, the others stay as they are

The raw recordings are fetched by fetch.py and lie outside the repository (VATRA_SOUND_RAW, or G:/ADUN-assets/phase4/sound).
Each sheet is one mono file with silence between the sounds. MP3 is the one format that every browser reads with
decodeAudioData. Decoders put a little silence in front of it, not all of them the same, so every file begins with a short
tone: the game looks for it and knows how far everything has moved (audio/takes.ts).
"""
import hashlib
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from craft import RAW, SR, amp, db, fade, highpass, limit, loud  # noqa: E402
from deeds import DEEDS  # noqa: E402
from recipes import SHEETS, alike  # noqa: E402

SHEETS = {**SHEETS, **DEEDS}

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
OUT = f"{ROOT}/public/vatra/sound"
LIST = f"{ROOT}/src/games/vatra/audio/recorded.json"
MADE = f"{RAW}/made"
# Seconds: where the middle of the tone is, where the first sound begins at the earliest, and the silence between two.
MARK, FIRST, GAP = 0.06, 0.26, 0.045
# How high a peak may stand, and by how much the loudest take may be rounded off to come up to the others.
TOP, ROUND = -2.0, 3.5


def quality(name):
    """0 is the best, 9 the smallest. The surroundings are hiss at the edge of hearing, and throats have little above 4 kHz."""
    return "7" if name.startswith(("air-", "drops-")) else "6.2" if name.startswith("voice-") else "5"


def tone():
    t = np.arange(int(0.02 * SR)) / SR - 0.01
    return 0.5 * np.cos(2 * np.pi * 1900 * t) * np.exp(-((t / 0.0025) ** 2))


def pack(name):
    made = SHEETS[name]()
    out = [np.zeros(int(FIRST * SR))]
    i = int((MARK - 0.01) * SR)
    out[0][i : i + len(tone())] += tone()
    n = len(out[0])
    takes, said = {}, []
    for sound, s in made.items():
        ready = []
        for w in s.takes if s.loop else alike(s.takes, s.alike * (0.5 if name.startswith(("voice-", "drops-")) else 1)):
            before = after = None
            if s.loop:
                w, before, after = w
            else:
                w = fade(highpass(np.asarray(w, float), 28), s.head, s.tail)
            size = float(db(np.sqrt(np.mean(w**2)))) if s.loop else loud(w)
            ready.append((w * amp(-size), before if before is None else before * amp(-size), after if after is None else after * amp(-size)))
        # All takes of one sound are equally loud. The level is the highest at which only the sharpest are rounded off.
        crest = max(float(db(np.abs(w).max())) for w, _, _ in ready)
        to = min(-9.0, TOP + ROUND - crest)
        if not s.loop:
            # What is rounded off gets softer by it: it is brought up again, as far as that goes.
            for i, (w, *more) in enumerate(ready):
                for _ in range(3):
                    w = w * amp(to - loud(limit(w * amp(to), TOP)))
                ready[i] = (w, *more)
        at = []
        for w, before, after in ready:
            whole = np.concatenate([p for p in (before, w, after) if p is not None]) * amp(to)
            whole = limit(whole, TOP)
            out.append(whole)
            lead = 0 if before is None else len(before)
            at.append([round((n + lead) / SR, 4), round(len(w) / SR, 4)])
            out.append(np.zeros(int(GAP * SR)))
            n += len(whole) + len(out[-1])
        takes[sound] = {"gain": round(float(amp(s.loud - to)), 4), "at": at}
        said.append((sound, len(at), s.loud, to, crest))
    out.append(np.zeros(int(0.08 * SR)))
    x = np.concatenate(out)
    assert np.isfinite(x).all(), name
    os.makedirs(MADE, exist_ok=True)
    np.save(f"{MADE}/{name}.npy", x.astype(np.float32))
    path = f"{MADE}/{name}.mp3"
    # No tags, no information frame: a decoder that reads it and one that does not would differ.
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ar", "32000", "-c:a", "libmp3lame", "-q:a", quality(name), "-write_xing", "0", "-id3v2_version", "0", "-map_metadata", "-1", "-bitexact", path], input=x.astype(np.float32).tobytes(), check=True)
    with open(path, "rb") as f:
        mark = hashlib.sha256(f.read()).hexdigest()[:6]
    sheet = {"file": f"{name}.{mark}.mp3", "long": round(len(x) / SR, 3), "takes": takes}
    with open(f"{MADE}/{name}.json", "w", encoding="utf-8") as f:
        json.dump(sheet, f)
    return name, sheet, os.path.getsize(path), said


def main():
    want = [n for n in SHEETS if not sys.argv[1:] or n in sys.argv[1:] or any(a.endswith("*") and n.startswith(a[:-1]) for a in sys.argv[1:])]
    with ProcessPoolExecutor(4) as pool:
        for name, sheet, size, said in pool.map(pack, want):
            print(f"{name:16s} {sheet['long']:6.1f} s {size / 1024:7.1f} KB  " + "  ".join(f"{s} x{n} {to:.0f}>{lo:.0f}" for s, n, lo, to, _ in said))
    before = {}
    if os.path.exists(LIST):
        with open(LIST, encoding="utf-8") as f:
            before = json.load(f)
    sheets = {}
    for n in SHEETS:
        with open(f"{MADE}/{n}.json", encoding="utf-8") as f:
            sheets[n] = json.load(f)
    os.makedirs(OUT, exist_ok=True)
    now = {s["file"] for s in sheets.values()}
    for old in {s["file"] for s in before.values()} - now:
        # Only what an earlier run of this script has written there.
        if os.path.exists(f"{OUT}/{old}"):
            os.remove(f"{OUT}/{old}")
    total = 0
    for n, s in sheets.items():
        with open(f"{MADE}/{n}.mp3", "rb") as f:
            data = f.read()
        total += len(data)
        with open(f"{OUT}/{s['file']}", "wb") as f:
            f.write(data)
    with open(LIST, "w", encoding="utf-8", newline="\n") as f:
        f.write("{\n" + ",\n".join(f"  {json.dumps(n)}: {json.dumps(s, separators=(',', ':'))}" for n, s in sheets.items()) + "\n}\n")
    print(f"{len(sheets)} sheets, {sum(s['long'] for s in sheets.values()):.0f} s, {total / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()
