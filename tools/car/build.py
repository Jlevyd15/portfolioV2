# Builds the GTI: cuts the measured body into panels, glass and lamps along the traced outlines, then adds the detail parts.
# Needs numpy, scipy, scikit-image, shapely and mapbox_earcut. Lengths in metres: s back from the nose, y up, z to the car's right.
from base import *; from clip import *; import json,sys,time
t0=time.time(); FINE='-f' in sys.argv
C={k:np.abs(np.array(v)) for k,v in json.load(open('curves.json')).items()}
f=lambda p:B.sdf(p[:,0],p[:,1],p[:,2],bare=True)
PAINT,GLASS,BLACK,SATIN,LENS,DARK,CHROME,RED,LEDW,LEDR,TAIL,MESH,RUBBER,AMBER,PLATE,REFL,SEAT,ALU,BRAKE=range(19)
parts=[]
def nrm(v,F=f,e=.0015): n=grad(v,F,e); return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def add(mat,v,t,n=None,F=None):
    if not len(t): return
    u,i=np.unique(t,return_inverse=True); v2=v[u]; n2=n[u] if n is not None else nrm(v2,F or f)
    parts.append((mat,v2,n2,i.reshape(t.shape)))
def facet(mat,v,t,ang=35):   # normals from faces, smoothed only below an angle
    P=v[t]; fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-12)
    key=np.round(P.reshape(-1,3)*2e4).astype(np.int64); _,k=np.unique(key,axis=0,return_inverse=True); k=k.ravel(); c=np.repeat(fn,3,0)
    order=np.argsort(k); n=c.copy(); s=np.r_[0,np.flatnonzero(np.diff(k[order]))+1,len(k)]
    for a,b in zip(s[:-1],s[1:]):
        ix=order[a:b]; D=c[ix]@c[ix].T>np.cos(np.radians(ang)); n[ix]=D@c[ix]
    n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12); parts.append((mat,P.reshape(-1,3),n,np.arange(len(P)*3).reshape(-1,3)))
# ---- base surface, right half
v,t=mesh(f,(-.03,.1,0),(4.34,1.5,.96),.0125 if FINE else .02); v[np.abs(v[:,2])<1e-3,2]=0
m=M(v,t)
s_=lambda v:v[:,0]; 
UF=lambda v:np.stack([v[:,2]+v[:,0],v[:,1]],1)       # front corner unrolled
UR=lambda v:np.stack([v[:,2]+4.26-v[:,0],v[:,1]],1)  # rear corner unrolled
US=lambda v:v[:,:2]
UZ=lambda v:v[:,[2,1]]
def cen(v,t): return v[t].mean(1)
def field(U,P,v,closed=True):
    Q=U(v); lo,hi=P.min(0)-.12,P.max(0)+.12; k=((Q>lo)&(Q<hi)).all(1); d=np.full(len(v),.5); e=None if closed else np.ones(len(v))
    if closed: d[k]=polydist(P,Q[k])
    else: d[k],e[k]=polydist(P,Q[k],False)
    # turn the flattened distance into a distance along the surface
    near=np.abs(d)<.06; w=v[near]; n=nrm(w); g=np.stack([((polydist(P,U(w+k),closed) if closed else polydist(P,U(w+k),False)[0])-(polydist(P,U(w-k),closed) if closed else polydist(P,U(w-k),False)[0]))/2e-3 for k in np.eye(3)*1e-3],1)
    g-=(g*n).sum(1,keepdims=True)*n; l=np.clip(np.linalg.norm(g,axis=1),.3,3); d[near]/=l; return (d,e) if not closed else d
patch={}
def cut(name,U,P,scope,off=0,n=240,s=.006):
    """take a closed region out of the body"""
    P=smooth(P,n,True,s); mk=scope(cen(m.v,m.t)); d=field(U,P,m.v)-off
    v2,I,O,_=split(m,d,mk); m.v,m.t=v2,O; patch[name]=I; return P
def recut(name,U,P,off,new):  # split a patch again
    q=M(m.v,patch[name]); d=field(U,P,m.v)-off; v2,I,O,_=split(q,d); m.v=v2; patch[new]=I; patch[name]=O
