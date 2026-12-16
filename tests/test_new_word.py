import shutil,collections
from playwright.sync_api import sync_playwright
UD="/tmp/ud_dibi";shutil.rmtree(UD,ignore_errors=True);B="http://localhost:8767/"
def ctx(p,vid): return p.chromium.launch_persistent_context(UD,headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
with sync_playwright() as p:
    c=ctx(p,"/tmp/papa.y4m");pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:160]))
    pg.goto(B+"collecte.html");pg.wait_for_timeout(1200);pg.check("#consent-coche");pg.fill("#mot-libre","dibi")
    n=0;tries=0
    while n<3 and tries<8:
        tries+=1;pg.click("#btn-prise");pg.wait_for_timeout(600)
        if tries==1:
            print("confirm dialog visible:",pg.is_visible("#lsf-dialog"),"|",pg.inner_text("#lsf-dialog")[:90].replace("\n"," "));pg.click("#lsf-dialog [data-role=confirmer]")
        pg.wait_for_function("document.getElementById('compte-a-rebours').textContent==='—' && !document.getElementById('btn-prise').disabled",timeout=60000)
        n=pg.evaluate("LSFSecure.compter()").get("perso-dibi",0)
    print("takes stored for new word:",pg.evaluate("LSFSecure.compter()"),"| ref video hidden:",pg.evaluate("document.getElementById('ref-bloc').hidden"),"| errors:",errs)
    pg.reload();pg.wait_for_timeout(1500);print("after reload, progress shows dibi:", "dibi" in pg.inner_text("#liste-progression").lower());c.close()
    c=ctx(p,"/tmp/papa.y4m");pg=c.pages[0] if c.pages else c.new_page();pg.goto(B+"reconnaissance.html");pg.wait_for_timeout(3500)
    print("reconnaissance:",pg.inner_text("#perso-info")[:90])
    pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(15000);print("sentence ->",repr(pg.input_value("#phrase-reco")));c.close()
