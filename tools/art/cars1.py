# Step 1: collects the cars' materials into shared texture layers (colour, and normal + roughness + metalness).
import json, struct, sys, io, os, hashlib, numpy as np
from PIL import Image
SRC, OUT, PLAN = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); L = []; plan = {}
for n in sys.argv[4:]:
    b = open(f'{SRC}/{n}.glb', 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + l]); B = b[28 + l:]; plan[n] = {}
    def im(t):
        if t is None: return None
        i = g['images'][g['textures'][t['index']]['source']]; v = g['bufferViews'][i['bufferView']]; o = v.get('byteOffset', 0); return B[o:o + v['byteLength']]
    for m in g['materials']:
        r = m.get('pbrMetallicRoughness', {}); c, mr, nr = im(r.get('baseColorTexture')), im(r.get('metallicRoughnessTexture')), im(m.get('normalTexture')); k = lambda d: hashlib.md5(d).hexdigest() if d else None; f = [round(x, 2) for x in r.get('baseColorFactor', [1, 1, 1, 1])[:3]]
        if not c: f = [1, 1, 1]
        mf, rf = r.get('metallicFactor', 1), r.get('roughnessFactor', 1); key = (k(c), k(mr), k(nr), tuple(f), *((round(mf, 1), round(rf, 1)) if not mr else (1, 1)))
        glass = 'GLASS' in m['name']; 
        if 'BADGES' in m['name'] or glass: plan[n][m['name']] = -1; print(n, m['name'], 'skip'); continue
        sm = np.asarray(Image.open(io.BytesIO(c)).convert('RGB').resize((64, 64))).astype(float) / 255 if c else None  # nearly the same picture shares a layer
        i = next((i for i, x in enumerate(L) if (not c and not x[1]) or (c and x[1] and np.abs(x[8] - sm).mean() < .035)), None)
        if i is None: i = len(L); L.append((key, c, mr, nr, f, mf, rf, n + ':' + m['name'], sm))
        plan[n][m['name']] = i; print(n, m['name'], '->', i, 'tex' if c else 'PAINT', 'MR' if mr else (mf, rf), 'N' if nr else '')
O = lambda d, s: np.asarray(Image.open(io.BytesIO(d)).convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
for i, (key, c, mr, nr, f, mf, rf, nm, _) in enumerate(L):
    a = O(c, 1024) if c else np.ones((1024, 1024, 3), np.float32); a = np.clip(a ** 2.2 * np.array(f), 0, 1) ** (1 / 2.2); Image.fromarray((a * 255).round().astype(np.uint8)).save(f'{OUT}/{i:02d}_c.webp', quality=80, method=5)
    q = O(mr, 512) if mr else None; rough = q[..., 1] * rf if mr else np.full((512, 512), rf); metal = q[..., 2] * mf if mr else np.full((512, 512), mf); N = O(nr, 512) if nr else np.full((512, 512, 3), .5, np.float32)
    x = np.stack([N[..., 0], N[..., 1], np.where(metal > .5, .55 + rough * .45, rough * .45)], 2); Image.fromarray((np.clip(x, 0, 1) * 255).round().astype(np.uint8)).save(f'{OUT}/{i:02d}_n.webp', quality=82, method=5)
json.dump({'plan': plan, 'n': len(L), 'paint': [i for i, x in enumerate(L) if not x[1]]}, open(PLAN, 'w')); print(len(L), 'layers')
