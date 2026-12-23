import {api, request, submit, chunkThreshold} from './studio-transfer.js';

import {openAssistant,providers} from './creative.js';

export const groups=window.ssCatalog.batches;

const descriptions = {
    jpg:'Reduce a photo to a size limit', passport:'Crop an ID portrait', signature:'Prepare a signature for forms',
    scan:'Improve document contrast', voice:'Reduce background noise', podcast:'Balance voices for listening',
    boost:'Increase playback volume', bass:'Bring out lower frequencies', silence:'Trim quiet sections',
    target:'Fit a video into a file limit', mute:'Save a silent video', square:'Frame a 1:1 clip',
    portrait:'Frame a vertical clip', rotate:'Turn the picture clockwise', thumbnail:'Save a frame as an image',
    enhance:'Balance light and contrast',denoise:'Reduce image noise',sharpen:'Define edges',
    normalize:'Balance loudness',pitch:'Raise pitch',ringtone:'Short clip with fades',
    hevc:'Space-efficient MP4',captions:'Add an SRT track to MP4',
    srt:'Create timed captions', txt:'Turn speech into text', cutout:'Remove backgrounds in bulk'
};

const el = id => document.getElementById('batch-'+id);
function node(tag, text, cls) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (cls) item.className = cls;
    return item;
}
function button(text, handler, cls) {
    const item = node('button', text, cls);
    item.type = 'button';
    item.onclick = handler;
    return item;
}
const jobsButton = document.querySelector('.ss-jobs');
const drawer = node('dialog', '', 'ss-drawer');
drawer.setAttribute('aria-labelledby','batch-heading');
drawer.innerHTML = `
    <div class="batch-top">
        <h2 id="batch-heading"></h2>
        <button id="batch-back" type="button"></button>
        <button id="batch-close" aria-label="Close drawer" type="button">×</button>
    </div>
    <div class="batch-tabs">
        <button type="button" id="batch-edit"></button>
        <button type="button" id="batch-history"></button>
    </div>
    <div id="batch-loading" role="status" aria-label="Checking tools" hidden><i></i><i></i><i></i></div>
    <div id="batch-network" class="batch-alert" hidden>
        <p role="alert" id="batch-problem"></p><button type="button" id="batch-retry"></button>
    </div>
    <form id="batch-form" hidden>
        <label for="batch-tool" id="batch-toolLabel"></label>
        <select id="batch-tool"></select>
        <div id="batch-speech" hidden>
            <label>Output format
                <select id="batch-format"><option value="txt">TXT</option><option value="srt">SRT</option><option value="vtt">VTT</option></select>
            </label>
            <label>Spoken language
                <select id="batch-language">
                    <option value="">Auto detect</option>
                    <option value="en">English</option><option value="bn">বাংলা</option>
                    <option value="hi">हिन्दी</option><option value="ta">தமிழ்</option>
                    <option value="te">తెలుగు</option><option value="mr">मराठी</option><option value="es">Español</option>
                </select>
            </label>
            <label id="batch-groq" hidden><span><input type="checkbox" id="batch-consent"> Allow SonicShrink to send the audio in this batch (up to 10 minutes per file) to Groq for transcription. Otherwise use server Whisper. Avoid sensitive recordings.</span></label>
        </div>
        <label hidden>Maximum resolution · preserves proportions, no enlargement
            <select id="batch-height">
                <option value="360">360p</option><option value="480">480p</option>
                <option value="720">720p</option><option value="1080" selected>1080p</option>
                <option value="1440">1440p</option><option value="2160">2160p · slow</option>
            </select>
        </label>
        <label hidden>Subtitle track · paste SRT for this batch (32 KiB)
            <textarea rows="5" id="batch-captions" maxlength="32768" placeholder="1&#10;00:00:01,000 --> 00:00:03,000&#10;Hello"></textarea>
        </label>
        <label id="batch-targetLabel" for="batch-target"></label>
        <input id="batch-target" type="number" min="1" max="512" step="1" inputmode="numeric" placeholder="1–512">
        <label id="batch-drop">
            <input id="batch-source" multiple type="file">
            <svg width="29" height="29" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg>
            <strong id="batch-choose"></strong><small id="batch-types"></small><output id="batch-total" hidden></output>
        </label>
        <div id="batch-files"></div>
        <p id="batch-info"></p>
        <div id="batch-notice" class="batch-alert" role="alert"></div>
        <div id="batch-progress" hidden><p role="status"></p><div class="batch-track"><i></i></div></div>
        <button type="button" id="batch-stop" hidden></button>
        <button type="button" id="batch-pause" hidden></button>
        <button type="submit" class="batch-primary" id="batch-run"></button>
    </form>
    <section id="batch-results" hidden>
        <p id="batch-expiry"></p>
        <div id="batch-jobs"></div>
        <p id="batch-empty"></p>
        <p class="batch-alert" role="alert" id="batch-zipError"></p>
        <button type="button" id="batch-bundle" class="batch-primary" hidden></button>
    </section>`;
document.body.append(drawer);
const toast = node('div','','batch-toast');
toast.setAttribute('role','status');
let toastTimer;
function announce(message) {
    (drawer.open ? drawer : document.body).append(toast);
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=>toast.remove(),4000);
}

