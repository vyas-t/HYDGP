# Pit equipment, modelled in Blender: bevelled edges, smooth-by-angle normals, ambient occlusion baked into the vertices.
import bpy, bmesh, math, json, base64, struct, sys, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
OUT = sys.argv[-1]; V = Vector
class P:
    def __init__(s): s.parts = []
    def put(s, bm, col, mr, t=0, ang=38): s.parts.append((bm, col, mr, t, ang)); return s
    def box(s, c, d, col, mr=(.5, 0), bev=.008, t=0, rot=None, seg=2):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=d, verts=bm.verts)
        if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(d) * .45), segments=seg, profile=.5, affect='EDGES')
        if rot: bmesh.ops.rotate(bm, matrix=Matrix.Rotation(rot[1], 3, rot[0]), verts=bm.verts)
        bmesh.ops.translate(bm, vec=c, verts=bm.verts); return s.put(bm, col, mr, t)
    def cyl(s, a, b, r, col, mr=(.35, .9), seg=20, r2=None, bev=.004, t=0):
        a, b = V(a), V(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        if bev and seg > 9: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if any(len(f.verts) > 4 for f in e.link_faces)], offset=min(bev, r * .4), segments=2, profile=.5, affect='EDGES')
        bmesh.ops.rotate(bm, matrix=V((0, 0, 1)).rotation_difference(d.normalized()).to_matrix(), verts=bm.verts); bmesh.ops.translate(bm, vec=(a + b) / 2, verts=bm.verts); return s.put(bm, col, mr, t)
    def tube(s, pts, r, col, mr=(.6, 0), seg=8, sub=6, t=0):
        q = [V(p) for p in pts]; path = []
        for i in range(len(q) - 1):
            p0, p1, p2, p3 = q[max(i - 1, 0)], q[i], q[i + 1], q[min(i + 2, len(q) - 1)]
            for k in range(sub): u = k / sub; path.append(.5 * ((2 * p1) + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3))
        path.append(q[-1]); bm = bmesh.new(); rings = []; n = None
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); n = d.orthogonal().normalized() if n is None else (n - d * n.dot(d)).normalized(); b = d.cross(n)
            rings.append([bm.verts.new(p + (n * math.cos(a) + b * math.sin(a)) * r) for a in [k / seg * math.tau for k in range(seg)]])
        for A, B in zip(rings, rings[1:]):
            for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); return s.put(bm, col, mr, t, 60)
    def lathe(s, prof, c, axis, col, mr, seg=40, t=0, ang=30):      # prof: (radius, along the axis)
        bm = bmesh.new(); R = V((0, 0, 1)).rotation_difference(V(axis)).to_matrix(); rings = [[bm.verts.new(R @ V((r * math.cos(a), r * math.sin(a), h)) + V(c)) for a in [k / seg * math.tau for k in range(seg)]] for r, h in prof]
        for A, B in zip(rings, rings[1:]):
            for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
        return s.put(bm, col, mr, t, ang)
STEEL, DARK, RUB, RED, WHITE, TA, TB, LIT = (.62, .63, .65), (.035, .037, .042), (.012, .012, .013), (.62, .018, .012), (.82, .81, .78), (1, 1, 1), (1, 1, 1), (1, .95, .85)
def bolt(p, c, ax, r=.009): c = V(c); a = V(ax); p.cyl(c, c + a * .006, r, STEEL, (.3, 1), 6, bev=0)
def gun():
    p = P(); p.cyl((0, 0, -.10), (0, 0, .10), .047, TA, (.3, .1), 24, bev=.012, t=1); p.cyl((0, 0, .10), (0, 0, .165), .047, DARK, (.32, .7), 24, r2=.031); p.cyl((0, 0, .16), (0, 0, .20), .026, STEEL, (.22, 1), 20); p.cyl((0, 0, .195), (0, 0, .285), .043, STEEL, (.2, 1), 24, bev=.006)
    p.cyl((0, 0, -.135), (0, 0, -.095), .041, DARK, (.4, .5), 24, bev=.012); p.box((0, .052, -.02), (.022, .016, .13), DARK, (.5, .2), .005); p.box((0, -.115, -.045), (.034, .15, .046), RUB, (.7, 0), .012, rot=('X', -.16)); p.box((0, -.07, -.004), (.014, .036, .016), RED, (.4, 0), .004); p.cyl((0, -.045, .08), (0, -.15, .085), .017, RUB, (.7, 0), 14); p.cyl((0, -.19, -.057), (0, -.215, -.062), .014, STEEL, (.25, 1), 12)
    p.tube([(0, -.21, -.06), (0, -.27, -.09), (.04, -.335, -.24), (.16, -.345, -.55), (.18, -.345, -1.0), (-.05, -.345, -1.5), (-.10, -.345, -2.1), (.15, -.345, -2.7)], .0115, (.70, .30, .02), (.45, 0)); 
    for k in range(6): a = k / 6 * math.tau; bolt(p, (.036 * math.cos(a), .036 * math.sin(a), .098), (0, 0, 1), .005)
    return p
