import os,glob,numpy as np
N=24;B=6
def res(f,n=N):
    i=np.linspace(0,len(f)-1,n);a=np.floor(i).astype(int);b=np.minimum(a+1,len(f)-1);w=(i-a)[:,None];return f[a]*(1-w)+f[b]*w
def base(s):
    x=s-s[:,0:1,:];sc=np.linalg.norm(s[:,9,:2]-s[:,0,:2],axis=1)[:,None,None]+1e-6;return (x/sc).reshape(len(s),-1)
iu=np.triu_indices(21,1)
def dist_feat(s):   # rotation/scale invariant pairwise distances
    d=np.linalg.norm(s[:,:,None,:]-s[:,None,:,:],axis=-1)[:,iu[0],iu[1]];sc=np.linalg.norm(s[:,9]-s[:,0],axis=1)[:,None]+1e-6;return d/sc
def mirror(s): m=s.copy();m[:,:,0]=1-m[:,:,0];return m
def dtw(A,Bm):
    n,m=len(A),len(Bm);D=np.full((n+1,m+1),1e9);D[0,0]=0
    for i in range(1,n+1):
        for j in range(max(1,i-B),min(m,i+B)+1):
            D[i,j]=np.linalg.norm(A[i-1]-Bm[j-1])+min(D[i-1,j],D[i,j-1],D[i-1,j-1])
    return D[n,m]/(n+m)
raw={}
for p in glob.glob('/tmp/lm/*.npy'):
    c,w=os.path.basename(p)[:-4].split('__');a=np.load(p)
    if len(a)>=8:raw[(c,w)]=a
tm={w:a for (c,w),a in raw.items() if c=='jauvert'}
qs=[(w,a) for (c,w),a in raw.items() if c!='jauvert' and w in tm]
print('templates',len(tm),'queries',len(qs))
def run(name,F,mirror_min=False,static=False):
    T={k:res(F(a)) for k,a in tm.items()};r1=r5=0;rk=[]
    for w,a in qs:
        q=res(F(a));qm=res(F(mirror(a))) if mirror_min else None;sc=[]
        for k,t in T.items():
            if static: d=np.linalg.norm(q.mean(0)-t.mean(0))
            else:
                d=dtw(q,t)
                if qm is not None:d=min(d,dtw(qm,t))
            sc.append((d,k))
        ks=[k for _,k in sorted(sc)];r=ks.index(w)+1;rk.append(r);r1+=r==1;r5+=r<=5
    print(f"{name:34} top1 {r1}/{len(qs)} ({100*r1/len(qs):.0f}%) top5 {r5}/{len(qs)} ({100*r5/len(qs):.0f}%) median rank {int(np.median(rk))}/{len(T)}")
run('wrist-normalised coords (current)',base)
run('pairwise distances (rotation-inv.)',dist_feat)
run('coords + mirror (left/right hand)',base,mirror_min=True)
run('distances + mirror',dist_feat,mirror_min=True)
run('static hand-shape only (mean dist)',dist_feat,static=True)
