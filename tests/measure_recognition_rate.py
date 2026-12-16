import json
from playwright.sync_api import sync_playwright
UD="/tmp/ud_e2e";B="http://localhost:8766/"
with sync_playwright() as p:
    for name,vid in [("papa","/tmp/papa.y4m"),("merci","/tmp/merci.y4m")]:
        c=p.chromium.launch_persistent_context(UD,headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
        pg=c.pages[0] if c.pages else c.new_page()
        pg.goto(B+"reconnaissance.html");pg.wait_for_timeout(1500)
        pg.evaluate("""()=>{const o=LSFHands.analyser;window.__l=[];LSFHands.analyser=function(m,a){const r=o.apply(this,arguments);window.__l.push(r&&r.top&&!r.incertain?r.top.label+'|'+r.top.type:'none');return r;}}""")
        pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(16000)
        l=pg.evaluate("window.__l");n=len(l)
        import collections;cnt=collections.Counter(l)
        print(f"{name}: analysed frames={n} | confident outputs:",{k:v for k,v in cnt.items() if k!='none'},"| uncertain/none:",cnt.get('none',0))
        c.close()
