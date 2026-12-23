export function zoom(){
    const panel=document.querySelector('#panel-image');
    if(!panel)return;
    const box=document.createElement('section');
    const low=navigator.deviceMemory<=2||(!navigator.deviceMemory&&navigator.maxTouchPoints>0);
    box.className='local-zoom';
    box.innerHTML='<strong>On-device AI</strong><small>Private PNG export · No daily credits · Up to '+(low?'0.26':'1.04')+' MP, 2048 px per side</small><button type="button">Upscale on device</button><span role="status"></span><a hidden download="sonic-2x.png">Download PNG</a>';
    panel.prepend(box);
    const input=document.querySelector('#proPhoto'),run=box.querySelector('button'),status=box.querySelector('span'),link=box.querySelector('a');
    const scaleControl=document.querySelector('#quickScale');
    const info=box.querySelector('small');
    let worker,url,original;
    const lab=document.createElement('details');
    lab.innerHTML='<summary>Experimental · 6× and 8×</summary><div>Small images only, up to '+(low?'16,384 pixels and 256':'65,536 pixels and 512')+' px per side. Three AI passes. 6× resamples the 8× result. Fine details may soften.</div><button type="button">Try 6×</button><button type="button">Try 8×</button>';
    const localPreview=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    if(localPreview)box.append(lab);
    const extra=[...lab.querySelectorAll('button')];
    extra.forEach((button,index)=>button.onclick=()=>start(index?8:6));
    const compare=document.createElement('div');
    compare.className='proof-view';compare.hidden=true;
    compare.innerHTML='<img alt="Original"><img alt="Upscaled"><label>Original · Result<input type="range" aria-label="Reveal upscaled image" value="50"></label>';
    link.before(compare);
    const [before,after]=compare.querySelectorAll('img');
    const split=compare.querySelector('input');
    split.oninput=()=>{after.style.clipPath='inset(0 0 0 '+split.value+'%)'};
    function syncScale(){
        reset();
        const scale=Number(scaleControl.value);
        info.textContent='PNG · '+scale+'× · '+(scale===4?'Two AI passes':'One AI pass')+' · Max '+Math.floor((low?1048576:4194304)/(scale*scale*1000))/1000+' MP, '+4096/scale+' px per side';
        link.download='sonic-'+scale+'x.png';
    }
    scaleControl.addEventListener('change',syncScale);
    syncScale();
    function stop(){
        if(worker){worker.terminate();worker=null;input.disabled=false;}run.textContent='Upscale on device';extra.forEach(b=>b.disabled=false);
    }
    function reset(){
        stop();status.textContent='';link.hidden=true;
        compare.hidden=true;
        before.removeAttribute('src');after.removeAttribute('src');link.removeAttribute('href');
        if(original)URL.revokeObjectURL(original);original=null;
        if(url)URL.revokeObjectURL(url);url=null;
    }
    input.addEventListener('change',reset);
    const preview=document.querySelector('#quickPhotoPreview');
    new MutationObserver(()=>{if(preview.hidden)reset()}).observe(preview,{attributes:true,attributeFilter:['hidden']});
    document.querySelector('#proPhotoRun').addEventListener('click',()=>{if(worker)reset()},true);
    run.onclick=()=>start(Number(scaleControl.value));
    function start(scale){
        if(worker){reset();status.textContent='Cancelled';return}
        reset();
        const file=input.files[0];
        if(!file||file.size>8388608){status.textContent='Choose a photo under 8 MiB.';return}
        if(!(localPreview?[2,4,6,8]:[2,4]).includes(scale)||input.disabled){status.textContent='Check scale or wait for current task.';return}
        link.download='sonic-'+scale+'x.png';
        try{worker=new Worker('/super-resolution.js')}catch{status.textContent='Local worker unavailable.';return}
        extra.forEach(b=>b.disabled=true);
        const active=worker;
        status.textContent='Loading local AI…';run.textContent='Cancel';input.disabled=true;
        worker.onerror=()=>{if(worker!==active)return;stop();status.textContent='Local worker unavailable.'};
        worker.onmessage=({data})=>{
            if(worker!==active)return;
            if(data.progress!=null){status.textContent=scale+'× · '+data.progress+'%';return}
            stop();
            if(data.error){status.textContent=data.error;return}
            url=URL.createObjectURL(data.blob);link.href=url;link.hidden=false;
            before.src=original=URL.createObjectURL(file);after.src=url;
            split.value=50;split.oninput();compare.hidden=false;
            status.textContent=scale+'× · '+data.width+' × '+data.height+' px';
        };
        worker.postMessage({file,low,scale});
    };
    new MutationObserver(()=>{if(!box.offsetHeight)reset()}).observe(panel,{attributes:true,attributeFilter:['class','hidden']});
    window.addEventListener('pagehide',reset);
}
