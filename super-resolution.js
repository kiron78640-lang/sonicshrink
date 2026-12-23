// Predeclare the global for the TF.js regenerator polyfill under strict CSP.
var regeneratorRuntime;
// RDN x2. Overlap the receptive field so seams do not appear at tile edges.
importScripts('/vendor/tf-4.11.0/tf.min.js');
onmessage=async ({data:{file,low,scale=2}})=>{
    let bitmap,model,output;
    try{
        bitmap=await createImageBitmap(file);
        const {width:w,height:h}=bitmap;
        const passes=scale===2?1:scale===4?2:3;
        if(![2,4,6,8].includes(scale)||w*h*4**passes>(low?1048576:4194304)||Math.max(w,h)*2**passes>4096)throw Error('size');
        try{
            importScripts('/vendor/tf-4.11.0/tf-backend-wasm.min.js');
            tf.wasm.setWasmPaths('/vendor/tf-4.11.0/');
            tf.wasm.setThreadsCount(1);
            if(!await tf.setBackend('wasm'))throw Error('wasm');
        }catch{await tf.setBackend('cpu')}
        model=await tf.loadLayersModel(new URL('/vendor/rdn-1.0.0/model.json',self.location).href);
        const tile=low?32:56;
        let done=0,total=0,last=-1;
        for(let i=0;i<passes;i++)total+=Math.ceil(w*2**i/tile)*Math.ceil(h*2**i/tile);
        function double(bitmap){
            const {width:w,height:h}=bitmap;
            const output=new OffscreenCanvas(w*2,h*2),ctx=output.getContext('2d');
            const step=tile,pad=14;
            // Reuse a bounded tile buffer. No Int32 pixel tensor or toFloat copy.
            const rgb=new Float32Array((step+pad*2)**2*3);
            const images=new Map();
            const patch=new OffscreenCanvas(1,1),g=patch.getContext('2d',{willReadFrequently:true});

            for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
                const l=Math.max(x-pad,0),t=Math.max(y-pad,0);
                const pw=Math.min(x+step+pad,w)-l,ph=Math.min(y+step+pad,h)-t;
                if(patch.width!==pw)patch.width=pw;
                if(patch.height!==ph)patch.height=ph;
                g.globalCompositeOperation='copy';
                g.drawImage(bitmap,l,t,pw,ph,0,0,pw,ph);
                const src=g.getImageData(0,0,patch.width,patch.height);
                // ImageData clamps float RGB values directly. Only materialize the tile core,
                // never copy the overlap or allocate extra clip/round tensors.
                for(let i=0,j=0;i<src.data.length;i+=4){
                    rgb[j++]=src.data[i];rgb[j++]=src.data[i+1];rgb[j++]=src.data[i+2];
                }
                const pixels=tf.tidy(()=>model.predict(tf.tensor4d(rgb.subarray(0,pw*ph*3),[1,ph,pw,3])).dataSync());
                const tw=Math.min(step,w-x)*2,th=Math.min(step,h-y)*2;
                const key=tw*1024+th;
                if(!images.has(key))images.set(key,new ImageData(tw,th));
                const image=images.get(key);
                for(let row=0,j=0;row<th;row++){
                    const sy=(y-t)*2+row;
                    let i=(sy*pw*2+(x-l)*2)*3;
                    let alpha=((sy>>1)*pw+x-l)*4+3;
                    for(let col=0;col<tw;col++){
                        image.data[j++]=pixels[i++];image.data[j++]=pixels[i++];image.data[j++]=pixels[i++];
                        image.data[j++]=src.data[alpha];
                        if(col%2)alpha+=4;
                    }
                }
                ctx.putImageData(image,x*2,y*2);
                const progress=Math.floor(99*++done/total);
                if(progress!==last){last=progress;postMessage({progress})}
            }
            patch.width=patch.height=1;bitmap.close();
            return output;
        }
        for(let i=0;i<passes;i++){
            output=double(bitmap);
            if(i<passes-1){bitmap=output.transferToImageBitmap();output.width=output.height=1;}
        }
        model.dispose();model=null;tf.disposeVariables();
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
    finally{
        bitmap?.close();
        model?.dispose();
        if(output)output.width=output.height=1;
    }
};
