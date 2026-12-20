// Predeclare the global for the TF.js regenerator polyfill under strict CSP.
var regeneratorRuntime;
// RDN x2. Overlap the receptive field so seams do not appear at tile edges.
importScripts('/vendor/tf-4.11.0/tf.min.js');
onmessage=async ({data:{file,low,scale=2}})=>{
    try{
        let bitmap=await createImageBitmap(file);
        const {width:w,height:h}=bitmap;
        const passes=scale===2?1:scale===4?2:3;
        if(![2,4,6,8].includes(scale)||w*h*4**passes>(low?1048576:4194304)||Math.max(w,h)*2**passes>4096)throw Error('size');
        try{
            importScripts('/vendor/tf-4.11.0/tf-backend-wasm.min.js');
            tf.wasm.setWasmPaths('/vendor/tf-4.11.0/');
            tf.wasm.setThreadsCount(1);
            if(!await tf.setBackend('wasm'))throw Error('wasm');
        }catch{await tf.setBackend('cpu')}
        const model=await tf.loadLayersModel(new URL('/vendor/rdn-1.0.0/model.json',self.location).href);
        const tile=low?40:64;
        let done=0,total=0;
        for(let i=0;i<passes;i++)total+=Math.ceil(w*2**i/tile)*Math.ceil(h*2**i/tile);
        function double(bitmap){
            const {width:w,height:h}=bitmap;
            const output=new OffscreenCanvas(w*2,h*2),ctx=output.getContext('2d');
            const step=tile,pad=14;
            const patch=new OffscreenCanvas(1,1),g=patch.getContext('2d',{willReadFrequently:true});

            for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
                const l=Math.max(x-pad,0),t=Math.max(y-pad,0);
                patch.width=Math.min(x+step+pad,w)-l;patch.height=Math.min(y+step+pad,h)-t;
                g.drawImage(bitmap,-l,-t);
                const src=g.getImageData(0,0,patch.width,patch.height);
                const pixels=tf.tidy(()=>model.predict(tf.browser.fromPixels(src).toFloat().expandDims()).clipByValue(0,255).round().dataSync());
                const image=new ImageData(patch.width*2,patch.height*2);
                for(let i=0,j=0;i<pixels.length;i+=3,j+=4){
                    image.data[j]=pixels[i];image.data[j+1]=pixels[i+1];image.data[j+2]=pixels[i+2];
                    image.data[j+3]=src.data[(Math.floor(j/4/image.width/2)*patch.width+Math.floor(j/4%image.width/2))*4+3];
                }
                ctx.putImageData(image,l*2,t*2,(x-l)*2,(y-t)*2,step*2,step*2);
                postMessage({progress:Math.floor(99*++done/total)});
            }
            patch.width=patch.height=1;bitmap.close();
            return output;
        }
        let output;
        for(let i=0;i<passes;i++){
            output=double(bitmap);
            if(i<passes-1)bitmap=output.transferToImageBitmap();
        }
        model.dispose();
        // Lab only: 6x uses three 2x passes followed by resampling.
        if(scale===6){
            const reduced=new OffscreenCanvas(w*6,h*6);
            const g=reduced.getContext('2d');
            g.imageSmoothingQuality='high';
            g.drawImage(output,0,0,w*6,h*6);
            output.width=output.height=1;output=reduced;
        }
        const blob=await output.convertToBlob();
        output.width=output.height=1;
        postMessage({blob,width:w*scale,height:h*scale});
    }catch(e){postMessage({error:e.message==='size'?'Choose a smaller image.':'Device processing failed. Check browser support and model files.'})}
};
