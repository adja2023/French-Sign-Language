import time
from playwright.sync_api import sync_playwright
B="http://localhost:8771/"
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context("/tmp/ud_t3",headless=True,permissions=["camera"])
    pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
    pg.goto(B+"resultats.html?v=1");pg.wait_for_timeout(1500);pg.click("#eval-btn");pg.wait_for_function("document.getElementById('eval-sortie').innerText.length>50",timeout=90000);pg.wait_for_timeout(500)
    t=pg.inner_text("#eval-sortie");print("RESULTATS:",pg.inner_text("#eval-etat"),"| courbe canvas:",pg.locator("#eval-sortie canvas").count(),"| conseils:", "Conseils" in t,"| par signeur:", "leave-one-signer-out" in t)
    print("   ",[l for l in t.split("\n") if "bien classées" in l])
    pg.goto(B+"apprentissage.html?v=1");pg.wait_for_timeout(1500);t0=time.time();pg.click("#nn-btn")
    pg.wait_for_function("document.getElementById('nn-resultat').innerText.length>10 || document.getElementById('nn-etat').innerText.includes('Erreur')",timeout=240000)
    print("NN (%.0fs):"%(time.time()-t0),pg.inner_text("#nn-resultat"));print("   ",pg.inner_text("#nn-etat")[:170])
    pg.click("#nn-utiliser");pg.wait_for_timeout(300)
    t0=time.time();pg.click("#fl-btn");pg.wait_for_function("document.getElementById('fl-etat').innerText.includes('Terminé') || document.getElementById('fl-etat').innerText.includes('Erreur')",timeout=280000)
    print("FEDERATED (%.0fs):"%(time.time()-t0),pg.inner_text("#fl-etat"));print(pg.inner_text("#fl-log")[:1500])
    print("errors:",errs);c.close()
