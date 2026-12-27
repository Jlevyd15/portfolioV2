import copy
def dense(P,n): return smooth(np.asarray(P,float),n,False)
def project(p,ax,lo,hi):    # move points along one axis onto the body surface
    p=p.copy(); a=np.full(len(p),lo);b=np.full(len(p),hi)
    for _ in range(26):
        c=(a+b)/2; p[:,ax]=c; k=f(p)>0; a=np.where(k,c,a); b=np.where(k,b,c)
    p[:,ax]=(a+b)/2; return p
def sink(P,d): return P-nrm(P)*d
def tube(mat,P,r,k=8,flat=1.,caps=True):
    P=np.asarray(P,float); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); up=nrm(P); a=up-(up*T).sum(1,keepdims=True)*T; a/=np.linalg.norm(a,axis=1,keepdims=True); b=np.cross(T,a)
    th=np.linspace(0,2*np.pi,k,endpoint=False); n=a[:,None]*np.cos(th)[None,:,None]+b[:,None]*np.sin(th)[None,:,None]; v=P[:,None]+r*(a[:,None]*np.cos(th)[None,:,None]*flat+b[:,None]*np.sin(th)[None,:,None])
    m_=len(P); i=np.arange(m_-1)[:,None]*k+np.arange(k); j=np.arange(m_-1)[:,None]*k+(np.arange(k)+1)%k; t=np.vstack([np.stack([i,j,i+k],2).reshape(-1,3),np.stack([j,j+k,i+k],2).reshape(-1,3)])
    parts.append((mat,v.reshape(-1,3),n.reshape(-1,3),orient(v.reshape(-1,3),n.reshape(-1,3),t)))
def orient(v,n,t):
    t=t.copy(); fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); q=(fn*n[t[:,0]]).sum(1)<0; t[q]=t[q][:,::-1]; return t
def strip(mat,P,w,off,side=None,thick=.004):   # flat band lying on the body along a path
    P=np.asarray(P,float); n=nrm(P); T=np.gradient(P,axis=0); b=np.cross(T,n); b/=np.linalg.norm(b,axis=1,keepdims=True)
    a=P+b*w/2+n*off; c=P-b*w/2+n*off; k=len(P); v=np.vstack([a-n*thick,a,c,c-n*thick]); i=np.arange(k-1)
    t=np.vstack([np.vstack([np.stack([i+q*k,i+1+q*k,i+(q+1)*k],1),np.stack([i+1+q*k,i+1+(q+1)*k,i+(q+1)*k],1)]) for q in range(3)])
    P_=v[t]; fn=np.cross(P_[:,1]-P_[:,0],P_[:,2]-P_[:,0]); ref=np.vstack([np.tile(q,(2,1)) for q in (b[:-1],n[:-1],-b[:-1])]); q=(fn*ref).sum(1)<0; t[q]=t[q][:,::-1]; facet(mat,v,t,40)
def prism(mat,poly,O,X,Y,h,ang=30,holes=None):  # extrude a flat outline
    from shapely.geometry import Polygon; import shapely,mapbox_earcut as ec
    poly=np.asarray(poly,float); a=.5*np.sum(poly[:,0]*np.roll(poly[:,1],-1)-np.roll(poly[:,0],-1)*poly[:,1]); poly=poly if a>0 else poly[::-1]
    O,X,Y=[np.array(q,float) for q in(O,X,Y)]; Z=np.cross(X,Y); L=O+poly[:,:1]*X+poly[:,1:]*Y; n=len(poly)
    if h<0: Z=-Z;h=-h
    tr=ec.triangulate_float64(poly,np.array([n],'u4')).reshape(-1,3).astype(int); v=np.vstack([L,L+Z*h]); i=np.arange(n);j=(i+1)%n
    t=np.vstack([tr+n,np.stack([i,j,i+n],1),np.stack([j,j+n,i+n],1)]); 
    ref=np.vstack([np.tile(Z,(len(tr),1)),*[ (np.cross(np.roll(L,-1,0)-L,np.cross(X,Y))) ]*2]); P_=v[t]; fn=np.cross(P_[:,1]-P_[:,0],P_[:,2]-P_[:,0]); q=(fn*ref).sum(1)<0; t[q]=t[q][:,::-1]; facet(mat,v,t,ang)
def blob(mat,F,lo,hi,h,sub=None):
    v,t=mesh(F,lo,hi,h,4); 
    if sub: k=sub(v[t].mean(1)); add(sub.m,v,t[k],F=F); t=t[~k]
    add(mat,v,t,F=F)
def single(a,sg):           # the parts added since index a exist on one side only
    for i in range(a,len(parts)):
        mt,v,n,t=parts[i]
        if sg<0: v=v*[1,1,-1];n=n*[1,1,-1];t=t[:,::-1]
        parts[i]=(mt+100,v,n,t)