let bn = document.documentElement.lang === 'bn';
window.addEventListener('studio-language',()=>{bn=document.documentElement.lang==='bn';labels();});
const t = (en, bengali) => bn ? bengali : en;
let group, op, available, loading=false, uploading=false, paused=false, failed=false;
let files=[];
const previewURLs = new Set();
const completed = new Map();
const records = new Map();
const form=el('form'), source=el('source'), target=el('target'), tools=el('tool');

drawer.addEventListener('close',()=>{document.querySelector('main').inert=false;});
document.addEventListener('click',event=>{
    if(drawer.open&&drawer.classList.contains('ai-work')&&event.target.closest('.premium-nav,.desktop-studio-nav,#resetHomeBtn')){
        const {sonicDrawer,...state}=window.history.state||{};
        window.history.replaceState(state,'',location.href);
        drawer.close();
    }
},true);
document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!drawer.open||document.querySelector('.language-menu:not([hidden])'))return;
    if(document.querySelector('dialog[open]:not(.ss-drawer)'))return;
    event.preventDefault();
    dismissDrawer();
});
// Browser Back restores the previous view. The labeled Back control returns to the studio.
function rememberDrawer(jobs){
    if(window.parent!==window||window.history.state?.sonicDrawer)return;
    const sonicDrawer=jobs?{jobs:true}:{group,op};
    window.history.pushState({...window.history.state,sonicDrawer},'',location.href);
}
window.addEventListener('popstate',event=>{
    const item=event.state?.sonicDrawer;
    if(!item){
        if(drawer.open)drawer.close();
    }else if(!drawer.open){
        if(item.jobs)showJobs(true);
        else if(groups[item.group]?.[item.op])openTool(item.group,item.op);
    }
});
function dismissDrawer(){
    // Initiate traversal on the user action, never from a queued close event
    // which can arrive during navigation to a different page.
    if(window.history.state?.sonicDrawer)window.history.back();
    else drawer.close();
}
drawer.addEventListener('cancel',event=>{event.preventDefault();dismissDrawer()});
let activeProof;
function closeProof(){
    if(!activeProof)return;
    const {media,control}=activeProof;
    activeProof=null;
    media.pause?.();media.removeAttribute('src');media.load?.();media.remove();
    control.setAttribute('aria-expanded','false');
}
drawer.addEventListener('close',closeProof);
function showJobs(history) {
    if(!history)closeProof();
    drawer.classList.toggle('focused',!history);
    el('edit').hidden=!group;
    el('edit').setAttribute('aria-pressed',String(!history));
    el('history').setAttribute('aria-pressed',String(history));
    el('history').parentElement.hidden=!group;
    el('results').hidden=!history;
    form.hidden=history || !available;
    el('loading').hidden=history || !loading;
    el('network').hidden=history || loading || !!available;
    drawer.dataset.medium=group||'';
    el('heading').textContent=history ? t('My jobs','আমার কাজ') : groups[group][op];
    if(history)releaseMedia();
    if (!drawer.open){
        rememberDrawer(history);
        drawer.classList.toggle('ai-work',group==='AI'&&!history);
        if(drawer.classList.contains('ai-work')){
            drawer.show();
            document.querySelector('main').inert=true;
            el('back').focus();
        }else drawer.showModal();
    }
    if(!history)previewSpeech();
    drawer.scrollTop=0;
}
function labels() {
    drawer.lang=document.documentElement.lang;
    el('back').textContent=t('‹ Back','‹ ফিরে যান');
    el('close').ariaLabel=t('Close drawer','বন্ধ করুন');
    el('edit').textContent=t('Batch','ব্যাচ');
    el('history').textContent=t('My jobs','আমার কাজ');
    el('expiry').textContent=t('Results stay available for 15 minutes in this tab.','এই ট্যাবে ফলাফল ১৫ মিনিট থাকবে।');
    el('empty').textContent=t('No jobs yet. Choose a batch tool in a studio to get started.','কোনো কাজ নেই। স্টুডিও থেকে একটি ব্যাচ টুল বেছে নিন।');
    el('bundle').textContent=t('Download ZIP','ZIP ডাউনলোড');
    el('problem').textContent=t('Couldn’t reach the tools server. Check your connection.','সার্ভারের সাথে সংযোগ হয়নি। ইন্টারনেট দেখুন।');
    el('retry').textContent=t('Retry','আবার চেষ্টা করুন');
    el('toolLabel').textContent=t('Tool','টুল');
    el('choose').textContent=t('Choose files or drop here','ফাইল বাছুন বা এখানে ফেলুন');
    el('info').textContent=t('SonicShrink processes these files on the server. Up to 8 files, 512 MiB each. Results expire in 15 minutes.','ফাইল সার্ভারে যাবে। সর্বোচ্চ ৮টি, প্রতিটি ৫১২ MiB পর্যন্ত। ফলাফল ১৫ মিনিট থাকবে।');
    el('stop').textContent=t('Stop upload','আপলোড থামান');
    el('pause').textContent=paused?t('Resume within 3 min','৩ মিনিটের মধ্যে চালু করুন'):t('Pause','বিরতি');
    el('run').textContent=uploading?t('Uploading…','আপলোড হচ্ছে…'):failed?t('Retry remaining files','বাকি ফাইলে আবার চেষ্টা করুন'):t('Upload & process','আপলোড করে শুরু করুন');
}
// Presets never persist uploads, captions, passwords or provider consent.
const presets=node('div','','batch-presets');
const note=node('small');
note.setAttribute('role','status');
const fields=()=>[target,el('height'),el('format'),el('language')].filter(field=>
    !field.disabled && !field.closest('[hidden]'));
