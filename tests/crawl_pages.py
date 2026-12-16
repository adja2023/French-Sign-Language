from playwright.sync_api import sync_playwright
pages=["index","reconnaissance","modele","resultats","dictionnaire","traducteur","collecte","donnees","apropos"]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    for n in pages:
        ctx=b.new_context(permissions=["camera"]);pg=ctx.new_page();errs=[];bad=[]
        pg.on("pageerror",lambda e,errs=errs:errs.append("PAGEERR "+str(e)[:150]))
        pg.on("console",lambda m,errs=errs:errs.append("CONSOLE "+m.text[:150]) if m.type=="error" else None)
        pg.on("response",lambda r,bad=bad:bad.append(f"{r.status} {r.url[-70:]}") if r.status>=400 else None)
        pg.on("requestfailed",lambda r,bad=bad:bad.append("FAILED "+r.url[-70:]))
        pg.goto(f"http://localhost:8765/{n}.html");pg.wait_for_timeout(1800)
        h1=pg.locator("h1").first.inner_text()[:50]
        print(f"{n:15} h1={h1!r} errs={len(errs)} bad={len(bad)}")
        for e in errs[:4]+bad[:4]:print("    ",e)
        ctx.close()
    b.close()
