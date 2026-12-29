import bpy, random, math, sys, os
from mathutils import Vector
MODE=sys.argv[1]; OUT='out/'
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,col,rough=.85,bump=0,scale=40,pattern=None,col2=None,sheen=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough
    if pattern:
        tc=nt.nodes.new('ShaderNodeTexCoord')
        if pattern=='check': t=nt.nodes.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value=44; t.inputs['Color1'].default_value=(*col,1); t.inputs['Color2'].default_value=(*col2,1); nt.links.new(t.outputs['Color'],b.inputs['Base Color'])
        else:
            t=nt.nodes.new('ShaderNodeTexWave'); t.inputs['Scale'].default_value=7; t.bands_direction='Z' if pattern=='hoops' else 'X'; r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.interpolation='CONSTANT'; r.color_ramp.elements[0].color=(*col,1); r.color_ramp.elements[1].color=(*col2,1); r.color_ramp.elements[1].position=.6; nt.links.new(t.outputs['Color'],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
        nt.links.new(tc.outputs['Object'],t.inputs['Vector'])
    if bump:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=3; bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.02; nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
    return m
def skin(name,verts,edges,radii,m,sub=2,col=None):
    me=bpy.data.meshes.new(name); me.from_pydata([Vector(v) for v in verts],edges,[]); o=bpy.data.objects.new(name,me); (col or bpy.context.scene.collection).objects.link(o)
    bpy.context.view_layer.objects.active=o; o.modifiers.new('s','SKIN'); 
    for i,r in enumerate(radii): me.skin_vertices[0].data[i].radius=r if isinstance(r,tuple) else (r,r)
    me.skin_vertices[0].data[0].use_root=True; o.modifiers['s'].use_smooth_shade=True; u=o.modifiers.new('u','SUBSURF'); u.levels=u.render_levels=sub; me.materials.append(m); return o
def blob(name,loc,scale,m,seg=24,fn=None):
    import bmesh; me=bpy.data.meshes.new(name); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg*2//3,radius=1)
    for v in bm.verts:
        c=v.co; 
        if fn: fn(c)
        c.x=c.x*scale[0]+loc[0]; c.y=c.y*scale[1]+loc[1]; c.z=c.z*scale[2]+loc[2]
    for f in bm.faces: f.smooth=True
    bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); return o
def headfn(c):          # face looks along -y
    if c.z<0: c.x*=1-.34*(-c.z)**1.5; c.y*=1-.12*(-c.z)
    if c.y<0:
        c.y-=.20*math.exp(-((c.x/.14)**2+((c.z+.12)/.17)**2)); c.y-=.07*math.exp(-((c.x/.30)**2+((c.z+.50)/.10)**2)); c.y+=.09*math.exp(-(((abs(c.x)-.36)/.17)**2+((c.z-.08)/.12)**2)); c.y-=.10*math.exp(-((c.x/.3)**2+((c.z+.85)/.2)**2))
