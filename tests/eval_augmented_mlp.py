import os,glob,numpy as np,time
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
rng=np.random.default_rng(0);N=24;T0=time.time()
def res(f,n=N):
    i=np.linspace(0,len(f)-1,n);a=np.floor(i).astype(int);b=np.minimum(a+1,len(f)-1);w=(i-a)[:,None];return f[a]*(1-w)+f[b]*w
def base(s):
    x=s-s[:,0:1,:];sc=np.linalg.norm(s[:,9,:2]-s[:,0,:2],axis=1)[:,None,None]+1e-6;return (x/sc).reshape(len(s),-1)
def aug(a):
    a=a.copy()
    if rng.random()<.5:a[:,:,0]=1-a[:,:,0]
    th=rng.uniform(-.45,.45);c,s=np.cos(th),np.sin(th);xy=a[:,:,:2]-a[:,0:1,:2];a[:,:,:2]=np.stack([xy[...,0]*c-xy[...,1]*s,xy[...,0]*s+xy[...,1]*c],-1)*rng.uniform(.85,1.15)
    n=len(a);lo=rng.integers(0,max(1,int(.15*n)));hi=n-rng.integers(0,max(1,int(.15*n)));a=a[lo:max(hi,lo+8)]
    f=base(a)+rng.normal(0,.04,(len(a),63));return res(f).ravel()
raw={}
for p in glob.glob('/tmp/lm/*.npy'):
    c,w=os.path.basename(p)[:-4].split('__');a=np.load(p)
    if len(a)>=8:raw[(c,w)]=a
tm={w:a for (c,w),a in raw.items() if c=='jauvert'};qs=[(w,a) for (c,w),a in raw.items() if c!='jauvert' and w in tm]
words=sorted(tm);X=[];y=[]
for i,w in enumerate(words):
    X.append(res(base(tm[w])).ravel());y.append(i)
    for _ in range(150):X.append(aug(tm[w]));y.append(i)
X=np.array(X);y=np.array(y);sc=StandardScaler().fit(X)
print('train',X.shape,'classes',len(words),'| aug time',round(time.time()-T0))
clf=MLPClassifier((512,),max_iter=40,early_stopping=False,random_state=0).fit(sc.transform(X),y)
Q=sc.transform(np.array([res(base(a)).ravel() for w,a in qs]));P=clf.predict_proba(Q);r1=r5=0;rk=[]
for (w,_),p in zip(qs,P):
    order=np.argsort(-p);r=list(order).index(words.index(w))+1;rk.append(r);r1+=r==1;r5+=r<=5
print(f"augmented MLP, cross-signer: top1 {r1}/{len(qs)} ({100*r1/len(qs):.0f}%) top5 {r5}/{len(qs)} ({100*r5/len(qs):.0f}%) median rank {int(np.median(rk))}/{len(words)} | total sec {round(time.time()-T0)}")
