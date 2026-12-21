# Step 2 (inside Blender): three detail levels per car, its glass, and one wheel; three.js axes, metres, front towards -z.
import bpy, sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import packlib
SRC, PLAN, OUT = sys.argv[sys.argv.index('--') + 1:][:3]; NAMES = sys.argv[sys.argv.index('--') + 4:]; J = json.load(open(PLAN)); out = packlib.Raw(cars={}); LEN = {'muscle': 4.9, 'police': 5.05, 'taxi': 5.1, 'pickup': 4.95, 'wagon': 5.0, 'van': 5.1}
def grab(me, M, R):
    me.calc_loop_triangles(); n = len(me.loop_triangles); L = np.empty(n * 3, int); me.loop_triangles.foreach_get('loops', L); mi = np.empty(n, int); me.loop_triangles.foreach_get('material_index', mi); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); no = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', no); uv = np.zeros(len(me.loops) * 2)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
    P = co.reshape(-1, 3)[vi[L]] @ M[:3, :3].T + M[:3, 3]; N = no.reshape(-1, 3)[L] @ np.linalg.inv(M[:3, :3]); U = uv.reshape(-1, 2)[L].copy(); U[:, 1] = 1 - U[:, 1]; return P @ R.T, N @ R.T, U, mi
def dec(P, U, F, tgt):  # F: layer per triangle
    key, first, inv = np.unique(np.round(P, 4), axis=0, return_index=True, return_inverse=True); T = inv.reshape(-1, 3); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); me = bpy.data.meshes.new('d'); me.from_pydata(P[first].tolist(), [], T[ok].tolist())
    for i in range(40): me.materials.append(None)
    me.polygons.foreach_set('material_index', F[ok].astype(np.int32)); me.uv_layers.new(name='u').data.foreach_set('uv', U.reshape(-1, 3, 2)[ok].reshape(-1).astype(np.float32)); me.validate(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(42)); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tgt / len(me.polygons); m.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg).to_mesh(); p, n, u, f = grab(e, np.eye(4), np.eye(3)); u[:, 1] = 1 - u[:, 1]; bpy.data.objects.remove(o); return p, n, u, f
def col(P, F, H): L = np.repeat(F, 3); return np.stack([np.clip(P[:, 1] / H, 0, 1), np.isin(L, J['paint']).astype(float), np.zeros(len(L)), (L + .5) / 32], 1)
for n in NAMES:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{n}.glb'); bpy.context.view_layer.update(); R = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float) if n == 'muscle' else np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]], float); parts = []
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        P, N, U, mi = grab(o.data, np.array(o.matrix_world), R)
        for s in np.unique(mi): k = np.repeat(mi == s, 3); parts.append((o.material_slots[s].material.name, P[k], N[k], U[k]))
    A = np.concatenate([p[1] for p in parts]); lo, hi = A.min(0), A.max(0); sc = LEN[n] / (hi[2] - lo[2]); W = [p for p in parts if 'RIM' in p[0].upper().replace('_RIM', 'RIM') or 'tire' in p[0]]; wp = np.concatenate([p[1] for p in W]); off = np.array([(lo[0] + hi[0]) / 2, lo[1], 0]); wz = (wp[:, 2].min() + wp[:, 2].max()) / 2; off[2] = wz; fx = lambda P: (P - off) * sc
    B, G, WW = [], [], []; plan = J['plan'][n]
    for p in parts:
        P = fx(p[1]); nm = p[0].split('.')[0]; lay = plan.get(nm, plan.get(p[0]))
        if any(p is w for w in W): WW.append((P, p[2], p[3], np.full(len(P) // 3, lay)))
        elif 'GLASS' in nm: G.append((P, p[2], p[3], np.zeros(len(P) // 3, int)))
        elif lay is not None and lay >= 0: B.append((P, p[2], p[3], np.full(len(P) // 3, lay)))
    cat = lambda Q: [np.concatenate([q[k] for q in Q]) for k in range(4)]; P, N, U, F = cat(B); H = P[:, 1].max(); I = np.arange(len(P)); d = out.mesh(f'{n}_0', P, N, U, col(P, F, H), I); d['o'] = d['tris']
    for l, t in ((1, 4200), (2, 700)): p, nn, u, f = dec(P, U, F, t); out.mesh(f'{n}_{l}', p, nn, u, col(p, f, H), np.arange(len(p)))
    g = cat(G); out.mesh(f'{n}_glass', g[0], g[1], None, None, np.arange(len(g[0]))); P, N, U, F = cat(WW); m = P.reshape(-1, 3, 3).mean(1); inf = {}
    q = (m[:, 0] > 0) & (m[:, 2] < 0); rr = (m[:, 0] > 0) & (m[:, 2] > 0); k = np.repeat(q, 3); w = P[k]; c = (w.min(0) + w.max(0)) / 2; r = P[np.repeat(rr, 3)]; cr = (r.min(0) + r.max(0)) / 2; rad = (w[:, 1].max() - w[:, 1].min()) / 2; p = w - c
    out.mesh(f'{n}_wheel_0', p, N[k], U[k], col(p * 0, F[q], 1), np.arange(len(p))); p2, n2, u2, f2 = dec(p, U[k], F[q], 200); out.mesh(f'{n}_wheel_1', p2, n2, u2, col(p2 * 0, f2, 1), np.arange(len(p2)))
    A = np.concatenate([x[0] for x in B]); out.h['cars'][n] = {'FA': round(c[2], 3), 'RA': round(cr[2], 3), 'TW': round(abs(c[0]), 3), 'WR': round(rad, 3), 'WY': round(c[1], 3), 'z0': round(A[:, 2].min(), 2), 'z1': round(A[:, 2].max(), 2), 'hx': round(np.abs(A[:, 0]).max(), 2), 'H': round(H, 2)}
    print('OKK', n, out.h['cars'][n], [(k, v['tris'], v['n']) for k, v in out.h['meshes'].items() if k.startswith(n)])
out.save(OUT)
