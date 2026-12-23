import {zoom} from './local-zoom.js';
import {heroWave} from './hero-wave.js';
export function spatial(library,utilities){
    zoom();
    trimDeck();
    transport();
    studioMotion();
    sheetGestures();
    const hero=document.querySelector('#dropZone');
    if(hero){
        const title=hero.querySelector('h1');
        const kicker=document.createElement('span');
        kicker.className='creative-label';kicker.textContent='SONICSHRINK   /   CREATIVE SUITE';
        title.before(kicker);
        title.replaceChildren('Your media,',document.createElement('br'),Object.assign(document.createElement('span'),{textContent:'reimagined'}));
        const line=hero.querySelector('.hero-line');
        if(line)line.textContent='Compress. Create. Transform.';
        heroWave(hero);
        const actions=document.createElement('nav');
        actions.className='launch-strip';actions.setAttribute('aria-label','Workspace');
        for(const [label,action,path] of [
            ['My studio',library,'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
            ['My jobs',()=>document.querySelector('.ss-jobs')?.click(),'M3 12a9 9 0 1 0 2-6L3 8M3 3v5h5M12 7v5l3 2'],
            ['Utilities',utilities,'M11 3Q11 12 2 12Q11 12 11 21Q11 12 20 12Q11 12 11 3M19 2v6M16 5h6']
        ]){
            const b=document.createElement('button');b.type='button';b.onclick=action;
            b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
            b.append(label);if(label==='My studio')b.className='hub-mobile';actions.append(b);
        }
        hero.after(actions);
        const dir=document.querySelector('#studioDirectory');
        if(dir){
            const filter=document.createElement('input');
            filter.type='search';filter.className='instrument-filter';filter.placeholder='Find a tool in this studio';
            filter.setAttribute('aria-label',filter.placeholder);
            const status=document.createElement('small');status.role='status';
            filter.oninput=()=>{
                let count=0;
                dir.querySelectorAll('.directory-card,.batch-grid button').forEach(item=>{
                    const show=item.textContent.toLowerCase().includes(filter.value.trim().toLowerCase());
                    item.classList.toggle('filtered-out',!show);
                    if(show)count++;
                });
                status.textContent=filter.value?count+' matches':'';
            };
            const head=dir.querySelector('.directory-head');
            const dock=document.createElement('div');
            dock.className='instrument-dock';
            dock.append(filter,status);
            const tabs=document.createElement('div');
            tabs.className='instrument-tabs';
            function select(value){
                dir.dataset.view=value;
                for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.value===value));
            }
            for(const [value,name] of [['all','All'],['single','Editors'],['batch','Batch']]){
                const tab=document.createElement('button');
                tab.type='button';tab.value=value;tab.textContent=name;
                tab.onclick=()=>{filter.value='';filter.oninput();select(value)};
                tabs.append(tab);
            }
            filter.addEventListener('input',()=>select('all'));
            select('all');
            dock.append(tabs);
            head?.after(dock);
            new MutationObserver(()=>{filter.value='';filter.oninput();select('all')}).observe(document.body,{attributes:true,attributeFilter:['data-route']});
        }
    }
}

// Preview a cut without mutating the source, export range or native full playback.
function auditionCut(media,start,end,button,speed){
    let timer,active=false;
    function reset(){
        clearTimeout(timer);
        active=false;
        button.textContent='Play cut';
    }
    function schedule(){
        clearTimeout(timer);
        if(!active||media.paused||media.seeking)return;
        const left=Number(end.value)-media.currentTime;
        if(left<=.01){
            media.pause();
            reset();
        }else if(media.playbackRate>0){
            timer=setTimeout(schedule,Math.max(16,Math.min(60000,left*1000/media.playbackRate)));
        }
    }
    for(const event of ['pause','ended','emptied','error'])media.addEventListener(event,reset);
    for(const event of ['playing','seeked','ratechange'])media.addEventListener(event,schedule);
    end.addEventListener('input',schedule);
    button.onclick=async()=>{
        if(active){media.pause();reset();return}
        if(!Number.isFinite(media.duration)||Number(end.value)<=Number(start.value))return;
        if(speed)media.playbackRate=Number(speed.value)||1;
        media.currentTime=Number(start.value);
        active=true;
        button.textContent='Pause cut';
        try{await media.play();schedule()}
        catch{if(active){reset();button.textContent='Retry'}}
    };
}