def lathe(mat,prof,O,axis,k=40):  # profile (along axis, radius); the visible side is on the right going up the axis, radius to the right
    axis=np.array(axis,float); u=np.cross(axis,[.3,.9,.1]);u/=np.linalg.norm(u);w=np.cross(axis,u); th=np.linspace(0,2*np.pi,k,endpoint=False); pr=np.array(prof,float)
    v=np.array(O)+pr[:,None,:1]*axis+pr[:,None,1:]*(np.cos(th)[None,:,None]*u+np.sin(th)[None,:,None]*w); m_=len(pr); i=np.arange(m_-1)[:,None]*k+np.arange(k); j=np.arange(m_-1)[:,None]*k+(np.arange(k)+1)%k
    t=np.vstack([np.stack([i,j,i+k],2).reshape(-1,3),np.stack([j,j+k,i+k],2).reshape(-1,3)]); facet(mat,v.reshape(-1,3),t[:,::-1],35)
def raised(mat,tr,o):   # a panel standing proud of the body, with its edges closed
    parts.append((mat,V+N0*o,N0,tr)); b=boundary(tr); b=b[(V[b][:,:,2]>1e-4).any(1)]; A=V[b]; Dn=N0[b.ravel()].reshape(-1,2,3)*o
    q=np.stack([A[:,0]+Dn[:,0],A[:,1]+Dn[:,1],A[:,1],A[:,0]],1).reshape(-1,3); i=np.arange(len(b))[:,None]*4; facet(mat,q,np.vstack([i+[0,2,1],i+[0,3,2]]),50)
def seg(P,Q,w):
    P,Q=np.array(P,float),np.array(Q,float); d=(Q-P)/np.linalg.norm(Q-P); n=np.array([-d[1],d[0]])*w/2; return [P+n,Q+n,Q-n,P-n]
# ---------- glass
def rec(U,poly,name,new,s=.004,scope=None): recut(name,U,smooth(poly,200,True,s) if s else np.asarray(poly),0,new)
def sync():
    global V,N0
    V=m.v; N0=nrm(V)
recut('side',US,dlo,-.011,'sg')                       # trim ring stays in 'side'
bp=np.array([(2.405,.9),(2.415,1.0),(2.418,1.42),(2.590,1.42),(2.585,1.0),(2.55,.9)]); rec(US,bp,'sg','bp',0)
rec(US,np.array([(3.118,.9),(3.190,1.42),(3.214,1.42),(3.142,.9)]),'sg','cq',0); rec(US,np.array([(1.60,.9),(1.60,1.3),(1.616,1.3),(1.616,.9)]),'sg','aq',0)
wsP=smooth(ws,400,True,.012); recut('ws',UZ,wsP,-.030,'wg'); rgP=np.array([(0,1.252),(.38,1.250),(.445,1.238),(.475,1.205),(.52,1.12),(.555,1.062),(.545,1.048),(.5,1.045),(0,1.045)]); rgP=smooth(np.vstack([rgP,rgP[::-1][1:-1]*[-1,1]]),400,True,.012); recut('rg',UZ,rgP,0,'rgg')
def band(name,y0,new):   # everything above a height
    q=M(m.v,patch[name]); v2,I,O,_=split(q,y0-m.v[:,1]); m.v=v2; patch[new]=I; patch[name]=O
