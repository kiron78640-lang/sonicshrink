"""Smoke test the built site using Playwright and installed Chromium."""
import io
import wave
import json
import re
from zipfile import ZipFile
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


def check_pages(page, root, paths):
    titles, descriptions = set(), set()
    for path in paths:
        assert page.goto(root + path, wait_until="domcontentloaded").ok
        assert page.url == root + path
        assert page.locator("h1:visible").count() == 1, path
        assert page.locator(".ss-jobs").is_visible()
        assert page.locator("link[hreflang]").count() == 23
        assert page.locator(".help-faq").count() == 1
        assert not page.locator("footer .help-faq").count()
        assert page.locator('link[rel=canonical]').get_attribute("href") == "https://weartrendora.com/" + path
        assert page.locator('link[rel=manifest]').get_attribute('href') == "/manifest.json"
        assert page.locator('link[rel=apple-touch-icon]').count() == 1
        for key in ["description", "robots", "twitter:title", "twitter:description", "twitter:card"]:
            assert page.locator(f'meta[name="{key}"]').get_attribute("content")
        for key in ["title", "description", "image", "url", "type"]:
            assert page.locator(f'meta[property="og:{key}"]').get_attribute("content")
        data = page.locator('script[type="application/ld+json"]').all_text_contents()
        assert any("WebApplication" in json.loads(item).get("@type", []) for item in data)
        titles.add(page.title())
        descriptions.add(page.locator('meta[name=description]').get_attribute('content'))
        if path and path != "pdf-studio.html":
            assert not page.locator('#studioDirectory').is_visible(), path
    assert len(titles) == len(descriptions) == len(paths)
    assert Path("site-dist/sitemap.xml").read_bytes() == Path("sitemap.xml").read_bytes()
    assert "Sitemap: https://weartrendora.com/sitemap.xml" in Path("site-dist/robots.txt").read_text()
    for icon in json.loads(Path("site-dist/manifest.json").read_text())["icons"]:
        assert (Path("site-dist") / icon["src"].lstrip("/")).is_file()


def check_layout(page, root):
    for path in ["", "pdf-studio.html"]:
        page.goto(root + path)
        for width in [320, 375, 412, 768, 820, 1024, 1280]:
            page.set_viewport_size({"width": width, "height": 844})
            assert page.evaluate("""() => {
                const controls = document.querySelector('.nav-actions,.top-links');
                const nav = document.querySelector('.premium-nav');
                return controls.getBoundingClientRect().right <= innerWidth &&
                    document.documentElement.scrollWidth <= innerWidth &&
                    (innerWidth > 768 || nav.offsetHeight >= 44 &&
                     nav.innerText.trim().split(/\\s+/).join(' ') === 'Home Audio Video AI Studio More');
            }"""), (path, width)
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator(".pdf-mnav a").nth(1).click()
    page.wait_for_url(root + "?studio=audio")
    page.locator("[data-tool-key=audio]").click()
    page.wait_for_url(root + "?studio=audio&editor=audio")
    page.locator("#backHomeBtn").click()
    page.wait_for_url(root + "?studio=audio")


def check_glass(page, root):
    for path in ["", "audio-compressor.html", "ai-photo-editor.html", "remove-background.html", "pdf-studio.html", "pdf-studio.html#ocr"]:
        page.goto(root + path)
        for width, height in [(390,844),(768,1024),(960,768),(1440,900)]:
            page.set_viewport_size({"width":width,"height":height})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path,width)
            assert not page.locator("select:visible").count(), (path,width)
            assert page.locator(".shrinky-pill:visible").count() == 1, (path,width)
            if not path:
                assert page.locator("#idleOverview").evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length") == (4 if width >= 1200 else 2)
            else:
                assert not page.locator("#idleOverview").is_visible()
            if path == "ai-photo-editor.html":
                column = 2 if width >= 1024 else 1
                page.locator(f".ai-photo-layout>div:nth-child({column}) .glass-gallery").wait_for()
            if path == "remove-background.html" and width >= 960:
                assert page.locator(".backdrop-shelf").bounding_box()["x"] < page.locator("#ssBgOptions").bounding_box()["x"]
    page.set_viewport_size({"width":390,"height":844})