const storePreset=button('Save preset',()=>{
    try {
        localStorage.setItem('ss:preset:'+op,JSON.stringify(Object.fromEntries(fields().map(f=>[f.id,f.value]))));
        note.textContent=t('Saved','সংরক্ষিত');
    } catch {note.textContent=t('Storage unavailable','সংরক্ষণ করা যায়নি')}
});
const recall=button('Apply preset',()=>{
    try {
        const values=JSON.parse(localStorage.getItem('ss:preset:'+op));
        if(!values)return void(note.textContent=t('No saved preset','প্রিসেট নেই'));
        for(const f of fields()){
            const value=values[f.id];
            if(typeof value!=='string'||(f.options&&![...f.options].some(o=>o.value===value&&!o.disabled)))continue;
            f.value=value;
            f.dispatchEvent(new Event('change',{bubbles:true}));
        }
        note.textContent=t('Applied','প্রয়োগ হয়েছে');
    }catch{note.textContent=t('Preset unavailable','প্রিসেট পাওয়া যায়নি')}
});
presets.append(storePreset,recall,note);
el('run').before(presets);
function configure() {
    const image=group==='Image'||op==='cutout';
    const video=group==='Video';
    const required=op==='target';
    const sized=required||['jpg','passport','signature','scan'].includes(op);
    target.hidden=el('targetLabel').hidden=!sized;
    target.required=required;
    target.disabled=!sized || uploading;
    el('targetLabel').textContent=required?t('Approximate size per file (MiB)','প্রতি ফাইলের আনুমানিক সাইজ (MiB)'):t('Maximum per file (KiB, optional)','প্রতি ফাইলের সর্বোচ্চ সাইজ (KiB, ঐচ্ছিক)');
    source.accept=image?'image/jpeg,image/png,image/webp,image/avif':video?'video/*':'audio/*,video/*';
    el('types').textContent=image?'JPG · PNG · WebP · AVIF':video?t('Video files','ভিডিও ফাইল'):t('Audio or video','অডিও বা ভিডিও');
    el('speech').hidden=!['txt','srt'].includes(op);
    el('consent').disabled=uploading;
    for(const [name,show] of [['height',['mp4','hevc','captions'].includes(op)],['captions',op==='captions']]){
        const field=el(name);
        field.parentElement.hidden=!show;
        field.disabled=!show||uploading;
        field.required=show;
    }
    const format=el('format');
    for(const option of format.options) option.disabled=!available?.includes(option.value);
    if(available && !available.includes(format.value)) format.value=op;
    format.disabled=uploading;
    el('language').disabled=uploading || !available?.includes('vtt');
    presets.hidden=uploading||!fields().length;
    if(presets.dataset.tool!==op)note.textContent='';
    presets.dataset.tool=op;
    const enabled=available?.includes(op);
    if (!enabled && available){
        const notice=el('notice');
        notice.textContent=t('The processing engine isn’t ready yet. Your files stay on this device. ','ইঞ্জিন এখনও প্রস্তুত নয়। ফাইল আপনার ডিভাইসেই আছে। ');
        notice.append(button(t('Check again','আবার দেখুন'),loadTools));
        if(op==='cutout')notice.append(button('Remove background',()=>location.assign('/remove-background.html')));
    }
    tools.disabled=uploading;
    source.disabled=uploading || !enabled;
    el('run').disabled=source.disabled || !files.length;
    drawer.classList.toggle('has-files',files.length>0);
    el('stop').hidden=el('progress').hidden=!uploading;
    labels();
    if(files.length)el('choose').textContent=t('Add files','আরও ফাইল');
}
function choose(next) {
    if (next!==op) {
        op=next;
        if(['txt','srt'].includes(next)) el('format').value=next;
        target.value='';
        files=[];
        failed=false;
        el('notice').textContent='';
    }
    tools.replaceChildren(...Object.entries(groups[group]).map(([id,label])=>{
        const enabled=available.includes(id);
        const option=new Option(label+(enabled?'':t(' · offline',' · অনুপলব্ধ')),id);
        option.disabled=!enabled;
        return option;
    }));
    tools.value=op;
    previews();
}
async function loadTools(recheck=true) {
    loading=true;
    available=null;
    showJobs(false);
    try {
        const response=await request(api+'/tools',{cache:'no-store'},12000);
        if (!response.ok) throw Error();
        const ids=await response.json();
        if (!Array.isArray(ids)) throw Error();
        available=ids;
        clearTimeout(retry);
        if(recheck&&group==='AI'&&!ids.includes(op)&&drawer.open){
            retry=setTimeout(()=>{
                if(drawer.open&&!loading&&!uploading&&!available?.includes(op))loadTools(false);
            },15000);
        }
        el('notice').textContent='';
        choose(op);
    } catch {
        available=null;
    } finally {
        loading=false;
        if (drawer.open && el('results').hidden) showJobs(false);
    }
}
function openTool(name,id) {
    if (uploading) return showJobs(false);
    group=name;
    el('consent').checked=false;
    el('groq').hidden=true;
    if(['txt','srt'].includes(id))providers().then(info=>{el('groq').hidden=!info.groq;});
    drawer.dataset.operation=id;
    if (op!==id) {
        files=[];
        target.value='';
        failed=false;
        op=id;
        if(['txt','srt'].includes(id)) el('format').value=id;
        previews();
    }
    if (loading) return showJobs(false);
    loadTools();
}
tools.onchange=()=>choose(tools.value);
let retry;
let cooldown, retryAt=0;
drawer.addEventListener('close',()=>{
    clearTimeout(retry);
    el('consent').checked=false;
    el('captions').value='';
    releaseMedia();
});
let mediaURL,selectedFile;
function releaseMedia(){
    const player=el('files').querySelector('.speech-media');
    if(player){
        player.pause?.();player.removeAttribute('src');player.load?.();player.remove();
    }
    if(mediaURL)URL.revokeObjectURL(mediaURL);
    mediaURL=null;
}
function previewSpeech(){
    if(mediaURL||!files.length||uploading)return;
    const file=files.includes(selectedFile)?selectedFile:files[0];
    selectedFile=file;
    const type=file.type.split('/')[0];
    if(!['audio','video','image'].includes(type))return;
    if(type==='image'&&file.size>(navigator.deviceMemory<=2?2:8)*1024**2)return;
    const player=node(type==='image'?'img':type);
    if(type!=='image'){
        player.controls=true;player.playsInline=true;player.preload='metadata';
    }else player.alt=file.name;
    player.className='speech-media';
    player.setAttribute('aria-label',file.name);
    mediaURL=URL.createObjectURL(file);
    player.src=mediaURL;
    player.onerror=()=>{if(player.isConnected)releaseMedia()};
    el('files').prepend(player);
    for(const b of el('files').querySelectorAll('.review-file'))b.setAttribute('aria-pressed',String(b.dataset.index===String(files.indexOf(file))));
}
window.addEventListener('online',()=>{
    if(drawer.open&&!loading&&!uploading&&group==='AI'&&!available?.includes(op))loadTools();
});
el('retry').onclick=loadTools;
el('close').onclick=dismissDrawer;
jobsButton.onclick=el('history').onclick=()=>showJobs(true);
el('edit').onclick=()=>showJobs(false);
el('back').onclick=()=>{
    const focused=drawer.classList.contains('focused');
    const studio=group==='AI'?'photo':group?.toLowerCase();
    const go=()=>window.ssShowDirectory?.(studio);
    const restoring=window.history.state?.sonicDrawer;
    if(focused&&studio&&restoring)window.addEventListener('popstate',go,{once:true});
    dismissDrawer();
    if(focused&&studio&&!restoring)go();
};
labels();

