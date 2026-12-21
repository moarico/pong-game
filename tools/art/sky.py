# Golden hour sky (Poly Haven, CC0): upper half of the panorama, x/(1+x) coded so 8 bits hold its range.
import numpy as np, sys
from PIL import Image
a = np.load(sys.argv[1]).astype(np.float32)[:1040]; a = np.nan_to_num(np.clip(a, 0, 30), posinf=30)
sun = 220.3 / 360 * 4096; a = np.roll(a, int(2048 - sun), 1)  # sun in the middle column
top = a[:300].reshape(-1, 3).mean(0); hor = a[930:1010].mean((0, 1)); print('zenith', top, 'horizon', hor, 'sunside', a[850:1000, 1800:2300].mean((0, 1)), 'far', a[850:1000, :300].mean((0, 1)))
a = a[:1024]; t = np.sqrt(a / (1 + a)); Image.fromarray((np.clip(t, 0, 1) * 255).round().astype(np.uint8)).save(sys.argv[2], quality=90, method=5)
