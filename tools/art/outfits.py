import sys, os; sys.path.insert(0, '/tmp/claude-0/s/552883659600/scratchpad/art')
from tailor import *
V = Vector
Z = lambda z: (V((0, 0, z)), V((0, 0, 1)))
XP = lambda x: [(V((x, 0, 0)), V((1, 0, 0))), (V((-x, 0, 0)), V((1, 0, 0)))]
arm = lambda c: abs(c.x) > .2 and c.z > 1.28
neck = lambda c, r=.085, z=1.47: c.z > z and math.hypot(c.x, c.y - .03) < r
def tee(b, m, sleeve=.37, hem=.97, loose=.010, nr=.085, wr=.0018, off=.008, neckz=1.44, sm=9):
    H = b.bones['neck_01'].z
    return b.shell('tee', lambda c, w: c.z > hem and abs(c.x) < sleeve and c.z < H + .04 and not (c.z > neckz and math.hypot(c.x, c.y - .035) < nr), lambda c, w: off + loose * smooth01(1.25, 1.0, c.z) * (not arm(c)) + loose * .8 * smooth01(.22, max(.3, sleeve), abs(c.x)), m, smooth=sm, cuts=[Z(hem)] + XP(sleeve), wr=wr, key=3)
def longs(b, m, hem=.95, off=.013, wrist=.67, nr=.075, loose=.014, wr=.003, sm=14):
    return tee(b, m, sleeve=wrist, hem=hem, loose=loose, nr=nr, wr=wr, off=off, sm=sm)
def pants(b, m, lo=.295, loose=.012, wr=.004, tuck=True, hi=1.02, off=.012):
    return b.shell('pants', lambda c, w: lo < c.z < hi and not arm(c) and abs(c.x) < .4, lambda c, w: off + loose * smooth01(.75, .35, c.z) - (.009 * smooth01(lo + .07, lo, c.z) if tuck else 0), m, smooth=14, cuts=[Z(hi), Z(lo)], wr=wr, key=1)
def belt(b, m, steel, z=1.0, off=.024):
    b.shell('belt', lambda c, w: z - .022 < c.z < z + .022 and not arm(c), off, m, smooth=16, cuts=[Z(z - .022), Z(z + .022)], hem=.006); y = min(v.co.y for v in b.body.data.vertices if abs(v.co.z - z) < .02 and abs(v.co.x) < .05)
    b.box('buckle', (0, y - off - .002, z), (.05, .012, .036), steel, 'pelvis')
def pouches(b, m, xs=((.15, .02),), z=.965):
    for x, y in xs:
        for sx in (-1, 1): b.box('pouch', (sx * (x + .02), y - .03, z), (.045, .095, .095), m, None, rot=(0, sx * -.1, 0), bev=.012); b.box('flap', (sx * (x + .024), y - .03, z + .036), (.05, .101, .032), m, None, rot=(0, sx * -.1, 0), bev=.01)
def knees(b, m):
    kz = b.bones['calf_l'].z
    b.shell('knee', lambda c, w: abs(c.z - kz - .005) < .07 and c.y < .028 and abs(abs(c.x) - .112) < .052, lambda c, w: .022 + .012 * max(0, 1 - (abs(c.z - kz) / .07) ** 2), m, smooth=5, cuts=[Z(kz - .065), Z(kz + .075)], hem=.014)
def gloves(b, m, fingers=False, wr=.665):
    hx = b.bones['hand_l'].x - .03
    ok = lambda c, w: abs(c.x) > hx and (fingers or not any(k.split('_')[0] in ('index', 'middle', 'ring', 'pinky') and k.split('_')[1] in ('02', '03', '04') and v > .5 for k, v in w.items()))
    b.shell('glove', ok, lambda c, w: .0035 + .008 * smooth01(hx + .03, hx, abs(c.x)), m, smooth=1, cuts=XP(hx), hem=.003)
