import sys; sys.argv=['x','none']
src=open('people.py').read().split("SK=[")[0]; exec(src)
import struct,bmesh
reset(); G=mat('g',(0,0,0)); K=mat('k',(1,1,1)); C=mat('c',(1,1,1))
obs=[]
def add(o,c): obs.append((o,c))
# game axes: x out, y up, z away from the driver; skin tool takes any axes
add(skin('palm',[(.172,-.052,-.052),(.172,-.026,-.034),(.171,.004,-.026),(.168,.028,-.024)],[(0,1),(1,2),(2,3)],[(.020,.016),(.024,.017),(.026,.017),(.020,.014)],G,1),0)
for j in range(4):
    y=.034-.0205*j; k=1-.10*abs(j-1.2); r=.0098*k
    add(skin('f%d'%j,[(.175,y-.004,-.024),(.179,y,.002),(.170,y,.026),(.147,y,.034),(.126,y,.026),(.118,y,.008)],[(i,i+1) for i in range(5)],[r*1.25,r*1.18,r*1.1,r,r*.95,r*.85],G,1),0)
    add(blob('n%d'%j,(.1845,y,-.004),(.0055,.0085,.012),K,12),1)
add(skin('th',[(.172,-.030,-.040),(.166,.002,-.046),(.153,.026,-.043),(.137,.040,-.036)],[(0,1),(1,2),(2,3)],[.015,.0135,.0118,.0095],G,1),0)
add(skin('cuff',[(.174,-.050,-.052),(.180,-.074,-.074),(.188,-.105,-.105)],[(0,1),(1,2)],[(.024,.021),(.030,.028),(.036,.034)],C,1),2)
dg=bpy.context.evaluated_depsgraph_get(); P=[];N=[];Q=[]
for o,c in obs:
    q=o.evaluated_get(dg).to_mesh(); q.calc_loop_triangles()
    for t in q.loop_triangles:
        for v in t.vertices: a=q.vertices[v]; P+=list(a.co); N+=list(a.normal); Q.append(c)
print('hand tris',len(Q)//3)
open('out/hand.bin','wb').write(struct.pack('<I',len(Q))+struct.pack('<%dh'%len(P),*[int(x*60000) for x in P])+struct.pack('<%db'%len(N),*[int(x*127) for x in N])+bytes(Q))
