# Furniture step 1: every picture onto shared 1024 sheets. usage: home1.py <models> <work> <first layer>
import json, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image; from home_spec import SPEC
S, W, L0 = sys.argv[1], sys.argv[2], int(sys.argv[3]); os.makedirs(W, exist_ok=True); size = {}; info = {}
for n, (_, _, px, parts) in SPEC.items():
    for i, q in enumerate(parts): size[q[0]] = max(size.get(q[0], 0), px if i == 0 else 256)
jobs = []
for n, px in size.items():
    g = json.load(open(f'{S}/{n}/{n}.gltf')); info[n] = {}
    use = {}
    for m in g['meshes']:
        for p in m['primitives']: use[p['material']] = use.get(p['material'], 0) + g['accessors'][p['indices']]['count']
    for k, (i, c) in enumerate(sorted(use.items(), key=lambda t: -t[1])):
        m = g['materials'][i]; b = m.get('pbrMetallicRoughness', {})
        if m.get('alphaMode') == 'BLEND' or 'glass' in m['name'].lower(): info[n][m['name']] = None; continue
        if 'baseColorTexture' not in b: info[n][m['name']] = dict(flat=[*b.get('baseColorFactor', [.6, .6, .6, 1])[:3], b.get('roughnessFactor', .5), b.get('metallicFactor', 0)]); continue
        jobs.append((px if k == 0 else px // 2, n, i, m))
jobs.sort(key=lambda j: -j[0]); C, X, used = [], [], []
def spot(px):  # biggest first, onto a grid of 128s
    k = px // 128
    for s in range(20):
        if s == len(C): C.append(np.full((1024, 1024, 3), 90, np.uint8)); X.append(np.full((512, 512, 3), 128, np.uint8)); used.append(np.zeros((8, 8), bool))
        for y in range(0, 8, k):
            for x in range(0, 8, k):
                if not used[s][y:y+k, x:x+k].any(): used[s][y:y+k, x:x+k] = 1; return s, x * 128, y * 128
for px, n, i, m in jobs:
    g = json.load(open(f'{S}/{n}/{n}.gltf')); im = lambda t: Image.open(f"{S}/{n}/{g['images'][g['textures'][t['index']]['source']]['uri']}").convert('RGB') if t else None
    b = m['pbrMetallicRoughness']; s, x, y = spot(px); C[s][y:y+px, x:x+px] = np.asarray(im(b['baseColorTexture']).resize((px, px), Image.LANCZOS)); h = px // 2; r = im(b.get('metallicRoughnessTexture')); q = im(m.get('normalTexture'))
    r = np.asarray(r.resize((h, h), Image.LANCZOS)) / 255 if r else np.full((h, h, 3), .5) * [1, 1, 0]; q = np.asarray(q.resize((h, h), Image.LANCZOS)) if q else np.full((h, h, 3), 128)
    ro = r[..., 1] * b.get('roughnessFactor', 1); me = r[..., 2] * b.get('metallicFactor', 1); X[s][y//2:y//2+h, x//2:x//2+h] = np.stack([q[..., 0], q[..., 1], np.clip(np.where(me > .5, .55 + ro * .45, ro * .45), 0, 1) * 255], 2).round()
    info[n][m['name']] = dict(lay=L0 + s, x=x / 1024, y=y / 1024, w=px / 1024)
for s in range(len(C)): Image.fromarray(C[s]).save(f'{W}/{L0+s:02d}_c.webp', quality=82, method=5); Image.fromarray(X[s]).save(f'{W}/{L0+s:02d}_n.webp', quality=84, method=5)
json.dump(info, open(W + '/info.json', 'w')); print('sheets', len(C), 'pictures', len(jobs))