function trimDeck(){
    const video=document.querySelector('#sourceVideoPlayer');
    const bounds=['Start','End'].map(key=>document.querySelector('#vTrim'+key+'Range'));
    if(!video||bounds.some(el=>!el))return;
    const deck=document.createElement('div');
    deck.className='trim-deck';deck.hidden=true;
    deck.innerHTML='<input type="range" aria-label="Video playhead" min="0" step=".01"><div class="page-rail"><output></output><button type="button">Set in</button><button type="button">Set out</button><button type="button">Play cut</button></div>';
    video.after(deck);
    const rail=deck.querySelector('input'),time=deck.querySelector('output');
    const [a,b,play]=deck.querySelectorAll('button');
    const jog=document.createElement('div');
    jog.className='video-jog';
    for(const step of [-1,-.1,.1,1]){
        const b=document.createElement('button');
        b.type='button';b.textContent=(step>0?'+':'')+step+'s';
        b.onclick=()=>{
            video.pause();
            video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+step));
        };
        jog.append(b);
    }
    deck.append(jog);
    auditionCut(video,...bounds,play);
    function sync(){
        rail.value=video.currentTime;
        time.textContent=video.currentTime.toFixed(1)+'s';
    }
    function selection(){
        const [start,end]=bounds.map(el=>100*el.value/video.duration+'%');
        rail.style.background='linear-gradient(to right,#8086a742 '+start+',#866bff '+start+' '+end+',#8086a742 '+end+')';
    }
    bounds.forEach((bound,i)=>{
        bound.addEventListener('input',selection);
        [a,b][i].onclick=()=>{
            video.pause();
            bound.value=video.currentTime;
            bound.dispatchEvent(new Event('input',{bubbles:true}));
        };
    });
    rail.oninput=()=>{video.pause();video.currentTime=+rail.value};
    video.addEventListener('loadedmetadata',()=>queueMicrotask(()=>{
        deck.hidden=!(Number.isFinite(video.duration)&&video.duration>=.4);
        rail.max=video.duration;sync();selection();
    }));
    video.addEventListener('emptied',()=>{deck.hidden=true});
    video.addEventListener('timeupdate',sync);
}

// Only the handle tracks a downward drag. Leave scrolling and form controls native.
function sheetGestures(){
    const compact=matchMedia('(max-width:760px)');
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    document.addEventListener('pointerdown',event=>{
        if(!compact.matches||event.button!==0||!event.isPrimary||event.target.closest('button,a,input,select'))return;
        const handle=event.target.closest('.personal-hub>header,.shrinky-sheet>header,.ss-drawer:not(.ai-work)>.batch-top');
        const sheet=handle?.closest('dialog[open]');
        if(!sheet)return;
        const id=event.pointerId;
        const start=event.clientY;
        const offset=Number.parseFloat(getComputedStyle(sheet).translate.split(' ')[1])||0;
        sheet.getAnimations().filter(a=>a.id==='sheet-return').forEach(a=>a.cancel());
        const threshold=Math.min(112,sheet.offsetHeight*.25);
        let distance=offset;
        handle.setPointerCapture(id);
        function move(e){
            if(e.pointerId!==id)return;
            distance=Math.max(0,e.clientY-start+offset);
            if(!reduced.matches)sheet.style.translate='0 '+distance+'px';
        }
        function finish(e){
            if(e.pointerId!==id)return;
            handle.removeEventListener('pointermove',move);
            for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.removeEventListener(name,finish);
            sheet.style.removeProperty('translate');
            if(!sheet.open)return;
            if(e.type==='pointerup'&&distance>threshold){
                const close=sheet.querySelector('#batch-close,header button[aria-label^="Close"]');
                if(close)close.click();else sheet.close();
            }else if(distance&&!reduced.matches){
                sheet.animate([{translate:'0 '+distance+'px'},{translate:'0 0'}],{id:'sheet-return',duration:190,easing:'cubic-bezier(.2,.85,.25,1)'});
            }
        }
        handle.addEventListener('pointermove',move);
        for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,finish);
    });
}

