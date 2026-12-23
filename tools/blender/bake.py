# Runs inside table.py (mode "game"). Light is calculated here once; the game only shows the result:
#   light on the table top, court and hall floor -> small pictures;  stands -> a few thousand triangles with baked colours;  racket -> bevelled model with a small wood texture.
import numpy as np, json, os
S.render.engine = 'CYCLES'; S.cycles.use_denoising = False; S.cycles.max_bounces = 5; os.makedirs(OUT, exist_ok=True); info = {}
grp = lambda *g: [o for o in bpy.data.objects if o.get('g') in g]
def only(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = active or objs[0]
for o in grp('racket', 'ball'): o.hide_render = True
def light(name, size, z, at, res, spp):
    """Irradiance arriving at a horizontal rectangle, as a float picture (rows from the near side)."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(*at, z)); o = bpy.context.object; o.scale = (size[0], size[1], 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.8, .8, .8, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; im = bpy.data.images.new(name, *res, float_buffer=True, is_data=True); t = n.nodes.new('ShaderNodeTexImage'); t.image = im; n.nodes.active = t; o.data.materials.append(m)
    S.cycles.samples = spp; only([o]); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4); a = np.empty(res[0] * res[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(res[1], res[0], 4)[..., :3].copy(); bpy.data.objects.remove(o); k = np.array([1, 4, 6, 4, 1.]) / 16
    for _ in range(3):                                   # the light is smooth: a small blur removes the last grain
        for ax in (0, 1): p = np.pad(a, [(2, 2) if i == ax else (0, 0) for i in range(3)], 'edge'); a = sum(k[i] * np.take(p, range(i, i + a.shape[ax]), ax) for i in range(5))
    return a
def grow(a, w, h):
    y, x = np.linspace(0, a.shape[0] - 1, h), np.linspace(0, a.shape[1] - 1, w); y0, x0 = np.floor(y).astype(int), np.floor(x).astype(int); y1, x1 = np.minimum(y0 + 1, a.shape[0] - 1), np.minimum(x0 + 1, a.shape[1] - 1); fy, fx = (y - y0)[:, None, None], (x - x0)[None, :, None]
    return (a[y0][:, x0] * (1 - fx) + a[y0][:, x1] * fx) * (1 - fy) + (a[y1][:, x0] * (1 - fx) + a[y1][:, x1] * fx) * fy
def save(name, a):
    k = float(np.percentile(a, 99.8)); info[name] = round(k, 4); a = np.clip(a / k, 0, 1); a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); h, w = a.shape[:2]; a = np.clip(a + (np.random.rand(h, w, 1) - .5) / 255, 0, 1)
    im = bpy.data.images.new(name + 'o', w, h); im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1))], 2).astype(np.float32).ravel()); im.filepath_raw = f'{OUT}/{name}.webp'; im.file_format = 'WEBP'; im.save(quality=88)
def lines(h, w, size, bars, base, col):
    y, x = (np.arange(h) + .5) / h * size[1] - size[1] / 2, (np.arange(w) + .5) / w * size[0] - size[0] / 2; m = np.zeros((h, w)); px, py = size[0] / w, size[1] / h
    for cx, cy, sx, sy in bars: m = np.maximum(m, np.clip((sx / 2 - abs(x - cx)) / px + .5, 0, 1)[None, :] * np.clip((sy / 2 - abs(y - cy)) / py + .5, 0, 1)[:, None])
    return np.array(base)[None, None] * (1 - m[..., None]) + np.array(col)[None, None] * m[..., None]
for o in grp('top'): o.hide_render = False
W2, L2 = W / 2, L / 2; T = light('top', (W, L), H + .002, (0, 0), (96, 176), SPP); save('table', grow(T, 1024, 1840) * lines(1840, 1024, (W, L), [(-W2 + .01, 0, .02, L), (W2 - .01, 0, .02, L), (0, -L2 + .01, W, .02), (0, L2 - .01, W, .02), (0, 0, .0035, L)], (.004, .040, .185), (.78, .79, .78)))
Cc = light('court', (7, 14), .003, (0, 0), (256, 512), SPP); save('court', grow(Cc, 768, 1536) * lines(1536, 768, (7, 14), [(-3.3, 0, .05, 13.6), (3.3, 0, .05, 13.6), (0, -6.8, 6.65, .05), (0, 6.8, 6.65, .05)], (.215, .016, .024), (.74, .74, .73)))
save('hall', light('hall', (24, 24), .001, (0, 2), (192, 192), SPP) * np.array([.016, .019, .028]))
# stands: one mesh, colours from the bake
st = grp('stands')
import bmesh
for o in st:                                             # faces nobody can see (underside, back) are left out
    b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); b.normal_update(); bmesh.ops.delete(b, geom=[q for q in b.faces if q.normal.z < -.5 or q.normal.y > .5], context='FACES'); b.to_mesh(o.data); b.free()
only(st); bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); st = bpy.context.object; st.name = 'stands'; st.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); st.data.color_attributes.active_color_index = 0; S.cycles.samples = 48; only([st]); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'}, target='VERTEX_COLORS')
c = st.data.color_attributes['Color'].data; a = np.empty(len(c) * 4, np.float32); c.foreach_get('color', a); a = a.reshape(-1, 4); f = np.empty(len(st.data.polygons), np.int32); st.data.polygons.foreach_get('loop_start', f); g = np.repeat(np.arange(len(f)), 4); mean = np.stack([np.bincount(g, a[:, i]) / 4 for i in range(3)], 1)[g]; a[:, :3] = .35 * a[:, :3] + .65 * mean; k = float(np.percentile(a[:, :3], 99.5)); info['stands'] = round(k, 4); a[:, :3] = np.clip(a[:, :3] / k, 0, 1); c.foreach_set('color', a.ravel()); st.data.materials.clear(); st.data.materials.append(bpy.data.materials.new('stands'))
only([st]); bpy.ops.export_scene.gltf(filepath=f'{OUT}/stands.glb', use_selection=True, export_apply=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=False, export_texcoords=False, export_materials='NONE')
# racket: apply, unwrap the wooden parts, bake their colour into one small picture
R.location = (0, 0, 0); R.rotation_euler = (0, 0, 0); rk = grp('racket'); [setattr(o, 'hide_render', False) for o in rk]; only(rk); bpy.ops.object.convert(target='MESH'); bpy.context.view_layer.update(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); wd = [o for o in rk if o.data.materials[0].name in ('wood', 'handle')]; im = bpy.data.images.new('racket', 768, 768)
only(wd); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.2, island_margin=.02); bpy.ops.object.mode_set(mode='OBJECT')
for o in wd: n = o.data.materials[0].node_tree; t = n.nodes.new('ShaderNodeTexImage'); t.image = im; n.nodes.active = t
S.cycles.samples = 8; only(wd); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=8); im.filepath_raw = f'{OUT}/racket.webp'; im.file_format = 'WEBP'; im.save(quality=86)
for o in rk:
    q = o.data.materials[0].name.split('.')[0]; q = {'rubber': 'red' if o.location.z > 0 else 'black', 'sponge': 'spongeA' if o.location.z > 0 else 'spongeB'}.get(q, q); o.data.materials.clear(); m = bpy.data.materials.get('x_' + q) or bpy.data.materials.new('x_' + q); o.data.materials.append(m)
by = {}; [by.setdefault('wood' if o.data.materials[0].name in ('x_wood', 'x_handle') else 'rest', []).append(o) for o in rk]
only(rk); bpy.ops.object.join(); o = bpy.context.object; o.name = 'racket'; o.parent = None; bpy.ops.object.shade_auto_smooth(angle=.7); only([o]); bpy.ops.export_scene.gltf(filepath=f'{OUT}/racket.glb', use_selection=True, export_apply=True, export_yup=False)
json.dump(info, open(f'{OUT}/light.json', 'w')); print('BAKED', info)
