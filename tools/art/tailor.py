# Tailoring library: cut clothes out of the base body, fit accessories, bake one texture set per outfit, make LODs.
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, noise, Matrix
from mathutils.bvhtree import BVHTree
ROOT = '/tmp/claude-0/s/552883659600/scratchpad'
BASE = ROOT + '/dl/x_Universal_Base/Universal Base Characters[Standard]/'
TEX = BASE + 'Base Characters/Textures/'
HAIR = BASE + 'Hairstyles/Origin at 0/glTF (Godot)/'

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def sel(*obs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or obs[0]
def imp(path):
    b = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in b]
    for o in [o for o in new if o.name.startswith('Icosphere')]: bpy.data.objects.remove(o); new.remove(o) if o in new else None
    new = [o for o in new if o.name in bpy.data.objects]
    for o in new:
        if o.type == 'MESH' and o.data.shape_keys: o.shape_key_clear()
    return new
def smooth01(a, b, x):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)

# ---------- materials (procedural, later baked) ----------
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c]
class N:
    def __init__(s, m): m.use_nodes = True; s.t = m.node_tree; s.t.nodes.clear()
    def __call__(s, ty, ins=None, **kw):
        n = s.t.nodes.new('ShaderNode' + ty)
        for k, v in kw.items(): setattr(n, k, v)
        for k, v in (ins or {}).items():
            i = n.inputs[k]
            if hasattr(v, 'is_output'): s.t.links.new(v, i)
            else: i.default_value = v
        return n