def cuffs(b, m, x=.66, off=.02):
    b.shell('cuff', lambda c, w: x - .03 < abs(c.x) < x + .008 and c.z > 1.2, off, m, smooth=4, cuts=XP(x - .03) + XP(x + .008), hem=.008)
def waist(b, m, z=.95, off=.026): b.shell('waist', lambda c, w: z - .022 < c.z < z + .018 and not arm(c), off, m, smooth=16, cuts=[Z(z - .022), Z(z + .018)], hem=.008)
def collar(b, m, up=.05, r=.012, flare=.02):
    H = b.bones['neck_01'].z
    b.shell('collar', lambda c, w: H - .045 < c.z < H + up and math.hypot(c.x, c.y - .035) < .105, lambda c, w: .012 + flare * smooth01(H - .02, H + up, c.z), m, smooth=4, cuts=[Z(H + up)], hem=.01)
def hood(b, m):
    H = b.bones['neck_01'].z
    pts = [(math.cos(a) * .115, .045 + math.sin(a) * .115, H + .005 + .02 * math.sin(a)) for a in [math.radians(d) for d in range(-60, 245, 20)]]; b.tube('hood', pts, .032, m)
    b.box('hoodback', (0, .165, H - .05), (.19, .075, .17), m, None, rot=(.25, 0, 0), bev=.036, seg=4)
def vest(b, m, strap, off=.026, z0=1.12, z1=1.43):
    b.shell('vest', lambda c, w: z0 < c.z < z1 and abs(c.x) < .165, off, m, smooth=18, cuts=[Z(z0), Z(z1)] + XP(.165), hem=.018)
    b.shell('straps', lambda c, w: c.z > z1 - .02 and .07 < abs(c.x) < .125 and c.z < 1.6, off * .8, strap, smooth=5, cuts=[Z(z1 - .02)] + XP(.07) + XP(.125), hem=.01)
    y = min(v.co.y for v in b.body.data.vertices if abs(v.co.z - 1.2) < .03 and abs(v.co.x) < .1)
    for i, x in enumerate((-.085, 0, .085)): b.box('mag', (x, y - off - .022, 1.175), (.066, .04, .105), strap, None, bev=.01); b.box('magflap', (x, y - off - .024, 1.222), (.07, .046, .03), m, None, bev=.008)
def backpack(b, m, m2, z=1.27, s=1.0):
    y = max(v.co.y for v in b.body.data.vertices if abs(v.co.z - z) < .05 and abs(v.co.x) < .1)
    b.box('pack', (0, y + .095 * s, z), (.3 * s, .16 * s, .38 * s), m, 'spine_03', bev=.04, seg=4); b.box('packpocket', (0, y + .185 * s, z - .07 * s), (.23 * s, .06 * s, .19 * s), m2, 'spine_03', bev=.02, seg=3); b.box('packlid', (0, y + .1 * s, z + .17 * s), (.31 * s, .175 * s, .07 * s), m2, 'spine_03', bev=.03, seg=3)
    b.cyl('roll', (0, y + .1 * s, z + .235 * s), .05 * s, .33 * s, m, 'spine_03', rot=(0, math.pi / 2, 0), bev=.012)
def headset(b, m, m2, ears=.082, z=.075, r=.036):
    h = b.bones['Head']; c = V((0, h.y + .008, h.z + z))
    for sx in (-1, 1): b.cyl('ear', c + V((sx * ears, 0, 0)), r, .03, m, 'Head', rot=(0, math.pi / 2, 0), bev=.008); b.cyl('earin', c + V((sx * (ears + .014), 0, 0)), r * .6, .012, m2, 'Head', rot=(0, math.pi / 2, 0))
    b.tube('band', [c + V((math.cos(a) * (ears + .01), .005, math.sin(a) * .135)) for a in [math.radians(d) for d in range(0, 181, 18)]], .009, m, 'Head')
