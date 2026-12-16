from playwright.sync_api import sync_playwright
B="http://localhost:8765/"
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page();errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)[:150]))
    # dictionary
    pg.goto(B+"dictionnaire.html");pg.wait_for_timeout(1500)
    print("dico count:",pg.inner_text("#dico-count")[:80]);
    pg.fill("#recherche","bonjour");pg.wait_for_timeout(600)
    print("cards after search:",pg.locator("#dico-grid > *").count())
    pg.locator("#dico-grid > *").first.click();pg.wait_for_timeout(900)
    v=pg.locator("#detail-contenu video")
    print("detail video:",v.count(), v.first.get_attribute("src") if v.count() else None)
    if v.count():
        pg.wait_for_timeout(800);print("video readyState:",v.first.evaluate("e=>[e.readyState,e.videoWidth,e.duration]"))
    pg.fill("#recherche","zzzzqq");pg.wait_for_timeout(500);print("empty state text:",pg.inner_text("#dico-grid")[:90].replace("\n"," "))
    # translator
    pg.goto(B+"traducteur.html");pg.wait_for_timeout(1000)
    pg.fill("#texte-entree","Bonjour, je mange une fraise demain");pg.click("#t2s-go");pg.wait_for_timeout(1200)
    print("trad cards:",pg.locator("#t2s-result li").count(),"| videos:",pg.locator("#t2s-result video").count(),"|",pg.inner_text("#t2s-summary")[:120])
    pg.screenshot(path="/tmp/trad.png")
    print("errors:",errs);b.close()
