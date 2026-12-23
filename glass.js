// Presentation adapters for the existing editors. The underlying controls
// remain the source of truth for validation, engine selection and exports.
const $=id=>document.getElementById(id);
const q=(selector,root=document)=>root.querySelector(selector);
function make(tag,cls,text){
    const el=document.createElement(tag);
    el.className=cls;
    if(text)el.textContent=text;
    return el;
}
function button(text,run){
    const b=make('button','',text);
    b.type='button';
    b.onclick=run;
    return b;
}

const paths={
    audio:'M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4',
    video:'M5 6h9q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V8q0-2 2-2Zm11 4 5-3v10l-5-3',
    image:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM4 18l8-8 8 8M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    pdf:'M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8M8 16h5',
    photo:'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z',
    product14:'M12 2l9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10',
    background:'M7 7h10v10H7ZM5 2v5M2 5h5m12 12v5m-2-3h5',
    ocr:'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M7 12h10',
    lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V8a5 5 0 0 1 10 0v2M12 15v2',
    unlock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 0 1 9-3M12 15v2',
    repair:'M14 4a6 6 0 0 0-3 7L3 18a2 2 0 0 0 3 3l7-8a6 6 0 0 0 8-7l-4 4-3-3 4-4q-2-1-4 1Z',
    upload:'M10 4H5Q3 4 3 6v13q0 2 2 2h14q2 0 2-2v-7M4 19l9-9 8 8M18 2v6m-3-3h6M9 9a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    erase:'M3 13 13 3l8 8-10 10H9l-6-6ZM8 9l8 7M10 21h11',
    restore:'M4 4v7h7M4 11a8 8 0 1 1 2 7',
    record:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4'
};
function icon(key){
    const tile=make('span','glass-icon');
    tile.dataset.icon=key;
    tile.setAttribute('aria-hidden','true');
    tile.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[key]||paths.pdf)+'"/></svg>';
    return tile;
}
function home(){
    if($('ssSeoHead'))$('ssSeoGuide').before($('ssSeoHead'));
    const grid=$('idleOverview');
    const studios=window.ssCatalog.studios;
    studios.forEach(([id,title,desc],i)=>{
        let card=grid.children[i];
        if(!card){
            card=make('a','bento-card');
            card.href=id==='ocr'?'/pdf-studio.html#ocr':id==='background'?'/remove-background.html':'/?action=product14';
            card.append(make('div','bento-icon'),make('h3','',title),make('p',''));
            grid.append(card);
        }
        card.dataset.studio=id;
        q('.bento-icon',card).replaceWith(icon(id));
        q('p',card).textContent=desc;
    });
    const directory=$('studioDirectory');
    q('.directory-back',directory).textContent='‹ Back';
    const more=$('extra-tools');
    for(const tool of more.querySelectorAll('.premium-tool')){
        const mark=q('.tool-mark',tool);
        if(!mark)continue;
        mark.classList.add('glass-icon');
        mark.dataset.icon=tool.dataset.panel==='image'?'image':tool.dataset.panel==='video'?'video':'audio';
    }
    const cutout=q('[data-mode=background]',more);
    // Keep the editor's launch target for existing deep links.
    cutout.hidden=true;
    const compress=make('a','premium-tool');
    compress.href='/pdf-studio.html#compress';
    compress.append(icon('pdf'),make('span','','Compress PDF'));
    cutout.after(compress);
    const shortcuts=make('nav','studio-shortcuts');
    shortcuts.setAttribute('aria-label','Quick launches');
    for(const [slug,label] of [['mp3-cutter','MP3 Cutter'],['video-to-gif','Video to GIF']]){
        const link=make('a','',label);
        link.href='/'+slug+'.html';
        shortcuts.append(link);
    }
    q('h2',more).append(shortcuts);
    const reviews=q('.reviews-section');
    const links=q('.ss-seo-links');
    more.after($('faqSection'));
    if(reviews)$('faqSection').after(reviews);
    if(links)(reviews||$('faqSection')).after(links);
    document.querySelectorAll('#miniDropWave rect').forEach((bar,i)=>{
        bar.style.setProperty('--phase',(-i*.11)+'s');
    });

}