def jack():       # the lifting plate is at the origin, the handle comes towards +z
    p = P(); 
    for s in (-1, 1): p.box((s * .17, .10, .42), (.032, .05, .86), TA, (.32, .2), .008, t=1); p.cyl((s * .215, .085, .30), (s * .255, .085, .30), .085, RUB, (.8, 0), 24, bev=.012); p.cyl((s * .212, .085, .30), (s * .260, .085, .30), .045, STEEL, (.25, 1), 18); p.box((s * .11, .20, .05), (.03, .05, .34), DARK, (.4, .6), .006, rot=('X', .5))
    for z in (.02, .42, .82): p.box((0, .10, z), (.34, .042, .05), DARK, (.4, .6), .006)
    p.box((0, .285, -.06), (.30, .022, .16), STEEL, (.28, 1), .006); p.box((0, .305, -.06), (.27, .02, .13), RUB, (.85, 0), .006); p.cyl((0, .12, .30), (0, .26, .02), .024, STEEL, (.18, 1), 14); p.cyl((0, .11, .46), (0, .17, .26), .036, DARK, (.35, .5), 16)
    p.tube([(-.16, .11, .80), (-.13, .42, .98), (-.10, .80, 1.22), (-.10, .98, 1.33)], .019, TA, (.32, .2), 10, t=1); p.tube([(.16, .11, .80), (.13, .42, .98), (.10, .80, 1.22), (.10, .98, 1.33)], .019, TA, (.32, .2), 10, t=1); p.cyl((-.27, .985, 1.335), (.27, .985, 1.335), .019, RUB, (.8, 0), 14); p.box((0, .62, 1.105), (.20, .17, .012), WHITE, (.4, 0), .004, rot=('X', .54)); return p
def ext():
    p = P(); p.lathe([(0, 0), (.070, 0), (.080, .012), (.082, .03), (.082, .40), (.078, .43), (.062, .462), (.034, .482), (.026, .49), (.026, .51), (0, .512)], (0, 0, 0), (0, 1, 0), RED, (.22, 0), 36)
    p.lathe([(.0826, .15), (.0834, .152), (.0834, .29), (.0826, .292)], (0, 0, 0), (0, 1, 0), WHITE, (.4, 0), 36); p.lathe([(.0828, .345), (.0836, .347), (.0836, .372), (.0828, .374)], (0, 0, 0), (0, 1, 0), (.75, .55, .03), (.4, 0), 36); p.cyl((0, .505, 0), (0, .55, 0), .021, STEEL, (.25, 1), 14); p.box((0, .575, .035), (.022, .014, .15), DARK, (.4, .5), .004, rot=('X', -.2)); p.box((0, .545, .035), (.022, .012, .13), DARK, (.4, .5), .004); p.cyl((.02, .525, 0), (.036, .525, 0), .017, WHITE, (.3, 0), 14)
    p.tube([(0, .53, -.02), (0, .55, -.09), (.02, .46, -.135), (.03, .30, -.115), (.03, .19, -.105)], .0105, RUB, (.6, 0)); p.cyl((.03, .20, -.105), (.03, .05, -.112), .014, RUB, (.6, 0), 14, r2=.03); return p
