"""Run against preview.mjs. Exercise real browser playback and FFT, without network audio."""
import shutil
from playwright.sync_api import sync_playwright
import io, math, struct, wave

def tones():
    buf=io.BytesIO()
    with wave.open(buf,'wb') as out:
        out.setparams((1,2,44100,0,'NONE','NONE'))
        for hz in (172,2756):
            out.writeframes(b''.join(struct.pack('<h',int(19000*math.sin(2*math.pi*hz*i/44100))) for i in range(66150)))
    return dict(name='tones.wav',mimeType='audio/wav',buffer=buf.getvalue())

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for w,h in [(1440,900),(390,844),(360,800)]:
        p=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<500,is_mobile=w<500)
        p.set_default_timeout(5000)
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.add_init_script("""
        if(innerWidth===360 || screen.width===360)Object.defineProperty(navigator,'deviceMemory',{value:2});
        window.framesDrawn=0;window.peaks=[];window.states=[];
        const proto=CanvasRenderingContext2D.prototype, clear=proto.clearRect, ellipse=proto.ellipse;
        proto.clearRect=function(...args){
            if(this.canvas.classList.contains('prism')){framesDrawn++;window.first=true}
            return clear.apply(this,args)
        };
        proto.ellipse=function(...args){
            if(this.canvas.classList.contains('prism')&&window.first){
                states.push(args.slice(0,5));window.first=false;
            }
            return ellipse.apply(this,args)
        };
        const read=AnalyserNode.prototype.getByteFrequencyData;
        AnalyserNode.prototype.getByteFrequencyData=function(bytes){
            read.call(this,bytes);
            if(Math.max(...bytes)>100) peaks.push(bytes.indexOf(Math.max(...bytes)));
        };
        """)
        p.goto('http://127.0.0.1:3000/')
        p.locator('canvas.prism').wait_for()
        p.wait_for_timeout(300)
        def count(): return p.evaluate('framesDrawn')
        start=count()
        if w>500:p.mouse.move(1220,192)
        p.wait_for_timeout(1000)
        print(w,'draws in one second',count()-start,flush=True)
        assert count()-start>3 and p.evaluate('states.at(-1)[2]!==states[0][2]')
        assert p.evaluate('innerWidth>=document.documentElement.scrollWidth')
        with p.expect_file_chooser() as fc:
            p.locator('.listen').click()
        fc.value.set_files(tones())
        p.wait_for_timeout(200)
        assert not p.evaluate("peaks.length")
        p.locator(".listen").click()
        p.wait_for_timeout(3200)
        peaks=p.evaluate('peaks')
        print(w,'frequency bins',sorted(set(peaks)),flush=True)
        assert any(v in range(1,4) for v in peaks) and any(v>20 for v in peaks)
        p.locator('[aria-label="Clear audio preview"]').click()
        p.locator('#themeToggleBtn').click()
        p.emulate_media(reduced_motion='reduce')
        p.wait_for_timeout(240)
        paused=count()
        p.wait_for_timeout(300)
        assert count()==paused
        p.emulate_media(reduced_motion='no-preference')
        p.wait_for_timeout(250)
        assert count()>paused
        p.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}""")
        paused=count()
        p.wait_for_timeout(350)
        assert count()==paused
        p.evaluate("""()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}""")
        p.wait_for_timeout(350)
        assert count()>paused
        p.evaluate('window.scrollTo(0,document.body.scrollHeight)')
        p.wait_for_timeout(850)
        paused=count()
        p.wait_for_timeout(350)
        assert count()==paused and not errors,errors
        p.close()
