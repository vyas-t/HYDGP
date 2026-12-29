# standing Buddha of Hussain Sagar, sculpted as a distance field (height 10), then meshed
import numpy as np
from skimage.measure import marching_cubes
h=.036; X=np.arange(-2.1,2.1,h);Y=np.arange(-.35,10.5,h);Z=np.arange(-1.3,1.75,h)
x,y,z=np.meshgrid(X,Y,Z,indexing='ij'); x=x.astype(np.float32);y=y.astype(np.float32);z=z.astype(np.float32)
def ell(cx,cy,cz,a,b,c): k0=np.sqrt(((x-cx)/a)**2+((y-cy)/b)**2+((z-cz)/c)**2); k1=np.sqrt(((x-cx)/a**2)**2+((y-cy)/b**2)**2+((z-cz)/c**2)**2); return k0*(k0-1)/np.maximum(k1,1e-4)
def cap(a,b,r1,r2=None,sz=1.):
    r2=r1 if r2 is None else r2; a=np.array(a);b=np.array(b);d=b-a; t=np.clip(((x-a[0])*d[0]+(y-a[1])*d[1]+(z-a[2])*d[2])/(d@d),0,1); return np.sqrt((x-a[0]-d[0]*t)**2+(y-a[1]-d[1]*t)**2+((z-a[2]-d[2]*t)/sz)**2)-(r1+(r2-r1)*t)