const desktopView=matchMedia('(min-width:1024px)');
function preparePhoto(){
    const studio=$('aiPhotoStudio');
    const left=q('.ai-photo-layout>div',studio);
    const gallery=make('section','glass-gallery');
    const categories=$('ssStyleCategories');
    categories.before(gallery);
    gallery.append(make('h3','','Style Presets'),categories,q('.style-search',studio),q('.ss-style-grid',studio),q('.style-empty',studio),$('ssStyleMore'),$('ssSelectedPreset'));
    const scenes=$('products14');
    const inspector=q('.generation13',studio);
    const mask=$('eraser14');
    const stage=$('aiPhotoPreview');
    stage.after(mask);
    inspector.querySelector('#aiEditPrompt').before(scenes);
    const canvasBar=make('div','canvas-tools');
    const dimensions=make('output','');
    const replace=button('Replace',()=>$('aiPhotoInput').click());
    const clear=button('Clear',()=>$('aiPhotoClearBtn').click());
    const settings=button('Settings',()=>{
        const control=$('aiEditPrompt');
        if(control.getClientRects().length)control.focus({preventScroll:true});
        inspector.scrollIntoView({block:'start',behavior:'instant'});
    });
    settings.className='jump-settings';
    canvasBar.append(dimensions,settings,replace,clear);
    left.prepend(canvasBar);
    function syncPhoto(){
        const img=q('img',stage);
        const ready=studio.classList.contains('has-photo');
        canvasBar.hidden=!ready;
        dimensions.textContent=img?.naturalWidth?img.naturalWidth+' × '+img.naturalHeight+' px':'Source photo';
        if(img&&!img.complete)img.onload||img.addEventListener('load',syncPhoto,{once:true});
    }
    new MutationObserver(syncPhoto).observe(studio,{attributes:true,attributeFilter:['class']});
    new MutationObserver(syncPhoto).observe(stage,{childList:true});
    syncPhoto();
    const actions=q('.ai-request-actions',studio);
    const dock=document.createComment('mobile generation actions');
    actions.before(dock);
    function placeActions(){
        if(desktopView.matches && !document.body.classList.contains('image-only') && studio.dataset.edit==='style' && studio.classList.contains('has-photo')){
            stage.after(actions);
        }else dock.after(actions);
    }
    new MutationObserver(placeActions).observe(studio,{attributes:true,attributeFilter:['class','data-edit']});
    new MutationObserver(placeActions).observe(document.body,{attributes:true,attributeFilter:['class']});
    function placeGallery(){
        placeActions();
        if(desktopView.matches)inspector.before(gallery);
        else left.append(gallery);
    }
    placeGallery();
    desktopView.addEventListener('change',placeGallery);
    const wallet=$('ssStyleCredit');
    const credits=make('details','style-balance');
    const summary=make('summary','');
    summary.setAttribute('aria-label','Style credits');
    credits.append(summary,wallet);
    q('.ai-studio-heading',studio).after(credits);
    function balance(){
        summary.textContent=(q('.ss-wallet-count',wallet)?.textContent||'—/5').replaceAll(' ','');
    }
    new MutationObserver(balance).observe(wallet,{childList:true,subtree:true});
    balance();
    q('label',scenes).textContent='Studio Scenes & Lighting';
    const heading=q('.ai-studio-heading',studio);
    const subtitle=make('p','tool-intro');
    credits.after(subtitle);
    function refresh(){
        const mode=studio.dataset.edit;
        credits.hidden=mode==='erase'||mode==='product';
        if(!credits.hidden)window.ssRefreshCloudUsage?.();
        studio.dataset.inspector=mode==='product'?'scene':mode==='erase'?'mask':'style';
        const title=mode==='product'?'Product Studio':mode==='erase'?'Magic Eraser':'AI Styles';
        if(!document.body.classList.contains('image-only'))heading.lastChild.textContent=title;
        const key=mode==='product'?'product14':mode==='erase'?'erase14':'photo';
        subtitle.textContent=window.ssCatalog.tools[key][1];
        const empty=q('.ai-empty-title',studio);
        if(empty)empty.textContent=mode==='product'?'Upload Product Photo':'Upload Photo';
        const mark=q('.ai-empty-icon',studio);
        if(mark)mark.replaceWith(icon('upload'));
    }
    new MutationObserver(refresh).observe(studio,{attributes:true,attributeFilter:['data-edit']});
    new MutationObserver(refresh).observe($('aiPhotoPreview'),{childList:true});
    refresh();
}