function previews() {
    releaseMedia();
    if(!files.includes(selectedFile))selectedFile=null;
    const total=el('total');
    total.hidden=!files.length;
    const bytes=files.reduce((sum,file)=>sum+file.size,0);
    total.textContent=files.length+' / 8 · '+(bytes<1048576?Math.ceil(bytes/1024)+' KiB':(bytes/1048576).toFixed(1)+' MiB');
    const list=el('files');
    list.replaceChildren();
    previewURLs.forEach(url=>URL.revokeObjectURL(url));
    previewURLs.clear();
    files.forEach((file,i)=>{
        const row=node('div','','batch-row');
        const name=node('strong',file.name);
        const ext=file.name.split('.').pop().slice(0,8).toUpperCase();
        const size=file.size>=1048576?(file.size/1048576).toFixed(1)+' MiB':Math.ceil(file.size/1024)+' KiB';
        if (file.type.startsWith('image/') && file.size<=8*1024**2) {
            const thumb=node('img');
            thumb.width=thumb.height=44;
            thumb.alt='';
            thumb.decoding='async';
            thumb.src=URL.createObjectURL(file);
            thumb.onerror=()=>thumb.remove();
            previewURLs.add(thumb.src);
            row.append(thumb);
        }
        const details=node('div');
        if(files.length>1&&!uploading&&/^(audio|video|image)\//.test(file.type)&&(!file.type.startsWith('image/')||file.size<=(navigator.deviceMemory<=2?2:8)*1024**2)){
            const select=button(file.name,()=>{releaseMedia();selectedFile=file;previewSpeech()},'review-file');
            select.dataset.index=i;
            select.setAttribute('aria-label','Preview '+file.name);
            name.textContent='';name.append(select);
        }
        details.append(name,node('small',ext+' · '+size,'batch-tag'));
        row.append(details);
        if (!uploading) {
            const remove=button('×',()=>{files.splice(i,1);previews();});
            remove.setAttribute('aria-label',t('Remove ','সরান ')+file.name);
            if(files.length>1){
                const commands=node('div','','queue-order');
                for(const step of [-1,1]){
                    const change=button(step<0?'↑':'↓',()=>{
                        if(uploading||files[i]!==file)return;
                        files.splice(i,1);files.splice(i+step,0,file);previews();
                    });
                    change.setAttribute('aria-label',(step<0?'Move earlier: ':'Move later: ')+file.name);
                    change.disabled=!files[i+step];
                    commands.append(change);
                }
                details.append(commands);
            }
            row.append(remove);
        }
        list.append(row);
    });
    if(drawer.open&&!form.hidden)previewSpeech();
    configure();
}
function addFiles(selection) {
    if (source.disabled || !selection.length) return;
    const next=files.concat(Array.from(selection));
    source.value='';
    if (next.length>8 || next.some(f=>!f.size || f.size>512*1024**2)) {
        el('notice').textContent=t('Choose up to eight non-empty files, at most 512 MiB each.','৮টি পর্যন্ত ফাইল বাছুন। খালি ফাইল বা ৫১২ MiB-এর বেশি নয়।');
        return;
    }
    if(next.some((file,i)=>next.slice(0,i).some(old=>old.name===file.name&&old.lastModified===file.lastModified&&old.size===file.size))){
        el('notice').textContent=t('Possible duplicate. Check names and sizes.','সম্ভাব্য ডুপ্লিকেট। নাম ও সাইজ দেখুন।');
        return;
    }
    const accepted=source.accept.split(',');
    if (next.some(f=>f.type && !accepted.some(a=>a.endsWith('/*')?f.type.startsWith(a.slice(0,-1)):f.type===a))) {
        el('notice').textContent=t('Unsupported file type. Choose ','ফাইলের ধরন মিলছে না। বাছুন ')+el('types').textContent;
        return;
    }
    el('notice').textContent='';
    files=next;
    previews();
}
source.onchange=()=>addFiles(source.files);
const drop=el('drop');
drop.ondragover=event=>{event.preventDefault();drop.classList.add('over');};
drop.ondragleave=()=>drop.classList.remove('over');
drop.ondrop=event=>{
    event.preventDefault();
    drop.classList.remove('over');
    addFiles(event.dataTransfer.files);
};

