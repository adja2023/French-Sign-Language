import os,glob,numpy as np
N=24;B=6
def feat(seq):
    s=np.asarray(seq);w=s[:,0:1,:];x=s-w;sc=np.linalg.norm(s[:,9,:2]-s[:,0,:2],axis=1)[:,None,None]+1e-6
    return (x/sc).reshape(len(s),-1)
def res(f,n=N):
    i=np.linspace(0,len(f)-1,n);a=np.floor(i).astype(int);b=np.minimum(a+1,len(f)-1);w=(i-a)[:,None];return f[a]*(1-w)+f[b]*w
def dtw(A,Bm):
    n,m=len(A),len(Bm);D=np.full((n+1,m+1),1e9);D[0,0]=0
    for i in range(1,n+1):
        for j in range(max(1,i-B),min(m,i+B)+1):
            D[i,j]=np.linalg.norm(A[i-1]-Bm[j-1])+min(D[i-1,j],D[i,j-1],D[i-1,j-1])
    return D[n,m]/(n+m)
L={}
for p in glob.glob('/tmp/lm/*.npy'):
    c,w=os.path.basename(p)[:-4].split('__');a=np.load(p)
    if len(a)>=8:L[(c,w)]=res(feat(a))
tmpl={w:f for (c,w),f in L.items() if c=='jauvert'};print('templates (jauvert words with hand detected):',len(tmpl))
for qc in ['education-nationale','elix']:
    qs=[(w,f) for (c,w),f in L.items() if c==qc and w in tmpl]
    if not qs:continue
    top1=top5=0;rk=[]
    for w,f in qs:
        d=sorted((dtw(f,t),k) for k,t in tmpl.items());ks=[k for _,k in d];r=ks.index(w)+1;rk.append(r);top1+=r==1;top5+=r<=5
    print(f"queries from {qc}: {len(qs)} | candidates {len(tmpl)} | top-1 {top1}/{len(qs)} | top-5 {top5}/{len(qs)} | median rank {int(np.median(rk))} | chance top-1 {100/len(tmpl):.1f}%")
# same-signer sanity (query = template itself, noise-free) skipped on purpose: that is leakage
