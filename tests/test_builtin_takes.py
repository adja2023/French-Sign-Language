import json,shutil,collections
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context("/tmp/ud_e2e2",headless=True);pg=c.pages[0] if c.pages else c.new_page()
    pg.goto("http://localhost:8767/reconnaissance.html");pg.wait_for_timeout(1500)
    pr=pg.evaluate("LSFSecure.lirePrises().then(r=>r.map(p=>({signe:p.signeId,mot:p.mot,date:p.date,aspect:p.donnees.aspect,duree_ms:p.donnees.duree,trames:p.donnees.trames})))")
    c.close()
json.dump({"format":"lsf-ai-landmarks","version":1,"prises":pr},open("/tmp/proj_test/data/prises-integrees.json","w"))
print("exported takes into built-in file:",collections.Counter(x['signe'] for x in pr))
shutil.rmtree("/tmp/ud_fresh2",ignore_errors=True)
with sync_playwright() as p:
    for name,vid in [("papa","/tmp/papa.y4m"),("merci","/tmp/merci.y4m")]:
        c=p.chromium.launch_persistent_context("/tmp/ud_fresh2",headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
        pg=c.pages[0] if c.pages else c.new_page();pg.goto("http://localhost:8769/reconnaissance.html");pg.wait_for_timeout(3500)
        print(f"[fresh browser, nothing recorded, {name} video]",pg.inner_text("#perso-info")[:130])
        pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(15000)
        print("   sentence ->",repr(pg.input_value("#phrase-reco")),"|",pg.inner_text("#badge-source-resultat").strip()[:34]);c.close()
