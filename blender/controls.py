# Steering wheel and pedals for the phone controls. usage: python3 ctl.py wheel|brake|gas out.png size samples
import bpy, sys, math, mathutils
what, out, size, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles; C.samples = spp; C.use_denoising = True; C.max_bounces = 6
S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = size; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = out
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.10, .12, .15, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .55
def mat(n, col, rough=.5, metal=0, coat=0, em=0, bump=None):
    m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree; b = N.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if em: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = em
    if bump:
        sc, st = bump; t = N.nodes.new('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value = sc; g = N.nodes.new('ShaderNodeTexCoord'); N.links.new(g.outputs['Object'], t.inputs['Vector']); q = N.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = st; q.inputs['Distance'].default_value = .01; N.links.new(t.outputs['Distance'], q.inputs['Height']); N.links.new(q.outputs['Normal'], b.inputs['Normal'])
    return m
def put(ob, m): ob.data.materials.append(m); return ob
def mesh(n, V, F, m, smooth=True, bev=0, seg=3):
    d = bpy.data.meshes.new(n); d.from_pydata(V, [], F); d.update(); o = bpy.data.objects.new(n, d); S.collection.objects.link(o); d.materials.append(m)
    if smooth:
        for p in d.polygons: p.use_smooth = True
    if bev: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = seg; q.limit_method = 'ANGLE'; q.harden_normals = True
    return o
def smoothpoly(P, r, k=6):  # round every corner by r
    Q = []; n = len(P)
    for i in range(n):
        a, b, c = [mathutils.Vector(P[(i + j) % n]) for j in (-1, 0, 1)]; u, v = (a - b), (c - b); d = min(r, u.length * .48, v.length * .48); p, q = b + u.normalized() * d, b + v.normalized() * d
        for t in range(k + 1): t /= k; Q.append(tuple(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t))
    return Q
def plate(n, P, z, h, m, bev=.02, r=.06, holes=()):
    c = bpy.data.curves.new(n, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    for poly in [smoothpoly(P, r)] + [smoothpoly(q, .04) for q in holes]:
        s = c.splines.new('POLY'); s.points.add(len(poly) - 1); s.use_cyclic_u = True
        for i, p in enumerate(poly): s.points[i].co = (p[0], p[1], 0, 1)
    c.extrude = h / 2 - bev; c.bevel_depth = bev; c.bevel_resolution = 4; o = bpy.data.objects.new(n, c); o.location.z = z; S.collection.objects.link(o); c.materials.append(m); return o
def cyl(x, y, z, r, h, m, bev=.01, n=72):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=(x, y, z)); o = bpy.context.object
    for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 4; q.limit_method = 'ANGLE'; return put(o, m)
def ring(x, y, z, R, r, m):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=128, minor_segments=20, location=(x, y, z)); o = bpy.context.object; bpy.ops.object.shade_smooth(); return put(o, m)
def light(x, y, z, sx, sy, p, col=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = p; l.color = col; o = bpy.data.objects.new('l', l); o.location = (x, y, z); o.rotation_euler = (mathutils.Vector((0, 0, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
def camera(w):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); o.location = (0, 0, 9); c.lens = 50; c.sensor_width = 36; c.angle = 2 * math.atan(w / 2 / 9); S.collection.objects.link(o); S.camera = o
pol = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
if what == 'wheel':
    camera(2.42); leather = mat('leather', (.020, .021, .024), .46, 0, .06, 0, (95, .34)); perf = mat('perf', (.017, .018, .021), .50, 0, 0, 0, (150, .2)); blue = mat('blue', (.02, .22, .85), .32, 0, .5); dark = mat('dark', (.008, .009, .011), .5)
    # tiny holes in the grips
    N = perf.node_tree; b = N.nodes['Principled BSDF']; uv = N.nodes.new('ShaderNodeUVMap'); mp = N.nodes.new('ShaderNodeVectorMath'); mp.operation = 'FRACTION'; N.links.new(uv.outputs[0], mp.inputs[0]); ds = N.nodes.new('ShaderNodeVectorMath'); ds.operation = 'DISTANCE'; ds.inputs[1].default_value = (.5, .5, 0); N.links.new(mp.outputs[0], ds.inputs[0]); rp = N.nodes.new('ShaderNodeMapRange'); rp.inputs[1].default_value = .20; rp.inputs[2].default_value = .30; N.links.new(ds.outputs['Value'], rp.inputs[0]); mx = N.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (.001, .001, .001, 1); mx.inputs[7].default_value = (.026, .027, .031, 1); N.links.new(rp.outputs[0], mx.inputs[0]); N.links.new(mx.outputs[2], b.inputs['Base Color']); bp = N.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .9; bp.inputs['Distance'].default_value = .008; N.links.new(rp.outputs[0], bp.inputs['Height']); N.links.new(bp.outputs[0], b.inputs['Normal'])
    seams = [48, 85.5, 94.5, 132, 214, 326]; near = lambda a, L: min(abs((a - s + 180) % 360 - 180) for s in L)
    def rr(a): return .117 + .020 * math.exp(-((a - 30 + 180) % 360 - 180) ** 2 / 260) + .020 * math.exp(-((a - 150 + 180) % 360 - 180) ** 2 / 260) + .006 * math.exp(-((a - 270) ** 2) / 900) - .011 * math.exp(-near(a, seams) ** 2 / .22)
    n, k = 1440, 48; V = []; F = []; U = []
    for i in range(n):
        a = i * 360 / n; r = rr(a)
        for j in range(k): t = 2 * math.pi * j / k; R = 1 + r * math.cos(t); V.append((R * math.cos(math.radians(a)), R * math.sin(math.radians(a)), r * 1.12 * math.sin(t)))
    for i in range(n):
        for j in range(k): F.append((i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k))
    o = mesh('rim', V, F, leather); o.data.materials.append(perf); o.data.materials.append(blue); lay = o.data.uv_layers.new(name='UVMap')
    for p in o.data.polygons:
        i, j = divmod(p.index, k); a = i * 360 / n; p.material_index = 2 if 85.5 < a < 94.5 else 1 if a < 48 or a > 326 or 132 < a < 214 else 0
        for q, (di, dj) in zip(p.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))): lay.data[q].uv = ((i + di) * 360 / n / 1.55, (j + dj) * 28 / k)
    st = mat('stitch', (.05, .30, .75), .55); 
    for i in range(230):   # stitches on the inner edge
        a = i * 360 / 230
        if 84 < a < 96: continue
        r = rr(a); x, y = pol(1 - r * .80, a); bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=1, location=(x, y, r * 1.12 * .62)); o = bpy.context.object; o.scale = (.0042, .0105, .0042); o.rotation_euler = (0, 0, math.radians(a + 20)); bpy.ops.object.shade_smooth(); put(o, st)
    metal = mat('metal', (.055, .058, .065), .36, .85, .15, 0, (240, .05)); satin = mat('satin', (.028, .030, .035), .42, .5, .2); gloss = mat('gloss', (.006, .007, .009), .12, 0, 1); steel = mat('steel', (.34, .36, .40), .26, 1); padd = mat('paddle', (.10, .105, .115), .30, .9, .2)
    for s in (1, -1):
        plate('spoke', [(s * .30, .20), (s * .58, .165), (s * .93, .15), (s * .95, -.10), (s * .60, -.16), (s * .30, -.25)][::s], .02, .13, metal, .028, .07); plate('inset', [(s * .40, .125), (s * .62, .115), (s * .84, .10), (s * .85, -.055), (s * .62, -.10), (s * .40, -.135)][::s], .085, .03, satin, .01, .05)
        plate('paddle', [(s * .56, .36), (s * .74, .30), (s * .80, .12), (s * .80, -.14), (s * .72, -.34), (s * .54, -.42), (s * .60, -.16), (s * .62, .10)][::s], -.13, .05, padd, .02, .07)
    plate('low', [(-.24, -.24), (.24, -.24), (.19, -.60), (.27, -.93), (-.27, -.93), (-.19, -.60)], .0, .12, metal, .028, .08, [[(-.085, -.56), (.085, -.56), (.13, -.80), (-.13, -.80)]])
    arc = [pol(.655, 28 + i * 124 / 24) for i in range(25)] + [pol(.455, 152 - i * 124 / 24) for i in range(25)]; plate('lamps', arc, .075, .13, satin, .02, .05); arc = [pol(.625, 32 + i * 116 / 24) for i in range(25)] + [pol(.487, 148 - i * 116 / 24) for i in range(25)]; plate('lampsin', arc, .143, .02, gloss, .006, .03)
    cyl(0, 0, .06, .445, .20, metal, .03, 128); ring(0, 0, .165, .385, .014, steel); cyl(0, 0, .165, .37, .02, gloss, .006, 128)
    for i in range(8): x, y = pol(.417, i * 45 + 22.5); cyl(x, y, .165, .017, .02, steel, .005, 24)
    cyl(-.655, .0, .105, .105, .03, gloss, .01); rub = mat('rub', (.03, .032, .037), .42, 0, .25)
    plate('dpad', [(-.03, .078), (.03, .078), (.03, .03), (.078, .03), (.078, -.03), (.03, -.03), (.03, -.078), (-.03, -.078), (-.03, -.03), (-.078, -.03), (-.078, .03), (-.03, .03)], .14, .045, rub, .011, .012).location.x = -.655
    cyl(.655, .0, .105, .105, .03, gloss, .01)
    for i in range(4): x, y = pol(.058, i * 90); cyl(.655 + x, y, .135, .027, .04, rub, .009, 32)
    for a, q in ((147, (.03, .55, .16)), (136, (.02, .32, .60)), (44, (.03, .14, .70)), (33, (.75, .03, .03))): x, y = pol(.556, a); cyl(x, y, .165, .036, .03, steel, .006, 32); cyl(x, y, .180, .029, .03, mat('k%d' % a, q, .25, 0, 1, .5), .010, 32)
    light(0, 5, 5, 6, 2.2, 640); light(-5, 1.5, 3, 1.2, 5, 330, (.80, .90, 1)); light(5, 1, 3, 1.2, 5, 300, (.92, .95, 1)); light(0, -4, 4, 5, 1, 60, (.7, .85, 1))
