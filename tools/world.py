"""Builds everything the page loads about the place: land, rock, settled water, ground cover and where every plant stands.
   python3 tools/world.py [scratch folder]      (needs numpy, scipy, scikit-image, fast-simplification, pillow, gcc)"""
import re, sys, os, json, pickle, base64, zlib, ctypes, subprocess
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, binary_closing, binary_dilation, gaussian_filter, distance_transform_edt, map_coordinates, maximum_filter, grey_closing
from skimage.morphology import reconstruction
from noise import *
import land, rocks

TMP = sys.argv[1]; S, N, FAR, FN = land.SIZE, land.N, land.FAR, land.FN; dx = S / N
kp = TMP + '/kit.pkl'; kit = rocks.build(pickle.load(open(kp, 'rb')) if os.path.exists(kp) else {}); pickle.dump(kit, open(kp, 'wb')); rocks.pack(kit, 'src/rocks.js')
X, Z = land.grid(S, N); G, m = land.ground(X, Z); rx = land.river_x
# the plug of gravel in the spring's notch. The page needs to know how the ground lies once it is gone
_tx, _tz = land.GATE[0] - land.POOL[0], land.GATE[1] - land.POOL[1]; _l = np.hypot(_tx, _tz); _tx /= _l; _tz /= _l; _s = (X - land.GATE[0]) * _tx + (Z - land.GATE[1]) * _tz; _q = np.abs((X - land.GATE[0]) * _tz - (Z - land.GATE[1]) * _tx)
plug = np.where((_q < 4) & (np.abs(_s) < 6), 34.40 - .95 * np.maximum(0, np.abs(_s) - .7) + .12 * noise(X / 1.1, Z / 1.1, 71), -99); _j, _i = np.where(plug > G + .02); j0_, j1_, i0_, i1_ = _j.min(), _j.max() + 1, _i.min(), _i.max() + 1
spring = {'x': land.POOL[0], 'z': land.POOL[1], 'gate': list(land.GATE), 'dir': [round(float(_tx), 4), round(float(_tz), 4)], 'level': land.POOL[4], 'box': [int(i0_), int(j0_), int(i1_ - i0_), int(j1_ - j0_)], 'open': [round(float(v), 2) for v in G[j0_:j1_, i0_:i1_].ravel()]}
G = np.maximum(G, plug).astype(np.float32); m['travertine'] *= ~(plug > -90) | (m['gully'] > .1) | (np.abs(_s) > 5)
def at(A, x, z): q = map_coordinates(A, [np.atleast_1d(np.asarray(z, np.float64) + S / 2) / dx - .5, np.atleast_1d(np.asarray(x, np.float64) + S / 2) / dx - .5], order=1, mode='nearest'); return q if np.ndim(x) else float(q[0])
rng = np.random.RandomState(9)

# ---- where the rock stands: kind, x, y, z, turn, scale, stretch upward
P = [('fall', 0, 0, 0, 0, 1, 1)]
def put(k, x, z, yaw, s=1., sy=1., y=None, sink=1.5):
    if y is None:                                               # stand it on the lowest ground under it, so no foot hangs in the air
        L, W = (39, 11) if k == 'wall' else (24, 9) if k == 'crag' else (14, 14); a, b = np.meshgrid(np.linspace(-L, L, 9) * s, np.linspace(-W, W, 5) * s); a, b = a.ravel(), b.ravel(); y = float(np.percentile(at(G, x + a * np.cos(yaw) + b * np.sin(yaw), z - a * np.sin(yaw) + b * np.cos(yaw)), 12)) - sink * .5
    P.append((k, x, y, z, yaw, s, sy))
# the lagoon and the way out to sea
for a in [('stout', -98, 128, .4, 1.0, 1.15), ('needle', -60, 153, 1.2, .95, 1.0), ('stack', -76, 104, 2.0, 1.0, 1.1), ('twin', 112, 152, 2.6, 1.05, 1.1), ('stack', 84, 118, .6, .9, .9), ('arch', -141, 196, -.55, 1.15, 1.1),
          ('needle', 158, 208, 2.2, 1.15, 1.2), ('stack', 60, 226, 4., 1.25, 1.2), ('stout', -56, 224, 3.3, .72, .95), ('stack', -24, 212, 1.1, .8, .8)]: put(a[0], a[1], a[2], a[3], a[4], a[5], y=0.)
