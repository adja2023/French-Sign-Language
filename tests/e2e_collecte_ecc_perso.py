import json,sys,shutil,os
from playwright.sync_api import sync_playwright
UD="/tmp/ud_e2e"; shutil.rmtree(UD,ignore_errors=True)
B="http://localhost:8766/"
def ctx(p,vid):
    return p.chromium.launch_persistent_context(UD,headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
with sync_playwright() as p:
    # ---- phase 1: record 4 takes of "papa" ----
    c=ctx(p,"/tmp/papa.y4m");pg=c.pages[0] if c.pages else c.new_page();errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
    pg.goto(B+"collecte.html");pg.wait_for_timeout(1200)
    pg.check("#consent-coche");pg.fill("#mot-libre","papa")
    for i in range(4):
        pg.click("#btn-prise");pg.wait_for_function("document.getElementById('compte-a-rebours').textContent==='—' && !document.getElementById('btn-prise').disabled",timeout=60000)
        print("take",i+1,"->",pg.inner_text("#annonce-prise")[:110])
    raw=pg.evaluate("""async()=>{const r=await new Promise((res)=>{const q=indexedDB.open('lsf_secure',1);q.onsuccess=()=>{const t=q.result.transaction('prises');const g=t.objectStore('prises').getAll();g.onsuccess=()=>res(g.result)}});return JSON.stringify(r)}""")
    print("stored records:",len(json.loads(raw)),"| plaintext coords in storage:", '"trames"' in raw or '"p":[' in raw, "| has ciphertext:", '"ct"' in raw, "| suite:",json.loads(raw)[0]['env']['suite'])
    dec=pg.evaluate("async()=>{const r=await LSFSecure.lirePrises();return r.map(x=>[x.mot,x.donnees.trames.length])}");print("decrypted locally:",dec)
    ex=pg.evaluate("async()=>await LSFSecure.exportChiffre()");o=json.loads(ex)
    ok=pg.evaluate("async([t,s,k])=>await LSFSecure.verifier(t,s,k)",[o['corps'],o['signature'],o['clePubliqueSignature']])
    bad=pg.evaluate("async([t,s,k])=>await LSFSecure.verifier(t,s,k)",[o['corps'].replace('P-256','P-257'),o['signature'],o['clePubliqueSignature']])
    print("ECDSA signature valid:",ok,"| tampered export rejected:",not bad)
    print("page errors:",errs);c.close()
    # ---- phase 2: recognise with the same signer video, then a different sign ----
    for name,vid in [("papa (same sign)","/tmp/papa.y4m"),("merci (different sign)","/tmp/merci.y4m")]:
        c=ctx(p,vid);pg=c.pages[0] if c.pages else c.new_page()
        pg.goto(B+"reconnaissance.html");pg.wait_for_timeout(1500)
        print("   perso ready:",pg.evaluate("LSFPerso.prete()"),pg.evaluate("LSFPerso.signesActifs()"))
        pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(3500)
        seen=[]
        for i in range(18):
            pg.wait_for_timeout(700);seen.append((pg.inner_text("#mot-reconnu").strip().lower(),pg.inner_text("#badge-source-resultat").strip()[:30]))
        import collections;print(name,"->",collections.Counter(w for w,b in seen).most_common(4),"| badges:",collections.Counter(b for w,b in seen if w=='papa'))
        c.close()
