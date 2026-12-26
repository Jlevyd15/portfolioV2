import numpy as np,json,sys
import body as B
from skimage.measure import marching_cubes
B.setk(json.load(open('knots.json')))
def grad(p,f,e=.0015):
    return np.stack([(f(p+d)-f(p-d))/(2*e) for d in np.eye(3)*e],1)
def mesh(f,lo,hi,h,it=5):
    ax=[np.arange(a,b+h,h) for a,b in zip(lo,hi)]
    V=np.stack([f(np.stack([np.full(ax[1].size*ax[2].size,s),*[q.ravel() for q in np.meshgrid(ax[1],ax[2],indexing='ij')]],1)).reshape(len(ax[1]),-1) for s in ax[0]])
    v,t,_,_=marching_cubes(V.astype('f4'),0); v=v*h+np.array(lo)
    for _ in range(it):
        g=grad(v,f); st=(f(v)/np.maximum((g*g).sum(1),.05))[:,None]*g; l=np.linalg.norm(st,axis=1,keepdims=True); v=v-st*np.minimum(1,h*.5/np.maximum(l,1e-9))
    n=grad(v,f); fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); fl=(fn*n[t[:,0]]).sum(1)<0; t=t.copy(); t[fl]=t[fl][:,::-1]
    return v,t
