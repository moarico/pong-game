import sys; sys.path.insert(0, '/tmp/claude-0/s/552883659600/scratchpad/art')
import bpy, numpy as np, skel, packlib, math
S = '/tmp/claude-0/s/552883659600/scratchpad/'; rng = np.random.default_rng(4); out = packlib.Raw()
LAY = {'Bark_NormalTree': 0, 'Leaves_NormalTree': 1, 'Leaves_Pine': 2, 'Leaves_TwistedTree': 3, 'Bark_TwistedTree': 4, 'Leaves': 5, 'Flowers': 6, 'Rocks': 7, 'Grass': 8, 'Bark_DeadTree': 9, 'PathRocks': 7, 'Mushrooms': 10}; NL = 16.
def prims(name):
    g, b = skel.load(S + 'dl/ng/%s.gltf' % name); r = []
    for m in g['meshes']:
        for p in m['primitives']:
            a = p['attributes']; r.append((g['materials'][p['material']]['name'], skel.acc(g, b, a['POSITION']).astype(float), skel.acc(g, b, a['NORMAL']).astype(float), skel.acc(g, b, a['TEXCOORD_0']).astype(float), skel.acc(g, b, p['indices']).reshape(-1).astype(int)))
    return r
def decimate(P, UV, I, target):
    if len(I) // 3 <= target: 
        N = np.zeros_like(P); f = I.reshape(-1, 3); fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); [np.add.at(N, f[:, k], fn) for k in range(3)]; return P, None, UV, I
    key, first, inv = np.unique(np.round(P, 4), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); F = inv[I].reshape(-1, 3); ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); me = bpy.data.meshes.new('d'); me.from_pydata(P[first].tolist(), [], F[ok].tolist()); ul = me.uv_layers.new(name='u'); ul.data.foreach_set('uv', UV[I.reshape(-1, 3)[ok].reshape(-1)].reshape(-1)); me.validate(); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(me.polygons); m.use_collapse_triangulate = True; me.shade_smooth()
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); L = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('loops', L); vi = np.empty(len(e.loops), int); e.loops.foreach_get('vertex_index', vi); co = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', co); co = co.reshape(-1, 3); uv = np.empty(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); no = np.empty(len(e.loops) * 3); e.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
    r = (co[vi[L]], no[L], uv[L], np.arange(len(L))); bpy.data.objects.remove(o); return r
def cards(P, N, UV, I):  # split into connected leaf cards
    par = np.arange(len(P)); key = np.unique(np.round(P, 4), axis=0, return_inverse=True)[1].reshape(-1)
    n = key.max() + 1; par = np.arange(n)
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    F = key[I].reshape(-1, 3)
    for a, b, c in F: ra, rb, rc = find(a), find(b), find(c); par[rb] = ra; par[find(rc)] = ra
    root = np.array([find(x) for x in range(n)]); return root[F[:, 0]]
def foliage(P, N, UV, I, keep, grow, lay, fluffy=True):
    cid = cards(P, N, UV, I); ids = np.unique(cid); c0 = (P.min(0) + P.max(0)) / 2; rad = (P.max(0) - P.min(0)) / 2; sel = ids if keep >= 1 else rng.permutation(ids)[:max(6, int(len(ids) * keep))]; oP, oN, oU, oI, oC = [], [], [], [], []; F = I.reshape(-1, 3); base = 0
    for k in sel:
        f = F[cid == k]; vs, idx = np.unique(f, return_inverse=True); p = P[vs]; c = p.mean(0); p = c + (p - c) * grow; d = (c - c0) / rad; sph = d / (np.linalg.norm(d) + 1e-6); vd = (p - c0) / rad; nn = vd * .75 + sph * .5 + np.array([0, .35, 0]) + (N[vs] * .25)
        ao = np.clip(.30 + .62 * np.linalg.norm(vd, axis=1) * (.62 + .38 * np.clip(vd[:, 1] * .5 + .5, 0, 1)), .22, 1); oP.append(p); oN.append(nn); oU.append(UV[vs]); oI.append(idx.reshape(-1) + base); base += len(vs); ph = rng.random(); oC.append(np.stack([ao, np.clip(.35 + .65 * np.linalg.norm(vd, axis=1), 0, 1), np.full(len(vs), ph), np.full(len(vs), (lay + .5) / NL)], 1))
    return np.concatenate(oP), np.concatenate(oN), np.concatenate(oU), np.concatenate(oC), np.concatenate(oI)
