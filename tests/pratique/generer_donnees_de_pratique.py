import os,glob,json,numpy as np
LM='/tmp/full/lsf-ai/entrainement/landmarks_videos';rng=np.random.default_rng(5)
raw={}
for p in glob.glob(LM+'/*.npy'):
    c,w=os.path.basename(p)[:-4].split('__');a=np.load(p)
    if len(a)>=10:raw[(c,w)]=a
ow=[w for (c,w) in raw if c=='jauvert' and any((c2,w) in raw for c2 in ('education-nationale','elix'))]
words=sorted(set(ow))[:8];print('practice words:',words)
def variant(a,noise,rot):
    n=len(a);lo=rng.integers(0,max(1,n//8));hi=n-rng.integers(0,max(1,n//8));a=a[lo:max(hi,lo+10)].copy()
    th=rng.normal(0,rot);c,s=np.cos(th),np.sin(th);xy=a[:,:,:2]-a[:,0:1,:2]
    a[:,:,:2]=a[:,0:1,:2]+np.stack([xy[...,0]*c-xy[...,1]*s,xy[...,0]*s+xy[...,1]*c],-1)
    return a+rng.normal(0,noise,a.shape)
prises=[]
for w in words:
    other=next(raw[(c,w)] for c in ('education-nationale','elix') if (c,w) in raw)
    for sig,src,noise,rot in (('S1',raw[('jauvert',w)],.002,.03),('S2',other,.002,.03),('S3',raw[('jauvert',w)],.006,.12)):
        for _ in range(5):
            a=variant(src,noise,rot);prises.append({"signe":"perso-"+w,"mot":w,"signeur":sig,"aspect":1.333,"duree_ms":3000,
              "trames":[{"t":int(i*60),"p":[round(float(v),4) for v in f.reshape(-1)]} for i,f in enumerate(a)]})
os.makedirs('/tmp/proj_t3',exist_ok=True)
json.dump({"format":"lsf-ai-landmarks","version":1,"prises":prises},open('/tmp/practice_prises.json','w'))
print('practice takes:',len(prises))
