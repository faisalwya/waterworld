"""Limestone. Each piece is carved as a solid volume (so it can overhang, arch and be undercut at the waterline),
then turned into a mesh at three levels of detail, with the sky's reach baked into every vertex."""
import numpy as np, base64, zlib, json
from scipy.ndimage import zoom, gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
import fast_simplification as fs
from noise import ss, mix, fbm, noise
import land

rng = np.random.RandomState(4)


def vol(shape, vox, cell, seed):
    """Smooth 3D noise, about -1..1. cell: size of a lump in metres along x, y, z."""
    r = np.random.RandomState(seed); n = [max(2, int(np.ceil(s * vox / c)) + 3) for s, c in zip(shape, cell)]
    g = r.rand(*n).astype(np.float32) * 2 - 1
    ax = [np.arange(s, dtype=np.float32) * vox / c + 1 for s, c in zip(shape, cell)]
    co = np.meshgrid(*ax, indexing='ij'); return map_coordinates(g, co, order=3 if min(n) > 3 else 1, mode='nearest') * 1.35


def rough(shape, vox, seed, k=1.):
    y = np.arange(shape[1]) * vox
    f = 2.6 * vol(shape, vox, (13, 17, 13), seed) + 1.5 * vol(shape, vox, (4.2, 19, 4.2), seed + 1) + .95 * vol(shape, vox, (3.3, 4.2, 3.3), seed + 2) + .5 * vol(shape, vox, (1.7, 2.3, 1.7), seed + 3)
    bed = vol((3, shape[1], 3), vox, (9, 2.6, 9), seed + 4)[1, :, 1]            # beds of harder and softer stone
    return k * (f + .9 * bed[None, :, None])


def box(x, y, z, vox):
    a = [np.arange(q[0], q[1] + vox, vox, dtype=np.float32) for q in (x, y, z)]
    return np.meshgrid(*a, indexing='ij'), (x[0], y[0], z[0])


NOTCH = lambda y, k=1.: -k * 2.3 * np.exp(-((y - 1.1) / 1.5) ** 2)


def prof(y, H, base=1., mid=1.1, top=.72):
    t = np.clip(y / H, 0, 1.2); p = np.where(t < .55, mix(base, mid, ss(0, .55, t)), mix(mid, top, ss(.55, .95, t)))
    return p * np.sqrt(np.clip(1 - np.clip((t - .72) / .30, 0, None) ** 2, 0, 1)) - 9 * np.clip(t - 1.0, 0, 1)


def tower(R, H, seed, vox=.8, sq=1., k=1.):
    w = R * 1.6 + 5; (x, y, z), o = box((-w, w), (-8, H + 7), (-w * sq, w * sq), vox)
    rho = np.hypot(x, z / sq); f = R * prof(y, H) + rough(x.shape, vox, seed, k) + NOTCH(y) - rho
    return f, o, vox


def twin(seed, vox=.85):
    (x, y, z), o = box((-34, 34), (-8, 62), (-24, 24), vox); n = rough(x.shape, vox, seed)
    a = 13.5 * prof(y, 54) - np.hypot(x + 13, z); b = 11 * prof(y, 38) - np.hypot(x - 14, z + 4); c = 12 * prof(y, 18) - np.hypot(x * .45, z)
    return np.maximum(np.maximum(a, b), c) + n + NOTCH(y), o, vox


def arch(seed, vox=.8):
    (x, y, z), o = box((-36, 36), (-8, 44), (-19, 19), vox); n = rough(x.shape, vox, seed, .85)
    body = 1 - np.sqrt((x / 27) ** 2 + (z / (9.5 + .06 * np.abs(x))) ** 2); f = body * 11; f = np.minimum(f, (33 - .012 * (x - 6) ** 2 - y) * .8)
    hole = np.hypot((x - 1) / 11.5, np.clip(y + 6, 0, None) / 23) - 1
    return np.minimum(f + n + NOTCH(y, .8), hole * 9 + n * .45), o, vox


def ring(seed, vox=.42):
    """A hoop of rock standing in the sea, on one leg: to leap through, or dive under the waterline and still go through."""
    (x, y, z), o = box((-13, 13), (-8, 16), (-6, 6), vox); n = rough(x.shape, vox, seed, .27); th = np.arctan2(y - 3.4, x)
    f = 2.15 + .55 * np.sin(th * 2 + 1) * .6 - np.sqrt((np.hypot(x, y - 3.4) - 7.9) ** 2 + (z * .95) ** 2)
    leg = 4.6 + 1.6 * ss(-4, -8, y) - np.hypot(x * .8, z); leg = np.minimum(leg, (-3.4 - y) * .9)
    return np.maximum(f, leg) + n, o, vox


