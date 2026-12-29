# a person in race overalls with bones, for the celebration scenes: cap version and helmet version
import sys; sys.argv=['x','none']
src=open('people.py').read().split("SK=[(")[0]; exec(src)
import struct,json,base64,bmesh,numpy as np
def build(kind):
    reset(); suit=mat('suit',(1,1,1)); sk=mat('skin',(.4,.2,.1)); D=mat('dark',(.02,)*3); hat=mat('hat',(1,1,1)); hair=mat('hair',(.02,)*3); lip=mat('lip',(.2,.1,.1)); white=mat('white',(1,1,1))
    ob=[skin('torso',[(0,0,.90),(0,0,1.02),(0,-.005,1.18),(0,0,1.34),(0,.01,1.425),(0,.008,1.480)],[(i,i+1) for i in range(5)],[(.172,.130),(.166,.126),(.176,.130),(.196,.134),(.132,.094),(.080,.078)],suit)]
    for s in (-1,1):
        S=(s*.185,.01,1.395); E=(s*.355,.01,1.175); H=(s*.500,-.01,.975)
        ob.append(skin('slv',[(s*.06,.005,1.40),S,((S[0]+E[0])/2,.01,1.285),E,((E[0]+H[0])/2,0,1.075),H],[(i,i+1) for i in range(5)],[.080,.078,.070,.062,.056,.044],suit))
        ob.append(skin('leg',[(s*.070,0,.93),(s*.090,.0,.86),(s*.100,-.008,.50),(s*.105,.018,.10),(s*.106,.020,.035)],[(0,1),(1,2),(2,3),(3,4)],[.112,.110,.082,.070,.074],suit))
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); bm=bmesh.new()
    for q in ob: bm.from_mesh(q.evaluated_get(dg).to_mesh())
    me=bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); [bpy.data.objects.remove(q) for q in ob]
    T=bpy.data.objects.new('body',me); bpy.context.scene.collection.objects.link(T); me.materials.append(suit)
    m=T.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.010; m.use_smooth_shade=True; m=T.modifiers.new('s','SMOOTH'); m.iterations=9; m.factor=.55
    tx=bpy.data.textures.new('fo','CLOUDS'); tx.noise_scale=.085; tx.noise_depth=2; m=T.modifiers.new('d','DISPLACE'); m.texture=tx; m.strength=.036; m.mid_level=.5; m.texture_coords='GLOBAL'
    parts=[(T,0,2700)]
    parts.append((skin('neck',[(0,.012,1.40),(0,.004,1.50),(0,-.004,1.60)],[(0,1),(1,2)],[.092,.082,.084],D),3,90))
    for s in (-1,1):
        H=Vector((s*.500,-.01,.975)); d=Vector((s*.145,-.02,-.20)).normalized(); f=Vector((0,-1,0)); u=d.cross(f)
        vs=[H-d*.03,H+d*.02,H+d*.075]; ed=[(0,1),(1,2)]; rr=[.034,(.030,.040),(.022,.043)]
        for k in range(4): b=len(vs); o=f*((k-1.5)*.020); L=[.072,.080,.076,.060][k]; vs+= [H+d*.082+o, H+d*(.082+L*.55)+o+u*s*.008, H+d*(.082+L)+o+u*s*.026]; ed+=[(2,b),(b,b+1),(b+1,b+2)]; rr+=[.0105,.010,.0085]
        b=len(vs); vs+=[H+d*.035+f*.036,H+d*.072+f*.058]; ed+=[(1,b),(b,b+1)]; rr+=[.013,.010]
        parts.append((skin('hand',vs,ed,rr,D,1),5,170))
        parts.append((skin('shoe',[(s*.105,.030,.150),(s*.105,.045,.052),(s*.108,-.02,.052),(s*.118,-.160,.036)],[(0,1),(1,2),(2,3)],[(.050,.050),(.050,.052),(.052,.052),(.048,.034)],D,2),3,70))
    hz=1.612
    if kind=='cap':
        parts.append((blob('head',(0,-.012,hz),(.083,.102,.122),sk,40,headfn),2,420))
        for s in (-1,1):
            parts.append((blob('ear',(s*.080,.005,hz-.005),(.012,.022,.032),sk,10),2,30)); parts.append((blob('eye',(s*.031,-.0955,hz+.009),(.0135,.008,.0070),white,10),6,24)); parts.append((blob('iris',(s*.031,-.1015,hz+.009),(.0062,.0035,.0062),D,8),3,14)); parts.append((blob('brow',(s*.031,-.100,hz+.030),(.021,.008,.0045),hair,8),3,16))
        parts.append((blob('mouth',(0,-.108,hz-.058),(.027,.010,.011),lip,12),7,24)); parts.append((blob('teeth',(0,-.1135,hz-.0545),(.020,.006,.0045),white,10),6,16))
        def hairf(c):
            if c.y<-.1 and c.z<.42: c.y=-.1+(c.y+.1)*.2; c.x*=.96
            if c.z<-.45: c.z=-.45+(c.z+.45)*.2
        parts.append((blob('hair',(0,.014,hz+.018),(.091,.108,.118),hair,20,hairf),3,150))
        parts.append((blob('cap',(0,0,hz+.055),(.097,.115,.085),hat,24,lambda c:setattr(c,'z',max(c.z,-.1))),4,150)); parts.append((blob('peak',(0,-.130,hz+.047),(.068,.080,.007),hat,18),4,70))
    else:
        def hf(c):
            if c.z<-.5: c.z=-.5+(c.z+.5)*.45
            if c.y<0 and c.z<-.1: c.y*=1.10
        parts.append((blob('helm',(0,-.006,hz+.012),(.126,.150,.142),hat,48,hf),4,900))
    P=[];N=[];C=[];B=[];W=[]
    # bones: hips 0, chest 1, head 2, armL 3, foreL 4, armR 5, foreR 6, thighL 7, shinL 8, thighR 9, shinR 10. L is +x
    def sm(a,b,x): t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
    def wt(v,name):
        x,z=v.x,v.z; a=abs(x); L=x>0
        if name in('head','ear','eye','iris','brow','mouth','teeth','hair','cap','peak','helm'): return 2,2,0
        if name=='neck': return 1,2,sm(1.46,1.54,z)
        if name=='hand': return (4 if L else 6),0,0
        if name=='shoe': return (8 if L else 10),0,0
        ax,az=a-.185,z-1.395; t=(ax*.170+az*-.220)/(.170**2+.220**2) # along the upper arm
        px,pz=.185+.170*t,1.395-.220*t; dist=math.hypot(a-px,z-pz)
        if a>.20 and z>.90 and a-.19>(1.40-z)*.38 or (a>.17 and z>1.30):
            if t<.55: return 1,(3 if L else 5),sm(-.12,.24,t)
            return (3 if L else 5),(4 if L else 6),sm(.86,1.14,t)
        if z<.98 and z>.70: return 0,(7 if L else 9),sm(.96,.82,z)*sm(0,.035,a)if z<.98 else 0
        if z<=.70: return (7 if L else 9),(8 if L else 10),sm(.56,.44,z)
        return 0,1,sm(1.0,1.2,z)
    def sm2(*a): return sm(*a)
    for o,code,want in parts:
        bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
        t=bpy.data.objects.new('q',me); bpy.context.scene.collection.objects.link(t); d=t.modifiers.new('d','DECIMATE'); d.ratio=min(1,want/len(me.polygons)); bpy.context.view_layer.update(); q=t.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); q.calc_loop_triangles()
        nm=o.name.split('.')[0]
        for tr in q.loop_triangles:
            for vi in tr.vertices:
                v=q.vertices[vi].co; n=q.vertices[vi].normal; b0,b1,w=wt(v,nm); P+=[v.x,v.z,-v.y]; N+=[n.x,n.z,-n.y]; C.append(code); B+=[b0,b1]; W.append(w)
    print(kind,len(C)//3); return P,N,C,B,W
out=[]
P,N,C,B,W=build('helm'); n=len(C); b=struct.pack('<I',n)+np.clip(np.array(P)*15000,-32767,32767).astype('<i2').tobytes()+(np.array(N)*127).astype('i1').tobytes()+bytes(C)+bytes(B)+(np.array(W)*255).astype('u1').tobytes(); json.dump({'v':[base64.b64encode(b).decode()]},open('../game/mdl/crew.json','w'))