from playwright.sync_api import sync_playwright
B="http://localhost:8771/";ARGS=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--use-file-for-fake-video-capture=/tmp/bonjour_j.y4m"]
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context("/tmp/ud_t3",headless=True,permissions=["camera"],args=ARGS)
    pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
    pg.goto(B+"reconnaissance.html?v=2");pg.wait_for_timeout(3500);print("info:",pg.inner_text("#perso-info")[:100])
    pg.click("#mode-camera");pg.click("#btn-demarrer");pg.wait_for_timeout(14000)
    print("EXPLICATION:\n",pg.inner_text("#expl-classement").replace("\n","\n "));print(pg.inner_text("#expl-nn"))
    nz=pg.evaluate("(()=>{const c=document.getElementById('expl-canvas');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()")
    print("trajectory canvas painted pixels:",nz,"| sentence:",repr(pg.input_value("#phrase-reco")),"| errors:",errs);c.close()
    # collecte: quality assistant + cancel (fresh profile, real recording flow)
    c=p.chromium.launch_persistent_context("/tmp/ud_t3b",headless=True,permissions=["camera"],args=ARGS)
    pg=c.pages[0] if c.pages else c.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)[:200]))
    pg.goto(B+"collecte.html?v=2");pg.wait_for_timeout(1500);pg.check("#consent-coche");pg.fill("#mot-libre","bonjour");pg.fill("#signeur","moi-s1")
    for i in range(3):
        pg.click("#btn-prise");pg.wait_for_function("document.getElementById('compte-a-rebours').textContent==='—' && !document.getElementById('btn-prise').disabled",timeout=60000)
        print("take",i+1,"->",pg.inner_text("#annonce-prise")[:260])
    before=pg.evaluate("LSFSecure.compter()");pg.click("#btn-annuler-prise");pg.wait_for_timeout(600);after=pg.evaluate("LSFSecure.compter()")
    print("cancel: before",before,"after",after,"|",pg.inner_text("#annonce-prise"),"| errors:",errs);c.close()
