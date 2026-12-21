# Bakes -> game files: models/*.bin and textures/*.webp in the repo's assets folder.
import numpy as np, os, shutil, glob
from PIL import Image
O = '/tmp/claude-0/s/552883659600/scratchpad/art/out/'; R = '/home/user/pong-game/assets/'; os.makedirs(R + 'models', exist_ok=True); os.makedirs(R + 'textures', exist_ok=True)
N = 'rookie track ops ranger bolt scout nova striker huntress hex'.split()
for n in N:
    c = Image.open(O + n + '_color.png').convert('RGB'); c.save(R + 'textures/%s_c.webp' % n, quality=86, method=6)
    nr = np.asarray(Image.open(O + n + '_pbr.png').convert('RGB')).astype(np.float32) / 255; r = np.asarray(Image.open(O + n + '_rough.png').convert('L')).astype(np.float32) / 255
    metal = r >= .5; lum = np.asarray(c).astype(np.float32).max(-1) / 255; glow = (r < .01) & (lum > .12); r = np.where((r < .01) & ~glow, .35, r); code = np.where(glow, 0, np.where(metal, .60 + .40 * (r - .5) * 2, .08 + .34 * r * 2))
    Image.fromarray((np.stack([nr[..., 0], nr[..., 1], code], -1) * 255).round().astype(np.uint8)).save(R + 'textures/%s_n.webp' % n, quality=88, method=6)
    shutil.copy(O + n + '.bin', R + 'models/')
    print(n, [os.path.getsize(R + 'textures/%s_%s.webp' % (n, k)) // 1024 for k in 'cn'], 'metal', round(metal.mean(), 3), 'glow', round(glow.mean(), 4))
for f in ('tex_a', 'tex_n', 'tex_nature'): shutil.copy(O + f + '.webp', R + 'textures/')
for f in ('guns', 'anims', 'nature', 'props0', 'props1', 'props2'): shutil.copy(O + f + '.bin', R + 'models/')