def person(R,o):
    """o: skin,shirt(mat),trouser(mat),hair(mat),pose L/R, fem, cap, crew"""
    ob=[]; sk=o['skin']; sh=o['shirt']; w=o.get('w',1); f=o.get('fem'); sw=.180*w*(.90 if f else 1)
    # torso
    ob.append(skin('torso',[(0,0,.88),(0,.0,1.02),(0,-.005,1.18),(0,.0,1.34),(0,.01,1.425),(0,.008,1.475)],[(i,i+1) for i in range(5)],[(.158*w,.115*w),(.150*w,.112*w),(.150*w*(.86 if f else 1),.110*w),(.170*w,.116),(.112,.074),(.058,.056)],sh))
    ob.append(skin('neck',[(0,.01,1.42),(0,.0,1.58)],[(0,1)],[.058,.054],sk))
    for s,p in ((-1,o['pose'][0]),(1,o['pose'][1])):
        S=Vector((s*sw,.01,1.395))
        dirs={'down':((s*.06,-.02,-.29),(s*.0,-.10,-.25)),'hip':((s*.16,.05,-.25),(-s*.13,-.12,-.17)),'up':((s*.10,-.06,.26),(-s*.03,-.05,.26)),'wave':((s*.21,-.05,.12),(s*.05,-.04,.27)),'clap':((s*.04,-.12,-.22),(-s*.14,-.20,.10)),'phone':((s*.05,-.17,-.18),(-s*.10,-.13,.21)),'fold':((s*.06,-.08,-.25),(-s*.22,-.14,.05)),'out':((s*.20,-.08,-.10),(s*.10,-.22,.05))}[p]
        E=S+Vector(dirs[0]); H=E+Vector(dirs[1]); long=o.get('long'); mid=S.lerp(E,.72)
        ob.append(skin('slv%d'%s,[(s*.06,.005,1.40),S,mid]+([E,H.lerp(E,.12)] if long else []),[(i,i+1) for i in range(4 if long else 2)],[.066,.059,.060]+([.052,.042] if long else []),sh))
        ob.append(skin('arm%d'%s,[S.lerp(E,.5),E,E.lerp(H,.5),H],[(0,1),(1,2),(2,3)],[.044,.040,.037,.027],sk))
        d=(H-E).normalized(); ob.append(skin('hand%d'%s,[H,H+d*.055,H+d*.11,H+d*.05+Vector((-s*.035,-.025,0))],[(0,1),(1,2),(1,3)],[(.026,.022),(.040,.022),(.026,.014),(.014,.012)],o.get('glove') or sk))
        if p=='phone' and s==1: q=blob('ph',H+d*.10+Vector((-s*.02,-.02,.02)),(.04,.008,.075),o['dark']); ob.append(q)
        if o.get('flag') and s==1:
            top=H+Vector((.04,-.03,.52)); ob.append(skin('pole',[H+Vector((0,-.02,-.12)),top],[(0,1)],[.007,.007],o['dark'],0))
            me=bpy.data.meshes.new('fl'); vs=[];fs=[]
            for i in range(13):
                for j in range(7): x=i/12*.42; vs.append(tuple(top+Vector((x*.9,-.03+.035*math.sin(x*16+j*.4),-j/6*.27-.10*x)))) 
            for i in range(12):
                for j in range(6): a=i*7+j; fs.append((a,a+7,a+8,a+1))
            me.from_pydata(vs,[],fs)
            for pgon in me.polygons: pgon.use_smooth=True; pgon.material_index=min(2,int((pgon.index%6)/2))
            fo=bpy.data.objects.new('fl',me); bpy.context.scene.collection.objects.link(fo); [me.materials.append(m) for m in o['flag']]; ob.append(fo)
    if not o.get('nofuse'):
        bits=[q for q in ob if q.name.startswith(('torso','slv'))]; bpy.ops.object.select_all(action='DESELECT'); dg=bpy.context.evaluated_depsgraph_get(); import bmesh; bm=bmesh.new()
        for q in bits: bm.from_mesh(q.evaluated_get(dg).to_mesh())
        me=bpy.data.meshes.new('torso'); bm.to_mesh(me); bm.free(); T=bpy.data.objects.new('torso',me); bpy.context.scene.collection.objects.link(T); me.materials.append(sh)
        for q in bits: ob.remove(q); bpy.data.objects.remove(q)
        m=T.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.011; m.use_smooth_shade=True; m=T.modifiers.new('s','SMOOTH'); m.iterations=14; m.factor=.6
        if o.get('fold'):
            tx=bpy.data.textures.new('fo','CLOUDS'); tx.noise_scale=.13; m=T.modifiers.new('d','DISPLACE'); m.texture=tx; m.strength=.034; m.mid_level=.5; m.texture_coords='GLOBAL'
        ob.insert(0,T)
    # legs
    tr=o['trouser']
    ob.append(skin('hips',[(0,0,.98),(0,.005,.86)],[(0,1)],[(.150*w,.112*w),(.150*w,.115*w)],tr))
    for s in (-1,1): ob.append(skin('leg%d'%s,[(s*.075,.005,.90),(s*.095,-.005,.50),(s*.105,.02,.10)],[(0,1),(1,2)],[.092*w,.066,.050],tr)); ob.append(skin('shoe%d'%s,[(s*.105,.04,.045),(s*.12,-.13,.035)],[(0,1)],[(.045,.045),(.045,.032)],o['dark'],1))
    # head
    hz=1.640; tilt=o.get('tilt',0); hx=tilt*.05
    ob.append(blob('head',(hx,-.012,hz),(.083,.102,.122),sk,32,headfn))
    for s in (-1,1): ob.append(blob('ear',(hx+s*.080,.005,hz-.005),(.012,.022,.032),sk,10))
    for s in (-1,1): ob.append(blob('eye',(hx+s*.030,-.098,hz+.008),(.0135,.008,.0065),o['dark'],8)); ob.append(blob('brow',(hx+s*.031,-.100,hz+.030),(.021,.008,.0045),o['hair'],8))
    ob.append(blob('mouth',(hx,-.112,hz-.056),(.024,.006,.006),o['lip'],10))
    ht=o['hairtype']
    if ht=='helmet':
        ob.append(blob('cap',(hx,.0,hz+.03),(.108,.128,.115),o['hat'],24,lambda c:setattr(c,'z',max(c.z,-.15))))
    else:
        def hairf(c):
            if c.y<-.1 and c.z<.42: c.y=-.1+(c.y+.1)*.2; c.x*=.96
            if c.z<-.45: c.z=-.45+(c.z+.45)*.2
            k=1+.05*math.sin(c.x*19+c.y*13)*math.sin(c.z*17); c.x*=k; c.y*=k
        ob.append(blob('hair',(hx,.012,hz+.022),(.095,.112,.124),o['hair'],24,hairf))
        if ht=='long': ob.append(skin('hl',[(hx,.065,hz+.05),(hx,.095,hz-.12),(hx+.02,.10,hz-.34)],[(0,1),(1,2)],[(.080,.045),(.085,.04),(.05,.025)],o['hair']))
        if ht=='bun': ob.append(blob('bun',(hx,.12,hz+.02),(.045,.045,.045),o['hair'],14))
        if ht=='cap': ob.append(blob('cap',(hx,-.0,hz+.055),(.096,.114,.085),o['hat'],24,lambda c:setattr(c,'z',max(c.z,-.1)))); ob.append(blob('peak',(hx,-.125,hz+.045),(.066,.075,.008),o['hat'],16))
        if ht=='beard': ob.append(blob('beard',(hx,-.035,hz-.062),(.070,.078,.060),o['hair'],20))
    if o.get('tash'): ob.append(blob('t',(hx,-.111,hz-.040),(.028,.008,.007),o['hair'],10))
    if o.get('glasses'):
        for s in (-1,1): ob.append(blob('g',(hx+s*.031,-.106,hz+.008),(.023,.006,.017),o['dark'],12))
    if o.get('dup'): ob.append(skin('dup',[(-.15,-.03,1.42),(-.08,-.125,1.33),(.03,-.13,1.18),(.12,-.09,.98)],[(0,1),(1,2),(2,3)],[(.05,.02),(.055,.018),(.06,.018),(.06,.02)],o['dup']))
    return ob
