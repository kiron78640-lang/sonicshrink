// The homepage is a different view of the studio catalog. The existing
// router, search results, uploader, job drawer and assistant retain ownership.
const svg=(name)=>`<svg aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><use href="#ico-${name}"/></svg>`;
const path=d=>`<svg aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const star=path('m12 3 2.9 5.9 6.5 1-4.7 4.5 1.1 6.4-5.8-3-5.8 3 1.1-6.4-4.7-4.5 6.5-1z');
const arrow=path('M5 12h14m-6-6 6 6-6 6');
const jobs=path('M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l3 2');
const grid=path('M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z');
const plus=path('M12 4v16M4 12h16');
const nav=(key,icon,label)=>`<button type="button" data-do="${key}">${icon}<span class="launch-label">${label}</span></button>`;
const $=id=>document.getElementById(id);

export function mountHome(){
    const body=document.body;
    const studios=window.ssCatalog.studios.slice(0,5);
    const rail=document.createElement('aside');
    rail.className='launch-rail';
    rail.innerHTML=`<nav aria-label="Workspace">
        ${nav('home',svg('home'),'Home')}${nav('jobs',jobs,'My jobs')}${nav('saved',star,'Favorites')}
        <h3>Studios</h3>
        ${studios.map(([k,label])=>nav(k,svg(k==='photo'?'spark':k),label)).join('')}
        <h3>Shortcuts</h3>
        ${nav('cutter',svg('cutter'),'MP3 Cutter')}${nav('gif',svg('gif'),'Video to GIF')}
        </nav><section>${nav('help',svg('help'),'Help center')}${nav('more',svg('more'),'More tools')}</section>`;
    const dock=document.createElement('nav');
    dock.className='launch-dock';
    dock.setAttribute('aria-label','Home navigation');
    dock.innerHTML=nav('home',svg('home'),'Home')+nav('studios',grid,'Studios')+nav('upload',plus,'Add file')+
        nav('saved',star,'Favorites')+nav('jobs',jobs,'My jobs');
    const search=document.createElement('div');
    search.id='launch-search';
    search.append(document.querySelector('.search13'));
    document.querySelector('.nav-actions').before(search);
    const hint=document.createElement('kbd');
    hint.textContent=navigator.platform.includes('Mac')?'⌘ K':'Ctrl K';
    search.querySelector('label').append(hint);
    document.addEventListener('keydown',e=>{
        if(body.dataset.route==='home'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
            e.preventDefault();search.querySelector('input').focus();
        }
    });
    document.addEventListener('pointerdown',e=>{
        if(!search.contains(e.target))search.querySelector('.search13>div').hidden=true;
    });
    const input=search.querySelector('input');
    input.addEventListener('focus',()=>{if(input.value)input.dispatchEvent(new Event('input'));});
    const drop=$('dropZone');
    const heroTitle=drop.querySelector('h1');
    const accent=document.createElement('span');
    accent.append(heroTitle.lastChild);
    heroTitle.append(accent);
    const hintDrop=document.createElement('small');
    hintDrop.className='launch-hint';
    hintDrop.textContent='or drop files here';
    drop.append(hintDrop);
    const area=document.createElement('section');
    area.id='launchpad';
    drop.before(area);
    const heading=document.createElement('div');
    heading.className='launch-heading';
    heading.innerHTML=`<h2>Studios</h2><button type="button" data-do="all">All tools ${arrow}</button>`;
    const cards=$('idleOverview');
    const names=['audio','video','image','pdf','ai'];
    for(const [i,card] of [...cards.children].slice(0,5).entries()){
        const img=new Image();
        img.src='/home-art/'+names[i]+'.webp';
        img.alt='';img.width=240;img.height=200;
        if(i===4)card.querySelector('p').textContent='Styles, speech & more';
        card.append(img);
        card.insertAdjacentHTML('beforeend',arrow);
    }
    const tools=document.createElement('section');
    tools.id='launch-tools';
    tools.innerHTML=`<div class="launch-heading"><h2>Quick tools</h2>
      <div class="launch-tabs" role="group" aria-label="Filter tools"></div></div>
      <div class="launch-list"></div>`;
    const shortcuts=document.createElement('nav');
    shortcuts.className='launch-mobile-shortcuts';
    shortcuts.setAttribute('aria-label','Shortcuts');
    shortcuts.innerHTML=nav('cutter',svg('cutter'),'MP3 Cutter')+nav('gif',svg('gif'),'Video to GIF');
    area.append(drop,heading,cards,shortcuts,tools);
    body.append(rail,dock);
    const tabs=tools.querySelector('.launch-tabs');
    const list=tools.querySelector('.launch-list');
    const catalog=window.ssCatalog.tools;
    const items=[
        ['cutter','MP3 Cutter','cutter','Audio'],['gif','Video to GIF','gif','Video'],
        ['background','Remove Background','cutout','Image'],['ocr','Smart OCR','text','PDF'],
        ['audio','Compress audio','audio','Audio'],['video','Compress video','video','Video'],
        ['resize','Resize image','resize','Image'],['pdf-compress','Compress PDF','pdf','PDF'],
        ['record','Voice recorder','record','Audio'],['merge','Merge audio','merge','Audio'],
        ['noise','Noise reduction','noise','Audio'],['split','Split audio','split','Audio'],
        ['extract','Video to MP3','extract','Video'],['mergevideo','Merge video','videomerge','Video'],
        ['compress','Compress image','compress','Image'],['product14','Product Studio','product','Image'],
        ['upscale','AI Upscaler','upscale','Image'],['filters','Photo filters','filters','Image'],
        ['pdf-lock','Lock PDF','pdf','PDF'],['pdf-merge','Merge PDF','pdf','PDF']
    ];
    const saved=new Set();
    const storeKey='ss_favorite_tools';
    try{for(const k of JSON.parse(localStorage.getItem(storeKey)||'[]'))saved.add(k);}catch{}
    let active='All',expanded=false;
    const filters=['All','Audio','Video','Image','PDF','Favorites'];
    for(const value of filters){
        const button=document.createElement('button');
        button.type='button';button.textContent=value;button.dataset.filter=value;
        button.onclick=()=>select(value);tabs.append(button);
    }
    const show=document.createElement('button');
    show.type='button';show.className='launch-expand';
    tools.append(show);
    show.onclick=()=>{expanded=!expanded;render();if(!expanded)scroll(tools);};
    function render(){
        for(const b of tabs.children)b.setAttribute('aria-pressed',String(active===b.dataset.filter));
        const matches=items.filter(([id,,,category])=>{
            if(active==='All')return expanded||!['cutter','gif'].includes(id);
            return active===category||active==='Favorites'&&saved.has(id);
        });
        list.replaceChildren();
        for(const [id,label,icon,cat] of matches.slice(0,expanded?items.length:8)){
            const row=document.createElement('div');
            row.className='launch-item';row.dataset.cat=cat;
            row.innerHTML=`<button type="button" data-tool="${id}">${svg(icon)}<span class="launch-label"></span></button>
                <button type="button" class="launch-save" aria-label="Favorite ${label}" aria-pressed="${saved.has(id)}">${star}</button>`;
            row.querySelector('span').textContent=window.ssTranslate?.(label)||label;
            row.lastElementChild.onclick=e=>{
                if(saved.has(id))saved.delete(id);else saved.add(id);
                try{localStorage.setItem(storeKey,JSON.stringify([...saved]));}catch{}
                e.currentTarget.setAttribute('aria-pressed',String(saved.has(id)));
                if(active==='Favorites')render();
            };
            list.append(row);
        }
        if(!matches.length)list.innerHTML='<p>Tap the star on a tool to save it here.</p>';
        show.hidden=matches.length<=8;
        show.textContent=expanded?'Show less':'Show all quick tools';
        show.setAttribute('aria-expanded',String(expanded));
    }
    function select(value,all=false){
        active=value;expanded=all;render();
    }
    function scroll(el){
        el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    }
    function launch(e){
        const btn=e.target.closest('[data-do],[data-tool]');
        if(!btn)return;
        const k=btn.dataset.do||btn.dataset.tool;
        if(k==='home'){select('All');return window.scrollTo(0,0);}
        if(k==='help')return scroll($('faqSection'));
        if(k==='studios')return scroll(heading);
        if(k==='jobs')return document.querySelector('.ss-jobs').click();
        if(k==='upload')return $('universalFileInput').click();
        if(k==='saved'||k==='all'){
            select(k==='saved'?'Favorites':'All',true);
            tabs.scrollLeft=k==='saved'?tabs.scrollWidth:0;
            return scroll(tools);
        }
        if(k==='pdf'||k==='ocr'||k.startsWith('pdf-')){
            location.href='/pdf-studio.html'+(k==='pdf'?'':'?tool='+k.replace('pdf-',''));
        }else if(btn.dataset.do&&['audio','video','photo','image','more'].includes(k)){
            window.ssShowDirectory(k);
        }else if(catalog[k])window.ssFindTools.openTool(k);
    }
    for(const el of [area,rail,dock])el.addEventListener('click',launch);
    window.addEventListener('studio-language',render);
    render();
    body.classList.add('workstation');
}
