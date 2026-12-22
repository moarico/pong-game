# Fits downloaded characters onto the game's 53 bone skeleton: every body part is moved, turned and scaled onto the
# matching bone, weights are carried over, and three levels of detail are written.
# blender -b --python people1.py -- <glb folder> <work folder> <name>...
import bpy, sys, os, re, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from exp import Pack
a = sys.argv[sys.argv.index('--') + 1:]; GLB, OUT, NAMES = a[0], a[1], a[2:]
import struct
b = open(os.path.join(HERE, '../../assets/models/anims.bin'), 'rb').read(); H = json.loads(b[8:8 + struct.unpack('<I', b[4:8])[0]]); BONES = H['bones']; IX = {n: i for i, n in enumerate(BONES)}
def rot(q, v): u = np.array(q[:3]); return v + 2 * np.cross(u, np.cross(u, v) + q[3] * v)
def mul(a, b): return np.array([a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]])
def target(sex, sh):
    S = H['skel'][sex]; Q, P = [], []
    for i, p in enumerate(S['parent']):
        t = np.array(S['t'][i], float) * (sh if BONES[i].startswith('upperarm') else 1)
        if p < 0: Q.append(np.array(S['q'][i], float)); P.append(np.zeros(3))
        else: P.append(P[p] + rot(Q[p], t)); Q.append(mul(Q[p], np.array(S['q'][i], float)))
    return {n: P[i] for i, n in enumerate(BONES)}
FIN = {'thumb': 'thumb', 'index': 'index', 'point': 'index', 'middle': 'middle', 'ring': 'ring', 'pinky': 'pinky', 'pink': 'pinky'}
BIP = {'0': 'thumb', '1': 'index', '2': 'middle', '3': 'ring', '4': 'pinky'}
def match(n): # source bone name -> ours
    n = re.sub(r'^mixamorig[:_]?', '', n); s = 'l' if re.match(r'(L_|Left|Bip001 L )', n) else 'r' if re.match(r'(R_|Right|Bip001 R )', n) else ''
    m = re.sub(r'^(L_|R_|Left|Right|Bip001 [LR] |Bip001 )', '', n)
    f = re.match(r'(?:Hand)?_?(Thumb|Index|Middle|Ring|Pinky|thumb|index|point|middle|ring|pinky|pink)_?([1-3])(?!\d)', m)
    if s and f: return f'{FIN[f[1].lower()]}_0{f[2]}_{s}'
    f = re.match(r'Finger([0-4])([12]?)(?!\d)', m)
    if s and f: return f'{BIP[f[1]]}_0{int(f[2] or 0) + 1}_{s}'
    if s:
        for k, r in (('clavicle', r'(Shoulder|shoulder|Clevicle|Clavicle)'), ('upperarm', r'(Arm_Upper|UpperArm|Arm|arm)(?!_?(Lower|_\d_seg))'), ('lowerarm', r'(ForeArm|Forearm|Arm_Lower|elbow|Elbow)(?!_\d_seg)'), ('hand', r'(Hand|wrist|Wrist)(?!_Middle)'), ('thigh', r'(UpLeg|Leg_Upper|Thigh|leg(?!g))'), ('calf', r'(Leg_Lower|Leg|knee|Knee|Calf)(?!_spo)'), ('foot', r'(anke|ankle|Ankle|Foot)'), ('ball', r'(ToeBase|Toes|Toe0|Toe(?!_End|s)|foot)')):
            if re.match(r, m) and 'Roll' not in m: return f'{k}_{s}'
        return None
    if re.match(r'(Hips?|hips?|Pelvis)(_|\.|$)', m): return 'pelvis'
    if re.match(r'(Neck|neck)', m): return 'neck_01'
    if re.match(r'(Head|head)(_\d+|\.\d+_\d+)?$', m): return 'Head'
    f = re.match(r'(?:Spine_?|spine_?)([0-3]?)(?:_|\.|$)', m)
    if f: return 'S' + (f[1] or '0')
    if m.startswith('chest'): return 'S9'
    return None
