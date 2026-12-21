# Hand-painted-style tileable textures: albedo (greyscale-ish, tinted in game) + height -> packed normal/rough. 512px, layered.
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ND
S = 512; rng = np.random.default_rng(7); OUT = '/tmp/claude-0/s/552883659600/scratchpad/art/out/'
Y, X = np.mgrid[0:S, 0:S].astype(np.float32); U = X / S; V = Y / S
def blur(a, s): return ND.gaussian_filter(a, s, mode='wrap')
def noise(scale, seed=0, oct=3, sx=1, sy=1):
    r = np.random.default_rng(seed); o = np.zeros((S, S)); amp = 1; t = 0
    for k in range(oct):
        s = max(.6, S / scale / 2 ** k / 2.6); n = ND.gaussian_filter(r.standard_normal((S, S)), (s * sy, s * sx), mode='wrap'); n /= n.std() + 1e-9; o += n * amp; t += amp; amp *= .5
    return o / t
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cells(sites, n=1):  # tileable voronoi: distance to nearest and second nearest
    d1 = np.full((S, S), 9e9); d2 = d1.copy(); idx = np.zeros((S, S), int)
    for i, (x, y) in enumerate(sites):
        dx = np.abs(X - x); dx = np.minimum(dx, S - dx); dy = np.abs(Y - y); dy = np.minimum(dy, S - dy); d = np.hypot(dx, dy); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); idx = np.where(m, i, idx); d1 = np.where(m, d, d1)
    return d1, d2, idx
def grid(rows, cols, off=.5, gap=5, rnd=0):  # running-bond blocks: returns distance-to-edge, id
    rh = S / rows; cw = S / cols; r = np.floor(Y / rh).astype(int); shift = (r % 2) * off * cw; c = np.floor((X + shift) / cw).astype(int) % cols; fx = np.minimum(((X + shift) % cw), cw - ((X + shift) % cw)); fy = np.minimum(Y % rh, rh - Y % rh); return np.minimum(fx, fy), r * 97 + c, r, c
def pid(i, seed=0): r = np.random.default_rng(seed).random(100000); return r[i % 100000]
L = {}
def layer(name, h, a, rough=.8, k=1.0, tint=(1, 1, 1)):
    """h: height in px-ish; a: albedo 0..1; painterly edge light and crevice dark are added from the height"""
    cav = h - blur(h, 6); cav2 = h - blur(h, 18); m_ = 1 + np.clip(cav, -3, 3) * .055 * k + np.clip(cav2, -5, 5) * .03 * k; a = np.clip(a * (m_[..., None] if a.ndim == 3 else m_), 0, 1.2)
    a3 = np.stack([a * t for t in tint], -1) if a.ndim == 2 else a
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5; r = rough if isinstance(rough, np.ndarray) else np.full((S, S), rough)
    L[name] = (np.clip(a3, 0, 1), np.stack([np.clip(.5 - gx * .5, 0, 1), np.clip(.5 + gy * .5, 0, 1), r], -1))
