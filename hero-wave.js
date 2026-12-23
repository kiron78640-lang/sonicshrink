// The original twisted ellipse ribbon, projected into a bounded canvas.
export function heroWave(hero){
    const root=document.documentElement;
    const canvas=document.createElement('canvas');
    canvas.className='prism';
    canvas.setAttribute('aria-hidden','true');
    hero.append(canvas);
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const fine=matchMedia('(hover:hover) and (pointer:fine)');
    const lite=root.classList.contains('lite-device');
    const mobile=!fine.matches;
    const count=lite?28:mobile?46:74;
    const interval=1000/(lite?24:mobile?30:60);
    const tau=2*Math.PI;
    const rings=Array.from({length:count},(_,i)=>{
        const a=tau*i/count;
        return {a,x:123*Math.cos(a),y:53*Math.sin(2*a),depth:Math.sin(a)};
    });
    let time=0,prev=0,frame=0,inView=false,page=true;
    let mx=0,my=0,x=0,y=0,bass=0,treble=0,theme=0;
    let dark=root.dataset.theme==='dark';
    theme=Number(dark);
    let audio,analyser,spectrum,context,objectURL;
    function draw(dt){
        const blend=1-Math.exp(-dt*5);
        x+=(mx-x)*blend;y+=(my-y)*blend;
        theme+=(Number(dark)-theme)*(reduced.matches?1:blend);
        let low=0,high=0;
        if(analyser&&audio&&!audio.paused&&!audio.ended){
            analyser.getByteFrequencyData(spectrum);
            const split=Math.ceil(350*analyser.fftSize/context.sampleRate);
            for(let k=1;k<spectrum.length;k++){
                if(k<=split)low=Math.max(low,spectrum[k]);
                else high=Math.max(high,spectrum[k]);
            }
        }
        const attack=1-Math.exp(-dt*13);
        bass+=(low/255-bass)*attack;treble+=(high/255-treble)*attack;
        const phase=time*tau/12;
        ctx.clearRect(0,0,540,320);
        const shift=30*Math.sin(phase);
        const ink=ctx.createLinearGradient(44+shift,245,496+shift,72);
        ink.addColorStop(0,'#ff65c9');
        ink.addColorStop(.23,'#ff96e5');
        ink.addColorStop(.45,'#b491ff');
        ink.addColorStop(.6,'#9866ff');
        ink.addColorStop(.8,'#459aff');
        ink.addColorStop(1,'#64edff');
        ctx.strokeStyle=ink;
        for(const {a,x:cx,y:cy,depth} of rings){
            const swell=Math.sin(phase*2-3*a);
            const tilt=.56+a/2+.26*Math.sin(phase*2-a)+.12*x;
            const z=.5+.5*Math.cos(a-phase);
            const rx=86+6*swell+10*bass;
            const ry=59+7*Math.cos(phase*3+a)+9*treble*Math.sin(a*6+phase*4);
            ctx.globalAlpha=.49+z*.32+theme*.12;
            ctx.lineWidth=(lite?2.7:1.85)+z*.55+treble*.45;
            ctx.beginPath();
            ctx.ellipse(270+cx+11*Math.sin(phase+a)+x*(9+7*depth),
                160+cy+10*swell+y*(7+5*depth)+bass*7*Math.sin(2*a),rx,ry,tilt,0,tau);
            ctx.stroke();
        }
    }
    const visible=()=>page&&inView&&!document.hidden&&!root.classList.contains("viewing-documents")&&document.body.dataset.route==='home';
    function tick(now){
        frame=0;
        if(!visible()||reduced.matches)return;
        if(!prev||now-prev>=interval-1){
            const dt=prev?Math.min((now-prev)/1000,.066):0;
            prev=now;time=(time+dt)%12;
            draw(dt);
        }
        frame=requestAnimationFrame(tick);
    }
    function sync(){
        cancelAnimationFrame(frame);frame=prev=0;
        if(!visible())return;
        if(reduced.matches)draw(0);
        else frame=requestAnimationFrame(tick);
    }
    function resize(){
        const {width,height}=canvas.getBoundingClientRect();
        if(!width||!height)return;
        const ratio=Math.min(width/540,height/320)*Math.min(devicePixelRatio,lite?1:1.6);
        const scale=Math.min(lite?.8:1.6,ratio);
        canvas.width=Math.round(540*scale);canvas.height=Math.round(320*scale);
        ctx.setTransform(canvas.width/540,0,0,canvas.height/320,0,0);
        sync();
    }
    if(fine.matches){
        hero.addEventListener('pointermove',event=>{
            if(reduced.matches||event.pointerType==='touch')return;
            const rect=hero.getBoundingClientRect();
            mx=2*(event.clientX-rect.left)/rect.width-1;
            my=2*(event.clientY-rect.top)/rect.height-1;
        },{passive:true});
        hero.addEventListener('pointerleave',()=>{mx=my=0});
    }
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([item])=>{inView=item.isIntersecting;sync()}).observe(hero);
    new MutationObserver(()=>{dark=root.dataset.theme==='dark';sync()}).observe(root,{attributes:true,attributeFilter:['data-theme','class']});
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
    window.addEventListener('pageshow',()=>{page=true;sync()});
    window.addEventListener('pagehide',()=>{page=false;clear();sync()});
    resize();

    // Keep preview audio isolated. Never reroute a studio player or upload its bytes.
    const controls=document.createElement('div');
    controls.className='wave-controls';
    controls.innerHTML='<button type="button" class="listen" aria-label="Preview local audio" title="Preview local audio"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4"/></svg><span>Preview</span></button><button type="button" hidden aria-label="Clear audio preview">×</button><input type="file" hidden accept="audio/*">';
    const picker=controls.querySelector('input');
    const [play,remove]=controls.querySelectorAll('button');
    const caption=play.querySelector('span');
    const status=document.createElement('span');
    status.className='wave-status';status.role='status';
    const cta=hero.querySelector('.premium-hero-cta');
    cta.after(controls,status);
    controls.prepend(cta);
    controls.addEventListener('click',e=>{if(!cta.contains(e.target))e.stopPropagation()});
    function label(text){
        caption.textContent=text;
        play.title=text==='Preview'?'Preview local audio':text+' audio';
        play.setAttribute('aria-label',play.title);
    }
    function clear(){
        if(audio){
            audio.pause();audio.removeAttribute('src');audio.load();audio=null;
            URL.revokeObjectURL(objectURL);
        }
        context?.close().catch(()=>{});
        context=analyser=spectrum=null;
        picker.value='';remove.hidden=true;label('Preview');status.textContent='';
    }
    new MutationObserver(()=>{
        if(document.body.dataset.route!=='home')clear();
        sync();
    }).observe(document.body,{attributes:true,attributeFilter:['data-route']});
    function start(){
        const current=audio;
        context?.resume().catch(()=>{});
        current.play().catch(()=>{
            if(current===audio)label('Play');
        });
    }
    play.onclick=()=>{
        if(audio){if(audio.paused)start();else audio.pause();return}
        try{
            context??=new (window.AudioContext||window.webkitAudioContext)();
            context.resume().catch(()=>{});
        }catch{clear();status.textContent='Audio analysis unavailable';return}
        picker.click();
    };
    picker.oncancel=clear;
    remove.onclick=clear;
    picker.onchange=()=>{
        const file=picker.files[0];
        if(!file||!context){clear();return}
        try{
            audio=new Audio();
            const current=audio;
            analyser=context.createAnalyser();
            analyser.fftSize=512;analyser.smoothingTimeConstant=.68;
            spectrum=new Uint8Array(analyser.frequencyBinCount);
            context.createMediaElementSource(audio).connect(analyser).connect(context.destination);
            audio.onplaying=()=>{if(audio===current)label('Pause')};
            audio.onpause=()=>{if(audio===current)label('Play')};
            audio.onerror=()=>{
                if(audio===current){clear();status.textContent='Unsupported audio'}
            };
            audio.src=objectURL=URL.createObjectURL(file);
            remove.hidden=false;label('Play');
        }catch{clear();status.textContent='Audio preview unavailable'}
    };
}