# hand placed joints for models without a skeleton: x and height from the front view, depth from the side view (700 pixel pictures)
MARK = {
    'engineer': dict(pelvis=(350, 350, 375), neck_01=(350, 130, 372), Head=(350, 95, 365), upperarm=(430, 160, 365), lowerarm=(522, 203, 360), hand=(598, 243, 347), knuckle=(630, 266, 345), thigh=(388, 365, 372), calf=(402, 505, 350), foot=(420, 625, 368), ball=(432, 662, 322)),
    'fknight': dict(pelvis=(350, 325, 358), neck_01=(350, 125, 365), Head=(350, 98, 355), upperarm=(425, 162, 363), lowerarm=(470, 235, 357), hand=(502, 318, 343), knuckle=(520, 345, 338), thigh=(384, 335, 358), calf=(392, 487, 352), foot=(396, 640, 372), ball=(396, 672, 330)),
    'bossrobot': dict(pelvis=(350, 345, 345), neck_01=(350, 130, 325), Head=(350, 95, 318), upperarm=(462, 170, 372), lowerarm=(545, 238, 378), hand=(612, 300, 345), knuckle=(636, 335, 332), thigh=(408, 385, 335), calf=(418, 500, 318), foot=(430, 630, 362), ball=(434, 668, 318)),
}
SPEC = { # sex, drop these objects, shoulder width factor, head scale
    'engineer': ('m', None, 1.10, 1.0), 'fknight': ('f', None, 1.05, 1.0), 'bossrobot': ('m', None, 1.32, 1.0), 'specops': ('f', r'(base|bolt|bullet|clip|shell|trigger|knife)', 1.0, 1.0), 'cyborg': ('m', r'afew_', 1.10, 1.0), 'sknight': ('m', r'(dagger|Maul)', 1.16, .96), 'racer': ('f', None, 1.0, 1.0), 'astro': ('m', None, 1.12, .92), 'robot': ('f', None, 1.0, 1.0), 'cyhunter': ('m', None, 1.10, 1.0),
}
yup = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
nz = lambda v: v / (np.linalg.norm(v) + 1e-9)
def align(d0, d1, s0=None, s1=None): # rotation taking direction d0 to d1 (and side s0 near s1)
    if s0 is None:
        d0, d1 = nz(d0), nz(d1); v = np.cross(d0, d1); c = d0 @ d1; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c + 1e-9)
    f = lambda d, s: (lambda x, z: np.stack([x, np.cross(z, x), z], 1))(nz(d), nz(np.cross(d, s)))
    return f(d1, s1) @ f(d0, s0).T
