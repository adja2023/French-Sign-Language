import shutil,json
from playwright.sync_api import sync_playwright
UD="/tmp/ud_e2e2";shutil.rmtree(UD,ignore_errors=True);B="http://localhost:8767/"
def ctx(p,vid):
    return p.chromium.launch_persistent_context(UD,headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
def record(pg,word,target):
    pg.fill("#mot-libre",word);tries=0
    while pg.evaluate("LSFSecure.compter()").get(word,0)<target and tries<8:
        tries+=1;pg.click("#btn-prise")
        pg.wait_for_function("document.getElementById('compte-a-rebours').textContent==='—' && !document.getElementById('btn-prise').disabled",timeout=60000)
    return pg.evaluate("LSFSecure.compter()").get(word,0)
with sync_playwright() as p:
    for word,vid in [("papa","/tmp/papa.y4m"),("merci","/tmp/merci.y4m")]:
        c=ctx(p,vid);pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:160]))
        pg.goto(B+"collecte.html");pg.wait_for_timeout(1200);pg.check("#consent-coche")
        if word=="papa":
            pg.click("#btn-pack-suivant");print("pack suggests:",pg.input_value("#mot-libre"),"|",pg.inner_text("#pack-etat")[:70])
        print(word,"takes stored:",record(pg,word,3),"| errors:",errs);c.close()
    for word,vid in [("merci","/tmp/merci.y4m"),("papa","/tmp/papa.y4m")]:
        c=ctx(p,vid);pg=c.pages[0] if c.pages else c.new_page()
        pg.goto(B+"reconnaissance.html");pg.wait_for_timeout(3500)
        print(f"[{word} video] letters checkbox:",pg.is_checked("#opt-alphabet"),"|",pg.inner_text("#perso-info")[:90])
        pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(15000)
        print(f"[{word} video] sentence box ->",repr(pg.input_value("#phrase-reco")),"| last badge:",pg.inner_text("#badge-source-resultat").strip()[:34]);c.close()
