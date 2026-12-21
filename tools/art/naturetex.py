import numpy as np, math
S = '/tmp/claude-0/s/552883659600/scratchpad/'; rng = np.random.default_rng(4)
# ---- texture layers: colour (dilated) and alpha as separate halves of one image
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ND
SRC = ['Bark_NormalTree', 'Leaves_NormalTree_C', 'Leaf_Pine_C', 'Leaves_TwistedTree_C', 'Bark_TwistedTree', 'Leaves', 'Flowers', 'Rocks_Diffuse', 'Grass', 'Bark_DeadTree', 'Mushrooms', None]
Z = 512; sheet = Image.new('RGB', (Z * 2, Z * len(SRC)))
for k, n in enumerate(SRC):
    if n: im = Image.open(S + 'dl/ng/%s.png' % n).convert('RGBA').resize((Z, Z), Image.LANCZOS)
    else:  # palm frond: stem with leaflets
        im = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        for q in range(46):
            y = 1000 - q * 21; ln = 480 * math.sin(math.pi * min(1, .15 + q / 46 * .85)) ** .5; 
            for sd in (-1, 1): c = int(150 + rng.random() * 60); d.polygon([(512, y), (512 + sd * ln * .55, y - 60 - 16), (512 + sd * ln, y - 130), (512 + sd * ln * .5, y - 60 + 16), (512, y + 20)], fill=(int(c * .62), c, int(c * .32), 255))
        d.line((512, 1020, 512, 40), fill=(190, 200, 110, 255), width=16); im = im.resize((Z, Z), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32); al = a[..., 3] / 255
    if al.min() > .9: al[:] = 1; rgb = a[..., :3]
    else:
        m = al > .5; ix = ND.distance_transform_edt(~m, return_distances=False, return_indices=True); rgb = a[..., :3][ix[0], ix[1]]
    if n in ('Leaves_NormalTree_C', 'Leaves_TwistedTree_C', 'Leaf_Pine_C'):  # grey so that the game can tint them
        L = rgb @ [.3, .59, .11]; L = L / (L[al > .5].mean() + 1e-6) * 150; rgb = np.stack([L, L, L], -1)
    print(n, al.mean(), rgb.reshape(-1, 3).mean(0)); sheet.paste(Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)), (0, k * Z)); sheet.paste(Image.fromarray((np.stack([al] * 3, -1) * 255).astype(np.uint8)), (Z, k * Z))
sheet.save(S + 'art/out/tex_nature.webp', quality=88, method=5); sheet.resize((sheet.width // 4, sheet.height // 4)).save(S + 'shots/naturetex.png')
