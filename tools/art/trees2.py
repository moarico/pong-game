# Step 2 (inside Blender): photographs leaf clusters and whole trees under an even white sky.
import bpy, sys, numpy as np, os, time
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]
def mesh(n, P, U, I, mat):  # three.js axes -> Blender axes
    me = bpy.data.meshes.new(n); I = I.astype(np.int32); P = np.asarray(P, np.float32); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).reshape(-1)); me.loops.add(len(I) * 3); me.loops.foreach_set('vertex_index', I.reshape(-1)); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(len(I), dtype=np.int32) * 3); me.polygons.foreach_set('loop_total', np.full(len(I), 3, np.int32))
    uv = me.uv_layers.new(name='u'); t = np.asarray(U, np.float32)[I.reshape(-1)].copy(); t[:, 1] = 1 - t[:, 1]; uv.data.foreach_set('uv', t.reshape(-1)); me.update(); me.materials.append(mat); o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o); return o
def material(path, leaf):
    m = bpy.data.materials.new('m'); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; N.clear(); im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.abspath(str(path))); df = N.new('ShaderNodeBsdfDiffuse'); o = N.new('ShaderNodeOutputMaterial'); K.new(im.outputs[0], df.inputs[0])
    if not leaf: K.new(df.outputs[0], o.inputs[0]); return m
    tl = N.new('ShaderNodeBsdfTranslucent'); K.new(im.outputs[0], tl.inputs[0]); mx = N.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .35; K.new(df.outputs[0], mx.inputs[1]); K.new(tl.outputs[0], mx.inputs[2]); tr = N.new('ShaderNodeBsdfTransparent'); m2 = N.new('ShaderNodeMixShader'); mt = N.new('ShaderNodeMath'); mt.operation = 'GREATER_THAN'; mt.inputs[1].default_value = .012; bw = N.new('ShaderNodeRGBToBW'); K.new(im.outputs[0], bw.inputs[0]); K.new(bw.outputs[0], mt.inputs[0])  # the cut-out is black in these pictures
    K.new(mt.outputs[0], m2.inputs[0]); K.new(tr.outputs[0], m2.inputs[1]); K.new(mx.outputs[0], m2.inputs[2]); K.new(m2.outputs[0], o.inputs[0]); return m
for key in sys.argv[sys.argv.index('--') + 2:]:
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 32; s.cycles.use_denoising = False; s.cycles.max_bounces = 4; s.cycles.transparent_max_bounces = 24; s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.render.image_settings.color_mode = 'RGBA'; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.6
    D = np.load(f'{OUT}/{key}.npz', allow_pickle=False); lm = material(D['ltex'], True); cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam; cam.rotation_euler = (1.5708, 0, 0)
    for c in range(4):
        obs = [mesh('l', D[f's{c}_P'], D[f's{c}_U'], D[f's{c}_I'], lm)]
        if f'w{c}_P' in D and len(D[f'w{c}_I']): obs.append(mesh('w', D[f'w{c}_P'], D[f'w{c}_U'], D[f'w{c}_I'], material(D['wtex'], False)))
        cd.ortho_scale = float(D['size'][c]) * 2.04; cam.location = (0, -20, 0); s.render.resolution_x = s.render.resolution_y = 512; s.render.filepath = f'{OUT}/{key}_c{c}.png'; bpy.ops.render.render(write_still=True)
        for o in obs: bpy.data.objects.remove(o)
    mesh('a', D['a_P'], D['a_U'], D['a_I'], lm)
    for k in range(int(D['nk'])): mesh('t', D[f'k{k}_P'], D[f'k{k}_U'], D[f'k{k}_I'], material(D[f'k{k}_tex'], False))
    P = D['a_P']; hi = float(P[:, 1].max()); r = float(np.abs(P[:, [0, 2]]).max()); sz = max(hi + .1, 2 * r) * 1.01; cd.ortho_scale = sz; cam.location = (0, -60, sz / 2 - .05); cd.clip_end = 200; s.cycles.samples = 24; s.render.resolution_x = s.render.resolution_y = 768; s.render.filepath = f'{OUT}/{key}_far.png'; bpy.ops.render.render(write_still=True); open(f'{OUT}/{key}_far.txt', 'w').write(str(sz)); print('OKK', key, round(time.time() - t0, 1), 's')
