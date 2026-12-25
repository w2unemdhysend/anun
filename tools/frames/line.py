"""Lines for the recipes that are drawn and not modelled; the same ones as in kit.py, which only Blender can load."""
import numpy as np


def spline(points, n=64):
    """A smooth line through the given points, n points evenly along its length."""
    from scipy.interpolate import CubicSpline

    p = np.asarray(points, dtype=float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** 0.5)]
    q = CubicSpline(d, p)(np.linspace(0, d[-1], n * 6)) if len(p) > 2 else p[0] + (p[-1] - p[0]) * np.linspace(0, 1, n * 6)[:, None]
    e = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    at = np.linspace(0, e[-1], n)
    return np.stack([np.interp(at, e, q[:, k]) for k in range(q.shape[1])], 1)


def turned(p, a):
    """Turns flat points around the origin, in degrees."""
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    p = np.asarray(p, dtype=float)
    return np.stack([p[..., 0] * c - p[..., 1] * s, p[..., 0] * s + p[..., 1] * c], -1)
