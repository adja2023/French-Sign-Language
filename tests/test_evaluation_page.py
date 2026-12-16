from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context("/tmp/ud_e2e2",headless=True,permissions=["camera"])
    pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
    pg.goto("http://localhost:8767/resultats.html?v=3");pg.wait_for_timeout(1500)
    pg.click("#eval-btn");pg.wait_for_timeout(5000)
    print("1 signer ->",pg.inner_text("#eval-etat"),"|",pg.inner_text("#eval-sortie").replace("\n"," ")[:260])
    # add a second signer (copies of the takes under another pseudo) to exercise leave-one-signer-out
    pg.evaluate("""async()=>{const r=await LSFSecure.lirePrises();for(const x of r){await LSFSecure.ajouterPrise({signeId:x.signeId,mot:x.mot},Object.assign({},x.donnees,{signeur:'signeur-2'}))}}""")
    pg.click("#eval-btn");pg.wait_for_timeout(6000)
    print("2 signers ->",pg.inner_text("#eval-etat"),"|",pg.inner_text("#eval-sortie").replace("\n"," ")[:420]);print("errors:",errs);c.close()
