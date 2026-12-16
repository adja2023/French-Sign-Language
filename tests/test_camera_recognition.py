import sys,json,subprocess,collections
from playwright.sync_api import sync_playwright
word,path=sys.argv[1],sys.argv[2]
y4=f"/tmp/t_{word.replace(' ','_')}_{abs(hash(path))%999}.y4m"
subprocess.run(["ffmpeg","-loglevel","error","-y","-stream_loop","5","-i",path,"-vf","scale=480:360,fps=15","-pix_fmt","yuv420p",y4],check=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={y4}"])
    ctx=b.new_context(permissions=["camera"]);pg=ctx.new_page()
    pg.goto("http://localhost:8765/reconnaissance.html");pg.wait_for_timeout(600)
    pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(4000)
    preds=[]
    for i in range(16):
        pg.wait_for_timeout(700)
        preds.append((pg.inner_text("#mot-reconnu").strip().lower(),pg.inner_text("#confiance-valeur").strip()))
    b.close()
import os;os.remove(y4)
ws=[w for w,c in preds]
ok=sum(1 for w in ws if w==word)
print(json.dumps({"word":word,"path":path.split('videos/')[1],"correct_frames":f"{ok}/{len(ws)}","top":collections.Counter(ws).most_common(3)},ensure_ascii=False))
