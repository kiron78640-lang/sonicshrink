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
    let worker,url,original,scale=2;
    const compare=document.createElement('div');
    compare.className='proof-view';compare.hidden=true;
    compare.innerHTML='<img alt="Original"><img alt="Upscaled"><label>Original · Result<input type="range" aria-label="Reveal upscaled image" value="50"></label>';
    link.before(compare);
    const [before,after]=compare.querySelectorAll('img');
    const split=compare.querySelector('input');
    split.oninput=()=>{after.style.clipPath='inset(0 0 0 '+split.value+'%)'};
    function syncScale(){
        reset();
        scale=Number(scaleControl.value);
        info.textContent='PNG · '+scale+'× · '+(scale===4?'Two AI passes':'One AI pass')+' · Max '+Math.floor((low?1048576:4194304)/(scale*scale*1000))/1000+' MP, '+4096/scale+' px per side';
        link.download='sonic-'+scale+'x.png';
    }
    scaleControl.addEventListener('change',syncScale);
    syncScale();
    function stop(){
        if(worker){worker.terminate();worker=null;input.disabled=false;}run.textContent='Upscale on device';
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
    run.onclick=()=>{
        if(worker){reset();status.textContent='Cancelled';return}
        reset();
        const file=input.files[0];
        if(!file||file.size>8388608){status.textContent='Choose a photo under 8 MiB.';return}
        if(![2,4].includes(scale)||input.disabled){status.textContent='Check scale or wait for current task.';return}
        worker=new Worker('/super-resolution.js');
        status.textContent='Loading local AI…';run.textContent='Cancel';input.disabled=true;
        worker.onerror=()=>{stop();status.textContent='Local worker unavailable.'};
        worker.onmessage=({data})=>{
            if(data.progress!=null){status.textContent=data.progress+'%';return}
            stop();
            if(data.error){status.textContent=data.error;return}
            url=URL.createObjectURL(data.blob);link.href=url;link.hidden=false;
            before.src=original=URL.createObjectURL(file);after.src=url;
            split.value=50;split.oninput();compare.hidden=false;
            status.textContent=data.width+' × '+data.height;
        };
        worker.postMessage({file,low,scale});
    };
    new MutationObserver(()=>{if(!box.offsetHeight)reset()}).observe(panel,{attributes:true,attributeFilter:['class','hidden']});
    window.addEventListener('pagehide',reset);
}