n1 = noise(3, 1); n2 = noise(10, 2); n3 = noise(40, 3)
def paint(base, a=.05, b=.03): return base * (1 + n1 * a + n2 * b)
# 0 plaster / stucco
layer('plaster', n3 * .5 + n2 * .8, paint(np.full((S, S), .90), .035, .025), .9)
# 1 horizontal siding: 8 boards per tile
b = 8; f = (V * b) % 1; h = (1 - f) * 7 * sm(0, .06, f); i = np.floor(V * b).astype(int); seam = np.zeros((S, S))
for k in range(b): x0 = (k * 197 + 60) % S; seam = np.maximum(seam, (i == k) * np.exp(-((X - x0) / 1.4) ** 2))
g = noise(50, 5, 2, sx=6, sy=.35); layer('siding', h - seam * 5 + g * .35, paint(.92 * (1 + (pid(i, 3) - .5) * .08), .03, .02) * (1 - .22 * (1 - sm(0, .10, f))) * (1 - seam * .4) * (1 + g * .02), .75)
# 2 brick
d, i, r, c = grid(16, 6, .5); d = d + n3 * 1.0 + n2 * .7; m = sm(3, 6.5, d); h = m * 5 + n3 * .5 * m + blur(m, 3) * 2; al = .72 * (1 + (pid(i, 9) - .5) * .42 + n2 * .05); br = np.stack([al * 1.18, al * .92, al * .84], -1); mort = np.full((S, S, 3), (.80, .76, .70)); layer('brick', h, br * m[..., None] + mort * (1 - m[..., None]) * .92, .85)
# 3 floor planks (vertical boards)
b = 6; f = (U * b) % 1; i = np.floor(U * b).astype(int); ends = np.full((S, S), 99.)
for k in range(b): y0 = (k * 211 + 40) % S; dy = np.abs(Y - y0); ends = np.where(i == k, np.minimum(dy, S - dy), ends)
e = np.minimum(np.minimum(f, 1 - f) * S / b, ends); m = sm(.8, 3.2, e); j = i + 7 * ((Y - (i * 211 + 40)) % S > S / 2); g = noise(60, 11, 3, sx=.3, sy=7); ring = np.sin((U * 60 + noise(4, 12, 2, sx=.5, sy=3) * 5) * 2) ; layer('planks', m * 4 + g * .5, .78 * (1 + (pid(j, 4) - .5) * .30 + g * .045 + ring * .02) * (.55 + .45 * m), .6)
# 4 wood boards vertical, rougher (barn, crates)
b = 5; f = (U * b) % 1; i = np.floor(U * b).astype(int); e = np.minimum(f, 1 - f) * S / b; m = sm(1.5, 5, e); g = noise(45, 21, 3, sx=.28, sy=6); nails = sum(np.exp(-(((f - .5) * S / b) ** 2 + (Y - y) ** 2) / 9) for y in (40, S - 40)); layer('boards', m * 6 + g * 1.0 - nails * 3, .8 * (1 + (pid(i, 5) - .5) * .25 + g * .08) * (.5 + .5 * m) * (1 - nails * .5), .85)
# 5 shingles
rows = 10; rh = S / rows; r = np.floor(Y / rh).astype(int); cols = 8; cw = S / cols; sh = pid(r, 31) * cw; sh = (r % 2) * cw * .5; c = np.floor((X + sh) / cw).astype(int) % cols; fx = np.minimum((X + sh) % cw, cw - (X + sh) % cw); fy = (Y % rh) / rh; i = r * 53 + c; drop = (pid(i, 6) - .5) * .16; m = sm(1, 3.5, fx); lip = sm(.98, .90, fy + drop * .5); layer('shingle', fy * 8 * m + n3 * .5, .8 * (1 + (pid(i, 7) - .5) * .34 + n3 * .03) * (.62 + .38 * m) * (.55 + .45 * sm(0, .16, fy)), .85)
# 6 stone blocks
d, i, r, c = grid(6, 4, .5); d = d + n2 * 4 + n3 * 1.2; m = sm(3, 11, d); h = m * 9 + n3 * .9 + noise(14, 41) * 1.2 * m; layer('stone', h, .74 * (1 + (pid(i, 13) - .5) * .28 + noise(6, 42) * .05 + n3 * .02) * (.5 + .5 * m), .9)
# 7 concrete
cr = np.abs(noise(5, 51, 3)); crack = np.exp(-(cr / .02) ** 2) * (noise(3, 52) > .8); layer('concrete', n3 * .35 + noise(16, 53) * .5 - crack * 3, paint(np.full((S, S), .80), .045, .03) * (1 - crack * .35), .9)
# 8 corrugated metal
f = np.sin(U * 16 * 2 * np.pi); scr = noise(80, 61, 2, sx=.3, sy=5); layer('corrugated', f * 7, .82 * (1 + f * .10 + scr * .03 + n1 * .03), .5)
# 9 metal panels with rivets
d, i, r, c = grid(2, 2, 0); m = sm(1.5, 4, d); riv = np.zeros((S, S))
for a in range(2):
    for q in np.linspace(18, 238, 5):
        for (x, y) in ((a * 256 + q, 14), (a * 256 + q, 242), (a * 256 + q, 270), (a * 256 + q, 498), (a * 256 + 14, q), (a * 256 + 242, q), (a * 256 + 14, q + 256), (a * 256 + 242, q + 256)): riv = np.maximum(riv, sm(6, 3, np.hypot(X - x, Y - y)))
