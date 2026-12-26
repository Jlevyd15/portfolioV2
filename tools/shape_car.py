# Shapes the stand-in car body as a distance field and meshes it. Needs numpy, scipy and scikit-image.
import numpy as np
from scipy.interpolate import PchipInterpolator as P
from skimage.measure import marching_cubes
def C(*p):
    a=np.array(p,float); f=P(a[:,0],a[:,1]); lo,hi=a[0,0],a[-1,0]
    return lambda t:f(np.clip(t,lo,hi))
def smax(a,b,k): h=np.clip(.5+.5*(a-b)/k,0,1); return b+(a-b)*h+k*h*(1-h)
def smin(a,b,k): return -smax(-a,-b,k)
G=lambda x,m,s:np.exp(-((x-m)/s)**2)
FX,RX,WY=.86,3.49,.318           # axles measured from the nose, wheel centre height
hood=C((0,.70),(.10,.765),(.25,.825),(.5,.880),(.85,.930),(1.15,.965),(1.4,.985),(2,.985),(3,1.0),(3.7,1.02),(4.05,1.0),(4.3,.96))
bottom=C((0,.20),(.3,.165),(1.2,.155),(3.1,.155),(3.9,.2),(4.3,.27))
nose=C((.15,.15),(.22,.075),(.34,.02),(.47,0),(.56,.012),(.64,.028),(.72,.060),(.8,.17),(.86,.32))
tail=C((.2,4.12),(.3,4.20),(.44,4.255),(.6,4.262),(.675,4.245),(.71,4.19),(.8,4.175),(.93,4.135),(1.05,4.09))
plan=C((0,.80),(.4,.868),(.86,.892),(1.4,.882),(2.2,.880),(3.0,.890),(3.49,.899),(3.9,.875),(4.26,.80))
sect=C((.15,.085),(.22,.035),(.32,.012),(.45,.008),(.60,.012),(.70,.016),(.752,.0),(.80,.012),(.88,.045),(.95,.085),(1.05,.15))
roof=C((.0,-.6),(.95,.86),(1.15,.965),(1.5,1.165),(1.8,1.325),(2.0,1.402),(2.2,1.437),(2.5,1.452),(2.9,1.445),(3.4,1.412),(3.8,1.372),(3.99,1.35))
back=C((.9,4.165),(1.0,4.125),(1.15,4.045),(1.28,3.975),(1.33,3.955),(1.45,3.94))
cw=C((.9,.835),(1.0,.80),(1.1,.755),(1.2,.705),(1.3,.65),(1.38,.60),(1.45,.55))
cpl=C((1.0,-.12),(1.5,-.05),(2.0,0),(2.8,.0),(3.4,-.012),(3.9,-.05),(4.2,-.09))
def sdf(s,y,z):
    z=np.sqrt(z*z+1e-6)
    r1=np.hypot(s-FX,y-WY); r2=np.hypot(s-RX,y-WY)
    fl=.013*(G(r1,.375,.045)+G(r2,.375,.05))*(y>WY-.2)
    # lower body
    crown=.055*(z/.8)**2.4*np.clip(1.6-s,0,1)+.02*(z/.8)**2
    crease=.008*G(z-(.30+.22*np.clip(s,0,1.2)),0,.03)*np.clip((1.25-s)*3,0,1)*np.clip((s-.12)*6,0,1)
    top=(y-hood(s)+crown-crease)*.93
    bot=bottom(s)-y
    side=z-(plan(s)-sect(y)+fl)
    zz=np.clip(z/.88,0,1.2)
    nf=nose(y)+.34*zz**3.6+.05*zz**2-s
    tf=s-(tail(y)-.17*zz**4-.035*zz**2)
    a=smax(top,side,.05); a=smax(a,bot,.05); a=smax(a,nf*.85,.055); a=smax(a,tf,.035)
    # cabin
    top2=(y-roof(s)+.05*(z/.6)**2.4)*.9
    ws=np.clip(1.9-s,0,1); top2=top2+.13*ws*(z/.7)**2.5
    side2=(z-(cw(y)+cpl(s)))*.93
    bk=(s-(back(y)-.10*(z/.6)**3))*.93
    b=smax(top2,side2,.06); b=smax(b,bk,.03); b=np.maximum(b,.8-y)
    f=smin(a,b,.022)
    # roof spoiler
    sp=np.maximum(np.maximum(np.abs(y-(1.352-.10*(s-3.95)-.045*(z/.6)**2.4))-.014,np.abs(s-3.985+.07*(z/.6)**2)-.075),z-.575)
    f=smin(f,sp,.02)
    # front lower intakes and grille slots, a little recess
    def rec(cz,cy,hz,hy,d): return d*np.clip(1-np.maximum(np.abs(z-cz)/hz,np.abs(y-cy)/hy)**8,0,1)
    fr=np.clip((.55-s)*6,0,1)
    f=f+fr*(rec(0,.315,.50,.075,.03)+rec(.70,.36,.10,.07,.025))
    f=f+np.clip((s-4.1)*20,0,1)*rec(0,.575,.27,.065,.012)
    # wheel wells
    w=np.maximum(.352-np.minimum(r1,r2),.60-z); f=smax(f,-np.maximum(np.minimum(r1,r2)-.352,.60-z),.008)
    # mirrors
    m=np.sqrt(((s-1.63)/.095)**2+((y-1.035)/.075)**2+((z-.965)/.115)**2); m=(m-1)*.08
    arm=np.maximum(np.hypot((s-1.6)/1.6,(y-.985))-.022,np.abs(z-.86)-.07)
    f=np.minimum(f,smin(m,arm,.03))
    # fin aerial
    fin=np.maximum(np.maximum(np.abs(z)-.012,(y-1.44)-.055*np.clip((s-3.35)/.17,0,1)),np.abs(s-3.45)-.09)
    return smin(f,fin,.02)
