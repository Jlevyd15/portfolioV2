# 18" five-spoke wheel, tyre, disc and caliper. Local frame: (x, y) in the wheel plane, z outwards.
WP=len(parts); R0=.2365
def dish(r): r=np.asarray(r); return .052+.030*np.clip(r/R0,0,1)**2.2-.004*np.clip((r-.225)/.0115,0,1)**2
def disc(rs,na,zf):
    th=np.linspace(0,2*np.pi,na,endpoint=False); rs=np.asarray(rs); v=np.vstack([[0,0,float(zf(0.))]]+[np.c_[r*np.cos(th),r*np.sin(th),np.full(na,float(zf(r)))] for r in rs]); i=np.arange(na);j=(i+1)%na
    t=[np.stack([0*i,1+i,1+j],1)]+[q for a in range(len(rs)-1) for q in(np.stack([1+a*na+i,1+(a+1)*na+i,1+a*na+j],1),np.stack([1+a*na+j,1+(a+1)*na+i,1+(a+1)*na+j],1))]; return M(v,np.vstack(t))
def nz(v,zf): r=np.hypot(v[:,0],v[:,1])+1e-9; s=(zf(r+1e-4)-zf(np.maximum(r-1e-4,0)))/2e-4; n=np.c_[-s*v[:,0]/r,-s*v[:,1]/r,np.ones(len(v))]; return n/np.linalg.norm(n,axis=1,keepdims=True)
def pol(L): return np.array([(r*R0*np.cos(np.radians(a)),r*R0*np.sin(np.radians(a))) for a,r in L])
arcp=lambda a,b,r,n=8:[(x,r) for x in np.linspace(a,b,n)]
face=arcp(46,81,.96)+[(87,.83),(93,.68),(91,.50),(85,.36)]+arcp(80,55,.30,4)+[(49,.35),(47,.50),(46,.75)]
back=arcp(52,79,.94)+[(85,.82),(91,.68),(89,.50),(83,.375)]+arcp(78,63,.335,4)+[(59,.40),(55,.55),(53,.75)]
lug=[(.0125*np.cos(a),.0125*np.sin(a)) for a in np.linspace(0,2*np.pi,24,endpoint=False)]
def plate(shape,s,zf,mat,depth,dmat,lugs=True,rmax=R0,bev=.0016):
    d=disc(np.linspace(.012,rmax,34),240,zf); holes=[]
    for k in range(5):
        a=k*2*np.pi/5; Rm=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]); 
        Ps=[smooth(pol(shape),160,True,s)@Rm]+([np.array(lug)@np.eye(2)+pol([(90+k*72,.245)])[0]] if lugs else [])
        for P in Ps:
            for o in(bev,0):
                v2,I,O,_=split(d,polydist(P,d.v[:,:2])-o,np.linalg.norm(d.v[d.t].mean(1)[:,:2]-P.mean(0),axis=1)<.14); 
                if o==0: d=M(v2,O); holes.append(I)
                else: d=M(v2,np.vstack([I,O]))
    n=nz(d.v,zf); n0=n.copy(); v=d.v
    for H in holes:
        b=np.unique(boundary(H)); c=v[np.unique(H)].mean(0)
        e=boundary(H); t_=v[e[:,1]]-v[e[:,0]]; o=np.c_[-t_[:,1],t_[:,0],0*t_[:,0]]; o/=np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9); acc=np.zeros_like(v); np.add.at(acc,e[:,0],o);np.add.at(acc,e[:,1],o); w=acc[b]; w/=np.maximum(np.linalg.norm(w,axis=1,keepdims=True),1e-9); n[b]=n0[b]+w*.8
        A=v[e]; q=np.stack([A[:,0],A[:,1],A[:,1]-[0,0,depth],A[:,0]-[0,0,depth]],1).reshape(-1,3); i=np.arange(len(e))[:,None]*4; fc=np.vstack([i+[0,2,1],i+[0,3,2]]); facet(dmat,q,fc,40)
    n/=np.linalg.norm(n,axis=1,keepdims=True); u,i=np.unique(d.t,return_inverse=True); parts.append((mat,v[u],n[u],i.reshape(-1,3)))
