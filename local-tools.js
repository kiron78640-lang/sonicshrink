// Deliberately lazy. Never transmit file data or retain raw document text.
const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const low=navigator.deviceMemory<=2;
const mib=1048576;
function canvas(w,h){
    const c=make('canvas'); c.width=w;c.height=h; return c;
}
function timecode(code){
    const parts=code.replace(',','.').split(':');
    return parts.reduce((s,n)=>60*s+Number(n),0);
}
export function subtitle(text){
    let last=0;
    return text.replace(/\r/g,'').trim().split(/\n\s*\n/).flatMap(block=>{
        const lines=block.split('\n'),i=lines.findIndex(l=>l.includes('-->'));
        if(i<0)return [];
        const [a,b]=lines[i].split(/\s*-->\s*/);
        const start=timecode(a),end=timecode(b.split(' ')[0]);
        const value=lines.slice(i+1).join(' ');
        const issues=[];
        if(!Number.isFinite(start+end)||end<=start)issues.push('invalid timing');
        if(start<last)issues.push('overlap');
        if(!value)issues.push('empty');
        if(value.length/(end-start)>20)issues.push('fast');
        last=end;
        return [{a,value,issues}];
    });
}
function gps(bytes){
    const v=new DataView(bytes);
    if(v.getUint16(0)!==0xffd8)throw Error('Use a JPEG file.');
    let i=2;
    while(i+10<=v.byteLength){
        const marker=v.getUint16(i),length=v.getUint16(i+2);
        if(marker===0xffda||marker===0xffd9)break;
        check(length>=2&&i+2+length<=v.byteLength,'Could not verify JPEG metadata.');
        if(marker===0xffe1&&v.getUint32(i+4)===0x45786966){
            const t=i+10,little=v.getUint16(t)===0x4949;
            const dir=t+v.getUint32(t+4,little);
            const count=v.getUint16(dir,little);
            check(dir+2+12*count<=i+2+length,'Incomplete EXIF');
            for(let j=0;j<count;j++)if(v.getUint16(dir+2+12*j,little)===0x8825)return true;
        }
        i+=2+length;
    }
    return false;
}
export function mount(key,area){
    const input=make('input'),result=make('div'),status=make('p'),start=make('button','Analyze locally');
    input.type='file';input.multiple=['compare','duplicates'].includes(key);
    input.accept=({compare:'.pdf',passport:'image/jpeg,image/png,image/webp',photo:'image/jpeg',audio:'audio/*',video:'video/*',privacy:'.txt',captions:'.srt,.vtt'})[key]||'';
    const description={
        passport:'Choose a 35 × 45 mm portrait. Center crop • 20 copies • A4, print at actual size.',
        compare:'Choose two PDFs. Compare one page at a time. Pink indicates pixel differences.',
        duplicates:'Select 2–12 files to compare their full SHA-256 fingerprints.',
        captions:'Search SRT / VTT and flag overlaps, empty cues and fast captions.',
        privacy:'TXT only. Heuristic email, phone and number detection. This does not redact a document.',
        audio:'Short clips • sample peak and RMS (dBFS), not integrated LUFS.',
        video:'Generate six evenly spaced frames from a local video.',
        photo:'JPEG EXIF GPS tag check. Other location metadata may still be present.',
        support:'Test browser playback or decoding support for one media file.'
    };
    const page=make('input');page.type='number';page.min='1';page.value=1;page.setAttribute('aria-label','Page number');
    area.className='utility-workbench';
    const picker=make('label'),name=make('strong','Choose '+(input.multiple?'files':'a file'));
    picker.className='utility-picker';
    const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg');
    glyph.setAttribute('viewBox','0 0 24 24');
    glyph.setAttribute('aria-hidden','true');
    glyph.innerHTML='<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"/>';
    picker.append(glyph,name,input);
    const labels={audio:'Measure audio',privacy:'Scan text',video:'Create contact sheet',compare:'Compare pages',photo:'Check GPS tags',support:'Check format',duplicates:'Compare files',captions:'Inspect subtitles',passport:'Prepare A4 sheet'};
    start.textContent=labels[key];
    start.disabled=true;
    input.onchange=()=>{
        clear();status.textContent='';
        start.disabled=!input.files.length;
        name.textContent=Array.from(input.files,f=>f.name).join(' · ')||'Choose files';
    };
    area.append(make('p',description[key]),picker);if(key==='compare')area.append(page);
    status.setAttribute('role','status');
    area.append(start,status,result);
    let url,media,disposed=false;
    function clear(){
        if(media){media.pause();media.removeAttribute('src');media.load();media=null}
        if(url)URL.revokeObjectURL(url);
        url=null;result.querySelectorAll('canvas').forEach(c=>c.width=c.height=1);
        result.replaceChildren();
    }
    function output(c){
        result.append(c);
        const download=make('button','Download PNG');
        download.onclick=()=>c.toBlob(blob=>{
            if(disposed||!blob)return;
            const link=make('a');link.download=key+'.png';link.href=URL.createObjectURL(blob);
            link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        });
        result.append(download);
    }
    start.onclick=async()=>{
        clear();
        const files=Array.from(input.files),[file]=files;
        start.disabled=input.disabled=true;area.setAttribute('aria-busy','true');status.textContent='Checking…';
        try{
            check(file?.size,'Choose a non-empty file.');
            if(key==='duplicates'){
                check(files.length>=2&&files.length<=12,'Choose 2–12 files.');
                const seen=new Map(),pairs=[];
                for(const f of files){
                    check(f.size<=(low?8:64)*mib,'Choose smaller files.');
                    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())).join('.');
                    if(disposed)return;
                    if(seen.has(hash))pairs.push(f.name+' = '+seen.get(hash));else seen.set(hash,f.name);
                }
                result.append(make('pre',pairs.join('\n')||'No exact duplicates.'));
            }else if(key==='captions'||key==='privacy'){
                check(file.size<=mib,'Text limit 1 MiB.');
                const text=await file.text();
                if(key==='privacy'){
                    const emails=text.match(/[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]+/g)||[];
                    const numbers=text.match(/\+?\d[\d ()-]{7,22}\d/g)||[];
                    result.append(make('p',emails.length+' possible emails · '+numbers.length+' long numbers. Review manually.'));
                }else{
                    const cues=subtitle(text);
                    check(cues.length,'No timed cues found.');
                    const search=make('input'),log=make('pre');search.placeholder='Search transcript';
                    search.oninput=()=>log.textContent=cues.filter(c=>c.value.toLowerCase().includes(search.value.toLowerCase()))
                        .slice(0,150).map(c=>[c.a,...c.issues,c.value].join(' · ')).join('\n');
                    search.oninput();result.append(make('p',cues.length+' cues · '+cues.filter(c=>c.issues.length).length+' flagged · first 150 matches'),search,log);
                }
            }else if(key==='photo'){
                check(file.size<=24*mib,'JPEG limit 24 MiB.');
                result.append(make('p',gps(await file.arrayBuffer())?'GPS directory present. Remove location data before sharing.':'No EXIF GPS directory found.'));
            }else if(key==='passport'||key==='support'&&file.type.startsWith('image/')){
                check(file.size<=(low?4:16)*mib,'Choose a smaller image.');
                const img=await createImageBitmap(file);
                try{
                    if(key==='support')result.append(make('p','Decoded · '+img.width+' × '+img.height));
                    else{
                        const scale=low?6:10,c=canvas(210*scale,297*scale),ctx=c.getContext('2d');
                        ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
                        const factor=Math.min(img.width/35,img.height/45);
                        for(let i=0;i<20;i++)ctx.drawImage(img,(img.width-35*factor)/2,(img.height-45*factor)/2,35*factor,45*factor,
                            (20+45*(i%4))*scale,(16+55*Math.floor(i/4))*scale,35*scale,45*scale);
                        result.append(c);
                        const print=make('button','Print A4');
                        print.onclick=()=>{
                            const win=window.open('','_blank');
                            if(!win)return status.textContent='Allow the print window.';
                            win.opener=null;
                            win.document.head.append(make('style','@page{size:A4;margin:0}body{margin:0}img{display:block;width:210mm;height:297mm}'));
                            const img=win.document.createElement('img');img.onload=()=>win.print();
                            win.document.body.append(img);img.src=c.toDataURL();
                        };
                        result.append(print);
                    }
                }finally{img.close()}
            }else if(key==='compare'){
                check(files.length===2&&files.every(f=>f.size<=12*mib),'Choose two PDFs up to 12 MiB each.');
                const base='/vendor/pdfjs-dist@4.10.38/legacy/build/';
                const pdf=await import(base+'pdf.min.mjs');
                pdf.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
                const images=[];
                for(const f of files){
                    const task=pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false,maxImageSize:12000000});
                    try{
                        const doc=await task.promise,pg=await doc.getPage(page.valueAsNumber);
                        const raw=pg.getViewport({scale:1}),viewport=pg.getViewport({scale:800/Math.max(raw.width,raw.height)});
                        const c=canvas(800,800),ctx=c.getContext('2d');
                        await pg.render({canvasContext:ctx,viewport}).promise;
                        images.push(ctx.getImageData(0,0,800,800));
                    }finally{await task.destroy()}
                    if(disposed)return;
                }
                const [a,b]=images;
                let n=0;
                for(let i=0;i<a.data.length;i+=4){
                    if([0,1,2,3].some(j=>Math.abs(a.data[i+j]-b.data[i+j])>30)){n++;a.data.set([241,45,118,255],i)}
                }
                const c=canvas(800,800);c.getContext('2d').putImageData(a,0,0);
                result.append(make('p',n+' changed pixels on a normalized 800px canvas.'));output(c);
            }else{
                check(file.size<=(low?48:256)*mib,'Use a shorter clip.');
                media=make(file.type.startsWith('audio/')?'audio':'video');
                const m=media;
                const ready=event=>new Promise((ok,bad)=>{
                    const timer=setTimeout(()=>bad(Error('Media timeout')),12000);
                    m['on'+event]=()=>{clearTimeout(timer);ok()};
                    m.onerror=()=>{clearTimeout(timer);bad(Error('Unsupported or unreadable media'))};
                });
                const loaded=ready('loadeddata');
                m.src=url=URL.createObjectURL(file);await loaded;
                if(disposed)return;
                check(Number.isFinite(m.duration),'Unknown duration');
                if(key==='support'){
                    m.controls=true;result.append(make('p','Loaded · '+m.duration.toFixed(1)+' seconds'),m);
                }else if(key==='audio'){
                    check(m.duration<=(low?30:180)&&file.size<16*mib,'Choose a shorter audio sample.');
                    const ctx=new OfflineAudioContext(1,1,24000);
                    const decoded=await ctx.decodeAudioData(await file.arrayBuffer());
                    let peak=0,sum=0;
                    for(let ch=0;ch<decoded.numberOfChannels;ch++){
                        for(const x of decoded.getChannelData(ch)){peak=Math.max(peak,Math.abs(x));sum+=x*x}
                    }
                    const db=n=>n?(20*Math.log10(n)).toFixed(1):'−∞';
                    result.append(make('p','Peak '+db(peak)+' dBFS · RMS '+db(Math.sqrt(sum/decoded.length/decoded.numberOfChannels))+' dBFS · 24 kHz analysis'));
                }else{
                    check(m.videoWidth>0,'Video track required.');
                    const c=canvas(960,400),ctx=c.getContext('2d');
                    ctx.fillStyle='#19152e';ctx.fillRect(0,0,960,400);ctx.fillStyle='white';ctx.font='14px sans-serif';
                    const scale=Math.min(320/m.videoWidth,176/m.videoHeight);
                    for(let i=0;i<6;i++){
                        const done=ready('seeked');m.currentTime=m.duration*(i+.5)/6;await done;
                        if(disposed)return;
                        const x=i%3*320,y=Math.floor(i/3)*200;
                        ctx.drawImage(m,x+(320-m.videoWidth*scale)/2,y,m.videoWidth*scale,m.videoHeight*scale);
                        ctx.fillText(m.currentTime.toFixed(1)+'s',x+10,y+192);
                    }
                    output(c);
                }
            }
            status.textContent='Checked on this device';
        }catch(e){status.textContent=e.message}
        finally{area.removeAttribute('aria-busy');input.disabled=false;start.disabled=!input.files.length;if(disposed)clear()}
    };
    return ()=>{disposed=true;clear()};
}