function prepareBackground(){
    const panel=$('panel-image'),controls=$('ssBgOptions'),mode=$('ssBgMode');
    const rail=q('.bgRail14',controls);
    const backdrop=make('section','backdrop-shelf');
    const title=make('h3','','Studio Backdrop');
    const selected=make('small','');
    title.append(selected);
    backdrop.append(title,rail);
    const left=make('div','cutout-left');
    const upload=q('.quick-filebox',panel);
    const preview=$('quickPhotoPreview');
    const picker=$('proPhoto');
    const photoIcon=icon('upload');
    const pickerName=q('strong',upload);
    let emptyName=pickerName.textContent;
    function compactPicker(){
        const ready=!!picker.files.length&&!preview.hidden;
        upload.classList.toggle('has-media',ready);
        if(ready){
            if(pickerName.textContent!=='Replace')emptyName=pickerName.textContent;
            pickerName.textContent='Replace';
        }else if(pickerName.textContent==='Replace')pickerName.textContent=emptyName;
    }
    picker.addEventListener('change',compactPicker);
    new MutationObserver(compactPicker).observe(preview,{attributes:true,attributeFilter:['hidden']});
    q('svg',upload)?.replaceWith(photoIcon);
    const quality=$('quickImageQuality');
    const presets=make('div','quality-shortcuts');
    presets.setAttribute('role','group');
    presets.setAttribute('aria-label','Image quality presets');
    function syncQuality(){
        for(const b of presets.children)b.setAttribute('aria-pressed',String(b.value===quality.value));
    }
    for(const [label,level] of [['Small',55],['Balanced',75],['Fine',92]]){
        const option=button(label,()=>{
            if(quality.disabled)return;
            quality.value=level;
            quality.dispatchEvent(new Event('input',{bubbles:true}));
        });
        option.value=level;
        option.append(make('small','',level+'%'));
        presets.append(option);
    }
    $('quickQualityLabel').closest('.quick-control-grid').after(presets);
    quality.addEventListener('input',syncQuality);
    syncQuality();
    const crop=$('ssResizeStage');
    const cropHome=document.createComment('Crop canvas');
    crop.before(cropHome);
    const placeholder=document.createComment('Image preview');
    preview.before(placeholder);
    const update=()=>{
        syncQuality();
        const active=!controls.hidden&&!panel.hidden;
        panel.classList.toggle('is-cutout',active);
        const upscale=!panel.hidden && $('proPhotoMode').value==='upscale';
        panel.classList.toggle('is-upscale',upscale);
        backdrop.hidden=!active;
        const imageEdit=desktopView.matches&&!panel.hidden&&!active&&!upscale;
        panel.classList.toggle('is-image-edit',imageEdit);
        if((active||upscale||imageEdit)&&!left.isConnected){
            upload.before(left);
            left.append(upload,preview,backdrop);
        }else if(!active&&!upscale&&!imageEdit&&left.isConnected){
            left.replaceWith(upload);
            placeholder.after(preview);
        }
        if(imageEdit && crop.parentNode!==left)preview.before(crop);
        else if(!imageEdit && crop.parentNode===left)cropHome.after(crop);
        emptyName=active?'Upload Photo to Cut Out':upscale?'Choose a photo to upscale':'Choose an image';
        pickerName.textContent=upload.classList.contains('has-media')?'Replace':emptyName;
    };
    desktopView.addEventListener('change',update);
    $('proPhotoMode').addEventListener('change',update);
    new MutationObserver(update).observe($('quickPageTitle'),{attributeFilter:['data-mode']});
    new MutationObserver(update).observe(controls,{attributes:true,attributeFilter:['hidden']});
    new MutationObserver(update).observe(panel,{attributes:true,attributeFilter:['hidden']});
    update();
    const cards=$('ssBgCards');
    cards.before(make('strong','precision-label','Precision Tool Mode'));
    ['Auto AI','Erase','Restore'].forEach((name,i)=>{
        cards.children[i].replaceChildren(icon(['photo','erase','restore'][i]),make('span','',name));
    });
    const extra=make('div','bg-extras');
    extra.append(...Array.from(cards.children).slice(3));
    controls.append(extra);
    extra.addEventListener('click',e=>cards.onclick(e));
    const first=button('Transparent',()=>choose('transparent'));
    const white=button('Pure White',()=>choose('solid','#ffffff'));
    first.prepend(make('span','checker'));
    white.prepend(make('span','white'));
    if('filter' in CanvasRenderingContext2D.prototype){
        mode.add(new Option('Blur','blur'));
        const blur=button('Blur',()=>choose('blur'));
        blur.prepend(make('span','blur-sample'));
        rail.prepend(blur);
    }
    rail.prepend(first,white);
    function choose(value,color){
        if(!$('proCancel').disabled)return;
        if(color)$('ssBgColor').value=color;
        mode.value=value;
        mode.dispatchEvent(new Event('change',{bubbles:true}));
        if(window.ssBgCut)q('[data-bgcard="5"]').click();
    }
    function sync(){
        const choice=mode.value==='solid'&&$('ssBgColor').value==='#ffffff'?'Pure White':mode.selectedOptions[0].text;
        selected.textContent=choice;
        for(const item of backdrop.querySelectorAll('.bgRail14 button'))item.setAttribute('aria-pressed',String(item.textContent===choice));
    }
    controls.addEventListener('change',sync);
    controls.addEventListener('click',sync);
    mode.addEventListener('change',sync);
    sync();
    const more=make('details','more-backdrops');
    more.append(make('summary','','More backdrops'));
    const extraRail=make('div','bgRail14');
    const keep=['Transparent','Pure White','Blur','Aurora','Peach','Sky'];
    for(const item of [...rail.children])if(!keep.includes(item.textContent))extraRail.append(item);
    more.append(extraRail);
    backdrop.append(more);

    // Keep both original image elements, including their zoom handlers and metadata.
    const compare=make('div','compare-cutout');
    const handle=make('input','');
    handle.type='range';
    handle.setAttribute('aria-label','Before and after');
    handle.oninput=()=>preview.style.setProperty('--split',handle.value+'%');
    compare.append(handle);
    preview.append(compare);
    const view=button('⤢  Compare & zoom',()=>inspectPair($('quickOriginalImg'),$('quickResultImg')));
    view.className='inspect-pair';
    preview.append(view);
    const stage=$('aiCompareStage');
    const inspect=button('⤢  Compare & zoom',()=>inspectPair(q('#aiWipeLayer img',stage),q('img',stage)));
    inspect.className='inspect-pair';
    stage.after(inspect);
    $('quickScaleLabel').after(make('small','scale-info','2× and 4× · Choose the on-device option below for private export.'));
    function compareResult(){
        const ready=!$('quickResultFigure').hidden && !!$('quickOriginalImg').getAttribute('src');
        compare.hidden=!ready;
        preview.classList.toggle('comparing',ready);
        if(ready){
            handle.value='50';
            handle.oninput();
        }
    }
    new MutationObserver(compareResult).observe($('quickResultFigure'),{attributes:true,attributeFilter:['hidden']});
    compareResult();

}