def grad(p,e=.002):
    g=[]
    for i in range(3):
        d=np.zeros(3);d[i]=e
        g.append((sdf(*(p+d).T)-sdf(*(p-d).T))/(2*e))
    return np.stack(g,1)
if __name__=='__main__':
    import sys
    h=.018
    S=np.arange(-.1,4.4,h);Y=np.arange(.08,1.56,h);Z=np.arange(-1.12,1.12+h,h)
    V=sdf(*np.meshgrid(S,Y,Z,indexing='ij'))
    v,t,_,_=marching_cubes(V,0,spacing=(h,h,h)); v+=[S[0],Y[0],Z[0]]
    for _ in range(4):
        g=grad(v);n2=(g*g).sum(1); st=(sdf(*v.T)/np.maximum(n2,.05))[:,None]*g
        l=np.linalg.norm(st,axis=1,keepdims=True); v-=st*np.minimum(1,h*.5/np.maximum(l,1e-9))
    n=grad(v,.004);n/=np.linalg.norm(n,axis=1,keepdims=True)
    # face orientation
    fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); fl=(fn*n[t[:,0]]).sum(1)<0; t[fl]=t[fl][:,::-1]
    # degenerate faces
    ar=np.linalg.norm(fn,axis=1); t=t[ar>1e-9]
    # world: x forward (nose +2.13), y up
    p=np.stack([2.13-v[:,0],v[:,1],-v[:,2]],1); nn=np.stack([-n[:,0],n[:,1],-n[:,2]],1)
    q=np.round(p/2.5*32767).astype('<i2'); m=np.round(nn*127).astype('i1')
    with open(sys.argv[1],'wb') as f:
        f.write(np.array([len(q),len(t)],'<u4').tobytes()); f.write(q.tobytes()); 
        f.write(b'\0'*((4-(f.tell()%4))%4)); f.write(t.astype('<u4').tobytes()); f.write(m.tobytes())
    print(len(q),len(t))
