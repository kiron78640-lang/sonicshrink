import {spatial} from './spatial.js';
// Local preferences contain only public tool IDs and named setting values.
const el=(tag,txt='',cls='')=>Object.assign(document.createElement(tag),{textContent:txt,className:cls});
function btn(txt,fn){const b=el('button',txt);b.type='button';b.onclick=fn;return b}
function load(id){try{return JSON.parse(localStorage.getItem('ss:'+id))||[]}catch{return []}}
function save(id,data){try{localStorage.setItem('ss:'+id,JSON.stringify(data));return true}catch{return false}}
const symbols=['M4 12h2m3-7v14m4-16v18m4-14v10m3-6v2','M3 5h13v14H3z M16 10l5-3v10l-5-3','M3 4h18v16H3z M4 17l5-6 4 4 3-3 5 5 M15 8h1','M5 3h10l4 4v14H5z M9 11h6m-6 4h6','M12 3Q12 12 21 12Q12 12 12 21Q12 12 3 12Q12 12 12 3'];
export function workspace(catalog,chat){
    if(window.visualViewport){
        const fit=()=>document.documentElement.style.setProperty("--visible-h",window.visualViewport.height+"px");
        window.visualViewport.addEventListener("resize",fit);fit();
    }
    if(navigator.deviceMemory<=2||navigator.connection?.saveData)document.documentElement.classList.add('lite-device');
    const rail=el('aside','','studio-rail');
    const hub=el('dialog','','personal-hub');
    hub.setAttribute('aria-label','My studio');
    const header=el('header'),heading=el('strong','My studio'),pane=el('div','','hub-pane');
    const exit=btn('×',()=>hub.close());
    exit.setAttribute('aria-label','Close my studio');
    header.append(heading,exit);hub.append(header,pane);
    let cleanup;
    function view(title){
        cleanup?.();cleanup=null;
        pane.replaceChildren();heading.textContent=title;pane.scrollTop=0;
        if(!hub.open)hub.showModal();
    }
    hub.onclose=()=>{cleanup?.();cleanup=null;pane.replaceChildren()};
    function library(){
        view('My studio');
        const tabs=el('div','','hub-tabs'),search=el('input'),list=el('div','','hub-list');
        search.placeholder='Search tools';search.type='search';
        search.setAttribute('aria-label','Filter tools');
        let filter='All';
        function draw(){
            list.replaceChildren();
            const ids=load(filter==='Recent'?'recent':'pinned');
            const results=(filter==='All'?catalog:ids.map(id=>catalog.find(t=>t.id===id)).filter(Boolean))
                .filter(t=>t.label.toLowerCase().includes(search.value.toLowerCase()));
            for(const tool of results){
                const row=el('div'),pins=load('pinned'),pinned=pins.includes(tool.id);
                const star=btn('',()=>{
                    const next=load('pinned').filter(id=>id!==tool.id);
                    if(!pinned)next.unshift(tool.id);
                    if(!save('pinned',next))return star.textContent='!';
                    draw();
                });
                star.innerHTML='<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linejoin="round" stroke-width="1.6" fill="'+(pinned?'currentColor':'none')+'"><path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/></svg>';
                star.setAttribute('aria-label','Favorite '+tool.label);star.setAttribute('aria-pressed',String(pinned));
                row.append(btn(tool.label,()=>{
                    save('recent',[tool.id,...load('recent').filter(x=>x!==tool.id)].slice(0,12));
                    hub.close();tool.open();
                }),star);list.append(row);
            }
            if(!results.length){
                const message=search.value?'No matches. Try a shorter name.':filter==='Favorites'?'Tap the star next to any tool to save it here.':'Tools you open here will appear in Recent.';
                list.append(el('p',message,'hub-empty'),btn('Browse all tools',()=>{
                    search.value='';filter='All';draw();search.focus();
                }));
            }
            for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===filter));
        }
        for(const key of ['All','Favorites','Recent'])tabs.append(btn(key,()=>{filter=key;draw()}));
        search.oninput=draw;
        pane.append(btn('Local utilities →',utilities),search,tabs,list);draw();
    }
    async function utilities(){
        view('Local utilities');
        pane.append(btn('‹ My studio',library),el('p','Private processing • Files stay on this device'));
        const grid=el('div','','utility-grid');
        pane.append(grid);
        for(const [key,label] of Object.entries({
            captions:'Subtitle check & search',privacy:'Sensitive text check',photo:'Photo GPS check',
            passport:'Passport A4 sheet',audio:'Audio levels',video:'Video contact sheet',
            compare:'PDF visual comparison',support:'File compatibility',duplicates:'Find duplicates'
        })){
            const launch=btn(label,async()=>{
                view(label);pane.append(btn('‹ Local utilities',utilities));
                const mount=el('section');pane.append(mount);
                try{
                    const module=await import(new URL('/local-tools.js',location.origin).href);
                    if(mount.isConnected)cleanup=module.mount(key,mount);
                }catch{mount.append(el('p','Utilities unavailable. Reconnect and try again.'))}
            });
            const symbol=({audio:0,video:1,photo:2,passport:2,compare:3,captions:3})[key]??4;
            const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
            icon.setAttribute('viewBox','0 0 24 24');
            icon.setAttribute('aria-hidden','true');
            icon.innerHTML='<path d="'+symbols[symbol]+'"/>';
            launch.prepend(icon);
            grid.append(launch);
        }
    }
    const path=location.pathname,links=['audio','video','image','pdf','photo'];
    rail.setAttribute('aria-label','Workspace shortcuts');
    rail.append(el('small','WORKSPACE'),btn('☆  My studio',library),btn('Local utilities',utilities));
    const switcher=el('details','','studio-switcher');
    switcher.append(el('summary','Switch studio'));
    rail.append(switcher);
    links.forEach((key,i)=>{
        const a=el('a');a.href=key==='pdf'?'/pdf-studio.html':'/?studio='+key;
        a.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="'+symbols[i]+'"/></svg>';
        a.append(['Audio','Video','Image','PDF','AI Photo'][i]);
        if((new URLSearchParams(location.search).get('studio')===key)||path==='/'+(window.ssCatalog.studioRoutes[key]||key+'-studio.html'))a.setAttribute('aria-current','page');
        switcher.append(a);
    });
    const contextual=el('section','','contextual-tools');
    rail.append(contextual);
    function refresh(){
        const {groups,studioRoutes}=window.ssCatalog;
        const route=document.body.dataset.route||'';
        const current=Object.keys(studioRoutes).find(id=>location.pathname.endsWith('/'+studioRoutes[id]));
        const key=document.body.classList.contains('image-only')?'image':route.startsWith('directory-')?route.slice(10):
            ['audio','video','image','photo'].find(k=>groups[k].includes(current||route))||
            (['background','product14','erase14'].includes(current||new URLSearchParams(location.search).get('action'))?'photo':document.body.dataset.tone);
        const pdf=document.documentElement.classList.contains('pdf-page');
        const entries=pdf?catalog.filter(t=>t.id.startsWith('pdf-')).slice(0,6):
            (groups[key]||[]).map(id=>catalog.find(t=>t.id===id)).filter(Boolean);
        switcher.open=route==='home';
        contextual.replaceChildren();
        if(route==='home'||!entries.length)return;
        contextual.append(el('small','TOOLBOX'));
        for(const tool of entries){
            const b=btn(tool.label,()=>tool.open());
            if(current===tool.id)b.setAttribute('aria-current','page');
            contextual.append(b);
        }
    }
    new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-route','data-tone','class']});
    refresh();
    if(document.fullscreenEnabled){
        const full=btn('Full screen',async()=>{
            try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
            catch{full.textContent='Full screen unavailable'}
        });
        document.addEventListener('fullscreenchange',()=>full.textContent=document.fullscreenElement?'Exit full screen':'Full screen');
        rail.append(full);
    }
    const focus=btn('Expand canvas',()=>{
        const full=document.body.classList.toggle('wide-editor');
        focus.textContent=full?'Show sidebar':'Expand canvas';
    });
    rail.append(focus);
    const mobile=btn('☆ My studio',library);mobile.className='hub-mobile';
    if(!document.querySelector('#dropZone'))(document.querySelector('#extra-tools')||document.querySelector('footer')||document.body).prepend(mobile);
    document.body.append(rail,hub);
    spatial(library,utilities);
    if(document.querySelector('meta[name="sonic-preview"]')&&location.pathname==='/'){
        const entry=performance.getEntriesByType('navigation')[0];
        const panel=new URL(entry?.name||location.href).searchParams.get('review');
        const open=new Map([['chat',chat],['library',library],['utilities',utilities],['jobs',()=>document.querySelector('.ss-jobs')?.click()]]);
        if(open.has(panel))requestAnimationFrame(()=>open.get(panel)());
    }
    document.addEventListener('keydown',e=>{
        if(e.ctrlKey||e.metaKey){
            if(e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
                e.preventDefault();library();pane.querySelector('input').focus();
            }
        }
    });
}
