'use strict';
const api = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
    ? 'http://127.0.0.1:3100/v1' : 'https://api.weartrendora.com/v1';
const el = id => document.getElementById(id);
const groups = {
    Image:{jpg:'JPEG · target KB',png:'PNG',webp:'WebP',avif:'AVIF',
        passport:'Passport crop · 413 × 531', signature:'Signature · 600 × 200',scan:'Document cleanup'},
    Audio:{mp3:'MP3',wav:'WAV',flac:'FLAC',ogg:'OGG',m4a:'M4A',voice:'Voice cleanup',
        podcast:'Podcast · −16 LUFS',boost:'Volume boost',bass:'Bass boost',silence:'Remove silence'},
    Video:{mp4:'MP4 · H.264 + AAC',target:'Target size · MP4',mute:'Remove audio',square:'Square · 1:1',
        portrait:'Shorts · 9:16',rotate:'Rotate 90°',thumbnail:'Thumbnail · JPG'},
    AI:{srt:'Auto subtitles · SRT',txt:'Transcription · TXT',cutout:'Remove background'}
};
let group = 'Image';
let bn = localStorage.getItem('studioLanguage') === 'bn';
const t = (en, bengali) => bn ? bengali : en;
const completed = new Map();
const saved = JSON.parse(sessionStorage.getItem('studioJobs') || '[]');
function describe() {
    const op = el('tool').value;
    const size = op==='target';
    const jpeg = ['jpg','signature','passport','scan'].includes(op);
    el('targetLabel').hidden = el('target').hidden = !(size || jpeg);
    el('targetLabel').textContent = size ? t('Approximate size (MiB)','আনুমানিক সাইজ (MiB)') : t('Maximum size (KiB, optional)','সর্বোচ্চ সাইজ (KiB, ঐচ্ছিক)');
    el('target').max = 512;
    el('target').required = size;
    el('source').accept = group==='Image'||op==='cutout' ? 'image/jpeg,image/png,image/webp,image/avif' :
        group==='Video' ? 'video/*' : 'audio/*,video/*';
    el('info').textContent = t('Each file is uploaded to SonicShrink. Up to 8 files, up to 512 MiB each. Results expire after 15 minutes.',
        'প্রতিটি ফাইল SonicShrink সার্ভারে যাবে। সর্বোচ্চ ৮টি ফাইল, প্রতিটি সর্বোচ্চ ৫১২ MiB। ফলাফল ১৫ মিনিট থাকবে।');
    el('run').disabled = !el('source').files.length;
}
function render() {
    document.documentElement.lang = bn ? 'bn' : 'en';
    el('language').textContent = t('বাংলা','English');
    el('title').textContent = t('Conversion Studio','কনভার্সন স্টুডিও');
    el('bundle').textContent=t('Download ZIP','ZIP ডাউনলোড');
    el('history').textContent = t('My jobs','আমার কাজ');
    el('toolLabel').textContent = t('Tool','টুল');
    el('sourceLabel').textContent = t('Choose files','ফাইল বাছুন');
    el('run').textContent = t('Upload & process','আপলোড করে শুরু করুন');
    el('tabs').replaceChildren();
    for (const name of Object.keys(groups)) {
        const button = document.createElement('button');
        button.textContent = t(name,{Audio:'অডিও',Video:'ভিডিও',Image:'ছবি',AI:'এআই'}[name]);
        button.setAttribute('aria-pressed',name===group);
        button.onclick = () => {
            group=name;
            el('source').value='';
            el('notice').textContent='';
            render();
        };
        el('tabs').append(button);
    }
    const selected = el('tool').value;
    el('tool').replaceChildren(...Object.entries(groups[group]).map(([id,label]) => new Option(label,id)));
    if (Object.hasOwn(groups[group],selected)) el('tool').value=selected;
    describe();
}
function remember() {
    sessionStorage.setItem('studioJobs',JSON.stringify(saved.slice(-30)));
}
async function monitor(record) {
    const row=document.createElement('article');
    const status=document.createElement('span');
    const cancel=document.createElement('button');
    const url=api+'/jobs/'+record.id;
    row.append(status,cancel);
    el('jobs').prepend(row);
    cancel.textContent=t('Cancel','বাতিল');
    cancel.onclick=async()=>{
        try {
            const response=await fetch(url,{method:'DELETE'});
            if (response.ok || response.status===404) row.remove();
        } catch { status.textContent=t('Cancel failed. Retry.','বাতিল করা যায়নি। আবার চেষ্টা করুন।'); }
    };
    while (row.isConnected) {
        try {
            const response=await fetch(url,{cache:'no-store'});
            if (response.status===404) {
                row.remove();
                return;
            }
            if (!response.ok) throw Error();
            const job=await response.json();
            status.textContent=record.name+' · '+(job.error || (job.position ? t('Queue ','অপেক্ষায় ')+job.position :
                job.state==='done' ? t('Ready','প্রস্তুত') : t('Processing','চলছে')+(job.percent?' '+job.percent+'%':'')));
            if (job.state==='done') {
                const link=document.createElement('a');
                link.href=url+'/download';
                link.textContent=t('Download','ডাউনলোড')+' '+job.filename.split('.').pop().toUpperCase();
                cancel.replaceWith(link);
                completed.set(record.id,{url:link.href,name:record.name,ext:job.filename.split('.').pop()});
                el('bundle').hidden=completed.size<2;
                return;
            }
            if (job.state==='failed') { cancel.remove();return; }
        } catch {
            status.textContent=record.name+' · '+t('Reconnecting…','সংযোগের চেষ্টা চলছে…');
        }
        await new Promise(resolve=>setTimeout(resolve,1500));
    }
}
el('bundle').onclick = async () => {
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
        for (const file of completed.values()) {
            const result=await fetch(file.url);
            if (!result.ok) continue;
            total+=Number(result.headers.get('Content-Length') || Infinity);
            if (total>100*1024**2) {
                await result.body.cancel();
                el('notice').textContent=t('ZIP exceeds 100 MiB. Download files individually.','১০০ MiB-এর বেশি। আলাদাভাবে ডাউনলোড করুন।');
                return;
            }
            const name=file.name.replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{M}0-9 -]/gu,'_');
            archive.file(++index+'-'+name+'.'+file.ext,await result.blob());
        }
        if (!index) throw Error('Expired');
        const link=document.createElement('a');
        link.href=URL.createObjectURL(await archive.generateAsync({type:'blob'}));
        link.download='sonicshrink.zip';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    } catch {
        el('notice').textContent=t('ZIP unavailable. Check job expiry.','ZIP তৈরি হয়নি। ফাইলের মেয়াদ দেখুন।');
    } finally { el('bundle').disabled=false; }
};