# headlands
for a in [('wall', -168, 118, 1.1, 1, 1.0), ('stout', -186, 158, 2.2, 1.1, 1.05), ('wall', 186, 96, -1.15, 1, .95), ('needle', 205, 140, .3, 1.2, 1.1), ('crag', -140, 72, .75, 1, .9), ('crag', 150, 58, -.7, 1, .9)]: put(*a, sink=6 if a[0] in ('wall', 'crag') else 3)
# the valley walls, both sides, face to face across the terraces. Pieces face +z, so they are turned toward the river
for i, z in enumerate(np.linspace(-158, 22, 5)):
    for sd in (-1, 1):
        half = 80 + 17 * float(noise(z / 85, 9., 29)) + rng.uniform(-5, 8) + 14 * (z > -10); put('wall' if (i + (sd > 0)) % 2 else 'crag', sd * half + rx(z) * .4, z + rng.uniform(-8, 8), -sd * np.pi / 2 + rng.uniform(-.22, .22), rng.uniform(.92, 1.12), rng.uniform(.8, 1.12), sink=5)
        put('wall', sd * (half + 52), z + 16 + rng.uniform(-8, 8), -sd * np.pi / 2 + rng.uniform(-.3, .3), rng.uniform(1, 1.25), rng.uniform(.95, 1.3), sink=9)
        if i % 2: put(('stout', 'needle', 'twin')[(i + (sd > 0)) % 3], sd * (half + 78), z - 12, rng.uniform(0, 6), rng.uniform(1, 1.3), 1.15, sink=12)
for sd in (-1, 1): put('wall', sd * 92 - 4, -196, -sd * .35, 1.1, 1.05, sink=8); put('stout', sd * 58 - 4, -226, 1 + sd, 1.0, .8, sink=6)
# out at sea, and along the coast either way
for k in range(46):
    for _ in range(60):
        x, z = rng.uniform(-1500, 1500), rng.uniform(225, 1500); c = land.coast(np.float32(x)); ok = z > c + 60 and not (abs(x + 5) < 95 + z * .12) and not (abs(x) < 262 and z < 262) and all(np.hypot(x - p[1], z - p[3]) > 75 for p in P)
        if ok: break
    if ok: s = rng.uniform(.9, 1.5) * (1 + z / 1900); P.append((rng.choice(['needle', 'stout', 'twin', 'stout', 'arch' if k % 9 == 0 else 'needle']), x, 0., z, rng.uniform(0, 6.3), s, s * rng.uniform(.85, 1.35)))
P = [(k, x, y, z, a, s, sy * (s if x * x + z * z < 1e5 else 1)) for k, x, y, z, a, s, sy in P]
# boulders: along the river, under the fall, at the foot of the walls, on the beach
bs = []
def stone(x, z, s, deep=.35):
    if float(at(m['gully'], x, z)) < 1.2 + s or float(at(m['meadow'], x, z)) < 14 + s: return
    if all(np.hypot(x - b[1], z - b[3]) > (s + b[5]) * .8 for b in bs): bs.append((rng.choice(['boulder', 'slab']), x, float(at(G, x, z)) + s * (.35 - deep), z, rng.uniform(0, 6.3), s, s * rng.uniform(.8, 1.15)))
for _ in range(22): a = rng.uniform(-.35, np.pi + .35); r = rng.uniform(13, 20); stone(rx(-171) + np.cos(a) * r * 1.35, -169 + np.sin(a) * r * .9 - 4, rng.uniform(.7, 2.9))
for _ in range(16): stone(rx(-180) + rng.normal(0, 10), -182 + rng.uniform(-2, 3), rng.uniform(.9, 2.6), .1)
for _ in range(110):
    z = rng.uniform(-160, 42); sd = rng.choice([-1, 1]); w = 28 if z < -10 else 9; stone(rx(z) + sd * (w + rng.gamma(2, 2.2)), z, .35 + rng.gamma(1.6, .45))
