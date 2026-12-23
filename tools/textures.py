"""Paints the small repeating pictures: ground relief, leaves, foam. python3 tools/textures.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from noise import *

n = 1024; g = (np.arange(n) + .5) / n; X, Y = np.meshgrid(g, g); rng = np.random.RandomState(3)
nz = lambda f, seed, o=4, **k: fbm(X * f, Y * f, o, seed, wrap=f, **k)
def worley(f, seed, jit=.9):
    r = np.random.RandomState(seed).rand(f, f, 2) * jit + (1 - jit) / 2; x, y = X * f, Y * f; i, j = np.floor(x).astype(int), np.floor(y).astype(int); a = np.full(X.shape, 9.); b = a.copy()
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1): q = r[(j + dj) % f, (i + di) % f]; d = np.hypot(i + di + q[..., 0] - x, j + dj + q[..., 1] - y); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return a, b
nm = lambda a: (a - a.min()) / (a.max() - a.min())
# relief: R rock, G sand and shell, B leaf litter and moss, A left out. Heights 0..1
wx, wy = X + .02 * nz(5, 1), Y + .02 * nz(5, 2)
a1, b1 = worley(9, 5); a2, b2 = worley(26, 6)
rock = nm(.55 * nz(5, 10, 7, gain=.56) + .14 * ss(0, .09, b1 - a1) + .07 * ss(0, .1, b2 - a2) + .42 * (1 - np.abs(nz(9, 12, 5))) - .25 * ss(.78, .93, 1 - np.abs(nz(4, 14, 5))))
a3, b3 = worley(60, 7); rip = np.sin((Y * 14 + .55 * nz(3, 20, 3)) * 2 * np.pi); sand = nm(.36 * (rip * .5 + .5) ** 1.4 + .42 * nz(60, 21, 3) + .3 * nz(6, 22, 3) + .8 * ss(.17, .08, a3) * (rng.rand(n, n) * .2 + .8) * (nz(7, 23, 2) > .16))
leaf = np.zeros((n, n), np.float32)
im = Image.new('L', (n * 2, n * 2), 60); d = ImageDraw.Draw(im)
for k in range(5200):
    x, y, a, l, w, v = rng.rand() * n * 2, rng.rand() * n * 2, rng.rand() * 6.3, rng.uniform(16, 46), rng.uniform(.26, .5), int(60 + 170 * (k / 5200) + rng.uniform(-25, 25)); t = np.linspace(0, np.pi, 9); px = np.concatenate([np.cos(t), np.cos(t[::-1])]) * l / 2; py = np.concatenate([np.sin(t) ** 1.3, -np.sin(t) ** 1.3]) * l * w / 2
    P = np.stack([px * np.cos(a) - py * np.sin(a), px * np.sin(a) + py * np.cos(a)], 1)
    for ox in (-2 * n, 0, 2 * n):
        for oy in (-2 * n, 0, 2 * n):
            if -60 < x + ox < 2 * n + 60 and -60 < y + oy < 2 * n + 60: Q = P + [x + ox, y + oy]; d.polygon([tuple(q) for q in Q], fill=v); d.line([tuple(Q[0]), tuple(Q[8])], fill=max(0, v - 30), width=1)
leaf = nm(np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) + 40 * nz(40, 30, 3))
Image.fromarray((np.stack([rock, sand, leaf], -1) * 255).astype(np.uint8)).save('assets/relief.webp', quality=88, method=6)
# foam: R coarse lace, G fine bubbles, B soft noise
fa, fb = worley(11, 40); ga, gb = worley(29, 41); ha, hb = worley(70, 42); warp = nz(6, 43)
lace = ss(.30, .02, fb - fa) * .6 + ss(.3, .02, gb - ga) * .55; fine = ss(.45, .0, hb - ha) * .7 + ss(.5, .1, ha) * .35
Image.fromarray((np.clip(np.stack([nm(gaussian_filter(lace, .8, mode='wrap') + .3 * warp), fine, nm(nz(6, 44, 6))], -1), 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save('assets/foam.webp', quality=88, method=6)

# leaves: four sheets in one picture. broadleaf spray, second spray, palm frond, fern. Stored as light and dark in RGB with alpha
S = 1024; atlas = Image.new('RGBA', (S * 2, S * 2), (46, 66, 24, 0))
def blade(dr, x, y, a, l, w, c, vein=True):
    t = np.linspace(0, 1, 11); wid = np.sin(np.pi * t ** .8) ** .9 * w * l; X0 = np.stack([t * l, wid], 1); X1 = np.stack([t[::-1] * l, -wid[::-1]], 1); R = np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]); U = X0 @ R + [x, y]; V = X1 @ R + [x, y]
    dr.polygon([tuple(p) for p in np.concatenate([U, V])], fill=c + (255,)); half = tuple(int(q * .80) for q in c); M = np.stack([t * l, 0 * t], 1) @ R + [x, y]; dr.polygon([tuple(p) for p in np.concatenate([U, M[::-1]])], fill=half + (255,))
    if vein: dr.line([tuple(M[0]), tuple(M[-1])], fill=tuple(min(255, int(q * 1.28)) for q in c) + (255,), width=max(1, int(l * .018)))
def col(v, warm=0): return (int(min(255, (74 + 40 * warm) * v)), int(min(255, 108 * v)), int(min(255, 34 * v)))
def spray(seed, size, w, twigs):
    r = np.random.RandomState(seed); im = Image.new('RGBA', (S, S), (46, 66, 24, 0)); d = ImageDraw.Draw(im)
    for q in range(twigs):
        a = r.uniform(0, 6.283); L = r.uniform(.24, .43) * S; cx, cy = S / 2 + r.normal(0, S * .05), S / 2 + r.normal(0, S * .05); bend = r.uniform(-.8, .8); pts = [(cx + np.cos(a + bend * t) * L * t, cy + np.sin(a + bend * t) * L * t) for t in np.linspace(0, 1, 12)]; d.line(pts, fill=(70, 56, 34, 255), width=5); v = .55 + .75 * q / twigs
        for k in range(1, 12):
            for sd in (-1, 1): aa = a + bend * k / 11 + sd * r.uniform(.45, 1.15); blade(d, *pts[k], aa, size * r.uniform(.7, 1.15), w, col(v * r.uniform(.82, 1.18), r.rand() ** 3))
        blade(d, *pts[-1], a + bend, size, w, col(v * 1.1))
    return im
atlas.paste(spray(1, 104, .24, 30), (0, 0)); atlas.paste(spray(2, 74, .34, 40), (S, 0))
im = Image.new('RGBA', (S, S), (46, 66, 24, 0)); d = ImageDraw.Draw(im); r = np.random.RandomState(8)       # frond: runs up the sheet
for sd in (-1, 1):
    for k in range(92):
        t = .04 + .84 * k / 92; y = S * (1 - t); l = S * .47 * np.sin(np.pi * np.clip(t * .98 + .10, 0, 1)) ** .7; a = -np.pi / 2 + sd * (1.22 - .75 * t + r.uniform(-.05, .05)); blade(d, S / 2, y, a, l * r.uniform(.9, 1.04), .030, col(r.uniform(.8, 1.25), .5 * r.rand() + .3 * (r.rand() < .12)))
d.polygon([(S / 2 - 11, S), (S / 2 + 11, S), (S / 2 + 2, 110), (S / 2 - 2, 110)], fill=(150, 142, 70, 255)); atlas.paste(im, (0, S))
im = Image.new('RGBA', (S, S), (46, 66, 24, 0)); d = ImageDraw.Draw(im)                                        # undergrowth: broad and strap leaves rising from the foot of the sheet
for q in range(44):
    a = -np.pi / 2 + np.clip(r.normal(0, .5), -1.1, 1.1); L = S * r.uniform(.45, .93) * (1 - .25 * abs(a + np.pi / 2)); blade(d, S / 2 + r.normal(0, 60), S * .995, a, L, r.choice([.035, .05, .085]), col(.55 + .7 * q / 44 * r.uniform(.8, 1.2), .3 * r.rand()))
atlas.paste(im, (S, S)); atlas = atlas.resize((S, S), Image.LANCZOS); atlas.save('assets/leaves.webp', quality=86, alpha_quality=95, method=6, exact=True)