async function submit(file,op,target) {
    if (file.size < 8*1024**2) {
        const form = new FormData();
        form.append('file',file);
        form.append('op',op);
        if (target) form.append('target',target);
        return fetch(api+'/jobs',{method:'POST',body:form});
    }
    const transfer = api.replace(/\/v1$/, '/transfer/');
    const json = {'Content-Type':'application/json'};
    const block = 4*1024*1024;
    const storageKey = 'upload:'+JSON.stringify([file.name,file.size,file.lastModified,op,target]);
    const previous = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    let token = previous?.token;
    let offset = 0;
    const hashes = previous?.hashes || [];
    async function digest(chunk) {
        const bytes = await crypto.subtle.digest('SHA-256',await chunk.arrayBuffer());
        return Array.from(new Uint8Array(bytes)).join('.');
    }
    if (token) {
        const status=await fetch(transfer+'status',{headers:{'X-Sonic-Transfer':token},cache:'no-store'});
        if (status.ok) {
            offset=file.size-(await status.json()).remaining;
            // Reselecting another file with matching metadata must never mix two inputs.
            for (let position=0;position<offset;position+=block) {
                const actual=await digest(file.slice(position,position+block));
                if (hashes[position/block] !== actual) {
                    await fetch(transfer+'cancel',{method:'POST',headers:{'X-Sonic-Transfer':token}});
                    token=null;
                    break;
                }
            }
        } else if (status.status===409) token=null;
        else throw Error('Cannot resume transfer');
    }
    if (!token) {
        offset=0;
        hashes.length=0;
        const init = await fetch(transfer+'start',{method:'POST',headers:json,
            body:JSON.stringify({endpoint:'/v1/jobs',sizes:[file.size]})});
        if (!init.ok) return init;
        const session = await init.json();
        if (session.block !== block || !/^[a-f0-9]{64}$/.test(session.token)) throw Error('Invalid session');
        token=session.token;
    }
    const headers={'X-Sonic-Transfer':token};
    const control=el('pause');
    control.hidden=false;
    control.title=t('Reselect the same file within 3 minutes to resume after a reload.',
        'রিলোডের পর ৩ মিনিটের মধ্যে একই ফাইল বেছে নিলে আপলোড চলবে।');
    let paused=false;
    const label=()=>control.textContent=paused?t('Resume within 3 min','৩ মিনিটের মধ্যে আবার শুরু করুন'):t('Pause','বিরতি');
    label();
    control.onclick=()=>{paused=!paused;label();};
    try {
        for (;offset<file.size;offset+=block) {
            while (paused) await new Promise(resolve=>setTimeout(resolve,250));
            const chunk=file.slice(offset,offset+block);
            hashes[offset/block]=await digest(chunk);
            sessionStorage.setItem(storageKey,JSON.stringify({token,hashes}));
            for (let attempt=0;attempt<3;attempt++) {
                try {
                    const part=await fetch(transfer+'part',{method:'POST',body:chunk,signal:AbortSignal.timeout(90000),
                        headers:{...headers,'Content-Type':'application/octet-stream','X-Sonic-Index':'0','X-Sonic-Offset':String(offset)}});
                    if (part.ok) break;
                } catch { /* The server may have received the part even if the response was lost. */ }
                await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
                const status=await fetch(transfer+'status',{headers,cache:'no-store'}).catch(()=>null);
                if (status?.ok) {
                    const {remaining}=await status.json();
                    if (remaining===file.size-offset-chunk.size) break;
                    if (remaining!==file.size-offset) throw Error('Offset mismatch');
                }
                if (attempt===2) throw Error('Upload interrupted');
            }
            el('notice').textContent=file.name+' · '+Math.round((offset+chunk.size)*100/file.size)+'%';
        }
        const response=await fetch(api+'/jobs',{method:'POST',headers:{...headers,...json},body:JSON.stringify({op,target})});
        if (response.ok) sessionStorage.removeItem(storageKey);
        return response;
    } finally {
        control.hidden=true;
    }
}
el('language').onclick=()=>{bn=!bn;localStorage.setItem('studioLanguage',bn?'bn':'en');render();};
el('source').onchange=describe;
el('tool').onchange=()=>{el('source').value='';describe();};
el('run').onclick=async()=>{
    const files=Array.from(el('source').files);
    if (files.length>8 || files.some(f=>!f.size||f.size>512*1024**2)) {
        el('notice').textContent=t('Check file count and sizes.','ফাইলের সংখ্যা ও সাইজ দেখুন।');
        return;
    }
    if (!el('target').hidden && !el('target').reportValidity()) return;
    const op=el('tool').value;
    const target=el('target').hidden?'':el('target').value;
    const controls=[...document.querySelectorAll('header button,nav button,section button,input,select')];
    controls.forEach(c=>c.disabled=true);
    el('pause').disabled=false;
    try {
        const tools=await (await fetch(api+'/tools')).json();
        if (!tools.includes(op)) {
            el('notice').textContent=t('This model is unavailable on this server.','সার্ভারে এই মডেলটি এখন উপলব্ধ নেই।');
            return;
        }
        for (const file of files) {
            el('notice').textContent=t('Uploading ','আপলোড হচ্ছে ')+file.name;
            const response=await submit(file,op,target);
            if (!response.ok) {
                el('notice').textContent=t('Upload stopped at ','আপলোড থেমেছে ')+file.name+' (HTTP '+response.status+')';
                return;
            }
            const {id}=await response.json();
            const record={id,name:file.name};
            saved.push(record);
            remember();
            monitor(record);
        }
        el('source').value='';
        el('notice').textContent='';
    } catch {
        el('notice').textContent=t('Upload stopped. Check submitted jobs before retrying.','আপলোড থেমেছে। আবার চেষ্টা করার আগে জমা হওয়া কাজগুলো দেখুন।');
    } finally {
        controls.forEach(c=>c.disabled=false);
        describe();
    }
};
render();
saved.forEach(monitor);
