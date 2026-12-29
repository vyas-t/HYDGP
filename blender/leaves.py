# foliage cards: real leaves on real twigs, photographed flat. Four neem/ficus sprays, one palm frond, one bush spray.
import bpy, random, math
from mathutils import Vector, Matrix, Euler
OUT='out/'
def setup(rx,ry,ortho):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.render.resolution_x=rx; sc.render.resolution_y=ry; sc.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=1.0
    l=bpy.data.lights.new('s','SUN'); l.energy=1.3; l.angle=.6; lo=bpy.data.objects.new('s',l); lo.rotation_euler=(.5,.4,0); sc.collection.objects.link(lo)
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=ortho; co=bpy.data.objects.new('c',c); co.location=(0,0,5); sc.collection.objects.link(co); sc.camera=co; return sc
def leafmat(n,h):
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.6; oi=nt.nodes.new('ShaderNodeObjectInfo'); r=nt.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].color=(*h[0],1); e[1].color=(*h[1],1); x=e.new(.93); x.color=(*h[1],1); e[len(e)-1].color=(*h[2],1); nt.links.new(oi.outputs['Random'],r.inputs[0]); 
    tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'],sp.inputs[0]); ab=nt.nodes.new('ShaderNodeMath'); ab.operation='ABSOLUTE'; nt.links.new(sp.outputs[1],ab.inputs[0]); lt=nt.nodes.new('ShaderNodeMath'); lt.operation='LESS_THAN'; lt.inputs[1].default_value=.022; nt.links.new(ab.outputs[0],lt.inputs[0]); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MIX'; nt.links.new(lt.outputs[0],mx.inputs[0]); nt.links.new(r.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(.20,.24,.07,1); nt.links.new(mx.outputs[2],b.inputs['Base Color']); return m
def leafmesh(wd,curl):
    vs=[];fs=[]; n=9
    for i in range(n+1):
        t=i/n; w=wd*math.sin(math.pi*min(1,t**.75))**.9*(1 if t<1 else 0)+.004
        for j in(-1,-.5,0,.5,1): vs.append((t,j*w,abs(j)*w*.45-curl*t*t+.03*math.sin(t*9+j)))
    for i in range(n):
        for j in range(4): a=i*5+j; fs.append((a,a+5,a+6,a+1))
    me=bpy.data.meshes.new('l'); me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; return me
def twig(sc,pts,r,m):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    for i,p in enumerate(s.points): p.radius=1-.7*i/len(pts)
    o=bpy.data.objects.new('t',c); c.materials.append(m); sc.collection.objects.link(o)
def spray(k,seed,wd,size,cols,dens):
    R=random.Random(seed); sc=setup(512,512,2.0); lm=leafmesh(wd,.18); m=leafmat('l',cols); lm.materials.append(m); bk=bpy.data.materials.new('b'); bk.use_nodes=True; bk.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.07,.05,.032,1)
    def put(p,a,s):
        o=bpy.data.objects.new('l',lm); o.location=p; o.scale=(s,)*3; o.rotation_euler=Euler((R.uniform(-.75,.75),R.uniform(-.55,.45),a)); sc.collection.objects.link(o)
    for b in range(dens):
        a=b/dens*6.283+R.uniform(-.3,.3); L=R.uniform(.62,.86); pts=[]; x=y=0; z=R.uniform(-.25,.25)
        for i in range(11): pts.append((x,y,z)); x+=math.cos(a)*L/11; y+=math.sin(a)*L/11; a+=R.uniform(-.16,.16)
        twig(sc,pts,.010,bk)
        for i in range(1,11):
            for s in(-1,1):
                for q in range(2): put((pts[i][0],pts[i][1],pts[i][2]+R.uniform(-.05,.09)),a+s*R.uniform(.45,1.25),size*R.uniform(.7,1.2)*(1-.25*i/11))
        put(pts[-1],a,size)
    sc.render.filepath=OUT+'leaf%d.png'%k; bpy.ops.render.render(write_still=True)
G=((.038,.075,.014),(.105,.165,.030),(.20,.19,.045)); G2=((.030,.062,.016),(.080,.130,.032),(.13,.15,.04)); G3=((.060,.085,.018),(.15,.18,.040),(.26,.20,.06))
spray(0,1,.18,.15,G,14); spray(1,2,.14,.17,G,15); spray(2,3,.25,.145,G2,14); spray(3,4,.16,.155,G3,15)
# palm frond
R=random.Random(9); sc=setup(256,512,4.0); m=leafmat('p',((.045,.080,.016),(.12,.16,.035),(.24,.19,.07))); lm=leafmesh(.045,.22); lm.materials.append(m); bk=bpy.data.materials.new('b'); bk.use_nodes=True; bk.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.20,.17,.06,1); twig(sc,[(0,-1.98+i*.33,0) for i in range(12)],.030,bk)
for i in range(74):
    t=i/74; y=-1.70+t*3.45; L=(.42+.56*math.sin(min(1,t*1.2+.14)*2.75))
    for s in(-1,1): o=bpy.data.objects.new('l',lm); o.location=(0,y,R.uniform(-.02,.06)); o.scale=(L*R.uniform(.85,1.1),1.0,.6); o.rotation_euler=Euler((R.uniform(-.7,.7),R.uniform(-.15,.35),math.pi/2-s*(1.12-.55*t+R.uniform(-.08,.08)))); sc.collection.objects.link(o)
sc.render.filepath=OUT+'palm.png'; bpy.ops.render.render(write_still=True)
