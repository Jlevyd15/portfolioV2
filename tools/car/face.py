# The front of the car: honeycomb grilles, fog lights, splitter, tow-eye cap and wipers. Run from details.py.
from shapely.geometry import Polygon,LineString; from shapely.ops import unary_union; import mapbox_earcut as ec
def onu(Q):   # front points given by (u,y), u running round the corner, put on the body
    Q=np.asarray(Q,float); q=np.zeros((len(Q),3)); a=np.zeros(len(Q)); b=np.full(len(Q),.95)
    for _ in range(30):
        c=(a+b)/2; q[:]=np.stack([Q[:,0]-c,Q[:,1],c],1); k=f(q)<0; a=np.where(k,c,a); b=np.where(k,b,c)
    return q
def loft(mat,P,A,B_,sec,ang=40):   # carry a closed outline (a,b) along a path; A and B_ are its two directions, sec may change along the way
    P=np.asarray(P,float); n=len(P); A=np.broadcast_to(A,P.shape); B_=np.broadcast_to(B_,P.shape); S=np.asarray(sec,float); S=np.broadcast_to(S,(n,)+S.shape[-2:]); k=S.shape[1]
    v=(P[:,None]+S[:,:,:1]*A[:,None]+S[:,:,1:]*B_[:,None]).reshape(-1,3); i=np.arange(n-1)[:,None]*k+np.arange(k); j=np.arange(n-1)[:,None]*k+(np.arange(k)+1)%k
    t=np.vstack([np.stack([i,j,i+k],2).reshape(-1,3),np.stack([j,j+k,i+k],2).reshape(-1,3),*[np.stack([0*q+e,q,q+1],1)+0 for e,q in((0,np.arange(1,k-1)),((n-1)*k,(n-1)*k+np.arange(1,k-1)))]])
    q=S[n//2]; s_a=np.sum(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1]); T=P[n//2]-P[n//2-1]; h=np.cross(A[n//2],B_[n//2])@T   # which way round is outwards
    m1=2*(n-1)*k; w=s_a*h<0; t[:m1]=t[:m1][:,::-1] if w else t[:m1]; c0=slice(m1,m1+k-2); c1=slice(m1+k-2,None); t[c1]=t[c1] if not w else t[c1][:,::-1]; t[c0]=t[c0][:,::-1] if not w else t[c0]; facet(mat,v,t,ang)
def fromc(Q):   # the same, starting on the car's centre line
    q=onu(Q); q=q[q[:,2]>.008]; return np.vstack([project(np.array([[0,Q[0][1],0.]]),0,-.06,.6),q])
# ---------- honeycomb: flat-topped cells whose bars run on behind the edge of the opening, so no bar ever stops short of it
def comb(poly,cw,ch,fl,y0,d0,d1,w,lo=-.06,hi=.6):
    pg=Polygon(poly).buffer(0); S_=set(); a=cw-fl/2; b=fl/2
    for c in range(-1,16):
        for r in range(-3,16):
            cx=c*cw; cy=y0+(r+(c%2)/2)*ch; H_=[(cx+a,cy),(cx+b,cy+ch/2),(cx-b,cy+ch/2),(cx-a,cy),(cx-b,cy-ch/2),(cx+b,cy-ch/2)]
            for q in range(6): S_.add(tuple(sorted([tuple(np.round(H_[q],4)),tuple(np.round(H_[(q+1)%6],4))])))
    bars=unary_union([LineString(k).buffer(w/2,cap_style=1,quad_segs=2) for k in S_ if LineString(k).intersects(pg)]).intersection(pg)
    for g in (bars.geoms if hasattr(bars,'geoms') else [bars]):
        g=g.segmentize(.02); rs=[np.array(g.exterior.coords)[:-1]]+[np.array(q.coords)[:-1] for q in g.interiors]; A=np.vstack(rs); en=np.cumsum([len(q) for q in rs]); tr=ec.triangulate_float64(A,en.astype('u4')).reshape(-1,3).astype(int)
        p=project(np.stack([np.zeros(len(A)),A[:,1],A[:,0]],1),0,lo,hi); n=np.tile([-1.,0,0] if lo<hi else [1.,0,0],(len(p),1)); v=np.vstack([p-n*d0,p-n*d1]); k=len(A)
        t=[orient(v,np.vstack([n,n]),tr)]; st=0
        for e in en: i=np.arange(st,e); j=np.r_[i[1:],st]; q=np.vstack([np.stack([i,j,i+k],1),np.stack([j,j+k,i+k],1)]); t.append(q if lo<hi else q[:,::-1]); st=e
        facet(MESH,v,np.vstack(t),30)
comb([(0,.604),(0,.680),(.450,.680),(.432,.640),(.428,.604)],.057,.0275,.038,.640,.012,.034,.0042)
comb([(0,.252),(0,.416),(.590,.420),(.560,.372),(.500,.315),(.470,.252)],.060,.032,.040,.334,.014,.040,.0048)
comb([(0,.290),(0,.352),(.36,.340),(.40,.325),(.36,.285)],.055,.028,.036,.318,.004,.014,.0045,4.45,3.6)
for k,d in(('dh',.022),('gm',.055),('lgi',.070)): walls(DARK,patch[k],d); inset(DARK,patch[k],d)
add(BLACK,V,patch['gr'],N0); clear=lambda t:t[np.hypot(V[t].mean(1)[:,2],V[t].mean(1)[:,1]-.631)>.066]; raised(RED,clear(patch['red']),.002); raised(CHROME,clear(patch['chr']),.0025); raised(BLACK,patch['lg'],.0025)   # the strips stop at the emblem
Z=np.linspace(0,.36,14)   # the radiator's fins, behind the middle of the lower grille
for y in np.arange(.268,.404,.009): q=project(np.stack([0*Z,0*Z+y,Z],1),0,-.06,.6); q[:,0]+=.050; loft(MESH,q,[1,0,0],[0,1,0],[(0,-.0012),(.012,-.0012),(.012,.0012),(0,.0012)])
for z in(.375,): q=project(np.stack([np.zeros(8),np.linspace(.255,.41,8),np.full(8,z)],1),0,-.06,.6); q[:,0]+=.044; loft(MESH,q,[1,0,0],[0,0,1],[(0,-.007),(.02,-.007),(.02,.007),(0,.007)])
# ---------- fog lights: a satin surround, a painted pocket that sinks away from the bumper, two fins across it and a clear lamp behind
yi=np.array([.205,.235,.27,.312,.33,.372,.395,.42]); uin=np.array([.680,.625,.600,.588,.600,.642,.670,.711]); ys=np.array([.2,.28,.324,.353,.396,.431]); us=np.array([.93,.91,.896,.925,.958,.983]); DP=.045
def deep(u,y): r=np.clip((u-np.interp(y,yi,uin))/(np.interp(y,ys,us)-np.interp(y,yi,uin)),0,1); return DP*r*r*(3-2*r)*.6+DP*.4*r**1.5
dv=deep(UF(V)[:,0],V[:,1]); gd=np.stack([(deep(UF(V+k)[:,0],(V+k)[:,1])-deep(UF(V-k)[:,0],(V-k)[:,1]))/4e-3 for k in np.eye(3)*2e-3],1); Nd=N0+gd-(gd*N0).sum(1,keepdims=True)*N0; Nd/=np.linalg.norm(Nd,axis=1,keepdims=True)   # and the way the sunken panel faces
def disp(mat,tr,d,n=None):   # a panel moved in by d
    u,i=np.unique(tr,return_inverse=True); parts.append((mat,(V-N0*(d if np.ndim(d)==0 else d[:,None]))[u],(Nd if n is None else n)[u],i.reshape(tr.shape)))
def skirt(mat,tr,d0,d1,out):   # the edge of a panel between two depths, facing outwards or into the hole
    b=boundary(tr); g=lambda d:V[b]-N0[b.ravel()].reshape(-1,2,3)*(np.full(len(V),d) if np.ndim(d)==0 else d)[b][...,None]
    A,D=g(d0),g(d1); q=np.stack([A[:,0],A[:,1],D[:,1],D[:,0]],1).reshape(-1,3); i=np.arange(len(b))[:,None]*4; t=np.vstack([i+[0,1,2],i+[0,2,3]]); facet(mat,q,t[:,::-1] if out else t,50)
pk=np.vstack([patch[k] for k in('pocket','strut','pane')]); do=np.maximum(-field(UF,fgo,V),0); di=np.maximum(field(UF,fgi,V),0)
bul=-.0055*(1-np.exp(-do/.007))*(1-np.exp(-di/.007)); bn=np.zeros_like(V)   # the surround swells between its edges
for P_,s_g in((fgo,-1),(fgi,1)):
    e_=np.maximum(s_g*field(UF,P_,V),0); g_=np.stack([(polydist(P_,UF(V+k))-polydist(P_,UF(V-k)))/2e-3 for k in np.eye(3)*1e-3],1); g_-=(g_*N0).sum(1,keepdims=True)*N0; bn-=s_g*g_*(np.exp(-e_/.007)*.9)[:,None]
bn+=N0; bn/=np.linalg.norm(bn,axis=1,keepdims=True); disp(SATIN,patch['fog'],bul,bn)
walls(SATIN,pk,DP+.012); disp(PAINT,patch['pocket'],dv); disp(SATIN,patch['strut'],dv-.005); skirt(SATIN,patch['strut'],dv-.005,dv+.006,True)
disp(LENS,patch['pane'],dv+.003); skirt(BLACK,patch['pane'],dv-.001,dv+.034,False); disp(ALU,patch['pane'],dv+.034)
for u in(1.045,1.075): q=onu(np.stack([np.full(12,u),np.linspace(.29,.425,12)],1)); loft(CHROME,sink(q,DP+.030),nrm(q),[.55,0,.83],[(0,-.010),(.012,0),(0,.010)])   # facets of the reflector
def blade(mat,path,top,bot,d=.004,back=.012,rise=.006,n=60):   # a flat fin whose front edge follows the bumper's surface
    Q=dense(path,n); q=onu(Q); nn_=nrm(q); nn_[:,1]=0; nn_/=np.linalg.norm(nn_,axis=1,keepdims=True); k=np.clip(np.arange(n)/6,.12,1)[::-1]; D=deep(Q[:,0],Q[:,1])+back
    S=np.stack([np.stack([np.stack([-D,0*D+(top+rise)*k]),np.stack([0*D-d-.003,top*k]),np.stack([0*D-d,top*.45*k]),np.stack([0*D-d,-bot*.45*k]),np.stack([0*D-d-.003,-bot*k]),np.stack([-D,-bot*k])])],0)[0].transpose(2,0,1); loft(mat,q,nn_,[0,1,0],S,25)
blade(SATIN,[(1.128,.376),(1.04,.381),(.941,.383),(.80,.377),(.668,.369)],.0040,.0040)
blade(SATIN,[(1.134,.324),(1.00,.332),(.887,.334),(.75,.327),(.618,.318)],.0040,.0040)
blade(PAINT,[(1.122,.233),(1.05,.231),(.92,.233),(.80,.236),(.70,.238),(.635,.238)],.013,.012,.001)
strip(DARK,sink(onu(dense([(1.085,.2125),(.95,.2145),(.80,.2155),(.70,.216)],40)),-.001),.006,0,thick=.004)
# ---------- splitter: a dark slot under the bumper and a second, lower blade
for k,o in(('lip',.007),('df',.006),('sill',.014)): raised(SATIN,patch[k],o)
lb_=F2('lipB')[::-1]-[0,.004]; Q=dense(np.vstack([[[0,.191],[.2,.1905]],lb_[lb_[:,0]>.40]]),70); q=fromc(Q); nn_=nrm(q); nn_[:,1]=0; nn_/=np.linalg.norm(nn_,axis=1,keepdims=True); k_=np.clip((len(q)-np.arange(len(q)))/10,.15,1); S=np.array([(-.03,.004),(.016,.002),(.021,-.001),(.021,-.005),(.016,-.008),(-.03,-.010)])*np.stack([k_,k_],1)[:,None]; loft(SATIN,q,nn_,[0,1,0],S,35)
lt_=F2('lipT')[::-1][:-1]+[0,.001]; strip(DARK,fromc(np.vstack([[[0,.2255]],dense(np.vstack([[[.05,.2255],[.10,.2235],[.3,.2145]],lt_[lt_[:,0]>.40]]),70)])),.006,.0012,thick=.004)
# ---------- tow-eye cap, on the car's right
a0=len(parts); th=np.linspace(0,2*np.pi,49); strip(DARK,onu(np.stack([.507+.0265*np.cos(th),.461+.025*np.sin(th)],1)),.0026,.0006,thick=.0012); single(a0,1)
# ---------- wipers, parked low in the well behind the bonnet
walls(BLACK,patch['cowl'],.022); inset(BLACK,patch['cowl'],.022); add(BLACK,V,patch['ws'],N0)
a0=len(parts)
def onws(Z,y):   # on the windscreen at a height; returns points and outward normals for either side
    q=project(np.stack([0*Z,y+0*Z,np.abs(Z)],1),0,.8,2.0); n=nrm(q); n[:,2]*=np.sign(Z); q[:,2]=Z; return q,n
for zp,z0,z1,zm in((-.60,-.56,.06,-.25),(-.03,.02,.56,.30)):
    Z=np.linspace(z0,z1,34); q,n=onws(Z,1.000+.012*(Z-z0)/(z1-z0)); T=np.gradient(q,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); up=np.cross(T,n); up*=np.sign(up[:,1:2]); k=np.clip(np.minimum(np.arange(34),33-np.arange(34))/5,.45,1)[:,None,None]
    loft(RUBBER,q,n,up,np.array([(.001,.0),(.009,-.003),(.009,-.009),(.013,-.010),(.021,-.003),(.019,.003),(.010,.007),(.009,.002)])*[1,1]*k,30)
    p0,n0=onws(np.array([zp]),.983); p1,n1=onws(np.array([zp+.07]),.987); p2,n2=onws(np.array([zm-.05]),.999); p3,n3=onws(np.array([zm]),1.006)
    A=np.vstack([p0+n0*.012,p1+n1*.026,p2+n2*.030,p3+n3*.024]); s=np.linspace(0,1,26); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(A,axis=0),axis=1))]; P=np.stack([np.interp(s,L/L[-1],A[:,i]) for i in range(3)],1); P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4
    w=np.interp(s,[0,.25,.9,1],[.011,.009,.0055,.005])[:,None,None]; loft(BLACK,P,n1,np.cross([0,0,1.],n1[0])*np.sign(np.cross([0,0,1.],n1[0])[1]),np.array([(-.45,-1),(.25,-1),(.5,-.6),(.5,.6),(.25,1),(-.45,1)])*w,30)
    lathe(BLACK,[(-.03,.015),(.012,.015),(.020,.011),(.021,0)][::-1],p0[0],n0[0],22); loft(BLACK,np.array([p3[0]-[0,0,.022],p3[0]+[0,0,.022]]),n3[0],[0,1,0],[(.012,-.007),(.026,-.005),(.026,.005),(.012,.007)])
single(a0,1)