gaps=[]
def gap(U,P,scope,w=.0021,n=120,s=.012,bev=.0045,sub=None):
    """an open shut line: a slot with rolled edges"""
    P=smooth(P,n,False,s); 
    for o in (-bev,-w,w,bev):
        mk=scope(cen(m.v,m.t)); d,e=field(U,P,m.v,False); bad=e>0; mk&=~bad[m.t].any(1)&(np.abs(d[m.t]).min(1)<.05)
        v2,I,O,_=split(m,d-o,mk); m.v=v2; m.t=np.vstack([I,O])
    d,e=field(U,P,m.v,False); T=m.t; mk=scope(cen(m.v,T))&(np.abs(d[T]).max(1)<=w+4e-4)&~(e[T]>0).any(1)
    patch['g%d'%len(gaps)]=T[mk]; m.t=T[~mk]; gaps.append((U,P,scope,w,bev))
Sd=lambda c:c[:,2]>.5
Fr=lambda c:(c[:,0]<.75)&(c[:,1]<.86)
Rr=lambda c:(c[:,0]>3.6)
F2=lambda n:np.stack([C[n][:,2]+C[n][:,0],C[n][:,1]],1)
R2=lambda n:np.stack([C[n][:,2]+4.26-C[n][:,0],C[n][:,1]],1)
S2=lambda n:C[n][:,:2]
# wheel openings
ang=np.linspace(0,2*np.pi,240,endpoint=False)
for i,(cx,cy,r) in enumerate([(.872,.312,.357),(3.497,.312,.355)]):
    P=np.stack([cx+r*np.cos(ang),cy+r*np.sin(ang)],1); mk=lambda c:c[:,2]>.35
    v2,I,O,_=split(m,polydist(P,US(m.v)),mk(cen(m.v,m.t))); m.v,m.t=v2,O
# below the bumpers and sills
def yline(v): return np.interp(v[:,0],[0,.3,.6,1.1,1.3,3.1,3.6,3.85,4.0,4.3],[.17,.165,.165,.165,.165,.165,.2,.22,.24,.30])
v2,I,O,_=split(m,yline(m.v)-m.v[:,1]); m.v,m.t=v2,I
# glass
D_=S2('dlo')[:-1].copy(); D_[:,0]+=np.clip((D_[:,0]-3.15)/.285,0,1)*np.interp(D_[:,1],[1.0,1.1,1.35],[.026,.026,.010])
dlo=cut('side',US,D_,lambda c:(c[:,2]>.5)&(c[:,1]>.88),n=300)
ws=np.array([(0,1.349),(.2,1.346),(.43,1.336),(.545,1.312),(.585,1.285),(.62,1.21),(.66,1.08),(.686,1.006),(.675,.997),(.60,.995),(.42,.995),(.2,.995),(0,.995)])
ws=np.vstack([ws,ws[::-1][1:-1]*[-1,1]]); cut('ws',UZ,ws,lambda c:(c[:,0]>.95)&(c[:,0]<2.0),n=400,s=.008)
cw_=np.array([(1.052,0),(1.060,.12),(1.097,.30),(1.160,.50),(1.226,.61),(1.262,.645),(1.300,.655)]); cw_=smooth(cw_,60,False,.01); cw_=np.vstack([cw_[::-1]*[1,-1],cw_[1:],[(1.45,.655),(1.45,-.655)]])   # the well between the hood's rear edge and the glass
cut('cowl',lambda v:v[:,[0,2]],cw_,lambda c:(c[:,1]>.93)&(c[:,1]<1.02)&(c[:,2]<.72),n=500,s=0)
rg=np.array([(0,1.305),(.3,1.305),(.50,1.330),(.548,1.318),(.570,1.290),(.596,1.215),(.622,1.143),(.645,1.065),(.660,1.012),(.655,1.004),(.6,1.004),(.36,1.004),(0,1.004)])
rg=np.vstack([rg,rg[::-1][1:-1]*[-1,1]]); cut('rg',UZ,rg,lambda c:(c[:,0]>3.7)&(c[:,1]>.98),n=400,s=.004)
def slice_(U,k,cs,scope):   # finer rows of triangles where a small shape will be cut
    for c in cs: v2,I,O,_=split(m,U(m.v)[:,k]-c,scope(cen(m.v,m.t))); m.v=v2; m.t=np.vstack([I,O])
