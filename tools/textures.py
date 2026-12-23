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

# leaves: eight sheets in one picture, four across. Top: broadleaf twig, small-leaf twig, long-leaf twig, flowering twig.
# Bottom: palm frond, fern frond, undergrowth, hanging vine. Every leaf is drawn with a lit and a shaded half, ribs, and shade from the leaves above it
S = 1024; atlas = Image.new('RGBA', (S * 4, S * 2), (40, 58, 22, 0))
class Sheet: # paints back to front, darkening what is already there around each new leaf
    def __init__(s): s.rgb = np.zeros((S, S, 3), np.float32) + np.array([40, 58, 22], np.float32); s.a = np.zeros((S, S), np.float32)
    def shape(s, poly, pad=10):
        P = np.asarray(poly); x0, y0 = np.maximum(np.floor(P.min(0)).astype(int) - pad, 0); x1, y1 = np.minimum(np.ceil(P.max(0)).astype(int) + pad, S)
        if x1 <= x0 or y1 <= y0: return None
        im = Image.new('L', ((x1 - x0) * 2, (y1 - y0) * 2)); ImageDraw.Draw(im).polygon([tuple(q) for q in (P - [x0, y0]) * 2], fill=255); return (slice(y0, y1), slice(x0, x1)), np.asarray(im.resize((x1 - x0, y1 - y0), Image.BOX), np.float32) / 255
    def leaf(s, x, y, a, l, w, c, curl=0., ribs=7, drop=.30):
        t = np.linspace(0, 1, 13); wid = np.sin(np.pi * t ** .78) ** .85 * w * l; cx = t * l; cy = curl * l * t * t; R = np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]); up = np.stack([cx, cy + wid], 1); dn = np.stack([cx, cy - wid], 1); mid = np.stack([cx, cy], 1); g = s.shape(np.concatenate([up, dn[::-1]]) @ R + [x, y])
        if g is None: return
        win, m = g; sh = gaussian_filter(m, max(1.5, l * .05)); s.rgb[win] *= (1 - drop * np.clip(sh, 0, 1))[..., None]
        yy, xx = np.mgrid[win]; u = (xx - x) * np.cos(a) + (yy - y) * np.sin(a); v = -(xx - x) * np.sin(a) + (yy - y) * np.cos(a); f = np.clip(u / l, 0, 1); e = (v - curl * l * f * f) / np.maximum(1., np.interp(f, t, wid))
        shade = np.where(e > 0, .80, 1.06) + .16 * (1 - np.abs(e)) * np.sign(-e) + .10 * f; rib = np.cos((f * ribs - np.abs(e) * 1.1) * 2 * np.pi) ** 8 * .10 * (np.abs(e) < .92); vein = np.exp(-(e * np.interp(f, t, wid) / max(1.1, l * .010)) ** 2) * .28; edge = 1 - .22 * ss(.75, 1., np.abs(e))
        col = np.array(c, np.float32) * ((shade + rib) * edge + vein)[..., None] + np.array([26, 24, 6], np.float32) * vein[..., None]; s.rgb[win] = s.rgb[win] * (1 - m[..., None]) + col * m[..., None]; s.a[win] = np.maximum(s.a[win], m)
    def stem(s, pts, w0, w1, c):
        P = np.asarray(pts, float); d = np.gradient(P, axis=0); n_ = np.stack([-d[:, 1], d[:, 0]], 1); n_ /= np.linalg.norm(n_, axis=1)[:, None] + 1e-6; w = np.linspace(w0, w1, len(P))[:, None]; g = s.shape(np.concatenate([P + n_ * w, (P - n_ * w)[::-1]]))
        if g: win, m = g; s.rgb[win] = s.rgb[win] * (1 - m[..., None]) + np.array(c, np.float32) * m[..., None]; s.a[win] = np.maximum(s.a[win], m)
    def image(s): # colour bleeds outward so small copies keep no dark rim
        rgb, w = s.rgb.copy(), s.a[..., None]; out = rgb * w; acc = w.copy()
        for q in (2, 6, 18, 60): b = np.stack([gaussian_filter(rgb[..., k] * s.a, q) for k in range(3)], -1); bw = gaussian_filter(s.a, q)[..., None]; k = (1 - acc); out += k * b; acc += k * bw
        rgb = np.where(w > .5, rgb, out / np.maximum(acc, 1e-4)); return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), s.a * 255]).astype(np.uint8), 'RGBA')
