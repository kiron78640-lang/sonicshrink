import {zoom} from './local-zoom.js';
// A static parametric glass sculpture. No animation loop or WebGL context.
function sculpture(){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 540 320');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('prism');
    const count=document.documentElement.classList.contains('lite-device')?32:76;
    let lines='';
    for(let i=0;i<count;i++){
        const t=i/count, a=t*2*Math.PI;
        const x=266+123*Math.cos(a),y=156+53*Math.sin(a*2);
        lines+='<ellipse cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="88" ry="61" transform="rotate('+Math.round(180*t+32)+' '+x.toFixed(1)+' '+y.toFixed(1)+')" />';
    }
    svg.innerHTML='<defs><linearGradient id="iris" x2="1" y2="1"><stop stop-color="#73ffff"/><stop offset=".29" stop-color="#68a6ff"/><stop offset=".5" stop-color="#e9d9ff"/><stop offset=".72" stop-color="#ac7aff"/><stop offset="1" stop-color="#ffa5da"/></linearGradient></defs><g stroke="url(#iris)" fill="none" stroke-width="2.2">'+lines+'</g>';
    return svg;
}
export function spatial(library,utilities){
    zoom();
    const hero=document.querySelector('#dropZone');
    if(hero){
        const title=hero.querySelector('h1');
        const kicker=document.createElement('span');
        kicker.className='creative-label';kicker.textContent='SONICSHRINK   /   CREATIVE SUITE';
        title.before(kicker);
        title.replaceChildren('What will you ',document.createElement('br'),'create today?');
        hero.append(sculpture());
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
