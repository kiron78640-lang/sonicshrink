(()=>{'use strict';
// Privacy-first routing. Smart mode never uploads based on device hints alone.

/* End of local studio dependencies. */

const $=id=>document.getElementById(id);const paths={merge:'M4 3h9v13H4z M11 8h9v13h-9 M7 7h3',split:'M3 6h8m3 0h7M3 18h8m3 0h7M12 3v18',compress:'M4 4l6 6M4 9V4h5m11 0-6 6m1-6h5v5M4 20l6-6m-6 1v5h5m11 0-6-6m1 6h5v-5',img:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h1',pdf:'M5 2h9l5 5v15H5z M14 2v6h5 M8 13h8 M8 17h8',rotate:'M4 11a8 8 0 1 1 3 7 M4 5v6h6',text:'M4 5h16M12 5v14m-4 0h8',num:'M9 3 7 21m10-18-2 18M4 9h16M3 15h16',trash:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6',organize:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',watermark:'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3zm-2 9 2 2 4-4',blank:'M5 2h9l5 5v15H5zM14 2v6h5M12 11v6M9 14h6'};
const defs={merge:['Merge PDF','Combine PDFs in the selected order.','merge',true],split:['Extract / Split','Keep selected pages or split them into separate PDFs.','split'],compress:['Compress PDF','Optimize the PDF or compress scanned pages.','compress'],imgpdf:['Images to PDF','Turn JPG, PNG or WebP images into one document.','img',true],pdfimg:['PDF to image','Export selected PDF pages as JPG or PNG images.','pdf'],rotate:['Rotate pages','Rotate selected pages without converting them to images.','rotate'],remove:['Remove pages','Delete selected pages from a PDF.','trash'],text:['Extract text','Save text from a searchable PDF as a TXT file.','text'],number:['Page numbers','Add page numbers to a PDF.','num'],organize:['Organize PDF','Reorder or remove pages using simple page cards.','organize'],watermark:['Watermark PDF','Add a custom text watermark to selected pages.','watermark'],blank:['Insert blank page','Insert a blank page before or after the selected page.','blank']};
const icon=k=>`<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const base='https://cdn.jsdelivr.net/npm/';const libs={};let mode='merge',files=[],busy=false,cancelled=false,resultUrl='',revision=0,pageOrder=[],originalOrder=[],orderLoading=false;
const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
function say(s,error=false){$('status').textContent=s;$('status').classList.toggle('error',error)}function stop(){if(cancelled)throw new Error('Cancelled.')}function tick(){return new Promise(r=>setTimeout(r,0))}async function progress(i,n,s){stop();$('progress').value=Math.round(i/Math.max(1,n)*100);say(s);await tick();stop()}
function script(url,name){if(window[name])return Promise.resolve(window[name]);if(!libs[name])libs[name]=new Promise((res,rej)=>{const s=document.createElement('script');const timer=setTimeout(()=>{s.remove();rej(new Error('Library could not load. Check your internet and retry.'))},25000);s.src=url;s.async=true;s.onload=()=>{clearTimeout(timer);window[name]?res(window[name]):rej(new Error('Library unavailable.'))};s.onerror=()=>{clearTimeout(timer);s.remove();rej(new Error('Library could not load. Check your internet and retry.'))};document.head.append(s)}).catch(e=>{delete libs[name];throw e});return libs[name]}
const fallback='https://unpkg.com/';const cdnJobs={};const loadCDN=(path,name)=>{if(window[name])return Promise.resolve(window[name]);if(!cdnJobs[name])cdnJobs[name]=script(base+path,name).catch(()=>script(fallback+path,name)).catch(e=>{delete cdnJobs[name];throw e});return cdnJobs[name]};const lib=()=>loadCDN('pdf-lib@1.17.1/dist/pdf-lib.min.js','PDFLib');const ziplib=()=>loadCDN('jszip@3.10.1/dist/jszip.min.js','JSZip');
function renderer(){if(!libs.renderer)libs.renderer=import(base+'pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=base+'pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';return m}).catch(()=>import(fallback+'pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=fallback+'pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';return m})).catch(e=>{delete libs.renderer;throw new Error('PDF renderer could not load. Check your internet or browser and retry.')});return libs.renderer}
async function renderDoc(f){const m=await renderer();stop();const task=m.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,enableXfa:false,cMapUrl:base+'pdfjs-dist@4.10.38/cmaps/',cMapPacked:true,standardFontDataUrl:base+'pdfjs-dist@4.10.38/standard_fonts/'});try{return await task.promise}catch(e){await task.destroy().catch(()=>{});throw e}}
const ocrActions=document.createElement('div');
ocrActions.className='actions';
ocrActions.hidden=true;
const transcript=document.createElement('textarea');
transcript.readOnly=true;
transcript.setAttribute('aria-label','Extracted OCR text');
transcript.rows=6;
ocrActions.innerHTML='<button class="btn" type="button" disabled>Copy Text</button><a class="btn" hidden download="recognized.txt">Download .TXT</a><small role="status"></small>';
$('result').append(ocrActions);
const [copyText,txtLink,ocrStatus]=ocrActions.children;
ocrActions.append(transcript);
let recognized='';
function resetOCR(){
    if(txtLink.href)URL.revokeObjectURL(txtLink.href);
    txtLink.removeAttribute('href');
    recognized=transcript.value='';
    txtLink.hidden=copyText.disabled=ocrActions.hidden=true;
}
copyText.onclick=async()=>{
    try {await navigator.clipboard.writeText(recognized);ocrStatus.textContent='Text copied.'}
    catch {ocrStatus.textContent='Clipboard unavailable. Download the text file instead.'}
};
async function prepareOCR(blob,url){
    resetOCR();
    $('download').textContent='Export PDF';
    ocrActions.hidden=false;
    ocrStatus.textContent='Reading recognized text…';
    let doc;
    try {
        doc=await renderDoc(blob);
        const pages=[];
        for(let i=1;i<=doc.numPages;i++){
            if(url!==resultUrl)return;
            pages.push(await readPageText(await doc.getPage(i)));
        }
        if(url!==resultUrl)return;
        recognized=transcript.value=pages.join('\n\n').trim();
        if(!recognized)throw Error();
        txtLink.href=URL.createObjectURL(new Blob([recognized],{type:'text/plain;charset=utf-8'}));
        txtLink.hidden=copyText.disabled=false;
        ocrStatus.textContent='Check recognized text for errors.';
    }catch{
        if(url===resultUrl)ocrStatus.textContent='No readable text found. The PDF is still available.';
    }finally{await doc?.destroy()}
}
async function readPageText(page){
    try{
        const text=await page.getTextContent();
        return text.items.map(x=>x.str===undefined?'':x.str+(x.hasEOL?'\n':' ')).join('').trim();
    }finally{page.cleanup()}
}

// Optional document assistance. PDF.js is imported only after a user action.
const assistant=document.createElement('button');
assistant.className='btn';assistant.type='button';assistant.textContent='Summary & page Q&A';
$('previewBtn').after(assistant);
assistant.onclick=async()=>{
    if(!files.length||busy)return;
    let doc;
    busy=true;cancelled=false;ready();
    try{
        doc=await renderDoc(files[0]);
        let text='',i=0;
        for(;i<Math.min(40,doc.numPages);i++){
            stop();
            say('Reading page '+(i+1)+' of '+doc.numPages);
            text+='[p. '+(i+1)+'] '+(await readPageText(await doc.getPage(i+1))).replace(/\s+/g,' ')+'\n';
            if(text.length>=24000)break;
        }
        stop();
        if(!text.replace(/\[p\. \d+\]/g,'').trim())throw Error('Use OCR first for scanned documents.');
        say('Using up to the first 40 pages and 24,000 characters. Check the source before sharing.');
        window.ssAssist('summary',text.slice(0,24000));
    }catch(e){say(cancelled?'Cancelled':e.message,true);}
    finally{await doc?.destroy();finish();}
};
// Text-only DOCX reflow. Ignore macros, external relationships and embedded files.
// Read only the document part with a bounded decompression stream.
async function wordText(file){
    if(file.size>5*1024*1024)throw Error('Choose a DOCX under 5 MB.');
    const zip=await (await ziplib()).loadAsync(file);
    const part=zip.file('word/document.xml');
    if(!part)throw Error('No document text.');
    const xml=await new Promise((resolve,reject)=>{
        let text='';
        const stream=part.internalStream('string');
        stream.on('data',chunk=>{
            if(text.length+chunk.length>2000000){stream.pause();reject(Error('Document too large.'));return;}
            text+=chunk;
        }).on('error',reject).on('end',()=>resolve(text)).resume();
    });
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported document.');
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    const paragraphs=[...doc.getElementsByTagNameNS('*','p')].map(p=>
        [...p.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join(''));
    const text=paragraphs.join('\n').trim();
    if(!text||text.length>50000)throw Error('Use a text document up to 50,000 characters.');
    return text;
}
const word=document.createElement('button');
word.type='button';word.className='btn';word.textContent='Word to PDF · text only';
const picker=document.createElement('input');
picker.type='file';picker.accept='.docx';picker.hidden=true;
const wordStatus=document.createElement('small');
wordStatus.setAttribute('role','status');
$('tools').after(word,picker,wordStatus);
word.onclick=()=>picker.click();
picker.onchange=async()=>{
    const file=picker.files[0];if(!file)return;
    picker.value='';word.disabled=true;wordStatus.textContent='Reading document…';
    try{
        const text=await wordText(file);
        const preview=document.createElement('dialog');
        preview.className='creative-studio';
        preview.innerHTML='<strong>Word to PDF</strong><p>Text only. Choose Save as PDF in the print dialog. Original layout, images and formatting are omitted.</p><button class="btn">Print / save PDF</button> <button class="btn">Close</button><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>';
        preview.querySelector('pre').textContent=text;
        preview.querySelector('button').onclick=()=>{
            const frame=document.createElement('iframe');
            frame.style.cssText='position:fixed;width:1px;height:1px;border:0';
            preview.append(frame);
            const target=frame.contentDocument;
            target.title='Document';
            target.body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font:12pt/1.6 sans-serif';
            target.body.textContent=text;
            frame.contentWindow.onafterprint=()=>frame.remove();
            frame.contentWindow.print();
        };
        preview.querySelector('button:last-of-type').onclick=()=>preview.close();
        preview.onclose=()=>preview.remove();
        document.body.append(preview);preview.showModal();wordStatus.textContent='';
    }catch{wordStatus.textContent=' Cannot read this DOCX. Use a plain text document under 5 MB and 50,000 characters.';}
    finally{word.disabled=false;}
};

function clearResult(keepPreview=false){resetOCR();if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl='';$('download').removeAttribute('href');$('result').hidden=true;if(keepPreview===true)return;$('preview').hidden=true;$('canvas').width=$('canvas').height=1}
function ready(){ assistant.hidden=mode==='unlock'||mode==='imgpdf'||!files.length;assistant.disabled=busy; pdfEngine.refresh();$('pdfCloud').disabled=busy;$('run').disabled=busy||(cloudOnly.has(mode)&&!$('pdfConsent').checked)||files.length<(mode==='merge'?2:1);$('previewBtn').hidden=mode==='unlock';$('previewBtn').disabled=busy||mode==='unlock'||!files.length||mode==='imgpdf';$('clear').disabled=busy;$('file').disabled=busy;$('fileSummary').hidden=!files.length;$('fileSummary').textContent=files.length+' file'+(files.length===1?'':'s')+' · '+bytes(files.reduce((n,f)=>n+f.size,0));if(mode==='merge'&&files.length===1)$('fileSummary').textContent+=' · Add one more PDF to merge';if(mode==='organize')$('run').disabled=busy||orderLoading||!pageOrder.length;renderOrder();document.querySelectorAll('#tools button,#pdfCloudChoice button,#pdfConsent,#options input,#options select,#cloudOptions select,#cloudOptions input,#pdfCloud').forEach(e=>e.disabled=busy);$('cancel').hidden=!busy;renderFiles() }
function renderFiles(){const host=$('files');host.replaceChildren();files.forEach((f,i)=>{const row=document.createElement('div');row.className='file';const info=document.createElement('div');info.className='file-info';const name=document.createElement('strong');name.textContent=f.name;const size=document.createElement('small');size.textContent=bytes(f.size);info.append(name,size);const acts=document.createElement('div');acts.className='file-actions';for(const [label,txt,disabled,fn] of [['Move up','↑',i===0,()=>{[files[i-1],files[i]]=[files[i],files[i-1]]}],['Move down','↓',i===files.length-1,()=>{[files[i+1],files[i]]=[files[i],files[i+1]]}],['Remove','×',false,()=>files.splice(i,1)]]){const b=document.createElement('button');b.type='button';b.textContent=txt;b.setAttribute('aria-label',label+' '+f.name);b.disabled=busy||disabled;b.onclick=()=>{fn();clearPermission();revision++;clearResult();ready();if(mode==='organize')prepareOrder();say(files.length?'Files ready.':'Choose files to begin.')};acts.append(b)}row.append(info,acts);host.append(row)})}
const rangeField='<label class="field">Pages<input id="pages" placeholder="All pages" autocomplete="off"><small>Enter page numbers or ranges, e.g. 1, 3-5. Blank = all pages.</small></label>';
const opts={merge:'',split:rangeField+'<label class="field">Output<select id="splitType"><option value="one">One PDF with selected pages</option><option value="zip">One PDF per page (ZIP)</option></select></label>',compress:'<label class="field">Compression method<select id="compression"><option value="optimize">Optimize – keep text</option><option value="balanced">Balanced</option><option value="extreme">Smallest file</option><option value="high">Higher quality</option><option value="raster">Scanned PDF – smaller images</option></select></label><div id="qualityWrap" hidden><label class="field">Image quality <output id="qualityVal">65%</output><input type="range" id="quality" min="30" max="90" value="65"></label><label class="field">Resolution<select id="resolution"><option value="1200">Compact (1200 px)</option><option value="1600" selected>Balanced (1600 px)</option><option value="2200">High (2200 px)</option></select></label></div>',imgpdf:'<label class="field">Page size<select id="paper"><option value="a4">A4</option><option value="letter">US Letter</option><option value="fit">Match each image</option></select></label><label class="field">Orientation<select id="orient"><option value="auto">Automatic</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>',pdfimg:rangeField+'<label class="field">Image format<select id="imageFormat"><option value="jpeg">JPG – smaller files</option><option value="png">PNG – lossless image</option></select></label><label class="field">Image resolution<select id="resolution"><option value="1200">Compact</option><option value="1600" selected>Balanced</option><option value="2200">High</option></select></label>',rotate:rangeField+'<label class="field">Rotation<select id="angle"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° counter-clockwise</option></select></label>',remove:rangeField.replace('All pages','e.g. 2, 4-6').replace('Blank = all pages.','Enter at least one page to remove.'),text:rangeField,number:'<label class="field">Position<select id="position"><option value="center">Bottom center</option><option value="right">Bottom right</option><option value="left">Bottom left</option></select></label>'};
opts.organize='';opts.watermark=rangeField+'<label class="field">Watermark text<input id="markText" type="text" maxlength="70" placeholder="e.g. CONFIDENTIAL"></label><label class="field">Opacity<input type="range" id="markOpacity" min="10" max="75" value="25"><output id="markVal">25%</output></label>';opts.blank='<label class="field">Page number<input id="blankPage" type="number" min="1" value="1"></label><label class="field">Insert<select id="blankWhere"><option value="after">After this page</option><option value="before">Before this page</option></select></label>';
const notices={merge:'PDF page content is copied. Interactive forms, bookmarks and digital signatures may not survive merging.',split:'Page content is copied to a new PDF. Bookmarks, forms and digital signatures may not survive.',compress:'Optimization may not reduce every PDF. Image-based compression is lossy and removes selectable text, links, forms and accessibility tags.',imgpdf:'Images are fitted inside pages without cropping. Large images are resized to a maximum of 3000 px per side.',pdfimg:'One page produces a JPG or PNG. Multiple pages are packaged into a ZIP. Maximum 60 pages per job.',rotate:'Rotation preserves page content. Editing invalidates any digital signature.',remove:'Keep a backup of your original PDF. At least one page must remain.',text:'Extracts embedded text, not OCR. Scanned pages without a text layer may be blank.',number:'Adds visible page numbers near the bottom edge. They may overlap existing footers or appear sideways on already rotated pages.'};
notices.organize='Page cards refer to original page numbers. At least one page must remain. Forms, bookmarks and signatures may not survive.';notices.watermark='Adds a visible text overlay; not a security feature. Basic Latin text is supported.';notices.blank='The blank page matches the selected page size and rotation.';
Object.assign(defs,{
reverse:['Reverse PDF','Reverse the order of all pages.','merge'],
odd:['Odd or even pages','Keep one set of pages for printing.','pdf'],
docx:['PDF to Word','Export selectable text as an editable DOCX.','text']});
opts.reverse='';opts.odd='<label class="field">Keep<select id="parity"><option value="1">Odd pages</option><option value="0">Even pages</option></select></label>';opts.docx=rangeField;
notices.reverse=notices.odd='Page copies can lose interactive forms or bookmarks. Keep your original.';
notices.docx='Text only. Images and layout are omitted. For scans, use OCR first.';
const cloudOnly = new Set(['lock','unlock','ocr','repair']);
const sensitive = () => mode==='lock'||mode==='unlock';
Object.assign(paths,{
  batch:'M5 3h10l4 4v14H5z M5 12h3m3 0h2m3 0h3 M15 3v4h4',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  unlock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3',
  ocr:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5 M7 8h10m-5 0v9m-3 0h6',
  repair:'M5 3h10l4 4v14H5z M12 9v8 M8 13h8'
});
Object.assign(defs,{
  batch:['Batch split','Split the whole document into groups of pages and download a ZIP.','batch'],
  lock:['Lock PDF','Add a new password to an unprotected PDF.','lock'],
  unlock:['Unlock PDF','Enter the current password for a PDF you are authorized to edit.','unlock'],
  repair:['Repair PDF','Try rebuilding a damaged document. Keep the original.','repair'],
  ocr:['Scanned PDF OCR','Add searchable text to scanned pages in a PDF.','ocr']
});
for(const k of cloudOnly){opts[k]='';notices[k]=defs[k][1]}
opts.batch='<label class="field">Pages per PDF<input type="number" value="1" min="1" max="200" step="1" id="localStep"></label>';
notices.batch='Local ZIP • Up to 60 parts. Page copies may lose forms or signatures.';
const cloudModes = new Set(['batch','merge','compress','pdfimg','text','rotate','split',...cloudOnly]);
let cloudJob = null;
const cloudHints = {
  merge:'Merge 2–4 PDFs in the order above.',
  compress:'Choose a compression level or optimize without changing the image quality.',
  pdfimg:'Export one page as a JPG or PNG. Use local mode to export multiple pages.',
  split:'Save a range of up to 200 consecutive pages as one PDF. Use Batch split to create a ZIP.',
  rotate:'Rotate all pages. Use local mode to rotate selected pages.',
  text:'Extract existing text from all pages. For scanned documents, choose Scanned PDF OCR.',
  batch:'The last group may contain fewer pages. The ZIP contains PDF files in page order.',
  lock:'Use 4–64 printable ASCII characters without spaces. Use a unique password and keep a copy of it.',
  unlock:'Use the current password, 1–64 printable ASCII characters without spaces. Only unlock documents you have permission to change.',
  repair:'The server tries to rebuild a readable PDF. Recovery is not guaranteed. Check forms, links and signatures.',
  ocr:'Scanned pages get a text layer. Pages that already have text are skipped. Check the result for recognition errors.'
};
function smartPdfParams(){
  // Suggest upload only if it can preserve the user's current local settings.
  if(mode==='batch'){
    const step=Number($('localStep')?.value);
    return Number.isInteger(step)&&step>=1&&step<=200?{action:'split',pagesPerFile:String(step)}:null;
  }
  if(mode==='merge' && files.length>=2 && files.length<=4)return {};
  if(mode==='compress' && ['balanced','extreme','high'].includes($('compression')?.value))return {action:'compress',quality:$('compression').value};
  if(mode==='compress' && $('compression')?.value==='optimize')return {action:'optimize'};
  if(mode==='rotate' && !$('pages')?.value.trim())return {action:'rotate',angle:$('angle').value};
  if(mode==='text' && !$('pages')?.value.trim())return {action:'text'};
  if(mode==='split' && $('splitType')?.value==='one'){
    const m=/^([1-9]\d{0,3})(?:\s*-\s*([1-9]\d{0,3}))?$/.exec($('pages').value.trim());
    if(m && +(m[2]||m[1])>=+m[1] && +(m[2]||m[1])-m[1]<200) return {action:'extract',from:m[1],to:m[2]||m[1]};
  }
  if(mode==='pdfimg' && /^[1-9]\d{0,3}$/.test($('pages').value.trim()) && $('resolution').value!=='2200'){
    return {action:'image',page:$('pages').value.trim(),format:$('imageFormat').value==='jpeg'?'jpg':'png',resolution:$('resolution').value};
  }
  return null;
}
const pdfEngine=ssHybrid.mount('pdfCloudChoice','pdfCloud','PDF',()=>{
  const params=smartPdfParams();
  if(params?.action==='compress')return {cloud:true,required:true,note:'Starting will upload your file for processing.'};
  const ok=!!params;
  return {...ssHybrid.suggest(files,'pdf',mode==='merge'?12:25,ok),supported:ok,ready:!!files.length};
}, (useCloud)=>{
  if(!busy){$('run').dataset.upload=useCloud?'yes':'no';$('run').textContent=(useCloud&&cloudModes.has(mode)?'Upload & ':'')+defs[mode][0];}
});
const refreshPdf=()=>{if(!busy)pdfEngine.refresh();};
navigator.connection?.addEventListener?.('change',refreshPdf);
for(const event of ['offline','online'])window.addEventListener(event,refreshPdf);
$('options').addEventListener('input',()=>pdfEngine.refresh());
function wipePasswords(){
  for (const id of ['pdfPass','pdfConfirm']) if($(id)) $(id).value='';
}
function clearPermission(){
  $('pdfConsent').checked=false;
  wipePasswords();
}
function pdfUseCloud(){return cloudModes.has(mode)&&$('pdfCloud').checked;}
function renderPdfCloud(reset=false){
  if(reset) {pdfEngine.reset(cloudOnly.has(mode));clearPermission()}
  $('pdfCloudChoice').hidden=!cloudModes.has(mode);
  const on=pdfUseCloud();
  $('options').hidden=on;
  $('cloudOptions').hidden=!on;
  $('cloudOptions').replaceChildren();
  $('consentRow').hidden=!cloudOnly.has(mode);
  $('consentText').textContent=sensitive()?'I agree to send this PDF and its password to the Oracle server for this operation.':'I agree to upload this PDF to the Oracle server for processing.';
  $('pdfCloudLimit').textContent=(mode==='merge'?'2–4 PDFs.':'One PDF.')+
    (sensitive()?' Password jobs do not retry automatically.':' Uploads full files on start. May retry twice.');
  $('notice').textContent=on ? cloudHints[mode] : notices[mode];
  $('tool-desc').textContent=on && !cloudOnly.has(mode) ? 'Cloud processing · '+(mode==='merge'?'2–4 files':'Single file') : defs[mode][1];
  if(!on)return;
  function addField(title,id,markup) {
    const label=document.createElement('label');
    label.className='field';label.htmlFor=id;label.textContent=title;
    const control=document.createElement('div');
    control.innerHTML=markup;
    const element=control.firstElementChild;
    element.id=id;label.append(element);
    $('cloudOptions').append(label);
  }
  const page='<input type="number" min="1" max="9999" value="1" inputmode="numeric">';
  if(mode==='compress') addField('Compression','cloudQuality','<select><option value="balanced">Balanced</option><option value="extreme">Smallest file</option><option value="high">Higher quality</option><option value="optimize">Optimize streams</option></select>');
  if(mode==='rotate') addField('All pages','cloudAngle','<select><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° counterclockwise</option></select>');
  if(mode==='split'){
    addField('First page','cloudFrom',page);
    addField('Last page','cloudTo',page);
  }
  if(mode==='pdfimg'){
    addField('Page','cloudPage',page);
    addField('Format','cloudFormat','<select><option value="png">PNG</option><option value="jpg">JPG</option></select>');
    addField('Longest side','cloudResolution','<select><option>800</option><option selected>1200</option><option>1600</option><option>2000</option></select>');
  }
  if(mode==='batch')addField('Pages per file (1–200)','cloudStep','<input type="number" min="1" max="200" value="1" inputmode="numeric">');
  if(mode==='ocr')addField('Document language','cloudLang','<select><option value="eng">English</option><option value="ben">বাংলা + English</option><option value="hin">हिन्दी + English</option></select>');
  if(mode==='ocr'&&typeof fetch==='function'){
 const field=$('cloudLang'),labels={'tam': 'தமிழ்', 'tel': 'తెలుగు', 'mar': 'मराठी', 'guj': 'ગુજરાતી', 'urd': 'اردو', 'fra': 'Français', 'spa': 'Español', 'deu': 'Deutsch', 'ara': 'العربية'};
 fetch(sonicApiOrigin+(document.querySelector('meta[name="sonic-preview"]')?'/v1/health':'/'),{cache:'no-store',credentials:'same-origin'}).then(r=>r.json()).then(j=>{
 if(!field||field!==$('cloudLang'))return;
 for(const [code,label] of Object.entries(labels))if(j.ocrLanguages?.includes(code))field.add(new Option(label+' + English',code));
 }).catch(()=>{});
 }
 if(sensitive()){
    const code='<input type="password" autocomplete="'+(mode==='lock'?'new-password':'off')+'" spellcheck="false" autocorrect="off" autocapitalize="none" maxlength="64">';
    addField(mode==='lock'?'New password':'Current password','pdfPass',code);
    if(mode==='lock') addField('Confirm password','pdfConfirm',code);
  }
}
function pdfParams(){
  const value=id=>$(id).value;
  const number=id=>{if(!value(id))throw Error('Enter the page number.');return value(id)};
  switch(mode) {
    case 'merge':return {};
    case 'batch':return {action:'split',pagesPerFile:number('cloudStep')};
    case 'ocr':return {action:'ocr',lang:value('cloudLang')};
    case 'repair':return {action:'repair'};
    case 'lock':
    case 'unlock':{
      const key=value('pdfPass');
      if(mode==='lock' && key!==value('pdfConfirm'))throw Error('Passwords do not match.');
      return {action:mode,password:key};
    }
    case 'text':return {action:'text'};
    case 'split':return {action:'extract',from:number('cloudFrom'),to:number('cloudTo')};
    case 'compress':return value('cloudQuality')==='optimize'?{action:'optimize'}:{action:'compress',quality:value('cloudQuality')};
    case 'rotate':return {action:'rotate',angle:value('cloudAngle')};
    case 'pdfimg':return {action:'image',page:number('cloudPage'),format:value('cloudFormat'),resolution:value('cloudResolution')};
    default:throw Error('Use local mode for this tool.');
  }
}
$('pdfCloud').onchange=()=>{
  clearResult();
  $('progress').hidden=true;
  renderPdfCloud();
  say(pdfUseCloud()?'Cloud selected. Files upload only when you start.':pdfEngine.mode==='smart'?'Auto processing selected.':'Local processing selected.');
};
$('cloudOptions').oninput=()=>{if(!busy){clearResult();$('progress').hidden=true;say('Settings updated.')}};
async function processCloudPdf(settings=null){
  stop();
  cloudJob = new AbortController();
  try{
    const api=ssBundledApi;
    stop();
    const params=settings??pdfParams();
    wipePasswords();
    const result=await api.processMedia({
      endpoint:mode==='merge'?'/merge-pdf':'/process-pdf', files:files.slice(), params, signal:cloudJob.signal, maxRetries:settings||sensitive()?0:2,
      onStatus:message=>{ $('progress').removeAttribute('value');say(message); },
      onProgress:({stage,percent})=>{
        if(cancelled) return;
        if(stage==='processing'){ $('progress').removeAttribute('value');say('Upload complete. Processing on Oracle…'); }
        else if(percent==null){$('progress').removeAttribute('value');say('Downloading…');}else if(stage==='uploading'||stage==='downloading'){
          $('progress').value=percent;
          say((stage==='uploading'?'Uploading':'Downloading')+' · '+percent+'%');
        }
      }
    });
    stop();
    const ext=result.filename.split('.').pop();
    const tag=mode==='merge'?'merged':params.action;
    saveResult(result.blob,'sonicshrink-'+tag+'.'+ext,result.blob.type,'Oracle Cloud');
  }finally{cloudJob=null;clearPermission();}
}

async function runPdfTool(auto){
  stop();
  if(pdfUseCloud()) {
    if(cloudOnly.has(mode) && !$('pdfConsent').checked) throw Error('Allow the upload before starting.');
    return processCloudPdf();
  }
  if(auto && cloudModes.has(mode) && pdfEngine.candidate()){
    const params=smartPdfParams();
    if(params){
      if(pdfEngine.choose().required)return processCloudPdf(params);
      cloudJob=new AbortController();
      let ok=false;
      try{ok=pdfEngine.mode==='cloud'||ssHybrid.weak()||await ssHybrid.available(cloudJob.signal,false,mode==='compress');}
      finally{cloudJob=null}
      stop();
      if(ok){
        try{return await processCloudPdf(params);}
        catch(e){
          if(pdfEngine.mode==='cloud' || ssHybrid.weak() || cancelled || (![429,502,503,504].includes(e.status)&&!['NETWORK','TIMEOUT'].includes(e.code)))throw e;
          say('Cloud unavailable. Finishing locally after the upload attempt.');
        }
      }
      ssHybrid.pauseCloud();
      stop();
    }
  }
  if(ssHybrid.weak() && files.reduce((n,f)=>n+f.size,0)*6>(navigator.deviceMemory||1)*64*1048576)throw Error('This operation needs more memory. Try fewer pages or files.');
  return processResponsive();
}
$('pdfConsent').addEventListener('change',()=>ready());

function setMode(k,keep=false){if(busy)return;document.body.dataset.pdfTool=k;cancelled=false;const compatible=mode!=='imgpdf'&&k!=='imgpdf';files=keep&&compatible?(defs[k][3]?files:files.slice(0,1)):[];mode=k;pageOrder=[];originalOrder=[];orderLoading=false;revision++;clearResult();$('file').value='';$('file').accept=k==='imgpdf'?'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp':'.pdf,application/pdf';$('file').multiple=!!defs[k][3];$('file').setAttribute('aria-label',k==='imgpdf'?'Select image files':'Select PDF files');$('tool-title').textContent=defs[k][0];$('tool-desc').textContent=defs[k][1];$('choose').textContent=k==='imgpdf'?'Choose images':defs[k][3]?'Choose PDF files':'Choose a PDF';$('run').textContent=defs[k][0];$('options').innerHTML=opts[k];$('notice').textContent=notices[k];renderPdfCloud(true);document.querySelectorAll('#tools button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===k)));if(k==='compress'){$('compression').onchange=()=>{$('qualityWrap').hidden=$('compression').value!=='raster';clearResult();warm()};$('quality').oninput=()=>{$('qualityVal').textContent=$('quality').value+'%'}}if(k==='watermark')$('markOpacity').oninput=()=>{$('markVal').textContent=$('markOpacity').value+'%'};$('options').oninput=()=>{if(!busy)clearResult()};$('progress').hidden=true;ready();say(files.length?'Files ready.':'Choose files to begin.');if(files.length)warm()}
function add(list){if(busy)return;cancelled=false;const arr=[...list];if(!arr.length)return;const valid=arr.every(f=>f.size>0&&( mode==='imgpdf'?/\.(jpe?g|png|webp)$/i.test(f.name)||['image/jpeg','image/png','image/webp'].includes(f.type):/\.pdf$/i.test(f.name)||f.type==='application/pdf'));if(!valid){say('Please select supported '+(mode==='imgpdf'?'JPG, PNG or WebP images.':'PDF files.'),true);return}const next=defs[mode][3]?[...files,...arr]:[arr[0]];if(next.length>40){say('Maximum 40 files per job. Try a smaller batch.',true);return}files=next;clearPermission();revision++;clearResult();ready();say(mode==='merge'&&files.length===1?'PDF selected. Add another PDF to merge, or choose a different tool.':files.length+' file'+(files.length===1?'':'s')+' ready.');warm()}
function warm(){if(!files.length||pdfUseCloud()||pdfEngine.candidate())return;if(mode==='organize'){prepareOrder();return}const raster=mode==='compress'&&$('compression')?.value==='raster';if(['pdfimg','text','docx'].includes(mode)||raster)renderer().catch(()=>{});if(mode==='imgpdf'||raster||!window.Worker)lib().catch(()=>{})}
let orderPage=0;
// Keep only a small window of rasterized pages, never a second full-size document.
let dragPage=null,orderFile=null,painting=false;
const undoPages=[],redoPages=[],miniatures=new Map();
const undoOrder=document.createElement('button'),redoOrder=document.createElement('button');
for(const [control,title,from,to] of [[undoOrder,'Undo',undoPages,redoPages],[redoOrder,'Redo',redoPages,undoPages]]){
    control.type='button';control.className='btn';control.textContent=title;
    control.onclick=()=>{
        if(busy||!from.length)return;
        to.push(pageOrder.slice());pageOrder=from.pop();clearResult();ready();
    };
    $('resetOrder').before(control);
}
function rememberOrder(){
    undoPages.push(pageOrder.slice());
    if(undoPages.length>30)undoPages.shift();
    redoPages.length=0;
}
function mountMini(tile,canvas){
    canvas.setAttribute('aria-hidden','true');
    tile.prepend(canvas);
}
async function paintOrder(){
    const file=orderFile;
    if(painting||busy||!file||file.size>8*1024*1024||navigator.deviceMemory<=2)return;
    const pending=()=>Array.from($('pageTiles').querySelectorAll('.page-tile')).find(t=>!t.querySelector('canvas'));
    if(!pending())return;
    painting=true;
    let doc;
    try{
        doc=await renderDoc(file);
        while(orderFile===file&&mode==='organize'&&!busy){
            const tile=pending();
            if(!tile)break;
            const number=Number(tile.dataset.page);
            const {c}=await renderPage(doc,number,112);
            if(file!==orderFile||!tile.isConnected)break;
            miniatures.set(number,c);mountMini(tile,c);
        }
    }catch{/* The numbered controls remain usable if the renderer rejects a file. */}
    finally{
        await doc?.destroy().catch(()=>{});
        painting=false;
        if(file!==orderFile)paintOrder();
    }
}
function pageDrag(tile,index){
    tile.draggable=!busy;
    tile.ondragstart=e=>{
        if(busy||e.target.closest('button')){e.preventDefault();return}
        dragPage=tile;
        tile.dataset.index=index;
        e.dataTransfer.effectAllowed='move';
        e.dataTransfer.setData('text/plain',String(index));
    };
    tile.ondragover=e=>{
        if(!dragPage?.isConnected||busy)return;
        e.preventDefault();tile.classList.add('drop-page');
    };
    tile.ondragleave=()=>tile.classList.remove('drop-page');
    tile.ondragend=()=>{dragPage=null;document.querySelectorAll('.drop-page').forEach(n=>n.classList.remove('drop-page'))};
    tile.ondrop=e=>{
        if(!dragPage?.isConnected||busy)return;
        e.preventDefault();e.stopPropagation();
        const from=Number(dragPage.dataset.index);
        dragPage=null;
        rememberOrder();
        const [page]=pageOrder.splice(from,1);
        pageOrder.splice(index,0,page);
        clearResult();ready();
    };
}
function renderOrder(){
    const next=mode==='organize'?files[0]:null;
    if(orderFile!==next){
        orderFile=next;miniatures.clear();undoPages.length=redoPages.length=0;
    }
    undoOrder.disabled=busy||!undoPages.length;
    redoOrder.disabled=busy||!redoPages.length;
    const host=$('pageTiles');$('pagePicker').hidden=mode!=='organize'||!files.length;host.replaceChildren();$('resetOrder').disabled=busy||orderLoading||!originalOrder.length;if(mode!=='organize')return;if(orderLoading){host.textContent='Reading page count…';return}if(files.length&&!originalOrder.length){const retry=document.createElement('button');retry.type='button';retry.className='btn';retry.textContent='Retry reading pages';retry.onclick=prepareOrder;host.append(retry);return}orderPage=Math.max(0,Math.min(orderPage,Math.ceil(pageOrder.length/20)-1));
if(pageOrder.length>20){
 const controls=document.createElement('div');
 controls.style.gridColumn='1/-1';
 for(const direction of [-1,1]){
  const button=document.createElement('button');
  button.type='button';button.className='btn';button.textContent=direction===1?'Next 20':'Previous 20';
  button.disabled=busy||(direction<0?!orderPage:(orderPage+1)*20>=pageOrder.length);
  button.onclick=()=>{orderPage+=direction;renderOrder()};controls.append(button);
 }
 host.append(controls);
}
pageOrder.slice(orderPage*20,orderPage*20+20).forEach((page,offset)=>{const i=orderPage*20+offset;const tile=document.createElement('div');tile.className='page-tile';pageDrag(tile,i);tile.dataset.page=page;if(miniatures.has(page))mountMini(tile,miniatures.get(page));const t=document.createElement('strong');t.textContent='Page '+(page+1);const a=document.createElement('div');a.className='file-actions';for(const [txt,label,disabled,fn] of [['↑','Move page '+(page+1)+' earlier',i===0,()=>[pageOrder[i-1],pageOrder[i]]=[pageOrder[i],pageOrder[i-1]]],['↓','Move page '+(page+1)+' later',i===pageOrder.length-1,()=>[pageOrder[i+1],pageOrder[i]]=[pageOrder[i],pageOrder[i+1]]],['×','Remove page '+(page+1),pageOrder.length===1,()=>pageOrder.splice(i,1)]]){const b=document.createElement('button');b.type='button';b.textContent=txt;b.setAttribute('aria-label',label);b.disabled=busy||disabled;b.onclick=()=>{rememberOrder();fn();clearResult();ready()};a.append(b)}tile.append(t,a);host.append(tile)});
    for(const key of miniatures.keys())if(!pageOrder.slice(orderPage*20,orderPage*20+20).includes(key))miniatures.delete(key);
    paintOrder();
}
async function prepareOrder(){if(busy)return;orderPage=0;cancelled=false;const r=revision;pageOrder=[];originalOrder=[];orderLoading=!!files.length;ready();if(!files.length)return;try{const P=await lib();const d=await loadPdf(P,files[0]);if(r!==revision)return;const n=d.getPageCount();if(n>300)throw new Error('Organize up to 300 pages at once. Split larger documents first.');pageOrder=Array.from({length:n},(_,i)=>i);originalOrder=[...pageOrder];say(n+' pages ready to organize.')}catch(e){if(r===revision)say(e.message||'Cannot read pages.',true)}finally{if(r===revision){orderLoading=false;ready()}}}
$('resetOrder').onclick=()=>{rememberOrder();pageOrder=[...originalOrder];clearResult();ready()};
function pageList(n,required=false){const str=$('pages')?.value.trim()||'';if(!str){if(required)throw new Error('Enter pages to remove.');return Array.from({length:n},(_,i)=>i)}const out=[],seen=new Set();for(const part of str.split(',')){const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw new Error('Use page numbers or ranges such as 1, 3-5.');const a=+m[1],b=+(m[2]||m[1]);if(a<1||b<a||b>n)throw new Error('Page range must be between 1 and '+n+'.');for(let i=a;i<=b;i++)if(!seen.has(i-1)){seen.add(i-1);out.push(i-1)}}return out}
function saveResult(data,name,type,extra=''){stop();const blob=data instanceof Blob?data:new Blob([data],{type});resultUrl=URL.createObjectURL(blob);$('download').href=resultUrl;$('download').download=name;$('download').textContent='Download '+name.split('.').pop().toUpperCase();$('resultInfo').textContent=name+' · '+bytes(blob.size)+(extra?' · '+extra:'');$('result').hidden=false;$('progress').value=100;if(mode==='ocr')prepareOCR(blob,resultUrl);say('Finished. Your file is ready.');if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>$('result').scrollIntoView({block:'nearest'}))}
async function loadPdf(P,f){stop();try{return await P.PDFDocument.load(await f.arrayBuffer())}catch(e){throw new Error('Cannot open '+f.name+'. It may be damaged or password-protected.')}}
const savePdf=d=>d.save({useObjectStreams:true,objectsPerTick:30,addDefaultPage:false});
async function renderPage(doc,i,max){stop();const p=await doc.getPage(i+1);const v=p.getViewport({scale:1});const scale=Math.min(max/Math.max(v.width,v.height),3);const vp=p.getViewport({scale});const c=document.createElement('canvas');c.width=Math.max(1,Math.floor(vp.width));c.height=Math.max(1,Math.floor(vp.height));try{await p.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:vp,background:'white'}).promise;stop();return {c,w:v.width,h:v.height}}catch(e){c.width=c.height=1;throw e}finally{p.cleanup()}}
const canvasBlob=(c,q=.85,format='jpeg')=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('Image export failed.')),'image/'+format,q));
async function imgBytes(f){const url=URL.createObjectURL(f);let c;try{const im=new Image();im.src=url;await im.decode();if(!im.naturalWidth||!im.naturalHeight||im.naturalWidth*im.naturalHeight>50000000)throw new Error('Image is too large to decode safely.');const ratio=Math.min(1,3000/Math.max(im.naturalWidth,im.naturalHeight));c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*ratio));c.height=Math.max(1,Math.round(im.naturalHeight*ratio));const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);return {data:await (await canvasBlob(c,.92)).arrayBuffer(),w:c.width,h:c.height}}finally{URL.revokeObjectURL(url);if(c)c.width=c.height=1}}
async function process(){const src=files[0];const name=src.name.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,80)||'document';const pdf='application/pdf';let doc;
if(['pdfimg','text','docx'].includes(mode)||(mode==='compress'&&$('compression').value==='raster')){const rendering=renderDoc(src);if(mode==='compress')lib().catch(()=>{});doc=await rendering;try{const pages=mode==='compress'?Array.from({length:doc.numPages},(_,i)=>i):pageList(doc.numPages);if(pages.length>(['text','docx'].includes(mode)?200:60))throw new Error('Too many pages for one job. Select a smaller range.');if(['text','docx'].includes(mode)){const chunks=[];for(let j=0;j<pages.length;j++){await progress(j,pages.length,'Reading page '+(pages[j]+1));const p=await doc.getPage(pages[j]+1);chunks.push('--- Page '+(pages[j]+1)+' ---\n'+await readPageText(p))}if(mode==='docx'){
 const texts=chunks.map(x=>x.slice(x.indexOf('\n')+1));
 if(!texts.some(x=>x.trim()))throw Error('No embedded text. Use scanned PDF OCR first.');
 const z=new(await ziplib())();
 z.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 z.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 const xml=x=>x.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const body=texts.map(t=>t.split('\n').map(line=>'<w:p><w:r><w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>').join('')).join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
 z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>');
 return saveResult(await z.generateAsync({type:'uint8array'}),name+'.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document')
}
return saveResult(chunks.join('\n\n'),name+'-text.txt','text/plain;charset=utf-8')}
const raster=mode==='compress';const P=raster?await lib():null;const dest=raster?await P.PDFDocument.create():null;const z=!raster&&pages.length>1?new (await ziplib())():null;let one;const fmt=raster?'jpeg':$('imageFormat').value,ext=fmt==='png'?'png':'jpg';for(let j=0;j<pages.length;j++){await progress(j,pages.length,'Rendering page '+(pages[j]+1)+' of '+doc.numPages);const {c,w,h}=await renderPage(doc,pages[j],+$('resolution').value);let b;try{b=await canvasBlob(c,raster?+$('quality').value/100:.9,fmt)}finally{c.width=c.height=1}if(raster){const im=await dest.embedJpg(await b.arrayBuffer());dest.addPage([w,h]).drawImage(im,{x:0,y:0,width:w,height:h})}else if(z)z.file('page-'+(pages[j]+1)+'.'+ext,b);else one=b}
if(raster){const out=await savePdf(dest);return out.length<src.size?saveResult(out,name+'-compressed.pdf',pdf,Math.round((1-out.length/src.size)*100)+'% smaller; image-only PDF'):saveResult(src,name+'.pdf',pdf,'Compression would increase size; original kept')}
if(z){await progress(pages.length,pages.length,'Packaging images…');return saveResult(await z.generateAsync({type:'blob'}),name+'-'+ext+'.zip','application/zip')}return saveResult(one,name+'-page-'+(pages[0]+1)+'.'+ext,'image/'+fmt);}finally{await doc.destroy().catch(()=>{})}}
const P=await lib();stop();if(mode==='imgpdf'){const d=await P.PDFDocument.create();for(let i=0;i<files.length;i++){await progress(i,files.length,'Adding image '+(i+1));const {data,w,h}=await imgBytes(files[i]);const im=await d.embedJpg(data);let size=$('paper').value==='fit'?[w*.75,h*.75]:$('paper').value==='a4'?[595.28,841.89]:[612,792];if($('paper').value!=='fit'&&($('orient').value==='landscape'||($('orient').value==='auto'&&w>h)))size.reverse();const p=d.addPage(size),margin=$('paper').value==='fit'?0:24;const s=Math.min((size[0]-2*margin)/w,(size[1]-2*margin)/h);p.drawImage(im,{x:(size[0]-w*s)/2,y:(size[1]-h*s)/2,width:w*s,height:h*s})}return saveResult(await savePdf(d),'images-to-pdf.pdf',pdf,files.length+' pages')}
if(mode==='merge'){const d=await P.PDFDocument.create();for(let i=0;i<files.length;i++){await progress(i,files.length,'Merging document '+(i+1));const s=await loadPdf(P,files[i]);for(const p of await d.copyPages(s,s.getPageIndices()))d.addPage(p)}return saveResult(await savePdf(d),'merged.pdf',pdf,d.getPageCount()+' pages')}
const d=await loadPdf(P,src);const count=d.getPageCount();if(!count)throw new Error('This PDF contains no pages.');await progress(1,3,'Processing document…');if(mode==='compress'){const out=await savePdf(d);return saveResult(out.length<src.size?out:await src.arrayBuffer(),name+'-optimized.pdf',pdf,out.length<src.size?Math.round((1-out.length/src.size)*100)+'% smaller':'Already optimized; original kept')}
if(mode==='batch'){
 const step=Number($('localStep').value);
 if(!Number.isInteger(step)||step<1||step>200)throw Error('Choose 1 to 200 pages per PDF.');
 const parts=Math.ceil(count/step);
 if(parts>60)throw Error('Choose a larger group size for 60 parts or fewer.');
 const z=new(await ziplib())();
 let size=0;
 for(let i=0;i<count;i+=step){
   const end=Math.min(i+step,count);
   await progress(i,count,'Saving pages '+(i+1)+'–'+end);
   const part=await P.PDFDocument.create();
   const pages=await part.copyPages(d,Array.from({length:end-i},(_,j)=>i+j));
   for(const page of pages)part.addPage(page);
   const data=await savePdf(part);
   size+=data.byteLength;
   if(size>50*1024*1024)throw Error('ZIP exceeds 50 MiB. Choose a larger group size.');
   z.file('pages-'+(i+1)+'-'+end+'.pdf',data);
 }
 return saveResult(await z.generateAsync({type:'blob'}),name+'-groups.zip','application/zip',parts+' PDFs');
}
if(mode==='split'){const pages=pageList(count);if($('splitType').value==='zip'){if(pages.length>60)throw new Error('Select at most 60 pages for a ZIP.');const z=new(await ziplib())();for(let i=0;i<pages.length;i++){await progress(i,pages.length,'Extracting page '+(pages[i]+1));const p=await P.PDFDocument.create();p.addPage((await p.copyPages(d,[pages[i]]))[0]);z.file('page-'+(pages[i]+1)+'.pdf',await savePdf(p))}return saveResult(await z.generateAsync({type:'blob'}),name+'-pages.zip','application/zip')}const p=await P.PDFDocument.create();for(const page of await p.copyPages(d,pages))p.addPage(page);return saveResult(await savePdf(p),name+'-selected.pdf',pdf,pages.length+' pages')}
if(mode==='reverse'||mode==='odd'){
 const selected=mode==='reverse'?d.getPageIndices().reverse():d.getPageIndices().filter(i=>(i+1)%2===Number($('parity').value));
 if(!selected.length)throw Error('No matching pages.');
 const out=await P.PDFDocument.create();for(const page of await out.copyPages(d,selected))out.addPage(page);
 return saveResult(await savePdf(out),name+'-'+mode+'.pdf',pdf,selected.length+' pages')
}
if(mode==='organize'){const dest=await P.PDFDocument.create();for(const page of await dest.copyPages(d,pageOrder))dest.addPage(page);return saveResult(await savePdf(dest),name+'-organized.pdf',pdf,pageOrder.length+' pages')}
if (mode === 'watermark') {
  const text = $('markText').value.trim();
  if (!text) throw Error('Enter watermark text.');
  const opacity = Number($('markOpacity').value)/100;
  if (/[^ -~]/.test(text)) {
    if (/[\u0980-\u09ff]/.test(text)) {
      const font = new FontFace('SonicBengali','url(/bengali.woff2)');
      document.fonts.add(await font.load());
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = '96px SonicBengali, sans-serif';
    canvas.width = Math.ceil(ctx.measureText(text).width)+40;
    canvas.height = 180;
    ctx.font = '96px SonicBengali, sans-serif';
    ctx.fillStyle = '#524566';
    ctx.fillText(text,20,120);
    const stamp = await d.embedPng(await (await canvasBlob(canvas,1,'png')).arrayBuffer());
    for (const i of pageList(count)) {
      const target = d.getPage(i);
      const box = target.getCropBox();
      const {width,height} = stamp.scaleToFit(box.width*.78,box.height*.2);
      target.drawImage(stamp,{width,height,opacity,x:box.x+(box.width-width)/2,y:box.y+(box.height-height)/2});
    }
  } else {
    const font=await d.embedFont(P.StandardFonts.HelveticaBold);for(const i of pageList(count)){const p=d.getPage(i),box=p.getCropBox(),size=Math.min(44,box.width*.78/font.widthOfTextAtSize(text,1),box.height*.2);p.drawText(text,{x:box.x+(box.width-font.widthOfTextAtSize(text,size))/2,y:box.y+box.height*.5-size/2,size,font,color:P.rgb(.32,.27,.4),opacity:+$('markOpacity').value/100})}
  }
}
if(mode==='blank'){const i=Number($('blankPage').value);if(!Number.isInteger(i)||i<1||i>count)throw new Error('Choose a page between 1 and '+count+'.');const p=d.getPage(i-1);const blank=d.insertPage($('blankWhere').value==='after'?i:i-1,[p.getWidth(),p.getHeight()]);blank.setRotation(p.getRotation())}
if(mode==='rotate'){for(const i of pageList(count)){const p=d.getPage(i);p.setRotation(P.degrees((p.getRotation().angle+Number($('angle').value))%360))}}else if(mode==='remove'){const pages=pageList(count,true);if(pages.length===count)throw new Error('At least one page must remain.');for(const i of pages.sort((a,b)=>b-a))d.removePage(i)}else if(mode==='number'){const font=await d.embedFont(P.StandardFonts.Helvetica);for(let i=0;i<count;i++){const p=d.getPage(i),box=p.getCropBox(),text=String(i+1)+' / '+count,fs=10,tw=font.widthOfTextAtSize(text,fs),pos=$('position').value;const x=pos==='left'?12:pos==='right'?box.width-tw-12:(box.width-tw)/2;p.drawText(text,{x:box.x+Math.max(0,x),y:box.y+12,size:fs,font,color:P.rgb(.25,.25,.35)})}}return saveResult(await savePdf(d),name+'-'+mode+'.pdf',pdf,d.getPageCount()+' pages')}

// Performance V4: isolate parsing, copying, object-stream optimization and ZIP creation.
// This worker receives File objects and a snapshot of option values only; no network upload.
let activePdfWorker=null, cancelPdfWorker=null;
const purePdfModes=new Set(['batch','merge','split','compress','rotate','remove','number','organize','watermark','blank','reverse','odd']);
function workerPdfProcess(){
  const options=Object.fromEntries([...$('options').querySelectorAll('input,select')].map(el=>[el.id,{value:el.value}]));
  const code=`
    let mode,files,pageOrder,options;
    const $=id=>options[id]||null;
    const base='https://cdn.jsdelivr.net/npm/',fallback='https://unpkg.com/';
    let cancelled=false;
    function stop(){if(cancelled)throw Error('Cancelled.');}
    function load(path,name){if(self[name])return self[name];try{importScripts(base+path)}catch(_){try{importScripts(fallback+path)}catch(e){throw Error('PDF library could not load. Check your internet and retry.')}}if(!self[name])throw Error('PDF library unavailable');return self[name]}
    const lib=async()=>load('pdf-lib@1.17.1/dist/pdf-lib.min.js','PDFLib');
    const ziplib=async()=>load('jszip@3.10.1/dist/jszip.min.js','JSZip');
    const bytes=${bytes.toString()};
    const pageList=${pageList.toString()};
    const loadPdf=${loadPdf.toString()};
    const savePdf=d=>d.save({useObjectStreams:true,objectsPerTick:500,addDefaultPage:false});
    async function progress(i,n,s){self.postMessage({type:'progress',pct:Math.min(96,Math.round(i/Math.max(1,n)*100)),message:s})}
    function saveResult(data,name,type,extra=''){const blob=data instanceof Blob?data:new Blob([data],{type});self.postMessage({type:'done',blob,name,mime:type,extra});}
    const process=${process.toString()};
    self.onmessage=async e=>{({mode,files,pageOrder,options}=e.data);try{await lib();self.postMessage({type:'started'});await process()}catch(e){self.postMessage({type:'error',message:e?.message||'PDF processing failed.'})}};
  `;
  let w,u;
  try{u=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));w=new Worker(u);}
  catch(e){if(u)URL.revokeObjectURL(u);return null;}
  activePdfWorker=w;
  return new Promise((resolve,reject)=>{
    let ended=false,started=false,timer;
    function finish(err,data){if(ended)return;ended=true;clearTimeout(timer);w.terminate();URL.revokeObjectURL(u);activePdfWorker=null;cancelPdfWorker=null;if(err)reject(err);else resolve(data);}
    function arm(ms){clearTimeout(timer);timer=setTimeout(()=>finish(Error(started?'PDF processing stalled. Try fewer pages.':'PDF worker could not load its library. Check your internet and retry.')),ms);}
    cancelPdfWorker=()=>finish(Error('Cancelled.'));
    w.onerror=()=>finish(Error('PDF worker failed. Please retry with a smaller file.'));
    w.onmessageerror=()=>finish(Error('PDF worker could not read the result.'));
    w.onmessage=({data})=>{if(cancelled)return finish(Error('Cancelled.'));if(data.type==='started'){started=true;arm(180000);say('Processing PDF in background…');}else if(data.type==='progress'){arm(180000);$('progress').value=data.pct;say(data.message);}else if(data.type==='done'){finish(null,data);}else if(data.type==='error'){finish(Error(data.message));}};
    arm(30000);try{w.postMessage({mode,files,pageOrder,options});}catch(e){finish(e);}
  });
}
async function processResponsive(){
  stop();if((mode==='watermark' && /[^ -~]/.test($('markText').value))||!window.Worker||!purePdfModes.has(mode)||(mode==='compress'&&$('compression').value==='raster'))return process();
  const job=workerPdfProcess();if(!job)return process();
  const data=await job;stop();saveResult(data.blob,data.name,data.mime,data.extra);
}

function begin(){busy=true;cancelled=false;clearResult(true);$('progress').hidden=false;$('progress').value=0;ready();say('Preparing…')}
function finish(){busy=false;ready()}
$('run').onclick=async()=>{if(busy||$('run').disabled)return;const auto=pdfEngine.candidate();if(auto&&$('run').dataset.upload!=='yes'){pdfEngine.refresh();return;}begin();try{await tick();await runPdfTool(auto)}catch(e){say(cancelled?'Cancelled.':(e?.message||'Processing failed.'),!cancelled);$('progress').hidden=true}finally{finish()}};
$('previewBtn').onclick=()=>previewPage(0);
async function previewPage(index){
    if(busy||!files.length)return;
    const file=files[0];
    busy=true;cancelled=false;ready();say('Rendering preview…');
    let doc;
    try{
        doc=await renderDoc(file);
        const {c}=await renderPage(doc,index,navigator.deviceMemory<=2?800:1280);
        if(files[0]!==file)return;
        const canvas=$('canvas'), preview=$('preview');
        canvas.width=c.width;canvas.height=c.height;
        canvas.getContext('2d').drawImage(c,0,0);
        c.width=c.height=1;
        const count=doc.numPages;
        canvas.setAttribute('aria-label','Page '+(index+1)+' of '+count);
        const bar=document.createElement('div');
        bar.className='page-rail';
        const add=(title,i)=>{
            const b=document.createElement('button');
            b.type='button';b.textContent=title;b.disabled=i<0||i>=count;
            if(index===i)b.setAttribute('aria-current','page');
            b.onclick=()=>previewPage(i);
            bar.append(b);
            return b;
        };
        add('‹ Prev',index-1);
        const start=Math.max(0,Math.min(index-1,count-3));
        const pages=[];
        for(let i=start;i<Math.min(start+3,count);i++){
            const b=add(i+1,i);
            b.className='mini-page';
            b.setAttribute('aria-label','Preview page '+(i+1));
            pages.push([i,b]);
        }
        add('Next ›',index+1);
        const jump=document.createElement('form');
        jump.className='page-jump';
        const page=document.createElement('input');
        page.type='number';page.min=1;page.max=count;page.value=index+1;page.required=true;
        page.setAttribute('aria-label','Jump to page');
        const go=document.createElement('button');
        go.textContent='Go';go.type='submit';
        jump.append(page,' / '+count,go);
        jump.onsubmit=e=>{e.preventDefault();if(page.checkValidity())previewPage(page.valueAsNumber-1)};
        const range=$('pages');
        if(range&&!pdfUseCloud()){
            const use=document.createElement('button');
            use.type='button';use.textContent=mode==='remove'?'Mark for removal':'Use page';
            use.onclick=()=>{
                const n=String(index+1),v=range.value.trim();
                if(!v.split(',').map(x=>x.trim()).includes(n))range.value=v?v+', '+n:n;
                range.dispatchEvent(new Event('input',{bubbles:true}));
                say('Selected pages: '+range.value);
            };
            jump.append(use);
        }
        preview.querySelector('.page-jump')?.remove();
        preview.prepend(jump);
        preview.querySelector('.page-rail')?.remove();
        preview.prepend(bar);
        preview.querySelector('.pdf-stage')?.remove();
        const stage=document.createElement('div');
        stage.className='pdf-stage';
        stage.append(canvas);
        const zoom=document.createElement('div');
        zoom.className='pdf-zoom';
        let scale=1;
        for(const [label,step] of [['−',-.25],['Fit',0],['+',.25]]){
            const b=document.createElement('button');
            b.type='button';b.textContent=label;
            b.setAttribute('aria-label',step<0?'Zoom out':step?'Zoom in':'Fit page');
            b.onclick=()=>{
                scale=step?Math.min(3,Math.max(.5,scale+step)):1;
                canvas.style.setProperty('width',scale*100+'%','important');
                readout.textContent=Math.round(scale*100)+'%';
            };
            zoom.append(b);
        }
        const readout=document.createElement('output');readout.textContent='100%';
        zoom.append(readout);
        const rotate=document.createElement('button');
        rotate.type='button';rotate.textContent='Rotate view';
        let turn=0;
        canvas.style.transform='';
        rotate.onclick=()=>{
            turn=(turn+90)%360;
            canvas.style.transform='rotate('+turn+'deg)';
        };
        zoom.append(rotate);
        const toggle=document.createElement('button');
        toggle.type='button';toggle.textContent='Pages';toggle.className='doc-mobile';
        toggle.setAttribute('aria-expanded','true');
        toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(!bar.classList.toggle('folded')));
        zoom.append(toggle);
        const settingsGroup=$(pdfUseCloud()?'cloudOptions':'options');
        if(settingsGroup&&!settingsGroup.hidden&&settingsGroup.children.length){
            const settings=document.createElement('button');
            settings.type='button';settings.textContent='Settings';settings.className='doc-mobile';
            settings.onclick=()=>{
                const dialog=document.createElement('dialog'),close=document.createElement('button');
                dialog.className='pdf-sheet';dialog.setAttribute('aria-label','PDF settings');
                close.type='button';close.className='btn primary';close.textContent='Done';
                const marker=document.createComment('settings');
                settingsGroup.before(marker);
                $('workspace').append(dialog);dialog.append(settingsGroup,close);
                close.onclick=()=>dialog.close();
                dialog.onclose=()=>{marker.replaceWith(settingsGroup);dialog.remove()};
                dialog.showModal();
            };
            zoom.append(settings);
        }
        preview.querySelector('.pdf-zoom')?.remove();
        preview.append(zoom,stage);
        canvas.style.removeProperty('width');
        preview.hidden=false;
        preview.scrollIntoView({block:matchMedia('(max-width:760px)').matches?'start':'nearest'});
        say('Page '+(index+1)+' of '+count);
        for(const [i,b] of pages){
            if(cancelled||files[0]!==file)break;
            const thumb=i===index?canvas:(await renderPage(doc,i,88)).c;
            const mini=document.createElement('canvas');
            const ratio=44/Math.max(thumb.width,thumb.height);
            mini.width=Math.max(1,Math.round(thumb.width*ratio));
            mini.height=Math.max(1,Math.round(thumb.height*ratio));
            mini.getContext('2d').drawImage(thumb,0,0,mini.width,mini.height);
            mini.setAttribute('aria-hidden','true');
            b.prepend(mini);
            if(i!==index)thumb.width=thumb.height=1;
        }
    }catch(e){say(cancelled?'Cancelled.':(e?.message||'Preview failed.'),!cancelled)}
    finally{
        $('progress').hidden=true;
        if(doc)await doc.destroy().catch(()=>{});
        finish();
    }
}
$('cancel').onclick=()=>{cancelled=true;if(cloudJob){cloudJob.abort();say('Cancelled.')}else if(cancelPdfWorker){cancelPdfWorker();say('Cancelled.')}else say('Cancelling after current step…')};$('clear').onclick=()=>setMode(mode);$('file').onchange=()=>{add(Array.from($('file').files||[]));$('file').value=''};$('drop').ondragover=e=>{e.preventDefault();if(!busy)$('drop').classList.add('over')};$('drop').ondragleave=()=>$('drop').classList.remove('over');$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');add(e.dataTransfer.files)};window.addEventListener('pagehide',e=>{cloudJob?.abort();clearPermission();if(!e.persisted&&resultUrl)URL.revokeObjectURL(resultUrl)});function pdfTheme(){const dark=document.documentElement.dataset.theme==='dark';
 $('theme').setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');
 if(window.parent&&window.parent!==window)window.parent.postMessage({sonicTheme:dark?'dark':'light'},location.origin)}
 pdfTheme();$('theme').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;pdfTheme();try{localStorage.setItem('ss_theme',t)}catch(e){}};
const pane=window.frameElement?.dataset.documentPane && parent.ssDocumentPane;
let pdfScroll=0;
window.ssDocumentDirty=()=>!!files.length||!!resultUrl||!!document.querySelector('input[type=password]');
window.ssDocumentView=key=>{
    if(!document.body.classList.contains('pdf-focus'))pdfScroll=scrollY;
    if(key&&defs[key]&&key!==mode)setMode(key,true);
    focusPDF(!!key);
    if(!key)requestAnimationFrame(()=>scrollTo(0,pdfScroll));
};
if(pane){
    window.addEventListener('click',e=>{
        const a=e.target.closest('a[href]');
        if(!a||a.download||a.origin!==location.origin||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();e.stopImmediatePropagation();
        if(busy)return;
        if(a.pathname==='/'&&!a.search)pane.exit();
        else if(a.pathname==='/pdf-studio.html')pane.open(a.hash.slice(1)||new URL(a.href).searchParams.get('tool')||'');
        else parent.location.assign(a.href);
    },true);
    window.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&!document.querySelector('dialog[open]')){e.preventDefault();pane.back()}
    });
}
const back=document.createElement('button');
back.className='btn';
back.textContent='‹ Back';
back.hidden=true;
$('workspace').prepend(back);
function focusPDF(active){
    document.querySelector('.pdf-sheet[open]')?.close();
    document.body.classList.toggle('pdf-focus',active);
    back.hidden=!active;
    window.ssScrollStart({top:0});
}
back.onclick=()=>{
    if(busy)return;
    if(pane)return pane.back();
    if(history.state?.pdfFromLibrary){history.back();return}
    const url=new URL(location.href);url.searchParams.delete('tool');url.hash='';history.replaceState(history.state,'',url);
    focusPDF(false);
    document.querySelector('[data-tool="'+mode+'"]')?.focus();
};
window.ssPDFTools=defs;
const core=['lock','unlock','repair','ocr','compress','merge','split','imgpdf','pdfimg','organize'];const order=[...core,...Object.keys(defs).filter(k=>!core.includes(k))];for(const k of order){const v=defs[k];const b=document.createElement('button');b.type='button';b.className='tool';b.dataset.tool=k;b.innerHTML='<span class="ico">'+icon(v[2])+'</span><span>'+v[0]+'</span>';b.onclick=()=>{if(busy)return;if(pane)return pane.open(k);focusPDF(true);history.pushState({...history.state,pdfFromLibrary:true},'','#'+k);if(k!==mode)setMode(k,true);else if(k==='organize'&&files.length&&!originalOrder.length&&!orderLoading)prepareOrder();if(matchMedia('(max-width:760px)').matches)$('workspace').scrollIntoView({block:'start',behavior:'auto'})};$('tools').append(b)}setMode('compress');
window.ssPdfBusy14=()=>busy;
window.ssImport14=list=>{if(busy)return;focusPDF(true);setMode(list.length>1?'merge':'compress');add(list);$('workspace').scrollIntoView({block:'start'})};
if(!pane&&window.parent&&window.parent!==window){document.querySelectorAll('header a').forEach(a=>a.onclick=e=>{e.preventDefault();if(!busy)window.frameElement?.closest('dialog')?.close()})}

window.addEventListener('hashchange', () => {
  const next = location.hash.slice(1)||new URLSearchParams(location.search).get('tool')||'compress';
  if (busy || !order.includes(next)) {
    history.replaceState(history.state,'','#'+mode);
    return;
  }
  focusPDF(!!location.hash||new URLSearchParams(location.search).has('tool'));
  if (next !== mode) setMode(next,true);
});
const key=location.hash.slice(1)||new URLSearchParams(location.search).get('tool');
if(order.includes(key)){setMode(key);focusPDF(true)}
})();