// Work with the existing object URLs. Neither image needs another upload.
function inspectPair(before,after){
    if(!before?.src||!after?.src)return;
    const sheet=make('dialog','pair-view');
    sheet.setAttribute('aria-label','Compare images');
    const close=button('Close',()=>sheet.close());
    const stage=make('div','pair-stage');
    const original=before.cloneNode(),result=after.cloneNode();
    for(const img of [original,result])img.removeAttribute('id');
    stage.append(original,result);
    function control(label,key,min,max,start){
        const field=make('label','',label);
        const slider=make('input','');
        slider.type='range';slider.min=min;slider.max=max;slider.value=start;
        slider.oninput=()=>{
            stage.style.setProperty(key,slider.value+'%');
            if(key==='--magnify')stage.style.setProperty('--ratio',100/slider.value);
        };
        slider.oninput();
        field.append(slider);
        return field;
    }
    const bar=make('div','pair-controls');
    bar.append(control('Before / After','--cut',0,100,50),control('Zoom','--magnify',100,400,100),close);
    if(stage.requestFullscreen)bar.append(button('Full screen',async()=>{
        try{if(document.fullscreenElement===stage)await document.exitFullscreen();
            else await stage.requestFullscreen();}
        catch{/* The modal already fits the viewport. */}
    }));
    stage.tabIndex=0;
    stage.setAttribute('aria-label','Use left and right arrows to compare and plus or minus to zoom');
    const [split,zoom]=bar.querySelectorAll('input');
    stage.onkeydown=e=>{
        const changes={ArrowLeft:[split,-5],ArrowRight:[split,5],'+':[zoom,25],'-':[zoom,-25]};
        if(!Object.hasOwn(changes,e.key))return;
        e.preventDefault();
        const [control,amount]=changes[e.key];
        control.value=Number(control.value)+amount;
        control.oninput();
    };
    let x=0,y=0,anchor;
    const pan=button('Pan',()=>{
        const on=pan.getAttribute('aria-pressed')!=='true';
        pan.setAttribute('aria-pressed',String(on));
        stage.classList.toggle('panning',on);
    });
    pan.setAttribute('aria-pressed','false');
    function position(){
        const ratio=+zoom.value/100,limit=(ratio-1)*50;
        x=Math.max(-limit,Math.min(limit,x));
        y=Math.max(-limit,Math.min(limit,y));
        for(const img of [original,result]){
            img.style.left=50+x+'%';img.style.top=50+y+'%';
        }
        result.style.clipPath='inset(0 0 0 '+(50+(+split.value-50-x)/ratio)+'%)';
        pan.disabled=ratio===1;
        if(pan.disabled&&stage.classList.contains('panning')){
            stage.classList.remove('panning');pan.setAttribute('aria-pressed','false');
        }
    }
    for(const field of [zoom,split]){
        const sync=field.oninput;
        field.oninput=()=>{sync();position()};
    }
    bar.insertBefore(pan,close);
    bar.insertBefore(button('Fit',()=>{zoom.value=100;split.value=50;zoom.oninput();split.oninput()}),close);
    position();
    stage.onpointerdown=e=>{
        if(!e.isPrimary)return;
        e.preventDefault();
        anchor={x,y,left:e.clientX,top:e.clientY};
        stage.setPointerCapture(e.pointerId);move(e);
    };
    stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId))move(e);};
    function move(e){
        const rect=stage.getBoundingClientRect();
        if(stage.classList.contains('panning')){
            x=anchor.x+100*(e.clientX-anchor.left)/rect.width;
            y=anchor.y+100*(e.clientY-anchor.top)/rect.height;
            position();return;
        }
        split.value=100*(e.clientX-rect.left)/rect.width;split.oninput();
    }
    sheet.append(stage,bar);
    document.body.append(sheet);
    sheet.onclose=()=>sheet.remove();
    sheet.showModal();
}