for _ in range(26): z = rng.uniform(-6, 44); stone(rx(z) + rng.uniform(-6, 6), z, rng.uniform(.35, 1.1), .25)
for _ in range(80): x = rng.uniform(-170, 180); stone(x, land.coast(np.float32(x)) + rng.uniform(-14, 6), .3 + rng.gamma(1.3, .5))
P += bs
# ---- the outer sea: hoops in a winding line to leap and dive through, arches, a field of pillars to weave between, coral heads, caves, a ring of towers
x2, z2 = land.grid(FAR, FN); F, fm = land.ground(x2, z2, False)
def under(x, z):                                               # the ground anywhere, near or far
    x, z = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(z, np.float64))
    a = map_coordinates(G, [(z + S / 2) / dx - .5, (x + S / 2) / dx - .5], order=1, mode='nearest'); b = map_coordinates(F, [(z + FAR / 2) / 4 - .5, (x + FAR / 2) / 4 - .5], order=1, mode='nearest'); q = np.where(np.maximum(np.abs(x), np.abs(z)) < 250, a, b); return q if len(q) > 1 else q[0]
own = np.random.RandomState(31); sea = []                      # its own dice, so the valley stays as it was
TRAIL = [(26, 236), (6, 282), (-24, 322), (-32, 368), (-6, 408), (30, 440), (34, 488), (2, 526), (-34, 562), (-28, 612), (-8, 660)]
for i, (x, z) in enumerate(TRAIL):
    a, b = TRAIL[max(0, i - 1)], TRAIL[min(len(TRAIL) - 1, i + 1)]; s = own.uniform(.88, 1.12); sea.append(('ring', x, own.uniform(-.6, .5), z, np.arctan2(b[0] - a[0], b[1] - a[1]), s, s))
for x, z, a, s in [(118, 402, .5, 1.05), (-86, 588, 1.2, 1.2), (128, 566, -.7, .9), (-128, 300, .2, .8)]: sea.append(('arch', x, 0., z, a, s, s * 1.05))
for i in range(4):
    for j in range(4):
        x, z = -172 + 27 * i + 11 * (j % 2) + own.uniform(-5, 5), 362 + 25 * j + own.uniform(-5, 5); s = own.uniform(.55, 1.15); k = own.choice(['stack', 'stack', 'needle']); s = s * .62 if k == 'needle' else s; sea.append((k, x, 0., z, own.uniform(0, 6.3), s, s * own.uniform(.7, 1.25)))
for i in range(7): a = i / 7 * 6.283 + .45; q = 96 + 9 * (i % 2); s = own.uniform(.72, 1.05); sea.append((('stout', 'twin', 'stout', 'needle', 'stout', 'arch', 'stout')[i], land.HAVEN[0] + q * np.sin(a), 0., land.HAVEN[1] + q * np.cos(a), a + (0 if i != 5 else .0), s, s * own.uniform(.7, 1.1)))
for x, z, a in [(66, 470, .4), (-66, 440, 1.3), (-2, 456, -.5), (92, 520, 2.1), (-60, 520, .9), (10, 575, .1)]: s = own.uniform(.95, 1.3); sea.append(('cave', x, float(under(x, z)) - .6, z, a, s, s))
n = 0
for _ in range(4000):
    lag = n < 22; x, z = (own.uniform(-120, 130), own.uniform(82, 244)) if lag else (own.normal(0, 95), own.uniform(262, 690)); g = float(under(x, z)); s = own.uniform(.55, 1.0) if lag else own.uniform(.7, 1.9)
    if g > -3.2 or 5.2 * s * .8 + g > -.35 or any(np.hypot(x - q[1], z - q[3]) < {'ring': 13, 'arch': 30, 'cave': 25, 'head': 9}.get(q[0], 17) for q in sea) or any(q[0] not in ('boulder', 'slab') and np.hypot(x - q[1], z - q[3]) < 30 * q[5] for q in P): continue
    sea.append(('head', x, g - .3, z, own.uniform(0, 6.3), s, s * own.uniform(.8, 1.15))); n += 1
    if n > 110: break
NEW = len(P); P += sea; print('outer sea', len(sea), 'heads', n)

