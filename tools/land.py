"""The land. One function gives the ground height anywhere: x runs east, z runs south to the sea, y=0 is sea level.

A plateau river drops over a cliff into a plunge pool, runs down a flight of travertine terraces, crosses a wooded
flat and enters a lagoon held behind a sandbar. Beyond the bar the floor falls away to open water."""
import numpy as np
from noise import noise, fbm, ridged, ss, mix, smin, smax, cells

SIZE = 512.0          # metres covered by the live valley, centred on 0,0
N = 1024              # samples across it
FAR = 4096.0          # metres covered by the surrounding land
FN = 1024
FALL_Z = -188.0       # the lip of the great fall
STEP = 2.9            # height of one terrace


def river_x(z):
    """Where the river runs, as x for a given z."""
    m = ss(FALL_Z - 6, FALL_Z + 50, z)
    up = -8 + 14 * np.sin((z - FALL_Z) / 70)
    down = -8 + 25 * np.sin((z - FALL_Z) / 47.) * ss(FALL_Z, FALL_Z + 60, z) + 7 * np.sin((z - FALL_Z) / 17.)*ss(FALL_Z+10, FALL_Z + 70, z)
    return mix(up, down, m)


def coast(x):
    """z of the shoreline."""
    a = np.abs(x)
    near = 44 + 26 * np.exp(-((x + 118) / 46) ** 2) - 12 * np.exp(-((x - 62) / 50) ** 2) + 5 * np.sin(x / 23.)
    arms = 105 * ss(135, 215, -x) + 85 * ss(150, 225, x)
    wide = 40 + 260 * noise(x / 620 + .3, x * 0 + .7, 3) + 90 * noise(x / 170, x * 0 + .2, 4)
    return mix(near + arms, wide, ss(240, 520, a))


# side streams: each a line of (x, z, height of its bed). The first runs from the walled-up spring, the others only in rain
POOL = (-50.5, -121.5, 6.6, 31.4, 34.0, 34.75)     # the spring: x, z, radius, floor, water level, rim
GATE = (-45.3, -117.4)                              # the notch in its rim
GULLIES = [([(-49, -120.4, 31.7), (-45.3, -117.4, 31.8), (-43.4, -115.2, 29.4), (-40, -111, 26.4), (-37.5, -103, 23.7), (-33, -97, 21.7), (-26, -93.5, 20.1), (-20, -88, 18.0), (-15.6, -85.6, 16.6), (-13, -84.8, 14.4)], 1.25),
           ([(58, -130, 41.7), (54, -126, 35.9), (50, -118, 29.2), (45, -112, 25.0), (41.5, -110.8, 21.4)], .8),
           ([(-56, -65, 20.7), (-50, -62, 17.3), (-42, -63, 14.4), (-34, -58, 12.5), (-26, -55, 11.5), (-20, -54, 9.7)], .8)]


# a level meadow beside the terraces for trying things out: x, z, radius, height; a pool; an empty bowl; two steps
MEADOW = (-30.5, -69, 10.5, 14.4)
MEADOW_POOL, MEADOW_BOWL, MEADOW_STEPS = (-36, -72.5, 3.1, 1.25), (-27, -65.5, 2.5, 1.15), [(-27.5, -75.5, 2.7, 1.5), (-23.2, -77.0, 2.4, 3.1)]


def meadow(x, z, h):
    mx, mz, R, y = MEADOW; r = np.hypot(x - mx, z - mz) + .9 * noise(x / 5, z / 5, 81); k = ss(R + 4.5, R - .5, r); h = h * (1 - k) + (y + .10 * noise(x / 2.6, z / 2.6, 82)) * k
    for px, pz, R, up in MEADOW_STEPS: h = np.maximum(h, y + up - 9 * np.maximum(0, np.hypot(x - px, z - pz) + .25 * noise(x / 1.5, z / 1.5, 83) - R))
    for px, pz, R, deep in (MEADOW_POOL, MEADOW_BOWL): h = np.minimum(h, y + .12 - (deep + .12) * ss(1.05, .45, (np.hypot(x - px, z - pz) + .2 * noise(x / 1.5, z / 1.5, 84)) / R) + 1e3 * ss(1.0, 1.3, np.hypot(x - px, z - pz) / R))
    return h


