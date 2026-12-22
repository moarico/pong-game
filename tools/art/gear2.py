# Step 2 (inside Blender): grip at the origin, three detail levels, average colours per corner (used for icons), one pack.
import bpy, sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import packlib
from gear1 import TILES
RAW, TEX, OUT = sys.argv[sys.argv.index('--') + 1:][:3]; RAW += '/'; os.makedirs(TEX, exist_ok=True); out = packlib.Raw(); LAY = 0; order = []
# cm in the side view: tilt, grip, fore hand, muzzle, sight, shell exit, magazine, end of the stock
G = dict(
  ar=(0, (22, .4), (-9, 4.6), (-46, 7.6), (18, 12.6), (8, 8), (7, -3), 45.6), ar_h=(0, (13, -4.6), (-20, -5.6), (-47, 4), (4, 13.2), (3, 4), (-6, 0), 47),
  shotgun=(6.9, (20, 1.6), None, None, (8, 9), (3, 8), (0, 4), 47), shotgun_h=(0, (11, -7.4), (-22, -9), (-43, 6), (-12, 17), (4, 12), (4, 0), 42),
  smg=(0, (1.6, -2.2), (-30, -.4), (-35, 6.6), (-7, 15), (-9, 7), (-18, -7), 34.6), smg_h=(0, (9, 6.6), (-21.4, 3), (-37, 9.8), (0, 16.6), (-8, 11), (-6, -6), 36.6),
  pistol=(-13.6, None, None, None, None, None, None, None), pistol_h=(0, (8, 1), (7.4, -2.4), (-15, 6), (8, 8.6), (0, 6.6), (9, -8.4), 14),
  sniper=(0, (37.4, -3.4), (-6, 1), (-67, 3.4), (20, 11.4), (24, 4), (19, -6), 66.6), sniper_h=(0, (37, -8), (0, -9), (-68, 3), (22, 14.6), (18, 3), (18, -4), 67),
  rocket=(0, (-14.6, -8), (-33, -11), (-55, 0), (-14, 9), (54, 0), (-30, 0), 40), lmg=(0, (21.4, -3), (-14, 2.4), (-53, 9.4), (17, 20), (4, 8), (4, -4), 51.6), lmg_h=(0, (18, -3), (-14, -1.4), (-54, 6), (17, 12), (5, 7), (4, -6), 53))
TRI = dict(jetski=(11000, 2600, 600), speedboat=(12000, 4500, 2400), bus=(26000, 5000, 900), ammobox=(2284, 700, 160), supply=(5200, 1200, 240))
def dec(P, U, F, K, tgt):  # F: a group per triangle that must not blend, K: colour per triangle
    key, first, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); T = inv.reshape(-1, 3); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); me = bpy.data.meshes.new('d'); me.from_pydata(P[first].tolist(), [], T[ok].tolist())
    for i in range(int(F.max()) + 1): me.materials.append(None)
    me.polygons.foreach_set('material_index', F[ok].astype(np.int32)); me.uv_layers.new(name='u').data.foreach_set('uv', U.reshape(-1, 3, 2)[ok].reshape(-1).astype(np.float32)); me.validate(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(40)); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o)
    w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    if tgt < len(me.polygons): m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tgt / len(me.polygons); m.use_collapse_triangulate = True; o.modifiers.move(1, 0)
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); n = len(e.loop_triangles); L = np.empty(n * 3, int); e.loop_triangles.foreach_get('loops', L); f = np.empty(n, int); e.loop_triangles.foreach_get('material_index', f); vi = np.empty(len(e.loops), int); e.loops.foreach_get('vertex_index', vi); co = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', co); no = np.empty(len(e.loops) * 3); e.corner_normals.foreach_get('vector', no); uv = np.empty(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', uv)
    r = co.reshape(-1, 3)[vi[L]], no.reshape(-1, 3)[L], uv.reshape(-1, 2)[L], f; bpy.data.objects.remove(o); return r
from mathutils.kdtree import KDTree
def groups(P, U, F, tgt):  # things made of many loose parts: shell parts stay whole, only the dense ones are thinned
    R = []; big = {int(g): int((F == g).sum()) for g in np.unique(F)}; small = sum(v for v in big.values() if v < 3000); room = max(tgt - small, tgt * .4); tot = sum(v for v in big.values() if v >= 3000)
    for g, v in big.items(): k = F == g; q = np.repeat(k, 3); r = dec(P[q], U[q], F[k] * 0, None, v if v < 3000 and (tgt > 2000 or v > 700) else max(12, int(v * (room / tot if v >= 3000 else .12)))); R.append((r[0], r[1], r[2], r[3] * 0 + g))
    return [np.concatenate([r[i] for r in R]) for i in range(4)]
def put(name, P, U, F, C, tris, lay, flat, extra=None):  # flat: {group: (rough, metal, paint)} painted without a picture
    key, inv = np.unique(np.round(P, 4), axis=0, return_inverse=True); inv = inv.reshape(-1); cn = np.bincount(inv); avg = np.stack([np.bincount(inv, (np.clip(C[:, i], 0, 255) / 255) ** 2.2) / cn for i in range(3)], 1); kd = KDTree(len(key)); [kd.insert(m, i) for i, m in enumerate(key)]; kd.balance()
    fc = {k: (np.clip(C[np.repeat(F == k, 3)][0], 0, 255) / 255) ** 2.2 for k in flat if (F == k).any()}
    for l, t in enumerate(tris):
        p, n, u, f = groups(P, U, F, t) if name == 'speedboat' else dec(P, U, F, None, t); c = np.round(avg[[kd.find(m)[1] for m in p]], 2); a = np.full(len(p), lay * 2 + .5); u = u.copy(); g = np.repeat(f, 3)
        for k, (ro, me, pt) in flat.items():
            s = g == k
            if s.any(): a[s] = (60.5 if pt else 62.5); u[s] = [min(1, ro), min(1, me)]; c[s] = fc[k]
        d = out.mesh(f'{name}_{l}' if l else name, p, np.round(n, 1), u, np.concatenate([c, a[:, None] / 64], 1), np.arange(len(p)), extra if not l else None); print('OKK', name, l, d['tris'], d['n'], np.round(d['lo'], 3), np.round(d['hi'], 3))
