"""Vectorised gradient noise shared by the world tools."""
import numpy as np

_r = np.random.RandomState(11)
_P = np.concatenate([_r.permutation(256)] * 3).astype(np.int32)
_A = _r.rand(256) * 2 * np.pi
_GX, _GY = np.cos(_A).astype(np.float32), np.sin(_A).astype(np.float32)


def noise(x, y, seed=0, wrap=None):
    """2D Perlin noise, roughly -1..1. wrap: repeat after this many cells."""
    x = np.asarray(x, np.float32); y = np.asarray(y, np.float32)
    xi = np.floor(x).astype(np.int32); yi = np.floor(y).astype(np.int32)
    fx, fy = x - xi, y - yi
    def g(i, j):
        a, b = xi + i, yi + j
        if wrap: a, b = a % wrap, b % wrap
        k = _P[_P[(a + seed * 37) & 255] + ((b + seed * 91) & 255)]
        return _GX[k] * (fx - i) + _GY[k] * (fy - j)
    u = fx ** 3 * (fx * (fx * 6 - 15) + 10); v = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    a, b, c, d = g(0, 0), g(1, 0), g(0, 1), g(1, 1)
    return (a + u * (b - a) + v * (c - a + u * (a - b - c + d))) * 1.5


def fbm(x, y, octaves=4, seed=0, gain=.5, wrap=None):
    s, a, t = 0, 1, 0
    for o in range(octaves):
        s = s + a * noise(x * 2 ** o, y * 2 ** o, seed + o * 5, wrap and wrap * 2 ** o); t += a; a *= gain
    return s / t


def ridged(x, y, octaves=4, seed=0):
    s, a, t = 0, 1, 0
    for o in range(octaves):
        s = s + a * (1 - np.abs(noise(x * 2 ** o, y * 2 ** o, seed + o * 5))); t += a; a *= .5
    return s / t


def ss(a, b, x):
    t = np.clip((np.asarray(x) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    return a + (b - a) * k


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def smax(a, b, k):
    return -smin(-a, -b, k)


def cells(x, y, seed=0):
    """Nearest and second nearest feature point: distances, and a random number for the nearest."""
    xi = np.floor(x).astype(np.int32); yi = np.floor(y).astype(np.int32)
    f1 = np.full(np.shape(x), 9., np.float32); f2 = f1.copy(); idn = np.zeros(np.shape(x), np.float32)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            k = _P[_P[(xi + i + seed * 37) & 255] + ((yi + j + seed * 91) & 255)]
            d = np.hypot(xi + i + .15 + .7 * _P[k] / 255. - x, yi + j + .15 + .7 * _P[k + 77] / 255. - y).astype(np.float32)
            near = d < f1; f2 = np.where(near, f1, np.minimum(f2, d)); f1 = np.where(near, d, f1); idn = np.where(near, _P[k + 151] / 255., idn)
    return f1, f2, idn