for c in(-.016,-.008,-.003,.003,.008,.016):   # and along the fold in the hood
    v2,I,O,_=split(m,m.v[:,2]-B.crease(m.v[:,0])-c,(lambda q:(q[:,0]<1.2)&(q[:,0]>.06)&(q[:,1]>.66))(cen(m.v,m.t))); m.v=v2; m.t=np.vstack([I,O])
slice_(UF,1,np.arange(.200,.47,.006),lambda c:Fr(c)&(c[:,2]+c[:,0]>.58)); slice_(UR,1,np.arange(.385,.455,.006),lambda c:Rr(c)&(c[:,2]>.55))
sun=smooth(np.array([(1.965,-.50),(1.965,.50),(2.03,.535),(2.70,.525),(2.735,.49),(2.735,-.49),(2.70,-.525),(2.03,-.535)]),300,True,.012)
cut('sun',lambda v:v[:,[0,2]],sun,lambda c:c[:,1]>1.25,n=300,s=0)
# lamps, grilles
hl=cut('hl',UF,F2('hl')[:-1],Fr,n=300,s=.0035)
gt=F2('grT');gl=F2('grL'); G_=np.vstack([gt,gl[::-1]]); G_[0,0]+=.03;G_[-1,0]+=.03
G_=np.vstack([[[-.1,.667]],gt[::-1],[[.56,.662],[.56,.60]],gl,[[-.1,.584]]]); cut('gr',UF,G_,Fr,n=300,s=.004)
lt=F2('lgT')[::-1]; lo=np.vstack([[[-.1,.404]],lt,[[.62,.372],[.565,.330],[.54,.298],[.52,.270],[.49,.259],[.36,.258],[.2,.264],[-.1,.266]]]); lo=cut('lg',UF,lo,Fr,n=300,s=.004)
fgi=np.array([(.711,.4185),(.85,.426),(.983,.431),(1.085,.429),(1.106,.418),(1.120,.375),(1.130,.329),(1.136,.273),(1.126,.241),(1.108,.219),(1.081,.2095),(.878,.2115),(.72,.211),(.665,.215),(.625,.235),(.600,.270),(.588,.312),(.600,.330),(.642,.372),(.670,.395)])   # fog light: pocket
fgo=np.array([(.7105,.4183),(.697,.4195),(.744,.441),(.834,.457),(.980,.468),(1.121,.470),(1.170,.455),(1.188,.430),(1.203,.368),(1.218,.288),(1.215,.246),(1.192,.208),(1.162,.186),(1.090,.185),(.95,.193),(.82,.203),(.74,.2085),(.878,.2110),(1.081,.2090),(1.108,.2185),(1.1265,.2405),(1.1365,.273),(1.1305,.329),(1.1205,.375),(1.1065,.4185),(1.0855,.4295),(.983,.4315),(.85,.4265)])   # and its surround
slice_(UF,0,np.arange(.60,1.14,.009),lambda c:Fr(c)&(c[:,1]<.47)&(c[:,1]>.19))
fgi=cut('pocket',UF,fgi,Fr,n=300,s=.003); fgo=cut('fog',UF,fgo,Fr,n=400,s=.0015)
lip=np.vstack([[[-.1,.224],[.10,.222],[.3,.213]],F2('lipT')[::-1][3:-1],[[1.27,.200],[1.27,.10],[-.1,.10]]]); cut('lip',UF,lip,Fr,n=300,s=.006)
# rear
tl=cut('tl',UR,np.array([(1.256,.793),(1.072,.943),(1.052,.956),(1.02,.960),(.95,.960),(.80,.958),(.757,.956),(.65,.945),(.54,.928),(.485,.905),(.455,.878),(.447,.856),(.468,.838),(.53,.824),(.60,.813),(.70,.800),(.757,.796),(.95,.795),(1.10,.792),(1.244,.787)]),Rr,n=300,s=.005)
rf=cut('rf',UR,R2('refl')[:-1],Rr,n=160,s=.004)
df=np.array([(-.1,.383),(.21,.379),(.34,.373),(.48,.369),(.60,.362),(.70,.355),(.78,.345),(.88,.318),(.96,.288),(1.02,.272),(1.12,.262),(1.26,.252),(1.40,.24),(1.4,.05),(-.1,.05)]); cut('df',UR,df,Rr,n=300,s=.008)
dhp=np.array([(-.1,.352),(.36,.340),(.40,.325),(.36,.285),(-.1,.290)])
sill=np.array([(1.18,.222),(2.0,.226),(3.2,.226),(3.2,.05),(1.18,.05)]); cut('sill',US,sill,lambda c:(c[:,2]>.5)&(c[:,0]>1.0)&(c[:,0]<3.3),n=200,s=.004)
# shut lines
gf=S2('gapF'); gap(US,np.vstack([[[1.405,.90]],gf[1:-2],[[1.372,.29],[1.40,.262]],S2('doorbot')[3:]]),Sd,s=.014,n=160)
gap(US,np.vstack([S2('gapB'),[[2.40,.274]]]),Sd,s=.02)
gr=np.array([(3.443,1.01),(3.428,.988),(3.315,.820),(3.207,.652),(3.117,.526),(3.046,.438),(2.993,.374),(2.945,.322),(2.93,.292)]); gap(US,gr,Sd,s=.02,n=140)
UH=lambda v:np.stack([v[:,0],v[:,2]-v[:,1]],1); hd=UH(C['hood']); gap(UH,np.vstack([[[1.29,.70-.962]],hd,[[.36,.70-.752]]]),lambda c:(c[:,1]>.70)&(c[:,0]<1.35),s=.02)
gap(UF,np.vstack([[[1.62,.624]],F2('bgap'),[[1.27,.63]]]),Fr,s=.006)
gt_=R2('gate'); gt_=C['gate'][:,[2,1]]; gt_=gt_[gt_[:,1]<.80]; gap(UZ,np.vstack([gt_[0]*[1,0]+[[0,.803]],gt_[:-1],[[.04,.604],[-.02,.604]]]),lambda c:(c[:,0]>3.9),s=.016,n=180,w=.0026)
gap(UR,np.array([(.985,1.012),(1.000,.990),(1.030,.968),(1.047,.950)]),Rr,s=.004,n=30,w=.0024)   # hatch, from the glass to the lamp
gap(UR,np.vstack([[[1.24,.80]],R2('rgap'),[[1.49,.605]]]),Rr,s=.01)
print('cut',time.time()-t0,len(m.t))
# ---- normals: roll the edges of the shut lines
V=m.v; N=nrm(V)
for (U,P,scope,w,bev) in gaps:
    d,e=field(U,P,V,False); k=scope(V)&(np.abs(d)<=bev-3e-4)&(e<=1e-6); w_=V[k]
    g=np.stack([(polydist(P,U(w_+q),False)[0]-polydist(P,U(w_-q),False)[0])/2e-3 for q in np.eye(3)*1e-3],1); g-=(g*N[k]).sum(1,keepdims=True)*N[k]; g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-9)
    r=N[k]-g*np.sign(d[k])[:,None]*.9; N[k]=r/np.linalg.norm(r,axis=1,keepdims=True)
add(PAINT,V,m.t,N)
def walls(mat,tr,depth,inward=None,n=None,flare=0):
    b=boundary(tr); b=b[(V[b][:,:,2]>1e-4).any(1)]; nn=N0[b.ravel()].reshape(-1,2,3) if inward is None else -np.broadcast_to(inward,(len(b),2,3))
    A=V[b]; D=A-nn*depth; q=np.stack([A[:,0],A[:,1],D[:,1],D[:,0]],1).reshape(-1,3); i=np.arange(len(b))[:,None]*4; facet(mat,q,np.vstack([i+[0,1,2],i+[0,2,3]]),50)   # facing into the opening
N0=nrm(V)
def inset(mat,tr,depth): 
    u,i=np.unique(tr,return_inverse=True); parts.append((mat,V[u]-N0[u]*depth,N0[u],i.reshape(tr.shape)))
for i in range(len(gaps)): walls(DARK,patch['g%d'%i],.012); inset(DARK,patch['g%d'%i],.012)
exec(open('details.py').read()); exec(open('wheel.py').read())
print('done',time.time()-t0,sum(len(p[3]) for p in parts))