def run(name):
    sex, drop, sh, hs = SPEC[name]; T = target(sex, sh)
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{GLB}/{name}.glb'); arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if arm: arm.data.pose_position = 'REST'
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    J = {}; near = {}
    if arm:
        for bn in arm.data.bones:
            m = match(bn.name); p = yup(np.array(arm.matrix_world @ bn.head_local)[None])[0]
            if m and m not in J: J[m] = p
            near[bn.name] = m if m else near.get(bn.parent.name if bn.parent else '', 'pelvis')
        sp = sorted(k for k in J if re.match(r'S\d', k)); mp = {1: [3], 2: [2, 4], 3: [2, 3, 4]}[len(sp)] if len(sp) < 4 else [2, 3, 4, 4]
        ren = {k: BONES[i] for k, i in zip(sp, mp)}; near = {k: ren.get(v, v) for k, v in near.items()}; J = {ren.get(k, k): v for k, v in J.items()}
        miss = [n for n in BONES if n not in J and n != 'root' and 'spine' not in n]; print('##', name, 'missing', miss)
    P, UV, MT, W, TR = [], [], [], [], []; mats = []; base = 0; rows = []
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name.startswith('Icosphere') or (drop and re.match(drop, o.name)): continue
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); M = np.array(e.matrix_world); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; P.append(yup(co))
        nt = len(me.loop_triangles); vi = np.empty(nt * 3, int); me.loop_triangles.foreach_get('vertices', vi); li = np.empty(nt * 3, int); me.loop_triangles.foreach_get('loops', li); mi = np.empty(nt, int); me.loop_triangles.foreach_get('material_index', mi)
        u = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', u); UV.append(u.reshape(-1, 2)[li].reshape(-1, 3, 2)); TR.append(vi.reshape(-1, 3) + base)
        names = [m.name for m in o.data.materials]
        for q in names:
            if q not in mats: mats.append(q)
        MT.append(np.array([mats.index(q) for q in names])[mi]); w = np.zeros((n, len(BONES)))
        if arm:
            gn = {g.index: near.get(g.name) for g in o.vertex_groups}; par = near.get(o.parent_bone) if o.parent_type == 'BONE' else None
            if not o.vertex_groups: w[:, IX[par or 'Head']] = 1
            else:
                for i, v in enumerate(o.data.vertices):
                    for g in v.groups:
                        if gn.get(g.group): w[i, IX[gn[g.group]]] += g.weight
        W.append(w); base += n
    P = np.concatenate(P); TR = np.concatenate(TR); UV = np.concatenate(UV); MT = np.concatenate(MT); W = np.concatenate(W)
    # weld: the same place with the same weights is one point
    key = np.round((P - P.min(0)) / np.ptp(P[:, 1]) * 20000).astype(int); _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); P = P[f]; W = W[f]; TR = inv[TR]; ok = (TR[:, 0] != TR[:, 1]) & (TR[:, 1] != TR[:, 2]) & (TR[:, 0] != TR[:, 2]); TR, UV, MT = TR[ok], UV[ok], MT[ok]
    if name == 'cyhunter': ok = np.ones(len(TR), bool)
    if not arm: # joints from the pictures, weights from the distance to each bone
        lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; k = max(hi[1] - lo[1], hi[0] - lo[0]) * 1.04 / 700; w3 = lambda q: np.array([c[0] + (q[0] - 350) * k, c[1] - (q[1] - 350) * k, c[2] - (q[2] - 350) * k])
        for n, q in MARK[name].items():
            p = w3(q)
            if n in ('pelvis', 'neck_01', 'Head'): J[n] = p; continue
            for s, m in (('l', 1), ('r', -1)): J[f'{n}_{s}'] = np.array([c[0] + m * (p[0] - c[0]), p[1], p[2]])
        for s in 'lr': J[f'clavicle_{s}'] = J['neck_01'] * .75 + J[f'upperarm_{s}'] * .25
        for i, n in enumerate(('spine_01', 'spine_02', 'spine_03')): t = (T[n][1] - T['pelvis'][1]) / (T['neck_01'][1] - T['pelvis'][1]); J[n] = J['pelvis'] + (J['neck_01'] - J['pelvis']) * t
        U = np.linalg.norm(J['neck_01'] - J['pelvis']); seg = []; hd = J['Head'] + np.array([0, U * .35, 0]); mid = lambda a, b, t: J[a] * (1 - t) + J[b] * t
        seg += [('pelvis', J['pelvis'] - [0, U * .05, 0], J['spine_01'], .30), ('spine_01', J['spine_01'], J['spine_02'], .30), ('spine_02', J['spine_02'], J['spine_03'], .31), ('spine_03', J['spine_03'], mid('spine_03', 'neck_01', .75), .33), ('neck_01', mid('spine_03', 'neck_01', .95), J['Head'], .13), ('Head', J['Head'], hd, .20)]
        for s in 'lr': tip = J[f'hand_{s}'] + (J[f'knuckle_{s}'] - J[f'hand_{s}']) * 2; seg += [(f'clavicle_{s}', J[f'clavicle_{s}'], mid(f'clavicle_{s}', f'upperarm_{s}', .8), .16), (f'upperarm_{s}', J[f'upperarm_{s}'], J[f'lowerarm_{s}'], .17), (f'lowerarm_{s}', J[f'lowerarm_{s}'], J[f'hand_{s}'], .13), (f'hand_{s}', J[f'hand_{s}'], tip, .12), (f'thigh_{s}', J[f'thigh_{s}'] - [0, U * .06, 0], J[f'calf_{s}'], .20), (f'calf_{s}', J[f'calf_{s}'], J[f'foot_{s}'], .16), (f'foot_{s}', J[f'foot_{s}'], J[f'ball_{s}'], .13), (f'ball_{s}', J[f'ball_{s}'], J[f'ball_{s}'] * 2 - J[f'foot_{s}'], .11)]
        W = np.zeros((len(P), len(BONES)))
        for n, A, B, r in seg: A, B = np.array(A), np.array(B); d = B - A; t = np.clip((P - A) @ d / (d @ d), 0, 1); W[:, IX[n]] = 1 / (np.linalg.norm(P - A - t[:, None] * d, axis=1) / (r * U) + .08) ** 7
        for s, m in (('l', 1), ('r', -1)): # nothing crosses the middle
            for n in BONES:
                if n.endswith('_' + s) and 'clav' not in n: W[:, IX[n]] *= (P[:, 0] - c[0]) * m > -.02 * U
        W /= W.sum(1, keepdims=True); E = np.concatenate([TR[:, [0, 1]], TR[:, [1, 2]], TR[:, [2, 0]]]); E = np.unique(np.sort(E, 1), axis=0); deg = np.bincount(E.reshape(-1), minlength=len(P))[:, None] + 1
        for _ in range(8):
            q = W.copy(); np.add.at(q, E[:, 0], W[E[:, 1]]); np.add.at(q, E[:, 1], W[E[:, 0]]); W = q / deg
    W[W < .02] = 0; W /= W.sum(1, keepdims=True) + 1e-9
    # ---------- each bone's move from the source pose to ours ----------
    leg = lambda D: np.linalg.norm(D['calf_l'] - D['thigh_l']) + np.linalg.norm(D['foot_l'] - D['calf_l']); g = (np.linalg.norm(T['neck_01'] - T['pelvis']) + leg(T)) / (np.linalg.norm(J['neck_01'] - J['pelvis']) + leg(J))
    sx = np.linalg.norm(T['upperarm_l'] - T['upperarm_r']) / np.linalg.norm(J['upperarm_l'] - J['upperarm_r']); sy = (T['neck_01'][1] - T['pelvis'][1]) / (J['neck_01'][1] - J['pelvis'][1]); print('##', name, 'scale', round(g, 4), 'shoulders', round(sx / g, 2), 'torso', round(sy / g, 2), 'tris', len(TR))
    mats3 = {}; torso = np.diag([(sx * g) ** .5, sy, g]); 
    for n in BONES: mats3[n] = (torso, J['pelvis'], T['pelvis'])
    ctr = lambda D: (D['neck_01'] + D['pelvis']) / 2
    lean = align(J['neck_01'] - J['pelvis'], T['neck_01'] - T['pelvis']); torso = lean @ torso
    for n in BONES: mats3[n] = (torso, J['pelvis'], T['pelvis'])
    mats3['neck_01'] = (lean * g, J['neck_01'], T['neck_01']); mats3['Head'] = (np.eye(3) * g * hs, J['Head'], T['Head'])
    def limb(n, d0, d1, stretch=True, s0=None, s1=None, k=1.0):
        d0, d1 = np.array(d0), np.array(d1); R = align(d0, d1, s0, s1); u = nz(d1); s = np.linalg.norm(d1) / np.linalg.norm(d0) if stretch else g * k; mats3[n] = ((np.eye(3) * g * k + np.outer(u, u) * (s - g * k)) @ R, J[n], T[n])
    for s in 'lr':
        limb(f'upperarm_{s}', J[f'lowerarm_{s}'] - J[f'upperarm_{s}'], T[f'lowerarm_{s}'] - T[f'upperarm_{s}']); limb(f'lowerarm_{s}', J[f'hand_{s}'] - J[f'lowerarm_{s}'], T[f'hand_{s}'] - T[f'lowerarm_{s}'])
        limb(f'thigh_{s}', J[f'calf_{s}'] - J[f'thigh_{s}'], T[f'calf_{s}'] - T[f'thigh_{s}']); limb(f'calf_{s}', J[f'foot_{s}'] - J[f'calf_{s}'], T[f'foot_{s}'] - T[f'calf_{s}'])
        d0 = J[f'ball_{s}'] - J[f'foot_{s}']; yaw = lambda v: np.array([v[0], 0, v[2]]); R = align(yaw(d0), yaw(T[f'ball_{s}'] - T[f'foot_{s}'])); mats3[f'foot_{s}'] = (R * g, J[f'foot_{s}'], T[f'foot_{s}']); q = mats3[f'foot_{s}']; mats3[f'ball_{s}'] = (R * g, J[f'ball_{s}'], q[0] @ (J[f'ball_{s}'] - q[1]) + q[2])
        if arm:
            limb(f'hand_{s}', J[f'middle_01_{s}'] - J[f'hand_{s}'], T[f'middle_01_{s}'] - T[f'hand_{s}'], True, J[f'index_01_{s}'] - J[f'pinky_01_{s}'] if f'pinky_01_{s}' in J else J[f'index_01_{s}'] - J[f'ring_01_{s}'], T[f'index_01_{s}'] - T[f'pinky_01_{s}'])
            for fg in ('thumb', 'index', 'middle', 'ring', 'pinky'):
                ns = [f'{fg}_0{i}_{s}' for i in (1, 2, 3)]
                if ns[2] not in J: 
                    for n in ns: mats3[n] = mats3[f'hand_{s}']
                    continue
                for i, n in enumerate(ns):
                    a_, b_ = (ns[i], ns[i + 1]) if i < 2 else (ns[1], ns[2]); limb(n, J[b_] - J[a_], T[b_] - T[a_], i < 2)
        else: limb(f'hand_{s}', J[f'knuckle_{s}'] - J[f'hand_{s}'], T[f'middle_01_{s}'] - T[f'hand_{s}'], False)
    V = np.zeros_like(P)
    for i, n in enumerate(BONES):
        w = W[:, i:i + 1]
        if w.any(): M, s0, t0 = mats3[n]; V += w * ((P - s0) @ M.T + t0)
    # soles on the ground
    ft = W[:, [IX['foot_l'], IX['foot_r'], IX['ball_l'], IX['ball_r']]].sum(1); low = np.percentile(V[ft > .9][:, 1], .3); lg = ft + W[:, [IX['calf_l'], IX['calf_r']]].sum(1) * np.clip(1 - (V[:, 1] - .1) / .35, 0, 1); V[:, 1] -= low * np.clip(lg, 0, 1); print('##', name, 'sole', round(low, 3), 'top', round(V[:, 1].max(), 3), 'width', round(np.ptp(V[:, 0]), 2))
    # ---------- one picture sheet ----------
    UV -= np.floor(UV.mean(1, keepdims=True) - 1e-6) * ((UV.max((1, 2), keepdims=True) > 1.001) | (UV.min((1, 2), keepdims=True) < -.001)); A3 = np.linalg.norm(np.cross(V[TR[:, 1]] - V[TR[:, 0]], V[TR[:, 2]] - V[TR[:, 0]]), axis=1); use = [m for m in range(len(mats)) if (MT == m).any()]; box, area = {}, {}
    for m in use: q = UV[MT == m].reshape(-1, 2); box[m] = [*np.maximum(q.min(0) - .004, -2), *np.minimum(q.max(0) + .004, 3)]; area[m] = max(A3[MT == m].sum() ** .7, 1e-4) if len(use) > 1 else 1
    rect = {}
    def split(ms, x, y, w, h):
        if len(ms) == 1: rect[ms[0]] = [x, y, w, h]; return
        t = sum(area[m] for m in ms); acc = 0; i = 0
        while i < len(ms) - 1 and (acc + area[ms[i]] / 2 < t / 2 or i == 0): acc += area[ms[i]]; i += 1
        f = min(max(acc / t, .12), .88)
        split(ms[:i], x, y, w * f if w >= h else w, h if w >= h else h * f); split(ms[i:], x + (w * f if w >= h else 0), y + (0 if w >= h else h * f), w * (1 - f) if w >= h else w, h if w >= h else h * (1 - f))
    split(sorted(use, key=lambda m: -area[m]), 0, 0, 1, 1); pad = 3 / 1024
    for m in use: s = MT == m; bx = np.array(box[m]); r = np.array(rect[m]); r = np.array([r[0] + pad, r[1] + pad, r[2] - 2 * pad, r[3] - 2 * pad]) if len(use) > 1 else r; bx = bx if len(use) > 1 else np.array([0, 0, 1, 1]); UV[s] = (UV[s] - bx[:2]) / (bx[2:] - bx[:2]) * r[2:] + r[:2]; box[m] = bx.tolist(); rect[m] = r.tolist()
    json.dump({'mats': {mats[m]: [box[m], rect[m]] for m in use}}, open(f'{OUT}/{name}.json', 'w'))
    # ---------- back to Blender for the levels of detail ----------
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in V], [], TR.tolist()); u = me.uv_layers.new(name='atlas'); u.data.foreach_set('uv', UV.reshape(-1)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.validate()
    for i, n in enumerate(BONES):
        ids = np.nonzero(W[:, i])[0]
        if len(ids):
            vg = o.vertex_groups.new(name=n)
            for q in ids: vg.add([int(q)], float(W[q, i]), 'REPLACE')
    pk = Pack(); pk.h['sex'] = sex; pk.h['sh'] = sh; pk.h['bones'] = BONES; bpy.context.view_layer.objects.active = o; o.select_set(True)
    for lod, t in (('lod0', 15000), ('lod1', 4800), ('lod2', 1300)):
        n = len(o.data.polygons)
        if n > t: md = o.modifiers.new('dc', 'DECIMATE'); md.ratio = t / n; md.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='dc')
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(52 if lod == 'lod0' else 70)); d = pk.mesh(lod, o, joints=IX); print('##', name, lod, d['tris'], d['n'])
    pk.save(f'{OUT}/{name}.bin')
for n in NAMES: run(n)