def join(parts):
    b = 0; I = []
    for p in parts: I.append(p[4] + b); b += len(p[0])
    return [np.concatenate([p[k] for p in parts]) for k in range(4)] + [np.concatenate(I)]
def fnorm(P, I):
    N = np.zeros_like(P); f = I.reshape(-1, 3); fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); [np.add.at(N, f[:, k], fn) for k in range(3)]; return N
def solid(P, UV, I, tgt, lay, N=None, aoh=.6, wind=0.):
    p, n, u, i = decimate(P, UV, I, tgt); n = (N if N is not None and len(N) == len(p) else fnorm(p, i)) if n is None else n; ao = np.clip(.45 + p[:, 1] / aoh * .55, .45, 1); return p, n, u, np.stack([ao, np.full(len(p), wind), np.zeros(len(p)), np.full(len(p), (lay + .5) / NL)], 1), i
def info(n, d): print(n, d['n'], d['tris'], d['lo'], d['hi'])
# trees: (source, out name, scale)
TREES = [('CommonTree_1', 'oakA', 1.35), ('CommonTree_5', 'oakB', 1.45), ('CommonTree_3', 'oakC', 1.35), ('Pine_1', 'pineA', 1.5), ('Pine_4', 'pineB', 1.45), ('TwistedTree_2', 'twist', .95), ('DeadTree_1', 'dead', .95)]
for src, name, sc in TREES:
    pr = prims(src); trunk = [p for p in pr if 'Bark' in p[0]][0]; lv = [p for p in pr if 'Leaves' in p[0]]; lo = trunk[1].min(0); base = trunk[1][trunk[1][:, 1] < .3]; cx = base.mean(0) * [1, 0, 1]
    for lod, (tt, keep, grow) in enumerate(((1100, .62, 1.22), (150, .16, 2.15))):
        if name == 'dead': tt = (1500, 260)[lod]
        ps = [solid((trunk[1] - cx) * sc, trunk[3], trunk[4], tt, LAY[trunk[0]], aoh=1.2)]
        for l in lv:
            if name.startswith('pine'): f = foliage((l[1] - cx) * sc, l[2], l[3], l[4], (1, .55)[lod], (1.0, 1.3)[lod], LAY[l[0]])
            else: f = foliage((l[1] - cx) * sc, l[2], l[3], l[4], keep * (.7 if name == 'twist' else 1), grow, LAY[l[0]])
            ps.append(f)
        info(name + str(lod), out.mesh('%s_%d' % (name, lod), *join(ps)))
for src, name, sc, k in (('Bush_Common', 'bush', 1.0, .5), ):
    pr = prims(src)
    for lod in (0, 1): info(name, out.mesh('%s_%d' % (name, lod), *join([foliage(l[1] * sc, l[2], l[3], l[4], (k, .16)[lod], (1.3, 2.1)[lod], LAY[l[0]]) for l in pr if 'Leaves' in l[0]])))
for k in (1, 2, 3):
    p = prims('Rock_Medium_%d' % k)[0]; c = (p[1].min(0) + p[1].max(0)) / 2 * [1, 0, 1]; q = solid((p[1] - c), p[3], p[4], 9999, 7, N=p[2], aoh=.8); info('rock%d' % k, out.mesh('rock%d_0' % k, *q)); q = solid((p[1] - c), p[3], p[4], 90, 7, aoh=.8); info('rock%d' % k, out.mesh('rock%d_1' % k, *q))
for src, name, sc in (('Fern_1', 'fern', .8), ('Plant_1', 'plant', .9), ('Flower_3_Group', 'flowerA', .42), ('Flower_4_Group', 'flowerB', .40), ('Grass_Common_Tall', 'grassTall', .55), ('Grass_Common_Short', 'grassShort', .5), ('Mushroom_Common', 'mushroom', .8), ('Clover_1', 'clover', .55)):
    try: pr = prims(src)
    except Exception as e: print('skip', src, e); continue
    ps = []
    for l in pr:
        P = l[1] * sc; H = P[:, 1].max(); t = {'grassTall': 170, 'grassShort': 90, 'flowerA': 260, 'flowerB': 420, 'mushroom': 300}.get(name, 200); p, n, u, i = decimate(P, l[3], l[4], t); n = fnorm(p, i) if n is None else n; n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9) * .35 + [0, 1, 0]; h = np.clip(p[:, 1] / H, 0, 1); ps.append((p, n, u, np.stack([.45 + .55 * h, h * h * (0 if name == 'mushroom' else 1), np.zeros(len(p)), np.full(len(p), (LAY[l[0]] + .5) / NL)], 1), i))
    info(name, out.mesh(name + '_0', *join(ps)))