def rgba(c): return (*c, 1)
MATS = {}
def mat(name, color, kind='cloth', color2=None, pattern=None, folds=1.0, image=None, rough=None, tint=None, glow=0, wear=1, nimg=None, orm=None, hue=None):
    """kind: cloth, denim, leather, rubber, metal, plastic, skin, hair"""
    m = bpy.data.materials.new(name); n = N(m)
    geo = n('NewGeometry'); tc = n('TexCoord'); obj = tc.outputs['Object']
    R = {'cloth': .85, 'denim': .88, 'leather': .55, 'rubber': .75, 'metal': .32, 'plastic': .45, 'skin': .52, 'hair': .6, 'tex': .7}[kind] if rough is None else rough
    if image:
        im = n('TexImage', {'Vector': n('UVMap', uv_map='src').outputs[0]}, image=bpy.data.images.load(image, check_existing=True)); base = im.outputs[0]
        if hue: base = n('HueSaturation', {'Hue': hue[0], 'Saturation': hue[1], 'Value': hue[2], 'Color': base}).outputs[0]
        if tint: base = n('MixRGB', {'Fac': 1, 'Color1': base, 'Color2': rgba(tint)}, blend_type='MULTIPLY').outputs[0]
    else:
        base = n('RGB').outputs[0]; base.default_value = rgba(lin(color))
        if pattern == 'camo':
            v = n('TexNoise', {'Vector': obj, 'Scale': 9, 'Detail': 1.5, 'Distortion': 1.2}).outputs[0]
            r = n('ValToRGB', {'Fac': v}); r.color_ramp.interpolation = 'CONSTANT'; cs = [color] + color2; e = r.color_ramp.elements
            e[0].position = 0; e[0].color = rgba(lin(cs[0])); e[1].position = .46; e[1].color = rgba(lin(cs[1]))
            for k, c in enumerate(cs[2:]): x = e.new(.55 + .08 * k); x.color = rgba(lin(c))
            base = r.outputs[0]
        elif pattern:
            sx = n('SeparateXYZ', {'Vector': obj}); ab = {}
            def axis(k):
                v = {'x': 0, 'y': 1, 'z': 2}[k[-1]]
                if not k.startswith('abs'): return sx.outputs[v]
                if k not in ab: ab[k] = n('Math', {0: sx.outputs[v]}, operation='ABSOLUTE').outputs[0]
                return ab[k]
            for conds, col in pattern:
                f = None
                for ax, lo, hi in conds:
                    a_ = n('Math', {0: n('Math', {0: axis(ax), 1: lo}, operation='GREATER_THAN').outputs[0], 1: n('Math', {0: axis(ax), 1: hi}, operation='LESS_THAN').outputs[0]}, operation='MULTIPLY').outputs[0]
                    f = a_ if f is None else n('Math', {0: f, 1: a_}, operation='MULTIPLY').outputs[0]
                base = n('MixRGB', {'Fac': f, 'Color1': base, 'Color2': rgba(lin(col))}).outputs[0]
    # painterly variation: broad value noise plus lighter raised edges and darker creases
    var = n('TexNoise', {'Vector': obj, 'Scale': 7, 'Detail': 3}).outputs[0]
    amt = {'skin': .06, 'hair': .1, 'tex': .06}.get(kind, .22)
    val = n('MapRange', {'Value': var, 'From Min': .3, 'From Max': .7, 'To Min': 1 - amt, 'To Max': 1 + amt}).outputs[0]
    base = n('MixRGB', {'Fac': 1, 'Color1': base, 'Color2': n('CombineXYZ', {0: val, 1: val, 2: val}).outputs[0]}, blend_type='MULTIPLY').outputs[0]
    if kind not in ('skin', 'hair', 'tex') and wear:
        pt = n('MapRange', {'Value': geo.outputs['Pointiness'], 'From Min': .515, 'From Max': .60, 'To Min': 0, 'To Max': .20 * wear}).outputs[0]
        base = n('MixRGB', {'Fac': pt, 'Color1': base, 'Color2': (1, .97, .9, 1)}, blend_type='SCREEN' if kind != 'metal' else 'ADD').outputs[0]
    ao = n('AmbientOcclusion', {'Distance': .09}, samples=12).outputs['AO']
    ao = n('MapRange', {'Value': ao, 'From Min': .25, 'From Max': 1, 'To Min': .34 if kind != 'skin' else .5, 'To Max': 1}).outputs[0]
    col = n('MixRGB', {'Fac': 1, 'Color1': base, 'Color2': n('CombineXYZ', {0: ao, 1: ao, 2: ao}).outputs[0]}, blend_type='MULTIPLY').outputs[0]
    # bump: folds, weave, stitching
    h = None
    if kind in ('cloth', 'denim', 'leather') and folds:
        w = n('TexNoise', {'Vector': n('Mapping', {'Vector': obj, 'Scale': (1.0, 1.0, .55)}).outputs[0], 'Scale': 6.5, 'Detail': 1.2, 'Distortion': .9}).outputs[0]
        ridge = n('Math', {0: n('Math', {0: n('Math', {0: w, 1: .5}, operation='SUBTRACT').outputs[0]}, operation='ABSOLUTE').outputs[0], 1: 5}, operation='MULTIPLY').outputs[0]
        h = n('Math', {0: ridge, 1: .0032 * folds}, operation='MULTIPLY').outputs[0]
    p = n('BsdfPrincipled', {'Base Color': col, 'Roughness': R, 'Metallic': 1 if kind == 'metal' else 0})
    if h: n.t.links.new(n('Bump', {'Height': h, 'Strength': 1, 'Distance': 1}).outputs[0], p.inputs['Normal'])
    if nimg:
        t = n('TexImage', {'Vector': n('UVMap', uv_map='src').outputs[0]}, image=bpy.data.images.load(nimg, check_existing=True)); t.image.colorspace_settings.name = 'Non-Color'; n.t.links.new(n('NormalMap', {'Color': t.outputs[0]}, uv_map='src').outputs[0], p.inputs['Normal'])
    out = n('OutputMaterial', {'Surface': p.outputs[0]})
    em = n('Emission', {'Color': col}); 
    rm = (.5 + .5 * R) if kind == 'metal' else .5 * R - .01
    if glow: rm = 0.0
    er = n('Emission', {'Color': (rm, rm, rm, 1)})
    if orm:
        t = n('TexImage', {'Vector': n('UVMap', uv_map='src').outputs[0]}, image=bpy.data.images.load(orm, check_existing=True)); t.image.colorspace_settings.name = 'Non-Color'; sp = n('SeparateColor', {'Color': t.outputs[0]})
        mt = n('Math', {0: sp.outputs[2], 1: .5}, operation='GREATER_THAN').outputs[0]; q = n('Math', {0: n('Math', {0: n('Math', {0: sp.outputs[1], 1: .98}, operation='MINIMUM').outputs[0], 1: .5}, operation='MULTIPLY').outputs[0], 1: n('Math', {0: mt, 1: .5}, operation='MULTIPLY').outputs[0]}, operation='ADD').outputs[0]
        n.t.links.new(q, er.inputs[0])
    m['k'] = 1; MATS[name] = (m, n, p, out, em, er)
    return m
