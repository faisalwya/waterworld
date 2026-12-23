import sys, numpy as np
from PIL import Image
sys.path.insert(0, 'tools')
from land import *
def shade(h, dx, water=None):
    gz, gx = np.gradient(h, dx); n = 1 / np.sqrt(1 + gx * gx + gz * gz); l = np.clip((-gx * -.55 + -gz * -.45 + .7) * n, 0, 1)
    c = np.stack([l * .8 + .1] * 3, -1) * np.where(h[..., None] < 0, [.45, .75, .85], [.85, .82, .65]); return c
if __name__ == '__main__':
    x, z = grid(SIZE, N); h, m = ground(x, z); c = shade(h, SIZE / N); c = np.where(m['travertine'][..., None] > .5, c * [1.1, 1.1, 1.15], c); lv = np.abs((h / 10) % 1 - .5) > .485
    c[lv] *= .7; Image.fromarray((np.clip(c, 0, 1) * 255).astype('u1')).save(sys.argv[1] + '/near.png')
    x, z = grid(FAR, FN); h2, _ = ground(x, z, False); Image.fromarray((np.clip(shade(h2, 4), 0, 1) * 255).astype('u1')).save(sys.argv[1] + '/far.png'); print(h.min(), h.max(), h2.min(), h2.max())
