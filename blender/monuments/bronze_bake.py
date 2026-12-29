import bpy,numpy as np,runpy
B=runpy.run_path('bake.py'); d=np.load('bronze.npz'); me=bpy.data.meshes.new('b'); me.from_pydata(d['V'].tolist(),[],d['F'].tolist()); o=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(o)
m=o.modifiers.new('d','DECIMATE'); m.ratio=20000/len(d['F']); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
V=np.array([v.co[:] for v in e.vertices]);F=np.array([t.vertices[:] for t in e.loop_triangles]); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); N=np.zeros_like(V); [np.add.at(N,F[:,k],fn) for k in range(3)]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
P=V[F].reshape(-1,3)*3.3; P[:,1]+=11.4; B['bake']('bronze',P,N[F].reshape(-1,3),np.zeros(len(P)),0,R=8.,ground=12.)
