# 18" five-spoke wheel, tyre, disc and caliper. Local frame: (x, y) in the wheel plane, z outwards.
WP=len(parts); R0=.2365
def dish(r): r=np.asarray(r); return .052+.030*np.clip(r/R0,0,1)**2.2-.004*np.clip((r-.225)/.0115,0,1)**2
def disc(rs,na,zf):
    th=np.linspace(0,2*np.pi,na,endpoint=False); rs=np.asarray(rs); v=np.vstack([[0,0,float(zf(0.))]]+[np.c_[r*np.cos(th),r*np.sin(th),np.full(na,float(zf(r)))] for r in rs]); i=np.arange(na);j=(i+1)%na
    t=[np.stack([0*i,1+i,1+j],1)]+[q for a in range(len(rs)-1) for q in(np.stack([1+a*na+i,1+(a+1)*na+i,1+a*na+j],1),np.stack([1+a*na+j,1+(a+1)*na+i,1+(a+1)*na+j],1))]; return M(v,np.vstack(t))
def nz(v,zf): r=np.hypot(v[:,0],v[:,1])+1e-9; s=(zf(r+1e-4)-zf(np.maximum(r-1e-4,0)))/2e-4; n=np.c_[-s*v[:,0]/r,-s*v[:,1]/r,np.ones(len(v))]; return n/np.linalg.norm(n,axis=1,keepdims=True)
def pol(L): return np.array([(r*R0*np.cos(np.radians(a)),r*R0*np.sin(np.radians(a))) for a,r in L])
arcp=lambda a,b,r,n=8:[(x,r) for x in np.linspace(a,b,n)]
circ=lambda c,r,n=24:np.array([(c[0]+r*np.cos(a),c[1]+r*np.sin(a)) for a in np.linspace(0,2*np.pi,n,endpoint=False)])
# traced from photos of the car: five blades with a machined face, each with a black arm along its clockwise side
face=arcp(24,61.8,.948,12)+[(74.6,.779),(100,.18),(125,.150),(105,.13),(85,.15),(77,.215)]
open_=arcp(25.5,60.5,.94,12)+[(65.6,.341),(56,.30),(46,.345)]
lug=circ((0,0),.0098)
def plate(shape,s,zf,mat,depth,dmat,lugs=None,hub=None,rmax=R0,bev=.0014,slot=None):
    d=disc(np.linspace(.012,rmax,38),270,zf); holes=[]
    L=[(smooth(pol(shape),200,True,s),0)]+([(lug+pol([lugs])[0],.012)] if lugs else [])+([(smooth(pol(slot),120,True,.0015),.006)] if slot else [])
    todo=[(P@np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]),fl) for a in np.arange(5)*2*np.pi/5 for P,fl in L]+([(circ((0,0),hub,60),0)] if hub else [])
    for P,fl in todo:
        for o in(bev,0):
            v2,I,O,_=split(d,polydist(P,d.v[:,:2])-o,np.linalg.norm(d.v[d.t].mean(1)[:,:2]-P.mean(0),axis=1)<.15)
            if o==0: d=M(v2,O); holes.append((I,fl))
            else: d=M(v2,np.vstack([I,O]))
    n=nz(d.v,zf); n0=n.copy(); v=d.v; acc=np.zeros_like(v)
    e=boundary(d.t); e=e[np.hypot(v[e][:,:,0],v[e][:,:,1]).max(1)<rmax-1e-4]; t_=v[e[:,1]]-v[e[:,0]]; o=np.c_[t_[:,1],-t_[:,0],0*t_[:,0]]; o/=np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9); np.add.at(acc,e[:,0],o);np.add.at(acc,e[:,1],o)
    b=np.unique(e); w=acc[b]; w/=np.maximum(np.linalg.norm(w,axis=1,keepdims=True),1e-9); n[b]=n0[b]+w*.8; n/=np.linalg.norm(n,axis=1,keepdims=True)
    A=v[e]; q=np.stack([A[:,0],A[:,1],A[:,1]-[0,0,depth],A[:,0]-[0,0,depth]],1).reshape(-1,3); k=np.arange(len(e))[:,None]*4; facet(dmat,q,np.vstack([k+[0,2,1],k+[0,3,2]]),40)
    for I,fl in holes:
        if fl: u,k=np.unique(I,return_inverse=True); parts.append((DARK,v[u]-[0,0,fl],n0[u],k.reshape(-1,3)))
    u,k=np.unique(d.t,return_inverse=True); parts.append((mat,v[u],n[u],k.reshape(-1,3)))