band('gr',.611,'gm'); band('gr',.6005,'red'); band('gr',.5955,'chr')
fi=F2('fogin')[:-1]; recut('fog',UF,smooth(fi,200,True,.004),0,'pocket')
recut('df',UR,smooth(dhp,200,True,.006),0,'dh'); recut('sun',lambda v:v[:,[0,2]],sun,-.005,'sg2')
recut('hl',UF,np.array([(1.17,.6),(1.21,.68),(1.225,.76),(1.5,.80),(1.5,.6)]),0,'amb')
sync()
for k in('bp','cq','aq','sg2'): add(BLACK,V,patch[k],N0)
b=patch['side']; parts.append((ALU,V+N0*.0025,N0,b)); walls_=boundary(b); A=V[walls_]; D=N0[walls_]*.0025; q=np.stack([A[:,0]+D[:,0],A[:,1]+D[:,1],A[:,1]-D[:,1],A[:,0]-D[:,0]],1).reshape(-1,3); i=np.arange(len(walls_))[:,None]*4; facet(ALU,q,np.vstack([i+[0,2,1],i+[0,3,2]]),50)
walls(DARK,patch['sun'],.008); inset(DARK,patch['sun'],.008)
add(GLASS,V-N0*.003,patch['sg'],N0);  add(BLACK,V,patch['ws'],N0); add(GLASS,V,patch['wg'],N0); add(BLACK,V,patch['rg'],N0); add(GLASS,V,patch['rgg'],N0)
for k in('sg','wg','rgg'): walls(BLACK,patch[k],.022)   # from the glass in to the lining
# cabin lining, seen through the glass: behind every panel, pillar and shut line
lin=np.vstack([m.t]+[q for k,q in patch.items() if k not in('sg','wg','rgg','hl','amb','tl','gr','gm','red','chr')]); lin=lin[V[lin].mean(1)[:,1]>.55]; u,i=np.unique(lin,return_inverse=True); parts.append((DARK,V[u]-N0[u]*.02,-N0[u],i.reshape(lin.shape)[:,::-1]))
# ---------- grilles: real honeycomb bars in front of a dark well
def comb(poly,cw,ch,d0,d1,w,lo=-.06,hi=.6):
    from shapely.geometry import Polygon,LineString; from shapely.ops import unary_union
    pg=Polygon(poly).buffer(0); L=[]; S_=set()
    dx,dy=cw,ch*.75
    for r in range(-2,40):
        for c in range(-2,40):
            cx=c*dx+(r%2)*dx/2; cy=.2+r*dy
            if cx>.62 or cy>.75: continue
            H_=[(cx+dx/2*a,cy+ch/2*b) for a,b in((0,1),(1,.5),(1,-.5),(0,-1),(-1,-.5),(-1,.5))]
            for a in range(6):
                k=tuple(sorted([(round(H_[a][0],4),round(H_[a][1],4)),(round(H_[(a+1)%6][0],4),round(H_[(a+1)%6][1],4))])); S_.add(k)
    bars=unary_union([LineString(k).buffer(w/2,cap_style=1,quad_segs=2) for k in S_ if LineString(k).intersects(pg)]).intersection(pg)
    import mapbox_earcut as ec
    for g in (bars.geoms if hasattr(bars,'geoms') else [bars]):
        rs=[np.array(g.exterior.coords)[:-1]]+[np.array(q.coords)[:-1] for q in g.interiors]; A=np.vstack(rs); en=np.cumsum([len(q) for q in rs]); tr=ec.triangulate_float64(A,en.astype('u4')).reshape(-1,3).astype(int)
        p=project(np.stack([np.zeros(len(A)),A[:,1],A[:,0]],1),0,lo,hi); n=nrm(p); a=p-n*d0; b=p-n*d1; v=np.vstack([a,b]); k=len(A)
        t=[orient(v,np.vstack([n,n]),tr)]; st=0
        for e in en: i=np.arange(st,e); j=np.r_[i[1:],st]; q=np.vstack([np.stack([i,j,i+k],1),np.stack([j,j+k,i+k],1)]); t.append(q if lo<hi else q[:,::-1]); st=e
        facet(MESH,v,np.vstack(t),30)
gp=np.vstack([[[0,.614]],[[0,.665]],[[.2,.667]],[[.36,.668]],[[.44,.668]],[[.42,.614]]]); comb(gp,.047,.030,.010,.024,.0042)
lp=[(0,.264),(0,.403),(.3,.404),(.45,.406),(.590,.410),(.515,.325),(.46,.27),(.40,.258),(.2,.262)]; comb(lp,.056,.040,.014,.03,.005)
comb([(0,.290),(0,.352),(.36,.340),(.40,.325),(.36,.285)],.042,.030,.004,.014,.0045,4.45,3.6)
for k,d in(('dh',.022),('gm',.045),('lg',.05)): walls(DARK,patch[k],d); inset(DARK,patch[k],d)
walls(BLACK,patch['gr'],.004); add(BLACK,V,patch['gr'],N0); raised(RED,patch['red'],.002); raised(CHROME,patch['chr'],.0025) 
# ---------- front bumper blades
add(SATIN,V-N0*.010,patch['fog'],N0); b_=np.vstack([patch['fog'],patch['pocket']]); walls(PAINT,b_,.012); walls(SATIN,patch['pocket'],.05); inset(DARK,patch['pocket'],.05)
c0=C['fogin'].mean(0); fq=project(np.array([[0,.352,.735]]),0,-.05,.7)[0]
row=lambda y,a,b:project(np.stack([np.zeros(12),np.full(12,y),np.linspace(a,b,12)],1),0,-.05,.8)
for y in(.398,.296): strip(CHROME,sink(row(y,.712,.782),.036),.030,0); strip(LENS,sink(row(y,.708,.786),.022),.038,0)
for y in(.372,.329): strip(SATIN,sink(row(y,.675,.79),.006),.009,0,thick=.028)
for k,o in(('lip',.007),('df',.006),('sill',.014)): raised(SATIN,patch[k],o)
# ---------- head lamps
add(LENS,V,np.vstack([patch['hl'],patch['amb']]),N0); h=np.vstack([patch['hl'],patch['amb']]); walls(BLACK,h,.06); inset(BLACK,h,.06)
add(AMBER,V-N0*.012,patch['amb'],N0)
F3=lambda n:C[n]*[1,1,1]
hb=C['hl'][len(C['hl'])*0:]; 
led=lambda P,d,r,mt=LEDW,fl=1.: tube(mt,sink(dense(P,40),d),r,8,fl)
l1=np.array([[.44,.715,0],[.40,.676,0],[.36,.648,0],[.31,.640,0],[.24,.636,0],[.18,.632,0]]); 
def onz(P):   # headlamp points given by (u,y)
    P=smooth(np.array(P,float),44,False,.006); q=np.zeros((len(P),3)); a=np.zeros(len(P));b=np.full(len(P),.95)
    for _ in range(30):
        c=(a+b)/2; q[:]=np.stack([P[:,0]-c,P[:,1],c],1); k=f(q)<0; a=np.where(k,c,a); b=np.where(k,b,c)
    return q
