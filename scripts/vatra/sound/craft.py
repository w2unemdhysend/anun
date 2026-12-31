"""The tools for cutting sounds: reading, finding takes, cleaning, filters, loudness. Only numpy, scipy and ffmpeg. Used by build.py."""
import os
import subprocess

import numpy as np
from scipy import signal

SR = 44100
RAW = os.environ.get("VATRA_SOUND_RAW", "G:/ANUN-assets/phase4/sound")
# Recordings that came later lie in a folder of their own. fetch.py brings all of them into the first one.
MORE = os.environ.get("VATRA_SOUND_MORE", "G:/ANUN-assets/phase6/sound")


def db(v):
    return 20 * np.log10(np.maximum(1e-9, v))


def amp(d):
    return 10 ** (d / 20)


_kept = {}


def load(key):
    """A raw recording as one channel. The louder of two channels is taken: a mean of both can cancel out."""
    if key in _kept:
        return _kept[key]
    wave = f"{RAW}/wave/{key}.npy"
    if not os.path.exists(wave):
        path = next(p for p in (f"{r}/raw/{key}{e}" for r in (RAW, MORE) for e in (".flac", ".ogg", ".wav")) if os.path.exists(p))
        said = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0", path], capture_output=True, text=True, check=True).stdout
        ch = int(said.strip().split(",")[0])
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).reshape(-1, ch)
        x = x[:, int(np.argmax((x**2).sum(0)))]
        os.makedirs(os.path.dirname(wave), exist_ok=True)
        np.save(wave, x - x.mean())
    _kept[key] = np.load(wave).astype(np.float64)
    return _kept[key]


def envelope(x, ms=8):
    n = max(1, int(SR * ms / 1000))
    return np.sqrt(np.maximum(0, signal.fftconvolve(x**2, np.ones(n) / n, mode="same")))


def events(x, gap=0.22, lift=0.18, long=4.0, down=42, hp=60):
    """Where something begins and where it has died away, in seconds: [(start, end, loudest)]."""
    e = envelope(highpass(x, hp))
    floor = np.percentile(e, 20)
    top = np.percentile(e, 99.5)
    line = floor + lift * (top - floor)
    over = np.flatnonzero(e > line)
    out = []
    if not len(over):
        return out
    cuts = np.flatnonzero(np.diff(over) > gap * SR)
    for a, b in zip(np.r_[over[0], over[cuts + 1]], np.r_[over[cuts], over[-1]]):
        peak = e[a : b + 1].max()
        # Back to where it rises out of the floor.
        i = a
        while i > 0 and a - i < 0.04 * SR and e[i] > floor + 0.03 * (peak - floor):
            i -= 1
        quiet = max(floor * 1.25, peak * amp(-down))
        j = b
        run = 0
        while j < len(e) - 1 and j - a < long * SR:
            run = run + 1 if e[j] < quiet else 0
            if run > 0.03 * SR:
                break
            j += 1
        out.append((max(0, i / SR - 0.004), j / SR, peak))
    # An end never reaches into the next beginning.
    return [(s, min(t, out[k + 1][0]) if k + 1 < len(out) else t, p) for k, (s, t, p) in enumerate(out)]


def _sos(x, sos):
    return signal.sosfilt(sos, x)


def highpass(x, f, order=2):
    return _sos(x, signal.butter(order, f, "highpass", fs=SR, output="sos")) if f else x


def lowpass(x, f, order=2):
    return _sos(x, signal.butter(order, min(f, SR * 0.49), "lowpass", fs=SR, output="sos")) if f else x


def band(x, f, gain, q=0.8):
    """A bell: `gain` dB around f."""
    a = amp(gain / 2)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    b = np.array([1 + al * a, -2 * np.cos(w), 1 - al * a])
    d = np.array([1 + al / a, -2 * np.cos(w), 1 - al / a])
    return signal.lfilter(b / d[0], d / d[0], x)


def pitch(x, rate):
    """Faster and higher, or slower and lower, like a tape."""
    if abs(rate - 1) < 1e-3:
        return x
    n = int(len(x) / rate)
    if rate > 1:
        x = signal.sosfiltfilt(signal.butter(6, min(0.98, 0.92 / rate), output="sos"), x)
    return np.interp(np.arange(n) * rate, np.arange(len(x)), x)


def denoise(x, much=1.0, floor=0.08, noise=None):
    """Takes away what hisses all the time: every band is let down where it is no louder than its quiet moments."""
    n = 1024
    f, t, z = signal.stft(x, SR, nperseg=n, noverlap=n * 3 // 4)
    m = np.abs(z)
    ref = np.abs(signal.stft(noise, SR, nperseg=n, noverlap=n * 3 // 4)[2]) if noise is not None else m
    level = np.percentile(ref, 50 if noise is not None else 22, axis=1, keepdims=True) * (1.6 + 1.2 * much)
    g = np.clip(1 - (level / np.maximum(m, 1e-9)) ** 2, 0, 1)
    # Neighbours in time and pitch are asked too, or it would gurgle.
    g = signal.fftconvolve(g, np.outer(np.hanning(7)[1:-1], np.hanning(7)[1:-1]) / (np.hanning(7).sum() ** 2), mode="same")
    g = floor + (1 - floor) * np.clip(g * 1.15, 0, 1)
    y = signal.istft(z * g, SR, nperseg=n, noverlap=n * 3 // 4)[1]
    y = y[: len(x)]
    return np.pad(y, (0, len(x) - len(y)))


def fade(x, head=0.002, tail=0.04):
    x = x.copy()
    a, b = min(len(x) // 2, int(head * SR)), min(len(x) * 2 // 3, int(tail * SR))
    if a:
        x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b:
        x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def loud(x, ms=60):
    """dB RMS of the loudest `ms`: the same measure as `level` in src/games/vatra/audio/kit.ts."""
    return float(db(envelope(np.pad(x, 2048), ms).max()))


def lufs(x):
    """BS.1770, without gates: for something short. A whole mix is measured with ffmpeg."""
    b, a = signal.butter(1, 1500, "highpass", fs=SR)
    k = signal.sosfilt(signal.butter(2, 38, "highpass", fs=SR, output="sos"), x)
    k = k + 0.585 * signal.lfilter(b, a, k)
    return float(-0.691 + 10 * np.log10(np.mean(k**2) + 1e-12))


def limit(x, top):
    """Rounds off what stands higher than `top` dB, over a few milliseconds."""
    t = amp(top)
    if np.abs(x).max() <= t:
        return x
    n = int(0.004 * SR)
    need = np.minimum(1, t / np.maximum(np.abs(x), 1e-9))
    held = -signal.convolve(np.pad(-need, n, mode="edge"), [1], mode="same")
    g = np.lib.stride_tricks.sliding_window_view(held, 2 * n + 1).min(axis=1)
    w = np.hanning(2 * n + 1)
    g = np.convolve(np.pad(g, n, mode="edge"), w / w.sum(), mode="valid")
    return x * np.minimum(g, 1)


def centroid(x):
    s = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return float((s * f).sum() / max(1e-12, s.sum()))
