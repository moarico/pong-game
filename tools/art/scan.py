# Photo-scanned surfaces (Poly Haven, CC0) -> one colour and one normal+roughness image per layer, 1024 px.
# Colours are divided by their own average so the game's tints give the final hue; row 0 is the bottom edge.
import numpy as np, os, sys
from PIL import Image
from scipy import ndimage as ND
SRC, OLD, OUT = sys.argv[1:4]; Z = 1024; os.makedirs(OUT, exist_ok=True)
def im(n, k, mode): 
    p = f'{SRC}/{n}/{k}.jpg'
    return np.asarray(Image.open(p).convert(mode).resize((Z, Z), Image.LANCZOS), np.float32) / 255 if os.path.exists(p) else None
lin = lambda s: np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
srgb = lambda l: np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 0, None) ** (1 / 2.4) - .055)
# name, source, rotate, mean albedo (linear), contrast, normal strength, rough bias
L = [('plaster', 'plastered_wall', 0, .74, 1.3, 1, 0), ('siding', 'white_planks_clean', 1, .72, 1.2, 1, 0), ('brick', 'red_brick', 0, .50, 1, 1, 0), ('planks', 'weathered_planks', 0, .50, .9, 1, 0), ('boards', 'wood_planks_grey', 0, .52, 1, 1, 0),
     ('shingle', 'grey_roof_01', 0, .50, 1, 1, 0), ('stone', 'stone_wall', 0, .50, 1, 1, 0), ('concrete', 'brushed_concrete', 0, .56, 1, 1, 0), ('corrugated', 'corrugated_iron', 0, .62, 1, 1, .1), ('panel', 'green_metal_rust', 0, .62, .7, .8, .05),
     ('tiles', 'long_white_tiles', 0, .74, 1, 1, 0), ('checker', 'checkered_pavement_tiles', 0, .42, 1, 1, -.1), ('carpet', 'dirty_carpet', 0, .55, .7, 1, .1), ('wallpaper', 'beige_wall_001', 0, .74, 1, 1, 0), ('logs', None, 0, .5, 1, 1, 0),
     ('asphalt', 'asphalt_04', 0, .34, .9, 1, 0), ('dirt', 'dirt', 0, .5, 1, 1, 0), ('grass', 'leafy_grass', 0, .5, .8, 1, 0), ('sand', 'coast_sand_01', 0, .6, .8, 1, 0), ('rock', 'rock_face_03', 0, .5, 1, 1, 0),
     ('leaves', 'forest_leaves_02', 0, .5, .9, 1, 0), ('paving', 'concrete_pavement', 0, .52, 1, 1, 0), ('glass', None, 0, .5, 1, 1, 0)]
sheet = Image.new('RGB', (6 * 260, 4 * 260))
for k, (name, src, rot, mean, con, ns, rb) in enumerate(L):
    if name == 'glass': c = np.full((Z, Z, 3), .5, np.float32); n = np.dstack([np.full((Z, Z, 2), .5), np.full((Z, Z), .04)])
    elif name == 'logs':  # round logs: own shape, scanned grain
        g = im('rough_wood', 'Diffuse', 'RGB'); g = np.rot90(g); V = (np.arange(Z) + .5)[:, None] / Z * np.ones((1, Z)); f = (V * 6) % 1; pr = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)); c = lin(g); c = c / c.mean((0, 1)); c = c * (.28 + .9 * pr ** .6)[..., None]; c = c / c.mean() * mean
        ny = (2 * f - 1) * .8; nr = np.rot90(im('rough_wood', 'nor_gl', 'RGB')); n = np.dstack([nr[..., 1], np.clip(.5 + ny * .5 + (nr[..., 0] - .5) * .5, 0, 1), np.full((Z, Z), .85)])
    else:
        c = lin(im(src, 'Diffuse', 'RGB')); n = im(src, 'nor_gl', 'RGB').copy(); r = im(src, 'Rough', 'L'); ao = im(src, 'AO', 'L'); r = np.full((Z, Z), .8) if r is None else r
        low = np.stack([ND.gaussian_filter(c[..., q], 160, mode='wrap') for q in range(3)], -1); c = c / low * (.65 + .35 * low / low.mean((0, 1)))  # even out large stains so repeats do not show
        c = c / c.mean((0, 1)); c = np.clip(c, 0, None) ** con
        if ao is not None: c *= (.45 + .55 * ao)[..., None]
        c = c / c.mean((0, 1)) * mean; n = np.dstack([.5 + (n[..., :2] - .5) * ns, np.clip(r + rb, .04, 1)])
        if rot: c = np.rot90(c); n = np.rot90(n).copy(); a, b = n[..., 0].copy(), n[..., 1].copy(); n[..., 0] = 1 - b; n[..., 1] = a
        c = c[::-1]; n = n[::-1]
    A = Image.fromarray((np.clip(srgb(np.clip(c, 0, 1)), 0, 1) * 255).round().astype(np.uint8)); B = Image.fromarray((np.clip(n, 0, 1) * 255).round().astype(np.uint8))
    A.save(f'{OUT}/{k:02d}_c.webp', quality=80, method=4); B.save(f'{OUT}/{k:02d}_n.webp', quality=82, method=4); sheet.paste(A.resize((256, 256)).transpose(1), ((k % 6) * 260, (k // 6) * 260))
sheet.save(OUT + '/../sheet.jpg'); print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6)