function prepareMedia(){
    const box=$('routeUpload');
    const hero=$('dropZone');
    if(window.IntersectionObserver){
        new IntersectionObserver(([entry])=>hero.classList.toggle('offscreen',!entry.isIntersecting)).observe(hero);
    }
    box.addEventListener('dragover',event=>{
        event.preventDefault();
        box.classList.add('dragover');
    });
    box.addEventListener('dragleave',()=>box.classList.remove('dragover'));
    box.addEventListener('drop',event=>{
        event.preventDefault();
        box.classList.remove('dragover');
        const audio=['audio','cutter','quickaudio'].includes(document.body.dataset.route);
        const picker=$(audio?'audioOnlyInput':'videoOnlyInput');
        if(picker.disabled||!event.dataTransfer.files.length)return;
        picker.files=event.dataTransfer.files;
        picker.dispatchEvent(new Event('change',{bubbles:true}));
    });
    const subtitle=make('p','tool-intro');
    $('studioHeading').after(subtitle);
    const row=$('progressWrap');
    const grid=$('workspaceGrid');
    const syncActionBar=()=>{
        const body=document.body;
        const ready=!desktopView.matches && ['audio','video'].includes(body.dataset.route) && box.classList.contains('hidden')
            && !body.matches('.ss-processing,.ss-lab-mode') && !grid.matches('.complete13,.hidden');
        body.classList.toggle('media-actions',ready);
    };
    const actions=new MutationObserver(syncActionBar);
    for(const el of [box,grid,document.body])actions.observe(el,{attributeFilter:['class','data-route']});
    desktopView.addEventListener('change',syncActionBar);
    syncActionBar();
    const anchor=document.createComment('Media progress');
    row.before(anchor);
    const setup=make('section','media-setup');
    box.after(setup);
    function sync(){
        const kind=box.dataset.kind;
        subtitle.textContent=window.ssCatalog.tools[kind]?.[1]||'';
        const video=['video','gif','extract'].includes(kind);
        const choice=$(video?'ssCloudVideoChoice':'ssCloudAudioChoice');
        const panel=$(video?'videoControlsPanel':'audioControlsPanel');
        for(const old of setup.querySelectorAll('.ss-hybrid')){
            if(old!==choice||box.classList.contains('hidden'))$(old.id.includes('Video')?'videoControlsPanel':'audioControlsPanel').prepend(old);
        }
        setup.hidden=box.classList.contains('hidden')||!['audio','video','cutter','gif','extract'].includes(kind);
        row.classList.toggle('meter-sample',!setup.hidden);
        if(setup.hidden){
            if(anchor.nextSibling!==row)anchor.after(row);
            return;
        }
        if(box.nextSibling!==row)box.after(row);
        setup.replaceChildren(choice);
        // Reflect real encoder controls before upload. Keep a single value per setting.
        function mirror(id,title){
            const select=$(id),tabs=make('div','glass-segments');
            function mark(){
                [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(select.selectedIndex===i)));
            }
            for(const option of select.options){
                const b=button(option.textContent.split(' (')[0],()=>{
                    select.value=option.value;
                    select.dispatchEvent(new Event('change',{bubbles:true}));
                    mark();
                });
                b.disabled=option.disabled;
                tabs.append(b);
            }
            mark();
            setup.append(make('strong','',title),tabs);
        }
        if(kind==='gif'){
            mirror('gifWidthSelect','GIF width');
            mirror('gifFpsSelect','Frame rate');
            return;
        }
        if(kind==='extract'){
            mirror('extractKbpsSelect','MP3 bitrate');
            return;
        }
        if(kind==='cutter'){
            const tabs=make('div','glass-segments');
            for(const [id,label] of [['fadeToggle','Fade'],['normalizeToggle','Normalize']]){
                const field=$(id);
                const toggle=button(label,()=>{
                    field.click();
                    toggle.setAttribute('aria-pressed',String(field.checked));
                });
                toggle.setAttribute('aria-pressed',String(field.checked));
                tabs.append(toggle);
            }
            setup.append(make('strong','','Clip finishing'),tabs,make('small','','Select a track, then drag the trim handles to preview your cut.'));
            return;
        }
        if(!['video','audio'].includes(kind))return;
        const presets=Array.from(panel.querySelectorAll(video?'[data-vpreset]':'[data-kbps]'));
        const options=video?['lite','social','hd']:['48','96','128'];
        const list=make('div','glass-segments');
        const buttons=options.map(key=>presets.find(b=>(video?b.dataset.vpreset:b.dataset.kbps)===key));
        if(buttons.some(b=>!b))return;
        const mark=()=>[...list.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(buttons[i].classList.contains('active'))));
        list.classList.add('quality-menu');
        buttons.forEach((preset,i)=>{
            const tab=button(['Compact','Balanced','Studio HQ'][i],()=>{preset.click();mark()});
            tab.append(make('small','preset-detail',q('.preset-val',preset)?.textContent));
            tab.append(make('span','quality-note',['Smaller files for messages','Everyday sharing','Keep more detail'][i]));
            list.append(tab);
        });
        mark();
        setup.append(make('strong','','Quality Preset'),list);
    }
    new MutationObserver(sync).observe(box,{attributes:true,attributeFilter:['class','data-kind']});
    sync();
}

