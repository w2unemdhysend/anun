"""What every recorded sound of VATRA is made of: which takes of which recordings, how they are cut, layered and pitched.

A sheet is one file in the game. Each function here returns the sounds of one sheet: name -> Sound(takes, loudness).
The loudness is what the loudest 60 ms have in the game at full gain (dB RMS, the same measure as `level` in audio/kit.ts);
build.py evens the takes out, packs them and writes the gain that leads there into the list.
"""
import os
from dataclasses import dataclass

import numpy as np
from scipy.signal import fftconvolve

from craft import RAW, SR, amp, band, centroid, db, denoise, envelope, events, fade, highpass, limit, load, loud, lowpass, pitch


@dataclass
class Sound:
    takes: list
    loud: float
    # A loop: every take is [wave, before, after]: what comes before and after it for the decoder's sake.
    loop: bool = False
    head: float = 0.002
    tail: float = 0.045
    # How much the colour of the takes is brought together: they are of one foot, not of eight.
    alike: float = 0.5


class Round(list):
    """A list that begins again after its end: layers have as many takes as there are, and the longest one gives the number."""

    def __getitem__(self, i):
        return Round(list.__getitem__(self, i)) if isinstance(i, slice) else list.__getitem__(self, i % len(self))

    def __add__(self, more):
        return Round(list(self) + list(more))


# ---------------------------------------------------------------- cutting

# Recordings with a hiss under them. How much of it is taken away.
HISS = {"bonebreak": 0.9, "rockyrun": 0.8, "leavesstep": 0.7, "r_wood": 1, "porcupine": 0.8, "treegroan": 0.6, "shipcreak": 1, "doorsqueak": 1, "skeleton": 0.5, "wolfpant": 0.8, "camels": 0.8, "elkcamel": 0.8, "bull": 0.8, "elephslow": 0.8, "gatorfar": 1, "tubdrip": 1, "dripplate": 1.1, "crow1": 1.2, "churchbell": 1, "churchbell3": 1, "pail": 0.8, "dirttrail": 1, "snowstep": 0.5, "horsetrot": 0.8, "batwings": 0.6, "jumpin": 0.7, "doggrowl": 0.6, "cauldron": 0.5, "goosewings": 0.7, "cricket": 0.8, "lizard": 0.5, "seal": 0.8, "bush": 0.6, "chest": 0.6, "fallsnow": 0.5}
_clean = {}


def clean(key):
    """A recording without its hiss, kept on the disk: it takes seconds."""
    much = HISS.get(key, 1.0 if key.startswith("r_") else 0)
    if not much:
        return load(key)
    if key not in _clean:
        path = f"{RAW}/wave/{key}.clean{much}.npy"
        if not os.path.exists(path):
            np.save(path, denoise(load(key), much, 0.05).astype(np.float32))
        _clean[key] = np.load(path).astype(np.float64)
    return _clean[key]


def trim(w, down=24, before=0.003):
    """Takes away what comes before the blow, so that it is heard when it is seen."""
    e = envelope(w, 3)
    over = np.flatnonzero(e > e.max() * amp(-down))
    return w[max(0, over[0] - int(before * SR)) :] if len(over) else w


def even(w, to=0.0):
    return w * amp(to - loud(w))