let uploadController;
el('stop').onclick=()=>{paused=false;uploadController?.abort()};
el('pause').onclick=()=>{paused=!paused;labels();};
form.onsubmit=async event=>{
    event.preventDefault();
    if(retryAt>Date.now()){
        el('notice').textContent=t('Try again in ','অপেক্ষা করুন ')+Math.ceil((retryAt-Date.now())/1000)+'s';
        return;
    }
    if (el('run').disabled) return;
    const speech=!el('speech').hidden;
    const format=speech?el('format').value:op;
    const language=speech && !el('language').disabled ? el('language').value || undefined : undefined;
    const extras={
        consent:speech&&el('consent').checked&&!el('groq').hidden?'groq':undefined,
        height:el('height').disabled?undefined:el('height').value,
        captions:op==='captions'?el('captions').value:undefined
    };
    el('consent').checked=false;
    uploadController=new AbortController();
    const signal=uploadController.signal;
    uploading=true;
    failed=false;
    el('notice').textContent='';
    const total=files.length;
    previews();
    try {
        // Remove an input only after receiving its job ID. Retry never repeats accepted jobs.
        while (files.length) {
            signal.throwIfAborted();
            const file=files[0], index=total-files.length;
            const large=file.size>=chunkThreshold;
            el('pause').hidden=!large;
            const progress=fraction=>{
                el('progress').querySelector('p').textContent=(index+1)+' / '+total+' · '+file.name+' · '+Math.round(100*fraction)+'%';
                el('progress').querySelector('i').style.transform='scaleX('+((index+fraction)/total)+')';
            };
            progress(0);
            const response=await submit(file,format,target.hidden?'':target.value,{
                ...extras, signal, language, progress, async waitIfPaused() {
                    while (paused) await new Promise(resolve=>setTimeout(resolve,250));
                }
            });
            if (!response.ok) {
                const seconds=Number(response.headers.get('retry-after'));
                if([429,503].includes(response.status)&&seconds>0&&seconds<=300){
                    retryAt=Date.now()+seconds*1000;
                    clearTimeout(cooldown);
                    cooldown=setTimeout(()=>{retryAt=0;labels();},seconds*1000);
                }
                throw Error('HTTP '+response.status);
            }
            const job=await response.json();
            if (!validId(job.id)) throw Error();
            files.shift();
            track({id:job.id,name:file.name,op:format},job);
            previews();
        }
        showJobs(true);
    } catch (error) {
        failed=true;
        const reason=/^HTTP \d+$/.test(error.message)?' ('+error.message+')':'';
        el('notice').textContent=t('Upload interrupted. Check My jobs before retrying.','আপলোড থেমেছে। আবার চেষ্টা করার আগে আমার কাজ দেখুন।')+reason+(retryAt>Date.now()?' · '+Math.ceil((retryAt-Date.now())/1000)+'s':'');
        if(signal.aborted)el('notice').textContent=t('Upload stopped. Accepted files remain in My jobs.','আপলোড থেমেছে। গৃহীত ফাইল আমার কাজ-এ আছে।');
        else if(error.name==='TimeoutError')el('notice').textContent=t('Timed out. Check My jobs before retrying.','সময় শেষ। আবার চেষ্টা করার আগে আমার কাজ দেখুন।');
        else if(/HTTP (429|503)/.test(error.message))el('notice').textContent=t('Server busy. Retry remaining files','সার্ভার ব্যস্ত। বাকি ফাইলগুলো আবার চেষ্টা করুন')+(retryAt>Date.now()?' · '+Math.ceil((retryAt-Date.now())/1000)+'s':'');
        showJobs(false);
    } finally {
        uploadController=null;
        uploading=paused=false;
        el('pause').hidden=true;
        previews();
    }
};