def gullies(x, z, h):
    """Cuts the side streams and the spring's pool. Returns heights and how near each point is to one (metres)."""
    near = np.full(h.shape, 99., np.float32); wob = noise(x / 3.1, z / 3.1, 61)
    px, pz, R, lo, lev, rim = POOL; r = np.hypot(x - px, z - pz) + .7 * noise(x / 4, z / 4, 62); k = r < 30
    h = np.where(k, np.maximum(h, rim - .85 * np.maximum(0, r - R - .6) - 9 * ss(R + .3, R - 1.5, r)), h)
    h = np.where(k, np.minimum(h, lo + (rim - lo) * ss(.5, 1.02, r / R) + 1.7 * np.maximum(0, r - R - .4)), h); near = np.where(k, np.minimum(near, np.maximum(0, r - R)), near)
    for pts, w in GULLIES:
        best = np.full(h.shape, 1e9, np.float32); bed = np.zeros_like(best)
        for (ax, az, ah), (bx, bz, bh) in zip(pts[:-1], pts[1:]):
            vx, vz = bx - ax, bz - az; t = np.clip(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); d = np.hypot(x - ax - t * vx, z - az - t * vz); u = d < best
            best = np.where(u, d, best); bed = np.where(u, ah + (bh - ah) * t, bed)
        q = (bed + .5 * wob) / 1.5; f = q - np.floor(q); step = 1.5 * (np.floor(q) + ss(.62, .98, f)) - .5 * wob; bed = np.where(w > 1, bed * .35 + step * .65, bed * .5 + step * .5)
        d = best + .45 * wob; wall = bed + 1.25 * np.maximum(0, d - w) - .18 * ss(w, 0, d)
        h = np.where(best < 14, np.minimum(h, wall), h); near = np.minimum(near, np.maximum(0, best - w))
    return h, near


# the outer sea: a bank of reef and sand channels beyond the bar, sand islands on it, and further out a sheltered pool inside a ring of towers
BANK = (0, 480, 330)                                # x, z, reach
CAYS = [(82, 322, 30), (-138, 505, 38), (46, 628, 34)]
HAVEN = (-6, 760, 74)


def outer(x, z, sea):
    r = np.hypot((x - BANK[0]) / 1.12, z - BANK[1]) + 22 * noise(x / 60, z / 60, 90); k = ss(BANK[2], BANK[2] - 120, r) * ss(205, 262, z)
    bed = -11.5 + 5.5 * fbm(x / 62, z / 62, 3, 91) - 6.0 * ss(.16, .02, np.abs(noise(x / 85 + .3, z / 85, 92))) + 1.2 * np.abs(noise(x / 17, z / 17, 93))
    sea = mix(sea, bed, k); r = np.hypot(x - HAVEN[0], z - HAVEN[1]) + 6 * noise(x / 30, z / 30, 94); sea = mix(sea, -5.2 + 1.5 * noise(x / 24, z / 24, 95), ss(1.5, .75, r / HAVEN[2]))
    for cx, cz, R in CAYS: q = np.hypot(x - cx, (z - cz) * 1.25) / R + .20 * noise(x / 19, z / 19, 96); sea = np.maximum(sea, mix(-14, -2.6, ss(1.75, .85, q)) + 5.0 * ss(.95, .15, q))
    return sea


