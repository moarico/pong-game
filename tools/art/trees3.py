# Step 3 (inside Blender for its mesh simplifier): trees from real trunks plus photographed leaf clusters; rocks and small plants.
import bpy, sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import packlib
MOD, TR, OUT, IMG = sys.argv[sys.argv.index('--') + 1:]; rng = np.random.default_rng(4); out = packlib.Raw(); NL = 32.
def fnorm(P, I):
    key, inv = np.unique(np.round(P, 4), axis=0, return_inverse=True); inv = inv.reshape(-1); N = np.zeros((len(key), 3)); f = I.reshape(-1, 3); fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); [np.add.at(N, inv[f[:, k]], fn) for k in range(3)]; return N[inv]
def decimate(P, UV, I, target):
    P = np.asarray(P, float); UV = np.asarray(UV, float); I = np.asarray(I).reshape(-1)
    if len(I) // 3 <= target: return P, fnorm(P, I), UV, I
    key, first, inv = np.unique(np.round(P, 4), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); F = inv[I].reshape(-1, 3); ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); me = bpy.data.meshes.new('d'); me.from_pydata(P[first].tolist(), [], F[ok].tolist()); ul = me.uv_layers.new(name='u'); ul.data.foreach_set('uv', UV[I.reshape(-1, 3)[ok].reshape(-1)].reshape(-1).astype(np.float32)); me.validate(); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(me.polygons); m.use_collapse_triangulate = True; me.shade_smooth()
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); L = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('loops', L); vi = np.empty(len(e.loops), int); e.loops.foreach_get('vertex_index', vi); co = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', co); co = co.reshape(-1, 3); uv = np.empty(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); no = np.empty(len(e.loops) * 3); e.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
    r = (co[vi[L]], no[L], uv[L], np.arange(len(L))); bpy.data.objects.remove(o); return r
def join(parts):
    b = 0; I = []
    for p in parts: I.append(p[4] + b); b += len(p[0])
    return [np.concatenate([p[k] for p in parts]) for k in range(4)] + [np.concatenate(I)]