// Keep opaque job IDs and display names in this tab only. Never cache uploaded bytes.
const validId=id=>typeof id==='string' && /^[a-f0-9]{64}$/.test(id);
function remember() {
    el('empty').hidden=!!records.size;
    el('bundle').hidden=completed.size<2;
    jobsButton.classList.toggle('has-jobs',!!records.size);
    try { sessionStorage.setItem('studioJobs',JSON.stringify([...records.values()].slice(-30))); }
    catch { /* Downloads still work in memory if storage is restricted. */ }
}
function track(record,initial) {
    const {id,name}=record;
    if (!validId(id)||records.has(id)) return;
    const url=api+'/jobs/'+id;
    const row=node('article','','batch-row');
    const detail=node('div'), status=node('small'), meter=node('div','','batch-track');
    const fill=node('i');
    meter.append(fill);
    detail.append(node('strong',name),status,meter);
    const action=button(t('Cancel','বাতিল'),cancel);
    action.setAttribute('aria-label',action.textContent+' '+name);
    row.append(detail,action);
    el('jobs').prepend(row);
    records.set(id,record);
    remember();
    let timer, failures=0;
    function forget() {
        clearTimeout(timer);
        row.remove();
        records.delete(id);
        completed.delete(id);
        remember();
    }
    function expire(){
        if(row.contains(activeProof?.media||null))closeProof();
        clearTimeout(timer);
        completed.delete(id);
        record.expired=true;
        remember();
        const dismiss=button(t('Dismiss','সরান'),forget);
        status.textContent=t('Expired · upload again if needed','মেয়াদ শেষ · আবার আপলোড করুন');
        meter.remove();
        row.replaceChildren(detail,dismiss);
    }
    function pausePolling(){
        clearTimeout(timer);
        status.textContent=t('Status paused. Check again without uploading.','আবার আপলোড না করে অবস্থা দেখুন।');
        const resume=button(t('Check status','অবস্থা দেখুন'),()=>{
            resume.remove();
            failures=0;
            poll();
        });
        detail.append(resume);
    }
    async function cancel() {
        action.disabled=true;
        try {
            const response=await request(url,{method:'DELETE'},12000);
            if (!response.ok && response.status!==404) throw Error();
            forget();
        } catch {
            action.disabled=false;
            announce(t('Could not cancel. Try again.','বাতিল হয়নি। আবার চেষ্টা করুন।'));
        }
    }
    function render(job) {
        const percent=job.state==='done'?100:Math.min(100,Math.max(0,Number(job.percent)||0));
        meter.classList.remove('indeterminate');
        fill.style.transform='scaleX('+percent/100+')';
        const prefix=record.op?record.op.toUpperCase()+' · ':'';
        if (job.state==='done') {
            const ext=job.filename.split('.').pop().toLowerCase();
            const link=node('a',t('Download','ডাউনলোড')+' '+ext.toUpperCase());
            link.href=url+'/download';
            link.setAttribute('aria-label',link.textContent+' '+name);
            if (['srt','txt','vtt'].includes(ext)) {
                const actions=node('div','','text-output');
                const copy=button(t('Copy Text','লেখা কপি করুন'),async()=>{
                    copy.disabled=true;
                    try {
                        const response=await request(link.href);
                        if (!response.ok) throw Error();
                        await navigator.clipboard.writeText(await response.text());
                        announce(t('Text copied','লেখা কপি হয়েছে'));
                    } catch {
                        announce(t('Could not copy. Download the file instead.','কপি হয়নি। ফাইলটি ডাউনলোড করুন।'));
                    } finally { copy.disabled=false; }
                });
                const reader=node('details','','speech-reader');
                const summary=node('summary',t('Read transcript','লেখা দেখুন'));
                const content=node('textarea');
                content.rows=8;
                content.setAttribute('aria-label','Edit transcript and timestamps');
                const save=button('Download edits',()=>{
                    const a=node('a');
                    a.download='edited.'+ext;
                    a.href=URL.createObjectURL(new Blob([content.value],{type:'text/plain;charset=utf-8'}));
                    a.click();
                    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
                });
                const analyze=button('Summarize',()=>openAssistant('summary',content.value));
                save.disabled=analyze.disabled=content.disabled=true;
                reader.append(summary,content,save,analyze);
                reader.ontoggle=async()=>{
                    if(!reader.open||content.value||!content.disabled)return;
                    content.value='Loading…';
                    try {
                        const response=await request(link.href);
                        if(!response.ok)throw Error();
                        content.value=await response.text();
                        save.disabled=analyze.disabled=content.disabled=false;
                    }catch{
                        content.value='Preview unavailable. Try the download link.';
                        reader.ontoggle=null;
                    }
                };
                actions.append(link,copy,reader);
                action.replaceWith(actions);
            } else {
                action.replaceWith(link);
                const type=/^(mp3|wav|ogg|m4a|flac)$/.test(ext)?'audio':ext==='mp4'?'video':/^(png|jpg|jpeg|webp|avif)$/.test(ext)?'img':null;
                if(type&&!(type==='img'&&(!job.bytes||job.bytes>(navigator.deviceMemory<=2?2:8)*1024**2))){
                    const control=button(t('Preview','প্রিভিউ'),()=>{
                        const opened=activeProof?.control===control;
                        closeProof();
                        if(opened)return;
                        const media=node(type);
                        if(type!=='img'){media.controls=true;media.playsInline=true;media.preload='metadata'}
                        else media.alt=name;
                        media.className='job-proof';
                        media.onerror=()=>{
                            if(activeProof?.media!==media)return;
                            closeProof();
                            announce(t('Preview unavailable. Download the result to open it.','ডাউনলোড করে ফলাফল দেখুন।'));
                        };
                        activeProof={media,control};
                        control.setAttribute('aria-expanded','true');
                        media.src=link.href;row.append(media);
                    },'proof-toggle');
                    control.setAttribute('aria-expanded','false');
                    link.before(control);
                }
            }
            completed.set(id,{url:link.href,name,ext});
            status.textContent=prefix+t('Ready','প্রস্তুত')+(job.bytes?' · '+(job.bytes<1048576?Math.ceil(job.bytes/1024)+' KiB':(job.bytes/1048576).toFixed(2)+' MiB'):'')+(job.engine?' · '+job.engine:'')+(job.elapsedMs?' · '+(job.elapsedMs/1000).toFixed(1)+'s':'');
            remember();
            if (initial) announce(name+t(' is ready',' প্রস্তুত'));
            record.expires=job.expires||record.expires||Date.now()+900000;
            remember();
            timer=setTimeout(expire,Math.max(0,record.expires-Date.now()));
            return;
        }
        if (job.state==='failed') {
            status.textContent=job.error||t('Processing failed','কাজটি ব্যর্থ হয়েছে');
            meter.remove();
            action.textContent=t('Dismiss','সরান');
            action.removeAttribute('aria-label');
            action.onclick=forget;
            return;
        }
        const queued=job.state==='queued'||job.position>0;
        const unknown=!queued&&!percent;
        meter.classList.toggle('indeterminate',unknown);
        const stage=queued?t('Queue ','অপেক্ষায় ')+(job.position||''):t('Processing ','চলছে ')+(percent?percent+'%':'…');
        status.textContent=prefix+stage+(job.elapsedMs?' · '+Math.floor(job.elapsedMs/1000)+'s':'');
        if(!queued && percent>=10 && percent<100 && job.elapsedMs>2000){
            const remaining=Math.ceil(job.elapsedMs*(100-percent)/percent/1000);
            status.textContent+=' · ~'+remaining+'s';
        }
        timer=setTimeout(poll,document.hidden?6000:1800);
    }
    async function poll() {
        if (!row.isConnected) return;
        try {
            const response=await request(url,{cache:'no-store'},12000);
            if(!row.isConnected)return;
            if([429,503].includes(response.status)&&response.headers.has('retry-after')){
                if(++failures>=5)return pausePolling();
                const after=response.headers.get('retry-after');
                const wait=Number(after)*1000||Date.parse(after)-Date.now();
                status.textContent='Server busy · waiting to retry';
                if(wait>300000)return pausePolling();
                timer=setTimeout(poll,Math.max(2000,wait||5000)+Math.random()*750);
                return;
            }
            if ([404,410].includes(response.status)) return expire();
            if (!response.ok) throw Error();
            const job=await response.json();
            if (row.isConnected) render(job);
            failures=0;
        } catch {
            if(!row.isConnected)return;
            if(!navigator.onLine||failures>=4)return pausePolling();
            status.textContent=t('Connection lost. Retrying…','সংযোগ বিচ্ছিন্ন। আবার চেষ্টা চলছে…');
            timer=setTimeout(poll,Math.min(30000,1500*2**failures++));
        }
    }
    if (record.expired || record.expires<=Date.now()) expire();
    else if (initial) render(initial);
    else poll();
}
try {
    const saved=JSON.parse(sessionStorage.getItem('studioJobs')||'[]');
    if (Array.isArray(saved)) saved.slice(-30).forEach(record=>track(record));
} catch { /* Ignore invalid history from older versions. */ }