def su(a,b,k): q=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-q)+a*q-k*q*(1-q)
def ss(a,b,k): q=np.clip(.5-.5*(b+a)/k,0,1); return a*(1-q)-b*q+k*q*(1-q)
def st(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
def col(rows):  # elliptic column
    r=np.array(rows); rx=np.interp(y,r[:,0],r[:,1]);rz=np.interp(y,r[:,0],r[:,2]);oz=np.interp(y,r[:,0],r[:,3]); k=np.sqrt((x/rx)**2+((z-oz)/rz)**2); d=(k-1)*np.minimum(rx,rz)*.9; return np.maximum(d,np.maximum(r[0,0]-y,y-r[-1,0]))
sm=lambda v:v
body=col([[.42,.86,.50,.0],[1.,.84,.52,.0],[2.2,.86,.55,.02],[3.4,.93,.58,.03],[4.3,1.0,.62,.02],[5.0,.96,.59,.02],[5.7,.90,.55,.03],[6.5,.98,.60,.03],[7.2,1.06,.58,.0],[7.55,1.02,.50,-.02],[7.9,.72,.40,-.04],[8.15,.36,.32,-.04]])
body=su(body,cap((-.80,7.52,-.03),(.80,7.52,-.03),.40),.30)
body=su(body,cap((-.42,7.0,.32),(-.36,6.95,.34),.30),.35);body=su(body,cap((.42,7.0,.32),(.36,6.95,.34),.30),.35)
for s in(-1,1): body=su(body,cap((s*.40,3.9,.22),(s*.36,1.2,.16),.44,.34),.30)
# robe: long folds falling to the hem, and curved folds across the chest and belly
low=1-st(4.6,6.2,y); fr=np.maximum(z,0)
ph=x*15+.9*np.sin(y*.9)+1.2*np.sin(y*.45+x); f1=(np.abs(np.sin(ph*.5))**.7-.6)*.050*low*st(.4,1.4,y)*(.55+.45*st(.1,.6,np.abs(x)))
ph2=(y+.42*(x+.25)**2*1.3)*8.2; f2=(np.abs(np.sin(ph2*.5))**.7-.6)*.040*st(3.6,4.8,y)*(1-st(7.4,7.9,y))*(z>-.1)
ph3=(y+.55*x*x)*6.; f3=(np.abs(np.sin(ph3*.5))**.7-.6)*.030*st(1.0,2.0,y)*(1-st(3.6,4.6,y))*np.exp(-(x/.35)**2)*(z>0)
body=body-(f1+f2+f3)
# robe edge drawn over the left shoulder
eg=np.abs((x*.62+(y-7.1)*.52)-.10)-.045; band=np.maximum(body-.045,np.maximum(eg,np.maximum(5.9-y,.0-z))); body=np.minimum(body,band)
# hem
body=np.minimum(body,np.maximum(np.abs(body)-.05,np.maximum(.40-y,y-.60)))
# arms. right hand raised, palm out; left hand holding the robe
R=su(cap((-1.12,7.42,-.03),(-1.34,5.95,.10),.36,.31),cap((-1.34,5.95,.10),(-1.12,6.72,.82),.29,.20),.15)
hand=su(ell(-1.10,7.12,.90,.21,.27,.10),cap((-1.12,6.70,.82),(-1.11,6.95,.88),.15,.16),.12)
for i,(dx,l) in enumerate([(-.135,.36),(-.045,.44),(.045,.42),(.135,.32)]): hand=su(hand,cap((-1.10+dx,7.28,.91),(-1.10+dx*1.12,7.30+l,.90),.056,.043),.03)
hand=su(hand,cap((-.93,7.02,.93),(-.80,7.28,1.0),.06,.045),.05)
L=su(cap((1.12,7.42,-.03),(1.36,5.9,.05),.36,.31),cap((1.36,5.9,.05),(1.12,5.15,.72),.29,.19),.15)
lh=su(ell(1.08,5.00,.80,.15,.20,.16),cap((1.02,4.96,.92),(1.16,4.92,.92),.10),.06)
arms=np.minimum(R,L); pa=np.abs(np.sin((y*1.0+z*.7+np.abs(x)*.3)*7.))**.7; arms=arms-(pa-.6)*.035*st(5.4,6.2,y+.6*(x<0))
# cloth hanging from both forearms
def sheet(s,y0,y1,xc,zc,w):
    wv=.055*np.sin(z*17+y*.7)+.03*np.sin(z*31); dx=np.abs(x-s*(xc-.10*(y0-y)/(y0-y1))-wv)-.055; zc2=zc-.25*(y0-y)/(y0-y1); return np.maximum(dx,np.maximum(np.abs(z-zc2)-w*(1-.25*(y0-y)/(y0-y1)),np.maximum(y1+.25*np.abs(np.sin(z*5))-y,y-y0)))*.8
cl=np.minimum(sheet(-1,6.0,2.3,1.28,.36,.42),sheet(1,5.6,1.7,1.24,.40,.44))
d=su(body,arms,.10); d=su(d,cl,.09); d=su(d,hand,.04); d=su(d,lh,.04)
# head
head=ell(0,9.02,.03,.475,.62,.54); head=su(head,ell(0,8.72,.13,.33,.36,.36),.18); head=su(head,cap((0,8.0,-.04),(0,8.5,-.02),.30,.27),.10)
fx=np.abs(x); head=ss(head,ell(0,9.06,.70,.60,.075,.20),.10)                        # brow line
for s in(-1,1): head=su(head,ell(s*.185,9.00,.440,.125,.052,.085),.05); head=ss(head,cap((s*.10,8.975,.60),(s*.27,8.975,.55),.018),.02); head=su(head,ell(s*.23,8.78,.36,.15,.14,.12),.10); head=su(head,ell(s*.49,8.88,-.02,.055,.33,.13),.04)
nose=su(cap((0,9.08,.53),(0,8.84,.63),.040,.062),ell(0,8.815,.615,.095,.05,.06),.04); head=su(head,nose,.05); head=su(head,ell(0,8.655,.50,.135,.030,.075),.03); head=su(head,ell(0,8.60,.485,.11,.030,.075),.03); head=ss(head,cap((-.12,8.628,.585),(.12,8.628,.585),.010),.012); head=su(head,ell(0,8.44,.42,.12,.09,.10),.07)
hair=ell(0,9.14,-.03,.525,.60,.56); hl=9.22+.05*np.cos(x*6)-.9*np.maximum(0,.36-z)*1.0; hair=np.maximum(hair,np.maximum(8.62-y,(hl-y)*.8)); hair=np.minimum(hair,np.maximum(ell(0,9.66,-.05,.27,.25,.28),9.5-y)); 
u=np.arctan2(x,z)*7.2;v=y*13; hair=hair-.030*np.maximum(0,np.cos(u*2+np.pi*(np.floor(v/np.pi)%2)))*np.abs(np.sin(v)); hair=su(hair,ell(0,9.62,-.05,.25,.26,.27)-.02*np.maximum(0,np.cos(u*2))*np.abs(np.sin(v)),.03)
head=np.minimum(head,hair); head=su(head,cap((0,9.9,-.05),(0,10.06,-.05),.07,.02),.05); head=ss(head,cap((-.3,8.22,.24),(.3,8.22,.24),.012),.02)
d=su(d,head,.06)
# feet and lotus seat
for s in(-1,1): d=su(d,ell(s*.36,.30,.42,.22,.17,.42),.05); 
for s in(-1,1):
    for k in range(5): d=su(d,ell(s*(.36+(k-2)*.075),.22,.80-.03*abs(k-1.6),.045,.055,.08),.02)
d=np.minimum(d,np.maximum(np.sqrt(x*x+(z*1.12)**2)-1.14,np.abs(y-.02)-.13))
d=d+.004*np.sin(x*9+y*5)*np.sin(z*8-y*3)
V,F,N,_=marching_cubes(d.astype(np.float32),0,spacing=(h,h,h)); V+=[X[0],Y[0],Z[0]]; print(len(V),len(F))
np.savez('buddha.npz',V=V,F=F)
