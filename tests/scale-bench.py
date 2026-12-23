"""Exercise all internal RDN pass counts. The public control only offers 2x and 4x."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    p=pw.chromium.launch(executable_path='/usr/bin/chromium').new_page()
    p.goto('http://localhost:3000/image-upscaler.html')
    for scale in (2,4,6,8):
        result=p.evaluate("""async scale=>{
            const c=new OffscreenCanvas(96,64),g=c.getContext('2d');
            g.fillStyle='#345cdf';g.fillRect(0,0,96,64);
            g.fillStyle='white';g.fillText('SonicShrink',7,28);
            const file=await c.convertToBlob();
            const worker=new Worker('/super-resolution.js'),start=performance.now();
            try{
                const out=await new Promise((resolve,reject)=>{
                    worker.onerror=reject;
                    worker.onmessage=({data})=>{
                        if(data.error)reject(Error(data.error));
                        if(data.blob)resolve(data.blob);
                    };
                    worker.postMessage({file,scale,low:false});
                });
                const im=await createImageBitmap(out);
                return [im.width,im.height,out.size,Math.round(performance.now()-start)];
            }finally{worker.terminate()}
        }""",scale)
        assert result[:2]==[96*scale,64*scale] and result[2]>100
        print(scale,result,flush=True)
