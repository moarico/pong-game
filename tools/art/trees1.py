# Step 1: reads a scanned tree, groups its leaves into clusters and saves what step 2 renders and step 3 builds from.
import numpy as np, json, sys, os
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.cluster.vq import kmeans2
from scipy.spatial import cKDTree
SRC, OUT = sys.argv[1:3]
T = {  # node, leaf materials, trunk materials, scale, clusters near / mid
    'A': ('tree_small_02', 'tree_small_02_LOD0', ['leaves'], ['trunk', 'branches'], 2.0, 120, 34),
    'B': ('jacaranda_tree', 'jacaranda_tree_LOD0', ['leaves'], ['trunk', 'branches'], .56, 150, 40),
    'C': ('island_tree_01', 'island_tree_01_LOD0', ['leaves'], ['island_tree_01', 'branches'], 1.75, 120, 34),
    'P': ('fir_tree_01', 'fir_tree_01_a_LOD0', ['twig'], ['trunk', 'bark'], .80, 150, 44),
    'Q': ('fir_tree_01', 'fir_tree_01_b_LOD0', ['twig'], ['trunk', 'bark'], .85, 130, 40),
    'D': ('fir_tree_01', 'fir_tree_01_c_LOD0', ['twig'], ['trunk', 'bark', 'dead'], .85, 60, 24),
    'S': ('searsia_lucida', 'searsia_lucida_a_LOD0', ['leaves', 'twigs'], ['searsia_lucida'], .95, 34, 10),
}
def load(name):
    d = f'{SRC}/{name}'; g = json.load(open(f'{d}/{name}.gltf')); B = [np.memmap(f'{d}/{b["uri"]}', np.uint8, 'r') for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); return np.frombuffer(B[v['buffer']], t, a['count'] * k, o).reshape(-1, k)
    return g, acc, d
for key in sys.argv[3:]:
    name, node, leaf, wood, sc, K0, K1 = T[key]; g, acc, d = load(name); n = next(q for q in g['nodes'] if q.get('name') == node); out = {}
    def tex(m): return f"{d}/{g['images'][g['textures'][g['materials'][m]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['uri']}"
    L, W = [], []
    for p in g['meshes'][n['mesh']]['primitives']:
        mn = g['materials'][p['material']]['name'].replace(name, '') or name; a = p['attributes']; q = dict(P=acc(a['POSITION']) * sc, U=acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else acc(a['POSITION'])[:, :2] * .5, I=acc(p['indices']).reshape(-1, 3).astype(np.int64), tex=tex(p['material']), n=mn)
        (L if any(k in mn for k in leaf) else W if any(k in mn for k in wood) or mn == name else []).append(q)
    P = []; U = []; I = []; TX = []; C = []; base = 0; cb = 0
    for q in L:
        nv = len(q['P']); e = q['I']; _, lab = connected_components(coo_matrix((np.ones(len(e) * 2, np.uint8), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), (nv, nv)), directed=False)
        P.append(q['P']); U.append(q['U']); I.append(e + base); C.append(lab[e[:, 0]] + cb); base += nv; cb += lab.max() + 1
    P = np.concatenate(P); U = np.concatenate(U); I = np.concatenate(I); C = np.concatenate(C); fc = P[I].mean(1); cnt = np.bincount(C, minlength=cb); cen = np.stack([np.bincount(C, fc[:, k], cb) for k in range(3)], 1) / np.maximum(cnt, 1)[:, None]
    ok = cnt > 0; w = cnt[ok]; cen0 = cen[ok]; rng = np.random.default_rng(3); smp = cen0[rng.choice(len(cen0), min(20000, len(cen0)), p=w / w.sum())]
    for lod, K in ((0, K0), (1, K1)):
        ctr, lb = kmeans2(smp, K, minit='++', seed=2); dd = np.linalg.norm(smp - ctr[lb], axis=1); rad = np.array([np.percentile(dd[lb == i], 88) if (lb == i).sum() > 3 else 0 for i in range(K)]); num = np.bincount(lb, minlength=K); out[f'c{lod}'] = ctr; out[f'r{lod}'] = rad; out[f'n{lod}'] = num
    # four full clusters to photograph
    ctr, rad, num = out['c0'], out['r0'], out['n0']; good = np.argsort(-(num / np.maximum(rad, .05) ** 1.2)); pick = [good[0]]
    for i in good[1:]:
        if min(np.linalg.norm(ctr[i] - ctr[j]) for j in pick) > rad.mean() * 2.2: pick.append(i)
        if len(pick) == 4: break
    while len(pick) < 4: pick.append(good[len(pick)])
    _, near = cKDTree(ctr).query(cen); S = []
    for c, i in enumerate(pick):
        m = near[C] == i; f = I[m]; vs, idx = np.unique(f, return_inverse=True); out[f's{c}_P'] = P[vs] - ctr[i]; out[f's{c}_U'] = U[vs]; out[f's{c}_I'] = idx.reshape(-1, 3); S.append((float(np.percentile(np.abs(P[f].reshape(-1, 3) - ctr[i]).max(1), 98)), int(m.sum())))
        for wi, q in enumerate(W):
            if 'branch' in q['n'] or 'bark' in q['n']:
                fc2 = q['P'][q['I']].mean(1); m = np.linalg.norm(fc2 - ctr[i], axis=1) < rad[i] * 1.0; f = q['I'][m]; vs, idx = np.unique(f, return_inverse=True); out[f'w{c}_P'] = q['P'][vs] - ctr[i]; out[f'w{c}_U'] = q['U'][vs]; out[f'w{c}_I'] = idx.reshape(-1, 3); out['wtex'] = q['tex']
    out['size'] = np.array([s[0] for s in S]); out['ltex'] = L[0]['tex']
    # wood that is worth real geometry
    for k, q in enumerate(W):
        e = q['I']; nv = len(q['P']); _, lab = connected_components(coo_matrix((np.ones(len(e) * 2, np.uint8), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), (nv, nv)), directed=False); lf = lab[e[:, 0]]; nl = lab.max() + 1
        if nl > 40: lo = np.full((nl, 3), 9e9); hi = -lo; np.minimum.at(lo, lab, q['P']); np.maximum.at(hi, lab, q['P']); sz = np.linalg.norm(hi - lo, axis=1); keep = np.argsort(-sz)[:60]; m = np.isin(lf, keep)
        else: m = np.ones(len(e), bool)
        f = e[m]; vs, idx = np.unique(f, return_inverse=True); out[f'k{k}_P'] = q['P'][vs]; out[f'k{k}_U'] = q['U'][vs]; out[f'k{k}_I'] = idx.reshape(-1, 3); out[f'k{k}_tex'] = q['tex']; out[f'k{k}_n'] = q['n']
    out['nk'] = len(W); step = max(1, cb // 260000)  # the whole crown, thinned, for the far picture
    m = C % step == 0; f = I[m]; vs, idx = np.unique(f, return_inverse=True); out['a_P'] = P[vs]; out['a_U'] = U[vs]; out['a_I'] = idx.reshape(-1, 3); out['step'] = step; np.savez(f'{OUT}/{key}.npz', **out)
    print(key, 'leaves', cb, 'step', step, 'far tris', len(f), 'cluster size', np.round(out['size'], 2), 'rad', rad.mean().round(2), [(out[f'k{k}_n'], len(out[f'k{k}_I'])) for k in range(len(W))], 'H', P[:, 1].max().round(1))