def check_slim(page, root):
    for width, height in [(390,844),(768,1024),(1440,900)]:
        page.set_viewport_size({"width":width,"height":height})
        page.goto(root)
        assert page.locator("#resetHomeBtn .brand-logo img").evaluate("e=>e.naturalWidth>0")
        assert page.locator("#resetHomeBtn .pro-badge").is_visible()
        assert page.evaluate("""() => {
            const bar = document.querySelector('.premium-nav');
            return document.querySelector('#idleOverview').getBoundingClientRect().bottom <=
                (bar.offsetHeight ? bar.getBoundingClientRect().top : innerHeight);
        }""")
        page.evaluate("scrollTo(0, document.body.scrollHeight)")
        page.wait_for_function("scrollY>0")
        assert page.evaluate("""() => {
            const nav=document.querySelector('.premium-nav');
            return document.querySelector('.topbar').getBoundingClientRect().top===0 &&
                (!nav.offsetHeight || nav.getBoundingClientRect().bottom===innerHeight);
        }""")
    page.set_viewport_size({"width":390,"height":844})
    page.goto(root+"pdf-studio.html#lock")
    page.locator("#file").set_input_files({"name":"demo.pdf","mimeType":"application/pdf","buffer":page.pdf()})
    assert page.locator("#run").evaluate("e=>e.getBoundingClientRect().bottom <= document.querySelector('.pdf-mnav').getBoundingClientRect().top")
    page.goto(root+"?studio=audio")
    page.locator("[data-tool-key=audio]").click()
    # Prism reserves a waveform illustration above the picker.
    assert 215 <= page.locator("#routeUpload").bounding_box()["height"] <= 285
    assert page.locator("#routeChoose").evaluate("e=>e.getBoundingClientRect().bottom < document.querySelector('.premium-nav').getBoundingClientRect().top")
    assert page.locator('#editorLane button[aria-pressed=true]').count()==1
    assert not page.locator(".media-setup .btn-primary").count()
    sample=io.BytesIO()
    with wave.open(sample,"wb") as output:
        output.setparams((1,1,8000,0,"NONE","NONE"))
        output.writeframes(bytes([128])*8000)
    page.locator("#audioOnlyInput").set_input_files({"name":"sample.wav","mimeType":"audio/wav","buffer":sample.getvalue()})
    page.wait_for_function("document.querySelector('#sourceAudioPlayer').duration===1")
    page.locator("#realAudioWaveform").wait_for()
    assert page.locator("#ssOutWaveBars span").first.evaluate("e=>getComputedStyle(e).animationName") == "none"
    page.locator("#trimEndRange").evaluate("e=>{e.value=.5;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    page.locator("#previewTrimBtn").evaluate("e=>e.click()")
    page.wait_for_function("sourceAudioPlayer.currentTime>.35 && sourceAudioPlayer.paused")
    assert page.locator("#sourceAudioPlayer").evaluate("e=>e.currentTime<.85")
    page.locator("#trimEndRange").evaluate("e=>{e.value=1;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    page.locator("#realAudioWaveform").click()
    page.wait_for_function("Math.abs(sourceAudioPlayer.currentTime-.5)<.03")
    page.wait_for_function("parseFloat(document.querySelector('.wave-playhead').style.left)>45")
    page.locator("[data-kbps='128']").click()
    assert page.locator("#metricSaveVal").inner_text()=="0%"
    assert page.locator("#metricEstVal").inner_text().lstrip("~")==page.locator("#metricOrigVal").inner_text()
    page.locator("#processBtn").click()
    page.locator("#resultBox").wait_for()
    assert not page.locator('#workspaceGrid>.card:first-child').is_visible()
    assert page.locator('#resultBox .jump13').is_visible()
    page.wait_for_function("document.querySelector('#finishBar').getBoundingClientRect().top>=52")
    page.set_viewport_size({"width":1440,"height":900})
    page.locator("#workspaceGrid.inline-output #resultBox").wait_for()
    assert page.locator("#processBtn").is_visible()
    assert not page.locator("#finishBar").is_visible()
    assert not page.locator("#faqSection").is_visible()
    page.set_viewport_size({"width":390,"height":844})
    page.locator("#finishBack").click()
    page.locator("[data-tool-key=cutter]").click()
    assert page.locator("#progressPct").text_content()=="0%"
    assert page.locator("#progressWrap").count()==1
    assert page.locator("#routeUpload").is_visible() and page.locator("#progressWrap").is_hidden()
    assert not page.locator("#ssOutWaveBars.pulse-burst,#finishBar:visible").count()


def check_automatic(page, root):
    page.goto(root)
    assert page.locator('.topbar').bounding_box()['height']==52
    assert not page.locator('.shrinky-tip').count()
    assert page.locator('#extra-tools').is_visible()
    page.locator('#bentoAudioCompressCard').click()
    page.evaluate('scrollTo(0,300)')
    page.go_back()
    page.wait_for_function("document.body.dataset.route==='home' && scrollY===0")
    assert page.locator('#dropZone').bounding_box()['y']>=64
    page.reload()
    assert not page.locator('.shrinky-tip').count()
    assert page.evaluate("""() => {
        const fake=(prop,value)=>Object.defineProperty(navigator,prop,{configurable:true,value});
        fake('maxTouchPoints',1);
        fake('connection',{downlink:15});
        fake('hardwareConcurrency',8);
        fake('deviceMemory',4);
        const route=(size=1024,complex=false)=>ssHybrid.suggest([{size}], 'video',90,true,{seconds:12,complex});
        const mid=route();
        fake('deviceMemory',8);
        const flagship=route(),large=route(21*1048576),complex=route(1024,true);
        fake('connection',{downlink:1});
        const slow=route(21*1048576);
        fake('connection',{saveData:true});
        return mid.required && !flagship.cloud && large.required && complex.required &&
            slow.note.includes('Slow') && !route(21*1048576).cloud;
    }""")
    assert page.evaluate("""async () => {
        const worker=new Worker('/media-worker.js');
        const run=data=>new Promise((ok,fail)=>{
            worker.onmessage=e=>ok(e.data);
            worker.onerror=fail;
            worker.postMessage(data);
        });
        try{
            const [pcm]=await run({kind:'audio',options:{speed:1,audioFx:'reverse_clip'},
                channels:[new Float32Array([0,1,0.5])],sr:44100});
            const gif=await run({kind:'gif',args:[[new Uint8ClampedArray([255,0,0,255])],1,1,10]});
            const frame=await createImageBitmap(gif);
            return pcm[0]===0.5 && pcm[2]===0 && frame.width===1;
        }finally{worker.terminate()}
    }""")
    page.goto(root+"pdf-studio.html")
    assert not page.locator('#moreTools,.ss-hybrid select').count()
    page.locator('.pdf-query').fill('watermark')
    assert page.locator('#tools .tool:visible').count() == 1
    page.locator('.pdf-query').fill('')
    assert page.locator('#tools .tool:visible').count()==len(page.evaluate('Object.keys(ssPDFTools)'))
    page.locator('#tools [data-tool=lock]').click()
    page.wait_for_function("document.querySelector('link[rel=canonical]').href.endsWith('?tool=lock')")
    assert page.locator('h1:visible').count()==1
    assert 'Lock PDF' in page.title()
    page.goto(root+'?action=product14')
    assert 'Product Studio' in page.title()
    assert page.locator('h1:visible').count()==1
    page.goto(root)
    assert page.locator('#miniDropWave rect').first.evaluate('el=>getComputedStyle(el).animationName')=='heroPulse'
    assert page.evaluate('''() => {
        const ids=['#extra-tools','#faqSection','.reviews-section','.ss-seo-links','footer'];
        return ids.every((id,i)=>!i||document.querySelector(id).getBoundingClientRect().top >
            document.querySelector(ids[i-1]).getBoundingClientRect().top);
    }''')


def check_batches(page, root):
    studios = {
        "audio": "mp3 wav m4a flac ogg voice podcast boost bass silence normalize pitch ringtone",
        "video": "mp4 mute square rotate thumbnail portrait target hevc captions",
        "image": "jpg png avif webp passport signature scan enhance denoise sharpen",
        "photo": "cutout txt srt",
    }
    requests = []
    catalogue = [op for ops in studios.values() for op in ops.split() if op != 'srt']
    uploads = []
    offsets = []

    def server(route):
        req = route.request
        path = req.url.split(":3100/")[1]
        requests.append(path)
        if path == "v1/tools":
            if requests.count(path) == 1:
                return route.abort()
            return route.fulfill(json=catalogue)
        if path == "transfer/status":
            return route.fulfill(json={"remaining": 4194304})
        if path == "transfer/part":
            offsets.append(req.headers["x-sonic-offset"])
            return route.fulfill(status=204)
        if path == "v1/jobs":
            uploads.append(req.post_data_buffer)
            if len(uploads) == 2:
                return route.fulfill(status=503)
            return route.fulfill(json={"id":str(len(uploads))*64, "state":"queued", "position":1})
        if path.endswith("/download"):
            return route.fulfill(body=b"converted", headers={"Content-Length":"9"})
        if req.method == "DELETE":
            return route.fulfill(status=204)
        return route.fulfill(json={"state":"done", "filename":"sonicshrink.jpg", "percent":100})

    page.route("http://127.0.0.1:3100/**", server)
    for name, ops in studios.items():
        page.goto(root + "?studio=" + name)
        actual = page.locator('[data-operation]').evaluate_all('els=>els.map(e=>e.dataset.operation)')
        assert sorted(actual) == sorted(ops.split()), name
    page.locator('[data-operation=srt]').click()
    assert page.locator('.topbar').is_visible()
    assert page.locator('.ss-drawer').bounding_box()['y']>=52
    page.locator("#batch-retry").click()
    page.locator("#batch-notice").wait_for()
    assert page.locator("#batch-source").is_disabled()
    page.keyboard.press("Escape")
    page.goto(root + "?studio=video")
    page.locator("[data-operation=target]").click()
    page.locator("#batch-target").wait_for()
    assert page.locator("#batch-target").evaluate("e=>e.required && !e.validity.valid")
    page.goto(root + "studio.html")
    page.wait_for_url(root + "?studio=image")
    page.locator("[data-operation=jpg]").click()
    page.locator("#batch-target").fill("75")
    file = {"name": "demo.png", "mimeType":"image/png", "buffer":Path("icon-192.png").read_bytes()}
    page.locator("#batch-source").set_input_files([file]*9)
    assert page.locator("#batch-run").is_disabled()
    page.locator("#batch-source").set_input_files([file])
    page.locator("#batch-drop").evaluate("""el=>{
        const data = new DataTransfer();
        data.items.add(new File(['sample'],'second.png',{type:'image/png'}));
        el.dispatchEvent(new DragEvent('drop',{dataTransfer:data}));
    }""")
    assert page.locator("#batch-files .batch-row").count() == 2
    page.locator("#batch-run").click()
    page.locator("#batch-notice").wait_for()
    assert page.locator("#batch-files .batch-row").count() == 1
    page.locator("#batch-run").click()
    page.locator("#batch-bundle").wait_for()
    assert len(uploads) == 3 and b'75' in uploads[0] and b'second.png' in uploads[2]
    with page.expect_download() as download:
        page.locator("#batch-bundle").click()
    with ZipFile(download.value.path()) as archive:
        assert len(archive.namelist()) == 2
        assert all(archive.read(item) == b'converted' for item in archive.namelist())
    page.goto(root + "pdf-studio.html")
    page.locator(".ss-jobs").click()
    page.locator("#batch-bundle").wait_for()
    page.goto(root + "?studio=audio")
    page.locator("[data-operation=mp3]").click()
    page.locator("#batch-source").wait_for(state="attached")
    page.locator("#batch-form").wait_for()
    # Resume a previously acknowledged 4 MiB block. File hashes must match.
    page.evaluate("""async () => {
        const block = new Uint8Array(4194304);
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',block));
        const file = new File([block,block],'voice.wav',{type:'audio/wav',lastModified:1});
        const key = 'upload:'+JSON.stringify([file.name,file.size,file.lastModified,'mp3','']);
        sessionStorage.setItem(key,JSON.stringify({token:'a'.repeat(64),hashes:[Array.from(digest).join('.')]}));
        const data = new DataTransfer();
        data.items.add(file);
        const input = document.getElementById('batch-source');
        input.files = data.files;
        input.dispatchEvent(new Event('change'));
    }""")
    page.locator("#batch-run").click()
    page.locator("#batch-jobs button").first.wait_for()
    assert offsets == ["4194304"]
    page.locator("#batch-jobs button").first.click()
    page.locator("#batch-jobs button").first.wait_for(state="detached")
    assert page.locator("#batch-jobs article").count() == 2
    catalogue.extend(["srt","vtt"])
    page.set_viewport_size({"width":1023,"height":844})
    page.goto(root + "?action=batch-txt")
    page.locator("#batch-form").wait_for()
    assert page.locator("#batch-format").is_visible()
    page.set_viewport_size({"width":1024,"height":844})
    page.select_option("#batch-format","vtt")
    page.select_option("#batch-language","bn")
    sample=io.BytesIO()
    with wave.open(sample,"wb") as output:
        output.setparams((1,1,8000,0,"NONE","NONE"))
        output.writeframes(bytes([128])*8000)
    page.locator("#batch-source").set_input_files({"name":"sample.wav","mimeType":"audio/wav","buffer":sample.getvalue()})
    page.wait_for_function("document.querySelector('.speech-media')?.duration===1")
    assert page.locator(".speech-media").is_visible()
    page.locator("#batch-run").click()
    page.locator("#batch-jobs article").nth(2).wait_for()
    assert b'vtt' in uploads[-1] and b'bn' in uploads[-1]
    page.evaluate("sessionStorage.clear()")


def check_guide(page, root):
    page.goto(root + "?lang=bn")
    assert page.locator(".premium-nav").inner_text().startswith("হোম")
    page.locator(".language-trigger").click()
    assert page.locator(".language-menu button").count() == 22
    page.locator(".language-menu input").fill("Arabic")
    assert page.locator(".language-menu button:visible").count()==1
    page.locator(".language-menu [lang=ar]").click()
    assert page.locator("html").get_attribute("dir")=="rtl"
    assert "اختر" in page.locator(".premium-hero-cta").inner_text()
    page.locator(".language-trigger").click()
    page.locator(".language-menu [lang=es]").click()
    page.goto(root + "pdf-studio.html")
    assert page.locator("html").get_attribute("lang") == "es"
    page.locator(".language-trigger").click()
    page.locator(".language-menu [lang=en]").click()
    page.goto(root + "background.html")
    page.wait_for_url(root + "remove-background.html")
    assert page.locator("#ssBgOptions").is_visible()
    slider = page.locator(".compare-cutout input")
    assert not slider.is_visible()
    page.locator("#proPhoto").set_input_files("icon-192.png")
    page.locator("#quickOriginalImg").wait_for()
    assert not slider.is_visible()
    page.evaluate("() => {const f=document.getElementById('proPhoto').files[0]; ssQuickImageResult(f,f,'edited.png')}")
    slider.wait_for()
    slider.press("ArrowRight")
    assert slider.input_value() == "51"
    page.locator(".backdrop-shelf button").nth(1).click()
    assert page.locator("#ssBgMode").input_value() == "solid"
    assert not slider.is_visible()
    page.goto(root + "ai-photo-editor.html")
    assert not page.locator('[data-pick="product"]').is_visible()
    assert not page.locator("#aiCompareStage").is_visible()
    page.locator("#ssStyleMore").click()
    assert page.locator(".ss-style:visible").count()==38
    page.locator(".style-search").fill("ghibli")
    assert page.locator(".ss-style:visible").count()==1
    assert page.locator(".ss-style:visible img").get_attribute("src").startswith("/styles/")
    page.locator("#aiPhotoInput").set_input_files("icon-192.png")
    page.locator("#aiPhotoStudio.has-photo").wait_for()
    assert not page.locator("#aiCompareStage").is_visible()
    page.locator("[data-ss-filter]").first.evaluate("e=>{e.value='120';e.dispatchEvent(new Event('input',{bubbles:true}))}")
    page.locator("#aiCompareStage").wait_for()
    page.goto(root + "?action=erase14")
    page.locator("#aiPhotoInput").set_input_files("icon-192.png")
    pen = page.locator("#pen14")
    pen.wait_for()
    assert page.locator("#redo14").is_disabled()
    clean = pen.evaluate("p=>p.toDataURL()")
    pen.click()
    painted = pen.evaluate("p=>p.toDataURL()")
    assert clean != painted
    page.locator("#undo14").click()
    assert pen.evaluate("p=>p.toDataURL()") == clean
    page.locator("#redo14").click()
    assert pen.evaluate("p=>p.toDataURL()") == painted
    page.locator("#clear14").click()
    assert page.locator("#redo14").is_disabled()
    page.goto(root + "?action=product14")
    page.locator(".scene-pills button").nth(1).click()
    assert page.locator("#scene14").evaluate("el=>el.selectedIndex") == 1
    assert not page.locator(".ss-cloud-launch").count()
    page.goto(root)
    assert page.locator("#idleOverview .bento-card:visible").count() == 8
    pill = page.locator(".premium-heading .shrinky-pill").bounding_box()
    assert pill["y"] + pill["height"] <= page.locator("#idleOverview").bounding_box()["y"]
    page.locator(".search13 input").fill("passport")
    page.keyboard.press("Enter")
    page.locator(".ss-drawer[open]").wait_for()
    assert page.locator("#batch-heading").inner_text() == "Passport Photo"
    page.keyboard.press("Escape")
    page.goto(root + "audio-compressor.html")
    assert page.locator("#ssOutWaveBars").is_hidden()
    assert not page.locator("#idleOverview").is_visible()
    assert not page.locator(".ss-hybrid select").count()
    page.locator(".shrinky-pill").click()
    for query, op in [("passport photo","passport"), ("subtitles","srt"), ("transcription","txt"), ("thumbnail","thumbnail")]:
        page.locator(".shrinky-sheet input").fill(query)
        page.keyboard.press("Enter")
        assert page.locator(".shrinky-results").last.locator("button").first.get_attribute("data-action") == "batch-"+op
    assert page.locator(".user-bubble").count() == 4
    page.locator(".composer input").fill("repair pdf")
    page.locator(".composer button").click()
    page.reload()
    page.locator(".shrinky-pill").click()
    assert page.locator(".shrinky-sheet .chat-action").last.is_visible()
    assert page.locator(".shrinky-results").last.locator("button").first.get_attribute("data-action") == "pdf-repair"
    page.get_by_role("button",name="New chat",exact=True).click()
    assert not page.locator(".user-bubble").count()
    page.keyboard.press("Escape")


def check_ocr(page, root):
    # Exercise the export against a generated PDF with a known text layer.
    sample = page.context.new_page()
    sample.set_content("<p>Recognized text</p>")
    pdf = sample.pdf()
    sample.close()
    endpoint = "http://127.0.0.1:3100/process-pdf"
    page.route(endpoint, lambda route: route.fulfill(body=pdf, content_type="application/pdf"))
    page.goto(root + "pdf-studio.html#ocr")
    assert not page.locator("#tools").is_visible()
    page.locator("#file").set_input_files({"name":"scan.pdf","mimeType":"application/pdf","buffer":pdf})
    for i, code in enumerate(["eng","ben","hin"]):
        page.locator("#cloudLang + .glass-segments button").nth(i).click()
        assert page.locator("#cloudLang").input_value() == code
    page.locator("#pdfConsent").check()
    page.locator("#run").click()
    text = page.locator("#result a[download='recognized.txt']")
    text.wait_for()
    assert page.locator("#download").inner_text() == "Export PDF"
    with page.expect_download() as exported:
        text.click()
    assert "Recognized text" in exported.value.path().read_text()
    page.context.grant_permissions(["clipboard-read","clipboard-write"])
    page.locator("#result .actions button").click()
    page.wait_for_function("async()=> (await navigator.clipboard.readText()).includes('Recognized text')")
    page.locator("#workspace>button").first.click()
    assert page.locator("#tools").is_visible()
    page.unroute(endpoint)


def check_workspace_flow(page, root):
    for width, height in [(390,844),(768,1024),(1440,900)]:
        page.set_viewport_size({"width":width,"height":height})
        page.goto(root)
        assert page.locator("#idleOverview .bento-card").evaluate_all(
            "els=>new Set(els.map(e=>getComputedStyle(e).backgroundImage)).size") == 8
        if width==1440:
            assert 1120 <= page.locator("main").bounding_box()["width"] <= 1180
        for path, fields in [("?action=erase14", ["aiEditSize"]), ("image-upscaler.html", ["quickScale","quickImageFormat"])]:
            page.goto(root+path)
            if "upscaler" in path:
                assert not page.locator("#ssImageCredit .ss-wallet-count").is_visible()
                assert not page.locator("#ssImageCredit .ss-wallet-state").is_visible()
            for field in fields:
                controls=page.locator("#"+field+" + .glass-segments button")
                assert controls.evaluate_all("els=>els.length>=2 && new Set(els.map(e=>e.offsetTop)).size===1")
                controls.first.click()
                assert page.locator("#"+field).evaluate("s=>s.selectedIndex===0")
                controls.last.click()
                assert page.locator("#"+field).evaluate("s=>s.selectedIndex===s.options.length-1")
        page.goto(root+"remove-background.html")
        white=page.locator(".backdrop-shelf span.white")
        for border in ["rgba(0, 0, 0, 0.12)", "rgba(255, 255, 255, 0.2)"]:
            assert white.evaluate("""(el,color)=>{
                const css=getComputedStyle(el);
                return css.backgroundColor==='rgb(255, 255, 255)' && css.borderTopWidth==='1px' &&
                    css.borderTopColor===color && css.boxShadow!=='none';
            }""",border)
            page.locator("#themeToggleBtn").click()
        page.goto(root+"pdf-studio.html?tool=ocr")
        assert page.locator('#workspace').evaluate("e=>getComputedStyle(e).backgroundImage==='none'")
        page.locator('#theme').click()
        assert page.locator('meta[name=theme-color]').get_attribute('content') == '#0d1326'
        page.locator('#theme').click()
    for slug, button, studio in [
        ("image-compressor.html", ".quick-back", "image"),
        ("video-compressor.html", "#backHomeBtn", "video"),
        ("?action=erase14", "#aiPhotoBackBtn", "photo"),
        ("?action=batch-wav", "#batch-back", "audio"),
    ]:
        page.goto(root+slug)
        page.locator(button).click()
        page.wait_for_url(root+"?studio="+studio)
        page.wait_for_function("scrollY===0 && document.querySelector('#studioDirectory').offsetHeight>0")


def check_cloud_progress(page, root):
    page.set_viewport_size({"width":390,"height":844})
    page.goto(root+"audio-compressor.html")
    page.evaluate("""() => {
        Object.defineProperty(navigator,'deviceMemory',{value:2,configurable:true});
        window.XMLHttpRequest=class extends EventTarget {
            upload={};
            open(){}
            send(){
                this.upload.onload();
                window.finishUpload=()=>{
                    this.status=200;
                    this.response=new Blob(['test'],{type:'audio/mpeg'});
                    this.onprogress({lengthComputable:true,loaded:4,total:4});
                    this.onload();
                };
            }
            getResponseHeader(name){return name==='Content-Type'?'audio/mpeg':null}
            abort(){this.onabort()}
        };
    }""")
    sample=io.BytesIO()
    with wave.open(sample,"wb") as output:
        output.setparams((1,1,8000,0,"NONE","NONE"))
        output.writeframes(bytes([128])*8000)
    page.locator("#audioOnlyInput").set_input_files({"name":"demo.wav","mimeType":"audio/wav","buffer":sample.getvalue()})
    page.wait_for_function("document.body.classList.contains('media-actions')")
    dock=page.locator("#processBtnDock").bounding_box()
    assert dock["y"]+dock["height"] <= page.locator(".premium-nav").bounding_box()["y"]
    page.locator("#processBtn").click()
    page.wait_for_function("parseInt(document.querySelector('#progressPct').textContent)>48")
    assert "Processing on server" in page.locator("#liveCompressStage").inner_text()
    assert page.locator(".ss-wave-bar").first.evaluate("e=>getComputedStyle(e).animationName")=="ssLiveEncodeWave"
    page.evaluate("window.finishUpload()")
    page.locator("#resultBox").wait_for()
    assert page.locator("#progressPct").text_content()=="100%"
    assert not page.locator("#ssOutWaveBars.pulse-burst").count()


def check_photo_controls(page, root):
    initial = page.viewport_size
    page.goto(root + "?action=photoedit")
    page.locator("#ulFile").set_input_files("icon-512.png")
    page.locator("#ssPhotoReset").wait_for()
    for width in (320, 360, 390, 430, 1366):
        page.set_viewport_size({"width": width, "height": 768})
        assert page.locator("#ulPreview").evaluate("""el => {
            const stage = el.getBoundingClientRect()
            const actions = el.querySelectorAll('.ss-photo-actions button')
            return actions.length === 4 && Array.from(actions).every(button => {
                const r = button.getBoundingClientRect()
                return r.width > 0 && r.height > 0 && r.left >= stage.left &&
                    r.right <= stage.right && r.bottom <= stage.bottom
            })
        }"""), width
    page.locator("#ssPhotoBefore").click()
    assert page.locator("#ssPhotoBefore").get_attribute("aria-pressed") == "true"
    page.locator("#ssPhotoReset").click()
    page.set_viewport_size(initial)


def run():
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="site-dist"))
    Thread(target=server.serve_forever, daemon=True).start()
    root = f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_context().new_page()
        page.set_default_timeout(8000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("https://**", lambda route: route.abort())
        paths = re.findall(r"<loc>https://weartrendora.com/(.*?)</loc>", Path("sitemap.xml").read_text())
        assert "pdf-studio.html?tool=lock" in paths and "?action=batch-txt" in paths
        paths=[path for path in paths if '?' not in path]
        assert len(paths)==12
        check_pages(page, root, paths)
        check_layout(page, root)
        check_glass(page, root)
        check_slim(page, root)
        check_workspace_flow(page, root)
        check_cloud_progress(page, root)
        check_automatic(page, root)
        check_guide(page, root)
        check_batches(page, root)
        check_ocr(page, root)
        check_photo_controls(page, root)
        page.goto(root + "?studio=photo")
        page.locator(".ss-batches button").filter(has_text="Ask about pages").click()
        page.fill(".creative-studio [name=source]", "[p. 7] Indigo is a colour.")
        page.fill(".creative-studio [name=question]", "Indigo")
        page.click(".creative-studio .start")
        assert page.input_value(".creative-studio [name=result]").startswith("[p. 7]")
        page.select_option("#assist-task","translate")
        assert page.locator(".creative-studio .start").is_disabled()
        page.keyboard.press("Escape")
        page.goto(root + "?action=batch-captions")
        page.locator("#batch-captions").wait_for()
        assert page.locator("#batch-height option").count() == 6
        page.goto(root + "audio-compressor.html")
        page.locator("#backHomeBtn").click()
        page.wait_for_url(root+"?studio=audio")
        page.reload()
        assert page.locator("body").get_attribute("data-route") == "directory-audio"
        page.goto(root + "pdf-studio.html#merge")
        page.evaluate("location.hash='rotate'")
        page.wait_for_function("document.querySelector('#run').textContent.includes('Rotate')")
        page.goto(root + "image-resizer.html")
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        page.reload()
        assert page.locator("#resizeWidth").is_visible()
        # Verify the packaged fonts can actually be decoded without network access.
        assert page.evaluate("""async () => {
            const faces = await Promise.all([
                document.fonts.load('400 16px Inter', 'Audio'),
                document.fonts.load('700 16px "Plus Jakarta Sans"', 'Studio'),
                document.fonts.load('700 16px "Noto Sans Bengali"', 'বাংলা')
            ]);
            return faces.every(group => group.length && group.every(face => face.status === 'loaded'));
        }""")
        decision = page.evaluate("ssHybrid.suggest([{size:1000}], 'audio', 90, true, {seconds:10000})")
        assert not decision["cloud"]
        page.goto(root + "?studio=video")
        assert page.locator("[data-operation=portrait]").is_visible()
        page.goto(root + "pdf-studio.html")
        page.locator('#tools [data-tool="compress"]').click()
        assert page.locator("#run").is_visible()
        page.locator(".shrinky-pill").click()
        page.locator(".shrinky-sheet input").fill("passport")
        page.locator(".composer button").click()
        page.locator(".shrinky-results button").first.click()
        page.wait_for_url(root)
        page.locator(".ss-drawer[open]").wait_for()
        assert page.locator("#batch-heading").inner_text() == "Passport Photo"
        assert not errors, errors
        browser.close()
    server.shutdown()
    print(f"Passed {len(paths)} routes, SEO, responsive navigation, batch retry, resume, ZIP, Shrinky, languages, OCR exports, PDF and offline cache.")


if __name__ == "__main__":
    run()