# palm: curved trunk with rings and drooping fronds (own model; plain colours come from layer 11 = white, tinted by vertex ao only)
def palm(lod):
    ps = []; H = 7.6; seg = (9, 5)[lod]; sd = (9, 5)[lod]; P, U, I = [], [], []
    for k in range(seg + 1):
        t = k / seg; c = np.array([1.5 * t * t, H * t, .25 * math.sin(t * 2)]); r = .24 * (1 - .45 * t) + .14 * max(0, 1 - t * 7)
        for j in range(sd + 1): a = j / sd * 2 * math.pi; P.append(c + [math.cos(a) * r, 0, math.sin(a) * r]); U.append([j / sd * 1.0, t * 3.2])
    for k in range(seg):
        for j in range(sd): a = k * (sd + 1) + j; b = a + sd + 1; I += [a, b, a + 1, a + 1, b, b + 1]
    P = np.array(P); I = np.array(I); ps.append((P, fnorm(P, I), np.array(U), np.stack([np.clip(.55 + P[:, 1] * .2, 0, 1) * np.where(P[:, 1] > H - .5, .7, 1), P[:, 1] / H * .25, np.zeros(len(P)), np.full(len(P), (4 + .5) / NL)], 1), I))
    top = np.array([1.5, H + .05, .25 * math.sin(2)]); nf = (13, 8)[lod]; ns = (6, 3)[lod]
    for f in range(nf):
        a = f / nf * 2 * math.pi + rng.random() * .3; L = 3.0 + rng.random() * .7; up = .55 + .35 * (f % 3) / 2 - .25 * (f % 2); d = np.array([math.cos(a), 0, math.sin(a)]); sdv = np.array([-d[2], 0, d[0]]); P, U, I, N = [], [], [], []
        for k in range(ns + 1):
            t = k / ns; c = top + d * L * t * (1 - .12 * t) + np.array([0, L * (up * t - 1.05 * t * t), 0]); w = .62 * math.sin(math.pi * min(1, .12 + t * .90)) ** .7 * (1 if lod == 0 else 1.25)
            for s in (-1, 0, 1): P.append(c + sdv * s * w + np.array([0, -abs(s) * w * .55, 0])); U.append([.5 + s * .48, 1 - t]); N.append(np.array([0, 1, 0]) + d * .35 + sdv * s * .5)
        for k in range(ns):
            for s in (0, 1): b0 = k * 3 + s; b1 = b0 + 3; I += [b0, b0 + 1, b1, b0 + 1, b1 + 1, b1]
        P = np.array(P); t = np.repeat(np.arange(ns + 1) / ns, 3); ps.append((P, np.array(N), np.array(U), np.stack([.5 + .5 * np.clip(t * 2.2, 0, 1), .3 + .7 * t, np.full(len(P), rng.random()), np.full(len(P), (11 + .5) / NL)], 1), np.array(I)))
    if lod == 0:
        for k in range(4):
            a = k * 1.7; c = top + np.array([math.cos(a) * .24, -.22, math.sin(a) * .24]); P, I = [], []
            for i in range(5):
                for j in range(7): th = i / 4 * math.pi; ph = j / 6 * 2 * math.pi; P.append([math.sin(th) * math.cos(ph) * .15, math.cos(th) * .17, math.sin(th) * math.sin(ph) * .15])
            for i in range(4):
                for j in range(6): q = i * 7 + j; I += [q, q + 1, q + 7, q + 1, q + 8, q + 7]
            P = np.array(P); ps.append((P + c, P, np.full((len(P), 2), .3), np.stack([np.full(len(P), .35), np.full(len(P), .3), np.zeros(len(P)), np.full(len(P), (0 + .5) / NL)], 1), np.array(I)))
    return join(ps)
for l in (0, 1): info('palm', out.mesh('palm_%d' % l, *palm(l)))
out.save(S + 'art/out/nature.bin')
