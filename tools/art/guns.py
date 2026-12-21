import sys; sys.path.insert(0, '/tmp/claude-0/s/552883659600/scratchpad/art')
import bpy, bmesh, math, json
from mathutils import Vector as V, Matrix
from tailor import reset, sel, lin, ROOT, studio
from exp import Pack
# units: centimetres in a side view; y = forward (muzzle), z = up, x = right. Origin = web of the firing hand.
PAL = {  # name: (color, edge highlight, rough, metal, id)   id 1/2 = recoloured by rarity
    'dark': ('#24272c', '#4a4f57', .55, 0, 0), 'steel': ('#5c636c', '#a9b0b8', .34, 1, 0), 'black': ('#15161a', '#2e3138', .6, 0, 0), 'poly': ('#33373d', '#5a6068', .7, 0, 0), 'a1': ('#8a9097', '#c4c9cf', .5, 0, 1), 'a2': ('#4e545c', '#868d96', .5, 0, 2),
    'wood': ('#8a5228', '#c08545', .6, 0, 0), 'wood2': ('#5f3719', '#8e5a2c', .6, 0, 0), 'brass': ('#c99a3a', '#ffdf8a', .3, 1, 0), 'rubber': ('#1b1b1c', '#303032', .9, 0, 0), 'red': ('#c8321f', '#ff7a5e', .45, 0, 0), 'olive': ('#59653a', '#8b985f', .65, 0, 0), 'tan': ('#a58a5a', '#d4bb88', .65, 0, 0),
    'lens': ('#0d1a2b', '#0d1a2b', .04, 1, 3), 'glow': ('#ff3b2a', '#ff3b2a', .2, 0, 4), 'white': ('#e9ecef', '#ffffff', .5, 0, 0), 'gold': ('#d9a11e', '#ffe28a', .25, 1, 0), 'blade': ('#9aa3ad', '#eef2f6', .28, 1, 0)}
PARTS = []; MATI = {}
def mats(o, m):
    for n in (m, m + '!'):
        if n not in MATI: q = bpy.data.materials.new(n); MATI[n] = q
        o.data.materials.append(MATI[n])