el('bundle').onclick = async () => {
    el('zipError').textContent='';
    el('bundle').disabled=true;
    try {
        if (!window.JSZip) {
            await new Promise((resolve,reject) => {
                const script=document.createElement('script');
                script.src='/vendor/jszip@3.10.1/dist/jszip.min.js';
                script.onload=resolve;
                script.onerror=reject;
                document.head.append(script);
            });
        }
        const archive=new JSZip();
        let total=0, index=0;
        for (const file of [...completed.values()]) {
            const result=await request(file.url);
            if (!result.ok) throw Error('Expired');
            total+=Number(result.headers.get('Content-Length') || Infinity);
            if (total>100*1024**2) {
                await result.body?.cancel();
                el('zipError').textContent=t('ZIP exceeds 100 MiB. Download files individually.','১০০ MiB-এর বেশি। আলাদাভাবে ডাউনলোড করুন।');
                return;
            }
            const name=file.name.replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{M}0-9 -]/gu,'_');
            archive.file(++index+'-'+name+'.'+file.ext,await result.blob());
        }
        if (!index) throw Error('Expired');
        const link=document.createElement('a');
        link.href=URL.createObjectURL(await archive.generateAsync({type:'blob'}));
        link.download='sonicshrink.zip';
        drawer.append(link);
        link.click();
        link.remove();
        announce(t('ZIP ready','ZIP প্রস্তুত'));
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    } catch {
        el('zipError').textContent=t('ZIP unavailable. Check your connection and job expiry, then try again.','ZIP তৈরি হয়নি। ফাইলের মেয়াদ দেখুন।');
    } finally { el('bundle').disabled=false; }
};

