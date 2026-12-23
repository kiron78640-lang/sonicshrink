"""Check actual Chromium page zoom, same-document editor switching and phone controls."""
from playwright.sync_api import sync_playwright
import tempfile,math,json,shutil,os
from pathlib import Path

root='http://localhost:3000/'
screens=os.getenv('PRISM_SCREENSHOTS')
with sync_playwright() as pw:
    for scale in [1,.75,1.25]:
        with tempfile.TemporaryDirectory() as tmp:
            profile=Path(tmp)/'Default'
            profile.mkdir()
            (profile/'Preferences').write_text(json.dumps({'partition':{'default_zoom_level':{'x':math.log(scale,1.2)}}}))
            context=pw.chromium.launch_persistent_context(tmp,executable_path=shutil.which('chromium'),no_viewport=True,args=['--window-size=1440,900'],service_workers='block')
            p=context.pages[0]
            p.set_default_timeout(15000)
            p.route('https://**',lambda r:r.abort())
            p.goto(root+'?studio=audio')
            assert abs(p.evaluate('devicePixelRatio')-scale)<.01
            p.evaluate('window.stillHere=true')
            p.locator('[data-tool-key=audio]').first.click()
            p.locator('#editorLane button[aria-pressed=true]').wait_for()
            p.wait_for_timeout(400)
            if screens and scale==1:p.screenshot(path=screens+'/Prism-editor.png')
            print(scale,p.url,p.evaluate('[innerWidth,innerHeight]'),flush=True)
            p.locator('#editorLane button').nth(1).click()
            p.wait_for_url('**/?studio=audio&editor=cutter')
            assert p.evaluate('window.stillHere && document.documentElement.scrollWidth<=innerWidth+1')
            p.reload()
            p.locator('#editorLane button[aria-pressed=true]').wait_for()
            for k in ['video','image','photo','audio','pdf']:
                p.goto(root+('?studio='+k if k!='pdf' else 'pdf-studio.html'))
                p.wait_for_timeout(400)
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(scale,k)
                if screens and scale==1:
                    p.screenshot(path=screens+'/Prism-'+k+'.png')
                    p.set_viewport_size(dict(width=390,height=844))
                    p.evaluate("document.documentElement.dataset.theme='dark'")
                    p.wait_for_timeout(300)
                    p.screenshot(path=screens+'/Prism-'+k+'-mobile.png')
                    p.set_viewport_size(dict(width=1440,height=900))
            context.close()
