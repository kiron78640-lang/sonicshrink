"""Inventory the built preview, checking launch and viewport fit (no uploads)."""
import asyncio,csv,json,sys
from pathlib import Path
import shutil
from playwright.async_api import async_playwright
widths=[(1366,768),(1440,900),(1920,1080),(768,1024),(430,932),(390,844),(360,800),(320,700)]
routes=json.loads(Path('preview-dist/routes.json').read_text())
for view in ['jobs','chat','utilities','library']:
    routes['?review='+view]=[view]
async def audit():
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=shutil.which('chromium'))
        slots=asyncio.Semaphore(4)
        async def visit(url):
            async with slots:
                page=await browser.new_page(service_workers='block')
                errors=[]
                await page.route("https://**",lambda route:route.abort())
                await page.emulate_media(color_scheme="dark" if list(routes).index(url)%2 else "light")
                page.on('pageerror',lambda e:errors.append(str(e)[:80]))
                row=[url or '/',routes[url][0]]
                try:
                    await page.goto('http://127.0.0.1:3000/'+url,wait_until='domcontentloaded')
                    batch=url.startswith('?action=batch-')
                    if url.startswith('?review='):await page.locator('dialog[open]').first.wait_for(timeout=6000)
                    if batch:await page.locator('.ss-drawer[open] #batch-choose').wait_for(timeout=8000)
                    await page.evaluate('document.fonts.ready')
                    await page.wait_for_timeout(220)
                    state=await page.evaluate("""()=>document.querySelector('.ss-drawer[open]')?.dataset.operation||document.body.dataset.pdfTool||document.body.dataset.route||'pdf'""")
                    row.append(state)
                    if batch and state!=url.split('batch-')[1]:errors.append('wrong batch')
                    if '?tool=' in url and state!=url.split('=')[1]:errors.append('wrong PDF')
                    if url and not batch and not url.startswith('?review=') and state=='home':errors.append('unexpected home')
                    for w,h in widths:
                        await page.set_viewport_size(dict(width=w,height=h))
                        await page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
                        # Measure the resting layout after short entry/resize effects.
                        await page.evaluate('''async()=>{
                            const anim=document.getAnimations().filter(a=>a.playState==="running" && a.effect.getComputedTiming().endTime<=500);
                            if(anim.length) await Promise.race([Promise.allSettled(anim.map(a=>a.finished)),new Promise(r=>setTimeout(r,600))]);
                        }''')
                        result=await page.evaluate("""()=>{
                        const root=document.querySelector('dialog[open]')||document.querySelector('main');
                        const issues=[];
                        if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page');
                        if(!root?.offsetWidth)issues.push('empty');
                        if(root?.scrollWidth>root?.clientWidth+2)issues.push('panel');
                        for(const e of root.querySelectorAll('button,input:not([type=file]),select')){
                            if(!e.offsetWidth||e.closest('[hidden]')||getComputedStyle(e).opacity==='0')continue;
                            const r=e.getBoundingClientRect();
                            if(r.right>innerWidth+2||r.left<-2){
                                const a=e.closest('.batch-grid,.gallery,.glass-gallery,[role=tablist]');
                                if(!a)issues.push(e.id||e.className||e.tagName);
                            }
                        }
                        return [...new Set(issues)].slice(0,3).join('|')||'OK'
                        }""")
                        row.append(result)
                except Exception as e:errors.append(str(e).splitlines()[0][:90])
                finally:await page.close()
                while len(row)<3+len(widths):row.append('-')
                row.append(' '.join(errors))
                if errors or set(row[3:-1])!={'OK'}:print(url,row[2:],flush=True)
                return row
        result=await asyncio.gather(*(visit(url) for url in routes))
        with open(sys.argv[1],'w',encoding='utf-8-sig') as f:
            writer=csv.writer(f)
            writer.writerow(['URL','Title','Observed view',*[w for w,h in widths],'Errors'])
            writer.writerows(result)
        await browser.close()
        assert all(not row[-1] and set(row[3:-1])=={'OK'} for row in result), 'Review failing rows in CSV'
        print(len(result),'routes x',len(widths),'viewport sizes passed')
asyncio.run(audit())
