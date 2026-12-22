# Colour, normal, roughness and metal of every character in the game's layout. python3 -I people2.py <glb folder> <work folder> <assets folder> <name>...
import sys, json, struct, io, os, shutil, numpy as np
from PIL import Image
GLB, OUT, AS = sys.argv[1:4]
f01 = lambda im: np.asarray(im.convert('RGB')).astype(np.float32) / 255
lin = lambda c: np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92); srgb = lambda c: np.where(c > .0031308, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055, c * 12.92)
TUNE = {'robot': (1.25, 1.0), 'specops': (1.35, 1.0), 'sknight': (1.15, 1.0), 'engineer': (1.15, 1.0)} # brightness of very dark sheets
for n in sys.argv[4:]:
    b = open(f'{GLB}/{n}.glb', 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + l].decode('utf8', 'replace')); B = b[28 + l:]; J = json.load(open(f'{OUT}/{n}.json')); S = 1024
    def img(t):
        if not t: return None
        v = g['bufferViews'][g['images'][g['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(B[o:o + v['byteLength']]))
    C = np.zeros((S, S, 3), np.float32); N = np.full((S, S, 3), .5, np.float32); K = np.full((S, S), .3, np.float32)
    for m in g['materials']:
        if m['name'] not in J['mats']: continue
        (u0, v0, u1, v1), (x, y, w, h) = J['mats'][m['name']]; p = m.get('pbrMetallicRoughness', {}); sg = m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness')
        X0, Y0, X1, Y1 = int(max(0, x * S - 3)), int(max(0, (1 - y - h) * S - 3)), int(min(S, (x + w) * S + 3.99)), int(min(S, (1 - y) * S + 3.99)); XX, YY = np.meshgrid((np.arange(X0, X1) + .5) / S, 1 - (np.arange(Y0, Y1) + .5) / S); UU = u0 + (XX - x) / w * (u1 - u0); VV = 1 - (v0 + (YY - y) / h * (v1 - v0))
        def take(im, ss=2): # averaged samples, wrapping round
            if im is None: return None
            im = im.convert('RGB'); k = max(1, round((u1 - u0) / w * im.width / S)); im = im.resize((max(1, im.width // k), max(1, im.height // k)), Image.BOX); a = f01(im); H, W = a.shape[:2]; fx, fy = UU * W - .5, VV * H - .5; i, j = np.floor(fx).astype(int), np.floor(fy).astype(int); dx, dy = (fx - i)[..., None], (fy - j)[..., None]; q = lambda r, s: a[r % H, s % W]; return (q(j, i) * (1 - dx) + q(j, i + 1) * dx) * (1 - dy) + (q(j + 1, i) * (1 - dx) + q(j + 1, i + 1) * dx) * dy
        if sg:
            d = take(img(sg.get('diffuseTexture'))); d = lin(d) if d is not None else np.ones(UU.shape + (3,)); d = d * np.array(sg.get('diffuseFactor', [1, 1, 1, 1])[:3]); s = img(sg.get('specularGlossinessTexture'))
            if s is not None: gl = take(Image.merge('RGB', [s.convert('RGBA').split()[3]] * 3))[..., 0] * sg.get('glossinessFactor', 1); s = lin(take(s)) * np.array(sg.get('specularFactor', [1, 1, 1]))
            else: s = np.ones(d.shape) * np.array(sg.get('specularFactor', [1, 1, 1])) * .04; gl = np.full(UU.shape, sg.get('glossinessFactor', 1) * .5)
            mt = np.clip((s.max(-1) - .10) / .25, 0, 1); c = d * (1 - mt[..., None]) + np.maximum(s, d) * mt[..., None]; ro = 1 - gl
        else:
            c = take(img(p.get('baseColorTexture'))); c = (lin(c) if c is not None else np.ones(UU.shape + (3,))) * np.array(p.get('baseColorFactor', [1, 1, 1, 1])[:3]); r = take(img(p.get('metallicRoughnessTexture'))); mt = (r[..., 2] if r is not None else 1) * np.ones(UU.shape) * p.get('metallicFactor', 1); ro = (r[..., 1] if r is not None else 1) * np.ones(UU.shape) * p.get('roughnessFactor', 1)
        e = take(img(m.get('emissiveTexture'))); ef = np.array(m.get('emissiveFactor', [0, 0, 0])); e = lin(e) * (ef if ef.any() else 1) if e is not None else np.ones(UU.shape + (3,)) * ef; gw = e.max(-1) > .16; c = np.where(gw[..., None], e / (e.max(-1, keepdims=True) + 1e-6) * .9, c * TUNE.get(n, (1,))[0])
        nm = take(img(m.get('normalTexture'))); ro = np.clip(ro, .06, 1); sl = np.s_[Y0:Y1, X0:X1]; C[sl] = c; N[sl] = nm if nm is not None else (.5, .5, 1); K[sl] = np.where(gw, 0, np.where(mt > .5, .60 + .40 * ro, .08 + .34 * ro))
    T = AS + '/textures/'; Image.fromarray((np.clip(srgb(C), 0, 1) * 255).round().astype(np.uint8)).save(T + n + '_c.webp', quality=88, method=6); q = Image.fromarray((np.stack([N[..., 0], N[..., 1], np.zeros_like(K)], -1) * 255).round().astype(np.uint8)).resize((512, 512), Image.LANCZOS); q = np.asarray(q).copy(); q[..., 2] = (K[::2, ::2] * 255).round(); Image.fromarray(q).save(T + n + '_n.webp', quality=92, method=6); shutil.copy(f'{OUT}/{n}.bin', AS + '/models/')
    print(n, 'metal', round(float((K > .55).mean()), 2), 'glow', round(float((K < .02).mean()), 4), 'KB', [os.path.getsize(p) // 1024 for p in (T + n + '_c.webp', T + n + '_n.webp', AS + f'/models/{n}.bin')])
