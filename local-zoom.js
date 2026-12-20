export function zoom(){
    const panel=document.querySelector('#panel-image');
    if(!panel)return;
    const box=document.createElement('section');
    const low=navigator.deviceMemory<=2||(!navigator.deviceMemory&&navigator.maxTouchPoints>0);
    box.className='local-zoom';
    box.innerHTML='<strong>On-device AI</strong><small>Private PNG export · No daily credits · Up to '+(low?'0.26':'1.04')+' MP, 2048 px per side</small><input aria-label="Local upscale image" type="file" accept="image/jpeg,image/png,image/webp"><button type="button">Upscale on device</button><span role="status"></span><a hidden download="sonic-2x.png">Download PNG</a>';
    panel.prepend(box);
    const input=box.querySelector('input'),run=box.querySelector('button'),status=box.querySelector('span'),link=box.querySelector('a');
    const scales=document.createElement('div');
    scales.className='local-scales';
    const info=box.querySelector('small');
    let worker,url,original,scale=2;
    const compare=document.createElement('div');
    compare.className='proof-view';compare.hidden=true;
    compare.innerHTML='<img alt="Original"><img alt="Upscaled"><label>Original · Result<input type="range" aria-label="Reveal upscaled image" value="50"></label>';
    link.before(compare);
    const [before,after]=compare.querySelectorAll('img');
    const split=compare.querySelector('input');
    split.oninput=()=>{after.style.clipPath='inset(0 0 0 '+split.value+'%)'};
    const choices=[2,4].map(n=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=n+'×';
        b.onclick=()=>{
            reset();scale=n;
            choices.forEach(item=>item.setAttribute('aria-pressed',String(item===b)));
            info.textContent='Private PNG · No daily credits · '+(n===4?'Two AI passes':'One AI pass')+' · Input ≤ '+(Math.floor((low?1048576:4194304)/(n*n*1000))/1000)+' MP, '+4096/n+' px per side';
            link.download='sonic-'+n+'x.png';
        };
        scales.append(b);
        return b;
    });
    info.before(scales);
    choices[0].click();
    function stop(){
        worker?.terminate();worker=null;run.textContent='Upscale on device';input.disabled=false;
    }
    function reset(){
        stop();status.textContent='';link.hidden=true;
        compare.hidden=true;
        before.removeAttribute('src');after.removeAttribute('src');link.removeAttribute('href');
        if(original)URL.revokeObjectURL(original);original=null;
        if(url)URL.revokeObjectURL(url);url=null;
    }
    input.onchange=reset;
    run.onclick=()=>{
        if(worker){reset();status.textContent='Cancelled';return}
        reset();
        const file=input.files[0];
        if(!file||file.size>8388608){status.textContent='Choose a photo under 8 MiB.';return}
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