SK=[(.28,.135,.075),(.36,.185,.105),(.44,.245,.15),(.22,.10,.055),(.17,.075,.042),(.50,.30,.19)]
if MODE.startswith('crowd'):
    R=random.Random(7); N=56
    os.makedirs(OUT+'c',exist_ok=True)
    PL=[(.78,.76,.70),(.62,.60,.55),(.09,.13,.22),(.03,.035,.05),(.16,.24,.40),(.42,.05,.06),(.60,.12,.05),(.75,.30,.04),(.30,.42,.52),(.09,.22,.13),(.70,.50,.06),(.45,.10,.22),(.10,.35,.38),(.55,.42,.28),(.82,.80,.78),(.25,.08,.32)]
    MS=[(.72,.19,.02),(.48,.02,.03),(.22,.01,.025),(.78,.38,.02),(.62,.10,.02),(.80,.78,.70),(.04,.03,.03),(.78,.52,.05)]
    for i in range(N):
        reset(); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=40; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.render.resolution_x=200; sc.render.resolution_y=280; sc.view_settings.view_transform='Standard'; sc.cycles.max_bounces=4
        w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.85,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.62
        l=bpy.data.lights.new('s','SUN'); l.energy=2.6; l.angle=.12; l.color=(1,.95,.86); lo=bpy.data.objects.new('s',l); lo.rotation_euler=(math.radians(48),0,math.radians(-28)); sc.collection.objects.link(lo)
        mass=i>=36; pal=MS if mass else PL; c=R.choice(pal); c2=R.choice(pal); fem=R.random()<.32
        s=tuple(x*R.uniform(.85,1.15) for x in R.choice(SK)); D=mat('dd',(.02,.02,.022),.4)
        ps=R.choice([('down','down'),('fold','fold'),('clap','clap'),('clap','clap'),('up','up'),('up','up'),('down','wave'),('down','phone'),('hip','down'),('up','wave'),('out','out'),('down','up')])
        fl=None
        if False: fl=[mat('f1',(.9,.28,.03)),mat('f2',(.85,.85,.82)),mat('f3',(.03,.30,.06))] if not mass or R.random()<.3 else [mat('f1',(.75,.16,.02)),mat('f2',(.85,.55,.05)),mat('f3',(.35,.01,.03))]
        o=dict(skin=mat('sk',s,.55),shirt=mat('sh',c,.9,.12,60,R.choice([None]*9+['check','hoops','stripe']),c2),trouser=mat('tr',R.choice([(.03,.05,.11),(.04,.04,.045),(.16,.13,.09),(.25,.25,.26)]),.9,.4,20),hair=mat('h',R.choice([(.02,.016,.014)]*5+[(.05,.028,.015),(.22,.21,.20)]),.45,.6,60),dark=D,lip=mat('l',(s[0]*.75,s[1]*.45,s[2]*.45),.5),pose=ps,fem=fem,w=R.uniform(.92,1.12),hairtype=R.choice(['long','long','bun']) if fem else R.choice(['short','short','short','cap','beard']),hat=mat('ht',R.choice(pal),.8),tilt=R.uniform(-.5,.5),tash=not fem and R.random()<.4,fold=1,glasses=R.random()<.22,long=R.random()<.35,flag=fl)
        if False: o['dup']=mat('dp',R.choice(PL),.8,.1,40)
        person(R,o)
        cd=bpy.data.cameras.new('c'); cd.type='ORTHO'; cd.ortho_scale=1.36; co=bpy.data.objects.new('c',cd); a=R.uniform(-.35,.35); el=-.10; tgt=Vector((0,0,1.44)); d=Vector((math.sin(a)*math.cos(el),-math.cos(a)*math.cos(el),math.sin(el)))*5; co.location=tgt+d; co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(co); sc.camera=co
        sc.render.filepath=OUT+'c/%02d.png'%i; bpy.ops.render.render(write_still=True)