def green(r, v, warm=0.): h = r.normal(0, .06); return (np.clip((66 + 46 * warm + 60 * h) * v, 0, 255), np.clip((104 - 30 * h) * v, 0, 255), np.clip((36 + 24 * max(0, -h) - 8 * warm) * v, 0, 255))
def twigs(seed, n, reach, l, w, step, droop=0., bloom=0, spread=1.):
    r = np.random.RandomState(seed); s = Sheet()
    for q in range(n):
        f = q / (n - 1); a = q * 2.39996 + r.normal(0, .25); L = reach * S * (1.06 - .42 * f) * r.uniform(.8, 1.1); b = r.uniform(-.7, .7); o = np.array([S / 2, S / 2]) + r.normal(0, S * .035, 2); T_ = np.linspace(0, 1, 14); pts = [o + L * t * np.array([np.cos(a + b * t), np.sin(a + b * t)]) for t in T_]; s.stem(pts, 5, 2, (74, 60, 40)); lay = .58 + .50 * f
        k = 0.12
        while k < 1.:
            p = o + L * k * np.array([np.cos(a + b * k), np.sin(a + b * k)])
            for sd in (-1, 1): s.leaf(*p, a + b * k * 1.6 + sd * r.uniform(.5, 1.25) * spread, l * r.uniform(.7, 1.15) * (1.1 - .35 * k), w * r.uniform(.85, 1.15), green(r, lay * r.uniform(.84, 1.16) * (.88 + .22 * k), r.rand() ** 4), r.uniform(-.18, .18))
            k += step * r.uniform(.8, 1.2) / L * S
        s.leaf(*pts[-1], a + b * 1.6, l, w, green(r, lay * 1.15, .2))
        if bloom and q > n * .25:
            for _ in range(bloom):
                c = pts[r.randint(6, 14)] + r.normal(0, 26, 2); tone = r.uniform(.86, 1.1); base = r.rand() * 6.28
                for j in range(5): s.leaf(*c, base + j * 1.2566, 25 * r.uniform(.9, 1.1), .36, (238 * tone, 118 * tone, 112 * tone), ribs=2, drop=.12)
    return s.image()
def frond(seed, pairs, tip, wide, thin, fall, sub=0):
    r = np.random.RandomState(seed); s = Sheet(); s.stem([(S / 2, S), (S / 2, S * .5), (S / 2, S * (1 - tip))], 9, 2, (138, 130, 70))
    for k in range(pairs):
        t = .03 + (tip - .05) * k / pairs; prof = np.sin(np.pi * np.clip(t / tip * .93 + .09, 0, 1)) ** .62; y = S * (1 - t)
        for sd in (-1, 1):
            l = S * wide * prof * r.uniform(.9, 1.05); a = -np.pi / 2 + sd * (fall - .62 * t + r.uniform(-.05, .05)); c = green(r, r.uniform(.80, 1.18), .35 * r.rand() + .5 * (r.rand() < .06))
            if not sub: s.leaf(S / 2, y, a, l, thin, c, sd * r.uniform(-.02, .12), ribs=0, drop=.22)
            else:
                e = np.array([np.cos(a), np.sin(a)]); s.stem([(S / 2, y), np.array([S / 2, y]) + e * l * .95], 2.4, 1, (104, 120, 52))
                for j in range(1, sub):
                    u = j / sub; q = np.array([S / 2, y]) + e * l * u
                    for g in (-1, 1): s.leaf(*q, a + g * 1.15, S * .032 * (1.12 - .8 * u) * (.5 + .6 * prof), .27, c, ribs=0, drop=.12)
    return s.image()
def tuft(seed):
    r = np.random.RandomState(seed); s = Sheet()
    for q in range(38):
        a = -np.pi / 2 + np.clip(r.normal(0, .52), -1.2, 1.2); L = S * r.uniform(.45, .88) * (1 - .28 * abs(a + np.pi / 2)); s.leaf(S / 2 + r.normal(0, 60), S * .995, a, L, r.choice([.032, .05, .10, .12]), green(r, .60 + .55 * q / 38 * r.uniform(.85, 1.15), .3 * r.rand()), r.uniform(-.16, .16), ribs=11, drop=.4)
    return s.image()
def vine(seed):
    r = np.random.RandomState(seed); s = Sheet()
    for q in range(26):
        x = S * (.5 + .40 * r.uniform(-1, 1)); L = S * r.uniform(.35, .97) * (1 - .6 * abs(x / S - .5)); w = r.uniform(8, 26); f = r.uniform(4, 9); pts = [(x + np.sin(t * f + q) * w, L * t) for t in np.linspace(0, 1, 24)]; s.stem(pts, 3, 1.4, (66, 62, 34)); v = .55 + .5 * q / 26
        for k in np.arange(0, 1, 15 / L * 1.5):
            for sd in (-1, 1): s.leaf(x + np.sin(k * f + q) * w, L * k, np.pi / 2 + sd * r.uniform(.4, 1.3), r.uniform(30, 52) * (1.1 - .45 * k), .33, green(r, v * r.uniform(.84, 1.16), r.rand() ** 4), ribs=4, drop=.26)
    return s.image()
from concurrent.futures import ProcessPoolExecutor
jobs = [(twigs, 1, 30, .47, 92, .235, .052), (twigs, 2, 46, .47, 50, .31, .030), (twigs, 3, 34, .43, 118, .135, .034), (twigs, 4, 34, .46, 72, .26, .044, 0., 3), (frond, 8, 74, .97, .49, .034, 1.28), (frond, 9, 34, .97, .43, .1, 1.36, 15), (tuft, 5), (vine, 6)]
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex: sheets = [f.result() for f in [ex.submit(j[0], *j[1:]) for j in jobs]]
    for k, im in enumerate(sheets): atlas.paste(im, (k % 4 * S, k // 4 * S))
    atlas.resize((S * 2, S), Image.LANCZOS).save('assets/leaves.webp', quality=84, alpha_quality=92, method=6, exact=True)