plate(face,.0045,dish,ALU,.006,BLACK); plate(back,.004,lambda r:dish(r)-.005,BLACK,.034,BLACK,lugs=False,rmax=.231)
Zx=[0,0,1.]
lathe(ALU,[(.078,.2355),(.0815,.2375),(.083,.2405),(.082,.2425),(.078,.243)],[0,0,0],Zx,120)
lathe(DARK,[(.060,.232),(.03,.220),(-.09,.214),(-.10,.226)],[0,0,0],Zx,80)
# tyre: 225/40 R18 with a rounded shoulder, rim guard and tread grooves
ty=[(.076,.236),(.088,.2415),(.0955,.2425),(.0985,.2470),(.0965,.2510),(.1035,.262),(.1065,.274),(.1070,.286),(.1050,.2965),(.1005,.3045),(.0935,.3105),(.0850,.3138),(.070,.3158)]
for z in(.050,.017,-.017,-.050): ty+=[(z+.006,.3172),(z+.0052,.3102),(z-.0052,.3102),(z-.006,.3172)]
ty+=[(-.070,.3158),(-.085,.3138),(-.0935,.3105),(-.1005,.3045),(-.107,.286),(-.1035,.262),(-.098,.247),(-.09,.236)]
lathe(RUBBER,ty,[0,0,0],Zx,96)
for k in range(5):  # nuts, sunk in their holes
    c=pol([(90+k*72,.245)])[0]; lathe(CHROME,[(0,.0001),(0,.0065),(-.004,.0082),(-.02,.0085)][::-1],[c[0],c[1],.041],Zx,6)
lathe(BLACK,[(0,.0325),(.004,.0315),(.0045,.0001)],[0,0,.051],Zx,40)
def vwf(R,o):
    st=lambda *p:prism(CHROME,np.array(p)*R,[0,0,o],[1,0,0],[0,1,0],.0016)
    for q in(1,-1):
        st(*[(q*x,y) for x,y in((0,.07),(0,.27),(.335,.875),(.49,.80),(.085,.07))]); st(*[(q*x,y) for x,y in((0,-.05),(.105,-.05),(.355,-.62),(.72,.50),(.835,.35),(.415,-.845),(.30,-.885),(.045,-.255),(0,-.255))])
    lathe(CHROME,[(o,R),(o+.0018,R*.99),(o+.0018,R*.90),(o,R*.89)],[0,0,0],Zx,40)
vwf(.027,.0545)
for i in range(WP,len(parts)): parts[i]=(parts[i][0]+200,)+parts[i][1:]
HP=len(parts)   # what stays still behind the wheel
lathe(BRAKE+1,[(.018,.07),(.018,.168),(.012,.1705),(-.006,.1705),(-.012,.168)],[0,0,0],Zx,72); lathe(DARK,[(.018,.0701),(.045,.069),(.047,.060),(.047,0.001)],[0,0,0],Zx,48)
def cal(p):
    x,y,z=p.T; r=np.hypot(x,y); a=np.arctan2(y,x); d=np.maximum(np.abs(r-.148)-.034,np.abs(a)*.148-.082); e=B.smax(d,np.abs(z-.012)-.040,.014); return np.maximum(e,-(np.maximum(np.abs(z-.003)-.016,r-.172)))
blob(BRAKE,cal,(.05,-.12,-.04),(.20,.12,.06),.008)
prism(CHROME,[(.137,-.040),(.153,-.040),(.153,.040),(.137,.040)],[0,0,.0515],[1,0,0],[0,1,0],.0012) if 0 else None
for i in range(HP,len(parts)): parts[i]=(parts[i][0]+300,)+parts[i][1:]