// Buttons proxy native values and dispatch the same events as a user selection.
// Observe dynamic PDF fields and option availability without replacing form state.
function segments(){
    const mounted=new WeakMap();
    function render(select){
        if(!select.isConnected||select.multiple||['proPhotoMode','scene14','batch-tool','batch-format','batch-language','batch-height','assist-task','ssBgModel'].includes(select.id))return;
        let group=mounted.get(select);
        if(!group){
            group=make('span','glass-segments');
            group.setAttribute('role','group');
            const label=select.getAttribute('aria-label')||select.labels?.[0]?.firstChild?.textContent||select.id;
            if(label)group.setAttribute('aria-label',label.trim());
            select.classList.add('glass-source');
            select.after(group);
            mounted.set(select,group);
            select.addEventListener('change',()=>render(select));
            new MutationObserver(()=>render(select)).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden','selected']});
        }
        const options=[...select.options].filter(o=>!o.hidden&&(select.id!=='ssBgMode'||o.index<3));
        group.hidden=select.hidden||!options.length;
        if(group.hidden)return;
        if(group.children.length!==options.length){
            group.replaceChildren(...options.map(()=>button('',null)));
        }
        options.forEach((option,i)=>{
            const item=group.children[i];
            const label=select.id==='aiEditSize' ? option.value+' px' : option.text.split(' · ')[0];
            if(select.id==='aiEditSize')item.title=option.text;
            if(item.dataset.label!==label){
                item.dataset.label=label;
                item.textContent=label;
            }
            item.disabled=select.disabled||option.disabled;
            item.setAttribute('aria-pressed',String(option.selected));
            item.onclick=e=>{
                e.preventDefault();
                if(select.disabled||option.disabled||option.selected)return;
                select.selectedIndex=option.index;
                for(const name of ['input','change'])select.dispatchEvent(new Event(name,{bubbles:true}));
                render(select);
            };
        });
    }
    document.querySelectorAll('select').forEach(render);
    const scan=new MutationObserver(entries=>{
        for(const entry of entries)for(const node of entry.addedNodes){
            if(node.nodeType!==1)continue;
            if(node.matches('select'))render(node);
            node.querySelectorAll('select').forEach(render);
        }
    });
    scan.observe(document.body,{childList:true,subtree:true});
    // Some existing presets assign .value without firing a change event.
    const refresh=()=>document.querySelectorAll('select.glass-source').forEach(s=>{
        if(s.parentElement.offsetWidth)render(s);
    });
    let frame;
    document.addEventListener('click',e=>{
        if(frame||e.target.closest('.glass-segments,.language-wrap,.shrinky-sheet,.shrinky-pill'))return;
        frame=requestAnimationFrame(()=>{frame=0;refresh()});
    });
}

