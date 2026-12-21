import sys; sys.path.insert(0, '/tmp/claude-0/s/552883659600/scratchpad/art')
import guns as G, bpy, bmesh, math, random
from guns import *
# cm; front of an object faces +y. B = box by ranges.
G.PAL.update({'sofa': ('#8a9097', '#c4c9cf', .85, 0, 1), 'cream': ('#efe2c4', '#fff6df', .7, 0, 0), 'pine': ('#c98d4e', '#eebc7c', .6, 0, 0), 'oak': ('#a4672f', '#d79a57', .55, 0, 0), 'walnut': ('#6b4026', '#9b6a42', .55, 0, 0), 'teal': ('#1fa79d', '#6fe0d6', .55, 0, 0), 'blue': ('#1f63d6', '#6ea3ff', .45, 0, 0), 'navy': ('#17306b', '#4766b4', .5, 0, 0), 'sky': ('#59b8f0', '#a8e0ff', .5, 0, 0), 'yellow': ('#f4b41a', '#ffe07a', .5, 0, 0), 'orange': ('#ee7420', '#ffb070', .5, 0, 0), 'green': ('#3f9b3d', '#86d47c', .55, 0, 0), 'dgreen': ('#2c5f3a', '#5f9a6c', .6, 0, 0), 'leaf': ('#4da233', '#9ade5f', .7, 0, 0), 'pink': ('#ec5b9b', '#ffa9d0', .5, 0, 0), 'purple': ('#7a45d6', '#b58cff', .5, 0, 0), 'grey': ('#8d949c', '#c3c9d0', .7, 0, 0), 'lgrey': ('#c3c8cd', '#eef1f4', .6, 0, 0), 'conc': ('#a9a59b', '#d5d1c6', .9, 0, 0), 'card': ('#c08a4e', '#e6b880', .85, 0, 0), 'hay': ('#e0b13c', '#ffdf84', .95, 0, 0), 'cloth': ('#e6e8ea', '#ffffff', .9, 0, 0), 'rust': ('#8f4a2c', '#c2754e', .75, 0, 0), 'chrome': ('#aeb6be', '#f4f8fb', .16, 1, 0), 'glass': ('#1d3a55', '#3f6f96', .06, 0, 0), 'screen': ('#0b0f16', '#1b2430', .1, 0, 0), 'gwarm': ('#ffcf7a', '#ffcf7a', .3, 0, 4), 'gblue': ('#39b6ff', '#39b6ff', .3, 0, 4), 'ggold': ('#ffc12e', '#ffc12e', .3, 0, 4), 'ggreen': ('#52ff6a', '#52ff6a', .3, 0, 4), 'gred': ('#ff3a2a', '#ff3a2a', .3, 0, 4), 'gcyan': ('#6af0ff', '#6af0ff', .3, 0, 4), 'stone': ('#7f858b', '#b8bec4', .9, 0, 0), 'brick': ('#a14c36', '#cf7f66', .85, 0, 0)})
def B(x0, x1, y0, y1, z0, z1, m, bev=1.2, seg=1, **k): return box(y0, y1, z0, z1, abs(x1 - x0), m, bev, (x0 + x1) / 2, seg=seg, **k)
def Z(z0, z1, r, m, x=0, y=0, bev=.6, r2=None, vs=14):  # vertical cylinder at x, y
    o = cyl(z0, z1, r, y, m, bev, x, r2, vs, 'z'); return o
def lathe(pts, m, x=0, y=0, vs=20, bev=0):
    bm = bmesh.new(); R = [[bm.verts.new((x + math.cos(2 * math.pi * k / vs) * max(r, .01), y + math.sin(2 * math.pi * k / vs) * max(r, .01), z)) for k in range(vs)] for r, z in pts]
    for a, b in zip(R, R[1:]):
        for k in range(vs): bm.faces.new((a[k], a[(k + 1) % vs], b[(k + 1) % vs], b[k]))
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); return fin(obj('lathe', bm), m, bev)
def rod(a, b, r, m, vs=8):
    a = V(a); b = V(b); d = b - a; bpy.ops.mesh.primitive_cylinder_add(vertices=vs, radius=r, depth=d.length); o = bpy.context.object; o.data.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return fin(o, m, 0)
def turn(o, ax, ang, piv=(0, 0, 0)):
    p = V(piv) * .01; o.data.transform(Matrix.Translation(p) @ Matrix.Rotation(ang, 4, ax) @ Matrix.Translation(-p)); return o
def sheet(grid, m, two=True):  # grid of points -> surface
    bm = bmesh.new(); Q = [[bm.verts.new(p) for p in r] for r in grid]
    for a, b in zip(Q, Q[1:]):
        for k in range(len(a) - 1): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    o = obj('sheet', bm); sol = o.modifiers.new('s', 'SOLIDIFY'); sol.thickness = .02 if two else .005; 
    for v in o.data.vertices: pass
    sel(o); sol.thickness = 1.6; bpy.ops.object.modifier_apply(modifier='s'); return fin(o, m, 0)
D = {}
def P(f): D[f.__name__.rstrip('_')] = f; return f
# ---------- loot
def straps(xs, y0, y1, z0, z1, m): [B(x - 4, x + 4, y0, y1, z0, z1, m, 1) for x in xs]
@P
def chest():
    B(-52, 52, -30, 30, 4, 42, 'oak', 1.5); [B(-51, 51, 29.4, 31, 6 + 12.5 * k, 16.5 + 12.5 * k, 'pine', .8) for k in range(3)]; straps((-44, 0, 44), -32, 32, 2, 44, 'gold'); B(-56, 56, -33, 33, 0, 6, 'gold', 1.6, 2); B(-55, 55, -32.4, 32.4, 40, 45, 'gold', 1.4); B(-48, 48, -27, 27, 43, 46, 'ggold', .3); B(-9, 9, 30, 36, 28, 46, 'gold', 1.8, 2); B(-3, 3, 35.6, 36.6, 32, 40, 'black', .5); [Z(18, 26, 3, 'steel', x, 0) for x in (-58, 58)]
@P
def chest_lid():  # hinge at origin (back edge), opens around x
    n = 7; pts = [(0, 0)] + [(32 - 32 * math.cos(math.pi * k / n), 24 * math.sin(math.pi * k / n) + 3) for k in range(n + 1)] + [(64, 0)]
    prof([(p[0], p[1]) for p in pts], 104, 'oak', 1.2, seg=1)
    for x in (-44, 0, 44): prof([(p[0] + (p[0] - 32) * .05, p[1] * 1.06 + (0 if p[1] < 2 else 1)) for p in pts], 8.5, 'gold', 1, x=x, seg=1)
    B(-55, 55, -1.4, 65.4, -1, 4.5, 'gold', 1.4); B(-8, 8, 63, 69, -8, 9, 'gold', 1.6)
@P
def ammobox():
    B(-34, 34, -18, 18, 0, 30, 'olive', 2, 2); B(-36, 36, -20, 20, 28, 38, 'dgreen', 2, 2); [B(x - 3, x + 3, -21, 21, 1, 39, 'black', .8) for x in (-24, 24)]; B(-7, 7, 18, 23, 20, 34, 'steel', 1); B(-14, 14, 17.6, 19, 6, 16, 'yellow', .5); [B(-9 + 7 * k, -6 + 7 * k, 18.8, 19.6, 7.5, 14.5, 'black', .3) for k in range(4)]; [rod((x, -8, 38), (x, 8, 38), 1, 'steel') for x in ()]; B(-12, 12, -3, 3, 38, 42, 'black', 1)
@P
def supply():
    B(-75, 75, -75, 75, 8, 150, 'blue', 4, 2); [B(x - 9, x + 9, y - 9, y + 9, -1, 161, 'chrome', 2.5, 2) for x in (-72, 72) for y in (-72, 72)]; [B(-80, 80, y - 5, y + 5, z, z + 16, 'chrome', 2) for y in (-74, 74) for z in (0, 142)]; [B(x - 5, x + 5, -80, 80, z, z + 16, 'chrome', 2) for x in (-74, 74) for z in (0, 142)]; B(-34, 34, -78, 78, 52, 108, 'yellow', 2); B(-78, 78, -34, 34, 52, 108, 'yellow', 2); B(-22, 22, -80, 80, 64, 96, 'ggold', 1); B(-80, 80, -22, 22, 64, 96, 'ggold', 1); Z(156, 172, 12, 'chrome', 0, 0, 2)
