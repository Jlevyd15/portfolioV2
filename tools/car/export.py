# Writes every part, joined by material, for tools/pack_car.mjs
import sys
exec(open('build.py').read())
out={}
for mt,v,n,t in parts:
    v=v.astype('f8'); n=n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    if mt<200: v=np.c_[2.13-v[:,0],v[:,1:]]; n=n*[-1,1,1]; t=t[:,::-1]
    out.setdefault(mt,[]).append((v,n,t))
with open([a for a in sys.argv[1:] if a!='-f'][0],'wb') as fh:
    fh.write(np.array([len(out)],'<u4').tobytes())
    for mt,L in sorted(out.items()):
        o=np.cumsum([0]+[len(v) for v,_,_ in L]); V_=np.vstack([v for v,_,_ in L]); N_=np.vstack([n for _,n,_ in L]); T_=np.vstack([t+k for (_,_,t),k in zip(L,o)])
        fh.write(np.array([mt,len(V_),len(T_)],'<u4').tobytes()); fh.write(V_.astype('<f4').tobytes()); fh.write(N_.astype('<f4').tobytes()); fh.write(T_.astype('<u4').tobytes()); print(mt,len(V_),len(T_))