function pdf(){
    const home=q('.pdf-home-pill');
    home.textContent='‹ Back';
    q('.hero').prepend(home);
    q('.hero p').textContent='Organize, edit and protect your documents';
    q('#workspace>button').after($('clear'));
    const tools=$('tools');
    const filters=make('div','document-filters');
    const categories={
        'Popular':['merge','split','compress','ocr'],
        'Organize':['organize','rotate','remove','blank','reverse','odd','batch','number'],
        'Convert':['imgpdf','pdfimg','text','docx'],
        'Protect & repair':['lock','unlock','watermark','repair']
    };
    const sections=[];
    const search=make('input','pdf-query');
    search.type='search';search.placeholder='Find a PDF tool';
    search.setAttribute('aria-label',search.placeholder);
    const empty=make('p','pdf-no-results','No matching tools. Try a different search or category.');
    empty.hidden=true;
    let category='All';
    function filter(){
        const term=search.value.trim().toLowerCase();
        let matches=0;
        for(const {title,tiles,label} of sections){
            let count=0;
            for(const tile of tiles){
                tile.hidden=(category!=='All'&&label!==category)||!tile.textContent.toLowerCase().includes(term);
                if(!tile.hidden)count++;
            }
            title.hidden=!count;matches+=count;
        }
        empty.hidden=matches!==0;
    }
    for(const [label,keys] of Object.entries(categories)){
        const title=make('h3','pdf-group',label);
        tools.append(title);
        const tiles=keys.map(key=>tools.querySelector('[data-tool="'+key+'"]')).filter(Boolean);
        for(const tile of tiles){
            tile.dataset.family=label.split(' ')[0].toLowerCase();
            tools.append(tile);
        }
        sections.push({label,title,tiles});
    }
    for(const label of ['All',...Object.keys(categories)]){
        const tab=button(label,()=>{
            for(const sibling of filters.querySelectorAll('button'))sibling.setAttribute('aria-pressed',String(sibling===tab));
            category=label;filter();
        });
        tab.setAttribute('aria-pressed',String(label==='All'));
        filters.append(tab);
    }
    search.oninput=filter;
    filters.prepend(search);
    tools.before(filters,empty);
    const documentPanel=make('div','document-source');
    const controls=make('div','document-options');
    const workspace=$('workspace');
    const original=[...workspace.children].slice([...workspace.children].indexOf($('drop')));
    const place=()=>{
        if(desktopView.matches){
            workspace.append(documentPanel,controls);
            for(const item of original){
                const source=['drop','files','fileSummary','pagePicker','preview'].includes(item.id);
                (source?documentPanel:controls).append(item);
            }
        }else if(documentPanel.isConnected){
            workspace.append(...original);
            documentPanel.remove();
            controls.remove();
        }
    };
    place();
    desktopView.addEventListener('change',place);
    const descriptions={lock:'Protect a document with a password',unlock:'Remove known password protection',repair:'Fix damaged PDF structure',ocr:'Extract Bengali, Hindi & English text'};
    for(const b of document.querySelectorAll('.tool-grid [data-tool]')){
        const id=b.dataset.tool;
        const tile=icon(paths[id]?id:'pdf');
        if(!paths[id])tile.replaceChildren(q('svg',b));
        q('.ico',b).replaceWith(tile);
        const copy=make('span','tool-copy');
        copy.append(b.lastElementChild,make('small','',descriptions[id]||window.ssPDFTools[id][1]));
        b.append(copy);
    }
    const update=()=>{
        const k=document.body.dataset.pdfTool||location.hash.slice(1);
        const id=paths[k]?k:'pdf';
        q('#drop svg')?.remove();
        q('#drop .glass-icon')?.remove();
        $('drop').prepend(icon(id));
    };
    new MutationObserver(update).observe($('tool-title'),{childList:true});
    update();
}

function footer(openChat){
    const foot=q('footer');
    const faq=q('.help-faq');
    const brand=make('div','glass-footer-brand');
    const homeLink=make('a','brand');
    homeLink.href='/';
    homeLink.innerHTML='<span class="brand-logo"><img src="/brand.svg" width="30" height="30" alt=""></span>SonicShrink<b>PRO</b>';
    brand.append(homeLink,make('span','','Compress · Create · Transform'));
    q('.footer-brand',foot)?.remove();
    if(document.documentElement.classList.contains('pdf-page'))foot.firstElementChild?.remove();
    const note=make('p','','Batch files auto-delete in 15 mins · Offline help with Shrinky · © 2026 SonicShrink');
    const ask=button('Ask Shrinky AI',openChat);
    ask.className='footer-chat';
    foot.prepend(brand,note);
    (q('.footer-links',foot)||foot).append(ask);
    if(faq&&$('help-faq')&&!$('ssSeoHead')){
        $('help-faq').classList.add('help-faq');
        $('help-faq').append(...faq.querySelectorAll('strong,p'));
        faq.remove();
    }else if(faq)foot.before(faq);
}