A1=[(1.255,.722),(1.21,.690),(1.17,.658),(1.13,.642),(1.03,.634),(.93,.630),(.82,.627)]; A2=[(.885,.690),(.862,.672),(.835,.645),(.80,.622),(.70,.614),(.60,.607),(.53,.604)]
led(onz(A1),.014,.0042); led(onz(A2),.014,.0042)
led(onz([(1.262,.728),(1.19,.738),(1.11,.733),(1.03,.722)]),.016,.0028); led(onz([(.885,.692),(.80,.692),(.72,.683)]),.016,.0028)
led(onz([(1.256,.700),(1.215,.670),(1.17,.640),(1.13,.627),(1.03,.619),(.92,.615),(.82,.612),(.77,.606)]),.010,.0044,RED)
for (u0,u1,y,h_) in((.93,1.075,.682,.046),(.665,.79,.655,.040)):
    for j in range(2):
        a_=u0+(u1-u0)*(j*.5+.04); b__=u0+(u1-u0)*(j*.5+.46); q=onz([(a_,y),(b__,y+.006)]); c_=q[len(q)//2]; nn_=np.array([-.93,.10,.36]) ; nn_/=np.linalg.norm(nn_); X=np.cross([0,1,0],nn_); X/=np.linalg.norm(X); Y=np.cross(nn_,X); w_=(b__-a_)*.42; O=c_-nrm(c_[None])[0]*.046
        sq=np.array([(-1,-1),(1,-1),(1,1),(-1,1)])*[w_,h_/2]; prism(BLACK,sq*1.12,O-nn_*.03,X,Y,.028); prism(CHROME,sq,O-nn_*.02,X,Y,.022); lathe(LENS,[(.0155,.0),(.015,.004),(.012,.011),(.006,.0155),(0,.0165)],O+nn_*.003,nn_,20); lathe(BLACK,[(.005,.0165),(.005,.0205),(.002,.021)],O,nn_,20)
        prism(LEDW,np.array([(-1,-1),(1,-1),(1,1),(-1,1)])*[w_*.8,.0035]+[0,h_*.36],O+nn_*.003,X,Y,.001)
# ---------- tail lamps
def onr(P,n=44):
    P=smooth(np.array(P,float),n,False,.005); q=np.zeros((len(P),3)); a=np.zeros(len(P));b=np.full(len(P),.95)
    for _ in range(30):
        c=(a+b)/2; q[:]=np.stack([4.26-(P[:,0]-c),P[:,1],c],1); k=f(q)<0; a=np.where(k,c,a); b=np.where(k,b,c)
    return q
add(TAIL,V,patch['tl'],N0); walls(BLACK,patch['tl'],.045); inset(DARK,patch['tl'],.045)
# lens split where the hatch opens, light guides behind: nested lines that turn down at both ends
def ribbon(mat,up,lo,d,n=30):   # a band between two lines on the lamp
    p=np.vstack([sink(onr(up,n),d),sink(onr(lo,n),d)]); nn_=nrm(p); i=np.arange(n-1); parts.append((mat,p,nn_,orient(p,nn_,np.vstack([np.stack([i,i+1,i+n],1),np.stack([i+1,i+n+1,i+n],1)]))))
for L_,r_ in(([(.775,.931),(1.020,.931),(1.075,.880),(1.092,.852)],.0042),([(.775,.904),(.995,.904),(1.040,.852)],.0034),([(.775,.876),(.965,.876),(.988,.852)],.0026),
             ([(.742,.931),(.60,.921),(.535,.910),(.490,.866)],.0042),([(.742,.904),(.60,.896),(.555,.888),(.528,.862)],.0034),([(.742,.876),(.62,.870),(.585,.860)],.0026)):
    tube(LEDR,sink(onr(L_,50),.012),r_,6)
ribbon(PLATE,[(.772,.834),(1.125,.830)],[(.772,.808),(1.145,.805)],-.0024); ribbon(PLATE,[(.744,.833),(.575,.832)],[(.744,.806),(.575,.826)],-.0024)
for y0,y1 in((.915,.893),(.880,.848)): e_=lambda y:1.250-.182*(y-.793)/.150; ribbon(REFL,[(e_(y0)-.050,y0),(e_(y0)-.012,y0)],[(e_(y1)-.055,y1),(e_(y1)-.012,y1)],.004,8)
g_=onr([(.757,.962),(.7575,.885),(.758,.792)],40); strip(DARK,g_,.0045,.0006,thick=.002)
parts.append((REFL,V-N0*.002,N0,patch['rf'])); walls(DARK,patch['rf'],.004)
# ---------- badges
def vw(O,nn,R,h=.006):
    nn=np.array(nn,float);nn/=np.linalg.norm(nn); X=np.array([0,0,1.]); X=X-nn*(X@nn); X/=np.linalg.norm(X); Y=np.cross(nn,X); 
    if Y[1]<0: Y=-Y
    X=np.cross(Y,nn); X=X if X[2]>0 else -X
    flip=np.cross(X,Y)@nn<0
    def pr(mt,p,o,hh): 
        if flip: prism(mt,p,O+nn*(o+hh),X,Y,-hh)   # keeps the winding right on this side
        else: prism(mt,p,O+nn*o,X,Y,hh)
    th=np.linspace(-np.pi/2,np.pi/2,33); arc=lambda r:np.stack([np.cos(th)*r,np.sin(th)*r],1)
    pr(BLACK,arc(R*.97),-.012,.012); pr(CHROME,np.vstack([arc(R),arc(R*.885)[::-1]]),-.008,.008+h)
    w=R*.135; k=R*.93
    def st(a,b,t0=None): return np.array(seg(np.array(a)*R,np.array(b)*R,w))
    # half of the V and W; the mirror gives the rest
    pr(CHROME,[(0,.07*R),(0,.27*R),(.335*R,.875*R),(.49*R,.80*R),(.085*R,.07*R)],-.004,.004+h)
    pr(CHROME,[(0,-.05*R),(0,-.22*R),(.03*R,-.05*R)],-.004,.004+h) if 0 else None
    pr(CHROME,[(0,-.05*R),(.105*R,-.05*R),(.355*R,-.62*R),(.72*R,.50*R),(.835*R,.35*R),(.415*R,-.845*R),(.30*R,-.885*R),(.045*R,-.255*R),(0,-.255*R)],-.004,.004+h)
P0=project(np.array([[0,.638,0]]),0,-.06,.4)[0]; vw(P0+[-.004,0,0],[-1,.10,0],.068)
P1=np.array([4.182,.864,0]); vw(P1,[1,.12,0],.056,.005)
def glyph(ch):
    G=dict(G=[(1,.64),(1,.98),(.84,.98),(.80,.90),(.62,1),(.36,1),(.10,.86),(0,.62),(0,.36),(.12,.12),(.38,0),(.60,0),(.78,.08),(.84,0),(1,0),(1,.50),(.55,.50),(.55,.34),(.70,.34),(.70,.24),(.58,.18),(.44,.18),(.32,.30),(.30,.50),(.34,.72),(.46,.82),(.60,.82),(.74,.74),(.80,.64)],
      T=[(0,1),(1.05,1),(1.05,.62),(.90,.62),(.86,.82),(.68,.82),(.68,.16),(.82,.16),(.82,0),(.23,0),(.23,.16),(.37,.16),(.37,.82),(.19,.82),(.15,.62),(0,.62)],I=[(0,0),(.60,0),(.60,.16),(.46,.16),(.46,.84),(.60,.84),(.60,1),(0,1),(0,.84),(.14,.84),(.14,.16),(0,.16)]); return np.array(G[ch],float)
def gti(mat,O,X,Y,h,w=1.15,d=.004,grow=0):
    x=0; X,Y=np.array(X,float),np.array(Y,float); X/=np.linalg.norm(X); Y=Y-X*(X@Y); Y/=np.linalg.norm(Y)
    from shapely.geometry import Polygon as Pg
    for ch in'GTI':
        g=glyph(ch); q_=g*[h*w,h]
        if grow: q_=np.array(Pg(q_).buffer(grow,join_style=2).exterior.coords)[:-1]
        prism(mat,q_,np.array(O)+X*x*h,X,Y,d); x+=(g[:,0].max()*w+.26)
a0=len(parts); q=project(np.array([[0,.622,.335],[0,.622,.255]]),0,-.06,.4); gti(RED,q[0]+[-.004,0,0],q[1]-q[0],[0,1,0],.030,d=-.005); gti(CHROME,q[0]+[-.0025,0,0],q[1]-q[0],[0,1,0],.030,d=-.0035,grow=.0016); single(a0,1)     # on the car's right of the grille
a0=len(parts); q=np.array([[0,.733,.545],[0,.733,.42]]); q=project(q,0,4.4,3.9); gti(RED,q[0]+[.004,0,0],q[1]-q[0],[0,1,0],.028); gti(CHROME,q[0]+[.003,0,0],q[1]-q[0],[0,1,0],.028,d=.0035,grow=.0016); 
single(a0,-1)
sw=np.array([(0,0),(.070,0),(.087,-.007),(.135,-.006),(.120,-.022),(.095,-.027),(0,-.021)]); rd=np.array([(.003,-.003),(.067,-.003),(.083,-.010),(.089,-.023),(.003,-.018)])
for sg in(1,-1):   # fender badge: a chrome blade pointing forwards, red at the door end
    a0=len(parts); q=project(np.array([[1.292,.748,0],[1.157,.748,0],[1.292,.722,0]]),2,.97,.6); X=q[1]-q[0]; X/=np.linalg.norm(X); Y=q[0]-q[2]; Y-=X*(X@Y); Y/=np.linalg.norm(Y); Nn=nrm(q[:1])[0]; sgn=1 if np.cross(X,Y)@Nn>0 else -1; O=q[0]+Nn*.0005
    prism(CHROME,sw,O,X,Y,.0030*sgn); prism(RED,rd,O+Nn*.003,X,Y,.0006*sgn)
    if sg>0: gti(CHROME,O+Nn*.0036+X*.009-Y*.0165,X,Y,.0115,d=.0005*sgn)
    else: gti(CHROME,O+Nn*.0036+X*.050-Y*.0165,-X,Y,.0115,d=.0005*-sgn)
    single(a0,sg)
# fuel flap, right side
a0=len(parts); P=smooth(np.array([(3.704,.935),(3.683,.955),(3.627,.957),(3.521,.949),(3.492,.925),(3.464,.883),(3.449,.848),(3.470,.821),(3.562,.822),(3.645,.830),(3.680,.866)]),90,True,.012); P=np.vstack([P,P[:2]]); q=project(np.c_[P,np.zeros(len(P))],2,.95,.4); strip(DARK,q,.0042,.0009,thick=.0015); single(a0,1)
# ---------- mirrors, handles, spoiler, aerial
def mir(p):   # teardrop: tallest near the car, a point low at the outer end, flatter underneath
    s,y,z=p.T; t=np.clip((z-.822)/.178,0,1.05); q=np.clip(1-t**2.2,0,1)**.62; k=np.clip(1-t**2.6,0,1)**.55
    a=np.where(y>.976,(y-.976)-.071*q,(.976-y)-.060*k)*.85
    u=np.clip((y-.976)/.071,0,1.2); v=np.clip((.976-y)/.060,0,1.2); fr=1.490+.105*u**1.5+.045*v**2+.075*np.clip(t,0,1)**3
    b=B.smax(a,(fr-s)*.7,.030); b=B.smax(b,.824-z,.028); b=B.smax(b,z-.999,.012); return B.smax(b,s-1.648-.012*t,.010)
def arm(p):   # from under the housing down and in to the door
    s,y,z=p.T; m=.931-.45*np.clip(.885-z,0,1); return B.smax(np.maximum(.74-z,z-.925),B.smax(np.abs(y-m)*.86-.0175,np.abs(s-1.555+.35*(.885-z))-.056,.034),.015)
class _S:
    m=ALU
    def __call__(s,c): return (c[:,0]>1.640)&(mir(np.stack([np.full(len(c),1.61),c[:,1],c[:,2]],1))<-.010)
blob(PAINT,mir,(1.46,.89,.79),(1.69,1.07,1.03),.0065 if FINE else .010,_S()); blob(BLACK,arm,(1.45,.80,.72),(1.66,.99,.95),.009)
def handle(s0,y0):
    zz=project(np.array([[s0,y0,0.]]),2,.98,.6)[0,2]
    def h_(p):
        s,y,z=p.T; e=(s-s0)/.105; a=np.hypot((y-y0-.004*e)/1.0,(z-(zz+.0085-.012*e**4))*1.35)-.0135; return B.smax(a,np.abs(s-s0)-.105,.012)
    blob(PAINT,h_,(s0-.12,y0-.03,zz-.03),(s0+.12,y0+.03,zz+.04),.0055)
def ribm(mat,z,y,h,off):   # a band round the front of the mirror
    n=len(z); o=[]
    for sg in(-1,1):
        p=np.stack([0*z,y+sg*h,z],1); a=np.full(n,1.42); b=np.full(n,1.63)
        for _ in range(26): p[:,0]=(a+b)/2; k=mir(p)>0; a=np.where(k,p[:,0],a); b=np.where(k,b,p[:,0])
        o.append(p)
    p=np.vstack(o); nn_=nrm(p,mir); p=p+nn_*off; i=np.arange(n-1); parts.append((mat,p,nn_,orient(p,nn_,np.vstack([np.stack([i,i+1,i+n],1),np.stack([i+1,i+n+1,i+n],1)]))))
z_=np.linspace(.888,.992,26); e_=(z_-.888)/.104; ribm(PLATE,z_,.957+.013*e_,.0075*np.clip(e_*5,.25,1),.0024)   # turn signal
z_=np.linspace(.832,.992,34); e_=(z_-.888)/.104; ribm(DARK,z_,.947+.013*e_,np.full(34,.0014),.0008)   # joint above the lower cover
handle(2.255,.846); handle(3.175,.874)
def spo(p):   # full width: carries the roof back to a thin edge, then folds under and forwards to the glass
    s,y,z=p.T; e=np.abs(z)/.6; top=B.roof(np.clip(s,0,4.0))-B.co[5]*e**2.4+.0015; edge=3.962-.20*e**2.6; k=1.8-1.0*np.clip(z/.5,0,1)**2
    a=B.smax(y-top,(s-edge)*.95,.008); a=B.smax(a,((top-.013-(edge-s)*k)-y)/np.sqrt(1+k*k),.006); a=B.smax(a,(z-(B.cw(y)+B.cpl(s))-.0015)*.93,.03); return np.maximum(a,(3.672+.77*(1.381-y)-s)*.79)
class _U:   # everything behind the edge is gloss black
    m=BLACK
    def __call__(s,c): q=c+[0,.016,0]; return (spo(c+[.02,0,0])>.004)&(spo(q)<.0)
blob(PAINT,spo,(3.64,1.2,0),(4.03,1.42,.66),.008 if FINE else .012,_U())
z_=np.linspace(0,.205,16); p_=np.stack([0*z_+3.99,B.roof(np.full(16,3.99))-.05*(z_/.6)**2.4-.034,z_],1); a=np.full(16,3.95);b=np.full(16,4.06)   # high brake light
for _ in range(24): p_[:,0]=(a+b)/2; k=spo(p_)>0; b=np.where(k,p_[:,0],b); a=np.where(k,a,p_[:,0])
p_[:,0]+=.0020; h_=np.array([.0038,.007,0]); v=np.vstack([p_-h_,p_+h_]); i=np.arange(15); parts.append((REFL,v,np.tile([1.,0,0],(32,1)),orient(v,np.tile([1.,0,0],(32,1)),np.vstack([np.stack([i,i+1,i+16],1),np.stack([i+1,i+17,i+16],1)]))))
def fin(p):
    s,y,z=p.T; r=B.roof(s); u=np.clip((s-3.485)/.125,0,1.2); hh=.012+.062*u**2.2; return B.smax(B.smax(np.abs(z)-.028*(1-.75*np.clip((y-r)/.07,0,1))*np.clip(.35+u,0,1),(y-r)-hh,.008),np.maximum(3.475-s,(s-3.612-.10*(y-r))),.01)
blob(PAINT,lambda p:fin(p),(3.44,1.38,0),(3.66,1.52,.05),.006)
# drip channel along the roof edge
rp=np.stack([np.linspace(2.0,3.78,60),np.zeros(60),np.linspace(.555,.545,60)],1); rp=project(rp,1,1.6,1.1); strip(BLACK,rp,.008,-.0005,thick=.001)
# exhaust, wells, wipers
lathe(CHROME,[(-.006,.0480),(.001,.0505),(.001,.0555),(-.003,.0570),(-.012,.0555),(-.16,.050)],[4.195,.277,.540],[1,-.02,0],56); lathe(DARK,[(-.12,.0),(-.12,.0465),(-.006,.0480)],[4.195,.277,.540],[1,-.02,0],40)
e=boundary(np.vstack([m.t,*patch.values()])); A=V[e]   # every panel that meets the wheel openings
for cx,cy,r in((.872,.312,.357),(3.497,.312,.355)):   # the opening's own edge, carried inwards
    k=(np.abs(np.hypot(A[:,:,0]-cx,A[:,:,1]-cy)-r)<.002).all(1)&(A[:,:,2]>.3).all(1); a=A[k]
    for mat,z0,z1 in((PAINT,0,.028),(DARK,.028,None)):
        p=a.copy();q=a.copy(); p[:,:,2]-=z0
        if z1: q[:,:,2]-=z1
        else: q[:,:,2]=.52
        v=np.stack([p[:,0],p[:,1],q[:,1],q[:,0]],1).reshape(-1,3); n=np.c_[cx-v[:,0],cy-v[:,1],0*v[:,0]]/r; i=np.arange(len(a))[:,None]*4; t=np.vstack([i+[0,2,1],i+[0,3,2]]); parts.append((mat,v,n,orient(v,n,t)))
    v=np.vstack([[cx,cy,.52],np.c_[cx+r*np.cos(ang),np.maximum(cy+r*np.sin(ang),.17),0*ang+.52]]); i=np.arange(240); n=np.tile([0,0,1.],(len(v),1)); parts.append((DARK,v,n,orient(v,n,np.stack([0*i,1+i,1+(i+1)%240],1))))
def rod(mat,P,r,k=8,flat=1.): tube(mat,P,r,k,flat)
a0=len(parts)
for (z0,z1,y0,y1) in((-.62,.02,.985,.998),(.08,.60,.985,.99)):
    Z=np.linspace(z0,z1,24); q=project(np.stack([0*Z,np.linspace(y0,y1,24),np.abs(Z)],1),0,.8,2.0); q[:,2]=Z; nn_=nrm(np.c_[q[:,:2],np.abs(q[:,2])]); nn_[:,2]*=np.sign(Z); q=q+nn_*.012; b=np.array([0,.010,0]); v=np.vstack([q-b,q+b,q-nn_*.010]); k=24; i=np.arange(k-1); t=np.vstack([np.vstack([np.stack([i+a*k,i+1+a*k,i+c*k],1),np.stack([i+1+a*k,i+1+c*k,i+c*k],1)]) for a,c in((0,1),(1,2),(2,0))]); facet(RUBBER,v,t,20)
single(a0,1); a0=len(parts)
Z=np.linspace(-.02,.30,20); q=np.stack([0*Z,1.055-.02*(Z/.3),np.abs(Z)],1); q=project(q,0,4.4,3.7); q[:,2]=Z; q[:,0]+=.014; b=np.array([0,.009,0]); v=np.vstack([q-b,q+b,q-[.014,0,0]]); k=20; i=np.arange(k-1); t=np.vstack([np.vstack([np.stack([i+a*k,i+1+a*k,i+c*k],1),np.stack([i+1+a*k,i+1+c*k,i+c*k],1)]) for a,c in((0,1),(1,2),(2,0))]); facet(RUBBER,v,t[:,::-1],20); single(a0,1)
# ---------- cabin
def rb(c,h,r):
    c,h=np.array(c,float),np.array(h,float); return lambda p:(lambda q:np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r)(np.abs(p-c)-h+r)
def tilt(F,o,a):
    o=np.array(o,float); ca,sa=np.cos(a),np.sin(a)
    def g(p): q=p-o; return F(np.stack([ca*q[:,0]+sa*q[:,1],-sa*q[:,0]+ca*q[:,1],q[:,2]],1)+o)
    return g
sm=B.smin
def seat(s0,y0,z0):
    base=rb((s0,y0,z0),(.26,.075,.25),.06); bk=tilt(rb((s0+.27,y0+.33,z0),(.060,.34,.235),.055),(s0+.27,y0,z0),-.28); hd_=tilt(rb((s0+.27,y0+.755,z0),(.050,.085,.125),.045),(s0+.27,y0,z0),-.28)
    bol=lambda p:np.minimum(tilt(rb((s0+.235,y0+.30,z0-.205),(.075,.25,.05),.045),(s0+.27,y0,z0),-.28)(p),tilt(rb((s0+.235,y0+.30,z0+.205),(.075,.25,.05),.045),(s0+.27,y0,z0),-.28)(p))
    return lambda p:sm(np.minimum(sm(base(p),bk(p),.03),hd_(p)),bol(p),.02)
F=seat(1.98,.56,.37); blob(SEAT,F,(1.65,.42,.05),(2.62,1.40,.68),.025)
F=lambda p:sm(rb((3.02,.55,.0),(.26,.08,.66),.06)(p),tilt(rb((3.32,.86,0),(.065,.30,.64),.055),(3.32,.55,0),-.35)(p),.03); blob(SEAT,F,(2.7,.42,0),(3.75,1.26,.72),.03)
for z0 in(.38,0): blob(SEAT,tilt(rb((3.45,1.13,z0),(.045,.075,.12),.04),(3.45,1.13,0),-.35),(3.3,1.0,max(0,z0-.16)),(3.6,1.26,z0+.16),.025)
F=lambda p:B.smax(rb((1.42,.80,0),(.36,.145,.74),.07)(p),(p[:,1]-.95+.0*p[:,0]),.03); blob(DARK,F,(1.0,.6,0),(1.85,.98,.78),.035)
a0=len(parts); th=np.linspace(0,2*np.pi,49); a_=.42; O=np.array([1.80,.90,.37]); 
ring=O+.182*np.cos(th)[:,None]*np.array([0,0,1.])+.182*np.sin(th)[:,None]*np.array([a_,1.,0])/np.hypot(a_,1); tube(RUBBER,ring,.015,8); 
Yw=np.array([a_,1,0])/np.hypot(a_,1); prism(RUBBER,[(-.17,-.012),(-.05,-.05),(-.02,-.17),(.02,-.17),(.05,-.05),(.17,-.012),(.17,.02),(.05,.05),(-.05,.05),(-.17,.02)],O,[0,0,-1.],Yw,.02); single(a0,-1)
F=rb((1.98,1.262,0),(.012,.034,.125),.012); blob(RUBBER,F,(1.94,1.2,0),(2.02,1.32,.15),.012)
v=np.array([(1.0,.5,0),(3.95,.5,0),(3.95,.5,.80),(1.0,.5,.80),(3.40,.90,0),(4.05,.90,0),(3.84,.90,.70),(3.40,.90,.72)]); parts.append((DARK,v,np.tile([0,1.,0],(8,1)),orient(v,np.tile([0,1.,0],(8,1)),np.array([(0,1,2),(0,2,3),(4,5,6),(4,6,7)]))))
