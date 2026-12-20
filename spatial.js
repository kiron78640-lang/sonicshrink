import {zoom} from './local-zoom.js';
import {heroWave} from './hero-wave.js';
export function spatial(library,utilities){
    zoom();
    trimDeck();
    sheetGestures();
    const hero=document.querySelector('#dropZone');
    if(hero){
        const title=hero.querySelector('h1');
        const kicker=document.createElement('span');
        kicker.className='creative-label';kicker.textContent='SONICSHRINK   /   CREATIVE SUITE';
        title.before(kicker);
        title.replaceChildren('What will you ',document.createElement('br'),'create today?');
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
    let audition=false;
    function sync(){
        rail.value=video.currentTime;
        time.textContent=video.currentTime.toFixed(1)+'s';
        if(audition&&video.currentTime>=+bounds[1].value)video.pause();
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
    video.addEventListener('emptied',()=>{deck.hidden=true;audition=false;play.textContent='Play cut'});
    video.addEventListener('timeupdate',sync);
    video.addEventListener('pause',()=>{audition=false;play.textContent='Play cut'});
    play.onclick=async()=>{
        if(audition){video.pause();return}
        video.currentTime=+bounds[0].value;
        audition=true;play.textContent='Pause';
        try{await video.play()}catch{audition=false;play.textContent='Retry'}
    };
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