else:      # one real model for marshals and pit crews: shape, normals and parts
    import struct, json, bmesh
    res=[]
    for k,ps in enumerate([('hip','hip'),('fold','fold'),('down','wave')]):
        reset(); R=random.Random(k); D=mat('dark',(.02,)*3); o=dict(skin=mat('skin',SK[1]),shirt=mat('suit',(1,1,1)),trouser=mat('suit2',(1,1,1)),hair=mat('dark2',(.02,)*3),dark=D,lip=mat('lip',(.2,.1,.08)),pose=ps,w=1.06,hairtype='helmet' if k==1 else 'cap',hat=mat('hat',(1,1,1)),long=1,glove=D)
        obs=person(R,o); dg=bpy.context.evaluated_depsgraph_get(); P=[];N=[];C=[]
        for ob in obs:
            if ob.name.startswith(('mouth','brow')): continue
            m=ob.data.materials[0].name.split('.')[0]; ev=ob.evaluated_get(dg); me=bpy.data.meshes.new_from_object(ev); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
            t=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(t); d=t.modifiers.new('d','DECIMATE'); n=len(me.polygons); want={'torso':190,'hips':36,'head':90}.get(ob.name.split('.')[0],26); d.ratio=min(1,want/n); bpy.context.view_layer.update(); dg2=bpy.context.evaluated_depsgraph_get(); q=t.evaluated_get(dg2).to_mesh(); q.calc_loop_triangles()
            code={'suit':0,'suit2':1,'skin':2,'dark':3,'dark2':3,'hat':4}[m]
            for tr in q.loop_triangles:
                for li,vi in zip(tr.loops,tr.vertices): v=q.vertices[vi].co; nn=q.corner_normals[li].vector if hasattr(q,'corner_normals') else q.vertices[vi].normal; nn=q.vertices[vi].normal; P+= [v.x,v.z,-v.y]; N+=[nn.x,nn.z,-nn.y]; C.append(code)
        res.append((P,N,C)); print('person',k,len(C)//3)
    with open(OUT+'people.bin','wb') as f:
        f.write(struct.pack('<4I',len(res),*[len(r[2]) for r in res]))
        for P,N,C in res:
            f.write(struct.pack('<%dh'%len(P),*[max(-32767,min(32767,int(x*15000))) for x in P])); 
        for P,N,C in res: f.write(struct.pack('<%db'%(len(N)),*[max(-127,min(127,int(x*127))) for x in N])); 
        for P,N,C in res: f.write(bytes(C))