def cut(w, long, soft=0.4):
    """No longer than `long`; what is longer dies away over the last part."""
    n = int(long * SR)
    if len(w) <= n:
        return w
    w = w[:n].copy()
    k = int(n * soft)
    w[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return w


def part(key, a, b, down=24):
    x = clean(key)
    return even(trim(x[int(a * SR) : int(b * SR)], down))


_found = {}


def takes(key, which=None, skip=(), lo=0.03, hi=9.0, down=24, **how):
    """The takes of a recording, in the order of time, each of the same loudness. `which` are their numbers as look.py prints them."""
    if (key, str(how)) not in _found:
        # The numbers are those of the raw recording: that is what was looked at.
        _found[key, str(how)] = events(load(key), **how)
    x = clean(key)
    out = []
    for k, (a, b, _) in enumerate(_found[key, str(how)]):
        if (which is not None and k not in which) or k in skip or not lo <= b - a <= hi:
            continue
        w = x[int(a * SR) : int(b * SR)]
        if len(w) > 200 and np.abs(w).max() > 1e-4:
            out.append(even(trim(w, down)))
    assert out, f"nothing found in {key} {which or ''} {lo}..{hi}"
    return Round(out)


def many(prefix, numbers, form="{:03d}"):
    """Single files of a pack, numbered."""
    return Round(even(trim(load(f"{prefix}{form.format(i)}"))) for i in numbers)


def k(name, n=5):
    return many(f"k_{name}_", range(n))


def middle(list_, n):
    """The n most usual of many: neither the faintest scrape nor the one accident."""
    if len(list_) <= n:
        return list_
    crest = np.array([db(np.abs(w).max()) for w in list_])
    long = np.array([np.log(len(w)) for w in list_])
    colour = np.array([np.log2(centroid(w)) for w in list_])
    far = np.abs(crest - np.median(crest)) / 3 + np.abs(long - np.median(long)) * 1.6 + np.abs(colour - np.median(colour)) * 1.2
    return Round(list_[i] for i in sorted(np.argsort(far)[:n]))


def lay(*layers):
    """Layers on top of each other: (wave, dB) or (wave, dB, seconds later). Even again afterwards."""
    n = max(len(w) + int((r[1] if len(r) > 1 else 0) * SR) for w, *r in layers)
    out = np.zeros(n)
    for w, d, *at in layers:
        i = int((at[0] if at else 0) * SR)
        # A layer that ends before the others must not be heard to end.
        out[i : i + len(w)] += even(fade(w, 0.001, min(0.12, 0.3 * len(w) / SR)), d)
    return even(out)


def alike(list_, much):
    """Brings the colour of takes together: each band of each take goes part of the way to the middle of all of them."""
    if len(list_) < 3 or not much:
        return list_
    edges = np.geomspace(55, 15500, 13)
    mids = np.log(np.sqrt(edges[1:] * edges[:-1]))
    spec = []
    for w in list_:
        n = 1 << int(np.ceil(np.log2(len(w) + SR // 10)))
        z = np.fft.rfft(w, n)
        f = np.fft.rfftfreq(n, 1 / SR)
        own = np.array([10 * np.log10(np.mean(np.abs(z[(f >= a) & (f < b)]) ** 2) / n + 1e-14) for a, b in zip(edges, edges[1:])])
        spec.append((z, f, n, own - own.max()))
    mid = np.median([own for *_, own in spec], axis=0)
    out = []
    for w, (z, f, n, own) in zip(list_, spec):
        turn_ = np.clip((mid - own) * much, -9, 7)
        out.append(even(np.fft.irfft(z * amp(np.interp(np.log(np.maximum(f, 20)), mids, turn_)), n)[: len(w)]))
    return out


def shape(list_, hp=0, lp=0, rate=1.0, long=9, bell=None, soft=0.4):
    out = []
    for w in list_:
        w = pitch(w, rate)
        w = highpass(w, hp) if hp else w
        w = lowpass(w, lp) if lp else w
        w = band(w, *bell) if bell else w
        out.append(even(cut(w, long, soft)))
    return Round(out)


def turn(list_, n, step=1, start=0, rates=(1.0,)):
    """n takes out of a list, going round it if it is too short. Whoever comes a second time has another pitch."""
    list_, rates, out = Round(list_), Round(rates), []
    for i in range(n):
        w = list_[start + i * step]
        again = i // max(1, len(list_) // np.gcd(step, len(list_)))
        out.append(pitch(w, rates[i] * (1 + 0.07 * again * (1 if i % 2 else -1))))
    return out


def join(*columns):
    """Takes made of layers: each column is (list, dB) or (list, dB, seconds later)."""
    return Round(lay(*[(c[0][i % len(c[0])], *c[1:]) for c in columns]) for i in range(max(len(c[0]) for c in columns)))


def swell(w, a=0.35):
    """Comes up slowly instead of starting at once."""
    w = w.copy()
    n = int(len(w) * a)
    w[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    return w


def grain(w, long, size=0.09, seed=1, rate=1.0, spread=0.12):
    """Makes a long sound out of a short one: small pieces of it, laid over each other in no order that one could hear."""
    rng = np.random.default_rng(seed)
    w = pitch(w, rate)
    n, g = int(long * SR), int(size * SR)
    out = np.zeros(n + g)
    win = np.hanning(g)
    for i in range(0, n, g // 3):
        at = np.clip(i / n * (len(w) - g) + rng.normal() * spread * len(w), 0, max(0, len(w) - g - 1))
        p = w[int(at) : int(at) + g]
        out[i : i + len(p)] += p * win[: len(p)]
    return even(out[:n])


# ---------------------------------------------------------------- steps

THUMP = None


def thump(lp=190):
    global THUMP
    if THUMP is None:
        THUMP = k("impactsoft_heavy") + k("impactsoft_medium")
    return shape(THUMP, hp=45, lp=lp, long=0.22)


# How loud the own steps are in the middle of the slider. Running is louder than walking, and landing is the loudest.
WALK, RUN, HEAVY, SCUFF, LAND = -29.7, -29.7, -27, -33, -25


def shares(w):
    """How much of a sound lies in its middle (400 to 1500 Hz) and in its edge (1.5 to 6 kHz), in dB of the whole."""
    p = np.abs(np.fft.rfft(w)) ** 2
    f = np.fft.rfftfreq(len(w), 1 / SR)
    whole = p[f > 40].sum() + 1e-20
    return [10 * np.log10(p[(f >= a) & (f < b)].sum() / whole + 1e-9) for a, b in ((400, 1500), (1500, 6000))]


def clear(list_, edge, mid=-6.5, most=13):
    """Music and wind lie low, so a step is found by its edge. A take that has too little of it gets more, and is no louder for it."""
    out = []
    for w in list_:
        up = [0.0, 0.0]
        for _ in range(8):
            m, e = shares(w)
            for i, (need, f, q) in enumerate(((mid - m, 850, 0.6), (edge - e, 2700, 0.5))):
                more = float(np.clip(need, 0, min(3, most - up[i])))
                if more > 0.2:
                    w = band(w, f, more, q)
                    up[i] += more
        out.append(even(w))
    return Round(out)


def bright(list_):
    """What is nearly all edge sounds louder than its number says: so many dB less for it."""
    return float(np.clip(np.median([shares(w)[1] for w in list_]) + 6, 0, 4)) * 0.5


def pace(ground, walk, run, heavy, scuff, low=190, deep=(-13, -8, -3), n=(6, 6, 5, 4), edge=-7.5):
    """The five ways of a ground, out of takes. `deep` is how much of the body's weight lies under a walk, a run and a heavy foot."""
    t = thump(low)
    deep = tuple(d - 3 for d in deep[:2]) + deep[2:]
    w = [cut(lay((a, 0), (t[i], deep[0])), 0.4) for i, a in enumerate(turn(walk, n[0]))]
    r = [cut(lay((a, 0), (t[i + 3], deep[1])), 0.32) for i, a in enumerate(turn(run, n[1], start=len(run) // 2, rates=(1.0, 1.03, 0.98)))]
    h = [cut(lay((a, 0), (pitch(t[(i + 1) % 5], 0.85), deep[2])), 0.48) for i, a in enumerate(turn(heavy, n[2], rates=(0.84, 0.8, 0.87)))]
    s = [cut(a, 0.5) for a in turn(scuff, n[3])]
    w, r, h = clear(w, edge), clear(r, edge), clear(h, edge - 3, most=8)
    both = turn(heavy, 6, start=2, rates=(0.93, 0.98))
    d = [cut(lay((both[i], 0), (both[i + 3], -2, 0.045 + 0.012 * i), (pitch(t[i], 0.8), -1)), 0.6) for i in range(3)]
    return {
        f"{ground}-walk": Sound(w, WALK - bright(w)),
        f"{ground}-run": Sound(r, RUN - bright(r)),
        f"{ground}-heavy": Sound(h, HEAVY),
        f"{ground}-scuff": Sound(s, SCUFF),
        f"{ground}-land": Sound(d, LAND),
    }


def boots():
    return many("kr_footstep", range(10), "{:02d}")


def grit(hp=1800):
    return shape(middle(takes("rockystep", hi=0.6), 8) + middle(takes("concrete", hi=0.6), 6), hp=hp, long=0.25)


def slides(n=12):
    return middle(takes("r_sliding", lo=0.12, hi=0.6), n)


def stone_walk():
    return join((boots(), 0), (grit(), -9))


def stone_run():
    c = shape(k("footstep_concrete"), hp=70)
    return join((turn(c, 10), 0), (turn(boots(), 10, start=3), -5), (turn(grit(1500), 10, start=5), -9))


def steps_stone():
    hard = join((turn(boots(), 7), 0), (takes("r_heavy")[:7], -3), (turn(grit(), 7, start=2), -12))
    skid = takes("skidrocky")[:3] + takes("skidconc", which=(1, 2))
    return pace("stone", stone_walk(), stone_run(), hard, join((shape(skid, hp=250, long=0.42), 0), (slides(5), -6)), n=(8, 8, 6, 5))


def drops():
    return shape(middle(takes("puddle", lo=0.08, hi=0.6), 14), hp=700, long=0.3)


def steps_wet():
    d = drops()
    w = join((stone_walk(), 0), (turn(d, 10), -8, 0.012))
    r = join((stone_run(), 0), (turn(d, 10, start=4), -5, 0.008))
    s = join((slides(6), 0), (turn(d, 6, start=6), -3, 0.05))
    return pace("wet", w, r, w[2:8], s, n=(7, 7, 5, 4))


def steps_wood():
    b = shape(middle(takes("r_bootswood", lo=0.06, hi=0.6), 14), hp=110, bell=(1900, 9, 0.6))
    n = k("footstep_wood")
    board = shape(k("impactplank_medium"), lp=900, long=0.2)
    creak = shape(takes("r_floorcreak", lo=0.2, hi=1)[:5], hp=200, long=0.35)
    heel = shape(boots(), hp=900, long=0.12)
    w = join((b[:7], 0), (turn(n, 7), -3), (turn(heel, 7), -3), (turn(creak, 7), -20))
    r = join((b[5:12], 0), (turn(n, 7, start=2), -2), (turn(heel, 7, start=3), -4), (turn(board, 7), -12))
    h = join((b[6:12], 0), (turn(board, 6), -6), (turn(creak, 6, start=2), -14))
    return pace("wood", w, r, h, join((slides(5), 0), (turn(n, 5), -8)), low=260, deep=(-18, -14, -8), edge=-5.5)


def steps_metal():
    m = shape(takes("r_metalstair", which=range(11), lo=0.05), hp=90, bell=(2600, 6, 0.6))
    tin = shape(k("impacttin_medium") + k("impactplate_light"), hp=250, lp=7000, long=0.24)
    c = shape(k("footstep_concrete"), hp=90)
    w = join((shape(m, long=0.42), 0), (turn(c, len(m)), -5), (turn(tin, len(m)), -9))
    r = join((shape(m[::-1], long=0.32), 0), (turn(c, len(m), start=2), -3), (turn(tin, len(m), start=3), -6))
    s = join((slides(5), 0), (shape([load(f"bk_big_knife_scrape_{i}") for i in (1, 3, 5, 7, 8)], hp=500, lp=5000, rate=0.7, long=0.4), -9))
    return pace("metal", w, r, w, s, low=240)


def dry():
    return takes("leavesstep", which=[*range(12), *range(23, 36)], lo=0.08, hi=0.9)


def calm(list_, f=3600):
    """Less of what is sharp: a soft slope from f on."""
    return Round(even(lowpass(w, f, 1)) for w in list_)


def steps_leaves():
    a = calm(shape(middle(dry(), 16), hp=140))
    soft = shape(k("footstep_grass"), lp=1500)
    tw = shape(middle(takes("twigsnaps", lo=0.02, hi=0.3), 6), hp=900, long=0.1)
    w = join((a[:8], 0), (turn(soft, 8), -6))
    r = join((a[8:], 0), (turn(soft, 8, start=2), -4), (turn(tw, 8), -13, 0.02))
    h = join((a[3:9], 0), (turn(tw, 6, start=1), -8, 0.03))
    s = calm(shape(sorted(dry(), key=len)[-6:], hp=250, rate=0.86, long=0.5))
    return pace("leaves", w, r, h, s, deep=(-10, -7, -3))


def steps_grass():
    g = calm(shape(takes("grassstep", lo=0.06, hi=0.9), hp=120))
    n = calm(k("footstep_grass"))
    w = join((g[:7], 0), (turn(n, 7), -5))
    r = join((g[5:12], 0), (turn(n, 7, start=2), -2))
    s = join((shape(sorted(g, key=len)[-5:], hp=300, rate=0.9), 0), (slides(5), -9))
    return pace("grass", w, r, w, s, deep=(-9, -6, -2))


def dirt():
    return shape(takes("r_deepdirt", which=range(1, 13), lo=0.06, hi=0.9), hp=80, lp=5200)


def steps_earth():
    c = shape(k("footstep_carpet"), hp=60, lp=2600)
    g = shape(k("footstep_grass"), lp=1700)
    d = dirt()
    w = join((turn(c, 7), 0), (turn(d, 7), -2), (turn(g, 7), -6), (turn(grit(), 7), -12))
    r = join((turn(d, 7, start=5), 0), (turn(c, 7, start=2), -1), (turn(grit(), 7, start=3), -11))
    s = join((slides(5), 0), (turn(d, 5, start=3), -2))
    return pace("earth", w, r, w, shape(s, lp=4200), deep=(-9, -5, -1), edge=-6)


def steps_gravel():
    g = middle(takes("r_gravel", skip=(37, 38, 39, 40, 56, 57, 58, 59), lo=0.08, hi=0.7), 20)
    s = shape(sorted(middle(takes("r_gravel", skip=(37, 38, 39, 40, 56, 57, 58, 59), lo=0.3, hi=1.2), 10), key=len)[-5:], hp=250, long=0.5)
    return pace("gravel", g[:7], g[7:14], g[13:19], join((s, 0), (slides(5), -7)))


def steps_sand():
    deep = shape(middle(takes("r_snowdeep", lo=0.1, hi=0.8), 16), hp=90, lp=1900, rate=0.92)
    d = shape(takes("r_deepdirt", which=range(1, 13), lo=0.06, hi=0.9), hp=100, lp=3800)
    fine = shape(middle(takes("r_slow", lo=0.12, hi=0.8), 10), hp=1500, lp=7500, long=0.36)
    w = join((d[:7], 0), (deep[:7], -3), (turn(fine, 7), -12, 0.02))
    r = join((turn(d, 7, start=5), 0), (deep[7:14], -2), (turn(fine, 7, start=3), -9, 0.015))
    s = join((shape(slides(5), lp=4500), 0), (turn(fine, 5, start=2), -4))
    return pace("sand", w, r, w, s, deep=(-9, -5, -1), edge=-6)


def steps_snow():
    a = middle(takes("snowstep", lo=0.1, hi=0.8), 14)
    b = middle(takes("r_snowdeep", lo=0.1, hi=0.8), 14)
    n = k("footstep_snow")
    w = join((a[:7], 0), (b[:7], -5))
    r = join((a[7:14], 0), (turn(n, 7), -3), (b[7:14], -7))
    s = shape([part("skidsnow1", 0, 2), part("skidsnow2", 0, 2), *sorted(b, key=len)[-3:]], hp=200, long=0.5)
    return pace("snow", w, r, w, s, deep=(-10, -7, -3))


def shards():
    """Small pieces of ice and glass, high up."""
    fine = {"gap": 0.06, "lift": 0.12, "lo": 0.02, "hi": 0.6}
    small = [*middle(takes("icepiece", **fine), 6), *middle(takes("glasssmall", **fine), 8), *middle(takes("iceslab", **fine), 5)]
    return shape(small, hp=2200, long=0.2)


def steps_ice():
    c = shape(k("footstep_concrete"), hp=220, rate=1.08)
    i = shards()
    b = shape(boots(), hp=300, rate=1.05)
    w = join((turn(c, 7), 0), (b[:7], -5), (turn(i, 7), -13, 0.01))
    r = join((turn(c, 7, start=3), 0), (turn(i, 7, start=4), -9, 0.006))
    h = join((b[:6], 0), (turn(i, 6, start=2), -4, 0.01))
    s = join((shape([part("slide", 0, 1.2), *slides(4)], hp=900), 0), (turn(i, 5, start=5), -8, 0.05))
    return pace("ice", w, r, h, s, deep=(-15, -11, -5))


def steps_water():
    p = shape(middle(takes("puddle", lo=0.12, hi=0.9), 16), hp=110)
    q = shape(middle(takes("r_waterwalk", which=range(1, 41), lo=0.12, hi=0.9), 12), hp=110)
    w = join((q[:7], 0), (p[:7], -5))
    r = join((p[7:14], 0), (turn(q, 7, start=5), -3))
    s = shape(sorted(q, key=len)[-5:], hp=200, rate=0.9, long=0.5)
    return pace("water", w, r, join((p[3:9], 0), (turn(q, 6), -2)), s, deep=(-12, -9, -4))


def squish():
    a = takes("bm_uncomfortable_gooshy_sounds_1", lo=0.05, hi=0.7) + takes("bm_uncomfortable_gooshy_sounds_3", lo=0.05, hi=0.7)
    return shape(middle(a, 10), hp=150, lp=6500, long=0.3)


def steps_soft():
    c = shape(k("footstep_carpet"), rate=0.86, lp=2200)
    q = squish()
    w = join((turn(c, 7), 0), (turn(q, 7), -4, 0.015))
    r = join((turn(c, 7, start=2), 0), (turn(q, 7, start=4), -3, 0.01))
    s = join((shape(slides(5), lp=2600), 0), (turn(q, 5, start=2), -2, 0.04))
    return pace("soft", w, r, w, s, deep=(-8, -4, 0), low=160, edge=-7)


def steps_ash():
    a = shape(middle(takes("r_snow", lo=0.1, hi=0.8), 14), hp=110, lp=2600, rate=0.86)
    c = shape(k("footstep_carpet"), lp=1500)
    tick = shape(middle(takes("twigs", lo=0.01, hi=0.2), 10), hp=2000, long=0.03)
    rng = np.random.default_rng(9)
    small = [lay(*[(tick[i * 4 + j], -rng.uniform(0, 8), float(rng.uniform(0.01, 0.22))) for j in range(4)]) for i in range(7)]
    w = join((a[:7], 0), (turn(c, 7), -3), (small, -15))
    r = join((turn(a, 7, start=6), 0), (turn(c, 7, start=2), -1), (turn(small, 7, start=3), -12))
    s = shape(sorted(a, key=len)[-5:], hp=250, long=0.5)
    return pace("ash", w, r, w, s, deep=(-8, -5, -1))


# ---------------------------------------------------------------- what they wear


def gear():
    iron = shape(takes("helmet", lo=0.04, hi=0.7), hp=350, lp=6500, long=0.24)
    ring = shape(middle(takes("r_jingle", lo=0.05, hi=0.8), 8), hp=700, lp=8000, long=0.26)
    mail = shape(middle(takes("chainhit", lo=0.05, hi=0.7), 10), hp=500, lp=7000, long=0.3)
    skin = [*takes("r_leatherwood", lo=0.06, hi=0.8), *takes("r_bridle", lo=0.06, hi=0.8), *takes("r_saddle", lo=0.06, hi=0.8)]
    belt = [even(trim(load(f"kr_{n}"))) for n in ("belthandle1", "belthandle2", "clothbelt", "clothbelt2", "handlesmallleather", "handlesmallleather2")]
    skin = shape(middle(skin, 12), hp=180, lp=5200, long=0.3)
    wool = shape([trim(load(f"kr_cloth{i}")) for i in range(1, 5)], hp=220, bell=(2500, 5, 0.6))
    flap = shape(middle(takes("flag", lo=0.06, hi=0.6), 14), hp=140, lp=5000, long=0.3)
    wear = shape(takes("jacket", lo=0.06, hi=0.9)[:8], hp=200, lp=6000, long=0.35)
    t = thump(150)
    fall = shape(k("impactsoft_medium"), lp=900, long=0.25)
    skid = slides(5)
    return {
        "plate-step": Sound(join((turn(iron, 8), 0), (turn(ring, 8), -5), (turn(mail, 8), -6, 0.02)), -36, tail=0.06),
        "leather-step": Sound(shape(turn(skin, 8), long=0.3), -37, tail=0.06),
        "cloth-step": Sound(join((turn(flap, 8), 0), (turn(wear, 8), -4)), -38, tail=0.06),
        "plate-move": Sound([cut(lay((turn(mail, 6)[i], 0), (turn(iron, 6, start=4)[i], -3, 0.07), (turn(ring, 6)[i], -4, 0.13), (turn(iron, 6, start=9)[i], -8, 0.2)), 0.6) for i in range(6)], -32, tail=0.08),
        "leather-move": Sound([cut(lay((belt[i], 0), (skin[i * 2], -3, 0.05)), 0.6) for i in range(6)], -33, tail=0.08),
        "cloth-move": Sound([cut(lay((wool[i % 4], 0), (flap[i], -2, 0.03), (flap[i + 6], -6, 0.16)), 0.6) for i in range(6)], -33, tail=0.08),
        # A roll: the shoulder, the back, the feet.
        "roll-hard": Sound([cut(lay((fall[i], 0), (t[i], -3), (skid[i], -7, 0.05), (flap[i], -8, 0.04), (fall[(i + 2) % 5], -4, 0.21), (stone_run()[i], -7, 0.4)), 0.75) for i in range(4)], -28, tail=0.09),
        "roll-soft": Sound([cut(lay((shape(fall, lp=600)[i], 0), (t[i], -2), (shape(skid, lp=2500)[i], -8, 0.05), (flap[i + 4], -6, 0.04), (shape(fall, lp=600)[(i + 2) % 5], -5, 0.22)), 0.7) for i in range(4)], -29, tail=0.09),
    }


# ---------------------------------------------------------------- feet that are not human


def feet():
    clack = shape(middle(takes("skeleton", lo=0.02, hi=0.16, gap=0.05), 16), hp=900, long=0.13)
    c = k("footstep_concrete")
    slap = shape(middle(takes("smacks", lo=0.03, hi=0.3), 12), lp=2600, rate=0.82, long=0.22)
    wet = squish()
    rock = shape(takes("stones", hi=1.2) + takes("brick", hi=0.8), lp=2400, rate=0.66, long=0.45)
    t = thump(150)
    spider = clean("spidersteps")
    rng = np.random.default_rng(4)
    pat = [even(fade(highpass(spider[int(a * SR) : int((a + 0.24) * SR)], 500), 0.004, 0.05)) for a in np.linspace(0.2, 3.4, 8)]
    paw = takes("dogsteps", lo=0.03, hi=0.5)
    pad = shape(k("footstep_carpet"), rate=1.18, lp=3000, long=0.16)
    hoofs = shape(middle(takes("horsewood", lo=0.08, hi=0.3, gap=0.04, lift=0.25), 8), hp=90, long=0.3)
    tick = shape(k("impactgeneric_light") + clack[:4], hp=1300, long=0.05)
    legs = []
    for i in range(7):
        times = np.cumsum(rng.uniform(0.022, 0.055, 4))
        legs.append(lay(*[(pitch(tick[i * 3 + j], rng.uniform(0.9, 1.2)), -rng.uniform(0, 7), float(s)) for j, s in enumerate(times)]))
    drag = shape(middle(takes("r_drag", lo=0.15, hi=1.2) + takes("r_canvas", lo=0.15, hi=1.2), 8), hp=120, lp=3000, rate=0.85, long=0.6)
    boot = shape(middle(takes("r_boots", lo=0.06, hi=0.6), 8), hp=60, long=0.35)
    iron = shape(takes("helmet", lo=0.04, hi=0.7), hp=300, lp=4500, rate=0.72, long=0.3)
    root = shape(middle(takes("branches", lo=0.05, hi=0.6), 8), hp=250, rate=0.75, long=0.35)
    creak = shape(middle(takes("r_creaks", lo=0.1, hi=1), 6), hp=200, lp=2500, rate=0.7, long=0.4)
    bell = shape(k("impactglass_light"), hp=1800, rate=1.15, long=0.12)
    flap = [cut(w, 0.3) for w in shape(middle(takes("batwings", lo=0.05, hi=3, gap=0.04, lift=0.3), 8), hp=160, rate=1.0)]
    return {
        "bone-step": Sound(join((clack[:9], 0), (turn(c, 9), -5)), -31),
        "slap-step": Sound(join((slap[:7], 0), (turn(wet, 7), -6, 0.01), (turn(t, 7), -9)), -30),
        "rock-step": Sound(join((turn(rock, 6), 0), (turn(shape(t, rate=0.8), 6), 1)), -25, tail=0.08),
        "patter-step": Sound(pat, -33),
        "paw-step": Sound(join((turn(paw, 7), 0), (turn(pad, 7), -2)), -33),
        "hoof-step": Sound(join((shape(turn(hoofs, 7), bell=(1300, 7, 0.7)), 0), (turn(shape(c, hp=250, rate=0.85), 7), -5), (turn(t, 7), -8)), -27),
        "legs-step": Sound(legs, -33),
        "slide-step": Sound(drag[:6], -33, tail=0.12, head=0.015),
        "boot-step": Sound(join((turn(boot, 7), 0), (turn(iron, 7), -5, 0.015), (turn(t, 7), -6)), -28, tail=0.06),
        "root-step": Sound(join((turn(root, 6), 0), (turn(creak, 6), -5), (turn(t, 6), -7)), -30, tail=0.08),
        "glass-step": Sound(join((turn(bell, 6), 0), (turn(shape(c, hp=500), 6), -2)), -33),
        "wing-beat": Sound(turn(flap, 8), -34, head=0.01, tail=0.07),
    }


# ---------------------------------------------------------------- blows


def air():
    big = takes("swishbig", lo=0.1, hi=1.2)
    med = takes("swishmed", lo=0.08, hi=1)
    red = takes("r_whoosh2", which=range(1, 9), lo=0.1, hi=1.4) + takes("r_whooshbig", which=range(1, 8), lo=0.1, hi=1.4) + takes("r_whoosh1", which=range(1, 9), lo=0.1, hi=1.4)
    # The rumble of the wind in the microphone goes, the whoosh itself stays.
    return tuple(shape(x, hp=170, bell=(1100, 5, 0.6)) for x in (big, med, red))


def bits(key, n, lo=0.02, hi=0.6, **how):
    return shape(middle(takes(key, lo=lo, hi=hi), n), **how)


def blows():
    big, med, red = air()
    pack = [even(lowpass(trim(load(f"bw_{n}")), 5500, 1)) for n in ("swish_1", "swish_2", "swish_3", "swish_4", "swish_5", "swish_6", "classic_swish_1", "classic_swish_2", "classic_swish_3", "slash")]
    whistle = shape([load(f"bw_whistle_{i}") for i in range(1, 7)], hp=450, lp=7000, long=0.5)
    twirl = shape([load(f"bw_twirl_{i}") for i in range(1, 5)], hp=150, long=0.7)
    ring = shape([load("shing")], hp=2500, rate=1.1, long=0.5)
    t = thump(170)
    deep = shape(k("impactsoft_heavy"), rate=0.72, lp=420, long=0.42)
    bone = bits("bonebreak", 10, lo=0.03, hi=0.4, hp=350, long=0.26)
    rattle = bits("skeleton", 10, lo=0.05, hi=0.3, hp=900, long=0.22)
    twig = bits("twigsnaps", 8, hp=500, long=0.14)
    punch = k("impactpunch_heavy") + k("impactpunch_medium")
    smack = bits("smacks", 10, hi=0.3, long=0.2)
    glove = bits("glove", 8, hi=0.3, long=0.2)
    goo = squish()
    slab = shape(k("impactmining"), hp=80, lp=5500, rate=0.85, long=0.35)
    brick = shape(takes("brick", hi=0.9) + takes("stones", hi=1.2), hp=120, lp=5000, long=0.4)
    dust = shape(takes("dirtfall", lo=0.1, hi=2) + takes("shovel", lo=0.1, hi=1.5), hp=400, long=0.5)
    steel = shape(takes("metalhits", hi=1.5), hp=180, long=0.55)
    plate = shape(k("impactplate_heavy") + k("impactplate_medium"), hp=120, long=0.45)
    blade = shape(middle(takes("r_swordhits", lo=0.05, hi=1), 8), hp=500, long=0.45)
    plank = k("impactplank_medium") + k("impactwood_heavy")
    board = shape(takes("boardhits", hi=0.8), hp=80, long=0.3)
    split = shape(takes("r_splinters", which=(0, 4, 5, 7, *range(14, 40)), lo=0.05, hi=1.2), hp=300, long=0.4)
    glass = shape(k("impactglass_heavy") + k("impactglass_medium"), hp=300, long=0.35)
    chip = shards()
    shell = shape(k("impactwood_medium"), hp=300, rate=1.12, long=0.16)
    crack = shape(takes("popsicle", hi=0.9), hp=600, long=0.12)
    puff = shape(takes("airblast", which=range(16), lo=0.1, hi=1), hp=250, lp=5000, rate=0.85, long=0.3)
    rubble = shape(takes("stonefall", hi=4) + [part("fallstone", 4.2, 5.4), part("fallstone", 8, 8.9)], hp=70, long=1.0)
    boards = shape([part("fallwood", 0.86, 2.2), part("fallwood", 4.2, 5), *takes("woodfall", lo=0.2, hi=3)[:3]], hp=70, long=0.9)
    heap = shape(middle(takes("skeleton", lo=0.35, hi=1.6, gap=0.12), 8), hp=700, long=0.85)
    tin = shape([*takes("cellshake", lo=0.2, hi=2)[:3], *takes("chaindrop", lo=0.2, hi=2)[:4]], hp=250, long=0.9)
    body = shape(takes("falldirt", lo=0.3), hp=50, long=0.6)
    fallglass = shape(middle(takes("glassbreaks", lo=0.3, hi=2), 6), hp=400, long=0.9)
    string = shape(takes("bowshots", hi=1.4)[:9] + takes("crossbow", lo=0.05, hi=0.8)[:8], hp=120, long=0.4)
    thuds = shape(takes("arrowwood", hi=0.8), hp=150, long=0.25)
    tight = shape([even(trim(load(f"kr_creak{i}"))) for i in (1, 2, 3)] + takes("r_leather", lo=0.2, hi=1.2)[:3], hp=300, lp=4500, long=0.6)
    heavy = [lay((shape(red, hp=130, lp=3600, rate=0.74, bell=(1000, 5, 0.6))[i], 0), (shape(big, lp=4500, rate=0.85)[i], -2, 0.02)) for i in range(7)]
    return {
        "whoosh-blade": Sound([cut(lay((pack[i], 0), (med[i], -3), (ring[0], -17, 0.03)), 0.5) for i in range(8)], -30, tail=0.08, head=0.008),
        "whoosh-heavy": Sound([cut(w, 0.65) for w in heavy], -28, tail=0.12, head=0.012),
        "whoosh-scythe": Sound([cut(lay((whistle[i % 6], 0), (red[i * 2 + 1], -2), (ring[0], -14, 0.05)), 0.65) for i in range(6)], -30, tail=0.12, head=0.01),
        "whoosh-staff": Sound([cut(lay((twirl[i % 4], 0), (med[i * 3], -4, 0.03)), 0.55) for i in range(6)], -31, tail=0.1, head=0.01),
        "whoosh-arm": Sound(turn(shape(med, lp=5000, hp=260, rate=0.95, bell=(1400, 5, 0.6), long=0.45), 7, step=2), -33, tail=0.09, head=0.01),
        "hit-bone": Sound([cut(lay((bone[i], 0), (rattle[i], -4, 0.012), (punch[i], -7), (twig[i % 8], -5)), 0.32) for i in range(8)], -25),
        "hit-flesh": Sound([cut(lay((punch[i], 0), (smack[i], -4), (glove[i % 8], -6), (goo[i], -8, 0.012)), 0.32) for i in range(8)], -25),
        "hit-stone": Sound([cut(lay((slab[i % 5], 0), (brick[i], -3), (dust[i], -14, 0.03), (t[i], -5)), 0.45) for i in range(6)], -25),
        "hit-metal": Sound([cut(lay((steel[i], 0), (plate[i], -2), (blade[i], -8), (t[i], -6)), 0.5) for i in range(7)], -26, tail=0.12),
        "hit-wood": Sound([cut(lay((plank[i], 0), (board[i], -3), (split[i], -9, 0.01)), 0.4) for i in range(7)], -25),
        "hit-shell": Sound([cut(lay((shell[i % 5], 0), (crack[i], -3), (punch[i + 2], -5), (goo[i], -11, 0.02)), 0.3) for i in range(6)], -25),
        "hit-glass": Sound([cut(lay((glass[i], 0), (chip[i], -5, 0.01), (chip[i + 5], -9, 0.06), (t[i], -8)), 0.42) for i in range(7)], -26, tail=0.1),
        "hit-ghost": Sound([cut(lay((puff[i], 0), (shape(med, lp=2500, rate=0.7)[i], -3), (deep[i % 5], -8)), 0.42) for i in range(6)], -28, tail=0.12),
        # Lies under every critical blow, whatever it meets.
        "blow-deep": Sound([cut(lay((deep[i], 0), (punch[i], -5), (bone[(i * 2) % 10], -9), (red[i], -14)), 0.5) for i in range(5)], -23, tail=0.12),
        "shield": Sound([cut(lay((plate[i], 0), (steel[i + 2], -3), (plank[i], -5), (t[i], -5)), 0.6) for i in range(6)], -24, tail=0.16),
        "bow-draw": Sound(turn(tight, 5), -37, tail=0.1, head=0.02),
        "bow-shot": Sound([cut(lay((string[i], 0), (shape(med, hp=900, rate=1.2)[i], -7, 0.02), (thuds[i], -13)), 0.42) for i in range(7)], -28, tail=0.09),
        "arrow-hit": Sound(turn(thuds, 5), -30),
        "thud": Sound([cut(lay((body[i * 2], 0), (t[i], -2), (punch[i], -8)), 0.55) for i in range(6)], -26, tail=0.12),
        "slam": Sound([cut(lay((deep[i], 0), (slab[i], -5), (rubble[i], -8, 0.03), (dust[i], -13, 0.08)), 1.0) for i in range(5)], -21, tail=0.25),
        "fall-bone": Sound([cut(lay((heap[i], 0), (bone[i], -3), (rattle[(i + 3) % 10], -5, 0.2)), 0.9) for i in range(6)], -27, tail=0.2),
        "fall-flesh": Sound([cut(lay((body[i * 2 + 1], 0), (goo[i], -7, 0.03), (smack[i], -8, 0.1)), 0.65) for i in range(6)], -27, tail=0.16),
        "fall-stone": Sound([cut(lay((rubble[i], 0), (slab[i], -3), (t[i], -4), (brick[i], -7, 0.18)), 1.05) for i in range(4)], -24, tail=0.25),
        "fall-metal": Sound([cut(lay((tin[i], 0), (plate[i], -2), (t[i], -4), (plate[i + 5], -8, 0.16)), 1.0) for i in range(5)], -25, tail=0.25),
        "fall-wood": Sound([cut(lay((boards[i], 0), (split[i], -4), (t[i], -5)), 1.0) for i in range(4)], -26, tail=0.2),
        "fall-glass": Sound([cut(lay((fallglass[i], 0), (glass[i], -4)), 1.0) for i in range(4)], -28, tail=0.25),
    }


# ---------------------------------------------------------------- things of the world


def things():
    split = shape(takes("r_splinters", which=(0, 4, 5, 7, *range(14, 40)), lo=0.1, hi=1.6), hp=120, long=0.7)
    ram = shape(takes("ram", which=range(1, 8), hi=2), hp=60, long=0.6)
    chop = shape(takes("chop", hi=1), hp=90, long=0.4)
    pots = shape(takes("pottery", which=(0, 1, 3, 4, 5, 7), hi=3), hp=120, long=0.9)
    clay = shape([load("bowl"), load("vase"), load("mug")], hp=150, long=0.9)
    glass = shape(middle(takes("glassbreaks", lo=0.2, hi=2), 6), hp=500, long=0.7)
    keg = shape(takes("barrels", which=(0, 1, 2, 4, 5), hi=2), hp=50, long=0.7)
    jail = shape(takes("jail", which=(2, 3, 5), hi=4), hp=50, long=1.8)
    shut = shape(takes("doorshut", hi=3), hp=45, long=1.2)
    huge = shape(takes("r_giantdoor", lo=0.3, hi=4)[:3], hp=45, lp=4500, long=1.6)
    creak = shape(takes("r_doorcreak", which=(0, 4, 7, 9, 11, 19, 23), lo=0.2, hi=3), hp=150, lp=5000, long=1.1)
    lid = shape(takes("chest", lo=0.1, hi=3), hp=80, long=1.0)
    latch = [even(trim(load(f"kr_{n}"))) for n in ("metallatch", "metalclick")]
    coin = [even(trim(load(n))) for n in ("coin1", "coin2", "coin3", "coin4", "coin5", "coin6")]
    hand = [even(trim(load(f"kr_{n}"))) for n in ("handlecoins", "handlecoins2")]
    cork = shape([load("bm_knock_the_melon_2")], rate=1.5, long=0.1)
    gulp = shape(takes("glug1", lo=0.2, hi=1) + takes("glug2", lo=0.2, hi=1), hp=120, lp=3500, rate=1.15, long=0.5)
    clink = shape(k("impactglass_light"), hp=900, long=0.2)
    leather = [even(trim(load(f"kr_{n}"))) for n in ("handlesmallleather", "handlesmallleather2", "dropleather")]
    snap = shape([load("bt_snap"), load("bt_good_thunk"), load("bt_big_thump")], hp=150, long=0.35)
    winch = shape(takes("winch", lo=0.05, hi=1.2)[:5], hp=250, long=0.5)
    ring = shape(middle(takes("anvil", which=range(4, 26), lo=0.1, hi=1.5), 6), hp=250, long=0.9)
    drag = shape([part("scrapes", *t) for t in ((0, 1.6),)] + takes("r_dragging", lo=0.4, hi=2)[:3], hp=60, lp=3000, rate=0.75, long=1.4)
    return {
        "crate": Sound([cut(lay((split[i], 0), (ram[i], -2), (chop[i], -5), (split[i + 3], -6, 0.12)), 0.9) for i in range(5)], -26, tail=0.2),
        "urn": Sound([cut(lay((pots[i], 0), (clay[i % 3], -4)), 0.85) for i in range(5)], -27, tail=0.2),
        "amphora": Sound([cut(lay((shape(pots, rate=0.8)[i], 0), (clay[(i + 1) % 3], -3), (glass[i], -14)), 1.0) for i in range(4)], -26, tail=0.2),
        "keg": Sound([cut(lay((keg[i], 0), (split[i], -4, 0.02), (ram[i + 1], -3)), 1.0) for i in range(4)], -25, tail=0.2),
        "door": Sound([cut(lay((creak[i], -4), (shut[i], 0, 0.35)), 1.4) for i in range(2)], -28, tail=0.25),
        "gate": Sound([cut(lay((huge[i], 0), (jail[i], -2, 0.1), (drag[i], -5)), 1.7) for i in range(2)], -24, tail=0.35),
        "chest": Sound([cut(lay((latch[i % 2], -4), (lid[i], 0, 0.05), (creak[i + 2], -7, 0.08)), 1.2) for i in range(3)], -27, tail=0.2),
        "coins": Sound([cut(lay((coin[i], 0), (hand[i % 2], -6)), 0.7) for i in range(6)], -31, tail=0.2),
        "flask": Sound([cut(lay((cork[0], -3), (clink[i], -8), (gulp[i], 0, 0.07)), 0.65) for i in range(5)], -30, tail=0.1),
        "pick": Sound([cut(lay((leather[i % 3], 0), (clink[(i + 2) % 5], -12, 0.03)), 0.35) for i in range(4)], -34),
        "trap": Sound([cut(lay((snap[i % 3], 0), (steel_click()[i], -3), (winch[i], -8, 0.04)), 0.5) for i in range(4)], -28),
        "ring": Sound(turn(ring, 5), -28, tail=0.3),
        "stone-door": Sound([cut(drag[i], 1.4) for i in range(2)], -29, tail=0.3, head=0.05),
    }


def steel_click():
    return shape(k("impactmetal_light"), hp=300, long=0.15)


# ---------------------------------------------------------------- fire, frost, lightning


def elements():
    poof = part("firepoof", 0.03, 0.9)
    flare = part("flare", 0.22, 1.3)
    gas = part("gasignite", 1.0, 1.7)
    match = part("match", 0, 0.9)
    big = clean("firerumble")
    small = clean("firecrackle")
    camp = clean("campfire")
    crack = [even(fade(highpass(small[int(a * SR) : int((a + 0.9) * SR)], 900), 0.01, 0.5)) for a in (0.5, 2.6, 4.4, 6.8, 8.9)]
    roll = [even(fade(big[int(a * SR) : int((a + 1.1) * SR)], 0.03, 0.8)) for a in (2, 9, 17, 26, 33)]
    puffs = shape(takes("airblast", which=range(16), lo=0.1, hi=1), lp=2200, rate=0.6, long=0.7)
    ice = shape([*takes("icebreak", hi=3), *takes("iceslab", hi=3)], hp=150, long=0.9)
    chips = shards()
    glass = shape(middle(takes("glasssmall", lo=0.1, hi=1.5), 6), hp=900, long=0.6)
    frost = shape([load(f"bm_peel_sticker_{i}") for i in (1, 2)] + takes("crackles", lo=0.2, hi=2)[:3], hp=900, rate=1.1, long=0.9)
    arc = clean("arcs2")
    arcs = [even(trim(highpass(arc[int(a * SR) : int((a + 0.7) * SR)], 300))) for a in (0.47, 2.4, 5.1, 9.86, 11.05, 34.0, 45.2)]
    spark = [part("sparks", 0.15, 1.2), part("sparks", 2.86, 4.0)]
    tesla = clean("tesla2")
    coil = [even(fade(highpass(tesla[int(a * SR) : int((a + 0.4) * SR)], 500), 0.003, 0.25)) for a in (3, 17, 31, 47, 60)]
    steam = [part("steam", 0.3, 2.2), part("steamrel", 0.03, 2.0), part("steamclean", 0.2, 2.0)]
    splash = [part("splash", 0, 1.1), part("bigsplash", 0.03, 1.3), part("spill", 0.05, 1.0), part("spill", 4.1, 5.4), *takes("jumpin", which=(2, 7, 8), hi=1.5)]
    pop = shape(takes("cauldron2", lo=0.2, hi=1.6) + takes("cauldron", lo=0.2, hi=0.8)[:6], hp=100, lp=3200, rate=0.85, long=0.6)
    sink = clean("gongsoft")
    hum = [even(fade(lowpass(pitch(sink[int(a * SR) : int((a + 1.4) * SR)], 0.5), 1400), 0.12, 0.9)) for a in (0.2, 1.0, 1.8)]
    rush = shape(takes("windgusts", which=(0, 1, 2, 4, 5)), hp=120, rate=0.8)
    back = [even(swell(w[::-1], 0.2)) for w in shape(k("impactglass_medium"), hp=700, long=0.4)]
    red = air()[2]
    rocks = shape(takes("stonefall", hi=4) + [part("fallstone", 4.2, 5.4), part("fallstone", 15.7, 17), part("fallstone", 18.1, 19)], hp=60, long=1.0)
    t = shape(k("impactsoft_heavy"), rate=0.7, lp=380, long=0.5)
    return {
        "fire-burst": Sound([cut(lay((shape([poof, flare, gas, poof], rate=(1.0, 0.9, 0.85, 0.8)[i])[i], 0), (roll[i], -3), (puffs[i], -5), (crack[i], -11, 0.08)), 1.1) for i in range(4)], -24, tail=0.35),
        "fire-small": Sound([cut(lay(((match, flare, gas, match, flare)[i], 0), (crack[i], -5)), 0.7) for i in range(5)], -31, tail=0.25),
        "ice-break": Sound([cut(lay((ice[i], 0), (glass[i], -5, 0.02), (chips[i], -8, 0.1), (t[i], -8)), 0.85) for i in range(4)], -26, tail=0.25),
        "ice-form": Sound([cut(lay((frost[i], 0), (chips[i + 3], -6, 0.05), (chips[i + 6], -8, 0.2), (glass[i], -10, 0.12)), 0.8) for i in range(4)], -30, tail=0.25),
        "zap": Sound([cut(lay((arcs[i], 0), (coil[i % 5], -6), (spark[i % 2], -8)), 0.55) for i in range(7)], -29, tail=0.18),
        "steam": Sound([cut(fade(steam[i], 0.02, 0.3), 1.0) for i in range(3)], -30, tail=0.4),
        "splash": Sound([cut(splash[i], 0.85) for i in range(5)], -27, tail=0.25),
        "bubble": Sound(turn(pop, 6), -31, tail=0.12),
        "void": Sound([cut(lay((hum[i], 0), (shape(rush, lp=900)[i], -5)), 1.2) for i in range(3)], -30, tail=0.4, head=0.03),
        # It goes out at one place and is there again at another.
        "blink": Sound([cut(lay((back[i], 0), (shape(red, rate=1.2)[i], -4), (chips[i], -8, 0.3)), 0.6) for i in range(4)], -30, tail=0.15, head=0.02),
        "gust": Sound([cut(fade(rush[i][int(0.35 * SR) :], 0.08, 0.5), 1.3) for i in range(4)], -29, tail=0.45, head=0.05),
        "rock": Sound([cut(lay((rocks[i], 0), (t[i], -2)), 0.95) for i in range(4)], -24, tail=0.25),
        "crackle": Sound([cut(w, 0.8) for w in crack], -36, tail=0.3, head=0.02),
    }


# ---------------------------------------------------------------- voices

# How loud they are at the ear of whoever speaks. The big ones are louder.
SAY = {"alert": -29, "wind": -30, "hurt": -30, "die": -27.5, "idle": -36}
LONG = {"alert": 1.2, "wind": 0.9, "hurt": 0.45, "die": 1.4, "idle": 1.1}
COUNT = {"alert": 2, "wind": 3, "hurt": 3, "die": 2, "idle": 2}


def roles(pool, count=COUNT):
    """Gives each take of a throat the part it is fit for: the short ones for being hurt, the long ones for dying, the
    even ones for standing about, and what comes up strongly for the moment before a blow."""
    pool = Round(w for w in pool if len(w) > 0.1 * SR)
    left = sorted(range(len(pool)), key=lambda i: len(pool[i]))
    out = {}

    def give(name, order):
        nonlocal left
        got = [i for i in order if i in left][: count[name]]
        if len(got) < count[name]:
            got += [i for i in order if i not in got][: count[name] - len(got)]
        left = [i for i in left if i not in got]
        out[name] = [pool[i] for i in got]

    by = left[:]
    give("hurt", by)
    give("die", by[::-1])
    # Flat in time: little between the mean and the loudest.
    flat = sorted(by[len(by) // 3 :], key=lambda i: loud(pool[i]) - db(np.sqrt(np.mean(pool[i] ** 2))))
    give("idle", flat)
    give("alert", by[::-1])
    give("wind", by[len(by) // 3 :] + by[: len(by) // 3])
    # A pool that is too small lends a take twice: the second time at another pitch.
    seen = {}
    for name, list_ in out.items():
        while len(list_) < count[name]:
            list_.append(pool[len(list_)])
        for j, w in enumerate(list_):
            times = seen.get(id(w), 0)
            seen[id(w)] = times + 1
            if times:
                list_[j] = pitch(w, (1, 0.9, 1.12, 0.82)[min(3, times)])
    return out


def voice(kind, pool, rate=1.0, hp=95, lp=0, bell=(750, 7, 0.5), also=None, up=0.0, long=1.0, more=None):
    """A throat: takes of one pool, pitched and filtered alike; `also` lays something under every one of them: part -> (list, dB)."""
    said = roles(shape(pool, hp=hp, lp=lp, rate=rate, bell=bell))
    out = {}
    for name, list_ in said.items():
        under = (also or {}).get(name) or (also or {}).get("all")
        done = []
        for i, w in enumerate(list_):
            w = cut(w, LONG[name] * long)
            if under:
                w = lay((w, 0), *[(cut(Round(u)[i * 2 + j], LONG[name] * long), d, *at) for j, (u, d, *at) in enumerate(under)])
            w = cut(w, LONG[name] * long * 1.1)
            done.append(swell(w, 0.25) if name in ("wind", "idle") and len(w) > 0.4 * SR else w)
        out[f"{kind}-{name}"] = Sound(done, SAY[name] + up, tail=0.09, head=0.004 if name in ("hurt", "die") else 0.012)
    return {**out, **(more or {})}


def rattles(rate=1.0, lo=0.15, hi=1.3, n=12, hp=700):
    return shape(middle(takes("skeleton", lo=lo, hi=hi, gap=0.1), n), hp=hp, rate=rate)


def breaths(rate=0.7, lp=3000):
    return shape(takes("wolfbreath", which=(1, 2, 8, 9, 12, 13, 15), lo=0.3, hi=3.2), rate=rate, lp=lp, hp=150)


def pick(key, *numbers):
    return takes(key, which=numbers)


def v_bones():
    snap = shape(middle(takes("bonebreak", lo=0.03, hi=0.5), 8), hp=350)
    return voice("bones", rattles(), also={"alert": [(breaths(0.72), -5)], "wind": [(breaths(0.8), -7)], "hurt": [(snap, -3)], "die": [(snap, -4), (breaths(0.6), -8)]})


def v_archer():
    twig = shape(middle(takes("twigsnaps", lo=0.03, hi=0.5), 8), hp=600)
    return voice("archer", rattles(1.2, n=20, hp=1000)[6:], also={"alert": [(breaths(0.95), -6)], "hurt": [(twig, -4)], "die": [(twig, -5), (breaths(0.85), -9)]}, up=-1)


def v_husk():
    p = [w for w in takes("monster", lo=0.25, hi=2.5)][::2]
    return voice("husk", p, rate=0.8, lp=3200, also={"all": [(shape(takes("bm_unimaginably_uncomfortable_gooshy_sounds_1", lo=0.2, hi=2), lp=2500), -13)]})


def v_crawler():
    p = takes("lizard", lo=0.1, hi=1.6)
    legs = shape(takes("cricket", lo=0.2, hi=2), hp=900, rate=1.2)
    return voice("crawler", p, rate=1.3, hp=250, also={"alert": [(legs, -7)], "idle": [(legs, -2)], "die": [(squish(), -8)]}, up=-1)


def v_stalker():
    p = [*takes("cathiss", hi=2.5), *pick("gatorhiss", 0, 2), *takes("snakehiss", which=(1, 3, 4, 5, 6, 9), hi=2.5), *shape(takes("panther", lo=0.15, hi=2), hp=320, bell=(1500, 6, 0.7))]
    return voice("stalker", p, rate=0.86, hp=160, lp=7000)


def ghosts(rate=0.6):
    """Air through a throat that is not there: breath in pieces, slowed down."""
    src = [part("exhale", 1.55, 2.8), part("sigh", 0, 1.7), part("exhale", 0.1, 1.2), *takes("whisper", lo=0.2, hi=2)[:4]]
    return [grain(w, 0.35 + 0.12 * i, seed=i + 3, rate=rate) for i, w in enumerate((src * 2)[:12])]


def v_mara():
    ring = [even(swell(w[::-1], 0.3)) for w in shape(takes("glassbell", which=(0, 1, 2)), hp=300, rate=0.5, long=1.2)]
    return voice("mara", ghosts(0.62), hp=220, lp=4200, also={"alert": [(ring, -13)], "wind": [(ring, -12)], "die": [(ring, -11)]})


def v_sentinel():
    grind = shape(takes("scrapes", lo=0.15, hi=2.5) + takes("r_dragging", lo=0.2, hi=2)[:6] + takes("r_scraping", lo=0.15, hi=1.6)[:6], lp=2600, rate=0.6, hp=55)
    knock = shape(takes("stones", hi=1.5) + takes("brick", hi=0.9), rate=0.6, lp=2200)
    return voice("sentinel", grind, also={"all": [(knock, -5)]}, up=2)


def armour(rate=0.8):
    return shape(middle(takes("r_clanks", lo=0.1, hi=1.4), 8) + takes("cellshake", lo=0.1, hi=1.4)[:4], hp=250, lp=5000, rate=rate)


def v_knight():
    p = [w for w in takes("roars", lo=0.25, hi=2.2)][::3] + takes("beastlow", lo=0.2, hi=2)[:5]
    return voice("knight", p, rate=0.72, lp=2600, bell=(420, 5, 1.2), also={"all": [(armour(), -6)]}, up=2)


def v_morok():
    p = [w for w in takes("roars", lo=0.4, hi=3)][1::3] + takes("bigcat", lo=0.3, hi=3)[:4]
    under = shape(p[::-1], rate=0.42, lp=700)
    return voice("morok", p, rate=0.6, lp=3200, also={"all": [(under, -4), (ghosts(0.5), -11)]}, up=4, long=1.35)


def v_warden():
    p = takes("mastodon", lo=0.3, hi=3) + takes("beastlow", lo=0.3, hi=3)[4:] + takes("lionclose", lo=0.3, hi=3)[:4]
    return voice("warden", p, rate=0.68, lp=3000, also={"all": [(rattles(0.7, lo=0.3, hi=1.6), -6)]}, up=4, long=1.3)


def v_colossus():
    p = [w for w in takes("roars", lo=0.4, hi=3)][2::3] + pick("elephslow", 6, 7, 8)
    rock = shape(takes("stonefall", hi=4) + takes("scrapes", lo=0.3, hi=3), rate=0.55, lp=1500)
    fire = [even(clean("firerumble")[int(a * SR) : int((a + 1.6) * SR)]) for a in (3, 12, 21, 30)]
    return voice("colossus", p, rate=0.46, lp=2200, also={"all": [(rock, -4), (fire, -8)]}, up=4, long=1.35)


def groans(rate=0.8):
    return shape([*pick("treegroan", 2, 5), *takes("treegroan", lo=0.2, hi=2.5)[:6], *takes("shipcreak", lo=0.3, hi=2.6)[:8]], hp=90, lp=3500, rate=rate)


def v_grove():
    p = groans(0.62) + shape(takes("elkcamel", lo=0.3, hi=3)[:4], rate=0.7)
    wood = shape(middle(takes("branches", lo=0.1, hi=1), 8), rate=0.65)
    low = shape(takes("camels", lo=0.3, hi=2.5)[:6], rate=0.5, lp=1400)
    return voice("grove", p, also={"all": [(low, -2), (wood, -7)]}, up=4, long=1.3)


def v_herald():
    p = takes("gator", lo=0.2, hi=3)[:6] + takes("gatorfar", lo=0.3, hi=3)[:5] + takes("seal", lo=0.2, hi=2)[:3]
    water = shape([part("gurgle", 0.3 + i * 1.6, 1.8 + i * 1.6) for i in range(5)], rate=0.6, lp=1500)
    return voice("herald", p, rate=0.62, lp=2600, also={"all": [(water, -7)]}, up=4, long=1.3)


def v_regent():
    p = shape(takes("squeals", lo=0.2, hi=2)[:6] + takes("girders", lo=0.2, hi=2.5)[:6] + takes("barrelmetal", lo=0.2, hi=2)[:5], rate=0.55, lp=3800)
    low = shape(takes("beastlow", lo=0.3, hi=3), rate=0.6, lp=1500)
    return voice("regent", p, also={"all": [(low, -2), (armour(0.7), -6)]}, up=4, long=1.25)


def v_hound():
    p = [*takes("dogsnarl", lo=0.15, hi=1.8), *pick("dogsnarl2", 1, 2, 10, 11, 18, 19, 20, 21), *takes("doggrowl", lo=0.2, hi=2)[:3]]
    howl = [even(fade(pitch(w, 0.84)[: int(1.7 * SR)], 0.12, 0.7)) for w in takes("wolfhowl", hi=9)[:3]]
    howl = [lay((w, 0), (lowpass(pitch(w, 0.79), 1200), -5, 0.06)) for w in howl]
    return voice("hound", p, rate=0.9, lp=6500, more={"hound-howl": Sound(howl, -29, tail=0.5, head=0.05)})


def v_bat():
    p = shape(takes("lizard", lo=0.08, hi=0.9)[1::2] + takes("seal", lo=0.08, hi=0.9)[:5] + takes("harpy", which=(0, 1, 4, 5, 8, 9, 14, 15), hi=1), rate=1.9, hp=900, lp=9000)
    flap = shape(takes("batwings", which=(1, 2, 7, 8)), hp=150, long=0.7)
    return voice("bat", p, hp=700, also={"alert": [(flap, -2)], "die": [(flap, -3)], "idle": [(flap, 2)]}, up=-3, long=0.75)


def v_spider():
    p = shape(takes("snakehiss", which=(1, 3, 4, 5, 6, 9), hi=2) + takes("cathiss", hi=2)[:3] + takes("gatorhiss", hi=2)[:2], rate=1.25, hp=700)
    click = shape(takes("cricket", lo=0.2, hi=2) + takes("porcupine", lo=0.1, hi=2.4)[:4], hp=700, rate=0.95)
    return voice("spider", p, hp=500, lp=9000, also={"all": [(click, -3)], "hurt": [(click, -5), (shape(squish(), lp=3000), -6)]}, up=-1)


def v_puff():
    p = shape(takes("stomach4", lo=0.2, hi=4) + takes("stomach5", lo=0.2, hi=5) + takes("glug1", lo=0.2)[:5] + takes("glug2", lo=0.2)[:4], lp=1600, hp=90)
    wheeze = shape(takes("airnozzle", lo=0.2, hi=1.4)[:6], hp=500, lp=3200, rate=0.75)
    return voice("puff", p, rate=0.95, also={"alert": [(wheeze, -6)], "wind": [(wheeze, -3)], "hurt": [(squish(), -3)], "die": [(squish(), -3), (wheeze, -4)]}, up=-1)


def v_wisp():
    p = shape([w[::-1] if i % 2 else w for i, w in enumerate(takes("glasstap", lo=0.3, hi=0.9)[:8] + takes("glassbell", which=(0, 1)))], hp=700, rate=0.7)
    p = [grain(w, 0.35 + 0.08 * i, size=0.12, seed=i, spread=0.06) for i, w in enumerate(p)]
    fizz = [part("sparks", 0.2, 1.3), part("sparks", 2.9, 4.2)]
    return voice("wisp", p, hp=500, lp=6500, also={"all": [(shape(fizz, hp=2500), -9), (ghosts(1.1), -4)]}, up=-3, long=0.8)


def v_lancer():
    snap = shape(middle(takes("bonebreak", lo=0.03, hi=0.5), 8), hp=300, rate=0.85)
    return voice("lancer", rattles(0.82, n=20)[5:], also={"alert": [(breaths(0.55), -3), (armour(), -7)], "wind": [(breaths(0.6), -5), (armour(1), -9)], "hurt": [(snap, -3), (armour(1.1), -5)], "die": [(armour(), -2), (breaths(0.5), -8)], "idle": [(armour(0.9), -5)]})


def v_drowned():
    p = [w for w in takes("monster", lo=0.3, hi=2.5)][1::4] + takes("gatorfar", lo=0.3, hi=2.5)[5:9]
    water = shape([part("gurglemed", 0.4 + i * 1.7, 2 + i * 1.7) for i in range(6)], rate=0.75, lp=2200)
    chain = shape([*takes("r_chaindrag", lo=0.4, hi=3)[:3], *takes("chainrattle", lo=0.4, hi=3)[:2], *takes("chaindrop", lo=0.4, hi=2)[:2]], hp=200, long=1.0)
    clank = shape(takes("pipedrop", hi=1.5)[:2] + k("impactplate_heavy", 3), rate=0.7, long=0.6)
    return voice("drowned", p, rate=0.66, lp=1900, also={"all": [(water, -5)]}, up=1, more={
        "chain": Sound([cut(lay((chain[i], 0), (shape(air()[2], rate=0.7, lp=2500)[i], -3), (clank[i], -5, 0.32)), 1.05) for i in range(4)], -28, tail=0.25, head=0.01),
    })


def v_censer():
    p = ghosts(0.5) + shape(takes("didge", lo=0.4, hi=4)[:3], rate=0.8, lp=1400)
    ring = shape(middle(takes("chainrattle", lo=0.1, hi=1.4), 5) + middle(takes("r_jingle", lo=0.1, hi=1), 5), hp=600, rate=0.85)
    return voice("censer", p, lp=3000, also={"all": [(ring, -6)], "die": [(ring, -2)]}, up=-1)


def v_thorn():
    p = groans(1.05) + shape(takes("squeals", lo=0.1, hi=0.8)[:4], rate=0.8, lp=3500)
    snap = shape(middle(takes("twigsnaps", lo=0.02, hi=0.4), 10), hp=300)
    bush = shape(takes("bush", lo=0.2, hi=2)[:5], hp=500)
    return voice("thorn", p, hp=130, also={"all": [(snap, -4), (bush, -9)]})


def v_glass():
    ring = shape(takes("glasstap", lo=0.25, hi=0.9), hp=500, rate=0.62)
    crack = shape(shards() + takes("glasssmall", lo=0.05, hi=1.2), hp=900)
    burst = shape(middle(takes("glassbreaks", lo=0.4, hi=2.2), 5), hp=500)
    out = voice("glass", ring, hp=300, also={"all": [(crack, -4)], "die": [(burst, 3)]}, up=-2, long=0.9)
    return out


def v_scarab():
    p = shape(takes("porcupine", lo=0.15, hi=2.4) + takes("cricket", lo=0.3, hi=2), rate=0.72, hp=250)
    click = shape(k("impactwood_light") + k("impactwood_medium"), hp=300, rate=1.1, long=0.12)
    hiss = shape(takes("gatorhiss", hi=2)[:3] + takes("snakehiss", which=(1, 3, 4), hi=2), rate=0.75, lp=4000)
    roll = clean("r_drag")
    stone = [even(fade(w, 0.05, 0.4)) for w in (grain(roll[int(a * SR) : int((a + 1.6) * SR)], 1.5, size=0.14, seed=i, rate=0.55) for i, a in enumerate((0.5, 3, 5.5)))]
    knock = shape(takes("stones", hi=1.5) + takes("brick", hi=0.8), rate=0.7, lp=1800)
    return voice("scarab", p, also={"all": [(hiss, -4)], "hurt": [(click, -2)], "die": [(click, -4), (squish(), -7)]}, more={
        "rolling": Sound([cut(lay((lowpass(stone[i], 1800), 0), (knock[i], -5), (knock[i + 2], -5, 0.3), (knock[i + 3], -6, 0.62), (knock[i + 1], -7, 0.95)), 1.5) for i in range(3)], -26, tail=0.4, head=0.03),
    })


def v_dancer():
    ring = shape([load("shing"), *[load(f"kr_drawknife{i}") for i in (1, 2, 3)], load("kr_knifeslice"), load("kr_knifeslice2"), load("bk_big_knife_unsheath_1"), load("bk_big_knife_unsheath_2")], hp=900, long=0.6)
    twig = shape(middle(takes("twigsnaps", lo=0.02, hi=0.4), 8), hp=600)
    return voice("dancer", rattles(1.35, n=26, hp=1000)[8:], also={"alert": [(ring, -4), (breaths(1.05), -6)], "wind": [(ring, -3)], "hurt": [(twig, -3)], "die": [(twig, -4), (ring, -9)], "idle": [(breaths(1.1), -5)]}, up=-1, long=0.8)


def v_ogre():
    p = takes("camels", lo=0.25, hi=2.5) + pick("bull", 0, 1, 2) + takes("boar", lo=0.2, hi=2)[:4]
    return voice("ogre", p, rate=0.62, lp=2800, hp=110, bell=(620, 10, 0.5), up=3, long=1.2)


def v_stag():
    p = takes("elkcamel", lo=0.25, hi=2.5) + takes("bull", lo=0.2, hi=2)[1:3] + takes("goat", lo=0.15, hi=1.4)[:4]
    snort = shape(takes("sniff", lo=0.08, hi=0.9)[:5] + [part("airblast", 1.3, 1.9), part("airblast", 4.5, 5.2)], rate=0.62, lp=3200)
    return voice("stag", p, rate=0.74, lp=3800, also={"wind": [(snort, -1)], "idle": [(snort, 1)], "hurt": [(snort, -6)]}, up=2, long=1.15)


def v_serpent():
    p = shape(pick("gatorhiss", 0, 2) + takes("snakehiss", which=(1, 3, 4, 5, 6, 9), hi=3), rate=0.6, lp=5500) + shape(takes("gator", lo=0.3, hi=3)[:5], rate=0.6)
    low = shape(takes("mastodon", lo=0.4, hi=3), rate=0.5, lp=900)
    earth = shape(takes("dirtfall", lo=0.2, hi=3) + takes("shovel", lo=0.2, hi=2) + takes("snowfall", which=(0, 2, 4, 5)), rate=0.6, lp=2200, hp=45)
    rock = shape(takes("stonefall", hi=4), rate=0.6, lp=1500)
    return voice("serpent", p, also={"all": [(low, -5)]}, up=3, long=1.25, more={
        "burrow": Sound([cut(lay((earth[i], 0), (rock[i], -4), (thump(120)[i], -2), (earth[i + 2], -4, 0.35)), 1.3) for i in range(3)], -25, tail=0.4, head=0.02),
    })


def v_ringer():
    p = shape(takes("monster", lo=0.4, hi=2.5)[2::4] + takes("didge", lo=0.4, hi=4)[3:6], rate=0.58, lp=1700)
    bell = part("churchbell", 0.42, 3.6)
    far = part("churchbell3", 0, 6)
    ship = takes("shipbell", which=(0, 1, 3))
    ring = shape(takes("r_clanks", lo=0.1, hi=1)[:8], rate=0.7, hp=200)
    toll = [cut(lay((pitch(bell, r), 0), (pitch(ship[i], 0.42 * r), -5), (pitch(even(far), r), -8)), 1.9, 0.75) for i, r in enumerate((0.72, 0.7, 0.75))]
    return voice("ringer", p, also={"all": [(ring, -8)]}, up=3, long=1.25, more={"bell": Sound(toll, -26, tail=0.9)})


# ---------------------------------------------------------------- the surroundings


def level(w, much=0.7):
    """A loop must not swell and sink by itself: that would be heard every time it comes round."""
    n = int(1.6 * SR)
    e = np.sqrt(np.maximum(1e-12, fftconvolve(np.pad(w**2, (n, n), mode="reflect"), np.hanning(n) / np.hanning(n).sum(), mode="same")[n:-n]))
    return w * (np.median(e) / np.maximum(e, np.median(e) * 0.2)) ** much


def round_(w, long, cross=2.5):
    """A loop: the end goes over into the beginning, with equal power. Before and after it lies what comes there anyway."""
    n, c = int(long * SR), int(cross * SR)
    w = w[: n + c].copy()
    assert len(w) == n + c, f"too short for a loop: {len(w) / SR:.1f} s"
    s = np.linspace(0, np.pi / 2, c)
    body = w[:n].copy()
    body[:c] = w[:c] * np.sin(s) + w[n:] * np.cos(s)
    body -= body.mean()
    e = int(0.12 * SR)
    return [body, body[-e:], body[:e]]


def bed(key, a, long=14.0, hp=45, lp=0, rate=1.0, much=0.7, cross=2.5, also=None):
    x = clean(key)
    w = pitch(x[int(a * SR) : int((a + (long + cross) * rate + 0.2) * SR)], rate)
    w = highpass(w, hp)
    w = lowpass(w, lp) if lp else w
    w = level(w, much)
    w /= np.sqrt(np.mean(w**2))
    if also is not None:
        other, d = also
        w = w + other[: len(w)] * amp(d) / np.sqrt(np.mean(other**2))
    return round_(limit(w / np.sqrt(np.mean(w**2)), 13), long, cross)


def strip(key, a, long, hp=0, lp=0, rate=1.0, much=0.7):
    w = pitch(clean(key)[int(a * SR) : int((a + long * rate + 0.2) * SR)], rate)
    w = highpass(w, hp) if hp else w
    w = lowpass(w, lp) if lp else w
    return level(w, much)


def air_of(name, loop, loud_):
    return {f"air-{name}": Sound([loop], loud_, loop=True)}


AIRS = {
    # Loudness of a loop is the mean of all of it, not of its loudest moment.
    "fire": lambda: air_of("fire", bed("campfire", 5, 14, hp=60), -41),
    "wind": lambda: air_of("wind", bed("steadywind", 0.3, 12, hp=70, lp=2200, rate=0.94, cross=2), -44),
    "trees": lambda: air_of("trees", bed("windtrees", 13.5, 14, hp=160, lp=7000), -42),
    "desert": lambda: air_of("desert", bed("desertwind", 3.2, 13, hp=70, lp=3600, cross=2.2), -42),
    "ice": lambda: air_of("ice", bed("blizzard", 10, 15, hp=80, lp=4200), -42),
    "surf": lambda: air_of("surf", bed("surf1", 5, 20, hp=50, much=0.25, cross=3), -40),
    "lava": lambda: air_of("lava", bed("lava", 60, 14, hp=45, lp=5000, rate=0.85, also=(strip("firerumble", 4, 17), -4)), -39),
    "machine": lambda: air_of("machine", bed("windmill", 1, 12, hp=60, lp=3000, rate=0.8, cross=2), -43),
    "stream": lambda: air_of("stream", bed("slowriver", 2.4, 14, hp=120, much=0.6), -42),
    "insects": lambda: air_of("insects", bed("crickets", 35, 14, hp=2400, much=0.3), -48),
    "bubbles": lambda: air_of("bubbles", bed("bubblinglarge", 0.2, 11, hp=70, lp=2200, rate=0.8, cross=2), -45),
}


def drops_cave():
    tub = shape(takes("tubdrip", which=(0, 2, 3, 4, 7, 8, 12), hi=1.6), hp=500, long=0.5)
    plate = shape(middle(takes("dripplate", lo=0.1, hi=1.4), 6), hp=700, rate=0.8, long=0.4)
    pebble = shape(takes("stones", hi=1.5) + [part("fallstone", 7.2, 8), part("fallstone", 14.7, 15.6)], hp=250, lp=5000, long=0.8)
    chain = shape(takes("chainrattle", lo=0.2, hi=2)[:3] + takes("r_chaindrag", lo=0.3, hi=2)[:2], hp=300, lp=4500, rate=0.85, long=0.9)
    hum = clean("gongsoft")
    deep = [even(fade(lowpass(pitch(hum[int(a * SR) : int((a + 1.5) * SR)], r), 900), 0.4, 1.4)) for a, r in ((0.1, 0.42), (0.9, 0.36))]
    return {
        "drip": Sound(tub[:4] + plate[:3], -40, tail=0.12),
        "pebbles": Sound(pebble[:4], -40, tail=0.2),
        "chain-far": Sound(chain[:3], -42, tail=0.25, head=0.02),
        "deep": Sound(deep, -40, tail=1.0, head=0.3),
    }


def drops_wood():
    caw = shape(takes("crow1", which=(3, 4, 7, 14, 18, 28), lo=0.3, hi=1.2), hp=500, lp=5000, rate=0.88)
    croak = shape(takes("raven", which=(13, 16, 19, 22, 35), hi=1), hp=300, lp=4500, rate=0.85)
    frog = shape(takes("frogs", which=(0, 1, 3, 4)), hp=250, rate=0.78, long=0.5)
    creak = shape(groans(0.8), long=1.3)
    leaf = shape(takes("bush", lo=0.4, hi=2)[:3] + takes("treeshaker", hi=9)[:1], hp=600, long=1.2)
    pop = shape(takes("cauldron2", lo=0.2, hi=1.4)[:4], hp=90, lp=1800, rate=0.62, long=0.7)
    wing = shape([part("pigeon1", 0.05, 1.6), part("goosewings", 5, 6.6)], hp=250, lp=5000, long=1.3)
    return {
        "crow": Sound(caw[:4], -41, tail=0.15, head=0.01),
        "raven": Sound(croak[:3], -41, tail=0.12, head=0.01),
        "frog": Sound(frog[:4], -42, tail=0.12),
        "creak": Sound(creak[:4], -41, tail=0.3, head=0.05),
        "rustle": Sound(leaf[:3], -41, tail=0.5, head=0.25),
        "pop": Sound(pop[:4], -40, tail=0.15),
        "wings": Sound(wing, -42, tail=0.3, head=0.08),
    }


def drops_town():
    old = shape(takes("r_doorcreak", which=(0, 4, 7, 9), lo=0.2, hi=2), hp=200, lp=3000, rate=0.8, long=1.0)
    toll = [cut(lowpass(even(trim(clean("churchbell3")))[: int(4 * SR)], 1800), 3.4, 0.8)]
    flap = shape(middle(takes("flag", lo=0.15, hi=0.9), 4), hp=150, lp=3500, rate=0.85, long=0.7)
    hiss = shape([part("steam", 0.3, 2.0), part("steamrel", 0.1, 1.8)], hp=400, lp=6000, rate=0.85, long=1.4)
    clank = shape(takes("metalstone", hi=2) + takes("clangthin1", hi=2) + takes("pipedrop", hi=2)[:2], hp=150, lp=3000, rate=0.7, long=1.0)
    return {
        "old-door": Sound(old[:3], -42, tail=0.3, head=0.05),
        "bell-far": Sound(toll, -43, tail=1.2, head=0.01),
        "flag": Sound(flap[:3], -42, tail=0.25, head=0.03),
        "hiss": Sound([fade(w, 0.1, 0.6) for w in hiss], -42, tail=0.5, head=0.1),
        "clank": Sound(clank[:3], -41, tail=0.4),
    }


def drops_wide():
    cry = shape(takes("eagle", which=(6, 14, 16)), hp=500, lp=3500, rate=0.8)
    ice = shape(takes("icebreak", hi=3) + takes("iceslab", hi=3), hp=120, lp=3500, rate=0.6, long=1.3)
    return {
        "eagle": Sound(cry[:2], -44, tail=0.3, head=0.03),
        "ice-far": Sound(ice[:3], -39, tail=0.4, head=0.01),
    }



SHEETS = {
    **{f"steps-{n}": globals()[f"steps_{n}"] for n in ("stone", "wet", "wood", "metal", "leaves", "grass", "earth", "gravel", "sand", "snow", "ice", "water", "soft", "ash")},
    "gear": gear,
    "feet": feet,
    "blows": blows,
    "things": things,
    "elements": elements,
    **{f"voice-{n}": globals()[f"v_{n}"] for n in ("bones", "archer", "husk", "crawler", "stalker", "mara", "sentinel", "knight", "morok", "warden", "colossus", "grove", "herald", "regent", "hound", "bat", "spider", "puff", "wisp", "lancer", "drowned", "censer", "thorn", "glass", "scarab", "dancer", "ogre", "stag", "serpent", "ringer")},
    **{f"air-{n}": f for n, f in AIRS.items()},
    "drops-cave": drops_cave,
    "drops-wood": drops_wood,
    "drops-town": drops_town,
    "drops-wide": drops_wide,
}
