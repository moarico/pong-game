import json, struct, numpy as np, glob, sys
def load(p):
    b = open(p, 'rb').read()
    if b[:4] == b'glTF':
        n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bin_ = b[28 + n:]
    else: g = json.loads(b); bin_ = open(p.rsplit('/', 1)[0] + '/' + g['buffers'][0]['uri'], 'rb').read()
    return g, bin_
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def acc(g, b, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; c = NC[a['type']]; d = CT[a['componentType']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    st = v.get('byteStride'); 
    if st and st != c * d().nbytes: return np.stack([np.frombuffer(b, d, c, o + k * st) for k in range(a['count'])])
    return np.frombuffer(b, d, a['count'] * c, o).reshape(-1, c)
def skeleton(g):
    par = {}; [par.__setitem__(c, i) for i, n in enumerate(g['nodes']) for c in n.get('children', [])]
    J = g['skins'][0]['joints']; return {g['nodes'][j]['name']: (g['nodes'][par[j]]['name'] if j in par else None, np.array(g['nodes'][j].get('translation', [0, 0, 0])), np.array(g['nodes'][j].get('rotation', [0, 0, 0, 1])), g['nodes'][j].get('scale')) for j in J}
if __name__ == '__main__':
    R = '/tmp/claude-0/s/552883659600/scratchpad/dl/'; P = {'M': R + 'x_Universal_Base/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf', 'F': R + 'x_Universal_Base/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Female_FullBody.gltf', 'A': R + 'x_Universal_Animation_Library_S/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb', 'A2': R + 'x_Universal_Animation_Library_2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb'}
    S = {k: skeleton(load(p)[0]) for k, p in P.items()}
    for n in S['M']:
        if 'leaf' in n: continue
        q = [abs(np.dot(S['M'][n][2], S[k][n][2])) for k in ('F', 'A', 'A2')]; t = [np.round(S[k][n][1], 3).tolist() for k in ('M', 'F', 'A')]
        if n.split('_')[0] in ('root', 'pelvis', 'spine', 'neck', 'Head', 'clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball') or min(q) < .995: print(n, 'par', S['M'][n][0], 'rotdot', np.round(q, 4).tolist(), t, S['M'][n][3])
    print({k: g for k, g in ((n['name'], (n.get('rotation'), n.get('scale'))) for n in load(P['A'])[0]['nodes'] if n['name'] in ('Armature', 'root', 'Rig'))})
