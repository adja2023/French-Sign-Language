from playwright.sync_api import sync_playwright
B="http://localhost:8767/"
with sync_playwright() as p:
    for label,vid in [("papa video (looping, hand appears/disappears)","/tmp/papa.y4m"),("merci video","/tmp/merci.y4m")]:
        c=p.chromium.launch_persistent_context("/tmp/ud_e2e2",headless=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",f"--use-file-for-fake-video-capture={vid}"])
        pg=c.pages[0] if c.pages else c.new_page();pg.context.new_cdp_session(pg).send("Network.setCacheDisabled",{"cacheDisabled":True});errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:160]))
        pg.goto(B+"reconnaissance.html?v=9");pg.wait_for_timeout(3500);pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(26000)
        s=pg.input_value("#phrase-reco");pg.click("#phrase-reformuler")
        print(f"{label}\n   phrase box -> {s!r}\n   reformulated -> {pg.inner_text('#reformule-texte')!r} | status: {pg.inner_text('#segment-etat')[:70]!r} | errors: {errs}");c.close()