layer('panel', m * 3 + riv * 3, .82 * (1 + (pid(i, 15) - .5) * .06 + scr * .025 + n1 * .03) * (.6 + .4 * m) * (1 + riv * .08), .42)
# 10 tiles (bath/kitchen)
d, i, r, c = grid(8, 8, 0); m = sm(1.5, 4, d); layer('tiles', m * 4, (.93 * (1 + (pid(i, 16) - .5) * .06)) * (.72 + .28 * m), .18 + .5 * (1 - m))
# 11 checker floor
ck = ((r + c) % 2); layer('checker', m * 3, (np.where(ck, .92, .42) * (1 + (pid(i, 17) - .5) * .05)) * (.8 + .2 * m), .25)
# 12 carpet
layer('carpet', noise(120, 71, 2) * 1.2, .8 * (1 + noise(120, 72, 1) * .06 + n1 * .03), .98)
# 13 wallpaper: soft stripes with a small motif
st = sm(-.2, .2, np.sin(U * 8 * 2 * np.pi)); mx = ((U * 8) % 1 - .25) ; my = ((V * 8 + np.floor(U * 8) * .5) % 1 - .5); mot = np.exp(-((mx / .09) ** 2 + (my / .13) ** 2)); layer('wallpaper', n3 * .15, .90 * (1 - st * .07 - mot * .10 + n1 * .015), .85)
# 14 logs (horizontal round logs)
b = 6; f = (V * b) % 1; i = np.floor(V * b).astype(int); g = noise(50, 81, 3, sx=6, sy=.4); prof = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)); layer('logs', prof * 26 + g * 1.0, .78 * (1 + (pid(i, 18) - .5) * .2 + g * .07) * (.45 + .55 * prof ** .7), .85)
# 15 asphalt
layer('asphalt', noise(150, 91, 2) * .9, .62 * (1 + noise(150, 92, 1) * .10 + n1 * .05), .92)
# 16 dirt path / 17 grass ground / 18 sand / 19 rock cliff
d1, d2, i = cells([(rng.random() * S, rng.random() * S) for _ in range(90)]); peb = sm(3, 9, d2 - d1) * (pid(i, 19) > .72); layer('dirt', noise(20, 95) * 1.6 + peb * 5, .78 * (1 + noise(8, 96) * .07 + noise(50, 97) * .04 + peb * .10), .95)
bl = np.zeros((S, S)); im = Image.new('L', (S, S), 110); dr = ImageDraw.Draw(im); R = np.random.default_rng(5)
for k in range(5200):
    x, y = R.random(2) * S; a_ = -np.pi / 2 + R.normal() * .55; l = 9 + R.random() * 15; w = 2 + int(R.random() * 2); t = int(np.clip(150 + R.normal() * 42 - 25 * (k < 2600), 40, 250)); x2 = x + np.cos(a_) * l; y2 = y + np.sin(a_) * l
    for ox in (-S, 0, S):
        for oy in (-S, 0, S): dr.line((x + ox, y + oy, x2 + ox, y2 + oy), fill=t, width=w)
bl = np.asarray(im.filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255; layer('grass', bl * 9, .60 + bl * .42 + n1 * .02, .95, k=.6)
layer('sand', np.sin((V * 14 + noise(3, 101, 2) * .55) * 2 * np.pi) * 1.4 + noise(120, 102, 1) * .5, .92 * (1 + noise(120, 103, 1) * .02 + n1 * .03), .95)
w = noise(2.2, 111, 3) * 40; d1, d2, i = cells([(rng.random() * S, rng.random() * S) for _ in range(26)]); dd = (d2 - d1); fac = pid(i, 23); h = sm(0, 26, dd) * 16 + fac * 14 + noise(12, 112, 3) * 2.2; layer('rock', h, .74 * (1 + (fac - .5) * .26 + noise(6, 113) * .06) * (.62 + .38 * sm(0, 14, dd)), .9)
NAMES = list(L); os.makedirs(OUT, exist_ok=True)
A = np.concatenate([L[k][0] for k in NAMES], 0); Bn = np.concatenate([L[k][1] for k in NAMES], 0)
Image.fromarray((A * 255).round().astype(np.uint8)).save(OUT + 'tex_a.webp', quality=86, method=5); Image.fromarray((Bn * 255).round().astype(np.uint8)).save(OUT + 'tex_n.webp', quality=88, method=5); print(NAMES, os.path.getsize(OUT + 'tex_a.webp') // 1024, os.path.getsize(OUT + 'tex_n.webp') // 1024)
c = Image.new('RGB', (7 * 240, 3 * 240))
for k, n in enumerate(NAMES): c.paste(Image.fromarray((L[n][0] * 255).astype(np.uint8)).resize((236, 236)), ((k % 7) * 240, (k // 7) * 240))
c.save('/tmp/claude-0/s/552883659600/scratchpad/shots/tex.png')
