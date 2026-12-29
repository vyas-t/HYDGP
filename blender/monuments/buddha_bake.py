import bpy,numpy as np,runpy
B=runpy.run_path('bake.py'); d=np.load('buddha.npz'); me=bpy.data.meshes.new('b'); me.from_pydata(d['V'].tolist(),[],d['F'].tolist()); o=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(o)
m=o.modifiers.new('d','DECIMATE'); m.ratio=.26; e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
V=np.array([v.co[:] for v in e.vertices]);F=np.array([t.vertices[:] for t in e.loop_triangles]); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); N=np.zeros_like(V); [np.add.at(N,F[:,k],fn) for k in range(3)]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
c=(N*(V-V.mean(0))).sum(1).mean(); print('outward',c)
if c<0: F=F[:,::-1]; N=-N
s=4.43; P=V[F].reshape(-1,3)*s; P[:,1]+=23.3; Q=N[F].reshape(-1,3); p,n,t=B['raw']('pedestal.raw')
# the figure needs no further cutting, the pedestal does
def cut(p,n,t,L):
    A=np.concatenate([n,t[:,None]],1);out=[];st=[(p[i:i+3],A[i:i+3]) for i in range(0,len(p),3)]
    while st:
        q,a=st.pop(); e=[float(np.linalg.norm(q[(k+1)%3]-q[k])) for k in range(3)]; k=int(np.argmax(e))
        if e[k]>L: i,j,c=k,(k+1)%3,(k+2)%3; m=(q[i]+q[j])/2; r=(a[i]+a[j])/2; st+= [(np.array([q[i],m,q[c]]),np.array([a[i],r,a[c]])),(np.array([m,q[j],q[c]]),np.array([r,a[j],a[c]]))]
        else: out.append((q,a))
    p=np.concatenate([o[0] for o in out]);a=np.concatenate([o[1] for o in out]); return p,a[:,:3],a[:,3]
p,n,t=cut(p,n,t,7.)
B['bake']('buddha',np.concatenate([P,p]),np.concatenate([Q,n]),np.concatenate([np.zeros(len(P)),t]),0,R=10.,ground=1.8)