else:
    red = what == 'brake'; col = (.20, .010, .011) if red else (.008, .115, .034); glow = (1, .05, .04) if red else (.03, 1, .22)
    body = mat('body', col, .50, .1, .25, 0, (60, .10)); rib = mat('rib', tuple(c * .42 for c in col), .38, .1, .4); edge = mat('edge', glow, .3, 0, 0, 5); inner = mat('in', tuple(c * .45 for c in col), .5, .1, .3)
    P = [(-.70, .84), (.70, .84), (.84, .62), (.80, -.10), (.60, -.84), (-.60, -.84), (-.80, -.10), (-.84, .62)] if red else [(-.37, 1.42), (.50, 1.42), (.58, 1.30), (.56, -1.10), (.46, -1.42), (-.56, -1.42), (-.60, -1.20), (-.54, -.36), (-.36, -.08), (-.34, .20)]
    camera(2.1 if red else 3.1); plate('edge', P, .03, .14, edge, .03, .16); c = [(x * .962, y * (.962 if red else .982)) for x, y in P]; plate('body', c, .06, .20, body, .055, .15); c2 = [(x * .84, y * (.85 if red else .92)) for x, y in P]; plate('inner', c2, .150, .04, inner, .015, .12)
    def bar(x0, y0, x1, y1, r):
        cu = bpy.data.curves.new('r', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.use_fill_caps = True; s = cu.splines.new('POLY'); s.points.add(1); s.points[0].co = (x0, y0, 0, 1); s.points[1].co = (x1, y1, 0, 1); o = bpy.data.objects.new('r', cu); o.location.z = .17; S.collection.objects.link(o); cu.materials.append(body)
        for x, y in ((x0, y0), (x1, y1)): bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, .17)); bpy.ops.object.shade_smooth(); put(bpy.context.object, body)
    if red:
        for y, w in ((.60, .56), (.42, .56), (.24, .54), (-.32, .46), (-.49, .42), (-.66, .37)): bar(-w, y, w, y, .040)
    else:
        for i in range(5): x = -.20 + i * .15; bar(x, .52, x + .005, 1.18, .034)
        for i in range(6): x = -.40 + i * .152; bar(x, -1.14 + (.0 if i else .05), x + (.03 if i < 2 else .01), -.30 - (.14 if i == 0 else 0), .034)
    light(0, 6, 5, 6, 2, 520); light(-5, 0, 4, 1.5, 6, 160); light(5, 0, 4, 1.5, 6, 160)
bpy.ops.render.render(write_still=True)
