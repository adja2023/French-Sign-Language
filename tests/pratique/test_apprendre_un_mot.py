import shutil
from playwright.sync_api import sync_playwright
UD="/tmp/ud_appr";shutil.rmtree(UD,ignore_errors=True);B="http://localhost:8773/"
def ctx(p,vid): return p.chromium.launch_persistent_context(UD,headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
def rec(pg,mot,n):
    pg.fill("#nw-mot",mot);pg.fill("#nw-signeur","moi");t=0
    while pg.evaluate("LSFSecure.compter()").get("perso-"+mot,0)<n and t<8:
        t+=1;pg.click("#nw-prise");pg.wait_for_function("document.getElementById('nw-compte').textContent==='' && !document.getElementById('nw-prise').disabled",timeout=60000)
with sync_playwright() as p:
    for mot,vid in [("dibi","/tmp/papa.y4m"),("zozo","/tmp/bonjour_j.y4m")]:
        c=ctx(p,vid);pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
        pg.goto(B+"apprentissage.html?v=5");pg.wait_for_timeout(1500)
        print("before consent: input disabled =",pg.is_disabled("#nw-mot"));pg.check("#nw-consent");rec(pg,mot,4)
        print(mot,"->",pg.inner_text("#nw-statut")[:120],"| list:",pg.inner_text("#nw-mots").replace("\n"," / "),"| errors:",errs);c.close()
    c=ctx(p,"/tmp/papa.y4m");pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
    pg.goto(B+"apprentissage.html?v=5");pg.wait_for_timeout(1500);pg.click("#nn-btn")
    pg.wait_for_function("document.getElementById('nn-resultat').innerText.length>10 || document.getElementById('nn-etat').innerText.includes('Erreur')",timeout=200000)
    print("NN:",pg.inner_text("#nn-resultat"),"|",pg.inner_text("#nn-etat")[:140],"| errors:",errs);c.close()