@P
def balloon():  # supply balloon; bottom at 0
    r = [(4, 0), (14, 26), (60, 90), (110, 170), (140, 260), (138, 330), (112, 400), (64, 446), (0, 462)]; n = 16
    for k in range(4):
        bm = bmesh.new(); L = []
        for rr, z in r: L.append([bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z)) for a in [2 * math.pi * (j / n) for j in range(n)]])
        for a, b in zip(L, L[1:]):
            for j in range(n):
                if (j // 2) % 4 == k: bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.5); fin(obj('b', bm), ('blue', 'white', 'sky', 'white')[k], 0)
    [rod((x * 5, y * 5, 4), (x * 60, y * 60, -140), 1.4, 'black') for x in (-1, 1) for y in (-1, 1)]
# heals
@P
def bandage():
    lathe([(4, 0), (9, 0), (9, 16), (4, 16)], 'cloth', vs=16, bev=.6); lathe([(9.3, 5), (9.6, 5.4), (9.6, 10.6), (9.3, 11)], 'red', vs=16); lathe([(4.2, 1), (4.2, 15)], 'lgrey', vs=12); o = lathe([(3.4, 0), (7.4, 0), (7.4, 13), (3.4, 13)], 'cloth', 17, 2, 16, .6); lathe([(7.7, 4), (8, 4.4), (8, 8.6), (7.7, 9)], 'red', 17, 2, 16)
@P
def medkit():
    B(-22, 22, -11, 11, 0, 30, 'white', 3.5, 3); B(-22.6, 22.6, -11.6, 11.6, 13.4, 16.6, 'red', .8); B(-4, 4, 10, 13, 5, 25, 'red', .8); B(-10, 10, 10, 13, 11, 19, 'red', .8); B(-4, 4, -13, -10, 5, 25, 'red', .8); B(-10, 10, -13, -10, 11, 19, 'red', .8); B(-9, 9, -3, 3, 33, 37, 'black', 1.4, 2); [B(x - 2, x + 2, -3, 3, 28, 36, 'black', .8) for x in (-8, 8)]
def bottle(s, neck, m, cap, lab):
    lathe([(0, 0), (9 * s, 0), (11 * s, 2 * s), (11.4 * s, 12 * s), (9 * s, 20 * s), (4.4 * s, 25 * s), (4.2 * s, 29 * s + neck)], m, vs=18, bev=0); lathe([(11.7 * s, 5 * s), (12.1 * s, 5.4 * s), (12.1 * s, 11.6 * s), (11.7 * s, 12 * s)], lab, vs=18); lathe([(0, 29 * s + neck), (5.4 * s, 29 * s + neck), (5.4 * s, 34 * s + neck), (0, 34 * s + neck)], cap, vs=12, bev=.5)
@P
def mini(): bottle(.62, 0, 'gblue', 'white', 'white')
@P
def big(): lathe([(0, 0), (13, 0), (15, 3), (15, 26), (13, 30), (6, 35), (5.6, 40)], 'gblue', vs=18); lathe([(15.3, 8), (15.8, 8.6), (15.8, 21.4), (15.3, 22)], 'white', vs=18); lathe([(0, 40), (7, 40), (7, 46), (0, 46)], 'navy', vs=12, bev=.6); B(13, 24, -2, 2, 22, 26, 'navy', .8); B(13, 24, -2, 2, 8, 12, 'navy', .8); B(21, 25, -2, 2, 8, 26, 'navy', .8)
def abox(m, n, r, h, tip): B(-15, 15, -10, 10, 0, 14, m, 1.2); B(-15.6, 15.6, -10.6, 10.6, 3, 6, 'black', .4); [(Z(12, 12 + h, r, 'brass', -11 + 22 * i / max(1, n - 1), y, .2, vs=10), Z(12 + h, 12 + h + r * 2.4, r, tip, -11 + 22 * i / max(1, n - 1), y, 0, r * .3, 10)) for i in range(n) for y in (-4.6, 4.6)]
@P
def ammo_light(): abox('yellow', 6, 1.6, 4, 'rust')
@P
def ammo_medium(): abox('green', 5, 1.9, 8, 'rust')
@P
def ammo_heavy(): abox('blue', 4, 2.3, 13, 'steel')
@P
def ammo_shells(): B(-15, 15, -10, 10, 0, 12, 'orange', 1.2); B(-15.6, 15.6, -10.6, 10.6, 3, 6, 'black', .4); [(Z(10, 14, 3.4, 'brass', -10 + 6.7 * i, y, .3), Z(14, 23, 3.2, 'red', -10 + 6.7 * i, y, .4)) for i in range(4) for y in (-4.4, 4.4)]
@P
def ammo_rockets(): [(turn(lathe([(0, 0), (5, 0), (6, 4), (6, 26), (5, 30), (2, 42), (0, 46)], 'olive', 0, 0, 12), 'X', -math.pi / 2, (0, 0, 0)).data.transform(Matrix.Translation((x * .01, -.22, .07))), turn(lathe([(5.4, 30.2), (2.4, 42), (0, 46.6)], 'red', 0, 0, 12), 'X', -math.pi / 2).data.transform(Matrix.Translation((x * .01, -.22, .07)))) for x in (-8, 8)]; B(-18, 18, -14, -8, 0, 5, 'black', 1); B(-18, 18, 4, 10, 0, 5, 'black', 1)
@P
def mat_wood(): [B(-32, 32, -13 + 9 * i, -5 + 9 * i, 6 * k, 5.4 + 6 * k, ('pine', 'oak')[(i + k) % 2], .8) for k in range(3) for i in range(3)]; [B(x - 2, x + 2, -14, 15, -.4, 18.6, 'black', .4) for x in (-18, 18)]
@P
def mat_stone(): [B(-24 + 16.6 * i + 8 * (k % 2), -8.6 + 16.6 * i + 8 * (k % 2), -9 + 0, 9, 9 * k, 8.4 + 9 * k, ('brick', 'stone')[(i + k) % 2 * 0], 1) for k in range(3) for i in range(3)]
@P
def mat_metal(): [prof([(-9, 5 * k), (9, 5 * k), (6.5, 5 * k + 4.6), (-6.5, 5 * k + 4.6)], 44, 'chrome', .8, seg=1) for k in range(1)]; [prof([(-9 + s, 5), (0 + s, 5), (-1.3 + s, 9.6), (-7.7 + s, 9.6)], 40, 'steel', .8, seg=1) for s in (0, 9)]; prof([(-5, 10), (5, 10), (3.6, 14.6), (-3.6, 14.6)], 40, 'chrome', .8, seg=1)
# ---------- furniture
@P
def sofa(): B(-105, 105, -42, 42, 8, 40, 'sofa', 5, 2); B(-105, 105, -46, -20, 30, 88, 'sofa', 7, 2); [B(s * 104 - 13, s * 104 + 13, -44, 44, 8, 60, 'sofa', 6, 2) for s in (-1, 1)]; [B(x - 44, x + 44, -20, 44, 38, 54, 'sofa', 6, 2) for x in (-45, 45)]; [B(x - 4, x + 4, y - 4, y + 4, 0, 9, 'walnut', .6) for x in (-98, 98) for y in (-34, 34)]; turn(B(48, 82, -16, -4, 54, 86, 'yellow', 5, 2), 'Y', .2, (65, 0, 70))
@P
def armchair(): B(-46, 46, -40, 40, 8, 42, 'sofa', 5, 2); B(-46, 46, -46, -20, 30, 94, 'sofa', 8, 2); [B(s * 45 - 11, s * 45 + 11, -42, 42, 8, 62, 'sofa', 6, 2) for s in (-1, 1)]; B(-34, 34, -20, 42, 40, 55, 'sofa', 6, 2); [B(x - 4, x + 4, y - 4, y + 4, 0, 9, 'walnut', .6) for x in (-38, 38) for y in (-34, 34)]
@P
def bed(): B(-82, 82, -104, 104, 14, 36, 'oak', 2); B(-86, 86, -112, -104, 0, 104, 'oak', 3); B(-86, 86, 102, 109, 0, 48, 'oak', 2.5); B(-78, 78, -102, 100, 34, 56, 'cloth', 6, 2); B(-80, 80, -34, 102, 40, 60, 'sofa', 6, 2); B(-80, 80, -48, -30, 44, 62, 'white', 4, 2); [B(x - 32, x + 32, -96, -58, 54, 70, 'white', 7, 2) for x in (-38, 38)]
@P
def table(): B(-80, 80, -46, 46, 70, 77, 'oak', 1.6); [B(x - 5, x + 5, y - 5, y + 5, 0, 71, 'oak', 1) for x in (-70, 70) for y in (-36, 36)]; B(-68, 68, -34, 34, 60, 70, 'walnut', .8); lathe([(0, 77), (12, 77), (17, 86), (16, 86), (11, 79)], 'white', 0, 0, 14); [lathe([(0, 81), (5, 82), (5.6, 87), (3, 92), (0, 92)], c, x, y, 9) for c, x, y in (('red', -5, 3), ('green', 6, 2), ('orange', 0, -6))]
@P
def chair(): B(-22, 22, -22, 22, 42, 48, 'oak', 1.5); [B(x - 2.6, x + 2.6, y - 2.6, y + 2.6, 0, 43, 'oak', .7) for x in (-18, 18) for y in (-18, 18)]; [B(x - 2.6, x + 2.6, -22, -17, 44, 96, 'oak', .7) for x in (-18, 18)]; [B(-20, 20, -21.4, -18, z, z + 11, 'pine', .9) for z in (58, 80)]
@P
def fridge(): B(-42, 42, -36, 32, 2, 186, 'lgrey', 4, 2); B(-41, 41, 32, 38, 62, 184, 'white', 3, 2); B(-41, 41, 32, 38, 6, 59, 'white', 3, 2); B(-34, -29, 38, 43, 96, 146, 'chrome', 1.4); B(-34, -29, 38, 43, 34, 54, 'chrome', 1.4); B(6, 26, 38, 39, 120, 150, 'yellow', .3); B(-10, 4, 38, 39, 110, 126, 'sky', .3)
@P
def stove(): B(-38, 38, -32, 32, 0, 88, 'white', 2); B(-39, 39, -33, 34, 88, 92, 'black', 1); [Z(92, 93.6, 9, 'steel', x, y, .3) for x in (-18, 18) for y in (-15, 14)]; B(-30, 30, 31, 35, 22, 66, 'screen', 2); B(-28, 28, 35, 39, 70, 74, 'chrome', 1.2); [cyl(33, 37, 3, 81, 'black', .4, x, vs=10) for x in (-26, -13, 0, 13, 26)]; B(-38, 38, -34, -28, 90, 108, 'white', 2); B(-12, 12, -29, -27, 96, 104, 'gcyan', .3)
@P
def counter(): B(-50, 50, -30, 28, 0, 84, 'cream', 1.4); B(-52, 52, -32, 33, 84, 91, 'walnut', 1.6); [B(x - 22, x + 22, 27.6, 30.6, 10, 60, 'white', 1.6) for x in (-24, 24)]; [B(x - 22, x + 22, 27.6, 30.6, 64, 80, 'white', 1.6) for x in (-24, 24)]; [B(x - 6, x + 6, 30.6, 33, 70, 73, 'chrome', .6) for x in (-24, 24)]; [B(x - 1.5, x + 1.5, 30.6, 33, 44, 56, 'chrome', .6) for x in (-7, 7)]
@P
def sink(): counter(); B(-26, 26, -16, 18, 88, 92.2, 'chrome', 1.2); B(-22, 22, -12, 14, 91, 92.6, 'steel', .4); rod((0, -20, 91), (0, -20, 116), 2, 'chrome'); rod((0, -20, 115), (0, 2, 113), 1.8, 'chrome'); rod((0, 1, 114), (0, 1, 106), 1.6, 'chrome')
@P
def cupboard(): B(-50, 50, -18, 16, 0, 62, 'cream', 1.4); [B(x - 23, x + 23, 15.6, 18.6, 3, 59, 'white', 1.6) for x in (-24, 24)]; [B(x - 1.5, x + 1.5, 18.6, 21, 6, 18, 'chrome', .6) for x in (-6, 6)]
@P
def toilet(): B(-19, 19, -36, -18, 38, 78, 'white', 3, 2); B(-20, 20, -37, -17, 76, 81, 'white', 1.6); lathe([(0, 0), (13, 0), (11, 14), (17, 32), (20, 40), (0, 40)], 'white', 0, 4, 18); lathe([(20.6, 40), (21, 43), (13, 43), (13, 40)], 'lgrey', 0, 4, 18); B(-15, 15, -24, 0, 0, 40, 'white', 3); B(-18, -12, -18, -15, 66, 70, 'chrome', .6)
@P
def basin(): lathe([(0, 0), (12, 0), (8, 20), (8, 70), (0, 72)], 'white', 0, -6, 14); B(-30, 30, -28, 22, 70, 86, 'white', 5, 2); B(-21, 21, -14, 14, 85, 86.6, 'lgrey', .6); rod((0, -20, 85), (0, -20, 98), 2, 'chrome'); rod((0, -20, 97), (0, -6, 95), 1.8, 'chrome'); B(-30, 30, -31, -29, 108, 172, 'chrome', 1); B(-27, 27, -29.4, -28, 111, 169, 'glass', .3)
@P
def bathtub(): B(-86, 86, -40, 40, 0, 56, 'white', 9, 3); B(-74, 74, -28, 28, 55, 56.8, 'sky', .5); B(-90, 90, -44, 44, 52, 58, 'white', 2.6, 2); B(-75, 75, -29, 29, 57, 58.6, 'sky', .3); rod((-72, 0, 58), (-72, 0, 80), 2, 'chrome'); rod((-72, 0, 79), (-54, 0, 76), 2, 'chrome')
@P
def tv(): B(-80, 80, -22, 22, 0, 44, 'walnut', 1.6); [B(x - 36, x + 36, 21, 24, 5, 38, 'oak', 1.2) for x in (-39, 39)]; B(-76, 76, -4, 3, 54, 142, 'black', 2); B(-72, 72, 2.6, 4, 58, 138, 'screen', .3); B(-18, 18, -12, 12, 44, 47, 'black', .8); B(-5, 5, -4, 2, 46, 56, 'black', .6)
@P
def bookshelf():
    r = random.Random(3); B(-50, 50, -16, -13, 0, 200, 'walnut', .5); [B(x - 3, x + 3, -16, 16, 0, 200, 'oak', 1) for x in (-50, 50)]; [B(-50, 50, -16, 16, z, z + 5, 'oak', .8) for z in (0, 48, 96, 144, 195)]
    for z in (5, 53, 101, 149):
        x = -45
        while x < 40: w = r.uniform(5, 10); B(x, x + w - .6, -12, 6 + r.random() * 6, z, z + r.uniform(26, 38), r.choice(('red', 'blue', 'yellow', 'dgreen', 'cream', 'teal', 'orange', 'navy')), .5); x += w if r.random() > .14 else w + 14
@P
def desk(): B(-70, 70, -34, 34, 70, 76, 'pine', 1.4); B(-68, -62, -32, 32, 0, 71, 'pine', 1); B(26, 68, -32, 32, 0, 71, 'pine', 1); [B(29, 65, 31, 34, 6 + 21 * k, 24 + 21 * k, 'white', 1) for k in range(3)]; [B(42, 52, 34, 36, 14 + 21 * k, 16 + 21 * k, 'chrome', .4) for k in range(3)]; B(-36, 16, -22, -18, 86, 122, 'black', 1.4); B(-33, 13, -18.4, -17.4, 89, 119, 'gcyan', .2); B(-14, -6, -22, -16, 76, 90, 'black', .6); B(-32, 8, 0, 16, 76, 79, 'dark', .8)
@P
def lamp(): Z(0, 4, 17, 'black', bev=1.4); Z(4, 140, 1.8, 'brass'); lathe([(24, 136), (16, 170), (15, 170), (23, 136)], 'gwarm', vs=16)
@P
def rug(): B(-130, 130, -90, 90, .4, 2.4, 'sofa', .8); B(-116, 116, -76, 76, 1, 3, 'cream', .6); B(-104, 104, -64, 64, 1.6, 3.6, 'sofa', .6)
@P
def plant(): lathe([(0, 0), (16, 0), (21, 34), (18, 34), (17, 30), (0, 30)], 'cream', vs=14, bev=.5); [sheet([[(math.cos(a) * r * L - math.sin(a) * s * w, math.sin(a) * r * L + math.cos(a) * s * w, 30 + r * H - r * r * dr) for s in (-1, 0, 1)] for r, w in ((0, 2), (.35, 9), (.7, 8), (1, .5))], 'leaf') for a, L, H, dr in [(k * 2.39, 34 + (k % 3) * 9, 70 + (k * 37) % 50, 24) for k in range(9)]]
@P
def crate(): B(-46, 46, -46, 46, 3, 89, 'pine', 1); [B(-50, 50, y - 4, y + 4, z, z + 14, 'oak', 1.2) for y in (-46, 46) for z in (0, 78)]; [B(x - 4, x + 4, -50, 50, z, z + 14, 'oak', 1.2) for x in (-46, 46) for z in (0, 78)]; [B(x - 7, x + 7, y - 7, y + 7, -1, 94, 'oak', 1.2) for x in (-43, 43) for y in (-43, 43)]; [turn(B(-6, 6, y - 2, y + 2, -12, 104, 'oak', .8), 'Y', .75, (0, y, 46)).data.transform(Matrix.Translation((0, 0, 0))) for y in (-48, 48)]
@P
def barrel(): lathe([(0, 0), (28, 0), (29, 2), (29, 28), (30.4, 30), (29, 32), (29, 58), (30.4, 60), (29, 62), (29, 86), (28, 88), (0, 88)], 'a1', vs=20); [Z(87, 89.6, 3.4, 'steel', x, y, .3) for x, y in ((14, 8), (-14, -8))]; lathe([(29.4, 36), (29.6, 37), (29.6, 53), (29.4, 54)], 'yellow', vs=20)
@P
def pallet(): [B(-58, 58, -56 + 24.4 * k, -40 + 24.4 * k, 11, 14, 'pine', .5) for k in range(5)]; [B(x - 5, x + 5, -56, 56, 3, 11, 'oak', .5) for x in (-52, 0, 52)]; [B(-58, 58, y - 7, y + 7, 0, 3, 'oak', .4) for y in (-48, 0, 48)]
@P
def boxes(): B(-34, 26, -30, 28, 0, 48, 'card', 1.2); B(-6, -1, -30.6, 28.6, -.2, 48.6, 'cream', .3); turn(B(-24, 20, -22, 20, 48, 84, 'card', 1.2), 'Z', .35); B(32, 66, -20, 20, 0, 34, 'card', 1.2); B(46, 51, -20.6, 20.6, -.2, 34.6, 'cream', .3)
@P
def shelf():  # shop shelving, both sides stocked
    r = random.Random(9); B(-90, 90, -4, 4, 0, 150, 'lgrey', .8); [B(x - 3, x + 3, -36, 36, 0, 150, 'grey', .8) for x in (-90, 90)]
    for z in (8, 54, 100):
        B(-90, 90, -36, 36, z - 4, z, 'white', .6)
        for s in (-1, 1):
            x = -84
            while x < 74: w = r.uniform(10, 18); h = r.uniform(16, 32); c = r.choice(('red', 'blue', 'yellow', 'green', 'orange', 'pink', 'teal', 'purple')); (B(x, x + w - 1.5, *(sorted((s * 10, s * 31))), z, z + h, c, .8) if r.random() > .4 else Z(z, z + h, w * .42, c, x + w / 2, s * 21, .5, vs=9)); x += w
@P
def vending(): B(-46, 46, -38, 36, 0, 190, 'a1', 3, 2); B(-38, 20, 34, 38, 46, 172, 'gcyan', 1); [B(-36, 18, 36, 40, 60 + 24 * k, 62 + 24 * k, 'lgrey', .3) for k in range(5)]; [Z(62 + 24 * k, 76 + 24 * k, 4, ('red', 'yellow', 'blue', 'green', 'orange')[(k + i) % 5], -30 + 12 * i, 40.4, .4, vs=8) for k in range(5) for i in range(4)]; B(24, 40, 35, 38, 90, 150, 'black', 1); B(27, 37, 37, 39, 130, 142, 'gwarm', .3); B(-34, 20, 34, 38, 14, 36, 'black', 1.4); B(-46, 46, 30, 38, 176, 189, 'white', 1.6)
# ---------- street and yard
@P
def lightpole(): Z(0, 30, 13, 'dark', bev=2, r2=9); Z(30, 560, 5.5, 'dark', r2=4); rod((0, 0, 552), (0, 130, 590), 4, 'dark'); B(-14, 14, 104, 190, 584, 596, 'dark', 3); B(-10, 10, 112, 184, 581, 585, 'gwarm', .8)
@P
def traffic(): Z(0, 40, 14, 'dark', bev=2, r2=10); Z(40, 580, 7, 'grey', r2=5.5); rod((0, 0, 560), (0, 420, 572), 5, 'grey'); [(B(-16, 16, y - 10, y + 10, 490, 584, 'yellow', 3), [cyl(y + 10, y + 13, 9, 566 - 28 * k, ('gred', 'gwarm', 'ggreen')[k], .3, vs=12) for k in range(3)], [cyl(y + 10, y + 20, 11, 568 - 28 * k, 'black', .2, vs=12, r2=11) for k in ()]) for y in (260, 400)]
@P
def hydrant(): Z(0, 8, 19, 'red', bev=1.2); Z(8, 58, 13, 'red'); lathe([(16, 56), (16, 61), (12, 70), (5, 75), (0, 76)], 'red', vs=16); cyl(-22, 22, 6.5, 42, 'yellow', .8, vs=10); cyl(-22, 22, 6.5, 42, 'yellow', .8, vs=10, axis='x'); Z(74, 80, 4, 'yellow', vs=6)
@P
def mailbox(): Z(0, 100, 4.5, 'oak', vs=6); prof([(-26, 96), (26, 96), (26, 112), (22, 122), (0, 127), (-22, 122), (-26, 112)], 24, 'a1', 1.6); B(-10, 10, 25, 28, 98, 118, 'lgrey', .8); B(12, 14, -6, 0, 108, 132, 'red', .4); B(12, 14, -6, 8, 124, 132, 'red', .4)
@P
def trash(): lathe([(0, 0), (22, 0), (26, 70), (0, 70)], 'dgreen', vs=16, bev=.6); lathe([(28, 70), (28, 76), (20, 84), (0, 86)], 'dark', vs=16, bev=.4); [B(-27, 27, 22.6 - 48 * 0, 27, 20 + 18 * k, 24 + 18 * k, 'green', .4) for k in ()]
@P
def dumpster(): prof([(-62, 14), (56, 14), (72, 118), (-62, 132)], 190, 'dgreen', 3); [B(x - 5, x + 5, -64, 70, 16, 118, 'green', 1.6) for x in (-92, -46, 0, 46, 92)]; [turn(B(x - 46, x + 46, -64, 74, 124, 130, 'dark', 1.6), 'X', -.11, (0, 0, 125)) for x in (-48, 48)]; [cyl(x - 4, x + 4, 9, 9, 'black', .6, y, axis='x', vs=12) for x in (-80, 80) for y in (-46, 46)]
@P
def bench(): [B(-80, 80, -20 + 14 * k, -8 + 14 * k, 44, 48, 'pine', .8) for k in range(3)]; [turn(B(-80, 80, -25, -22, 58 + 15 * k, 70 + 15 * k, 'pine', .8), 'X', -.15, (0, -24, 50)) for k in range(2)]; [(B(x - 3, x + 3, -26, 22, 40, 45, 'dark', .8), B(x - 3, x + 3, 14, 20, 0, 42, 'dark', .8), B(x - 3, x + 3, -28, -22, 0, 88, 'dark', .8), B(x - 3, x + 3, -26, 22, 60, 64, 'dark', .8)) for x in (-66, 66)]
@P
def picnic(): [B(-90, 90, -38 + 15.4 * k, -24 + 15.4 * k, 72, 77, 'pine', .8) for k in range(5)]; [B(-90, 90, s * 70 - 13, s * 70 + 13, 42, 47, 'pine', .8) for s in (-1, 1)]; [(rod((x, -66, 2), (x, -14, 73), 4.4, 'oak', 6), rod((x, 66, 2), (x, 14, 73), 4.4, 'oak', 6), B(x - 4, x + 4, -80, 80, 36, 43, 'oak', .8)) for x in (-62, 62)]
@P
def gaspump(): B(-46, 46, -30, 30, 0, 12, 'conc', 2); B(-32, 32, -22, 22, 12, 170, 'red', 4, 2); B(-34, 34, -23, 23, 118, 164, 'white', 3); [B(-26, 26, s * 23 - .8, s * 23 + .8, 124, 158, 'screen', .4) for s in (-1, 1)]; [B(-20, 20, s * 23.4 - .8, s * 23.4 + .8, 132, 150, 'ggreen', .2) for s in (-1, 1)]; B(-36, 36, -25, 25, 168, 184, 'red', 4, 2); [(B(33, 42, y - 5, y + 5, 74, 104, 'black', 1.6), rod((38, y, 76), (44, y, 30), 2, 'black'), rod((44, y, 30), (34, y, 18), 2, 'black')) for y in (-10, 10)]; B(-26, 26, 22, 24, 30, 104, 'white', 1)
@P
def acunit(): B(-50, 50, -40, 40, 0, 74, 'lgrey', 3); [B(-44, 44, 39, 41, 10 + 9 * k, 14 + 9 * k, 'grey', .4) for k in range(7)]; Z(74, 78, 32, 'dark', bev=.8); [turn(B(-28, 28, -4, 4, 77, 80, 'steel', .6), 'Z', a) for a in (0, 1.05, 2.1)]
@P
def fence():  # one 2.5 m white picket panel, centred
    [B(-125 + 17.8 * k + 2, -125 + 17.8 * k + 14, -2, 2, 6, 92, 'white', 1) for k in range(14)]; [turn(B(-125 + 17.8 * k + 3.8, -125 + 17.8 * k + 12.2, -2, 2, 87.8, 96.2, 'white', .6), 'Y', .785, (-125 + 17.8 * k + 8, 0, 92)) for k in range(14)]; [B(-125, 125, -6, -2, z, z + 9, 'white', .8) for z in (24, 66)]
@P
def ranch():  # farm fence
    [B(x - 6, x + 6, -6, 6, 0, 128, 'walnut', 1.4) for x in (-125, 125)]; [turn(B(-128, 128, 4, 8, z, z + 14, 'oak', 1), 'Y', a, (0, 0, z)) for z, a in ((26, .02), (62, -.02), (98, .015))]
@P
def chainfence(): [Z(0, 224, 3.4, 'steel', x, 0) for x in (-125, 125)]; [rod((-125, 0, z), (125, 0, z), 2, 'steel') for z in (8, 218)]; [rod((-125 + 20.8 * k, 0, 8), (-125 + 20.8 * k + 62, 0, 218), .8, 'grey', 3) for k in range(10)]; [rod((-125 + 20.8 * k + 62, 0, 8), (-125 + 20.8 * k, 0, 218), .8, 'grey', 3) for k in range(10)]
@P
def jersey(): prof([(-30, 0), (30, 0), (30, 14), (13, 34), (9, 90), (-9, 90), (-13, 34), (-30, 14)], 240, 'conc', 2); [B(x - 14, x + 14, -31, 31, 2, 8, 'yellow', .6) for x in (-80, 0, 80)]
@P
def cone(): B(-20, 20, -20, 20, 0, 4, 'black', 1.4); lathe([(15, 4), (3.4, 66), (0, 66)], 'orange', vs=14); lathe([(11.4, 25), (8.2, 42)], 'white', vs=14)
@P
def haybale(): cyl(-62, 62, 66, 66, 'hay', 4, axis='x', vs=22); [ring(0, 0, 1, 1, 0, 'hay') for k in ()]; [lathe([(67, 0)], 'x') for k in ()]; [cyl(x - 2, x + 2, 67.4, 66, 'cream', .4, axis='x', vs=22) for x in (-34, 0, 34)]; [cyl(s * 62 - 1, s * 62 + 1, r, 66, m, .3, axis='x', vs=20) for s in (-1, 1) for r, m in ((48, 'pine'), (34, 'hay'), (18, 'pine'))]
@P
def haysquare(): B(-60, 60, -34, 34, 0, 56, 'hay', 5, 2); [B(x - 1.6, x + 1.6, -35, 35, -.4, 57, 'rust', .5) for x in (-26, 26)]
@P
def trough(): [B(-90, 90, s * 26 - 3, s * 26 + 3, 12, 54, 'oak', 1.2) for s in (-1, 1)]; [B(s * 88 - 3, s * 88 + 3, -28, 28, 12, 54, 'oak', 1.2) for s in (-1, 1)]; B(-86, 86, -24, 24, 14, 44, 'sky', .5); [B(x - 6, x + 6, -30, 30, 0, 14, 'walnut', 1) for x in (-66, 66)]
@P
def tent():
    c = ('orange', 'teal'); [sheet([[(x, y, z) for x in (-120, 0, 120)] for y, z in ys], 'a1') for ys in (((-115, 0), (-70, 86), (0, 158)), ((115, 0), (70, 86), (0, 158)))]; rod((-126, 0, 158), (126, 0, 158), 2.4, 'pine'); [(rod((x, -118, 0), (x, 0, 160), 2.6, 'pine'), rod((x, 118, 0), (x, 0, 160), 2.6, 'pine')) for x in (-122, 122)]; B(-116, 116, -108, 108, 0, 3, 'dgreen', .6); sheet([[(-119, -112, 2), (-119, -40, 2)], [(-119, -2, 154), (-119, -1, 154)]], 'cream'); B(-60, 60, -30, 20, 3, 14, 'blue', 4, 2)
@P
def campfire(): [turn(lathe([(0, 0), (9, 0), (11, 6), (7, 13), (0, 14)], 'stone', 44 * math.cos(a), 44 * math.sin(a), 7), 'Z', a * 0) for a in [k * math.pi / 5 for k in range(10)]]; [rod((math.cos(a) * 30, math.sin(a) * 30, 3), (-math.cos(a) * 6, -math.sin(a) * 6, 24), 5, 'walnut', 7) for a in (0, 1.25, 2.5, 3.8, 5)]; lathe([(0, 2), (18, 3), (13, 18), (5, 38), (0, 46)], 'ggold', vs=7); lathe([(0, 2), (10, 3), (7, 26), (0, 54)], 'gwarm', 5, 4, 6)
@P
def grill(): lathe([(0, 62), (14, 63), (30, 76), (33, 90), (0, 90)], 'red', vs=18); lathe([(34, 91), (31, 104), (16, 116), (0, 119)], 'red', vs=18); Z(118, 124, 3, 'black'); [rod((math.cos(a) * 16, math.sin(a) * 16, 66), (math.cos(a) * 32, math.sin(a) * 32, 0), 2, 'steel') for a in (.5, 2.6, 4.7)]
@P
def umbrella(): Z(0, 5, 26, 'conc', bev=1.2); Z(5, 250, 3, 'white'); [sheet([[(0, 0, 262), (0, 0, 262)], [(math.cos(a) * 75, math.sin(a) * 75, 246), (math.cos(b) * 75, math.sin(b) * 75, 246)], [(math.cos(a) * 150, math.sin(a) * 150, 208), (math.cos(b) * 150, math.sin(b) * 150, 208)]], ('red', 'white')[k % 2]) for k, a, b in [(k, k * math.pi / 4, (k + 1) * math.pi / 4) for k in range(8)]]
@P
def lounger(): [B(-32, 32, -92 + 15 * k, -80 + 15 * k, 30, 34, 'white', .8) for k in range(8)]; turn(B(-32, 32, 26, 96, 30, 35, 'white', 1), 'X', .7, (0, 26, 32)); [B(x - 2.6, x + 2.6, y - 2.6, y + 2.6, 0, 31, 'lgrey', .6) for x in (-28, 28) for y in (-84, 22)]; B(-28, 28, -88, 24, 33.6, 38, 'sky', 2)
@P
def tires(): [lathe([(17, 20 * k + 1), (30, 20 * k), (33, 20 * k + 5), (33, 20 * k + 14), (30, 20 * k + 19), (17, 20 * k + 18)], 'rubber', math.sin(k * 2) * 3, math.cos(k * 3) * 3, 16) for k in range(3)]
@P
def generator(): B(-85, 85, -48, 48, 10, 130, 'yellow', 4, 2); B(-90, 90, -52, 52, 0, 12, 'dark', 2); [B(-70, -10, 47, 50, 36 + 12 * k, 42 + 12 * k, 'black', .5) for k in range(6)]; B(14, 66, 47, 50, 62, 108, 'grey', 1.4); [cyl(49, 53, 4, 92, c, .4, x, vs=10) for x, c in ((26, 'gred'), (40, 'ggreen'), (54, 'gwarm'))]; Z(128, 176, 7, 'steel', -50, -20, .6); Z(176, 180, 9, 'dark', -50, -20, .6)
@P
def container():  # 6 x 2.5 x 2.6 m
    B(-122, 122, -300, 300, 6, 254, 'a1', 1.4); [B(s * 122 - 3, s * 122 + 3, -284 + 34 * k, -266 + 34 * k, 18, 244, 'a1', 1.2) for s in (-1, 1) for k in range(17)]; [B(x - 9, x + 9, y - 9, y + 9, 0, 260, 'a2', 1.6) for x in (-117, 117) for y in (-295, 295)]; [B(-124, 124, y - 5, y + 5, z, z + 14, 'a2', 1.2) for y in (-298, 298) for z in (0, 246)]; [B(s * 121 - 5, s * 121 + 5, -300, 300, z, z + 14, 'a2', 1.2) for s in (-1, 1) for z in (0, 246)]; [rod((x, 303, 14), (x, 303, 248), 2.4, 'steel') for x in (-84, -36, 36, 84)]; B(-3, 3, 299, 302, 14, 246, 'black', .5)
@P
def boat(): 
    st = [(-200, 62, 20), (-120, 88, 8), (0, 92, 4), (110, 74, 6), (180, 36, 22), (222, 3, 44)]; bm = bmesh.new(); L = []
    for y, w, z in st: L.append([bm.verts.new(p) for p in ((-w, y, 78 + max(0, y) * .06), (-w * .72, y, (z + 78) * .42), (0, y, z), (w * .72, y, (z + 78) * .42), (w, y, 78 + max(0, y) * .06))])
    for a, b in zip(L, L[1:]):
        for k in range(4): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    bm.faces.new(L[0][::-1]); o = obj('hull', bm); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 5; sel(o); bpy.ops.object.modifier_apply(modifier='s'); fin(o, 'a1', .8); B(-70, 70, -196, 120, 26, 31, 'pine', .6); [B(-74, 74, y - 16, y + 16, 50, 56, 'oak', 1.2) for y in (-110, 0, 84)]; B(-16, 16, -228, -198, 40, 108, 'dark', 4, 2); B(-6, 6, -222, -210, -10, 44, 'dark', 1.4)
@P
def dockpost(): Z(-300, 70, 15, 'walnut', bev=1.6, vs=10); [Z(z, z + 5, 16.6, 'cream', vs=10) for z in (38, 48)]
@P
def buoy(): lathe([(0, -30), (40, -26), (44, 0), (40, 16), (12, 24), (8, 90), (0, 92)], 'red', vs=16); Z(90, 104, 8, 'gwarm')
@P
def antenna(): [rod((math.cos(a) * 60, math.sin(a) * 60, 0), (math.cos(a) * 12, math.sin(a) * 12, 620), 3.4, 'red' if 0 else 'white') for a in (0, 2.09, 4.19)]; [[rod((math.cos(a) * (60 - .077 * z), math.sin(a) * (60 - .077 * z), z), (math.cos(a + 2.09) * (60 - .077 * (z + 70)), math.sin(a + 2.09) * (60 - .077 * (z + 70)), z + 70), 2, 'red') for a in (0, 2.09, 4.19)] for z in range(0, 600, 70)]; Z(620, 760, 3, 'white'); Z(758, 772, 8, 'gred'); [turn(lathe([(0, 0), (30, 8), (46, 22), (44, 22), (28, 11), (0, 3)], 'white', 0, 0, 16), 'X', 1.2 if k else -1.2).data.transform(Matrix.Translation((.3 * (1 if k else -1), .3, 4.6 + k * .8))) for k in range(2)]
@P
def solar(): turn(B(-100, 100, -60, 60, 90, 95, 'lgrey', 1), 'X', .5, (0, 0, 92)); turn(B(-96, 96, -56, 56, 94, 96.4, 'glass', .3), 'X', .5, (0, 0, 92)); [turn(B(-96, 96, y - .8, y + .8, 95, 97, 'lgrey', .1), 'X', .5, (0, 0, 92)) for y in (-28, 0, 28)]; Z(0, 92, 6, 'grey')
@P
def bigsign():  # billboard frame 6 x 3 m, face plain (painted in game)
    [B(x - 9, x + 9, -8, 8, 0, 340, 'dark', 1.6) for x in (-200, 200)]; B(-310, 310, -10, 10, 320, 640, 'grey', 2); B(-318, 318, -14, 14, 314, 326, 'dark', 1.6); B(-318, 318, -14, 14, 634, 646, 'dark', 1.6); [B(s * 314 - 6, s * 314 + 6, -14, 14, 314, 646, 'dark', 1.6) for s in (-1, 1)]; B(-300, 300, 10, 30, 306, 312, 'dark', .8); [rod((x, 30, 310), (x, 60, 330), 1.6, 'dark') for x in (-180, 0, 180)]; [B(x - 16, x + 16, 52, 66, 326, 336, 'gwarm', 1) for x in (-180, 0, 180)]
@P
def workbench(): B(-90, 90, -36, 36, 82, 90, 'pine', 1.6); [B(x - 6, x + 6, y - 6, y + 6, 0, 83, 'oak', 1) for x in (-80, 80) for y in (-28, 28)]; B(-84, 84, -30, 30, 26, 31, 'pine', .8); B(-90, 90, -38, -34, 90, 170, 'oak', 1); [B(-70 + 26 * k, -58 + 26 * k, -34, -30, 110 + 8 * (k % 2), 150, ('red', 'steel', 'yellow', 'steel', 'blue', 'steel')[k], 1) for k in range(6)]; B(20, 60, -14, 14, 90, 108, 'red', 2); B(-60, -30, -10, 16, 90, 104, 'steel', 1.4)
@P
def locker(): [(B(x - 19, x + 19, -24, 22, 4, 190, 'a1', 1.4), B(x - 17, x + 17, 21, 24, 8, 186, 'a1', 1.2), [B(x - 9, x + 9, 23.4, 25, 150 + 8 * k, 153 + 8 * k, 'black', .3) for k in range(3)], B(x + 10, x + 13, 23, 27, 90, 106, 'chrome', .6)) for x in (-40, 0, 40)]
@P
def arcade(): prof([(-36, 0), (34, 0), (34, 82), (44, 90), (40, 98), (12, 112), (4, 156), (26, 166), (26, 188), (-36, 188)], 74, 'a1', 1.6); prof([(33, 98), (13, 109), (6, 152), (4, 150)], 62, 'gcyan', .1); [B(-30 + 0, 30, 25, 27.4, 169, 185, 'ggold', .3) for k in range(1)]; [cyl(94, 101, 3, 33, c, .3, x, axis='z', vs=8) for x, c in ((-18, 'red'), (4, 'yellow'), (14, 'blue'))]; B(-20, 20, 33.4, 35, 20, 60, 'yellow', .4)
@P
def counterlong(): B(-100, 100, -32, 28, 0, 100, 'a1', 2); B(-104, 104, -36, 36, 100, 108, 'white', 2); B(-100, 100, 27.6, 30, 12, 30, 'yellow', .6); B(40, 78, -14, 16, 108, 124, 'dark', 1.6); turn(B(44, 74, -12, -8, 122, 148, 'dark', 1.2), 'X', .2, (0, -10, 124)); B(47, 71, -9, -7, 126, 144, 'gcyan', .2)
@P
def bunk(): [(B(-52, 52, -104, 104, z, z + 8, 'oak', 1.4), B(-48, 48, -100, 100, z + 8, z + 24, 'cloth', 4, 2), B(-49, 49, -40, 101, z + 12, z + 27, 'a1', 4, 2), B(-34, 34, -94, -62, z + 22, z + 34, 'white', 5, 2)) for z in (28, 128)]; [B(x - 5, x + 5, y - 5, y + 5, 0, 186, 'oak', 1.4) for x in (-50, 50) for y in (-104, 104)]; [B(50, 56, 40 + 0, 44 + 0, 10, 180, 'pine', .8)]; [B(50, 56, 70, 74, 10, 180, 'pine', .8)]; [B(51, 55, 42, 72, 30 + 28 * k, 34 + 28 * k, 'pine', .6) for k in range(5)]; B(-52, 52, 98, 104, 160, 170, 'oak', 1)
@P
def fireplace(): B(-90, 90, -40, 20, 0, 130, 'stone', 3); B(-55, 55, 10, 21, 10, 84, 'black', 1); B(-104, 104, -44, 34, 128, 140, 'oak', 2.4); B(-70, 70, 18, 44, 0, 10, 'stone', 2); [rod((-30, 16, 18 + 8 * k), (30, 20, 18 + 8 * k), 6, 'walnut') for k in range(2)]; lathe([(0, 22), (22, 24), (12, 44), (0, 66)], 'ggold', 0, 18, 8); B(-60, 60, -40, 6, 130, 380, 'stone', 3); [B(-88 + 36 * i, -56 + 36 * i, 19, 22, 90 + 0, 124, 'conc', 1.4) for i in range(5)]
@P
def piano(): B(-74, 74, -30, 22, 0, 128, 'black', 2); B(-74, 74, 20, 48, 66, 74, 'black', 1.4); B(-66, 66, 24, 46, 74, 77, 'white', .4); [B(-62 + 9.4 * k, -58 + 9.4 * k, 24, 37, 76, 79, 'black', .3) for k in range(14)]
@P
def swing(): [(rod((x, -80, 0), (x, 0, 240), 5, 'red'), rod((x, 80, 0), (x, 0, 240), 5, 'red')) for x in (-160, 160)]; rod((-168, 0, 240), (168, 0, 240), 5, 'yellow'); [(rod((x - 20, 0, 238), (x - 20, 0, 56), 1.2, 'steel', 5), rod((x + 20, 0, 238), (x + 20, 0, 56), 1.2, 'steel', 5), B(x - 24, x + 24, -10, 10, 50, 56, 'blue', 1.6)) for x in (-70, 70)]
@P
def slide_(): [rod((x, y, 0), (x, y, 190), 4, 'blue') for x in (-34, 34) for y in (-130, -70)]; B(-36, 36, -132, -66, 146, 152, 'yellow', 1.4); sheet([[(x, y, z + (12 if abs(x) > 28 else 0)) for x in (-32, -28, 28, 32)] for y, z in ((-68, 150), (20, 84), (90, 32), (130, 20), (160, 18))], 'red'); [rod((-34, -130 - 10 * k * 0, 24 + 26 * k), (34, -130, 24 + 26 * k), 2.6, 'yellow') for k in range(5)]
@P
def goal(): [Z(0, 230, 5, 'white', x, 0) for x in (-240, 240)]; rod((-244, 0, 230), (244, 0, 230), 5, 'white', 10); [rod((x, 0, 228), (x, -110, 4), 2, 'lgrey') for x in (-240, 240)]; [rod((x, 0, 226), (x, -110, 4), .7, 'white', 3) for x in range(-216, 230, 36)]; [rod((-240, -110 * (1 - z / 226), z), (240, -110 * (1 - z / 226), z), .7, 'white', 3) for z in range(20, 220, 34)]
@P
def logpile(): [cyl(-120, 120, 19, 19 + 33 * r, 'walnut', 1, axis='x', vs=12, x=-60 + 40 * k + 20 * r) for r in range(3) for k in range(4 - r)]; [cyl(s * 120 - .8, s * 120 + .8, 15, 19 + 33 * r, 'pine', .2, axis='x', vs=12, x=-60 + 40 * k + 20 * r) for s in (-1, 1) for r in range(3) for k in range(4 - r)]
@P
def stump(): lathe([(0, 0), (34, 0), (26, 12), (23, 40), (0, 40)], 'walnut', vs=12, bev=.5); lathe([(0, 40), (20, 40), (20, 41.4), (0, 41.4)], 'pine', vs=12)
@P
def minecart(): prof([(-70, 30), (70, 30), (84, 104), (-84, 104)], 104, 'steel', 3); prof([(-76, 100), (76, 100), (78, 110), (-78, 110)], 92, 'stone', 6); [cyl(x - 4, x + 4, 18, 18, 'dark', 1, axis='x', x=y, vs=14) for x in (-44, 44) for y in (-44, 44)]; [B(s * 53 - 2, s * 53 + 2, -80, 80, 60, 68, 'rust', .8) for s in (-1, 1)]
# ---------- vehicles (cm). wheels are separate: wheel origin at hub
def arch(y, r=46, n=9): return [(y + r - 2 * r * k / n if 0 else y - r * math.cos(math.pi * k / n) * 1, 34 + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
@P
def truck():  # length 480, wheelbase y=-140..150, seats at y~10
    low = [(-236, 44)] + arch(-140) + arch(150) + [(236, 44), (240, 62), (238, 96), (226, 104), (96, 112), (-236, 112), (-240, 100)]
    prof(low, 196, 'a1', 3.4, seg=2, taper=lambda y, z: 1 - .05 * max(0, (abs(y) - 180) / 60)); prof([(98, 106), (226, 99), (222, 110), (170, 120), (98, 124)], 176, 'a1', 4, seg=2); prof([(120, 118), (200, 112), (196, 119), (124, 125)], 60, 'a2', 2)
    B(-90, 90, -232, -62, 58, 64, 'dark', 1); [B(s * 91 - 5, s * 91 + 5, -236, -56, 60, 118, 'a1', 2) for s in (-1, 1)]; B(-94, 94, -240, -230, 56, 118, 'a1', 2)
    # cabin: open windows, pillars and roof
    for s in (-1, 1): prof([(98, 108), (106, 118), (56, 186), (46, 186)], 9, 'a1', 1.4, x=s * 86); prof([(-62, 108), (-50, 108), (-46, 188), (-58, 188)], 10, 'a1', 1.4, x=s * 86); B(s * 94 - 4, s * 94 + 4, -50, 92, 64, 114, 'a1', 2.4); B(s * 98 - 1.4, s * 98 + 1.4, -40, -22, 98, 103, 'chrome', .8); prof([(66, 112), (80, 112), (80, 132), (66, 132)], 22, 'dark', 2, x=s * 108)
    prof([(-62, 182), (58, 182), (50, 192), (-20, 197), (-58, 194)], 176, 'a1', 3.4, seg=2); [B(x - 11, x + 11, 34, 46, 192, 202, 'gwarm', 2) for x in (-52, -17, 17, 52)]; B(-70, 70, 28, 38, 192, 198, 'dark', 1); prof([(99, 116), (103, 120), (58, 182), (54, 182)], 160, 'glass', .6) if 0 else None; B(-80, 80, -62, -54, 64, 126, 'a2', 2); B(-78, 78, -61, -57, 126, 184, 'glass', .6)
    B(-84, 84, -52, 96, 42, 58, 'dark', 1); prof([(66, 58), (98, 58), (98, 122), (84, 122), (62, 106)], 164, 'dark', 3); [(B(x - 30, x + 30, -34, 22, 58, 78, 'poly', 5, 2), prof([(-46, 66), (-26, 66), (-34, 138), (-50, 138)], 58, 'poly', 4, x=x), B(x - 16, x + 16, -52, -38, 138, 156, 'poly', 4)) for x in (-42, 42)]
    B(-60, 60, 232, 244, 74, 96, 'black', 2); [B(-56, 56, 243, 246, 77 + 6 * k, 80 + 6 * k, 'chrome', .5) for k in range(3)]; [B(s * 78 - 15, s * 78 + 15, 230, 242, 76, 96, 'gwarm', 3) for s in (-1, 1)]; [B(s * 84 - 10, s * 84 + 10, -243, -236, 80, 104, 'gred', 1.6) for s in (-1, 1)]; prof([(228, 40), (254, 44), (256, 66), (228, 70)], 190, 'dark', 3); prof([(-228, 42), (-252, 46), (-252, 62), (-228, 66)], 188, 'chrome', 2.4); B(-24, 24, -243, -239, 72, 86, 'white', .8); [B(s * 100 - 7, s * 100 + 7, -80, 90, 36, 43, 'chrome', 1.6) for s in (-1, 1)]
    ring(0, 3.4, 17, 2.4, 0, 'black').data.transform(Matrix.Translation((-.42, .56, 1.16)) @ Matrix.Rotation(-.5, 4, 'X')); rod((-42, 60, 114), (-42, 84, 104), 2, 'black'); return dict(fore=(0, 0), seat=(-8, 78))
@P
def wheel(): 
    cyl(-13, 13, 41, 0, 'rubber', 4, axis='x', vs=22); cyl(-14, 14, 25, 0, 'chrome', 1.4, axis='x', vs=18); [turn(B(s * 14 - 1.6, s * 14 + 1.6, -5, 5, -22, 22, 'dark', 1), 'X', a, (0, 0, 0)) for s in (-1, 1) for a in (0, 1.047, 2.094)]; [cyl(s * 15 - 2, s * 15 + 2, 7, 0, 'a1', .8, axis='x', vs=10) for s in (-1, 1)]; [turn(B(-13.4, 13.4, -3, 3, 38, 43, 'black', 1), 'X', k * math.pi / 9, (0, 0, 0)) for k in range(18)]
def carbody(top, w=184, hood=None):
    low = [(-222, 40)] + arch(-136, 40) + arch(138, 40) + [(222, 40), (228, 60), (222, 84), (130, 98), (-206, 100), (-226, 88), (-228, 58)]; prof(low, w, 'a1', 5, seg=2, taper=lambda y, z: 1 - .06 * max(0, (abs(y) - 160) / 60) - .03 * max(0, (60 - z) / 60)); prof(top, w - 24, 'glass', 4, seg=2, taper=lambda y, z: 1 - .16 * max(0, (z - 96) / 50)); yy = [p for p in top if p[1] > 130]; a, b = min(p[0] for p in yy), max(p[0] for p in yy); B(-(w - 58) / 2, (w - 58) / 2, a - 2, b + 2, 141, 147.5, 'a1', 3, 2)
    [B(s * 62 - 17, s * 62 + 17, 214, 227, 66, 80, 'gwarm', 3) for s in (-1, 1)]; [B(s * 64 - 16, s * 64 + 16, -230, -220, 70, 82, 'gred', 2.4) for s in (-1, 1)]; B(-40, 40, 222, 229, 54, 70, 'black', 2); prof([(214, 34), (234, 38), (234, 54), (214, 56)], w - 4, 'a2', 3); prof([(-214, 34), (-234, 38), (-234, 54), (-214, 56)], w - 4, 'a2', 3); [B(s * (w / 2) - 1, s * (w / 2) + 1, y, y + 16, 82, 86, 'chrome', .6) for s in (-1, 1) for y in (-54, 30)]; [prof([(62, 96), (74, 96), (74, 110), (62, 110)], 18, 'a1', 2, x=s * (w / 2 + 6)) for s in (-1, 1)]; [cyl(s * (w / 2 - 12) - 11, s * (w / 2 - 12) + 11, 35, 35, 'rubber', 3, axis='x', x=y, vs=18) for s in (-1, 1) for y in (-136, 138)]; [cyl(s * (w / 2 - 12) - 12, s * (w / 2 - 12) + 12, 21, 35, 'chrome', 1.2, axis='x', x=y, vs=14) for s in (-1, 1) for y in (-136, 138)]
@P
def sedan(): carbody([(-176, 94), (120, 94), (56, 142), (-104, 144)])
@P
def hatch(): carbody([(-214, 94), (122, 94), (60, 144), (-176, 146)])
@P
def van(): 
    low = [(-240, 40)] + arch(-150, 42) + arch(150, 42) + [(232, 40), (238, 62), (232, 100), (188, 112), (138, 188), (120, 204), (-232, 206), (-242, 190), (-244, 60)]; prof(low, 196, 'a1', 6, seg=2, taper=lambda y, z: 1 - .06 * max(0, (z - 110) / 90)); prof([(190, 114), (140, 186), (134, 184), (180, 112)], 168, 'glass', 1); prof([(195, 114), (144, 188), (140, 186), (188, 114)], 160, 'glass', 1); [prof([(60, 116), (168, 116), (128, 176), (60, 176)], 3, 'glass', 1, x=s * 95) for s in (-1, 1)]; [B(s * 98 - 1, s * 98 + 1, -232, 230, 74, 96, 'a2', .8) for s in (-1, 1)]; [B(s * 74 - 15, s * 74 + 15, 228, 238, 70, 90, 'gwarm', 3) for s in (-1, 1)]; [B(s * 86 - 8, s * 86 + 8, -246, -238, 80, 116, 'gred', 2) for s in (-1, 1)]; B(-50, 50, 232, 240, 62, 84, 'black', 2); prof([(226, 32), (248, 38), (248, 56), (226, 60)], 190, 'dark', 3); prof([(-232, 34), (-252, 38), (-252, 56), (-232, 60)], 190, 'dark', 3); B(-78, 78, -245, -242, 126, 184, 'glass', 1); [cyl(s * 86 - 11, s * 86 + 11, 37, 37, 'rubber', 3, axis='x', x=y, vs=18) for s in (-1, 1) for y in (-150, 150)]; [cyl(s * 86 - 12, s * 86 + 12, 22, 37, 'chrome', 1.2, axis='x', x=y, vs=14) for s in (-1, 1) for y in (-150, 150)]
# ---------- battle bus: body floor at 0, length 900 along y
@P
def bus():
    prof([(-420, 20), (300, 20), (300, 60), (430, 66), (440, 90), (436, 150), (330, 172), (316, 268), (290, 292), (-400, 296), (-428, 270), (-432, 60)], 270, 'blue', 9, seg=3); [B(s * 136 - 2, s * 136 + 2, -424, 300, z0, z1, m, 1.4) for s in (-1, 1) for z0, z1, m in ((92, 104, 'yellow'), (118, 124, 'white'), (60, 66, 'white'))]
    for s in (-1, 1): [(B(s * 135 - 3, s * 135 + 3, -392 + 96 * k, -312 + 96 * k, 150, 236, 'chrome', 3), B(s * 137 - 2.6, s * 137 + 2.6, -386 + 96 * k, -318 + 96 * k, 156, 230, 'glass', 2)) for k in range(7)]
    prof([(332, 176), (320, 262), (314, 260), (324, 174)], 226, 'glass', 2); prof([(334, 178), (322, 264), (318, 262), (328, 176)], 210, 'glass', 2); B(-90, 90, 432, 446, 86, 138, 'chrome', 4); [B(-84, 84, 445, 449, 92 + 9 * k, 97 + 9 * k, 'dark', 1) for k in range(5)]; [cyl(436, 448, 17, 112, 'gwarm', 2, s * 112, vs=16) for s in (-1, 1)]; prof([(424, 40), (460, 46), (460, 76), (424, 80)], 280, 'chrome', 5); [B(x - 14, x + 14, 292, 308, 278, 294, 'gwarm', 2) for x in (-90, -45, 0, 45, 90)]
    prof([(300, 292), (300, 336), (292, 336), (292, 292)], 200, 'yellow', 2); B(-120, 120, -400, 280, 294, 302, 'grey', 2); [[Z(300, 352, 3, 'yellow', x, -390 + 95 * k) for k in range(8)] for x in (-118, 118)]; [rod((x, -392, z), (x, 280, z), 3, 'yellow') for x in (-118, 118) for z in (328, 352)]; [rod((-118, y, z), (118, y, z), 3, 'yellow') for y in (-390,) for z in (328, 352)]
    [(cyl(s * 118 - 18, s * 118 + 18, 50, 26, 'rubber', 5, axis='x', x=y, vs=22), cyl(s * 119 - 19, s * 119 + 19, 28, 26, 'chrome', 2, axis='x', x=y, vs=16)) for s in (-1, 1) for y in (-270, 350)]; [prof([(y - 64, 20), (y + 64, 20), (y + 58, 58), (y + 34, 84), (y - 34, 84), (y - 58, 58)], 284, 'navy', 4) for y in (-270, 350)]; B(-60, 60, -440, -430, 60, 230, 'yellow', 4); B(-44, 44, -444, -436, 150, 220, 'glass', 2); [cyl(-470, -428, 16, 40, 'chrome', 2, x, vs=14) for x in (-90, 90)]; [cyl(-472, -466, 13, 40, 'gblue', .5, x, vs=14) for x in (-90, 90)]
    [B(s * 145 - 9, s * 145 + 9, 300, 316, 180, 226, 'dark', 3) for s in (-1, 1)]; B(-70, 70, -120, 120, 300, 318, 'dark', 3); [Z(318, 400, 14, 'chrome', x, y, 2) for x in (-40, 40) for y in (-70, 70)]; [lathe([(9, 398), (20, 404), (14, 440), (0, 490)], 'ggold', x, y, 8) for x in (-40, 40) for y in (-70, 70)]
@P
def busballoon():  # origin at bus roof centre
    r = [(70, 330), (110, 400), (230, 560), (350, 760), (412, 980), (400, 1180), (320, 1340), (190, 1440), (0, 1480)]; n = 24
    for k in range(3):
        bm = bmesh.new(); L = [[bm.verts.new((math.cos(a) * rr, math.sin(a) * rr * 1.18, z)) for a in [2 * math.pi * (j / n) for j in range(n)]] for rr, z in r]
        for a, b in zip(L, L[1:]):
            for j in range(n):
                if (0, 1, 0, 2)[(j // 2) % 4] == k: bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.5); fin(obj('b', bm), ('sky', 'white', 'yellow')[k], 0)
    ring(0, 1, 1, 1, 0, 'black') if 0 else None; lathe([(74, 322), (78, 330), (78, 344), (72, 350)], 'navy', vs=24); [rod((x * 116, y * 270, 40), (x * 150, y * 190, 500), 3, 'black', 5) for x in (-1, 1) for y in (-1, 1)]; [rod((x * 116, y * 90, 40), (x * 180, y * 70, 540), 3, 'black', 5) for x in (-1, 1) for y in (-1, 1)]
# ---------- glider: hands at origin, wing above
@P
def glider():
    W = [(-1.0, 0), (-.82, .1), (-.55, .2), (-.28, .27), (0, .3), (.28, .27), (.55, .2), (.82, .1), (1.0, 0)]
    for i in range(8):
        a, b = W[i], W[i + 1]; m = 'a1' if i in (1, 3, 4, 6) else 'a2'
        rows = [[(p[0] * 190, 92 - abs(p[0]) ** 1.4 * 74 - t * (150 - abs(p[0]) * 78), 78 + p[1] * 150 + math.sin(t * math.pi * .8) * 16 - t * 14) for p in (a, b)] for t in (0, .25, .5, .75, 1)]; sheet(rows, m)
    for s in (-1, 1): rod((0, 92, 122), (s * 188, 20, 78), 2.6, 'chrome'); rod((s * 34, 0, 0), (s * 60, 10, 112), 2.2, 'dark'); rod((s * 34, 0, 0), (0, 70, 118), 1.8, 'dark'); rod((s * 34, 0, 0), (0, -52, 112), 1.8, 'dark')
    rod((-44, 0, 0), (44, 0, 0), 2.6, 'yellow', 10); rod((0, 94, 122), (0, -62, 108), 3, 'chrome'); [cyl(x - 11, x + 11, 3.6, 0, 'rubber', .5, axis='x', vs=10) for x in (-30, 30)]
@P
def rocketshot(): cyl(-34, 10, 6, 0, 'olive', .8, vs=14); cyl(10, 40, 6, 0, 'red', 0, r2=.6, vs=14); [turn(B(-1, 1, -36, -18, 5, 17, 'dark', .4), 'Y', a, (0, 0, 0)) for a in (0, 1.57, 3.14, 4.71)]; cyl(-37, -34, 5, 0, 'gwarm', .2, vs=12)
@P
def shell(): cyl(-3, 3, 1.1, 0, 'brass', .15, vs=8)
@P
def blueprint(): B(-24, 24, -2, 2, -16, 16, 'blue', 1); B(-20, 20, 1.6, 2.6, -12, 12, 'gcyan', .3)
def lod(o, r):
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r; m.use_collapse_triangulate = True; bpy.context.view_layer.update()
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; out = a[0] if a else 'props'; part = a[1:] or list(D); reset(); K = Pack(); obs = []
    for n in part:
        ex = D[n](); G.PARTS[:] = [p for p in G.PARTS if p and len(p.data.polygons)]; o = finish(n); x = {k: [round(v[0] * -.01, 4), round(v[1] * .01, 4)] for k, v in (ex or {}).items()} if isinstance(ex, dict) else None; d = K.mesh(n, o, color=True, extra=x); t = d['tris']
        if t > 260: lod(o, max(.12, min(.5, 220 / t if t < 1400 else .16))); K.mesh(n + '~', o, color=True); o.modifiers.clear()
        print('MESH', n, t, K.h['meshes'].get(n + '~', {}).get('tris')); preview_mat(o, None); obs.append(o)
    K.save(ROOT + '/art/out/%s.bin' % out); bpy.ops.wm.save_as_mainfile(filepath=ROOT + '/art/%s.blend' % out)
