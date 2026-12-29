import bpy,json,numpy as np,base64,sys
from multiprocessing import Pool
from mathutils.bvhtree import BVHTree
from mathutils import Vector
D=json.load(open('out/car.json')); R=np.random.default_rng(1)
N=40; k=np.arange(N)+.5; ph=np.arccos(1-k/N); th=np.pi*(1+5**.5)*k   # hemisphere about +z, cosine handled by weight
S=np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],1)
def bvh(car):
    V=[];F=[];o=0
    for m in car:
        v=np.array(m['p']).reshape(-1,3)/1e4; f=np.array(m['i']).reshape(-1,3)+o; V.append(v);F.append(f);o+=len(v)
    V.append(np.array([[-9,0,-9],[9,0,-9],[9,0,9],[-9,0,9]])); F.append(np.array([[o,o+1,o+2],[o,o+2,o+3]]))
    return BVHTree.FromPolygons(np.concatenate(V).tolist(),np.concatenate(F).tolist(),all_triangles=True)
T=None
def work(a):
    p,n=a; out=[]
    for P,Nn in zip(p,n):
        l=np.linalg.norm(Nn)
        if l<.1: out.append(0); continue
        Nn=Nn/l; t=np.cross(Nn,[0,1,0] if abs(Nn[1])<.9 else [1,0,0]); t/=np.linalg.norm(t); b=np.cross(Nn,t); d=S[:,:1]*t+S[:,1:2]*b+S[:,2:]*Nn; o=Vector(P+Nn*.005); s=0;w=0
        for q,c in zip(d.tolist(),S[:,2]):
            h=T.ray_cast(o,Vector(q),.9); w+=c
            if h[0] is not None: s+=c*max(0,1-h[3]/.9)**.7
        out.append(int(255*min(1,s/w)))
    return out
res={}
for name in ['hi']+sorted(x for x in D if x!='hi'):
    todo=[m for m in D[name] if m['k'] not in res]
    if not todo: continue
    T=bvh(D[name]); ps=[];ns=[]
    for m in todo: ps.append(np.array(m['p']).reshape(-1,3)/1e4); ns.append(np.array(m['n']).reshape(-1,3)/1e4)
    P=np.concatenate(ps);NN=np.concatenate(ns); U,ix,inv=np.unique(np.round(np.concatenate([P*2000,NN*8],1)).astype(int),axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    ch=np.array_split(ix,64)
    with Pool(4) as pool: r=sum(pool.map(work,[(P[c],NN[c]) for c in ch]),[])
    A=np.array(r)[inv]; o=0; print(name,len(P),len(U),A.mean(),flush=True)
    for m,q in zip(todo,ps): res[m['k']]=base64.b64encode(A[o:o+len(q)].astype(np.uint8).tobytes()).decode(); o+=len(q)
json.dump(res,open('../game/mdl/carao.json','w'))
