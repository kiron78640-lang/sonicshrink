"""Usage: python tests/photo-bench.py PHOTO. Run private preview first. Linux aggregate RSS includes shared pages."""
import sys, threading, math, tempfile, psutil
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright

def psnr(im,ref):
    mse=sum(x*x for x in ImageStat.Stat(ImageChops.difference(im,ref)).rms)/3
    return round(10*math.log10(255**2/max(mse,1e-10)),2)

def measure(stop):
    global peak
    while not stop.wait(.25):
        total=0
        for child in psutil.Process().children(recursive=True):
            try: total+=child.memory_info().rss
            except psutil.NoSuchProcess: pass
        peak=max(total,peak)

photo=Image.open(sys.argv[1]).convert('RGB')
assert photo.width>=1536 and photo.height>=1152
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    for n in (map(int,sys.argv[2:]) if len(sys.argv)>2 else (2,4,6,8)):
        w,h=(1152,864) if n==6 else (1536,1152)
        x,y=(photo.width-w)//2,(photo.height-h)//2
        ref=photo.crop((x,y,x+w,y+h))
        src=ref.resize((w//n,h//n),Image.Resampling.LANCZOS)
        path=Path(tmp)/'photo.png'
        src.save(path)
        b=pw.chromium.launch(executable_path='/usr/bin/chromium')
        p=b.new_page()
        p.goto('http://localhost:3000/image-upscaler.html')
        p.locator('#proPhoto').set_input_files(path)
        def rss():
            return sum(child.memory_info().rss for child in psutil.Process().children(recursive=True) if child.is_running())//1048576
        baseline=rss()
        peak=0
        stop=threading.Event()
        threading.Thread(target=measure,args=(stop,),daemon=True).start()
        with p.expect_download(timeout=300000) as dl:
            ms=p.evaluate("""scale=>new Promise((resolve,reject)=>{
                const worker=new Worker('/super-resolution.js'),start=performance.now();
                worker.onerror=reject;
                worker.onmessage=({data})=>{
                    if(data.error)reject(Error(data.error));
                    if(data.blob){
                        worker.terminate();
                        const a=document.createElement('a');
                        a.download='result.png';a.href=URL.createObjectURL(data.blob);a.click();
                        resolve(Math.round(performance.now()-start));
                    }
                };
                worker.postMessage({file:document.querySelector('#proPhoto').files[0],scale,low:false});
            })""",n)
        stop.set()
        out=Image.open(dl.value.path()).convert('RGB')
        assert out.size==ref.size
        p.wait_for_timeout(1200)
        print(n,out.size,ms,baseline,peak//1048576,rss(),psnr(out,ref),psnr(src.resize(ref.size,Image.Resampling.LANCZOS),ref),flush=True)
        b.close()