def fin(o, m, bev, seg=2, ang=.5):
    for v in o.data.vertices: v.co *= .01
    mats(o, m); sel(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    if bev: md = o.modifiers.new('b', 'BEVEL'); md.width = bev * .01; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = ang; md.material = 1; md.harden_normals = False; md.miter_outer = 'MITER_ARC'; bpy.ops.object.modifier_apply(modifier='b')
    PARTS.append(o); return o
def obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def prof(pts, w, m, bev=.25, x=0, seg=2, taper=None):
    bm = bmesh.new(); L = [bm.verts.new((x - w / 2, p[0], p[1])) for p in pts]; R = [bm.verts.new((x + w / 2, p[0], p[1])) for p in pts]; n = len(pts)
    bm.faces.new(L); bm.faces.new(R[::-1])
    for i in range(n): bm.faces.new((L[i], R[i], R[(i + 1) % n], L[(i + 1) % n]))
    if taper:
        for v in bm.verts: k = taper(v.co.y, v.co.z); v.co.x = x + (v.co.x - x) * k
    return fin(obj('prof', bm), m, bev, seg)
def box(y0, y1, z0, z1, w, m, bev=.2, x=0, **k): return prof([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], w, m, bev, x, **k)
def cyl(y0, y1, r, z, m, bev=.15, x=0, r2=None, vs=20, axis='y'):
    bpy.ops.mesh.primitive_cone_add(vertices=vs, radius1=r, radius2=r if r2 is None else r2, depth=abs(y1 - y0)); o = bpy.context.object; c = (y0 + y1) / 2
    M = {'y': Matrix.Translation((x, c, z)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), 'x': Matrix.Translation((c, x, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), 'z': Matrix.Translation((x, z, c))}[axis]; o.data.transform(M); return fin(o, m, bev)
def ring(y0, y1, r, t, z, m, x=0, bev=.12, vs=24):
    bm = bmesh.new(); q = []
    for y in (y0, y1):
        for rr in (r, r - t): q.append([bm.verts.new((x + math.sin(a) * rr, y, z + math.cos(a) * rr)) for a in [2 * math.pi * k / vs for k in range(vs)]])
    a, b, c, d = q
    for k in range(vs):
        j = (k + 1) % vs; bm.faces.new((a[k], a[j], c[j], c[k])); bm.faces.new((b[j], b[k], d[k], d[j])); bm.faces.new((a[j], a[k], b[k], b[j])); bm.faces.new((c[k], c[j], d[j], d[k]))
    return fin(obj('ring', bm), m, bev)
def rail(y0, y1, z, w=2.1, m='dark', h=.9, step=1.3):
    box(y0, y1, z, z + h * .55, w * .8, m, .06); y = y0 + .3
    while y + .7 < y1: box(y, y + .75, z + h * .45, z + h, w, m, .07, seg=1); y += step
def guard(y0, y1, z0, z1, m='dark', w=1.1):
    pts = [(y0, z0 + .5), (y0 + .8, z1), (y1 - .8, z1), (y1, z0 + .5)]; 
    for a, b in zip(pts, pts[1:]):
        d = math.hypot(b[0] - a[0], b[1] - a[1]); n = ((b[1] - a[1]) / d * .28, -(b[0] - a[0]) / d * .28); prof([(a[0] - n[0], a[1] - n[1]), (b[0] - n[0], b[1] - n[1]), (b[0] + n[0], b[1] + n[1]), (a[0] + n[0], a[1] + n[1])], w, m, .08, seg=1)
def trigger(y, z): prof([(y, z), (y + .9, z), (y + .9, z - 1.4), (y + 1.5, z - 2.6), (y + 1, z - 2.8), (y + .2, z - 1.6)], .7, 'steel', .08, seg=1)
def grip(m='poly', s=1.0, dy=0, dz=0, w=3.1):
    prof([(-2.2 + dy, 1.5 + dz), (3.8 + dy, 1.5 + dz), (3.0 + dy, -1.5 * s + dz), (2.4 + dy, -4 * s + dz), (1.0 + dy, -9.8 * s + dz), (-4.6 + dy, -9.2 * s + dz), (-3.4 + dy, -4 * s + dz), (-3.6 + dy, -.6 + dz)], w, m, .75, seg=3)
    for i in range(4): prof([(-3.1 - .25 * i + dy, -2.8 - 1.4 * i + dz), (1.9 - .32 * i + dy, -2.4 - 1.4 * i + dz), (1.85 - .32 * i + dy, -3.0 - 1.4 * i + dz), (-3.15 - .25 * i + dy, -3.4 - 1.4 * i + dz)], w + .28, 'black', .1, seg=1)
def reddot(y, z, m='dark', s=1.0):
    box(y - 2.6 * s, y + 2.6 * s, z, z + 1.0 * s, 2.6 * s, m, .2); prof([(y - 2.2 * s, z + .8 * s), (y + 1.8 * s, z + .8 * s), (y + 1.2 * s, z + 5.0 * s), (y - .8 * s, z + 5.0 * s), (y - 1.4 * s, z + 4.2 * s)], .55 * s, m, .12, x=-1.75 * s); prof([(y - 2.2 * s, z + .8 * s), (y + 1.8 * s, z + .8 * s), (y + 1.2 * s, z + 5.0 * s), (y - .8 * s, z + 5.0 * s), (y - 1.4 * s, z + 4.2 * s)], .55 * s, m, .12, x=1.75 * s); box(y - .9 * s, y + 1.2 * s, z + 4.6 * s, z + 5.2 * s, 4.0 * s, m, .15); box(y + .3 * s, y + .4 * s, z + 1.2 * s, z + 4.6 * s, 3.0 * s, 'lens', 0); cyl(y - 1.8 * s, y - .8 * s, .45 * s, z + 1.3 * s, 'glow', .05); return (y, z + 2.9 * s)
def scope(y0, y1, z, r=1.7, m='dark', bell=2.6, mount=True):
    cyl(y0 + 4, y1 - 5, r, z, m, .1); cyl(y1 - 6, y1 - 3.6, r, z, m, 0, r2=bell); cyl(y1 - 3.7, y1, bell, z, m, .2); cyl(y0, y0 + 3.6, bell * .85, z, m, .2); cyl(y0 + 3.5, y0 + 5, bell * .85, z, m, 0, r2=r); cyl(y1 - .4, y1 + .03, bell * .86, z, 'lens', 0); cyl(y0 - .03, y0 + .4, bell * .72, z, 'lens', 0); c = (y0 + y1) / 2
    cyl(z + r * .6, z + r + 1.5, 1.05, c, m, .15, axis='z'); cyl(r * .6, r + 1.5, 1.05, z, m, .15, x=c, axis='x'); ring(c - 4.2, c - 2.8, r + .45, .5, z, 'a2'); ring(c + 2.8, c + 4.2, r + .45, .5, z, 'a2')
    if mount:
        for y in (c - 3.5, c + 3.5): box(y - 1, y + 1, z - r - 1.9, z - r + .3, 1.8, 'dark', .15)
def slots(y0, y1, n, z, x, h=.9, w=.25, m='black'):
    L = (y1 - y0) / n
    for i in range(n): box(y0 + i * L + L * .18, y0 + (i + 1) * L - L * .18, z - h / 2, z + h / 2, w, m, .06, x=x, seg=1); box(y0 + i * L + L * .18, y0 + (i + 1) * L - L * .18, z - h / 2, z + h / 2, w, m, .06, x=-x, seg=1)

def ar():
    prof([(-6, 2), (9.8, 2), (10.2, .2), (17.6, .2), (18, 2), (18.4, 5.4), (-6.2, 5.4), (-7, 3.4)], 3.5, 'dark', .3); prof([(-6.2, 5.2), (19.4, 5.2), (19.4, 9.3), (-4.8, 9.3), (-6.2, 8)], 3.9, 'a1', .35)
    grip(); trigger(4.6, 1.8); guard(3.6, 10.2, 1.6, -1.9)
    prof([(10.2, .8), (17.2, .8), (17.8, -5), (19.2, -11), (21.4, -15.8), (15.4, -18), (12.8, -12), (11, -5.4)], 2.7, 'dark', .3); prof([(21.7, -15.2), (15.1, -17.6), (14.8, -18.8), (21.9, -16.4)], 3.3, 'a1', .2)
    for i in range(3): prof([(11.4 + i * 1.0, -4 - i * 3.4), (18.0 + i * .75, -4.3 - i * 3.2), (18.1 + i * .75, -4.9 - i * 3.2), (11.5 + i * 1.0, -4.6 - i * 3.4)], 3.0, 'black', .08, seg=1)
    cyl(19.2, 45, 3.1, 7.1, 'a1', .3, vs=8); box(20.5, 44, 3.6, 5.1, 3.2, 'dark', .25); slots(21, 44, 5, 7.3, 2.95); rail(-4.5, 44.6, 9.3); cyl(45, 60, .95, 7.1, 'steel', .1); cyl(58, 65.5, 1.55, 7.1, 'dark', .2); [ring(59.6 + 1.8 * k, 60.3 + 1.8 * k, 1.75, .5, 7.1, 'black', bev=.05) for k in range(3)]
    prof([(45, 6), (48.4, 6), (48, 9), (47, 12.6), (46.2, 12.6), (45.2, 9)], 1.3, 'dark', .15); cyl(-20, -6, 1.6, 7.2, 'steel', .1); prof([(-9.5, 9.4), (-25.8, 9.8), (-27, 8.6), (-27, -2.6), (-23.6, -3.2), (-19.4, 2.2), (-9.5, 4.4)], 3.6, 'a1', .5, seg=3); box(-28.4, -26.6, -3.0, 9.6, 3.4, 'rubber', .5); slots(-23, -13, 2, 6.6, 1.8, h=1.3)
    box(6, 15, 6.4, 8.6, .3, 'black', .1, x=1.95); box(8.5, 12.5, 6.8, 8.1, .3, 'brass', .1, x=2.0); cyl(1.6, 2.7, .75, 7.2, 'steel', .12, x=-2.6, axis='x'); box(-7.6, -5.6, 8.1, 9.1, 4.2, 'steel', .15); d = reddot(6, 10.1)
    return dict(fore=(33, 3.6), muzzle=(65.5, 7.1), sight=d, eject=(10, 7.4), mag=(14, -1), stock=-28)
def ar_h():
    prof([(-7, 1.8), (9.6, 1.8), (10, -.4), (18, -.4), (18.6, 2), (19, 5.6), (-7.6, 5.6)], 4.0, 'dark', .35); prof([(-8, 5.4), (44, 5.4), (46, 6.6), (46, 10.2), (44.6, 11), (-6.6, 11), (-8, 9.6)], 4.7, 'a1', .55, seg=3); prof([(19.5, 2.6), (41, 2.6), (43, 4.2), (43, 5.8), (19.5, 5.8)], 4.1, 'a2', .4); grip('black', 1.02, w=3.4); trigger(4.6, 1.6); guard(3.4, 10.2, 1.2, -2.2, w=1.4)
    prof([(10, .6), (17.8, .6), (18.4, -5), (19.8, -11.4), (21.6, -16), (14.8, -18.2), (12.4, -12), (10.8, -5.4)], 3.1, 'a2', .35); prof([(22, -15.2), (14.5, -17.8), (14.2, -19.4), (22.2, -16.8)], 3.8, 'dark', .25); [prof([(12 + i, -3.6 - i * 3.6), (18.6 + i * .7, -3.9 - i * 3.4), (18.7 + i * .7, -4.7 - i * 3.4), (12.1 + i, -4.4 - i * 3.6)], 3.5, 'black', .1, seg=1) for i in range(3)]
    rail(-6, 44, 11, 2.4); slots(21, 43, 4, 8.4, 2.4, h=1.5); cyl(46, 60, 1.15, 8, 'steel', .1); cyl(56, 67, 2.0, 8, 'dark', .3, vs=8); [ring(58 + 2.4 * k, 59.1 + 2.4 * k, 2.25, .6, 8, 'a1', bev=.08) for k in range(3)]
    prof([(-7.6, 9.8), (-26, 10.6), (-27.6, 9.2), (-28, -2.6), (-24, -4), (-19.6, 1), (-7.6, 3)], 4.0, 'a1', .7, seg=3); prof([(-11, 10.2), (-23.6, 10.8), (-23.4, 12.4), (-12, 11.8)], 3.2, 'a2', .4); box(-29.6, -27.4, -3.4, 10.2, 3.8, 'rubber', .6); slots(-22, -12, 2, 6, 2.05, h=1.8)
    box(5, 15.5, 7.2, 9.8, .3, 'black', .1, x=2.38); box(8, 13, 7.7, 9.2, .3, 'brass', .1, x=2.45); prof([(27, 2.8), (33, 2.8), (31.6, -2.4), (30.4, -6.6), (26.6, -6.4), (27.2, -2.4)], 2.8, 'black', .6, seg=3); cyl(16, 34, .9, 6.6, 'black', .15, x=-3.2); cyl(33.9, 34.2, .7, 6.6, 'glow', 0, x=-3.2); scope(-2, 17, 15.2, 1.7, 'dark', 2.5)
    return dict(fore=(31, 1.0), muzzle=(67, 8), sight=(6, 15.2), eject=(10, 8.4), mag=(14, -1), stock=-29)
def shotgun():
    prof([(-5, 1.6), (15, 1.6), (17.5, 2.6), (17.5, 8), (15.5, 9), (-3, 9), (-6, 6.6)], 4.0, 'dark', .6, seg=3); prof([(-3.6, 7.8), (-7, 5.4), (-11, 2.2), (-26, -.4), (-32, -1), (-32.6, -8.6), (-27, -10), (-10, -5), (-4.4, -5.4), (-2.2, -9), (1.8, -8.6), (2.6, -3), (3.8, 1.8)], 3.6, 'a1', 1.0, seg=3); box(-34.2, -32.2, -9.6, .2, 3.6, 'rubber', .5); trigger(5.2, 1.6); guard(4.2, 11, 1.4, -2)
    cyl(17, 62, 1.35, 7.2, 'steel', .1); ring(60.8, 62.6, 1.75, .8, 7.2, 'dark'); cyl(17, 54, 1.45, 3.8, 'dark', .2); ring(52, 54.6, 1.85, .7, 3.8, 'a2'); box(53, 55, 3.6, 7.4, 1.2, 'dark', .2); box(60, 61.6, 8.4, 9.6, .5, 'brass', .1); box(-2, 14.4, 9, 9.5, 1.2, 'black', .1); box(3, 13, 4.6, 7.4, .3, 'black', .15, x=2.0); box(5.2, 11, 5.2, 6.8, .4, 'red', .4, x=2.0)
    return dict(fore=(35, 2.4), muzzle=(62.6, 7.2), sight=(20, 9.6), eject=(8, 6), mag=(8, 1), stock=-34, pump=1)
def shotgun_pump(): prof([(27, 1.0), (43, 1.0), (44.4, 2.4), (44, 5.6), (42, 6.4), (28, 6.4), (26.4, 5.2), (26.4, 2)], 4.8, 'a1', .8, seg=3); [ring(28.4 + 2.5 * k, 29.6 + 2.5 * k, 3.0, .7, 3.7, 'black', bev=.1, vs=8) for k in range(6)]
def shotgun_h():
    prof([(-6, 1.2), (17, 1.2), (19, 2.6), (19, 9.6), (16.6, 10.8), (-3, 10.8), (-7, 7.6)], 4.8, 'a1', .7, seg=3); grip('black', 1.05, w=3.6); trigger(5.2, 1.2); guard(4, 11.2, 1, -2.6, w=1.4); prof([(-6.4, 8.8), (-27, 8.8), (-28.6, 7.4), (-29, -4), (-25, -5), (-20, 1), (-6.4, 2.8)], 3.8, 'a2', .8, seg=3); box(-31, -28.4, -4.6, 8.8, 3.8, 'rubber', .6); slots(-23, -11, 2, 5.6, 1.95, h=1.7)
    cyl(19, 60, 1.6, 8.2, 'steel', .1); cyl(19, 56, 1.7, 4.4, 'dark', .2); box(20, 57, 9.6, 10.4, 1.8, 'dark', .15); [box(22 + 4 * k, 24.6 + 4 * k, 10.2, 10.9, 2.6, 'a1', .15) for k in range(9)]; cyl(58, 64, 2.3, 8.2, 'dark', .3); [ring(59 + 1.7 * k, 59.8 + 1.7 * k, 2.55, .6, 8.2, 'a1', bev=.08) for k in range(3)]; ring(54, 57.4, 2.2, .7, 4.4, 'a1'); [cyl(-3 + 3.1 * k, -1 + 3.1 * k, 1.05, 6.2, 'red', .1, x=-3.1) for k in range(0)]
    for k in range(5): cyl(.2, 6.2, 1.0, 2 + 2.6 * k, 'red', .15, x=-3.2, axis='z'); cyl(-.2, 1.4, 1.1, 2 + 2.6 * k, 'brass', .1, x=-3.2, axis='z')
    box(-1, 13.6, 2.6, 4.4, .8, 'dark', .15, x=-2.7); box(3, 14, 5.6, 9, .3, 'black', .15, x=2.45); box(5.4, 12, 6.4, 8.2, .4, 'red', .5, x=2.45); rail(-3, 16, 10.8, 2.3); d = reddot(5, 11.6, 'dark', 1.0)
    return dict(fore=(36, 2.6), muzzle=(64, 8.2), sight=d, eject=(8.6, 7.2), mag=(8, 1), stock=-31, pump=1)
def shotgun_h_pump(): prof([(28, 1.0), (46, 1.0), (47.6, 2.8), (47, 6.4), (45, 7.2), (29, 7.2), (27.2, 6), (27.2, 2.4)], 5.6, 'a2', .9, seg=3); [box(29.4 + 2.8 * k, 30.8 + 2.8 * k, 1.4, 6.8, 6.1, 'black', .3) for k in range(6)]
def smg():
    prof([(-8, 1.6), (22, 1.6), (24, 3.4), (24, 8.6), (22, 9.8), (-7, 9.8), (-9, 8)], 4.2, 'a1', .7, seg=3); grip('black', .95, w=3.3); trigger(4.4, 1.6); guard(3.4, 9.6, 1.4, -1.8); prof([(10.4, 1.8), (15.8, 1.8), (16.4, -17), (15.6, -18.4), (11.8, -18.4), (11, -17)], 2.8, 'dark', .35); [box(11, 16.4, -4.2 - 3 * k, -3.6 - 3 * k, 3.05, 'black', .1, seg=1) for k in range(4)]; prof([(9.6, 2.4), (17, 2.4), (16.6, -2.4), (10, -2.4)], 3.8, 'a2', .4)
    cyl(24, 31, 1.3, 6.4, 'steel', .1); cyl(29, 47, 2.3, 6.4, 'dark', .4); [ring(32 + 4.2 * k, 33 + 4.2 * k, 2.5, .5, 6.4, 'black', bev=.08) for k in range(4)]; prof([(19, 1.8), (23.6, 1.8), (22.8, -2.2), (21.6, -7), (18.4, -7), (19, -2.4)], 2.7, 'black', .6, seg=3); rail(-6, 22, 9.8, 2.2); slots(12, 23, 2, 6.8, 2.12, h=1.6); box(1, 9, 5.8, 8.2, .3, 'black', .12, x=2.12); box(3, 7.4, 6.3, 7.7, .3, 'brass', .1, x=2.18)
    [cyl(-22, -8, .6, z, 'steel', .1, x=x) for z in (8.2, 4.4) for x in (-1.3, 1.3)]; prof([(-22.4, 9.6), (-24.4, 9.6), (-24.8, -1.6), (-22.8, -1.8)], 3.6, 'dark', .5); d = reddot(6, 10.6, 'dark', .9)
    return dict(fore=(21, -2.4), muzzle=(47, 6.4), sight=d, eject=(5, 7), mag=(13, -1), stock=-25)
def smg_h():
    prof([(-13, 1), (14, 1), (30, 2.2), (34, 5), (34, 9.6), (31, 11), (-12, 11), (-14, 9)], 4.8, 'a1', .9, seg=3); prof([(-13, 9.6), (-23, 9.8), (-24.4, 8.4), (-24.6, -3), (-21, -4.2), (-16.6, .4), (-12, 1.8)], 4.0, 'a2', .8, seg=3); box(-26.4, -24, -3.8, 9.8, 4, 'rubber', .6); grip('black', 1, w=3.5); trigger(4.6, 1.2); guard(3.4, 10.4, 1, -2.4, w=1.3); prof([(17, 2.4), (25, 2.6), (24, -3), (22, -7.6), (18, -7.4), (18, -2.6)], 3.2, 'black', .7, seg=3)
    prof([(-8, 10.8), (24, 10.8), (23.4, 13.4), (-7.4, 13.4)], 3.4, 'dark', .4); [box(-6 + 3.4 * k, -4.6 + 3.4 * k, 11.2, 13.1, 3.6, 'glow', .1) for k in range(8)]; cyl(34, 40, 1.4, 7.4, 'steel', .1); cyl(37, 52, 2.5, 7.4, 'a2', .5, vs=8); [ring(39.6 + 3.6 * k, 40.8 + 3.6 * k, 2.85, .6, 7.4, 'dark', bev=.1, vs=8) for k in range(3)]; slots(10, 29, 3, 7.4, 2.45, h=2); box(-2, 7, 5.6, 8.8, .3, 'black', .12, x=2.42); d = reddot(8, 13.4, 'dark', .95)
    return dict(fore=(22, -2), muzzle=(52, 7.4), sight=d, eject=(2.5, 7.2), mag=(8, 12), stock=-26)
def pistol():
    prof([(-4.6, 4.4), (17, 4.4), (17.6, 5.2), (17.6, 8.6), (16.8, 9.2), (-4.2, 9.2), (-5.2, 8.2)], 3.1, 'a1', .35); prof([(-4.4, 1.8), (16.4, 2.6), (16.4, 4.6), (-5, 4.6)], 2.8, 'dark', .25); prof([(-3.4, 2.4), (3.6, 2.4), (2.8, -1.4), (1.6, -9.4), (-4.6, -9.4), (-3.4, -3)], 3.0, 'dark', .6, seg=3); prof([(-3.3, -1.4), (2.2, -1.2), (1.2, -7.8), (-3.9, -7.8)], 3.4, 'black', .3); box(-5, 2, -10.6, -9.2, 3.2, 'a2', .3); trigger(4.4, 2.2); guard(3.4, 9.6, 2, -1.2, w=1.1)
    [box(-3.8 + 1.0 * k, -3.3 + 1.0 * k, 5, 8.8, 3.25, 'black', .06, seg=1) for k in range(4)]; box(4.6, 9.4, 7.4, 9.0, .4, 'black', .1, x=1.5); cyl(17, 18.4, .95, 6.8, 'steel', .15); box(-3.8, -2.8, 9.1, 10.1, 1.9, 'dark', .1); box(15.4, 16.2, 9.1, 10, .6, 'glow', .08)
    return dict(fore=(1, -3), muzzle=(18.4, 6.8), sight=(-2, 10.0), eject=(7, 8.6), mag=(0, -9), stock=-5)
def pistol_h():
    prof([(-5.4, 4.6), (21, 4.6), (22.4, 6), (22.4, 10.6), (21, 11.6), (-4.6, 11.6), (-6.2, 9.6)], 4.0, 'a1', .6, seg=3); prof([(-5, 1.6), (19, 2.6), (19.6, 4.9), (-6, 4.9)], 3.5, 'a2', .35); prof([(-3.6, 2.2), (4, 2.2), (3.2, -1.6), (2, -10.6), (-5, -10.6), (-3.6, -3)], 3.4, 'dark', .7, seg=3); prof([(-3.5, -1.4), (2.6, -1.2), (1.6, -8.6), (-4.2, -8.6)], 3.9, 'wood', .4); box(-5.6, 2.6, -12, -10.4, 3.8, 'a1', .3); trigger(4.6, 2); guard(3.6, 10.4, 1.8, -1.8, w=1.4); [box(-4.4 + 1.3 * k, -3.7 + 1.3 * k, 5.4, 11, 4.2, 'black', .08, seg=1) for k in range(4)]; box(5, 11.6, 9, 11.3, .4, 'black', .1, x=1.95); cyl(22, 24, 1.5, 8.2, 'steel', .2); slots(12, 21, 2, 8.4, 2.0, h=1.4); rail(-1, 18, 11.6, 2.2, h=.7); box(19, 20.4, 11.5, 12.9, .8, 'glow', .1); box(-4.4, -3, 11.5, 13, 2.4, 'dark', .15)
    return dict(fore=(1, -3), muzzle=(24, 8.2), sight=(-3, 12.8), eject=(8, 10.4), mag=(0, -10), stock=-6)
def sniper():
    prof([(-5, 1.4), (24, 1.4), (26, 3), (26, 6.6), (-4, 6.6)], 4.0, 'a1', .5); cyl(-3, 27, 1.9, 7.6, 'steel', .2); prof([(-3.4, 5.6), (-8, 4), (-28, 5.6), (-34, 5.4), (-34.4, -5), (-30, -6.4), (-20, -3), (-8, -2.2), (-5.4, -3), (-6.6, -9.6), (-1, -10.2), (2.6, -3), (3.6, 1.6)], 4.0, 'a1', 1.1, seg=3); prof([(-13, 5), (-27, 6), (-26.4, 8.4), (-14.4, 7.8)], 3.4, 'a2', .6); box(-36.4, -34, -6, 5.4, 3.8, 'rubber', .5); trigger(5, 1.6); guard(4, 11, 1.4, -2)
    prof([(25, 1.8), (48, 3), (50, 4.6), (49, 6.8), (25, 6.8)], 3.8, 'a1', .8, seg=3); cyl(26, 86, 1.15, 7.7, 'steel', .1); cyl(84, 94, 1.9, 7.7, 'dark', .3); [box(85.6 + 2.6 * k, 86.8 + 2.6 * k, 6.4, 9, 4.2, 'black', .1) for k in range(3)]; prof([(11, 1.6), (19, 1.6), (18.4, -4.6), (11.8, -4.6)], 3.0, 'dark', .4); cyl(2.2, 6.4, .5, 7.2, 'steel', .1, x=1, axis='x'); cyl(6, 8, 1.1, 6.6, 'black', .3, x=1, axis='x'); scope(-6, 26, 13.4, 1.8, 'dark', 3.1); [cyl(40, 60, .5, 1.6, 'dark', .1, x=x) for x in (-1.6, 1.6)]
    return dict(fore=(36, 2), muzzle=(94, 7.7), sight=(0, 13.4), eject=(10, 8.6), mag=(15, -1), stock=-36)
def sniper_h():
    m = sniper(); prof([(28, 7), (48, 7.6), (47, 10), (30, 10)], 4.6, 'a2', .6); slots(29, 47, 3, 4.8, 2.0, h=1.4); [prof([(56, 6), (59, 6), (57 + 0, -9), (55.6, -9)], .9, 'dark', .2, x=x) for x in (-3, 3)]; cyl(-3.6, 3.6, .7, 6.2, 'steel', .1, x=57, axis='x'); ring(96, 99, 2.4, .9, 7.7, 'a1'); cyl(93, 98, 2.1, 7.7, 'a1', .3, vs=8); m['muzzle'] = (99, 7.7); return m
def rocket():
    cyl(-46, 44, 4.6, 8, 'a1', .3, vs=24); ring(40, 47, 5.8, 1.4, 8, 'dark', bev=.3); ring(-52, -42, 6.6, 1.6, 8, 'dark', bev=.4); ring(-14, -10, 5.3, .9, 8, 'a2'); ring(14, 18, 5.3, .9, 8, 'a2'); grip('black', 1, w=3.4, dz=1); trigger(4.6, 3); guard(3.4, 10.4, 2.8, -.8, w=1.2); prof([(-4, 5), (12, 5), (12, 2), (-4, 2)], 3.4, 'dark', .4); prof([(20, 4.4), (26, 4.4), (25, -1), (24, -6), (20, -6), (20.4, -1)], 3.0, 'black', .7, seg=3); prof([(-24, 4), (-10, 4), (-12, 1), (-24, 0)], 4.6, 'rubber', 1, seg=3); box(-2, 12, 12.2, 13.6, 2.2, 'dark', .3); prof([(0, 13), (10, 13), (9, 19), (1, 19)], 3.0, 'dark', .5, x=-3.6); box(9.7, 10.1, 13.8, 18.4, 2.2, 'lens', 0, x=-3.6); cyl(45, 52, 3.4, 8, 'red', .4); cyl(52, 60, 3.4, 8, 'red', 0, r2=.6); cyl(44, 46, 3.6, 8, 'steel', .1)
    return dict(fore=(23, 0), muzzle=(60, 8), sight=(5, 16.4), eject=(-50, 8), mag=(50, 8), stock=-52, warhead=1)
def lmg():
    prof([(-8, 1), (24, 1), (26, 3), (26, 9.6), (24, 11), (-6, 11), (-9, 8.6)], 5.0, 'a1', .6, seg=3); grip('black', 1.02, w=3.5); trigger(4.8, 1); guard(3.6, 10.6, .8, -2.6, w=1.4); prof([(-8, 9.6), (-28, 9.8), (-30, 8), (-30, -5), (-26, -6), (-19, .6), (-8, 2.4)], 4.0, 'a2', .9, seg=3); box(-32, -29.6, -5.6, 9.8, 4, 'rubber', .6); prof([(9, 1.4), (23, 1.4), (24, -2), (23, -14), (9.4, -14), (8.4, -2)], 9.0, 'olive', .9, x=-1.6, seg=3); [box(10.4 + 4 * k, 12 + 4 * k, -13, .4, 9.4, 'black', .2, x=-1.6) for k in range(3)]; [cyl(-4.8 + .9 * k, -4.4 + .9 * k, .7, 9 - .5 * k, 'brass', .08, x=12 + .1 * k, axis='x') for k in range(6)]
    cyl(26, 66, 1.4, 7.4, 'steel', .1); [ring(29 + 2.6 * k, 30.2 + 2.6 * k, 2.5, 1.0, 7.4, 'dark', bev=.1) for k in range(12)]; cyl(26, 58, .9, 3.6, 'dark', .1); cyl(64, 72, 2.2, 7.4, 'dark', .3); prof([(20, 11), (26, 11), (24, 15.6), (10, 15.6), (9, 14.2), (20, 14.2)], 1.8, 'black', .35); [prof([(50, 3.6), (53, 3.6), (57, -12), (55, -12)], 1.0, 'dark', .2, x=x) for x in (-3.4, 3.4)]; cyl(-3.8, 3.8, .7, 3.4, 'steel', .1, x=51.5, axis='x'); rail(-5, 8, 11, 2.3); d = reddot(1, 11.8, 'dark', 1)
    return dict(fore=(32, 2.8), muzzle=(72, 7.4), sight=d, eject=(12, 6), mag=(16, -2), stock=-32)
def pickaxe():
    # held by the haft: origin at the grip, haft up (+z), pick pointing forward (+y)
    cyl(-22, 58, 1.7, 0, 'wood', .3, vs=12, axis='z', x=0); [ring(0, 0, 1, 1, 0, 'black') for k in range(0)]
    for k in range(5): cyl(-12 + 4.2 * k, -9 + 4.2 * k, 2.1, 0, 'rubber', .35, vs=12, axis='z')
    cyl(-25, -21, 2.6, 0, 'steel', .5, vs=12, axis='z'); prof([(-4, 50), (4.4, 50), (4.8, 62), (-4.4, 62)], 5.4, 'a2', .9, seg=3); prof([(4, 52.6), (15, 53.4), (26, 50), (35, 43.4), (30, 53), (18, 60.4), (4, 61)], 3.4, 'blade', .5, taper=lambda y, z: max(.12, 1 - y / 38)); prof([(-4, 51.4), (-15, 49.6), (-19.4, 47), (-20.6, 56.4), (-19.4, 65), (-15, 62.4), (-4, 60.8)], 3.4, 'blade', .5, taper=lambda y, z: max(.14, 1 + y / 22)); prof([(-9, 53.6), (9, 53.6), (9, 59), (-9, 59)], 4.6, 'a1', .6); cyl(58, 64, 1.5, 0, 'steel', .4, vs=12, axis='z')
    return dict(fore=(0, 22), muzzle=(20, 56), sight=(0, 0), eject=(0, 0), mag=(0, 0), stock=0)
GUNS = dict(ar=ar, ar_h=ar_h, shotgun=shotgun, shotgun_pump=shotgun_pump, shotgun_h=shotgun_h, shotgun_h_pump=shotgun_h_pump, smg=smg, smg_h=smg_h, pistol=pistol, pistol_h=pistol_h, sniper=sniper, sniper_h=sniper_h, rocket=rocket, lmg=lmg, pickaxe=pickaxe)
def finish(name):
    sel(*PARTS); bpy.ops.object.join(); o = bpy.context.object; o.name = name; PARTS.clear(); bpy.ops.object.shade_smooth_by_angle(angle=.62)
    md = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 80; bpy.ops.object.modifier_apply(modifier='wn')
    ao = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = ao; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .05; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    import numpy as np
    n = len(o.data.loops); a = np.empty(n * 4); ao.data.foreach_get('color', a); a = a.reshape(-1, 4)[:, 0]; a = .3 + .7 * np.clip(a, 0, 1) ** .8
    col = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); C = np.zeros((n, 4)); U = np.zeros((n, 2)); names = [m.name for m in o.data.materials]
    for p in o.data.polygons:
        nm = names[p.material_index]; c, e, r, m, i = PAL[nm.rstrip('!')]; rgb = lin(e if nm.endswith('!') else c); r = r * (.75 if nm.endswith('!') else 1)
        for l in p.loop_indices: k = a[l] if i < 3 else 1; C[l] = [rgb[0] * k, rgb[1] * k, rgb[2] * k, (.5 + .49 * r) if m else .49 * r]; U[l] = [i / 8 + .02, k]
    col.data.foreach_set('color', C.reshape(-1)); o.data.color_attributes.remove(o.data.color_attributes['AO']); uv = o.data.uv_layers.new(name='atlas') if not o.data.uv_layers else o.data.uv_layers[0]; uv.data.foreach_set('uv', U.reshape(-1)); return o
def preview_mat(o, acc):
    m = bpy.data.materials.new('pv'); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; t.links.new(a.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .42; p.inputs['Metallic'].default_value = .25; o.data.materials.clear(); o.data.materials.append(m)
    for q in o.data.polygons: q.material_index = 0
if __name__ == '__main__':
    reset(); P = Pack(); obs = []; only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(GUNS)
    for n in only:
        ex = GUNS[n](); o = finish(n); x = {k: ([round(v[0] * -.01, 4), round(v[1] * .01, 4)] if isinstance(v, tuple) else v) for k, v in (ex or {}).items() if isinstance(ex, dict)} ; P.h['meshes'][n] = {}; print(n, P.mesh(n, o, color=True, extra=x)['tris']); preview_mat(o, None); obs.append(o)
    P.save(ROOT + '/art/out/guns.bin'); bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/art/guns.blend')
    sc = bpy.context.scene; i = 0
    for o in obs:
        if o.name.endswith('_pump'): src = [q for q in obs if q.name == o.name[:-5]][0]; o.location = src.location; o.rotation_euler = src.rotation_euler; continue
        o.location = ((i % 3) * 1.25, 0, -(i // 3) * .52); o.rotation_euler = (0, 0, -math.pi / 2 + .28) if o.name != 'pickaxe' else (0, .9, -math.pi / 2 + .28); i += 1
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 3.9; cam.location = (1.35, -8, -.72); cam.rotation_euler = (math.radians(86), 0, 0); cam.location.z += .5
    for rot, e, c in (((.7, .3, .4), 3.6, (1, .95, .88)), ((1.3, 0, -2.6), 2.2, (.65, .8, 1)), ((.2, 0, 0), 1, (1, 1, 1))):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = e; l.data.color = c; l.rotation_euler = rot; sc.collection.objects.link(l)
    sc.world.use_nodes = True; b = sc.world.node_tree.nodes['Background']; b.inputs[0].default_value = (.5, .65, .85, 1); b.inputs[1].default_value = .9; sc.view_settings.view_transform = 'Standard'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x = 1900; sc.render.resolution_y = 1330; sc.render.filepath = ROOT + '/shots/guns.png'; bpy.ops.render.render(write_still=True)