def cave(seed, vox=.6):
    """A mound on the sea floor with a winding way through it and a hole in its roof."""
    (x, y, z), o = box((-27, 27), (-4, 16), (-17, 17), vox); n = rough(x.shape, vox, seed, .5)
    f = (1 - np.sqrt((x / 22) ** 2 + (np.maximum(y, 0) / 11.5) ** 2 + (z / 13) ** 2)) * 11 + n; way = 4.4 * np.sin(x / 8.5)
    tube = np.hypot(z - way, (y - 3.9 - .8 * np.sin(x / 6)) * 1.05) - 3.5; roof = np.where(y > 4, np.hypot(x - 2, z - way) - 2.7, 9)
    return np.minimum(f, np.minimum(tube, roof) * 1.1 + n * .18), o, vox


def head(seed, vox=.2):
    """A coral head: a lumpy crown on a narrower foot."""
    (x, y, z), o = box((-4.6, 4.6), (-1.4, 6.6), (-4.6, 4.6), vox); n = .55 * vol(x.shape, vox, (2.1, 1.9, 2.1), seed) + .24 * vol(x.shape, vox, (.8, .8, .8), seed + 1)
    R = 1.7 + 1.5 * ss(.8, 3.0, y); return np.minimum(R - np.hypot(x, z * 1.1), (1 - np.sqrt((x / 3.6) ** 2 + (z / 3.3) ** 2 + (np.maximum(y - 2.4, 0) / 2.9) ** 2)) * 3) + n, o, vox


def wall(L, D, H, seed, vox=1.0):
    (x, y, z), o = box((-L / 2 - 8, L / 2 + 8), (-10, H + 10), (-D - 4, D + 6), vox); n = rough(x.shape, vox, seed, 1.15)
    top = H * (.82 + .18 * vol((x.shape[0], 3, 3), vox, (17, 9, 9), seed + 9)[:, 1:2, 1:2]); q = np.maximum(np.abs(x) - L / 2 + 9, 0)
    f = D * .62 - np.sqrt(z ** 2 + q ** 2 * 2.2) + 2.5 * ss(0, .5, y / H) - 5 * ss(.72, 1, y / top) ; f = np.minimum(f, (top - y) * .9 + 1.5)
    return f + n, o, vox


def boulder(seed, vox=.075):
    (x, y, z), o = box((-1.5, 1.5), (-1.2, 1.3), (-1.4, 1.4), vox); sh = x.shape
    f = 1 - np.sqrt((x / 1.0) ** 2 + (y / .72) ** 2 + (z / .86) ** 2) + .34 * vol(sh, vox, (.9, .8, .9), seed) + .13 * vol(sh, vox, (.35, .3, .35), seed + 1) + .04 * vol(sh, vox, (.15, .15, .15), seed + 2)
    r = np.random.RandomState(seed)
    for _ in range(6): d = r.randn(3); d /= np.linalg.norm(d); f = np.minimum(f, .78 + .12 * r.rand() - (x * d[0] + y * d[1] * 1.2 + z * d[2]))   # split faces
    return f, o, vox


def fall(vox=.8):
    """The cliff the river drops over: a horseshoe with a hollow worn in behind the water."""
    (x, y, z), o = box((-74, 58), (20, 88), (-222, -150), vox); g, m = land.ground(x[:, 0, :], z[:, 0, :], False); g = g[:, None, :]
    X = x[:, 0, :]; Z = z[:, 0, :]; dx = X - land.river_x(Z); a = np.abs(dx + 3); sh = x.shape
    lip = land.FALL_Z + 2.2 + .0052 * dx ** 2 * ss(80, 20, a) + 10 * ss(26, 70, a)
    front = lip[:, None, :] - z                                         # metres behind the face
    crown = 60.4 + 9.5 * ss(9, 17, a) + 8 * ss(20, 50, a) + 2.5 * noise(X / 8, Z / 8, 61)       # rock stands above the river on both sides
    crown = np.where(a < 10, np.minimum(crown, 60.2 + 9 * ss(8, 13, a)), crown)
    n = rough(sh, vox, 70); calm = ss(5, 13, a)[:, None, :] * .75 + .25; near = ss(crown - 9, crown - 1, 0 * a)
    hollow = 7.5 * ss(34, 41, y) * ss(56, 47, y) * ss(20, 6, a)[:, None, :]
    f = np.minimum(front + n * calm - hollow, (crown[:, None, :] - y) * .9 + n * .28 * ss(9, 16, a)[:, None, :]); f = np.minimum(f, z + 219)
    return f, o, vox


