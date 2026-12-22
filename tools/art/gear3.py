# Step 3: the sheets, numbered in pack order, as webp.
import json, sys, os
from PIL import Image
raw, tex = sys.argv[1:3]
for i, n in enumerate(json.load(open(tex + '/order.json'))):
    for k, q in (('c', 82), ('n', 84)): Image.open(f'{raw}/{n}_{k}.png').save(f'{tex}/{i:02d}_{k}.webp', quality=q, method=5)