def tyre(p, c, ax, w=.305, band=(.85, .60, .02), seg=48):
    r, h = .357, w / 2; pr = [(.236, -h * .80), (.262, -h * .96), (.300, -h), (.332, -h * .955), (.350, -h * .84), (.357, -h * .62), (.3575, 0), (.357, h * .62), (.350, h * .84), (.332, h * .955), (.300, h), (.262, h * .96), (.236, h * .80)]; p.lathe(pr, c, ax, RUB, (.62, 0), seg, ang=50)
    for s in (-1, 1): p.lathe([(.270, s * (h * .965 + .001)), (.302, s * (h + .0022)), (.312, s * (h * .992 + .0012))][::s], c, ax, band, (.5, 0), seg); p.lathe([(.240, s * h * .80), (.228, s * h * .74), (.205, s * h * .55), (.085, s * h * .46), (.055, s * h * .60), (0, s * h * .60)][::s], c, ax, (.045, .047, .052), (.3, .8), seg); 
    A = V(ax); u = A.orthogonal().normalized(); v = A.cross(u)
    for s in (-1, 1):
        for k in range(10): a = k / 10 * math.tau; d = u * math.cos(a) + v * math.sin(a); p.cyl(V(c) + A * s * h * .50 + d * .07, V(c) + A * s * h * .64 + d * .215, .011, (.10, .105, .115), (.28, .9), 6, bev=0)
def stack():
    p = P(); y = .165
    for k in range(4): tyre(p, (random.uniform(-.02, .02), y, random.uniform(-.02, .02)), (0, 1, 0), .32 if k < 2 else .30, seg=40); y += .325 if k < 1 else .315
    return p
def trolley():
    p = P(); p.box((0, .52, 0), (.92, .78, .50), TA, (.3, .1), .02, t=1, seg=3); p.box((0, .935, 0), (.98, .05, .56), DARK, (.4, .4), .014)
    for k in range(5): y = .22 + k * .15; p.box((0, y, .255), (.82, .132, .022), DARK, (.35, .5), .007); p.box((0, y + .035, .272), (.60, .016, .018), STEEL, (.25, 1), .004)
    for x in (-.38, .38):
        for z in (-.18, .18): p.cyl((x - .02, .06, z), (x + .02, .06, z), .058, RUB, (.8, 0), 18, bev=.01)
    p.box((-.20, 1.24, -.10), (.50, .32, .03), DARK, (.3, .3), .01, rot=('X', -.12)); p.box((-.20, 1.24, -.082), (.46, .28, .006), (.10, .42, .62), (.2, 0), 0, t=3, rot=('X', -.12)); p.cyl((-.20, .95, -.11), (-.20, 1.12, -.11), .02, STEEL, (.3, 1), 12); p.box((.26, 1.0, .02), (.26, .09, .17), RED, (.35, 0), .012); p.cyl((.12, .985, -.12), (.42, .985, -.10), .022, STEEL, (.25, 1), 12); return p