def cap(b, m, m2, back=False):
    h = b.bones['Head']; hz = h.z
    b.shell('cap', lambda c, w: c.z > hz + .115 - .10 * smooth01(-.02, .1, c.y) * .5, .014, m, smooth=6, cuts=[(V((0, 0, hz + .112)), V((0, .28, 1)).normalized())], hem=.006)
    d = 1 if back else -1; y = h.y + d * .1
    pts = [V((math.sin(a) * .082, y + d * (math.cos(a) * .082 - .02), hz + .118 - .018 * math.cos(a))) for a in [math.radians(k) for k in range(-90, 91, 15)]]
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]; c0 = bm.verts.new((0, y - d * .03, hz + .124)); 
    for p, q in zip(vs, vs[1:]): bm.faces.new((c0, p, q))
    me = bpy.data.meshes.new('brim'); bm.normal_update(); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('brim', me); bpy.context.scene.collection.objects.link(o); me.materials.append(m2); sel(o); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = .008; md.offset = 0; bpy.ops.object.modifier_apply(modifier='s'); b.bind(o, 'Head')
def helmet(b, m, m2):
    hz = b.bones['Head'].z; hy = b.bones['Head'].y
    b.shell('helmet', lambda c, w: c.z > hz + .09 - .05 * smooth01(0, .1, c.y), .026, m, smooth=10, cuts=[(V((0, 0, hz + .095)), V((0, .3, 1)).normalized())], hem=.012)
    b.box('mount', (0, hy - .115, hz + .165), (.045, .02, .04), m2, 'Head', rot=(-.35, 0, 0)); 
    for sx in (-1, 1): b.box('rail', (sx * .108, hy + .01, hz + .125), (.012, .1, .025), m2, 'Head', bev=.004)
def mask(b, m, lo=-.06, hi=.045):
    hz = b.bones['Head'].z; b.shell('mask', lambda c, w: hz + lo < c.z < hz + hi + .03 * smooth01(0, .1, c.y) and w.get('Head', 0) + w.get('neck_01', 0) > .5 and abs(c.x) < .12, .007, m, smooth=5, cuts=[(V((0, 0, hz + hi)), V((0, -.2, 1)).normalized()), Z(hz + lo)], hem=.006)
def balaclava(b, m):
    hz = b.bones['Head'].z; hy = b.bones['Head'].y
    b.shell('bala', lambda c, w: c.z > hz - .07 and abs(c.x) < .12 and not (c.y < hy - .03 and hz + .055 < c.z < hz + .105 and abs(c.x) < .064), .006, m, smooth=3, cuts=[Z(hz - .07)], hem=.005)
def goggles(b, frame, glass, up=.0):
    h = b.bones['Head']; z = h.z + .085 + up; y = h.y - (.098 if up < .03 else .085)
    b.box('gog', (0, y, z), (.15, .035, .052), frame, 'Head', bev=.014, seg=3); b.box('lens', (0, y - .012, z), (.13, .02, .036), glass, 'Head', bev=.008, seg=3)
    b.shell('gogstrap', lambda c, w: abs(c.z - z) < .014 and c.y > h.y - .075, .012, frame, smooth=4, cuts=[Z(z - .014), Z(z + .014)], hem=.004)
