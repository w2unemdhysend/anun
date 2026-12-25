"""Makes the two loops of rain in public/rain: soft.mp3 and heavy.mp3.

  python -I tools/rain/make.py [out folder] [soft|heavy ...]      needs numpy, scipy and ffmpeg; half a minute a loop

Nothing here is a recording. Every drop near the table is worked out by itself: its size, how fast it falls, where it lands
and what it hits. Drops further off are too many to tell apart and become a wash whose bands swell and sink on their own.
Everything is laid on a ring, so the end of a loop runs into its beginning. The files hold a little of the ring twice (LEAD
at both ends), because every browser cuts the start of an MP3 in its own way; src/audio/rain.ts loops between the two.
"""
import os
import subprocess
import sys

import numpy as np
from scipy import signal
from scipy.io import wavfile

FS = 44100
LEAD = 0.1
TAU = 2 * np.pi
SOUND = 343.0

# seconds: the loops have different lengths, so together they take minutes to repeat. mm: rain in an hour.
# drops: how many a second near the table are worked out one by one. level: how loud each kind is in the mixture, in dB.
# octaves: the course of the finished spectrum in dB an octave, 63 Hz to 16 kHz. Pink is a flat line.
LAYERS = {
    'soft': dict(
        seconds=17, seed=11, mm=3,
        drops=dict(roof=900, leaves=2400, stone=2200, puddle=900, patter=9000),
        level=dict(roof=-4, leaves=-2, stone=-4, puddle=-9, patter=-8, wash=-8, eave=-6),
        eave=dict(points=9, pause=(0.7, 2.4)),
        octaves=(-16, -5, -1, 0, 0, 0, -1, -5, -14)),
    'heavy': dict(
        seconds=13, seed=23, mm=32,
        drops=dict(roof=2000, leaves=3400, stone=3000, puddle=1600, patter=12000),
        level=dict(roof=-1, leaves=-1, stone=-2, puddle=-7, patter=-8, wash=-11, eave=-5),
        eave=dict(points=14, pause=(0.22, 0.7)),
        octaves=(-11, -1, 1, 1, 0, 0, -1.5, -6, -15)),
}


class Ring:
    """Two ears on a tape without an end."""

    def __init__(self, seconds, rng):
        self.n = round(seconds * FS)
        self.rng = rng
        self.ears = np.zeros((2, self.n))

    def moments(self, count, ebb=0.3):
        """Times of drops that know nothing of each other, a little denser now and then."""
        t = self.rng.random(int(count * 1.7)) * self.n
        keep = self.rng.random(t.size) < (1 + ebb * slow(self.n, self.rng, 1.5)[t.astype(int)]) / 1.7
        return t[keep]

    def lay(self, at, waves, left, right, lag):
        """Adds one wave a row. `lag` is how many samples later the right ear hears it."""
        steps = np.arange(waves.shape[1])
        for ear, gain, late in ((0, left, np.maximum(0, -lag)), (1, right, np.maximum(0, lag))):
            idx = ((at + late).astype(np.int64)[:, None] + steps) % self.n
            self.ears[ear] += np.bincount(idx.ravel(), (waves * gain[:, None]).ravel(), self.n)


