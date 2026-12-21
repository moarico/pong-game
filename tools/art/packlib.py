# SDP1 writer from plain numpy arrays (three.js space, metres).
import numpy as np, json, struct
class Raw:
    def __init__(s, **h): s.h = {'meshes': {}, **h}; s.b = bytearray()
    def put(s, a):
        while len(s.b) % 4: s.b.append(0)
        o = len(s.b); s.b += np.ascontiguousarray(a).tobytes(); return o
    def mesh(s, name, P, N, UV, C, I, extra=None, weld=True):
        P = np.asarray(P, float); N = np.asarray(N, float); I = np.asarray(I).reshape(-1)
        if weld:
            key = np.concatenate([np.round(P, 5), np.round(N, 2)] + ([np.round(UV, 4)] if UV is not None else []) + ([np.round(C, 2)] if C is not None else []), 1); _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1)[I]; order = np.full(len(f), -1); seen = []
            for k in I:
                if order[k] < 0: order[k] = len(seen); seen.append(k)
            I = order[I]; f = f[np.array(seen)]; P = P[f]; N = N[f]; UV = None if UV is None else UV[f]; C = None if C is None else C[f]
        lo = P.min(0); hi = P.max(0); rg = np.maximum(hi - lo, 1e-6); N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
        d = {'n': len(P), 'lo': np.round(lo, 5).tolist(), 'hi': np.round(hi, 5).tolist(), 'tris': len(I) // 3}
        d['p'] = s.put(np.concatenate([np.round((P - lo) / rg * 65535).astype(np.uint16), np.zeros((len(P), 1), np.uint16)], 1)); d['nr'] = s.put(np.concatenate([np.round(N * 127).astype(np.int8), np.zeros((len(P), 1), np.int8)], 1))
        if UV is not None:
            if UV.min() >= -.001 and UV.max() <= 1.001: d['uv'] = s.put(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16))
            else: d['uvf'] = s.put(UV.astype(np.float32))
        if C is not None: d['c'] = s.put(np.round(np.clip(C, 0, 1) * 255).astype(np.uint8))
        d['i'] = s.put(I.astype(np.uint16 if len(P) < 65536 else np.uint32)); d['i32'] = len(P) >= 65536; d['ni'] = len(I)
        if extra: d.update(extra)
        s.h['meshes'][name] = d; return d
    def save(s, path):
        j = json.dumps(s.h, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(b'SDP1' + struct.pack('<I', len(j)) + j + bytes(s.b))
