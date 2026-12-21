import sys; sys.path.insert(0, '/tmp/claude-0/s/552883659600/scratchpad/art')
import skel, numpy as np, json, struct
S = '/tmp/claude-0/s/552883659600/scratchpad/'; R = S + 'dl/'
BP = R + 'x_Universal_Base/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_%s_FullBody.gltf'
LIB = [skel.load(R + 'x_Universal_Animation_Library_S/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'), skel.load(R + 'x_Universal_Animation_Library_2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb')]
head = open(S + 'art/out/rookie.bin', 'rb').read(); n = struct.unpack('<I', head[4:8])[0]; BONES = json.loads(head[8:8 + n])['bones']
def qmul(a, b): x1, y1, z1, w1 = np.moveaxis(a, -1, 0); x2, y2, z2, w2 = np.moveaxis(b, -1, 0); return np.stack([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2], -1)
def inv(q): return q * [-1, -1, -1, 1]
out = {'bones': BONES, 'skel': {}, 'clips': {}}; pay = bytearray()
def chain(g):  # nodes above the root bone
    par = {}; [par.__setitem__(c, i) for i, nd in enumerate(g['nodes']) for c in nd.get('children', [])]; i = next(k for k, nd in enumerate(g['nodes']) if nd['name'] == 'root'); r = []
    while i in par: i = par[i]; r.append((g['nodes'][i]['name'], g['nodes'][i].get('translation'), g['nodes'][i].get('rotation'), g['nodes'][i].get('scale')))
    return r
for sx, f in (('m', 'Male'), ('f', 'Female')):
    g, b = skel.load(BP % f); sk = skel.skeleton(g); print(sx, chain(g), sk['root'])
    out['skel'][sx] = {'parent': [BONES.index(sk[x][0]) if sk[x][0] in BONES else -1 for x in BONES], 't': np.round([sk[x][1] for x in BONES], 6).tolist(), 'q': np.round([sk[x][2] for x in BONES], 6).tolist()}
CL = {0: 'Idle_Loop Walk_Loop Jog_Fwd_Loop Sprint_Loop Crouch_Idle_Loop Crouch_Fwd_Loop Jump_Start Jump_Loop Jump_Land Swim_Fwd_Loop Swim_Idle_Loop Driving_Loop Dance_Loop Hit_Chest Death01 Pistol_Idle_Loop Pistol_Reload Interact Roll Sitting_Idle_Loop Sword_Attack'.split(), 1: 'Chest_Open ClimbUp_1m Consume Idle_FoldArms_Loop NinjaJump_Idle_Loop Slide_Loop TreeChopping_Loop Yes Hit_Knockback Idle_No_Loop Melee_Hook'.split()}
for li, names in CL.items():
    g, b = LIB[li]; sk = skel.skeleton(g); nm = {i: nd['name'] for i, nd in enumerate(g['nodes'])}; print(chain(g))
    for a in g['animations']:
        if a['name'] not in names: continue
        T = max(g['accessors'][s['input']]['max'][0] for s in a['samplers']); loop = a['name'].endswith('Loop'); nf = max(2, int(round(T * 20)) + 1); ts = np.linspace(0, T, nf); Q = np.zeros((nf, len(BONES), 4)); Q[..., 3] = 1; pel = np.zeros((nf, 3))
        for ch in a['channels']:
            nme = nm.get(ch['target']['node']); 
            if nme not in BONES: continue
            s = a['samplers'][ch['sampler']]; t = skel.acc(g, b, s['input'])[:, 0].astype(float); v = skel.acc(g, b, s['output']).astype(float); k = BONES.index(nme)
            if s.get('interpolation') == 'CUBICSPLINE': v = v[1::3]
            i1 = np.clip(np.searchsorted(t, ts, 'right'), 1, max(1, len(t) - 1)) if len(t) > 1 else np.zeros(nf, int); i0 = np.maximum(i1 - 1, 0); f = np.clip((ts - t[i0]) / np.maximum(t[i1] - t[i0], 1e-6), 0, 1)[:, None] if len(t) > 1 else np.zeros((nf, 1))
            if ch['target']['path'] == 'rotation':
                q0 = v[i0]; q1 = v[i1]; q1 = np.where((q0 * q1).sum(1, keepdims=True) < 0, -q1, q1); q = q0 * (1 - f) + q1 * f; q /= np.linalg.norm(q, axis=1, keepdims=True); Q[:, k] = qmul(np.broadcast_to(inv(sk[nme][2]), q.shape), q)
            elif ch['target']['path'] == 'translation' and nme == 'pelvis': pel = v[i0] * (1 - f) + v[i1] * f - sk['pelvis'][1]
        for k in range(1, nf): Q[k] = np.where((Q[k] * Q[k - 1]).sum(-1, keepdims=True) < 0, -Q[k], Q[k])
        while len(pay) % 4: pay.append(0)
        o = len(pay); pay += np.round(Q * 32767).astype(np.int16).tobytes(); o2 = len(pay); pay += pel.astype(np.float32).tobytes(); out['clips'][a['name']] = {'n': nf, 'T': round(float(T), 4), 'loop': loop, 'q': o, 'p': o2}
        print(a['name'], nf, 'pelvis range', np.round(np.ptp(pel, 0), 3), 'end', np.round(pel[-1], 3))
j = json.dumps(out, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(S + 'art/out/anims.bin', 'wb').write(b'SDP1' + struct.pack('<I', len(j)) + j + bytes(pay)); print(len(j), len(pay))
