# contact shading per vertex, then pack: positions int16, normals int8, shade and tone uint8, index
import sys,numpy as np,json,base64,time
from mathutils.bvhtree import BVHTree
from mathutils import Vector
def split(P,T,L):   # cut long edges so shading has somewhere to live
    out=[];st=[(P[i:i+3],T[i:i+3]) for i in range(0,len(P),3)]
    while st:
        p,t=st.pop(); e=[np.linalg.norm(p[(k+1)%3]-p[k]) for k in range(3)]; k=int(np.argmax(e))
        if e[k]>L:
            a,b,c=k,(k+1)%3,(k+2)%3; m=(p[a]+p[b])/2; st.append((np.array([p[a],m,p[c]]),t)); st.append((np.array([m,p[b],p[c]]),t))
        else: out.append((p,t))
    return np.concatenate([o[0] for o in out]),np.concatenate([o[1] for o in out])
def bake(name,P,N,T,L,R=9.,rays=64,ground=0.):
    t0=time.time(); A=np.concatenate([N,T[:,None]],1)
    if L:
        # carry normals through the split by barycentric interpolation
        idx=[];st=[(P[i:i+3],A[i:i+3]) for i in range(0,len(P),3)]
        while st:
            p,a=st.pop(); e=[float(np.linalg.norm(p[(k+1)%3]-p[k])) for k in range(3)]; k=int(np.argmax(e))
            if e[k]>L:
                i,j,c=k,(k+1)%3,(k+2)%3; m=(p[i]+p[j])/2; n=(a[i]+a[j])/2; st.append((np.array([p[i],m,p[c]]),np.array([a[i],n,a[c]]))); st.append((np.array([m,p[j],p[c]]),np.array([n,a[j],a[c]])))
            else: idx.append((p,a))
        P=np.concatenate([o[0] for o in idx]);A=np.concatenate([o[1] for o in idx])
    N=A[:,:3]/np.maximum(np.linalg.norm(A[:,:3],axis=1,keepdims=True),1e-9);T=A[:,3]
    # weld
    key=np.concatenate([np.round(P*400),np.round(N*40),T[:,None]],1).astype(np.int32); u,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); VP=P[first];VN=N[first];VT=T[first]; I=inv.reshape(-1,3); I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]
    tree=BVHTree.FromPolygons([tuple(p) for p in VP],[tuple(map(int,i)) for i in I]); 
    k=np.arange(rays)+.5; ph=np.arccos(1-2*k/rays); th=np.pi*(1+5**.5)*k; D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
    G=(VT//16).astype(int); VT=VT%16
    if G.max()>0:
        order=np.concatenate([np.flatnonzero(G[I[:,0]]==1),np.flatnonzero(G[I[:,0]]==2)]); n1=int((G[I[:,0]]==1).sum()); I=I[order]; uq,iv=np.unique(I,return_inverse=True); VP=VP[uq];VN=VN[uq];VT=VT[uq]; I=iv.reshape(-1,3)
    else: n1=0
    ao=np.zeros(len(VP))
    for i,(p,n) in enumerate(zip(VP,VN)):
        d=D+n; d/=np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6); o=Vector(p+n*.03); s=0.
        for q in d:
            if p[1]>ground and q[1]<-.05 and (p[1]-ground)/-q[1]<R: s+=.55*(1-((p[1]-ground)/-q[1]/R)); continue
            h=tree.ray_cast(o,Vector(q),R)
            if h[0] is not None: s+=1-(h[3]/R)**.7
        ao[i]=1-s/rays
    S=30000/np.abs(VP).max(); b=b''.join([np.array([len(VP),len(I),n1],np.uint32).tobytes(),np.array([S],np.float32).tobytes(),np.round(VP*S).astype('<i2').tobytes()+b'\0'*(len(VP)*6%4),I.astype('<u4' if len(VP)>65535 else '<u2').tobytes()+b'\0'*(0 if len(VP)>65535 else len(I)*6%4),np.round(VN*127).astype('i1').tobytes(),np.round(ao.clip(0,1)*255).astype('u1').tobytes(),VT.astype('u1').tobytes()])
    json.dump({'b64':base64.b64encode(b).decode()},open(f'../../game/mdl/{name}.json','w'),separators=(',',':')); print(name,len(VP),'verts',len(I),'tris',n1,len(b)//1024,'KB ao',ao.min(),ao.mean(),round(time.time()-t0),'s')
def raw(f):
    b=open(f,'rb').read(); n=int(np.frombuffer(b,np.uint32,1)[0]); a=np.frombuffer(b,np.float32,offset=4).astype(float); return a[:n*3].reshape(-1,3),a[n*3:n*6].reshape(-1,3),a[n*6:n*7]
if __name__=='__main__':
    for a in sys.argv[1:]: n,L=a.split(':'); bake(n,*raw(n+'.raw'),float(L))
