import collections
from playwright.sync_api import sync_playwright
UD="/tmp/ud_e2e2";B="http://localhost:8767/"
runs=[("papa normal","/tmp/papa.y4m"),("papa slow 0.75x","/tmp/papa_slow.y4m"),("papa fast 1.3x","/tmp/papa_fast.y4m"),
      ("merci normal","/tmp/merci.y4m"),("merci slow 0.75x","/tmp/merci_slow.y4m"),("merci fast 1.3x","/tmp/merci_fast.y4m")]
with sync_playwright() as p:
    for name,vid in runs:
        c=p.chromium.launch_persistent_context(UD,headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
        pg=c.pages[0] if c.pages else c.new_page()
        pg.goto(B+"reconnaissance.html");pg.wait_for_timeout(2500)
        pg.evaluate("""()=>{const o=LSFHands.analyser;window.__l=[];LSFHands.analyser=function(m,a){const r=o.apply(this,arguments);window.__l.push(r&&r.top&&!r.incertain?r.top.label:'none');return r;}}""")
        pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(14000)
        l=pg.evaluate("window.__l");cnt=collections.Counter(l);n=len(l)
        print(f"{name:18} frames={n:3} confident:",{k:v for k,v in cnt.items() if k!='none'},"| sentence:",repr(pg.input_value('#phrase-reco')),"|",pg.inner_text('#perso-debug')[:78])
        c.close()
