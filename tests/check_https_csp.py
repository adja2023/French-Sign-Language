import collections
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context("/tmp/ud_https",headless=True,ignore_https_errors=True,permissions=["camera"],args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--use-file-for-fake-video-capture=/tmp/papa.y4m"])
    pg=c.pages[0] if c.pages else c.new_page();msgs=[]
    pg.on("console",lambda m:msgs.append(m.text[:140]) if m.type=="error" else None);pg.on("pageerror",lambda e:msgs.append("PAGEERR "+str(e)[:140]))
    for page in ["index","dictionnaire","traducteur","collecte","reconnaissance"]:
        pg.goto(f"https://localhost:8443/{page}.html");pg.wait_for_timeout(1200)
    pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(6000)
    print("hand tracking source:",pg.inner_text("#badge-source").strip(),"| video:",pg.evaluate("document.getElementById('camera-video').videoWidth"))
    print("CSP/other errors:",[m for m in msgs if 'ERR_NAME_NOT_RESOLVED' not in m][:6]);c.close()
