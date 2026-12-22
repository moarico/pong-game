# Furniture step 2 (inside Blender): import, place, thin out, pack. usage: blender -b -P home2.py -- <models> <work> <out.bin>
import bpy, sys, os, json, math, random, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import packlib; from home_spec import SPEC
S, W, OUT = sys.argv[sys.argv.index('--') + 1:][:3]; info = json.load(open(W + '/info.json')); out = packlib.Raw()
def get(n, group):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{S}/{n}/{n}.gltf'); R = []; bpy.context.view_layer.update()
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_get()]:
        me = o.data; me.calc_loop_triangles(); k = len(me.loop_triangles); L = np.empty(k * 3, int); me.loop_triangles.foreach_get('loops', L); V = np.empty(k * 3, int); me.loop_triangles.foreach_get('vertices', V); mi = np.empty(k, int); me.loop_triangles.foreach_get('material_index', mi)
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); M = np.array(o.matrix_world); P = co.reshape(-1, 3)[V] @ M[:3, :3].T + M[:3, 3]; uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv)
        R.append((o.name, P, uv.reshape(-1, 2)[L], [m.name if m.name in info[n] else m.name.rsplit('.', 1)[0] for m in me.materials], mi))
    if group is not None: # the same thing twice side by side: keep one
        R.sort(key=lambda r: r[1][:, 0].min()); cl = [[]]; hi = -1e9
        for r in R:
            if r[1][:, 0].min() > hi + .02 and cl[-1]: cl.append([])
            cl[-1].append(r); hi = max(hi, r[1][:, 0].max())
        print('OKK groups', n, len(cl)); R = cl[group]
    return R
def dec(P, U, F, tgt, ang=38):
    key, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); T = inv.reshape(-1, 3); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); me = bpy.data.meshes.new('d'); me.from_pydata(key.tolist(), [], T[ok].tolist())
    for i in range(int(F.max()) + 1): me.materials.append(None)
    me.polygons.foreach_set('material_index', F[ok].astype(np.int32)); me.uv_layers.new(name='u').data.foreach_set('uv', U.reshape(-1, 3, 2)[ok].reshape(-1).astype(np.float32)); me.validate()
    o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    if tgt < len(me.polygons): m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tgt / len(me.polygons); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(ang)); me.calc_loop_triangles(); k = len(me.loop_triangles); L = np.empty(k * 3, int); me.loop_triangles.foreach_get('loops', L); V = np.empty(k * 3, int); me.loop_triangles.foreach_get('vertices', V)
    f = np.empty(k, int); me.loop_triangles.foreach_get('material_index', f); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); no = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', no); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv)
    return co.reshape(-1, 3)[V], no.reshape(-1, 3)[L], uv.reshape(-1, 2)[L], f
def books(rows, w, d, z, rng, low):  # coloured spines or packets standing on shelves, code 31
    P, N, C, U = [], [], [], []; pal = [(.32, .05, .04), (.04, .10, .22), (.05, .17, .09), (.42, .30, .10), (.10, .09, .09), (.45, .42, .34), (.28, .12, .04), (.10, .22, .26)]
    for y, h in rows:
        x = -w
        while x < w - .03:
            t = rng.uniform(.025, .06) * (4 if low else 1) * (2.6 if h > .3 else 1); hh = h * rng.uniform(.62, .95); c = rng.choice(pal); x1 = min(w, x + t)
            if rng.random() < .86:
                for a in (((x, y, z), (x, y + hh, z), (x1, y + hh, z), (x1, y, z), (0, 0, -1)), ((x, y + hh, z), (x, y + hh, z + d), (x1, y + hh, z + d), (x1, y + hh, z), (0, 1, 0)), ((x, y, z + d), (x, y + hh, z + d), (x, y + hh, z), (x, y, z), (-1, 0, 0)), ((x1, y, z), (x1, y + hh, z), (x1, y + hh, z + d), (x1, y, z + d), (1, 0, 0))):
                    for k in (0, 1, 2, 0, 2, 3): P.append(a[k]); N.append(a[4]); C.append(c); U.append((.6, 0))
            x = x1 + .003
    return P, N, U, C
