import os,sys,time,itertools,numpy as np,cv2
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
ROOT='/tmp/full/lsf-ai';T0=time.time();BUDGET=float(sys.argv[1]) if len(sys.argv)>1 else 250
cols={d:sorted(f[:-5] for f in os.listdir(f'{ROOT}/videos/{d}') if f.endswith('.webm')) for d in os.listdir(f'{ROOT}/videos')}
ov=set(cols['jauvert'])&(set(cols['education-nationale'])|set(cols['elix']))
order=[('jauvert',w) for w in sorted(ov)]+[(c,w) for w in sorted(ov) for c in ('education-nationale','elix') if w in cols[c]]
order+=[('jauvert',w) for w in cols['jauvert'] if w not in ov]
opts=vision.HandLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=f'{ROOT}/js/mediapipe-wasm/hand_landmarker.task'),running_mode=vision.RunningMode.VIDEO,num_hands=2)
def extract(path):
    lm=vision.HandLandmarker.create_from_options(opts);cap=cv2.VideoCapture(path);seq=[];ts=0;fps=cap.get(cv2.CAP_PROP_FPS) or 25
    while True:
        ok,fr=cap.read()
        if not ok:break
        fr=cv2.cvtColor(cv2.resize(fr,(320,int(320*fr.shape[0]/fr.shape[1]))),cv2.COLOR_BGR2RGB)
        r=lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB,data=fr),int(ts));ts+=1000/fps
        if r.hand_landmarks:
            h=r.hand_landmarks[0];seq.append(np.array([[p.x,p.y,p.z] for p in h],dtype=np.float32))
    lm.close();return np.array(seq)
done=0
for c,w in order:
    out=f'/tmp/lm/{c}__{w}.npy'
    if os.path.exists(out):continue
    if time.time()-T0>BUDGET:break
    np.save(out,extract(f'{ROOT}/videos/{c}/{w}.webm'));done+=1
print('extracted this run:',done,'| total cached:',len(os.listdir('/tmp/lm')),'/',len(order),'| sec:',round(time.time()-T0))
