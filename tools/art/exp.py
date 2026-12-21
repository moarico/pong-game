# Compact model container: b'SDP1' + u32 json length + json + padding + payload. y-up, metres.
import bpy, json, struct, numpy as np, math
BONES = None
class Pack:
    def __init__(s): s.h = {'meshes': {}}; s.b = bytearray()
    def put(s, a):
        while len(s.b) % 4: s.b.append(0)
        o = len(s.b); s.b += a.tobytes(); return o
    def mesh(s, name, o, joints=None, color=False, uv=True, extra=None, prec=65535):
        dg = bpy.context.evaluated_depsgraph_get(); arm = [m for m in o.modifiers if m.type == 'ARMATURE']; vis = [m.show_viewport for m in arm]
        for m in arm: m.show_viewport = False
        dg.update(); ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles(); nl = len(me.loops); lt = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('loops', lt)
        vi = np.empty(nl, np.int64); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); M = np.array(o.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
        no = np.empty(nl * 3); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3) @ np.linalg.inv(M[:3, :3]); no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9
        cols = [vi[:, None].astype(float), np.round(no, 2)]
        U = None
        if uv and me.uv_layers:
            U = np.empty(nl * 2); (me.uv_layers.get('atlas') or me.uv_layers[0]).data.foreach_get('uv', U); U = U.reshape(-1, 2); cols.append(np.round(U, 4))
        C = None
        if color and me.color_attributes:
            ca = me.color_attributes[0]; C = np.empty(len(ca.data) * 4); ca.data.foreach_get('color', C); C = C.reshape(-1, 4); C = C if ca.domain == 'CORNER' else C[vi]; cols.append(np.round(C, 2))
        key = np.concatenate(cols, 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); idx = inv[lt]
        # vertex order of first use: friendlier to the GPU cache
        order = np.full(len(first), -1); n = 0; seen = []
        for k in idx:
            if order[k] < 0: order[k] = n; seen.append(k); n += 1
        idx = order[idx]; first = first[np.array(seen)]
        P = co[vi[first]][:, [0, 2, 1]] * [1, 1, -1]; Nn = no[first][:, [0, 2, 1]] * [1, 1, -1]; lo = P.min(0); hi = P.max(0); rg = np.maximum(hi - lo, 1e-6)
        d = {'n': int(len(first)), 'lo': np.round(lo, 5).tolist(), 'hi': np.round(hi, 5).tolist(), 'tris': int(len(idx) // 3)}
        d['p'] = s.put(np.concatenate([np.round((P - lo) / rg * 65535).astype(np.uint16), np.zeros((len(P), 1), np.uint16)], 1)); d['nr'] = s.put(np.concatenate([np.round(Nn * 127).astype(np.int8), np.zeros((len(P), 1), np.int8)], 1))
        if U is not None:
            u = U[first].copy(); u[:, 1] = 1 - u[:, 1]; ul, uh = u.min(0), u.max(0)
            if ul.min() >= -.001 and uh.max() <= 1.001: d['uv'] = s.put(np.round(np.clip(u, 0, 1) * 65535).astype(np.uint16))
            else: d['uvf'] = s.put(u.astype(np.float32))
        if C is not None: d['c'] = s.put(np.round(np.clip(C[first], 0, 1) * 255).astype(np.uint8))
        if joints:
            gn = {g.index: joints.get(g.name, 0) for g in o.vertex_groups}; J = np.zeros((len(first), 4), np.uint8); W = np.zeros((len(first), 4), np.uint8); V = me.vertices
            for k, f in enumerate(first):
                g = sorted(((x.weight, gn[x.group]) for x in V[int(vi[f])].groups if x.weight > 0), reverse=True)[:4]; t = sum(x for x, _ in g) or 1; w = [round(x / t * 255) for x, _ in g]
                if w: w[0] += 255 - sum(w)
                else: g = [(1, 0)]; w = [255]
                for q in range(len(g)): J[k, q] = g[q][1]; W[k, q] = w[q]
            d['j'] = s.put(J); d['w'] = s.put(W)
        d['i'] = s.put(idx.astype(np.uint16 if len(first) < 65536 else np.uint32)); d['i32'] = len(first) >= 65536; d['ni'] = int(len(idx))
        if extra: d.update(extra)
        ev.to_mesh_clear()
        for m, v in zip(arm, vis): m.show_viewport = v
        s.h['meshes'][name] = d; return d
    def save(s, path):
        j = json.dumps(s.h, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        open(path, 'wb').write(b'SDP1' + struct.pack('<I', len(j)) + j + bytes(s.b))
