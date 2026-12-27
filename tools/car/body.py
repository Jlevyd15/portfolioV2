# The smooth body surface as a distance field. knots.json holds the curves fitted to the photos; K below is the first guess.
import numpy as np
from scipy.interpolate import PchipInterpolator as P, CubicSpline
from skimage.measure import marching_cubes
def C(*p,w=0):
    # a curve through the measured points, with the curvature evened out over a width w so that reflections flow
    a=np.array(p,float); f=P(a[:,0],a[:,1]); lo,hi=a[0,0],a[-1,0]
    if not w: return lambda t:f(np.clip(t,lo,hi))
    st=w/8; x=np.arange(lo-4*w,hi+4*w,st); sl=(a[1,1]-a[0,1])/(a[1,0]-a[0,0]),(a[-1,1]-a[-2,1])/(a[-1,0]-a[-2,0])
    y=f(np.clip(x,lo,hi))+np.minimum(x-lo,0)*sl[0]+np.maximum(x-hi,0)*sl[1]
    k=np.exp(-.5*(np.arange(-32,33)/8)**2); k/=k.sum(); g=CubicSpline(x[32:-32],np.convolve(y,k,'valid'))
    return lambda t:g(np.clip(t,x[32],x[-33]))
def smax(a,b,k): h=np.clip(.5+.5*(a-b)/k,0,1); return b+(a-b)*h+k*h*(1-h)
def smin(a,b,k): return -smax(-a,-b,k)
G=lambda x,m,s:np.exp(-((x-m)/s)**2)
FX,RX,WY=.86,3.491,.312           # axles measured from the nose, wheel centre height
K=dict(
 hood=[(0,.66),(.10,.70),(.25,.755),(.5,.83),(.85,.92),(1.05,.975),(1.4,.99),(2,.985),(3,1.0),(3.7,1.02),(4.05,1.0),(4.3,.96)],
 bottom=[(0,.20),(.3,.165),(1.2,.155),(3.1,.155),(3.9,.2),(4.3,.27)],
 nose=[(.15,.10),(.22,.04),(.30,.005),(.42,.02),(.50,.03),(.58,.02),(.64,.045),(.70,.075),(.76,.14),(.86,.32)],
 tail=[(.2,4.12),(.3,4.20),(.40,4.255),(.52,4.262),(.62,4.25),(.67,4.21),(.72,4.19),(.80,4.19),(.88,4.17),(.96,4.13),(1.05,4.07)],
 plan=[(0,.80),(.4,.862),(.86,.892),(1.4,.882),(2.2,.880),(3.0,.890),(3.49,.899),(3.9,.875),(4.26,.80)],
 sect=[(.15,.085),(.22,.035),(.32,.012),(.45,.008),(.60,.012),(.70,.016),(.752,.0),(.80,.012),(.88,.045),(.95,.085),(1.05,.15)],
 crease=[(.10,.458),(.22,.463),(.31,.488),(.40,.500),(.48,.520),(.64,.585),(.79,.628),(.92,.665),(1.15,.710)],
 roof=[(0,-.6),(.95,.93),(1.15,1.03),(1.4,1.16),(1.65,1.285),(1.83,1.355),(2.1,1.42),(2.45,1.440),(2.9,1.437),(3.4,1.415),(3.7,1.385),(3.99,1.345)],
 back=[(.9,4.14),(1.0,4.09),(1.12,4.03),(1.25,3.965),(1.33,3.93),(1.45,3.90)],
 cw=[(.9,.835),(1.0,.80),(1.1,.755),(1.2,.705),(1.3,.65),(1.38,.60),(1.45,.55)],
 cpl=[(1.0,-.06),(1.5,-.03),(2.0,0),(2.8,.0),(3.4,-.012),(3.9,-.05),(4.2,-.09)],
 co=[(0,.055),(1,.36),(2,3.6),(3,.17),(4,.13),(5,.05),(6,.10),(7,.05)])
W=dict(crease=.05,hood=.09,bottom=.1,nose=.012,tail=.012,plan=.16,sect=.011,roof=.07,back=.06,cw=.03,cpl=.2)
def setk(k):
    for n,v in k.items():
        if n!='co': globals()[n]=C(*v,w=W.get(n,0))
    globals()['co']=[v for _,v in k['co']]
setk(K)
def sdf(s,y,z,bare=False):
    z=np.sqrt(z*z+1e-6)
    r1=np.hypot(s-FX,y-WY); r2=np.hypot(s-RX,y-WY)
    fl=.013*(1/(1+np.exp((r1-.408)/.0075))+1/(1+np.exp((r2-.412)/.0075)))*(y>WY-.2)   # a flat lip round each wheel, ending in a crease
    # lower body
    dent=.010*(np.exp(-((s-2.255)/.085)**4-((y-.845)/.030)**2)+np.exp(-((s-3.175)/.085)**4-((y-.873)/.030)**2))
    pl=.020/(1+np.exp((smax((z-.32)*.8+(y-.51)*.45,np.abs(y-.507)-.052,.03))/.014))*(s>4)
    crown=co[0]*(z/.8)**2.4*np.clip(1.6-s,0,1)+.02*(z/.8)**2
    # the hood: a flat middle that breaks along a crease on each side, from the grille's corner back to the windscreen
    t=np.clip((s-.98)/.22,0,1); t=t*t*(3-2*t); fold=.030*(z/.8)**2+.19*.007*np.logaddexp(0,(z-crease(s))/.007)
    top=(y-hood(s)+fold+(crown-fold)*t)*.93
    bot=bottom(s)-y
    side=z-(plan(s)-sect(y)+fl)+dent
    zz=np.clip(z/.88,0,1.2)
    nf=nose(y)+co[1]*zz**co[2]+.05*zz**2-s
    up=np.clip((y-.90)/.11,0,1); up=up*up*(3-2*up)   # the corner tightens towards the glass, and the bumper's shoulder climbs as it goes round
    tf=s-(tail(y-.046*np.clip(z/.62,0,1.4)**3*np.clip((.80-y)/.1,0,1))-(co[3]+.34*up)*zz**4-.035*zz**2)+pl
    a=smax(top,side,.05); a=smax(a,bot,.05); a=smax(a,nf*.85,.055); a=smax(a,tf,.035)
    # cabin
    top2=(y-roof(s)+co[5]*(np.abs(z)/.6)**2.4)*.9
    ws=np.clip(1.9-s,0,1); top2=top2+co[4]*ws*(z/.7)**2.5
    side2=(z-(cw(y)+cpl(s)))*.93
    bk=(s-(back(y)-co[6]*(z/.6)**4))*.93
    b=smax(top2,side2,.06); b=smax(b,bk,.03); b=np.maximum(b,.8-y)
    f=smin(a,b,.022)
    if bare: return f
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
