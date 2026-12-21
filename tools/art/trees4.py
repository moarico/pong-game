# Step 4: packs the pictures into one 1024 sheet per layer (cut-outs carry their mask beside the colours).
import numpy as np, json, sys, os, math
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt
TR, IMGS, BARK, OUT = sys.argv[1:]; J = json.load(open(IMGS)); os.makedirs(OUT, exist_ok=True); F = lambda p, s: np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
def fill(c, a, t=.5):
    i = distance_transform_edt(a < t, return_distances=False, return_indices=True); return c[i[0], i[1]] if (a >= t).any() else c
def save(k, c, a=None):
    if a is not None: c = np.concatenate([c, np.repeat(a[..., None], 3, 2)], 1)
    Image.fromarray((np.clip(c, 0, 1) * 255).round().astype(np.uint8)).save(f'{OUT}/{k:02d}.webp', quality=80, method=5)
def grade(c, sat, mul): l = c @ np.array([.3, .59, .11], np.float32); return np.clip((l[..., None] + (c - l[..., None]) * sat) * np.array(mul, np.float32), 0, 1)
G = {'A': (.85, (1.10, 1.02, .85)), 'B': (.95, (1.15, 1.15, 1.0)), 'C': (.80, (1, 1.02, 1)), 'P': (.9, (.95, 1, .95)), 'Q': (.9, (.95, 1, .95)), 'D': (.8, (1.1, 1, .85)), 'S': (.85, (1, 1, .95))}
def cut(p, s, g): r = np.asarray(Image.open(p).convert('RGBA').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255; a = r[..., 3]; return grade(fill(r[..., :3], a, .6), *g), a
for k in range(5): save(k, F(next(iter(J[str(k)].values())), 1024))
def four(k, d, cuts=False):
    c = np.zeros((1024, 1024, 3), np.float32); a = np.zeros((1024, 1024), np.float32)
    for q in range(4):
        if q not in d: continue
        y, x = (q // 2) * 512, (q % 2) * 512; r = d[q]; c[y:y + 512, x:x + 512], a[y:y + 512, x:x + 512] = r if isinstance(r, tuple) else (r, 1)
    save(k, c, a if cuts else None)
q4 = lambda k: {int(q): F(p, 512) for q, p in J[str(k)].items()}
four(5, q4(5)); four(6, {**q4(6), 3: F(BARK, 512)}); four(15, q4(15))
for k, key in ((7, 'A'), (8, 'B'), (9, 'C'), (10, 'P'), (11, 'S')): four(k, {q: cut(f'{TR}/{key}_c{q}.png', 512, G[key]) for q in range(4)}, True)
four(12, {q: cut(f'{TR}/{x}_far.png', 512, G[x]) for q, x in enumerate('ABCP')}, True); four(13, {q: cut(f'{TR}/{x}_far.png', 512, G[x]) for q, x in enumerate('QDS')}, True)
# palm frond
R = 2048; im = Image.new('RGB', (R, R), (70, 84, 34)); mk = Image.new('L', (R, R), 0); d = ImageDraw.Draw(im); m = ImageDraw.Draw(mk); rng = np.random.default_rng(2)
for i in range(118):
    t = i / 117; y = R * (.985 - .93 * t); L = R * .47 * math.sin(math.pi * min(1, .16 + t * .80)) ** .7
    for s in (-1, 1):
        ln = L * rng.uniform(.86, 1.04); an = math.radians(58 - 42 * t + rng.normal() * 5); ex = R / 2 + s * ln * math.sin(an + .35); ey = y - ln * math.cos(an + .35) * .55; w = R * .0068; v = rng.uniform(.75, 1.2); g = np.array([88, 104, 44]) * v if rng.random() > .1 else np.array([142, 120, 66]) * v
        mx, my = (R / 2 + ex) / 2, (y + ey) / 2 - ln * .05
        for k, (o, sh) in enumerate(((0, 1), (w * .55, .72))): P = [(R / 2, y - w + o), (mx, my - w + o), (ex, ey), (mx, my + w), (R / 2, y + w)]; d.polygon(P, fill=tuple(int(min(255, c * sh)) for c in g)); m.polygon(P, fill=255)
d.polygon([(R / 2 - 16, R), (R / 2 + 16, R), (R / 2 + 3, R * .04), (R / 2 - 3, R * .04)], fill=(150, 138, 84)); m.polygon([(R / 2 - 16, R), (R / 2 + 16, R), (R / 2 + 3, R * .04), (R / 2 - 3, R * .04)], fill=255)
a = np.asarray(mk.resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255; c = np.asarray(im.resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255; save(14, fill(c, a, .9), a)
D = {}
for q, p in J['16'].items(): c = F(p, 512); a = np.clip((c.max(2) - .02) / .06, 0, 1); D[int(q)] = (grade(fill(c, a, .95), .85, (1.05, 1, .9)), a)
D[3] = (np.tile(np.array([.56, .47, .27], np.float32), (512, 512, 1)) * (.8 + .4 * np.linspace(0, 1, 512)[None, :, None]).astype(np.float32), 1.); four(16, D, True)