def decal(b, pts, c, s, m, y=-.3):
    """a flat emblem pressed onto the chest"""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((c[0] + p[0] * s, y, c[1] + p[1] * s)) for p in pts]); bmesh.ops.triangulate(bm, faces=[f]); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True); me = bpy.data.meshes.new('decal'); bm.normal_update(); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('decal', me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    dg = bpy.context.evaluated_depsgraph_get(); trees = [BVHTree.FromObject(q, dg) for q in b.parts if q.name.split('.')[0] in ('tee', 'vest')]
    for v in me.vertices:
        hit = [t.ray_cast(V(v.co), V((0, 1, 0)))[0] for t in trees]; hit = [h for h in hit if h]
        if hit: v.co = min(hit, key=lambda h: h.y) + V((0, -.0025, 0))
    return b.bind(o)
BOLT = [(-.1, 1), (.45, 1), (.12, .2), (.5, .2), (-.35, -1), (-.08, -.12), (-.45, -.12)]
STAR = [(math.sin(a) * r, math.cos(a) * r) for i in range(10) for a, r in [(i * math.pi / 5, 1 if i % 2 == 0 else .42)]]
SKULL = [(-.5, -.9), (-.5, -.45), (-.85, -.1), (-.85, .5), (-.45, .95), (.45, .95), (.85, .5), (.85, -.1), (.5, -.45), (.5, -.9)]
bareT = lambda c, w: False
def bare(neckz=1.42, arms=None, belly=None):
    return lambda c, w: (c.z > neckz and abs(c.x) < .16) or (arms is not None and abs(c.x) > arms) or (belly and belly[0] < c.z < belly[1] and not arm(c))
steel = lambda: mat('steel', '#b4b9bf', 'metal'); black = lambda: mat('black', '#1b1c1f', 'plastic'); sole = lambda c='#181716': mat('sole', c, 'rubber')

def rookie():
    b = Body('m'); pants(b, mat('pants', '#55633a', 'cloth', folds=1.6)); tee(b, mat('tee', '#d8ab72', 'cloth')); le = mat('le', '#6b4426', 'leather'); belt(b, le, steel()); pouches(b, mat('po', '#7c6840', 'cloth')); knees(b, mat('kn', '#33383a', 'plastic')); b.boot(mat('boot', '#7a4a28', 'leather'), sole(), trim=mat('bt', '#4d3a28', 'cloth')); gloves(b, mat('gl', '#33302d', 'leather'))
    backpack(b, mat('bp', '#5f6e3e', 'cloth'), mat('bp2', '#8a7440', 'cloth'), s=.85); b.hair('Hair_Buzzed', '#5a3a22'); return b.assemble('rookie', bare(1.42, .34)), b
def track():
    b = Body('m', 'Dark'); W = '#f1f3f6'; pants(b, mat('pants', '#23272f', 'cloth', folds=1.4, pattern=[([('absx', .165, .4)], W)]), lo=.12, tuck=False, loose=.018); longs(b, mat('tee', '#1f6fd6', 'cloth', folds=1.2, pattern=[([('z', 1.24, 1.30), ('absx', -1, .19)], W), ([('z', 1.36, 1.39), ('absx', .22, .8)], W), ([('absx', -1, .005), ('y', -1, 0)], '#d9dde2')]), hem=.96); waist(b, mat('wb', '#16417c', 'cloth'), z=.965); cuffs(b, mat('cf', '#16417c', 'cloth')); collar(b, mat('col', '#1a57a8', 'cloth'))
    b.boot(mat('boot', W, 'leather', folds=.3), sole('#e9513a'), top=.135, pad=.014, toe=.016, trim=mat('tr', '#1f6fd6', 'cloth')); b.hair('Hair_SimpleParted', '#17120f', 1.2); headset(b, black(), mat('hs', '#ffb21f', 'plastic')); decal(b, BOLT, (.09, 1.34), .035, mat('dc', '#ffc42e', 'plastic')); return b.assemble('track', bare(1.42, .66)), b
def ops():
    b = Body('m'); pants(b, mat('pants', '#3b4048', 'cloth', color2=['#2a2e35', '#565d68', '#1d2025'], pattern='camo', folds=1.6)); longs(b, mat('tee', '#25282d', 'cloth', folds=1.3), hem=.98); st = mat('st', '#33383f', 'cloth'); vest(b, mat('vest', '#1f2226', 'cloth'), st); belt(b, mat('bl', '#191a1c', 'leather'), steel()); pouches(b, st, xs=((.15, .02), (.12, .1))); knees(b, black()); b.boot(mat('boot', '#1d1c1c', 'leather'), sole('#0e0e0e')); gloves(b, mat('gl', '#17181a', 'leather'), fingers=True)
    balaclava(b, mat('ba', '#202328', 'cloth')); helmet(b, mat('he', '#2c3138', 'plastic'), black()); headset(b, black(), mat('hs', '#d33a2c', 'plastic'), ears=.088); decal(b, SKULL, (0, 1.345), .04, mat('dc', '#d8dde2', 'plastic')); return b.assemble('ops', lambda c, w: c.z > 1.6), b
def scout():
    b = Body('f'); pants(b, mat('pants', '#b99a63', 'cloth', folds=1.6)); tee(b, mat('tee', '#119c8d', 'cloth', folds=.7, pattern=[([('z', 1.30, 1.315)], '#f4efe2')]), sleeve=.15, hem=1.1, nr=.1, off=.006, loose=.004, sm=6); le = mat('le', '#5c3820', 'leather'); belt(b, le, steel(), z=.985); pouches(b, le, xs=((.145, .02),), z=.95); b.boot(mat('boot', '#5a3a24', 'leather'), sole(), trim=mat('bt', '#d8c79c', 'cloth')); gloves(b, mat('gl', '#2f2b29', 'leather')); b.hair('Hair_Buns', '#c4481c'); goggles(b, mat('gf', '#3a2a20', 'leather'), mat('gs', '#ffb43a', 'plastic', rough=.08), up=.065)
    backpack(b, mat('bp', '#8f7440', 'cloth'), mat('bp2', '#119c8d', 'cloth'), z=1.24, s=.75); return b.assemble('scout', bare(1.34, .13, (1.0, 1.16))), b
def nova():
    b = Body('f', 'Dark'); pants(b, mat('pants', '#17141f', 'cloth', folds=.5, pattern=[([('absx', .16, .4)], '#ff3fa4')]), lo=.372, loose=.004, off=.006, wr=.001); longs(b, mat('tee', '#7a35e8', 'leather', folds=1.0, pattern=[([('z', 1.32, 1.8), ('absx', -1, .8)], '#f3f1fb'), ([('absx', -1, .006), ('y', -1, 0)], '#ffd23f')]), hem=1.05, wrist=.6, loose=.012); waist(b, mat('wb', '#4c1fa0', 'cloth'), z=1.055, off=.02); cuffs(b, mat('cf', '#4c1fa0', 'cloth'), x=.59); collar(b, mat('col', '#4c1fa0', 'cloth'), up=.055, flare=.03); b.boot(mat('boot', '#f3f1fb', 'leather', folds=.5), sole('#ff3fa4'), top=.40, pad=.015, trim=mat('bt', '#ff3fa4', 'plastic')); gloves(b, mat('gl', '#17141f', 'leather'), fingers=True)
    b.hair('Hair_Long', '#f4e9ff', 1.5); return b.assemble('nova', bare(1.36, .6, (.98, 1.12))), b
def striker():
    b = Body('f'); W = '#f5f6f8'; R = '#e2262e'
    pants(b, mat('pants', W, 'leather', folds=.6, pattern=[([('absx', .15, .4)], R), ([('z', .5, .62)], '#1b1d22')]), lo=.352, loose=.005, off=.008, wr=.0015); longs(b, mat('tee', W, 'leather', folds=.7, pattern=[([('z', 1.36, 1.8)], R), ([('z', 1.19, 1.215)], '#1b1d22'), ([('absx', .40, .8)], '#1b1d22'), ([('absx', .36, .40)], R), ([('absx', -1, .005), ('y', -1, 0)], '#1b1d22')]), hem=.95, loose=.006, off=.010, wr=.0015); belt(b, black(), steel(), z=.98, off=.02); collar(b, mat('col', '#1b1d22', 'leather'), up=.06, flare=.012); knees(b, mat('kn', R, 'plastic')); b.boot(mat('boot', '#1b1d22', 'leather', folds=.4), sole(R), top=.38, trim=mat('bt', W, 'plastic')); gloves(b, mat('gl', '#1b1d22', 'leather'), fingers=True); b.hair('Hair_BuzzedFemale', '#2a1a12'); headset(b, mat('hh', W, 'plastic'), mat('hs', R, 'plastic'), ears=.078); goggles(b, black(), mat('gs', '#36d1ff', 'plastic', rough=.06)); decal(b, STAR, (0, 1.285), .035, mat('dc', '#ffc42e', 'plastic')); return b.assemble('striker', bare(1.38, .64)), b
OUT = [p for p in __import__('glob').glob(ROOT + '/dl/x_outfit/*/Exports/glTF*/Outfits') if 'Legacy' not in p][0] + '/'
def ranger(sex='m', name='ranger', hue=None, tone='Light', hair=None, brow='#3a2618'):
    b = Body(sex, tone); obs = imp(OUT + ('Male_Ranger' if sex == 'm' else 'Female_Ranger') + '.gltf'); T = OUT + 'T_Ranger_'
    m = mat('outfit', '#ffffff', 'tex', image=T + 'BaseColor.png', nimg=T + 'Normal.png', orm=T + 'ORM.png', hue=hue); skinhands = mat('hands', '#ffffff', 'skin', image=b.skin)
    for o in [o for o in obs if o.type == 'MESH']:
        o.parent = None; sel(o); bpy.ops.object.shade_smooth()
        if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        for md in list(o.modifiers): o.modifiers.remove(md)
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers[0].name = 'src'
        for i, q in enumerate(o.data.materials): o.data.materials[i] = m if 'anger' in q.name else skinhands
        b.parts.append(o)
    for o in obs:
        if o.type == 'ARMATURE': bpy.data.objects.remove(o)
    if hair: b.hair(*hair)
    return b.assemble(name, bare(1.47 if sex == 'm' else 1.44), browcol=brow), b
def huntress(): return ranger('f', 'huntress', hue=(.17, 1.2, .85), hair=('Hair_Long', '#141018'), brow='#141018')
def robot(sex, name, main, joint, glow, extra):
    b = Body(sex); src = (ANIM if sex == 'm' else ROOT + '/dl/x_Universal_Animation_Library_2/Universal Animation Library 2[Standard]/Female Mannequin/Unreal-Godot/Mannequin_F.glb'); obs = imp(src); mm = mat('main', main, 'metal', rough=.28); jj = mat('joint', joint, 'plastic'); gg = mat('glow', glow, 'plastic', glow=1, wear=0)
    for o in [o for o in obs if o.type == 'MESH']:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw; sel(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.shade_smooth()
        if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        for md in list(o.modifiers): o.modifiers.remove(md)
        for i, q in enumerate(o.data.materials): o.data.materials[i] = mm if 'Main' in q.name else jj
        o['newuv'] = 1; (o.data.uv_layers.new(name='src') if not o.data.uv_layers else None); 
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers[0].name = 'src'; b.parts.append(o); robo = o
    for o in obs:
        if o.type == 'ARMATURE': bpy.data.objects.remove(o)
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    vs = [v.co for v in robo.data.vertices]; h = b.bones['Head']; hz = h.z + .10; fy = min(v.y for v in vs if abs(v.z - hz) < .02 and abs(v.x) < .02); cy = min(v.y for v in vs if abs(v.z - 1.33) < .03 and abs(v.x) < .03)
    b.tube('visor', [V((math.sin(a) * .088, h.y + .012 - math.cos(a) * (h.y + .018 - fy), hz + .004)) for a in [math.radians(d) for d in range(-62, 63, 12)]], .015, gg, 'Head'); b.cyl('core', (0, cy - .004, 1.33), .038, .03, gg, 'spine_03', rot=(math.pi / 2, 0, 0)); b.cyl('corering', (0, cy - .002, 1.33), .052, .024, jj, 'spine_03', rot=(math.pi / 2, 0, 0)); extra(b, mm, jj, gg, h, fy); b.eyes.data.clear_geometry(); b.brows.data.clear_geometry()
    return b.assemble(name, bareT), b
def bolt():
    def ex(b, mm, jj, gg, h, fy):
        for sx in (-1, 1): b.cyl('ear', (sx * .1, h.y + .01, h.z + .1), .034, .03, jj, 'Head', rot=(0, math.pi / 2, 0)); b.cyl('ant', (sx * .118, h.y + .03, h.z + .2), .006, .17, mm, 'Head', bev=0, vs=8); b.box('should', (sx * .235, .062, 1.52), (.15, .15, .06), mm, 'upperarm_l' if sx > 0 else 'upperarm_r', rot=(0, sx * .5, 0), bev=.024, seg=4); b.box('shg', (sx * .262, .062, 1.545), (.07, .16, .012), gg, 'upperarm_l' if sx > 0 else 'upperarm_r', rot=(0, sx * .5, 0))
    return robot('m', 'bolt', '#e8a51c', '#23262c', '#7df3ff', ex)
def hex_():
    def ex(b, mm, jj, gg, h, fy):
        for i, a in enumerate((-.5, 0, .5)): b.box('fin', (math.sin(a) * .07, h.y + .03, h.z + .235 - abs(a) * .05), (.012, .15, .07), gg if i == 1 else jj, 'Head', rot=(-.4, a, 0), bev=.004)
        for sx in (-1, 1): b.box('should', (sx * .18, .055, 1.475), (.11, .12, .05), jj, 'upperarm_l' if sx > 0 else 'upperarm_r', rot=(0, sx * .5, 0), bev=.02, seg=4); b.tube('leg', [(sx * .195, .03, z) for z in (.9, .8, .7, .62)], .007, gg, None)
    return robot('f', 'hex', '#3a2a55', '#15121c', '#c14bff', ex)
ALL = dict(ranger=ranger, huntress=huntress, bolt=bolt, hex=hex_, rookie=rookie, track=track, ops=ops, scout=scout, nova=nova, striker=striker)
def export(o, b, n):
    from exp import Pack
    from skel import load, skeleton
    names = [k for k in skeleton(load(BASE + 'Base Characters/Godot - UE/Superhero_%s_FullBody.gltf' % ('Male' if b.sex == 'm' else 'Female'))[0]) if 'leaf' not in k]
    J = {k: i for i, k in enumerate(names)}
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        for sd in 'lr': J[f'{f}_04_leaf_{sd}'] = J[f'{f}_03_{sd}']
    for sd in 'lr': J[f'ball_leaf_{sd}'] = J[f'ball_{sd}']
    P = Pack(); P.h['sex'] = b.sex; P.h['bones'] = names
    for lod, tris in (('lod0', 14000), ('lod1', 4600), ('lod2', 1300)):
        decimate(o, tris); print(n, lod, P.mesh(lod, o, joints=J)['tris'])
    P.save(f'{ROOT}/art/out/{n}.bin')
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    for n in a[1:]:
        reset(); MATS.clear(); o, b = ALL[n](); print('TRIS', n, sum(len(p.vertices) - 2 for p in o.data.polygons)); prev = a[0] == 'prev'
        b.bake(ROOT + '/art/out', 512 if prev else 1024, 6 if prev else 32)
        if not prev: export(o, b, n); continue
        decimate(o, 15000)
        pose(b.arm, 'Idle_Loop', .5); b.arm.rotation_mode = 'XYZ'; b.arm.rotation_euler.z = .4; b.arm.location.x = -.48
        a2 = b.arm.copy(); o2 = o.copy(); [bpy.context.scene.collection.objects.link(q) for q in (a2, o2)]; o2.parent = a2; o2.modifiers['Armature'].object = a2; a2.location.x = .48; a2.rotation_euler.z = math.pi - .6
        for x in bpy.data.objects:
            if x.type == 'MESH' and x not in (o, o2): x.hide_render = True
        studio(f'{ROOT}/shots/o_{n}.png', [o], res=(760, 760), dist=5.6, h=.95, spp=16)