def mesh(f, o, vox, targets):
    f = f.copy(); f[[0, -1]] = -1; f[:, :, [0, -1]] = -1; f[:, -1] = -1; f[:, 0] = -1
    v, t, _, _ = marching_cubes(f, 0.); t = t[:, ::-1]
    # keep the largest connected body
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.concatenate([t[:, :2], t[:, 1:]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v)))); big = np.bincount(lab).argmax(); t = t[lab[t[:, 0]] == big]
    occ = (f > 0).astype(np.float32); gx, gy, gz = np.gradient(gaussian_filter(f, .8)); blur = [gaussian_filter(occ, s, mode='nearest') for s in (2.2, 6, 13)]
    out = []
    for n in targets:
        used = np.unique(t); re = np.zeros(len(v), int); re[used] = np.arange(len(used)); p, q = fs.simplify(v[used].astype(np.float32), re[t].astype(np.int32), target_reduction=max(0, 1 - n / len(t))) if len(t) > n else (v[used], re[t])
        s = lambda A, off=0: map_coordinates(A, (p + off).T, order=1, mode='nearest')
        nn = -np.stack([s(gx), s(gy), s(gz)], 1); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        ao = np.ones(len(p))
        for A, k, d in zip(blur, (.9, 1.25, 1.35), (1., 3., 6.)): ao *= np.clip(1.38 - k * 1.2 * s(A, nn * d), 0, 1) ** .8
        cav = np.clip(.5 + 1.6 * (s(blur[0]) - .5), 0, 1)
        w = p * vox + np.array(o); fn = np.cross(w[q[:, 1]] - w[q[:, 0]], w[q[:, 2]] - w[q[:, 0]]); mid = nn[q].mean(1)
        if (fn * mid).sum() < 0: q = q[:, ::-1]
        out.append((w.astype(np.float32), nn.astype(np.float32), np.clip(ao, 0, 1), cav, q.astype(np.uint32)))
    return out


KINDS = {
    'needle': lambda: tower(12, 58, 100), 'stout': lambda: tower(21, 47, 110, .9), 'twin': lambda: twin(120), 'stack': lambda: tower(6.5, 21, 130, .5, k=.62),
    'arch': lambda: arch(140), 'wall': lambda: wall(78, 15, 52, 150), 'crag': lambda: wall(48, 13, 34, 160, .85), 'ring': lambda: ring(190), 'cave': lambda: cave(200), 'head': lambda: head(210), 'fall': fall, 'boulder': lambda: boulder(170), 'slab': lambda: boulder(180)}
TRIS = {'fall': (26000, 9000, 2500), 'boulder': (1500, 400, 100), 'slab': (1300, 360, 90), 'wall': (17000, 4500, 900), 'stack': (9000, 2200, 500), 'ring': (6500, 1800, 420), 'cave': (9000, 2600, 600), 'head': (2400, 700, 160)}


def build(have={}):
    return {k: have.get(k) or mesh(*f(), TRIS.get(k, (15000, 3800, 800))) for k, f in KINDS.items()}


def pack(kit, path):
    head, blobs, at = [], [], 0
    def put(a):
        nonlocal at; b = a.tobytes(); b += b'\0' * (-len(b) % 4); blobs.append(b); s = at; at += len(b); return s
    for k, lods in kit.items():
        e = {'k': k, 'l': []}
        for p, n, ao, cav, q in lods:
            lo, hi = p.min(0), p.max(0); sc = float((hi - lo).max()) / 65535; P = np.round((p - lo) / sc).astype(np.uint16)
            A = np.concatenate([np.round(n * 127).astype(np.int8), np.round(ao[:, None] * 127).astype(np.int8)], 1)
            wide = len(p) > 65535
            e['l'].append({'n': len(p), 't': len(q), 'o': [round(float(a), 4) for a in lo], 's': sc, 'p': put(P), 'a': put(A), 'c': put(np.round(cav * 255).astype(np.uint8)), 'i': put(q.astype(np.uint32 if wide else np.uint16)), 'w': int(wide)})
        head.append(e)
    z = base64.b64encode(zlib.compress(b''.join(blobs), 9)).decode()
    open(path, 'w').write('// Limestone pieces carved by tools/rocks.py: a list of what is inside, then the packed meshes\nexport const list = ' + json.dumps(head, separators=(',', ':')) + ';\nexport default "' + z + '";\n')
    return len(z)


if __name__ == '__main__':
    import pickle, sys
    kit = build(); pickle.dump(kit, open(sys.argv[1], 'wb')); print({k: [len(l[4]) for l in v] for k, v in kit.items()}, pack(kit, 'src/rocks.js'))