export function mountGlass(pill,openChat){
    const isPDF=document.documentElement.classList.contains('pdf-page');
    function chrome(){
        const dark=document.documentElement.dataset.theme==='dark';
        q('meta[name=theme-color]').content=dark?'#0d1326':'#f6f8ff';
        document.documentElement.style.colorScheme=dark?'dark':'light';
    }
    new MutationObserver(chrome).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    chrome();
    if(isPDF)pdf();
    else{
        home();
        preparePhoto();
        prepareBackground();
        prepareMedia();
    }
    footer(openChat);
    const route=()=>{
        if(isPDF){
            const focused=document.body.classList.contains('pdf-focus');
            if(focused)$('clear').after(pill);
            else q('.pdf-page .hero').append(pill);
            return;
        }
        const r=document.body.dataset.route;
        let parent=q('.premium-heading');
        if(r?.startsWith('directory-'))parent=$('studioDirectory');
        else if(r==='photo')parent=q('#aiPhotoStudio .card-header');
        else if(r==='tool')parent=q('.quick-page-head');
        else if(r!=='home')parent=q('#workspaceGrid .card-header');
        if(parent&&pill.parentNode!==parent)parent.append(pill);
    };
    new MutationObserver(route).observe(document.body,{attributes:true,attributeFilter:['data-route','class']});
    route();
    segments();
}

// The build uses this same route table for canonical and alternate URLs.
export function syncMetadata(){
    const routes=window.ssCatalog.routes;
    if(!routes)return;
    const base='https://weartrendora.com/';
    const drawer=q('.ss-drawer');
    const data=[...document.querySelectorAll('script[type="application/ld+json"]')].map(el=>[el,JSON.parse(el.textContent)]);
    const crumb=make('script','');
    crumb.type='application/ld+json';
    document.head.append(crumb);
    const routeTitle=make('h1','accessible-route-title');
    routeTitle.hidden=true;
    q('main').prepend(routeTitle);
    let last;
    function update(){
        const pdf=document.documentElement.classList.contains('pdf-page');
        const batch=drawer.open&&drawer.classList.contains('focused')&&drawer.dataset.operation;
        const slug=batch?'?action=batch-'+batch:pdf&&document.body.classList.contains('pdf-focus')?
            'pdf-studio.html?tool='+document.body.dataset.pdfTool:
            location.pathname.slice(1)+location.search.replace(/[?&]lang=[^&]+/,'').replace(/^&/,'?');
        const editor=new URLSearchParams(location.search).get('editor');
        const target=Object.hasOwn(window.ssCatalog.studioRoutes,editor)?window.ssCatalog.studioRoutes[editor]:'?action='+editor;
        const key=Object.hasOwn(routes,slug)?slug:pdf?'pdf-studio.html':Object.hasOwn(routes,target)?target:'';
        if(last===key)return;
        last=key;
        const [title,description]=routes[key];
        const url=base+window.ssCatalog.canonicalPaths[key];
        document.title=title;
        routeTitle.hidden=!key.startsWith('?action=')||!!batch;
        routeTitle.textContent=title.split(' | ')[0];
        q('link[rel=canonical]').href=url;
        for(const el of document.querySelectorAll('link[hreflang]')){
            el.href=url+(el.hreflang==='x-default'?'':'?lang='+el.hreflang);
        }
        for(const [selector,value] of [
            ['meta[property="og:title"],meta[name="twitter:title"]',title],
            ['meta[name=description],meta[property="og:description"],meta[name="twitter:description"]',description],
            ['meta[property="og:url"],meta[name="twitter:url"]',url]
        ])document.querySelectorAll(selector).forEach(el=>el.content=value);
        let breadcrumb=false;
        const trail={'@type':'BreadcrumbList',itemListElement:[
            {'@type':'ListItem',position:1,name:'SonicShrink',item:base},
            {'@type':'ListItem',position:2,name:title.split(' | ')[0],item:url}
        ]};
        for(const [el,template] of data){
            const schema=JSON.parse(JSON.stringify(template));
            for(const part of schema['@graph']||[schema]){
                if(part['@type']==='BreadcrumbList'){Object.assign(part,trail);breadcrumb=true}
                if(/Application|WebPage/.test(String(part['@type'])))Object.assign(part,{name:title,description,url});
                if(part['@type']==='WebPage')part['@id']=url+'#webpage';
            }
            el.textContent=JSON.stringify(schema);
        }
        if(!breadcrumb&&key){
            crumb.textContent=JSON.stringify({'@context':'https://schema.org',...trail});
            document.head.append(crumb);
        }else crumb.remove();
    }
    const observer=new MutationObserver(update);
    observer.observe(document.body,{attributes:true,attributeFilter:['data-route','data-pdf-tool','class']});
    observer.observe(drawer,{attributes:true,attributeFilter:['open','class','data-operation']});
    window.addEventListener('popstate',update);
    window.addEventListener('hashchange',update);
    update();
}