# ---- what blocks the water and the feet
def world(p, r): k, x, y, z, a, s, sy = r; c, n = np.cos(a), np.sin(a); return np.stack([x + (p[:, 0] * c + p[:, 2] * n) * s, y + p[:, 1] * sy, z + (-p[:, 0] * n + p[:, 2] * c) * s], 1)
def dust(kind, r, per=9):                                      # points spread over a piece's surface, in world space
    p, n, ao, cv, q = kit[kind][0]; w = world(p, r); a, b, c = w[q[:, 0]], w[q[:, 1]], w[q[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; k = np.maximum(1, np.ceil(ar * per)).astype(int); t = np.repeat(np.arange(len(q)), k)
    u, v = rng.rand(2, len(t)); f = u + v > 1; u[f] = 1 - u[f]; v[f] = 1 - v[f]; return a[t] + (b - a)[t] * u[:, None] + (c - a)[t] * v[:, None], t
TALL = ('needle', 'stout', 'twin', 'stack', 'arch', 'wall', 'crag', 'ring'); BED = ('cave', 'head')   # those stand on the sea floor
def foot(r):                                                   # how far what lies below the waterline must be drawn down for the rock to stand on the bed
    if r[0] not in TALL or r[2] > 2: return 1.
    p = kit[r[0]][0][0]; w = world(p, r); low = p[:, 1] < p[:, 1].min() + .9; return max(1., (r[2] + 1.5 - float(under(w[low, 0], w[low, 2]).min())) / (-float(p[:, 1].min()) * r[6]))
FOOT = [foot(r) for r in P]
B = G.copy(); LOW = G.copy()                                   # LOW: only what lies loose, for feet; the big rocks are felt by their true shape
for _n, (r, ft) in enumerate(zip(P, FOOT)):
    k = r[0]
    if _n == NEW: _dice = rng.get_state()                       # the valley's own dice are put back afterwards, so its forest does not move
    if abs(r[1]) > 330 or abs(r[3]) > 330: continue
    w, _ = dust(k, r, 14 if k != 'boulder' else 30); sea = k in BED or k in TALL and r[2] < 2
    i = np.floor((w[:, 0] + S / 2) / dx).astype(int); j = np.floor((w[:, 2] + S / 2) / dx).astype(int); o = (i >= 0) & (j >= 0) & (i < N) & (j < N); i, j, y = i[o], j[o], w[o, 1]
    if not len(i): continue
    top = np.full((N, N), -99., np.float32)
    if sea and ft > 1: w[:, 1] = np.where(w[:, 1] < 0, w[:, 1] * ft, w[:, 1]); y = w[o, 1]
    if sea:   # solid where the rock stands in your way at the water or on the sand. An overhang above leaves room beneath, and what spreads out below is a shelf
        g = np.maximum(G[j, i], -.7); f = np.zeros((N, N), bool); o = (y > g) & (y < g + 1.5); f[j[o], i[o]] = True; f = binary_fill_holes(binary_closing(np.pad(f, 3), iterations=2)[3:-3, 3:-3]); o = y < -.7; np.maximum.at(top, (j[o], i[o]), y[o]); top[f] = 40
    else: np.maximum.at(top, (j, i), y); top = np.where(top < -90, -99, top)
    if not sea: top = np.where(top < -90, grey_closing(top, 3), top)
    B = np.maximum(B, top)
    if k in ('boulder', 'slab'): LOW = np.maximum(LOW, top)
rng.set_state(_dice); river = np.abs(X - rx(Z)) < 8.5; B = np.where(river & (Z < land.FALL_Z + 9) & (B > 60.35), np.minimum(B, np.maximum(G, 60.35)), B)
print('land', G.min(), G.max(), 'rock pieces', len(P))

# ---- let the water settle
subprocess.check_call('gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC tools/flow.c -o %s/flow.so -lm' % TMP, shell=True); lib = ctypes.CDLL(TMP + '/flow.so'); fp = np.ctypeslib.ndpointer(np.float32, flags='C')
lib.run.argtypes = [ctypes.c_int, ctypes.c_float, ctypes.c_float, ctypes.c_int, fp, fp, fp, fp, fp]
b = np.ascontiguousarray(B, np.float32); seed = b.copy(); seed[1:-1, 1:-1] = b.max(); full = reconstruction(seed, b, method='erosion').astype(np.float32); near = (np.abs(X - rx(Z)) < 46) & (Z < 42) & (Z > -186)
h = np.where(near & (B - G < .4), np.maximum(0, full - b), 0) + np.where((b < 0) & (Z > 20), -b, 0); _pool = np.hypot(X - land.POOL[0], Z - land.POOL[1]) < land.POOL[2] + 1.2; h = np.where(np.hypot(X - land.MEADOW_POOL[0], Z - land.MEADOW_POOL[1]) < land.MEADOW_POOL[2] + .3, np.maximum(0, land.MEADOW[3] - .12 - b), np.where(_pool, np.maximum(0, land.POOL[4] - b), np.where(m['gully'] < 3, np.where(m['terr'] > .5, h, 0), h))); h = np.ascontiguousarray(np.where((b < 0) & (Z > 20), -b, h), np.float32)
SRC = (float(rx(np.float32(-247))), -247.); Q = 9.; src = np.exp(-((X - SRC[0]) ** 2 + (Z - SRC[1]) ** 2) / 9); src = np.ascontiguousarray(src / src.sum() * Q / dx ** 2, np.float32); u = np.zeros_like(b); w = np.zeros_like(b)
# only the river's own corridor needs settling; the sea is already level. Kept in a file, since nothing but the ground changes it
import hashlib
i0, j0, n = 200, 0, 640                                         # a square of cells round the river, from the source to the lagoon
_c = lambda A: np.ascontiguousarray(A[j0:j0 + n, i0:i0 + n]).tobytes(); key = hashlib.md5(_c(h) + _c(np.where(b < -1, -.99, b).astype(np.float32)) + _c(src) + open('tools/flow.c', 'rb').read()).hexdigest()[:10]; mins = float(os.environ.get('MIN', 6)); cf = '%s/flow-%s-%g.npz' % (TMP, key, mins); sea0 = h.copy()
if os.path.exists(cf): c = np.load(cf); q = np.zeros_like(b, bool); q[j0:j0 + n, i0:i0 + n] = b[j0:j0 + n, i0:i0 + n] >= -.9; h = np.where(q, c['h'], sea0).astype(np.float32); u = np.where(q, c['u'], 0).astype(np.float32); w = np.where(q, c['w'], 0).astype(np.float32)
else:
    cut = lambda A: np.ascontiguousarray(A[j0:j0 + n, i0:i0 + n], np.float32); bc, sc, hc, uc, wc = map(cut, (b, src, h, u, w)); bc = bc.copy(); bc[bc < -1] = -.99   # no sea edge inside the cut
    hc = np.where(bc <= -.99, .99, hc).astype(np.float32)
    for k in range(6):
        lib.run(n, dx, 1 / 60, int(mins * 600), bc, sc, hc, uc, wc); flow = lambda z: float((wc * hc)[int((z + S / 2) / dx)].clip(0).sum() * dx); print('minute %.1f' % ((k + 1) * mins / 6), 'flow at z = -200 -140 -90 -30 20:', *['%.1f' % flow(z) for z in (-200, -140, -90, -30, 20)], 'fastest %.1f' % np.hypot(uc, wc).max(), flush=True)
    sea = b[j0:j0 + n, i0:i0 + n] < -.9; h[j0:j0 + n, i0:i0 + n] = np.where(sea, h[j0:j0 + n, i0:i0 + n], hc); u[j0:j0 + n, i0:i0 + n] = np.where(sea, 0, uc); w[j0:j0 + n, i0:i0 + n] = np.where(sea, 0, wc); np.savez(cf, h=h, u=u, w=w)
bowl = np.hypot(X - land.MEADOW_BOWL[0], Z - land.MEADOW_BOWL[1]) < land.MEADOW_BOWL[2] + 1; h = np.where(bowl, 0, h).astype(np.float32)   # left empty, for someone to fill
np.savez(TMP + '/state.npz', G=G, B=B, h=h, u=u, w=w)

# ---- pictures the page reads
def rg(a, lo, step, name, blue=None):
    v = np.clip(np.round((a - lo) / step), 0, 65535).astype(np.uint16); Image.fromarray(np.stack([v >> 8, v & 255, np.zeros_like(v) if blue is None else blue], -1).astype(np.uint8)).save('assets/' + name, optimize=True)
rg(G, -30, .003, 'land.png', np.where(B > np.maximum(G, LOW) + .02, np.clip(np.round((np.maximum(G, LOW) - G) / .02), 0, 254), 255)); rg(np.clip(B, -30, 166), -30, .003, 'solid.png'); rg(F, -50, .01, 'far.png'); rg(h, 0, .0006, 'water.png', np.clip(np.hypot(u, w) * 30, 0, 255)); v8 = lambda a: np.clip(np.round(a * 15 + 128), 0, 255).astype(np.uint8)
still = np.where(np.hypot(u, w) < .04, 0, 1); Image.fromarray(np.stack([v8(u * still), v8(w * still), np.zeros((N, N), np.uint8)], -1)).save('assets/stream.png', optimize=True)

# ---- cover: travertine, how thick the forest is, how open to the sea wind
wet = gaussian_filter((h > .03).astype(np.float32), 3); gz, gx = np.gradient(gaussian_filter(G, 1.5), dx); slope = np.hypot(gx, gz); solid = (B - G) > .25; inrock = gaussian_filter(solid.astype(np.float32), 1.5)
dw = distance_transform_edt(h < .03) * dx; hi = G - np.where(m['d'] > -80, 0, -9)
wood = ss(3, 11, dw) * ss(1.5, .8, slope) * ss(2.0, 3.0, G) * (.45 + .55 * ss(-.25, .2, fbm(X / 24, Z / 24, 3, 70))) * (1 - m['travertine']); wood = np.maximum(wood, m['side'] * ss(1.9, 1.1, slope) * ss(3, 8, dw) * ss(2, 4, G)); wood *= ss(2.2, 4.5, m['gully']); wood *= (m['cliff'] < .5) | (np.abs(X - rx(Z)) > 13)
shut = distance_transform_edt(~(solid & (B > 5)) | (G < -30)) * dx; openw = ss(60, 230, Z) * .75 + .25 * ss(30, 80, Z); openw = np.where(G > 3, 0, openw)
Image.fromarray((np.clip(np.stack([m['travertine'], wood, gaussian_filter(openw.astype(np.float32), 4)], -1), 0, 1) * 255).astype(np.uint8)).save('assets/cover.png', optimize=True)

# ---- plants, kinds as in src/forest.js: 0 broadleaf 1 umbrella 2 small 3 palm 4 ground leaves 5 shrub 6 tree fern 7 layered 8 flowering 9 fern 10 vine
# Stored as x y z size turn kind
T = []
def grow(kind, x, y, z, s, ang=None): T.append((x, y, z, s, rng.uniform(0, 6.28) if ang is None else ang, kind))
occ = {}
tree = lambda p: rng.choice([0, 1, 2, 6, 7, 8], p=p)
WOOD, EDGE, CRAG, HILL = [.30, .20, .13, .10, .22, .05], [.28, .08, .24, .14, .10, .16], [.30, .14, .32, .05, .11, .08], [.36, .24, .14, 0, .22, .04]
def room(x, z, r):
    c = (int(x // 6), int(z // 6))
    for i in range(-1, 2):
        for j in range(-1, 2):
            for q in occ.get((c[0] + i, c[1] + j), ()):
                if (q[0] - x) ** 2 + (q[1] - z) ** 2 < ((r + q[2]) * .5) ** 2: return False
    occ.setdefault(c, []).append((x, z, r)); return True
for _ in range(60000):
    x, z = rng.uniform(-254, 254, 2); j, i = int((z + S / 2) / dx), int((x + S / 2) / dx)
    if rng.rand() > wood[j, i] or inrock[j, i] > .05: continue
    big = rng.gamma(9, 1 / 9.) * (.8 + .5 * wood[j, i]); r = 5.2 * big
    k = tree(EDGE if wood[j, i] < .75 else WOOD)
    if k == 6: r, big = 3.6, rng.uniform(.7, 1.25)
    if room(x, z, r): grow(k, x, G[j, i] - .15, z, big)
for _ in range(16000):                                         # palms lean out over the beach and the river mouth
    x, z = rng.uniform(-240, 240), rng.uniform(-60, 215); j, i = int((z + S / 2) / dx), int((x + S / 2) / dx); d = -m['d'][j, i]
    ok = (5 < d < 26 and G[j, i] > .75) or (G[j, i] > 1.1 and m['d'][j, i] > 60 and rng.rand() < .35) or (z < 40 and 4 < dw[j, i] < 12 and rng.rand() < .05)
    if ok and inrock[j, i] < .05 and room(x, z, 5.4): grow(3, x, G[j, i] - .1, z, rng.uniform(.75, 1.2))
nb = 0
for _ in range(60000):                                         # undergrowth along the edges
    x, z = rng.uniform(-200, 200), rng.uniform(-240, 200); j, i = int((z + S / 2) / dx), int((x + S / 2) / dx); e = wood[j, i]
    if G[j, i] > 1.6 and dw[j, i] > 1.2 and slope[j, i] < 1.3 and inrock[j, i] < .3 and m['travertine'][j, i] < .3 and rng.rand() < (.55 if .05 < e < .8 else .12) * ss(26, 4, dw[j, i]) + .1 * (e > .3): grow(rng.choice([4, 5, 9], p=[.30, .38, .32]), x, G[j, i] - .1, z, rng.uniform(.55, 1.35)); nb += 1
for _ in range(52000):                                         # and the floor of the wood itself
    x, z = rng.uniform(-250, 250, 2); j, i = int((z + S / 2) / dx), int((x + S / 2) / dx)
    if wood[j, i] > .25 and inrock[j, i] < .05 and rng.rand() < .30 + .7 * (np.sin(x * .19 + 2 * np.sin(z * .11)) * np.sin(z * .23) > .1): grow(rng.choice([4, 5, 9], p=[.22, .20, .58]), x, G[j, i] - .06, z, rng.uniform(.45, 1.25)); nb += 1
for _ in range(60000):                                         # ferns crowd the side streams
    x, z = rng.uniform(-66, 66), rng.uniform(-142, -44); j, i = int((z + S / 2) / dx), int((x + S / 2) / dx); q = m['gully'][j, i]
    if .5 < q < 6.5 and h[j, i] < .02 and inrock[j, i] < .2 and slope[j, i] < 2.6 and m['terr'][j, i] < .3 and rng.rand() < .5: grow(rng.choice([4, 5, 9], p=[.24, .14, .62]), x, G[j, i] - .08, z, rng.uniform(.4, 1.1))
gt = len(T)
for _n, r in enumerate(P):                                     # on the rock: wherever a ledge or a crown can hold soil
    if _n == NEW: _dice = rng.get_state()
    if r[0] in ('boulder', 'slab', 'cave', 'head'): continue
    p, n, ao, cv, q = kit[r[0]][0]; w, t = dust(r[0], r, .5 if r[5] < 1.5 else .22); ny = n[q].mean(1)[t][:, 1]; up = r[2] + 4; far = np.hypot(r[1], r[3]) > 380; hold = ss(.42, .8, ny) * (w[:, 1] > max(3.5, up)); hold += .05 * (ny > -.05) * (w[:, 1] > up + 4) * ao[q].mean(1)[t]
    if abs(r[1]) < 250 and abs(r[3]) < 250 and r[0] == 'fall': hold *= np.abs(w[:, 0] - rx(w[:, 2])) > 10.5
    k = rng.rand(len(w)) < hold * (.26 if far else .5)
    fn = n[q].mean(1)[t]; ca, sa = np.cos(r[4]), np.sin(r[4]); ox, oz = fn[:, 0] * ca + fn[:, 2] * sa, -fn[:, 0] * sa + fn[:, 2] * ca
    for (x, y, z), nn, nx, nz in zip(w[k], ny[k], ox[k], oz[k]):
        if abs(x) < 255 and abs(z) < 255 and y < at(G, x, z) + .8: continue
        if nn > .55 and room(x, z, 3.2 * r[5]): grow(tree(CRAG), x, y - .35, z, rng.uniform(.38, .8) * (r[5] ** .5 if far else 1))
        elif nn < .34 and (np.sin(x * .13 + z * .07) + np.sin(y * .21 + x * .05) + rng.normal(0, .5) > .1):                                         # too steep to stand on: vines hang there, facing out
            v = min(2.1, .45 + rng.gamma(2.2, .27)) * (r[5] ** .5 if far else 1)
            if y - 4.45 * v > 1.5 + (0 if far else max(0, at(G, x, z))): grow(10, x, y - 4.4 * v, z, v, np.arctan2(nx, nz) % 6.2832)
        elif nn > .2 and rng.rand() < (.5 if far else .75): grow(rng.choice([5, 9, 4], p=[.62, .22, .16]), x, y - .25, z, rng.uniform(.5, 1.5) * (r[5] if far else 1))
rng.set_state(_dice); rk = len(T) - gt; occ.clear()
for _ in range(90000):                                         # the hills around, thinning with distance
    a = rng.uniform(0, 6.283); d = 215 + 1050 * rng.rand() ** 1.5; x, z = np.cos(a) * d, np.sin(a) * d
    if max(abs(x), abs(z)) < 256: continue
    i, j = int((x + FAR / 2) / 4), int((z + FAR / 2) / 4); g = F[j, i]
    if g > 3 and room(x, z, 6 + d / 130): grow(tree(HILL), x, float(map_coordinates(F, [[(z + FAR / 2) / 4 - .5], [(x + FAR / 2) / 4 - .5]], order=1)[0]) - .6, z, rng.uniform(.85, 1.35) * (1 + d / 2600))
for cx, cz, R in land.CAYS:                                    # palms and shrubs on the sand islands
    for _ in range(46):
        a, q = own.uniform(0, 6.283), R * .62 * own.rand() ** .5; x, z = cx + np.cos(a) * q, cz + np.sin(a) * q; g = float(under(x, z))
        if g > 1.0: grow(own.choice([3, 5, 4], p=[.45, .35, .2]), x, g - .12, z, own.uniform(.6, 1.15), own.uniform(0, 6.28))
# keep the lookouts of src/main.js open: nothing tall at the eye or in the first stretch of its view
T = np.array(T, np.float32)
for x, z, yaw, pitch, *up in [[float(v) for v in m.split(',')] for m in re.findall(r'\[([^\]]*)\]', re.search(r'PLACES = \{(.*?)\}', open('src/main.js').read(), re.S)[1])]:
    eye = max(float(at(G, x, z)), 0) + (up[0] if up else 1.7); ex, ez = T[:, 0] - x, T[:, 2] - z; f = ex * np.sin(yaw) - ez * np.cos(yaw); s = np.abs(ex * np.cos(yaw) + ez * np.sin(yaw)); big = np.isin(T[:, 5], [0, 1, 2, 3, 6, 7, 8]); tall = T[:, 1] + np.array([12, 14.5, 9, 12, 1.7, 2.1, 5.6, 15, 8.6, 1.3, 4.6])[T[:, 5].astype(int)] * T[:, 3]
    T = T[~((tall > eye - 2.5) & (T[:, 1] < eye + 6) & ((np.hypot(ex, ez) < np.where(big, 8, 2.5)) | (big & (f > 0) & (f < 34) & (s < 5 + f * .42))))]
q = np.hypot(T[:, 0] - land.MEADOW[0], T[:, 2] - land.MEADOW[1]); T = T[(q > 17) | ((q > 12) & np.isin(T[:, 5], [4, 5, 9]))]   # room to play
print('plants', len(T), 'on rock', rk, 'bushes on the ground', nb)
q = np.stack([np.round(T[:, 0] * 20), np.round(T[:, 1] * 20), np.round(T[:, 2] * 20), np.round(T[:, 3] * 1000), np.round(T[:, 4] * 1000), T[:, 5]], 1).astype(np.int16) if np.abs(T[:, [0, 2]]).max() * 20 < 32767 else None
open('src/plants.js', 'w').write('// Where every plant stands, from tools/world.py: x y z in 1/20 m, size and turn in 1/1000, kind\nexport default "' + base64.b64encode(zlib.compress(q.T.tobytes(), 9)).decode() + '";\n')
json.dump({'size': S, 'n': N, 'far': FAR, 'lo': -30, 'step': .003, 'flo': -50, 'fstep': .01, 'dstep': .0006, 'source': [round(SRC[0], 2), SRC[1]], 'flow': Q, 'fallZ': land.FALL_Z, 'spring': spring, 'rills': [[p[0][0][0], p[0][0][1]] for p in land.GULLIES[1:]],
           'rocks': [[r[0]] + [round(float(v), 3) for v in r[1:]] + ([0, round(f, 3)] if f > 1 else []) for r, f in zip(P, FOOT)]}, open('assets/world.json', 'w'), separators=(',', ':'))
