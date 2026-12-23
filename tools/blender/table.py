"""Blender only: show table, net, racket, ball and court, all from code. No downloaded models or textures.
   python table.py out.png [samples] [wide|close]        (pip install bpy)
   python table.py ../../assets/real 96 game            bakes the light and writes the small files the game loads (see bake.py)"""
import bpy, math, sys
from mathutils import Vector
OUT, SPP, SHOT = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 64, sys.argv[3] if len(sys.argv) > 3 else 'wide'
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection
W, L, H = 1.525, 2.74, 0.76; GAME = SHOT == 'game'; GROUP = 'top'

def mat(name, color, rough=.5, metal=0, bump=0, scale=400, coat=0, emit=0, grain=None, mottled=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; N, K = n.nodes, n.links; p = N['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .12
    if emit: p.inputs['Emission Color'].default_value = (*color, 1); p.inputs['Emission Strength'].default_value = emit
    if bump or grain or mottled:
        tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); K.new(tc.outputs['Object'], mp.inputs[0]); t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 6; K.new(mp.outputs[0], t.inputs['Vector'])
        if bump: b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .001; K.new(t.outputs[0], b.inputs['Height']); K.new(b.outputs[0], p.inputs['Normal'])
        if grain:
            mp.inputs['Scale'].default_value = grain[1]; r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .68; r.color_ramp.elements[0].color = (*grain[0], 1); r.color_ramp.elements[1].color = (*color, 1); K.new(t.outputs[0], r.inputs[0]); K.new(r.outputs[0], p.inputs['Base Color'])
        if mottled: q = N.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = 2.2; q.inputs['Detail'].default_value = 8; r = N.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = rough - mottled; r.inputs['To Max'].default_value = rough + mottled; K.new(tc.outputs['Object'], q.inputs['Vector']); K.new(q.outputs[0], r.inputs[0]); K.new(r.outputs[0], p.inputs['Roughness'])
    return m
def put(o, m, bevel=0, seg=3, parent=None):
    C.objects.link(o) if o.name not in C.objects else None; o.data.materials.append(m); o['g'] = GROUP
    if bevel and not (GAME and GROUP in ('stands', 'court')): b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    for f in getattr(o.data, 'polygons', []): f.use_smooth = True
    if o.type == 'MESH': o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = True
    if parent: o.parent = parent
    return o
def box(size, at, m, bevel=.004, rot=(0, 0, 0), parent=None):
    x, y, z = (v / 2 for v in size); me = bpy.data.meshes.new('box'); me.from_pydata([(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o = bpy.data.objects.new('box', me); o.location = at; o.rotation_euler = rot; return put(o, m, bevel, parent=parent)
def tube(pts, r, m, parent=None):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    for q, p in zip(s.points, pts): q.co = (*p, 1)
    o = bpy.data.objects.new('tube', c); C.objects.link(o); c.materials.append(m); o.parent = parent; o['g'] = GROUP; return o
def outline(pts, depth, z, m, bevel, parent):
    c = bpy.data.curves.new('blade', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = depth / 2; c.bevel_depth = bevel; c.bevel_resolution = 1 if GAME else 3; c.offset = -bevel; s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
    for q, p in zip(s.points, pts): q.co = (*p, 0, 1)
    o = bpy.data.objects.new('blade', c); o.location = (0, 0, z); C.objects.link(o); c.materials.append(m); o.parent = parent; o['g'] = GROUP; return o

blue = mat('table', (.003, .030, .150), .42, bump=.10, scale=900, mottled=.05); white = mat('line', (.78, .79, .78), .45); steel = mat('steel', (.02, .022, .027), .32, .7); chrome = mat('chrome', (.7, .71, .73), .18, 1); rubber = mat('tyre', (.012, .012, .013), .7); apron = mat('apron', (.004, .013, .045), .35)
for s in (-1, 1):                                                                       # two halves with a real gap, white lines let into the surface, steel frame
    box((W, L / 2 - .003, .025), (0, s * L / 4, H - .0125), blue, .0025); box((W - .05, L / 2 - .05, .05), (0, s * L / 4, H - .05), apron, .006); e = H + .0002
    box((W, .02, .0006), (0, s * (L / 2 - .01), e), white, 0); [box((.02, L / 2 - .003, .0006), (x * (W / 2 - .01), s * L / 4, e), white, 0) for x in (-1, 1)]; box((.003, L / 2 - .003, .0005), (0, s * L / 4, e), white, 0)
    GROUP = 'frame'
    for x in (-.58, .58): box((.045, .045, H - .1), (x, s * 1.02, H / 2 - .04), steel, .008); box((.04, .04, H - .16), (x, s * .30, H / 2 - .01), steel, .008); tube([(x, s * .3, .38), (x, s * .85, H - .09)], .009, chrome); bpy.ops.mesh.primitive_torus_add(location=(x, s * .30, .055), rotation=(0, math.pi / 2, 0), major_radius=.04, minor_radius=.015, major_segments=48); put(bpy.context.object, rubber)
    box((1.16, .035, .035), (0, s * .30, .17), steel, .006); box((1.16, .03, .03), (0, s * 1.02, .22), steel, .006); GROUP = 'top'
# net: every cord is modelled
GROUP = 'net'
cord = mat('cord', (.008, .010, .016), .8); hw, top = W / 2 + .1525, H + .1525; sag = lambda x: -.004 * math.cos(x / hw * math.pi / 2)
for i in range(int(2 * hw / .0125) + 1): x = -hw + i * .0125; tube([(x, 0, H + .003), (x, 0, top - .012 + sag(x))], .00042, cord)
for j in range(12): tube([(-hw + k * hw / 16, 0, H + .006 + j * .0122 + sag(-hw + k * hw / 16) * j / 12) for k in range(33)], .00042, cord)
tape = tube([(-hw + k * hw / 16, 0, top - .0075 + sag(-hw + k * hw / 16)) for k in range(33)], .0075, mat('tape', (.8, .8, .78), .85, bump=.5, scale=700)); tape.scale[1] = .35; GROUP = 'frame'
for s in (-1, 1): box((.018, .022, .185), (s * hw, 0, H + .072), steel, .004); box((.24, .05, .016), (s * (W / 2 + .06), 0, H + .009), steel, .004); box((.09, .05, .018), (s * (W / 2 - .02), 0, H - .085), steel, .004); tube([(s * (W / 2 + .035), 0, H - .15), (s * (W / 2 + .035), 0, H)], .007, chrome); bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=.018, depth=.014, location=(s * (W / 2 + .035), 0, H - .15)); put(bpy.context.object, chrome, .003)
# racket: plywood blade, sponge, pimpled-in rubber, flared handle
GROUP = 'racket'; R = bpy.data.objects.new('racket', None); C.objects.link(R); a, b, cy = .0755, .081, .155; blade = [(a * math.copysign(abs(math.cos(t)) ** .94, math.cos(t)), cy + b * math.sin(t)) for t in [math.radians(-68 + i * 316 / 90) for i in range(0, 91, 2 if GAME else 1)]] + [(-.019, .072), (-.0135, .062), (.0135, .062), (.019, .072)]; face = [p for p in blade if p[1] > .084]
wood = mat('wood', (.50, .29, .13), .42, scale=9, grain=((.24, .11, .04), (28, 1.2, 28)), bump=.12); outline(blade, .0058, 0, wood, .0006, R)
for s, col, sp in ((1, (.30, .003, .006), (.75, .42, .05)), (-1, (.006, .006, .007), (.03, .12, .5))): outline(face, .0020, s * .0040, mat('sponge', sp, .9, bump=.6, scale=2500), .0002, R); outline(face, .0015, s * .0058, mat('rubber', col, .30, coat=.35, bump=.05, scale=1500), .0005, R)
prof = [(-.030, .0150), (-.028, .0172), (-.022, .0176), (0, .0148), (.03, .0134), (.06, .0136), (.080, .0128), (.086, .0100), (.0865, .004)]; me = bpy.data.meshes.new('h'); n = 28 if GAME else 48; me.from_pydata([(r * math.cos(6.2832 * k / n), y, r * .78 * math.sin(6.2832 * k / n)) for y, r in prof for k in range(n)], [], [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)] + [tuple(range(n))]); put(bpy.data.objects.new('handle', me), mat('handle', (.26, .035, .022), .38, coat=.4, scale=9, grain=((.09, .012, .010), (60, 1.0, 60))), parent=R)
for y in (-.016, .050): bpy.ops.mesh.primitive_torus_add(location=(0, y, 0), rotation=(math.pi / 2, 0, 0), major_radius=.0152 if y < 0 else .0135, minor_radius=.0007, major_segments=28 if GAME else 64, minor_segments=5 if GAME else 12); o = bpy.context.object; o.scale[1] = .78; put(o, mat('ring', (.75, .55, .25), .3, .6), parent=R)
R.location = (.17, -1.02, H + .0078); R.rotation_euler = (0, 0, math.radians(38))
GROUP = 'ball'; bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=.02, location=(-.02, -.93, H + .0202)); ball = put(bpy.context.object, mat('ball', (.86, .84, .78), .42, bump=.12, scale=1800)); ball.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = .35; ball.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value = (.01, .008, .005)
# hall: sprung court floor with lines, dark surround, LED boards, stands disappearing in the dark, light rig
GROUP = 'court'; box((7, 14, .01), (0, 0, -.005), mat('court', (.20, .010, .014), .50, bump=.35, scale=260, mottled=.10), 0); box((60, 60, .01), (0, 0, -.012), mat('hall', (.012, .014, .02), .28, bump=.1, scale=120, mottled=.08), 0)
for s in (-1, 1): box((.05, 13.6, .001), (s * 3.3, 0, .001), white, 0); box((6.65, .05, .001), (0, s * 6.8, .001), white, 0)
GROUP = 'boards'
def board(x, y, w, rot):
    box((w, .1, .78), (x, y, .41), steel, .02, (0, 0, rot)); d = Vector((math.sin(rot), -math.cos(rot), 0)) * .052; box((w - .06, .004, .64), (x + d.x, y + d.y, .42), mat('led', (.01, .07, .42), .3, emit=.9), 0, (0, 0, rot))
    f = bpy.data.curves.new('t', 'FONT'); f.body = 'TABLE  TENNIS  OPEN'; f.size = .40; f.align_x = f.align_y = 'CENTER'; f.extrude = .001; o = bpy.data.objects.new('t', f); C.objects.link(o); f.materials.append(mat('txt', (1, 1, 1), .3, emit=2.2)); o.location = (x + d.x * 1.12, y + d.y * 1.12, .42); o.rotation_euler = (math.pi / 2, 0, rot)
for i in (-1, 0, 1): board(i * 4.95, 7.4, 4.9, 0)
board(-5.6, 2, 9, math.pi / 2); board(5.6, 2, 9, -math.pi / 2)
GROUP = 'stands'; seat = mat('seat', (.012, .03, .10), .45)
for t in range(9):
    box((34, .95, .42), (0, 9.4 + t * .95, .2 + t * .42), mat('riser', (.03, .032, .04), .8), .01)
    for i in range(44): box((.44, .05, .40), (-14.2 + i * .66, 9.62 + t * .95, .72 + t * .42), seat, .02, (-.16, 0, 0)); box((.44, .40, .05), (-14.2 + i * .66, 9.42 + t * .95, .52 + t * .42), seat, .02)
def area(at, to, size, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); C.objects.link(o)
for x in (-2.2, 2.2):
    for y in (-3, 1.2): area((x, y, 6.2), (0, y * .4, .7), (2.4, .5), 170, (1, .965, .92))
area((0, 8.5, 5.5), (0, -1, .8), (7, .4), 110, (.62, .78, 1)); area((-5, -5, 3), (0, -.8, .8), (1.6, 1.6), 30, (1, .9, .8))
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.010, .014, .028, 1); S.world.node_tree.nodes['Background'].inputs[1].default_value = .5
if GAME: exec(compile(open(__file__.replace('table.py', 'bake.py')).read(), 'bake.py', 'exec')); sys.exit()
cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); C.objects.link(o); S.camera = o; at, to, cam.lens, foc, cam.dof.aperture_fstop = ((-.52, -2.35, 1.30), (.12, -.30, .74), 32, 1.50, 2.2) if SHOT == 'wide' else ((-.16, -1.40, .955), (.085, -.955, .772), 55, .47, 5.6)
o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.dof.use_dof = True; cam.dof.focus_distance = foc
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.max_bounces = 6; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 1600, 900; S.render.resolution_percentage = 100 if SPP >= 32 else 40; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'; S.view_settings.exposure = .15; S.render.filepath = OUT
bpy.ops.render.render(write_still=True)