cache = {}
for name, (near, far, px, parts) in SPEC.items():
    PP, UU, FF, looks, lid = [], [], [], [], []
    for n, x, y, z, turn, sc, grp in parts:
        if (n, grp) not in cache: cache[n, grp] = get(n, grp)
        R = cache[n, grp]; al = np.concatenate([r[1] for r in R]); lo, hi = al.min(0), al.max(0); base = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]); sx, sy, s3 = sc if isinstance(sc, tuple) else (sc,) * 3
        for nm, P, U, mats, mi in R:
            q = P - base; a = 0 if turn == 'flat' else math.radians(turn)
            if turn == 'flat' and np.ptp(al[:, 2]) > .3: q = np.stack([q[:, 0], q[:, 2] - np.ptp(al[:, 2]) / 2, -q[:, 1] + np.ptp(al[:, 1]) / 2], 1)
            q = np.stack([-q[:, 0] * sx, q[:, 2] * sy, q[:, 1] * s3], 1); q = np.stack([q[:, 0] * math.cos(a) + q[:, 2] * math.sin(a), q[:, 1], -q[:, 0] * math.sin(a) + q[:, 2] * math.cos(a)], 1) + [x, y, z]
            for k, m in enumerate(mats):
                s = mi == k; v = info[n].get(m)
                if not s.any() or v is None: continue
                c = np.repeat(s, 3); u = U[c].reshape(-1, 3, 2); u = u - np.floor(u.mean(1, keepdims=True)); u[..., 1] = 1 - u[..., 1]; u = np.clip(u, .002, .998).reshape(-1, 2)
                if 'flat' in v: u[:] = [min(1, v['flat'][3]), min(1, v['flat'][4])]
                else: u = u * v['w'] + [v['x'], v['y']]
                key = json.dumps(v)
                if key not in looks: looks.append(key)
                PP.append(q[c]); UU.append(u); FF.append(np.full(s.sum(), looks.index(key))); lid.append(np.full(s.sum(), 'lid' in nm.lower() or 'top' in nm.lower()))
    P, U, F, Q = np.concatenate(PP), np.concatenate(UU), np.concatenate(FF), np.concatenate(lid)
    if name == 'chest': print('OKK chest parts', [r[0] for r in cache['treasure_chest', None]], Q.sum(), len(Q))
    def put(nm, s, t, extra=None):
        c = np.repeat(s, 3); p, no, u, f = dec(P[c], U[c], F[s], t); g = np.repeat(f, 3); a = np.zeros(len(p)); col = np.ones((len(p), 3))
        for k, l in enumerate(looks):
            v = json.loads(l); w = g == k; a[w] = 62.5 if 'flat' in v else v['lay'] * 2 + .5
            if 'flat' in v: col[w] = v['flat'][:3]
        low = nm.endswith('~')
        ex = books([(.12, .27), (.5, .27), (.87, .27), (1.22, .27), (1.57, .27)], .47, .2, -.1, random.Random(4), low) if name == 'bookshelf' else books([(.06, .32), (.47, .32), (.88, .32), (1.29, .32)], .78, .42, -.22, random.Random(9), low) if name == 'shelf' else None
        if ex: p = np.concatenate([p, ex[0]]); no = np.concatenate([no, ex[1]]); u = np.concatenate([u, ex[2]]); col = np.concatenate([col, ex[3]]); a = np.concatenate([a, np.full(len(ex[0]), 62.5)])
        d = out.mesh(nm, p, np.round(no, 1), u, np.concatenate([col, a[:, None] / 64], 1), np.arange(len(p)), extra); print('OKK', nm, d['tris'], d['n'], np.round(d['lo'], 2), np.round(d['hi'], 2))
    if name == 'chest' and Q.any():
        put('chest', ~Q, near * .55); c = np.repeat(Q, 3); hz, hy = P[c][:, 2].max(), P[c][:, 1].min(); P = P - np.where(c[:, None], [0, hy, hz], 0); put('chest_lid', Q, near * .45, dict(at=[0, round(float(hy), 4), round(float(hz), 4)])); put('chest~', ~Q, far)
    else: put(name, F >= 0, near); put(name + '~', F >= 0, far)
out.save(OUT); print('OKK size', os.path.getsize(OUT))