// Directory cards, focused editors and site search open the same batch form.
const directory=document.getElementById('studioDirectory');
if (directory) {
    const install=document.getElementById('installAppBtn');
    document.querySelector('.footer-links').append(button('Install app',()=>install.click(),'small-install'));
    const catalog=Object.entries(groups).flatMap(([group,items])=>
        Object.entries(items).map(([id,label])=>({id,label,group,open:()=>openTool(group,id)})));
    window.ssBatchTools=catalog;
    const section=node('section','','ss-batches');
    directory.append(section);

    const groupNames={audio:['Audio'],video:['Video'],image:['Image'],photo:['AI']};
    function renderDirectory(key) {
        section.replaceChildren();
        directory.querySelector('.image-section-title')?.remove();
        const names=groupNames[key]||[];
        section.hidden=!names.length;
        for (const name of names) {
            const ai=name==='AI';
            const directoryGrid=directory.querySelector('.directory-grid');
            if(ai){
                directoryGrid.before(node('h2','Photo AI','image-section-title'));
            }
            const heading=node('h2',ai?'Audio AI':name+' batch tools');
            heading.append(node('small','Up to 8 files'));
            const grid=node('div','','batch-grid');
            for (const tool of catalog.filter(item=>item.group===name)) {
                const entry=button(tool.label,tool.open);
                entry.dataset.operation=tool.id;
                const icons={enhance:'image',denoise:'noise',sharpen:'adjust',normalize:'audio',pitch:'record',ringtone:'cutter',hevc:'video',captions:'text',passport:'camera',signature:'adjust',scan:'pdf',jpg:'compress',voice:'record',bass:'audio',silence:'cutter',thumbnail:'image',target:'compress',rotate:'adjust',square:'crop',portrait:'resize',cutout:'cutout',srt:'text',txt:'text'};
                const icon=icons[tool.id]||({Audio:'audio',Image:'image',Video:'video',AI:'spark'})[name];
                const tile=node('span','','dir-icon');
                tile.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round"><use href="#ico-'+icon+'"></use></svg>';
                entry.replaceChildren(tile,node('strong',tool.label),node('small',descriptions[tool.id]||'Export files in '+tool.label.slice(11)+' format'));
                entry.setAttribute('aria-haspopup','dialog');
                if(tool.id==='cutout'){
                    entry.classList.add('directory-card');
                    directoryGrid.append(entry);
                }else grid.append(entry);
            }
            section.append(heading,grid);
            if(ai){
                const categories={
                    'Video AI':{titles:'Video titles',captions:'Social captions',hashtags:'Hashtags'},
                    'Document AI':{summary:'Summarize',question:'Ask about pages',keywords:'Keywords',pdf:'Open PDF Studio'},
                    'Creative AI':{prompt:'Image prompt',describe:'Describe a photo',translate:'Translate',grammar:'Grammar'}
                };
                for(const [title,tasks] of Object.entries(categories)){
                    const list=node('div','','batch-grid');
                    for(const [task,label] of Object.entries(tasks)){
                        const entry=button('',()=>task==='pdf'?(window.ssDocumentPane?.open()||location.assign('/pdf-studio.html')):openAssistant(task));
                        const glyph={titles:'video',captions:'text',hashtags:'spark',summary:'text',question:'help',keywords:'specs',pdf:'pdf',prompt:'wand',describe:'image',translate:'text',grammar:'adjust'}[task];
                        const tile=node('span','','dir-icon');
                        tile.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><use href="#ico-'+glyph+'"></use></svg>';
                        const hint=task==='pdf'?'Read & organize':(['summary','question','keywords','hashtags'].includes(task)?'On device available':'Requires Gemini');
                        entry.append(tile,node('strong',label),node('small',hint));
                        list.append(entry);
                    }
                    section.append(node('h2',title),list);
                }
            }
        }
    }
    let last;
    function sync() {
        const {route,analyticsTool}=document.body.dataset;
        const imageOnly=document.body.classList.contains('image-only');
        const key=[route,analyticsTool,imageOnly].join('/');
        if (key===last) return;
        last=key;

        if (route.startsWith('directory-')) return renderDirectory(route.slice(10));
        const quick=route==='tool';
        const ai=route==='photo';
        const anchor=quick?document.querySelector('.quick-page-head'):
            ai?document.querySelector('#aiPhotoStudio .card-header'):
            ['audio','video','cutter','gif','extract'].includes(route)?document.getElementById('routeIntro'):null;
        if (!anchor) return;
        // Client-side navigation may enter an editor without its static SEO heading.
        const title=ai?document.querySelector('.ai-studio-heading'):document.getElementById(quick?'quickPageTitle':'studioHeading');
        const head=document.getElementById('ssSeoHead');
        title.setAttribute('aria-level',head&&!head.hidden?'2':'1');
    }
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','class']});
    sync();
}

// Keep native indeterminate bars until the editor has a measurable fraction.
for (const meter of document.querySelectorAll('#progress, #ssBgBar')) {
    const track=node('span','','batch-track');
    const fill=node('i');
    track.setAttribute('aria-hidden','true');
    track.append(fill);
    meter.after(track);
    meter.classList.add('ss-meter');
    const update=()=>{fill.style.transform='scaleX('+meter.value/meter.max+')';};
    new MutationObserver(update).observe(meter,{attributes:true,attributeFilter:['value','max']});
    update();
}
