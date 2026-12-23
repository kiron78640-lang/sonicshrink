// Keep private material in this dialog until a separate, explicit cloud action.
import {api} from './studio-transfer.js';
const tasks={
    summary:'Summarize',classify:'Classify document',correct:'Correct OCR',subtitles:'Translate subtitles',question:'Ask about pages',keywords:'Keywords',hashtags:'Hashtags',
    translate:'Translate',grammar:'Grammar',captions:'Social captions',titles:'Titles',
    prompt:'Image prompt',describe:'Describe an image'
};
const localTasks=['summary','question','keywords','hashtags'];
const words=text=>text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]{2,}/gu)||[];
export function extract(task,text,question){
    const scores=new Map();
    for(const key of words(task==='question'?question:text)){
        if(!['the','this','and','that','are','for','with','was','from','what','does','where','how'].includes(key))
            scores.set(key,(scores.get(key)||0)+1);
    }
    const keys=[...scores.keys()].sort((a,b)=>scores.get(b)-scores.get(a)).slice(0,10);
    if(task==='keywords'||task==='hashtags')return keys.map(w=>task==='hashtags'?'#'+w:w).join(' · ');
    let label='';
    const excerpts=[];
    for(const line of text.split('\n')){
        const page=line.match(/^\[p\. (\d+)\]/);
        if(page)label=page[0]+' ';
        for(const sentence of line.replace(/^\[p\. \d+\]/,'').split(/(?<=[।.!?])\s+/u)){
            if(!sentence.trim())continue;
            const weight=[...new Set(words(sentence))].reduce((n,w)=>n+(scores.get(w)||0),0);
            if(task!=='question'||weight)excerpts.push({weight,value:label+sentence.trim()});
        }
    }
    return excerpts.sort((a,b)=>b.weight-a.weight).slice(0,4).map(x=>x.value).join('\n\n')||'No matching passages. Try a term from the document.';
}
let supported;
export async function providers(){
    if(!supported)supported=fetch(api+'/providers',{cache:'no-store',signal:AbortSignal.timeout(5000)})
        .then(r=>r.ok?r.json():{}).catch(()=>({})).finally(()=>{supported=null;});
    return supported;
}
export function openAssistant(task='summary',initial=''){
    const dialog=document.createElement('dialog');
    dialog.className='creative-studio';
    dialog.innerHTML=`<form>
    <header><strong>✦ AI Studio</strong><button type="button" class="close" aria-label="Close">×</button></header>
    <div class="assist-row">
      <label>Task<select name="task" id="assist-task"></select></label>
      <label>Response language<input name="language" maxlength="50" value="Same as source"></label>
    </div>
    <label>Source text<textarea name="source" rows="6" maxlength="24000" placeholder="Paste text or a transcript"></textarea></label>
    <label>Question<input name="question" maxlength="500" placeholder="Which passage explains…"></label>
    <label>Photo · JPEG, PNG, WebP under 1 MB<input type="file" accept="image/jpeg,image/png,image/webp" name="image"></label>
    <label class="permission"><input type="checkbox" name="cloud" disabled> Allow sending this input through SonicShrink to Google Gemini. Free-tier content may be used to improve Google's products. Avoid private data.</label>
    <small class="hint"></small>
    <button class="start">Run on device</button><button type="button" class="stop" hidden>Cancel</button>
    <small role="status"></small>
    <label>Result<textarea name="result" rows="5" readonly></textarea></label>
    <button type="button" class="copy" disabled>Copy result</button>
    </form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form');
    const {source,question,language,image,cloud,result}=form.elements;
    const pick=form.elements.task;
    const start=form.querySelector('.start'),copy=form.querySelector('.copy'),stop=form.querySelector('.stop');
    const status=form.querySelector('[role=status]'),hint=form.querySelector('.hint');
    for(const [value,label] of Object.entries(tasks))pick.add(new Option(label,value));
    const pdf=document.createElement('input');
    pdf.type='file';pdf.accept='application/pdf';pdf.setAttribute('aria-label','Read PDF locally');
    const label=document.createElement('label');
    label.append('Read PDF locally · first 20 pages, 24,000 characters',pdf);
    source.parentElement.before(label);
    const preview=document.createElement('figure');
    preview.className='attachment-preview';preview.hidden=true;
    const thumb=document.createElement('img'),caption=document.createElement('figcaption');
    thumb.alt='Selected photo';thumb.decoding='async';
    preview.append(thumb,caption);image.parentNode.append(preview);
    let photoURL;
    function clearPhoto(){
        preview.hidden=true;thumb.removeAttribute('src');
        if(photoURL)URL.revokeObjectURL(photoURL);
        photoURL=null;
    }
    image.onchange=()=>{
        clearPhoto();
        const photo=image.files[0];
        if(!photo)return;
        if(photo.size>1000000||!['image/jpeg','image/png','image/webp'].includes(photo.type)){
            image.value='';status.textContent='Choose a JPEG, PNG or WebP up to 1 MB.';return;
        }
        status.textContent='';
        caption.textContent=photo.name+' · '+Math.ceil(photo.size/1024)+' KiB';
        thumb.src=photoURL=URL.createObjectURL(photo);
        preview.hidden=false;
    };
    pdf.onchange=async()=>{
        const file=pdf.files[0];
        if(!file||file.size>12*1024**2){status.textContent='Select a PDF under 12 MiB.';return}
        let job;
        pdf.disabled=start.disabled=true;
        source.value='';cloud.checked=false;
        try{
            const base='/vendor/pdfjs-dist@4.10.38/legacy/build/';
            const lib=await import(base+'pdf.min.mjs');
            lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
            job=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,enableXfa:false});
            const doc=await job.promise;let text='';
            for(let i=1;dialog.open&&i<=Math.min(doc.numPages,20)&&text.length<24000;i++){
                const page=await doc.getPage(i);
                const line=(await page.getTextContent()).items.map(o=>o.str).join(' ').trim();
                if(line)text+='[p. '+i+'] '+line+'\n';
                page.cleanup();
            }
            source.value=text.slice(0,24000);
            status.textContent=text?'Review extracted text before sharing.':'No readable text. Use Smart OCR for scans.';
        }catch{status.textContent='Cannot read this PDF. Check encryption and format.'}
        finally{await job?.destroy();pdf.disabled=start.disabled=false;update()}
    };
    pick.value=task;
    source.value=initial.slice(0,24000);
    let controller,ready=false;
    const update=()=>{
        const local=localTasks.includes(pick.value);
        label.hidden=source.parentNode.hidden=pick.value==='describe';
        image.parentNode.hidden=pick.value!=='describe';
        question.parentNode.hidden=pick.value!=='question';
        language.disabled=!ready;
        cloud.parentElement.hidden=!ready;
        start.disabled=pdf.disabled||!!controller||(!local&&!cloud.checked);
        start.textContent=cloud.checked?'Send to Gemini':'Run on device';
        hint.textContent=(ready?'Gemini available with consent. ':'Gemini unavailable. ')+
            (local?'On device uses matching passages and word frequency, in the original language.':'This task requires Gemini.');
    };
    form.onchange=event=>{
        if(event.target!==cloud)cloud.checked=false;
        update();
    };
    form.querySelector('.close').onclick=()=>dialog.close();
    dialog.onclose=()=>{controller?.abort();clearPhoto();dialog.remove();};
    providers().then(info=>{ready=Boolean(info.gemini);cloud.disabled=!ready;update();});
    stop.onclick=()=>controller?.abort();
    copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(result.value);status.textContent='Copied';}
        catch{result.select();status.textContent='Select and copy the text.';}
    };
    form.onsubmit=async e=>{
        e.preventDefault();
        if(start.disabled)return;
        const task=pick.value,photo=image.files[0],text=task==='describe'?'':source.value.trim();
        if(task==='describe'?(!photo||photo.size>1000000):(!text||task==='question'&&!question.value.trim())){
            status.textContent='Check the source and required fields.';return;
        }
        const payload={task,text,question:task==='question'?question.value:'',language:language.value};
        const remote=cloud.checked&&ready;
        controller=new AbortController();
        for(const el of [pick,cloud,source,image,language,question,pdf])el.disabled=true;
        result.value='';copy.disabled=start.disabled=true;stop.hidden=false;
        status.textContent=remote?'Waiting for Gemini…':'Extracting…';
        const local=()=>{
            result.value=extract(task,text,payload.question);
            status.textContent=remote?'Gemini unavailable. Showing on-device extraction.':'On-device extraction';
        };
        try{
            if(!remote){local();return;}
            if(task==='describe'){
                const bytes=new Uint8Array(await photo.arrayBuffer());
                let binary='';
                for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
                payload.image=btoa(binary);
            }
            const response=await fetch(api+'/assist',{method:'POST',headers:{'Content-Type':'application/json'},
              signal:AbortSignal.any([controller.signal,AbortSignal.timeout(50000)]),body:JSON.stringify({...payload,consent:'gemini'})});
            if(!response.ok)throw Error();
            result.value=(await response.json()).answer;
            status.textContent='Gemini · verify details and citations against the source.';
        }catch{
            if(controller.signal.aborted)status.textContent='Cancelled';
            else if(localTasks.includes(task))local();
            else status.textContent='Provider unavailable. No local model for this task.';
        }finally{
            for(const el of [pick,source,image,language,question,pdf])el.disabled=false;
            cloud.checked=false;cloud.disabled=!ready;controller=null;
            stop.hidden=true;copy.disabled=!result.value;update();
        }
    };
    if(!initial)source.autofocus=true;
    update();dialog.showModal();
}