def quad(uv, q): uv = np.asarray(uv, float); uv = uv - np.floor(uv) * ((uv.max() > 1.02) | (uv.min() < -.02)); return np.clip(uv, .004, .996) * .5 + np.array([q % 2, q // 2]) * .5
def col(n, ao, wind, ph, lay): return np.stack([np.broadcast_to(ao, n), np.broadcast_to(wind, n), np.broadcast_to(ph, n), np.full(n, (lay + .5) / NL)], 1)
def solid(P, U, I, tgt, lay, q=None, wind=0., aoh=1.5):
    p, n, u, i = decimate(P, U, I, tgt); u = quad(u, q) if q is not None else u; return p, n, u, col(len(p), np.clip(.55 + p[:, 1] / aoh * .45, .55, 1), wind, 0, lay), i
def crown(D, lod, lay, planes, grow, flat=0.):
    C, R, W = D[f'c{lod}'], D[f'r{lod}'], D[f'n{lod}']; c0 = np.average(C, axis=0, weights=np.maximum(W, 1)); ext = np.percentile(np.abs(C - c0), 95, axis=0) + .3; ps = []; med = np.median(R[R > 0])
    for c, r, w in zip(C, R, W):
        if r <= 0: continue
        r = np.clip(r, med * .6, med * 1.7) * grow; v = (c - c0) / ext; ao = float(np.clip(.42 + .50 * np.linalg.norm(v) * (.6 + .4 * np.clip(v[1], -1, 1)), .30, 1)); ph = rng.random(); a0 = math.atan2(v[2], v[0]) + rng.normal() * .3; im = rng.integers(4); ps_n = v * .8 + np.array([0, .3, 0])
        for k in range(planes):
            a = a0 + math.pi / 2 + k * math.pi / planes + rng.normal() * .12; x = np.array([math.cos(a), 0, math.sin(a)]); y = np.array([0, 1., 0]); til = rng.normal() * .28 + flat; nz = np.cross(x, y); y = y * math.cos(til) + nz * math.sin(til); fl = rng.random() < .5; P, U, N = [], [], []
            for (i, j) in ((-1, -1), (1, -1), (-1, 1), (1, 1)): P.append(c + x * i * r + y * j * r); U.append([(i * (-1 if fl else 1) + 1) / 2, (1 - j) / 2]); N.append(ps_n + (x * i + y * j) * .45)
            ps.append((np.array(P), np.array(N), quad(np.clip(U, 0, 1), (im + k) % 4), col(4, [ao * .92, ao * .92, min(1, ao * 1.06), min(1, ao * 1.06)], .35 + .65 * min(1, np.linalg.norm(v)), ph, lay), np.array([0, 1, 2, 1, 3, 2])))
    return join(ps)
def far(key, lay, q, planes=3):
    s = float(open(f'{TR}/{key}_far.txt').read()); ps = []
    for k in range(planes):
        a = k * math.pi / planes + .2; x = np.array([math.cos(a), 0, math.sin(a)]); P, U, N = [], [], []
        for i, j in ((-.5, 0), (.5, 0), (-.5, 1), (.5, 1)): P.append(x * i * s + np.array([0, j * s - .05, 0])); U.append([i + .5, 1 - j]); N.append(x * i * 1.1 + np.array([0, .25 + .7 * j, 0]) + np.cross(x, [0, 1, 0]) * .15)
        ps.append((np.array(P), np.array(N), quad(U, q), col(4, [.75, .75, 1, 1], [0, 0, .5, .5], .3, lay), np.array([0, 1, 2, 1, 3, 2])))
    return join(ps)
IMGS = {}  # layer -> (path) or (quadrant -> path)
def info(n, d): print('OKK', n, d['tris'], np.round(d['lo'], 1), np.round(d['hi'], 1))
SPEC = [('oakA', 'A', 7, 2, 1.30), ('oakB', 'B', 7, 2, 1.25), ('oakC', 'C', 9, 2, 1.30), ('pineA', 'P', 10, 2, 1.45), ('pineB', 'Q', 10, 2, 1.55), ('dead', 'D', 10, 2, 1.5), ('bush', 'S', 11, 2, 1.5)]
WOOD = {'A': {'trunk': (0, None), 'branches': (5, 0)}, 'B': {'trunk': (1, None), 'branches': (5, 1)}, 'C': {'island_tree_01': (2, None), 'branches': (5, 2)}, 'P': {'trunk': (3, None), 'bark': (5, 3)}, 'Q': {'trunk': (4, None), 'bark': (5, 3)}, 'D': {'trunk': (4, None), 'bark': (5, 3), 'dead': (6, 1)}, 'S': {'searsia': (6, 2)}}
FAR = {'A': (12, 0), 'B': (12, 1), 'C': (12, 2), 'P': (12, 3), 'Q': (13, 0), 'D': (13, 1), 'S': (13, 2)}
for name, key, lay, planes, grow in SPEC:
    D = np.load(f'{TR}/{key}.npz'); off = None; flat = .0
    for lod in (0, 1):
        ps = []
        for k in range(int(D['nk'])):
            n = str(D[f'k{k}_n']); w = next(v for q, v in WOOD[key].items() if q in n); tr = 'trunk' in n or n == 'island_tree_01' or key == 'S'; tgt = ((1500 if tr else 700), (220 if tr else 90))[lod] // (3 if key == 'S' else 1); ps.append(solid(D[f'k{k}_P'], D[f'k{k}_U'], D[f'k{k}_I'], tgt, w[0], w[1])); IMGS.setdefault(w[0], {})[w[1]] = str(D[f'k{k}_tex'])
        ps.append(crown(D, lod, lay, (3, 2)[lod] if key not in 'PQD' else 2, grow * (1, 1.12)[lod], flat)); info(name + str(lod), out.mesh(f'{name}_{lod}', *join(ps)))
    info(name + '2', out.mesh(f'{name}_2', *far(key, *FAR[key])))
def gl(name, node=None):
    d = f'{MOD}/{name}'; g = json.load(open(f'{d}/{name}.gltf')); B = [np.fromfile(f'{d}/{b["uri"]}', np.uint8) for b in g['buffers']]
    def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; return np.frombuffer(B[v['buffer']], t, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    n = next(q for q in g['nodes'] if 'mesh' in q and (node is None or node in q['name'])); p = g['meshes'][n['mesh']]['primitives'][0]; a = p['attributes']; return acc(a['POSITION']).astype(float), acc(a['TEXCOORD_0']).astype(float), acc(p['indices']).reshape(-1).astype(int), f"{d}/" + next(i['uri'] for i in g['images'] if 'diff' in i['uri'])
for k, (nm, sc, q) in enumerate((('namaqualand_boulder_03', .95, 0), ('namaqualand_boulder_05', 2.3, 1), ('namaqualand_boulder_06', 2.2, 2))):
    P, U, I, t = gl(nm); P = P * sc; c = (P.min(0) + P.max(0)) / 2 * [1, 0, 1]; IMGS.setdefault(15, {})[q] = t
    for lod, tgt in ((0, 1600), (1, 160)): info('rock', out.mesh(f'rock{k + 1}_{lod}', *solid(P - c, U, I, tgt, 15, q, aoh=.8)))
for nm, src, node, sc, q, tgt in (('fern', 'fern_02', 'fern_02_a', 1.7, 0, 9999), ('plant', 'fern_02', 'fern_02_d', 1.9, 0, 9999), ('flowerA', 'dandelion_01', '_d_', 2.6, 1, 700), ('flowerB', 'dandelion_01', '_c_', 2.4, 1, 800), ('nettle', 'nettle_plant', 'small_b', 6., 2, 1100)):
    P, U, I, t = gl(src, node); p, n, u, i = decimate(P * sc, U, I, tgt); n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9) * .5 + [0, .9, 0]; h = np.clip(p[:, 1] / p[:, 1].max(), 0, 1); IMGS.setdefault(16, {})[q] = t; info(nm, out.mesh(nm + '_0', p, n, quad(u, q), col(len(p), .5 + .5 * h, h * h * .8, 0, 16), i))
# dry tall grass: thin arching blades, plain colour cell of layer 16
ps = []
for b in range(34):
    a = rng.random() * 6.283; r = rng.random() ** .6 * .30; H = .55 + rng.random() * .55; ln = .15 + rng.random() * .4; x0 = np.array([math.cos(a) * r, 0, math.sin(a) * r]); d = np.array([math.cos(a + rng.normal() * .6), 0, math.sin(a + rng.normal() * .6)]); s = np.array([-d[2], 0, d[0]]) * .007; P = []; 
    for t in (0, .45, .8): c = x0 + d * ln * t * t + np.array([0, H * t * (1 - .15 * t), 0]); P += [c - s * (1.1 - t), c + s * (1.1 - t)]
    P.append(x0 + d * ln + np.array([0, H * .85, 0])); P = np.array(P); h = np.array([0, 0, .45, .45, .8, .8, 1]); ps.append((P, np.tile([0, 1, 0], (7, 1)) + d * .3, np.tile([.75 + .2 * rng.random(), .75], (7, 1)), col(7, .4 + .6 * h, h * h, rng.random(), 16), np.array([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6])))
info('grassTall', out.mesh('grassTall_0', *join(ps)))
def palm(lod):
    ps = []; H = 7.6; seg = (12, 5)[lod]; sd = (12, 5)[lod]; P, U, I = [], [], []
    for k in range(seg + 1):
        t = k / seg; c = np.array([1.5 * t * t, H * t, .25 * math.sin(t * 2)]); r = .19 * (1 - .4 * t) + .12 * max(0, 1 - t * 8)
        for j in range(sd + 1): a = j / sd * 2 * math.pi; P.append(c + [math.cos(a) * r, 0, math.sin(a) * r]); U.append([j / sd, t])
    for k in range(seg):
        for j in range(sd): a = k * (sd + 1) + j; b = a + sd + 1; I += [a, b, a + 1, a + 1, b, b + 1]
    P = np.array(P); I = np.array(I); ps.append((P, fnorm(P, I), quad(np.array(U), 3), col(len(P), np.where(P[:, 1] > H - .6, .6, .95), P[:, 1] / H * .2, 0, 6), I)); top = np.array([1.5, H + .05, .25 * math.sin(2)]); nf = (26, 10)[lod]; ns = (7, 3)[lod]
    for f in range(nf):
        a = f * 2.399 + rng.random() * .3; L = 2.7 + rng.random() * .9; up = .95 - 1.25 * (f / nf) + rng.random() * .15; d = np.array([math.cos(a), 0, math.sin(a)]); sv = np.array([-d[2], 0, d[0]]); P, U, I, N = [], [], [], []
        for k in range(ns + 1):
            t = k / ns; c = top + d * L * t * (1 - .15 * t) + np.array([0, L * (up * t - 1.05 * t * t), 0]); w = .52 * (1 if lod == 0 else 1.3)
            for s in (-1, 0, 1): P.append(c + sv * s * w + np.array([0, -abs(s) * w * .5, 0])); U.append([.5 + s * .48, 1 - t]); N.append(np.array([0, 1, 0]) + d * .4 + sv * s * .6)
        for k in range(ns):
            for s in (0, 1): b0 = k * 3 + s; b1 = b0 + 3; I += [b0, b0 + 1, b1, b0 + 1, b1 + 1, b1]
        t = np.repeat(np.arange(ns + 1) / ns, 3); ps.append((np.array(P), np.array(N), np.array(U), col(len(P), np.clip(.45 + t * 1.6, 0, 1), .3 + .7 * t, rng.random(), 14), np.array(I)))
    return join(ps)
for l in (0, 1): info('palm', out.mesh(f'palm_{l}', *palm(l)))
out.save(OUT); json.dump({str(k): {str(q): p for q, p in v.items()} for k, v in IMGS.items()}, open(IMG, 'w'))