// Keep one media element and the original range controls as the source of truth.
function transport(){
    const get=id=>document.getElementById(id);
    const player=get('sourceAudioPlayer'),trim=get('audioTrimAccordion');
    if(!player||!trim)return;
    const home=document.createComment('mobile trim position');
    trim.before(home);
    const wide=matchMedia('(min-width:1024px)');
    const deck=document.createElement('div');
    deck.className='sound-transport';
    deck.innerHTML='<button type="button" aria-label="Back one second">−1s</button><input type="range" min="0" step=".01" aria-label="Audio playhead"><button type="button" aria-label="Forward one second">+1s</button><output></output>';
    const rail=deck.querySelector('input'),time=deck.querySelector('output');
    const marks=document.createElement('div');
    marks.className='sound-marks';
    const format=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')+'.'+Math.floor(n*10)%10;
    for(const end of [false,true]){
        const mark=document.createElement('button');
        mark.type='button';mark.textContent=end?'Set out':'Set in';
        mark.onclick=()=>{
            const field=get(end?'trimEndRange':'trimStartRange');
            field.value=player.currentTime;
            field.dispatchEvent(new Event('input',{bubbles:true}));
        };
        marks.append(mark);
    }
    const play=document.createElement('button');
    play.type='button';
    play.onclick=()=>player.paused?player.play().catch(()=>play.textContent='Retry'):player.pause();
    marks.prepend(play);
    const cut=get('previewTrimBtn');
    const cutHome=document.createComment('export trim preview');
    cut.before(cutHome);
    const start=get('trimStartRange'),end=get('trimEndRange');
    auditionCut(player,start,end,cut,get('audioSpeedSelect'));
    function highlight(){
        if(!player.duration||!Number.isFinite(player.duration))return;
        const lo=100*start.value/player.duration+'%',hi=100*end.value/player.duration+'%';
        rail.style.background='linear-gradient(to right,#8086a742 '+lo+',#866bff '+lo+' '+hi+',#8086a742 '+hi+')';
        cut.title='Preview '+format(+start.value)+' – '+format(+end.value);
    }
    for(const input of [start,end])input.addEventListener('input',highlight);
    document.querySelectorAll('[data-quick-trim]').forEach(b=>b.addEventListener('click',highlight));
    player.addEventListener('loadedmetadata',highlight);
    function place(){
        const cutter=document.body.dataset.route==='cutter';
        if(cutter&&wide.matches)get('sourcePreviewWrap').after(trim);
        else home.after(trim);
        if(cutter){
            marks.append(cut);
            get('realWaveWrap').after(deck,marks);
        }else{
            cutHome.after(cut);
            player.after(deck,marks);
        }
        marks.hidden=!cutter;
        update();
    }
    function update(){
        const ok=Number.isFinite(player.duration)&&player.duration>0&&!player.classList.contains('hidden');
        deck.hidden=!ok;
        marks.hidden=!ok||document.body.dataset.route!=='cutter';
        if(!ok)return;
        rail.max=player.duration;
        rail.value=player.currentTime;
        time.textContent=format(player.currentTime)+' / '+format(player.duration);
        play.textContent=player.paused?'Play':'Pause';
    }
    for(const type of ['play','pause','timeupdate','loadedmetadata','emptied','durationchange'])player.addEventListener(type,update);
    rail.oninput=()=>player.currentTime=+rail.value;
    deck.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
        player.currentTime=Math.max(0,Math.min(player.duration,player.currentTime+(i?1:-1)));
    });
    wide.addEventListener('change',place);
    new MutationObserver(place).observe(document.body,{attributes:true,attributeFilter:['data-route']});
    new MutationObserver(update).observe(player,{attributes:true,attributeFilter:['class']});
    place();
}

function studioMotion(){
    if(matchMedia('(prefers-reduced-motion:reduce)').matches||document.documentElement.classList.contains('lite-device'))return;
    const fine=matchMedia('(hover:hover) and (pointer:fine)');
    const directory=document.getElementById('studioDirectory');
    let frame=0;
    directory?.addEventListener('pointermove',e=>{
        if(!fine.matches||frame||document.body.classList.contains('ss-processing'))return;
        const item=e.target.closest('button');
        if(!item)return;
        const icon=item.querySelector('.dir-icon');
        if(!icon)return;
        frame=requestAnimationFrame(()=>{
            frame=0;
            if(!item.matches(':hover'))return;
            const rect=item.getBoundingClientRect();
            icon.style.setProperty('--tilt',((e.clientX-rect.left)/rect.width-.5)*9+'deg');
        });
    });
    const animate=el=>el?.animate([{opacity:.55,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});
    new MutationObserver(()=>{
        if(document.body.dataset.route!=='home'&&!document.body.classList.contains('ss-processing'))
            animate(document.querySelector('#studioDirectory:not([hidden]),#workspaceGrid:not(.hidden),#quickPage:not(.hidden):not([hidden]),#aiPhotoStudio:not(.hidden)'));
    }).observe(document.body,{attributes:true,attributeFilter:['data-route']});
}