def ground(x, z, detail=True):
    x = np.asarray(x, np.float32); z = np.asarray(z, np.float32)
    m = {}
    a = np.abs(x)
    # ---- the sea floor and the shore
    d = z - coast(x) + 7 * fbm(x / 38, z / 38, 3, 2)          # metres seaward of the shoreline
    lag = -4.6 * ss(0, 62, d) - .9 * ss(0, 16, d)              # the lagoon
    deep = -15 * ss(95, 210, d) - 24 * ss(230, 1200, d)
    sea = lag + deep
    bx, bz = x - 6, z + 12                                    # sandbar: an arc round the river mouth
    r = np.hypot(bx, bz * 1.02); ang = np.arctan2(bx, bz)
    bar = np.exp(-((r - 163 - 6 * noise(ang * 5, ang * 0, 8)) / 15.) ** 2)
    ridge = 6.7 + 1.1 * noise(ang * 3.1 + 2, ang * 0 + 5, 9) - 5.2 * np.exp(-((ang - .34) / .085) ** 2) - 2.2 * ss(.75, 1.25, np.abs(ang))
    sea = sea + bar * np.maximum(0, ridge) * ss(60, 100, d)
    reef = ss(.18, .5, fbm(x / 26, z / 26, 3, 14)) * ss(26, 50, d) * ss(150, 100, d)
    sea = sea + reef * 1.1 * np.abs(noise(x / 3.1, z / 3.1, 15)) + reef * .5
    sea = outer(x, z, sea)
    # ---- the valley: how high its floor stands at each z
    up = np.clip(44 - z, 0, None)
    terr_top = 31.0
    t = ss(18, FALL_Z + 36, z)                                 # 0 at the flat, 1 at the plunge pool
    trend = np.interp(z, [-1000, FALL_Z + 38, FALL_Z + 60, -70, -10, 24, 44, 60], [terr_top, terr_top, terr_top - 3.2, 11.5, 2.6, 1.0, .1, -1])
    rx = river_x(z); dx = x - rx; adx = np.abs(dx)
    # terraces: a falling ramp with a wandering edge, cut into level pools with a raised lip
    wob = 4.1 * noise(x / 15, z / 15, 21) + 1.7 * noise(x / 6.2, z / 6.2, 22) + .5 * noise(x / 2.4, z / 2.4, 23)
    f1, f2, _ = cells(x / 15 + .06 * wob, z / 13 + .06 * wob, 6); wob = wob * .75 - 7.5 * ss(.05, .95, f1) + 3
    s = np.interp(z + wob * 1.35 + .012 * dx ** 2 * ss(60, 20, adx), [-1000, FALL_Z + 38, FALL_Z + 60, -70, -10, 24], [terr_top, terr_top, terr_top - 3.2, 11.5, 2.6, 1.0]) / STEP
    L = np.floor(s); f = s - L
    lip = .34 * np.exp(-(f / .10) ** 2); bowl = -1.15 * ss(.07, .34, f) * (1 - .75 * ss(.62, .84, f)); wall = ss(.86, .995, f)
    tz = STEP * (L + wall) + (lip + bowl) * (1 - wall) + wall * .34
    zone = ss(-6, -30, z) * ss(FALL_Z + 27, FALL_Z + 44, z)
    width = 24 + 7 * noise(z / 26, z * 0, 24) + 4 * ss(-60, -130, z)
    interr = zone * ss(width + 6, width - 5, adx)
    # the ordinary river bed between and after them
    rw = 6.5 + 2.5 * noise(z / 21, z * 0 + 3, 25) + 5 * ss(10, 44, z)
    bed = trend - 1.15 * ss(rw + 5, rw - 2.5, adx) - .25 * np.abs(noise(x / 2.7, z / 2.7, 26))
    flat = trend + 1.1 * ss(rw, rw + 9, adx) + .9 * fbm(x / 21, z / 21, 3, 27) + 3.0 * ss(18, 70, adx)
    floor = np.where(adx < rw + 5, mix(bed, flat, ss(rw - 1, rw + 5, adx)), flat)
    floor = mix(floor, tz, interr)
    banks = interr * 0 + zone * ss(width - 2, width + 8, adx) * 1.4
    floor = floor + banks
    # the plunge pool: a deep bowl under the fall
    pr = np.hypot((x - river_x(np.float32(FALL_Z + 17))) / 1.35, z - (FALL_Z + 19)) + 1.6 * noise(x / 7, z / 7, 28)
    floor = mix(floor, 31.0 - 4.6 * ss(17, 5, pr), ss(24, 15, pr))
    # valley sides climb to wooded shoulders, then cliffs (cliffs themselves are rock pieces set into these slopes)
    half = 74 + 20 * noise(z / 85, z * 0 + 9, 29) - 18 * ss(-90, -180, z) + 30 * ss(-20, 40, z)
    side = ss(half - 32, half + 62, a + 9 * fbm(x / 33, z / 33, 3, 30))
    hills = 34 + 34 * fbm(x / 88, z / 88, 4, 31) + 24 * ss(0, -180, z)
    land = floor + side * hills * ss(60, -10, z - .25 * (a - 90)) + side * 9
    # the plateau the river comes from, and the edge it falls over
    lipz = FALL_Z + .0042 * dx ** 2 * ss(90, 30, adx) + 2.2 * noise(x / 9, x * 0 + 1, 32) + 26 * ss(40, 110, adx)
    pw = 6 + 1.5 * noise(z / 15, z * 0 + 6, 33)
    plat = 62 + .035 * (FALL_Z - z) + 11 * ss(9, 60, adx) + 5 * fbm(x / 35, z / 35, 3, 34) * ss(6, 30, adx) - 1.5 * ss(pw + 3.5, pw - 2, adx) + 40 * ss(-215, -330, z) * ss(20, 80, adx)
    plat = plat - .9 * ss(3, 0, np.abs(dx - 9.5) / 1.6) * ss(FALL_Z - 16, FALL_Z - 4, z)   # a second, smaller notch in the lip
    cliff = ss(lipz + 2.4, lipz - .8, z)
    land = mix(land, np.maximum(plat, land), cliff)
    # ---- far country: karst hills, steep and rounded, in ranks
    fa = ss(215, 420, a) ; fz = ss(-235, -420, z); out = np.maximum(fa, fz)
    inland = ss(0, 420, -d); wx = x + 22 * noise(x / 70, z / 70, 44); wz = z + 22 * noise(x / 70, z / 70, 45)
    def towers(c, seed, hi, share):          # steep-sided hills with rounded heads, each its own height
        f1, _, i = cells(wx / c, wz / c, seed); R = .36 + .22 * i; tall = hi * (.35 + .65 * ((i * 7.3) % 1)) * (((i * 13.7) % 1) < share)
        return tall * (1 - ss(.35, 1.0, f1 / R) * .92 - .08 * np.minimum(1, (f1 / R) ** 2))
    karst = 14 + 10 * fbm(x / 120, z / 120, 3, 46) + smax(towers(150, 40, 175, .72) * (.4 + .8 * inland), towers(88, 41, 95, .7), 12) + 13 * fbm(x / 30, z / 30, 4, 42)
    karst = karst + 210 * ss(500, 1700, -d) * ridged(x / 700, z / 700, 5, 43) ** 2
    land = mix(land, np.maximum(karst * ss(0, 60, -d), land * .4), out)
    land, near = gullies(x, z, meadow(x, z, land))
    # ---- join land and sea along the beach
    beach = np.interp(-d, [-200, 0, 10, 30, 60], [-2, .0, .75, 1.9, 2.4])
    k = ss(4, 34 , -d); land_ = np.where(d > 0, 0, mix(beach, land, np.maximum(k, ss(rw + 9, rw + 1, adx) * ss(-2, 16, -d) * ss(200, 100, a))))
    h = np.where(d > 0, sea, land_)
    # the river keeps a channel through the beach into the lagoon
    ch = ss(rw + 7, rw - 2, adx) * ss(18, 40, z) * ss(128, 66, z) * ss(200, 100, a)
    h = np.minimum(h, mix(h, np.interp(z, [18, 44, 66, 128], [.05, -.75, -1.5, -4]), ch))
    if detail:
        dry = ss(-.4, 1.2, h)
        h = h + .10 * fbm(x / 4, z / 4, 3, 50) * dry * (1 - .7 * interr) + .05 * noise(x / 1.4, z / 1.4, 53) * (1 - dry * .5)
    m['travertine'] = np.maximum(interr, ss(26, 18, pr) * .55) * (cliff < .5)
    m['travertine'] = np.maximum(m['travertine'], .8 * ss(1.3, .1, near)); m['gully'] = near; m['meadow'] = np.hypot(x - MEADOW[0], z - MEADOW[1])
    m['terr'] = interr
    m['d'] = d; m['adx'] = adx; m['rw'] = rw; m['cliff'] = cliff; m['reef'] = reef; m['side'] = side
    return h.astype(np.float32), m


def grid(size, n):
    c = (np.arange(n) + .5) * size / n - size / 2
    return np.meshgrid(c.astype(np.float32), c.astype(np.float32))      # x across, z down