def gantry():      # posts left and right, a beam that carries the timer, lamps underneath
    p = P(); X = 3.15
    for s in (-1, 1):
        p.box((s * X, .03, 0), (.62, .06, .74), DARK, (.45, .5), .012); p.box((s * X, 1.75, 0), (.20, 3.4, .30), DARK, (.35, .55), .018, seg=3); p.box((s * (X - .106), 1.55, 0), (.014, 2.5, .20), TA, (.3, 0), .004, t=1); p.box((s * X, 1.75, .156), (.035, 2.9, .012), LIT, (.4, 0), 0, t=3); p.box((s * X, 1.75, -.156), (.035, 2.9, .012), LIT, (.4, 0), 0, t=3)
        for dx in (-.24, .24):
            for dz in (-.30, .30): p.cyl((s * X + dx, .055, dz), (s * X + dx, .085, dz), .022, STEEL, (.3, 1), 6, bev=0)
        p.box((s * (X - .34), 2.93, 0), (.50, .07, .16), STEEL, (.35, .9), .01, rot=('Z', s * .75))
    p.box((0, 3.42, 0), (6.7, .92, .34), DARK, (.32, .5), .03, seg=3); p.box((0, 3.905, 0), (6.78, .06, .42), TA, (.3, .1), .014, t=1); p.box((0, 2.945, 0), (6.6, .05, .38), DARK, (.4, .5), .012)
    for z in (-.176, .176): p.box((0, 2.985, z), (6.3, .028, .012), LIT, (.4, 0), 0, t=3)
    for x in (-2.1, -.7, .7, 2.1): p.box((x, 2.885, 0), (.62, .085, .26), DARK, (.4, .5), .014); p.box((x, 2.838, 0), (.54, .012, .19), LIT, (.3, 0), 0, t=3)
    for s in (-1, 1):
        for k in range(2): x = s * (1.35 + k * .22); p.tube([(x, 2.9, -.05), (x + .03, 2.4, -.05), (x - .03, 1.95, .02), (x + .03, 1.6, .05)], .013, (.70, .30, .02), (.45, 0)); p.cyl((x + .03, 1.6, .05), (x + .03, 1.5, .05), .018, STEEL, (.25, 1), 12)
    return p
def bake(name, p, ground=True):
    pos, nor, col, mr, tt, idx = [], [], [], [], [], []; VV, FF = [], []; seen = {}
    for bm, c, m, t, ang in p.parts:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:]); me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
        for q in me.polygons: q.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(ang)); b = len(VV); VV += [v.co.copy() for v in me.vertices]; FF += [tuple(b + i for i in q.vertices) for q in me.polygons]; seen.clear()
        for q in me.polygons:
            for li in q.loop_indices:
                v = me.vertices[me.loops[li].vertex_index].co; n = me.corner_normals[li].vector; k = (tuple(round(x, 5) for x in v), tuple(round(x, 2) for x in n)); i = seen.get(k)
                if i is None: i = seen[k] = len(pos); pos.append(v.copy()); nor.append(n.copy()); col.append(c); mr.append(m); tt.append(t)
                idx.append(i)
        bpy.data.meshes.remove(me)
    if ground: b = len(VV); VV += [V(q) for q in ((-9, 0, -9), (-9, 0, 9), (9, 0, 9), (9, 0, -9))]; FF += [(b, b + 1, b + 2, b + 3)]
    T = BVHTree.FromPolygons(VV, FF); R = random.Random(5); D = [V((math.cos(i * 2.39996) * math.sqrt(1 - ((i + .5) / 48)), math.sin(i * 2.39996) * math.sqrt(1 - ((i + .5) / 48)), math.sqrt((i + .5) / 48))) for i in range(48)]; ao = []
    for v, n in zip(pos, nor):
        q = V((0, 0, 1)).rotation_difference(n); s = 0
        for d in D: h = T.ray_cast(v + n * .003, q @ d, .7); s += 1 if h[0] is None else min(1, h[3] / .7) ** .6
        ao.append(s / 48)
    S = 32000 / max(max(abs(x) for x in v) for v in pos); n = len(pos); E = lambda f, a: base64.b64encode(struct.pack('<%d%s' % (len(a), f), *a)).decode()
    print(name, n, 'vertices', len(idx) // 3, 'triangles', 'ao %.2f..%.2f' % (min(ao), max(ao)))
    return {'n': n, 's': S, 'p': E('h', [round(x * S) for v in pos for x in v]), 'q': E('b', [max(-127, min(127, round(x * 127))) for v in nor for x in v]), 'c': E('B', [max(0, min(255, round(math.sqrt(x) * 255))) for c in col for x in c]), 'm': E('B', [round(x * 255) for a, m, t in zip(ao, mr, tt) for x in (a, m[0], m[1], t / 255)]), 'i': E('H' if n < 65536 else 'I', idx)}
random.seed(3); o = {k: bake(k, f(), k != 'gun') for k, f in dict(gun=gun, jack=jack, ext=ext, stack=stack, trolley=trolley, gantry=gantry).items()}; open(OUT, 'w').write(json.dumps(o)); print(len(json.dumps(o)) // 1024, 'KB')