def nodes_mode(mode):
    for m, n, p, out, em, er in MATS.values():
        n.t.links.new({'pbr': p, 'color': em, 'rough': er}[mode].outputs[0], out.inputs[0])

# ---------- the body ----------
class Body:
    def __init__(s, sex, tone='Light'):
        s.sex = sex; f = 'Superhero_%s_FullBody' % ('Male' if sex == 'm' else 'Female')
        obs = imp(BASE + 'Base Characters/Godot - UE/' + f + '.gltf')
        s.arm = [o for o in obs if o.type == 'ARMATURE'][0]; ms = [o for o in obs if o.type == 'MESH']
        s.body = max(ms, key=lambda o: len(o.data.vertices)); s.eyes = [o for o in ms if 'Eyes' in o.data.materials[0].name][0]; s.brows = [o for o in ms if 'Hair' in o.data.materials[0].name][0]
        for o in ms:
            while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
            o.data.uv_layers[0].name = 'src'; sel(o); bpy.ops.object.shade_smooth()
            if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        T = TEX + ({'mLight': 'T_Superhero_Male_Ligh', 'mDark': 'T_Superhero_Male_Dark', 'fLight': 'T_Superhero_Female_Light_BaseColor', 'fDark': 'T_Superhero_Female_Dark_BaseColor'}[sex + tone]) + '.png'
        s.skin = T; s.parts = []; s.cover = []
        # weld the doubled seam verts so shells and smoothing do not crack
        for o in ms:
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
        s.bvh = BVHTree.FromObject(s.body, bpy.context.evaluated_depsgraph_get())
        s.bones = {b.name: b.head_local.copy() for b in s.arm.data.bones}
        s.gi = {g.index: g.name for g in s.body.vertex_groups}
    def weights(s, o): return [{s_.name if False else o.vertex_groups[g.group].name: g.weight for g in v.groups} for v in o.data.vertices]
    def dup(s, name):
        o = s.body.copy(); o.data = s.body.data.copy(); o.name = name; bpy.context.scene.collection.objects.link(o); return o
    def shell(s, name, region, off, m, smooth=6, cuts=(), hem=.008, wr=0, key=0, keep=False, hug=None, flare=None, push=True):
        """region(co, w)->bool on verts; cuts: list of (point, normal) planes for clean hems; off: m or fn(co,w); wr: wrinkle size"""
        o = s.dup(name); bm = bmesh.new(); bm.from_mesh(o.data)
        for p, nn in cuts: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=nn, dist=1e-5)
        dl = bm.verts.layers.deform.active; names = {g.index: g.name for g in o.vertex_groups}
        W = lambda v: {names[k]: x for k, x in v[dl].items()}
        keepf = [f for f in bm.faces if region(f.calc_center_median(), W(f.verts[0]))]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in set(keepf)], context='FACES'); bm.normal_update()
        nrm = {v: v.normal.copy() for v in bm.verts}; O = {}
        for v in bm.verts: O[v] = off(v.co, W(v)) if callable(off) else off
        for v in bm.verts: v.co += nrm[v] * O[v]
        for i in range(smooth): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        s.fair(bm); bm.normal_update()
        if wr:
            for v in bm.verts:
                c = v.co; q = Vector((c.x * 9, c.y * 9, c.z * 16 + key * 7)); a = 1 - abs(noise.noise(q)) * 2.2; b = 1 - abs(noise.noise(q * 2.1)) * 2.2
                v.co += v.normal * (a * .7 + b * .3) * wr
        if flare:
            for v in bm.verts: v.co += v.normal * flare(v.co)
        if push:  # never sink into the body underneath
            for v in bm.verts:
                loc, no, idx, d = s.bvh.find_nearest(v.co)
                if loc is not None:
                    side = (v.co - loc).dot(no); mn = (O.get(v, .004) if v in O else .004) * .55
                    if side < mn: v.co = loc + no * mn
        bm.to_mesh(o.data); bm.free(); o.data.materials.clear(); o.data.materials.append(m)
        if hem: s.solid(o, hem)
        sel(o); bpy.ops.object.shade_smooth(); s.parts.append(o); s.cover.append((region, min(.012, 1)))
        return o
    def fair(s, bm, n=8):  # even out jagged garment edges
        nb = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in bm.verts if v.is_boundary}
        for i in range(n):
            new = {v: (v.co * 2 + q[0].co + q[1].co) / 4 for v, q in nb.items() if len(q) == 2}
            for v, c in new.items(): v.co = c
    def solid(s, o, t):
        md = o.modifiers.new('sol', 'SOLIDIFY'); md.thickness = t; md.offset = -1; md.use_rim_only = True; md.use_rim = True; sel(o); bpy.ops.object.modifier_apply(modifier='sol')
    def bind(s, o, bone=None):
        o.vertex_groups.clear()
        if bone: 
            g = o.vertex_groups.new(name=bone); g.add(range(len(o.data.vertices)), 1, 'REPLACE')
        else:
            for g in s.body.vertex_groups: o.vertex_groups.new(name=g.name)
            md = o.modifiers.new('dt', 'DATA_TRANSFER'); md.object = s.body; md.use_vert_data = True; md.data_types_verts = {'VGROUP_WEIGHTS'}; md.vert_mapping = 'POLYINTERP_NEAREST'; md.layers_vgroup_select_src = 'ALL'; md.layers_vgroup_select_dst = 'NAME'
            sel(o); bpy.ops.object.modifier_apply(modifier='dt')
        if not o.data.uv_layers: o.data.uv_layers.new(name='src')
        o.data.uv_layers[0].name = 'src'; o['newuv'] = 1; s.parts.append(o); return o
    def remeshed(s, name, region, inflate, voxel, m, smooth=10, grow=0, floor=None, cuttop=None, sole=None):
        """Fused, padded version of a body region (boots, mittens): inflate, voxel-merge, smooth."""
        o = s.dup(name); bm = bmesh.new(); bm.from_mesh(o.data)
        dl = bm.verts.layers.deform.active; names = {g.index: g.name for g in o.vertex_groups}
        bad = [f for f in bm.faces if not region(f.calc_center_median(), {names[k]: x for k, x in f.verts[0][dl].items()})]
        bmesh.ops.delete(bm, geom=bad, context='FACES'); bm.normal_update()
        n0 = {v: v.normal.copy() for v in bm.verts}
        for v in bm.verts: v.co += n0[v] * inflate
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(o.data); bm.free()
        o.data.materials.clear(); o.data.materials.append(m); o.data.remesh_voxel_size = voxel; sel(o); bpy.ops.object.voxel_remesh()
        bm = bmesh.new(); bm.from_mesh(o.data)
        for i in range(smooth): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update()
        for v in bm.verts: v.co += v.normal * grow
        if floor is not None:
            for v in bm.verts:
                if v.co.z < floor + .02: v.co.z = floor + max(0, v.co.z - floor) * .2 if v.co.z > floor else floor
        if cuttop:
            g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=cuttop[0], plane_no=cuttop[1], clear_outer=True)
        bm.to_mesh(o.data); bm.free(); s.solid(o, .01)
        if sole:
            o.data.materials.append(sole[0])
            for f in o.data.polygons:
                if f.center.z < sole[1]: f.material_index = 1
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = .5; sel(o); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth()
        s.cover.append((region, .01)); return s.bind(o)
    def boot(s, m, sole, top=.32, pad=.013, cuff=.006, toe=.012, nm='boot', trim=None, stripe=None):
        """Footwear lofted from horizontal slices of the real foot, so it always encloses it."""
        for sx in (-1, 1):
            V = [v.co for v in s.body.data.vertices if v.co.z < top + .05 and v.co.x * sx > 0 and abs(v.co.x) < .4]; cx = s.bones['foot_l'].x * sx; cy = s.bones['foot_l'].y - .02; K = 28
            zs = [-.016, -.013, .004, .02, .036, .052, .068, .085, .105, .13, .16] + [z for z in [.19 + .035 * i for i in range(12)] if z < top - .012] + [top - .008, top]
            zs = [z for z in zs if z <= top]
            bm = bmesh.new(); rings = []
            for i, z in enumerate(zs):
                q = [v for v in V if abs(v.z - max(.008, z)) < .02]; r = []
                for k in range(K):
                    a_ = 2 * math.pi * k / K; d = Vector((math.cos(a_), math.sin(a_)))
                    e = max((v.x - cx) * d.x + (v.y - cy) * d.y for v in q) + pad   # support function of the slice
                    r.append(e)
                # support function -> outline points (intersection of neighbouring tangent lines)
                pts = []
                for k in range(K):
                    a0 = 2 * math.pi * k / K; h = (r[(k + 1) % K] - r[k - 1]) / (2 * 2 * math.pi / K); x = r[k] * math.cos(a0) - h * math.sin(a0); y = r[k] * math.sin(a0) + h * math.cos(a0)
                    f = smooth01(0, -.16, y); grow = 1 + (toe / .1) * f * (1 if z < .09 else 0) + (cuff / .06 if i >= len(zs) - 2 else 0) + (.02 if z < .004 else 0)
                    pts.append(bm.verts.new((cx + x * grow, cy + y * grow, z)))
                rings.append(pts)
            for a0, b0 in zip(rings, rings[1:]):
                for k in range(K): bm.faces.new((a0[k], a0[(k + 1) % K], b0[(k + 1) % K], b0[k]))
            bm.faces.new(rings[0][::-1])
            mid = [v for r in rings[4:-2] for v in r]
            for _ in range(3): bmesh.ops.smooth_vert(bm, verts=mid, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=False)
            me = bpy.data.meshes.new(nm); bm.normal_update(); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(o)
            me.materials.append(m); me.materials.append(sole); me.materials.append(trim or m)
            for f in me.polygons: f.material_index = 1 if f.center.z < .022 else (2 if trim and (f.center.z > top - .03) else 0)
            sel(o); md = o.modifiers.new('sol', 'SOLIDIFY'); md.thickness = .008; md.offset = -1; md.use_rim_only = True; bpy.ops.object.modifier_apply(modifier='sol'); bpy.ops.object.shade_smooth_by_angle(angle=.9); s.bind(o)
    def box(s, name, c, d, m, bone=None, rot=(0, 0, 0), bev=.006, taper=None, seg=2):
        bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.name = name; o.scale = d; sel(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = seg; bpy.ops.object.modifier_apply(modifier='b'); bpy.ops.object.shade_smooth_by_angle(angle=.7); o.data.materials.append(m); return s.bind(o, bone)
    def cyl(s, name, c, r, h, m, bone=None, rot=(0, 0, 0), bev=.004, vs=20, r2=None):
        bpy.ops.mesh.primitive_cone_add(vertices=vs, radius1=r, radius2=r if r2 is None else r2, depth=h, location=c, rotation=rot); o = bpy.context.object; o.name = name; sel(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if bev: md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = 2; md.angle_limit = .6; bpy.ops.object.modifier_apply(modifier='b')
        bpy.ops.object.shade_smooth_by_angle(angle=.7); o.data.materials.append(m); return s.bind(o, bone)
    def tube(s, name, pts, r, m, bone=None, res=6, cyclic=False):
        cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
        for p, q in zip(sp.points, pts): p.co = (*q, 1)
        sp.use_endpoint_u = True; sp.use_cyclic_u = cyclic; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.resolution_u = res; o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o); sel(o); bpy.ops.object.convert(target='MESH'); o = bpy.context.object
        o.data.materials.append(m); bpy.ops.object.shade_smooth(); return s.bind(o, bone)
    def hair(s, f, color, k=1.0):
        obs = imp(HAIR + f + '.gltf'); o = [x for x in obs if x.type == 'MESH'][0]
        img = HAIR + ('T_Hair_2_BaseColor.png' if '2' in o.data.materials[0].name else 'T_Hair_1_BaseColor.png')
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        for x in obs:
            if x is not o: bpy.data.objects.remove(x)
        sel(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers[0].name = 'src'; m = mat('hair_' + f, '#ffffff', 'hair', image=img, tint=[min(4, c * 3.2 * k) for c in lin(color)]); o.data.materials.clear(); o.data.materials.append(m)
        head = s.bones['Head']; zs = [v.co.z for v in o.data.vertices]
        if max(zs) < 1.0:
            for v in o.data.vertices: v.co += head
        bpy.ops.object.shade_smooth(); o.vertex_groups.clear(); g = o.vertex_groups.new(name='Head'); g.add(range(len(o.data.vertices)), 1, 'REPLACE'); s.parts.append(o); return o

    # ---------- finish ----------
    def assemble(s, name, bare, browcol='#3a2618', eye=None, headscale=1.9):
        """bare(co,w): body faces that stay visible as skin"""
        sk = mat('skin', '#ffffff', 'skin', image=s.skin); b = s.dup('skinmesh'); bm = bmesh.new(); bm.from_mesh(b.data)
        dl = bm.verts.layers.deform.active; names = {g.index: g.name for g in b.vertex_groups}
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not bare(f.calc_center_median(), {names[k]: x for k, x in f.verts[0][dl].items()})], context='FACES'); bm.to_mesh(b.data); bm.free()
        b.data.materials.clear(); b.data.materials.append(sk)
        ey = mat('eye', '#ffffff', 'skin', image=TEX + 'T_Eye_Brown.png', rough=.15); s.eyes.data.materials.clear(); s.eyes.data.materials.append(ey)
        bt = TEX + ('T_Hair_1_BaseColor.png' if s.sex == 'm' else 'T_Hair_2_BaseColor.png'); br = mat('brow', '#ffffff', 'hair', image=bt, tint=[c * 3 for c in lin(browcol)]); s.brows.data.materials.clear(); s.brows.data.materials.append(br)
        allp = [o for o in [b, s.eyes, s.brows] + s.parts if len(o.data.polygons)]; lead = allp[0]
        for o in allp:
            if o.get('newuv'):
                sel(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.01); bpy.ops.object.mode_set(mode='OBJECT')
            a = o.data.uv_layers.new(name='atlas', do_init=True); o.data.uv_layers['src'].active = False
            for l in o.data.uv_layers: l.active_render = l.name == 'atlas'
            o.data.uv_layers.active = o.data.uv_layers['atlas']
            sc = {'skinmesh': 1.0}.get(o.name, 1.0)
            o['part'] = o.name
        # texel density: even everywhere, the head gets more
        sel(*allp, active=lead); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
        hz = s.bones['neck_01'].z + .03
        for o in allp:
            uv = o.data.uv_layers['atlas'].data; small = o is s.eyes or o is s.brows
            for p in o.data.polygons:
                k = headscale if (o is b and p.center.z > hz) else (1.2 if small else .8 if o.name.startswith('Hair') or 'hair' in o.data.materials[0].name else 1)
                if k != 1:
                    for li in p.loop_indices: uv[li].uv = uv[li].uv * k
        sel(*allp, active=lead); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin=.004, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
        sel(*allp, active=lead); bpy.ops.object.join(); o = bpy.context.object; o.name = name; s.out = o
        # tidy weights: four strongest, normalised
        bpy.ops.object.vertex_group_limit_total(limit=4); bpy.ops.object.vertex_group_normalize_all(lock_active=False)
        for m2 in list(o.modifiers): o.modifiers.remove(m2)
        md = o.modifiers.new('Armature', 'ARMATURE'); md.object = s.arm; o.parent = s.arm
        return o
    def bake(s, outdir, size=1024, spp=6):
        o = s.out; os.makedirs(outdir, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.render.bake.margin = 6
        res = {}
        for mode, ty in (('color', 'EMIT'), ('rough', 'EMIT'), ('pbr', 'NORMAL')):
            im = bpy.data.images.new(f'{o.name}_{mode}', size, size, float_buffer=False); im.colorspace_settings.name = 'sRGB' if mode == 'color' else 'Non-Color'
            nodes_mode(mode)
            for m, n, *_ in MATS.values():
                t = n.t.nodes.new('ShaderNodeTexImage'); t.image = im; t.name = 'BK'; n.t.nodes.active = t
            sel(o); sc.cycles.samples = spp if mode == 'color' else (4 if mode == 'pbr' else 1)
            bpy.ops.object.bake(type=ty, use_clear=True)
            for m, n, *_ in MATS.values(): n.t.nodes.remove(n.t.nodes['BK'])
            im.filepath_raw = f'{outdir}/{o.name}_{mode}.png'; im.file_format = 'PNG'; im.save(); res[mode] = im
        # final preview material from the baked maps
        m = bpy.data.materials.new(o.name + '_final'); n = N(m); c = n('TexImage', image=res['color']); nm = n('TexImage', image=res['pbr']); r = n('TexImage', image=res['rough'])
        p = n('BsdfPrincipled', {'Base Color': c.outputs[0], 'Normal': n('NormalMap', {'Color': nm.outputs[0]}).outputs[0]})
        v = n('Math', {0: r.outputs[0], 1: .5}, operation='GREATER_THAN').outputs[0]; q = n('Math', {0: n('Math', {0: r.outputs[0], 1: 2}, operation='MULTIPLY').outputs[0], 1: 1}, operation='FRACT').outputs[0]
        n.t.links.new(v, p.inputs['Metallic']); n.t.links.new(n('Math', {0: r.outputs[0], 1: 2}, operation='MULTIPLY').outputs[0] if False else n('Math', {0: n('Math', {0: r.outputs[0], 1: 2}, operation='MULTIPLY').outputs[0], 1: 1.0}, operation='WRAP' if False else 'MODULO').outputs[0], p.inputs['Roughness'])
        n('OutputMaterial', {'Surface': p.outputs[0]})
        o.data.materials.clear(); o.data.materials.append(m)
        for pl in o.data.polygons: pl.material_index = 0
        o.data.uv_layers.remove(o.data.uv_layers['src']); return o

ANIM = ROOT + '/dl/x_Universal_Animation_Library_S/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
def pose(arm, clip, t):
    if clip not in bpy.data.actions: 
        for o in imp(ANIM):
            if o.type == 'MESH' or o.type == 'ARMATURE': bpy.data.objects.remove(o)
    a = bpy.data.actions[[k for k in bpy.data.actions.keys() if k == clip or k.startswith(clip + '.') or k.startswith(clip + '_')][0]]
    arm.animation_data_create(); arm.animation_data.action = a
    if hasattr(a, 'slots') and a.slots: arm.animation_data.action_slot = a.slots[0]
    bpy.context.scene.frame_set(int(t * bpy.context.scene.render.fps))
def decimate(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: sel(o); md = o.modifiers.new('dc', 'DECIMATE'); md.ratio = tris / n; md.use_collapse_triangulate = True; bpy.ops.object.modifier_move_to_index(modifier='dc', index=0); bpy.ops.object.modifier_apply(modifier='dc')
def studio(out, targets, res=(1400, 900), dist=4.4, h=1.05, spp=24, hdr=1.0):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True
    if not sc.camera:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
        for rot, e, c in (((.9, .15, .5), 3.4, (1, .95, .85)), ((1.2, 0, -2.4), 1.8, (.6, .8, 1))):
            l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = e; l.data.color = c; l.data.angle = .1; l.rotation_euler = rot; sc.collection.objects.link(l)
        sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.35, .55, .85, 1); bg.inputs[1].default_value = .8 * hdr
        bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -.012)); g = bpy.context.object; gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.25, .4, .7, 1); g.data.materials.append(gm); g.name = 'groundplane'
    c = sc.camera; c.location = (0, -dist, h + .25); c.rotation_euler = (Vector((0, 0, h * .88)) - c.location).to_track_quat('-Z', 'Y').to_euler()
    sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