plate(face,.0022,dish,ALU,.013,BLACK,hub=.038)
plate(open_,.0035,lambda r:dish(r)-.011+.004*np.clip((r/R0-.8)/.15,0,1),BLACK,.032,BLACK,lugs=(85,.232),rmax=.2325,slot=[(66.5,.86),(70,.80),(82,.36),(74,.335)])
Zx=[0,0,1.]
lathe(ALU,[(.078,.2355),(.0815,.2375),(.083,.2405),(.082,.2425),(.078,.243)],[0,0,0],Zx,120)
lathe(DARK,[(-.09,.236),(-.10,.226),(-.09,.214),(.03,.220),(.060,.232),(.072,.2335)],[0,0,0],Zx,80)
# tyre: 225/40 R18 with a rounded shoulder, rim guard and tread grooves
ty=[(.076,.236),(.088,.2415),(.0955,.2425),(.0985,.2470),(.0965,.2510),(.1035,.262),(.1065,.274),(.1070,.286),(.1050,.2965),(.1005,.3045),(.0935,.3105),(.0850,.3138),(.070,.3158)]
for z in(.050,.017,-.017,-.050): ty+=[(z+.006,.3172),(z+.0052,.3102),(z-.0052,.3102),(z-.006,.3172)]
ty+=[(-.070,.3158),(-.085,.3138),(-.0935,.3105),(-.1005,.3045),(-.107,.286),(-.1035,.262),(-.098,.247),(-.09,.236)]
lathe(RUBBER,ty,[0,0,0],Zx,96)
for k in range(5):  # nuts, sunk in their holes
    c=pol([(85+k*72,.232)])[0]; lathe(BLACK,[(0,.0001),(0,.0065),(-.004,.0082),(-.012,.0085)],[c[0],c[1],.036],Zx,6)
lathe(BLACK,[(.0045,.0001),(.004,.0355),(.0,.037),(-.02,.0375)],[0,0,.051],Zx,48)
def vwf(R,o):
    st=lambda *p:prism(CHROME,np.array(p)*R,[0,0,o],[1,0,0],[0,1,0],.0016)
    for q in(1,-1):
        st(*[(q*x,y) for x,y in((0,.07),(0,.27),(.335,.875),(.49,.80),(.085,.07))]); st(*[(q*x,y) for x,y in((0,-.05),(.105,-.05),(.355,-.62),(.72,.50),(.835,.35),(.415,-.845),(.30,-.885),(.045,-.255),(0,-.255))])
    lathe(CHROME,[(o,R*.89),(o+.0018,R*.90),(o+.0018,R*.99),(o,R)],[0,0,0],Zx,40)
vwf(.0315,.0552)
for i in range(WP,len(parts)): parts[i]=(parts[i][0]+200,)+parts[i][1:]
HP=len(parts)   # what stays still behind the wheel
lathe(BRAKE+1,[(.018,.07),(.018,.168),(.012,.1705),(-.006,.1705),(-.012,.168)],[0,0,0],Zx,72); lathe(DARK,[(.047,.001),(.047,.060),(.045,.069),(.018,.0701)],[0,0,0],Zx,48)
for q in([(-.085,.0),(-.085,.2135)],[(-.086,.2135),(-.086,.0)]): lathe(DARK,q,[0,0,0],Zx,64)   # closes the back of the wheel, so the road doesn't show between the spokes
def cal(p):
    x,y,z=p.T; r=np.hypot(x,y); a=np.arctan2(y,x); d=np.maximum(np.abs(r-.148)-.034,np.abs(a)*.148-.082); e=B.smax(d,np.abs(z-.012)-.040,.014); return np.maximum(e,-(np.maximum(np.abs(z-.003)-.016,r-.172)))
blob(BRAKE,cal,(.05,-.12,-.04),(.20,.12,.06),.008)
prism(CHROME,[(.137,-.040),(.153,-.040),(.153,.040),(.137,.040)],[0,0,.0515],[1,0,0],[0,1,0],.0012) if 0 else None
for i in range(HP,len(parts)): parts[i]=(parts[i][0]+300,)+parts[i][1:]
