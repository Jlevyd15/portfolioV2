# Splits a triangle mesh along the zero line of a scalar field, so panel edges are exact rather than stair-stepped.
import numpy as np
class M:
    def __init__(s,v,t): s.v=v; s.t=t
def split(m,d,mask=None,eps=2e-4):
    """d: value per vertex. Returns new vertices, inside tris (d<0), outside tris, per-vertex d. Shares vertices along the cut."""
    v,t=m.v,m.t; d=d.copy(); d[np.abs(d)<eps]=0
    sg=np.sign(d)[t]; mx=sg.max(1);mn=sg.min(1); cut=(mx>0)&(mn<0)
    if mask is not None: cut&=mask
    ins=(~cut)&((d[t].sum(1)<0)); out=(~cut)&~ins
    if mask is not None: ins&=mask; out=(~cut)&~ins
    T=t[cut]; nv=len(v)
    if not len(T): return v,t[ins],t[out],d
    E=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); E.sort(1)
    key=E[:,0].astype(np.int64)*nv+E[:,1]; uk,inv=np.unique(key,return_inverse=True)
    a,b=uk//nv,uk%nv; da,db=d[a],d[b]; cr=da*db<0
    k=np.where(cr,da/np.where(cr,da-db,1),0)[:,None]; idx=np.full(len(uk),-1); idx[cr]=nv+np.arange(cr.sum())
    v2=np.vstack([v,(v[a]+(v[b]-v[a])*k)[cr]]); d2=np.concatenate([d,np.zeros(cr.sum())])
    e=idx[inv].reshape(3,-1).T; I=[t[ins]];O=[t[out]]
    for r in range(3):   # rotate so that vertex 0 is the one alone, or the one on the line
        A,B,C=T[:,r],T[:,(r+1)%3],T[:,(r+2)%3]; ab,bc,ca=e[:,r],e[:,(r+1)%3],e[:,(r+2)%3]
        q=(ab>=0)&(ca>=0); p=np.stack([A,ab,ca],1)[q]; r1=np.stack([ab,B,C],1)[q]; r2=np.stack([ab,C,ca],1)[q]; neg=d[A[q]]<0
        I+=[p[neg],r1[~neg],r2[~neg]]; O+=[p[~neg],r1[neg],r2[neg]]
        q=(bc>=0)&(ab<0)&(ca<0); x=np.stack([A,B,bc],1)[q]; y=np.stack([A,bc,C],1)[q]; neg=d[B[q]]<0
        I+=[x[neg],y[~neg]]; O+=[x[~neg],y[neg]]
    return v2,np.vstack(I),np.vstack(O),d2
def boundary(t):
    e=np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); s=np.sort(e,1); n=s.max()+1
    k=s[:,0].astype(np.int64)*n+s[:,1]; u,i,c=np.unique(k,return_index=True,return_counts=True); return e[i[c==1]]
def polydist(P,Q,closed=True):
    """signed (inside negative) distance from points Q to polygon P, or distance and side for an open line"""
    P=np.asarray(P,float); A=P if closed else P[:-1]; B=np.roll(P,-1,0) if closed else P[1:]
    best=np.full(len(Q),1e9); side=np.zeros(len(Q)); ins=np.zeros(len(Q),bool); end=np.zeros(len(Q))
    n=len(A)
    for i in range(n):
        a,b=A[i],B[i]; ab=b-a; w=Q-a; L=ab@ab
        if L<1e-14: continue
        u=w@ab/L; uc=np.clip(u,0,1); r=w-uc[:,None]*ab; dd=np.einsum('ij,ij->i',r,r); c=ab[0]*w[:,1]-ab[1]*w[:,0]
        m=dd<best; best[m]=dd[m]; side[m]=np.sign(c[m]); end[m]=((i==0)&(u<0)|(i==n-1)&(u>1))[m]*np.maximum(-u,u-1)[m]*np.sqrt(L)
        if closed: 
            x=((a[1]>Q[:,1])!=(b[1]>Q[:,1])); ins^=x&(Q[:,0]<ab[0]*(Q[:,1]-a[1])/(ab[1] if ab[1] else 1e-12)+a[0])
    best=np.sqrt(best)
    return np.where(ins,-best,best) if closed else (best*np.where(side==0,1,side),end)
def smooth(P,n=200,closed=True,s=.0,corner=None):
    """resample evenly, then round corners a little"""
    P=np.asarray(P,float); Q=np.vstack([P,P[:1]]) if closed else P
    L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]; u=np.linspace(0,L[-1],n,endpoint=not closed)
    R=np.stack([np.interp(u,L,Q[:,k]) for k in range(Q.shape[1])],1)
    if s:
        from scipy.ndimage import gaussian_filter1d as g
        R0=R; R=g(R,s/(L[-1]/n),axis=0,mode='wrap' if closed else 'nearest')
        if not closed: w=np.clip(np.minimum(u,L[-1]-u)/(3*s),0,1)[:,None]; R=R0*(1-w)+R*w
    return R