def slow(n, rng, top, tilt=0.5):
    """A wandering line around 0 with a spread of 1 that closes on itself. Nothing in it is faster than `top` Hz."""
    k = np.arange(1, max(2, int(top * n / FS)) + 1)
    spec = np.zeros(n // 2 + 1, complex)
    spec[k] = rng.normal(size=k.size) + 1j * rng.normal(size=k.size)
    spec[k] /= k ** tilt
    line = np.fft.irfft(spec, n)
    return np.clip(line / line.std(), -2.2, 2.2)


# ------------------------------------------------------------ drops

def sizes(rng, count, mm, least):
    """Millimetres across. Marshall and Palmer: the number falls off exponentially, slower in a downpour; big ones also arrive faster."""
    spread = 1 / (4.1 * mm ** -0.21)
    d = least + rng.exponential(spread, count * 4)
    d = d[(d < 5.6) & (rng.random(d.size) < speed(d) / 9.7)]
    return d[:count] if d.size >= count else np.resize(d, count)


def speed(d):
    """Metres a second at the end of a long fall (Atlas)."""
    return np.maximum(0.8, 9.65 - 10.3 * np.exp(-0.6 * d))


def spot(rng, count, near, far, up, turn, width):
    """Where drops land around the listener: even over a slice of the ground, `up` metres above or below the ears. As heard by two microphones on a head's width."""
    r = np.sqrt(rng.uniform(near ** 2, far ** 2, count))
    az = turn + rng.uniform(0, width, count)
    way = np.sqrt(r ** 2 + up ** 2)
    flat = r / way
    ear = lambda side: 0.5 + 0.5 * np.cos(az - side * np.radians(55)) * flat
    lag = 0.17 / SOUND * np.sin(-az) * flat * FS
    return way, ear(1) / way, ear(-1) / way, np.round(-lag)


def knock(t, tau):
    """What the air gets from a push that rises and dies within `tau`: the slope of the push."""
    x = t / tau
    return np.where(x >= 0, (1 - x) * np.exp(-np.maximum(x, 0)), 0)


BREATH = signal.lfilter(*signal.butter(2, [2200, 9500], 'bandpass', fs=FS), np.random.default_rng(3).normal(size=30 * FS)).astype(np.float32)


def spray(rng, t, m, rise, fall):
    """Fine droplets thrown up by a hit: a breath of noise, each time from another place in a long one."""
    noise = BREATH[rng.integers(0, BREATH.size - t.shape[1], m)[:, None] + np.arange(t.shape[1])]
    return noise * (1 - np.exp(-t / rise)) * np.exp(-t / fall)


def bubble(rng, t, r, start):
    """Air caught under water rings (Minnaert) and rises in pitch while it nears the surface. After van den Doel. `r` in millimetres."""
    m = r / 1000
    f = 3.0 / m
    damp = 1.7 * (0.13 / m + 0.0072 * m ** -1.5)
    s = np.maximum(0, t - start)
    rise = rng.uniform(0, 0.1, r.shape) * damp
    return np.sin(TAU * f * s * (1 + rise * s / 2)) * np.exp(-damp * s) * (1 - np.exp(-s * f * 2.5))


def soften(waves, way):
    """The further away, the less of the highest tones is left."""
    out = np.empty_like(waves)
    order = np.argsort(way)
    for part in np.array_split(order, max(1, len(order) // 400)):
        cut = 15000 / (1 + way[part].mean() / 9)
        a = np.exp(-TAU * cut / FS)
        out[part] = signal.lfilter([1 - a], [1, -a], waves[part], axis=1)
    return out


def hit(rng, kind, d, span):
    """The sound of drops of these sizes on one kind of ground, a row each."""
    m = d.size
    d = d[:, None].astype(np.float32)
    v = speed(d)
    t = (np.arange(round(span * FS), dtype=np.float32) / FS)[None]
    any_of = lambda lo, hi: rng.uniform(lo, hi, (m, 1)).astype(np.float32)
    tau = 0.38e-3 * d / v * any_of(0.8, 1.7)
    # Twice the size is about five times the push, but the biggest ones break up on the way down.
    push = d ** 2 * v / 10
    push = push / (1 + push / 5)
    if kind == 'roof':
        # Stretched cloth: a few tones that hardly ring, lower where it hangs loose. It lets only the dull part of the hit through.
        out = 0.35 * (t / (3 * tau)) * np.exp(1 - t / (3 * tau))
        base = 210 * 2 ** rng.normal(0, 0.55, (m, 1)).astype(np.float32)
        for k, ratio in enumerate((1, 1.59, 2.14, 2.65, 3.5)):
            f = base * ratio * any_of(0.9, 1.1)
            tone = np.sin(TAU * f * t + any_of(0, 0.9)) * np.exp(-np.pi * f / any_of(1.4, 4.2) * t)
            out = out + any_of(0.2, 1) / (1 + 0.6 * k) * tone * (1 - np.exp(-t / (2 * tau)))
        return push * out
    if kind == 'leaves':
        f = any_of(380, 1900)
        flap = np.sin(TAU * f * t) * np.exp(-np.pi * f / any_of(0.9, 2.2) * t)
        # A leaf shakes off part of the drop, which hits the next one.
        return push * (knock(t, 1.3 * tau) + 0.5 * flap + any_of(0, 0.4) * knock(t - any_of(0.003, 0.02), tau) + 0.16 * spray(rng, t, m, 6e-4, 2.5e-3))
    if kind == 'stone':
        return push * (0.7 * knock(t, tau) + 0.42 * spray(rng, t, m, 6e-4, any_of(1.8e-3, 5.5e-3)))
    if kind == 'puddle':
        out = push * (0.5 * knock(t, 1.5 * tau) + 0.12 * spray(rng, t, m, 8e-4, 3e-3))
        rings = np.flatnonzero(rng.random(m) < 0.12 + 0.1 * d[:, 0])
        r = np.clip(0.42 + rng.exponential(0.42, (m, 1)) * d / 1.6, 0.4, 3.2)[rings]
        out[rings] += 0.55 * r ** 1.2 * any_of(0.3, 1)[rings] * bubble(rng, t, r, any_of(0.004, 0.02)[rings])
        return out
    # Patter some way off: only the hit itself is left.
    return push * knock(t, 1.5 * tau)


GROUND = {
    # kind: nearest and furthest metre, metres above or below the ears, smallest drop that counts, seconds it is heard
    'roof': (0.4, 3.4, 1.7, 0.9, 0.034),
    'leaves': (4, 17, 0.8, 0.8, 0.026),
    'stone': (2.8, 14, 1.2, 0.7, 0.024),
    'puddle': (2.8, 11, 1.2, 0.7, 0.04),
    'patter': (12, 45, 1.5, 0.7, 0.004),
}


def falling(kind, seconds, rng, rate, mm):
    """
    All drops of one kind, corner by corner: the wind drives them now here, now there, while the whole stays even. Each corner
    comes back from the walls in its own way, so no tone of the room stands out.
    """
    near, far, up, least, span = GROUND[kind]
    corners = 6
    ears = 0
    for corner in range(corners):
        ring = Ring(seconds, rng)
        at = ring.moments(rate * seconds / corners)
        for part in np.array_split(at, len(at) // 3000 + 1):
            way, left, right, lag = spot(rng, part.size, near, far, up, corner / corners * TAU, 1.4 / corners * TAU)
            waves = soften(hit(rng, kind, sizes(rng, part.size, mm, least), span), way)
            ring.lay(part, waves, left, right, lag)
        ears = ears + (echo(ring.ears, rng, 0.6, 0.12, 0.6) if kind == 'roof' else echo(ring.ears, rng, 0.75, 0.3))
    return ears


def eave(seconds, rng, points, pause):
    """Drips from the edge of the roof. Every place has a pace of its own that it never quite keeps."""
    t = (np.arange(round(0.16 * FS), dtype=np.float32) / FS)[None]
    ears = 0
    for i in range(points):
        ring = Ring(seconds, rng)
        beat = np.exp(rng.uniform(*np.log(pause)))
        count = max(4, round(ring.n / FS / beat))
        gaps = rng.lognormal(0, 0.24, count)
        # Now and then one hangs on, and the next follows at its heels.
        for k in np.flatnonzero(rng.random(count) < 0.14):
            give = 0.6 * gaps[k]
            gaps[k] -= give
            gaps[k - 1] += give
        at = np.cumsum(gaps) / gaps.sum() * ring.n + rng.random() * ring.n
        az = (i + rng.uniform(0.15, 0.85)) / points * TAU - np.pi
        way = rng.uniform(2.4, 4.2)
        left, right = (0.5 + 0.5 * np.cos(az - s * np.radians(55)) for s in (1, -1))
        lag = np.round(0.17 / SOUND * np.sin(az) * FS)
        d = rng.uniform(4.2, 5.4, (count, 1))
        tau = 0.38e-3 * d / 6.8 * rng.uniform(1.4, 2.2, (count, 1))
        wet = rng.uniform(0.2, 1)
        w = 0.8 * knock(t, tau) + 0.24 * spray(rng, t, count, 1e-3, rng.uniform(4e-3, 11e-3, (count, 1)))
        # Crumbs of the splash fall back.
        for _ in range(7):
            w = w + rng.uniform(0.02, 0.16, (count, 1)) * knock(t - rng.uniform(0.012, 0.1, (count, 1)), rng.uniform(5e-5, 1.4e-4, (count, 1)))
        for _ in range(2):
            r = rng.uniform(1.5, 4.2, (count, 1))
            w = w + wet * (rng.random((count, 1)) < 0.45) * rng.uniform(0.08, 0.3, (count, 1)) * bubble(rng, t, r, rng.uniform(0.012, 0.045, (count, 1)))
        w = soften(w * rng.uniform(0.6, 1, (count, 1)), np.full(count, way * 2))
        one = np.ones(count) / way
        ring.lay(at, w, left * one, right * one, np.full(count, lag))
        ears = ears + echo(ring.ears, rng, 0.75, 0.3)
    return ears


# ------------------------------------------------------------ distance and room

def wash(seconds, rng):
    """Thousands of drops beyond counting: noise of single grains, in half octaves that swell and sink partly together and partly alone."""
    n = round(seconds * FS)
    ears = np.zeros((2, n))
    f = np.fft.rfftfreq(n, 1 / FS)
    grains = []
    for _ in range(3):
        g = np.zeros(n)
        k = rng.integers(0, n, 60 * n // 100)
        np.add.at(g, k, rng.exponential(1, k.size) * rng.choice((-1, 1), k.size))
        grains.append(np.fft.rfft(g))
    both = slow(n, rng, 1.2)
    mids = np.geomspace(90, 14500, 15)
    lf = np.log2(np.maximum(f, 1))
    for mid in mids:
        # Cosine bands half an octave apart add up to one.
        x = np.abs(lf - np.log2(mid)) / np.log2(mids[1] / mids[0])
        band = np.where(x < 1, np.cos(np.pi / 2 * np.minimum(x, 1)), 0) * np.sqrt(300 / np.maximum(f, 20))
        # Low tones reach both ears alike, high ones do not.
        same = np.sqrt(0.12 + 0.5 / (1 + (mid / 500) ** 2))
        own = np.sqrt(1 - same ** 2)
        for ear in (0, 1):
            swell = 10 ** ((0.6 * both + 1.0 * slow(n, rng, 2.5) + 0.5 * slow(n, rng, 14, 0.1)) / 20)
            ears[ear] += np.fft.irfft(band * (same * grains[2] + own * grains[ear]), n) * swell
    return ears


def echo(ears, rng, first, tail, size=1):
    """The wall of the house, the floor and the underside of the roof give back a little; the garden answers with a breath."""
    n = ears.shape[1]
    length = round(0.45 * FS)
    t = np.arange(length) / FS
    out = np.empty_like(ears)
    low = lambda x, cut: signal.lfilter(*signal.butter(1, cut, fs=FS), x)
    cross = np.fft.rfft(ears)
    for ear in (0, 1):
        ir = np.zeros(length)
        for late in np.sort(rng.uniform(0.0025, 0.03, 14)) * size:
            blur = rng.normal(size=60) * np.exp(-np.arange(60) / rng.uniform(6, 18))
            k = round(late * FS)
            ir[k:k + 60] += first * blur / np.sqrt((blur ** 2).sum()) * np.exp(-late / 0.018) / 2.2
        ir = low(ir, 5200)
        far = low(rng.normal(size=length) * np.exp(-t / 0.075) * (1 - np.exp(-t / 0.012)), 2600)
        ir += tail * far / np.sqrt((far ** 2).sum())
        ir[0] += 1
        spec = np.fft.rfft(ir, n)
        wet = spec - 1
        out[ear] = np.fft.irfft(cross[ear] + 0.8 * wet * cross[ear] + 0.45 * wet * cross[1 - ear], n)
    return out


def loudness(ears):
    """What an ear makes of it (ITU-R BS.1770), in LUFS. On the ring, so without a beginning."""
    f = np.fft.rfftfreq(ears.shape[1], 1 / FS)
    z = np.exp(-1j * TAU * f / FS)
    shelf = np.polyval([1.19839281085285, -2.69169618940638, 1.53512485958697], z) / np.polyval([0.73248077421585, -1.69065929318241, 1], z)
    floor = np.polyval([1, -2, 1], z) / np.polyval([0.99007225036621, -1.99004745483398, 1], z)
    power = np.abs(np.fft.rfft(ears) * shelf * floor) ** 2
    return -0.691 + 10 * np.log10(2 * power.sum() / ears.shape[1] ** 2 + 1e-30)


def octaves(ears):
    f = np.fft.rfftfreq(ears.shape[1], 1 / FS)
    power = (np.abs(np.fft.rfft(ears)) ** 2).sum(0)
    mids = 1000 * 2.0 ** np.arange(-4, 5)
    return mids, np.array([10 * np.log10(power[(f >= m / 2 ** 0.5) & (f < m * 2 ** 0.5)].sum() + 1e-30) for m in mids])


def shape(ears, wanted):
    """Leans the whole mixture gently towards the course of real rain. Broad strokes only: whole octaves."""
    n = ears.shape[1]
    f = np.fft.rfftfreq(n, 1 / FS)
    spec = np.fft.rfft(ears)
    edge = 1 / (1 + (55 / np.maximum(f, 1)) ** 6) / (1 + (f / 15200) ** 24)
    total = np.zeros(9)
    for _ in range(4):
        mids, have = octaves(np.fft.irfft(spec * edge, n))
        lean = np.asarray(wanted) - (have - have[4])
        total += lean
        spec = spec * 10 ** (np.interp(np.log2(np.maximum(f, 1)), np.log2(mids), lean) / 20)
    print('  leaned by', ' '.join(f'{v:+.1f}' for v in total - total[4]), 'dB')
    return np.fft.irfft(spec * edge, n)


# ------------------------------------------------------------ the loops

def make(name):
    plan = LAYERS[name]
    seed = np.random.SeedSequence(plan['seed'])
    level = plan['level']
    mix = 0
    stems = {}
    for kind, child in zip(level, seed.spawn(len(level))):
        rng = np.random.default_rng(child)
        if kind == 'wash':
            ears = wash(plan['seconds'], rng)
        elif kind == 'eave':
            ears = eave(plan['seconds'], rng, **plan['eave'])
        else:
            ears = falling(kind, plan['seconds'], rng, plan['drops'][kind], plan['mm'])
        ears = ears * 10 ** ((level[kind] - loudness(ears)) / 20)
        stems[kind] = ears
        mix = mix + ears
    mix = shape(mix, plan['octaves'])
    mix *= 10 ** ((-24 - loudness(mix)) / 20)
    # The very loudest hits are rounded off, long before anything could clip.
    top = 0.3
    mix = np.where(np.abs(mix) > top * 0.6, np.sign(mix) * top * (0.6 + 0.4 * np.tanh((np.abs(mix) / top - 0.6) / 0.4)), mix)
    return mix, stems


def save(ears, path):
    lead = round(LEAD * FS)
    long = np.concatenate([ears[:, -lead:], ears, ears[:, :lead]], axis=1)
    wavfile.write(path + '.wav', FS, long.T.astype(np.float32))
    # Nothing in this rain is higher than 15 kHz. At 32 kHz the bits go where they are heard, and the high tones get no holes.
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path + '.wav', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-ar', '32000', '-abr', '1', '-b:a', '136k', '-cutoff', '14800', '-compression_level', '2', '-write_xing', '0', '-id3v2_version', '0', path + '.mp3'], check=True)
    os.remove(path + '.wav')


if __name__ == '__main__':
    args = sys.argv[1:]
    here = os.path.dirname(os.path.abspath(__file__))
    out = args.pop(0) if args and args[0] not in LAYERS else os.path.join(here, '../../public/rain')
    os.makedirs(out, exist_ok=True)
    for name in args or LAYERS:
        print(name)
        ears, _ = make(name)
        save(ears, os.path.join(out, name))
        print(f'  {LAYERS[name]["seconds"]} s, top {np.abs(ears).max():.2f}, {os.path.getsize(os.path.join(out, name + ".mp3")) / 1024:.0f} kB')