for n in sys.argv[sys.argv.index('--') + 4:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); d = np.load(RAW + n + '.npz'); P, U, T, W, C, FF = d['P'] * 100, d['U'].copy(), d['T'], d['W'], d['C'], d['F']; names = json.load(open(RAW + n + '.json')); keep = np.ones(len(T), bool); til = TILES.get(n, [(0, 0, 1, 1)] * len(FF)); flat = {}
    u3 = U.reshape(-1, 3, 2); u3 -= np.floor(u3.mean(1, keepdims=True)); U = np.clip(u3, 0, 1).reshape(-1, 2)
    for i, r in enumerate(til[:len(FF)]):
        s = np.repeat(T == i, 3)
        if r: U[s] = U[s] * [r[2] * .998, r[3] * .998] + [r[0] + .001 * r[2], r[1] + .001 * r[3]]
        else: flat[i] = (max(.12, FF[i][4]) if n != 'speedboat' else .3, FF[i][3] * .6, 0)
    m = P.reshape(-1, 3, 3).mean(1); tilt, *A = G.get(n, (0,)); a = math.radians(tilt); P = np.stack([P[:, 0], P[:, 1] * math.cos(a) + P[:, 2] * math.sin(a), P[:, 2] * math.cos(a) - P[:, 1] * math.sin(a)], 1); inf = {}
    if n in ('shotgun_h', 'pistol', 'pistol_h'): keep &= ~np.isin(T, [i for i, r in enumerate(til) if not r])
    if n == 'lmg': keep &= ~((m[:, 1] < 3) & (m[:, 2] < -30) & (m[:, 2] > -40)); 
    if n == 'rocket': s = np.repeat(T == 5, 3); c = (P[s].min(0) + P[s].max(0)) / 2; P[s] += [-c[0], -c[1] + .2, -38]
    if n == 'speedboat': keep &= ~np.isin(W, [i for i, q in enumerate(names) if 'KeyObject' in q[0] or 'IgnitionAndKey' in q[0]]); flat[2] = (.3, 0, 1)
    if n == 'bus': keep &= T != 0; keep &= T != 5; gl = T == 5
    pump = np.zeros(len(T), bool)
    if n == 'shotgun':
        for i in range(len(names)):
            q = P[np.repeat(W == i, 3)]
            if q[:, 2].min() > -34 and q[:, 2].max() < -3 and np.ptp(q[:, 2]) > 15 and len(q) > 300 and q[:, 1].min() < 8: pump |= W == i; print('OKK pump', names[i], q.min(0), q.max(0))
    if n in G:
        lo, hi = P.min(0), P.max(0)
        if n == 'shotgun': A = [(20.5, -1), (-19, 3.6), (-48, 7.6), (6, 9.6), (3, 7), (0, 4), 48]
        if n == 'pistol': A = [(6.6, -1), (6.2, -4), (-11.4, 1.7), (3.6, 6), (0, 3.4), (10.4, -7), 11]
        g, fo, mu, si, ej, mg, bt = A; rel = lambda q: [round((q[0] - g[0]) / 100, 4), round((q[1] - g[1]) / 100, 4)]; P -= [(lo[0] + hi[0]) / 2 if n not in ('ar_h', 'lmg', 'sniper_h', 'shotgun_h') else 0, g[1], g[0]]
        inf = dict(fore=rel(fo), muzzle=rel(mu), sight=rel(si), eject=rel(ej), mag=rel(mg), stock=-round(bt - g[0])); tr = (9000, 1900, 420) if 'pistol' not in n else (5200, 1200, 300)
        if n == 'rocket': inf['warhead'] = 1
        if pump.any(): inf['pump'] = 1
    else:
        tr = TRI[n]; b = {'jetski': -20, 'speedboat': -4}.get(n); P[:, 1] -= b if b is not None else P[:, 1].min()
    P /= 100; k3 = lambda s: np.repeat(s, 3); lay = 30
    if os.path.exists(RAW + n + '_c.png'): lay = LAY; LAY += 1; order.append(n)
    if n == 'bus': np.savez(RAW + 'busglass.npz', P=P[k3(gl)])
    s = keep & ~pump; put(n, P[k3(s)], U[k3(s)], T[s], C[k3(s)], tr, lay, flat, inf)
    if pump.any(): put(n + '_pump', P[k3(pump)], U[k3(pump)], T[pump], C[k3(pump)], (1400, 400, 120), lay, flat)
    if n == 'bus': q = P[k3(gl)]; nn = np.repeat(np.cross(q[1::3] - q[::3], q[2::3] - q[::3]), 3, 0); out.mesh('bus_glass', q, nn, None, None, np.arange(len(q)))
json.dump(order, open(TEX + "/order.json", "w")); out.h["layers"] = LAY; out.save(OUT); print('OKK layers', LAY, os.path.getsize(OUT))
